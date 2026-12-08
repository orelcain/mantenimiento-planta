Option Explicit
' sap-reconocer.vbs - reconocimiento de SAP GUI para la PWA de Mantencion. SOLO LECTURA.
' ASCII puro a proposito (sin tildes): el lector lo escribe a disco y cscript lo lee igual con cualquier codificacion.
' Lo lanza el lector SAP, oculto y con tope de tiempo, cuando un administrador lo pide desde la PWA.
'
' Reglas (ninguna se relaja sin OK de Orel):
'  1. Solo se adjunta a un SAP GUI YA abierto y con sesion iniciada por la persona. Nunca abre SAP Logon, nunca abre
'     una conexion, nunca escribe usuario ni clave, nunca lee un campo de clave.
'  2. Nunca navega en una ventana de la persona: crea su PROPIA ventana (modo nuevo), trabaja ahi y la cierra.
'     Si no puede crearla, no hace nada mas.
'  3. Solo abre transacciones del catalogo incrustado (visualizar / listar). El pedido trae una accion enumerada;
'     un codigo de transaccion que no este en el catalogo se rechaza.
'  4. No pulsa Ejecutar, Grabar ni ningun boton: abre la pantalla, la lee y vuelve con /n.
'  5. Solo abre las de prioridad 1 (cada rechazo queda como fallo de autorizacion en la cuenta).
'  6. Ante una ventana emergente: guarda su texto, la cancela (F12) y se detiene.
'  7. No toca el registro ni las opciones de seguridad de SAP GUI: el aviso "un script intenta acceder" es el
'     consentimiento local. Si el servidor tiene el scripting apagado, lo informa y termina: no se evade.
'  8. Deja un JSON en /salida y nada mas. Sin MsgBox, sin ventanas propias.
'
' Uso: cscript //nologo //T:150 sap-reconocer.vbs /accion:pasivo|adjuntar|pantalla /salida:<archivo> [/tcode:XXXX]
' Sin //B a proposito: con //B el error de ejecucion se calla; sin el queda en la salida del hijo (cscript sale con 0 en ambos casos).
'   pasivo   : no se adjunta. Dice si SAP GUI esta instalado y abierto, en que sesion de Windows y como esta el scripting.
'   adjuntar : sesiones, usuario, menu de usuario, SU56 y las transacciones de prioridad 1 (pantalla de seleccion).
'   pantalla : abre UNA transaccion del catalogo y vuelca su pantalla de seleccion con mas detalle.

Const VERSION_SAP = "s1.0"
Const TOPE_MENU_NODOS = 1200
Const TOPE_MENU_SEG = 45
Const TOPE_ARBOL_NODOS = 600
Const TOPE_ARBOL_SEG = 20
Const TOPE_OBJ = 70
Const TOPE_OBJ_GRANDE = 300
Const TOPE_OBJ_EMERGENTE = 30
Const TOPE_TXT = 60
Const ESPERA_SESION_SEG = 15
Const ESPERA_PANTALLA_SEG = 20
Const TOPE_TANTEO_SEG = 100

Dim gFso, gSh, gRx, gT0, gAccion, gSalida, gTcode, gDetenidoPor, gTxCasa, gVN, gVJ, gVTope, gBN, CATALOGO

' Catalogo incrustado, "TCODE|prioridad". Fuente: catalogo-transacciones.json (una prueba exige que coincidan).
CATALOGO = Array( _
  "MB52|1", "MB51|1", "MMBE|2", "MB25|2", "MB24|3", "MB5B|3", "MB5T|3", "MM03|2", _
  "MM60|2", "MD04|3", "ME2M|1", "ME2N|2", "ME2K|2", "ME2L|3", "ME5A|1", "ME23N|3", _
  "ME53N|3", "ME1M|3", "IW29|1", "IW39|1", "IW13|1", "IW3M|2", "IW69|2", "IW67|3", _
  "IW65|3", "IW49N|2", "IW47|2", "IW23|3", "IW33|3", "IH08|1", "IH06|2", "IH01|2", _
  "IH03|3", "IE03|2", "IL03|3", "IB03|1", "IB13|3", "CS03|3", "CS15|2", "IP16|2", _
  "IP24|1", "IP03|3", "IA09|3", "IK17|3", "IK07|3", "MCI7|2", "MCI5|3", "MCI8|2", _
  "MCJB|3", "KOB1|2", "KSB1|2", "S_ALR_87013611|3", "SE16N|1", "SE16|2", "SQ01|3", "SU53|2", _
  "SU56|1")

Principal

Sub Principal()
  Dim j
  Set gFso = CreateObject("Scripting.FileSystemObject")
  Set gSh = CreateObject("WScript.Shell")
  Set gRx = New RegExp
  gRx.Pattern = "[^\x20\x21\x23-\x5B\x5D-\x7E]"
  gT0 = Timer
  gDetenidoPor = ""
  gTxCasa = ""
  gAccion = LCase(Arg("accion", "pasivo"))
  gSalida = Arg("salida", "")
  gTcode = UCase(Arg("tcode", ""))
  If gSalida = "" Then WScript.Quit 2
  If gAccion <> "pasivo" And gAccion <> "adjuntar" And gAccion <> "pantalla" Then
    Escribe "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""error"":""accion-desconocida""}"
    WScript.Quit 2
  End If
  If gAccion = "pantalla" And PrioridadDe(gTcode) = 0 Then
    Escribe "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""accion"":""pantalla"",""error"":""tcode-fuera-de-catalogo""}"
    WScript.Quit 2
  End If
  j = "{""v"":1,""versionSap"":" & JS(VERSION_SAP) & ",""accion"":" & JS(gAccion)
  If gAccion = "pantalla" Then j = j & ",""tcode"":" & JS(gTcode)
  j = j & ",""inicio"":" & JS(Iso(Now)) & ",""pasivo"":" & Pasivo()
  If gAccion <> "pasivo" Then j = j & ",""adjunto"":" & Adjunta()
  j = j & ",""segundos"":" & Lapso(gT0) & "}"
  Escribe j
End Sub

' ---------- utilidades ----------

Function Arg(nombre, defecto)
  If WScript.Arguments.Named.Exists(nombre) Then
    Arg = WScript.Arguments.Named(nombre)
  Else
    Arg = defecto
  End If
End Function

Function Lapso(t)
  Dim d
  d = Timer - t
  If d < 0 Then d = d + 86400
  Lapso = CLng(Int(d))
End Function

Function Dos(n)
  Dos = Right("0" & n, 2)
End Function

Function Iso(d)
  Iso = Year(d) & "-" & Dos(Month(d)) & "-" & Dos(Day(d)) & "T" & Dos(Hour(d)) & ":" & Dos(Minute(d)) & ":" & Dos(Second(d))
End Function

Function Corta(s, n)
  Dim x
  x = s & ""
  If Len(x) > n Then x = Left(x, n)
  Corta = x
End Function

' Texto JSON. Todo lo que no es ASCII imprimible sale como \uXXXX: el archivo queda en ASCII.
Function JS(v)
  Dim s, i, c, a, r
  s = ""
  On Error Resume Next ' real
  s = CStr(v & "")
  Err.Clear
  On Error GoTo 0
  If Len(s) > 400 Then s = Left(s, 400)
  If Not gRx.Test(s) Then
    JS = """" & s & """"
    Exit Function
  End If
  r = ""
  For i = 1 To Len(s)
    c = Mid(s, i, 1)
    a = AscW(c)
    If a < 0 Then a = a + 65536
    If a = 34 Then
      r = r & "\"""
    ElseIf a = 92 Then
      r = r & "\\"
    ElseIf a >= 32 And a <= 126 Then
      r = r & c
    Else
      r = r & "\u" & Right("0000" & Hex(a), 4)
    End If
  Next
  JS = """" & r & """"
End Function

Function JB(b)
  If b Then JB = "true" Else JB = "false"
End Function

Function IdCorto(id)
  Dim p
  p = InStr(id, "/wnd[")
  If p > 0 Then IdCorto = Mid(id, p + 1) Else IdCorto = id
End Function

Function PrioridadDe(tcode)
  Dim i, partes
  PrioridadDe = 0
  If tcode = "" Then Exit Function
  For i = 0 To UBound(CATALOGO)
    partes = Split(CATALOGO(i), "|")
    If partes(0) = tcode Then
      PrioridadDe = CLng(partes(1))
      Exit Function
    End If
  Next
End Function

Sub Escribe(j)
  Dim f, tmp
  tmp = gSalida & ".tmp"
  Set f = gFso.CreateTextFile(tmp, True, False)
  f.Write j
  f.Close
  If gFso.FileExists(gSalida) Then gFso.DeleteFile gSalida, True
  gFso.MoveFile tmp, gSalida
End Sub

Function Reg(clave)
  Dim v
  Reg = ""
  On Error Resume Next ' real
  v = gSh.RegRead(clave)
  If Err.Number = 0 Then Reg = CStr(v)
  Err.Clear
End Function

Function Arquitectura()
  Arquitectura = gSh.Environment("Process")("PROCESSOR_ARCHITECTURE")
End Function

' ---------- pasivo: no se adjunta a nada ----------

Function Pasivo()
  Dim wmi, p, procs, n, miSesion, usuario, dueno, dom, ruta, ver, nom, instalado, base, rutas, i
  procs = ""
  n = 0
  miSesion = -1
  instalado = ""
  On Error Resume Next ' real
  usuario = ""
  usuario = LCase(CreateObject("WScript.Network").UserName)
  Set wmi = Nothing
  Set wmi = GetObject("winmgmts:\\.\root\cimv2")
  If Not wmi Is Nothing Then
    For Each p In wmi.ExecQuery("SELECT Name,ProcessId,SessionId,ExecutablePath,CommandLine FROM Win32_Process WHERE Name='saplogon.exe' OR Name='sapgui.exe' OR Name='saplgpad.exe' OR Name='cscript.exe' OR Name='wscript.exe'")
      nom = LCase(p.Name & "")
      If nom = "cscript.exe" Or nom = "wscript.exe" Then
        If InStr(1, p.CommandLine & "", WScript.ScriptName, vbTextCompare) > 0 Then miSesion = CLng(p.SessionId)
      Else
        dueno = ""
        dom = ""
        p.GetOwner dueno, dom
        ruta = p.ExecutablePath & ""
        ver = ""
        If ruta <> "" Then ver = gFso.GetFileVersion(ruta)
        If instalado = "" Then instalado = ruta
        If n > 0 Then procs = procs & ","
        procs = procs & "{""nombre"":" & JS(p.Name) & ",""pid"":" & CLng(p.ProcessId) & ",""sesionWin"":" & CLng(p.SessionId) & ",""version"":" & JS(ver) & ",""mismoUsuario"":" & JB(LCase(dueno & "") = usuario) & "}"
        n = n + 1
      End If
      Err.Clear
    Next
  End If
  Err.Clear
  If instalado = "" Then
    rutas = Array("C:\Program Files (x86)\SAP\FrontEnd\SAPgui\saplogon.exe", "C:\Program Files\SAP\FrontEnd\SAPGUI\saplogon.exe", "C:\Program Files (x86)\SAP\FrontEnd\SAPGUI\saplogon.exe")
    For i = 0 To UBound(rutas)
      If instalado = "" Then
        If gFso.FileExists(rutas(i)) Then instalado = rutas(i)
      End If
    Next
  End If
  Err.Clear
  On Error GoTo 0
  base = "\Software\SAP\SAPGUI Front\SAP Frontend Server\Security\"
  Pasivo = "{""host"":" & JS(Arquitectura()) & ",""instalado"":" & JS(instalado) & ",""sesionWinLector"":" & miSesion & _
    ",""procesos"":[" & procs & "],""registro"":{" & _
    """UserScripting"":" & JS(Reg("HKCU" & base & "UserScripting")) & _
    ",""WarnOnAttach"":" & JS(Reg("HKCU" & base & "WarnOnAttach")) & _
    ",""WarnOnConnection"":" & JS(Reg("HKCU" & base & "WarnOnConnection")) & _
    ",""UserScriptingMaquina"":" & JS(Reg("HKLM\SOFTWARE\WOW6432Node\SAP\SAPGUI Front\SAP Frontend Server\Security\UserScripting")) & _
    ",""UserScriptingMaquina64"":" & JS(Reg("HKLM\SOFTWARE\SAP\SAPGUI Front\SAP Frontend Server\Security\UserScripting")) & "}}"
End Function

' ---------- adjuntarse a un SAP GUI ya abierto ----------

Function ObtenApp(ByRef estado, ByRef detalle)
  Dim rot, app
  Set ObtenApp = Nothing
  Set rot = Nothing
  Set app = Nothing
  On Error Resume Next ' real
  Set rot = GetObject("SAPGUI")
  If Err.Number <> 0 Or rot Is Nothing Then
    estado = "sin-objeto"
    detalle = Err.Number & " " & Err.Description
    Err.Clear
    Exit Function
  End If
  Set app = rot.GetScriptingEngine
  If Err.Number <> 0 Or app Is Nothing Then
    estado = "sin-motor"
    detalle = Err.Number & " " & Err.Description
    Err.Clear
    Exit Function
  End If
  Set ObtenApp = app
End Function

Function InfoSesion(ses)
  Dim id, oc, inf, s
  On Error Resume Next
  id = ""
  id = ses.Id
  oc = False
  oc = ses.Busy
  s = "{""id"":" & JS(id) & ",""ocupada"":" & JB(oc)
  Set inf = Nothing
  Set inf = ses.Info
  If Not inf Is Nothing Then
    s = s & ",""sistema"":" & JS(inf.SystemName)
    s = s & ",""mandante"":" & JS(inf.Client)
    s = s & ",""usuario"":" & JS(inf.User)
    s = s & ",""idioma"":" & JS(inf.Language)
    s = s & ",""transaccion"":" & JS(inf.Transaction)
    s = s & ",""modo"":" & JS(inf.SessionNumber)
  End If
  Err.Clear
  InfoSesion = s & "}"
End Function

Function Adjunta()
  Dim app, estado, detalle, nCon, i, k, con, ses, cons, sesJ, apag, desc, nSes, ocupada, usr
  Dim base, conBase, propia, idPropia, menuJ, su56J, tantJ, partes, cerrada, hayApagado, haySesion
  estado = ""
  detalle = ""
  cons = ""
  hayApagado = False
  haySesion = False
  Set base = Nothing
  Set conBase = Nothing
  Set app = ObtenApp(estado, detalle)
  If app Is Nothing Then
    Adjunta = "{""estado"":" & JS(estado) & ",""detalle"":" & JS(detalle) & "}"
    Exit Function
  End If
  On Error Resume Next
  nCon = 0
  nCon = app.Children.Count
  For i = 0 To nCon - 1
    Set con = Nothing
    Set con = app.Children.ElementAt(CLng(i))
    If Not con Is Nothing Then
      apag = False
      apag = con.DisabledByServer
      desc = ""
      desc = con.Description
      nSes = 0
      nSes = con.Children.Count
      If apag Then hayApagado = True
      sesJ = ""
      For k = 0 To nSes - 1
        Set ses = Nothing
        Set ses = con.Children.ElementAt(CLng(k))
        If Not ses Is Nothing Then
          If sesJ <> "" Then sesJ = sesJ & ","
          sesJ = sesJ & InfoSesion(ses)
          usr = ""
          usr = ses.Info.User
          ocupada = True
          ocupada = ses.Busy
          If usr <> "" Then haySesion = True
          If base Is Nothing And Not apag And usr <> "" And Not ocupada Then
            Set base = ses
            Set conBase = con
          End If
        End If
        Err.Clear
      Next
      If cons <> "" Then cons = cons & ","
      cons = cons & "{""desc"":" & JS(desc) & ",""apagadoServidor"":" & JB(apag) & ",""sesiones"":[" & sesJ & "]}"
    End If
    Err.Clear
  Next
  On Error GoTo 0
  If base Is Nothing Then
    If nCon = 0 Then
      estado = "sin-conexion"
    ElseIf hayApagado And Not haySesion Then
      estado = "apagado-servidor"
    ElseIf Not haySesion Then
      estado = "sin-sesion-iniciada"
    Else
      estado = "sesiones-ocupadas"
    End If
    Adjunta = "{""estado"":" & JS(estado) & ",""detalle"":"""",""conexiones"":[" & cons & "]}"
    Exit Function
  End If
  Set propia = CreaPropia(conBase, base)
  If propia Is Nothing Then
    Adjunta = "{""estado"":""sin-sesion-propia"",""detalle"":""no se pudo abrir una ventana propia (tope de modos o SAP ocupado)"",""conexiones"":[" & cons & "]}"
    Exit Function
  End If
  idPropia = ""
  On Error Resume Next
  idPropia = propia.Id
  gTxCasa = propia.Info.Transaction
  Err.Clear
  On Error GoTo 0
  menuJ = "null"
  su56J = "null"
  tantJ = ""
  If gAccion = "adjuntar" Then
    menuJ = LeeMenu(propia)
    su56J = Tantea(propia, "SU56", TOPE_OBJ_GRANDE, True)
    For i = 0 To UBound(CATALOGO)
      partes = Split(CATALOGO(i), "|")
      ' cscript corta a los 150 s sin cerrar la ventana ni dejar resultado: se para antes.
      If gDetenidoPor = "" And Lapso(gT0) > TOPE_TANTEO_SEG Then gDetenidoPor = "tope de tiempo: faltaron transacciones por probar"
      If partes(1) = "1" And partes(0) <> "SU56" And gDetenidoPor = "" Then
        If tantJ <> "" Then tantJ = tantJ & ","
        tantJ = tantJ & Tantea(propia, partes(0), TOPE_OBJ, False)
      End If
    Next
  Else
    tantJ = Tantea(propia, gTcode, TOPE_OBJ_GRANDE, True)
  End If
  cerrada = CierraPropia(conBase, idPropia)
  Adjunta = "{""estado"":""ok"",""detalle"":"""",""conexiones"":[" & cons & "],""propia"":{""id"":" & JS(idPropia) & _
    ",""inicio"":" & JS(gTxCasa) & ",""cerrada"":" & JB(cerrada) & "},""menu"":" & menuJ & ",""su56"":" & su56J & _
    ",""tanteo"":[" & tantJ & "],""detenidoPor"":" & JS(gDetenidoPor) & "}"
End Function

' Ventana propia: un modo nuevo de la misma conexion. Devuelve Nothing si no aparece en ESPERA_SESION_SEG.
Function CreaPropia(con, base)
  Dim ids, i, n, s, t, id, nueva, nuevas, oc
  Set CreaPropia = Nothing
  Set ids = CreateObject("Scripting.Dictionary")
  On Error Resume Next
  n = 0
  n = con.Children.Count
  For i = 0 To n - 1
    id = ""
    id = con.Children.ElementAt(CLng(i)).Id
    If id <> "" Then ids(id) = 1
    Err.Clear
  Next
  Err.Clear
  base.CreateSession
  If Err.Number <> 0 Then
    Err.Clear
    Exit Function
  End If
  t = Timer
  Do
    WScript.Sleep 400
    Set nueva = Nothing
    nuevas = 0
    n = 0
    n = con.Children.Count
    For i = 0 To n - 1
      Set s = Nothing
      Set s = con.Children.ElementAt(CLng(i))
      If Not s Is Nothing Then
        id = ""
        id = s.Id
        If id <> "" And Not ids.Exists(id) Then
          nuevas = nuevas + 1
          oc = True
          oc = s.Busy
          If Not oc Then Set nueva = s
        End If
      End If
      Err.Clear
    Next
    ' Dos ventanas nuevas: una es de la persona y no se sabe cual. No se toca ninguna.
    If nuevas > 1 Then Exit Function
    If Not nueva Is Nothing Then
      Set CreaPropia = nueva
      Exit Function
    End If
  Loop While Lapso(t) < ESPERA_SESION_SEG
End Function

Function CierraPropia(con, id)
  Dim i, n, sigue, otro
  CierraPropia = False
  If id = "" Then Exit Function
  On Error Resume Next
  con.CloseSession id
  Err.Clear
  WScript.Sleep 500
  sigue = False
  n = 0
  n = con.Children.Count
  For i = 0 To n - 1
    otro = ""
    otro = con.Children.ElementAt(CLng(i)).Id
    If otro = id Then sigue = True
    Err.Clear
  Next
  CierraPropia = Not sigue
End Function

Sub EsperaLibre(ses)
  Dim t, oc
  t = Timer
  On Error Resume Next
  Do
    oc = False
    oc = ses.Busy
    Err.Clear
    If Not oc Then Exit Do
    WScript.Sleep 200
  Loop While Lapso(t) < ESPERA_PANTALLA_SEG
End Sub

' Vuelve a la pantalla inicial de la ventana propia con /n. True si quedo ahi.
Function AlInicio(ses)
  Dim tx
  AlInicio = False
  On Error Resume Next
  Err.Clear
  ses.findById("wnd[0]/tbar[0]/okcd").Text = "/n"
  ' Sin el comando escrito no se pulsa Intro: confirmaria lo que hubiera en pantalla.
  If Err.Number <> 0 Then
    Err.Clear
    Exit Function
  End If
  ses.findById("wnd[0]").sendVKey 0
  Err.Clear
  EsperaLibre ses
  tx = "?"
  tx = ses.Info.Transaction
  Err.Clear
  AlInicio = (UCase(tx) = UCase(gTxCasa))
End Function

' ---------- volcado generico de una pantalla ----------

Function Vuelca(raiz, tope)
  gVN = 0
  gVJ = ""
  gVTope = tope
  VuelcaRec raiz, 0
  Vuelca = "[" & gVJ & "]"
End Function

Sub VuelcaRec(o, nivel)
  Dim id, tp, tx, ch, st, n, i, esCont, h
  If gVN >= gVTope Or nivel > 12 Then Exit Sub
  On Error Resume Next
  id = ""
  id = o.Id
  tp = ""
  tp = o.Type
  tx = ""
  If tp <> "GuiPasswordField" Then tx = o.Text
  ch = False
  ch = o.Changeable
  st = ""
  If tp = "GuiShell" Then st = o.SubType
  Err.Clear
  If Left(tp, 3) = "Gui" Then tp = Mid(tp, 4)
  If gVN > 0 Then gVJ = gVJ & ","
  gVJ = gVJ & "{""i"":" & JS(IdCorto(id)) & ",""t"":" & JS(tp)
  If st <> "" Then gVJ = gVJ & ",""s"":" & JS(st)
  If tx <> "" Then gVJ = gVJ & ",""x"":" & JS(Corta(tx, TOPE_TXT))
  If ch Then gVJ = gVJ & ",""m"":1"
  gVJ = gVJ & "}"
  gVN = gVN + 1
  esCont = False
  esCont = o.ContainerType
  n = 0
  If esCont Then n = o.Children.Count
  Err.Clear
  For i = 0 To n - 1
    If gVN >= gVTope Then Exit For
    Set h = Nothing
    Set h = o.Children.ElementAt(CLng(i))
    If Not h Is Nothing Then VuelcaRec h, nivel + 1
    Err.Clear
  Next
End Sub

' Primer arbol (GuiShell de subtipo Tree) bajo un contenedor. gBN corta la busqueda en 400 objetos.
Function BuscaArbol(o, nivel)
  Dim tp, st, esCont, n, i, h, r
  Set BuscaArbol = Nothing
  gBN = gBN + 1
  If gBN > 400 Or nivel > 12 Then Exit Function
  On Error Resume Next
  tp = ""
  tp = o.Type
  If tp = "GuiShell" Then
    st = ""
    st = o.SubType
    If st = "Tree" Then
      Set BuscaArbol = o
      Exit Function
    End If
  End If
  esCont = False
  esCont = o.ContainerType
  n = 0
  If esCont Then n = o.Children.Count
  Err.Clear
  For i = 0 To n - 1
    Set h = Nothing
    Set h = o.Children.ElementAt(CLng(i))
    If Not h Is Nothing Then
      Set r = BuscaArbol(h, nivel + 1)
      If Not r Is Nothing Then
        Set BuscaArbol = r
        Exit Function
      End If
    End If
    Err.Clear
  Next
End Function

' Abre las carpetas del arbol (solo despliega, no ejecuta nada) y lista sus nodos. Devuelve un trozo de JSON.
Function LeeArbol(arbol, topeNodos, topeSeg)
  Dim exp, keys, n, i, k, t0, cambio, trunc, esCarp, j, x, niv, id, c, col, cols, pasadas
  Set exp = CreateObject("Scripting.Dictionary")
  t0 = Timer
  trunc = False
  pasadas = 0
  On Error Resume Next
  Do
    cambio = False
    pasadas = pasadas + 1
    Set keys = Nothing
    Set keys = arbol.GetAllNodeKeys
    n = 0
    If Not keys Is Nothing Then n = keys.Count
    For i = 0 To n - 1
      If n >= topeNodos Or Lapso(t0) > topeSeg Then
        trunc = True
        Exit For
      End If
      k = ""
      k = keys.ElementAt(CLng(i))
      If k <> "" Then
        If Not exp.Exists(k) Then
          esCarp = False
          esCarp = arbol.IsFolderExpandable(k)
          If Err.Number <> 0 Then
            Err.Clear
            esCarp = arbol.IsFolder(k)
          End If
          If esCarp Then
            exp.Add k, 1
            arbol.ExpandNode k
            cambio = True
          Else
            exp.Add k, 0
          End If
        End If
      End If
      Err.Clear
    Next
  Loop While cambio And Not trunc And pasadas < 15
  Set keys = Nothing
  Set keys = arbol.GetAllNodeKeys
  n = 0
  If Not keys Is Nothing Then n = keys.Count
  col = ""
  j = ""
  c = 0
  For i = 0 To n - 1
    If c >= topeNodos Then
      trunc = True
      Exit For
    End If
    k = ""
    k = keys.ElementAt(CLng(i))
    x = ""
    x = arbol.GetNodeTextByKey(k)
    If x = "" Then
      If col = "" Then
        Set cols = Nothing
        Set cols = arbol.GetColumnNames
        If Not cols Is Nothing Then
          If cols.Count > 0 Then col = cols.ElementAt(0)
        End If
        If col = "" Then col = "-"
      End If
      If col <> "-" Then x = arbol.GetItemText(k, col)
    End If
    niv = 0
    niv = arbol.GetHierarchyLevel(k)
    esCarp = 0
    If exp.Exists(k) Then esCarp = exp(k)
    If c > 0 Then j = j & ","
    j = j & "{""k"":" & JS(k) & ",""n"":" & CLng(niv) & ",""c"":" & CLng(esCarp) & ",""x"":" & JS(Corta(x, 80)) & "}"
    c = c + 1
    Err.Clear
  Next
  id = ""
  id = arbol.Id
  Err.Clear
  LeeArbol = """id"":" & JS(IdCorto(id)) & ",""nodos"":[" & j & "],""truncado"":" & JB(trunc) & ",""pasadas"":" & pasadas
End Function

' Menu de la pantalla inicial (menu de usuario y favoritos). Con "nombres tecnicos" activado trae el codigo.
Function LeeMenu(ses)
  Dim usr, arbol, t0
  t0 = Timer
  Set usr = Nothing
  On Error Resume Next
  Set usr = ses.findById("wnd[0]/usr")
  Err.Clear
  On Error GoTo 0
  If usr Is Nothing Then
    LeeMenu = "{""estado"":""sin-pantalla""}"
    Exit Function
  End If
  gBN = 0
  Set arbol = BuscaArbol(usr, 0)
  If arbol Is Nothing Then
    LeeMenu = "{""estado"":""sin-arbol"",""objetos"":" & Vuelca(usr, TOPE_OBJ) & "}"
    Exit Function
  End If
  LeeMenu = "{""estado"":""ok""," & LeeArbol(arbol, TOPE_MENU_NODOS, TOPE_MENU_SEG) & ",""segundos"":" & Lapso(t0) & "}"
End Function

' Abre UNA transaccion del catalogo en la ventana propia, anota que paso y vuelve al inicio. No ejecuta nada.
Function Tantea(ses, tcode, tope, conArbol)
  Dim tx, prog, dyn, titulo, mt, mx, mi, mn, nv, clase, w1, tit1, obj1, objs, arbJ, sb, usr, arbol, low, cab, r
  cab = "{""tcode"":" & JS(tcode)
  If PrioridadDe(tcode) = 0 Then
    Tantea = cab & ",""clase"":""fuera-de-catalogo""}"
    Exit Function
  End If
  On Error Resume Next
  ses.findById("wnd[0]/tbar[0]/okcd").Text = "/n" & tcode
  ' Sin el comando escrito no se pulsa Intro.
  If Err.Number = 0 Then ses.findById("wnd[0]").sendVKey 0
  If Err.Number <> 0 Then
    gDetenidoPor = "error al abrir " & tcode
    Tantea = cab & ",""clase"":""error"",""detalle"":" & JS(Err.Number & " " & Err.Description) & "}"
    Err.Clear
    Exit Function
  End If
  EsperaLibre ses
  tx = ""
  tx = ses.Info.Transaction
  prog = ""
  prog = ses.Info.Program
  dyn = ""
  dyn = ses.Info.ScreenNumber
  titulo = ""
  titulo = ses.findById("wnd[0]").Text
  mt = ""
  mx = ""
  mi = ""
  mn = ""
  Set sb = Nothing
  Set sb = ses.findById("wnd[0]/sbar")
  If Not sb Is Nothing Then
    mt = sb.MessageType
    mx = sb.Text
    mi = sb.MessageId
    mn = sb.MessageNumber
  End If
  nv = 1
  nv = ses.Children.Count
  Err.Clear
  objs = "[]"
  arbJ = "null"
  tit1 = ""
  obj1 = "[]"
  low = LCase(mx & "")
  If nv > 1 Then
    clase = "emergente"
    Set w1 = Nothing
    Set w1 = ses.findById("wnd[1]")
    If Not w1 Is Nothing Then
      tit1 = w1.Text
      obj1 = Vuelca(w1, TOPE_OBJ_EMERGENTE)
      w1.sendVKey 12
      EsperaLibre ses
    End If
    gDetenidoPor = "emergente en " & tcode
  ElseIf UCase(tx) <> UCase(gTxCasa) And mt <> "E" And mt <> "A" Then
    clase = "abierta"
    Set usr = Nothing
    Set usr = ses.findById("wnd[0]/usr")
    If Not usr Is Nothing Then
      objs = Vuelca(usr, tope)
      If conArbol Then
        gBN = 0
        Set arbol = BuscaArbol(usr, 0)
        If Not arbol Is Nothing Then arbJ = "{" & LeeArbol(arbol, TOPE_ARBOL_NODOS, TOPE_ARBOL_SEG) & "}"
      End If
    End If
  ElseIf InStr(low, "autoriz") > 0 Or InStr(low, "authoriz") > 0 Then
    clase = "denegada"
  ElseIf InStr(low, "no existe") > 0 Or InStr(low, "not exist") > 0 Or InStr(low, "desconocid") > 0 Then
    clase = "no-existe"
  Else
    clase = "otro"
  End If
  Err.Clear
  r = cab & ",""clase"":" & JS(clase) & ",""transaccion"":" & JS(tx) & ",""programa"":" & JS(prog) & ",""dynpro"":" & JS(dyn) & _
    ",""titulo"":" & JS(Corta(titulo, 80)) & ",""msg"":{""tipo"":" & JS(mt) & ",""id"":" & JS(mi) & ",""num"":" & JS(mn) & _
    ",""texto"":" & JS(Corta(mx, 160)) & "}"
  If clase = "emergente" Then r = r & ",""emergente"":{""titulo"":" & JS(Corta(tit1, 80)) & ",""objetos"":" & obj1 & "}"
  If clase = "abierta" Then r = r & ",""objetos"":" & objs & ",""arbol"":" & arbJ
  Tantea = r & "}"
  If Not AlInicio(ses) Then
    If gDetenidoPor = "" Then gDetenidoPor = "no volvio al inicio tras " & tcode
  End If
End Function
