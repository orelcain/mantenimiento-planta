/**
 * Precio unitario de un material: valor ÷ cantidad. Ni el MB52 ni el MB51 traen una columna de precio
 * (solo el importe total), así que se calcula aquí, igual en todas las tablas.
 *
 * - Sin valor (null), sin cantidad o cantidad 0 → null: no hay precio que mostrar.
 * - Valor 0 con cantidad → 0: es lo que dice SAP (stock valorado en 0), no se esconde.
 * - Los dos negativos (consumo neto que quedó en devolución) → precio positivo: −40 USD ÷ −4 UN = 10.
 * - Signos opuestos (devolución valorada a otro precio que la salida) → null: el cociente no es un precio.
 */
export function precioUnitario(valor: number | null | undefined, cantidad: number | null | undefined): number | null {
  if (valor === null || valor === undefined || cantidad === null || cantidad === undefined) return null
  if (!Number.isFinite(valor) || !Number.isFinite(cantidad) || cantidad === 0) return null
  const precio = valor / cantidad
  if (precio < 0) return null
  return precio === 0 ? 0 : precio
}
