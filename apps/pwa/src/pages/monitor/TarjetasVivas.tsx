/**
 * Las 4 tarjetas de Eviscerado con el turno en curso: «El ahora manda» (opción B, Orel 07-12; mockup `docs/mockups/monitor-cifras-vivas.html`).
 * La cifra grande es lo que pasa ahora y el promedio del turno queda chico. Todo se lee en UN instante, el del reloj de la Baader: si deja de
 * llegar el dato, las cifras se quedan quietas y la tarjeta lo dice. Las cuentas están en `cifrasVivasEv.ts`.
 */
import { useEffect, useMemo, useState, type RefObject } from 'react'
import { Clock3, Gauge, Hash, Target } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useTamano } from './ampliarHooks'
import { mmss } from './chipDesfaseTexto'
import {
  CAMBIO_MIN_CPM, VENTANA_AHORA_MIN, VISTA_MS, cambioRitmo, estadoLinea, graderVivoEn, minutosSinListar, ritmoAndando, ritmoLinea, ritmoMaquina, siSigueAsi, sinListar,
  tramosParados, trazaRitmo, type EstadoLinea, type GraderVivo, type Instante,
} from './cifrasVivasEv'
import { FloteMas } from './FloteMas'
import { graderEn, tDelCuadro } from './graderReloj'
import { resultadoEnVivo } from './resultadoEnVivo'
import { MiniTendencia, Rica, type Tono } from './TarjetaRica'
import { hhmm, hhmmss, type DondeSeFueron, type SerieBaader, type TipoParo } from './tarjetasEvDatos'
import type { Datos } from './TarjetasEviscerado'
import { avanceDelTurno, quedanTxt, ritmoNecesario } from './tarjetasEvHechos'
import type { CuadroReloj, RelojDeDatos } from './useRelojDeDatos'

const nf = new Intl.NumberFormat('es-CL')
const int = (n: number) => nf.format(Math.round(n))
const dec = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const corto = (nombre: string) => nombre.replace(/^Evisceradora\s*/i, 'Ev ')
const PIE_CORTO = 'mt-1 block text-[11px] leading-[14px] text-muted-foreground'
/** En el celular el pie del Grader usa 3 renglones: su vecina los reserva para que las cifras de abajo calcen. */
const PIE = `${PIE_CORTO} min-h-[42px] sm:min-h-[14px]`
/** Bajo este ancho por barra la hora «02:16» choca con la vecina: van 4. */
const ANCHO_BARRA = 38
const COLOR_PARO: Record<TipoParo, string> = { sinCausa: 'var(--v2-mal)', micro: 'var(--v2-atento)', programada: 'var(--v2-gris)', imputada: 'var(--v2-ext)', deducida: 'var(--v2-ext)' }

interface Foto { x: Instante; baader: number; sinDatoDesde: string | null }

/** El instante del reloj con lo que sabe del minuto; cambia con cada pieza o segundo, no con cada cuadro. */
function useFoto(reloj: RelojDeDatos, serie: SerieBaader): Foto | null {
  const lee = useMemo(() => (c: CuadroReloj): Foto | null => {
    const r = c.rep
    if (!r || c.valor == null || c.previa?.atMs == null) return null
    const porId = new Map(r.porMaquina.map((m) => [m.id, m]))
    return {
      x: { tMs: Math.floor(r.tMs / 1000) * 1000, minMs: c.previa.atMs, maquinas: serie.maquinas.map((m) => { const q = porId.get(m.id); return { caidas: q?.encendidas ?? 0, detenida: q?.estado === 'detenida' } }) },
      baader: Math.round(c.valor),
      sinDatoDesde: r.estado === 'atrasado' ? (r.ultimaLecturaHHMM ?? hhmm(r.tMs)) : null,
    }
  }, [serie])
  const [foto, setFoto] = useState<Foto | null>(() => lee(reloj.cuadro()))
  useEffect(() => reloj.alCuadro((c) => {
    const n = lee(c)
    setFoto((a) => (a && n && a.x.tMs === n.x.tMs && a.baader === n.baader && a.sinDatoDesde === n.sinDatoDesde ? a : n))
  }), [reloj, lee])
  return foto
}

/** Piezas del Grader por minuto: el número arriba, la hora abajo; la de «ahora» se llena con cada pieza. */
function BarrasGrader({ g }: { g: GraderVivo }) {
  const { ref, w } = useTamanoRef()
  const barras = w > 0 && w / 5 < ANCHO_BARRA ? g.barras.slice(1) : g.barras
  const max = Math.max(70, ...g.barras.map((b) => b.n ?? 0))
  return (
    <span className="block">
      <span ref={ref} className="grid h-[76px] gap-1.5 text-center text-[11px] leading-[13px] tabular-nums text-muted-foreground" style={{ gridTemplateColumns: `repeat(${barras.length}, minmax(0, 1fr))` }} role="img" aria-label={barras.map((b) => `${b.ahora ? 'ahora' : hhmm(b.ms)}: ${b.n == null ? 'sin dato' : `${b.n} piezas`}`).join(', ')}>
        {barras.map((b) => (
          <span key={b.ms} className={cn('flex min-w-0 flex-col', b.ahora && 'font-semibold text-foreground')}>
            <span className="relative block min-h-0 flex-1">
              <span className="absolute inset-x-0 bottom-0 top-[14px]">
                {b.ahora && <i className="absolute inset-0 rounded-[4px] bg-muted" />}
                <i className="absolute inset-x-0 bottom-0 block h-full origin-bottom overflow-hidden rounded-[4px]" style={{ clipPath: `inset(${100 - ((b.n ?? 0) / max) * 100}% 0 0 0 round 4px)`, background: 'var(--v2-acento)', opacity: b.ahora ? 1 : 0.45 }} />
                <span className="absolute inset-x-0" style={{ bottom: b.ahora ? '100%' : `${((b.n ?? 0) / max) * 100}%` }}>{b.n ?? '—'}</span>
              </span>
            </span>
            <span className="block pt-0.5">{b.ahora ? 'ahora' : hhmm(b.ms)}</span>
          </span>
        ))}
      </span>
      <span className={PIE}>piezas que pasaron por el Grader en cada minuto</span>
    </span>
  )
}

/** `useTamano` mide un `div`; acá todo va dentro de un botón, con `span`. */
function useTamanoRef() {
  const [ref, { w }] = useTamano()
  return { ref: ref as unknown as RefObject<HTMLSpanElement>, w }
}

/** El ritmo de las Baader en 30 min y el promedio del turno. */
function Traza({ puntos, promedio, detenida }: { puntos: Array<{ x: number; v: number }>; promedio: number | null; detenida: boolean }) {
  const max = Math.max(60, promedio ?? 0, ...puntos.map((p) => p.v))
  const y = (v: number) => 96 - (v / max) * 92
  const ult = puntos[puntos.length - 1]
  const trazo = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  return (
    <span className="block">
      <span className="relative mr-1 block h-[76px]" aria-hidden>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block h-full w-full overflow-visible text-muted-foreground">
          {promedio != null && <line x1={0} x2={100} y1={y(promedio)} y2={y(promedio)} stroke="currentColor" strokeDasharray="3 4" {...trazo} />}
          <polyline points={/* decimal-tecnico: coordenadas SVG, exigen punto */ puntos.map((p) => `${(p.x * 100).toFixed(2)},${y(p.v).toFixed(2)}`).join(' ')} stroke="var(--v2-acento)" strokeWidth={2} {...trazo} />
        </svg>
        {ult && <i className="absolute block h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: '100%', top: `${y(ult.v)}%`, background: detenida ? 'var(--v2-mal)' : 'var(--v2-acento)' }} />}
      </span>
      <span className={PIE}>30 min y promedio</span>
    </span>
  )
}

/** Las detenciones de cada Baader en los 30 min que terminan en el instante. */
function Carriles30({ d, nombres, extra, tMs }: { d: DondeSeFueron; nombres: string[]; extra: ReturnType<typeof sinListar>; tMs: number }) {
  const lo = tMs - VISTA_MS
  const pos = (a: number, b: number) => ({ left: `${((Math.max(a, lo) - lo) / VISTA_MS) * 100}%`, width: `${((Math.min(b, tMs) - Math.max(a, lo)) / VISTA_MS) * 100}%` })
  const dentro = (q: { maquina: number; desdeMs: number; hastaMs: number }, m: number) => q.maquina === m && q.hastaMs > lo && q.desdeMs < tMs
  return (
    <span className="block">
      <span className="flex h-[76px] flex-col justify-around" aria-hidden>
        {nombres.map((n, m) => (
          <span key={n} className="flex items-center gap-2 text-[11px] leading-[14px] text-muted-foreground">
            <span className="w-7 shrink-0">{corto(n)}</span>
            <span className="relative block h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
              {d.paros.map((p, i) => (dentro(p, m) ? <i key={i} className="absolute inset-y-0 block min-w-[2px]" style={{ ...pos(p.desdeMs, p.hastaMs), background: COLOR_PARO[p.tipo] }} /> : null))}
              {extra.map((p, i) => (dentro(p, m) ? <i key={`x${i}`} className="absolute inset-y-0 block min-w-[2px]" style={{ ...pos(p.desdeMs, p.hastaMs), background: 'var(--v2-mal)' }} /> : null))}
            </span>
          </span>
        ))}
      </span>
      <span className={PIE_CORTO}>detenciones, 30 min</span>
    </span>
  )
}

/** «Ev 3», «Ev 1 y Ev 3», «las tres Baader». */
function quienes(e: EstadoLinea, nombres: string[]): string {
  if (e.linea) return nombres.length === 3 ? 'las tres Baader' : 'todas las Baader'
  return e.paradas.map((m) => corto(nombres[m] ?? '')).join(' y ')
}

export function TarjetasVivas({ d, serie, reloj, detenciones, abrir }: { d: Datos; serie: SerieBaader; reloj: RelojDeDatos; detenciones: number; abrir: (id: string) => () => void }) {
  const { e, donde, vivo } = d
  const foto = useFoto(reloj, serie)
  const min = e.grader?.min ?? null
  const piezas = e.grader?.piezas ?? null
  const relojGrader = useMemo<RelojDeDatos | null>(() => {
    if (!min || piezas == null) return null
    const del = (c: CuadroReloj): CuadroReloj => { const t = tDelCuadro(c); return { ...c, valor: t == null ? piezas : graderEn(min, piezas, t) } }
    return { ...reloj, cuadro: () => del(reloj.cuadro()), alCuadro: (fn) => reloj.alCuadro((c) => fn(del(c))) }
  }, [reloj, min, piezas])
  if (!foto) return null

  const { x, baader, sinDatoDesde } = foto
  const { tMs } = x
  const nombres = e.maquinas.map((m) => m.name)
  const finMs = vivo?.finMs ?? e.finMs
  const g = e.grader && min ? graderVivoEn({ min, piezas: e.grader.piezas, g0: e.grader.g0, serie, x, manualLeida: d.man?.manual ?? null, nBarras: 5 }) : null
  const total = g?.piezas ?? piezas
  const tramos = tramosParados(serie, d.eventos, x)
  const linea = estadoLinea(serie, d.eventos, x, tramos)
  const extra = sinListar(tramos, donde.paros, donde.iniMs)
  const quieto: { veredicto: string; tono: Tono } | null = sinDatoDesde ? { veredicto: `Sin dato nuevo desde las ${sinDatoDesde}`, tono: 'atento' } : null

  // 1 · Piezas
  const av = avanceDelTurno(e.meta, baader, e.iniMs, tMs, finMs)
  const vPiezas: { veredicto?: string; tono: Tono } = quieto
    ?? (g?.quietoDesdeMs != null ? { veredicto: `Sin piezas nuevas del Grader desde las ${hhmm(g.quietoDesdeMs)}`, tono: 'mal' }
      : av ? { veredicto: `${av.metaPct} % de la meta en el ${av.turnoPct} % del turno`, tono: av.metaPct >= av.turnoPct ? 'bien' : 'atento' } : { tono: 'neutro' })
  const p0 = g?.p0 ?? e.grader?.g0 ?? null
  const manual = g ? g.manual : d.man ? Math.max(0, d.man.manual) : null

  // 2 · Ritmo
  const cambio = cambioRitmo(serie, x)
  const vRitmo: { veredicto?: string; tono: Tono } = quieto
    ?? (linea.linea ? { veredicto: 'La línea está detenida', tono: 'mal' }
      : cambio == null ? { tono: 'neutro' }
        : Math.abs(cambio) < CAMBIO_MIN_CPM ? { veredicto: 'parejo con los 10 min previos', tono: 'neutro' }
          : cambio > 0 ? { veredicto: `▲ ${cambio} más que los 10 min previos`, tono: 'bien' } : { veredicto: `▼ ${-cambio} menos que los 10 min previos`, tono: 'atento' })

  // 3 · Resultado: la proyección aprobada no cambia
  const r = vivo ? resultadoEnVivo({ proyeccion: vivo.proyeccion, meta: e.meta, detenida: linea.linea, aHora: null }) : null
  const falta = e.meta ? e.meta - baader : null
  const nec = ritmoNecesario(e.meta, baader, tMs, finMs)
  const sigue = linea.linea ? null : siSigueAsi({ baader, tMs, finMs, pausaMin: vivo?.pausaMin ?? 0, ritmo: ritmoAndando(serie, x) })
  const tonoR: Tono = !r || r.pausa ? 'neutro' : r.dif != null && r.dif < 0 ? 'mal' : 'bien'
  const vResultado: { veredicto: string; tono: Tono } = quieto ?? {
    veredicto: !r ? 'sin proyección al cierre' : r.pausa ? 'la proyección vuelve al reanudar' : r.dif == null ? 'a este ritmo' : r.dif < 0 ? `▼ no llega: faltarían ${int(-r.dif)}` : r.dif === 0 ? 'llega justo a la meta' : `▲ llega: ${int(r.dif)} sobre la meta`,
    tono: tonoR,
  }

  // 4 · Dónde se fueron
  const parada = linea.paradas.length > 0
  const vDonde: { veredicto: string; tono: Tono } = quieto
    ?? (parada ? { veredicto: linea.exacto ? `Desde las ${hhmmss(linea.desdeMs)}` : `Desde las ${hhmm(linea.desdeMs)}, hora al minuto`, tono: 'mal' }
      : { veredicto: linea.ultima ? `Última: ${corto(nombres[linea.ultima.maquina] ?? '')}, ${mmss(linea.ultima.segundos)}, hasta las ${hhmm(linea.ultima.hastaMs)}` : 'sin detenciones', tono: 'neutro' })
  const ic = 'h-4 w-4'
  return (
    <>
      <Rica
        ancho titulo="Piezas del turno" icono={<Hash className={ic} />} n={int(total ?? baader)} u={total != null ? 'pz en el Grader' : 'pz de las Baader'} {...vPiezas}
        flote={<FloteMas reloj={relojGrader ?? reloj} />}
        dibujo={g ? <BarrasGrader g={g} /> : undefined}
        hechos={[
          { k: 'Baader', v: <span className="relative inline-flex items-end">{int(baader)}{total != null && <FloteMas reloj={reloj} className="flote-linea" />}</span> },
          manual != null ? { k: 'Manual', v: int(manual) } : null,
          p0 != null && total != null ? { k: 'Puerta 0', v: int(p0), nota: total > 0 ? `${dec((p0 / total) * 100)} %` : undefined } : null,
          p0 != null && total != null ? { k: 'A gates', v: int(Math.max(0, total - p0)) } : null,
        ]}
        onAbrir={abrir('piezas')}
      />
      <Rica
        ancho titulo="Ritmo de las Baader" icono={<Gauge className={ic} />} n={linea.linea ? '0' : int(ritmoLinea(serie, x, VENTANA_AHORA_MIN))} u="pz/min ahora" {...vRitmo}
        dibujo={<Traza puntos={trazaRitmo(serie, x)} promedio={d.ritmo.baader} detenida={linea.linea} />}
        hechos={[
          ...serie.maquinas.map((_, m) => ({ k: corto(nombres[m] ?? ''), v: linea.paradas.includes(m) ? <span style={{ color: 'var(--v2-mal-texto)' }}>0</span> : dec(ritmoMaquina(serie, x, m, VENTANA_AHORA_MIN)) })),
          { k: 'Promedio', v: dec(d.ritmo.baader) },
        ]}
        onAbrir={abrir('ritmo')}
      />
      <Rica
        ancho titulo="Resultado del turno" icono={<Target className={ic} />} n={r?.n ?? int(baader)} u={r?.u ?? 'pz hasta ahora'} {...vResultado}
        dibujo={(
          <span className="block">
            <MiniTendencia e={e} serie={serie} proyeccion={r && !r.pausa ? vivo?.proyeccion ?? null : null} color={tonoR === 'mal' ? 'var(--v2-mal-texto)' : 'rgb(var(--brand-ink))'} alto="h-[76px]" />
            <span className={PIE_CORTO}>{e.meta ? `punteada: meta ${int(e.meta)}` : 'sin meta del turno'}</span>
          </span>
        )}
        hechos={[
          falta != null ? { k: 'Faltan', v: falta > 0 ? int(falta) : 'cumplida' } : null,
          nec != null && nec > 0 ? { k: 'Necesita', v: dec(nec), nota: '/min' } : null,
          { k: 'Si sigue así', v: linea.linea ? 'en pausa' : sigue == null ? '—' : int(sigue) },
          { k: 'Quedan', v: quedanTxt(tMs, finMs) ?? '—' },
        ]}
        onAbrir={abrir('meta')}
      />
      <Rica
        ancho titulo="Dónde se fueron" icono={<Clock3 className={ic} />} n={mmss(linea.segundos)} {...vDonde}
        u={parada ? `${linea.paradas.length > 1 ? 'detenidas' : 'detenida la'} ${quienes(linea, nombres)}` : nombres.length === 3 ? 'andando las tres' : 'andando todas'}
        dibujo={<Carriles30 d={donde} nombres={nombres} extra={extra} tMs={tMs} />}
        hechos={[
          { k: 'Detenidas', v: dec(donde.totalMin + minutosSinListar(linea, extra, tMs)), nota: 'min' },
          { k: 'Sin causa', v: dec(donde.porTipo.sinCausa.min), nota: 'min' },
          { k: 'Detenciones', kCorto: 'Detenc.', v: int(detenciones) },
          { k: 'Micro', v: int(e.microTotal ?? donde.porTipo.micro.n) },
        ]}
        onAbrir={abrir('donde')}
      />
    </>
  )
}
