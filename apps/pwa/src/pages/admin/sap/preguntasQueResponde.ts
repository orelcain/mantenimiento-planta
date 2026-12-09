/**
 * «Preguntas que responde»: arma, PURO, las filas de la portada de Global. Cada fila trae la respuesta corta, la cifra
 * principal y la sección donde está el detalle. Si falta un reporte, la fila lo dice y no inventa la cifra.
 * La vista (`PreguntasVista.tsx`) solo pinta lo que sale de aquí.
 */
import { resumeEquipos, type AnalisisIh08 } from '@/services/sap/analisisIh08'
import { resumeAvisos, type AnalisisIw29 } from '@/services/sap/analisisIw29'
import {
  CLASE_CORRECTIVA,
  CLASE_MEJORA,
  CLASE_PREVENTIVA,
  nombreArea,
  resumeOrdenes,
  type AnalisisIw39,
} from '@/services/sap/analisisIw39'
import type { AnalisisMb51 } from '@/services/sap/analisisMb51'
import type { AnalisisMb52 } from '@/services/sap/analisisMb52'
import { cruzaStockConsumo } from '@/services/sap/cruceStockConsumo'
import { cruzaGastoPorMaquina } from '@/services/sap/gastoPorMaquina'
import { periodoDe } from '@/services/sap/periodoSap'
import {
  concentracionTop,
  consumoPorClase,
  consumoSinOrden,
  correctivosPorMaquina,
  cumplimientoPreventiva,
  equiposConFallasRepetidas,
  paradasSinResolver,
  preventivasAtrasadasCriticas,
  registroDuracionParada,
  repuestosCriticosEnCero,
} from '@/services/sap/preguntasSap'
import { cifra } from './formatoSap'

/** Estado de un reporte para las preguntas. */
export type Leido<T> =
  | { estado: 'falta' }
  | { estado: 'cargando' }
  | { estado: 'error' }
  | { estado: 'listo'; analisis: T; datosAl: string }

export interface EntradaPreguntas {
  MB52: Leido<AnalisisMb52>
  MB51: Leido<AnalisisMb51>
  IW29: Leido<AnalisisIw29>
  IW39: Leido<AnalisisIw39>
  IH08: Leido<AnalisisIh08>
}

export type ReporteAnalisis = keyof EntradaPreguntas

/** Sección de Global → Máquinas a la que lleva una fila. */
export type FocoGlobal = 'gasto' | 'correctivos' | 'en-cero' | 'sin-maquina'

export type DestinoPregunta =
  | { pestana: 'global'; foco: FocoGlobal; etiqueta: string }
  | { pestana: ReporteAnalisis; etiqueta: string }

export type GrupoPregunta = 'Gasto' | 'Fallas y paradas' | 'Preventiva' | 'Repuestos y stock' | 'Calidad del maestro'

export const GRUPOS: readonly GrupoPregunta[] = ['Gasto', 'Fallas y paradas', 'Preventiva', 'Repuestos y stock', 'Calidad del maestro']

export interface Respuesta {
  texto: string
  /** Cifra principal; '—' si no se puede calcular. */
  cifra: string
  unidad?: string
}

export interface FilaPregunta {
  id: number
  grupo: GrupoPregunta
  pregunta: string
  destino: DestinoPregunta
  estado: 'listo' | 'falta' | 'cargando' | 'error'
  /** Solo con estado `listo`. */
  respuesta: Respuesta | null
  /** Con estado `falta` o `error`: «Falta cargar IW29», «No se pudo leer el IW39». */
  aviso: string | null
}

const MINIMO_REPETIDAS = 3
const TOP_CONCENTRACION = 10

const DESTINO = {
  gasto: { pestana: 'global', foco: 'gasto', etiqueta: 'Global · Gasto por máquina' },
  correctivos: { pestana: 'global', foco: 'correctivos', etiqueta: 'Global · Más correctivos' },
  enCero: { pestana: 'global', foco: 'en-cero', etiqueta: 'Global · Repuestos en cero' },
  sinMaquina: { pestana: 'global', foco: 'sin-maquina', etiqueta: 'Global · Consumo sin máquina' },
  MB52: { pestana: 'MB52', etiqueta: 'MB52 Stock' },
  MB51: { pestana: 'MB51', etiqueta: 'MB51 Consumo' },
  IW29: { pestana: 'IW29', etiqueta: 'IW29 Avisos' },
  IW39: { pestana: 'IW39', etiqueta: 'IW39 Órdenes' },
  IH08: { pestana: 'IH08', etiqueta: 'IH08 Equipos' },
} as const satisfies Record<string, DestinoPregunta>

/** Porcentaje en formato local; `decimales` fijos. «—» si la base es 0. */
export function porcentaje(parte: number, total: number, decimales = 0): string {
  if (total <= 0) return '—'
  return `${((parte / total) * 100).toLocaleString('es-CL', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} %`
}

const plural = (n: number, uno: string, varios: string) => `${cifra(n)} ${n === 1 ? uno : varios}`
const minusculas = (t: string) => t.toLowerCase()

/** «a, b y c». */
function enumera(partes: string[]): string {
  if (partes.length <= 1) return partes.join('')
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`
}

interface Definicion {
  grupo: GrupoPregunta
  pregunta: string
  destino: DestinoPregunta
  requiere: ReporteAnalisis[]
  responde: (d: Datos) => Respuesta
}

/** Todo lo ya calculado, perezoso: cada cruce se hace una vez y solo si alguna pregunta lista lo pide. */
interface Datos {
  mb52: AnalisisMb52
  mb51: AnalisisMb51
  iw29: AnalisisIw29
  iw39: AnalisisIw39
  ih08: AnalisisIh08
  datosAlIw29: string
  datosAlIw39: string
  datosAlIh08: string
  /** Nombre corto de la planta de una ubicación (IW39, IW29 de respaldo). */
  planta: (ubicacion: string) => string
  /** «NOMBRE (Planta)» de una máquina del IH08. */
  maquina: (equipo: string) => string
  gasto: () => NonNullable<ReturnType<typeof cruzaGastoPorMaquina>> | null
  avisos: () => ReturnType<typeof resumeAvisos>
  ordenes: () => ReturnType<typeof resumeOrdenes>
}

const SIN_VALOR: Respuesta = { texto: 'El MB51 no trae la orden o el importe en una sola moneda.', cifra: '—' }

const DEFINICIONES: Definicion[] = [
  /* ------------------------------------------------------------------ Gasto */
  {
    grupo: 'Gasto',
    pregunta: '¿Cuánto se gastó en repuestos y materiales?',
    destino: DESTINO.gasto,
    requiere: ['MB51', 'IW39', 'IH08', 'MB52'],
    responde: (d) => {
      const g = d.gasto()
      if (!g) return SIN_VALOR
      const moneda = d.mb51.moneda ?? ''
      return {
        texto: `${moneda} ${cifra(g.total)} a órdenes de mantención; ${cifra(g.conMaquina)} (${porcentaje(g.conMaquina, g.total)}) con máquina.`.trim(),
        cifra: cifra(g.total),
        unidad: d.mb51.moneda ?? undefined,
      }
    },
  },
  {
    grupo: 'Gasto',
    pregunta: '¿Qué máquina gasta más?',
    destino: DESTINO.gasto,
    requiere: ['MB51', 'IW39', 'IH08', 'MB52'],
    responde: (d) => {
      const g = d.gasto()
      if (!g) return SIN_VALOR
      const [a, b] = g.maquinas
      if (!a) return { texto: 'Ningún consumo del período tiene máquina.', cifra: '—' }
      const primera = `${a.nombre || a.equipo} (${d.planta(a.ubicacion)})`
      const segunda = b ? `; le sigue ${b.nombre || b.equipo} (${d.planta(b.ubicacion)}), ${cifra(b.valor)}` : ''
      return { texto: `${primera}${segunda}.`, cifra: cifra(a.valor), unidad: d.mb51.moneda ?? undefined }
    },
  },
  {
    grupo: 'Gasto',
    pregunta: `¿Cuánto concentran las ${TOP_CONCENTRACION} que más gastan?`,
    destino: DESTINO.gasto,
    requiere: ['MB51', 'IW39', 'IH08', 'MB52'],
    responde: (d) => {
      const g = d.gasto()
      if (!g) return SIN_VALOR
      const c = concentracionTop(g, TOP_CONCENTRACION)
      return {
        texto: `De los ${cifra(g.conMaquina)} con máquina, repartidos en ${plural(g.maquinas.length, 'máquina', 'máquinas')}.`,
        cifra: c === null ? '—' : porcentaje(c, 1, 1),
      }
    },
  },
  {
    grupo: 'Gasto',
    pregunta: '¿Cuánto va a preventiva y cuánto a correctiva?',
    destino: DESTINO.MB51,
    requiere: ['MB51', 'IW39'],
    responde: (d) => {
      const c = consumoPorClase(d.mb51, d.iw39)
      if (!c) return SIN_VALOR
      const de = (clase: string) => c.clases.find((x) => x.clase === clase)?.valor ?? 0
      const partes = [
        [CLASE_PREVENTIVA, 'preventiva'],
        [CLASE_CORRECTIVA, 'correctiva'],
        [CLASE_MEJORA, 'mejora'],
      ].map(([clase, nombre]) => `${nombre} ${clase} ${cifra(de(clase!))} (${porcentaje(de(clase!), c.total, 1)})`)
      return { texto: `Consumo a órdenes por clase: ${partes.join(' · ')}.`, cifra: porcentaje(de(CLASE_PREVENTIVA), c.total, 1), unidad: 'a preventiva' }
    },
  },
  {
    grupo: 'Gasto',
    pregunta: '¿Cuánto sale de bodega sin orden de mantención?',
    destino: DESTINO.MB51,
    requiere: ['MB51'],
    responde: (d) => {
      const s = consumoSinOrden(d.mb51)
      if (!s) return SIN_VALOR
      const primeros = s.materiales.slice(0, 3).map((m) => minusculas(m.descripcion || m.material))
      const cola = primeros.length > 0 ? ` Los primeros: ${enumera(primeros)}.` : ''
      return {
        texto: `${d.mb51.moneda ?? ''} ${cifra(s.valor)} de ${cifra(s.total)} del consumo no lleva orden.${cola}`.trim(),
        cifra: porcentaje(s.valor, s.total),
      }
    },
  },

  /* ------------------------------------------------------- Fallas y paradas */
  {
    grupo: 'Fallas y paradas',
    pregunta: '¿Qué máquina tiene más correctivos?',
    destino: DESTINO.correctivos,
    requiere: ['IW29', 'IW39', 'IH08'],
    responde: (d) => {
      const c = correctivosPorMaquina(d.iw29.avisos, d.iw39.ordenes, d.ih08, periodoDe(d.datosAlIw39))
      const total = (x: { avisosMc: number; ordenesCorrectivas: number }) => x.avisosMc + x.ordenesCorrectivas
      const [primera] = [...c].sort((x, y) => total(y[1]) - total(x[1]) || x[0].localeCompare(y[0]))
      if (!primera || total(primera[1]) === 0) return { texto: 'Ningún correctivo en el período.', cifra: '0' }
      const [equipo, x] = primera
      return {
        texto: `${d.maquina(equipo)}: ${plural(x.avisosMc, 'aviso MC', 'avisos MC')} y ${plural(x.ordenesCorrectivas, `orden ${CLASE_CORRECTIVA}`, `órdenes ${CLASE_CORRECTIVA}`)}.`,
        cifra: cifra(total(x)),
      }
    },
  },
  {
    grupo: 'Fallas y paradas',
    pregunta: '¿Cuántas fallas detuvieron un equipo?',
    destino: DESTINO.IW29,
    requiere: ['IW29'],
    responde: (d) => {
      const r = d.avisos()
      return { texto: `${cifra(r.conParada)} de ${cifra(r.total)} avisos llevan «Parada».`, cifra: porcentaje(r.conParada, r.total) }
    },
  },
  {
    grupo: 'Fallas y paradas',
    pregunta: '¿Qué máquina se detuvo más veces?',
    destino: DESTINO.IW29,
    requiere: ['IW29', 'IH08'],
    responde: (d) => {
      const [a, b] = d.avisos().porMaquina
      if (!a || a.paradas === 0) return { texto: 'Ningún aviso con «Parada» tiene equipo.', cifra: '0' }
      const segunda = b && b.paradas > 0 ? `; le sigue ${b.nombre || b.equipo} (${d.planta(b.ubicacion)}) con ${cifra(b.paradas)}` : ''
      return { texto: `${a.nombre || a.equipo} (${d.planta(a.ubicacion)})${segunda}.`, cifra: cifra(a.paradas), unidad: 'paradas' }
    },
  },
  {
    grupo: 'Fallas y paradas',
    pregunta: '¿Qué equipos fallan una y otra vez?',
    destino: DESTINO.IW29,
    requiere: ['IW29'],
    responde: (d) => {
      const r = equiposConFallasRepetidas(d.iw29.avisos, MINIMO_REPETIDAS)
      const primeros = r.slice(0, 2).map((e) => `${e.nombre || e.equipo} (${d.planta(e.ubicacion)}) ${cifra(e.avisos)}`)
      const cola = primeros.length > 0 ? `; ${enumera(primeros)}` : ''
      return {
        texto: `Equipos con ${MINIMO_REPETIDAS} o más avisos MC${cola}.`,
        cifra: cifra(r.length),
        unidad: 'equipos',
      }
    },
  },
  {
    grupo: 'Fallas y paradas',
    pregunta: '¿Qué paradas siguen sin resolver?',
    destino: DESTINO.IW29,
    requiere: ['IW29', 'IW39'],
    responde: (d) => {
      const p = paradasSinResolver(d.iw29.avisos, d.iw39.ordenes)
      return {
        texto: `${cifra(p.sinOrden.length)} sin orden y ${cifra(p.ordenAbierta.length)} con la orden todavía abierta.`,
        cifra: cifra(p.sinOrden.length + p.ordenAbierta.length),
      }
    },
  },

  /* ------------------------------------------------------------- Preventiva */
  {
    grupo: 'Preventiva',
    pregunta: '¿Se hace la preventiva programada?',
    destino: DESTINO.IW39,
    requiere: ['IW39'],
    responde: (d) => {
      const c = cumplimientoPreventiva(d.iw39.ordenes, periodoDe(d.datosAlIw39))
      return {
        texto: `${cifra(c.ejecutadas)} de ${cifra(c.vencidas)} preventivas vencidas tienen notificación; ${plural(c.noEjecutadas, 'se cerró', 'se cerraron')} sin ejecutar.`,
        cifra: porcentaje(c.ejecutadas, c.vencidas, 1),
      }
    },
  },
  {
    grupo: 'Preventiva',
    pregunta: '¿Qué máquinas críticas no tienen preventiva?',
    destino: DESTINO.IH08,
    requiere: ['IH08', 'IW39'],
    responde: (d) => {
      const r = resumeEquipos(d.ih08, null, d.iw39.ordenes, periodoDe(d.datosAlIw39)).criticasSinPreventiva ?? []
      return { texto: `Máquinas A sin ninguna orden ${CLASE_PREVENTIVA} en el período.`, cifra: cifra(r.length), unidad: 'máquinas' }
    },
  },
  {
    grupo: 'Preventiva',
    pregunta: '¿Cuántas órdenes están atrasadas?',
    destino: DESTINO.IW39,
    requiere: ['IW39'],
    responde: (d) => {
      const r = d.ordenes()
      const de = (clase: string) => r.atrasadas.filter((o) => o.clase === clase).length
      return {
        texto: `De ${cifra(r.abiertas)} abiertas: ${cifra(de(CLASE_PREVENTIVA))} preventivas, ${cifra(de(CLASE_CORRECTIVA))} correctivas y ${cifra(de(CLASE_MEJORA))} de mejora.`,
        cifra: cifra(r.atrasadas.length),
      }
    },
  },
  {
    grupo: 'Preventiva',
    pregunta: '¿Qué máquina crítica acumula más preventivas atrasadas?',
    destino: DESTINO.IW39,
    requiere: ['IW39', 'IH08'],
    responde: (d) => {
      const r = preventivasAtrasadasCriticas(d.ordenes().atrasadas, d.ih08)
      const [a] = r
      if (!a) return { texto: 'Ninguna máquina A tiene preventivas atrasadas.', cifra: '0' }
      return {
        texto: `${a.nombre || a.equipo} (${d.planta(a.ubicacion)}) con ${cifra(a.atrasadas)}; ${plural(r.length, 'máquina A tiene', 'máquinas A tienen')} alguna.`,
        cifra: cifra(a.atrasadas),
      }
    },
  },
  {
    grupo: 'Preventiva',
    pregunta: '¿Cuánto pesa la preventiva frente a la correctiva?',
    destino: DESTINO.IW39,
    requiere: ['IW39'],
    responde: (d) => {
      const r = d.ordenes()
      return {
        texto: `${cifra(r.preventivas)} órdenes ${CLASE_PREVENTIVA} frente a ${cifra(r.correctivas)} ${CLASE_CORRECTIVA}.`,
        cifra: porcentaje(r.preventivas, r.preventivas + r.correctivas),
        unidad: 'preventivas',
      }
    },
  },

  /* ------------------------------------------------------ Repuestos y stock */
  {
    grupo: 'Repuestos y stock',
    pregunta: '¿Qué repuestos de máquinas críticas están en cero?',
    destino: DESTINO.enCero,
    requiere: ['MB51', 'IW39', 'IH08', 'MB52'],
    responde: (d) => {
      const g = d.gasto()
      if (!g) return SIN_VALOR
      const r = repuestosCriticosEnCero(g, d.ih08)
      const max = r[0]?.maquinas.length ?? 0
      const primeros = r.filter((x) => x.maquinas.length === max).length
      return {
        texto: r.length === 0 ? 'Ningún repuesto usado por máquinas A está en cero.' : `Los primeros ${cifra(primeros)} los usan ${plural(max, 'máquina', 'máquinas')}.`,
        cifra: cifra(r.length),
        unidad: 'repuestos',
      }
    },
  },
  {
    grupo: 'Repuestos y stock',
    pregunta: '¿Cuánto stock está quieto?',
    destino: DESTINO.MB52,
    requiere: ['MB52', 'MB51'],
    responde: (d) => {
      const c = cruzaStockConsumo(d.mb52, d.mb51)
      const zrep = d.mb52.porTipo.find((t) => t.tipo === 'ZREP')?.valor ?? null
      if (c.valorSinMovimiento === null || zrep === null) {
        return { texto: `${cifra(c.sinMovimiento.length)} repuestos con stock y sin movimiento en el período.`, cifra: cifra(c.sinMovimiento.length), unidad: 'repuestos' }
      }
      return {
        texto: `${cifra(c.sinMovimiento.length)} repuestos con stock y sin movimiento en el período: ${porcentaje(c.valorSinMovimiento, zrep)} del valor en repuestos (${cifra(zrep)}).`,
        cifra: cifra(c.valorSinMovimiento),
        unidad: d.mb52.moneda ?? undefined,
      }
    },
  },
  {
    grupo: 'Repuestos y stock',
    pregunta: '¿Cuánto vale la bodega?',
    destino: DESTINO.MB52,
    requiere: ['MB52'],
    responde: (d) => {
      const total = d.mb52.valorTotal
      if (total === null) return { texto: 'El MB52 no trae el valor en una sola moneda.', cifra: '—' }
      const zrep = d.mb52.porTipo.find((t) => t.tipo === 'ZREP')?.valor ?? 0
      return { texto: `De ello ${cifra(zrep)} (${porcentaje(zrep, total)}) en repuestos ZREP.`, cifra: cifra(total), unidad: d.mb52.moneda ?? undefined }
    },
  },

  /* ---------------------------------------------------- Calidad del maestro */
  {
    grupo: 'Calidad del maestro',
    pregunta: '¿Cuánto gasto no se puede asignar a una máquina?',
    destino: DESTINO.sinMaquina,
    requiere: ['MB51', 'IW39', 'IH08', 'MB52'],
    responde: (d) => {
      const g = d.gasto()
      if (!g) return SIN_VALOR
      return {
        texto: `${porcentaje(g.sinMaquina, g.total)} del consumo a órdenes va a órdenes sin equipo; se muestra por ubicación.`,
        cifra: cifra(g.sinMaquina),
        unidad: d.mb51.moneda ?? undefined,
      }
    },
  },
  {
    grupo: 'Calidad del maestro',
    pregunta: '¿Cuántos avisos no indican equipo?',
    destino: DESTINO.IW29,
    requiere: ['IW29'],
    responde: (d) => {
      const r = d.avisos()
      return { texto: `${cifra(r.sinEquipo)} de ${cifra(r.total)} avisos.`, cifra: porcentaje(r.sinEquipo, r.total) }
    },
  },
  {
    grupo: 'Calidad del maestro',
    pregunta: '¿Cuántas órdenes no indican equipo?',
    destino: DESTINO.IW39,
    requiere: ['IW39'],
    responde: (d) => {
      const r = d.ordenes()
      return { texto: `${cifra(r.sinEquipo)} de ${cifra(r.total)} órdenes.`, cifra: porcentaje(r.sinEquipo, r.total) }
    },
  },
  {
    grupo: 'Calidad del maestro',
    pregunta: '¿Se registra cuánto dura una parada?',
    destino: DESTINO.IW29,
    requiere: ['IW29'],
    responde: (d) => {
      if (!d.iw29.traeDuracionParada) return { texto: 'El IW29 no trae la columna «Duración parada».', cifra: '—' }
      const r = registroDuracionParada(d.iw29.avisos)
      return {
        texto: `Solo ${cifra(r.conDuracion)} de ${cifra(r.conParada)} avisos con parada traen duración: las horas de parada no son confiables.`,
        cifra: porcentaje(r.conDuracion, r.conParada),
      }
    },
  },
  {
    grupo: 'Calidad del maestro',
    pregunta: '¿Qué equipos están mal colgados en el maestro?',
    destino: DESTINO.IH08,
    requiere: ['IH08'],
    responde: (d) => ({
      texto: 'Sin ubicación, inactivos o montados en un equipo que no está en el archivo.',
      cifra: cifra(resumeEquipos(d.ih08, null, null, periodoDe(d.datosAlIh08)).revisar.length),
      unidad: 'equipos',
    }),
  },
]

function memo<T>(f: () => T): () => T {
  let hecho = false
  let valor: T
  return () => {
    if (!hecho) {
      valor = f()
      hecho = true
    }
    return valor
  }
}

/** Las 23 filas, en el orden de los grupos. */
export function preguntasQueResponde(e: EntradaPreguntas): FilaPregunta[] {
  const lista = (r: ReporteAnalisis) => (e[r].estado === 'listo' ? (e[r] as { analisis: unknown }).analisis : null)
  const mb52 = lista('MB52') as AnalisisMb52 | null
  const mb51 = lista('MB51') as AnalisisMb51 | null
  const iw29 = lista('IW29') as AnalisisIw29 | null
  const iw39 = lista('IW39') as AnalisisIw39 | null
  const ih08 = lista('IH08') as AnalisisIh08 | null
  const datosAl = (r: ReporteAnalisis) => (e[r].estado === 'listo' ? (e[r] as { datosAl: string }).datosAl : '')
  const areas = new Map([...(iw29?.areas ?? []), ...(iw39?.areas ?? [])])
  const planta = (ubicacion: string) => nombreArea(areas, ubicacion)

  // Los campos se leen solo si la pregunta tiene sus reportes listos: los `!` no se evalúan sin ellos.
  const datos: Datos = {
    get mb52() { return mb52! },
    get mb51() { return mb51! },
    get iw29() { return iw29! },
    get iw39() { return iw39! },
    get ih08() { return ih08! },
    datosAlIw29: datosAl('IW29'),
    datosAlIw39: datosAl('IW39'),
    datosAlIh08: datosAl('IH08'),
    planta,
    maquina: (equipo) => {
      const m = ih08?.equipos.get(equipo)
      return `${m?.nombre || equipo} (${planta(m?.ubicacion ?? '')})`
    },
    gasto: memo(() => cruzaGastoPorMaquina(mb51!, iw39!, ih08!, mb52!)),
    avisos: memo(() => resumeAvisos(iw29!, datosAl('IW29'), ih08, iw39?.ordenes ?? null)),
    ordenes: memo(() => resumeOrdenes(iw39!, datosAl('IW39'))),
  }

  return DEFINICIONES.map((def, i): FilaPregunta => {
    const base = { id: i + 1, grupo: def.grupo, pregunta: def.pregunta, destino: def.destino }
    const faltan = def.requiere.filter((r) => e[r].estado === 'falta')
    if (faltan.length > 0) return { ...base, estado: 'falta', respuesta: null, aviso: `Falta cargar ${enumera(faltan)}` }
    const malos = def.requiere.filter((r) => e[r].estado === 'error')
    if (malos.length > 0) return { ...base, estado: 'error', respuesta: null, aviso: `No se pudo leer ${enumera(malos.map((r) => `el ${r}`))}` }
    if (def.requiere.some((r) => e[r].estado !== 'listo')) return { ...base, estado: 'cargando', respuesta: null, aviso: null }
    return { ...base, estado: 'listo', respuesta: def.responde(datos), aviso: null }
  })
}
