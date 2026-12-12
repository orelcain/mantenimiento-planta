/**
 * Análisis PURO del reporte IW39 (órdenes de mantenimiento). Sin Firestore ni React.
 *
 * Reglas:
 * - Una orden, una fila: las repetidas y las filas sin Orden se excluyen y se cuentan.
 * - Abierta = creada o liberada en «Status sistema», sin cierre (CTEC, CERR) ni bloqueo (BLOQ).
 * - Atrasada = abierta con fecha de fin extrema anterior a la fecha de los datos (no a hoy: el archivo no cambia solo).
 * - Las cifras por clase son de órdenes cuyo inicio extremo cae en el año de los datos.
 * - El costo de la orden no se lee: se solaparía con el consumo del MB51.
 */
import { celda, indice } from './analisisMb52'

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/
const ABIERTA = ['CRTD', 'ABIE', 'LIB.']
const NO_ABIERTA = ['CTEC', 'CERR', 'BLOQ']
const NIVELES_AREA = 4

/** Clases de orden, según las notas de capacitación de SAP. ZA32 = proyectos y mejoras. */
export const CLASE_CORRECTIVA = 'ZA30'
export const CLASE_PREVENTIVA = 'ZA31'
export const CLASE_MEJORA = 'ZA32'

const VARIANTES = {
  orden: ['orden'],
  clase: ['clase de orden', 'cl.orden'],
  status: ['status sistema', 'status del sistema'],
  equipo: ['equipo'],
  texto: ['texto breve'],
  nombreEquipo: ['descripcion', 'denominacion'],
  ubicacion: ['ubicac.tecnica', 'ubicacion tecnica'],
  nombreUbicacion: ['descripcion (2)', 'denominacion (2)'],
  inicio: ['fe.inic.extrema', 'fecha de inicio extrema'],
  fin: ['fe.fin extrema', 'fecha de fin extrema'],
  aviso: ['notificacion', 'aviso'],
  creadoPor: ['creado por', 'autor'],
  centroCoste: ['centro de coste', 'ce.coste', 'centro coste', 'ce.coste respons.', 'centro de coste responsable'],
} as const

const REQUERIDAS: { clave: keyof typeof VARIANTES; nombre: string }[] = [
  { clave: 'orden', nombre: 'Orden' },
  { clave: 'clase', nombre: 'Clase de orden' },
  { clave: 'status', nombre: 'Status sistema' },
  { clave: 'equipo', nombre: 'Equipo' },
  { clave: 'ubicacion', nombre: 'Ubicac.técnica' },
  { clave: 'inicio', nombre: 'Fe.inic.extrema' },
  { clave: 'fin', nombre: 'Fe.fin extrema' },
]

export interface OrdenSap {
  orden: string
  clase: string
  texto: string
  /** '' si la orden no trae equipo. */
  equipo: string
  nombreEquipo: string
  ubicacion: string
  nombreUbicacion: string
  inicio: string | null
  fin: string | null
  abierta: boolean
  /** Notificación final (NOTI): el trabajo consta como hecho aunque la orden siga abierta. */
  notificada: boolean
  /** «No ejecutada» (NEJE): se cerró sin hacer el trabajo. */
  noEjecutada: boolean
  /** «Notificación» (aviso) de la orden; '' si no trae o el archivo no tiene la columna. */
  aviso: string
  /** Usuario SAP que creó la orden; '' sin columna «Creado por». */
  creadoPor?: string
  /** Centro de coste de la orden; '' sin columna. */
  centroCoste?: string
}

export interface AnalisisIw39 {
  ordenes: ReadonlyMap<string, OrdenSap>
  /** Nombre de cada área (primeros niveles de la ubicación técnica), según el propio archivo. */
  areas: ReadonlyMap<string, string>
  avisos: string[]
}

export type ResultadoIw39 = { ok: true; analisis: AnalisisIw39 } | { ok: false; faltan: string[] }

const miles = (n: number) => n.toLocaleString('es-CL')
const fechaONull = (t: string) => (FECHA_ISO.test(t) ? t : null)

/** Primeros niveles de la ubicación: lo que distingue una planta de otra. '' si no hay ubicación. */
export function claveArea(ubicacion: string): string {
  return ubicacion.split('-').slice(0, NIVELES_AREA).join('-')
}

/** «PLANTA NORTE» → «Norte». Sin nombre en el archivo, el último nivel del código. */
export function nombreArea(areas: ReadonlyMap<string, string>, ubicacion: string): string {
  const clave = claveArea(ubicacion)
  if (clave === '') return 'Sin ubicación'
  const nombre = areas.get(clave)
  if (!nombre) return clave.split('-').pop() ?? clave
  const corto = nombre.replace(/^planta\s+/i, '').toLowerCase()
  return corto.charAt(0).toUpperCase() + corto.slice(1)
}

export function analizaIw39(columnas: readonly string[], filas: readonly string[][]): ResultadoIw39 {
  const faltan = REQUERIDAS.filter((r) => indice(columnas, VARIANTES[r.clave]) === -1).map((r) => r.nombre)
  if (faltan.length > 0) return { ok: false, faltan }

  const i = Object.fromEntries(
    Object.entries(VARIANTES).map(([k, v]) => [k, indice(columnas, v)]),
  ) as Record<keyof typeof VARIANTES, number>

  const ordenes = new Map<string, OrdenSap>()
  const areas = new Map<string, string>()
  let repetidas = 0
  let bloqueadas = 0

  for (const fila of filas) {
    const orden = celda(fila, i.orden)
    if (orden === '') continue
    if (ordenes.has(orden)) {
      repetidas++
      continue
    }
    const status = celda(fila, i.status).toUpperCase().split(/\s+/)
    const creadaOLiberada = ABIERTA.some((s) => status.includes(s))
    if (creadaOLiberada && status.includes('BLOQ')) bloqueadas++
    const ubicacion = celda(fila, i.ubicacion)
    const nombreUbicacion = celda(fila, i.nombreUbicacion)
    if (ubicacion !== '' && nombreUbicacion !== '' && claveArea(ubicacion) === ubicacion) areas.set(ubicacion, nombreUbicacion)

    ordenes.set(orden, {
      orden,
      clase: celda(fila, i.clase).toUpperCase(),
      texto: celda(fila, i.texto),
      equipo: celda(fila, i.equipo),
      nombreEquipo: celda(fila, i.nombreEquipo),
      ubicacion,
      nombreUbicacion,
      inicio: fechaONull(celda(fila, i.inicio)),
      fin: fechaONull(celda(fila, i.fin)),
      abierta: creadaOLiberada && !NO_ABIERTA.some((s) => status.includes(s)),
      notificada: status.includes('NOTI'),
      noEjecutada: status.includes('NEJE'),
      aviso: celda(fila, i.aviso),
      creadoPor: celda(fila, i.creadoPor),
      centroCoste: celda(fila, i.centroCoste),
    })
  }

  const avisos: string[] = []
  if (repetidas > 0) avisos.push(`Órdenes repetidas que no se contaron: ${miles(repetidas)}.`)
  if (bloqueadas > 0) avisos.push(`Órdenes bloqueadas que no se cuentan como abiertas: ${miles(bloqueadas)}.`)
  return { ok: true, analisis: { ordenes, areas, avisos } }
}

export interface OrdenAtrasada extends OrdenSap {
  dias: number
}

export interface OrdenesEquipo {
  equipo: string
  nombre: string
  ubicacion: string
  correctivas: number
  preventivas: number
  atrasadas: number
}

export interface ResumenOrdenes {
  anio: string
  total: number
  correctivas: number
  preventivas: number
  mejoras: number
  otras: number
  sinEquipo: number
  abiertas: number
  /** De la más atrasada a la menos. */
  atrasadas: OrdenAtrasada[]
  /** Más correctivas primero; luego más preventivas. */
  porEquipo: OrdenesEquipo[]
}

export function resumeOrdenes(a: AnalisisIw39, datosAl: string): ResumenOrdenes {
  const anio = datosAl.slice(0, 4)
  const porClase = new Map<string, number>()
  const equipos = new Map<string, OrdenesEquipo>()
  const atrasadas: OrdenAtrasada[] = []
  let total = 0
  let sinEquipo = 0
  let abiertas = 0

  for (const o of a.ordenes.values()) {
    const delAnio = o.inicio !== null && o.inicio >= `${anio}-01-01` && o.inicio <= datosAl
    const atrasada = o.abierta && o.fin !== null && o.fin < datosAl
    if (o.abierta) abiertas++
    if (atrasada && o.fin !== null) atrasadas.push({ ...o, dias: Math.round((Date.parse(datosAl) - Date.parse(o.fin)) / 86_400_000) })
    if (delAnio) {
      total++
      porClase.set(o.clase, (porClase.get(o.clase) ?? 0) + 1)
      if (o.equipo === '') sinEquipo++
    }
    if (o.equipo === '' || (!delAnio && !atrasada)) continue
    const e = equipos.get(o.equipo) ?? {
      equipo: o.equipo, nombre: o.nombreEquipo, ubicacion: o.ubicacion, correctivas: 0, preventivas: 0, atrasadas: 0,
    }
    if (delAnio && o.clase === CLASE_CORRECTIVA) e.correctivas++
    if (delAnio && o.clase === CLASE_PREVENTIVA) e.preventivas++
    if (atrasada) e.atrasadas++
    equipos.set(o.equipo, e)
  }

  const de = (clase: string) => porClase.get(clase) ?? 0
  const correctivas = de(CLASE_CORRECTIVA)
  const preventivas = de(CLASE_PREVENTIVA)
  const mejoras = de(CLASE_MEJORA)
  return {
    anio,
    total,
    correctivas,
    preventivas,
    mejoras,
    otras: total - correctivas - preventivas - mejoras,
    sinEquipo,
    abiertas,
    atrasadas: atrasadas.sort((x, y) => y.dias - x.dias || x.orden.localeCompare(y.orden)),
    porEquipo: [...equipos.values()].sort(
      (x, y) => y.correctivas - x.correctivas || y.preventivas - x.preventivas || x.equipo.localeCompare(y.equipo),
    ),
  }
}
