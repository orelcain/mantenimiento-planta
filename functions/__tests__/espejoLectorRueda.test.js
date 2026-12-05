/**
 * Lector e1.13 · «Periodo por rueda»: cuando Select no cambia el combo de periodo (Qt lo ignora), el lector manda muescas
 * de rueda por mensaje al combo, lee el valor tras cada una y decide la dirección por índice. Prueba en PowerShell el
 * bloque e1.9 real (Paso-Periodo, Indice-Opcion, Mueve-Rueda, Periodo-Rueda) con un combo SIMULADO que se mueve con la
 * rueda (o no), y la ventana minimizada simulada. La prueba contra una ventana Qt real está en la carpeta de notas de la
 * sesión (sonda del lector real). Plomería verificada; calidad sin verificar en planta (que el combo de Marelec acepte la
 * rueda). Sin PowerShell, los casos de PS se saltan.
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

function bloquePeriodo() {
  const i = LECTOR.indexOf('# ---- e1.9: periodo relativo del informe')
  const f = LECTOR.indexOf('# Sesión de Windows bloqueada')
  assert.ok(i > 0 && f > i, 'no está el bloque del periodo')
  return LECTOR.slice(i, f)
}
function funcion(nombre) {
  const i = LECTOR.indexOf(`\nfunction ${nombre}(`)
  assert.ok(i >= 0, `no está la función ${nombre}`)
  const f = LECTOR.indexOf('\n}\n', i)
  return LECTOR.slice(i + 1, f + 2)
}

function powershell() {
  for (const exe of process.platform === 'win32' ? ['powershell.exe'] : []) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' })
    if (r.status === 0) return exe
  }
  return null
}
const PS = powershell()

// Combo falso con 8 opciones (como el de laboratorio): Select no cambia nada; cada muesca mueve el índice según
// $script:modo: 'normal' (una opción por muesca, -120 = siguiente), 'quieto' (no se mueve), 'salto' (la primera muesca
// salta 3), 'rebota' (alterna entre 1 y 2) o 'traba' (no pasa del índice $script:traba hacia abajo).
const OPCIONES = ['Usuario definido', 'Hoy', 'Ayer', 'Esta semana', 'Semana pasada', 'Este mes', 'Mes pasado', 'Últimas 24 horas']
const PRELUDIO = `
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$dir = Join-Path ([IO.Path]::GetTempPath()) ('rueda-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$archivoPeriodo = Join-Path $dir 'PERIODO'
$archivoPeriodoHecho = Join-Path $dir 'periodo-hecho.txt'
$script:logs = New-Object System.Collections.Generic.List[string]
function Log([string]$m) { $script:logs.Add($m) }
$script:ev = New-Object System.Collections.Generic.List[string]
function Espera([double]$s) { $script:ev.Add('e' + $s) }
$script:opciones = [string[]]@(${OPCIONES.map((o) => `'${o}'`).join(', ')})
$script:idx = 0
$script:modo = 'normal'
$script:traba = 99
$script:primera = $true
$script:minimizada = $false
$script:ruedaFalla = ''
$script:deltas = New-Object System.Collections.Generic.List[string]
function Valor-De($el) { if ($script:idx -lt 0) { return 'Rango raro' }; return $script:opciones[$script:idx] }
function Item-Falso([string]$nombre) {
  $pat = New-Object psobject
  $pat | Add-Member -MemberType ScriptMethod -Name Select -Value { $script:ev.Add('select') }
  $it = New-Object psobject
  $it | Add-Member -MemberType NoteProperty -Name pat -Value $pat
  $it | Add-Member -MemberType ScriptMethod -Name GetCurrentPattern -Value { param($p) return $this.pat }
  return $it
}
function Ventana-Raiz($el) { return 'ventana' }
function Recup-Minimizada($v) { return [bool]$script:minimizada }
function Recup-Muestra($v) { $script:ev.Add('muestra'); return $true }
function Recup-Oculta($v) { $script:ev.Add('oculta'); return $true }
function Recup-Rueda($area, [int]$delta) {
  if ($script:ruedaFalla -eq 'throw') { throw 'UIA se cayó' }
  if ($script:ruedaFalla) { return $script:ruedaFalla }
  $script:deltas.Add([string]$delta)
  $script:ev.Add('rueda')
  $paso = $(if ($delta -lt 0) { 1 } else { -1 })
  switch ($script:modo) {
    'quieto' { $paso = 0 }
    'salto' { if ($script:primera) { $paso = 3 * $paso; $script:primera = $false } }
    'rebota' { $script:idx = $(if ($script:idx -eq 1) { 2 } else { 1 }); return '' }
    'traba' { if ($paso -gt 0 -and $script:idx -ge $script:traba) { $paso = 0 } }
  }
  $script:idx = [math]::Max(0, [math]::Min($script:opciones.Count - 1, $script:idx + $paso))
  return ''
}
`
const COMBO_FALSO = `
function Combo-Periodo($ventana) {
  return @{ error = ''; el = 'combo'; valor = (Valor-De 'combo'); items = @($script:opciones | ForEach-Object { Item-Falso $_ }); nombres = $script:opciones }
}
function Muestra-Rueda($r) { return ($r.resultado + ' valor=' + $r.valor + ' deltas=' + ($script:deltas -join ',') + ' ev=' + ($script:ev -join ',')) }
`

function correr(guion, extra = '') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-rueda-'))
  const archivo = path.join(dir, 'casos.ps1')
  fs.writeFileSync(archivo, BOM + (PRELUDIO + bloquePeriodo() + extra + COMBO_FALSO + guion).split(LF).join(CR + LF), 'utf8')
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr + r.stdout)
  return r.stdout.replace(/\r/g, '').trim().split('\n')
}
const PR = (destino) => `$r = Periodo-Rueda 'el' (Combo-Periodo $null) ${destino}; Muestra-Rueda $r`

test('guardarraíl e1.13: la rueda es solo un mensaje (WM_MOUSEWHEEL) y nunca despliega el combo', () => {
  const b = bloquePeriodo()
  for (const prohibido of ['SendKeys', 'SetCursorPos', 'mouse_event', 'keybd_event', 'SendInput', 'ExpandCollapsePattern', '.Expand(']) {
    assert.ok(!b.includes(prohibido), `el bloque del periodo no debe traer ${prohibido}`)
  }
  assert.ok(funcion('Mueve-Rueda').includes('Recup-Rueda $combo $delta'))
  assert.ok(/\$RUEDA_ESPERA_SEG = 1\n/.test(LECTOR))
})

test('llega hacia abajo: desde «Usuario definido», una opción por muesca (-120) y verifica el valor en cada una', { skip: !PS }, () => {
  const s = correr(PR(7))
  assert.strictEqual(s[0], 'elegida-rueda valor=Últimas 24 horas deltas=-120,-120,-120,-120,-120,-120,-120 ev=rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1')
})

test('llega hacia arriba: desde la última opción a «Hoy» con +120', { skip: !PS }, () => {
  const s = correr(['$script:idx = 7', PR(1)].join('\n'))
  assert.strictEqual(s[0], 'elegida-rueda valor=Hoy deltas=120,120,120,120,120,120 ev=rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1')
})

test('si una muesca se pasa, corrige en sentido contrario y llega dentro del tope', { skip: !PS }, () => {
  // 0 → (salta 3) 3; objetivo 2: vuelve con +120.
  const s = correr(["$script:modo = 'salto'", PR(2)].join('\n'))
  assert.strictEqual(s[0], 'elegida-rueda valor=Ayer deltas=-120,120 ev=rueda,e1,rueda,e1')
})

test('si el valor no cambia en 2 muescas seguidas para («rueda-no-cambia») y no intenta volver (nada se movió)', { skip: !PS }, () => {
  const s = correr(["$script:modo = 'quieto'", PR(7)].join('\n'))
  assert.strictEqual(s[0], 'rueda-no-cambia valor=Usuario definido deltas=-120,-120 ev=rueda,e1,rueda,e1')
})

test('tope de muescas = nº de opciones; sin llegar vuelve al valor de antes (y también con tope)', { skip: !PS }, () => {
  const s = correr(["$script:modo = 'rebota'", PR(7), "'muescas=' + $script:deltas.Count"].join('\n'))
  assert.ok(s[0].startsWith('rueda-tope valor='), s[0])
  // 8 de ida + como mucho 8 de vuelta.
  assert.ok(Number(s[1].split('=')[1]) <= 16 && Number(s[1].split('=')[1]) >= 8, s[1])
  assert.ok(s[0].includes('deltas=-120,-120,-120,-120,-120,-120,-120,-120,'), s[0])
})

test('se traba a mitad («Ayer»): vuelve con la rueda a «Usuario definido» y no deja una opción intermedia', { skip: !PS }, () => {
  const s = correr(["$script:modo = 'traba'; $script:traba = 2", PR(7)].join('\n'))
  assert.strictEqual(s[0], 'rueda-no-cambia valor=Usuario definido deltas=-120,-120,-120,-120,120,120 ev=rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1,rueda,e1')
})

test('valor actual fuera de la lista: no gira («rueda-sin-indice»); mensaje no enviado: para («rueda-sin-envio»)', { skip: !PS }, () => {
  const s = correr([
    '$script:idx = -1', PR(7),
    "$script:idx = 0; $script:deltas.Clear(); $script:ev.Clear(); $script:ruedaFalla = 'sin-area'", PR(7),
  ].join('\n'))
  assert.strictEqual(s[0], 'rueda-sin-indice valor=Rango raro deltas= ev=')
  assert.strictEqual(s[1], 'rueda-sin-envio valor=Usuario definido deltas= ev=')
})

test('ventana minimizada: SW_SHOWNOACTIVATE antes y SW_SHOWMINNOACTIVE después, también si la rueda revienta', { skip: !PS }, () => {
  const s = correr([
    '$script:minimizada = $true', PR(2),
    "$script:ev.Clear(); $script:deltas.Clear(); $script:idx = 0; $script:ruedaFalla = 'throw'", PR(2),
    '$script:ev.Clear(); $script:minimizada = $false; $script:ruedaFalla = \'\'', PR(1),
  ].join('\n'))
  assert.strictEqual(s[0], 'elegida-rueda valor=Ayer deltas=-120,-120 ev=muestra,e1,rueda,e1,rueda,e1,oculta')
  assert.strictEqual(s[1], 'rueda-error valor=Usuario definido deltas= ev=muestra,e1,oculta')
  assert.ok(!s[2].includes('muestra') && !s[2].includes('oculta'), s[2])
})

test('Paso-Periodo (archivo PERIODO): Select no cambia → rueda → «elegida-rueda», re-ancla y no repite con el mismo archivo', { skip: !PS }, () => {
  const s = correr([
    "[IO.File]::WriteAllText($archivoPeriodo, '')",
    "$c = Paso-Periodo 'el' $false $false; 'cambio=' + $c + ' rel=' + $script:periodoRelativo + ' | ' + $script:periodoTexto",
    "$c = Paso-Periodo 'el' $false $false; 'cambio=' + $c + ' | ' + $script:periodoTexto",
    "'selects=' + @($script:ev | Where-Object { $_ -eq 'select' }).Count",
  ].join('\n'))
  assert.strictEqual(s[0], `cambio=True rel=True | elegida-rueda:Últimas 24 horas valor=Últimas 24 horas ops=${OPCIONES.join(';')}`)
  assert.strictEqual(s[1], `cambio=False | elegida-rueda:Últimas 24 horas valor=Últimas 24 horas ops=${OPCIONES.join(';')}`)
  assert.strictEqual(s[2], 'selects=1')
})

test('Elige-Periodo-Forzado (recuperar y ciclo normal): Select primero, la rueda solo si no cambia; ya-en no gira', { skip: !PS }, () => {
  const extra = funcion('Elige-Periodo-Forzado') + '\n'
  const s = correr([
    "Elige-Periodo-Forzado 'el' 'Últimas 24 horas'",
    "$script:periodoTexto",
    "Elige-Periodo-Forzado 'el' 'Últimas 24 horas'",
    "'deltas=' + $script:deltas.Count + ' selects=' + @($script:ev | Where-Object { $_ -eq 'select' }).Count",
  ].join('\n'), extra)
  assert.strictEqual(s[0], 'elegida-rueda')
  assert.ok(s[1].startsWith('elegida-rueda:Últimas 24 horas valor=Últimas 24 horas ops='), s[1])
  assert.strictEqual(s[2], 'ya-en')
  assert.strictEqual(s[3], 'deltas=7 selects=1')
})

test('la clave «periodo» con «elegida-rueda» y muchas opciones nunca pasa 200 caracteres', { skip: !PS }, () => {
  const s = correr([
    "$script:opciones = [string[]]@(@('Usuario definido') + @(1..40 | ForEach-Object { 'Opción larga de periodo ' + $_ }) + @('Últimas 24 horas'))",
    "[void](Elige-Periodo-Forzado 'el' 'Últimas 24 horas')",
    '$script:periodoTexto.Length',
    "$script:periodoTexto.StartsWith('elegida-rueda:Últimas 24 horas valor=Últimas 24 horas ops=')",
  ].join('\n'), funcion('Elige-Periodo-Forzado') + '\n')
  assert.ok(Number(s[0]) <= 200, s[0])
  assert.strictEqual(s[1], 'True')
})

test('Codex · valor ilegible (UIA devuelve vacío) a mitad: no sigue girando a ciegas', { skip: !PS }, () => {
  const s = correr([
    "function Valor-De($el) { if ($script:deltas.Count -ge 2) { return '' }; return $script:opciones[$script:idx] }",
    PR(7),
  ].join('\n'))
  assert.ok(s[0].startsWith('rueda-sin-indice ') && s[0].includes('deltas=-120,-120 '), s[0])
})

test('Codex · si la rueda revienta a mitad, intenta volver al valor de antes', { skip: !PS }, () => {
  const s = correr([
    "function Recup-Rueda($area, [int]$delta) { $script:deltas.Add([string]$delta); if ($script:deltas.Count -eq 3) { throw 'UIA se cayó' }; $script:idx = [math]::Max(0, $script:idx + $(if ($delta -lt 0) { 1 } else { -1 })); return '' }",
    PR(7),
  ].join('\n'))
  assert.ok(s[0].startsWith('rueda-error valor=Usuario definido deltas=-120,-120,-120,120,120 '), s[0])
})
