/** Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { lineaDeVida } from './lineaDeVida'

const mov = (fecha: string, cantidad: number, clase = '261', orden = '') => ({ fecha, cantidad, clase, orden })
const clase = (o: string) => ({ o1: 'ZA31', o2: 'ZA30' })[o]

describe('lineaDeVida', () => {
  it('reconstruye el stock hacia atrás desde el de hoy', () => {
    const v = lineaDeVida([mov('2030-02-01', 5, '101'), mov('2030-03-01', -2, '261', 'o1'), mov('2030-04-01', -3, '261', 'o2')], 0, clase)
    expect(v.inicial).toBe(0)
    expect(v.puntos.map((p) => [p.fecha, p.cantidad, p.stock, p.claseOrden])).toEqual([
      ['2030-02-01', 5, 5, ''], ['2030-03-01', -2, 3, 'ZA31'], ['2030-04-01', -3, 0, 'ZA30'],
    ])
    expect(v).toMatchObject({ entradas: 5, salidas: 5, enCeroDesde: '2030-04-01' })
  })

  it('con stock hoy no está en cero; el stock inicial puede venir de antes del período', () => {
    const v = lineaDeVida([mov('2030-03-01', -1, '261', 'o1')], 4, clase)
    expect(v).toMatchObject({ inicial: 5, enCeroDesde: null })
  })

  it('un traspaso que se anula el mismo día no se dibuja; una salida y su devolución del mismo día se netean', () => {
    const v = lineaDeVida([mov('2030-03-01', -2, '311'), mov('2030-03-01', 2, '311'), mov('2030-03-02', -3, '261', 'o1'), mov('2030-03-02', 1, '261', 'o1')], 0, clase)
    expect(v.puntos.map((p) => [p.fecha, p.cantidad])).toEqual([['2030-03-02', -2]])
    expect(v.inicial).toBe(2)
  })

  it('si vuelve a entrar, el tramo en cero se corta', () => {
    const v = lineaDeVida([mov('2030-01-02', -1, '261', 'o1'), mov('2030-02-01', 1, '101')], 1, clase)
    expect(v.enCeroDesde).toBeNull()
    expect(v.puntos.map((p) => p.stock)).toEqual([0, 1])
  })
})
