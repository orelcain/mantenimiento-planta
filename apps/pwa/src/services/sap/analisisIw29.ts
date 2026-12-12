/**
 * Análisis PURO del reporte IW29 (avisos de mantenimiento). Sin Firestore ni React.
 *
 * Reglas:
 * - Un aviso, una fila: los repetidos y las filas sin número se excluyen y se cuentan.
 * - El tipo sale de las 2 primeras letras del texto (MC, MP, MJ, MR, CC); otro comienzo = sin prefijo.
 * - «Parada» es la marca de SAP, no una avería: también la llevan preventivos. No se calcula duración
 *   (el fin de avería casi nunca viene): el tiempo detenido se mira en Shoplogix. «Duración parada» se lee
 *   solo para medir cuántos avisos la registran; es opcional.
 * - En este reporte «Descripción» es el texto del aviso, «(2)» el equipo y «(3)» la ubicación.
 */
import type { AnalisisIh08 } from './analisisIh08'
import { maquinaPrincipal } from './analisisIh08'
import { claveArea, nombreArea } from './analisisIw39'
import { celda, indice, leeNumero } from './analisisMb52'

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/
const NIVELES_AREA = 4

export const TIPOS_AVISO = ['MC', 'MP', 'MJ', 'MR', 'CC'] as const
export type TipoAviso = (typeof TIPOS_AVISO)[number] | ''

export const NOMBRE_TIPO: Record<(typeof TIPOS_AVISO)[number], string> = {
  MC: 'correctivo',
  MP: 'preventivo',
  MJ: 'mejora',
  MR: 'rutinario',
  CC: 'cambio de componente',
}

export type EstadoAviso = 'abierto' | 'tratamiento' | 'cerrado' | ''

const VARIANTES = {
  aviso: ['notificacion', 'aviso'],
  fecha: ['fe.notif.', 'fecha de aviso', 'fecha aviso'],
  texto: ['descripcion'],
  ubicacion: ['ubicac.tecnica', 'ubicacion tecnica'],
  equipo: ['equipo'],
  parada: ['parada'],
  orden: ['orden'],
  status: ['status sistema', 'status del sistema'],
  nombreEquipo: ['descripcion (2)'],
  nombreUbicacion: ['descripcion (3)'],
  duracionParada: ['duracion parada'],
  autor: ['autor del aviso', 'autor aviso', 'notificador', 'autor'],
  creadoPor: ['creado por'],
} as const

const REQUERIDAS: { clave: keyof typeof VARIANTES; nombre: string }[] = [
  { clave: 'aviso', nombre: 'Notificación' },
  { clave: 'fecha', nombre: 'Fe.notif.' },
  { clave: 'texto', nombre: 'Descripción' },
  { clave: 'ubicacion', nombre: 'Ubicac.técnica' },
  { clave: 'equipo', nombre: 'Equipo' },
  { clave: 'parada', nombre: 'Parada' },
  { clave: 'orden', nombre: 'Orden' },
  { clave: 'status', nombre: 'Status sistema' },
]

export interface AvisoSap {
  aviso: string
  fecha: string | null
  texto: string
  tipo: TipoAviso
  /** '' si el aviso no trae equipo. */
  equipo: string
  nombreEquipo: string
  ubicacion: string
  nombreUbicacion: string
  parada: boolean
  /** '' si no tiene orden. */
  orden: string
  estado: EstadoAviso
  /** «Duración parada»; null si viene vacía, no es número o el archivo no trae la columna. */
  duracionParada: number | null
  /** «Autor del aviso» (quien lo levantó); '' sin columna. */
  autor?: string
  /** Usuario SAP que lo creó; '' sin columna «Creado por». */
  creadoPor?: string
}

export interface AnalisisIw29 {
  avisos: AvisoSap[]
  /** Nombre de cada área (primeros niveles de la ubicación técnica), según el propio archivo. */
  areas: ReadonlyMap<string, string>
  /** Advertencias de lectura (filas repetidas). */
  advertencias: string[]
  /** Si el archivo trae la columna «Duración parada». */
  traeDuracionParada: boolean
}

export type ResultadoIw29 = { ok: true; analisis: AnalisisIw29 } | { ok: false; faltan: string[] }

const miles = (n: number) => n.toLocaleString('es-CL')

export function tipoAviso(texto: string): TipoAviso {
  const m = /^\s*([a-z]{2})(?![a-z])/i.exec(texto)
  const k = (m?.[1] ?? '').toUpperCase()
  return (TIPOS_AVISO as readonly string[]).includes(k) ? (k as TipoAviso) : ''
}

function duracionDe(texto: string): number | null {
  if (texto === '') return null
  const n = leeNumero(texto)
  return n.ok ? n.n : null
}

function estadoAviso(status: string): EstadoAviso {
  const s = status.toUpperCase().split(/\s+/)
  if (s.includes('MECE')) return 'cerrado'
  if (s.includes('METR')) return 'tratamiento'
  if (s.includes('MEAB')) return 'abierto'
  return ''
}

/** Como `nombreArea`, pero una ubicación de menos niveles (el sitio entero) se rotula «(general)». */
export function nombreAreaAviso(areas: ReadonlyMap<string, string>, ubicacion: string): string {
  const nombre = nombreArea(areas, ubicacion)
  const niveles = claveArea(ubicacion).split('-').length
  return ubicacion !== '' && niveles < NIVELES_AREA ? `${nombre} (general)` : nombre
}

export function analizaIw29(columnas: readonly string[], filas: readonly string[][]): ResultadoIw29 {
  const faltan = REQUERIDAS.filter((r) => indice(columnas, VARIANTES[r.clave]) === -1).map((r) => r.nombre)
  if (faltan.length > 0) return { ok: false, faltan }

  const i = Object.fromEntries(
    Object.entries(VARIANTES).map(([k, v]) => [k, indice(columnas, v)]),
  ) as Record<keyof typeof VARIANTES, number>

  const vistos = new Set<string>()
  const avisos: AvisoSap[] = []
  const areas = new Map<string, string>()
  let repetidos = 0

  for (const fila of filas) {
    const aviso = celda(fila, i.aviso)
    if (aviso === '') continue
    if (vistos.has(aviso)) {
      repetidos++
      continue
    }
    vistos.add(aviso)
    const ubicacion = celda(fila, i.ubicacion)
    const nombreUbicacion = celda(fila, i.nombreUbicacion)
    if (ubicacion !== '' && nombreUbicacion !== '' && claveArea(ubicacion) === ubicacion) areas.set(ubicacion, nombreUbicacion)
    const fecha = celda(fila, i.fecha)
    const texto = celda(fila, i.texto)
    avisos.push({
      aviso,
      fecha: FECHA_ISO.test(fecha) ? fecha : null,
      texto,
      tipo: tipoAviso(texto),
      equipo: celda(fila, i.equipo),
      nombreEquipo: celda(fila, i.nombreEquipo),
      ubicacion,
      nombreUbicacion,
      parada: celda(fila, i.parada).toUpperCase() === 'X',
      orden: celda(fila, i.orden),
      estado: estadoAviso(celda(fila, i.status)),
      duracionParada: duracionDe(celda(fila, i.duracionParada)),
      autor: celda(fila, i.autor),
      creadoPor: celda(fila, i.creadoPor),
    })
  }

  const advertencias = repetidos > 0 ? [`Avisos repetidos que no se contaron: ${miles(repetidos)}.`] : []
  return { ok: true, analisis: { avisos, areas, advertencias, traeDuracionParada: i.duracionParada !== -1 } }
}

export interface AvisosMaquina {
  equipo: string
  nombre: string
  ubicacion: string
  avisos: number
  correctivos: number
  paradas: number
}

export interface ParadasUbicacion {
  ubicacion: string
  nombre: string
  avisos: number
}

export interface AvisoSinOrden extends AvisoSap {
  /** Días desde el aviso hasta la fecha de los datos; null sin fecha. */
  dias: number | null
}

export interface ResumenAvisos {
  total: number
  desde: string | null
  hasta: string | null
  porTipo: Record<(typeof TIPOS_AVISO)[number], number>
  sinPrefijo: number
  conParada: number
  paradasCorrectivas: number
  sinEquipo: number
  /** Más paradas primero; luego más correctivos. */
  porMaquina: AvisosMaquina[]
  /** Con parada y con equipo: los más recientes primero. */
  paradasConMaquina: AvisoSap[]
  /** Con parada y sin equipo, por ubicación: más avisos primero. */
  paradasSinMaquina: ParadasUbicacion[]
  /** Los más antiguos primero. */
  sinOrden: AvisoSinOrden[]
  /** Avisos con una orden que no está en el IW39; null si el IW39 no se leyó. */
  ordenFueraIw39: number | null
}

const porFechaDesc = (x: AvisoSap, y: AvisoSap) =>
  (y.fecha ?? '').localeCompare(x.fecha ?? '') || y.aviso.localeCompare(x.aviso)

export function resumeAvisos(
  a: AnalisisIw29,
  datosAl: string,
  ih08: AnalisisIh08 | null,
  ordenesIw39: { has(orden: string): boolean } | null,
): ResumenAvisos {
  const porTipo = { MC: 0, MP: 0, MJ: 0, MR: 0, CC: 0 }
  const maquinas = new Map<string, AvisosMaquina>()
  const ubicaciones = new Map<string, ParadasUbicacion>()
  const paradasConMaquina: AvisoSap[] = []
  const sinOrden: AvisoSinOrden[] = []
  let sinPrefijo = 0
  let conParada = 0
  let paradasCorrectivas = 0
  let sinEquipo = 0
  let ordenFuera = 0
  let desde: string | null = null
  let hasta: string | null = null

  for (const v of a.avisos) {
    if (v.tipo === '') sinPrefijo++
    else porTipo[v.tipo]++
    if (v.fecha !== null) {
      if (desde === null || v.fecha < desde) desde = v.fecha
      if (hasta === null || v.fecha > hasta) hasta = v.fecha
    }
    if (v.parada) {
      conParada++
      if (v.tipo === 'MC') paradasCorrectivas++
    }
    if (v.orden === '') {
      sinOrden.push({ ...v, dias: v.fecha === null ? null : Math.round((Date.parse(datosAl) - Date.parse(v.fecha)) / 86_400_000) })
    } else if (ordenesIw39 && !ordenesIw39.has(v.orden)) {
      ordenFuera++
    }
    if (v.equipo === '') {
      sinEquipo++
      if (v.parada) {
        const u = ubicaciones.get(v.ubicacion) ?? { ubicacion: v.ubicacion, nombre: v.nombreUbicacion, avisos: 0 }
        u.avisos++
        ubicaciones.set(v.ubicacion, u)
      }
      continue
    }
    if (v.parada) paradasConMaquina.push(v)
    const clave = ih08 ? maquinaPrincipal(ih08, v.equipo) : v.equipo
    const maestra = ih08?.equipos.get(clave)
    const m = maquinas.get(clave) ?? {
      equipo: clave,
      nombre: maestra?.nombre || (clave === v.equipo ? v.nombreEquipo : ''),
      ubicacion: maestra?.ubicacion || v.ubicacion,
      avisos: 0,
      correctivos: 0,
      paradas: 0,
    }
    m.avisos++
    if (v.tipo === 'MC') m.correctivos++
    if (v.parada) m.paradas++
    maquinas.set(clave, m)
  }

  return {
    total: a.avisos.length,
    desde,
    hasta,
    porTipo,
    sinPrefijo,
    conParada,
    paradasCorrectivas,
    sinEquipo,
    porMaquina: [...maquinas.values()].sort(
      (x, y) => y.paradas - x.paradas || y.correctivos - x.correctivos || x.equipo.localeCompare(y.equipo),
    ),
    paradasConMaquina: paradasConMaquina.sort(porFechaDesc),
    paradasSinMaquina: [...ubicaciones.values()].sort((x, y) => y.avisos - x.avisos || x.ubicacion.localeCompare(y.ubicacion)),
    sinOrden: sinOrden.sort((x, y) => (x.fecha ?? '9').localeCompare(y.fecha ?? '9') || x.aviso.localeCompare(y.aviso)),
    ordenFueraIw39: ordenesIw39 ? ordenFuera : null,
  }
}
