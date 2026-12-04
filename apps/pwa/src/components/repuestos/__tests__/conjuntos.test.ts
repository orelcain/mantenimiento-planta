import { describe, expect, it } from 'vitest'
import { mapaDePartes, relacionConjunto, type FilaBom } from '../conjuntos'

const fila = (rowKey: string, codigoFabricante: string, codigoSAP = '', partes?: string[]): FilaBom =>
  ({ rowKey, codigoFabricante, codigoSAP, textoBreve: rowKey, partes })

describe('relacionConjunto', () => {
  const filas = [
    fila('c80', '1422001022'), fila('c100', '1422001024'), fila('bloqueo', '1422001038'),
    fila('tornillo', '30810612', '3300012209'), fila('pusher', 'K-100', '3300099999', ['K-101', '3300088888']),
    fila('eje', 'K-101'), fila('resorte', 'K-102', '3300088888'),
  ]
  const mapa = mapaDePartes(filas)
  const keys = (xs: FilaBom[]) => xs.map((x) => x.rowKey).sort()

  it('una parte del prisma conoce su conjunto (registro 3D)', () => {
    expect(keys(relacionConjunto(filas[2]!, filas, mapa).conjuntos)).toEqual(['c80'])
  })

  it('una parte compartida está en varios conjuntos', () => {
    expect(keys(relacionConjunto(filas[3]!, filas, mapa).conjuntos)).toEqual(['c100', 'c80'])
  })

  it('un conjunto lista sus partes cargadas', () => {
    expect(keys(relacionConjunto(filas[0]!, filas, mapa).partes)).toEqual(['bloqueo', 'tornillo'])
  })

  it('el campo `partes` de Firestore funciona por fabricante o SAP', () => {
    expect(keys(relacionConjunto(filas[4]!, filas, mapa).partes)).toEqual(['eje', 'resorte'])
    expect(keys(relacionConjunto(filas[6]!, filas, mapa).conjuntos)).toEqual(['pusher'])
  })
})
