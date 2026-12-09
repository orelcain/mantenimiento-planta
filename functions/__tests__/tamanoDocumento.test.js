/**
 * Guardia de tamaño del monitor público (node:test nativo): estimación de bytes de Firestore y alivio del detalle `pp*` de P0
 * en el historial, del turno más antiguo al más reciente. Sin red ni base de datos.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const { FieldValue, Timestamp } = require('firebase-admin/firestore')
const { tamanoFirestore, aliviarPiezasP0, fusionar } = require('../tamanoDocumento')

const PP = { pp: 'x'.repeat(2000), pp0: 'y'.repeat(300), ppCal: ['A'], ppLote: ['L-1'], ppCalib: ['8-10 lb'], ppGate: ['5|8-10 lb|Premium|HG · CONGELADO'], ppProd: ['DESTINO FILETE · CONGELADO'], ppCorte: 3 }
/** Las claves de `PP`: si `CAMPOS_PP` olvida una, el turno viejo la conserva y el test de abajo falla. */
const CLAVES_PP = Object.keys(PP)

/** Turno con `live.grader.p0Grader`; con `conPp` lleva el detalle por pieza. */
function turno(shiftDocId, conPp = true) {
  return {
    shiftDocId,
    live: { shiftClosed: true, grader: { totalPieces: 10, p0Grader: { pct: 1.5, ...(conPp ? PP : {}) } } },
  }
}

/** Documento público: `history` de tres turnos (índice 0 = más reciente) y un `live` propio. */
function docPrueba() {
  return {
    token: 't1',
    live: { shiftDocId: '2026-12-08__T1', grader: { totalPieces: 99, p0Grader: { pct: 2, ...PP } } },
    history: [turno('2026-12-07__T3'), turno('2026-12-06__T2'), turno('2026-12-05__T1')],
  }
}

/** Copia profunda (los valores son JSON). */
const clon = (v) => JSON.parse(JSON.stringify(v))

test('tamanoFirestore: tamaños de valores conocidos según la regla', () => {
  assert.strictEqual(tamanoFirestore('abc'), 4)
  assert.strictEqual(tamanoFirestore('año'), 5) // ñ ocupa 2 bytes en UTF-8: 4 + 1
  assert.strictEqual(tamanoFirestore(''), 1)
  assert.strictEqual(tamanoFirestore(42), 8)
  assert.strictEqual(tamanoFirestore(0.5), 8)
  assert.strictEqual(tamanoFirestore(true), 1)
  assert.strictEqual(tamanoFirestore(false), 1)
  assert.strictEqual(tamanoFirestore(null), 1)
  assert.strictEqual(tamanoFirestore(undefined), 0)
  assert.strictEqual(tamanoFirestore(new Date()), 8)
  assert.strictEqual(tamanoFirestore(Timestamp.now()), 8) // Timestamp real de firebase-admin
  assert.strictEqual(tamanoFirestore(FieldValue.serverTimestamp()), 8) // centinela real de FieldValue
  assert.strictEqual(tamanoFirestore(FieldValue.increment(1)), 8) // otro centinela: también 8 (regla del encargo)
  assert.strictEqual(tamanoFirestore([1, 'a']), 8 + 2) // arreglo = suma de sus valores
  assert.strictEqual(tamanoFirestore({ ab: 1 }), 2 + 1 + 8) // mapa = nombre + 1 + valor
  assert.strictEqual(tamanoFirestore({ a: undefined, b: true }), 1 + 1 + 1) // `undefined` no cuenta, ni su nombre
  assert.strictEqual(tamanoFirestore({ n: { m: null } }), 1 + 1 + (1 + 1 + 1))
})

test('bajo el límite: devuelve el mismo objeto y no quita nada', () => {
  const doc = docPrueba()
  const r = aliviarPiezasP0(doc, 10_000_000)
  assert.strictEqual(r.doc, doc)
  assert.strictEqual(r.quitados, 0)
  assert.strictEqual(r.bytesDespues, r.bytesAntes)
  assert.strictEqual(r.bytesAntes, tamanoFirestore(doc))
})

test('sobre el límite: quita primero el turno más antiguo y se detiene apenas baja', () => {
  const doc = docPrueba()
  // Quitando solo el turno más antiguo (history[2]) el documento ya queda bajo el límite; quitar también history[1] sería de más.
  const soloElMasViejo = clon(doc)
  for (const k of CLAVES_PP) delete soloElMasViejo.history[2].live.grader.p0Grader[k]
  const limite = tamanoFirestore(soloElMasViejo) + 10
  assert.ok(tamanoFirestore(doc) > limite)

  const r = aliviarPiezasP0(doc, limite)
  assert.strictEqual(r.quitados, 1)
  assert.strictEqual(r.doc.history[2].live.grader.p0Grader.pp, undefined)
  for (const k of CLAVES_PP) assert.ok(!(k in r.doc.history[2].live.grader.p0Grader), `el turno más antiguo todavía trae ${k}`)
  assert.ok(r.doc.history[1].live.grader.p0Grader.pp, 'el turno siguiente conserva su detalle')
  assert.ok(r.doc.history[0].live.grader.p0Grader.pp, 'el más reciente conserva su detalle')
  assert.ok(r.bytesDespues <= limite)
  assert.strictEqual(r.bytesDespues, tamanoFirestore(r.doc))
  assert.ok(r.bytesDespues < r.bytesAntes)
})

test('el live de la raíz nunca se toca (en los turnos solo cambia p0Grader)', () => {
  const doc = docPrueba()
  const antes = clon(doc.live)
  const r = aliviarPiezasP0(doc, 1)
  assert.strictEqual(r.doc.live, doc.live)
  assert.deepStrictEqual(r.doc.live, antes)
  assert.ok(r.doc.live.grader.p0Grader.pp, 'el detalle de la raíz (live) sigue')
})

test('no muta la entrada', () => {
  const doc = docPrueba()
  const copia = clon(doc)
  const historyAntes = doc.history
  const r = aliviarPiezasP0(doc, 1)
  assert.ok(r.quitados > 0)
  assert.deepStrictEqual(doc, copia)
  assert.strictEqual(doc.history, historyAntes)
})

test('es idempotente: aplicarla de nuevo sobre el resultado no cambia nada', () => {
  const doc = docPrueba()
  const primera = aliviarPiezasP0(doc, 1)
  const segunda = aliviarPiezasP0(primera.doc, 1)
  assert.strictEqual(segunda.quitados, 0)
  assert.deepStrictEqual(segunda.doc, primera.doc)
  assert.strictEqual(segunda.bytesDespues, segunda.bytesAntes)
})

test('ni quitando todo alcanza: quita el detalle de todos los turnos y devuelve lo que queda', () => {
  const doc = docPrueba()
  const sinPpTodos = clon(doc)
  for (const t of sinPpTodos.history) for (const k of CLAVES_PP) delete t.live.grader.p0Grader[k]
  const piso = tamanoFirestore(sinPpTodos)
  const limite = piso - 1 // imposible de alcanzar: ni sin ningún pp baja del límite

  const r = aliviarPiezasP0(doc, limite)
  assert.strictEqual(r.quitados, 3)
  assert.deepStrictEqual(r.doc.history, sinPpTodos.history)
  assert.strictEqual(r.bytesDespues, piso)
  assert.ok(r.bytesDespues > limite)
  assert.ok(r.doc.live.grader.p0Grader.pp, 'live sigue intacto aunque no alcance')
})

test('fusionar: un patch sin live.grader conserva el live.grader guardado y lo cuenta', () => {
  const guardado = docPrueba()
  const patch = { live: { shiftDocId: '2026-12-09__T1' } }
  const f = fusionar(guardado, patch)
  assert.deepStrictEqual(f.live.grader, guardado.live.grader)
  assert.strictEqual(f.live.shiftDocId, '2026-12-09__T1')
  assert.deepStrictEqual(f.history, guardado.history)
  // La mezcla superficial deja fuera ese grader: subestima el documento que Firestore deja al escribir.
  const superficial = { ...guardado, ...patch }
  assert.ok(tamanoFirestore(f) > tamanoFirestore(superficial))
})

test('fusionar: los arreglos del patch reemplazan a los guardados, no se mezclan', () => {
  const f = fusionar({ history: [1, 2, 3], a: { arr: [{ x: 1 }, { x: 2 }] } }, { history: [9], a: { arr: [{ y: 3 }] } })
  assert.deepStrictEqual(f.history, [9])
  assert.deepStrictEqual(f.a.arr, [{ y: 3 }])
})

test('fusionar: escalares, Timestamp y centinelas reemplazan; un campo ausente se conserva', () => {
  const ts = Timestamp.now()
  const guardado = { a: { viejo: 1, nuevo: 'x' }, t: { deep: true }, fecha: { z: 1 }, keep: 'k' }
  const f = fusionar(guardado, { a: { nuevo: 'y' }, t: ts, fecha: new Date(0) })
  assert.deepStrictEqual(f.a, { viejo: 1, nuevo: 'y' })
  assert.strictEqual(f.t, ts)
  assert.ok(f.fecha instanceof Date)
  assert.strictEqual(f.keep, 'k')
  const g = fusionar({ c: { d: { e: 1 } } }, { c: { d: FieldValue.increment(1) } })
  assert.ok(g.c.d instanceof FieldValue)
  assert.strictEqual(fusionar({ a: 1 }, { a: 5 }).a, 5)
  assert.strictEqual(fusionar({ a: { b: 1 } }, { a: null }).a, null)
})

test('fusionar: no muta ni la entrada guardada ni el patch', () => {
  const guardado = docPrueba()
  const patch = { live: { shiftDocId: 'x', grader: { totalPieces: 1 } }, history: [turno('2026-12-01__T1')] }
  const copiaG = clon(guardado)
  const copiaP = clon(patch)
  fusionar(guardado, patch)
  assert.deepStrictEqual(guardado, copiaG)
  assert.deepStrictEqual(patch, copiaP)
})

test('la guardia con fusión real actúa donde la mezcla superficial no vería exceso', () => {
  const guardado = docPrueba()
  const patch = { live: { shiftDocId: '2026-12-09__T1' } }
  const superficial = { ...guardado, ...patch }
  const real = fusionar(guardado, patch)
  // Límite entre ambas: la superficial queda bajo él, la real lo pasa.
  const limite = tamanoFirestore(superficial) + 10
  assert.ok(tamanoFirestore(superficial) <= limite)
  assert.ok(tamanoFirestore(real) > limite)
  assert.strictEqual(aliviarPiezasP0(superficial, limite).quitados, 0, 'con la mezcla superficial la guardia no actúa (el bug)')
  assert.ok(aliviarPiezasP0(real, limite).quitados > 0, 'con la fusión real la guardia quita el detalle más antiguo')
})
