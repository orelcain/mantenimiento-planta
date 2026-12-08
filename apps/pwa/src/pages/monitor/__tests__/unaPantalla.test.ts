import { describe, expect, it } from 'vitest'
import { altoQueCabe, modoDePantalla, type Ventana } from '../unaPantalla'
import { disenar } from '../ejeTurno'
import { columnasGates, esAnchoPc } from '../gatesCanvas'

const pc = (ancho: number, alto: number, x: Partial<Ventana> = {}) => {
  const m = modoDePantalla({ ancho, alto, puntero: true, tarjetas: true, gates: true, ...x })
  return m.alcance + (m.apretado ? ' apretado' : '')
}

describe('el modo según la ventana', () => {
  it.each([
    [1280, 800, 'todo apretado'],
    [1440, 765, 'todo apretado'],
    [1536, 730, 'todo apretado'],
    [1600, 765, 'todo apretado'],
    [1680, 915, 'todo'],
    [1707, 930, 'todo'],
    [1920, 945, 'todo'],
    [1920, 1065, 'todo'],
    [2560, 1305, 'todo'],
    [1024, 768, 'primera apretado'],
    [1280, 585, 'primera apretado'],
    [1366, 635, 'primera apretado'],
    [768, 1024, 'normal'],
    [375, 812, 'normal'],
    [1080, 1920, 'normal'],
  ])('%i × %i → %s', (ancho, alto, modo) => expect(pc(ancho, alto)).toBe(modo))

  it('los bordes', () => {
    expect([pc(1280, 725), pc(1280, 724), pc(1279, 800)]).toEqual(['todo apretado', 'primera apretado', 'primera'])
    expect([pc(1920, 900), pc(1920, 899)]).toEqual(['todo', 'todo apretado'])
    expect([pc(1024, 700), pc(1023, 700)]).toEqual(['primera apretado', 'normal'])
    expect([pc(1920, 1500), pc(1920, 1501)]).toEqual(['todo', 'normal'])
  })
  it('una tableta (dedo) queda como siempre; una pantalla táctil grande, no', () => {
    expect(pc(1180, 820, { puntero: false })).toBe('normal')
    expect(pc(1366, 1024, { puntero: false })).toBe('normal')
    expect(pc(1920, 1065, { puntero: false })).toBe('todo')
  })
  it('sin gates cierra con «Ritmo en vivo»; sin las cuatro tarjetas no cambia nada', () => {
    expect(pc(1707, 930, { gates: false })).toBe('primera')
    expect(pc(1707, 930, { tarjetas: false })).toBe('normal')
  })
  it('la banda de parada aprieta, pero no manda las gates a otra pantalla', () => {
    expect(pc(1707, 930, { banda: true })).toBe('todo apretado')
    expect(pc(1536, 730, { banda: true })).toBe('todo apretado')
  })
})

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
  it('apretado es más bajo y no toca el gráfico de siempre', () => {
    const d = (a: number | null, ap: boolean) => disenar(1100, 'medio', 3, true, true, true, a, ap).alto
    expect(d(80, true)).toBeLessThan(d(80, false))
    expect(d(null, true)).toBe(d(null, false))
  })
  it('a 1280 las 12 gates llevan rótulos completos, sin salirse', () => {
    expect([esAnchoPc(700, true), esAnchoPc(700)]).toEqual([true, false])
    const c = columnasGates(700, true).slice(1)
    expect(c[11]!.cx + c[11]!.w / 2).toBeCloseTo(700)
    expect(c[0]!.w).toBeGreaterThan(44)
  })
})
