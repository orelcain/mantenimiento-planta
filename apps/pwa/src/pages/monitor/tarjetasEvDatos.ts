/**
 * Cifras de las 4 tarjetas del monitor de Eviscerado (aprobadas por Orel el 06-12): Piezas del turno, Ritmo, Resultado del
 * turno y Dónde se fueron las piezas. Cada dato vive en UNA sola tarjeta. Núcleo PURO (sin React), probado contra el turno
 * del sábado 05-12 Turno 2 (`__tests__/fixtureEviscerado0512.json`).
 *
 * Convención de hora: wall-clock-as-UTC (Shoplogix y el espejo del Grader). Todo se agrupa por ms absolutos, así un turno
 * de noche que cruza medianoche no se rompe.
 */

export const MIN_MS = 60_000
export const HORA_MS = 3_600_000
/** Lo que tarda una pieza de la Baader al Grader: el Grader cuenta cada hora de :04 a :04 («hora corregida»). */
export const DESFASE_GRADER_MIN = 4
/** Con menos minutos andando en la hora no se da ritmo de la línea ni de la manual (la hora de colación anduvo 8). */
export const MIN_ANDANDO_HORA = 10

// ── Entradas ────────────────────────────────────────────────────────────────

/** Una detención del doc público (`live.stopEvents`): `r` índice en `stopReasons`, `m` índice de máquina, `s` segundos. */
export interface StopEvent { r: number; f: string; s: number; m: number }

/** Minuto a minuto de las Baader (`seriesMinuto` archivada o `eje.minuto` en vivo). */
export interface SerieBaader {
  desde: string
  maquinas: Array<{ id: string; nombre: string; cycles: number[] }>
}

/** El Grader por minuto desde `t0` (resumen público v2 o armado en el cliente con sesión). */
export interface GraderMinutos {
  /** Minuto del primer índice, en minutos desde 1970 (wall-clock-as-UTC). Número y no ISO: el doc público no lleva horas con segundos. */
  t0Min: number
  /** Piezas (todas las gates), Puerta 0, piezas a gates 1-12 y sus kg en centésimas. */
  n: number[]
  p0: number[]
  g: number[]
  kg: number[]
  /** P0 por Mantención (fotocélula) por minuto; ausente si no se pudo clasificar. */
  pm?: number[]
  /** Cada lote: primer y último minuto (`[desde, hasta)`, índices) y sus totales exactos (kg en centésimas). */
  lotes?: Array<{ lote: string; desde: number; hasta: number; n: number; p0: number; g: number; kg: number }>
}

/** Un turno resumido de `shiftStats` (`porMaquina`: nombre `n` y piezas `p` de cada Baader). */
export interface TurnoStat { dateKey: string; shiftId: string; total: number; producingMin: number; porMaquina?: Array<{ n: string; p: number }> }

// ── Utilidades ──────────────────────────────────────────────────────────────

const suma = (a: readonly number[]) => a.reduce((x, y) => x + y, 0)
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
/** «HH:MM» de un ms wall-clock-as-UTC. */
export function hhmm(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}
export function hhmmss(ms: number): string {
  return `${hhmm(ms)}:${String(new Date(ms).getUTCSeconds()).padStart(2, '0')}`
}

type Intervalo = [number, number]

/** Une intervalos que se tocan (ordena una copia). */
export function unir(iv: readonly Intervalo[]): Intervalo[] {
  const o = [...iv].filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0])
  const out: Intervalo[] = []
  for (const [a, b] of o) {
    const u = out[out.length - 1]
    if (u && a <= u[1]) u[1] = Math.max(u[1], b)
    else out.push([a, b])
  }
  return out
}

/** Intersección de varias listas de intervalos (todas a la vez). */
export function interseccion(listas: readonly Intervalo[][]): Intervalo[] {
  if (listas.length === 0) return []
  let acc = unir(listas[0]!)
  for (const l of listas.slice(1)) {
    const b = unir(l)
    const out: Intervalo[] = []
    let i = 0
    let j = 0
    while (i < acc.length && j < b.length) {
      const lo = Math.max(acc[i]![0], b[j]![0])
      const hi = Math.min(acc[i]![1], b[j]![1])
      if (hi > lo) out.push([lo, hi])
      if (acc[i]![1] < b[j]![1]) i++
      else j++
    }
    acc = out
  }
  return acc
}

const largo = (iv: readonly Intervalo[]) => iv.reduce((s, [a, b]) => s + (b - a), 0)

// ── Dónde se fueron las piezas (minutos) ────────────────────────────────────

/** `programada` = con causa en Shoplogix; `imputada` = en el monitor; `deducida` = por la hora (ver `causasParos.ts`). */
export type TipoParo = 'sinCausa' | 'micro' | 'programada' | 'deducida' | 'imputada'
export const TIPOS_PARO: readonly TipoParo[] = ['deducida', 'imputada', 'programada', 'micro', 'sinCausa']
export type CausaDeducida = 'inicio' | 'colacion' | 'termino'

/** «Detencion» de Shoplogix = sin causa; «Micro Detencion» = micro; el resto con causa anotada = programada u otra causa. */
export function tipoDeCausa(causa: string): TipoParo {
  const c = causa.trim().toLowerCase()
  if (c === 'detencion' || c === 'detención') return 'sinCausa'
  if (c.startsWith('micro')) return 'micro'
  return 'programada'
}

export interface Paro {
  maquina: number
  desdeMs: number
  hastaMs: number
  min: number
  causa: string
  tipo: TipoParo
  /** La detención tal como la tiene Shoplogix, sin recortar ni partir: su inicio es la clave con que se imputa. */
  evDesdeMs: number
  evMin: number
  /** La regla que la explica (aunque después se haya imputado). */
  deducida?: CausaDeducida
  /** Lo imputado en el monitor cuando Shoplogix dice otra cosa (manda Shoplogix). */
  causaMonitor?: string
}

export interface DondeSeFueron {
  iniMs: number
  finMs: number
  paros: Paro[]
  /** Minutos de Baader detenida (suma de las máquinas). */
  totalMin: number
  porTipo: Record<TipoParo, { n: number; min: number }>
  porMaquina: Array<Record<TipoParo, { n: number; min: number }> & { min: number }>
  /** Las Baader detenidas a la vez: con cualquier causa y solo sin causa (tramos y minutos de línea). */
  lineaEntera: { tramos: Intervalo[]; min: number }
  lineaSinCausa: { tramos: Intervalo[]; min: number }
}

const vacio = () => Object.fromEntries(TIPOS_PARO.map((t) => [t, { n: 0, min: 0 }])) as Record<TipoParo, { n: number; min: number }>

/**
 * Los minutos detenidos tal como los registra Shoplogix, recortados a la ventana de su turno (`scheduledStart`–
 * `scheduledEnd`, 07:15–15:00 el 05-12). Las micro que duran 0 s no cuentan (no tienen hora útil).
 */
export function dondeSeFueron(args: { stopEvents: readonly StopEvent[]; stopReasons: readonly string[]; nMaquinas: number; iniMs: number; finMs: number }): DondeSeFueron {
  const { iniMs, finMs, nMaquinas } = args
  const paros: Paro[] = []
  for (const e of args.stopEvents) {
    const a0 = Date.parse(e.f)
    const desdeMs = Math.max(iniMs, a0)
    // Shoplogix corta en el último segundo (14:59:59): un cierre a menos de 1 s del fin de la ventana llega al fin.
    const b0 = a0 + e.s * 1000
    const hastaMs = b0 >= finMs - 1000 ? finMs : b0
    if (!(hastaMs > desdeMs) || e.m < 0 || e.m >= nMaquinas) continue
    const causa = args.stopReasons[e.r] ?? 'Detencion'
    paros.push({ maquina: e.m, desdeMs, hastaMs, min: (hastaMs - desdeMs) / MIN_MS, causa, tipo: tipoDeCausa(causa), evDesdeMs: a0, evMin: e.s / 60 })
  }
  paros.sort((x, y) => x.desdeMs - y.desdeMs || x.maquina - y.maquina)
  return resumirParos(paros, args)
}

/** Los totales de una lista de paros ya ordenada. Un paro partido en dos tramos del mismo tipo cuenta una vez. */
export function resumirParos(paros: Paro[], { nMaquinas, iniMs, finMs }: { nMaquinas: number; iniMs: number; finMs: number }): DondeSeFueron {
  const vistos = new Set<string>()
  const porTipo = vacio()
  const porMaquina = Array.from({ length: nMaquinas }, () => ({ ...vacio(), min: 0 }))
  for (const p of paros) {
    const ev = `${p.maquina}|${p.evDesdeMs}|${p.evMin}|${p.tipo}`
    if (!vistos.has(ev)) {
      vistos.add(ev)
      porTipo[p.tipo].n++
      porMaquina[p.maquina]![p.tipo].n++
    }
    porTipo[p.tipo].min += p.min
    porMaquina[p.maquina]![p.tipo].min += p.min
    porMaquina[p.maquina]!.min += p.min
  }
  const de = (f: (p: Paro) => boolean) => Array.from({ length: nMaquinas }, (_, m) => paros.filter((p) => p.maquina === m && f(p)).map((p): Intervalo => [p.desdeMs, p.hastaMs]))
  const todas = interseccion(de(() => true))
  const sc = interseccion(de((p) => p.tipo === 'sinCausa'))
  return {
    iniMs,
    finMs,
    paros,
    totalMin: suma(paros.map((p) => p.min)),
    porTipo,
    porMaquina,
    lineaEntera: { tramos: todas, min: largo(todas) / MIN_MS },
    lineaSinCausa: { tramos: sc, min: largo(sc) / MIN_MS },
  }
}

// ── Ritmo ───────────────────────────────────────────────────────────────────

export interface Ritmo {
  andandoMin: number
  linea: number | null
  baader: number | null
  manual: number | null
  porMaquina: Array<{ nombre: string; piezas: number; cpm: number | null }>
}

/**
 * La línea manual del turno y las piezas de las Baader que el Grader aún no cuenta. Cerrado: Grader − Baader. En vivo, la misma cifra de
 * «Ritmo en vivo» (`graderEnEje`, 07-12): restar las Baader hasta ahora descontaba piezas que todavía van camino al Grader. Sin el
 * detalle por minuto o sin la serie no se puede alinear: Grader − Baader. Cuadra siempre: Baader + manual − en camino = Grader.
 */
export function manualDelTurno(args: { grader: { piezas: number; min?: GraderMinutos | null } | null; baader: number; serie: SerieBaader | null; iniMs: number; finMs: number; cerrado: boolean }): { manual: number; enCamino: number } | null {
  const { grader: g, baader, serie } = args
  if (!g) return null
  const directo = g.piezas - baader
  const ge = !args.cerrado && serie ? graderEnEje({ grader: g.min, serie, iniMs: args.iniMs, finMs: args.finMs }) : null
  const manual = ge ? Math.max(0, ge.manualFinal, directo) : directo
  return { manual, enCamino: manual - directo }
}

/** Piezas por minuto andando: la línea (Baader + manual), Baader, manual (`manualDelTurno`) y cada Baader, todos sobre los MISMOS minutos andando de la línea (`producingMin`). */
export function ritmoTurno(args: { manual: number | null; baader: number; maquinas: ReadonlyArray<{ name: string; pieces: number }>; andandoMin: number }): Ritmo {
  const m = args.andandoMin
  const r = (n: number) => (m > 0 ? n / m : null)
  return {
    andandoMin: m,
    linea: args.manual != null ? r(args.baader + args.manual) : null,
    baader: r(args.baader),
    manual: args.manual != null ? r(args.manual) : null,
    porMaquina: args.maquinas.map((q) => ({ nombre: q.name, piezas: q.pieces, cpm: r(q.pieces) })),
  }
}

/**
 * «Mejor turno» y «normal» de las Baader en la MISMA base que el ritmo del turno: piezas ÷ minutos andando de los últimos `n`
 * turnos con el mismo nombre (sin el actual). El doc trae `paceBestCpm`/`paceMedianCpm` de reloj, que no se comparan.
 */
export function referenciasRitmo(stats: readonly TurnoStat[], shiftId: string, excluir: string | null, n = 8): { mejor: number; normal: number; turnos: number } | null {
  const r = stats
    .filter((s) => s.shiftId === shiftId && s.dateKey !== excluir && s.producingMin > 0 && s.total > 0)
    .slice(0, n)
    .map((s) => s.total / s.producingMin)
    .sort((a, b) => a - b)
  if (r.length === 0) return null
  const k = Math.floor(r.length / 2)
  const normal = r.length % 2 ? r[k]! : (r[k - 1]! + r[k]!) / 2
  return { mejor: r[r.length - 1]!, normal, turnos: r.length }
}

/** El ritmo del turno contra el último y el promedio de 5 del mismo nombre (base andando). */
export function versusTurnos(stats: readonly TurnoStat[], shiftId: string, excluir: string | null, actual: number | null): { vsUltimo: number | null; vsProm5: number | null } {
  const prev = stats.filter((s) => s.shiftId === shiftId && s.dateKey !== excluir && s.producingMin > 0)
  if (actual == null || prev.length === 0) return { vsUltimo: null, vsProm5: null }
  const cpm = prev.map((s) => s.total / s.producingMin)
  const cinco = cpm.slice(0, 5)
  return { vsUltimo: actual - cpm[0]!, vsProm5: actual - suma(cinco) / cinco.length }
}

/** Lo mismo para una Baader (por nombre): sus piezas ÷ minutos andando de la línea en cada turno. */
export function versusMaquina(stats: readonly TurnoStat[], shiftId: string, excluir: string | null, nombre: string, actual: number | null): { vsUltimo: number | null; vsProm5: number | null } {
  const prev = stats
    .filter((s) => s.shiftId === shiftId && s.dateKey !== excluir && s.producingMin > 0)
    .map((s) => ({ dateKey: s.dateKey, shiftId, producingMin: s.producingMin, total: s.porMaquina?.find((m) => m.n === nombre)?.p ?? NaN }))
    .filter((s) => Number.isFinite(s.total))
  return versusTurnos(prev, shiftId, excluir, actual)
}

// ── Hora a hora (hora corregida) ────────────────────────────────────────────

export interface FilaHora {
  /** Inicio de la hora (ms) y su hora del reloj. */
  ms: number
  h: number
  /** Piezas de cada Baader en la hora y su suma. */
  baader: number[]
  baaderTotal: number
  /** Piezas del Grader de :04 a :04 (null sin Grader por minuto). */
  grader: number | null
  p0: number | null
  p0Mant: number | null
  aGates: number | null
  kg: number | null
  /** Grader − Baader (puede salir negativa en una hora). */
  manual: number | null
  /** Minutos de la hora en que salió al menos una pieza de alguna Baader (los del mockup aprobado: 40, 60, 58… el 05-12). */
  andandoMin: number
}

/** Índice de minuto absoluto de un ms. */
const minAbs = (ms: number) => Math.floor(ms / MIN_MS)

/**
 * Las filas por hora del turno, de la primera a la última hora con minutos de Baader (`desde` de la serie hasta `finMs`).
 * El Grader se cuenta 4 min después (`DESFASE_GRADER_MIN`); la primera y la última hora toman los bordes.
 */
export function horasDelTurno(args: { serie: SerieBaader; finMs: number; grader?: GraderMinutos | null }): FilaHora[] {
  const iniMs = Date.parse(args.serie.desde)
  const finMs = args.finMs
  if (!(finMs > iniMs)) return []
  const h0 = Math.floor(iniMs / HORA_MS)
  const h1 = Math.floor((finMs - 1) / HORA_MS)
  const filas: FilaHora[] = []
  for (let hh = h0; hh <= h1; hh++) {
    const lo = Math.max(iniMs, hh * HORA_MS)
    const hi = Math.min(finMs, (hh + 1) * HORA_MS)
    const baader = args.serie.maquinas.map(() => 0)
    let andando = 0
    for (let ms = lo; ms < hi; ms += MIN_MS) {
      const i = Math.round((ms - iniMs) / MIN_MS)
      let t = 0
      args.serie.maquinas.forEach((m, k) => { const c = m.cycles[i] ?? 0; baader[k]! += c; t += c })
      if (t > 0) andando++
    }
    filas.push({
      ms: hh * HORA_MS,
      h: new Date(hh * HORA_MS).getUTCHours(),
      baader,
      baaderTotal: suma(baader),
      grader: null, p0: null, p0Mant: null, aGates: null, kg: null, manual: null,
      andandoMin: andando,
    })
  }
  const g = args.grader
  if (g && filas.length > 0) {
    for (const f of filas) { f.grader = 0; f.p0 = 0; f.aGates = 0; f.kg = 0; f.p0Mant = g.pm ? 0 : null }
    const t0 = g.t0Min
    for (let i = 0; i < g.n.length; i++) {
      const hh = Math.floor((t0 + i - DESFASE_GRADER_MIN) * MIN_MS / HORA_MS)
      const f = filas[clamp(hh - h0, 0, filas.length - 1)]!
      f.grader! += g.n[i] ?? 0
      f.p0! += g.p0[i] ?? 0
      f.aGates! += g.g[i] ?? 0
      f.kg! += (g.kg[i] ?? 0) / 100
      if (g.pm && f.p0Mant != null) f.p0Mant += g.pm[i] ?? 0
    }
    for (const f of filas) f.manual = f.grader! - f.baaderTotal
  }
  return filas
}

/** Ritmo de una fila: pz/min andando de cada Baader, de la manual y de la línea (estos dos, solo con ≥ `MIN_ANDANDO_HORA`). */
export function ritmoDeHora(f: FilaHora): { maquinas: Array<number | null>; baader: number | null; manual: number | null; linea: number | null } {
  const m = f.andandoMin
  const r = (n: number) => (m > 0 ? n / m : null)
  const corta = m < MIN_ANDANDO_HORA
  return {
    maquinas: f.baader.map(r),
    baader: r(f.baaderTotal),
    manual: corta || f.manual == null ? null : r(f.manual),
    linea: corta || f.grader == null ? null : r(f.grader),
  }
}

// ── Resultado del turno ─────────────────────────────────────────────────────

/** El minuto (ms) en que la suma de las Baader llegó a la meta; null si no llegó. */
export function horaMetaCumplida(serie: SerieBaader, meta: number, finMs?: number): number | null {
  if (!(meta > 0)) return null
  const iniMs = Date.parse(serie.desde)
  const n = Math.max(0, ...serie.maquinas.map((m) => m.cycles.length))
  let acc = 0
  for (let i = 0; i < n; i++) {
    const ms = iniMs + i * MIN_MS
    if (finMs != null && ms >= finMs) break
    acc += suma(serie.maquinas.map((m) => m.cycles[i] ?? 0))
    if (acc >= meta) return ms
  }
  return null
}

export interface OtroTurno { dateKey: string; total: number; llego: boolean; actual: boolean }

/** Este turno y los `n` anteriores con el mismo nombre (más antiguo primero), contra la meta, con el lugar y el promedio. */
export function contraOtrosTurnos(stats: readonly TurnoStat[], shiftId: string, actual: { dateKey: string; total: number }, meta: number | null, n = 10): { barras: OtroTurno[]; lugar: number; de: number; promedio: number | null; llegaron: number; mejor: TurnoStat | null } {
  const prev = stats.filter((s) => s.shiftId === shiftId && s.dateKey !== actual.dateKey && s.total > 0).slice(0, n)
  const llega = (t: number) => meta != null && meta > 0 && t >= meta
  const barras: OtroTurno[] = [...prev].reverse().map((s) => ({ dateKey: s.dateKey, total: s.total, llego: llega(s.total), actual: false }))
  barras.push({ dateKey: actual.dateKey, total: actual.total, llego: llega(actual.total), actual: true })
  const lugar = 1 + prev.filter((s) => s.total > actual.total).length
  const mejor = prev.reduce<TurnoStat | null>((b, s) => (!b || s.total > b.total ? s : b), null)
  return { barras, lugar, de: prev.length + 1, promedio: prev.length ? suma(prev.map((s) => s.total)) / prev.length : null, llegaron: prev.filter((s) => llega(s.total)).length, mejor }
}

// ── Grader por minuto (desde piezas) ────────────────────────────────────────

/** Una pieza mínima del espejo para agregar (la `PiezaEspejo` cumple). */
export interface PiezaMin { ts: string; cantidad: number; gate: number; pesoKg: number | null; lote: string }

/** Agrega piezas del espejo por minuto en `[iniMs, finMs)`; `mantTs` = marcas de tiempo de las P0 de Mantención. */
export function graderPorMinuto(piezas: readonly PiezaMin[], iniMs: number, finMs: number, mant?: ReadonlyArray<{ ts: string; cantidad: number }>): GraderMinutos | null {
  const t0 = minAbs(iniMs) * MIN_MS
  const N = Math.ceil((finMs - t0) / MIN_MS)
  if (!(finMs > iniMs) || !(N > 0)) return null
  const z = () => new Array<number>(N).fill(0)
  const out: GraderMinutos = { t0Min: t0 / MIN_MS, n: z(), p0: z(), g: z(), kg: z(), lotes: [] }
  if (mant) out.pm = z()
  const lotes = new Map<string, NonNullable<GraderMinutos['lotes']>[number]>()
  for (const p of piezas) {
    const ms = Date.parse(p.ts)
    if (!(ms >= iniMs && ms < finMs) || !(p.cantidad > 0)) continue
    const i = Math.floor((ms - t0) / MIN_MS)
    let l = lotes.get(p.lote)
    if (!l) { l = { lote: p.lote, desde: i, hasta: i + 1, n: 0, p0: 0, g: 0, kg: 0 }; lotes.set(p.lote, l) }
    l.desde = Math.min(l.desde, i)
    l.hasta = Math.max(l.hasta, i + 1)
    out.n[i]! += p.cantidad
    l.n += p.cantidad
    if (p.gate === 0) { out.p0[i]! += p.cantidad; l.p0 += p.cantidad }
    else {
      out.g[i]! += p.cantidad
      l.g += p.cantidad
      if (p.pesoKg != null) { const c = Math.round(p.pesoKg * 100); out.kg[i]! += c; l.kg += c }
    }
  }
  out.lotes = [...lotes.values()].sort((a, b) => a.desde - b.desde)
  if (mant && out.pm) for (const q of mant) {
    const ms = Date.parse(q.ts)
    if (ms >= iniMs && ms < finMs) out.pm[Math.floor((ms - t0) / MIN_MS)]! += q.cantidad
  }
  return out
}

/** Totales del Grader por lote, con su hora de inicio y de fin. */
export function porLote(g: GraderMinutos): Array<{ lote: string; desdeMs: number; hastaMs: number; n: number; p0: number; aGates: number; kg: number }> {
  const t0 = g.t0Min * MIN_MS
  return (g.lotes ?? []).map((l) => ({ lote: l.lote, desdeMs: t0 + l.desde * MIN_MS, hastaMs: t0 + l.hasta * MIN_MS, n: l.n, p0: l.p0, aGates: l.g, kg: l.kg / 100 }))
}

// ── El Grader en «Ritmo en vivo» ────────────────────────────────────────────

/** Un minuto del Grader, a su hora real. `pm` = Puerta 0 de Mantención (fotocélula); null sin clasificar. */
export interface MinutoGrader { n: number; p0: number; pm: number | null; g: number; kg: number }

/**
 * El Grader a su hora real (Orel, 07-12), la ÚNICA convención del gráfico, su globo y el detalle del minuto: el índice es el minuto desde
 * `desdeMs` (inicio de la serie de las Baader); lo que cae antes de la serie se cuenta en su primer minuto. Llega
 * hasta el último minuto con piezas del Grader: más allá no hay dato, no es cero.
 */
export function graderAlineado(g: GraderMinutos, desdeMs: number): MinutoGrader[] {
  let ult = g.n.length - 1
  while (ult >= 0 && !((g.n[ult] ?? 0) > 0)) ult--
  const out: MinutoGrader[] = []
  for (let i = 0; i <= ult; i++) {
    const k = Math.max(0, Math.round(((g.t0Min + i) * MIN_MS - desdeMs) / MIN_MS))
    while (out.length <= k) out.push({ n: 0, p0: 0, pm: g.pm ? 0 : null, g: 0, kg: 0 })
    const m = out[k]!
    m.n += g.n[i] ?? 0
    m.p0 += g.p0[i] ?? 0
    m.g += g.g[i] ?? 0
    m.kg += (g.kg[i] ?? 0) / 100
    if (g.pm) m.pm! += g.pm[i] ?? 0
  }
  return out
}

/** La Puerta 0 por seteo: lo que no es de Mantención, nunca negativa. null sin clasificar. */
export const p0Seteo = (m: { p0: number; pm: number | null }) => (m.pm == null ? null : Math.max(0, m.p0 - m.pm))

/** «4 pz de 40 (10,0 %)»: la Puerta 0 de un minuto o de una barra. */
export function textoP0(m: { n: number; p0: number }): string {
  if (m.n <= 0) return 'sin piezas en el Grader'
  return `${m.p0.toLocaleString('es-CL')} pz de ${m.n.toLocaleString('es-CL')} (${((m.p0 / m.n) * 100).toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %)`
}

/** Minutos por barra de la fila «Puerta 0»: 1 desde 1,5 px por minuto (en el PC, también con el turno completo); si no, los que hagan falta para que mida 4 px (10 en el celular). */
export const minutosPorBarraP0 = (pxPorMin: number) => (pxPorMin >= 1.5 ? 1 : [5, 10, 15, 30].find((c) => c * pxPorMin >= 4) ?? 60)

/** Una barra de la fila «Puerta 0»: `[desdeMin, hastaMin)` en minutos del eje, cortada en múltiplos del reloj. */
export interface BarraP0 { desdeMin: number; hastaMin: number; n: number; p0: number; pm: number | null }

export function barrasP0(args: { minutos: readonly MinutoGrader[]; offsetMin: number; iniMs: number; totalMin: number; cada: number }): BarraP0[] {
  const { cada, totalMin } = args
  const ini = Math.round(args.iniMs / MIN_MS)
  const ultimoMin = Math.max(0, Math.ceil(totalMin) - 1)
  const out: BarraP0[] = []
  args.minutos.forEach((m, k) => {
    /* Lo que el Grader cuente fuera del eje va a su borde: el total de la fila es el del turno. */
    const min = clamp(args.offsetMin + k, 0, ultimoMin)
    const desdeMin = Math.floor((ini + min) / cada) * cada - ini
    let b = out[out.length - 1]
    if (!b || b.desdeMin !== desdeMin) { b = { desdeMin, hastaMin: desdeMin + cada, n: 0, p0: 0, pm: m.pm == null ? null : 0 }; out.push(b) }
    b.n += m.n
    b.p0 += m.p0
    if (b.pm != null) b.pm += m.pm ?? 0
  })
  return out
}

/** Las barras que llevan su cifra y su hora («5 · 02:24»): de las 3 con más Puerta 0 (2 piezas o más; en empate, la primera), las que caben. Si la hora choca
 * con otra peor va solo la cifra, y si ni eso cabe queda sin rótulo: no se marca en su lugar una más baja. */
export function peoresP0(barras: readonly BarraP0[], pxMin: number): { b: BarraP0; conHora: boolean }[] {
  const out: { b: BarraP0; conHora: boolean }[] = []
  for (const b of barras.filter((q) => q.p0 >= 2).sort((a, c) => c.p0 - a.p0 || a.desdeMin - c.desdeMin).slice(0, 3)) {
    const cabe = (medio: number) => out.every((q) => Math.abs(q.b.desdeMin - b.desdeMin) * pxMin >= medio + (q.conHora ? MEDIO_CON_HORA : MEDIO_SIN_HORA))
    if (cabe(MEDIO_CON_HORA)) out.push({ b, conHora: true })
    else if (cabe(MEDIO_SIN_HORA)) out.push({ b, conHora: false })
  }
  return out
}
/** Medio ancho en px de «13 · 02:24» y de «13» a 11 px. */
export const MEDIO_CON_HORA = 25
const MEDIO_SIN_HORA = 7

/** El tope redondo de la escala de la fila «Puerta 0». */
export const topeP0 = (max: number) => [2, 4, 6, 8, 10, 15, 20, 30, 40, 60, 80, 100].find((t) => t >= max) ?? Math.ceil(max / 50) * 50

/** Un punto del acumulado del gráfico: minutos desde el inicio del eje y piezas. */
export interface PuntoEje { min: number; v: number }

export interface GraderEnEje {
  /** Acumulado del Grader a su hora real, hasta su último minuto con piezas. */
  grader: PuntoEje[]
  /** Grader − Baader de `DESFASE_GRADER_MIN` antes, en cada uno de esos minutos (la línea manual; puede salir negativa en los primeros minutos). */
  manual: PuntoEje[]
  /** Lo que contó el Grader en cada minuto, a su hora real (`graderAlineado`): de aquí sale la fila «Puerta 0». */
  minutos: MinutoGrader[]
  total: number
  manualFinal: number
}

/**
 * Las líneas Grader y Manual y la Puerta 0 por minuto para «Ritmo en vivo». `iniMs` es el inicio del eje. El Grader va
 * a su hora real y sigue contando cuando paran las Baader (Orel, 07-12); la manual resta las Baader de `DESFASE_GRADER_MIN` antes (lo que
 * tarda una pieza en llegar). Lo que cae antes de la serie se cuenta en su primer minuto. Se corta en el último minuto con piezas
 * del Grader: en vivo llega atrasado y alargarlo plano haría caer la manual en falso. Con el turno `cerrado`, el último punto
 * de la manual es Grader − Baader del turno entero (las últimas piezas de la Baader llegan al Grader antes de los 4 min).
 * Sin Grader por minuto: null.
 */
export function graderEnEje(args: { grader: GraderMinutos | null | undefined; serie: SerieBaader; iniMs: number; finMs: number; cerrado?: boolean }): GraderEnEje | null {
  const g = args.grader
  if (!g || g.n.length === 0) return null
  let ult = -1
  for (let i = g.n.length - 1; i >= 0; i--) if ((g.n[i] ?? 0) > 0) { ult = i; break }
  if (ult < 0) return null
  const desde = Date.parse(args.serie.desde)
  // Acumulado de las Baader al final de cada minuto de la serie.
  const nSerie = Math.max(0, ...args.serie.maquinas.map((m) => m.cycles.length))
  const bAcum: number[] = []
  let b = 0
  for (let j = 0; j < nSerie; j++) {
    for (const m of args.serie.maquinas) b += m.cycles[j] ?? 0
    bAcum.push(b)
  }
  const baaderHasta = (j: number) => (j < 0 || bAcum.length === 0 ? 0 : bAcum[Math.min(j, bAcum.length - 1)]!)
  const aMin = (ms: number) => (ms - args.iniMs) / MIN_MS
  const grader: PuntoEje[] = [{ min: aMin(desde), v: 0 }]
  const manual: PuntoEje[] = [{ min: aMin(desde), v: 0 }]
  let acc = 0
  for (let i = 0; i <= ult; i++) {
    acc += g.n[i] ?? 0
    const ms = Math.max(desde, (g.t0Min + i) * MIN_MS)
    const j = Math.round((ms - desde) / MIN_MS) - DESFASE_GRADER_MIN
    const min = aMin(ms + MIN_MS)
    const ultP = grader[grader.length - 1]!
    if (ultP.min === min) { ultP.v = acc; manual[manual.length - 1]!.v = acc - baaderHasta(j) }
    else { grader.push({ min, v: acc }); manual.push({ min, v: acc - baaderHasta(j) }) }
  }
  if (args.cerrado) manual[manual.length - 1]!.v = acc - b
  return {
    grader,
    manual,
    minutos: graderAlineado(g, desde),
    total: acc,
    manualFinal: manual[manual.length - 1]!.v,
  }
}

/** Un pedido desde «Ritmo en vivo» (06-12): abrir la hoja de las tarjetas en el minuto, la hora o la detención de `ms`. `n` cambia en cada toque. */
export interface PedidoEv { tipo: 'min' | 'hora' | 'paro'; ms: number; n: number; paro?: ParoPedido }

/** La detención que nombra el enlace del gráfico: su tramo y su máquina (`null` si es de la línea). */
export interface ParoPedido { desdeMs: number; hastaMs: number; maquinaId: string | null }

/**
 * La pila de vistas para un pedido del gráfico: hora → Ritmo › hora; minuto → Ritmo › hora › minuto (en la grilla de la serie);
 * detención → Dónde se fueron › la que nombra el enlace (`paro`: su máquina y el tramo que más coincide); sin ella, la más larga que toca
 * ese minuto. null si no hay a dónde ir.
 */
export function pilaDePedido(p: Pick<PedidoEv, 'tipo' | 'ms' | 'paro'>, ctx: { horas: ReadonlyArray<{ ms: number }>; serieDesdeMs: number | null; paros: ReadonlyArray<Pick<Paro, 'maquina' | 'desdeMs' | 'hastaMs' | 'min'>>; maquinaIds?: readonly string[] }): string[] | null {
  const hora = ctx.horas.find((f) => p.ms >= f.ms && p.ms < f.ms + HORA_MS)
  if (p.tipo === 'paro') {
    let mejor = -1
    const pedido = p.paro
    if (pedido) {
      const maquina = pedido.maquinaId != null ? (ctx.maquinaIds ?? []).indexOf(pedido.maquinaId) : -1
      let mejorParte = 0
      ctx.paros.forEach((q, i) => {
        if (maquina >= 0 && q.maquina !== maquina) return
        const juntos = Math.min(q.hastaMs, pedido.hastaMs) - Math.max(q.desdeMs, pedido.desdeMs)
        const parte = juntos / (Math.max(q.hastaMs, pedido.hastaMs) - Math.min(q.desdeMs, pedido.desdeMs))
        if (parte > mejorParte) { mejorParte = parte; mejor = i }
      })
      if (mejor >= 0) return ['donde', `paro:${mejor}`]
    }
    ctx.paros.forEach((q, i) => { if (q.desdeMs < p.ms + MIN_MS && q.hastaMs > p.ms && (mejor < 0 || q.min > ctx.paros[mejor]!.min)) mejor = i })
    return mejor >= 0 ? ['donde', `paro:${mejor}`] : null
  }
  if (p.tipo === 'min' && ctx.serieDesdeMs != null && p.ms >= ctx.serieDesdeMs) {
    const m = ctx.serieDesdeMs + Math.floor((p.ms - ctx.serieDesdeMs) / MIN_MS) * MIN_MS
    return hora ? ['ritmo', `hora:${hora.ms}`, `min:${m}`] : ['ritmo', `min:${m}`]
  }
  return hora ? ['ritmo', `hora:${hora.ms}`] : null
}

/**
 * La pila al abrir `x`: el camino tal cual se recorrió (Orel, 08-12). Abrir una vista la pone encima y «‹» vuelve EXACTAMENTE a la anterior,
 * venga de donde venga. Si `x` ya está en el camino se vuelve a ella, así no se arma un círculo (detención → Baader → hora → la misma detención).
 *
 * Antes (06-12) cada vista tenía una profundidad fija y al abrir una se botaban del camino las de igual o mayor profundidad, para no pasar del
 * nivel 5: desde el minuto 10:05, «A gates» botaba el minuto y la hora y «‹» llevaba a Ritmo. El camino ya no se reescribe; el rótulo del nivel
 * sale de la vista (`nivelDe`), y el ícono de capas solo abre MÁS detalle de la misma cifra (ver `Fila` en `TarjetasEviscerado`).
 */
export function apilar(pila: readonly string[], x: string): string[] {
  const ya = pila.indexOf(x)
  return ya >= 0 ? pila.slice(0, ya + 1) : [...pila, x]
}

/** El nivel de cada vista (la tarjeta es el 1): tema 2 › su faceta, la hora, la Baader o la causa 3 › el minuto, el tramo o un cruce 4 › la detención 5. */
const NIVEL: Record<string, number> = {
  piezas: 2, ritmo: 2, meta: 2, donde: 2,
  p0: 3, gates: 3, peso: 3, lotes: 3, ev: 3, manual: 3, turnos: 3, mant: 3, tipo: 3, linea: 3, maq: 3, hora: 3, micro: 3,
  hdet: 4, tramo: 4, min: 4,
  paro: 5, imputar: 5,
}

/**
 * El nivel que rotula una vista («Nivel 4 de 5»). Es de la VISTA, no del camino: el minuto es siempre el 4 y la detención siempre el 5, se
 * llegue por donde se llegue. El camino (`apilar`) puede ser más largo que 5 y «‹» lo desanda entero; contar pasos daba «Nivel 6» en
 * Piezas › Puerta 0 › hora › minuto › detención. La causa en una sola Baader (`tipo:<causa>:<k>`) es un cruce: nivel 4.
 */
export function nivelDe(id: string): number {
  const [tipo, , a2] = id.split(':')
  if (tipo === 'tipo' && a2 != null) return 4
  return NIVEL[tipo!] ?? 5
}
