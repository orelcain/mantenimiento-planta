/**
 * «Gates y P0» (gates iguales y subtarjetas al costado, opción A del 07-12), debajo de «Ritmo en vivo»: qué gate dejó de recibir, cuál está por cerrar y por qué
 * sube P0. Todo sale de `vivo/grader` (sin sesión) en el instante del reloj de la Baader, el mismo de las 4 tarjetas. Se carga con React.lazy.
 * El aviso sube a una línea sobre «Ritmo en vivo» (`#aviso-gates`). Con datos atrasados no hay aviso: se dice la hora.
 *
 * La caída y el llenado se dibujan con los cuadros del reloj y no tocan React; los textos se rehacen una vez por segundo. Con «reducir
 * movimiento» todo avanza por pasos de 2 s, salvo «Con movimiento» (`movimiento.ts`). Fuera de pantalla no dibuja, pero el aviso sigue al día.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronLeft, ChevronRight, CircleAlert, Clock3, TriangleAlert } from 'lucide-react'
import { aWallClockMs } from '@/lib/horaDePlanta'
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { cn } from '@/lib/utils'
import { Sheet } from '@/components/piel/Sheet'
import { Pill, SegmentedControl } from '@/components/piel'
import { useMovimientoReducido, useSistemaReducido } from './ampliarHooks'
import { traerALaVista } from './bordeLibre'
import { BIN_SUPUESTO, altoGates, calibreCorto, calidadLarga, dibujarGates, esAnchoPc, filasTotales, soloFilaTurno, suavizarGates, type ColoresGates } from './gatesCanvas'
import type { DuenoCausa, GatesPublico } from './gatesPublicar'
import { abrirGates, estadoGates, gatesAtrasadas, haceTexto, instanteGates, lotesLeidos, type EstadoGates, type GatesAbierto } from './gatesVivo'
import { tDelCuadro } from './graderReloj'
import { CON_GATE, CON_GATE_CIERRE, FUERA_CALIBRE, FUERA_CALIDAD, minutoDelTurno, p0DeRango, p0DeTramo, TOPE_PIEZAS_P0, type GateRecibe, type P0Grader, type RangoP0 } from './p0Grader'
import {
  cuentaDe, DETALLE_SIN_DATOS, duenoDeMotivo, hhmmDe, hhmmssDe, idHora, idMinuto, idPieza, limitesDe, minutosDe, piezaDe, rachaDe, piezasDe, pilaVigente,
  porHoraDe, turnoHistDe, vistaDe, type HoraP0, type PiezaP0Publicada,
} from './p0Detalle'
import { conjetura, detencionAsociada, grupoAsociado, grupoDe, MIN_GRUPO, pctTxt, textoConjetura, unoDeCada, type TurnoHist } from './p0Historial'
import { useP0Local, type HistorialLocal } from './p0Local'
import { Capas } from './TarjetaRica'
import { alternarMovimiento, useMovimientoPedido } from './movimiento'
import { hhmm, hhmmss, type GraderMinutos } from './tarjetasEvDatos'
import { useModoPantalla } from './unaPantalla'
import { useReproduccion } from './useReproduccionMinuto'
import type { CuadroReloj } from './useRelojDeDatos'

/** Cuánto avanza por cuadro el llenado de las gates. */
const SUAVE = 0.12
const DUENO: Record<DuenoCausa, string> = { mantencion: 'Mantención', seteo: 'Seteo', 'sin-reparto': 'Sin clasificar' }
const COLOR_DUENO: Record<DuenoCausa, string> = { mantencion: 'var(--v2-mant)', seteo: 'var(--v2-ext)', 'sin-reparto': 'var(--v2-gris)' }

/** Las lecturas del turno acumuladas (las piezas vienen de 4 en 4 min); se vacían al cambiar de turno. */
function useGatesAcumuladas(pub: GatesPublico | null, turno: string): GatesAbierto | null {
  const guardado = useRef<{ turno: string; a: GatesAbierto | null }>({ turno, a: null })
  return useMemo(() => {
    const a = abrirGates(pub, guardado.current.turno === turno ? guardado.current.a : null)
    guardado.current = { turno, a }
    return a
  }, [pub, turno])
}

interface Vista { e: EstadoGates; quieta: boolean; edadS: number }

function descripcion({ e, edadS }: Vista): string {
  const gates = e.gates.slice(1).map((q, i) => `Gate ${i + 1}${q.calibre ? `, ${q.calibre} ${q.calidad}` : ''}: ${coma1(q.pzMin)} piezas por minuto, ${q.bin}${q.meta ? ` de ${q.meta}` : ''} piezas desde el último cierre, ${e.totales[i + 1]} en el turno`)
  const lotes = e.lotes.map((l) => ` Lote ${l.lote || 'sin nombre'}: ${l.n.reduce((t, n) => t + n, 0)} piezas, ${l.n[0]} a P0.`).join('')
  return `${gatesAtrasadas(edadS) ? `Datos de las ${hhmm(e.tMs)}` : e.veredicto.titulo}. ${gates.join('. ')}. P0: ${e.p0.turno} en el turno.${lotes}`
}

/** El P0 del turno, del mismo resumen que «Ritmo en vivo»: las dos tarjetas dicen lo mismo. */
export interface P0Turno {
  g0: number; p0Pct: number | null; mantencionPz: number; seteoPz: number; p0Grader?: P0Grader; min?: GraderMinutos | null
  /** El turno y los del historial, para las conjeturas de la ficha (`p0Historial.ts`); `historialId` = el de este turno. */
  historial?: TurnoHist[]
  historialId?: string
  /** Solo `?p0local=1`: el historial recalculado del JSON local. */
  historialLocal?: HistorialLocal[]
}

const ROTULO = 'text-[15px] font-semibold leading-5 text-foreground'
function Sub({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <div className="v2-tarjeta min-w-0 rounded-card px-4 py-3 text-[13px] leading-[18px] text-muted-foreground">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2"><h3 className={ROTULO}>{titulo}</h3>{nota && <span>{nota}</span>}</div>
      {children}
    </div>
  )
}
function Dato({ k, v, nota }: { k: string; v: string; nota?: string }) {
  return <p className="flex flex-wrap justify-between gap-x-2 py-0.5"><span>{k}</span><span><b className="font-semibold text-foreground">{v}</b>{nota}</span></p>
}
const p0DeLote = (l: { piezas: number; p0: number }) => `${milesPunto(l.p0)}${l.piezas > 0 ? ` · ${coma1((l.p0 / l.piezas) * 100)} %` : ''}`

const coma2 = (x: number) => x.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const EXPLICA: Record<string, string> = {
  [FUERA_CALIDAD]: 'Hay gates para su peso, pero no para su calidad.',
  [FUERA_CALIBRE]: 'Ninguna gate recibe ese peso.',
  [CON_GATE]: 'Había una gate para su peso y su calidad. Causa sin determinar.',
  [CON_GATE_CIERRE]: 'Su gate había cerrado hasta 20 s antes.',
  [DETALLE_SIN_DATOS]: 'Sin peso, o con la calidad sin clasificar («Grado» o «Todas»): no se sabe si tenían gate.',
}
const colorDe = (r: string) => { const q = duenoDeMotivo(r); return q ? COLOR_DUENO[q] : 'var(--v2-gris)' }
/** Un % de las piezas del rango, con dos decimales (va antes de las piezas). */
const pctDe = (n: number, pz: number) => (pz > 0 ? `${coma2((n / pz) * 100)} %` : '—')
/** Un % del P0 entero, sin decimales. */
const pctDelP0 = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0)
const GRUPO = 'rounded-card bg-card px-4 py-3'
const TITULO = 'mb-1 text-[15px] font-semibold text-foreground'
/** El nombre de una clave: el motivo, o el nombre del detalle (`motivo|detalle`). */
const nombreDe = (clave: string) => (clave.includes('|') ? clave.slice(clave.indexOf('|') + 1) : clave)
/** El título de una vista de la pila: el nombre, y la hora («· 14 h») o el minuto («· 14:07») si es una de ellas. */
const tituloDe = (id: string) => {
  const v = vistaDe(id)
  const nombre = nombreDe(v.clave)
  if (v.tipo === 'pieza') return `Pieza de las ${hhmmssDe(v.seg)}`
  return v.tipo === 'hora' ? `${nombre} · ${hhmmDe(v.k * 60).slice(0, 2)} h` : v.tipo === 'minuto' ? `${nombre} · ${hhmmDe(v.m)}` : nombre
}

/** Los botones del P0: el turno (`TURNO`), un tramo (su índice) o las horas que se elijan (`LIBRE`). */
const TURNO = -1
const LIBRE = -2
/** Cuánto se ve cada detalle apilado en una barra, de abajo hacia arriba. */
const OPACA = [1, 0.66, 0.4, 0.25]
const esConGate = (r: string) => r === CON_GATE || r === CON_GATE_CIERRE

/** Una fila de la hoja: tocable con el ícono de capas si hay `onIr`; `atenuada` = sin negrita y sin ícono. */
function FilaP0({ k, nota, v, onIr, atenuada = false }: { k: ReactNode; nota?: ReactNode; v: ReactNode; onIr?: () => void; atenuada?: boolean }) {
  const cuerpo = (
    <>
      <span className="flex min-w-0 flex-col text-left">
        <span className={cn('text-[15px]', atenuada ? 'text-muted-foreground' : 'text-foreground')}>{k}</span>
        {nota && <span className="text-[13px] leading-[18px] text-muted-foreground">{nota}</span>}
      </span>
      <b className={cn('flex shrink-0 items-center gap-1 text-[15px] tabular-nums', atenuada ? 'font-normal text-muted-foreground' : 'font-semibold text-foreground')}>{v}{onIr && <Capas />}</b>
    </>
  )
  const cls = 'flex min-h-[44px] w-full items-center justify-between gap-3 border-t border-border/60 py-2'
  return onIr
    ? <button type="button" onClick={onIr} title="Abrir detalle" className={cn(cls, 'group cursor-pointer transition-colors hover:bg-primary/10')}>{cuerpo}</button>
    : <div className={cls}>{cuerpo}</div>
}

type Motivo = RangoP0['motivos'][number]

/** Los detalles de un motivo (solo «Fuera de límites» los tiene). Lo que tenía gate va al final, y «Con gate disponible» siempre (Orel, 08-12). */
function FilasDetalle({ m, pz, ir }: { m: Motivo; pz: number; ir: (id: string) => void }) {
  if (m.det.length === 0) return null
  const cg = m.det.find((q) => q.r === CON_GATE)?.n ?? 0
  const cc = m.det.find((q) => q.r === CON_GATE_CIERRE)?.n ?? 0
  return (
    <div className="ml-4">
      {m.det.filter((q) => q.n > 0 && !esConGate(q.r)).map((q) => (
        <FilaP0 key={q.r} k={q.r} nota={EXPLICA[q.r]} v={`${pctDe(q.n, pz)} · ${milesPunto(q.n)}`} onIr={() => ir(`${m.r}|${q.r}`)} />
      ))}
      <FilaP0 k={CON_GATE} nota={cg > 0 ? EXPLICA[CON_GATE] : undefined} v={cg > 0 ? `${pctDe(cg, pz)} · ${milesPunto(cg)}` : '0'} onIr={cg > 0 ? () => ir(`${m.r}|${CON_GATE}`) : undefined} atenuada={cg === 0} />
      {cc > 0 && <FilaP0 k={CON_GATE_CIERRE} nota={EXPLICA[CON_GATE_CIERRE]} v={`${pctDe(cc, pz)} · ${milesPunto(cc)}`} onIr={() => ir(`${m.r}|${CON_GATE_CIERRE}`)} />}
    </div>
  )
}

/** Las barras por hora: apiladas por detalle cuando el motivo los tiene (`orden` = sus nombres con piezas, en su orden). */
function Horas({ horas, color, orden, abrir }: { horas: HoraP0[]; color: string; orden: string[]; abrir: (k: number) => void }) {
  const max = Math.max(1, ...horas.map((h) => h.n))
  const opacidad = (r: string) => OPACA[orden.indexOf(r)] ?? OPACA[OPACA.length - 1]!
  // Cada columna con piezas abre su hora; 44 px de ancho mínimo: si no caben (turno largo en el teléfono), la fila se desliza.
  const col = 'flex min-w-[44px] flex-1 flex-col items-center rounded-ctl pb-1 text-[13px] leading-[18px] tabular-nums'
  return (
    <>
      <div className="-mx-1 overflow-x-auto px-1">
        <div className="flex items-end gap-1.5">
          {horas.map((h) => {
            const alto = h.n > 0 ? Math.max(2, Math.round((h.n / max) * 64)) : 0
            const cuerpo = (
              <>
                <b className="font-semibold text-foreground">{milesPunto(h.n)}</b>
                <span className="mt-1 flex h-16 w-full items-end justify-center">
                  <span className="flex w-full max-w-[34px] flex-col-reverse overflow-hidden rounded-t-ctl" style={{ height: alto }}>
                    {h.partes.length > 0
                      ? h.partes.map((p) => <span key={p.r} className="block w-full" style={{ height: `${(p.n / h.n) * 100}%`, background: color, opacity: opacidad(p.r) }} />)
                      : <span className="block h-full w-full" style={{ background: color }} />}
                  </span>
                </span>
                <span className="mt-1 text-muted-foreground">{h.rotulo} h</span>
                <span className="text-muted-foreground">{h.pz > 0 ? pctDe(h.n, h.pz) : '—'}</span>
              </>
            )
            return h.n > 0
              ? <button key={h.k} type="button" onClick={() => abrir(h.k)} aria-label={`${h.rotulo} h: ${milesPunto(h.n)} ${h.n === 1 ? 'pieza' : 'piezas'}, abrir minutos`} className={cn(col, 'cursor-pointer transition-colors hover:bg-primary/10')}>{cuerpo}</button>
              : <div key={h.k} className={col}>{cuerpo}</div>
          })}
        </div>
      </div>
      {orden.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] leading-[18px] text-muted-foreground">
          {orden.map((r) => <span key={r} className="inline-flex items-center gap-1.5"><i aria-hidden className="inline-block h-2 w-2 rounded-full" style={{ background: color, opacity: opacidad(r) }} />{r}</span>)}
        </p>
      )}
    </>
  )
}

/** Lo que la hoja necesita de un rango ya elegido. */
interface Ctx {
  d: P0Grader
  x: RangoP0
  total: number
  ir: (id: string) => void
  rg: number
  ultimo: number
  min: GraderMinutos | null
  libre: boolean
  lim: [number, number] | null
  rangoTxt: string
  hist: TurnoHist[]
  turnoId: string
}

/** La raíz de la hoja: el resumen del total, un grupo por motivo con piezas, los motivos en cero y el pie. */
function Raiz({ c, diezMin }: { c: Ctx; diezMin?: ReactNode }) {
  const { d, x, total, ir, rg, ultimo } = c
  const conN = x.motivos.filter((m) => m.n > 0)
  const enCero = x.motivos.filter((m) => m.n === 0)
  return (
    <>
      <div className={GRUPO}>
        <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
          <p className="text-[34px] font-semibold leading-tight tabular-nums text-foreground">{pctDe(total, x.pz)}</p>
          <p className="text-[15px] tabular-nums">{milesPunto(total)} de {milesPunto(x.pz)} pz</p>
        </div>
        <div className="mt-2 flex h-1.5 gap-0.5" aria-hidden>
          {conN.map((m) => <i key={m.r} className="block h-full rounded-full" style={{ flexGrow: m.n, flexBasis: 0, background: colorDe(m.r) }} />)}
        </div>
      </div>
      {conN.map((m) => {
        const dueno = duenoDeMotivo(m.r)
        return (
          <div key={m.r} className={GRUPO}>
            <FilaP0
              k={<span className="flex items-center gap-2"><i aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: colorDe(m.r) }} /><b className="font-semibold">{m.r}</b></span>}
              nota={[dueno ? DUENO[dueno] : '', `${pctDelP0(m.n, total)} % del P0`].filter(Boolean).join(' · ')}
              v={`${pctDe(m.n, x.pz)} · ${milesPunto(m.n)}`}
              onIr={() => ir(m.r)}
            />
            <FilasDetalle m={m} pz={x.pz} ir={ir} />
          </div>
        )
      })}
      {enCero.length > 0 && <div className={GRUPO}>{enCero.map((m) => <FilaP0 key={m.r} k={m.r} v="0" atenuada />)}</div>}
      <div className="px-4 text-[13px] leading-[18px] text-muted-foreground">
        <div className="flex justify-between gap-3">
          <span>Piezas <b className="font-semibold text-foreground">{milesPunto(x.pz)}</b></span>
          <span>Kilos a gates <b className="font-semibold text-foreground">{milesPunto(x.kg)}</b></span>
        </div>
        {ultimo > 0 && rg === ultimo && <p className="mt-1">Este tramo se compara con la pantalla del Grader, que parte de cero tras una detención o al cerrar casi todas las gates a la vez sin cambiar de lote.</p>}
        {d.est > 0 && <p className="mt-1">{milesPunto(d.est)} pz del turno con motivo estimado.</p>}
      </div>
      {diezMin && <div className={GRUPO}>{diezMin}</div>}
    </>
  )
}

/** La vista de un motivo o de un detalle: su cifra, sus detalles, las horas (y su racha, si la hay). */
function Vista({ c, id }: { c: Ctx; id: string }) {
  const { d, x, total, ir, min, libre, lim, rangoTxt } = c
  const mr = id.split('|')[0] ?? ''
  const dr = id.includes('|') ? id.slice(id.indexOf('|') + 1) : null
  const xm = x.motivos.find((m) => m.r === mr)
  const xl = dr == null ? xm : xm?.det.find((q) => q.r === dr)
  const dueno = duenoDeMotivo(mr)
  const n = xl?.n ?? 0
  const horas = libre && lim && min ? porHoraDe(d, min, id, lim[0], lim[1]) : []
  const racha = libre && lim ? rachaDe(d, id, lim[0], lim[1]) : null
  const orden = dr == null ? (xm?.det ?? []).filter((q) => q.n > 0).map((q) => q.r) : []
  return (
    <>
      <div className={GRUPO}>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-[34px] font-semibold leading-tight tabular-nums text-foreground">{milesPunto(n)}</b>
          <small className="text-[15px] font-normal tabular-nums text-muted-foreground">pz · {pctDe(n, x.pz)} de las piezas</small>
        </p>
        <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">{[`${pctDelP0(n, total)} % del P0`, dueno ? DUENO[dueno] : '', rangoTxt].filter(Boolean).join(' · ')}</p>
        {dr != null && <p className="mt-2 text-[15px] text-foreground">{EXPLICA[dr]}</p>}
      </div>
      {dr == null && xm && xm.det.length > 0 && <div className={GRUPO}><FilasDetalle m={xm} pz={x.pz} ir={ir} /></div>}
      {libre && lim && (
        <div className={GRUPO}>
          <h3 className={TITULO}>Por hora</h3>
          <Horas horas={horas} color={colorDe(mr)} orden={orden} abrir={(k) => ir(idHora(id, k))} />
          <p className="mt-2 text-[13px] leading-[18px] text-muted-foreground">Bajo cada hora, el % de sus piezas. Toca una hora para ver sus minutos.</p>
          {racha && <FilaP0 k={`Minuto más alto · ${racha.hhmm}`} v={`${milesPunto(racha.n)} pz`} onIr={() => ir(idMinuto(id, racha.m))} />}
        </div>
      )}
    </>
  )
}

/** «Fuera de calidad 2 · Fuera de calibre 1». */
const textoPartes = (partes: Array<{ r: string; n: number }>) => partes.map((p) => `${p.r} ${milesPunto(p.n)}`).join(' · ')

/** Una hora de un motivo o detalle (`k` = horas desde 1970): su cifra y, minuto a minuto, el P0 de esa hora dentro del rango. */
function VistaHora({ c, clave, k }: { c: Ctx; clave: string; k: number }) {
  const { d, min, lim, ir } = c
  if (!min || !lim) return null
  const desde = Math.max(k * 60, lim[0])
  const hasta = Math.min(k * 60 + 59, lim[1])
  const h = porHoraDe(d, min, clave, desde, hasta).find((x) => x.k === k)
  const n = h?.n ?? 0
  const minutos = minutosDe(d, clave, desde, hasta)
  return (
    <>
      <div className={GRUPO}>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-[34px] font-semibold leading-tight tabular-nums text-foreground">{milesPunto(n)}</b>
          <small className="text-[15px] font-normal tabular-nums text-muted-foreground">pz · {pctDe(n, h?.pz ?? 0)} de las piezas de la hora</small>
        </p>
        <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">{hhmmDe(desde)} a {hhmmDe(hasta)}</p>
      </div>
      <div className={GRUPO}>
        <h3 className={TITULO}>Minuto a minuto</h3>
        {minutos.length === 0
          ? <p className="text-[13px] leading-[18px] text-muted-foreground">Sin P0 en esta hora.</p>
          : minutos.map((x) => <FilaP0 key={x.m} k={x.hhmm} nota={x.partes.length > 0 ? textoPartes(x.partes) : undefined} v={`${milesPunto(x.n)} pz`} onIr={() => ir(idMinuto(clave, x.m))} />)}
      </div>
    </>
  )
}

/** «6, 7 y 8». */
const yLista = (l: readonly (string | number)[]) => (l.length <= 1 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l[l.length - 1]}`)
/** El destino en pocas palabras; '' sin dato (sin peso, o publicado antes del detalle completo). */
const destinoCorto = (d: readonly GateRecibe[] | null) =>
  d == null ? '' : d.length === 0 ? 'Sin gate de destino' : `${d.length === 1 ? 'Gate' : 'Gates'} de destino ${yLista(d.map((g) => g.gate))}`
/** «Premium · 8-10 lb · Lote 720.260.803 · Gate de destino 9 · 2 piezas»: lo que exista de la pieza. */
const notaPieza = (p: PiezaP0Publicada) =>
  [p.calidad, p.calibre, p.lote ? `Lote ${p.lote}` : '', destinoCorto(p.destino), p.n > 1 ? `${milesPunto(p.n)} piezas` : ''].filter(Boolean).join(' · ')
const kgDe = (g: number) => `${coma2(g / 1000)} kg`

/** Una fila «etiqueta → valor» de la ficha; el valor pasa a segunda línea si no cabe. Sin valor, «sin dato» atenuado. */
function FilaDato({ k, v, nota }: { k: string; v: string | null; nota?: string }) {
  return (
    <div className="flex min-h-[44px] items-baseline justify-between gap-3 border-t border-border/60 py-2.5">
      <span className="shrink-0 text-[15px] text-foreground">{k}</span>
      <span className="min-w-0 text-right">
        <span className={cn('block break-words text-[15px] tabular-nums', v ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{v || 'sin dato'}</span>
        {nota && <span className="block break-words text-[13px] leading-[18px] text-muted-foreground">{nota}</span>}
      </span>
    </div>
  )
}

/** La ficha de una pieza de P0: su peso, por qué salió por P0 y todo lo que se publicó de ella (Orel, 09-12). */
function VistaPieza({ c, seg, ord }: { c: Ctx; seg: number; ord: number }) {
  const p = piezaDe(c.d, seg, ord)
  if (!p) return <div className={GRUPO}><p className="text-[13px] leading-[18px] text-muted-foreground">Esta pieza ya no está en lo publicado.</p></div>
  const mr = p.cod.split('|')[0] ?? ''
  const dr = p.cod.includes('|') ? p.cod.slice(p.cod.indexOf('|') + 1) : null
  const dueno = duenoDeMotivo(mr)
  const varias = p.n > 1
  return (
    <>
      <div className={GRUPO}>
        <p className="text-[34px] font-semibold leading-tight tabular-nums text-foreground">{p.g != null ? kgDe(p.g * p.n) : 'Sin peso'}</p>
        <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
          {[varias ? `${milesPunto(p.n)} piezas en una fila del Grader${p.g != null ? `, ${kgDe(p.g)} cada una` : ''}` : '1 pieza', `pasó a las ${p.hhmmss}`].join(' · ')}
        </p>
      </div>
      <div className={GRUPO}>
        <h3 className={TITULO}>Por qué salió por P0</h3>
        <FilaDato k="Motivo" v={mr} nota={dueno ? DUENO[dueno] : undefined} />
        {dr && <FilaDato k="Detalle" v={dr} />}
        <FilaDato k="Origen del motivo" v={p.exacto == null ? null : p.exacto ? 'Puerta 0 de Matrix' : 'Estimado'} />
        {dr && EXPLICA[dr] && <p className="mt-2 text-[15px] text-foreground">{EXPLICA[dr]}</p>}
      </div>
      <QueLaDistingue c={c} p={p} motivo={mr} />
      <div className={GRUPO}>
        <h3 className={TITULO}>Datos de la pieza</h3>
        <FilaDato k="Hora" v={p.hhmmss} />
        <FilaDato k={varias ? 'Peso por pieza' : 'Peso'} v={p.g != null ? kgDe(p.g) : null} />
        {varias && <FilaDato k="Piezas en la fila" v={milesPunto(p.n)} />}
        <FilaDato k="Calibre" v={p.calibre || null} nota={p.calibre ? 'por su peso' : undefined} />
        <FilaDato k="Calidad" v={p.calidad || null} />
        <FilaDato k="Lote" v={p.lote || null} />
        <FilaDato k="Gate" v="0 (P0)" />
        <FilaDato k="Salió como" v={p.producto || null} />
        <FilaDato k="Destino" v={p.destino == null ? null : p.destino.length === 0 ? 'Ninguna gate' : `${p.destino.length === 1 ? 'Gate' : 'Gates'} ${yLista(p.destino.map((g) => g.gate))}`} />
      </div>
      {p.destino != null && (
        <div className={GRUPO}>
          <h3 className={TITULO}>Gates de destino</h3>
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            {p.destino.length > 0 ? 'Recibían su peso y su calidad en ese momento.' : 'Ninguna gate recibía su peso y su calidad en ese momento.'}
          </p>
          {p.destino.map((g) => <FilaDato key={g.gate} k={`Gate ${g.gate}`} v={`${g.calibre} · ${g.calidad}`} nota={g.producto || undefined} />)}
          {p.otras.length > 0 && (
            <>
              <p className="mt-3 text-[13px] leading-[18px] text-muted-foreground">Recibían su peso, pero en otra calidad:</p>
              {p.otras.map((g) => <FilaDato key={g.gate} k={`Gate ${g.gate}`} v={`${g.calibre} · ${g.calidad}`} nota={g.producto || undefined} />)}
            </>
          )}
        </div>
      )}
    </>
  )
}

/** «Qué la distingue» (opción A, Orel 09-12): rasgos con su cifra, lo que pasó en otros turnos y, en las no leídas, el contexto aparte. */
function QueLaDistingue({ c, p, motivo }: { c: Ctx; p: PiezaP0Publicada; motivo: string }) {
  const grupo = grupoDe(p.g ?? 0, p.calidad)
  const h = useMemo(() => (p.exacto === false ? null : conjetura(grupo, motivo, c.turnoId, c.hist)), [grupo, motivo, c.turnoId, c.hist, p.exacto])
  const min = Math.floor(p.seg / 60)
  // Del `ev` (todas las piezas del minuto, también las que el tope de `pp` dejó fuera), no de las filas publicadas (Codex 10-12).
  const enMinuto = cuentaDe(c.d, motivo, min, min)
  if (!grupo) return null
  if (p.exacto === false) {
    return <div className={GRUPO}><h3 className={TITULO}>Qué la distingue</h3><p className="text-[13px] leading-[18px] text-muted-foreground">El motivo es estimado: el historial solo cuenta los de Matrix.</p></div>
  }
  const racha = enMinuto >= 3
  const rasgos: Array<[string, string, string]> = []
  const conTasa = h != null && h.turnos > 0 && h.grupoN >= MIN_GRUPO && h.grupoP0 > 0 && h.restoN > 0
  const tasa = conTasa ? h.grupoP0 / h.grupoN : 0
  const resto = conTasa ? h.restoP0 / h.restoN : 0
  if (conTasa && grupoAsociado(h)) {
    rasgos.push(['Su grupo', unoDeCada(tasa), `${grupo}: ${milesPunto(h.grupoP0)} de ${milesPunto(h.grupoN)} salieron por esta causa en ${h.turnos === 1 ? 'el turno anterior' : `los ${h.turnos} turnos anteriores`}. Resto de las piezas: ${pctTxt(resto)}.`])
  }
  if (p.det) rasgos.push(['Cerca de una detención', 'a menos de 60 s', 'La línea partió o paró menos de un minuto antes o después.'])
  if (racha) rasgos.push(['En racha', `${enMinuto} en su minuto`, `Las ${hhmmDe(min)} juntó ${enMinuto} por esta causa.`])
  const nada: string[] = []
  if (conTasa && !grupoAsociado(h)) nada.push(`Su grupo (${grupo}): ${pctTxt(tasa)}, ${tasa < resto ? 'menos que' : 'como'} el resto (${pctTxt(resto)}).`)
  const sin = [p.det === false ? 'detención cerca' : '', racha ? '' : 'racha'].filter(Boolean)
  if (sin.length > 0) nada.push(`Sin ${sin.join(' ni ')}.`)
  const ctx = p.ctx
  return (
    <div className={GRUPO}>
      <h3 className={TITULO}>Qué la distingue</h3>
      {rasgos.length > 0 ? rasgos.map(([k, v, s]) => (
        <div key={k} className="flex min-h-[44px] items-baseline justify-between gap-3 border-t border-border/60 py-2.5">
          <span className="shrink-0 text-[15px] text-foreground">{k}</span>
          <span className="min-w-0 text-right">
            <Pill tone="info">{v}</Pill>
            <span className="mt-0.5 block break-words text-[13px] leading-[18px] text-muted-foreground">{s}</span>
          </span>
        </div>
      )) : <p className="flex min-h-[44px] items-center border-t border-border/60 py-2.5 text-[15px] text-foreground">Sin rasgo que la distinga</p>}
      {nada.length > 0 && <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">{nada.join(' ')}</p>}
      <div className="mt-3 border-t border-border/60 pt-2.5">
        <p className="flex items-baseline justify-between gap-2 text-[15px] font-semibold text-foreground">
          Cuando se repitió<span className="text-[13px] font-normal text-muted-foreground">{h && h.turnos > 0 ? `${h.turnos} ${h.turnos === 1 ? 'turno anterior' : 'turnos anteriores'}` : ''}</span>
        </p>
        {!h || h.turnos === 0 ? (
          <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">Aún no hay turnos anteriores con historial: se completa con los publicados desde el 10-12.</p>
        ) : (
          <>
            <FilaDato k="Su grupo por esta causa" v={`${h.turnosCon} de ${h.turnos} ${h.turnos === 1 ? 'turno' : 'turnos'}`} nota={[`${milesPunto(h.grupoP0)} ${h.grupoP0 === 1 ? 'pieza' : 'piezas'}`, h.lotes > 0 ? `${h.lotes} ${h.lotes === 1 ? 'lote' : 'lotes'}` : ''].filter(Boolean).join(' · ')} />
            {h.grupoP0 > 0 && (
              <FilaDato k="Cerca de una detención" v={pctTxt(h.repDet / h.grupoP0)}
                nota={`su grupo, ${h.grupoN > 0 ? pctTxt(h.grupoDet / h.grupoN) : 'sin dato'}${detencionAsociada(h) ? `: ${Math.round((h.repDet / h.grupoP0) / (h.grupoDet / h.grupoN))} veces más` : ''}`} />
            )}
            {h.conDetalle > 0 && <FilaDato k="En racha" v={`${milesPunto(h.enRacha)} de ${milesPunto(h.conDetalle)}`} nota="patrón, sin tasa" />}
            <p className="mt-2 rounded-ctl px-3 py-2.5 text-[15px] text-foreground" style={{ background: 'color-mix(in srgb, var(--v2-acento) 14%, transparent)' }}>Conjetura: {textoConjetura(h, p.det)}</p>
          </>
        )}
      </div>
      {ctx && <ContextoNoLeida p={p} ctx={ctx} />}
      <p className="mt-2 text-[13px] leading-[18px] text-muted-foreground">«Asociado a» no es causa.</p>
    </div>
  )
}

/** Vecinas y peso en el rango de una no leída: lo que se pregunta en planta; el estudio del 09-12 no halló asociación. */
function ContextoNoLeida({ p, ctx }: { p: PiezaP0Publicada; ctx: NonNullable<PiezaP0Publicada['ctx']> }) {
  const vec = (v: typeof ctx.ant, lado: string) => (v ? { v: `${v.g ? kgDe(v.g) : 'sin peso'} · ${v.gate === 0 ? 'también P0' : `Gate ${v.gate}`}`, nota: v.s === 0 ? 'mismo segundo' : `${v.s} s ${lado}` } : { v: null, nota: undefined })
  const a = vec(ctx.ant, 'antes')
  const s = vec(ctx.sig, 'después')
  const gates = (p.destino ?? []).map((g) => g.gate)
  const pos = ctx.lo > 0 && p.g != null ? Math.min(100, Math.max(0, Math.round(((p.g - ctx.lo) / (ctx.hi - ctx.lo)) * 100))) : null
  return (
    <div className="mt-3 border-t border-border/60 pt-2.5">
      <p className="text-[13px] leading-[18px] text-muted-foreground">Contexto · el estudio no halló asociación</p>
      <FilaDato k="Anterior" v={a.v} nota={a.nota} />
      <FilaDato k="Siguiente" v={s.v} nota={s.nota} />
      {pos != null && (
        <div className="border-t border-border/60 py-2.5">
          <span className="text-[15px] text-foreground">Su peso en el rango</span>
          <div className="relative my-2 h-1.5 rounded-full bg-[var(--v2-reja)]" role="img" aria-label={`${pos} % del rango`}>
            <i className="absolute -top-1 h-3.5 w-3.5 -translate-x-1/2 rounded-full border-2 border-card" style={{ left: `${pos}%`, background: 'var(--v2-acento)' }} />
          </div>
          <div className="flex justify-between text-[13px] tabular-nums text-muted-foreground"><span>{kgDe(ctx.lo)}</span><span>{kgDe(ctx.hi)}</span></div>
          <p className="text-[13px] leading-[18px] text-muted-foreground">{pos} % del rango de {gates.length === 1 ? 'la Gate' : 'las Gates'} {yLista(gates)}</p>
        </div>
      )}
    </div>
  )
}

/** Un minuto de un motivo o detalle: cuántas de las piezas que pasaron fueron a P0, su reparto por causa y cada pieza. */
function VistaMinuto({ c, clave, m }: { c: Ctx; clave: string; m: number }) {
  const { d, min, ir } = c
  const n = cuentaDe(d, clave, m, m)
  const pasaron = min ? min.n[m - min.t0Min] : undefined
  const partes = minutosDe(d, clave, m, m)[0]?.partes ?? []
  const piezas = piezasDe(d, clave, m)
  const faltan = piezas ? n - piezas.reduce((s, p) => s + p.n, 0) : 0
  return (
    <>
      <div className={GRUPO}>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <b className="text-[34px] font-semibold leading-tight tabular-nums text-foreground">{milesPunto(n)}</b>
          <small className="text-[15px] font-normal tabular-nums text-muted-foreground">pz</small>
        </p>
        {pasaron != null && <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">de {milesPunto(pasaron)} piezas que pasaron en ese minuto</p>}
      </div>
      <div className={GRUPO}>
        <h3 className={TITULO}>En este minuto</h3>
        {(partes.length > 0 ? partes : [{ r: nombreDe(clave), n }]).map((p) => <FilaP0 key={p.r} k={p.r} v={`${milesPunto(p.n)} pz`} />)}
      </div>
      <div className={GRUPO}>
        <h3 className={TITULO}>Piezas</h3>
        {piezas == null
          ? <p className="text-[13px] leading-[18px] text-muted-foreground">Este turno se publicó sin el detalle por pieza.</p>
          : piezas.map((p) => (
            <FilaP0
              key={`${p.seg}-${p.ord}`}
              k={<span className="block truncate"><span className="font-semibold">{p.hhmmss}</span> · {nombreDe(p.cod)}</span>}
              nota={notaPieza(p) || undefined}
              v={p.g != null ? kgDe(p.g) : <span className="font-normal text-muted-foreground">sin peso</span>}
              onIr={() => ir(idPieza(clave, p.seg, p.ord))}
            />
          ))}
        {piezas != null && faltan > 0 && (
          <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
            {milesPunto(faltan)} pz sin detalle: el turno pasó el tope de {milesPunto(TOPE_PIEZAS_P0)} piezas de P0 publicadas y se guardaron las más recientes.
          </p>
        )}
      </div>
    </>
  )
}

/** Turno, tramo u horas elegidas: el rango que vale (`rg`), sus minutos (`lim`, null si no hay minutos o la hora está mal) y el error. */
interface RangoHoja { ultimo: number; libre: boolean; rg: number; error: string | null; lim: [number, number] | null }
function rangoDeHoja(d: P0Grader, min: GraderMinutos | null, rango: number, desde: string, hasta: string): RangoHoja {
  const ultimo = d.tramos.length - 1
  const libre = min != null && d.ev != null
  // Un tramo que ya no existe vuelve al turno; «Otras horas» sin minutos (sin `ev`) también.
  const rg = (rango >= 0 && rango > ultimo) || (rango === LIBRE && !libre) ? TURNO : rango
  const ini = rg === LIBRE && min ? minutoDelTurno(desde, min) : null
  const fin = rg === LIBRE && min ? (hasta ? minutoDelTurno(hasta, min) : min.t0Min + min.n.length - 1) : null
  const error = rg !== LIBRE ? null : ini == null || fin == null ? 'Elige horas dentro del turno.' : fin < ini ? '«Hasta» va después de «Desde».' : null
  const lim: [number, number] | null = !min || !libre ? null : rg === LIBRE ? (ini != null && fin != null && !error ? [ini, fin] : null) : limitesDe(d, min, rg === TURNO ? null : rg)
  return { ultimo, libre, rg, error, lim }
}

/** Lo que cambia el tiempo de la hoja; lo que no se nombra queda igual. */
type CambioHoja = Partial<{ rango: number; desde: string; hasta: string }>

interface HojaProps {
  d: P0Grader
  min: GraderMinutos | null
  cerrado: boolean
  diezMin?: ReactNode
  rango: number
  desde: string
  hasta: string
  cambiar: (c: CambioHoja) => void
  /** Ya recortada a lo que cabe en el rango (`pilaVigente`). */
  pila: string[]
  setPila: (p: string[]) => void
  hist: TurnoHist[]
  turnoId: string
}

/** La hoja del P0 con tramos: arriba el tiempo (turno, tramos u horas elegidas) y debajo la raíz o la vista del camino en `pila`. */
function HojaGrader({ d, min, cerrado, diezMin, rango, desde, hasta, cambiar, pila, setPila, hist, turnoId }: HojaProps) {
  const { ultimo, libre, rg, error, lim } = rangoDeHoja(d, min, rango, desde, hasta)
  const setRango = (r: number) => cambiar({ rango: r })
  const x = rg === LIBRE ? (lim && min ? p0DeRango(d, min, lim[0], lim[1]) : null) : p0DeTramo(d, rg === TURNO ? null : rg)
  const total = x ? x.motivos.reduce((s, m) => s + m.n, 0) : 0
  const id = pila[pila.length - 1]
  const v = id != null ? vistaDe(id) : null
  const rangoTxt = rg === LIBRE ? `${desde} a ${hasta || 'lo último leído'}` : rg === TURNO ? 'turno completo' : `${d.tramos[rg]?.d ?? ''} a ${d.tramos[rg]?.h ?? ''}`
  const ir = (q: string) => setPila([...pila, q])
  const anterior = pila.length > 1 ? tituloDe(pila[pila.length - 2] ?? '') : 'Detalle de P0'
  const segmentos = [
    { value: 'turno', label: 'Turno' },
    ...d.tramos.map((t, i) => ({ t, i })).slice(-3).map(({ t, i }) => ({ value: String(i), label: i === ultimo && !cerrado ? `Desde ${t.d}` : `${t.d} a ${t.h}` })),
  ]
  const valor = rg === TURNO ? 'turno' : rg === LIBRE ? 'libre' : String(rg)
  const ctx: Ctx | null = x ? { d, x, total, ir, rg, ultimo, min, libre, lim, rangoTxt, hist, turnoId } : null
  return (
    <>
      {id != null && (
        <button type="button" onClick={() => setPila(pila.slice(0, -1))} className="-mt-2 flex min-h-[44px] flex-none items-center gap-1 text-[16px] text-primary">
          <ChevronLeft className="h-5 w-5" aria-hidden /> {anterior}
        </button>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {ultimo > 0 && (
          <SegmentedControl value={valor} onChange={(v) => setRango(v === 'turno' ? TURNO : Number(v))} segments={segmentos} ariaLabel="Tramo del P0" className="min-w-[280px] flex-1" />
        )}
        {libre && (
          <button
            type="button"
            aria-pressed={rg === LIBRE}
            onClick={() => cambiar(rg === LIBRE ? { rango: TURNO } : { rango: LIBRE, desde: desde || (d.tramos[ultimo]?.d ?? '') })}
            className="flex min-h-[44px] flex-none items-center gap-1 text-[15px] font-medium text-primary"
          >
            <Clock3 className="h-4 w-4" aria-hidden />Otras horas
          </button>
        )}
      </div>
      {rg === LIBRE && (
        <div className="grid grid-cols-2 gap-2">
          {([['Desde', desde, 'desde'], ['Hasta', hasta, 'hasta']] as const).map(([t, valor, campo]) => (
            <label key={t} className="min-w-0 text-[13px] leading-[18px] text-muted-foreground">{t}
              <input type="time" value={valor} onChange={(ev) => cambiar({ [campo]: ev.target.value })} className="mt-0.5 block min-h-[44px] w-full min-w-0 rounded-ctl bg-[var(--v2-reja)] px-2 text-[15px] text-foreground" />
            </label>
          ))}
          <p className="col-span-2 text-[13px] leading-[18px] text-muted-foreground" style={error ? { color: 'var(--v2-mal-texto)' } : undefined}>
            {error ?? (hasta ? 'Los dos minutos se cuentan.' : 'Sin «Hasta», cuenta hasta lo último leído.')}
          </p>
        </div>
      )}
      {ctx && (v == null ? <Raiz c={ctx} diezMin={diezMin} />
        : v.tipo === 'hora' ? <VistaHora c={ctx} clave={v.clave} k={v.k} />
        : v.tipo === 'minuto' ? <VistaMinuto c={ctx} clave={v.clave} m={v.m} />
        : v.tipo === 'pieza' ? <VistaPieza c={ctx} seg={v.seg} ord={v.ord} />
        : <Vista c={ctx} id={v.clave} />)}
    </>
  )
}

/** Sin el P0 con tramos: el seteo, la fotocélula y lo sin clasificar, como antes. */
function P0DelTurno({ p0 }: { p0: P0Turno }) {
  const sinClasificar = p0.g0 - p0.seteoPz - p0.mantencionPz
  return (
    <>
      <Dato k="Seteo" v={milesPunto(p0.seteoPz)} />
      <Dato k="Fotocélula" v={milesPunto(p0.mantencionPz)} />
      {sinClasificar > 0 && <Dato k="Sin clasificar" v={milesPunto(sinClasificar)} />}
    </>
  )
}

/** El botón de la subtarjeta P0 y su hoja (Orel, 07-12): en el inicio queda solo el resumen. Exportado para su test. */
export function DetalleP0({ p0, cerrado = false, diezMin }: { p0: P0Turno | null; cerrado?: boolean; diezMin?: ReactNode }) {
  const [abierta, setAbierta] = useState(false)
  // El estado de la hoja vive aquí: al cerrarla vuelve a la raíz y al turno (Orel, 09-12).
  const [rango, setRango] = useState<number>(TURNO)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [crudaPila, setPila] = useState<string[]>([])
  if (!p0 && !diezMin) return null
  const d = p0?.p0Grader
  const min = p0?.min ?? null
  // La pila que se ve: una hora o un minuto fuera del rango elegido vuelve a la vista del motivo. Título, «‹» e `ir` usan esta.
  const pila = d ? pilaVigente(crudaPila, rangoDeHoja(d, min, rango, desde, hasta).lim, d) : crudaPila
  const cambiar = (c: CambioHoja) => {
    const r = c.rango ?? rango
    const de = c.desde ?? desde
    const ha = c.hasta ?? hasta
    setRango(r)
    setDesde(de)
    setHasta(ha)
    if (d) setPila(pilaVigente(pila, rangoDeHoja(d, min, r, de, ha).lim, d))
  }
  const cerrar = () => { setAbierta(false); setPila([]); setRango(TURNO) }
  const titulo = pila.length > 0 ? tituloDe(pila[pila.length - 1] ?? '') : 'Detalle de P0'
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="Ver detalle de P0" onClick={() => setAbierta(true)} className="-mb-2 mt-1 flex min-h-[44px] w-full items-center justify-between border-t border-border text-[15px] font-medium text-primary">
        Ver detalle<ChevronRight className="h-4 w-4" aria-hidden />
      </button>
      <Sheet open={abierta} onClose={cerrar} title={titulo} surface="grouped" presentacionPC="compacta">
        <div className="v2-vars v2-piel space-y-3 pb-4 text-[15px] leading-5 tabular-nums text-muted-foreground">
          {p0 && d && (
            <HojaGrader d={d} min={min} cerrado={cerrado} diezMin={diezMin} rango={rango} desde={desde} hasta={hasta} cambiar={cambiar} pila={pila} setPila={setPila} hist={p0.historial ?? []} turnoId={p0.historialId ?? ''} />
          )}
          {p0 && !d && (
            <div className={GRUPO}>
              <h3 className={cn(ROTULO, 'mb-2')}>Por motivo</h3>
              <Dato k="Turno" v={textoTurno(p0)} />
              <P0DelTurno p0={p0} />
            </div>
          )}
          {!d && diezMin && <div className={GRUPO}>{diezMin}</div>}
        </div>
      </Sheet>
    </>
  )
}
/** El P0 partido como la pantalla del Grader (Orel, 07-12): sus cuatro motivos con dos decimales, del tramo que esa pantalla cuenta. */
function SubP0({ p0, diez, nota, detalle }: { p0: P0Turno | null; diez?: { pct: number | null; n: number; total: number } | null; nota?: string; detalle: ReactNode }) {
  const d = p0?.p0Grader
  if (!d || d.tramos.length === 0) {
    return (
      <Sub titulo="P0" nota={nota}>
        <p className={CIFRA}>{diez ? (diez.pct == null ? '—' : `${coma1(diez.pct)} %`) : p0?.p0Pct == null ? '—' : `${coma1(p0.p0Pct)} %`}</p>
        {diez && <p>{milesPunto(diez.n)} de {milesPunto(diez.total)} pz</p>}
        {p0 && <Dato k="Turno" v={textoTurno(p0)} />}
        {detalle}
      </Sub>
    )
  }
  // El turno completo (Orel, 09-12): la cabecera dice «turno»; el detalle por tramo está en la hoja.
  const x = p0DeTramo(d, null)
  const n = x.motivos.reduce((s, m) => s + m.n, 0)
  const pct = (q: number) => (x.pz > 0 ? `${coma2((q / x.pz) * 100)} %` : '—')
  return (
    <Sub titulo="P0" nota="turno">
      <p className="flex flex-wrap items-baseline justify-between gap-x-2"><b className={CIFRA}>{pct(n)}</b><span>{milesPunto(n)} de {milesPunto(x.pz)} pz</span></p>
      {x.motivos.map((m) => (m.n > 0
        ? <Dato key={m.r} k={m.r} v={pct(m.n)} nota={` · ${milesPunto(m.n)}`} />
        : <p key={m.r} className="flex flex-wrap justify-between gap-x-2 py-0.5"><span>{m.r}</span><span>0</span></p>
      ))}
      <Dato k="Kilos a gates" v={milesPunto(x.kg)} />
      {diez && <Dato k={nota ? nota[0]!.toUpperCase() + nota.slice(1) : ''} v={diez.pct == null ? '—' : `${coma1(diez.pct)} %`} />}
      {detalle}
    </Sub>
  )
}
const CIFRA = 'text-[22px] font-semibold leading-7 text-foreground'
const textoTurno = (p0: P0Turno) => `${milesPunto(p0.g0)}${p0.p0Pct == null ? '' : ` · ${coma1(p0.p0Pct)} %`}`

function SubLotes({ pub }: { pub: GatesPublico }) {
  const lotes = lotesLeidos(pub)
  const uno = lotes[0]
  if (!uno) return null
  return lotes.length === 1 ? (
    <Sub titulo={`Lote ${uno.lote || 'sin nombre'}`}>
      <Dato k="Piezas" v={milesPunto(uno.piezas)} />
      <Dato k="A gates" v={milesPunto(uno.piezas - uno.p0)} />
      <Dato k="A P0" v={p0DeLote(uno)} />
    </Sub>
  ) : (
    <Sub titulo="Lotes" nota="piezas y P0">
      {lotes.slice(0, 3).map((l) => <Dato key={l.lote} k={l.lote || 'sin nombre'} v={milesPunto(l.piezas)} nota={` · P0 ${p0DeLote(l)}`} />)}
    </Sub>
  )
}

/** Con el turno cerrado (Orel, 07-12): los totales finales, quietos, hasta que empiece el turno siguiente. */
function GatesCierre({ a, p0 }: { a: GatesAbierto; p0: P0Turno | null }) {
  const una = useModoPantalla().alcance === 'todo'
  const gates = a.pub.g.slice(1)
  const mayor = Math.max(1, ...gates.map((q) => q.tot))
  return (
    <div role="region" data-gates="" className={cn('grid min-w-0 tabular-nums', una ? 'gates-una' : 'gap-3 xl:grid-cols-[minmax(0,1fr)_300px]')} aria-label="Gates y P0 del turno cerrado">
      <div className="v2-tarjeta min-w-0 rounded-card px-2.5 py-3.5 lg:px-5 lg:py-4">
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
          <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates</h3>
          <p>Turno cerrado</p>
          <p className="ml-auto">{milesPunto(gates.reduce((t, q) => t + q.tot, 0))} pz a gates</p>
        </div>
        <ul className={cn('grid grid-cols-6 gap-x-1.5 gap-y-3 lg:grid-cols-12 lg:gap-x-2', una ? 'mt-1' : 'mt-3')}>
          {gates.map((q, i) => (
            <li key={i} className={cn('min-w-0 text-center text-[11px] leading-[14px] lg:text-[13px] lg:leading-[18px]', q.tot ? 'text-foreground' : 'text-muted-foreground')}>
              <p className="text-[13px] font-semibold leading-[18px] lg:text-[15px]"><span className="sr-only">Gate {i + 1}</span><span aria-hidden>G{i + 1}</span></p>
              <div className={cn('relative my-1 h-20 overflow-hidden rounded-[10px]', una ? 'lg:h-16' : 'lg:h-28')} style={{ background: 'var(--v2-reja)' }} aria-hidden>
                <div className="absolute inset-x-0 bottom-0 h-full origin-bottom" style={{ background: 'var(--v2-acento)', opacity: 0.6, transform: `scaleY(${q.tot / mayor})` }} />
              </div>
              <p className="font-semibold">{milesPunto(q.tot)}</p>
              {q.cal && (
                <p className="whitespace-nowrap text-muted-foreground">{calibreCorto(q.cal)} lb<br />{calidadLarga(q.q)}</p>
              )}
            </li>
          ))}
        </ul>
        <p className={una ? 'sr-only' : 'mt-2 text-[13px] leading-[18px] text-muted-foreground'}>Piezas del turno por gate, con el último calibre y calidad de cada una.</p>
      </div>
      <div className={cn('grid min-w-0', una ? 'gates-lado' : 'content-start gap-3 sm:grid-cols-2 xl:grid-cols-1')}>
        {p0 && (
          <SubP0 p0={p0} nota="turno" detalle={<DetalleP0 p0={p0} cerrado />} />
        )}
        <SubLotes pub={a.pub} />
      </div>
    </div>
  )
}

interface Props { gates: GatesPublico | null; turno: string; p0: P0Turno | null }
/** Los turnos del historial del documento (`history`), de donde salen las conjeturas de la ficha. */
export type HistoriaMonitor = ReadonlyArray<{ shiftDocId?: string; live?: { grader?: { p0Grader?: P0Grader | null } | null } | null }>

export default function GatesP0({ cerrado, historia, ...resto }: Props & { cerrado: boolean; historia?: HistoriaMonitor }) {
  // Solo en `vite dev` con `?p0local=1`: el P0 del JSON local (`scripts/exportar-p0-local.cjs`). En el build es el mismo `p0`.
  const local = useP0Local(resto.p0, resto.turno)
  const historial = useMemo(() => [
    turnoHistDe(resto.turno, local?.p0Grader),
    ...(local?.historialLocal ?? (historia ?? []).map((h) => ({ shiftDocId: h.shiftDocId ?? '', p0Grader: h.live?.grader?.p0Grader ?? null })))
      .filter((h) => h.shiftDocId && h.shiftDocId !== resto.turno).map((h) => turnoHistDe(h.shiftDocId, h.p0Grader)),
  ], [resto.turno, local, historia])
  const p = { ...resto, p0: local ? { ...local, historial, historialId: resto.turno } : null }
  const a = useMemo(() => (cerrado ? abrirGates(p.gates) : null), [cerrado, p.gates])
  if (!cerrado) return <GatesEnVivo {...p} />
  return a ? <GatesCierre a={a} p0={p.p0} /> : null
}

function GatesEnVivo({ gates, turno, p0 }: Props) {
  const a = useGatesAcumuladas(gates, turno)
  const rep = useReproduccion()
  const reloj = rep?.activa ? rep.reloj : null
  const sistemaReducido = useSistemaReducido()
  const conMovimiento = useMovimientoPedido()
  const reducido = useMovimientoReducido()
  const modo = useModoPantalla()
  const una = modo.alcance === 'todo'
  const talle = !una ? 'normal' : modo.apretado ? 'apretada' : 'una'
  const seccion = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const gris = useRef<HTMLParagraphElement>(null)
  const [vista, setVista] = useState<Vista | null>(null)
  const [pc, setPc] = useState(false)
  const [lugarAviso, setLugarAviso] = useState<HTMLElement | null>(null)
  // En cada paso: el lugar vive en otra parte del monitor y puede rehacerse.
  useEffect(() => { setLugarAviso(document.getElementById('aviso-gates')) }, [vista])

  useEffect(() => {
    if (!a) { setVista(null); return }
    let visible = true // hasta que el observador diga lo contrario: nunca parte en blanco
    let estado: EstadoGates | null = null
    let colores: ColoresGates | null = null
    let lleno: number[] | null = null
    let atrasada = false
    const instante = (c: CuadroReloj | null) => instanteGates(c ? tDelCuadro(c) : null, a.leidoMs)

    const pintar = (tMs: number, quieta: boolean) => {
      const cv = lienzo.current
      const x = cv?.getContext('2d')
      if (!cv || !x || !estado || !colores) return
      const w = cv.clientWidth
      if (!w) return
      const cinta = !reducido && !atrasada
      const h = altoGates(w, cinta, filasTotales(estado, soloFilaTurno(w, talle)).length, talle)
      const d = Math.max(1, window.devicePixelRatio || 1)
      if (cv.style.height !== `${h}px`) cv.style.height = `${h}px`
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d)
        cv.height = Math.round(h * d)
      }
      x.setTransform(d, 0, 0, d, 0, 0)
      x.clearRect(0, 0, w, h)
      const mueve = !reducido && !quieta
      lleno = suavizarGates(lleno, estado, mueve ? SUAVE : 1)
      dibujarGates(x, w, a, estado, tMs, colores, { talle, caida: mueve && cinta, cinta, lleno, ahora: atrasada ? hhmm(tMs) : 'ahora', atrasada })
    }
    /** Cifras, textos y un dibujo. */
    const paso = () => {
      if (document.hidden) return
      const { tMs, quieta } = instante(reloj ? reloj.cuadro() : null)
      estado = estadoGates(a, tMs)
      const ahora = aWallClockMs(new Date().toISOString())
      const edadS = ahora == null ? 0 : Math.max(0, (ahora - tMs) / 1000)
      atrasada = gatesAtrasadas(edadS)
      setVista({ e: estado, quieta, edadS })
      if (!visible) return
      setPc(esAnchoPc(lienzo.current?.clientWidth ?? 0, una))
      if (lienzo.current && gris.current) {
        const cs = getComputedStyle(lienzo.current)
        const v = (k: string) => cs.getPropertyValue(k).trim()
        colores = { texto: cs.color, gris: getComputedStyle(gris.current).color, reja: v('--v2-reja'), acento: v('--v2-acento'), atento: v('--v2-atento'), mal: v('--v2-mal-texto') }
      }
      pintar(tMs, quieta)
    }
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([x]) => { visible = !!x?.isIntersecting; paso() }, { rootMargin: '80px' })
    if (seccion.current) io?.observe(seccion.current)
    const timer = window.setInterval(paso, reducido ? 2000 : 1000)
    document.addEventListener('visibilitychange', paso)
    window.addEventListener('resize', paso)
    let pintado = NaN
    const baja = reloj && !reducido ? reloj.alCuadro((c) => {
      if (!visible || document.hidden) return
      const { tMs, quieta } = instante(c)
      if (tMs === pintado) return
      pintado = tMs
      pintar(tMs, quieta)
    }) : null
    paso()
    return () => {
      io?.disconnect()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', paso)
      window.removeEventListener('resize', paso)
      baja?.()
    }
  }, [a, reloj, reducido, una, talle])

  if (!a) return null
  const e = vista?.e
  const v = e?.veredicto
  const atrasada = vista != null && gatesAtrasadas(vista.edadS)
  const aviso = !atrasada && v?.nivel ? v : null
  const Icono = aviso?.nivel === 'mal' ? TriangleAlert : CircleAlert
  const colorAviso = aviso?.nivel === 'mal' ? 'var(--v2-mal-texto)' : 'var(--v2-atento-texto)'
  const nota10 = atrasada && e ? `10 min hasta las ${hhmm(e.tMs)}` : 'últimos 10 min'
  const estimado = e?.gates.some((q, g) => g > 0 && q.meta == null && q.bin > 0)
  return (
    <>
      {/* Apretada, las gates están a la vista: el aviso va en su propio título y no ocupa otra fila. */}
      {aviso && lugarAviso && talle !== 'apretada' && createPortal(
        <div
          role="status"
          className="flex min-h-[44px] items-center gap-2 rounded-card px-4 text-[15px] leading-5 lg:px-5"
          style={{ background: `color-mix(in srgb, ${aviso.nivel === 'mal' ? 'var(--v2-mal)' : 'var(--v2-atento)'} 16%, rgb(var(--card)))` }}
        >
          <p className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none" style={{ color: colorAviso }}>
            <Icono className="h-5 w-5 shrink-0" aria-label={aviso.nivel === 'mal' ? 'Alerta' : 'Atención'} />
            <b className="font-semibold tabular-nums">{aviso.titulo}</b>
          </p>
          <p className="hidden min-w-0 flex-1 truncate text-foreground lg:block">{aviso.detalle}</p>
          <button type="button" onClick={() => { if (seccion.current) traerALaVista(seccion.current) }} className="min-h-[44px] shrink-0 pl-2 font-medium text-primary">Ver gates</button>
        </div>,
        lugarAviso,
      )}
      <div role="region" ref={seccion} data-gates="" className={cn('grid min-w-0 tabular-nums', una ? 'gates-una' : 'gap-3 xl:grid-cols-[minmax(0,1fr)_300px]')} aria-label="Gates y P0">
        <div className="v2-tarjeta min-w-0 rounded-card px-2.5 py-3.5 lg:px-5 lg:py-4">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
            <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates</h3>
            {aviso && talle === 'apretada' && (
              <p role="status" className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
                <Icono className="h-4 w-4 shrink-0" style={{ color: colorAviso }} aria-label={aviso.nivel === 'mal' ? 'Alerta' : 'Atención'} />
                <b className="font-semibold" style={{ color: colorAviso }}>{aviso.titulo}</b>
                <span className="min-w-0 truncate text-foreground">{aviso.detalle}</span>
              </p>
            )}
            {!aviso && !atrasada && v && <p className="text-foreground">{v.titulo}</p>}
            <div className="ml-auto flex flex-wrap items-center gap-x-3.5 gap-y-0.5">
              <p ref={gris} className={cn(atrasada && 'rounded-full bg-muted px-2.5 py-[3px] font-medium')}>
                {vista ? (atrasada ? `Datos de las ${hhmm(vista.e.tMs)}, ${haceTexto(vista.edadS)}` : `${vista.quieta ? 'datos hasta las' : 'piezas de las'} ${hhmmss(vista.e.tMs)} · ${haceTexto(vista.edadS)}`) : ' '}
              </p>
              {sistemaReducido && (
                <button
                  type="button"
                  aria-pressed={conMovimiento}
                  onClick={alternarMovimiento}
                  title="Este equipo pide reducir el movimiento. El botón lo activa en todo el monitor y queda guardado en este equipo."
                  className={cn('flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-[15px] font-medium leading-5', talle === 'apretada' ? 'tap-44 min-h-[24px]' : 'min-h-[44px]', conMovimiento ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}
                >
                  {conMovimiento && <Check className="h-4 w-4" aria-hidden />}Con movimiento
                </button>
              )}
            </div>
          </div>
          {aviso && <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground lg:hidden"><b className="font-semibold" style={{ color: colorAviso }}>{aviso.titulo}.</b> {aviso.detalle}</p>}
          <div className={una ? 'h-1' : 'h-2'} aria-hidden />
          <canvas ref={lienzo} className="block w-full text-foreground" style={{ height: altoGates(0, !reducido) }} role="img" aria-label={vista ? descripcion(vista) : 'Gates y P0'} />
          <p className={una ? 'sr-only' : 'mt-1 text-[13px] leading-[18px] text-muted-foreground'}>
            Arriba, piezas desde el último cierre. Línea gris: cierre. Abajo, pz/min, calibre, calidad y total a gates del turno{e && e.lotes.length > 1 ? ' y por lote' : ''}.{estimado ? ` Azul claro: aún no se sabe con cuántas cierra; se llena contra ${BIN_SUPUESTO}.` : ''}{pc ? '' : ' P, Premium; I, Industrial.'}
          </p>
        </div>
        <div className={cn('grid min-w-0', una ? 'gates-lado' : 'content-start gap-3 sm:grid-cols-2 xl:grid-cols-1')}>
          <SubP0 p0={p0} diez={e?.p0 ?? null} nota={nota10} detalle={<DetalleP0 p0={p0} diezMin={e && e.causas.length > 0 && (
              <>
                <h3 className={cn(ROTULO, 'mb-1')}>{atrasada ? `Los ${nota10}` : 'Últimos 10 min'}</h3>
                <ul aria-label="Causas de P0 en 10 minutos">
                  {e.causas.slice(0, 4).map((c) => (
                    <li key={`${c.dueno}${c.rotulo}`} className="flex items-baseline gap-1.5 py-0.5">
                      <i className={cn('inline-block h-2 w-2 shrink-0', c.dueno === 'mantencion' ? 'rounded-[2px]' : 'rounded-full')} style={{ background: COLOR_DUENO[c.dueno] }} title={DUENO[c.dueno]} aria-label={DUENO[c.dueno]} role="img" />
                      <span className="min-w-0 flex-1">{c.rotulo}</span><b className="font-semibold text-foreground">{c.n}</b>
                    </li>
                  ))}
                </ul>
              </>
            )} />} />
          <div className={cn('min-w-0', una ? 'space-y-[var(--una-aire)]' : 'contents')}>
          <Sub titulo="Próximos cierres">
            {!atrasada && e && e.prox.length > 0
              ? e.prox.slice(0, 3).map((p) => <Dato key={p.g} k={`G${p.g}`} v={p.min < 1 ? 'menos de 1 min' : `~${Math.round(p.min)} min`} />)
              : <p>Sin estimación</p>}
          </Sub>
          <SubLotes pub={a.pub} />
          </div>
        </div>
      </div>
    </>
  )
}
