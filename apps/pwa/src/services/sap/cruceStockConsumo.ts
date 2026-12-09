/**
 * Cruce PURO de MB52 (stock) con MB51 (movimientos), solo repuestos ZREP: el tipo de material viene en el MB52.
 * «Sin movimiento» = ninguna fila en el MB51, de ninguna clase. No significa que sobre: puede ser un repuesto crítico.
 */
import type { AnalisisMb51, ConsumoMaterial } from './analisisMb51'
import { redondea2, type AnalisisMb52, type MaterialStock } from './analisisMb52'

const TIPO_REPUESTO = 'ZREP'

/** Días distintos con salida para que un repuesto en cero sea prioritario. PROPUESTO: falta que se apruebe. */
export const DIAS_SALIDA_PRIORITARIO = 3

export interface RepuestoEnCero extends ConsumoMaterial {
  prioritario: boolean
}

export interface CruceStockConsumo {
  /** Primera fecha del MB51: «sin movimiento» vale desde aquí. */
  desde: string | null
  zrepEnCero: number
  /** ZREP en cero con consumo neto > 0: más días con salida primero, luego mayor valor. */
  enCeroConConsumo: RepuestoEnCero[]
  prioritarios: number
  /** ZREP con stock y sin ningún movimiento, de mayor a menor valor. */
  sinMovimiento: MaterialStock[]
  valorSinMovimiento: number | null
}

export function cruzaStockConsumo(mb52: AnalisisMb52, mb51: AnalisisMb51): CruceStockConsumo {
  const consumoDe = new Map(mb51.materiales.map((m) => [m.material, m]))
  const zrep = mb52.materiales.filter((m) => m.tipo === TIPO_REPUESTO)
  const enCero = zrep.filter((m) => m.cantidad === 0)

  const enCeroConConsumo: RepuestoEnCero[] = []
  for (const m of enCero) {
    const c = consumoDe.get(m.material)
    if (!c || c.cantidad <= 0) continue
    enCeroConConsumo.push({
      ...c,
      descripcion: m.descripcion || c.descripcion,
      prioritario: c.diasConSalida >= DIAS_SALIDA_PRIORITARIO,
    })
  }
  enCeroConConsumo.sort(
    (a, b) =>
      b.diasConSalida - a.diasConSalida || (b.valor ?? 0) - (a.valor ?? 0) || a.material.localeCompare(b.material),
  )

  // `mb52.materiales` ya viene de mayor a menor valor.
  const sinMovimiento = zrep.filter((m) => m.cantidad > 0 && !mb51.conMovimiento.has(m.material))

  return {
    desde: mb51.desde,
    zrepEnCero: enCero.length,
    enCeroConConsumo,
    prioritarios: enCeroConConsumo.filter((m) => m.prioritario).length,
    sinMovimiento,
    valorSinMovimiento: mb52.valorTotal === null ? null : redondea2(sinMovimiento.reduce((s, m) => s + (m.valor ?? 0), 0)),
  }
}
