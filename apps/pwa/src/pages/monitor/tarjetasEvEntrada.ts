/** La entrada de `TarjetasEviscerado` y su armado desde el `live` del doc público (aparte: un .tsx solo exporta componentes). */
import type { ReactNode } from 'react'
import type { GraderMinutos, SerieBaader, StopEvent, TurnoStat } from './tarjetasEvDatos'

export interface EntradaTarjetasEv {
  dateKey: string
  shiftId: string
  iniMs: number
  finMs: number
  /** Fin de las piezas (fin real si cerró; si no, ahora). */
  finPiezasMs: number
  cerrado: boolean
  baader: number
  maquinas: Array<{ id: string; name: string; pieces: number }>
  andandoMin: number
  meta: number | null
  grader: { piezas: number; g0: number; mantencionPz: number; seteoPz: number; piezasSalida: number; kgSalida: number; pesoMedioKg: number | null; p0Pct: number | null; lote: string | null; min?: GraderMinutos | null; calibres?: Array<{ calibre: string; pct: number }>; otrosPct?: number } | null
  serie: SerieBaader | null
  stopEvents: StopEvent[]
  stopReasons: string[]
  stopMachines: string[]
  shiftStats: TurnoStat[]
  mantencion: Array<{ nombre: string; disp: number | null; fallas: number }> | null
  /** Editor de la meta (solo admin y turno vigente); null = solo lectura. */
  editorMeta?: ReactNode
  /** La planta del doc (`plantSlug`): parámetros y calibración de las causas de las micro. */
  planta?: string | null
  /** La línea del doc (`plantLineId`): con cuál se guarda lo imputado. */
  lineaId?: string | null
  /** Las causas imputadas en el monitor que trae el doc público. */
  imputadas: Array<{ maquinaId: string; desdeMs: number; min: number; causa: string }>
  /** Total de micro del turno con las de 0 s (`microN` de mantención); null sin dato. */
  microTotal?: number | null
  /** Piezas por minuto del último minuto del pulso de Shoplogix; solo en vivo. */
  ahoraCpm?: number | null
}

// ── Desde el documento del monitor ──────────────────────────────────────────

/** Lo que se lee del `live` del doc público (tipado estructural: el tipo del monitor es más ancho). */
interface LiveTarjetas extends VentanaLive {
  shiftPieces?: number | null
  totalPieces?: number | null
  quotaPieces?: number | null
  timeBreakdown?: { producingMin?: number | null } | null
  machines?: Array<{ id: string; name: string; pieces: number }> | null
  stopEvents?: Array<{ r: number; f: string; s: number; m?: number }> | null
  stopReasons?: string[] | null
  stopMachines?: string[] | null
  imputadas?: Array<{ m: number; f: string; s: number; c: string }> | null
  grader?: EntradaTarjetasEv['grader'] | null
  mantencion?: { porMaquina?: Array<{ name: string; dispTecnicaPct: number | null; eventosFalla: number; microN?: number | null }> | null } | null
}

/** Lo que define la ventana del turno en el `live`. */
interface VentanaLive {
  scheduledStart?: string | null
  scheduledEnd?: string | null
  plannedEnd?: string | null
  effectiveEnd?: string | null
  shiftClosed?: boolean | null
  finGrader?: string | null
}

const HORA_MS = 3_600_000

/**
 * La ventana con que el servidor arma el resumen del Grader (`ventanaDeLive` de `functions/graderPublico.js`; mantener iguales): el inicio
 * programado, y `finGrader`; en un turno publicado antes del 07-12, el fin real si cerró, o el planificado, o el programado. Sin fin válido, 13 h. `null` sin inicio.
 */
function ventanaDeLive(live: VentanaLive): { startMs: number; endMs: number } | null {
  const startMs = Date.parse(live.scheduledStart ?? '')
  if (Number.isNaN(startMs)) return null
  const endMs = Date.parse(live.finGrader ?? (live.shiftClosed ? live.effectiveEnd : null) ?? live.plannedEnd ?? live.scheduledEnd ?? '')
  return { startMs, endMs: Number.isNaN(endMs) || endMs <= startMs ? startMs + 13 * HORA_MS : endMs }
}

/**
 * El resumen del Grader solo si es de ESTE turno (07-12): el doc público llegó a traer el del turno anterior (18.036 pz a las 00:11
 * del turno 1). Con el detalle por minuto (v2), su inicio `min.t0Min` debe caer en la ventana del turno (con 2 h de holgura antes,
 * por si el inicio programado se corrió); un resumen v1 sin minutos se acepta tal cual.
 */
export function graderDelTurno<G extends { min?: { t0Min: number } | null }>(g: G | null | undefined, live: VentanaLive): G | null {
  if (!g) return null
  const t0Min = g.min?.t0Min
  const ventana = ventanaDeLive(live)
  if (t0Min == null || !Number.isFinite(t0Min) || !ventana) return g
  const t0 = t0Min * 60_000
  return t0 >= ventana.startMs - 2 * HORA_MS && t0 < ventana.endMs ? g : null
}

/** El Grader más nuevo del turno que se mira: el de la última lectura del PC de planta si es de ese turno y no va detrás del publicado. */
export function graderMasNuevo<G extends { piezas: number }>(publicado: G | null | undefined, vivo: { graderTurno?: string; grader?: G | null } | null | undefined, shiftDocId: string | null | undefined): G | null {
  const v = vivo?.grader && shiftDocId && vivo.graderTurno === shiftDocId ? vivo.grader : null
  return v && v.piezas >= (publicado?.piezas ?? 0) ? v : publicado ?? null
}

/** Arma la entrada de las tarjetas; null si faltan la ventana del turno o las máquinas. */
export function entradaDesdeLive(args: {
  live: LiveTarjetas
  dateKey: string
  shiftId: string
  serie: { desde: string; maquinas: Array<{ id: string; cycles: number[] }> } | null | undefined
  shiftStats: TurnoStat[] | null | undefined
  meta: number | null
  editorMeta?: ReactNode
  planta?: string | null
  ahoraCpm?: number | null
  lineaId?: string | null
}): EntradaTarjetasEv | null {
  const { live } = args
  const iniMs = Date.parse(live.scheduledStart ?? '')
  const finMs = Date.parse(live.scheduledEnd ?? '')
  const maquinas = live.machines ?? []
  if (!Number.isFinite(iniMs) || !Number.isFinite(finMs) || maquinas.length === 0) return null
  const cerrado = Boolean(live.shiftClosed)
  const finReal = Date.parse(live.effectiveEnd ?? '')
  // Fin de las piezas: el real (`effectiveEnd`, la última producción; en vivo avanza con cada refresco) o el programado.
  const finPiezasMs = Number.isFinite(finReal) ? finReal : finMs
  return {
    dateKey: args.dateKey,
    shiftId: args.shiftId,
    iniMs,
    finMs,
    finPiezasMs,
    cerrado,
    // Con la hora extra, igual que el Grader (`finGrader`) y cada máquina: con `shiftPieces`, la hora extra salía como línea manual (07-12).
    baader: live.totalPieces ?? live.shiftPieces ?? maquinas.reduce((s, m) => s + m.pieces, 0),
    maquinas: maquinas.map((m) => ({ id: m.id, name: m.name, pieces: m.pieces })),
    andandoMin: live.timeBreakdown?.producingMin ?? 0,
    meta: args.meta,
    grader: graderDelTurno(live.grader, live),
    serie: args.serie ? { desde: args.serie.desde, maquinas: args.serie.maquinas.map((m) => ({ id: m.id, nombre: maquinas.find((q) => q.id === m.id)?.name ?? m.id, cycles: m.cycles })) } : null,
    stopEvents: (live.stopEvents ?? []).map((e) => ({ r: e.r, f: e.f, s: e.s, m: e.m ?? -1 })),
    stopReasons: live.stopReasons ?? [],
    stopMachines: live.stopMachines ?? maquinas.map((m) => m.id),
    shiftStats: args.shiftStats ?? [],
    mantencion: live.mantencion?.porMaquina?.map((m) => ({ nombre: m.name, disp: m.dispTecnicaPct, fallas: m.eventosFalla })) ?? null,
    editorMeta: args.editorMeta,
    planta: args.planta ?? null,
    ahoraCpm: cerrado ? null : args.ahoraCpm ?? null,
    lineaId: args.lineaId ?? null,
    imputadas: (live.imputadas ?? []).map((i) => ({ maquinaId: live.stopMachines?.[i.m] ?? '', desdeMs: Date.parse(i.f), min: i.s / 60, causa: i.c })),
    microTotal: live.mantencion?.porMaquina && live.mantencion.porMaquina.length > 0 ? live.mantencion.porMaquina.reduce((a, x) => a + (x.microN ?? 0), 0) : null,
  }
}
