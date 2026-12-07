/**
 * Lector e1.11 · informe fusionado «Puerta 0 + Pieza pieza grader + extras»: prueba en PowerShell, con la UI Automation
 * simulada (Celda lee una tabla en memoria), que de una sola tabla salen las MISMAS filas que hoy guardan «Pieza pieza
 * Grader» (envío `pieza`) y «Puerta 0» (envío `p0`), byte a byte: el servidor une con arrayUnion y un carácter distinto
 * duplicaría piezas. También que con los dos informes clásicos el lector hace exactamente lo de e1.10 (salida congelada
 * con el código de origin/main). Sin PowerShell, los casos de PS se saltan.
 * Para volver a congelar la salida clásica: CONGELAR_LECTOR=<lector-espejo.ps1 de e1.10> node <este archivo>.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const espejo = require('../espejoGrader')

const BOM = String.fromCharCode(0xfeff)
const CR = String.fromCharCode(13)
const LF = String.fromCharCode(10)
const TAB = String.fromCharCode(9)
const leer = (ruta) => fs.readFileSync(ruta, 'utf8').replace(BOM, '').split(CR + LF).join(LF)
const LECTOR = leer(path.join(__dirname, '..', 'espejo', 'lector-espejo.ps1'))

function extractor(texto) {
  return (nombre) => {
    let i = texto.indexOf(`\nfunction ${nombre}(`)
    if (i < 0) i = texto.indexOf(`\nfunction ${nombre} {`)
    assert.ok(i >= 0, `no está la función ${nombre}`)
    const f = texto.indexOf('\n}\n', i)
    return texto.slice(i + 1, f + 2)
  }
}
const funcion = extractor(LECTOR)

function bloque(desde, hasta) {
  const i = LECTOR.indexOf(desde)
  const f = LECTOR.indexOf(hasta, i)
  assert.ok(i >= 0 && f > i, `no está el bloque ${desde}`)
  return LECTOR.slice(i, f)
}

function powershell() {
  for (const exe of process.platform === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh']) {
    const r = spawnSync(exe, ['-NoProfile', '-NonInteractive', '-Command', '$PSVersionTable.PSVersion.Major'], { encoding: 'utf8' })
    if (r.status === 0) return exe
  }
  return null
}
const PS = powershell()

const VERSION = /\n\$VERSION = '([^']+)'\n/.exec(LECTOR)[1]

function correr(guion) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-fusion-'))
  const archivo = path.join(dir, 'casos.ps1')
  const codigo = ['$ErrorActionPreference = \'Stop\'', '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)', guion.split('@@DIR@@').join(dir)].join('\n')
  fs.writeFileSync(archivo, BOM + codigo.split(LF).join(CR + LF), 'utf8')
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr + r.stdout)
  return r.stdout.replace(/\r/g, '').replace(/\n$/, '').split('\n')
}

// ---- Datos ----
// Encabezado del fusionado al 05-12 (34 columnas; los «?» son letras con tilde que Matrix dibuja mal).
const ENC = 'Especie|Lote|Fecha|Hora|Turno|Gate|Cantidad de piezas|Calidad|Peso de las piezas|Error|Peso|Cantidad|Conservacion|Calibre|Producto|Cantidad de lotes|Identificaci?n de registro|CentroCultivo|CodigoPro|DescCodPro|Empresa|EstatusBAP|Zero|Batch count|Batch weight|Batch weight (L?mite inferior)|Batch weight (Limite superior)|Talla|Count|Outgoing lot nr|Seqnr|Type|Dispositivo|N?mero de serie'.split('|')
const ENC_PIEZA = ['Fecha', 'Hora', 'Peso de las piezas', 'Cantidad de piezas', 'Lote', 'Gate', 'Calidad', 'Conservacion', 'Calibre', 'Producto', 'Turno']
const ENC_P0 = ['Especie', 'Lote', 'Fecha', 'Hora', 'Turno', 'Gate', 'Cantidad de piezas', 'Calidad', 'Peso de las piezas', 'Error', 'peso en Gr']
// Filas reales guardadas hoy (brief del 05-12): lo que el fusionado debe reproducir byte a byte.
const REAL_PIEZA = ['2026-12-03', '00:00:01', '3,76 kg', '1', '720.260.792', '9', 'Premium', 'CONGELADO', '8 - 10 LB', 'HG', 'A', '#0'].join(TAB)
const REAL_P0 = ['COHO', '720.260.758', '2026-11-24', '07:31:37', 'B', '0', '1', 'Premium', '5,54 kg', 'Fuera de límites', '5.540', '#0'].join(TAB)

const ps = (s) => `'${String(s).split("'").join("''")}'`
const psArr = (a) => '@(' + a.map(ps).join(',') + ')'
// Una fila del fusionado con el encabezado $enc (las columnas que no se dan van vacías, como los extras).
const fila = (enc, o) => enc.map((n) => (o[n] ?? (n === 'Seqnr' ? '77' : '')))
// Siempre 2 filas o más: con una sola, @() la aplanaría.
const tablaPs = (filas) => '$script:T = @(' + filas.map(psArr).join(',') + ')\n$gp = [pscustomobject]@{ Current = [pscustomobject]@{ RowCount = ' + filas.length + ' } }\n'

const BASE = [
  "$FORMATO_FECHA = '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$'",
  '$LOTE_MAX = 2000',
  '$script:topeTramoSeg = 90',
  '$script:horasAtras = 0',
  'function Revisa-Detener { }',
  '$script:horasAgotadas = @{}',
  'function Log([string]$m) { $script:logs.Add($m) }',
  '$script:logs = New-Object System.Collections.Generic.List[string]',
  'function Celda($gp, [int]$r, [int]$c) { return $script:T[$r][$c] }',
  bloque('$INFORMES = @{', '$FORMATO_FECHA'),
].join('\n') + '\n'

const FUNCIONES = ['Col', 'Fila-Celdas', 'Calza-Encabezado', 'Mapa-Fusion', 'Gramos-Fusion', 'Nuevo-Diccionario', 'Desde-Corte', 'Re-Ancla',
  'Lee-Tabla', 'Conteos-Hasta', 'Celdas-P0Fusion', 'Cuenta-P0', 'Fila-P0Fusion', 'Semilla-P0', 'Lee-Hueco', 'Plan-Huecos', 'Filas-P0']
const pila = (extra = []) => BASE + [...FUNCIONES, ...extra].map(funcion).join('\n')
// Activa el fusionado como lo hace Foto con su encabezado.
const activar = (enc) => `$mf = Mapa-Fusion ${psArr(enc)}\n$script:mapa = $mf.pieza\n$script:fusion = $mf\n`

// Lee la tabla entera por tramos de $k filas-pieza con el ancla que avanza como en el bucle (Lee-Tabla + Conteos-Hasta).
// Imprime las filas de pieza («pz|») y las de Puerta 0 («p0|») de todos los tramos.
const POR_TRAMOS = `
function Por-Tramos([int]$k, [int]$n) {
  $LOTE_MAX = $k
  $est = @{ ancla = $null; piezas = 0; primera = ''; ultima = ''; sec = ''; conteos = @() }
  $out = New-Object System.Collections.Generic.List[string]
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  for ($v = 0; $v -lt 200; $v++) {
    $lec = Lee-Tabla $gp $n $est $reloj $true
    $it = $lec.items.ToArray()
    foreach ($x in $it) { $out.Add('pz|' + (($x.cel -join "\`t") + "\`t#" + [string]$x.ord)); if ($x.p0) { $out.Add('p0|' + $x.p0) } }
    if ($it.Count -gt 0) {
      $u = $it.Count - 1
      $est.ancla = @{ idx = [int]$it[$u].idx; texto = [string]$it[$u].texto }
      $est.conteos = Conteos-Hasta $lec $u
      $est.sec = [string]$it[$u].sec
    }
    if (-not $lec.parcial) { break }
  }
  return , $out.ToArray()
}
`

test('e1.11: versión, encabezado del script y espera de 30 s solo con el fusionado', () => {
  assert.strictEqual(VERSION, 'e1.14.1')
  assert.ok(LECTOR.includes('# e1.11 — informe fusionado «Puerta 0 + Pieza pieza grader + extras»'))
  assert.ok(LECTOR.includes('$ESPERA_FUSION = 30\n'))
  assert.ok(LECTOR.includes('Espera $(if ($foto.fusion) { [math]::Max($esperaRecarga, $ESPERA_FUSION) } else { $esperaRecarga })'))
  // Las 14 columnas del brief, sin las letras con tilde que Matrix dibuja mal.
  assert.ok(LECTOR.includes("$COLUMNAS_FUSION = @('Especie', 'Lote', 'Fecha', 'Hora', 'Turno', 'Gate', 'Cantidad de piezas', 'Calidad', 'Peso de las piezas', 'Error', 'Peso', 'Conservacion', 'Calibre', 'Producto')"))
})

test('ninguna lectura de fecha u hora queda en las columnas 0 y 1 fijas: todas pasan por el mapa (Col)', () => {
  assert.doesNotMatch(LECTOR, /\(Celda \$gp (?:\$\w+|\(\$\w+ - 1\)) [01]\)/)
  // 6 de e1.10 (Verifica-Ajuste, Re-Ancla ×2, Desde-Corte, Plan-Huecos ×2) + la semilla de Puerta 0.
  assert.strictEqual(LECTOR.split('(Col 0)').length - 1, 7)
  assert.strictEqual(LECTOR.split('(Col 1)').length - 1, 7)
})

test('gramos desde «Peso»: punto de miles, sin punto bajo 1000, vacío si no calza (solo texto)', { skip: !PS }, () => {
  const casos = ['5,54 kg', '0,31 kg', '3,04 kg', '12,34 kg', '1234,56 kg', '0,00 kg', '0,05 kg', 'abc', '5.54 kg', '5,5 kg', '', ' 5,54 kg', '5,54kg']
  const salida = correr(pila() + casos.map((c) => `$g = Gramos-Fusion ${ps(c)}; if ($null -eq $g) { 'null' } else { '[' + $g + ']' }`).join('\n'))
  assert.deepStrictEqual(salida, ['[5.540]', '[310]', '[3.040]', '[12.340]', '[1.234.560]', '[0]', '[50]', 'null', 'null', 'null', 'null', 'null', 'null'])
})

test('reconocimiento por nombre de columna: reordenado y con extras sí; falta una, repetida o los clásicos no', { skip: !PS }, () => {
  const reves = [...ENC].reverse()
  const conExtra = [...ENC, 'Columna nueva', 'Otra']
  const sinError = ENC.filter((n) => n !== 'Error')
  const repetida = [...ENC, 'Peso']
  const minuscula = ENC.map((n) => (n === 'Peso' ? 'peso' : n))
  const casos = [ENC, reves, conExtra, sinError, repetida, minuscula, ENC_PIEZA, ENC_P0]
  const salida = correr(pila() + casos.map((e) => [
    `$enc = ${psArr(e)}`,
    '$m = Mapa-Fusion $enc',
    "if ($null -eq $m) { 'null' } else { (($m.pieza | ForEach-Object { $enc[$_] }) -join ',') + ' | ' + (($m.p0 | ForEach-Object { $enc[$_] }) -join ',') + ' | ' + $enc[$m.peso] }",
  ].join('\n')).join('\n'))
  const ok = ENC_PIEZA.join(',') + ' | ' + ENC_P0.slice(0, 10).join(',') + ' | Peso'
  assert.deepStrictEqual(salida, [ok, ok, ok, 'null', 'null', 'null', 'null', 'null'])
})

test('Foto: primero los dos encabezados exactos de siempre; el fusionado arma el mapa y cualquier otra tabla sigue «otro-informe»', { skip: (!PS || process.platform !== 'win32') && 'sin Windows PowerShell' }, () => {
  const foto = funcion('Foto')
  const casos = [['pieza', ENC_PIEZA], ['p0', ENC_P0], ['fusion', ENC], ['fusion-reves', [...ENC].reverse()], ['sin-error', ENC.filter((n) => n !== 'Error')], ['pieza-otra-vez', ENC_PIEZA]]
  const salida = correr(pila() + foto + `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
function Grilla($enc) {
  $cur = [pscustomobject]@{ RowCount = 5; Enc = $enc }
  $cur | Add-Member -MemberType ScriptMethod -Name GetColumnHeaders -Value { return @($this.Enc | ForEach-Object { [pscustomobject]@{ Current = [pscustomobject]@{ Name = $_ } } }) }
  $g = [pscustomobject]@{ Cur = $cur }
  $g | Add-Member -MemberType ScriptMethod -Name GetCurrentPattern -Value { param($p) return [pscustomobject]@{ Current = $this.Cur } }
  return $g
}
function Escanea($acc, $reloj) { $acc.procesos = 1; $acc.grillas.Add($script:G) }
` + casos.map(([n, e]) => `$script:G = Grilla ${psArr(e)}; $f = Foto; '${n}: error=' + $f.error + ' fusion=' + $f.fusion + ' p0=' + [bool]$f.p0 + ' filas=' + $f.filas + ' mapa=' + ($script:mapa -join ',')`).join('\n'))
  const mapa = ENC_PIEZA.map((n) => ENC.indexOf(n)).join(',')
  const mapaReves = ENC_PIEZA.map((n) => ENC.length - 1 - ENC.indexOf(n)).join(',')
  assert.deepStrictEqual(salida, [
    'pieza: error= fusion=False p0=False filas=5 mapa=',
    'p0: error=otro-informe fusion=False p0=True filas=0 mapa=',
    `fusion: error= fusion=True p0=False filas=5 mapa=${mapa}`,
    `fusion-reves: error= fusion=True p0=False filas=5 mapa=${mapaReves}`,
    'sin-error: error=otro-informe fusion=False p0=False filas=0 mapa=',
    'pieza-otra-vez: error= fusion=False p0=False filas=5 mapa=',
  ])
})

// e1.14: Qt no entrega encabezados por TablePattern con 0 filas; los conserva como hijos «Header» de la grilla.
test('e1.14 · Foto con 0 filas: reconoce el fusionado por los hijos Header; sin ninguno dice «tabla-vacia»; con empate gana la de más columnas', { skip: (!PS || process.platform !== 'win32') && 'sin Windows PowerShell' }, () => {
  const salida = correr(pila() + funcion('Encabezados-Hijos') + '\n' + funcion('Foto') + `
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$AE = [System.Windows.Automation.AutomationElement]
function Grilla($hijos, [int]$cols, [int]$filas) {
  $cur = [pscustomobject]@{ RowCount = $filas; ColumnCount = $cols }
  $cur | Add-Member -MemberType ScriptMethod -Name GetColumnHeaders -Value { return @() }
  $g = [pscustomobject]@{ Cur = $cur; Hijos = $hijos }
  $g | Add-Member -MemberType ScriptMethod -Name GetCurrentPattern -Value { param($p) return [pscustomobject]@{ Current = $this.Cur } }
  $g | Add-Member -MemberType ScriptMethod -Name FindAll -Value { param($a, $b) return @($this.Hijos | ForEach-Object { [pscustomobject]@{ Current = [pscustomobject]@{ Name = $_ } } }) }
  return $g
}
function Escanea($acc, $reloj) { $acc.procesos = 1; foreach ($x in $script:G) { $acc.grillas.Add($x) } }
$enc = ${psArr(ENC)}
function Di($n) { $f = Foto; $n + ': error=' + $f.error + ' fusion=' + $f.fusion + ' filas=' + $f.filas + ' el=' + [bool]$f.el + ' vacia=' + [bool]$f.vacia + ' ncol=' + $f.ncol }
$script:G = @(Grilla $enc $enc.Count 0); Di 'fusion'
$script:G = @(Grilla @() 0 0); Di 'sin-columnas'
$script:G = @(Grilla @('', '') 2 0); Di 'sin-nombres'
$script:G = @(Grilla @('A', 'B') 2 0); Di 'otro'
$script:G = @((Grilla @() 0 0), (Grilla $enc $enc.Count 0)); Di 'dos'
$script:G = @(Grilla $enc $enc.Count 7); Di 'con-filas'
`)
  assert.deepStrictEqual(salida, [
    `fusion: error= fusion=True filas=0 el=True vacia=False ncol=${ENC.length}`,
    'sin-columnas: error=tabla-vacia fusion=False filas=0 el=False vacia=True ncol=0',
    'sin-nombres: error=tabla-vacia fusion=False filas=0 el=False vacia=True ncol=2',
    'otro: error=otro-informe fusion=False filas=0 el=False vacia=False ncol=2',
    `dos: error= fusion=True filas=0 el=True vacia=False ncol=${ENC.length}`,
    // Con filas el camino no cambia: solo TablePattern.
    'con-filas: error=otro-informe fusion=False filas=0 el=False vacia=False ncol=0',
  ])
})

test('filas reales: la proyección de pieza y la de Puerta 0 salen idénticas byte a byte a las guardadas', { skip: !PS }, () => {
  // Fila de Puerta 0 real (gate 0) y fila de pieza real (gate 9), en orden de fecha como las muestra Matrix.
  const b = fila(ENC, { Especie: 'COHO', Lote: '720.260.758', Fecha: '2026-11-24', Hora: '07:31:37', Turno: 'B', Gate: '0', 'Cantidad de piezas': '1', Calidad: 'Premium', 'Peso de las piezas': '5,54 kg', Error: 'Fuera de límites', Peso: '5,54 kg', Cantidad: '1', Conservacion: 'FRESCO', Calibre: '10 - 12 LB', Producto: 'HG' })
  const a = fila(ENC, { Especie: 'COHO', Lote: '720.260.792', Fecha: '2026-12-03', Hora: '00:00:01', Turno: 'A', Gate: '9', 'Cantidad de piezas': '1', Calidad: 'Premium', 'Peso de las piezas': '3,76 kg', Error: '', Peso: '3,76 kg', Cantidad: '1', Conservacion: 'CONGELADO', Calibre: '8 - 10 LB', Producto: 'HG' })
  // Mismo par con las columnas al revés y extras: el orden de las columnas no cambia nada.
  const reves = [...ENC].reverse()
  const ar = [...a].reverse()
  const br = [...b].reverse()
  const salida = correr(pila() + POR_TRAMOS + [
    tablaPs([b, a]), activar(ENC), 'Por-Tramos 2000 2',
    tablaPs([br, ar]), activar(reves), 'Por-Tramos 2000 2',
  ].join('\n'))
  const piezaB = ['2026-11-24', '07:31:37', '5,54 kg', '1', '720.260.758', '0', 'Premium', 'FRESCO', '10 - 12 LB', 'HG', 'B', '#0'].join(TAB)
  const una = ['pz|' + piezaB, 'p0|' + REAL_P0, 'pz|' + REAL_PIEZA]
  assert.deepStrictEqual(salida, [...una, ...una])
  // Byte a byte en UTF-8 (la tilde de «límites» incluida) y la función las acepta.
  assert.strictEqual(Buffer.from(salida[1].slice(3), 'utf8').toString('hex'), Buffer.from(REAL_P0, 'utf8').toString('hex'))
  assert.strictEqual(Buffer.from(salida[2].slice(3), 'utf8').toString('hex'), Buffer.from(REAL_PIEZA, 'utf8').toString('hex'))
  assert.strictEqual(espejo.validarCuerpo({ v: 1, equipo: 'PRUEBA', informe: 'p0', leidoEn: '2026-12-05T10:00:00-03:00', filas: [REAL_P0], estado: { resultado: 'leido', filas: 1, primera: '', ultima: '', motivo: 'fusion', pedido: '', via: 'fusion', volvio: true, cambio: '', version: VERSION } }).ok, true)
  assert.strictEqual(espejo.validarCuerpo({ v: 1, equipo: 'PRUEBA', informe: 'pieza', leidoEn: '2026-12-05T10:00:00-03:00', filas: [REAL_PIEZA], estado: { version: VERSION, error: '' } }).ok, true)
})

// Tabla de prueba para el #n: una hora, segundos con filas repetidas, filas con la misma fila p0 y distinta de pieza,
// gates distintos de 0, un «Peso» que no calza y una fila sin fecha al final.
function datosN() {
  const base = { Especie: 'COHO', Lote: '720.260.800', Fecha: '2026-12-04', Turno: 'A', 'Cantidad de piezas': '1', Calidad: 'Premium', Conservacion: 'FRESCO', Producto: 'HG' }
  const d = (hora, gate, extra = {}) => ({ ...base, Hora: hora, Gate: gate, 'Peso de las piezas': '4,10 kg', Peso: '4,10 kg', Error: 'Fuera de límites', Calibre: '8 - 10 LB', ...extra })
  return [
    d('10:00:01', '0'), d('10:00:01', '0'), d('10:00:01', '9'), d('10:00:01', '0'),
    d('10:00:02', '0', { Calibre: '8 - 10 LB' }), d('10:00:02', '0', { Calibre: '10 - 12 LB' }), d('10:00:02', '0', { Calibre: '12 - 14 LB' }),
    d('10:00:02', '3'), d('10:00:02', '0', { Error: 'Fotocelula' }),
    d('10:00:03', '9'), d('10:00:03', '0', { Peso: 'sin dato' }), d('10:00:03', '0', { Peso: 'sin dato' }),
    d('10:00:04', '0', { 'Peso de las piezas': '0,31 kg', Peso: '0,31 kg' }), d('10:00:04', '0', { 'Peso de las piezas': '0,31 kg', Peso: '0,31 kg', Calibre: '0 - 2 LB' }),
    d('10:00:05', '0'), d('10:00:05', '0'), d('10:00:05', '0'),
  ]
}
// La misma tabla como la muestra «Puerta 0» (sus 11 columnas, solo gate 0) y «peso en Gr» como lo da Matrix.
const gramosDe = (p) => ({ '4,10 kg': '4.100', '0,31 kg': '310', 'sin dato': '' })[p]
const comoP0 = (o) => [o.Especie, o.Lote, o.Fecha, o.Hora, o.Turno, o.Gate, o['Cantidad de piezas'], o.Calidad, o['Peso de las piezas'], o.Error, gramosDe(o.Peso)]

test('#n de Puerta 0 = Filas-P0 sobre la tabla entera, partiendo la lectura en cada frontera posible (Lee-Tabla y huecos)', { skip: !PS }, () => {
  const datos = datosN()
  const tabla = [...datos.map((o) => fila(ENC, o)), fila(ENC, { Especie: 'Total' })]
  const n = tabla.length
  const p0 = datos.filter((o) => o.Gate === '0').map(comoP0)
  const salida = correr(pila() + POR_TRAMOS + tablaPs(tabla) + activar(ENC) + `
$esperado = (Filas-P0 @(${p0.map(psArr).join(',')})).filas | Sort-Object
'esperado=' + $esperado.Count + ' ' + ($esperado -join '|')
$todos = Por-Tramos 2000 ${n}
$piezaEntera = @($todos | Where-Object { $_.StartsWith('pz|') }) | Sort-Object
for ($k = 1; $k -le ${n}; $k++) {
  # (no $t: en PowerShell es el mismo nombre que $script:T, la tabla)
  $tr = Por-Tramos $k ${n}
  $p = @($tr | Where-Object { $_.StartsWith('p0|') } | ForEach-Object { $_.Substring(3) }) | Sort-Object
  $z = @($tr | Where-Object { $_.StartsWith('pz|') }) | Sort-Object
  'tabla k=' + $k + ' p0=' + (($p -join '|') -ceq ($esperado -join '|')) + ' pieza=' + (($z -join '|') -ceq ($piezaEntera -join '|'))
}
# Huecos: la hora en tramos de $k filas; con el diccionario p0 que sigue entre tramos y re-sembrado en cada tramo.
foreach ($sigue in @($true, $false)) {
  for ($k = 1; $k -le ${n}; $k++) {
    $LOTE_MAX = $k
    $h = @{ clave = '2026-12-04 10'; idx = 0; hasta = ${n - 1}; dict = (Nuevo-Diccionario); dictSec = ''; dictP0 = $null }
    $p = New-Object System.Collections.Generic.List[string]
    while ($h.idx -lt $h.hasta) {
      $l = Lee-Hueco $gp $h 90
      foreach ($x in $l.p0) { $p.Add($x) }
      $h.idx = $l.idx; $h.dict = $l.dict; $h.dictSec = $l.dictSec
      $h.dictP0 = $(if ($sigue) { $l.dictP0 } else { $null })
    }
    'hueco sigue=' + $sigue + ' k=' + $k + ' p0=' + ((($p | Sort-Object) -join '|') -ceq ($esperado -join '|'))
  }
}
'sin-gramos=' + $script:sinGramos
`)
  const esp = salida[0]
  assert.match(esp, /^esperado=14 /)
  // Sanidad del esperado: las filas repetidas llevan #0, #1, #2 y la de Peso sin dato va con «peso en Gr» vacío.
  assert.ok(esp.includes(['COHO', '720.260.800', '2026-12-04', '10:00:05', 'A', '0', '1', 'Premium', '4,10 kg', 'Fuera de límites', '4.100', '#2'].join(TAB)))
  assert.ok(esp.includes(['COHO', '720.260.800', '2026-12-04', '10:00:03', 'A', '0', '1', 'Premium', '4,10 kg', 'Fuera de límites', '', '#1'].join(TAB)))
  assert.ok(esp.includes(['2026-12-04', '10:00:04', 'A', '0', '1', 'Premium', '0,31 kg', 'Fuera de límites', '310', '#1'].join(TAB)))
  const resto = salida.slice(1, -1)
  assert.strictEqual(resto.length, (n) + 2 * n)
  for (const l of resto) assert.match(l, /p0=True( pieza=True)?$/, l)
  assert.match(salida.at(-1), /^sin-gramos=\d+$/)
  assert.ok(Number(salida.at(-1).split('=')[1]) > 0)
})

test('#n de Puerta 0 con una fila sin fecha intercalada en cada posición y el tramo cortado en cada frontera', { skip: !PS }, () => {
  // Caso de la segunda mirada: dos filas Gate 0 con la misma fila p0 en el mismo segundo, separadas por una fila sin fecha.
  const base = { Especie: 'COHO', Lote: '720.260.801', Fecha: '2026-12-04', Turno: 'A', 'Cantidad de piezas': '1', Calidad: 'Premium', Conservacion: 'FRESCO', Producto: 'HG', 'Peso de las piezas': '4,10 kg', Peso: '4,10 kg', Error: 'Fuera de límites' }
  const datos = [
    { ...base, Hora: '11:00:01', Gate: '0', Calibre: '8 - 10 LB' }, { ...base, Hora: '11:00:01', Gate: '0', Calibre: '10 - 12 LB' }, { ...base, Hora: '11:00:01', Gate: '0', Calibre: '8 - 10 LB' },
    { ...base, Hora: '11:00:02', Gate: '9', Calibre: '8 - 10 LB' }, { ...base, Hora: '11:00:02', Gate: '0', Calibre: '8 - 10 LB' }, { ...base, Hora: '11:00:02', Gate: '0', Calibre: '8 - 10 LB' },
  ]
  const p0 = datos.filter((o) => o.Gate === '0').map(comoP0)
  const vacia = fila(ENC, { Especie: '', Seqnr: '' })
  const casos = []
  for (let pos = 1; pos < datos.length; pos++) {
    const t = datos.map((o) => fila(ENC, o))
    t.splice(pos, 0, vacia)
    t.push(fila(ENC, { Especie: 'Total' }))
    casos.push(tablaPs(t) + `
for ($k = 1; $k -le ${t.length}; $k++) {
  $tr = Por-Tramos $k ${t.length}
  $p = @($tr | Where-Object { $_.StartsWith('p0|') } | ForEach-Object { $_.Substring(3) }) | Sort-Object
  if (($p -join '|') -cne ($esperado -join '|')) { 'MAL pos=${pos} k=' + $k + ' ' + (($p | ForEach-Object { $_.Split([char]9)[11] }) -join ',') }
}
'pos=${pos} revisada'`)
  }
  const salida = correr(pila() + POR_TRAMOS + activar(ENC) + `$esperado = (Filas-P0 @(${p0.map(psArr).join(',')})).filas | Sort-Object\n` + casos.join('\n'))
  assert.deepStrictEqual(salida, datos.slice(1).map((_, i) => `pos=${i + 1} revisada`))
})

test('al pasar del clásico al fusionado, la relectura forzada saca la Puerta 0 de lo ya enviado (el ancla calzaba)', { skip: !PS }, () => {
  const datos = datosN()
  const tabla = [...datos.map((o) => fila(ENC, o)), fila(ENC, { Especie: 'Total' })]
  const n = tabla.length
  const p0 = datos.filter((o) => o.Gate === '0').map(comoP0)
  const salida = correr(pila() + tablaPs(tabla) + activar(ENC) + `
$esperado = (Filas-P0 @(${p0.map(psArr).join(',')})).filas | Sort-Object
# Lo ya enviado por el clásico: el ancla está en la última fila y calza en el fusionado (misma proyección de pieza).
$u = ${n - 2}
$texto = (Fila-Celdas $gp $u) -join "\`t"
$est = @{ ancla = @{ idx = $u; texto = $texto }; sec = '2026-12-04 10:00:05'; conteos = @(@{ k = $texto; n = 3 }); piezas = 17; primera = ''; ultima = '' }
$reloj = [Diagnostics.Stopwatch]::StartNew()
$a = Lee-Tabla $gp ${n} $est $reloj $false $false
'sin releer: items=' + $a.items.Count + ' anclaOk=' + $a.anclaOk
$b = Lee-Tabla $gp ${n} $est $reloj $false $true
$p = @($b.items | Where-Object { $_.p0 } | ForEach-Object { $_.p0 }) | Sort-Object
'releer: items=' + $b.items.Count + ' relectura=' + $b.relectura + ' p0=' + $p.Count + ' igual=' + (($p -join '|') -ceq ($esperado -join '|'))
`)
  assert.deepStrictEqual(salida, ['sin releer: items=0 anclaOk=True', 'releer: items=17 relectura=True p0=14 igual=True'])
})

test('con el mapa del fusionado, Desde-Corte, Re-Ancla y Plan-Huecos leen Fecha y Hora de sus columnas (no de 0 y 1)', { skip: !PS }, () => {
  const datos = datosN()
  const reves = [...ENC].reverse()
  const tabla = [...datos.map((o) => [...fila(ENC, o)].reverse()), [...fila(ENC, { Especie: 'Total' })].reverse()]
  const salida = correr(pila() + tablaPs(tabla) + activar(reves) + `
'corte=' + (Desde-Corte $gp ${tabla.length} '2026-12-04 10:00:02') + ',' + (Desde-Corte $gp ${tabla.length} '2026-12-04 10:00:05') + ',' + (Desde-Corte $gp ${tabla.length} '2026-12-04 11:00:00')
$texto = (Fila-Celdas $gp 5) -join "\`t"
$est = @{ ancla = @{ idx = 0; texto = $texto }; sec = '2026-12-04 10:00:02'; conteos = @(@{ k = $texto; n = 1 }) }
'reancla=' + (Re-Ancla $gp ${tabla.length} $est) + ' idx=' + $est.ancla.idx
$p = Plan-Huecos $gp ${tabla.length} @([datetime]'2026-12-04 10:00:00') @{ '2026-12-04' = @{ '10' = 3 } }
'plan=' + $p.error + ' huecos=' + $p.huecos.Count + ' desde=' + $p.huecos[0].desde + ' hasta=' + $p.huecos[0].hasta + ' matrix=' + $p.huecos[0].matrix
`)
  assert.deepStrictEqual(salida, ['corte=4,14,17', 'reancla=movida idx=5', 'plan= huecos=1 desde=0 hasta=17 matrix=17'])
})

// ---- Envío: p0 antes que pieza, el ancla solo si salieron los dos; Paso-P0 con el fusionado ----
const PRELUDIO_ENVIO = `
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$VERSION = '${VERSION}'
$LOTE_MAX = 2000
$dir = '@@DIR@@'
$archivoAlternar = Join-Path $dir 'ALTERNAR'
$archivoAlternarBloq = Join-Path $dir 'alternar-bloqueado.txt'
$archivoP0 = Join-Path $dir 'p0.json'
$script:logs = New-Object System.Collections.Generic.List[string]
function Log([string]$m) { $script:logs.Add($m) }
$script:envios = New-Object System.Collections.Generic.List[object]
$script:respuestas = @{ pieza = 'ok'; p0 = 'ok' }
function Envia($filas, $estC, [string]$informe = 'pieza') { $script:envios.Add(@{ filas = [string[]]@($filas); est = $estC; informe = $informe }); return $script:respuestas[$informe] }
$script:vivoFin = $null
$script:p0Pedido = ''
$script:p0Pendiente = $null
$script:topeP0Seg = 240
$script:p0Ciclo = 0
$archivoFusion = Join-Path $dir 'fusion-al-dia.txt'
$script:fusionRel = ''
$script:fusionRelHecha = $false
$script:p0Relectura = 0
$script:pedidoFusion = ''
`
const FALSOS_ENVIO = `
$script:alternas = 0
function Alterna-P0($pieza, $cfg) { $script:alternas++; return @{ resultado = 'leido'; filas = (New-Object System.Collections.Generic.List[string]); primera = ''; ultima = ''; via = 'pestana'; volvio = $true; cambio = '' } }
function Clave-Cierre([datetime]$ahora) { return '' }
function Envios { return (($script:envios | ForEach-Object { $_.informe + ':' + $_.filas.Count + $(if ($_.informe -eq 'p0') { '/' + $_.est.resultado + '/' + $_.est.via + '/' + $_.est.motivo + '/pedido=' + $_.est.pedido } else { '' }) }) -join ' ') }
`
const pilaEnvio = () => PRELUDIO_ENVIO + ['Nuevo-Diccionario', 'Normaliza-Texto', 'Texto-Vivo'].map(funcion).join('\n') + '\n'
  + bloque('# ---- e1.10: Puerta 0 (puro) ----', '# ---- e1.10: Puerta 0 (UI Automation) ----')
  + ['Envia-P0', 'Paso-P0', 'Estado-Fusion', 'Envia-Lote', 'Pide-RelFusion', 'Rel-Fusion', 'Cierra-RelFusion'].map(funcion).join('\n') + FALSOS_ENVIO

test('Envia-Lote: primero Puerta 0 y después pieza; si p0 falla no va pieza; sin filas p0 es el Envia de siempre', { skip: !PS }, () => {
  const salida = correr(pilaEnvio() + `
$pz = [string[]]@('a', 'b')
$p0 = [string[]]@("COHO\`t1\`t2026-12-04\`t10:00:01\`tA\`t0\`t1\`tPremium\`t4,10 kg\`tX\`t4.100\`t#0", '')
'r=' + (Envia-Lote $pz $p0 @{ error = '' } $false) + ' | ' + (Envios)
$script:envios.Clear(); $script:respuestas.p0 = 'reintento'
'r=' + (Envia-Lote $pz $p0 @{ error = '' } $true) + ' | ' + (Envios)
$script:envios.Clear(); $script:respuestas.p0 = 'fin'
'r=' + (Envia-Lote $pz $p0 @{ error = '' } $false) + ' | ' + (Envios)
$script:envios.Clear(); $script:respuestas.p0 = 'ok'; $script:respuestas.pieza = 'reintento'
'r=' + (Envia-Lote $pz $p0 @{ error = '' } $false) + ' | ' + (Envios)
$script:envios.Clear(); $script:respuestas.pieza = 'ok'
'clasico r=' + (Envia-Lote $pz ([string[]]@()) @{ error = '' } $false) + ' | ' + (Envios) + ' filas=' + ($script:envios[0].filas -join ',')
`)
  assert.deepStrictEqual(salida, [
    'r=ok | p0:1/leido/fusion/fusion/pedido= pieza:2',
    'r=reintento | p0:1/parcial/fusion/fusion/pedido=',
    'r=fin | p0:1/leido/fusion/fusion/pedido=',
    'r=reintento | p0:1/leido/fusion/fusion/pedido= pieza:2',
    'clasico r=ok | pieza:2 filas=a,b',
  ])
  // El bucle: el ancla avanza después de Envia-Lote y solo con 'ok'; huecos usa el mismo envío.
  assert.ok(LECTOR.includes("      $resp = Envia-Lote ($lote.ToArray()) ($loteP0.ToArray()) $estC ([bool]$latParcial)\n      if ($resp -ne 'ok') { if ($resp -eq 'fin') { $fin = 'fin' }; break }\n      # Solo tras el 200: avanza el ancla"))
  assert.ok(LECTOR.includes("      $resp = Envia-Lote ([string[]]$lec.items.ToArray()) ([string[]]$lec.p0.ToArray()) $estC $false\n"))
  assert.ok(LECTOR.includes('if ($res.fusion) { for ($i = $inicio; $i -le $ultimo; $i++) { if ($items[$i].p0) { $loteP0.Add([string]$items[$i].p0) } } }'))
})

test('Paso-P0 con el fusionado: un pedido fuerza la relectura y se contesta recién al terminarla completa, con sus filas p0', { skip: !PS }, () => {
  const salida = correr(pilaEnvio() + `
[IO.File]::WriteAllText($archivoAlternar, '')
[IO.File]::WriteAllText($archivoFusion, 'x')
$iso = '2026-12-05T13:00:00.000Z'
$res = @{ error = ''; fusion = $true; el = 'grilla'; rango = @(); limite = $false; p0 = $null }
function E { return ('rel=' + $script:fusionRel + ' hecha=' + $script:fusionRelHecha + ' p0=' + $script:p0Relectura + ' constancia=' + (Test-Path $archivoFusion)) }
'al dia: releer=' + (Rel-Fusion) + ' ' + (E)
'sin pedido: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' alternas=' + $script:alternas
$script:p0Pedido = $iso
'pedido: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' ' + (E) + ' releer=' + (Rel-Fusion)
Cierra-RelFusion $true $true $true $true $true '' 5
'tramo parcial: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' ' + (E)
Cierra-RelFusion $true $true $true $false $false '' 9
'envio fallido: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' ' + (E)
Cierra-RelFusion $true $true $true $true $false '' 3
'completa: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' filas=' + $script:envios[0].est.filas + ' ' + (E)
$script:envios.Clear()
'otra vez: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios)
'lote siguiente: ' + (Envia-Lote ([string[]]@('a')) ([string[]]@("COHO\`t1\`t2026-12-05\`t10:00:01\`tA\`t0\`t1\`tPremium\`t4,10 kg\`tX\`t4.100\`t#0")) @{ error = '' } $false) + ' | ' + (Envios)
Remove-Item $archivoAlternar
$script:envios.Clear(); $script:p0Pedido = '2026-12-05T13:30:00.000Z'
'alternar apagado: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios) + ' ' + (E)
Cierra-RelFusion $true $false $false $true $false '' 0
'clasico visto: ' + (E) + ' pedido=' + $script:pedidoFusion + ' releer al volver=' + (Rel-Fusion)
$res.fusion = $false; $script:envios.Clear(); $script:p0Pedido = '2026-12-05T13:40:00.000Z'
'clasico apagado: ' + ((Paso-P0 $res $true).resp) + ' | ' + (Envios)
`)
  assert.deepStrictEqual(salida, [
    'al dia: releer=False rel= hecha=False p0=0 constancia=True',
    'sin pedido:  |  alternas=0',
    'pedido:  |  rel=pendiente hecha=False p0=0 constancia=False releer=True',
    'tramo parcial:  |  rel=en-curso hecha=False p0=5 constancia=False',
    'envio fallido:  |  rel=en-curso hecha=False p0=5 constancia=False',
    'completa: ok | p0:0/leido/fusion/pedido/pedido=2026-12-05T13:00:00.000Z filas=8 rel= hecha=True p0=8 constancia=True',
    'otra vez:  | ',
    'lote siguiente: ok | p0:1/leido/fusion/fusion/pedido=2026-12-05T13:00:00.000Z pieza:1',
    'alternar apagado:  |  rel=pendiente hecha=False p0=0 constancia=False',
    'clasico visto: rel= hecha=False p0=0 constancia=False pedido= releer al volver=True',
    'clasico apagado: ok | p0:0/apagado//pedido/pedido=2026-12-05T13:40:00.000Z',
  ])
  // El ciclo pide la relectura solo con el fusionado y fuera de recarga, y el bucle la cierra antes de los huecos.
  assert.ok(LECTOR.includes('  if ($foto.fusion -and -not $recarga) { $releer = [bool](Rel-Fusion); $res.relFusion = [bool]$script:fusionRel }\n'))
  assert.ok(LECTOR.includes('  $lec = Lee-Tabla $foto.gp $n $estado $reloj $recarga $releer\n'))
  assert.ok(LECTOR.includes('  Cierra-RelFusion ([bool]($res.lec -and -not $rec)) ([bool]$res.fusion) ([bool]$res.relFusion) ([bool]($envioOk -and -not $fin)) ([bool]($res.lec -and $res.lec.parcial)) ([string]$res.error) ([int]$script:p0Ciclo)\n'))
  // Un ciclo que falla (antes de leer o por excepción) con el fusionado a la vista sigue marcado como fusionado.
  assert.ok(LECTOR.includes('  $res.limite = $foto.limite\n  # e1.11: también en los ciclos que fallan, para que Paso-P0 no conteste «apagado» con el fusionado a la vista.\n  $res.fusion = [bool]$foto.fusion\n'))
  assert.ok(LECTOR.includes('    $res.fusion = [bool]($script:ultFoto -and $script:ultFoto.fusion)\n'))
})

// ---- Vuelta atrás: con «Pieza pieza Grader» el lector produce exactamente lo de e1.10 ----
function escenarioClasico(fn) {
  const filas = []
  for (const [hh, ss, gate, cal] of [['06', '00:10', '9', '8 - 10 LB'], ['06', '00:10', '9', '8 - 10 LB'], ['06', '00:10', '0', '8 - 10 LB'], ['06', '30:00', '0', '0 - 2 LB'],
    ['07', '00:01', '9', '8 - 10 LB'], ['07', '00:01', '9', '8 - 10 LB'], ['07', '00:01', '9', '8 - 10 LB'], ['07', '15:00', '3', '10 - 12 LB'], ['08', '00:00', '0', '0 - 2 LB']]) {
    filas.push(['2026-11-20', `${hh}:${ss}`, '4,10 kg', '1', '720.260.747', gate, 'Premium', 'FRESCO', cal, 'HG', 'A'])
  }
  filas.push(['', '', 'Total', '', '', '', '', '', '', '', ''])
  const tiene = (n) => { try { fn(n); return true } catch { return false } }
  const nombres = ['Col', 'Fila-Celdas', 'Nuevo-Diccionario', 'Desde-Corte', 'Re-Ancla', 'Lee-Tabla', 'Conteos-Hasta', 'Lee-Hueco', 'Plan-Huecos'].filter((n) => n !== 'Col' || tiene('Col'))
  return BASE + nombres.map(fn).join('\n') + '\n' + POR_TRAMOS + tablaPs(filas) + `
for ($k = 1; $k -le 10; $k++) { 'k=' + $k + ' ' + ((Por-Tramos $k ${filas.length}) -join ' ~ ') }
foreach ($k in @(1, 2, 5)) {
  $LOTE_MAX = $k
  $h = @{ clave = '2026-11-20 07'; idx = 4; hasta = 8; dict = (Nuevo-Diccionario); dictSec = '' }
  $l1 = Lee-Hueco 1 $h 90
  $h.idx = $l1.idx; $h.dict = $l1.dict; $h.dictSec = $l1.dictSec
  $l2 = Lee-Hueco 1 $h 90
  'hueco k=' + $k + ' ' + ($l1.items -join ' ~ ') + ' || ' + ($l2.items -join ' ~ ') + ' idx=' + $l2.idx
}
'corte=' + (Desde-Corte $gp ${filas.length} '2026-11-20 07:00:00') + ',' + (Desde-Corte $gp ${filas.length} '2026-11-20 07:00:02') + ',' + (Desde-Corte $gp ${filas.length} '2026-11-20 09:00:00')
$texto = (Fila-Celdas $gp 5) -join "\`t"
$est = @{ ancla = @{ idx = 0; texto = $texto }; sec = '2026-11-20 07:00:01'; conteos = @(@{ k = $texto; n = 2 }) }
'reancla=' + (Re-Ancla $gp ${filas.length} $est) + ' idx=' + $est.ancla.idx
$p = Plan-Huecos $gp ${filas.length} @([datetime]'2026-11-20 08:00:00', [datetime]'2026-11-20 07:00:00', [datetime]'2026-11-20 06:00:00') @{ '2026-11-20' = @{ '06' = 4; '07' = 1 } }
'plan=' + $p.error + ' ' + (($p.huecos | ForEach-Object { $_.clave + ':' + $_.desde + '-' + $_.hasta + ':' + $_.matrix + '/' + $_.espejo + ':' + $_.firma }) -join ' ~ ')
`
}

// Salida de escenarioClasico con el lector e1.10 de origin/main (congelada el 05-12-2026 con CONGELAR_LECTOR).
const clasicoE110 = () => fs.readFileSync(path.join(__dirname, 'fixtures', 'espejo-clasico-e1.10.txt'), 'utf8').replace(/\r/g, '').replace(/\n$/, '').split('\n')

test('vuelta atrás: con «Pieza pieza Grader» (sin mapa) Lee-Tabla, Lee-Hueco, Desde-Corte, Re-Ancla y Plan-Huecos dan lo mismo que e1.10', { skip: !PS }, () => {
  const salida = correr(escenarioClasico(funcion))
  const esperado = clasicoE110()
  assert.strictEqual(salida.length, esperado.length)
  assert.deepStrictEqual(salida, esperado)
  // Ningún #p0 en modo clásico: Lee-Tabla deja p0 vacío sin el fusionado.
  assert.ok(LECTOR.includes("      $p0 = ''\n      if ($stP0) { $p0 = Fila-P0Fusion $gp $r $c $stP0 }\n"))
})

if (process.env.CONGELAR_LECTOR && PS) {
  const salida = correr(escenarioClasico(extractor(leer(process.env.CONGELAR_LECTOR))))
  fs.mkdirSync(path.join(__dirname, 'fixtures'), { recursive: true })
  fs.writeFileSync(path.join(__dirname, 'fixtures', 'espejo-clasico-e1.10.txt'), salida.join('\n') + '\n', 'utf8')
  console.log('congelada: ' + salida.length + ' líneas')
}
