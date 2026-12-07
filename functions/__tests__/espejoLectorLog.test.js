/**
 * Lector e1.16.1 · log a distancia: prueba `Hasta-Log`, `Limpia-LineaLog`, `Lineas-Log` y `Atiende-Log` del
 * `espejo/lector-espejo.ps1` que sirve la función, ejecutándolas en PowerShell. `Post-Log` y `Lee-LineasLog` (red y
 * disco) se reemplazan por funciones falsas.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')

const BOM = String.fromCharCode(0xfeff)
const CR = String.fromCharCode(13)
const LF = String.fromCharCode(10)
const LECTOR = fs.readFileSync(path.join(__dirname, '..', 'espejo', 'lector-espejo.ps1'), 'utf8').replace(BOM, '').split(CR + LF).join(LF)

function funcion(nombre) {
  const i = LECTOR.indexOf(`\nfunction ${nombre}(`) >= 0 ? LECTOR.indexOf(`\nfunction ${nombre}(`) : LECTOR.indexOf(`\nfunction ${nombre} {`)
  assert.ok(i >= 0, `no está la función ${nombre}`)
  const f = LECTOR.indexOf('\n}\n', i)
  return LECTOR.slice(i + 1, f + 2)
}
function linea(re) {
  const m = re.exec(LECTOR)
  assert.ok(m, `no está ${re}`)
  return m[0] + '\n'
}

function powershell() {
  for (const exe of process.platform === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh']) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' })
    if (r.status === 0) return exe
  }
  return null
}
const PS = powershell()

function correr(guion) {
  const base = "[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)\n$script:logs = @()\nfunction Log([string]$m) { $script:logs += $m }\n"
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-log-'))
  const archivo = path.join(dir, 'casos.ps1')
  fs.writeFileSync(archivo, BOM + (base + `$dir = '${dir}'\n` + guion).split(LF).join(CR + LF), 'utf8')
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr)
  assert.strictEqual(r.stderr.trim(), '')
  return r.stdout.replace(/\r/g, '').trim().split('\n')
}

const CONST = [
  /^\$LOG_PREFIJOS = .*$/m, /^\$LOG_CUPOS = .*$/m, /^\$LOG_LARGO = .*$/m,
].map(linea).join('')

test('la versión es e1.16.2; Envia lee logPedido/logHasta; el ciclo atiende el log tras recuperar y antes de minimizar', () => {
  assert.match(LECTOR, /^\$VERSION = 'e1\.16\.2'$/m)
  assert.ok(LECTOR.includes("    $script:logPedido = Iso-Pedido $cuerpoResp 'logPedido'\n    $script:logHasta = Hasta-Log $cuerpoResp\n"))
  const iRec = LECTOR.indexOf("    Log ('recuperar: error ' + $_.Exception.Message)\n  }\n  # e1.16.1: pedido de log")
  const iLog = LECTOR.indexOf('  try { [void](Atiende-Log) } catch {')
  const iMin = LECTOR.indexOf('  try { Minimiza-Matrix } catch { }', iLog)
  assert.ok(iRec > 0 && iLog > iRec && iMin > iLog)
  assert.ok(LECTOR.includes("$archivoLogPedido = Join-Path $dir 'log-pedido.txt'\n"))
  // El envío del log no pasa por Envia (no pisa vivo, Puerta 0 ni recuperar) y no termina el lector.
  const bloque = ['Post-Log', 'Atiende-Log', 'Lineas-Log', 'Limpia-LineaLog'].map(funcion).join('\n')
  assert.doesNotMatch(bloque, /\bEnvia\b|Marca-Revocada|SendKeys|SetFocus|keybd_event/)
})

test('Hasta-Log: solo «AAAA-MM-DD HH:MM» del texto crudo', { skip: !PS && 'sin PowerShell' }, () => {
  assert.deepStrictEqual(correr(funcion('Hasta-Log') + [
    "'[' + (Hasta-Log '{\"ok\":true,\"logPedido\":\"2026-12-07T05:19:00.000Z\",\"logHasta\":\"2026-12-07 02:45\"}') + ']'",
    "'[' + (Hasta-Log '{\"ok\":true,\"logHasta\":\"2026-12-07T02:45\"}') + ']'",
    "'[' + (Hasta-Log '{\"ok\":true}') + ']'",
    "'[' + (Hasta-Log '') + ']'",
  ].join('\n') + '\n'), ['[2026-12-07 02:45]', '[]', '[]', '[]'])
})

test('Limpia-LineaLog: sin llave ni rutas del usuario; una línea larga guarda cabeza y cola', { skip: !PS && 'sin PowerShell' }, () => {
  const out = correr(CONST + funcion('Limpia-LineaLog') + [
    "$script:llave = 'LLAVE-SECRETA-0123456789'",
    "$env:LOCALAPPDATA = 'C:\\Users\\Pepe\\AppData\\Local'",
    "$env:USERPROFILE = 'C:\\Users\\Pepe'",
    "$dir = 'C:\\Users\\Pepe\\AppData\\Local\\espejo-grader'",
    "Limpia-LineaLog 'x Bearer LLAVE-SECRETA-0123456789 y'",
    "Limpia-LineaLog 'Arranque dir=c:\\users\\pepe\\appdata\\local\\espejo-grader fin'",
    "Limpia-LineaLog 'recuperar: error C:\\Users\\Pepe\\Desktop\\a.txt'",
    "Limpia-LineaLog 'recuperar: error D:\\Usuarios\\Otra\\x'",
    "$l = Limpia-LineaLog ('recuperar: paso 4: [' + ('n' * 3000) + '], al frente=True, fusionado por nombre=ítem 9')",
    "$l.Length",
    "$l.EndsWith('al frente=True, fusionado por nombre=ítem 9')",
    "$l.StartsWith('recuperar: paso 4: [')",
  ].join('\n') + '\n')
  assert.deepStrictEqual(out, [
    'x Bearer *** y',
    'Arranque dir=<dir> fin',
    'recuperar: error %USERPROFILE%\\Desktop\\a.txt',
    'recuperar: error %USERPROFILE%\\x',
    '1500',
    'True',
    'True',
  ])
})

test('Lineas-Log: prefijos fijos, hasta la hora pedida, cupo por prefijo y en el orden del archivo', { skip: !PS && 'sin PowerShell' }, () => {
  const lineas = [
    '2026-12-07 02:10:00 Arranque e1.15 (normal)',
    '2026-12-07 02:15:00 ciclo: filas-pieza leídas=0 error=otro-informe',
    '2026-12-07 02:19:01 recuperar: paso 4: 9 ítems, al frente=True, fusionado por nombre=ítem 9',
    '2026-12-07 02:19:40 recuperar: pedido 2026-12-07T05:15:00Z paso=6/6 recuperado',
    '2026-12-07 02:20:00 periodo (auto): ok desde «Últimas 24 horas»',
    '2026-12-07 02:20:05 p0: nada',
    '2026-12-07 02:44:59 recuperar: espera-uso',
    '2026-12-07 02:46:00 recuperar: espera-uso (después del tope)',
    '2026-12-07 02:50:00 ciclo: después',
  ]
  const ps = '$l = [string[]]@(' + lineas.map((x) => `'${x}'`).join(', ') + ')\n'
  const fns = CONST + funcion('Limpia-LineaLog') + funcion('Lineas-Log') + '$script:llave = \'\'\n' + ps
  assert.deepStrictEqual(correr(fns + "Lineas-Log $l '2026-12-07 02:45'\n"), [lineas[1], lineas[2], lineas[3], lineas[4], lineas[6]])
  assert.deepStrictEqual(correr(fns + "Lineas-Log $l ''\n"), [lineas[1], lineas[2], lineas[3], lineas[4], lineas[6], lineas[7], lineas[8]])
  // Cupo 2 de «recuperar:»: quedan las 2 últimas hasta la hora; las otras no se pierden por las de recuperar.
  assert.deepStrictEqual(correr(fns + "$LOG_CUPOS = [int[]]@(2, 30, 40)\nLineas-Log $l '2026-12-07 02:45'\n"), [lineas[1], lineas[3], lineas[4], lineas[6]])
  // «Recuperar:» con mayúscula, sin hora o con un prefijo parecido no entran.
  assert.deepStrictEqual(correr(fns + "Lineas-Log ([string[]]@('2026-12-07 02:19:40 Recuperar: x', 'recuperar: sin hora', '2026-12-07 02:19:40 recuperarX')) ''\n'[fin]'\n"), ['[fin]'])
})

const FALSOS = [
  "$equipo = 'CH-MANT-P07'",
  '$UTF8 = New-Object System.Text.UTF8Encoding($false)',
  "$archivoLogPedido = Join-Path $dir 'log-pedido.txt'",
  "$script:llave = ''",
  "$script:codigo = 200; $script:posts = @()",
  "function Lee-LineasLog { return ,[string[]]@('2026-12-07 02:19:40 recuperar: paso=6/6 recuperado', '2026-12-07 02:20:00 otra cosa', '2026-12-07 02:21:00 ciclo: error=Tabla vacía') }",
  'function Post-Log([byte[]]$bytes) { $script:posts += $UTF8.GetString($bytes); return $script:codigo }',
].join('\n') + '\n'

test('Atiende-Log: manda una vez por pedido, con su hasta; con 200 o 400 queda atendido, con otro código reintenta', { skip: !PS && 'sin PowerShell' }, () => {
  const fns = CONST + ['Limpia-LineaLog', 'Lineas-Log', 'Atiende-Log'].map(funcion).join('') + FALSOS
  const out = correr(fns + [
    "$script:logPedido = ''; $script:logHasta = ''",
    "'a:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    "$script:logPedido = '2026-12-07T05:19:00.000Z'; $script:logHasta = '2026-12-07 02:45'; $script:codigo = -1",
    "'b:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    "$script:codigo = 200",
    "'c:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    "'d:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    // Sobre el JSON crudo: PowerShell 7 convertiría el ISO a fecha con ConvertFrom-Json.
    '$c = [string]$script:posts[1]',
    "'cuerpo:' + $c.Contains('\"v\":1') + $c.Contains('\"equipo\":\"CH-MANT-P07\"') + $c.Contains('\"pedido\":\"2026-12-07T05:19:00.000Z\"') + $c.Contains('\"hasta\":\"2026-12-07 02:45\"') + $c.Contains('\"lineas\":[\"2026-12-07 02:19:40 recuperar: paso=6/6 recuperado\",\"2026-12-07 02:21:00 ciclo: error=Tabla vacía\"]')",
    // e1.16.2: una entrada por línea del log (e1.16.1 las unía en una sola y la función respondía 400).
    "$script:logPedido = '2026-12-07T06:00:00.000Z'; $script:logHasta = ''; $script:codigo = 400",
    "'e:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    "'f:' + (Atiende-Log) + ' posts=' + $script:posts.Count",
    "($script:logs | Select-Object -Last 1)",
  ].join('\n') + '\n')
  assert.deepStrictEqual(out, [
    'a: posts=0',
    'b:-1 posts=1',
    'c:200 posts=2',
    'd: posts=2',
    'cuerpo:TrueTrueTrueTrueTrue',
    'e:400 posts=3',
    'f: posts=3',
    'log: pedido 2026-12-07T06:00:00.000Z hasta «»: 2 líneas, HTTP 400',
  ])
})
