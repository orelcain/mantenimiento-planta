import { describe, expect, it } from 'vitest'
import { altoQueCabe } from '../unaPantalla'
import { disenar } from '../ejeTurno'

describe('una pantalla de PC', () => {
  it('el acumulado toma lo que sobra y no baja de 80 ni pasa de 290', () => {
    expect(altoQueCabe(80, 960, 932)).toBe(100)
    expect(altoQueCabe(100, 960, 1200)).toBe(80)
    expect(altoQueCabe(100, 1400, 900)).toBe(290)
  })
  it('el gráfico suma justo lo que crece el acumulado', () => {
    const alto = (a: number) => disenar(1760, 'grande', 3, true, true, true, a).alto
    expect(alto(130) - alto(80)).toBe(50)
    expect(alto(80)).toBeLessThan(disenar(1760, 'grande', 3, true, true, true).alto)
  })
})
