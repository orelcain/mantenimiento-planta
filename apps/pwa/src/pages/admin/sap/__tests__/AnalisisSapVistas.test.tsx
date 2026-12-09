/**
 * Pruebas de RENDER de las vistas puras del Análisis SAP. Datos INVENTADOS (el repo es público).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { analizaMb51 } from '@/services/sap/analisisMb51'
import { cruzaStockConsumo, DIAS_SALIDA_PRIORITARIO } from '@/services/sap/cruceStockConsumo'
import { analizaMb52 } from '@/services/sap/analisisMb52'
import type { CargaSap } from '@/services/sap/sapCarga'
import {
  AnalisisMb51Vista,
  AnalisisMb52Vista,
  CruceStockConsumoVista,
  ErrorColumnasVista,
  GlobalAnalisisVista,
  ReporteSinAnalisisVista,
  SinCargaMb52Vista,
  type CargadosAnalisis,
} from '../AnalisisSapVistas'

afterEach(cleanup)

const COLUMNAS = [
  'Material',
  'Descripción del material',
  'Centro',
  'Almacén',
  'Unidad medida base',
  'Libre utilización',
  'Valor libre util.',
  'Moneda',
  'Tipo de material',
  'Grupo de artículos',
]

function fila(material: string, descripcion: string, libre: string, valor: string, tipo = 'ZREP', moneda = 'USD'): string[] {
  return [material, descripcion, 'C100', 'A1', 'UN', libre, valor, moneda, tipo, 'G1']
}

function analisisDemo(filas: string[][], columnas = COLUMNAS) {
  const r = analizaMb52(columnas, filas)
  if (!r.ok) throw new Error('análisis de prueba con columnas faltantes')
  return r.analisis
}

const filasDemo = [
  fila('1001', 'TERMINAL DE PRUEBA', '3', '1200000'),
  fila('1002', 'CARRO DE PRUEBA', '0', '0'),
  fila('1003', 'MOTOR FICTICIO NO USAR', '0', '0'),
  fila('1004', 'RODAMIENTO DE PRUEBA', '2', '150', 'ZIND'),
  fila('1005', 'TUERCA DE PRUEBA', '0', '0'),
]

function mb52(over: Partial<Parameters<typeof AnalisisMb52Vista>[0]> = {}) {
  return {
    analisis: analisisDemo(filasDemo),
    datosAl: '2026-12-01',
    porActualizar: false,
    hayMb51: true,
    ...over,
  }
}

describe('AnalisisMb52Vista · cifras', () => {
  it('muestra el valor con moneda y separador de miles es-CL, y las cifras de materiales', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    // 1.200.000 + 150 = 1.200.150 (las filas de prueba son inventadas)
    expect(screen.getByText('USD 1.200.150')).toBeTruthy()
    expect(screen.getByText('de 5 materiales con stock').previousSibling?.textContent).toBe('2')
    // ZREP: 4 materiales, 3 en cero
    expect(screen.getByText('de 4 materiales ZREP en cero').previousSibling?.textContent).toBe('3')
    expect(screen.getByText('materiales suman el 80 % del valor').previousSibling?.textContent).toBe('1')
  })

  it('muestra la fecha de los datos y «Por actualizar» cuando la carga ya no está vigente', () => {
    render(<AnalisisMb52Vista {...mb52({ porActualizar: true })} />)
    expect(screen.getByText('Datos al 01-12-2026')).toBeTruthy()
    expect(screen.getByText('Por actualizar')).toBeTruthy()
  })

  it('sin valor muestra «Sin valor», no un cero', () => {
    const sinValor = analizaMb52(COLUMNAS.filter((c) => c !== 'Valor libre util.'), filasDemo.map((f) => f.filter((_, i) => i !== 6)))
    if (!sinValor.ok) throw new Error('columnas')
    render(<AnalisisMb52Vista {...mb52({ analisis: sinValor.analisis })} />)
    // KPI y celdas de la tabla dicen «Sin valor»: no es un cero en ningún lado.
    expect(screen.getAllByText('Sin valor').length).toBeGreaterThan(1)
    expect(screen.queryByText('USD 0')).toBeNull()
  })

  it('avisa que falta MB51 solo cuando no está cargado', () => {
    const { unmount } = render(<AnalisisMb52Vista {...mb52({ hayMb51: false })} />)
    expect(screen.getByText('Falta MB51 para saber qué ceros son urgentes y qué stock no se mueve.')).toBeTruthy()
    unmount()
    render(<AnalisisMb52Vista {...mb52({ hayMb51: true })} />)
    expect(screen.queryByText(/Falta MB51/)).toBeNull()
  })
})

describe('AnalisisMb52Vista · filtros y tabla', () => {
  it('por defecto muestra solo ZREP (el tipo más importante) y no el ZIND', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    expect(screen.getByText('TERMINAL DE PRUEBA')).toBeTruthy()
    expect(screen.queryByText('RODAMIENTO DE PRUEBA')).toBeNull()
  })

  it('el buscador filtra por código o descripción', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    fireEvent.change(screen.getByLabelText('Buscar material por código o descripción'), { target: { value: 'carro' } })
    expect(screen.getByText('CARRO DE PRUEBA')).toBeTruthy()
    expect(screen.queryByText('TERMINAL DE PRUEBA')).toBeNull()
  })

  it('el filtro «En cero» deja solo los materiales sin stock', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    fireEvent.click(screen.getByRole('tab', { name: 'En cero' }))
    expect(screen.getByText('CARRO DE PRUEBA')).toBeTruthy()
    expect(screen.queryByText('TERMINAL DE PRUEBA')).toBeNull()
  })

  it('el filtro «NO USAR» deja solo esos materiales y los marca', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    fireEvent.click(screen.getByRole('tab', { name: '«NO USAR»' }))
    expect(screen.getByText('MOTOR FICTICIO NO USAR')).toBeTruthy()
    expect(screen.getAllByText('NO USAR').length).toBeGreaterThan(0)
    expect(screen.queryByText('CARRO DE PRUEBA')).toBeNull()
  })

  it('un filtro sin resultados muestra el vacío, sin cifras', () => {
    render(<AnalisisMb52Vista {...mb52()} />)
    fireEvent.change(screen.getByLabelText('Buscar material por código o descripción'), { target: { value: 'zzz-no-existe' } })
    expect(screen.getByText('Ningún material coincide con el filtro.')).toBeTruthy()
    expect(screen.getByText('Mostrando 0 de 0')).toBeTruthy()
  })
})

describe('AnalisisMb52Vista · mostrar más', () => {
  it('muestra 50 por vez y «Mostrar más» agrega otros 50', () => {
    const muchas = Array.from({ length: 120 }, (_, i) => fila(String(2000 + i), `PIEZA ${i}`, '1', '1', 'ZREP'))
    render(<AnalisisMb52Vista {...mb52({ analisis: analisisDemo(muchas) })} />)
    expect(screen.getByText('Mostrando 50 de 120')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más' }))
    expect(screen.getByText('Mostrando 100 de 120')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar más' }))
    expect(screen.getByText('Mostrando 120 de 120')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Mostrar más' })).toBeNull()
  })
})

describe('AnalisisMb52Vista · avisos del análisis', () => {
  it('muestra los avisos (celdas inválidas y dos monedas) en pantalla', () => {
    const conAvisos = analisisDemo([
      fila('1001', 'PIEZA', 'N/D', '10', 'ZREP', 'USD'),
      fila('1002', 'PIEZA DOS', '1', '20', 'ZREP', 'EUR'),
    ])
    render(<AnalisisMb52Vista {...mb52({ analisis: conAvisos })} />)
    expect(screen.getByText('1 celda no es número y no se contó.')).toBeTruthy()
    expect(screen.getByText(/2 monedas/)).toBeTruthy()
  })
})

describe('Estados vacíos y de error', () => {
  it('sin carga de MB52 invita a ir a Archivos y el botón llama al callback', () => {
    const onIr = vi.fn()
    render(<SinCargaMb52Vista onIrArchivos={onIr} />)
    expect(screen.getByText(/Sube el MB52 en Archivos/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Archivos' }))
    expect(onIr).toHaveBeenCalledTimes(1)
  })

  it('un archivo sin columnas necesarias muestra el error con las que faltan', () => {
    render(<ErrorColumnasVista reporte="MB51" faltan={['Material', 'Libre utilización']} />)
    expect(screen.getByRole('alert').textContent).toContain('Al archivo MB51')
    expect(screen.getByRole('alert').textContent).toContain('Material, Libre utilización')
  })
})

const CARGA: CargaSap = {
  id: 'm51',
  reporte: 'MB51',
  archivo: 'MB51_prueba.xlsx',
  hoja: 'Hoja1',
  columnas: ['Material', 'Clase de movimiento', 'Cantidad'],
  totalFilas: 7350,
  totalPartes: 1,
  huella: 'h',
  datosAl: '2026-11-30',
  subidaPor: 'u',
  subidaEnMs: 1_700_000_000_000,
  estado: 'lista',
}

describe('ReporteSinAnalisisVista', () => {
  it('sin carga: «Sube el MB51 en Archivos» y qué responderá, sin cifras', () => {
    render(<ReporteSinAnalisisVista reporte="MB51" carga={null} />)
    expect(screen.getByText(/Sube el MB51 en Archivos\. Con él sabremos qué ceros son urgentes/)).toBeTruthy()
    expect(screen.queryByText(/filas/)).toBeNull()
  })

  it('con carga: cuenta de filas con miles y la lista de columnas reales', () => {
    render(<ReporteSinAnalisisVista reporte="MB51" carga={CARGA} />)
    expect(screen.getByText(/Cargado con 7.350 filas\. El análisis se construye con tus columnas reales\./)).toBeTruthy()
    expect(screen.getByText('Clase de movimiento')).toBeTruthy()
  })
})

describe('GlobalAnalisisVista', () => {
  it('marca «Listo para construir» solo cuando están todos los reportes del cruce', () => {
    const cargados: CargadosAnalisis = { MB52: true, MB51: true, IW29: false, IW39: true, IH08: true }
    const { rerender } = render(<GlobalAnalisisVista cargados={cargados} />)
    expect(screen.queryByText('Listo para construir')).toBeNull()
    expect(screen.getByText('Falta IW29')).toBeTruthy()
    // Estos cruces ya existen: no siguen en la lista.
    expect(screen.queryByText('Stock + consumo')).toBeNull()
    expect(screen.queryByText('Consumo + órdenes + equipos')).toBeNull()
    rerender(<GlobalAnalisisVista cargados={{ ...cargados, IW29: true }} />)
    expect(screen.getByText('Listo para construir')).toBeTruthy()
  })

  it('stock + consumo sin MB51 dice qué falta, sin cifras', () => {
    const cargados: CargadosAnalisis = { MB52: true, MB51: false, IW29: false, IW39: false, IH08: false }
    render(<GlobalAnalisisVista cargados={cargados} />)
    expect(screen.getByText('Falta MB51')).toBeTruthy()
    expect(screen.getByText('Stock por agotarse')).toBeTruthy()
  })
})

const COL51 = [
  'Nombre del usuario', 'Material', 'Clase de movimiento', 'Descripción material', 'Fecha contabiliz.',
  'Cantidad', 'Unidad medida base', 'Impte.mon.local', 'Moneda', 'Orden',
]

function mov(material: string, clase: string, fecha: string, cantidad: string, importe: string, orden = ''): string[] {
  return ['USUARIOFICTICIO', material, clase, `PIEZA ${material}`, fecha, cantidad, 'UN', importe, 'USD', orden]
}

const MOVS = [
  mov('1002', '261', '2030-01-03', '-1', '-3000', '9001'),
  mov('1002', '261', '2030-01-04', '-1', '-3000', '9001'),
  mov('1002', '261', '2030-02-05', '-1', '-3000', '9001'),
  mov('1005', '201', '2030-02-10', '-2', '-1000'),
  mov('1004', '101', '2030-02-10', '2', '7000'),
]

function analisis51(filas = MOVS, columnas = COL51) {
  const r = analizaMb51(columnas, filas)
  if (!r.ok) throw new Error('columnas')
  return r.analisis
}

describe('AnalisisMb51Vista', () => {
  const vista = (a = analisis51()) => render(<AnalisisMb51Vista analisis={a} datosAl="2030-02-10" porActualizar={false} />)

  it('muestra consumo neto, parte a órdenes, compras y período, sin el nombre del usuario', () => {
    const { container } = vista()
    expect(screen.getByText('consumo neto de toda la bodega').previousSibling?.textContent).toBe('USD 10.000')
    expect(screen.getByText('cargado a órdenes de trabajo (90 %)').previousSibling?.textContent).toBe('USD 9.000')
    expect(screen.getByText('en compras recibidas').previousSibling?.textContent).toBe('USD 7.000')
    expect(screen.getByText('movimientos, del 03-01-2030 al 10-02-2030')).toBeTruthy()
    expect(container.textContent).not.toContain('USUARIOFICTICIO')
  })

  it('cada barra dice su mes y valor, y solo el mes incompleto lleva asterisco', () => {
    vista()
    expect(screen.getByText('ene 2030: USD 6.000, a órdenes 6.000')).toBeTruthy()
    expect(screen.getByText('feb*')).toBeTruthy()
    expect(screen.getByText('ene')).toBeTruthy()
  })

  it('filtra por órdenes y por búsqueda', () => {
    vista()
    fireEvent.click(screen.getByRole('tab', { name: 'Sin orden' }))
    expect(screen.getByText('PIEZA 1005')).toBeTruthy()
    expect(screen.queryByText('PIEZA 1002')).toBeNull()
    fireEvent.change(screen.getByLabelText('Buscar material por código o descripción'), { target: { value: 'zzz' } })
    expect(screen.getByText('Ningún material coincide.')).toBeTruthy()
  })

  it('sin columna de importe dice «Sin valor» y no dibuja barras', () => {
    vista(analisis51(MOVS.map((f) => f.filter((_, i) => i !== 7)), COL51.filter((c) => c !== 'Impte.mon.local')))
    expect(screen.getByText('Sin valores en el archivo.')).toBeTruthy()
    expect(screen.queryByText('USD 0')).toBeNull()
  })
})

describe('CruceStockConsumoVista', () => {
  it('muestra los prioritarios con su criterio a la vista, y «Todos» agrega el resto', () => {
    render(
      <CruceStockConsumoVista
        cruce={cruzaStockConsumo(analisisDemo(filasDemo), analisis51())}
        monedaStock="USD"
        monedaConsumo="USD"
        stockAl="2030-02-11"
        consumoHasta="2030-02-10"
        porActualizar={['MB52']}
      />,
    )
    expect(screen.getByText('repuestos en cero prioritarios').previousSibling?.textContent).toBe('1')
    expect(screen.getByText('en cero con consumo, de 3 ZREP en cero').previousSibling?.textContent).toBe('2')
    expect(screen.getByText('valor del stock sin movimiento').previousSibling?.textContent).toBe('USD 1.200.000')
    expect(screen.getByText('Criterio propuesto')).toBeTruthy()
    expect(screen.getByText(new RegExp(`salidas en ${DIAS_SALIDA_PRIORITARIO} o más días`))).toBeTruthy()
    expect(screen.getByText(/No significa que sobren/)).toBeTruthy()
    expect(screen.getByText('MB52 por actualizar')).toBeTruthy()
    expect(screen.queryByText('TUERCA DE PRUEBA')).toBeNull()
    fireEvent.click(screen.getByRole('tab', { name: 'Todos' }))
    expect(screen.getByText('TUERCA DE PRUEBA')).toBeTruthy()
  })
})

describe('Tablas de materiales: precio unitario, orden y búsqueda', () => {
  const cruce = (stock = filasDemo, movs = MOVS) =>
    render(
      <CruceStockConsumoVista
        cruce={cruzaStockConsumo(analisisDemo(stock), analisis51(movs))}
        monedaStock="USD"
        monedaConsumo="USD"
        stockAl="2030-02-11"
        consumoHasta="2030-02-10"
        porActualizar={[]}
      />,
    )
  const tablaCero = () => within(screen.getByRole('region', { name: 'Repuestos en cero con consumo' })).getByRole('table')
  const materiales = () => within(tablaCero()).getAllByRole('row').slice(1).map((r) => within(r).getAllByRole('cell')[0]!.textContent)

  it('«USD/UN» es valor ÷ cantidad, junto al total', () => {
    cruce()
    fireEvent.click(screen.getByRole('tab', { name: 'Todos' }))
    const encabezados = within(tablaCero()).getAllByRole('columnheader').map((h) => h.textContent)
    expect(encabezados.slice(-2)).toEqual(['USD/UN', 'USD'])
    const fila1002 = within(tablaCero()).getByText('1002').closest('tr')!
    const celdas = within(fila1002).getAllByRole('cell').map((c) => c.textContent)
    expect(celdas.slice(-2)).toEqual(['3.000', '9.000'])
  })

  it('ordena por «USD/UN» con clic: de mayor a menor, luego al revés, luego el orden inicial', () => {
    cruce()
    fireEvent.click(screen.getByRole('tab', { name: 'Todos' }))
    const inicial = materiales()
    const boton = within(tablaCero()).getByRole('button', { name: 'USD/UN' })
    fireEvent.click(boton)
    expect(boton.closest('th')!.getAttribute('aria-sort')).toBe('descending')
    expect(materiales()).toEqual(['1002', '1005'])
    fireEvent.click(boton)
    expect(materiales()).toEqual(['1005', '1002'])
    fireEvent.click(boton)
    expect(boton.closest('th')!.getAttribute('aria-sort')).toBe('none')
    expect(materiales()).toEqual(inicial)
  })

  it('con más de 15 filas lleva buscador por código o descripción, y el orden sigue al buscar', () => {
    const codigos = Array.from({ length: 16 }, (_, i) => String(2000 + i))
    const stock = codigos.map((c) => fila(c, c === '2003' ? 'CORREA ESPECIAL' : `PIEZA ${c}`, '0', '0'))
    const movs = codigos.flatMap((c, i) => [
      mov(c, '261', '2030-01-03', '-1', String(-(i + 1) * 10), '9001'),
      mov(c, '261', '2030-01-04', '-1', String(-(i + 1) * 10), '9001'),
    ])
    cruce(stock, movs)
    fireEvent.click(screen.getByRole('tab', { name: 'Todos' }))
    fireEvent.click(within(tablaCero()).getByRole('button', { name: 'USD/UN' }))
    expect(materiales()[0]).toBe('2015')
    const buscador = within(screen.getByRole('region', { name: 'Repuestos en cero con consumo' })).getByLabelText('Buscar material por código o descripción')
    fireEvent.change(buscador, { target: { value: 'correa' } })
    expect(materiales()).toEqual(['2003'])
    fireEvent.change(buscador, { target: { value: '201' } })
    expect(materiales()).toEqual(['2015', '2014', '2013', '2012', '2011', '2010'])
  })
})
