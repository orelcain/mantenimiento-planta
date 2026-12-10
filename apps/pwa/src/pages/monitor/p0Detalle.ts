/**
 * Cuentas del detalle de P0 por rango de minutos (la hoja «Detalle de P0»). PURO: sin React.
 *
 * Lee el `ev` y el `cod` de `P0Grader` (`minuto:código:piezas`, minutos desde 1970 con el reloj de planta como UTC) y los minutos
 * por turno de `GraderMinutos`. Los rangos son `[desde, hasta]`, los dos incluidos, en minutos desde 1970.
 * `clave` = un motivo (suma su código pelado y todos sus `motivo|detalle`) o un `motivo|detalle` exacto.
 */
import { deTextoContexto, grupoDe, type ContextoFoto, type TurnoHist } from './p0Historial'
import { deTextoGate, minutoDelTurno, type GateRecibe, type P0Grader } from './p0Grader'
import type { DuenoCausa } from './gatesPublicar'
import type { GraderMinutos } from './tarjetasEvDatos'

/** Los literales que escribe `p0Grader.ts` (allí no se exportan). Si cambian allí, el test de `p0ComoGrader` avisa. */
export const MOTIVO_SETEO = 'Fuera de límites'
export const MOTIVO_FOTO = 'No leído por fotocélula'
export const DETALLE_SIN_DATOS = 'Sin peso o calidad para saberlo'

/** El dueño de un motivo: Seteo, Mantención o ninguno (sin rótulo). */
export function duenoDeMotivo(r: string): DuenoCausa | undefined {
  if (r === MOTIVO_SETEO) return 'seteo'
  if (r === MOTIVO_FOTO) return 'mantencion'
  return undefined
}

/** Una entrada del `ev` ya leída: el minuto, el código del `cod` y las piezas. */
interface Entrada { m: number; cod: string; n: number }

const dosDig = (x: number) => String(x).padStart(2, '0')
/** «HH:MM» del reloj de planta de un minuto desde 1970. */
export const hhmmDe = (m: number) => `${dosDig(Math.floor((m % 1440) / 60))}:${dosDig(m % 60)}`
const horaDe = (m: number) => Math.floor((m % 1440) / 60)
/** «HH:MM:SS» del reloj de planta de un segundo desde 1970. */
export const hhmmssDe = (seg: number) => `${hhmmDe(Math.floor(seg / 60))}:${dosDig(seg % 60)}`

/** Las entradas del `ev`, en orden; sin `ev` o `cod` no hay nada que contar. */
function entradasDe(d: P0Grader): Entrada[] {
  if (!d.ev || !d.cod) return []
  const out: Entrada[] = []
  for (const x of d.ev.split(',')) {
    if (!x) continue
    const [m, c, n] = x.split(':').map(Number)
    const cod = d.cod[c ?? -1]
    if (cod == null || m == null || n == null || !Number.isFinite(m) || !Number.isFinite(n)) continue
    out.push({ m, cod, n })
  }
  return out
}

/** ¿Este código de `cod` cuenta para `clave`? Un motivo suma todo lo que cuelga de él. */
function cuenta(cod: string, clave: string): boolean {
  return cod === clave || (!clave.includes('|') && cod.startsWith(`${clave}|`))
}

/** Los minutos `[desde, hasta]` de un tramo (`k`) o del turno (`null`), dentro del turno. Los tramos parten el turno sin huecos ni cruces. */
export function limitesDe(d: P0Grader, min: GraderMinutos, k: number | null): [number, number] {
  const ini = min.t0Min
  const fin = min.t0Min + min.n.length - 1
  if (k == null) return [ini, fin]
  const ultimo = d.tramos.length - 1
  const desde = k === 0 ? ini : (minutoDelTurno(d.tramos[k - 1]?.h ?? '', min) ?? ini - 1) + 1
  const hasta = k >= ultimo ? fin : (minutoDelTurno(d.tramos[k]?.h ?? '', min) ?? fin)
  return [desde, hasta]
}

/** Piezas de `clave` en `[desde, hasta]`. */
export function cuentaDe(d: P0Grader, clave: string, desde: number, hasta: number): number {
  let total = 0
  for (const e of entradasDe(d)) if (e.m >= desde && e.m <= hasta && cuenta(e.cod, clave)) total += e.n
  return total
}

export interface HoraP0 {
  /** Horas desde 1970: distingue las 01 h de dos días cuando el turno cruza la medianoche. */
  k: number
  /** Hora del reloj (0 a 23). */
  hora: number
  /** «HH». */
  rotulo: string
  /** Piezas de `clave` en esa hora. */
  n: number
  /** Piezas del turno en esa hora dentro del rango. */
  pz: number
  /** Por detalle, en el orden del motivo, cuando `clave` es un motivo con detalles; si no, []. */
  partes: Array<{ r: string; n: number }>
}

/** Por hora dentro de `[desde, hasta]`. Solo horas con piezas (`pz > 0`) o con `n > 0`. */
export function porHoraDe(d: P0Grader, min: GraderMinutos, clave: string, desde: number, hasta: number): HoraP0[] {
  const horas = new Map<number, { m: number; n: number; pz: number; partes: Map<string, number> }>()
  const de = (m: number) => {
    const k = Math.floor(m / 60)
    let h = horas.get(k)
    if (!h) { h = { m: k * 60, n: 0, pz: 0, partes: new Map() }; horas.set(k, h) }
    return h
  }
  for (let i = 0; i < min.n.length; i++) {
    const m = min.t0Min + i
    const pz = min.n[i] ?? 0
    if (m < desde || m > hasta || pz <= 0) continue
    de(m).pz += pz
  }
  const orden = ordenDe(d, clave)
  for (const e of entradasDe(d)) {
    if (e.m < desde || e.m > hasta || !cuenta(e.cod, clave)) continue
    const h = de(e.m)
    h.n += e.n
    if (orden && e.cod.includes('|')) {
      const r = e.cod.slice(clave.length + 1)
      h.partes.set(r, (h.partes.get(r) ?? 0) + e.n)
    }
  }
  return [...horas.entries()]
    .sort(([a], [b]) => a - b)
    .filter(([, h]) => h.pz > 0 || h.n > 0)
    .map(([k, h]) => ({ k, hora: horaDe(h.m), rotulo: dosDig(horaDe(h.m)), n: h.n, pz: h.pz, partes: partesEnOrden(h.partes, orden ?? []) }))
}

/** Los nombres de los detalles de `clave`, en su orden, si es un motivo que los tiene; si no, null. */
function ordenDe(d: P0Grader, clave: string): string[] | null {
  if (clave.includes('|')) return null
  const det = d.motivos.find((x) => x.r === clave)?.det ?? []
  return det.length > 0 ? det.map((q) => q.r) : null
}

const partesEnOrden = (partes: Map<string, number>, orden: string[]) =>
  [...partes].filter(([, n]) => n > 0).sort(([a], [b]) => orden.indexOf(a) - orden.indexOf(b)).map(([r, n]) => ({ r, n }))

export interface MinutoP0 {
  /** Minuto desde 1970. */
  m: number
  hhmm: string
  /** Piezas de `clave` en ese minuto. */
  n: number
  /** Por detalle, en el orden del motivo, cuando `clave` es un motivo con detalles; si no, []. */
  partes: Array<{ r: string; n: number }>
}

/** Cada minuto de `[desde, hasta]` con P0 de `clave`, en orden, con su reparto por detalle. */
export function minutosDe(d: P0Grader, clave: string, desde: number, hasta: number): MinutoP0[] {
  const orden = ordenDe(d, clave)
  const porMin = new Map<number, { n: number; partes: Map<string, number> }>()
  for (const e of entradasDe(d)) {
    if (e.m < desde || e.m > hasta || !cuenta(e.cod, clave)) continue
    let x = porMin.get(e.m)
    if (!x) { x = { n: 0, partes: new Map() }; porMin.set(e.m, x) }
    x.n += e.n
    if (orden && e.cod.includes('|')) {
      const r = e.cod.slice(clave.length + 1)
      x.partes.set(r, (x.partes.get(r) ?? 0) + e.n)
    }
  }
  return [...porMin]
    .filter(([, x]) => x.n > 0)
    .sort(([a], [b]) => a - b)
    .map(([m, x]) => ({ m, hhmm: hhmmDe(m), n: x.n, partes: partesEnOrden(x.partes, orden ?? []) }))
}

/** Una pieza de P0 publicada (`P0Grader.pp`). */
export interface PiezaP0Publicada {
  /** Segundos desde 1970 (reloj de planta como UTC). */
  seg: number
  /** «HH:MM:SS». */
  hhmmss: string
  /** El código de `cod`: el motivo o `motivo|detalle`. */
  cod: string
  /** Piezas de la fila (el Grader a veces junta varias). */
  n: number
  /** Gramos por pieza; null sin peso. */
  g: number | null
  /** '' si no vino. */
  calidad: string
  /** '' si no vino. */
  lote: string
  /** Cuántas piezas antes de esta tienen el mismo `seg`: con él, la pieza se nombra aunque el tope corra el arreglo. */
  ord: number
  /** Calibre por su peso; '' sin peso o en lo publicado antes de los campos nuevos. */
  calibre: string
  /** Gates que recibían su peso y su calidad; [] ninguna; null sin dato (sin peso, o publicado antes). */
  destino: GateRecibe[] | null
  /** Gates que recibían su peso en otra calidad. */
  otras: GateRecibe[]
  /** Producto · conservación con que salió por Gate 0; '' sin dato. */
  producto: string
  /** El motivo vino de Matrix (Puerta 0); false = estimado; null sin dato (publicado antes). */
  exacto: boolean | null
  /** A menos de 60 s de una detención; null si se publicó antes del 10-12. */
  det: boolean | null
  /** Solo no leídas: vecinas y rango de su destino; null sin dato. */
  ctx: ContextoFoto | null
}

/** Todas las piezas publicadas, en orden; null si el turno se publicó sin el detalle por pieza. */
export function piezasPublicadasDe(d: P0Grader): PiezaP0Publicada[] | null {
  if (d.pp == null || d.pp0 == null || !d.cod) return null
  const out: PiezaP0Publicada[] = []
  const base = d.pp0 * 60
  // Las filas de la primera versión (09-12 temprano) traen 6 campos y ningún diccionario nuevo: lo demás queda «sin dato».
  const completas = Array.isArray(d.ppCalib)
  const de = (l: string[] | undefined, i: string | undefined) => (i ? l?.[Number(i)] ?? '' : '')
  const gates = (t: string | undefined) => (!t || t === '-' ? [] : t.split('.').map((i) => deTextoGate(d.ppGate?.[Number(i)])).filter((x): x is GateRecibe => x != null))
  const porSeg = new Map<number, number>()
  for (const x of d.pp.split(',')) {
    if (!x) continue
    const [s, c, n, g, q, l, ca, dest, ot, pr, est, det, ctx] = x.split(':')
    const seg = base + Number(s)
    const cod = d.cod[Number(c)]
    if (cod == null || !Number.isFinite(seg)) continue
    const gramos = Number(g)
    const ord = porSeg.get(seg) ?? 0
    porSeg.set(seg, ord + 1)
    out.push({
      seg,
      hhmmss: hhmmssDe(seg),
      cod,
      n: n ? Number(n) : 1,
      g: Number.isFinite(gramos) && gramos > 0 ? gramos : null,
      calidad: de(d.ppCal, q),
      lote: de(d.ppLote, l),
      ord,
      calibre: de(d.ppCalib, ca),
      destino: completas && dest ? gates(dest) : null,
      otras: gates(ot),
      producto: de(d.ppProd, pr),
      exacto: completas ? est !== '1' : null,
      det: d.hist ? det === '1' : null,
      ctx: deTextoContexto(ctx),
    })
  }
  return out
}

/** La pieza `seg`/`ord`; null si ya no está publicada. */
export function piezaDe(d: P0Grader, seg: number, ord: number): PiezaP0Publicada | null {
  return piezasPublicadasDe(d)?.find((p) => p.seg === seg && p.ord === ord) ?? null
}

/** Las piezas de `clave` en el minuto `m`; null si el turno se publicó sin el detalle por pieza. */
export function piezasDe(d: P0Grader, clave: string, m: number): PiezaP0Publicada[] | null {
  const todas = piezasPublicadasDe(d)
  return todas && todas.filter((p) => Math.floor(p.seg / 60) === m && cuenta(p.cod, clave))
}

// ── Las vistas de la hoja: la pila guarda claves de texto ──────────────────────

/**
 * Una vista de la pila: un motivo o detalle (`clave`), una hora suya (`k` = horas desde 1970), un minuto suyo (`m`) o una pieza
 * (`seg` desde 1970 y `ord`, su orden entre las del mismo segundo).
 */
export type VistaP0 =
  | { tipo: 'clave'; clave: string }
  | { tipo: 'hora'; clave: string; k: number }
  | { tipo: 'minuto'; clave: string; m: number }
  | { tipo: 'pieza'; clave: string; seg: number; ord: number }

export const idHora = (clave: string, k: number) => `${clave}#h${k}`
export const idMinuto = (clave: string, m: number) => `${clave}#m${m}`
export const idPieza = (clave: string, seg: number, ord: number) => `${clave}#p${seg}_${ord}`

export function vistaDe(id: string): VistaP0 {
  const p = /^(.*)#p(\d+)_(\d+)$/.exec(id)
  if (p) return { tipo: 'pieza', clave: p[1]!, seg: Number(p[2]), ord: Number(p[3]) }
  const x = /^(.*)#([hm])(\d+)$/.exec(id)
  if (!x) return { tipo: 'clave', clave: id }
  return x[2] === 'h' ? { tipo: 'hora', clave: x[1]!, k: Number(x[3]) } : { tipo: 'minuto', clave: x[1]!, m: Number(x[3]) }
}

/** Los minutos `[a, b]` que cubre una vista de hora, minuto o pieza. */
function minutosDeVista(v: Exclude<VistaP0, { tipo: 'clave' }>): [number, number] {
  if (v.tipo === 'hora') return [v.k * 60, v.k * 60 + 59]
  const m = v.tipo === 'minuto' ? v.m : Math.floor(v.seg / 60)
  return [m, m]
}

/**
 * La pila que se puede mostrar en `lim`: corta desde la primera hora o minuto que quedó fuera o sin P0 de su clave en lo que queda
 * dentro (o desde la primera, sin `lim`), así un cambio de rango vuelve a la vista del motivo y no deja una vista vacía.
 */
export function pilaVigente(pila: readonly string[], lim: readonly [number, number] | null, d: P0Grader): string[] {
  const i = pila.findIndex((id) => {
    const v = vistaDe(id)
    if (v.tipo === 'clave') return false
    if (!lim) return true
    const [ma, mb] = minutosDeVista(v)
    const a = Math.max(ma, lim[0])
    const b = Math.min(mb, lim[1])
    // Una pieza que ya no está publicada (el tope corrió las más viejas) tampoco se puede mostrar.
    return a > b || cuentaDe(d, v.clave, a, b) === 0 || (v.tipo === 'pieza' && piezaDe(d, v.seg, v.ord) == null)
  })
  return i < 0 ? [...pila] : pila.slice(0, i)
}

export interface MinutoAlto { m: number; hhmm: string; n: number }

/** Los minutos con más piezas de `clave` en `[desde, hasta]`: de mayor a menor; empate, el minuto más temprano. Solo `n > 0`. */
export function minutosAltosDe(d: P0Grader, clave: string, desde: number, hasta: number, cuantos = 3): MinutoAlto[] {
  const porMin = new Map<number, number>()
  for (const e of entradasDe(d)) {
    if (e.m < desde || e.m > hasta || !cuenta(e.cod, clave)) continue
    porMin.set(e.m, (porMin.get(e.m) ?? 0) + e.n)
  }
  return [...porMin]
    .filter(([, n]) => n > 0)
    .sort(([ma, na], [mb, nb]) => nb - na || ma - mb)
    .slice(0, cuantos)
    .map(([m, n]) => ({ m, hhmm: hhmmDe(m), n }))
}

/** Desde cuántas piezas en un minuto hay «racha»: por debajo, el minuto más alto no se destaca. */
export const RACHA_MIN_PZ = 5

/** El minuto más alto de `clave` en `[desde, hasta]` si llega a `RACHA_MIN_PZ` piezas; si no, `null`. */
export function rachaDe(d: P0Grader, clave: string, desde: number, hasta: number): MinutoAlto | null {
  const top = minutosAltosDe(d, clave, desde, hasta, 1)[0]
  return top && top.n >= RACHA_MIN_PZ ? top : null
}

// ── Conjeturas del historial ────────────────────────────────────────────────

/** Un turno para las conjeturas: su tabla y sus piezas publicadas, con su grupo y motivo. */
export function turnoHistDe(id: string, d: P0Grader | null | undefined): TurnoHist {
  const piezas = d ? piezasPublicadasDe(d) : null
  return {
    id,
    hist: d?.hist ?? null,
    piezas: (piezas ?? []).map((p) => ({ seg: p.seg, motivo: p.cod.split('|')[0] ?? '', grupo: grupoDe(p.g ?? 0, p.calidad), n: p.n, lote: p.lote, est: p.exacto === false })),
  }
}
