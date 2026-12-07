/**
 * El Grader en el MISMO reloj que la Baader (opción A, Orel 07-12): sus piezas en el instante reproducido `tMs`. El doc público
 * trae conteos por minuto, así que dentro del minuto se reparten parejas. Nunca pasa de lo leído (`piezas`).
 */
import type { CuadroReloj } from './useRelojDeDatos'
import { DESFASE_GRADER_MIN, type GraderMinutos, type PuntoEje } from './tarjetasEvDatos'

const MIN_MS = 60_000
/** Con lo leído más adelante que esto, el reloj de la Baader está parado (Shoplogix caído): vale lo leído, sin animar. */
export const ADELANTO_MAX_MIN = 6

/** Piezas del Grader hasta `tMs` (hora de planta). */
export function graderEn(min: Pick<GraderMinutos, 't0Min' | 'n'>, piezas: number, tMs: number): number {
  const t = tMs / MIN_MS - min.t0Min
  let ult = min.n.length - 1
  while (ult >= 0 && !(min.n[ult]! > 0)) ult--
  if (!Number.isFinite(t) || ult + 1 - t > ADELANTO_MAX_MIN) return piezas
  let v = 0
  for (let i = 0; i <= ult && i < t; i++) v += Math.floor(min.n[i]! * Math.min(1, t - i) + 0.5)
  return Math.min(piezas, v)
}

/**
 * La línea del Grader de «Ritmo en vivo» en el mismo instante que la tarjeta: cortada en `tMs` (en el eje, `DESFASE_GRADER_MIN`
 * antes) y con la MISMA cifra en la punta (`graderEn`). Sin `tMs`, o con todo lo leído ya reproducido, la línea entera.
 */
export function graderHasta(a: { curva: readonly PuntoEje[]; total: number; min: Pick<GraderMinutos, 't0Min' | 'n'>; iniMs: number; tMs: number | null }): { curva: readonly PuntoEje[]; v: number } {
  if (a.tMs == null) return { curva: a.curva, v: a.total }
  const v = graderEn(a.min, a.total, a.tMs)
  if (v >= a.total) return { curva: a.curva, v: a.total }
  const punta = (a.tMs - a.iniMs) / MIN_MS - DESFASE_GRADER_MIN
  const antes = a.curva.filter((q) => q.min < punta)
  return { curva: antes.length > 0 ? [...antes, { min: punta, v }] : [{ min: a.curva[0]?.min ?? 0, v }], v }
}

/** El instante reproducido de un cuadro de la cola; null sin reproducción. */
export function tDelCuadro(c: CuadroReloj): number | null {
  return c.rep && c.previa?.atMs != null ? c.previa.atMs + c.frac * MIN_MS : null
}
