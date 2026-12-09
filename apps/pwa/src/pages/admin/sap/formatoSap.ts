/** Formatos compartidos por las vistas del «Análisis» de SAP. */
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

export const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MESES_LARGOS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/** «2026-05» → «mayo 2026»; sin año → «mayo». */
export function nombreMes(mes: string, conAnio = true): string {
  const nombre = MESES_LARGOS[Number(mes.slice(5, 7)) - 1] ?? mes
  return conAnio ? `${nombre} ${mes.slice(0, 4)}` : nombre
}

export const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
