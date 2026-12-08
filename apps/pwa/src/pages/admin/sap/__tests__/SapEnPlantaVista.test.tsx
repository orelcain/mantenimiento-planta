/**
 * Prueba de RENDER de la tarjeta «SAP en planta» con las muestras reales del lector
 * (functions/__tests__/sap/muestras). Modo de prueba: no llega a producción ni toca Firestore.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { SapEnPlantaVista } from '../SapEnPlantaCard'
import type { PedidoSap } from '@/services/sap/sapEnPlanta.service'
import type { ResultadoSapDoc } from '@/services/sap/sapEnPlanta'

// __tests__ → sap → admin → pages → src → pwa → apps → raíz del repo (7 niveles).
const RAIZ = resolve(__dirname, '../../../../../../../')
const AHORA = Date.UTC(2026, 11, 8, 12, 10, 0)
const cargaMuestra = (nombre: string): string =>
  readFileSync(resolve(RAIZ, 'functions/__tests__/sap/muestras', nombre), 'utf8')

function doc(json: string, accion: string, pedidoMs: number, extra: Partial<ResultadoSapDoc> = {}): ResultadoSapDoc {
  return {
    equipo: 'PC-PLANTA',
    puesto: 'chonchi',
    pedido: new Date(pedidoMs).toISOString(),
    accion,
    tcode: '',
    json,
    error: '',
    consola: '',
    host: '64',
    recibidoMs: pedidoMs + 60_000,
    ...extra,
  }
}

const PEDIDO_RECIENTE = (accion: PedidoSap['accion'], tcode: string | null = null): PedidoSap => ({
  pedidoEnMs: AHORA - 2 * 60_000,
  pedidoNombre: 'Orel',
  accion,
  tcode,
})

interface Opciones {
  pedido?: PedidoSap
  pasivo?: ResultadoSapDoc | null
  adjunto?: ResultadoSapDoc | null
  pantalla?: ResultadoSapDoc | null
  tcodeElegido?: string
  error?: string | null
}

function vista(o: Opciones = {}) {
  const onPedir = vi.fn()
  render(
    <SapEnPlantaVista
      linea="L1"
      ahoraMs={AHORA}
      pedido={o.pedido ?? { pedidoEnMs: null, pedidoNombre: null, accion: null, tcode: null }}
      pasivo={o.pasivo ?? null}
      adjunto={o.adjunto ?? null}
      pantalla={o.pantalla ?? null}
      tcodeElegido={o.tcodeElegido ?? 'MB52'}
      onTcodeElegido={() => undefined}
      ocupado={null}
      error={o.error ?? null}
      onPedir={onPedir}
    />,
  )
  return { onPedir }
}

describe('SapEnPlantaVista con muestras reales', () => {
  afterEach(() => cleanup())

  it('paso 1: revisar el PC muestra SAP GUI no encontrado y sin SAP abierto', () => {
    const json = cargaMuestra('pasivo-sin-sap.json')
    vista({
      pedido: PEDIDO_RECIENTE('pasivo'),
      pasivo: doc(json, 'pasivo', AHORA - 2 * 60_000),
    })
    expect(screen.getByText('SAP GUI instalado')).toBeTruthy()
    expect(screen.getByText('No se encontró')).toBeTruthy()
    expect(screen.getByText('Sin SAP GUI abierto')).toBeTruthy()
    expect(screen.getByText('Copiar resultado')).toBeTruthy()
  })

  it('paso 2: el botón queda deshabilitado hasta marcar la casilla y luego pide adjuntar', () => {
    const { onPedir } = vista()
    const boton = screen.getByRole('button', { name: 'Reconocer SAP' }) as HTMLButtonElement
    expect(boton.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(boton.disabled).toBe(false)
    fireEvent.click(boton)
    expect(onPedir).toHaveBeenCalledWith('adjuntar')
  })

  it('adjuntar normal: sesión, catálogo cruzado con chips y aviso de transacciones fuera del catálogo', () => {
    const json = cargaMuestra('adjuntar-normal.json')
    vista({
      pedido: PEDIDO_RECIENTE('adjuntar'),
      adjunto: doc(json, 'adjuntar', AHORA - 2 * 60_000),
    })
    expect(screen.getByText('OPEREZ · PRD · mandante 300')).toBeTruthy()
    expect(screen.getAllByText('Abierta').length).toBeGreaterThan(0)
    expect(screen.getByText('En tu menú y fuera del catálogo')).toBeTruthy()
    expect(screen.getByText(/Menú leído:/)).toBeTruthy()
  })

  it('adjuntar apagado en el servidor: explica que solo TI lo puede habilitar', () => {
    const json = cargaMuestra('adjuntar-apagado-servidor.json')
    vista({ pedido: PEDIDO_RECIENTE('adjuntar'), adjunto: doc(json, 'adjuntar', AHORA - 2 * 60_000) })
    expect(screen.getByText(/sapgui\/user_scripting/)).toBeTruthy()
  })

  it('adjuntar sin objeto: indica Opciones → Scripting', () => {
    const json = cargaMuestra('adjuntar-sin-objeto.json')
    vista({ pedido: PEDIDO_RECIENTE('adjuntar'), adjunto: doc(json, 'adjuntar', AHORA - 2 * 60_000) })
    expect(screen.getByText(/Habilitar scripting/)).toBeTruthy()
  })

  it('pantalla MB52: muestra clase y los campos editables con su id', () => {
    const json = cargaMuestra('pantalla-mb52.json')
    vista({
      pedido: PEDIDO_RECIENTE('pantalla', 'MB52'),
      pantalla: doc(json, 'pantalla', AHORA - 2 * 60_000, { tcode: 'MB52' }),
      tcodeElegido: 'MB52',
    })
    expect(screen.getByText('abierta')).toBeTruthy()
    expect(screen.getByText('wnd[0]/usr/ctxtWERKS-LOW')).toBeTruthy()
  })

  it('un resultado de un pedido anterior se muestra atenuado con su hora', () => {
    const json = cargaMuestra('pasivo-sin-sap.json')
    vista({
      pedido: PEDIDO_RECIENTE('pasivo'),
      pasivo: doc(json, 'pasivo', AHORA - 30 * 60_000),
    })
    expect(screen.getByText(/Resultado de un pedido anterior/)).toBeTruthy()
  })

  it('pedido vencido sin respuesta dice «Venció: vuelve a pedir»', () => {
    vista({ pedido: { pedidoEnMs: AHORA - 11 * 60_000, pedidoNombre: 'Orel', accion: 'pasivo', tcode: null } })
    expect(screen.getByText('Venció: vuelve a pedir.')).toBeTruthy()
  })

  it('pedido pendiente dice quién pidió y cuánto espera al lector', () => {
    vista({ pedido: PEDIDO_RECIENTE('pasivo') })
    expect(screen.getByText(/hace 2 min por Orel/)).toBeTruthy()
    expect(screen.getByText(/el lector lo toma en su próximo latido: hasta 1 min con SAP abierto, hasta 5 min si no/)).toBeTruthy()
  })

  it('sin lector la tarjeta lo dice y no deja pedir', () => {
    const onPedir = vi.fn()
    render(
      <SapEnPlantaVista
        linea=""
        ahoraMs={AHORA}
        pedido={{ pedidoEnMs: null, pedidoNombre: null, accion: null, tcode: null }}
        pasivo={null}
        adjunto={null}
        pantalla={null}
        tcodeElegido="MB52"
        onTcodeElegido={() => undefined}
        ocupado={null}
        error={null}
        onPedir={onPedir}
      />,
    )
    expect((screen.getByRole('button', { name: 'Revisar el PC' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
