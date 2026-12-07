import { describe, expect, it } from 'vitest'
import { entradaDesdeLive, graderDelTurno } from '../tarjetasEvEntrada'

/* 07-12: a las 00:11 del turno 1 el doc público traía el Grader del turno 2 del 05-12 (18.036 pz). */
describe('graderDelTurno', () => {
  const ini = '2026-12-07T00:00:00.000Z'
  const turno = { scheduledStart: ini, scheduledEnd: '2026-12-07T07:15:00.000Z' }
  const min = (iso: string) => ({ t0Min: Date.parse(iso) / 60_000 })
  it('descarta el resumen de un turno anterior', () => {
    expect(graderDelTurno({ piezas: 18036, min: min('2026-12-05T07:15:00.000Z') }, turno)).toBeNull()
  })
  it('acepta el de este turno, también si su primer minuto es algo antes del inicio programado', () => {
    const g = { piezas: 500, min: min('2026-12-07T00:12:00.000Z') }
    expect(graderDelTurno(g, turno)).toBe(g)
    const antes = { piezas: 10, min: min('2026-12-06T23:30:00.000Z') }
    expect(graderDelTurno(antes, turno)).toBe(antes)
  })
  it('sin resumen, null; un resumen v1 sin minutos o sin ventana se acepta tal cual', () => {
    expect(graderDelTurno(null, turno)).toBeNull()
    expect(graderDelTurno(undefined, turno)).toBeNull()
    const v1: { piezas: number; min?: null } = { piezas: 3 }
    expect(graderDelTurno(v1, turno)).toBe(v1)
    expect(graderDelTurno({ piezas: 3, min: min('2026-12-05T07:15:00.000Z') }, { ...turno, scheduledStart: null })).not.toBeNull()
  })
  it('rechaza el que empieza en el fin del turno o después', () => {
    expect(graderDelTurno({ min: min('2026-12-07T07:15:00.000Z') }, turno)).toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T15:00:00.000Z') }, turno)).toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T07:14:00.000Z') }, turno)).not.toBeNull()
  })
  it('con `finGrader` la ventana llega hasta ahí (hora extra y cola del Grader)', () => {
    const g = { min: min('2026-12-07T07:20:00.000Z') }
    expect(graderDelTurno(g, { ...turno, finGrader: '2026-12-07T07:30:00.000Z' })).toBe(g)
    expect(graderDelTurno(g, { ...turno, finGrader: null })).toBeNull()
  })
  it('turno nocturno que cruza la medianoche', () => {
    const noche = { scheduledStart: '2026-12-06T22:30:00.000Z', scheduledEnd: '2026-12-07T06:30:00.000Z' }
    expect(graderDelTurno({ min: min('2026-12-06T22:30:00.000Z') }, noche)).not.toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T01:00:00.000Z') }, noche)).not.toBeNull()
    expect(graderDelTurno({ min: min('2026-12-05T22:30:00.000Z') }, noche)).toBeNull()
    expect(graderDelTurno({ min: min('2026-12-06T14:30:00.000Z') }, noche)).toBeNull()
  })
  it('sin fin programado igual descarta el de otro turno: usa el planificado o 13 h', () => {
    const sinFin = { scheduledStart: ini, scheduledEnd: null }
    expect(graderDelTurno({ min: min('2026-12-05T07:15:00.000Z') }, sinFin)).toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T12:59:00.000Z') }, sinFin)).not.toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T13:00:00.000Z') }, sinFin)).toBeNull()
    expect(graderDelTurno({ min: min('2026-12-07T08:00:00.000Z') }, { ...sinFin, plannedEnd: '2026-12-07T08:00:00.000Z' })).toBeNull()
  })
  it('el fin es el del servidor: real si cerró, si no el planificado antes que el programado', () => {
    const t = { ...turno, plannedEnd: '2026-12-07T09:00:00.000Z', effectiveEnd: '2026-12-07T06:00:00.000Z' }
    const g = { min: min('2026-12-07T08:00:00.000Z') }
    expect(graderDelTurno(g, t)).toBe(g)
    expect(graderDelTurno(g, { ...t, shiftClosed: true })).toBeNull()
  })
})

/* 03-12, Turno 2: 16.974 pz en horario + 2.481 de hora extra; el Grader contó 22.678. */
it('con hora extra, las Baader de las tarjetas la incluyen: la manual es Grader − total', () => {
  const live = { scheduledStart: '2026-12-03T07:15:00.000Z', scheduledEnd: '2026-12-03T15:00:00.000Z', effectiveEnd: '2026-12-03T16:00:00.000Z', shiftClosed: true, shiftPieces: 16974, totalPieces: 19455, machines: [{ id: 'a', name: 'Ev 1', pieces: 19455 }] }
  const e = entradaDesdeLive({ live: live as never, dateKey: '2026-12-03', shiftId: 'Turno 2', serie: null, shiftStats: null, meta: null })
  expect(e?.baader).toBe(19455)
})
