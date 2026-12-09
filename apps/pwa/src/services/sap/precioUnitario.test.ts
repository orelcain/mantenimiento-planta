import { describe, expect, it } from 'vitest'
import { precioUnitario } from './precioUnitario'

describe('precioUnitario', () => {
  it('divide el valor por la cantidad', () => {
    expect(precioUnitario(125, 5)).toBe(25)
    expect(precioUnitario(1, 3)).toBeCloseTo(0.3333, 4)
  })

  it('sin cantidad o con cantidad 0 no hay precio', () => {
    expect(precioUnitario(100, 0)).toBeNull()
    expect(precioUnitario(100, null)).toBeNull()
    expect(precioUnitario(100, undefined)).toBeNull()
  })

  it('sin valor no hay precio', () => {
    expect(precioUnitario(null, 4)).toBeNull()
    expect(precioUnitario(undefined, 4)).toBeNull()
    expect(precioUnitario(Number.NaN, 4)).toBeNull()
  })

  it('valor 0 con stock da precio 0, sin -0', () => {
    expect(precioUnitario(0, 7)).toBe(0)
    expect(Object.is(precioUnitario(0, -7), 0)).toBe(true)
  })

  it('devolución neta (los dos negativos) da precio positivo', () => {
    expect(precioUnitario(-40, -4)).toBe(10)
  })

  it('signos opuestos no son un precio', () => {
    expect(precioUnitario(-40, 4)).toBeNull()
    expect(precioUnitario(40, -4)).toBeNull()
  })

  it('cantidad infinita no da precio', () => {
    expect(precioUnitario(10, Number.POSITIVE_INFINITY)).toBeNull()
  })
})
