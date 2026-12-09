/**
 * Cruce PURO: gasto por máquina = consumo a órdenes (MB51) × orden (IW39) × máquina principal (IH08) × stock (MB52).
 * Lo que no trae equipo se agrupa por ubicación técnica: nunca se le inventa una máquina.
 */
import type { AnalisisIh08 } from './analisisIh08'
import { maquinaPrincipal } from './analisisIh08'
import type { AnalisisIw39 } from './analisisIw39'
import type { AnalisisMb51 } from './analisisMb51'
import { redondea2, type AnalisisMb52 } from './analisisMb52'

const TIPO_REPUESTO = 'ZREP'

export interface MaterialMaquina {
  material: string
  descripcion: string
  unidad: string
  cantidad: number
  valor: number
  /** Stock de toda la bodega; null si el material no está en el MB52. */
  stock: number | null
  /** Repuesto (ZREP) con uso neto y stock en cero. */
  enCero: boolean
}

export interface GastoMaquina {
  equipo: string
  nombre: string
  ubicacion: string
  valor: number
  ordenes: number
  /** Equipos con gasto que suma la máquina, ella incluida, de mayor a menor. */
  equipos: { equipo: string; nombre: string; valor: number }[]
  /** De mayor a menor valor. */
  materiales: MaterialMaquina[]
  usados: number
  enCero: number
}

export interface GastoUbicacion {
  ubicacion: string
  nombre: string
  valor: number
  ordenes: number
}

export interface GastoPorMaquina {
  total: number
  conMaquina: number
  sinMaquina: number
  /** Consumo de órdenes que no están en el IW39. */
  sinOrden: { valor: number; ordenes: number }
  maquinas: GastoMaquina[]
  ubicaciones: GastoUbicacion[]
  /** Repuestos distintos en cero usados por alguna máquina. */
  repuestosEnCero: number
}

interface Acum {
  valor: number
  ordenes: Set<string>
  equipos: Map<string, number>
  materiales: Map<string, MaterialMaquina>
  nombre: string
  ubicacion: string
}

/** null si el MB51 no tiene valores confiables (sin importe, sin Orden o varias monedas). */
export function cruzaGastoPorMaquina(
  mb51: AnalisisMb51,
  iw39: AnalisisIw39,
  ih08: AnalisisIh08,
  mb52: AnalisisMb52,
): GastoPorMaquina | null {
  if (mb51.consumoOrdenes === null) return null
  const stock = new Map(mb52.materiales.map((m) => [m.material, m]))
  const maquinas = new Map<string, Acum>()
  const nombres = new Map<string, string>()
  const ubicaciones = new Map<string, { nombre: string; valor: number; ordenes: Set<string> }>()
  const huerfanas = new Set<string>()
  let total = 0
  let conMaquina = 0
  let sinMaquina = 0
  let sinOrden = 0

  for (const c of mb51.porOrden) {
    total += c.valor
    const o = iw39.ordenes.get(c.orden)
    if (!o) {
      sinOrden += c.valor
      huerfanas.add(c.orden)
      continue
    }
    if (o.equipo === '') {
      sinMaquina += c.valor
      const u = ubicaciones.get(o.ubicacion) ?? { nombre: o.nombreUbicacion, valor: 0, ordenes: new Set<string>() }
      u.valor += c.valor
      u.ordenes.add(c.orden)
      ubicaciones.set(o.ubicacion, u)
      continue
    }
    conMaquina += c.valor
    const clave = maquinaPrincipal(ih08, o.equipo)
    const maestra = ih08.equipos.get(clave)
    const a = maquinas.get(clave) ?? {
      valor: 0,
      ordenes: new Set<string>(),
      equipos: new Map<string, number>(),
      materiales: new Map<string, MaterialMaquina>(),
      nombre: maestra?.nombre || o.nombreEquipo,
      ubicacion: maestra?.ubicacion || o.ubicacion,
    }
    a.valor += c.valor
    a.ordenes.add(c.orden)
    a.equipos.set(o.equipo, (a.equipos.get(o.equipo) ?? 0) + c.valor)
    nombres.set(o.equipo, ih08.equipos.get(o.equipo)?.nombre || o.nombreEquipo)
    const m = a.materiales.get(c.material) ?? {
      material: c.material,
      descripcion: c.descripcion,
      unidad: c.unidad,
      cantidad: 0,
      valor: 0,
      stock: stock.get(c.material)?.cantidad ?? null,
      enCero: false,
    }
    m.cantidad += c.cantidad
    m.valor += c.valor
    a.materiales.set(c.material, m)
    maquinas.set(clave, a)
  }

  const enCeroTotal = new Set<string>()
  const lista = [...maquinas].map(([equipo, a]): GastoMaquina => {
    const materiales = [...a.materiales.values()].map((m) => {
      const cantidad = Math.round(m.cantidad * 1e6) / 1e6
      const enCero = cantidad > 0 && m.stock === 0 && stock.get(m.material)?.tipo === TIPO_REPUESTO
      if (enCero) enCeroTotal.add(m.material)
      return { ...m, cantidad, valor: redondea2(m.valor), enCero }
    })
    materiales.sort((x, y) => y.valor - x.valor || x.material.localeCompare(y.material))
    return {
      equipo,
      nombre: a.nombre,
      ubicacion: a.ubicacion,
      valor: redondea2(a.valor),
      ordenes: a.ordenes.size,
      equipos: [...a.equipos]
        .map(([e, valor]) => ({ equipo: e, nombre: nombres.get(e) ?? '', valor: redondea2(valor) }))
        .sort((x, y) => y.valor - x.valor),
      materiales,
      usados: materiales.filter((m) => m.cantidad > 0).length,
      enCero: materiales.filter((m) => m.enCero).length,
    }
  })

  return {
    total: redondea2(total),
    conMaquina: redondea2(conMaquina),
    sinMaquina: redondea2(sinMaquina),
    sinOrden: { valor: redondea2(sinOrden), ordenes: huerfanas.size },
    maquinas: lista.sort((x, y) => y.valor - x.valor || x.equipo.localeCompare(y.equipo)),
    ubicaciones: [...ubicaciones]
      .map(([ubicacion, u]) => ({ ubicacion, nombre: u.nombre, valor: redondea2(u.valor), ordenes: u.ordenes.size }))
      .sort((x, y) => y.valor - x.valor),
    repuestosEnCero: enCeroTotal.size,
  }
}
