& {
  # Instalador del lector SAP (s1.0). Pegar TODO en PowerShell y Enter. Un solo pegado.
  # Este bloque lo genera armar-instalador-sap.mjs: no editar a mano; editar lector-sap.ps1 o vigilante-sap.ps1 y regenerar.
  # Trae un código de alta de UN solo uso que vence en 25 min: al canjearlo, la función entrega la llave y el
  # código ya no sirve. La llave se guarda cifrada (DPAPI) y nunca se muestra.
  $ErrorActionPreference = 'Stop'
  $UTF8 = New-Object System.Text.UTF8Encoding($false)
  if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
    throw 'Este PowerShell no está en FullLanguage. Ábrelo normal (sin modo restringido) y vuelve a pegar.'
  }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $ALTA = '@@ALTA@@'
  $URL_ALTA = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/sapLectorIngesta'
  $TAREA = 'Lector SAP'
  $MUTEX = 'Local\SapLectorLector'
  $dir = Join-Path $env:LOCALAPPDATA 'lector-sap'
  $archivoLlave = Join-Path $dir 'llave.dat'
  $archivoDetener = Join-Path $dir 'DETENER'
  $vbs = Join-Path $dir 'vigilante.vbs'
  $vigilante = Join-Path $dir 'vigilante-sap.ps1'
  $equipo = ([string]$env:COMPUTERNAME) -replace '[^A-Za-z0-9_-]', ''
  if ($equipo.Length -gt 40) { $equipo = $equipo.Substring(0, 40) }
  if (-not $equipo) { $equipo = 'PC' }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  function Lector-Vivo {
    try { $m = [System.Threading.Mutex]::OpenExisting($MUTEX); $m.Dispose(); return $true }
    catch { return $false }
  }

  # Saca del historial de PowerShell las líneas con el código (aunque ya no sirva, no se deja escrito).
  function Limpia-Historial {
    try {
      $ruta = (Get-PSReadLineOption).HistorySavePath
      if ($ruta -and (Test-Path -LiteralPath $ruta)) {
        $lineas = [IO.File]::ReadAllLines($ruta)
        $quedan = @($lineas | Where-Object { $_ -notlike ('*' + $ALTA + '*') })
        if ($quedan.Count -ne $lineas.Count) { [IO.File]::WriteAllLines($ruta, [string[]]$quedan, $UTF8) }
      }
    } catch { }
    try { [Microsoft.PowerShell.PSConsoleReadLine]::ClearHistory() } catch { }
    try { Clear-History } catch { }
  }

  try {
    # 1) La llave: se canjea el código de un solo uso. Sin código válido se conserva la llave guardada.
    if ($ALTA -match '^[A-Za-z0-9_-]{43}$') {
      $cuerpo = ConvertTo-Json -InputObject @{ v = 1; alta = $ALTA; equipo = $equipo } -Compress
      $code = -1
      $resp = $null
      try {
        $r = Invoke-WebRequest -Uri $URL_ALTA -Method Post -ContentType 'application/json; charset=utf-8' -Body ($UTF8.GetBytes($cuerpo)) -UseBasicParsing -TimeoutSec 60
        $code = [int]$r.StatusCode
        $resp = ConvertFrom-Json ([string]$r.Content)
      } catch {
        if ($_.Exception.Response) { try { $code = [int]$_.Exception.Response.StatusCode } catch { } }
      }
      if ($code -ne 200 -or -not $resp -or ([string]$resp.llave) -notmatch '^[A-Za-z0-9_-]{43}$') {
        if ($code -eq 401 -or $code -eq 403) { throw 'El código del instalador ya se usó o venció (dura 25 min). Copia el instalador otra vez desde la app y pégalo.' }
        throw ('No se pudo canjear el código (HTTP ' + $code + '). Revisa la conexión a internet y vuelve a pegar.')
      }
      $ss = ConvertTo-SecureString ([string]$resp.llave) -AsPlainText -Force
      $resp = $null
      [IO.File]::WriteAllText($archivoLlave, (ConvertFrom-SecureString $ss), $UTF8)
      Write-Output 'Llave nueva recibida y guardada cifrada (DPAPI de este usuario).'
    } elseif (Test-Path -LiteralPath $archivoLlave) {
      Write-Output 'Este instalador no trae código: se conserva la llave guardada.'
    } else {
      throw 'Este instalador no trae código de alta y no hay llave guardada. Cópialo desde la app (botón «Copiar instalador»).'
    }

    # 2) Recién con la llave asegurada se detiene lo anterior de ESTE lector (un código vencido no deja la planta sin lector).
    # Primero la tarea (para que no lo vuelva a arrancar), después el lector. Si sigue en un ciclo, se instala
    # igual: el archivo DETENER lo hace salir al terminar ese ciclo y la tarea nueva arranca el lector nuevo.
    $esperaViejo = $false
    try { Unregister-ScheduledTask -TaskName $TAREA -Confirm:$false -ErrorAction Stop; Write-Output 'Tarea anterior quitada.' } catch { }
    if (Lector-Vivo) {
      New-Item -ItemType File -Force -Path $archivoDetener | Out-Null
      $fin = (Get-Date).AddSeconds(20)
      while ((Lector-Vivo) -and (Get-Date) -lt $fin) { Start-Sleep -Milliseconds 500 }
      if (Lector-Vivo) { $esperaViejo = $true; Write-Output 'El lector anterior está en un ciclo: sale al terminarlo y el nuevo arranca solo.' }
      else { Write-Output 'Lector anterior detenido.' }
    }
    if (-not $esperaViejo) { Remove-Item -LiteralPath $archivoDetener -ErrorAction SilentlyContinue }

    # 3) El lector y el vigilante: una sola fuente cada uno, incrustada aquí (con BOM UTF-8 para PowerShell 5.1).
    $lectorTexto = @'
@@LECTOR@@
'@
    $vigilanteTexto = @'
@@VIGILANTE@@
'@
    $BOM = New-Object System.Text.UTF8Encoding($true)
    [IO.File]::WriteAllText((Join-Path $dir 'lector-sap.ps1'), $lectorTexto, $BOM)
    [IO.File]::WriteAllText($vigilante, $vigilanteTexto, $BOM)
    # Instalación limpia: sin versiones a medio poner ni marcas de una llave vieja.
    foreach ($a in 'lector-nuevo.ps1', 'nuevo.json', 'cambio.json', 'REVOCADA', 'actualiz.txt') {
      Remove-Item -LiteralPath (Join-Path $dir $a) -Force -ErrorAction SilentlyContinue
    }
    Write-Output 'Lector y vigilante escritos en la carpeta del lector SAP.'

    # 4) Arranque solo: tarea del usuario de Windows, oculta, cada 5 min (el vigilante arranca o repara el lector).
    $wshApagado = $false
    foreach ($raiz in 'HKCU:', 'HKLM:') {
      try { if ((Get-ItemProperty -Path ($raiz + '\Software\Microsoft\Windows Script Host\Settings') -Name Enabled -ErrorAction Stop).Enabled -eq 0) { $wshApagado = $true } } catch { }
    }
    $lineaPs = 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $vigilante + '"'
    [IO.File]::WriteAllText($vbs, ('CreateObject("WScript.Shell").Run "' + $lineaPs.Replace('"', '""') + '", 0, True'), $UTF8)
    if ($wshApagado) {
      $accion = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $vigilante + '"')
      Write-Output 'OJO: Windows Script Host está apagado en este PC; la tarea usa PowerShell directo y puede asomar una ventana un instante.'
    } else {
      $accion = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument ('//B //Nologo "' + $vbs + '"')
    }
    $quien = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
    $conf = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 3) -Hidden
    $cada5 = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5) -RepetitionDuration (New-TimeSpan -Days 3650)
    $alEntrar = New-ScheduledTaskTrigger -AtLogOn -User ([Security.Principal.WindowsIdentity]::GetCurrent().Name)
    $modoTarea = 'no'
    try {
      Register-ScheduledTask -TaskName $TAREA -Action $accion -Trigger @($cada5, $alEntrar) -Principal $quien -Settings $conf -Description 'Lector SAP de la PWA de Mantención: lo arranca y lo repara. Se borra solo si la app lo detiene.' -Force -ErrorAction Stop | Out-Null
      $modoTarea = 'cada 5 min y al iniciar sesión'
    } catch {
      try {
        Register-ScheduledTask -TaskName $TAREA -Action $accion -Trigger $cada5 -Principal $quien -Settings $conf -Description 'Lector SAP de la PWA de Mantención: lo arranca y lo repara. Se borra solo si la app lo detiene.' -Force -ErrorAction Stop | Out-Null
        $modoTarea = 'cada 5 min'
      } catch { Write-Output ('OJO: Windows no dejó crear la tarea programada: ' + $_.Exception.Message) }
    }
    if ($modoTarea -ne 'no') { Write-Output ('Tarea «' + $TAREA + '» creada (' + $modoTarea + ').') }

    # 5) Arranque inmediato del lector, oculto.
    if ($esperaViejo) {
      Write-Output 'El lector nuevo lo arranca la tarea cuando el anterior termine su ciclo (hasta 15 min).'
    } else {
      Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $dir 'lector-sap.ps1') + '"') | Out-Null
      Start-Sleep -Seconds 5
      if (Lector-Vivo) { Write-Output 'Lector en marcha (oculto).' }
      else { Write-Output 'OJO: no se ve el lector en marcha. Revisa el log antes de dar por instalado.' }
    }

    # 6) Resumen.
    Write-Output ''
    Write-Output ('Dónde queda: ' + $dir)
    Write-Output ('Logs: ' + (Join-Path $dir 'lector.log') + ' y vigilante.log')
    Write-Output 'Cómo se detiene: botón «Detener lector» de la app (revoca la llave y la tarea se borra sola).'
    if ($modoTarea -ne 'no') { Write-Output 'Arranca solo al iniciar sesión y se repara solo si se cae. Las versiones nuevas llegan solas cuando un admin las publica.' }
    else { Write-Output 'Sin tarea programada: tras reiniciar el PC hay que volver a pegar un instalador nuevo.' }
  } finally {
    Limpia-Historial
  }
}
