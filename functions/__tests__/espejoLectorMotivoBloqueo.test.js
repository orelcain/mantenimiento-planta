/**
 * Lector e1.15 · por qué se bloqueó la sesión: prueba `Umbral-Bloqueo`, `Motivo-Bloqueo`, `Anota-Uso` y su paso a la
 * clave «pantalla» (`Texto-Pantalla`) del `espejo/lector-espejo.ps1` que sirve la función, ejecutándolas en PowerShell.
 * Los efectos (GetLastInputInfo, procesos .scr, registro Security) se reemplazan por funciones falsas.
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
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'espejo-motivo-'))
  const archivo = path.join(dir, 'casos.ps1')
  fs.writeFileSync(archivo, BOM + (base + guion).split(LF).join(CR + LF), 'utf8')
  let r
  try {
    r = spawnSync(PS, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', archivo], { encoding: 'utf8' })
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
  assert.strictEqual(r.status, 0, r.stderr)
  assert.strictEqual(r.stderr.trim(), '')
  return r.stdout.replace(/\r/g, '').trim().split('\n')
}

test('la versión es e1.16 y el ciclo anota el uso tras leer las políticas (y al arrancar, con el mismo bloqueo)', () => {
  assert.match(LECTOR, /^\$VERSION = 'e1\.16\.1'$/m)
  assert.ok(LECTOR.includes('  $script:politicas = Politicas-Bloqueo\n  # e1.15: muestra de uso con la sesión abierta; al bloquearse, el motivo (va en «pantalla» y en el log).\n  Anota-Uso $script:bloqueada (Get-Date)\n'))
  assert.ok(LECTOR.includes('$bloqIni = Sesion-Bloqueada\nAnota-Uso $bloqIni (Get-Date)\n$estIni = @{'))
  // Solo lecturas: ni cambia el registro ni el protector, ni pide permisos.
  const bloque = ['Umbral-Bloqueo', 'Motivo-Bloqueo', 'Protector-Activo', 'Eventos-Bloqueo', 'Anota-Uso'].map(funcion).join('\n')
  assert.doesNotMatch(bloque, /Set-ItemProperty|Stop-Process|Start-Process|RunAs|SendKeys|keybd_event|mouse_event/i)
})

test('Umbral-Bloqueo: el bloqueo automático más corto con número; -1 sin políticas', { skip: !PS && 'sin PowerShell' }, () => {
  assert.deepStrictEqual(correr(funcion('Umbral-Bloqueo') + [
    "Umbral-Bloqueo ''",
    "Umbral-Bloqueo 'protector=300s(ti)'",
    "Umbral-Bloqueo 'inactividad=900s(ti) protector=300s(ti)'",
    "Umbral-Bloqueo 'protector=s(ti)'",
    "Umbral-Bloqueo 'protector=600s(usuario)'",
  ].join('\n') + '\n'), ['-1', '300', '300', '-1', '600'])
})

test('Motivo-Bloqueo: protector, manual o incierto con sus datos', { skip: !PS && 'sin PowerShell' }, () => {
  assert.deepStrictEqual(correr(funcion('Motivo-Bloqueo') + [
    // Win+L con uso reciente: las dos medidas bajo el umbral.
    "Motivo-Bloqueo 12 40 $false 300 ''",
    // Sin uso desde antes del umbral.
    "Motivo-Bloqueo 330 320 $false 300 ''",
    // Alguien movió el mouse para salir del protector: ahora 3 s, pero la previa ya pasaba el umbral.
    "Motivo-Bloqueo 3 318 $false 300 ''",
    // Se vio el .scr: manda aunque la inactividad sea baja.
    "Motivo-Bloqueo 3 120 $true 300 ''",
    // Evento 4802 (protector invocado): manda. 4800 solo se informa.
    "Motivo-Bloqueo 5 60 $false 300 '4802'",
    "Motivo-Bloqueo 5 60 $false 300 '4800'",
    // Sin umbral leído o sin muestra anterior: incierto.
    "Motivo-Bloqueo 12 40 $false -1 ''",
    "Motivo-Bloqueo 12 -1 $false 300 ''",
    "Motivo-Bloqueo -1 -1 $false 300 ''",
    // Arrancó bloqueado, pero sin uso desde más que el umbral: protector.
    "Motivo-Bloqueo 400 -1 $false 300 ''",
  ].join('\n') + '\n'), [
    'motivo=manual(inact=12s,previa=40s)',
    'motivo=protector(inact=330s,previa=320s)',
    'motivo=protector(inact=3s,previa=318s)',
    'motivo=protector(scr,inact=3s,previa=120s)',
    'motivo=protector(inact=5s,previa=60s,ev=4802)',
    'motivo=manual(inact=5s,previa=60s,ev=4800)',
    'motivo=incierto(inact=12s,previa=40s)',
    'motivo=incierto(inact=12s)',
    'motivo=incierto',
    'motivo=protector(inact=400s)',
  ])
})

const FALSOS = [
  '$script:sinUso = 0; $script:scr = \'\'; $script:ev = \'\'',
  'function Segundos-Sin-Uso { return $script:sinUso }',
  'function Protector-Activo { return $script:scr }',
  'function Eventos-Bloqueo([datetime]$desde) { return $script:ev }',
  "$script:politicas = 'protector=300s(ti)'; $script:pantallaMotivo = ''; $script:pantallaPedida = $true",
  '$script:bloqueoDesde = $null; $script:ultimoBloqueo = $null; $script:motivoBloqueo = $null; $script:muestraUso = $null; $script:motivoListo = $false; $script:protectorVisto = \'\'',
].join('\n') + '\n'

function cicloPs(bloq, hora) {
  return `Anota-Uso ${bloq} ([datetime]'${hora}'); Texto-Pantalla $true ${bloq} ([datetime]'${hora}')`
}

test('Anota-Uso + Texto-Pantalla: Win+L a mano queda «manual» y sigue en «ultimo-bloqueo» al volver', { skip: !PS && 'sin PowerShell' }, () => {
  const fns = ['Umbral-Bloqueo', 'Motivo-Bloqueo', 'Anota-Uso', 'Texto-Pantalla'].map(funcion).join('')
  const out = correr(fns + FALSOS + [
    '$script:sinUso = 25',
    cicloPs('$false', '2026-12-05 16:09:30'),
    '$script:sinUso = 4',
    cicloPs('$true', '2026-12-05 16:10:00'),
    '$script:sinUso = 400',
    cicloPs('$true', '2026-12-05 16:20:00'),
    '$script:sinUso = 1',
    cicloPs('$false', '2026-12-07 07:30:00'),
    "$script:logs | Where-Object { $_ -like 'pantalla: motivo=*' }",
  ].join('\n') + '\n')
  assert.deepStrictEqual(out.slice(0, 4), [
    'pedida sin-bloqueo protector=300s(ti)',
    'pedida bloqueada-desde 2026-12-05 16:10 motivo=manual(inact=4s,previa=55s) protector=300s(ti)',
    'pedida bloqueada-desde 2026-12-05 16:10 motivo=manual(inact=4s,previa=55s) protector=300s(ti)',
    'pedida ultimo-bloqueo 2026-12-05 16:10 motivo=manual(inact=4s,previa=55s) protector=300s(ti)',
  ])
  // Una sola línea de evidencia por bloqueo, con los datos crudos.
  assert.strictEqual(out.length, 5)
  assert.match(out[4], /^pantalla: motivo=manual\(inact=4s,previa=55s\) \(sin uso ahora 4 s, previa 55 s, protector antes=False ahora=\[\], umbral 300 s, pedido de pantalla=True, evento=\[\]\)\.$/)
})

test('Anota-Uso: el protector visto antes del bloqueo manda y se anota una vez en el log', { skip: !PS && 'sin PowerShell' }, () => {
  const fns = ['Umbral-Bloqueo', 'Motivo-Bloqueo', 'Anota-Uso', 'Texto-Pantalla'].map(funcion).join('')
  const out = correr(fns + FALSOS + [
    '$script:sinUso = 290',
    cicloPs('$false', '2026-12-05 16:04:50'),
    "$script:sinUso = 310; $script:scr = 'scrnsave.scr'",
    cicloPs('$false', '2026-12-05 16:05:10'),
    '$script:sinUso = 330',
    cicloPs('$false', '2026-12-05 16:05:30'),
    "$script:sinUso = 2; $script:scr = ''",
    cicloPs('$true', '2026-12-05 16:10:00'),
    "($script:logs | Where-Object { $_ -like 'pantalla: corre el protector*' }).Count",
  ].join('\n') + '\n')
  assert.strictEqual(out[3], 'pedida bloqueada-desde 2026-12-05 16:10 motivo=protector(scr,inact=2s,previa=600s) protector=300s(ti)')
  assert.strictEqual(out[4], '1')
})

test('Anota-Uso: arrancar con la sesión ya bloqueada y poco uso da «incierto»; una muestra vieja (>15 min) no cuenta', { skip: !PS && 'sin PowerShell' }, () => {
  const fns = ['Umbral-Bloqueo', 'Motivo-Bloqueo', 'Anota-Uso', 'Texto-Pantalla'].map(funcion).join('')
  const out = correr(fns + FALSOS + [
    '$script:sinUso = 30',
    cicloPs('$true', '2026-12-05 16:10:00'),
    '$script:sinUso = 1',
    cicloPs('$false', '2026-12-05 17:00:00'),
    '$script:sinUso = 10',
    cicloPs('$true', '2026-12-05 17:30:00'),
  ].join('\n') + '\n')
  assert.deepStrictEqual(out, [
    'pedida bloqueada-desde 2026-12-05 16:10 motivo=incierto(inact=30s) protector=300s(ti)',
    'pedida ultimo-bloqueo 2026-12-05 16:10 motivo=incierto(inact=30s) protector=300s(ti)',
    'pedida bloqueada-desde 2026-12-05 17:30 motivo=incierto(inact=10s) protector=300s(ti)',
  ])
})

test('Eventos-Bloqueo y Protector-Activo reales: sin administrador no fallan ni hacen ruido', { skip: process.platform !== 'win32' && 'solo Windows' }, () => {
  if (!PS) return
  const out = correr(funcion('Eventos-Bloqueo') + funcion('Protector-Activo') + [
    "$e = Eventos-Bloqueo ((Get-Date).AddMinutes(-15)); 'ev=[' + $e + ']'",
    "$p = Protector-Activo; 'tipo=' + $p.GetType().Name",
  ].join('\n') + '\n')
  assert.match(out[0], /^ev=\[(|4800|4802)\]$/)
  assert.strictEqual(out[1], 'tipo=String')
})

test('Anota-Uso: si un ciclo no llega al latido, el bloqueo no se reclasifica (manual no pasa a protector)', { skip: !PS && 'sin PowerShell' }, () => {
  const fns = ['Umbral-Bloqueo', 'Motivo-Bloqueo', 'Anota-Uso'].map(funcion).join('')
  const out = correr(fns + FALSOS + [
    '$script:sinUso = 20',
    "Anota-Uso $false ([datetime]'2026-12-05 16:09:30')",
    '$script:sinUso = 4',
    "Anota-Uso $true ([datetime]'2026-12-05 16:10:00')",
    '$script:motivoBloqueo',
    '$script:sinUso = 900',
    "Anota-Uso $true ([datetime]'2026-12-05 16:25:00')",
    '$script:motivoBloqueo',
    // Al desbloquear se rearma y el próximo bloqueo se clasifica de nuevo.
    '$script:sinUso = 1',
    "Anota-Uso $false ([datetime]'2026-12-07 07:30:00')",
    '$script:sinUso = 400',
    "Anota-Uso $true ([datetime]'2026-12-07 07:37:00')",
    '$script:motivoBloqueo',
  ].join('\n') + '\n')
  assert.deepStrictEqual(out, ['motivo=manual(inact=4s,previa=50s)', 'motivo=manual(inact=4s,previa=50s)', 'motivo=protector(inact=400s,previa=421s)'])
})
