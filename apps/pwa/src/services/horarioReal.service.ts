/**
 * Lectura de la semana real de Shoplogix para la rueda de ventanas. Solo lee.
 *
 * Una query de rango sobre los docs padre de la línea (≈12 por semana) y, por
 * cada turno, los estados de sus máquinas (última pieza y colaciones). Se pide
 * desde el domingo anterior porque la primera noche (lunes 00:00) puede quedar
 * fechada el día antes; lo que cae fuera de la semana se recorta al pintar.
 * Turnos congelados salen del caché local cuando están completos.
 */

import { listShiftMachineStates, listShoplogixShiftParentsForRange } from './shoplogix/shoplogixShift.service'
import {
  dateKeyUTC,
  lineaDeMaquina,
  maquinasShoplogixDe,
  sumarDias,
  tramoDeTurno,
  tramosDeEstados,
  type TramoProduccion,
} from './horarioReal'

export interface SemanaShoplogix {
  tramos: TramoProduccion[]
  colaciones: TramoProduccion[]
  /** Turnos leídos, con o sin producción. 0 = la línea no tiene datos esa semana. */
  turnos: number
  /** Turnos resueltos con la última pieza de la máquina (el resto, con la ventana de la línea). */
  conUltimaPieza: number
}

/** `null` si la máquina no está enlazada o ante error de red o permisos. */
export async function cargarSemanaShoplogix(maquinaId: string, lunes: Date): Promise<SemanaShoplogix | null> {
  const linea = lineaDeMaquina(maquinaId)
  if (!linea) return null
  const padres = await listShoplogixShiftParentsForRange(
    dateKeyUTC(sumarDias(lunes, -1)),
    dateKeyUTC(sumarDias(lunes, 6)),
    linea,
  )
  if (!padres) return null

  const ids = new Set(maquinasShoplogixDe(maquinaId))
  const porTurno = await Promise.all(
    padres.map((p) => listShiftMachineStates(linea, `${p.dateKey}_${p.shiftId}`)),
  )

  const tramos: TramoProduccion[] = []
  const colaciones: TramoProduccion[] = []
  let conUltimaPieza = 0
  padres.forEach((padre, i) => {
    const maquinas = (porTurno[i] ?? []).filter((m) => ids.has(m.machineid))
    const conDatos = maquinas.some((m) => m.states.length > 0)
    if (conDatos) {
      // Con estados manda la máquina, también si ese turno no produjo: estuvo libre.
      const r = tramosDeEstados(maquinas.map((m) => m.states))
      if (r.produccion) {
        tramos.push(r.produccion)
        colaciones.push(...r.colaciones)
      }
      conUltimaPieza++
      return
    }
    // Doc viejo o sin estados de esa máquina: la ventana de la línea.
    const t = tramoDeTurno(padre)
    if (t) tramos.push(t)
  })

  return { tramos, colaciones, turnos: padres.length, conUltimaPieza }
}
