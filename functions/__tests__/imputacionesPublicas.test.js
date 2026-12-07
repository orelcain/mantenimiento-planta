/** Las causas imputadas que se publican sin sesión: solo la causa, con una sola consulta, y sin romper el monitor si falla. */
const { test } = require('node:test')
const assert = require('node:assert')
const { conImputaciones, prefijoDeTurno } = require('../imputacionesPublicas')

const ID = '2026-12-07_Turno 1 Lunes'
const F = Date.parse('2026-12-07T00:00:00.000Z')
const doc = (over = {}) => ({
  origen: 'shoplogix', machineid: 'b', causa: 'Retraso aseo', deLista: true, categoria: 'operacion', duracionMin: 10.1,
  tecnico: 'Juana Pérez', fecha: { toDate: () => new Date(F) }, stopKey: `${prefijoDeTurno('chonchi', ID)}b__${F}`, ...over,
})
function dbFalso(docs, { falla = false } = {}) {
  const db = {
    consultas: [],
    collection: (c) => ({
      where(campo, op, v) { db.consultas.push([c, campo, op, v]); return this },
      get: async () => { if (falla) throw new Error('sin red'); return { docs: docs.map((d) => ({ data: () => d })) } },
    }),
  }
  return db
}
const entrada = (shiftDocId = ID) => ({ shiftDocId, shiftId: 'x', live: { stopMachines: ['a', 'b'], totalPieces: 5 } })
const ref = { plantSlug: 'chonchi', plantLineId: 'chonchi-eviscerado' }

test('la clave es la misma que escribe la PWA', () => {
  assert.equal(prefijoDeTurno('chonchi', ID), 'slx__chonchi__2026-12-07__Turno-1-Lunes__')
})

test('publica solo la causa, sin quién imputó', async () => {
  const [e] = await conImputaciones(dbFalso([doc()]), ref, [entrada()])
  assert.deepEqual(e.live.imputadas, [{ m: 1, f: '2026-12-07T00:00:00.000Z', s: 606, c: 'Retraso aseo' }])
  assert.equal(e.live.totalPieces, 5)
  assert.ok(!JSON.stringify(e).includes('Juana'))
})

test('de una causa dictada a mano publica solo el responsable', async () => {
  const [e] = await conImputaciones(dbFalso([doc({ deLista: undefined, causa: 'Pedro no llegó' }), doc({ deLista: undefined, categoria: undefined })]), ref, [entrada()])
  assert.deepEqual(e.live.imputadas.map((i) => i.c), ['Operación'])
})

test('cada turno con lo suyo, en una sola consulta por fechas', async () => {
  const viejo = '2026-12-05_Turno 2'
  const db = dbFalso([doc(), doc({ machineid: 'a', stopKey: `${prefijoDeTurno('chonchi', viejo)}a__${F}` }), doc({ machineid: 'otra' }), doc({ origen: 'manual' })])
  const [a, b] = await conImputaciones(db, ref, [entrada(), entrada(viejo)])
  assert.deepEqual([a.live.imputadas.map((i) => i.m), b.live.imputadas.map((i) => i.m)], [[1], [0]])
  assert.equal(b.shiftId, 'x')
  assert.deepEqual(db.consultas, [
    ['paros', 'stopKey', '>=', 'slx__chonchi__2026-12-05__'],
    ['paros', 'stopKey', '<', 'slx__chonchi__2026-12-07__'],
  ])
})

test('sin imputaciones escribe un arreglo vacío; si falla o la línea no tiene tarjetas, no toca nada', async () => {
  assert.deepEqual((await conImputaciones(dbFalso([]), ref, [entrada()]))[0].live.imputadas, [])
  const es = [entrada()]
  assert.equal(await conImputaciones(dbFalso([], { falla: true }), ref, es), es)
  const db = dbFalso([])
  assert.equal(await conImputaciones(db, { plantSlug: 'yal', plantLineId: 'yal-eviscerado' }, es), es)
  assert.equal(db.consultas.length, 0)
})
