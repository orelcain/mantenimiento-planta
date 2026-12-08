/**
 * «Ritmo en vivo» y «Gates y P0» completos en una pantalla de PC (Orel, 07-12). Con `data-una-pantalla` en el monitor todo se aprieta y el
 * acumulado de «Ritmo en vivo» toma el alto que sobra. Bajo 850 px de alto no caben las dos cosas: queda como siempre.
 */
import { createContext, useContext, useLayoutEffect, useState } from 'react'

const CONSULTA = '(min-width: 1600px) and (min-height: 850px) and (max-height: 1500px)'
const ACUM_MIN = 80
const ACUM_MAX = 290
const AIRE_ABAJO = 8

/** true si el monitor va en modo una pantalla. Lo pone `MonitorV2`. */
export const UnaPantallaCtx = createContext(false)
export const useUnaPantalla = () => useContext(UnaPantallaCtx)

/** El alto del acumulado para que «Gates y P0» (`[data-gates]`) termine justo al borde de abajo de la ventana. */
export const altoQueCabe = (acum: number, ventana: number, finGates: number): number =>
  Math.round(Math.min(ACUM_MAX, Math.max(ACUM_MIN, acum + ventana - AIRE_ABAJO - finGates)))

export function useCabeEnPantalla(hayGates: boolean): boolean {
  const [cabe, setCabe] = useState(false)
  useLayoutEffect(() => {
    const m = window.matchMedia?.(CONSULTA)
    if (!m) return
    const f = () => setCabe(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return cabe && hayGates
}

/** null fuera del modo una pantalla. */
export function useAcumPantalla(): number | null {
  const una = useUnaPantalla()
  const [acum, setAcum] = useState(ACUM_MIN)
  useLayoutEffect(() => {
    const raiz = una ? document.querySelector('[data-una-pantalla]') : null
    if (!raiz) return
    const medir = () => {
      const g = raiz.querySelector('[data-gates]')
      if (!g) return
      const fin = g.getBoundingClientRect().bottom + window.scrollY
      setAcum((a) => { const n = altoQueCabe(a, window.innerHeight, fin); return Math.abs(n - a) < 3 ? a : n })
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(raiz)
    window.addEventListener('resize', medir)
    return () => { ro.disconnect(); window.removeEventListener('resize', medir) }
  }, [una])
  return una ? acum : null
}
