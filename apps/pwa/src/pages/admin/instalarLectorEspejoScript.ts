/**
 * Instalador del lector del espejo del grader (e1.21) que se copia desde Diagnóstico Matrix: trae un código de alta de un solo uso, deja el lector oculto con una tarea programada que lo arranca y lo repara, mantiene la sesión despierta, abre Matrix si no corre (y lo minimiza), rellena los huecos del espejo, lee el informe fusionado «Puerta 0 + Pieza pieza grader + extras» (piezas y Puerta 0 de una sola tabla) y lee «Puerta 0» (pasiva siempre; con el archivo ALTERNAR cambia de informe y vuelve verificando); acciona solo la casilla «Limitar», «Actualizar», con PERIODO la opción de periodo y con ALTERNAR los controles de nombre exacto «Puerta 0» y «Pieza pieza Grader»; manda su log a pedido (solo líneas de recuperar, periodo y ciclo).
 * Fuente: _HERRAMIENTAS/matrix-diagnostico/instalar-lector-espejo.ps1 (copiado TAL CUAL).
 * Si el .ps1 cambia, regenerar este archivo con generar-ts.mjs; no editarlo a mano.
 */
export const INSTALAR_LECTOR_ESPEJO_PS1 = `& {
  # Instalador del lector del espejo del grader (e1.12). Pegar TODO en PowerShell y Enter. Un solo pegado.
  # Este archivo lo genera armar-instalador.mjs: no editar a mano; editar lector-espejo.ps1 o vigilante-espejo.ps1 y regenerar.
  # Trae un código de alta de UN solo uso que vence en 25 min: al canjearlo, la función entrega la llave y el
  # código ya no sirve. La llave se guarda cifrada (DPAPI) y nunca se muestra.
  $ErrorActionPreference = 'Stop'
  $UTF8 = New-Object System.Text.UTF8Encoding($false)
  if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') {
    throw 'Este PowerShell no está en FullLanguage. Ábrelo normal (sin modo restringido) y vuelve a pegar.'
  }
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
  $ALTA = '@@ALTA@@'
  $URL_ALTA = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/espejoGraderIngesta'
  $TAREA = 'Espejo del grader'
  $dir = Join-Path $env:LOCALAPPDATA 'espejo-grader'
  $archivoLlave = Join-Path $dir 'llave.dat'
  $archivoDetener = Join-Path $dir 'DETENER'
  $vbs = Join-Path $dir 'vigilante.vbs'
  $vigilante = Join-Path $dir 'vigilante-espejo.ps1'
  $equipo = ([string]$env:COMPUTERNAME) -replace '[^A-Za-z0-9_-]', ''
  if ($equipo.Length -gt 40) { $equipo = $equipo.Substring(0, 40) }
  if (-not $equipo) { $equipo = 'PC' }
  New-Item -ItemType Directory -Force -Path $dir | Out-Null

  function Lector-Vivo {
    try { $m = [System.Threading.Mutex]::OpenExisting('Local\\EspejoGraderLector'); $m.Dispose(); return $true }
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

    # 2) Recién con la llave asegurada se detiene lo anterior (un código vencido no deja la planta sin lector).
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
# Lector del espejo del grader, contrato E1 (fuente: espejo-grader-e1-contrato.md).
# Corre OCULTO y en una sola instancia. Lee «Pieza pieza Grader» de Matrix CG por UI Automation y envía las
# filas-pieza nuevas a espejoGraderIngesta. Controles que acciona (y ningún otro, nunca datos):
#   1. las 2 fechas del rango (ValuePattern.SetValue): inicio = última pieza enviada - 10 min (o 00:00 de hoy),
#      fin = mañana 00:00; nunca más atrás que el corte por antigüedad;
#   2. la casilla «Limitar el informe…» (TogglePattern.Toggle), solo para desmarcarla;
#   3. el botón «Actualizar» (InvokePattern.Invoke);
#   4. e1.9, solo con el archivo <dir>\\PERIODO: la opción del combo de periodo (SelectionItemPattern.Select), una vez por
#      archivo, sin desplegar el combo.
#   5. e1.10, solo con el archivo <dir>\\ALTERNAR: la pestaña, el botón o la opción de menú de nombre EXACTO «Puerta 0» y
#      la de «Pieza pieza Grader» para volver (InvokePattern.Invoke; el menú se abre con ExpandCollapsePattern.Expand).
#      En «Puerta 0» solo desmarca «Limitar» y pulsa «Actualizar» una vez. Nunca lista, árbol ni combo.
#   6. e1.12, SOLO a pedido de la PWA («Recuperar Matrix») o con la regla «Recuperar solo» encendida: clic por mensaje
#      (PostMessage al HWND de Matrix, sin cursor ni teclado) en la categoría «Informes» y en su último ítem, rueda por
#      mensaje sobre esa lista, la opción «Últimas 24 horas» del combo de periodo (Select) y, con el permiso del pedido,
#      cerrar y abrir Matrix (solo el PID cuyo .exe es el de matrix-ruta.txt). Nunca escribe al grader.
#   7. e1.13: el combo de periodo con muescas de rueda por mensaje (PostMessage WM_MOUSEWHEEL al HWND de Matrix, sobre
#      el combo, sin desplegarlo, sin cursor ni teclado) cuando Select no toma «Últimas 24 horas».
# Si no encuentra EXACTAMENTE 2 fechas editables y 1 casilla «Limitar el informe», no toca ni el rango ni la casilla.
# Si Matrix no toma el rango nuevo, devuelve las fechas como estaban y sigue sin moverlas (clave «ajuste» del latido).
# e1.5: la casilla se revisa en cada «Actualizar» aunque las fechas fallen. Matrix (Qt) ignora la escritura de sus
# fechas por UI Automation: entonces «ajuste» = fechas-fijas y el fin del rango hay que moverlo a mano.
# Mientras corre pide a Windows que no suspenda el equipo ni apague la pantalla (SetThreadExecutionState, e1.7; e1.8 lo
# devuelve al salir y dice por qué falló). Con la sesión bloqueada igual intenta leer, no mueve el rango y lo informa
# («bloqueada», «pantalla»).
# Configuración por variables de entorno (opcionales): ESPEJO_URL, ESPEJO_CADA (s, 300), ESPEJO_FILTRO
# (matrix|marelec), ESPEJO_DIR (%LOCALAPPDATA%\\espejo-grader), ESPEJO_EQUIPO (nombre del PC),
# ESPEJO_ESPERA_RECARGA (s, 12), ESPEJO_TOPE_CICLO (s, 600), ESPEJO_TOPE_TRAMO (s, 90: la lectura de la
# tabla se corta en tramos y el siguiente ciclo la continúa), ESPEJO_HORAS_ATRAS (h, 16: no lee filas más
# viejas; 0 o negativo = sin corte), ESPEJO_RANGO_AUTO (0 = no mueve el rango ni la casilla, como e1.1).
# La llave vive cifrada (DPAPI) en <dir>\\llave.dat. Nunca se escribe en el log ni en pantalla.
# Sin Write-Host ni ventanas: todo va a <dir>\\lector.log.
# e1.4 — lectura en vivo a pedido: si la respuesta de un envío trae vivoSeg (botón «En vivo 15 min» del monitor), la
# espera entre ciclos baja a 60 s hasta ese plazo (nunca menos: Matrix tarda ~12 s en recargar) y vuelve sola a
# ESPEJO_CADA. El plazo se arma con los segundos que manda la función, no con el reloj de este PC. Latido: clave «vivo».
# e1.6 — recarga puntual de historia: con el archivo <dir>\\RECARGA el lector lee ENTERO el rango que Orel puso a mano
# en Matrix (sin el corte ESPEJO_HORAS_ATRAS), por tramos y lotes, con su propia ancla en <dir>\\recarga.json: el
# estado normal (estado.json) no se toca. En recarga no mueve las fechas (solo desmarca «Limitar» y pulsa «Actualizar»
# una vez) y no lee si «Limitar» sigue marcada. Al llegar al final borra RECARGA y recarga.json y vuelve solo al modo
# normal, buscando su ancla por contenido. Borrar RECARGA a medias la cancela. El servidor no duplica: cada fila lleva
# su #n por segundo y se une con arrayUnion por hora. Latido: clave «recarga».

$ErrorActionPreference = 'Continue'
# e1.7 — leer siempre, sin nadie en planta:
#   · Pantalla: pide a Windows que no apague la pantalla ni suspenda (SetThreadExecutionState con ES_DISPLAY_REQUIRED),
#     sin simular teclas ni mouse. Si la sesión se bloquea igual, lo informa con la hora y las políticas de bloqueo que
#     lee del registro (solo lectura; una política de TI no se evade). Latido: clave «pantalla».
#   · Matrix: si no corre, lo abre minimizado y sin activar con la misma ruta del proceso que vio antes (matrix-ruta.txt)
#     o el único .exe «Matrix» de la carpeta de Marelec. Como mucho una vez cada 30 min y 6 al día (abrir.json). No lo
#     cierra ni lo configura: si no abre el informe solo, el latido lo dice. ESPEJO_ABRIR_MATRIX=0 lo apaga. Clave «matrix».
#   · Huecos: compara las filas por hora de la tabla de Matrix (búsqueda binaria en los bordes de hora) con las que tiene
#     el espejo (GET ?conteos= a la función) y relee solo las horas que faltan, por tramos, entre los ciclos del turno: el
#     turno en curso va primero («Actualizar» al menos cada ESPEJO_CADA) y en modo vivo no se rellena. El servidor no
#     duplica (#n por segundo + arrayUnion). Solo dentro del rango que muestra Matrix: Qt ignora la escritura de las
#     fechas por UI Automation y el lector no teclea. Latido: clave «huecos» (filas releídas / filas de las horas con hueco).
#   · El error del ciclo va tal cual aunque la sesión esté bloqueada (antes se tapaba con «pantalla-bloqueada»).
#   · Recarga e1.6: el total del avance es el de la última tabla leída (antes salía «/0» si el ciclo fallaba).
# e1.8 — sesión despierta sin ventana aparte (probado a mano en planta el 23-11: con el pedido vivo no salió el
# protector de pantalla en ~10 min):
#   · El pedido de pantalla se hace desde el mismo lector oculto, al arrancar y en cada ciclo, en su único hilo.
#   · Si el tipo de Windows no se puede crear o Windows rechaza el pedido, la clave «pantalla» lo dice:
#     «no-pedida:<sin-tipo|rechazo|error>» (el detalle va al log una vez). Un tipo que ya existe no es error.
#   · Al salir limpio (DETENER, versión nueva, fin) devuelve el equipo a lo normal (solo ES_CONTINUOUS).

# e1.9 — periodo relativo del informe, APAGADO por defecto. Interruptor: el archivo <dir>\\PERIODO (vacío = la primera
# opción conocida: últimas 24 h, último día, turno actual, hoy; con texto = esa opción exacta). Borrarlo lo apaga, pero
# NO devuelve el combo a «Usuario definido»: eso se hace a mano en Matrix.
#   · Siempre (aunque esté apagado) mira el combo de periodo solo leyendo: su valor y las opciones que expone cerrado.
#   · Encendido elige una vez por archivo (marca en periodo-hecho.txt, sobrevive a reinicios), nunca durante una
#     recarga ni con la sesión bloqueada, y no elige si ya está en esa opción. Nunca despliega el combo ni teclea.
#     Probado el 23-11 contra Qt 5.15 y 6.12 de prueba: Select sobre la opción NO cambia un QComboBox; lo esperable en
#     planta es «no-cambia», y entonces la opción se elige a mano una vez.
#   · Con el informe fuera de «Usuario definido» (elegido por el lector o a mano) no escribe las fechas; si quedan de solo
#     lectura igual desmarca «Limitar». Tras un cambio de periodo re-ancla por contenido.
#   · Latido: clave «periodo» (24 de 24): «<estado>[:<opción>] valor=<valor> ops=<opciones>», tope 200.

# e1.10 — informe «Puerta 0» (el motivo real de cada pieza en gate 0). Va en envíos propios (informe 'p0') con su estado
# aparte (graderEspejoEstado.p0): el latido de pieza sigue con sus 24 claves.
#   · Pasiva (siempre): si Matrix ya muestra «Puerta 0» (alguien lo dejó ahí), la lee sin tocar nada: cuando cambia su
#     número de filas, cada 30 min o a pedido. El latido de pieza sigue diciendo «otro-informe».
#   · Alternancia, APAGADA por defecto. Interruptor: el archivo <dir>\\ALTERNAR (vacío = cualquier vía; con texto
#     pestana | boton | menu = solo esa). Cada hora, al cierre de turno (entre +10 y +55 min de las 07:00 y las 19:00) y a
#     pedido («Actualizar causas P0» en el monitor: la respuesta trae p0Pedido; se atiende una vez por pedido). Solo tras
#     un ciclo de pieza sano y enviado, nunca en recarga, con huecos por rellenar ni con la sesión bloqueada. Exige
#     exactamente un «Puerta 0» y un «Pieza pieza Grader» de la misma vía. Lee la tabla entera a memoria (tope
#     ESPEJO_TOPE_P0 s, 240), vuelve SIEMPRE a «Pieza pieza Grader» verificando el encabezado y recién entonces envía.
#     Si no vuelve, no reintenta: deja alternar-bloqueado.txt con la marca de ALTERNAR y no alterna más hasta que se
#     vuelva a escribir ALTERNAR. Una marca en p0.json avisa si el lector murió a medias: al arrancar intenta la vuelta.
#   · Con ALTERNAR apagado, un pedido se contesta «apagado» (sin filas) para que el monitor lo diga.
#   · Matrix reabierto por el lector: Qt suele ignorar el «minimizado» del arranque; durante 60 s el lector minimiza las
#     ventanas del proceso recién lanzado (WindowPattern.SetWindowVisualState). Sin verificar en planta.

# e1.11 — informe fusionado «Puerta 0 + Pieza pieza grader + extras» (una tabla, sin cambiar de informe).
#   · Se reconoce por nombre de columna: el encabezado trae, cada una EXACTAMENTE una vez, Especie, Lote, Fecha, Hora,
#     Turno, Gate, Cantidad de piezas, Calidad, Peso de las piezas, Error, Peso, Conservacion, Calibre y Producto. El
#     orden y las columnas extra dan igual (las extra se ignoran). Antes se prueban los dos encabezados exactos de
#     siempre; cualquier otra tabla sigue sin leerse («otro-informe»).
#   · Un mapa de columnas (Col, Fila-Celdas) proyecta cada fila a las 11 celdas de «Pieza pieza Grader»: ancla,
#     diccionarios, #n, huecos y recarga siguen igual. En los dos informes clásicos el mapa no existe (identidad).
#   · De cada fila con Gate 0 sale además la fila de «Puerta 0» (11 celdas + #n). «peso en Gr» no viene: se calcula
#     desde «Peso» («5,54 kg» -> «5.540», «0,31 kg» -> «310»); si no calza, la celda va vacía y se cuenta en el log.
#     El #n de Puerta 0 cuenta la fila p0 completa en su segundo, sembrado releyendo las filas de ese segundo que
#     quedan antes del tramo: da lo mismo que Filas-P0 sobre la tabla entera, se parta la lectura donde se parta.
#   · Cada lote envía primero sus filas p0 (informe 'p0', estado leido/parcial, via 'fusion') y después las de pieza;
#     el ancla avanza solo si salieron las dos (el servidor une con arrayUnion: reenviar no duplica). Igual en huecos
#     y en RECARGA.
#   · Relectura forzada: la primera vez que ve el fusionado (tras el clásico, o al arrancar sin la constancia
#     <dir>\\fusion-al-dia.txt) relee desde el corte por antigüedad, como cuando el ancla no calza, para que las últimas
#     horas salgan con su Puerta 0. Al ver el clásico borra la constancia. El modo clásico no la usa.
#   · Sin alternancia ni lectura pasiva: un pedido «Actualizar causas P0» fuerza esa relectura y se contesta «leido»,
#     con las filas p0 enviadas, recién cuando terminó completa; el pedido atendido viaja en los estados p0 siguientes.
#   · Semilla del #n: el segundo es el de la primera fila con fecha desde el inicio del tramo (una fila sin fecha justo
#     ahí no la corta).
#   · El fusionado medido el 05-12 no trae datos antes del 03-12 00:00: la historia antigua se recarga con el clásico.
#   · Tras «Actualizar» espera al menos 30 s (el informe tarda 12-13 s en cargar ~89 mil filas).
#   · Plomería probada; calidad sin verificar en planta (lectura por UIA de la tabla fusionada).
# e1.12 — recuperar Matrix a distancia: botón «Recuperar Matrix» de la ficha de Diagnóstico Matrix y regla «Recuperar solo».
#   · La respuesta de la función trae \`recuperar\` (ISO del pedido manual, vale 1 h), \`recuperarCerrar\` (permiso para cerrar
#     y abrir Matrix) y \`recuperarAuto\` (minutos de la regla automática; sin campo = apagada). El pedido se atiende UNA vez
#     (<dir>\\recuperar.json), salvo «espera-uso» y «bloqueada», que reintentan en el ciclo siguiente mientras siga vigente.
#   · Escalera de 6 peldaños que se detiene en el primero que falla, sin deshacer nada: 0 barreras (licencia en pantalla,
#     sesión bloqueada y PC usado hace menos de 10 min con GetLastInputInfo, solo en la regla automática desde e1.12.2), 1 Matrix abierto (misma vía y tope de 6/24 h
#     que e1.7, sin esperar los 30 min), 2 responde (Process.Responding y que el escaneo conteste; si no y el pedido lo
#     permite: CloseMainWindow, 20 s, Kill solo si sigue vivo; solo el PID del .exe de matrix-ruta.txt; 3 cierres/24 h en
#     cierres.json), 3 «Informes» desplegado, 4 clic por mensaje al último ítem habilitado de «Informes» (con rueda por
#     mensaje si queda fuera de la vista) y esperar el informe fusionado 30 s con 3 s de persistencia, 5 periodo «Últimas
#     24 horas» (si Matrix no lo toma sigue: «periodo-a-mano»), 6 Actualizar y re-anclar en el ciclo siguiente.
#   · Ventana minimizada: SW_SHOWNOACTIVATE antes del clic y SW_SHOWMINNOACTIVE después, pase lo que pase.
#   · Regla automática (solo con \`recuperarAuto\` > 0): si sin-matrix, sin-tabla, otro-informe o un ciclo reventado
#     persisten N min y el PC no se usa hace 10 min, hace los mismos peldaños SIN cerrar Matrix salvo que haya un pedido
#     vigente con permiso. Como mucho 1 cada 30 min y 6 en 24 h (recuperaciones.json). «Sin filas nuevas» nunca actúa.
#   · Con el periodo fuera de «Usuario definido», cada «Actualizar» re-ancla por contenido (el inicio de la tabla se corre).
#   · Clave «matrix» (tope 200): «recup <pedidoISO|auto> paso=N/6 <resultado> HH:mm»; sin claves nuevas en el latido.
#   · ESPEJO_RECUPERAR=0 apaga todo esto. Plomería probada con arnés; calidad sin verificar en planta.
# e1.13 — rango siempre al día y siempre el fusionado.
#   · Periodo por rueda: si Select no cambia el combo (Qt lo ignora), el lector manda muescas de rueda por mensaje al
#     centro del combo (lParam en coordenadas de PANTALLA; delta -120 = opción siguiente, +120 = anterior), una por vez,
#     y lee el valor tras cada una. La dirección sale del índice actual y el de destino en las opciones; si se pasa,
#     corrige en sentido contrario. Para al llegar, si el valor no cambia en 2 muescas seguidas o al tope (= nº de
#     opciones). Si no llega, vuelve con la misma rueda al valor de antes. Nunca despliega el combo. Ventana minimizada:
#     SW_SHOWNOACTIVATE antes y SW_SHOWMINNOACTIVE después, pase lo que pase. Vale para el peldaño 5 de recuperar y
#     para el archivo PERIODO de e1.9. Resultados nuevos de la clave «periodo»: elegida-rueda, rueda-no-cambia,
#     rueda-tope, rueda-sin-indice, rueda-sin-envio, rueda-error.
#   · Periodo en el ciclo normal (sin pedido): con el fusionado a la vista y el combo fuera de «Últimas 24 horas», la
#     elige antes de «Actualizar» (Select y, si no la toma, la rueda) y re-ancla. Como mucho 1 cada 30 min y 6 en 24 h
#     (periodo-rueda.json, anotado antes de actuar). Nunca en RECARGA (usa el rango que se puso a mano) ni con la
#     sesión bloqueada. No espera que el PC quede sin uso. ESPEJO_PERIODO_AUTO=0 lo apaga.
#   · Siempre el fusionado: el clásico «Pieza pieza Grader» se sigue leyendo igual (sin pérdida), pero la regla
#     «Recuperar solo» lo cuenta como «otro-informe» para su umbral (nunca durante una RECARGA) y vuelve al fusionado
#     con la escalera de e1.12. El pedido manual también lleva al fusionado aunque se vea el clásico.
#   · Sin claves nuevas en el latido: el resultado va en «periodo» y «matrix». Plomería probada con arnés y contra una
#     ventana Qt 5.15 de laboratorio; calidad sin verificar en planta (que el combo de Marelec acepte la rueda).
# e1.14 — la tabla vacía ya no deja al lector bloqueado (07-12: tras un día de planta detenida).
#   · En Qt 5, una tabla con 0 filas no entrega encabezados por TablePattern, pero los conserva como hijos «Header» de la
#     grilla: con 0 filas se leen de ahí (Encabezados-Hijos) y el fusionado vacío se reconoce. Entre grillas con las
#     mismas filas gana la que tiene más columnas.
#   · Errores nuevos: «sin-filas» (el fusionado está a la vista y vacío: el lector sigue pulsando «Actualizar»; no dispara
#     «Recuperar solo», una planta detenida no es una falla) y «tabla-vacia» (0 filas y ningún encabezado por ninguna vía:
#     no se sabe qué informe es; sí dispara «Recuperar solo»). Con «tabla-vacia» el ciclo igual pulsa «Actualizar».
#   · Último recurso con cualquiera de los dos: el periodo «Última semana» (mismo cupo de periodo-rueda.json: 1 cada 30 min
#     y 6 en 24 h; nunca en RECARGA ni con bloqueo). Con «Última semana» puesta, Periodo-Auto vuelve a «Últimas 24 horas»
#     solo si la tabla tiene filas de las últimas 20 h o si el rango ya terminó, y deja siempre un cupo para ampliar.
#   · Recuperar, paso 4: con la tabla sin columnas no prueba otros informes (no sabe si es el equivocado): amplía el periodo
#     en ese y, si sigue igual, lo devuelve y se detiene con «tabla-vacia». Si probó otros y ninguno era, vuelve a pulsar
#     el último. El diagnóstico suma filas, columnas, grillas, «Limitar», inicio del rango y ventanas de Matrix.
#   · Probado contra una tabla Qt 5.15 de laboratorio; sin verificar en el Matrix de planta.
# e1.14.1 — recuperar Matrix busca el informe fusionado por NOMBRE (07-12: en planta pulsó los 3 últimos ítems y ninguno).
#   · Peldaño 4: el ítem de «Informes» se busca por nombre, «Puerta 0 + Pieza pieza grader + extras» (normalizado; nunca
#     «Pieza pieza Grader» ni «Puerta 0» solos). Hallado, se pulsa SOLO ese; si la tabla queda sin columnas (planta sin
#     producción: Qt 5 no da encabezados con 0 filas) se detiene con «fusionado-sin-columnas» y pide re-anclar, sin
#     probar otros informes. La posición (del último hacia arriba, sin el clásico) queda solo de respaldo sin nombre.
#   · La ventana de Matrix se restaura y se ACTIVA antes de pulsar (AttachThreadInput + SetForegroundWindow, sin teclado
#     ni mouse) y se espera hasta 10 s a que la tabla tenga columnas. Al terminar se vuelve a minimizar si lo estaba.
#   · El diagnóstico de la clave «matrix» suma nom=<ítem hallado>/<ítems con nombre>, fg=<ventana al frente> y los nombres
#     de los ítems vistos, recortados (pulsados primero, luego los de puerta/pieza/extra, luego los últimos), sin pasar
#     de 200. La lista entera va a lector.log. Sin claves nuevas en el latido (ya son 24).
# e1.15 — por qué se bloqueó la sesión (07-12: el sábado 05-12 a las 16:10 quedó bloqueada hasta el lunes).
#   · Microsoft documenta que SetThreadExecutionState «no impide que se ejecute el protector de pantalla»: el pedido de
#     pantalla despierta de e1.7/e1.8 no frena un protector con contraseña (la política de TI de 300 s).
#   · Con la sesión abierta, cada ciclo guarda una muestra: segundos sin uso (GetLastInputInfo) y si corre un «.scr». Al
#     ver un bloqueo nuevo lo clasifica (Motivo-Bloqueo) con esa muestra, la inactividad de ahora y, si se puede leer sin
#     ser administrador, los eventos 4802/4800 del registro Security (si no se puede, se ignora sin ruido).
#   · Resultado en la clave «pantalla», sin clave nueva: 'motivo=protector|manual|incierto(scr,inact=Ns,previa=Ns,ev=N)'
#     justo después de la fecha del bloqueo. La evidencia cruda queda en lector.log. Sin administrador, solo lecturas.
#   · Va sobre e1.14 y e1.14.1: se construyó en paralelo y se unió encima.
# e1.16 — «Recuperar solo» reinicia Matrix y actúa enseguida tras abrirlo (07-12: dos escaleras fallidas en el paso 4).
#   · Reinicio: si la recuperación AUTOMÁTICA falla 2 veces seguidas porque el fusionado no carga o Matrix no responde, la
#     cierra (CloseMainWindow; Kill solo si sigue viva a los 20 s), la abre y completa la escalera. Solo si las Baader
#     producen, nadie usa el PC hace 10 min, sin licencia, sin bloqueo, sin RECARGA, con la ruta guardada y con cupo para
#     reabrir. Tope común con el botón: 3 cierres en 24 h (cierres.json). El contador (recuperar-fallas.txt) sobrevive al
#     reinicio del lector y vuelve a 0 al recuperarse o al reiniciar Matrix.
#   · «Las Baader producen» es \`baaderProduce\` de la respuesta de la función; ausente o con el último envío fallido = no.
#   · «sin-filas» 30 min seguidos con las Baader produciendo cuenta como falla recuperable, y la escalera exige ver filas
#     tras «Actualizar» («detenido:sin-filas» si no). Con la planta detenida no hace nada.
#   · Si el lector acaba de abrir Matrix y quedó en otro informe, recupera sin esperar los N min ni los 30 de espacio, una
#     vez por apertura; siguen el tope diario, el uso del PC y el interruptor.
#   · Textos nuevos de «matrix»: reiniciando, recuperado-reinicio…, detenido:reinicio-…, detenido:sin-filas, no-cerro y
#     sin-registro. Sin claves nuevas en el latido.
#   · Plomería probada con arnés; sin verificar en el Matrix de planta.
# e1.16.1 — leer lector.log a distancia (07-12: dudas del paso 4 y de «Recuperar solo» sin ir a planta).
#   · Botón «Pedir log» de la ficha (graderEspejoPedidoLog/{linea}, solo admin): la función lo devuelve como \`logPedido\`
#     (1 h) y \`logHasta\` opcional; el lector manda una vez, en un envío aparte \`{ log }\`, las líneas de «recuperar:»,
#     «periodo» y «ciclo:» de lector.log.1 y lector.log hasta esa hora (80/30/40 como mucho). Quedan en
#     graderEspejoLog/{linea}. Sin la llave ni rutas del usuario; cada línea hasta 1500 caracteres (cabeza y cola).
#   · «Recuperar solo» anota cuándo empieza a contar y cuándo espera por el cupo de 30 min (antes no dejaba línea).
#   · Sin claves nuevas en el latido (ya son 24).
# e1.16.2 — «Pedir log» llegaba como UNA sola línea (07-12, en planta: HTTP 400 «línea no válida»).
#   · Atiende-Log hacía [string[]]@(Lineas-Log …): el @() envolvía el arreglo y el cast lo unía con espacios. Ahora
#     [string[]](Lineas-Log …): una entrada por línea del log, cada una hasta 1500 caracteres.
#   · Sin claves nuevas en el latido.
# e1.17 — en vivo, 10 s entre lecturas en vez de 60 (07-12, Orel: gates y Puerta 0 lo más al día posible).
#   · La lectura sigue tomando ~43 s (no se toca la espera de 30 s del fusionado): el ciclo baja de ~101 a ~53 s.
#   · Tras un ciclo con error, un envío fallido o la sesión bloqueada, vuelve a 60 s. Recarga y Matrix recién abierto, igual que antes.
# e1.18 — «Recuperar» tras el 07-12 (Matrix quedó en otro informe y con otra lista en «Informes»).
#   · Sin nombre que calce y con otra cantidad de informes que la última buena (lista-informes.txt; sin archivo, los 23 de
#     planta), no pulsa nada: «detenido:lista-distinta». La lista buena se aprende al recuperar y, si falta o está en duda,
#     mirando «Informes» (sin clics) cuando el fusionado se lee bien.
#   · Con las Baader paradas los intentos automáticos no gastan los 6 del día: llevan cuenta propia (3 en 24 h, en
#     recuperaciones-paradas.json) y el mismo espacio de 30 min. Agotada: «espera-baader».
#   · Si «Informes» no abre: un segundo clic (tras 5 s y mirando antes, para no plegarlo), las ventanas de Matrix al log, y
#     cuenta como falla para el reinicio automático. «lista-distinta» también cuenta.
#   · El selector de equipo de Matrix (arriba a la derecha: STATICGRADER1 [3943] | YAL [3942] | CARGACAMIONES [2090]) cambia la
#     lista de «Informes». Antes del paso 3, si no está en [3943], la recuperación lo lleva con la rueda por mensaje y
#     comprueba el valor; si no llega, «detenido:otro-equipo» y no pulsa informes. Los combos quedan en lector.log.
#   · Toda rueda mira ese selector tras cada muesca y se corta si cambió o dejó de leerse (07-12, 07:05: 2 muescas y valor vacío).
#   · Sin claves nuevas en el latido. Plomería probada con arnés; sin verificar en el Matrix de planta.
# e1.19 — «Recuperar» elige la Grader con el desplegable (07-12 12:59: la rueda no movió el selector de equipo).
#   · Con el botón y con «Recuperar solo», y solo el selector de equipo (el de periodo no se despliega): si la rueda no lo lleva
#     a [3943], abre la lista con un clic por mensaje (o Invoke de UI Automation), hace clic en la opción que se ve dentro de
#     esa ventana y comprueba el valor. La lista se cierra y se comprueba siempre. Cada paso queda en el log («recuperar:»).
#   · Si falla: «detenido:otro-equipo|…,r=<rueda>+<no-abrio | opcion-no-visible | no-tomo-clic | no-persiste | lista-abierta…>».
#   · Sin claves nuevas en el latido. Sin verificar en el Matrix de planta (Qt 5).
# e1.20 — «Informes» no abre con la Grader ya elegida (07-12 14:05: Matrix tenía otra ventana a la vista, sin título).
#   · Con el botón «Recuperar» y la casilla de cerrar marcada, si «Informes» no abre: cierra y abre Matrix UNA vez y repite la
#     escalera, con el mismo tope de 3 cierres en 24 h. Como pedido manual, no exige Baader produciendo ni el PC sin uso.
#   · Antes de reiniciar deja en el log qué es cada ventana extra de Matrix (solo lectura: no pulsa nada en ella).
#   · Sin claves nuevas en el latido. Sin verificar en el Matrix de planta.
# e1.21 — «Recuperar solo» deja de rendirse (07-12: «tope-diario» de 09:00 a 14:10, con los 6 intentos gastados por otra versión).
#   · Cada versión nueva parte con la cuenta de intentos en cero (recuperaciones.json); el tope sigue en 6 en 24 h.
#   · Con el tope gastado y las Baader produciendo: 1 intento cada 3 h (antes, ninguno).
#   · Si «Informes» no abre o no llega a la Grader, reinicia Matrix a la PRIMERA falla, con todas las barreras de e1.16.
#   · El último resultado se guarda 1 h y se repite tras reiniciar el lector (antes se borraba al actualizarse).
#   · Sin claves nuevas en el latido. Sin verificar en el Matrix de planta.
$VERSION = 'e1.21'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
try {
  Add-Type -AssemblyName UIAutomationClient -ErrorAction Stop
  Add-Type -AssemblyName UIAutomationTypes -ErrorAction Stop
} catch { }

# ---- Parámetros ----
$URL_CONTRATO = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/espejoGraderIngesta'
$url = $URL_CONTRATO
if ($env:ESPEJO_URL) { $url = $env:ESPEJO_URL }
$cada = 300
if ($env:ESPEJO_CADA) { $cada = [double]$env:ESPEJO_CADA }
$filtro = 'matrix|marelec'
if ($env:ESPEJO_FILTRO) { $filtro = $env:ESPEJO_FILTRO }
$dir = Join-Path $env:LOCALAPPDATA 'espejo-grader'
if ($env:ESPEJO_DIR) { $dir = $env:ESPEJO_DIR }
$esperaRecarga = 12
if ($env:ESPEJO_ESPERA_RECARGA) { $esperaRecarga = [double]$env:ESPEJO_ESPERA_RECARGA }
$topeCiclo = 600
if ($env:ESPEJO_TOPE_CICLO) { $topeCiclo = [double]$env:ESPEJO_TOPE_CICLO }
$topeTramo = 90
if ($env:ESPEJO_TOPE_TRAMO) { $topeTramo = [double]$env:ESPEJO_TOPE_TRAMO }
$horasAtras = 16
if ($env:ESPEJO_HORAS_ATRAS) { $horasAtras = [double]$env:ESPEJO_HORAS_ATRAS }
$rangoAuto = ($env:ESPEJO_RANGO_AUTO -ne '0')
# e1.7: abrir Matrix si no corre (0 = no), carpeta donde buscar su .exe, tope por ciclo del relleno de huecos (s) y
# cada cuánto se piden los conteos del espejo a la función (min).
$abrirMatrix = ($env:ESPEJO_ABRIR_MATRIX -ne '0')
$carpetaMatrix = Join-Path ([string]\${env:ProgramFiles(x86)}) 'Marelec Food Technologies\\MATRIX CG'
if ($env:ESPEJO_CARPETA_MATRIX) { $carpetaMatrix = $env:ESPEJO_CARPETA_MATRIX }
$topeHueco = 90
if ($env:ESPEJO_TOPE_HUECO) { $topeHueco = [double]$env:ESPEJO_TOPE_HUECO }
$minConteos = 30
if ($env:ESPEJO_MIN_CONTEOS) { $minConteos = [double]$env:ESPEJO_MIN_CONTEOS }
# e1.10: tope de la lectura de «Puerta 0» (s).
$topeP0 = 240
if ($env:ESPEJO_TOPE_P0) { $topeP0 = [double]$env:ESPEJO_TOPE_P0 }
# e1.12: ESPEJO_RECUPERAR=0 apaga el botón «Recuperar Matrix» y la regla «Recuperar solo».
$recuperarOk = ($env:ESPEJO_RECUPERAR -ne '0')
# e1.13: ESPEJO_PERIODO_AUTO=0 apaga la elección de «Últimas 24 horas» en el ciclo normal.
$periodoAuto = ($env:ESPEJO_PERIODO_AUTO -ne '0')
$equipo =([string]$env:COMPUTERNAME) -replace '[^A-Za-z0-9_-]', ''
if ($env:ESPEJO_EQUIPO) { $equipo = ([string]$env:ESPEJO_EQUIPO) -replace '[^A-Za-z0-9_-]', '' }
if ($equipo.Length -gt 40) { $equipo = $equipo.Substring(0, 40) }
if (-not $equipo) { $equipo = 'PC' }

# Informes aceptados: solo el encabezado EXACTO. Cualquier otra tabla no se lee.
$INFORMES = @{
  'Pieza pieza Grader' = @('Fecha', 'Hora', 'Peso de las piezas', 'Cantidad de piezas', 'Lote', 'Gate', 'Calidad', 'Conservacion', 'Calibre', 'Producto', 'Turno')
  # e1.10: solo se lee pasiva o con ALTERNAR; Fecha y Hora van en las columnas 2 y 3.
  'Puerta 0' = @('Especie', 'Lote', 'Fecha', 'Hora', 'Turno', 'Gate', 'Cantidad de piezas', 'Calidad', 'Peso de las piezas', 'Error', 'peso en Gr')
}
# e1.11: columnas que debe traer el informe fusionado, cada una exactamente una vez (por nombre, en cualquier orden).
$COLUMNAS_FUSION = @('Especie', 'Lote', 'Fecha', 'Hora', 'Turno', 'Gate', 'Cantidad de piezas', 'Calidad', 'Peso de las piezas', 'Error', 'Peso', 'Conservacion', 'Calibre', 'Producto')
# e1.11: espera mínima tras «Actualizar» con el fusionado en pantalla (s).
$ESPERA_FUSION = 30
$FORMATO_FECHA = '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$'
$LIMITE_LOG = 1MB
$LOTE_MAX = 2000
# e1.4: espera en modo vivo y tope del plazo que acepta (la regla de Firestore ya limita a 30 min).
$ESPERA_VIVO = 10
# e1.17: la espera de antes, para lo que no es una lectura en vivo sana.
$ESPERA_MINUTO = 60
$VIVO_TOPE_SEG = 1800
$archivoLog = Join-Path $dir 'lector.log'
$archivoEstado = Join-Path $dir 'estado.json'
$archivoDetener = Join-Path $dir 'DETENER'
$archivoLlave = Join-Path $dir 'llave.dat'
# e1.6: orden de recarga de historia y el ancla propia de esa recarga.
$archivoRecarga = Join-Path $dir 'RECARGA'
$archivoRecargaEstado = Join-Path $dir 'recarga.json'
# e1.9: interruptor del periodo relativo y la marca de que ya se resolvió con ese archivo.
$archivoPeriodo = Join-Path $dir 'PERIODO'
$archivoPeriodoHecho = Join-Path $dir 'periodo-hecho.txt'
# E1.3: el vigilante (tarea programada) lee latido.txt y lector.pid; REVOCADA le dice que borre la tarea;
# lector-nuevo.ps1 + nuevo.json son una versión ya bajada y verificada que el vigilante pone en marcha.
$archivoLatido = Join-Path $dir 'latido.txt'
$archivoPid = Join-Path $dir 'lector.pid'
$archivoRevocada = Join-Path $dir 'REVOCADA'
$archivoNuevo = Join-Path $dir 'lector-nuevo.ps1'
$archivoNuevoInfo = Join-Path $dir 'nuevo.json'
$archivoRechazadas = Join-Path $dir 'rechazadas.txt'
$archivoActualiz = Join-Path $dir 'actualiz.txt'
# e1.7: ruta del Matrix que se vio corriendo y registro de las veces que el lector lo abrió.
$archivoRutaMatrix = Join-Path $dir 'matrix-ruta.txt'
$archivoAbrir = Join-Path $dir 'abrir.json'
# e1.10: interruptor de la alternancia a «Puerta 0», su bloqueo tras una vuelta fallida y el estado de Puerta 0.
$archivoAlternar = Join-Path $dir 'ALTERNAR'
$archivoAlternarBloq = Join-Path $dir 'alternar-bloqueado.txt'
$archivoP0 = Join-Path $dir 'p0.json'
# e1.11: constancia de que el fusionado ya se releyó entero desde el corte y se sigue viendo (se borra al ver el clásico).
$archivoFusion = Join-Path $dir 'fusion-al-dia.txt'
# e1.12: último pedido de recuperar atendido, cierres de Matrix de las últimas 24 h y recuperaciones automáticas.
$archivoRecuperar = Join-Path $dir 'recuperar.json'
$archivoCierres = Join-Path $dir 'cierres.json'
$archivoRecuperaciones = Join-Path $dir 'recuperaciones.json'
# e1.16: fallas seguidas de la recuperación automática.
$archivoFallas = Join-Path $dir 'recuperar-fallas.txt'
# e1.18: cantidad de informes de la última lista buena, e intentos automáticos con las Baader paradas.
$archivoLista = Join-Path $dir 'lista-informes.txt'
$archivoRecupParadas = Join-Path $dir 'recuperaciones-paradas.json'
# e1.21: versión que abrió la cuenta de recuperaciones.json, y el último resultado de recuperar (para repetirlo al reiniciar).
$archivoRecupVersion = Join-Path $dir 'recuperaciones-version.txt'
$archivoRecupTexto = Join-Path $dir 'recuperar-texto.txt'
# e1.13: intentos de elegir el periodo en el ciclo normal (últimas 24 h).
$archivoPeriodoRueda = Join-Path $dir 'periodo-rueda.json'
# e1.16.1: último pedido de log atendido.
$archivoLogPedido = Join-Path $dir 'log-pedido.txt'
$TAREA ='Espejo del grader'
if ($env:ESPEJO_TAREA) { $TAREA = $env:ESPEJO_TAREA }
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$AE = [System.Windows.Automation.AutomationElement]
$WALK = [System.Windows.Automation.TreeWalker]::ControlViewWalker
$script:llave = ''
# e1.11: relectura forzada del fusionado y el pedido de Puerta 0 que espera esa relectura.
$script:fusionRel = ''
$script:fusionRelHecha = $false
$script:p0Relectura = 0
$script:pedidoFusion = ''
$script:filtroProc = $filtro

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

# Lanza 'DETENER' si el archivo de parada existe. Se usa entre pasos y en las esperas.
function Revisa-Detener {
  if (Test-Path -LiteralPath $archivoDetener) { throw 'DETENER' }
}

function Espera([double]$seg) {
  $fin = (Get-Date).AddSeconds($seg)
  Revisa-Detener
  while ((Get-Date) -lt $fin) {
    $falta = ($fin - (Get-Date)).TotalMilliseconds
    Start-Sleep -Milliseconds ([int][math]::Min(1000, [math]::Max(50, $falta)))
    Revisa-Detener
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

# ---- Estado (ancla y conteos) ----
function Estado-Nuevo {
  return @{ ancla = $null; piezas = 0; primera = ''; ultima = ''; sec = ''; conteos = @() }
}
function Carga-Estado([string]$archivo = $archivoEstado) {
  $e = Estado-Nuevo
  if (-not (Test-Path -LiteralPath $archivo)) { return $e }
  try {
    $j = Get-Content -LiteralPath $archivo -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($j.ancla) { $e.ancla = @{ idx = [int]$j.ancla.idx; texto = [string]$j.ancla.texto } }
    $e.piezas = [int]$j.piezas
    $e.primera = [string]$j.primera
    $e.ultima = [string]$j.ultima
    $e.sec = [string]$j.sec
    $lista = New-Object System.Collections.Generic.List[object]
    foreach ($p in @($j.conteos)) { if ($p) { $lista.Add(@{ k = [string]$p.k; n = [int]$p.n }) } }
    $e.conteos = $lista.ToArray()
  } catch {
    Log ((Split-Path -Leaf $archivo) + ' ilegible: se relee todo')
    return (Estado-Nuevo)
  }
  return $e
}
function Guarda-Estado($e, [string]$archivo = $archivoEstado) {
  try {
    $txt = ConvertTo-Json -InputObject $e -Depth 5
    $tmp = $archivo + '.tmp'
    [IO.File]::WriteAllText($tmp, $txt, $UTF8)
    Move-Item -LiteralPath $tmp -Destination $archivo -Force
  } catch { Log ((Split-Path -Leaf $archivo) + ' no guardado: ' + $_.Exception.Message) }
}

# ---- UI Automation: búsqueda (reutiliza la forma de la prueba de vida) ----
function Recorre($e, [int]$nivel, $acc, $reloj) {
  if ($acc.visitados -ge 4000 -or $nivel -gt 16 -or $reloj.Elapsed.TotalSeconds -gt 20) { $acc.cortado = $true; return }
  $acc.visitados++
  try {
    $nom = [string]$e.Current.Name
    $tipo = [string]$e.Current.ControlType.ProgrammaticName
    # Licencia: solo texto visible (no menús), para no bloquear por una palabra de menú.
    if ($tipo -in @('ControlType.Text', 'ControlType.Document') -and $nom -match '(?i)licen|hardware') { $acc.licencia = $true }
    if ([bool]$e.GetCurrentPropertyValue($AE::IsGridPatternAvailableProperty)) { $acc.grillas.Add($e); return }
    if ($tipo -eq 'ControlType.CheckBox') {
      $estadoCb = '?'
      try { $estadoCb = [string]$e.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState } catch { }
      $acc.casillas.Add(@{ nombre = $nom; estado = $estadoCb; el = $e })
    } elseif ([bool]$e.GetCurrentPropertyValue($AE::IsValuePatternAvailableProperty)) {
      $val = ''
      $soloLectura = $true
      try {
        $vp = $e.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern)
        $val = [string]$vp.Current.Value
        $soloLectura = [bool]$vp.Current.IsReadOnly
      } catch { }
      if ($val -match $FORMATO_FECHA) {
        $acc.fechas.Add($val)
        if ($null -ne $acc.campos) { $acc.campos.Add(@{ el = $e; val = $val; soloLectura = $soloLectura }) }
      }
    }
  } catch { return }
  $h = $null
  try { $h = $WALK.GetFirstChild($e) } catch { }
  $k = 0
  while ($h -and $k -lt 200) {
    Recorre $h ($nivel + 1) $acc $reloj
    $k++
    try { $h = $WALK.GetNextSibling($h) } catch { $h = $null }
  }
}

function Escanea($acc, $reloj) {
  $raiz = $AE::RootElement
  $procs = @(Get-Process | Where-Object { $_.ProcessName -match $script:filtroProc })
  $acc.procesos = $procs.Count
  # e1.7: la ruta del Matrix que corre queda guardada para volver a abrirlo si se cierra.
  foreach ($p in $procs) { try { Recuerda-Matrix ([string]$p.Path) } catch { } }
  foreach ($p in $procs) {
    try {
      $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $p.Id)
      $vents = $raiz.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)
      foreach ($v in $vents) { Recorre $v 0 $acc $reloj }
    } catch { }
  }
}

function Celda($gp, [int]$r, [int]$c) {
  try {
    $it = $gp.GetItem($r, $c)
    if (-not $it) { return $null }
    $t = [string]$it.Current.Name
    if (-not $t) { try { $t = [string]$it.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { } }
    return $t
  } catch { return $null }
}

# e1.11: columna real de la celda k (0..10) del contrato de pieza. Sin mapa (los informes clásicos) es la misma k.
function Col([int]$k) {
  if ($script:mapa) { return [int]$script:mapa[$k] }
  return $k
}

# Lee las 11 celdas de una fila, ya sin espacios sobrantes. e1.11: por el mapa de columnas si lo hay.
function Fila-Celdas($gp, [int]$r) {
  $c = New-Object 'string[]' 11
  $m = $script:mapa
  for ($k = 0; $k -lt 11; $k++) { $c[$k] = ([string](Celda $gp $r $(if ($m) { [int]$m[$k] } else { $k }))).Trim() }
  return , $c
}

# Encabezado idéntico a la lista blanca (mismas columnas, mismo orden).
function Calza-Encabezado($enc, $esp) {
  $enc = @($enc)
  if ($enc.Count -ne $esp.Count) { return $false }
  for ($i = 0; $i -lt $esp.Count; $i++) { if ([string]$enc[$i] -ne $esp[$i]) { return $false } }
  return $true
}

# e1.11: mapa del informe fusionado, o $null si el encabezado no trae cada columna de $COLUMNAS_FUSION exactamente una
# vez (nombre completo, mayúsculas incluidas). pieza = columnas de las 11 celdas de «Pieza pieza Grader»; p0 = las 10
# primeras de «Puerta 0» (la 11.ª, «peso en Gr», sale de «Peso»).
function Mapa-Fusion($enc) {
  $enc = @($enc)
  $pos = @{}
  foreach ($n in $COLUMNAS_FUSION) {
    $i = -1
    for ($j = 0; $j -lt $enc.Count; $j++) {
      if ([string]::Equals(([string]$enc[$j]).Trim(), $n, [StringComparison]::Ordinal)) {
        if ($i -ge 0) { return $null }
        $i = $j
      }
    }
    if ($i -lt 0) { return $null }
    $pos[$n] = $i
  }
  $pz = [int[]]@($INFORMES['Pieza pieza Grader'] | ForEach-Object { $pos[$_] })
  $p0 = [int[]]@($INFORMES['Puerta 0'][0..9] | ForEach-Object { $pos[$_] })
  return @{ pieza = $pz; p0 = $p0; peso = [int]$pos['Peso'] }
}

# e1.11: «peso en Gr» de Puerta 0 desde «Peso» (total, «N,NN kg»): gramos enteros con punto de miles, solo con texto
# (no depende de la cultura del PC). «5,54 kg» -> «5.540»; «0,31 kg» -> «310». $null si no calza.
function Gramos-Fusion([string]$peso) {
  $m = [regex]::Match($peso, '^(\\d+),(\\d{2}) kg$')
  if (-not $m.Success) { return $null }
  $g = ($m.Groups[1].Value + $m.Groups[2].Value + '0').TrimStart('0')
  if (-not $g) { $g = '0' }
  return ($g -replace '(?<=\\d)(?=(\\d{3})+$)', '.')
}

# Foto de Matrix: informe, tabla más grande y campos. Devuelve error ('' si la tabla es «Pieza pieza Grader»).
# e1.14: encabezados de columna como hijos «Header» de la grilla, en orden. Qt no los entrega por TablePattern con 0 filas.
# Solo se llama con 0 filas (sin filas no hay encabezados verticales ni celdas que recorrer).
function Encabezados-Hijos($el, [int]$cols) {
  $l = New-Object System.Collections.Generic.List[string]
  try {
    $cond = New-Object System.Windows.Automation.OrCondition -ArgumentList @(
      (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Header)),
      (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::HeaderItem)))
    foreach ($h in $el.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)) {
      if ($cols -gt 0 -and $l.Count -ge $cols) { break }
      $l.Add(([string]$h.Current.Name).Trim())
    }
  } catch { }
  return $l.ToArray()
}

function Foto {
  $acc = @{ grillas = (New-Object System.Collections.Generic.List[object]); casillas = (New-Object System.Collections.Generic.List[object]); fechas = (New-Object System.Collections.Generic.List[string]); licencia = $false; visitados = 0; procesos = 0 }
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  Escanea $acc $reloj
  $f = @{ error = ''; el = $null; gp = $null; filas = 0; rango = [string[]]@(); limite = $false; p0 = $null; fusion = $false; licencia = $false }
  # e1.11: el mapa se rehace en cada foto; sin fusionado a la vista no queda ninguno (identidad).
  $script:mapa = $null
  $script:fusion = $null
  $f.rango = [string[]]@($acc.fechas | Select-Object -First 4)
  # e1.12: la pantalla de licencia se avisa aunque no haya tabla (la escalera de recuperar no hace clic con ella encima).
  $f.licencia = [bool]$acc.licencia
  # e1.12.1: encabezados que ve la foto (diagnóstico del peldaño 4 de recuperar).
  $f.enc = [string[]]@()
  $f.ncol = 0
  $f.limite = (@($acc.casillas | Where-Object { $_.nombre -match '(?i)limit' -and $_.estado -eq 'On' }).Count -gt 0)
  if ($acc.procesos -eq 0) { $f.error = 'sin-matrix'; return $f }
  $mejor = $null
  foreach ($g in $acc.grillas) {
    try {
      $gp = $g.GetCurrentPattern([System.Windows.Automation.GridPattern]::Pattern)
      $n = [int]$gp.Current.RowCount
      $nc = 0
      try { $nc = [int]$gp.Current.ColumnCount } catch { }
      if (-not $mejor -or $n -gt $mejor.Filas -or ($n -eq $mejor.Filas -and $nc -gt $mejor.Cols)) { $mejor = @{ El = $g; Gp = $gp; Filas = $n; Cols = $nc } }
    } catch { }
  }
  if (-not $mejor) { $f.error = 'sin-tabla'; return $f }
  if ($acc.licencia) { $f.error = 'licencia-en-pantalla'; return $f }
  $enc = @()
  try {
    $tp = $mejor.El.GetCurrentPattern([System.Windows.Automation.TablePattern]::Pattern)
    $enc = @($tp.Current.GetColumnHeaders() | ForEach-Object { ([string]$_.Current.Name).Trim() })
  } catch { }
  # e1.14: con 0 filas, los encabezados salen de los hijos de la grilla.
  if (@($enc).Count -eq 0 -and $mejor.Filas -eq 0) { $enc = @(Encabezados-Hijos $mejor.El $mejor.Cols) }
  $f.enc = [string[]]@($enc)
  $f.ncol = @($enc).Count
  $f.dfilas = [int]$mejor.Filas
  $f.dcols = [int]$mejor.Cols
  $f.dgrillas = [int]$acc.grillas.Count
  # e1.14: 0 filas y ningún encabezado: no se sabe qué informe es. La grilla va aparte, para llegar a «Actualizar» y al periodo.
  if ($mejor.Filas -eq 0 -and @($enc | Where-Object { $_ }).Count -eq 0) { $f.error = 'tabla-vacia'; $f.vacia = $mejor.El; return $f }
  $mf = $null
  # e1.11: primero los dos encabezados exactos de siempre; después el fusionado por nombre de columna.
  if (-not (Calza-Encabezado $enc $INFORMES['Pieza pieza Grader']) -and -not (Calza-Encabezado $enc $INFORMES['Puerta 0'])) { $mf = Mapa-Fusion $enc }
  if ($mf) {
    $script:mapa = $mf.pieza
    $script:fusion = $mf
    $f.fusion = $true
  } elseif (-not (Calza-Encabezado $enc $INFORMES['Pieza pieza Grader'])) {
    $f.error = 'otro-informe'
    # e1.10: con «Puerta 0» a la vista, su tabla queda para la lectura pasiva (el latido de pieza sigue «otro-informe»).
    if (Calza-Encabezado $enc $INFORMES['Puerta 0']) { $f.p0 = @{ el = $mejor.El; gp = $mejor.Gp; filas = $mejor.Filas } }
    return $f
  }
  $f.el = $mejor.El
  $f.gp = $mejor.Gp
  $f.filas = $mejor.Filas
  return $f
}

# Ventana de nivel superior que contiene la grilla.
function Ventana-De($el) {
  $x = $el
  for ($i = 0; $i -lt 40 -and $x; $i++) {
    try { if ($x.Current.ControlType.ProgrammaticName -eq 'ControlType.Window') { return $x } } catch { return $null }
    try { $x = $WALK.GetParent($x) } catch { return $null }
  }
  return $null
}

# Botón «Actualizar» (Name exacto, tipo Button) dentro de la ventana. Solo si hay exactamente uno.
function Boton-Actualizar($ventana) {
  if (-not $ventana) { return $null }
  $c = New-Object System.Windows.Automation.AndCondition -ArgumentList @(
    (New-Object System.Windows.Automation.PropertyCondition($AE::NameProperty, 'Actualizar')),
    (New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)))
  $lista = $ventana.FindAll([System.Windows.Automation.TreeScope]::Descendants, $c)
  if ($lista.Count -eq 1) { return $lista.Item(0) }
  return $null
}

# ---- E1.2: rango automático ----
# Ventana de nivel superior (hija directa del escritorio) que contiene la grilla: ahí viven las fechas y la casilla.
function Ventana-Raiz($el) {
  $x = $el
  $raiz = $AE::RootElement
  for ($i = 0; $i -lt 40 -and $x; $i++) {
    $p = $null
    try { $p = $WALK.GetParent($x) } catch { return $null }
    if (-not $p) { return $null }
    if ([System.Windows.Automation.Automation]::Compare($p, $raiz)) { return $x }
    $x = $p
  }
  return $null
}

# Busca los controles del rango. Solo vale si hay EXACTAMENTE 2 campos con fecha «yyyy-MM-dd HH:mm:ss»
# (inicio <= fin) y EXACTAMENTE 1 casilla «Limitar el informe…». error: '' | sin-controles | solo-lectura.
function Controles-Rango($ventana) {
  $r = @{ error = 'sin-controles'; desde = $null; hasta = $null; casilla = $null }
  if (-not $ventana) { return $r }
  $acc = @{ grillas = (New-Object System.Collections.Generic.List[object]); casillas = (New-Object System.Collections.Generic.List[object]); fechas = (New-Object System.Collections.Generic.List[string]); campos = (New-Object System.Collections.Generic.List[object]); licencia = $false; visitados = 0; procesos = 0 }
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  Recorre $ventana 0 $acc $reloj
  # Un recorrido cortado (tope de nodos, nivel o tiempo) no prueba que haya EXACTAMENTE 2 fechas: no se toca nada.
  if ($acc.cortado) { return $r }
  $lim = @($acc.casillas | Where-Object { $_.nombre -match '^\\s*Limitar el informe' })
  if ($acc.campos.Count -ne 2 -or $lim.Count -ne 1) { return $r }
  $d = $acc.campos[0]
  $h = $acc.campos[1]
  if ([string]::CompareOrdinal([string]$d.val, [string]$h.val) -gt 0) { return $r }
  # e1.9: con las fechas de solo lectura (p. ej. un periodo relativo) la casilla igual se entrega para desmarcarla.
  if ($d.soloLectura -or $h.soloLectura) { $r.error = 'solo-lectura'; $r.casilla = $lim[0]; return $r }
  $r.error = ''
  $r.desde = $d
  $r.hasta = $h
  $r.casilla = $lim[0]
  return $r
}

function Valor-De($el) {
  try { return [string]$el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).Current.Value } catch { return '' }
}
function Escribe-Valor($el, [string]$v) {
  $el.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($v)
}
function Estado-Casilla($el) {
  try { return [string]$el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Current.ToggleState } catch { return '?' }
}

# Inicio deseado: última pieza enviada - 10 min (o 00:00 de hoy sin ancla), nunca antes del corte por
# antigüedad, redondeado al minuto hacia atrás. Fin: mañana 00:00.
function Rango-Deseado($estado) {
  $ahora = Get-Date
  $ini = $ahora.Date
  $u = [string]$estado.ultima
  $t = [datetime]::MinValue
  if ($u -match $FORMATO_FECHA -and [datetime]::TryParseExact($u, 'yyyy-MM-dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$t)) {
    $ini = $t.AddMinutes(-10)
  }
  if ($script:horasAtras -gt 0) {
    $piso = $ahora.AddHours(-$script:horasAtras)
    if ($ini -lt $piso) { $ini = $piso }
  }
  if ($ini -gt $ahora) { $ini = $ahora }
  $ini = $ini.AddSeconds(-$ini.Second)
  return @{ desde = $ini.ToString('yyyy-MM-dd HH:mm:ss'); hasta = $ahora.Date.AddDays(1).ToString('yyyy-MM-dd HH:mm:ss') }
}

# Antes de «Actualizar»: desmarca «Limitar» (solo si está marcada) y escribe las 2 fechas (solo si cambian).
# e1.5: la casilla va por su cuenta. Un fallo de las fechas no la apaga, y ella se revisa en cada «Actualizar».
# Devuelve $null si no tocó nada; si tocó, lo necesario para verificar y deshacer (movio = las fechas cambiaron).
# e1.6: $soloCasilla (recarga de historia) no toca las fechas: el rango lo puso Orel a mano.
function Ajusta-Rango($el, $estado, [bool]$soloCasilla = $false) {
  $ctl = Controles-Rango (Ventana-Raiz $el)
  if ($ctl.error -and -not ($ctl.error -eq 'solo-lectura' -and $ctl.casilla)) { $script:ajuste = $ctl.error; return $null }
  # e1.9: fechas de solo lectura o informe fuera de «Usuario definido»: solo la casilla, nunca las fechas.
  if ($ctl.error -or $script:periodoRelativo) { $soloCasilla = $true }
  $toco = $false
  $script:casillaFalla = $false
  if ((Estado-Casilla $ctl.casilla.el) -eq 'On') {
    try { $ctl.casilla.el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle() } catch { Log ('ajuste: Matrix no dejó desmarcar «Limitar»: ' + $_.Exception.Message) }
    if ((Estado-Casilla $ctl.casilla.el) -eq 'Off') { $toco = $true; Log 'ajuste: casilla «Limitar» desmarcada.' }
    else { $script:casillaFalla = $true; Log ('ajuste: la casilla «Limitar» sigue en ' + (Estado-Casilla $ctl.casilla.el) + '.') }
  }
  $movio = $false
  $q = Rango-Deseado $estado
  if (-not $script:fechasApagadas -and -not $soloCasilla) { $movio = Mueve-Fechas $ctl $q }
  $script:ajuste = Texto-Ajuste
  if ($ctl.error -and $script:ajuste -eq 'ok') { $script:ajuste = $ctl.error }
  if (-not $toco -and -not $movio) { return $null }
  return @{ ctl = $ctl; orig = $script:rangoOriginal; q = $q; movio = $movio }
}

# Estado del ajuste para el latido. La casilla manda: si no se desmarca, el informe se corta en 10 000 filas.
function Texto-Ajuste {
  if ($script:casillaFalla) { return 'casilla-no-aplico' }
  if ($script:motivoFechas) { return $script:motivoFechas }
  return 'ok'
}

# Escribe las 2 fechas. Devuelve $true si quedaron movidas. Si Matrix no las toma, deja todo como estaba y apaga
# solo las fechas por el resto de la corrida. Matrix es Qt: su campo de fecha (QDateTimeEdit) acepta SetValue sin
# error pero lo ignora (probado el 21-11 con Qt 5 y Qt 6). Ese caso queda como «fechas-fijas».
function Mueve-Fechas($ctl, $q) {
  # Se deshace siempre hacia las fechas que había ANTES de que el lector tocara nada en esta corrida.
  if (-not $script:rangoOriginal) { $script:rangoOriginal = @{ desde = [string]$ctl.desde.val; hasta = [string]$ctl.hasta.val } }
  $orig = $script:rangoOriginal
  $antes = @{ desde = [string]$ctl.desde.val; hasta = [string]$ctl.hasta.val }
  $cambia = @{ desde = ($antes.desde -ne $q.desde); hasta = ($antes.hasta -ne $q.hasta) }
  if (-not $cambia.desde -and -not $cambia.hasta) { return $false }
  try {
    # Si el inicio nuevo queda después del fin actual, primero el fin (Matrix no ve un inicio > fin).
    if ([string]::CompareOrdinal($q.desde, $antes.hasta) -gt 0) {
      if ($cambia.hasta) { Escribe-Valor $ctl.hasta.el $q.hasta }
      if ($cambia.desde) { Escribe-Valor $ctl.desde.el $q.desde }
    } else {
      if ($cambia.desde) { Escribe-Valor $ctl.desde.el $q.desde }
      if ($cambia.hasta) { Escribe-Valor $ctl.hasta.el $q.hasta }
    }
  } catch {
    Log ('ajuste: Matrix rechazó las fechas: ' + $_.Exception.Message)
    Deshace-Rango $ctl $orig 'no-aplico'
    return $false
  }
  $leido = @{ desde = (Valor-De $ctl.desde.el); hasta = (Valor-De $ctl.hasta.el) }
  if ($leido.desde -eq $q.desde -and $leido.hasta -eq $q.hasta) {
    Log ('ajuste: rango ' + $q.desde + ' -> ' + $q.hasta)
    return $true
  }
  $detalle = 'escrito ' + $q.desde + ' -> ' + $q.hasta + ', leído ' + $leido.desde + ' -> ' + $leido.hasta
  if ($leido.desde -eq $antes.desde -and $leido.hasta -eq $antes.hasta) {
    # Nada cambió: no hay nada que devolver.
    $script:motivoFechas = 'fechas-fijas'
    $script:fechasApagadas = $true
    Log ('ajuste: Matrix ignora la escritura de las fechas (' + $detalle + '); el lector las deja como están y no vuelve a intentarlo en esta corrida.')
    return $false
  }
  Log ('ajuste: las fechas no quedaron como se escribieron (' + $detalle + ')')
  Deshace-Rango $ctl $orig 'no-aplico'
  return $false
}

# Devuelve las fechas a como estaban y apaga el rango automático por el resto de la corrida.
function Deshace-Rango($ctl, $orig, [string]$motivo) {
  try {
    # Si el inicio original queda después del fin escrito, primero el fin (Matrix no ve un inicio > fin).
    if ([string]::CompareOrdinal($orig.desde, (Valor-De $ctl.hasta.el)) -gt 0) {
      if ((Valor-De $ctl.hasta.el) -ne $orig.hasta) { Escribe-Valor $ctl.hasta.el $orig.hasta }
      if ((Valor-De $ctl.desde.el) -ne $orig.desde) { Escribe-Valor $ctl.desde.el $orig.desde }
    } else {
      if ((Valor-De $ctl.desde.el) -ne $orig.desde) { Escribe-Valor $ctl.desde.el $orig.desde }
      if ((Valor-De $ctl.hasta.el) -ne $orig.hasta) { Escribe-Valor $ctl.hasta.el $orig.hasta }
    }
  } catch { Log ('ajuste: no se pudo devolver el rango: ' + $_.Exception.Message) }
  if ((Valor-De $ctl.desde.el) -ne $orig.desde -or (Valor-De $ctl.hasta.el) -ne $orig.hasta) { $motivo = 'no-devuelto' }
  $script:motivoFechas = $motivo
  $script:fechasApagadas = $true
  $script:ajuste = Texto-Ajuste
  Log ('ajuste: ' + $motivo + '; el lector deja el rango como estaba y sigue sin moverlo (la casilla «Limitar» la sigue revisando).')
}

# Tras «Actualizar»: la casilla desmarcada y, si se movieron, las fechas siguen escritas y la tabla empieza en el
# inicio pedido.
function Verifica-Ajuste($aj, $gp, [int]$filas) {
  if (-not $aj) { return }
  $ctl = $aj.ctl
  if ((Estado-Casilla $ctl.casilla.el) -ne 'Off') {
    $script:casillaFalla = $true
    $script:ajuste = Texto-Ajuste
    Log ('ajuste: tras «Actualizar» la casilla «Limitar» volvió a ' + (Estado-Casilla $ctl.casilla.el) + '.')
  }
  if (-not $aj.movio) { return }
  if ((Valor-De $ctl.desde.el) -ne $aj.q.desde -or (Valor-De $ctl.hasta.el) -ne $aj.q.hasta) {
    Deshace-Rango $ctl $aj.orig 'no-aplico'
    return
  }
  for ($r = 0; $r -lt [math]::Min($filas, 5); $r++) {
    $f = ([string](Celda $gp $r (Col 0))).Trim() + ' ' + ([string](Celda $gp $r (Col 1))).Trim()
    if ($f -match $FORMATO_FECHA) {
      if ([string]::CompareOrdinal($f, $aj.q.desde) -lt 0) { Deshace-Rango $ctl $aj.orig 'no-filtra' }
      return
    }
  }
}

# El ancla se guarda por índice; al mover el rango el índice cambia. La busca por contenido: primera fila de
# su segundo (búsqueda binaria) y, dentro de ese segundo, la n-ésima fila idéntica (n = su conteo).
# Devuelve movida | sin-ancla | sin-fecha | no-esta | desordenada.
function Re-Ancla($gp, [int]$filas, $estado) {
  if (-not $estado.ancla) { return 'sin-ancla' }
  $texto = [string]$estado.ancla.texto
  # Siempre por contenido: tras mover el rango, el índice viejo puede caer en OTRA copia idéntica (Codex, 21-11).
  $p = $texto.Split([char]9)
  if ($p.Count -ne 11 -or $p[0] -notmatch '^\\d{4}-\\d{2}-\\d{2}$' -or $p[1] -notmatch '^\\d{2}:\\d{2}:\\d{2}$') { return 'sin-fecha' }
  $sec = $p[0] + ' ' + $p[1]
  if ([string]$estado.sec -ne $sec) { return 'sin-fecha' }
  $n = 0
  foreach ($c in @($estado.conteos)) { if ([string]$c.k -eq $texto) { $n = [int]$c.n } }
  if ($n -lt 1) { return 'sin-fecha' }
  $lo = Desde-Corte $gp $filas $sec
  # Orden ascendente: la fila de antes es de un segundo anterior.
  if ($lo -gt 0) {
    $antes = ([string](Celda $gp ($lo - 1) (Col 0))).Trim() + ' ' + ([string](Celda $gp ($lo - 1) (Col 1))).Trim()
    if ($antes -match $FORMATO_FECHA -and [string]::CompareOrdinal($antes, $sec) -ge 0) { return 'desordenada' }
  }
  $cuenta = 0
  $hallada = -1
  $r = $lo
  for (; $r -lt $filas -and $r -lt ($lo + 2000); $r++) {
    $c = Fila-Celdas $gp $r
    if (($c[0] + ' ' + $c[1]) -ne $sec) { break }
    if ($hallada -lt 0 -and ($c -join "\`t") -eq $texto) { $cuenta++; if ($cuenta -eq $n) { $hallada = $r } }
  }
  if ($hallada -lt 0) { return 'no-esta' }
  # La primera fila después del segundo del ancla, si tiene fecha, debe ser posterior.
  if ($r -lt $filas) {
    $despues = ([string](Celda $gp $r (Col 0))).Trim() + ' ' + ([string](Celda $gp $r (Col 1))).Trim()
    if ($despues -match $FORMATO_FECHA -and [string]::CompareOrdinal($despues, $sec) -le 0) { return 'desordenada' }
  }
  $estado.ancla = @{ idx = $hallada; texto = $texto }
  return 'movida'
}

function Nuevo-Diccionario {
  return New-Object 'System.Collections.Generic.Dictionary[string,int]' ([StringComparer]::Ordinal)
}

# ---- e1.11: Puerta 0 desde el informe fusionado ----
# Las 11 celdas de «Puerta 0» de la fila $r, con sus 11 celdas de pieza ya leídas en $c, normalizadas igual que Filas-P0
# ([\\t\\r\\n] -> espacio, Trim). $null si la fila no es de Gate 0. Lee solo Especie, Error y Peso; «peso en Gr» sale de
# «Peso» y va vacío si no calza.
function Celdas-P0Fusion($gp, [int]$r, $c) {
  if ((([string]$c[5]) -replace '\\s', '') -ne '0') { return $null }
  $fu = $script:fusion
  $esp = ([string](Celda $gp $r ([int]$fu.p0[0]))).Trim()
  $err = ([string](Celda $gp $r ([int]$fu.p0[9]))).Trim()
  $g = Gramos-Fusion (([string](Celda $gp $r ([int]$fu.peso))).Trim())
  if ($null -eq $g) { $g = '' }
  $p = @($esp, $c[4], $c[0], $c[1], $c[10], $c[5], $c[3], $c[6], $c[2], $err, $g)
  return , ([string[]]@($p | ForEach-Object { ([string]$_ -replace '[\\t\\r\\n]', ' ').Trim() }))
}

# #n de una fila de Puerta 0 = cuántas veces apareció antes la misma fila completa ($st.dict, del tramo y su semilla).
# Devuelve «11 celdas + #n», o '' si Filas-P0 la descartaría (fecha u hora no válidas, más de 300 caracteres, #n de
# más de 4 cifras). Mismo orden de pasos que Filas-P0.
function Cuenta-P0($cel, $st) {
  if ($cel.Count -ne 11 -or $cel[2] -notmatch '^\\d{4}-\\d{2}-\\d{2}$' -or $cel[3] -notmatch '^\\d{2}:\\d{2}:\\d{2}$') { return '' }
  $clave = $cel -join "\`t"
  $ord = 0
  if ($st.dict.ContainsKey($clave)) { $ord = $st.dict[$clave] }
  $st.dict[$clave] = $ord + 1
  $fila = $clave + "\`t#" + [string]$ord
  if ($ord -gt 9999 -or $fila.Length -gt 300) { return '' }
  return $fila
}

# Fila de Puerta 0 (con #n) de la fila $r del fusionado, o '' si no es de Gate 0 o no vale. Cuenta los pesos sin gramos.
function Fila-P0Fusion($gp, [int]$r, $c, $st) {
  $cp = Celdas-P0Fusion $gp $r $c
  if ($null -eq $cp) { return '' }
  if (-not $cp[10]) { $script:sinGramos = [int]$script:sinGramos + 1 }
  return (Cuenta-P0 $cp $st)
}

# Diccionario de Puerta 0 para un tramo que empieza en la fila $desde: las filas Gate 0 del mismo segundo que quedan
# antes, releídas de la tabla (no de un estado guardado). Así el #n es el de Filas-P0 sobre la tabla entera, se corte
# la lectura donde se corte (dos filas pueden tener la misma fila p0 y distinta fila de pieza). El segundo es el de la
# primera fila VÁLIDA desde $desde (tope 50 filas): una fila sin fecha justo en $desde no corta la semilla.
function Semilla-P0($gp, [int]$desde, [int]$filas) {
  $st = @{ dict = (Nuevo-Diccionario) }
  if (-not $script:fusion -or $desde -le 0 -or $desde -ge $filas) { return $st }
  $sec = ''
  $tope = [math]::Min($filas, $desde + 50)
  for ($v = $desde; $v -lt $tope; $v++) {
    $s = ([string](Celda $gp $v (Col 0))).Trim() + ' ' + ([string](Celda $gp $v (Col 1))).Trim()
    if ($s -match '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$') { $sec = $s; break }
  }
  if (-not $sec) { return $st }
  $lo = Desde-Corte $gp $desde $sec
  for ($r = $lo; $r -lt $desde; $r++) {
    $c = Fila-Celdas $gp $r
    if (($c[0] + ' ' + $c[1]) -ne $sec) { continue }
    $cp = Celdas-P0Fusion $gp $r $c
    if ($null -ne $cp) { [void](Cuenta-P0 $cp $st) }
  }
  return $st
}

# Estado p0 de un lote del fusionado: leido | parcial, via y motivo 'fusion', y el último pedido atendido (p0.json):
# si fuera '', el monitor volvería a decir «pedida» después de atenderlo.
function Estado-Fusion($filas, [bool]$parcial) {
  $prim = ''
  $ult = ''
  foreach ($f in @($filas)) {
    $x = ([string]$f).Split([char]9)
    $s = $x[2] + ' ' + $x[3]
    if (-not $prim -or [string]::CompareOrdinal($s, $prim) -lt 0) { $prim = $s }
    if (-not $ult -or [string]::CompareOrdinal($s, $ult) -gt 0) { $ult = $s }
  }
  $st = Lee-EstadoP0
  return (Estado-P0 $(if ($parcial) { 'parcial' } else { 'leido' }) @($filas).Count $prim $ult 'fusion' ([string]$st.pedido) 'fusion' $true '')
}

# Un lote: primero sus filas de Puerta 0 (si hay), después las de pieza. 'ok' solo si salieron las dos; si no, la
# respuesta que falló (el ancla no avanza y el lote se repite: arrayUnion no duplica). Sin filas p0 = Envia de siempre.
function Envia-Lote($lote, $loteP0, $estC, [bool]$parcial) {
  $p = [string[]]@(@($loteP0) | Where-Object { $_ })
  if ($p.Count -gt 0) {
    $r = Envia-P0 $p (Estado-Fusion $p $parcial)
    if ($r -ne 'ok') { return $r }
    $script:p0Ciclo = [int]$script:p0Ciclo + $p.Count
  }
  return (Envia $lote $estC)
}

# Relectura forzada del fusionado. $script:fusionRel = '' | 'pendiente' (la próxima lectura ignora el ancla y lee desde
# el corte por antigüedad, como cuando el ancla no calza) | 'en-curso' (sigue por el ancla). $script:fusionRelHecha = la
# última terminó completa; $script:p0Relectura = filas p0 que envió. Solo existe con el fusionado: el clásico no la usa.
function Pide-RelFusion([string]$motivo) {
  $script:fusionRel = 'pendiente'
  $script:fusionRelHecha = $false
  $script:p0Relectura = 0
  try { Remove-Item -LiteralPath $archivoFusion -Force -ErrorAction Stop } catch { }
  Log ('fusion: relee desde el corte (' + $motivo + ').')
}

# Con el fusionado a la vista y sin constancia (fusion-al-dia.txt) pide una relectura. $true = esta lectura ignora el ancla.
function Rel-Fusion {
  if (-not $script:fusionRel -and -not (Test-Path -LiteralPath $archivoFusion)) { Pide-RelFusion 'primera vista' }
  return ($script:fusionRel -eq 'pendiente')
}

# Tras el envío del ciclo. $leida = hubo lectura normal (sin recarga); $relF = la lectura era parte de la relectura;
# $ok = todo enviado y sin fin. Con el clásico a la vista se olvida todo (la próxima vista del fusionado relee).
function Cierra-RelFusion([bool]$leida, [bool]$fusion, [bool]$relF, [bool]$ok, [bool]$parcial, [string]$err, [int]$p0) {
  if (-not $leida) { return }
  if (-not $fusion) {
    if ($script:fusionRel -or $script:pedidoFusion -or (Test-Path -LiteralPath $archivoFusion)) {
      $script:fusionRel = ''; $script:fusionRelHecha = $false; $script:pedidoFusion = ''
      try { Remove-Item -LiteralPath $archivoFusion -Force -ErrorAction Stop } catch { }
    }
    return
  }
  if (-not $relF -or -not $ok) { return }
  $script:p0Relectura = [int]$script:p0Relectura + $p0
  if ($parcial) { $script:fusionRel = 'en-curso'; return }
  if ($err) { return }
  $script:fusionRel = ''
  $script:fusionRelHecha = $true
  try { [IO.File]::WriteAllText($archivoFusion, (Get-Date).ToString('yyyy-MM-dd HH:mm:ss'), $UTF8) } catch { }
  Log ('fusion: relectura completa, ' + [int]$script:p0Relectura + ' filas de Puerta 0.')
}

# Primera fila cuya «fecha hora» (yyyy-MM-dd HH:mm:ss) es >= $corte. Búsqueda binaria que lee solo las
# columnas 0 y 1. Supone la tabla en orden ascendente; una fila sin fecha válida cuenta como «después».
function Desde-Corte($gp, [int]$filas, [string]$corte) {
  $lo = 0
  $hi = $filas
  while ($lo -lt $hi) {
    $mid = [int][math]::Floor(($lo + $hi) / 2)
    $f = ([string](Celda $gp $mid (Col 0))).Trim() + ' ' + ([string](Celda $gp $mid (Col 1))).Trim()
    $despues = $true
    if ($f -match '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}$') { $despues = ([string]::CompareOrdinal($f, $corte) -ge 0) }
    if ($despues) { $hi = $mid } else { $lo = $mid + 1 }
  }
  return $lo
}

# Lee un tramo de filas nuevas (desde el ancla) o, si el ancla no calza, desde el corte por antigüedad.
# El tramo termina al llegar a la última fila, a $script:topeTramoSeg segundos o a $LOTE_MAX filas-pieza;
# en los dos últimos casos parcial=$true y hastaIdx/hastaTexto marcan la última fila recorrida.
# Devuelve $null si la tabla cambió durante la lectura. e1.6: $sinCorte (recarga de historia) lee desde la fila 0.
# e1.11: $releer (relectura forzada del fusionado) trata el ancla como si no calzara: relee desde el corte.
function Lee-Tabla($gp, [int]$filas, $estado, $reloj, [bool]$sinCorte = $false, [bool]$releer = $false) {
  $desde = 0
  $relectura = $false
  $semilla = Nuevo-Diccionario
  $semillaSec = ''
  $dict = Nuevo-Diccionario
  $dictSec = ''
  $anclaOk = $false
  if ($estado.ancla) {
    $idxA = [int]$estado.ancla.idx
    if ($idxA -lt $filas -and -not $releer) { $anclaOk = (((Fila-Celdas $gp $idxA) -join "\`t") -eq $estado.ancla.texto) }
    if ($anclaOk) {
      $desde = $idxA + 1
      $semillaSec = [string]$estado.sec
      foreach ($p in @($estado.conteos)) { $semilla[[string]$p.k] = [int]$p.n }
      foreach ($p in @($estado.conteos)) { $dict[[string]$p.k] = [int]$p.n }
      $dictSec = $semillaSec
    } else {
      $relectura = $true
    }
  }
  if (-not $anclaOk -and $script:horasAtras -gt 0 -and -not $sinCorte) {
    $corte = (Get-Date).AddHours(-$script:horasAtras).ToString('yyyy-MM-dd HH:mm:ss')
    $desde = Desde-Corte $gp $filas $corte
  }
  # e1.11: con el fusionado, Puerta 0 sale del mismo recorrido (item.p0 = su fila o '').
  $stP0 = $null
  if ($script:fusion) { $stP0 = Semilla-P0 $gp $desde $filas }
  $items = New-Object System.Collections.Generic.List[object]
  $gate0 = 0
  $parcial = $false
  $hastaIdx = $desde - 1
  $hastaTexto = ''
  $tramo = [Diagnostics.Stopwatch]::StartNew()
  for ($r = $desde; $r -lt $filas; $r++) {
    $c = Fila-Celdas $gp $r
    $hastaIdx = $r
    if ($c[0] -match '^\\d{4}-\\d{2}-\\d{2}$' -and $c[1] -match '^\\d{2}:\\d{2}:\\d{2}$') {
      $sec = $c[0] + ' ' + $c[1]
      if ($sec -ne $dictSec) { $dict = Nuevo-Diccionario; $dictSec = $sec }
      $clave = $c -join "\`t"
      $ord = 0
      if ($dict.ContainsKey($clave)) { $ord = $dict[$clave] }
      $dict[$clave] = $ord + 1
      $p0 = ''
      if ($stP0) { $p0 = Fila-P0Fusion $gp $r $c $stP0 }
      $items.Add(@{ idx = $r; texto = $clave; sec = $sec; ord = $ord; ordNext = ($ord + 1); cel = $c; p0 = $p0 })
      if ((($c[5]) -replace '\\s', '') -eq '0') { $gate0++ }
    }
    if ($r -lt ($filas - 1) -and ($tramo.Elapsed.TotalSeconds -ge $script:topeTramoSeg -or $items.Count -ge $LOTE_MAX)) {
      $hastaTexto = ($c -join "\`t")
      $parcial = $true; break
    }
  }
  # Revalidación: misma cantidad de filas y el último punto de referencia sigue igual.
  if ([int]$gp.Current.RowCount -ne $filas) { return $null }
  $ref = $null
  if ($items.Count -gt 0) { $ref = $items[$items.Count - 1] }
  elseif ($anclaOk) { $ref = @{ idx = [int]$estado.ancla.idx; texto = [string]$estado.ancla.texto } }
  if ($ref -and (((Fila-Celdas $gp ([int]$ref.idx)) -join "\`t") -ne $ref.texto)) { return $null }
  return @{ items = $items; relectura = $relectura; gate0 = $gate0; semilla = $semilla; semillaSec = $semillaSec; anclaOk = $anclaOk; parcial = $parcial; hastaIdx = $hastaIdx; hastaTexto = $hastaTexto }
}

# Conteos de la última fila enviada (lote que termina en $j): semilla más lo leído hasta $j, del mismo segundo.
function Conteos-Hasta($lec, $j) {
  $sec = $lec.items[$j].sec
  $d = Nuevo-Diccionario
  if ($lec.semillaSec -eq $sec) { foreach ($kv in $lec.semilla.GetEnumerator()) { $d[$kv.Key] = $kv.Value } }
  for ($i = 0; $i -le $j; $i++) { if ($lec.items[$i].sec -eq $sec) { $d[$lec.items[$i].texto] = $lec.items[$i].ordNext } }
  $salida = New-Object System.Collections.Generic.List[object]
  foreach ($kv in $d.GetEnumerator()) { $salida.Add(@{ k = $kv.Key; n = $kv.Value }) }
  return , $salida.ToArray()
}

# ---- E1.3: vigilante y autoactualización ----
# La llave ya no sirve: el vigilante lo ve en REVOCADA y borra la tarea programada (no vuelve a arrancar).
function Marca-Revocada {
  try { [IO.File]::WriteAllText($archivoRevocada, (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz'), $UTF8) } catch { }
}

# Fin de cada ciclo: el vigilante mira la fecha y la versión para saber si el lector sigue sano.
# $tipo: inicio (recién arrancado) | vivo (ciclo con falla) | ciclo (ciclo sano con envío aceptado: solo eso
# confirma una versión nueva).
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
# Devuelve '' (nada que hacer) | 'bajada eX' | otro motivo para el latido.
function Revisa-Actualizacion {
  $act = $script:actualizar
  if (-not $act) { return '' }
  $v = [string]$act.version
  $sha = ([string]$act.sha256).ToLower()
  if ($v -notmatch '^e\\d{1,2}(\\.\\d{1,2}){1,2}$' -or $sha -notmatch '^[0-9a-f]{64}$') { return 'oferta-mal-formada' }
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

# e1.4: plazo del modo vivo a partir de los segundos que devuelve la función (vivoSeg). $null = cada ESPEJO_CADA.
# Sin campo, 0, negativo o no numérico → $null; más de 30 min → se recorta a 30 min.
function Fin-Vivo($seg, [datetime]$ahora) {
  $s = 0.0
  if ($null -eq $seg -or -not [double]::TryParse([string]$seg, [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$s)) { return $null }
  if ([double]::IsNaN($s) -or $s -le 0) { return $null }
  return $ahora.AddSeconds([math]::Min($s, $VIVO_TOPE_SEG))
}

# e1.4: espera hasta el ciclo siguiente. En vivo, $ESPERA_VIVO s (si ESPEJO_CADA ya es menor, se respeta: nunca la baja más).
function Espera-Ciclo([double]$cadaSeg, $finVivo, [datetime]$ahora) {
  if ($finVivo -and $ahora -lt $finVivo) { return [math]::Min($cadaSeg, $ESPERA_VIVO) }
  return $cadaSeg
}

# Envía un lote. Devuelve: ok | reintento | fin (401/403: el lector termina).
# e1.10: $informe = 'p0' para las filas de «Puerta 0» (su estado va aparte en el servidor).
function Envia($filas, $estC, [string]$informe = 'pieza') {
  $cuerpo = @{ v = 1; equipo = $equipo; informe = $informe; leidoEn = (Get-Date).ToString('yyyy-MM-ddTHH:mm:sszzz'); filas = [object[]]@($filas); estado = $estC }
  $json = ConvertTo-Json -InputObject $cuerpo -Depth 5 -Compress
  $bytes = $UTF8.GetBytes($json)
  $code = -1
  $cuerpoResp = ''
  # e1.16: vale solo lo que diga la respuesta de ESTE envío; si falla, se toma como «no producen».
  $script:baaderProduce = $false
  try {
    $r = Invoke-WebRequest -Uri $url -Method Post -Headers @{ Authorization = ('Bearer ' + $script:llave) } -ContentType 'application/json; charset=utf-8' -Body $bytes -UseBasicParsing -TimeoutSec 60
    $code = [int]$r.StatusCode
    $cuerpoResp = [string]$r.Content
  } catch {
    $resp = $_.Exception.Response
    if ($resp) { try { $code = [int]$resp.StatusCode } catch { $code = -1 } }
  }
  if ($code -eq 200) {
    $detener = $false
    $jr = $null
    try { $jr = ConvertFrom-Json $cuerpoResp } catch { }
    if ($jr) { try { $detener = [bool]$jr.detener } catch { } }
    if ($detener) { Log 'HTTP 200 con detener=true: el lector termina.'; Marca-Revocada; return 'fin' }
    $script:actualizar = $null
    if ($jr -and $jr.actualizar) { $script:actualizar = $jr.actualizar }
    # e1.10: pedido de Puerta 0, tal cual (del texto crudo: PowerShell 7 convertiría el ISO a fecha y el monitor lo
    # compara letra por letra). Sin campo = sin pedido vigente.
    $script:p0Pedido = Iso-Pedido $cuerpoResp
    # e1.12: pedido de recuperar Matrix (ISO crudo, vale 1 h), permiso de cerrar y regla automática. Sin campo = nada.
    $script:recuperarPedido = Iso-Pedido $cuerpoResp 'recuperar'
    $script:recuperarCerrar = Campo-Verdadero $cuerpoResp 'recuperarCerrar'
    $script:recuperarAuto = Minutos-Auto $cuerpoResp
    $script:baaderProduce = Campo-Verdadero $cuerpoResp 'baaderProduce'
    # e1.16.1: pedido de log a distancia (ISO crudo, vale 1 h) y su hora tope opcional. Sin campo = nada.
    $script:logPedido = Iso-Pedido $cuerpoResp 'logPedido'
    $script:logHasta = Hasta-Log $cuerpoResp
    # e1.4: cada 200 dice si sigue el modo vivo (sin vivoSeg = vuelve a ESPEJO_CADA). Un envío fallido no lo toca.
    $antes = $script:vivoFin
    $script:vivoFin = $null
    if ($jr) { try { $script:vivoFin = Fin-Vivo $jr.vivoSeg (Get-Date) } catch { $script:vivoFin = $null } }
    if ($script:vivoFin -and -not $antes) { Log ('Lectura en vivo pedida: cada ' + (Espera-Ciclo $cada $script:vivoFin (Get-Date)) + ' s hasta ' + $script:vivoFin.ToString('HH:mm:ss') + '.') }
    elseif ($antes -and -not $script:vivoFin) { Log ('Fin de la lectura en vivo: vuelve a cada ' + $cada + ' s.') }
    return 'ok'
  }
  if ($code -eq 403) { Log 'HTTP 403: llave revocada. El lector termina.'; Marca-Revocada; return 'fin' }
  if ($code -eq 401) { Log 'HTTP 401: sin llave o llave desconocida. El lector termina.'; Marca-Revocada; return 'fin' }
  if ($code -eq -1) { Log 'Sin respuesta (red o tiempo agotado): se reintenta en el ciclo siguiente.' }
  else { Log ('HTTP ' + $code + ': se reintenta en el ciclo siguiente sin avanzar el ancla.') }
  return 'reintento'
}

# Un ciclo completo: pulsa Actualizar, espera la estabilización, lee y envía. Devuelve un resumen para el log.
# e1.6: $recarga = lectura entera del rango de Matrix (solo casilla, sin corte, no lee con «Limitar» marcada);
# $reanclar = buscar el ancla por contenido aunque no se haya tocado nada (al volver de una recarga).
function Ciclo($estado, $reloj, [bool]$refrescar, [bool]$recarga = $false, [bool]$reanclar = $false) {
  $res = @{ error = ''; ftabla = 0; leidas = 0; enviadas = 0; relectura = $false; parcial = $false; pendientes = 0; gate0 = 0; rango = [string[]]@(); limite = $false; primera = $estado.primera; ultima = $estado.ultima; piezas = $estado.piezas; fin = ''; reancla = ''; p0 = $null }
  $foto = Foto
  # e1.14: con la tabla sin filas ni columnas el lector igual pulsa «Actualizar» (antes salía aquí y no se recuperaba nunca).
  if ($foto.error -eq 'tabla-vacia' -and $refrescar -and -not $recarga) {
    try { $foto = Despierta-Tabla $foto } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; Log ('tabla vacía: error ' + $_.Exception.Message) }
    if (-not $foto.error) { $reanclar = $true }
  }
  $res.rango = $foto.rango
  $res.limite = $foto.limite
  # e1.11: también en los ciclos que fallan, para que Paso-P0 no conteste «apagado» con el fusionado a la vista.
  $res.fusion = [bool]$foto.fusion
  # e1.10: «Puerta 0» a la vista: no se pulsa nada; la tabla queda para la lectura pasiva.
  if ($foto.error) { $res.error = $foto.error; $res.p0 = $foto.p0; return $res }
  $res.ftabla = $foto.filas
  $script:ultFoto = @{ ftabla = $foto.filas; rango = $foto.rango; limite = $foto.limite; fusion = [bool]$foto.fusion }

  # Un ciclo de puesta al día (la lectura anterior quedó a medias) no pulsa «Actualizar» ni espera la recarga,
  # y tampoco mueve el rango.
  $aj = $null
  $cambioPer = $false
  if ($refrescar) {
    $boton = Boton-Actualizar (Ventana-De $foto.el)
    if (-not $boton) { $res.error = 'sin-boton'; return $res }
    # Con la sesión bloqueada no se mueve el rango ni la casilla. e1.5: un fallo de las fechas ya no apaga la casilla.
    # e1.9: mira el combo de periodo y, solo con el archivo PERIODO, elige una vez (nunca en recarga ni con bloqueo).
    try { $cambioPer = [bool](@(Paso-Periodo $foto.el $recarga ([bool]$script:bloqueada)) | Select-Object -Last 1) } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; Log ('periodo: error ' + $_.Exception.Message) }
    # e1.13: con el fusionado y el combo fuera de «Últimas 24 horas», la elige (tope 1/30 min y 6/24 h; nunca en recarga ni con bloqueo).
    if (-not $cambioPer) { try { $cambioPer = [bool](@(Periodo-Auto $foto.el ([bool]$foto.fusion) $recarga ([bool]$script:bloqueada) $foto.gp ([int]$foto.filas) ([string[]]@($foto.rango))) | Select-Object -Last 1) } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; Log ('periodo (auto): error ' + $_.Exception.Message) } }
    if ($script:rangoAuto -and -not $script:bloqueada) { $aj = Ajusta-Rango $foto.el $estado $recarga }
    try { $boton.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() }
    catch { $res.error = 'invoke-fallo'; return $res }
    $script:ultRefresco = Get-Date

    # e1.11: el fusionado tarda 12-13 s en cargar ~89 mil filas: espera al menos $ESPERA_FUSION s.
    Espera $(if ($foto.fusion) { [math]::Max($esperaRecarga, $ESPERA_FUSION) } else { $esperaRecarga })
    $foto = Foto
    if ($foto.error) { $res.error = $foto.error; return $res }
    $script:ultFoto = @{ ftabla = $foto.filas; rango = $foto.rango; limite = $foto.limite; fusion = [bool]$foto.fusion }
    $res.fusion = [bool]$foto.fusion
  }
  $res.rango = $foto.rango
  $res.limite = $foto.limite

  # Estabilidad: tres lecturas iguales de RowCount separadas 2 s (tope 120 s).
  $ult = -1
  $iguales = 0
  $t0 = [Diagnostics.Stopwatch]::StartNew()
  $n = -1
  while ($true) {
    if ($reloj.Elapsed.TotalSeconds -gt $script:topeCicloSeg) { throw 'tope-10-min' }
    try { $n = [int]$foto.gp.Current.RowCount } catch { $n = -1 }
    if ($n -lt 0) {
      Espera 1
      $foto = Foto
      if ($foto.error) { $res.error = $foto.error; return $res }
      continue
    }
    # Con el rango corto la tabla puede quedar vacía de verdad: entonces 0 filas también vale como estable.
    if ($n -eq $ult -and ($n -gt 0 -or $aj -or $recarga -or $cambioPer -or $foto.fusion)) { $iguales++ } else { $iguales = 1; $ult = $n }
    # e1.14: el fusionado en 0 se da por vacío recién con 10 lecturas iguales (20 s): puede estar cargando.
    if ($iguales -ge $(if ($n -eq 0 -and $foto.fusion -and -not $recarga) { 10 } else { 3 })) { break }
    if ($t0.Elapsed.TotalSeconds -gt 120) { $res.error = 'tabla-inestable'; return $res }
    Espera 2
  }

  # e1.14: el fusionado está a la vista y vacío: no hay nada que leer y el ancla no se toca. Al volver las filas se busca
  # por contenido. Último recurso: «Última semana» (con cupo), por si el periodo corto no se está moviendo.
  if ($n -eq 0 -and $foto.fusion -and -not $recarga) {
    $res.error = 'sin-filas'
    $res.ftabla = 0
    $script:reanclar = $true
    try { if (Periodo-Amplia $foto.el) { $script:refrescarYa = $true } } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; Log ('periodo (amplio): error ' + $_.Exception.Message) }
    return $res
  }

  # Tras mover el rango: comprobar que Matrix lo tomó y buscar el ancla por contenido (su índice cambió).
  if ($aj) { Verifica-Ajuste $aj $foto.gp $n }
  # e1.6: con «Limitar» marcada el informe se corta en 10 000 filas: una recarga así daría un día por completo sin
  # estarlo. No lee; la recarga sigue pendiente hasta que la casilla quede desmarcada.
  if ($recarga -and $foto.limite) { $res.error = 'recarga-con-limite'; return $res }
  # e1.12: con el periodo fuera de «Usuario definido» el inicio de la tabla se corre en cada «Actualizar».
  if ($aj -or $reanclar -or $cambioPer -or ($refrescar -and $script:periodoRelativo)) {
    $ra = Re-Ancla $foto.gp $n $estado
    $res.reancla = $ra
    Log ('reancla=' + $ra)
  }

  # e1.11: relectura forzada del fusionado (primera vista o pedido de Puerta 0); nunca en recarga ni con el clásico.
  $releer = $false
  $res.relFusion = $false
  if ($foto.fusion -and -not $recarga) { $releer = [bool](Rel-Fusion); $res.relFusion = [bool]$script:fusionRel }

  # Lectura, con un reintento si la tabla cambió mientras se leía.
  $lec = Lee-Tabla $foto.gp $n $estado $reloj $recarga $releer
  if (-not $lec) {
    Espera 2
    $foto = Foto
    if ($foto.error) { $res.error = $foto.error; return $res }
    $n = [int]$foto.gp.Current.RowCount
    if ($aj -or $reanclar -or $cambioPer -or ($refrescar -and $script:periodoRelativo)) { [void](Re-Ancla $foto.gp $n $estado) }
    $lec = Lee-Tabla $foto.gp $n $estado $reloj $recarga $releer
    if (-not $lec) { $res.error = 'tabla-cambio'; return $res }
  }
  $res.ftabla = $n
  $res.relectura = $lec.relectura
  $res.gate0 = $lec.gate0
  $res.parcial = [bool]$lec.parcial
  if ($lec.parcial) { $res.pendientes = [math]::Max(0, [int]($n - $lec.hastaIdx - 1)) }
  $res.lec = $lec
  # e1.7: la misma tabla, ya estable, sirve para buscar y rellenar huecos en este ciclo.
  $res.gp = $foto.gp
  # e1.10: la grilla de pieza, desde donde se busca el selector de informes.
  $res.el = $foto.el
  # e1.11: ¿la tabla leída es el informe fusionado? (el envío y Paso-P0 lo usan).
  $res.fusion = [bool]$foto.fusion
  $res.base =$(if ($lec.relectura) { 0 } else { $estado.piezas })
  return $res
}

# ---- e1.9: periodo relativo del informe (interruptor = archivo PERIODO; apagado si no existe) ----
# Texto comparable: minúsculas, sin tildes y con un solo espacio.
function Normaliza-Texto([string]$s) {
  if (-not $s) { return '' }
  $d = $s.Normalize([Text.NormalizationForm]::FormD)
  $sb = New-Object System.Text.StringBuilder
  foreach ($ch in $d.ToCharArray()) { if ([Globalization.CharUnicodeInfo]::GetUnicodeCategory($ch) -ne [Globalization.UnicodeCategory]::NonSpacingMark) { [void]$sb.Append($ch) } }
  return (($sb.ToString().ToLowerInvariant() -replace '\\s+', ' ').Trim())
}

# Opciones que el lector sabe elegir, en orden de preferencia (ventana móvil primero; nunca semana, mes ni ayer).
$PERIODO_SINONIMOS = @(
  '^(ultimas?|last|past) 24 ?(horas?|hours?|hrs?|h)$',
  '^(ultimo|last|past) (dia|day)$',
  '^(turno actual|turno en curso|current shift|this shift|turno|shift)$',
  '^(hoy|today)$'
)
$PERIODO_MANUAL = '^(usuario definido|definido por el usuario|user defined|user-defined|custom|personalizado)$'

# Combo de periodo de la ventana: el único ComboBox cuyo valor u opciones son «Usuario definido» o una opción conocida.
# Solo lee: valor (ValuePattern) y opciones que el combo expone CERRADO (Qt 5 las expone; nunca se despliega).
function Combo-Periodo($ventana) {
  $r = @{ error = 'sin-combo'; el = $null; valor = ''; items = @(); nombres = [string[]]@() }
  if (-not $ventana) { return $r }
  $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)
  $condItem = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)
  $hallados = New-Object System.Collections.Generic.List[object]
  foreach ($cb in @($ventana.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond))) {
    $valor = Valor-De $cb
    $items = @()
    try { $items = @($cb.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condItem)) } catch { }
    $nombres = [string[]]@($items | ForEach-Object { try { [string]$_.Current.Name } catch { '' } })
    $todos = @($valor) + $nombres
    $es = $false
    foreach ($t in $todos) {
      $n = Normaliza-Texto $t
      if ($n -match $PERIODO_MANUAL) { $es = $true; break }
      foreach ($re in $PERIODO_SINONIMOS) { if ($n -match $re) { $es = $true; break } }
      if ($es) { break }
    }
    if ($es) { $hallados.Add(@{ el = $cb; valor = $valor; items = $items; nombres = $nombres }) }
  }
  if ($hallados.Count -gt 1) { $r.error = 'varios'; return $r }
  if ($hallados.Count -eq 0) { return $r }
  $h = $hallados[0]
  $r.error = ''; $r.el = $h.el; $r.valor = $h.valor; $r.items = $h.items; $r.nombres = $h.nombres
  return $r
}

# e1.13: espera tras cada muesca de rueda y tras restaurar la ventana minimizada (s).
$RUEDA_ESPERA_SEG = 1
$RUEDA_REACOMODA_SEG = 1

# e1.13: posición de un valor en las opciones del combo (sin tildes ni mayúsculas); -1 si no está.
function Indice-Opcion([string[]]$nombres, [string]$valor) {
  $v = Normaliza-Texto $valor
  if (-not $v) { return -1 }
  for ($i = 0; $i -lt $nombres.Count; $i++) { if ((Normaliza-Texto $nombres[$i]) -eq $v) { return $i } }
  return -1
}

# e1.13: lleva el combo a la opción $destino con muescas de rueda por mensaje (Recup-Rueda sobre el combo: sin desplegarlo,
# sin cursor ni teclado). Una muesca por vez y lee el valor tras cada una; la dirección sale del índice actual (delta -120 =
# opción siguiente, +120 = anterior), así que si se pasa corrige en sentido contrario. Para al llegar, si el valor no cambia
# en 2 muescas seguidas o al tope (= nº de opciones). @{ resultado = llego | no-cambia | tope | sin-indice | sin-envio |
# cambio-equipo; valor; muescas }. e1.18: $guardia = selector de equipo: si su valor cambia tras una muesca, se corta.
function Mueve-Rueda($combo, [string[]]$nombres, [int]$destino, $guardia = $null) {
  $r = @{ resultado = ''; valor = [string](Valor-De $combo); muescas = 0 }
  $equipoAntes = ''
  if ($guardia) { $equipoAntes = [string](Valor-De $guardia) }
  $tope = $nombres.Count
  $quietas = 0
  $delta = 0
  while ($true) {
    $i = Indice-Opcion $nombres $r.valor
    # Valor ilegible (UIA falló): no gira a ciegas.
    if ($i -lt 0 -and -not (Normaliza-Texto $r.valor)) { $r.resultado = 'sin-indice'; return $r }
    if ($i -eq $destino) { $r.resultado = 'llego'; return $r }
    if ($i -ge 0) { $delta = $(if ($destino -gt $i) { -120 } else { 120 }) }
    if ($delta -eq 0) { $r.resultado = 'sin-indice'; return $r }
    if ($r.muescas -ge $tope) { $r.resultado = 'tope'; return $r }
    $e = [string](Recup-Rueda $combo $delta)
    if ($e) { Log ('periodo: muesca de rueda no enviada: ' + $e); $r.resultado = 'sin-envio'; return $r }
    $r.muescas++
    Espera $RUEDA_ESPERA_SEG
    $antes = $r.valor
    $r.valor = [string](Valor-De $combo)
    if ($equipoAntes) {
      $equipoAhora = [string](Valor-De $guardia)
      if ($equipoAhora -ne $equipoAntes) {
        Log ('periodo: la rueda se corta: el equipo de Matrix pasó de «' + $equipoAntes + '» a «' + $equipoAhora + '» tras ' + $r.muescas + ' muescas.')
        $r.resultado = 'cambio-equipo'
        return $r
      }
    }
    if ((Normaliza-Texto $r.valor) -eq (Normaliza-Texto $antes)) {
      $quietas++
      if ($quietas -ge 2) { $r.resultado = 'no-cambia'; return $r }
    } else { $quietas = 0 }
  }
}

# e1.18: selector de equipo de Matrix: el único ComboBox con una opción (o el valor) que termina en «[3943]», la serie del
# grader. Solo lee. @{ error = '' | sin-combo | varios; el; valor; nombres }.
$EQUIPO_GRADER = '\\[3943\\]\\s*$'
$EQUIPOS_PLANTA = [string[]]@('STATICGRADER1 [3943]', 'YAL [3942]', 'CARGACAMIONES [2090]')
function Combo-Equipo($ventana) {
  $r = @{ error = 'sin-combo'; el = $null; valor = ''; nombres = [string[]]@() }
  try {
    $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)
    $condItem = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)
    $n = 0
    foreach ($cb in @($ventana.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond))) {
      $valor = [string](Valor-De $cb)
      $nombres = [string[]]@(@($cb.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condItem)) | ForEach-Object { [string]$_.Current.Name })
      # Sin opciones a la vista (depende de la versión de Qt): vale el valor, y las opciones son las de planta.
      if ($nombres.Count -eq 0 -and $EQUIPOS_PLANTA -contains $valor) { $nombres = $EQUIPOS_PLANTA }
      if (@(@($valor) + $nombres | Where-Object { $_ -match $EQUIPO_GRADER }).Count -eq 0) { continue }
      $n++
      if ($n -gt 1) { return @{ error = 'varios'; el = $null; valor = ''; nombres = [string[]]@() } }
      $r = @{ error = ''; el = $cb; valor = $valor; nombres = $nombres }
    }
  } catch { return @{ error = 'sin-combo'; el = $null; valor = ''; nombres = [string[]]@() } }
  return $r
}

# e1.13: Select no tomó la opción: la rueda. La ventana minimizada se muestra sin activarla y se vuelve a minimizar pase lo
# que pase. Si no llega, vuelve con la misma rueda al valor de antes (para no dejar «Ayer» o «Esta semana» a la vista).
# @{ resultado = elegida-rueda | rueda-<no-cambia|tope|sin-indice|sin-envio|error>; valor }.
function Periodo-Rueda($el, $obs, [int]$destino) {
  $out = @{ resultado = ''; valor = [string]$obs.valor }
  $v = Ventana-Raiz $el
  $oculta = $false
  if ($v) { $oculta = [bool](Recup-Minimizada $v) }
  try {
    if ($oculta) { [void](Recup-Muestra $v); Espera $RUEDA_REACOMODA_SEG }
    $guardia = $null
    if ($v) { $guardia = (Combo-Equipo $v).el }
    $ida = Mueve-Rueda $obs.el $obs.nombres $destino $guardia
    $out.valor = [string]$ida.valor
    if ($ida.resultado -eq 'llego') { $out.resultado = 'elegida-rueda' }
    else {
      $out.resultado = 'rueda-' + $ida.resultado
      $orig = Indice-Opcion $obs.nombres $obs.valor
      if ($ida.resultado -ne 'cambio-equipo' -and $orig -ge 0 -and $ida.muescas -gt 0 -and (Normaliza-Texto $ida.valor) -ne (Normaliza-Texto $obs.valor)) {
        $vuelta = Mueve-Rueda $obs.el $obs.nombres $orig $guardia
        $out.valor = [string]$vuelta.valor
        Log ('periodo: rueda sin llegar; vuelta a «' + $obs.valor + '»: ' + $vuelta.resultado + ' (' + $vuelta.muescas + ' muescas)')
      }
    }
    Log ('periodo: rueda hacia «' + $obs.nombres[$destino] + '»: ' + $out.resultado + ' tras ' + $ida.muescas + ' muescas, valor «' + $out.valor + '», minimizada=' + $oculta)
  } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') { throw }
    $out.resultado = 'rueda-error'
    Log ('periodo: error con la rueda: ' + $_.Exception.Message)
    # Lo posible por volver al valor de antes (sin reintentar si también falla).
    try {
      $orig = Indice-Opcion $obs.nombres $obs.valor
      if ($orig -ge 0 -and (Normaliza-Texto (Valor-De $obs.el)) -ne (Normaliza-Texto $obs.valor)) { [void](Mueve-Rueda $obs.el $obs.nombres $orig $guardia) }
    } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw } }
    try { $out.valor = [string](Valor-De $obs.el) } catch { }
  } finally {
    if ($oculta) { [void](Recup-Oculta $v) }
  }
  return $out
}

# Índice de la opción a elegir: la que nombra el archivo PERIODO (texto exacto, sin importar tildes ni mayúsculas) o la
# primera de la lista de sinónimos. -1 si ninguna sirve.
function Elige-Periodo([string[]]$nombres, [string]$pedido) {
  $p = Normaliza-Texto $pedido
  if ($p) {
    for ($i = 0; $i -lt $nombres.Count; $i++) { if ((Normaliza-Texto $nombres[$i]) -eq $p) { return $i } }
    return -1
  }
  foreach ($re in $PERIODO_SINONIMOS) {
    for ($i = 0; $i -lt $nombres.Count; $i++) { if ((Normaliza-Texto $nombres[$i]) -match $re) { return $i } }
  }
  return -1
}

# Clave «periodo» del latido (tope 200: la función rechaza el envío ENTERO si se pasa).
# «<estado>[:<opción>] valor=<valor> ops=<a;b;…>»; estado: apagado | sin-combo | varios | sin-opciones | sin-coincidencia
# | ya-en | elegida | no-cambia | error | pospuesto-recarga | pospuesto-bloqueo.
function Texto-Periodo([string]$estado, [string]$opcion, [string]$valor, [string[]]$nombres) {
  $limpia = { param($x) (([string]$x) -replace '[\\s;=]+', ' ').Trim() }
  $t = $estado
  if ($opcion) { $t += ':' + (& $limpia $opcion) }
  $t += ' valor=' + (& $limpia $valor)
  if ($nombres -and $nombres.Count) { $t += ' ops=' + ((@($nombres | ForEach-Object { & $limpia $_ }) | Where-Object { $_ }) -join ';') }
  if ($t.Length -gt 200) { $t = $t.Substring(0, 197) + '...' }
  return $t
}

# Marca del archivo PERIODO (hora de escritura) y su contenido (opción pedida, opcional).
function Marca-Periodo {
  try {
    if (-not (Test-Path -LiteralPath $archivoPeriodo)) { return '' }
    return [string](Get-Item -LiteralPath $archivoPeriodo).LastWriteTimeUtc.Ticks
  } catch { return '' }
}
function Pedido-Periodo {
  try { return ([IO.File]::ReadAllText($archivoPeriodo)).Trim() } catch { return '' }
}

# Antes de «Actualizar». Siempre mira el combo (solo lectura) para el latido y para no mover las fechas si el informe ya
# no está en «Usuario definido». Con el archivo PERIODO, y una sola vez por archivo (la marca queda en periodo-hecho.txt,
# así un reinicio del lector no vuelve a elegir): si el combo está cerrado y expone sus opciones, elige por UIA
# (SelectionItemPattern.Select) la opción pedida o la primera conocida. Nunca despliega el combo, no teclea, no elige
# durante una recarga ni con la sesión bloqueada, y no elige si ya está en la opción correcta.
# Devuelve $true solo si el valor del combo cambió (el ciclo re-ancla).
function Paso-Periodo($el, [bool]$recarga, [bool]$bloqueada) {
  $obs = Combo-Periodo (Ventana-Raiz $el)
  $vNorm = Normaliza-Texto $obs.valor
  $script:periodoRelativo = ((-not $obs.error) -and $vNorm -and ($vNorm -notmatch $PERIODO_MANUAL))
  $marca = Marca-Periodo
  if (-not $marca) {
    $script:periodoTexto = Texto-Periodo $(if ($obs.error) { $obs.error } else { 'apagado' }) '' $obs.valor $obs.nombres
    return $false
  }
  $hecho = ''
  try { $hecho = ([IO.File]::ReadAllText($archivoPeriodoHecho)).Trim() } catch { }
  $partes = $hecho.Split("\`t")
  if ($partes[0] -eq $marca) {
    # Ya se resolvió con este archivo: se informa el resultado guardado y el valor de ahora.
    $script:periodoTexto = Texto-Periodo $(if ($partes.Count -gt 1) { $partes[1] } else { 'hecho' }) $(if ($partes.Count -gt 2) { $partes[2] } else { '' }) $obs.valor $obs.nombres
    return $false
  }
  if ($recarga) { $script:periodoTexto = Texto-Periodo 'pospuesto-recarga' '' $obs.valor $obs.nombres; return $false }
  if ($bloqueada) { $script:periodoTexto = Texto-Periodo 'pospuesto-bloqueo' '' $obs.valor $obs.nombres; return $false }
  if ($obs.error) { $script:periodoTexto = Texto-Periodo $obs.error '' $obs.valor $obs.nombres; return $false }
  $resultado = ''
  $opcion = ''
  $cambio = $false
  if ($obs.nombres.Count -eq 0) { $resultado = 'sin-opciones' }
  else {
    $i = Elige-Periodo $obs.nombres (Pedido-Periodo)
    if ($i -lt 0) { $resultado = 'sin-coincidencia' }
    else {
      $opcion = [string]$obs.nombres[$i]
      if ($vNorm -eq (Normaliza-Texto $opcion)) { $resultado = 'ya-en' }
      else {
        try {
          $obs.items[$i].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
          Espera 2
          $ahora = Valor-De $obs.el
          if ((Normaliza-Texto $ahora) -eq (Normaliza-Texto $opcion)) { $resultado = 'elegida'; $cambio = $true; $obs.valor = $ahora; $script:periodoRelativo = $true }
          else { $resultado = 'no-cambia'; $obs.valor = $ahora }
        } catch {
          if ([string]$_.Exception.Message -eq 'DETENER') { throw }
          $resultado = 'error'
          Log ('periodo: error al elegir «' + $opcion + '»: ' + $_.Exception.Message)
        }
        # e1.13: Select no la tomó (lo esperable con Qt): la rueda por mensaje.
        if ($resultado -eq 'no-cambia' -or $resultado -eq 'error') {
          $rr = Periodo-Rueda $el $obs $i
          $resultado = [string]$rr.resultado
          $obs.valor = [string]$rr.valor
          $vr = Normaliza-Texto $obs.valor
          $script:periodoRelativo = ([bool]$vr -and ($vr -notmatch $PERIODO_MANUAL))
          if ($resultado -eq 'elegida-rueda') { $cambio = $true }
        }
      }
    }
  }
  try { [IO.File]::WriteAllText($archivoPeriodoHecho, ($marca + "\`t" + $resultado + "\`t" + $opcion), $UTF8) } catch { }
  $script:periodoTexto = Texto-Periodo $resultado $opcion $obs.valor $obs.nombres
  Log ('periodo: ' + $script:periodoTexto)
  return $cambio
}

# Sesión de Windows bloqueada: LogonUI corre mientras se muestra la pantalla de bloqueo.
function Sesion-Bloqueada {
  try { return (@(Get-Process -Name LogonUI -ErrorAction SilentlyContinue).Count -gt 0) } catch { return $false }
}

function Texto-Vivo {
  if ($script:vivoFin -and (Get-Date) -lt $script:vivoFin) { return $script:vivoFin.ToString('yyyy-MM-ddTHH:mm:sszzz') }
  return ''
}
function Fecha-Hora($cel) { return ('{0} {1}' -f $cel[0], $cel[1]) }

# ---- e1.6: recarga puntual de historia ----
# Marca del archivo RECARGA (hora de escritura): sirve para no volver a empezar con el mismo archivo si no se pudo borrar.
function Marca-Recarga {
  try { return [string](Get-Item -LiteralPath $archivoRecarga -ErrorAction Stop).LastWriteTimeUtc.Ticks } catch { return '' }
}

# Clave «recarga» del latido (texto <= 200): '' sin recarga | 'leyendo <recorridas>/<filas> <enviadas>' |
# 'con-limite' (no lee con «Limitar» marcada) | 'terminada <enviadas> <primera> a <ultima>' | 'cancelada <enviadas>'.
function Texto-Recarga($rec, [string]$cierre, [int]$recorridas, [int]$filas, [string]$errorCiclo) {
  if ($rec) {
    if ($errorCiclo -eq 'recarga-con-limite') { return 'con-limite' }
    # e1.7: $filas es la tabla de la última lectura buena (no la de un ciclo fallido): nunca «/0» por un error.
    if ($filas -gt 0 -and $recorridas -gt $filas) { $recorridas = $filas }
    return ('leyendo ' + $recorridas + '/' + $filas + ' ' + [int]$rec.enviadas)
  }
  return [string]$cierre
}

# ---- e1.7: pantalla despierta y políticas de bloqueo ----
# ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED: ni suspensión ni pantalla apagada mientras el lector corre
# (es lo que hace un reproductor de video). No simula teclas ni mouse. $true si Windows aceptó el pedido.
# e1.8: el pedido vale para el hilo que lo hace; el bucle principal corre en un solo hilo y lo renueva en cada ciclo.
# Si falla deja el motivo en $script:pantallaMotivo (sin-tipo | rechazo | error) y el detalle en el log, una vez.
# Con $flags = 2147483648 (solo ES_CONTINUOUS) devuelve el equipo a lo normal al salir.
function Pide-Pantalla([uint32]$flags = 2147483651) {
  $motivo = ''
  if ($script:energiaError) { $motivo = 'sin-tipo' }
  else {
    try { if ([EspejoGrader.Energia]::SetThreadExecutionState($flags) -eq 0) { $motivo = 'rechazo' } }
    catch { $motivo = 'error'; $script:energiaError2 = [string]$_.Exception.Message }
  }
  if ($flags -eq 2147483651) {
    if ($motivo -and $motivo -ne $script:pantallaMotivo) { Log ('pantalla: Windows no tomó el pedido de pantalla despierta (' + $motivo + $(if ($script:energiaError) { ': ' + $script:energiaError } elseif ($script:energiaError2) { ': ' + $script:energiaError2 } else { '' }) + ').') }
    $script:pantallaMotivo = $motivo
  }
  return (-not $motivo)
}

function Valor-Registro([string]$ruta, [string]$nombre) {
  try { return [string](Get-ItemProperty -LiteralPath $ruta -Name $nombre -ErrorAction Stop).$nombre } catch { return '' }
}

# Políticas que bloquean la sesión aunque la pantalla siga encendida (solo se leen, nunca se cambian): «Límite de
# inactividad del equipo» de TI y protector de pantalla con contraseña (de TI o del usuario). '' si no hay ninguna.
function Politicas-Bloqueo {
  $p = New-Object System.Collections.Generic.List[string]
  $ina = Valor-Registro 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' 'InactivityTimeoutSecs'
  if ($ina -match '^\\d+$' -and [int64]$ina -gt 0) { $p.Add('inactividad=' + $ina + 's(ti)') }
  $g = 'HKCU:\\Software\\Policies\\Microsoft\\Windows\\Control Panel\\Desktop'
  $u = 'HKCU:\\Control Panel\\Desktop'
  if ((Valor-Registro $g 'ScreenSaveActive') -eq '1' -and (Valor-Registro $g 'ScreenSaverIsSecure') -eq '1') {
    $p.Add('protector=' + (Valor-Registro $g 'ScreenSaveTimeOut') + 's(ti)')
  } elseif ((Valor-Registro $u 'SCRNSAVE.EXE') -and (Valor-Registro $u 'ScreenSaveActive') -eq '1' -and (Valor-Registro $u 'ScreenSaverIsSecure') -eq '1') {
    $p.Add('protector=' + (Valor-Registro $u 'ScreenSaveTimeOut') + 's(usuario)')
  }
  return ($p -join ' ')
}

# ---- e1.15: por qué se bloqueó la sesión ----
# Segundos del bloqueo automático más corto que se leyó en las políticas (protector con contraseña o inactividad de TI);
# -1 si no hay ninguno con número.
function Umbral-Bloqueo([string]$politicas) {
  $u = -1
  foreach ($m in [regex]::Matches([string]$politicas, '(?:protector|inactividad)=(\\d+)s')) {
    $s = [int]$m.Groups[1].Value
    if ($s -gt 0 -and ($u -lt 0 -or $s -lt $u)) { $u = $s }
  }
  return $u
}

# Token del motivo, sin espacios: 'motivo=<protector|manual|incierto>(<datos>)'. Datos: scr (se vio correr el
# protector), inact (segundos sin uso al ver el bloqueo), previa (sin uso al ciclo anterior + lo que pasó desde él),
# ev (evento 4802 «protector invocado» o 4800 «equipo bloqueado» del registro Security, si se pudo leer).
# protector: se vio el .scr, el evento 4802, o la inactividad (ahora o previa) llegó al umbral. manual: las dos medidas
# existen y ninguna llegó (indicio, no prueba: en planta GetLastInputInfo ya marcó uso sin nadie, e1.12.2). incierto: sin umbral leído o sin muestra anterior (el lector arrancó con la sesión bloqueada).
function Motivo-Bloqueo([int]$inact, [int]$previa, [bool]$scr, [int]$umbral, [string]$evento) {
  $d = New-Object System.Collections.Generic.List[string]
  if ($scr) { $d.Add('scr') }
  if ($inact -ge 0) { $d.Add('inact=' + $inact + 's') }
  if ($previa -ge 0) { $d.Add('previa=' + $previa + 's') }
  if ($evento) { $d.Add('ev=' + $evento) }
  $c = 'incierto'
  if ($scr -or $evento -eq '4802') { $c = 'protector' }
  elseif ($umbral -lt 0) { $c = 'incierto' }
  elseif ($inact -ge $umbral -or $previa -ge $umbral) { $c = 'protector' }
  elseif ($inact -ge 0 -and $previa -ge 0) { $c = 'manual' }
  return ('motivo=' + $c + $(if ($d.Count) { '(' + ($d -join ',') + ')' } else { '' }))
}

# Nombre del protector de pantalla que corre ('' si ninguno). Get-Process solo quita «.exe»: un protector sale «X.scr».
function Protector-Activo {
  try { $p = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '(?i)\\.scr$' } | Select-Object -First 1) } catch { return '' }
  if ($p.Count) { return [string]$p[0].ProcessName }
  return ''
}

# Evento de bloqueo del registro Security desde $desde: '4802' (protector invocado), '4800' (equipo bloqueado) o ''.
# Sin administrador o sin la auditoría «Otros eventos de inicio y cierre de sesión» no se puede leer: no es un error.
function Eventos-Bloqueo([datetime]$desde) {
  try { $e = @(Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 4800, 4802; StartTime = $desde } -MaxEvents 10 -ErrorAction Stop) } catch { return '' }
  if (@($e | Where-Object { $_.Id -eq 4802 }).Count) { return '4802' }
  if ($e.Count) { return '4800' }
  return ''
}

# Se llama en cada ciclo antes de Texto-Pantalla. Con la sesión abierta guarda una muestra (segundos sin uso y protector
# a la vista); al ver un bloqueo nuevo lo clasifica con esa muestra y lo de ahora, y deja la evidencia cruda en el log.
# El pedido de pantalla despierta (SetThreadExecutionState) no frena el protector: Microsoft lo dice en su documentación.
function Anota-Uso([bool]$bloqueada, [datetime]$ahora) {
  if (-not $bloqueada) {
    $scr = Protector-Activo
    if ($scr -and -not $script:protectorVisto) { Log ('pantalla: corre el protector de pantalla (' + $scr + ').') }
    $script:protectorVisto = $scr
    $script:muestraUso = @{ inact = [int](Segundos-Sin-Uso); t = $ahora; scr = [bool]$scr }
    $script:motivoListo = $false
    return
  }
  # Marca propia: si un ciclo no llega al latido (Texto-Pantalla), el bloqueo no se vuelve a clasificar sin muestra.
  if ($script:motivoListo -or $script:bloqueoDesde) { return }
  $m = $script:muestraUso
  $previa = -1
  $scrPrev = $false
  $desdeEv = $ahora.AddMinutes(-15)
  if ($m) {
    $seg = ($ahora - [datetime]$m.t).TotalSeconds
    if ($seg -ge 0 -and $seg -le 900) {
      $scrPrev = [bool]$m.scr
      $desdeEv = ([datetime]$m.t).AddSeconds(-60)
      if ([int]$m.inact -ge 0) { $previa = [int]$m.inact + [int][math]::Floor($seg) }
    }
  }
  $inact = [int](Segundos-Sin-Uso)
  $scrAhora = Protector-Activo
  $umbral = Umbral-Bloqueo $script:politicas
  $ev = Eventos-Bloqueo $desdeEv
  $script:motivoBloqueo = Motivo-Bloqueo $inact $previa ($scrPrev -or [bool]$scrAhora) $umbral $ev
  Log ('pantalla: ' + $script:motivoBloqueo + ' (sin uso ahora ' + $inact + ' s, previa ' + $previa + ' s, protector antes=' + $scrPrev + ' ahora=[' + $scrAhora + '], umbral ' + $umbral + ' s, pedido de pantalla=' + [bool]$script:pantallaPedida + ', evento=[' + $ev + ']).')
  $script:muestraUso = $null
  $script:motivoListo = $true
}

# Clave «pantalla» del latido: '<pedida|no-pedida> <sin-bloqueo|bloqueada-desde F H|ultimo-bloqueo F H>[ motivo][ políticas]'.
# Si la sesión se bloquea con la pantalla pedida, la causa es una política (TI o usuario) o alguien la bloqueó a mano.
# e1.15: el motivo (Anota-Uso) va justo después de la fecha, como un solo token, para que el corte a 200 no lo pierda.
function Texto-Pantalla([bool]$pedida, [bool]$bloqueada, [datetime]$ahora) {
  if ($bloqueada) {
    if (-not $script:bloqueoDesde) { $script:bloqueoDesde = $ahora; Log ('pantalla: la sesión se bloqueó (' + $(if ($script:politicas) { $script:politicas } else { 'sin política de bloqueo leída' }) + ').') }
    $script:ultimoBloqueo = $script:bloqueoDesde
  } elseif ($script:bloqueoDesde) {
    Log ('pantalla: la sesión volvió a estar desbloqueada (bloqueada desde ' + $script:bloqueoDesde.ToString('yyyy-MM-dd HH:mm') + ').')
    $script:bloqueoDesde = $null
  }
  $b = 'sin-bloqueo'
  if ($script:bloqueoDesde) { $b = 'bloqueada-desde ' + $script:bloqueoDesde.ToString('yyyy-MM-dd HH:mm') }
  elseif ($script:ultimoBloqueo) { $b = 'ultimo-bloqueo ' + $script:ultimoBloqueo.ToString('yyyy-MM-dd HH:mm') }
  if ($script:motivoBloqueo -and ($script:bloqueoDesde -or $script:ultimoBloqueo)) { $b += ' ' + $script:motivoBloqueo }
  $t = $(if ($pedida) { 'pedida' } elseif ($script:pantallaMotivo) { 'no-pedida:' + $script:pantallaMotivo } else { 'no-pedida' }) + ' ' + $b
  if ($script:politicas) { $t += ' ' + $script:politicas }
  if ($t.Length -gt 200) { $t = $t.Substring(0, 200) }
  return $t
}

# ---- e1.7: abrir Matrix si no corre ----
# Guarda la ruta del Matrix que corre (solo un .exe con «matrix» en el nombre).
function Recuerda-Matrix([string]$ruta) {
  if (-not $ruta -or $ruta -notmatch '(?i)\\.exe$' -or (Split-Path -Leaf $ruta) -notmatch '(?i)matrix') { return }
  if ($script:rutaMatrix -eq $ruta) { return }
  $script:rutaMatrix = $ruta
  try { [IO.File]::WriteAllText($archivoRutaMatrix, $ruta, $UTF8) } catch { }
}

# Ruta para abrir Matrix: la del proceso que se vio correr (matrix-ruta.txt) o el ÚNICO .exe con «matrix» en el nombre
# de la carpeta de Marelec. '' si no hay una respuesta segura: entonces no se abre nada.
function Ruta-Matrix {
  $r = [string]$script:rutaMatrix
  if (-not $r -and (Test-Path -LiteralPath $archivoRutaMatrix)) { try { $r = ([IO.File]::ReadAllText($archivoRutaMatrix)).Trim() } catch { } }
  if ($r -and (Test-Path -LiteralPath $r -PathType Leaf)) { return $r }
  $exes = @(Get-ChildItem -LiteralPath $script:carpetaMatrix -Filter '*.exe' -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '(?i)matrix' })
  if ($exes.Count -eq 1) { return [string]$exes[0].FullName }
  return ''
}

# Aperturas de las últimas 24 h (abrir.json sobrevive a los reinicios del lector: así no hay tormenta de instancias).
function Lee-Aperturas([datetime]$ahora) {
  $l = New-Object System.Collections.Generic.List[datetime]
  if (-not (Test-Path -LiteralPath $archivoAbrir)) { return , $l }
  try {
    $j = Get-Content -LiteralPath $archivoAbrir -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($s in @($j.veces)) {
      $t = [datetime]::MinValue
      # PowerShell 7 convierte solo las fechas ISO al leer el JSON; PowerShell 5.1 (planta) las deja como texto.
      $ok = $false
      if ($s -is [datetime]) { $t = $s; $ok = $true }
      else { $ok = [datetime]::TryParseExact([string]$s, 'yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$t) }
      if ($ok) {
        if (($ahora - $t).TotalHours -lt 24 -and $t -le $ahora.AddMinutes(1)) { $l.Add($t) }
      }
    }
  } catch { }
  return , $l
}

# Minimizado y sin activar (SW_SHOWMINNOACTIVE = 7): no le quita el foco a quien esté usando el PC.
function Lanza-Minimizado([string]$ruta) {
  $carpeta = Split-Path -Parent $ruta
  try {
    $sh = New-Object -ComObject WScript.Shell
    $sh.CurrentDirectory = $carpeta
    [void]$sh.Run('"' + $ruta + '"', 7, $false)
    return $true
  } catch { }
  try { Start-Process -FilePath $ruta -WorkingDirectory $carpeta -WindowStyle Minimized -ErrorAction Stop | Out-Null; return $true } catch { return $false }
}

# Matrix no corre: lo abre si se puede. Como mucho 1 vez cada 30 min y 6 en 24 h. Devuelve la clave «matrix».
function Abre-Matrix([datetime]$ahora, [bool]$sinEspera = $false) {
  if (-not $script:abrirMatrix) { return 'no-abre apagado' }
  $veces = Lee-Aperturas $ahora
  $ult = $null
  foreach ($t in $veces) { if (-not $ult -or $t -gt $ult) { $ult = $t } }
  if ($veces.Count -ge 6) { return ('no-abre tope-diario ' + $veces.Count) }
  if ($ult -and -not $sinEspera -and ($ahora - $ult).TotalMinutes -lt 30) { return ('abierto-por-lector ' + $ult.ToString('yyyy-MM-dd HH:mm') + ' esperando') }
  $ruta = Ruta-Matrix
  if (-not $ruta) { return 'no-abre sin-ruta' }
  $veces.Add($ahora)
  $txt = ConvertTo-Json -InputObject @{ veces = [string[]]@($veces | ForEach-Object { $_.ToString('yyyy-MM-ddTHH:mm:ss') }) } -Compress
  try { [IO.File]::WriteAllText($archivoAbrir, $txt, $UTF8) } catch { }
  if (-not (Lanza-Minimizado $ruta)) { Log ('matrix: no se pudo abrir ' + $ruta); return 'no-abre fallo' }
  # e1.10: tras el latido, 60 s minimizando las ventanas que abra (Qt suele ignorar el minimizado del arranque).
  $script:minimizar = @{ desde = $ahora; hasta = (Get-Date).AddSeconds(60) }
  # e1.16: si queda en otro informe, «Recuperar solo» actúa enseguida, una vez por apertura.
  $script:matrixAbierto = $ahora
  Log ('matrix: no corría; el lector lo abrió minimizado (' + $ruta + ', vez ' + $veces.Count + ' en 24 h). No toca nada más de Matrix.')
  return ('abierto-por-lector ' + $ahora.ToString('yyyy-MM-dd HH:mm'))
}

# ---- e1.7: huecos del espejo dentro del rango que muestra Matrix ----
function Fecha-Exacta([string]$s) {
  $t = [datetime]::MinValue
  if ($s -match $FORMATO_FECHA -and [datetime]::TryParseExact($s, 'yyyy-MM-dd HH:mm:ss', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$t)) { return $t }
  return $null
}
function Hora-Abajo([datetime]$t) { return $t.Date.AddHours($t.Hour) }

# Filas del espejo por hora para esas fechas (GET ?conteos=a,b): @{ 'yyyy-MM-dd' = @{ 'HH' = n } }. $null si la función
# no responde o no lo conoce (una función anterior a e1.7 contesta 404): entonces no se rellena nada.
function Pide-Conteos([string[]]$fechas) {
  try {
    $r = Invoke-WebRequest -Uri ($url + '?conteos=' + [uri]::EscapeDataString(($fechas -join ','))) -Method Get -Headers @{ Authorization = ('Bearer ' + $script:llave) } -UseBasicParsing -TimeoutSec 60
    if ([int]$r.StatusCode -ne 200) { return $null }
    $j = ConvertFrom-Json ([string]$r.Content)
    if (-not $j -or -not $j.conteos) { return $null }
    $out = @{}
    foreach ($f in $fechas) {
      $h = @{}
      $d = $j.conteos.$f
      if ($d) { foreach ($p in $d.PSObject.Properties) { $h[[string]$p.Name] = [int]$p.Value } }
      $out[$f] = $h
    }
    return $out
  } catch { return $null }
}

# Las horas del rango que ya cerraron (hasta 10 min antes de ahora), de la más nueva a la más vieja, tope 7 días.
function Horas-Rango([string[]]$rango, [datetime]$ahora) {
  $l = New-Object System.Collections.Generic.List[datetime]
  if ($rango.Count -lt 2) { return , $l }
  $d = Fecha-Exacta $rango[0]
  $h = Fecha-Exacta $rango[1]
  if (-not $d -or -not $h) { return , $l }
  $fin = Hora-Abajo $ahora.AddMinutes(-10)
  if ($h -lt $fin) { $fin = Hora-Abajo $h }
  $ini = Hora-Abajo $d
  if ($ini -lt $d) { $ini = $ini.AddHours(1) }
  if ($ini -lt $fin.AddDays(-7)) { $ini = $fin.AddDays(-7) }
  for ($t = $fin.AddHours(-1); $t -ge $ini; $t = $t.AddHours(-1)) { $l.Add($t) }
  return , $l
}

# Filas de Matrix por hora (bordes por búsqueda binaria) contra las del espejo. Devuelve @{ error; revisadas; huecos }:
# cada hueco = @{ clave = 'yyyy-MM-dd HH'; desde; hasta (índices de la tabla, hasta exclusivo); matrix; espejo }.
# error 'desordenada' si un borde no calza (tabla fuera de orden): entonces no se relee nada.
function Plan-Huecos($gp, [int]$filas, $horas, $datos) {
  $res = @{ error = ''; revisadas = 0; huecos = (New-Object System.Collections.Generic.List[object]) }
  # Las horas van de la más nueva a la más vieja y son seguidas: el inicio de una hora es el fin de la anterior, y su
  # búsqueda binaria se hace solo bajo ese borde (la mitad de lecturas de celdas).
  $prevT = $null
  $prevI0 = $filas
  foreach ($t in $horas) {
    Revisa-Detener
    $clave = $t.ToString('yyyy-MM-dd HH')
    if ($prevT -and $prevT -eq $t.AddHours(1)) { $i1 = $prevI0 }
    else { $i1 = Desde-Corte $gp $prevI0 ($t.AddHours(1).ToString('yyyy-MM-dd HH:mm:ss')) }
    $i0 = Desde-Corte $gp $i1 ($t.ToString('yyyy-MM-dd HH:mm:ss'))
    $prevT = $t
    $prevI0 = $i0
    if ($script:horasAgotadas.ContainsKey($clave)) { continue }
    $res.revisadas++
    $m = $i1 - $i0
    if ($m -le 0) { continue }
    # Los bordes deben caer dentro de la hora: la primera y la última fila del tramo son de esa hora.
    $a = ([string](Celda $gp $i0 (Col 0))).Trim() + ' ' + ([string](Celda $gp $i0 (Col 1))).Trim()
    $z = ([string](Celda $gp ($i1 - 1) (Col 0))).Trim() + ' ' + ([string](Celda $gp ($i1 - 1) (Col 1))).Trim()
    if (-not $a.StartsWith($clave + ':') -or -not $z.StartsWith($clave + ':')) { $res.error = 'desordenada'; return $res }
    $e = 0
    $dia = $datos[$t.ToString('yyyy-MM-dd')]
    if ($dia -and $dia.ContainsKey($t.ToString('HH'))) { $e = [int]$dia[$t.ToString('HH')] }
    if ($m -gt $e) { $res.huecos.Add(@{ clave = $clave; desde = $i0; hasta = $i1; matrix = $m; espejo = $e; firma = ((Fila-Celdas $gp $i0) -join "\`t") }) }
  }
  return $res
}

# Lee un tramo de una hora con hueco desde $h.idx, con el #n por segundo que sigue de los tramos anteriores. No cambia $h:
# devuelve el avance para aplicarlo solo tras el 200. $null si una fila no es de esa hora (la tabla cambió).
function Lee-Hueco($gp, $h, [double]$tope) {
  $items = New-Object System.Collections.Generic.List[string]
  $dict = New-Object 'System.Collections.Generic.Dictionary[string,int]' -ArgumentList @($h.dict, [StringComparer]::Ordinal)
  $dictSec = [string]$h.dictSec
  # e1.11: con el fusionado, también las filas de Puerta 0 (su diccionario sigue entre tramos como el de pieza).
  $p0 = New-Object System.Collections.Generic.List[string]
  $stP0 = $null
  if ($script:fusion) {
    if ($h.dictP0) { $stP0 = @{ dict = (New-Object 'System.Collections.Generic.Dictionary[string,int]' -ArgumentList @($h.dictP0, [StringComparer]::Ordinal)) } }
    else { $stP0 = Semilla-P0 $gp ([int]$h.idx) ([int]$h.hasta) }
  }
  $t = [Diagnostics.Stopwatch]::StartNew()
  $r = [int]$h.idx
  while ($r -lt [int]$h.hasta) {
    if (($r % 200) -eq 0) { Revisa-Detener }
    $c = Fila-Celdas $gp $r
    $sec = $c[0] + ' ' + $c[1]
    if ($sec -notmatch $FORMATO_FECHA -or -not $sec.StartsWith($h.clave + ':')) { return $null }
    if ($sec -ne $dictSec) { $dict = Nuevo-Diccionario; $dictSec = $sec }
    $clave = $c -join "\`t"
    $ord = 0
    if ($dict.ContainsKey($clave)) { $ord = $dict[$clave] }
    $dict[$clave] = $ord + 1
    $items.Add(($clave + "\`t#" + [string]$ord))
    if ($stP0) { $f0 = Fila-P0Fusion $gp $r $c $stP0; if ($f0) { $p0.Add($f0) } }
    $r++
    if ($items.Count -ge $LOTE_MAX -or $t.Elapsed.TotalSeconds -ge $tope) { break }
  }
  $sal = @{ items = $items; idx = $r; dict = $dict; dictSec = $dictSec; p0 = $p0; dictP0 = $null }
  if ($stP0) { $sal.dictP0 = $stP0.dict }
  return $sal
}

# Clave «huecos» del latido: 'rellenando <releídas>/<total> <horas>h <hora en curso>' mientras hay horas con hueco,
# 'al-dia <horas revisadas>h <desde> a <hasta>[ releidas N]' sin huecos, o el motivo por el que no se revisa
# (sin-rango | sin-conteos | desordenada).
function Texto-Huecos {
  $t = [string]$script:huecosTexto
  if ($t.Length -gt 200) { $t = $t.Substring(0, 200) }
  return $t
}

function Texto-Rellenando($h) {
  return ('rellenando ' + [int]$script:huecosRonda.leidas + '/' + [int]$script:huecosRonda.total + ' ' + [int]$h.horas + 'h ' + $h.clave)
}

# Un paso de relleno (tope ESPEJO_TOPE_HUECO s). Se llama solo con el turno al día. Devuelve @{ resp; enviadas; sigue }:
# sigue = quedan horas con hueco (el ciclo siguiente vuelve enseguida, con «Actualizar» al menos cada ESPEJO_CADA).
function Paso-Huecos($gp, [int]$filas, [string[]]$rango, $estC) {
  $out = @{ resp = ''; enviadas = 0; sigue = $false }
  $ahora = Get-Date
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  $h = $script:huecoActual
  # Una hora a medias sigue solo si la tabla es la misma (misma primera fila del tramo y el tramo entero a la vista).
  if ($h) {
    $firma = ((Fila-Celdas $gp ([int]$h.desde)) -join "\`t")
    if ($filas -lt [int]$h.hasta -or $firma -ne $h.firma) { Log ('huecos: la tabla cambió, se vuelve a planear (' + $h.clave + ').'); $h = $null; $script:huecoActual = $null; $script:huecosPlan = $null }
  }
  # Las horas que quedan del plan de esta ronda (la tabla solo crece al final: sus índices siguen valiendo si la primera
  # fila de cada hora es la misma). Sin plan, se planea de nuevo con conteos frescos o en caché.
  if (-not $h -and $script:huecosPlan -and $script:huecosPlan.Count -gt 0) {
    $x = $script:huecosPlan[0]
    $script:huecosPlan.RemoveAt(0)
    if ($filas -ge [int]$x.hasta -and ((Fila-Celdas $gp ([int]$x.desde)) -join "\`t") -eq $x.firma) {
      $h = @{ clave = $x.clave; desde = [int]$x.desde; hasta = [int]$x.hasta; idx = [int]$x.desde; matrix = [int]$x.matrix; espejo = [int]$x.espejo; dict = (Nuevo-Diccionario); dictSec = ''; firma = $x.firma; horas = $script:huecosPlan.Count + 1 }
      $script:huecoActual = $h
      Log ('huecos: relee ' + $h.clave + ' h (Matrix ' + $h.matrix + ' filas, espejo ' + $h.espejo + ').')
    } else {
      Log ('huecos: la tabla cambió, se vuelve a planear (' + $x.clave + ').')
      $script:huecosPlan = $null
    }
  }
  if (-not $h) {
    $horas = Horas-Rango $rango $ahora
    if ($horas.Count -eq 0) { $script:huecosTexto = 'sin-rango'; return $out }
    $fechas = [string[]]@($horas | ForEach-Object { $_.ToString('yyyy-MM-dd') } | Select-Object -Unique)
    $clavesF = $fechas -join ','
    $c = $script:conteos
    $pedidos = $false
    if (-not $c -or $c.fechas -ne $clavesF -or ($ahora - $c.en).TotalMinutes -ge $script:minConteos) {
      $d = Pide-Conteos $fechas
      if ($null -eq $d) { $script:huecosTexto = 'sin-conteos'; return $out }
      $c = @{ en = $ahora; fechas = $clavesF; datos = $d }
      $script:conteos = $c
      $pedidos = $true
    }
    $plan = Plan-Huecos $gp $filas $horas $c.datos
    if ($plan.error) { $script:huecosTexto = $plan.error; Log ('huecos: ' + $plan.error + ', no se relee nada.'); return $out }
    # Un hueco en una hora que seguía en curso cuando se pidieron los conteos puede ser solo un conteo viejo: se piden otra vez.
    $reciente = @($plan.huecos | Where-Object { (Fecha-Exacta ($_.clave + ':00:00')).AddHours(1) -gt $c.en.AddMinutes(-10) })
    if ($reciente.Count -gt 0 -and -not $pedidos) {
      $d = Pide-Conteos $fechas
      if ($null -eq $d) { $script:huecosTexto = 'sin-conteos'; return $out }
      $c = @{ en = $ahora; fechas = $clavesF; datos = $d }
      $script:conteos = $c
      $plan = Plan-Huecos $gp $filas $horas $c.datos
      if ($plan.error) { $script:huecosTexto = $plan.error; return $out }
    }
    $desdeT = $horas[$horas.Count - 1].ToString('yyyy-MM-dd HH')
    $hastaT = $horas[0].ToString('yyyy-MM-dd HH')
    if ($plan.huecos.Count -eq 0) {
      $t = 'al-dia ' + $plan.revisadas + 'h ' + $desdeT + ' a ' + $hastaT
      if ($script:huecosRonda) { $t += ' releidas ' + [int]$script:huecosRonda.leidas; Log ('huecos: al día; ' + [int]$script:huecosRonda.leidas + ' filas releídas en esta ronda.') }
      $script:huecosRonda = $null
      $script:huecosTexto = $t
      return $out
    }
    $falta = 0
    foreach ($x in $plan.huecos) { $falta += [int]$x.matrix }
    if (-not $script:huecosRonda) {
      $script:huecosRonda = @{ leidas = 0; total = $falta }
      Log ('huecos: ' + $plan.huecos.Count + ' horas con menos filas en el espejo que en Matrix (' + $falta + ' filas a releer), entre ' + $desdeT + ' y ' + $hastaT + '.')
    } else {
      $script:huecosRonda.total = [int]$script:huecosRonda.leidas + $falta
    }
    $script:huecosPlan = $plan.huecos
    $x = $script:huecosPlan[0]
    $script:huecosPlan.RemoveAt(0)
    $h = @{ clave = $x.clave; desde = [int]$x.desde; hasta = [int]$x.hasta; idx = [int]$x.desde; matrix = [int]$x.matrix; espejo = [int]$x.espejo; dict = (Nuevo-Diccionario); dictSec = ''; firma = $x.firma; horas = $script:huecosPlan.Count + 1 }
    $script:huecoActual = $h
    Log ('huecos: relee ' + $h.clave + ' h (Matrix ' + $h.matrix + ' filas, espejo ' + $h.espejo + ').')
  }
  while ($reloj.Elapsed.TotalSeconds -lt $script:topeHuecoSeg -and [int]$h.idx -lt [int]$h.hasta) {
    $lec = Lee-Hueco $gp $h ($script:topeHuecoSeg - $reloj.Elapsed.TotalSeconds)
    if (-not $lec) { Log ('huecos: una fila no es de ' + $h.clave + ' h: se vuelve a planear.'); $script:huecoActual = $null; $script:huecosPlan = $null; $out.sigue = $true; return $out }
    if ($lec.items.Count -gt 0) {
      $script:huecosTexto = 'rellenando ' + ([int]$script:huecosRonda.leidas + $lec.items.Count) + '/' + [int]$script:huecosRonda.total + ' ' + [int]$h.horas + 'h ' + $h.clave
      $estC.huecos = Texto-Huecos
      # e1.11: con el fusionado, sus filas de Puerta 0 van antes (sin ellas es el Envia de siempre).
      $resp = Envia-Lote ([string[]]$lec.items.ToArray()) ([string[]]$lec.p0.ToArray()) $estC $false
      $out.resp = $resp
      if ($resp -ne 'ok') { $script:huecosTexto = Texto-Rellenando $h; $out.sigue = ($resp -ne 'fin'); return $out }
      $out.enviadas += $lec.items.Count
      $script:huecosRonda.leidas = [int]$script:huecosRonda.leidas + $lec.items.Count
    }
    $h.idx = $lec.idx; $h.dict = $lec.dict; $h.dictSec = $lec.dictSec; $h.dictP0 = $lec.dictP0
  }
  $script:huecosTexto = Texto-Rellenando $h
  if ([int]$h.idx -ge [int]$h.hasta) {
    # Hora terminada: hasta los conteos siguientes, el espejo de esa hora cuenta como el de Matrix. Si ya se releyó dos
    # veces y el espejo sigue corto, no se insiste en esta corrida (queda en el log).
    $f = $h.clave.Substring(0, 10)
    $hh = $h.clave.Substring(11, 2)
    $n = 0
    if ($script:horasReleidas.ContainsKey($h.clave)) { $n = [int]$script:horasReleidas[$h.clave] }
    $script:horasReleidas[$h.clave] = $n + 1
    if ($n + 1 -ge 2) { $script:horasAgotadas[$h.clave] = $true; Log ('huecos: ' + $h.clave + ' h releída 2 veces; no se insiste en esta corrida.') }
    if ($script:conteos -and $script:conteos.datos[$f]) { $script:conteos.datos[$f][$hh] = [int]$h.matrix }
    Log ('huecos: ' + $h.clave + ' h releída (' + $h.matrix + ' filas).')
    $script:huecoActual = $null
  }
  $out.sigue = $true
  return $out
}

# ---- e1.10: Puerta 0 (puro) ----
# Nombres EXACTOS (tras quitar tildes, mayúsculas y espacios de más) del control que elige cada informe.
$RE_INF_P0 = '^puerta 0$'
$RE_INF_PIEZA = '^pieza (a )?pieza grader$'
$VIAS_P0 = [string[]]@('pestana', 'boton', 'menu')
$FMT_P0 = 'yyyy-MM-dd HH:mm:ss'

# p0Pedido de la respuesta CRUDA de la función: el ISO tal cual ('' si no viene o no tiene forma de ISO en UTC).
function Iso-Pedido([string]$crudo, [string]$campo = 'p0Pedido') {
  if (-not $crudo) { return '' }
  $m = [regex]::Match($crudo, '"' + [regex]::Escape($campo) + '"\\s*:\\s*"(\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d{1,9})?Z)"')
  if ($m.Success) { return $m.Groups[1].Value }
  return ''
}

function Fecha-P0([string]$s) {
  $t = [datetime]::MinValue
  if ([datetime]::TryParseExact($s, $FMT_P0, [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$t)) { return $t }
  return $null
}

# Cierre de turno en curso: 'yyyy-MM-dd HH' del cambio de turno (07 o 19) si ahora cae entre +10 y +55 min; '' si no.
function Clave-Cierre([datetime]$ahora) {
  foreach ($h in @(7, 19)) {
    $t = $ahora.Date.AddHours($h)
    $min = ($ahora - $t).TotalMinutes
    if ($min -ge 10 -and $min -lt 55) { return $t.ToString('yyyy-MM-dd HH') }
  }
  return ''
}

# Por qué alternar a «Puerta 0» ahora: pedido (uno no atendido) | cierre | hora | ''. $st = p0.json: hora (último
# intento, «yyyy-MM-dd HH:mm:ss»), cierre (último cierre leído) y pedido (último ISO atendido).
function Motivo-P0([datetime]$ahora, $st, [string]$pedido) {
  if ($pedido -and $pedido -ne [string]$st.pedido) { return 'pedido' }
  $c = Clave-Cierre $ahora
  if ($c -and $c -ne [string]$st.cierre) { return 'cierre' }
  $t = Fecha-P0 ([string]$st.hora)
  # Sin intento previo, reloj movido hacia atrás o una hora desde el último intento.
  if (-not $t -or $t -gt $ahora.AddMinutes(1) -or ($ahora - $t).TotalMinutes -ge 60) { return 'hora' }
  return ''
}

# Celdas leídas de «Puerta 0» → filas del contrato (11 celdas + #n). #n = cuántas veces apareció antes la MISMA fila
# completa en toda la tabla (diccionario de la tabla entera: no supone orden). Descarta lo que la función rechazaría
# (sin fecha u hora válidas, más de 300 caracteres, #n de más de 4 cifras): una sola fila mala tumba el lote entero.
# primera/ultima = la menor y la mayor «fecha hora» enviada.
function Filas-P0($celdas) {
  $dict = Nuevo-Diccionario
  $out = New-Object System.Collections.Generic.List[string]
  $primera = ''
  $ultima = ''
  $malas = 0
  # Sin @(): con una List[object] de arreglos, @() falla («Los tipos de argumentos no coinciden»).
  foreach ($c0 in $celdas) {
    $c = [string[]]@(@($c0) | ForEach-Object { ([string]$_ -replace '[\\t\\r\\n]', ' ').Trim() })
    if ($c.Count -ne 11 -or $c[2] -notmatch '^\\d{4}-\\d{2}-\\d{2}$' -or $c[3] -notmatch '^\\d{2}:\\d{2}:\\d{2}$') { $malas++; continue }
    $clave = $c -join "\`t"
    $ord = 0
    if ($dict.ContainsKey($clave)) { $ord = $dict[$clave] }
    $dict[$clave] = $ord + 1
    $fila = $clave + "\`t#" + [string]$ord
    if ($ord -gt 9999 -or $fila.Length -gt 300) { $malas++; continue }
    $out.Add($fila)
    $s = $c[2] + ' ' + $c[3]
    if (-not $primera -or [string]::CompareOrdinal($s, $primera) -lt 0) { $primera = $s }
    if (-not $ultima -or [string]::CompareOrdinal($s, $ultima) -gt 0) { $ultima = $s }
  }
  return @{ filas = $out; primera = $primera; ultima = $ultima; malas = $malas }
}

# Vía para cambiar de informe. $cands: @{ via; nombre } (solo pestaña, botón u opción de menú con Invoke). Vale la primera
# vía de $vias con EXACTAMENTE un «Puerta 0» y un «Pieza pieza Grader». Si ninguna: varios (dos o más iguales) >
# sin-vuelta (hay «Puerta 0» pero no la vuelta) > sin-selector. Devuelve @{ resultado; via }.
function Selector-Via($cands, [string[]]$vias) {
  $rango = @{ 'sin-selector' = 0; 'sin-vuelta' = 1; 'varios' = 2 }
  $peor = 'sin-selector'
  foreach ($v in @($vias)) {
    $p0 = @(@($cands) | Where-Object { $_ -and $_.via -eq $v -and (Normaliza-Texto $_.nombre) -match $RE_INF_P0 }).Count
    $pz = @(@($cands) | Where-Object { $_ -and $_.via -eq $v -and (Normaliza-Texto $_.nombre) -match $RE_INF_PIEZA }).Count
    if ($p0 -eq 1 -and $pz -eq 1) { return @{ resultado = ''; via = $v } }
    $r = 'sin-selector'
    if ($p0 -gt 1 -or $pz -gt 1) { $r = 'varios' }
    elseif ($p0 -eq 1) { $r = 'sin-vuelta' }
    if ($rango[$r] -gt $rango[$peor]) { $peor = $r }
  }
  return @{ resultado = $peor; via = '' }
}

# Interruptor ALTERNAR: @{ on; vias; marca; bloqueado }. Texto del archivo = una sola vía (pestana | boton | menu);
# otro texto = ninguna. bloqueado = una vuelta falló con ESTA misma marca de ALTERNAR (se desbloquea reescribiéndolo).
function Alternar-Config {
  $r = @{ on = $false; vias = $VIAS_P0; marca = ''; bloqueado = $false }
  try {
    if (-not (Test-Path -LiteralPath $archivoAlternar)) { return $r }
    $r.marca = [string](Get-Item -LiteralPath $archivoAlternar).LastWriteTimeUtc.Ticks
  } catch { return $r }
  $r.on = $true
  $t = ''
  try { $t = Normaliza-Texto ([IO.File]::ReadAllText($archivoAlternar)) } catch { }
  if ($t) { $r.vias = [string[]]@($VIAS_P0 | Where-Object { $_ -eq $t }) }
  try {
    if ((Test-Path -LiteralPath $archivoAlternarBloq) -and ([IO.File]::ReadAllText($archivoAlternarBloq)).Trim().Split("\`t")[0] -eq $r.marca) { $r.bloqueado = $true }
  } catch { }
  return $r
}

function Bloquea-Alternar([string]$marca, [string]$motivo) {
  try { [IO.File]::WriteAllText($archivoAlternarBloq, ($marca + "\`t" + (Get-Date).ToString($FMT_P0) + "\`t" + $motivo), $UTF8) } catch { }
  Log ('p0: alternancia bloqueada (' + $motivo + '). No vuelve a alternar hasta que se escriba de nuevo ALTERNAR.')
}

# Estado de Puerta 0 que viaja en los envíos 'p0' (graderEspejoEstado.p0; claves fijas, muy por debajo de 24).
function Estado-P0([string]$resultado, [int]$filas, [string]$primera, [string]$ultima, [string]$motivo, [string]$pedido, [string]$via, [bool]$volvio, [string]$cambio) {
  return @{ resultado = $resultado; filas = $filas; primera = $primera; ultima = $ultima; motivo = $motivo; pedido = $pedido; via = $via; volvio = $volvio; cambio = $cambio; version = $VERSION }
}

# Rango o casilla «Limitar» distintos al volver a «Pieza pieza Grader» ('' si quedaron igual). Tope 200.
function Texto-Cambio($antes, $despues) {
  $p = New-Object System.Collections.Generic.List[string]
  $a = (@($antes.rango) -join ' a ')
  $d = (@($despues.rango) -join ' a ')
  if ($a -ne $d) { $p.Add('rango ' + $a + ' -> ' + $d) }
  if ([bool]$antes.limite -ne [bool]$despues.limite) { $p.Add('limitar ' + $(if ($despues.limite) { 'marcada' } else { 'desmarcada' })) }
  $t = $p -join '; '
  if ($t.Length -gt 200) { $t = $t.Substring(0, 200) }
  return $t
}

# p0.json: último intento de alternar, último cierre leído, último pedido atendido, última lectura pasiva y la marca de
# una alternancia en curso (si el lector muere a medias, el siguiente intenta volver al arrancar).
function Lee-EstadoP0 {
  $e = @{ hora = ''; cierre = ''; pedido = ''; pasivaEn = ''; pasivaFilas = -1; enCurso = $null }
  if (-not (Test-Path -LiteralPath $archivoP0)) { return $e }
  try {
    $j = Get-Content -LiteralPath $archivoP0 -Raw -Encoding UTF8 | ConvertFrom-Json
    $e.hora = [string]$j.hora
    $e.cierre = [string]$j.cierre
    # PowerShell 7 convierte el ISO a fecha al leer el JSON; PowerShell 5.1 (planta) lo deja como texto.
    if ($j.pedido -is [datetime]) { $e.pedido = $j.pedido.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') } else { $e.pedido = [string]$j.pedido }
    $e.pasivaEn = [string]$j.pasivaEn
    if ($null -ne $j.pasivaFilas) { $e.pasivaFilas = [int]$j.pasivaFilas }
    if ($j.enCurso) { $e.enCurso = @{ via = [string]$j.enCurso.via; desde = [string]$j.enCurso.desde; marca = [string]$j.enCurso.marca } }
  } catch { Log 'p0.json ilegible: se empieza de cero.' }
  return $e
}
function Guarda-EstadoP0($e) {
  try {
    $tmp = $archivoP0 + '.tmp'
    [IO.File]::WriteAllText($tmp, (ConvertTo-Json -InputObject $e -Depth 4), $UTF8)
    Move-Item -LiteralPath $tmp -Destination $archivoP0 -Force
  } catch { Log ('p0.json no guardado: ' + $_.Exception.Message) }
}

# ---- e1.10: Puerta 0 (UI Automation) ----
$TIPOS_VIA = @{ 'ControlType.TabItem' = 'pestana'; 'ControlType.Button' = 'boton'; 'ControlType.RadioButton' = 'boton'; 'ControlType.MenuItem' = 'menu' }
# Menú de la barra que puede tener los informes (se abre solo si es exactamente uno).
$RE_MENU_INFORMES = '^(informes?|reports?|ver|view|ventana|window|listados?)$'

function Tiene-Patron($e, $prop) { try { return [bool]$e.GetCurrentPropertyValue($prop) } catch { return $false } }

# Junta los candidatos @{ via; nombre; el } (pestaña, botón u opción de menú con Invoke y nombre exacto de informe;
# nunca lista, árbol ni combo) y los menús de la barra con nombre de informes (@{ nombre; el } con ExpandCollapse).
function Busca-Nodo($e, [int]$nivel, $acc, $reloj, [bool]$enBarra) {
  if ($acc.visitados -ge 4000 -or $nivel -gt 18 -or $reloj.Elapsed.TotalSeconds -gt 20) { return }
  $acc.visitados++
  $tipo = ''
  $nom = ''
  try { $tipo = [string]$e.Current.ControlType.ProgrammaticName; $nom = [string]$e.Current.Name } catch { return }
  $n = Normaliza-Texto $nom
  if ($TIPOS_VIA.ContainsKey($tipo) -and ($n -match $RE_INF_P0 -or $n -match $RE_INF_PIEZA) -and (Tiene-Patron $e $AE::IsInvokePatternAvailableProperty)) {
    $acc.cands.Add(@{ via = $TIPOS_VIA[$tipo]; nombre = $nom; el = $e })
  }
  if ($enBarra -and $tipo -eq 'ControlType.MenuItem' -and $n -match $RE_MENU_INFORMES -and (Tiene-Patron $e $AE::IsExpandCollapsePatternAvailableProperty)) {
    $acc.menus.Add(@{ nombre = $nom; el = $e })
  }
  $h = $null
  try { $h = $WALK.GetFirstChild($e) } catch { }
  $k = 0
  while ($h -and $k -lt 300) {
    Busca-Nodo $h ($nivel + 1) $acc $reloj ($tipo -eq 'ControlType.MenuBar')
    $k++
    try { $h = $WALK.GetNextSibling($h) } catch { $h = $null }
  }
}

# La ventana y las demás ventanas de su proceso (en Qt el menú abierto es una ventana aparte).
function Ventanas-Proceso($ventana) {
  $l = New-Object System.Collections.Generic.List[object]
  if (-not $ventana) { return , $l }
  $l.Add($ventana)
  try {
    $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, [int]$ventana.Current.ProcessId)
    foreach ($v in $AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)) {
      if (-not [System.Windows.Automation.Automation]::Compare($v, $ventana)) { $l.Add($v) }
    }
  } catch { }
  return , $l
}

function Busca-Informes($ventana) {
  $acc = @{ cands = (New-Object System.Collections.Generic.List[object]); menus = (New-Object System.Collections.Generic.List[object]); visitados = 0 }
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  foreach ($r in (Ventanas-Proceso $ventana)) { Busca-Nodo $r 0 $acc $reloj $false }
  return $acc
}

function Cierra-Menu($m) {
  if (-not $m) { return }
  try { $m.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Collapse() } catch { }
}

# Candidatos de una vía. Para «menu», si sus opciones no están a la vista, abre (Expand) el ÚNICO menú de la barra con
# nombre de informes y las busca ahí; devuelve ese menú para cerrarlo si no se usa. @{ cands; menu }
function Candidatos-Via($ventana, [string]$via) {
  $b = Busca-Informes $ventana
  $out = @{ cands = @($b.cands | Where-Object { $_.via -eq $via }); menu = $null }
  if ($via -ne 'menu' -or $out.cands.Count -gt 0 -or $b.menus.Count -ne 1) { return $out }
  $m = $b.menus[0].el
  try { $m.GetCurrentPattern([System.Windows.Automation.ExpandCollapsePattern]::Pattern).Expand() } catch { return $out }
  $out.menu = $m
  Start-Sleep -Milliseconds 600
  $out.cands = @((Busca-Informes $ventana).cands | Where-Object { $_.via -eq 'menu' })
  return $out
}

# Busca de nuevo (los controles pueden rehacerse al cambiar de informe) y pulsa el único control de esa vía con ese
# nombre. $true si el Invoke no falló.
function Invoca-Informe($ventana, [string]$via, [string]$re) {
  $cv = Candidatos-Via $ventana $via
  $obj = @($cv.cands | Where-Object { (Normaliza-Texto $_.nombre) -match $re })
  if ($obj.Count -ne 1) { Cierra-Menu $cv.menu; Log ('p0: en la vía ' + $via + ' hay ' + $obj.Count + ' controles para ' + $re + '.'); return $false }
  try { $obj[0].el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); return $true }
  catch { Cierra-Menu $cv.menu; Log ('p0: Invoke de «' + $obj[0].nombre + '» falló: ' + $_.Exception.Message); return $false }
}

# Espera hasta que la tabla grande sea de ese informe ('p0' | 'pieza'). Sin DETENER: también corre en la vuelta.
function Espera-Informe([string]$cual, [double]$seg) {
  $t = [Diagnostics.Stopwatch]::StartNew()
  while ($true) {
    $f = Foto
    if ($cual -eq 'p0' -and $f.p0) { return $f }
    if ($cual -eq 'pieza' -and -not $f.error) { return $f }
    if ($t.Elapsed.TotalSeconds -ge $seg) { return $null }
    Start-Sleep -Milliseconds 1000
  }
}

# Tres lecturas iguales de RowCount separadas 2 s. -1 si no se estabiliza antes del tope.
function Filas-Estables($gp, [double]$tope) {
  $ult = -1
  $iguales = 0
  $t = [Diagnostics.Stopwatch]::StartNew()
  while ($t.Elapsed.TotalSeconds -lt $tope) {
    $n = -1
    try { $n = [int]$gp.Current.RowCount } catch { return -1 }
    if ($n -eq $ult) { $iguales++ } else { $iguales = 1; $ult = $n }
    if ($iguales -ge 3) { return $n }
    Start-Sleep -Milliseconds 2000
  }
  return -1
}

# Lee la tabla de «Puerta 0» entera a memoria (tope en segundos: entonces parcial).
function Lee-CeldasP0($gp, [int]$filas, [double]$tope) {
  $l = New-Object System.Collections.Generic.List[object]
  $t = [Diagnostics.Stopwatch]::StartNew()
  for ($r = 0; $r -lt $filas; $r++) {
    if ($t.Elapsed.TotalSeconds -ge $tope) { return @{ celdas = $l; parcial = $true } }
    $l.Add((Fila-Celdas $gp $r))
  }
  return @{ celdas = $l; parcial = $false }
}

# En «Puerta 0»: desmarca «Limitar el informe» si hay exactamente una y está marcada.
function Desmarca-Limitar($ventana) {
  if (-not $ventana) { return }
  $acc = @{ grillas = (New-Object System.Collections.Generic.List[object]); casillas = (New-Object System.Collections.Generic.List[object]); fechas = (New-Object System.Collections.Generic.List[string]); licencia = $false; visitados = 0; procesos = 0 }
  Recorre $ventana 0 $acc ([Diagnostics.Stopwatch]::StartNew())
  $lim = @($acc.casillas | Where-Object { $_.nombre -match '^\\s*Limitar el informe' })
  if ($lim.Count -ne 1 -or $lim[0].estado -ne 'On') { return }
  try { $lim[0].el.GetCurrentPattern([System.Windows.Automation.TogglePattern]::Pattern).Toggle() } catch { }
  Log ('p0: casilla «Limitar» de «Puerta 0» ' + $(if ((Estado-Casilla $lim[0].el) -eq 'Off') { 'desmarcada.' } else { 'sigue marcada.' }))
}

# Alternancia completa desde «Pieza pieza Grader» ($pieza = @{ el; rango; limite } del ciclo sano). Lee a memoria, vuelve
# SIEMPRE (finally) verificando el encabezado de pieza y recién después se envía. Devuelve @{ resultado; filas;
# primera; ultima; via; volvio; cambio }.
function Alterna-P0($pieza, $cfg) {
  $r = @{ resultado = ''; filas = (New-Object System.Collections.Generic.List[string]); primera = ''; ultima = ''; via = ''; volvio = $true; cambio = '' }
  $ventana = Ventana-Raiz $pieza.el
  if (-not $ventana) { $r.resultado = 'sin-selector'; return $r }
  $todos = New-Object System.Collections.Generic.List[object]
  foreach ($v in @($cfg.vias)) {
    $cv = Candidatos-Via $ventana $v
    foreach ($x in $cv.cands) { $todos.Add($x) }
    $s = Selector-Via $cv.cands @($v)
    Cierra-Menu $cv.menu
    if (-not $s.resultado) { $r.via = $v; break }
  }
  if (-not $r.via) { $r.resultado = (Selector-Via $todos.ToArray() $cfg.vias).resultado; return $r }
  $st = Lee-EstadoP0
  $st.enCurso = @{ via = $r.via; desde = (Get-Date).ToString($FMT_P0); marca = [string]$cfg.marca }
  Guarda-EstadoP0 $st
  try {
    if (-not (Invoca-Informe $ventana $r.via $RE_INF_P0)) { $r.resultado = 'error' }
    else {
      $fp = Espera-Informe 'p0' 30
      if (-not $fp) { $r.resultado = 'no-cambia' }
      else {
        Desmarca-Limitar (Ventana-Raiz $fp.p0.el)
        $bot = Boton-Actualizar (Ventana-De $fp.p0.el)
        if ($bot) {
          try { $bot.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke() } catch { Log ('p0: «Actualizar» falló: ' + $_.Exception.Message) }
          Start-Sleep -Milliseconds ([int]($esperaRecarga * 1000))
          $fp = Espera-Informe 'p0' 30
        }
        $n = -1
        if ($fp) { $n = Filas-Estables $fp.p0.gp 120 }
        if ($n -lt 0) { $r.resultado = 'error'; Log 'p0: la tabla de «Puerta 0» no se estabilizó.' }
        else {
          $lc = Lee-CeldasP0 $fp.p0.gp $n $script:topeP0Seg
          $fl = Filas-P0 $lc.celdas
          $r.filas = $fl.filas
          $r.primera = $fl.primera
          $r.ultima = $fl.ultima
          $r.resultado = $(if ($lc.parcial) { 'parcial' } else { 'leido' })
          if ($fl.malas) { Log ('p0: ' + $fl.malas + ' filas sin fecha u hora válidas no se envían.') }
        }
      }
    }
  } catch {
    $r.resultado = 'error'
    Log ('p0: error en «Puerta 0» (línea ' + $_.InvocationInfo.ScriptLineNumber + '): ' + $_.Exception.Message)
  } finally {
    # La vuelta: si la tabla ya es de pieza no se toca nada; si no, una sola vez, verificando el encabezado.
    $fz = Foto
    if ($fz.error) {
      $fz = $null
      if (Invoca-Informe $ventana $r.via $RE_INF_PIEZA) { $fz = Espera-Informe 'pieza' 30 }
    }
    if ($fz) {
      $r.volvio = $true
      $r.cambio = Texto-Cambio $pieza @{ rango = $fz.rango; limite = $fz.limite }
    } else {
      $r.volvio = $false
      $r.resultado = 'no-volvio'
      Bloquea-Alternar ([string]$cfg.marca) 'no-volvio'
    }
    $st = Lee-EstadoP0
    $st.enCurso = $null
    Guarda-EstadoP0 $st
    # De vuelta en pieza: el ancla se busca por contenido y el plan de huecos se rehace (la tabla se recargó).
    $script:reanclar = $true
    $script:huecoActual = $null
    $script:huecosPlan = $null
  }
  return $r
}

# Envía las filas de Puerta 0 por lotes, todas con el estado final. Sin filas, un envío vacío con el estado.
function Envia-P0($filas, $estP0) {
  $arr = [string[]]@($filas)
  if ($arr.Count -eq 0) { return (Envia @() $estP0 'p0') }
  for ($i = 0; $i -lt $arr.Count; $i += $LOTE_MAX) {
    $u = [math]::Min($arr.Count, $i + $LOTE_MAX) - 1
    $resp = Envia ([string[]]$arr[$i..$u]) $estP0 'p0'
    if ($resp -ne 'ok') { return $resp }
  }
  return 'ok'
}

# Después del latido de pieza. $res = el ciclo de pieza; $sano = ciclo normal completo, enviado, sin huecos pendientes ni
# bloqueo. Lectura pasiva, alternancia o respuesta a un pedido. Devuelve @{ resp } ('' | ok | reintento | fin).
function Paso-P0($res, [bool]$sano) {
  $out = @{ resp = '' }
  # Un envío de Puerta 0 que falló por red se repite antes que nada (la lectura ya se hizo).
  if ($script:p0Pendiente) {
    $out.resp = Envia-P0 $script:p0Pendiente.filas $script:p0Pendiente.est
    if ($out.resp -ne 'reintento') { $script:p0Pendiente = $null }
    if ($out.resp -ne 'ok') { return $out }
  }
  $ahora = Get-Date
  $st = Lee-EstadoP0
  $pedido = [string]$script:p0Pedido
  if ($pedido -and $pedido -eq [string]$st.pedido) { $pedido = '' }
  # e1.11: con el fusionado, Puerta 0 ya viaja con cada lote: ni pasiva ni alternancia (sacaría el fusionado de
  # pantalla) ni «apagado» (sería falso). Un pedido nuevo fuerza una relectura desde el corte y se contesta «leido», con
  # las filas p0 que envió, recién cuando esa relectura terminó completa.
  if ($res.fusion) {
    if ($pedido -and $pedido -ne [string]$script:pedidoFusion) {
      $script:pedidoFusion = $pedido
      Pide-RelFusion ('pedido ' + $pedido)
      return $out
    }
    if (-not $script:pedidoFusion -or -not $script:fusionRelHecha) { return $out }
    $ped = [string]$script:pedidoFusion
    $out.resp = Envia-P0 @() (Estado-P0 'leido' ([int]$script:p0Relectura) '' '' 'pedido' $ped 'fusion' $true '')
    if ($out.resp -eq 'ok') { $st.pedido = $ped; Guarda-EstadoP0 $st; $script:pedidoFusion = ''; Log ('p0: pedido ' + $ped + ' atendido con el fusionado releído (' + [int]$script:p0Relectura + ' filas p0).') }
    return $out
  }
  # Pasiva: Matrix ya muestra «Puerta 0»; no se pulsa nada.
  if ([string]$res.error -eq 'otro-informe' -and $res.p0) {
    $pas = Fecha-P0 ([string]$st.pasivaEn)
    $vieja = (-not $pas -or $pas -gt $ahora.AddMinutes(1) -or ($ahora - $pas).TotalMinutes -ge 30)
    if (-not $pedido -and -not $vieja -and [int]$res.p0.filas -eq [int]$st.pasivaFilas) { return $out }
    $n = Filas-Estables $res.p0.gp 60
    if ($n -lt 0) { return $out }
    $lc = Lee-CeldasP0 $res.p0.gp $n $script:topeP0Seg
    $fl = Filas-P0 $lc.celdas
    $est = Estado-P0 $(if ($lc.parcial) { 'parcial' } else { 'pasiva' }) $fl.filas.Count $fl.primera $fl.ultima $(if ($pedido) { 'pedido' } else { 'pasiva' }) $pedido '' $false ''
    $out.resp = Envia-P0 $fl.filas $est
    if ($out.resp -eq 'ok') {
      $st.pasivaEn = $ahora.ToString($FMT_P0)
      $st.pasivaFilas = [int]$res.p0.filas
      if ($pedido) { $st.pedido = $pedido }
      Guarda-EstadoP0 $st
      Log ('p0: lectura pasiva de «Puerta 0»: ' + $fl.filas.Count + ' filas (' + $fl.primera + ' a ' + $fl.ultima + ')' + $(if ($pedido) { ', a pedido' } else { '' }) + '.')
    }
    return $out
  }
  $cfg = Alternar-Config
  $motivo = Motivo-P0 $ahora $st $pedido
  if (-not $motivo) { return $out }
  if (-not $cfg.on -or $cfg.bloqueado) {
    # Sin alternancia solo se contesta el pedido, para que el monitor diga por qué no llega.
    if ($motivo -ne 'pedido') { return $out }
    $resu = $(if ($cfg.on) { 'bloqueado' } else { 'apagado' })
    $out.resp = Envia-P0 @() (Estado-P0 $resu 0 '' '' 'pedido' $pedido '' $true '')
    if ($out.resp -eq 'ok') { $st.pedido = $pedido; Guarda-EstadoP0 $st; Log ('p0: pedido ' + $pedido + ' contestado «' + $resu + '».') }
    return $out
  }
  # Pospuesto (sin enviar nada): el pedido sigue pendiente mientras valga (1 h). Hora y cierre no van en modo vivo.
  if (-not $sano) { return $out }
  if ($motivo -ne 'pedido' -and (Texto-Vivo)) { return $out }
  # El intento se anota antes de alternar: un fallo no se repite en el ciclo siguiente.
  $st.hora = $ahora.ToString($FMT_P0)
  $c = Clave-Cierre $ahora
  if ($c) { $st.cierre = $c }
  if ($pedido) { $st.pedido = $pedido }
  Guarda-EstadoP0 $st
  Log ('p0: alterna a «Puerta 0» (' + $motivo + ', vías ' + ($cfg.vias -join ',') + ').')
  $r = Alterna-P0 @{ el = $res.el; rango = [string[]]@($res.rango); limite = [bool]$res.limite } $cfg
  $est = Estado-P0 $r.resultado $r.filas.Count $r.primera $r.ultima $motivo $pedido $r.via $r.volvio $r.cambio
  Log ('p0: ' + $r.resultado + ' filas=' + $r.filas.Count + ' via=' + $r.via + ' volvio=' + $r.volvio + $(if ($r.cambio) { ' cambio=' + $r.cambio } else { '' }))
  $out.resp = Envia-P0 $r.filas $est
  if ($out.resp -eq 'reintento') { $script:p0Pendiente = @{ filas = $r.filas; est = $est } }
  return $out
}

# Al arrancar: si el lector anterior murió con «Puerta 0» a la vista en medio de una alternancia, una sola vuelta
# verificada; si falla, la alternancia queda bloqueada igual que tras «no-volvio».
function Recupera-P0 {
  $st = Lee-EstadoP0
  if (-not $st.enCurso) { return }
  $via = [string]$st.enCurso.via
  $f = Foto
  if ($f.p0) {
    Log ('p0: el lector anterior quedó en «Puerta 0» a medias (vía ' + $via + '): intenta volver una vez.')
    $ventana = Ventana-Raiz $f.p0.el
    $ok = $false
    if ($ventana -and $VIAS_P0 -contains $via -and (Invoca-Informe $ventana $via $RE_INF_PIEZA)) { $ok = [bool](Espera-Informe 'pieza' 30) }
    if ($ok) { Log 'p0: de vuelta en «Pieza pieza Grader».'; $script:reanclar = $true }
    else { Bloquea-Alternar ([string]$st.enCurso.marca) 'no-volvio al arrancar' }
  }
  $st.enCurso = $null
  Guarda-EstadoP0 $st
}

# e1.10: Qt suele ignorar el «minimizado» del arranque. Durante el plazo minimiza las ventanas de los procesos de Matrix
# que arrancaron después de abrirlo (filtro de proceso + hora de inicio, no la ruta: puede ser un lanzador). Sin
# teclas ni foco. Corre fuera de todo ciclo: no usa Espera (DETENER solo corta la espera).
function Minimiza-Matrix {
  $m = $script:minimizar
  if (-not $m) { return }
  $script:minimizar = $null
  $hechas = @{}
  while ((Get-Date) -lt $m.hasta) {
    if (Test-Path -LiteralPath $archivoDetener) { break }
    foreach ($p in @(Get-Process | Where-Object { $_.ProcessName -match $script:filtroProc })) {
      $ini = $null
      try { $ini = $p.StartTime } catch { continue }
      if ($ini -lt $m.desde.AddSeconds(-5)) { continue }
      try {
        $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, $p.Id)
        foreach ($v in $AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond)) {
          try {
            $wp = $v.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)
            if ($wp.Current.CanMinimize -and $wp.Current.WindowVisualState -ne [System.Windows.Automation.WindowVisualState]::Minimized) {
              $wp.SetWindowVisualState([System.Windows.Automation.WindowVisualState]::Minimized)
              $k = [string]$p.Id + ':' + [string]$v.Current.Name
              if (-not $hechas.ContainsKey($k)) { $hechas[$k] = $true; Log ('matrix: ventana «' + [string]$v.Current.Name + '» minimizada (pid ' + $p.Id + ').') }
            }
          } catch { }
        }
      } catch { }
    }
    Start-Sleep -Milliseconds 1000
  }
}

# ---- e1.12: recuperar Matrix a distancia (puro) ----
# Pedido manual (botón «Recuperar Matrix» de la ficha) o regla automática («Recuperar solo»). Escalera de 6 peldaños que
# se detiene en el primero que falla, sin deshacer nada. Nunca escribe al grader, sin teclado ni cursor (solo PostMessage
# al HWND de Matrix). Solo mata un proceso por PID y solo si su .exe es EXACTAMENTE el de matrix-ruta.txt.
$RECUP_PASOS = 6
$RECUP_USO_MIN_SEG = 600
$RECUP_TOPE_CIERRES = 3
$RECUP_TOPE_DIARIO = 6
$RECUP_ESPACIO_AUTO_MIN = 30
# e1.21: con el tope diario gastado y las Baader produciendo, un intento cada tanto.
$RECUP_ESPACIO_TOPE_MIN = 180
$RECUP_CIERRE_ESPERA_SEG = 20
$RECUP_VENTANA_SEG = 120
$RECUP_FUSION_SEG = 30
$RECUP_PERSISTE_SEG = 3
$RECUP_RUEDA_MAX = 12
# e1.12.1: como mucho 3 ítems de «Informes» (del último hacia arriba), «Actualizar» tras cada clic sin fusionado, y 1 s para que Qt reacomode.
$RECUP_ITEMS_MAX = 3
$RECUP_ACTUALIZA_SEG = 30
$RECUP_REACOMODA_SEG = 1
$RECUP_PERIODO = 'Últimas 24 horas'
# e1.14.1: el informe fusionado se busca por este nombre; y hasta 10 s a que la tabla tenga columnas tras activar Matrix.
$RECUP_NOMBRE_FUSION = 'Puerta 0 + Pieza pieza grader + extras'
$RECUP_COLUMNAS_SEG = 10
# Errores que, sostenidos, disparan la regla automática. «Sin filas nuevas» NO está: puede ser colación o planta parada.
$RECUP_ERRORES_AUTO = @('sin-matrix', 'sin-tabla', 'tabla-vacia', 'otro-informe', 'excepcion', 'tope-10-min', 'tabla-inestable')

# e1.16: fallas seguidas que llevan a reiniciar Matrix, minutos de «sin-filas» con las Baader produciendo y cuánto vale
# la marca de «recién abierto».
$RECUP_FALLAS_REINICIO = 2
$RECUP_SIN_FILAS_MIN = 30
$RECUP_ABIERTO_MIN = 30
# e1.18: informes de la lista buena mientras no haya una guardada (planta: 23 el 05-12 y el 07-12), cada cuánto se vuelve a
# mirar para aprenderla, intentos con las Baader paradas en 24 h, clics a «Informes» y pausa antes de repetir el clic.
$RECUP_LISTA_PLANTA = 23
$RECUP_LISTA_CADA_MIN = 30
$RECUP_TOPE_PARADAS = 3
$RECUP_CLICS_INFORMES = 2
$RECUP_CLIC_PAUSA_SEG = 5
$RECUP_ENCABEZADO_PX = 32
# e1.18: tras mover el selector de equipo: espera a que Matrix cargue, y hasta cuánto a que aparezca su lista de informes.
$RECUP_EQUIPO_SEG = 5
$RECUP_LISTA_SEG = 15

# Enteros y booleanos de la respuesta CRUDA de la función (como Iso-Pedido: sin convertir tipos).
function Campo-Entero([string]$crudo, [string]$campo) {
  if (-not $crudo) { return 0 }
  $m = [regex]::Match($crudo, '"' + [regex]::Escape($campo) + '"\\s*:\\s*(\\d{1,4})\\b')
  if ($m.Success) { return [int]$m.Groups[1].Value }
  return 0
}
function Campo-Verdadero([string]$crudo, [string]$campo) {
  if (-not $crudo) { return $false }
  return [bool]([regex]::IsMatch($crudo, '"' + [regex]::Escape($campo) + '"\\s*:\\s*true\\b'))
}
# Minutos de la regla automática: de 10 a 120; cualquier otra cosa = apagada (0).
function Minutos-Auto([string]$crudo) {
  $n = Campo-Entero $crudo 'recuperarAuto'
  if ($n -ge 10 -and $n -le 120) { return $n }
  return 0
}

# Clave «matrix» (tope 200: la función rechaza el envío ENTERO si se pasa): «recup <pedidoISO|auto> paso=N/6 <resultado> HH:mm».
# Resultados: en-curso, recuperado, recuperado-periodo-a-mano, detenido:<motivo>, espera-uso, licencia, bloqueada,
# tope-cierres, tope-diario, espera-baader.
function Texto-Recup([string]$pedido, [int]$paso, [string]$resultado, [datetime]$ahora) {
  $p = $(if ($pedido) { $pedido } else { 'auto' })
  $r = (([string]$resultado) -replace '\\s+', '-')
  $pre = 'recup ' + $p + ' paso=' + $paso + '/' + $RECUP_PASOS + ' '
  $suf = ' ' + $ahora.ToString('HH:mm', [Globalization.CultureInfo]::InvariantCulture)
  # e1.14.1: se recorta el resultado (no el total), para que la hora del final no se pierda.
  $max = 200 - $pre.Length - $suf.Length
  if ($r.Length -gt $max) { $r = $r.Substring(0, [math]::Max(1, $max)) }
  return ($pre + $r + $suf)
}

# PIDs cuyo .exe es EXACTAMENTE la ruta guardada ($procesos = @{ Id; Ruta; Responde }). Sin ruta guardada: ninguno.
function Pids-Matrix($procesos, [string]$ruta) {
  $r = New-Object System.Collections.Generic.List[int]
  if ($ruta) {
    foreach ($p in @($procesos)) {
      if ($p -and [string]$p.Ruta -and [string]::Equals([string]$p.Ruta, $ruta, [StringComparison]::OrdinalIgnoreCase)) { $r.Add([int]$p.Id) }
    }
  }
  return $r.ToArray()
}
# Procesos de Matrix a mirar: los de la ruta guardada; sin ruta guardada, todos los que calzan con el filtro.
function Relevantes($procesos, [string]$ruta) {
  $l = @($procesos | Where-Object { $_ })
  if (-not $ruta) { return $l }
  return @($l | Where-Object { [string]$_.Ruta -and [string]::Equals([string]$_.Ruta, $ruta, [StringComparison]::OrdinalIgnoreCase) })
}

# Rectángulos en pantalla como @{ x; y; w; h }. $area = $null: solo importa que el ítem tenga tamaño.
function Esta-Visible($r, $area) {
  if (-not $r -or $r.w -lt 4 -or $r.h -lt 4) { return $false }
  if (-not $area) { return $true }
  return ($r.x -ge ($area.x - 2) -and $r.y -ge ($area.y - 2) -and ($r.x + $r.w) -le ($area.x + $area.w + 2) -and ($r.y + $r.h) -le ($area.y + $area.h + 2))
}

# Segundos desde el último uso real del PC, a partir de GetLastInputInfo y el reloj de Windows (32 bits, con vuelta).
function Segundos-De-Reloj([uint32]$ultimo, [int]$tick) {
  $ahora = [BitConverter]::ToUInt32([BitConverter]::GetBytes($tick), 0)
  $dif = [int64]$ahora - [int64]$ultimo
  if ($dif -lt 0) { $dif += 4294967296 }
  return [int][math]::Floor($dif / 1000)
}

# Veces dentro de las últimas 24 h de un archivo { "veces": ["yyyy-MM-ddTHH:mm:ss", …] } (aperturas, cierres, recuperaciones).
function Lee-VecesDe([string]$archivo, [datetime]$ahora) {
  $l = New-Object System.Collections.Generic.List[datetime]
  if (-not (Test-Path -LiteralPath $archivo)) { return , $l }
  try {
    $j = Get-Content -LiteralPath $archivo -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($s in @($j.veces)) {
      $t = [datetime]::MinValue
      $ok = $false
      if ($s -is [datetime]) { $t = $s; $ok = $true }
      else { $ok = [datetime]::TryParseExact([string]$s, 'yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::None, [ref]$t) }
      if ($ok -and ($ahora - $t).TotalHours -lt 24 -and $t -le $ahora.AddMinutes(1)) { $l.Add($t) }
    }
  } catch { }
  return , $l
}
function Anota-VecesDe([string]$archivo, $veces, [datetime]$ahora) {
  $veces.Add($ahora)
  $txt = ConvertTo-Json -InputObject @{ veces = [string[]]@($veces | ForEach-Object { $_.ToString('yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture) }) } -Compress
  try { [IO.File]::WriteAllText($archivo, $txt, $UTF8) } catch { Log ('recuperar: no se pudo guardar ' + (Split-Path -Leaf $archivo)) }
}
function Ultima-Vez($veces) {
  $ult = $null
  foreach ($t in $veces) { if (-not $ult -or $t -gt $ult) { $ult = $t } }
  return $ult
}

# e1.21: cada versión nueva parte con la cuenta en cero. La marca se escribe y se comprueba ANTES de borrar: si no se puede
# guardar, la cuenta queda como estaba (así reiniciar el lector nunca borra el tope).
function Estrena-Cuenta {
  try {
    $antes = ''
    if (Test-Path -LiteralPath $archivoRecupVersion) { $antes = ([IO.File]::ReadAllText($archivoRecupVersion)).Trim() }
    if ($antes -eq $VERSION) { return $false }
    [IO.File]::WriteAllText($archivoRecupVersion, $VERSION, $UTF8)
    if (([IO.File]::ReadAllText($archivoRecupVersion)).Trim() -ne $VERSION) { return $false }
    if (Test-Path -LiteralPath $archivoRecuperaciones) { Remove-Item -LiteralPath $archivoRecuperaciones -Force -ErrorAction Stop }
    Log ('recuperar: versión nueva ' + $VERSION + ': la cuenta de intentos parte en cero.')
    return $true
  } catch { Log ('recuperar: la cuenta de intentos no se reinició: ' + $_.Exception.Message); return $false }
}
# e1.21: el último resultado, con su hora, para repetirlo si el lector se reinicia. Vale 1 h, como en memoria.
function Guarda-TextoRecup([datetime]$ahora) {
  try { [IO.File]::WriteAllText($archivoRecupTexto, ($ahora.ToString('yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture) + '|' + [string]$script:matrixTexto), $UTF8) }
  catch { Log ('recuperar: resultado no guardado: ' + $_.Exception.Message) }
}
function Repone-TextoRecup([datetime]$ahora) {
  try {
    if (-not (Test-Path -LiteralPath $archivoRecupTexto)) { return }
    $s = ([IO.File]::ReadAllText($archivoRecupTexto)).Trim()
    if ($s.Length -gt 220 -or $s -notmatch '^(\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d)\\|(recup \\S+ paso=\\d/\\d \\S+ \\d\\d:\\d\\d)$') { return }
    $txt = $Matches[2]
    $t = [datetime]::ParseExact($Matches[1], 'yyyy-MM-ddTHH:mm:ss', [Globalization.CultureInfo]::InvariantCulture)
    if ($t -gt $ahora.AddMinutes(1) -or ($ahora - $t).TotalMinutes -ge 60) { return }
    $script:matrixTexto = $txt
    $script:recupHasta = $t.AddHours(1)
  } catch { }
}

# recuperar.json: último pedido manual atendido (se atiende UNA vez por pedido). PowerShell 7 convierte el ISO a fecha al
# leer el JSON; PowerShell 5.1 (planta) lo deja como texto.
function Lee-EstadoRecuperar {
  $e = @{ ultimo = '' }
  if (-not (Test-Path -LiteralPath $archivoRecuperar)) { return $e }
  try {
    $j = Get-Content -LiteralPath $archivoRecuperar -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($j.ultimo -is [datetime]) { $e.ultimo = $j.ultimo.ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ss.fffZ') } else { $e.ultimo = [string]$j.ultimo }
  } catch { Log 'recuperar.json ilegible: se empieza de cero.' }
  return $e
}
function Guarda-EstadoRecuperar([string]$ultimo) {
  try {
    $tmp = $archivoRecuperar + '.tmp'
    [IO.File]::WriteAllText($tmp, (ConvertTo-Json -InputObject @{ ultimo = $ultimo } -Compress), $UTF8)
    Move-Item -LiteralPath $tmp -Destination $archivoRecuperar -Force
  } catch { Log ('recuperar.json no guardado: ' + $_.Exception.Message) }
}

# e1.16: fallas seguidas de la recuperación automática (0 sin archivo o ilegible). Guarda-Fallas dice si quedó guardado.
function Lee-Fallas {
  try {
    $s = ([IO.File]::ReadAllText($archivoFallas)).Trim()
    if ($s -match '^\\d{1,3}$') { return [int]$s }
  } catch { }
  return 0
}
function Guarda-Fallas([int]$n) {
  try {
    if ($n -gt 0) { [IO.File]::WriteAllText($archivoFallas, [string]$n, $UTF8) }
    elseif (Test-Path -LiteralPath $archivoFallas) { Remove-Item -LiteralPath $archivoFallas -Force -ErrorAction Stop }
  } catch { Log ('recuperar: contador de fallas no guardado: ' + $_.Exception.Message) }
  return ((Lee-Fallas) -eq $n)
}
# ¿El resultado es «no cargó el fusionado», «Matrix no responde» o (e1.18) «Informes» sin abrir o con otra lista? (lo que un reinicio de Matrix puede arreglar)
function Es-Falla-Recup([string]$resultado) {
  return ($resultado -match '^detenido:(no-cargo-fusionado|fusionado-sin-columnas|tabla-vacia|sin-filas|no-responde|informes-no-despliega|lista-distinta|otro-equipo)(\\||$)')
}
# e1.21: los clics no llegan a Matrix: repetir la escalera no ayuda, se reinicia a la primera.
function Es-Falla-Clics([string]$resultado) {
  return ($resultado -match '^detenido:(informes-no-despliega|otro-equipo)(\\||$)')
}
# Suma, deja o borra el contador según cómo terminó una recuperación automática. Barreras y topes no lo tocan.
function Anota-Fallas([string]$resultado) {
  if (Es-Falla-Recup $resultado) { [void](Guarda-Fallas ((Lee-Fallas) + 1)) }
  elseif ($resultado -like 'recuperado*' -or $resultado -like 'detenido:*') { [void](Guarda-Fallas 0) }
}

# ---- e1.12: recuperar Matrix a distancia (Windows y UI Automation) ----
# Cada efecto real vive detrás de una función fina (las pruebas la redefinen): Procesos-Matrix, Ruta-Guardada,
# Segundos-Sin-Uso, Cierra-Pid, Recup-Ventana, Recup-Informes, Info-Item, Recup-Clic, Recup-Rueda, Recup-Muestra,
# Recup-Oculta, Recup-Minimizada y Elige-Periodo-Forzado.
function Prepara-Nativos {
  if ('EspejoGrader.Recuperar' -as [type]) { return $true }
  try {
    $def = '[DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l); ' +
      '[DllImport("user32.dll")] public static extern bool ScreenToClient(IntPtr h, ref POINT p); ' +
      '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd); ' +
      '[DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO p); ' +
      '[StructLayout(LayoutKind.Sequential)] public struct POINT { public int X; public int Y; } ' +
      '[StructLayout(LayoutKind.Sequential)] public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }'
    Add-Type -Namespace EspejoGrader -Name Recuperar -MemberDefinition $def -ErrorAction Stop
    return $true
  } catch { Log ('recuperar: no se pudo preparar Windows: ' + $_.Exception.Message); return $false }
}

# Segundos desde la última tecla o movimiento del mouse en esta sesión; -1 si no se pudo saber (entonces no se toca nada).
function Segundos-Sin-Uso {
  if (-not (Prepara-Nativos)) { return -1 }
  try {
    $li = New-Object 'EspejoGrader.Recuperar+LASTINPUTINFO'
    $li.cbSize = [uint32][Runtime.InteropServices.Marshal]::SizeOf($li)
    if (-not [EspejoGrader.Recuperar]::GetLastInputInfo([ref]$li)) { return -1 }
    return (Segundos-De-Reloj ([uint32]$li.dwTime) ([int][Environment]::TickCount))
  } catch { return -1 }
}

# Ruta que el lector guardó al ver Matrix correr: la ÚNICA contra la que se compara un PID para cerrarlo. No usa
# Ruta-Matrix (que cae al único .exe de la carpeta de Marelec).
function Ruta-Guardada {
  try { if (Test-Path -LiteralPath $archivoRutaMatrix) { return ([IO.File]::ReadAllText($archivoRutaMatrix)).Trim() } } catch { }
  return ''
}

# Procesos que calzan con el filtro, con su .exe y si Windows los ve respondiendo (Process.Responding, sin tocar UI Automation).
function Procesos-Matrix {
  $l = New-Object System.Collections.Generic.List[object]
  foreach ($p in @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match $script:filtroProc })) {
    $ruta = ''
    try { $ruta = [string]$p.MainModule.FileName } catch { }
    $resp = $true
    try { $resp = [bool]$p.Responding } catch { }
    $l.Add(@{ Id = [int]$p.Id; Ruta = $ruta; Responde = $resp })
  }
  return $l.ToArray()
}

# Cierra UN proceso por PID: CloseMainWindow, espera y Kill solo si sigue vivo. 'cerro' | 'mato' | 'fallo'.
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

# La ventana de nivel superior de Matrix con su panel de menús (la de más MenuItem de los procesos de Matrix).
function Recup-Ventana {
  $mejor = $null
  $nMejor = 0
  foreach ($p in @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))) {
    try {
      $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, [int]$p.Id)
      $condItem = New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'MenuItem')
      foreach ($w in @($AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond))) {
        $n = @($w.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condItem)).Count
        if ($n -gt $nMejor) { $mejor = $w; $nMejor = $n }
      }
    } catch { }
  }
  return $mejor
}
function Recup-Minimizada($ventana) {
  try { return ($ventana.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern).Current.WindowVisualState -eq [System.Windows.Automation.WindowVisualState]::Minimized) } catch { return $false }
}
function Recup-ShowWindow($ventana, [int]$cmd) {
  if (-not (Prepara-Nativos)) { return $false }
  try {
    $h = [IntPtr][int]$ventana.Current.NativeWindowHandle
    if ($h -eq [IntPtr]::Zero) { return $false }
    return [bool][EspejoGrader.Recuperar]::ShowWindow($h, $cmd)
  } catch { return $false }
}
# SW_SHOWNOACTIVATE (4): la muestra sin quitarle el foco a nadie. SW_SHOWMINNOACTIVE (7): la vuelve a minimizar.
# (La recuperación además la activa con Recup-Activa; el periodo del ciclo normal no.)
function Recup-Muestra($ventana) { return (Recup-ShowWindow $ventana 4) }
function Recup-Oculta($ventana) { return (Recup-ShowWindow $ventana 7) }

# e1.14.1: tipo aparte (Prepara-Nativos no recompila si EspejoGrader.Recuperar ya existe).
function Prepara-Activar {
  if ('EspejoGrader.Activar' -as [type]) { return $true }
  try {
    $def = '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); ' +
      '[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h); ' +
      '[DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr h); ' +
      '[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr p); ' +
      '[DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool unir); ' +
      '[DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h); ' +
      '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd); ' +
      '[DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();'
    Add-Type -Namespace EspejoGrader -Name Activar -MemberDefinition $def -ErrorAction Stop
    return $true
  } catch { Log ('recuperar: no se pudo preparar la activación: ' + $_.Exception.Message); return $false }
}
# Trae Matrix al frente y la activa: une la entrada con la del hilo de la ventana del frente (el bloqueo de primer plano
# de Windows no deja a un proceso oculto activar otra ventana) y llama SetForegroundWindow. Sin teclado ni mouse.
# $true = Matrix quedó al frente.
function Recup-Activa($ventana) {
  if (-not (Prepara-Activar)) { return $false }
  $Win = [EspejoGrader.Activar]
  $h = [IntPtr]::Zero
  try { $h = [IntPtr][int]$ventana.Current.NativeWindowHandle } catch { }
  if ($h -eq [IntPtr]::Zero) { return $false }
  try {
    $fg = $Win::GetForegroundWindow()
    if ($fg -eq $h -and -not $Win::IsIconic($h)) { return $true }
    $yo = $Win::GetCurrentThreadId()
    $suyo = [uint32]0
    if ($fg -ne [IntPtr]::Zero) { $suyo = $Win::GetWindowThreadProcessId($fg, [IntPtr]::Zero) }
    $unido = $false
    if ($suyo -ne 0 -and $suyo -ne $yo) { $unido = [bool]$Win::AttachThreadInput($yo, $suyo, $true) }
    # SW_RESTORE (9) si sigue minimizada: en planta, minimizada o sin activar, Qt no cargó la tabla (07-12).
    try { if ($Win::IsIconic($h)) { [void]$Win::ShowWindow($h, 9) }; [void]$Win::BringWindowToTop($h); [void]$Win::SetForegroundWindow($h) }
    finally { if ($unido) { [void]$Win::AttachThreadInput($yo, $suyo, $false) } }
    return ($Win::GetForegroundWindow() -eq $h)
  } catch { Log ('recuperar: activar Matrix: ' + $_.Exception.Message); return $false }
}

# Panel «Informes»: la categoría de nombre «Informes» o, si las categorías no traen nombre y son 3, la 2.ª (Resultados,
# Informes, Configuración). @{ cat; area; items } con los MenuItem en orden de pantalla (los de una categoría plegada
# pueden no existir o no tener tamaño).
function Recup-Informes($ventana) {
  $vacio = @{ cat = $null; area = $null; items = @() }
  if (-not $ventana) { return $vacio }
  try {
    $cats = @($ventana.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'MenuCategory'))))
    $inf = $null
    foreach ($c in $cats) {
      $nom = ''
      try { $nom = Normaliza-Texto ([string]$c.Current.Name) } catch { }
      if ($nom -match '^(informes?|reports?)$') { $inf = $c; break }
    }
    if (-not $inf -and $cats.Count -eq 3) { $inf = $cats[1] }
    if (-not $inf) { return $vacio }
    $items = @($inf.FindAll([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'MenuItem'))))
    $area = $inf.FindFirst([System.Windows.Automation.TreeScope]::Descendants, (New-Object System.Windows.Automation.PropertyCondition($AE::ClassNameProperty, 'QScrollArea')))
    return @{ cat = $inf; area = $area; items = $items }
  } catch { return $vacio }
}
# Habilitado y rectángulo en pantalla de un elemento ($null si no tiene).
function Info-Item($el) {
  $r = $null
  $hab = $false
  if (-not $el) { return @{ habilitado = $false; rect = $null } }
  try { $hab = [bool]$el.Current.IsEnabled } catch { }
  try {
    $b = $el.Current.BoundingRectangle
    if (-not $b.IsEmpty) { $r = @{ x = [double]$b.X; y = [double]$b.Y; w = [double]$b.Width; h = [double]$b.Height } }
  } catch { }
  return @{ habilitado = $hab; rect = $r }
}
# ¿Los ítems de «Informes» están desplegados? (existen y alguno tiene tamaño)
function Recup-Desplegado($inf) {
  foreach ($it in @($inf.items)) { if (Esta-Visible (Info-Item $it).rect $null) { return $true } }
  return $false
}
function Ultimo-Habilitado($items) {
  $l = @($items)
  for ($i = $l.Count - 1; $i -ge 0; $i--) { if ((Info-Item $l[$i]).habilitado) { return $l[$i] } }
  return $null
}

# HWND de la ventana nativa que contiene el elemento (en Qt los ítems no tienen ventana propia).
function Recup-Hwnd($el) {
  $x = $el
  for ($i = 0; $i -lt 25 -and $x; $i++) {
    $n = 0
    try { $n = [int]$x.Current.NativeWindowHandle } catch { }
    if ($n -ne 0) { return [IntPtr]$n }
    try { $x = [System.Windows.Automation.TreeWalker]::RawViewWalker.GetParent($x) } catch { $x = $null }
  }
  return [IntPtr]::Zero
}
# Clic por mensaje en el centro del elemento (coordenadas de cliente), sin mover el cursor ni quitar el foco. '' = enviado.
function Recup-Clic($el, [int]$altoMax = 0) {
  if (-not (Prepara-Nativos)) { return 'sin-windows' }
  try {
    $r = $el.Current.BoundingRectangle
    if ($r.IsEmpty -or $r.Width -lt 4 -or $r.Height -lt 4) { return 'sin-posicion' }
    $h = Recup-Hwnd $el
    if ($h -eq [IntPtr]::Zero) { return 'sin-ventana' }
    $pt = New-Object 'EspejoGrader.Recuperar+POINT'
    $pt.X = [int]($r.X + $r.Width / 2)
    # e1.18: $altoMax = alto del encabezado: el rectángulo de una categoría puede incluir su lista.
    $alto = $r.Height
    if ($altoMax -gt 0 -and $alto -gt $altoMax) { $alto = $altoMax }
    $pt.Y = [int]($r.Y + $alto / 2)
    [void][EspejoGrader.Recuperar]::ScreenToClient($h, [ref]$pt)
    $lp = [IntPtr](($pt.Y -shl 16) -bor ($pt.X -band 0xFFFF))
    [void][EspejoGrader.Recuperar]::PostMessage($h, 0x0200, [IntPtr]0, $lp)
    Start-Sleep -Milliseconds 120
    [void][EspejoGrader.Recuperar]::PostMessage($h, 0x0201, [IntPtr]1, $lp)
    Start-Sleep -Milliseconds 120
    [void][EspejoGrader.Recuperar]::PostMessage($h, 0x0202, [IntPtr]0, $lp)
    return ''
  } catch { return [string]$_.Exception.Message }
}
# Una muesca de rueda sobre el área de la lista: WM_MOUSEWHEEL lleva el delta en la palabra alta de wParam y la
# posición en PANTALLA en lParam. Sin cursor.
function Recup-Rueda($area, [int]$delta) {
  if (-not $area -or -not (Prepara-Nativos)) { return 'sin-area' }
  try {
    $r = $area.Current.BoundingRectangle
    if ($r.IsEmpty -or $r.Width -lt 4 -or $r.Height -lt 4) { return 'sin-posicion' }
    $h = Recup-Hwnd $area
    if ($h -eq [IntPtr]::Zero) { return 'sin-ventana' }
    $x = [int]($r.X + $r.Width / 2)
    $y = [int]($r.Y + $r.Height / 2)
    $lp = [IntPtr](($y -shl 16) -bor ($x -band 0xFFFF))
    $wp = [IntPtr](($delta -band 0xFFFF) -shl 16)
    [void][EspejoGrader.Recuperar]::PostMessage($h, 0x020A, $wp, $lp)
    return ''
  } catch { return [string]$_.Exception.Message }
}

# Elige «Últimas 24 horas» por UIA (SelectionItemPattern.Select, sin desplegar ni teclear) una vez por pedido. Hermana de
# Paso-Periodo, que no se toca: esta no usa el archivo PERIODO ni periodo-hecho.txt. Devuelve el estado de e1.9:
# elegida | elegida-rueda | ya-en | rueda-<motivo> | sin-combo | varios | sin-opciones | sin-coincidencia. Deja la clave
# «periodo» al día. e1.13: si Select no la toma, prueba la rueda (Periodo-Rueda).
function Elige-Periodo-Forzado($el, [string]$pedida) {
  $obs = Combo-Periodo (Ventana-Raiz $el)
  $vNorm = Normaliza-Texto $obs.valor
  $script:periodoRelativo = ((-not $obs.error) -and $vNorm -and ($vNorm -notmatch $PERIODO_MANUAL))
  $resultado = ''
  $opcion = ''
  if ($obs.error) { $resultado = [string]$obs.error }
  elseif ($obs.nombres.Count -eq 0) { $resultado = 'sin-opciones' }
  else {
    $i = Elige-Periodo $obs.nombres $pedida
    if ($i -lt 0) { $resultado = 'sin-coincidencia' }
    else {
      $opcion = [string]$obs.nombres[$i]
      if ($vNorm -eq (Normaliza-Texto $opcion)) { $resultado = 'ya-en' }
      else {
        try {
          $obs.items[$i].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
          Espera 2
          $ahora = Valor-De $obs.el
          if ((Normaliza-Texto $ahora) -eq (Normaliza-Texto $opcion)) { $resultado = 'elegida'; $obs.valor = $ahora; $script:periodoRelativo = $true }
          else { $resultado = 'no-cambia'; $obs.valor = $ahora }
        } catch {
          if ([string]$_.Exception.Message -eq 'DETENER') { throw }
          $resultado = 'error'
          Log ('periodo (forzado): error al elegir «' + $opcion + '»: ' + $_.Exception.Message)
        }
        # e1.13: Select no la tomó (lo esperable con Qt): la rueda por mensaje.
        if ($resultado -eq 'no-cambia' -or $resultado -eq 'error') {
          $rr = Periodo-Rueda $el $obs $i
          $resultado = [string]$rr.resultado
          $obs.valor = [string]$rr.valor
          $vr = Normaliza-Texto $obs.valor
          $script:periodoRelativo = ([bool]$vr -and ($vr -notmatch $PERIODO_MANUAL))
        }
      }
    }
  }
  $script:periodoTexto = Texto-Periodo $resultado $opcion $obs.valor $obs.nombres
  Log ('periodo (forzado): ' + $script:periodoTexto)
  return $resultado
}

# ---- e1.12: recuperar Matrix a distancia (la escalera) ----
# Escribe la clave «matrix» y la manda en un latido corto (para que la PWA vea «en curso» mientras dura). Devuelve la
# respuesta del envío; con «fin» (llave revocada) la escalera se detiene.
function Avisa-Recup([int]$paso, [string]$resultado) {
  $ahora = Get-Date
  $script:matrixTexto = Texto-Recup ([string]$script:recupPedido) $paso $resultado $ahora
  $script:recupHasta = $ahora.AddHours(1)
  $e = $script:estCActual
  if (-not $e) { $e = @{ version = $VERSION } }
  $e.matrix = $script:matrixTexto
  $resp = [string](Envia @() $e)
  if ($resp -eq 'fin') { $script:recupFin = $true }
  return $resp
}
function Fin-Recup([int]$paso, [string]$resultado, [bool]$atendido = $true) {
  # e1.16: si en esta recuperación se reinició Matrix, el texto lo dice (el resultado que se devuelve no cambia).
  $t = $resultado
  if ($script:recupReinicio) {
    if ($t -like 'recuperado*') { $t = 'recuperado-reinicio' + $t.Substring(10) }
    elseif ($t -like 'detenido:*') { $t = 'detenido:reinicio-' + $t.Substring(9) }
  }
  [void](Avisa-Recup $paso $t)
  Guarda-TextoRecup (Get-Date)
  Log ('recuperar: ' + $script:matrixTexto)
  return @{ resultado = $resultado; paso = $paso; fin = [bool]$script:recupFin; atendido = $atendido; silencio = $false }
}

# Peldaño 1: abre Matrix si no corre (misma vía y mismo tope de 6/24 h que e1.7, sin esperar los 30 min) y espera su
# ventana principal. '' = listo | resultado que detiene la escalera.
function Recup-Abre-Y-Espera([datetime]$ahora) {
  $yaCorria = (@(Relevantes @(Procesos-Matrix) (Ruta-Guardada)).Count -gt 0)
  if (-not $yaCorria) {
    $t = [string](Abre-Matrix $ahora $true)
    if ($t -notlike 'abierto-por-lector*') {
      if ($t -like 'no-abre tope-diario*') { return 'tope-diario' }
      return ('detenido:' + (($t -replace '\\s+', '-')))
    }
  }
  $seg = 0
  $colgado = $false
  while ($seg -lt $RECUP_VENTANA_SEG) {
    # Con Matrix colgado no se llama a UI Automation: recién abierto se le da tiempo; si ya corría, lo juzga el peldaño 2.
    $colgado = $false
    foreach ($p in @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))) { if (-not $p.Responde) { $colgado = $true } }
    if ($colgado -and $yaCorria) { return '' }
    if (-not $colgado) {
      $f = Foto
      if ($f.licencia -or $f.error -eq 'licencia-en-pantalla') { return 'licencia' }
      if ($f.error -ne 'sin-matrix' -and (Recup-Ventana)) { return '' }
    }
    Espera 3
    $seg += 3
  }
  if ($colgado) { return '' }
  return 'detenido:sin-ventana'
}

# Peldaño 2: ¿responde? Process.Responding en TODOS los procesos de Matrix y, solo entonces, que el escaneo UIA conteste.
function Matrix-Responde {
  $v = @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))
  if ($v.Count -eq 0) { return $false }
  foreach ($p in $v) { if (-not $p.Responde) { return $false } }
  try { $f = Foto; return ($f.error -ne 'sin-matrix') } catch { return $false }
}

# e1.12.1: índices (en orden de pantalla) de los ítems HABILITADOS de «Informes». Un ítem deshabilitado nunca se pulsa.
function Indices-Habilitados($items) {
  $l = @($items)
  $r = New-Object System.Collections.Generic.List[int]
  for ($i = 0; $i -lt $l.Count; $i++) { if ((Info-Item $l[$i]).habilitado) { $r.Add($i) } }
  return $r.ToArray()
}
# e1.14.1: nombre visible de un ítem de «Informes». Si el MenuItem de Qt no trae Name, el de su primer hijo con nombre.
function Nombre-Item($el) {
  $n = ''
  try { $n = ([string]$el.Current.Name).Trim() } catch { }
  if ($n) { return $n }
  try {
    foreach ($h in @($el.FindAll([System.Windows.Automation.TreeScope]::Children, [System.Windows.Automation.Condition]::TrueCondition))) {
      $t = ''
      try { $t = ([string]$h.Current.Name).Trim() } catch { }
      if ($t) { return $t }
    }
  } catch { }
  return ''
}
# Texto sin tildes, minúsculas y SOLO letras y dígitos: «Puerta 0 + Pieza pieza grader + extras» = puerta0piezapiezagraderextras.
function Compacta-Nombre([string]$s) { return ((Normaliza-Texto $s) -replace '[^a-z0-9]', '') }
# ¿Es el informe fusionado? El nombre exacto (normalizado) o uno que traiga «puerta 0», «pieza» y «extra» a la vez. Nunca
# «Pieza pieza Grader» ni «Puerta 0» solos.
function Es-Nombre-Fusion([string]$s) {
  $c = Compacta-Nombre $s
  if (-not $c) { return $false }
  if ($c -eq (Compacta-Nombre $RECUP_NOMBRE_FUSION)) { return $true }
  return ($c.Contains('puerta0') -and $c.Contains('pieza') -and $c.Contains('extra'))
}
# El clásico «Pieza pieza Grader»: la recuperación por posición no lo pulsa (no es lo que se busca).
function Es-Nombre-Clasico([string]$s) { return ((Compacta-Nombre $s) -eq 'piezapiezagrader') }
# Nombres de todos los ítems, en orden de pantalla ('' si no trae).
function Nombres-Lista($items) {
  $r = New-Object System.Collections.Generic.List[string]
  foreach ($it in @($items)) { $r.Add([string](Nombre-Item $it)) }
  return $r.ToArray()
}
# Índice del fusionado entre los habilitados ($hab, índices en orden de pantalla); -1 si ninguno calza.
function Indice-Fusion($nombres, $hab) {
  $n = @($nombres)
  foreach ($i in @($hab)) { if ([int]$i -lt $n.Count -and (Es-Nombre-Fusion ([string]$n[[int]$i]))) { return [int]$i } }
  return -1
}
# Índices a pulsar: hallado por nombre, SOLO ese. Si no, respaldo por posición: del último habilitado hacia arriba, sin
# el clásico, como mucho $RECUP_ITEMS_MAX.
function Candidatos-Recup($nombres, $hab, [int]$idxNom) {
  if ($idxNom -ge 0) { return @($idxNom) }
  $n = @($nombres)
  $h = @($hab)
  $r = New-Object System.Collections.Generic.List[int]
  for ($c = $h.Count - 1; $c -ge 0 -and $r.Count -lt $RECUP_ITEMS_MAX; $c--) {
    $i = [int]$h[$c]
    if ($i -lt $n.Count -and (Es-Nombre-Clasico ([string]$n[$i]))) { continue }
    $r.Add($i)
  }
  return $r.ToArray()
}
# Nombres de los ítems con + (habilitado) o - (deshabilitado), para lector.log.
function Nombres-Items($items) {
  $r = @()
  foreach ($it in @($items)) {
    $n = [string](Nombre-Item $it)
    $h = $(if ((Info-Item $it).habilitado) { '+' } else { '-' })
    $r += ($h + $n)
  }
  return ($r -join ' | ')
}
# e1.14.1: diagnóstico de nombres para la clave «matrix», de $max caracteres como mucho (puede quedar ''):
# «,nom=<ítem hallado (1..n) o 0>/<ítems con nombre>,fg=<0|1>,vis=<n1>~<n2>~…~+<resto>». Cada nombre: sin tildes,
# minúsculas, «_» por los espacios, solo [a-z0-9_+] y 14 caracteres. Orden: los pulsados, los que traen
# puerta/pieza/extra y luego desde el último hacia arriba; '?' = ítem sin nombre.
function Diag-Nombres($nombres, [int]$idxNom, $pulsados, [bool]$fg, [int]$max) {
  $n = @($nombres)
  $conNombre = @($n | Where-Object { $_ }).Count
  $t = ',nom=' + ($idxNom + 1) + '/' + $conNombre + ',fg=' + [int]$fg
  if ($t.Length -gt $max) { return '' }
  $orden = New-Object System.Collections.Generic.List[int]
  foreach ($i in @($pulsados)) { if ([int]$i -ge 0 -and [int]$i -lt $n.Count -and -not $orden.Contains([int]$i)) { $orden.Add([int]$i) } }
  for ($i = $n.Count - 1; $i -ge 0; $i--) {
    if (-not $orden.Contains($i) -and ((Compacta-Nombre ([string]$n[$i])) -match 'puerta|pieza|extra')) { $orden.Add($i) }
  }
  for ($i = $n.Count - 1; $i -ge 0; $i--) { if (-not $orden.Contains($i)) { $orden.Add($i) } }
  $vis = ''
  $k = 0
  foreach ($i in $orden) {
    $s = ((Normaliza-Texto ([string]$n[$i])) -replace '\\s+', '_') -replace '[^a-z0-9_+]', ''
    if ($s.Length -gt 14) { $s = $s.Substring(0, 14) }
    if (-not $s) { $s = '?' }
    $s = ($i + 1).ToString() + ':' + $s
    $sep = $(if ($k -eq 0) { ',vis=' } else { '~' })
    $resto = '~+' + ($orden.Count - $k - 1)
    $cabe = $max - $t.Length - $vis.Length - $sep.Length - $s.Length
    if ($k -lt $orden.Count - 1) { $cabe -= $resto.Length }
    if ($cabe -lt 0) { break }
    $vis += $sep + $s
    $k++
  }
  if ($k -gt 0 -and $k -lt $orden.Count) { $vis += '~+' + ($orden.Count - $k) }
  return ($t + $vis)
}
# e1.14.1: espera hasta $maxSeg s a que la tabla tenga columnas (Qt pinta al activar). Devuelve la última Foto.
function Espera-Columnas([int]$maxSeg) {
  $seg = 0
  $ff = Foto
  while ((-not $ff -or [int]$ff.ncol -le 0) -and $seg -lt $maxSeg) {
    Espera 2
    $seg += 2
    $ff = Foto
  }
  return $ff
}
# Pulsa «Actualizar» con InvokePattern (como Ciclo). $true = pulsado.
function Invoca-Boton($boton) {
  try { $boton.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); return $true }
  catch { Log ('recuperar: «Actualizar» no se pudo pulsar: ' + $_.Exception.Message); return $false }
}
# Espera el fusionado hasta $maxSeg s y que persista $RECUP_PERSISTE_SEG s. Devuelve la última Foto (o $null).
function Espera-Fusion-Recup([int]$maxSeg) {
  $seg = 0
  $ff = $null
  while ($seg -lt $maxSeg) {
    Espera 2
    $seg += 2
    $ff = Foto
    if ($ff.fusion) {
      Espera $RECUP_PERSISTE_SEG
      $seg += $RECUP_PERSISTE_SEG
      $ff = Foto
      if ($ff.fusion) { return $ff }
    }
  }
  return $ff
}
# Diagnóstico corto (≤110) para la clave «matrix»: ítem pulsado/total, ítems probados, habilitados, ventana minimizada,
# «Actualizar» pulsado y los 3 primeros encabezados de la tabla (+ cuántas columnas más hay). Sin espacios.
function Diag-Paso4([int]$it, [int]$n, [int]$probados, [int]$hab, [bool]$min, [bool]$act, $foto) {
  $nom = New-Object System.Collections.Generic.List[string]
  $nc = 0
  if ($foto) {
    try { $nc = [int]$foto.ncol } catch { }
    foreach ($e in @($foto.enc | Select-Object -First 3)) {
      $s = ([string]$e) -replace '[\\s|,]+', '_'
      if ($s.Length -gt 12) { $s = $s.Substring(0, 12) }
      $nom.Add($s)
    }
  }
  $resto = [math]::Max(0, $nc - $nom.Count)
  $t = 'it=' + $it + '/' + $n + ',pr=' + $probados + ',hab=' + $hab + ',min=' + [int]$min + ',act=' + [int]$act + ',enc=' + ($nom -join '|') + '+' + $resto
  # e1.14: filas, columnas y grillas que ve el lector, «Limitar», inicio del rango (ddHHmm) y ventanas de Matrix (2 o más
  # puede ser un cuadro de diálogo encima).
  if ($foto -and $null -ne $foto.dfilas) {
    $ini = ''
    if (@($foto.rango).Count -gt 0 -and [string]$foto.rango[0] -match '^\\d{4}-\\d{2}-(\\d{2}) (\\d{2}):(\\d{2})') { $ini = $Matches[1] + $Matches[2] + $Matches[3] }
    $t += ',f=' + $foto.dfilas + ',c=' + $foto.dcols + ',g=' + $foto.dgrillas + ',l=' + [int][bool]$foto.limite + ',r=' + $ini + ',v=' + [int](Recup-Cuenta-Ventanas)
  }
  if ($t.Length -gt 110) { $t = $t.Substring(0, 110) }
  return $t
}
# e1.14: ventanas de nivel superior de los procesos de Matrix; sus títulos van a lector.log.
function Recup-Cuenta-Ventanas {
  $noms = @()
  foreach ($p in @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))) {
    try {
      $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, [int]$p.Id)
      foreach ($w in @($AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond))) { $noms += [string]$w.Current.Name }
    } catch { }
  }
  Log ('recuperar: ventanas de Matrix: ' + $noms.Count + ' [' + ($noms -join ' | ') + ']')
  return $noms.Count
}
# e1.14: valor del combo de periodo de la ventana ('' si no se ve).
function Recup-Valor-Periodo($v) {
  try { return [string](Combo-Periodo $v).valor } catch { return '' }
}
# e1.18: «Informes» no abrió: al log, lo que se ve de él y las ventanas de Matrix (también las que cuelgan de otra: un cuadro
# de diálogo no sale entre las de nivel superior).
function Recup-Log-Informes($v, $inf, [int]$clics) {
  try {
    $pos = 'sin-posicion'
    $rc = $null
    if ($inf.cat) { $rc = (Info-Item $inf.cat).rect }
    if ($rc) { $pos = [string][int]$rc.x + ',' + [int]$rc.y + ' ' + [int]$rc.w + 'x' + [int]$rc.h }
    $dentro = @()
    foreach ($p in @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))) {
      if (-not $p.Responde) { $dentro += 'no-responde'; continue }
      try {
        $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ProcessIdProperty, [int]$p.Id)
        $condV = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::Window)
        foreach ($w in @($AE::RootElement.FindAll([System.Windows.Automation.TreeScope]::Children, $cond))) {
          foreach ($d in @($w.FindAll([System.Windows.Automation.TreeScope]::Children, $condV))) { $dentro += [string]$d.Current.Name }
        }
      } catch { }
    }
    Log ('recuperar: «Informes» no abrió: clics=' + $clics + ', ítems=' + @($inf.items).Count + ', categoría en ' + $pos + ', minimizada=' + [bool](Recup-Minimizada $v) + ', cuadros=[' + ($dentro -join ' | ') + ']')
    [void](Recup-Cuenta-Ventanas)
  } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') { throw }
    Log ('recuperar: «Informes» no abrió; sin detalle: ' + $_.Exception.Message)
  }
}
# e1.20: qué es cada ventana extra de Matrix (las que no son $v) y qué acciones ofrece «Informes», al log. Solo lee.
function Recup-Log-Extras($v, $cat) {
  try {
    $hv = [int64]$v.Current.NativeWindowHandle
    # En dos pasos: @(Lista-Ventanas …) dejaría todas las ventanas en un solo elemento.
    $vent = Lista-Ventanas $v
    foreach ($t in @($vent)) {
      $h = [int64]([string]$t -split ' ')[0]
      if ($h -eq 0 -or $h -eq $hv) { continue }
      try {
        $w = $AE::FromHandle([IntPtr]$h)
        $rw = (Info-Item $w).rect
        $pos = $(if ($rw) { '' + [int]$rw.x + ',' + [int]$rw.y + ' ' + [int]$rw.w + 'x' + [int]$rw.h } else { 'sin-posicion' })
        $modal = '?'
        try { $modal = [string]$w.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern).Current.IsModal } catch { }
        $dentro = @()
        foreach ($d in @($w.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition) | Select-Object -First 40)) {
          $dentro += (([string]$d.Current.ControlType.ProgrammaticName -replace '^ControlType\\.', '') + '/' + [string]$d.Current.ClassName + ' «' + [string]$d.Current.Name + '»')
        }
        $l = 'recuperar: ventana extra ' + $t + ' «' + [string]$w.Current.Name + '» ' + [string]$w.Current.ClassName + ' ' + $pos + ' modal=' + $modal + ' habilitada=' + [string]$w.Current.IsEnabled + ': ' + ($dentro -join '; ')
        Log $l.Substring(0, [math]::Min(1400, $l.Length))
      } catch { Log ('recuperar: ventana extra ' + $t + ' sin leer: ' + $_.Exception.Message) }
    }
    Log ('recuperar: principal habilitada=' + [string]$v.Current.IsEnabled + '; acciones de «Informes»: ' + (@($cat.GetSupportedPatterns() | ForEach-Object { [string]$_.ProgrammaticName }) -join ', '))
  } catch { Log ('recuperar: extras sin leer: ' + $_.Exception.Message) }
}
# «Informes» a la vista. Si está plegado, clic a la categoría y hasta 5 s de espera; e1.18: si no abre, un segundo clic, pero
# solo tras otra pausa, con Matrix respondiendo y comprobando que sigue plegado (el clic alterna: de más, lo cerraría).
# '' = listo | detenido:<motivo>.
function Recup-Asegura-Informes($v) {
  $inf = Recup-Informes $v
  if (-not $inf.cat) { return 'detenido:sin-categoria-informes' }
  if (Recup-Desplegado $inf) { return '' }
  $clics = 0
  for ($n = 1; $n -le $RECUP_CLICS_INFORMES; $n++) {
    if ($n -gt 1) {
      Espera $RECUP_CLIC_PAUSA_SEG
      $colgado = $false
      foreach ($p in @(Relevantes @(Procesos-Matrix) (Ruta-Guardada))) { if (-not $p.Responde) { $colgado = $true } }
      if ($colgado) { Log 'recuperar: Matrix no responde: no se repite el clic en «Informes».'; break }
      $inf = Recup-Informes $v
      if (Recup-Desplegado $inf) { return '' }
      if (-not $inf.cat) { break }
      Log 'recuperar: «Informes» sigue plegado: segundo clic.'
    }
    $e = [string](Recup-Clic $inf.cat $RECUP_ENCABEZADO_PX)
    if ($e) { Log ('recuperar: clic en «Informes» no enviado: ' + $e); continue }
    $clics++
    for ($k = 0; $k -lt 5; $k++) { Espera 1; $inf = Recup-Informes $v; if (Recup-Desplegado $inf) { return '' } }
  }
  Recup-Log-Informes $v $inf $clics
  Recup-Log-Extras $v $inf.cat
  return 'detenido:informes-no-despliega'
}

# e1.18: la lista buena de «Informes»: cuántos ítems tiene. lista-informes.txt = «23», o «23 ?» si después se vio otra. Sin
# archivo, la de planta y en duda. Solo la cantidad: los nombres llegan vacíos y los habilitados pueden variar.
function Lee-Lista {
  try {
    if (Test-Path -LiteralPath $archivoLista) {
      $m = [regex]::Match(([IO.File]::ReadAllText($archivoLista)).Trim(), '^(\\d{1,3})( \\?)?$')
      if ($m.Success -and [int]$m.Groups[1].Value -gt 0) { return @{ n = [int]$m.Groups[1].Value; duda = [bool]$m.Groups[2].Success } }
    }
  } catch { }
  return @{ n = [int]$RECUP_LISTA_PLANTA; duda = $true }
}
function Guarda-Lista([int]$n, [bool]$duda) {
  if ($n -le 0) { return }
  $txt = [string]$n + $(if ($duda) { ' ?' } else { '' })
  try { [IO.File]::WriteAllText($archivoLista, $txt, $UTF8) } catch { Log ('recuperar: lista de informes no guardada: ' + $_.Exception.Message) }
}
# Con el fusionado leído bien y la lista sin guardar o en duda, la aprende de lo que se ve, sin clics (cada 30 min como mucho).
# Con «Informes» plegado no aprende: puede que no estén todos los ítems.
function Aprende-Lista([datetime]$ahora) {
  if ($script:bloqueada -or -not (Lee-Lista).duda) { return }
  if ($script:listaMirada -and ($ahora - $script:listaMirada).TotalMinutes -lt $RECUP_LISTA_CADA_MIN) { return }
  $script:listaMirada = $ahora
  try {
    if (-not (Foto).fusion) { return }
    $inf = Recup-Informes (Recup-Ventana)
    if (-not (Recup-Desplegado $inf)) { return }
    $n = @($inf.items).Count
    Guarda-Lista $n $false
    Log ('recuperar: lista de informes buena: ' + $n + ' (fusionado a la vista).')
  } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') { throw }
    Log ('recuperar: lista de informes no leída: ' + $_.Exception.Message)
  }
}
# e1.18: ¿el selector de equipo sigue en el grader? Sin selector a la vista no se sabe ($true: queda la lista como resguardo).
function Equipo-Ok {
  if (-not $script:equipoEl) { return $true }
  return [bool]([string](Valor-De $script:equipoEl) -match $EQUIPO_GRADER)
}
function Corto-Equipo([string]$s) {
  $t = ($s -replace '[\\s|,]+', '_')
  if ($t.Length -gt 30) { $t = $t.Substring(0, 30) }
  return $t
}
# e1.18: los combos de la ventana al log (solo lectura).
function Recup-Log-Combos($v) {
  try {
    $cond = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ComboBox)
    $condItem = New-Object System.Windows.Automation.PropertyCondition($AE::ControlTypeProperty, [System.Windows.Automation.ControlType]::ListItem)
    $l = @()
    foreach ($cb in @($v.FindAll([System.Windows.Automation.TreeScope]::Descendants, $cond))) {
      $ops = @(@($cb.FindAll([System.Windows.Automation.TreeScope]::Descendants, $condItem)) | Select-Object -First 5 | ForEach-Object { [string]$_.Current.Name })
      $b = (Info-Item $cb).rect
      $pos = $(if ($b) { '' + [int]$b.x + ',' + [int]$b.y + ' ' + [int]$b.w + 'x' + [int]$b.h } else { 'sin-posicion' })
      $l += ([string]$cb.Current.ClassName + ' «' + [string](Valor-De $cb) + '» [' + ($ops -join ';') + '] ' + $pos)
    }
    Log ('recuperar: combos: ' + $l.Count + ' · ' + ($l -join ' · '))
  } catch { Log ('recuperar: combos no leídos: ' + $_.Exception.Message) }
}
# ---- e1.19: el desplegable del selector de equipo (Windows) ----
# En Qt la lista desplegada es OTRA ventana de nivel superior, de clase «…QWindowPopup…». Aquí se mira si Matrix tiene una a
# la vista y se le mandan mensajes SOLO a ella. Cada efecto real va detrás de una función fina (las pruebas la redefinen).
function Prepara-Lista {
  if ('EspejoGrader.Lista' -as [type]) { return $true }
  try {
    $def = '[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t); ' +
      '[DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, System.Text.StringBuilder s, int n); ' +
      '[DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h); ' +
      '[DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p); ' +
      'public static string[] Ventanas(int pid) { var l = new System.Collections.Generic.List<string>(); IntPtr h = IntPtr.Zero; ' +
      'for (int i = 0; i < 5000; i++) { h = FindWindowEx(IntPtr.Zero, h, null, null); if (h == IntPtr.Zero) break; uint p; GetWindowThreadProcessId(h, out p); ' +
      'if (p != (uint)pid || !IsWindowVisible(h)) continue; var s = new System.Text.StringBuilder(256); GetClassName(h, s, 256); l.Add(h.ToInt64() + " " + s); } return l.ToArray(); }'
    Add-Type -Namespace EspejoGrader -Name Lista -MemberDefinition $def -ErrorAction Stop
    return $true
  } catch { Log ('recuperar: no se pudo preparar la lista: ' + $_.Exception.Message); return $false }
}
# «hwnd clase» de cada ventana de nivel superior a la vista del proceso de Matrix. $null = no se pudo saber.
function Lista-Ventanas($v) {
  if (-not (Prepara-Lista)) { return $null }
  try { return , ([string[]][EspejoGrader.Lista]::Ventanas([int]$v.Current.ProcessId)) } catch { return $null }
}
# HWND de la lista desplegada de Matrix; 0 = no hay; -1 = no se pudo saber.
function Lista-Popup($v) {
  $l = Lista-Ventanas $v
  if ($null -eq $l -or @($l).Count -eq 0) { return [int64](-1) }
  foreach ($t in @($l)) { if ($t -match '^(\\d+) Qt\\w*QWindowPopup') { return [int64]$Matches[1] } }
  return [int64]0
}
# Centro de la opción de la Grader, en pantalla, solo si su rectángulo está a la vista DENTRO de la ventana $hp (con el
# combo cerrado las opciones también salen por UI Automation, con rectángulos que no sirven). $null = no se ve.
function Lista-Punto($combo, [int64]$hp) {
  $vistos = @()
  try {
    $pop = $AE::FromHandle([IntPtr]$hp)
    $rp = (Info-Item $pop).rect
    if (-not $rp) { Log 'recuperar: la lista no tiene posición.'; return $null }
    foreach ($raiz in @($pop, $combo)) {
      foreach ($o in @($raiz.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition))) {
        $nom = [string]$o.Current.Name
        if (-not $nom) { continue }
        $ro = (Info-Item $o).rect
        $vistos += ($nom + ' ' + $(if ($ro) { '' + [int]$ro.x + ',' + [int]$ro.y + ' ' + [int]$ro.w + 'x' + [int]$ro.h } else { 'sin-posicion' }))
        if ($nom -notmatch $EQUIPO_GRADER -or -not $ro -or $ro.w -lt 4 -or $ro.h -lt 4) { continue }
        $x = $ro.x + $ro.w / 2
        $y = $ro.y + $ro.h / 2
        if ($x -le $rp.x -or $x -ge ($rp.x + $rp.w) -or $y -le $rp.y -or $y -ge ($rp.y + $rp.h)) { continue }
        Log ('recuperar: opción «' + $nom + '» a la vista en ' + [int]$x + ',' + [int]$y)
        return @{ x = [int]$x; y = [int]$y }
      }
    }
    Log ('recuperar: la opción de la Grader no se ve en la lista ' + [int]$rp.x + ',' + [int]$rp.y + ' ' + [int]$rp.w + 'x' + [int]$rp.h + ': ' + (@($vistos | Select-Object -First 12) -join ' · '))
  } catch { Log ('recuperar: leer la lista: ' + $_.Exception.Message) }
  return $null
}
# Clic por mensaje a la ventana $hp en un punto de la pantalla (sin cursor). $false = Windows no lo aceptó.
function Lista-Clic([int64]$hp, [int]$x, [int]$y) {
  if (-not (Prepara-Nativos)) { return $false }
  $h = [IntPtr]$hp
  $pt = New-Object 'EspejoGrader.Recuperar+POINT'
  $pt.X = $x
  $pt.Y = $y
  if (-not [EspejoGrader.Recuperar]::ScreenToClient($h, [ref]$pt)) { return $false }
  $lp = [IntPtr](($pt.Y -shl 16) -bor ($pt.X -band 0xFFFF))
  [void][EspejoGrader.Recuperar]::PostMessage($h, 0x0200, [IntPtr]0, $lp)
  Start-Sleep -Milliseconds 120
  $ok = [bool][EspejoGrader.Recuperar]::PostMessage($h, 0x0201, [IntPtr]1, $lp)
  Start-Sleep -Milliseconds 120
  [void][EspejoGrader.Recuperar]::PostMessage($h, 0x0202, [IntPtr]0, $lp)
  return $ok
}
# Pide cerrar la ventana $hp, que Lista-Popup acaba de ver como lista desplegada (WM_CLOSE: en Qt solo la esconde).
function Lista-Cerrar-Msg([int64]$hp) {
  if (Prepara-Nativos) { [void][EspejoGrader.Recuperar]::PostMessage([IntPtr]$hp, 0x0010, [IntPtr]0, [IntPtr]0) }
}
# Deja a Matrix sin listas desplegadas y lo comprueba dos veces seguidas (una puede abrirse tarde). $true = ninguna.
# Con Start-Sleep y no Espera: corre en un finally y tiene que terminar aunque se pida detener el lector.
function Lista-Cierra($v) {
  $sin = 0
  $pedidos = 0
  for ($k = 0; $k -lt 8; $k++) {
    $hp = [int64](Lista-Popup $v)
    if ($hp -eq 0) { $sin++; if ($sin -ge 2) { if ($pedidos) { Log ('recuperar: lista cerrada (' + $pedidos + ' pedidos).') }; return $true } }
    else { $sin = 0; if ($hp -gt 0) { Lista-Cerrar-Msg $hp; $pedidos++ } }
    Start-Sleep -Milliseconds 400
  }
  Log ('recuperar: la lista NO se pudo cerrar (' + $pedidos + ' pedidos): ' + (@(Lista-Ventanas $v) -join ' · '))
  return $false
}
# Hasta 4 s a que aparezca la lista. HWND | 0.
function Lista-Espera($v) {
  for ($k = 0; $k -lt 8; $k++) {
    Espera 0.5
    $hp = [int64](Lista-Popup $v)
    if ($hp -gt 0) { return $hp }
  }
  return [int64]0
}
# Segunda forma de abrir la lista: la acción «Invoke» de UI Automation. '' = pedida | motivo.
function Invoca-Combo($el) {
  try { $el.GetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern).Invoke(); return '' } catch { return [string]$_.Exception.Message }
}
# ¿El equipo quedó en la Grader? Al cambiarlo Matrix puede rehacer el selector: si el de antes no se lee, se busca de nuevo.
function Equipo-Tomo($v) {
  if (-not [string](Valor-De $script:equipoEl)) {
    $c = Combo-Equipo $v
    if (-not $c.error) { $script:equipoEl = $c.el }
  }
  return [bool](Equipo-Ok)
}
# e1.19: con la rueda no se pudo: despliega el selector de EQUIPO (el de periodo nunca), hace clic en la opción de la Grader,
# comprueba el valor y que la lista quede cerrada. '' = en la Grader | no-abrio | opcion-no-visible | no-tomo-clic |
# no-persiste | lista-abierta | sin-windows | clic-no-enviado.
function Recup-Equipo-Lista($v) {
  $r = 'no-abrio'
  $vent = Lista-Ventanas $v
  Log ('recuperar: equipo por la lista: ventanas de Matrix: ' + (@($vent) -join ' · '))
  if ([int64](Lista-Popup $v) -lt 0) { return 'sin-windows' }
  if (-not (Lista-Cierra $v)) { return 'lista-abierta' }
  $cerrada = $false
  try {
    $hp = [int64]0
    $e = [string](Recup-Clic $script:equipoEl)
    if ($e) { Log ('recuperar: clic al selector no enviado: ' + $e) }
    else {
      $hp = [int64](Lista-Espera $v)
      Log ('recuperar: clic al selector: ' + $(if ($hp) { 'la lista abrió (' + $hp + ')' } else { 'la lista no abrió' }))
    }
    if (-not $hp) {
      $e = [string](Invoca-Combo $script:equipoEl)
      $hp = [int64](Lista-Espera $v)
      Log ('recuperar: Invoke al selector' + $(if ($e) { ' (' + $e + ')' }) + ': ' + $(if ($hp) { 'la lista abrió (' + $hp + ')' } else { 'la lista no abrió' }))
    }
    if ($hp) {
      # Qt ignora el clic que llega dentro del tiempo de doble clic desde que abrió.
      Espera 1
      $r = 'opcion-no-visible'
      for ($k = 1; $k -le 2; $k++) {
        # La ventana se vuelve a mirar antes de cada clic: pudo cerrarse y Windows puede reusar el número.
        if ([int64](Lista-Popup $v) -ne $hp) { if ($k -eq 1) { $r = 'no-tomo-clic'; Log 'recuperar: la lista se cerró sola antes del clic.' }; break }
        $p = Lista-Punto $script:equipoEl $hp
        if (-not $p) { if ($k -eq 1) { Espera 1; continue }; break }
        $r = 'no-tomo-clic'
        if (-not (Lista-Clic $hp $p.x $p.y)) { $r = 'clic-no-enviado'; break }
        $tomo = $false
        for ($seg = 0; $seg -lt 5 -and -not $tomo; $seg++) { Espera 1; $tomo = [bool](Equipo-Tomo $v) }
        Log ('recuperar: clic ' + $k + ' a la opción: el equipo dice «' + [string](Valor-De $script:equipoEl) + '»')
        if ($tomo) { $r = ''; break }
      }
    }
  } finally { $cerrada = [bool](Lista-Cierra $v) }
  if (-not $cerrada) { return 'lista-abierta' }
  # También si el clic tomó tarde.
  if (-not $r -or (Equipo-Tomo $v)) {
    Espera $RECUP_EQUIPO_SEG
    $r = $(if (Equipo-Tomo $v) { '' } else { 'no-persiste' })
  }
  return $r
}
# e1.18: lleva el selector de equipo al grader con la rueda por mensaje (dos intentos) y comprueba que quede ahí.
# @{ error = '' | detenido:otro-equipo…; cambio = si lo movió }. Sin selector a la vista, sigue: no se puede saber.
function Recup-Asegura-Equipo($v) {
  $out = @{ error = ''; cambio = $false }
  $script:equipoEl = $null
  Recup-Log-Combos $v
  $res = ''
  for ($n = 1; $n -le 2; $n++) {
    if ($n -gt 1) { Espera $RECUP_EQUIPO_SEG }
    $c = Combo-Equipo $v
    if ($c.error) {
      Log ('recuperar: selector de equipo: ' + $c.error)
      # Lo movió y dejó de verse: no se sabe dónde quedó.
      if ($n -gt 1) { $out.error = 'detenido:otro-equipo|eq=,r=' + $c.error }
      return $out
    }
    $script:equipoEl = $c.el
    if ([string]$c.valor -match $EQUIPO_GRADER) { $out.cambio = ($n -gt 1); return $out }
    $dest = -1
    for ($i = 0; $i -lt $c.nombres.Count; $i++) { if ($c.nombres[$i] -match $EQUIPO_GRADER) { $dest = $i; break } }
    $m = Mueve-Rueda $c.el $c.nombres $dest
    $res = [string]$m.resultado
    Log ('recuperar: equipo de Matrix «' + $c.valor + '» → «' + $m.valor + '»: ' + $res + ' (' + $m.muescas + ' muescas)')
    if ($res -eq 'llego') {
      Espera $RECUP_EQUIPO_SEG
      if (Equipo-Ok) { $out.cambio = $true; return $out }
      $res = 'no-persiste'
    }
  }
  # El segundo intento pudo llegar tarde.
  if (Equipo-Ok) { $out.cambio = $true; return $out }
  # e1.19: segundo camino (con el botón y con «Recuperar solo»): desplegar el selector y hacer clic en la Grader.
  $porLista = [string](Recup-Equipo-Lista $v)
  Log ('recuperar: equipo por la lista: ' + $(if ($porLista) { $porLista } else { 'quedó en la Grader' }))
  if (-not $porLista) { $out.cambio = $true; return $out }
  $res = $res + '+' + $porLista
  $out.error = 'detenido:otro-equipo|eq=' + (Corto-Equipo (Valor-De $script:equipoEl)) + ',r=' + $res
  return $out
}
# Clic por mensaje al ítem de «Informes» de índice $idx (con la rueda si queda fuera de la vista). '' = pulsado | detenido:<motivo>.
function Recup-Pulsa-Item($v, [int]$idx) {
  for ($k = 0; $k -le $RECUP_RUEDA_MAX; $k++) {
    # e1.18: antes del clic y tras cada rueda: nunca un informe con otro equipo elegido.
    if (-not (Equipo-Ok)) { return ('detenido:otro-equipo|eq=' + (Corto-Equipo (Valor-De $script:equipoEl))) }
    $inf = Recup-Informes $v
    $l = @($inf.items)
    if ($idx -ge $l.Count) { return 'detenido:sin-item-habilitado' }
    $it = $l[$idx]
    $ii = Info-Item $it
    if (-not $ii.habilitado) { return 'detenido:sin-item-habilitado' }
    $rAreaIt = $null
    if ($inf.area) { $rAreaIt = (Info-Item $inf.area).rect }
    if (Esta-Visible $ii.rect $rAreaIt) {
      $e = [string](Recup-Clic $it)
      if ($e) { Log ('recuperar: clic al informe no enviado: ' + $e); return 'detenido:clic-no-enviado' }
      return ''
    }
    [void](Recup-Rueda $inf.area (-120))
    Espera 1
  }
  return 'detenido:informe-fuera-de-vista'
}

# Cierra los procesos de Matrix de la ruta guardada, con el tope de 3 en 24 h. '' = cerrado | resultado que detiene.
function Cierra-Matrix([string]$porque) {
  $cierres = Lee-VecesDe $archivoCierres (Get-Date)
  if ($cierres.Count -ge $RECUP_TOPE_CIERRES) { return 'tope-cierres' }
  $pids = @(Pids-Matrix @(Procesos-Matrix) (Ruta-Guardada))
  if ($pids.Count -eq 0) { return 'detenido:sin-pid' }
  Anota-VecesDe $archivoCierres $cierres (Get-Date)
  # e1.16: si el cierre no quedó anotado no hay tope que valga: no se cierra.
  if ((Lee-VecesDe $archivoCierres (Get-Date)).Count -lt $cierres.Count) { return 'detenido:sin-registro' }
  foreach ($id in $pids) {
    $c = [string](Cierra-Pid ([int]$id) $RECUP_CIERRE_ESPERA_SEG)
    Log ('recuperar: ' + $porque + '; pid ' + $id + ' cerrado (' + $c + ').')
  }
  Espera 3
  return ''
}

# e1.16: «Actualizar» y mirar si el fusionado trae filas.
function Recup-Hay-Filas($v) {
  $b = Boton-Actualizar $v
  if ($b -and (Invoca-Boton $b)) { Espera $RECUP_ACTUALIZA_SEG }
  $f = Foto
  return [bool]($f.fusion -and [int]$f.filas -gt 0)
}
function Existe-Archivo([string]$ruta) { return [bool](Test-Path -LiteralPath $ruta -PathType Leaf) }

# e1.16: '' = se puede reiniciar Matrix ahora | por qué no. Se mira todo justo antes de cerrar: si no se podría reabrir,
# no se cierra.
# e1.20: $manual = pedido con el botón y la casilla: no exige Baader produciendo ni el PC sin uso.
function Motivo-No-Reinicia([datetime]$ahora, [bool]$manual = $false) {
  if (-not $manual -and -not $script:baaderProduce) { return 'baader-sin-producir' }
  $mr = [string](Marca-Recarga)
  if ($script:recarga -or ($mr -and $mr -ne [string]$script:recargaHecha)) { return 'recarga' }
  if ($script:bloqueada -or (Sesion-Bloqueada)) { return 'bloqueada' }
  if (-not $script:abrirMatrix) { return 'no-abre-apagado' }
  if ((Lee-Aperturas $ahora).Count -ge 6) { return 'tope-aperturas' }
  $ruta = Ruta-Guardada
  if (-not $ruta -or -not (Existe-Archivo $ruta)) { return 'sin-ruta' }
  $procs = @(Procesos-Matrix)
  if (@(Pids-Matrix $procs $ruta).Count -eq 0) { return 'sin-pid' }
  if ((Lee-VecesDe $archivoCierres $ahora).Count -ge $RECUP_TOPE_CIERRES) { return 'tope-cierres' }
  $colgado = $false
  foreach ($p in @(Relevantes $procs $ruta)) { if (-not $p.Responde) { $colgado = $true } }
  if (-not $colgado) {
    $f = Foto
    if ($f.licencia -or $f.error -eq 'licencia-en-pantalla') { return 'licencia' }
  }
  if (-not $manual -and [int](Segundos-Sin-Uso) -lt $RECUP_USO_MIN_SEG) { return 'espera-uso' }
  return ''
}

# e1.16: cierra y abre Matrix y completa la recuperación. $null = no correspondía (no se tocó nada).
# e1.20: $pedido = ISO del pedido manual que lo permitió ('' = regla automática).
function Reinicia-Matrix([string]$pedido = '') {
  $m = [string](Motivo-No-Reinicia (Get-Date) ([bool]$pedido))
  if ($m) {
    Log ('recuperar: no reinicia Matrix: ' + $m)
    if ($m -eq 'tope-cierres') { return (Fin-Recup 2 'tope-cierres') }
    return $null
  }
  # A 0 ANTES de cerrar: otro reinicio pide otras dos fallas. Si no se puede guardar, no se cierra.
  if (-not (Guarda-Fallas 0)) { return $null }
  # La escalera ya gastó minutos: el latido local se renueva (con su mismo tipo) para que el vigilante no corte a medias.
  $tipo = 'vivo'
  try { $tipo = @(([IO.File]::ReadAllText($archivoLatido)).Trim().Split(' '))[-1] } catch { }
  Escribe-Latido $tipo
  [void](Avisa-Recup 2 'reiniciando')
  if ($script:recupFin) { return @{ resultado = 'fin'; paso = 2; fin = $true; atendido = $true; silencio = $false } }
  $c = [string](Cierra-Matrix $(if ($pedido) { '«Informes» no abrió' } else { 'la recuperación automática falló' }))
  if ($c) { return (Fin-Recup 2 $c) }
  if (@(Pids-Matrix @(Procesos-Matrix) (Ruta-Guardada)).Count -gt 0) { return (Fin-Recup 2 'detenido:no-cerro') }
  $script:recupReinicio = $true
  # Se reabre siempre, aunque alguien acabe de tocar el PC: las barreras se miran después, antes de los clics.
  $r1 = [string](Recup-Abre-Y-Espera (Get-Date))
  if ($r1) { return (Fin-Recup 1 $r1) }
  return (Recuperar-Matrix $pedido $false $false $true)
}

# La escalera. $pedido = ISO del pedido manual ('' = regla automática). Devuelve @{ resultado; paso; fin; atendido; silencio }.
# e1.16: $inmediato = sin los 30 min de espacio (Matrix recién abierto); $sigue = completa un reinicio (no cuenta otra vez).
function Recuperar-Matrix([string]$pedido, [bool]$cerrar, [bool]$inmediato = $false, [bool]$sigue = $false) {
  $script:recupPedido = $pedido
  if (-not $sigue) { $script:recupReinicio = $false }
  $script:equipoEl = $null
  $script:recupFin = $false
  $ahora = Get-Date
  $auto = (-not $pedido)
  # Regla automática: como mucho 1 cada 30 min y 6 en 24 h (recuperaciones.json). e1.18: con las Baader paradas, 3 aparte.
  $recs = $null
  $paradas = $null
  $parada = -not [bool]$script:baaderProduce
  if ($auto -and -not $sigue) {
    $recs = Lee-VecesDe $archivoRecuperaciones $ahora
    # e1.21: con el tope gastado, 1 cada 3 h y solo si las Baader producen.
    $sobreTope = ($recs.Count -ge $RECUP_TOPE_DIARIO)
    if ($sobreTope) {
      $ultD = Ultima-Vez $recs
      if ($parada -or ($ahora - $ultD).TotalMinutes -lt $RECUP_ESPACIO_TOPE_MIN) { return (Fin-Recup 0 'tope-diario') }
    }
    $paradas = Lee-VecesDe $archivoRecupParadas $ahora
    if ($parada -and $paradas.Count -ge $RECUP_TOPE_PARADAS) { return (Fin-Recup 0 'espera-baader' $false) }
    $ultR = Ultima-Vez (@($recs) + @($paradas))
    if (-not $inmediato -and $ultR -and ($ahora - $ultR).TotalMinutes -lt $RECUP_ESPACIO_AUTO_MIN) {
      Log ('recuperar: auto en espera: la última fue hace ' + [int]($ahora - $ultR).TotalMinutes + ' min (1 cada ' + $RECUP_ESPACIO_AUTO_MIN + ' min).')
      return @{ resultado = ''; paso = 0; fin = $false; atendido = $false; silencio = $true }
    }
  }
  # Peldaño 0: barreras. Nunca se llama a UI Automation con Matrix colgado.
  $ruta = Ruta-Guardada
  $vivos = @(Relevantes @(Procesos-Matrix) $ruta)
  $colgado = $false
  foreach ($p in $vivos) { if (-not $p.Responde) { $colgado = $true } }
  if ($vivos.Count -gt 0 -and -not $colgado) {
    $f0 = Foto
    if ($f0.licencia -or $f0.error -eq 'licencia-en-pantalla') { return (Fin-Recup 0 'licencia') }
  }
  if ($script:bloqueada) { return (Fin-Recup 0 'bloqueada' $false) }
  $sin = [int](Segundos-Sin-Uso)
  # e1.12.2: el pedido manual (botón de la PWA) no espera a que el PC quede libre: en planta GetLastInputInfo marcó «en uso»
  # 20 min seguidos sin nadie en el PC. La espera queda solo para la regla automática.
  if ($auto -and $sin -lt $RECUP_USO_MIN_SEG) { return (Fin-Recup 0 'espera-uso' $false) }
  if (-not $auto -and $sin -lt $RECUP_USO_MIN_SEG) { Log ('recuperar: pedido manual con el PC usado hace ' + $sin + ' s: sigue igual (e1.12.2).') }
  if ($auto -and -not $sigue) {
    if ($parada) {
      Anota-VecesDe $archivoRecupParadas $paradas $ahora
      # Sin anotar no hay tope: no se intenta.
      if ((Lee-VecesDe $archivoRecupParadas $ahora).Count -lt $paradas.Count) { return (Fin-Recup 0 'espera-baader' $false) }
      Log ('recuperar: Baader paradas: intento ' + $paradas.Count + ' de ' + $RECUP_TOPE_PARADAS + ' aparte del tope diario.')
    } else {
      Anota-VecesDe $archivoRecuperaciones $recs $ahora
      # Sin anotar no hay espacio de 3 h: no se intenta.
      if ($sobreTope) {
        if ((Lee-VecesDe $archivoRecuperaciones $ahora).Count -lt $recs.Count) { return (Fin-Recup 0 'tope-diario') }
        Log ('recuperar: tope diario gastado con las Baader produciendo: intento extra (1 cada ' + $RECUP_ESPACIO_TOPE_MIN + ' min).')
      }
    }
  }

  # Peldaños 1 y 2 (con un solo cierre y reapertura si no responde y se permitió cerrar).
  $pasada = 0
  while ($true) {
    [void](Avisa-Recup 1 'en-curso')
    if ($script:recupFin) { return @{ resultado = 'fin'; paso = 1; fin = $true; atendido = $true; silencio = $false } }
    $r1 = Recup-Abre-Y-Espera (Get-Date)
    if ($r1) { return (Fin-Recup 1 $r1) }
    [void](Avisa-Recup 2 'en-curso')
    if ($script:recupFin) { return @{ resultado = 'fin'; paso = 2; fin = $true; atendido = $true; silencio = $false } }
    if (Matrix-Responde) { break }
    if (-not $cerrar -or $pasada -ge 1) { return (Fin-Recup 2 'detenido:no-responde') }
    $c = [string](Cierra-Matrix 'Matrix no respondía')
    if ($c) { return (Fin-Recup 2 $c) }
    $pasada++
  }

  # Peldaños 3 y 4: «Informes» a la vista y clic por mensaje al ítem del fusionado (por nombre; e1.14.1). La ventana se
  # restaura y se ACTIVA (e1.14.1) y, si estaba minimizada, se vuelve a minimizar pase lo que pase.
  $v = Recup-Ventana
  if (-not $v) { return (Fin-Recup 3 'detenido:sin-ventana') }
  $oculta = [bool](Recup-Minimizada $v)
  # e1.12.1: con la ventana recién restaurada se espera 1 s a que Qt reacomode antes de leer rectángulos.
  if ($oculta) { [void](Recup-Muestra $v); Espera $RECUP_REACOMODA_SEG }
  $detenido = ''
  $amplio = $false
  $pasoFalla = 3
  $sinColumnas = $false
  try {
    # e1.14.1: al frente y activa (minimizada o sin activar, Qt no cargó la tabla en planta) y hasta 10 s a que pinte.
    $fgOk = [bool](Recup-Activa $v)
    [void](Espera-Columnas $RECUP_COLUMNAS_SEG)
    $f = Foto
    if (-not $f.fusion) {
      [void](Avisa-Recup 3 'en-curso')
      # e1.18: con otro equipo elegido, la lista de informes es otra.
      $eq = Recup-Asegura-Equipo $v
      $detenido = [string]$eq.error
      if (-not $detenido) { $detenido = [string](Recup-Asegura-Informes $v) }
      if (-not $detenido) {
        $pasoFalla = 4
        [void](Avisa-Recup 4 'en-curso')
        $inf = Recup-Informes $v
        # e1.18: recién cambiado el equipo, la lista puede tardar en cargar.
        if ($eq.cambio) {
          for ($seg = 0; $seg -lt $RECUP_LISTA_SEG -and @($inf.items).Count -ne [int](Lee-Lista).n; $seg += 3) { Espera 3; $inf = Recup-Informes $v }
        }
        $nItems = @($inf.items).Count
        $hab = @(Indices-Habilitados $inf.items)
        $nombres = @(Nombres-Lista $inf.items)
        $idxNom = [int](Indice-Fusion $nombres $hab)
        $cands = @(Candidatos-Recup $nombres $hab $idxNom)
        Log ('recuperar: paso 4: ' + $nItems + ' ítems, ' + $hab.Count + ' habilitados [' + (Nombres-Items $inf.items) + '], ventana minimizada=' + $oculta + ', al frente=' + $fgOk + ', fusionado por nombre=' + $(if ($idxNom -ge 0) { 'ítem ' + ($idxNom + 1) } else { 'no (por posición)' }))
        if ($hab.Count -eq 0 -or $cands.Count -eq 0) { $detenido = 'detenido:sin-item-habilitado' }
        # e1.18: sin nombre, la posición vale solo si la lista es la de siempre; si cambió, se abrirían informes ajenos.
        $buena = Lee-Lista
        if (-not $detenido -and $idxNom -lt 0 -and $nItems -ne [int]$buena.n) {
          $detenido = 'detenido:lista-distinta|hay=' + $nItems + ',hab=' + $hab.Count + ',buena=' + $buena.n
          Guarda-Lista ([int]$buena.n) $true
          $script:listaMirada = $null
        }
        $ok = $false
        $probados = 0
        $ult = $null
        $act = $false
        $idx = -1
        $pulsados = New-Object System.Collections.Generic.List[int]
        # Hallado por nombre: solo ese. Si no, del último habilitado hacia arriba (sin el clásico), como mucho $RECUP_ITEMS_MAX:
        # clic, espera; sin fusionado, «Actualizar» una vez y espera.
        for ($c = 0; $c -lt $cands.Count -and -not $ok -and -not $detenido; $c++) {
          $idx = [int]$cands[$c]
          if ($c -gt 0) {
            $e = [string](Recup-Asegura-Informes $v)
            if ($e) { Log ('recuperar: ítem ' + ($idx + 1) + ': ' + $e); break }
          }
          $e = [string](Recup-Pulsa-Item $v $idx)
          if ($e) {
            Log ('recuperar: ítem ' + ($idx + 1) + ': ' + $e)
            if ($c -eq 0) { $detenido = $e }
            break
          }
          $probados++
          $pulsados.Add($idx)
          $act = $false
          $ult = Espera-Fusion-Recup $RECUP_FUSION_SEG
          if ($ult -and $ult.fusion) { $ok = $true; break }
          # Sin fusionado: puede que el informe recién abierto no cargue hasta «Actualizar».
          $boton = Boton-Actualizar $v
          if ($boton) { $act = [bool](Invoca-Boton $boton) }
          if ($act) {
            Espera $RECUP_ACTUALIZA_SEG
            $ult = Espera-Fusion-Recup 10
            if ($ult -and $ult.fusion) { $ok = $true; break }
          }
          # e1.14: sin filas ni columnas no se sabe si es el fusionado: «Última semana» en este mismo informe y «Actualizar».
          $vacia = [bool]($ult -and $ult.error -eq 'tabla-vacia')
          if ($vacia) {
            $orig = [string](Recup-Valor-Periodo $v)
            $pa = ''
            try { $pa = [string](Elige-Periodo-Forzado $v $PERIODO_AMPLIO) } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; Log ('recuperar: periodo amplio: ' + $_.Exception.Message) }
            Log ('recuperar: tabla sin columnas; periodo «' + $orig + '» a «' + $PERIODO_AMPLIO + '»: ' + $pa)
            if (@('elegida', 'elegida-rueda', 'ya-en') -contains $pa) {
              $boton = Boton-Actualizar $v
              if ($boton) { $act = [bool](Invoca-Boton $boton); if ($act) { Espera $RECUP_ACTUALIZA_SEG } }
              $ult = Espera-Fusion-Recup 10
              if ($ult -and $ult.fusion) { $ok = $true; $amplio = $true; break }
            }
            # No era cosa del periodo: vuelve al de antes.
            if (@('elegida', 'elegida-rueda') -contains $pa -and $orig) { try { [void](Elige-Periodo-Forzado $v $orig) } catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw } } }
            $vacia = [bool]($ult -and $ult.error -eq 'tabla-vacia')
          }
          $enL = ''
          if ($ult) { $enL = (@($ult.enc) -join '|') }
          # Sigue sin columnas: probar otros informes no aclara nada y dejaría Matrix en uno equivocado.
          if ($vacia) { $detenido = 'detenido:tabla-vacia|' + (Diag-Paso4 ($idx + 1) $nItems $probados $hab.Count $oculta $act $ult) }
          Log ('recuperar: ítem ' + ($idx + 1) + '/' + $nItems + ' sin fusionado (actualizar=' + $act + '); columnas=' + $(if ($ult) { $ult.ncol } else { 0 }) + ' [' + $enL + '] error=' + $(if ($ult) { $ult.error } else { '' }))
        }
        if ($ok) { Guarda-Lista $nItems $false }
        if (-not $ok -and -not $detenido) {
          # e1.14.1: pulsado el fusionado por nombre y la tabla sin columnas: con 0 filas Qt 5 no da encabezados (planta sin
          # producción). Matrix ya queda en el fusionado; no se prueban otros informes.
          $motivo = 'no-cargo-fusionado'
          if ($idxNom -ge 0 -and (-not $ult -or [int]$ult.ncol -le 0)) { $motivo = 'fusionado-sin-columnas'; $sinColumnas = $true }
          $detenido = 'detenido:' + $motivo + '|' + (Diag-Paso4 ($idx + 1) $nItems $probados $hab.Count $oculta $act $ult)
        }
        # e1.14.1: los nombres vistos, en lo que quede de los 200 de la clave «matrix».
        if ($detenido -like 'detenido:tabla-vacia|*' -and $idxNom -ge 0) { $sinColumnas = $true }
        if ($detenido -like 'detenido:no-cargo-fusionado|*' -or $detenido -like 'detenido:fusionado-sin-columnas|*' -or $detenido -like 'detenido:tabla-vacia|*') {
          $libre = 200 - (Texto-Recup ([string]$script:recupPedido) 4 $detenido (Get-Date)).Length
          $detenido += [string](Diag-Nombres $nombres $idxNom $pulsados.ToArray() $fgOk $libre)
        }
        # e1.14: si probó más de uno y ninguno era, Matrix no se queda en el equivocado: vuelve al primero probado (e1.14.1:
        # el primer candidato, que nunca es el clásico).
        if (-not $ok -and $probados -gt 1) {
          $e = [string](Recup-Asegura-Informes $v)
          if (-not $e) { $e = [string](Recup-Pulsa-Item $v ([int]$cands[0])) }
          Log ('recuperar: de vuelta al último informe: ' + $(if ($e) { $e } else { 'pulsado' }))
        }
      }
    }
  } finally {
    if ($oculta) { [void](Recup-Oculta $v) }
  }
  if ($sinColumnas) {
    # e1.14.1: el ciclo siguiente pulsa Actualizar y re-ancla por contenido: al volver la producción se lee sin otra escalera.
    $script:reanclar = $true
    $script:refrescarYa = $true
  }
  if ($detenido) { return (Fin-Recup $pasoFalla $detenido) }

  # Peldaño 5: «Últimas 24 horas» (una vez por pedido). Si Matrix no lo toma, sigue y queda «periodo-a-mano».
  [void](Avisa-Recup 5 'en-curso')
  if ($script:recupFin) { return @{ resultado = 'fin'; paso = 5; fin = $true; atendido = $true; silencio = $false } }
  $per = 'sin-grilla'
  for ($k = 0; $k -lt 3; $k++) {
    $fp = Foto
    # e1.14: con «Última semana» puesta para salir de una tabla vacía, volver a 24 h la vaciaría: lo decide Periodo-Auto.
    if ($amplio) { $per = 'ya-en'; break }
    if ($fp.el) {
      try { $per = [string](Elige-Periodo-Forzado $fp.el $RECUP_PERIODO) }
      catch { if ([string]$_.Exception.Message -eq 'DETENER') { throw }; $per = 'error'; Log ('recuperar: periodo: ' + $_.Exception.Message) }
      break
    }
    Espera 2
  }
  $aMano = (@('elegida', 'elegida-rueda', 'ya-en') -notcontains $per)

  # Peldaño 6: el ciclo siguiente pulsa Actualizar, re-ancla por contenido y lee.
  $script:reanclar = $true
  $script:refrescarYa = $true
  # e1.16: si lo que fallaba era el fusionado sin filas, tenerlo a la vista no basta.
  if ($script:recupExigeFilas -and -not (Recup-Hay-Filas $v)) { return (Fin-Recup 6 'detenido:sin-filas') }
  $script:errDesde = $null
  return (Fin-Recup 6 $(if ($aMano) { 'recuperado-periodo-a-mano' } elseif ($amplio) { 'recuperado-periodo-amplio' } else { 'recuperado' }))
}

# Qué hacer en este ciclo: un pedido manual vigente no atendido, o la regla automática si el error persiste N min. Cada
# ciclo, lo último. Devuelve @{ fin }. Nunca durante una recarga de historia.
function Atiende-Recuperar([string]$errC, [bool]$clasico = $false) {
  $out = @{ fin = $false }
  if (-not $script:recuperarOk) { return $out }
  $ahora = Get-Date
  # e1.13: el clásico «Pieza pieza Grader» se lee igual, pero para la regla automática cuenta como «otro-informe».
  $errAuto = $errC
  if (-not $errAuto -and $clasico) { $errAuto = 'otro-informe' }
  if (@($RECUP_ERRORES_AUTO) -contains $errAuto) {
    if (-not $script:errDesde) {
      $script:errDesde = $ahora
      # e1.16.1: deja constancia de cuándo empieza a contar la regla automática (antes no dejaba línea).
      if ([int]$script:recuperarAuto -ge 10) { Log ('recuperar: auto cuenta desde ahora (' + $errAuto + '); actúa a los ' + [int]$script:recuperarAuto + ' min.') }
    }
  } else { $script:errDesde = $null }
  # e1.16: el fusionado vacío cuenta solo mientras las Baader producen. Una lectura sana borra las fallas seguidas.
  $script:recupExigeFilas = $false
  if ($errAuto -eq 'sin-filas' -and $script:baaderProduce) { if (-not $script:sinFilasDesde) { $script:sinFilasDesde = $ahora } } else { $script:sinFilasDesde = $null }
  if (-not $errAuto) { [void](Guarda-Fallas 0) }
  if (-not $errAuto -or $errAuto -eq 'sin-filas') { $script:matrixAbierto = $null }
  if ($script:recarga) { return $out }
  if (-not $errAuto) { [void](Aprende-Lista $ahora) }
  $pedido = [string]$script:recuperarPedido
  if ($pedido) {
    $st = Lee-EstadoRecuperar
    if ($pedido -ne [string]$st.ultimo) {
      $r = $null
      $puedeCerrar = [bool]$script:recuperarCerrar
      try {
        $r = Recuperar-Matrix $pedido $puedeCerrar
        # e1.20: «Informes» no abrió y la casilla lo permite: reinicia una vez. Atendido ANTES: un corte a medias no lo repite.
        if ($puedeCerrar -and -not $r.fin -and [string]$r.resultado -eq 'detenido:informes-no-despliega') {
          Guarda-EstadoRecuperar $pedido
          $r2 = Reinicia-Matrix $pedido
          if ($r2) { $r = $r2; $r.atendido = $true }
        }
      }
      catch {
        if ([string]$_.Exception.Message -eq 'DETENER') { throw }
        # Un pedido que reventó no se reintenta solo (una vez por pedido): queda atendido y el error al log.
        Guarda-EstadoRecuperar $pedido
        Log ('recuperar: error ' + $_.Exception.Message)
        [void](Fin-Recup 0 'detenido:error')
        $out.fin = [bool]$script:recupFin
        return $out
      }
      if ($r.atendido) { Guarda-EstadoRecuperar $pedido }
      if ([string]$r.resultado -like 'recuperado*') { [void](Guarda-Fallas 0) }
      if ([int]$r.paso -ge 1) { $script:matrixAbierto = $null }
      $out.fin = [bool]$r.fin
      return $out
    }
  }
  $n = [int]$script:recuperarAuto
  if ($n -lt 10) { return $out }
  $porError = [bool]($script:errDesde -and ($ahora - $script:errDesde).TotalMinutes -ge $n)
  $porVacia = [bool]($script:sinFilasDesde -and ($ahora - $script:sinFilasDesde).TotalMinutes -ge [math]::Max($n, $RECUP_SIN_FILAS_MIN))
  # e1.16: el lector acaba de abrir Matrix y quedó en otro informe.
  $abierto = $script:matrixAbierto
  $yaMismo = [bool]($abierto -and $errAuto -eq 'otro-informe' -and ($ahora - $abierto).TotalMinutes -lt $RECUP_ABIERTO_MIN)
  if (-not ($porError -or $porVacia -or $yaMismo)) { return $out }
  # La marca se gasta antes de intentar (aunque el intento reviente); vuelve solo si una barrera impidió intentarlo.
  $script:matrixAbierto = $null
  $script:recupExigeFilas = $porVacia
  $r = Recuperar-Matrix '' ([bool]$script:recuperarCerrar) $yaMismo
  $out.fin = [bool]$r.fin
  $res = [string]$r.resultado
  Anota-Fallas $res
  if (-not $out.fin -and ((Es-Falla-Clics $res) -or ((Es-Falla-Recup $res) -and (Lee-Fallas) -ge $RECUP_FALLAS_REINICIO))) {
    $r2 = Reinicia-Matrix
    if ($r2) {
      $r = $r2
      $out.fin = [bool]$r.fin
      Anota-Fallas ([string]$r.resultado)
      # La marca de esta apertura se conserva si una barrera frenó antes de los clics.
      $abierto = $script:matrixAbierto
    }
  }
  if ([int]$r.paso -ge 1 -or [string]$r.resultado -eq 'tope-diario') { $script:matrixAbierto = $null } else { $script:matrixAbierto = $abierto }
  return $out
}

# ---- e1.16.1: log del lector a distancia ----
# La PWA escribe graderEspejoPedidoLog/{linea}; la función lo devuelve en cada respuesta como \`logPedido\` (ISO, vale 1 h)
# y \`logHasta\` (opcional, 'AAAA-MM-DD HH:MM' en hora de planta). El lector lo atiende UNA vez (log-pedido.txt): junta de
# lector.log.1 y lector.log las líneas de «recuperar:», «periodo» y «ciclo:» hasta esa hora, con cupo propio por prefijo
# (así 288 «espera-uso» al día no tapan las demás), las limpia (llave y rutas del usuario) y las manda en un envío
# aparte \`{ log }\` que no es latido. El pedido queda atendido con 200 o 400; con otro código reintenta el ciclo siguiente.
$LOG_PREFIJOS = [string[]]@('recuperar:', 'periodo', 'ciclo:')
$LOG_CUPOS = [int[]]@(80, 30, 40)
$LOG_LARGO = 1500

function Hasta-Log([string]$crudo) {
  if (-not $crudo) { return '' }
  $m = [regex]::Match($crudo, '"logHasta"\\s*:\\s*"(\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2})"')
  if ($m.Success) { return $m.Groups[1].Value }
  return ''
}

# Quita la llave y las rutas con el nombre de usuario; una línea larga conserva cabeza y cola (lo último de la l. del
# paso 4, «al frente=… fusionado por nombre=…», va al final).
function Limpia-LineaLog([string]$s) {
  $t = [string]$s
  if ($script:llave) { $t = $t.Replace($script:llave, '***') }
  foreach ($par in @(@([string]$dir, '<dir>'), @([string]$env:LOCALAPPDATA, '%LOCALAPPDATA%'), @([string]$env:USERPROFILE, '%USERPROFILE%'))) {
    if ($par[0].Length -ge 4) { $t = [regex]::Replace($t, [regex]::Escape($par[0]), $par[1], 'IgnoreCase') }
  }
  $t = [regex]::Replace($t, '(?i)[a-z]:\\\\(users|usuarios)\\\\[^\\\\\\s"''«»]+', '%USERPROFILE%')
  if ($t.Length -gt $LOG_LARGO) { $t = $t.Substring(0, 1000) + ' … ' + $t.Substring($t.Length - ($LOG_LARGO - 1003)) }
  return $t
}

# Puro: de las líneas del log, las de los prefijos de $LOG_PREFIJOS hasta $hasta ('' = hasta el final), las últimas
# $LOG_CUPOS de cada uno, en el orden del archivo y limpias.
function Lineas-Log([string[]]$lineas, [string]$hasta) {
  $re = '^(\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}):\\d{2} (' + ((@($LOG_PREFIJOS) | ForEach-Object { [regex]::Escape($_) }) -join '|') + ')'
  $cuenta = New-Object 'int[]' $LOG_PREFIJOS.Count
  $tope = 0
  foreach ($c in $LOG_CUPOS) { $tope += $c }
  $sel = New-Object System.Collections.Generic.List[int]
  for ($i = @($lineas).Count - 1; $i -ge 0 -and $sel.Count -lt $tope; $i--) {
    $m = [regex]::Match([string]$lineas[$i], $re)
    if (-not $m.Success) { continue }
    if ($hasta -and [string]::CompareOrdinal($m.Groups[1].Value, $hasta) -gt 0) { continue }
    $k = [array]::IndexOf($LOG_PREFIJOS, $m.Groups[2].Value)
    if ($k -lt 0 -or $cuenta[$k] -ge $LOG_CUPOS[$k]) { continue }
    $cuenta[$k]++
    $sel.Add($i)
  }
  $sel.Reverse()
  $out = New-Object System.Collections.Generic.List[string]
  foreach ($i in $sel) { $out.Add((Limpia-LineaLog ([string]$lineas[$i]))) }
  return ,[string[]]$out.ToArray()
}

function Lee-LineasLog {
  $todas = New-Object System.Collections.Generic.List[string]
  foreach ($a in @(($archivoLog + '.1'), $archivoLog)) {
    try { if (Test-Path -LiteralPath $a) { $todas.AddRange([string[]][IO.File]::ReadAllLines($a, $UTF8)) } } catch { }
  }
  return ,[string[]]$todas.ToArray()
}

# Fina (se reemplaza en las pruebas): POST del cuerpo y solo el código HTTP (-1 sin respuesta). Nunca termina el lector.
function Post-Log([byte[]]$bytes) {
  try {
    $r = Invoke-WebRequest -Uri $url -Method Post -Headers @{ Authorization = ('Bearer ' + $script:llave) } -ContentType 'application/json; charset=utf-8' -Body $bytes -UseBasicParsing -TimeoutSec 60
    return [int]$r.StatusCode
  } catch {
    $resp = $_.Exception.Response
    if ($resp) { try { return [int]$resp.StatusCode } catch { } }
    return -1
  }
}

# Atiende el pedido de log vigente una vez. Devuelve '' si no había nada que hacer, o el código HTTP del envío.
function Atiende-Log {
  $pedido = [string]$script:logPedido
  if (-not $pedido) { return '' }
  $ult = ''
  try { if (Test-Path -LiteralPath $archivoLogPedido) { $ult = ([IO.File]::ReadAllText($archivoLogPedido)).Trim() } } catch { }
  if ($pedido -eq $ult) { return '' }
  $hasta = [string]$script:logHasta
  $lineas = [string[]](Lineas-Log (Lee-LineasLog) $hasta)
  $cuerpo = @{ v = 1; equipo = $equipo; log = @{ pedido = $pedido; hasta = $hasta; lineas = [object[]]$lineas } }
  $bytes = $UTF8.GetBytes((ConvertTo-Json -InputObject $cuerpo -Depth 5 -Compress))
  $code = [int](Post-Log $bytes)
  if ($code -eq 200 -or $code -eq 400) { try { [IO.File]::WriteAllText($archivoLogPedido, $pedido, $UTF8) } catch { } }
  Log ('log: pedido ' + $pedido + ' hasta «' + $hasta + '»: ' + $lineas.Count + ' líneas, HTTP ' + $code)
  return [string]$code
}

# ---- e1.13: «Últimas 24 horas» en el ciclo normal ----
$PERIODO_AUTO_ESPACIO_MIN = 30
$PERIODO_AUTO_TOPE_DIARIO = 6
# Antes de «Actualizar»: con el fusionado a la vista y el combo fuera de «Últimas 24 horas», la elige con Elige-Periodo-Forzado
# (Select y, si Qt no la toma, la rueda). Como mucho 1 cada 30 min y 6 en 24 h (periodo-rueda.json, anotado antes de actuar
# y solo si va a actuar). Nunca en RECARGA, con la sesión bloqueada ni con ESPEJO_PERIODO_AUTO=0. $true = el valor cambió
# (el ciclo re-ancla por contenido).
function Periodo-Auto($el, [bool]$fusion, [bool]$recarga, [bool]$bloqueada, $gp = $null, [int]$filas = 0, [string[]]$rango = @()) {
  if (-not $script:periodoAuto -or -not $fusion -or $recarga -or $bloqueada -or -not $el) { return $false }
  $obs = Combo-Periodo (Ventana-Raiz $el)
  if ($obs.error -or $obs.nombres.Count -eq 0) { return $false }
  $i = Elige-Periodo $obs.nombres $RECUP_PERIODO
  if ($i -lt 0) { return $false }
  if ((Normaliza-Texto $obs.valor) -eq (Normaliza-Texto $obs.nombres[$i])) { return $false }
  # e1.14: desde «Última semana» (puesta por una tabla vacía) vuelve solo con filas recientes y dejando un cupo para ampliar
  # de nuevo. Si su rango ya terminó no sirve para leer lo de ahora: vuelve y no la usa más en esta corrida.
  $tope = $PERIODO_AUTO_TOPE_DIARIO
  if ((Normaliza-Texto $obs.valor) -eq (Normaliza-Texto $PERIODO_AMPLIO)) {
    $finR = $null
    if ($rango.Count -ge 2) { $finR = Fecha-Exacta $rango[1] }
    if ($finR -and $finR -lt (Get-Date)) { $script:amplioInutil = $true; Log 'periodo (amplio): su rango ya terminó; no se usa más.' }
    elseif (Filas-Recientes $gp $filas $PERIODO_RECIENTE_H) { $tope = $PERIODO_AUTO_TOPE_DIARIO - 1 }
    else { return $false }
  }
  if (-not (Toma-Cupo-Periodo $tope)) { return $false }
  $r = [string](Elige-Periodo-Forzado $el $RECUP_PERIODO)
  Log ('periodo (auto): ' + $r + ' desde «' + $obs.valor + '»')
  return (@('elegida', 'elegida-rueda') -contains $r)
}

# ---- e1.14: tabla vacía ----
$PERIODO_AMPLIO = 'Última semana'
$PERIODO_RECIENTE_H = 20
# Cupo común de los cambios de periodo del ciclo: 1 cada 30 min y $tope en 24 h. $true = tomado (queda anotado).
function Toma-Cupo-Periodo([int]$tope) {
  $ahora = Get-Date
  $veces = Lee-VecesDe $archivoPeriodoRueda $ahora
  if ($veces.Count -ge $tope) { return $false }
  $ult = Ultima-Vez $veces
  if ($ult -and ($ahora - $ult).TotalMinutes -lt $PERIODO_AUTO_ESPACIO_MIN) { return $false }
  # También en memoria: si periodo-rueda.json no se pudo guardar, el espacio de 30 min se respeta igual.
  if ($script:periodoAutoUlt -and ($ahora - $script:periodoAutoUlt).TotalMinutes -lt $PERIODO_AUTO_ESPACIO_MIN) { return $false }
  $script:periodoAutoUlt = $ahora
  Anota-VecesDe $archivoPeriodoRueda $veces $ahora
  return $true
}
# ¿La última fila con fecha de la tabla es de hace menos de $horas horas?
function Filas-Recientes($gp, [int]$filas, [int]$horas) {
  if (-not $gp) { return $false }
  for ($r = $filas - 1; $r -ge 0 -and $r -ge ($filas - 50); $r--) {
    $c = Fila-Celdas $gp $r
    $d = Fecha-Exacta ($c[0] + ' ' + $c[1])
    if ($d) { return ($d -gt (Get-Date).AddHours(-$horas)) }
  }
  return $false
}
# Pasa el informe a «Última semana» si no está ya. $true = el valor cambió. Nunca con la sesión bloqueada ni apagado.
function Periodo-Amplia($el) {
  if (-not $script:periodoAuto -or $script:bloqueada -or $script:amplioInutil -or -not $el) { return $false }
  $obs = Combo-Periodo (Ventana-Raiz $el)
  if ($obs.error -or $obs.nombres.Count -eq 0) { return $false }
  $i = Elige-Periodo $obs.nombres $PERIODO_AMPLIO
  if ($i -lt 0 -or (Normaliza-Texto $obs.valor) -eq (Normaliza-Texto $obs.nombres[$i])) { return $false }
  if (-not (Toma-Cupo-Periodo $PERIODO_AUTO_TOPE_DIARIO)) { return $false }
  $r = [string](Elige-Periodo-Forzado $el $PERIODO_AMPLIO)
  Log ('periodo (amplio): ' + $r + ' desde «' + $obs.valor + '»')
  return (@('elegida', 'elegida-rueda') -contains $r)
}
# Tabla sin filas ni columnas: «Actualizar» y mirar; si sigue igual, «Última semana» (con cupo), «Actualizar» y mirar.
function Despierta-Tabla($foto) {
  for ($k = 0; $k -lt 2; $k++) {
    if ($k -eq 1 -and -not (Periodo-Amplia $foto.vacia)) { break }
    $b = Boton-Actualizar (Ventana-De $foto.vacia)
    if (-not $b -or -not (Invoca-Boton $b)) { break }
    $script:ultRefresco = Get-Date
    Espera ([math]::Max($esperaRecarga, $ESPERA_FUSION))
    $foto = Foto
    if ($foto.error -ne 'tabla-vacia') { break }
  }
  Log ('tabla vacía: error=' + $foto.error + ' filas=' + $foto.dfilas + ' columnas=' + $foto.dcols + ' encabezados=' + $foto.ncol + ' grillas=' + $foto.dgrillas + ' rango=' + (@($foto.rango) -join ' a '))
  return $foto
}
# ---- fin e1.12 ----

# ---------- Arranque ----------
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$nuevoMutex = $false
$script:mutex = New-Object System.Threading.Mutex -ArgumentList @($false, 'Local\\EspejoGraderLector', ([ref]$nuevoMutex))
if (-not $nuevoMutex) { Log 'Ya hay un lector corriendo: este proceso sale.'; exit 0 }
$script:topeCicloSeg = $topeCiclo
$script:topeTramoSeg = $topeTramo
$script:horasAtras = $horasAtras
$script:ultFoto = $null
$script:rangoAuto = $rangoAuto
$script:fechasApagadas = $false
$script:motivoFechas = ''
$script:casillaFalla = $false
$script:rangoOriginal = $null
$script:ajuste = $(if ($rangoAuto) { '' } else { 'apagado' })
try { (Get-Process -Id $PID).PriorityClass = 'BelowNormal' } catch { }
# e1.7: que el equipo no se suspenda ni apague la pantalla mientras el lector corre (Pide-Pantalla, se repite en cada
# ciclo). No simula teclas ni mouse, y las políticas de bloqueo de TI solo se leen: no se tocan.
# e1.8: si el tipo ya existe (mismo proceso) no es error; si no se pudo crear, el motivo viaja en «pantalla».
$script:energiaError = ''
$script:energiaError2 = ''
$script:pantallaMotivo = ''
if (-not ('EspejoGrader.Energia' -as [type])) {
  try { Add-Type -Namespace EspejoGrader -Name Energia -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);' -ErrorAction Stop } catch { $script:energiaError = [string]$_.Exception.Message; if ($script:energiaError.Length -gt 160) { $script:energiaError = $script:energiaError.Substring(0, 160) } }
}
$script:pantallaPedida = Pide-Pantalla
$script:politicas = Politicas-Bloqueo
$script:bloqueoDesde = $null
$script:ultimoBloqueo = $null
# e1.15: motivo del último bloqueo, muestra de uso del ciclo anterior y protector visto (solo en memoria; el log guarda la evidencia).
$script:motivoBloqueo = $null
$script:muestraUso = $null
$script:motivoListo = $false
$script:protectorVisto = ''
# e1.7: Matrix (ruta vista, abrir si no corre) y huecos (conteos del espejo, hora a medias, ronda en curso).
$script:abrirMatrix = $abrirMatrix
$script:carpetaMatrix = $carpetaMatrix
$script:rutaMatrix = ''
$script:matrixTexto = ''
$script:topeHuecoSeg = $topeHueco
$script:minConteos = $minConteos
$script:conteos = $null
$script:huecoActual = $null
$script:huecosPlan = $null
$script:huecosRonda = $null
$script:huecosTexto = ''
$script:horasReleidas = @{}
$script:horasAgotadas = @{}
$script:ultRefresco = [datetime]::MinValue
$script:bloqueada = $false
$script:actualizar = $null
$script:vivoFin = $null
# e1.6: recarga en curso (@{ estado; enviadas; marca; avance }), su cierre para el latido y el re-anclaje al volver.
$script:recarga = $null
$script:recargaCierre = ''
$script:recargaHecha = ''
$script:reanclar = $false
# e1.9: clave «periodo» del latido y si el informe está fuera de «Usuario definido» (entonces no se escriben fechas).
$script:periodoTexto = ''
$script:periodoRelativo = $false
# e1.10: pedido de Puerta 0 de la última respuesta, envío de Puerta 0 pendiente por red, tope de lectura y minimizado.
$script:p0Pedido = ''
$script:p0Pendiente = $null
$script:topeP0Seg = $topeP0
$script:minimizar = $null
# e1.12: pedido manual de la última respuesta, permiso de cerrar, minutos de la regla automática, desde cuándo persiste un
# error, el pedido en curso, el fin del texto «recup», el latido del ciclo y si el ciclo siguiente va sin esperar.
$script:recuperarOk = $recuperarOk
# e1.13: elección de «Últimas 24 horas» en el ciclo normal.
$script:periodoAuto = $periodoAuto
$script:periodoAutoUlt = $null
$script:amplioInutil = $false
$script:recuperarPedido = ''
$script:recuperarCerrar = $false
$script:recuperarAuto = 0
$script:logPedido = ''
$script:logHasta = ''
$script:errDesde = $null
$script:recupPedido = ''
$script:recupHasta = $null
[void](Estrena-Cuenta)
Repone-TextoRecup (Get-Date)
$script:recupFin = $false
$script:estCActual = $null
$script:refrescarYa = $false
# e1.16: si las Baader producen (último envío), desde cuándo el fusionado está vacío produciendo, última apertura de Matrix
# por el lector aún sin atender, si se reinició Matrix en esta recuperación y si la escalera debe ver filas.
$script:baaderProduce = $false
$script:sinFilasDesde = $null
$script:equipoEl = $null
$script:listaMirada = $null
$script:matrixAbierto = $null
$script:recupReinicio = $false
$script:recupExigeFilas = $false
try { [IO.File]::WriteAllText($archivoPid, [string]$PID, $UTF8) } catch { }
$script:arranque = Modo-Arranque
$script:actualiz = ''
if (Test-Path -LiteralPath $archivoActualiz) { try { $script:actualiz = ([IO.File]::ReadAllText($archivoActualiz)).Trim() } catch { } }
if ($script:actualiz.Length -gt 60) { $script:actualiz = $script:actualiz.Substring(0, 60) }
try { $script:llave = Lee-Llave } catch { Log 'No se pudo leer llave.dat (falta o no es de este usuario). El lector termina.'; exit 1 }
if (-not $script:llave) { Log 'llave.dat vacío. El lector termina.'; exit 1 }
Log ('Arranque ' + $VERSION + ' (' + $script:arranque + '): equipo=' + $equipo + ' cada=' + $cada + ' s, filtro=' + $filtro + ', dir=' + $dir)

$estado = Carga-Estado
$terminar = $false
# Latido inmediato: Matrix queda visible como «vivo» sin esperar el primer ciclo.
$bloqIni = Sesion-Bloqueada
Anota-Uso $bloqIni (Get-Date)
$estIni = @{ version = $VERSION; arranque = $script:arranque; actualiz = [string]$script:actualiz; ajuste = [string]$script:ajuste; filasTabla = 0; piezas = [int]$estado.piezas; primera = [string]$estado.primera; ultima = [string]$estado.ultima; rango = [string[]]@(); limite = $false; gate0 = 0; relectura = $false; vivo = ''; recarga = ''; pantalla = (Texto-Pantalla $script:pantallaPedida $bloqIni (Get-Date)); matrix = [string]$script:matrixTexto; huecos = ''; periodo = ''; error = 'iniciando' }
$respIni = Envia @() $estIni
if ($respIni -eq 'fin') { $terminar = $true }
Escribe-Latido 'inicio'
if (-not $terminar) {
  $ra = Revisa-Actualizacion
  if ($ra) { $script:actualiz = $ra }
  if ($ra -like 'bajada *') { $terminar = $true }
}
# e1.10: una alternancia que quedó a medias (el lector murió en «Puerta 0») intenta volver una vez.
if (-not $terminar) { try { Recupera-P0 } catch { Log ('p0: error al recuperar: ' + $_.Exception.Message) } }
$refrescar = $true
while (-not $terminar) {
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  $res = $null
  # e1.11: filas de Puerta 0 enviadas en este ciclo (fusionado) y pesos sin gramos.
  $script:p0Ciclo = 0
  $script:sinGramos = 0
  $script:bloqueada = Sesion-Bloqueada
  # e1.7: el pedido de pantalla se renueva y las políticas se vuelven a leer en cada ciclo (son lecturas de registro).
  $script:pantallaPedida = Pide-Pantalla
  $script:politicas = Politicas-Bloqueo
  # e1.15: muestra de uso con la sesión abierta; al bloquearse, el motivo (va en «pantalla» y en el log).
  Anota-Uso $script:bloqueada (Get-Date)
  # e1.6: empieza, sigue o se cancela la recarga de historia según el archivo RECARGA.
  $marcaRec = Marca-Recarga
  if ($marcaRec -and -not $script:recarga -and $marcaRec -ne $script:recargaHecha) {
    $script:recarga = @{ estado = (Carga-Estado $archivoRecargaEstado); enviadas = 0; marca = $marcaRec; avance = 0; total = 0; reanclar = $false }
    $script:recarga.reanclar = [bool]$script:recarga.estado.ancla
    # Al retomar, lo ya enviado sale de recarga.json (sus «piezas»), no vuelve a 0.
    $script:recarga.enviadas = [int]$script:recarga.estado.piezas
    $script:recargaCierre = ''
    $refrescar = $true
    Log ('Recarga de historia: lee entero el rango que muestra Matrix, sin corte por antigüedad' + $(if ($script:recarga.reanclar) { ' (sigue la que quedó a medias)' } else { '' }) + '.')
  } elseif (-not $marcaRec -and $script:recarga) {
    Log ('Recarga cancelada (se borró RECARGA): ' + $script:recarga.enviadas + ' filas-pieza enviadas. Vuelve al modo normal.')
    $script:recargaCierre = 'cancelada ' + [int]$script:recarga.enviadas
    $script:recarga = $null
    try { Remove-Item -LiteralPath $archivoRecargaEstado -Force -ErrorAction Stop } catch { }
    $script:reanclar = $true
    $refrescar = $true
  }
  $rec = $script:recarga
  # El estado que se lee y avanza: el de la recarga (recarga.json) o el normal (estado.json), nunca los dos.
  $est = $estado
  $archivoEst = $archivoEstado
  if ($rec) { $est = $rec.estado; $archivoEst = $archivoRecargaEstado }
  $reanclarCiclo = $(if ($rec) { [bool]$rec.reanclar } else { [bool]$script:reanclar })
  try {
    Revisa-Detener
    # Ciclo puede dejar salida suelta en el pipeline: se toma solo el resumen (hashtable).
    $res = @(Ciclo $est $reloj $refrescar ([bool]$rec) $reanclarCiclo) | Where-Object { $_ -is [hashtable] } | Select-Object -Last 1
  } catch {
    $msg = [string]$_.Exception.Message
    if ($msg -eq 'DETENER') {
      try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
      Log 'Archivo DETENER: el lector termina.'
      break
    }
    Log ('Error de ciclo: ' + $msg)
    # Se conserva lo que la última Foto válida alcanzó a ver.
    $ftErr = 0; $rangoErr = [string[]]@(); $limiteErr = $false
    if ($script:ultFoto) { $ftErr = [int]$script:ultFoto.ftabla; $rangoErr = [string[]]@($script:ultFoto.rango); $limiteErr = [bool]$script:ultFoto.limite }
    $res = @{ error = $(if ($msg -eq 'tope-10-min') { 'tope-10-min' } else { 'excepcion' }); ftabla = $ftErr; leidas = 0; enviadas = 0; relectura = $false; parcial = $false; pendientes = 0; gate0 = 0; rango = $rangoErr; limite = $limiteErr; primera = $est.primera; ultima = $est.ultima; piezas = $est.piezas; fin = ''; reancla = '' }
    # e1.11: con el fusionado a la vista en la última foto, Paso-P0 no contesta «apagado».
    $res.fusion = [bool]($script:ultFoto -and $script:ultFoto.fusion)
  }

  $items = @()
  if ($res.lec) { $items = $res.lec.items.ToArray() }
  $base = $res.base
  if ($null -eq $base) { $base = $est.piezas }
  $piezas = $base + $items.Count
  if ($res.lec -and $res.lec.relectura) { $piezas = $items.Count }
  $primera = $est.primera
  if (($res.lec -and $res.lec.relectura) -or -not $primera) { $primera = '' }
  if ($items.Count -gt 0 -and -not $primera) { $primera = (Fecha-Hora ($items[0].cel)) }
  $ultima = $est.ultima
  if ($items.Count -gt 0) { $ultima = (Fecha-Hora ($items[$items.Count - 1].cel)) }
  # e1.7: el error va tal cual; el bloqueo viaja aparte (claves «bloqueada» y «pantalla»).
  $errC = [string]$res.error
  # e1.7: Matrix no corre: el lector lo abre (con tope). Con Matrix a la vista la clave conserva solo la última apertura.
  # e1.12: el texto «recup …» de una recuperación vigente (1 h) manda sobre estas frases; vencido, se borra.
  $hayRecup = ([string]$script:matrixTexto -like 'recup *')
  if ($hayRecup -and $script:recupHasta -and (Get-Date) -gt $script:recupHasta) { $script:matrixTexto = ''; $hayRecup = $false }
  if ($errC -eq 'sin-matrix') { $tAbre = Abre-Matrix (Get-Date); if (-not $hayRecup) { $script:matrixTexto = $tAbre } }
  elseif ($hayRecup) { }
  elseif ($script:matrixTexto -like 'no-abre*') { $script:matrixTexto = '' }
  elseif ($script:matrixTexto -like '* esperando') { $script:matrixTexto = $script:matrixTexto.Substring(0, $script:matrixTexto.Length - 10) }
  # e1.6: en recarga el latido sigue contando el turno normal (piezas, primera, última) y va «parcial»: el monitor
  # no da por leídos los minutos de hoy mientras el lector mira días viejos.
  $latPiezas = $piezas; $latPrimera = $primera; $latUltima = $ultima; $latParcial = [bool]$res.parcial
  if ($rec) {
    $latPiezas = $estado.piezas; $latPrimera = $estado.primera; $latUltima = $estado.ultima; $latParcial = $true
    if ($res.lec) { $rec.avance = [int]$res.lec.hastaIdx + 1; $rec.total = [int]$res.ftabla }
  }
  $estC = @{ version = $VERSION; arranque = $script:arranque; actualiz = [string]$script:actualiz; ajuste = [string]$script:ajuste; bloqueada = [bool]$script:bloqueada; filasTabla = [int]$res.ftabla; piezas = [int]$latPiezas; primera = $latPrimera; ultima = $latUltima; rango = [string[]]@($res.rango); limite = [bool]$res.limite; gate0 = [int]$res.gate0; relectura = [bool]$res.relectura; error = $errC; seg = [math]::Round($reloj.Elapsed.TotalSeconds, 1); leidas = [int]$items.Count; pendientes = [int]$res.pendientes; parcial = $latParcial; vivo = (Texto-Vivo); recarga = (Texto-Recarga $rec $script:recargaCierre $(if ($rec) { [int]$rec.avance } else { 0 }) $(if ($rec) { [int]$rec.total } else { 0 }) ([string]$res.error)); pantalla = (Texto-Pantalla $script:pantallaPedida $script:bloqueada (Get-Date)); matrix = [string]$script:matrixTexto; huecos = (Texto-Huecos); periodo = [string]$script:periodoTexto }

  # e1.12: el latido corto de la escalera de recuperar usa los datos de este ciclo.
  $script:estCActual = $estC
  $enviadas = 0
  $fin = ''
  if ($items.Count -eq 0) {
    $resp = Envia @() $estC
    if ($resp -eq 'fin') { $fin = 'fin' }
  } else {
    $inicio = 0
    while ($inicio -lt $items.Count) {
      $ultimo = [math]::Min($items.Count - 1, $inicio + $LOTE_MAX - 1)
      $lote = New-Object System.Collections.Generic.List[string]
      for ($i = $inicio; $i -le $ultimo; $i++) { $lote.Add((($items[$i].cel) -join "\`t") + "\`t#" + [string]$items[$i].ord) }
      # e1.11: con el fusionado, las filas de Puerta 0 del mismo lote salen antes (sin ellas es el Envia de siempre).
      $loteP0 = New-Object System.Collections.Generic.List[string]
      if ($res.fusion) { for ($i = $inicio; $i -le $ultimo; $i++) { if ($items[$i].p0) { $loteP0.Add([string]$items[$i].p0) } } }
      $resp = Envia-Lote ($lote.ToArray()) ($loteP0.ToArray()) $estC ([bool]$latParcial)
      if ($resp -ne 'ok') { if ($resp -eq 'fin') { $fin = 'fin' }; break }
      # Solo tras el 200: avanza el ancla, los conteos y las piezas (de la recarga o del modo normal).
      $est.ancla = @{ idx = [int]$items[$ultimo].idx; texto = [string]$items[$ultimo].texto }
      $est.conteos = Conteos-Hasta $res.lec $ultimo
      $est.sec = [string]$items[$ultimo].sec
      $est.piezas = $base + $ultimo + 1
      $est.primera = $primera
      $est.ultima = (Fecha-Hora ($items[$ultimo].cel))
      Guarda-Estado $est $archivoEst
      $enviadas += ($ultimo - $inicio + 1)
      if ($rec) { $rec.enviadas = [int]$est.piezas }
      $inicio = $ultimo + 1
    }
  }

  # Lectura a medias y todo enviado: avanza el ancla hasta la última fila recorrida (las filas sin fecha
  # del final del tramo no producen lote). Solo si el tramo fue parcial: al final de la tabla las filas
  # de cierre sin fecha cambian de índice cuando la tabla crece.
  $envioOk = ($enviadas -eq $items.Count)
  if ($res.lec -and $res.lec.parcial -and -not $fin -and $envioOk) {
    $idxActual = -1
    if ($est.ancla -and ($items.Count -gt 0 -or -not $res.lec.relectura)) { $idxActual = [int]$est.ancla.idx }
    if ([int]$res.lec.hastaIdx -gt $idxActual) {
      $est.ancla = @{ idx = [int]$res.lec.hastaIdx; texto = [string]$res.lec.hastaTexto }
      if ($idxActual -lt 0 -and $res.lec.relectura) { $est.conteos = @(); $est.sec = ''; $est.piezas = 0; $est.primera = ''; $est.ultima = '' }
      Guarda-Estado $est $archivoEst
    }
  }

  if ($rec) {
    # El re-anclaje de una recarga retomada se intenta una vez; después manda el índice.
    if ($res.lec) { $rec.reanclar = $false }
    # Llegó al final del rango sin error y con todo enviado: termina la recarga y vuelve solo al modo normal.
    if ($res.lec -and -not $res.lec.parcial -and -not [string]$res.error -and $envioOk -and -not $fin) {
      $script:recargaCierre = ('terminada ' + [int]$rec.enviadas + ' ' + [string]$est.primera + ' a ' + [string]$est.ultima).Trim()
      Log ('Recarga terminada: ' + [int]$rec.enviadas + ' filas-pieza enviadas (' + [string]$est.primera + ' a ' + [string]$est.ultima + '). Vuelve al modo normal; pon de nuevo en Matrix el rango de hoy.')
      try { Remove-Item -LiteralPath $archivoRecarga -Force -ErrorAction Stop } catch { Log ('No se pudo borrar RECARGA: ' + $_.Exception.Message + '. No se vuelve a recargar con el mismo archivo.') }
      try { Remove-Item -LiteralPath $archivoRecargaEstado -Force -ErrorAction Stop } catch { }
      $script:recargaHecha = [string]$rec.marca
      $script:recarga = $null
      $script:reanclar = $true
    }
  } elseif ($script:reanclar -and $res.lec -and ($res.lec.anclaOk -or $items.Count -gt 0 -or -not $estado.ancla)) {
    # De vuelta en el modo normal: el ancla volvió a aparecer (o se reemplazó al enviar). Hasta entonces, cada ciclo la
    # busca por contenido; mientras Matrix siga con el rango viejo no hay filas nuevas y el ancla no se pierde.
    $script:reanclar = $false
  }

  # e1.11: avance de la relectura forzada del fusionado (con las filas p0 de este envío, antes de los huecos).
  Cierra-RelFusion ([bool]($res.lec -and -not $rec)) ([bool]$res.fusion) ([bool]$res.relFusion) ([bool]($envioOk -and -not $fin)) ([bool]($res.lec -and $res.lec.parcial)) ([string]$res.error) ([int]$script:p0Ciclo)

  # e1.7: huecos del espejo, solo con el turno al día: sin recarga ni modo vivo, y la lectura normal completa y enviada.
  $huecoSigue = $false
  $enviadasH = 0
  if (-not $rec -and -not $fin -and $res.gp -and $res.lec -and -not $res.lec.parcial -and -not [string]$res.error -and $envioOk -and -not (Texto-Vivo)) {
    try {
      $ph = Paso-Huecos $res.gp ([int]$res.ftabla) ([string[]]@($res.rango)) $estC
      $enviadasH = [int]$ph.enviadas
      $huecoSigue = [bool]$ph.sigue
      if ($ph.resp -eq 'fin') { $fin = 'fin' }
      # Sin filas que mandar pero con otro texto (p. ej. quedó «al-dia»): latido corto para que la ficha lo vea ya.
      if (-not $fin -and $enviadasH -eq 0 -and [string]$estC.huecos -ne (Texto-Huecos)) {
        $estC.huecos = Texto-Huecos
        if ((Envia @() $estC) -eq 'fin') { $fin = 'fin' }
      }
    } catch {
      if ([string]$_.Exception.Message -eq 'DETENER') {
        try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
        Log 'Archivo DETENER: el lector termina.'
        $terminar = $true
        break
      }
      Log ('huecos: error ' + $_.Exception.Message)
      $script:huecoActual = $null
      $script:huecosPlan = $null
      $script:huecosTexto = 'error'
    }
  }

  $seg = [math]::Round($reloj.Elapsed.TotalSeconds, 1)
  $leidas = $items.Count
  Log ('ciclo: filas-pieza leídas=' + $leidas + ' enviadas=' + $enviadas + ' filas-tabla=' + [int]$res.ftabla + ' seg=' + $seg + ' relectura=' + [bool]$res.relectura + ' parcial=' + [bool]$res.parcial + ' pendientes=' + [int]$res.pendientes + ' bloqueada=' + [bool]$script:bloqueada + ' vivo=' + [bool]((Texto-Vivo) -ne '') + ' recarga=' + [bool]$rec + ' huecos=' + $enviadasH + ' error=' + [string]$res.error)
  if ($fin) { $terminar = $true; break }
  # «ciclo» (confirma una versión nueva) solo si la función aceptó el envío y el ciclo no reventó; si no, «vivo».
  $tipoLat = 'vivo'
  if ($resp -eq 'ok' -and @('excepcion', 'tope-10-min') -notcontains [string]$res.error) { $tipoLat = 'ciclo' }
  Escribe-Latido $tipoLat
  # e1.10: Puerta 0 (pasiva, alternancia o respuesta a un pedido) después del latido, para que el vigilante vea el ciclo.
  # Alterna solo tras un ciclo normal sano: sin recarga, todo leído y enviado, sin huecos pendientes ni sesión bloqueada.
  $sanoP0 = ($resp -eq 'ok' -and -not $rec -and $res.lec -and -not $res.lec.parcial -and -not [string]$res.error -and $envioOk -and -not $huecoSigue -and -not $script:bloqueada)
  if ([int]$script:sinGramos -gt 0) { Log ('p0: ' + [int]$script:sinGramos + ' filas de Gate 0 con «Peso» que no calza «N,NN kg»: «peso en Gr» va vacío.') }
  try {
    $pp = @(Paso-P0 $res ([bool]$sanoP0)) | Where-Object { $_ -is [hashtable] } | Select-Object -Last 1
    if ($pp -and $pp.resp -eq 'fin') { $terminar = $true; break }
  } catch { Log ('p0: error ' + $_.Exception.Message) }
  # e1.12: pedido de recuperar Matrix (manual o regla automática), después de Puerta 0 y con el latido ya escrito.
  try {
    # e1.13: el clásico leído sin error (fuera de una recarga) cuenta como «otro-informe» para la regla automática.
    $clasicoC = [bool]((-not $rec) -and (-not [string]$res.error) -and $res.el -and (-not $res.fusion))
    $ra12 = @(Atiende-Recuperar $errC $clasicoC) | Where-Object { $_ -is [hashtable] } | Select-Object -Last 1
    if ($ra12 -and $ra12.fin) { $terminar = $true; break }
  } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') {
      try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
      Log 'Archivo DETENER: el lector termina.'
      $terminar = $true
      break
    }
    Log ('recuperar: error ' + $_.Exception.Message)
  }
  # e1.16.1: pedido de log a distancia, en cualquier ciclo (también fallido, en recarga o con la sesión bloqueada). Envío
  # aparte: no toca el latido ni los pedidos que trae cada respuesta.
  try { [void](Atiende-Log) } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') {
      try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
      Log 'Archivo DETENER: el lector termina.'
      $terminar = $true
      break
    }
    Log ('log: error ' + $_.Exception.Message)
  }
  try { Minimiza-Matrix } catch { }
  # Una versión nueva no se pone en marcha a mitad de un tramo ni de una recarga (la recarga la retoma igual al volver).
  if (($res.lec -and $res.lec.parcial -and -not [string]$res.error -and $envioOk) -or $script:recarga) { } else {
    $ra = Revisa-Actualizacion
    if ($ra) { $script:actualiz = $ra }
    if ($ra -like 'bajada *') { $terminar = $true; break }
  }
  # Si quedó a medias (sin error ni fallo de envío), el siguiente ciclo sigue ya, sin pulsar «Actualizar».
  $espera = Espera-Ciclo $cada $script:vivoFin (Get-Date)
  # e1.17: 10 s solo con todo sano; si no, como antes.
  if ([string]$res.error -or -not $envioOk -or $script:bloqueada) { $espera = [math]::Max($espera, [math]::Min($cada, $ESPERA_MINUTO)) }
  $refrescar = $true
  # e1.6: una recarga que no pudo leer (Matrix ocupado, «Limitar» marcada) reintenta en 1 min, no en 5.
  if ($res.lec -and $res.lec.parcial -and -not [string]$res.error -and $envioOk) { $espera = 5; $refrescar = $false }
  elseif ($script:recarga) { $espera = [math]::Min($cada, $ESPERA_MINUTO) }
  elseif ($huecoSigue) {
    # e1.7: quedan huecos: sigue enseguida, pero el turno va primero: «Actualizar» al menos cada ESPEJO_CADA.
    $espera = 5
    $refrescar = (((Get-Date) - $script:ultRefresco).TotalSeconds -ge $cada)
  }
  # e1.16: recién abierto Matrix, 5 min mirando cada minuto para recuperar apenas quede en otro informe.
  if ([int]$script:recuperarAuto -ge 10 -and $script:matrixAbierto -and ((Get-Date) - $script:matrixAbierto).TotalMinutes -lt 5) { $espera = [math]::Min($espera, $ESPERA_MINUTO) }
  # e1.12: tras recuperar, el ciclo siguiente va ya: pulsa «Actualizar» y re-ancla.
  if ($script:refrescarYa) { $script:refrescarYa = $false; $espera = 5; $refrescar = $true }
  try { Espera $espera } catch {
    if ([string]$_.Exception.Message -eq 'DETENER') {
      try { Remove-Item -LiteralPath $archivoDetener -Force } catch { }
      Log 'Archivo DETENER: el lector termina.'
      $terminar = $true
    }
  }
}
# e1.8: al salir limpio el equipo vuelve a suspender y apagar la pantalla como siempre (solo ES_CONTINUOUS).
$null = Pide-Pantalla 2147483648
Log 'Fin del lector.'
try { $script:mutex.ReleaseMutex() } catch { }
exit 0
'@
    $vigilanteTexto = @'
# Vigilante del lector del espejo del grader (E1.3). Lo corre la tarea programada «Espejo del grader» cada
# 5 minutos, oculta y con el usuario de Windows que inició sesión (el lector necesita su escritorio y su DPAPI).
# Cada vuelta hace UNA cosa y sale:
#   1. REVOCADA (la app detuvo el lector): borra la tarea y no arranca nada.
#   2. Hay una versión nueva ya bajada y verificada: la pone en marcha y guarda la anterior.
#   3. Una versión recién puesta no late en 15 min: vuelve a la anterior y no la vuelve a bajar.
#   4. El lector no corre: lo arranca. Corre pero no late hace 20 min: lo detiene (solo por su PID) y lo arranca.
# Nunca toca Matrix. Todo va a <dir>\\vigilante.log.
$ErrorActionPreference = 'Continue'
$dir = Join-Path $env:LOCALAPPDATA 'espejo-grader'
if ($env:ESPEJO_DIR) { $dir = $env:ESPEJO_DIR }
$TAREA = 'Espejo del grader'
if ($env:ESPEJO_TAREA) { $TAREA = $env:ESPEJO_TAREA }
$MIN_SIN_LATIDO = 20
if ($env:ESPEJO_MIN_SIN_LATIDO) { $MIN_SIN_LATIDO = [double]$env:ESPEJO_MIN_SIN_LATIDO }
$MIN_PRUEBA = 15
if ($env:ESPEJO_MIN_PRUEBA) { $MIN_PRUEBA = [double]$env:ESPEJO_MIN_PRUEBA }
$MUTEX = 'Local\\EspejoGraderLector'
if ($env:ESPEJO_MUTEX) { $MUTEX = $env:ESPEJO_MUTEX }
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$lector = Join-Path $dir 'lector-espejo.ps1'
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
  if (-not (Test-Path -LiteralPath $lector)) { VLog 'No está lector-espejo.ps1: no hay nada que arrancar.'; return }
  $ps = 'powershell.exe'
  if ($env:ESPEJO_POWERSHELL) { $ps = $env:ESPEJO_POWERSHELL }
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
    [IO.File]::WriteAllText((Join-Path $dir 'lector-espejo.ps1'), $lectorTexto, $BOM)
    [IO.File]::WriteAllText($vigilante, $vigilanteTexto, $BOM)
    # Instalación limpia: sin versiones a medio poner ni marcas de una llave vieja.
    foreach ($a in 'lector-nuevo.ps1', 'nuevo.json', 'cambio.json', 'REVOCADA', 'actualiz.txt') {
      Remove-Item -LiteralPath (Join-Path $dir $a) -Force -ErrorAction SilentlyContinue
    }
    Write-Output 'Lector y vigilante escritos en la carpeta del espejo.'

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
      Register-ScheduledTask -TaskName $TAREA -Action $accion -Trigger @($cada5, $alEntrar) -Principal $quien -Settings $conf -Description 'Lector del espejo del grader: lo arranca y lo repara. Se borra solo si la app lo detiene.' -Force -ErrorAction Stop | Out-Null
      $modoTarea = 'cada 5 min y al iniciar sesión'
    } catch {
      try {
        Register-ScheduledTask -TaskName $TAREA -Action $accion -Trigger $cada5 -Principal $quien -Settings $conf -Description 'Lector del espejo del grader: lo arranca y lo repara. Se borra solo si la app lo detiene.' -Force -ErrorAction Stop | Out-Null
        $modoTarea = 'cada 5 min'
      } catch { Write-Output ('OJO: Windows no dejó crear la tarea programada: ' + $_.Exception.Message) }
    }
    if ($modoTarea -ne 'no') { Write-Output ('Tarea «' + $TAREA + '» creada (' + $modoTarea + ').') }

    # 5) Arranque inmediato del lector, oculto.
    if ($esperaViejo) {
      Write-Output 'El lector nuevo lo arranca la tarea cuando el anterior termine su ciclo (hasta 15 min).'
    } else {
      Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('"' + (Join-Path $dir 'lector-espejo.ps1') + '"') | Out-Null
      Start-Sleep -Seconds 5
      if (Lector-Vivo) { Write-Output 'Lector en marcha (oculto).' }
      else { Write-Output 'OJO: no se ve el lector en marcha. Revisa el log antes de dar por instalado.' }
    }

    # 6) Resumen.
    Write-Output ''
    Write-Output ('Dónde queda: ' + $dir)
    Write-Output ('Logs: ' + (Join-Path $dir 'lector.log') + ' y vigilante.log')
    Write-Output 'Cómo se detiene: botón «Detener» de la app (revoca la llave y la tarea se borra sola).'
    if ($modoTarea -ne 'no') { Write-Output 'Arranca solo al iniciar sesión y se repara solo si se cae. Las versiones nuevas llegan solas cuando un admin las publica.' }
    else { Write-Output 'Sin tarea programada: tras reiniciar el PC hay que volver a pegar un instalador nuevo.' }
  } finally {
    Limpia-Historial
  }
}
`
