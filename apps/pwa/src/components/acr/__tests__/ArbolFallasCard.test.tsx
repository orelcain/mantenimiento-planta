import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import type { EventoBitacora } from '@/services/bitacora/bitacora.types'
import { ACR_BAADER_142, EVENTOS_BAADER_142 } from '@/pages/dev/arbolFallasDemo'

vi.mock('@/services/acr/acrFirestore', () => ({
  listarAcrsConCache: vi.fn(async () => []),
  listarEventosRecientes: vi.fn(async () => []),
}))
vi.mock('@/services/acr/arbolFirestore', () => ({
  listarArbolesConCache: vi.fn(async () => []),
  guardarArbol: vi.fn(),
}))
vi.mock('@/services/firebase', () => ({ auth: { currentUser: null } }))
vi.mock('@/store', () => ({ useAuthStore: (sel: (s: { user: null }) => unknown) => sel({ user: null }) }))

import { listarAcrsConCache, listarEventosRecientes } from '@/services/acr/acrFirestore'
import { ArbolFallasCard } from '../ArbolFallasCard'

beforeEach(() => {
  vi.mocked(listarAcrsConCache).mockResolvedValue([])
  vi.mocked(listarEventosRecientes).mockResolvedValue([])
})

afterEach(() => {
  cleanup()
})

describe('ArbolFallasCard', () => {
  it('muestra el resumen de barreras, el evento tope y las ramas del caso Baader 142', async () => {
    vi.mocked(listarAcrsConCache).mockResolvedValue([ACR_BAADER_142])
    // El fixture trae solo los campos que usa el árbol; el resto de EventoBitacora no hace falta aquí.
    vi.mocked(listarEventosRecientes).mockResolvedValue(EVENTOS_BAADER_142 as unknown as EventoBitacora[])
    render(<ArbolFallasCard />)

    expect(await screen.findByText('Árbol de fallas')).toBeTruthy()
    expect(await screen.findByText('0 de 3 ramas con barrera')).toBeTruthy()
    expect(screen.getByText('Se corta resorte ingreso chapaleta baader 1')).toBeTruthy()
    expect(screen.getAllByText('Sin barrera')).toHaveLength(2)
    expect(screen.getByText('Barrera pendiente')).toBeTruthy()
  })

  it('sin análisis ni fallas muestra el estado vacío', async () => {
    render(<ArbolFallasCard />)
    expect(await screen.findByText('Aún no hay análisis cerrados ni fallas en la Bitácora para armar el árbol.')).toBeTruthy()
  })
})
