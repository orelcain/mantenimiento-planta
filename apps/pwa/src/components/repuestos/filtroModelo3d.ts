/**
 * Filtro «Con modelo 3D» del hub de Repuestos (lógica pura).
 * Qué piezas tienen modelo lo dice `data/modelos3d.ts` (por nº de fabricante o SAP).
 */
import { modelo3dDe } from '@/data/modelos3d'
import { esDespiece } from '@/hooks/repuestos/filtrosDeRepuestos'

interface FilaConCodigos {
  rowKey: string
  codigoFabricante?: string | null
  codigoSAP?: string | null
}

/** `rowKey` de las filas que tienen modelo 3D. */
export function clavesConModelo3d(filas: readonly FilaConCodigos[]): Set<string> {
  const s = new Set<string>()
  for (const r of filas) if (modelo3dDe(r.codigoFabricante, r.codigoSAP)) s.add(r.rowKey)
  return s
}

/**
 * El foco «solo con SAP» (por defecto) no rige con el filtro 3D puesto: las piezas modeladas
 * suelen ser de despiece sin SAP y el filtro quedaría vacío.
 */
export function ocultoPorFocoSap(r: Parameters<typeof esDespiece>[0], repSoloSap: boolean, repCon3d: boolean): boolean {
  return repSoloSap && !repCon3d && esDespiece(r)
}
