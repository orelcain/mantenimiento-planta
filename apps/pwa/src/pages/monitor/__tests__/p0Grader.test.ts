import { describe, expect, it } from 'vitest'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { clasificarP0, type PiezaP0 } from '@/services/grader/espejo/motivoP0'
import { graderPorMinuto } from '../tarjetasEvDatos'
import { minutoDelTurno, p0ComoGrader, p0DeRango, p0DeTramo, puestasEnCero, tramosDe } from '../p0Grader'

const MIN = 60_000
const T0 = Date.parse('2026-12-07T09:00:00.000Z')
const pieza = (min: number, gate: number): PiezaEspejo => ({ ts: new Date(T0 + min * MIN).toISOString(), gate, cantidad: 1, pesoKg: 3, calidad: 'Premium', calibre: '6-8 lb', lote: 'L' }) as PiezaEspejo
const rango = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i)

describe('P0 como la pantalla del Grader', () => {
  it('corta en cada detención; las piezas sueltas no son un tramo', () => {
    const cortes = (m: number[]) => tramosDe(m.map((x) => x * MIN)).map((t) => [t.desde, t.hasta, t.marca])
    expect(cortes([])).toEqual([])
    expect(cortes(rango(0, 5))).toEqual([[0, 5, 0]])
    expect(cortes(rango(0, 60))).toEqual([[0, 60, 0]])
    expect(cortes([...rango(0, 60), ...rango(75, 40)])).toEqual([[0, 60, 0], [60, 100, 60]])
    // Una suelta en la pausa cuenta con el tramo que sigue, que empieza con su primera pieza de verdad; las del final, con el último.
    expect(cortes([...rango(0, 60), 95, ...rango(115, 40), 200, 201])).toEqual([[0, 60, 0], [60, 103, 61]])
  })

  it('separa por tramos y los motivos suman todo el P0', () => {
    const piezas = [...rango(0, 60).map((m) => pieza(m, m < 4 ? 0 : 5)), ...rango(100, 40).map((m) => pieza(m, m < 103 ? 0 : 5))]
    const base = clasificarP0(piezas, null).porPieza
    const motivos = ['Fuera de límites', 'No leído por fotocélula', 'Puerta no preparada', 'Too close or too long', 'Fuera de limites', 'No leído por fotocélula', 'Too close or too long']
    const r = p0ComoGrader(piezas, base.map((q, i): PiezaP0 => ({ ...q, motivo: motivos[i]! })))
    expect(r.tramos).toEqual([{ d: '09:00', h: '09:59' }, { d: '10:40', h: '11:19' }])
    expect(r.pz).toEqual([60, 40])
    expect(r.kg).toEqual([168, 111])
    expect(r.motivos.map((m) => [m.r, ...m.n])).toEqual([['Fuera de límites', 1, 1], ['No leído por fotocélula', 1, 1], ['Too close or too long', 1, 1], ['Puerta no preparada', 1, 0]])
    expect(r.motivos[0]!.det!.reduce((s, x) => s + x.n[0]! + x.n[1]!, 0)).toBe(2)
    expect(r.est).toBe(0)
  })

  it('corta también donde cierran casi todas las gates a la vez', () => {
    const cierre = (min: number, gate: number) => ({ ...pieza(min, gate), cantidad: 0, pesoKg: null, cadena: 'd	h	No aplicable	0' }) as PiezaEspejo
    const tanda = (n: number) => rango(1, n).map((g) => cierre(49.5 + g / 100, g))
    const con = (n: number) => [...rango(0, 50).map((m) => pieza(m, 5)), ...tanda(n), ...rango(50, 40).map((m) => pieza(m, m < 52 ? 0 : 5))]
    expect(puestasEnCero(con(12))).toEqual([Date.parse(cierre(49.62, 1).ts)])
    expect(puestasEnCero(con(9))).toEqual([])
    // Si el lote cambia en ese cierre, el Grader sigue contando (07-12, 21:54).
    expect(puestasEnCero(con(12).map((p) => (Date.parse(p.ts) >= T0 + 50 * MIN ? { ...p, lote: 'M' } : p)))).toEqual([])
    // Doce cierres repartidos en el turno no son una puesta en cero.
    expect(puestasEnCero(rango(1, 12).map((g) => cierre(g * 2, g)))).toEqual([])
    const piezas = con(12)
    const r = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza)
    expect(r.pz).toEqual([50, 40])
    expect(r.tramos.map((t) => t.d)).toEqual(['09:00', '09:50'])
    expect(r.motivos.reduce((s, m) => [s[0]! + m.n[0]!, s[1]! + m.n[1]!], [0, 0])).toEqual([0, 2])
  })

  it('sin pausa, todo es del turno', () => {
    const piezas = rango(0, 50).map((m) => pieza(m, m ? 5 : 0))
    const r = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza)
    expect(r.tramos).toHaveLength(1)
    expect(r.pz).toEqual([50])
    expect(r.est).toBe(1)
  })

  it('a libre elección: un rango suma lo mismo que su tramo y que el turno', () => {
    const piezas = [...rango(0, 60).map((m) => pieza(m, m % 7 ? 5 : 0)), ...rango(100, 40).map((m) => pieza(m, m % 9 ? 5 : 0))]
    const d = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza)
    const min = graderPorMinuto(piezas, T0, T0 + 150 * MIN)!
    const m = (h: string) => minutoDelTurno(h, min)!
    expect(p0DeRango(d, min, m('09:00'), m('11:29'))).toEqual(p0DeTramo(d, null))
    expect(p0DeRango(d, min, m('10:40'), m('11:29'))).toEqual(p0DeTramo(d, 1))
    expect(p0DeRango(d, min, m('09:07'), m('09:07'))).toMatchObject({ pz: 1, kg: 0 })
    expect(minutoDelTurno('08:59', min)).toBeNull()
    expect(minutoDelTurno('', min)).toBeNull()
  })

  describe('detalle de «Fuera de límites»', () => {
    type X = [min: number, gate: number, kg: number, calidad: string, calibre: string]
    const x = ([min, gate, pesoKg, calidad, calibre]: X) => ({ ...pieza(min, gate), pesoKg, calidad, calibre, cadena: '' }) as PiezaEspejo
    // G5 recibe 6-8 Premium; G8, 8-10 Premium hasta 4,58; G12, 10-12 Premium desde 5,00.
    const gates: X[] = rango(0, 20).flatMap((m): X[] => [[m, 5, 3 + m / 100, 'Premium', '6-8 lb'], [m, 8, 4.38 + m / 100, 'Premium', '8-10 lb'], [m, 12, 5 + m / 100, 'Premium', '10-12 lb']])
    const detalle = (kg: number, calidad: string, extra: X[] = [], cierre?: PiezaEspejo) => {
      const piezas = [...[...gates, ...extra, [10.5, 0, kg, calidad, '0-2 lb'] as X].map(x), ...(cierre ? [cierre] : [])].sort((a, b) => (a.ts < b.ts ? -1 : 1))
      const r = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza.map((q) => ({ ...q, motivo: 'Fuera de límites' })))
      return r.motivos[0]!.det!.filter((d) => d.n[0]! > 0).map((d) => d.r)
    }
    it('hay gate para su peso, pero no para su calidad', () => {
      expect(detalle(3.1, 'CALIDAD D')).toEqual(['Fuera de calidad'])
      expect(detalle(3.1, 'Industrial')).toEqual(['Fuera de calidad'])
    })
    it('ninguna gate recibe ese peso, ni en el hueco entre dos calibres ni sobre el máximo', () => {
      expect(detalle(1.4, 'Premium')).toEqual(['Fuera de calibre'])
      expect(detalle(4.77, 'Premium')).toEqual(['Fuera de calibre'])
      expect(detalle(4.77, 'Industrial')).toEqual(['Fuera de calibre'])
      expect(detalle(10.6, 'Premium', [[3, 6, 6, 'Premium', '12-UP lb']])).toEqual(['Fuera de calibre'])
    })
    it('con gate solo si se prueba; si el límite cambió en medio, no', () => {
      expect(detalle(3.1, 'Premium')).toEqual(['Con gate disponible'])
      const antes: X[] = [[9, 8, 4.95, 'Premium', '8-10 lb']]
      expect(detalle(4.77, 'Premium', antes)).toEqual(['Fuera de calibre'])
      expect(detalle(4.77, 'Premium', [...antes, [12, 8, 4.9, 'Premium', '8-10 lb']])).toEqual(['Con gate disponible'])
    })
    it('si su única gate acababa de cerrar, es posible que sea por eso', () => {
      expect(detalle(3.1, 'Premium', [], { ...pieza(10.4, 5), cantidad: 0, pesoKg: null, cadena: 'd	h	No aplicable	0' } as PiezaEspejo)).toEqual(['Con gate disponible, posible cierre de gate'])
    })
    it('sin peso no se adivina', () => expect(detalle(0, 'Premium')).toEqual(['Sin peso o calidad para saberlo']))
  })

  it('la hora elegida cruza la medianoche', () => {
    const ini = Date.parse('2026-12-07T21:30:00.000Z')
    const min = graderPorMinuto([], ini, ini + 480 * MIN)!
    expect(minutoDelTurno('01:00', min)! - minutoDelTurno('22:00', min)!).toBe(180)
    expect(minutoDelTurno('06:00', min)).toBeNull()
  })
})
