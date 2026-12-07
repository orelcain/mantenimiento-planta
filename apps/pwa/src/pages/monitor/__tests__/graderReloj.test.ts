import { describe, expect, it } from 'vitest'
import { graderEn, graderHasta } from '../graderReloj'
import { graderEnEje } from '../tarjetasEvDatos'
import { graderMasNuevo } from '../tarjetasEvEntrada'
import type { GraderMinutos } from '../tarjetasEvDatos'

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

describe('graderHasta · la tarjeta y «Ritmo en vivo» dicen la misma cifra (07-12)', () => {
  // Como a las 03:09 del 07-12: el reloj va en 03:07 y Matrix ya leyó hasta 03:08.
  const I = Date.UTC(2026, 11, 7, 0, 10)
  const n = new Array<number>(179).fill(46)
  const m = { t0Min: I / 60_000, n, p0: n, g: n, kg: n, lotes: [] } as GraderMinutos
  const serie = { desde: new Date(I).toISOString(), maquinas: [{ id: 'a', nombre: 'Ev 1', cycles: new Array<number>(177).fill(41) }] }
  const ge = graderEnEje({ grader: m, serie, iniMs: I, finMs: I + 177 * 60_000 })!
  const hasta = (tMs: number | null) => graderHasta({ curva: ge.grader, total: ge.total, min: m, iniMs: I, tMs })
  const T = Date.UTC(2026, 11, 7, 3, 7, 20)
  it('rótulo y punta de la línea = tarjeta, en cada instante y sin pasar de lo leído', () => {
    let previo = 0
    for (let t = T; t < T + 4 * 60_000; t += 1500) {
      const r = hasta(t)
      expect(r.v).toBe(graderEn(m, ge.total, t))
      expect(r.curva[r.curva.length - 1]!.v).toBe(r.v)
      expect(r.v).toBeGreaterThanOrEqual(previo)
      expect(r.v).toBeLessThanOrEqual(ge.total)
      previo = r.v
    }
    expect(hasta(T).v).toBeLessThan(ge.total)
    expect(previo).toBe(ge.total)
  })
  it('la punta queda 4 min antes del reloj, donde la pieza salió de la Baader', () => {
    const c = hasta(T).curva
    expect(c[c.length - 1]!.min).toBeCloseTo((T - I) / 60_000 - 4)
  })
  it('sin reproducción, la línea entera', () => {
    expect(hasta(null)).toEqual({ curva: ge.grader, v: ge.total })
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
