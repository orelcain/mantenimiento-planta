/** Preguntas PURAS que cruzan los reportes SAP (en el período de `periodoSap`). Sin Firestore ni React. */
import type { AnalisisIh08 } from './analisisIh08'
import { maquinaPrincipal } from './analisisIh08'
import type { AvisoSap } from './analisisIw29'
import { CLASE_CORRECTIVA, CLASE_PREVENTIVA, type AnalisisIw39, type OrdenAtrasada, type OrdenSap } from './analisisIw39'
import type { AnalisisMb51 } from './analisisMb51'
import { redondea2 } from './analisisMb52'
import { enPeriodo, type Periodo } from './periodoSap'
import type { GastoPorMaquina } from './gastoPorMaquina'

export interface CorrectivosMaquina {
  /** Avisos MC del IW29. */
  avisosMc: number
  /** Órdenes ZA30 del IW39. */
  ordenesCorrectivas: number
  paradas: number
}

/** Correctivos por máquina principal en el período. Los avisos ya vienen del período. */
export function correctivosPorMaquina(
  avisos: readonly AvisoSap[],
  ordenes: ReadonlyMap<string, OrdenSap>,
  ih08: AnalisisIh08,
  p: Periodo,
): Map<string, CorrectivosMaquina> {
  const r = new Map<string, CorrectivosMaquina>()
  const de = (equipo: string) => {
    const k = maquinaPrincipal(ih08, equipo)
    let c = r.get(k)
    if (!c) {
      c = { avisosMc: 0, ordenesCorrectivas: 0, paradas: 0 }
      r.set(k, c)
    }
    return c
  }
  for (const v of avisos) {
    if (v.equipo === '') continue
    if (v.tipo === 'MC') de(v.equipo).avisosMc++
    if (v.parada) de(v.equipo).paradas++
  }
  for (const o of ordenes.values()) {
    if (o.equipo !== '' && o.clase === CLASE_CORRECTIVA && enPeriodo(o.inicio, p)) de(o.equipo).ordenesCorrectivas++
  }
  return r
}

export interface RepuestoCriticoEnCero {
  material: string
  descripcion: string
  /** Máquinas A que lo usaron, por nombre. */
  maquinas: string[]
  valor: number
}

/** Repuestos en cero que usaron máquinas críticas (A): más máquinas primero, luego más valor. */
export function repuestosCriticosEnCero(gasto: GastoPorMaquina, ih08: AnalisisIh08): RepuestoCriticoEnCero[] {
  const r = new Map<string, RepuestoCriticoEnCero>()
  for (const m of gasto.maquinas) {
    if (ih08.equipos.get(m.equipo)?.abc !== 'A') continue
    for (const x of m.materiales) {
      if (!x.enCero) continue
      const e = r.get(x.material) ?? { material: x.material, descripcion: x.descripcion, maquinas: [], valor: 0 }
      e.maquinas.push(m.nombre || m.equipo)
      e.valor += x.valor
      r.set(x.material, e)
    }
  }
  return [...r.values()].sort((x, y) => y.maquinas.length - x.maquinas.length || y.valor - x.valor || x.material.localeCompare(y.material))
}

export interface ParadasSinResolver {
  sinOrden: AvisoSap[]
  /** Su orden sigue abierta en el IW39. */
  ordenAbierta: AvisoSap[]
}

/** Avisos con «Parada» sin orden o con la orden abierta; los más antiguos primero. */
export function paradasSinResolver(avisos: readonly AvisoSap[], ordenes: ReadonlyMap<string, OrdenSap>): ParadasSinResolver {
  const antiguos = (x: AvisoSap, y: AvisoSap) => (x.fecha ?? '9').localeCompare(y.fecha ?? '9') || x.aviso.localeCompare(y.aviso)
  const conParada = avisos.filter((v) => v.parada)
  return {
    sinOrden: conParada.filter((v) => v.orden === '').sort(antiguos),
    ordenAbierta: conParada.filter((v) => v.orden !== '' && ordenes.get(v.orden)?.abierta === true).sort(antiguos),
  }
}

/** Parte del gasto con máquina que suman las `n` máquinas que más gastan (0 a 1); null sin gasto con máquina. */
export function concentracionTop(gasto: GastoPorMaquina, n: number): number | null {
  if (gasto.conMaquina <= 0) return null
  return gasto.maquinas.slice(0, n).reduce((s, m) => s + m.valor, 0) / gasto.conMaquina
}

export interface ConsumoClase {
  /** Clase de la orden en el IW39; '' si la orden no está en el IW39. */
  clase: string
  valor: number
}

export interface ConsumoPorClase {
  /** Todo el consumo a órdenes del MB51: base de los porcentajes. */
  total: number
  /** De mayor a menor valor. */
  clases: ConsumoClase[]
}

/** Consumo a órdenes (MB51) según la clase de la orden (IW39). null si el MB51 no tiene valores confiables. */
export function consumoPorClase(mb51: AnalisisMb51, iw39: AnalisisIw39): ConsumoPorClase | null {
  if (mb51.consumoOrdenes === null) return null
  const r = new Map<string, number>()
  for (const c of mb51.porOrden) {
    const clase = iw39.ordenes.get(c.orden)?.clase ?? ''
    r.set(clase, (r.get(clase) ?? 0) + c.valor)
  }
  return {
    total: mb51.consumoOrdenes,
    clases: [...r].map(([clase, valor]) => ({ clase, valor: redondea2(valor) })).sort((x, y) => y.valor - x.valor || x.clase.localeCompare(y.clase)),
  }
}

export interface ConsumoSinOrden {
  valor: number
  /** Todo el consumo del MB51. */
  total: number
  /** Materiales con consumo sin orden, de mayor a menor valor. */
  materiales: { material: string; descripcion: string; valor: number }[]
}

/** Consumo del MB51 que no se cargó a ninguna orden. null si el MB51 no tiene valores confiables. */
export function consumoSinOrden(mb51: AnalisisMb51): ConsumoSinOrden | null {
  if (mb51.consumo === null || mb51.consumoOrdenes === null) return null
  const materiales = mb51.materiales
    .map((m) => ({ material: m.material, descripcion: m.descripcion, valor: redondea2((m.valor ?? 0) - (m.valorOrdenes ?? 0)) }))
    .filter((m) => m.valor > 0)
    .sort((x, y) => y.valor - x.valor || x.material.localeCompare(y.material))
  return { valor: redondea2(mb51.consumo - mb51.consumoOrdenes), total: mb51.consumo, materiales }
}

export interface EquipoRepetido {
  equipo: string
  nombre: string
  ubicacion: string
  avisos: number
}

/** Equipos (el del aviso, sin subir a la máquina principal) con `minimo` o más avisos MC; más avisos primero. */
export function equiposConFallasRepetidas(avisos: readonly AvisoSap[], minimo: number): EquipoRepetido[] {
  const r = new Map<string, EquipoRepetido>()
  for (const v of avisos) {
    if (v.tipo !== 'MC' || v.equipo === '') continue
    const e = r.get(v.equipo) ?? { equipo: v.equipo, nombre: v.nombreEquipo, ubicacion: v.ubicacion, avisos: 0 }
    e.avisos++
    r.set(v.equipo, e)
  }
  return [...r.values()].filter((e) => e.avisos >= minimo).sort((x, y) => y.avisos - x.avisos || x.equipo.localeCompare(y.equipo))
}

export interface CumplimientoPreventiva {
  /** ZA31 con inicio en el período y fin extrema anterior a «datos al»: debían estar hechas. */
  vencidas: number
  /** Con notificación final y sin «no ejecutada». */
  ejecutadas: number
  /** Cerradas como no ejecutadas (NEJE). */
  noEjecutadas: number
}

export function cumplimientoPreventiva(ordenes: ReadonlyMap<string, OrdenSap>, p: Periodo): CumplimientoPreventiva {
  const r = { vencidas: 0, ejecutadas: 0, noEjecutadas: 0 }
  for (const o of ordenes.values()) {
    if (o.clase !== CLASE_PREVENTIVA || !enPeriodo(o.inicio, p) || o.fin === null || o.fin >= p.hasta) continue
    r.vencidas++
    if (o.noEjecutada) r.noEjecutadas++
    else if (o.notificada) r.ejecutadas++
  }
  return r
}

export interface AtrasadasMaquina {
  /** Máquina principal. */
  equipo: string
  nombre: string
  ubicacion: string
  atrasadas: number
}

/** Preventivas (ZA31) atrasadas por máquina principal crítica (A); más atrasadas primero. */
export function preventivasAtrasadasCriticas(atrasadas: readonly OrdenAtrasada[], ih08: AnalisisIh08): AtrasadasMaquina[] {
  const r = new Map<string, AtrasadasMaquina>()
  for (const o of atrasadas) {
    if (o.clase !== CLASE_PREVENTIVA || o.equipo === '') continue
    const k = maquinaPrincipal(ih08, o.equipo)
    const maestra = ih08.equipos.get(k)
    if (maestra?.abc !== 'A') continue
    const m = r.get(k) ?? { equipo: k, nombre: maestra.nombre, ubicacion: maestra.ubicacion, atrasadas: 0 }
    m.atrasadas++
    r.set(k, m)
  }
  return [...r.values()].sort((x, y) => y.atrasadas - x.atrasadas || x.equipo.localeCompare(y.equipo))
}

/** Avisos con «Parada» y cuántos traen una «Duración parada» mayor que 0. */
export function registroDuracionParada(avisos: readonly AvisoSap[]): { conParada: number; conDuracion: number } {
  let conParada = 0
  let conDuracion = 0
  for (const v of avisos) {
    if (!v.parada) continue
    conParada++
    if ((v.duracionParada ?? 0) > 0) conDuracion++
  }
  return { conParada, conDuracion }
}
