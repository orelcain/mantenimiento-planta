/**
 * Línea de vida de un repuesto: su stock de bodega en el período, reconstruido hacia atrás desde el stock de hoy
 * (MB52) con los movimientos del MB51. Puro.
 */
import type { MovimientoMaterial } from './analisisMb51'

export interface PuntoVida {
  fecha: string
  /** Neto del día para esa clase de movimiento y orden: + entra, − sale. */
  cantidad: number
  /** Stock después del movimiento. */
  stock: number
  clase: string
  orden: string
  /** Clase de la orden (ZA30, ZA31…) si el movimiento va a una orden. */
  claseOrden: string
}

export interface LineaDeVida {
  /** Stock al comienzo del período. */
  inicial: number
  puntos: PuntoVida[]
  entradas: number
  salidas: number
  /** Desde cuándo está en cero sin volver a subir; null si hoy tiene stock. */
  enCeroDesde: string | null
}

const redondea = (n: number) => Math.round(n * 1e6) / 1e6

/** `claseDe` da la clase de una orden; los traspasos que se anulan el mismo día no se dibujan. */
export function lineaDeVida(
  movimientos: readonly MovimientoMaterial[],
  stockHoy: number,
  claseDe: (orden: string) => string | undefined,
): LineaDeVida {
  const netos = new Map<string, PuntoVida>()
  for (const m of movimientos) {
    const clave = `${m.fecha}|${m.clase}|${m.orden}`
    const p = netos.get(clave) ?? { fecha: m.fecha, cantidad: 0, stock: 0, clase: m.clase, orden: m.orden, claseOrden: m.orden ? (claseDe(m.orden) ?? '') : '' }
    p.cantidad += m.cantidad
    netos.set(clave, p)
  }
  const puntos = [...netos.values()]
    .map((p) => ({ ...p, cantidad: redondea(p.cantidad) }))
    .filter((p) => p.cantidad !== 0)
    .sort((x, y) => x.fecha.localeCompare(y.fecha) || y.cantidad - x.cantidad)
  const neto = puntos.reduce((s, p) => s + p.cantidad, 0)
  const inicial = redondea(stockHoy - neto)
  let stock = inicial
  let enCeroDesde: string | null = null
  for (const p of puntos) {
    stock = redondea(stock + p.cantidad)
    p.stock = stock
    if (stock <= 0 && p.cantidad < 0) enCeroDesde = enCeroDesde ?? p.fecha
    if (stock > 0) enCeroDesde = null
  }
  return {
    inicial,
    puntos,
    entradas: redondea(puntos.filter((p) => p.cantidad > 0).reduce((s, p) => s + p.cantidad, 0)),
    salidas: redondea(-puntos.filter((p) => p.cantidad < 0).reduce((s, p) => s + p.cantidad, 0)),
    enCeroDesde: stockHoy <= 0 ? enCeroDesde : null,
  }
}
