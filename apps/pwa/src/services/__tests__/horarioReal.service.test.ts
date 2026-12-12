import { describe, it, expect, vi, afterEach } from 'vitest'
import { CHONCHI_EVISCERADORAS } from '../shoplogix/shoplogixMachines'

const padres = vi.fn()
const estados = vi.fn()
vi.mock('../shoplogix/shoplogixShift.service', () => ({
  listShoplogixShiftParentsForRange: (...a: unknown[]) => padres(...a),
  listShiftMachineStates: (...a: unknown[]) => estados(...a),
}))

import { cargarSemanaShoplogix } from '../horarioReal.service'

const w = (iso: string) => new Date(`${iso}Z`)
const LUNES = w('2026-12-07T00:00:00')
const N1 = CHONCHI_EVISCERADORAS[0]!.machineid
const N2 = CHONCHI_EVISCERADORAS[1]!.machineid

function padre(dateKey: string, shiftId: string, ini: string, fin: string) {
  return {
    dateKey, shiftId,
    effectiveStart: w(`${dateKey}T${ini}:00`), effectiveEnd: w(`${dateKey}T${fin}:00`),
    officialStart: null, officialEnd: null, scheduledStart: null, scheduledEnd: null,
  }
}

afterEach(() => {
  padres.mockReset()
  estados.mockReset()
})

describe('cargarSemanaShoplogix', () => {
  it('usa la última pieza de la máquina y cae a la ventana de la línea si no hay estados', async () => {
    padres.mockResolvedValue([padre('2026-12-07', 'dia', '09:15', '19:30'), padre('2026-12-08', 'dia', '09:15', '17:15')])
    estados.mockImplementation(async (_p: string, id: string) =>
      id.startsWith('2026-12-07')
        ? [
            { machineid: N1, states: [{ startAt: w('2026-12-07T09:20:00'), endAt: w('2026-12-07T18:05:00'), type: 'uptime', reason: '' }] },
            { machineid: N2, states: [{ startAt: w('2026-12-07T09:20:00'), endAt: w('2026-12-07T19:30:00'), type: 'uptime', reason: '' }] },
          ]
        : null,
    )

    const r = await cargarSemanaShoplogix('baader142-n1', LUNES)

    expect(padres).toHaveBeenCalledWith('2026-12-06', '2026-12-13', 'chonchi')
    expect(r?.turnos).toBe(2)
    expect(r?.conUltimaPieza).toBe(1)
    // N1 terminó 18:05 aunque la línea siguió hasta 19:30 con N2.
    expect(r?.tramos[0]).toEqual({ inicio: w('2026-12-07T09:20:00'), fin: w('2026-12-07T18:05:00') })
    expect(r?.tramos[1]).toEqual({ inicio: w('2026-12-08T09:15:00'), fin: w('2026-12-08T17:15:00') })
  })

  it('máquina con estados pero sin producir ese turno queda libre', async () => {
    padres.mockResolvedValue([padre('2026-12-07', 'dia', '09:15', '17:15')])
    estados.mockResolvedValue([
      { machineid: N1, states: [{ startAt: w('2026-12-07T09:15:00'), endAt: w('2026-12-07T17:15:00'), type: 'downtime', reason: 'Mantención' }] },
    ])
    const r = await cargarSemanaShoplogix('baader142-n1', LUNES)
    expect(r).toEqual({ tramos: [], colaciones: [], turnos: 1, conUltimaPieza: 1 })
  })

  it('null si la máquina no tiene línea o falla la lectura de los turnos', async () => {
    expect(await cargarSemanaShoplogix('zunchadora', LUNES)).toBeNull()
    padres.mockResolvedValue(null)
    expect(await cargarSemanaShoplogix('gea', LUNES)).toBeNull()
  })
})
