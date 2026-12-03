import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ACR_BAADER_142, EVENTOS_BAADER_142 } from '@/pages/dev/arbolFallasDemo'
import { armarArboles } from '@/services/acr/arbolFallas'

vi.mock('@/services/acr/acrFirestore', () => ({
  listarAcrsConCache: vi.fn(),
  listarEventosRecientes: vi.fn(),
}))
vi.mock('@/services/acr/arbolFirestore', () => ({
  listarArbolesConCache: vi.fn(async () => []),
  guardarArbol: vi.fn(),
}))
vi.mock('@/services/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/store', () => ({ useAuthStore: (sel: (s: { user: null }) => unknown) => sel({ user: null }) }))
const esPC = vi.hoisted(() => ({ valor: true }))
vi.mock('@/hooks/useEsPC', () => ({ useEsPC: () => esPC.valor }))

import { ArbolFallasVista } from '../ArbolFallasCard'

const ARBOLES = armarArboles([ACR_BAADER_142], EVENTOS_BAADER_142)

afterEach(() => cleanup())

describe('ArbolFallasVista · diagrama de PC', () => {
  it('en PC dibuja el diagrama: evento tope, compuerta O y una caja por causa', () => {
    esPC.valor = true
    render(<ArbolFallasVista arboles={ARBOLES} />)
    expect(screen.getByTestId('diagrama-tope')).toBeTruthy()
    expect(screen.getByText('Compuerta O')).toBeTruthy()
    expect(screen.getByText(/Para explicar la falla en una reunión/)).toBeTruthy()
    expect(screen.getAllByText('Sin barrera')).toHaveLength(2)
    expect(screen.getByText('Barrera pendiente')).toBeTruthy()
  })

  it('en celular no hay diagrama: queda la lista', () => {
    esPC.valor = false
    render(<ArbolFallasVista arboles={ARBOLES} />)
    expect(screen.queryByTestId('diagrama-tope')).toBeNull()
    expect(screen.getByText('Compuerta O: basta una de las causas')).toBeTruthy()
    expect(screen.getByText(/Para el día a día y el celular/)).toBeTruthy()
  })

  it('el selector cambia a la matriz: una fila por causa con fuerza, hecha y verificación', () => {
    esPC.valor = false
    render(<ArbolFallasVista arboles={ARBOLES} />)
    fireEvent.click(screen.getByText('Matriz'))
    const matriz = screen.getByTestId('matriz-barreras')
    expect(matriz.querySelectorAll('tbody tr')).toHaveLength(3)
    expect(screen.getByText(/Para la revisión semanal/)).toBeTruthy()
    expect(screen.getByText('Fuerte')).toBeTruthy()
    expect(screen.getByText('Ninguna')).toBeTruthy()
    fireEvent.click(screen.getByText('Diagrama'))
    expect(screen.getByTestId('diagrama-tope')).toBeTruthy()
    expect(screen.queryByTestId('matriz-barreras')).toBeNull()
  })

  it('el ejemplo se abre a pedido, trae la guía de 6 pasos y no cambia la cifra de la planta', () => {
    esPC.valor = false
    render(<ArbolFallasVista arboles={ARBOLES} />)
    expect(screen.queryByText('Falla el rodamiento del motor de la bomba de agua de lavado')).toBeNull()
    fireEvent.click(screen.getByText('Ver ejemplo'))
    expect(screen.getByText('Falla el rodamiento del motor de la bomba de agua de lavado')).toBeTruthy()
    expect(screen.getByText('Con barrera')).toBeTruthy()
    expect(screen.getByText('5. Una acción por causa')).toBeTruthy()
    expect(screen.getByText('1 de 5 caminos cortados por una barrera')).toBeTruthy()
    expect(screen.getByText('Y · tienen que darse juntas')).toBeTruthy()
    expect(screen.getByText('Historial')).toBeTruthy()
    // La cifra de la planta (etapa 1) no cambia por el ejemplo.
    expect(screen.getByText('0 de 3 ramas con barrera')).toBeTruthy()
    fireEvent.click(screen.getByText('Ocultar ejemplo'))
    expect(screen.queryByText('Con barrera')).toBeNull()
  })
})
