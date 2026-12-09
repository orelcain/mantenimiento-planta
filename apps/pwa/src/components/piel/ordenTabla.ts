/**
 * Lógica del orden de tablas (pura + el hook). Los componentes están en `TablaOrdenable.tsx`.
 * - `ordena()`: puro. Copia, no muta. Vacíos (null, undefined, '') siempre al final, en los dos sentidos.
 *   Números por valor; textos con `localeCompare('es', { numeric: true })` (códigos SAP y fechas ISO
 *   quedan bien). Estable: a igual valor manda el orden de entrada.
 * - `useOrden()`: estado del orden. `null` = el orden con que llegan las filas (el inicial de cada tabla).
 *   Tocar una columna la ordena en su sentido natural (números de mayor a menor, textos A→Z); tocarla
 *   otra vez invierte; la tercera vuelve al orden inicial.
 */
import { useState } from 'react'

export type SentidoOrden = 'asc' | 'desc'
export type ValorOrden = number | string | null | undefined
export interface EstadoOrden {
  id: string
  sentido: SentidoOrden
}

/** Una lista con más filas que esto lleva buscador. */
export const UMBRAL_BUSQUEDA = 15

const vacio = (v: ValorOrden) => v === null || v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v))

function compara(a: ValorOrden, b: ValorOrden): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a).localeCompare(String(b), 'es', { numeric: true, sensitivity: 'base' })
}

export function ordena<T>(filas: readonly T[], valor: (fila: T) => ValorOrden, sentido: SentidoOrden): T[] {
  const signo = sentido === 'asc' ? 1 : -1
  return filas
    .map((fila, i) => ({ fila, i, v: valor(fila) }))
    .sort((x, y) => {
      const vx = vacio(x.v)
      const vy = vacio(y.v)
      if (vx || vy) return vx === vy ? x.i - y.i : vx ? 1 : -1
      return compara(x.v, y.v) * signo || x.i - y.i
    })
    .map((x) => x.fila)
}

/** Siguiente estado al tocar la columna `id` (sentido natural → inverso → orden inicial). */
export function siguienteOrden(actual: EstadoOrden | null, id: string, natural: SentidoOrden): EstadoOrden | null {
  if (!actual || actual.id !== id) return { id, sentido: natural }
  if (actual.sentido === natural) return { id, sentido: natural === 'asc' ? 'desc' : 'asc' }
  return null
}

export interface ColumnaOrden<T> {
  id: string
  /** Valor crudo para ordenar (número, texto o fecha ISO), nunca el texto ya formateado. Sin él, no se ordena. */
  valor?: (fila: T) => ValorOrden
  /** Números: de mayor a menor al primer toque. */
  numero?: boolean
}

export function useOrden<T>(filas: readonly T[], columnas: readonly ColumnaOrden<T>[], inicial: EstadoOrden | null = null) {
  const [orden, setOrden] = useState<EstadoOrden | null>(inicial)
  const columna = orden ? columnas.find((c) => c.id === orden.id) : undefined
  const ordenadas = orden && columna?.valor ? ordena(filas, columna.valor, orden.sentido) : [...filas]
  const alternar = (id: string) => {
    const c = columnas.find((x) => x.id === id)
    setOrden((o) => siguienteOrden(o, id, c?.numero ? 'desc' : 'asc'))
  }
  const sentidoDe = (id: string): SentidoOrden | null => (orden?.id === id ? orden.sentido : null)
  return { ordenadas, orden, alternar, sentidoDe }
}
