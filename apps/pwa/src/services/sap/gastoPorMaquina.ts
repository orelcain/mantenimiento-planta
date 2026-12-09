/**
 * Cruce PURO: gasto por máquina = consumo a órdenes (MB51) × orden (IW39) × máquina principal (IH08) × stock (MB52).
 * Lo que no trae equipo se agrupa por ubicación técnica: nunca se le inventa una máquina.
 * Cada máquina trae además su gasto mes a mes, por «Fecha contabiliz.» del MB51.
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
  /** Tipo de material del MB52; null si no está. */
  tipo: string | null
  /** Última fecha contable en que la máquina lo movió. */
  ultima: string | null
  /** Clases de las órdenes donde se usó, sin repetir. */
  clases: string[]
}

/** Una orden de la máquina con lo que consumió. */
export interface OrdenMaquina {
  orden: string
  /** Fe.inic.extrema del IW39. */
  inicio: string | null
  clase: string
  texto: string
  valor: number
  /** De mayor a menor importe absoluto. */
  materiales: MaterialMes[]
}

/** Consumo neto de un material en un mes: salidas menos devoluciones. */
export interface MaterialMes {
  material: string
  descripcion: string
  unidad: string
  cantidad: number
  valor: number
}

export interface GastoMes {
  /** AAAA-MM; null agrupa las filas sin fecha contable válida. */
  mes: string | null
  /** Negativo si ese mes se devolvió a bodega más de lo que se sacó. */
  valor: number
  /** Órdenes con algún movimiento en el mes, aunque su neto sea 0. */
  ordenes: string[]
  /** Clase de orden del IW39 y cuántas órdenes del mes la tienen, de más a menos. */
  clases: { clase: string; ordenes: number }[]
  /** Materiales distintos con movimiento en el mes, del mayor importe (en valor absoluto) al menor. */
  materiales: MaterialMes[]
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
  /** De enero a diciembre; el grupo sin fecha (si lo hay) al final. Suman `valor`. */
  meses: GastoMes[]
  /** De la más cara a la más barata. */
  ordenesDetalle: OrdenMaquina[]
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

interface AcumMes {
  valor: number
  ordenes: Set<string>
  materiales: Map<string, MaterialMes>
}

interface Acum {
  meses: Map<string | null, AcumMes>
  porOrden: Map<string, AcumMes>
  clases: Map<string, Set<string>>
  ultima: Map<string, string>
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
      meses: new Map<string | null, AcumMes>(),
      porOrden: new Map<string, AcumMes>(),
      clases: new Map<string, Set<string>>(),
      ultima: new Map<string, string>(),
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
      tipo: null,
      ultima: null,
      clases: [],
    } as MaterialMaquina
    m.cantidad += c.cantidad
    m.valor += c.valor
    a.materiales.set(c.material, m)
    const am = a.meses.get(c.mes) ?? { valor: 0, ordenes: new Set<string>(), materiales: new Map<string, MaterialMes>() }
    am.valor += c.valor
    am.ordenes.add(c.orden)
    const mm = am.materiales.get(c.material) ?? { material: c.material, descripcion: c.descripcion, unidad: c.unidad, cantidad: 0, valor: 0 }
    mm.cantidad += c.cantidad
    mm.valor += c.valor
    am.materiales.set(c.material, mm)
    a.meses.set(c.mes, am)
    const ao = a.porOrden.get(c.orden) ?? { valor: 0, ordenes: new Set<string>([c.orden]), materiales: new Map<string, MaterialMes>() }
    ao.valor += c.valor
    const mo = ao.materiales.get(c.material) ?? { material: c.material, descripcion: c.descripcion, unidad: c.unidad, cantidad: 0, valor: 0 }
    mo.cantidad += c.cantidad
    mo.valor += c.valor
    ao.materiales.set(c.material, mo)
    a.porOrden.set(c.orden, ao)
    a.clases.set(c.material, (a.clases.get(c.material) ?? new Set<string>()).add(o.clase))
    const u = a.ultima.get(c.material)
    if (c.ultima !== null && (u === undefined || c.ultima > u)) a.ultima.set(c.material, c.ultima)
    maquinas.set(clave, a)
  }

  const enCeroTotal = new Set<string>()
  const lista = [...maquinas].map(([equipo, a]): GastoMaquina => {
    const materiales = [...a.materiales.values()].map((m) => {
      const cantidad = Math.round(m.cantidad * 1e6) / 1e6
      const enCero = cantidad > 0 && m.stock === 0 && stock.get(m.material)?.tipo === TIPO_REPUESTO
      if (enCero) enCeroTotal.add(m.material)
      return {
        ...m,
        cantidad,
        valor: redondea2(m.valor),
        enCero,
        tipo: stock.get(m.material)?.tipo ?? null,
        ultima: a.ultima.get(m.material) ?? null,
        clases: [...(a.clases.get(m.material) ?? [])].sort(),
      }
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
      meses: cierraMeses(a.meses, iw39),
      ordenesDetalle: [...a.porOrden]
        .map(([orden, x]): OrdenMaquina => {
          const o = iw39.ordenes.get(orden)
          return {
            orden,
            inicio: o?.inicio ?? null,
            clase: o?.clase ?? '',
            texto: o?.texto ?? '',
            valor: redondea2(x.valor),
            materiales: cierraMateriales(x.materiales),
          }
        })
        .sort((x, y) => y.valor - x.valor || x.orden.localeCompare(y.orden)),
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

function cierraMateriales(materiales: Map<string, MaterialMes>): MaterialMes[] {
  return [...materiales.values()]
    .map((m) => ({ ...m, cantidad: Math.round(m.cantidad * 1e6) / 1e6, valor: redondea2(m.valor) }))
    .sort((x, y) => Math.abs(y.valor) - Math.abs(x.valor) || x.material.localeCompare(y.material))
}

function cierraMeses(meses: Map<string | null, AcumMes>, iw39: AnalisisIw39): GastoMes[] {
  return [...meses]
    .map(([mes, a]): GastoMes => {
      const clases = new Map<string, number>()
      for (const o of a.ordenes) {
        const clase = iw39.ordenes.get(o)?.clase ?? ''
        clases.set(clase, (clases.get(clase) ?? 0) + 1)
      }
      return {
        mes,
        valor: redondea2(a.valor),
        ordenes: [...a.ordenes].sort(),
        clases: [...clases].map(([clase, ordenes]) => ({ clase, ordenes })).sort((x, y) => y.ordenes - x.ordenes || x.clase.localeCompare(y.clase)),
        materiales: cierraMateriales(a.materiales),
      }
    })
    .sort((x, y) => (x.mes === null ? 1 : y.mes === null ? -1 : x.mes.localeCompare(y.mes)))
}

export interface GastoRango {
  /** Un renglón por mes con gasto dentro del rango, de menor a mayor mes. */
  meses: { mes: string; valor: number; ordenes: number }[]
  valor: number
  /** Órdenes distintas del rango: una orden con consumo en dos meses cuenta una vez. */
  ordenes: number
  /** El mes de más gasto y su parte del total; null si el total no es positivo. */
  mayor: { mes: GastoMes; parte: number } | null
}

/** Gasto de una máquina entre dos meses AAAA-MM, ambos incluidos. Las filas sin fecha no entran. */
export function gastoEnRango(maquina: GastoMaquina, desde: string, hasta: string): GastoRango {
  const dentro = maquina.meses.filter((m): m is GastoMes & { mes: string } => m.mes !== null && m.mes >= desde && m.mes <= hasta)
  const valor = redondea2(dentro.reduce((s, m) => s + m.valor, 0))
  const mayor = dentro.reduce<GastoMes | null>((x, m) => (x === null || m.valor > x.valor ? m : x), null)
  return {
    meses: dentro.map((m) => ({ mes: m.mes, valor: m.valor, ordenes: m.ordenes.length })),
    valor,
    ordenes: new Set(dentro.flatMap((m) => m.ordenes)).size,
    mayor: mayor && valor > 0 && mayor.valor > 0 ? { mes: mayor, parte: mayor.valor / valor } : null,
  }
}
