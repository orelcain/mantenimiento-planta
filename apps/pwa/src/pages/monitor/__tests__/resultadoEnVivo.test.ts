import { describe, expect, it } from 'vitest'
import { resultadoEnVivo } from '../resultadoEnVivo'

describe('resultadoEnVivo · turno en curso (07-12)', () => {
  it('muestra la proyección al cierre y no lo hecho menos la meta completa', () => {
    const r = resultadoEnVivo({ proyeccion: 15864.4, meta: 15000, detenida: false, aHora: 271 })
    expect(r).toMatchObject({ n: '15.864', u: 'pz al cierre', contraMeta: '864 adelante de la meta 15.000', aEstaHora: 'a esta hora 271 adelante', dif: 864 })
  })
  it('bajo la meta dice «atrás»', () => {
    expect(resultadoEnVivo({ proyeccion: 14000, meta: 15000, detenida: false, aHora: null })).toMatchObject({ contraMeta: '1.000 atrás de la meta 15.000', aEstaHora: null })
  })
  it('con la línea detenida la proyección queda en pausa, como en el gráfico', () => {
    expect(resultadoEnVivo({ proyeccion: 15864, meta: 15000, detenida: true, aHora: -5 })).toMatchObject({ n: 'en pausa', contraMeta: 'Meta 15.000', dif: null })
  })
  it('sin proyección no inventa', () => {
    expect(resultadoEnVivo({ proyeccion: null, meta: 15000, detenida: false, aHora: 1 })).toBeNull()
  })
})
