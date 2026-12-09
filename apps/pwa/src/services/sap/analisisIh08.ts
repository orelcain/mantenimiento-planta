/**
 * Análisis PURO del reporte IH08 (equipos): qué equipo cuelga de cuál, su criticidad y, cruzado con el IW29 y el
 * IW39, cuántos avisos y preventivas tiene cada máquina. Sin Firestore ni React.
 *
 * Reglas:
 * - Máquina = equipo que no cuelga de otro del archivo. Sus cifras suman la máquina y todos sus componentes.
 * - Preventiva = orden ZA31 con inicio extremo en el período (la misma regla que IW39 Órdenes).
 * - «Para revisar»: equipo montado en otro que no está en el archivo, sin ubicación técnica o no activo.
 */
import type { AvisoSap } from './analisisIw29'
import { CLASE_PREVENTIVA, type OrdenSap } from './analisisIw39'
import { celda, indice } from './analisisMb52'
import { enPeriodo, type Periodo } from './periodoSap'

export type Abc = 'A' | 'B' | 'C' | ''

export interface EquipoSap {
  nombre: string
  ubicacion: string
  /** '' si no cuelga de otro. */
  superior: string
  abc: Abc
  status: string
  anio: string
  fabricante: string
  /** Nombre del último nivel de la ubicación («EVISCERADO»). */
  nombreUbicacion: string
}

export interface AnalisisIh08 {
  equipos: ReadonlyMap<string, EquipoSap>
}

export type ResultadoIh08 = { ok: true; analisis: AnalisisIh08 } | { ok: false; faltan: string[] }

const abcDe = (t: string): Abc => (t === 'A' || t === 'B' || t === 'C' ? t : '')

export function analizaIh08(columnas: readonly string[], filas: readonly string[][]): ResultadoIh08 {
  const iEquipo = indice(columnas, ['equipo'])
  const iSuperior = indice(columnas, ['equipo superior', 'equipo superior.'])
  const faltan = [...(iEquipo === -1 ? ['Equipo'] : []), ...(iSuperior === -1 ? ['Equipo superior'] : [])]
  if (faltan.length > 0) return { ok: false, faltan }
  const iNombre = indice(columnas, ['descripcion', 'denominacion'])
  const iUbicacion = indice(columnas, ['ubicac.tecnica', 'ubicacion tecnica'])
  const iNombreUbicacion = indice(columnas, ['descripcion (2)', 'denominacion (2)'])
  const iAbc = indice(columnas, ['indicador abc'])
  const iStatus = indice(columnas, ['status sistema', 'status del sistema'])
  const iAnio = indice(columnas, ['ano construc.', 'ano de construccion'])
  const iFabricante = indice(columnas, ['fabricante'])

  const equipos = new Map<string, EquipoSap>()
  for (const fila of filas) {
    const equipo = celda(fila, iEquipo)
    if (equipo === '' || equipos.has(equipo)) continue
    equipos.set(equipo, {
      nombre: celda(fila, iNombre),
      ubicacion: celda(fila, iUbicacion),
      superior: celda(fila, iSuperior),
      abc: abcDe(celda(fila, iAbc).toUpperCase()),
      status: celda(fila, iStatus),
      anio: celda(fila, iAnio),
      fabricante: celda(fila, iFabricante),
      nombreUbicacion: celda(fila, iNombreUbicacion),
    })
  }
  return { ok: true, analisis: { equipos } }
}

/**
 * Máquina principal: sube por «Equipo superior» hasta el último que esté en el archivo.
 * En un ciclo se queda con el código menor del ciclo, para que todos sus equipos den la misma máquina.
 */
export function maquinaPrincipal(a: AnalisisIh08, equipo: string): string {
  const camino = [equipo]
  let actual = equipo
  for (;;) {
    const superior = a.equipos.get(actual)?.superior ?? ''
    if (!a.equipos.has(superior)) return actual
    const repetido = camino.indexOf(superior)
    if (repetido !== -1) return camino.slice(repetido).sort()[0] ?? actual
    camino.push(superior)
    actual = superior
  }
}

export interface CifrasEquipo {
  avisos: number
  paradas: number
  /** null si el IW39 no se leyó. */
  preventivas: number | null
}

export interface MaquinaSap extends CifrasEquipo {
  equipo: string
  nombre: string
  ubicacion: string
  abc: Abc
  /** Equipos que suma, incluida la máquina. */
  equipos: number
}

export interface EquipoArbol extends CifrasEquipo {
  equipo: string
  nombre: string
  abc: Abc
  /** 0 = la máquina. */
  nivel: number
}

export interface EquipoRevisar {
  equipo: string
  nombre: string
  motivos: string[]
}

export interface ResumenEquipos {
  equipos: number
  porAbc: Record<'A' | 'B' | 'C' | 'sin', number>
  /** Críticas primero; dentro, más avisos y más paradas. */
  maquinas: MaquinaSap[]
  /** Máquinas A sin ninguna preventiva en el año (ni en sus componentes); null si el IW39 no se leyó. */
  criticasSinPreventiva: MaquinaSap[] | null
  revisar: EquipoRevisar[]
  /** Componentes de una máquina en orden de árbol, con sus propias cifras. */
  arbol: (maquina: string) => EquipoArbol[]
}

const RANGO_ABC: Record<Abc, number> = { A: 0, B: 1, C: 2, '': 3 }

export function resumeEquipos(
  a: AnalisisIh08,
  avisos: readonly AvisoSap[] | null,
  ordenes: ReadonlyMap<string, OrdenSap> | null,
  periodo: Periodo,
): ResumenEquipos {
  const propias = new Map<string, CifrasEquipo>()
  const de = (equipo: string) => {
    let c = propias.get(equipo)
    if (!c) {
      c = { avisos: 0, paradas: 0, preventivas: ordenes ? 0 : null }
      propias.set(equipo, c)
    }
    return c
  }
  for (const v of avisos ?? []) {
    if (!a.equipos.has(v.equipo)) continue
    const c = de(v.equipo)
    c.avisos++
    if (v.parada) c.paradas++
  }
  for (const o of ordenes?.values() ?? []) {
    if (o.clase !== CLASE_PREVENTIVA || !enPeriodo(o.inicio, periodo) || !a.equipos.has(o.equipo)) continue
    const c = de(o.equipo)
    c.preventivas = (c.preventivas ?? 0) + 1
  }

  const hijos = new Map<string, string[]>()
  const maquinas = new Map<string, MaquinaSap>()
  const porAbc = { A: 0, B: 0, C: 0, sin: 0 }
  const revisar: EquipoRevisar[] = []
  for (const [equipo, e] of a.equipos) {
    if (a.equipos.has(e.superior)) hijos.set(e.superior, [...(hijos.get(e.superior) ?? []), equipo])
    const motivos = [
      ...(e.superior !== '' && !a.equipos.has(e.superior) ? ['Montado en un equipo que no está en el archivo'] : []),
      ...(e.ubicacion === '' ? ['Sin ubicación técnica'] : []),
      ...(/\bDISP\b|\bINAC\b/.test(e.status.toUpperCase()) ? ['Disponible, no activo'] : []),
    ]
    if (motivos.length > 0) revisar.push({ equipo, nombre: e.nombre, motivos })

    const clave = maquinaPrincipal(a, equipo)
    let m = maquinas.get(clave)
    if (!m) {
      const p = a.equipos.get(clave)
      m = { equipo: clave, nombre: p?.nombre ?? '', ubicacion: p?.ubicacion ?? '', abc: p?.abc ?? '', equipos: 0, avisos: 0, paradas: 0, preventivas: ordenes ? 0 : null }
      maquinas.set(clave, m)
      porAbc[m.abc === '' ? 'sin' : m.abc]++
    }
    m.equipos++
    const c = propias.get(equipo)
    if (c) {
      m.avisos += c.avisos
      m.paradas += c.paradas
      if (m.preventivas !== null) m.preventivas += c.preventivas ?? 0
    }
  }

  const lista = [...maquinas.values()].sort(
    (x, y) => RANGO_ABC[x.abc] - RANGO_ABC[y.abc] || y.avisos - x.avisos || y.paradas - x.paradas || x.equipo.localeCompare(y.equipo),
  )
  const arbol = (maquina: string): EquipoArbol[] => {
    const salida: EquipoArbol[] = []
    const vistos = new Set<string>()
    const recorre = (equipo: string, nivel: number) => {
      const e = a.equipos.get(equipo)
      if (!e || vistos.has(equipo)) return
      vistos.add(equipo)
      const c = propias.get(equipo) ?? { avisos: 0, paradas: 0, preventivas: ordenes ? 0 : null }
      salida.push({ equipo, nombre: e.nombre, abc: e.abc, nivel, ...c })
      for (const h of [...(hijos.get(equipo) ?? [])].sort()) recorre(h, nivel + 1)
    }
    recorre(maquina, 0)
    return salida
  }

  return {
    equipos: a.equipos.size,
    porAbc,
    maquinas: lista,
    criticasSinPreventiva: ordenes ? lista.filter((m) => m.abc === 'A' && m.preventivas === 0) : null,
    revisar: revisar.sort((x, y) => x.equipo.localeCompare(y.equipo)),
    arbol,
  }
}
