/**
 * useSapDeParte — de números de parte del catálogo (fabricante) al SAP y stock del maestro.
 *
 * Encadena `useRepuestosExistentes` (nº de fabricante → repuesto con su SAP) y `useRepuestosByCodigos`
 * (SAP → stock en `bodega`). `repuestos` y `bodega` piden sesión: con `activo = false` no consulta nada.
 */
import { useMemo } from 'react'
import { useRepuestosExistentes } from './useRepuestosExistentes'
import { useRepuestosByCodigos } from './useRepuestosByCodigos'
import { normCodigo } from '@/utils/repuestos/normCodigo'

export interface SapDeParte { sap: string; stock?: number; ubicacion?: string }

export function useSapDeParte(partes: readonly string[], activo: boolean): { porParte: Map<string, SapDeParte | null>; cargando: boolean } {
  const { existentes, loading } = useRepuestosExistentes(activo ? [...partes] : [])
  const saps = useMemo(() => [...existentes.values()].map(x => x?.codigoSAP ?? '').filter(Boolean), [existentes])
  const { bySap, loading: cargandoStock } = useRepuestosByCodigos(saps)
  const porParte = useMemo(() => {
    const m = new Map<string, SapDeParte | null>()
    for (const [parte, r] of existentes) {
      if (!r || !r.codigoSAP) { m.set(parte, null); continue }
      const b = bySap.get(r.codigoSAP)
      m.set(parte, { sap: r.codigoSAP, stock: b?.stockFisico, ubicacion: b?.ubicacion })
    }
    return m
  }, [existentes, bySap])
  return { porParte, cargando: loading || cargandoStock }
}

export { normCodigo }
