' sap-simulado.vbs - SAP GUI de mentira para probar sap-reconocer.vbs EN SECO (sin SAP). Solo clases y funciones:
' probar-en-seco.cjs lo pega al final del script y cambia GetObject("SAPGUI") por SimRot().
' Escenarios (/escenario:): normal, sin-objeto, sin-motor, sin-conexion, apagado-servidor, sin-sesion-iniciada,
' ocupadas, max-modos, emergente, denegadas.
' Prueba plomeria, NO SAP: los ids, tipos y mensajes reales se confirman en planta.

Dim gSimEsc

Sub SimAnota(linea)
  Dim f, ruta
  If Not WScript.Arguments.Named.Exists("bitacora") Then Exit Sub
  ruta = WScript.Arguments.Named("bitacora")
  Set f = CreateObject("Scripting.FileSystemObject").OpenTextFile(ruta, 8, True)
  f.WriteLine linea
  f.Close
End Sub

Function SimRot()
  Dim r
  gSimEsc = "normal"
  If WScript.Arguments.Named.Exists("escenario") Then gSimEsc = WScript.Arguments.Named("escenario")
  If gSimEsc = "sin-objeto" Then Err.Raise 429, "sim", "No se puede crear el objeto"
  Set r = New SimRotC
  Set SimRot = r
End Function

Function SimComp(id, tipo, texto, modificable)
  Dim c
  Set c = New SimCompC
  c.Id = id
  c.Tipo = tipo
  c.Text = texto
  c.Changeable = modificable
  Set SimComp = c
End Function

Class SimCol
  Private a, n
  Private Sub Class_Initialize()
    n = 0
    a = Array()
  End Sub
  Public Sub Agrega(o)
    ReDim Preserve a(n)
    If IsObject(o) Then Set a(n) = o Else a(n) = o
    n = n + 1
  End Sub
  Public Property Get Count()
    Count = n
  End Property
  Public Function ElementAt(i)
    If IsObject(a(i)) Then Set ElementAt = a(i) Else ElementAt = a(i)
  End Function
  Public Sub QuitaId(id)
    Dim b, m, i
    b = Array()
    m = 0
    For i = 0 To n - 1
      If a(i).Id <> id Then
        ReDim Preserve b(m)
        Set b(m) = a(i)
        m = m + 1
      End If
    Next
    a = b
    n = m
  End Sub
End Class

Class SimCompC
  Public Id, Tipo, Text, Changeable, SubType, Hijos
  Private Sub Class_Initialize()
    Set Hijos = Nothing
    SubType = ""
  End Sub
  Public Property Get [Type]()
    [Type] = Tipo
  End Property
  Public Property Get ContainerType()
    ContainerType = Not (Hijos Is Nothing)
  End Property
  Public Property Get Children()
    Set Children = Hijos
  End Property
  Public Sub Hijo(o)
    If Hijos Is Nothing Then Set Hijos = New SimCol
    Hijos.Agrega o
  End Sub
End Class

Class SimSbarC
  Public Id, Text, MessageType, MessageId, MessageNumber, Changeable
  Public Property Get [Type]()
    [Type] = "GuiStatusbar"
  End Property
  Public Property Get ContainerType()
    ContainerType = False
  End Property
  Public Sub Pon(tipo, clase, num, texto)
    MessageType = tipo
    MessageId = clase
    MessageNumber = num
    Text = texto
  End Sub
End Class

Class SimInfoC
  Public SystemName, Client, User, Language, Transaction, Program, ScreenNumber, SessionNumber
End Class

Class SimArbolC
  Public Id, Text, Changeable, SubType
  Private kk, tt, nv, pa, ca, ab, n
  Private Sub Class_Initialize()
    n = 0
    kk = Array()
    tt = Array()
    nv = Array()
    pa = Array()
    ca = Array()
    ab = Array()
    SubType = "Tree"
    Text = ""
    Changeable = False
  End Sub
  Public Property Get [Type]()
    [Type] = "GuiShell"
  End Property
  Public Property Get ContainerType()
    ContainerType = False
  End Property
  Public Sub Nodo(k, padre, nivel, carpeta, texto)
    ReDim Preserve kk(n)
    ReDim Preserve tt(n)
    ReDim Preserve nv(n)
    ReDim Preserve pa(n)
    ReDim Preserve ca(n)
    ReDim Preserve ab(n)
    kk(n) = k
    tt(n) = texto
    nv(n) = nivel
    pa(n) = padre
    ca(n) = carpeta
    ab(n) = False
    n = n + 1
  End Sub
  Private Function Ind(k)
    Dim i
    Ind = -1
    For i = 0 To n - 1
      If kk(i) = k Then Ind = i
    Next
  End Function
  Private Function Visible(i)
    Dim p
    Visible = True
    If pa(i) = "" Then Exit Function
    p = Ind(pa(i))
    If Not ab(p) Then
      Visible = False
    Else
      Visible = Visible(p)
    End If
  End Function
  Public Function GetAllNodeKeys()
    Dim c, i
    Set c = New SimCol
    For i = 0 To n - 1
      If Visible(i) Then c.Agrega kk(i)
    Next
    Set GetAllNodeKeys = c
  End Function
  Public Function IsFolderExpandable(k)
    IsFolderExpandable = ca(Ind(k))
  End Function
  Public Sub ExpandNode(k)
    SimAnota Id & " expande " & k
    ab(Ind(k)) = True
  End Sub
  Public Function GetNodeTextByKey(k)
    GetNodeTextByKey = tt(Ind(k))
  End Function
  Public Function GetHierarchyLevel(k)
    GetHierarchyLevel = nv(Ind(k))
  End Function
End Class

Class SimWndC
  Public Id, Text, Changeable, Ses, Num, Hijos
  Private Sub Class_Initialize()
    Set Hijos = New SimCol
    Changeable = False
  End Sub
  Public Property Get [Type]()
    If Num = 0 Then [Type] = "GuiMainWindow" Else [Type] = "GuiModalWindow"
  End Property
  Public Property Get ContainerType()
    ContainerType = True
  End Property
  Public Property Get Children()
    Set Children = Hijos
  End Property
  Public Sub sendVKey(k)
    SimAnota Id & " tecla " & k
    If Num = 0 And k = 0 Then Ses.Intro
    If Num = 1 And k = 12 Then Ses.CierraEmergente
  End Sub
End Class

Class SimSesC
  Public Id, Busy, Info, Con, Wnd0, Wnd1, Okcd, Sbar, UsrMenu, UsrTx
  Public Sub Arma(pId, pCon, usuario)
    Dim arbol, cont, shell, pre
    Id = pId
    Set Con = pCon
    Busy = False
    Set Wnd1 = Nothing
    Set Info = New SimInfoC
    Info.SystemName = "PRD"
    Info.Client = "300"
    Info.User = usuario
    Info.Language = "ES"
    Info.Transaction = "SESSION_MANAGER"
    Info.Program = "SAPLSMTR_NAVIGATION"
    Info.ScreenNumber = 100
    Info.SessionNumber = 1
    Set Wnd0 = New SimWndC
    Wnd0.Id = Id & "/wnd[0]"
    Wnd0.Num = 0
    Wnd0.Text = "SAP Easy Access"
    Set Wnd0.Ses = Me
    Set Okcd = SimComp(Id & "/wnd[0]/tbar[0]/okcd", "GuiOkCodeField", "", True)
    Set Sbar = New SimSbarC
    Sbar.Id = Id & "/wnd[0]/sbar"
    Sbar.Pon "", "", "", ""
    pre = Id & "/wnd[0]/usr"
    Set UsrMenu = SimComp(pre, "GuiUserArea", "", False)
    Set cont = SimComp(pre & "/cntlIMAGE_CONTAINER", "GuiCustomControl", "", False)
    Set shell = SimComp(pre & "/cntlIMAGE_CONTAINER/shellcont/shell", "GuiSplitterShell", "", False)
    Set arbol = New SimArbolC
    arbol.Id = pre & "/cntlIMAGE_CONTAINER/shellcont/shell/shellcont[0]/shell"
    arbol.Nodo "F00001", "", 0, True, "Favoritos"
    arbol.Nodo "F00002", "F00001", 1, False, "MB52 - Lista de stocks en almacen"
    arbol.Nodo "F00003", "F00001", 1, False, "IW29 - Visualizar avisos"
    arbol.Nodo "0000000002", "", 0, True, "Men" & ChrW(250) & " de usuario para " & usuario
    arbol.Nodo "0000000003", "0000000002", 1, True, "Avisos ""de planta"" \ PM"
    arbol.Nodo "0000000004", "0000000003", 2, False, "IW21 - Crear aviso"
    arbol.Nodo "0000000005", "0000000003", 2, False, "IW29 - Visualizar avisos"
    arbol.Nodo "0000000006", "0000000002", 1, False, "ZPM001 - Reporte de planta"
    shell.Hijo arbol
    cont.Hijo shell
    UsrMenu.Hijo cont
    Set UsrTx = SimComp(pre, "GuiUserArea", "", False)
    UsrTx.Hijo SimComp(pre & "/lblWERKS", "GuiLabel", "Centro", False)
    UsrTx.Hijo SimComp(pre & "/ctxtWERKS-LOW", "GuiCTextField", "", True)
    UsrTx.Hijo SimComp(pre & "/pwdCLAVE", "GuiPasswordField", "no-debe-salir", True)
  End Sub
  Public Property Get Children()
    Dim c
    Set c = New SimCol
    c.Agrega Wnd0
    If Not Wnd1 Is Nothing Then c.Agrega Wnd1
    Set Children = c
  End Property
  Public Function findById(pId)
    Select Case pId
      Case "wnd[0]"
        Set findById = Wnd0
      Case "wnd[0]/tbar[0]/okcd"
        If gSimEsc = "sin-okcd" Then Err.Raise 619, "sim", "The control could not be found by id."
        Set findById = Okcd
      Case "wnd[0]/sbar"
        Set findById = Sbar
      Case "wnd[0]/usr"
        If Info.Transaction = "SESSION_MANAGER" Then Set findById = UsrMenu Else Set findById = UsrTx
      Case "wnd[1]"
        If Wnd1 Is Nothing Then Err.Raise 619, "sim", "The control could not be found by id."
        Set findById = Wnd1
      Case Else
        Err.Raise 619, "sim", "The control could not be found by id."
    End Select
  End Function
  Public Sub CreateSession()
    SimAnota Id & " crea"
    If gSimEsc = "max-modos" Then Exit Sub
    Con.NuevaSesion Info.User
    If gSimEsc = "ventana-ajena" Then Con.NuevaSesion Info.User
    If gSimEsc = "falla-crear" Then Err.Raise 613, "sim", "CreateSession fallo"
  End Sub
  Public Sub CierraEmergente()
    Set Wnd1 = Nothing
  End Sub
  Public Sub Intro()
    Dim cmd, tc, permitidas
    cmd = Okcd.Text
    SimAnota Id & " intro " & cmd
    Okcd.Text = ""
    Sbar.Pon "", "", "", ""
    If Left(cmd, 2) <> "/n" Then Exit Sub
    tc = UCase(Mid(cmd, 3))
    If tc = "" Then
      Info.Transaction = "SESSION_MANAGER"
      Wnd0.Text = "SAP Easy Access"
      Exit Sub
    End If
    permitidas = "|MB52|MB51|ME2M|IW29|IH08|SU56|"
    If gSimEsc = "denegadas" Then permitidas = "|"
    If tc = "SE16N" Then
      Sbar.Pon "E", "S#", "343", "La transacci" & ChrW(243) & "n SE16N no existe"
    ElseIf InStr(permitidas, "|" & tc & "|") = 0 Then
      Sbar.Pon "E", "S#", "077", "No tiene autorizaci" & ChrW(243) & "n para la transacci" & ChrW(243) & "n " & tc
    Else
      Info.Transaction = tc
      Info.Program = "RM07MLBS"
      Info.ScreenNumber = 1000
      Wnd0.Text = "Pantalla de " & tc
      If gSimEsc = "emergente" And tc = "ME2M" Then
        Set Wnd1 = New SimWndC
        Wnd1.Id = Id & "/wnd[1]"
        Wnd1.Num = 1
        Wnd1.Text = "Informaci" & ChrW(243) & "n"
        Set Wnd1.Ses = Me
        Wnd1.Hijos.Agrega SimComp(Id & "/wnd[1]/usr/txtMENSAJE", "GuiTextField", "Aviso del sistema", False)
      End If
    End If
  End Sub
End Class

Class SimConC
  Public Id, Description, DisabledByServer, Hijos, Sig
  Private Sub Class_Initialize()
    Set Hijos = New SimCol
    DisabledByServer = False
    Sig = 0
  End Sub
  Public Property Get Children()
    Set Children = Hijos
  End Property
  Public Sub NuevaSesion(usuario)
    Dim s
    Set s = New SimSesC
    s.Arma Id & "/ses[" & Sig & "]", Me, usuario
    Sig = Sig + 1
    Hijos.Agrega s
  End Sub
  Public Sub CloseSession(pId)
    SimAnota pId & " cierra"
    Hijos.QuitaId pId
  End Sub
End Class

Class SimAppC
  Public Hijos
  Private Sub Class_Initialize()
    Set Hijos = New SimCol
  End Sub
  Public Property Get Children()
    Set Children = Hijos
  End Property
End Class

Class SimRotC
  Public Function GetScriptingEngine()
    Dim app, con, s
    If gSimEsc = "sin-motor" Then
      Set GetScriptingEngine = Nothing
      Exit Function
    End If
    Set app = New SimAppC
    If gSimEsc <> "sin-conexion" Then
      Set con = New SimConC
      con.Id = "/app/con[0]"
      con.Description = "PRD - Productivo"
      If gSimEsc = "apagado-servidor" Then
        con.DisabledByServer = True
      ElseIf gSimEsc = "sin-sesion-iniciada" Then
        con.NuevaSesion ""
      Else
        con.NuevaSesion "OPEREZ"
        Set s = con.Children.ElementAt(0)
        s.Info.Transaction = "MIGO"
        If gSimEsc = "ocupadas" Then s.Busy = True
      End If
      app.Hijos.Agrega con
    End If
    Set GetScriptingEngine = app
  End Function
End Class
