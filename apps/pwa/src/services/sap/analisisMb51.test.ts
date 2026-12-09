/** Pruebas del MB51. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaMb51 } from './analisisMb51'

const COLUMNAS = [
  'Nombre del usuario',
  'Material',
  'Clase de movimiento',
  'Descripción material',
  'Fecha de documento',
  'Fecha contabiliz.',
  'Cantidad',
  'Unidad medida base',
  'Impte.mon.local',
  'Moneda',
  'Orden',
]

interface Mov {
  material?: string
  clase?: string
  fecha?: string
  cantidad?: string
  importe?: string
  moneda?: string
  orden?: string
}

function fila(p: Mov): string[] {
  return [
    'USUARIOFICTICIO',
    p.material ?? '1001',
    p.clase ?? '201',
    'PIEZA DE PRUEBA',
    '2019-03-03',
    p.fecha ?? '2030-02-10',
    p.cantidad ?? '-1',
    'UN',
    p.importe ?? '-10',
    p.moneda ?? 'USD',
    p.orden ?? '',
  ]
}

function ok(filas: string[][], columnas = COLUMNAS) {
  const r = analizaMb51(columnas, filas)
  if (!r.ok) throw new Error(`faltan columnas: ${r.faltan.join(', ')}`)
  return r.analisis
}

function sinColumna(nombre: string, filas: string[][]) {
  const i = COLUMNAS.indexOf(nombre)
  return ok(filas.map((f) => f.filter((_, j) => j !== i)), COLUMNAS.filter((c) => c !== nombre))
}

describe('analizaMb51 · consumo y compras', () => {
  it('invierte el signo y resta las devoluciones en las seis clases de consumo', () => {
    const a = ok([
      fila({ clase: '201', importe: '-100' }),
      fila({ clase: '202', importe: '10', cantidad: '1' }),
      fila({ clase: '261', importe: '-200', orden: '9001' }),
      fila({ clase: '262', importe: '20', cantidad: '1', orden: '9001' }),
      fila({ clase: 'Z01', importe: '-50' }),
      fila({ clase: 'Z02', importe: '5', cantidad: '1' }),
    ])
    expect(a.consumo).toBe(315)
    expect(a.consumoOrdenes).toBe(180)
    expect(a.compras).toBe(0)
    expect(a.materiales[0]).toMatchObject({ cantidad: 0, valor: 315, valorOrdenes: 180 })
  })

  it('compras netas = 101 + 102 + 122, fuera del consumo', () => {
    const a = ok([
      fila({ clase: '101', importe: '500', cantidad: '5' }),
      fila({ clase: '102', importe: '-100', cantidad: '-1' }),
      fila({ clase: '122', importe: '-50', cantidad: '-1' }),
    ])
    expect(a.compras).toBe(350)
    expect(a.consumo).toBe(0)
    expect(a.materiales).toEqual([])
  })

  it('los traspasos 3xx no son consumo ni compra, pero sí movimiento', () => {
    const a = ok([fila({ clase: '301', importe: '-70' }), fila({ clase: '309', importe: '-70', material: '1002' })])
    expect(a.consumo).toBe(0)
    expect(a.compras).toBe(0)
    expect([...a.conMovimiento]).toEqual(['1001', '1002'])
    expect(a.avisos).toEqual([])
  })

  it('avisa de una clase que no conoce', () => {
    expect(ok([fila({ clase: '551' })]).avisos.join()).toContain('551')
  })

  it('excluye las filas de totales (sin material)', () => {
    const a = ok([fila({ importe: '-10' }), fila({ material: '', importe: '-9999' })])
    expect(a.movimientos).toBe(1)
    expect(a.filasExcluidas).toBe(1)
    expect(a.consumo).toBe(10)
  })

  it('ordena los materiales por valor neto', () => {
    const a = ok([fila({ material: 'A', importe: '-5' }), fila({ material: 'B', importe: '-50' })])
    expect(a.materiales.map((m) => m.material)).toEqual(['B', 'A'])
  })
})

describe('analizaMb51 · fechas', () => {
  it('agrupa por la fecha contable, no la del documento, y rellena los meses vacíos', () => {
    const a = ok([
      fila({ fecha: '2029-12-30', importe: '-10' }),
      fila({ fecha: '2030-02-02', importe: '-30', clase: '261', orden: '9001' }),
    ])
    expect(a.desde).toBe('2029-12-30')
    expect(a.hasta).toBe('2030-02-02')
    expect(a.porMes).toEqual([
      { mes: '2029-12', valor: 10, valorOrdenes: 0 },
      { mes: '2030-01', valor: 0, valorOrdenes: 0 },
      { mes: '2030-02', valor: 30, valorOrdenes: 30 },
    ])
  })

  it('cuenta días distintos con salida: tres salidas el mismo día son uno y la devolución no suma', () => {
    const a = ok([
      fila({}),
      fila({}),
      fila({}),
      fila({ fecha: '2030-02-11' }),
      fila({ fecha: '2030-02-12', clase: '202', cantidad: '1', importe: '10' }),
    ])
    expect(a.materiales[0]).toMatchObject({ diasConSalida: 2, ultimaSalida: '2030-02-11', cantidad: 3 })
  })

  it('una fecha inválida se avisa y el valor sigue en el total', () => {
    const a = ok([fila({ fecha: '10/02/2030' })])
    expect(a.consumo).toBe(10)
    expect(a.porMes).toEqual([])
    expect(a.avisos.join()).toContain('sin fecha contable válida: 1')
  })
})

describe('analizaMb51 · datos incompletos', () => {
  it('sin una columna necesaria no hay análisis', () => {
    expect(analizaMb51(['Material', 'Cantidad'], [])).toEqual({
      ok: false,
      faltan: ['Clase de movimiento', 'Fecha contabiliz.'],
    })
  })

  it('sin importe el valor es null, no 0', () => {
    const a = sinColumna('Impte.mon.local', [fila({})])
    expect(a.consumo).toBeNull()
    expect(a.compras).toBeNull()
    expect(a.porMes[0]?.valor).toBeNull()
  })

  it('sin columna Orden solo se pierde la parte a órdenes', () => {
    const a = sinColumna('Orden', [fila({})])
    expect(a.consumo).toBe(10)
    expect(a.consumoOrdenes).toBeNull()
  })

  it('con dos monedas no suma valores', () => {
    const a = ok([fila({}), fila({ moneda: 'EUR' })])
    expect(a.consumo).toBeNull()
    expect(a.avisos.join()).toContain('2 monedas')
  })

  it('una celda que no es número se cuenta y se avisa', () => {
    const a = ok([fila({ importe: 'N/D' })])
    expect(a.celdasInvalidas).toBe(1)
    expect(a.avisos).toContain('1 celda no es número y no se contó.')
  })

  it('no arrastra el nombre del usuario al resultado', () => {
    const a = ok([fila({}), fila({ clase: '101' })])
    expect(JSON.stringify({ ...a, conMovimiento: [...a.conMovimiento] })).not.toContain('USUARIOFICTICIO')
  })
})
