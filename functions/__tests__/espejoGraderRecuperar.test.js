/**
 * Servidor e1.12 · «Recuperar Matrix a distancia»: helpers puros de `espejoGrader.js` (pedido manual vigente y regla
 * automática) y que la ingesta los lea sin caché y los sume a la respuesta.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const espejo = require('../espejoGrader')

const AHORA = Date.UTC(2026, 11, 5, 12, 0, 0)

test('recuperarVigente: vale 1 h, devuelve el ISO del pedido y el permiso de cerrar', () => {
  const p = AHORA - 5 * 60_000
  assert.deepStrictEqual(espejo.recuperarVigente(p, false, AHORA), { recuperar: new Date(p).toISOString(), recuperarCerrar: false })
  assert.deepStrictEqual(espejo.recuperarVigente(p, true, AHORA), { recuperar: new Date(p).toISOString(), recuperarCerrar: true })
  assert.strictEqual(espejo.recuperarVigente(AHORA - espejo.RECUPERAR_MAX_MS, false, AHORA).recuperar, new Date(AHORA - espejo.RECUPERAR_MAX_MS).toISOString())
  assert.strictEqual(espejo.recuperarVigente(AHORA - espejo.RECUPERAR_MAX_MS - 1, false, AHORA), null)
})

test('recuperarVigente: sin pedido, con basura o muy adelantado no hay pedido', () => {
  for (const malo of [null, undefined, NaN, '2026-12-05', {}, Infinity]) assert.strictEqual(espejo.recuperarVigente(malo, true, AHORA), null)
  assert.strictEqual(espejo.recuperarVigente(AHORA, true, NaN), null)
  assert.strictEqual(espejo.recuperarVigente(AHORA + 61_000, true, AHORA), null)
  assert.notStrictEqual(espejo.recuperarVigente(AHORA + 30_000, true, AHORA), null)
})

test('recuperarVigente: solo `true` exacto autoriza cerrar Matrix', () => {
  for (const c of [undefined, null, 'true', 1, 'si', {}, []]) assert.strictEqual(espejo.recuperarVigente(AHORA, c, AHORA).recuperarCerrar, false)
})

test('recuperarAutoDeConfig: enteros de 10 a 120; 0, ausente o basura = apagada (sin campo)', () => {
  assert.deepStrictEqual(espejo.recuperarAutoDeConfig({ minutos: 15 }), { recuperarAuto: 15 })
  assert.deepStrictEqual(espejo.recuperarAutoDeConfig({ minutos: 10 }), { recuperarAuto: 10 })
  assert.deepStrictEqual(espejo.recuperarAutoDeConfig({ minutos: 120 }), { recuperarAuto: 120 })
  for (const malo of [{ minutos: 0 }, { minutos: 9 }, { minutos: 121 }, { minutos: 15.5 }, { minutos: '15' }, { minutos: null }, {}, null, undefined, 'x', 15]) {
    assert.strictEqual(espejo.recuperarAutoDeConfig(malo), null, JSON.stringify(malo))
  }
})

test('la ingesta lee los dos documentos sin caché, con try/catch, y los suma a la respuesta', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8')
  assert.ok(src.includes("db.collection('graderEspejoRecuperar').doc(linea).get()"))
  assert.ok(src.includes("db.collection('graderEspejoRecuperarAuto').doc(linea).get()"))
  assert.ok(src.includes('espejoGraderMod.recuperarVigente('))
  assert.ok(src.includes('espejoGraderMod.recuperarAutoDeConfig('))
  assert.ok(src.includes('...(recuperar || {}), ...(recuperarAuto || {})'))
})
