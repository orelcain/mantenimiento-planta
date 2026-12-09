/** Pruebas del cruce MB52 × MB51. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaMb51 } from './analisisMb51'
import { analizaMb52 } from './analisisMb52'
import { cruzaStockConsumo, DIAS_SALIDA_PRIORITARIO } from './cruceStockConsumo'

const COL52 = ['Material', 'Descripción del material', 'Libre utilización', 'Valor libre util.', 'Moneda', 'Tipo de material']
const COL51 = ['Material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Impte.mon.local', 'Moneda', 'Orden']

const stock = (material: string, libre: string, valor: string, tipo = 'ZREP') => [material, `PIEZA ${material}`, libre, valor, 'USD', tipo]
const mov = (material: string, clase: string, dia: number, cantidad: string) => [
  material, clase, `2030-03-${String(dia).padStart(2, '0')}`, cantidad, cantidad, 'USD', '',
]
/** `n` salidas en días distintos. */
const salidas = (material: string, n: number) => Array.from({ length: n }, (_, i) => mov(material, '261', i + 1, '-1'))

function cruza(s: string[][], m: string[][], col52 = COL52) {
  const a = analizaMb52(col52, s)
  const b = analizaMb51(COL51, m)
  if (!a.ok || !b.ok) throw new Error('columnas')
  return cruzaStockConsumo(a.analisis, b.analisis)
}

describe('cruzaStockConsumo · en cero con consumo', () => {
  it('marca prioritario desde el umbral de días y ordena por días con salida', () => {
    const c = cruza(
      [stock('A', '0', '0'), stock('B', '0', '0'), stock('C', '0', '0')],
      [...salidas('A', DIAS_SALIDA_PRIORITARIO - 1), ...salidas('B', DIAS_SALIDA_PRIORITARIO)],
    )
    expect(c.zrepEnCero).toBe(3)
    expect(c.enCeroConConsumo.map((m) => [m.material, m.prioritario])).toEqual([['B', true], ['A', false]])
    expect(c.prioritarios).toBe(1)
  })

  it('una salida devuelta por completo no cuenta', () => {
    const c = cruza([stock('A', '0', '0')], [...salidas('A', 3), mov('A', '262', 9, '3')])
    expect(c.enCeroConConsumo).toEqual([])
  })

  it('ignora lo que tiene stock y lo que no es ZREP', () => {
    const c = cruza([stock('A', '1', '5'), stock('B', '0', '0', 'ZIND')], [...salidas('A', 5), ...salidas('B', 5)])
    expect(c.zrepEnCero).toBe(0)
    expect(c.enCeroConConsumo).toEqual([])
  })
})

describe('cruzaStockConsumo · con stock sin movimiento', () => {
  it('solo ZREP con stock y sin ninguna fila en MB51, ni compra ni traspaso', () => {
    const c = cruza(
      [stock('A', '1', '10'), stock('B', '2', '20'), stock('C', '1', '40'), stock('D', '1', '80', 'ZIND'), stock('E', '3', '160'), stock('F', '0', '0')],
      [mov('B', '101', 5, '2'), mov('C', '309', 6, '1')],
    )
    expect(c.sinMovimiento.map((m) => m.material)).toEqual(['E', 'A'])
    expect(c.valorSinMovimiento).toBe(170)
    expect(c.desde).toBe('2030-03-05')
  })

  it('sin valor en el MB52, el valor es null', () => {
    const c = cruza([['A', 'PIEZA', '1', 'USD', 'ZREP']], [mov('B', '101', 5, '2')], COL52.filter((x) => x !== 'Valor libre util.'))
    expect(c.sinMovimiento).toHaveLength(1)
    expect(c.valorSinMovimiento).toBeNull()
  })
})
