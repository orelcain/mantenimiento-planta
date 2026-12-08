/**
 * `sap/sap-reconocer.vbs` EN SECO: se corre con cscript contra un SAP GUI de mentira
 * (`__tests__/sap/sap-simulado.vbs`). Prueba la plomería y las reglas de seguridad del script (ventana propia, solo
 * transacciones del catálogo, se detiene ante una emergente, nunca lee una clave); NO prueba SAP: los ids, tipos y
 * mensajes reales se confirman en planta. Solo corre en Windows (cscript); en otro sistema se salta.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')

const DIR = path.join(__dirname, '..', 'sap')
const FUENTE = fs.readFileSync(path.join(DIR, 'sap-reconocer.vbs'), 'utf8')
const CATALOGO = JSON.parse(fs.readFileSync(path.join(DIR, 'catalogo-transacciones.json'), 'utf8')).transacciones
const PRIO1 = CATALOGO.filter((t) => t.prioridad === 1).map((t) => t.tcode)
const HAY_CSCRIPT = process.platform === 'win32'
const omitir = HAY_CSCRIPT ? false : 'solo Windows (cscript)'

const ROT = 'Set rot = GetObject("SAPGUI")'
const LF = String.fromCharCode(10)
const CR = String.fromCharCode(13)

function lineas(texto) {
  return texto.split(CR + LF).join(LF).split(LF)
}

/** El script con el SAP de mentira pegado. `estricto` quita los «On Error Resume Next» que no dicen «' real». */
function arma({ estricto = false, cambia = null } = {}) {
  let s = FUENTE
  assert.strictEqual(s.split(ROT).length, 2, 'GetObject("SAPGUI") debe aparecer una sola vez')
  s = s.replace(ROT, 'Set rot = SimRot()').replace('Const ESPERA_SESION_SEG = 15', 'Const ESPERA_SESION_SEG = 2')
  if (cambia) {
    const antes = s
    s = cambia(s)
    assert.notStrictEqual(s, antes, 'el cambio a propósito no tocó nada')
  }
  if (estricto) s = lineas(s).map((l) => (l.trim() === 'On Error Resume Next' ? "' (estricto)" : l)).join(CR + LF)
  return s + CR + LF + fs.readFileSync(path.join(__dirname, 'sap', 'sap-simulado.vbs'), 'utf8')
}

function corre(guion, args) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-seco-'))
  const vbs = path.join(tmp, 'sap-reconocer.vbs')
  const salida = path.join(tmp, 'resultado.json')
  const bitacora = path.join(tmp, 'bitacora.txt')
  fs.writeFileSync(vbs, guion, 'latin1')
  const r = spawnSync('cscript.exe', ['//nologo', '//T:60', vbs, `/salida:${salida}`, `/bitacora:${bitacora}`, ...args], { encoding: 'latin1' })
  const crudo = fs.existsSync(salida) ? fs.readFileSync(salida, 'latin1') : ''
  const pasos = fs.existsSync(bitacora) ? lineas(fs.readFileSync(bitacora, 'latin1')).filter(Boolean) : []
  fs.rmSync(tmp, { recursive: true, force: true })
  return { codigo: r.status, crudo, json: crudo ? JSON.parse(crudo) : null, pasos, error: String(r.stderr || '') + String(r.stdout || '') }
}

function clases(j) {
  return Object.fromEntries(j.adjunto.tanteo.map((t) => [t.tcode, t.clase]))
}

test('el catálogo incrustado en el script es el del JSON, y el script es ASCII puro', () => {
  const m = /CATALOGO = Array\(([^)]*)\)/.exec(FUENTE)
  assert.ok(m, 'no está el bloque CATALOGO')
  const incrustado = [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1])
  assert.deepStrictEqual(incrustado, CATALOGO.map((t) => `${t.tcode}|${t.prioridad}`))
  assert.strictEqual(new Set(CATALOGO.map((t) => t.tcode)).size, CATALOGO.length, 'tcode repetido')
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[^\x09\x0a\x0d\x20-\x7e]/.test(FUENTE), 'el script tiene un carácter que no es ASCII')
  assert.ok(!lineas(FUENTE).some((l) => l.startsWith("'@")), "una línea empieza con '@ y cortaría el here-string del lector")
})

test('pasivo real: no se adjunta a nada y deja un JSON válido', { skip: omitir }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-pasivo-'))
  const vbs = path.join(tmp, 'sap-reconocer.vbs')
  const salida = path.join(tmp, 'resultado.json')
  fs.writeFileSync(vbs, FUENTE, 'latin1')
  const r = spawnSync('cscript.exe', ['//nologo', '//B', '//T:60', vbs, '/accion:pasivo', `/salida:${salida}`], { encoding: 'utf8' })
  const j = JSON.parse(fs.readFileSync(salida, 'latin1'))
  fs.rmSync(tmp, { recursive: true, force: true })
  assert.strictEqual(r.status, 0)
  assert.strictEqual(j.accion, 'pasivo')
  assert.ok(j.pasivo.host)
  assert.ok(Array.isArray(j.pasivo.procesos))
  assert.ok(j.pasivo.sesionWinLector >= 0, 'no encontró su propia sesión de Windows')
  assert.strictEqual(j.adjunto, undefined)
})

test('adjuntar, caso normal y sin tolerar errores: ventana propia, menú, SU56 y solo prioridad 1', { skip: omitir }, () => {
  const r = corre(arma({ estricto: true }), ['/accion:adjuntar', '/escenario:normal'])
  assert.ok(r.json, 'el script reventó en modo estricto: ' + r.error)
  assert.strictEqual(r.error.trim(), '', 'el script escribió algo en la consola')
  const a = r.json.adjunto
  assert.strictEqual(a.estado, 'ok')
  assert.deepStrictEqual(a.propia, { id: '/app/con[0]/ses[1]', inicio: 'SESSION_MANAGER', cerrada: true })
  assert.strictEqual(a.conexiones[0].sesiones[0].usuario, 'OPEREZ')
  assert.strictEqual(a.conexiones[0].sesiones[0].transaccion, 'MIGO')
  assert.strictEqual(a.menu.estado, 'ok')
  assert.strictEqual(a.menu.nodos.length, 8)
  assert.strictEqual(a.menu.truncado, false)
  const textos = a.menu.nodos.map((n) => n.x)
  assert.ok(textos.includes('Menú de usuario para OPEREZ'), 'la tilde no viajó bien')
  assert.ok(textos.includes('Avisos "de planta" \\ PM'), 'comillas o barra mal escapadas')
  assert.strictEqual(a.su56.clase, 'abierta')
  assert.deepStrictEqual(a.tanteo.map((t) => t.tcode), PRIO1.filter((t) => t !== 'SU56'))
  assert.deepStrictEqual(clases(r.json), {
    MB52: 'abierta', MB51: 'abierta', ME2M: 'abierta', ME5A: 'denegada', IW29: 'abierta', IW39: 'denegada',
    IW13: 'denegada', IH08: 'abierta', IB03: 'denegada', IP24: 'denegada', SE16N: 'no-existe',
  })
  assert.strictEqual(a.tanteo[0].objetos[1].x, 'Centro')
  assert.strictEqual(a.detenidoPor, '')
  assert.ok(!r.crudo.includes('no-debe-salir'), 'salió el texto de un campo de clave')
  // eslint-disable-next-line no-control-regex
  assert.ok(!/[^\x20-\x7e]/.test(r.crudo), 'el JSON no quedó en ASCII')
  // Reglas de seguridad, leídas de lo que el script le HIZO al SAP de mentira:
  const intros = r.pasos.filter((p) => p.includes(' intro '))
  assert.ok(intros.length > 0)
  assert.ok(intros.every((p) => p.startsWith('/app/con[0]/ses[1] ')), 'navegó en una ventana de la persona')
  const permitidos = new Set(['/n', ...PRIO1.map((t) => '/n' + t)])
  assert.ok(intros.every((p) => permitidos.has(p.split(' intro ')[1])), 'mandó un comando fuera del catálogo')
  assert.deepStrictEqual(r.pasos.filter((p) => p.endsWith(' crea')), ['/app/con[0]/ses[0] crea'])
  assert.deepStrictEqual(r.pasos.filter((p) => p.endsWith(' cierra')), ['/app/con[0]/ses[1] cierra'])
  assert.ok(r.pasos.filter((p) => p.includes(' tecla ')).every((p) => p.endsWith(' tecla 0')), 'pulsó algo más que Intro')
})

for (const [escenario, estado] of [
  ['sin-objeto', 'sin-objeto'], ['sin-motor', 'sin-motor'], ['sin-conexion', 'sin-conexion'],
  ['apagado-servidor', 'apagado-servidor'], ['sin-sesion-iniciada', 'sin-sesion-iniciada'],
  ['ocupadas', 'sesiones-ocupadas'], ['max-modos', 'sin-sesion-propia'],
]) {
  test(`adjuntar con «${escenario}»: lo dice y no toca nada`, { skip: omitir }, () => {
    const r = corre(arma(), ['/accion:adjuntar', `/escenario:${escenario}`])
    assert.strictEqual(r.codigo, 0)
    assert.strictEqual(r.json.adjunto.estado, estado)
    assert.strictEqual(r.json.adjunto.tanteo, undefined)
    assert.deepStrictEqual(r.pasos.filter((p) => !p.endsWith(' crea')), [], 'tocó SAP sin tener ventana propia')
  })
}

test('una ventana emergente: guarda su texto, la cancela y se detiene', { skip: omitir }, () => {
  const r = corre(arma(), ['/accion:adjuntar', '/escenario:emergente'])
  const a = r.json.adjunto
  assert.strictEqual(a.detenidoPor, 'emergente en ME2M')
  assert.deepStrictEqual(a.tanteo.map((t) => t.tcode), ['MB52', 'MB51', 'ME2M'])
  assert.strictEqual(a.tanteo[2].clase, 'emergente')
  assert.strictEqual(a.tanteo[2].emergente.titulo, 'Información')
  assert.strictEqual(a.tanteo[2].emergente.objetos[1].x, 'Aviso del sistema')
  assert.ok(r.pasos.includes('/app/con[0]/ses[1]/wnd[1] tecla 12'), 'no canceló la emergente con F12')
  assert.strictEqual(a.propia.cerrada, true)
})

test('todo denegado: lo clasifica y cierra su ventana', { skip: omitir }, () => {
  const r = corre(arma(), ['/accion:adjuntar', '/escenario:denegadas'])
  const a = r.json.adjunto
  assert.strictEqual(a.su56.clase, 'denegada')
  assert.strictEqual(a.su56.msg.id, 'S#')
  assert.ok(a.tanteo.every((t) => t.clase === (t.tcode === 'SE16N' ? 'no-existe' : 'denegada')))
  assert.strictEqual(a.propia.cerrada, true)
})

test('pantalla: solo acepta una transacción del catálogo', { skip: omitir }, () => {
  const fuera = corre(arma(), ['/accion:pantalla', '/tcode:SE38', '/escenario:normal'])
  assert.strictEqual(fuera.codigo, 2)
  assert.strictEqual(fuera.json.error, 'tcode-fuera-de-catalogo')
  assert.deepStrictEqual(fuera.pasos, [])
  const una = corre(arma({ estricto: true }), ['/accion:pantalla', '/tcode:mb52', '/escenario:normal'])
  assert.strictEqual(una.codigo, 0)
  assert.strictEqual(una.json.adjunto.menu, null)
  assert.deepStrictEqual(clases(una.json), { MB52: 'abierta' })
  assert.deepStrictEqual(una.pasos.filter((p) => p.includes(' intro ')).map((p) => p.split(' intro ')[1]), ['/nMB52', '/n'])
  const mala = corre(arma(), ['/accion:borrar', '/escenario:normal'])
  assert.strictEqual(mala.json.error, 'accion-desconocida')
  assert.deepStrictEqual(mala.pasos, [])
})

test('ventana nueva dudosa (dos a la vez, o CreateSession falló): no navega ni cierra nada', { skip: omitir }, () => {
  for (const esc of ['ventana-ajena', 'falla-crear']) {
    const r = corre(arma(), ['/accion:adjuntar', '/escenario:' + esc])
    assert.strictEqual(r.json.adjunto.estado, 'sin-sesion-propia', esc)
    assert.deepStrictEqual(r.pasos, ['/app/con[0]/ses[0] crea'], esc)
  }
})

test('sin campo de comando no pulsa Intro, se detiene y cierra su ventana', { skip: omitir }, () => {
  const r = corre(arma(), ['/accion:adjuntar', '/escenario:sin-okcd'])
  assert.deepStrictEqual(r.pasos.filter((p) => !p.includes(' expande ')), ['/app/con[0]/ses[0] crea', '/app/con[0]/ses[1] cierra'])
  assert.strictEqual(r.json.adjunto.su56.clase, 'error')
  assert.strictEqual(r.json.adjunto.detenidoPor, 'error al abrir SU56')
})

test('tope de tiempo: deja de probar transacciones, cierra su ventana y entrega lo que alcanzó', { skip: omitir }, () => {
  const r = corre(arma({ cambia: (s) => s.replace('Const TOPE_TANTEO_SEG = 100', 'Const TOPE_TANTEO_SEG = -1') }), ['/accion:adjuntar', '/escenario:normal'])
  assert.deepStrictEqual(r.json.adjunto.tanteo, [])
  assert.match(r.json.adjunto.detenidoPor, /^tope de tiempo/)
  assert.strictEqual(r.json.adjunto.propia.cerrada, true)
})

// «Un verificador que no se rompió a propósito no cuenta»: tres roturas que estas pruebas deben cazar.
test('rotura a propósito: una variable mal escrita revienta en modo estricto', { skip: omitir }, () => {
  const roto = arma({ estricto: true, cambia: (s) => s.replace('low = LCase(mx & "")', 'lowx = LCase(mx & "")') })
  const r = corre(roto, ['/accion:adjuntar', '/escenario:normal'])
  // cscript sale con código 0 aunque el script reviente: la señal es que no deja JSON y el error va a la consola.
  assert.strictEqual(r.json, null)
  assert.ok(r.error.includes('lowx'), 'la consola no nombra la variable: ' + r.error)
})

test('rotura a propósito: navegar en la ventana de la persona se ve en la bitácora', { skip: omitir }, () => {
  const roto = arma({ cambia: (s) => s.replace('menuJ = LeeMenu(propia)', 'menuJ = LeeMenu(propia) : su56J = Tantea(base, "MB52", TOPE_OBJ, False)') })
  const r = corre(roto, ['/accion:adjuntar', '/escenario:normal'])
  assert.ok(r.pasos.some((p) => p.startsWith('/app/con[0]/ses[0] intro ')), 'la rotura no navegó en ses[0]: la prueba de arriba no cazaría nada')
})

test('rotura a propósito: sin el filtro del catálogo, «pantalla» abriría cualquier transacción', { skip: omitir }, () => {
  const roto = arma({ cambia: (s) => s.split('PrioridadDe(gTcode) = 0').join('False').split('If PrioridadDe(tcode) = 0 Then').join('If False Then') })
  const r = corre(roto, ['/accion:pantalla', '/tcode:SE38', '/escenario:normal'])
  assert.ok(r.pasos.some((p) => p.endsWith(' intro /nSE38')), 'la rotura no abrió SE38: la prueba del catálogo no cazaría nada')
})
