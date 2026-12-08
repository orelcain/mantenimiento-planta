# Vigilante del lector SAP (s1.0), con la misma lógica de vigilancia que el del espejo pero nombres propios. Lo corre la tarea «Lector SAP»
# cada 5 minutos, oculta y con el usuario de Windows que inició sesión (el lector necesita su escritorio y su DPAPI).
# Cada vuelta hace UNA cosa y sale:
#   1. REVOCADA (la app detuvo el lector): borra la tarea y no arranca nada.
#   2. Hay una versión nueva ya bajada y verificada: la pone en marcha y guarda la anterior.
#   3. Una versión recién puesta no late en 15 min: vuelve a la anterior y no la vuelve a bajar.
#   4. El lector no corre: lo arranca. Corre pero no late hace 20 min: lo detiene (solo por su PID) y lo arranca.
# Nunca toca el lector del espejo de Matrix, ni su carpeta, ni su tarea, ni su mutex. Todo va a <dir>\vigilante.log.
$ErrorActionPreference = 'Continue'
$dir = Join-Path $env:LOCALAPPDATA 'lector-sap'
if ($env:SAPLECTOR_DIR) { $dir = $env:SAPLECTOR_DIR }
$TAREA = 'Lector SAP'
if ($env:SAPLECTOR_TAREA) { $TAREA = $env:SAPLECTOR_TAREA }
$MIN_SIN_LATIDO = 20
if ($env:SAPLECTOR_MIN_SIN_LATIDO) { $MIN_SIN_LATIDO = [double]$env:SAPLECTOR_MIN_SIN_LATIDO }
$MIN_PRUEBA = 15
if ($env:SAPLECTOR_MIN_PRUEBA) { $MIN_PRUEBA = [double]$env:SAPLECTOR_MIN_PRUEBA }
$MUTEX = 'Local\SapLectorLector'
if ($env:SAPLECTOR_MUTEX) { $MUTEX = $env:SAPLECTOR_MUTEX }
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$lector = Join-Path $dir 'lector-sap.ps1'
$anterior = Join-Path $dir 'lector-anterior.ps1'
$nuevo = Join-Path $dir 'lector-nuevo.ps1'
$nuevoInfo = Join-Path $dir 'nuevo.json'
$cambio = Join-Path $dir 'cambio.json'
$latido = Join-Path $dir 'latido.txt'
$archivoPid = Join-Path $dir 'lector.pid'
$revocada = Join-Path $dir 'REVOCADA'
$rechazadas = Join-Path $dir 'rechazadas.txt'
$actualiz = Join-Path $dir 'actualiz.txt'
$archivoLog = Join-Path $dir 'vigilante.log'

function VLog([string]$m) {
  try {
    if ((Test-Path -LiteralPath $archivoLog) -and (Get-Item -LiteralPath $archivoLog).Length -ge 256KB) {
      Move-Item -LiteralPath $archivoLog -Destination ($archivoLog + '.1') -Force
    }
    [IO.File]::AppendAllText($archivoLog, ('{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $m) + "`r`n", $UTF8)
  } catch { }
}

function Lector-Vivo {
  try { $m = [System.Threading.Mutex]::OpenExisting($MUTEX); $m.Dispose(); return $true } catch { return $false }
}

function Sha256-Archivo([string]$ruta) {
  $h = [Security.Cryptography.SHA256]::Create()
  try { return (-join ($h.ComputeHash([IO.File]::ReadAllBytes($ruta)) | ForEach-Object { $_.ToString('x2') })) } finally { $h.Dispose() }
}

# Fecha y versión del último latido local ($null si no hay).
function Lee-Latido {
  try {
    $t = ([IO.File]::ReadAllText($latido)).Trim().Split(' ')
    return @{ fecha = [datetime]::Parse($t[0]); version = [string]$t[1]; tipo = [string]$t[2] }
  } catch { return $null }
}

# Detiene SOLO el proceso del lector: el PID de lector.pid y solo si su línea de comandos es la del lector.
function Detiene-Lector {
  try {
    $p = [int]([IO.File]::ReadAllText($archivoPid)).Trim()
    $proc = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $p) -ErrorAction Stop
    if ($proc -and ([string]$proc.CommandLine) -like ('*' + $lector + '*')) {
      Stop-Process -Id $p -Force -ErrorAction Stop
      VLog ('Lector detenido (PID ' + $p + ').')
      Start-Sleep -Seconds 2
      return $true
    }
    VLog ('PID ' + $p + ' no es el lector: no se toca.')
  } catch { VLog ('No se pudo detener el lector: ' + $_.Exception.Message) }
  return $false
}

function Arranca-Lector {
  if (-not (Test-Path -LiteralPath $lector)) { VLog 'No está lector-sap.ps1: no hay nada que arrancar.'; return }
  $ps = 'powershell.exe'
  if ($env:SAPLECTOR_POWERSHELL) { $ps = $env:SAPLECTOR_POWERSHELL }
  Start-Process $ps -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + $lector + '"') | Out-Null
  VLog 'Lector arrancado (oculto).'
}

New-Item -ItemType Directory -Force -Path $dir | Out-Null
# Un solo vigilante a la vez (dos disparos juntos podrían pisar lector-anterior.ps1).
$nuevoVig = $false
$mxVig = New-Object System.Threading.Mutex -ArgumentList @($false, ($MUTEX + 'Vigilante'), ([ref]$nuevoVig))
if (-not $nuevoVig) { VLog 'Otro vigilante está trabajando: este sale.'; exit 0 }

# 1) Detenido desde la app: la tarea se borra sola.
if (Test-Path -LiteralPath $revocada) {
  try { Unregister-ScheduledTask -TaskName $TAREA -Confirm:$false -ErrorAction Stop; VLog 'REVOCADA: tarea programada borrada.' }
  catch { VLog ('REVOCADA: no se pudo borrar la tarea: ' + $_.Exception.Message) }
  exit 0
}

$vivo = Lector-Vivo

# 2) Versión nueva bajada y verificada por el lector: se pone en marcha cuando el lector ya salió.
if ((Test-Path -LiteralPath $nuevo) -and (Test-Path -LiteralPath $nuevoInfo) -and -not $vivo) {
  $info = $null
  try { $info = ConvertFrom-Json ([IO.File]::ReadAllText($nuevoInfo)) } catch { }
  $sha = ''
  if ($info) { $sha = ([string]$info.sha256).ToLower() }
  if (-not $info -or (Sha256-Archivo $nuevo) -ne $sha) {
    VLog 'lector-nuevo.ps1 no coincide con su sha256: se descarta.'
    Remove-Item -LiteralPath $nuevo, $nuevoInfo -Force -ErrorAction SilentlyContinue
  } else {
    try {
      Copy-Item -LiteralPath $lector -Destination $anterior -Force -ErrorAction Stop
      Move-Item -LiteralPath $nuevo -Destination $lector -Force -ErrorAction Stop
    } catch {
      # Sin cambio a medias: si la nueva no quedó entera, vuelve la actual y se reintenta en la próxima vuelta.
      VLog ('No se pudo poner la versión nueva: ' + $_.Exception.Message)
      if ((Test-Path -LiteralPath $anterior) -and -not (Test-Path -LiteralPath $nuevo)) { Copy-Item -LiteralPath $anterior -Destination $lector -Force -ErrorAction SilentlyContinue }
      Arranca-Lector
      exit 0
    }
    Remove-Item -LiteralPath $nuevoInfo -Force -ErrorAction SilentlyContinue
    $c = @{ desde = (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz'); version = [string]$info.version; sha256 = $sha }
    [IO.File]::WriteAllText($cambio, (ConvertTo-Json -InputObject $c -Compress), $UTF8)
    [IO.File]::WriteAllText($actualiz, ('puesta ' + [string]$info.version), $UTF8)
    VLog ('Versión ' + [string]$info.version + ' puesta en marcha; la anterior queda en lector-anterior.ps1.')
    Arranca-Lector
    exit 0
  }
}

# 3) Período de prueba de una versión recién puesta.
if (Test-Path -LiteralPath $cambio) {
  $c = $null
  try { $c = ConvertFrom-Json ([IO.File]::ReadAllText($cambio)) } catch { }
  $lat = Lee-Latido
  $desde = $null
  if ($c) { try { $desde = [datetime]::Parse([string]$c.desde) } catch { } }
  if (-not $c -or -not $desde) {
    Remove-Item -LiteralPath $cambio -Force -ErrorAction SilentlyContinue
  } elseif ($lat -and $lat.version -eq [string]$c.version -and $lat.tipo -eq 'ciclo' -and $lat.fecha -gt $desde) {
    Remove-Item -LiteralPath $cambio -Force -ErrorAction SilentlyContinue
    [IO.File]::WriteAllText($actualiz, ('confirmada ' + [string]$c.version), $UTF8)
    VLog ('Versión ' + [string]$c.version + ' confirmada: completó un ciclo.')
  } elseif (((Get-Date) - $desde).TotalMinutes -ge $MIN_PRUEBA) {
    VLog ('Versión ' + [string]$c.version + ' no completó un ciclo en ' + $MIN_PRUEBA + ' min: vuelta a la anterior.')
    # Primero se detiene la versión nueva; si no se pudo, nada cambia y se reintenta en la próxima vuelta.
    if ($vivo -and -not (Detiene-Lector)) { VLog 'La versión nueva sigue corriendo: la vuelta atrás queda para la próxima vuelta.'; exit 0 }
    [IO.File]::AppendAllText($rechazadas, ([string]$c.sha256 + "`r`n"), $UTF8)
    if (Test-Path -LiteralPath $anterior) {
      try { Copy-Item -LiteralPath $anterior -Destination $lector -Force -ErrorAction Stop }
      catch { VLog ('No se pudo devolver la versión anterior: ' + $_.Exception.Message + '. Se reintenta.'); exit 0 }
    }
    Remove-Item -LiteralPath $cambio -Force -ErrorAction SilentlyContinue
    [IO.File]::WriteAllText($actualiz, ('revertida ' + [string]$c.version), $UTF8)
    Arranca-Lector
    exit 0
  } else {
    if (-not $vivo) { Arranca-Lector }
    exit 0
  }
}

# 4) Sano: corre y latió hace poco. Si no corre, se arranca; si corre sin latir, se reinicia.
if (-not $vivo) {
  VLog 'El lector no corre.'
  Arranca-Lector
  exit 0
}
$lat = Lee-Latido
if (-not $lat -or ((Get-Date) - $lat.fecha).TotalMinutes -ge $MIN_SIN_LATIDO) {
  VLog ('El lector corre pero no late hace ' + $MIN_SIN_LATIDO + ' min o más: se reinicia.')
  if (Detiene-Lector) { Arranca-Lector }
}
exit 0
