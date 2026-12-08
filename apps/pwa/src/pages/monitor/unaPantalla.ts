/**
 * El monitor en una pantalla de PC (Orel, 07-12 y 08-12): mide la ventana y aprieta lo necesario para mostrar lo máximo sin desplazarse.
 * - `todo`: las 4 tarjetas, «Ritmo en vivo» y «Gates y P0» en la misma pantalla.
 * - `primera`: no caben las tres cosas; las tarjetas y «Ritmo en vivo» cierran la primera pantalla y «Gates y P0» va en la siguiente.
 * - `normal`: celular, tableta y ventanas tan altas que cabe sin apretar.
 * `apretado` es el segundo grado (filas más bajas). El acumulado de «Ritmo en vivo» toma el alto que sobra.
 */
import { createContext, useContext, useLayoutEffect, useState, type RefObject } from 'react'

export interface ModoPantalla { alcance: 'normal' | 'todo' | 'primera'; apretado: boolean }
export interface Ventana { ancho: number; alto: number; /** Mouse o panel táctil (no dedo). */ puntero: boolean; tarjetas: boolean; gates: boolean; /** Hay una banda de parada sobre las tarjetas. */ banda?: boolean }

const NORMAL: ModoPantalla = { alcance: 'normal', apretado: false }
/** Medidos el 08-12 con un turno real: bajo estos altos el contenido, ya en su mínimo, no cabe. */
const ANCHO_PC = 1024
const ANCHO_TODO = 1280
const ANCHO_SIN_DUDA = 1600
const ALTO_TODO = 725
const ALTO_TODO_HOLGADO = 900
const ALTO_PRIMERA_HOLGADO = 800
const ALTO_SIN_APRETAR = 1500
/** Fijo, no medido: apretada la banda es más baja, y medirla hacía oscilar el modo. */
const ALTO_BANDA = 60

/** Solo depende de la ventana y de la banda (nunca de lo que el propio modo cambia): no oscila. La banda aprieta, no cambia el alcance. */
export function modoDePantalla({ ancho, alto, puntero, tarjetas, gates, banda = false }: Ventana): ModoPantalla {
  if (!tarjetas || ancho < ANCHO_PC || alto > ALTO_SIN_APRETAR || (!puntero && ancho < ANCHO_SIN_DUDA)) return NORMAL
  const libre = alto - (banda ? ALTO_BANDA : 0)
  return gates && ancho >= ANCHO_TODO && alto >= ALTO_TODO
    ? { alcance: 'todo', apretado: libre < ALTO_TODO_HOLGADO }
    : { alcance: 'primera', apretado: libre < ALTO_PRIMERA_HOLGADO }
}

const ACUM_MIN = 80
const ACUM_MIN_APRETADO = 40
const ACUM_MAX = 290
const ACUM_MAX_PRIMERA = 420
const AIRE_ABAJO = 8

/** Lo pone `MonitorV2`. */
export const ModoPantallaCtx = createContext<ModoPantalla>(NORMAL)
export const useModoPantalla = () => useContext(ModoPantallaCtx)

/** El alto del acumulado para que el bloque que cierra la pantalla termine justo al borde de abajo de la ventana. */
export const altoQueCabe = (acum: number, ventana: number, fin: number, min = ACUM_MIN, max = ACUM_MAX): number =>
  Math.round(Math.min(max, Math.max(min, acum + ventana - AIRE_ABAJO - fin)))

export function useMedirModo(raiz: RefObject<HTMLElement>, tarjetas: boolean, gates: boolean): ModoPantalla {
  const [modo, setModo] = useState(NORMAL)
  useLayoutEffect(() => {
    const fino = window.matchMedia?.('(pointer: fine)')
    const medir = () => {
      const banda = raiz.current?.querySelector('.rv-banda') != null
      const m = modoDePantalla({ ancho: window.innerWidth, alto: window.innerHeight, puntero: !!fino?.matches, tarjetas, gates, banda })
      setModo((a) => (a.alcance === m.alcance && a.apretado === m.apretado ? a : m))
    }
    medir()
    const ro = typeof ResizeObserver === 'undefined' || !raiz.current ? null : new ResizeObserver(medir)
    if (raiz.current) ro?.observe(raiz.current)
    window.addEventListener('resize', medir)
    return () => { ro?.disconnect(); window.removeEventListener('resize', medir) }
  }, [raiz, tarjetas, gates])
  return modo
}

/** null en modo normal. */
export function useAcumPantalla(): number | null {
  const { alcance, apretado } = useModoPantalla()
  const min = apretado ? ACUM_MIN_APRETADO : ACUM_MIN
  const [acum, setAcum] = useState(min)
  useLayoutEffect(() => {
    const raiz = alcance === 'normal' ? null : document.querySelector('[data-una-pantalla]')
    if (!raiz) return
    const medir = () => {
      const g = raiz.querySelector(alcance === 'todo' ? '[data-gates]' : '.rv-grafico')
      if (!g) return
      const fin = g.getBoundingClientRect().bottom + window.scrollY
      setAcum((a) => { const n = altoQueCabe(a, window.innerHeight, fin, min, alcance === 'todo' ? ACUM_MAX : ACUM_MAX_PRIMERA); return Math.abs(n - a) < 3 ? a : n })
    }
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(raiz)
    window.addEventListener('resize', medir)
    return () => { ro.disconnect(); window.removeEventListener('resize', medir) }
  }, [alcance, min])
  return alcance === 'normal' ? null : Math.max(min, acum)
}
