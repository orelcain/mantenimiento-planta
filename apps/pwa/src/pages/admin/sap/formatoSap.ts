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
