/**
 * «Dónde se fueron» con causas (opción A, aprobada por Orel el 07-12). Núcleo PURO sobre `dondeSeFueron`:
 *   1. Deduce inicio de turno tardío, colación y término anticipado, SOLO en paros que Shoplogix dejó sin causa.
 *   2. Aplica lo imputado en el monitor (colección `paros`).
 * Manda Shoplogix, después el monitor, después lo deducido. Una falla nunca se deduce. Los minutos no cambian: un paro
 * puede quedar partido en dos tramos con distinta causa, y su suma es la misma.
 */
import { DEFAULT_COLACION_MAX_MIN, DEFAULT_COLACION_MIN_MIN, DEFAULT_COLACION_WINDOWS, isColacionCandidate } from '@/services/grader/graderPauseDetector'
import { IMPUTACION_LEAVES, matchImputacion, normalizeReason, type ImputacionLeaf } from '@/services/shoplogix/imputacionTaxonomy'
import { MIN_MS, dondeSeFueron, hhmm, interseccion, resumirParos, unir, type CausaDeducida, type DondeSeFueron, type Paro } from './tarjetasEvDatos'

/** Quién se hace cargo del minuto en `paros` (`ParoEtapa.categoria`). */
export type CategoriaParo = 'mantencion' | 'operacion' | 'externo' | 'planificado'

export const DEDUCIDA: Record<CausaDeducida, { causa: string; corta: string; categoria: CategoriaParo }> = {
  inicio: { causa: 'Inicio de turno tardío', corta: 'inicio tardío', categoria: 'operacion' },
  colacion: { causa: 'Colación', corta: 'colación', categoria: 'planificado' },
  termino: { causa: 'Término anticipado', corta: 'término anticipado', categoria: 'operacion' },
}

/** Lo que una Baader puede tardar más que las otras (al partir o al parar) y seguir siendo la misma detención. */
export const HOLGURA_MS = 5 * MIN_MS
/** Shoplogix corta los estados con fracciones de segundo. */
const PEGADO_MS = 2000

type Intervalo = [number, number]
export interface TramoDeducido { id: CausaDeducida; desdeMs: number; hastaMs: number }

/** Tramos deducidos de cada Baader, desde los paros crudos de Shoplogix. */
export function deducir(paros: readonly Paro[], ctx: { nMaquinas: number; iniMs: number; finMs: number; cerrado: boolean }): TramoDeducido[][] {
  const { nMaquinas, iniMs, finMs, cerrado } = ctx
  const out: TramoDeducido[][] = Array.from({ length: nMaquinas }, () => [])
  if (nMaquinas === 0 || finMs <= iniMs) return out
  // Los paros sin causa seguidos de una máquina son una sola detención.
  const cadenas = out.map((_, m) => unir(paros.filter((p) => p.maquina === m && p.tipo === 'sinCausa').map((p): Intervalo => [p.desdeMs, p.hastaMs + PEGADO_MS]))
    .map(([a, b]): Intervalo => [a, b - PEGADO_MS]))
  const poner = (id: CausaDeducida, porMaquina: Array<Intervalo | undefined>, lo: number, hi: number) => porMaquina.forEach((c, m) => {
    if (!c) return
    const desdeMs = Math.max(c[0], lo), hastaMs = Math.min(c[1], hi)
    if (hastaMs > desdeMs) out[m]!.push({ id, desdeMs, hastaMs })
  })

  const alInicio = cadenas.map((l) => l.find(([a]) => a <= iniMs + PEGADO_MS))
  const alFinal = cadenas.map((l) => l.find(([, b]) => b >= finMs - PEGADO_MS))
  let hastaInicio = iniMs
  if (alInicio.every(Boolean)) {
    const primera = Math.min(...alInicio.map((c) => c![1]))
    // Cerrado y ninguna partió: no es un atraso, es un turno sin proceso.
    if (cerrado && primera >= finMs - PEGADO_MS) return out
    hastaInicio = primera + HOLGURA_MS
    poner('inicio', alInicio, iniMs, hastaInicio)
  }
  let desdeTermino = finMs
  if (cerrado && alFinal.every(Boolean)) {
    const ultima = Math.max(...alFinal.map((c) => c![0]))
    if (ultima > iniMs + PEGADO_MS) {
      desdeTermino = Math.max(hastaInicio, ultima - HOLGURA_MS)
      poner('termino', alFinal, desdeTermino, finMs)
    }
  }
  // La hora decide, no el nombre del turno: el monitor dice «Turno 1 Lunes» y el Grader «Turno noche».
  for (const [a, b] of interseccion(cadenas)) {
    if (a < hastaInicio || b > desdeTermino) continue
    const esColacion = Object.keys(DEFAULT_COLACION_WINDOWS).some((t) => isColacionCandidate(a, b, (b - a) / 1000, t, DEFAULT_COLACION_MIN_MIN, DEFAULT_COLACION_MAX_MIN, DEFAULT_COLACION_WINDOWS))
    if (esColacion) poner('colacion', cadenas.map((l) => l.find(([x, y]) => x <= a && y >= b)), Math.max(a - HOLGURA_MS, hastaInicio), Math.min(b + HOLGURA_MS, desdeTermino))
  }
  return out
}

// ── Lo imputado en el monitor ───────────────────────────────────────────────

/** Una imputación de `paros`: el paro por su Baader, su inicio y su largo de cuando se imputó. */
export interface Imputacion { maquina: number; desdeMs: number; min: number; causa: string }

/**
 * La imputación de un paro: la de su mismo inicio. Si Shoplogix movió el inicio o partió el paro, la que más lo cubre
 * (al menos la mitad del más corto de los dos).
 */
export function imputacionDe(imp: readonly Imputacion[], p: Pick<Paro, 'maquina' | 'evDesdeMs' | 'evMin'>): Imputacion | null {
  const suyas = imp.filter((i) => i.maquina === p.maquina)
  const exacta = suyas.find((i) => i.desdeMs === p.evDesdeMs)
  if (exacta) return exacta
  let mejor: Imputacion | null = null
  let mejorMs = 0
  for (const i of suyas) {
    const juntos = Math.min(i.desdeMs + i.min * MIN_MS, p.evDesdeMs + p.evMin * MIN_MS) - Math.max(i.desdeMs, p.evDesdeMs)
    if (juntos > mejorMs && juntos >= 0.5 * Math.min(i.min, p.evMin) * MIN_MS) { mejor = i; mejorMs = juntos }
  }
  return mejor
}

/**
 * Parte los paros según lo deducido y les pone su causa. El corte no depende de lo imputado: así imputar no corre los
 * índices de `paro:<i>` con la hoja abierta.
 */
export function aplicarCausas(paros: readonly Paro[], deducidos: readonly TramoDeducido[][], imp: readonly Imputacion[]): Paro[] {
  const out: Paro[] = []
  for (const p of paros) {
    if (p.tipo === 'micro') { out.push(p); continue }
    const i = imputacionDe(imp, p)
    if (p.tipo !== 'sinCausa') {
      out.push(i && normalizeReason(i.causa) !== normalizeReason(p.causa) ? { ...p, causaMonitor: i.causa } : p)
      continue
    }
    const tramos = (deducidos[p.maquina] ?? []).filter((t) => t.hastaMs > p.desdeMs && t.desdeMs < p.hastaMs)
    const cortes = [...new Set([p.desdeMs, p.hastaMs, ...tramos.flatMap((t) => [t.desdeMs, t.hastaMs])])].filter((x) => x >= p.desdeMs && x <= p.hastaMs).sort((a, b) => a - b)
    for (let k = 0; k + 1 < cortes.length; k++) {
      const desdeMs = cortes[k]!, hastaMs = cortes[k + 1]!
      const t = tramos.find((q) => q.desdeMs <= desdeMs && q.hastaMs >= hastaMs)
      out.push({
        ...p, desdeMs, hastaMs, min: (hastaMs - desdeMs) / MIN_MS,
        ...(t ? { deducida: t.id } : {}),
        ...(i ? { tipo: 'imputada' as const, causa: i.causa } : t ? { tipo: 'deducida' as const, causa: DEDUCIDA[t.id].causa } : {}),
      })
    }
  }
  return out.sort((x, y) => x.desdeMs - y.desdeMs || x.maquina - y.maquina)
}

/** `dondeSeFueron` con las causas deducidas e imputadas. */
export function dondeConCausas(args: Parameters<typeof dondeSeFueron>[0] & { cerrado: boolean; imputaciones?: readonly Imputacion[] }): DondeSeFueron {
  const crudo = dondeSeFueron(args)
  return resumirParos(aplicarCausas(crudo.paros, deducir(crudo.paros, args), args.imputaciones ?? []), args)
}

// ── Por causa ───────────────────────────────────────────────────────────────

/** «COLACION» → «Colación» si está en la lista; si no, en minúsculas con la primera en mayúscula. */
export function nombreCausa(causa: string): string {
  const hoja = matchImputacion(causa).leaf
  if (hoja?.match.includes(normalizeReason(causa))) return hoja.label
  return causa === causa.toUpperCase() ? causa.charAt(0) + causa.slice(1).toLowerCase() : causa
}

/** Clave de la fila de un paro (va en el id de la vista: sin «:»). */
export function claveCausa(p: Pick<Paro, 'tipo' | 'causa'>): string {
  return p.tipo === 'sinCausa' || p.tipo === 'micro' ? p.tipo : normalizeReason(nombreCausa(p.causa)).replace(/[^A-Z0-9]+/g, '-')
}

export interface GrupoCausa { clave: string; nombre: string; corta: string; n: number; min: number; deducidas: number; muestra: Paro }

/** Una fila por causa: primero las que tienen causa (de más a menos minutos), después sin causa y micro. */
export function porCausa(paros: readonly Paro[]): GrupoCausa[] {
  const g = new Map<string, GrupoCausa & { evs: Set<string>; ms: number }>()
  for (const p of paros) {
    const clave = claveCausa(p)
    let x = g.get(clave)
    if (!x) {
      const nombre = p.tipo === 'sinCausa' ? 'Sin causa' : p.tipo === 'micro' ? 'Micro detenciones' : nombreCausa(p.causa)
      const ded = Object.values(DEDUCIDA).find((d) => d.causa === nombre)
      x = { clave, nombre, corta: ded?.corta ?? nombre, n: 0, min: 0, deducidas: 0, muestra: p, evs: new Set(), ms: 0 }
      g.set(clave, x)
    }
    // En ms enteros: sumar minutos con decimales hacía que 30,55 se mostrara 30,5.
    x.ms += p.hastaMs - p.desdeMs
    x.min = x.ms / MIN_MS
    const ev = `${p.maquina}|${p.evDesdeMs}|${p.evMin}`
    if (x.evs.has(ev)) continue
    x.evs.add(ev)
    x.n++
    if (p.tipo === 'deducida') x.deducidas++
  }
  const orden = (c: string) => (c === 'sinCausa' ? 1 : c === 'micro' ? 2 : 0)
  return [...g.values()].sort((a, b) => orden(a.clave) - orden(b.clave) || b.min - a.min)
}

/** Para escribirla a mitad de frase: «Sin causa» → «sin causa», «SAP» queda igual. */
export const minuscula = (t: string) => (/^[A-ZÁÉÍÓÚÑ]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))

/** La línea de la tarjeta: la causa que más pesa y lo que sigue sin causa. */
export function lineaTarjeta(d: DondeSeFueron, dec: (n: number) => string): string {
  const mayor = porCausa(d.paros).find((g) => g.clave !== 'sinCausa' && g.clave !== 'micro')
  const sin = `sin causa ${dec(d.porTipo.sinCausa.min)}`
  return mayor ? `${minuscula(mayor.corta)} ${dec(mayor.min)} · ${sin}` : `${sin} · línea entera ${dec(d.lineaEntera.min)}`
}

/** Por qué se dedujo, en una frase. */
export function porQue(p: Paro, d: Pick<DondeSeFueron, 'iniMs' | 'finMs'>, nMaquinas: number): string | null {
  if (p.deducida === 'inicio') return `El turno partía a las ${hhmm(d.iniMs)} y las ${nMaquinas} Baader seguían detenidas`
  if (p.deducida === 'termino') return `Las ${nMaquinas} Baader no volvieron a andar hasta el término, a las ${hhmm(d.finMs)}`
  if (p.deducida === 'colacion') return `Las ${nMaquinas} Baader detenidas a la vez, en horario de colación`
  return null
}

// ── Imputar ─────────────────────────────────────────────────────────────────

/** Solo se imputa lo que Shoplogix dejó sin causa: si él tiene una, manda. */
export const imputable = (p: Paro) => p.tipo === 'sinCausa' || p.tipo === 'deducida' || p.tipo === 'imputada'

/** Los paros imputables de las OTRAS Baader a la misma hora (uno por Baader, el que más coincide). */
export function alMismoTiempo(paros: readonly Paro[], p: Paro): Paro[] {
  const mejor = new Map<number, { q: Paro; ms: number }>()
  for (const q of paros) {
    if (q.maquina === p.maquina || !imputable(q) || q.deducida !== p.deducida) continue
    const ms = Math.min(q.hastaMs, p.hastaMs) - Math.max(q.desdeMs, p.desdeMs)
    if (ms > 0 && ms > (mejor.get(q.maquina)?.ms ?? 0)) mejor.set(q.maquina, { q, ms })
  }
  return [...mejor.values()].map((x) => x.q).sort((a, b) => a.maquina - b.maquina)
}

/** La lista de Shoplogix para Eviscerado (Baader 142): sin las hojas de la Baader 200 de Filete. */
export const HOJAS: ImputacionLeaf[] = IMPUTACION_LEAVES.filter((l) => l.extension !== 'filete-baader200')

/** Las primeras de la lista, según lo que se dedujo. */
export function hojasCortas(p: Pick<Paro, 'deducida'>): string[] {
  if (p.deducida === 'inicio') return ['Retraso aseo', 'Falta MMPP', 'Reunión inicio turno']
  if (p.deducida === 'termino') return ['Cumplimiento cuota', 'Falta MMPP', 'Cambio turno']
  return ['Falta MMPP', 'Cambio lote / MMPP', 'Ajuste operador']
}

export function categoriaDeCausa(causa: string): CategoriaParo {
  const ded = Object.values(DEDUCIDA).find((d) => d.causa === causa)
  if (ded) return ded.categoria
  const hoja = IMPUTACION_LEAVES.find((l) => l.label === causa)
  if (hoja?.bucket === 'mantencion' || hoja?.bucket === 'planificado') return hoja.bucket
  return hoja?.categorias.includes('operacional') ? 'operacion' : 'externo'
}
