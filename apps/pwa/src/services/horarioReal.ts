/**
 * Horario real para la rueda de ventanas — dominio puro.
 *
 * La rueda nació con una BASE DE EJEMPLO (`baseDia`) y quedó ahí: cargar el
 * horario de seis máquinas a mano no lo hizo nadie, así que las «ventanas para
 * mantención» que mostraba no eran las de la planta. Este módulo arma la capa
 * de ocupación (`areas`) de una semana desde dos fuentes:
 *
 *   1. Lo que Shoplogix registró: la ventana efectiva de cada turno de la línea
 *      (primer → último estado produciendo). Es lo que de verdad pasó, horas
 *      extra incluidas.
 *   2. El horario de planta dictado en terreno, como referencia para cuando no
 *      hay datos (semana futura, máquina sin Shoplogix).
 *
 * Higiene no tiene horario propio: entra cuando la línea para (definición de
 * terreno, 12-dic-2026). Por eso:
 *   - en cada colación registrada en Shoplogix se pinta «higiene en colación» (X);
 *   - al terminar el turno, higiene arranca con la ÚLTIMA PIEZA (último estado
 *     produciendo de la Baader) y dura un largo de referencia configurable, que
 *     se corta si el siguiente turno entra antes. Con horas extra, la última
 *     pieza se corre y la higiene se corre con ella.
 *
 * La Grader no está en Shoplogix: su última pieza se aproxima con la última de
 * las 142 (le llega minutos después).
 *
 * La capa de Mantención (`mant`) NO se toca: es lo que decidimos nosotros, no
 * el horario de la máquina.
 *
 * ⚠ Tiempo: Shoplogix guarda wall-clock-as-UTC. Todo acá se lee con
 * `getUTC*` / `Date.UTC`, nunca con la hora local del navegador.
 */

import { SLOTS_POR_DIA, MINUTOS_POR_SLOT, type DiaRueda, type MaquinaRueda } from './ruedaVentanas'
import { CHONCHI_EVISCERADORAS, CHONCHI_FILETE } from './shoplogix/shoplogixMachines'

export const SLOTS_POR_SEMANA = SLOTS_POR_DIA * 7
const MS_POR_SLOT = MINUTOS_POR_SLOT * 60_000
const MS_POR_DIA = 86_400_000

/**
 * Largo de REFERENCIA de la higiene tras la última pieza. No es un horario: es
 * cuánto se reserva para lavar antes de dar la máquina por libre. Editable.
 */
export const HIGIENE_MIN_POR_DEFECTO = 120

/** Línea de Shoplogix de la que se toma el horario. */
export type LineaShoplogix = 'chonchi' | 'filete' | 'yal'

export const LINEA_LABEL: Record<LineaShoplogix, string> = {
  chonchi: 'Eviscerado Chonchi',
  filete: 'Filete',
  yal: 'Eviscerado Yal',
}

/**
 * Qué línea marca el horario de cada máquina de la rueda.
 *
 * Shoplogix instrumenta las Baader, no el resto: el Grader recibe de las 142 y
 * la GEA de filete todavía no está integrada, así que heredan el horario de su
 * línea. Una máquina que no está acá no se lee: mejor sin dato que con el
 * horario de otra línea.
 */
const LINEA_POR_MAQUINA: Record<string, LineaShoplogix> = {
  grader: 'chonchi',
  'baader142-n1': 'chonchi',
  'baader142-n2': 'chonchi',
  'baader142-n3': 'chonchi',
  baader200: 'filete',
  gea: 'filete',
}

export function lineaDeMaquina(maquinaId: string): LineaShoplogix | null {
  return LINEA_POR_MAQUINA[maquinaId] ?? null
}

const idsDe = (lista: readonly { machineid: string }[]) => lista.map((m) => m.machineid)
const evisc = (n: number) => (CHONCHI_EVISCERADORAS[n] ? [CHONCHI_EVISCERADORAS[n].machineid] : [])

/**
 * Qué máquinas de Shoplogix marcan la última pieza y las colaciones de cada
 * máquina de la rueda. N1/N2/N3 = Evisceradora 1/2/3. La Grader recibe de las
 * tres, así que para ella cuenta la última pieza de cualquiera y la colación en
 * que paran todas.
 */
const SHOPLOGIX_POR_MAQUINA: Record<string, string[]> = {
  'baader142-n1': evisc(0),
  'baader142-n2': evisc(1),
  'baader142-n3': evisc(2),
  grader: idsDe(CHONCHI_EVISCERADORAS),
  baader200: idsDe(CHONCHI_FILETE),
  gea: idsDe(CHONCHI_FILETE),
}

export function maquinasShoplogixDe(maquinaId: string): string[] {
  return SHOPLOGIX_POR_MAQUINA[maquinaId] ?? []
}

/** Un tramo de proceso, en wall-clock-as-UTC. */
export interface TramoProduccion {
  inicio: Date
  fin: Date
}

// ─────────────────────────────────────────────────────────────────────────────
// Semana
// ─────────────────────────────────────────────────────────────────────────────

/** `YYYY-MM-DD` desde los campos UTC. */
export function dateKeyUTC(d: Date): string {
  return d.toISOString().slice(0, 10)
}

/** Lunes 00:00 (UTC) de la semana que contiene `fecha`. */
export function lunesDe(fecha: Date): Date {
  const base = Date.UTC(fecha.getUTCFullYear(), fecha.getUTCMonth(), fecha.getUTCDate())
  const dow = (new Date(base).getUTCDay() + 6) % 7 // lunes = 0
  return new Date(base - dow * MS_POR_DIA)
}

export function sumarDias(fecha: Date, dias: number): Date {
  return new Date(fecha.getTime() + dias * MS_POR_DIA)
}

/**
 * «Hoy» de la planta como wall-clock-as-UTC: los campos UTC del resultado son la
 * hora de reloj de Chiloé. Así se compara de igual a igual con Shoplogix.
 */
export function ahoraDePlanta(ahora: Date = new Date(), zona = 'America/Santiago'): Date {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: zona,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(ahora)
  const v = (t: string) => Number(partes.find((p) => p.type === t)?.value ?? 0)
  return new Date(Date.UTC(v('year'), v('month') - 1, v('day'), v('hour'), v('minute')))
}

/** «8 dic – 14 dic». Para rotular la semana sin ambigüedad. */
export function rotuloSemana(lunes: Date): string {
  const f = (d: Date) =>
    d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace('.', '')
  return `${f(lunes)} – ${f(sumarDias(lunes, 6))}`
}

// ─────────────────────────────────────────────────────────────────────────────
// Pintado
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Arma la ocupación de los 7 días (lunes = 0) desde los tramos de proceso.
 *
 * - El inicio se redondea hacia abajo y el fin hacia arriba al tramo de 5 min:
 *   un turno que corre 21:13–05:16 ocupa el equipo 21:10–05:20, no menos.
 * - Lo que cae fuera de la semana se recorta.
 * - Las colaciones dentro del turno quedan como higiene en colación (X).
 * - Higiene se pinta desde la última pieza y se corta al llegar el siguiente
 *   turno: si entre dos turnos hay menos de `higieneMin`, no queda ventana.
 */
export function ocupacionSemana(
  tramos: readonly TramoProduccion[],
  lunes: Date,
  higieneMin: number = HIGIENE_MIN_POR_DEFECTO,
  colaciones: readonly TramoProduccion[] = [],
): string[] {
  const capa: string[] = new Array(SLOTS_POR_SEMANA).fill('0')
  const t0 = lunes.getTime()
  const valido = (t: TramoProduccion) =>
    Number.isFinite(t.inicio.getTime()) && Number.isFinite(t.fin.getTime()) && t.fin.getTime() > t.inicio.getTime()

  for (const t of tramos) {
    if (!valido(t)) continue
    const desde = Math.max(0, Math.floor((t.inicio.getTime() - t0) / MS_POR_SLOT))
    const hasta = Math.min(SLOTS_POR_SEMANA, Math.ceil((t.fin.getTime() - t0) / MS_POR_SLOT))
    for (let i = desde; i < hasta; i++) capa[i] = 'P'
  }

  // Colación dentro del turno: la línea para y entra higiene (X). Se redondea
  // hacia ADENTRO, y solo pisa proceso: una colación fuera del turno no ocupa nada.
  for (const c of colaciones) {
    if (!valido(c)) continue
    const desde = Math.max(0, Math.ceil((c.inicio.getTime() - t0) / MS_POR_SLOT))
    const hasta = Math.min(SLOTS_POR_SEMANA, Math.floor((c.fin.getTime() - t0) / MS_POR_SLOT))
    for (let i = desde; i < hasta; i++) if (capa[i] === 'P') capa[i] = 'X'
  }

  // Higiene tras la última pieza: solo sobre tramos libres, y se corta en lo
  // primero que ya esté ocupado (el turno siguiente).
  const slotsHigiene = Math.max(0, Math.round(higieneMin / MINUTOS_POR_SLOT))
  if (slotsHigiene > 0) {
    for (let i = 0; i < SLOTS_POR_SEMANA - 1; i++) {
      const ultimaPieza = (capa[i] === 'P' || capa[i] === 'X') && capa[i + 1] === '0'
      if (!ultimaPieza) continue
      for (let k = 1; k <= slotsHigiene && i + k < SLOTS_POR_SEMANA; k++) {
        if (capa[i + k] !== '0') break
        capa[i + k] = 'H'
      }
    }
  }

  const dias: string[] = []
  for (let d = 0; d < 7; d++) dias.push(capa.slice(d * SLOTS_POR_DIA, (d + 1) * SLOTS_POR_DIA).join(''))
  return dias
}

/**
 * Reemplaza el horario de la máquina por el armado acá. Conserva la capa de
 * Mantención de cada día: el plan de intervención es nuestro y no debe borrarse
 * porque cambió el horario de producción.
 */
export function aplicarOcupacion(maquina: MaquinaRueda, areasSemana: readonly string[]): MaquinaRueda {
  return {
    ...maquina,
    semana: maquina.semana.map((d, i): DiaRueda => {
      const areas = areasSemana[i]
      return areas && areas.length === SLOTS_POR_DIA ? { areas, mant: d.mant } : d
    }),
  }
}

/** Horas de proceso por día. Para la vista previa antes de aplicar. */
export function horasProcesoPorDia(areasSemana: readonly string[]): number[] {
  return areasSemana.map((a) => {
    let n = 0
    for (const c of a) if (c === 'P') n++
    return (n * MINUTOS_POR_SLOT) / 60
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Fuente 1 · Shoplogix
// ─────────────────────────────────────────────────────────────────────────────

/** Lo que importa de un doc padre de turno para ubicar la producción. */
export interface TurnoShoplogix {
  effectiveStart: Date | null
  effectiveEnd: Date | null
  officialStart: Date | null
  officialEnd: Date | null
  scheduledStart: Date | null
  scheduledEnd: Date | null
}

function fechaValida(d: Date | null): d is Date {
  return d instanceof Date && Number.isFinite(d.getTime()) && d.getTime() > 0
}

/**
 * Tramo de proceso de un turno. Va primero la ventana EFECTIVA (primer → último
 * pescado), que es lo que ocupó la máquina de verdad. Si el doc es viejo y no la
 * trae, el horario oficial y después el programado. Un turno sin ninguna fecha
 * válida no aporta nada.
 */
export function tramoDeTurno(t: TurnoShoplogix): TramoProduccion | null {
  const pares: Array<[Date | null, Date | null]> = [
    [t.effectiveStart, t.effectiveEnd],
    [t.officialStart, t.officialEnd],
    [t.scheduledStart, t.scheduledEnd],
  ]
  for (const [ini, fin] of pares) {
    if (fechaValida(ini) && fechaValida(fin) && fin.getTime() > ini.getTime()) return { inicio: ini, fin }
  }
  return null
}

/** Lo mínimo de un estado de Shoplogix (`UpstreamMachineState`). */
export interface EstadoMaquina {
  startAt: Date
  endAt: Date
  type: string
  reason: string
}

const esColacion = (reason: string) =>
  reason.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().includes('COLACION')

function intersectar(a: TramoProduccion[], b: TramoProduccion[]): TramoProduccion[] {
  const out: TramoProduccion[] = []
  for (const x of a) {
    for (const y of b) {
      const ini = Math.max(x.inicio.getTime(), y.inicio.getTime())
      const fin = Math.min(x.fin.getTime(), y.fin.getTime())
      if (fin > ini) out.push({ inicio: new Date(ini), fin: new Date(fin) })
    }
  }
  return out
}

/**
 * Proceso y colaciones de un turno desde los estados de sus máquinas.
 *
 * - Proceso: del primer al ÚLTIMO estado produciendo de cualquiera de las
 *   máquinas (la última pieza). Los paros del medio siguen siendo proceso: la
 *   máquina está tomada aunque esté detenida.
 * - Colación: los paros con razón COLACIÓN. Con varias máquinas cuenta solo el
 *   rato en que paran TODAS (la Grader sigue recibiendo si una 142 trabaja).
 */
export function tramosDeEstados(porMaquina: readonly (readonly EstadoMaquina[])[]): {
  produccion: TramoProduccion | null
  colaciones: TramoProduccion[]
} {
  let ini = Infinity
  let fin = -Infinity
  let colaciones: TramoProduccion[] | null = null
  for (const estados of porMaquina) {
    // Máquina sin datos ese turno: no opina (ni sobre proceso ni sobre colación).
    if (estados.length === 0) continue
    const propias: TramoProduccion[] = []
    for (const e of estados) {
      const a = e.startAt.getTime()
      const b = e.endAt.getTime()
      if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) continue
      if (e.type === 'uptime') {
        ini = Math.min(ini, a)
        fin = Math.max(fin, b)
      } else if (esColacion(e.reason)) {
        propias.push({ inicio: e.startAt, fin: e.endAt })
      }
    }
    colaciones = colaciones === null ? propias : intersectar(colaciones, propias)
  }
  if (!Number.isFinite(ini) || !Number.isFinite(fin)) return { produccion: null, colaciones: [] }
  return { produccion: { inicio: new Date(ini), fin: new Date(fin) }, colaciones: colaciones ?? [] }
}

export function tramosDeTurnos(turnos: readonly TurnoShoplogix[]): TramoProduccion[] {
  return turnos.map(tramoDeTurno).filter((t): t is TramoProduccion => t !== null)
}

// ─────────────────────────────────────────────────────────────────────────────
// Fuente 2 · horario de planta (referencia)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Turnos de eviscerado y filete como se dictaron en terreno (12-dic-2026):
 *   - lunes, primera noche: 00:00 – 07:15
 *   - turno día, lunes a viernes: 09:15 – 17:15
 *   - noches, de lunes a viernes: 21:15 – 05:15 del día siguiente (la última
 *     termina el sábado 05:15)
 * La higiene de 07:15 a 09:15 sale sola del supuesto de 2 h tras cada bloque.
 *
 * Es REFERENCIA: las horas extra (entrar ~2 h antes) solo aparecen en lo real.
 */
interface TurnoPlantilla {
  dia: number
  desde: [number, number]
  /** Duración en minutos: así la noche que cruza medianoche no es un caso aparte. */
  minutos: number
}

const PLANTILLA_EVISCERADO_FILETE: TurnoPlantilla[] = [
  { dia: 0, desde: [0, 0], minutos: 7 * 60 + 15 },
  ...[0, 1, 2, 3, 4].map((dia) => ({ dia, desde: [9, 15] as [number, number], minutos: 8 * 60 })),
  ...[0, 1, 2, 3, 4].map((dia) => ({ dia, desde: [21, 15] as [number, number], minutos: 8 * 60 })),
]

export function tramosPlantilla(lunes: Date): TramoProduccion[] {
  return PLANTILLA_EVISCERADO_FILETE.map((t) => {
    const ini = lunes.getTime() + t.dia * MS_POR_DIA + (t.desde[0] * 60 + t.desde[1]) * 60_000
    return { inicio: new Date(ini), fin: new Date(ini + t.minutos * 60_000) }
  })
}
