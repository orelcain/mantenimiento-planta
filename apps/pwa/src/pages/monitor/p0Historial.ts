/**
 * «Conjeturas del historial» de la ficha de una pieza de P0 (Orel, 09-12-2026): qué pasó en OTROS turnos con las piezas de su grupo
 * (calibre por peso × calidad) que salieron a P0 por la misma causa. PURO; el lado que escribe corre en el servidor dentro de
 * `p0ComoGrader` (`functions/lib/resumenGraderPublico.cjs`) y el lado que lee, en la PWA, sobre el turno y su `history`.
 *
 * Por qué una tabla por turno: `pp` trae solo las piezas de P0, así que no da la tasa («1 de cada 5 de su grupo»). El servidor ya
 * tiene todas las piezas del turno en memoria: contar por grupo no cuesta lecturas. La PWA suma las tablas de los turnos que trae el
 * documento (hasta `HISTORY_MAX` = 6 anteriores).
 *
 * Asociación no es causa: se redacta «1 de cada 5 de su grupo», nunca «porque». La racha se define con el propio resultado: es un
 * patrón y se muestra sin tasa. El lote y la hora no mostraron asociación en el estudio del 09-12: solo se describen.
 */
import { coma2 } from './formatoGateVivo'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { calibrePorPeso } from '@/services/grader/espejo/pescaVivo'
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'

/** Sin piezas por más de esto hay una detención de la línea (estudio del 09-12: los huecos de > 60 s). */
export const DETENCION_S = 60
/** «Cerca de una detención»: a menos de esto de la primera pieza tras el hueco o de la última antes. */
export const CERCA_S = 60
/** Bajo esto no se publica una tasa: muy pocas piezas en su grupo. */
export const MIN_GRUPO = 100

/** Grupo de una pieza: calibre por su peso (el mismo para P0 y para las gates) × calidad. Vacío sin peso. */
export function grupoDe(gramos: number, calidad: string): string {
  if (!(gramos > 0)) return ''
  return `${calibrePorPeso(gramos)} · ${calidad.trim() || 'sin calidad'}`
}

/**
 * Cuáles de las piezas reales (cantidad > 0, en orden) están a menos de `CERCA_S` de una detención: tras el hueco (sin contar el
 * arranque del turno) o antes (sin contar el fin). La hora viene al segundo.
 */
export function cercaDeDetencion(reales: readonly PiezaEspejo[]): boolean[] {
  const t = reales.map((p) => Math.floor(Date.parse(p.ts) / 1000))
  const out = t.map(() => false)
  if (t.length === 0) return out
  let reinicio = t[0]!
  for (let i = 0; i < t.length; i++) {
    if (i > 0 && t[i]! - t[i - 1]! > DETENCION_S) reinicio = t[i]!
    if (reinicio !== t[0] && t[i]! - reinicio < CERCA_S) out[i] = true
  }
  let antesHueco = Infinity
  for (let i = t.length - 1; i >= 0; i--) {
    if (i < t.length - 1 && t[i + 1]! - t[i]! > DETENCION_S) antesHueco = t[i]!
    if (antesHueco - t[i]! < CERCA_S) out[i] = true
  }
  return out
}

/**
 * Tabla del turno. `g` = grupos; `n` y `d` = piezas del grupo y, de ellas, cerca de una detención; `m` = motivos de P0;
 * `p` = filas `grupo:motivo:piezas:cercaDet[:1]` con coma (índices en `g` y `m`; `1` = motivo estimado, no de Matrix).
 */
export interface HistP0 { g: string[]; n: number[]; d: number[]; m: string[]; p: string }

/** Una pieza de P0 para la tabla: gramos por pieza (0 sin peso), calidad, motivo, cantidad, si está cerca de una detención y si es estimada. */
export interface P0ParaHist { g: number; calidad: string; motivo: string; n: number; det: boolean; est: boolean }

/** `reales` = piezas con cantidad > 0 en orden; `det` = `cercaDeDetencion(reales)`. */
export function tablaHistorial(reales: readonly PiezaEspejo[], det: readonly boolean[], p0: readonly P0ParaHist[]): HistP0 {
  const g: string[] = []
  const n: number[] = []
  const d: number[] = []
  const idx = (k: string) => {
    let i = g.indexOf(k)
    if (i < 0) { i = g.push(k) - 1; n.push(0); d.push(0) }
    return i
  }
  reales.forEach((p, i) => {
    if (p.pesoKg == null || !(p.pesoKg > 0)) return
    const k = grupoDe(Math.round((p.pesoKg * 1000) / p.cantidad), p.calidad)
    const j = idx(k)
    n[j]! += p.cantidad
    if (det[i]) d[j]! += p.cantidad
  })
  const m: string[] = []
  const filas = new Map<string, [number, number]>()
  for (const q of p0) {
    const k = grupoDe(q.g, q.calidad)
    if (!k) continue
    if (!m.includes(q.motivo)) m.push(q.motivo)
    const clave = `${idx(k)}:${m.indexOf(q.motivo)}${q.est ? ':1' : ''}`
    const x = filas.get(clave) ?? [0, 0]
    x[0] += q.n
    if (q.det) x[1] += q.n
    filas.set(clave, x)
  }
  const p = [...filas].map(([k, [a, b]]) => {
    const [gi, mi, e] = k.split(':')
    return [gi, mi, a, b, e].filter((x) => x !== undefined).join(':')
  }).join(',')
  return { g, n, d, m, p }
}

// ── Lado que lee ────────────────────────────────────────────────────────────

/** Un turno con su tabla (sin la clave, publicado antes del cambio) y, si viene, su `pp` ya leído. */
export interface TurnoHist { id: string; hist?: HistP0 | null; piezas?: ReadonlyArray<{ seg: number; motivo: string; grupo: string; n?: number; lote: string; est: boolean }> }

export interface Conjetura {
  grupo: string
  motivo: string
  /** Turnos con tabla (sin el de la pieza) y en cuántos su grupo salió por esta causa. */
  turnos: number
  turnosCon: number
  /** Piezas del grupo y, de ellas, por esta causa (solo de Matrix). */
  grupoN: number
  grupoP0: number
  /** La misma causa en todas las demás piezas (para comparar). */
  restoN: number
  restoP0: number
  /** De las repetidas, cuántas cerca de una detención, y lo mismo en todo su grupo (la base). */
  repDet: number
  grupoDet: number
  /** De las repetidas con detalle (`pp`), cuántas en racha (≥ 2 más de la misma causa en su minuto) y en cuántos lotes. */
  conDetalle: number
  enRacha: number
  lotes: number
}

/**
 * Lo que pasó en los OTROS turnos con el grupo de la pieza y su causa. Solo motivos de Matrix: los estimados se dejan fuera para no
 * mezclar la regla con el dato. `null` si la pieza no tiene grupo (sin peso).
 */
export function conjetura(grupo: string, motivo: string, idActual: string, turnos: readonly TurnoHist[]): Conjetura | null {
  if (!grupo) return null
  const c: Conjetura = { grupo, motivo, turnos: 0, turnosCon: 0, grupoN: 0, grupoP0: 0, restoN: 0, restoP0: 0, repDet: 0, grupoDet: 0, conDetalle: 0, enRacha: 0, lotes: 0 }
  const lotes = new Set<string>()
  for (const t of turnos) {
    if (t.id === idActual || !t.hist) continue
    const h = t.hist
    c.turnos++
    const gi = h.g.indexOf(grupo)
    const mi = h.m.indexOf(motivo)
    h.n.forEach((x, i) => { if (i === gi) { c.grupoN += x; c.grupoDet += h.d[i] ?? 0 } else c.restoN += x })
    let aqui = 0
    for (const f of h.p ? h.p.split(',') : []) {
      const [a, b, k, dd, e] = f.split(':').map(Number)
      if (b !== mi || e === 1) continue
      if (a === gi) { aqui += k!; c.repDet += dd! } else c.restoP0 += k!
    }
    c.grupoP0 += aqui
    if (aqui > 0) c.turnosCon++
    const suyas = (t.piezas ?? []).filter((q) => !q.est && q.motivo === motivo)
    const porMin = new Map<number, number>()
    // Piezas, no filas: el Grader a veces junta varias en una fila.
    for (const q of suyas) porMin.set(Math.floor(q.seg / 60), (porMin.get(Math.floor(q.seg / 60)) ?? 0) + (q.n ?? 1))
    for (const q of suyas) {
      if (q.grupo !== grupo) continue
      c.conDetalle += q.n ?? 1
      if ((porMin.get(Math.floor(q.seg / 60)) ?? 0) >= 3) c.enRacha += q.n ?? 1
      if (q.lote) lotes.add(q.lote)
    }
  }
  c.lotes = lotes.size
  return c
}

/** «1 de cada 5» o, sobre la mitad, «9 de cada 10». */
export function unoDeCada(t: number): string {
  return t >= 0.5 ? `${Math.round(t * 10)} de cada 10` : `1 de cada ${milesPunto(Math.round(1 / t))}`
}
/** Porcentaje con una decimal; bajo 1 %, con dos (0,29 % y 0,44 % no se confunden). */
export const pctTxt = (t: number) => (t * 100 < 1 ? `${coma2(t * 100)} %` : `${coma1(t * 100).replace(/,0$/, '')} %`)
/** Su grupo sale por esta causa al menos el doble que el resto, con piezas para decirlo. */
export const grupoAsociado = (h: Conjetura) => h.grupoN >= MIN_GRUPO && h.grupoP0 > 0 && h.restoN > 0 && h.grupoP0 / h.grupoN >= 2 * (h.restoP0 / h.restoN)
/** Sus repetidas estaban cerca de una detención al menos el doble que todo su grupo, con 5 o más. */
export const detencionAsociada = (h: Conjetura) => h.repDet >= 5 && h.grupoN > 0 && h.repDet / h.grupoP0 >= 2 * (h.grupoDet / h.grupoN)

/** La conjetura, siempre como asociación (Orel, 09-12: «asociado a», nunca «porque»). */
export function textoConjetura(h: Conjetura, det: boolean | null): string {
  if (h.grupoN < MIN_GRUPO) return `Pocas piezas de su grupo en el historial (${milesPunto(h.grupoN)}): sin conjetura.`
  if (h.grupoP0 === 0) return 'En los turnos anteriores su grupo no salió por esta causa.'
  const g = grupoAsociado(h)
  const dd = detencionAsociada(h)
  if (g && dd) return 'Se asocia a su grupo y a las partidas y paradas de la línea.'
  if (g) return `Se asocia a su grupo, no a las detenciones.${h.motivo === 'No leído por fotocélula' ? ' Para separar la causa falta probar su calibre en otra gate.' : ''}`
  if (dd) return det === false ? 'Esta no estaba cerca de una detención, pero sus repetidas sí se asocian a las partidas y paradas.' : 'Se asocia a las partidas y paradas de la línea, no a su grupo.'
  return 'Sin conjetura: nada se repite más que en su grupo.'
}


// ── Contexto de una no leída: vecinas y su peso en el rango (el estudio del 09-12 no halló asociación; se muestra rotulado) ──

/** Una vecina: segundos de separación, gramos por pieza (0 sin peso) y gate (0 = también P0). */
export interface Vecina { s: number; g: number; gate: number }
/** Lo que se publica del contexto: la anterior, la siguiente y el rango (g) de sus gates de destino ±30 min (null con < 5 piezas). */
export interface ContextoFoto { ant: Vecina | null; sig: Vecina | null; lo: number; hi: number }

/** Ventana del rango de una gate, la misma de `recibia` en `p0Grader.ts`. */
const RANGO_MS = 30 * 60_000
const gramos = (p: PiezaEspejo) => (p.pesoKg != null && p.pesoKg > 0 ? Math.round((p.pesoKg * 1000) / p.cantidad) : 0)

/** `reales` en orden; `i` = la pieza; `destino` = sus gates con el programa de ese momento. */
export function contextoFoto(reales: readonly PiezaEspejo[], i: number, destino: ReadonlyArray<{ gate: number; calibre: string; calidad: string }>, ms: readonly number[] = reales.map((q) => Date.parse(q.ts))): ContextoFoto {
  const t = ms[i]!
  const vecina = (k: number): Vecina | null => (reales[k] ? { s: Math.abs(Math.round((ms[k]! - t) / 1000)), g: gramos(reales[k]!), gate: reales[k]!.gate } : null)
  let lo = Infinity
  let hi = -Infinity
  let n = 0
  if (destino.length > 0) {
    // `reales` va en orden: solo la ventana de ±30 min (no todo el turno por cada no leída, Codex 10-12).
    let a = i
    while (a > 0 && t - ms[a - 1]! <= RANGO_MS) a--
    for (let k = a; k < reales.length && ms[k]! - t <= RANGO_MS; k++) {
      const q = reales[k]!
      if (k === i) continue
      const g = gramos(q)
      if (!g || !destino.some((x) => x.gate === q.gate && x.calibre === q.calibre && x.calidad === q.calidad)) continue
      n++
      if (g < lo) lo = g
      if (g > hi) hi = g
    }
  }
  const ok = n >= 5 && hi > lo
  return { ant: vecina(i - 1), sig: vecina(i + 1), lo: ok ? lo : 0, hi: ok ? hi : 0 }
}

/** `s.g.gate` de la anterior y la siguiente y `lo.hi`, con punto; vacías si no hay. */
export function textoContexto(c: ContextoFoto): string {
  const v = (x: Vecina | null) => (x ? `${x.s}.${x.g}.${x.gate}` : '..')
  return `${v(c.ant)}.${v(c.sig)}.${c.lo ? `${c.lo}.${c.hi}` : '.'}`
}

export function deTextoContexto(s: string | undefined): ContextoFoto | null {
  if (!s) return null
  const x = s.split('.')
  if (x.length !== 8) return null
  const n = x.map((y) => (y === '' ? NaN : Number(y)))
  const v = (k: number): Vecina | null => (Number.isFinite(n[k]) ? { s: n[k]!, g: n[k + 1]! || 0, gate: n[k + 2]! } : null)
  return { ant: v(0), sig: v(3), lo: Number.isFinite(n[6]) ? n[6]! : 0, hi: Number.isFinite(n[7]) ? n[7]! : 0 }
}
