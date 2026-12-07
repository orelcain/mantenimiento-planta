import { describe, expect, it } from 'vitest'
import { graderDelTurno } from '../tarjetasEvEntrada'

/* 07-12: a las 00:11 del turno 1 el doc público traía el Grader del turno 2 del 05-12 (18.036 pz). */
describe('graderDelTurno', () => {
  const ini = '2026-12-07T00:00:00.000Z'
  const fin = '2026-12-07T07:15:00.000Z'
  const min = (iso: string) => ({ t0Min: Date.parse(iso) / 60_000 })
  it('descarta el resumen de un turno anterior', () => {
    expect(graderDelTurno({ piezas: 18036, min: min('2026-12-05T07:15:00.000Z') }, ini, fin)).toBeNull()
  })
  it('acepta el de este turno, también si su primer minuto es algo antes del inicio programado', () => {
    const g = { piezas: 500, min: min('2026-12-07T00:12:00.000Z') }
    expect(graderDelTurno(g, ini, fin)).toBe(g)
    const antes = { piezas: 10, min: min('2026-12-06T23:30:00.000Z') }
    expect(graderDelTurno(antes, ini, fin)).toBe(antes)
  })
  it('sin resumen, null; un resumen v1 sin minutos o sin ventana se acepta tal cual', () => {
    expect(graderDelTurno(null, ini, fin)).toBeNull()
    expect(graderDelTurno(undefined, ini, fin)).toBeNull()
    const v1: { piezas: number; min?: null } = { piezas: 3 }
    expect(graderDelTurno(v1, ini, fin)).toBe(v1)
    expect(graderDelTurno({ piezas: 3, min: min('2026-12-05T07:15:00.000Z') }, null, fin)).not.toBeNull()
  })
})
