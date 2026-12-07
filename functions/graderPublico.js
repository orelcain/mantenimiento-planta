/**
 * Resumen del Grader para el monitor público (tarjeta «Grader» de «El turno»).
 *
 * Las reglas de `graderEspejo*` exigen sesión y el monitor se abre sin ella, así que el servidor copia al documento
 * público del turno SOLO los totales (P0 %, Mantención/seteo, peso medio, toneladas, calibre, lote): nunca piezas.
 * La cuenta es la de la pestaña Grader: `lib/resumenGraderPublico.cjs` es la misma regla empaquetada desde la PWA
 * (`scripts/build-resumen-grader.mjs`).
 *
 * Costo por refresco: un solo `getAll` con las horas del turno (≤ 24 + 24 documentos), más una consulta de la Puerta 0
 * del Excel solo si el turno ya cerró. Un fallo no rompe el refresco: queda el resumen anterior.
 */
const { resumirGraderPublico } = require('./lib/resumenGraderPublico.cjs')

const HORA_MS = 3_600_000
const MS_TURNO = 13 * HORA_MS
/** Más allá de un día no se baja nada: acota la lectura si la ventana viene mal. */
const MAX_HORAS = 24

/** Línea del monitor → línea del espejo (el lector la guarda como «chonchi»). Solo hay lector en Eviscerado Chonchi. */
const LINEA_ESPEJO = { 'chonchi-eviscerado': 'chonchi' }

/** Línea del espejo de un monitor; `null` si esa línea no pasa por el grader. Un link viejo sin `plantLineId` de Chonchi cuenta como Eviscerado. */
function lineaDelEspejo(plantSlug, plantLineId) {
  if (plantLineId) return LINEA_ESPEJO[plantLineId] ?? null
  return plantSlug === 'chonchi' ? 'chonchi' : null
}

/**
 * Ventana del turno en ms wall-clock-as-UTC, la misma que usa la pestaña (`ventanaDelTurno`): el inicio programado,
 * y el fin real si cerró, o el planificado, o el programado. Sin fin válido, 13 h.
 */
function ventanaDeLive(live) {
  const startMs = Date.parse(live?.scheduledStart ?? '')
  if (Number.isNaN(startMs)) return null
  const fin = (live.shiftClosed ? live.effectiveEnd : null) ?? live.plannedEnd ?? live.scheduledEnd
  const finMs = Date.parse(fin ?? '')
  return { startMs, endMs: Number.isNaN(finMs) || finMs <= startMs ? startMs + MS_TURNO : finMs }
}

/** Documentos de hora (`{fecha, hh}`) que cubren `[startMs, endMs)`. */
function horasDeVentana(startMs, endMs) {
  const out = []
  for (let t = Math.floor(startMs / HORA_MS) * HORA_MS; t < endMs && out.length < MAX_HORAS; t += HORA_MS) {
    const iso = new Date(t).toISOString()
    out.push({ fecha: iso.slice(0, 10), hh: iso.slice(11, 13) })
  }
  return out
}

/** Cadenas `filas` de una subcolección del espejo (`horas` o `p0`) en las horas dadas. */
async function leerFilas(db, linea, horas, sub) {
  if (horas.length === 0) return []
  const refs = horas.map((h) => db.doc(`graderEspejo/${linea}__${h.fecha}/${sub}/${h.hh}`))
  const snaps = await db.getAll(...refs)
  const out = []
  for (const s of snaps) {
    const filas = s.exists ? s.data()?.filas : null
    if (!Array.isArray(filas)) continue
    for (const f of filas) if (typeof f === 'string') out.push(f)
  }
  return out
}

/** Puerta 0 del Excel guardado del turno (`graderDailySummaries/{id}/meta`); `null` si no hay. Mismo id que la pestaña. */
async function leerP0Excel(db, shiftDocId) {
  const dateKey = String(shiftDocId).slice(0, 10)
  const shiftId = String(shiftDocId).slice(11)
  if (!dateKey || !shiftId) return null
  const snap = await db
    .collection('graderDailySummaries').doc(`${dateKey}__${shiftId}`).collection('meta')
    .where('schemaVersion', '==', 1)
    .get()
  const trozos = snap.docs
    .map((d) => d.data())
    .filter((c) => Array.isArray(c.records))
    .sort((a, b) => (a.chunkIndex ?? 0) - (b.chunkIndex ?? 0))
  if (trozos.length === 0) return null
  return trozos.flatMap((c) => c.records)
}

/**
 * Resumen del turno `shiftDocId` para publicar en `live.grader`; `null` si la línea no pasa por el grader, no hay
 * ventana o no hay piezas leídas; `undefined` si la lectura falló (no se sabe si hay Grader).
 */
async function resumenGraderDeLive(db, { plantSlug, plantLineId, shiftDocId }, live) {
  try {
    const linea = lineaDelEspejo(plantSlug, plantLineId)
    const ventana = ventanaDeLive(live)
    if (!linea || !ventana || !shiftDocId) return null
    const horas = horasDeVentana(ventana.startMs, ventana.endMs)
    const [filasPiezas, filasP0, p0Excel] = await Promise.all([
      leerFilas(db, linea, horas, 'horas'),
      leerFilas(db, linea, horas, 'p0'),
      live.shiftClosed ? leerP0Excel(db, shiftDocId) : Promise.resolve(null),
    ])
    return resumirGraderPublico({ filasPiezas, filasP0, p0Excel, ...ventana })
  } catch (err) {
    console.warn('[graderPublico] sin resumen del grader:', err?.message ?? err)
    return undefined
  }
}

/** `live` con la clave `grader`: el resumen, `null` si no hay, o sin la clave si la lectura falló. Nunca escribe `undefined` (Firestore lo rechaza). */
async function conGrader(db, ref, live) {
  if (!live) return live
  const grader = await resumenGraderDeLive(db, ref, live)
  /* Error de lectura: se omite la clave y el merge conserva el resumen publicado, que puede ser de este mismo turno. Si es de
     otro, la PWA lo descarta (`graderDelTurno`). */
  if (grader === undefined) {
    const { grader: _viejo, ...resto } = live
    return resto
  }
  /* Sin resumen se escribe `grader: null`, no se omite la clave: el doc se publica con `set(..., { merge: true })`
     y un mapa `live` sin `grader` deja el del turno anterior (07-12: el turno 1 mostró las 18.036 pz del turno 2 del 05-12). */
  return { ...live, grader: grader ?? null }
}

/**
 * El historial con el Grader de cada turno pasado. El más reciente se recalcula siempre (el lector o el Excel pueden llegar tarde);
 * los demás, una sola vez: la clave `grader` (aunque sea `null`) dice que ya se leyó y viaja con la entrada reusada.
 */
async function historialConGrader(db, { plantSlug, plantLineId }, history) {
  if (!Array.isArray(history) || !lineaDelEspejo(plantSlug, plantLineId)) return history
  return Promise.all(history.map(async (h, i) => {
    if (!h?.live || (i > 0 && 'grader' in h.live)) return h
    return { ...h, live: await conGrader(db, { plantSlug, plantLineId, shiftDocId: h.shiftDocId }, h.live) }
  }))
}

module.exports = { conGrader, historialConGrader, resumenGraderDeLive, lineaDelEspejo, ventanaDeLive, horasDeVentana, leerFilas }
