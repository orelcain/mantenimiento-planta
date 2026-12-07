/**
 * «Con movimiento»: quien mira pide ver moverse el monitor aunque su equipo pida «reducir movimiento». Se guarda en el aparato y vale para
 * todas las tarjetas: `useMovimientoReducido` la descuenta, y el CSS la lee en `html[data-movimiento]`.
 */
import { useSyncExternalStore } from 'react'

/** La misma clave del botón anterior («Con caída»): quien ya lo había activado no lo pierde. */
const CLAVE = 'monitor-gates-con-caida'
const leer = () => { try { return globalThis.localStorage?.getItem(CLAVE) === '1' } catch { return false } }
const marcar = (v: boolean) => { if (typeof document !== 'undefined') document.documentElement.toggleAttribute('data-movimiento', v) }

let pedido = leer()
const oyentes = new Set<() => void>()
marcar(pedido)

export const movimientoPedido = (): boolean => pedido
export function alternarMovimiento(): void {
  pedido = !pedido
  try { globalThis.localStorage?.setItem(CLAVE, pedido ? '1' : '0') } catch { /* sin almacenamiento: queda en memoria */ }
  marcar(pedido)
  oyentes.forEach((f) => f())
}
const suscribir = (f: () => void) => { oyentes.add(f); return () => { oyentes.delete(f) } }
export const useMovimientoPedido = (): boolean => useSyncExternalStore(suscribir, movimientoPedido, () => false)
