/**
 * El Grader en el MISMO reloj que la Baader (opción A, Orel 07-12): sus piezas en el instante reproducido `tMs`. El doc público
 * trae conteos por minuto, así que dentro del minuto se reparten parejas. Nunca pasa de lo leído (`piezas`).
 */
import type { CuadroReloj } from './useRelojDeDatos'
import type { GraderMinutos } from './tarjetasEvDatos'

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

/** El instante reproducido de un cuadro de la cola; null sin reproducción. */
export function tDelCuadro(c: CuadroReloj): number | null {
  return c.rep && c.previa?.atMs != null ? c.previa.atMs + c.frac * MIN_MS : null
}
