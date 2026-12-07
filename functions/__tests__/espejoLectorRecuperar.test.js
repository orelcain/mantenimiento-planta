/**
 * Lector e1.12 · «Recuperar Matrix a distancia»: prueba en PowerShell la escalera de 6 peldaños, las barreras, el tope de
 * cierres, «una vez por pedido» y la regla automática del `espejo/lector-espejo.ps1`, con Matrix, Windows y UI Automation
 * SIMULADOS (cada efecto real vive detrás de una función fina que el arnés redefine: Procesos-Matrix, Cierra-Pid, Foto,
 * Recup-Clic, Recup-Rueda, Recup-Muestra/Oculta, Segundos-Sin-Uso, Elige-Periodo-Forzado, Lanza-Minimizado y Envia).
 * Plomería verificada, calidad sin verificar en planta: el clic por mensaje, la rueda, ShowWindow y GetLastInputInfo
 * contra un Matrix real se verifican con los pasos del informe de entrega. Sin PowerShell, los casos de PS se saltan.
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
  const a = LECTOR.indexOf(`\nfunction ${nombre}(`)
  const i = a >= 0 ? a : LECTOR.indexOf(`\nfunction ${nombre} {`)
  assert.ok(i >= 0, `no está la función ${nombre}`)
  const f = LECTOR.indexOf('\n}\n', i)
  return LECTOR.slice(i + 1, f + 2)
}

function bloque() {
  const i = LECTOR.indexOf('# ---- e1.12: recuperar Matrix a distancia (puro) ----')
  const f = LECTOR.indexOf('# ---- fin e1.12 ----')
  assert.ok(i > 0 && f > i, 'no está el bloque de e1.12')
  return LECTOR.slice(i, f)
}

function powershell() {
  for (const exe of process.platform === 'win32' ? ['powershell.exe'] : []) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' })
    if (r.status === 0) return exe
  }
  return null
}
const PS = powershell()
const VERSION = /\n\$VERSION = '([^']+)'\n/.exec(LECTOR)[1]
const RUTA = 'C:\\Marelec\\Matrix.exe'
const OTRA = 'C:\\Marelec\\OtraHerramienta.exe'

// Parte 1 del mundo simulado: archivos en una carpeta temporal, Log y Envia en memoria, variables de estado.
const PRELUDIO = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$VERSION = '${VERSION}'
$dir = '@@DIR@@'
$archivoRutaMatrix = Join-Path $dir 'matrix-ruta.txt'
$archivoAbrir = Join-Path $dir 'abrir.json'
$archivoRecuperar = Join-Path $dir 'recuperar.json'
$archivoCierres = Join-Path $dir 'cierres.json'
$archivoRecuperaciones = Join-Path $dir 'recuperaciones.json'
$archivoRevocada = Join-Path $dir 'REVOCADA'
$archivoFallas = Join-Path $dir 'recuperar-fallas.txt'
$archivoLatido = Join-Path $dir 'latido.txt'
$archivoRecupParadas = Join-Path $dir 'recuperaciones-paradas.json'
$archivoRecupVersion = Join-Path $dir 'recuperaciones-version.txt'
$archivoRecupTexto = Join-Path $dir 'recuperar-texto.txt'
$archivoLista = Join-Path $dir 'lista-informes.txt'
[IO.File]::WriteAllText($archivoLista, '3', $UTF8)
$script:listaMirada = $null
$script:equipoEl = $null
function Combo-Equipo($v) { return @{ error = 'sin-combo'; el = $null; valor = ''; nombres = @() } }
function Escribe-Latido([string]$t) { }
function Sesion-Bloqueada { return $false }
$script:marcaRecarga = ''
function Marca-Recarga { return $script:marcaRecarga }
$script:recargaHecha = ''
$script:baaderProduce = $false
$script:sinFilasDesde = $null
$script:matrixAbierto = $null
$script:recupReinicio = $false
$script:recupExigeFilas = $false
[IO.File]::WriteAllText($archivoRutaMatrix, '${RUTA}', $UTF8)
$script:filtroProc = 'matrix|marelec'
$script:abrirMatrix = $true
$script:carpetaMatrix = $dir
$script:rutaMatrix = ''
$script:minimizar = $null
$script:logs = New-Object System.Collections.Generic.List[string]
function Log([string]$m) { $script:logs.Add($m) }
$script:bit = New-Object System.Collections.Generic.List[string]
$script:textos = New-Object System.Collections.Generic.List[string]
$script:respuesta = 'ok'
function Envia($filas, $estC, [string]$informe = 'pieza') { $script:textos.Add([string]$estC.matrix); return $script:respuesta }
$script:tiempo = 0.0
$script:ev = New-Object System.Collections.Generic.List[string]
function Espera([double]$s) { $script:tiempo += $s; if ($s -eq 1) { $script:ev.Add('e1') } }
function Revisa-Detener { }
$script:recuperarOk = $true
$script:recuperarPedido = ''
$script:recuperarCerrar = $false
$script:recuperarAuto = 0
$script:errDesde = $null
$script:recupPedido = ''
$script:recupHasta = $null
$script:recupFin = $false
$script:estCActual = $null
$script:refrescarYa = $false
$script:reanclar = $false
$script:bloqueada = $false
$script:recarga = $null
$script:matrixTexto = ''
$script:periodoTexto = ''
$script:procs = New-Object System.Collections.Generic.List[object]
$script:informe = 'otro'
$script:licencia = $false
$script:minimizada = $false
$script:desplegado = $true
$script:catClicFunciona = $true
$script:scroll = 0
$script:scrollNecesario = 0
$script:cargaFusion = $true
$script:ultimoHabilitado = $true
$script:periodoRes = 'elegida'
$script:sinUso = 900
$script:hayBoton = $true
$script:cargaTrasActualizar = $false
$script:enc = @('Especie', 'Lote', 'Fecha', 'Calibre')
$script:ncol = 33
$script:alFrente = $true
`

// Parte 2: las funciones finas simuladas. Se pegan DESPUÉS del bloque real para que lo pisen.
const FINAS = `
function Add-Proc([int]$id, [string]$ruta, [bool]$resp) { $script:procs.Add(@{ Id = $id; Ruta = $ruta; Responde = $resp }) }
function Procesos-Matrix { return $script:procs.ToArray() }
function Ruta-Matrix { return '${RUTA}' }
function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $true; return $true }
function Foto {
  $f = @{ error = ''; el = $null; gp = $null; filas = 0; rango = [string[]]@(); limite = $false; p0 = $null; fusion = $false; licencia = $false }
  $f.enc = [string[]]@($script:enc)
  $f.ncol = $script:ncol
  if ($script:procs.Count -eq 0) { $f.error = 'sin-matrix'; return $f }
  $f.licencia = [bool]$script:licencia
  if ($script:licencia) { $f.error = 'licencia-en-pantalla'; return $f }
  if ($script:informe -eq 'fusion') { $f.fusion = $true; $f.el = 'grilla'; return $f }
  if ($script:informe -eq 'pieza') { $f.el = 'grilla'; return $f }
  $f.error = 'otro-informe'
  return $f
}
function Boton-Actualizar($v) { if ($script:hayBoton) { return 'boton' }; return $null }
function Invoca-Boton($b) { $script:bit.Add('actualiza'); if ($script:cargaTrasActualizar) { $script:informe = 'fusion' }; return $true }
function Recup-Ventana { if ($script:procs.Count -gt 0) { return 'ventana' }; return $null }
function Recup-Minimizada($v) { return [bool]$script:minimizada }
function Recup-Muestra($v) { $script:bit.Add('muestra'); $script:ev.Add('muestra'); return $true }
function Recup-Oculta($v) { $script:bit.Add('oculta'); return $true }
function Recup-Activa($v) { return [bool]$script:alFrente }
$script:nombresItems = @{}
function Nombre-Item($el) { $n = $script:nombresItems[[string]$el]; if ($n) { return [string]$n }; return '' }
function Recup-Informes($v) { $script:ev.Add('informes'); return @{ cat = 'cat'; area = 'area'; items = @('i1', 'i2', 'i3') } }
function Info-Item($el) {
  if ($el -eq 'area') { return @{ habilitado = $true; rect = @{ x = 0.0; y = 0.0; w = 200.0; h = 300.0 } } }
  if (-not $script:desplegado) { return @{ habilitado = $true; rect = $null } }
  $hab = $true
  if ($el -eq 'i3' -and -not $script:ultimoHabilitado) { $hab = $false }
  $y = 0.0
  if ($el -eq 'i2') { $y = 40.0 }
  if ($el -eq 'i3') { $y = $(if ($script:scroll -ge $script:scrollNecesario) { 80.0 } else { 400.0 }) }
  return @{ habilitado = $hab; rect = @{ x = 0.0; y = $y; w = 200.0; h = 35.0 } }
}
function Recup-Clic($el) {
  $script:bit.Add('clic:' + $el)
  if ($el -eq 'cat') { if ($script:catClicFunciona) { $script:desplegado = $true }; return '' }
  $r = (Info-Item $el).rect
  if ($r.y -ge 300) { $script:bit.Add('CLIC-FUERA-DE-VISTA') }
  if ($el -eq 'i3' -and $script:cargaFusion) { $script:informe = 'fusion' }
  return ''
}
function Recup-Rueda($area, [int]$d) { $script:scroll++; $script:bit.Add('rueda'); return '' }
function Elige-Periodo-Forzado($el, [string]$pedida) { $script:bit.Add('periodo:' + $pedida); return [string]$script:periodoRes }
function Segundos-Sin-Uso { return [int]$script:sinUso }
$script:existeRuta = $true
function Existe-Archivo([string]$ruta) { return [bool]$script:existeRuta }
function Cierra-Pid([int]$id, [double]$seg) {
  $script:bit.Add('cierra:' + $id)
  for ($i = $script:procs.Count - 1; $i -ge 0; $i--) { if ($script:procs[$i].Id -eq $id) { $script:procs.RemoveAt($i) } }
  return 'cerro'
}
function Resumen($r) { return ('res=' + $r.resultado + ' paso=' + $r.paso + ' atendido=' + $r.atendido + ' bit=' + ($script:bit -join ',')) }
`

function correr(guion, { procs = true, finas = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-recup-'))
  const archivo = path.join(dir, 'casos.ps1')
  const codigo = [
    PRELUDIO, funcion('Normaliza-Texto'), funcion('Lee-Aperturas'), funcion('Abre-Matrix'), funcion('Iso-Pedido'),
    bloque(),
    finas ? FINAS : '',
    procs ? `Add-Proc 100 '${RUTA}' $true` : '',
    guion,
  ].join('\n')
  fs.writeFileSync(archivo, BOM + codigo.split('@@DIR@@').join(dir).split(LF).join(CR + LF), 'utf8')
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr + r.stdout)
  return r.stdout.replace(/\r/g, '').trim().split('\n')
}

const FORMATO_MATRIX = /^recup (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z|auto) paso=[0-6]\/6 \S+ \d{2}:\d{2}$/
const PEDIDO = '2026-12-05T12:00:00.000Z'
// Un archivo { "veces": [...] } con N marcas de hace H horas, escrito desde PowerShell.
const veces = (variable, ...horas) =>
  `$v = @(${horas.map((h) => `(Get-Date).AddHours(${-h}).ToString('yyyy-MM-ddTHH:mm:ss')`).join(', ')}); ` +
  `[IO.File]::WriteAllText(${variable}, ('{"veces":["' + ($v -join '","') + '"]}'), $UTF8)`

test('la versión del lector es e1.16 y Paso-Periodo (e1.9) no se tocó: la hermana forzada es otra función', () => {
  assert.strictEqual(VERSION, 'e1.21')
  assert.ok(LECTOR.includes('function Elige-Periodo-Forzado('))
  const paso = funcion('Paso-Periodo')
  assert.ok(!paso.includes('forzar') && !paso.includes('Forzado'))
})

test('guardarraíl: solo Cierra-Pid cierra o mata, solo se llama con los PID de Pids-Matrix y no hay otra vía de matar', () => {
  assert.strictEqual((LECTOR.match(/\.Kill\(\)/g) || []).length, 1)
  assert.strictEqual((LECTOR.match(/CloseMainWindow\(\)/g) || []).length, 1)
  for (const prohibido of ['Stop-Process', 'taskkill', 'Win32_Process', 'SendKeys', 'SetCursorPos', 'mouse_event', 'keybd_event', 'SendInput']) {
    assert.ok(!LECTOR.includes(prohibido), `no debe aparecer ${prohibido}`)
  }
  assert.strictEqual((LECTOR.match(/Cierra-Pid \(/g) || []).length, 1)
  assert.ok(/\$pids = @\(Pids-Matrix @\(Procesos-Matrix\) \(Ruta-Guardada\)\)[\s\S]*foreach \(\$id in \$pids\)[\s\S]*Cierra-Pid \(\[int\]\$id\)/.test(LECTOR))
  // La ruta con la que se compara es la guardada, nunca la que Ruta-Matrix adivina en la carpeta de Marelec.
  assert.ok(!funcion('Ruta-Guardada').includes('Ruta-Matrix'))
})

test('guardarraíl: la pantalla de licencia sale de Foto aunque no haya tabla, y los clics son solo mensajes de Windows', () => {
  assert.ok(LECTOR.includes('$f.licencia = [bool]$acc.licencia'))
  assert.ok(LECTOR.includes('p0 = $null; fusion = $false; licencia = $false }'))
  const ps = LECTOR.slice(LECTOR.indexOf('function Prepara-Nativos'), LECTOR.indexOf('function Segundos-Sin-Uso'))
  assert.ok(ps.includes('PostMessage') && ps.includes('ShowWindow') && ps.includes('GetLastInputInfo') && !ps.includes('\t'))
})

test('el bloque cabe en el instalador: sin tabuladores, sin «@@» y sin línea que empiece con \'@', () => {
  const b = bloque()
  assert.ok(!b.includes('\t'))
  assert.ok(!b.includes('@@'))
  assert.ok(!b.split('\n').some((l) => l.startsWith("'@")))
})

test('Iso-Pedido toma `recuperar` tal cual y no confunde `recuperarCerrar` ni `recuperarAuto`; los enteros y booleanos también', { skip: !PS }, () => {
  const iso = '2026-12-05T12:00:00.123Z'
  const crudo = JSON.stringify({ ok: true, recuperar: iso, recuperarCerrar: true, recuperarAuto: 15, p0Pedido: '2026-12-05T11:00:00.000Z' })
  const salida = correr([
    `Iso-Pedido '${crudo}' 'recuperar'`,
    `Iso-Pedido '${crudo}'`,
    `Iso-Pedido '{"recuperarCerrar":true}' 'recuperar'`,
    `Iso-Pedido '{"recuperar":"ayer"}' 'recuperar'`,
    `'cerrar=' + (Campo-Verdadero '${crudo}' 'recuperarCerrar') + ' ' + (Campo-Verdadero '{"recuperarCerrar":false}' 'recuperarCerrar') + ' ' + (Campo-Verdadero '{}' 'recuperarCerrar')`,
    `'auto=' + (Minutos-Auto '${crudo}') + ' ' + (Minutos-Auto '{"recuperarAuto":9}') + ' ' + (Minutos-Auto '{"recuperarAuto":121}') + ' ' + (Minutos-Auto '{"recuperarAuto":120}') + ' ' + (Minutos-Auto '{}')`,
  ].join('\n'))
  assert.deepStrictEqual(salida, [iso, '2026-12-05T11:00:00.000Z', '', '', 'cerrar=True False False', 'auto=15 0 0 120 0'])
})

test('Envia (real, con la red simulada) deja el pedido, el permiso de cerrar y los minutos; sin campos, todo en cero', { skip: !PS }, () => {
  const iso = '2026-12-05T12:00:00.000Z'
  const salida = correr([
    funcion('Envia'), funcion('Fin-Vivo'), funcion('Marca-Revocada'),
    "$ESPERA_VIVO = 60; $VIVO_TOPE_SEG = 1800; $equipo = 'PC'; $url = 'http://x'; $script:llave = 'k'; $script:vivoFin = $null; $script:actualizar = $null; $script:p0Pedido = ''; $cada = 300",
    '$script:cuerpo = \'\'',
    'function Invoke-WebRequest { param($Uri, $Method, $Headers, $ContentType, $Body, [switch]$UseBasicParsing, $TimeoutSec) $o = New-Object psobject; $o | Add-Member NoteProperty StatusCode 200; $o | Add-Member NoteProperty Content $script:cuerpo; return $o }',
    `$script:cuerpo = '{"ok":true,"guardadas":0,"detener":false,"recuperar":"${iso}","recuperarCerrar":true,"recuperarAuto":20}'`,
    '[void](Envia @() @{})',
    "'1: ' + $script:recuperarPedido + ' ' + $script:recuperarCerrar + ' ' + $script:recuperarAuto",
    '$script:cuerpo = \'{"ok":true,"guardadas":0,"detener":false}\'',
    '[void](Envia @() @{})',
    "'2: [' + $script:recuperarPedido + '] ' + $script:recuperarCerrar + ' ' + $script:recuperarAuto",
  ].join('\n'), { finas: false, procs: false })
  assert.deepStrictEqual(salida, [`1: ${iso} True 20`, '2: [] False 0'])
})

test('Texto-Recup: formato fijo y nunca pasa de 200 caracteres (la función rechaza el envío entero si se pasa)', { skip: !PS }, () => {
  const salida = correr([
    `Texto-Recup '${PEDIDO}' 4 'en-curso' ([datetime]'2026-12-05 06:31:00')`,
    "Texto-Recup '' 0 'tope-diario' ([datetime]'2026-12-05 18:05:00')",
    `(Texto-Recup '${PEDIDO}' 3 ('detenido:' + ('x' * 400)) ([datetime]'2026-12-05 06:31:00')).Length`,
    `Texto-Recup '${PEDIDO}' 6 'recuperado periodo' ([datetime]'2026-12-05 06:31:00')`,
  ].join('\n'))
  assert.strictEqual(salida[0], `recup ${PEDIDO} paso=4/6 en-curso 06:31`)
  assert.strictEqual(salida[1], 'recup auto paso=0/6 tope-diario 18:05')
  assert.strictEqual(salida[2], '200')
  assert.strictEqual(salida[3], `recup ${PEDIDO} paso=6/6 recuperado-periodo 06:31`)
})

test('Pids-Matrix: solo el .exe EXACTO de la ruta guardada (sin importar mayúsculas); sin ruta guardada, ninguno', { skip: !PS }, () => {
  const lista = `@(@{ Id = 1; Ruta = '${RUTA}'; Responde = $true }, @{ Id = 2; Ruta = '${OTRA}'; Responde = $true }, @{ Id = 3; Ruta = '${RUTA.toLowerCase()}'; Responde = $false }, @{ Id = 4; Ruta = ''; Responde = $true }, @{ Id = 5; Ruta = '${RUTA}.bak'; Responde = $true })`
  const salida = correr([
    `$l = ${lista}`,
    `(Pids-Matrix $l '${RUTA}') -join ','`,
    "'[' + ((Pids-Matrix $l '') -join ',') + ']'",
    `(Relevantes $l '${RUTA}' | ForEach-Object { $_.Id }) -join ','`,
    "(Relevantes $l '' | ForEach-Object { $_.Id }) -join ','",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['1,3', '[]', '1,3', '1,2,3,4,5'])
})

test('Esta-Visible y Segundos-De-Reloj: bordes del área y vuelta del reloj de 32 bits', { skip: !PS }, () => {
  const a = '@{ x = 0.0; y = 0.0; w = 200.0; h = 300.0 }'
  const r = (y, h = 35) => `@{ x = 0.0; y = ${y}.0; w = 200.0; h = ${h}.0 }`
  const salida = correr([
    `$a = ${a}`,
    `Esta-Visible ${r(0)} $a`, `Esta-Visible ${r(265)} $a`, `Esta-Visible ${r(269)} $a`, `Esta-Visible ${r(400)} $a`,
    `Esta-Visible ${r(0, 2)} $a`, 'Esta-Visible $null $a', `Esta-Visible ${r(900)} $null`,
    'Segundos-De-Reloj ([uint32]1000) 61000',
    'Segundos-De-Reloj ([uint32]4294960000) 6000',
    'Segundos-De-Reloj ([uint32]5000) 5000',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['True', 'True', 'False', 'False', 'False', 'False', 'True', '60', '13', '0'])
})

test('Segundos-Sin-Uso (real, GetLastInputInfo): devuelve segundos enteros en este PC', { skip: !PS || process.platform !== 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-uso-'))
  const archivo = path.join(dir, 'uso.ps1')
  const codigo = ["$ErrorActionPreference = 'Stop'", 'function Log([string]$m) { }', funcion('Segundos-De-Reloj'), funcion('Prepara-Nativos'), funcion('Segundos-Sin-Uso'), 'Segundos-Sin-Uso'].join('\n')
  fs.writeFileSync(archivo, BOM + codigo.split(LF).join(CR + LF), 'utf8')
  let r
  try { r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' }) } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr)
  const n = Number(r.stdout.trim())
  assert.ok(Number.isInteger(n) && n >= -1 && n < 10 * 365 * 24 * 3600, 'segundos: ' + r.stdout)
})

test('éxito: Matrix en otro informe → recuperado en los 6 peldaños, con latidos «en-curso», un solo clic y re-anclaje pedido', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'otro'",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'reanclar=' + $script:reanclar + ' ya=' + $script:refrescarYa + ' errDesde=[' + $script:errDesde + ']'",
    "'textos=' + ($script:textos -join '|')",
    "'final=' + $script:matrixTexto",
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'reanclar=True ya=True errDesde=[]')
  const textos = salida[2].replace('textos=', '').split('|')
  assert.deepStrictEqual(textos.map((t) => /paso=(\d)\/6 (\S+)/.exec(t).slice(1, 3).join(' ')), ['1 en-curso', '2 en-curso', '3 en-curso', '4 en-curso', '5 en-curso', '6 recuperado'])
  for (const t of textos) assert.ok(FORMATO_MATRIX.test(t) && t.length <= 200, t)
  assert.ok(salida[3].startsWith('final=recup ' + PEDIDO + ' paso=6/6 recuperado '))
})

test('ya en el fusionado: salta los peldaños 3 y 4 (cero clics) y sigue con el periodo', { skip: !PS }, () => {
  const salida = correr(["$script:informe = 'fusion'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=periodo:Últimas 24 horas')
})

test('Matrix cerrado: lo abre una vez (sin esperar los 30 min de e1.7), cuenta en abrir.json y sigue la escalera', { skip: !PS }, () => {
  const salida = correr([
    // El lector lo abrió hace 5 min: Abre-Matrix normal diría «esperando»; la recuperación no espera.
    veces('$archivoAbrir', 0.08),
    "$script:informe = 'otro'",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'abrir=' + ((Get-Content $archivoAbrir -Raw | ConvertFrom-Json).veces.Count)",
  ].join('\n'), { procs: false })
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=abre,clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'abrir=2')
})

test('Matrix cerrado con el tope de 6 aperturas en 24 h: «tope-diario» y no abre', { skip: !PS }, () => {
  const salida = correr([veces('$archivoAbrir', 1, 2, 3, 4, 5, 6), `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'), { procs: false })
  assert.strictEqual(salida[0], 'res=tope-diario paso=1 atendido=True bit=')
})

test('detiene en el 3 si «Informes» no se despliega: sin clic al ítem, sin periodo y sin re-anclar; la ventana minimizada se devuelve', { skip: !PS }, () => {
  const salida = correr([
    '$script:minimizada = $true; $script:desplegado = $false; $script:catClicFunciona = $false',
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'reanclar=' + $script:reanclar",
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=detenido:informes-no-despliega paso=3 atendido=True bit=muestra,clic:cat,clic:cat,oculta')
  assert.strictEqual(salida[1], 'reanclar=False')
})

test('peldaño 3: «Informes» plegado se despliega con UN clic a la categoría y recién entonces va al ítem', { skip: !PS }, () => {
  const salida = correr(['$script:desplegado = $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:cat,clic:i3,periodo:Últimas 24 horas')
})

test('peldaño 4: el último ítem fuera de la vista se alcanza con la rueda por mensaje y nunca se hace clic fuera del área', { skip: !PS }, () => {
  const salida = correr(['$script:scrollNecesario = 3', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=rueda,rueda,rueda,clic:i3,periodo:Últimas 24 horas')
})

test('detiene en el 4: si tras el tope de ruedas sigue fuera de la vista, no hace clic y devuelve la ventana', { skip: !PS }, () => {
  const salida = correr(['$script:minimizada = $true; $script:scrollNecesario = 999', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  const m = /^res=detenido:informe-fuera-de-vista paso=4 atendido=True bit=muestra,((?:rueda,)+)oculta$/.exec(salida[0])
  assert.ok(m, salida[0])
  assert.strictEqual(m[1].split(',').filter(Boolean).length, 13)
})

test('peldaño 4: elige el ÚLTIMO ítem HABILITADO (si el último está deshabilitado, el anterior)', { skip: !PS }, () => {
  const salida = correr(['$script:ultimoHabilitado = $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.ok(salida[0].startsWith('res=detenido:no-cargo-fusionado|it=1/3,pr=2,') && salida[0].includes('bit=clic:i2,actualiza,clic:i1,actualiza'), salida[0])
})

test('detiene en el 4 si el clic no carga el fusionado en 30 s: no sigue al periodo ni re-ancla', { skip: !PS }, () => {
  const salida = correr(['$script:cargaFusion = $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', "'espera=' + $script:tiempo + ' reanclar=' + $script:reanclar"].join('\n'))
  assert.ok(salida[0].startsWith('res=detenido:no-cargo-fusionado|it=1/3,pr=3,hab=3,min=0,act=1,enc=Especie|Lote|Fecha+30,nom=0/0,fg=1,vis=3:?~2:?~1:? paso=4 atendido=True bit=clic:i3,actualiza,clic:i2,actualiza,clic:i1,actualiza'), salida[0])
  assert.ok(/^espera=\d+ reanclar=False$/.test(salida[1]) && Number(/\d+/.exec(salida[1])[0]) >= 30, salida[1])
})

// ---- e1.12.1: diagnóstico y reintentos del peldaño 4 ----
test('e1.12.1 · diagnóstico: el texto de matrix trae ítem/total, habilitados, minimizada, actualizar y 3 encabezados + resto, y nunca pasa de 200', { skip: !PS }, () => {
  const salida = correr([
    "$script:minimizada = $true; $script:cargaFusion = $false; $script:enc = @('Especie con espacios', 'Lote|raro,coma', 'Fecha de producción larguísima', 'X'); $script:ncol = 33",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    "$script:matrixTexto",
    "$script:matrixTexto.Length",
    "'log=' + (($script:logs | Where-Object { $_ -like '*paso 4*' -or $_ -like '*sin fusionado*' }) -join ' // ')",
  ].join('\n'))
  assert.ok(FORMATO_MATRIX.test(salida[0]), salida[0])
  assert.ok(salida[0].includes('detenido:no-cargo-fusionado|it=1/3,pr=3,hab=3,min=1,act=1,enc=Especie_con_|Lote_raro_co|Fecha_de_pro+30'), salida[0])
  assert.ok(Number(salida[1]) <= 200)
  assert.ok(salida[2].includes('3 ítems, 3 habilitados') && salida[2].includes('ventana minimizada=True') && salida[2].includes('columnas=33'), salida[2])
})

test('e1.12.1 · diagnóstico: aunque los encabezados sean enormes y haya pedido ISO, la clave matrix cabe en 200', { skip: !PS }, () => {
  const salida = correr([
    "$script:cargaFusion = $false; $script:enc = @(('A' * 300), ('B' * 300), ('C' * 300)); $script:ncol = 9999",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    "$script:textos | ForEach-Object { $_.Length }",
    "$script:matrixTexto",
  ].join('\n'))
  const largos = salida.slice(0, -1).map(Number)
  assert.ok(largos.length >= 5 && largos.every((n) => n <= 200), largos.join(','))
  assert.ok(FORMATO_MATRIX.test(salida[salida.length - 1]), salida[salida.length - 1])
})

test('e1.12.1 · sin fusionado tras el clic: pulsa «Actualizar» UNA vez, espera ≥30 s y recién entonces mira (si carga, no prueba otro ítem)', { skip: !PS }, () => {
  const salida = correr([
    '$script:cargaFusion = $false; $script:cargaTrasActualizar = $true',
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'espera=' + $script:tiempo",
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i3,actualiza,periodo:Últimas 24 horas')
  // 30 s sin fusionado + 30 s tras «Actualizar» + persistencia: bastante más que los 30 s de antes.
  assert.ok(Number(/\d+/.exec(salida[1])[0]) >= 60, salida[1])
})

test('e1.12.1 · sin botón «Actualizar» único: no lo inventa, sigue con el siguiente ítem y declara el diagnóstico con act=0', { skip: !PS }, () => {
  const salida = correr(['$script:cargaFusion = $false; $script:hayBoton = $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.ok(salida[0].includes('bit=clic:i3,clic:i2,clic:i1') && !salida[0].includes('actualiza') && salida[0].includes('act=0'), salida[0])
})

test('e1.12.1 · si el último ítem no da el fusionado prueba el penúltimo y se queda con el primero que lo da', { skip: !PS }, () => {
  const salida = correr([
    // Solo el ítem 2 carga el fusionado.
    'function Recup-Clic($el) { $script:bit.Add(\'clic:\' + $el); if ($el -eq \'cat\') { return \'\' }; if ($el -eq \'i2\') { $script:informe = \'fusion\' }; return \'\' }',
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i3,actualiza,clic:i2,periodo:Últimas 24 horas')
})

test('e1.12.1 · nunca pulsa más de 3 ítems aunque haya 10, y nunca uno deshabilitado', { skip: !PS }, () => {
  const salida = correr([
    "$script:cargaFusion = $false",
    "function Recup-Informes($v) { return @{ cat = 'cat'; area = 'area'; items = @('i1','i2','i3','i4','i5','i6','i7','i8','i9','i10') } }",
    'Guarda-Lista 10 $false',
    "function Info-Item($el) { if ($el -eq 'area') { return @{ habilitado = $true; rect = @{ x = 0.0; y = 0.0; w = 200.0; h = 300.0 } } }; $hab = ($el -ne 'i10' -and $el -ne 'i8'); return @{ habilitado = $hab; rect = @{ x = 0.0; y = 10.0; w = 200.0; h = 35.0 } } }",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
  ].join('\n'))
  const clics = (salida[0].match(/clic:i\d+/g) || [])
  assert.deepStrictEqual(clics, ['clic:i9', 'clic:i7', 'clic:i6', 'clic:i9']) // e1.14: vuelve al último
  assert.ok(salida[0].includes('it=6/10,pr=3,hab=8'), salida[0])
})

test('e1.12.1 · con la ventana recién restaurada espera 1 s antes de leer rectángulos', { skip: !PS }, () => {
  const salida = correr(['$script:minimizada = $true', `$r = Recuperar-Matrix '${PEDIDO}' $false`, "$script:ev -join ','"].join('\n'))
  assert.ok(salida[0].startsWith('muestra,e1,informes'), salida[0])
  assert.ok(LECTOR.includes('Espera $RECUP_REACOMODA_SEG') && LECTOR.includes('$RECUP_REACOMODA_SEG = 1'))
})
// ---- fin e1.12.1 ----

test('periodo-a-mano: si Matrix no toma «Últimas 24 horas» sigue y no es falla', { skip: !PS }, () => {
  const salida = correr(["$script:periodoRes = 'no-cambia'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', "'reanclar=' + $script:reanclar"].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado-periodo-a-mano paso=6 atendido=True bit=clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'reanclar=True')
})

test('e1.12.2: el pedido MANUAL no espera el uso del PC (en planta el detector marcó uso sin nadie)', { skip: !PS }, () => {
  const salida = correr([
    '$script:sinUso = 120',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`, 'Resumen $r',
    '$script:sinUso = 599',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`, 'Resumen $r',
    '$script:sinUso = -1',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`, 'Resumen $r',
    '$script:sinUso = 600',
    `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida.length, 4)
  for (const l of salida) assert.match(l, /^res=recuperado paso=6 atendido=True /)
})

test('barrera de licencia (con o sin tabla) y de sesión bloqueada: no hace ni un clic', { skip: !PS }, () => {
  const salida = correr([
    '$script:licencia = $true',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`, 'Resumen $r',
    '$script:licencia = $false; $script:bloqueada = $true',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`, 'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=licencia paso=0 atendido=True bit=')
  assert.strictEqual(salida[1], 'res=bloqueada paso=0 atendido=False bit=')
})

test('Matrix recién abierto con la licencia a la vista: se detiene sin clic', { skip: !PS }, () => {
  const salida = correr(['$script:licencia = $true', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'), { procs: false })
  assert.strictEqual(salida[0], 'res=licencia paso=1 atendido=True bit=abre')
})

test('NUNCA mata otro PID: con Matrix colgado y permiso de cerrar, solo cierra el .exe de matrix-ruta.txt y lo reabre', { skip: !PS }, () => {
  const salida = correr([
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    `Add-Proc 200 '${OTRA}' $true`,
    "Add-Proc 201 '' $true",
    `Add-Proc 202 '${RUTA}.old' $true`,
    `$r = Recuperar-Matrix '${PEDIDO}' $true`,
    'Resumen $r',
    "'cierres=' + ((Get-Content $archivoCierres -Raw | ConvertFrom-Json).veces.Count)",
    "'quedan=' + (($script:procs | ForEach-Object { $_.Id }) -join ',')",
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=cierra:100,abre,clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'cierres=1')
  assert.strictEqual(salida[2], 'quedan=200,201,202,300')
})

test('sin matrix-ruta.txt no cierra nada («detenido:sin-pid»), aunque haya permiso', { skip: !PS }, () => {
  const salida = correr([
    'Remove-Item $archivoRutaMatrix',
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    `$r = Recuperar-Matrix '${PEDIDO}' $true`,
    'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=detenido:sin-pid paso=2 atendido=True bit=')
})

test('sin permiso de cerrar, Matrix colgado → «detenido:no-responde» sin cerrar nada; con permiso, UN cierre y no un bucle', { skip: !PS }, () => {
  const salida = correr([
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    // Con permiso, pero el Matrix reabierto sigue colgado: un solo cierre.
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    "function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $false; return $true }",
    '$script:bit.Clear()',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`,
    'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=detenido:no-responde paso=2 atendido=True bit=')
  assert.strictEqual(salida[1], 'res=detenido:no-responde paso=2 atendido=True bit=cierra:100,abre')
})

test('tope de 3 cierres en 24 h (cierres.json): no cierra; los de hace más de 24 h no cuentan', { skip: !PS }, () => {
  const salida = correr([
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    veces('$archivoCierres', 1, 2, 3),
    `$r = Recuperar-Matrix '${PEDIDO}' $true`,
    'Resumen $r',
    veces('$archivoCierres', 30, 26, 1),
    '$script:bit.Clear()',
    `$r = Recuperar-Matrix '${PEDIDO}' $true`,
    'Resumen $r',
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=tope-cierres paso=2 atendido=True bit=')
  assert.ok(salida[1].startsWith('res=recuperado paso=6') && salida[1].includes('cierra:100'), salida[1])
})

test('un pedido manual se atiende UNA vez: el mismo no repite, uno nuevo sí (e1.12.2: sin espera de uso)', { skip: !PS }, () => {
  const otro = '2026-12-05T13:00:00.000Z'
  const salida = correr([
    '$script:sinUso = 30',
    `$script:recuperarPedido = '${PEDIDO}'`,
    "[void](Atiende-Recuperar 'otro-informe'); 'a: ' + ($script:bit -join ',') + ' texto=' + $script:matrixTexto.Split(' ')[3]",
    '$script:sinUso = 900',
    "[void](Atiende-Recuperar 'otro-informe'); 'b: ' + ($script:bit -join ',')",
    "$script:informe = 'otro'",
    "[void](Atiende-Recuperar 'otro-informe'); 'c: ' + ($script:bit -join ',')",
    `$script:recuperarPedido = '${otro}'`,
    "[void](Atiende-Recuperar 'otro-informe'); 'd: ' + ($script:bit -join ',')",
    "'ultimo=' + (Lee-EstadoRecuperar).ultimo",
  ].join('\n'))
  assert.strictEqual(salida[0], 'a: clic:i3,periodo:Últimas 24 horas texto=recuperado')
  assert.strictEqual(salida[1], 'b: clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[2], 'c: clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[3], 'd: clic:i3,periodo:Últimas 24 horas,clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[4], `ultimo=${otro}`)
})

test('un pedido que revienta a mitad queda atendido (no se repite solo) y el error va al log y a la clave matrix', { skip: !PS }, () => {
  const salida = correr([
    "function Recup-Informes($v) { throw 'UIA se cayó' }",
    `$script:recuperarPedido = '${PEDIDO}'`,
    "[void](Atiende-Recuperar 'otro-informe')",
    "'ultimo=' + (Lee-EstadoRecuperar).ultimo + ' matrix=' + $script:matrixTexto.Split(' ')[3]",
    "$script:bit.Clear(); [void](Atiende-Recuperar 'otro-informe'); 'bit=[' + ($script:bit -join ',') + ']'",
    "'log=' + (@($script:logs | Where-Object { $_ -like '*UIA se cayó*' }).Count -gt 0)",
  ].join('\n'))
  assert.deepStrictEqual(salida, [`ultimo=${PEDIDO} matrix=detenido:error`, 'bit=[]', 'log=True'])
})

test('Atiende-Recuperar: un pedido vigente no corre durante una recarga de historia ni con ESPEJO_RECUPERAR=0', { skip: !PS }, () => {
  const salida = correr([
    `$script:recuperarPedido = '${PEDIDO}'`,
    '$script:recarga = @{ x = 1 }',
    "[void](Atiende-Recuperar 'otro-informe'); 'recarga: [' + ($script:bit -join ',') + ']'",
    '$script:recarga = $null; $script:recuperarOk = $false',
    "[void](Atiende-Recuperar 'otro-informe'); 'apagado: [' + ($script:bit -join ',') + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['recarga: []', 'apagado: []'])
})

test('regla automática: apagada, bajo el umbral y con «sin filas nuevas» (error vacío) no hace NADA', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'otro'",
    '$script:recuperarAuto = 0; $script:errDesde = (Get-Date).AddMinutes(-90)',
    "[void](Atiende-Recuperar 'sin-matrix'); 'apagada: [' + ($script:bit -join ',') + ']'",
    '$script:recuperarAuto = 15; $script:errDesde = (Get-Date).AddMinutes(-14)',
    "[void](Atiende-Recuperar 'otro-informe'); 'bajo: [' + ($script:bit -join ',') + ']'",
    // Matrix lee bien y no hay filas nuevas (colación): no hay error → ni siquiera cuenta el tiempo.
    '$script:errDesde = (Get-Date).AddMinutes(-90)',
    "[void](Atiende-Recuperar ''); 'sin-filas: [' + ($script:bit -join ',') + '] errDesde=[' + $script:errDesde + ']'",
    '$script:errDesde = (Get-Date).AddMinutes(-90)',
    "[void](Atiende-Recuperar 'sin-boton'); 'otro-error: [' + ($script:bit -join ',') + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['apagada: []', 'bajo: []', 'sin-filas: [] errDesde=[]', 'otro-error: []'])
})

test('regla automática: con el error sostenido ≥ N min y el PC sin uso actúa, SIN cerrar Matrix, y deja «recup auto …»', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'otro'; $script:recuperarAuto = 15; $script:baaderProduce = $true",
    '$script:errDesde = (Get-Date).AddMinutes(-16)',
    "[void](Atiende-Recuperar 'otro-informe'); 'a: ' + ($script:bit -join ',')",
    "'texto=' + $script:matrixTexto.Split(' ')[1] + ' ' + $script:matrixTexto.Split(' ')[3]",
    "'rec=' + ((Get-Content $archivoRecuperaciones -Raw | ConvertFrom-Json).veces.Count) + ' errDesde=[' + $script:errDesde + ']'",
    // Matrix colgado y sin permiso de cerrar: no cierra.
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    'Remove-Item $archivoRecuperaciones',
    '$script:bit.Clear(); $script:errDesde = (Get-Date).AddMinutes(-20); $script:recuperarCerrar = $false',
    "[void](Atiende-Recuperar 'excepcion'); 'b: ' + ($script:bit -join ',') + ' texto=' + $script:matrixTexto.Split(' ')[3]",
  ].join('\n'))
  assert.strictEqual(salida[0], 'a: clic:i3,periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'texto=auto recuperado')
  assert.strictEqual(salida[2], 'rec=1 errDesde=[]')
  assert.strictEqual(salida[3], 'b:  texto=detenido:no-responde')
})

test('regla automática: solo cierra Matrix si hay un pedido vigente CON permiso de cerrar', { skip: !PS }, () => {
  const salida = correr([
    '$script:procs.Clear()',
    `Add-Proc 100 '${RUTA}' $false`,
    '$script:recuperarAuto = 15; $script:errDesde = (Get-Date).AddMinutes(-20); $script:recuperarCerrar = $true',
    "[void](Atiende-Recuperar 'excepcion'); 'bit=' + ($script:bit -join ',')",
  ].join('\n'))
  assert.strictEqual(salida[0], 'bit=cierra:100,abre,clic:i3,periodo:Últimas 24 horas')
})

test('regla automática: como mucho 1 cada 30 min y 6 en 24 h («tope-diario» queda escrito)', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'otro'; $script:recuperarAuto = 15",
    veces('$archivoRecuperaciones', 0.17),
    '$script:errDesde = (Get-Date).AddMinutes(-60)',
    "[void](Atiende-Recuperar 'otro-informe'); 'espacio: [' + ($script:bit -join ',') + '] texto=[' + $script:matrixTexto + ']'",
    veces('$archivoRecuperaciones', 3, 6, 9, 12, 15, 18),
    '$script:errDesde = (Get-Date).AddMinutes(-60)',
    "[void](Atiende-Recuperar 'otro-informe'); 'diario: [' + ($script:bit -join ',') + '] ' + $script:matrixTexto.Split(' ')[1] + ' ' + $script:matrixTexto.Split(' ')[3]",
  ].join('\n'))
  assert.strictEqual(salida[0], 'espacio: [] texto=[]')
  assert.strictEqual(salida[1], 'diario: [] auto tope-diario')
})

test('regla automática: con el PC en uso espera (no gasta el cupo) y con licencia en pantalla avisa y no toca', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'otro'; $script:recuperarAuto = 15; $script:errDesde = (Get-Date).AddMinutes(-30); $script:sinUso = 100",
    "[void](Atiende-Recuperar 'otro-informe'); 'uso: [' + ($script:bit -join ',') + '] ' + $script:matrixTexto.Split(' ')[3] + ' archivo=' + (Test-Path $archivoRecuperaciones)",
    '$script:sinUso = 900; $script:licencia = $true',
    "[void](Atiende-Recuperar 'sin-tabla'); 'licencia: [' + ($script:bit -join ',') + '] ' + $script:matrixTexto.Split(' ')[3]",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['uso: [] espera-uso archivo=False', 'licencia: [] licencia'])
})

test('el texto «recup» de cada paso cabe en la clave matrix (≤200) y respeta el formato que lee la PWA', { skip: !PS }, () => {
  const salida = correr(['$script:scrollNecesario = 2', `$r = Recuperar-Matrix '${PEDIDO}' $true`, '$script:textos | ForEach-Object { $_ }'].join('\n'))
  assert.ok(salida.length >= 6)
  for (const t of salida) assert.ok(FORMATO_MATRIX.test(t) && t.length <= 200, t)
})

test('«fin» de la función (llave revocada) en medio de la escalera: se detiene sin más clics', { skip: !PS }, () => {
  const salida = correr(["$script:respuesta = 'fin'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, "'fin=' + $r.fin + ' bit=[' + ($script:bit -join ',') + ']'"].join('\n'))
  assert.strictEqual(salida[0], 'fin=True bit=[]')
})

test('el bucle principal: la escalera corre después de Puerta 0, el texto «recup» manda sobre las frases de e1.7 y el ciclo siguiente va ya', () => {
  const iP0 = LECTOR.indexOf('$pp = @(Paso-P0 $res')
  const iRec = LECTOR.indexOf('$ra12 = @(Atiende-Recuperar $errC $clasicoC)')
  const iMin = LECTOR.indexOf('try { Minimiza-Matrix } catch { }')
  assert.ok(iP0 > 0 && iRec > iP0 && iMin > iRec)
  assert.ok(LECTOR.includes("$hayRecup = ([string]$script:matrixTexto -like 'recup *')"))
  assert.ok(LECTOR.includes('if ($script:refrescarYa) { $script:refrescarYa = $false; $espera = 5; $refrescar = $true }'))
  assert.ok(LECTOR.includes('$script:estCActual = $estC'))
  // Con el periodo relativo, cada «Actualizar» re-ancla por contenido.
  assert.strictEqual((LECTOR.match(/\(\$refrescar -and \$script:periodoRelativo\)/g) || []).length, 2)
})

// ---- e1.13: periodo en el ciclo normal y el clásico como «otro-informe» ----
const AUTO = [
  "$archivoPeriodoRueda = Join-Path $dir 'periodo-rueda.json'; $script:periodoAuto = $true",
  "$script:comboValor = 'Usuario definido'",
  "function Ventana-Raiz($el) { return 'ventana' }",
  "function Combo-Periodo($v) { return @{ error = ''; el = 'combo'; valor = $script:comboValor; items = @(); nombres = [string[]]@('Usuario definido', 'Hoy', 'Últimas 24 horas') } }",
  funcion('Elige-Periodo'),
  "function PA([bool]$fus = $true, [bool]$rec = $false, [bool]$blo = $false) { $c = Periodo-Auto 'grilla' $fus $rec $blo; $n = 0; if (Test-Path $archivoPeriodoRueda) { $n = (Get-Content $archivoPeriodoRueda -Raw | ConvertFrom-Json).veces.Count }; return ('c=' + $c + ' n=' + $n + ' bit=' + ($script:bit -join ',')) }",
].join('\n')

test('e1.13 · ciclo normal: con el fusionado fuera de «Últimas 24 horas» la elige (Select o rueda) y re-ancla; 1 cada 30 min', { skip: !PS }, () => {
  const salida = correr([
    AUTO,
    "$script:periodoRes = 'elegida-rueda'; PA",
    "$script:bit.Clear(); PA",
  ].join('\n'))
  assert.strictEqual(salida[0], 'c=True n=1 bit=periodo:Últimas 24 horas')
  assert.strictEqual(salida[1], 'c=False n=1 bit=')
})

test('e1.13 · ciclo normal: nunca en RECARGA, con sesión bloqueada, sin fusionado (clásico) ni apagado; ya en la opción no gasta cupo', { skip: !PS }, () => {
  const salida = correr([
    AUTO,
    'PA $true $true $false', 'PA $true $false $true', 'PA $false $false $false',
    '$script:periodoAuto = $false; PA', '$script:periodoAuto = $true',
    "$script:comboValor = 'Últimas 24 horas'; PA",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['c=False n=0 bit=', 'c=False n=0 bit=', 'c=False n=0 bit=', 'c=False n=0 bit=', 'c=False n=0 bit='])
})

test('e1.13 · ciclo normal: tope de 6 en 24 h; los de hace más de 24 h no cuentan; un intento fallido cuenta igual', { skip: !PS }, () => {
  const salida = correr([
    AUTO,
    veces('$archivoPeriodoRueda', 1, 2, 3, 4, 5, 6), 'PA',
    veces('$archivoPeriodoRueda', 30, 26, 1), "$script:periodoRes = 'rueda-no-cambia'; PA",
  ].join('\n'))
  assert.strictEqual(salida[0], 'c=False n=6 bit=')
  assert.strictEqual(salida[1], 'c=False n=2 bit=periodo:Últimas 24 horas')
})

test('e1.13 · el ciclo pide el periodo automático tras Paso-Periodo, con recarga y bloqueo, y solo si Paso-Periodo no cambió nada', () => {
  assert.ok(LECTOR.includes('if (-not $cambioPer) { try { $cambioPer = [bool](@(Periodo-Auto $foto.el ([bool]$foto.fusion) $recarga ([bool]$script:bloqueada) $foto.gp ([int]$foto.filas) ([string[]]@($foto.rango))) | Select-Object -Last 1) }'))
  assert.ok(LECTOR.indexOf('Periodo-Auto $foto.el') > LECTOR.indexOf('@(Paso-Periodo $foto.el'))
  assert.ok(LECTOR.includes("$periodoAuto = ($env:ESPEJO_PERIODO_AUTO -ne '0')"))
  // El clásico cuenta para la regla automática solo fuera de una recarga, y el error del latido no cambia.
  assert.ok(LECTOR.includes('$clasicoC = [bool]((-not $rec) -and (-not [string]$res.error) -and $res.el -and (-not $res.fusion))'))
})

test('e1.13 · periodo por rueda en la recuperación: «recuperado» (no «a mano»)', { skip: !PS }, () => {
  const salida = correr(["$script:periodoRes = 'elegida-rueda'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i3,periodo:Últimas 24 horas')
})

test('e1.13 · regla automática: el clásico leído sin error cuenta como «otro-informe» y vuelve al fusionado; sin la señal, nada', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'pieza'; $script:recuperarAuto = 15",
    // Primera vez: empieza a contar, aún no actúa.
    "[void](Atiende-Recuperar '' $true); 'a: [' + ($script:bit -join ',') + '] cuenta=' + [bool]$script:errDesde",
    '$script:errDesde = (Get-Date).AddMinutes(-16)',
    "[void](Atiende-Recuperar '' $true); 'b: ' + ($script:bit -join ',') + ' ' + $script:matrixTexto.Split(' ')[3]",
    "$script:informe = 'pieza'; $script:bit.Clear(); Remove-Item $archivoRecupParadas; $script:errDesde = (Get-Date).AddMinutes(-16)",
    "[void](Atiende-Recuperar ''); 'c: [' + ($script:bit -join ',') + '] errDesde=[' + $script:errDesde + ']'",
  ].join('\n'))
  assert.strictEqual(salida[0], 'a: [] cuenta=True')
  assert.strictEqual(salida[1], 'b: clic:i3,periodo:Últimas 24 horas recuperado')
  assert.strictEqual(salida[2], 'c: [] errDesde=[]')
})

test('e1.13 · pedido manual con el clásico a la vista: lleva al fusionado', { skip: !PS }, () => {
  const salida = correr(["$script:informe = 'pieza'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i3,periodo:Últimas 24 horas')
})
test('Codex · ciclo normal: si periodo-rueda.json no se puede guardar, el espacio de 30 min se respeta en memoria', { skip: !PS }, () => {
  const salida = correr([
    AUTO,
    "$archivoPeriodoRueda = Join-Path $dir 'no-existe\periodo-rueda.json'",
    "$script:periodoRes = 'rueda-no-cambia'; [void](Periodo-Auto 'grilla' $true $false $false); $script:bit -join ','",
    "$script:bit.Clear(); [void](Periodo-Auto 'grilla' $true $false $false); '[' + ($script:bit -join ',') + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['periodo:Últimas 24 horas', '[]'])
})
// ---- fin e1.13 ----

// ---- e1.14: tabla vacía ----
// Foto simulada: 'vacia' = 0 filas y 0 columnas. El fusionado aparece al «Actualizar» con «Última semana».
const VACIA = [
  "$script:informe = 'vacia'; $script:enc = @(); $script:ncol = 0; $script:per = 'Últimas 24 horas'; $script:ampliaSirve = $true; $script:cargaFusion = $false",
  "function Foto { $f = @{ error = ''; el = $null; gp = $null; filas = 0; rango = [string[]]@('2026-12-06 00:28:48', '2026-12-08 00:00:00'); limite = $true; fusion = $false; licencia = $false; enc = [string[]]@(); ncol = 0; dfilas = 0; dcols = 0; dgrillas = 1 }; if ($script:informe -eq 'fusion') { $f.fusion = $true; $f.el = 'grilla'; $f.gp = 'gp'; $f.filas = 5 } elseif ($script:informe -eq 'vacia') { $f.error = 'tabla-vacia'; $f.vacia = 'grilla' } else { $f.error = 'otro-informe' }; return $f }",
  "function Recup-Valor-Periodo($v) { return $script:per }",
  "function Elige-Periodo-Forzado($el, [string]$pedida) { $script:bit.Add('periodo:' + $pedida); $script:per = $pedida; return 'elegida-rueda' }",
  "function Invoca-Boton($b) { $script:bit.Add('actualiza'); if ($script:ampliaSirve -and $script:per -eq 'Última semana') { $script:informe = 'fusion' }; return $true }",
].join('\n')

test('e1.14 · recuperar con la tabla sin columnas: amplía el periodo en el último informe y queda ahí (no vuelve a 24 h, que la vaciaría)', { skip: !PS }, () => {
  const salida = correr([VACIA, `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', "'reanclar=' + $script:reanclar + ' ya=' + $script:refrescarYa"].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado-periodo-amplio paso=6 atendido=True bit=clic:i3,actualiza,periodo:Última semana,actualiza')
  assert.strictEqual(salida[1], 'reanclar=True ya=True')
})

test('e1.14 · recuperar: si ni así hay columnas, devuelve el periodo, no prueba otros informes y deja el diagnóstico (≤200)', { skip: !PS }, () => {
  const salida = correr([VACIA, '$script:ampliaSirve = $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, "($script:bit -join ',')", '$script:matrixTexto', '$script:matrixTexto.Length'].join('\n'))
  assert.strictEqual(salida[0], 'clic:i3,actualiza,periodo:Última semana,actualiza,periodo:Últimas 24 horas')
  assert.ok(FORMATO_MATRIX.test(salida[1]), salida[1])
  assert.ok(salida[1].includes('paso=4/6 detenido:tabla-vacia|it=3/3,pr=1,hab=3,min=0,act=1,enc=+0,f=0,c=0,g=1,l=1,r=060028,v='), salida[1])
  assert.ok(Number(salida[2]) <= 200)
})

test('e1.14 · regla automática: «tabla-vacia» cuenta como error recuperable; «sin-filas» (planta detenida) no hace nada', { skip: !PS }, () => {
  const salida = correr([
    VACIA, "$script:recuperarAuto = 15; $script:errDesde = (Get-Date).AddMinutes(-60)",
    "[void](Atiende-Recuperar 'sin-filas'); 'a: [' + ($script:bit -join ',') + '] ' + [bool]$script:errDesde",
    "$script:errDesde = (Get-Date).AddMinutes(-16); [void](Atiende-Recuperar 'tabla-vacia'); 'b: ' + ($script:bit -join ',')",
    "$script:bit.Clear(); $script:errDesde = (Get-Date).AddMinutes(-16); $script:informe = 'vacia'; [void](Atiende-Recuperar 'tabla-vacia'); 'c: [' + ($script:bit -join ',') + ']'",
    "Remove-Item $archivoRecupParadas; $script:recarga = @{}; [void](Atiende-Recuperar 'tabla-vacia'); 'd: [' + ($script:bit -join ',') + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['a: [] False', 'b: clic:i3,actualiza,periodo:Última semana,actualiza', 'c: []', 'd: []'])
})

const FECHA_EXACTA = () => funcion('Fecha-Exacta')
const COMBO4 = "function Combo-Periodo($v) { return @{ error = ''; el = 'combo'; valor = $script:comboValor; items = @(); nombres = [string[]]@('Usuario definido', 'Últimas 24 horas', 'Última semana') } }"
test('e1.14 · sin vaivén: desde «Última semana» vuelve a 24 h solo con filas recientes (dejando un cupo) o con el rango terminado', { skip: !PS }, () => {
  const salida = correr([
    AUTO, COMBO4, FECHA_EXACTA(),
    "$script:horas = 30; function Fila-Celdas($gp, [int]$r) { return @((Get-Date).AddHours(-$script:horas).ToString('yyyy-MM-dd'), (Get-Date).AddHours(-$script:horas).ToString('HH:mm:ss')) }",
    "$script:comboValor = 'Última semana'; $script:amplioInutil = $false; $fut = [string[]]@('2026-01-01 00:00:00', '2999-01-01 00:00:00')",
    "function V($ran) { $script:bit.Clear(); $script:periodoAutoUlt = $null; $c = Periodo-Auto 'grilla' $true $false $false 'gp' 5 $ran; return ('c=' + $c + ' bit=' + ($script:bit -join ',')) }",
    "'viejas ' + (V $fut)", "$script:horas = 1; 'recientes ' + (V $fut)",
    'Remove-Item $archivoPeriodoRueda', veces('$archivoPeriodoRueda', 1, 2, 3, 4, 5), "'ultimo-cupo ' + (V $fut)",
    "$script:horas = 30; 'vencido ' + (V ([string[]]@('2026-01-01 00:00:00', '2026-01-02 00:00:00'))) + ' inutil=' + $script:amplioInutil",
  ].join('\n'))
  assert.deepStrictEqual(salida, [
    'viejas c=False bit=',
    'recientes c=True bit=periodo:Últimas 24 horas',
    'ultimo-cupo c=False bit=',
    'vencido c=True bit=periodo:Últimas 24 horas inutil=True',
  ])
})

test('e1.14 · Periodo-Amplia: con cupo común de 1/30 min y 6/24 h; nunca bloqueada, apagada ni si ya está', { skip: !PS }, () => {
  const salida = correr([
    AUTO, COMBO4, "$script:comboValor = 'Últimas 24 horas'; $script:amplioInutil = $false",
    "function A { $script:bit.Clear(); $c = Periodo-Amplia 'g'; return ('c=' + $c + ' bit=' + ($script:bit -join ',')) }",
    '$script:bloqueada = $true; A', '$script:bloqueada = $false; $script:periodoAuto = $false; A', '$script:periodoAuto = $true',
    "$script:comboValor = 'Última semana'; A", "$script:comboValor = 'Últimas 24 horas'; A", 'A',
    '$script:periodoAutoUlt = $null', veces('$archivoPeriodoRueda', 1, 2, 3, 4, 5, 6), 'A',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['c=False bit=', 'c=False bit=', 'c=False bit=', 'c=True bit=periodo:Última semana', 'c=False bit=', 'c=False bit='])
})

// Ciclo real con Foto y Matrix simulados.
const CICLO = () => [
  AUTO, COMBO4, funcion('Ciclo'),
  "$script:comboValor = 'Últimas 24 horas'; $script:amplioInutil = $false; $script:topeCicloSeg = 600; $script:rangoAuto = $false; $ESPERA_FUSION = 30; $esperaRecarga = 12; $script:periodoRelativo = $true; $script:fusionRel = ''",
  "function Ventana-De($e) { return 'v' }; function Paso-Periodo($e, [bool]$a, [bool]$b) { return $false }; function Rel-Fusion { return $false }",
  "function Re-Ancla($gp, [int]$n, $e) { $script:bit.Add('reancla:' + $n); return 'movida' }",
  "function Lee-Tabla($gp, [int]$n, $e, $rl, [bool]$a, [bool]$b) { $script:bit.Add('lee:' + $n); return @{ items = (New-Object System.Collections.Generic.List[object]); relectura = $false; gate0 = 0; parcial = $false; hastaIdx = $n - 1; anclaOk = $true } }",
  "function Boton-Actualizar($v) { $o = [pscustomobject]@{}; $o | Add-Member ScriptMethod GetCurrentPattern { param($p) $i = [pscustomobject]@{}; $i | Add-Member ScriptMethod Invoke { Pulsa }; return $i }; return $o }",
  "function Pulsa { $script:bit.Add('actualiza'); $script:pulsos++; if ($script:pulsos -ge $script:llegan) { $script:estado4 = 'fusion'; $script:n4 = 5 } }; $script:pulsos = 0; $script:llegan = 99",
  'function Invoca-Boton($b) { Pulsa; return $true }',
  "function Foto { $f = @{ error = ''; el = $null; gp = $null; filas = 0; rango = [string[]]@(); limite = $false; p0 = $null; fusion = $false; licencia = $false }; if ($script:estado4 -eq 'fusion') { $f.fusion = $true; $f.el = 'g'; $f.filas = $script:n4; $f.gp = [pscustomobject]@{ Current = [pscustomobject]@{ RowCount = $script:n4 } } } else { $f.error = 'tabla-vacia'; $f.vacia = 'g' }; return $f }",
  "function C([bool]$rec = $false) { $script:bit.Clear(); $e = @{ ancla = @{ idx = 900; texto = 'x' }; primera = 'p'; ultima = 'u'; piezas = 7 }; $r = @(Ciclo $e ([Diagnostics.Stopwatch]::StartNew()) $true $rec) | Where-Object { $_ -is [hashtable] } | Select-Object -Last 1; return ('error=' + $r.error + ' piezas=' + $r.piezas + ' lec=' + [bool]$r.lec + ' ancla=' + $e.ancla.idx + ' bit=' + ($script:bit -join ',')) }",
].join('\n')

test('e1.14 · ciclo: sin columnas igual pulsa «Actualizar»; si la tabla aparece re-ancla y lee; en RECARGA no toca nada', { skip: !PS }, () => {
  const salida = correr([
    CICLO(), "$script:estado4 = 'vacia'", 'C $true', '$script:llegan = 1; C',
    "$script:estado4 = 'vacia'; $script:llegan = 99; $script:pulsos = 0; C", 'C',
  ].join('\n'))
  assert.deepStrictEqual(salida, [
    'error=tabla-vacia piezas=7 lec=False ancla=900 bit=',
    'error= piezas=7 lec=True ancla=900 bit=actualiza,actualiza,reancla:5,lee:5',
    'error=tabla-vacia piezas=7 lec=False ancla=900 bit=actualiza,periodo:Última semana,actualiza',
    // Sin cupo (30 min): solo «Actualizar».
    'error=tabla-vacia piezas=7 lec=False ancla=900 bit=actualiza',
  ])
})

test('e1.14 · ciclo: el fusionado vacío es «sin-filas» (no «tabla-inestable»), no lee ni toca el ancla, y al volver las filas re-ancla', { skip: !PS }, () => {
  const salida = correr([
    CICLO(), "$script:estado4 = 'fusion'; $script:n4 = 0", 'C', "'reanclar=' + $script:reanclar + ' ya=' + $script:refrescarYa", 'C', '$script:llegan = 1; C',
  ].join('\n'))
  assert.deepStrictEqual(salida, [
    'error=sin-filas piezas=7 lec=False ancla=900 bit=actualiza,periodo:Última semana',
    'reanclar=True ya=True',
    'error=sin-filas piezas=7 lec=False ancla=900 bit=actualiza',
    'error= piezas=7 lec=True ancla=900 bit=actualiza,reancla:5,lee:5',
  ])
})
// ---- fin e1.14 ----
// ---- e1.14.1: el fusionado por nombre, la ventana activa y los nombres en el diagnóstico ----
const FUSION_NOMBRE = 'Puerta 0 + Pieza pieza grader + extras'

test('e1.14.1 · Es-Nombre-Fusion: el nombre con o sin tildes, mayúsculas o espacios; nunca el clásico ni «Puerta 0» solos', { skip: !PS }, () => {
  const salida = correr([
    "@('Puerta 0 + Pieza pieza grader + extras', 'PUERTA 0 + PIEZA PIEZA GRADER + EXTRAS', '  Puerta  0 +Pieza pieza grader+ extras ', 'Puerta 0 + Pieza pieza grader + extras (copia)') | ForEach-Object { 'si=' + (Es-Nombre-Fusion $_) }",
    "@('Pieza pieza Grader', 'Puerta 0', 'Puerta 0 + Pieza pieza Grader', '', 'Extras') | ForEach-Object { 'no=' + (Es-Nombre-Fusion $_) }",
    "'clasico=' + (Es-Nombre-Clasico 'Pieza pieza Grader') + ',' + (Es-Nombre-Clasico $FUSION)",
  ].join('\n').replace('$FUSION', `'${FUSION_NOMBRE}'`))
  assert.deepStrictEqual(salida.slice(0, 4), ['si=True', 'si=True', 'si=True', 'si=True'])
  assert.deepStrictEqual(salida.slice(4, 9), ['no=False', 'no=False', 'no=False', 'no=False', 'no=False'])
  assert.strictEqual(salida[9], 'clasico=True,False')
})

test('e1.14.1 · hallado por nombre (aunque no sea el último): pulsa SOLO ese y recupera', { skip: !PS }, () => {
  const salida = correr([
    `$script:nombresItems = @{ i1 = '${FUSION_NOMBRE}'; i2 = 'Pieza pieza Grader'; i3 = 'Turnos' }`,
    "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); if ($el -eq 'i1') { $script:informe = 'fusion' }; return '' }",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'log=' + (($script:logs | Where-Object { $_ -like '*paso 4*' }) -join ' // ')",
  ].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=clic:i1,periodo:Últimas 24 horas')
  assert.ok(salida[1].includes('fusionado por nombre=ítem 1') && salida[1].includes(FUSION_NOMBRE), salida[1])
})

test('e1.14.1 · el fusionado pulsado y la tabla sin columnas (planta sin producción): no prueba otros, se detiene con su motivo y pide re-anclar', { skip: !PS }, () => {
  const salida = correr([
    `$script:nombresItems = @{ i1 = 'Turnos'; i2 = '${FUSION_NOMBRE}'; i3 = 'Pieza pieza Grader' }`,
    "$script:cargaFusion = $false; $script:enc = @(); $script:ncol = 0; $script:minimizada = $true",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'reanclar=' + $script:reanclar + ' ya=' + $script:refrescarYa",
    '$script:matrixTexto',
    '$script:matrixTexto.Length',
  ].join('\n'))
  assert.ok(salida[0].startsWith('res=detenido:fusionado-sin-columnas|it=2/3,pr=1,hab=3,min=1,act=1,enc=+0,nom=2/3,fg=1,vis=2:puerta_0_+_pie~3:pieza_pieza_gr~1:turnos '), salida[0])
  assert.ok(salida[0].endsWith('paso=4 atendido=True bit=muestra,clic:i2,actualiza,oculta'), salida[0])
  assert.strictEqual(salida[1], 'reanclar=True ya=True')
  assert.ok(FORMATO_MATRIX.test(salida[2]), salida[2])
  assert.ok(Number(salida[3]) <= 200)
})

test('e1.14.1 · sin nombre que calce, por posición y sin el clásico: nunca «Pieza pieza Grader» ni deja de declarar los nombres', { skip: !PS }, () => {
  const salida = correr([
    "$script:nombresItems = @{ i1 = 'Turnos'; i2 = 'Puerta 0'; i3 = 'Pieza pieza Grader' }",
    "$script:cargaFusion = $false; $script:alFrente = $false",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
  ].join('\n'))
  assert.ok(salida[0].includes('bit=clic:i2,actualiza,clic:i1,actualiza') && !salida[0].includes('clic:i3'), salida[0])
  assert.ok(salida[0].startsWith('res=detenido:no-cargo-fusionado|it=1/3,pr=2,') && salida[0].includes(',nom=0/3,fg=0,vis=2:puerta_0~1:turnos~3:pieza_pieza_gr'), salida[0])
})

test('e1.14.1 · con 23 informes de nombre largo y pedido ISO, la clave matrix cabe en 200, conserva la hora y pone primero el pulsado', { skip: !PS }, () => {
  const salida = correr([
    "$lista = @(1..23 | ForEach-Object { 'i' + $_ })",
    "function Recup-Informes($v) { return @{ cat = 'cat'; area = 'area'; items = $lista } }",
    "function Info-Item($el) { if ($el -eq 'area') { return @{ habilitado = $true; rect = @{ x = 0.0; y = 0.0; w = 200.0; h = 300.0 } } }; return @{ habilitado = $true; rect = @{ x = 0.0; y = 10.0; w = 200.0; h = 35.0 } } }",
    "foreach ($i in $lista) { $script:nombresItems[$i] = 'Informe de producción número ' + $i + ' con nombre larguísimo' }",
    `$script:nombresItems['i21'] = '${FUSION_NOMBRE}'`,
    "$script:cargaFusion = $false; $script:enc = @(); $script:ncol = 0",
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    '$script:matrixTexto',
    '$script:matrixTexto.Length',
  ].join('\n'))
  assert.ok(FORMATO_MATRIX.test(salida[0]), salida[0])
  assert.ok(Number(salida[1]) <= 200, salida[1])
  assert.ok(salida[0].includes('fusionado-sin-columnas|it=21/23,pr=1,hab=23') && salida[0].includes(',nom=21/23,fg=1,vis=21:puerta_0_+_pie~23:informe_de_pro~'), salida[0])
  assert.ok(/~\+\d+ \d{2}:\d{2}$/.test(salida[0]), salida[0])
})

test('e1.14.1 · Texto-Recup recorta el resultado y no la hora', { skip: !PS }, () => {
  const salida = correr([`Texto-Recup '${PEDIDO}' 4 ('detenido:' + ('x' * 400)) ([datetime]'2026-12-07 00:41:00')`].join('\n'))
  assert.strictEqual(salida[0].length, 200)
  assert.ok(salida[0].endsWith('x 00:41') && FORMATO_MATRIX.test(salida[0]), salida[0])
})

test('e1.14.1 · la ventana se activa ANTES de buscar «Informes», solo con llamadas de Windows (sin teclado ni mouse)', { skip: !PS }, () => {
  const salida = correr([
    "function Recup-Activa($v) { $script:ev.Add('activa'); return $true }",
    '$script:minimizada = $true',
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    "$script:ev -join ','",
  ].join('\n'))
  assert.ok(salida[0].startsWith('muestra,e1,activa,informes'), salida[0])
  const act = funcion('Recup-Activa') + funcion('Prepara-Activar')
  assert.ok(act.includes('AttachThreadInput') && act.includes('SetForegroundWindow') && act.includes('EspejoGrader.Activar'))
  // El periodo del ciclo normal sigue mostrando sin activar (SW_SHOWNOACTIVATE).
  assert.ok(LECTOR.includes('function Recup-Muestra($ventana) { return (Recup-ShowWindow $ventana 4) }'))
})
test('e1.14.1 · con e1.14: el fusionado por nombre y la tabla vacía (aún tras «Última semana») se detiene en «tabla-vacia» con los nombres y pide re-anclar', { skip: !PS }, () => {
  const salida = correr([
    VACIA,
    "$script:ampliaSirve = $false",
    `$script:nombresItems = @{ i1 = 'Turnos'; i2 = '${FUSION_NOMBRE}'; i3 = 'Pieza pieza Grader' }`,
    `$r = Recuperar-Matrix '${PEDIDO}' $false`,
    'Resumen $r',
    "'reanclar=' + $script:reanclar",
    '$script:matrixTexto',
  ].join('\n'))
  assert.ok(salida[0].startsWith('res=detenido:tabla-vacia|it=2/3,pr=1,') && salida[0].includes(',nom=2/3,fg=1,vis=2:puerta_0_+_pie'), salida[0])
  assert.ok(!salida[0].includes('clic:i3') && !salida[0].includes('clic:i1'), salida[0])
  assert.strictEqual(salida[1], 'reanclar=True')
  assert.ok(FORMATO_MATRIX.test(salida[2]) && salida[2].length <= 200, salida[2])
})
// ---- fin e1.14.1 ----
// ---- e1.16: reinicio de Matrix, recién abierto y «sin-filas» ----
// La escalera nunca carga el fusionado salvo en el Matrix reabierto; cada A es un intento automático (con su espacio ya cumplido).
const REINICIO = [
  "$script:informe = 'otro'; $script:cargaFusion = $false; $script:recuperarAuto = 15; $script:baaderProduce = $true; $script:sirveReabrir = $true",
  "function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $true; $script:informe = 'otro'; $script:cargaFusion = [bool]$script:sirveReabrir; return $true }",
  "function Corta { return (@($script:bit | Where-Object { $_ -match '^(cierra|abre)' }) -join ',') }",
  "function A([string]$e = 'otro-informe') { Remove-Item $archivoRecuperaciones, $archivoRecupParadas -ErrorAction SilentlyContinue; $script:bit.Clear(); $script:errDesde = (Get-Date).AddMinutes(-60); [void](Atiende-Recuperar $e); return ('[' + (Corta) + '] f=' + (Lee-Fallas) + ' ' + ($script:matrixTexto.Split(' ')[3] -replace '\\|.*$', '')) }",
  "function Cierres { return (Lee-VecesDe $archivoCierres (Get-Date)).Count }",
].join('\n')

test('e1.16 · una falla no cierra; la segunda seguida cierra UNA vez, reabre y completa; el contador vuelve a cero', { skip: !PS }, () => {
  const salida = correr([REINICIO, 'A', 'A', "'cierres=' + (Cierres) + ' marca=[' + $script:matrixAbierto + ']'", "'dijo=' + [bool]($script:textos | Where-Object { $_ -like '*paso=2/6 reiniciando *' })"].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=1 detenido:no-cargo-fusionado', '[cierra:100,abre] f=0 recuperado-reinicio', 'cierres=1 marca=[]', 'dijo=True'])
})

test('e1.16 · el contador vive en disco: con una falla anotada antes de arrancar, la siguiente ya reinicia', { skip: !PS }, () => {
  const salida = correr([REINICIO, "[IO.File]::WriteAllText($archivoFallas, '1', $UTF8)", 'A'].join('\n'))
  assert.strictEqual(salida[0], '[cierra:100,abre] f=0 recuperado-reinicio')
})

test('e1.16 · Matrix colgado dos veces: cierra y reabre; solo el PID de la ruta guardada', { skip: !PS }, () => {
  const salida = correr([REINICIO, '$script:procs.Clear()', `Add-Proc 100 '${RUTA}' $false`, `Add-Proc 200 '${OTRA}' $true`, "A 'excepcion'", "A 'excepcion'", "($script:procs | ForEach-Object { $_.Id }) -join ','"].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=1 detenido:no-responde', '[cierra:100,abre] f=0 recuperado-reinicio', '200,300'])
})

test('e1.16 · si tras reabrir tampoco carga: sin bucle (espera los 30 min), el texto lo dice y el cierre siguiente pide otra falla', { skip: !PS }, () => {
  const salida = correr([REINICIO, '$script:sirveReabrir = $false', 'A', 'A', "$script:bit.Clear(); $script:errDesde = (Get-Date).AddMinutes(-60); [void](Atiende-Recuperar 'otro-informe'); 'ya: [' + ($script:bit -join ',') + ']'", 'A', "'cierres=' + (Cierres)"].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=1 detenido:no-cargo-fusionado', '[cierra:100,abre] f=1 detenido:reinicio-no-cargo-fusionado', 'ya: []', '[cierra:300,abre] f=1 detenido:reinicio-no-cargo-fusionado', 'cierres=2'])
})

test('e1.16 · no cierra: sin producción, PC en uso, licencia, bloqueada, RECARGA, sin ruta con qué reabrir, sin cupo de apertura o abrir apagado', { skip: !PS }, () => {
  const salida = correr([
    REINICIO, veces('$archivoAbrir', 1),
    'function M { return (Motivo-No-Reinicia (Get-Date)) }',
    "'[' + (M) + ']'",
    '$script:baaderProduce = $false; M; $script:baaderProduce = $true',
    '$script:sinUso = 599; M; $script:sinUso = -1; M; $script:sinUso = 900',
    '$script:licencia = $true; M; $script:licencia = $false',
    '$script:bloqueada = $true; M; $script:bloqueada = $false',
    "$script:marcaRecarga = '5'; M; $script:recargaHecha = '5'; '[' + (M) + ']'",
    '$script:existeRuta = $false; M; $script:existeRuta = $true',
    '$script:abrirMatrix = $false; M; $script:abrirMatrix = $true',
    veces('$archivoAbrir', 1, 2, 3, 4, 5, 6), 'M', 'Remove-Item $archivoAbrir',
    veces('$archivoCierres', 1, 2, 3), 'M', 'Remove-Item $archivoCierres',
    'Remove-Item $archivoRutaMatrix; M',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['[]', 'baader-sin-producir', 'espera-uso', 'espera-uso', 'licencia', 'bloqueada', 'recarga', '[]', 'sin-ruta', 'no-abre-apagado', 'tope-aperturas', 'tope-cierres', 'sin-ruta'])
})

test('e1.16 · regla entera: sin producción no cierra por más que falle; al producir, la falla siguiente reinicia', { skip: !PS }, () => {
  const salida = correr([REINICIO, '$script:baaderProduce = $false', 'A', 'A', 'A', '$script:baaderProduce = $true', 'A'].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=1 detenido:no-cargo-fusionado', '[] f=2 detenido:no-cargo-fusionado', '[] f=3 detenido:no-cargo-fusionado', '[cierra:100,abre] f=0 recuperado-reinicio'])
})

test('e1.16 · regla entera: PC en uso entre la falla y el cierre, y tope de 3 cierres compartido: no cierra', { skip: !PS }, () => {
  const salida = correr([
    REINICIO, "[IO.File]::WriteAllText($archivoFallas, '1', $UTF8)",
    // Libre al empezar la escalera y en uso al ir a cerrar.
    '$script:usos = 0; function Segundos-Sin-Uso { $script:usos++; if ($script:usos -gt 1) { return 5 }; return 900 }',
    'A',
    'function Segundos-Sin-Uso { return 900 }', veces('$archivoCierres', 1, 2, 3), 'A',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=2 detenido:no-cargo-fusionado', '[] f=3 tope-cierres'])
})

test('e1.16 · si el cierre no se puede anotar, no cierra', { skip: !PS }, () => {
  const salida = correr([REINICIO, "$archivoCierres = Join-Path $dir 'no-existe\\c.json'", "[IO.File]::WriteAllText($archivoFallas, '1', $UTF8)", 'A'].join('\n'))
  assert.strictEqual(salida[0], '[] f=0 detenido:sin-registro')
})

test('e1.16 · si alguien toca el PC durante el reinicio, Matrix queda abierto igual y sin clics; la marca sigue para después', { skip: !PS }, () => {
  const salida = correr([
    REINICIO, "[IO.File]::WriteAllText($archivoFallas, '1', $UTF8)",
    '$script:usos = 0; function Segundos-Sin-Uso { $script:usos++; if ($script:usos -gt 2) { return 5 }; return 900 }',
    'A', "'marca=' + [bool]$script:matrixAbierto",
    "function Segundos-Sin-Uso { return 900 }; $script:errDesde = $null; $script:bit.Clear(); [void](Atiende-Recuperar 'otro-informe'); ($script:bit -join ',')",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['[cierra:100,abre] f=0 espera-uso', 'marca=True', 'clic:i3,periodo:Últimas 24 horas'])
})

test('e1.16 · el contador vuelve a cero con una lectura sana, al recuperar (solo o a mano) y con otra clase de falla; una barrera no lo toca', { skip: !PS }, () => {
  const salida = correr([
    REINICIO,
    'function P { [void](Guarda-Fallas 1) }',
    "P; [void](Atiende-Recuperar ''); 'sana=' + (Lee-Fallas)",
    'P; $script:cargaFusion = $true; A',
    `P; $script:informe = 'otro'; $script:recuperarPedido = '${PEDIDO}'; [void](Atiende-Recuperar 'otro-informe'); 'mano=' + (Lee-Fallas); $script:recuperarPedido = ''`,
    "P; $script:informe = 'otro'; function Recup-Pulsa-Item($v, [int]$i) { return 'detenido:clic-no-enviado' }; A",
    'P; $script:sinUso = 5; A',
    "P; [void](Atiende-Recuperar 'sin-boton'); 'otro-error=' + (Lee-Fallas)",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['sana=0', '[] f=0 recuperado', 'mano=0', '[] f=0 detenido:clic-no-enviado', '[] f=1 espera-uso', 'otro-error=1'])
})

test('e1.16 · el pedido manual fallido no cuenta ni reinicia', { skip: !PS }, () => {
  const salida = correr([REINICIO, '[void](Guarda-Fallas 1)', `$script:recuperarPedido = '${PEDIDO}'`, "[void](Atiende-Recuperar 'otro-informe')", "'[' + (Corta) + '] f=' + (Lee-Fallas)"].join('\n'))
  assert.strictEqual(salida[0], '[] f=1')
})

// Abre-Matrix real (lanzamiento simulado) y después el informe queda en otro.
const ABRE = "$script:informe = 'otro'; $script:recuperarAuto = 15; [void](Abre-Matrix (Get-Date)); $script:bit.Clear(); function B([string]$e = 'otro-informe') { $script:bit.Clear(); [void](Atiende-Recuperar $e); return ('[' + ($script:bit -join ',') + ']') }"
test('e1.16 · recién abierto por el lector y en otro informe: UN intento inmediato (sin N min ni los 30 de espacio) que cuenta en el tope', { skip: !PS }, () => {
  const salida = correr([
    ABRE, '$script:cargaFusion = $false; $script:hayBoton = $false; $script:baaderProduce = $true', veces('$archivoRecuperaciones', 0.1),
    "B 'sin-tabla'", 'B', 'B', "'rec=' + (Lee-VecesDe $archivoRecuperaciones (Get-Date)).Count",
  ].join('\n'), { procs: false })
  assert.deepStrictEqual(salida, ['[]', '[clic:i3,clic:i2,clic:i1,clic:i3]', '[]', 'rec=2'])
})

test('e1.16 · recién abierto: respeta «Recuperar solo» apagado, el PC en uso (espera y actúa después), el tope diario, la caducidad y la lectura sana', { skip: !PS }, () => {
  const salida = correr([
    ABRE,
    '$script:recuperarAuto = 0; B; $script:recuperarAuto = 15',
    '$script:sinUso = 30; B; $script:sinUso = 900; B',
    "$script:informe = 'otro'; $script:matrixAbierto = Get-Date", veces('$archivoRecuperaciones', 1, 2, 3, 4, 5, 6), 'B', 'Remove-Item $archivoRecuperaciones', 'B',
    '$script:matrixAbierto = (Get-Date).AddMinutes(-31); $script:errDesde = $null; B',
    "$script:matrixAbierto = Get-Date; B ''; $script:errDesde = $null; B",
  ].join('\n'), { procs: false })
  assert.deepStrictEqual(salida, ['[]', '[]', '[clic:i3,periodo:Últimas 24 horas]', '[]', '[]', '[]', '[]', '[]'])
})

// Fusionado a la vista y vacío; $script:nFilas = filas que muestra tras «Actualizar».
const SINFILAS = [
  REINICIO,
  "$script:nFilas = 0; $script:informe = 'fusion'; $script:cargaFusion = $true",
  "function Foto { $f = @{ error = ''; el = $null; gp = $null; filas = 0; rango = [string[]]@(); fusion = $false; licencia = $false; enc = [string[]]@(); ncol = 0 }; if ($script:procs.Count -eq 0) { $f.error = 'sin-matrix' } elseif ($script:informe -eq 'fusion') { $f.fusion = $true; $f.el = 'g'; $f.filas = $script:nFilas } else { $f.error = 'otro-informe' }; return $f }",
  "function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $true; $script:informe = 'otro'; $script:nFilas = 5; return $true }",
  "function S([int]$min) { Remove-Item $archivoRecuperaciones -ErrorAction SilentlyContinue; $script:bit.Clear(); $script:sinFilasDesde = (Get-Date).AddMinutes(-$min); [void](Atiende-Recuperar 'sin-filas'); return ('[' + ($script:bit -join ',') + '] f=' + (Lee-Fallas) + ' ' + $script:matrixTexto.Split(' ')[3]) }",
].join('\n')
test('e1.16 · «sin-filas» produciendo ≥30 min: cuenta como falla (no «recuperado»); a la segunda reinicia', { skip: !PS }, () => {
  const salida = correr([SINFILAS, 'S 29', 'S 31', 'S 31'].join('\n'))
  assert.deepStrictEqual(salida.map((l) => l.trim()), [
    '[] f=0',
    '[periodo:Últimas 24 horas,actualiza] f=1 detenido:sin-filas',
    '[periodo:Últimas 24 horas,actualiza,cierra:100,abre,clic:i3,periodo:Últimas 24 horas,actualiza] f=0 recuperado-reinicio',
  ])
})

test('e1.16 · «sin-filas» sin producción: ni clics ni cierres, y los minutos detenida no cuentan', { skip: !PS }, () => {
  const salida = correr([SINFILAS, '$script:baaderProduce = $false', 'S 300', 'S 300', "$script:baaderProduce = $true; [void](Atiende-Recuperar 'sin-filas'); '[' + ($script:bit -join ',') + '] recien=' + (((Get-Date) - $script:sinFilasDesde).TotalMinutes -lt 1)"].join('\n'))
  assert.deepStrictEqual(salida.map((l) => l.trim()), ['[] f=0', '[] f=0', '[] recien=True'])
})

test('e1.16 · Envia: `baaderProduce` vale solo en la respuesta de ese envío; sin campo o con el envío fallido = no produce', { skip: !PS }, () => {
  const salida = correr([
    funcion('Envia'), funcion('Fin-Vivo'), funcion('Marca-Revocada'),
    "$ESPERA_VIVO = 60; $VIVO_TOPE_SEG = 1800; $equipo = 'PC'; $url = 'http://x'; $script:llave = 'k'; $script:vivoFin = $null; $cada = 300",
    "function Invoke-WebRequest { param($Uri, $Method, $Headers, $ContentType, $Body, [switch]$UseBasicParsing, $TimeoutSec) if (-not $script:cuerpo) { throw 'red' }; return [pscustomobject]@{ StatusCode = 200; Content = $script:cuerpo } }",
    "foreach ($c in @('{\"ok\":true,\"baaderProduce\":true}', '', '{\"ok\":true,\"baaderProduce\":true}', '{\"ok\":true}')) { $script:cuerpo = $c; [void](Envia @() @{}); [string]$script:baaderProduce }",
  ].join('\n'), { finas: false, procs: false })
  assert.deepStrictEqual(salida, ['True', 'False', 'True', 'False'])
})
// ---- fin e1.16 ----

// ---- e1.18: lista distinta, Baader paradas e «Informes» que no abre ----
const CANT = (n) => `$script:lst = @(1..${n} | ForEach-Object { 'i' + $_ }); function Recup-Informes($v) { return @{ cat = 'cat'; area = 'area'; items = $script:lst } }; function Info-Item($el) { return @{ habilitado = $true; rect = @{ x = 0.0; y = 10.0; w = 200.0; h = 35.0 } } }`
const LISTA = "'lista=' + $(if (Test-Path $archivoLista) { [IO.File]::ReadAllText($archivoLista) } else { '-' })"

test('e1.18 · lista distinta a la buena y sin nombres (07-12: 13 en vez de 23): no pulsa NADA, lo dice y deja la lista en duda', { skip: !PS }, () => {
  const salida = correr([CANT(13), 'Guarda-Lista 23 $false', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', '$script:matrixTexto', LISTA].join('\n'))
  assert.strictEqual(salida[0], 'res=detenido:lista-distinta|hay=13,hab=13,buena=23 paso=4 atendido=True bit=')
  assert.ok(FORMATO_MATRIX.test(salida[1]) && salida[1].length <= 200, salida[1])
  assert.strictEqual(salida[2], 'lista=23 ?')
})

test('e1.18 · primera vez, sin referencia: con los 23 de planta prueba y guarda; con otra cantidad no pulsa', { skip: !PS }, () => {
  const va = correr([CANT(23), 'Remove-Item $archivoLista', "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); if ($el -eq 'i23') { $script:informe = 'fusion' }; return '' }", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', LISTA].join('\n'))
  assert.deepStrictEqual(va, ['res=recuperado paso=6 atendido=True bit=clic:i23,periodo:Últimas 24 horas', 'lista=23'])
  const no = correr(['Remove-Item $archivoLista', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(no[0], 'res=detenido:lista-distinta|hay=3,hab=3,buena=23 paso=4 atendido=True bit=')
})

test('e1.18 · hallado por nombre, la lista distinta no estorba y queda como la buena', { skip: !PS }, () => {
  const salida = correr(['Guarda-Lista 23 $false', `$script:nombresItems = @{ i3 = '${FUSION_NOMBRE}' }`, `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', LISTA].join('\n'))
  assert.deepStrictEqual(salida, ['res=recuperado paso=6 atendido=True bit=clic:i3,periodo:Últimas 24 horas', 'lista=3'])
})

test('e1.18 · archivo de lista ilegible = sin referencia', { skip: !PS }, () => {
  const salida = correr(["foreach ($x in @('', 'abc', '0', '23 x', '-4')) { [IO.File]::WriteAllText($archivoLista, $x, $UTF8); $l = Lee-Lista; '' + $l.n + ' ' + $l.duda }", "[IO.File]::WriteAllText($archivoLista, '17 ?', $UTF8); $l = Lee-Lista; '' + $l.n + ' ' + $l.duda"].join('\n'))
  assert.deepStrictEqual(salida, ['23 True', '23 True', '23 True', '23 True', '23 True', '17 True'])
})

test('e1.18 · aprende la lista sin clics: solo en duda, con el fusionado sano a la vista, «Informes» desplegado y cada 30 min', { skip: !PS }, () => {
  const salida = correr([
    "$script:informe = 'fusion'", 'Guarda-Lista 9 $false',
    `[void](Atiende-Recuperar ''); 'firme ' + (${LISTA})`,
    'Guarda-Lista 9 $true',
    `[void](Atiende-Recuperar 'otro-informe'); 'error ' + (${LISTA})`,
    `[void](Atiende-Recuperar '' $true); 'clasico ' + (${LISTA})`,
    `$script:bloqueada = $true; [void](Atiende-Recuperar ''); $script:bloqueada = $false; 'bloqueada ' + (${LISTA})`,
    `$script:desplegado = $false; [void](Atiende-Recuperar ''); $script:desplegado = $true; 'plegado ' + (${LISTA})`,
    `[void](Atiende-Recuperar ''); 'espacio ' + (${LISTA})`,
    `$script:listaMirada = (Get-Date).AddMinutes(-31); [void](Atiende-Recuperar ''); 'aprende ' + (${LISTA})`,
    "'bit=[' + ($script:bit -join ',') + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['firme lista=9', 'error lista=9 ?', 'clasico lista=9 ?', 'bloqueada lista=9 ?', 'plegado lista=9 ?', 'espacio lista=9 ?', 'aprende lista=3', 'bit=[]'])
})

test('e1.18 · la lista distinta cuenta como falla: a la segunda reinicia (con sus barreras) y no pulsa a ciegas tampoco después', { skip: !PS }, () => {
  const salida = correr([REINICIO, 'Guarda-Lista 23 $false', 'A', '$script:sinUso = 5; A; $script:sinUso = 900', 'A', "'clics=' + @($script:bit | Where-Object { $_ -like 'clic:*' }).Count"].join('\n'))
  assert.deepStrictEqual(salida, ['[] f=1 detenido:lista-distinta', '[] f=1 espera-uso', '[cierra:100,abre] f=1 detenido:reinicio-lista-distinta', 'clics=0'])
})

// V: un intento automático con el espacio de 30 min ya cumplido (sin borrar las cuentas).
const CUENTAS = [
  "$script:informe = 'otro'; $script:cargaFusion = $false; $script:hayBoton = $false; $script:recuperarAuto = 15",
  "function V { $script:bit.Clear(); $script:errDesde = (Get-Date).AddMinutes(-60); [void](Atiende-Recuperar 'otro-informe'); return ('' + [bool]($script:bit.Count) + ' dia=' + (Lee-VecesDe $archivoRecuperaciones (Get-Date)).Count + ' paradas=' + (Lee-VecesDe $archivoRecupParadas (Get-Date)).Count + ' ' + ($script:matrixTexto.Split(' ')[3] -replace '\\|.*$', '')) }",
].join('\n')
test('e1.18 · Baader paradas: no gasta el tope diario, tiene 3 intentos aparte y después espera; al producir vuelve a intentar', { skip: !PS }, () => {
  const salida = correr([
    CUENTAS, veces('$archivoRecupParadas', 2, 3), 'V', veces('$archivoRecupParadas', 1, 2, 3), 'V', 'V',
    '$script:baaderProduce = $true', 'V',
    '$script:baaderProduce = $false', 'V',
  ].join('\n'))
  assert.deepStrictEqual(salida, [
    'True dia=0 paradas=3 detenido:no-cargo-fusionado',
    'False dia=0 paradas=3 espera-baader',
    'False dia=0 paradas=3 espera-baader',
    // Las fallas con la planta parada cuentan: al producir, la siguiente ya reinicia Matrix.
    'True dia=1 paradas=3 detenido:reinicio-no-cargo-fusionado',
    'False dia=1 paradas=3 espera-baader',
  ])
})

test('e1.18 · Baader paradas: el espacio de 30 min vale entre las dos cuentas, el tope diario manda y sin poder anotar no intenta', { skip: !PS }, () => {
  const salida = correr([
    CUENTAS, veces('$archivoRecupParadas', 0.2), "$script:baaderProduce = $true; V",
    'Remove-Item $archivoRecupParadas', veces('$archivoRecuperaciones', 0.2), '$script:baaderProduce = $false; V',
    veces('$archivoRecuperaciones', 1, 2, 3, 4, 5, 6), 'V',
    'Remove-Item $archivoRecuperaciones', "$archivoRecupParadas = Join-Path $dir 'no-existe\\p.json'", 'V',
  ].join('\n'))
  assert.deepStrictEqual(salida.map((s) => s.trim()), ['False dia=0 paradas=1', 'False dia=1 paradas=0', 'False dia=6 paradas=0 tope-diario', 'False dia=0 paradas=0 espera-baader'])
})

test('e1.18 · Baader paradas: PC en uso no gasta ninguna cuenta, y el pedido manual no pasa por ellas', { skip: !PS }, () => {
  const salida = correr([
    CUENTAS, '$script:sinUso = 5', 'V', '$script:sinUso = 900', veces('$archivoRecupParadas', 1, 2, 3),
    `$script:recuperarPedido = '${PEDIDO}'`, 'V',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['False dia=0 paradas=0 espera-uso', 'True dia=0 paradas=3 detenido:no-cargo-fusionado'])
})

// Categoría simulada que ALTERNA con cada clic; $script:demora = segundos que tarda en mostrarse el cambio.
const ALTERNA = [
  "$script:abierto = $false; $script:sordos = 0; $script:demora = 0; $script:cambioEn = 0.0",
  "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); if ($el -eq 'cat') { if ($script:sordos -gt 0) { $script:sordos-- } else { $script:abierto = -not $script:abierto; $script:cambioEn = $script:tiempo + $script:demora } } elseif ($el -eq 'i3') { $script:informe = 'fusion' }; return '' }",
  "function Recup-Informes($v) { $script:desplegado = [bool]$(if ($script:tiempo -ge $script:cambioEn) { $script:abierto } else { -not $script:abierto }); return @{ cat = 'cat'; area = 'area'; items = @('i1', 'i2', 'i3') } }",
  "function Va { $r = Recuperar-Matrix '" + PEDIDO + "' $false; return ($r.resultado + ' ' + ($script:bit -join ',')) }",
].join('\n')
test('e1.18 · «Informes»: si el primer clic no llega, el segundo lo abre', { skip: !PS }, () => {
  assert.strictEqual(correr([ALTERNA, '$script:desplegado = $false; $script:sordos = 1', 'Va'].join('\n'))[0], 'recuperado clic:cat,clic:cat,clic:i3,periodo:Últimas 24 horas')
})

test('e1.18 · «Informes»: un menú lento (hasta 10 s) no recibe el segundo clic, que lo plegaría', { skip: !PS }, () => {
  for (const s of [0, 4, 6, 9]) {
    assert.strictEqual(correr([ALTERNA, `$script:desplegado = $false; $script:demora = ${s}`, 'Va'].join('\n'))[0], 'recuperado clic:cat,clic:i3,periodo:Últimas 24 horas', `demora ${s}`)
  }
})

test('e1.18 · «Informes»: con Matrix colgado no repite el clic; nunca más de dos', { skip: !PS }, () => {
  const colgado = correr([ALTERNA, "$script:sordos = 9", "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); $script:procs[0].Responde = $false; return '' }", 'Va'].join('\n'))
  assert.strictEqual(colgado[0], 'detenido:informes-no-despliega clic:cat')
  assert.strictEqual(correr([ALTERNA, '$script:sordos = 9', 'Va'].join('\n'))[0], 'detenido:informes-no-despliega clic:cat,clic:cat')
})

test('e1.18 · «Informes» no abre: deja en el log el menú y las ventanas de Matrix, con el prefijo que viaja en «Pedir log»', { skip: !PS }, () => {
  const salida = correr([ALTERNA, '$script:sordos = 9', '[void](Va)', "$script:logs | Where-Object { $_ -like '*no abrió*' -or $_ -like '*ventanas de Matrix*' }"].join('\n'))
  assert.strictEqual(salida.length, 2)
  assert.match(salida[0], /^recuperar: «Informes» no abrió: clics=2, ítems=3, categoría en .*, minimizada=False, cuadros=\[.*\]$/)
  assert.match(salida[1], /^recuperar: ventanas de Matrix: \d+ \[/)
})

test('e1.18 · «Informes» no abre en automático: reinicia Matrix (e1.21: a la primera) y completa; sin producir o en uso, no', { skip: !PS }, () => {
  const P = "$script:desplegado = $false; $script:catClicFunciona = $false; function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $true; $script:catClicFunciona = $true; $script:cargaFusion = $true; return $true }"
  assert.deepStrictEqual(correr([REINICIO, P, 'A'].join('\n')), ['[cierra:100,abre] f=0 recuperado-reinicio'])
  assert.deepStrictEqual(correr([REINICIO, P, '$script:baaderProduce = $false', 'A', 'A', '$script:baaderProduce = $true; $script:sinUso = 5', 'A'].join('\n')), ['[] f=1 detenido:informes-no-despliega', '[] f=2 detenido:informes-no-despliega', '[] f=2 espera-uso'])
})

// Selector de equipo simulado: cada muesca lo mueve; con la Grader hay 23 informes (el 23 es el fusionado), con otro 13.
const EQUIPO = [
  funcion('Indice-Opcion'), funcion('Mueve-Rueda'), '$RUEDA_ESPERA_SEG = 1', "$EQUIPO_GRADER = '\\[3943\\]\\s*$'",
  "$script:ops = [string[]]@('STATICGRADER1 [3943]', 'YAL [3942]', 'CARGACAMIONES [2090]'); $script:pos = 2; $script:mueve = $true; $script:comboErr = ''; $script:tras = $null",
  "function Combo-Equipo($v) { if ($script:comboErr) { return @{ error = $script:comboErr; el = $null; valor = ''; nombres = @() } }; return @{ error = ''; el = 'eq'; valor = $script:ops[$script:pos]; nombres = $script:ops } }",
  "function Valor-De($el) { return $(if ($el -eq 'eq' -and $script:pos -ge 0) { $script:ops[$script:pos] } else { '' }) }",
  "function Recup-Rueda($a, [int]$d) { $script:bit.Add('rueda:' + $a + ':' + $d); if ($a -eq 'eq' -and $script:mueve) { $script:pos = [math]::Max(0, [math]::Min(2, $script:pos - $d / 120)) }; return '' }",
  "function Info-Item($el) { return @{ habilitado = $true; rect = @{ x = 0.0; y = 10.0; w = 200.0; h = 35.0 } } }",
  "function Recup-Informes($v) { $n = $(if ($script:pos -eq 0) { 23 } else { 13 }); return @{ cat = 'cat'; area = 'area'; items = @(1..$n | ForEach-Object { 'i' + $_ }) } }",
  "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); if ($el -eq 'i23') { $script:informe = 'fusion' }; if ($script:tras) { & $script:tras }; return '' }",
  'Guarda-Lista 23 $false',
].join('\n')

test('e1.18 · equipo: Matrix en CARGACAMIONES → el botón lo lleva a la Grader con la rueda y recién entonces pulsa el fusionado', { skip: !PS }, () => {
  const salida = correr([EQUIPO, `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=recuperado paso=6 atendido=True bit=rueda:eq:120,rueda:eq:120,clic:i23,periodo:Últimas 24 horas')
})

test('e1.18 · equipo: ya en la Grader no lo toca; con el fusionado a la vista ni lo mira', { skip: !PS }, () => {
  const a = correr([EQUIPO, '$script:pos = 0', `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(a[0], 'res=recuperado paso=6 atendido=True bit=clic:i23,periodo:Últimas 24 horas')
  const b = correr([EQUIPO, "$script:informe = 'fusion'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(b[0], 'res=recuperado paso=6 atendido=True bit=periodo:Últimas 24 horas')
})

test('e1.18 · equipo: si no llega a la Grader (o deja de verse) se detiene en el paso 3 sin pulsar informes', { skip: !PS }, () => {
  const a = correr([EQUIPO, '$script:mueve = $false', "function Recup-Equipo-Lista($v) { return 'no-abrio' }", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r', '$script:matrixTexto'].join('\n'))
  assert.match(a[0], /^res=detenido:otro-equipo\|eq=CARGACAMIONES_\[2090\],r=no-cambia\+no-abrio paso=3 /)
  assert.ok(!a[0].includes('clic:'), a[0])
  assert.ok(FORMATO_MATRIX.test(a[1]) && a[1].length <= 200, a[1])
  const b = correr([EQUIPO, "function Recup-Rueda($a, [int]$d) { $script:pos = -1; $script:comboErr = 'sin-combo'; return '' }", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.ok(b[0].startsWith('res=detenido:otro-equipo|eq=,r=sin-combo paso=3 ') && !b[0].includes('clic:'), b[0])
})

test('e1.18 · equipo: sin selector a la vista sigue, pero la lista distinta igual la detiene', { skip: !PS }, () => {
  const salida = correr([EQUIPO, "$script:comboErr = 'sin-combo'", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.strictEqual(salida[0], 'res=detenido:lista-distinta|hay=13,hab=13,buena=23 paso=4 atendido=True bit=')
})

test('e1.18 · equipo: si cambia en medio de la escalera, no pulsa ningún informe más', { skip: !PS }, () => {
  const salida = correr([EQUIPO, '$script:pos = 0; $script:hayBoton = $false', "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); $script:pos = 1; return '' }", `$r = Recuperar-Matrix '${PEDIDO}' $false`, 'Resumen $r'].join('\n'))
  assert.deepStrictEqual(salida[0].match(/clic:\w+/g), ['clic:i23'])
})

test('e1.18 · equipo: no cambiarlo cuenta como falla para el reinicio', { skip: !PS }, () => {
  const salida = correr(["'' + (Es-Falla-Recup 'detenido:otro-equipo|eq=x') + (Es-Falla-Recup 'detenido:clic-no-enviado')"].join('\n'))
  assert.strictEqual(salida[0], 'TrueFalse')
})

test('e1.18 · rueda del periodo: si el equipo cambia o deja de leerse tras una muesca, se corta ahí', { skip: !PS }, () => {
  const salida = correr([
    EQUIPO, "$n = [string[]]@('A', 'B', 'C'); function Valor-De($el) { if ($el -eq 'eq') { return $script:eqv }; return 'A' }",
    "foreach ($despues in @('YAL [3942]', '', 'G [3943]')) { $script:eqv = 'G [3943]'; $script:sig = $despues; function Recup-Rueda($a, [int]$d) { $script:eqv = $script:sig; return '' }; $r = Mueve-Rueda 'per' $n 2 'eq'; '' + $r.resultado + ' ' + $r.muescas }",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['cambio-equipo 1', 'cambio-equipo 1', 'no-cambia 2'])
})
// ---- fin e1.18 ----

// ---- e1.19: el desplegable del selector de equipo ----
// La rueda no mueve; el clic al selector abre la lista (hwnd 77) y el clic en ella elige. Cada variable $lst* tuerce un paso.
const DESPLEGABLE = [EQUIPO,
  "$script:mueve = $false; $script:pos = 1; $script:lst = [int64]0; $script:lstAbre = 'clic'; $script:lstPunto = $true; $script:lstToma = $true; $script:lstCierra = $true; $script:lstVuelve = $false",
  "function Start-Sleep { }",
  "function Lista-Ventanas($v) { return , ([string[]]@('1 Qt5QWindowIcon')) }",
  "function Lista-Popup($v) { return $script:lst }",
  "function Recup-Clic($el) { $script:bit.Add('clic:' + $el); if ($el -eq 'eq' -and $script:lstAbre -eq 'clic') { $script:lst = [int64]77 }; if ($el -eq 'i23') { $script:informe = 'fusion' }; return '' }",
  "function Invoca-Combo($el) { $script:bit.Add('invoke'); if ($script:lstAbre -eq 'invoke') { $script:lst = [int64]77 }; return '' }",
  "function Lista-Punto($c, [int64]$hp) { if ($script:lstPunto) { return @{ x = 5; y = 6 } }; return $null }",
  "function Lista-Clic([int64]$hp, [int]$x, [int]$y) { $script:bit.Add('opcion:' + $hp); if ($script:lstToma) { $script:pos = 0; $script:lst = [int64]0 }; return $true }",
  "function Lista-Cerrar-Msg([int64]$hp) { $script:bit.Add('cierra:' + $hp); if ($script:lstCierra) { $script:lst = [int64]0 } }",
  "function Equipo-Tomo($v) { $b = [bool](Equipo-Ok); if ($b -and $script:lstVuelve) { $script:pos = 1 }; return $b }",
].join('\n')
const conLista = (antes, pedido = PEDIDO) => correr([DESPLEGABLE, antes, `$r = Recuperar-Matrix '${pedido}' $false`, 'Resumen $r', '$script:matrixTexto', '$script:logs -join [char]10'].join('\n'))

test('e1.19 · equipo: la rueda no lo mueve → abre la lista, clic en la Grader y recién entonces el informe', { skip: !PS }, () => {
  for (const [abre, pasos] of [['clic', 'clic:eq'], ['invoke', 'clic:eq,invoke']]) {
    const a = conLista(`$script:lstAbre = '${abre}'`)
    assert.strictEqual(a[0], `res=recuperado paso=6 atendido=True bit=rueda:eq:120,rueda:eq:120,rueda:eq:120,rueda:eq:120,${pasos},opcion:77,clic:i23,periodo:Últimas 24 horas`)
  }
})

test('e1.19 · equipo: cada falla de la lista lo dice, la deja cerrada y no pulsa informes', { skip: !PS }, () => {
  for (const [antes, motivo, cierra] of [
    ["$script:lstAbre = ''", 'no-abrio', false],
    ['$script:lstPunto = $false', 'opcion-no-visible', true],
    ['$script:lstToma = $false', 'no-tomo-clic', true],
    ['$script:lstVuelve = $true', 'no-persiste', false],
    ['$script:lstToma = $false; $script:lstCierra = $false', 'lista-abierta', true],
    ['$script:lst = [int64](-1)', 'sin-windows', false],
  ]) {
    const a = conLista(antes)
    assert.ok(a[0].startsWith(`res=detenido:otro-equipo|eq=YAL_[3942],r=no-cambia+${motivo} paso=3 `), motivo + ': ' + a[0])
    assert.ok(!/clic:i/.test(a[0]), a[0])
    assert.strictEqual(a[0].includes('cierra:77'), cierra, a[0])
    assert.ok(FORMATO_MATRIX.test(a[1]) && a[1].length <= 200, a[1])
    assert.ok(a.some((l) => l === 'recuperar: equipo por la lista: ' + motivo), a.join('\n'))
  }
})

test('e1.19 · equipo: una lista que ya estaba abierta se cierra antes; si no cede, ni un clic', { skip: !PS }, () => {
  const a = conLista('$script:lst = [int64]55')
  assert.ok(a[0].startsWith('res=recuperado') && a[0].includes('cierra:55,clic:eq,opcion:77'), a[0])
  const b = conLista('$script:lst = [int64]55; $script:lstCierra = $false')
  assert.ok(b[0].includes('r=no-cambia+lista-abierta') && !b[0].includes('clic:'), b[0])
})

test('e1.19 · equipo: si se pide detener el lector con la lista abierta, igual se cierra', { skip: !PS }, () => {
  const a = correr([DESPLEGABLE, "function Lista-Punto($c, [int64]$hp) { throw 'DETENER' }", `try { [void](Recuperar-Matrix '${PEDIDO}' $false) } catch { 'err=' + $_.Exception.Message }`, "'' + $script:lst + ' ' + ($script:bit -join ',')"].join('\n'))
  assert.strictEqual(a[0], 'err=DETENER')
  assert.match(a[1], /^0 .*cierra:77$/)
})

test('e1.19 · equipo: «Recuperar solo» también lo lleva a la Grader por la lista; si falla, la deja cerrada', { skip: !PS }, () => {
  const a = conLista('$script:baaderProduce = $true', '')
  assert.ok(a[0].startsWith('res=recuperado paso=6') && a[0].includes('clic:eq,opcion:77,clic:i23'), a[0])
  const b = conLista('$script:baaderProduce = $true; $script:lstToma = $false', '')
  assert.ok(b[0].includes('r=no-cambia+no-tomo-clic paso=3') && b[0].includes('cierra:77') && !b[0].includes('clic:i'), b[0])
})

test('e1.19 · equipo: «Recuperar solo» con el tope diario gastado o el PC en uso no despliega nada; el botón no pasa por el tope', { skip: !PS }, () => {
  const gasta = "$l = New-Object System.Collections.Generic.List[datetime]; for ($i = 1; $i -le 6; $i++) { $l.Add((Get-Date).AddHours(-$i)) }; Anota-VecesDe $archivoRecuperaciones $l (Get-Date).AddMinutes(-40)"
  const a = conLista(gasta, '')
  assert.ok(a[0].startsWith('res=tope-diario paso=0') && a[0].endsWith('bit='), a[0])
  const b = conLista('$script:sinUso = 5', '')
  assert.ok(b[0].startsWith('res=espera-uso paso=0') && b[0].endsWith('bit='), b[0])
  const c = conLista(gasta)
  assert.ok(c[0].startsWith('res=recuperado paso=6') && c[0].includes('opcion:77'), c[0])
})

test('e1.19 · la lista es solo la ventana emergente de Qt de Matrix, y solo a ella se le pide cerrar', { skip: !PS }, () => {
  const a = correr([
    "foreach ($w in @('12 Qt5QWindowIcon', '13 Qt5152QWindowToolTipDropShadowSaveBits', '14 SysShadow', '15 Qt5152QWindowPopupDropShadowSaveBits', '16 Qt5QWindowPopupSaveBits')) { function Lista-Ventanas($v) { return , ([string[]]@('9 Qt5QWindowIcon', $w)) }; '' + (Lista-Popup 'v') }",
    "function Lista-Ventanas($v) { return $null }; '' + (Lista-Popup 'v')",
  ].join('\n'))
  assert.deepStrictEqual(a, ['0', '0', '0', '15', '16', '-1'])
  assert.strictEqual(LECTOR.split('Lista-Cerrar-Msg $hp').length, 2)
  assert.strictEqual(LECTOR.split('Recup-Equipo-Lista $v').length, 2)
})
// ---- fin e1.19 ----

// ---- e1.20: «Informes» no abre con el botón y la casilla de cerrar ----
const CASILLA = [
  "$script:desplegado = $false; $script:catClicFunciona = $false; $script:recuperarCerrar = $true; $script:recuperarPedido = '" + PEDIDO + "'; $script:sinUso = 5; $script:arregla = $true",
  "function Existe-Archivo([string]$ruta) { return $true }",
  "function Lanza-Minimizado([string]$ruta) { $script:bit.Add('abre'); Add-Proc 300 $ruta $true; $script:catClicFunciona = $script:arregla; return $true }",
  "function B { [void](Atiende-Recuperar 'otro-informe'); return ('[' + (@($script:bit | Where-Object { $_ -match '^(cierra|abre)' }) -join ',') + '] ' + $script:matrixTexto.Split(' ')[3]) }",
].join('\n')

test('e1.20 · «Informes» no abre: con la casilla cierra y abre una vez (Baader detenidas y PC en uso) y completa; sin ella, no', { skip: !PS }, () => {
  assert.deepStrictEqual(correr([CASILLA, 'B', 'B'].join('\n')), ['[cierra:100,abre] recuperado-reinicio', '[cierra:100,abre] recuperado-reinicio'])
  assert.deepStrictEqual(correr([CASILLA, '$script:recuperarCerrar = $false', 'B'].join('\n')), ['[] detenido:informes-no-despliega'])
})

test('e1.20 · si tras reiniciar sigue sin abrir, se detiene y no repite el mismo pedido', { skip: !PS }, () => {
  const r = '[cierra:100,abre] detenido:reinicio-informes-no-despliega'
  assert.deepStrictEqual(correr([CASILLA, '$script:arregla = $false', 'B', 'B'].join('\n')), [r, r])
})

test('e1.20 · respeta el tope de cierres y la sesión bloqueada; otra falla no reinicia; si revienta a medias no se repite', { skip: !PS }, () => {
  const gasta = "$l = New-Object System.Collections.Generic.List[datetime]; $l.Add((Get-Date).AddHours(-2)); $l.Add((Get-Date).AddHours(-1)); Anota-VecesDe $archivoCierres $l (Get-Date).AddMinutes(-30)"
  assert.deepStrictEqual(correr([CASILLA, gasta, 'B'].join('\n')), ['[] tope-cierres'])
  assert.deepStrictEqual(correr([CASILLA, 'function Sesion-Bloqueada { return $true }', 'B'].join('\n')), ['[] detenido:informes-no-despliega'])
  assert.ok(correr([CASILLA, "function Recup-Asegura-Informes($v) { return 'detenido:sin-categoria-informes' }", 'B'].join('\n'))[0].startsWith('[] '))
  const x = correr([CASILLA, "function Cierra-Matrix([string]$p) { throw 'x' }", 'B', "'' + ((Lee-EstadoRecuperar).ultimo -eq $script:recuperarPedido)"].join('\n'))
  assert.strictEqual(x[x.length - 1], 'True')
})
// ---- fin e1.20 ----

// ---- e1.21: «Recuperar solo» no se rinde ----
test('e1.21 · tope gastado: con las Baader produciendo, 1 intento cada 3 h; paradas o sin poder anotar, ninguno', { skip: !PS }, () => {
  const salida = correr([
    CUENTAS, '$script:baaderProduce = $true',
    veces('$archivoRecuperaciones', 2.9, 4, 5, 6, 7, 8), 'V',
    veces('$archivoRecuperaciones', 3.1, 4, 5, 6, 7, 8), '$script:baaderProduce = $false; V', '$script:baaderProduce = $true; V', 'V',
    veces('$archivoRecuperaciones', 3.1, 4, 5, 6, 7, 8), 'function Anota-VecesDe([string]$a, $v, [datetime]$n) { $v.Add($n) }', 'V',
  ].join('\n'))
  assert.deepStrictEqual(salida, ['False dia=6 paradas=0 tope-diario', 'False dia=6 paradas=0 tope-diario', 'True dia=7 paradas=0 detenido:no-cargo-fusionado', 'False dia=7 paradas=0 tope-diario', 'False dia=6 paradas=0 tope-diario'])
})

test('e1.21 · una versión nueva borra la cuenta UNA vez; si no puede dejar la marca, no la borra', { skip: !PS }, () => {
  const n = "(Lee-VecesDe $archivoRecuperaciones (Get-Date)).Count"
  const salida = correr([
    veces('$archivoRecuperaciones', 1, 2), veces('$archivoCierres', 1), `'' + (Estrena-Cuenta) + ${n} + (Lee-VecesDe $archivoCierres (Get-Date)).Count`,
    veces('$archivoRecuperaciones', 1, 2), `'' + (Estrena-Cuenta) + ${n}`,
    "$VERSION = 'e9.9'; $archivoRecupVersion = Join-Path $dir 'no-existe\\v.txt'", `'' + (Estrena-Cuenta) + ${n}`,
  ].join('\n'))
  assert.deepStrictEqual(salida, ['True01', 'False2', 'False2'])
})

test('e1.21 · «Informes» no abre en automático: reinicia a la primera, con sus barreras', { skip: !PS }, () => {
  const auto = [CASILLA, "$script:recuperarPedido = ''; $script:recuperarCerrar = $false; $script:recuperarAuto = 15; $script:baaderProduce = $true; $script:sinUso = 900; $script:errDesde = (Get-Date).AddMinutes(-60)"].join('\n')
  assert.deepStrictEqual(correr([auto, 'B'].join('\n')), ['[cierra:100,abre] recuperado-reinicio'])
  assert.deepStrictEqual(correr([auto, '$script:baaderProduce = $false', 'B'].join('\n')), ['[] detenido:informes-no-despliega'])
  assert.deepStrictEqual(correr([auto, '$script:sinUso = 5', 'B'].join('\n')), ['[] espera-uso'])
  assert.deepStrictEqual(correr([auto, veces('$archivoCierres', 1, 2, 3), 'B'].join('\n')), ['[] tope-cierres'])
})

test('e1.21 · qué fallas reinician a la primera', { skip: !PS }, () => {
  const r = ['detenido:informes-no-despliega', 'detenido:otro-equipo|eq=YAL_[3942],r=no-cambia', 'detenido:lista-distinta', 'detenido:no-responde', 'espera-uso', 'recuperado']
  assert.deepStrictEqual(correr(r.map((x) => `'' + (Es-Falla-Clics '${x}')`).join('\n')), ['True', 'True', 'False', 'False', 'False', 'False'])
})

test('e1.21 · el último resultado sobrevive al reinicio del lector por 1 h', { skip: !PS }, () => {
  const salida = correr([
    `$script:recupPedido = '${PEDIDO}'; [void](Fin-Recup 6 'recuperado'); $t = $script:matrixTexto`,
    "$script:matrixTexto = ''; $script:recupHasta = $null; Repone-TextoRecup (Get-Date).AddMinutes(5); '' + ($script:matrixTexto -eq $t) + [bool]$script:recupHasta",
    "$script:matrixTexto = ''; Repone-TextoRecup (Get-Date).AddMinutes(61); '[' + $script:matrixTexto + ']'",
    "[IO.File]::WriteAllText($archivoRecupTexto, 'basura', $UTF8); Repone-TextoRecup (Get-Date); '[' + $script:matrixTexto + ']'",
  ].join('\n'))
  assert.deepStrictEqual(salida, ['TrueTrue', '[]', '[]'])
  const i = LECTOR.indexOf('\nRepone-TextoRecup (Get-Date)\n')
  assert.ok(i > LECTOR.indexOf("\n$script:matrixTexto = ''\n") && i < LECTOR.indexOf('\n$estIni = '))
})
// ---- fin e1.21 ----
