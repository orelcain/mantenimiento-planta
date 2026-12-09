/**
 * Pestañas PURAS del detalle de una máquina en «Gasto por máquina» (opción A aprobada el 09-12):
 * - `OrdenesMaquina`: órdenes con fecha, clase, texto breve, monto y materiales; al tocar una, sus materiales.
 * - `RepuestosMaquina`: orden por más caro / más usado / más reciente, búsqueda y filtros; al tocar uno, su línea de vida.
 * - `GraficoVida`: stock del año en escalera, entradas «+N», usos por clase de orden y tramo en cero.
 */
import { useState, type MouseEvent, type PointerEvent } from 'react'
import { Button, CampoBusqueda, Pill, SegmentedControl, UMBRAL_BUSQUEDA } from '@/components/piel'
import { CLASE_CORRECTIVA, CLASE_PREVENTIVA } from '@/services/sap/analisisIw39'
import { normaliza } from '@/services/sap/sapCarga'
import type { GastoMaquina, MaterialMaquina } from '@/services/sap/gastoPorMaquina'
import type { LineaDeVida, PuntoVida } from '@/services/sap/lineaDeVida'
import { cifra, conUnidad, fechaCorta, MESES, usoConPrecio } from './formatoSap'

const POR_VEZ = 10
const TIPO_REPUESTO = 'ZREP'
const TODAS = 'todas'

const fechaDiaMes = (iso: string) => fechaCorta(iso).slice(0, 5)

function MasFilas({ total, mostrar, onMas }: { total: number; mostrar: number; onMas: () => void }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
      <p className="text-footnote tabular-nums text-muted-foreground">{`Mostrando ${cifra(Math.min(mostrar, total))} de ${cifra(total)}`}</p>
      {total > mostrar && <Button variant="plain" onClick={onMas}>Mostrar más</Button>}
    </div>
  )
}

/** Chips de filtro: botones con estado, de 44 px de alto. */
function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={activo}
      onClick={onClick}
      className={`min-h-[44px] rounded-full px-3 text-footnote ${activo ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'}`}
    >
      {children}
    </button>
  )
}

/* ---------------------------------------------------------------- Órdenes */

type OrdenOrdenes = 'caras' | 'recientes'

export function OrdenesMaquina({ maquina: m, moneda }: { maquina: GastoMaquina; moneda?: string | null }) {
  const [orden, setOrden] = useState<OrdenOrdenes>('caras')
  const [clase, setClase] = useState(TODAS)
  const [texto, setTexto] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState(POR_VEZ)
  const clases = [...new Set(m.ordenesDetalle.map((o) => o.clase))].sort()
  const conBuscador = m.ordenesDetalle.length > UMBRAL_BUSQUEDA
  const q = conBuscador ? normaliza(texto.trim()) : ''
  const filas = m.ordenesDetalle
    .filter((o) => clase === TODAS || o.clase === clase)
    .filter((o) => q === '' || normaliza(`${o.orden} ${o.texto}`).includes(q))
    .sort((x, y) => (orden === 'recientes' ? (y.inicio ?? '').localeCompare(x.inicio ?? '') : 0) || y.valor - x.valor)
  return (
    <div className="min-w-0 space-y-3">
      <SegmentedControl<OrdenOrdenes>
        className="w-fit"
        ariaLabel="Orden de las órdenes"
        value={orden}
        onChange={setOrden}
        segments={[{ value: 'caras', label: 'Más caras' }, { value: 'recientes', label: 'Más recientes' }]}
        ajustado
      />
      <div className="flex flex-wrap gap-2">
        <Chip activo={clase === TODAS} onClick={() => setClase(TODAS)}>{`Todas · ${cifra(m.ordenesDetalle.length)}`}</Chip>
        {clases.map((c) => (
          <Chip key={c} activo={clase === c} onClick={() => setClase(c)}>
            {`${c || 'Sin clase'} · ${cifra(m.ordenesDetalle.filter((o) => o.clase === c).length)}`}
          </Chip>
        ))}
      </div>
      {conBuscador && (
        <CampoBusqueda
          value={texto}
          onChange={(t) => {
            setTexto(t)
            setMostrar(POR_VEZ)
          }}
          etiqueta="Buscar orden por número o texto"
          placeholder="Buscar por número o texto"
        />
      )}
      {filas.length === 0 && <p className="text-footnote text-muted-foreground">Ninguna orden coincide.</p>}
      <ul className="min-w-0 divide-y divide-border">
        {filas.slice(0, mostrar).map((o) => (
          <li key={o.orden}>
            <button
              type="button"
              aria-expanded={abierta === o.orden}
              onClick={() => setAbierta((a) => (a === o.orden ? null : o.orden))}
              className="flex min-h-11 w-full items-center gap-3 py-3 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words text-subhead">{o.texto || o.orden}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-footnote text-muted-foreground">
                  <span className="tabular-nums">{o.orden}</span>
                  {o.inicio && <span className="tabular-nums">{fechaCorta(o.inicio)}</span>}
                  {o.clase && <Pill tone="info">{o.clase}</Pill>}
                  <span className="tabular-nums">{`${cifra(o.materiales.length)} ${o.materiales.length === 1 ? 'material' : 'materiales'}`}</span>
                </span>
              </span>
              <span className="shrink-0 text-subhead tabular-nums">{cifra(o.valor)}</span>
            </button>
            {abierta === o.orden && <MaterialesOrden materiales={o.materiales} moneda={moneda} />}
          </li>
        ))}
      </ul>
      <MasFilas total={filas.length} mostrar={mostrar} onMas={() => setMostrar((n) => n + POR_VEZ)} />
    </div>
  )
}

function MaterialesOrden({ materiales: todos, moneda }: { materiales: GastoMaquina['ordenesDetalle'][number]['materiales']; moneda?: string | null }) {
  const [mostrar, setMostrar] = useState(POR_VEZ)
  const [texto, setTexto] = useState('')
  const conBuscador = todos.length > UMBRAL_BUSQUEDA
  const q = conBuscador ? normaliza(texto.trim()) : ''
  const materiales = q === '' ? todos : todos.filter((x) => normaliza(`${x.material} ${x.descripcion}`).includes(q))
  return (
    <div className="mb-3 space-y-2 rounded-ctl bg-muted p-3">
      {conBuscador && (
        <CampoBusqueda
          value={texto}
          onChange={(t) => {
            setTexto(t)
            setMostrar(POR_VEZ)
          }}
          etiqueta="Buscar material de la orden"
        />
      )}
      <ul className="space-y-2">
                {materiales.slice(0, mostrar).map((x) => (
                  <li key={x.material} className="flex items-start gap-3 text-footnote">
                    <span className="min-w-0 flex-1">
                      <span className="block break-words">{x.descripcion || x.material}</span>
                      <span className="block tabular-nums text-muted-foreground">
                        {`${x.material} · ${usoConPrecio(x, moneda)}`}
                      </span>
                    </span>
                    <span className="shrink-0 tabular-nums">{cifra(x.valor)}</span>
                  </li>
                ))}
      </ul>
      {materiales.length > POR_VEZ && <MasFilas total={materiales.length} mostrar={mostrar} onMas={() => setMostrar((n) => n + POR_VEZ)} />}
    </div>
  )
}

/* -------------------------------------------------------------- Repuestos */

type OrdenRepuestos = 'caro' | 'usado' | 'reciente'
export type FiltroStock = 'todos' | 'cero' | 'stock'

const ordenaRepuestos: Record<OrdenRepuestos, (x: MaterialMaquina, y: MaterialMaquina) => number> = {
  caro: (x, y) => y.valor - x.valor,
  usado: (x, y) => y.cantidad - x.cantidad || y.valor - x.valor,
  reciente: (x, y) => (y.ultima ?? '').localeCompare(x.ultima ?? '') || y.valor - x.valor,
}

export interface RepuestosMaquinaProps {
  maquina: GastoMaquina
  /** Filtro de stock al abrir (la tarjeta «en cero» abre con `cero`). */
  inicial?: FiltroStock
  vidaDe?: (material: string) => LineaDeVida | null
  /** AAAA-MM-DD: fin del eje de la línea de vida. */
  hasta: string | null
  /** Si está, tocar un repuesto abre su pantalla en vez de desplegarlo. */
  onAbrir?: (material: string) => void
  moneda?: string | null
}

export function RepuestosMaquina({ maquina: m, inicial = 'todos', vidaDe, hasta, onAbrir, moneda }: RepuestosMaquinaProps) {
  const [orden, setOrden] = useState<OrdenRepuestos>('caro')
  const [texto, setTexto] = useState('')
  const [stock, setStock] = useState<FiltroStock>(inicial)
  const [soloZrep, setSoloZrep] = useState(false)
  const [clase, setClase] = useState(TODAS)
  const [abierto, setAbierto] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState(POR_VEZ)
  const clases = [...new Set(m.materiales.flatMap((x) => x.clases))].sort()
  const q = normaliza(texto.trim())
  const filas = m.materiales
    .filter((x) => !q || normaliza(x.material).includes(q) || normaliza(x.descripcion).includes(q))
    .filter((x) => stock === 'todos' || (stock === 'cero' ? x.enCero : (x.stock ?? 0) > 0))
    .filter((x) => !soloZrep || x.tipo === TIPO_REPUESTO)
    .filter((x) => clase === TODAS || x.clases.includes(clase))
    .sort((x, y) => ordenaRepuestos[orden](x, y) || x.material.localeCompare(y.material))
  const cambia = <T,>(f: (v: T) => void) => (v: T) => {
    f(v)
    setMostrar(POR_VEZ)
  }
  return (
    <div className="min-w-0 space-y-3">
      <SegmentedControl<OrdenRepuestos>
        className="w-fit"
        ariaLabel="Orden de los repuestos"
        value={orden}
        onChange={cambia(setOrden)}
        segments={[{ value: 'caro', label: 'Más caro' }, { value: 'usado', label: 'Más usado' }, { value: 'reciente', label: 'Más reciente' }]}
        ajustado
      />
      <CampoBusqueda value={texto} onChange={cambia(setTexto)} etiqueta="Buscar repuesto por código o descripción" />
      <div className="flex flex-wrap items-center gap-2">
        <Chip activo={stock === 'cero'} onClick={() => cambia(setStock)(stock === 'cero' ? 'todos' : 'cero')}>
          {`En cero · ${cifra(m.enCero)}`}
        </Chip>
        <Chip activo={stock === 'stock'} onClick={() => cambia(setStock)(stock === 'stock' ? 'todos' : 'stock')}>Con stock</Chip>
        <Chip activo={soloZrep} onClick={() => cambia(setSoloZrep)(!soloZrep)}>Solo ZREP</Chip>
        <select
          value={clase}
          onChange={(e) => cambia(setClase)(e.target.value)}
          aria-label="Clase de orden"
          className="min-h-[44px] rounded-full bg-muted px-3 text-footnote text-foreground"
        >
          <option value={TODAS}>Clase: todas</option>
          {clases.map((c) => <option key={c} value={c}>{`Clase: ${c || 'sin clase'}`}</option>)}
        </select>
      </div>
      {filas.length === 0 ? (
        <p className="text-footnote text-muted-foreground">Ningún repuesto con esos filtros.</p>
      ) : (
        <ul className="min-w-0 divide-y divide-border">
          {filas.slice(0, mostrar).map((x) => {
            const vida = abierto === x.material ? vidaDe?.(x.material) ?? null : null
            return (
              <li key={x.material}>
                <button
                  type="button"
                  aria-expanded={onAbrir ? undefined : abierto === x.material}
                  onClick={() => (onAbrir ? onAbrir(x.material) : setAbierto((a) => (a === x.material ? null : x.material)))}
                  className="flex min-h-11 w-full items-center gap-3 py-3 text-left"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-subhead">{x.descripcion || x.material}</span>
                    <span className="block text-footnote text-muted-foreground">
                      <span className="tabular-nums">{`${x.material} · ${usoConPrecio(x, moneda)}`}</span>
                      {x.ultima && <span className="tabular-nums">{` · ${fechaCorta(x.ultima)}`}</span>}
                      {x.enCero ? (
                        <span className="text-warning"> · En cero</span>
                      ) : (
                        <span className="tabular-nums">{x.stock === null ? ' · Sin dato de stock' : ` · Stock ${conUnidad(x.stock, '')}`}</span>
                      )}
                    </span>
                  </span>
                  <span className="shrink-0 text-subhead tabular-nums">{cifra(x.valor)}</span>
                </button>
                {abierto === x.material && (
                  <div className="mb-3 rounded-ctl bg-muted p-3">
                    {vida && hasta ? (
                      <GraficoVida vida={vida} hasta={hasta} descripcion={x.descripcion || x.material} />
                    ) : (
                      <p className="text-footnote text-muted-foreground">Sin movimientos de bodega para dibujar su línea de vida.</p>
                    )}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <MasFilas total={filas.length} mostrar={mostrar} onMas={() => setMostrar((n) => n + POR_VEZ)} />
      <p className="text-footnote text-muted-foreground">El stock es el de la bodega, no uno reservado para esta máquina.</p>
    </div>
  )
}

/* ---------------------------------------------------------- Línea de vida */

const ANCHO = 460
const ALTO = 170
const IZQ = 26
const DER = 10
const ARRIBA = 20
const ABAJO = 28

/** Prosa de la línea de vida: entradas, salidas y desde cuándo está en cero. */
function lecturaVida(v: LineaDeVida): string {
  const entradas = v.puntos.filter((p) => p.cantidad > 0)
  const partes = [
    entradas.length > 0
      ? `Entraron ${cifra(v.entradas)} (${entradas.map((p) => `+${cifra(p.cantidad)} el ${fechaDiaMes(p.fecha)}`).join(', ')})`
      : 'No entró en el período',
    `salieron ${cifra(v.salidas)}`,
  ]
  const fin = v.enCeroDesde ? ` En cero desde el ${fechaDiaMes(v.enCeroDesde)}.` : ''
  return `${partes.join('; ')}.${fin}`
}

/** Datos extra de un movimiento para el detalle del gráfico (texto de la orden, máquina, parada). */
export interface DetallePuntoVida {
  texto?: string
  maquina?: string
  conParada?: boolean
}

interface GraficoVidaProps {
  vida: LineaDeVida
  hasta: string
  descripcion: string
  puntoPedido?: number
  /** Completa el detalle de un movimiento (opcional). */
  detallePunto?: (p: PuntoVida) => DetallePuntoVida | undefined
  /** Al fijar un movimiento con clic o toque. */
  onElegirPunto?: (p: PuntoVida | null) => void
  /** Sin el rótulo «Línea de vida · …» (la ficha de críticos ya lo trae en su sección). */
  sinTitulo?: boolean
}

/** Distancia máxima (en unidades del dibujo) para tomar un movimiento como apuntado. */
const RADIO_PUNTO = 9

function claseTexto(clase: string): string {
  if (clase === CLASE_CORRECTIVA) return `Correctiva ${CLASE_CORRECTIVA}`
  if (clase === CLASE_PREVENTIVA) return `Preventiva ${CLASE_PREVENTIVA}`
  return clase
}

export function GraficoVida({ vida: v, hasta, descripcion, puntoPedido, detallePunto, onElegirPunto, sinTitulo = false }: GraficoVidaProps) {
  const [cursor, setCursor] = useState<number | null>(null)
  const [fijo, setFijo] = useState<number | null>(null)
  const anio = hasta.slice(0, 4)
  const t0 = Date.parse(`${anio}-01-01`)
  const t1 = Math.max(Date.parse(hasta), t0 + 86_400_000)
  const x = (f: string) => IZQ + ((Date.parse(f) - t0) / (t1 - t0)) * (ANCHO - IZQ - DER)
  const maximo = Math.max(1, v.inicial, puntoPedido ?? 0, ...v.puntos.map((p) => p.stock))
  const y = (n: number) => ARRIBA + (1 - Math.max(0, n) / maximo) * (ALTO - ARRIBA - ABAJO)
  const puntos: string[] = [`${IZQ},${y(v.inicial)}`]
  let previo = v.inicial
  for (const p of v.puntos) {
    puntos.push(`${x(p.fecha)},${y(previo)}`, `${x(p.fecha)},${y(p.stock)}`)
    previo = p.stock
  }
  puntos.push(`${ANCHO - DER},${y(previo)}`)
  const color = (p: LineaDeVida['puntos'][number]) =>
    p.cantidad > 0 ? 'fill-primary' : p.claseOrden === CLASE_CORRECTIVA ? 'fill-destructive' : 'fill-muted-foreground'
  const marcas = [0, Math.round(maximo / 2), maximo].filter((n, i, a) => a.indexOf(n) === i)

  // Interacción: el cursor (en unidades del dibujo) marca un día; cerca de un movimiento, lo apunta.
  const aDibujo = (e: PointerEvent<SVGSVGElement> | MouseEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    if (r.width === 0) return null
    return Math.min(ANCHO - DER, Math.max(IZQ, ((e.clientX - r.left) / r.width) * ANCHO))
  }
  const cercano = (vx: number) => {
    let mejor = -1
    let dist = RADIO_PUNTO
    v.puntos.forEach((p, i) => {
      const d = Math.abs(x(p.fecha) - vx)
      if (d <= dist) { dist = d; mejor = i }
    })
    return mejor
  }
  const apuntado = cursor === null ? -1 : cercano(cursor)
  const activo = apuntado >= 0 ? apuntado : fijo
  const pActivo = activo === null ? undefined : v.puntos[activo]
  const fechaCursor = cursor === null ? null : new Date(t0 + ((cursor - IZQ) / (ANCHO - IZQ - DER)) * (t1 - t0)).toISOString().slice(0, 10)
  const stockEn = (f: string) => {
    let s = v.inicial
    for (const p of v.puntos) { if (p.fecha <= f) s = p.stock; else break }
    return s
  }
  const xInfo = pActivo ? x(pActivo.fecha) : cursor
  const elegir = (e: MouseEvent<SVGSVGElement>) => {
    const vx = aDibujo(e)
    if (vx === null) return
    const i = cercano(vx)
    const nuevo = i >= 0 && i !== fijo ? i : null
    setFijo(nuevo)
    onElegirPunto?.(nuevo === null ? null : v.puntos[nuevo] ?? null)
  }
  const extra = pActivo && detallePunto ? detallePunto(pActivo) : undefined

  return (
    <div className="min-w-0 space-y-2">
      {!sinTitulo && <p className="break-words text-subhead font-semibold">{`Línea de vida · ${descripcion}`}</p>}
      <p className="text-footnote text-muted-foreground">{`Stock de bodega en ${anio}. ${lecturaVida(v)}`}</p>
      <div className="relative">
      <svg
        viewBox={`0 0 ${ANCHO} ${ALTO}`}
        className="block h-auto w-full cursor-crosshair touch-pan-y"
        role="img"
        aria-label={`Stock del año: ${lecturaVida(v)}`}
        onPointerMove={(e) => setCursor(aDibujo(e))}
        onPointerLeave={() => setCursor(null)}
        onClick={elegir}
      >
        {v.enCeroDesde && (
          <rect
            x={x(v.enCeroDesde)}
            y={ARRIBA}
            width={Math.max(0, ANCHO - DER - x(v.enCeroDesde))}
            height={ALTO - ARRIBA - ABAJO}
            className="fill-warning opacity-20"
          />
        )}
        {marcas.map((n) => (
          <g key={n}>
            <line x1={IZQ} x2={ANCHO - DER} y1={y(n)} y2={y(n)} className="stroke-border" />
            <text x={IZQ - 6} y={y(n) + 4} textAnchor="end" className="fill-muted-foreground text-[10px]">{cifra(n)}</text>
          </g>
        ))}
        {puntoPedido !== undefined && (
          <g>
            <line x1={IZQ} x2={ANCHO - DER} y1={y(puntoPedido)} y2={y(puntoPedido)} strokeDasharray="4 4" strokeWidth={1.5} className="stroke-warning" />
            <text x={ANCHO - DER} y={y(puntoPedido) - 5} textAnchor="end" className="fill-warning text-[10px]">{`punto de pedido ${cifra(puntoPedido)}`}</text>
          </g>
        )}
        {xInfo !== null && (
          <line x1={xInfo} x2={xInfo} y1={ARRIBA} y2={ALTO - ABAJO} strokeWidth={1} className="stroke-foreground opacity-30" />
        )}
        <polyline points={puntos.join(' ')} fill="none" strokeWidth={2.2} className="stroke-primary" />
        {pActivo && (
          <circle cx={x(pActivo.fecha)} cy={y(pActivo.stock)} r={7} fill="none" strokeWidth={2} className={activo === fijo ? 'stroke-foreground' : 'stroke-foreground opacity-50'} />
        )}
        {v.puntos.map((p, i) => (
          <g key={`${p.fecha}-${i}`}>
            <circle cx={x(p.fecha)} cy={y(p.stock)} r={3.5} className={color(p)} />
            {p.cantidad > 0 && (
              <text x={x(p.fecha)} y={y(p.stock) - 7} textAnchor="middle" className="fill-primary text-[11px] font-semibold">
                {`+${cifra(p.cantidad)}`}
              </text>
            )}
          </g>
        ))}
        {MESES.map((nombre, i) => (
          <text
            key={nombre}
            x={x(`${anio}-${String(i + 1).padStart(2, '0')}-15`)}
            y={ALTO - 10}
            textAnchor="middle"
            className="fill-muted-foreground text-[10px]"
          >
            {nombre}
          </text>
        ))}
      </svg>
      {xInfo !== null && (fechaCursor || pActivo) && (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 max-w-[min(18rem,70%)] rounded-[10px] border border-border bg-popover px-3 py-2 text-footnote shadow-lg"
          style={xInfo > ANCHO / 2 ? { right: `${((ANCHO - xInfo) / ANCHO) * 100 + 2}%` } : { left: `${(xInfo / ANCHO) * 100 + 2}%` }}
        >
          {pActivo ? (
            <>
              <p className="font-semibold">
                {pActivo.cantidad > 0 ? `Entrada +${cifra(pActivo.cantidad)}` : `Salida ${cifra(Math.abs(pActivo.cantidad))}`}
                <span className="font-normal text-muted-foreground">{` · ${fechaCorta(pActivo.fecha)}`}</span>
              </p>
              {extra?.texto && <p className="break-words">{extra.texto}</p>}
              <p className="text-muted-foreground">
                {[
                  pActivo.orden && `Orden ${pActivo.orden}`,
                  pActivo.claseOrden && claseTexto(pActivo.claseOrden),
                  extra?.conParada && 'con parada',
                  extra?.maquina,
                ].filter(Boolean).join(' · ') || `Movimiento ${pActivo.clase}`}
              </p>
              <p className="text-muted-foreground">
                {'Stock después: '}<span className="tabular-nums text-foreground">{cifra(pActivo.stock)}</span>
              </p>
              {onElegirPunto && pActivo.orden && activo !== fijo && <p className="text-caption text-muted-foreground">Clic para ver la orden</p>}
            </>
          ) : (
            fechaCursor && (
              <p>
                {`${fechaCorta(fechaCursor)} · stock `}<span className="tabular-nums font-semibold">{cifra(stockEn(fechaCursor))}</span>
              </p>
            )
          )}
        </div>
      )}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
        <li className="flex items-center gap-1"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-primary" />Entrada a bodega</li>
        <li className="flex items-center gap-1"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-muted-foreground" />{`Uso en preventiva (${CLASE_PREVENTIVA}) u otra`}</li>
        <li className="flex items-center gap-1"><span aria-hidden="true" className="h-2 w-2 rounded-full bg-destructive" />{`Uso por falla (${CLASE_CORRECTIVA})`}</li>
        {v.enCeroDesde && <li className="flex items-center gap-1"><span aria-hidden="true" className="h-2 w-3 bg-warning opacity-40" />En cero</li>}
      </ul>
    </div>
  )
}
