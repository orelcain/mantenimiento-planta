/**
 * Árbol de fallas, etapa 1 (por equipo). Función PURA: sin React ni Firestore.
 *
 * Un «evento tope» es lo ya analizado: los ACR cerrados de una familia de equipo (misma causa del
 * Jack-Knife, o un ACR suelto). Sus causas son las ramas, en compuerta O (basta una). Los eventos de
 * la Bitácora que requieren análisis y no están en ningún ACR son candidatos, sin análisis.
 */
import type { Acr, AccionAcr, FuerzaAccion, NivelCausa, ResultadoVerificacion } from './acr.types'
import { eventoRequiereAcr } from './acrLogica'
import { equipoBase, nombreCorto, piezasDe, sufijoLinea } from './repeticion'

export type EstadoBarrera = 'con' | 'pendiente' | 'sin'

export interface RamaArbol {
  /** ACR de donde sale la causa (un tope puede agrupar varios ACR). */
  acrId: string
  causaId: string
  texto: string
  nivel: NivelCausa
  casos: number
  ultimoCaso: string
  accion: AccionAcr | null
  barrera: EstadoBarrera
  /** Resultado de la verificación del análisis de donde sale la causa. */
  verificacion: ResultadoVerificacion
}

export interface EventoTopeArbol {
  clave: string
  titulo: string
  acrIds: string[]
  eventos: number
  minutos: number
  lineas: string[]
  ultimoCaso: string
  ramas: RamaArbol[]
}

export interface CandidatoArbol {
  clave: string
  titulo: string
  detalle: string
  eventoIds: string[]
  eventos: number
  minutos: number
  ultimo: string
  lineas: string[]
}

export interface ArbolFamilia {
  base: string
  nombre: string
  topes: EventoTopeArbol[]
  candidatos: CandidatoArbol[]
  ramas: number
  ramasConBarrera: number
}

export interface EventoArbol {
  id: string
  tipo: string
  equipo: string
  descripcion: string
  fechaTurno: string
  minutosParada: number | null
}

const ORDEN_NIVEL: Record<NivelCausa, number> = { fisica: 0, humana: 1, latente: 2 }
const ORDEN_FUERZA: Record<FuerzaAccion, number> = { fuerte: 3, media: 2, debil: 1 }
const LARGO_TITULO = 80
const LARGO_DETALLE = 120

function recortar(texto: string, largo: number): string {
  const t = texto.trim().replace(/\s+/g, ' ')
  if (t.length <= largo) return t
  return `${t.slice(0, largo - 1).trimEnd()}…`
}

function primeraFrase(texto: string): string {
  return texto.split('.')[0] ?? ''
}

function capitalizar(t: string): string {
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function lineasOrdenadas(equipos: readonly string[]): string[] {
  const set = new Set<string>()
  for (const eq of equipos) {
    const linea = sufijoLinea(eq)
    if (linea) set.add(linea)
  }
  return [...set].sort()
}

function piezasEnComun(a: Set<string>, b: Set<string>): number {
  let n = 0
  for (const p of a) if (b.has(p)) n++
  return n
}

/** Barrera de una causa: acción fuerte hecha con verificación eficaz = 'con'. */
export function barreraDeCausa(
  acr: Pick<Acr, 'acciones' | 'verificacion'>,
  causaId: string,
): { barrera: EstadoBarrera; accion: AccionAcr | null } {
  const ligadas = acr.acciones.filter((a) => a.causaId === causaId)
  if (ligadas.length === 0) return { barrera: 'sin', accion: null }

  const accion = ligadas.reduce((mejor, a) => (ORDEN_FUERZA[a.fuerza] > ORDEN_FUERZA[mejor.fuerza] ? a : mejor))
  const fuertes = ligadas.filter((a) => a.fuerza === 'fuerte')
  if (fuertes.some((a) => a.estado === 'hecha') && acr.verificacion.resultado === 'eficaz') {
    return { barrera: 'con', accion }
  }
  if (fuertes.length > 0) return { barrera: 'pendiente', accion }
  return { barrera: 'sin', accion }
}

/** Eventos del tope: los de la misma familia que están en un ACR del grupo o comparten ≥2 piezas con su definición. */
function eventosDelTope(grupo: readonly Acr[], eventos: readonly EventoArbol[]): EventoArbol[] {
  const ids = new Set(grupo.flatMap((a) => a.eventoBitacoraIds))
  const piezasDefiniciones = grupo.map((a) => piezasDe(a.definicion))
  return eventos.filter(
    (e) =>
      eventoRequiereAcr(e) &&
      (ids.has(e.id) || piezasDefiniciones.some((p) => piezasEnComun(p, piezasDe(e.descripcion)) >= 2)),
  )
}

function armarTope(clave: string, grupo: readonly Acr[], eventos: readonly EventoArbol[]): EventoTopeArbol {
  const primero = grupo[0]
  const titulo =
    typeof primero?.causaJK === 'string' ? primero.causaJK : recortar(primeraFrase(primero?.definicion ?? ''), LARGO_TITULO)
  const evs = eventosDelTope(grupo, eventos)
  const fechas = [...evs.map((e) => e.fechaTurno), ...grupo.map((a) => a.fechaTurno)].sort()
  const ramas: RamaArbol[] = grupo
    .flatMap((a) =>
      a.causas.map((c) => {
        const { barrera, accion } = barreraDeCausa(a, c.id)
        return { acrId: a.id, causaId: c.id, texto: c.texto, nivel: c.nivel, casos: 1, ultimoCaso: a.fechaTurno, accion, barrera, verificacion: a.verificacion.resultado }
      }),
    )
    .sort((x, y) => ORDEN_NIVEL[x.nivel] - ORDEN_NIVEL[y.nivel])

  return {
    clave,
    titulo,
    acrIds: grupo.map((a) => a.id),
    eventos: evs.length,
    minutos: evs.reduce((suma, e) => suma + (e.minutosParada ?? 0), 0),
    lineas: lineasOrdenadas(evs.map((e) => e.equipo)),
    ultimoCaso: fechas[fechas.length - 1] ?? primero?.fechaTurno ?? '',
    ramas,
  }
}

/** Pieza que más eventos del grupo comparten, con mayúscula inicial. */
function piezaMasCompartida(evs: readonly EventoArbol[]): string {
  const conteo = new Map<string, number>()
  for (const e of evs) for (const p of piezasDe(e.descripcion)) conteo.set(p, (conteo.get(p) ?? 0) + 1)
  let mejor = ''
  let n = 0
  for (const [pieza, c] of conteo) {
    if (c > n) {
      mejor = pieza
      n = c
    }
  }
  return capitalizar(mejor)
}

/** Candidatos: eventos sin análisis, agrupados por piezas en común (componentes conexas). */
function armarCandidatos(sinAnalisis: readonly EventoArbol[]): CandidatoArbol[] {
  const piezas = sinAnalisis.map((e) => piezasDe(e.descripcion))
  const visto = sinAnalisis.map(() => false)
  const grupos: CandidatoArbol[] = []

  sinAnalisis.forEach((_, inicio) => {
    if (visto[inicio]) return
    visto[inicio] = true
    const cola = [inicio]
    const miembros: EventoArbol[] = []
    while (cola.length > 0) {
      const j = cola.shift() as number
      miembros.push(sinAnalisis[j] as EventoArbol)
      piezas.forEach((p, k) => {
        if (!visto[k] && piezasEnComun(piezas[j] as Set<string>, p) >= 1) {
          visto[k] = true
          cola.push(k)
        }
      })
    }
    const evs = [...miembros].sort((a, b) => b.fechaTurno.localeCompare(a.fechaTurno))
    const masReciente = evs[0] as EventoArbol
    grupos.push({
      clave: `cand:${evs.map((e) => e.id).sort().join('|')}`,
      titulo: evs.length >= 2 ? piezaMasCompartida(evs) : recortar(masReciente.descripcion, LARGO_TITULO),
      detalle: recortar(masReciente.descripcion, LARGO_DETALLE),
      eventoIds: evs.map((e) => e.id),
      eventos: evs.length,
      minutos: evs.reduce((suma, e) => suma + (e.minutosParada ?? 0), 0),
      ultimo: masReciente.fechaTurno,
      lineas: lineasOrdenadas(evs.map((e) => e.equipo)),
    })
  })

  return grupos.sort((a, b) => b.eventos - a.eventos || b.ultimo.localeCompare(a.ultimo))
}

/** Etapa 1: un árbol por familia de equipo (`equipoBase`). */
export function armarArboles(acrs: readonly Acr[], eventos: readonly EventoArbol[]): ArbolFamilia[] {
  const cerrados = acrs.filter((a) => a.estado === 'cerrado')
  const idsEnAnalisis = new Set(acrs.flatMap((a) => a.eventoBitacoraIds))

  const familias = new Map<string, { acrs: Acr[]; eventos: EventoArbol[] }>()
  const de = (base: string) => {
    let f = familias.get(base)
    if (!f) {
      f = { acrs: [], eventos: [] }
      familias.set(base, f)
    }
    return f
  }
  for (const a of cerrados) de(equipoBase(a.equipo)).acrs.push(a)
  for (const e of eventos) if (eventoRequiereAcr(e)) de(equipoBase(e.equipo)).eventos.push(e)

  const arboles: ArbolFamilia[] = []
  for (const [base, f] of familias) {
    const porClave = new Map<string, Acr[]>()
    for (const a of f.acrs) {
      const clave = typeof a.causaJK === 'string' ? `jk:${a.causaJK}` : `acr:${a.id}`
      porClave.set(clave, [...(porClave.get(clave) ?? []), a])
    }
    const topes = [...porClave.entries()].map(([clave, grupo]) => armarTope(clave, grupo, f.eventos))
    topes.sort((x, y) => y.ultimoCaso.localeCompare(x.ultimoCaso))

    const enTopes = new Set(
      [...porClave.values()].flatMap((grupo) => eventosDelTope(grupo, f.eventos).map((e) => e.id)),
    )
    const sinAnalisis = f.eventos.filter((e) => !enTopes.has(e.id) && !idsEnAnalisis.has(e.id))
    // Un evento aislado y sin detención es ruido: candidato = se repite (2+) o detuvo la máquina.
    const candidatos = armarCandidatos(sinAnalisis).filter((c) => c.eventos >= 2 || c.minutos > 0)

    if (topes.length === 0 && candidatos.length === 0) continue
    const ramas = topes.flatMap((t) => t.ramas)
    arboles.push({
      base,
      nombre: nombreCorto(base),
      topes,
      candidatos,
      ramas: ramas.length,
      ramasConBarrera: ramas.filter((r) => r.barrera === 'con').length,
    })
  }

  return arboles.sort((a, b) => {
    const conTopes = Number(b.topes.length > 0) - Number(a.topes.length > 0)
    return conTopes || b.candidatos.length - a.candidatos.length
  })
}

export function resumenBarreras(arboles: readonly ArbolFamilia[]): { ramas: number; conBarrera: number } {
  return arboles.reduce(
    (acc, a) => ({ ramas: acc.ramas + a.ramas, conBarrera: acc.conBarrera + a.ramasConBarrera }),
    { ramas: 0, conBarrera: 0 },
  )
}
