import { describe, it, expect } from 'vitest'
import { modelo3dDe, normalizarParte, PRISMA_B142 } from '../modelos3d'

describe('normalizarParte', () => {
  it('quita espacios, puntos y guiones', () => {
    expect(normalizarParte('1422 001 011')).toBe('1422001011')
    expect(normalizarParte('1422.001-011')).toBe('1422001011')
    expect(normalizarParte(null)).toBe('')
  })
})

describe('modelo3dDe (prisma BAADER 142, catálogo 499 fig. 139-141)', () => {
  it('un conjunto montado abre su variante sin resaltar', () => {
    const e = modelo3dDe('1422001022')
    expect(e?.modelo).toBe(PRISMA_B142)
    expect(e?.variantes.map(v => v.id)).toEqual(['80'])
    expect(e?.resaltar).toBeNull()
  })
  it('el cuerpo de cada ángulo abre su variante con la pos. 1 resaltada', () => {
    expect(modelo3dDe('1422001011')?.variantes.map(v => v.id)).toEqual(['40'])
    expect(modelo3dDe('1422 001 014')?.variantes.map(v => v.id)).toEqual(['100'])
    expect(modelo3dDe('1422001012')?.resaltar).toBe(1)
  })
  it('perno y bloqueo distinguen el de 100° del de 40/80°', () => {
    expect(modelo3dDe('1422001037')?.variantes.map(v => v.id)).toEqual(['40', '80'])
    expect(modelo3dDe('1422001032')?.variantes.map(v => v.id)).toEqual(['100'])
    expect(modelo3dDe('1422001030')?.resaltar).toBe(3)
  })
  it('las piezas comunes ofrecen los tres ángulos', () => {
    const e = modelo3dDe('73121001')
    expect(e?.variantes.map(v => v.id)).toEqual(['40', '80', '100'])
    expect(e?.resaltar).toBe(6)
  })
  it('sin número o con un número ajeno no hay modelo', () => {
    expect(modelo3dDe('', '')).toBeNull()
    expect(modelo3dDe('1422001001', '3300058584')).toBeNull() // prisma antiguo (catálogo 2006), otro diseño
  })
})
