/**
 * Bloque 3 del análisis SAP: bandeja de repuestos críticos con stock mínimo fijo (opción 1 aprobada el 09-12).
 * PC primero: lista densa a la izquierda (2/5) y ficha ancha a la derecha (3/5). En celular la ficha es una
 * pantalla apilada con ‹ Atrás (dirección `?critico=`).
 * La ficha lleva la línea de vida arriba, el cálculo del punto de pedido, una lectura en prosa,
 * «Dónde se usó» y «Entradas a bodega». Las cifras salen de `repuestosCriticos.ts` (puro, con tests).
 */
import { useMemo, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Button, Pill, SegmentedControl, buttonVariants } from '@/components/piel'
import { useToast } from '@/hooks/useToast'
import { nombreArea, type AnalisisIw39 } from '@/services/sap/analisisIw39'
import type { LineaDeVida, PuntoVida } from '@/services/sap/lineaDeVida'
import {
  estadoStock,
  lecturaCritico,
  puntoDePedido,
  type CandidatoCritico,
  type FichaCritico,
  type ResumenCriticos,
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
  onSeleccion: (material: string | null) => void
}

const plural = (n: number, uno: string, varios: string) => `${cifra(n)} ${n === 1 ? uno : varios}`
const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function Tarjeta({ valor, texto, aviso }: { valor: string; texto: string; aviso?: boolean }) {
  return (
    <div className="min-w-0 rounded-card bg-card p-3">
      <span className={`block text-title2 tabular-nums ${aviso ? 'text-warning' : ''}`}>{valor}</span>
      <span className="block text-caption text-muted-foreground">{texto}</span>
    </div>
  )
}

function Motivos({ c }: { c: CandidatoCritico }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {c.enCero && <Pill tone="critical">En cero</Pill>}
      {c.paradas > 0 && <Pill>{`Reparó ${plural(c.paradas, 'parada', 'paradas')}`}</Pill>}
      {c.dias > 0 && <Pill>{`Salió ${plural(c.dias, 'día', 'días')}`}</Pill>}
      {c.maquinasA.length > 0 && <Pill>{`${plural(c.maquinasA.length, 'máquina A', 'máquinas A')}`}</Pill>}
    </span>
  )
}

function maquinasTexto(c: CandidatoCritico, areas: Areas): string {
  const nombres = c.maquinasA.slice(0, 2).map((m) => `${m.nombre} ${nombreArea(areas, m.ubicacion)}`.trim())
  return `${nombres.join(', ')}${c.maquinasA.length > 2 ? ' y otras' : ''}`
}

/** Cómo queda un repuesto con lo guardado: punto de pedido, mínimo y estado. */
function calculo(porFalla: number, stock: number, g: CriticoGuardado | undefined) {
  const plazo = g?.plazoDias ?? null
  const pp = plazo === null ? null : puntoDePedido(porFalla, plazo)
  const minimo = g?.stockMinimo ?? pp
  return { plazo, pp, minimo, estado: minimo === null ? null : estadoStock(stock, minimo) }
}

function EstadoPill({ estado, unidad }: { estado: ReturnType<typeof estadoStock> | null; unidad: string }) {
  if (!estado) return <Pill>Falta plazo</Pill>
  return estado.estado === 'pedir' ? <Pill tone="critical">{`Pedir ${conUnidad(estado.cantidad, unidad)}`}</Pill> : <Pill tone="ok">OK</Pill>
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
  seleccionado,
  onSeleccion,
  porFallaDe,
}: {
  filas: FilaLista[]
  bandeja: Bandeja
  areas: Areas
  seleccionado: string | null
  onSeleccion: (m: string) => void
  porFallaDe: (m: string) => number
}) {
  const [cuantas, setCuantas] = useState(PAGINA)
  if (filas.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-border p-4 text-footnote text-muted-foreground">
        {bandeja === 'pendientes' ? 'No quedan candidatos con este filtro.' : bandeja === 'criticos' ? 'Aún no hay repuestos confirmados como críticos.' : 'Aún no hay descartados.'}
      </p>
    )
  }
  return (
    <div className="space-y-2">
      <ul className="min-w-0 divide-y divide-border overflow-hidden rounded-card bg-card">
        {filas.slice(0, cuantas).map((f) => {
          const sel = f.material === seleccionado
          const c = f.candidato
          return (
            <li key={f.material}>
              <button
                type="button"
                onClick={() => onSeleccion(f.material)}
                aria-current={sel ? 'true' : undefined}
                className={`flex min-h-11 w-full items-start gap-3 px-4 py-3 text-left ${sel ? 'bg-primary/10' : 'hover:bg-muted-foreground/5'}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-subhead font-semibold">{f.descripcion || f.material}</span>
                  <span className="block text-footnote text-muted-foreground">
                    <span className="tabular-nums">{f.material}</span>
                    {c && c.maquinasA.length > 0 ? ` · ${maquinasTexto(c, areas)}` : f.guardado?.origen === 'seguro' ? ' · de seguro, sin consumo' : ''}
                  </span>
                  {bandeja === 'criticos' ? (
                    <span className="mt-1 flex flex-wrap gap-1.5">
                      <EstadoPill estado={calculo(porFallaDe(f.material), f.stock, f.guardado).estado} unidad={f.unidad} />
                      <Pill>{`Stock ${conUnidad(f.stock, f.unidad)}`}</Pill>
                    </span>
                  ) : (
                    c && <Motivos c={c} />
                  )}
                </span>
                {c && (
                  <span className="shrink-0 text-right">
                    <span className="block text-headline tabular-nums">{cifra(c.usados)}</span>
                    <span className="block text-caption text-muted-foreground">usados</span>
                  </span>
                )}
                <ChevronRight aria-hidden="true" className="mt-1 h-4 w-4 shrink-0 text-muted-foreground lg:hidden" />
              </button>
            </li>
          )
        })}
      </ul>
      {filas.length > cuantas && (
        <button type="button" onClick={() => setCuantas((n) => n + PAGINA)} className="min-h-11 w-full text-subhead text-primary">
          {`Ver ${cifra(Math.min(PAGINA, filas.length - cuantas))} más de ${cifra(filas.length - cuantas)}`}
        </button>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------- ficha */

function Dato({ etiqueta, children, fuerte }: { etiqueta: string; children: ReactNode; fuerte?: boolean }) {
  return (
    <div className="flex min-h-11 items-center justify-between gap-3 border-t border-border py-2 first:border-t-0">
      <span className={fuerte ? 'text-headline' : 'text-body'}>{etiqueta}</span>
      <span className={`text-right tabular-nums ${fuerte ? 'text-headline' : 'text-body'}`}>{children}</span>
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
      className="min-h-11 w-24 rounded-[10px] bg-muted-foreground/10 px-3 text-right text-body tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    />
  )
}

const leeEntero = (s: string, max: number): number | null => {
  if (s.trim() === '') return null
  const n = Number(s)
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null
}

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
  onVolver: () => void
}

function Ficha({ material, descripcion, unidad, stock, candidato: c, origen, ficha: f, vida, hasta, areas, guardado: g, onVolver }: FichaProps) {
  const { toast } = useToast()
  const [plazoTxt, setPlazoTxt] = useState(String(g?.plazoDias ?? PLAZO_INICIAL))
  const [minimoTxt, setMinimoTxt] = useState(g?.stockMinimo != null ? String(g.stockMinimo) : '')
  const [guardando, setGuardando] = useState(false)
  const [ordenVista, setOrdenVista] = useState<string | null>(null)
  const usoPorOrden = useMemo(() => new Map(f.usos.map((u) => [u.orden, u])), [f.usos])
  const detallePunto = (p: PuntoVida) => {
    const u = p.orden ? usoPorOrden.get(p.orden) : undefined
    return u ? { texto: u.texto, maquina: u.maquina, conParada: u.conParada } : undefined
  }
  const eligePunto = (p: PuntoVida | null) => {
    const orden = p?.orden && usoPorOrden.has(p.orden) ? p.orden : null
    setOrdenVista(orden)
    if (orden) document.getElementById(`uso-${material}-${orden}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const plazo = leeEntero(plazoTxt, PLAZO_MAXIMO)
  const pp = plazo === null ? null : puntoDePedido(f.porFalla, plazo)
  const minimoEscrito = leeEntero(minimoTxt, MINIMO_MAXIMO)
  const minimo = minimoTxt.trim() === '' ? pp : minimoEscrito
  const estado = minimo === null ? null : estadoStock(stock, minimo)
  const valido = plazo !== null && minimo !== null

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

  const maquinas = c ? c.maquinasA.map((m) => `${m.nombre} ${nombreArea(areas, m.ubicacion)}`.trim()) : []
  return (
    <section aria-label={`Ficha ${descripcion || material}`} className="min-w-0 space-y-4 rounded-card bg-card p-4 lg:p-5">
      <button type="button" onClick={onVolver} className="-ml-2 flex min-h-11 items-center gap-1 px-2 text-body text-primary lg:hidden">
        <ChevronLeft aria-hidden="true" className="h-5 w-5" />
        Candidatos
      </button>
      <div className="space-y-1">
        <h3 className="break-words text-title3">{descripcion || material}</h3>
        <p className="text-footnote text-muted-foreground">
          <span className="tabular-nums">{material}</span>
          {maquinas.length > 0 ? ` · ${maquinas.slice(0, 3).join(', ')}${maquinas.length > 3 ? ` y ${cifra(maquinas.length - 3)} más` : ''}` : ' · sin uso en máquinas A'}
        </p>
        {c && <Motivos c={c} />}
        {g && (
          <p className="pt-1 text-footnote text-muted-foreground">
            {`${g.decision === 'critico' ? 'Confirmado como crítico' : 'Marcado como no crítico'}${g.decididoEnMs ? ` el ${fechaCorta(new Date(g.decididoEnMs).toISOString().slice(0, 10))}` : ''}.`}
          </p>
        )}
      </div>

      <div className="min-w-0">
        {vida && hasta ? (
          <GraficoVida vida={vida} hasta={hasta} descripcion={descripcion || material} puntoPedido={minimo ?? undefined} detallePunto={detallePunto} onElegirPunto={eligePunto} />
        ) : (
          <p className="text-footnote text-muted-foreground">Sin movimientos de bodega en el período para dibujar su línea de vida.</p>
        )}
      </div>

      <div className="grid min-w-0 gap-6 xl:grid-cols-2 xl:items-start">
        <div className="min-w-0">
          <Dato etiqueta="Usados en el período">{conUnidad(f.usados, unidad)}</Dato>
          <Dato etiqueta="Por falla (ZA30)">{conUnidad(f.porFalla, unidad)}</Dato>
          <Dato etiqueta="Stock hoy">{conUnidad(stock, unidad)}</Dato>
          <Dato etiqueta="Plazo de entrega en SAP"><span className="text-footnote text-muted-foreground">sin dato</span></Dato>
          <Dato etiqueta="Plazo de entrega (días)">
            <Numero valor={plazoTxt} onCambio={setPlazoTxt} max={PLAZO_MAXIMO} etiqueta="Plazo de entrega en días" />
          </Dato>
          <Dato etiqueta="Punto de pedido" fuerte>{pp === null ? '—' : conUnidad(pp, unidad)}</Dato>
          <Dato etiqueta="Stock mínimo fijo">
            <Numero valor={minimoTxt} sugerido={pp === null ? undefined : String(pp)} onCambio={setMinimoTxt} max={MINIMO_MAXIMO} etiqueta={`Stock mínimo fijo; vacío usa el punto de pedido${pp !== null ? ` (${pp})` : ''}`} />
          </Dato>
          <Dato etiqueta="Estado"><EstadoPill estado={estado} unidad={unidad} /></Dato>
          <p className="mt-2 rounded-[10px] bg-muted-foreground/10 px-3 py-2 text-footnote text-muted-foreground">
            {pp === null
              ? 'Escribe el plazo de entrega en días para calcular el punto de pedido.'
              : `Punto de pedido = techo(${cifra(Math.max(0, f.porFalla))} por falla × ${cifra(plazo ?? 0)} / 365) + 1 = ${cifra(pp)}. Cuenta solo el uso por falla: lo de las preventivas (ZA31) se compra aparte, antes de la fecha. El plazo se escribe a mano hasta que SAP lo entregue; el mínimo vacío usa el punto de pedido.`}
          </p>
          <div className="mt-4 space-y-2">
            <Button size="block" disabled={!valido || guardando} onClick={() => void decide('critico')}>
              {g?.decision === 'critico' ? 'Guardar cambios' : 'Guardar como crítico'}
            </Button>
            <div className="flex flex-wrap items-center justify-center gap-2">
              {g?.decision !== 'descartado' && (
                <Button variant="plain" disabled={guardando} onClick={() => void decide('descartado')}>No es crítico</Button>
              )}
              {g && <Button variant="plain" disabled={guardando} onClick={() => void deshacer()}>Volver a por confirmar</Button>}
              <Link to={`/repuestos?q=${encodeURIComponent(material)}`} className={buttonVariants({ variant: 'plain' })}>
                Pedir el repuesto
              </Link>
            </div>
          </div>
        </div>

        <div className="min-w-0 space-y-5">
          <div className="space-y-1">
            <h4 className="text-headline">Lectura</h4>
            <p className="text-body">{lecturaCritico(f, stock)}</p>
          </div>
          <div className="space-y-1">
            <h4 className="text-headline">{`Dónde se usó · ${plural(f.usos.length, 'orden', 'órdenes')}`}</h4>
            {f.usos.length === 0 ? (
              <p className="text-footnote text-muted-foreground">Sin consumo en el período.</p>
            ) : (
              <ul className="divide-y divide-border">
                {f.usos.map((u) => (
                  <li
                    key={u.orden || 'sin-orden'}
                    id={u.orden ? `uso-${material}-${u.orden}` : undefined}
                    className={`flex gap-3 py-2 ${u.orden && u.orden === ordenVista ? '-mx-2 rounded-[10px] bg-primary/10 px-2' : ''}`}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-subhead">{u.orden ? u.texto || `Orden ${u.orden}` : 'Consumo sin orden'}</span>
                      <span className="block text-footnote text-muted-foreground">
                        {`${fechaCorta(u.fecha)}${u.orden ? ` · Orden ${u.orden}` : ''} · ${u.maquina ? `${u.maquina} ${nombreArea(areas, u.ubicacion)}`.trim() : 'Sin equipo'}`}
                        {u.devolvio > 0 && ` · sacó ${cifra(u.saco)}, devolvió ${cifra(u.devolvio)}`}
                      </span>
                      {(u.clase || u.conParada) && (
                        <span className="mt-1 flex flex-wrap gap-1.5">
                          {u.clase && <Pill tone={u.clase === 'ZA30' ? 'critical' : 'neutral'}>{u.clase === 'ZA30' ? 'Correctiva ZA30' : u.clase === 'ZA31' ? 'Preventiva ZA31' : u.clase}</Pill>}
                          {u.conParada && <Pill tone="critical">Con parada</Pill>}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-subhead tabular-nums">{conUnidad(u.cantidad, unidad)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1">
            <h4 className="text-headline">Entradas a bodega</h4>
            {f.entradas.length === 0 ? (
              <p className="text-footnote text-muted-foreground">No entró en el período.</p>
            ) : (
              <ul className="divide-y divide-border">
                {f.entradas.map((e) => (
                  <li key={e.fecha} className="flex justify-between gap-3 py-2 text-body">
                    <span>{`${fechaCorta(e.fecha)} · compra`}</span>
                    <span className="tabular-nums">{`${e.cantidad > 0 ? '+' : ''}${conUnidad(e.cantidad, unidad)}`}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}

/* ------------------------------------------------------- agregar de seguro */

function AgregarSeguro({ bodega, excluir, onElegir }: { bodega: readonly MaterialBodega[]; excluir: Set<string>; onElegir: (m: string) => void }) {
  const [q, setQ] = useState('')
  const encontrados = useMemo(() => {
    const t = sinTildes(q.trim())
    if (t.length < 3) return []
    return bodega.filter((m) => !excluir.has(m.material) && (m.material.includes(t) || sinTildes(m.descripcion).includes(t))).slice(0, 8)
  }, [q, bodega, excluir])
  return (
    <div className="space-y-2 rounded-card bg-card p-4">
      <p className="text-subhead font-semibold">Agregar un repuesto de seguro</p>
      <p className="text-footnote text-muted-foreground">Repuestos sin consumo que igual deben estar en bodega. Busca por código o nombre en el MB52.</p>
      <label className="flex min-h-11 items-center gap-2 rounded-[10px] bg-muted-foreground/10 px-3">
        <Search aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Código o nombre" aria-label="Buscar repuesto de seguro" className="min-w-0 flex-1 bg-transparent text-body outline-none" />
      </label>
      {encontrados.length > 0 && (
        <ul className="divide-y divide-border">
          {encontrados.map((m) => (
            <li key={m.material}>
              <button type="button" onClick={() => onElegir(m.material)} className="flex min-h-11 w-full items-center gap-3 py-2 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-subhead">{m.descripcion || m.material}</span>
                  <span className="block text-footnote tabular-nums text-muted-foreground">{`${m.material} · ${m.tipo} · stock ${conUnidad(m.stock, m.unidad)}`}</span>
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

export function CriticosVista({ resumen, guardados, bodega, areas, hasta, fichaDe, vidaDe, seleccionado, onSeleccion }: CriticosVistaProps) {
  const [bandeja, setBandeja] = useState<Bandeja>('pendientes')
  const [filtro, setFiltro] = useState<Filtro>('todos')
  const [q, setQ] = useState('')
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

  const sel = seleccionado
  const fichaSel = sel ? fila(sel) : null
  const enBodega = sel ? porMaterial.has(sel) || deBodega.has(sel) || guardados.has(sel) : false

  return (
    <section aria-label="Repuestos críticos" className="min-w-0 space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tarjeta valor={cifra(resumen.candidatos.length)} texto="candidatos a crítico" />
        <Tarjeta valor={cifra(resumen.enCero)} texto="de ellos hoy en cero" aviso={resumen.enCero > 0} />
        <Tarjeta valor={cifra(resumen.ambos)} texto="cumplen los dos motivos" />
        <Tarjeta valor={cifra(criticos.length)} texto={pedir > 0 ? `confirmados · ${cifra(pedir)} por pedir` : 'confirmados'} aviso={pedir > 0} />
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:items-start">
        <div className={`min-w-0 space-y-3 ${sel ? 'hidden lg:block' : ''}`}>
          <div className="min-w-0 overflow-x-auto">
            <SegmentedControl<Bandeja>
              ariaLabel="Bandeja de críticos"
              value={bandeja}
              onChange={setBandeja}
              segments={[
                { value: 'pendientes', label: `Por confirmar ${cifra(pendientes.length)}` },
                { value: 'criticos', label: `Críticos ${cifra(criticos.length)}` },
                { value: 'descartados', label: `Descartados ${cifra(descartados.length)}` },
              ]}
              ajustado
            />
          </div>
          {bandeja === 'pendientes' && (
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['todos', 'Todos'],
                  ['cero', 'En cero'],
                  ['ambos', 'Los dos motivos'],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={filtro === v}
                  onClick={() => setFiltro(v)}
                  className={`min-h-11 rounded-full px-4 text-subhead ${filtro === v ? 'bg-primary text-primary-foreground' : 'bg-muted-foreground/10'}`}
                >
                  {l}
                </button>
              ))}
            </div>
          )}
          <label className="flex min-h-11 items-center gap-2 rounded-[10px] bg-card px-3">
            <Search aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por código o nombre" aria-label="Buscar en la bandeja" className="min-w-0 flex-1 bg-transparent text-body outline-none" />
          </label>
          <p className="px-1 text-footnote text-muted-foreground">
            {bandeja === 'pendientes'
              ? `${plural(filas.length, 'repuesto', 'repuestos')}. Primero los que están en cero; dentro, los que repararon más paradas.`
              : bandeja === 'criticos'
                ? 'Primero los que están en cero.'
                : 'Los marcados como no críticos no vuelven a la bandeja.'}
          </p>
          <Lista key={`${bandeja}-${filtro}-${t}`} filas={filas} bandeja={bandeja} areas={areas} seleccionado={sel} onSeleccion={onSeleccion} porFallaDe={porFallaDe} />
          {bandeja === 'criticos' && <AgregarSeguro bodega={bodega} excluir={new Set([...porMaterial.keys(), ...guardados.keys()])} onElegir={onSeleccion} />}
        </div>

        <div className={`min-w-0 lg:sticky lg:top-4 ${sel ? '' : 'hidden lg:block'}`}>
          {sel && fichaSel && enBodega ? (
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
              onVolver={() => onSeleccion(null)}
            />
          ) : (
            <p className="rounded-card border border-dashed border-border p-6 text-footnote text-muted-foreground">
              {sel ? `El material ${sel} no está en el MB52 vigente.` : 'Elige un repuesto de la lista para ver su línea de vida, calcular su punto de pedido y confirmarlo.'}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
