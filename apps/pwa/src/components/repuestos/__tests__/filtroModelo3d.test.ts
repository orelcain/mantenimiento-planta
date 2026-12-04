import { describe, expect, it } from 'vitest'
import { clavesConModelo3d, ocultoPorFocoSap } from '../filtroModelo3d'

describe('clavesConModelo3d', () => {
  it('reconoce pieza y conjunto por nº de fabricante, con o sin espacios y puntos', () => {
    const s = clavesConModelo3d([
      { rowKey: 'pieza', codigoFabricante: '1422001011' },
      { rowKey: 'conEspacios', codigoFabricante: '1422 001 011' },
      { rowKey: 'conPuntos', codigoFabricante: '1422.001.037', codigoSAP: '' },
      { rowKey: 'conjunto', codigoFabricante: '1422001021' },
      { rowKey: 'otra', codigoFabricante: '999999', codigoSAP: '3300000000' },
      { rowKey: 'sinCodigos' },
    ])
    expect([...s].sort()).toEqual(['conEspacios', 'conPuntos', 'conjunto', 'pieza'])
  })
})

describe('ocultoPorFocoSap', () => {
  const despiece = { rowKey: 'x', codigoSAP: '' }

  it('con el filtro 3D puesto no se oculta el despiece sin SAP', () => {
    expect(ocultoPorFocoSap(despiece, true, true)).toBe(false)
  })

  it('sin foco SAP tampoco', () => {
    expect(ocultoPorFocoSap(despiece, false, false)).toBe(false)
  })
})
