/**
 * Las 4 tarjetas del monitor de Eviscerado (aprobadas por Orel el 06-12): «Piezas del turno», «Ritmo», «Resultado del
 * turno» y «Dónde se fueron las piezas». Cada dato vive en UNA sola tarjeta y todas comparten el mismo detalle por niveles
 * (hasta 5): tarjeta › tema › hora › minuto › pieza (o evento). Las cifras salen de `tarjetasEvDatos.ts` (núcleo puro).
 *
 * Solo para líneas con Grader (Eviscerado Chonchi). El Grader por minuto viene del resumen público v2 (`live.grader.min`);
 * con un doc v1 las tablas por hora del Grader no salen y la tarjeta lo dice. La pieza suelta no está en el doc público.
 */
import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { ChevronLeft, Clock3, Gauge, Hash, Layers, Target } from 'lucide-react'
import { Button } from '@/components/piel/Button'
import { Sheet } from '@/components/piel/Sheet'
import { cn } from '@/lib/utils'
import {
  DESFASE_GRADER_MIN, HORA_MS, graderAlineado, p0Seteo, textoP0, apilar, manualDelTurno, pilaDePedido, type PedidoEv, MIN_MS, contraOtrosTurnos, hhmm, hhmmss, horaMetaCumplida, horasDelTurno, porLote,
  referenciasRitmo, ritmoDeHora, ritmoTurno, TIPOS_PARO, versusMaquina, versusTurnos,
  type DondeSeFueron, type FilaHora, type Paro, type SerieBaader, type TipoParo,
} from './tarjetasEvDatos'
import type { EntradaTarjetasEv } from './tarjetasEvEntrada'
import { claveCausa, dondeConCausas, imputable, lineaTarjeta, minuscula, nombreCausa, porCausa, porQue, type GrupoCausa, type Imputacion } from './causasParos'
import { HojaImputar } from './HojaImputar'
import { useImputaciones, type Imputar } from './useImputaciones'
import { resultadoEnVivo } from './resultadoEnVivo'
import { useCifrasVivas, VistaVivaCtx } from './useCifrasVivas'
import { clasificarMicros } from './microCausa'
import { calibracionDe } from './causasCalibracion'
import { ResumenCausasMicro } from './ResumenCausas'
import { FloteMas } from './FloteMas'
import { avanceDelTurno, quedanTxt, ritmoNecesario } from './tarjetasEvHechos'
import { graderEn, tDelCuadro } from './graderReloj'
import { useReproduccion } from './useReproduccionMinuto'
import type { CuadroReloj, RelojDeDatos } from './useRelojDeDatos'

// ── Entrada y armado ────────────────────────────────────────────────────────


/** Lo que «Resultado del turno» necesita del turno en curso; null con el turno cerrado. */
export interface VivoResultado { proyeccion: number | null; detenida: boolean }

function armar(e: EntradaTarjetasEv, vivo: VivoResultado | null, imputaciones: Imputacion[], imputar: Imputar | null) {
  const nMaq = e.maquinas.length
  // `stopEvents[].m` indexa `stopMachines`: se reordena a `maquinas` por id.
  const idx = e.stopMachines.map((id) => e.maquinas.findIndex((m) => m.id === id))
  const eventos = e.stopEvents.map((s) => ({ ...s, m: idx[s.m] ?? -1 }))
  const donde = dondeConCausas({ cerrado: e.cerrado, imputaciones, stopEvents: eventos, stopReasons: e.stopReasons, nMaquinas: nMaq, iniMs: e.iniMs, finMs: Math.min(e.finMs, e.cerrado ? e.finMs : e.finPiezasMs) })
  const man = manualDelTurno({ grader: e.grader, baader: e.baader, serie: e.serie, iniMs: e.iniMs, finMs: e.finPiezasMs, cerrado: e.cerrado })
  const ritmo = ritmoTurno({ manual: man?.manual ?? null, baader: e.baader, maquinas: e.maquinas, andandoMin: e.andandoMin })
  const ref = referenciasRitmo(e.shiftStats, e.shiftId, e.dateKey)
  const vs = versusTurnos(e.shiftStats, e.shiftId, e.dateKey, ritmo.baader)
  const vsMaq = e.maquinas.map((m, k) => versusMaquina(e.shiftStats, e.shiftId, e.dateKey, m.name, ritmo.porMaquina[k]?.cpm ?? null))
  const gmin = e.grader?.min ?? null
  const serie = e.serie ? { ...e.serie, maquinas: e.maquinas.map((m) => e.serie!.maquinas.find((q) => q.id === m.id) ?? { id: m.id, nombre: m.name, cycles: [] }) } : null
  const horas = serie ? horasDelTurno({ serie, finMs: e.finPiezasMs, grader: gmin }) : []
  const metaMs = serie && e.meta ? horaMetaCumplida(serie, e.meta, e.finPiezasMs) : null
  const otros = contraOtrosTurnos(e.shiftStats, e.shiftId, { dateKey: e.dateKey, total: e.baader }, e.meta)
  const lotes = gmin ? porLote(gmin) : []
  // Las micro con hora y su causa (06-12: el resumen sale de bajo «Ritmo en vivo» y vive en «Dónde se fueron»). Mismo filtro que el gráfico.
  const finMicroMs = e.cerrado ? e.finMs : e.finPiezasMs
  const micros = e.serie
    ? clasificarMicros({ serie: { desde: e.serie.desde, maquinas: e.serie.maquinas.map((m) => ({ ...m, esperado: null })) }, stopEvents: e.stopEvents, stopReasons: e.stopReasons, stopMachines: e.stopMachines, inicioTurnoMs: e.iniMs, planta: e.planta })
      .filter((q) => q.inicioMs >= e.iniMs && q.inicioMs < finMicroMs)
    : []
  return { e, vivo, nMaq, donde, man, ritmo, ref, vs, vsMaq, gmin, serie, horas, metaMs, otros, lotes, micros, imputar }
}
type Datos = ReturnType<typeof armar>

// ── Formato ─────────────────────────────────────────────────────────────────

const nf = new Intl.NumberFormat('es-CL')
const int = (n: number) => nf.format(Math.round(n))
const dec = (n: number | null | undefined, d = 1) => (n == null || !Number.isFinite(n) ? '—' : n.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d }))
const minTxt = (n: number) => (Number.isInteger(Math.round(n * 10) / 10) ? int(n) : dec(n))
const delta = (n: number | null) => (n == null ? '·' : Math.abs(n) < 0.05 ? `— ${dec(0)}` : `${n > 0 ? '▲' : '▼'} ${dec(Math.abs(n))}`)
const hh = (ms: number) => `${String(new Date(ms).getUTCHours()).padStart(2, '0')} h`
const corto = (nombre: string) => nombre.replace(/^Evisceradora\s*/i, 'Ev ')
const NOMBRE_TIPO: Record<TipoParo, string> = { deducida: 'Deducida', imputada: 'Imputada en el monitor', programada: 'Con causa en Shoplogix', sinCausa: 'Sin causa', micro: 'Micro' }
/** El reparto por causa en una línea. */
const reparto = (g: GrupoCausa[]) => g.map((x) => `${minuscula(x.corta === 'Micro detenciones' ? 'Micro' : x.corta)} ${minTxt(x.min)}`).join(' · ')
const notaGrupo = (g: GrupoCausa) => `${g.n} ${g.n === 1 ? 'vez' : 'veces'}${g.deducidas === 0 ? '' : g.deducidas === g.n ? ', deducida' : `, ${g.deducidas} ${g.deducidas === 1 ? 'deducida' : 'deducidas'}`}`
/** Opacidad de cada Baader en las barras apiladas (mismo azul de la piel). */
const OPA = [1, 0.66, 0.4]
const COLOR_TIPO: Record<TipoParo, string> = { sinCausa: 'var(--v2-mal)', micro: 'var(--v2-atento)', programada: 'var(--v2-gris)', imputada: 'var(--v2-ext)', deducida: 'repeating-linear-gradient(135deg, var(--v2-ext) 0 3px, transparent 3px 6px)' }
/** Lo deducido va rayado con borde; lo demás, sólido. */
const pinta = (t: TipoParo): CSSProperties => ({ background: COLOR_TIPO[t], ...(t === 'deducida' ? { boxShadow: 'inset 0 0 0 1px var(--v2-ext)' } : {}) })
const causaTxt = (p: Paro) => (p.tipo === 'sinCausa' ? 'Detención sin causa' : p.tipo === 'micro' ? 'Micro detención' : `${nombreCausa(p.causa)}${p.tipo === 'deducida' ? ' (deducida)' : ''}`)

// ── Piezas sueltas de la UI ─────────────────────────────────────────────────

/** La marca «tiene más dentro» (06-12, Orel): ícono de capas, la misma en tarjetas, filas y tablas. */
const Capas = () => <span className="inline-grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-muted text-primary align-middle transition-transform duration-200 group-hover:scale-125" aria-hidden><Layers className="h-3.5 w-3.5" /></span>

function Fila({ k, nota, v, onIr }: { k: ReactNode; nota?: ReactNode; v: ReactNode; onIr?: () => void }) {
  const cuerpo = (
    <>
      <span className="flex min-w-0 flex-col text-left">
        <span className="text-[15px] text-foreground">{k}</span>
        {nota && <span className="text-[13px] text-muted-foreground">{nota}</span>}
      </span>
      <b className="flex shrink-0 items-center gap-1 text-[15px] font-semibold tabular-nums">{v}{onIr && <Capas />}</b>
    </>
  )
  const cls = 'flex min-h-[44px] w-full items-center justify-between gap-3 border-t border-border/60 py-2'
  return onIr ? <button type="button" onClick={onIr} title="Abrir detalle" className={cn(cls, 'group cursor-pointer transition-colors hover:bg-primary/10')}>{cuerpo}</button> : <div className={cls}>{cuerpo}</div>
}

/** Como `Fila`, para un texto que puede ocupar dos líneas. */
const FilaTexto = ({ k, v, nota }: { k: string; v: string; nota?: string }) => (
  <div className="min-h-[44px] border-t border-border/60 py-2">
    <p className="flex justify-between gap-3 text-[15px]"><span>{k}</span><b className="text-right font-semibold">{v}</b></p>
    {nota && <p className="text-[13px] text-muted-foreground">{nota}</p>}
  </div>
)

function Cifra({ n, u, sub }: { n: string; u: string; sub?: ReactNode }) {
  return (
    <div className="mt-1">
      <p className="text-[34px] font-semibold leading-tight tabular-nums">{n} <small className="text-[15px] font-normal text-muted-foreground">{u}</small></p>
      {sub && <p className="text-[13px] text-muted-foreground">{sub}</p>}
    </div>
  )
}

const Punto = ({ color, t }: { color: string; t: string }) => <span className="flex items-center gap-2"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden />{t}</span>
const Sec = ({ t, children }: { t: string; children: ReactNode }) => (
  <section className="mt-6"><h4 className="text-[17px] font-semibold">{t}</h4>{children}</section>
)
const Nota = ({ children }: { children: ReactNode }) => <p className="mt-1 text-[13px] text-muted-foreground">{children}</p>

/** Tabla de cifras; cada fila con `ir` abre su nivel. */
function Tabla({ cols, filas, pie }: { cols: string[]; filas: Array<{ c: ReactNode[]; ir?: () => void; key: string }>; pie?: ReactNode[] }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-[14px] tabular-nums">
        <thead><tr>{cols.map((c, i) => <th key={c} className={cn('h-8 px-1 font-normal text-muted-foreground', i ? 'text-right' : 'text-left')}>{c}</th>)}</tr></thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.key} onClick={f.ir} onKeyDown={(ev) => { if (ev.key === 'Enter' && f.ir) f.ir() }} tabIndex={f.ir ? 0 : undefined} title={f.ir ? 'Abrir detalle' : undefined} className={cn('border-t border-border/60', f.ir && 'group cursor-pointer transition-colors hover:bg-primary/10')}>
              {f.c.map((x, i) => <td key={i} className={cn('h-11 whitespace-nowrap px-1', i ? 'text-right' : 'text-left')}>{x}{i === 0 && f.ir ? <span className="ml-1.5"><Capas /></span> : null}</td>)}
            </tr>
          ))}
        </tbody>
        {pie && <tfoot><tr className="border-t border-border font-semibold">{pie.map((x, i) => <td key={i} className={cn('h-11 px-1', i ? 'text-right' : 'text-left')}>{x}</td>)}</tr></tfoot>}
      </table>
    </div>
  )
}

/** Barras verticales (una por hora o por turno); `raya` = la meta. */
function Barras({ items, max, raya, alto = 150 }: { items: Array<{ k: string; l: string; v: string; seg: Array<[number, number]>; sel?: boolean; ir?: () => void; tono?: string }>; max: number; raya?: number | null; alto?: number }) {
  return (
    <div className="relative mt-3 grid gap-1 text-center text-[12px] tabular-nums" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0,1fr))` }}>
      {items.map((x) => {
        const Tag = x.ir ? 'button' : 'div'
        return (
          <Tag key={x.k} type={x.ir ? 'button' : undefined} onClick={x.ir} title={`${x.l.replace(/\s+/g, ' ')}: ${x.v}${x.ir ? ' · abrir' : ''}`} className={cn('group min-w-0 rounded-[10px]', x.ir && 'cursor-pointer transition-colors hover:bg-primary/10')} aria-label={`${x.l}: ${x.v}`}>
            <em className={cn('block not-italic leading-[18px]', x.sel && 'font-semibold')}>{x.v}</em>
            <div className="flex origin-bottom flex-col justify-end border-b border-border transition-transform duration-200 group-hover:scale-y-[1.04]" style={{ height: alto }}>
              {x.seg.map(([v, o], i) => <i key={i} className="mx-0.5 block first:rounded-t-[4px]" style={{ height: `${max > 0 ? (v / max) * 100 : 0}%`, background: x.tono ?? 'var(--v2-acento)', opacity: o }} />)}
            </div>
            <span className={cn('block whitespace-pre-line pt-1 leading-[15px] text-muted-foreground', x.sel && 'font-semibold text-foreground')}>{x.l}</span>
          </Tag>
        )
      })}
      {raya != null && max > 0 && (
        <u className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed no-underline" style={{ bottom: `${32 + (raya / max) * alto}px`, borderColor: 'var(--v2-atento)' }}>
          <q className="absolute left-0 top-0.5 rounded-[10px] bg-card px-1 text-[12px] text-foreground before:content-none after:content-none">meta {int(raya)}</q>
        </u>
      )}
    </div>
  )
}

const Leyenda = ({ items }: { items: Array<[string, string, number?]> }) => (
  <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
    {items.map(([t, c, o]) => <span key={t} className="flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c, opacity: o ?? 1 }} />{t}</span>)}
  </p>
)

/**
 * Minuto a minuto de las Baader con zoom (Todo, 30 y 10 min, − y +, rueda o pellizco) y arrastre. Tocar un minuto lo abre.
 * Puro DOM: solo `transform` del contenido no hace falta, se redibujan las barras visibles (≤ 90).
 */
function MinutoAMinuto({ serie, loMs, hiMs, onMinuto }: { serie: SerieBaader; loMs: number; hiMs: number; onMinuto: (ms: number) => void }) {
  const total = Math.max(1, Math.round((hiMs - loMs) / MIN_MS))
  // `todo`: muestra la hora entera y sigue creciendo en vivo con los minutos nuevos (06-12).
  const [vst, setVista] = useState({ a: 0, n: total, todo: true })
  const vista = vst.todo ? { a: 0, n: total } : { n: Math.min(vst.n, total), a: Math.max(0, Math.min(vst.a, total - Math.min(vst.n, total))) }
  const ref = useRef<HTMLDivElement>(null)
  const arr = useRef<{ x: number; a: number; mov: number } | null>(null)
  const [hov, setHov] = useState<number | null>(null)
  const ini = Date.parse(serie.desde)
  const fija = (a: number, n: number) => { const m = Math.min(total, Math.max(6, n)); setVista({ n: m, a: Math.min(total - m, Math.max(0, a)), todo: m >= total }) }
  const zoom = (k: number) => fija(vista.a + vista.n / 2 - (vista.n * k) / 2, vista.n * k)
  const val = (ms: number) => serie.maquinas.map((m) => m.cycles[Math.round((ms - ini) / MIN_MS)] ?? 0)
  const max = Math.max(1, ...Array.from({ length: total }, (_, i) => val(loMs + i * MIN_MS).reduce((s, v) => s + v, 0)))
  const barras = []
  for (let i = Math.floor(vista.a); i < Math.min(total, vista.a + vista.n); i++) {
    const ms = loMs + i * MIN_MS
    const q = val(ms)
    barras.push(
      <div key={i} className="pointer-events-none absolute bottom-0 top-0 flex flex-col justify-end" style={{ left: `${((i - vista.a) / vista.n) * 100}%`, width: `calc(${100 / vista.n}% - 1px)` }}>
        {hov === i && <span className="absolute inset-0 rounded-[3px] bg-foreground/10" />}
        {vista.n <= 16 && <em className="text-center text-[12px] not-italic tabular-nums">{q.reduce((s, v) => s + v, 0)}</em>}
        {[...q].reverse().map((v, k) => <i key={k} className="block" style={{ height: `${(v / max) * 100}%`, background: 'var(--v2-acento)', opacity: OPA[q.length - 1 - k] ?? 0.3 }} />)}
      </div>,
    )
  }
  const xRel = (clientX: number) => { const r = ref.current!.getBoundingClientRect(); return (clientX - r.left) / r.width }
  const botones: Array<[string, () => void, boolean, string?]> = [
    ['Todo', () => fija(0, total), vista.n >= total],
    ['30 min', () => fija(vista.a + vista.n / 2 - 15, 30), Math.round(vista.n) === 30],
    ['10 min', () => fija(vista.a + vista.n / 2 - 5, 10), Math.round(vista.n) === 10],
  ]
  return (
    <div>
      <div className="mt-2 flex gap-1.5">
        {botones.map(([t, f, on]) => <button key={t} type="button" onClick={f} className={cn('min-h-[44px] min-w-[44px] rounded-full px-3 text-[14px]', on ? 'bg-foreground text-background' : 'bg-muted')}>{t}</button>)}
        <span className="flex-1" />
        <button type="button" aria-label="Alejar" onClick={() => zoom(1.5)} className="min-h-[44px] min-w-[44px] rounded-full bg-muted text-[16px]">−</button>
        <button type="button" aria-label="Acercar" onClick={() => zoom(0.67)} className="min-h-[44px] min-w-[44px] rounded-full bg-muted text-[16px]">+</button>
      </div>
      <div className="relative">
      <div
        ref={ref}
        className="relative mt-3 h-[160px] cursor-pointer active:cursor-grabbing touch-pan-y select-none overflow-hidden border-b border-border"
        onWheel={(ev) => { const f = xRel(ev.clientX); const k = ev.deltaY > 0 ? 1.2 : 1 / 1.2; const c = vista.a + vista.n * f; fija(c - vista.n * k * f, vista.n * k) }}
        onPointerDown={(ev) => { const k0 = Math.floor(vista.a + xRel(ev.clientX) * vista.n); setHov(k0 >= 0 && k0 < total ? k0 : null); try { ref.current?.setPointerCapture(ev.pointerId) } catch { /* sin captura */ } arr.current = { x: xRel(ev.clientX), a: vista.a, mov: 0 } }}
        onPointerLeave={() => setHov(null)}
        onPointerMove={(ev) => { const s = arr.current; const k = Math.floor(vista.a + xRel(ev.clientX) * vista.n); setHov(k >= 0 && k < total ? k : null); if (!s) return; const x = xRel(ev.clientX); s.mov = Math.max(s.mov, Math.abs(x - s.x)); if (s.mov > 0.02) fija(s.a - (x - s.x) * vista.n, vista.n) }}
        onPointerUp={(ev) => { const s = arr.current; arr.current = null; if (ev.pointerType !== 'mouse') setHov(null); if (s && s.mov <= 0.02) onMinuto(loMs + Math.floor(vista.a + xRel(ev.clientX) * vista.n) * MIN_MS) }}
        role="img"
        aria-label="Piezas de las Baader por minuto. Toca un minuto para abrirlo."
      >
        {barras}
      </div>
        {hov != null && (() => {
          const ms = loMs + hov * MIN_MS
          const q = val(ms)
          const izq = ((hov - vista.a + 0.5) / vista.n) * 100
          return (
            <div className="pointer-events-none absolute top-[calc(100%+2px)] z-10 whitespace-nowrap rounded-full border border-border bg-card px-3 py-1 text-[12px] tabular-nums shadow-lg" style={{ left: `${Math.min(100, Math.max(0, izq))}%`, transform: `translateX(-${Math.min(100, Math.max(0, izq))}%)` }}>
              <b className="text-[13px]">{hhmm(ms)} · {q.reduce((s, v) => s + v, 0)} pz</b>
              {q.map((v, k) => <span key={k} className="ml-2 text-muted-foreground">{corto(serie.maquinas[k]?.nombre ?? `Ev ${k + 1}`)} {v}</span>)}
            </div>
          )
        })()}
      </div>
      <p className="mt-1 flex justify-between text-[12px] tabular-nums text-muted-foreground">
        {[vista.a, vista.a + vista.n / 2, vista.a + vista.n].map((m, i) => <span key={i}>{hhmm(loMs + m * MIN_MS)}</span>)}
      </p>
    </div>
  )
}

/** Carriles por Baader con sus detenciones en `[loMs, hiMs)`; tocar una abre el evento. */
function Carriles({ d, nombres, loMs, hiMs, filtro, onParo }: { d: DondeSeFueron; nombres: string[]; loMs: number; hiMs: number; filtro?: (p: Paro) => boolean; onParo: (i: number) => void }) {
  const span = hiMs - loMs
  return (
    <div className="mt-3 space-y-2">
      {nombres.map((n, m) => (
        <div key={n} className="flex items-center gap-2">
          <span className="w-10 shrink-0 text-[13px] text-muted-foreground">{corto(n)}</span>
          <div className="relative h-[22px] flex-1 rounded-[10px] bg-muted">
            {d.paros.map((p, i) => (p.maquina !== m || (filtro && !filtro(p)) || p.hastaMs <= loMs || p.desdeMs >= hiMs ? null : (
              <button
                key={i}
                type="button"
                onClick={() => onParo(i)}
                aria-label={`${corto(n)} · ${causaTxt(p)} · ${hhmmss(p.desdeMs)}, ${minTxt(p.min)} min`}
                className="absolute inset-y-0 min-w-[3px] rounded-[3px]"
                style={{ left: `${((Math.max(p.desdeMs, loMs) - loMs) / span) * 100}%`, width: `${((Math.min(p.hastaMs, hiMs) - Math.max(p.desdeMs, loMs)) / span) * 100}%`, ...pinta(p.tipo) }}
              />
            )))}
          </div>
        </div>
      ))}
      <p className="flex justify-between pl-12 text-[12px] tabular-nums text-muted-foreground"><span>{hhmm(loMs)}</span><span>{hhmm(hiMs)}</span></p>
    </div>
  )
}

// ── Vistas del detalle ──────────────────────────────────────────────────────

interface Vista { titulo: string; cuerpo: ReactNode }
type Ir = (id: string) => void

function vista(id: string, d: Datos, ir: Ir): Vista {
  const [tipo, a1, a2] = id.split(':')
  const { e, gmin, horas } = d
  const nombres = e.maquinas.map((m) => m.name)
  const sinGrader = <Nota>El resumen del Grader de este turno no trae el detalle por hora (llega con el próximo refresco del monitor).</Nota>
  const horaTabla = (f: FilaHora) => () => ir(`hora:${f.ms}`)
  switch (tipo) {
    // ── Piezas del turno
    case 'piezas':
      return {
        titulo: 'Piezas del turno',
        cuerpo: (
          <>
            <Cifra n={int(e.grader?.piezas ?? e.baader)} u="pz" sub="contadas por el Grader" />
            <Sec t="De dónde vienen">
              <Fila k="Las tres Baader" nota="lo de cada una, en «Ritmo»" v={`${int(e.baader)} pz`} />
              {d.man && <Fila k="Línea manual" nota="estimada: Grader − Baader" v={`${int(d.man.manual)} pz`} />}
              {d.man && d.man.enCamino > 0 && <Fila k="En camino al Grader" nota="de las Baader, aún sin contar" v={`− ${int(d.man.enCamino)} pz`} />}
              {e.grader && <Fila k="Total por el Grader" v={`${int(e.grader.piezas)} pz`} />}
            </Sec>
            {e.grader && (
              <Sec t="En el Grader">
                <Fila k="Puerta 0" nota={`${dec(e.grader.p0Pct)} % del total`} v={`${int(e.grader.g0)} pz`} onIr={() => ir('p0')} />
                <Fila k="A gates" nota={`${int(e.grader.piezas)} − ${int(e.grader.g0)}`} v={`${int(e.grader.piezasSalida)} pz`} onIr={() => ir('gates')} />
                <Fila k="Peso medio" nota={`${dec(e.grader.kgSalida / 1000)} t en gates`} v={`${dec(e.grader.pesoMedioKg, 2)} kg`} onIr={() => ir('peso')} />
                <Fila k="Lotes" nota={d.lotes.length > 1 ? 'toca para comparar' : (e.grader.lote ?? undefined)} v={String(d.lotes.length || (e.grader.lote ? 1 : 0))} onIr={() => ir('lotes')} />
              </Sec>
            )}
            {horas.length > 0 && gmin && (
              <Sec t="Por hora">
                <Tabla cols={['Hora', 'Grader', 'Baader', 'Manual']} filas={horas.map((f) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), int(f.grader ?? 0), int(f.baaderTotal), int(f.manual ?? 0)] }))} />
                <Nota>Las horas del Grader van corridas {DESFASE_GRADER_MIN} min, lo que tarda una pieza de la Baader al Grader.</Nota>
              </Sec>
            )}
          </>
        ),
      }
    case 'p0': {
      const g = e.grader!
      return {
        titulo: 'Puerta 0',
        cuerpo: (
          <>
            <Cifra n={int(g.g0)} u={`pz · ${dec(g.p0Pct)} %`} sub={`${int(g.mantencionPz)} por fotocélula · ${int(g.seteoPz)} por seteo`} />
            {gmin ? (
              <Sec t="Por hora">
                <Tabla
                  cols={['Hora', 'Foto.', 'Seteo', 'Total', '%']}
                  filas={horas.map((f) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), f.p0Mant == null ? '—' : int(f.p0Mant), f.p0Mant == null ? '—' : int((f.p0 ?? 0) - f.p0Mant), int(f.p0 ?? 0), dec(f.grader ? ((f.p0 ?? 0) / f.grader) * 100 : null)] }))}
                  pie={['Turno', int(g.mantencionPz), int(g.seteoPz), int(g.g0), dec(g.p0Pct)]}
                />
              </Sec>
            ) : sinGrader}
            {d.lotes.length > 0 && <Sec t="Por lote"><Tabla cols={['Lote', 'Total', '%']} filas={d.lotes.map((l) => ({ key: l.lote, ir: () => ir('lotes'), c: [l.lote, int(l.p0), dec(l.n ? (l.p0 / l.n) * 100 : null)] }))} /></Sec>}
            <Nota>El % es Puerta 0 ÷ piezas del Grader. Falta confirmarlo contra la pantalla del Grader.</Nota>
          </>
        ),
      }
    }
    case 'gates': {
      const g = e.grader!
      return {
        titulo: 'A gates',
        cuerpo: (
          <>
            <Cifra n={int(g.piezasSalida)} u={`pz · ${dec(g.kgSalida / 1000)} t`} sub={`${int(g.piezas)} del turno − ${int(g.g0)} de Puerta 0`} />
            {gmin ? (
              <Sec t="Por hora">
                <Tabla cols={['Hora', 'Turno', '− P0', 'A gates']} filas={horas.map((f) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), int(f.grader ?? 0), int(f.p0 ?? 0), int(f.aGates ?? 0)] }))} pie={['Total', int(g.piezas), int(g.g0), int(g.piezasSalida)]} />
              </Sec>
            ) : sinGrader}
            {g.calibres && g.calibres.length > 0 && (
              <Sec t="Por calibre">
                <Barras max={Math.max(...g.calibres.map((c) => c.pct), g.otrosPct ?? 0) * 1.1} items={[...g.calibres.map((c) => ({ k: c.calibre, l: c.calibre.replace(/\s*-\s*/, '–\n'), v: `${dec(c.pct, 0)} %`, seg: [[c.pct, 1]] as Array<[number, number]> })), ...(g.otrosPct ? [{ k: 'otros', l: 'Otros', v: `${dec(g.otrosPct, 0)} %`, seg: [[g.otrosPct, 0.4]] as Array<[number, number]> }] : [])]} alto={110} />
                <Tabla cols={['Calibre', '%', 'Piezas aprox.']} filas={[...g.calibres.map((c) => ({ key: c.calibre, c: [c.calibre, dec(c.pct), int(Math.round((c.pct / 100) * g.piezasSalida))] })), ...(g.otrosPct ? [{ key: 'otros', c: ['Otros', dec(g.otrosPct), int(Math.round((g.otrosPct / 100) * g.piezasSalida))] }] : [])]} />
                <Nota>De las piezas que fueron a gates. Lo que cayó en cada gate (1 a 12) todavía no viene en el enlace público.</Nota>
              </Sec>
            )}
            {d.lotes.length > 0 && <Sec t="Por lote"><Tabla cols={['Lote', 'A gates']} filas={d.lotes.map((l) => ({ key: l.lote, ir: () => ir('lotes'), c: [l.lote, int(l.aGates)] }))} /></Sec>}
          </>
        ),
      }
    }
    case 'peso': {
      const g = e.grader!
      return {
        titulo: 'Peso medio',
        cuerpo: (
          <>
            <Cifra n={dec(g.pesoMedioKg, 2)} u="kg por pieza" sub="De las piezas que fueron a gates" />
            {gmin ? (
              <Sec t="Por hora">
                <Tabla cols={['Hora', 'kg/pz', 'A gates', 'Ton.']} filas={horas.map((f) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), dec(f.aGates ? (f.kg ?? 0) / f.aGates : null, 2), int(f.aGates ?? 0), dec((f.kg ?? 0) / 1000)] }))} pie={['Turno', dec(g.pesoMedioKg, 2), int(g.piezasSalida), dec(g.kgSalida / 1000)]} />
                <Nota>Toneladas redondeadas por hora: su suma puede diferir del turno ({int(g.kgSalida)} kg) en una décima.</Nota>
              </Sec>
            ) : sinGrader}
            {d.lotes.length > 0 && <Sec t="Por lote"><Tabla cols={['Lote', 'kg/pz', 'Ton.']} filas={d.lotes.map((l) => ({ key: l.lote, ir: () => ir('lotes'), c: [l.lote, dec(l.aGates ? l.kg / l.aGates : null, 2), dec(l.kg / 1000)] }))} /></Sec>}
          </>
        ),
      }
    }
    case 'lotes':
      return {
        titulo: 'Lotes del turno',
        cuerpo: (
          <>
            <Cifra n={int(d.lotes.length)} u={d.lotes.length === 1 ? 'lote' : 'lotes'} />
            {d.lotes.map((l) => (
              <Sec key={l.lote} t={l.lote}>
                {[['Empezó', l.desdeMs], ['Terminó', l.hastaMs]].map(([t, ms]) => { const f = horas.find((x) => (ms as number) >= x.ms && (ms as number) < x.ms + HORA_MS); return <Fila key={t} k={t as string} nota={f ? 'ver esa hora' : undefined} v={hhmm(ms as number)} onIr={f ? () => ir(`hora:${f.ms}`) : undefined} /> })}
                <Fila k="Piezas" v={int(l.n)} />
                <Fila k="Puerta 0" v={`${int(l.p0)} pz · ${dec(l.n ? (l.p0 / l.n) * 100 : null)} %`} />
                <Fila k="A gates" v={`${int(l.aGates)} pz · ${dec(l.kg / 1000)} t`} />
                <Fila k="Peso medio" v={`${dec(l.aGates ? l.kg / l.aGates : null, 2)} kg`} />
              </Sec>
            ))}
          </>
        ),
      }
    // ── Ritmo
    case 'ritmo': {
      const r = d.ritmo
      const mx = 60
      return {
        titulo: 'Ritmo',
        cuerpo: (
          <>
            <Cifra n={dec(r.linea ?? r.baader)} u="pz/min andando" sub={`Baader y manual, en ${int(r.andandoMin)} min andando`} />
            <Sec t="Cada Baader y la manual">
              <Tabla
                cols={['', 'pz', 'pz/min', 'vs último', 'vs prom. 5']}
                filas={[
                  ...e.maquinas.map((m, k) => ({ key: m.id, ir: () => ir(`ev:${k}`), c: [corto(m.name), int(m.pieces), dec(r.porMaquina[k]?.cpm), delta(d.vsMaq[k]!.vsUltimo), delta(d.vsMaq[k]!.vsProm5)] })),
                  { key: 'suma', c: ['Suma Baader', '', dec(r.baader), delta(d.vs.vsUltimo), delta(d.vs.vsProm5)] },
                  ...(e.grader ? [{ key: 'manual', ir: () => ir('manual'), c: ['Manual est.', '', dec(r.manual), '·', '·'] }, { key: 'linea', c: ['Línea', '', dec(r.linea), '·', '·'] }] : []),
                ]}
              />
              {d.ref && <Nota>Baader: normal {dec(d.ref.normal)} · mejor turno {dec(d.ref.mejor)} (últimos {d.ref.turnos}, andando).</Nota>}
            </Sec>
            {horas.length > 0 && (
              <Sec t="Por hora">
                <Nota>Cada barra es una hora: las piezas por minuto con la línea andando y cuánto puso cada Baader y la manual. Toca una para ver minuto a minuto.</Nota>
                <Barras
                  max={mx}
                  items={horas.map((f) => {
                    const q = ritmoDeHora(f)
                    const corta = q.linea == null && gmin != null
                    return { k: String(f.ms), l: `${hh(f.ms)}${corta ? '*' : ''}`, v: dec(q.linea ?? (gmin ? null : q.baader)), ir: horaTabla(f), seg: corta ? [] : [...q.maquinas.map((v, k): [number, number] => [v ?? 0, OPA[k] ?? 0.3]), [Math.max(0, q.manual ?? 0), 0.15]] }
                  })}
                />
                <Leyenda items={[...nombres.map((n, k): [string, string, number] => [corto(n), 'var(--v2-acento)', OPA[k] ?? 0.3]), ['Manual est.', 'var(--v2-acento)', 0.15]]} />
                <Tabla
                  cols={['Hora', ...nombres.map(corto), 'Manual', 'Línea']}
                  filas={horas.map((f) => { const q = ritmoDeHora(f); return { key: String(f.ms), ir: horaTabla(f), c: [`${hh(f.ms)}${q.linea == null && gmin ? '*' : ''}`, ...q.maquinas.map((v) => dec(v)), dec(q.manual), dec(q.linea)] } })}
                  pie={['Turno', ...r.porMaquina.map((m) => dec(m.cpm)), dec(r.manual), dec(r.linea)]}
                />
                {horas.some((f) => f.andandoMin < 10) && <Nota>* Hora con menos de 10 min andando: muy poco para un ritmo de la línea.</Nota>}
              </Sec>
            )}
            {d.lotes.length > 1 && <Nota>El reparto entre Baader y manual es aproximado en el cambio de lote.</Nota>}
          </>
        ),
      }
    }
    case 'ev': {
      const k = Number(a1)
      const m = e.maquinas[k]
      if (!m) return { titulo: 'Detalle', cuerpo: <Nota>Esta Baader ya no está en el turno. Vuelve atrás.</Nota> }
      const cpm = d.ritmo.porMaquina[k]?.cpm ?? null
      const detenida = d.donde.porMaquina[k]?.min ?? 0
      const anda = Math.max(0, (d.donde.finMs - d.donde.iniMs) / MIN_MS - detenida)
      return {
        titulo: m.name,
        cuerpo: (
          <>
            <Cifra n={int(m.pieces)} u="pz" sub={`${dec(cpm)} pz/min del ritmo de la línea`} />
            <Fila k="Cuando ella anda" nota={`detenida ${minTxt(detenida)} min`} v={`${dec(anda > 0 ? m.pieces / anda : null)} pz/min`} onIr={() => ir(`maq:${k}`)} />
            {horas.length > 0 && (
              <Sec t="Por hora">
                <Tabla cols={['Hora', 'Piezas', 'pz/min']} filas={horas.map((f) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), int(f.baader[k] ?? 0), dec(ritmoDeHora(f).maquinas[k])] }))} pie={['Turno', int(m.pieces), dec(cpm)]} />
              </Sec>
            )}
          </>
        ),
      }
    }
    case 'manual':
      return {
        titulo: 'Línea manual',
        cuerpo: (
          <>
            <Cifra n={dec(d.ritmo.manual)} u="pz/min, estimado" sub={`Ritmo del Grader menos el de las Baader, en ${int(d.ritmo.andandoMin)} min andando`} />
            {gmin ? (
              <Sec t="Por hora">
                <Tabla cols={['Hora', 'Grader', 'Baader', 'Manual']} filas={horas.map((f) => { const q = ritmoDeHora(f); return { key: String(f.ms), ir: horaTabla(f), c: [`${hh(f.ms)}${q.linea == null ? '*' : ''}`, dec(q.linea), dec(q.baader), dec(q.manual)] } })} pie={['Turno', dec(d.ritmo.linea), dec(d.ritmo.baader), dec(d.ritmo.manual)]} />
                <Nota>En pz/min andando. Las piezas tardan unos {DESFASE_GRADER_MIN} min en llegar al Grader; aquí ya está corregido.</Nota>
              </Sec>
            ) : sinGrader}
            <Nota>La comparación con sus propios turnos necesita el Grader de turnos anteriores, que el enlace público no trae.</Nota>
          </>
        ),
      }
    // ── Resultado
    case 'meta': {
      const meta = e.meta
      let acc = 0
      const filas = horas.map((f) => { acc += f.baaderTotal; return { f, acc } })
      const mx = Math.max(meta ?? 0, acc) * 1.08
      return {
        titulo: 'Contra la meta',
        cuerpo: (
          <>
            {meta ? (d.vivo ? <CifraEnVivo d={d} /> : <Cifra n={int(Math.abs(e.baader - meta))} u={e.baader >= meta ? 'pz adelante' : 'pz atrás'} sub={`${int(e.baader)} pz de las Baader − ${int(meta)} de meta`} />) : <Cifra n={int(e.baader)} u="pz de las Baader" sub="Sin meta del turno" />}
            <Fila k="Meta del turno" v={<span className="flex items-center gap-2">{meta ? `${int(meta)} pz` : '—'}{e.editorMeta}</span>} />
            {meta ? <Fila k={`La pieza ${int(meta)} pasó a las`} nota="contada por las Baader" v={d.metaMs != null ? hhmm(d.metaMs) : d.vivo ? 'aún no' : 'no llegó'} /> : null}
            {d.otros.de > 1 && <Fila k="Contra otros turnos" nota={`este turno y los ${d.otros.de - 1} anteriores`} v={d.vivo ? 'al cerrar' : `${d.otros.lugar}.º de ${d.otros.de}`} onIr={() => ir('turnos')} />}
            <Fila k="Mantención" nota={e.mantencion?.length ? `disponibilidad técnica ${dec(Math.min(...e.mantencion.map((m) => m.disp ?? 100)), 0)} %` : undefined} v={`${(e.mantencion ?? []).reduce((s, m) => s + m.fallas, 0)} fallas`} onIr={() => ir('mant')} />
            {filas.length > 0 && (
              <Sec t="Cómo se llegó">
                <Nota>Miles de piezas acumuladas al final de cada hora. Toca una hora.</Nota>
                <Barras max={mx} raya={meta} items={filas.map(({ f, acc: a }) => ({ k: String(f.ms), l: hh(f.ms), v: dec(a / 1000), ir: horaTabla(f), seg: [[a, 1]] }))} />
                <Tabla cols={['Hora', 'En la hora', 'Acumulado', 'Contra meta']} filas={filas.map(({ f, acc: a }) => ({ key: String(f.ms), ir: horaTabla(f), c: [hh(f.ms), int(f.baaderTotal), int(a), meta ? (a >= meta ? `+${int(a - meta)}` : `faltan ${int(meta - a)}`) : '—'] }))} />
              </Sec>
            )}
          </>
        ),
      }
    }
    case 'turnos': {
      const o = d.otros
      const mx = Math.max(e.meta ?? 0, ...o.barras.map((b) => b.total)) * 1.08
      const fecha = (k: string) => `${Number(k.slice(8, 10))}\n${['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][Number(k.slice(5, 7)) - 1]}`
      return {
        titulo: 'Contra otros turnos',
        cuerpo: (
          <>
            <Cifra n={d.vivo ? int(e.baader) : `${o.lugar}.º`} u={d.vivo ? 'pz hasta ahora' : `de ${o.de} turnos`} sub="Miles de piezas de las Baader en cada turno con el mismo nombre." />
            <Barras max={mx} raya={e.meta} items={o.barras.map((b) => ({ k: b.dateKey, l: fecha(b.dateKey), v: dec(b.total / 1000), sel: b.actual, seg: [[b.total, b.actual ? 1 : b.llego ? 0.55 : 0.25]] }))} />
            {e.meta ? <Fila k={`Llegaron a ${int(e.meta)}`} nota="turnos anteriores" v={`${o.llegaron} de ${o.de - 1}`} /> : null}
            {o.promedio != null && <Fila k={`Promedio de los ${o.de - 1}`} nota={d.vivo ? undefined : `este turno hizo ${int(Math.abs(e.baader - o.promedio))} ${e.baader >= o.promedio ? 'más' : 'menos'}`} v={`${int(o.promedio)} pz`} />}
            {o.mejor && <Fila k="El mejor" nota={o.mejor.dateKey.split('-').reverse().slice(0, 2).join('-')} v={`${int(o.mejor.total)} pz`} />}
          </>
        ),
      }
    }
    case 'mant':
      return {
        titulo: 'Mantención',
        cuerpo: (
          <>
            <Cifra n={int((e.mantencion ?? []).reduce((s, m) => s + m.fallas, 0))} u="fallas de equipos" />
            {(e.mantencion ?? []).map((m) => { const k = nombres.indexOf(m.nombre); return <Fila key={m.nombre} k={m.nombre} nota={`disponibilidad técnica ${dec(m.disp)} %`} v={`${m.fallas} ${m.fallas === 1 ? 'falla' : 'fallas'}`} onIr={k >= 0 ? () => ir(`maq:${k}`) : undefined} /> })}
            <Nota>Se cuenta una falla por cada Baader detenida. Los minutos detenidos están en «Dónde se fueron las piezas».</Nota>
          </>
        ),
      }
    // ── Dónde se fueron las piezas
    case 'donde': {
      const t = d.donde
      return {
        titulo: 'Minutos detenidos',
        cuerpo: (
          <>
            <Cifra n={dec(t.totalMin)} u="min de Baader" sub={`Suma de las ${d.nMaq} Baader, ${hhmm(t.iniMs)} a ${hhmm(t.finMs)}, como las registra Shoplogix.`} />
            <Carriles d={t} nombres={nombres} loMs={t.iniMs} hiMs={t.finMs} onParo={(i) => ir(`paro:${i}`)} />
            <Leyenda items={TIPOS_PARO.filter((k) => t.porTipo[k].n > 0).map((k): [string, string] => [NOMBRE_TIPO[k], COLOR_TIPO[k]])} />
            {porCausa(t.paros).map((g) => <Fila key={g.clave} k={g.nombre} nota={notaGrupo(g)} v={`${dec(g.min)} min`} onIr={() => ir(`tipo:${g.clave}`)} />)}
            <Fila k="Línea entera detenida" nota={`las ${d.nMaq} Baader a la vez, ${t.lineaEntera.tramos.length} ${t.lineaEntera.tramos.length === 1 ? 'tramo' : 'tramos'}`} v={`${dec(t.lineaEntera.min)} min`} onIr={() => ir('linea')} />
            {d.micros.length > 0 && (
              <Fila k="Causas de las micro" nota={`${minTxt(d.micros.reduce((a, q) => a + q.duracionS, 0) / 60)} min · ver causas`} v={`${int(d.micros.length)} micro`} onIr={() => ir('micro')} />
            )}
            <Sec t="Por Baader">
              {nombres.map((n, k) => { const m = t.porMaquina[k]!; return <Fila key={n} k={n} nota={reparto(porCausa(t.paros.filter((p) => p.maquina === k)))} v={`${dec(m.min)} min`} onIr={() => ir(`maq:${k}`)} /> })}
            </Sec>
            <Sec t="Por hora">
              {horasDetencion(d).map((h) => <Fila key={h.ms} k={hh(h.ms)} nota={`${h.n} veces`} v={`${dec(h.min)} min`} onIr={() => ir(`hdet:${h.ms}`)} />)}
            </Sec>
          </>
        ),
      }
    }
    case 'micro': {
      const cal = calibracionDe(d.e.planta ?? null)
      return {
        titulo: 'Causas de las micro',
        cuerpo: (
          <ResumenCausasMicro micros={d.micros} planta={d.e.planta} cal={cal} microTotal={d.e.microTotal ?? null} nBaader={d.nMaq} />
        ),
      }
    }
    case 'tipo': {
      const t = d.donde
      const es = (p: Paro) => claveCausa(p) === a1
      const g = porCausa(t.paros.filter(es))[0]
      if (!g) return { titulo: 'Detenciones', cuerpo: <Nota>Ya no quedan detenciones con esta causa. Vuelve atrás.</Nota> }
      const lista = t.paros.map((p, i) => ({ p, i })).filter((x) => es(x.p)).sort((x, y) => y.p.min - x.p.min)
      return {
        titulo: g.nombre,
        cuerpo: (
          <>
            <Cifra n={dec(g.min)} u="min de Baader" sub={`${notaGrupo(g)}.`} />
            {nombres.map((n, m) => { const x = porCausa(lista.map((q) => q.p).filter((p) => p.maquina === m))[0]; return <Fila key={n} k={n} nota={x ? notaGrupo(x) : '0 veces'} v={`${minTxt(x?.min ?? 0)} min`} onIr={() => ir(`maq:${m}`)} /> })}
            <Sec t="Cuándo">
              <Carriles d={t} nombres={nombres} loMs={t.iniMs} hiMs={t.finMs} filtro={es} onParo={(i) => ir(`paro:${i}`)} />
            </Sec>
            <Sec t="De la más larga a la más corta">
              {lista.slice(0, 12).map(({ p, i }) => <Fila key={i} k={hhmmss(p.desdeMs)} nota={`${corto(nombres[p.maquina]!)} · ${causaTxt(p)}`} v={`${minTxt(p.min)} min`} onIr={() => ir(`paro:${i}`)} />)}
              {lista.length > 12 && <Nota>Y {lista.length - 12} más, en el gráfico.</Nota>}
            </Sec>
          </>
        ),
      }
    }
    case 'linea': {
      const t = d.donde
      return {
        titulo: 'Línea entera detenida',
        cuerpo: (
          <>
            <Cifra n={dec(t.lineaEntera.min)} u="min de línea" sub={`Las ${d.nMaq} Baader detenidas a la vez, con cualquier causa.`} />
            {t.lineaEntera.tramos.map(([a, b]) => <Fila key={a} k={`${hhmmss(a)} a ${hhmmss(b)}`} v={`${dec((b - a) / MIN_MS)} min`} onIr={() => ir(`tramo:${a}:${b}`)} />)}
            <Sec t="Sin ninguna causa">
              {t.lineaSinCausa.tramos.map(([a, b]) => <Fila key={a} k={`${hhmmss(a)} a ${hhmmss(b)}`} v={`${dec((b - a) / MIN_MS)} min`} onIr={() => ir(`tramo:${a}:${b}`)} />)}
              <Fila k="Total sin causa" v={`${dec(t.lineaSinCausa.min)} min`} />
              <Nota>Son minutos de línea: cuando las {d.nMaq} paran, no sale ninguna pieza.</Nota>
            </Sec>
          </>
        ),
      }
    }
    case 'tramo': {
      const lo = Number(a1), hi = Number(a2)
      const margen = 5 * MIN_MS
      return {
        titulo: `${hhmm(lo)} a ${hhmm(hi)}`,
        cuerpo: (
          <>
            <Cifra n={dec((hi - lo) / MIN_MS)} u="min de línea" />
            <Carriles d={d.donde} nombres={nombres} loMs={lo - margen} hiMs={hi + margen} onParo={(i) => ir(`paro:${i}`)} />
            {d.donde.paros.map((p, i) => ({ p, i })).filter(({ p }) => p.hastaMs > lo && p.desdeMs < hi).map(({ p, i }) => <Fila key={i} k={hhmmss(p.desdeMs)} nota={`${corto(nombres[p.maquina]!)} · ${causaTxt(p)}`} v={`${minTxt(p.min)} min`} onIr={() => ir(`paro:${i}`)} />)}
          </>
        ),
      }
    }
    case 'maq': {
      const k = Number(a1)
      const m = d.donde.porMaquina[k]
      if (!m) return { titulo: 'Detalle', cuerpo: <Nota>Esta Baader ya no está en el turno. Vuelve atrás.</Nota> }
      return {
        titulo: `${corto(nombres[k]!)} · detenciones`,
        cuerpo: (
          <>
            <Cifra n={dec(m.min)} u="min detenida" />
            {porCausa(d.donde.paros.filter((p) => p.maquina === k)).map((g) => <Fila key={g.clave} k={g.nombre} nota={notaGrupo(g)} v={`${minTxt(g.min)} min`} onIr={() => ir(`tipo:${g.clave}`)} />)}
            <Sec t="Minutos detenida por hora">
              <Nota>Toca una hora.</Nota>
              <Barras
                max={60}
                items={horasDetencion(d, k).map((h) => ({ k: String(h.ms), l: hh(h.ms), v: minTxt(h.min), ir: () => ir(`hdet:${h.ms}`), seg: TIPOS_PARO.map((t): [number, number] => [h.por[t], 1]), tono: undefined }))}
              />
            </Sec>
          </>
        ),
      }
    }
    case 'hdet': {
      const lo = Number(a1), hi = lo + HORA_MS
      const lista = d.donde.paros.map((p, i) => ({ p, i })).filter(({ p }) => p.hastaMs > lo && p.desdeMs < hi)
      const min = lista.reduce((s, { p }) => s + (Math.min(p.hastaMs, hi) - Math.max(p.desdeMs, lo)) / MIN_MS, 0)
      return {
        titulo: `${hh(lo).replace(' h', '')} a ${String(new Date(hi).getUTCHours()).padStart(2, '0')} h`,
        cuerpo: (
          <>
            <Cifra n={dec(min)} u="min de Baader" sub={`${lista.length} veces. Una fila por Baader; toca una marca.`} />
            <Carriles d={d.donde} nombres={nombres} loMs={Math.max(lo, d.donde.iniMs)} hiMs={Math.min(hi, d.donde.finMs)} onParo={(i) => ir(`paro:${i}`)} />
            <Sec t="Detenciones">
              {lista.map(({ p, i }) => <Fila key={i} k={hhmmss(p.desdeMs)} nota={`${corto(nombres[p.maquina]!)} · ${causaTxt(p)}`} v={p.min < 1 ? `${Math.round(p.min * 60)} s` : `${minTxt(p.min)} min`} onIr={() => ir(`paro:${i}`)} />)}
            </Sec>
          </>
        ),
      }
    }
    case 'paro': {
      const p = d.donde.paros[Number(a1)]
      if (!p) return { titulo: 'Detención', cuerpo: <Nota>Esta detención cambió con la última lectura. Vuelve atrás.</Nota> }
      const otras = d.donde.paros.filter((q) => q !== p && q.hastaMs > p.desdeMs && q.desdeMs < p.hastaMs)
      return {
        titulo: `${corto(nombres[p.maquina]!)} · ${hhmmss(p.desdeMs)}`,
        cuerpo: (
          <>
            <Cifra n={p.min < 1 ? String(Math.round(p.min * 60)) : minTxt(p.min)} u={p.min < 1 ? 's' : 'min'} sub={causaTxt(p)} />
            <Fila k="Desde" v={hhmmss(p.desdeMs)} />
            <Fila k="Hasta" v={hhmmss(p.hastaMs)} />
            <Fila k="Baader" v={nombres[p.maquina]} onIr={() => ir(`maq:${p.maquina}`)} />
            {p.tipo !== 'micro' && (
              <>
                <FilaTexto k="Causa" v={p.tipo === 'sinCausa' ? 'Sin causa' : nombreCausa(p.causa)} nota={p.tipo === 'deducida' ? `Deducida: ${minuscula(porQue(p, d.donde, d.nMaq) ?? '')}` : p.tipo === 'imputada' ? 'Imputada en el monitor' : p.tipo === 'programada' ? 'Anotada en Shoplogix' : undefined} />
                {p.causaMonitor && <FilaTexto k="En el monitor" v={p.causaMonitor} nota="Manda la de Shoplogix" />}
                {p.tipo !== 'programada' && <FilaTexto k="En Shoplogix" v="Sin causa todavía" />}
              </>
            )}
            <Sec t="Al mismo tiempo">
              {otras.length === 0 ? <Nota>Las otras Baader andaban.</Nota> : otras.map((q, i) => <Fila key={i} k={corto(nombres[q.maquina]!)} nota={`${hhmmss(q.desdeMs)} a ${hhmmss(q.hastaMs)} · ${causaTxt(q)}`} v={`${minTxt(q.min)} min`} onIr={() => ir(`paro:${d.donde.paros.indexOf(q)}`)} />)}
            </Sec>
            {d.imputar && imputable(p) && <Button className="mt-5 h-[50px] w-full" onClick={() => ir(`imputar:${a1}`)}>{p.tipo === 'imputada' ? 'Cambiar causa' : 'Imputar'}</Button>}
          </>
        ),
      }
    }
    case 'imputar': {
      const p = d.donde.paros[Number(a1)]
      if (!p || !d.imputar || !imputable(p)) return { titulo: 'Imputar', cuerpo: <Nota>Esta detención cambió con la última lectura. Vuelve atrás.</Nota> }
      return {
        titulo: `¿Qué pasó de ${hhmm(p.desdeMs)} a ${hhmm(p.hastaMs)}?`,
        cuerpo: <HojaImputar key={`${p.maquina}|${p.evDesdeMs}`} p={p} paros={d.donde.paros} nMaquinas={d.nMaq} onGuardar={d.imputar} onListo={() => ir(`paro:${a1}`)} />,
      }
    }
    // ── Detalle común: hora › minuto
    case 'hora': {
      const ms = Number(a1)
      const f = horas.find((x) => x.ms === ms)
      if (!f) return { titulo: 'Hora', cuerpo: <Nota>Esta hora ya no está en el turno. Vuelve atrás.</Nota> }
      const ini = d.serie ? Date.parse(d.serie.desde) : ms
      const lo = Math.max(ms, ini)
      const hi = Math.min(ms + HORA_MS, e.finPiezasMs)
      return {
        titulo: `${hh(ms).replace(' h', '')} a ${String(new Date(ms + HORA_MS).getUTCHours()).padStart(2, '0')} h`,
        cuerpo: (
          <>
            <Cifra n={int(f.baaderTotal)} u="pz de las Baader" />
            {f.grader != null && <Fila k="Grader" nota={`contadas ${DESFASE_GRADER_MIN} min después`} v={`${int(f.grader)} pz`} onIr={() => ir('piezas')} />}
            {f.manual != null && <Fila k="Manual" nota="estimada: Grader − Baader" v={`${int(f.manual)} pz`} onIr={() => ir('manual')} />}
            {d.serie && hi > lo && (
              <Sec t="Minuto a minuto">
                <Nota>Piezas de las Baader. Toca un minuto.</Nota>
                <MinutoAMinuto serie={d.serie} loMs={lo} hiMs={hi} onMinuto={(m) => ir(`min:${m}`)} />
                <Leyenda items={nombres.map((n, k): [string, string, number] => [corto(n), 'var(--v2-acento)', OPA[k] ?? 0.3])} />
              </Sec>
            )}
            {(() => { const h = horasDetencion(d).find((x) => x.ms === ms); return h && h.n > 0 ? <Fila k="Detenciones en esta hora" nota={`${h.n} veces`} v={`${dec(h.min)} min`} onIr={() => ir(`hdet:${ms}`)} /> : <Nota>Ninguna Baader se detuvo en esta hora.</Nota> })()}
          </>
        ),
      }
    }
    case 'min': {
      const ms = Number(a1)
      const ini = d.serie ? Date.parse(d.serie.desde) : ms
      const q = d.serie?.maquinas.map((m) => m.cycles[Math.round((ms - ini) / MIN_MS)] ?? 0) ?? []
      const mg = gmin ? graderAlineado(gmin, ini)[Math.round((ms - ini) / MIN_MS)] ?? null : null
      const paros = d.donde.paros.map((p, i) => ({ p, i })).filter(({ p }) => p.hastaMs > ms && p.desdeMs < ms + MIN_MS)
      return {
        titulo: `Minuto ${hhmm(ms)}`,
        cuerpo: (
          <>
            <Cifra n={int(q.reduce((s, v) => s + v, 0))} u="pz de las Baader" />
            {q.map((v, k) => { const pi = paros.find((x) => x.p.maquina === k); return <Fila key={k} k={nombres[k]} nota={pi ? `detenida · ${causaTxt(pi.p)}` : undefined} v={`${v} pz`} onIr={() => ir(pi ? `paro:${pi.i}` : `ev:${k}`)} /> })}
            {paros.length > 0 && (
              <Sec t="Detenciones en este minuto">
                {paros.map(({ p, i }) => <Fila key={i} k={hhmmss(p.desdeMs)} nota={`${corto(nombres[p.maquina]!)} · ${causaTxt(p)}`} v={p.min < 1 ? `${Math.round(p.min * 60)} s` : `${minTxt(p.min)} min`} onIr={() => ir(`paro:${i}`)} />)}
              </Sec>
            )}
            <Sec t={`En el Grader, unos ${DESFASE_GRADER_MIN} min después`}>
              {!gmin ? sinGrader : !mg ? <Nota>El Grader todavía no entrega este minuto.</Nota> : (
                <>
                  <Fila k={`Piezas a las ${hhmm(ms + DESFASE_GRADER_MIN * MIN_MS)}`} nota="de las Baader y la manual" v={`${int(mg.n)} pz`} />
                  <Fila k="Puerta 0" nota="ver todo el turno" v={textoP0(mg)} onIr={() => ir('p0')} />
                  {mg.pm != null && mg.p0 > 0 && <Fila k={<Punto color="var(--v2-mant)" t="Fotocélula" />} nota="de Mantención" v={`${int(mg.pm)} pz`} />}
                  {mg.pm != null && mg.p0 > 0 && <Fila k={<Punto color="var(--v2-ext)" t="Seteo" />} nota="de Control de Producción" v={`${int(p0Seteo(mg)!)} pz`} />}
                  <Fila k="A gates" nota="ver todo el turno" v={`${int(mg.g)} pz · ${dec(mg.kg, 1)} kg`} onIr={() => ir('gates')} />
                  <Nota>Cada pieza (peso, gate, calibre y lote) se ve en la pestaña Grader, con sesión.</Nota>
                </>
              )}
            </Sec>
          </>
        ),
      }
    }
    default:
      return { titulo: 'Detalle', cuerpo: null }
  }
}

/** Minutos detenidos por hora (todas las Baader o una), con el reparto por tipo. */
function horasDetencion(d: Datos, maquina?: number) {
  const t = d.donde
  const out: Array<{ ms: number; min: number; n: number; por: Record<TipoParo, number> }> = []
  for (let h = Math.floor(t.iniMs / HORA_MS) * HORA_MS; h < t.finMs; h += HORA_MS) {
    const por: Record<TipoParo, number> = { sinCausa: 0, micro: 0, programada: 0, deducida: 0, imputada: 0 }
    let n = 0
    for (const p of t.paros) {
      if (maquina != null && p.maquina !== maquina) continue
      const x = (Math.min(p.hastaMs, h + HORA_MS) - Math.max(p.desdeMs, h)) / MIN_MS
      if (x <= 0) continue
      por[p.tipo] += x
      n++
    }
    out.push({ ms: h, min: TIPOS_PARO.reduce((s, k) => s + por[k], 0), n, por })
  }
  return out
}

// ── Navegación por niveles ──────────────────────────────────────────────────

/** El detalle de una tarjeta: una pila de vistas con ‹ para volver y el nivel (la tarjeta es el nivel 1). */
function Detalle({ d, base, abierto, onCerrar }: { d: Datos; base: string[] | null; abierto: boolean; onCerrar: () => void }) {
  const [pila, setPila] = useState<string[]>([])
  const actual = pila.length > 0 ? pila : base ?? []
  const id = actual[actual.length - 1]
  const ir = (x: string) => setPila(apilar(actual, x))
  const v = id ? vista(id, d, ir) : null
  const ant = actual.length > 1 ? vista(actual[actual.length - 2]!, d, ir).titulo : null
  const nivel = actual.length + 1
  const cerrar = () => { setPila([]); onCerrar() }
  return (
    <Sheet open={abierto && v != null} onClose={cerrar} title={v?.titulo} description={`Nivel ${nivel}${nivel === 4 || nivel === 5 ? ' de 5' : ''}`} presentacionPC="compacta">
      <div className="v2-vars lg:flex lg:min-h-0 lg:flex-1 lg:flex-col">
      {ant && (
        <button type="button" onClick={() => setPila(actual.slice(0, -1))} className="-mt-2 flex min-h-[44px] flex-none items-center gap-1 text-[16px] text-primary">
          <ChevronLeft className="h-5 w-5" aria-hidden /> {ant}
        </button>
      )}
      <div key={id} className="max-h-[68dvh] overflow-y-auto overscroll-contain pb-4 pr-1 lg:max-h-none lg:pr-3 lg:min-h-0 lg:flex-1">{v?.cuerpo}</div>
      </div>
    </Sheet>
  )
}

/** Las detenciones de cada Baader en una franja fina, sin toque (la tarjeta entera abre el detalle). */
function CarrilesMini({ d, n, loMs, hiMs }: { d: DondeSeFueron; n: number; loMs: number; hiMs: number }) {
  const span = Math.max(1, hiMs - loMs)
  return (
    <span className="block space-y-1" aria-hidden>
      {Array.from({ length: n }, (_, m) => (
        <span key={m} className="relative block h-[6px] rounded-full bg-muted">
          {d.paros.map((p, i) => (p.maquina !== m || p.hastaMs <= loMs || p.desdeMs >= hiMs ? null : (
            <i key={i} className="absolute inset-y-0 block min-w-[2px] rounded-[2px]" style={{ left: `${((Math.max(p.desdeMs, loMs) - loMs) / span) * 100}%`, width: `${((Math.min(p.hastaMs, hiMs) - Math.max(p.desdeMs, loMs)) / span) * 100}%`, ...pinta(p.tipo) }} />
          )))}
        </span>
      ))}
    </span>
  )
}

/**
 * Una tarjeta de nivel 1 (opción B, Orel 07-12): la cifra con su veredicto, un dibujo al lado y una fila de datos con rótulo.
 * Lo relevante se lee sin abrirla; toda la tarjeta sigue siendo un botón que abre su detalle (niveles 2 a 5).
 */
type Tono = 'bien' | 'mal' | 'atento' | 'neutro'
const TONO: Record<Tono, string | undefined> = { bien: 'var(--v2-bien)', mal: 'var(--v2-mal-texto)', atento: 'var(--v2-atento-texto)', neutro: undefined }
interface Hecho { k: string; /** Rótulo para el celular (2 columnas de ~66 px). */ kCorto?: string; v: ReactNode; nota?: string }

function Rica({ titulo, icono, n, u, flote, veredicto, tono = 'neutro', dibujo, hechos, onAbrir }: { titulo: string; icono: ReactNode; n: string; u: string; flote?: ReactNode; veredicto?: ReactNode; tono?: Tono; dibujo?: ReactNode; hechos: Array<Hecho | null>; onAbrir: () => void }) {
  const lista = hechos.filter((h): h is Hecho => h != null)
  return (
    <button type="button" onClick={onAbrir} aria-label={`${titulo}: ${n} ${u}. Ver detalle, niveles 2 a 5`} className="v2-tarjeta group flex min-w-0 flex-col rounded-card p-3 text-left transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:opacity-70 lg:p-4">
      <span className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5"><span className="shrink-0 text-primary">{icono}</span><span className="leading-tight">{titulo}</span></span>
        <Capas />
      </span>
      <span className="mt-1 block min-w-0 xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:items-center xl:gap-x-4">
        <span className="block min-w-0">
          <span className="block text-[24px] font-semibold leading-tight tabular-nums lg:text-[30px]">
            {flote ? <span className="inline-flex">{n}{flote}</span> : n} <small className="block text-[12px] font-normal leading-4 text-muted-foreground lg:inline lg:text-[13px]">{u}</small>
          </span>
          {veredicto != null && <span className="block text-[12px] font-semibold leading-[17px] tabular-nums lg:text-[13px] lg:leading-[18px]" style={{ color: TONO[tono], fontWeight: tono === 'neutro' ? 400 : undefined }}>{veredicto}</span>}
        </span>
        {dibujo != null && <span className="mt-1.5 block min-w-0 xl:mt-0">{dibujo}</span>}
      </span>
      <span className="mt-2 grid flex-1 grid-cols-2 content-start gap-x-3 gap-y-1.5 border-t border-border pt-2 min-[1600px]:grid-cols-4">
        {lista.map((h) => (
          <span key={h.k} className="block min-w-0">
            <span className="block truncate text-[11px] leading-[14px] text-muted-foreground">{h.kCorto ? <><span className="sm:hidden">{h.kCorto}</span><span className="hidden sm:inline">{h.k}</span></> : h.k}</span>
            <span className="block whitespace-nowrap text-[15px] font-semibold leading-5 tabular-nums">{h.v}{h.nota ? <small className="ml-1 text-[12px] font-normal text-muted-foreground">{h.nota}</small> : null}</span>
          </span>
        ))}
      </span>
    </button>
  )
}

/** Cada Baader con su ritmo andando, en barras a la misma escala. */
function BarrasBaader({ maquinas }: { maquinas: Array<{ nombre: string; cpm: number | null }> }) {
  const max = Math.max(1, ...maquinas.map((m) => m.cpm ?? 0)) * 1.1
  return (
    <span className="grid gap-1" role="img" aria-label={maquinas.map((m) => `${corto(m.nombre)} ${dec(m.cpm)} piezas por minuto`).join(', ')}>
      {maquinas.map((m) => (
        <span key={m.nombre} className="grid grid-cols-[30px_minmax(0,1fr)_34px] items-center gap-1.5 text-[11px] leading-[14px] text-muted-foreground tabular-nums">
          <span className="truncate">{corto(m.nombre)}</span>
          <span className="block h-[6px] overflow-hidden rounded-full bg-muted"><i className="block h-full origin-left rounded-full bg-primary transition-transform duration-500" style={{ transform: `scaleX(${(m.cpm ?? 0) / max})` }} /></span>
          <span className="text-right text-foreground">{dec(m.cpm)}</span>
        </span>
      ))}
    </span>
  )
}

// ── Cifras vivas ────────────────────────────────────────────────────────────

/** Baader y Grader del MISMO instante reproducido (07-12). Sin reproducción (cerrado, otro turno) son las del documento. */
function useCifrasEv(e: EntradaTarjetasEv): { baader: number; grader: number | null; reloj: RelojDeDatos | null; relojGrader: RelojDeDatos | null } {
  const rep = useReproduccion()
  const reloj = rep?.activa && !e.cerrado ? rep.reloj : null
  const min = e.grader?.min ?? null
  const piezas = e.grader?.piezas ?? null
  const relojGrader = useMemo<RelojDeDatos | null>(() => {
    if (!reloj || !min || piezas == null) return null
    const del = (c: CuadroReloj): CuadroReloj => {
      const t = tDelCuadro(c)
      return { ...c, valor: t == null ? piezas : graderEn(min, piezas, t) }
    }
    return { ...reloj, cuadro: () => del(reloj.cuadro()), alCuadro: (fn) => reloj.alCuadro((c) => fn(del(c))) }
  }, [reloj, min, piezas])
  const [v, setV] = useState<{ b: number; g: number | null } | null>(null)
  useEffect(() => {
    if (!reloj) { setV(null); return }
    const lee = (c: CuadroReloj) => {
      if (c.valor == null) return
      const b = Math.round(c.valor)
      const t = tDelCuadro(c)
      const g = min && piezas != null && t != null ? graderEn(min, piezas, t) : piezas
      setV((a) => (a && a.b === b && a.g === g ? a : { b, g }))
    }
    return reloj.alCuadro(lee)
  }, [reloj, min, piezas])
  return { baader: reloj && v ? v.b : e.baader, grader: reloj && v ? v.g : piezas, reloj, relojGrader }
}

/** `manual`: la de `manualDelTurno` (07-12), igual a «Ritmo en vivo»; no se recalcula por cuadro. */
function TarjetaPiezas({ e, manual, onAbrir }: { e: EntradaTarjetasEv; manual: number; onAbrir: () => void }) {
  const { baader, grader, reloj, relojGrader } = useCifrasEv(e)
  const g = e.grader
  const man = Math.max(0, manual)
  const suma = Math.max(1, baader + man)
  const floteBaader = reloj ? <FloteMas reloj={reloj} className={grader != null ? 'flote-linea' : undefined} /> : null
  const av = avanceDelTurno(e.meta, baader, e.iniMs, e.finPiezasMs, e.finMs)
  const pctB = Math.round((baader / suma) * 100)
  return (
    <Rica
      titulo="Piezas del turno" icono={<Hash className="h-4 w-4" />} n={int(grader ?? baader)} u={grader != null ? 'pz en el Grader' : 'pz de las Baader'}
      flote={relojGrader ? <FloteMas reloj={relojGrader} /> : grader == null ? floteBaader : undefined}
      veredicto={av ? (e.cerrado ? `${av.metaPct} % de la meta` : `${av.metaPct} % de la meta en el ${av.turnoPct} % del turno`) : undefined}
      tono={av ? (e.cerrado ? (av.metaPct >= 100 ? 'bien' : 'mal') : av.metaPct >= av.turnoPct ? 'bien' : 'atento') : 'neutro'}
      dibujo={grader != null ? (
        <span className="block">
          <span className="flex h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Baader ${pctB} %, manual ${100 - pctB} %`}>
            <i className="block h-full bg-primary" style={{ width: `${(baader / suma) * 100}%` }} />
            <i className="block h-full bg-muted-foreground/40" style={{ width: `${(man / suma) * 100}%` }} />
          </span>
          <span className="mt-1 block text-[11px] leading-[14px] text-muted-foreground tabular-nums">Baader {pctB} % · manual {100 - pctB} %</span>
        </span>
      ) : undefined}
      hechos={[
        { k: 'Baader', v: <span className="relative inline-flex items-end">{int(baader)}{grader != null ? floteBaader : null}</span> },
        grader != null ? { k: 'Manual', v: int(man) } : null,
        g ? { k: 'Puerta 0', v: int(g.g0), nota: `${dec(g.p0Pct)} %` } : null,
        g && grader != null ? { k: 'A gates', v: int(Math.max(0, grader - g.g0)) } : null,
      ]}
      onAbrir={onAbrir}
    />
  )
}

/** Lo hecho, lo proyectado hasta el cierre y la meta: la tendencia del turno en una línea. */
function MiniTendencia({ e, serie, proyeccion, color }: { e: EntradaTarjetasEv; serie: SerieBaader | null; proyeccion: number | null; color: string }) {
  const puntos = useMemo(() => {
    const out: Array<[number, number]> = []
    if (!serie) return out
    const n = Math.max(0, ...serie.maquinas.map((m) => m.cycles.length))
    const t0 = Date.parse(serie.desde)
    let v = 0
    for (let i = 0; i < n; i++) {
      v += serie.maquinas.reduce((s, m) => s + (m.cycles[i] ?? 0), 0)
      if (i % 5 === 4 || i === n - 1) out.push([t0 + (i + 1) * MIN_MS, v])
    }
    return out
  }, [serie])
  const ult = puntos[puntos.length - 1]
  if (!ult || !(e.finMs > e.iniMs)) return null
  const fin = Math.max(e.finMs, ult[0])
  const max = Math.max(e.meta ?? 0, proyeccion ?? 0, ult[1], 1) * 1.08
  const x = (ms: number) => 2 + ((ms - e.iniMs) / (fin - e.iniMs)) * 145
  const y = (v: number) => 45 - (v / max) * 42
  const trazo = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const }
  return (
    <svg viewBox="0 0 150 48" preserveAspectRatio="none" className="block h-10 w-full" aria-hidden>
      {e.meta ? <line x1={2} x2={148} y1={y(e.meta)} y2={y(e.meta)} stroke="currentColor" strokeOpacity={0.6} strokeDasharray="4 4" {...trazo} /> : null}
      <polyline points={[[e.iniMs, 0] as [number, number], ...puntos].map(([ms, v]) => `${x(ms)},${y(v)}`).join(' ')} stroke="var(--v2-acento)" strokeWidth={2} {...trazo} />
      {proyeccion != null && (
        <>
          <line x1={x(ult[0])} y1={y(ult[1])} x2={x(fin)} y2={y(proyeccion)} stroke={color} strokeWidth={2} strokeDasharray="1 4" {...trazo} />
          <line x1={x(fin)} y1={y(proyeccion)} x2={x(fin)} y2={y(proyeccion)} stroke={color} strokeWidth={6} {...trazo} />
        </>
      )}
    </svg>
  )
}

/** En vivo: cómo terminará el turno a este ritmo (la proyección de «Ritmo en vivo»), si llega a la meta y la tendencia. */
function TarjetaResultadoVivo({ e, serie, proyeccion, r, onAbrir }: { e: EntradaTarjetasEv; serie: SerieBaader | null; proyeccion: number; r: NonNullable<ReturnType<typeof resultadoEnVivo>>; onAbrir: () => void }) {
  const { baader } = useCifrasEv(e)
  const { dif, pausa } = r
  const tono: Tono = pausa ? 'neutro' : dif != null && dif < 0 ? 'mal' : 'bien'
  const falta = e.meta ? e.meta - baader : null
  const nec = ritmoNecesario(e.meta, baader, e.finPiezasMs, e.finMs)
  return (
    <Rica
      titulo="Resultado del turno" icono={<Target className="h-4 w-4" />} n={r.n} u={r.u}
      veredicto={pausa ? 'la proyección vuelve al reanudar' : dif == null ? 'a este ritmo' : dif < 0 ? `▼ no llega: faltarían ${int(-dif)}` : dif === 0 ? 'llega justo a la meta' : `▲ llega: ${int(dif)} sobre la meta`}
      tono={tono}
      dibujo={<MiniTendencia e={e} serie={serie} proyeccion={pausa ? null : proyeccion} color={tono === 'mal' ? 'var(--v2-mal-texto)' : 'rgb(var(--brand-ink))'} />}
      hechos={[
        e.meta ? { k: 'Meta', v: int(e.meta) } : null,
        falta != null ? { k: 'Faltan', v: falta > 0 ? int(falta) : 'cumplida' } : null,
        nec != null && nec > 0 ? { k: 'Necesita', v: dec(nec), nota: 'pz/min' } : null,
        r.aEstaHora ? { k: 'A esta hora', kCorto: 'A esta h.', v: r.aEstaHora.replace('a esta hora ', '') } : { k: 'Quedan', v: quedanTxt(e.finPiezasMs, e.finMs) ?? '—' },
      ]}
      onAbrir={onAbrir}
    />
  )
}

/** La proyección y «A esta hora» del MISMO reloj que «Ritmo en vivo»; null con el turno cerrado o sin proyección. */
function useResultadoEnVivo(vivo: VivoResultado | null, meta: number | null) {
  const aHora = useCifrasVivas()?.aHora ?? null
  const relojDetenido = useContext(VistaVivaCtx)?.reloj.detenida ?? false
  return vivo ? resultadoEnVivo({ proyeccion: vivo.proyeccion, meta, detenida: vivo.detenida || relojDetenido, aHora }) : null
}

/** La cifra grande del detalle «Contra la meta» con el turno en curso. */
function CifraEnVivo({ d }: { d: ReturnType<typeof armar> }) {
  const { e } = d
  const r = useResultadoEnVivo(d.vivo, e.meta)
  const hechas = `${int(e.baader)} pz de las Baader hasta ahora`
  if (!r) return <Cifra n={int(e.baader)} u="pz hasta ahora" sub="Sin proyección al cierre" />
  return <Cifra n={r.n} u={r.u} sub={[r.contraMeta, r.aEstaHora, hechas].filter(Boolean).join(' · ')} />
}

/** Tarjeta 3 · en vivo la proyección al cierre; cerrado, el resultado contra la meta y el lugar entre los turnos. */
function TarjetaResultado({ d, onAbrir }: { d: ReturnType<typeof armar>; onAbrir: () => void }) {
  const { e, otros } = d
  const meta = e.meta
  const r = useResultadoEnVivo(d.vivo, meta)
  const fallas = (e.mantencion ?? []).reduce((s, m) => s + m.fallas, 0)
  const comun = { titulo: 'Resultado del turno', icono: <Target className="h-4 w-4" />, onAbrir }
  if (d.vivo && r && d.vivo.proyeccion != null) return <TarjetaResultadoVivo e={e} serie={d.serie} proyeccion={d.vivo.proyeccion} r={r} onAbrir={onAbrir} />
  const dibujo = <MiniTendencia e={e} serie={d.serie} proyeccion={null} color="rgb(var(--brand-ink))" />
  if (d.vivo) {
    return (
      <Rica
        {...comun} n={int(e.baader)} u="pz hasta ahora" veredicto={meta ? 'sin proyección al cierre' : 'sin meta del turno'} dibujo={dibujo}
        hechos={[meta ? { k: 'Meta', v: int(meta) } : null, meta ? { k: 'Faltan', v: meta > e.baader ? int(meta - e.baader) : 'cumplida' } : null, { k: 'Quedan', v: quedanTxt(e.finPiezasMs, e.finMs) ?? '—' }, { k: 'Fallas', v: int(fallas) }]}
      />
    )
  }
  return (
    <Rica
      {...comun}
      n={meta ? `${e.baader >= meta ? '+' : '−'}${int(Math.abs(e.baader - meta))}` : int(e.baader)}
      u={meta ? 'pz contra la meta' : 'pz de las Baader'}
      veredicto={meta ? (d.metaMs != null ? `meta cumplida a las ${hhmm(d.metaMs)}` : 'la meta no se cumplió') : 'sin meta del turno'}
      tono={meta ? (d.metaMs != null ? 'bien' : 'mal') : 'neutro'}
      dibujo={dibujo}
      hechos={[meta ? { k: 'Meta', v: int(meta) } : null, { k: 'Hechas', v: int(e.baader) }, otros.de > 1 ? { k: 'Lugar', v: `${otros.lugar}.º`, nota: `de ${otros.de}` } : null, { k: 'Fallas', v: int(fallas) }]}
    />
  )
}

// ── Las 4 tarjetas ──────────────────────────────────────────────────────────

export function TarjetasEviscerado({ entrada, pedido, vivo = null }: { entrada: EntradaTarjetasEv; pedido?: PedidoEv | null; vivo?: VivoResultado | null }) {
  const { imputaciones, imputar } = useImputaciones(entrada)
  const d = useMemo(() => armar(entrada, vivo, imputaciones, imputar), [entrada, vivo, imputaciones, imputar])
  /* La pila con que abre la hoja: [tarjeta] al tocar una tarjeta, o la que pide «Ritmo en vivo» (minuto, hora o detención). `apertura` la reinicia. */
  const [base, setBase] = useState<{ pila: string[]; apertura: number } | null>(null)
  const abrir = (id: string) => () => setBase((a) => ({ pila: [id], apertura: (a?.apertura ?? 0) + 1 }))
  const nPedido = pedido?.n
  useEffect(() => {
    if (!pedido) return
    const pila = pilaDePedido(pedido, { horas: d.horas, serieDesdeMs: d.serie ? Date.parse(d.serie.desde) : null, paros: d.donde.paros, maquinaIds: d.e.maquinas.map((m) => m.id) })
    if (pila) setBase((a) => ({ pila, apertura: (a?.apertura ?? 0) + 1 }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al llegar un pedido nuevo (`n`), no con cada lectura
  }, [nPedido])
  const { e, ritmo, donde } = d
  const g = e.grader
  const ic = 'h-4 w-4'
  const vs5 = d.vs.vsProm5
  const fallas = (e.mantencion ?? []).reduce((a, m) => a + m.fallas, 0)
  // Con alguna causa (de Shoplogix, imputada o deducida) el veredicto la nombra. Un paro partido por lo deducido cuenta una vez.
  const conCausa = donde.paros.some((p) => p.tipo !== 'sinCausa' && p.tipo !== 'micro')
  const detenciones = new Set(donde.paros.filter((p) => p.tipo !== 'micro').map((p) => `${p.maquina}|${p.evDesdeMs}|${p.evMin}`)).size
  return (
    <div className="grid grid-cols-2 gap-2 min-[1024px]:grid-cols-4 min-[1024px]:gap-3 min-[1600px]:gap-4" aria-label="Tarjetas del turno">
      {/* 1 · Piezas del turno */}
      <TarjetaPiezas e={e} manual={d.man?.manual ?? 0} onAbrir={abrir('piezas')} />

      {/* 2 · Ritmo */}
      <Rica
        titulo="Ritmo" icono={<Gauge className={ic} />} n={dec(ritmo.linea ?? ritmo.baader)} u="pz/min andando"
        veredicto={vs5 == null ? undefined : Math.abs(vs5) < 0.05 ? 'igual al promedio de 5 turnos' : `${vs5 > 0 ? '▲' : '▼'} ${dec(Math.abs(vs5))} ${vs5 > 0 ? 'sobre' : 'bajo'} el promedio de 5 turnos`}
        tono={vs5 == null || Math.abs(vs5) < 0.05 ? 'neutro' : vs5 > 0 ? 'bien' : 'mal'}
        dibujo={<BarrasBaader maquinas={ritmo.porMaquina} />}
        hechos={[
          e.ahoraCpm != null ? { k: 'Ahora', v: dec(e.ahoraCpm, 0) } : null,
          { k: 'Baader', v: dec(ritmo.baader) },
          g ? { k: 'Manual', v: dec(ritmo.manual) } : null,
          d.ref ? { k: 'Mejor turno', kCorto: 'Mejor', v: dec(d.ref.mejor) } : null,
        ]}
        onAbrir={abrir('ritmo')}
      />

      {/* 3 · Resultado del turno */}
      <TarjetaResultado d={d} onAbrir={abrir('meta')} />

      {/* 4 · Dónde se fueron las piezas */}
      <Rica
        titulo="Dónde se fueron" icono={<Clock3 className={ic} />} n={dec(donde.totalMin)} u="min detenidas"
        veredicto={donde.totalMin > 0 ? (conCausa ? lineaTarjeta(donde, dec) : `${dec(donde.porTipo.sinCausa.min)} min sin causa anotada`) : 'sin detenciones'}
        tono={donde.porTipo.sinCausa.min >= 1 ? 'atento' : 'neutro'}
        dibujo={<CarrilesMini d={donde} n={d.nMaq} loMs={donde.iniMs} hiMs={e.cerrado ? donde.finMs : e.finMs} />}
        hechos={[
          { k: 'Línea entera', kCorto: 'Línea', v: dec(donde.lineaEntera.min), nota: 'min' },
          { k: 'Detenciones', kCorto: 'Detenc.', v: int(detenciones) },
          { k: 'Micro', v: int(e.microTotal ?? donde.porTipo.micro.n) },
          { k: 'Fallas', v: int(fallas) },
        ]}
        onAbrir={abrir('donde')}
      />

      <Detalle key={base?.apertura ?? 0} d={d} base={base?.pila ?? null} abierto={base != null} onCerrar={() => setBase(null)} />
    </div>
  )
}
