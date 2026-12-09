import { describe, expect, it } from 'vitest'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { clasificarP0 } from '@/services/grader/espejo/motivoP0'
import { p0ComoGrader, type P0Grader } from '../p0Grader'
import type { GraderMinutos } from '../tarjetasEvDatos'
import { cuentaDe, DETALLE_SIN_DATOS, limitesDe, MOTIVO_FOTO, MOTIVO_SETEO, minutosAltosDe, porHoraDe, RACHA_MIN_PZ, rachaDe } from '../p0Detalle'

const FUERA = 'Fuera de límites'
const CALIDAD = 'Fuera de límites|Fuera de calidad'
const CON_GATE = 'Fuera de límites|Con gate disponible'
const FOTO = 'No leído por fotocélula'
/** 09:00 del 7-12 en minutos desde 1970 (reloj de planta como UTC). Su minuto del día es 540. */
const T0 = Date.parse('2026-12-07T09:00:00.000Z') / 60_000
const LARGO = 120

/** Piezas por minuto del turno y, por minuto, el P0 de cada código (datos armados a mano, sin el clasificador). */
const piezasDe = (i: number) => (i % 4 === 0 ? 3 : 1)
const calidadDe = (i: number) => (i % 3 === 0 ? 1 : 0)
const conGateDe = (i: number) => (i % 5 === 0 ? 2 : 0)
const fotoDe = (i: number) => (i % 7 === 0 ? 1 : 0)

function turno(): GraderMinutos {
  return { t0Min: T0, n: Array.from({ length: LARGO }, (_, i) => piezasDe(i)), p0: [], g: [], kg: [] }
}

/** Un P0 de dos tramos (09:00–09:59 y 10:00–10:59) con `ev` y `cod` consistentes con los datos de arriba. */
function p0Dos(): P0Grader {
  const ev: string[] = []
  for (let i = 0; i < LARGO; i++) {
    if (calidadDe(i)) ev.push(`${T0 + i}:0:${calidadDe(i)}`)
    if (conGateDe(i)) ev.push(`${T0 + i}:1:${conGateDe(i)}`)
    if (fotoDe(i)) ev.push(`${T0 + i}:2:${fotoDe(i)}`)
  }
  const suma = (f: (i: number) => number, a: number, b: number) => { let s = 0; for (let i = a; i <= b; i++) s += f(i); return s }
  const porTramo = (f: (i: number) => number) => [suma(f, 0, 59), suma(f, 60, 119)]
  return {
    tramos: [{ d: '09:00', h: '09:59' }, { d: '10:00', h: '10:59' }],
    pz: porTramo(piezasDe),
    kg: [0, 0],
    motivos: [
      { r: FUERA, n: porTramo((i) => calidadDe(i) + conGateDe(i)), det: [
        { r: 'Fuera de calidad', n: porTramo(calidadDe) },
        { r: 'Con gate disponible', n: porTramo(conGateDe) },
      ] },
      { r: FOTO, n: porTramo(fotoDe) },
    ],
    est: 0,
    ev: ev.join(','),
    cod: [CALIDAD, CON_GATE, FOTO],
  }
}

/** Los mismos datos del turno, con ` ev` en tres tramos para probar los cortes. */
const tresTramos = (): P0Grader => ({ ...p0Dos(), tramos: [{ d: '09:00', h: '09:29' }, { d: '09:30', h: '10:04' }, { d: '10:05', h: '10:59' }] })

const sumaFuera = (desde: number, hasta: number) => { let s = 0; for (let m = desde; m <= hasta; m++) { const i = m - T0; s += calidadDe(i) + conGateDe(i) } return s }

describe('p0Detalle: cuentas por rango', () => {
  it('(1) la suma por hora del turno es el total del motivo', () => {
    const d = p0Dos()
    const min = turno()
    const [lo, hi] = limitesDe(d, min, null)
    const horas = porHoraDe(d, min, FUERA, lo, hi)
    const totalHoras = horas.reduce((s, h) => s + h.n, 0)
    expect(totalHoras).toBe(sumaFuera(lo, hi))
    expect(totalHoras).toBe(cuentaDe(d, FUERA, lo, hi))
    // Las piezas por hora suman las del turno.
    expect(horas.reduce((s, h) => s + h.pz, 0)).toBe(min.n.reduce((s, n) => s + n, 0))
  })

  it('(2) un motivo suma sus detalles, y en cada hora las partes suman el total de esa hora', () => {
    const d = p0Dos()
    const min = turno()
    const [lo, hi] = limitesDe(d, min, null)
    expect(cuentaDe(d, FUERA, lo, hi)).toBe(cuentaDe(d, CALIDAD, lo, hi) + cuentaDe(d, CON_GATE, lo, hi))
    for (const h of porHoraDe(d, min, FUERA, lo, hi)) {
      expect(h.partes.reduce((s, p) => s + p.n, 0)).toBe(h.n)
    }
    // «Fotocélula» es otro motivo: no entra en «Fuera de límites».
    expect(cuentaDe(d, FUERA, lo, hi)).toBe(sumaFuera(lo, hi))
    expect(cuentaDe(d, FOTO, lo, hi)).toBeGreaterThan(0)
  })

  it('(3) limitesDe parte el turno sin huecos ni cruces, con 2 y con 3 tramos', () => {
    const min = turno()
    for (const d of [p0Dos(), tresTramos()]) {
      const tramos = d.tramos.map((_, k) => limitesDe(d, min, k))
      expect(tramos[0]![0]).toBe(T0)
      expect(tramos[tramos.length - 1]![1]).toBe(T0 + LARGO - 1)
      for (let k = 0; k < tramos.length - 1; k++) {
        expect(tramos[k]![1] + 1).toBe(tramos[k + 1]![0])
        expect(tramos[k]![0]).toBeLessThanOrEqual(tramos[k]![1])
      }
      expect(limitesDe(d, min, null)).toEqual([T0, T0 + LARGO - 1])
    }
    expect(limitesDe(p0Dos(), min, 0)).toEqual([T0, T0 + 59])
    expect(limitesDe(p0Dos(), min, 1)).toEqual([T0 + 60, T0 + 119])
    expect(limitesDe(tresTramos(), min, 1)).toEqual([T0 + 30, T0 + 65 - 1])
  })

  it('(4) minutosAltosDe va de mayor a menor; en empate, el minuto más temprano; solo n > 0', () => {
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, cod: ['X'], ev: `${T0 + 10}:0:5,${T0 + 20}:0:9,${T0 + 5}:0:9,${T0 + 30}:0:2,${T0 + 40}:0:0` }
    const altos = minutosAltosDe(d, 'X', T0, T0 + 119, 3)
    expect(altos.map((a) => a.m)).toEqual([T0 + 5, T0 + 20, T0 + 10])
    expect(altos.map((a) => a.n)).toEqual([9, 9, 5])
    expect(altos[0]!.hhmm).toBe('09:05')
    expect(minutosAltosDe(d, 'X', T0, T0 + 119, 1)).toHaveLength(1)
    expect(minutosAltosDe(d, 'X', T0 + 40, T0 + 119)).toEqual([])
  })

  it('rachaDe: bajo el umbral, null; en el umbral, el minuto más alto; fuera del rango, null', () => {
    expect(RACHA_MIN_PZ).toBe(5)
    const con = (n: number): P0Grader => ({ tramos: [], pz: [], kg: [], motivos: [], est: 0, cod: ['X'], ev: `${T0 + 10}:0:2,${T0 + 20}:0:${n},${T0 + 30}:0:1` })
    expect(rachaDe(con(4), 'X', T0, T0 + 119)).toBeNull()
    expect(rachaDe(con(5), 'X', T0, T0 + 119)).toEqual({ m: T0 + 20, hhmm: '09:20', n: 5 })
    expect(rachaDe(con(7), 'X', T0, T0 + 119)).toEqual({ m: T0 + 20, hhmm: '09:20', n: 7 })
    expect(rachaDe(con(5), 'X', T0 + 25, T0 + 119)).toBeNull()
    expect(rachaDe(con(5), 'Y', T0, T0 + 119)).toBeNull()
  })

  it('(5) los dos extremos del rango cuentan', () => {
    const d = p0Dos()
    const min = turno()
    // i = 117: calidad 1 (117 % 3 = 0) y sin gate (117 % 5 = 2): cuenta 1 en FUERA.
    const m = T0 + 117
    expect(cuentaDe(d, FUERA, m, m)).toBe(1)
    expect(cuentaDe(d, FUERA, m + 1, m + 1)).toBe(0)
    const horas = porHoraDe(d, min, FUERA, m, m)
    expect(horas.reduce((s, h) => s + h.n, 0)).toBe(1)
    // i = 118 está fuera de [117, 117]: no entra al cortar en su extremo.
    expect(cuentaDe(d, FUERA, m - 1, m - 1)).toBe(0)
  })

  it('(6) sin ev no rompe y no cuenta nada', () => {
    const d: P0Grader = { ...p0Dos(), ev: undefined, cod: undefined }
    const min = turno()
    const [lo, hi] = limitesDe(d, min, null)
    expect(cuentaDe(d, FUERA, lo, hi)).toBe(0)
    expect(minutosAltosDe(d, FUERA, lo, hi)).toEqual([])
    expect(porHoraDe(d, min, FUERA, lo, hi).every((h) => h.n === 0)).toBe(true)
  })
})

describe('literales de p0Grader con los que trabaja p0Detalle', () => {
  it('p0ComoGrader trae en sus motivos los literales exportados', () => {
    const rs = p0ComoGrader([], []).motivos.map((m) => m.r)
    expect(rs).toContain(MOTIVO_SETEO)
    expect(rs).toContain(MOTIVO_FOTO)
  })

  // Misma forma que el caso «sin peso no se adivina» de p0Grader.test.ts: gates 5, 8 y 12 cada minuto, y una pieza sin peso.
  it('una pieza sin peso sale como DETALLE_SIN_DATOS', () => {
    type X = [min: number, gate: number, kg: number, calidad: string, calibre: string]
    const MS0 = Date.parse('2026-12-07T09:00:00.000Z')
    const x = ([min, gate, pesoKg, calidad, calibre]: X) => ({ ts: new Date(MS0 + min * 60_000).toISOString(), gate, cantidad: 1, pesoKg, calidad, calibre, lote: 'L', cadena: '' }) as PiezaEspejo
    const gates: X[] = Array.from({ length: 20 }, (_, m): X[] => [[m, 5, 3 + m / 100, 'Premium', '6-8 lb'], [m, 8, 4.38 + m / 100, 'Premium', '8-10 lb'], [m, 12, 5 + m / 100, 'Premium', '10-12 lb']]).flat()
    const piezas = [...[...gates, [10.5, 0, 0, 'Premium', '0-2 lb'] as X].map(x)].sort((a, b) => (a.ts < b.ts ? -1 : 1))
    const r = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza.map((q) => ({ ...q, motivo: MOTIVO_SETEO })))
    const det = r.motivos.find((m) => m.r === MOTIVO_SETEO)!.det!
    expect(det.filter((q) => q.n[0]! > 0).map((q) => q.r)).toEqual([DETALLE_SIN_DATOS])
  })
})
