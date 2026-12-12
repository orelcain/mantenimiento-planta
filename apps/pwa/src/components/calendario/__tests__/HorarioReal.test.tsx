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


describe('HorarioReal', () => {
  it('lee la línea de la máquina y aplica la semana conservando la capa de Mantención', async () => {
    cargar.mockImplementation(async (_linea: string, lunes: Date) => {
      const ini = new Date(lunes.getTime() + 9.25 * 3_600_000)
      return { tramos: [{ inicio: ini, fin: new Date(ini.getTime() + 8 * 3_600_000) }], turnos: 1 }
    })
    const m = maquinaNueva('baader142-n1', 'Baader 142 · N1')
    const onAplicar = vi.fn()
    render(<HorarioReal maquina={m} onAplicar={onAplicar} />)

    expect(cargar).toHaveBeenCalledWith('chonchi', expect.any(Date))
    const boton = await screen.findByRole('button', { name: /Aplicar a Baader 142/ })
    await waitFor(() => expect((boton as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(boton)

    const aplicada = onAplicar.mock.calls[0]![0]
    expect(aplicada.semana[0].areas.slice(111, 112)).toBe('P') // 09:15
    expect(aplicada.semana[0].areas.slice(207, 231)).toBe('H'.repeat(24)) // 17:15–19:15
    expect(aplicada.semana[1].areas).toBe('0'.repeat(288))
    expect(aplicada.semana.map((d: { mant: string }) => d.mant)).toEqual(m.semana.map((d) => d.mant))
  })

  it('sin turnos esa semana no deja aplicar', async () => {
    cargar.mockResolvedValue({ tramos: [], turnos: 0 })
    render(<HorarioReal maquina={maquinaNueva('baader200', 'Baader 200')} onAplicar={vi.fn()} />)
    expect(await screen.findByText(/no tiene turnos con producción/)).toBeTruthy()
    expect((screen.getByRole('button', { name: /Aplicar a/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('una máquina sin línea arranca en el horario de planta y no lee Shoplogix', () => {
    render(<HorarioReal maquina={maquinaNueva('zunchadora', 'Zunchadora')} onAplicar={vi.fn()} />)
    expect(cargar).not.toHaveBeenCalled()
    expect((screen.getByRole('button', { name: /Aplicar a Zunchadora/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('error de lectura se dice, no se traga', async () => {
    cargar.mockResolvedValue(null)
    render(<HorarioReal maquina={maquinaNueva('gea', 'GEA')} onAplicar={vi.fn()} />)
    expect(await screen.findByText(/No se pudo leer Shoplogix/)).toBeTruthy()
  })

})
