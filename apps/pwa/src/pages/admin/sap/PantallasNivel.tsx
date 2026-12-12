/**
 * Navegación por niveles del análisis SAP (opción A aprobada el 09-12): Global → máquina → repuesto.
 * Cada pantalla cabe casi sin scroll; las listas muestran pocas filas y un «Ver todas ›».
 * - `ResumenGlobal`: dos cifras, las máquinas que más gastan y unas preguntas.
 * - `PantallaMaquina`: tarjetas, gasto por mes, órdenes más caras y repuestos en cero.
 * - `PantallaRepuesto`: línea de vida en grande y dónde se usó.
 */
import { useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Pill } from '@/components/piel'
import { CLASE_CORRECTIVA, CLASE_PREVENTIVA, nombreArea, type AnalisisIw39 } from '@/services/sap/analisisIw39'
import type { GastoMaquina, GastoPorMaquina } from '@/services/sap/gastoPorMaquina'
import type { LineaDeVida } from '@/services/sap/lineaDeVida'
import { precioUnitario } from '@/services/sap/precioUnitario'
import { cifra, conUnidad, fechaCorta, unitarioEnLinea, usoConPrecio, valorConMoneda } from './formatoSap'
import { GastoPorMesMaquina } from './GastoPorMesVista'
import { GraficoVida, OrdenesMaquina, RepuestosMaquina } from './PanelMaquina'

type Areas = AnalisisIw39['areas']
const ordenesTexto = (n: number) => `${cifra(n)} ${n === 1 ? 'orden' : 'órdenes'}`
const fechaDiaMes = (iso: string) => fechaCorta(iso).slice(0, 5)

/* ------------------------------------------------------------ piezas comunes */

export function Atras({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button type="button" onClick={onClick} className="-ml-2 flex min-h-11 items-center gap-1 px-2 text-body text-primary">
      <ChevronLeft aria-hidden="true" className="h-5 w-5" />
      <span className="min-w-0 truncate">{children}</span>
    </button>
  )
}

export function Encabezado({ titulo, accion, onAccion }: { titulo: string; accion?: string; onAccion?: () => void }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-1">
      <h3 className="text-title3">{titulo}</h3>
      {accion && onAccion && (
        <button type="button" onClick={onAccion} className="min-h-11 shrink-0 text-subhead text-primary">{`${accion} ›`}</button>
      )}
    </div>
  )
}

/** Fila tocable de una lista agrupada. */
export function Fila({ titulo, detalle, valor, onClick, soloPc }: { titulo: string; detalle: ReactNode; valor: string; onClick: () => void; soloPc?: boolean }) {
  return (
    <li className={soloPc ? 'hidden lg:list-item' : undefined}>
      <button type="button" onClick={onClick} className="flex min-h-11 w-full items-center gap-3 py-3 text-left">
        <span className="min-w-0 flex-1">
          <span className="block break-words text-subhead">{titulo}</span>
          <span className="block text-footnote text-muted-foreground">{detalle}</span>
        </span>
        <span className="shrink-0 text-subhead tabular-nums">{valor}</span>
        <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  )
}

export function Lista({ children }: { children: ReactNode }) {
  return <ul className="min-w-0 divide-y divide-border rounded-card bg-card px-4">{children}</ul>
}

export function Tarjeta({ valor, texto, aviso, onClick }: { valor: string; texto: string; aviso?: boolean; onClick?: () => void }) {
  const cuerpo = (
    <>
      <span className={`block text-title2 tabular-nums ${aviso ? 'text-warning' : ''}`}>{valor}</span>
      <span className="block text-caption text-muted-foreground">{`${texto}${onClick ? ' ›' : ''}`}</span>
    </>
  )
  const clase = 'min-w-0 rounded-card bg-card p-3 text-left'
  return onClick ? <button type="button" onClick={onClick} className={clase}>{cuerpo}</button> : <div className={clase}>{cuerpo}</div>
}

/* ------------------------------------------------------------------ Global */

export interface ResumenGlobalProps {
  gasto: GastoPorMaquina
  areas: Areas
  moneda: string | null
  onMaquina: (equipo: string) => void
  onVerMaquinas: () => void
  /** Abre un repuesto desde la máquina que más lo usó. */
  onRepuesto?: (equipo: string, material: string) => void
}

export function ResumenGlobal({ gasto: g, areas, moneda, onMaquina, onVerMaquinas, onRepuesto }: ResumenGlobalProps) {
  const top = [...g.maquinas].sort((x, y) => y.valor - x.valor).slice(0, 10)
  const ceros = new Map<string, { material: string; descripcion: string; valor: number; cantidad: number; maquinas: GastoMaquina[] }>()
  for (const m of g.maquinas) {
    for (const x of m.materiales) {
      if (!x.enCero) continue
      const c = ceros.get(x.material) ?? { material: x.material, descripcion: x.descripcion, valor: 0, cantidad: 0, maquinas: [] }
      c.valor += x.valor
      c.cantidad += x.cantidad
      c.maquinas.push(m)
      ceros.set(x.material, c)
    }
  }
  const topCero = [...ceros.values()].sort((x, y) => y.valor - x.valor).slice(0, 10)
  const enCero = g.repuestosEnCero
  return (
    <section aria-label="Resumen" className="min-w-0 space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <Tarjeta valor={cifra(g.conMaquina)} texto={`${moneda ?? 'valor'} en ${cifra(g.maquinas.length)} máquinas`} />
        <Tarjeta valor={cifra(enCero)} texto="repuestos usados, hoy en cero" aviso={enCero > 0} onClick={onVerMaquinas} />
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0 space-y-2">
          <Encabezado titulo="Máquinas que más gastan" accion={`Ver las ${cifra(g.maquinas.length)}`} onAccion={onVerMaquinas} />
          <Lista>
            {top.map((m, i) => (
              <Fila
                key={m.equipo}
                soloPc={i >= 5}
                titulo={m.nombre || m.equipo}
                detalle={
                  <>
                    {`${nombreArea(areas, m.ubicacion)} · ${ordenesTexto(m.ordenes)}`}
                    {m.enCero > 0 && <span className="text-warning">{` · ${cifra(m.enCero)} en cero`}</span>}
                  </>
                }
                valor={cifra(m.valor)}
                onClick={() => onMaquina(m.equipo)}
              />
            ))}
          </Lista>
        </div>
        {onRepuesto && topCero.length > 0 && (
          <div className="hidden min-w-0 space-y-2 lg:block">
            <Encabezado titulo="Repuestos en cero que más se usaron" />
            <Lista>
              {topCero.map((c) => (
                <Fila
                  key={c.material}
                  titulo={c.descripcion || c.material}
                  detalle={
                    <span className="tabular-nums">
                      {[c.material, c.maquinas.length === 1 ? '1 máquina' : `${cifra(c.maquinas.length)} máquinas`, unitarioEnLinea(precioUnitario(c.valor, c.cantidad), moneda)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  }
                  valor={cifra(c.valor)}
                  onClick={() => onRepuesto([...c.maquinas].sort((x, y) => y.valor - x.valor)[0]!.equipo, c.material)}
                />
              ))}
            </Lista>
          </div>
        )}
      </div>
    </section>
  )
}

/* ----------------------------------------------------------------- Máquina */

type SubVista = 'resumen' | 'ordenes' | 'repuestos' | 'mes'

export interface PantallaMaquinaProps {
  maquina: GastoMaquina
  areas: Areas
  moneda: string | null
  hasta: string | null
  onVolver: () => void
  onRepuesto: (material: string) => void
}

export function PantallaMaquina({ maquina: m, areas, moneda, hasta, onVolver, onRepuesto }: PantallaMaquinaProps) {
  const [sub, setSub] = useState<SubVista>('resumen')
  const [filtro, setFiltro] = useState<'todos' | 'cero'>('todos')
  const [mesInicial, setMesInicial] = useState<string | null>(null)
  const nombre = m.nombre || m.equipo
  const verRepuestos = (f: 'todos' | 'cero') => {
    setFiltro(f)
    setSub('repuestos')
  }
  const titulo = (
    <div className="space-y-1">
      <h2 className="break-words text-title2">{nombre}</h2>
      <p className="text-footnote tabular-nums text-muted-foreground">
        {`${nombreArea(areas, m.ubicacion)} · ${m.equipo} · ${valorConMoneda(m.valor, moneda)} en el período`}
      </p>
    </div>
  )
  if (sub !== 'resumen') {
    const etiqueta = { ordenes: `Órdenes · ${cifra(m.ordenesDetalle.length)}`, repuestos: 'Repuestos', mes: 'Gasto mes a mes' }[sub]
    return (
      <section aria-label={`${nombre} · ${etiqueta}`} className="min-w-0 space-y-4">
        <Atras onClick={() => setSub('resumen')}>{nombre}</Atras>
        <h2 className="text-title2">{etiqueta}</h2>
        <div className="min-w-0 rounded-card bg-card p-4">
          {sub === 'ordenes' && <OrdenesMaquina maquina={m} moneda={moneda} />}
          {sub === 'repuestos' && <RepuestosMaquina maquina={m} inicial={filtro} hasta={hasta} onAbrir={onRepuesto} moneda={moneda} />}
          {sub === 'mes' && hasta && <GastoPorMesMaquina maquina={m} moneda={moneda} hasta={hasta} inicial={mesInicial ?? undefined} />}
        </div>
      </section>
    )
  }
  const preventivas = m.ordenesDetalle.filter((o) => o.clase === CLASE_PREVENTIVA).length
  const correctivas = m.ordenesDetalle.filter((o) => o.clase === CLASE_CORRECTIVA).length
  const enCero = m.materiales.filter((x) => x.enCero).sort((x, y) => y.valor - x.valor)
  return (
    <section aria-label={`Máquina ${nombre}`} className="min-w-0 space-y-4">
      <Atras onClick={onVolver}>Global</Atras>
      {titulo}
      <div className="grid grid-cols-3 gap-2">
        <Tarjeta valor={cifra(m.ordenes)} texto={`órdenes · ${cifra(preventivas)} preventivas, ${cifra(correctivas)} correctivas`} onClick={() => setSub('ordenes')} />
        <Tarjeta valor={cifra(m.usados)} texto="materiales usados" onClick={() => verRepuestos('todos')} />
        <Tarjeta valor={cifra(m.enCero)} texto="repuestos usados, hoy en cero" aviso={m.enCero > 0} onClick={m.enCero > 0 ? () => verRepuestos('cero') : undefined} />
      </div>
      <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:items-start xl:grid-cols-3">
        {hasta && (
          <div className="min-w-0 space-y-2">
            <Encabezado
              titulo={`Gasto por mes${moneda ? ` (${moneda})` : ''}`}
              accion="Ver mes a mes"
              onAccion={() => {
                setMesInicial(null)
                setSub('mes')
              }}
            />
            <div className="rounded-card bg-card p-4">
              <GastoPorMesMaquina
                maquina={m}
                moneda={moneda}
                hasta={hasta}
                onMes={(mes) => {
                  setMesInicial(mes)
                  setSub('mes')
                }}
              />
            </div>
          </div>
        )}
        <div className="contents">
          <div className="min-w-0 space-y-2">
            <Encabezado titulo="Órdenes" accion={`Ver las ${cifra(m.ordenesDetalle.length)}`} onAccion={() => setSub('ordenes')} />
            <Lista>
              {m.ordenesDetalle.slice(0, 8).map((o, i) => (
                <Fila
                  key={o.orden}
                  soloPc={i >= 3}
                  titulo={o.texto || o.orden}
                  detalle={
                    <span className="inline-flex flex-wrap items-center gap-x-2">
                      <span className="tabular-nums">{o.orden}</span>
                      {o.clase && <Pill tone="info">{o.clase}</Pill>}
                      <span className="tabular-nums">{`${cifra(o.materiales.length)} ${o.materiales.length === 1 ? 'material' : 'materiales'}`}</span>
                    </span>
                  }
                  valor={cifra(o.valor)}
                  onClick={() => setSub('ordenes')}
                />
              ))}
            </Lista>
          </div>
          {enCero.length > 0 && (
            <div className="min-w-0 space-y-2">
              <Encabezado titulo="Repuestos en cero" accion={`Ver los ${cifra(enCero.length)}`} onAccion={() => verRepuestos('cero')} />
              <Lista>
                {enCero.slice(0, 8).map((x, i) => (
                  <Fila
                    key={x.material}
                    soloPc={i >= 3}
                    titulo={x.descripcion || x.material}
                    detalle={<span className="tabular-nums">{`${x.material} · ${usoConPrecio(x, moneda)}`}</span>}
                    valor={cifra(x.valor)}
                    onClick={() => onRepuesto(x.material)}
                  />
                ))}
              </Lista>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Repuesto */

export interface PantallaRepuestoProps {
  material: string
  gasto: GastoPorMaquina
  areas: Areas
  vida: LineaDeVida | null
  hasta: string | null
  /** Nombre de la máquina de la que se llegó, para el botón Atrás. */
  desde: string
  onVolver: () => void
  onMaquina: (equipo: string) => void
}

export function PantallaRepuesto({ material, gasto: g, areas, vida, hasta, desde, onVolver, onMaquina }: PantallaRepuestoProps) {
  const usos = g.maquinas
    .map((m) => ({ m, x: m.materiales.find((y) => y.material === material) }))
    .filter((u): u is { m: GastoMaquina; x: NonNullable<typeof u.x> } => u.x !== undefined)
    .sort((a, b) => b.x.cantidad - a.x.cantidad || (b.x.ultima ?? '').localeCompare(a.x.ultima ?? ''))
  const dato = usos[0]?.x
  const descripcion = dato?.descripcion || material
  return (
    <section aria-label={`Repuesto ${descripcion}`} className="min-w-0 space-y-4">
      <Atras onClick={onVolver}>{desde}</Atras>
      <div className="space-y-1">
        <h2 className="break-words text-title2">{descripcion}</h2>
        <p className="text-footnote text-muted-foreground">
          <span className="tabular-nums">{material}</span>
          {dato?.tipo && ` · ${dato.tipo}`}
          {dato?.enCero || (dato?.stock ?? null) === 0 ? (
            <span className="text-warning">{` · hoy en cero${vida?.enCeroDesde ? ` desde el ${fechaDiaMes(vida.enCeroDesde)}` : ''}`}</span>
          ) : (
            dato?.stock != null && <span className="tabular-nums">{` · stock ${conUnidad(dato.stock, dato.unidad)}`}</span>
          )}
        </p>
      </div>
      {vida && (
        <div className="grid grid-cols-2 gap-2">
          <Tarjeta valor={cifra(vida.entradas)} texto={`entraron a bodega en ${hasta?.slice(0, 4) ?? 'el período'}`} />
          <Tarjeta valor={cifra(vida.salidas)} texto={`salieron, ${usos.length === 1 ? 'en 1 máquina' : `en ${cifra(usos.length)} máquinas`}`} />
        </div>
      )}
      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0 rounded-card bg-card p-4">
          {vida && hasta ? (
            <GraficoVida vida={vida} hasta={hasta} descripcion={descripcion} />
          ) : (
            <p className="text-footnote text-muted-foreground">Sin movimientos de bodega para dibujar su línea de vida.</p>
          )}
        </div>
        {usos.length > 0 && (
          <div className="min-w-0 space-y-2">
            <Encabezado titulo="Dónde se usó" />
            <Lista>
              {usos.map(({ m, x }) => (
                <Fila
                  key={m.equipo}
                  titulo={m.nombre || m.equipo}
                  detalle={`${nombreArea(areas, m.ubicacion)}${x.ultima ? ` · último uso ${fechaDiaMes(x.ultima)}` : ''}`}
                  valor={conUnidad(x.cantidad, x.unidad)}
                  onClick={() => onMaquina(m.equipo)}
                />
              ))}
            </Lista>
          </div>
        )}
      </div>
      <p className="text-footnote text-muted-foreground">El stock es el de la bodega, no uno reservado para una máquina.</p>
    </section>
  )
}
