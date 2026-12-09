/** Preguntas PURAS que cruzan los reportes SAP (en el período de `periodoSap`). Sin Firestore ni React. */
import type { AnalisisIh08 } from './analisisIh08'
import { maquinaPrincipal } from './analisisIh08'
import type { AvisoSap } from './analisisIw29'
import { CLASE_CORRECTIVA, type OrdenSap } from './analisisIw39'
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
