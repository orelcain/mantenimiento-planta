/**
 * Vista PURA de «Archivos SAP»: una fila por reporte (vigencia, subir, guía, historial) y la vista previa antes de guardar.
 * No toca Firestore ni lee archivos: recibe todo por props y avisa con callbacks. Lo que hace el contenedor
 * (leer el archivo, huella, guardar) vive en `CargaSapCard.tsx`.
 */
import { useId, useRef, useState, type ChangeEvent, type DragEvent } from 'react'
import { ActionSheet, Button, Pill, type PillTone } from '@/components/piel'
import {
  REPORTE_INFO,
  REPORTES_SAP,
  type CargaSap,
  type EstadoReporte,
  type ReporteDetectado,
  type ReporteSap,
} from '@/services/sap/sapCarga'

export interface FilaReporteVista {
  reporte: ReporteSap
  estado: EstadoReporte
  vigente: CargaSap | null
  dias: number | null
  /** Todas las cargas de este reporte, la más nueva primero. El historial nunca se pisa. */
  historial: CargaSap[]
}

export interface BorradorVista {
  archivo: string
  tamano: string
  hoja: string
  columnas: string[]
  filas: number
  muestra: string[][]
  reporte: ReporteSap
  /** Aviso cuando la detección sugiere otro reporte distinto del preseleccionado. */
  aviso: string | null
  datosAl: string
  hoyIso: string
  errorDatos: string | null
  reporteDetectado: ReporteDetectado
}

export interface CargaSapVistaProps {
  resumen: { alDia: number; porActualizar: number; sinCargar: number }
  filas: FilaReporteVista[]
  borrador: BorradorVista | null
  progreso: { parte: number; total: number } | null
  error: string | null
  /** Mensaje de éxito (solo después de que la carga quedó «lista»). */
  ok: string | null
  cargando: boolean
  errorLista: string | null
  onArchivo: (file: File, reportePreferido: ReporteSap | null) => void
  onCambiarReporte: (reporte: ReporteSap) => void
  onCambiarDatosAl: (datosAl: string) => void
  onGuardar: () => void
  onCancelar: () => void
  onBorrar: (carga: CargaSap) => Promise<void> | void
}

const ETIQUETA_ESTADO: Record<EstadoReporte, { texto: string; tono: PillTone }> = {
  'al-dia': { texto: 'Al día', tono: 'ok' },
  'por-actualizar': { texto: 'Por actualizar', tono: 'warning' },
  'sin-cargar': { texto: 'Sin cargar', tono: 'neutral' },
  guardado: { texto: 'Guardado', tono: 'info' },
}

const PASO_FILTROS = 'Llena los filtros:'

/** Pasos comunes de cualquier exportación de SAP. Sin códigos de centro ni almacén: el repo es público. */
const PASOS_COMUNES = [
  'Icono » junto al visto verde, escribe /n y el código del reporte, y Enter.',
  PASO_FILTROS,
  'Presiona F8.',
  'Clic derecho en la lista → Hoja de cálculo, o menú Lista → Exportar → Hoja de cálculo.',
  'Guarda como Excel y súbelo aquí.',
]

const FILTROS: Record<ReporteSap, string> = {
  MB52: 'centro y almacén de tu planta.',
  MB51: 'centro, almacén y fecha de contabilización (el último año la primera vez).',
  IW29: 'periodo y centro de planificación.',
  IW39: 'periodo y centro de planificación, marcando pendientes, en tratamiento y concluidas.',
  IH08: 'centro de emplazamiento.',
  OTRO: 'los del reporte que necesites. Al subirlo, elige «Otro».',
}

/** Formato DD-MM-AAAA a partir de YYYY-MM-DD (sin pasar por Date: no hay corrimiento de zona). */
function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

function haceDias(n: number | null): string {
  if (n === null) return ''
  const d = Math.max(0, n)
  if (d === 0) return 'hoy'
  return d === 1 ? 'hace 1 día' : `hace ${d} días`
}

function horaCarga(ms: number | null): string {
  if (ms === null) return 'Enviando…'
  return new Date(ms).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })
}

export function CargaSapVista(props: CargaSapVistaProps) {
  const { resumen, filas, borrador, progreso, error, ok, cargando, errorLista, onArchivo, onCambiarReporte, onCambiarDatosAl, onGuardar, onCancelar, onBorrar } = props
  const inputRef = useRef<HTMLInputElement>(null)
  const [para, setPara] = useState<ReporteSap | null>(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [porBorrar, setPorBorrar] = useState<CargaSap | null>(null)
  const idSelect = useId()
  const idFecha = useId()

  const elegir = (reporte: ReporteSap | null) => {
    setPara(reporte)
    inputRef.current?.click()
  }

  const alCambiarArchivo = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) onArchivo(file, para)
    setPara(null)
  }

  const alSoltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setArrastrando(false)
    const file = e.dataTransfer.files?.[0]
    if (file) onArchivo(file, null)
  }

  return (
    <div className="space-y-6">
      <p className="text-footnote text-muted-foreground">Exporta el reporte desde SAP a Excel y súbelo aquí. Solo tú puedes verlo.</p>

      <p className="text-footnote tabular-nums" aria-label="Resumen de vigencia">
        {resumen.alDia} al día · {resumen.porActualizar} por actualizar · {resumen.sinCargar} sin cargar
      </p>

      <div
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={alSoltar}
        className={`flex flex-wrap items-center gap-3 rounded-ctl border border-dashed p-4 ${arrastrando ? 'border-primary' : 'border-border'}`}
      >
        <Button variant="tinted" onClick={() => elegir(null)} disabled={cargando}>Elegir archivo</Button>
        <span className="text-footnote text-muted-foreground">o arrastra el archivo aquí (PC)</span>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.xls,.csv,.txt"
          aria-label="Elegir archivo de SAP"
          className="sr-only"
          tabIndex={-1}
          onChange={alCambiarArchivo}
        />
      </div>

      {ok && <p role="status" className="text-footnote text-muted-foreground">{ok}</p>}
      {errorLista && <p role="alert" className="text-footnote text-ink-crit">{errorLista}</p>}

      {borrador && (
        <section aria-label="Vista previa antes de guardar" className="min-w-0 space-y-4">
          <div className="space-y-1">
            <p className="text-headline break-all">{borrador.archivo}</p>
            <p className="text-footnote text-muted-foreground tabular-nums">
              {borrador.filas} filas · {borrador.columnas.length} columnas · hoja {borrador.hoja} · {borrador.tamano}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <label htmlFor={idSelect} className="block text-footnote text-muted-foreground">Tipo de reporte</label>
              <select
                id={idSelect}
                value={borrador.reporte}
                onChange={(e) => onCambiarReporte(e.target.value as ReporteSap)}
                className="h-9 max-w-full rounded-ctl border border-border bg-card px-2 text-footnote text-foreground"
              >
                {REPORTES_SAP.map((r) => (
                  <option key={r} value={r}>{REPORTE_INFO[r].nombre}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor={idFecha} className="block text-footnote text-muted-foreground">Datos al</label>
              <input
                id={idFecha}
                type="date"
                value={borrador.datosAl}
                max={borrador.hoyIso}
                onChange={(e) => onCambiarDatosAl(e.target.value)}
                className="h-9 max-w-full rounded-ctl border border-border bg-card px-2 text-footnote text-foreground"
              />
            </div>
          </div>

          {borrador.aviso && <p role="status" className="text-footnote text-muted-foreground">{borrador.aviso}</p>}
          {borrador.errorDatos && <p role="alert" className="text-footnote text-ink-crit">{borrador.errorDatos}</p>}

          <div className="min-w-0 overflow-x-auto rounded-ctl border border-border">
            <table className="text-footnote">
              <thead>
                <tr>
                  {borrador.columnas.map((c, i) => (
                    <th key={i} scope="col" className="whitespace-nowrap px-2 py-1 text-left font-semibold">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {borrador.muestra.map((fila, i) => (
                  <tr key={i}>
                    {fila.map((celda, j) => (
                      <td key={j} className="whitespace-nowrap px-2 py-1 tabular-nums">{celda}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {progreso && (
            <p role="status" className="text-footnote text-muted-foreground tabular-nums">
              Guardando parte {progreso.parte} de {progreso.total}…
            </p>
          )}
          {error && <p role="alert" className="text-footnote text-ink-crit">{error}</p>}

          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={onGuardar} disabled={progreso !== null || borrador.errorDatos !== null}>Guardar carga</Button>
            <Button variant="plain" onClick={onCancelar} disabled={progreso !== null}>Cancelar</Button>
          </div>
        </section>
      )}

      {!borrador && error && <p role="alert" className="text-footnote text-ink-crit">{error}</p>}

      <ul className="space-y-5">
        {filas.map((fila) => {
          const info = REPORTE_INFO[fila.reporte]
          const etiqueta = ETIQUETA_ESTADO[fila.estado]
          const tieneVigente = fila.vigente !== null
          return (
            <li key={fila.reporte} className="min-w-0 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <p className="text-headline">{info.nombre}</p>
                  <p className="text-footnote text-muted-foreground">{info.paraQue}</p>
                </div>
                <Pill tone={etiqueta.tono}>{etiqueta.texto}</Pill>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-footnote tabular-nums text-muted-foreground">
                  {tieneVigente && fila.vigente
                    ? `Datos al ${fechaCorta(fila.vigente.datosAl)} · ${haceDias(fila.dias)} · ${fila.vigente.totalFilas} filas`
                    : 'Sin cargar'}
                </p>
                <Button variant="tinted" size="sm" onClick={() => elegir(fila.reporte)} disabled={cargando}>
                  {tieneVigente ? 'Actualizar' : 'Subir'}
                </Button>
              </div>

              <details className="text-footnote">
                <summary className="cursor-pointer py-1">Cómo exportarlo</summary>
                <ol className="list-decimal space-y-1 pl-5 pt-1">
                  {PASOS_COMUNES.map((p) => <li key={p}>{p === PASO_FILTROS ? `${p} ${FILTROS[fila.reporte]}` : p}</li>)}
                </ol>
                <p className="pt-2 text-muted-foreground">
                  Los nombres de los campos pueden variar. Si SAP dice que no tienes autorización, no insistas: queda registrado.
                </p>
              </details>

              <details className="text-footnote">
                <summary className="cursor-pointer py-1">Historial ({fila.historial.length})</summary>
                {fila.historial.length === 0 ? (
                  <p className="pt-1 text-muted-foreground">Todavía no hay cargas de este reporte.</p>
                ) : (
                  <ul className="space-y-2 pt-1">
                    {fila.historial.map((c) => (
                      <li key={c.id} className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-all">{c.archivo}</p>
                          <p className="text-muted-foreground tabular-nums">
                            Datos al {fechaCorta(c.datosAl)} · {c.totalFilas} filas · {horaCarga(c.subidaEnMs)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {c.estado === 'subiendo' && <Pill tone="warning">Incompleta</Pill>}
                          <Button variant="destructive" size="sm" onClick={() => setPorBorrar(c)}>Borrar</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </details>
            </li>
          )
        })}
      </ul>

      <ActionSheet
        open={porBorrar !== null}
        title={porBorrar ? `¿Borrar esta carga de ${REPORTE_INFO[porBorrar.reporte].nombre}?` : ''}
        description="Se borran el archivo cargado y sus partes. No se puede deshacer."
        confirmLabel="Borrar carga"
        onConfirm={() => {
          if (porBorrar) void onBorrar(porBorrar)
          setPorBorrar(null)
        }}
        onCancel={() => setPorBorrar(null)}
      />
    </div>
  )
}
