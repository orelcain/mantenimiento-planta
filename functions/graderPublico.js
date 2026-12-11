/**
 * Resumen del Grader para el monitor público (tarjeta «Grader» de «El turno»).
 *
 * Las reglas de `graderEspejo*` exigen sesión y el monitor se abre sin ella, así que el servidor copia al documento
 * público del turno SOLO los totales (P0 %, Mantención/seteo, peso medio, toneladas, calibre, lote): nunca piezas.
 * Única excepción (Orel, 07-12-2026): `vivo/grader.grader.gates.pz`, las piezas de los últimos 4 min con SOLO segundo + gate y, en Gate 0,
 * el código de la causa. Sin peso, lote, calibre ni calidad por pieza; nunca en el documento grande ni en el historial (`conGates`).
 * Segunda excepción (Orel, 09-12-2026): `grader.p0Grader.pp*`, el detalle de SOLO las piezas de P0, hasta 2.000 por turno: segundo,
 * causa y si es de Matrix o estimada, cantidad, gramos, calidad, lote, calibre por peso, producto y conservación de Gate 0, y las gates
 * de destino (número, calibre, calidad, producto y conservación de su programa). Desde el 10-12, además: si la pieza estaba a menos de
 * 60 s de una detención, el contexto de las no leídas (vecinas y rango) y `p0Grader.hist`, una tabla de conteos por grupo (calibre ×
 * calidad) sin piezas sueltas, para las conjeturas del historial (`p0Historial.ts`). Va con `p0Grader` a los tres lugares. Ver
 * `resumenGraderPublico.ts`.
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
 * Cuánto sigue contando el Grader tras la última pieza de las Baader. Una pieza tarda unos 4 min en llegar. Medido el 07-12: la cola
 * de los turnos termina antes de 5 min y las piezas sueltas de entre turnos (2 a 15 pz) empiezan a los 26.
 */
const COLA_GRADER_MS = 15 * 60_000

/**
 * Hasta cuándo cuenta el Grader el turno (ms, fin exclusivo): la última pieza de las Baader más la cola; en curso, al menos el fin
 * previsto. Nunca pasa del inicio del turno siguiente: ahí empieza la ventana del otro y una pieza no cuenta dos veces. `null`
 * sin datos. Se publica en `live.finGrader` y lo usan el servidor y la pestaña Grader.
 */
function finGraderMs({ inicioMs, finRealMs, finPrevistoMs, cerrado, siguienteMs }) {
  const validos = [finRealMs + COLA_GRADER_MS]
  if (!cerrado || !Number.isFinite(finRealMs)) validos.push(finPrevistoMs)
  const fin = Math.max(...validos.filter(Number.isFinite))
  if (!Number.isFinite(inicioMs) || !(fin > inicioMs)) return null
  return siguienteMs > inicioMs ? Math.min(fin, siguienteMs) : fin
}

/** Inicio (ms) del primer turno con nombre que parte después de `inicioMs`, del índice `{ id, data }` de turnos; `NaN` si no hay. */
function inicioSiguiente(entradas, inicioMs) {
  const ms = (v) => (v?.toDate ? v.toDate() : new Date(v ?? NaN)).getTime()
  const posteriores = (entradas ?? []).filter((e) => !/unscheduled/i.test(e.id)).map((e) => ms(e.data?.scheduledStart)).filter((t) => t > inicioMs)
  return posteriores.length > 0 ? Math.min(...posteriores) : NaN
}

/**
 * Ventana del turno en ms wall-clock-as-UTC: desde el inicio programado hasta `live.finGrader`. Un `live` publicado antes del 07-12
 * no lo trae y conserva su regla (el fin real si cerró, o el planificado, o el programado). Sin fin válido, 13 h.
 */
function ventanaDeLive(live) {
  const startMs = Date.parse(live?.scheduledStart ?? '')
  if (Number.isNaN(startMs)) return null
  const fin = live.finGrader ?? (live.shiftClosed ? live.effectiveEnd : null) ?? live.plannedEnd ?? live.scheduledEnd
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

/** Cuánto vale en memoria una hora ya pasada: los huecos llegan a más tardar en esto. Lo atrasado no espera (`poniendoseAlDia`). */
const CACHE_HORA_MS = 10 * 60_000

/**
 * Cadenas `filas` de una subcolección del espejo (`horas` o `p0`) en las horas dadas. Con `cache` (Map de la instancia), las
 * horas que terminaron hace más de una hora se releen cada 10 min: el refresco de cada lectura baja 2 horas y no el turno.
 */
async function leerFilas(db, linea, horas, sub, { cache = null, ahoraWallMs = NaN } = {}) {
  if (horas.length === 0) return []
  const ahora = Date.now()
  const rutas = horas.map((h) => `graderEspejo/${linea}__${h.fecha}/${sub}/${h.hh}`)
  const pasada = (h) => Date.parse(`${h.fecha}T${h.hh}:00:00Z`) + 2 * HORA_MS <= ahoraWallMs
  const porRuta = new Map()
  horas.forEach((h, i) => {
    const c = cache && pasada(h) ? cache.get(rutas[i]) : null
    if (c && ahora - c.en < CACHE_HORA_MS) porRuta.set(rutas[i], c.filas)
  })
  const faltan = rutas.filter((r) => !porRuta.has(r))
  if (faltan.length > 0) {
    const snaps = await db.getAll(...faltan.map((r) => db.doc(r)))
    snaps.forEach((s, i) => {
      const filas = s.exists ? s.data()?.filas : null
      porRuta.set(faltan[i], Array.isArray(filas) ? filas.filter((f) => typeof f === 'string') : [])
    })
  }
  if (cache) {
    if (cache.size > 100) cache.clear()
    horas.forEach((h, i) => { if (pasada(h) && faltan.includes(rutas[i])) cache.set(rutas[i], { en: ahora, filas: porRuta.get(rutas[i]) }) })
  }
  const out = []
  for (const r of rutas) for (const f of porRuta.get(r)) out.push(f)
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
async function resumenGraderDeLive(db, { plantSlug, plantLineId, shiftDocId }, live, opciones = {}) {
  try {
    const linea = lineaDelEspejo(plantSlug, plantLineId)
    const ventana = ventanaDeLive(live)
    if (!linea || !ventana || !shiftDocId) return null
    // Las horas que aún no empiezan no tienen nada que leer (una de holgura).
    const { ahoraWallMs = NaN, conGates = false } = opciones
    const horas = horasDeVentana(ventana.startMs, ahoraWallMs + HORA_MS < ventana.endMs ? ahoraWallMs + HORA_MS : ventana.endMs)
    const [filasPiezas, filasP0, p0Excel] = await Promise.all([
      leerFilas(db, linea, horas, 'horas', opciones),
      leerFilas(db, linea, horas, 'p0', opciones),
      live.shiftClosed ? leerP0Excel(db, shiftDocId) : Promise.resolve(null),
    ])
    return resumirGraderPublico({ filasPiezas, filasP0, p0Excel, ...ventana, conGates })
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
    // Un turno publicado antes del 10-12 no trae `p0Grader.hist` (conjeturas del historial): se relee una sola vez.
    const sinHist = h?.live?.grader?.p0Grader != null && h.live.grader.p0Grader.hist == null
    if (!h?.live || (i > 0 && 'grader' in h.live && !sinHist)) return h
    return { ...h, live: await conGrader(db, { plantSlug, plantLineId, shiftDocId: h.shiftDocId }, h.live) }
  }))
}

/** Horas pasadas en memoria de la instancia (solo el trigger en vivo; el sync de 5 min relee todo, como siempre). */
const cacheVivo = new Map()
/**
 * ¿La lectura trae piezas de horas ya pasadas? Se mira también la anterior: el último lote llega con `parcial` en falso, y tras un
 * error puede bastar uno. 07-12: con Matrix caído 5 h, las horas leídas a medio llenar quedaron en memoria y el monitor mostró
 * 3.219 de 12.333 piezas hasta 10 min después.
 */
function poniendoseAlDia(before, after) {
  const llega = (e) => Boolean(e?.parcial || e?.relectura)
  return llega(after?.estado) || llega(before?.estado) || Boolean(before?.estado?.error)
}

/** Lo único del monitor que hace falta: el documento pesa ~400 KB. */
const CAMPOS_MONITOR = ['plantSlug', 'plantLineId', 'mode', 'expiresAt', 'shiftDocId', 'live.scheduledStart', 'live.scheduledEnd', 'live.plannedEnd', 'live.effectiveEnd', 'live.shiftClosed', 'live.finGrader']

/**
 * Publica el Grader en `publicShiftMonitors/{token}/vivo/grader` tras una lectura de piezas (`before`/`after` = el estado del
 * lector). Sella el turno (`shiftDocId`) para que la PWA descarte el de otro. Sin piezas nuevas solo renueva `leidoEn`: así
 * una línea detenida no se ve como un lector caído. Devuelve cuántos monitores escribió.
 */
async function publicarGraderVivo(db, before, after, { ahoraWallMs, sello, cache: memoria = cacheVivo }) {
  const ms = (d) => d?.ultimoLatido?.toMillis?.() ?? null
  if (!after || ms(after) == null || ms(after) === ms(before)) return 0
  // Solo el lector de la línea; leyendo historia (recarga) o con error no hay nada nuevo del turno.
  const lineas = Object.keys(LINEA_ESPEJO).filter((id) => LINEA_ESPEJO[id] === after.linea)
  if (lineas.length === 0 || after.estado?.error) return 0
  const snap = await db.collection('publicShiftMonitors').where('plantLineId', 'in', lineas).select(...CAMPOS_MONITOR).get()
  const ahoraIso = new Date().toISOString()
  const porTurno = new Map()
  // Poniéndose al día se lee el turno entero y nada queda en memoria: la próxima lectura normal la llena con las horas completas.
  const alDia = poniendoseAlDia(before, after)
  if (alDia) memoria.clear()
  const cache = alDia ? null : memoria
  let n = 0
  for (const d of snap.docs) {
    const m = d.data()
    if (String(m.expiresAt || '') <= ahoraIso || !m.shiftDocId || !m.live) continue
    const ref = db.doc(`publicShiftMonitors/${d.id}/vivo/grader`)
    /* Turno cerrado (09-12): el monitor lo sigue mostrando hasta que empieza el siguiente, con las gates de `vivo/grader`. Lo
       que llega después del cierre (la cola del Grader, o lo recuperado tras una caída de Matrix: el 09-12 faltaron 4.294 pz)
       se publica igual, pero solo si cambia el total: entre turnos el lector sigue leyendo cada ~50 s. */
    if (m.live.shiftClosed) {
      if (!(Number(after.estado?.leidas) > 0)) continue
      if (!porTurno.has(m.shiftDocId)) porTurno.set(m.shiftDocId, await resumenGraderDeLive(db, m, m.live, { cache, ahoraWallMs, conGates: true }))
      const grader = porTurno.get(m.shiftDocId)
      if (!grader) continue
      const previo = await ref.get()
      const p = previo.exists ? previo.data() : null
      if (p?.graderTurno === m.shiftDocId && p?.grader?.piezas === grader.piezas) continue
      await ref.set({ shiftDocId: m.shiftDocId, leidoEn: after.leidoEn ?? null, at: sello, graderTurno: m.shiftDocId, grader })
      n++
      continue
    }
    const base = { shiftDocId: m.shiftDocId, leidoEn: after.leidoEn ?? null, at: sello }
    if (!porTurno.has(m.shiftDocId)) {
      porTurno.set(m.shiftDocId, Number(after.estado?.leidas) > 0 ? await resumenGraderDeLive(db, m, m.live, { cache, ahoraWallMs, conGates: true }) : null)
    }
    const grader = porTurno.get(m.shiftDocId)
    // Con resumen se reemplaza el documento; sin él se conserva el de antes (si es de otro turno, `graderTurno` lo dice).
    if (grader) await ref.set({ ...base, graderTurno: m.shiftDocId, grader })
    else await ref.set(base, { merge: true })
    n++
  }
  return n
}

module.exports = { publicarGraderVivo, conGrader, historialConGrader, resumenGraderDeLive, lineaDelEspejo, finGraderMs, inicioSiguiente, ventanaDeLive, horasDeVentana, leerFilas }
