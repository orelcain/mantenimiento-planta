import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { EditarNodoSheet } from '../EditarNodoSheet'
import { EJEMPLO_COMPLETO } from '@/services/acr/arbolFallasEjemplo'
import type { ArbolGuardado } from '@/services/acr/arbolEditable'

afterEach(() => cleanup())

const quien = { uid: 'u1', nombre: 'Mantención' }
const MOTIVO = 'Se corrige el texto tras la revisión'

function botonGuardar(version: number): HTMLButtonElement {
  return screen.getByRole('button', { name: `Guardar versión ${version}` }) as HTMLButtonElement
}

describe('EditarNodoSheet', () => {
  it('el guardado queda deshabilitado sin motivo y se habilita al escribirlo', () => {
    render(
      <EditarNodoSheet
        arbol={EJEMPLO_COMPLETO}
        nodoId="A1"
        modoInicial="editar"
        quien={quien}
        onGuardar={vi.fn(async () => {})}
        onCerrar={vi.fn()}
      />,
    )
    expect(botonGuardar(4).disabled).toBe(true)
    fireEvent.change(screen.getByPlaceholderText('Qué pasó para cambiar el árbol'), { target: { value: MOTIVO } })
    expect(botonGuardar(4).disabled).toBe(false)
  })

  it('con motivo llama onGuardar con la versión siguiente y el motivo en el historial', async () => {
    const onGuardar = vi.fn(async (_nuevo: ArbolGuardado) => {})
    const onCerrar = vi.fn()
    render(
      <EditarNodoSheet arbol={EJEMPLO_COMPLETO} nodoId="A1" modoInicial="editar" quien={quien} onGuardar={onGuardar} onCerrar={onCerrar} />,
    )
    fireEvent.change(screen.getByDisplayValue('El engrase dependía de que alguien se acordara'), {
      target: { value: 'El engrase lo hace el equipo' },
    })
    fireEvent.change(screen.getByPlaceholderText('Qué pasó para cambiar el árbol'), { target: { value: MOTIVO } })
    fireEvent.click(botonGuardar(4))

    await waitFor(() => expect(onGuardar).toHaveBeenCalledTimes(1))
    const nuevo = onGuardar.mock.calls[0]?.[0] as ArbolGuardado
    expect(nuevo.version).toBe(4)
    expect(nuevo.historial).toHaveLength(4)
    expect(nuevo.historial[3]).toMatchObject({ version: 4, motivo: MOTIVO, porUid: 'u1' })
    await waitFor(() => expect(onCerrar).toHaveBeenCalledTimes(1))
  })

  it('si el guardado falla, el error queda visible en la hoja', async () => {
    const onGuardar = vi.fn(async () => {
      throw new Error('Otra persona cambió el árbol. Recarga e intenta de nuevo.')
    })
    const onCerrar = vi.fn()
    render(
      <EditarNodoSheet arbol={EJEMPLO_COMPLETO} nodoId="A1" modoInicial="editar" quien={quien} onGuardar={onGuardar} onCerrar={onCerrar} />,
    )
    fireEvent.change(screen.getByDisplayValue('El engrase dependía de que alguien se acordara'), {
      target: { value: 'Texto nuevo' },
    })
    fireEvent.change(screen.getByPlaceholderText('Qué pasó para cambiar el árbol'), { target: { value: MOTIVO } })
    fireEvent.click(botonGuardar(4))
    expect(await screen.findByText('Otra persona cambió el árbol. Recarga e intenta de nuevo.')).toBeTruthy()
    expect(onCerrar).not.toHaveBeenCalled()
  })
})
