/**
 * Buscador de «SAP en planta»: un repuesto por código SAP o por palabras, y su ficha. Puro (sin Firestore ni React).
 *
 * De dónde sale cada dato:
 * - Stock: MB52 (bodega SAP, todos los almacenes sumados). Lo de la bodega de la PWA lo trae la pantalla aparte.
 * - Cambios: salidas de consumo del MB51 (261/201/Z01, menos sus devoluciones del mismo día), una por día y orden.
 * - La orden: IW39 (texto breve, clase, equipo). Sin IW39 se ve solo el número.
 * - Quién: SAP no lo dice en lo que se carga. Sale de la bitácora: el técnico del evento que trae el mismo
 *   repuesto, unido a la orden por el aviso SAP (seguro) o, si no, por el mismo día (probable, y se dice).
 * - Nombre común: el catálogo de repuestos de la PWA.
 */
import { tecnicosDelEvento, type EventoBitacora } from '@/services/bitacora/bitacora.types'
import type { AnalisisIw39, OrdenSap } from './analisisIw39'
import type { AnalisisMb51, MovimientoMaterial } from './analisisMb51'
import type { AnalisisMb52 } from './analisisMb52'
import { normaliza } from './sapCarga'

/** Clases que son consumo (salida con su devolución). Las mismas que cuenta el MB51 como consumo. */
const CONSUMO = new Set(['201', '202', '261', '262', 'Z01', 'Z02'])
/** Entradas de compra. */
const COMPRA = new Set(['101', '102', '122'])

/** Código sin ceros a la izquierda: SAP a veces exporta «000000000010012345». */
export function claveCodigo(codigo: string): string {
  return codigo.trim().replace(/^0+(?=\d)/, '')
}

/** Lo mínimo del catálogo de repuestos de la PWA que usa el buscador. */
export interface MaterialCatalogo {
  codigoSAP: string
  nombre: string
  nombreComun: string
}

export interface MaterialBuscable {
  /** Código tal como viene (del MB52, si no del MB51, si no del catálogo). */
  material: string
  descripcion: string
  nombreComun: string
  unidad: string
  tipo: string
  /** Stock SAP de hoy; null si el material no está en el MB52. */
  stock: number | null
  /** Tuvo alguna salida de consumo en el MB51 cargado. */
  usado: boolean
  /** Solo está en el catálogo de la PWA (ni MB52 ni MB51). */
  soloCatalogo: boolean
  /** Texto normalizado donde se busca. */
  texto: string
}

/** Junta MB52, MB51 y el catálogo de la PWA en una lista sin repetidos. Cualquiera puede faltar. */
export function indiceBuscable(
  mb52: AnalisisMb52 | null,
  mb51: AnalisisMb51 | null,
  catalogo: readonly MaterialCatalogo[],
): MaterialBuscable[] {
  const porClave = new Map<string, Omit<MaterialBuscable, 'texto'>>()
  const nuevo = (material: string): Omit<MaterialBuscable, 'texto'> => ({
    material, descripcion: '', nombreComun: '', unidad: '', tipo: '', stock: null, usado: false, soloCatalogo: false,
  })
  for (const x of mb52?.materiales ?? []) {
    const k = claveCodigo(x.material)
    const m = porClave.get(k) ?? nuevo(x.material)
    m.stock = (m.stock ?? 0) + x.cantidad
    m.descripcion ||= x.descripcion
    m.unidad ||= x.unidad
    m.tipo ||= x.tipo
    porClave.set(k, m)
  }
  for (const x of mb51?.materiales ?? []) {
    const k = claveCodigo(x.material)
    const m = porClave.get(k) ?? nuevo(x.material)
    m.usado ||= x.cantidad > 0
    m.descripcion ||= x.descripcion
    m.unidad ||= x.unidad
    porClave.set(k, m)
  }
  // Materiales que solo entraron o se traspasaron: también se buscan por código.
  for (const material of mb51?.conMovimiento ?? []) {
    const k = claveCodigo(material)
    if (!porClave.has(k)) porClave.set(k, nuevo(material))
  }
  for (const c of catalogo) {
    const k = claveCodigo(c.codigoSAP)
    const m = porClave.get(k)
    if (m) {
      m.nombreComun ||= c.nombreComun
      m.descripcion ||= c.nombre
    } else {
      porClave.set(k, { ...nuevo(c.codigoSAP), descripcion: c.nombre, nombreComun: c.nombreComun, soloCatalogo: true })
    }
  }
  return [...porClave.entries()].map(([k, m]) => ({
    ...m,
    texto: `${k} ${normaliza(m.descripcion)} ${normaliza(m.nombreComun)}`,
  }))
}

/**
 * Busca por palabras (todas deben estar) en código, descripción SAP y nombre común. Primero el código exacto,
 * luego el que empieza con lo escrito, luego lo que empieza con la primera palabra; a igualdad, lo que tiene
 * stock o se usó antes que lo que solo está en el catálogo.
 */
export function buscaMateriales(indice: readonly MaterialBuscable[], texto: string, max = 40): MaterialBuscable[] {
  const palabras = normaliza(texto).split(' ').filter(Boolean).map((p) => (/^\d+$/.test(p) ? claveCodigo(p) : p))
  if (palabras.length === 0) return []
  const primera = palabras[0]!
  const puntaje = (m: MaterialBuscable) => {
    const k = claveCodigo(m.material)
    if (k === primera) return 0
    if (k.startsWith(primera)) return 1
    if (normaliza(m.nombreComun).startsWith(primera) || normaliza(m.descripcion).startsWith(primera)) return 2
    return 3
  }
  const peso = (m: MaterialBuscable) => ((m.stock ?? 0) > 0 ? 0 : m.usado ? 1 : m.soloCatalogo ? 3 : 2)
  return indice
    .filter((m) => palabras.every((p) => m.texto.includes(p)))
    .map((m) => ({ m, p: puntaje(m), w: peso(m) }))
    .sort((a, b) => a.p - b.p || a.w - b.w || a.m.descripcion.localeCompare(b.m.descripcion, 'es'))
    .slice(0, max)
    .map((x) => x.m)
}

/** Evento de la bitácora con lo que la ficha necesita. */
export type EventoParaFicha = Pick<
  EventoBitacora,
  'id' | 'fechaTurno' | 'equipo' | 'titulo' | 'descripcion' | 'registradoPor' | 'autorNombre' | 'participantes' | 'repuestos' | 'avisoSap' | 'estado'
>

export interface EventoConRepuesto {
  id: string
  fecha: string
  equipo: string
  /** Título o, si no tiene, el comienzo de la descripción. */
  resumen: string
  tecnicos: string[]
  cantidad: number
  avisoSap: string
}

/** Un cambio según SAP: lo que salió de bodega a una orden (o a un centro de costo) un día. */
export interface CambioSap {
  fecha: string
  /** '' = salida sin orden (centro de costo). */
  orden: string
  /** Unidades que salieron, neto de devoluciones del mismo día. */
  cantidad: number
  /** La orden en el IW39; null si no está cargado o no la trae. */
  ordenSap: OrdenSap | null
  tecnicos: string[]
  /** Cómo se supo quién: por el aviso de la orden (seguro), por el mismo día (probable) o no se sabe. */
  quien: 'aviso' | 'mismo-dia' | null
}

export interface FichaSap {
  material: string
  descripcion: string
  nombreComun: string
  unidad: string
  tipo: string
  stock: number | null
  /** Valor del stock SAP; null si el MB52 no trae valor confiable. */
  valorStock: number | null
  /** De más nuevo a más viejo. */
  cambios: CambioSap[]
  /** Unidades que salieron en todo el MB51 cargado. */
  totalSalido: number
  ultimaEntrada: { fecha: string; cantidad: number } | null
  /** Eventos de la bitácora con este repuesto, de más nuevo a más viejo. */
  eventos: EventoConRepuesto[]
  /** Movimientos del MB51 de este material, para la línea de vida. */
  movimientos: MovimientoMaterial[]
}

export interface DatosFicha {
  mb52: AnalisisMb52 | null
  mb51: AnalisisMb51 | null
  iw39: AnalisisIw39 | null
  catalogo: readonly MaterialCatalogo[]
  eventos: readonly EventoParaFicha[] | null
}

const redondea = (n: number) => Math.round(n * 1e6) / 1e6

function eventosDelMaterial(k: string, eventos: readonly EventoParaFicha[] | null): EventoConRepuesto[] {
  const salida: EventoConRepuesto[] = []
  for (const e of eventos ?? []) {
    if (e.estado === 'borrador') continue
    const usados = (e.repuestos ?? []).filter((r) => claveCodigo(r.codigoSAP ?? '') === k)
    if (usados.length === 0) continue
    const resumen = (e.titulo?.trim() || e.descripcion?.trim() || '').replace(/\s+/g, ' ')
    salida.push({
      id: e.id,
      fecha: e.fechaTurno,
      equipo: e.equipo,
      resumen: resumen.length > 90 ? `${resumen.slice(0, 89)}…` : resumen,
      tecnicos: tecnicosDelEvento(e),
      cantidad: usados.reduce((s, r) => s + (r.cantidad || 0), 0),
      avisoSap: (e.avisoSap ?? '').trim(),
    })
  }
  return salida.sort((a, b) => b.fecha.localeCompare(a.fecha))
}

const unDia = 86_400_000
const diasEntre = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / unDia

export function fichaSap(material: string, d: DatosFicha): FichaSap {
  const k = claveCodigo(material)
  const stockFilas = (d.mb52?.materiales ?? []).filter((x) => claveCodigo(x.material) === k)
  const consumo = (d.mb51?.materiales ?? []).find((x) => claveCodigo(x.material) === k)
  const catalogo = d.catalogo.find((c) => claveCodigo(c.codigoSAP) === k)
  let movimientos: MovimientoMaterial[] = []
  for (const [m, lista] of d.mb51?.movimientosPorMaterial ?? []) {
    if (claveCodigo(m) === k) movimientos = movimientos.concat(lista)
  }
  movimientos.sort((a, b) => a.fecha.localeCompare(b.fecha))

  // Netos por día y orden de las clases de consumo: una devolución del mismo día descuenta.
  const netos = new Map<string, { fecha: string; orden: string; neto: number }>()
  // Movimientos en orden de fecha: la última compra es la del último día con entradas (sumadas).
  const compras = movimientos.filter((m) => COMPRA.has(m.clase) && m.cantidad > 0)
  const diaCompra = compras[compras.length - 1]?.fecha ?? null
  const ultimaEntrada: FichaSap['ultimaEntrada'] =
    diaCompra === null ? null : { fecha: diaCompra, cantidad: redondea(compras.filter((m) => m.fecha === diaCompra).reduce((s, m) => s + m.cantidad, 0)) }
  for (const m of movimientos) {
    if (!CONSUMO.has(m.clase)) continue
    const clave = `${m.fecha}|${m.orden}`
    const n = netos.get(clave) ?? { fecha: m.fecha, orden: m.orden, neto: 0 }
    n.neto += m.cantidad
    netos.set(clave, n)
  }

  const eventos = eventosDelMaterial(k, d.eventos)
  const cambios: CambioSap[] = [...netos.values()]
    .map((n) => ({ ...n, cantidad: redondea(-n.neto) }))
    .filter((n) => n.cantidad > 0)
    .map((n) => {
      const ordenSap = n.orden ? (d.iw39?.ordenes.get(n.orden) ?? null) : null
      const aviso = ordenSap?.aviso ? claveCodigo(ordenSap.aviso) : ''
      const porAviso = aviso ? eventos.filter((e) => e.avisoSap && claveCodigo(e.avisoSap) === aviso) : []
      const mismoDia = porAviso.length > 0 ? [] : eventos.filter((e) => diasEntre(e.fecha, n.fecha) <= 1)
      const fuente = porAviso.length > 0 ? porAviso : mismoDia
      const tecnicos = [...new Set(fuente.flatMap((e) => e.tecnicos))]
      return {
        fecha: n.fecha,
        orden: n.orden,
        cantidad: n.cantidad,
        ordenSap,
        tecnicos,
        quien: tecnicos.length === 0 ? null : porAviso.length > 0 ? ('aviso' as const) : ('mismo-dia' as const),
      }
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.orden.localeCompare(b.orden))

  const stock = stockFilas.length > 0 ? redondea(stockFilas.reduce((s, x) => s + x.cantidad, 0)) : null
  const valores = stockFilas.map((x) => x.valor)
  const valorStock = valores.length > 0 && valores.every((v): v is number => v !== null) ? valores.reduce((s, v) => s + v, 0) : null
  return {
    material: stockFilas[0]?.material ?? consumo?.material ?? catalogo?.codigoSAP ?? material,
    descripcion: stockFilas[0]?.descripcion || consumo?.descripcion || catalogo?.nombre || '',
    nombreComun: catalogo?.nombreComun ?? '',
    unidad: stockFilas[0]?.unidad || consumo?.unidad || '',
    tipo: stockFilas[0]?.tipo ?? '',
    stock,
    valorStock,
    cambios,
    totalSalido: redondea(cambios.reduce((s, c) => s + c.cantidad, 0)),
    ultimaEntrada,
    eventos,
    movimientos,
  }
}
