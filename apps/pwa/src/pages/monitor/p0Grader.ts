/**
 * El P0 como lo muestra la pantalla «Resultados Clasificación» del Grader, para que cuadre con ella (Orel, 07-12). PURO; corre en el servidor
 * (`functions/lib/resumenGraderPublico.cjs`) y publica totales y, solo de las piezas de P0, su detalle (`pp`, Orel, 09-12).
 *
 * El contador del Grader se pone en cero con el modo contrastación y al reiniciar la máquina (Orel, 07-12), casi siempre en una detención.
 * Ese momento no viene escrito, pero se deduce: casi todas las gates cierran a la vez, llenas o no (el 07-12 a las 12:19, las 12 en 8 s).
 * Si el lote cambia en ese cierre, NO se puso en cero: a las 21:54 cerraron las 12 por el lote nuevo y el Grader siguió contando (foto de las 22:37).
 * El turno se corta ahí y en cada detención; el último tramo es el que se compara con la pantalla. El 07-12 calzaron las piezas a P0 (104), los kg (30.337) y las dos causas (0,91 % y 0,29 %).
 */
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { MOTIVO_CANONICO, normMotivo, type PiezaP0 } from '@/services/grader/espejo/motivoP0'
import { SeteoInferido } from '@/services/grader/espejo/pescaVivo'
import { esCierre } from './gatesPublicar'
import type { GraderMinutos } from './tarjetasEvDatos'
import { cercaDeDetencion, contextoFoto, tablaHistorial, textoContexto, type HistP0, type P0ParaHist } from './p0Historial'

/** Sin piezas por este rato se corta el tramo. Las sueltas (menos que esto) no son un tramo: van con el que sigue, como las cuenta el Grader. */
export const CORTE_TRAMO_MS = 10 * 60_000
export const TRAMO_MIN_PZ = 30
/** Puesta en cero: estas gates distintas cierran en este rato. Del 27-11 al 07-12 fueron 11 o 12; las de 6 pueden ser otra cosa. */
export const CERO_GATES = 10
export const CERO_MS = 60_000

/** Los arreglos llevan un número por tramo; la suma es el turno. */
export interface LineaP0 { r: string; n: number[] }
export interface P0Grader {
  /** «HH:MM» de la primera y la última pieza de cada tramo. */
  tramos: Array<{ d: string; h: string }>
  pz: number[]
  /** Kilos a las gates 1 a 12. */
  kg: number[]
  /** Los cuatro motivos del Grader, en su orden, y los que falten; cada uno con su detalle. Suman todo el P0. */
  motivos: Array<LineaP0 & { det?: LineaP0[] }>
  /** P0 sin motivo de Matrix: su línea es estimada. */
  est: number
  /**
   * El P0 de cada minuto del turno, para sumar cualquier rango (Orel, 07-12): `minuto:código:piezas`, con coma; el minuto, desde 1970.
   * `cod` = el motivo o `motivo|detalle`. Solo conteos. Ausente en lo publicado antes.
   */
  ev?: string
  cod?: string[]
  /**
   * Cada pieza de P0, la única excepción por pieza del documento público (Orel, 09-12-2026), filas con coma:
   * `seg:cod:cant:gramos:calidad:lote:calibre:destino:otras:producto:estimado` (ver `piezasPublicadas`).
   * `seg` = segundos desde el minuto `pp0`; `cod` = índice en `cod`; `cant` vacío si es 1; `gramos` por pieza, 0 sin peso; los demás,
   * índices en los diccionarios de abajo, vacíos si no vienen. Hasta `TOPE_PIEZAS_P0` filas, las más recientes; `ppCorte` = las que
   * quedaron fuera (sin la clave si no se cortó). Ausente en lo publicado antes del 09-12; las filas de la primera versión traen solo 6.
   */
  pp?: string
  pp0?: number
  ppCal?: string[]
  ppLote?: string[]
  /** Calibre de la pieza por su peso («8-10 lb / 10-12 lb» en la zona compartida). Su presencia dice que las filas traen los 11 campos. */
  ppCalib?: string[]
  /** Gates de destino: `gate|calibre|calidad|producto · conservación`, el programa que tenía en ese momento. */
  ppGate?: string[]
  /** Producto · conservación con que la pieza salió por Gate 0 («DESTINO FILETE · CONGELADO»). */
  ppProd?: string[]
  ppCorte?: number
  /**
   * Tabla del turno para las conjeturas del historial (`p0Historial.ts`), contada sobre TODAS las piezas (no se corta con `pp`).
   * Fuera de `CAMPOS_PP`: el alivio de tamaño no la quita. Ausente en lo publicado antes del 10-12.
   */
  hist?: HistP0
}
/** Cuántas filas de P0 se publican con su detalle por turno (el peso medido está en el test de `p0Piezas`). */
export const TOPE_PIEZAS_P0 = 2000
/** Lo que se muestra de un rango. */
export interface RangoP0 { pz: number; kg: number; motivos: Array<{ r: string; n: number; det: Array<{ r: string; n: number }> }> }

const FUERA = 'Fuera de límites'
const FOTO = 'No leído por fotocélula'
/** En inglés, como lo muestra el Grader. */
const JUNTA = 'Too close or too long'
const PUERTA = 'Puerta no preparada'
const SIN_PESO = 'Sin peso'

function motivoDe(q: PiezaP0): string {
  const n = normMotivo(q.motivo ?? '')
  if (n.startsWith('too close')) return JUNTA
  if (n) return MOTIVO_CANONICO[n] ?? q.motivo!.trim()
  return q.dueno === 'mantencion' ? FOTO : q.dueno === 'seteo' ? FUERA : SIN_PESO
}

/** El detalle de «Fuera de límites», como lo separó Orel (08-12). */
export const FUERA_CALIDAD = 'Fuera de calidad'
export const FUERA_CALIBRE = 'Fuera de calibre'
export const CON_GATE = 'Con gate disponible'
export const CON_GATE_CIERRE = 'Con gate disponible, posible cierre de gate'
const SIN_DATOS = 'Sin peso o calidad para saberlo'

/** Qué se mira de una gate, antes y después de la pieza, para creer que recibía su peso. */
const PRUEBA_MS = 30 * 60_000
/** En los «Puerta no preparada» del 30-11 al 07-12, la única gate había cerrado de 6 a 16 s antes en 7 de 13. */
const CIERRE_MS = 20_000
/**
 * Lejos de los límites que se mueven (g): ahí basta el calibre de la gate. Fuera de esto hace falta prueba. Del 30-11 al 08-12, de 155
 * piezas que por calibre «tenían gate», 139 pesaban 4,59 a 4,98 kg (hueco entre 8-10 y 10-12) y 15 estaban en los extremos.
 */
const SEGURO_G: Record<string, [number, number]> = {
  '2-4 lb': [1000, 1835], '4-6 lb': [1835, 2745], '6-8 lb': [2745, 3665], '8-10 lb': [3665, 4585], '10-12 lb': [5100, 5495], '12-UP lb': [5495, 8000],
}

/** Una gate que recibía el peso de una pieza en su momento, con su programa: calibre, calidad y «producto · conservación». */
export interface GateRecibe { gate: number; calibre: string; calidad: string; producto: string }

/**
 * Por qué quedó fuera de límites (`detalle`) y qué gates recibían su peso en ese momento (`reciben`; null sin peso). El destino
 * de la ficha es `reciben` con su calidad: la MISMA cuenta que el detalle, así una «Fuera de calibre» nunca muestra destino.
 */
function detallador(piezas: readonly PiezaEspejo[]): { detalle: (q: PiezaP0) => string; reciben: (q: PiezaP0) => GateRecibe[] | null } {
  const seteo = new SeteoInferido(piezas)
  const porGate = new Map<number, Array<{ t: number; g: number; calibre: string; calidad: string }>>()
  const cierres: Array<{ t: number; gate: number }> = []
  for (const p of piezas) {
    const t = Date.parse(p.ts)
    if (esCierre(p)) cierres.push({ t, gate: p.gate })
    else if (p.gate > 0 && p.cantidad > 0 && p.pesoKg != null) {
      const l = porGate.get(p.gate) ?? []
      l.push({ t, g: (p.pesoKg * 1000) / p.cantidad, calibre: p.calibre, calidad: p.calidad })
      porGate.set(p.gate, l)
    }
  }
  /** Recibió piezas más livianas y más pesadas, antes y también después (si le llegaron): el límite no cambió en medio. */
  const recibia = (gate: number, pr: { calibre: string; calidad: string }, t: number, g: number): boolean => {
    const s = SEGURO_G[pr.calibre]
    if (s && g >= s[0] && g < s[1]) return true
    const cerca = porGate.get(gate)!.filter((x) => x.calibre === pr.calibre && x.calidad === pr.calidad && Math.abs(x.t - t) <= PRUEBA_MS)
    const encierra = (l: typeof cerca) => l.some((x) => x.g <= g) && l.some((x) => x.g >= g)
    const despues = cerca.filter((x) => x.t > t)
    return encierra(cerca.filter((x) => x.t <= t)) && (despues.length === 0 || encierra(despues))
  }
  const reciben = (q: PiezaP0): GateRecibe[] | null => {
    if (q.causa === null) return null
    const g = (q.kg * 1000) / q.cantidad
    const t = Date.parse(q.ts)
    const out: GateRecibe[] = []
    for (const gate of porGate.keys()) {
      const pr = seteo.programa(gate, t)
      if (pr && q.calibres.includes(pr.calibre) && recibia(gate, pr, t, g)) {
        out.push({ gate, calibre: pr.calibre, calidad: pr.calidad, producto: [pr.producto, pr.conservacion].filter(Boolean).join(' · ') })
      }
    }
    return out
  }
  const detalle = (q: PiezaP0): string => {
    const lista = reciben(q)
    if (lista === null) return SIN_DATOS
    const t = Date.parse(q.ts)
    const suyas = lista.filter((x) => x.calidad === q.calidad)
    if (suyas.length > 0) return suyas.every((x) => cierres.some((c) => c.gate === x.gate && t - c.t >= 0 && t - c.t <= CIERRE_MS)) ? CON_GATE_CIERRE : CON_GATE
    if (/^(calidad )?d$/i.test(q.calidad)) return FUERA_CALIDAD
    if (lista.length === 0) return FUERA_CALIBRE
    return /^(todas|grado)?$/i.test(q.calidad) ? SIN_DATOS : FUERA_CALIDAD
  }
  return { detalle, reciben }
}

/** Cuándo cerraron casi todas las gates a la vez: la hora del último cierre de cada tanda. `piezas` en orden. */
export function puestasEnCero(piezas: readonly PiezaEspejo[]): number[] {
  const c = piezas.filter(esCierre).map((p) => ({ ms: Date.parse(p.ts), g: p.gate }))
  const out: number[] = []
  for (let i = 0; i < c.length; i++) {
    const gates = new Set<number>()
    let j = i
    for (; j < c.length && c[j]!.ms - c[i]!.ms < CERO_MS; j++) gates.add(c[j]!.g)
    if (gates.size < CERO_GATES) continue
    const fin = c[j - 1]!.ms
    const antes = piezas.filter((p) => p.cantidad > 0 && Date.parse(p.ts) <= fin).pop()
    const despues = piezas.find((p) => p.cantidad > 0 && Date.parse(p.ts) > fin)
    if (!antes?.lote || !despues?.lote || antes.lote === despues.lote) out.push(fin)
    i = j - 1
  }
  return out
}

/** Tramos `[desde, hasta)` en índices; `marca` = la pieza que abre de verdad (sin las sueltas de antes). `ms` y `ceros` en orden. */
export function tramosDe(ms: readonly number[], ceros: readonly number[] = []): Array<{ desde: number; hasta: number; marca: number }> {
  const out: Array<{ desde: number; hasta: number; marca: number }> = []
  let desde = 0
  let ini = 0
  for (let i = 1; i <= ms.length; i++) {
    if (i < ms.length && ms[i]! - ms[i - 1]! < CORTE_TRAMO_MS && !ceros.some((c) => c >= ms[i - 1]! && c < ms[i]!)) continue
    if (i - ini >= TRAMO_MIN_PZ) { out.push({ desde, hasta: i, marca: ini }); desde = i }
    ini = i
  }
  const u = out[out.length - 1]
  if (!u) return ms.length > 0 ? [{ desde: 0, hasta: ms.length, marca: 0 }] : []
  u.hasta = ms.length
  return out
}

/** `piezas` del turno, en orden; `p0` = `clasificarP0(...).porPieza`. */
export function p0ComoGrader(piezas: readonly PiezaEspejo[], p0: readonly PiezaP0[]): P0Grader {
  const reales = piezas.filter((p) => p.cantidad > 0)
  const tramos = tramosDe(reales.map((p) => Date.parse(p.ts)), puestasEnCero(piezas))
  const ceros = () => tramos.map(() => 0)
  const tramoDe = (ts: string) => {
    let k = 0
    tramos.forEach((t, i) => { if (ts >= reales[t.desde]!.ts) k = i })
    return k
  }
  const kg = ceros()
  const out: P0Grader = { tramos: tramos.map((t) => ({ d: reales[t.marca]!.ts.slice(11, 16), h: reales[t.hasta - 1]!.ts.slice(11, 16) })), pz: ceros(), kg, motivos: [], est: 0 }
  tramos.forEach((t, k) => {
    for (let i = t.desde; i < t.hasta; i++) {
      const p = reales[i]!
      out.pz[k]! += p.cantidad
      if (p.gate > 0) kg[k]! += p.pesoKg ?? 0
    }
  })
  out.kg = kg.map(Math.round)
  const sumar = (l: LineaP0[], r: string, q: PiezaP0) => {
    let x = l.find((y) => y.r === r)
    if (!x) { x = { r, n: ceros() }; l.push(x) }
    x.n[tramoDe(q.ts)]! += q.cantidad
  }
  // «Con gate» va siempre, aunque sea 0: es la pregunta de Orel.
  const det: LineaP0[] = [{ r: CON_GATE, n: ceros() }]
  const detalleDe = detallador(piezas)
  const cod: string[] = []
  const porMin = new Map<string, number>()
  for (const r of [FUERA, FOTO, JUNTA, PUERTA]) out.motivos.push({ r, n: ceros() })
  // `p0` trae las piezas de gate 0 en su orden (`clasificarP0`): de ahí salen el lote y el peso leído (null = sin peso).
  const g0 = piezas.filter((p) => p.gate === 0)
  const filas: FilaPieza[] = []
  const cerca = cercaDeDetencion(reales)
  const idxDe = new Map(reales.map((p, i) => [p, i]))
  const msReales = reales.map((p) => Date.parse(p.ts))
  const corteFilas = p0.filter((q) => q.cantidad > 0).length - TOPE_PIEZAS_P0
  const paraHist: P0ParaHist[] = []
  p0.forEach((q, i) => {
    if (!(q.cantidad > 0)) return
    const r = motivoDe(q)
    sumar(out.motivos, r, q)
    const d = r === FUERA ? detalleDe.detalle(q) : null
    if (d) sumar(det, d, q)
    const c = d ? `${r}|${d}` : r
    if (!cod.includes(c)) cod.push(c)
    const k = `${Math.floor(Date.parse(q.ts) / 60_000)}:${cod.indexOf(c)}`
    porMin.set(k, (porMin.get(k) ?? 0) + q.cantidad)
    if (!q.motivo) out.est += q.cantidad
    const p = g0[i]?.ts === q.ts ? g0[i] : undefined
    const kg = p ? p.pesoKg : q.kg > 0 ? q.kg : null
    const reciben = detalleDe.reciben(q)
    filas.push({
      seg: Math.floor(Date.parse(q.ts) / 1000), c: cod.indexOf(c), n: q.cantidad, g: kg != null && kg > 0 ? Math.round((kg * 1000) / q.cantidad) : 0, calidad: q.calidad, lote: p?.lote ?? '',
      // El calibre de la PIEZA, por su peso (la columna «calibre» de Gate 0 es la etiqueta de la gate: siempre «0 - 2 LB»).
      calibre: q.causa === null ? '' : q.calibres.length > 0 ? q.calibres.join(' / ') : CALIBRE_BAJO,
      destino: reciben && reciben.filter((x) => x.calidad === q.calidad),
      otras: reciben ? reciben.filter((x) => x.calidad !== q.calidad) : [],
      producto: p ? [p.producto, p.conservacion].filter(Boolean).join(' · ') : '',
      // Origen del motivo, publicado en `exacto` (nombre que no cambia): true = el motivo vino de Matrix (Puerta 0), aunque no
      // se haya reconocido al dueño. NO es `q.exacto`, que solo dice si el dueño salió de Matrix.
      exacto: q.motivo != null,
      det: p ? cerca[idxDe.get(p) ?? -1] === true : false,
    })
    const f = filas[filas.length - 1]!
    // Contexto de las no leídas (vecinas y rango de su destino): el estudio no halló asociación, pero es lo que se pregunta en planta.
    // Solo las filas que se publican (las `TOPE_PIEZAS_P0` más recientes).
    if (r === FOTO && p && idxDe.has(p) && filas.length > corteFilas) f.ctx = textoContexto(contextoFoto(reales, idxDe.get(p)!, f.destino ?? [], msReales))
    paraHist.push({ g: f.g, calidad: q.calidad, motivo: r, n: q.cantidad, det: f.det === true, est: !q.motivo })
  })
  const suma = (x: LineaP0) => x.n.reduce((t, n) => t + n, 0)
  if (suma(out.motivos[0]!) > 0) out.motivos[0]!.det = det.sort((x, y) => suma(y) - suma(x))
  out.cod = cod
  out.ev = [...porMin].map(([k, n]) => `${k}:${n}`).join(',')
  return { ...out, ...piezasPublicadas(filas), hist: tablaHistorial(reales, cerca, paraHist) }
}

/** Bajo 900 g ningún calibre de `RANGO_CALIBRE_G` la recibe: es el «0-2 lb» de `CALIBRES_LB`. */
export const CALIBRE_BAJO = '0-2 lb'

/**
 * Una pieza de P0 antes de escribirla: segundo desde 1970, índice en `cod`, cantidad, gramos por pieza (0 sin peso), calidad y lote.
 * Desde el 09-12 (opcionales, para las filas de prueba viejas): calibre por peso, destino (las gates que recibían su peso Y su calidad;
 * null sin peso, [] ninguna), las que recibían su peso en otra calidad, producto de Gate 0 y si el motivo vino de Matrix.
 */
export interface FilaPieza {
  seg: number; c: number; n: number; g: number; calidad: string; lote: string
  calibre?: string; destino?: GateRecibe[] | null; otras?: GateRecibe[]; producto?: string; exacto?: boolean
  /** A menos de 60 s de una detención de la línea (`cercaDeDetencion`). Desde el 10-12. */
  det?: boolean
  /** Solo «No leído por fotocélula»: vecinas y rango (`textoContexto`). Desde el 10-12. */
  ctx?: string
}

/** Los campos `pp*` de `P0Grader`. */
export type CamposPp = Pick<P0Grader, 'pp' | 'pp0' | 'ppCal' | 'ppLote' | 'ppCalib' | 'ppGate' | 'ppProd' | 'ppCorte'>

/**
 * Los campos `pp*` de `P0Grader`: las `TOPE_PIEZAS_P0` filas más recientes (`filas` en orden). Fila:
 * `seg:cod:cant:gramos:calidad:lote:calibre:destino:otras:producto:estimado:detencion:contexto`, sin los `:` del final. `calidad`, `lote`, `calibre` y
 * `producto` = índices en `ppCal`, `ppLote`, `ppCalib` y `ppProd`; `destino` y `otras` = índices en `ppGate` unidos por `.`
 * (`destino` vacío = sin peso para saberlo, `-` = ninguna); `estimado` = `1` si el motivo no vino de Matrix. Las 6 primeras son las del
 * formato del 09-12 temprano: una fila vieja se sigue leyendo igual.
 */
export function piezasPublicadas(filas: readonly FilaPieza[]): CamposPp {
  const corte = Math.max(0, filas.length - TOPE_PIEZAS_P0)
  const quedan = filas.slice(corte)
  const pp0 = quedan.length > 0 ? Math.floor(quedan[0]!.seg / 60) : 0
  const ppCal: string[] = []
  const ppLote: string[] = []
  const ppCalib: string[] = []
  const ppGate: string[] = []
  const ppProd: string[] = []
  const indice = (l: string[], x: string | undefined) => {
    if (!x) return ''
    if (!l.includes(x)) l.push(x)
    return String(l.indexOf(x))
  }
  const gates = (l: readonly GateRecibe[] | null | undefined, vacia: string) =>
    l == null ? '' : l.length === 0 ? vacia : [...l].sort((a, b) => a.gate - b.gate).map((x) => indice(ppGate, aTextoGate(x))).join('.')
  const pp = quedan.map((f) => [
    f.seg - pp0 * 60, f.c, f.n === 1 ? '' : f.n, f.g, indice(ppCal, f.calidad), indice(ppLote, f.lote),
    indice(ppCalib, f.calibre), gates(f.destino, '-'), gates(f.otras, ''), indice(ppProd, f.producto), f.exacto === false ? '1' : '', f.det ? '1' : '', f.ctx ?? '',
  ].join(':').replace(/:+$/, '')).join(',')
  return { pp, pp0, ppCal, ppLote, ppCalib, ppGate, ppProd, ...(corte > 0 ? { ppCorte: corte } : {}) }
}

/** Una gate del diccionario `ppGate`: `gate|calibre|calidad|producto` (sin `:` ni `,`, que separan las filas). */
const limpio = (s: string) => s.replace(/[|:,]/g, ' ').trim()
export const aTextoGate = (x: GateRecibe) => `${x.gate}|${limpio(x.calibre)}|${limpio(x.calidad)}|${limpio(x.producto)}`
export function deTextoGate(s: string | undefined): GateRecibe | null {
  if (!s) return null
  const [g, calibre = '', calidad = '', producto = ''] = s.split('|')
  const gate = Number(g)
  return Number.isFinite(gate) ? { gate, calibre, calidad, producto } : null
}

// ── Lado que lee ────────────────────────────────────────────────────────────

/** Los tramos elegidos (`k`) o, con null, el turno. */
export function p0DeTramo(d: P0Grader, k: number | null): RangoP0 {
  const de = (x: number[]) => (k == null ? x.reduce((s, n) => s + n, 0) : x[k] ?? 0)
  return { pz: de(d.pz), kg: de(d.kg), motivos: d.motivos.map((m) => ({ r: m.r, n: de(m.n), det: (m.det ?? []).map((x) => ({ r: x.r, n: de(x.n) })) })) }
}

/** Los minutos `desde` a `hasta`, los dos incluidos (minutos desde 1970). */
export function p0DeRango(d: P0Grader, min: GraderMinutos, desde: number, hasta: number): RangoP0 {
  const tramo = (a: number[]) => a.reduce((s, n, i) => (min.t0Min + i >= desde && min.t0Min + i <= hasta ? s + n : s), 0)
  const n = new Map<string, number>()
  for (const x of (d.ev ?? '').split(',')) {
    const [m, c, k] = x.split(':').map(Number)
    const r = d.cod?.[c ?? -1]
    if (r == null || !(m! >= desde && m! <= hasta)) continue
    n.set(r, (n.get(r) ?? 0) + k!)
  }
  return {
    pz: tramo(min.n), kg: Math.round(tramo(min.kg) / 100),
    motivos: d.motivos.map((m) => {
      const det = (m.det ?? []).map((x) => ({ r: x.r, n: n.get(`${m.r}|${x.r}`) ?? 0 }))
      return { r: m.r, n: det.reduce((s, x) => s + x.n, n.get(m.r) ?? 0), det }
    }),
  }
}

/** «HH:MM» → el minuto del turno que lo dice (cruza la medianoche); null si no cae en el turno. */
export function minutoDelTurno(hora: string, min: GraderMinutos): number | null {
  const x = /^(\d{2}):(\d{2})/.exec(hora)
  if (!x) return null
  let m = Math.floor(min.t0Min / 1440) * 1440 + Number(x[1]) * 60 + Number(x[2])
  if (m < min.t0Min) m += 1440
  return m < min.t0Min + min.n.length ? m : null
}
