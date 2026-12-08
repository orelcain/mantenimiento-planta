/**
 * El P0 como lo muestra la pantalla «Resultados Clasificación» del Grader, para que cuadre con ella (Orel, 07-12). PURO; corre en el servidor
 * (`functions/lib/resumenGraderPublico.cjs`) y publica solo totales.
 *
 * El contador del Grader se pone en cero con el modo contrastación y al reiniciar la máquina (Orel, 07-12), casi siempre en una detención.
 * Ese momento no viene escrito, pero se deduce: casi todas las gates cierran a la vez, llenas o no (el 07-12 a las 12:19, las 12 en 8 s).
 * Si el lote cambia en ese cierre, NO se puso en cero: a las 21:54 cerraron las 12 por el lote nuevo y el Grader siguió contando (foto de las 22:37).
 * El turno se corta ahí y en cada detención; el último tramo es el que se compara con la pantalla. El 07-12 calzaron las piezas a P0 (104), los kg (30.337) y las dos causas (0,91 % y 0,29 %).
 */
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { MOTIVO_CANONICO, normMotivo, type PiezaP0 } from '@/services/grader/espejo/motivoP0'
import { esCierre } from './gatesPublicar'
import type { GraderMinutos } from './tarjetasEvDatos'

/** Sin piezas por este rato se corta el tramo. Las sueltas (menos que esto) no son un tramo: van con el que sigue, como las cuenta el Grader. */
export const CORTE_TRAMO_MS = 10 * 60_000
export const TRAMO_MIN_PZ = 30
/** Puesta en cero: estas gates distintas cierran en este rato. Del 27-11 al 07-12 fueron 11 o 12; las de 6 pueden ser otra cosa. */
export const CERO_GATES = 10
export const CERO_MS = 60_000

/** Los arreglos llevan un número por tramo; la suma es el turno. */
export interface LineaP0 { r: string; n: number[] }
export interface P0Grader {
  /** «HH:MM» de la primera y la última pieza de cada tramo. */
  tramos: Array<{ d: string; h: string }>
  pz: number[]
  /** Kilos a las gates 1 a 12. */
  kg: number[]
  /** Los cuatro motivos del Grader, en su orden, y los que falten; cada uno con su detalle. Suman todo el P0. */
  motivos: Array<LineaP0 & { det?: LineaP0[] }>
  /** P0 sin motivo de Matrix: su línea es estimada. */
  est: number
  /**
   * El P0 de cada minuto del turno, para sumar cualquier rango (Orel, 07-12): `minuto:código:piezas`, con coma; el minuto, desde 1970.
   * `cod` = el motivo o `motivo|detalle`. Solo conteos. Ausente en lo publicado antes.
   */
  ev?: string
  cod?: string[]
}
/** Lo que se muestra de un rango. */
export interface RangoP0 { pz: number; kg: number; motivos: Array<{ r: string; n: number; det: Array<{ r: string; n: number }> }> }

const FUERA = 'Fuera de límites'
const FOTO = 'No leído por fotocélula'
/** En inglés, como lo muestra el Grader. */
const JUNTA = 'Too close or too long'
const PUERTA = 'Puerta no preparada'
const SIN_PESO = 'Sin peso'

function motivoDe(q: PiezaP0): string {
  const n = normMotivo(q.motivo ?? '')
  if (n.startsWith('too close')) return JUNTA
  if (n) return MOTIVO_CANONICO[n] ?? q.motivo!.trim()
  return q.dueno === 'mantencion' ? FOTO : q.dueno === 'seteo' ? FUERA : SIN_PESO
}

/** Por qué quedó fuera de límites, con lo que recibían las gates en ese momento. */
function detalleDe(q: PiezaP0): string {
  if (/^calidad d$/i.test(q.calidad) || q.causa === 'calidad-d') return 'Calidad D'
  const calidad = /^(todas)?$/i.test(q.calidad) ? 'Otras' : q.calidad
  if (q.causa === 'sin-gate-peso') return `${calidad}, sin gate para su peso`
  if (q.causa === 'calidad-sin-gate') return `${calidad}, sin gate para su calidad`
  return `${calidad}, con gate de su calibre`
}

/** Cuándo cerraron casi todas las gates a la vez: la hora del último cierre de cada tanda. `piezas` en orden. */
export function puestasEnCero(piezas: readonly PiezaEspejo[]): number[] {
  const c = piezas.filter(esCierre).map((p) => ({ ms: Date.parse(p.ts), g: p.gate }))
  const out: number[] = []
  for (let i = 0; i < c.length; i++) {
    const gates = new Set<number>()
    let j = i
    for (; j < c.length && c[j]!.ms - c[i]!.ms < CERO_MS; j++) gates.add(c[j]!.g)
    if (gates.size < CERO_GATES) continue
    const fin = c[j - 1]!.ms
    const antes = piezas.filter((p) => p.cantidad > 0 && Date.parse(p.ts) <= fin).pop()
    const despues = piezas.find((p) => p.cantidad > 0 && Date.parse(p.ts) > fin)
    if (!antes?.lote || !despues?.lote || antes.lote === despues.lote) out.push(fin)
    i = j - 1
  }
  return out
}

/** Tramos `[desde, hasta)` en índices; `marca` = la pieza que abre de verdad (sin las sueltas de antes). `ms` y `ceros` en orden. */
export function tramosDe(ms: readonly number[], ceros: readonly number[] = []): Array<{ desde: number; hasta: number; marca: number }> {
  const out: Array<{ desde: number; hasta: number; marca: number }> = []
  let desde = 0
  let ini = 0
  for (let i = 1; i <= ms.length; i++) {
    if (i < ms.length && ms[i]! - ms[i - 1]! < CORTE_TRAMO_MS && !ceros.some((c) => c >= ms[i - 1]! && c < ms[i]!)) continue
    if (i - ini >= TRAMO_MIN_PZ) { out.push({ desde, hasta: i, marca: ini }); desde = i }
    ini = i
  }
  const u = out[out.length - 1]
  if (!u) return ms.length > 0 ? [{ desde: 0, hasta: ms.length, marca: 0 }] : []
  u.hasta = ms.length
  return out
}

/** `piezas` del turno, en orden; `p0` = `clasificarP0(...).porPieza`. */
export function p0ComoGrader(piezas: readonly PiezaEspejo[], p0: readonly PiezaP0[]): P0Grader {
  const reales = piezas.filter((p) => p.cantidad > 0)
  const tramos = tramosDe(reales.map((p) => Date.parse(p.ts)), puestasEnCero(piezas))
  const ceros = () => tramos.map(() => 0)
  const tramoDe = (ts: string) => {
    let k = 0
    tramos.forEach((t, i) => { if (ts >= reales[t.desde]!.ts) k = i })
    return k
  }
  const kg = ceros()
  const out: P0Grader = { tramos: tramos.map((t) => ({ d: reales[t.marca]!.ts.slice(11, 16), h: reales[t.hasta - 1]!.ts.slice(11, 16) })), pz: ceros(), kg, motivos: [], est: 0 }
  tramos.forEach((t, k) => {
    for (let i = t.desde; i < t.hasta; i++) {
      const p = reales[i]!
      out.pz[k]! += p.cantidad
      if (p.gate > 0) kg[k]! += p.pesoKg ?? 0
    }
  })
  out.kg = kg.map(Math.round)
  const sumar = (l: LineaP0[], r: string, q: PiezaP0) => {
    let x = l.find((y) => y.r === r)
    if (!x) { x = { r, n: ceros() }; l.push(x) }
    x.n[tramoDe(q.ts)]! += q.cantidad
  }
  const det: LineaP0[] = []
  const cod: string[] = []
  const porMin = new Map<string, number>()
  for (const r of [FUERA, FOTO, JUNTA, PUERTA]) out.motivos.push({ r, n: ceros() })
  for (const q of p0) {
    if (!(q.cantidad > 0)) continue
    const r = motivoDe(q)
    sumar(out.motivos, r, q)
    const d = r === FUERA ? detalleDe(q) : null
    if (d) sumar(det, d, q)
    const c = d ? `${r}|${d}` : r
    if (!cod.includes(c)) cod.push(c)
    const k = `${Math.floor(Date.parse(q.ts) / 60_000)}:${cod.indexOf(c)}`
    porMin.set(k, (porMin.get(k) ?? 0) + q.cantidad)
    if (!q.motivo) out.est += q.cantidad
  }
  const suma = (x: LineaP0) => x.n.reduce((t, n) => t + n, 0)
  if (det.length > 0) out.motivos[0]!.det = det.sort((x, y) => suma(y) - suma(x))
  out.cod = cod
  out.ev = [...porMin].map(([k, n]) => `${k}:${n}`).join(',')
  return out
}

// ── Lado que lee ────────────────────────────────────────────────────────────

/** Los tramos elegidos (`k`) o, con null, el turno. */
export function p0DeTramo(d: P0Grader, k: number | null): RangoP0 {
  const de = (x: number[]) => (k == null ? x.reduce((s, n) => s + n, 0) : x[k] ?? 0)
  return { pz: de(d.pz), kg: de(d.kg), motivos: d.motivos.map((m) => ({ r: m.r, n: de(m.n), det: (m.det ?? []).map((x) => ({ r: x.r, n: de(x.n) })) })) }
}

/** Los minutos `desde` a `hasta`, los dos incluidos (minutos desde 1970). */
export function p0DeRango(d: P0Grader, min: GraderMinutos, desde: number, hasta: number): RangoP0 {
  const tramo = (a: number[]) => a.reduce((s, n, i) => (min.t0Min + i >= desde && min.t0Min + i <= hasta ? s + n : s), 0)
  const n = new Map<string, number>()
  for (const x of (d.ev ?? '').split(',')) {
    const [m, c, k] = x.split(':').map(Number)
    const r = d.cod?.[c ?? -1]
    if (r == null || !(m! >= desde && m! <= hasta)) continue
    n.set(r, (n.get(r) ?? 0) + k!)
  }
  return {
    pz: tramo(min.n), kg: Math.round(tramo(min.kg) / 100),
    motivos: d.motivos.map((m) => {
      const det = (m.det ?? []).map((x) => ({ r: x.r, n: n.get(`${m.r}|${x.r}`) ?? 0 }))
      return { r: m.r, n: det.reduce((s, x) => s + x.n, n.get(m.r) ?? 0), det }
    }),
  }
}

/** «HH:MM» → el minuto del turno que lo dice (cruza la medianoche); null si no cae en el turno. */
export function minutoDelTurno(hora: string, min: GraderMinutos): number | null {
  const x = /^(\d{2}):(\d{2})/.exec(hora)
  if (!x) return null
  let m = Math.floor(min.t0Min / 1440) * 1440 + Number(x[1]) * 60 + Number(x[2])
  if (m < min.t0Min) m += 1440
  return m < min.t0Min + min.n.length ? m : null
}
