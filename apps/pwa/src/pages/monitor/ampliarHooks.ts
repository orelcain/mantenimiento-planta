/**
 * Hooks del patrón exprés / ampliado del monitor v2 (medios, cuenta de cifras, entrada escalonada, cierre de la
 * capa). Van aparte de AmpliarV2.tsx para que ese archivo exporte solo componentes (recarga en caliente).
 */
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { movimientoPedido, useMovimientoPedido } from './movimiento'

// ── Medios ───────────────────────────────────────────────────────────────────

export function useEsPc() {
  const q = '(min-width: 1024px)'
  const [pc, setPc] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const f = () => setPc(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return pc
}

/** ¿La ventana mide al menos `px` de ancho? (la vista «Eje del turno» del monitor empieza en 1280). */
export function useAnchoMin(px: number) {
  const q = `(min-width: ${px}px)`
  const [ok, setOk] = useState(() => typeof window !== 'undefined' && window.matchMedia(q).matches)
  useEffect(() => {
    const m = window.matchMedia(q)
    const f = () => setOk(m.matches)
    f()
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [q])
  return ok
}

/** Medida de un elemento, al día con su tamaño (lo usan los lienzos SVG de «El turno» y del Duelo en PC). */
export function useTamano() {
  const ref = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const medir = () => setT((a) => (a.w === el.clientWidth && a.h === el.clientHeight ? a : { w: el.clientWidth, h: el.clientHeight }))
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, t] as const
}

/** «Reducir movimiento» del sistema: sin resorte, sin desplazamiento, sin cuentas. */
/** ¿Este equipo pide «reducir movimiento»? Sin descontar «Con movimiento»: solo para decidir si se ofrece el botón. */
export function useSistemaReducido() {
  const q = '(prefers-reduced-motion: reduce)'
  const [r, setR] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(q).matches)
  useEffect(() => {
    const m = window.matchMedia?.(q)
    if (!m) return
    const f = () => setR(m.matches)
    m.addEventListener('change', f)
    return () => m.removeEventListener('change', f)
  }, [])
  return r
}

/** El equipo pide menos movimiento y quien mira no pidió «Con movimiento». */
export function useMovimientoReducido() {
  const sistema = useSistemaReducido()
  const pedido = useMovimientoPedido()
  return sistema && !pedido
}

/** Cierra la capa (o la hoja) en la que está el contenido: «ver ›» en el gráfico del turno necesita bajar el telón. */
export const CapaCtx = createContext<(() => void) | null>(null)
export const useCerrarCapa = () => useContext(CapaCtx)

/** Abre el ampliado de la tarjeta en la que está el contenido (p. ej. «Turno ›» de la tira exprés). */
export const AbrirCtx = createContext<(() => void) | null>(null)
export const useAbrirAmpliado = () => useContext(AbrirCtx)

/**
 * Abrir el ampliado por pedido ajeno: cuando `clave` CAMBIA (no al montar) y no es vacía, llama a `abrir` tras 400 ms,
 * para que la capa/hoja que lo pidió termine de cerrarse (dos hojas a la vez dejarían el scroll de la página bloqueado).
 * Es el «ver ›» de una parada en Camino a la meta.
 */
export function useAbrirPorClave(clave: string | null | undefined, abrir: () => void) {
  const vista = useRef(clave)
  const abrirRef = useRef(abrir)
  abrirRef.current = abrir
  useEffect(() => {
    if (clave === vista.current) return
    vista.current = clave
    if (!clave) return
    const id = setTimeout(() => abrirRef.current(), 400)
    return () => clearTimeout(id)
  }, [clave])
}

// ── Cifras que cuentan ───────────────────────────────────────────────────────

/**
 * La cifra a mostrar: cuenta de la anterior a la nueva en ~600 ms (ease-out cúbico), SOLO cuando el dato cambia
 * de verdad (nunca al montar, nunca en un refresco con el mismo valor). Con reducir movimiento cambia en seco.
 */
export function useCuentaCifra(valor: number, durMs = 600): number {
  const reducido = useMovimientoReducido()
  const [mostrado, setMostrado] = useState(valor)
  const mostradoRef = useRef(valor)
  const previo = useRef(valor)
  mostradoRef.current = mostrado
  useEffect(() => {
    if (previo.current === valor) return
    previo.current = valor
    const desde = mostradoRef.current
    if (reducido || !Number.isFinite(desde) || !Number.isFinite(valor)) { setMostrado(valor); return }
    const t0 = performance.now()
    let raf = 0
    const paso = (t: number) => {
      const p = Math.min(1, (t - t0) / durMs)
      setMostrado(Math.round(desde + (valor - desde) * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(paso)
    }
    raf = requestAnimationFrame(paso)
    return () => cancelAnimationFrame(raf)
  }, [valor, reducido, durMs])
  return mostrado
}


// ── Entrada escalonada ───────────────────────────────────────────────────────

/**
 * Las tarjetas entran una tras otra (opacity + translateY 8 px, 35 ms entre cada una, a lo más 5 escalones: DESIGN.md §8) al montar la
 * pestaña. La clase se quita sola: un refresco de datos no vuelve a animar nada. Sin reducir movimiento.
 */
export function useEntradaEscalonada(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const raiz = ref.current
    if (!raiz || (!movimientoPedido() && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) return
    const items = Array.from(raiz.querySelectorAll<HTMLElement>('.v2-tarjeta, .v2-clasico > section, .v2-ritmo > section'))
    items.forEach((el, i) => {
      el.style.setProperty('--k', String(Math.min(i, 4)))
      el.classList.add('v2-entra')
    })
    const id = setTimeout(() => items.forEach((el) => { el.classList.remove('v2-entra'); el.style.removeProperty('--k') }), 1200)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo al montar la pestaña
  }, [])
}

