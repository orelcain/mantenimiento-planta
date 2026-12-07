import { describe, expect, it } from 'vitest'
import { graderEn } from '../graderReloj'
import { graderMasNuevo } from '../tarjetasEvEntrada'

const min = { t0Min: 1000, n: [0, 10, 20, 5, 0, 0] }
const en = (m: number) => graderEn(min, 35, (1000 + m) * 60_000)

describe('graderEn', () => {
  it('reparte el minuto parejo y cierra exacto', () => {
    expect([en(1), en(1.5), en(2), en(2.5), en(3), en(4)]).toEqual([0, 5, 10, 20, 30, 35])
  })
  it('no pasa de lo leído ni baja', () => {
    expect(en(60)).toBe(35)
    expect(graderEn(min, 33, 1010 * 60_000)).toBe(33)
    let previo = 0
    for (let m = 0; m < 5; m += 0.01) { const v = en(m); expect(v).toBeGreaterThanOrEqual(previo); previo = v }
  })
  it('con el reloj de la Baader parado vale lo leído', () => {
    expect(graderEn({ t0Min: 0, n: Array(20).fill(3) }, 60, 5 * 60_000)).toBe(60)
  })
})

describe('graderMasNuevo', () => {
  it('toma la última lectura solo si es del turno y no va detrás', () => {
    const vivo = { graderTurno: 'a', grader: { piezas: 12 } }
    expect(graderMasNuevo({ piezas: 10 }, vivo, 'a')).toBe(vivo.grader)
    expect(graderMasNuevo({ piezas: 15 }, vivo, 'a')).toEqual({ piezas: 15 })
    expect(graderMasNuevo({ piezas: 10 }, vivo, 'b')).toEqual({ piezas: 10 })
    expect(graderMasNuevo(null, null, 'a')).toBeNull()
  })
})
