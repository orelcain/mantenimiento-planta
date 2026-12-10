/**
 * El detalle por pieza del P0 (Orel, 09-12-2026): lo que `p0ComoGrader` publica en `pp` y lo que la hoja lee de vuelta
 * (`piezasDe`), el minuto a minuto (`minutosDe`) y la pila de vistas (`vistaDe`, `pilaVigente`).
 */
import { describe, expect, it } from 'vitest'
import type { PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { TURNOS_REALES, turnoReal } from '@/services/grader/espejo/__fixtures__/turnosReales'
import { clasificarP0, type PiezaP0 } from '@/services/grader/espejo/motivoP0'
import { CON_GATE, CON_GATE_CIERRE, FUERA_CALIBRE, FUERA_CALIDAD, p0ComoGrader, piezasPublicadas, TOPE_PIEZAS_P0, type FilaPieza, type GateRecibe, type P0Grader } from '../p0Grader'
import { cuentaDe, idHora, idMinuto, idPieza, MOTIVO_FOTO, MOTIVO_SETEO, minutosDe, piezaDe, piezasDe, piezasPublicadasDe, pilaVigente, vistaDe } from '../p0Detalle'

const MS0 = Date.parse('2026-12-07T09:00:00.000Z')
const M0 = MS0 / 60_000
const iso = (seg: number) => new Date(MS0 + seg * 1000).toISOString()
type Def = { seg: number; gate: number; kg: number | null; n?: number; calidad?: string; lote?: string; calibre?: string }
const pieza = ({ seg, gate, kg, n = 1, calidad = 'Premium', lote = 'L-1', calibre = '6-8 lb' }: Def): PiezaEspejo => ({
  ts: iso(seg), gate, cantidad: n, pesoKg: kg, calidad, calibre, lote, cadena: '',
  // Como en planta: Gate 0 sale «DESTINO FILETE · CONGELADO»; las gates, «HG · CONGELADO».
  producto: gate === 0 ? 'DESTINO FILETE' : 'HG', conservacion: 'CONGELADO',
}) as PiezaEspejo

/** Un turno de 20 min: gates 5, 8 y 12 cada minuto y siete filas de gate 0 con todo lo que puede traer una pieza. */
function turno(): { piezas: PiezaEspejo[]; p0: PiezaP0[]; g0: PiezaEspejo[] } {
  const gates = Array.from({ length: 20 }, (_, m) => [
    pieza({ seg: m * 60 + 1, gate: 5, kg: 3 + m / 100 }),
    pieza({ seg: m * 60 + 2, gate: 8, kg: 4.38 + m / 100 }),
    pieza({ seg: m * 60 + 3, gate: 12, kg: 5 + m / 100 }),
  ]).flat()
  const g0: PiezaEspejo[] = [
    pieza({ seg: 5 * 60 + 7, gate: 0, kg: 4.82, calidad: 'Premium', lote: '720.260.803' }),
    pieza({ seg: 5 * 60 + 31, gate: 0, kg: 9.5, n: 2, calidad: 'Industrial', lote: '720.260.803' }),
    pieza({ seg: 5 * 60 + 44, gate: 0, kg: null, calidad: '', lote: '' }),
    pieza({ seg: 12 * 60 + 2, gate: 0, kg: 1.2, calidad: 'CALIDAD D', lote: '720.260.804' }),
    pieza({ seg: 12 * 60 + 59, gate: 0, kg: null, calidad: 'Premium', lote: '720.260.804' }),
    pieza({ seg: 13 * 60, gate: 0, kg: 0, n: 0, calidad: 'Premium', lote: '720.260.804' }),
    pieza({ seg: 18 * 60 + 9, gate: 0, kg: 3.333, calidad: 'Premium', lote: '720.260.804' }),
  ]
  const piezas = [...gates, ...g0].sort((a, b) => (a.ts < b.ts ? -1 : 1))
  const motivos = [MOTIVO_SETEO, MOTIVO_SETEO, MOTIVO_FOTO, MOTIVO_SETEO, MOTIVO_FOTO, MOTIVO_SETEO, 'Too close or too long']
  const p0 = clasificarP0(piezas, null).porPieza.map((q, i): PiezaP0 => ({ ...q, motivo: motivos[i]! }))
  return { piezas, p0, g0 }
}

describe('pp: el detalle por pieza del P0, de ida y vuelta', () => {
  it('lo que p0ComoGrader codifica, piezasDe lo devuelve igual', () => {
    const { piezas, p0, g0 } = turno()
    const d = p0ComoGrader(piezas, p0)
    const todas = piezasPublicadasDe(d)!
    // La fila con cantidad 0 no es P0: no se publica.
    const esperadas = g0.filter((p) => p.cantidad > 0)
    expect(todas).toHaveLength(esperadas.length)
    todas.forEach((x, i) => {
      const p = esperadas[i]!
      expect(x.seg).toBe(Date.parse(p.ts) / 1000)
      expect(x.hhmmss).toBe(p.ts.slice(11, 19))
      expect(x.n).toBe(p.cantidad)
      expect(x.g).toBe(p.pesoKg ? Math.round((p.pesoKg * 1000) / p.cantidad) : null)
      expect(x.calidad).toBe(p.calidad)
      expect(x.lote).toBe(p.lote)
    })
    expect(todas.map((x) => x.cod.split('|')[0])).toEqual([MOTIVO_SETEO, MOTIVO_SETEO, MOTIVO_FOTO, MOTIVO_SETEO, MOTIVO_FOTO, 'Too close or too long'])
    // La causa es la misma que cuenta el `ev`: en cada minuto y cada código, las piezas suman lo de `cuentaDe`.
    for (const x of todas) {
      const m = Math.floor(x.seg / 60)
      expect(piezasDe(d, x.cod, m)!.reduce((s, q) => s + q.n, 0)).toBe(cuentaDe(d, x.cod, m, m))
    }
    // La fila de 2 piezas lleva el peso por pieza.
    expect(todas[1]).toMatchObject({ n: 2, g: 4750, hhmmss: '09:05:31', calidad: 'Industrial', lote: '720.260.803' })
    expect(d.ppCorte).toBeUndefined()
  })

  it('los campos del 09-12: calibre por peso, destino, otras gates, producto de Gate 0 y motivo estimado', () => {
    const { piezas, p0 } = turno()
    const todas = piezasPublicadasDe(p0ComoGrader(piezas, p0))!
    // El calibre de la PIEZA sale de su peso, no de la columna de Gate 0 («6-8 lb» en este turno de prueba).
    expect(todas.map((x) => x.calibre)).toEqual(['8-10 lb / 10-12 lb', '8-10 lb / 10-12 lb', '', '2-4 lb', '', '6-8 lb'])
    expect(todas.map((x) => x.producto)).toEqual(Array(6).fill('DESTINO FILETE · CONGELADO'))
    // Cada pieza del fixture trae motivo (no nulo): su origen es Matrix, aunque el dueño siga estimado (`clasificarP0` sin Puerta 0).
    expect(todas.map((x) => x.exacto)).toEqual(Array(6).fill(true))
    // Sin peso no se sabe adónde iba (null); 4,8 kg y 1,2 kg no tenían gate (ninguna); 3,3 kg Premium, las tres «6-8 lb Premium».
    expect(todas.map((x) => x.destino?.map((g) => g.gate) ?? null)).toEqual([[], [], null, [], null, [5, 8, 12]])
    const g: GateRecibe = { gate: 5, calibre: '6-8 lb', calidad: 'Premium', producto: 'HG · CONGELADO' }
    expect(todas[5]!.destino![0]).toEqual(g)
    expect(todas.every((x) => x.otras.length === 0)).toBe(true)
    expect(todas.map((x) => x.ord)).toEqual(Array(6).fill(0))
  })

  it('el origen del motivo: con motivo de Matrix aunque el dueño sea estimado, y sin motivo, estimado', () => {
    const { piezas, p0 } = turno()
    // Pieza 0: motivo de Matrix («Too close or too long») sin dueño reconocido (exacto false). Pieza 1: sin motivo de Matrix.
    const conMotivo = p0.map((q, i): PiezaP0 => (i === 0 ? { ...q, motivo: 'Too close or too long', exacto: false } : i === 1 ? { ...q, motivo: null, exacto: false } : q))
    const todas = piezasPublicadasDe(p0ComoGrader(piezas, conMotivo))!
    expect(todas[0]!.exacto).toBe(true)
    expect(todas[1]!.exacto).toBe(false)
  })

  it('ida y vuelta campo por campo, también con separadores dentro de los textos', () => {
    const gate = (n: number, calidad: string): GateRecibe => ({ gate: n, calibre: '8-10 lb', calidad, producto: 'HG · CONGELADO' })
    const filas: FilaPieza[] = [
      { seg: MS0 / 1000 + 7, c: 0, n: 1, g: 4820, calidad: 'Premium', lote: '720.260.803', calibre: '8-10 lb / 10-12 lb', destino: [gate(9, 'Premium'), gate(8, 'Premium')], otras: [gate(7, 'Industrial')], producto: 'DESTINO FILETE · CONGELADO', exacto: true },
      { seg: MS0 / 1000 + 7, c: 1, n: 2, g: 2410, calidad: 'Industrial', lote: '', calibre: '4-6 lb', destino: [], otras: [], producto: '', exacto: false },
      { seg: MS0 / 1000 + 9, c: 0, n: 1, g: 0, calidad: '', lote: '', calibre: '', destino: null, otras: [], producto: '', exacto: true },
      // Un `:`, una `,` o una `|` en un texto no puede correr las columnas de la fila.
      { seg: MS0 / 1000 + 70, c: 1, n: 1, g: 3000, calidad: 'Calidad: A, B', lote: 'L,1:2', calibre: '6-8 lb', destino: [{ gate: 4, calibre: '6-8 lb', calidad: 'P|Q', producto: 'HG: 1, 2' }], otras: [], producto: 'X:Y', exacto: true },
    ]
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, ev: '', cod: [MOTIVO_SETEO, MOTIVO_FOTO], ...piezasPublicadas(filas) }
    const todas = piezasPublicadasDe(d)!
    expect(todas).toHaveLength(filas.length)
    todas.forEach((x, i) => {
      const f = filas[i]!
      expect(x.seg).toBe(f.seg)
      expect(x.cod).toBe(d.cod![f.c])
      expect(x.n).toBe(f.n)
      expect(x.g).toBe(f.g > 0 ? f.g : null)
      expect(x.calidad).toBe(f.calidad)
      expect(x.lote).toBe(f.lote)
      expect(x.calibre).toBe(f.calibre)
      expect(x.producto).toBe(f.producto)
      expect(x.exacto).toBe(f.exacto)
      expect(x.otras).toEqual(f.otras)
    })
    // El destino vuelve ordenado por gate; null = sin dato, [] = ninguna.
    expect(todas[0]!.destino).toEqual([gate(8, 'Premium'), gate(9, 'Premium')])
    expect(todas[1]!.destino).toEqual([])
    expect(todas[2]!.destino).toBeNull()
    // Los separadores de la fila se vuelven espacio en `ppGate`; el resto de los textos va en su diccionario, intacto.
    expect(todas[3]!.destino).toEqual([{ gate: 4, calibre: '6-8 lb', calidad: 'P Q', producto: 'HG  1  2' }])
    // Dos filas en el mismo segundo se distinguen por su orden.
    expect(todas.map((x) => x.ord)).toEqual([0, 1, 0, 0])
    expect(piezaDe(d, MS0 / 1000 + 7, 1)?.calidad).toBe('Industrial')
    expect(piezaDe(d, MS0 / 1000 + 7, 2)).toBeNull()
  })

  it('una fila de la primera versión (6 campos, sin ppCalib) se lee igual y lo nuevo queda «sin dato»', () => {
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, ev: '', cod: [MOTIVO_SETEO], pp: '7:0::4820:0:0,9:0:2:0::', pp0: M0, ppCal: ['Premium'], ppLote: ['720.260.803'] }
    const [a, b] = piezasPublicadasDe(d)!
    expect(a).toEqual({ seg: MS0 / 1000 + 7, hhmmss: '09:00:07', cod: MOTIVO_SETEO, n: 1, g: 4820, calidad: 'Premium', lote: '720.260.803', ord: 0, calibre: '', destino: null, otras: [], producto: '', exacto: null, det: null, ctx: null })
    expect(b).toMatchObject({ n: 2, g: null, calidad: '', lote: '', destino: null, exacto: null })
  })

  it.each(TURNOS_REALES)('turno real %s: el destino sale de la misma cuenta que el detalle', (t) => {
    const piezas = turnoReal(t).piezas
    const todas = piezasPublicadasDe(p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza))!
    for (const x of todas) {
      const det = x.cod.split('|')[1]
      if (x.g == null) expect(x.destino).toBeNull()
      if (det === FUERA_CALIBRE) expect([x.destino, x.otras]).toEqual([[], []])
      if (det === FUERA_CALIDAD) expect(x.destino).toEqual([])
      if (det === CON_GATE || det === CON_GATE_CIERRE) expect(x.destino!.length).toBeGreaterThan(0)
      for (const g of x.destino ?? []) expect(g.calidad).toBe(x.calidad)
      for (const g of x.otras) expect(g.calidad).not.toBe(x.calidad)
    }
  })

  it('las piezas de fotocélula, que llegan sin peso, salen «sin peso» (g = null)', () => {
    const { piezas, p0 } = turno()
    const d = p0ComoGrader(piezas, p0)
    const fotos = piezasPublicadasDe(d)!.filter((x) => x.cod === MOTIVO_FOTO)
    expect(fotos).toHaveLength(2)
    for (const x of fotos) expect(x.g).toBeNull()
    expect(piezasDe(d, MOTIVO_FOTO, M0 + 5)!.map((x) => x.hhmmss)).toEqual(['09:05:44'])
  })

  it('un motivo junta sus detalles; un detalle solo los suyos; otro minuto, nada', () => {
    const { piezas, p0 } = turno()
    const d = p0ComoGrader(piezas, p0)
    const fuera = piezasDe(d, MOTIVO_SETEO, M0 + 5)!
    expect(fuera.map((x) => x.hhmmss)).toEqual(['09:05:07', '09:05:31'])
    for (const x of fuera) expect(piezasDe(d, x.cod, M0 + 5)!.some((q) => q.seg === x.seg)).toBe(true)
    expect(piezasDe(d, MOTIVO_SETEO, M0 + 6)).toEqual([])
  })

  it('lo publicado antes del 09-12 no trae pp: null, y nada se rompe', () => {
    const { piezas, p0 } = turno()
    const { pp: _pp, pp0: _pp0, ppCal: _c, ppLote: _l, ...viejo } = p0ComoGrader(piezas, p0)
    expect(piezasPublicadasDe(viejo)).toBeNull()
    expect(piezasDe(viejo, MOTIVO_SETEO, M0 + 5)).toBeNull()
  })

  it('un turno sin P0 publica pp vacío, no ausente', () => {
    const d = p0ComoGrader([pieza({ seg: 1, gate: 5, kg: 3 })], [])
    expect(d.pp).toBe('')
    expect(piezasPublicadasDe(d)).toEqual([])
  })

  it(`tope de ${TOPE_PIEZAS_P0}: quedan las más recientes y ppCorte dice cuántas faltan`, () => {
    const filas: FilaPieza[] = Array.from({ length: TOPE_PIEZAS_P0 + 5 }, (_, i) => ({ seg: MS0 / 1000 + i * 7, c: 0, n: 1, g: 4000, calidad: 'Premium', lote: 'L' }))
    const pub = piezasPublicadas(filas)
    expect(pub.ppCorte).toBe(5)
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, ev: '', cod: [MOTIVO_SETEO], ...pub }
    const todas = piezasPublicadasDe(d)!
    expect(todas).toHaveLength(TOPE_PIEZAS_P0)
    expect(todas[0]!.seg).toBe(MS0 / 1000 + 5 * 7)
  })

  /*
   * Techo de 85 KB: medido 80.055 bytes (40 por fila) el 09-12. Cabe: medido el 09-12 (`scripts/exportar-p0-local.cjs`), el documento
   * del monitor pesa 634 KB con 6 turnos de historial y `vivo/grader` 26 KB, de 1 MiB; 634 + 80 de `live` quedan bajo el tope, y del
   * historial la guardia `functions/tamanoDocumento.js` quita los `pp*` del más antiguo hacia el más nuevo pasados 900 KB. Un turno
   * real trae 200 a 600 piezas de P0 (de 7 a 20 KB, test de abajo): 2.000 es holgura, no lo normal.
   */
  it(`${TOPE_PIEZAS_P0} piezas codificadas, en el peor caso, pesan menos de 85 KB`, () => {
    // 12 h de turno, 12 códigos, filas de 2, pesos de 4 dígitos, 6 calidades, 40 lotes, 8 calibres, 3 productos y, en cada pieza,
    // 3 gates de destino y 3 de otra calidad entre 36 programas (12 gates × 3). El turno real del 09-12 trajo 1 a 3 gates de destino.
    const prog = (k: number): GateRecibe => ({ gate: 1 + (k % 12), calibre: `${k % 8}-${(k % 8) + 2} lb`, calidad: `Calidad ${k % 3}`, producto: 'DESTINO FILETE · FRESCO' })
    const filas: FilaPieza[] = Array.from({ length: TOPE_PIEZAS_P0 }, (_, i) => ({
      seg: MS0 / 1000 + Math.floor((i * 43_199) / TOPE_PIEZAS_P0), c: i % 12, n: 1 + (i % 2), g: 1000 + ((i * 37) % 8999), calidad: `Calidad ${i % 6}`, lote: `720.260.${800 + (i % 40)}`,
      calibre: `${i % 8}-${(i % 8) + 2} lb`, destino: [0, 1, 2].map((j) => prog(i + j * 12)), otras: [3, 4, 5].map((j) => prog(i + j * 12)), producto: `P ${i % 3} · CONGELADO`, exacto: i % 5 > 0,
    }))
    const bytes = new TextEncoder().encode(JSON.stringify(piezasPublicadas(filas))).length
    expect(bytes).toBeLessThan(85_000)
  })

  it.each(TURNOS_REALES)('turno real %s: cada minuto cuadra con el ev y se mide cuánto agrega', (t) => {
    const piezas = turnoReal(t).piezas
    const d = p0ComoGrader(piezas, clasificarP0(piezas, null).porPieza)
    const todas = piezasPublicadasDe(d)!
    const enG0 = piezas.filter((p) => p.gate === 0 && p.cantidad > 0)
    expect(todas).toHaveLength(Math.min(enG0.length, TOPE_PIEZAS_P0))
    const minutos = new Set(todas.map((x) => `${Math.floor(x.seg / 60)}|${x.cod}`))
    for (const k of minutos) {
      const [m, cod] = [Number(k.slice(0, k.indexOf('|'))), k.slice(k.indexOf('|') + 1)]
      expect(piezasDe(d, cod, m)!.reduce((s, q) => s + q.n, 0)).toBe(cuentaDe(d, cod, m, m))
    }
    const { pp, pp0, ppCal, ppLote, ppCalib, ppGate, ppProd, ppCorte } = d
    // Medido el 09-12 con los 11 campos: 205 filas → 6.841 bytes, 256 → 8.158 y 605 → 19.321 (con 6 campos eran 3.750, 4.563 y
    // 10.818). El turno real del 09-12 (Turno 2): 337 filas → 9.811. Unos 30 bytes por fila más ~1,5 KB de diccionarios (`ppGate`).
    // 10-12, con la marca de detención y el contexto de las no leídas (~30 bytes cada una): 256 → 9.734 y 605 → 23.271.
    const bytes = new TextEncoder().encode(JSON.stringify({ pp, pp0, ppCal, ppLote, ppCalib, ppGate, ppProd, ppCorte })).length
    expect(bytes).toBeLessThan(todas.length * 44 + 1500)
  })
})

describe('minutosDe: el minuto a minuto de una clave', () => {
  const d: P0Grader = {
    tramos: [], pz: [], kg: [], est: 0,
    motivos: [{ r: MOTIVO_SETEO, n: [], det: [{ r: 'Fuera de calidad', n: [] }, { r: 'Fuera de calibre', n: [] }] }, { r: MOTIVO_FOTO, n: [] }],
    cod: [`${MOTIVO_SETEO}|Fuera de calibre`, `${MOTIVO_SETEO}|Fuera de calidad`, MOTIVO_FOTO],
    ev: `${M0 + 7}:0:1,${M0 + 7}:1:2,${M0 + 3}:2:1,${M0 + 3}:1:1,${M0 + 70}:1:4`,
  }

  it('en orden cronológico, con el reparto en el orden del motivo', () => {
    const ms = minutosDe(d, MOTIVO_SETEO, M0, M0 + 59)
    expect(ms.map((x) => x.hhmm)).toEqual(['09:03', '09:07'])
    expect(ms[1]).toEqual({ m: M0 + 7, hhmm: '09:07', n: 3, partes: [{ r: 'Fuera de calidad', n: 2 }, { r: 'Fuera de calibre', n: 1 }] })
  })

  it('un detalle o un motivo sin detalles no reparte; fuera del rango no hay nada', () => {
    expect(minutosDe(d, `${MOTIVO_SETEO}|Fuera de calidad`, M0, M0 + 59).map((x) => [x.n, x.partes.length])).toEqual([[1, 0], [2, 0]])
    expect(minutosDe(d, MOTIVO_FOTO, M0, M0 + 59)).toEqual([{ m: M0 + 3, hhmm: '09:03', n: 1, partes: [] }])
    expect(minutosDe(d, MOTIVO_SETEO, M0 + 8, M0 + 69)).toEqual([])
  })
})

describe('la pila de vistas', () => {
  const k = Math.floor(M0 / 60)

  it('vistaDe lee lo que escriben idHora e idMinuto, también con un detalle', () => {
    const det = `${MOTIVO_SETEO}|Fuera de calidad`
    expect(vistaDe(det)).toEqual({ tipo: 'clave', clave: det })
    expect(vistaDe(idHora(det, k))).toEqual({ tipo: 'hora', clave: det, k })
    expect(vistaDe(idMinuto(MOTIVO_FOTO, M0 + 7))).toEqual({ tipo: 'minuto', clave: MOTIVO_FOTO, m: M0 + 7 })
    expect(vistaDe(idPieza(det, MS0 / 1000 + 427, 1))).toEqual({ tipo: 'pieza', clave: det, seg: MS0 / 1000 + 427, ord: 1 })
  })

  it('pilaVigente: una pieza vale mientras su minuto esté en el rango y siga publicada', () => {
    const det = `${MOTIVO_SETEO}|Fuera de calidad`
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, cod: [det], ev: `${M0 + 7}:0:1`, ...piezasPublicadas([{ seg: MS0 / 1000 + 427, c: 0, n: 1, g: 4000, calidad: 'D', lote: '' }]) }
    const pila = [MOTIVO_SETEO, idMinuto(MOTIVO_SETEO, M0 + 7), idPieza(det, MS0 / 1000 + 427, 0)]
    expect(pilaVigente(pila, [M0, M0 + 59], d)).toEqual(pila)
    expect(pilaVigente(pila, [M0 + 8, M0 + 59], d)).toEqual([MOTIVO_SETEO])
    // Ya no publicada (el tope la corrió): vuelve al minuto.
    expect(pilaVigente([...pila.slice(0, 2), idPieza(det, MS0 / 1000 + 427, 1)], [M0, M0 + 59], d)).toEqual(pila.slice(0, 2))
  })

  it('pilaVigente corta desde la hora o el minuto que quedó fuera o sin P0: vuelve a la vista del motivo', () => {
    // P0 de «Fuera de límites» a las 09:07 y a las 09:40.
    const d: P0Grader = { tramos: [], pz: [], kg: [], motivos: [], est: 0, cod: [`${MOTIVO_SETEO}|Fuera de calidad`], ev: `${M0 + 7}:0:1,${M0 + 40}:0:2` }
    const pila = [MOTIVO_SETEO, idHora(MOTIVO_SETEO, k), idMinuto(MOTIVO_SETEO, M0 + 7)]
    expect(pilaVigente(pila, [M0, M0 + 119], d)).toEqual(pila)
    // Desde las 09:30 la hora aún tiene P0 (09:40), pero el minuto 09:07 quedó fuera.
    expect(pilaVigente(pila, [M0 + 30, M0 + 119], d)).toEqual(pila.slice(0, 2))
    // Desde las 09:45 la hora toca el rango, pero sin P0: no se deja una hora vacía.
    expect(pilaVigente(pila, [M0 + 45, M0 + 119], d)).toEqual([MOTIVO_SETEO])
    expect(pilaVigente(pila, [M0 + 60, M0 + 119], d)).toEqual([MOTIVO_SETEO])
    expect(pilaVigente(pila, null, d)).toEqual([MOTIVO_SETEO])
    // El camino literal se conserva: un minuto abierto desde «Minutos más altos» queda sobre el motivo.
    expect(pilaVigente([MOTIVO_SETEO, idMinuto(MOTIVO_SETEO, M0 + 7)], [M0, M0 + 119], d)).toHaveLength(2)
  })
})
