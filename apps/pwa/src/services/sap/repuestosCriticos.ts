/**
 * Bandeja de repuestos críticos (bloque 3 del apartado SAP). PURO: sin Firestore ni React.
 *
 * Candidatos (decisiones aprobadas el 09-12):
 * - «Reparó paradas»: repuesto (ZREP) que salió a una orden ligada a un aviso con parada de una máquina A.
 *   La orden se liga por dos vías: el aviso con parada (IW29) trae la orden, o la orden (IW39) trae el aviso.
 * - «Sale seguido»: repuesto usado en máquinas A con salida en 3 o más días distintos del período.
 * Máquina A = el ABC de la máquina principal del IH08. Solo cuentan movimientos de consumo (201/202/261/262/Z01/Z02).
 * Los «de seguro sin consumo» no se proponen (no hay dato que los ligue a una máquina): se agregan a mano.
 *
 * Punto de pedido = techo(uso por falla × plazo / 365) + 1, con el uso por falla = consumo neto a órdenes ZA30
 * del período. Lo de la mantención anual (ZA31) se compra aparte, antes de la fecha.
 */
import type { AvisoSap } from './analisisIw29'
import { maquinaPrincipal, type AnalisisIh08 } from './analisisIh08'
import { CLASE_CORRECTIVA, CLASE_PREVENTIVA, type AnalisisIw39 } from './analisisIw39'
import type { AnalisisMb51, MovimientoMaterial } from './analisisMb51'
import type { AnalisisMb52 } from './analisisMb52'

export const TIPO_REPUESTO = 'ZREP'
export const DIAS_SALIDA_CRITICO = 3
const CONSUMO = new Set(['201', '202', '261', '262', 'Z01', 'Z02'])
const COMPRA = new Set(['101', '102', '122'])

const r6 = (n: number) => Math.round(n * 1e6) / 1e6

export interface CandidatoCritico {
  material: string
  descripcion: string
  unidad: string
  /** Stock de toda la bodega (MB52); 0 si no está. */
  stock: number
  enCero: boolean
  /** Órdenes con parada en máquinas A donde salió. */
  paradas: number
  /** Días distintos con salida a máquinas A. */
  dias: number
  /** Máquinas principales A donde se usó, de más a menos uso. */
  maquinasA: { equipo: string; nombre: string; ubicacion: string }[]
  /** Consumo neto del período en todas las órdenes (y sin orden). */
  usados: number
  /** Consumo neto a órdenes ZA30 (por falla). */
  porFalla: number
  reparoParadas: boolean
  saleSeguido: boolean
}

export interface ResumenCriticos {
  candidatos: CandidatoCritico[]
  enCero: number
  ambos: number
}

export interface Fuentes {
  mb51: AnalisisMb51
  mb52: AnalisisMb52
  iw39: AnalisisIw39
  ih08: AnalisisIh08
  /** Sin IW29 solo cuenta la vía IW39 → aviso; si tampoco hay avisos, nadie «reparó paradas». */
  avisos: readonly AvisoSap[] | null
}

/** Órdenes ligadas a un aviso con parada, por las dos vías. */
export function ordenesConParada(iw39: AnalisisIw39, avisos: readonly AvisoSap[] | null): Set<string> {
  const conParada = new Set<string>()
  const avisosParada = new Set<string>()
  for (const a of avisos ?? []) {
    if (!a.parada) continue
    avisosParada.add(a.aviso)
    if (a.orden) conParada.add(a.orden)
  }
  for (const o of iw39.ordenes.values()) if (o.aviso && avisosParada.has(o.aviso)) conParada.add(o.orden)
  return conParada
}

const esConsumo = (m: MovimientoMaterial) => CONSUMO.has(m.clase)

/** Uso = cantidad que sale (la salida viene negativa en SAP). */
const uso = (m: MovimientoMaterial) => -m.cantidad

export function candidatosCriticos(f: Fuentes): ResumenCriticos {
  const stock = new Map<string, { cantidad: number; tipo: string; descripcion: string; unidad: string }>()
  for (const m of f.mb52.materiales) {
    const s = stock.get(m.material)
    if (s) s.cantidad += m.cantidad
    else stock.set(m.material, { cantidad: m.cantidad, tipo: m.tipo, descripcion: m.descripcion, unidad: m.unidad })
  }
  const descripcion = new Map(f.mb51.materiales.map((m) => [m.material, { d: m.descripcion, u: m.unidad }]))
  const conParada = ordenesConParada(f.iw39, f.avisos)
  const principal = new Map<string, string>()
  const principalDe = (equipo: string) => {
    let p = principal.get(equipo)
    if (p === undefined) {
      p = maquinaPrincipal(f.ih08, equipo)
      principal.set(equipo, p)
    }
    return p
  }

  const salida: CandidatoCritico[] = []
  for (const [material, movs] of f.mb51.movimientosPorMaterial) {
    const s = stock.get(material)
    if (s?.tipo !== TIPO_REPUESTO) continue
    let netoA = 0
    let usados = 0
    let porFalla = 0
    const dias = new Set<string>()
    const paradas = new Set<string>()
    const maquinas = new Map<string, number>()
    for (const m of movs) {
      if (!esConsumo(m)) continue
      const c = uso(m)
      usados += c
      const o = m.orden ? f.iw39.ordenes.get(m.orden) : undefined
      if (o?.clase === CLASE_CORRECTIVA) porFalla += c
      if (!o || !f.ih08.equipos.has(o.equipo)) continue
      const p = principalDe(o.equipo)
      if (f.ih08.equipos.get(p)?.abc !== 'A') continue
      netoA += c
      maquinas.set(p, (maquinas.get(p) ?? 0) + c)
      if (c > 0) {
        dias.add(m.fecha)
        if (conParada.has(o.orden)) paradas.add(o.orden)
      }
    }
    const reparoParadas = paradas.size > 0
    const saleSeguido = dias.size >= DIAS_SALIDA_CRITICO && r6(netoA) > 0
    if (!reparoParadas && !saleSeguido) continue
    const d = descripcion.get(material)
    salida.push({
      material,
      descripcion: s.descripcion || d?.d || '',
      unidad: s.unidad || d?.u || '',
      stock: r6(s.cantidad),
      enCero: s.cantidad <= 0,
      paradas: paradas.size,
      dias: dias.size,
      maquinasA: [...maquinas]
        .sort((x, y) => y[1] - x[1] || x[0].localeCompare(y[0]))
        .map(([equipo]) => {
          const e = f.ih08.equipos.get(equipo)
          return { equipo, nombre: e?.nombre ?? equipo, ubicacion: e?.ubicacion ?? '' }
        }),
      usados: r6(usados),
      porFalla: r6(porFalla),
      reparoParadas,
      saleSeguido,
    })
  }
  salida.sort(
    (x, y) =>
      Number(x.stock > 0) - Number(y.stock > 0) ||
      y.paradas - x.paradas ||
      y.maquinasA.length - x.maquinasA.length ||
      y.dias - x.dias ||
      x.material.localeCompare(y.material),
  )
  return {
    candidatos: salida,
    enCero: salida.filter((c) => c.enCero).length,
    ambos: salida.filter((c) => c.reparoParadas && c.saleSeguido).length,
  }
}

/* ------------------------------------------------------------------ ficha */

export interface UsoEnOrden {
  /** '' = consumo sin orden. */
  orden: string
  /** Primera fecha del material en la orden. */
  fecha: string
  texto: string
  clase: string
  /** Máquina principal (o el equipo, o la ubicación) para mostrar; '' sin equipo. */
  maquina: string
  equipo: string
  /** Ubicación técnica de la máquina, para nombrar su planta. */
  ubicacion: string
  conParada: boolean
  /** Neto: sacó − devolvió. */
  cantidad: number
  saco: number
  devolvio: number
}

export interface EntradaBodega {
  fecha: string
  cantidad: number
}

export interface FichaCritico {
  material: string
  usados: number
  porFalla: number
  /** Consumo neto a órdenes ZA31. */
  preventiva: number
  /** De la más reciente a la más antigua. */
  usos: UsoEnOrden[]
  /** Compras netas (101/102/122) por día, de la más reciente a la más antigua. */
  entradas: EntradaBodega[]
  ultimoUso: string | null
}

export function fichaCritico(material: string, f: Omit<Fuentes, 'mb52'>): FichaCritico {
  const movs = f.mb51.movimientosPorMaterial.get(material) ?? []
  const conParada = ordenesConParada(f.iw39, f.avisos)
  const porOrden = new Map<string, UsoEnOrden>()
  const entradas = new Map<string, number>()
  let usados = 0
  let porFalla = 0
  let preventiva = 0
  let ultimoUso: string | null = null
  for (const m of movs) {
    if (COMPRA.has(m.clase)) {
      entradas.set(m.fecha, (entradas.get(m.fecha) ?? 0) + m.cantidad)
      continue
    }
    if (!esConsumo(m)) continue
    const c = uso(m)
    usados += c
    if (c > 0 && (ultimoUso === null || m.fecha > ultimoUso)) ultimoUso = m.fecha
    const o = m.orden ? f.iw39.ordenes.get(m.orden) : undefined
    if (o?.clase === CLASE_CORRECTIVA) porFalla += c
    if (o?.clase === CLASE_PREVENTIVA) preventiva += c
    let u = porOrden.get(m.orden)
    if (!u) {
      const equipo = o?.equipo ?? ''
      const p = equipo && f.ih08.equipos.has(equipo) ? maquinaPrincipal(f.ih08, equipo) : equipo
      const e = p ? f.ih08.equipos.get(p) : undefined
      u = {
        orden: m.orden,
        fecha: m.fecha,
        texto: o?.texto ?? '',
        clase: o?.clase ?? '',
        maquina: e?.nombre || o?.nombreEquipo || '',
        equipo: p,
        ubicacion: e?.ubicacion || o?.ubicacion || '',
        conParada: conParada.has(m.orden),
        cantidad: 0,
        saco: 0,
        devolvio: 0,
      }
      porOrden.set(m.orden, u)
    }
    u.cantidad += c
    if (c > 0) u.saco += c
    else u.devolvio -= c
  }
  return {
    material,
    usados: r6(usados),
    porFalla: r6(porFalla),
    preventiva: r6(preventiva),
    usos: [...porOrden.values()]
      .map((u) => ({ ...u, cantidad: r6(u.cantidad), saco: r6(u.saco), devolvio: r6(u.devolvio) }))
      .filter((u) => u.saco !== 0 || u.devolvio !== 0)
      .sort((x, y) => y.fecha.localeCompare(x.fecha) || x.orden.localeCompare(y.orden)),
    entradas: [...entradas]
      .map(([fecha, cantidad]) => ({ fecha, cantidad: r6(cantidad) }))
      .filter((e) => e.cantidad !== 0)
      .sort((x, y) => y.fecha.localeCompare(x.fecha)),
    ultimoUso,
  }
}

/* --------------------------------------------------------- punto de pedido */

/** techo(uso por falla × plazo / 365) + 1. Uso negativo (devolvió más) cuenta como 0. */
export function puntoDePedido(porFalla: number, plazoDias: number): number {
  const uso = Math.max(0, porFalla)
  const plazo = Math.max(0, plazoDias)
  return Math.ceil(r6((uso * plazo) / 365)) + 1
}

export type EstadoCritico = { estado: 'pedir'; cantidad: number } | { estado: 'ok' }

/** PEDIR cuando el stock queda bajo el mínimo fijo; se piden los que faltan para llegar a él. */
export function estadoStock(stock: number, minimo: number): EstadoCritico {
  return stock < minimo ? { estado: 'pedir', cantidad: r6(minimo - Math.max(0, stock)) } : { estado: 'ok' }
}

/* ---------------------------------------------------------------- lectura */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const fecha = (iso: string) => `${iso.slice(8, 10)}-${iso.slice(5, 7)}-${iso.slice(0, 4)}`
const n = (x: number) => x.toLocaleString('es-CL', { maximumFractionDigits: 2 })

function listaMeses(meses: string[]): string {
  const nombres = meses.map((m) => MESES[Number(m.slice(5, 7)) - 1] ?? m)
  if (nombres.length <= 1) return nombres.join('')
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`
}

/** Prosa corta de la ficha: en qué se fue, cuánto por falla y si quedó en cero. */
export function lecturaCritico(f: FichaCritico, stock: number): string {
  if (f.usados <= 0) return 'No tuvo consumo en el período.'
  const partes: string[] = []
  const prev = f.usos.filter((u) => u.clase === CLASE_PREVENTIVA && u.cantidad > 0)
  if (f.preventiva > 0) {
    const meses = [...new Set(prev.map((u) => u.fecha.slice(0, 7)))].sort()
    const cuando = meses.length > 0 && meses.length <= 3 ? `, en ${listaMeses(meses)}` : ''
    partes.push(`${n(f.preventiva)} de los ${n(f.usados)} se usaron en preventivas (${CLASE_PREVENTIVA})${cuando}.`)
  }
  const fallas = f.usos.filter((u) => u.clase === CLASE_CORRECTIVA && u.cantidad > 0)
  if (fallas.length === 0) partes.push('Ninguno fue por falla.')
  else {
    const conParada = fallas.filter((u) => u.conParada).length
    const tras =
      conParada === 0 ? 'ninguna detuvo la máquina' : conParada === fallas.length ? (fallas.length === 1 ? 'detuvo la máquina' : `las ${fallas.length} detuvieron la máquina`) : `${conParada} detuvieron la máquina`
    partes.push(`${n(f.porFalla)} ${f.porFalla === 1 ? 'fue' : 'fueron'} por falla, en ${fallas.length} ${fallas.length === 1 ? 'orden' : 'órdenes'}; ${tras}.`)
  }
  if (f.ultimoUso) partes.push(`Último uso: ${fecha(f.ultimoUso)}${stock <= 0 ? '; hoy está en cero' : ''}.`)
  return partes.join(' ')
}
