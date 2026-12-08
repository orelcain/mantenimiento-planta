/**
 * Lector SAP s1.0 (`functions/sap/lector-sap.ps1`): prueba `Atiende-Pedido`, `Atiende-Corrida`, `Envia-Latido`, las
 * esperas y el cierre por PID, ejecutando las funciones REALES del .ps1 en PowerShell. Los dobles reemplazan solo lo
 * que toca el mundo (lanzar el hijo, el POST, los procesos, el reloj). Incluye pruebas de mutación: cambian el texto
 * del lector en memoria y comprueban que el caso correspondiente deja de cumplirse.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const { leerIncrustado, vbsNormalizado, RUTA_PS1, RUTA_VBS } = require('../sap/incrustar.cjs')

const BOM = String.fromCharCode(0xfeff)
const CR = String.fromCharCode(13)
const LF = String.fromCharCode(10)
const LECTOR = fs.readFileSync(RUTA_PS1, 'utf8').replace(BOM, '').split(CR + LF).join(LF)

// Parámetros y bloque del .vbs: desde «$VERSION = » hasta la marca de fin de parámetros (incluida).
function region(texto) {
  const i = texto.indexOf("\n$VERSION = ")
  const f = texto.indexOf('\n# ---- Fin de parámetros ----')
  assert.ok(i >= 0 && f > i, 'no están los parámetros del lector')
  return texto.slice(i + 1, f + '\n# ---- Fin de parámetros ----'.length) + '\n'
}
function funcion(texto, nombre) {
  const a = texto.indexOf(`\nfunction ${nombre}(`) >= 0 ? texto.indexOf(`\nfunction ${nombre}(`) : texto.indexOf(`\nfunction ${nombre} {`)
  assert.ok(a >= 0, `no está la función ${nombre}`)
  const f = texto.indexOf('\n}\n', a)
  return texto.slice(a + 1, f + 2)
}

// Funciones reales que prueba el arnés. Las que tocan el mundo (lanzar, POST, procesos, espera, reloj) son dobles.
const FUNCIONES = [
  'Log', 'Revisa-Detener', 'Marca-Revocada', 'Escribe-Latido', 'Recorta', 'Iso-Pedido', 'Campo-Sap', 'Asegura-SapDir',
  'Borra-Archivos', 'Borra-Corrida', 'Lee-Texto', 'Lee-Corrida', 'Escribe-Corrida', 'Escribe-Vbs', 'Consola-Sap',
  'Corrida-Accion', 'Ultimas-Lineas', 'Envia-Latido', 'Espera-Latido', 'Envia-Corrida', 'Atiende-Corrida',
  'Lanza-Corrida', 'Atiende-Pedido', 'Atiende-Sap', 'Revisa-Sap-Pendiente', 'Cierra-Cscript',
]

const DOBLES = `
$script:ahora = [datetime]'2026-12-08T10:00:00'
$script:lanzados = @()
$script:lanzaFalla = $false
$script:pidLanzado = 4242
$script:enviados = @()
$script:codigoPost = 200
$script:vivos = @()
$script:cscripts = @()
$script:cierres = @()
$script:esperas = @()
$script:codigoLatido = 200
$script:cuerpoLatido = '{"ok":true}'
function Ahora { return $script:ahora }
function Lanza-Sap([string]$exe, [string]$argumentos, [string]$archSalida, [string]$archError) {
  $script:lanzados += ,@($exe, $argumentos)
  if ($script:lanzaFalla) { throw 'lanzamiento fallido (prueba)' }
  return $script:pidLanzado
}
function Post-Sap($sap) { $script:enviados += ,$sap; return $script:codigoPost }
function Post-Latido([byte[]]$bytes) { return @{ code = $script:codigoLatido; cuerpo = $script:cuerpoLatido } }
function Proceso-Vivo([int]$idProc) { return ($script:vivos -contains $idProc) }
function Es-Cscript([int]$idProc) { return ($script:cscripts -contains $idProc) }
function Cierra-Pid([int]$id, [double]$seg) { $script:cierres += $id; return 'cerro' }
function Espera([double]$seg) { $script:esperas += $seg }
function Sap-Abierto { return [bool]$script:sapAbierto }
function Modo-Arranque { return 'manual' }
function Muestra($x) { Write-Output (ConvertTo-Json -InputObject $x -Depth 6 -Compress) }
`

function powershell() {
  for (const exe of process.platform === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh']) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' })
    if (r.status === 0) return exe
  }
  return null
}
const PS = powershell()
const SIN_PS = !PS && 'sin PowerShell'
// cscript.exe sale de %SystemRoot%: en el CI (Linux con pwsh) esa ruta no existe.
const SIN_WINDOWS = process.platform === 'win32' ? SIN_PS : 'solo Windows (cscript)'

// Ejecuta un guion sobre el texto de lector dado. Devuelve las líneas de salida (JSON por línea si el guion usa Muestra).
// Cada corrida usa su propia carpeta temporal (SAPLECTOR_DIR), donde el lector escribe sus archivos.
function correr(texto, guion, dirFijo) {
  const dir = dirFijo || fs.mkdtempSync(path.join(os.tmpdir(), 'sap-lector-'))
  const archivo = path.join(dir, 'casos.ps1')
  const cuerpo = [
    '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
    '$script:sapAbierto = $false',
    region(texto),
    "$script:llave = 'LLAVE-SECRETA-PRUEBA'",
    ...FUNCIONES.map((f) => funcion(texto, f)),
    DOBLES,
    guion.join('\n'),
  ].join('\n')
  fs.writeFileSync(archivo, BOM + cuerpo.split(LF).join(CR + LF), 'utf8')
  const entorno = { ...process.env, SAPLECTOR_DIR: dir, SAPLECTOR_EQUIPO: 'PCTEST', SystemRoot: process.env.SystemRoot || 'C:\\Windows' }
  delete entorno.SAPLECTOR_CADA
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8', env: entorno })
  } finally { if (!dirFijo) fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr)
  return r.stdout.replace(/\r/g, '').trim().split('\n').filter((l) => l !== '')
}

// Guion de partida: a las 10:00, pedido vigente con la acción dada, sin corrida ni archivos.
function pedido(accion = 'adjuntar', tcode = '', iso = '2026-12-08T10:05:00.000Z') {
  return [
    `$script:sapPedido = '${iso}'`,
    `$script:sapAccion = '${accion}'`,
    `$script:sapTcode = '${tcode}'`,
  ]
}
const DIRVBS = (dir) => path.join(dir, 'sap', 'sap-reconocer.vbs')

// ---------- Guardarraíles por texto (no necesitan PowerShell) ----------

test('versión s1.0 y sin lo que es de Matrix ni de la pantalla', () => {
  assert.match(LECTOR, /^\$VERSION = 's1\.0'$/m)
  for (const prohibido of [/UIAutomation/, /SetThreadExecutionState/, /Write-Host/, /DETACHED_PROCESS/, /Stop-Process/]) {
    assert.doesNotMatch(LECTOR, prohibido)
  }
  assert.doesNotMatch(LECTOR, /^'@/m, 'una línea que empieza con \'@ rompe el instalador')
  assert.doesNotMatch(LECTOR, /@@/, 'el instalador rechaza «@@»')
  assert.doesNotMatch(LECTOR, /\t/, 'el instalador rechaza tabuladores')
})

test('el hijo corre oculto (sin DETACHED_PROCESS) y nunca con //B', () => {
  assert.match(funcion(LECTOR, 'Lanza-Sap'), /-WindowStyle Hidden/)
  assert.match(funcion(LECTOR, 'Lanza-Corrida'), /'\/\/nologo \/\/T:150 "/)
  assert.doesNotMatch(funcion(LECTOR, 'Lanza-Corrida'), /\/\/B/)
})

test('bloque incrustado == .vbs (byte a byte con fin de línea normalizado)', () => {
  const vbs = vbsNormalizado(fs.readFileSync(RUTA_VBS, 'utf8'))
  assert.strictEqual(leerIncrustado(fs.readFileSync(RUTA_PS1)), vbs)
})

test('el bloque incrustado, evaluado por PowerShell, reproduce el .vbs', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-bloque-'))
  const salida = path.join(dir, 'vbs.txt')
  try {
    const out = correr(LECTOR, [`[IO.File]::WriteAllText('${salida.replace(/'/g, "''")}', $SAP_VBS + "\`n", [Text.Encoding]::ASCII)`])
    assert.deepStrictEqual(out, [])
    const leido = fs.readFileSync(salida, 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '')
    assert.strictEqual(leido, vbsNormalizado(fs.readFileSync(RUTA_VBS, 'utf8')))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

// ---------- Pruebas en PowerShell ----------

test('pedido nuevo lanza UNA vez con los argumentos exactos; el mismo pedido no relanza', { skip: SIN_WINDOWS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c1-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('adjuntar', 'MB52'),
      '$r1 = Atiende-Pedido',
      'Muestra @{ r = $r1; n = $script:lanzados.Count; exe = $script:lanzados[0][0]; args = $script:lanzados[0][1] }',
      'Borra-Corrida',
      '$r2 = Atiende-Pedido',
      'Muestra @{ r = $r2; n = $script:lanzados.Count }',
    ], dir)
    const [a, b] = out.map((l) => JSON.parse(l))
    assert.strictEqual(a.r, 'lanzado')
    assert.strictEqual(a.n, 1)
    assert.match(a.exe, /cscript\.exe$/)
    assert.strictEqual(a.args, `//nologo //T:150 "${DIRVBS(dir)}" /accion:adjuntar "/salida:${path.join(dir, 'sap', 'resultado.json')}" /tcode:MB52`)
    assert.strictEqual(b.r, 'atendido')
    assert.strictEqual(b.n, 1)
    assert.strictEqual(fs.readFileSync(path.join(dir, 'sap', 'atendido.txt'), 'utf8'), '2026-12-08T10:05:00.000Z')
    assert.ok(fs.readFileSync(DIRVBS(dir), 'utf8').startsWith("Option Explicit"))
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('acción desconocida o pantalla sin tcode no lanza (y el pedido queda atendido)', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c2-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('zzz', '', '2026-12-08T10:05:00.000Z'),
      '$a = Atiende-Pedido',
      ...pedido('pantalla', '', '2026-12-08T10:06:00.000Z'),
      '$b = Atiende-Pedido',
      'Muestra @{ a = $a; b = $b; n = $script:lanzados.Count }',
    ], dir)
    const r = JSON.parse(out[0])
    assert.deepStrictEqual([r.a, r.b, r.n], ['rechazado', 'rechazado', 0])
    assert.strictEqual(fs.readFileSync(path.join(dir, 'sap', 'atendido.txt'), 'utf8'), '2026-12-08T10:06:00.000Z')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('con resultado.json envía el cuerpo del contrato y limpia la corrida', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c3-'))
  try {
    const txt = '{"adjunto":{"estado":"ok"},"pasivo":{"procesos":[]}}'
    const out = correr(LECTOR, [
      ...pedido('adjuntar'),
      '$null = Atiende-Pedido',
      `[IO.File]::WriteAllText((Join-Path $sapDir 'resultado.json'), '${txt}', [Text.Encoding]::ASCII)`,
      '$r = Atiende-Corrida',
      'Muestra @{ r = $r; envio = $script:enviados[0]; corrida = (Test-Path -LiteralPath $archivoCorrida); res = (Test-Path -LiteralPath $archivoResultado) }',
    ], dir)
    const o = JSON.parse(out[0])
    assert.strictEqual(o.r, 'enviado')
    assert.deepStrictEqual(o.envio, { equipo: 'PCTEST', pedido: '2026-12-08T10:05:00.000Z', accion: 'adjuntar', tcode: '', json: txt, error: '', consola: '', host: '64' })
    assert.deepStrictEqual([o.corrida, o.res], [false, false])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

// El cuerpo viaja escapado (cada comilla pesa el doble): se mide el archivo y también el envío.
for (const [nombre, kb, trozo, esperado] of [
  ['351 KB → resultado-muy-grande', 351, 'a', 'resultado-muy-grande'],
  ['300 KB de puras comillas (600 escapado) → resultado-muy-grande', 300, '""', 'resultado-muy-grande'],
  ['340 KB normales → se envía', 340, 'a', ''],
]) {
  test('tope del resultado: ' + nombre, { skip: SIN_PS }, () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c3b-'))
    try {
      const out = correr(LECTOR, [
        ...pedido('adjuntar'),
        '$null = Atiende-Pedido',
        `[IO.File]::WriteAllText((Join-Path $sapDir 'resultado.json'), ('${trozo}' * ${(kb * 1024) / trozo.length}), [Text.Encoding]::ASCII)`,
        '$null = Atiende-Corrida',
        'Muestra @{ e = $script:enviados[0].error; n = $script:enviados[0].json.Length }',
      ], dir)
      const o = JSON.parse(out[0])
      assert.strictEqual(o.e, esperado)
      assert.strictEqual(o.n, esperado ? 0 : kb * 1024)
    } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  })
}

test('proceso terminado sin resultado → sin-resultado con la consola capturada', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c4-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('pasivo'),
      '$null = Atiende-Pedido',
      "[IO.File]::WriteAllText((Join-Path $sapDir 'error.txt'), 'Error de script: linea 12 Objeto requerido', [Text.Encoding]::ASCII)",
      '$r = Atiende-Corrida',
      'Muestra @{ r = $r; e = $script:enviados[0].error; c = $script:enviados[0].consola }',
    ], dir)
    const o = JSON.parse(out[0])
    assert.strictEqual(o.r, 'enviado')
    assert.strictEqual(o.e, 'sin-resultado')
    assert.strictEqual(o.c, 'Error de script: linea 12 Objeto requerido')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('tope vencido → cierra solo el PID de la corrida y envía tiempo-agotado', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c5-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('adjuntar'),
      '$null = Atiende-Pedido',
      '$script:vivos = @(4242); $script:cscripts = @(4242)',
      '$script:ahora = $script:ahora.AddSeconds(200)',
      '$r = Atiende-Corrida',
      'Muestra @{ r = $r; cierres = @($script:cierres); e = $script:enviados[0].error }',
    ], dir)
    const o = JSON.parse(out[0])
    assert.deepStrictEqual(o.cierres, [4242])
    assert.strictEqual(o.e, 'tiempo-agotado')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('no cierra un PID que ya no es cscript (aunque el tope esté vencido)', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c6-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('adjuntar'),
      '$null = Atiende-Pedido',
      '$script:vivos = @(4242); $script:cscripts = @()',
      '$script:ahora = $script:ahora.AddSeconds(200)',
      '$null = Atiende-Corrida',
      'Muestra @{ cierres = @($script:cierres); e = $script:enviados[0].error }',
    ], dir)
    const o = JSON.parse(out[0])
    assert.deepStrictEqual(o.cierres, [])
    assert.strictEqual(o.e, 'tiempo-agotado')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('reintento en 32 bits: una sola vez, solo si 64 bits no vio el objeto y SAP tiene procesos', { skip: SIN_WINDOWS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c7-'))
  try {
    const sinObjeto = '{"adjunto":{"estado":"sin-objeto"},"pasivo":{"procesos":["saplogon"]}}'
    const out = correr(LECTOR, [
      ...pedido('adjuntar'),
      '$null = Atiende-Pedido',
      `[IO.File]::WriteAllText((Join-Path $sapDir 'resultado.json'), '${sinObjeto}', [Text.Encoding]::ASCII)`,
      '$r1 = Atiende-Corrida',
      'Muestra @{ r = $r1; n = $script:lanzados.Count; exe = $script:lanzados[1][0]; enviados = $script:enviados.Count }',
      `[IO.File]::WriteAllText((Join-Path $sapDir 'resultado.json'), '{"adjunto":{"estado":"ok"}}', [Text.Encoding]::ASCII)`,
      '$r2 = Atiende-Corrida',
      'Muestra @{ r = $r2; n = $script:lanzados.Count; host = $script:enviados[0].host }',
    ], dir)
    const a = JSON.parse(out[0])
    assert.strictEqual(a.r, 'reintento-32')
    assert.strictEqual(a.n, 2)
    assert.match(a.exe, /SysWOW64/i)
    assert.strictEqual(a.enviados, 0)
    const b = JSON.parse(out[1])
    assert.deepStrictEqual([b.r, b.n, b.host], ['enviado', 2, '32'])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('POST fallido: conserva, reintenta solo en el latido siguiente y descarta al tercer fallo', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c8-'))
  try {
    const out = correr(LECTOR, [
      ...pedido('pasivo'),
      '$null = Atiende-Pedido',
      "[IO.File]::WriteAllText((Join-Path $sapDir 'resultado.json'), '{}', [Text.Encoding]::ASCII)",
      '$script:codigoPost = 500',
      '$s1 = Atiende-Corrida',
      '$s2 = Atiende-Corrida',                 // sin latido nuevo: no reenvía
      '$script:ahora = $script:ahora.AddSeconds(60); $null = Envia-Latido',
      '$s3 = Atiende-Corrida',                 // latido nuevo: reintenta (intento 2)
      '$script:ahora = $script:ahora.AddSeconds(60); $null = Envia-Latido',
      '$s4 = Atiende-Corrida',                 // intento 3: descarta
      'Muestra @{ s = @($s1, $s2, $s3, $s4); envios = $script:enviados.Count; corrida = (Test-Path -LiteralPath $archivoCorrida); res = (Test-Path -LiteralPath $archivoResultado); fallos = $script:sapFallos }',
    ], dir)
    const o = JSON.parse(out[0])
    assert.deepStrictEqual(o.s, ['fallo-envio', 'espera-latido', 'fallo-envio', 'descartado'])
    assert.strictEqual(o.envios, 3)
    assert.deepStrictEqual([o.corrida, o.res, o.fallos], [false, false, 0])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('espera 60 s con SAP GUI abierto y 300 s sin él', { skip: SIN_PS }, () => {
  const out = correr(LECTOR, [
    '$script:sapAbierto = $true; Espera-Latido',
    '$script:sapAbierto = $false; Espera-Latido',
    'Muestra @($script:esperas)',
  ])
  assert.deepStrictEqual(JSON.parse(out[0]), [60, 300])
})

test('403 o detener=true → el lector termina y deja REVOCADA', { skip: SIN_PS }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-c10-'))
  try {
    const out = correr(LECTOR, [
      '$script:codigoLatido = 403; $a = Envia-Latido',
      '$script:codigoLatido = 200; $script:cuerpoLatido = \'{"ok":true,"detener":true}\'; $b = Envia-Latido',
      '$script:cuerpoLatido = \'{"ok":true}\'; $c = Envia-Latido',
      'Muestra @($a, $b, $c)',
      'Muestra @((Test-Path -LiteralPath (Join-Path $dir "REVOCADA")))',
    ], dir)
    assert.deepStrictEqual(JSON.parse(out[0]), ['fin', 'fin', 'ok'])
    assert.strictEqual(JSON.parse(out[1])[0], true)
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('sapAccion y sapTcode fuera de forma → vacío; con forma válida, se conservan', { skip: SIN_PS }, () => {
  const out = correr(LECTOR, [
    '$script:cuerpoLatido = \'{"ok":true,"sapPedido":"2026-12-08T10:05:00.000Z","sapAccion":"PASIVO","sapTcode":"mb52"}\'',
    '$null = Envia-Latido',
    'Muestra @($script:sapPedido, $script:sapAccion, $script:sapTcode)',
    '$script:cuerpoLatido = \'{"ok":true,"sapAccion":"adjuntar","sapTcode":"MB52"}\'',
    '$null = Envia-Latido',
    'Muestra @($script:sapPedido, $script:sapAccion, $script:sapTcode)',
  ])
  assert.deepStrictEqual(JSON.parse(out[0]), ['2026-12-08T10:05:00.000Z', '', ''])
  assert.deepStrictEqual(JSON.parse(out[1]), ['', 'adjuntar', 'MB52'])
})

// ---------- Mutaciones: cada una debe romper el caso que protege ----------

// Reemplaza un fragmento del lector en memoria; si el fragmento no existe, la prueba de mutación no vale.
function mutar(de, a) {
  assert.ok(LECTOR.includes(de), 'el fragmento a mutar no está en el lector: ' + de.slice(0, 60))
  return LECTOR.replace(de, a)
}

test('mutación: quitar «marcar atendido antes de lanzar» hace relanzar un pedido que falló', { skip: SIN_PS }, () => {
  const marca = "  [IO.File]::WriteAllText($archivoAtendido, $pedido, $UTF8)\n"
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sap-m1-'))
  try {
    const guion = [
      ...pedido('adjuntar'),
      '$script:lanzaFalla = $true',
      '$null = Atiende-Sap',
      '$script:lanzaFalla = $false',
      '$null = Atiende-Sap',
      'Muestra @{ n = $script:lanzados.Count }',
    ]
    const bien = JSON.parse(correr(LECTOR, guion, dir)[0])
    assert.strictEqual(bien.n, 1, 'con el código real, un pedido que falla al lanzar no se reintenta')
    const roto = JSON.parse(correr(mutar(marca, ''), guion, fs.mkdtempSync(path.join(os.tmpdir(), 'sap-m1b-')))[0])
    assert.notStrictEqual(roto.n, 1, 'la mutación debía dejar que el pedido se relanzara')
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('mutación: dejar que relance el mismo pedido rompe «una vez por pedido»', { skip: SIN_PS }, () => {
  const cortar = "  if ($pedido -eq (Lee-Texto $archivoAtendido)) { return 'atendido' }\n"
  const guion = [
    ...pedido('adjuntar'),
    '$null = Atiende-Pedido',
    'Borra-Corrida',
    '$r = Atiende-Pedido',
    'Muestra @{ r = $r; n = $script:lanzados.Count }',
  ]
  const bien = JSON.parse(correr(LECTOR, guion)[0])
  assert.deepStrictEqual([bien.r, bien.n], ['atendido', 1])
  const roto = JSON.parse(correr(mutar(cortar, ''), guion)[0])
  assert.notDeepStrictEqual([roto.r, roto.n], ['atendido', 1])
})

test('mutación: permitir cerrar un PID que no es cscript rompe la guarda por proceso', { skip: SIN_PS }, () => {
  const guarda = "  if (-not (Es-Cscript $idProc)) { Log ('sap: el PID ' + $idProc + ' ya no es cscript: no se cierra.'); return 'no-cscript' }\n"
  const guion = ['$script:cscripts = @()', '$null = Cierra-Cscript 4242', 'Muestra @($script:cierres)']
  assert.deepStrictEqual(JSON.parse(correr(LECTOR, guion)[0]), [])
  assert.deepStrictEqual(JSON.parse(correr(mutar(guarda, ''), guion)[0]), [4242])
})

test('mutación: aceptar SAS «PASIVO» en mayúsculas (-match en vez de -cmatch) rompe la forma de sapAccion', { skip: SIN_PS }, () => {
  const guion = [
    '$script:cuerpoLatido = \'{"ok":true,"sapAccion":"PASIVO"}\'',
    '$null = Envia-Latido',
    'Muestra @($script:sapAccion)',
  ]
  assert.deepStrictEqual(JSON.parse(correr(LECTOR, guion)[0]), [''])
  const roto = mutar("  if ($v -cmatch $patron) { return $v }", "  if ($v -match $patron) { return $v }")
  assert.deepStrictEqual(JSON.parse(correr(roto, guion)[0]), ['PASIVO'])
})
