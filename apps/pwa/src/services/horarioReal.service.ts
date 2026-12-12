/**
 * Lectura de la semana real de Shoplogix para la rueda de ventanas. Solo lee.
 *
 * Una query de rango sobre los docs padre de la línea (≈12 docs por semana). Se
 * pide desde el domingo anterior porque la primera noche (lunes 00:00) puede
 * quedar fechada el día antes; lo que cae fuera de la semana se recorta al pintar.
 */

import { listShoplogixShiftParentsForRange } from './shoplogix/shoplogixShift.service'
import { dateKeyUTC, sumarDias, tramosDeTurnos, type LineaShoplogix, type TramoProduccion } from './horarioReal'

export interface SemanaShoplogix {
  tramos: TramoProduccion[]
  /** Turnos leídos, con o sin tramo usable. 0 = la línea no tiene datos esa semana. */
  turnos: number
}

/** `null` ante error de red o permisos. */
export async function cargarSemanaShoplogix(linea: LineaShoplogix, lunes: Date): Promise<SemanaShoplogix | null> {
  const padres = await listShoplogixShiftParentsForRange(
    dateKeyUTC(sumarDias(lunes, -1)),
    dateKeyUTC(sumarDias(lunes, 6)),
    linea,
  )
  if (!padres) return null
  return { tramos: tramosDeTurnos(padres), turnos: padres.length }
}
