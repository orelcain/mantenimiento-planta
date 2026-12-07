import { describe, expect, it } from 'vitest'
import fx from './fixtureEviscerado0512.json'
import { DEDUCIDA, HOJAS, alMismoTiempo, categoriaDeCausa, dondeConCausas, hojasCortas, imputacionDe, lineaTarjeta, porCausa, type Imputacion } from '../causasParos'
import { dondeSeFueron, hhmmss } from '../tarjetasEvDatos'

/** Como lo muestra la tarjeta. */
const dec = (n: number) => n.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const CERO = Date.parse('2026-12-07T00:00:00.000Z')
const RAZONES = ['Detencion', 'Micro Detencion', 'COLACION', 'RETRASO ASEO']
/** [máquina, segundos desde el inicio, duración, razón] */
type E = [number, number, number, number?]
const turno = (evs: E[], { horas = 7.25, cerrado = false, ini = CERO, imputaciones = [] as Imputacion[], nMaquinas = 3 } = {}) => {
  const args = {
    stopEvents: evs.map(([m, f, s, r = 0]) => ({ m, f: new Date(ini + f * 1000).toISOString(), s, r })),
    stopReasons: RAZONES, nMaquinas, iniMs: ini, finMs: ini + horas * 3_600_000, cerrado, imputaciones,
  }
  const d = dondeConCausas(args)
  // Los minutos cuadran siempre: deducir o imputar no agrega ni quita.
  expect(d.totalMin).toBeCloseTo(dondeSeFueron(args).totalMin, 6)
  expect(Object.values(d.porTipo).reduce((s, x) => s + x.min, 0)).toBeCloseTo(d.totalMin, 6)
  expect(porCausa(d.paros).reduce((s, g) => s + g.min, 0)).toBeCloseTo(d.totalMin, 6)
  return d
}
const grupos = (d: ReturnType<typeof turno>) => porCausa(d.paros).map((g) => [g.nombre, g.n, Number(dec(g.min).replace(',', '.'))])

const CASO: E[] = [
  [0, 0, 621], [1, 0, 606], [2, 0, 606], [1, 5587, 285], [1, 5887, 240], [2, 6832, 195],
  [2, 681, 15, 1], [0, 771, 15, 1], [1, 831, 30, 1], [2, 891, 15, 1], [0, 5902, 15, 1], [2, 6607, 15, 1], [0, 7387, 15, 1], [2, 7627, 15, 1],
]

describe('el 07-12 Turno 1 a las 02:17 (caso real)', () => {
  const d = turno(CASO, { horas: 2.29 })
  it('30,6 de inicio tardío, 12,0 sin causa y 2,3 de micro', () => {
    expect(dec(d.totalMin)).toBe('44,8')
    expect(grupos(d)).toEqual([['Inicio de turno tardío', 3, 30.6], ['Sin causa', 3, 12], ['Micro detenciones', 8, 2.3]])
    expect(dec(d.lineaEntera.min)).toBe('10,1')
    expect(lineaTarjeta(d, dec)).toBe('inicio tardío 30,6 · sin causa 12,0')
  })
  it('se ofrece aplicar a las otras dos Baader', () => {
    expect(alMismoTiempo(d.paros, d.paros[0]!).map((p) => p.maquina)).toEqual([1, 2])
  })
})

describe('inicio de turno tardío', () => {
  it('la que parte más de 5 min después de la primera deja el exceso sin causa', () => {
    const d = turno([[0, 0, 600], [1, 0, 600], [2, 0, 1500]])
    expect(grupos(d)).toEqual([['Inicio de turno tardío', 3, 35], ['Sin causa', 1, 10]])
    expect(d.paros.filter((p) => p.maquina === 2).map((p) => [hhmmss(p.desdeMs), p.tipo])).toEqual([['00:00:00', 'deducida'], ['00:15:00', 'sinCausa']])
  })
  it('no se deduce si una anduvo desde el inicio o si una tiene causa', () => {
    expect(grupos(turno([[0, 0, 600], [1, 0, 600]]))).toEqual([['Sin causa', 2, 20]])
    expect(grupos(turno([[0, 0, 600], [1, 0, 600], [2, 0, 600, 3]]))).toEqual([['Retraso aseo', 1, 10], ['Sin causa', 2, 20]])
    expect(grupos(turno([[0, 60, 600], [1, 60, 600], [2, 60, 600]]))).toEqual([['Sin causa', 3, 30]])
  })
  it('paros seguidos son la misma detención', () => {
    expect(grupos(turno([[0, 0, 300], [0, 300, 300], [1, 0, 600], [2, 0, 600]]))).toEqual([['Inicio de turno tardío', 4, 30]])
  })
  it('un turno cerrado en que ninguna partió no es un atraso', () => {
    expect(grupos(turno([[0, 0, 3600], [1, 0, 3600], [2, 0, 3600]], { horas: 1, cerrado: true }))).toEqual([['Sin causa', 3, 180]])
  })
})

describe('colación', () => {
  const a = 90 * 60 // 01:30
  it('las 3 detenidas 60 min entre 00:30 y 03:30', () => {
    expect(grupos(turno([[0, a, 3600], [1, a + 60, 3600], [2, a - 60, 3600]]))).toEqual([['Colación', 3, 180]])
  })
  it('ni más corta de 45, ni más larga de 90, ni fuera de hora', () => {
    for (const [s, f] of [[40 * 60, a], [95 * 60, a], [3600, 5 * 3600]]) {
      expect(grupos(turno([[0, f!, s!], [1, f!, s!], [2, f!, s!]]))[0]![0]).toBe('Sin causa')
    }
  })
  it('de día, entre 12:30 y 14:30, y se junta con la de Shoplogix', () => {
    const ini = Date.parse('2026-12-05T07:15:00.000Z')
    const f = 5.5 * 3600 // 12:45
    const d = turno([[0, f, 3600], [1, f, 3600], [2, f, 3600], [0, 600, 1200, 2]], { ini, horas: 9 })
    expect(grupos(d)).toEqual([['Colación', 4, 200]])
    expect(porCausa(d.paros)[0]!.deducidas).toBe(3)
  })
})

describe('término anticipado', () => {
  const evs: E[] = [[0, 7 * 3600, 900], [1, 7 * 3600 + 120, 780], [2, 6 * 3600, 4500]]
  it('solo con el turno cerrado; lo anterior a 5 min de la última queda sin causa', () => {
    expect(grupos(turno(evs))).toEqual([['Sin causa', 3, 103]])
    // La última en parar lo hizo a las 07:02: la tercera cuenta desde las 06:57.
    expect(grupos(turno(evs, { cerrado: true }))).toEqual([['Término anticipado', 3, 46], ['Sin causa', 1, 57]])
  })
  it('el 05-12 real: 14:50 a 15:00', () => {
    const L = fx.live
    const d = dondeConCausas({ stopEvents: L.stopEvents, stopReasons: L.stopReasons, nMaquinas: 3, iniMs: Date.parse(L.scheduledStart), finMs: Date.parse(L.scheduledEnd), cerrado: true })
    expect(dec(d.totalMin)).toBe('251,3')
    expect(porCausa(d.paros).map((g) => g.nombre)).toEqual(['Colación', 'Término anticipado', 'Reunión inicio turno', 'Ejercicio compensatorio - Paro', 'Sin causa', 'Micro detenciones'])
    expect(Math.min(...d.paros.filter((p) => p.deducida === 'termino').map((p) => p.desdeMs))).toBeGreaterThanOrEqual(Date.parse('2026-12-05T14:45:50.000Z'))
  })
})

describe('imputar', () => {
  const imp = (maquina: number, desde: number, min: number, causa = 'Retraso aseo'): Imputacion => ({ maquina, desdeMs: CERO + desde * 1000, min, causa })
  it('el monitor manda sobre lo deducido y no cambia las otras Baader ni los índices', () => {
    const sin = turno(CASO)
    const d = turno(CASO, { imputaciones: [imp(0, 0, 10.4)] })
    expect(d.paros[0]).toMatchObject({ tipo: 'imputada', causa: 'Retraso aseo', deducida: 'inicio' })
    expect(d.porTipo.deducida.n).toBe(2)
    expect(d.paros.map((p) => [p.maquina, p.desdeMs])).toEqual(sin.paros.map((p) => [p.maquina, p.desdeMs]))
  })
  it('Shoplogix manda sobre el monitor, y la del monitor queda a la vista', () => {
    const d = turno([[0, 600, 600, 2]], { imputaciones: [imp(0, 600, 10)] })
    expect(d.paros[0]).toMatchObject({ tipo: 'programada', causa: 'COLACION', causaMonitor: 'Retraso aseo' })
    expect(turno([[0, 600, 600, 3]], { imputaciones: [imp(0, 600, 10)] }).paros[0]!.causaMonitor).toBeUndefined()
  })
  it('una micro no toma la causa de otra detención', () => {
    expect(turno([[0, 600, 15, 1]], { imputaciones: [imp(0, 600, 10)] }).paros[0]!.tipo).toBe('micro')
  })
  it('si el inicio cambia o el paro se parte, se cruza por lo que coincide', () => {
    const p = { maquina: 0, evDesdeMs: CERO + 30_000, evMin: 10 }
    expect(imputacionDe([imp(0, 0, 10)], p)?.causa).toBe('Retraso aseo')
    expect(imputacionDe([imp(0, 0, 10)], { ...p, evDesdeMs: CERO + 300_000, evMin: 5 })).not.toBeNull()
    expect(imputacionDe([imp(0, 0, 10)], { ...p, evDesdeMs: CERO + 540_000 })).toBeNull()
    expect(imputacionDe([imp(1, 0, 10)], p)).toBeNull()
    expect(imputacionDe([imp(0, 0, 10, 'Otra'), imp(0, 30, 2)], p)?.causa).toBe('Retraso aseo')
  })
  it('un paro partido por lo deducido cuenta una vez al imputarlo', () => {
    const d = turno([[0, 0, 600], [1, 0, 600], [2, 0, 1500]], { imputaciones: [imp(2, 0, 25)] })
    expect(d.porTipo.imputada).toEqual({ n: 1, min: 25 })
  })
  it('las causas cortas existen en la lista y cada causa tiene su responsable', () => {
    const labels = HOJAS.map((h) => h.label)
    for (const deducida of ['inicio', 'termino', undefined] as const) for (const c of hojasCortas({ deducida })) expect(labels).toContain(c)
    expect(labels).not.toContain('Cuchillería dorsal')
    expect(['Motores', 'Colación', 'Falta MMPP', 'Retraso aseo', DEDUCIDA.inicio.causa].map(categoriaDeCausa)).toEqual(['mantencion', 'planificado', 'externo', 'operacion', 'operacion'])
  })
})
