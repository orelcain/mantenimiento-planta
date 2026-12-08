/**
 * Pruebas de la lógica pura del MB52. Datos INVENTADOS (el repo es público): códigos ficticios y montos de mentira.
 */
import { describe, expect, it } from 'vitest'
import { analizaMb52 } from './analisisMb52'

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

/** Fila con el orden real de MB52. `texto` vacío = celda vacía. */
function fila(p: {
  material?: string
  descripcion?: string
  almacen?: string
  unidad?: string
  libre?: string
  valor?: string
  moneda?: string
  tipo?: string
}): string[] {
  return [
    p.material ?? '',
    p.descripcion ?? 'MATERIAL DE PRUEBA',
    'C100',
    p.almacen ?? 'A1',
    p.unidad ?? 'UN',
    p.libre ?? '0',
    p.valor ?? '0',
    p.moneda ?? 'USD',
    p.tipo ?? 'ZREP',
    'G1',
  ]
}

function ok(filas: string[][], columnas: string[] = COLUMNAS) {
  const r = analizaMb52(columnas, filas)
  if (!r.ok) throw new Error(`se esperaba análisis y llegó error: ${r.faltan.join(', ')}`)
  return r.analisis
}

describe('analizaMb52 · cifras básicas', () => {
  it('cuenta materiales, con stock, en cero, valor total y moneda', () => {
    const a = ok([
      fila({ material: '1001', libre: '3', valor: '30' }),
      fila({ material: '1002', libre: '0', valor: '0' }),
      fila({ material: '1003', libre: '2', valor: '10' }),
    ])
    expect(a.totalMateriales).toBe(3)
    expect(a.conStock).toBe(2)
    expect(a.enCero).toBe(1)
    expect(a.valorTotal).toBe(40)
    expect(a.moneda).toBe('USD')
  })

  it('zrep: total y en cero solo de tipo ZREP', () => {
    const a = ok([
      fila({ material: '1001', libre: '0', tipo: 'ZREP' }),
      fila({ material: '1002', libre: '4', tipo: 'ZREP' }),
      fila({ material: '1003', libre: '0', tipo: 'ZIND' }),
    ])
    expect(a.zrep).toEqual({ total: 2, enCero: 1 })
  })

  it('resumen por tipo ordenado por valor de mayor a menor', () => {
    const a = ok([
      fila({ material: '1', tipo: 'ZIND', libre: '1', valor: '5' }),
      fila({ material: '2', tipo: 'ZREP', libre: '1', valor: '50' }),
      fila({ material: '3', tipo: 'ZREP', libre: '0', valor: '0' }),
    ])
    expect(a.porTipo.map((t) => t.tipo)).toEqual(['ZREP', 'ZIND'])
    expect(a.porTipo[0]).toEqual({ tipo: 'ZREP', n: 2, enCero: 1, valor: 50 })
  })

  it('materiales ordenados por valor de mayor a menor', () => {
    const a = ok([
      fila({ material: '1', libre: '1', valor: '5' }),
      fila({ material: '2', libre: '1', valor: '50' }),
      fila({ material: '3', libre: '1', valor: '20' }),
    ])
    expect(a.materiales.map((m) => m.material)).toEqual(['2', '3', '1'])
  })

  it('NO USAR en la descripción: total y con stock', () => {
    const a = ok([
      fila({ material: '1', descripcion: 'VALVULA NO USAR', libre: '2' }),
      fila({ material: '2', descripcion: 'bomba no usar', libre: '0' }),
      fila({ material: '3', descripcion: 'RODAMIENTO', libre: '1' }),
    ])
    expect(a.noUsar).toEqual({ total: 2, conStock: 1 })
  })

  it('con stock y valor 0 se cuenta aparte', () => {
    const a = ok([
      fila({ material: '1', libre: '2', valor: '0' }),
      fila({ material: '2', libre: '2', valor: '8' }),
      fila({ material: '3', libre: '0', valor: '0' }),
    ])
    expect(a.conStockValorCero).toBe(1)
  })
})

describe('analizaMb52 · filas de totales', () => {
  it('la fila de totales (Material vacío) se excluye y se cuenta, sin duplicar el valor', () => {
    const a = ok([
      fila({ material: '1001', libre: '1', valor: '10' }),
      fila({ material: '1002', libre: '1', valor: '15' }),
      fila({ material: '', descripcion: '', libre: '2', valor: '25', tipo: '' }),
    ])
    expect(a.filasExcluidas).toBe(1)
    expect(a.valorTotal).toBe(25)
    expect(a.totalMateriales).toBe(2)
    expect(a.avisos.join(' ')).toContain('totales')
  })
})

describe('analizaMb52 · material repetido', () => {
  it('el mismo material en dos almacenes se agrupa: suma cantidad y valor', () => {
    const a = ok([
      fila({ material: '1001', almacen: 'A1', libre: '2', valor: '20' }),
      fila({ material: '1001', almacen: 'A2', libre: '3', valor: '30' }),
    ])
    expect(a.totalMateriales).toBe(1)
    expect(a.materiales[0]?.cantidad).toBe(5)
    expect(a.materiales[0]?.valor).toBe(50)
    expect(a.conStock).toBe(1)
  })
})

describe('analizaMb52 · decimales con punto', () => {
  it('suma celdas de texto con punto decimal sin perder decimales', () => {
    const a = ok([
      fila({ material: '1001', libre: '36.252', valor: '770.9003' }),
      fila({ material: '1002', libre: '1', valor: '36.252' }),
    ])
    expect(a.materiales.find((m) => m.material === '1002')?.valor).toBe(36.25)
    expect(a.valorTotal).toBe(807.15)
    expect(a.materiales.find((m) => m.material === '1001')?.cantidad).toBe(36.252)
    expect(a.celdasInvalidas).toBe(0)
  })
})

describe('analizaMb52 · celdas inválidas', () => {
  it('un texto que no es número se cuenta y se avisa; no vale 0 en silencio', () => {
    const a = ok([
      fila({ material: '1001', libre: '2', valor: '10' }),
      fila({ material: '1002', libre: 'N/D', valor: '5' }),
      fila({ material: '1003', libre: '1', valor: '1.234,5' }),
    ])
    expect(a.celdasInvalidas).toBe(2)
    expect(a.avisos.join(' ')).toContain('2 celdas no son números')
    expect(a.materiales.find((m) => m.material === '1002')?.cantidad).toBe(0)
    expect(a.valorTotal).toBe(15)
  })
})

describe('analizaMb52 · monedas y valor', () => {
  it('más de una moneda: valor null, moneda null y aviso; no se suman entre monedas', () => {
    const a = ok([
      fila({ material: '1001', libre: '1', valor: '10', moneda: 'USD' }),
      fila({ material: '1002', libre: '1', valor: '20', moneda: 'EUR' }),
    ])
    expect(a.valorTotal).toBeNull()
    expect(a.moneda).toBeNull()
    expect(a.materialesAl80).toBeNull()
    expect(a.conStockValorCero).toBeNull()
    expect(a.materiales.every((m) => m.valor === null)).toBe(true)
    expect(a.avisos.join(' ')).toContain('2 monedas')
  })

  it('sin columna de valor: análisis sin valor (null, no 0) y aviso; no es error', () => {
    const columnasSinValor = COLUMNAS.filter((c) => c !== 'Valor libre util.')
    const filas = [
      fila({ material: '1001', libre: '4', valor: '99' }).filter((_, i) => i !== 6),
    ]
    const a = ok(filas, columnasSinValor)
    expect(a.valorTotal).toBeNull()
    expect(a.materialesAl80).toBeNull()
    expect(a.materiales[0]?.valor).toBeNull()
    expect(a.conStock).toBe(1)
    expect(a.avisos.join(' ')).toContain('Valor libre util.')
  })
})

describe('analizaMb52 · columnas por nombre', () => {
  it('ubica las columnas por nombre aunque cambie el orden', () => {
    const orden = [...COLUMNAS].reverse()
    const filaReordenada = [...fila({ material: '1001', libre: '7', valor: '70' })].reverse()
    const a = ok([filaReordenada], orden)
    expect(a.materiales[0]?.material).toBe('1001')
    expect(a.materiales[0]?.cantidad).toBe(7)
    expect(a.valorTotal).toBe(70)
  })

  it('sin Material o sin Libre utilización: error con las columnas que faltan', () => {
    const sinMaterial = COLUMNAS.filter((c) => c !== 'Material')
    const r1 = analizaMb52(sinMaterial, [])
    expect(r1).toEqual({ ok: false, faltan: ['Material'] })
    const sinLibre = COLUMNAS.filter((c) => c !== 'Libre utilización')
    const r2 = analizaMb52(sinLibre, [])
    expect(r2).toEqual({ ok: false, faltan: ['Libre utilización'] })
  })
})

describe('analizaMb52 · 80 % del valor', () => {
  it('cuenta cuántos materiales suman el 80 % del valor, de mayor a menor', () => {
    // 60 + 30 = 90 ≥ 80 % de 100: dos materiales.
    const a = ok([
      fila({ material: '1', libre: '1', valor: '60' }),
      fila({ material: '2', libre: '1', valor: '30' }),
      fila({ material: '3', libre: '1', valor: '10' }),
    ])
    expect(a.materialesAl80).toBe(2)
  })

  it('exactamente en el 80 % se cuenta hasta ese material', () => {
    // 80 de 100 con el primero: un solo material.
    const a = ok([
      fila({ material: '1', libre: '1', valor: '80' }),
      fila({ material: '2', libre: '1', valor: '20' }),
    ])
    expect(a.materialesAl80).toBe(1)
  })
})
