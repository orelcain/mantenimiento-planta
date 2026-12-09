/**
 * Período único del «Análisis» de SAP: del 01-01 del año de «datos al» hasta «datos al», cada reporte con su fecha
 * propia (IW29 Fe.notif., IW39 Fe.inic.extrema, MB51 Fecha contabiliz.). Puro.
 */
import { celda, indice } from './analisisMb52'

export interface Periodo {
  desde: string
  hasta: string
}

export function periodoDe(datosAl: string): Periodo {
  return { desde: `${datosAl.slice(0, 4)}-01-01`, hasta: datosAl }
}

export function enPeriodo(fecha: string | null, p: Periodo): boolean {
  return fecha !== null && fecha >= p.desde && fecha <= p.hasta
}

/** Deja solo las filas cuya fecha (primera variante que calce) cae en el período. Sin la columna, no filtra. */
export function filasEnPeriodo(
  columnas: readonly string[],
  filas: readonly string[][],
  variantesFecha: readonly string[],
  p: Periodo,
): readonly string[][] {
  const i = indice(columnas, variantesFecha)
  return i === -1 ? filas : filas.filter((f) => enPeriodo(celda(f, i), p))
}
