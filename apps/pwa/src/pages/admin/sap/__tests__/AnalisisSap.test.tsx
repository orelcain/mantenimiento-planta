/** Contenedor del «Análisis» SAP, con el servicio de cargas simulado. Datos INVENTADOS (el repo es público). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CargaSap } from '@/services/sap/sapCarga'

const COL52 = ['Material', 'Descripción del material', 'Libre utilización', 'Valor libre util.', 'Moneda', 'Tipo de material']
const COL51 = ['Material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Impte.mon.local', 'Moneda', 'Orden']

const FILAS: Record<string, string[][]> = {
  MB52: [['1001', 'PIEZA QUIETA', '2', '40', 'USD', 'ZREP'], ['1002', 'PIEZA AGOTADA', '0', '0', 'USD', 'ZREP']],
  MB51: [1, 2, 3].map((d) => ['1002', '261', `2030-03-0${d}`, '-1', '-5', 'USD', '9001']),
}

const datos = vi.hoisted(() => ({ cargas: [] as unknown[], pedidas: new Set<string>() }))

vi.mock('@/services/sap/sapCarga.service', () => ({
  useCargasSap: () => ({ cargas: datos.cargas, error: null }),
  useFilasCarga: (carga: CargaSap | null) => {
    if (!carga) return { filas: null, cargando: false, error: null }
    datos.pedidas.add(carga.reporte)
    return { filas: FILAS[carga.reporte], cargando: false, error: null }
  },
}))

import { AnalisisSap } from '../AnalisisSap'

function carga(reporte: 'MB52' | 'MB51', columnas: string[]): CargaSap {
  return {
    id: reporte, reporte, archivo: 'prueba.xlsx', hoja: 'H', columnas, totalFilas: 3, totalPartes: 1,
    huella: reporte, datosAl: '2030-03-05', subidaPor: 'u', subidaEnMs: 1, estado: 'lista',
  }
}

beforeEach(() => {
  datos.cargas = [carga('MB52', COL52), carga('MB51', COL51)]
  datos.pedidas.clear()
})
afterEach(cleanup)

describe('AnalisisSap', () => {
  it('no lee el MB51 hasta abrir MB51 o Global', () => {
    render(<AnalisisSap onIrArchivos={() => {}} />)
    expect([...datos.pedidas]).toEqual(['MB52'])
    fireEvent.click(screen.getByRole('tab', { name: 'MB51 Consumo' }))
    expect(datos.pedidas.has('MB51')).toBe(true)
    expect(screen.getByText('consumo neto de toda la bodega').previousSibling?.textContent).toBe('USD 15')
  })

  it('Global cruza los dos reportes', () => {
    render(<AnalisisSap onIrArchivos={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Global' }))
    expect(screen.getByText('PIEZA AGOTADA')).toBeTruthy()
    expect(screen.getByText('PIEZA QUIETA')).toBeTruthy()
  })

  it('Global sin MB51 no muestra el cruce y dice qué falta', () => {
    datos.cargas = [carga('MB52', COL52)]
    render(<AnalisisSap onIrArchivos={() => {}} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Global' }))
    expect(screen.queryByText('En cero y se usan')).toBeNull()
    expect(screen.getByText('Falta MB51')).toBeTruthy()
  })
})
