import { describe, it, expect } from 'vitest'
import { SPECIAL_MODULES, maquinaDeModulo, agruparModulosPorMaquina } from '../learningSpecialModules'
import { LEARNING_MACHINES } from '../learningMachines'

const SLUGS = LEARNING_MACHINES.map(m => m.slug)

describe('maquinaDeModulo', () => {
  it('usa la máquina declarada', () => {
    expect(maquinaDeModulo({ maquina: 'grader', href: '/aprendizaje/hmi-grader' }, SLUGS)).toBe('grader')
  })
  it('deduce la máquina desde la ruta (taller de la Baader 142 sin campo maquina)', () => {
    expect(maquinaDeModulo({ href: '/aprendizaje/baader-142/taller' }, SLUGS)).toBe('baader-142')
  })
  it('sin máquina ni ruta de máquina es general', () => {
    expect(maquinaDeModulo({ href: '/aprendizaje/variadores' }, SLUGS)).toBeUndefined()
  })
})

describe('agruparModulosPorMaquina', () => {
  it('toda máquina declarada existe en el catálogo', () => {
    for (const m of SPECIAL_MODULES) if (m.maquina) expect(SLUGS).toContain(m.maquina)
  })
  it('la Baader 142 junta sus 5 recursos y lo transversal queda general', () => {
    const { porMaquina, generales } = agruparModulosPorMaquina(SPECIAL_MODULES, SLUGS)
    expect(porMaquina['baader-142']?.map(m => m.id)).toEqual(['hmi-knuro', 'perilla-5', 'tarjeta-a3c', 'taller-baader-142', 'taller-excavador-a'])
    expect(generales.map(m => m.id)).toEqual(['hmi-bombeo-s2', 'variadores', 'planos'])
  })
  it('todo recurso tiene tipo', () => {
    for (const m of SPECIAL_MODULES) expect(m.tipo).toBeTruthy()
  })
})
