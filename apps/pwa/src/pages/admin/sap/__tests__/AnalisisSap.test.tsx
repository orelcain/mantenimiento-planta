/** Contenedor del «Análisis» SAP, con el servicio de cargas simulado. Datos INVENTADOS (el repo es público). */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CargaSap } from '@/services/sap/sapCarga'

const COL52 = ['Material', 'Descripción del material', 'Libre utilización', 'Valor libre util.', 'Moneda', 'Tipo de material']
const COL51 = ['Material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Impte.mon.local', 'Moneda', 'Orden']

const FILAS: Record<string, string[][]> = {
  MB52: [['1001', 'PIEZA QUIETA', '2', '40', 'USD', 'ZREP'], ['1002', 'PIEZA AGOTADA', '0', '0', 'USD', 'ZREP']],
  MB51: [1, 2, 3].map((d) => ['1002', '261', `2030-03-0${d}`, '-1', '-5', 'USD', '9001']),
}

const COL39 = ['Orden', 'Clase de orden', 'Texto breve', 'Status sistema', 'Equipo', 'Descripción', 'Ubicac.técnica', 'Descripción (2)', 'Fe.inic.extrema', 'Fe.fin extrema']
const COL08 = ['Equipo', 'Descripción', 'Ubicac.técnica', 'Equipo superior']
FILAS.IW39 = [
  ['9001', 'ZA30', 'CAMBIO DE PIEZA', 'LIB. NOTI', '52', 'BOMBA INVENTADA', 'X-Y-Z-NORTE', 'PLANTA NORTE', '2030-03-01', '2030-03-02'],
]
FILAS.IH08 = [['51', 'MÁQUINA INVENTADA', 'X-Y-Z-NORTE', ''], ['52', 'BOMBA INVENTADA', 'X-Y-Z-NORTE', '51']]

const datos = vi.hoisted(() => ({ cargas: [] as unknown[], pedidas: new Set<string>() }))

vi.mock('@/services/sap/sapCarga.service', () => ({
  useCargasSap: () => ({ cargas: datos.cargas, error: null }),
  useFilasCarga: (carga: CargaSap | null) => {
    if (!carga) return { filas: null, cargando: false, error: null }
    datos.pedidas.add(carga.reporte)
    return { filas: FILAS[carga.reporte], cargando: false, error: null }
  },
}))

vi.mock('@/services/sap/criticosSap.service', () => ({
  PLAZO_MAXIMO: 730,
  MINIMO_MAXIMO: 9999,
  useCriticosGuardados: () => ({ guardados: new Map(), error: null }),
  guardarDecision: vi.fn(),
  deshacerDecision: vi.fn(),
}))

vi.mock('@/services/sap/buscadorSap.service', () => ({
  useCatalogoPwa: () => ({ estado: 'listo', datos: [{ codigoSAP: '1002', nombre: 'PIEZA AGOTADA', nombreComun: 'motor chico' }] }),
  useEventosConRepuestos: () => ({
    estado: 'listo',
    datos: [{ id: 'e1', fechaTurno: '2030-03-03', equipo: 'Bomba', titulo: 'Cambio', descripcion: '', registradoPor: 'Técnico Inventado', autorNombre: 'Cuenta', participantes: [], repuestos: [{ codigoSAP: '1002', nombre: 'PIEZA AGOTADA', cantidad: 1 }], avisoSap: null }],
  }),
  useBodegaPwa: () => ({ ubicacion: 'B-1', stock: 4, unidad: 'UN' }),
  useRepuestoPwa: () => ({ equipos: ['52'], stockMinimo: 5 }),
}))

import { AnalisisSap } from '../AnalisisSap'

function carga(reporte: 'MB52' | 'MB51' | 'IW39' | 'IH08', columnas: string[]): CargaSap {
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

/** «Reportes SAP» es un desplegable: abre el menú y elige el reporte por su código y nombre. */
function abreReporte(nombre: string) {
  const fila = screen.getByRole('tablist', { name: 'SAP en planta' })
  const boton = within(fila).getAllByRole('tab').find((t) => t.getAttribute('aria-haspopup') === 'menu')
  if (!boton) throw new Error('sin desplegable de reportes')
  fireEvent.click(boton)
  fireEvent.click(screen.getByRole('menuitemradio', { name: new RegExp(`^${nombre}`) }))
}

describe('AnalisisSap', () => {
  it('Buscar encuentra por nombre común y la ficha dice el último cambio, la orden y quién', () => {
    datos.cargas = [carga('MB52', COL52), carga('MB51', COL51), carga('IW39', COL39)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'motor' } })
    fireEvent.click(screen.getByRole('button', { name: /motor chico/ }))
    const ficha = within(screen.getByRole('region', { name: 'Repuesto motor chico' }))
    expect(ficha.getByText('03-03-2030', { selector: '.text-title2' })).toBeTruthy() // último cambio
    expect(ficha.getAllByText('CAMBIO DE PIEZA')).toHaveLength(3) // una fila por día
    const quien = (_: string, el: Element | null) => el?.tagName === 'P' && el.textContent === 'Técnico Inventado (probable: bitácora del mismo día)'
    expect(ficha.getAllByText(quien)).toHaveLength(2) // el 02 y el 03; el 01 queda a dos días del evento
    expect(ficha.getByText('quién: no está en la bitácora')).toBeTruthy()
    expect(ficha.getByText('bodega PWA · B-1 · mínimo 5')).toBeTruthy()
    expect(ficha.getByRole('heading', { name: 'Dónde va · 1' })).toBeTruthy()
    expect(ficha.getAllByText('BOMBA INVENTADA').length).toBeGreaterThan(1) // dónde va, con el nombre del IW39
    fireEvent.click(ficha.getByRole('button', { name: 'Buscar' }))
    expect(screen.getByRole('searchbox')).toBeTruthy()
  })

  it('entra en Buscar, que lee el stock y los consumos; IW39 solo si está cargado', () => {
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    expect([...datos.pedidas].sort()).toEqual(['MB51', 'MB52'])
    expect(screen.getByText('Sin IW39 cargado: la orden de cada cambio va sin texto ni equipo.')).toBeTruthy()
    abreReporte('MB51 Consumo')
    expect(datos.pedidas.has('MB51')).toBe(true)
    expect(screen.getByText('consumo neto de toda la bodega').previousSibling?.textContent).toBe('USD 15')
  })

  it('una sola fila: análisis en pestañas y los reportes en un desplegable, con Buscar elegida al entrar', () => {
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    const fila = screen.getByRole('tablist', { name: 'SAP en planta' })
    expect(within(fila).getAllByRole('tab').map((t) => t.textContent)).toEqual([
      'Buscar', 'Resumen', 'Máquinas', 'Gasto mes a mes', 'Repuestos críticos', 'Preguntas', 'Bodega', 'Reportes SAP',
    ])
    expect(screen.getByRole('tab', { name: 'Buscar' }).getAttribute('aria-selected')).toBe('true')
    abreReporte('MB52 Stock')
    expect(screen.getByRole('tab', { name: 'MB52 Stock' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'MB52 Stock' }))
    const items = screen.getAllByRole('menuitemradio')
    expect(items.map((t) => t.textContent?.slice(0, 4))).toEqual(['MB52', 'MB51', 'IW29', 'IW39', 'IH08'])
    expect(items[2]!.textContent).toMatch(/sin cargar$/) // IW29 no está cargado
    expect(items[0]!.textContent).toMatch(/^MB52 Stock\d{2}-\d{2} · /) // fecha de los datos y estado
    fireEvent.click(screen.getByRole('tab', { name: 'Resumen' }))
    expect(within(fila).getAllByRole('tab').slice(-1)[0]?.textContent).toBe('Reportes SAP') // sin reporte elegido
    expect(screen.queryByRole('tablist', { name: 'Vista de stock' })).toBeNull() // sin la fila de segmentos de antes
  })

  it('Repuestos críticos pide los cinco reportes y dice qué falta', () => {
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Repuestos críticos' }))
    expect(datos.pedidas.has('MB51')).toBe(true)
    expect(screen.getByText('Para proponer repuestos críticos, sube en Archivos: IW39, IH08.')).toBeTruthy()
  })

  it('Bodega cruza los dos reportes', () => {
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Bodega' }))
    expect(screen.getByText('PIEZA AGOTADA')).toBeTruthy()
    expect(screen.getByText('PIEZA QUIETA')).toBeTruthy()
  })

  it('Resumen lee todos los reportes para sus preguntas; Máquinas suma el gasto en la máquina principal', () => {
    datos.cargas = [carga('MB52', COL52), carga('MB51', COL51), carga('IW39', COL39), carga('IH08', COL08)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Resumen' }))
    expect([...datos.pedidas].sort()).toEqual(['IH08', 'IW39', 'MB51', 'MB52'])
    expect(screen.getByRole('region', { name: 'Resumen' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Preguntas' }))
    expect(screen.getByText('Preguntas que responde')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Máquinas' }))
    const detalle = within(screen.getByRole('region', { name: 'Detalle de la máquina' }))
    expect(detalle.getByText('MÁQUINA INVENTADA · Norte')).toBeTruthy()
    expect(detalle.getByText('Marzo 2030 · USD 15')).toBeTruthy() // abre por mes, en el mes de más gasto
    fireEvent.click(detalle.getByRole('button', { name: /repuestos usados, hoy en cero/ }))
    expect(detalle.getByRole('button', { name: /^En cero · 1/, pressed: true })).toBeTruthy() // la tarjeta abre Repuestos filtrado
    expect(detalle.getByText(/· En cero/)).toBeTruthy() // la pieza agotada
    fireEvent.click(detalle.getByRole('tab', { name: 'Órdenes' }))
    expect(detalle.getByText(/1 material$/)).toBeTruthy()
  })

  it('Gasto mes a mes responde por una máquina y lleva a su detalle', () => {
    datos.cargas = [carga('MB52', COL52), carga('MB51', COL51), carga('IW39', COL39), carga('IH08', COL08)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Gasto mes a mes' }))
    const consulta = within(screen.getByRole('region', { name: 'Gasto mes a mes' }))
    expect(consulta.getByText('USD 15 en 1 orden.')).toBeTruthy()
    expect((consulta.getByRole('combobox', { name: 'Máquina' }) as HTMLInputElement).value).toBe('MÁQUINA INVENTADA · Norte')
    fireEvent.click(consulta.getByRole('button', { name: 'Ver en Gasto por máquina › MÁQUINA INVENTADA' }))
    const pantalla = within(screen.getByRole('region', { name: 'Máquina MÁQUINA INVENTADA' }))
    fireEvent.click(pantalla.getByRole('button', { name: /repuestos usados, hoy en cero/ }))
    fireEvent.click(screen.getByRole('button', { name: /1002/ }))
    expect(screen.getByRole('region', { name: /^Repuesto / })).toBeTruthy()
    expect(screen.getByText('Dónde se usó')).toBeTruthy()
    fireEvent.click(within(screen.getByRole('region', { name: /^Repuesto / })).getByRole('button', { name: /MÁQUINA INVENTADA.*Norte/ }))
    expect(screen.getByRole('region', { name: 'Máquina MÁQUINA INVENTADA' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Global' }))
    expect(screen.getByRole('region', { name: 'Gasto mes a mes' })).toBeTruthy() // vuelve a donde estaba
  })

  it('Máquinas dice qué reportes faltan', () => {
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Máquinas' }))
    expect(screen.getByText('Para ver el gasto por máquina, sube en Archivos: IW39, IH08.')).toBeTruthy()
  })

  it('una pregunta lleva a la pestaña de su reporte o a Máquinas', () => {
    datos.cargas = [carga('MB52', COL52), carga('MB51', COL51), carga('IW39', COL39), carga('IH08', COL08)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Preguntas' }))
    expect(screen.getAllByText('Falta cargar IW29').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText('¿Cuántas órdenes están atrasadas?'))
    expect(screen.getByRole('tab', { name: 'IW39 Órdenes' }).getAttribute('aria-selected')).toBe('true')
    fireEvent.click(screen.getByRole('tab', { name: 'Preguntas' }))
    fireEvent.click(screen.getByText('¿Qué máquina gasta más?'))
    expect(screen.getByRole('tab', { name: 'Máquinas' }).getAttribute('aria-selected')).toBe('true')
    expect(within(screen.getByRole('region', { name: 'Detalle de la máquina' })).getByText('MÁQUINA INVENTADA · Norte')).toBeTruthy()
  })

  it('IW39 muestra la orden atrasada con sus días', () => {
    datos.cargas = [carga('MB52', COL52), carga('IW39', COL39)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    abreReporte('IW39 Órdenes')
    expect(screen.getByText('CAMBIO DE PIEZA')).toBeTruthy()
    expect(screen.getByText('3 días')).toBeTruthy()
    expect(screen.getByText('Trabajo notificado')).toBeTruthy()
  })

  it('Bodega sin MB51 no muestra el cruce y dice qué falta', () => {
    datos.cargas = [carga('MB52', COL52)]
    render(<MemoryRouter><AnalisisSap onIrArchivos={() => {}} /></MemoryRouter>)
    fireEvent.click(screen.getByRole('tab', { name: 'Bodega' }))
    expect(screen.queryByText('En cero y se usan')).toBeNull()
    expect(screen.getByText('Falta MB51')).toBeTruthy()
  })
})
