/**
 * Prueba de RENDER de «Lector SAP del PC de planta» con datos de mentira (sin Firestore).
 * El instalador se mockea para probar los dos estados (provisional y listo): así la prueba no depende
 * del archivo que sobrescribe el generador del lector.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import type { EstadoLectorSap } from '@/services/sap/sapEnPlanta'
import type { LlaveSap } from '@/services/sap/sapLlaves.service'

const mocks = vi.hoisted(() => ({
  estado: null as EstadoLectorSap | null,
  llaves: [] as LlaveSap[],
  listo: false,
}))

vi.mock('@/services/sap/sapEnPlanta.service', () => ({
  useEstadoLectorSap: () => mocks.estado,
}))

vi.mock('@/services/sap/sapLlaves.service', () => ({
  crearAlta: vi.fn(),
  leerVersionPublicada: vi.fn(async () => null),
  listarLlaves: vi.fn(async () => mocks.llaves),
  publicarVersion: vi.fn(),
  revocarLlave: vi.fn(),
}))

vi.mock('@/hooks/useToast', () => ({
  useToast: () => ({ toast: vi.fn() }),
}))

vi.mock('../instalarLectorSapScript', () => ({
  get INSTALADOR_SAP_LISTO() { return mocks.listo },
  INSTALAR_LECTOR_SAP_PS1: "$VERSION = 's1.0'\n$ALTA = '@@ALTA@@'\n",
}))

import { LectorSapCard } from '../LectorSapCard'

const LECTOR_CON_SAP: EstadoLectorSap = {
  puesto: 'chonchi',
  equipo: 'PC-PLANTA-01',
  version: 's1.0',
  sapAbierto: true,
  corrida: '',
  ultimo: 'pasivo · 12:04',
  log: ['12:04 pedido recibido', '12:04 resultado enviado'],
  recibidoMs: Date.now() - 30_000,
}

const LECTOR_SIN_SAP: EstadoLectorSap = { ...LECTOR_CON_SAP, sapAbierto: false, log: [] }

const LLAVE_ACTIVA: LlaveSap = {
  hash: 'a'.repeat(64),
  nombre: 'PC SAP',
  puesto: 'chonchi',
  creadaEnMs: Date.now() - 86_400_000,
  ultimoUsoMs: null,
  revocada: false,
  revocadaEnMs: null,
}

beforeEach(() => {
  mocks.estado = null
  mocks.llaves = []
  mocks.listo = false
})

afterEach(() => cleanup())

describe('LectorSapCard con instalador provisional (INSTALADOR_SAP_LISTO = false)', () => {
  it('deshabilita «Preparar instalador» y dice que el instalador aún no está generado', async () => {
    render(<LectorSapCard />)
    expect(screen.getByText(/instalador aún no generado/i)).toBeTruthy()
    const boton = screen.getByRole('button', { name: /preparar instalador/i }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
  })

  it('no muestra «Copiar instalador» (no hay alta que copiar)', () => {
    render(<LectorSapCard />)
    expect(screen.queryByRole('button', { name: /copiar instalador/i })).toBeNull()
  })
})

describe('LectorSapCard con instalador listo (INSTALADOR_SAP_LISTO = true)', () => {
  beforeEach(() => { mocks.listo = true })

  it('habilita «Preparar instalador» y no muestra el aviso de provisional', () => {
    render(<LectorSapCard />)
    const boton = screen.getByRole('button', { name: /preparar instalador/i }) as HTMLButtonElement
    expect(boton.disabled).toBe(false)
    expect(screen.queryByText(/instalador aún no generado/i)).toBeNull()
  })
})

describe('LectorSapCard · estado del lector', () => {
  it('SAP abierto: muestra «Sí» y el registro desplegable', () => {
    mocks.estado = LECTOR_CON_SAP
    render(<LectorSapCard />)
    expect(screen.getByText('Sí')).toBeTruthy()
    expect(screen.getByText(/PC-PLANTA-01/)).toBeTruthy()
    expect(screen.getByText('Registro (2 líneas)')).toBeTruthy()
    expect(screen.getByText('12:04 pedido recibido')).toBeTruthy()
  })

  it('SAP cerrado: muestra «No» y sin registro cuando el log viene vacío', () => {
    mocks.estado = LECTOR_SIN_SAP
    render(<LectorSapCard />)
    expect(screen.getByText('No')).toBeTruthy()
    expect(screen.queryByText(/Registro \(/)).toBeNull()
  })

  it('sin latido: avisa que todavía no ha llegado ninguno', () => {
    mocks.estado = null
    render(<LectorSapCard />)
    expect(screen.getByText(/Todavía no ha llegado ningún latido del lector SAP/)).toBeTruthy()
  })

  it('no tiene nada de Matrix', () => {
    mocks.estado = LECTOR_CON_SAP
    const { container } = render(<LectorSapCard />)
    expect(container.textContent ?? '').not.toMatch(/matrix|periodo|recuperar/i)
  })
})

describe('LectorSapCard · llaves', () => {
  it('sin llaves: dice que todavía no hay', async () => {
    render(<LectorSapCard />)
    await waitFor(() => expect(screen.getByText('Todavía no hay llaves.')).toBeTruthy())
  })

  it('con una llave activa: ofrece «Detener lector»', async () => {
    mocks.llaves = [LLAVE_ACTIVA]
    render(<LectorSapCard />)
    await waitFor(() => expect(screen.getByRole('button', { name: /detener lector/i })).toBeTruthy())
    expect(screen.getByText('Activa')).toBeTruthy()
  })
})
