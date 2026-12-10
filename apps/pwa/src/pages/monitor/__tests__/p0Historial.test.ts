import { describe, expect, it } from 'vitest'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { cercaDeDetencion, conjetura, contextoFoto, deTextoContexto, grupoDe, tablaHistorial, textoContexto, textoConjetura, unoDeCada, type TurnoHist } from '../p0Historial'

const T0 = Date.parse('2026-12-09T08:00:00.000Z')
function pieza(seg: number, o: Partial<PiezaEspejo> = {}): PiezaEspejo {
  const ts = new Date(T0 + seg * 1000).toISOString()
  return { cadena: ts, ts, fecha: ts.slice(0, 10), hora: ts.slice(11, 19), pesoKg: 3, cantidad: 1, lote: 'L1', gate: 5, calidad: 'Premium', conservacion: '', calibre: '6 - 8 LB', producto: 'HG', turnoMatrix: '', ...o }
}

describe('cercaDeDetencion', () => {
  it('marca 60 s antes y después de un hueco de más de 60 s, sin el arranque ni el fin del turno', () => {
    const seg = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 300, 310, 320, 330, 340, 350, 360, 400]
    const r = cercaDeDetencion(seg.map((s) => pieza(s)))
    expect(seg.filter((_, i) => r[i])).toEqual([40, 50, 60, 70, 80, 90, 300, 310, 320, 330, 340, 350])
  })
  it('sin piezas, nada', () => expect(cercaDeDetencion([])).toEqual([]))
})

describe('grupoDe', () => {
  it('calibre por peso × calidad; vacío sin peso', () => {
    expect(grupoDe(1670, 'Premium')).toBe('2-4 lb · Premium')
    expect(grupoDe(4190, ' Premium ')).toBe('8-10 lb · Premium')
    expect(grupoDe(3000, '')).toBe('6-8 lb · sin calidad')
    expect(grupoDe(0, 'Premium')).toBe('')
  })
})

describe('tablaHistorial', () => {
  it('cuenta todas las piezas por grupo y las de P0 por motivo, detención y origen', () => {
    const reales = [pieza(0, { pesoKg: 1.67, gate: 1 }), pieza(1, { pesoKg: 1.7, gate: 0 }), pieza(2, { pesoKg: 6, cantidad: 2 }), pieza(3, { pesoKg: null })]
    const h = tablaHistorial(reales, [false, true, false, false], [
      { g: 1700, calidad: 'Premium', motivo: 'No leído por fotocélula', n: 1, det: true, est: false },
      { g: 3000, calidad: 'Premium', motivo: 'Fuera de límites', n: 1, det: false, est: true },
      { g: 0, calidad: 'Premium', motivo: 'Fuera de límites', n: 1, det: false, est: false },
    ])
    expect(h.g).toEqual(['2-4 lb · Premium', '6-8 lb · Premium'])
    expect(h.n).toEqual([2, 2])
    expect(h.d).toEqual([1, 0])
    expect(h.m).toEqual(['No leído por fotocélula', 'Fuera de límites'])
    expect(h.p).toBe('0:0:1:1,1:1:1:0:1')
  })
})

describe('conjetura', () => {
  const tabla = (n: number, p0: number, det: number, gd: number) => ({ g: ['2-4 lb · Premium', '6-8 lb · Premium'], n: [n, 1000], d: [gd, 10], m: ['No leído por fotocélula'], p: `0:0:${p0}:${det},1:0:3:0,0:0:7:0:1` })
  const turnos: TurnoHist[] = [
    { id: 'actual', hist: tabla(999, 99, 9, 9) },
    { id: 'a', hist: tabla(300, 60, 2, 9), piezas: [60, 61, 62, 200].map((s) => ({ seg: s, motivo: 'No leído por fotocélula', grupo: '2-4 lb · Premium', lote: s < 100 ? 'L1' : 'L2', est: false })) },
    { id: 'b', hist: tabla(200, 0, 0, 3) },
    { id: 'viejo', hist: null },
  ]
  it('suma los otros turnos con tabla, sin el actual ni los estimados', () => {
    expect(conjetura('2-4 lb · Premium', 'No leído por fotocélula', 'actual', turnos)).toEqual({
      grupo: '2-4 lb · Premium', motivo: 'No leído por fotocélula', turnos: 2, turnosCon: 1, grupoN: 500, grupoP0: 60, restoN: 2000, restoP0: 6,
      repDet: 2, grupoDet: 12, conDetalle: 4, enRacha: 3, lotes: 2,
    })
  })
  it('sin grupo (sin peso), null', () => expect(conjetura('', 'x', 'actual', turnos)).toBeNull())
})

describe('textoConjetura y unoDeCada', () => {
  const base = { grupo: 'g', motivo: 'm', turnos: 5, turnosCon: 5, grupoN: 500, grupoP0: 100, restoN: 10000, restoP0: 30, repDet: 3, grupoDet: 15, conDetalle: 100, enRacha: 5, lotes: 6 }
  it('grupo asociado (20 % frente a 0,3 %) y detención como su grupo', () => {
    expect(textoConjetura(base, false)).toMatch(/^Se asocia a su grupo, no a las detenciones/)
  })
  it('detención asociada (10 % frente a 3 %) y grupo como el resto', () => {
    const h = { ...base, grupoP0: 50, grupoN: 50000, restoP0: 100, repDet: 5, grupoDet: 1500 }
    expect(textoConjetura(h, true)).toBe('Se asocia a las partidas y paradas de la línea, no a su grupo.')
    expect(textoConjetura(h, false)).toMatch(/^Esta no estaba cerca/)
  })
  it('pocas piezas o sin repetidas', () => {
    expect(textoConjetura({ ...base, grupoN: 40 }, null)).toMatch(/^Pocas piezas/)
    expect(textoConjetura({ ...base, grupoP0: 0 }, null)).toMatch(/no salió por esta causa/)
    expect(textoConjetura({ ...base, grupoP0: 2, repDet: 0 }, null)).toMatch(/^Sin conjetura/)
  })
  it('«1 de cada N» y, sobre la mitad, «N de cada 10»', () => {
    expect(unoDeCada(133 / 680)).toBe('1 de cada 5')
    expect(unoDeCada(331 / 381)).toBe('9 de cada 10')
    expect(unoDeCada(1 / 1500)).toBe('1 de cada 1.500')
  })
})

describe('contextoFoto', () => {
  it('vecinas y rango de su destino ±30 min, y vuelve igual desde el texto', () => {
    const reales = [
      ...[1000, 1200, 1400, 1600, 1800].map((g, i) => pieza(i, { pesoKg: g / 1000, gate: 1, calibre: '2 - 4 LB' })),
      pieza(10, { pesoKg: 1.67, gate: 0 }),
      pieza(10, { pesoKg: 3.77, gate: 8 }),
      pieza(4000, { pesoKg: 1.9, gate: 1, calibre: '2 - 4 LB' }),
    ]
    const c = contextoFoto(reales, 5, [{ gate: 1, calibre: '2 - 4 LB', calidad: 'Premium' }])
    expect(c).toEqual({ ant: { s: 6, g: 1800, gate: 1 }, sig: { s: 0, g: 3770, gate: 8 }, lo: 1000, hi: 1800 })
    expect(deTextoContexto(textoContexto(c))).toEqual(c)
  })
  it('sin destino ni vecina anterior: rango vacío', () => {
    const c = contextoFoto([pieza(0, { gate: 0 })], 0, [])
    expect(c).toEqual({ ant: null, sig: null, lo: 0, hi: 0 })
    expect(deTextoContexto(textoContexto(c))).toEqual(c)
    expect(deTextoContexto('')).toBeNull()
  })
})
