/**
 * Vista PURA de «Archivos SAP»: tabla de los reportes a la izquierda y, a la derecha, el reporte seleccionado
 * (zona de arrastre, cómo exportarlo, historial). La vista previa antes de guardar ocupa todo el ancho arriba.
 * No toca Firestore ni lee archivos: recibe todo por props y avisa con callbacks. Lo que hace el contenedor
 * (leer el archivo, huella, guardar) vive en `CargaSapCard.tsx`.
 */
import { useId, useRef, useState, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react'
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
  'Abre la transacción en SAP.',
  PASO_FILTROS,
  'Presiona F8.',
  'Revisa las columnas y elige tu disposición guardada.',
  'Ícono de la tabla con una «x» → 1 → Tabla → Microsoft Excel. Nunca Fichero ni texto.',
  'Guárdalo como .xlsx y súbelo aquí.',
]

const FILTROS: Record<ReporteSap, string> = {
  MB52: 'centro y almacén de tu planta.',
  MB51: 'centro, almacén y fecha de contabilización (el último año la primera vez).',
  IW29: 'periodo y centro de planificación.',
  IW39: 'periodo y centro de planificación, marcando pendientes, en tratamiento, concluidas e histórico.',
  IH08: 'centro de emplazamiento.',
  OTRO: 'los del reporte que necesites. Al subirlo, elige «Otro».',
}

/** Reportes con vigencia (todos menos «Otro»): el total de la línea «N de 5 reportes al día». */
const REPORTES_CON_VIGENCIA = REPORTES_SAP.filter((r) => REPORTE_INFO[r].vigenciaDias !== null).length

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

function cifra(n: number): string {
  return n.toLocaleString('es-CL')
}

export function CargaSapVista(props: CargaSapVistaProps) {
  const { resumen, filas, borrador, progreso, error, ok, cargando, errorLista, onArchivo, onCambiarReporte, onCambiarDatosAl, onGuardar, onCancelar, onBorrar } = props
  const inputRef = useRef<HTMLInputElement>(null)
  const filaRefs = useRef<(HTMLTableRowElement | null)[]>([])
  const [para, setPara] = useState<ReporteSap | null>(null)
  const [seleccion, setSeleccion] = useState<ReporteSap>('MB52')
  const [arrastrando, setArrastrando] = useState(false)
  const [porBorrar, setPorBorrar] = useState<CargaSap | null>(null)
  const idSelect = useId()
  const idFecha = useId()

  const fila = filas.find((f) => f.reporte === seleccion) ?? filas[0]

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

  /** Soltar un archivo en la zona preselecciona el reporte que está seleccionado. */
  const alSoltar = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setArrastrando(false)
    const file = e.dataTransfer.files?.[0]
    if (file) onArchivo(file, seleccion)
  }

  /** Enter/Espacio selecciona; flechas mueven el foco y la selección. Solo si el foco está en la fila, no en su botón. */
  const alTeclear = (e: KeyboardEvent<HTMLTableRowElement>, i: number) => {
    if (e.target !== e.currentTarget) return
    const actual = filas[i]
    if (!actual) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      setSeleccion(actual.reporte)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const j = Math.min(filas.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))
      const destino = filas[j]
      if (destino) setSeleccion(destino.reporte)
      filaRefs.current[j]?.focus()
    }
  }

  return (
    <div className="min-w-0 space-y-6">
      <p className="text-footnote text-muted-foreground">Exporta el reporte desde SAP a Excel y súbelo aquí. Solo tú puedes verlo.</p>
      {ok && <p role="status" className="text-footnote text-muted-foreground">{ok}</p>}
      {errorLista && <p role="alert" className="text-footnote text-ink-crit">{errorLista}</p>}

      {borrador && (
        <section aria-label="Vista previa antes de guardar" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <div className="space-y-1">
            <p className="text-headline break-all">{borrador.archivo}</p>
            <p className="text-footnote text-muted-foreground tabular-nums">
              {cifra(borrador.filas)} filas · {borrador.columnas.length} columnas · hoja {borrador.hoja} · {borrador.tamano}
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-4">
            <div className="space-y-1">
              <label htmlFor={idSelect} className="block text-footnote text-muted-foreground">Tipo de reporte</label>
              <select
                id={idSelect}
                value={borrador.reporte}
                onChange={(e) => onCambiarReporte(e.target.value as ReporteSap)}
                className="min-h-[44px] max-w-full rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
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
                className="min-h-[44px] max-w-full rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
              />
            </div>
          </div>

          {borrador.aviso && <p role="status" className="text-footnote text-muted-foreground">{borrador.aviso}</p>}
          {borrador.errorDatos && <p role="alert" className="text-footnote text-ink-crit">{borrador.errorDatos}</p>}

          {/* La muestra se desplaza dentro de su caja, en los dos sentidos: la página no se mueve. */}
          <div className="max-h-72 min-w-0 overflow-auto rounded-ctl bg-muted">
            <table className="text-footnote">
              <thead className="sticky top-0 bg-muted">
                <tr>
                  {borrador.columnas.map((c, i) => (
                    <th key={i} scope="col" className="whitespace-nowrap px-3 py-2 text-left font-semibold">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {borrador.muestra.map((f, i) => (
                  <tr key={i}>
                    {f.map((celda, j) => (
                      <td key={j} className="whitespace-nowrap px-3 py-2 tabular-nums">{celda}</td>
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

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-start">
        <section aria-label="Reportes SAP" className="min-w-0 space-y-3 rounded-card bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-headline tabular-nums">{resumen.alDia} de {REPORTES_CON_VIGENCIA} reportes al día</p>
            <Button variant="tinted" onClick={() => elegir(null)} disabled={cargando}>Elegir archivo</Button>
          </div>
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full text-footnote">
              <caption className="sr-only">Reportes SAP: estado, datos y acción de subir</caption>
              <thead>
                <tr className="text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 text-left font-normal">Reporte</th>
                  <th scope="col" className="py-2 pr-3 text-left font-normal">Estado</th>
                  <th scope="col" className="hidden py-2 pr-3 text-left font-normal md:table-cell">Datos al</th>
                  <th scope="col" className="hidden py-2 pr-3 text-right font-normal md:table-cell">Filas</th>
                  <th scope="col" className="py-2 text-right font-normal"><span className="sr-only">Acción</span></th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => {
                  const info = REPORTE_INFO[f.reporte]
                  const etiqueta = ETIQUETA_ESTADO[f.estado]
                  const tieneVigente = f.vigente !== null
                  const sel = f.reporte === seleccion
                  return (
                    <tr
                      key={f.reporte}
                      ref={(el) => { filaRefs.current[i] = el }}
                      tabIndex={0}
                      aria-current={sel ? 'true' : undefined}
                      onClick={() => setSeleccion(f.reporte)}
                      onKeyDown={(e) => alTeclear(e, i)}
                      className={`cursor-pointer border-t border-border align-middle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${sel ? 'bg-muted' : ''}`}
                    >
                      <td className="min-w-0 py-3 pr-3">
                        <p className="text-body">{info.nombre}</p>
                        {tieneVigente && f.vigente && (
                          <p className="text-footnote tabular-nums text-muted-foreground md:hidden">
                            Datos al {fechaCorta(f.vigente.datosAl)} · {haceDias(f.dias)} · {cifra(f.vigente.totalFilas)} filas
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-3"><Pill tone={etiqueta.tono}>{etiqueta.texto}</Pill></td>
                      <td className="hidden py-3 pr-3 tabular-nums md:table-cell">
                        {tieneVigente && f.vigente ? `${fechaCorta(f.vigente.datosAl)} · ${haceDias(f.dias)}` : '—'}
                      </td>
                      <td className="hidden py-3 pr-3 text-right tabular-nums md:table-cell">
                        {tieneVigente && f.vigente ? cifra(f.vigente.totalFilas) : '—'}
                      </td>
                      <td className="py-3 text-right">
                        <Button
                          variant="tinted"
                          size="sm"
                          onClick={(e) => { e.stopPropagation(); setSeleccion(f.reporte); elegir(f.reporte) }}
                          disabled={cargando}
                        >
                          {tieneVigente ? 'Actualizar' : 'Subir'}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>

        {fila && (
          <section aria-label="Detalle del reporte seleccionado" className="min-w-0 space-y-5 rounded-card bg-card p-4">
            <div className="space-y-1">
              <p className="text-headline">{REPORTE_INFO[fila.reporte].nombre}</p>
              <p className="text-footnote text-muted-foreground">{REPORTE_INFO[fila.reporte].paraQue}</p>
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
              onDragLeave={() => setArrastrando(false)}
              onDrop={alSoltar}
              className={`flex min-h-[44px] items-center justify-center rounded-ctl border border-dashed p-4 text-center text-footnote ${arrastrando ? 'border-primary text-foreground' : 'border-border text-muted-foreground'}`}
            >
              {seleccion === 'OTRO' ? 'Arrastra aquí un Excel de otro reporte (PC)' : `Arrastra aquí el Excel de ${seleccion} (PC)`}
            </div>

            <div className="space-y-2">
              <p className="text-subhead font-semibold">Cómo exportarlo</p>
              <ol className="list-decimal space-y-1 pl-5 text-footnote">
                {PASOS_COMUNES.map((p) => <li key={p}>{p === PASO_FILTROS ? `${p} ${FILTROS[fila.reporte]}` : p}</li>)}
              </ol>
              <p className="text-footnote text-muted-foreground">
                Los nombres de los campos pueden variar. Si SAP dice que no tienes autorización, no insistas: queda registrado.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-subhead font-semibold">
                Historial{fila.historial.length > 0 ? ` (${fila.historial.length})` : ''}
              </p>
              {fila.historial.length === 0 ? (
                <p className="text-footnote text-muted-foreground">Todavía no hay cargas de este reporte.</p>
              ) : (
                <ul className="space-y-3">
                  {fila.historial.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-footnote break-all">{c.archivo}</p>
                        <p className="text-footnote tabular-nums text-muted-foreground">
                          Datos al {fechaCorta(c.datosAl)} · {cifra(c.totalFilas)} filas · {horaCarga(c.subidaEnMs)}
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
            </div>
          </section>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv,.txt"
        aria-label="Elegir archivo de SAP"
        className="sr-only"
        tabIndex={-1}
        onChange={alCambiarArchivo}
      />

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
