/**
 * Tamaño estimado de un documento de Firestore y alivio del detalle por pieza de P0 (funciones puras).
 *
 * Por qué: `publicShiftMonitors/{token}` tiene un tope de 1 MiB por documento. El detalle `pp*` de `p0Grader` (~10 KB por turno:
 * 9.811 bytes con 337 piezas el 09-12; hasta ~80 KB con 2.000 piezas) puede empujarlo al tope y el monitor dejaría de publicarse. `aliviarPiezasP0` quita ese
 * detalle de los turnos más antiguos de `history` antes de escribir. Nunca toca `live` ni otro campo.
 */

/** Campos del detalle por pieza que se quitan de `live.grader.p0Grader` de cada turno de `history`. */
const { FieldValue, Timestamp } = require('firebase-admin/firestore')

const CAMPOS_PP = ['pp', 'pp0', 'ppCal', 'ppLote', 'ppCalib', 'ppGate', 'ppProd', 'ppCorte']

/**
 * Bytes que ocupa un valor según la regla de Firestore (estimación):
 * cadena = UTF-8 + 1; número = 8; booleano y null = 1; fecha / Timestamp / centinela = 8;
 * arreglo = suma de sus valores; mapa = suma de (bytes del nombre + 1 + valor); `undefined` no cuenta.
 */
function tamanoFirestore(valor) {
  if (valor === undefined) return 0
  if (valor === null || typeof valor === 'boolean') return 1
  if (typeof valor === 'string') return Buffer.byteLength(valor, 'utf8') + 1
  if (typeof valor === 'number' || typeof valor === 'bigint') return 8
  if (valor instanceof Date) return 8
  /* Los centinelas reales (serverTimestamp, increment...) son instancias de FieldValue (clase base de FieldTransform). */
  if (valor instanceof Timestamp || valor instanceof FieldValue) return 8
  if (Array.isArray(valor)) return valor.reduce((total, v) => total + tamanoFirestore(v), 0)
  if (typeof valor === 'object') {
    let total = 0
    for (const [nombre, v] of Object.entries(valor)) {
      if (v === undefined) continue
      total += Buffer.byteLength(nombre, 'utf8') + 1 + tamanoFirestore(v)
    }
    return total
  }
  return 0
}

/** Copia del turno sin los campos `pp*` de su `live.grader.p0Grader`; `null` si no tiene ninguno. No muta el turno. */
function quitarPp(turno) {
  const p0 = turno?.live?.grader?.p0Grader
  if (!p0 || typeof p0 !== 'object' || !CAMPOS_PP.some((k) => k in p0)) return null
  const p0Sin = { ...p0 }
  for (const k of CAMPOS_PP) delete p0Sin[k]
  return { ...turno, live: { ...turno.live, grader: { ...turno.live.grader, p0Grader: p0Sin } } }
}

/** Mapa de Firestore: objeto plano. Arreglos, fechas, `Timestamp`, centinelas y el resto de instancias son valores, no mapas. */
function esMapa(v) {
  if (v === null || typeof v !== 'object') return false
  if (Array.isArray(v) || v instanceof Date || v instanceof Timestamp || v instanceof FieldValue) return false
  const proto = Object.getPrototypeOf(v)
  return proto === Object.prototype || proto === null
}

/**
 * Emula `set(patch, { merge: true })` de Firestore sobre el documento guardado: los mapas se fusionan campo a campo (en
 * profundidad); arreglos, escalares, fechas, `Timestamp` y centinelas del patch REEMPLAZAN el valor guardado; un campo que el
 * patch no trae (o trae `undefined`, que no se escribe) se conserva. Puro: no muta `guardado` ni `patch`.
 */
function fusionar(guardado, patch) {
  const out = { ...guardado }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    out[k] = esMapa(v) && esMapa(out[k]) ? fusionar(out[k], v) : v
  }
  return out
}

/**
 * Si el documento estima más que `limite`, quita los `pp*` de `history` del turno MÁS ANTIGUO al más reciente (`history[0]`
 * es el más reciente) y se detiene apenas queda bajo el límite. Si ni quitando todos baja, devuelve el documento con todos
 * quitados. No muta la entrada. Bajo el límite devuelve el mismo objeto.
 *
 * @returns {{doc: object, quitados: number, bytesAntes: number, bytesDespues: number}}
 *   `quitados` cuenta turnos a los que se les quitó el detalle.
 */
function aliviarPiezasP0(doc, limite = 900000) {
  const bytesAntes = tamanoFirestore(doc)
  if (bytesAntes <= limite || !Array.isArray(doc?.history)) {
    return { doc, quitados: 0, bytesAntes, bytesDespues: bytesAntes }
  }
  const history = doc.history.slice()
  let quitados = 0
  let bytes = bytesAntes
  for (let i = history.length - 1; i >= 0 && bytes > limite; i--) {
    const sinPp = quitarPp(history[i])
    if (!sinPp) continue
    history[i] = sinPp
    quitados++
    bytes = tamanoFirestore({ ...doc, history })
  }
  if (quitados === 0) return { doc, quitados: 0, bytesAntes, bytesDespues: bytesAntes }
  return { doc: { ...doc, history }, quitados, bytesAntes, bytesDespues: bytes }
}

module.exports = { tamanoFirestore, aliviarPiezasP0, fusionar }
