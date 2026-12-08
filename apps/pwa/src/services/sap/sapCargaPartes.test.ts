/**
 * Prueba de la reconstrucción de filas desde partes: exige todas las partes y todas las filas.
 * Datos INVENTADOS.
 */
import { describe, expect, it } from 'vitest'
import { filasDesdePartes, MENSAJE_CARGA_INCOMPLETA } from './sapCarga'

const filasDemo = [
  ['0001', 'PIEZA DE PRUEBA A', '5'],
  ['0002', 'PIEZA DE PRUEBA B', '0'],
  ['0003', 'PIEZA DE PRUEBA C', '7'],
]

/** Dos partes: [fila 1-2] y [fila 3]. Como en Firestore: `json` es el JSON de un trozo de filas. */
const parteA = { n: 0, json: JSON.stringify(filasDemo.slice(0, 2)) }
const parteB = { n: 1, json: JSON.stringify(filasDemo.slice(2)) }
const cargaDemo = { totalPartes: 2, totalFilas: 3 }

describe('filasDesdePartes', () => {
  it('reconstruye las filas en el orden de las partes, aunque lleguen desordenadas', () => {
    expect(filasDesdePartes(cargaDemo, [parteB, parteA])).toEqual(filasDemo)
  })

  it('una parte que falta lanza «La carga está incompleta…»', () => {
    expect(() => filasDesdePartes(cargaDemo, [parteA])).toThrow(MENSAJE_CARGA_INCOMPLETA)
  })

  it('un número de filas que no cuadra con totalFilas lanza error', () => {
    expect(() => filasDesdePartes({ totalPartes: 2, totalFilas: 4 }, [parteA, parteB])).toThrow(/incompleta/)
  })

  it('un hueco en los números de parte lanza error', () => {
    const conHueco = [parteA, { n: 5, json: parteB.json }]
    expect(() => filasDesdePartes(cargaDemo, conHueco)).toThrow(/incompleta/)
  })

  it('un JSON roto lanza error y no devuelve filas a medias', () => {
    expect(() => filasDesdePartes({ totalPartes: 1, totalFilas: 1 }, [{ n: 0, json: '[[' }])).toThrow(/incompleta/)
  })
})
