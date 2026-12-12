/**
 * Diagnóstico del cruce Shoplogix ↔ Bitácora de un turno, sin escribir nada.
 * Imprime la ventana del turno, cada falla de mantención y los eventos de la
 * Bitácora del día anterior, el mismo día y el siguiente, con su hora calculada
 * y por qué quedan dentro o fuera. Sirve para saber si una falla «sin evento»
 * de la hoja «Respuestas del turno» de verdad no se registró o si el cruce la pierde.
 *
 * Uso (desde functions/):
 *   node scripts/diag-cruce-bitacora.js <planta> <shiftDocId>
 *   node scripts/diag-cruce-bitacora.js chonchi "2026-12-10_Turno 1"
 */

const admin = require('firebase-admin')
const { leerMaquinas } = require('../shoplogix/enviarInforme')
const { construirInformeReunion, tiemposEvento, esDeOtraFamilia } = require('../shoplogix/informeReunion')
const { PLANTA_BITACORA } = require('../shoplogix/informeReunionDatos')

const [plant, shiftDocId] = process.argv.slice(2)
if (!plant || !shiftDocId) { console.error('Uso: node scripts/diag-cruce-bitacora.js <planta> <shiftDocId>'); process.exit(1) }
const KEY = process.env.SERVICE_ACCOUNT_KEY
  || 'D:/a/APP leventamiento de insidencias en planta/serviceAccountKey.json'
if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(require(KEY)) })
const db = admin.firestore()

const aMs = (v) => (v && typeof v.toMillis === 'function' ? v.toMillis() : typeof v === 'number' ? v : Date.parse(v))
const hhmm = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 16).replace('T', ' ') : '?')
const correrDias = (fecha, dias) => {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

async function main() {
  const ref = db.collection('shoplogix').doc(plant).collection('shifts').doc(shiftDocId)
  const { machines, windowStart, windowEnd, vacio } = await leerMaquinas(ref)
  if (vacio) { console.log('Turno sin máquinas.'); return }
  const t0 = aMs(windowStart)
  const t1 = aMs(windowEnd)
  console.log(`Turno ${plant} ${shiftDocId}: ventana ${hhmm(t0)} → ${hhmm(t1)} (hora de planta)`)

  const plantId = PLANTA_BITACORA[plant]
  if (!plantId) { console.log('Esta planta no lleva Bitácora.'); return }
  const fecha = shiftDocId.slice(0, 10)
  const snap = await db.collection('bitacoraEventos')
    .where('plantId', '==', plantId)
    .where('fechaTurno', 'in', [correrDias(fecha, -1), fecha, correrDias(fecha, 1)])
    .get()
  const eventos = snap.docs.map((d) => ({ id: d.id, ...d.data() }))

  const d = construirInformeReunion({ machines, windowStart, windowEnd, meta: {}, shiftDocId, turnosJK: null, eventosBitacora: eventos, acrs: [], bitacoraAplica: true })
  console.log(`\nFallas de mantención (${d.fallas.length}):`)
  for (const f of d.fallas) {
    console.log(`- ${f.maquina} · ${f.causaJK} · ${hhmm(f.desdeMs)} → ${hhmm(f.hastaMs)} · ${Math.round(f.min || 0)} min · eventos enlazados: ${f.quePaso.length}`)
  }

  console.log(`\nEventos de Bitácora ${correrDias(fecha, -1)} a ${correrDias(fecha, 1)} (${eventos.length}):`)
  for (const ev of eventos.sort((a, b) => String(a.fechaTurno + a.horaInicio).localeCompare(String(b.fechaTurno + b.horaInicio)))) {
    const t = tiemposEvento(ev)
    const motivos = []
    if (ev.estado === 'borrador') motivos.push('borrador')
    if (!t) motivos.push('sin fecha/hora')
    else if (!(t.desdeMs >= t0 && t.desdeMs < t1)) motivos.push('fuera de la ventana')
    if (esDeOtraFamilia(plant, ev.equipo)) motivos.push('es de otra línea')
    if (t && t.sinHora) motivos.push('sin hora de inicio (no se cruza por hora)')
    if (!['con-parada', 'afecta-sin-detener'].includes(ev.impacto) && !ev.jkClave) motivos.push(`impacto ${ev.impacto || '?'} (no se cruza)`)
    const texto = String(ev.titulo || ev.descripcion || '').replace(/\s+/g, ' ').slice(0, 70)
    console.log(`- ${ev.fechaTurno} ${ev.banda || '?'} ${ev.horaInicio || '--:--'}-${ev.horaTermino || '--:--'} · ${ev.equipo || '?'} · ${ev.impacto || '?'}${ev.jkClave ? ' · con jkClave' : ''} · ${t ? hhmm(t.desdeMs) : '?'} · ${motivos.join(', ') || 'DENTRO'} · ${texto}`)
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
