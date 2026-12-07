/**
 * El P0 como lo muestra la pantalla «Resultados Clasificación» del Grader, para que cuadre con ella (Orel, 07-12). PURO; corre en el servidor
 * (`functions/lib/resumenGraderPublico.cjs`) y publica solo totales.
 *
 * El contador del Grader se pone en cero con el modo contrastación y al reiniciar la máquina (Orel, 07-12), casi siempre en una detención.
 * Ese momento no se lee de ninguna parte, así que el turno se corta en tramos en cada detención: el último es el que se compara con la
 * pantalla. El 07-12 calzaron las piezas a P0 (104), los kg (30.337) y las dos causas (0,91 % y 0,29 %).
 */
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { MOTIVO_CANONICO, normMotivo, type PiezaP0 } from '@/services/grader/espejo/motivoP0'

/** Sin piezas por este rato se corta el tramo. Las sueltas (menos que esto) no son un tramo: van con el que sigue, como las cuenta el Grader. */
export const CORTE_TRAMO_MS = 10 * 60_000
export const TRAMO_MIN_PZ = 30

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
}

const FUERA = 'Fuera de límites'
const FOTO = 'No leído por fotocélula'
const JUNTA = 'Muy junta o muy larga'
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

/** Tramos `[desde, hasta)` en índices; `marca` = la pieza que abre de verdad (sin las sueltas de antes). `ms` en orden. */
export function tramosDe(ms: readonly number[]): Array<{ desde: number; hasta: number; marca: number }> {
  const out: Array<{ desde: number; hasta: number; marca: number }> = []
  let desde = 0
  let ini = 0
  for (let i = 1; i <= ms.length; i++) {
    if (i < ms.length && ms[i]! - ms[i - 1]! < CORTE_TRAMO_MS) continue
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
  const tramos = tramosDe(reales.map((p) => Date.parse(p.ts)))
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
  for (const r of [FUERA, FOTO, JUNTA, PUERTA]) out.motivos.push({ r, n: ceros() })
  for (const q of p0) {
    if (!(q.cantidad > 0)) continue
    const r = motivoDe(q)
    sumar(out.motivos, r, q)
    if (r === FUERA) sumar(det, detalleDe(q), q)
    if (!q.motivo) out.est += q.cantidad
  }
  const suma = (x: LineaP0) => x.n.reduce((t, n) => t + n, 0)
  if (det.length > 0) out.motivos[0]!.det = det.sort((x, y) => suma(y) - suma(x))
  return out
}
