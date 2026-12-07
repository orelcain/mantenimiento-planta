import { describe, expect, it } from 'vitest'
import {
  cambioRitmo, estadoLinea, graderVivoEn, minutosSinListar, piezasEntre, ritmoAndando, ritmoLinea, ritmoMaquina, siSigueAsi, sinListar, tramosParados, trazaRitmo, type Instante,
} from '../cifrasVivasEv'
import { recortarCurva } from '../ejeTurno'
import { graderEn } from '../graderReloj'
import { graderEnEje, type Paro, type SerieBaader, type StopEvent } from '../tarjetasEvDatos'

const T0 = Date.parse('2026-12-07T00:00:00.000Z')
const MIN = 60_000
const serie = (...maquinas: number[][]): SerieBaader => ({ desde: '2026-12-07T00:00:00.000Z', maquinas: maquinas.map((cycles, i) => ({ id: `ev${i + 1}`, cycles })) }) as SerieBaader
const parejo = (n: number, v: number) => Array.from({ length: n }, () => v)
/** El instante `min` + `seg`, con las piezas que ya cayeron en ese minuto y las Baader que figuran detenidas. */
const en = (min: number, seg = 0, caidas = [0, 0, 0], det = [false, false, false]): Instante => ({ tMs: T0 + min * MIN + seg * 1000, minMs: T0 + min * MIN, maquinas: caidas.map((c, i) => ({ caidas: c, detenida: det[i]! })) })

describe('ritmo de las Baader', () => {
  it('piezasEntre reparte parejo el minuto cortado y no pasa de la serie', () => {
    expect(piezasEntre([10, 20], T0, T0 + 30_000, T0 + 90_000)).toBe(15)
    expect(piezasEntre([10, 20], T0, 0, T0 + 99 * MIN)).toBe(30)
  })
  it('los últimos 5 min incluyen las piezas del minuto que corre', () => {
    const s = serie(parejo(20, 15), parejo(20, 15), parejo(20, 15))
    expect(ritmoMaquina(s, en(20, 30, [8, 7, 7]), 0, 5)).toBeCloseTo((15 * 4.5 + 8) / 5)
    expect(ritmoLinea(s, en(20), 5)).toBe(45)
  })
  it('un minuto ya cerrado no se cuenta dos veces', () => {
    // La serie ya trae el minuto 20 y el reloj todavía lo está reproduciendo.
    expect(ritmoLinea(serie(parejo(21, 10)), { ...en(20, 30), maquinas: [{ caidas: 5, detenida: false }] }, 5)).toBe(10)
  })
  it('más o menos solo desde 3 pz/min; antes, parejo; sin 15 min, nada', () => {
    const con = (v: number) => cambioRitmo(serie([...parejo(10, 40), ...parejo(5, v)], parejo(15, 0), parejo(15, 0)), en(15))
    expect(con(43)).toBe(3)
    expect(con(37)).toBe(-3)
    expect(con(42)).toBe(0)
    expect(cambioRitmo(serie(parejo(14, 40)), { ...en(14), maquinas: [] })).toBeNull()
  })
  it('la traza termina en el instante y no parte antes del turno', () => {
    const t = trazaRitmo(serie(parejo(40, 15), parejo(40, 15), parejo(40, 15)), en(40))
    expect(t[0]!.x).toBe(0)
    expect(t[t.length - 1]).toEqual({ x: 1, v: 45 })
    expect(trazaRitmo(serie([15]), { ...en(1), maquinas: [] })).toEqual([])
  })
})

describe('si sigue así', () => {
  it('toma los últimos 30 minutos con piezas y salta la colación', () => {
    const s = serie([...parejo(30, 40), ...parejo(45, 0), ...parejo(10, 50)])
    expect(ritmoAndando(s, { ...en(85), maquinas: [] })).toBeCloseTo((10 * 50 + 20 * 40) / 30)
    expect(ritmoAndando(serie(parejo(9, 40)), { ...en(9), maquinas: [] })).toBeNull()
  })
  it('descuenta la colación que falta', () => {
    expect(siSigueAsi({ baader: 1000, tMs: T0, finMs: T0 + 100 * MIN, pausaMin: 30, ritmo: 40 })).toBe(1000 + 70 * 40)
    expect(siSigueAsi({ baader: 1000, tMs: T0, finMs: T0, pausaMin: 30, ritmo: 40 })).toBe(1000)
    expect(siSigueAsi({ baader: 1000, tMs: T0, finMs: T0, pausaMin: 0, ritmo: null })).toBeNull()
  })
})

describe('Grader en el instante', () => {
  const n = [0, 0, 0, 0, 40, 50, 60, 30, 50, 44]
  const min = { t0Min: T0 / MIN, n, g: n, kg: n, p0: [0, 0, 0, 0, 1, 0, 2, 0, 1, 3] } as never
  const s = serie(parejo(12, 14), parejo(12, 14), parejo(12, 14))
  const g = (x: Instante) => graderVivoEn({ min, piezas: 274, g0: 7, serie: s, x, manualLeida: 99, nBarras: 5 })

  it('la misma cifra que el reloj, y A gates + Puerta 0 = Grader siempre', () => {
    for (let seg = 240; seg <= 600; seg += 7) {
      const r = g(en(Math.floor(seg / 60), seg % 60))
      expect(r.piezas).toBe(graderEn(min, 274, T0 + seg * 1000))
      expect(r.aGates + r.p0).toBe(r.piezas)
    }
  })
  it('la manual es la de «Ritmo en vivo» en el mismo instante', () => {
    const ge = graderEnEje({ grader: min, serie: s, iniMs: T0, finMs: T0 + 400 * MIN })!
    for (const m of [6, 7.5, 9.25]) {
      const c = recortarCurva(ge.manual, m)
      expect(g(en(Math.floor(m), (m % 1) * 60)).manual).toBe(Math.max(0, Math.round(c[c.length - 1]!.v)))
    }
  })
  it('sin Grader más adelante, la manual no cae en falso', () => {
    expect(g(en(12)).manual).toBe(g(en(10)).manual)
  })
  it('la barra de ahora se llena; un minuto sin leer es null, no 0', () => {
    expect(g(en(8, 30)).barras.map((b) => [b.n, b.ahora])).toEqual([[40, false], [50, false], [60, false], [30, false], [25, true]])
    expect(g(en(10, 10)).barras.map((b) => b.n)).toEqual([60, 30, 50, 44, null])
  })
  it('avisa desde cuándo no hay piezas, pasado un minuto', () => {
    expect(g(en(10, 59)).quietoDesdeMs).toBeNull()
    expect(g(en(11, 1)).quietoDesdeMs).toBe(T0 + 10 * MIN)
  })
  it('con Shoplogix caído vale lo leído, para todas a la vez', () => {
    expect(g(en(2))).toMatchObject({ piezas: 274, p0: 7, aGates: 267, manual: 99 })
  })
})

describe('detenciones', () => {
  const s = serie(parejo(10, 15), parejo(10, 15), [...parejo(8, 15), 0, 0])
  it('andando las tres: cuenta desde la última detención', () => {
    const ev: StopEvent[] = [{ m: 0, f: new Date(T0 + 4 * MIN + 10_000).toISOString(), s: 20 } as StopEvent]
    const e = estadoLinea(serie(parejo(10, 15), parejo(10, 15), parejo(10, 15)), ev, en(10))
    expect(e).toMatchObject({ paradas: [], linea: false, segundos: 330, ultima: { maquina: 0, segundos: 20 } })
  })
  it('una Baader parada: la hora va al minuto hasta que llega la detención, que la corrige', () => {
    const x = en(10, 20, [5, 5, 0], [false, false, true])
    expect(estadoLinea(s, [], x)).toMatchObject({ paradas: [2], linea: false, exacto: false, segundos: 140 })
    const ev = [{ m: 2, f: new Date(T0 + 7 * MIN + 48_000).toISOString(), s: 60 } as StopEvent]
    expect(estadoLinea(s, ev, x)).toMatchObject({ paradas: [2], exacto: true, segundos: 152 })
  })
  it('la línea está detenida cuando paran todas, desde la última en parar', () => {
    const q = serie([...parejo(7, 15), 0, 0, 0], [...parejo(9, 15), 0], [...parejo(8, 15), 0, 0])
    expect(estadoLinea(q, [], en(10, 0, [0, 0, 0], [true, true, true]))).toMatchObject({ linea: true, paradas: [0, 1, 2], segundos: 60 })
  })
  it('solo la parada en curso que falta en la lista suma a «Detenidas»', () => {
    const x = en(10, 0, [0, 0, 0], [false, false, true])
    const tramos = tramosParados(s, [], x)
    const sueltos = sinListar(tramos, [], T0)
    expect(minutosSinListar(estadoLinea(s, [], x), sueltos, x.tMs)).toBe(2)
    const listada = [{ maquina: 2, desdeMs: T0 + 8 * MIN, hastaMs: T0 + 9 * MIN }] as Paro[]
    expect(sinListar(tramos, listada, T0)).toEqual([{ maquina: 2, desdeMs: T0 + 9 * MIN, hastaMs: T0 + 10 * MIN }])
  })
})
