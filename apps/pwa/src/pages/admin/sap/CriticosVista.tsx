/**
 * Bloque 3 del análisis SAP: repuestos críticos con stock mínimo fijo. Forma «B» aprobada el 09-12 (plantillas
 * Fiori, PC primero):
 * - Lista a todo el ancho: encabezado con cifras en línea (dos de ellas filtran), una superficie con pestañas de
 *   estado, búsqueda y una tabla con scroll propio que ocupa el resto del alto.
 * - Ficha como pantalla propia (`?critico=` en la dirección) que reemplaza a la lista en todos los anchos:
 *   encabezado con anterior/siguiente (también ← →), cifras clave, anclas, línea de vida y punto de pedido en dos
 *   columnas, y abajo «Dónde se usó» y «Entradas a bodega».
 * Las cifras salen de `repuestosCriticos.ts` (puro, con tests); aquí solo se presentan.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Button,
  CampoBusqueda,
  PestanasSubrayadas,
  ThOrdenable,
  clasePestanaSubrayada,
  useOrden,
  type ColumnaOrden,
  type SentidoOrden,
} from '@/components/piel'
import { useToast } from '@/hooks/useToast'
import { cn } from '@/lib/utils'
import { nombreArea, type AnalisisIw39 } from '@/services/sap/analisisIw39'
import type { LineaDeVida, PuntoVida } from '@/services/sap/lineaDeVida'
import {
  estadoStock,
  lecturaCritico,
  puntoDePedido,
  type CandidatoCritico,
  type FichaCritico,
  type ResumenCriticos,
  type UsoEnOrden,
} from '@/services/sap/repuestosCriticos'
import {
  MINIMO_MAXIMO,
  PLAZO_MAXIMO,
  deshacerDecision,
  guardarDecision,
  type CriticoGuardado,
  type OrigenCritico,
} from '@/services/sap/criticosSap.service'
import { cifra, conUnidad, fechaCorta } from './formatoSap'
import { GraficoVida } from './PanelMaquina'

type Areas = AnalisisIw39['areas']
type Bandeja = 'pendientes' | 'criticos' | 'descartados'
type Filtro = 'todos' | 'cero' | 'ambos'

/** Plazo de partida mientras SAP no lo entregue (MARC-PLIFZ); se cambia a mano. */
export const PLAZO_INICIAL = 30
const PAGINA = 40
/** Aire bajo la superficie de alto fijo (PC), igual al relleno de la página. */
const MARGEN_INFERIOR = 24

const NOMBRE_BANDEJA: Record<Bandeja, string> = { pendientes: 'Por confirmar', criticos: 'Críticos', descartados: 'Descartados' }

export interface MaterialBodega {
  material: string
  descripcion: string
  unidad: string
  stock: number
  tipo: string
}

export interface CriticosVistaProps {
  resumen: ResumenCriticos
  guardados: Map<string, CriticoGuardado>
  /** Todo el MB52, para agregar a mano un repuesto de seguro sin consumo. */
  bodega: readonly MaterialBodega[]
  areas: Areas
  hasta: string | null
  fichaDe: (material: string) => FichaCritico
  vidaDe: (material: string) => LineaDeVida | null
  seleccionado: string | null
  /** `reemplazar`: pasar al vecino de la lista sin sumar un paso al historial. */
  onSeleccion: (material: string | null, reemplazar?: boolean) => void
  /** «del 01-01-2026 al 08-12-2026», para el encabezado. */
  periodo?: string | null
}

const plural = (n: number, uno: string, varios: string) => `${cifra(n)} ${n === 1 ? uno : varios}`
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const esPC = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 1024px)').matches

function maquinasTexto(c: CandidatoCritico, areas: Areas): string {
  const nombres = c.maquinasA.slice(0, 2).map((m) => `${m.nombre} ${nombreArea(areas, m.ubicacion)}`.trim())
  return `${nombres.join(', ')}${c.maquinasA.length > 2 ? ' y otras' : ''}`
}

/** «Máquinas A donde se usó» de una fila (o «De seguro, sin consumo»). */
function dondeTexto(f: FilaLista, areas: Areas): string {
  const c = f.candidato
  return c && c.maquinasA.length > 0 ? maquinasTexto(c, areas) : f.guardado?.origen === 'seguro' ? 'De seguro, sin consumo' : ''
}

/** Orden de la tabla: vive en `CriticosVista` para que ‹ › de la ficha siga lo que se vio. */
interface OrdenLista {
  sentidoDe: (id: string) => SentidoOrden | null
  alternar: (id: string) => void
}

/** Cómo queda un repuesto con lo guardado: punto de pedido, mínimo y estado. */
function calculo(porFalla: number, stock: number, g: CriticoGuardado | undefined) {
  const plazo = g?.plazoDias ?? null
  const pp = plazo === null ? null : puntoDePedido(porFalla, plazo)
  const minimo = g?.stockMinimo ?? pp
  return { plazo, pp, minimo, estado: minimo === null ? null : estadoStock(stock, minimo) }
}

/** Estado como texto de color, sin píldora: «Pedir 2 UN» (crítico) u «OK». */
function EstadoTexto({ estado, unidad }: { estado: ReturnType<typeof estadoStock> | null; unidad: string }) {
  if (!estado) return <span className="text-muted-foreground">Falta plazo</span>
  return estado.estado === 'pedir' ? (
    <span className="font-medium text-ink-crit">{`Pedir ${conUnidad(estado.cantidad, unidad)}`}</span>
  ) : (
    <span className="font-medium text-ink-ok">OK</span>
  )
}

/**
 * Alto que queda desde la superficie hasta el borde de la ventana (solo PC ≥ 1024): la superficie usa todo el
 * alto y su contenido hace scroll dentro. En celular `null`: la página hace scroll normal.
 * El relleno inferior del `<main>` (deja sitio al botón del chat en las páginas que corren) se descuenta con un
 * margen negativo: así la superficie termina a 24 px del borde y la ventana no hace scroll.
 */
function useAltoRestante<T extends HTMLElement>(clave: unknown = null) {
  const ref = useRef<T>(null)
  const [medida, setMedida] = useState<{ alto: number; estilo: CSSProperties } | null>(null)
  useLayoutEffect(() => {
    const mide = () => {
      const el = ref.current
      if (!el || !esPC()) return setMedida(null)
      const arriba = el.getBoundingClientRect().top + window.scrollY
      const alto = Math.max(360, Math.floor(window.innerHeight - arriba - MARGEN_INFERIOR))
      const main = el.closest('main')
      const relleno = main ? parseFloat(getComputedStyle(main).paddingBottom) || 0 : 0
      setMedida({ alto, estilo: { height: alto, marginBottom: relleno > MARGEN_INFERIOR ? MARGEN_INFERIOR - relleno : undefined } })
    }
    mide()
    window.addEventListener('resize', mide)
    return () => window.removeEventListener('resize', mide)
  }, [clave])
  return [ref, medida?.alto ?? null, medida?.estilo] as const
}

/* ------------------------------------------------------------------ cifras */

/** Cifra en línea (sin caja): etiqueta arriba, valor mono, nota abajo; separadas por filete vertical. */
function Faceta({
  etiqueta,
  valor,
  nota,
  tono,
  chica,
}: {
  etiqueta: ReactNode
  valor: ReactNode
  nota?: ReactNode
  tono?: 'crit'
  chica?: boolean
}) {
  return (
    <>
      <span className="block whitespace-nowrap text-footnote text-muted-foreground">{etiqueta}</span>
      <span
        className={cn(
          'mt-0.5 block whitespace-nowrap font-mono font-medium tabular-nums',
          chica ? 'text-title3 tracking-normal' : 'text-title1',
          tono === 'crit' && 'text-ink-crit',
        )}
      >
        {valor}
      </span>
      {nota != null && <span className="block whitespace-nowrap text-footnote text-muted-foreground">{nota}</span>}
    </>
  )
}

const claseFaceta = 'min-w-0 lg:border-r lg:border-border lg:pr-6 lg:last:border-r-0 lg:last:pr-0'

/** Cifra que activa o quita un filtro de la lista. */
function FacetaFiltro({ activo, onClick, etiqueta, ...resto }: { activo: boolean; onClick: () => void; etiqueta: string; valor: ReactNode; nota: ReactNode; tono?: 'crit' }) {
  return (
    <button type="button" aria-pressed={activo} onClick={onClick} className={cn(claseFaceta, 'group text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40')}>
      <Faceta
        {...resto}
        etiqueta={
          <>
            <span className={activo ? 'text-brand-ink' : undefined}>{etiqueta}</span>
            {activo ? (
              <span className="text-brand-ink"> · filtrando ✕</span>
            ) : (
              <span className="text-brand-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"> · filtrar</span>
            )}
          </>
        }
      />
    </button>
  )
}

/* ------------------------------------------------------------------- lista */

interface FilaLista {
  material: string
  descripcion: string
  unidad: string
  stock: number
  candidato: CandidatoCritico | null
  guardado: CriticoGuardado | undefined
}

function Lista({
  filas,
  bandeja,
  areas,
  marcado,
  onAbrir,
  porFallaDe,
  orden,
}: {
  orden: OrdenLista
  filas: FilaLista[]
  bandeja: Bandeja
  areas: Areas
  /** El último abierto: se resalta y se lleva a la vista al volver de la ficha. */
  marcado: string | null
  onAbrir: (m: string) => void
  porFallaDe: (m: string) => number
}) {
  const [cuantas, setCuantas] = useState(() => {
    const i = marcado ? filas.findIndex((f) => f.material === marcado) : -1
    return i >= PAGINA ? Math.ceil((i + 1) / PAGINA) * PAGINA : PAGINA
  })
  const filaMarcada = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    const fila = filaMarcada.current
    if (!fila) return
    if (!esPC()) {
      fila.scrollIntoView?.({ block: 'center' })
      return
    }
    // En PC se mueve solo la tabla (su propio scroll, ya con su alto): mover la ventana dejaría aire bajo la superficie.
    const id = requestAnimationFrame(() => {
      const sc = fila.closest<HTMLElement>('[data-desplaza-lista]')
      if (!sc || sc.scrollHeight <= sc.clientHeight) return
      const dy = fila.getBoundingClientRect().top - sc.getBoundingClientRect().top
      sc.scrollTop += dy - (sc.clientHeight - fila.offsetHeight) / 2
    })
    return () => cancelAnimationFrame(id)
  }, [])

  if (filas.length === 0) {
    return (
      <p className="px-6 py-8 text-footnote text-muted-foreground">
        {bandeja === 'pendientes' ? 'No quedan candidatos con este filtro.' : bandeja === 'criticos' ? 'Aún no hay repuestos confirmados como críticos.' : 'Aún no hay descartados.'}
      </p>
    )
  }
  const pendientes = bandeja === 'pendientes'
  const th = 'sticky top-0 z-[1] whitespace-nowrap border-b border-border bg-card px-3 text-footnote font-medium text-muted-foreground first:pl-4 last:pr-4 lg:first:pl-6 lg:last:pr-6'
  // Se llama como función, no como componente: un componente definido aquí se remontaría en cada render y el foco del teclado se perdería.
  const celdaTh = (id: string, children: ReactNode, { derecha = false, className }: { derecha?: boolean; className?: string } = {}) => (
    <ThOrdenable key={id} sentido={orden.sentidoDe(id)} onOrdenar={() => orden.alternar(id)} alinear={derecha ? 'right' : 'left'} className={cn(th, className)}>
      {children}
    </ThOrdenable>
  )
  const td = 'border-b border-border px-3 py-2.5 align-top first:pl-4 last:pr-4 lg:first:pl-6 lg:last:pr-6'
  const soloAncho = 'hidden md:table-cell'
  return (
    <>
      <table className="w-full table-fixed border-collapse">
        <colgroup>
          <col />
          <col className="hidden w-[30%] md:table-column" />
          <col className="w-[72px] lg:w-[88px]" />
          {pendientes ? (
            <>
              <col className="hidden w-[88px] md:table-column" />
              <col className="hidden w-[132px] md:table-column" />
              <col className="hidden w-[84px] md:table-column" />
              <col className="w-[76px] lg:w-[96px]" />
            </>
          ) : (
            <>
              <col className="w-[84px] lg:w-[96px]" />
              <col className="w-[104px] lg:w-[140px]" />
            </>
          )}
        </colgroup>
        <thead>
          <tr>
            {celdaTh('repuesto', 'Repuesto')}
            {celdaTh('maquinas', 'Máquinas A donde se usó', { className: soloAncho })}
            {celdaTh('stock', 'Stock', { derecha: true })}
            {pendientes ? (
              <>
                {celdaTh('paradas', 'Paradas', { derecha: true, className: soloAncho })}
                {celdaTh('dias', 'Días con salida', { derecha: true, className: soloAncho })}
                {celdaTh('maquinasA', 'Máq. A', { derecha: true, className: soloAncho })}
                {celdaTh('usados', 'Usados', { derecha: true })}
              </>
            ) : (
              <>
                {celdaTh('minimo', 'Mínimo', { derecha: true })}
                {celdaTh('estado', 'Estado', { derecha: true })}
              </>
            )}
          </tr>
        </thead>
        <tbody>
          {filas.slice(0, cuantas).map((f) => {
            const c = f.candidato
            const marcada = f.material === marcado
            const donde = dondeTexto(f, areas)
            const calc = pendientes ? null : calculo(porFallaDe(f.material), f.stock, f.guardado)
            return (
              <tr
                key={f.material}
                ref={marcada ? filaMarcada : undefined}
                onClick={() => onAbrir(f.material)}
                className={cn('cursor-pointer', marcada ? 'bg-primary/10' : 'hover:bg-muted-foreground/5')}
              >
                <td className={td}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      onAbrir(f.material)
                    }}
                    className="block min-h-[44px] w-full min-w-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    <span className="block break-words text-subhead font-medium">{f.descripcion || f.material}</span>
                    <span className="block font-mono text-footnote tabular-nums text-muted-foreground">{f.material}</span>
                    {donde && <span className="block text-footnote text-muted-foreground md:hidden">{donde}</span>}
                  </button>
                </td>
                <td className={cn(td, soloAncho, 'text-footnote text-muted-foreground')}>{donde}</td>
                <td className={cn(td, 'text-right font-mono text-subhead tabular-nums', f.stock <= 0 && 'text-ink-crit')}>{cifra(f.stock)}</td>
                {pendientes ? (
                  <>
                    <td className={cn(td, soloAncho, 'text-right font-mono text-subhead tabular-nums')}>
                      {c && c.paradas > 0 ? cifra(c.paradas) : <span className="text-muted-foreground">–</span>}
                    </td>
                    <td className={cn(td, soloAncho, 'text-right font-mono text-subhead tabular-nums')}>{c ? cifra(c.dias) : '–'}</td>
                    <td className={cn(td, soloAncho, 'text-right font-mono text-subhead tabular-nums')}>{c ? cifra(c.maquinasA.length) : '–'}</td>
                    <td className={cn(td, 'text-right font-mono text-subhead font-medium tabular-nums')}>{c ? cifra(c.usados) : '–'}</td>
                  </>
                ) : (
                  <>
                    <td className={cn(td, 'text-right font-mono text-subhead tabular-nums')}>{calc?.minimo == null ? '–' : cifra(calc.minimo)}</td>
                    <td className={cn(td, 'text-right text-footnote')}>
                      {bandeja === 'descartados' ? <span className="text-muted-foreground">No crítico</span> : <EstadoTexto estado={calc?.estado ?? null} unidad={f.unidad} />}
                    </td>
                  </>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
      {filas.length > cuantas && (
        <button type="button" onClick={() => setCuantas((n) => n + PAGINA)} className="block min-h-[44px] w-full py-3 text-subhead text-primary">
          {`Ver ${cifra(Math.min(PAGINA, filas.length - cuantas))} más de ${cifra(filas.length - cuantas)}`}
        </button>
      )}
    </>
  )
}

/* ------------------------------------------------------------------- ficha */

/** Par etiqueta / valor del formulario del punto de pedido, con filete inferior. */
function Par({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-4 border-b border-border py-1 text-subhead">
      <span className="text-muted-foreground">{etiqueta}</span>
      <span className="text-right">{children}</span>
    </div>
  )
}

function Numero({ valor, onCambio, max, etiqueta, sugerido }: { valor: string; onCambio: (v: string) => void; max: number; etiqueta: string; sugerido?: string }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      min={0}
      max={max}
      step={1}
      aria-label={etiqueta}
      value={valor}
      placeholder={sugerido}
      onChange={(e) => onCambio(e.target.value)}
      className="h-[44px] w-24 rounded-ctl bg-muted-foreground/10 px-3 text-right font-mono text-subhead font-medium tabular-nums placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    />
  )
}

const leeEntero = (s: string, max: number): number | null => {
  if (s.trim() === '') return null
  const n = Number(s)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}

function claseUso(u: UsoEnOrden): { texto: string; crit: boolean } | null {
  if (u.clase === 'ZA30') return { texto: `Falla ZA30${u.conParada ? ' · con parada' : ''}`, crit: true }
  if (u.clase === 'ZA31') return { texto: `Preventiva ZA31${u.conParada ? ' · con parada' : ''}`, crit: u.conParada }
  if (u.clase) return { texto: `${u.clase}${u.conParada ? ' · con parada' : ''}`, crit: u.conParada }
  return u.conParada ? { texto: 'Con parada', crit: true } : null
}

type Ancla = 's-vida' | 's-pp' | 's-usos' | 's-ent'

interface FichaProps {
  material: string
  descripcion: string
  unidad: string
  stock: number
  candidato: CandidatoCritico | null
  origen: OrigenCritico
  ficha: FichaCritico
  vida: LineaDeVida | null
  hasta: string | null
  areas: Areas
  guardado: CriticoGuardado | undefined
  /** «Por confirmar · 3 de 345»; null si el repuesto no está en la lista de la que se vino. */
  posicion: { bandeja: string; n: number; total: number } | null
  onAnterior: (() => void) | null
  onSiguiente: (() => void) | null
  onVolver: () => void
}

function Ficha({ material, descripcion, unidad, stock, candidato: c, origen, ficha: f, vida, hasta, areas, guardado: g, posicion, onAnterior, onSiguiente, onVolver }: FichaProps) {
  const { toast } = useToast()
  const [plazoTxt, setPlazoTxt] = useState(String(g?.plazoDias ?? PLAZO_INICIAL))
  const [minimoTxt, setMinimoTxt] = useState(g?.stockMinimo != null ? String(g.stockMinimo) : '')
  const [guardando, setGuardando] = useState(false)
  const [ordenVista, setOrdenVista] = useState<string | null>(null)
  const [ancla, setAncla] = useState<Ancla>('s-vida')
  const [recogida, setRecogida] = useState(false)
  const [superficie, alto, estiloSuperficie] = useAltoRestante<HTMLElement>()
  const desplaza = useRef<HTMLDivElement>(null)
  const cabecera = useRef<HTMLElement>(null)
  const usoPorOrden = useMemo(() => new Map(f.usos.map((u) => [u.orden, u])), [f.usos])
  const ordenUsos = useOrden(f.usos, [
    { id: 'fecha', numero: true, valor: (u: UsoEnOrden) => u.fecha },
    { id: 'trabajo', valor: (u: UsoEnOrden) => (u.orden ? u.texto || `Orden ${u.orden}` : 'Consumo sin orden') },
    { id: 'maquina', valor: (u: UsoEnOrden) => u.maquina },
    { id: 'clase', valor: (u: UsoEnOrden) => claseUso(u)?.texto },
    { id: 'cantidad', numero: true, valor: (u: UsoEnOrden) => u.cantidad },
  ])
  // Función, no componente: así el botón no se remonta y conserva el foco.
  const thUso = (id: string, children: ReactNode, className: string, derecha = false) => (
    <ThOrdenable key={id} sentido={ordenUsos.sentidoDe(id)} onOrdenar={() => ordenUsos.alternar(id)} alinear={derecha ? 'right' : 'left'} className={className}>
      {children}
    </ThOrdenable>
  )
  const detallePunto = (p: PuntoVida) => {
    const u = p.orden ? usoPorOrden.get(p.orden) : undefined
    return u ? { texto: u.texto, maquina: u.maquina, conParada: u.conParada } : undefined
  }
  const eligePunto = (p: PuntoVida | null) => {
    const orden = p?.orden && usoPorOrden.has(p.orden) ? p.orden : null
    setOrdenVista(orden)
    if (orden) document.getElementById(`uso-${material}-${orden}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
  }
  const plazo = leeEntero(plazoTxt, PLAZO_MAXIMO)
  const pp = plazo === null ? null : puntoDePedido(f.porFalla, plazo)
  const minimoEscrito = leeEntero(minimoTxt, MINIMO_MAXIMO)
  const minimo = minimoTxt.trim() === '' ? pp : minimoEscrito
  const estado = minimo === null ? null : estadoStock(stock, minimo)
  const valido = plazo !== null && minimo !== null

  // En celular la ficha abre arriba (en PC su superficie ya parte arriba de su propio scroll).
  useEffect(() => {
    if (!esPC()) superficie.current?.scrollIntoView?.({ block: 'start' })
  }, [superficie])

  // ← → pasan al anterior o siguiente, salvo escribiendo o sobre una fila de pestañas.
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select, [contenteditable="true"], [role="tablist"], [role="slider"]'))) return
      const ir = e.key === 'ArrowLeft' ? onAnterior : onSiguiente
      if (!ir) return
      e.preventDefault()
      ir()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [onAnterior, onSiguiente])

  const decide = async (decision: 'critico' | 'descartado') => {
    setGuardando(true)
    try {
      await guardarDecision({ material, decision, origen, descripcion, plazoDias: plazo, stockMinimo: decision === 'critico' ? minimo : null })
      toast({ title: decision === 'critico' ? 'Guardado como crítico' : 'Marcado como no crítico' })
    } catch (e) {
      toast({ title: 'No se pudo guardar', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setGuardando(false)
    }
  }
  const deshacer = async () => {
    setGuardando(true)
    try {
      await deshacerDecision(material)
      toast({ title: 'Vuelve a «Por confirmar»' })
    } catch (e) {
      toast({ title: 'No se pudo deshacer', description: e instanceof Error ? e.message : String(e), variant: 'destructive' })
    } finally {
      setGuardando(false)
    }
  }

  // Encabezado que se recoge al bajar (PC) y anclas que siguen la lectura.
  const anclas: { id: Ancla; texto: string; n?: number }[] = [
    { id: 's-vida', texto: 'Línea de vida' },
    { id: 's-pp', texto: 'Punto de pedido' },
    { id: 's-usos', texto: 'Dónde se usó', n: f.usos.length },
    { id: 's-ent', texto: 'Entradas a bodega', n: f.entradas.length },
  ]
  const alDesplazar = useCallback(() => {
    const sc = desplaza.current
    if (!sc) return
    const st = sc.scrollTop
    setRecogida((r) => (r ? st > 2 : st > 48))
    const borde = sc.getBoundingClientRect().top + (cabecera.current?.offsetHeight ?? 0) + 8
    let activa: Ancla = 's-vida'
    let mejor = -Infinity
    for (const a of ['s-vida', 's-pp', 's-usos', 's-ent'] as const) {
      const top = document.getElementById(`${a}-${material}`)?.getBoundingClientRect().top
      if (top !== undefined && top <= borde && top > mejor + 1) {
        mejor = top
        activa = a
      }
    }
    setAncla(activa)
  }, [material])
  const irAncla = (id: Ancla) => {
    setAncla(id)
    const el = document.getElementById(`${id}-${material}`)
    const sc = desplaza.current
    if (!el) return
    if (sc && alto !== null) {
      setRecogida(true)
      requestAnimationFrame(() => {
        const cab = cabecera.current?.offsetHeight ?? 0
        const destino = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - cab
        if (typeof sc.scrollTo === 'function') sc.scrollTo({ top: Math.max(0, destino), behavior: 'smooth' })
      })
    } else el.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const maquinas = c ? c.maquinasA.map((m) => `${m.nombre} ${nombreArea(areas, m.ubicacion)}`.trim()) : []
  const fallas = f.usos.filter((u) => u.clase === 'ZA30' && u.cantidad > 0).length
  const paradas = c ? c.paradas : f.usos.filter((u) => u.conParada).length
  const recoge = recogida && alto !== null

  return (
    <article
      ref={superficie}
      aria-label={`Ficha ${descripcion || material}`}
      style={estiloSuperficie}
      className="min-w-0 scroll-mt-24 overflow-hidden rounded-card bg-card"
    >
      <div ref={desplaza} onScroll={alto !== null ? alDesplazar : undefined} className={cn('min-w-0', alto !== null && 'h-full overflow-y-auto lg:pb-16')}>
        <header ref={cabecera} className={cn('border-b border-border bg-card px-4 pt-1 lg:px-7', alto !== null && 'sticky top-0 z-10', recoge ? 'lg:pt-2' : 'lg:pt-3')}>
          <button type="button" onClick={onVolver} className="-ml-1.5 flex min-h-[44px] items-center gap-0.5 text-body text-primary">
            <ChevronLeft aria-hidden="true" className="h-5 w-5" />
            Repuestos críticos
          </button>
          <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-4">
            <div className="min-w-0 flex-1">
              {posicion && !recoge && (
                <div className="hidden items-center gap-1 text-footnote text-muted-foreground lg:flex">
                  <span className="tabular-nums">{`${posicion.bandeja} · ${cifra(posicion.n)} de ${cifra(posicion.total)}`}</span>
                  <button type="button" aria-label="Repuesto anterior (←)" disabled={!onAnterior} onClick={() => onAnterior?.()} className="ml-1 grid h-[44px] w-[44px] place-items-center rounded-full hover:bg-muted-foreground/10 disabled:opacity-30">
                    <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                  </button>
                  <button type="button" aria-label="Repuesto siguiente (→)" disabled={!onSiguiente} onClick={() => onSiguiente?.()} className="grid h-[44px] w-[44px] place-items-center rounded-full hover:bg-muted-foreground/10 disabled:opacity-30">
                    <ChevronRight aria-hidden="true" className="h-4 w-4" />
                  </button>
                </div>
              )}
              <h3 className="break-words text-title2">{descripcion || material}</h3>
              {!recoge && (
                <>
                  <p className="mt-0.5 text-footnote text-muted-foreground">
                    <span className="font-mono tabular-nums">{material}</span>
                    {unidad ? ` · unidad ${unidad}` : ''}
                    {maquinas.length > 0 ? ` · ${maquinas.slice(0, 3).join(', ')}${maquinas.length > 3 ? ` y ${cifra(maquinas.length - 3)} más` : ''}` : ' · sin uso en máquinas A'}
                  </p>
                  {(stock <= 0 || g) && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote">
                      {stock <= 0 && (
                        <span className="flex items-center gap-1.5 font-medium text-ink-crit">
                          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-current" />
                          {f.ultimoUso ? `En cero desde el ${fechaCorta(f.ultimoUso)}` : 'En cero'}
                        </span>
                      )}
                      {g && (
                        <span className="text-muted-foreground">
                          {`${g.decision === 'critico' ? 'Confirmado como crítico' : 'Marcado como no crítico'}${g.decididoEnMs ? ` el ${fechaCorta(new Date(g.decididoEnMs).toISOString().slice(0, 10))}` : ''}`}
                        </span>
                      )}
                    </p>
                  )}
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1 lg:shrink-0 lg:pt-1">
              <Button disabled={!valido || guardando} onClick={() => void decide('critico')}>
                {g?.decision === 'critico' ? 'Guardar cambios' : 'Guardar como crítico'}
              </Button>
              {g?.decision !== 'descartado' && (
                <Button variant="plain" disabled={guardando} onClick={() => void decide('descartado')}>No es crítico</Button>
              )}
              {g && <Button variant="plain" disabled={guardando} onClick={() => void deshacer()}>Volver a por confirmar</Button>}
            </div>
          </div>

          {!recoge && (
            <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:flex lg:flex-nowrap lg:gap-4">
              <div className={claseFaceta}>
                <Faceta chica etiqueta="Stock hoy" valor={conUnidad(stock, unidad)} tono={stock <= 0 ? 'crit' : undefined} />
              </div>
              <div className={claseFaceta}>
                <Faceta chica etiqueta="Usados" valor={conUnidad(f.usados, unidad)} nota={`${cifra(f.preventiva)} prev. · ${cifra(f.porFalla)} falla`} />
              </div>
              <div className={claseFaceta}>
                <Faceta chica etiqueta="Paradas" valor={cifra(paradas)} nota={plural(fallas, 'orden ZA30', 'órdenes ZA30')} />
              </div>
              <div className={claseFaceta}>
                <Faceta chica etiqueta="Días con salida" valor={c ? cifra(c.dias) : '–'} nota={c ? plural(c.maquinasA.length, 'máquina A', 'máquinas A') : 'sin candidato'} />
              </div>
              <div className={claseFaceta}>
                <Faceta
                  chica
                  etiqueta="Punto de pedido"
                  valor={pp === null ? '–' : conUnidad(pp, unidad)}
                  nota={
                    estado?.estado === 'pedir' ? (
                      <Link to={`/repuestos?q=${encodeURIComponent(material)}`} className="font-medium text-ink-crit hover:underline">
                        {`Pedir ${conUnidad(estado.cantidad, unidad)} ›`}
                      </Link>
                    ) : estado?.estado === 'ok' ? (
                      'stock sobre el mínimo'
                    ) : (
                      'falta el plazo'
                    )
                  }
                />
              </div>
            </div>
          )}

          <nav aria-label="Secciones de la ficha" className="-mb-px mt-2 flex gap-[18px] overflow-x-auto [scrollbar-width:none] lg:gap-6 [&::-webkit-scrollbar]:hidden">
            {anclas.map((a) => (
              <a
                key={a.id}
                href={`#${a.id}-${material}`}
                aria-current={ancla === a.id ? 'location' : undefined}
                onClick={(e) => {
                  e.preventDefault()
                  irAncla(a.id)
                }}
                className={clasePestanaSubrayada(ancla === a.id)}
              >
                {a.texto}
                {a.n !== undefined && <span className="whitespace-pre font-mono text-footnote font-normal tabular-nums">{` ${cifra(a.n)}`}</span>}
              </a>
            ))}
          </nav>
        </header>

        <div className="grid min-w-0 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <section id={`s-vida-${material}`} aria-label="Línea de vida" className="min-w-0 px-4 pb-4 pt-5 lg:px-7 lg:pt-6">
            <h4 className="text-headline">Línea de vida</h4>
            <p className="mt-1 max-w-[72ch] text-subhead">{lecturaCritico(f, stock)}</p>
            <div className="mt-3 min-w-0">
              {vida && hasta ? (
                <GraficoVida vida={vida} hasta={hasta} descripcion={descripcion || material} puntoPedido={minimo ?? undefined} detallePunto={detallePunto} onElegirPunto={eligePunto} sinTitulo />
              ) : (
                <p className="text-footnote text-muted-foreground">Sin movimientos de bodega en el período para dibujar su línea de vida.</p>
              )}
            </div>
          </section>

          <section id={`s-pp-${material}`} aria-label="Punto de pedido" className="min-w-0 border-t border-border px-4 pb-4 pt-5 lg:border-l lg:border-t-0 lg:px-7 lg:pt-6">
            <h4 className="text-headline">Punto de pedido</h4>
            <div className="mt-1">
              <Par etiqueta="Uso por falla en el período"><span className="font-mono tabular-nums">{conUnidad(f.porFalla, unidad)}</span></Par>
              <Par etiqueta="Plazo de entrega en SAP"><span className="text-muted-foreground">sin dato</span></Par>
              <Par etiqueta="Plazo de entrega (días)">
                <Numero valor={plazoTxt} onCambio={setPlazoTxt} max={PLAZO_MAXIMO} etiqueta="Plazo de entrega en días" />
              </Par>
              <Par etiqueta="Punto de pedido"><span className="font-mono font-medium tabular-nums">{pp === null ? '–' : conUnidad(pp, unidad)}</span></Par>
              <Par etiqueta="Stock mínimo fijo">
                <Numero valor={minimoTxt} sugerido={pp === null ? undefined : String(pp)} onCambio={setMinimoTxt} max={MINIMO_MAXIMO} etiqueta={`Stock mínimo fijo; vacío usa el punto de pedido${pp !== null ? ` (${pp})` : ''}`} />
              </Par>
              <Par etiqueta="Estado"><EstadoTexto estado={estado} unidad={unidad} /></Par>
            </div>
            <p className="mt-3 text-footnote text-muted-foreground">
              {pp === null ? (
                `Escribe el plazo de entrega en días (0 a ${cifra(PLAZO_MAXIMO)}) para calcular el punto de pedido.`
              ) : (
                <>
                  {'Punto de pedido = '}
                  <span className="font-mono tabular-nums text-foreground">{`techo(${cifra(Math.max(0, f.porFalla))} × ${cifra(plazo ?? 0)} / 365) + 1 = ${cifra(pp)}`}</span>
                  {'. Cuenta solo el uso por falla: lo de las preventivas (ZA31) se compra aparte, antes de la fecha. El plazo se escribe a mano hasta que SAP lo entregue; el mínimo vacío usa el punto de pedido.'}
                </>
              )}
            </p>
            {minimoTxt.trim() !== '' && minimoEscrito === null && (
              <p role="alert" className="mt-2 text-footnote text-ink-crit">{`El mínimo debe ser un entero de 0 a ${cifra(MINIMO_MAXIMO)}.`}</p>
            )}
          </section>
        </div>

        <section id={`s-usos-${material}`} aria-label="Dónde se usó" className="min-w-0 border-t border-border px-4 pb-4 pt-5 lg:px-7 lg:pt-6">
          <h4 className="text-headline">Dónde se usó</h4>
          {f.usos.length === 0 ? (
            <p className="mt-1 text-footnote text-muted-foreground">Sin consumo en el período.</p>
          ) : (
            <table className="mt-1 w-full border-collapse">
              <thead>
                <tr className="text-left text-footnote font-medium text-muted-foreground">
                  {thUso('fecha', 'Fecha', 'hidden whitespace-nowrap border-b border-border pr-3 font-medium md:table-cell')}
                  {thUso('trabajo', 'Trabajo', 'border-b border-border pr-3 font-medium')}
                  {thUso('maquina', 'Máquina', 'hidden border-b border-border px-3 font-medium md:table-cell')}
                  {thUso('clase', 'Clase', 'hidden border-b border-border px-3 font-medium md:table-cell')}
                  {thUso('cantidad', 'Cant.', 'border-b border-border pl-3 font-medium', true)}
                </tr>
              </thead>
              <tbody>
                {ordenUsos.ordenadas.map((u) => {
                  const clase = claseUso(u)
                  const vista = u.orden !== '' && u.orden === ordenVista
                  return (
                    <tr key={u.orden || 'sin-orden'} id={u.orden ? `uso-${material}-${u.orden}` : undefined} className={cn('align-top', vista && 'bg-primary/10')}>
                      <td className="hidden whitespace-nowrap border-b border-border py-2.5 pr-3 font-mono text-footnote tabular-nums md:table-cell">{fechaCorta(u.fecha)}</td>
                      <td className="border-b border-border py-2.5 pr-3">
                        <span className="block break-words text-subhead">{u.orden ? u.texto || `Orden ${u.orden}` : 'Consumo sin orden'}</span>
                        {u.orden && <span className="block font-mono text-footnote tabular-nums text-muted-foreground">{`Orden ${u.orden}`}</span>}
                        {u.devolvio > 0 && <span className="block text-footnote text-muted-foreground">{`Sacó ${cifra(u.saco)}, devolvió ${cifra(u.devolvio)}`}</span>}
                        <span className={cn('block text-footnote md:hidden', clase?.crit ? 'text-ink-crit' : 'text-muted-foreground')}>
                          {`${fechaCorta(u.fecha)}${clase ? ` · ${clase.texto}` : ''}`}
                        </span>
                      </td>
                      <td className="hidden border-b border-border px-3 py-2.5 text-footnote text-muted-foreground md:table-cell">
                        {u.maquina ? `${u.maquina} ${nombreArea(areas, u.ubicacion)}`.trim() : 'Sin equipo'}
                      </td>
                      <td className={cn('hidden whitespace-nowrap border-b border-border px-3 py-2.5 text-footnote md:table-cell', clase?.crit ? 'font-medium text-ink-crit' : 'text-muted-foreground')}>
                        {clase?.texto ?? '–'}
                      </td>
                      <td className="whitespace-nowrap border-b border-border py-2.5 pl-3 text-right font-mono text-subhead tabular-nums">{conUnidad(u.cantidad, unidad)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>

        <section id={`s-ent-${material}`} aria-label="Entradas a bodega" className="min-w-0 border-t border-border px-4 pb-7 pt-5 lg:px-7 lg:pt-6">
          <h4 className="text-headline">Entradas a bodega</h4>
          {f.entradas.length === 0 ? (
            <p className="mt-1 text-footnote text-muted-foreground">No entró en el período.</p>
          ) : (
            <div className="mt-1 max-w-[420px]">
              {f.entradas.map((e) => (
                <div key={e.fecha} className="flex min-h-[44px] items-center justify-between gap-4 border-b border-border text-subhead">
                  <span>
                    <span className="font-mono tabular-nums">{fechaCorta(e.fecha)}</span>
                    <span className="text-muted-foreground"> · compra</span>
                  </span>
                  <span className="font-mono tabular-nums">{`${e.cantidad > 0 ? '+' : ''}${conUnidad(e.cantidad, unidad)}`}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </article>
  )
}

/* ------------------------------------------------------- agregar de seguro */

function AgregarSeguro({ bodega, excluir, onElegir, onCerrar }: { bodega: readonly MaterialBodega[]; excluir: Set<string>; onElegir: (m: string) => void; onCerrar: () => void }) {
  const [q, setQ] = useState('')
  const encontrados = useMemo(() => {
    const t = sinTildes(q.trim())
    if (t.length < 3) return []
    return bodega.filter((m) => !excluir.has(m.material) && (m.material.includes(t) || sinTildes(m.descripcion).includes(t))).slice(0, 8)
  }, [q, bodega, excluir])
  return (
    <div className="space-y-2 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-subhead font-semibold">Agregar un repuesto de seguro</p>
          <p className="text-footnote text-muted-foreground">Repuestos sin consumo que igual deben estar en bodega. Busca por código o nombre en el MB52.</p>
        </div>
        <button type="button" aria-label="Cerrar agregar de seguro" onClick={onCerrar} className="-mr-2 grid h-[44px] w-[44px] shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted-foreground/10">
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
      <label className="flex min-h-[44px] items-center gap-2 rounded-ctl bg-muted-foreground/10 px-3">
        <Search aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código o nombre (3 letras o más)" aria-label="Buscar repuesto de seguro" className="min-w-0 flex-1 bg-transparent text-subhead outline-none" />
      </label>
      {encontrados.length > 0 && (
        <ul className="divide-y divide-border">
          {encontrados.map((m) => (
            <li key={m.material}>
              <button type="button" onClick={() => onElegir(m.material)} className="flex min-h-[44px] w-full items-center gap-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-subhead">{m.descripcion || m.material}</span>
                  <span className="block text-footnote text-muted-foreground">
                    <span className="font-mono tabular-nums">{m.material}</span>
                    {` · ${m.tipo} · stock `}
                    <span className="tabular-nums">{conUnidad(m.stock, m.unidad)}</span>
                  </span>
                </span>
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------- vista */

export function CriticosVista({ resumen, guardados, bodega, areas, hasta, fichaDe, vidaDe, seleccionado, onSeleccion, periodo }: CriticosVistaProps) {
  // Un enlace directo a la ficha abre en la bandeja donde está el repuesto.
  const [bandeja, setBandeja] = useState<Bandeja>(() => {
    const d = seleccionado ? guardados.get(seleccionado)?.decision : undefined
    return d === 'critico' ? 'criticos' : d === 'descartado' ? 'descartados' : 'pendientes'
  })
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [q, setQ] = useState('')
  const [agregando, setAgregando] = useState(false)
  /** Lista de la que se abrió la ficha: fija «3 de 345» y ‹ › aunque el repuesto cambie de bandeja al guardarlo. */
  const [recorrido, setRecorrido] = useState<{ bandeja: Bandeja; materiales: string[] } | null>(null)
  const [ultimo, setUltimo] = useState<string | null>(seleccionado)
  const [superficie, alto, estiloSuperficie] = useAltoRestante<HTMLDivElement>(seleccionado === null)
  const porMaterial = useMemo(() => new Map(resumen.candidatos.map((c) => [c.material, c])), [resumen])
  const deBodega = useMemo(() => new Map(bodega.map((m) => [m.material, m])), [bodega])

  const fila = (material: string): FilaLista => {
    const c = porMaterial.get(material) ?? null
    const b = deBodega.get(material)
    const g = guardados.get(material)
    return {
      material,
      descripcion: c?.descripcion || b?.descripcion || g?.descripcion || '',
      unidad: c?.unidad || b?.unidad || '',
      stock: c?.stock ?? b?.stock ?? 0,
      candidato: c,
      guardado: g,
    }
  }
  const pendientes = resumen.candidatos.filter((c) => !guardados.has(c.material))
  const criticos = [...guardados.values()].filter((g) => g.decision === 'critico')
  const descartados = [...guardados.values()].filter((g) => g.decision === 'descartado')
  const porFallaDe = (m: string) => porMaterial.get(m)?.porFalla ?? fichaDe(m).porFalla
  const pedir = criticos.filter((g) => {
    const f = fila(g.material)
    return calculo(porFallaDe(g.material), f.stock, g).estado?.estado === 'pedir'
  }).length

  const t = sinTildes(q.trim())
  const coincide = (f: FilaLista) => t === '' || f.material.includes(t) || sinTildes(f.descripcion).includes(t)
  let filas: FilaLista[]
  if (bandeja === 'pendientes') {
    filas = pendientes
      .filter((c) => (filtro === 'cero' ? c.enCero : filtro === 'ambos' ? c.reparoParadas && c.saleSeguido : true))
      .map((c) => fila(c.material))
  } else {
    const lista = bandeja === 'criticos' ? criticos : descartados
    filas = lista.map((g) => fila(g.material)).sort((x, y) => Number(x.stock > 0) - Number(y.stock > 0) || x.descripcion.localeCompare(y.descripcion))
  }
  filas = filas.filter(coincide)
  const columnasOrden: ColumnaOrden<FilaLista>[] = [
    { id: 'repuesto', valor: (f) => f.descripcion || f.material },
    { id: 'maquinas', valor: (f) => dondeTexto(f, areas) },
    { id: 'stock', numero: true, valor: (f) => f.stock },
    { id: 'paradas', numero: true, valor: (f) => f.candidato?.paradas },
    { id: 'dias', numero: true, valor: (f) => f.candidato?.dias },
    { id: 'maquinasA', numero: true, valor: (f) => f.candidato?.maquinasA.length },
    { id: 'usados', numero: true, valor: (f) => f.candidato?.usados },
    { id: 'minimo', numero: true, valor: (f) => calculo(porFallaDe(f.material), f.stock, f.guardado).minimo },
    {
      id: 'estado',
      numero: true,
      valor: (f) => {
        if (bandeja === 'descartados') return null
        const e = calculo(porFallaDe(f.material), f.stock, f.guardado).estado
        return e === null ? null : e.estado === 'pedir' ? e.cantidad : 0
      },
    },
  ]
  // Solo las columnas que dibuja esta bandeja: un orden por «Paradas» no sigue activo, invisible, en «Críticos».
  const idsBandeja = bandeja === 'pendientes' ? ['paradas', 'dias', 'maquinasA', 'usados'] : ['minimo', 'estado']
  const orden = useOrden(filas, columnasOrden.filter((c) => ['repuesto', 'maquinas', 'stock', ...idsBandeja].includes(c.id)))
  filas = orden.ordenadas

  const sel = seleccionado
  const fichaSel = sel ? fila(sel) : null
  const enBodega = sel ? porMaterial.has(sel) || deBodega.has(sel) || guardados.has(sel) : false

  const abrir = (m: string) => {
    setRecorrido({ bandeja, materiales: filas.map((f) => f.material) })
    setUltimo(m)
    onSeleccion(m)
  }
  const filtra = (f: Filtro) => {
    setBandeja('pendientes')
    setFiltro((actual) => (actual === f ? 'todos' : f))
  }
  const cambiaBandeja = (b: Bandeja) => {
    setBandeja(b)
    if (b !== 'criticos') setAgregando(false)
  }

  if (sel) {
    const ruta = recorrido ?? { bandeja, materiales: filas.map((f) => f.material) }
    const i = ruta.materiales.indexOf(sel)
    const vecino = (d: -1 | 1) => {
      const m = i < 0 ? undefined : ruta.materiales[i + d]
      if (!m) return null
      return () => {
        setUltimo(m)
        onSeleccion(m, true)
      }
    }
    return (
      <section aria-label="Repuestos críticos" className="min-w-0">
        {fichaSel && enBodega ? (
          <Ficha
            key={`${sel}-${guardados.get(sel)?.decididoEnMs ?? 'n'}`}
            material={sel}
            descripcion={fichaSel.descripcion}
            unidad={fichaSel.unidad}
            stock={fichaSel.stock}
            candidato={fichaSel.candidato}
            origen={fichaSel.candidato ? 'candidato' : (fichaSel.guardado?.origen ?? 'seguro')}
            ficha={fichaDe(sel)}
            vida={vidaDe(sel)}
            hasta={hasta}
            areas={areas}
            guardado={fichaSel.guardado}
            posicion={i < 0 ? null : { bandeja: NOMBRE_BANDEJA[ruta.bandeja], n: i + 1, total: ruta.materiales.length }}
            onAnterior={vecino(-1)}
            onSiguiente={vecino(1)}
            onVolver={() => onSeleccion(null)}
          />
        ) : (
          <div className="space-y-2 rounded-card bg-card p-6">
            <button type="button" onClick={() => onSeleccion(null)} className="-ml-1.5 flex min-h-[44px] items-center gap-0.5 text-body text-primary">
              <ChevronLeft aria-hidden="true" className="h-5 w-5" />
              Repuestos críticos
            </button>
            <p className="text-footnote text-muted-foreground">{`El material ${sel} no está en el MB52 vigente.`}</p>
          </div>
        )}
      </section>
    )
  }

  return (
    <section aria-label="Repuestos críticos" className="min-w-0 space-y-4">
      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between xl:gap-8">
        <div className="min-w-0">
          <h2 className="text-title1">Repuestos críticos</h2>
          <p className="mt-1 max-w-[60ch] text-footnote text-muted-foreground">
            {`Repararon paradas o salen seguido en máquinas A. Al confirmarlos se les fija un stock mínimo.${periodo ? ` Período: ${periodo}.` : ''}`}
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4 lg:flex lg:shrink-0 lg:gap-6">
          <div className={claseFaceta}>
            <Faceta
              etiqueta="Candidatos"
              valor={cifra(resumen.candidatos.length)}
              nota={pendientes.length === resumen.candidatos.length ? 'por confirmar' : `${cifra(pendientes.length)} por confirmar`}
            />
          </div>
          <FacetaFiltro activo={filtro === 'cero'} onClick={() => filtra('cero')} etiqueta="En cero hoy" valor={cifra(resumen.enCero)} nota="sin stock en bodega" tono={resumen.enCero > 0 ? 'crit' : undefined} />
          <FacetaFiltro activo={filtro === 'ambos'} onClick={() => filtra('ambos')} etiqueta="Cumplen los dos motivos" valor={cifra(resumen.ambos)} nota="pararon máquina y salen" />
          <div className={claseFaceta}>
            <Faceta
              etiqueta="Confirmados"
              valor={cifra(criticos.length)}
              nota={pedir > 0 ? <span className="font-medium text-ink-crit">{`${cifra(pedir)} por pedir`}</span> : 'ninguno por pedir'}
            />
          </div>
        </div>
      </div>

      <div ref={superficie} style={estiloSuperficie} className="flex min-w-0 flex-col overflow-hidden rounded-card bg-card">
        <div className="shrink-0 border-b border-border px-4 lg:px-6">
          <PestanasSubrayadas<Bandeja>
            ariaLabel="Bandeja de críticos"
            value={bandeja}
            onChange={cambiaBandeja}
            className="border-b-0"
            grupos={[
              [
                { value: 'pendientes', label: 'Por confirmar', cuenta: cifra(pendientes.length) },
                { value: 'criticos', label: 'Críticos', cuenta: cifra(criticos.length) },
                { value: 'descartados', label: 'Descartados', cuenta: cifra(descartados.length) },
              ],
            ]}
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-3 pt-1">
            <CampoBusqueda value={q} onChange={setQ} etiqueta="Buscar en la bandeja" placeholder="Código o nombre" className="min-w-[220px] flex-1" />
            {/* Acción de barra (como «Archivos ›»): texto del acento a 15, no un botón de formulario. */}
            <button
              type="button"
              aria-expanded={agregando}
              onClick={() => {
                setBandeja('criticos')
                setAgregando(true)
              }}
              className="min-h-[44px] rounded-full px-3 text-subhead text-primary hover:bg-primary/10"
            >
              Agregar uno de seguro
            </button>
          </div>
        </div>
        <div data-desplaza-lista="" className={cn('min-w-0', alto !== null && 'min-h-0 flex-1 overflow-y-auto pb-14')}>
          {agregando && bandeja === 'criticos' && (
            <div className="border-b border-border px-4 lg:px-6">
              <AgregarSeguro
                bodega={bodega}
                excluir={new Set([...porMaterial.keys(), ...guardados.keys()])}
                onElegir={(m) => {
                  setAgregando(false)
                  setRecorrido(null)
                  setUltimo(m)
                  onSeleccion(m)
                }}
                onCerrar={() => setAgregando(false)}
              />
            </div>
          )}
          <Lista key={`${bandeja}-${filtro}-${t}`} filas={filas} bandeja={bandeja} areas={areas} marcado={ultimo} onAbrir={abrir} porFallaDe={porFallaDe} orden={orden} />
        </div>
      </div>
    </section>
  )
}
