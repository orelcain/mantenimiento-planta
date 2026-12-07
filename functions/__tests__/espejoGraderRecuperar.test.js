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

// e1.16: pulso con lecturas cada minuto que terminan hace `hace` min; `cuentas` = acumulado de cada una.
const pulso = (hace, cuentas) => {
  const lecturas = cuentas.map((totalCycles, i) => ({ at: new Date(AHORA - (hace + cuentas.length - 1 - i) * 60_000).toISOString(), totalCycles }))
  return { at: lecturas[lecturas.length - 1].at, lecturas }
}

test('baaderProduce: contador subiendo y fresco (≤5 min) = produce; basta un monitor', () => {
  assert.deepStrictEqual(espejo.baaderProduce([pulso(1, [100, 140, 180])], AHORA), { baaderProduce: true })
  assert.deepStrictEqual(espejo.baaderProduce([pulso(5, [100, 140, 180])], AHORA), { baaderProduce: true })
  assert.deepStrictEqual(espejo.baaderProduce([{}, pulso(600, [1, 2]), pulso(1, [100, 140, 180])], AHORA), { baaderProduce: true })
})

test('baaderProduce: viejo, detenido, una sola subida, goteo, cambio de turno, lecturas antiguas o basura = no', () => {
  for (const p of [pulso(6, [100, 140, 180]), pulso(-2, [100, 140, 180]), pulso(1, [180, 180, 180]), pulso(1, [100, 180, 180]), pulso(1, [100, 101, 102]), pulso(1, [900, 0, 0]), { at: 'x', lecturas: [] }, { at: new Date(AHORA).toISOString() }, null, undefined]) {
    assert.strictEqual(espejo.baaderProduce([p], AHORA), null, JSON.stringify(p))
  }
  const reanuda = pulso(1, [100, 140, 180])
  for (const l of reanuda.lecturas.slice(0, 2)) l.at = new Date(AHORA - 3 * 3600_000).toISOString()
  assert.strictEqual(espejo.baaderProduce([reanuda], AHORA), null)
  for (const malo of [null, undefined, {}, []]) assert.strictEqual(espejo.baaderProduce(malo, AHORA), null)
})

test('la ingesta pide el pulso solo con «Recuperar solo» encendido, con try/catch, y lo suma al final de la respuesta', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8')
  assert.ok(/if \(recuperarAuto\) \{\s+try \{ produce = espejoGraderMod\.baaderProduce\(await espejoPulsos\(linea\), Date\.now\(\)\) \} catch/.test(src))
  assert.ok(src.includes('...(recuperarAuto || {}), ...(produce || {}) })'))
})
