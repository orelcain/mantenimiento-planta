import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react'
import { maquinaNueva } from '@/services/ruedaVentanas'

const cargar = vi.fn()
vi.mock('@/services/horarioReal.service', () => ({
  cargarSemanaShoplogix: (...a: unknown[]) => cargar(...a),
}))

import { HorarioReal } from '../HorarioReal'

afterEach(() => {
  cleanup()
  cargar.mockReset()
})

const H = 3_600_000

describe('HorarioReal', () => {
  it('lee Shoplogix a pedido y aplica la semana conservando la capa de Mantención', async () => {
    cargar.mockImplementation(async (_maquina: string, lunes: Date) => {
      const ini = new Date(lunes.getTime() + 9.25 * H)
      return {
        tramos: [{ inicio: ini, fin: new Date(ini.getTime() + 8 * H) }],
        colaciones: [{ inicio: new Date(lunes.getTime() + 13 * H), fin: new Date(lunes.getTime() + 13.75 * H) }],
        turnos: 1,
        conUltimaPieza: 1,
      }
    })
    const m = maquinaNueva('baader142-n1', 'Baader 142 · N1')
    const onAplicar = vi.fn()
    render(<HorarioReal maquina={m} onAplicar={onAplicar} />)

    // No lee al abrir: las lecturas se pagan solo cuando alguien las pide.
    expect(cargar).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: /Aplicar a Baader 142/ }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: 'Leer Shoplogix' }))
    expect(cargar).toHaveBeenCalledWith('baader142-n1', expect.any(Date))
    expect(await screen.findByText(/1 de 1 turnos con la última pieza de la máquina, 1 colaciones/)).toBeTruthy()

    const boton = screen.getByRole('button', { name: /Aplicar a Baader 142/ })
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton)

    const aplicada = onAplicar.mock.calls[0]![0]
    expect(aplicada.semana[0].areas.slice(111, 112)).toBe('P') // 09:15
    expect(aplicada.semana[0].areas.slice(156, 165)).toBe('X'.repeat(9)) // colación 13:00–13:45
    expect(aplicada.semana[0].areas.slice(207, 231)).toBe('H'.repeat(24)) // 17:15–19:15
    expect(aplicada.semana[1].areas).toBe('0'.repeat(288))
    expect(aplicada.semana.map((d: { mant: string }) => d.mant)).toEqual(m.semana.map((d) => d.mant))
  })

  it('sin producción de la máquina esa semana no deja aplicar', async () => {
    cargar.mockResolvedValue({ tramos: [], colaciones: [], turnos: 3, conUltimaPieza: 3 })
    render(<HorarioReal maquina={maquinaNueva('baader200', 'Baader 200')} onAplicar={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Leer Shoplogix' }))
    expect(await screen.findByText(/no tiene producción de esta máquina esa semana \(3 turnos leídos\)/)).toBeTruthy()
    expect((screen.getByRole('button', { name: /Aplicar a/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('una máquina sin línea arranca en el horario de planta y no lee Shoplogix', () => {
    render(<HorarioReal maquina={maquinaNueva('zunchadora', 'Zunchadora')} onAplicar={vi.fn()} />)
    expect(cargar).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Leer Shoplogix' })).toBeNull()
    expect((screen.getByRole('button', { name: /Aplicar a Zunchadora/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('error de lectura se dice, no se traga', async () => {
    cargar.mockResolvedValue(null)
    render(<HorarioReal maquina={maquinaNueva('gea', 'GEA')} onAplicar={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Leer Shoplogix' }))
    expect(await screen.findByText(/No se pudo leer Shoplogix/)).toBeTruthy()
  })

  it('cambiar de semana olvida lo leído', async () => {
    cargar.mockResolvedValue({ tramos: [], colaciones: [], turnos: 0, conUltimaPieza: 0 })
    render(<HorarioReal maquina={maquinaNueva('gea', 'GEA')} onAplicar={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: 'Leer Shoplogix' }))
    await screen.findByText(/0 turnos leídos/)
    fireEvent.click(screen.getByRole('button', { name: 'Semana anterior' }))
    expect(screen.queryByText(/turnos leídos/)).toBeNull()
    expect(screen.getByRole('button', { name: 'Leer Shoplogix' })).toBeTruthy()
  })
})
