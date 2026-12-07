import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@/services/firestoreTracked', () => ({ collection: () => null, onSnapshot: () => () => {}, doc: () => null, setDoc: async () => {}, serverTimestamp: () => 0 }))
vi.mock('@/services/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('@/services/grader/graderDatosHasta', () => ({ useSesionFirebase: () => 'con' }))

const { LogDelLectorVista } = await import('../LogDelLector')

afterEach(cleanup)

const P = Date.parse('2026-12-07T05:19:00.000Z')
const AHORA = P + 2 * 60_000

function lector(version = 'e1.16.1') {
  return {
    equipo: 'CH-MANT-P07', linea: 'chonchi', ultimoLatidoMs: AHORA - 60_000, leidoEn: '2026-12-07 02:20:00', informe: 'pieza',
    estado: { version },
  }
}

function pintar(o: Partial<React.ComponentProps<typeof LogDelLectorVista>> = {}) {
  const onPedir = vi.fn()
  render(<LogDelLectorVista lector={lector() as never} ahoraMs={AHORA} pedidoEnMs={null} respuesta={null} ocupado={false} error={null} onPedir={onPedir} {...o} />)
  return { onPedir }
}

describe('Log del lector (ficha del lector)', () => {
  it('pide el log hasta ahora o hasta la hora elegida', () => {
    const { onPedir } = pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Pedir log' }))
    expect(onPedir).toHaveBeenLastCalledWith('')
    fireEvent.change(screen.getByLabelText('Hasta qué hora (hora de planta)'), { target: { value: '2026-12-07T02:45' } })
    fireEvent.click(screen.getByRole('button', { name: 'Pedir log' }))
    expect(onPedir).toHaveBeenLastCalledWith('2026-12-07 02:45')
  })

  it('con un lector anterior a e1.16.1 no deja pedir y dice qué publicar', () => {
    pintar({ lector: lector('e1.16') as never })
    expect((screen.getByRole('button', { name: 'Pedir log' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/publica la e1\.16\.1/)).toBeTruthy()
  })

  it('mientras espera respuesta no deja pedir otra vez; al llegar muestra las líneas', () => {
    pintar({ pedidoEnMs: P })
    expect(screen.getByText('Pedido')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Pedir log' }) as HTMLButtonElement).disabled).toBe(true)
    cleanup()
    pintar({
      pedidoEnMs: P,
      respuesta: { pedido: new Date(P).toISOString(), hasta: '2026-12-07 02:45', lineas: ['2026-12-07 02:19:40 recuperar: paso=6/6 recuperado'], recibidoMs: P + 60_000 },
    })
    expect(screen.getByText('Recibido')).toBeTruthy()
    expect(screen.getByText(/recuperar: paso=6\/6 recuperado/)).toBeTruthy()
    expect(screen.getByText(/1 líneas hasta 2026-12-07 02:45/)).toBeTruthy()
  })
})
