/**
 * La lectura de Shoplogix de mitad de minuto (07-12, Orel: el monitor lo más al día posible). El pulso programado lee cada 60 s;
 * a los 30 s de la última lectura, una pantalla a la vista pide otra. El resultado llega a todas por el doc chico `vivo/pulso`
 * y les corre el plazo, así que normalmente pregunta una sola. Sin nadie mirando no se gasta nada.
 */
import { useEffect, useState } from 'react'
import { refrescarPulso, subscribePulsoVivo, type PulsoVivoDoc } from '@/services/shoplogix/publicShiftMonitor.service'

export const RELEER_MS = 30_000
/** Azar para que dos pantallas no pregunten a la vez. */
const AZAR_MS = 4_000

/** Cuánto falta para releer, desde la hora de la última lectura. Nunca menos de 1 s ni más de 30 (reloj del equipo corrido). */
export function esperaMs(ultimaAt: string | null | undefined, ahoraMs: number): number {
  const falta = Date.parse(ultimaAt ?? '') + RELEER_MS - ahoraMs
  return Number.isFinite(falta) ? Math.min(RELEER_MS, Math.max(1_000, falta)) : RELEER_MS
}

export function usePulsoVivo(token: string | undefined, turnoVivo: boolean, pulsoAt: string | null | undefined): PulsoVivoDoc | null {
  const [doc, setDoc] = useState<PulsoVivoDoc | null>(null)
  useEffect(() => {
    if (!token || !turnoVivo) return
    const baja = subscribePulsoVivo(token, setDoc)
    return () => { baja(); setDoc(null) }
  }, [token, turnoVivo])

  const ultima = [pulsoAt, doc?.pulse?.at].filter((x): x is string => !!x).sort().pop() ?? null
  useEffect(() => {
    if (!token || !turnoVivo) return
    let t: ReturnType<typeof setTimeout>
    const programar = (ms: number) => {
      t = setTimeout(() => {
        if (document.visibilityState === 'visible') void refrescarPulso(token, true)
        /* Si la lectura no llega (falla o pestaña oculta), otra vuelta en un minuto: nunca una ráfaga. */
        programar(RELEER_MS * 2)
      }, ms + Math.random() * AZAR_MS)
    }
    programar(esperaMs(ultima, Date.now()))
    return () => clearTimeout(t)
  }, [token, turnoVivo, ultima])
  return doc
}
