import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const authMock = vi.hoisted(() => ({ currentUser: { uid: 'u1' } as { uid: string } | null }))
vi.mock('@/services/firebase', () => ({ auth: authMock }))

import { exigirClave, olvidarClave, useClaveAccionStore, ClaveCanceladaError } from '../exigirClave'
import { VENTANA_CLAVE_MS } from '../ventana'

beforeEach(() => {
  authMock.currentUser = { uid: 'u1' }
  olvidarClave()
  useClaveAccionStore.setState({ abierto: false, motivo: '', esperas: [] })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('exigirClave', () => {
  it('abre el diálogo y espera la confirmación', async () => {
    const p = exigirClave('para borrar este repuesto')
    expect(useClaveAccionStore.getState().abierto).toBe(true)
    expect(useClaveAccionStore.getState().motivo).toBe('para borrar este repuesto')
    useClaveAccionStore.getState().confirmar()
    await expect(p).resolves.toBeUndefined()
    expect(useClaveAccionStore.getState().abierto).toBe(false)
  })

  it('si se cancela, rechaza y no queda confirmada', async () => {
    const p = exigirClave()
    useClaveAccionStore.getState().cerrar()
    await expect(p).rejects.toBeInstanceOf(ClaveCanceladaError)
    // La siguiente escritura vuelve a pedirla.
    void exigirClave().catch(() => {})
    expect(useClaveAccionStore.getState().abierto).toBe(true)
  })

  it('el diálogo cierra justo antes de confirmar (mismo tick): cuenta como confirmada', async () => {
    const p = exigirClave()
    // Orden real de ReAuthConfirmDialog: onOpenChange(false) y luego onConfirmed().
    useClaveAccionStore.getState().cerrar()
    useClaveAccionStore.getState().confirmar()
    await expect(p).resolves.toBeUndefined()
  })

  it('varias escrituras a la vez comparten un solo diálogo', async () => {
    const a = exigirClave('para cambiar el stock')
    const b = exigirClave('para otra cosa')
    expect(useClaveAccionStore.getState().esperas).toHaveLength(2)
    expect(useClaveAccionStore.getState().motivo).toBe('para cambiar el stock')
    useClaveAccionStore.getState().confirmar()
    await expect(Promise.all([a, b])).resolves.toEqual([undefined, undefined])
  })

  it('tras confirmar, no la pide de nuevo dentro de la ventana; después sí', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(1_000_000)
    const p = exigirClave()
    useClaveAccionStore.getState().confirmar()
    await p
    vi.setSystemTime(1_000_000 + VENTANA_CLAVE_MS - 1000)
    await expect(exigirClave()).resolves.toBeUndefined()
    expect(useClaveAccionStore.getState().abierto).toBe(false)
    // Esa escritura renovó la ventana.
    vi.setSystemTime(1_000_000 + 2 * VENTANA_CLAVE_MS - 2000)
    await expect(exigirClave()).resolves.toBeUndefined()
    // Quieto más que la ventana: la vuelve a pedir.
    vi.setSystemTime(1_000_000 + 4 * VENTANA_CLAVE_MS)
    void exigirClave().catch(() => {})
    expect(useClaveAccionStore.getState().abierto).toBe(true)
  })

  it('si cambia el usuario, la pide aunque otro la haya confirmado hace poco', async () => {
    const p = exigirClave()
    useClaveAccionStore.getState().confirmar()
    await p
    authMock.currentUser = { uid: 'u2' }
    void exigirClave().catch(() => {})
    expect(useClaveAccionStore.getState().abierto).toBe(true)
  })
})
