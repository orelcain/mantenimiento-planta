# WORKLOG — bitácora de agentes (append-only)



Una entrada por bloque de trabajo. La más reciente arriba. Formato:



```

## YYYY-MM-DD · <agente> · <tarea>

- Hecho: ...

- Archivos: ...

- Verificación: tsc/eslint/preview ...

- Estado: HECHO | EN REVISIÓN | PENDIENTE

- Sigue: ...

```

## 2026-12-12 · Claude · Clave por acción para borrar repuestos y cambiar stock o fichas (PR #1615)
- Hecho: pedido de Danilo (la PWA queda abierta en planta con la sesión admin y los técnicos buscan repuestos). Nuevo `exigirClave(motivo)` (services/claveAccion) con un único ReAuthConfirmDialog montado en App (`ClaveAccionHost`). Lo llaman las escrituras: useRepuestoCrud (editar ficha, borrar), useBodega (saveStock, movimientos, lote, conteo rápido, salida por entrega, ajuste y cierre de inventario, nombre confirmado), repuestosLink (asignar/quitar equipo) y ARIA (vincular, editar código fabricante). Buscar y leer no cambian. Tras confirmar, 2 min de gracia que se renuevan con cada escritura; cambiar de usuario la vuelve a pedir. Cancelar no escribe nada.
- Sin clave (a propósito): crear repuesto, solicitudes/pedidos de técnicos, «nombre común» desde la bitácora, registrar SAP de un alta, fotos de bodega.
- Verificación: vitest 7663/7663 (+12 nuevos), tsc, eslint, audit-piel; build del PR verde. Sin prueba en navegador. v4.73.0.
- Estado: HECHO (publicado a pedido de Danilo)

## 2026-12-12 · Claude · Ventanas de intervención: horario real desde Shoplogix
- Hecho: panel «Horario real» en la pestaña de ventanas (`/calendario-mantencion`). Arma la ocupación de una semana de la máquina activa desde Shoplogix o desde el horario de planta dictado en terreno (lun 00:00–07:15, día 09:15–17:15, noches 21:15–05:15 hasta el sábado). Reemplaza solo la capa `areas`; `mant` queda; deshacer funciona.
- Regla de terreno (Orel): higiene entra cuando la línea para, en colación y desde la ÚLTIMA PIEZA del turno (con horas extra manda la última pieza, no el horario). Por turno se leen los estados de las máquinas (`listShiftMachineStates`): proceso = primer→último uptime; colaciones (razón COLACIÓN, paran todas) = X; higiene = H desde la última pieza por un largo de referencia editable (120 min por defecto), cortada por el turno siguiente. Sin estados, cae a la ventana efectiva/oficial/programada de la línea.
- Mapeo: N1/N2/N3 = Evisceradora 1/2/3; Grader = las tres (no está en Shoplogix: aproximado con la última pieza de las 142); B200 y GEA = Baader 200. Lectura a pedido (botón «Leer Shoplogix»): ≈12 padres + estados por turno; turnos congelados desde caché.
- Archivos: `services/horarioReal.ts` (puro), `services/horarioReal.service.ts` (solo lee), `listShoplogixShiftParentsForRange` y `listShiftMachineStates` en `shoplogixShift.service.ts`, `components/calendario/HorarioReal.tsx`, montado en `RuedaVentanas.tsx`.
- ⚠ Wall-clock-as-UTC en todo (`getUTC*`). La consulta parte el domingo anterior por la noche del lunes 00:00. Semana por defecto: la pasada.
- Verificación: tsc, eslint, vitest completo (7.687), audit-piel igual a la base. Sin probar con datos reales ni en navegador.
- Estado: EN REVISIÓN (PR #1614 borrador). Sigue: largo real de higiene, confirmar N1/N2/N3, Yal no está en la rueda.

## 2026-12-12 · Claude · Taller Baader 142: segundo avance publicado (PR #1609)
- Hecho: eje motriz rehecho, plato perforado, despiece paso a paso (`pasoapaso.js`, nuevo), `sap-b142.json` con 257 descripciones corregidas (solo códigos y descripciones) y correcciones de choques del expulsador. El script `scripts/actualizar-taller-b142.mjs` ahora sigue los `fetch('./…')`, copia todo `.json` de `maquina/` y rechaza `.bak`, `.md` y respaldos `.vN`.
- Verificación: visor local sin errores de consola (`/maquina/`, `?conjunto=excB`, `?vista=trasera`); CI local completa y `build` verde en el PR; deploy v4.70.0 `d3aca77` con visor, `sap-b142.json`, `pasoapaso.js` y `trasera-b142.js` en 200.
- Estado: HECHO. Pendiente: abrir `?conjunto=excB` en la URL publicada con navegador. WORKLOG compactado: lo anterior al 2026-09-23 está en `.ai/WORKLOG-archivo-2026-09.md`.

## 2026-12-11 · Claude · Taller Baader 142: avance del visor (PR #1607)

- Hecho: `actualizar-taller-b142.mjs` desde `inkworks/ficha`: trasera, despiece, láminas, conjunto del eje motriz, plato/segmento HTD. Se agregó a mano `maquina/sap-b142.json` (solo códigos y descripciones del Maestro; el script no lo copia y el visor lo pide con fetch).

- Verificación: audits y colisiones de rutas OK, CI build OK, deploy OK; visor.html, sap-b142.json y trasera-b142.js responden 200 en producción (v4.70.0).

- Estado: HECHO

- Sigue: 4 códigos del eje motriz con descripción cruzada en sap-b142.json (1420202020, 1420204001, 44600581, 1420204012), sin corregir. Hay que hacer que el script copie sap-b142.json. WORKLOG ya pesa >200 KB: compactar.



## 2026-12-11 · Claude · Taller Baader 142: expulsador Knuro

- Hecho: base de pared, soporte de guías, varillas y paleta rehechos según la lámina y videos de planta; tamaños estimados.

- Archivos: `apps/pwa/public/taller-b142/maquina/`.

- Verificación: comparación visual en local; se revisa en producción.

- Estado: HECHO

- Sigue: paleta algo arqueada; movimientos del resto de herramientas (falta video de test 12 con cámara fija).



## 2026-12-11 · Claude · Taller Baader 142: visor v19

- Hecho: mordazas en tijera (60°) y expulsador Knuro a escala 0,83 en `/aprendizaje/baader-142/taller`.

- Archivos: `apps/pwa/public/taller-b142/maquina/` (copia con `scripts/actualizar-taller-b142.mjs`).

- Verificación: solo estáticos; se revisa en producción tras el deploy.

- Estado: HECHO

- Sigue: ajustar el Knuro con los videos de planta (tamaños estimados).



## 2026-12-10 · claude · Aprendizaje: «Taller Baader 142», visor 3D y avance diario (v4.70.0)

- Hecho: ficha nueva `/aprendizaje/baader-142/taller` (visor 3D estático + avance por fecha). Visor copiado con `scripts/actualizar-taller-b142.mjs`; sumar un día = bloque en `data/tallerBaader142.ts` + capturas.

- Archivos: TallerBaader142Page.tsx, tallerBaader142.ts, learningSpecialModules.ts, App.tsx, rutasHerramienta.ts, public/taller-b142/.

- Verificación: tsc, eslint, vitest, audit-piel, build + preview con Playwright.

- Se retira del Centro la ficha «Taller del excavador A» (su ruta redirige al taller); los modelos 3D de Repuestos no cambian.

- Estado: EN PROD. Ruta y estáticos públicos (sin sesión).



## 2026-12-10 · claude · Monitor P0: «Qué la distingue» y conjeturas del historial en la ficha de pieza (v4.69.0)

- Hecho: la ficha de cada pieza de P0 muestra los rasgos con su cifra (su grupo calibre × calidad, cerca de una detención, racha), «Cuando se repitió» (los turnos del historial: cuántas veces su grupo salió por la misma causa, lotes, detención frente a la base de su grupo, racha) con una conjetura redactada como asociación, y en las no leídas el contexto aparte (vecinas y rango), rotulado «sin asociación». Servidor: `p0Grader.hist` (tabla por turno, ~0,8 KB, fuera del alivio de tamaño), marca de detención y contexto por fila de `pp`; el historial publicado antes se relee una vez.

- Archivos: pages/monitor/p0Historial.ts (+test), p0Grader.ts, p0Detalle.ts, GatesP0.tsx, p0Local.ts, PublicShiftMonitorPage.tsx, functions/graderPublico.js (+test), functions/lib/resumenGraderPublico.cjs, scripts/exportar-p0-local.cjs.

- Verificación: tsc, eslint, audit-piel, vitest del monitor; functions graderPublico; cifras con script sobre 10 turnos (reproduce 748/187.767 y 215/1.558) y una cuenta independiente (96 de 523); navegador con `?p0local=1` en oscuro a 375 px.

- Estado: EN REVISIÓN. Sigue: merge con OK de Orel; después, mirar las conjeturas con los turnos nuevos.



## 2026-12-09 · claude · Monitor: P0 del turno completo con detalle por hora, minuto y pieza (PR #1600)

- Hecho: tarjeta «P0» con el turno completo; «Detalle de P0» con Turno/tramos/«Otras horas» y navegación motivo → hora → minuto → pieza; ficha de cada pieza (hora, causa, peso, calibre por peso, calidad, lote, salió como, gates de destino). Servidor: `p0Grader.pp` publica solo las piezas de P0 (tope 2.000, ~10 KB por turno) y una guardia quita ese detalle de los turnos más antiguos si el documento pasa 900 KB. Solo desarrollo: `?p0local=1` y `scripts/exportar-p0-local.cjs`.

- Verificación: tsc, eslint, audit-piel; 1.968 pruebas del monitor y 1.136 de functions; navegador con las 337 piezas reales del 09-12.

- Estado: EN PROD (mergeado 09-12). Sigue: ficha «Qué la distingue» (esta rama).



## 2026-12-05 · claude · Lector espejo e1.11 — informe fusionado de Matrix (PR #1530)

- Hecho: el lector reconoce por columnas el informe «Puerta 0 + Pieza pieza grader + extras», lee una sola tabla y arma los envíos `pieza` y `p0` idénticos a los clásicos; relee últimas horas al ver el fusionado o con «Actualizar causas P0».

- Archivos: instalarLectorEspejoScript.ts, functions/__tests__/espejoLectorFusion.test.js (13 casos). Verificación: functions 95/95, ci:local verde, Codex 2 hallazgos corregidos.

- Estado: EN PROD (código). Sigue: probar en Matrix real y pulsar «Publicar e1.11» en Panel admin › Diagnóstico Matrix; sin eso el lector de planta no cambia.



## 2026-12-03 · claude · Repuestos: carro de la grapa de cola BAADER 142 en 3D (v4.29.0, depende de #1519)

- Hecho: carro completo de la fig. 149 del catálogo 499 (1421720000), 72 instancias de 36 mallas, en la ficha de sus repuestos; visor con giro por instancia, resaltado múltiple (pos. 11 y 12), siluetas de vista, encuadre en el plano de la lámina y alto por modelo.

- Archivos: public/modelos3d/baader-142-carro.glb, data/modelos3d.ts (CARRO_B142, +test), components/repuestos/vista3d (Visor3DPieza, VistaPieza3D, silueta.ts), pages/dev/Vista3DDevPage.tsx. Taller: C:/Users/orelc/dev/taller-3d/carro-b142.

- Verificación: tsc, eslint (tope 30, sin avisos nuevos), vitest 11, audit-piel; Chromium headless en /dev/vista-3d (claro/oscuro, 1100/375 px, montado/explosionado). Coincidencia con la lámina: 40,5 % total; piezas grandes 35–83 % (meta 85 % no alcanzada, ver PR).

- Estado: EN REVISIÓN. Sigue: afinar placa 1, guías izquierdas y palancas 15/16; el montado de los grupos 3–16 y 21–36 es supuesto.



## 2026-12-03 · claude · Repuestos: vista 3D de la pieza con explosionado — prismas BAADER 142 (v4.28.0, PR #1519)

- Hecho: tarjeta «Vista 3D» en RepuestoDetailPanel (teléfono y PC), girable, «Explosionado» y «Vista lámina»; registro data/modelos3d.ts por nº de parte; GLB en public/modelos3d desde el taller inkworks (scripts/modelos3d/prisma-b142-a-glb.py); three/R3F diferido.

- Archivos: components/repuestos/vista3d/, data/modelos3d.ts (+test), pages/dev/Vista3DDevPage.tsx (/dev/vista-3d), RepuestoDetailPanel.tsx, App.tsx.

- Verificación: tsc, eslint (tope 30), vitest 113, audit-piel; Chromium headless en /dev/vista-3d con filas simuladas (oscuro/claro, 1100/375 px, arrastre, rueda, vista lámina). Sin probar en el hub con sesión real.

- Estado: EN REVISIÓN. Sigue: OK de Orel a 4 decisiones (memoria decisiones-vista-3d-repuestos) y si enlazar los prismas con SAP 1422001001/002/004 (catálogo 2006, otra fijación).



## 2026-11-27 · claude · Jack-Knife 2a vuelta: punto en el gráfico, máquina prellenada, hora sin -3 h (v4.26.0)

- Hecho: punto azul (--brand) + aro punteado en causas con el componente (también piel Apple); máquina prellenada desde machines del turno (maquinasCandidatas); fechaHoraJK con getters UTC (comentarios mostraban 3 h menos).

- Archivos: components/grader (JackKnifeGrafico/Card/Lectura/Buscador, RegistrarTrabajoJKSheet, jackKnifeLayout), services/shoplogix (buscadorComponente, maquinasCandidatas, fechaHoraJK).

- Verificación: ci-local 9/9 antes del bump; PR con CI "build".

- Estado: HECHO al mergear. Sigue: foto en Registrar trabajo (subirFoto necesita id de evento).



## 2026-11-27 · claude · Jack-Knife: buscador de componentes, registrar trabajo y cambios sin aviso SAP (v4.25.0)

- Hecho: buscar «expulsador» junta comentarios de Knuro, Lógica y Pernos/Resortes (Chonchi: 16 detenciones, 270 min en 6 turnos); hoja que crea un evento de Bitácora prellenado (componente, repuestos SAP, N° aviso, clave `jk:`); lista de cambios de pieza sin aviso. No toca firestore.rules ni functions/.

- Archivos: components/grader (JackKnifeBuscador, RegistrarTrabajoJKSheet, JackKnifeCard), services/shoplogix/buscadorComponente.ts, services/bitacora/trabajoDesdeJK.ts, fixture jk-chonchi-expulsador.json.

- Verificación: ci-local 9/9, golden con datos reales, revisado con sesión real a 1280 y 375 px.

- Estado: HECHO al mergear. Sigue: punto en el gráfico, máquina prellenada, foto (fuera de alcance).



## 2026-11-22 · claude · Monitor: Principal · Eviscerado / Filete y Yal como referencia (PR #1495)

- Hecho: títulos calculados por `plantLineId`, selector agrupado por planta, Yal con la marca «Referencia»; el servidor entrega las 3 líneas desde una lista fija (`LINEAS_MONITOR_HERMANAS`) y Yal aparece en el dashboard y en la portada móvil.

- Verificación: ci:local verde (6.696 tests de PWA), 10 + 15 tests nuevos y prueba de sabotaje.

- Estado: HECHO al mergear. Falta revisar en producción el selector, el ⓘ y la navegación a Yal.



## 2026-11-20 · claude · Sonda de solo lectura de los controles de Matrix

- Hecho: Panel admin › Diagnóstico Matrix: sonda de solo lectura que dice si Matrix se puede manejar sin mouse ni teclado (UI Automation de Windows). Paso previo al exportador automático hacia la Carpeta de Matrix.

- Archivos: apps/pwa/src/pages/admin (DiagnosticoMatrixPage.tsx, sondaMatrixScript.ts, __tests__/sondaMatrixScript.test.ts).

- Verificación: ci-local 9/9 (6392 tests). La prueba falla si el script pierde escapes o deja de ser de solo lectura (rota a propósito y restaurada). Sin verificación visual: la página pide sesión de admin en el preview; estructura y clases comparadas por texto con la tarjeta de arriba.

- Estado: HECHO al mergear el PR.

- Sigue: verificación visual con sesión de admin; correr la sonda en el PC de planta.



## 2026-11-19 · claude · Ficha de Bodega: contar, copiar y asignar equipo (PR #1461)

- Hecho: la ficha de Bodega cuenta (movimiento «Conteo físico» + sello), copia SAP/fabricante/ubicación y asigna o quita equipo con el diálogo de Áreas; «piezas en alerta» solo cuenta las con mínimo (79 reales, decía 646); motivo «Cuadre de existencias»; valor «—» sin costo; vitrina /dev/ficha-bodega.

- Archivos: apps/pwa/src (pages/repuestos, hooks/repuestos, components/repuestos/AsignarEquipoDialog, pages/dev/FichaBodegaDevPage).

- Verificación: tsc, eslint, vitest 6223 en verde, build y CI «build» OK; «Cuadre de existencias» presente en el bundle publicado (BodegaView). Merge bf73a0fd.

- Estado: HECHO en prod. Línea base 18-11: 131 de 2.408 piezas con conteo (5,4 %); 41,2 % de SAP con equipo.

- Sigue: verificar guardado real en Firestore y encabezado con datos reales; asignar/quitar equipo sin transacción (igual que Áreas).



## 2026-11-11 · claude · ARIA: escritura de repuestos en un módulo + endpoint para Aiko

- Hecho: los tres escritores de repuestos de ARIA (`ariaAdjuntarFotoARepuesto`, `ariaCrearRepuestoNuevo`, `ariaEditarRepuesto`) pasan a `functions/ariaRepuestos.js` con dependencias inyectadas; index.js deja envoltorios con el mismo nombre y firma. Nuevo `completar` (varios campos, solo vacíos) y endpoint `ariaRepuestoDesdeFoto` para que Aiko pida a ARIA grabar lo que Orel aprobó con ✅ (regla «ARIA y Aiko en piedra»).

- Seguridad: solo POST, sin CORS, `maxInstances: 2`, token OIDC de la cuenta de servicio del proyecto (audiencia = URL de la función), lista blanca de campos, SAP de 7-10 dígitos, búsqueda por id y por `codigoSAP`, 409 si ya existe, si no es único o si un campo ya tiene valor.

- Archivos: `functions/ariaRepuestos.js`, `functions/__tests__/ariaRepuestos.test.js`, `functions/index.js`.

- Verificación: functions 751/751; 4 mutaciones manuales detectadas (búsqueda solo por id, compuerta de campos ocupados, cuenta ajena, observaciones de ARIA); index.js carga con dependencias.

- Estado: EN REVISIÓN (el merge despliega todas las functions).

- Sigue: tras el deploy, curl sin token = 401; Aiko pasa a llamar al endpoint y borra su escritura propia.



## 2026-11-08 · claude · Mutation testing de clasificaCausa

- Hecho: 16 casos de test nuevos en cada espejo (PWA y functions). Mutantes detectados: 69,1 % → 95,1 % (56 → 77 de 81); los 4 sobrevivientes son equivalentes. Stryker se usó solo en el worktree y no entra al repo.

- Archivos: `apps/pwa/src/services/shoplogix/__tests__/kpisMantencionTurno.test.ts`, `functions/shoplogix/__tests__/kpisMantencion.test.js`.

- Verificación: tsc limpio; vitest 5888 pasan; functions 743/743; eslint limpio en el test.

- Estado: EN REVISIÓN

- Sigue: decidir si la mutación entra a CI sin bloquear, solo para funciones de KPI.



## 2026-11-07 · codex · Jack-Knife ronda 3, etapas 1 y 2

- Hecho: ruta y menú propios, enlace desde período, filtros compactos, titular por turno, listas breves y detalle plegable. Gráfico log-log con línea de disponibilidad, límites base escalados, fantasmas/flechas, radios por raíz de minutos y etiquetas selectivas. Prioridades y comparación corregidas. Lámina clara única con QR, PNG y PDF horizontal; retirado PDF largo sin consumidores.

- Archivos: App/MainLayout/GraderMonthlyStatsPanel, JackKnifePage, JackKnifeCard/Grafico/Listas/Lamina, jackKnifeLayout/Presentacion, servicios shoplogix/jackKnife y grader/jackKnifeExport, pruebas JackKnife y memoria .ai.

- Decisiones: sin eventos base se recalculan límites y se omite el porcentaje indefinido, conservando conteos; lb en el hash reproduce el interruptor del QR. Comentarios de lámina limitados a dos líneas; detalle íntegro en la app.

- Verificación: 913 tests verdes en 73 archivos; ESLint sin errores ni avisos en archivos tocados. TypeScript (npx tsc --noEmit -p .): sin errores, exit 0. Sin servidor ni revisión visual, por pedido explícito.

- Entorno: git pull --ff-only bloqueado al escribir FETCH_HEAD fuera del worktree. Vitest estándar bloqueado por .vite-temp en node_modules compartido; se ejecutó con --configLoader runner y copia temporal idéntica de vite.config sustituyendo __dirname por process.cwd(), sin cambiar configuración versionada.

- Estado: HECHO; pendiente revisión visual de Orel. Sin commit/push ni cambios en functions, scripts o Firestore. SPEC_JK3.md retirado al terminar según su instrucción.



## 2026-11-04 · Claude + Codex · Grader: «detención» en vez de «paro» y una prueba que lo vigila (v4.15.3)

- Hecho: `components/grader/__tests__/vocabularioGrader.test.ts` lee `components/grader`, `pages/AnalisisGrader` y `services/grader` con el parser de TypeScript y revisa solo literales, plantillas y texto JSX (no comentarios, identificadores, imports ni tipos) contra `PROHIBIDAS`; las claves internas van con `vocab-ok` en su línea (`paro_sensor` de Firestore y 3 comparaciones del `PauseTier` `'parada'`). Partió con 125 hallazgos; Codex los corrigió con la concordancia (la detención, ninguna, plurales armados de nuevo, «detenida», «microdetenciones», rótulo del tramo «Detención», PDF sin tildes) y renombró la clave local `'paros'` → `'detenciones'` de `PlantKPIBoard`. `PROHIBIDAS` ahora pide límite de palabra en «azar» («reemplazar» caía como prohibida; Codex lo había esquivado cambiando la palabra, revertido).

- Verificación: tsc 0; vitest 5508 ok (+2), 8 omitidas; `vite build` ok; eslint 0 errores (los 10 avisos ya estaban en la base); audits sin deuda nueva; sin revisión visual en el navegador (el Grader pide sesión). 6 mutantes atrapados (texto JSX, literal del PDF, plantilla, sin `vocab-ok`, lector ciego al JSX, patrón viejo de «azar»).

- Estado: EN REVISIÓN (PR apilado sobre #1386; mergear después de ese).

- Sigue: fuera del Grader quedan «parada(s)» visibles en la Bitácora (`BitacoraTurnoPage.tsx` ~l. 1335-1344, `historialCorreo.ts:103`, `historialPdf.ts:116`) y `monitorRitmo.ts` (`EstadoRitmo 'parada'`, revisar si se muestra). Para vigilarlas, sumar la carpeta a `CARPETAS` del guardián.

- Retro · funcionó: escribir primero el guardián (lista exacta archivo:línea) y pasarle a Codex reglas de concordancia con ejemplos: 125 textos en 1 pasada, ~91 k tokens de cupo aparte, sin reescrituras CRLF.

- Retro · costó de más: Codex escribió en `.ai/TASKS.md` y `.ai/WORKLOG.md` sin pedírselo y esquivó un falso positivo cambiando la palabra en vez del patrón. Regla para el encargo a Codex: «no toques `.ai/`; si el guardián marca algo que no es la palabra prohibida, avisa, no lo esquives».



## 2026-11-04 · Claude · Una sola definición de «detención programada» para la cascada y el servidor (v4.15.2)

- Hecho: la lista de causas programadas pasa a `functions/lib/causasProgramadas.json` (vive en `functions/` porque el deploy de Functions solo sube esa carpeta); la leen `esProgramada` (`cascadaPerilla.ts`, import relativo) y `esParoPlanificado` (`publicMonitor.js`, `require`). Tabla compartida `functions/__tests__/fixtures/causasProgramadas.casos.json` (18 casos, incluye «EJERCICIO  COMPENSATORIO» con dos espacios, tabulación, tildes, ducto y vacíos) que corren `programadaParidad.test.ts` (vitest) y `functions/__tests__/programadaParidad.test.js` (`node --test`). Candado de identidad (`toBe` / `strictEqual`): si alguien vuelve a pegar la lista, aunque sea idéntica, falla. Vocabulario: «se detuvo» y «Las detenciones de menos de…» en la ayuda de `SensorStopsCausePanel.tsx`, «Upstream detenido» en `ShiftTimelineView.tsx`.

- Verificación: tsc 0; eslint de los archivos tocados sin avisos; vitest 5506 ok, 8 omitidas; functions 695 ok; audits de gráficos, piel, voseo y decimales sin deuda nueva; `vite build` ok con la lista dentro del bundle. 5 mutantes atrapados (front sin colapsar espacios, servidor sin colapsar espacios, copia idéntica en el front, copia idéntica en el servidor, JSON sin «ejercicio compensatorio»).

- Estado: EN REVISIÓN (PR).

- Sigue: `SensorStopsCausePanel.tsx` aún dice «Causa de los paros» (título), «Paro de N min…» (hallazgo guardado) y «paros» en los 3 botones de la lista; `vocabulario.ts` solo vigila el monitor. `vigiaTurno.js` (`RE_PROGRAMADA`) y `kpisMantencion.js`/`kpisMantencionTurno.ts` (`RE_PLANIFICADO`) usan otras listas de «planificado», más anchas (charla, aseo, limpieza): no son esta regla, pero tampoco están atadas.

- Retro · funcionó: la tabla de casos en JSON la corren los dos runtimes sin traer `firebase-admin` al front; el mutante de copia idéntica obligó a agregar el candado de identidad, que la tabla sola no daba.

- Retro · costó de más: 1 corrida de mutantes perdida (el `sed` no calzó en 2 de 4 y el hook de CRLF bloqueó el primero); el script de node con texto exacto y restauración de bytes queda como forma de correr mutantes.



## 2026-11-04 · Claude · Monitor: el rótulo del tiempo del turno no se corta en el celular (v4.15.1)

- Hecho: la revisión en producción de la 4.15.0 (verificador-web, 2 monitores × 375/1280 × claro/oscuro) pasó cascada, cuadre, detalle y vocabulario; a 375 px «Detención programada, toda la línea» se cortaba con «…» (span `truncate` de 174 px para 242). Ahora ocupa dos líneas. Archivos: `MonitorV2.tsx` (`TiempoV2`) y `MonitorV2.elTurno.test.tsx`; versión 4.15.1.

- Verificación: vitest del archivo 25/25; mutante (vuelve `truncate`) → 1 falla, revertido.

- Estado: EN REVISIÓN (PR).



## 2026-11-05 · Claude · Monitor: Camino a la meta usa la cascada de «Dónde se fueron las piezas» (v4.16.0)

- Hecho: la celda «Camino a la meta» de la franja (`TiempoDelTurno v2="celda"`) lee `cascadaMeta.cascada.linea`, la misma cascada del tablero. Título «Dónde se fueron las piezas», subtítulo «a la meta de Shoplogix · {duración} de producción», cifra «pz bajo la meta · hizo X de Y», barra sobre `podia` (Hechas, Detenciones, Micro, Carros/Silletas vacíos, Perilla; sin «Por ritmo» ni «Por jugar») y la leyenda con esos mismos cinco. La capa ampliada abre con `CascadaMetaV2` (sin su título, `enCapa`) y debajo el detalle de detenciones con hora, duración y notas; en ese detalle no quedan piezas de la resta vieja (sale el tiempo). Sin `cascadaMeta` o con `podia` 0, la celda es la de siempre. No se tocó `cascadaPerilla.ts` ni la vista clásica.

- Archivos: `PublicShiftMonitorPage.tsx` (cascada a la celda y la capa), `MonitorShiftParts.tsx` (celda con cascada, ampliado sin piezas, `sinPiezas` en grupos y filas), `CascadaMetaV2.tsx` (`enCapa`), `cascadaTurno.ts` (`horasTxt` movido aquí para no añadir un aviso de Fast Refresh), `monitorGlass.css` (dos columnas para cinco cifras), `__tests__/CeldaCascada.test.tsx` (nuevo, 14 pruebas); versión 4.16.0 (package.json, version.ts, version.json, VERSION.md, CHANGELOG).

- Verificación: tsc `apps/pwa` 0 errores; eslint `apps/pwa --max-warnings 30` 0 errores y 29 advertencias (la de `MonitorShiftParts.tsx:116`, `referenciaDe`, ya estaba en HEAD); vitest PWA completo 416 archivos, 5.522 ok, 8 omitidas, 0 fallas (monitor: 85 archivos, 1.562 ok antes de la prueba nueva); funciones 703/703; audit gráficos sin deuda nueva, piel sin crecer (7 chips = base), voseo 0, decimales 154 sin deuda nueva; rutas sin colisiones; contraste pizarra 266 pruebas, 0 fallan; `check-contrast.mjs` sale 0 con la falla DARK border/background 1,49:1 que ya se conoce; build OK (`stamp-build-info`: v4.16.0). Mutantes: vacíos con el valor de micro (4 pruebas caen) y quitar el guard del ampliado (1 prueba cae); ambos revertidos.

- Estado: EN REVISIÓN (commit local, sin push). Falta verificar en navegador: la celda con cinco cifras en 375, 768, 1280 y 1920 px (claro y oscuro), y que «Dónde se fueron las piezas» no repita el título dentro de la capa.

- Sigue: en vivo, la cascada se mide sobre tramos cerrados y puede ir atrás del contador de «Hechas» del pulso; decidir si la leyenda debe mostrar «0 pz» (hoy sí) o esconder los ceros. `Carros vacíos` puede no caber en la celda angosta: revisar con el verificador.

- Retro · funcionó: la cascada ya existía en `cascadaMeta`; la celda solo cambió de fuente (cero cambios al cálculo).

- Retro · costó de más: 3 idas por el entorno del worktree (los tres enlaces de `node_modules` apuntaban a una ruta mal formada, y `functions/node_modules` no existía); un guard CRLF bloqueó `sed -i`; una aserción mía usaba «Por ritmo» donde el ampliado dice «Ritmo».

- Retro · regla: en un worktree nuevo, `ls -la node_modules` y `ls functions/node_modules` antes de correr CI; en archivos CRLF, Edit y no `sed -i`.



## 2026-11-04 · Claude · Monitor: el tablero pasa a la cascada a la meta y 6 arreglos de la revisión en producción (v4.15.0)

- Hecho: «Más del turno» del tablero v2 deja la cascada vieja (capacidad al set point) y pinta la cascada a la meta (`cascadaPorMeta`) con «Ver detalle» por causa, Baader y hora (`cascadaMetaDetalle.ts`, reparte el total de cada escalón; `CascadaMetaV2.tsx`). Sin serie por minuto queda la vieja como respaldo. Mockup aprobado (Etapa 2 de 3, opción A con pestañas; prueba de 5 s 3/3 con 4/4). Además: `esProgramada` con la regla del servidor (`esParoPlanificado`: espacios colapsados y substring), «faltó para llegar a la perilla» = vacíos de la cascada, `conPerilla` en `BaaderCascada`, `etiquetaVista` en `cascadaPerilla.ts`, textos de una máquina en la franja de Filete, ⓘ del set point con `BotonInfo`, vocabulario («Detención programada», «detenida», «microdetenciones», `nombreCausa` en «Imputado») y el patrón de `vocabulario.ts` que ahora atrapa «parado», «microparada» y «paró», tiempo del turno con rango y «Detención programada, toda la línea».

- Archivos: `cascadaPerilla.ts`, `cascadaMetaDetalle.ts` (nuevo), `CascadaMetaV2.tsx` (nuevo), `MonitorV2.tsx`, `PublicShiftMonitorPage.tsx`, `CascadaTurnoCard.tsx`, `FilaRendimientoPerilla.tsx`, `GraficoRitmoVivo.tsx`, `textosCausas.ts`, `CascadaTurnoAnterior.tsx`, `MonitorShiftParts.tsx`, `shoplogixColors.ts` y sus pruebas; versión 4.15.0.

- Verificación: tsc 0 → 0; vitest monitor+grader+services 4136 → 4185 ok (+49), 1 omitida; eslint sin errores nuevos; audit-piel sin crecer. 12 mutantes atrapados (reparto sin `repartir`, dueño por bucket, vacíos sin `ANDANDO_MIN_S`, tablero sin `cascadaMeta`, programada sin colapsar espacios, rendimiento con la base vieja, pie sin `conPerilla`, textos de una máquina, «Parada programada», patrón viejo, subtítulo sin rango, rótulo viejo). Banco: tarjeta real a 375/1280 en claro y oscuro sin desborde ni texto < 11 px.

- Estado: EN REVISIÓN (PR).

- Sigue: «barras hasta 15:29» de la franja no se reproduce con la serie real (corta en 15:00); revisar la cinta compacta si vuelve a verse. Fuera del monitor quedan «paró» (`SensorStopsCausePanel.tsx:270`) y «Upstream parado» (`ShiftTimelineView.tsx:1273`). `esProgramada` y `esParoPlanificado` son dos copias sin prueba que las compare. `PlantKPIBoard` sigue sin enchufar.

- Retro · funcionó: el prototipo en el banco con componentes reales fue mockup y spec a la vez; la prueba de 5 s cazó el «681 no calza con 342» antes del OK.

- Retro · costó de más: 2 de 4 pasadas de Haiku no commitearon o firmaron con otro modelo aunque el encargo lo autorizaba; 1 premisa falsa del encargo (CRLF: el repo tiene `autocrlf=true`).

- Retro · regla: en el encargo, «el commit es parte de tu trabajo» y el trailer exacto; antes de exigir CRLF, mirar `git ls-files --eol`.



## 2026-11-04 · Claude · Monitor: motivo de la perilla («por el Knuro») en la franja y la cascada (v4.14.0)

- Hecho: quien anota la perilla de una Baader puede dejar un motivo corto (máx. 60 caracteres), p. ej. «por el Knuro» para la Ev 1 en 17 aunque su meta sea 18. Se guarda dentro de `monitorPerillas` y `monitorPerillasHistorial`; el servidor lo publica solo si hay texto. La franja lo muestra tras «anotada dd-mm» y la cascada en el escalón «Perilla más lenta que la meta» («17 en vez de 18 · motivo»). Es el motivo de la perilla vigente al final del turno. No cambia ninguna cifra: solo anota el motivo.

- Archivos: `perilla.ts` (`PerillaPublica.motivo`); `pinShiftEnd.ts` (`setMonitorPerilla`, `normMotivoPerilla`); `functions/publicMonitor.js` (`normPerilla`); `publicShiftMonitor.service.ts` (tipo); `EditorPerilla.tsx` (campo, precarga, Guardar con cambio solo de motivo); `MonitorV2.tsx` (franja); `cascadaPerilla.ts` (`motivo` por Baader, fuera del spec: sin él la tarjeta no tiene el dato); `CascadaTurnoCard.tsx` (detalle del escalón); pruebas `editorPerilla`, `franjaPerilla`, `CascadaTurnoCard`, `cascadaPerilla`, `pinShiftEndMotivo.test.ts` (nuevo) y `functions/__tests__/publicMonitorPerillas.test.js`; versión 4.14.0 (package.json, version.ts, version.json, VERSION.md, CHANGELOG).

- Verificación: tsc 0 → 0; eslint 0 errores y 29 avisos → 0 errores y 29 avisos (tope 30); vitest `src/pages/monitor src/services` 270 archivos, 3865 ok → 271 archivos, 3884 ok (+19), 1 omitida; functions `node --test` 669 ok → 675 ok (+6); audit-piel sin crecer (emojis 26, color crudo 224, radios 35, cajas 0, chips 7); release:pwa:verify 4.14.0 sincronizada. Mutante: la cascada ignora el motivo → rompe 2 de las 12 pruebas de `CascadaTurnoCard`; restaurado y en verde. El motivo va dentro de `monitorPerillas`, así que la regla de Firestore (`affectedKeys`, solo admin) no cambia.

- Estado: EN REVISIÓN (commits locales en `feat/perilla-motivo`, sin push ni PR). Falta verificar en navegador: la franja y la cascada con motivo, y el campo del editor a 375 px y en PC, en claro y oscuro (lo hace `verificador-web`).

- Sigue: (1) el historial del editor no muestra el motivo de cada anotación; hoy solo se ve en la franja y en la cascada. (2) En la vista de línea, la cascada une las Baader con el mismo « · » que la lista: «Ev 1 17 en vez de 18 · motivo · Ev 2 …». Decidir si el motivo va entre paréntesis. (3) Anotar un motivo a una perilla vigente la re-fecha a hoy («anotada» cambia), igual que cualquier anotación; la vara no cambia.

- Retro · funcionó: el patrón de la perilla ya tenía todos los puntos (documento, `normPerilla`, `perillaVigenteEn`); el motivo fue un dato más, sin tocar reglas ni esquema.

- Retro · costó de más: 1 Edit fallido (un comentario que no coincidía) y 1 corrida de `tsc` roja (`null` contra `string` en `PerillaPublica`). Se cambió la representación de «sin motivo» a cadena vacía.

- Retro · regla: en un `setDoc` con `merge`, un campo opcional que puede borrarse se escribe siempre (vacío), nunca se omite: si no, el valor anterior sobrevive. Y un tipo que cruza a la vista pública no admite `null`.



## 2026-11-04 · Claude · Monitor: correcciones de la revisión en producción de v4.13.0 (sigue en v4.14.0)

- Hecho (commits locales en `feat/perilla-motivo`, sin push): `69c4747a` cascada (Baader sin meta fuera de la línea con nota y vista de aviso; tiempo del turno cortado en `plannedEnd`/cierre con `minutosDelTurno`; «Al rendimiento» y dueños en la línea; motivo entre paréntesis en Línea). `034aa5a7` Filete y pie (silletas o carros según la máquina; «la máquina» y sin selector con una sola; Y del pie desde `cascadaPorMeta`; «Bajo U» completo; `tonoVara` y `pctARitmoFila` sin vara dan «—»; «se detuvieron», «casi detenida»; motivos sin « - Paro»).

- Cifras antes → después: Línea con Ev 1 en meta 0: hizo 16.283 → 10.391 y podía 19.692 → 12.578 (Ev 1 con 5.892 y 7.114 fuera); el cuadre de la línea da exacto (antes no cuadraba). Pruebas monitor+services+grader: 288 archivos y 4.114 ok → 289 y 4.136 ok. Suite completa: 411 archivos, 5.436 ok, 8 omitidas (sin línea base previa). Functions: 675 → 675 ok. eslint: 29 avisos → 29 (0 errores). tsc: 0 → 0. audit-piel: sin deuda nueva. audit-voseo: sin hallazgos. release: 4.14.0 sincronizada.

- Mutantes: M1 (la Baader sin meta vuelve a la línea) → 5 pruebas rojas; M2 (sin tope de fin de turno) → 5 pruebas rojas. Revertidos y verificados.

- No hecho / pendiente de decisión: (a) arreglo 9 (tablero v2 con la cascada nueva): «Ver detalle» depende de `CascadaV2` y `cascadaDetalle` (`DetalleFila`); reemplazar la tarjeta exige diseñar el detalle dentro de la nueva. Va con mockup antes. (b) «Otra Baader paró» pasó a «Otra Baader se detuvo» (decisión del usuario, 04-11; commit `30947785`). (c) «alguna Baader detenida» (v4.8.0) y «La cifra de cada Baader» (v4.11.0) no son de A2 ni B: no se tocaron. (d) «parado» (cascada anterior) no está en la lista: sin cambio. (e) «Detencion» pelada sigue sin motivo (`motivoLegible` → null, fijado por prueba).

- Estado: EN REVISIÓN. Falta verificar en navegador (`verificador-web`): tablero y cascada a 375 px y en PC, claro y oscuro; Filete con silletas.

- Retro · funcionó: probar la lógica pura antes de la UI; el mismo bug de la Ev 1 explicaba el punto 4 (la fila de rendimiento y de dueños se ocultaba).

- Retro · costó de más: un conflicto de vocabulario (ROTULO «Otra Baader paró») que solo apareció al buscar pruebas; y una reindentación del JSX envuelto.

- Retro · regla: antes de cambiar un texto visible, grep en pruebas y en comentarios que registren una decisión («lo eligió el usuario»); si la hay, preguntar antes.



## 2026-11-04 · Claude · Monitor: cascada a la meta con la perilla y dueños, Fase B-2 (v4.13.0)

- Hecho: «Dónde se fueron las piezas» muestra la cascada a la meta de Shoplogix con la perilla (`cascadaPerilla.ts`), con selector Línea | Ev 1 | Ev 2 | Ev 3, cuadre y línea de dueños por vista. La página la conecta con la serie por minuto, las paradas de tramos cerrados y `live.perillas`. A2: «Sin la detención programada» usa el mismo conjunto que la cascada.

- Archivos: `cascadaPerilla.ts` (dueños, `esAguasArriba`, `esProgramada`, piezas, vara); `CascadaTurnoCard.tsx`; `PublicShiftMonitorPage.tsx` (~l. 6074 y 7535); `DesglosePiezas.tsx`; `FilaRendimientoPerilla.tsx` (nuevo) y `PlantKPIBoard.tsx` (prop `rendimientoPerilla`, sin conectar); pruebas `cascadaPerilla.test.ts` y `CascadaTurnoCard.test.tsx`; versión 4.13.0 (package.json, version.ts, version.json, VERSION.md, CHANGELOG).

- Verificación: tsc 0 → 0; eslint 0 errores y 1 aviso → 0 errores y 1 aviso (MonitorShiftParts, previo); vitest `src/pages/monitor src/components/grader src/services` 286 archivos, 4074 ok → 287, 4085 ok (+11), 1 omitida; audit-piel sin crecer; release:pwa:verify 4.13.0 sincronizada. Mutante del selector (la línea de dueños no cambia con Ev 1) rompe 3 pruebas.

- Estado: EN REVISIÓN (commits locales en `feat/perilla-b-oee`, sin push ni PR). Falta verificar en navegador la tarjeta en 375 px y en PC, claro y oscuro: lo hace `verificador-web`. La fila de rendimiento no se pinta hasta que el tablero reciba serie y perillas.

- Corrección B-2 (fix, mismo bloque): aguas arriba = solo MMPP, abastecimiento, acopio, bombeo y ducto (`esAguasArriba`); la fila «Al rendimiento le faltan» va arriba de los escalones y cambia con el selector; sin serie por minuto vuelve la cascada anterior (`CascadaTurnoAnterior`, `TarjetaCascada`); rótulo «Carros vacíos»; «Ver detalle» no pone la limpieza de ducto en programadas (`tipoParaDesglose`). Sin subir versión. Cifras: vitest 287 archivos, 4095 ok, 1 omitida.

- Sigue: (1) «Ver detalle» de la cascada sigue leyendo la cascada vieja (`cascadaTurno`). (2) Falta el dato «de cada 100 vacíos» en la cascada nueva (estaba en la vieja). (3) La fila de rendimiento de `PlantKPIBoard` sigue sin enchufar (prop opcional).

- Retro · funcionó: el núcleo de B-1 ya cuadraba, así que los dueños se sumaron sin tocar cifras (las pruebas B-1 siguieron verdes). El selector se probó con un mutante que rompe 3 pruebas.

- Retro · costó de más: un error de forma del `PerillasDeLinea` inventado y un `Edit` de cabecera que no coincidió; se corrigieron leyendo el fixture real y el archivo, no reintentando a ciegas.

- Retro · regla: antes de escribir un fixture, copiar la forma de una prueba que ya pasa (`PERILLAS_17_16_16`); y los nombres de Baader salen de `live.machines`, no de la serie por minuto.



## 2026-11-04 · Claude · Monitor: desglose de la perilla y control del umbral «a ritmo», A2-2 (v4.12.0)

- Hecho: la franja «El turno completo» muestra el desglose de cada Baader y de la línea (A2-2a). El admin elige el modo del umbral «a ritmo» (A2-2b): tarjeta «Minutos a ritmo de la línea» con Calibrado | Óptimo, efecto por Baader con cada modo, Guardar apagado sin cambio y quién/cuándo lo anotó. Los globos ⓘ se abren solo con clic o toque (antes el puntero encima los abría y movía el contenido). Una causa que la taxonomía no conoce sale en minúsculas y con tilde («micro detención»), sin « - Paro» (`nombreCausa`). Guardar de la perilla usa `text-brand-foreground`.

- Archivos: `pages/monitor/EditorUmbral.tsx` (nuevo); `MonitorV2.tsx` (`efectoDeModos`, «Cambiar» en la cabecera, tarjeta); `desgloseVista.ts` (`useGlobo` sin hover, `nombreCausa` con tildes); `GlobosFranja.tsx` (doc); `EditorPerilla.tsx`; `RitmoVivoV2.tsx` y `PublicShiftMonitorPage.tsx` (prop `umbralEditor`); pruebas `__tests__/editorUmbral.test.tsx` (nuevo), `__tests__/desgloseVista.test.ts` (nuevo), `franjaPerilla.test.tsx` (hover) y `desglosePiezas.test.tsx` (causa sin taxonomía); versión 4.12.0 (`apps/pwa/package.json`, `version.ts`, `version.json`, `VERSION.md`, `CHANGELOG.md`). Banco SIN commit: `src/__banco_perilla__/Banco.tsx` y su stub de `pinShiftEnd`.

- Verificación, antes → después: tsc 0 → 0; eslint 0 errores y 1 aviso → 0 errores y el mismo aviso (MonitorShiftParts, previo); vitest `src/pages/monitor` 77 archivos, 1404 ok, 1 omitida → 79 archivos, 1425 ok (+21), 1 omitida, 0 fallas; audit-piel OK sin crecer → OK; `release:pwa:verify` falla (sin `## [4.11.0]` en CHANGELOG, ya fallaba) → OK 4.12.0. Mutante: Guardar habilitado sin cambio → falla 1 prueba («Guardar queda apagado sin cambio…»); revertido y confirmado con `cmp`.

- Estado: EN REVISIÓN (commit local en `feat/perilla-a2-desglose`, sin push ni PR). Falta verificar en navegador el banco (secciones 2b y 2c, claro y oscuro): lo hace `verificador-web`.

- Sigue: (1) CHANGELOG no tiene encabezado de 4.11.0 (ni de 4.1 a 4.10); el verify solo mira la versión actual. (2) `useGlobo` ya no usa hooks: renombrarlo a `propsGlobo` cuando se toque. (3) Foto de la pantalla de la Ev 1 al final de un turno, para contrastar el 91 % del pie de carros.

- Retro · funcionó: el mutante de Guardar cayó en una sola prueba y con el nombre del caso; el helper de causas tiene su prueba con las cifras escritas a mano.

- Retro · costó de más: una corrida extra por una prueba vieja de `desglosePiezas` que fijaba el «tal cual» de la causa (el desvío que se corrige). El stub del banco no exportaba las dos funciones nuevas; se vio al leerlo, no con una corrida.

- Retro · regla: al cambiar la semántica de un helper, buscar primero sus pruebas con grep; los stubs del banco se revisan contra los exports que importa el monitor.



## 2026-11-04 · Claude · Monitor: la perilla de cada Baader pasa a ser la vara, fase A (v4.11.0)

- Fase A completa, en 13 commits de `feat/monitor-perilla`:

  - perilla por máquina, con fecha en hora de planta, historial y regla de solo admin, probada con el emulador;

  - transporte al monitor público por `loadPlannedShift`, sin el nombre de quien anotó;

  - vara por minuto en «Ritmo en vivo»;

  - «a ritmo» = la perilla completa cuando hay perilla, y 75 % de Shoplogix sin ella;

  - franja con «carros con pieza» y «minutos a ritmo»;

  - editor para admin;

  - panel de 15 min con promedio;

  - etiquetas de vara.

- Lo decidió el usuario en los cuestionarios del 04-11 (Etapas 1 y 2 de 3). El mockup pasó la prueba de 5 s con 3 de 3 lectores.

- El Duelo, la cascada, el OEE y los KPI no cambian; van en la fase B. Al mergear se despliegan las reglas de Firestore y las functions.

- Detalle de la última pasada (A-2b):

- Hecho: el gráfico de la tarjeta pone la vara bajo cada Baader («perilla 17»; sin perilla, «Shoplogix 16» en el tono de atento). El panel «Carros con pieza, por máquina · últimos 15 minutos» muestra el promedio de la ventana (Σ piezas ÷ Σ vara × fracción andando, con la regla de `vaciosTurnoDe`), la raya en el umbral entero («17 o más», «12 o más») y la vara bajo la cifra. `aWallClockMs` y `desdePerilla` pasan a `lib/horaDePlanta.ts`, así services ya no importa de pages. Quién anotó: el historial muestra lo que va antes de «@» y la página guarda el nombre visible.

- Archivos: `lib/horaDePlanta.ts` (nuevo); `pages/monitor/` (`ritmoVivo.ts`, `perilla.ts`, `contadorCrudo.ts`, `GraficoRitmoVivo.tsx`, `RitmoVivoV2.tsx`, `EditorPerilla.tsx`); `services/shoplogix/pinShiftEnd.ts`; `PublicShiftMonitorPage.tsx` (una línea: `por`); `functions/lib/dueloNucleo.cjs` regenerado (sin cambio de lógica); pruebas en `__tests__/` (ritmoVivo, perilla, editorPerilla, GraficoRitmoVivo, nueva `RitmoVivoPanel15min`); versión 4.11.0 (`package.json`, `version.ts`, `version.json`, `VERSION.md`).

- Verificación: antes, tsc 0; eslint 29 (0 errores); vitest 402 archivos, 5253 ok, 8 omitidas; functions 664/664; vite build 0. Después, tsc 0; eslint 29 (0 errores); vitest 403 archivos, 5267 ok, 8 omitidas, 0 fallas; functions 664/664; vite build 0; el `.cjs` regenerado coincide con el commiteado. Mutantes, restaurados y confirmados con `cmp`: promedio = último minuto, 3 de 3 pruebas nuevas de ritmoVivo fallan; `quienAnoto` con el correo entero, 4 pruebas en 2 archivos; cifra del panel = último minuto, falla la prueba de render. Banco: texto leído por DevTools en Edge headless, 0 errores de página; medido, «Shoplogix 16» mide 72,6 px en la columna de 62 px de la tarjeta (sobresale 10,6 px sin cortarse).

- Banco de vista previa, SIN commit (untracked): `apps/pwa/banco-perilla.html`, `apps/pwa/vite.banco.config.ts` y `apps/pwa/src/__banco_perilla__/`. Datos de prueba con semilla; stubs de `pinShiftEnd`, `authStore` y `services/firebase`. Se corre con `npx vite --config vite.banco.config.ts --port 5187 --strictPort` y se abre `/banco-perilla.html`.

- Verificación visual con el banco (Chromium, 1280 y 390 px). Commits de esa verificación: `4f0300f6` (la señal cita la cifra del panel), `0ae361f5` (botones − y + de 44 px) y `84117aec` (leyenda con la regla real, rótulo «N o más» al inicio de la raya, carril para «Shoplogix 16»).

- Último ajuste, SIN commit todavía: la columna derecha de la tarjeta toma la cifra del panel (`llenadoDelPanel`, promedio de 15 min con `carrosVentana`). Antes, Ev 1 decía 88 % y el panel 93 %; ahora los dos dicen 93 % en claro y en oscuro (1280 px). El rótulo «N o más» va encima de la línea de datos, con halo de 3 px del color de la tarjeta (`--card`), en claro y en oscuro. El banco usa la misma función que la página.

- Pruebas, antes → después: tsc 0 → 0; eslint 29 avisos y 0 errores → 29 (los mismos archivos); vitest 403 archivos, 5270 ok → 403 archivos, 5272 ok (+2: tarjeta igual al panel y rótulo encima de la línea), 8 omitidas, 0 fallas; vite build 0 → 0. Mutación: con la cifra del último minuto, falla la prueba de la tarjeta.

- Capturas (4 PNG, en la carpeta de verificación de la sesión, sin versionar): franja con editor a 390 claro, franja a 390 oscuro, tarjeta y panel a 1280 y a 390. Cifras medidas en el DOM, no a ojo.

- Pendiente, no hecho: a 390 px la tarjeta no dibuja la columna derecha (la igualdad se midió a 1280 px). Si una Baader no tiene cifra del panel, la columna cae a «% a ritmo» del turno completo, que es otra medida. La página pasa `ritmoAnduvo`: si trae la Baader, la columna dice «anduvo a X pz/min», y el banco no lo pasa. Los nombres `ultimo` y `ultimoLlenado` ya no son el último minuto; renombrarlos es otra tarea.

- Retro · funcionó: el «antes» y el «después» salen del DOM del banco (88 → 93 %, igual al panel); la mutación comprobó que la prueba de la tarjeta falla con la cifra del último minuto.

- Retro · costó de más: dos corridas de medición perdidas por esperar «% carros» a 390 px, donde esa columna no se dibuja; y dos archivos quedaron con LF tras editar (corregido a CRLF, sin cambios de contenido).

- Retro · regla: tras cada edición, los CR deben igualar a las líneas en cada archivo tocado (`tr -cd '\r' | wc -c` contra `wc -l`); y el banco llama a la misma función que la página (`llenadoDelPanel`), nunca a una copia.

- Estado: EN REVISIÓN (PR por abrir; el merge espera el OK del usuario).

- Sigue: (1) La ventana son los 14 minutos cerrados que dibuja la franja; el minuto en curso no entra. Si se quieren 15 cerrados, `MINUTOS_CERRADOS` cambia la tarjeta. (2) Las señales («Llenado parejo… %») siguen con los últimos 3 minutos. (3) «Shoplogix 16» sobresale 10,6 px en la tarjeta: revisar en navegador real. (4) `CHANGELOG.md` no tiene 4.1 a 4.10, así que `verify-pwa-release-sync` ya fallaba. (5) Set point, cuota y `pinShiftEnd` siguen guardando `usuarioActual.email` en `por`.



## 2026-11-04 · Claude · Monitor: «detención» y «referencia» en la tarjeta de fallas que vuelven (v4.10.1, PR #1379)

- Hecho: la tarjeta T6 de Análisis › Lo que se repite («¿Las reparaciones aguantan o la falla vuelve?») y su detalle ya no dicen «paro» ni «azar», prohibidas en `__tests__/vocabulario.ts`. «Cómo se cuenta» dice «Falla: detención de equipos de 2 min o más…», «Detenciones de la misma causa a menos de 12 min son una sola falla» y «Referencia: cuántas veces aparecería la causa en las 8 h siguientes a un momento cualquiera de operación». La tarjeta dice «referencia ≈ N %», cada causa del detalle «· referencia N %» y el enlace «Ver detalle · por causa, contra la referencia» (31 caracteres: tres rótulos del mismo bloque ya miden 32 a 37). Sin cambios de lógica: el campo `azar` del contrato con el backend conserva su nombre.

- Archivos: `pages/monitor/AnalisisV2.tsx` (4 textos); `__tests__/FallaRepetidaMonitor.test.tsx` (la prueba del detalle espera «referencia 7 %» y una nueva pasa la tarjeta y el detalle por PROHIBIDAS, con las cifras reales de Chonchi); versión 4.10.1.

- Verificación: CI local: rutas ok; tsc 0; eslint 29 avisos (tope 30); vitest 5184 ok (8 omitidos); functions ok; los 4 audits y el build ok. Rotura a propósito: con el `AnalisisV2.tsx` de main fallan las 2 pruebas de T6. Navegador, monitor público de Eviscerado con datos reales: la tarjeta y el detalle no casan con PROHIBIDAS, «referencia ≈ 5 %», 10 causas con «· referencia N %» y las tres frases de «Cómo se cuenta»; a 390 px el «Ver detalle» de T6 queda en una línea (44 px) y la tarjeta no desborda (357 = 357).

- Estado: EN REVISIÓN (PR abierto; el merge espera el OK del usuario).

- Sigue: `CHANGELOG.md` no tiene las versiones 4.1 a 4.10, así que `scripts/verify-pwa-release-sync.mjs` ya fallaba en main (no corre en CI).



## 2026-11-03 · Claude · Monitor: «Cerca:» en el globo de la micro y KPI de fallas repetidas de Mantención (v4.10.0, PR #1378)

- Hecho: etapa 2 de 3 del estudio de imputaciones del 03-11 (§8), con lo aprobado por cuestionario y los ajustes de la prueba de 5 s. (1) El globo de la micro dice «Cerca: Falta MMPP en Ev 3, a las 15:13 (3 min después)»: la detención no programada con motivo de hoja más cercana, de cualquier Baader, a 5 min o menos; no sale si la causa v3 ya la nombra; es un hecho, nunca una causa. «Sin contexto» pasa a «los datos aún no muestran su causa». (2) El ⓘ del resumen termina con «Cerca: 41 de 70 micro tienen una detención anotada…». (3) Análisis › Lo que se repite: «¿Tras una falla de máquina (Mantención), viene otra antes de 2 h?», últimas 4 semanas cerradas contra las 4 anteriores, raya = promedio de ~9 meses, barras neutras y detalle semana a semana; el cron `recalcularFallaRepetida` agrega la serie semanal (`semanas`) sin lecturas extra y `buildFallaRepetida` la publica.

- Archivos: `pages/monitor/microCausa.ts`, `textosCausas.ts`, `GraficoRitmoVivo.tsx`, `ResumenCausas.tsx`, `monitorGlass.css`, `AnalisisV2.tsx`, `fallasRepetidasKpi.ts` (nuevo), `services/shoplogix/publicShiftMonitor.service.ts`; `functions/shoplogix/fallaRepetida.js`, `functions/publicMonitor.js`, `functions/index.js`; pruebas nuevas (`cerca*.test`, `fallasRepetidasKpi.test`) y 2 fixtures reales (`chonchi_0211_turno2_cierre.json`, `fallas_mantencion_semanas_2026-11-02.json`); versión 4.10.0.

- Verificación: CI local completo: rutas ok; tsc 0; eslint 29 avisos (tope 30); vitest 5183 ok (8 omitidos); functions 660 de 660; los 4 audits y el build ok. Golden del KPI: Chonchi 9 % (4 de 44) contra 37 % (13 de 35), promedio 26 % (52 de 200, solo semanas cerradas); Yal 24 % (11 de 46) contra 7 % (2 de 30), 16 %. La función del backend sobre el volcado de solo lectura del 02-11 da la misma serie que la referencia del estudio en Chonchi, Yal y Filete. «Cerca» al cierre de Chonchi 02-11 T2: 41 de 70 (el golden decía 42: «Limpieza de Ducto» no tiene hoja). Rotura a propósito: detectada en los tres bloques. Navegador, con un banco temporal de datos reales (no va en el PR): 390 y 1280 px, claro y oscuro; contraste del texto «Cerca» 12,5 a 16,9:1; toque en WebKit emulado.

- Estado: EN REVISIÓN (PR abierto; el merge, etapa 3, espera el OK del usuario). El merge despliega `functions/`; la tarjeta del KPI aparece después de la corrida del cron de las 05:45.

- Sigue: el KPI y la tarjeta mensual de arriba cuentan la falla distinto (el KPI incluye ajuste de mantenimiento y contratistas, más de 5 min y 2 h de reloj): decidir si se alinean. Fuera de este PR: la tarjeta mensual todavía dice «paro» y «azar»; el detalle del globo y el ⓘ usan 12 px, fuera de la escala de roles (caption 11, footnote 13).



## 2026-11-03 · Claude · Monitor: causas v3 de las micro en «Ritmo en vivo» (v4.9.0, PR #1377)

- Hecho: cada micro se clasifica con las causas v3 del estudio del 02-11 (9 meses de Shoplogix, solo lectura): Arranque (desde que esa Baader empieza a producir), «Otra Baader paró» (a la vez ±15 s, en cadena 22,5–52,5 s o detención previa 22,5 s–2 min), «Al volver de una detención» («en observación» en Chonchi y Filete) y Sin contexto. «Ritmo bajo» sale: viene del atraso con que Shoplogix anota la micro. El resumen del turno dice cuántas micro tienen causa probable (calibración de 8 semanas al 02-11 en `causasCalibracion.ts`; una barra: probable sólido, posible rayado). El globo lleva encabezado, el hecho y la tabla, y el resto va bajo «Ver detalle». Las micro de 0 s se cuentan aparte («Shoplogix anotó 205 micro: estas 70 y 135 de 0 s»).

- Archivos: `pages/monitor/microCausa.ts`, `GraficoRitmoVivo.tsx`, `GloboMinuto.tsx`, `monitorGlass.css`, `textosCausas.ts`, `causasCalibracion.ts`, `bordeLibre.ts` y `ResumenCausas.tsx` (los cuatro últimos, nuevos) + tests y fixtures de 10 turnos validados; versión 4.9.0.

- Verificación: CI local completo: tsc 0; eslint 29 avisos (tope 30); vitest 5128 ok (8 omitidos); functions 647 de 647; los 4 audits y el build ok. Fidelidad: las 339 micro reales (Chonchi 262 + Filete 77) salen iguales al golden de `causas_v3.py` en causa, forma y modo, con 0 diferencias. Rotura a propósito: se detectaron los 5 mutantes del spec y los 19 de las correcciones. Navegador: 1366 oscuro y 375 claro, Chromium y WebKit con toque. Prueba de 5 s con 8 lectores: total y causa probable, 8 de 8.

- Estado: EN REVISIÓN (PR abierto; el merge espera el OK del usuario).

- Sigue: probar en un iPhone real (solo se vio WebKit emulado); «en cadena» y Yal no se vieron en pantalla; el texto de las micro de 0 s no se probó de nuevo con lectores. Fuera de este PR: la línea «Anduvo a Ev 1 15,5 de 18…», el rojo de «Al volver de una detención» (3 de 8 lo leyeron como alarma) y las marcas sin foco de teclado.



## 2026-11-02 · Claude · Monitor: el minuto por dentro en «Ritmo en vivo» y «Línea común» al segundo (v4.8.0, PR #1376)

- Hecho: al acercar «Ritmo en vivo» (12 px por minuto o más), cada parada se dibuja al segundo. El globo del minuto lista cada parada con su hora y su duración exacta, y reparte lo que faltó «por detención · por micro · por ritmo bajo» (calculado con el esperado por segundo detenido). La columna derecha cuenta solo detenciones. Una sola regla del segundo (inicio al segundo, fin = inicio + duración): Chonchi 02-11 da 5 detenciones. «Línea común» compara los inicios al segundo: Chonchi, 5 turnos = 26/59/3/34/140 (al milisegundo eran 52 y 147). En el celular el globo del minuto se trae a la vista al abrirlo; antes quedaba fuera de la pantalla, y ya pasaba en main.

- Archivos: `pages/monitor/minutoPorDentro.ts` y `GloboMinuto.tsx` (nuevos), `GraficoRitmoVivo.tsx`, `ejeTurno.ts`, `ritmoVivo.ts`, `microCausa.ts`, `monitorGlass.css`, `scripts/check-contrast-pizarra.mjs` (+ tests y fixtures), versión 4.8.0.

- Verificación: tsc 0; eslint 29 avisos (tope 30); vitest 5041 ok (8 omitidos); audits ok; contraste 266 pares, 0 fallan; build ok. Fidelidad: 724 minutos reales del 02-11 con 0 diferencias contra un script aparte; reparto de causas igual al del script de la validación, turno por turno. Navegador: 1366 oscuro y 375 claro, Chromium y WebKit con toque.

- Estado: HECHO (mergeado el 02-11-2026 como 7766340).

- Sigue: probar en un iPhone real (toque en el zoom «Turno», rendimiento a «15 min»); el PR 3 (reclasificación sugerida de cada micro y del total del turno).



## 2026-11-02 · Claude · Monitor: globo de la micro por Baader y reglas «Línea común» y «Ritmo bajo» (v4.7.0, PR #1375)

- Hecho: el globo de la micro pasa a una tabla por Baader con la causa y sus cifras. «Línea común» ahora es una micro o una detención no programada a ±15 s. «Ritmo bajo» reemplaza a «Carros vacíos»: micro a 15 s o más de su minuto, con el minuto anterior bajo el 75 % del ritmo propio. Además, el aviso «N de M micro», las definiciones en el ⓘ y el globo del celular dentro de la página, que ya no se cierra solo en WebKit.

- Archivos: `pages/monitor/microCausa.ts`, `GraficoRitmoVivo.tsx`, `globoPosicion.ts` (nuevo), `monitorGlass.css` (+ tests y fixtures de 8 turnos reales), versión 4.7.0.

- Verificación: tsc 0; eslint 29 avisos (tope 30); vitest 4995 ok (8 omitidos); audits ok; build ok. Fidelidad: 339 micro reales idénticas al script validado (Chonchi 262 = 26/52/3/34/147; Filete 77 = 9/0/6/0/62); en vivo, 70 globos con 0 diferencias.

- Estado: HECHO (merge con el OK del usuario, 02-11). Decidido: los nombres de las causas quedan; el ±15 s de «Línea común» se compara al segundo en el PR 2.

- Sigue: si «Planned Downtime» va en la taxonomía de programadas; probar en un iPhone real; el PR 2 (zoom «minuto por dentro», con el ±15 s al segundo) y el PR 3 (reclasificación sugerida).



## 2026-11-02 · Claude · Monitor: micro por Baader con causa probable (v4.6.0)

- Hecho: en «Ritmo en vivo» (Eviscerado y Filete), curva fina de pz/min de cada Baader contra su esperado, marca ▼ por micro con el color de su causa probable, carril «Micro» («N con hora · de M»), chips por causa más el aviso de que las micro de 0 s no llegan con hora, y globo con el ritmo del minuto anterior, el de la micro y el siguiente. La causa sale de `microCausa.ts` (pura, solo en pantalla, no guarda nada): arranque → línea común (±15 s) → tras detención (2 min) → carros vacíos (< 75 % el minuto anterior) → sin contexto. Umbrales del estudio de microdetenciones de Chonchi (ago-oct).

- Archivos: `pages/monitor/microCausa.ts` (+ test), `GraficoRitmoVivo.tsx`, `ejeTurno.ts`, `ritmoVivo.ts`, `monitorGlass.css`, `PublicShiftMonitorPage.tsx`.

- Verificación: tsc 0; eslint 29 (tope 30); vitest 4901 ok; audits ok; build ok. Playwright en el monitor público de Chonchi: en 1366 × 768 el gráfico entra entero (px 715) y el resumen de micro queda 31 px bajo el borde. La leyenda va en dos líneas al lado del título: con `ml-auto` la cabecera pasaba de 40 a 107 px. El test de alto de 1366 usa ahora las medidas reales (antes, las del mockup) y se rompió a propósito.

- Estado: HECHO (PR #1374, mergeado el 02-11 con el OK de merge)

- Sigue: las micro de 0 s (~60 %) no se ven porque `publicMonitor.js` descarta `durationSec <= 0`. Para confirmar la «línea común» hay que registrar en terreno 30-60 micro simultáneas.



## 2026-10-28 · Claude · Falla repetida (PR 2): cron + Monitor (serie y aviso)

- Hecho: cron diario `recalcularFallaRepetida` (05:45, chonchi/yal/filete, 300 días) → `shoplogixReincidencia/{planta}` con serie mensual (marca «pocos datos» < 30 fallas) y ranking de causas con su azar. El Monitor lo publica en `fallaRepetida` (+ avisos del turno en cada refresco). Análisis: tarjeta «¿Las reparaciones aguantan o la falla vuelve?» (2A) con meta 30 %. El turno: aviso «Falla que suele volver» 30 min tras soltar un paro de causa con tasa ≥ 30 % y ≥ 10 fallas (3A, sin botones: el Monitor es de solo lectura).

- Archivos: `functions/shoplogix/fallaRepetida.js` (+ test), `functions/index.js`, `functions/publicMonitor.js`, `publicShiftMonitor.service.ts`, `AnalisisV2.tsx` + css, `AvisoFallaRepetida.tsx`, `avisosVigentes.ts`, `PublicShiftMonitorPage.tsx`.

- Verificación: functions 645 ok; vitest 4655 ok; tsc 0; eslint 29 (tope 30); audit-piel igual. Módulo corrido sobre el volcado real: Chonchi ago 62 % de 170, sep 43 % de 47, oct 30 % de 76 = estudio. Preview con arnés temporal (no commiteado) en claro/oscuro/375 px.

- Estado: HECHO (mergeado 29-10, OK de Orel)

- Sigue: la tarjeta y el aviso aparecen después de la primera corrida del cron (05:45 del día siguiente al deploy) o de correrlo a mano. ≈ 6.000 lecturas/día entre las 3 plantas.



## 2026-10-28 · Claude · Falla repetida (PR 1): card en Análisis de Turno

- Hecho: estudio de factibilidad «predictiva por microdetenciones» (solo lectura): las micros no anticipan fallas con horas de aviso; la señal real es la reincidencia (misma causa, misma máquina, ≤ 8 h de operación: Motores 63 % vs 6 % al azar, Lógica 61 % vs 7 %). Plan en OneDrive `ARIA_MANTENIMIENTO_PLANTA/docs/PLAN_PREDICTIVA_MICRODETENCIONES.md`. Card `FallasRepetidasCard` (opción 1A del mockup) bajo Cascada + Imputación: máquina · causa · «N veces de M en el turno», mirando también el día previo.

- Archivos: `services/shoplogix/fallaRepetida.ts` (+ test), `hooks/useFallasRepetidas.ts`, `components/grader/FallasRepetidasCard.tsx`, `UpstreamMachinesPanel.tsx`.

- Verificación: tsc 0, eslint sin warnings nuevos, vitest 4661 ok, audit-piel igual. Helper corrido sobre el volcado real: Chonchi 07-08 T2 da Ev2·Lógica 5/5, Ev3·Lógica 5/5, Ev2·Motores 2/3, Ev3·Motores 2/2, Ev1·Motores 1/2 = estudio. Preview NO verificado: el worktree no tiene `.env.local` (no se copió el de producción).

- Estado: HECHO (mergeado 29-10, OK de Orel)

- Sigue: PR 2 = Cloud Function que precalcula la reincidencia por mes y por paro → serie en Período (2A) y aviso al cerrar paro en el Monitor (3A, umbral ≥ 30 %).



## 2026-10-27 · Claude · Informe de turno: correo HTML + PDF rehecho

- Hecho: `correoTurno.js` (correo de una columna: veredicto, 4 cifras, pérdida por dueño, fallas por máquina con «volvió a ritmo», cotejo con min de Mantención, lo abierto) reutilizando `construirDatosInforme`. PDF rehecho al estándar /sin-tics-visual con tildes: 5 láminas + anexo solo con varias máquinas. Sin envío de correo desde el servidor (decisión de Orel): callable `informeTurnoCorreo` (admin) + botones «Copiar correo» (portapapeles con formato) y «Descargar PDF» en el monitor; se manda desde el Outlook propio. Telegram igual.

- Corregido: `recuperacion` contaba la colación (Chonchi 21-10 T2: «Cintas 69 min» → 0); Mantención redondeada distinto en tabla y Telegram.

- Datos: «respuesta/MTTR» NO se pudo cruzar — `incidents` sin registros desde 2026-08-22.

- Verificación: node --test functions 624 ok (rotura a propósito detectada en 3 casos), tsc/eslint PWA 0, dry-run 12 turnos reales (Chonchi/Filete/Yal) sin observaciones.

- Estado: EN REVISIÓN (PR, sin mergear — aprueba Orel)

- Sigue: probar el pegado en Outlook real tras el deploy; `resumenLinea` cacheado difiere del recálculo en algunos turnos (Chonchi 26-10 T1), no investigado.



## 2026-10-25 · Claude · Análisis de turno: medir uso y simplificar pestañas

- Contexto medido: 0 acciones de usuario en el análisis de turno desde el 12-09 (Excel, gates, imputar); `moduloVistas` da 2 usuarios en toda la app con sesión; el monitor público de filete suma 14,4 h en 30 días. Panel visual de 8 personas (gemma4 local): falta la causa de los paros, sobra texto explicativo, Línea = Resumen sin Excel, Calidad vacía.

- Hecho (PR #1322, ya en main): `registrarVista` → colección `pantallaUsos` (usuario-pestaña-día, regla create-only; en dev no escribe). Reporte: `node scripts/uso-pantallas.cjs --dias 14`. Medición hasta el 08-11.

- Hecho (este PR): pestaña Línea retirada (su contenido va bajo Resumen; `?vista=linea` → resumen), Calidad oculta en turnos sin Excel, 11 textos visibles a una frase con el original en InfoTooltip.

- Verificación: tsc 0, eslint 0 errores, vitest grader 1171 ok, preview Chonchi con/sin Excel, móvil 375, claro/oscuro.

- Estado: HECHO

- Sigue: reporte de uso el 08-11 antes de recortar más; Yal/Filete con datos sin probar en preview; InfoTooltip mide 12 px (bajo 44 de toque, en toda la app); Atisbo en rama `feat/atisbo-banda-averia` esperando decidir si va al monitor.



## 2026-10-24 · cerrador-pr · Clon HMI GEA PowerPak (PR #1318)

- Hecho: simulador del HMI B&R de la GEA PowerPak 50520184, 35 pantallas, ayuda por parámetro (168 manual, 57 deducidas, 18 por confirmar), buscador, esquema de Producción. Ruta `/aprendizaje/hmi-gea`.

- Verificación: tsc 0, eslint 0 errores, vitest 4029 ok, dev server dentro del iframe.

- Estado: HECHO

- Sigue: fotos faltantes de pantallas; confirmar en terreno los 18 parámetros.



## 2026-10-21 · Claude · Repuestos: favoritos por equipo (se suman a los globales)

- Hecho: con un equipo seleccionado en el hub aparecen los chips «Favoritos (todos)» (el de siempre, renombrado) y «Favoritos de este equipo N» + uno por lista con nombre del equipo; tocar filtra la tabla. Cada fila trae un botón de lista (44 px) y el panel de detalle un ítem «Favorito de este equipo…»; ambos abren `FavoritosEquipoSheet` (marcar, poner en listas, crear lista). Los globales (`repuestoFavs`, `useRepuestoFavoritos`, listas globales) no cambian.

- Modelo: `user_preferences/{uid}.repuestoFavLists[equipKey] = {name, repuestoIds}[]` (el campo de 2540bad2). Clave de equipo = `selectedEquipMachineId` (id del nodo = `r.equipos[].machineId`); repuestos = `rowKeyDeRepuesto`. «Favoritos de este equipo» = unión de listas; la estrella del equipo escribe en la lista «Favoritos». Migración EN LECTURA de las listas viejas (`utils/repuestos/favoritosEquipo.ts`): `inv-<SAP>`→SAP, id estático `baader-142-…-<fab>`→`fab:<fab>` (puede calzar con más de un SAP), docId borrado se conserva sin calzar. No se borra nada; al primer cambio se guarda traducido solo esa clave.

- Datos: `scripts/favoritos-equipo-grader.js` (dry-run por defecto, `--write`, idempotente) agregó «Sensores» (3300103452, 3300133489, 3300133488) al nodo `uLtr5iGJPmaDgiODrdJv` (CONJ BALANZA ESTATICA "STATIC GRADER") del usuario sIXdQHw0q8aCxJk90WSeryszQoO2. `saveRepuestoFavLists` ahora hace merge profundo de esa clave (antes leía y reescribía todo el mapa).

- Archivos: hooks/repuestos/useRepuestoFavoritosEquipo.ts, utils/repuestos/favoritosEquipo.ts, components/repuestos/FavoritosEquipoSheet.tsx, RepuestosAreaHub.tsx, RepuestoDetailPanel.tsx, services/userPreferences.ts + 2 tests.

- Verificación: vitest, tsc, eslint; hoja revisada en PC claro y celular oscuro con un arnés aparte (la app exige login, no se pudo recorrer el hub real).

- Estado: EN REVISIÓN (PR feat/favoritos-por-equipo)

- Sigue: probar el hub real con sesión (chips con las listas de BAADER 142 y Grader).



## 2026-10-14 · Claude · Cierre de merges: repuestos con dibujo propio (#1274) y rutas de inspección R-MAN-CH-004 (#1178)

- Hecho: PR #1274 «feat(repuestos): cada máquina muestra su propio dibujo del manual», mergeado squash (commit c47a2fd2); build verde y deploy de la PWA completado OK. PR #1178 «Rutas de inspección: las 7 áreas del registro R-MAN-CH-004», rama actualizada contra main, build verde, mergeado squash (commit 70a47a7d); deploy de reglas Firestore (agrega `rutasInspeccion` y `recorridos`) y deploy de la PWA completados OK.

- Verificación: prod sirve `version.json` 4.2.0 con build del 2026-10-14.

- Estado: HECHO

- Sigue (PRs abiertos): #1272 falta prueba en terreno (Outlook PC + compartir con fotos desde celular; comparte `RepuestosAreaHub.tsx`); #1273 falta prueba en iPhone real; #1134 listo pero mueve números ya mostrados, avisar a gerencia antes de mergear; #1159 draft, NO mergear sin rol IAM.



## 2026-10-07 · Claude · HMI Knuro: ayuda de campos opción B (globo PC + lista y hoja celular)

- Hecho: globo anclado al campo en PC (≥768 px) y lista + hoja inferior en celular, con chip de origen (Manual · pág. N / Deducido / Sin dato) y Predeterminado → Actual. Íconos en los 178 campos (antes 30 sin ícono: 2ª columna de c1pr/c1p2/h2pr y vac-b-0..11). Fix: cambiar de preset ya no borra los íconos (applyPescRows tocaba textContent).

- Seguridad: el texto de los globos se sanea a lista blanca `<b> <i> <br>` sin atributos antes de cualquier innerHTML (globo, hoja, lista), también en la página pública sin login. El iframe solo acepta mensajes del padre same-origin.

- Decisión clave de edición: la clave vive en `hmi-knuro-config/tooltip-pwd`, que es de lectura pública, así que mandarla al iframe no protegía nada. Ahora HmiKnuroPage (tras AdminRoute; Firestore exige isSupervisor para escribir `hmi-knuro-tooltips`) manda `canEdit:true` en `hmi:init` y no la clave; se quitó `hmi:save-pwd`. La pública manda `readonly:true` y nunca recibió ni recibe clave. El iframe borra la copia que dejaban versiones anteriores en localStorage y ya no siembra `'admin'`. Standalone (abrir el .html directo, guarda solo en localStorage) pide definir una clave la primera vez.

- Archivos: apps/pwa/public/hmi-knuro-embed.html, pages/HmiKnuroPage.tsx, pages/HmiKnuroPublicPage.tsx.

- Verificación: tsc 0, eslint 0 en los .tsx, vite build OK, Playwright a 1280 y 375 px en claro y oscuro (globos de h2-2as-epv-0, c1pr-1, vac-b-4, ev-0 sin tapar el campo; lista con filas de 58 px; hoja al 58 % con el campo visible arriba), inyección `<img onerror>` mostrada escapada y sin alertas.

- Estado: EN REVISIÓN (rama feat/hmi-knuro-globos-ayuda)

- Sigue: probar la edición en la página admin con sesión de supervisor. Fuera de alcance: `tooltip-pwd` sigue legible por cualquiera (TrashPanel y Ajustes la usan como clave) y `getHmiTooltipPwd` devuelve `'admin'` si falta; en la pública, cambiar de preset navega a `/learn/…` y cae en login.



## 2026-09-30 · Claude · Repuestos: cuadre del maestro y la bodega con el stock SAP del 29-09

- Hecho: el planificador de Mantención mandó «REPUESTOS CHONCHI 29-09.xlsx» (export SAP, centro AI04, almacén M001, 7 hojas por marca, 1.317 SAP). Script `scripts/cuadrar-sap-29-09.js` (dry-run + `--write`, ya corrido en prod con snapshots previos `_snapshots/repuestos__2026-09-30T22-49*` y `bodega__2026-09-30T22-49*`): 398 fichas actualizadas (338 renombradas al nombre SAP, el viejo pasa a `alias` solo si no nombraba otra pieza; 175 códigos de fabricante, 203 valores y 480 unidades completados), 247 SAP enlazados a fichas de despiece por código de fabricante (29 de ellas piezas repetidas en 142 y 200, fusionadas en una ficha con los equipos de ambas), 285 fichas nuevas (id = SAP, sin equipo, `origen.de: ['sap-export']`), 529 stocks de bodega puestos al valor SAP con movimiento `ajuste` trazable (`realizadoPor: script:cuadrar-sap-29-09`), 153 docs de bodega nuevos. Copia del Excel con tildes reparadas en `OneDrive\ANTARFOOD\INVENTARIO\`.

- Archivos: scripts/cuadrar-sap-29-09.js, _snapshots/cuadrar-sap-29-09__plan.json (plan completo con antes/después).

- Verificación: lectura posterior de fichas nuevas, renombradas (historial `textoBreve`), enlace, fusión y bodega con movimiento; `99-stats-maestro`: 7.952 docs, 4.392 con SAP, 2.408 SAP con stock. Los SAP de la BAADER 200 inventariados el 25-09 cuadraban exactos con SAP antes de escribir.

- Estado: HECHO (datos en prod)

- Sigue: 24 SAP cuyo código de fabricante ya tenía OTRO SAP en el maestro quedaron como ficha aparte (ver `plan.conflictos`); 1.069 SAP con stock en la app que el export no trae (pedir export completo del almacén M001); 3.195 SAP sin equipo asignado.



## 2026-09-23 · Claude · Correo de bitácora: dos bloques y eventos en tabla (ronda 5)

- Hecho: la bitácora abre con su propia banda azul («Bitácora de Mantención · Planta»), la misma de la planilla, y entre los dos bloques va aire + raya de tinta. Cada evento es una tabla propia con cabecera celeste (número · equipo · hora a la derecha) y el desglose debajo (tipo y N° de equipo, impacto, texto, repuestos, técnicos, fotos). Opción A del mockup elegida por Orel.

- Archivos: services/bitacora/bitacoraCorreo.ts + 3 tests (estandar, repuestosEvento, whatsappYEvento).

- Verificación: vitest 306/306, tsc, eslint; render Playwright a 760 px normal, «aplanado» simulado y 375 px (el desglose mide 350 px con dos fotos: cabe en el teléfono).

- Estado: EN REVISIÓN (PR)

- Sigue: test 5 de Orel desde el PC del trabajo.



## 2026-09-23 · Claude · Correo de bitácora: pulido de estructura (ronda 4)

- Hecho: cinco ajustes para que cada elemento quede separado y legible en cualquier compositor. Planilla MTTR: «Falla» se corta en palabra completa y «Observaciones» dice solo qué se hizo y si quedó pendiente (los repuestos con SAP y el impacto se leen en el detalle). Rótulo de foto solo cuando es Antes/Después. Evento sin equipo ni título ya no repite el tipo («Mejora / Mejora»). Filete sobre el rótulo de cada sección (aguanta el pegado que aplana). Línea «MTTR x · MTBF y» en negrita antes de la explicación.

- Archivos: services/bitacora/{documentoCorreo,bitacoraCorreo,recoleccionMttr}.ts + recoleccionMttr.test.ts.

- Verificación: vitest 306/306, tsc, eslint; render normal y «aplanado» simulado lado a lado.

- Estado: EN REVISIÓN (PR)

- Sigue: test 5 de Orel desde el PC del trabajo. Descartado: 3 fotos por fila en PC (3×156 supera los 351 px del teléfono).



## 2026-09-23 · Claude · Correo de bitácora: jerarquía que sobrevive al pegado que aplana

- Hecho: el Outlook nuevo con «Combinar formato» (predeterminado en cualquier PC ajeno) borra todo font-size/color al pegar; solo respeta <b>, <i>, <small> y fondos de celda (medido en Outlook web). Ahora cada nivel lleva doble señal: título en <b>, secundarios en <small>, cifras en <b> + <small>; cabecera de la planilla celeste con texto tinta (blanco sobre azul quedaba negro sobre azul). Texto de ayuda del panel Correo actualizado.

- Archivos: services/bitacora/{documentoCorreo,bitacoraCorreo,recoleccionMttr}.ts, pages/BitacoraTurnoPage.tsx + 5 tests.

- Verificación: vitest 306/306, tsc, eslint; render normal y «aplanado» simulado lado a lado.

- Estado: EN REVISIÓN (PR)

- Sigue: test 5 de Orel desde el PC del trabajo (Outlook nuevo con «Combinar formato»).


