/**
 * El P0 como lo muestra la pantalla «Resultados Clasificación» del Grader, para que cuadre con ella (Orel, 07-12). PURO; corre en el servidor
 * (`functions/lib/resumenGraderPublico.cjs`) y publica solo totales.
 *
 * El contador del Grader no parte con el turno: el 07-12 partía en la pausa larga de las 12:19, y desde ahí calzaron las piezas (104), los kg
 * (30.337) y las dos causas (0,91 % y 0,29 %). Cuándo se pone en cero no se lee de ninguna parte: la pausa es la mejor referencia.
 */
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { MOTIVO_CANONICO, normMotivo, type PiezaP0 } from '@/services/grader/espejo/motivoP0'

/** Sin piezas por este rato es una pausa larga, si después pasaron al menos estas piezas (unas sueltas no son el turno que sigue). */
export const PAUSA_LARGA_MS = 25 * 60_000
export const PAUSA_PZ_DESPUES = 30

/** `t` = en el turno; `p` = desde la pausa. */
export interface LineaP0 { r: string; t: number; p: number }
export interface P0Grader {
  /** «HH:MM» de la última pieza antes de la pausa larga; null si no hubo: `p` queda igual a `t`. */
  pausa: string | null
  pz: { t: number; p: number }
  /** Kilos a las gates 1 a 12. */
  kg: { t: number; p: number }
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

/** Índice de la primera pieza después de la última pausa larga; 0 si no hubo. `ms` en orden. */
export function trasPausaLarga(ms: readonly number[]): number {
  for (let i = ms.length - PAUSA_PZ_DESPUES; i > 0; i--) if (ms[i]! - ms[i - 1]! >= PAUSA_LARGA_MS) return i
  return 0
}

/** `piezas` del turno, en orden; `p0` = `clasificarP0(...).porPieza`. */
export function p0ComoGrader(piezas: readonly PiezaEspejo[], p0: readonly PiezaP0[]): P0Grader {
  const reales = piezas.filter((p) => p.cantidad > 0)
  const i = trasPausaLarga(reales.map((p) => Date.parse(p.ts)))
  const desde = reales[i]?.ts ?? ''
  const out: P0Grader = { pausa: i > 0 ? reales[i - 1]!.ts.slice(11, 16) : null, pz: { t: 0, p: 0 }, kg: { t: 0, p: 0 }, motivos: [], est: 0 }
  for (const p of reales) {
    const tras = p.ts >= desde
    const kg = p.gate > 0 ? p.pesoKg ?? 0 : 0
    out.pz.t += p.cantidad
    out.kg.t += kg
    if (tras) { out.pz.p += p.cantidad; out.kg.p += kg }
  }
  out.kg = { t: Math.round(out.kg.t), p: Math.round(out.kg.p) }
  const sumar = (l: LineaP0[], r: string, q: PiezaP0) => {
    let x = l.find((y) => y.r === r)
    if (!x) { x = { r, t: 0, p: 0 }; l.push(x) }
    x.t += q.cantidad
    if (q.ts >= desde) x.p += q.cantidad
  }
  const det: LineaP0[] = []
  for (const r of [FUERA, FOTO, JUNTA, PUERTA]) out.motivos.push({ r, t: 0, p: 0 })
  for (const q of p0) {
    if (!(q.cantidad > 0)) continue
    const r = motivoDe(q)
    sumar(out.motivos, r, q)
    if (r === FUERA) sumar(det, detalleDe(q), q)
    if (!q.motivo) out.est += q.cantidad
  }
  if (det.length > 0) out.motivos[0]!.det = det.sort((a, b) => b.t - a.t)
  return out
}
