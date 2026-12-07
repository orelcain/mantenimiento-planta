/**
 * Las causas imputadas en el monitor (colección `paros`, que el anónimo no puede leer) para el doc público.
 *
 * Publica SOLO la causa y a qué detención pertenece: nunca quién imputó. Una causa dictada a mano («Causa de las
 * detenciones» del Análisis) puede nombrar a personas: de esas se publica solo el responsable (Mantención, Operación…).
 * El cruce con cada detención lo hace la PWA (`causasParos.ts`).
 */
const { conGrader, historialConGrader, lineaDelEspejo } = require('./graderPublico')

const MAX_POR_TURNO = 100
const RESPONSABLE = { mantencion: 'Mantención', operacion: 'Operación', externo: 'Externo', planificado: 'Planificado' }

/** Mismo formato que `sensorStopKey` de la PWA, sin la máquina ni el inicio. */
function prefijoDeTurno(plantSlug, shiftDocId) {
  return `slx__${plantSlug}__${shiftDocId.slice(0, 10)}__${shiftDocId.slice(11).replace(/[^\w-]+/g, '-')}__`
}

function causaPublica(d) {
  if (d.deLista === true && typeof d.causa === 'string' && d.causa.trim()) return d.causa.trim().slice(0, 60)
  return RESPONSABLE[d.categoria] ?? null
}

/** `[{ m: índice en stopMachines, f: inicio ISO, s: segundos, c: causa }]` */
function imputadasDe(docs, prefijo, stopMachines) {
  const out = []
  for (const d of docs) {
    if (d.origen !== 'shoplogix' || !String(d.stopKey || '').startsWith(prefijo)) continue
    const m = (stopMachines || []).indexOf(d.machineid)
    const desde = d.fecha?.toDate ? d.fecha.toDate() : d.fecha instanceof Date ? d.fecha : null
    const c = causaPublica(d)
    if (m < 0 || !desde || !c) continue
    out.push({ m, f: desde.toISOString(), s: Math.round((Number(d.duracionMin) || 0) * 60), c })
  }
  return out.sort((a, b) => (a.f < b.f ? -1 : a.f > b.f ? 1 : a.m - b.m)).slice(0, MAX_POR_TURNO)
}

/**
 * Las entradas `{ shiftDocId, live }` con `live.imputadas` (siempre un arreglo: el doc se publica con `merge` y una clave
 * omitida dejaría la lista vieja). UNA consulta por rango de fechas para todas. Si falla, se devuelven tal cual.
 */
async function conImputaciones(db, { plantSlug, plantLineId }, entradas) {
  const dias = entradas.filter((e) => e?.live && e.shiftDocId).map((e) => e.shiftDocId.slice(0, 10)).sort()
  if (dias.length === 0 || !lineaDelEspejo(plantSlug, plantLineId)) return entradas
  try {
    const snap = await db.collection('paros')
      .where('stopKey', '>=', `slx__${plantSlug}__${dias[0]}__`)
      .where('stopKey', '<', `slx__${plantSlug}__${dias[dias.length - 1]}__`)
      .get()
    const docs = snap.docs.map((d) => d.data())
    return entradas.map((e) => (e?.live && e.shiftDocId
      ? { ...e, live: { ...e.live, imputadas: imputadasDe(docs, prefijoDeTurno(plantSlug, e.shiftDocId), e.live.stopMachines) } }
      : e))
  } catch (err) {
    console.warn('[imputacionesPublicas] sin causas imputadas:', err?.message ?? err)
    return entradas
  }
}

/**
 * El turno publicado y los pasados con lo que no viene de Shoplogix: el resumen del Grader sin sesión (solo totales, ver
 * `graderPublico.js`; también en los pasados, de ahí salen las tarjetas de Eviscerado) y las causas imputadas.
 */
async function conExtras(db, { plantSlug, plantLineId }, { shiftDocId, live, history }) {
  const ref = { plantSlug, plantLineId }
  const conG = await conGrader(db, { ...ref, shiftDocId }, live)
  const pasados = await historialConGrader(db, ref, history)
  const [actual, ...resto] = await conImputaciones(db, ref, [{ shiftDocId, live: conG }, ...(pasados || [])])
  return { live: actual.live, history: resto }
}

module.exports = { conExtras, conImputaciones, imputadasDe, prefijoDeTurno }
