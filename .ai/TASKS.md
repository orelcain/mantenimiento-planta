# TASKS — backlog y tablero de reclamo

Antes de trabajar una tarea, cámbiala a `EN CURSO — <agente>` y commitea ese cambio
(así los demás agentes no la toman). Estados: TODO · EN CURSO · EN REVISIÓN · HECHO.
No tomes una tarea que ya está EN CURSO por otro.

## En curso

- [ ] **Calendario de mantención: horario real en la rueda de ventanas** — EN REVISIÓN — claude (rama `claude/rueda-horario-real`).
  Ocupación por semana desde Shoplogix o desde el horario de planta; higiene desde la última pieza y en colaciones (largo de referencia editable). PR #1614.

- [ ] **SAP en planta: buscador por código SAP o palabras + ficha del repuesto** — EN REVISIÓN (PR borrador) — claude (rama `claude/buscador-sap-en-planta`).
  Pestaña «Buscar» en Análisis: stock SAP y de bodega PWA, último cambio (MB51) con su orden (IW39), quién (bitácora),
  dónde va, línea de vida. Destino reutilizable `/admin/sap?codigo=<SAP>` para enlazar desde Repuestos o el visor 3D.

- [ ] **Monitor: «cifras vivas» B en las 4 tarjetas de Eviscerado** — EN REVISIÓN — claude (rama `claude/cifras-vivas-b-92a394`, sobre el PR #1564).
  La cifra grande es lo que pasa ahora y el promedio del turno queda chico; todo en el reloj de la Baader.

- [ ] **Repuestos: vista 3D de la pieza (prismas BAADER 142)** — EN REVISIÓN (PR #1519) — claude (rama `claude/repuestos-vista-3d-74fe17`).
  Visor 3D reutilizable (GLB en `public/modelos3d/` + registro por nº de parte) en la ficha del repuesto,
  girable y con «Explosionado» como la lámina del catálogo 499 (fig. 139-141).

- [ ] **Pedido de repuestos multi-máquina con fotos para el correo** — EN REVISIÓN — claude (rama `feat/pedido-repuestos-v2`, rehace #1272).
  Marcar repuestos de cualquier máquina (deslizar fila / ficha / columna en PC), cantidades, copiar para
  correo con fotos (URL o incrustadas), compartir con fotos, Excel, asunto y registrar como solicitudes.
  Falta: OK de Orel a las decisiones de ubicación y prueba en Outlook real.

- [ ] **Visor de imágenes: zoom fluido en el celular** — HECHO (PR #1273 mergeado 11-11) — claude.
  Reporte de Danilo: al hacer zoom/paneo en el teléfono la imagen parpadea y «se fuerza hacia
  diferentes lados». Gestos reescritos en `ImageLightbox` + matemática probada en `lib/zoomVisor`.
- [ ] **Falla repetida (reincidencia de paros de Mantención)** — HECHO (PR #1355 y #1356 mergeados 29-10) — claude.
  Estudio y plan: OneDrive `ARIA_MANTENIMIENTO_PLANTA/docs/PLAN_PREDICTIVA_MICRODETENCIONES.md`.
  PR 1: helper + card 1A en Análisis de Turno (lee el turno y los 3 anteriores). PR 2: Cloud Function que
  precalcula por mes y por paro → serie en Período (2A) y aviso al cerrar paro en el Monitor (3A).

- [ ] **Bitácora de turno de Mantención (`/bitacora`)** — EN PROD, esperando uso real — claude (PR #1021-#1046; ver WORKLOG 2026-09-15).
  Eventos del turno con fotos antes/después, parada (MTTR) o ventana sin detener, pendientes que pasan
  solos al turno siguiente, técnicos del calendario, buscador de equipos; copiar al correo (Outlook
  clásico y nuevo) y PDF. Ronda 7: **Historial** del período (7/14/30 días) con tesis, KPIs y gráfico.
  Ronda 8: 10 arreglos de robustez de la entrega de turno.
  Falta: **prueba real de Orel en planta** (celular con fotos de cámara + pegado en su Outlook del PC).
  Producción sigue en 0 eventos / 0 fotos: hasta que se use un turno completo, el pulido va a ciegas.
- [ ] **Perilla 5 · Diagnóstico BAADER 142 → módulo de Aprendizaje** — EN REVISIÓN — claude (PR abierto; ver WORKLOG 2026-08-08).
  Handoff de Claude mobile (2026-08-08, sesión de terreno con Danilo): herramienta HTML validada
  en planta (`⚙️ EQUIPOS PLANTA/⚙️ BAADER 142/MANUAL_PERILLA5_BAADER_142.html`, ya con 55 figuras
  del manual incrustadas). Alcance: (1) embed como módulo especial `/aprendizaje/perilla-5`;
  (2) registro de lecturas del protocolo (Upgrade Kit) en Firestore `baader142Protocolo`
  (plantId desde nacimiento) + tendencia E82x-C /1000 para intervenir ANTES de la parada;
  (3) deep-links runbook→herramienta estilo modo práctica del Grader. Rama `claude/perilla5-baader142`.

## TODO — repuestos (app viva)

- [x] **Solicitar a bodega end-to-end** — gap real: crear solicitud + notificaciones (Telegram/FCM) ya estaban cableadas, pero avanzar a "entregada" solo cambiaba la etiqueta de estado, sin tocar el inventario. Ahora "Entregar" registra un movimiento de salida real en `bodega` (misma `registrarMovimiento` que usa la vista manual) si el SAP ya está configurado ahí; si el descuento falla, el estado NO avanza; si el SAP nunca tuvo bodega, no se inventa un registro (evita choque con `isValidBodega()` por `ubicacionBodega` vacío). PR #175 mergeado y desplegado 2026-07-08. (claude — ver WORKLOG)
- [x] **Chatbot ARIA in-app → maestro** — `fetchRepuestosSummary` reescrito: lee `repuestos` (maestro) + `hierarchy` (equipos) + `bodega` (stock), con detección de equipo, fuzzy+sinónimos y fallback global. Ahora abarca insumos/herramientas/químicos + N:M. Verificado con `scripts/normalizacion/98-verify-chatbot-maestro.js`. (claude, 2026-06-17 — ver WORKLOG)
- [x] **Mapas (`CatalogoBases`) → RETIRADA** (decisión de Orel 2026-06-17) — el "feature" de ubicar motores/bombas en planos tenía 3 planos y **0 pines colocados** (nunca se usó); specs/fotos ya están en el maestro. Se quitó la pestaña (módulo ahora = Áreas + Bodega) y se borraron `CatalogoBases`, `MapasViewer`, `AssetDetailModal`, `usePlantMaps`. NOTA: `plantAssets` AÚN lo lee `MapaPlantaPage`/`PanelCapasYZonas` (el mapa leaflet, feature SEPARADA) → no se libera la colección con esto; su borrado depende de esa otra página. (claude, 2026-06-17)
- [x] **Página `/insumos` → RETIRADA** (decisión de Orel 2026-06-18) — leía la colección legacy `insumos` (respaldo congelado) y permitía editar stock que el maestro no ve; datos: 3552 insumos, **0 con metadata de conteo** (el editor nunca se usó), ya unificados en el maestro. Quitada ruta + lazy import (App.tsx), enlaces (MobileHomeGrid, SidebarEditorPage), borrados `InsumosPage`, `InsumoDetailModal`, `types/insumos`. **`insumos` ya NO tiene lectores vivos → libre para borrar en Fase 5** (con backup). (claude, 2026-06-18)
- [x] **Foco SAP en Áreas** (2026-06-18) — interruptor "Solo con SAP" (default ON) que oculta el despiece sin SAP y avisa cuántos oculta ("+N despiece"); KPI grande pasó de "Repuestos totales" (mezclado) a "Repuestos con SAP". Implementa la visión "enfocarse en los con SAP". Verificado en preview. (claude)
- [x] **Fase 5 — código muerto (parte 1)** — 23 archivos legacy borrados (Dashboard legacy + cluster machines/* + lectores legacy huérfanos + 2 sin commitear). tsc+eslint limpios. (claude, 2026-06-17 — ver WORKLOG)
- [x] **Fase 5 — borrado de colecciones HECHO** (claude, 2026-06-20) — retiradas las features que leían `machines`/`plantAssets` (MachineProvider raíz sin consumidores, tab Categorías/CategoryManager, panel "Equipos SAP"), borrados 5 archivos (PR #81, deployado). Backup `backups/fase5-2026-06-20T17-25-56/` (9.303 docs). `11-delete-legacy.js --write` borró `insumos`(3552)+`machines`(36+5578 sub/huérfanas)+`plantAssets`(134)+`repuestosBaader200`(0)+`hierarchy/*/repuestos`(3). Verificado en vivo: las 5 en **0**; maestro 7657 / bodega 2170 / hierarchy 702 intactos. **Pendiente menor:** limpiar `EquipoPlacementTool` (inerte) + store `equipoToPlaceId` en `PlantaLeafletEditable.tsx`.
- [ ] **Sub-repuestos en la ficha** (`parentMaterialId`, aún sin datos). Dueño: —

## TODO — Centro Técnico Documental (NFPA 70B)

> Diseño aprobado 2026-06-20 con Orel. Spec: `docs/PLAN_CENTRO_TECNICO_DOCUMENTAL.md`.
> **DESPLEGADO a prod 2026-06-21**: PR #91 (v1–v3b + tableros), PR #92 (portada CTD + v3c) y
> PR #93 (CTD = expediente autosuficiente + migración de Equipos + campo `tipo`) MERGEADOS.
> Reglas `maintenanceLog` + `tableros` desplegadas. El CTD vive en el grupo **Aprendizaje**.
> Decisiones cerradas: **enriquecer el módulo Equipos** (`/equipment`, NO módulo aparte); ficha =
> **campo dedicado `fichaTecnica`** en el registro `equipment`, hereda repuestos/manuales del nodo
> `hierarchy` vía `hierarchyNodeId`; `maintenanceLog` = **colección plana** con `equipmentId` (necesita
> regla en `firestore.rules` → pedir OK a Orel); criticidad = NFPA 70B §2.4 + **condición 1/2/3** (semáforo
> 🟢🟡🔴); próxima inspección = **criticidad × condición** (Cap. 9 / Tabla 9.2.2). Piloto: motor
> `720004608` + bomba `720004607` (NH₃) — verificar que existen como registros `equipment`.

- [x] **v1 — ficha solo-lectura** en `EquipmentPage`: pestaña "Ficha NFPA 70B" con placa + documentos heredados + criticidad + historial. (claude, 2026-06-20, rama `feat/centro-tecnico-documental-v1`)
- [x] **v2 — edición de `fichaTecnica`** — editor inline (placa eléctrica + condición 1/2/3 + vida útil/frecuencia/próxima inspección), guarda en `equipment.fichaTecnica` vía `updateEquipment`. tsc+eslint limpios. Falta cargar la placa real del piloto en la app. (claude, 2026-06-20)
- [x] **v3 — `maintenanceLog`** — colección plana + regla Firestore (read activeUser / create technician) + servicio `getMaintenanceLog`/`addMaintenanceLogEntry` + UI: timeline 🟢🟡🔴 y formulario "Registrar evento" en la ficha. (claude, 2026-06-20)
- [x] **v3b — incidencias en el timeline (auto)** — read-merge: las incidencias del equipo (`equipmentId`) aparecen en el historial junto a las entradas manuales, prioridad→semáforo; sin duplicar datos. (claude, 2026-06-20, worktree por colisión)
- [x] **v3c — próxima inspección automática** — fecha sugerida = criticidad × condición. (claude, 2026-06-21, PR #92)
- [x] **Merge a main** — PR #91 + #92 + #93 mergeados y desplegados (solo redeploy PWA; reglas ya estaban). (Orel, 2026-06-21)
- [x] **CTD = expediente autosuficiente + migración de Equipos** (PR #93, 2026-06-21) — CTD movido a Aprendizaje; el click abre el expediente EN SITIO (pestañas Info/Ficha/Tablero/Fotos/Notas/QR, reusa `FichaTecnicaNFPA70B`+`TableroExpediente`), estado en URL `?eq=&tab=`. Migrado: favoritos+notas (hooks `useEquipmentFavorites`/`useEquipmentNotes`, comparten localStorage con Equipos), editar datos básicos (`EquipmentForm` extraído), fotos subir/borrar. Filtros estado/Sección→Línea(cascada)/Tipo + orden + paginación + vista compacta + completar-ficha. Nuevo campo `Equipment.tipo`. (claude)
- [x] **Backfill `tipo`** — `scripts/backfill-equipment-tipo.js` ejecutado en prod: 508/553 equipos clasificados desde el nombre. (claude, 2026-06-21)
- [x] **CTD "programa vivo"** (PR #94, DESPLEGADO 2026-06-21) — (1) cerrar ciclo: registrar inspección → severidad pasa a condición + reprograma `proximaInspeccion` (criticidad×condición); (2) Agenda de inspecciones (toggle Lista/Agenda, ventanas vencidas/30/60/90/+90/sin fecha); (3) carga masiva de placa por Excel (`services/equipmentFichaExcel.ts`, plantilla+import por código); (4) reporte PDF por equipo (`services/equipmentReportPdf.ts`, jsPDF). (claude)
- [x] **CTD: traer de Equipos** (PR #95, DESPLEGADO 2026-06-21) — anotar fotos (`PhotoAnnotationEditor`), vista Tarjetas (3er modo), copiar códigos del set filtrado. (claude)
- [x] **CTD: repasada de flujo** (PR #96, DESPLEGADO 2026-06-21) — KPIs clicables=filtros (sin chips duplicados), barra única (Estado→select), menú "Datos", CTA "Registrar" en vencidas, debounce búsqueda, dedupe, extracción `CtdEquipoRow`/`CtdEquipoCard`. (claude)
- [x] **CTD gestión de activos v1** (PR #97, DESPLEGADO 2026-06-21) — ciclo de vida (antigüedad/vida/% consumido/reemplazo), confiabilidad (fallas/MTTR/MTBF/disponibilidad de incidencias) y pestaña Recursos (repuestos N:M + documentos heredados). (claude)
- [x] **CTD órdenes de trabajo (Camino B)** (PR #98, DESPLEGADO 2026-06-21 + reglas) — colección `workOrders` + regla Firestore (desplegada) + servicio + pestaña "Trabajos" en el expediente (alta + estados Tomar/Cerrar/Cancelar). (claude)
- [ ] **CTD OT — siguientes** (opcional): integrar OT abiertas/vencidas en la Agenda y KPIs de programa; costo acumulado por activo (TCO); notificaciones de vencidas. Dueño: —
- [ ] **Cargar placa real del piloto** — motor `720004608` + bomba `720004607` (NH₃): capturar placa eléctrica + condición y validar el flujo completo en vivo. Dueño: Orel
- [ ] **Fijar `tipo` a ~45 equipos sin match** del backfill (Baader/Knuro/climatización/tableros abreviados) a mano en la ficha. Dueño: —

## TODO — Tableros / Unifilares (NFPA 70B)

> Fase 0 "el dato primero" (decisión Orel 2026-06-20): levantamiento estructurado de tableros como base
> para unifilares + histórico de cambios. Protocolo/ficha en OneDrive:
> `ARIA_MANTENIMIENTO_PLANTA/docs/LEVANTAMIENTO_TABLEROS.md`. Fluyo NO es la herramienta del unifilar
> (es para arquitectura de software). El levantamiento inicial se guarda como **Revisión 0 (as-found)**.

- [x] **v1 — levantamiento (Excel + form) → REALINEADO al expediente** — el tablero ES un equipo; el levantamiento/unifilar vive como **tab "Tablero" dentro del expediente del equipo** (`EquipmentPage`, junto a la Ficha NFPA 70B), **NO como módulo `/tableros` suelto** (consistente con "el Centro Técnico Documental enriquece Equipos, no es módulo aparte"). Doc `tableros/{equipmentId}` (1:1). Archivos: `types/tableros.ts`, `services/tableros.ts` (`getTableroByEquipment`/`saveTableroForEquipment`, alta = Revisión 0 as-found), `services/tablerosExcel.ts` (plantilla descargar/importar, SheetJS), `components/equipment/TableroExpediente.tsx`, tab en `EquipmentPage.tsx`, regla `tableros` en `firestore.rules`. Se quitó ruta/nav/`TablerosPage.tsx`. **tsc limpio; preview en vivo OK** (tab "Tablero" monta en el expediente; lectura da `permission-denied` hasta desplegar reglas). (claude, 2026-06-20, rama `feat/levantamiento-tableros-v1`, commits `91ad1367`→`046df802`, sin push)
- [x] **Merge + deploy reglas** — DESPLEGADO 2026-06-21 (vía PR #91); regla `tableros` activa, el tab "Tablero" ya lee/escribe. (Orel)
- [ ] **Levantar tablero piloto** — CCM que alimenta motor 720004608 + bomba 720004607. Dueño: —
- [ ] **Filtro "Tableros" en Equipos** — "ver todos los tableros" = filtro en `/equipment` (equipos con doc en `tableros`). Aún no hecho. Dueño: —
- [ ] **v2** — fotos a Storage (no cableado en v1) · enlazar `cargaNombre`→`cargaNodeId` de `hierarchy` · render del unifilar sobre el dato levantado. Dueño: —

## Backlog general / futuro

- [ ] ARIA local (Ollama): definir cómo consulta el maestro (export Firestore o API solo-lectura).
- [ ] Puente de datos curado para ARIA (sin duplicar la fuente de verdad).

## Hecho (reciente)

- [x] Normalización repuestos Fases 0–6 (maestro SAP) + rework UI incrementos 1–7. (claude, 2026-06-12 — ver WORKLOG)

- [ ] **Jack-Knife ronda 3, etapas 1 y 2** — HECHO — codex (pendiente revisión visual de Orel). Rama feat/jack-knife-pagina; sin commit ni push por instrucción explícita.

- [ ] **Vidrio líquido fase 2 · cápsulas agrupadas** — EN REVISIÓN — PR #1409, rama feat/vidrio-fase2-capsulas. 11-11: menús desplegables y mapa de planta con vidrio, al día con main, preview verificado 375/1024/1440 claro y oscuro. Falta OK de merge de Orel.

- [ ] **Monitor Eviscerado · tarjeta A del Grader sin sesión** — EN REVISIÓN — rama feat/monitor-tarjeta-grader (v4.38.0). Backend copia solo totales del espejo a `live.grader`; tarjeta en «El turno»; pestaña Grader con lo accionable arriba y el resto plegado; motivos reales de Puerta 0. Sin merge sin OK de Orel.
