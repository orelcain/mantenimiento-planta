/**
 * Instalador del lector SAP (s1.0) que la PWA copia desde /admin/sap: trae un código de alta de un solo uso, deja el
 * lector oculto con una tarea programada que lo arranca y lo repara, y canjea el alta contra sapLectorIngesta.
 * Instalador propio: no toca la carpeta, la tarea, los procesos ni la función del lector del espejo de Matrix.
 * Fuente: functions/sap/armar-instalador-sap.mjs (plantilla instalar-lector-sap.plantilla.ps1 + lector-sap.ps1 + vigilante-sap.ps1).
 * Si una pieza cambia, regenerar con: node functions/sap/armar-instalador-sap.mjs; no editarlo a mano.
 */
export const INSTALADOR_SAP_LISTO = true

export const INSTALAR_LECTOR_SAP_PS1 = `& {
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
  $MUTEX = 'Local\\SapLectorLector'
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
# Lector SAP s1.0: puente entre la PWA de Mantención y SAP GUI de un PC de planta. Fork mínimo del lector del espejo de
# Matrix (functions/espejo/lector-espejo.ps1): misma plomería (llave DPAPI, latido, actualización verificada por sha256,
# instancia única, log con rotación) y NADA de Matrix (ni UI Automation, ni fechas, ni huecos, ni Puerta 0).
# Corre OCULTO, en una sola instancia.
#
# Qué hace: late cada 60 s (con SAP GUI abierto en la misma sesión de Windows) o cada 300 s (sin él) contra la Cloud
# Function sapLectorIngesta. Si la función devuelve un pedido SAP, lanza el script de solo lectura sap-reconocer.vbs
# (incrustado más abajo) como hijo OCULTO con tope de 180 s, y envía su resultado (JSON) de vuelta.
# Reglas del .vbs (cabecera de sap-reconocer.vbs; ninguna se relaja sin OK de Orel):
#  1. Solo se adjunta a un SAP GUI YA abierto y con sesión iniciada por la persona. Nunca abre SAP Logon ni una conexión,
#     nunca escribe usuario ni clave, nunca lee un campo de clave.
#  2. Nunca navega en una ventana de la persona: crea su PROPIA ventana (modo nuevo), trabaja ahí y la cierra.
#  3. Solo abre transacciones del catálogo incrustado (visualizar / listar). El pedido trae una accion enumerada.
#  4. No pulsa Ejecutar, Grabar ni ningún botón: abre la pantalla, la lee y vuelve con /n.
#  5. Solo abre las de prioridad 1.
#  6. Ante una ventana emergente: guarda su texto, la cancela (F12) y se detiene.
#  7. No toca el registro ni las opciones de seguridad de SAP GUI.
#  8. Deja un JSON en /salida y nada más. Sin MsgBox, sin ventanas propias.
# Reglas del lector:
#  · El pedido vale 10 min (lo impone la función). Cada pedido se atiende UNA vez: se marca como atendido ANTES de
#    lanzar, aunque el lanzamiento falle.
#  · El hijo corre oculto (Start-Process -WindowStyle Hidden), con tope de tiempo y salida/error a archivos.
#  · Se cierra solo SU PID, y solo si sigue siendo cscript.exe. Nunca se mata por nombre.
#  · El .vbs viaja dentro de este archivo (lo cubre el sha256 de la actualización). Lo regenera incrustar.cjs.
#  · Sin ventanas: todo va al log (lector.log). Sin escritura a consola.

$VERSION = 's1.0'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

# ---- Parámetros ----
$URL_CONTRATO = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/sapLectorIngesta'
$url = $URL_CONTRATO
if ($env:SAPLECTOR_URL) { $url = $env:SAPLECTOR_URL }
$cada = 300
if ($env:SAPLECTOR_CADA) { $cada = [double]$env:SAPLECTOR_CADA }
$dir = ''
if ($env:SAPLECTOR_DIR) { $dir = $env:SAPLECTOR_DIR } else { $dir = Join-Path ([string]$env:LOCALAPPDATA) 'lector-sap' }
$equipo = ([string]$env:COMPUTERNAME) -replace '[^A-Za-z0-9_-]', ''
if ($env:SAPLECTOR_EQUIPO) { $equipo = ([string]$env:SAPLECTOR_EQUIPO) -replace '[^A-Za-z0-9_-]', '' }
if ($equipo.Length -gt 40) { $equipo = $equipo.Substring(0, 40) }
if (-not $equipo) { $equipo = 'PC' }
$TAREA = 'Lector SAP'
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$script:llave = ''
$LIMITE_LOG = 1MB
# Tiempos del hijo y de la espera (s).
$SAP_TOPE_CORRIDA_SEG = 180
$SAP_CIERRE_ESPERA_SEG = 5
$SAP_REVISA_SEG = 5
$SAP_ESPERA_CON_SAP = 60
$SAP_RESULTADO_MAX = 350KB
# La función rechaza cuerpos de más de 512 KB y json de más de 480.000: se mide también ya escapado.
$SAP_ENVIO_MAX = 500KB
$SAP_CONSOLA_MAX = 400
$SAP_FALLOS_MAX = 3
$SAP_LOG_LINEAS = 30
$SAP_CAMPO_MAX = 200

$archivoLog = Join-Path $dir 'lector.log'
$archivoLlave = Join-Path $dir 'llave.dat'
$archivoLatido = Join-Path $dir 'latido.txt'
$archivoPid = Join-Path $dir 'lector.pid'
$archivoDetener = Join-Path $dir 'DETENER'
$archivoRevocada = Join-Path $dir 'REVOCADA'
$archivoNuevo = Join-Path $dir 'lector-nuevo.ps1'
$archivoNuevoInfo = Join-Path $dir 'nuevo.json'
$archivoRechazadas = Join-Path $dir 'rechazadas.txt'
# Carpeta del pedido SAP: corrida en curso, resultado del hijo, último pedido atendido, el .vbs y la salida del hijo.
$sapDir = Join-Path $dir 'sap'
$archivoCorrida = Join-Path $sapDir 'corrida.json'
$archivoResultado = Join-Path $sapDir 'resultado.json'
$archivoAtendido = Join-Path $sapDir 'atendido.txt'
$archivoVbs = Join-Path $sapDir 'sap-reconocer.vbs'
$archivoSalida = Join-Path $sapDir 'salida.txt'
$archivoError = Join-Path $sapDir 'error.txt'
# Estado en memoria del lector (lo que dice la última respuesta del latido).
$script:sapAbierto = $false
$script:sapPedido = ''
$script:sapAccion = ''
$script:sapTcode = ''
$script:sapUltimo = ''
$script:sapFallos = 0
$script:sapFalloEn = $null
$script:latidoEn = $null
$script:actualizar = $null
$script:actualiz = ''
# El .vbs de solo lectura, incrustado como arreglo de líneas (lo regenera functions/sap/incrustar.cjs; no editar a mano).
# <sap-reconocer.vbs>
$SAP_VBS = @(
'Option Explicit'
''' sap-reconocer.vbs - reconocimiento de SAP GUI para la PWA de Mantencion. SOLO LECTURA.'
''' ASCII puro a proposito (sin tildes): el lector lo escribe a disco y cscript lo lee igual con cualquier codificacion.'
''' Lo lanza el lector SAP, oculto y con tope de tiempo, cuando un administrador lo pide desde la PWA.'
''''
''' Reglas (ninguna se relaja sin OK de Orel):'
'''  1. Solo se adjunta a un SAP GUI YA abierto y con sesion iniciada por la persona. Nunca abre SAP Logon, nunca abre'
'''     una conexion, nunca escribe usuario ni clave, nunca lee un campo de clave.'
'''  2. Nunca navega en una ventana de la persona: crea su PROPIA ventana (modo nuevo), trabaja ahi y la cierra.'
'''     Si no puede crearla, no hace nada mas.'
'''  3. Solo abre transacciones del catalogo incrustado (visualizar / listar). El pedido trae una accion enumerada;'
'''     un codigo de transaccion que no este en el catalogo se rechaza.'
'''  4. No pulsa Ejecutar, Grabar ni ningun boton: abre la pantalla, la lee y vuelve con /n.'
'''  5. Solo abre las de prioridad 1 (cada rechazo queda como fallo de autorizacion en la cuenta).'
'''  6. Ante una ventana emergente: guarda su texto, la cancela (F12) y se detiene.'
'''  7. No toca el registro ni las opciones de seguridad de SAP GUI: el aviso "un script intenta acceder" es el'
'''     consentimiento local. Si el servidor tiene el scripting apagado, lo informa y termina: no se evade.'
'''  8. Deja un JSON en /salida y nada mas. Sin MsgBox, sin ventanas propias.'
''''
''' Uso: cscript //nologo //T:150 sap-reconocer.vbs /accion:pasivo|adjuntar|pantalla /salida:<archivo> [/tcode:XXXX]'
''' Sin //B a proposito: con //B el error de ejecucion se calla; sin el queda en la salida del hijo (cscript sale con 0 en ambos casos).'
'''   pasivo   : no se adjunta. Dice si SAP GUI esta instalado y abierto, en que sesion de Windows y como esta el scripting.'
'''   adjuntar : sesiones, usuario, menu de usuario, SU56 y las transacciones de prioridad 1 (pantalla de seleccion).'
'''   pantalla : abre UNA transaccion del catalogo y vuelca su pantalla de seleccion con mas detalle.'
''
'Const VERSION_SAP = "s1.0"'
'Const TOPE_MENU_NODOS = 1200'
'Const TOPE_MENU_SEG = 45'
'Const TOPE_ARBOL_NODOS = 600'
'Const TOPE_ARBOL_SEG = 20'
'Const TOPE_OBJ = 70'
'Const TOPE_OBJ_GRANDE = 300'
'Const TOPE_OBJ_EMERGENTE = 30'
'Const TOPE_TXT = 60'
'Const ESPERA_SESION_SEG = 15'
'Const ESPERA_PANTALLA_SEG = 20'
'Const TOPE_TANTEO_SEG = 100'
''
'Dim gFso, gSh, gRx, gT0, gAccion, gSalida, gTcode, gDetenidoPor, gTxCasa, gVN, gVJ, gVTope, gBN, CATALOGO'
''
''' Catalogo incrustado, "TCODE|prioridad". Fuente: catalogo-transacciones.json (una prueba exige que coincidan).'
'CATALOGO = Array( _'
'  "MB52|1", "MB51|1", "MMBE|2", "MB25|2", "MB24|3", "MB5B|3", "MB5T|3", "MM03|2", _'
'  "MM60|2", "MD04|3", "ME2M|1", "ME2N|2", "ME2K|2", "ME2L|3", "ME5A|1", "ME23N|3", _'
'  "ME53N|3", "ME1M|3", "IW29|1", "IW39|1", "IW13|1", "IW3M|2", "IW69|2", "IW67|3", _'
'  "IW65|3", "IW49N|2", "IW47|2", "IW23|3", "IW33|3", "IH08|1", "IH06|2", "IH01|2", _'
'  "IH03|3", "IE03|2", "IL03|3", "IB03|1", "IB13|3", "CS03|3", "CS15|2", "IP16|2", _'
'  "IP24|1", "IP03|3", "IA09|3", "IK17|3", "IK07|3", "MCI7|2", "MCI5|3", "MCI8|2", _'
'  "MCJB|3", "KOB1|2", "KSB1|2", "S_ALR_87013611|3", "SE16N|1", "SE16|2", "SQ01|3", "SU53|2", _'
'  "SU56|1")'
''
'Principal'
''
'Sub Principal()'
'  Dim j'
'  Set gFso = CreateObject("Scripting.FileSystemObject")'
'  Set gSh = CreateObject("WScript.Shell")'
'  Set gRx = New RegExp'
'  gRx.Pattern = "[^\\x20\\x21\\x23-\\x5B\\x5D-\\x7E]"'
'  gT0 = Timer'
'  gDetenidoPor = ""'
'  gTxCasa = ""'
'  gAccion = LCase(Arg("accion", "pasivo"))'
'  gSalida = Arg("salida", "")'
'  gTcode = UCase(Arg("tcode", ""))'
'  If gSalida = "" Then WScript.Quit 2'
'  If gAccion <> "pasivo" And gAccion <> "adjuntar" And gAccion <> "pantalla" Then'
'    Escribe "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""error"":""accion-desconocida""}"'
'    WScript.Quit 2'
'  End If'
'  If gAccion = "pantalla" And PrioridadDe(gTcode) = 0 Then'
'    Escribe "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""accion"":""pantalla"",""error"":""tcode-fuera-de-catalogo""}"'
'    WScript.Quit 2'
'  End If'
'  j = "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""accion"":" & JS(gAccion)'
'  If gAccion = "pantalla" Then j = j & ",""tcode"":" & JS(gTcode)'
'  j = j & ",""inicio"":" & JS(Iso(Now)) & ",""pasivo"":" & Pasivo()'
'  If gAccion <> "pasivo" Then j = j & ",""adjunto"":" & Adjunta()'
'  j = j & ",""segundos"":" & Lapso(gT0) & "}"'
'  Escribe j'
'End Sub'
''
''' ---------- utilidades ----------'
''
'Function Arg(nombre, defecto)'
'  If WScript.Arguments.Named.Exists(nombre) Then'
'    Arg = WScript.Arguments.Named(nombre)'
'  Else'
'    Arg = defecto'
'  End If'
'End Function'
''
'Function Lapso(t)'
'  Dim d'
'  d = Timer - t'
'  If d < 0 Then d = d + 86400'
'  Lapso = CLng(Int(d))'
'End Function'
''
'Function Dos(n)'
'  Dos = Right("0" & n, 2)'
'End Function'
''
'Function Iso(d)'
'  Iso = Year(d) & "-" & Dos(Month(d)) & "-" & Dos(Day(d)) & "T" & Dos(Hour(d)) & ":" & Dos(Minute(d)) & ":" & Dos(Second(d))'
'End Function'
''
'Function Corta(s, n)'
'  Dim x'
'  x = s & ""'
'  If Len(x) > n Then x = Left(x, n)'
'  Corta = x'
'End Function'
''
''' Texto JSON. Todo lo que no es ASCII imprimible sale como \\uXXXX: el archivo queda en ASCII.'
'Function JS(v)'
'  Dim s, i, c, a, r'
'  s = ""'
'  On Error Resume Next '' real'
'  s = CStr(v & "")'
'  Err.Clear'
'  On Error GoTo 0'
'  If Len(s) > 400 Then s = Left(s, 400)'
'  If Not gRx.Test(s) Then'
'    JS = """" & s & """"'
'    Exit Function'
'  End If'
'  r = ""'
'  For i = 1 To Len(s)'
'    c = Mid(s, i, 1)'
'    a = AscW(c)'
'    If a < 0 Then a = a + 65536'
'    If a = 34 Then'
'      r = r & "\\"""'
'    ElseIf a = 92 Then'
'      r = r & "\\\\"'
'    ElseIf a >= 32 And a <= 126 Then'
'      r = r & c'
'    Else'
'      r = r & "\\u" & Right("0000" & Hex(a), 4)'
'    End If'
'  Next'
'  JS = """" & r & """"'
'End Function'
''
'Function JB(b)'
'  If b Then JB = "true" Else JB = "false"'
'End Function'
''
'Function IdCorto(id)'
'  Dim p'
'  p = InStr(id, "/wnd[")'
'  If p > 0 Then IdCorto = Mid(id, p + 1) Else IdCorto = id'
'End Function'
''
'Function PrioridadDe(tcode)'
'  Dim i, partes'
'  PrioridadDe = 0'
'  If tcode = "" Then Exit Function'
'  For i = 0 To UBound(CATALOGO)'
'    partes = Split(CATALOGO(i), "|")'
'    If partes(0) = tcode Then'
'      PrioridadDe = CLng(partes(1))'
'      Exit Function'
'    End If'
'  Next'
'End Function'
''
'Sub Escribe(j)'
'  Dim f, tmp'
'  tmp = gSalida & ".tmp"'
'  Set f = gFso.CreateTextFile(tmp, True, False)'
'  f.Write j'
'  f.Close'
'  If gFso.FileExists(gSalida) Then gFso.DeleteFile gSalida, True'
'  gFso.MoveFile tmp, gSalida'
'End Sub'
''
'Function Reg(clave)'
'  Dim v'
'  Reg = ""'
'  On Error Resume Next '' real'
'  v = gSh.RegRead(clave)'
'  If Err.Number = 0 Then Reg = CStr(v)'
'  Err.Clear'
'End Function'
''
'Function Arquitectura()'
'  Arquitectura = gSh.Environment("Process")("PROCESSOR_ARCHITECTURE")'
'End Function'
''
''' ---------- pasivo: no se adjunta a nada ----------'
''
'Function Pasivo()'
'  Dim wmi, p, procs, n, miSesion, usuario, dueno, dom, ruta, ver, nom, instalado, base, rutas, i'
'  procs = ""'
'  n = 0'
'  miSesion = -1'
'  instalado = ""'
'  On Error Resume Next '' real'
'  usuario = ""'
'  usuario = LCase(CreateObject("WScript.Network").UserName)'
'  Set wmi = Nothing'
'  Set wmi = GetObject("winmgmts:\\\\.\\root\\cimv2")'
'  If Not wmi Is Nothing Then'
'    For Each p In wmi.ExecQuery("SELECT Name,ProcessId,SessionId,ExecutablePath,CommandLine FROM Win32_Process WHERE Name=''saplogon.exe'' OR Name=''sapgui.exe'' OR Name=''saplgpad.exe'' OR Name=''cscript.exe'' OR Name=''wscript.exe''")'
'      nom = LCase(p.Name & "")'
'      If nom = "cscript.exe" Or nom = "wscript.exe" Then'
'        If InStr(1, p.CommandLine & "", WScript.ScriptName, vbTextCompare) > 0 Then miSesion = CLng(p.SessionId)'
'      Else'
'        dueno = ""'
'        dom = ""'
'        p.GetOwner dueno, dom'
'        ruta = p.ExecutablePath & ""'
'        ver = ""'
'        If ruta <> "" Then ver = gFso.GetFileVersion(ruta)'
'        If instalado = "" Then instalado = ruta'
'        If n > 0 Then procs = procs & ","'
'        procs = procs & "{""nombre"":" & JS(p.Name) & ",""pid"":" & CLng(p.ProcessId) & ",""sesionWin"":" & CLng(p.SessionId) & ",""version"":" & JS(ver) & ",""mismoUsuario"":" & JB(LCase(dueno & "") = usuario) & "}"'
'        n = n + 1'
'      End If'
'      Err.Clear'
'    Next'
'  End If'
'  Err.Clear'
'  If instalado = "" Then'
'    rutas = Array("C:\\Program Files (x86)\\SAP\\FrontEnd\\SAPgui\\saplogon.exe", "C:\\Program Files\\SAP\\FrontEnd\\SAPGUI\\saplogon.exe", "C:\\Program Files (x86)\\SAP\\FrontEnd\\SAPGUI\\saplogon.exe")'
'    For i = 0 To UBound(rutas)'
'      If instalado = "" Then'
'        If gFso.FileExists(rutas(i)) Then instalado = rutas(i)'
'      End If'
'    Next'
'  End If'
'  Err.Clear'
'  On Error GoTo 0'
'  base = "\\Software\\SAP\\SAPGUI Front\\SAP Frontend Server\\Security\\"'
'  Pasivo = "{""host"":" & JS(Arquitectura()) & ",""instalado"":" & JS(instalado) & ",""sesionWinLector"":" & miSesion & _'
'    ",""procesos"":[" & procs & "],""registro"":{" & _'
'    """UserScripting"":" & JS(Reg("HKCU" & base & "UserScripting")) & _'
'    ",""WarnOnAttach"":" & JS(Reg("HKCU" & base & "WarnOnAttach")) & _'
'    ",""WarnOnConnection"":" & JS(Reg("HKCU" & base & "WarnOnConnection")) & _'
'    ",""UserScriptingMaquina"":" & JS(Reg("HKLM\\SOFTWARE\\WOW6432Node\\SAP\\SAPGUI Front\\SAP Frontend Server\\Security\\UserScripting")) & _'
'    ",""UserScriptingMaquina64"":" & JS(Reg("HKLM\\SOFTWARE\\SAP\\SAPGUI Front\\SAP Frontend Server\\Security\\UserScripting")) & "}}"'
'End Function'
''
''' ---------- adjuntarse a un SAP GUI ya abierto ----------'
''
'Function ObtenApp(ByRef estado, ByRef detalle)'
'  Dim rot, app'
'  Set ObtenApp = Nothing'
'  Set rot = Nothing'
'  Set app = Nothing'
'  On Error Resume Next '' real'
'  Set rot = GetObject("SAPGUI")'
'  If Err.Number <> 0 Or rot Is Nothing Then'
'    estado = "sin-objeto"'
'    detalle = Err.Number & " " & Err.Description'
'    Err.Clear'
'    Exit Function'
'  End If'
'  Set app = rot.GetScriptingEngine'
'  If Err.Number <> 0 Or app Is Nothing Then'
'    estado = "sin-motor"'
'    detalle = Err.Number & " " & Err.Description'
'    Err.Clear'
'    Exit Function'
'  End If'
'  Set ObtenApp = app'
'End Function'
''
'Function InfoSesion(ses)'
'  Dim id, oc, inf, s'
'  On Error Resume Next'
'  id = ""'
'  id = ses.Id'
'  oc = False'
'  oc = ses.Busy'
'  s = "{""id"":" & JS(id) & ",""ocupada"":" & JB(oc)'
'  Set inf = Nothing'
'  Set inf = ses.Info'
'  If Not inf Is Nothing Then'
'    s = s & ",""sistema"":" & JS(inf.SystemName)'
'    s = s & ",""mandante"":" & JS(inf.Client)'
'    s = s & ",""usuario"":" & JS(inf.User)'
'    s = s & ",""idioma"":" & JS(inf.Language)'
'    s = s & ",""transaccion"":" & JS(inf.Transaction)'
'    s = s & ",""modo"":" & JS(inf.SessionNumber)'
'  End If'
'  Err.Clear'
'  InfoSesion = s & "}"'
'End Function'
''
'Function Adjunta()'
'  Dim app, estado, detalle, nCon, i, k, con, ses, cons, sesJ, apag, desc, nSes, ocupada, usr'
'  Dim base, conBase, propia, idPropia, menuJ, su56J, tantJ, partes, cerrada, hayApagado, haySesion'
'  estado = ""'
'  detalle = ""'
'  cons = ""'
'  hayApagado = False'
'  haySesion = False'
'  Set base = Nothing'
'  Set conBase = Nothing'
'  Set app = ObtenApp(estado, detalle)'
'  If app Is Nothing Then'
'    Adjunta = "{""estado"":" & JS(estado) & ",""detalle"":" & JS(detalle) & "}"'
'    Exit Function'
'  End If'
'  On Error Resume Next'
'  nCon = 0'
'  nCon = app.Children.Count'
'  For i = 0 To nCon - 1'
'    Set con = Nothing'
'    Set con = app.Children.ElementAt(CLng(i))'
'    If Not con Is Nothing Then'
'      apag = False'
'      apag = con.DisabledByServer'
'      desc = ""'
'      desc = con.Description'
'      nSes = 0'
'      nSes = con.Children.Count'
'      If apag Then hayApagado = True'
'      sesJ = ""'
'      For k = 0 To nSes - 1'
'        Set ses = Nothing'
'        Set ses = con.Children.ElementAt(CLng(k))'
'        If Not ses Is Nothing Then'
'          If sesJ <> "" Then sesJ = sesJ & ","'
'          sesJ = sesJ & InfoSesion(ses)'
'          usr = ""'
'          usr = ses.Info.User'
'          ocupada = True'
'          ocupada = ses.Busy'
'          If usr <> "" Then haySesion = True'
'          If base Is Nothing And Not apag And usr <> "" And Not ocupada Then'
'            Set base = ses'
'            Set conBase = con'
'          End If'
'        End If'
'        Err.Clear'
'      Next'
'      If cons <> "" Then cons = cons & ","'
'      cons = cons & "{""desc"":" & JS(desc) & ",""apagadoServidor"":" & JB(apag) & ",""sesiones"":[" & sesJ & "]}"'
'    End If'
'    Err.Clear'
'  Next'
'  On Error GoTo 0'
'  If base Is Nothing Then'
'    If nCon = 0 Then'
'      estado = "sin-conexion"'
'    ElseIf hayApagado And Not haySesion Then'
'      estado = "apagado-servidor"'
'    ElseIf Not haySesion Then'
'      estado = "sin-sesion-iniciada"'
'    Else'
'      estado = "sesiones-ocupadas"'
'    End If'
'    Adjunta = "{""estado"":" & JS(estado) & ",""detalle"":"""",""conexiones"":[" & cons & "]}"'
'    Exit Function'
'  End If'
'  Set propia = CreaPropia(conBase, base)'
'  If propia Is Nothing Then'
'    Adjunta = "{""estado"":""sin-sesion-propia"",""detalle"":""no se pudo abrir una ventana propia (tope de modos o SAP ocupado)"",""conexiones"":[" & cons & "]}"'
'    Exit Function'
'  End If'
'  idPropia = ""'
'  On Error Resume Next'
'  idPropia = propia.Id'
'  gTxCasa = propia.Info.Transaction'
'  Err.Clear'
'  On Error GoTo 0'
'  menuJ = "null"'
'  su56J = "null"'
'  tantJ = ""'
'  If gAccion = "adjuntar" Then'
'    menuJ = LeeMenu(propia)'
'    su56J = Tantea(propia, "SU56", TOPE_OBJ_GRANDE, True)'
'    For i = 0 To UBound(CATALOGO)'
'      partes = Split(CATALOGO(i), "|")'
'      '' cscript corta a los 150 s sin cerrar la ventana ni dejar resultado: se para antes.'
'      If gDetenidoPor = "" And Lapso(gT0) > TOPE_TANTEO_SEG Then gDetenidoPor = "tope de tiempo: faltaron transacciones por probar"'
'      If partes(1) = "1" And partes(0) <> "SU56" And gDetenidoPor = "" Then'
'        If tantJ <> "" Then tantJ = tantJ & ","'
'        tantJ = tantJ & Tantea(propia, partes(0), TOPE_OBJ, False)'
'      End If'
'    Next'
'  Else'
'    tantJ = Tantea(propia, gTcode, TOPE_OBJ_GRANDE, True)'
'  End If'
'  cerrada = CierraPropia(conBase, idPropia)'
'  Adjunta = "{""estado"":""ok"",""detalle"":"""",""conexiones"":[" & cons & "],""propia"":{""id"":" & JS(idPropia) & _'
'    ",""inicio"":" & JS(gTxCasa) & ",""cerrada"":" & JB(cerrada) & "},""menu"":" & menuJ & ",""su56"":" & su56J & _'
'    ",""tanteo"":[" & tantJ & "],""detenidoPor"":" & JS(gDetenidoPor) & "}"'
'End Function'
''
''' Ventana propia: un modo nuevo de la misma conexion. Devuelve Nothing si no aparece en ESPERA_SESION_SEG.'
'Function CreaPropia(con, base)'
'  Dim ids, i, n, s, t, id, nueva, nuevas, oc'
'  Set CreaPropia = Nothing'
'  Set ids = CreateObject("Scripting.Dictionary")'
'  On Error Resume Next'
'  n = 0'
'  n = con.Children.Count'
'  For i = 0 To n - 1'
'    id = ""'
'    id = con.Children.ElementAt(CLng(i)).Id'
'    If id <> "" Then ids(id) = 1'
'    Err.Clear'
'  Next'
'  Err.Clear'
'  base.CreateSession'
'  If Err.Number <> 0 Then'
'    Err.Clear'
'    Exit Function'
'  End If'
'  t = Timer'
'  Do'
'    WScript.Sleep 400'
'    Set nueva = Nothing'
'    nuevas = 0'
'    n = 0'
'    n = con.Children.Count'
'    For i = 0 To n - 1'
'      Set s = Nothing'
'      Set s = con.Children.ElementAt(CLng(i))'
'      If Not s Is Nothing Then'
'        id = ""'
'        id = s.Id'
'        If id <> "" And Not ids.Exists(id) Then'
'          nuevas = nuevas + 1'
'          oc = True'
'          oc = s.Busy'
'          If Not oc Then Set nueva = s'
'        End If'
'      End If'
'      Err.Clear'
'    Next'
'    '' Dos ventanas nuevas: una es de la persona y no se sabe cual. No se toca ninguna.'
'    If nuevas > 1 Then Exit Function'
'    If Not nueva Is Nothing Then'
'      Set CreaPropia = nueva'
'      Exit Function'
'    End If'
'  Loop While Lapso(t) < ESPERA_SESION_SEG'
'End Function'
''
'Function CierraPropia(con, id)'
'  Dim i, n, sigue, otro'
'  CierraPropia = False'
'  If id = "" Then Exit Function'
'  On Error Resume Next'
'  con.CloseSession id'
'  Err.Clear'
'  WScript.Sleep 500'
'  sigue = False'
'  n = 0'
'  n = con.Children.Count'
'  For i = 0 To n - 1'
'    otro = ""'
'    otro = con.Children.ElementAt(CLng(i)).Id'
'    If otro = id Then sigue = True'
'    Err.Clear'
'  Next'
'  CierraPropia = Not sigue'
'End Function'
''
'Sub EsperaLibre(ses)'
'  Dim t, oc'
'  t = Timer'
'  On Error Resume Next'
'  Do'
'    oc = False'
'    oc = ses.Busy'
'    Err.Clear'
'    If Not oc Then Exit Do'
'    WScript.Sleep 200'
'  Loop While Lapso(t) < ESPERA_PANTALLA_SEG'
'End Sub'
''
''' Vuelve a la pantalla inicial de la ventana propia con /n. True si quedo ahi.'
'Function AlInicio(ses)'
'  Dim tx'
'  AlInicio = False'
'  On Error Resume Next'
'  Err.Clear'
'  ses.findById("wnd[0]/tbar[0]/okcd").Text = "/n"'
'  '' Sin el comando escrito no se pulsa Intro: confirmaria lo que hubiera en pantalla.'
'  If Err.Number <> 0 Then'
'    Err.Clear'
'    Exit Function'
'  End If'
'  ses.findById("wnd[0]").sendVKey 0'
'  Err.Clear'
'  EsperaLibre ses'
'  tx = "?"'
'  tx = ses.Info.Transaction'
'  Err.Clear'
'  AlInicio = (UCase(tx) = UCase(gTxCasa))'
'End Function'
''
''' ---------- volcado generico de una pantalla ----------'
''
'Function Vuelca(raiz, tope)'
'  gVN = 0'
'  gVJ = ""'
'  gVTope = tope'
'  VuelcaRec raiz, 0'
'  Vuelca = "[" & gVJ & "]"'
'End Function'
''
'Sub VuelcaRec(o, nivel)'
'  Dim id, tp, tx, ch, st, n, i, esCont, h'
'  If gVN >= gVTope Or nivel > 12 Then Exit Sub'
'  On Error Resume Next'
'  id = ""'
'  id = o.Id'
'  tp = ""'
'  tp = o.Type'
'  tx = ""'
'  If tp <> "GuiPasswordField" Then tx = o.Text'
'  ch = False'
'  ch = o.Changeable'
'  st = ""'
'  If tp = "GuiShell" Then st = o.SubType'
'  Err.Clear'
'  If Left(tp, 3) = "Gui" Then tp = Mid(tp, 4)'
'  If gVN > 0 Then gVJ = gVJ & ","'
'  gVJ = gVJ & "{""i"":" & JS(IdCorto(id)) & ",""t"":" & JS(tp)'
'  If st <> "" Then gVJ = gVJ & ",""s"":" & JS(st)'
'  If tx <> "" Then gVJ = gVJ & ",""x"":" & JS(Corta(tx, TOPE_TXT))'
'  If ch Then gVJ = gVJ & ",""m"":1"'
'  gVJ = gVJ & "}"'
'  gVN = gVN + 1'
'  esCont = False'
'  esCont = o.ContainerType'
'  n = 0'
'  If esCont Then n = o.Children.Count'
'  Err.Clear'
'  For i = 0 To n - 1'
'    If gVN >= gVTope Then Exit For'
'    Set h = Nothing'
'    Set h = o.Children.ElementAt(CLng(i))'
'    If Not h Is Nothing Then VuelcaRec h, nivel + 1'
'    Err.Clear'
'  Next'
'End Sub'
''
''' Primer arbol (GuiShell de subtipo Tree) bajo un contenedor. gBN corta la busqueda en 400 objetos.'
'Function BuscaArbol(o, nivel)'
'  Dim tp, st, esCont, n, i, h, r'
'  Set BuscaArbol = Nothing'
'  gBN = gBN + 1'
'  If gBN > 400 Or nivel > 12 Then Exit Function'
'  On Error Resume Next'
'  tp = ""'
'  tp = o.Type'
'  If tp = "GuiShell" Then'
'    st = ""'
'    st = o.SubType'
'    If st = "Tree" Then'
'      Set BuscaArbol = o'
'      Exit Function'
'    End If'
'  End If'
'  esCont = False'
'  esCont = o.ContainerType'
'  n = 0'
'  If esCont Then n = o.Children.Count'
'  Err.Clear'
'  For i = 0 To n - 1'
'    Set h = Nothing'
'    Set h = o.Children.ElementAt(CLng(i))'
'    If Not h Is Nothing Then'
'      Set r = BuscaArbol(h, nivel + 1)'
'      If Not r Is Nothing Then'
'        Set BuscaArbol = r'
'        Exit Function'
'      End If'
'    End If'
'    Err.Clear'
'  Next'
'End Function'
''
''' Abre las carpetas del arbol (solo despliega, no ejecuta nada) y lista sus nodos. Devuelve un trozo de JSON.'
'Function LeeArbol(arbol, topeNodos, topeSeg)'
'  Dim exp, keys, n, i, k, t0, cambio, trunc, esCarp, j, x, niv, id, c, col, cols, pasadas'
'  Set exp = CreateObject("Scripting.Dictionary")'
'  t0 = Timer'
'  trunc = False'
'  pasadas = 0'
'  On Error Resume Next'
'  Do'
'    cambio = False'
'    pasadas = pasadas + 1'
'    Set keys = Nothing'
'    Set keys = arbol.GetAllNodeKeys'
'    n = 0'
'    If Not keys Is Nothing Then n = keys.Count'
'    For i = 0 To n - 1'
'      If n >= topeNodos Or Lapso(t0) > topeSeg Then'
'        trunc = True'
'        Exit For'
'      End If'
'      k = ""'
'      k = keys.ElementAt(CLng(i))'
'      If k <> "" Then'
'        If Not exp.Exists(k) Then'
'          esCarp = False'
'          esCarp = arbol.IsFolderExpandable(k)'
'          If Err.Number <> 0 Then'
'            Err.Clear'
'            esCarp = arbol.IsFolder(k)'
'          End If'
'          If esCarp Then'
'            exp.Add k, 1'
'            arbol.ExpandNode k'
'            cambio = True'
'          Else'
'            exp.Add k, 0'
'          End If'
'        End If'
'      End If'
'      Err.Clear'
'    Next'
'  Loop While cambio And Not trunc And pasadas < 15'
'  Set keys = Nothing'
'  Set keys = arbol.GetAllNodeKeys'
'  n = 0'
'  If Not keys Is Nothing Then n = keys.Count'
'  col = ""'
'  j = ""'
'  c = 0'
'  For i = 0 To n - 1'
'    If c >= topeNodos Then'
'      trunc = True'
'      Exit For'
'    End If'
'    k = ""'
'    k = keys.ElementAt(CLng(i))'
'    x = ""'
'    x = arbol.GetNodeTextByKey(k)'
'    If x = "" Then'
'      If col = "" Then'
'        Set cols = Nothing'
'        Set cols = arbol.GetColumnNames'
'        If Not cols Is Nothing Then'
'          If cols.Count > 0 Then col = cols.ElementAt(0)'
'        End If'
'        If col = "" Then col = "-"'
'      End If'
'      If col <> "-" Then x = arbol.GetItemText(k, col)'
'    End If'
'    niv = 0'
'    niv = arbol.GetHierarchyLevel(k)'
'    esCarp = 0'
'    If exp.Exists(k) Then esCarp = exp(k)'
'    If c > 0 Then j = j & ","'
'    j = j & "{""k"":" & JS(k) & ",""n"":" & CLng(niv) & ",""c"":" & CLng(esCarp) & ",""x"":" & JS(Corta(x, 80)) & "}"'
'    c = c + 1'
'    Err.Clear'
'  Next'
'  id = ""'
'  id = arbol.Id'
'  Err.Clear'
'  LeeArbol = """id"":" & JS(IdCorto(id)) & ",""nodos"":[" & j & "],""truncado"":" & JB(trunc) & ",""pasadas"":" & pasadas'
'End Function'
''
''' Menu de la pantalla inicial (menu de usuario y favoritos). Con "nombres tecnicos" activado trae el codigo.'
'Function LeeMenu(ses)'
'  Dim usr, arbol, t0'
'  t0 = Timer'
'  Set usr = Nothing'
'  On Error Resume Next'
'  Set usr = ses.findById("wnd[0]/usr")'
'  Err.Clear'
'  On Error GoTo 0'
'  If usr Is Nothing Then'
'    LeeMenu = "{""estado"":""sin-pantalla""}"'
'    Exit Function'
'  End If'
'  gBN = 0'
'  Set arbol = BuscaArbol(usr, 0)'
'  If arbol Is Nothing Then'
'    LeeMenu = "{""estado"":""sin-arbol"",""objetos"":" & Vuelca(usr, TOPE_OBJ) & "}"'
'    Exit Function'
'  End If'
'  LeeMenu = "{""estado"":""ok""," & LeeArbol(arbol, TOPE_MENU_NODOS, TOPE_MENU_SEG) & ",""segundos"":" & Lapso(t0) & "}"'
'End Function'
''
''' Abre UNA transaccion del catalogo en la ventana propia, anota que paso y vuelve al inicio. No ejecuta nada.'
'Function Tantea(ses, tcode, tope, conArbol)'
'  Dim tx, prog, dyn, titulo, mt, mx, mi, mn, nv, clase, w1, tit1, obj1, objs, arbJ, sb, usr, arbol, low, cab, r'
'  cab = "{""tcode"":" & JS(tcode)'
'  If PrioridadDe(tcode) = 0 Then'
'    Tantea = cab & ",""clase"":""fuera-de-catalogo""}"'
'    Exit Function'
'  End If'
'  On Error Resume Next'
'  ses.findById("wnd[0]/tbar[0]/okcd").Text = "/n" & tcode'
'  '' Sin el comando escrito no se pulsa Intro.'
'  If Err.Number = 0 Then ses.findById("wnd[0]").sendVKey 0'
'  If Err.Number <> 0 Then'
'    gDetenidoPor = "error al abrir " & tcode'
'    Tantea = cab & ",""clase"":""error"",""detalle"":" & JS(Err.Number & " " & Err.Description) & "}"'
'    Err.Clear'
'    Exit Function'
'  End If'
'  EsperaLibre ses'
'  tx = ""'
'  tx = ses.Info.Transaction'
'  prog = ""'
'  prog = ses.Info.Program'
'  dyn = ""'
'  dyn = ses.Info.ScreenNumber'
'  titulo = ""'
'  titulo = ses.findById("wnd[0]").Text'
'  mt = ""'
'  mx = ""'
'  mi = ""'
'  mn = ""'
'  Set sb = Nothing'
'  Set sb = ses.findById("wnd[0]/sbar")'
'  If Not sb Is Nothing Then'
'    mt = sb.MessageType'
'    mx = sb.Text'
'    mi = sb.MessageId'
'    mn = sb.MessageNumber'
'  End If'
'  nv = 1'
'  nv = ses.Children.Count'
'  Err.Clear'
'  objs = "[]"'
'  arbJ = "null"'
'  tit1 = ""'
'  obj1 = "[]"'
'  low = LCase(mx & "")'
'  If nv > 1 Then'
'    clase = "emergente"'
'    Set w1 = Nothing'
'    Set w1 = ses.findById("wnd[1]")'
'    If Not w1 Is Nothing Then'
'      tit1 = w1.Text'
'      obj1 = Vuelca(w1, TOPE_OBJ_EMERGENTE)'
'      w1.sendVKey 12'
'      EsperaLibre ses'
'    End If'
'    gDetenidoPor = "emergente en " & tcode'
'  ElseIf UCase(tx) <> UCase(gTxCasa) And mt <> "E" And mt <> "A" Then'
'    clase = "abierta"'
'    Set usr = Nothing'
'    Set usr = ses.findById("wnd[0]/usr")'
'    If Not usr Is Nothing Then'
'      objs = Vuelca(usr, tope)'
'      If conArbol Then'
'        gBN = 0'
'        Set arbol = BuscaArbol(usr, 0)'
'        If Not arbol Is Nothing Then arbJ = "{" & LeeArbol(arbol, TOPE_ARBOL_NODOS, TOPE_ARBOL_SEG) & "}"'
'      End If'
'    End If'
'  ElseIf InStr(low, "autoriz") > 0 Or InStr(low, "authoriz") > 0 Then'
'    clase = "denegada"'
'  ElseIf InStr(low, "no existe") > 0 Or InStr(low, "not exist") > 0 Or InStr(low, "desconocid") > 0 Then'
'    clase = "no-existe"'
'  Else'
'    clase = "otro"'
'  End If'
'  Err.Clear'
'  r = cab & ",""clase"":" & JS(clase) & ",""transaccion"":" & JS(tx) & ",""programa"":" & JS(prog) & ",""dynpro"":" & JS(dyn) & _'
'    ",""titulo"":" & JS(Corta(titulo, 80)) & ",""msg"":{""tipo"":" & JS(mt) & ",""id"":" & JS(mi) & ",""num"":" & JS(mn) & _'
'    ",""texto"":" & JS(Corta(mx, 160)) & "}"'
'  If clase = "emergente" Then r = r & ",""emergente"":{""titulo"":" & JS(Corta(tit1, 80)) & ",""objetos"":" & obj1 & "}"'
'  If clase = "abierta" Then r = r & ",""objetos"":" & objs & ",""arbol"":" & arbJ'
'  Tantea = r & "}"'
'  If Not AlInicio(ses) Then'
'    If gDetenidoPor = "" Then gDetenidoPor = "no volvio al inicio tras " & tcode'
'  End If'
'End Function'
) -join "\`r\`n"
# </sap-reconocer.vbs>
# ---- Fin de parámetros ----

# ---------- Funciones ----------

# Reloj del lector (las pruebas lo reemplazan por una fecha fija).
function Ahora { return (Get-Date) }

# Lanza 'DETENER' si el archivo de parada existe. Se usa entre pasos y en las esperas.
function Revisa-Detener {
  if (Test-Path -LiteralPath $archivoDetener) { throw 'DETENER' }
}

function Log([string]$msg) {
  try {
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    if (Test-Path -LiteralPath $archivoLog) {
      if ((Get-Item -LiteralPath $archivoLog).Length -ge $LIMITE_LOG) {
        Move-Item -LiteralPath $archivoLog -Destination ($archivoLog + '.1') -Force
      }
    }
    $limpio = [string]$msg
    if ($script:llave) { $limpio = $limpio.Replace($script:llave, '***') }
    [IO.File]::AppendAllText($archivoLog, ('{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $limpio) + "\`r\`n", $UTF8)
  } catch { }
}

# Espera hasta $seg segundos. Cada ~5 s revisa si la corrida SAP en curso ya se puede resolver (sin esperar al latido).
function Espera([double]$seg) {
  $fin = (Get-Date).AddSeconds($seg)
  $prox = (Get-Date).AddSeconds($SAP_REVISA_SEG)
  Revisa-Detener
  while ((Get-Date) -lt $fin) {
    $falta = ($fin - (Get-Date)).TotalMilliseconds
    Start-Sleep -Milliseconds ([int][math]::Min(1000, [math]::Max(50, $falta)))
    Revisa-Detener
    if ((Get-Date) -ge $prox) {
      Revisa-Sap-Pendiente
      $prox = (Get-Date).AddSeconds($SAP_REVISA_SEG)
    }
  }
}

# ---- Llave (DPAPI) ----
function Lee-Llave {
  $enc = (Get-Content -LiteralPath $archivoLlave -Raw -Encoding UTF8 -ErrorAction Stop).Trim()
  $ss = ConvertTo-SecureString $enc
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($ss)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

function Marca-Revocada {
  try { [IO.File]::WriteAllText($archivoRevocada, (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz'), $UTF8) } catch { }
}

# Fin de cada ciclo: el vigilante mira la fecha y la versión para saber si el lector sigue sano.
# $tipo: inicio (recién arrancado) | vivo (latido normal) | ciclo (latido aceptado: solo eso confirma una versión nueva).
function Escribe-Latido([string]$tipo) {
  try { [IO.File]::WriteAllText($archivoLatido, ((Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz') + ' ' + $VERSION + ' ' + $tipo), $UTF8) } catch { }
}

function Sha256-Hex([byte[]]$b) {
  $h = [Security.Cryptography.SHA256]::Create()
  try { return (-join ($h.ComputeHash($b) | ForEach-Object { $_.ToString('x2') })) } finally { $h.Dispose() }
}

# La función ofrece { version, sha256 } solo si un admin pulsó «Publicar». Baja el lector de ESA misma
# función (con la llave), comprueba el sha256 sobre los bytes recibidos y que declare esa versión, y lo deja
# en lector-nuevo.ps1. Nunca ejecuta nada: el vigilante lo pone en marcha y vuelve atrás si no late.
# Devuelve '' (nada que hacer) | 'bajada sX.Y' | otro motivo para el log.
function Revisa-Actualizacion {
  $act = $script:actualizar
  if (-not $act) { return '' }
  $v = [string]$act.version
  $sha = ([string]$act.sha256).ToLower()
  if ($v -notmatch '^s\\d{1,2}(\\.\\d{1,2}){1,2}$' -or $sha -notmatch '^[0-9a-f]{64}$') { return 'oferta-mal-formada' }
  if ($v -eq $VERSION) { return '' }
  # Sin tarea programada nadie pondría la versión nueva: el lector sigue con la actual y lo informa.
  if ((Modo-Arranque) -ne 'tarea') { return ('sin-tarea ' + $v) }
  if ((Test-Path -LiteralPath $archivoRechazadas) -and (@(Get-Content -LiteralPath $archivoRechazadas -ErrorAction SilentlyContinue) -contains $sha)) { return ('rechazada ' + $v) }
  if ((Test-Path -LiteralPath $archivoNuevo) -and (Test-Path -LiteralPath $archivoNuevoInfo)) { return ('bajada ' + $v) }
  $b = $null
  try {
    $r = Invoke-WebRequest -Uri ($url + '?lector=' + [uri]::EscapeDataString($v)) -Method Get -Headers @{ Authorization = ('Bearer ' + $script:llave) } -UseBasicParsing -TimeoutSec 60
    if ([int]$r.StatusCode -ne 200) { return ('sin-descarga ' + $v) }
    $b = $r.RawContentStream.ToArray()
  } catch { return ('sin-descarga ' + $v) }
  if (-not $b -or $b.Length -lt 1000) { return ('sin-descarga ' + $v) }
  if ((Sha256-Hex $b) -ne $sha) { Log ('Actualización ' + $v + ' descartada: el sha256 no coincide.'); return ('hash-distinto ' + $v) }
  $texto = (New-Object System.Text.UTF8Encoding($false)).GetString($b)
  if ($texto -notmatch ("(?m)^\\\`$VERSION = '" + [regex]::Escape($v) + "'\\r?$")) { Log ('Actualización ' + $v + ' descartada: no declara esa versión.'); return ('version-distinta ' + $v) }
  try {
    [IO.File]::WriteAllBytes($archivoNuevo, $b)
    [IO.File]::WriteAllText($archivoNuevoInfo, (ConvertTo-Json -InputObject @{ version = $v; sha256 = $sha } -Compress), $UTF8)
  } catch { return ('sin-escribir ' + $v) }
  Log ('Actualización ' + $v + ' bajada y verificada (sha256 ' + $sha.Substring(0, 8) + '): el lector sale y el vigilante la pone en marcha.')
  return ('bajada ' + $v)
}

# ¿Lo levanta la tarea programada? (latido «arranque»: tarea | manual)
function Modo-Arranque {
  try { if (Get-ScheduledTask -TaskName $TAREA -ErrorAction Stop) { return 'tarea' } } catch { }
  return 'manual'
}

# ---- Pedido SAP: utilidades de texto ----

# Trunca una línea a $largo caracteres, sin saltos, y oculta la carpeta del usuario.
function Recorta([string]$s, [int]$largo) {
  $t = ([string]$s) -replace '[\\r\\n]+', ' '
  if ($env:USERPROFILE) { $t = $t.Replace($env:USERPROFILE, '%USERPROFILE%') }
  if ($t.Length -gt $largo) { return $t.Substring(0, $largo) }
  return $t
}

# ISO crudo de un campo del JSON (PowerShell 7 convertiría la fecha; por eso se lee del texto).
function Iso-Pedido([string]$crudo, [string]$campo = 'p0Pedido') {
  if (-not $crudo) { return '' }
  $m = [regex]::Match($crudo, '"' + [regex]::Escape($campo) + '"\\s*:\\s*"(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,9})?Z)"')
  if ($m.Success) { return $m.Groups[1].Value }
  return ''
}

# Campo de texto del JSON solo si calza el patrón (sensible a mayúsculas). Si no calza → ''.
function Campo-Sap([string]$crudo, [string]$campo, [string]$patron) {
  if (-not $crudo) { return '' }
  $m = [regex]::Match($crudo, '"' + [regex]::Escape($campo) + '"\\s*:\\s*"([^"]*)"')
  if (-not $m.Success) { return '' }
  $v = $m.Groups[1].Value
  if ($v -cmatch $patron) { return $v }
  return ''
}

# ---- Pedido SAP: archivos de la carpeta sap\\ ----

function Asegura-SapDir {
  New-Item -ItemType Directory -Force -Path $sapDir | Out-Null
}

function Borra-Archivos([string[]]$rutas) {
  foreach ($r in $rutas) { try { Remove-Item -LiteralPath $r -Force -ErrorAction SilentlyContinue } catch { } }
}

function Borra-Corrida {
  Borra-Archivos @($archivoCorrida, $archivoResultado)
}

function Lee-Texto([string]$ruta) {
  try { if (Test-Path -LiteralPath $ruta) { return ([IO.File]::ReadAllText($ruta, $UTF8)).Trim() } } catch { }
  return ''
}

# Corrida en curso, leída del texto (los campos son nuestros; pedido e inicio no pasan por la conversión de fecha).
function Lee-Corrida {
  if (-not (Test-Path -LiteralPath $archivoCorrida)) { return $null }
  try { $t = [IO.File]::ReadAllText($archivoCorrida, $UTF8) } catch { return $null }
  $o = @{}
  foreach ($k in @('pedido', 'accion', 'tcode', 'host')) {
    $m = [regex]::Match($t, '"' + $k + '"\\s*:\\s*"([^"]*)"')
    if (-not $m.Success) { return $null }
    $o[$k] = $m.Groups[1].Value
  }
  foreach ($k in @('pid', 'inicio')) {
    $m = [regex]::Match($t, '"' + $k + '"\\s*:\\s*(\\d+)')
    if (-not $m.Success) { return $null }
    $o[$k] = [long]$m.Groups[1].Value
  }
  return $o
}

function Escribe-Corrida($datos) {
  Asegura-SapDir
  [IO.File]::WriteAllText($archivoCorrida, (ConvertTo-Json -InputObject $datos -Compress), $UTF8)
}

# Escribe el .vbs incrustado a sap\\sap-reconocer.vbs en ASCII puro (cscript lo lee con cualquier codificación).
function Escribe-Vbs {
  Asegura-SapDir
  [IO.File]::WriteAllText($archivoVbs, ($SAP_VBS + "\`r\`n"), [Text.Encoding]::ASCII)
}

# Primeros caracteres de la salida y del error del hijo (para «sin-resultado»).
function Consola-Sap {
  $t = ''
  foreach ($a in @($archivoSalida, $archivoError)) {
    try { if (Test-Path -LiteralPath $a) { $t += [IO.File]::ReadAllText($a, $UTF8) } } catch { }
  }
  $t = (($t -replace '[\\r\\n]+', ' ').Trim())
  if ($t.Length -gt $SAP_CONSOLA_MAX) { $t = $t.Substring(0, $SAP_CONSOLA_MAX) }
  return $t
}

# ---- Pedido SAP: procesos (solo el PID de la corrida) ----

function Proceso-Vivo([int]$idProc) {
  try { [void](Get-Process -Id $idProc -ErrorAction Stop); return $true } catch { return $false }
}

function Es-Cscript([int]$idProc) {
  try { $p = Get-Process -Id $idProc -ErrorAction Stop; return ($p.ProcessName -eq 'cscript') } catch { return $false }
}

# ¿Hay SAP GUI (saplogon.exe) en la MISMA sesión de Windows que este lector?
function Sap-Abierto {
  try {
    $miSesion = (Get-Process -Id $PID -ErrorAction Stop).SessionId
    $sap = @(Get-Process -Name 'saplogon' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $miSesion })
    return ($sap.Count -gt 0)
  } catch { return $false }
}

# Lanza el hijo OCULTO y devuelve su PID (el del propio cscript, sin cmd intermedio). No espera al hijo.
function Lanza-Sap([string]$exe, [string]$argumentos, [string]$archSalida, [string]$archError) {
  $p = Start-Process -FilePath $exe -ArgumentList $argumentos -WindowStyle Hidden -PassThru -RedirectStandardOutput $archSalida -RedirectStandardError $archError
  return [int]$p.Id
}

# Cierra SOLO el PID dado, y solo si sigue siendo cscript.exe (nunca por nombre).
function Cierra-Cscript([int]$idProc) {
  if (-not (Es-Cscript $idProc)) { Log ('sap: el PID ' + $idProc + ' ya no es cscript: no se cierra.'); return 'no-cscript' }
  return (Cierra-Pid $idProc $SAP_CIERRE_ESPERA_SEG)
}

# Cierra un proceso por PID: primero pide cerrar la ventana y, si no sale, lo mata (solo el PID dado).
function Cierra-Pid([int]$id, [double]$seg) {
  $p = $null
  try { $p = Get-Process -Id $id -ErrorAction Stop } catch { return 'cerro' }
  try { [void]$p.CloseMainWindow() } catch { }
  $fin = (Get-Date).AddSeconds($seg)
  while ((Get-Date) -lt $fin) {
    try { if ($p.WaitForExit(1000)) { return 'cerro' } } catch { return 'cerro' }
    Revisa-Detener
  }
  try { $p.Refresh(); if ($p.HasExited) { return 'cerro' } } catch { }
  try { $p.Kill(); [void]$p.WaitForExit(5000); return 'mato' } catch { return 'fallo' }
}

# ---- Pedido SAP: transporte (POST) ----

# Latido: devuelve @{ code; cuerpo }. code -1 = sin respuesta.
function Post-Latido([byte[]]$bytes) {
  try {
    $r = Invoke-WebRequest -Uri $url -Method Post -Headers @{ Authorization = ('Bearer ' + $script:llave) } -ContentType 'application/json; charset=utf-8' -Body $bytes -UseBasicParsing -TimeoutSec 60
    return @{ code = [int]$r.StatusCode; cuerpo = [string]$r.Content }
  } catch {
    $code = -1
    $resp = $_.Exception.Response
    if ($resp) { try { $code = [int]$resp.StatusCode } catch { $code = -1 } }
    return @{ code = $code; cuerpo = '' }
  }
}

# Resultado de un pedido: devuelve solo el código HTTP (-1 sin respuesta). Nunca termina el lector.
function Post-Sap($sap) {
  $bytes = $UTF8.GetBytes((ConvertTo-Json -InputObject @{ v = 1; sap = $sap } -Depth 5 -Compress))
  try {
    $r = Invoke-WebRequest -Uri $url -Method Post -Headers @{ Authorization = ('Bearer ' + $script:llave) } -ContentType 'application/json; charset=utf-8' -Body $bytes -UseBasicParsing -TimeoutSec 60
    return [int]$r.StatusCode
  } catch {
    $resp = $_.Exception.Response
    if ($resp) { try { return [int]$resp.StatusCode } catch { } }
    return -1
  }
}

# ---- Latido ----

# Últimas líneas del log para el latido (cada una ≤ 200 caracteres).
function Ultimas-Lineas {
  try {
    if (-not (Test-Path -LiteralPath $archivoLog)) { return ,@() }
    $todas = [IO.File]::ReadAllLines($archivoLog, $UTF8)
    return ,@($todas | Select-Object -Last $SAP_LOG_LINEAS | ForEach-Object { Recorta ([string]$_) $SAP_CAMPO_MAX })
  } catch { return ,@() }
}

# Acción de la corrida en curso, o '' si no hay ninguna.
function Corrida-Accion {
  $c = Lee-Corrida
  if ($c) { return [string]$c.accion }
  return ''
}

# Un latido. Devuelve: ok | reintento | fin (401/403 o detener=true: el lector termina).
function Envia-Latido {
  $script:latidoEn = Ahora
  $cuerpo = @{
    v = 1; equipo = $equipo; version = $VERSION; sapAbierto = [bool]$script:sapAbierto
    corrida = (Corrida-Accion); ultimo = (Recorta $script:sapUltimo $SAP_CAMPO_MAX); log = [object[]]@(Ultimas-Lineas)
  }
  $bytes = $UTF8.GetBytes((ConvertTo-Json -InputObject $cuerpo -Depth 5 -Compress))
  $r = Post-Latido $bytes
  $code = [int]$r.code
  $cuerpoResp = [string]$r.cuerpo
  if ($code -eq 200) {
    $detener = $false
    $jr = $null
    try { $jr = ConvertFrom-Json $cuerpoResp } catch { }
    if ($jr) { try { $detener = [bool]$jr.detener } catch { } }
    if ($detener) { Log 'HTTP 200 con detener=true: el lector termina.'; Marca-Revocada; return 'fin' }
    $script:actualizar = $null
    if ($jr -and $jr.actualizar) { $script:actualizar = $jr.actualizar }
    # Pedido SAP tal cual (ISO crudo para el pedido; acción y transacción solo si calzan su forma). Sin campo = nada.
    $script:sapPedido = Iso-Pedido $cuerpoResp 'sapPedido'
    $script:sapAccion = Campo-Sap $cuerpoResp 'sapAccion' '^[a-z]{1,12}$'
    $script:sapTcode = Campo-Sap $cuerpoResp 'sapTcode' '^[A-Z0-9_]{2,20}$'
    return 'ok'
  }
  if ($code -eq 403) { Log 'HTTP 403: llave revocada. El lector termina.'; Marca-Revocada; return 'fin' }
  if ($code -eq 401) { Log 'HTTP 401: sin llave o llave desconocida. El lector termina.'; Marca-Revocada; return 'fin' }
  if ($code -eq -1) { Log 'Latido sin respuesta (red o tiempo agotado): se reintenta en el latido siguiente.' }
  else { Log ('Latido HTTP ' + $code + ': se reintenta en el latido siguiente.') }
  return 'reintento'
}

# Espera hasta el latido siguiente: 60 s con SAP GUI abierto, $cada s sin él.
function Espera-Latido {
  $seg = [double]$cada
  if ($script:sapAbierto) { $seg = [math]::Min($SAP_ESPERA_CON_SAP, $cada) }
  Espera $seg
}

# ---- Pedido SAP: la corrida en curso ----

# Envía el resultado de la corrida (o el error) a la función. Si falla, conserva los archivos y reintenta solo en el
# latido siguiente, hasta $SAP_FALLOS_MAX intentos; después descarta y lo anota.
function Envia-Corrida($c, $datos) {
  if ($script:sapFalloEn -and -not ($script:latidoEn -gt $script:sapFalloEn)) { return 'espera-latido' }
  $sap = @{
    equipo = $equipo; pedido = [string]$c.pedido; accion = [string]$c.accion; tcode = [string]$c.tcode
    json = [string]$datos.json; error = [string]$datos.error; consola = [string]$datos.consola; host = [string]$c.host
  }
  $code = [int](Post-Sap $sap)
  if ($code -eq 200) {
    Borra-Corrida
    $script:sapFallos = 0
    $script:sapFalloEn = $null
    $fin = 'resultado ' + $c.accion + ' ' + $c.tcode + ' ' + $(if ($datos.error) { '(' + $datos.error + ')' } else { 'ok' })
    $script:sapUltimo = Recorta $fin $SAP_CAMPO_MAX
    Log ('sap: ' + $script:sapUltimo + ' enviado')
    return 'enviado'
  }
  $script:sapFallos++
  $script:sapFalloEn = Ahora
  Log ('sap: envío HTTP ' + $code + ' (intento ' + $script:sapFallos + ' de ' + $SAP_FALLOS_MAX + ')')
  if ($script:sapFallos -ge $SAP_FALLOS_MAX) {
    Borra-Corrida
    $script:sapFallos = 0
    $script:sapFalloEn = $null
    Log 'sap: resultado descartado tras 3 envíos fallidos.'
    return 'descartado'
  }
  return 'fallo-envio'
}

# Atiende la corrida en curso: envía su resultado, la relanza en 32 bits una vez, la cierra por tope o la deja correr.
function Atiende-Corrida {
  if (-not (Test-Path -LiteralPath $archivoCorrida)) { return 'nada' }
  $c = Lee-Corrida
  if ($null -eq $c) { Borra-Corrida; Log 'sap: corrida.json ilegible: se descarta.'; return 'descartada' }
  $ahora = Ahora
  if (Test-Path -LiteralPath $archivoResultado) {
    if ((Get-Item -LiteralPath $archivoResultado).Length -gt $SAP_RESULTADO_MAX) {
      return (Envia-Corrida $c @{ error = 'resultado-muy-grande'; json = ''; consola = '' })
    }
    $txt = [IO.File]::ReadAllText($archivoResultado, $UTF8)
    if ($UTF8.GetByteCount((ConvertTo-Json -InputObject $txt -Compress)) -gt $SAP_ENVIO_MAX) {
      return (Envia-Corrida $c @{ error = 'resultado-muy-grande'; json = ''; consola = '' })
    }
    $j = $null
    try { $j = ConvertFrom-Json $txt } catch { $j = $null }
    # Una sola vez: si el 64 bits no vio el objeto y SAP tiene procesos, se repite en 32 bits (la corrida ya dice host 32).
    $sinObjeto = ($j -and $j.adjunto -and [string]$j.adjunto.estado -eq 'sin-objeto')
    $hayProcesos = ($j -and $j.pasivo -and @($j.pasivo.procesos).Count -gt 0)
    if ($c.host -eq '64' -and $c.accion -ne 'pasivo' -and $sinObjeto -and $hayProcesos) {
      Borra-Archivos @($archivoResultado)
      $idNuevo = Lanza-Corrida $c.pedido $c.accion $c.tcode '32'
      Log ('sap: sin objeto en 64 bits con procesos de SAP: se relanza en 32 bits (PID ' + $idNuevo + ').')
      return 'reintento-32'
    }
    return (Envia-Corrida $c @{ error = ''; json = $txt; consola = '' })
  }
  $vivo = Proceso-Vivo ([int]$c.pid)
  if (-not $vivo) {
    return (Envia-Corrida $c @{ error = 'sin-resultado'; json = ''; consola = (Consola-Sap) })
  }
  $inicio = [DateTimeOffset]::FromUnixTimeMilliseconds([long]$c.inicio).LocalDateTime
  if (($ahora - $inicio).TotalSeconds -gt $SAP_TOPE_CORRIDA_SEG) {
    $cierre = Cierra-Cscript ([int]$c.pid)
    Log ('sap: tope de ' + $SAP_TOPE_CORRIDA_SEG + ' s vencido: PID ' + $c.pid + ' → ' + $cierre)
    return (Envia-Corrida $c @{ error = 'tiempo-agotado'; json = ''; consola = (Consola-Sap) })
  }
  return 'en-curso'
}

# Lanza el hijo para un pedido (64 o 32 bits) y deja la corrida escrita.
function Lanza-Corrida([string]$pedido, [string]$accion, [string]$tcode, [string]$bits) {
  Asegura-SapDir
  $exe = Join-Path $env:SystemRoot 'System32\\cscript.exe'
  if ($bits -eq '32') { $exe = Join-Path $env:SystemRoot 'SysWOW64\\cscript.exe' }
  $argumentos = '//nologo //T:150 "' + $archivoVbs + '" /accion:' + $accion + ' "/salida:' + $archivoResultado + '"'
  if ($tcode) { $argumentos += ' /tcode:' + $tcode }
  $idProc = Lanza-Sap $exe $argumentos $archivoSalida $archivoError
  Escribe-Corrida @{
    pedido = $pedido; accion = $accion; tcode = $tcode; pid = [long]$idProc
    inicio = [long]([DateTimeOffset](Ahora)).ToUnixTimeMilliseconds(); host = $bits
  }
  return $idProc
}

# Atiende el pedido vigente una sola vez. Antes de lanzar se marca como atendido (aunque el lanzamiento falle).
function Atiende-Pedido {
  $pedido = [string]$script:sapPedido
  if (-not $pedido) { return 'nada' }
  if ($pedido -eq (Lee-Texto $archivoAtendido)) { return 'atendido' }
  if (Test-Path -LiteralPath $archivoCorrida) { return 'ocupado' }
  Asegura-SapDir
  [IO.File]::WriteAllText($archivoAtendido, $pedido, $UTF8)
  $accion = [string]$script:sapAccion
  $tcode = [string]$script:sapTcode
  if (@('pasivo', 'adjuntar', 'pantalla') -notcontains $accion) {
    $script:sapUltimo = Recorta ('pedido «' + $accion + '» fuera de la lista: no se lanza') $SAP_CAMPO_MAX
    Log ('sap: ' + $script:sapUltimo)
    return 'rechazado'
  }
  if ($accion -eq 'pantalla' -and -not $tcode) {
    $script:sapUltimo = 'pantalla sin transacción: no se lanza'
    Log ('sap: ' + $script:sapUltimo)
    return 'rechazado'
  }
  Escribe-Vbs
  Borra-Archivos @($archivoResultado)
  $idProc = Lanza-Corrida $pedido $accion $tcode '64'
  $script:sapUltimo = Recorta ('lanzado ' + $accion + ' ' + $tcode) $SAP_CAMPO_MAX
  Log ('sap: pedido ' + $pedido + ' ' + $accion + ' ' + $tcode + ' lanzado (PID ' + $idProc + ')')
  return 'lanzado'
}

# Atiende la corrida y el pedido nuevo. Con su propio try/catch: solo escribe al log.
function Atiende-Sap {
  try {
    [void](Atiende-Corrida)
    return (Atiende-Pedido)
  } catch {
    Log ('sap: error ' + $_.Exception.Message)
    return 'error'
  }
}

# Lo llama Espera cada ~5 s: solo resuelve una corrida ya lista (sin pedidos nuevos y sin lanzar nada).
function Revisa-Sap-Pendiente {
  try { [void](Atiende-Corrida) } catch { Log ('sap: error ' + $_.Exception.Message) }
}

# ---------- Arranque ----------
# Una sola instancia (mutex propio del lector SAP, no el del espejo de Matrix).
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$nuevoMutex = $false
$script:mutex = New-Object System.Threading.Mutex -ArgumentList @($false, 'Local\\SapLectorLector', ([ref]$nuevoMutex))
if (-not $nuevoMutex) { Log 'Ya hay un lector SAP corriendo: este proceso sale.'; exit 0 }
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch { }
try { [IO.File]::WriteAllText($archivoPid, [string]$PID, $UTF8) } catch { }
try { $script:llave = Lee-Llave } catch { Log 'No se pudo leer llave.dat (falta o no es de este usuario). El lector termina.'; exit 1 }
if (-not $script:llave) { Log 'llave.dat vacío. El lector termina.'; exit 1 }
Log ('Arranque ' + $VERSION + ' (' + (Modo-Arranque) + '): equipo=' + $equipo + ' cada=' + $cada + ' s, dir=' + $dir)
Escribe-Latido 'inicio'

# ---------- Bucle: latido, pedido SAP, espera ----------
$terminar = $false
while (-not $terminar) {
  try {
    $script:sapAbierto = Sap-Abierto
    $resp = Envia-Latido
    if ($resp -eq 'fin') { $terminar = $true; break }
    if ($resp -eq 'ok') {
      Escribe-Latido 'ciclo'
      $ra = Revisa-Actualizacion
      if ($ra -and $ra -ne $script:actualiz) { Log ('actualizar: ' + $ra); $script:actualiz = $ra }
      if ($ra -like 'bajada *') { $terminar = $true; break }
      [void](Atiende-Sap)
    } else { Escribe-Latido 'vivo' }
    Espera-Latido
  } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') {
      try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
      Log 'Archivo DETENER: el lector termina.'
      $terminar = $true
      break
    }
    Log ('error: ' + $_.Exception.Message)
    try { Espera 60 } catch { $terminar = $true }
  }
}
Log 'Fin del lector SAP.'
try { $script:mutex.ReleaseMutex() } catch { }
'@
    $vigilanteTexto = @'
# Vigilante del lector SAP (s1.0), con la misma lógica de vigilancia que el del espejo pero nombres propios. Lo corre la tarea «Lector SAP»
# cada 5 minutos, oculta y con el usuario de Windows que inició sesión (el lector necesita su escritorio y su DPAPI).
# Cada vuelta hace UNA cosa y sale:
#   1. REVOCADA (la app detuvo el lector): borra la tarea y no arranca nada.
#   2. Hay una versión nueva ya bajada y verificada: la pone en marcha y guarda la anterior.
#   3. Una versión recién puesta no late en 15 min: vuelve a la anterior y no la vuelve a bajar.
#   4. El lector no corre: lo arranca. Corre pero no late hace 20 min: lo detiene (solo por su PID) y lo arranca.
# Nunca toca el lector del espejo de Matrix, ni su carpeta, ni su tarea, ni su mutex. Todo va a <dir>\\vigilante.log.
$ErrorActionPreference = 'Continue'
$dir = Join-Path $env:LOCALAPPDATA 'lector-sap'
if ($env:SAPLECTOR_DIR) { $dir = $env:SAPLECTOR_DIR }
$TAREA = 'Lector SAP'
if ($env:SAPLECTOR_TAREA) { $TAREA = $env:SAPLECTOR_TAREA }
$MIN_SIN_LATIDO = 20
if ($env:SAPLECTOR_MIN_SIN_LATIDO) { $MIN_SIN_LATIDO = [double]$env:SAPLECTOR_MIN_SIN_LATIDO }
$MIN_PRUEBA = 15
if ($env:SAPLECTOR_MIN_PRUEBA) { $MIN_PRUEBA = [double]$env:SAPLECTOR_MIN_PRUEBA }
$MUTEX = 'Local\\SapLectorLector'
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
    [IO.File]::AppendAllText($archivoLog, ('{0:yyyy-MM-dd HH:mm:ss} {1}' -f (Get-Date), $m) + "\`r\`n", $UTF8)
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
    [IO.File]::AppendAllText($rechazadas, ([string]$c.sha256 + "\`r\`n"), $UTF8)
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
      try { if ((Get-ItemProperty -Path ($raiz + '\\Software\\Microsoft\\Windows Script Host\\Settings') -Name Enabled -ErrorAction Stop).Enabled -eq 0) { $wshApagado = $true } } catch { }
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
`
