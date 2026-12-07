/** La cola con el minuto en curso (07-12): parte a 30 s de lo último leído y nunca retrocede. */
import { describe, expect, it } from 'vitest'
import { conPulsoMasNuevo } from '@/services/shoplogix/publicShiftMonitor.service'
import { chipDeCuadro } from '../chipDesfaseTexto'
import { armarEntradaRep, armarTope, cuadroRep, finCola, registrarSerie, repInicial, type EntradaRep } from '../reproduccionMinuto'
import { esperaMs } from '../usePulsoVivo'

const D = Date.parse('2026-12-07T02:00:00.000Z')
const entrada = (a: number[], b: number[], h: EntradaRep['horizonte']): EntradaRep => ({
  desdeMs: D, paradas: {}, pulsoAtMs: null, horizonte: h,
  maquinas: [{ id: 'a', nombre: 'A', esperado: 16, cycles: a }, { id: 'b', nombre: 'B', esperado: 16, cycles: b }],
})
const total = (s: ReturnType<typeof repInicial>, t: number) => cuadroRep(s, null, t).total

describe('cola con horizonte', () => {
  it('parte 30 s detrás del horizonte y llega a lo leído del minuto en curso, sin pasarlo', () => {
    const s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 40, cycles: [8, 4] }), 0)
    expect(finCola(s)).toBe(D + 160_000)
    expect(s.tMs).toBe(D + 130_000)
    const c = cuadroRep(s, null, 90_000)
    expect(c.total).toBe(36 + 12)
    expect(c.seg).toBe(40)
    expect(c.estado).toBe('vivo')
  })

  it('al cerrar el minuto la cifra nunca baja y cada pieza leída queda antes del corte', () => {
    let s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 30, cycles: [12, 10] }), 0)
    let previo = total(s, 60_000)
    expect(previo).toBe(58)
    s = registrarSerie(s, entrada([10, 12, 13], [8, 6, 11], { seg: 20, cycles: [5, 5] }), 60_000)
    for (let t = 60_000; t <= 140_000; t += 250) {
      const v = total(s, t)
      expect(v).toBeGreaterThanOrEqual(previo)
      previo = v
    }
    expect(previo).toBe(60 + 10)
  })

  it('un horizonte más corto con los mismos minutos cerrados se ignora', () => {
    const s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 40, cycles: [8, 4] }), 0)
    expect(registrarSerie(s, entrada([10, 12], [8, 6], { seg: 0, cycles: [0, 0] }), 5_000)).toBe(s)
  })

  it('el minuto en curso crece de una lectura a la otra sin saltar', () => {
    let s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 10, cycles: [2, 1] }), 0)
    s = registrarSerie(s, entrada([10, 12], [8, 6], { seg: 50, cycles: [9, 7] }), 60_000)
    expect(s.saltos).toBe(0)
    expect(total(s, 200_000)).toBe(36 + 16)
  })

  it('unos segundos sin piezas no son una detención; dos minutos en cero sí', () => {
    const uno = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 9, cycles: [0, 0] }), 0)
    expect(cuadroRep(uno, null, 60_000).estado).toBe('vivo')
    const dos = registrarSerie(repInicial(), entrada([10, 0], [8, 0], { seg: 9, cycles: [0, 0] }), 0)
    expect(cuadroRep(dos, null, 60_000).estado).toBe('detenida')
  })

  it('vacía 90 s sigue en vivo; pasados 2 min, atrasado', () => {
    const s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 0, cycles: [0, 0] }), 0)
    expect(cuadroRep(s, null, 120_000).estado).toBe('vivo')
    expect(cuadroRep(s, null, 151_000).estado).toBe('atrasado')
  })

  it('el tope del contador sigue mandando', () => {
    const s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 40, cycles: [8, 4] }), 0)
    expect(cuadroRep(s, armarTope(40, null), 90_000).total).toBe(40)
  })
})

describe('armar la entrada', () => {
  const armar = (desde: string) => armarEntradaRep({
    serie: { desde: new Date(D).toISOString(), maquinas: [{ id: 'a', nombre: 'A', esperado: 16, cycles: [10, 12] }] }, machines: [{ id: 'a' }],
    horizonte: { hasta: desde, parcial: { desde, seg: 20, maquinas: [{ id: 'a', cycles: 4 }] } },
  })
  it('toma el minuto en curso solo si sigue a la serie', () => {
    expect(armar('2026-12-07T02:02:00.000Z')?.horizonte).toEqual({ seg: 20, cycles: [4] })
    expect(armar('2026-12-07T02:03:00.000Z')?.horizonte).toEqual({ seg: 0, cycles: [0] })
  })
})

describe('lectura de mitad de minuto', () => {
  const p = (at: string) => ({ at, totalCycles: 1, cpm: 1 })
  const d = { shiftDocId: 't1', pulse: p('2026-12-07T05:00:08.000Z') }
  it('manda el pulso más nuevo del mismo turno', () => {
    const v = p('2026-12-07T05:00:38.000Z')
    expect(conPulsoMasNuevo(d, { shiftDocId: 't1', pulse: v })?.pulse).toBe(v)
    expect(conPulsoMasNuevo(d, { shiftDocId: 't0', pulse: v })).toBe(d)
    expect(conPulsoMasNuevo(d, { shiftDocId: 't1', pulse: p('2026-12-07T04:59:38.000Z') })).toBe(d)
  })
  it('relee a los 30 s de la última lectura, entre 1 y 30 s', () => {
    const at = '2026-12-07T05:00:00.000Z'
    expect(esperaMs(at, Date.parse(at) + 10_000)).toBe(20_000)
    expect(esperaMs(at, Date.parse(at) + 90_000)).toBe(1_000)
    expect(esperaMs(null, 0)).toBe(30_000)
  })
})

it('el chip dice el desfase real', () => {
  const s = registrarSerie(repInicial(), entrada([10, 12], [8, 6], { seg: 40, cycles: [8, 4] }), 0)
  const c = cuadroRep(s, null, 0)
  expect(chipDeCuadro(c, Date.parse('2026-12-07T05:03:40.000Z')).texto).toBe('En vivo · 1:30 min de desfase')
})
