/** Análisis PURO del reporte IH08 (equipos): qué equipo cuelga de cuál. Sin Firestore ni React. */
import { celda, indice } from './analisisMb52'

export interface EquipoSap {
  nombre: string
  ubicacion: string
  /** '' si no cuelga de otro. */
  superior: string
}

export interface AnalisisIh08 {
  equipos: ReadonlyMap<string, EquipoSap>
}

export type ResultadoIh08 = { ok: true; analisis: AnalisisIh08 } | { ok: false; faltan: string[] }

export function analizaIh08(columnas: readonly string[], filas: readonly string[][]): ResultadoIh08 {
  const iEquipo = indice(columnas, ['equipo'])
  const iSuperior = indice(columnas, ['equipo superior', 'equipo superior.'])
  const faltan = [...(iEquipo === -1 ? ['Equipo'] : []), ...(iSuperior === -1 ? ['Equipo superior'] : [])]
  if (faltan.length > 0) return { ok: false, faltan }
  const iNombre = indice(columnas, ['descripcion', 'denominacion'])
  const iUbicacion = indice(columnas, ['ubicac.tecnica', 'ubicacion tecnica'])

  const equipos = new Map<string, EquipoSap>()
  for (const fila of filas) {
    const equipo = celda(fila, iEquipo)
    if (equipo === '' || equipos.has(equipo)) continue
    equipos.set(equipo, {
      nombre: celda(fila, iNombre),
      ubicacion: celda(fila, iUbicacion),
      superior: celda(fila, iSuperior),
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
