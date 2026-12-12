import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpDown,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  DollarSign,
  Download,
  Edit2,
  FileDown,
  Image as ImageIcon,
  MapPin,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  SlidersHorizontal,
  Star,
  Trash2,
  Upload,
  User,
  Wrench,
  X,
  Zap,
  Search,
  ClipboardList,
} from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import ReactECharts from 'echarts-for-react'
import * as XLSX from 'xlsx'
import { Badge, Button, Card, CardContent, Input, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@/components/ui'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Button as PielButton, ListCell, ListGroup, SegmentedControl, Sheet, SwipeRow } from '@/components/piel'
import { formatNombreSAP } from '@/utils/repuestos/formatNombreSAP'
import { addEquipmentPhoto, removeEquipmentPhoto } from '@/services/equipment'
import { getIncidents } from '@/services/incidents'
import { getMaintenanceLog } from '@/services/maintenanceLog'
import { addMedicion, getMediciones } from '@/services/mediciones'
import { getRepuestosMaestro, linkRepuestoEquipo, unlinkRepuestoEquipo } from '@/services/repuestosLink'
import { ClaveCanceladaError } from '@/services/claveAccion/exigirClave'
import type { RepuestoMaestroItem } from '@/services/repuestosLink'
import { getParentCandidates, moverEquipoEnJerarquia } from '@/services/hierarchyMove'
import type { AreaNode } from '@/services/hierarchyMove'
import { createWorkOrder, getWorkOrders, updateWorkOrder } from '@/services/workOrders'
import { descargarPlantillaPlaca, importarPlacaExcel } from '@/services/equipmentFichaExcel'
import { generarReporteEquipo } from '@/services/equipmentReportPdf'
import { qrComoPng } from '@/utils/pdf/qrDataUrl'
import { useAuthStore } from '@/store'
import { rowKeyDeRepuesto } from '@/hooks/repuestos/identidadDeRepuesto'
import { nombreVisible } from '@/utils/repuestos/nombreVisible'
import { useRepuestoFavoritos } from '@/hooks/repuestos/useRepuestoFavoritos'
import { useEquipmentFavorites } from '@/hooks/useEquipmentFavorites'
import { useEquipmentNotes } from '@/hooks/useEquipmentNotes'
import type { EquipmentNote } from '@/hooks/useEquipmentNotes'
import { usePermissions } from '@/hooks/usePermissions'
import { useCtdEquipos } from '@/hooks/useCtdEquipos'
import { EquipmentForm } from '@/components/equipment/EquipmentForm'
import { FichaTecnicaNFPA70B } from '@/components/equipment/FichaTecnicaNFPA70B'
import { CondDot } from '@/components/equipment/CondDot'
import { TableroExpediente } from '@/components/equipment/TableroExpediente'
import { PhotoAnnotationEditor } from '@/components/PhotoAnnotationEditor'
import { useManualesDeEquipos } from '@/hooks/repuestos/useManualesDeEquipos'
import { useRepuestosDeEquipo, leerRepuestosDeEquipo } from '@/hooks/repuestos/useRepuestosDeEquipo'
import { SolicitarVariosSheet } from '@/components/repuestos/SolicitarVariosSheet'
import { useSolicitudes, type NuevaSolicitud } from '@/hooks/repuestos/useSolicitudes'
import { leerStockDeBodega } from '@/services/repuestos/stockDeBodega'
import { esComun } from '@/hooks/repuestos/filtrosDeRepuestos'
import type { PiezaSolicitable } from '@/utils/repuestos/solicitudMultiple'
import { useToast } from '@/hooks/useToast'
import { particionarRepuestosDeEquipo, filtrarRepuestosDeEquipo, opcionesBomDesdeEquipo } from '@/services/repuestos/bomDeEquipo'
import { cantidadDePosicion, contarSinCantidad } from '@/services/repuestos/cantidadDePosicion'
import { buildBomIB01, exportBomIB01ToExcel, toUnidadSAP } from '@/utils/repuestos/exportBomSAP'
import { ubicacionCorta } from '@/services/equipos/ubicacionCorta'
import { cn } from '@/lib/utils'
import { logger } from '@/lib/logger'
import {
  BUCKETS,
  CRIT,
  CRIT_INFO,
  criticidadEvaluada,
  ESTADO,
  ITEMS_PER_PAGE,
  WO_ESTADO,
  WO_PRIORIDAD,
  WO_TIPOS,
  aniosDesde,
  completitud,
  confiabilidad,
  diasVencida,
  formatCosto,
  lineaDe,
  qrUrl,
  seccionDe, criticidadParaMostrar } from '@/lib/ctd'
import type { Bucket, EstadoFiltro, OrdenCampo, OtCount } from '@/lib/ctd'
import { FAMILIA_LABEL, checklistDe, familiaDe, medicionesDe } from '@/lib/nfpa70b'
import type { CampoMedicion } from '@/lib/nfpa70b'
import type { Equipment, Incident, MaintenanceLogEntry, Medicion, WorkOrder } from '@/types'
import { dec, dec1 } from '@/utils/formatoNumeros'

/** Las cuatro opciones de orden del listado; comparten etiqueta entre el botón «Ordenar» y su menú. */
const ORDEN_OPTS: { value: OrdenCampo; label: string }[] = [
  { value: 'criticidad', label: 'Criticidad' },
  { value: 'ficha', label: 'Ficha (menos completa)' },
  { value: 'area', label: 'Sección y línea' },
  { value: 'nombre', label: 'Nombre' },
]

/**
 * Centro Técnico Documental — portada / panel del programa (EMP · NFPA 70B).
 *
 * Vista a nivel programa sobre la colección `equipment`: KPIs, filtros y tabla.
 * El expediente del equipo (Información editable, Ficha NFPA 70B, Tablero,
 * Fotos con subida/borrado, Notas, QR) se abre EN SITIO en un panel del propio
 * CTD —reusando `EquipmentForm`, `FichaTecnicaNFPA70B` y `TableroExpediente`—,
 * sin saltar a la página de Equipos. Lee del store global. No duplica datos.
 * Ver `docs/PLAN_CENTRO_TECNICO_DOCUMENTAL.md`.
 */

export function CentroTecnicoDocumentalPage() {
  const user = useAuthStore((s) => s.user)
  const { canEditEquipment } = usePermissions()
  const { favorites, toggleFavorite } = useEquipmentFavorites(user?.id)
  const { notesFor, addNote, editNote, deleteNote } = useEquipmentNotes(user?.id)

  // Estado y derivaciones del listado a nivel programa (carga, filtros, KPIs,
  // búsqueda, orden, paginación, agenda) viven en el hook; el expediente del
  // equipo abierto se queda en la página.
  const {
    loading,
    filtro,
    setFiltro,
    estadoFiltro,
    setEstadoFiltro,
    seccionFiltro,
    setSeccionFiltro,
    lineaFiltro,
    setLineaFiltro,
    tipoFiltro,
    setTipoFiltro,
    familiaFiltro,
    setFamiliaFiltro,
    orden,
    setOrden,
    compact,
    setCompact,
    vista,
    setVista,
    setPage,
    q,
    setQ,
    equipos,
    kpis,
    otByEquipo,
    secciones,
    lineas,
    tipos,
    familias,
    visibles,
    totalPages,
    pageSafe,
    paginated,
    agenda,
    kpiFiltros,
    estadoChips,
    filtrosActivos,
    limpiarFiltros,
    reload,
  } = useCtdEquipos(favorites)

  const [searchParams, setSearchParams] = useSearchParams()

  // Expediente en sitio (sin salto a Equipos). El equipo abierto y la pestaña
  // viven en la URL (?eq=<id>&tab=<tab>) → deep-link, refresh y botón atrás.
  const detailId = searchParams.get('eq')
  const detailTab = searchParams.get('tab') ?? 'info'
  /** Código con que llega filtrada la lista de materiales (viene del panel de un repuesto). */
  const detailBuscar = searchParams.get('q') ?? undefined
  const [detailIncidents, setDetailIncidents] = useState<Incident[]>([])
  const [detailLog, setDetailLog] = useState<MaintenanceLogEntry[]>([])
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [photoUploading, setPhotoUploading] = useState(false)
  const [editingEquipment, setEditingEquipment] = useState<Equipment | null>(null)
  const [importingPlaca, setImportingPlaca] = useState(false)
  const placaInputRef = useRef<HTMLInputElement>(null)
  const [editingPhoto, setEditingPhoto] = useState<string | null>(null)
  const [filtrosOpen, setFiltrosOpen] = useState(false)

  const detailEquipment = useMemo(
    () => (detailId ? equipos.find((e) => e.id === detailId) ?? null : null),
    [detailId, equipos],
  )

  /*
   * Entrada desde el modulo Repuestos: `?nodo=<hierarchyNodeId>`.
   *
   * El expediente se abre con `?eq=<id del Equipment>`, pero Repuestos trabaja
   * con nodeIds de `hierarchy` (`repuesto.equipos[]` los guarda). Traducirlos
   * alla obligaria a cargar los equipos solo para armar un link, asi que se
   * resuelve aca y se reescribe la URL a `?eq=`, que es lo que usa el resto de
   * la pagina. `replace` para no dejar el paso intermedio en el historial.
   */
  const nodoParam = searchParams.get('nodo')
  useEffect(() => {
    if (!nodoParam || equipos.length === 0) return
    const eq = equipos.find((e) => e.hierarchyNodeId === nodoParam)
    const p = new URLSearchParams(searchParams)
    p.delete('nodo')
    if (eq) p.set('eq', eq.id)
    setSearchParams(p, { replace: true })
  }, [nodoParam, equipos, searchParams, setSearchParams])

  // Cargar incidencias + historial del equipo abierto (timeline de la Ficha y reporte PDF)
  useEffect(() => {
    if (!detailId) {
      setDetailIncidents([])
      setDetailLog([])
      return
    }
    let alive = true
    Promise.all([getIncidents({ equipmentId: detailId, limit: 50 }), getMaintenanceLog(detailId)])
      .then(([inc, log]) => {
        if (!alive) return
        setDetailIncidents(inc)
        setDetailLog(log)
      })
      .catch((err) => {
        logger.error('Error cargando expediente (incidencias/historial)', err instanceof Error ? err : new Error(String(err)))
        if (alive) {
          setDetailIncidents([])
          setDetailLog([])
        }
      })
    return () => {
      alive = false
    }
  }, [detailId])

  function openExpediente(id: string, tab: string = 'info') {
    const p = new URLSearchParams(searchParams)
    p.set('eq', id)
    p.set('tab', tab)
    setSearchParams(p)
    setLightbox(null)
  }

  function setDetailTab(tab: string) {
    const p = new URLSearchParams(searchParams)
    p.set('tab', tab)
    setSearchParams(p, { replace: true })
  }

  function closeExpediente() {
    const p = new URLSearchParams(searchParams)
    p.delete('eq')
    p.delete('tab')
    setSearchParams(p)
  }

  // Bloquear scroll de fondo + cerrar con Esc mientras hay un panel abierto.
  useEffect(() => {
    if (!detailId && !lightbox && !editingEquipment) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== 'Escape' || editingEquipment) return // el form (Radix) maneja su Esc
      if (lightbox) {
        setLightbox(null)
      } else if (detailId) {
        const p = new URLSearchParams(searchParams)
        p.delete('eq')
        p.delete('tab')
        setSearchParams(p)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [detailId, lightbox, editingEquipment, searchParams, setSearchParams])

  async function handlePhotoUpload(files: FileList | null) {
    if (!files || files.length === 0 || !detailEquipment || !canEditEquipment) return
    setPhotoUploading(true)
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i]
        if (file) await addEquipmentPhoto(detailEquipment.id, file)
      }
      await reload()
    } catch (e: unknown) {
      logger.error('Photo upload failed (CTD)', e instanceof Error ? e : new Error('Error al subir fotos'))
      alert('No se pudieron subir las fotos. Intenta de nuevo.')
    } finally {
      setPhotoUploading(false)
    }
  }

  async function handlePhotoDelete(photoUrl: string) {
    if (!detailEquipment || !canEditEquipment) return
    if (!window.confirm('¿Eliminar esta foto?')) return
    try {
      await removeEquipmentPhoto(detailEquipment.id, photoUrl)
      await reload()
    } catch (e: unknown) {
      logger.error('Photo delete failed (CTD)', e instanceof Error ? e : new Error('Error al eliminar foto'))
      alert('No se pudo eliminar la foto. Intenta de nuevo.')
    }
  }

  async function handleImportPlaca(file: File | null) {
    if (!file) return
    setImportingPlaca(true)
    try {
      const r = await importarPlacaExcel(file, equipos)
      await reload()
      alert(
        `Placa importada: ${r.actualizados} actualizados · ${r.sinCambios} sin cambios · ${r.sinMatch.length} sin match (de ${r.total} filas).`,
      )
    } catch (e: unknown) {
      logger.error('Error importando placa (CTD)', e instanceof Error ? e : new Error('Error al importar placa'))
      alert('No se pudo importar el Excel de placa. Revisa que tenga la columna "Código" y el formato de la plantilla.')
    } finally {
      setImportingPlaca(false)
      if (placaInputRef.current) placaInputRef.current.value = ''
    }
  }

  // Exporta el programa (filtro actual) a Excel — handoff de auditoría NFPA 70B.
  function exportarExcel() {
    const rows = visibles.map((e) => {
      const dias = diasVencida(e.fichaTecnica?.proximaInspeccion)
      return {
        'Código': e.codigo,
        'Equipo': e.nombre,
        'Ubicación': e.hierarchyPath ?? e.zoneId ?? '',
        'Sección': seccionDe(e) ?? '',
        'Línea': lineaDe(e) ?? '',
        'Tipo': e.tipo ?? '',
        'Favorito': favorites.has(e.id) ? 'Sí' : 'No',
        'Criticidad': CRIT[e.criticidad].nivel,
        // Sin esta columna el handoff de auditoría afirma 553 equipos clasificados «B»
        // cuando ese valor lo puso la importación y no lo evaluó nadie.
        'Criticidad evaluada': criticidadEvaluada(e) ? 'Sí' : 'No',
        'Condición': e.fichaTecnica?.condicion ?? '',
        'Estado': ESTADO[e.estado].label,
        'Vida útil (años)': e.fichaTecnica?.vidaUtilAnios ?? '',
        'Frecuencia (días)': e.fichaTecnica?.frecuenciaInspeccionDias ?? '',
        'Próx. inspección': e.fichaTecnica?.proximaInspeccion ?? '',
        'Vencida': dias !== null ? 'Sí' : 'No',
        'Días vencida': dias ?? '',
        'Ficha (%)': completitud(e),
        'Marca': e.marca ?? '',
        'Modelo': e.modelo ?? '',
        'N° serie': e.numeroSerie ?? '',
        'Potencia (kW)': e.fichaTecnica?.potenciaKw ?? '',
        'Voltaje (V)': e.fichaTecnica?.voltajeV ?? '',
        'Corriente (A)': e.fichaTecnica?.corrienteA ?? '',
        'RPM': e.fichaTecnica?.rpm ?? '',
      }
    })
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.json_to_sheet(rows)
    XLSX.utils.book_append_sheet(wb, ws, 'Programa NFPA 70B')
    XLSX.writeFile(wb, `centro-tecnico-documental-${new Date().toISOString().slice(0, 10)}.xlsx`)
  }

  // Copia al portapapeles los códigos del set filtrado (planificación / compras).
  function copiarCodigos() {
    const codes = visibles.map((e) => e.codigo).join('\n')
    if (!codes) return
    navigator.clipboard
      .writeText(codes)
      .then(() => alert(`${visibles.length} código(s) copiados al portapapeles.`))
      .catch(() => alert('No se pudo copiar al portapapeles.'))
  }

  // Guarda la versión anotada de una foto (reemplaza la original o la agrega como nueva).
  async function handleAnnotatedSave(annotatedImageUrl: string) {
    if (!detailEquipment || !editingPhoto) return
    setPhotoUploading(true)
    try {
      const blob = await (await fetch(annotatedImageUrl)).blob()
      const file = new File([blob], `annotated-${Date.now()}.webp`, { type: 'image/webp' })
      const reemplazar = window.confirm(
        '¿Reemplazar la foto original con la versión anotada? Si cancelas, se agrega como foto nueva.',
      )
      if (reemplazar) await removeEquipmentPhoto(detailEquipment.id, editingPhoto)
      await addEquipmentPhoto(detailEquipment.id, file)
      await reload()
      setEditingPhoto(null)
    } catch (e: unknown) {
      logger.error('Error guardando foto anotada (CTD)', e instanceof Error ? e : new Error('Error foto anotada'))
      alert('No se pudo guardar la foto anotada. Intenta de nuevo.')
    } finally {
      setPhotoUploading(false)
    }
  }

  const ordenLabel = ORDEN_OPTS.find((o) => o.value === orden)?.label ?? 'Criticidad'
  const filtrosCount = [estadoFiltro !== 'all', seccionFiltro !== 'all', lineaFiltro !== 'all', tipoFiltro !== 'all', familiaFiltro !== 'all'].filter(
    Boolean,
  ).length

  return (
    <div className="relative flex h-full bg-background">
      {/* Izquierda: jerarquía del equipo seleccionado (desktop) */}
      {detailEquipment && (
        <aside className="hidden w-64 shrink-0 flex-col overflow-y-auto border-r bg-[var(--panel-surface)] dark:bg-transparent p-3 lg:flex lg:sticky lg:top-0 lg:max-h-screen">
          <UbicacionRail equipment={detailEquipment} onMoved={reload} />
        </aside>
      )}
      {/* Centro: lista del programa */}
      {/*
        Mismo caso que el panel del expediente (ver el comentario largo en ExpedienteDialog):
        `overflow-y-auto` sin altura que lo acote no scrollea nada — el layout usa
        `min-h-screen`, asi que `h-full` no resuelve a una altura fija y el listado CRECE
        (medido: 3.513 px de alto, scrollHeight === clientHeight). Con el expediente abierto,
        que es `sticky`/`fixed`, el listado no se podia recorrer.
      */}
      <main className="min-w-0 flex-1 overflow-y-auto lg:sticky lg:top-0 lg:max-h-screen">
        <div className="p-4 md:p-6 max-w-5xl mx-auto space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title1 font-bold">Centro técnico documental</h1>
          <p className="text-footnote text-muted-foreground">Expediente documental por equipo · placa, documentos y criticidad</p>
        </div>
        <div className="relative">
          <input
            ref={placaInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={(e) => handleImportPlaca(e.target.files?.[0] ?? null)}
          />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Más acciones"
                disabled={loading}
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted-foreground/[0.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-50"
              >
                <MoreHorizontal className="size-5" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[14rem]">
              <DropdownMenuItem className="gap-2 py-2" onClick={exportarExcel} disabled={visibles.length === 0}>
                <Download className="size-4 text-muted-foreground" />Exportar listado (Excel)
              </DropdownMenuItem>
              <DropdownMenuItem className="gap-2 py-2" onClick={copiarCodigos} disabled={visibles.length === 0}>
                <Copy className="size-4 text-muted-foreground" />Copiar códigos
              </DropdownMenuItem>
              {canEditEquipment && (
                <>
                  <DropdownMenuItem className="gap-2 py-2" onClick={() => descargarPlantillaPlaca(equipos)}>
                    <FileDown className="size-4 text-muted-foreground" />Descargar plantilla de placa
                  </DropdownMenuItem>
                  <DropdownMenuItem className="gap-2 py-2" onClick={() => placaInputRef.current?.click()} disabled={importingPlaca}>
                    <Upload className="size-4 text-muted-foreground" />{importingPlaca ? 'Importando…' : 'Importar placa (Excel)'}
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem className="gap-2 py-2" onClick={() => setCompact((v) => !v)}>
                <SlidersHorizontal className="size-4 text-muted-foreground" />{compact ? 'Vista normal' : 'Vista compacta'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Filtros rápidos como chips (patrón Bodega): el activo va en tinte de
          marca; el estado nunca es un relleno de color. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:flex-wrap sm:px-0">
        {kpiFiltros.map((k) => {
          const active = filtro === k.key
          return (
            <button
              key={k.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFiltro(k.key)}
              title={`Filtrar: ${k.label}`}
              className={cn(
                'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-subhead font-medium transition-colors',
                active ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground hover:bg-muted-foreground/[0.15]',
              )}
            >
              {k.key === 'incompleta' && <span className="size-2 rounded-full bg-amber-500" aria-hidden />}
              {k.key === 'favoritos' && <Star className="size-3.5" />}
              {k.label}
              <span className={cn('text-footnote font-semibold tabular-nums', active ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                {k.n}
              </span>
            </button>
          )
        })}
      </div>

      {/* Búsqueda */}
      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          placeholder="Nombre o código"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-11 w-full rounded-full bg-muted pl-10 pr-9 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        />
        {q && (
          <button type="button" onClick={() => setQ('')} aria-label="Borrar búsqueda" className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted-foreground/[0.12]">
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Filtros (hoja) · Ordenar (menú) */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltrosOpen(true)}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-muted px-4 text-subhead font-medium text-foreground hover:bg-muted-foreground/[0.15]"
        >
          <SlidersHorizontal className="size-4" />Filtros
          {filtrosCount > 0 && (
            <span className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-caption font-semibold text-primary-foreground">
              {filtrosCount}
            </span>
          )}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-muted px-4 text-subhead font-medium text-foreground hover:bg-muted-foreground/[0.15]"
            >
              <ArrowUpDown className="size-4" />Ordenar · {ordenLabel}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="min-w-[13rem]">
            {ORDEN_OPTS.map((o) => (
              <DropdownMenuItem key={o.value} className={cn('gap-2 py-2', orden === o.value && 'font-semibold')} onClick={() => setOrden(o.value)}>
                {o.label}
                {orden === o.value && <Check className="ml-auto size-4" />}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Sheet
        open={filtrosOpen}
        onClose={() => setFiltrosOpen(false)}
        title="Filtros"
        actions={<PielButton onClick={() => setFiltrosOpen(false)}>Listo</PielButton>}
      >
        <SegmentedControl
          ariaLabel="Vista del listado"
          value={vista === 'tarjetas' ? 'tarjetas' : 'lista'}
          onChange={(v) => setVista(v)}
          segments={[
            { value: 'lista' as const, label: 'Lista' },
            { value: 'tarjetas' as const, label: 'Tarjetas' },
          ]}
          className="mb-4"
        />
        <ListGroup>
          <ListCell
            title="Estado"
            trailing={
              <select
                value={estadoFiltro}
                onChange={(e) => setEstadoFiltro(e.target.value as EstadoFiltro)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none"
                aria-label="Filtrar por estado"
              >
                {estadoChips.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            }
          />
          <ListCell
            title="Sección"
            trailing={
              <select
                value={seccionFiltro}
                onChange={(e) => setSeccionFiltro(e.target.value)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none"
                aria-label="Filtrar por sección"
              >
                <option value="all">Todas ({secciones.length})</option>
                {secciones.map((s) => (
                  <option key={s} value={s}>
                    {formatNombreSAP(s).nombre || s}
                  </option>
                ))}
              </select>
            }
          />
          <ListCell
            title="Línea"
            trailing={
              <select
                value={lineaFiltro}
                onChange={(e) => setLineaFiltro(e.target.value)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none disabled:opacity-50"
                aria-label="Filtrar por línea"
                disabled={lineas.length === 0}
              >
                <option value="all">Todas ({lineas.length})</option>
                {lineas.map((l) => (
                  <option key={l} value={l}>
                    {formatNombreSAP(l).nombre || l}
                  </option>
                ))}
              </select>
            }
          />
          <ListCell
            title="Tipo"
            trailing={
              <select
                value={tipoFiltro}
                onChange={(e) => setTipoFiltro(e.target.value)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none disabled:opacity-50"
                aria-label="Filtrar por tipo"
                disabled={tipos.length === 0}
              >
                <option value="all">{tipos.length === 0 ? 'Sin tipos aún' : `Todos (${tipos.length})`}</option>
                {tipos.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            }
          />
          <ListCell
            title="Familia NFPA 70B"
            trailing={
              <select
                value={familiaFiltro}
                onChange={(e) => setFamiliaFiltro(e.target.value as typeof familiaFiltro)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none"
                aria-label="Filtrar por familia eléctrica (NFPA 70B)"
                title="Familia eléctrica NFPA 70B (máquina rotativa incluye motores, motorreductores, mototambores y bombas)"
              >
                <option value="all">Todas ({familias.length})</option>
                {familias.map((f) => (
                  <option key={f.key} value={f.key}>
                    {FAMILIA_LABEL[f.key]} ({f.n})
                  </option>
                ))}
              </select>
            }
          />
        </ListGroup>
        <ListGroup className="mt-4">
          <ListCell
            title="Ordenar por"
            trailing={
              <select
                value={orden}
                onChange={(e) => setOrden(e.target.value as OrdenCampo)}
                className="h-11 w-[10.5rem] max-w-[56vw] truncate appearance-none bg-transparent pr-5 text-right text-body text-muted-foreground focus:outline-none"
                aria-label="Ordenar por"
              >
                {ORDEN_OPTS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            }
          />
        </ListGroup>
        {filtrosActivos && (
          <ListGroup className="mt-4">
            <ListCell title={<span className="font-medium text-brand-ink">Limpiar filtros</span>} chevron={false} onClick={limpiarFiltros} />
          </ListGroup>
        )}
      </Sheet>

      {/* Agenda de inspecciones (vista agenda) */}
      {vista === 'agenda' && (
        <AgendaInspecciones groups={agenda} otByEquipo={otByEquipo} onOpen={(id) => openExpediente(id, 'ficha')} />
      )}

      {/* Tarjetas (vista tarjetas) */}
      {vista === 'tarjetas' &&
        (loading ? (
          <p className="text-sm text-muted-foreground italic">Cargando equipos…</p>
        ) : paginated.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">No hay equipos para este filtro.</p>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {paginated.map((e) => (
              <CtdEquipoCard
                key={e.id}
                equipment={e}
                ot={otByEquipo.get(e.id)}
                selected={detailId === e.id}
                isFavorite={favorites.has(e.id)}
                onToggleFavorite={() => toggleFavorite(e.id)}
                onOpen={(tab) => openExpediente(e.id, tab)}
              />
            ))}
          </div>
        ))}

      {/* Lista agrupada (vista lista) */}
      {vista === 'lista' &&
        (loading ? (
          <p className="px-4 py-6 text-body text-muted-foreground">Cargando equipos…</p>
        ) : visibles.length === 0 ? (
          <p className="px-4 py-6 text-body text-muted-foreground">No hay equipos para este filtro.</p>
        ) : (
          <ListGroup
            title={`Mostrando ${(pageSafe - 1) * ITEMS_PER_PAGE + 1}–${Math.min(pageSafe * ITEMS_PER_PAGE, visibles.length)} de ${visibles.length}${
              visibles.length !== kpis.total ? ` (${kpis.total} en total)` : ''
            }`}
          >
            {paginated.map((e) => (
              <CtdEquipoRow
                key={e.id}
                equipment={e}
                ot={otByEquipo.get(e.id)}
                compact={compact}
                selected={detailId === e.id}
                isFavorite={favorites.has(e.id)}
                onToggleFavorite={() => toggleFavorite(e.id)}
                onOpen={(tab) => openExpediente(e.id, tab)}
              />
            ))}
          </ListGroup>
        ))}

      {vista !== 'agenda' && !loading && totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <Button variant="outline" disabled={pageSafe <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
            Anterior
          </Button>
          <span className="text-xs text-muted-foreground">
            Página {pageSafe} de {totalPages}
          </span>
          <Button
            variant="outline"
            disabled={pageSafe >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            Siguiente
          </Button>
        </div>
      )}

      <p className="text-footnote text-muted-foreground">
        El expediente (Información, Ficha NFPA 70B, Tablero, Fotos, Notas, QR) se abre a la derecha, sin salir del CTD. “Ficha
        %” = completitud de la placa. Favoritos y notas se comparten con la página de Equipos.
      </p>
        </div>
      </main>

      {/* Derecha: detalle del equipo seleccionado (columna en desktop; overlay en móvil) */}
      {detailEquipment && (
        <ExpedienteDialog
          equipment={detailEquipment}
          buscarInicial={detailBuscar}
          incidents={detailIncidents}
          log={detailLog}
          tab={detailTab}
          onTabChange={setDetailTab}
          isFavorite={favorites.has(detailEquipment.id)}
          onToggleFavorite={() => toggleFavorite(detailEquipment.id)}
          onClose={closeExpediente}
          onLightbox={setLightbox}
          canEdit={canEditEquipment}
          onEdit={() => setEditingEquipment(detailEquipment)}
          photoUploading={photoUploading}
          onPhotoUpload={handlePhotoUpload}
          onPhotoDelete={handlePhotoDelete}
          onAnnotatePhoto={(url) => setEditingPhoto(url)}
          notes={notesFor(detailEquipment.id)}
          onAddNote={(text) => addNote(detailEquipment.id, text)}
          onEditNote={(noteId, text) => editNote(detailEquipment.id, noteId, text)}
          onDeleteNote={(noteId) => deleteNote(detailEquipment.id, noteId)}
        />
      )}

      {/* Editor de datos básicos (reusa el form de Equipos) */}
      {editingEquipment && (
        <EquipmentForm
          equipment={editingEquipment}
          onClose={() => setEditingEquipment(null)}
          onSuccess={async () => {
            await reload()
            setEditingEquipment(null)
          }}
        />
      )}

      {/* Lightbox de fotos (por encima del expediente) */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightbox(null)}
          role="dialog"
          aria-modal="true"
        >
          <img src={lightbox} alt="" className="max-h-[90vh] max-w-full rounded-ctl" />
        </div>
      )}

      {/* Editor de anotación de fotos (marcar hallazgos) */}
      {editingPhoto && detailEquipment && (
        <PhotoAnnotationEditor photoUrl={editingPhoto} onSave={handleAnnotatedSave} onClose={() => setEditingPhoto(null)} />
      )}
    </div>
  )
}

const SEV_VAL: Record<MaintenanceLogEntry['severidad'], number> = { verde: 1, amarillo: 2, rojo: 3 }
const SEV_HEX: Record<MaintenanceLogEntry['severidad'], string> = { verde: '#10b981', amarillo: '#f59e0b', rojo: '#ef4444' }
const SEV_LABEL: Record<MaintenanceLogEntry['severidad'], string> = {
  verde: 'Condición 1',
  amarillo: 'Condición 2',
  rojo: 'Condición 3',
}

/** Tendencia de la condición (severidad del historial) + trazabilidad de cambios. */
function TendenciaCondicion({ log, equipment }: { log: MaintenanceLogEntry[]; equipment: Equipment }) {
  // Serie cronológica ascendente (el historial llega en orden descendente).
  const serie = useMemo(() => [...log].sort((a, b) => a.fecha.getTime() - b.fecha.getTime()), [log])

  // Trazabilidad: puntos donde la condición (severidad) cambia respecto al anterior.
  const cambios = useMemo(() => {
    const out: { fecha: Date; from: MaintenanceLogEntry['severidad']; to: MaintenanceLogEntry['severidad'] }[] = []
    for (let i = 1; i < serie.length; i++) {
      const prev = serie[i - 1]
      const cur = serie[i]
      if (prev && cur && prev.severidad !== cur.severidad) out.push({ fecha: cur.fecha, from: prev.severidad, to: cur.severidad })
    }
    return out.reverse()
  }, [serie])

  const condActual = equipment.fichaTecnica?.condicion

  // Serie de severidad (Cond. 1/2/3) en el tiempo con el mismo look echarts que
  // Mediciones: línea escalonada + puntos coloreados por condición + ejes rotulados.
  const condData = serie.map((e) => ({
    value: [e.fecha.getTime(), SEV_VAL[e.severidad]] as [number, number],
    itemStyle: { color: SEV_HEX[e.severidad] },
    hallazgo: e.hallazgo,
    sevLabel: SEV_LABEL[e.severidad],
  }))
  const condOption = {
    backgroundColor: 'transparent',
    grid: { left: 8, right: 14, top: 12, bottom: 18, containLabel: true },
    tooltip: {
      trigger: 'axis' as const,
      axisPointer: { type: 'line' as const, lineStyle: { color: MC_AXIS, type: 'dashed', width: 1 } },
      formatter: (params: any) => {
        const arr = Array.isArray(params) ? params : [params]
        const p = arr[0]
        if (!p) return ''
        const fecha = new Date(p.value?.[0]).toLocaleDateString()
        const cond = p.data?.sevLabel ?? ''
        const hallazgo = p.data?.hallazgo ? `<div style="font-size:11px">${p.data.hallazgo}</div>` : ''
        return `<div style="font-size:11px;color:#64748b;margin-bottom:2px">${fecha}</div><strong>${cond}</strong>${hallazgo}`
      },
    },
    xAxis: {
      type: 'time' as const,
      axisLine: { lineStyle: { color: MC_GRID } },
      axisTick: { show: true, lineStyle: { color: MC_GRID }, length: 3 },
      axisLabel: {
        color: MC_AXIS,
        fontSize: 9,
        hideOverlap: true,
        formatter: (v: number) => new Date(v).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value' as const,
      min: 0.5,
      max: 3.5,
      interval: 1,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: {
        color: MC_AXIS,
        fontSize: 9,
        formatter: (v: number) => (v === 1 ? 'Cond 1' : v === 2 ? 'Cond 2' : v === 3 ? 'Cond 3' : ''),
      },
      splitLine: { lineStyle: { color: MC_GRID, type: 'dashed' as const } },
    },
    series: [
      {
        type: 'line' as const,
        step: 'end' as const,
        data: condData,
        symbolSize: 7,
        lineStyle: { color: '#94a3b8', width: 2 },
        areaStyle: { color: 'rgba(148,163,184,0.12)' },
      },
    ],
  }

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">
            Tendencia de condición{' '}
            <span className="text-caption font-normal text-muted-foreground">(historial NFPA 70B)</span>
          </div>
          <div className="text-xs text-muted-foreground">
            Actual: {condActual ? `Cond. ${condActual}` : '—'}
          </div>
        </div>

        {serie.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground italic">
            Sin historial para calcular la tendencia. Registra inspecciones en la Ficha NFPA 70B.
          </p>
        ) : (
          <>
            <div className="mt-3">
              <ReactECharts option={condOption} style={{ height: 150, width: '100%' }} notMerge opts={{ renderer: 'canvas' }} />
            </div>
            <div className="flex items-center justify-between text-caption text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <span className="inline-flex items-center gap-1"><CondDot cond={1} />Cond 1 (mejor)</span>
                <span className="inline-flex items-center gap-1"><CondDot cond={2} />2</span>
                <span className="inline-flex items-center gap-1"><CondDot cond={3} />3 (peor)</span>
              </span>
              <span>{serie.length} registro(s)</span>
            </div>
          </>
        )}

        <div className="mt-3 border-t pt-2">
          <div className="text-xs font-medium mb-1">Trazabilidad de cambios</div>
          {cambios.length === 0 ? (
            <p className="text-caption text-muted-foreground">Sin cambios de condición registrados.</p>
          ) : (
            <ul className="space-y-0.5">
              {cambios.slice(0, 6).map((c, i) => (
                <li key={`${c.fecha.getTime()}-${i}`} className="text-caption text-muted-foreground">
                  {c.fecha.toLocaleDateString()} · {SEV_LABEL[c.from]} →{' '}
                  <span className="font-medium text-foreground">{SEV_LABEL[c.to]}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1 text-caption text-muted-foreground">
            Última actualización de la ficha: {equipment.updatedAt ? new Date(equipment.updatedAt).toLocaleString() : '—'}
          </p>
        </div>
      </CardContent>
    </Card>
  )
}

type MedicionDraft = {
  fecha: string
  contexto: Medicion['contexto']
  tecnico: string
  nota: string
  valores: Record<string, string>
}
function emptyMedicionDraft(): MedicionDraft {
  return { fecha: new Date().toISOString().slice(0, 10), contexto: 'proceso', tecnico: '', nota: '', valores: {} }
}
const CTX_COLOR: Record<Medicion['contexto'], string> = { proceso: '#2563eb', reposo: '#94a3b8' }

function fmtNum(v: number): string {
  return Math.abs(v) >= 100 ? v.toFixed(0) : dec1(v)
}

/** Evento de intervención de mantenimiento para marcar sobre la tendencia. */
export type IntervencionEvento = {
  fecha: Date
  label: string
  tipo: WorkOrder['tipo'] | MaintenanceLogEntry['tipo']
  origen: 'ot' | 'historial'
}

// Colores legibles en tema claro y oscuro (no dependen de currentColor).
const MC_AXIS = '#64748b' //  slate-500 — ejes/etiquetas
const MC_GRID = 'rgba(100,116,139,0.16)' // gridlines tenues
const MC_EVENT = '#7c3aed' // violet-600 — intervención
const MC_LIMIT = '#ef4444' // red-500 — umbral NFPA

function shortLabel(s: string, n = 16): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s
}

/**
 * Gráfico de tendencia de una métrica (echarts): área suave translúcida por
 * contexto (proceso/reposo), marcadores verticales de intervención (OT cerradas
 * + historial) y línea de umbral NFPA. Sostiene la lectura RCM "antes/después de
 * la intervención" + la variación del período. Reemplaza el SVG plano anterior.
 */
function MetricChart({
  rows,
  campo,
  eventos,
  umbral,
}: {
  rows: Medicion[]
  campo: CampoMedicion
  eventos: IntervencionEvento[]
  umbral?: { min?: number; max?: number }
}) {
  const pts = rows
    .map((r) => ({ t: r.fecha.getTime(), v: r.valores[campo.id], ctx: r.contexto, fecha: r.fecha }))
    .filter((p) => typeof p.v === 'number') as { t: number; v: number; ctx: Medicion['contexto']; fecha: Date }[]
  if (pts.length === 0) {
    return <p className="py-6 text-center text-sm italic text-muted-foreground">Sin datos de {campo.label} todavía.</p>
  }

  // Rango Y: encierra los datos y, si la familia define umbral, también el límite
  // (para ver la cercanía al máximo/mínimo NFPA). Si no hay umbral, escala a los
  // datos para resaltar la fluctuación.
  const vals = pts.map((p) => p.v)
  let yMin = Math.min(...vals)
  let yMax = Math.max(...vals)
  if (umbral?.max != null) yMax = Math.max(yMax, umbral.max)
  if (umbral?.min != null) yMin = Math.min(yMin, umbral.min)
  const pad = (yMax - yMin) * 0.12 || 1
  yMin -= pad
  yMax += pad

  const procesoData = pts.filter((p) => p.ctx === 'proceso').map((p) => [p.t, p.v] as [number, number])
  const reposoData = pts.filter((p) => p.ctx === 'reposo').map((p) => [p.t, p.v] as [number, number])

  // Variación del período (primer → último punto, cronológico).
  const ordered = [...pts].sort((a, b) => a.t - b.t)
  const first = ordered[0]!
  const last = ordered[ordered.length - 1]!
  const tieneVariacion = ordered.length >= 2 && last.t > first.t
  const delta = last.v - first.v
  const pct = first.v !== 0 ? (delta / Math.abs(first.v)) * 100 : null
  const dias = (last.t - first.t) / 86_400_000
  const meses = dias / 30.44
  const periodo = meses < 1.5 ? `${Math.round(dias)} días` : `${dec(meses, meses < 6 ? 1 : 0)} meses`
  const sobreLimite = umbral?.max != null && last.v > umbral.max
  const bajoLimite = umbral?.min != null && last.v < umbral.min

  // markLines: intervenciones (verticales) + umbral (horizontales). Se concatenan
  // como union para que TS no fuerce una sola forma de ítem.
  const eventLines = eventos.map((e) => ({
    xAxis: e.fecha.getTime(),
    lineStyle: { color: MC_EVENT, type: 'dashed' as const, width: 1 },
    label: {
      show: true,
      formatter: shortLabel(e.label),
      color: MC_EVENT,
      fontSize: 9,
      position: 'end' as const,
      padding: [2, 3] as [number, number],
      backgroundColor: 'rgba(124,58,237,0.10)',
      borderRadius: 3,
    },
  }))
  const limitLines: Record<string, unknown>[] = []
  if (umbral?.max != null)
    limitLines.push({
      yAxis: umbral.max,
      lineStyle: { color: MC_LIMIT, type: 'dashed', width: 1 },
      label: { show: true, formatter: `máx ${fmtNum(umbral.max)} ${campo.unidad}`.trim(), color: MC_LIMIT, fontSize: 9, position: 'insideEndTop' },
    })
  if (umbral?.min != null)
    limitLines.push({
      yAxis: umbral.min,
      lineStyle: { color: MC_LIMIT, type: 'dashed', width: 1 },
      label: { show: true, formatter: `mín ${fmtNum(umbral.min)} ${campo.unidad}`.trim(), color: MC_LIMIT, fontSize: 9, position: 'insideEndBottom' },
    })
  const markData = [...eventLines, ...limitLines]

  const procesoSeries = {
    name: 'En proceso',
    type: 'line' as const,
    data: procesoData,
    smooth: 0.4,
    showSymbol: true,
    symbolSize: 5,
    connectNulls: false,
    lineStyle: { color: CTX_COLOR.proceso, width: 2 },
    itemStyle: { color: CTX_COLOR.proceso },
    areaStyle: {
      color: {
        type: 'linear' as const,
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: 'rgba(37,99,235,0.30)' },
          { offset: 1, color: 'rgba(37,99,235,0.02)' },
        ],
      },
    },
  }
  const reposoSeries = {
    name: 'En reposo',
    type: 'line' as const,
    data: reposoData,
    smooth: 0.4,
    showSymbol: true,
    symbolSize: 4,
    connectNulls: false,
    lineStyle: { color: CTX_COLOR.reposo, width: 1.5, type: 'dashed' as const },
    itemStyle: { color: CTX_COLOR.reposo },
  }

  // El markLine cuelga de la primera serie con datos (proceso si existe).
  const markLine = { symbol: ['none', 'none'] as [string, string], silent: true, animation: false, data: markData }
  const series: any[] = []
  if (procesoData.length > 0) series.push({ ...procesoSeries, markLine })
  if (reposoData.length > 0) series.push(series.length === 0 ? { ...reposoSeries, markLine } : reposoSeries)

  const option = {
    backgroundColor: 'transparent',
    grid: { left: 8, right: 16, top: 30, bottom: 18, containLabel: true },
    legend: {
      show: true,
      top: 0,
      right: 0,
      icon: 'roundRect',
      itemWidth: 12,
      itemHeight: 8,
      textStyle: { color: MC_AXIS, fontSize: 10 },
    },
    tooltip: {
      trigger: 'axis' as const,
      axisPointer: { type: 'line' as const, lineStyle: { color: MC_AXIS, type: 'dashed', width: 1 } },
      formatter: (params: any) => {
        const arr = Array.isArray(params) ? params : [params]
        if (arr.length === 0) return ''
        const ts = arr[0]?.value?.[0] as number
        const fecha = new Date(ts).toLocaleDateString()
        const filas = arr
          .filter((p: any) => p.value?.[1] != null)
          .map(
            (p: any) =>
              `<span style="color:${p.color}">●</span> ${p.seriesName}: <strong>${fmtNum(p.value[1])}</strong> ${campo.unidad}`,
          )
          .join('<br/>')
        return `<div style="font-size:11px;color:#64748b;margin-bottom:2px">${fecha}</div>${filas}`
      },
    },
    xAxis: {
      type: 'time' as const,
      axisLine: { lineStyle: { color: MC_GRID } },
      axisTick: { show: true, lineStyle: { color: MC_GRID }, length: 3 },
      axisLabel: {
        color: MC_AXIS,
        fontSize: 9,
        hideOverlap: true,
        formatter: (v: number) => new Date(v).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'value' as const,
      name: campo.unidad,
      min: yMin,
      max: yMax,
      nameTextStyle: { color: MC_AXIS, fontSize: 9, align: 'left' as const },
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: MC_AXIS, fontSize: 9, formatter: (v: number) => fmtNum(v) },
      splitLine: { lineStyle: { color: MC_GRID, type: 'dashed' as const } },
    },
    series,
  }

  return (
    <div>
      {tieneVariacion && (
        <div className={`mb-1 text-xs ${sobreLimite || bajoLimite ? 'font-medium text-ink-crit' : ''}`}>
          <span className="font-medium">
            {fmtNum(first.v)} → {fmtNum(last.v)} {campo.unidad}
          </span>{' '}
          <span className={delta > 0 ? 'text-ink-warn' : delta < 0 ? 'text-ink-ok' : 'text-muted-foreground'}>
            {delta >= 0 ? '▲' : '▼'}{' '}
            {pct != null ? `${delta >= 0 ? '+' : ''}${pct.toFixed(0)}%` : `${delta >= 0 ? '+' : ''}${fmtNum(delta)} ${campo.unidad}`}
          </span>{' '}
          <span className="text-muted-foreground">en {periodo}</span>
          {sobreLimite && (
            <span className="ml-1 inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" />sobre el límite NFPA</span>
          )}
          {bajoLimite && (
            <span className="ml-1 inline-flex items-center gap-1"><AlertTriangle className="h-3 w-3" />bajo el mínimo NFPA</span>
          )}
        </div>
      )}
      <ReactECharts option={option} style={{ height: 240, width: '100%' }} notMerge opts={{ renderer: 'canvas' }} />
      {eventos.length > 0 && (
        <ul className="mt-1 space-y-0.5">
          {eventos.map((e, i) => (
            <li key={`${e.fecha.getTime()}-${i}`} className="flex items-center gap-1.5 text-caption text-muted-foreground">
              <span className="inline-block h-2 w-2 shrink-0 rounded-ctl" style={{ background: MC_EVENT }} />
              <span className="tabular-nums">{e.fecha.toLocaleDateString()}</span>
              <span className="text-foreground">· {e.label}</span>
              <span className="capitalize">({e.tipo})</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** Sparkline de una serie (un campo) con líneas separadas por contexto proceso/reposo. */
function SerieCampo({ rows, campo }: { rows: Medicion[]; campo: CampoMedicion }) {
  const pts = rows
    .map((r, i) => ({ i, v: r.valores[campo.id], ctx: r.contexto }))
    .filter((p) => typeof p.v === 'number') as { i: number; v: number; ctx: Medicion['contexto'] }[]
  if (pts.length === 0) {
    return (
      <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
        <span className="w-32 shrink-0 truncate">{campo.label}</span>
        <span className="flex-1 italic">sin datos</span>
      </div>
    )
  }
  const vals = pts.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const W = 160
  const H = 32
  const P = 4
  const n = rows.length
  const x = (i: number) => (n <= 1 ? W / 2 : P + (i / (n - 1)) * (W - 2 * P))
  const y = (v: number) => (max === min ? H / 2 : H - P - ((v - min) / (max - min)) * (H - 2 * P))
  const lineFor = (ctx: Medicion['contexto']) =>
    // Puntos de una polyline SVG: el separador decimal tiene que ser punto.
    pts.filter((p) => p.ctx === ctx).map((p) => `${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ') // decimal-tecnico
  const last = pts[pts.length - 1]
  return (
    <div className="flex items-center gap-2 py-1">
      <span className="w-32 shrink-0 text-xs truncate" title={campo.label}>
        {campo.label}
      </span>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="flex-1 h-8" role="img" aria-label={campo.label}>
        {(['proceso', 'reposo'] as const).map((ctx) => {
          const pl = lineFor(ctx)
          return pl.includes(' ') ? (
            <polyline key={ctx} points={pl} fill="none" stroke={CTX_COLOR[ctx]} strokeOpacity={0.7} strokeWidth={1.5} />
          ) : null
        })}
        {pts.map((p) => (
          <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={2.5} fill={CTX_COLOR[p.ctx]} />
        ))}
      </svg>
      <span className="w-20 shrink-0 text-right text-xs tabular-nums">
        {last?.v} <span className="text-muted-foreground">{campo.unidad}</span>
      </span>
    </div>
  )
}

/** Pestaña Mediciones — bitácora de comportamiento + tendencias (solo favoritos). */
function MedicionesTab({ equipment, canEdit }: { equipment: Equipment; canEdit: boolean }) {
  const campos = medicionesDe(equipment)
  const [rows, setRows] = useState<Medicion[]>([])
  const [loading, setLoading] = useState(false)
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draft, setDraft] = useState<MedicionDraft>(emptyMedicionDraft)
  const [metricId, setMetricId] = useState<string>('')
  const [eventos, setEventos] = useState<IntervencionEvento[]>([])

  // Campos que ya tienen al menos un dato (para el gráfico y el selector).
  const camposConDatos = campos.filter((c) => rows.some((r) => typeof r.valores[c.id] === 'number'))
  const metricSel = camposConDatos.find((c) => c.id === metricId) ?? camposConDatos[0]
  // Umbral NFPA del campo (si la familia lo define en el protocolo) → línea límite.
  const umbral = metricSel ? checklistDe(equipment).find((t) => t.id === metricSel.id)?.rango : undefined

  useEffect(() => {
    let alive = true
    setLoading(true)
    getMediciones(equipment.id)
      .then((r) => {
        if (alive) setRows(r)
      })
      .catch((err) => {
        if (alive) setRows([])
        logger.error('Error cargando mediciones', err instanceof Error ? err : new Error(String(err)))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [equipment.id])

  // Intervenciones (OT cerradas + historial correctivo/preventivo/predictivo) →
  // marcadores verticales sobre la tendencia para leer el "antes/después".
  useEffect(() => {
    let alive = true
    Promise.all([getWorkOrders(equipment.id), getMaintenanceLog(equipment.id)])
      .then(([wos, mlog]) => {
        if (!alive) return
        const OT_INTERV = new Set<WorkOrder['tipo']>(['correctivo', 'preventivo', 'predictivo', 'mejora'])
        const LOG_INTERV = new Set<MaintenanceLogEntry['tipo']>(['correctivo', 'preventivo', 'predictivo'])
        const deOt: IntervencionEvento[] = wos
          .filter((w) => w.estado === 'cerrada' && !!w.fechaCierre && OT_INTERV.has(w.tipo))
          .map((w) => ({ fecha: new Date(w.fechaCierre as string), label: w.titulo || w.tipo, tipo: w.tipo, origen: 'ot' }))
        const deLog: IntervencionEvento[] = mlog
          .filter((e) => LOG_INTERV.has(e.tipo))
          .map((e) => ({ fecha: e.fecha, label: e.hallazgo || e.tipo, tipo: e.tipo, origen: 'historial' }))
        setEventos([...deOt, ...deLog].sort((a, b) => a.fecha.getTime() - b.fecha.getTime()))
      })
      .catch((err) => {
        if (alive) setEventos([])
        logger.error('Error cargando intervenciones para tendencia', err instanceof Error ? err : new Error(String(err)))
      })
    return () => {
      alive = false
    }
  }, [equipment.id])

  async function guardar() {
    const valores: Record<string, number> = {}
    for (const c of campos) {
      const raw = draft.valores[c.id]
      const num = raw == null || raw.trim() === '' ? NaN : Number(raw)
      if (Number.isFinite(num)) valores[c.id] = num
    }
    if (Object.keys(valores).length === 0) {
      alert('Anota al menos un valor.')
      return
    }
    setSaving(true)
    try {
      await addMedicion({
        equipmentId: equipment.id,
        hierarchyNodeId: equipment.hierarchyNodeId,
        fecha: new Date(draft.fecha),
        contexto: draft.contexto,
        tecnico: draft.tecnico.trim() || undefined,
        valores,
        nota: draft.nota.trim() || undefined,
      })
      setRows(await getMediciones(equipment.id))
      setAdding(false)
      setDraft(emptyMedicionDraft())
    } catch (err) {
      logger.error('Error guardando medición', err instanceof Error ? err : new Error(String(err)))
      alert('No se pudo guardar la medición.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-semibold">
            Tendencias de comportamiento{' '}
            <span className="text-caption font-normal text-muted-foreground">· {FAMILIA_LABEL[familiaDe(equipment)]}</span>
          </div>
          {canEdit && !adding && (
            <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> Registrar medición
            </Button>
          )}
        </div>

        {adding && (
          <div className="rounded-card border bg-muted p-3 space-y-3">
            <div className="grid md:grid-cols-3 gap-2">
              <div>
                <label className="text-xs text-muted-foreground">Fecha</label>
                <Input type="date" value={draft.fecha} onChange={(e) => setDraft((d) => ({ ...d, fecha: e.target.value }))} />
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Contexto</label>
                <div className="inline-flex rounded-ctl border overflow-hidden mt-1">
                  {(['proceso', 'reposo'] as const).map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, contexto: c }))}
                      className={`px-3 py-1.5 text-xs capitalize ${draft.contexto === c ? 'bg-primary text-primary-foreground' : 'bg-background text-muted-foreground'}`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-xs text-muted-foreground">Técnico</label>
                <Input value={draft.tecnico} onChange={(e) => setDraft((d) => ({ ...d, tecnico: e.target.value }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {campos.map((c) => (
                <div key={c.id}>
                  <label className="text-xs text-muted-foreground">
                    {c.label} ({c.unidad})
                  </label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    value={draft.valores[c.id] ?? ''}
                    onChange={(e) => setDraft((d) => ({ ...d, valores: { ...d.valores, [c.id]: e.target.value } }))}
                  />
                </div>
              ))}
            </div>
            <Input
              placeholder="Nota (opcional)…"
              value={draft.nota}
              onChange={(e) => setDraft((d) => ({ ...d, nota: e.target.value }))}
            />
            <div className="flex items-center gap-2">
              <Button size="sm" onClick={guardar} disabled={saving}>
                <Check className="h-3.5 w-3.5 mr-1.5" /> {saving ? 'Guardando…' : 'Guardar medición'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAdding(false)
                  setDraft(emptyMedicionDraft())
                }}
                disabled={saving}
              >
                <X className="h-3.5 w-3.5 mr-1.5" /> Cancelar
              </Button>
            </div>
          </div>
        )}

        {loading ? (
          <p className="text-sm text-muted-foreground italic">Cargando…</p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground italic">
            Sin mediciones todavía. Registra corriente por fase, temperatura (proceso/reposo), vibración… y se arma la
            tendencia de comportamiento.
          </p>
        ) : (
          <>
            {metricSel && (
              <div className="rounded-card border bg-muted p-2">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <div className="text-xs font-medium">
                    {metricSel.label} <span className="text-muted-foreground">({metricSel.unidad})</span>
                  </div>
                  <select
                    value={metricSel.id}
                    onChange={(e) => setMetricId(e.target.value)}
                    className="rounded-ctl border bg-background px-2 py-1 text-xs"
                    aria-label="Métrica a graficar"
                  >
                    {camposConDatos.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <MetricChart rows={rows} campo={metricSel} eventos={eventos} umbral={umbral} />
              </div>
            )}
            <div className="text-caption font-medium tracking-wide text-muted-foreground">Todas las series</div>
            <div className="divide-y">
              {campos.map((c) => (
                <SerieCampo key={c.id} rows={rows} campo={c} />
              ))}
            </div>
            <div className="flex items-center gap-3 text-caption text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: CTX_COLOR.proceso }} /> proceso
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: CTX_COLOR.reposo }} /> reposo
              </span>
              <span>· {rows.length} medición(es)</span>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

/** Chip de órdenes de trabajo abiertas del equipo (rojo si hay vencidas). */
function OtBadge({ ot }: { ot?: OtCount }) {
  if (!ot || ot.abiertas === 0) return null
  const danger = ot.vencidas > 0
  return (
    <span
      title={`${ot.abiertas} OT abierta(s)${ot.vencidas > 0 ? ` · ${ot.vencidas} vencida(s)` : ''}`}
      className={`inline-flex items-center gap-0.5 text-caption font-medium ${danger ? 'text-ink-crit' : 'text-brand-ink'}`}
    >
      <Wrench className="h-3 w-3" />
      {ot.abiertas}
      {ot.vencidas > 0 ? `·${ot.vencidas}!` : ''}
    </span>
  )
}

/** Materiales · repuestos del equipo (N:M) + buscador embebido para vincular/desvincular. */
function RecursosRepuestos({ equipment, canEdit, buscarInicial }: { equipment: Equipment; canEdit: boolean; buscarInicial?: string }) {
  const nodeId = equipment.hierarchyNodeId
  const [reloadKey, setReloadKey] = useState(0)
  const { repuestos, loading } = useRepuestosDeEquipo(nodeId, reloadKey)
  // «Solicitar repuestos»: uno o varios de este equipo de una vez. El stock se lee al abrir.
  const [solicitarOpen, setSolicitarOpen] = useState(false)
  const { crearSolicitud } = useSolicitudes()
  const usuario = useAuthStore((s) => s.user)
  const { toast } = useToast()
  const piezasSolicitables = useMemo<PiezaSolicitable[]>(() => repuestos.map((r) => ({
    clave: r.id, codigoSAP: r.codigoSAP, textoBreve: r.nombre, codigoFabricante: r.codigoFabricante,
    nombresComunes: (r.doc as { nombresComunes?: string[] }).nombresComunes,
    comun: esComun({ rowKey: r.id, codigoSAP: r.codigoSAP, comunEn: (r.doc as { comunEn?: unknown[] }).comunEn }),
    cantidadPorMaquina: r.cantidadPorMaquina,
  })), [repuestos])
  const nombreEquipo = formatNombreSAP(equipment.nombre).nombre || equipment.nombre
  const crearVarias = async (lineas: NuevaSolicitud[]) => {
    for (const l of lineas) await crearSolicitud(l, usuario?.id ?? 'anon', usuario?.nombre ?? 'Anónimo')
    setSolicitarOpen(false)
    toast({
      title: `${lineas.length} ${lineas.length === 1 ? 'solicitud creada' : 'solicitudes creadas'}`,
      description: `${lineas.reduce((a, l) => a + l.cantidad, 0)} unidades para ${nombreEquipo}. Quedan en Repuestos → «Solicitudes».`,
      variant: 'success',
    })
  }
  const [despieceAbierto, setDespieceAbierto] = useState(false)
  // Grupos del despiece desplegados, por nombre. Un grupo junta piezas DISTINTAS que se
  // llaman igual (los 58 «Soporte» tienen 58 códigos de fabricante): hay que poder abrirlo.
  const [gruposAbiertos, setGruposAbiertos] = useState<Set<string>>(() => new Set())
  const alternarGrupo = (clave: string) =>
    setGruposAbiertos((prev) => {
      const next = new Set(prev)
      if (next.has(clave)) next.delete(clave)
      else next.add(clave)
      return next
    })
  const [filtro, setFiltro] = useState(buscarInicial ?? '')
  /*
   * Sincronizar y no solo inicializar: `useState(derivado)` CONGELA el primer valor. Si con el
   * expediente de este mismo equipo abierto se llega desde OTRO repuesto, la lista se quedaba
   * filtrada por la pieza anterior.
   */
  useEffect(() => {
    if (buscarInicial != null) setFiltro(buscarInicial)
  }, [buscarInicial])
  const particionTotal = useMemo(() => particionarRepuestosDeEquipo(repuestos), [repuestos])
  const particion = useMemo(
    () => (filtro.trim() ? particionarRepuestosDeEquipo(filtrarRepuestosDeEquipo(repuestos, filtro)) : particionTotal),
    [repuestos, filtro, particionTotal],
  )
  const filtrando = filtro.trim().length > 0
  // Buscando algo, esconder el despiece es esconder la mitad de los resultados.
  const verDespiece = despieceAbierto || filtrando
  const sinResultados = filtrando && particion.bom.length === 0 && particion.despiece.length === 0

  /*
   * Exportar la lista de materiales para cargarla en SAP (IB01).
   *
   * Usa las MISMAS funciones que el exportador del módulo Repuestos
   * (`buildBomIB01` + `exportBomIB01ToExcel`), así que el archivo que sale de
   * acá es el mismo que sale de allá. Lo que cambia es no tener que ir a
   * buscar el equipo de nuevo en el otro módulo.
   *
   * Va sobre `particionTotal.bom`, no sobre lo filtrado: un filtro es para
   * mirar, no para decidir qué lleva la máquina.
   */
  const opcionesBom = useMemo(() => opcionesBomDesdeEquipo(equipment), [equipment])
  const puedeExportarBom = opcionesBom !== null && particionTotal.bom.length > 0
  // Sobre la lista entera, no la filtrada: es lo que va a salir en el Excel.
  const bomSinCantidad = useMemo(() => contarSinCantidad(particionTotal.bom), [particionTotal])

  function exportarBom() {
    if (!opcionesBom) return
    exportBomIB01ToExcel(buildBomIB01(particionTotal.bom.map((r) => r.doc), opcionesBom))
  }
  const [adding, setAdding] = useState(false)
  const [maestro, setMaestro] = useState<RepuestoMaestroItem[] | null>(null)
  const [loadingMaestro, setLoadingMaestro] = useState(false)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)

  /*
   * Los favoritos son los MISMOS que los del modulo Repuestos: se guardan en
   * `repuestoFavs` del usuario, keyed por la identidad estable de la pieza
   * (`identidadDeRepuesto.ts`). Marcar aqui un material se ve marcado alla, que es
   * lo que uno espera de "mis favoritos" — no una segunda lista paralela.
   */
  const userId = useAuthStore((s) => s.user?.id)
  const { favKeys: favs, toggleFav } = useRepuestoFavoritos(userId)

  async function openAdd() {
    setAdding(true)
    if (!maestro && !loadingMaestro) {
      setLoadingMaestro(true)
      try {
        setMaestro(await getRepuestosMaestro())
      } catch (e) {
        logger.error('Error cargando maestro de repuestos', e instanceof Error ? e : new Error(String(e)))
      } finally {
        setLoadingMaestro(false)
      }
    }
  }

  const term = q.trim().toLowerCase()
  const linkedIds = new Set(repuestos.map((r) => r.id))
  const resultados = (maestro ?? [])
    .filter((m) => !m.equipos.includes(nodeId ?? '') && !linkedIds.has(m.id))
    .filter((m) => term.length >= 2 && `${m.nombre} ${m.codigoSAP}`.toLowerCase().includes(term))
    .slice(0, 20)

  async function vincular(m: RepuestoMaestroItem) {
    if (!nodeId) return
    setBusy(true)
    try {
      await linkRepuestoEquipo(m.id, nodeId, equipment.codigo)
      setReloadKey((k) => k + 1)
      setQ('')
    } catch (e) {
      if (e instanceof ClaveCanceladaError) return // canceló la clave: no cambió nada
      logger.error('Error vinculando repuesto', e instanceof Error ? e : new Error(String(e)))
      alert('No se pudo vincular el repuesto.')
    } finally {
      setBusy(false)
    }
  }

  async function desvincular(id: string) {
    if (!nodeId || !window.confirm('¿Quitar este repuesto del equipo?')) return
    setBusy(true)
    try {
      await unlinkRepuestoEquipo(id, nodeId)
      setReloadKey((k) => k + 1)
    } catch (e) {
      if (e instanceof ClaveCanceladaError) return // canceló la clave: no cambió nada
      logger.error('Error desvinculando repuesto', e instanceof Error ? e : new Error(String(e)))
      alert('No se pudo quitar el repuesto.')
    } finally {
      setBusy(false)
    }
  }

  // Encabezado del teléfono: la acción principal es Solicitar; sin piezas con SAP pasa a ser
  // Vincular (si hay permiso); sin ninguna de las dos no hay fila. Lo demás va al menú «⋯».
  const tieneSap = repuestos.some((r) => r.codigoSAP.trim())
  const puedeVincular = canEdit && !!nodeId && !adding
  const accionPrincipal: 'solicitar' | 'vincular' | null = tieneSap ? 'solicitar' : puedeVincular ? 'vincular' : null
  const vincularEnMenu = puedeVincular && accionPrincipal === 'solicitar'
  const hayMenuAcciones = vincularEnMenu || puedeExportarBom

  return (
    <Card>
      <CardContent className="p-4 space-y-2">
        {/*
          Teléfono (<sm): título solo en su línea; «Solicitar repuestos» a todo el ancho (la acción
          que deja rastro) y Vincular / Exportar en el menú «⋯». Solo el botón se estira, así que el
          encabezado no desborda con ningún ancho. ≥sm: los botones de siempre, sin cambios.
        */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-0">
          <div className="text-headline font-semibold sm:text-sm">
            Repuestos del equipo{' '}
            {repuestos.length > 0 && (
              <>
                <span className="text-subhead font-normal tabular-nums text-muted-foreground sm:hidden">{repuestos.length}</span>
                <span className="hidden text-xs font-normal text-muted-foreground sm:inline">({repuestos.length})</span>
              </>
            )}
          </div>
          {accionPrincipal && (
            <div className="flex gap-2 sm:hidden">
              {accionPrincipal === 'solicitar' ? (
                <PielButton variant="tinted" size="md" className="min-w-0 flex-1 gap-2" disabled={busy} onClick={() => setSolicitarOpen(true)}>
                  <ClipboardList /> Solicitar repuestos
                </PielButton>
              ) : (
                <PielButton variant="tinted" size="md" className="min-w-0 flex-1 gap-2" disabled={busy} onClick={openAdd}>
                  <Plus /> Vincular repuesto
                </PielButton>
              )}
              {hayMenuAcciones && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Más acciones de repuestos"
                      className="flex size-[44px] shrink-0 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted-foreground/[0.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      <MoreHorizontal className="size-5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="min-w-[13rem]">
                    {vincularEnMenu && (
                      <DropdownMenuItem className="gap-2 py-2" disabled={busy} onClick={openAdd}>
                        <Plus className="size-4 text-muted-foreground" />Vincular repuesto
                      </DropdownMenuItem>
                    )}
                    {puedeExportarBom && (
                      <DropdownMenuItem
                        className="gap-2 py-2"
                        onClick={exportarBom}
                        title={`Descargar la lista de materiales de ${opcionesBom?.equipoCodigo} para cargar en SAP (IB01), centro ${opcionesBom?.centro || 'sin determinar'}`}
                      >
                        <Download className="size-4 text-muted-foreground" />Exportar para SAP (IB01)
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          )}
          <div className="hidden items-center gap-1.5 sm:flex">
            {tieneSap && (
              <Button variant="outline" size="sm" onClick={() => setSolicitarOpen(true)}>
                <ClipboardList className="h-3.5 w-3.5 mr-1.5" /> Solicitar repuestos
              </Button>
            )}
            {canEdit && nodeId && !adding && (
              <Button variant="outline" size="sm" onClick={openAdd}>
                <Plus className="h-3.5 w-3.5 mr-1.5" /> Vincular
              </Button>
            )}
          </div>
        </div>
        <SolicitarVariosSheet open={solicitarOpen} onClose={() => setSolicitarOpen(false)} maquina={nombreEquipo}
                              piezas={piezasSolicitables} cargarStock={leerStockDeBodega} onSubmit={crearVarias} />

        {adding && (
          <div className="space-y-2 rounded-card border bg-muted p-2">
            <Input placeholder="Buscar repuesto por nombre o SAP…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            {loadingMaestro ? (
              <p className="text-xs italic text-muted-foreground">Cargando maestro…</p>
            ) : term.length < 2 ? (
              <p className="text-xs italic text-muted-foreground">Escribe al menos 2 caracteres.</p>
            ) : resultados.length === 0 ? (
              <p className="text-xs italic text-muted-foreground">Sin coincidencias (o ya vinculados).</p>
            ) : (
              <div className="max-h-56 divide-y overflow-y-auto">
                {resultados.map((m) => (
                  <button
                    key={m.id}
                    disabled={busy}
                    onClick={() => vincular(m)}
                    className="flex w-full items-center gap-2 py-1.5 text-left text-sm hover:bg-muted/40 disabled:opacity-50"
                  >
                    <span className="w-28 shrink-0 font-mono text-xs text-muted-foreground">{m.codigoSAP || '—'}</span>
                    <span className="min-w-0 flex-1 truncate">{m.nombre}</span>
                    <Plus className="h-4 w-4 shrink-0 text-primary" />
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setAdding(false)
                  setQ('')
                }}
              >
                Cerrar
              </Button>
            </div>
          </div>
        )}

        {/*
          Con 476 en la lista de materiales y 1.328 de despiece, encontrar una
          pieza scrolleando no es viable. Usa el mismo normalizador que los
          buscadores del módulo Repuestos (sin acentos, con plurales).
        */}
        {repuestos.length > 0 && (
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground sm:left-2 sm:h-3.5 sm:w-3.5" />
            <Input
              value={filtro}
              onChange={(ev) => setFiltro(ev.target.value)}
              placeholder="Buscar por código SAP, nombre o tipo…"
              className="h-11 rounded-full border-0 bg-muted pl-10 text-body sm:h-8 sm:rounded-ctl sm:border sm:border-input sm:bg-background sm:pl-7 sm:text-sm"
              aria-label="Buscar en los materiales del equipo"
            />
          </div>
        )}
        {loading ? (
          <p className="text-sm italic text-muted-foreground">Cargando…</p>
        ) : repuestos.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">
            Sin repuestos vinculados{nodeId ? '' : ' (equipo sin nodo de jerarquía)'}.
          </p>
        ) : (
          <div className="space-y-1">
            {/*
              Antes era UNA lista alfabética con todo mezclado. En la Baader 142
              son 1.804 filas donde lo primero que se ve es «Abrazadera de
              manguera» cuatro veces seguidas, sin código. Los 476 con código SAP
              son la lista de materiales —la que se carga en IB01, con la
              cantidad que lleva la máquina— y los otros 1.328 son despiece del
              fabricante: identifica la pieza en el plano, no se puede pedir.
              Ver services/repuestos/bomDeEquipo.ts.
            */}
            {particion.bom.length > 0 && (
              <>
                <div className="flex flex-wrap items-baseline gap-x-2 pt-1">
                  <span className="text-subhead font-semibold text-muted-foreground sm:text-xs sm:uppercase sm:tracking-wide sm:text-ink-ok">
                    Lista de materiales SAP · {particion.bom.length}
                    {filtrando && ` de ${particionTotal.bom.length}`}
                  </span>
                  <span className="text-footnote text-muted-foreground sm:hidden">
                    Con código y cantidad. Es la que se carga en IB01.
                  </span>
                  <span className="hidden text-caption text-muted-foreground sm:inline">
                    con código y cantidad — es la que se carga en IB01
                  </span>
                  {bomSinCantidad > 0 && (
                    <span
                      className="text-caption font-medium text-ink-warn"
                      title="Sin cantidad cargada en el maestro: «Exportar para SAP» las sube como 1. Corregir en Repuestos → Editar → Cantidad por máquina."
                    >
                      {bomSinCantidad} sin cantidad — salen como 1
                    </span>
                  )}
                  {puedeExportarBom && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={exportarBom}
                      className="ml-auto hidden h-6 px-2 text-caption sm:inline-flex"
                      title={`Descargar la lista de materiales de ${opcionesBom?.equipoCodigo} para cargar en SAP (IB01), centro ${opcionesBom?.centro || 'sin determinar'}`}
                    >
                      <Download className="mr-1 h-3 w-3" /> Exportar para SAP
                    </Button>
                  )}
                </div>
                <div className="divide-y">
                  {particion.bom.map((r) => {
                    const nv = nombreVisible(r.doc)
                    return (
                    <div key={r.id} className={cn('flex min-h-[52px] items-center gap-1 text-sm sm:min-h-0 sm:gap-3 sm:py-2', userId && '-mx-2 sm:mx-0')}>
                      {userId && (
                        <button
                          onClick={() => toggleFav(r)}
                          className={['flex size-[44px] shrink-0 items-center justify-center rounded-full transition sm:size-auto sm:rounded-ctl sm:p-0.5', favs.has(rowKeyDeRepuesto(r)) ? 'text-ink-warn' : 'text-muted-foreground hover:text-ink-warn sm:text-muted-foreground/30'].join(' ')}
                          title={favs.has(rowKeyDeRepuesto(r)) ? 'Quitar de mis favoritos' : 'Marcar como favorito (los mismos de Repuestos)'}
                          aria-label="Favorito"
                          aria-pressed={favs.has(rowKeyDeRepuesto(r))}
                        >
                          <Star className={['h-4 w-4 sm:h-3.5 sm:w-3.5', favs.has(rowKeyDeRepuesto(r)) ? 'fill-current' : ''].join(' ')} />
                        </button>
                      )}
                      {/* Teléfono: código arriba y nombre debajo (hasta 2 líneas), sin la columna fija de 112 px. */}
                      <div className="min-w-0 flex-1 sm:hidden">
                        <span className="block font-mono text-footnote tabular-nums text-muted-foreground">
                          {r.codigoSAP}
                          {typeof r.stockFisico === 'number' ? ` · stock ${r.stockFisico}` : ''}
                        </span>
                        <span className="line-clamp-2 text-body">
                          {nv.esComun && nv.etiquetas.map((et) => (
                            <span key={et} className="mr-1.5 inline-block rounded-ctl bg-muted px-1.5 align-middle text-caption font-medium text-muted-foreground">{et}</span>
                          ))}
                          {nv.esComun ? nv.titulo : formatNombreSAP(r.nombre).nombre || r.nombre}
                          {r.tipo ? <span className="text-caption text-muted-foreground"> · {r.tipo}</span> : null}
                        </span>
                        {nv.oficial && <span className="block truncate text-footnote text-muted-foreground">{nv.oficial}</span>}
                      </div>
                      <span className="hidden w-28 shrink-0 font-mono text-xs tabular-nums text-muted-foreground sm:block">{r.codigoSAP}</span>
                      <span className="hidden min-w-0 flex-1 sm:block">
                        <span className="block truncate">
                          {nv.esComun ? nv.titulo : r.nombre}
                          {r.tipo ? <span className="text-caption text-muted-foreground"> · {r.tipo}</span> : null}
                        </span>
                        {nv.oficial && <span className="block truncate text-caption text-muted-foreground" title={nv.oficial}>{nv.oficial}</span>}
                      </span>
                      {cantidadDePosicion(r.cantidadPorMaquina).real ? (
                        <span
                          className="shrink-0 text-subhead font-semibold tabular-nums text-foreground sm:rounded-ctl sm:bg-muted sm:px-1.5 sm:font-mono sm:text-xs sm:font-normal sm:text-ink-ok"
                          title="Cantidad que lleva la máquina"
                        >
                          ×{r.cantidadPorMaquina}
                        </span>
                      ) : (
                        <span
                          className="shrink-0 rounded-ctl border border-dashed border-border px-1.5 text-caption text-ink-warn"
                          title="Sin cantidad cargada: «Exportar para SAP» la sube como 1"
                        >
                          sin cant.
                        </span>
                      )}
                      {typeof r.stockFisico === 'number' && (
                        <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">stock {r.stockFisico}</span>
                      )}
                      {canEdit && nodeId && (
                        <button
                          disabled={busy}
                          onClick={() => desvincular(r.id)}
                          className="flex size-[44px] shrink-0 items-center justify-center text-muted-foreground hover:text-destructive sm:size-auto sm:p-1"
                          title="Quitar del equipo"
                          aria-label="Quitar repuesto"
                        >
                          <Trash2 className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                        </button>
                      )}
                    </div>
                    )
                  })}
                </div>
              </>
            )}

            {sinResultados && (
              <p className="py-2 text-sm italic text-muted-foreground">
                Ningún material de este equipo coincide con «{filtro.trim()}».
              </p>
            )}

            {particion.despiece.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setDespieceAbierto((v) => !v)}
                  aria-expanded={verDespiece}
                  className="flex w-full flex-wrap items-baseline gap-x-2 border-t pt-2 text-left"
                >
                  <span className="text-xs font-semibold text-muted-foreground">
                    Despiece sin código · {particion.filasSinCodigo}
                    {filtrando && ` de ${particionTotal.filasSinCodigo}`}
                  </span>
                  <span className="text-caption text-muted-foreground">
                    identifica la pieza en el plano; no se puede pedir
                  </span>
                  <ChevronDown
                    className={cn('ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', verDespiece && 'rotate-180')}
                  />
                </button>
                {verDespiece && (
                  <div className="divide-y">
                    {particion.despiece.map((g) => {
                      const clave = g.nombre.toLowerCase()
                      /*
                       * Un grupo NO es un duplicado: son piezas distintas que se llaman
                       * igual, y lo que las distingue es el código de fabricante. Medido en
                       * la 142: de 184 nombres repetidos, 0 con filas idénticas. Por eso la
                       * pieza suelta muestra su código, y el grupo se despliega en códigos.
                       */
                      if (g.veces === 1) {
                        return (
                          <div key={clave} className="flex items-center gap-3 py-2 text-sm">
                            <span className="w-28 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                              {g.codigos[0] || '—'}
                            </span>
                            <span className="min-w-0 flex-1 truncate">
                              {g.nombre}
                              {g.tipo ? <span className="text-caption text-muted-foreground"> · {g.tipo}</span> : null}
                            </span>
                            {canEdit && nodeId && (
                              <button
                                disabled={busy}
                                onClick={() => desvincular(g.ids[0]!)}
                                className="shrink-0 p-1 text-muted-foreground hover:text-destructive"
                                title="Quitar del equipo"
                                aria-label="Quitar repuesto"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        )
                      }
                      const abierto = gruposAbiertos.has(clave)
                      return (
                        <div key={clave}>
                          <button
                            type="button"
                            onClick={() => alternarGrupo(clave)}
                            aria-expanded={abierto}
                            className="flex w-full items-center gap-3 py-2 text-left text-sm"
                            title={`${g.veces} piezas distintas con este nombre: se distinguen por el código de fabricante`}
                          >
                            <span className="w-28 shrink-0 font-mono text-xs tabular-nums text-muted-foreground">
                              {g.veces} códigos
                            </span>
                            <span className="min-w-0 flex-1 truncate">
                              {g.nombre}
                              {g.tipo ? <span className="text-caption text-muted-foreground"> · {g.tipo}</span> : null}
                            </span>
                            <ChevronDown
                              className={cn('h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform', abierto && 'rotate-180')}
                            />
                          </button>
                          {abierto && (
                            <div className="mb-1 ml-2 divide-y border-l pl-3">
                              {g.ids.map((id, i) => (
                                <div key={id} className="flex items-center gap-3 py-1.5 text-sm">
                                  <span className="min-w-0 flex-1 truncate font-mono text-xs tabular-nums">
                                    {g.codigos[i] || '— sin código de fabricante'}
                                  </span>
                                  {canEdit && nodeId && (
                                    <button
                                      disabled={busy}
                                      onClick={() => desvincular(id)}
                                      className="shrink-0 p-1 text-muted-foreground hover:text-destructive"
                                      title="Quitar esta pieza del equipo"
                                      aria-label="Quitar pieza"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
        <p className="text-caption text-muted-foreground">
          Los repuestos se comparten N:M con el maestro; “Vincular” agrega este equipo al repuesto.
        </p>
      </CardContent>
    </Card>
  )
}

/** Rail izquierdo (desktop): ruta del equipo en la jerarquía + cambiar ubicación (admin). */
function UbicacionRail({ equipment, onMoved }: { equipment: Equipment; onMoved?: () => void }) {
  const { isAdmin } = usePermissions()
  const nodeId = equipment.hierarchyNodeId
  const parts = (equipment.hierarchyPath ?? '').split('>').map((s) => s.trim()).filter(Boolean)

  const [moving, setMoving] = useState(false)
  const [cands, setCands] = useState<AreaNode[] | null>(null)
  const [loadingCands, setLoadingCands] = useState(false)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)

  async function openMove() {
    setMoving(true)
    if (!cands && !loadingCands && nodeId) {
      setLoadingCands(true)
      try {
        setCands(await getParentCandidates(nodeId))
      } catch (e) {
        logger.error('Error cargando jerarquía', e instanceof Error ? e : new Error(String(e)))
      } finally {
        setLoadingCands(false)
      }
    }
  }

  const term = q.trim().toLowerCase()
  const resultados = (cands ?? []).filter((c) => term.length >= 2 && c.rutaNombre.toLowerCase().includes(term)).slice(0, 25)

  async function mover(c: AreaNode) {
    if (!nodeId) return
    if (!window.confirm(`Mover "${equipment.nombre}" bajo:\n${c.rutaNombre}\n\nReubica el nodo en la jerarquía SAP y excluye del sync. Conserva repuestos y manuales.`))
      return
    setBusy(true)
    try {
      await moverEquipoEnJerarquia(equipment.id, nodeId, c.id)
      setMoving(false)
      setQ('')
      onMoved?.()
    } catch (e) {
      logger.error('Error moviendo equipo en la jerarquía', e instanceof Error ? e : new Error(String(e)))
      alert('No se pudo mover el equipo. ' + (e instanceof Error ? e.message : ''))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-card border bg-card/95 p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-caption tracking-wide text-muted-foreground">
          <MapPin className="h-3.5 w-3.5" /> Ubicación en la planta
        </span>
        {isAdmin && nodeId && !moving && (
          <button className="text-caption text-primary hover:underline" onClick={openMove}>
            Cambiar
          </button>
        )}
      </div>
      {parts.length === 0 ? (
        <p className="text-xs italic text-muted-foreground">Sin ruta de jerarquía.</p>
      ) : (
        <ol className="space-y-0.5">
          {parts.map((p, i) => {
            const last = i === parts.length - 1
            return (
              <li key={`${i}-${p}`} style={{ paddingLeft: `${i * 12}px` }} className="flex items-start">
                <span className={`text-xs ${last ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>
                  {i > 0 && <span className="mr-1 text-muted-foreground/50">└</span>}
                  {p}
                </span>
              </li>
            )
          })}
        </ol>
      )}

      {moving && (
        <div className="mt-3 space-y-2 rounded-ctl border bg-muted p-2">
          <div className="text-caption font-medium">Mover bajo… (nuevo padre)</div>
          <Input placeholder="Buscar área/equipo destino…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          {loadingCands ? (
            <p className="text-caption italic text-muted-foreground">Cargando jerarquía…</p>
          ) : term.length < 2 ? (
            <p className="text-caption italic text-muted-foreground">Escribe al menos 2 caracteres.</p>
          ) : resultados.length === 0 ? (
            <p className="text-caption italic text-muted-foreground">Sin coincidencias.</p>
          ) : (
            <div className="max-h-60 divide-y overflow-y-auto">
              {resultados.map((c) => (
                <button
                  key={c.id}
                  disabled={busy}
                  onClick={() => mover(c)}
                  className="block w-full py-1.5 text-left text-caption hover:bg-muted/40 disabled:opacity-50"
                  title={c.rutaNombre}
                >
                  {c.rutaNombre}
                </button>
              ))}
            </div>
          )}
          <div className="flex justify-end">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setMoving(false)
                setQ('')
              }}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}

      <p className="mt-3 text-caption text-muted-foreground">
        Origen: jerarquía SAP. {isAdmin ? 'Cambiar reubica el nodo y excluye del sync (conserva repuestos/manuales).' : ''}
      </p>
    </div>
  )
}

function ExpedienteDialog({
  equipment,
  buscarInicial,
  incidents,
  log,
  tab,
  onTabChange,
  isFavorite,
  onToggleFavorite,
  onClose,
  onLightbox,
  canEdit,
  onEdit,
  photoUploading,
  onPhotoUpload,
  onPhotoDelete,
  onAnnotatePhoto,
  notes,
  onAddNote,
  onEditNote,
  onDeleteNote,
}: {
  equipment: Equipment
  /** Filtro con que se abre la lista de materiales (`?q=` de la URL). */
  buscarInicial?: string
  incidents: Incident[]
  log: MaintenanceLogEntry[]
  tab: string
  onTabChange: (tab: string) => void
  isFavorite: boolean
  onToggleFavorite: () => void
  onClose: () => void
  onLightbox: (url: string) => void
  canEdit: boolean
  onEdit: () => void
  photoUploading: boolean
  onPhotoUpload: (files: FileList | null) => void
  onPhotoDelete: (photoUrl: string) => void
  onAnnotatePhoto: (photoUrl: string) => void
  notes: EquipmentNote[]
  onAddNote: (text: string) => void
  onEditNote: (noteId: string, text: string) => void
  onDeleteNote: (noteId: string) => void
}) {
  const crit = criticidadParaMostrar(equipment)
  const est = ESTADO[equipment.estado]
  const ubicacion = equipment.hierarchyPath || equipment.zoneId
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [generandoPdf, setGenerandoPdf] = useState(false)
  /**
   * El PDF lee la lista de materiales AL PULSAR, no al abrir el expediente.
   *
   * Llamar al hook acá hacía que abrir una Baader leyera sus 1.803 documentos DOS veces —una
   * para la pestaña de materiales y otra por si alguien exportaba—. Este proyecto tiene techo
   * de costos en GCP: una consulta que casi nadie usa no se paga en cada apertura.
   */
  async function exportarExpediente() {
    setGenerandoPdf(true)
    try {
      const nodeId = equipment.hierarchyNodeId
      const repuestos = nodeId ? await leerRepuestosDeEquipo(nodeId) : []
      const materiales = particionarRepuestosDeEquipo(repuestos).bom.map((r) => ({
        codigoSAP: r.codigoSAP,
        textoBreve: r.doc.textoBreve || r.nombre,
        cantidad: r.cantidadPorMaquina,
        // `toUnidadSAP` es la MISMA conversión que usa el export IB01: así la UM del PDF y la
        // del Excel que se carga en SAP no pueden decir cosas distintas.
        unidad: toUnidadSAP(r.doc.unidad),
      }))
      generarReporteEquipo(equipment, incidents, log, {
        materiales,
        qrDataUrl: qrComoPng(qrUrl(equipment.id)),
      })
    } catch (e) {
      logger.error('Error generando el PDF del expediente', e instanceof Error ? e : new Error(String(e)))
    } finally {
      setGenerandoPdf(false)
    }
  }

  // Ciclo de vida + confiabilidad (datos ya existentes)
  const edad = aniosDesde(equipment.fechaInstalacion)
  const vidaUtil = equipment.fichaTecnica?.vidaUtilAnios
  const pctVida = edad != null && vidaUtil ? Math.min(100, Math.round((edad / vidaUtil) * 100)) : null
  const reemplazo =
    equipment.fechaInstalacion && vidaUtil
      ? new Date(new Date(equipment.fechaInstalacion).getTime() + vidaUtil * 365.25 * 86400000)
      : null
  const rel = confiabilidad(incidents)

  // Documentos heredados del nodo de jerarquía (maestro N:M). Los repuestos
  // viven en su propio sub-componente (lista + vincular) para refrescar al enlazar.
  const nodeIds = equipment.hierarchyNodeId ? [equipment.hierarchyNodeId] : []
  const { manuales, loading: manualesLoading } = useManualesDeEquipos(nodeIds)

  // Órdenes de trabajo del equipo
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([])
  const [woLoading, setWoLoading] = useState(false)
  const [woForm, setWoForm] = useState(false)
  const [woSaving, setWoSaving] = useState(false)
  const [woDraft, setWoDraft] = useState<{
    titulo: string
    tipo: WorkOrder['tipo']
    prioridad: WorkOrder['prioridad']
    asignadoA: string
    fechaProgramada: string
    costo: string
    descripcion: string
  }>({ titulo: '', tipo: 'correctivo', prioridad: 'media', asignadoA: '', fechaProgramada: '', costo: '', descripcion: '' })

  // Costo total de mantenimiento del equipo (TCO) = suma de costos de sus OT.
  const tco = workOrders.reduce((s, wo) => s + (wo.costo ?? 0), 0)
  const otConCosto = workOrders.filter((wo) => typeof wo.costo === 'number').length

  useEffect(() => {
    let alive = true
    setWoLoading(true)
    getWorkOrders(equipment.id)
      .then((rows) => {
        if (alive) setWorkOrders(rows)
      })
      .catch((err) => {
        if (alive) setWorkOrders([])
        logger.error('Error cargando órdenes de trabajo', err instanceof Error ? err : new Error(String(err)))
      })
      .finally(() => {
        if (alive) setWoLoading(false)
      })
    return () => {
      alive = false
    }
  }, [equipment.id])

  async function crearOT() {
    if (!woDraft.titulo.trim()) return
    setWoSaving(true)
    try {
      const costoNum = woDraft.costo.trim() ? Number(woDraft.costo) : undefined
      await createWorkOrder({
        equipmentId: equipment.id,
        hierarchyNodeId: equipment.hierarchyNodeId,
        titulo: woDraft.titulo.trim(),
        descripcion: woDraft.descripcion.trim() || undefined,
        tipo: woDraft.tipo,
        prioridad: woDraft.prioridad,
        estado: 'abierta',
        asignadoA: woDraft.asignadoA.trim() || undefined,
        fechaProgramada: woDraft.fechaProgramada || undefined,
        costo: costoNum != null && Number.isFinite(costoNum) ? costoNum : undefined,
      })
      setWorkOrders(await getWorkOrders(equipment.id))
      setWoForm(false)
      setWoDraft({ titulo: '', tipo: 'correctivo', prioridad: 'media', asignadoA: '', fechaProgramada: '', costo: '', descripcion: '' })
    } catch (err) {
      logger.error('Error creando OT', err instanceof Error ? err : new Error(String(err)))
      alert('No se pudo crear la orden de trabajo.')
    } finally {
      setWoSaving(false)
    }
  }

  async function cambiarEstadoOT(wo: WorkOrder, estado: WorkOrder['estado']) {
    try {
      const patch: Partial<WorkOrder> = { estado }
      if (estado === 'cerrada') {
        patch.fechaCierre = new Date().toISOString().slice(0, 10)
        // Capturar/confirmar el costo al cerrar (alimenta el TCO del activo).
        const ingresado = window.prompt('Costo de esta OT (opcional, solo número):', wo.costo != null ? String(wo.costo) : '')
        if (ingresado !== null && ingresado.trim() !== '') {
          const n = Number(ingresado)
          if (Number.isFinite(n)) patch.costo = n
        }
      }
      await updateWorkOrder(wo.id, patch)
      setWorkOrders(await getWorkOrders(equipment.id))
    } catch (err) {
      logger.error('Error actualizando OT', err instanceof Error ? err : new Error(String(err)))
      alert('No se pudo actualizar la orden de trabajo.')
    }
  }

  const [newNoteText, setNewNoteText] = useState('')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editingNoteText, setEditingNoteText] = useState('')

  /*
   * El panel NO scrolleaba en PC con una lista larga (los 476 del BOM de la
   * Baader 142): el contenido quedaba cortado y no habia forma de recorrerlo.
   *
   * Por que: los contenedores del layout usan `min-h-screen`, no `h-screen`, asi
   * que el `h-full` del CTD no resuelve a una altura fija. Sin altura que lo
   * limite, el panel CRECE con el contenido y su `overflow-y-auto` nunca se
   * activa. Y el `body` tiene `overflow: hidden`, asi que tampoco hay scroll de
   * documento que lo salve.
   *
   * Medido inyectando 4.000 px en el panel: pasaba de 710 a 4.482 px de alto,
   * `scrollHeight === clientHeight`, y el body quedaba en 4.573 sin scrollear.
   * Con `lg:sticky lg:top-0 lg:max-h-screen` el panel queda acotado al alto de
   * la ventana y su overflow SI se activa (medido: clientH 1.080, scrollH 4.482).
   *
   * En telefono no aplica: ahi es `fixed inset-0` y ya scrolleaba.
   */
  return (
    <section
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[var(--panel-surface)] dark:bg-background lg:sticky lg:top-0 lg:max-h-screen lg:z-auto lg:w-[44%] lg:min-w-[440px] lg:max-w-[680px] lg:shrink-0 lg:border-l xl:w-[40%]"
      role="dialog"
      aria-modal="true"
    >
      <div className="p-4 md:p-5 space-y-4">
          {/* Encabezado */}
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <button
                  onClick={onToggleFavorite}
                  title={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                  aria-label={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                  className="-m-2.5 flex size-11 shrink-0 items-center justify-center rounded-full"
                >
                  <Star className={`size-5 ${isFavorite ? 'text-ink-warn fill-current' : 'text-muted-foreground'}`} />
                </button>
                {/* Título completo en dos líneas y en formato oración: truncarlo escondía qué equipo es. */}
                <h2 className="text-title3 font-semibold leading-tight line-clamp-2">{formatNombreSAP(equipment.nombre).nombre || equipment.nombre}</h2>
              </div>
              <div className="text-xs text-muted-foreground font-mono">{equipment.codigo}</div>
              {equipment.nombreComun && <div className="text-sm text-muted-foreground truncate">“{equipment.nombreComun}”</div>}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {/* Sin evaluar, la criticidad es el valor con que entró el equipo
                    en la importación, no una clasificación NFPA 70B: se dice, en vez
                    de mostrar una letra que se lee como si alguien la hubiera puesto. */}
                <Badge
                  variant="outline"
                  className={`${criticidadEvaluada(equipment) ? crit.cls : 'border-border text-muted-foreground'} text-xs`}
                  title={criticidadEvaluada(equipment)
                    ? CRIT_INFO[equipment.criticidad].desc
                    : 'Nadie la ha evaluado todavía: es el valor con que se importó el equipo. Se fija editando el equipo.'}
                >
                  Criticidad {crit.nivel}
                  {!criticidadEvaluada(equipment) && ' · sin evaluar'}
                </Badge>
                <Badge variant="outline" className={`${est.cls} text-xs`}>{est.label}</Badge>
                {ubicacion && (
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3.5 w-3.5" /> <span className="line-clamp-1">{ubicacion.split(/\s*[>·]\s*/).map((seg) => formatNombreSAP(seg).nombre || seg).join(' › ')}</span>
                  </span>
                )}
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {/* Las acciones del expediente viven en «⋯»: en 375 px dos botones con texto
                  junto al título lo dejaban en una sola palabra. */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" aria-label="Más acciones" className="flex size-11 items-center justify-center rounded-full bg-muted text-foreground hover:bg-muted-foreground/[0.15] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
                    <MoreHorizontal className="size-5" />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-[12rem]">
                  <DropdownMenuItem className="gap-2 py-2" disabled={generandoPdf} onClick={exportarExpediente}>
                    <Download className="size-4 text-muted-foreground" />{generandoPdf ? 'Armando el PDF…' : 'Descargar PDF'}
                  </DropdownMenuItem>
                  {canEdit && (
                    <DropdownMenuItem className="gap-2 py-2" onClick={onEdit}>
                      <Edit2 className="size-4 text-muted-foreground" />Editar equipo
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
              <button type="button" onClick={onClose} aria-label="Cerrar" className="flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
                <X className="size-5" />
              </button>
            </div>
          </div>

          <Tabs value={tab} onValueChange={onTabChange}>
            <TabsList className="w-full">
              <TabsTrigger value="info">Información</TabsTrigger>
              <TabsTrigger value="ficha">Ficha NFPA 70B</TabsTrigger>
              <TabsTrigger value="protocolo">Protocolo</TabsTrigger>
              <TabsTrigger value="tablero">Tablero</TabsTrigger>
              <TabsTrigger value="recursos" title="Repuestos vinculados al equipo. Los que tienen codigo SAP y cantidad son la lista que se carga en IB01.">Lista de materiales</TabsTrigger>
              <TabsTrigger value="trabajos">Trabajos ({workOrders.length})</TabsTrigger>
              {isFavorite && <TabsTrigger value="mediciones">Mediciones</TabsTrigger>}
              <TabsTrigger value="fotos">Fotos ({equipment.photos?.length || 0})</TabsTrigger>
              <TabsTrigger value="notas">Notas ({notes.length})</TabsTrigger>
              <TabsTrigger value="qr">QR</TabsTrigger>
            </TabsList>

            <TabsContent value="info">
              <div className="space-y-3">
                <Card>
                  <CardContent className="p-4 grid md:grid-cols-2 gap-4">
                    <div>
                      <div className="text-sm text-muted-foreground">Marca</div>
                      <div className="font-medium">{equipment.marca || '—'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Modelo</div>
                      <div className="font-medium">{equipment.modelo || '—'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Número de serie</div>
                      <div className="font-medium">{equipment.numeroSerie || '—'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Tipo</div>
                      <div className="font-medium">{equipment.tipo || '—'}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Familia (NFPA 70B)</div>
                      <div className="font-medium">{FAMILIA_LABEL[familiaDe(equipment)]}</div>
                    </div>
                    <div>
                      <div className="text-sm text-muted-foreground">Estado</div>
                      <div className="font-medium">{est.label}</div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="text-sm text-muted-foreground">Criticidad (NFPA 70B §2.4)</div>
                      <div className="font-medium">
                        {CRIT_INFO[equipment.criticidad].label}{' '}
                        <span className="text-xs font-normal text-muted-foreground">— {CRIT_INFO[equipment.criticidad].desc}</span>
                      </div>
                    </div>
                    <div className="md:col-span-2">
                      <div className="text-sm text-muted-foreground">Descripción</div>
                      <div className="font-medium whitespace-pre-wrap">{equipment.descripcion || '—'}</div>
                    </div>
                  </CardContent>
                </Card>

                {/* Ciclo de vida — solo si hay fecha de instalación o vida útil */}
                {(edad != null || vidaUtil != null) && (
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm font-semibold mb-2">Ciclo de vida</div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground text-xs">Antigüedad</div>
                        <div className="font-medium">{edad != null ? `${dec1(edad)} años` : '—'}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">Vida útil</div>
                        <div className="font-medium">{vidaUtil != null ? `${vidaUtil} años` : '—'}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">Vida consumida</div>
                        <div
                          className={`font-medium ${
                            pctVida != null && pctVida >= 100
                              ? 'text-ink-crit'
                              : pctVida != null && pctVida >= 70
                                ? 'text-ink-warn'
                                : ''
                          }`}
                        >
                          {pctVida != null ? `${pctVida}%` : '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">Reemplazo estimado</div>
                        <div className="font-medium">{reemplazo ? reemplazo.toLocaleDateString() : '—'}</div>
                      </div>
                    </div>
                    {pctVida != null && (
                      <div className="mt-2 h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full ${pctVida >= 100 ? 'bg-fill-critical' : pctVida >= 70 ? 'bg-fill-warning' : 'bg-fill-ok'}`}
                          style={{ width: `${Math.min(100, pctVida)}%` }}
                        />
                      </div>
                    )}
                    {edad == null || vidaUtil == null ? (
                      <p className="mt-2 text-caption text-muted-foreground">
                        Requiere fecha de instalación y vida útil (en la Ficha) para el cálculo.
                      </p>
                    ) : null}
                  </CardContent>
                </Card>

                )}

                {/* Confiabilidad — solo si hay incidencias */}
                {incidents.length > 0 && (
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm font-semibold mb-2">
                      Confiabilidad{' '}
                      <span className="text-caption font-normal text-muted-foreground">(según historial cargado)</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground text-xs">N.º de fallas</div>
                        <div className="font-medium">{rel.fallas}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">MTTR</div>
                        <div className="font-medium">{rel.mttrHoras != null ? `${dec1(rel.mttrHoras)} h` : '—'}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">MTBF</div>
                        <div className="font-medium">{rel.mtbfDias != null ? `${rel.mtbfDias.toFixed(0)} d` : '—'}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">Disponibilidad</div>
                        <div className="font-medium">{rel.disponibilidad != null ? `${dec1(rel.disponibilidad)}%` : '—'}</div>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                )}

                {/* Costo de mantenimiento (TCO) — solo si hay órdenes de trabajo */}
                {workOrders.length > 0 && (
                <Card>
                  <CardContent className="p-4">
                    <div className="text-sm font-semibold mb-2">
                      Costo de mantenimiento (TCO){' '}
                      <span className="text-caption font-normal text-muted-foreground">(según OT con costo)</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-4 text-sm">
                      <div>
                        <div className="text-muted-foreground text-xs">Costo acumulado</div>
                        <div className="font-medium">{formatCosto(tco)}</div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">OT con costo</div>
                        <div className="font-medium">
                          {otConCosto} / {workOrders.length}
                        </div>
                      </div>
                      <div>
                        <div className="text-muted-foreground text-xs">Costo promedio</div>
                        <div className="font-medium">{otConCosto > 0 ? formatCosto(tco / otConCosto) : '—'}</div>
                      </div>
                    </div>
                    <p className="mt-2 text-caption text-muted-foreground">
                      El costo se captura al crear o cerrar una orden de trabajo (pestaña Trabajos).
                    </p>
                  </CardContent>
                </Card>

                )}

                {log.length > 0 && <TendenciaCondicion log={log} equipment={equipment} />}
              </div>
            </TabsContent>

            <TabsContent value="ficha">
              <FichaTecnicaNFPA70B equipment={equipment} incidents={incidents} />
            </TabsContent>

            <TabsContent value="protocolo">
              <Card>
                <CardContent className="p-4">
                  <div className="text-sm font-semibold mb-1">
                    Protocolo de inspección NFPA 70B{' '}
                    <span className="text-caption font-normal text-muted-foreground">
                      · familia {FAMILIA_LABEL[familiaDe(equipment)]}
                    </span>
                  </div>
                  <ul className="divide-y">
                    {checklistDe(equipment).map((t) => (
                      <li key={t.id} className="py-1.5 flex items-start gap-2 text-sm">
                        <Check className="h-3.5 w-3.5 mt-0.5 shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <div>{t.tarea}</div>
                          {t.nota && <div className="text-caption text-muted-foreground">{t.nota}</div>}
                        </div>
                        <span className="text-caption text-muted-foreground shrink-0 whitespace-nowrap">
                          {t.tipo === 'medicion'
                            ? `medición${t.unidad ? ` · ${t.unidad}` : ''}${t.rango ? ` (${t.rango.min ?? ''}${t.rango.min != null && t.rango.max != null ? '–' : ''}${t.rango.max ?? ''})` : ''}`
                            : 'cualitativo'}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-caption text-muted-foreground">
                    Tareas recomendadas por familia (NFPA 70B). Al registrar una inspección en la Ficha se captura el
                    protocolo con valores y rangos. Plantilla de arranque — se afina con el estándar completo / RPTD N°15.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="tablero">
              <TableroExpediente equipment={equipment} />
            </TabsContent>

            <TabsContent value="recursos">
              <div className="space-y-3">
                <RecursosRepuestos equipment={equipment} canEdit={canEdit} buscarInicial={buscarInicial} />

                <Card>
                  <CardContent className="p-4 space-y-2">
                    <div className="text-sm font-semibold">
                      Documentos (manuales · planos · certificados){' '}
                      {manuales.length > 0 && <span className="text-xs font-normal text-muted-foreground">({manuales.length})</span>}
                    </div>
                    {manualesLoading ? (
                      <p className="text-sm text-muted-foreground italic">Cargando…</p>
                    ) : manuales.length === 0 ? (
                      <p className="text-sm text-muted-foreground italic">Sin documentos heredados.</p>
                    ) : (
                      <div className="divide-y">
                        {manuales.map((m) => (
                          <a
                            key={m.id}
                            href={m.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="py-2 flex items-center gap-2 text-sm text-primary hover:underline"
                          >
                            <BookOpen className="h-4 w-4 shrink-0" /> <span className="flex-1 min-w-0 truncate">{m.titulo}</span>
                          </a>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
                <p className="text-caption text-muted-foreground">
                  Repuestos y documentos se heredan del nodo de jerarquía del equipo (maestro N:M).
                </p>
              </div>
            </TabsContent>

            <TabsContent value="trabajos">
              <Card>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-semibold">
                      Órdenes de trabajo{' '}
                      {workOrders.length > 0 && (
                        <span className="text-xs font-normal text-muted-foreground">
                          ({workOrders.length}){tco > 0 ? ` · TCO ${formatCosto(tco)}` : ''}
                        </span>
                      )}
                    </div>
                    {canEdit && !woForm && (
                      <Button variant="outline" size="sm" onClick={() => setWoForm(true)}>
                        <Plus className="h-3.5 w-3.5 mr-1.5" /> Nueva OT
                      </Button>
                    )}
                  </div>

                  {woForm && (
                    <div className="rounded-card border bg-muted p-3 space-y-3">
                      <Input
                        placeholder="Título de la OT…"
                        value={woDraft.titulo}
                        onChange={(e) => setWoDraft((d) => ({ ...d, titulo: e.target.value }))}
                      />
                      <div className="grid md:grid-cols-3 gap-2">
                        <select
                          className="text-sm border rounded-ctl px-2 py-1.5 bg-background"
                          value={woDraft.tipo}
                          onChange={(e) => setWoDraft((d) => ({ ...d, tipo: e.target.value as WorkOrder['tipo'] }))}
                        >
                          {WO_TIPOS.map((t) => (
                            <option key={t.value} value={t.value}>
                              {t.label}
                            </option>
                          ))}
                        </select>
                        <select
                          className="text-sm border rounded-ctl px-2 py-1.5 bg-background"
                          value={woDraft.prioridad}
                          onChange={(e) => setWoDraft((d) => ({ ...d, prioridad: e.target.value as WorkOrder['prioridad'] }))}
                        >
                          <option value="baja">Prioridad baja</option>
                          <option value="media">Prioridad media</option>
                          <option value="alta">Prioridad alta</option>
                          <option value="critica">Prioridad crítica</option>
                        </select>
                        <Input
                          type="date"
                          value={woDraft.fechaProgramada}
                          onChange={(e) => setWoDraft((d) => ({ ...d, fechaProgramada: e.target.value }))}
                        />
                      </div>
                      <div className="grid md:grid-cols-2 gap-2">
                        <Input
                          placeholder="Asignado a (técnico)…"
                          value={woDraft.asignadoA}
                          onChange={(e) => setWoDraft((d) => ({ ...d, asignadoA: e.target.value }))}
                        />
                        <Input
                          type="number"
                          min="0"
                          inputMode="numeric"
                          placeholder="Costo (CLP, opcional)…"
                          value={woDraft.costo}
                          onChange={(e) => setWoDraft((d) => ({ ...d, costo: e.target.value }))}
                        />
                      </div>
                      <Textarea
                        rows={2}
                        placeholder="Descripción…"
                        value={woDraft.descripcion}
                        onChange={(e) => setWoDraft((d) => ({ ...d, descripcion: e.target.value }))}
                      />
                      <div className="flex items-center gap-2">
                        <Button size="sm" onClick={crearOT} disabled={woSaving || !woDraft.titulo.trim()}>
                          <Check className="h-3.5 w-3.5 mr-1.5" /> {woSaving ? 'Guardando…' : 'Crear OT'}
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setWoForm(false)} disabled={woSaving}>
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  )}

                  {woLoading ? (
                    <p className="text-sm text-muted-foreground italic">Cargando…</p>
                  ) : workOrders.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">Sin órdenes de trabajo.</p>
                  ) : (
                    <div className="divide-y">
                      {workOrders.map((wo) => {
                        const we = WO_ESTADO[wo.estado]
                        const wp = WO_PRIORIDAD[wo.prioridad]
                        return (
                          <div key={wo.id} className="py-2.5 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="font-medium text-sm">{wo.titulo}</div>
                                {wo.descripcion && (
                                  <div className="text-xs text-muted-foreground whitespace-pre-wrap">{wo.descripcion}</div>
                                )}
                              </div>
                              <Badge variant="outline" className={`${we.cls} text-xs shrink-0`}>
                                {we.label}
                              </Badge>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-caption text-muted-foreground">
                              <span>{WO_TIPOS.find((t) => t.value === wo.tipo)?.label ?? wo.tipo}</span>
                              <span className={wp.cls}>● {wp.label}</span>
                              {wo.asignadoA && (
                                <span className="inline-flex items-center gap-1"><User className="h-3 w-3" />{wo.asignadoA}</span>
                              )}
                              {wo.fechaProgramada && (
                                <span className="inline-flex items-center gap-1" title="Programada">
                                  <CalendarDays className="h-3 w-3" />{new Date(wo.fechaProgramada).toLocaleDateString()}
                                </span>
                              )}
                              {wo.fechaCierre && (
                                <span className="inline-flex items-center gap-1" title="Cerrada">
                                  <CheckCircle2 className="h-3 w-3" />{new Date(wo.fechaCierre).toLocaleDateString()}
                                </span>
                              )}
                              {typeof wo.costo === 'number' && (
                                <span className="inline-flex items-center gap-1"><DollarSign className="h-3 w-3" />{formatCosto(wo.costo)}</span>
                              )}
                            </div>
                            {canEdit && wo.estado !== 'cerrada' && wo.estado !== 'cancelada' && (
                              <div className="flex items-center gap-1 pt-0.5">
                                {wo.estado === 'abierta' && (
                                  <Button variant="ghost" size="sm" onClick={() => cambiarEstadoOT(wo, 'en_proceso')}>
                                    Tomar
                                  </Button>
                                )}
                                <Button variant="ghost" size="sm" onClick={() => cambiarEstadoOT(wo, 'cerrada')}>
                                  Cerrar
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="text-muted-foreground"
                                  onClick={() => cambiarEstadoOT(wo, 'cancelada')}
                                >
                                  Cancelar
                                </Button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {isFavorite && (
              <TabsContent value="mediciones">
                <MedicionesTab equipment={equipment} canEdit={canEdit} />
              </TabsContent>
            )}

            <TabsContent value="fotos">
              <Card>
                <CardContent className="p-4 space-y-4">
                  {canEdit && (
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-medium">Galería de fotos</h3>
                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => onPhotoUpload(e.target.files)}
                          disabled={photoUploading}
                        />
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => fileInputRef.current?.click()}
                          disabled={photoUploading}
                        >
                          <Plus className="h-4 w-4 mr-2" />
                          {photoUploading ? 'Subiendo…' : 'Agregar fotos'}
                        </Button>
                      </div>
                    </div>
                  )}

                  {equipment.photos && equipment.photos.length > 0 ? (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      {equipment.photos.map((url, idx) => (
                        <div key={url} className="relative group aspect-square rounded-card overflow-hidden border">
                          <img
                            src={url}
                            alt={`Foto ${idx + 1}`}
                            className="h-full w-full object-cover cursor-pointer hover:opacity-90 transition-opacity"
                            onClick={() => onLightbox(url)}
                            loading="lazy"
                          />
                          {canEdit && (
                            <button
                              className="absolute top-1 left-1 p-1 rounded-ctl bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Anotar foto (marcar hallazgos)"
                              aria-label="Anotar foto"
                              onClick={(ev) => {
                                ev.stopPropagation()
                                onAnnotatePhoto(url)
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              className="absolute top-1 right-1 p-1 rounded-ctl bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              title="Eliminar foto"
                              aria-label="Eliminar foto"
                              onClick={(ev) => {
                                ev.stopPropagation()
                                onPhotoDelete(url)
                              }}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <ImageIcon className="h-12 w-12 mx-auto mb-2 opacity-50" />
                      <p>Sin fotos</p>
                      {!canEdit && <p className="text-sm">Las fotos se agregan con permisos de edición.</p>}
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="notas">
              <Card>
                <CardContent className="p-4 space-y-4">
                  <div className="flex items-start gap-2">
                    <Textarea
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Agregar una nota…"
                      rows={2}
                      className="flex-1"
                    />
                    <Button
                      size="sm"
                      onClick={() => {
                        onAddNote(newNoteText)
                        setNewNoteText('')
                      }}
                      disabled={!newNoteText.trim()}
                    >
                      <Plus className="h-4 w-4 mr-1" /> Agregar
                    </Button>
                  </div>

                  {notes.length === 0 ? (
                    <p className="text-sm text-muted-foreground italic">Sin notas todavía.</p>
                  ) : (
                    <div className="space-y-2">
                      {notes.map((n) => (
                        <div key={n.id} className="rounded-card border p-3">
                          {editingNoteId === n.id ? (
                            <div className="space-y-2">
                              <Textarea
                                value={editingNoteText}
                                onChange={(e) => setEditingNoteText(e.target.value)}
                                rows={2}
                              />
                              <div className="flex justify-end gap-1">
                                <Button variant="ghost" size="sm" onClick={() => setEditingNoteId(null)}>
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    onEditNote(n.id, editingNoteText)
                                    setEditingNoteId(null)
                                  }}
                                  disabled={!editingNoteText.trim()}
                                >
                                  <Check className="h-4 w-4 mr-1" /> Guardar
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm whitespace-pre-wrap break-words">{n.text}</div>
                                <div className="text-caption text-muted-foreground mt-1">
                                  {new Date(n.createdAt).toLocaleString()}
                                </div>
                              </div>
                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  className="p-1 text-muted-foreground hover:text-foreground"
                                  title="Editar nota"
                                  aria-label="Editar nota"
                                  onClick={() => {
                                    setEditingNoteId(n.id)
                                    setEditingNoteText(n.text)
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  className="p-1 text-muted-foreground hover:text-destructive"
                                  title="Eliminar nota"
                                  aria-label="Eliminar nota"
                                  onClick={() => onDeleteNote(n.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-caption text-muted-foreground">
                    Las notas se guardan en este dispositivo (por usuario) y se comparten con la página de Equipos.
                  </p>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="qr">
              <Card>
                <CardContent className="p-6 flex flex-col items-center gap-3">
                  <div className="text-sm font-medium">Código QR del equipo</div>
                  <QRCodeSVG value={qrUrl(equipment.id)} size={200} data-qr={equipment.id} />
                  <div className="text-xs text-muted-foreground font-mono break-all text-center">{equipment.codigo}</div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
      </div>
    </section>
  )
}

function AgendaInspecciones({
  groups,
  otByEquipo,
  onOpen,
}: {
  groups: Record<Bucket, Equipment[]>
  otByEquipo: Map<string, OtCount>
  onOpen: (id: string) => void
}) {
  const total = BUCKETS.reduce((n, b) => n + groups[b.key].length, 0)
  if (total === 0) {
    return (
      <Card>
        <CardContent className="p-4 text-sm text-muted-foreground italic">No hay equipos para este filtro.</CardContent>
      </Card>
    )
  }
  return (
    <div className="space-y-3">
      {BUCKETS.map((b) => {
        const items = groups[b.key]
        if (items.length === 0) return null
        const danger = b.key === 'vencidas'
        return (
          <Card key={b.key}>
            <CardContent className="p-0">
              <div className={`px-4 py-2 flex items-center justify-between text-sm font-semibold ${danger ? 'text-ink-crit' : ''}`}>
                <span>{b.label}</span>
                <span className="text-xs text-muted-foreground">{items.length}</span>
              </div>
              <div className="divide-y border-t">
                {items.map((e) => {
                  const crit = criticidadParaMostrar(e)
                  const cond = e.fichaTecnica?.condicion
                  const dias = diasVencida(e.fichaTecnica?.proximaInspeccion)
                  const prox = e.fichaTecnica?.proximaInspeccion
                  return (
                    <div
                      key={e.id}
                      onClick={() => onOpen(e.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(ev) => {
                        if (ev.key === 'Enter' || ev.key === ' ') onOpen(e.id)
                      }}
                      className="w-full flex items-center gap-3 px-4 py-2 text-left hover:bg-muted/40 cursor-pointer"
                    >
                      <Badge variant="outline" className={`${crit.cls} text-xs`} title={crit.title}>{crit.nivel}</Badge>
                      <span className="w-6 text-center">{cond ? <CondDot cond={cond} /> : '—'}</span>
                      <span className="flex-1 min-w-0 truncate">
                        {e.nombre} <span className="text-caption text-muted-foreground font-mono">· {e.codigo}</span>
                      </span>
                      <OtBadge ot={otByEquipo.get(e.id)} />
                      <span className={`text-xs shrink-0 ${dias !== null ? 'text-ink-crit font-medium' : 'text-muted-foreground'}`}>
                        {dias !== null ? `vencida ${dias} d` : prox ? new Date(prox).toLocaleDateString() : 'sin fecha'}
                      </span>
                      {danger && (
                        <span className="text-caption font-medium text-primary shrink-0 inline-flex items-center">
                          Registrar <ChevronRight className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

function CtdEquipoCard({
  equipment: e,
  ot,
  selected,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: {
  equipment: Equipment
  ot?: OtCount
  selected?: boolean
  isFavorite: boolean
  onToggleFavorite: () => void
  onOpen: (tab: string) => void
}) {
  const crit = criticidadParaMostrar(e)
  const est = ESTADO[e.estado]
  const cond = e.fichaTecnica?.condicion
  const pct = completitud(e)
  const foto = e.photos?.[0]
  return (
    <Card
      className={`overflow-hidden cursor-pointer transition-colors ${selected ? 'ring-2 ring-primary border-primary bg-primary/15' : 'hover:bg-muted/30'}`}
      onClick={() => onOpen('info')}
    >
      <div className="relative aspect-video bg-muted flex items-center justify-center">
        {foto ? (
          <img src={foto} alt="" className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <ImageIcon className="h-8 w-8 text-muted-foreground" />
        )}
        <button
          onClick={(ev) => {
            ev.stopPropagation()
            onToggleFavorite()
          }}
          title={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
          aria-label={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
          className="absolute top-1 right-1 p-1 rounded-ctl bg-black/40"
        >
          <Star className={`h-4 w-4 ${isFavorite ? 'text-ink-warn fill-current' : 'text-white'}`} />
        </button>
      </div>
      <CardContent className="p-3 space-y-1.5">
        <div className="font-medium text-sm truncate">{e.nombre}</div>
        <div className="text-caption text-muted-foreground font-mono truncate">{e.codigo}</div>
        {e.nombreComun && <div className="text-caption text-muted-foreground truncate">“{e.nombreComun}”</div>}
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className={`${crit.cls} text-xs`} title={crit.title}>{crit.nivel}</Badge>
          {cond ? <CondDot cond={cond} /> : null}
          <Badge variant="outline" className={`${est.cls} text-xs`}>{est.label}</Badge>
          <OtBadge ot={ot} />
        </div>
        <div className="flex items-center justify-between text-caption">
          <span className="text-muted-foreground">Ficha</span>
          <span className={pct < 100 ? 'text-ink-warn' : 'text-ink-ok'}>{pct > 0 ? `${pct}%` : '—'}</span>
        </div>
      </CardContent>
    </Card>
  )
}

function CtdEquipoRow({
  equipment: e,
  ot,
  compact,
  selected,
  isFavorite,
  onToggleFavorite,
  onOpen,
}: {
  equipment: Equipment
  ot?: OtCount
  compact: boolean
  selected?: boolean
  isFavorite: boolean
  onToggleFavorite: () => void
  onOpen: (tab: string) => void
}) {
  const crit = criticidadParaMostrar(e)
  const est = ESTADO[e.estado]
  const pct = completitud(e)
  const foto = e.photos?.[0]
  /*
    Hay seis KNURO y seis EVISCERADORA BAADER 142 que se llaman IGUAL en las
    dos plantas: sin la ubicación no se sabía cuál era cuál sin abrir el
    equipo, salvo que uno se supiera los códigos SAP de memoria. El dato ya
    estaba en `hierarchyPath`; ver services/equipos/ubicacionCorta.ts. Llega
    en MAYÚSCULAS («PLANTA CHONCHI · EMPAQUE»): se formatea segmento a
    segmento, no como una frase, para no romper el separador.
  */
  const ubicacion = ubicacionCorta(e.hierarchyPath)
  const ubicacionFmt = ubicacion
    ? ubicacion
        .split(' · ')
        .map((seg) => formatNombreSAP(seg).nombre || seg)
        .join(' · ')
    : null
  const otTexto = ot && ot.abiertas > 0 ? `${ot.abiertas} OT` : null
  const fichaTexto = pct >= 100 ? null : pct > 0 ? `Ficha ${pct} %` : 'Sin ficha'
  const subtitle = [e.codigo, ubicacionFmt, otTexto, fichaTexto].filter(Boolean).join(' · ')
  const estadoCls = e.estado === 'operativo' ? 'text-muted-foreground' : e.estado === 'en_mantenimiento' ? 'text-ink-warn' : 'text-ink-crit'

  return (
    <SwipeRow
      trailing={[
        { label: 'QR', icon: <QrCode className="size-5" />, tone: 'neutral', onClick: () => onOpen('qr') },
        { label: 'Tablero', icon: <Zap className="size-5" />, tone: 'brand', onClick: () => onOpen('tablero') },
      ]}
      leading={{ label: isFavorite ? 'Quitar' : 'Favorito', icon: <Star className={cn('size-5', isFavorite && 'fill-current')} />, onClick: onToggleFavorite }}
    >
      <ListCell
        className={cn('bg-card', selected && 'bg-accent', compact && 'py-1.5')}
        leading={
          foto
            ? <img src={foto} alt="" loading="lazy" className="size-10 rounded-ctl object-cover" />
            : <span className="flex size-10 items-center justify-center rounded-ctl bg-muted text-muted-foreground"><ImageIcon className="size-5" /></span>
        }
        title={
          <span className="font-normal">
            {isFavorite && <Star className="mr-1 inline size-3.5 fill-current align-[-1px] text-ink-warn" aria-label="Favorito" />}
            {formatNombreSAP(e.nombre).nombre || e.nombre}
          </span>
        }
        subtitle={subtitle}
        trailing={
          <span className="flex flex-col items-end gap-0.5">
            <span
              className={cn('flex size-[26px] items-center justify-center rounded-full text-footnote font-semibold', crit.nivel === 'A' ? 'bg-foreground text-background' : 'bg-muted text-foreground')}
              title={crit.title}
            >
              {crit.nivel}
            </span>
            <span className={cn('text-footnote font-medium', estadoCls)}>{est.label}</span>
          </span>
        }
        onClick={() => onOpen('info')}
      />
    </SwipeRow>
  )
}
