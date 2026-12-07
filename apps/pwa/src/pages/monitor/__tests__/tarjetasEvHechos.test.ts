import { describe, expect, it } from 'vitest'
import { avanceDelTurno, quedanTxt, ritmoNecesario } from '../tarjetasEvHechos'

const T0 = Date.parse('2026-12-07T00:10:00.000Z')
const MIN = 60_000
describe('ritmoNecesario', () => {
  it('lo que falta entre los minutos que quedan', () => {
    expect(ritmoNecesario(15000, 5334, T0 + 126 * MIN, T0 + 425 * MIN)).toBeCloseTo(9666 / 299)
  })
  it('meta cumplida = 0; sin meta o sin tiempo = null', () => {
    expect(ritmoNecesario(100, 120, T0, T0 + MIN * 10)).toBe(0)
    expect(ritmoNecesario(null, 5, T0, T0 + MIN)).toBeNull()
    expect(ritmoNecesario(100, 5, T0, T0 + 30_000)).toBeNull()
  })
})

describe('avanceDelTurno', () => {
  it('36 % de la meta en el 30 % del turno (07-12, 02:16)', () => {
    expect(avanceDelTurno(15000, 5334, T0, T0 + 126 * MIN, T0 + 425 * MIN)).toEqual({ metaPct: 36, turnoPct: 30 })
  })
  it('acota el turno a 100 % y devuelve null sin meta', () => {
    expect(avanceDelTurno(100, 50, T0, T0 + 999 * MIN, T0 + 10 * MIN)?.turnoPct).toBe(100)
    expect(avanceDelTurno(null, 50, T0, T0, T0 + MIN)).toBeNull()
  })
})

describe('quedanTxt', () => {
  it('horas y minutos, solo minutos, o null al cierre', () => {
    expect(quedanTxt(T0 + 126 * MIN, T0 + 425 * MIN)).toBe('4 h 59')
    expect(quedanTxt(T0, T0 + 65 * MIN)).toBe('1 h 05')
    expect(quedanTxt(T0, T0 + 37 * MIN)).toBe('37 min')
    expect(quedanTxt(T0 + MIN, T0)).toBeNull()
  })
})
