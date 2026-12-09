/** Formatos compartidos por las vistas del «Análisis» de SAP. */
import { precioUnitario } from '@/services/sap/precioUnitario'

export function cifra(n: number): string {
  return n.toLocaleString('es-CL', { maximumFractionDigits: 0 })
}

export function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

export function valorConMoneda(valor: number, moneda: string | null): string {
  const numero = cifra(valor)
  return moneda ? `${moneda} ${numero}` : numero
}

export function conUnidad(n: number, unidad: string): string {
  return `${n.toLocaleString('es-CL', { maximumFractionDigits: 2 })} ${unidad}`.trim()
}

/** Encabezado de la columna del precio unitario: «USD/UN» (o «Valor/UN» sin moneda). Igual en todas las tablas. */
export function tituloUnitario(moneda: string | null | undefined): string {
  return `${moneda || 'Valor'}/UN`
}

/** Precio unitario: dos decimales bajo 100 (un repuesto de 0,35 no puede leerse «0»), entero desde 100. */
export function unitario(precio: number | null): string {
  if (precio === null) return '—'
  if (precio > 0 && precio < 0.01) return '< 0,01'
  const decimales = precio >= 100 ? 0 : 2
  return precio.toLocaleString('es-CL', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
}

/** En una fila de lista: «12,50 USD/UN»; vacío si no hay precio. */
export function unitarioEnLinea(precio: number | null, moneda: string | null | undefined): string {
  if (precio === null) return ''
  return moneda ? `${unitario(precio)} ${moneda}/UN` : `${unitario(precio)}/UN`
}

/** «usó 4 UN · 12,50 USD/UN» o «devolvió 2 UN · …»; el precio sale de `precioUnitario` (valor ÷ cantidad). */
export function usoConPrecio(x: { cantidad: number; unidad: string; valor: number | null }, moneda: string | null | undefined): string {
  const uso = x.cantidad < 0 ? `devolvió ${conUnidad(-x.cantidad, x.unidad)}` : `usó ${conUnidad(x.cantidad, x.unidad)}`
  const precio = unitarioEnLinea(precioUnitario(x.valor, x.cantidad), moneda)
  return precio ? `${uso} · ${precio}` : uso
}

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «2026-05» → «mayo 2026»; sin año → «mayo». */
export function nombreMes(mes: string, conAnio = true): string {
  const nombre = MESES_LARGOS[Number(mes.slice(5, 7)) - 1] ?? mes
  return conAnio ? `${nombre} ${mes.slice(0, 4)}` : nombre
}

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
