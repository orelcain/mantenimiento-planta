/**
 * «Gates y P0» (opción A «Caída y bin», aprobada por Orel el 07-12), lado que PUBLICA: las piezas del espejo → `vivo/grader.grader.gates`.
 * PURO; corre en el servidor empaquetado en `functions/lib/resumenGraderPublico.cjs`. Lo lee `gatesVivo.ts`.
 *
 * Qué se publica: conteos por minuto y, por excepción aprobada por Orel el 07-12-2026 («Sí, para todos»), las piezas de los últimos
 * 4 min con SOLO segundo + gate (y en Gate 0 el código de la causa). Nada de peso, lote, calibre ni calidad por pieza. Solo en
 * `vivo/grader`, nunca en el documento grande ni en el historial.
 *
 * Hora: wall-clock-as-UTC (la del espejo). Gate 0 = P0. Pesos en centésimas de kg enteras («cg»).
 */
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { MOTIVO_CANONICO, ROTULO_ESTIMADO, normMotivo, type PiezaP0 } from '@/services/grader/espejo/motivoP0'

const MIN = 60_000
/** Gate 0 (P0) + las 12. */
export const N_GATES = 13
/** Nivel de una gate: el mayor de los últimos 4 cierres con 30 piezas o más, y solo si se repite: al menos 2 a ±10 % de ese mayor. */
export const META_CIERRES = 4
export const META_MIN_PIEZAS = 30
export const META_MIN_CIERRES = 2
export const META_TOLERANCIA = 0.1
/** Una gate sin piezas por este rato está fuera de uso: no avisa y su programa no cuenta. */
export const GATE_FUERA_MIN = 30
/** Piezas que debe haber recibido un programa para creerle a su peso mínimo o máximo. */
export const EVIDENCIA_PZ = 30
/** Minutos de conteo por gate, de P0 por causa y de piezas sueltas (lo autorizado: no ampliar). */
export const PUB_MIN = 60
export const PUB_P0_MIN = 20
/** Lotes que se publican (los más recientes). */
export const PUB_LOTES = 6
export const PUB_PIEZAS_S = 240

/**
 * «Cierre» de una gate: fila de las gates 1–12 con cantidad 0 y peso «No aplicable». Es una INFERENCIA sin confirmar (Orel no pudo
 * confirmarla el 07-12): en pantalla no se dice «bin» y, si resulta ser otra cosa, se cambia solo acá. «No aplicable» en cualquier otra
 * columna o fila no significa nada.
 */
export const esCierre = (p: { cadena: string; cantidad: number; gate: number }): boolean =>
  p.cantidad === 0 && p.gate >= 1 && p.gate < N_GATES && /^no aplicable$/i.test((p.cadena.split('	')[2] ?? '').trim())

export type DuenoCausa = 'mantencion' | 'seteo' | 'sin-reparto'

/** Cadenas y no arreglos de arreglos: Firestore no los admite y cobra 8 bytes por número. */
export interface GatesPublico {
  /** Primer minuto, en minutos desde 1970 (wall-clock-as-UTC), y cuántos trae; el último puede estar a medias. */
  t0Min: number
  min: number
  /** Índice 0 = P0. */
  g: Array<{
    /** Piezas por minuto separadas por coma; vacío = 0. */
    n: string
    /** Total del turno. */
    tot: number
    /** Programa vigente. */
    cal: string
    q: string
    /** Bin al empezar `t0Min` y los últimos cierres válidos de antes. */
    b: number
    cs: number[]
    /** Cierres: `minuto:piezas de ese minuto antes del cierre`, con coma. Con `b`, `cs` y `n` dan el bin y la meta de cualquier minuto. */
    c: string
  }>
  /** Totales del turno por lote, el más reciente primero: `n` = piezas por gate con coma (índice 0 = P0; vacío = 0). Falta en lo publicado antes del 07-12. */
  lotes?: Array<{ l: string; n: string }>
  /** P0 de los últimos 20 min: `minuto:causa:piezas`, con coma. */
  p0: string
  /** `h` = hueco de peso entre dos gates (`x` lo explica). */
  causas: Array<{ r: string; d: DuenoCausa; h?: true; x?: string }>
  /**
   * Las piezas de los últimos 4 min. `d` = segundo inicial (desde 1970); `s` = una tras otra: 2 caracteres del segundo (base 36, desde
   * `d`) + la gate (`1`–`9`, `a`–`c`; mayúscula `A`–`L` = cierre de bin de la gate 1–12; `0` + código de causa = P0).
   */
  pz: { d: number; s: string }
}

interface Evento {
  t: number
  g: number
  n: number
  cierre: boolean
  lote: string
  cg: number | null
  calibre: string
  calidad: string
  /** Programa completo: el 05-12 G8–G10 cambiaron de conservación y producto con el mismo calibre y calidad. */
  firma: string
  p0?: PiezaP0
}

function eventosDe(piezas: readonly PiezaEspejo[], p0: readonly PiezaP0[]): Evento[] {
  const out: Evento[] = []
  let k = 0
  for (const p of piezas) {
    // `porPieza` de `clasificarP0` trae las de gate 0 en el mismo orden.
    const q = p.gate === 0 ? p0[k++] : undefined
    const cierre = esCierre(p)
    if (p.gate < 0 || p.gate >= N_GATES || (!cierre && !(p.cantidad > 0))) continue
    out.push({
      t: Date.parse(p.ts), g: p.gate, n: p.cantidad, cierre, lote: p.lote,
      cg: p.pesoKg != null && p.cantidad > 0 ? Math.round((p.pesoKg * 100) / p.cantidad) : null,
      calibre: p.calibre, calidad: p.calidad, firma: `${p.calibre}|${p.calidad}|${p.conservacion}|${p.producto}`,
      ...(q ? { p0: q } : {}),
    })
  }
  return out
}

/** El programa vigente de una gate: la última firma con 3 piezas seguidas y desde qué índice. */
function programaVigente(ps: readonly Evento[]): { i: number; e: Evento } | null {
  if (ps.length === 0) return null
  const racha = (j: number) => j >= 2 && ps[j]!.firma === ps[j - 1]!.firma && ps[j]!.firma === ps[j - 2]!.firma
  let j = ps.length - 1
  while (j >= 2 && !racha(j)) j--
  if (!racha(j)) return { i: ps.length - 1, e: ps[ps.length - 1]! }
  const e = ps[j]!
  let i = j
  for (let x = j; x >= 0; x--) {
    if (ps[x]!.firma === e.firma) i = x
    else if (racha(x)) break
  }
  return { i, e }
}

// ── Causas de P0 ────────────────────────────────────────────────────────────

interface HuecoPeso { calidad: string; lo: number; hi: number; desde: number; baja: number[]; alta: number[] }
interface Limites {
  /** Calidades que recibió alguna gate; null con poca historia. */
  vistas: Set<string> | null
  porCalidad: Map<string, { minimo: { cg: number; desde: number } | null; huecos: HuecoPeso[] }>
}

/** Qué calidades y pesos recibe cada gate con su programa vigente. Donde hay poca evidencia, no afirma nada. */
function limitesDe(porGate: readonly Evento[][], t: number, primeraMs: number): Limites {
  const desdeMs = t - GATE_FUERA_MIN * MIN
  const vistas = new Set<string>()
  const grupos = new Map<string, Map<string, { min: number; max: number; n: number; desde: number; gates: number[] }>>()
  for (let g = 1; g < N_GATES; g++) {
    const ps = porGate[g]!
    for (let j = ps.length - 1; j >= 0 && ps[j]!.t > desdeMs; j--) vistas.add(ps[j]!.calidad)
    const v = programaVigente(ps)
    if (!v || ps[ps.length - 1]!.t <= desdeMs) continue
    const delQ = grupos.get(v.e.calidad) ?? new Map()
    grupos.set(v.e.calidad, delQ)
    const x = delQ.get(v.e.calibre) ?? { min: Infinity, max: -Infinity, n: 0, desde: 0, gates: [] }
    delQ.set(v.e.calibre, x)
    x.gates.push(g)
    x.desde = Math.max(x.desde, ps[v.i]!.t)
    for (let j = v.i; j < ps.length; j++) {
      const p = ps[j]!
      if (p.firma !== v.e.firma || p.cg == null) continue
      x.min = Math.min(x.min, p.cg)
      x.max = Math.max(x.max, p.cg)
      x.n += p.n
    }
  }
  const porCalidad: Limites['porCalidad'] = new Map()
  for (const [calidad, m] of grupos) {
    const o = [...m.values()].filter((x) => x.n > 0).sort((a, b) => a.min - b.min)
    const huecos: HuecoPeso[] = []
    for (let i = 1; i < o.length; i++) {
      const a = o[i - 1]!
      const b = o[i]!
      const tope = Math.max(...o.slice(0, i).map((x) => x.max))
      if (a.n >= EVIDENCIA_PZ && b.n >= EVIDENCIA_PZ && tope === a.max && b.min - a.max > 1) huecos.push({ calidad, lo: a.max, hi: b.min, desde: Math.max(a.desde, b.desde), baja: a.gates, alta: b.gates })
    }
    const p = o[0]
    porCalidad.set(calidad, { minimo: p && p.n >= EVIDENCIA_PZ ? { cg: p.min, desde: p.desde } : null, huecos })
  }
  // Con menos de media hora de piezas no se sabe si una calidad no tiene gate o si no ha pasado todavía.
  return { vistas: t - primeraMs >= GATE_FUERA_MIN * MIN ? vistas : null, porCalidad }
}

/** [8, 9, 10] → «G8–G10»; [6, 8] → «G6 y G8». */
export function nombreGates(gs: readonly number[]): string {
  if (gs.length > 2 && gs.every((g, i) => i === 0 || g === gs[i - 1]! + 1)) return `G${gs[0]}–G${gs[gs.length - 1]}`
  const n = gs.map((g) => `G${g}`)
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}` : n.join('')
}

const kg = (cg: number) => `${Math.floor(cg / 100)},${String(cg % 100).padStart(2, '0')}`
const nombreCalidad = (c: string) => (/^(premium|industrial)$/i.test(c) ? c : `Calidad ${c.replace(/^calidad\s*/i, '')}`)

/** La causa de una pieza de P0. «Fuera de límites» se abre solo cuando los datos lo prueban. */
function causaDe(e: Evento, lim: Limites): GatesPublico['causas'][number] {
  const q = e.p0
  const d: DuenoCausa = q?.dueno ?? 'sin-reparto'
  if (!q || d === 'sin-reparto') return { r: 'Sin peso, no se puede clasificar', d }
  if (!q.exacto) return { r: (q.causa && ROTULO_ESTIMADO[q.causa]) || 'Sin motivo de Matrix (estimado)', d }
  const motivo = MOTIVO_CANONICO[normMotivo(q.motivo ?? '')] ?? q.motivo ?? ''
  if (motivo !== 'Fuera de límites') return { r: motivo, d }
  if (lim.vistas && e.calidad && !lim.vistas.has(e.calidad)) return { r: `${nombreCalidad(e.calidad)}, ninguna gate la recibe`, d }
  const l = lim.porCalidad.get(e.calidad)
  if (l && e.cg != null) {
    const h = l.huecos.find((x) => e.cg! > x.lo && e.cg! < x.hi && e.t >= x.desde)
    if (h) {
      return {
        r: `${nombreCalidad(h.calidad)} de ${kg(h.lo + 1)} a ${kg(h.hi - 1)} kg`, d, h: true,
        x: `${nombreGates(h.baja)} ${h.baja.length > 1 ? 'reciben' : 'recibe'} hasta ${kg(h.lo)} y ${nombreGates(h.alta)} desde ${kg(h.hi)}.`,
      }
    }
    if (l.minimo && e.cg < l.minimo.cg && e.t >= l.minimo.desde) return { r: 'Livianas, ninguna gate recibe ese peso', d }
  }
  return { r: 'Fuera de límites', d }
}

// ── Publicación ─────────────────────────────────────────────────────────────

/** Bin de cada gate y sus cierres con los eventos antes de `hastaMs`. */
function bines(eventos: readonly Evento[], hastaMs: number): { bin: number[]; cierres: number[][] } {
  const bin = new Array<number>(N_GATES).fill(0)
  const cierres: number[][] = Array.from({ length: N_GATES }, () => [])
  for (const e of eventos) {
    if (e.t >= hastaMs) break
    if (e.cierre) {
      cierres[e.g]!.push(bin[e.g]!)
      bin[e.g] = 0
    } else bin[e.g]! += e.n
  }
  return { bin, cierres }
}

/** `gates` con las piezas del turno (en orden) y su P0 clasificado (`clasificarP0(...).porPieza`); null sin piezas. */
export function publicarGates(piezas: readonly PiezaEspejo[], p0: readonly PiezaP0[]): GatesPublico | null {
  const eventos = eventosDe(piezas, p0)
  const porGate: Evento[][] = Array.from({ length: N_GATES }, () => [])
  for (const e of eventos) if (!e.cierre) porGate[e.g]!.push(e)
  const reales = eventos.filter((e) => !e.cierre)
  if (reales.length === 0) return null
  const primeraMs = reales[0]!.t
  const ultimaMs = reales[reales.length - 1]!.t
  const finMin = Math.floor(ultimaMs / MIN) + 1
  const t0Min = Math.max(Math.floor(primeraMs / MIN), finMin - PUB_MIN)
  const min = finMin - t0Min
  const antes = bines(eventos, t0Min * MIN)
  const lim = limitesDe(porGate, ultimaMs, primeraMs)

  const n = Array.from({ length: N_GATES }, () => new Array<number>(min).fill(0))
  const cierres: string[][] = Array.from({ length: N_GATES }, () => [])
  const causas: GatesPublico['causas'] = []
  const porCausa = new Map<string, number>()
  const d = ultimaMs / 1000 - PUB_PIEZAS_S
  let s = ''
  for (const e of eventos) {
    const i = Math.floor(e.t / MIN) - t0Min
    if (i < 0 || i >= min) continue
    const seg = e.t / 1000 - d
    const suelta = seg >= 0 && seg <= PUB_PIEZAS_S
    const ss = seg.toString(36).padStart(2, '0')
    if (e.cierre) {
      cierres[e.g]!.push(`${i}:${n[e.g]![i]}`)
      if (suelta) s += ss + String.fromCharCode(64 + e.g)
      continue
    }
    n[e.g]![i]! += e.n
    let que = e.g.toString(36)
    if (e.g === 0 && i >= min - PUB_P0_MIN) {
      const c = causaDe(e, lim)
      let j = causas.findIndex((x) => x.r === c.r && x.d === c.d)
      if (j < 0) j = causas.push(c) - 1
      porCausa.set(`${i}:${j}`, (porCausa.get(`${i}:${j}`) ?? 0) + e.n)
      que += j.toString(36)
    }
    if (suelta) s += (ss + que).repeat(e.n)
  }
  // Por orden de su última pieza.
  const porLote = new Map<string, number[]>()
  for (const e of porGate.flat().sort((x, y) => x.t - y.t)) {
    const c = porLote.get(e.lote) ?? new Array<number>(N_GATES).fill(0)
    c[e.g]! += e.n
    porLote.delete(e.lote)
    porLote.set(e.lote, c)
  }
  return {
    t0Min, min,
    lotes: [...porLote].reverse().slice(0, PUB_LOTES).map(([l, c]) => ({ l, n: c.map((x) => x || '').join(',') })),
    g: porGate.map((ps, g) => {
      const v = g ? programaVigente(ps)?.e : undefined
      return {
        n: n[g]!.map((x) => x || '').join(','),
        tot: ps.reduce((a, e) => a + e.n, 0),
        cal: v?.calibre ?? '', q: v?.calidad ?? '',
        b: g ? antes.bin[g]! : 0,
        cs: antes.cierres[g]!.filter((x) => x >= META_MIN_PIEZAS).slice(-META_CIERRES),
        c: cierres[g]!.join(','),
      }
    }),
    p0: [...porCausa].map(([k, x]) => `${k}:${x}`).join(','),
    causas,
    pz: { d, s },
  }
}
