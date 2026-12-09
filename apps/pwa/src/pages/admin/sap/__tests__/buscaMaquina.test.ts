/** Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { filtraMaquinas } from '../buscaMaquina'

const ops = [
  { equipo: '11', nombre: 'MÁQUINA UNO', area: 'Norte', valor: 5 },
  { equipo: '22', nombre: 'MÁQUINA DOS', area: 'Sur', valor: 9 },
  { equipo: '33', nombre: 'BOMBA TRES', area: 'Norte', valor: 1 },
]

describe('filtraMaquinas', () => {
  it('sin texto da las de más gasto, con tope', () => {
    expect(filtraMaquinas(ops, '', 2).map((o) => o.equipo)).toEqual(['22', '11'])
  })
  it('todas las palabras, sin tildes ni mayúsculas, en nombre, área o código', () => {
    expect(filtraMaquinas(ops, 'maquina norte').map((o) => o.equipo)).toEqual(['11'])
    expect(filtraMaquinas(ops, '33').map((o) => o.equipo)).toEqual(['33'])
    expect(filtraMaquinas(ops, 'nada')).toEqual([])
  })
})
