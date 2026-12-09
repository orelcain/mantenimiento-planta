/** Bandeja de repuestos críticos, forma B: cifras que filtran, tabla, ficha como pantalla y ← →. Datos INVENTADOS. */
import { useState } from 'react'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { CandidatoCritico, FichaCritico, ResumenCriticos } from '@/services/sap/repuestosCriticos'
import type { CriticoGuardado } from '@/services/sap/criticosSap.service'

vi.mock('@/services/sap/criticosSap.service', () => ({
  PLAZO_MAXIMO: 730,
  MINIMO_MAXIMO: 9999,
  guardarDecision: vi.fn(),
  deshacerDecision: vi.fn(),
}))

import { CriticosVista } from '../CriticosVista'

const candidato = (material: string, descripcion: string, extra: Partial<CandidatoCritico>): CandidatoCritico => ({
  material, descripcion, unidad: 'UN', stock: 0, enCero: true, paradas: 0, dias: 3,
  maquinasA: [{ equipo: '51', nombre: 'MÁQUINA INVENTADA', ubicacion: 'X-Y-Z-NORTE' }],
  usados: 4, porFalla: 1, reparoParadas: false, saleSeguido: true, ...extra,
})
const RESUMEN: ResumenCriticos = {
  candidatos: [
    candidato('9001', 'PIEZA UNO', { paradas: 2, reparoParadas: true }),
    candidato('9002', 'PIEZA DOS', {}),
    candidato('9003', 'PIEZA TRES', { stock: 5, enCero: false }),
  ],
  enCero: 2,
  ambos: 1,
}
const ficha = (material: string): FichaCritico => ({
  material, usados: 4, porFalla: 1, preventiva: 3, entradas: [], ultimoUso: '2030-03-02',
  usos: [{ orden: '7001', fecha: '2030-03-02', texto: 'CAMBIO INVENTADO', clase: 'ZA30', maquina: 'MÁQUINA INVENTADA', equipo: '51', ubicacion: '', conParada: true, cantidad: 1, saco: 1, devolvio: 0 }],
})

function Montado({ onSeleccion, guardados = new Map(), inicial = null }: { onSeleccion?: (m: string | null, r?: boolean) => void; guardados?: Map<string, CriticoGuardado>; inicial?: string | null }) {
  const [sel, setSel] = useState<string | null>(inicial)
  return (
    <MemoryRouter>
      <CriticosVista
        resumen={RESUMEN}
        guardados={guardados}
        bodega={[]}
        areas={new Map()}
        hasta="2030-03-05"
        fichaDe={ficha}
        vidaDe={() => null}
        seleccionado={sel}
        onSeleccion={(m, r) => {
          setSel(m)
          onSeleccion?.(m, r)
        }}
        periodo="del 01-01-2030 al 05-03-2030"
      />
    </MemoryRouter>
  )
}

const filas = () => screen.getAllByRole('row').slice(1)

afterEach(cleanup)

describe('CriticosVista', () => {
  it('muestra las cifras en línea y filtra con «En cero hoy»', () => {
    render(<Montado />)
    expect(screen.getByText('Repuestos críticos', { selector: 'h2' })).toBeTruthy()
    expect(screen.getByText(/Período: del 01-01-2030 al 05-03-2030/)).toBeTruthy()
    expect(filas()).toHaveLength(3)
    const enCero = screen.getByRole('button', { name: /En cero hoy/ })
    fireEvent.click(enCero)
    expect(enCero.getAttribute('aria-pressed')).toBe('true')
    expect(within(enCero).getByText(/filtrando/)).toBeTruthy()
    expect(filas()).toHaveLength(2)
    fireEvent.click(enCero)
    expect(filas()).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: /Cumplen los dos motivos/ }))
    expect(filas()).toHaveLength(1)
  })

  it('la ficha reemplaza a la lista, dice su lugar y pasa al vecino con ← →', () => {
    const onSeleccion = vi.fn()
    render(<Montado onSeleccion={onSeleccion} />)
    fireEvent.click(screen.getByRole('button', { name: /PIEZA DOS/ }))
    expect(screen.queryByRole('button', { name: /PIEZA UNO/ })).toBeNull() // la lista ya no está
    expect(screen.getByRole('heading', { name: 'PIEZA DOS' })).toBeTruthy()
    expect(screen.getByText('Por confirmar · 2 de 3')).toBeTruthy()
    expect(screen.getByText('Falla ZA30 · con parada')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onSeleccion).toHaveBeenLastCalledWith('9003', true)
    expect(screen.getByRole('heading', { name: 'PIEZA TRES' })).toBeTruthy()
    // Escribiendo en un campo las flechas no cambian de repuesto.
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Plazo de entrega en días' }), { key: 'ArrowLeft' })
    expect(screen.getByRole('heading', { name: 'PIEZA TRES' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowLeft', altKey: true })
    expect(screen.getByRole('heading', { name: 'PIEZA TRES' })).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(screen.getByRole('heading', { name: 'PIEZA DOS' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Repuestos críticos' }))
    expect(onSeleccion).toHaveBeenLastCalledWith(null, undefined)
    expect(filas()).toHaveLength(3)
  })

  it('ordena por encabezado y la ficha recorre la lista en ese orden', () => {
    const onSeleccion = vi.fn()
    render(<Montado onSeleccion={onSeleccion} />)
    const stock = screen.getByRole('button', { name: 'Stock' })
    fireEvent.click(stock)
    expect(stock.closest('th')!.getAttribute('aria-sort')).toBe('descending')
    expect(filas().map((f) => within(f).getAllByRole('cell')[0]!.textContent)).toEqual([
      expect.stringContaining('PIEZA TRES'),
      expect.stringContaining('PIEZA UNO'),
      expect.stringContaining('PIEZA DOS'),
    ])
    fireEvent.click(screen.getByRole('button', { name: /PIEZA TRES/ }))
    expect(screen.getByText('Por confirmar · 1 de 3')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(onSeleccion).toHaveBeenLastCalledWith('9001', true)
    fireEvent.click(screen.getByRole('button', { name: 'Repuestos críticos' }))
    // Al volver, la lista sigue ordenada por stock.
    expect(screen.getByRole('button', { name: 'Stock' }).closest('th')!.getAttribute('aria-sort')).toBe('descending')
  })

  it('un orden por una columna que la bandeja no dibuja no queda activo oculto', () => {
    const critico = (material: string, descripcion: string): CriticoGuardado => ({
      material, decision: 'critico', origen: 'candidato', descripcion, plazoDias: 30, stockMinimo: null, decididoEnMs: 1,
    })
    render(<Montado guardados={new Map([['9001', critico('9001', 'PIEZA UNO')], ['9002', critico('9002', 'PIEZA DOS')]])} />)
    fireEvent.click(screen.getByRole('button', { name: 'Paradas' }))
    fireEvent.click(screen.getByRole('tab', { name: /Críticos/ }))
    expect(screen.getAllByRole('columnheader').every((th) => th.getAttribute('aria-sort') === 'none')).toBe(true)
    // Orden inicial de Críticos (en cero primero, luego por nombre), no por paradas (UNO tiene 2).
    expect(filas().map((f) => within(f).getAllByRole('cell')[0]!.textContent)).toEqual([
      expect.stringContaining('PIEZA DOS'),
      expect.stringContaining('PIEZA UNO'),
    ])
  })

  it('la ficha calcula el punto de pedido y avisa cuándo pedir', () => {
    render(<Montado />)
    fireEvent.click(screen.getByRole('button', { name: /PIEZA UNO/ }))
    expect(screen.getByText('En cero desde el 02-03-2030')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Pedir 2 UN ›' }).getAttribute('href')).toBe('/repuestos?q=9001')
    expect(screen.getByText('techo(1 × 30 / 365) + 1 = 2')).toBeTruthy()
  })

  it('las bandejas Críticos y Descartados muestran mínimo y estado, y el enlace directo abre en su bandeja', () => {
    const g = (material: string, decision: 'critico' | 'descartado', stockMinimo: number | null): CriticoGuardado => ({
      material, decision, origen: 'candidato', descripcion: '', plazoDias: 30, stockMinimo, decididoEnMs: Date.UTC(2030, 2, 4),
    })
    const guardados = new Map([['9001', g('9001', 'critico', null)], ['9003', g('9003', 'critico', 1)], ['9002', g('9002', 'descartado', null)]])
    render(<Montado guardados={guardados} inicial="9001" />)
    expect(screen.getByText('Críticos · 1 de 2')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Volver a por confirmar' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Repuestos críticos' }))
    expect(screen.getByRole('tab', { name: 'Críticos 2' }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('1 por pedir')).toBeTruthy()
    expect(screen.getByRole('columnheader', { name: 'Mínimo' })).toBeTruthy()
    expect(screen.getByText('Pedir 2 UN')).toBeTruthy()
    expect(screen.getByText('OK')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Descartados 1' }))
    expect(filas()).toHaveLength(1)
    expect(screen.getByText('No crítico')).toBeTruthy()
  })
})
