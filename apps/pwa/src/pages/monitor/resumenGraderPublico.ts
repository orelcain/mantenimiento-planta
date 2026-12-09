/**
 * Resumen del Grader para el enlace público del monitor (tarjeta «Grader» de «El turno»).
 *
 * Las reglas de `graderEspejo*` exigen sesión, y el monitor se abre sin ella. Por eso el servidor calcula este
 * resumen y lo copia al documento público del turno: SOLO totales (P0 %, desglose Mantención/seteo, peso medio,
 * toneladas, calibre, lote), nunca piezas individuales.
 *
 * ÚNICA EXCEPCIÓN, aprobada por Orel el 07-12-2026 («Sí, para todos»): `gates.pz`, las piezas de los últimos 4 min con SOLO segundo + gate
 * (y en Gate 0 el código de la causa). Nada de peso, lote, calibre ni calidad por pieza, y solo en `vivo/grader` (`conGates`), nunca en el
 * documento grande ni en el historial. Lo vigila `__tests__/gatesVivo.test.ts`.
 *
 * SEGUNDA EXCEPCIÓN, pedida por Orel el 09-12-2026: el detalle de cada pieza de P0, y SOLO de las de P0, en `p0Grader.pp*`: segundo,
 * causa (motivo y detalle), si el motivo vino de Matrix o es estimado, cantidad, gramos por pieza, calidad, lote, calibre por su peso,
 * producto y conservación de Gate 0, y su destino (las gates que recibían su peso, con su número, calibre, calidad, producto y
 * conservación en ese momento). Hasta `TOPE_PIEZAS_P0` por turno. Va donde va `p0Grader`: `vivo/grader`, el documento del turno y su
 * historial (de donde la guardia de tamaño lo quita primero). Ninguna otra pieza se publica con peso, lote, calibre ni calidad.
 *
 * Es un núcleo PURO, con la misma regla que la pestaña Grader (`clasificarP0`, `loteVivo`, `elegirFuenteP0`): la
 * PWA lo prueba y el backend lo usa empaquetado (`functions/lib/resumenGraderPublico.cjs`, ver
 * `scripts/build-resumen-grader.mjs`). Cambiar la regla acá y regenerar.
 *
 * Convención de hora: wall-clock-as-UTC (la misma del espejo). Nada usa la zona del equipo.
 */
import { parsearFilas, type PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { clasificarP0 } from '@/services/grader/espejo/motivoP0'
import { elegirFuenteP0, registrosP0 } from '@/services/grader/espejo/espejoP0'
import { loteVivo } from '@/services/grader/espejo/pescaVivo'
import type { StoredGate0Record } from '@/services/grader/graderGate0Store'
import { publicarGates, type GatesPublico } from './gatesPublicar'
import { p0ComoGrader, type P0Grader } from './p0Grader'
import { graderPorMinuto, type GraderMinutos } from './tarjetasEvDatos'

/** Versión del formato publicado (`monitor.grader.v`). Subirla si cambia el significado de un campo. */
/** v2 (06-12): suma `min`, los totales por minuto y por lote de las 4 tarjetas de Eviscerado. Un doc v1 no lo trae. */
export const VERSION_RESUMEN_GRADER = 2

/** Cuántos calibres se publican (los de más salida); el resto se suma en `otrosPct`. */
export const CALIBRES_PUBLICADOS = 3

export interface ResumenGraderPublico {
  v: number
  /** Hora de la última pieza leída dentro del turno, «HH:MM» (hora de planta). */
  ultima: string
  /** Piezas del grader en el turno (incluye las de Gate 0) y las de Gate 0. */
  piezas: number
  g0: number
  /** P0 % del turno; `null` sin piezas. */
  p0Pct: number | null
  /** Reparto de Gate 0. `sinReparto` = piezas sin peso: no se pueden clasificar. */
  mantencionPz: number
  seteoPz: number
  sinRepartoPz: number
  /** % de las piezas de Gate 0 cuyo motivo viene exacto de Puerta 0; `null` sin Gate 0. */
  exactoPct: number | null
  /** De dónde salió Puerta 0: `excel`, `espejo` o `null` (todo estimado). */
  fuenteP0: 'excel' | 'espejo' | null
  /** Piezas que salieron por las gates 1 a 12, sus kilos y el peso medio por pieza. */
  piezasSalida: number
  kgSalida: number
  pesoMedioKg: number | null
  /** Calibres de más salida, en % de las piezas de salida. */
  calibres: Array<{ calibre: string; pct: number }>
  /** % de la salida que no entra en `calibres`. */
  otrosPct: number
  /** Lote en curso al final de lo leído. */
  lote: string | null
  /**
   * v2: totales por minuto del turno (piezas, Puerta 0, P0 de Mantención, a gates y kg en centésimas) y por lote. Son
   * conteos, nunca piezas sueltas. Ausente en documentos v1.
   */
  min?: GraderMinutos | null
  /** El P0 por motivo, por tramos del turno, como la pantalla del Grader. Ausente en lo publicado antes del 07-12. */
  p0Grader?: P0Grader
  /** «Gates y P0»: solo en `vivo/grader` y solo si se pidió con `conGates`. */
  gates?: GatesPublico
}

/** Cadenas del espejo (piezas y Puerta 0) → resumen, sobre la ventana `[startMs, endMs)` del turno. */
export function resumirGraderPublico(args: {
  /** Cadenas de `graderEspejo/{linea}__{fecha}/horas/*.filas` de las horas del turno. */
  filasPiezas: readonly string[]
  /** Cadenas de `graderEspejo/{linea}__{fecha}/p0/*.filas`. */
  filasP0: readonly string[]
  /** Puerta 0 del Excel guardado del turno (`null` si no hay). */
  p0Excel?: readonly StoredGate0Record[] | null
  startMs: number
  endMs: number
  /** Suma `gates` (solo para `vivo/grader`). */
  conGates?: boolean
}): ResumenGraderPublico | null {
  const { startMs, endMs } = args
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null
  const ini = new Date(startMs).toISOString()
  const fin = new Date(endMs).toISOString()
  const pz: PiezaEspejo[] = parsearFilas(args.filasPiezas).piezas.filter((p) => p.ts >= ini && p.ts < fin)
  if (pz.length === 0) return null

  let piezas = 0
  let g0 = 0
  let piezasSalida = 0
  let kgSalida = 0
  let conPeso = 0
  const porCalibre = new Map<string, number>()
  for (const p of pz) {
    piezas += p.cantidad
    if (p.gate === 0) {
      g0 += p.cantidad
      continue
    }
    piezasSalida += p.cantidad
    if (p.pesoKg !== null) {
      kgSalida += p.pesoKg
      conPeso += p.cantidad
    }
    porCalibre.set(p.calibre, (porCalibre.get(p.calibre) ?? 0) + p.cantidad)
  }

  // Una sola fuente de Puerta 0 por turno (la misma regla que la pestaña): sin registros, el reparto es estimado.
  const ventana = { startMs, endMs }
  const espejoP0 = registrosP0(args.filasP0)
  const fuente = elegirFuenteP0(args.p0Excel ?? null, espejoP0.length > 0 ? espejoP0 : null, ventana)
  const registros = fuente ? fuente.registros.filter((r) => r.ts >= ini && r.ts < fin) : null
  const reparto = clasificarP0(pz, registros)

  const orden = [...porCalibre.entries()].sort((a, b) => b[1] - a[1])
  const pct = (n: number) => (piezasSalida > 0 ? (n / piezasSalida) * 100 : 0)
  const principales = orden.slice(0, CALIBRES_PUBLICADOS)
  const lote = loteVivo(pz)?.lote ?? null
  const gates = args.conGates ? publicarGates(pz, reparto.porPieza) : null

  return {
    v: VERSION_RESUMEN_GRADER,
    ultima: pz[pz.length - 1]!.ts.slice(11, 16),
    piezas,
    g0,
    p0Pct: piezas > 0 ? (g0 / piezas) * 100 : null,
    mantencionPz: reparto.mantencion.pz,
    seteoPz: reparto.seteo.pz,
    sinRepartoPz: reparto.sinReparto.pz,
    exactoPct: reparto.pctExacto,
    fuenteP0: fuente?.fuente ?? null,
    piezasSalida,
    kgSalida,
    pesoMedioKg: conPeso > 0 ? kgSalida / conPeso : null,
    calibres: principales.map(([calibre, n]) => ({ calibre, pct: pct(n) })),
    otrosPct: pct(orden.slice(CALIBRES_PUBLICADOS).reduce((s, [, n]) => s + n, 0)),
    lote: lote && lote !== '' ? lote : null,
    min: graderPorMinuto(pz, startMs, endMs, reparto.porPieza.filter((q) => q.dueno === 'mantencion')),
    p0Grader: p0ComoGrader(pz, reparto.porPieza),
    ...(gates ? { gates } : {}),
  }
}
