import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ArbolAnidado } from '../ArbolAnidado'
import { EJEMPLO_COMPLETO } from '@/services/acr/arbolFallasEjemplo'

afterEach(() => cleanup())

describe('ArbolAnidado', () => {
  it('en esquema muestra las compuertas, el número de caminos y las causas previstas', () => {
    render(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="esquema" />)
    expect(screen.getByText('1 de 5 caminos cortados por una barrera')).toBeTruthy()
    expect(screen.getByText('Y · tienen que darse juntas')).toBeTruthy()
    // Tope, A y C combinan en O; B en Y.
    expect(screen.getAllByText('O · basta una de estas')).toHaveLength(3)
    expect(screen.getByText(/^Prevista · Latente/)).toBeTruthy()
    expect(screen.getByText('Con barrera')).toBeTruthy()
    expect(screen.getByText('Barrera pendiente')).toBeTruthy()
    expect(
      screen.getByText('2 evidencias: Foto del punto de engrase seco, Orden de trabajo del cambio de rodamiento'),
    ).toBeTruthy()
  })

  it('cambiar a matriz da una fila por causa básica (6 hojas)', () => {
    const { rerender } = render(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="esquema" />)
    rerender(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="matriz" />)
    const matriz = screen.getByTestId('matriz-arbol')
    expect(matriz.querySelectorAll('tbody tr')).toHaveLength(6)
    // La ruta de B1 y B2 es su evento intermedio.
    expect(screen.getAllByText('Contaminación del rodamiento')).toHaveLength(2)
  })

  it('el diagrama recursivo muestra las compuertas anidadas', () => {
    render(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="diagrama" />)
    expect(screen.getByTestId('diagrama-anidado')).toBeTruthy()
    expect(screen.getByText('Y · tienen que darse juntas')).toBeTruthy()
  })

  it('en modo editable ofrece Editar por cada causa, y lo avisa con el id del nodo', () => {
    const onEditar = vi.fn()
    render(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="esquema" editable onEditar={onEditar} />)
    const botones = screen.getAllByText('Editar')
    expect(botones).toHaveLength(10)
    fireEvent.click(botones[2] as HTMLElement)
    expect(onEditar).toHaveBeenCalledWith('A1')
  })

  it('sin modo editable no hay botones Editar y el historial va del más nuevo al más viejo', () => {
    render(<ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista="esquema" />)
    expect(screen.queryByText('Editar')).toBeNull()
    const historial = screen.getByTestId('historial-arbol').textContent ?? ''
    expect(historial.indexOf('v3 · 10-05-2026')).toBeGreaterThanOrEqual(0)
    expect(historial.indexOf('v3 · 10-05-2026')).toBeLessThan(historial.indexOf('v1 · 12-03-2026'))
  })
})
