/**
 * «Gates y P0» (opción A «Caída y bin», Orel 07-12), lado que LEE: lo publicado en `vivo/grader` (`gatesPublicar.ts`) → qué recibe cada
 * gate, cuánto lleva su bin y por qué va a P0 en el instante `t` del reloj de la Baader. PURO.
 *
 * Dos resoluciones de lo mismo: los conteos por minuto (60 min, siempre los de la última lectura) y las piezas sueltas (4 min por lectura,
 * acumuladas acá). Los minutos enteros salen de los conteos; las piezas solo resuelven los segundos. Donde no hay piezas sueltas se redondea
 * al minuto y no se inventan.
 */
import { UMBRALES_ALERTAS, coma1 } from '@/services/grader/espejo/alertasGrader'
import { ADELANTO_MAX_MIN } from './graderReloj'
import {
  GATE_FUERA_MIN, META_CIERRES, META_MIN_CIERRES, META_MIN_PIEZAS, META_TOLERANCIA, N_GATES, nombreGates, type DuenoCausa, type GatesPublico,
} from './gatesPublicar'

const MIN = 60_000
/** Ritmo de cada gate: los últimos 3 min (lo mismo que dura la huella). */
export const VENTANA_RITMO_MIN = 3
/** Tramo de P0 que se muestra y el anterior con que se compara. */
export const TRAMO_P0_MIN = 10
/** «No recibe»: segundos sin pieza y piezas que recibió cada gate hermana en ese rato. */
export const MUDA_S = 120
export const MUDA_HERMANA_PZ = 8
/** Nadie recibe nada por más de esto: hueco de lectura o línea detenida; ese rato no cuenta como «no recibe». */
export const HUECO_S = 30
/** Piezas en un hueco de peso para nombrarlo en el veredicto. */
export const HUECO_PESO_PZ = 4
/** Cuánto se guardan las piezas acumuladas: lo que pide el tramo de P0 con el reloj atrasado. */
const ACUMULA_MS = 30 * MIN

// ── Lectura y acumulado ─────────────────────────────────────────────────────

export interface PiezaSuelta { t: number; g: number; cierre: boolean; dueno: DuenoCausa | null; causa: string | null }

export interface GatesAbierto {
  pub: GatesPublico
  n: number[][]
  /** Cierres por gate: [minuto, piezas de ese minuto antes]. */
  c: number[][][]
  /** P0: [minuto, causa, piezas]. */
  p0: number[][]
  /** Piezas sueltas en orden, acumuladas, y desde cuándo están todas. */
  piezas: PiezaSuelta[]
  cubreMs: number
  /** Hora de la última pieza leída. */
  leidoMs: number
}

const tuplas = (s: string) => (s ? s.split(',').map((x) => x.split(':').map(Number)) : [])
const claveCausa = (c: { r: string; d: DuenoCausa }) => `${c.d}|${c.r}`

function piezasDe(pub: GatesPublico): PiezaSuelta[] {
  const out: PiezaSuelta[] = []
  const { d, s } = pub.pz
  for (let i = 0; i + 2 < s.length;) {
    const t = (d + parseInt(s.slice(i, i + 2), 36)) * 1000
    const k = s[i + 2]!
    i += 3
    if (k === '0') {
      const c = pub.causas[parseInt(s[i++] ?? '', 36)]
      out.push({ t, g: 0, cierre: false, dueno: c?.d ?? null, causa: c ? claveCausa(c) : null })
    } else if (k >= 'A' && k <= 'L') out.push({ t, g: k.charCodeAt(0) - 64, cierre: true, dueno: null, causa: null })
    else out.push({ t, g: parseInt(k, 36), cierre: false, dueno: null, causa: null })
  }
  return out
}

/**
 * Abre una lectura y le suma las piezas de las anteriores (`previa`, del MISMO turno: quien llama pasa null al cambiar). En la ventana que
 * trae la lectura nueva mandan sus piezas (así no hay duplicadas y entran las que llegaron tarde). null si lo publicado no trae la forma.
 */
export function abrirGates(pub: GatesPublico | null | undefined, previa: GatesAbierto | null = null): GatesAbierto | null {
  if (!pub || !Number.isFinite(pub.t0Min) || !(pub.min > 0) || !Array.isArray(pub.g) || pub.g.length !== N_GATES || !Array.isArray(pub.causas) || typeof pub.pz?.s !== 'string') return null
  const desde = pub.pz.d * 1000
  const nuevas = piezasDe(pub)
  let leidoMs = desde
  for (const p of nuevas) if (!p.cierre) leidoMs = p.t
  // Un hueco entre lecturas (o una lectura más vieja) corta el acumulado: lo de antes no se puede unir.
  const une = previa && previa.leidoMs >= desde && previa.leidoMs <= leidoMs
  const corte = leidoMs - ACUMULA_MS
  return {
    pub,
    n: pub.g.map((x) => { const a = String(x.n ?? '').split(','); return Array.from({ length: pub.min }, (_, i) => Number(a[i]) || 0) }),
    c: pub.g.map((x) => tuplas(x.c)),
    p0: tuplas(pub.p0),
    piezas: une ? [...previa.piezas.filter((p) => p.t < desde && p.t >= corte), ...nuevas] : nuevas,
    cubreMs: une ? Math.max(corte, Math.min(previa.cubreMs, desde)) : desde,
    leidoMs,
  }
}

/**
 * El instante que se muestra: el del reloj de la Baader, sin pasar de lo leído. Sin reloj, o con el reloj parado muy atrás de lo leído
 * (misma regla que `graderEn`), vale lo último leído. `quieta` = no hay piezas después: la cinta no se mueve.
 */
export function instanteGates(relojMs: number | null, leidoMs: number): { tMs: number; quieta: boolean } {
  if (relojMs == null || relojMs >= leidoMs || leidoMs - relojMs > ADELANTO_MAX_MIN * MIN) return { tMs: leidoMs, quieta: true }
  return { tMs: relojMs, quieta: false }
}

// ── Estado en un instante ───────────────────────────────────────────────────

export interface CausaGates { rotulo: string; dueno: DuenoCausa; n: number }
export interface GateEstado {
  /** Piezas desde el último cierre. */
  bin: number
  meta: number | null
  pzMin: number
  calibre: string | null
  calidad: string | null
}
export interface Veredicto { nivel: '' | 'atento' | 'mal'; titulo: string; detalle: string }
export interface FilaLote { lote: string; n: number[] }
export interface EstadoGates {
  tMs: number
  /** Índice 0 = P0. */
  gates: GateEstado[]
  /** Gates que dejaron de recibir y los segundos sin pieza (`exacto` = se conoce el segundo de la última). */
  mudas: Array<{ g: number; s: number; exacto: boolean }>
  p0: { n: number; total: number; pct: number | null; turno: number }
  causas: CausaGates[]
  prox: Array<{ g: number; min: number }>
  /** Piezas del turno por gate (índice 0 = P0) y lo mismo por lote, el actual primero. */
  totales: number[]
  lotes: FilaLote[]
  veredicto: Veredicto
}
/** Con datos así de viejos nada se avisa como actual (el mismo tope que separa el reloj de lo leído). */
export const ATRASADO_S = ADELANTO_MAX_MIN * 60
export const gatesAtrasadas = (edadS: number): boolean => edadS > ATRASADO_S
/** «hace 1:40»; desde una hora, «hace 5 h 39 min». */
export const haceTexto = (s: number): string => (s < 3600 ? `hace ${mmss(s)}` : `hace ${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`)

export interface Tramo { n: number; total: number }

export const mmss = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const pct = (t: Tramo) => (t.total > 0 ? (t.n / t.total) * 100 : null)

/** Piezas con que suele cerrar la gate (sus cierres, en orden); null si no son repetidos: entonces se muestra solo el conteo. */
export function metaDeBin(cierres: readonly number[]): number | null {
  const c = cierres.filter((n) => n >= META_MIN_PIEZAS).slice(-META_CIERRES)
  const max = Math.max(0, ...c)
  return c.filter((n) => n >= max * (1 - META_TOLERANCIA) - 1e-9).length >= META_MIN_CIERRES ? max : null
}

/** Mismos umbrales y criterio que `reglaP0Alto` (3,5 %; «mal» si es sostenido o dobla), sobre tramos móviles de 10 min. */
export function nivelP0(ahora: Tramo, previo: Tramo): Veredicto['nivel'] {
  const u = UMBRALES_ALERTAS
  const alto = (t: Tramo) => t.total >= u.p0MinPiezas && pct(t)! - u.p0CriticoPct > 1e-9
  if (!alto(ahora)) return ''
  return alto(previo) || pct(ahora)! >= 2 * u.p0CriticoPct ? 'mal' : 'atento'
}

export function estadoGates(a: GatesAbierto, tMs: number): EstadoGates {
  const { pub } = a
  const t0 = pub.t0Min * MIN
  const fin = t0 + pub.min * MIN
  /** Minuto del índice y si sus segundos se conocen. */
  const minDe = (t: number) => Math.max(0, Math.min(pub.min, Math.floor((t - t0) / MIN)))
  const sabe = (m: number) => t0 + m * MIN >= a.cubreMs
  const sueltas = (desdeIncl: number, hastaIncl: number, f: (p: PiezaSuelta) => boolean) => a.piezas.reduce((s, p) => s + (p.t >= desdeIncl && p.t <= hastaIncl && !p.cierre && f(p) ? 1 : 0), 0)
  /** Cuántas hasta `t` inclusive: minutos enteros + los segundos del minuto de `t`, o el minuto más cercano si no se conocen. */
  const acum = (porMin: (m: number) => number, f: (p: PiezaSuelta) => boolean, t: number): number => {
    if (t < t0) return 0
    const m = t >= fin ? pub.min : minDe(t)
    let s = 0
    for (let i = 0; i < m; i++) s += porMin(i)
    if (m >= pub.min) return s
    if (sabe(m)) return s + sueltas(t0 + m * MIN, t, f)
    return t - t0 - m * MIN >= MIN / 2 && t < tMs ? s + porMin(m) : s
  }
  const contar = (g: number, desde: number, hasta: number) => {
    const f = (p: PiezaSuelta) => p.g === g
    const n = (m: number) => a.n[g]![m] ?? 0
    return acum(n, f, hasta) - acum(n, f, desde)
  }
  const tramo = (x: number, y: number): Tramo => {
    const d = tMs - x * MIN
    const h = tMs - y * MIN
    let total = 0
    for (let g = 0; g < N_GATES; g++) total += contar(g, d, h)
    return { n: contar(0, d, h), total }
  }

  const bines = a.n.map((_, g) => binEn(a, g, tMs))
  const ult = a.n.map((_, g) => ultimaDe(a, g, tMs))
  const prog = pub.g.map((x) => (x.cal ? `${x.cal}|${x.q}` : null))
  const gates: GateEstado[] = pub.g.map((x, g) => ({
    bin: bines[g]!.bin,
    meta: g ? metaDeBin(bines[g]!.cierres) : null,
    pzMin: contar(g, tMs - VENTANA_RITMO_MIN * MIN, tMs) / VENTANA_RITMO_MIN,
    calibre: x.cal || null,
    calidad: x.q || null,
  }))

  const mudas: Array<EstadoGates['mudas'][number] & { h: number[] }> = []
  for (let g = 1; g < N_GATES; g++) {
    const u = ult[g]
    if (!u || !prog[g] || tMs - u.t < MUDA_S * 1000) continue
    const s = Math.floor((tMs - u.t - huecosEntre(a, u.t, tMs)) / 1000)
    if (s < MUDA_S || s >= GATE_FUERA_MIN * 60) continue
    const h = prog.map((_, i) => i).filter((i) => i > 0 && i !== g && prog[i] === prog[g])
    if (h.length > 0 && h.every((x) => contar(x, u.t, tMs) >= MUDA_HERMANA_PZ)) mudas.push({ g, s, exacto: u.exacto, h })
  }
  mudas.sort((x, y) => y.s - x.s)

  const prox: EstadoGates['prox'] = []
  gates.forEach((q, g) => {
    const u = ult[g]
    if (g > 0 && q.meta != null && q.bin <= q.meta && q.pzMin > 1 && u && tMs - u.t < MIN) prox.push({ g, min: (q.meta - q.bin) / q.pzMin })
  })
  prox.sort((x, y) => x.min - y.min)

  const causas = pub.causas.map((c, j) => {
    const porMin = (m: number) => a.p0.reduce((s, [i, k, n]) => s + (i === m && k === j ? n! : 0), 0)
    const f = (p: PiezaSuelta) => p.g === 0 && p.causa === claveCausa(c)
    return { rotulo: c.r, dueno: c.d, n: Math.max(0, acum(porMin, f, tMs) - acum(porMin, f, tMs - TRAMO_P0_MIN * MIN)), h: c.h === true, x: c.x }
  }).filter((c) => c.n > 0).sort((x, y) => y.n - x.n)

  const ahora = tramo(TRAMO_P0_MIN, 0)
  const p = pct(ahora)
  const nivel = nivelP0(ahora, tramo(2 * TRAMO_P0_MIN, TRAMO_P0_MIN))
  const hueco = causas.find((c) => c.h && c.n >= HUECO_PESO_PZ) ?? null
  const m = mudas[0]
  let v: Veredicto
  if (m) {
    const van = m.h.map((x) => `G${x} (${contar(x, tMs - MIN, tMs)} pz/min)`)
    v = {
      nivel: 'atento',
      titulo: `G${m.g} no recibe hace ${m.exacto ? mmss(m.s) : `más de ${Math.floor(m.s / 60)} min`}`,
      detalle: `Sus piezas van a ${van.length > 1 ? `${van.slice(0, -1).join(', ')} y ${van[van.length - 1]}` : van[0]}. Revisar G${m.g}.${mudas.length > 1 ? ` Tampoco recibe: ${nombreGates(mudas.slice(1).map((x) => x.g).sort((x, y) => x - y))}.` : ''}`,
    }
  } else if (nivel) {
    v = { nivel, titulo: `P0 subió a ${coma1(p!)} %`, detalle: hueco ? `${hueco.n} ${hueco.rotulo}: ${hueco.x ?? ''} Revisar el límite.` : causas[0] ? `Más frecuente: ${causas[0].rotulo} (${causas[0].n})` : '' }
  } else if (hueco) {
    v = { nivel: 'atento', titulo: `Piezas sin gate: ${hueco.rotulo}`, detalle: `${hueco.n} a P0 en ${TRAMO_P0_MIN} min. ${hueco.x ?? ''} Revisar el límite.` }
  } else {
    const todas = ult.every((u, g) => g === 0 || (u != null && tMs - u.t < GATE_FUERA_MIN * MIN))
    v = { nivel: '', titulo: todas ? 'Las 12 gates reciben normal' : 'Sin avisos en las gates', detalle: p == null ? '' : `P0 ${coma1(p)} % en los últimos ${TRAMO_P0_MIN} minutos` }
  }
  const despues = pub.g.map((_, g) => contar(g, tMs, fin))
  // Lo leído va adelante del reloj: esas piezas se descuentan del lote actual, para que los lotes sumen el total.
  const lotes = (Array.isArray(pub.lotes) ? pub.lotes : []).map(({ l, n }, i): FilaLote => {
    const c = String(n ?? '').split(',')
    return { lote: l, n: pub.g.map((_, g) => Math.max(0, (Number(c[g]) || 0) - (i === 0 ? despues[g]! : 0))) }
  }).filter((x) => x.n.some((q) => q > 0))
  return {
    tMs, gates, lotes,
    totales: pub.g.map((x, g) => Math.max(0, x.tot - despues[g]!)),
    mudas: mudas.map(({ g, s, exacto }) => ({ g, s, exacto })),
    p0: { n: ahora.n, total: ahora.total, pct: p, turno: pub.g[0]!.tot - despues[0]! },
    causas: causas.map(({ rotulo, dueno, n }) => ({ rotulo, dueno, n })),
    prox, veredicto: v,
  }
}

/** Lo leído de cada lote, el actual primero: piezas en total y a P0. No se ajusta al reloj: calza con el P0 del turno. */
export function lotesLeidos(pub: GatesPublico): Array<{ lote: string; piezas: number; p0: number }> {
  return (Array.isArray(pub.lotes) ? pub.lotes : []).map(({ l, n }) => {
    const c = String(n ?? '').split(',').map((x) => Number(x) || 0)
    return { lote: l, piezas: c.reduce((t, x) => t + x, 0), p0: c[0] ?? 0 }
  })
}

/** El bin de la gate y sus cierres en `t`: minutos enteros + las piezas y cierres del minuto de `t`. */
function binEn(a: GatesAbierto, g: number, t: number): { bin: number; cierres: number[] } {
  const x = a.pub.g[g]!
  const t0 = a.pub.t0Min * MIN
  const N = Math.max(0, Math.min(a.pub.min, Math.floor((t - t0) / MIN)))
  const cierres = [...x.cs]
  let bin = x.b
  for (let m = 0; m < N; m++) {
    let ya = 0
    for (const [mm, antes] of a.c[g]!) {
      if (mm !== m) continue
      cierres.push(bin + antes! - ya)
      bin = 0
      ya = antes!
    }
    bin += a.n[g]![m]! - ya
  }
  const ini = t0 + N * MIN
  if (N < a.pub.min && ini >= a.cubreMs) {
    for (const p of a.piezas) {
      if (p.g !== g || p.t < ini || p.t > t) continue
      if (p.cierre) { cierres.push(bin); bin = 0 } else bin++
    }
  }
  return { bin, cierres }
}

/** La última pieza de la gate hasta `t`. Sin sus segundos, el fin de su minuto: el silencio se cuenta de menos, nunca de más. */
function ultimaDe(a: GatesAbierto, g: number, t: number): { t: number; exacto: boolean } | null {
  for (let i = a.piezas.length - 1; i >= 0; i--) {
    const p = a.piezas[i]!
    if (p.t <= t && p.g === g && !p.cierre) return { t: p.t, exacto: true }
  }
  const t0 = a.pub.t0Min * MIN
  const tope = Math.min(t, a.cubreMs)
  for (let m = Math.min(a.pub.min, Math.ceil((tope - t0) / MIN)) - 1; m >= 0; m--) {
    const ini = t0 + m * MIN
    // El minuto donde parte lo acumulado: se descuentan las piezas sueltas (serían posteriores a `t`).
    const despues = a.piezas.reduce((s, p) => s + (p.g === g && !p.cierre && p.t >= ini && p.t < ini + MIN ? 1 : 0), 0)
    if (a.n[g]![m]! - despues > 0) return { t: Math.min(tope, ini + MIN), exacto: false }
  }
  return null
}

/** Ms sin piezas en NINGUNA gate entre `desde` y `hasta` (hueco de lectura o línea detenida). */
function huecosEntre(a: GatesAbierto, desde: number, hasta: number): number {
  let s = 0
  const t0 = a.pub.t0Min * MIN
  // Antes de lo acumulado: los minutos enteros en cero.
  for (let m = 0; m < a.pub.min; m++) {
    const ini = t0 + m * MIN
    if (ini >= desde && ini + MIN <= Math.min(hasta, a.cubreMs) && a.n.every((x) => x[m] === 0)) s += MIN
  }
  let previa = Math.max(desde, a.cubreMs)
  for (const p of a.piezas) {
    if (p.cierre || p.t < previa) continue
    if (p.t > hasta) break
    if (p.t - previa > HUECO_S * 1000) s += p.t - previa
    previa = p.t
  }
  return s
}
