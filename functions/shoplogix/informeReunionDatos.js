/**
 * informeReunionDatos — lee de Firestore lo que necesita la hoja de respuestas
 * del turno y la arma. SOLO LEE: no escribe ni envía nada.
 *
 * Todavía NO está enganchado al envío por Telegram (`enviarInforme.js`): se
 * prueba primero con `scripts/vista-previa-informe-reunion.js` y con datos
 * reales, y el enganche es un paso aparte.
 *
 * Lecturas por informe (aprox.):
 *  - máquinas del turno (2-3 docs, las mismas que ya lee el informe actual)
 *  - docs padre de los últimos 60 días de la planta, solo campos del Jack-Knife
 *  - eventos de la Bitácora de 3 fechas (el día del turno ± 1)
 *  - ACR de la planta (tope 500, como la PWA)
 */

'use strict'

const { leerMaquinas, AREA_LABEL } = require('./enviarInforme')
const { construirInformeReunion } = require('./informeReunion')

/** Plantas Shoplogix que llevan la Bitácora de Planta Chonchi. Yal no la usa. */
const PLANTA_BITACORA = { chonchi: 'chonchi', filete: 'chonchi' }
const BITACORA_COLECCION = 'bitacoraEventos'
const ACR_COLECCION = 'rootCauseAnalysis'
const DIAS_JK = 60

const correrDias = (fecha, dias) => {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

async function leerTurnosJK({ db, FieldPath, plant, fecha }) {
  const col = db.collection('shoplogix').doc(plant).collection('shifts')
  const snap = await col
    .where(FieldPath.documentId(), '>=', correrDias(fecha, -DIAS_JK))
    .where(FieldPath.documentId(), '<=', `${fecha}~`)
    .select('jackKnife', 'dateKey')
    .get()
  return snap.docs.map((d) => ({ id: d.id, dateKey: d.get('dateKey') || d.id.slice(0, 10), jackKnife: d.get('jackKnife') || null }))
}

async function leerBitacora({ db, plantId, fecha }) {
  const snap = await db.collection(BITACORA_COLECCION)
    .where('plantId', '==', plantId)
    .where('fechaTurno', 'in', [correrDias(fecha, -1), fecha, correrDias(fecha, 1)])
    .get()
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

async function leerAcrs({ db, plantId }) {
  const snap = await db.collection(ACR_COLECCION).where('plantId', '==', plantId).limit(500).get()
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }))
}

/**
 * @returns {Promise<object|{motivo: string}>} datos de `construirInformeReunion`
 */
async function armarInformeReunion({ db, FieldPath = require('firebase-admin').firestore.FieldPath, plant, shiftDocId, logger = console }) {
  const ref = db.collection('shoplogix').doc(plant).collection('shifts').doc(shiftDocId)
  const padre = (await ref.get()).data() || {}
  const { machines, windowStart, windowEnd, vacio } = await leerMaquinas(ref)
  if (vacio) return { motivo: 'sin-maquinas' }
  const fecha = shiftDocId.slice(0, 10)
  const plantIdBitacora = PLANTA_BITACORA[plant] || null

  // Cada fuente puede fallar sola: la hoja lo declara en «Falta registrar».
  const intentar = async (nombre, fn) => {
    try { return await fn() } catch (e) {
      logger.warn(`[informeReunion] ${nombre} no disponible`, { plant, shiftDocId, err: e.message })
      return null
    }
  }
  const [turnosJK, eventosBitacora, acrs] = await Promise.all([
    intentar('jack-knife', () => leerTurnosJK({ db, FieldPath, plant, fecha })),
    plantIdBitacora ? intentar('bitácora', () => leerBitacora({ db, plantId: plantIdBitacora, fecha })) : null,
    plantIdBitacora ? intentar('acr', () => leerAcrs({ db, plantId: plantIdBitacora })) : [],
  ])

  const meta = {
    planta: plant,
    areaLabel: AREA_LABEL[plant] || plant,
    turnoLabel: String(padre.shiftId || shiftDocId.split('_').slice(1).join('_')).replace(/\bDia\b/, 'Día'),
    fechaLabel: fecha,
  }
  return construirInformeReunion({
    machines, windowStart, windowEnd, meta, shiftDocId,
    turnosJK, eventosBitacora, acrs, bitacoraAplica: !!plantIdBitacora,
  })
}

module.exports = { armarInformeReunion, PLANTA_BITACORA }
