import { describe, expect, it } from 'vitest'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { clasificarP0, type PiezaP0 } from '@/services/grader/espejo/motivoP0'
import { p0ComoGrader, trasPausaLarga } from '../p0Grader'

const MIN = 60_000
const T0 = Date.parse('2026-12-07T09:00:00.000Z')
const pieza = (min: number, gate: number): PiezaEspejo => ({ ts: new Date(T0 + min * MIN).toISOString(), gate, cantidad: 1, pesoKg: 3, calidad: 'Premium', calibre: '6-8 lb', lote: 'L' }) as PiezaEspejo
const rango = (a: number, n: number) => Array.from({ length: n }, (_, i) => a + i)

describe('P0 como la pantalla del Grader', () => {
  it('cuenta desde la última pausa larga, sin confundirla con piezas sueltas del final', () => {
    expect(trasPausaLarga(rango(0, 60).map((m) => m * MIN))).toBe(0)
    expect(trasPausaLarga([...rango(0, 60), ...rango(100, 40)].map((m) => m * MIN))).toBe(60)
    expect(trasPausaLarga([...rango(0, 60), ...rango(100, 40), 200, 201].map((m) => m * MIN))).toBe(60)
  })

  it('separa el turno de lo contado tras la pausa y los motivos suman todo el P0', () => {
    const piezas = [...rango(0, 60).map((m) => pieza(m, m < 4 ? 0 : 5)), ...rango(100, 40).map((m) => pieza(m, m < 103 ? 0 : 5))]
    const base = clasificarP0(piezas, null).porPieza
    const motivos = ['Fuera de límites', 'No leído por fotocélula', 'Puerta no preparada', 'Too close or too long', 'Fuera de limites', 'No leído por fotocélula', 'Too close or too long']
    const r = p0ComoGrader(piezas, base.map((q, i): PiezaP0 => ({ ...q, motivo: motivos[i]! })))
    expect(r.pausa).toBe('09:59')
    expect(r.pz).toEqual({ t: 100, p: 40 })
    expect(r.kg).toEqual({ t: 279, p: 111 })
    expect(r.motivos.map((m) => [m.r, m.t, m.p])).toEqual([['Fuera de límites', 2, 1], ['No leído por fotocélula', 2, 1], ['Muy junta o muy larga', 2, 1], ['Puerta no preparada', 1, 0]])
    expect(r.motivos[0]!.det!.reduce((s, x) => s + x.t, 0)).toBe(2)
    expect(r.est).toBe(0)
  })

  it('sin pausa, todo es del turno', () => {
    const piezas = rango(0, 50).map((m) => pieza(m, m ? 5 : 0))
    const r = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza)
    expect(r.pausa).toBeNull()
    expect(r.pz.p).toBe(r.pz.t)
    expect(r.est).toBe(1)
  })
})
