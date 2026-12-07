/**
 * Los datos «a la vista» de las tarjetas de Eviscerado (opción B, Orel 07-12): cada tarjeta lleva su cifra, un veredicto y
 * cuatro datos que la explican. Horas en wall-clock-as-UTC, como el resto del monitor.
 */
const MIN_MS = 60_000

/** Piezas por minuto que hacen falta desde ahora para llegar a la meta; 0 si ya se cumplió, null sin meta o sin tiempo. */
export function ritmoNecesario(meta: number | null, hechas: number, ahoraMs: number, finMs: number): number | null {
  if (!meta) return null
  const falta = meta - hechas
  if (falta <= 0) return 0
  const min = (finMs - ahoraMs) / MIN_MS
  return min >= 1 ? falta / min : null
}

/** Avance de la meta contra el avance del turno, en % enteros; null sin meta o sin ventana. */
export function avanceDelTurno(meta: number | null, hechas: number, iniMs: number, ahoraMs: number, finMs: number): { metaPct: number; turnoPct: number } | null {
  if (!meta || !(finMs > iniMs)) return null
  const turno = Math.min(1, Math.max(0, (ahoraMs - iniMs) / (finMs - iniMs)))
  return { metaPct: Math.round((hechas / meta) * 100), turnoPct: Math.round(turno * 100) }
}

/** «4 h 59» o «37 min» hasta el cierre; null si ya pasó. */
export function quedanTxt(ahoraMs: number, finMs: number): string | null {
  const min = Math.floor((finMs - ahoraMs) / MIN_MS)
  if (!(min > 0)) return null
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${min} min`
}
