/**
 * «El ahora manda» (opción B, Orel 07-12): las cifras de las 4 tarjetas de Eviscerado en UN instante, el del reloj de la Baader (`CuadroRep.tMs`).
 * PURO. Nada se estima: piezas contadas por minuto (Shoplogix y Grader), repartidas parejas dentro del minuto como ya hace el reloj.
 * Si el reloj se detiene, todo se queda quieto. Horas en wall-clock-as-UTC.
 */
import { ADELANTO_MAX_MIN } from './graderReloj'
import { DESFASE_GRADER_MIN, MIN_MS, unir, type GraderMinutos, type Paro, type SerieBaader, type StopEvent } from './tarjetasEvDatos'

/** El «ahora» del ritmo y el tramo previo con que se compara. */
export const VENTANA_AHORA_MIN = 5
export const VENTANA_PREVIA_MIN = 10
/** Bajo esto la diferencia es azar: «parejo». */
export const CAMBIO_MIN_CPM = 3
/** «Si sigue así»: los últimos minutos andando, y con cuántos se atreve a decirlo. */
export const MINUTOS_SI_SIGUE = 30
export const MIN_SI_SIGUE = 10
export const VISTA_MS = 30 * MIN_MS
/** Sin piezas del Grader por más de esto, la tarjeta lo dice. */
export const GRADER_QUIETO_MS = MIN_MS

type Intervalo = [number, number]
const suma = (a: readonly number[]) => a.reduce((x, y) => x + y, 0)

/** El instante reproducido y lo que el reloj ya sabe del minuto que corre (la serie solo trae los cerrados). */
export interface Instante {
  tMs: number
  /** Inicio del minuto que corre. */
  minMs: number
  /** Por Baader, en el orden de la serie: piezas que ya cayeron en este minuto y si el minuto la da por detenida. */
  maquinas: ReadonlyArray<{ caidas: number; detenida: boolean }>
}

// ── Baader ──────────────────────────────────────────────────────────────────

/** Piezas entre dos instantes según los minutos (el que se corta a medias aporta su parte). */
export function piezasEntre(cycles: readonly number[], desdeMs: number, aMs: number, bMs: number): number {
  const a = Math.max(0, (aMs - desdeMs) / MIN_MS)
  const b = Math.min(cycles.length, (bMs - desdeMs) / MIN_MS)
  let v = 0
  for (let i = Math.floor(a); i < b; i++) v += (cycles[i] ?? 0) * (Math.min(b, i + 1) - Math.max(a, i))
  return v
}

/** Piezas de la Baader `m` entre `aMs` y `bMs` (≤ el instante). */
function piezasHasta(s: SerieBaader, x: Instante, m: number, aMs: number, bMs: number): number {
  const desde = Date.parse(s.desde)
  const cerradas = piezasEntre(s.maquinas[m]?.cycles ?? [], desde, aMs, Math.min(bMs, x.minMs))
  if (bMs <= x.minMs) return cerradas
  const van = x.tMs - x.minMs
  const tramo = Math.min(bMs, x.tMs) - Math.max(aMs, x.minMs)
  return cerradas + (x.maquinas[m]?.caidas ?? 0) * (van > 0 ? Math.max(0, tramo / van) : 1)
}

/** Piezas por minuto de una Baader en los `min` minutos que terminan en `hastaMs`. */
export const ritmoMaquina = (s: SerieBaader, x: Instante, m: number, min: number, hastaMs = x.tMs): number => piezasHasta(s, x, m, hastaMs - min * MIN_MS, hastaMs) / min

/** Lo mismo, las tres juntas. */
export const ritmoLinea = (s: SerieBaader, x: Instante, min: number, hastaMs = x.tMs): number => suma(s.maquinas.map((_, m) => ritmoMaquina(s, x, m, min, hastaMs)))

/** Cuánto cambió el ritmo contra los 10 min previos, en pz/min enteras; 0 = parejo, null = aún no hay 15 min. */
export function cambioRitmo(s: SerieBaader, x: Instante): number | null {
  const antes = x.tMs - VENTANA_AHORA_MIN * MIN_MS
  if (antes - VENTANA_PREVIA_MIN * MIN_MS < Date.parse(s.desde)) return null
  const d = Math.round(ritmoLinea(s, x, VENTANA_AHORA_MIN)) - Math.round(ritmoLinea(s, x, VENTANA_PREVIA_MIN, antes))
  return Math.abs(d) < CAMBIO_MIN_CPM ? 0 : d
}

/** pz/min de los últimos 30 minutos cerrados con piezas; null con menos de 10. */
export function ritmoAndando(s: SerieBaader, x: Instante): number | null {
  const n = Math.round((x.minMs - Date.parse(s.desde)) / MIN_MS)
  const con: number[] = []
  for (let i = n - 1; i >= 0 && con.length < MINUTOS_SI_SIGUE; i--) {
    const q = suma(s.maquinas.map((m) => m.cycles[i] ?? 0))
    if (q > 0) con.push(q)
  }
  return con.length >= MIN_SI_SIGUE ? suma(con) / con.length : null
}

/** El cierre al ritmo de los últimos 30 min andando, descontando la colación que falta (`pausaMin`). */
export function siSigueAsi(a: { baader: number; tMs: number; finMs: number; pausaMin: number; ritmo: number | null }): number | null {
  return a.ritmo == null ? null : a.baader + Math.max(0, (a.finMs - a.tMs) / MIN_MS - a.pausaMin) * a.ritmo
}

/** La traza de 30 min (media de 2 min, un punto cada 30 s): `x` de 0 a 1. Parte con el turno, no antes. */
export function trazaRitmo(s: SerieBaader, x: Instante): Array<{ x: number; v: number }> {
  const ini = Math.max(x.tMs - VISTA_MS, Date.parse(s.desde) + 2 * MIN_MS)
  const out: Array<{ x: number; v: number }> = []
  for (let t = Math.ceil(ini / 30_000) * 30_000; t < x.tMs; t += 30_000) out.push({ x: 1 - (x.tMs - t) / VISTA_MS, v: ritmoLinea(s, x, 2, t) })
  if (x.tMs >= ini) out.push({ x: 1, v: ritmoLinea(s, x, 2) })
  return out
}

// ── Grader ──────────────────────────────────────────────────────────────────

const ultimoConPiezas = (n: readonly number[]) => { let i = n.length - 1; while (i >= 0 && !((n[i] ?? 0) > 0)) i--; return i }

export interface GraderVivo {
  piezas: number
  p0: number
  aGates: number
  /** null sin la serie de las Baader. */
  manual: number | null
  /** Los minutos que se dibujan, del más viejo al que corre; `n` null = ese minuto aún no se lee (no es cero). */
  barras: Array<{ ms: number; n: number | null; ahora: boolean }>
  /** Fin del último minuto con piezas si ya pasó más de un minuto: no hay piezas o no hay lectura, y el dato no los distingue. */
  quietoDesdeMs: number | null
}

/**
 * Grader, Puerta 0, A gates y manual en el MISMO instante. Con lo leído muy adelante del reloj (Shoplogix caído, regla de `graderEn`)
 * vale lo leído, para las cuatro a la vez, y la manual queda en `manualLeida`.
 */
export function graderVivoEn(a: { min: GraderMinutos; piezas: number; g0: number; serie: SerieBaader | null; x: Instante; manualLeida: number | null; nBarras: number }): GraderVivo {
  const { min, x } = a
  const ult = ultimoConPiezas(min.n)
  const t = x.tMs / MIN_MS - min.t0Min
  const adelantado = ult + 1 - t > ADELANTO_MAX_MIN
  const hasta = (v: readonly number[]) => {
    let s = 0
    for (let i = 0; i <= ult && i < t; i++) s += Math.floor((v[i] ?? 0) * Math.min(1, t - i) + 0.5)
    return s
  }
  const piezas = adelantado ? a.piezas : Math.min(a.piezas, hasta(min.n))
  const p0 = adelantado ? a.g0 : Math.min(a.g0, hasta(min.p0))
  // Sin Grader más adelante, la manual se corta en su último minuto: seguir restando Baader la haría caer en falso (como `graderEnEje`).
  const corte = Math.min(x.tMs, (min.t0Min + ult + 1) * MIN_MS) - DESFASE_GRADER_MIN * MIN_MS
  const exactas = suma(min.n.slice(0, ult + 1).map((q, i) => q * Math.max(0, Math.min(1, t - i))))
  const manual = adelantado ? a.manualLeida
    : a.serie ? Math.max(0, Math.round(exactas - suma(a.serie.maquinas.map((_, m) => piezasHasta(a.serie!, x, m, 0, corte))))) : null
  const m1 = adelantado ? ult : Math.floor(t)
  const barras = Array.from({ length: a.nBarras }, (_, k) => {
    const i = m1 - (a.nBarras - 1 - k)
    const ahora = !adelantado && i === m1
    const q = i < 0 ? 0 : i > ult ? null : (min.n[i] ?? 0)
    return { ms: (min.t0Min + i) * MIN_MS, n: q == null ? null : ahora ? Math.floor(q * (t - i) + 0.5) : q, ahora }
  })
  let u = Math.min(ult, Math.floor(t))
  while (u >= 0 && !((min.n[u] ?? 0) > 0)) u--
  const finUlt = (min.t0Min + u + 1) * MIN_MS
  return { piezas, p0, aGates: Math.max(0, piezas - p0), manual, barras, quietoDesdeMs: !adelantado && u >= 0 && x.tMs - finUlt > GRADER_QUIETO_MS ? finUlt : null }
}

// ── Detenciones ─────────────────────────────────────────────────────────────

/**
 * Los tramos parados de cada Baader hasta el instante: las detenciones de Shoplogix (al segundo, llegan cada ~5 min) unidas a los minutos sin
 * una pieza (al minuto, al día). Los minutos enteros caen dentro de su detención, así que al llegar esta el tramo se corrige solo.
 */
export function tramosParados(s: SerieBaader, eventos: readonly StopEvent[], x: Instante): Intervalo[][] {
  const desde = Date.parse(s.desde)
  const n = Math.round((x.minMs - desde) / MIN_MS)
  return s.maquinas.map((q, m) => {
    const iv: Intervalo[] = []
    for (const e of eventos) {
      if (e.m !== m || !(e.s > 0)) continue
      const a = Date.parse(e.f)
      if (a < x.tMs) iv.push([a, Math.min(x.tMs, a + e.s * 1000)])
    }
    for (let i = 0; i < n; i++) if (!((q.cycles[i] ?? 0) > 0)) iv.push([desde + i * MIN_MS, desde + (i + 1) * MIN_MS])
    if (x.maquinas[m]?.detenida) iv.push([x.minMs, x.tMs])
    return unir(iv)
  })
}

export interface EstadoLinea {
  /** Índices de las Baader paradas ahora, y si son todas. */
  paradas: number[]
  linea: boolean
  /** Desde cuándo está parada (o andando) y si se conoce el segundo. */
  desdeMs: number
  exacto: boolean
  segundos: number
  /** La última detención terminada; null si no hubo. */
  ultima: { maquina: number; segundos: number; hastaMs: number } | null
}

export function estadoLinea(s: SerieBaader, eventos: readonly StopEvent[], x: Instante, tramos = tramosParados(s, eventos, x)): EstadoLinea {
  const abiertos = tramos.map((l, m) => {
    const u = l[l.length - 1]
    // Una detención de Shoplogix termina donde la leyó por última vez: abierta es la que llega hasta el instante.
    return u && u[1] >= x.tMs && (x.maquinas[m]?.detenida || eventos.some((e) => e.m === m && Date.parse(e.f) <= x.tMs && Date.parse(e.f) + e.s * 1000 > x.tMs)) ? u : null
  })
  const paradas = abiertos.flatMap((q, m) => (q ? [m] : []))
  const linea = tramos.length > 0 && paradas.length === tramos.length
  let ultima: EstadoLinea['ultima'] = null
  tramos.forEach((l, maquina) => {
    for (const q of l) if (q !== abiertos[maquina] && q[1] >= (ultima?.hastaMs ?? 0)) ultima = { maquina, segundos: (q[1] - q[0]) / 1000, hastaMs: q[1] }
  })
  const inicios = paradas.map((m) => ({ m, a: abiertos[m]![0] })).sort((p, q) => p.a - q.a)
  const pivote = linea ? inicios[inicios.length - 1] : inicios[0]
  const desdeMs = pivote?.a ?? (ultima as EstadoLinea['ultima'])?.hastaMs ?? Date.parse(s.desde)
  return { paradas, linea, desdeMs, exacto: pivote ? eventos.some((e) => e.m === pivote.m && Date.parse(e.f) === pivote.a) : true, segundos: Math.max(0, (x.tMs - desdeMs) / 1000), ultima }
}

/** Los tramos parados que la lista de detenciones (cada ~5 min) todavía no trae. */
export function sinListar(tramos: readonly Intervalo[][], paros: readonly Paro[], desdeMs: number): Array<{ maquina: number; desdeMs: number; hastaMs: number }> {
  return tramos.flatMap((l, maquina) => {
    const suyos = unir(paros.filter((p) => p.maquina === maquina).map((p): Intervalo => [p.desdeMs, p.hastaMs]))
    return l.flatMap(([a0, b]) => {
      const out: Array<{ maquina: number; desdeMs: number; hastaMs: number }> = []
      let a = Math.max(a0, desdeMs)
      for (const [p, q] of suyos) {
        if (q <= a || p >= b) continue
        if (p > a) out.push({ maquina, desdeMs: a, hastaMs: p })
        a = Math.max(a, q)
      }
      if (b > a) out.push({ maquina, desdeMs: a, hastaMs: b })
      return out
    })
  })
}

/** La parada que sigue corriendo y aún no está en la lista: los minutos de Baader que faltan sumar a «Detenidas». */
export function minutosSinListar(e: EstadoLinea, tramos: ReturnType<typeof sinListar>, tMs: number): number {
  return suma(tramos.filter((q) => q.hastaMs >= tMs && e.paradas.includes(q.maquina)).map((q) => (q.hastaMs - q.desdeMs) / MIN_MS))
}
