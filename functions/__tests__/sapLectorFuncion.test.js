/**
 * Lector SAP (fork del espejo): vigencia del pedido, catálogo, validación de resultado y latido, docs y versión.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')

const sap = require('../sapLector')

const AHORA = Date.parse('2026-12-08T12:00:00Z')
const TCODE_OK = [...sap.SAP_CATALOGO][0]
const LLAVE_OK = 'A'.repeat(43)
const ISO_OK = '2026-12-08T11:59:00.000Z'

function resultado(sobrescribir = {}) {
  const sapObj = {
    equipo: 'PC-SAP-01',
    pedido: ISO_OK,
    accion: 'pasivo',
    tcode: '',
    json: '{"filas":[1,2]}',
    error: '',
    consola: 'ok',
    host: '64',
    ...sobrescribir,
  }
  return { v: 1, sap: sapObj }
}

function latido(sobrescribir = {}) {
  return {
    v: 1,
    equipo: 'PC-SAP-01',
    version: 's1.0',
    sapAbierto: true,
    corrida: 'c-1',
    ultimo: 'abriendo sesion',
    log: ['linea 1', 'linea 2'],
    ...sobrescribir,
  }
}

// ---------- vigencia del pedido (10 min desde pedidoEn) ----------

test('vigencia: 9 min 59 s vale, 10 min 1 s no', () => {
  const vale = sap.sapPedidoVigente(AHORA - (9 * 60 + 59) * 1000, 'pasivo', '', AHORA)
  assert.notStrictEqual(vale, null)
  assert.strictEqual(vale.sapPedido, new Date(AHORA - (9 * 60 + 59) * 1000).toISOString())
  assert.strictEqual(vale.sapAccion, 'pasivo')
  assert.strictEqual(vale.sapTcode, undefined)
  assert.strictEqual(sap.sapPedidoVigente(AHORA - (10 * 60 + 1) * 1000, 'pasivo', '', AHORA), null)
})

test('acción fuera de lista → null', () => {
  assert.strictEqual(sap.sapPedidoVigente(AHORA, 'borrar', '', AHORA), null)
  assert.strictEqual(sap.sapPedidoVigente(AHORA, undefined, '', AHORA), null)
})

test('pantalla con tcode fuera del catálogo → null; con tcode del catálogo → lo lleva', () => {
  assert.strictEqual(sap.sapPedidoVigente(AHORA, 'pantalla', 'ZZZZ99', AHORA), null)
  assert.strictEqual(sap.sapPedidoVigente(AHORA, 'pantalla', '', AHORA), null)
  const ok = sap.sapPedidoVigente(AHORA, 'pantalla', TCODE_OK, AHORA)
  assert.strictEqual(ok.sapAccion, 'pantalla')
  assert.strictEqual(ok.sapTcode, TCODE_OK)
})

// ---------- validación del resultado ----------

test('resultado válido pasa', () => {
  const v = sap.validarSap(resultado())
  assert.strictEqual(v.ok, true)
  assert.strictEqual(v.datos.host, '64')
})

test('resultado: json roto no pasa', () => {
  const v = sap.validarSap(resultado({ json: '{"a":' }))
  assert.strictEqual(v.ok, false)
  assert.match(v.error, /json no parsea/)
})

test('resultado: json que no es objeto (lista o número) no pasa', () => {
  assert.strictEqual(sap.validarSap(resultado({ json: '[1,2]' })).ok, false)
  assert.strictEqual(sap.validarSap(resultado({ json: '42' })).ok, false)
})

test('resultado: json enorme (> 480.000) no pasa', () => {
  const grande = '{"a":"' + 'x'.repeat(sap.SAP_JSON_MAX) + '"}'
  assert.ok(grande.length > sap.SAP_JSON_MAX)
  const v = sap.validarSap(resultado({ json: grande }))
  assert.strictEqual(v.ok, false)
  assert.match(v.error, /demasiado grande/)
})

test('resultado: error fuera de la lista cerrada no pasa', () => {
  const v = sap.validarSap(resultado({ json: '', error: 'se-rompio' }))
  assert.strictEqual(v.ok, false)
  assert.match(v.error, /fuera de la lista/)
})

test('resultado: error de la lista pasa con json vacío', () => {
  const v = sap.validarSap(resultado({ json: '', error: 'tiempo-agotado' }))
  assert.strictEqual(v.ok, true)
  assert.strictEqual(v.datos.error, 'tiempo-agotado')
})

test('resultado: ni json ni error no pasa', () => {
  const v = sap.validarSap(resultado({ json: '', error: '' }))
  assert.strictEqual(v.ok, false)
  assert.match(v.error, /sin json ni error/)
})

test('resultado: tcode fuera del catálogo no pasa (con pantalla)', () => {
  const v = sap.validarSap(resultado({ accion: 'pantalla', tcode: 'ZZZZ99' }))
  assert.strictEqual(v.ok, false)
  assert.match(v.error, /fuera del catálogo/)
})

test('resultado: tcode con pantalla del catálogo pasa; tcode con pasivo no', () => {
  assert.strictEqual(sap.validarSap(resultado({ accion: 'pantalla', tcode: TCODE_OK })).ok, true)
  assert.strictEqual(sap.validarSap(resultado({ accion: 'pasivo', tcode: TCODE_OK })).ok, false)
})

test('resultado: consola se recorta a 400; host solo 64 o 32', () => {
  const v = sap.validarSap(resultado({ consola: 'c'.repeat(900) }))
  assert.strictEqual(v.datos.consola.length, 400)
  assert.strictEqual(sap.validarSap(resultado({ host: '16' })).ok, false)
})

// ---------- docSap ----------

test('docSap: pasivo, adjuntar, pantalla con tcode', () => {
  assert.strictEqual(sap.docSap('chonchi', 'pasivo', ''), 'chonchi__pasivo')
  assert.strictEqual(sap.docSap('chonchi', 'adjuntar', ''), 'chonchi__adjuntar')
  assert.strictEqual(sap.docSap('chonchi', 'pantalla', 'MB52'), 'chonchi__pantalla__MB52')
})

test('docSap: puesto mal formado, pantalla sin tcode o acción rara → null', () => {
  assert.strictEqual(sap.docSap('Chonchi!', 'pasivo', ''), null)
  assert.strictEqual(sap.docSap('chonchi', 'pantalla', ''), null)
  assert.strictEqual(sap.docSap('chonchi', 'otra', ''), null)
})

// ---------- latido ----------

test('latido: log de más de 30 líneas se queda con las últimas 30 y cada una ≤ 200', () => {
  const log = Array.from({ length: 35 }, (_, i) => `L${i}-` + 'z'.repeat(300))
  const v = sap.validarLatido(latido({ log }))
  assert.strictEqual(v.ok, true)
  assert.strictEqual(v.datos.log.length, 30)
  assert.ok(v.datos.log[0].startsWith('L5-'))
  assert.ok(v.datos.log[29].startsWith('L34-'))
  assert.ok(v.datos.log.every((l) => l.length <= 200))
})

test('latido: versión, sapAbierto y tipos mal → error', () => {
  assert.strictEqual(sap.validarLatido(latido({ version: 'e1.3' })).ok, false)
  assert.strictEqual(sap.validarLatido(latido({ sapAbierto: 'si' })).ok, false)
  assert.strictEqual(sap.validarLatido(latido({ log: [1, 2] })).ok, false)
  assert.strictEqual(sap.validarLatido(latido({ v: 2 })).ok, false)
  assert.strictEqual(sap.validarLatido(latido()).ok, true)
})

// ---------- versión ----------

test('versión: s1.0 → s1.1 actualiza; s1.1 → s1.0 no (no hay bajada)', () => {
  const publicado = { version: 's1.1' }
  const incluido = { version: 's1.1', sha256: 'abc' }
  const sube = sap.actualizacionVigente(publicado, incluido, 's1.0')
  assert.deepStrictEqual(sube, { version: 's1.1', sha256: 'abc' })
  assert.strictEqual(sap.actualizacionVigente({ version: 's1.0' }, { version: 's1.0', sha256: 'x' }, 's1.1'), null)
})

test('versión: misma versión en planta no actualiza; sin versión en planta, se ofrece', () => {
  const pub = { version: 's1.1' }
  const inc = { version: 's1.1', sha256: 'abc' }
  assert.strictEqual(sap.actualizacionVigente(pub, inc, 's1.1'), null)
  assert.notStrictEqual(sap.actualizacionVigente(pub, inc), null)
})

test('versión: compara números, no texto (s1.9 < s1.10)', () => {
  const r = sap.actualizacionVigente({ version: 's1.10' }, { version: 's1.10', sha256: 'h' }, 's1.9')
  assert.notStrictEqual(r, null)
})

test('versión: publicada distinta de la incluida no actualiza', () => {
  assert.strictEqual(sap.actualizacionVigente({ version: 's1.2' }, { version: 's1.1', sha256: 'h' }, 's1.0'), null)
  assert.strictEqual(sap.actualizacionVigente(null, { version: 's1.1', sha256: 'h' }, 's1.0'), null)
})

test('lector incluido: lee la línea $VERSION y el sha256 de esos bytes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-lector-'))
  const ruta = path.join(dir, 'lector-sap.ps1')
  const texto = "param()\r\n$VERSION = 's1.1'\r\nWrite-Host 'hola'\r\n"
  fs.writeFileSync(ruta, texto, 'utf8')
  const l = sap.lectorIncluido(ruta)
  assert.strictEqual(l.version, 's1.1')
  assert.strictEqual(l.bytes.toString('utf8'), texto)
  assert.match(l.sha256, /^[0-9a-f]{64}$/)
  fs.writeFileSync(ruta, "$VERSION = 'e1.3'\r\n", 'utf8')
  assert.strictEqual(sap.lectorIncluido(ruta).version, null)
  fs.rmSync(dir, { recursive: true, force: true })
})

// ---------- llave y alta (copias del espejo) ----------

test('llave: extraer el Bearer, hash sha256 y puesto por defecto', () => {
  assert.strictEqual(sap.extraerLlave(`Bearer ${LLAVE_OK}`), LLAVE_OK)
  assert.strictEqual(sap.extraerLlave('Bearer corta'), null)
  assert.strictEqual(sap.extraerLlave(undefined), null)
  assert.match(sap.hashLlave(LLAVE_OK), /^[0-9a-f]{64}$/)
  assert.strictEqual(sap.puestoDeLlave({ puesto: 'linea-2' }), 'linea-2')
  assert.strictEqual(sap.puestoDeLlave({ puesto: 'Mal Puesto' }), 'chonchi')
  assert.strictEqual(sap.puestoDeLlave({}), 'chonchi')
})

test('alta: vigencia de 25 min y código usado no vale', () => {
  assert.strictEqual(sap.motivoAltaNoVigente({ usada: false, creadaEnMs: AHORA - 24 * 60 * 1000 }, AHORA), '')
  assert.strictEqual(sap.motivoAltaNoVigente({ usada: false, creadaEnMs: AHORA - 25 * 60 * 1000 }, AHORA), 'código vencido')
  assert.strictEqual(sap.motivoAltaNoVigente({ usada: true, creadaEnMs: AHORA }, AHORA), 'código ya usado')
  assert.strictEqual(sap.motivoAltaNoVigente(null, AHORA), 'código desconocido')
})

test('latido: el log anidado del lector s1.0 ([[líneas]]) se acepta aplanado', () => {
  const v = sap.validarLatido(latido({ log: [['uno', 'dos']] }))
  assert.strictEqual(v.ok, true)
  assert.deepStrictEqual(v.datos.log, ['uno', 'dos'])
})
