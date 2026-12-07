/**
 * e1.16.1 · log del lector a distancia: lógica pura de la función (`logPedidoVigente`, `validarLog`, `limpiaLineaLog`).
 */
const { test } = require('node:test')
const assert = require('node:assert')
const m = require('../espejoGrader')

const T0 = Date.parse('2026-12-07T05:19:00.000Z')

test('logPedidoVigente: 1 h de vida, un minuto de holgura hacia adelante y hasta solo con forma AAAA-MM-DD HH:MM', () => {
  assert.deepStrictEqual(m.logPedidoVigente(T0, '', T0 + 1000), { logPedido: '2026-12-07T05:19:00.000Z' })
  assert.deepStrictEqual(m.logPedidoVigente(T0, '2026-12-07 02:45', T0), { logPedido: '2026-12-07T05:19:00.000Z', logHasta: '2026-12-07 02:45' })
  assert.deepStrictEqual(m.logPedidoVigente(T0, '2026-12-07T02:45', T0), { logPedido: '2026-12-07T05:19:00.000Z' })
  assert.deepStrictEqual(m.logPedidoVigente(T0, 42, T0), { logPedido: '2026-12-07T05:19:00.000Z' })
  assert.ok(m.logPedidoVigente(T0, '', T0 + m.PEDIDO_LOG_MAX_MS))
  assert.strictEqual(m.logPedidoVigente(T0, '', T0 + m.PEDIDO_LOG_MAX_MS + 1), null)
  assert.strictEqual(m.logPedidoVigente(T0 + 61 * 1000, '', T0), null)
  assert.strictEqual(m.logPedidoVigente(null, '', T0), null)
  assert.strictEqual(m.logPedidoVigente(T0, '', NaN), null)
})

function cuerpo(log, extra = {}) {
  return { v: 1, equipo: 'CH-MANT-P07', log, ...extra }
}
const PEDIDO = '2026-12-07T05:19:00.000Z'

test('validarLog: acepta el cuerpo del lector y normaliza hasta ausente a vacío', () => {
  const r = m.validarLog(cuerpo({ pedido: PEDIDO, hasta: '2026-12-07 02:45', lineas: ['2026-12-07 02:19:40 recuperar: paso=6/6'] }))
  assert.deepStrictEqual(r, { ok: true, datos: { equipo: 'CH-MANT-P07', pedido: PEDIDO, hasta: '2026-12-07 02:45', lineas: ['2026-12-07 02:19:40 recuperar: paso=6/6'] } })
  assert.strictEqual(m.validarLog(cuerpo({ pedido: PEDIDO, lineas: [] })).datos.hasta, '')
})

test('validarLog: rechaza versión, equipo, pedido, hasta, líneas de más o demasiado largas', () => {
  const ok = { pedido: PEDIDO, hasta: '', lineas: [] }
  assert.strictEqual(m.validarLog(null).ok, false)
  assert.strictEqual(m.validarLog({ ...cuerpo(ok), v: 2 }).error, 'versión no soportada')
  assert.strictEqual(m.validarLog(cuerpo(ok, { equipo: 'a b' })).error, 'equipo no válido')
  assert.strictEqual(m.validarLog(cuerpo('x')).error, 'log no es objeto')
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, pedido: 'ayer' })).error, 'pedido no válido')
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, hasta: '2026-12-07' })).error, 'hasta no válido')
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, lineas: 'a' })).error, 'lineas no es lista')
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, lineas: new Array(m.MAX_LOG_LINEAS + 1).fill('a') })).error, 'demasiadas líneas')
  assert.ok(m.validarLog(cuerpo({ ...ok, lineas: new Array(m.MAX_LOG_LINEAS).fill('a') })).ok)
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, lineas: ['a'.repeat(m.MAX_LOG_LARGO + 1)] })).error, 'línea no válida')
  assert.strictEqual(m.validarLog(cuerpo({ ...ok, lineas: [3] })).error, 'línea no válida')
})

test('limpiaLineaLog: quita rutas de perfil y cualquier «Bearer <llave>» que se haya colado', () => {
  assert.strictEqual(
    m.limpiaLineaLog('recuperar: error C:\\Users\\orelc\\AppData\\Local\\espejo-grader\\x.json no existe'),
    'recuperar: error %USERPROFILE%\\AppData\\Local\\espejo-grader\\x.json no existe',
  )
  assert.strictEqual(m.limpiaLineaLog('d:\\usuarios\\ana\\x'), '%USERPROFILE%\\x')
  assert.strictEqual(m.limpiaLineaLog('Authorization: Bearer ' + 'A'.repeat(43)), 'Authorization: Bearer ***')
  assert.strictEqual(m.limpiaLineaLog('periodo (auto): ok desde «Últimas 24 horas»'), 'periodo (auto): ok desde «Últimas 24 horas»')
})

test('validarLog limpia cada línea antes de guardarla', () => {
  const r = m.validarLog(cuerpo({ pedido: PEDIDO, lineas: ['ciclo: dir=C:\\Users\\orelc\\x'] }))
  assert.deepStrictEqual(r.datos.lineas, ['ciclo: dir=%USERPROFILE%\\x'])
})
