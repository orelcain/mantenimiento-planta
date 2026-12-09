/** IW39, IH08 y gasto por máquina. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIh08, maquinaPrincipal } from './analisisIh08'
import { analizaIw39, nombreArea, resumeOrdenes } from './analisisIw39'
import { analizaMb51 } from './analisisMb51'
import { analizaMb52 } from './analisisMb52'
import { cruzaGastoPorMaquina, gastoEnRango } from './gastoPorMaquina'

function ok<T>(r: { ok: true; analisis: T } | { ok: false; faltan: string[] }): T {
  if (!r.ok) throw new Error(r.faltan.join())
  return r.analisis
}

const COL39 = ['Orden', 'Clase de orden', 'Texto breve', 'Status sistema', 'Equipo', 'Descripción', 'Ubicac.técnica', 'Descripción (2)', 'Fe.inic.extrema', 'Fe.fin extrema']
const orden = (n: string, o: Partial<Record<'clase' | 'status' | 'equipo' | 'ub' | 'inicio' | 'fin', string>> = {}) => [
  n, o.clase ?? 'ZA31', 'TEXTO', o.status ?? 'CTEC NOTI', o.equipo ?? '', o.equipo ? `EQ ${o.equipo}` : '',
  o.ub ?? 'A-B-C-NORTE', 'PLANTA NORTE', o.inicio ?? '2030-02-01', o.fin ?? '2030-02-02',
]
const iw39 = (...f: string[][]) => ok(analizaIw39(COL39, f))
const ih08 = (...f: string[][]) => ok(analizaIh08(['Equipo', 'Descripción', 'Ubicac.técnica', 'Equipo superior'], f))
const mb52 = (...f: string[][]) => ok(analizaMb52(['Material', 'Descripción del material', 'Libre utilización', 'Valor libre util.', 'Moneda', 'Tipo de material'], f))
const COL51 = ['Material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Impte.mon.local', 'Moneda', 'Orden']
const mb51 = (...f: string[][]) => ok(analizaMb51(COL51, f))
const salida = (mat: string, q: number, v: number, o: string, clase = '261', fecha = '2030-02-01') => [mat, clase, fecha, String(q), String(v), 'USD', o]

describe('analizaIw39 y resumeOrdenes', () => {
  it('dice qué columnas faltan', () => {
    expect(analizaIw39(['Orden'], [])).toMatchObject({ ok: false, faltan: expect.arrayContaining(['Status sistema', 'Equipo']) })
  })

  it('abierta: creada o liberada; nunca cerrada ni bloqueada', () => {
    const a = iw39(
      orden('1', { status: 'LIB. KKMP' }), orden('2', { status: 'CRTD' }), orden('3', { status: 'BLOQ LIB.' }),
      orden('4', { status: 'CTEC' }), orden('5', { status: 'CERR NEJE' }), orden('1', { status: 'CTEC' }), orden(''),
    )
    expect([...a.ordenes.values()].filter((o) => o.abierta).map((o) => o.orden)).toEqual(['1', '2'])
    expect(a.avisos).toEqual(['Órdenes repetidas que no se contaron: 1.', 'Órdenes bloqueadas que no se cuentan como abiertas: 1.'])
  })

  it('atrasada: el fin es anterior a la fecha de los datos; el mismo día no', () => {
    const r = resumeOrdenes(iw39(
      orden('1', { status: 'LIB.', fin: '2030-03-04' }), orden('2', { status: 'LIB.', fin: '2030-03-05' }),
      orden('3', { status: 'LIB. NOTI', fin: '2030-02-03', equipo: '7' }), orden('4', { status: 'CTEC', fin: '2030-01-01' }),
      orden('5', { status: 'LIB.', fin: '' }),
    ), '2030-03-05')
    expect(r.atrasadas.map((o) => [o.orden, o.dias, o.notificada])).toEqual([['3', 30, true], ['1', 1, false]])
    expect(r.abiertas).toBe(4)
    expect(r.porEquipo[0]).toMatchObject({ equipo: '7', atrasadas: 1 })
  })

  it('cuenta por clase solo el año de los datos', () => {
    const r = resumeOrdenes(iw39(
      orden('1', { clase: 'ZA30', equipo: '7' }), orden('2', { clase: 'ZA31' }), orden('3', { clase: 'ZA32' }),
      orden('4', { clase: 'PM01' }), orden('5', { clase: 'ZA30', inicio: '2029-12-31', equipo: '7' }),
    ), '2030-03-05')
    expect(r).toMatchObject({ total: 4, correctivas: 1, preventivas: 1, mejoras: 1, otras: 1, sinEquipo: 3 })
    expect(r.porEquipo).toMatchObject([{ equipo: '7', correctivas: 1 }])
  })

  it('nombra el área por el archivo y, si no está, por el código', () => {
    const { areas } = iw39(orden('1'))
    expect(nombreArea(areas, 'A-B-C-NORTE-X')).toBe('Norte')
    expect(nombreArea(areas, 'A-B-C-SUR-X')).toBe('SUR')
    expect(nombreArea(areas, '')).toBe('Sin ubicación')
  })
})

describe('maquinaPrincipal', () => {
  const a = ih08(['1', 'A', '', ''], ['2', 'B', '', '1'], ['3', 'C', '', '2'], ['4', 'D', '', '99'], ['6', 'F', '', '5'], ['5', 'E', '', '6'], ['7', 'G', '', '6'])
  it('sube toda la cadena', () => expect(maquinaPrincipal(a, '3')).toBe('1'))
  it('se queda en el equipo si su superior no está', () => expect(maquinaPrincipal(a, '4')).toBe('4'))
  it('un equipo desconocido es su propia máquina', () => expect(maquinaPrincipal(a, '88')).toBe('88'))
  it('un ciclo termina y da una sola máquina', () => {
    expect(['5', '6', '7'].map((e) => maquinaPrincipal(a, e))).toEqual(['5', '5', '5'])
  })
})

describe('cruzaGastoPorMaquina', () => {
  const ordenes = iw39(orden('o1', { equipo: '1' }), orden('o2', { equipo: '2' }), orden('o3', { ub: 'A-B-C-NORTE-Q' }))
  const equipos = ih08(['1', 'MÁQUINA', 'A-B-C-NORTE', ''], ['2', 'BOMBA', 'A-B-C-NORTE', '1'])
  const stock = mb52(['m1', 'P1', '0', '0', 'USD', 'ZREP'], ['m2', 'P2', '4', '9', 'USD', 'ZREP'], ['m3', 'P3', '0', '0', 'USD', 'ZIND'])

  it('suma los componentes en la máquina, sin contar doble, y aparta lo que no tiene máquina', () => {
    const g = cruzaGastoPorMaquina(mb51(
      salida('m1', -2, -20, 'o1'), salida('m1', -1, -10, 'o2'), salida('m2', -1, -5, 'o2'),
      salida('m2', -1, -7, 'o3'), salida('m2', -1, -3, 'o9'), salida('m2', -1, -100, ''),
    ), ordenes, equipos, stock)
    expect(g).toMatchObject({ total: 45, conMaquina: 35, sinMaquina: 7, sinOrden: { valor: 3, ordenes: 1 }, repuestosEnCero: 1 })
    expect(g?.maquinas).toHaveLength(1)
    expect(g?.maquinas[0]).toMatchObject({
      equipo: '1', valor: 35, ordenes: 2, usados: 2, enCero: 1,
      equipos: [{ equipo: '1', valor: 20 }, { equipo: '2', valor: 15 }],
    })
    expect(g?.maquinas[0]?.materiales[0]).toMatchObject({ material: 'm1', cantidad: 3, valor: 30, stock: 0, enCero: true })
    expect(g?.ubicaciones).toMatchObject([{ ubicacion: 'A-B-C-NORTE-Q', valor: 7, ordenes: 1 }])
  })

  it('en cero: ni lo devuelto, ni lo que no es repuesto, ni lo que no está en el MB52', () => {
    const g = cruzaGastoPorMaquina(mb51(
      salida('m1', -1, -10, 'o1'), salida('m1', 1, 10, 'o1', '262'), salida('m3', -1, -1, 'o1'), salida('m8', -1, -1, 'o1'),
    ), ordenes, equipos, stock)
    expect(g?.repuestosEnCero).toBe(0)
    expect(g?.maquinas[0]?.materiales.find((m) => m.material === 'm8')?.stock).toBeNull()
  })

  it('con dos monedas no calcula', () => {
    const otra = ['m1', '261', '2030-02-01', '-1', '-5', 'CLP', 'o1']
    expect(cruzaGastoPorMaquina(mb51(salida('m1', -1, -5, 'o1'), otra), ordenes, equipos, stock)).toBeNull()
  })
})

describe('gasto por mes', () => {
  const ordenes = iw39(orden('o1', { equipo: '1' }), orden('o2', { equipo: '2', clase: 'ZA30' }), orden('o3', { equipo: '1', clase: 'ZA30' }))
  const equipos = ih08(['1', 'MÁQUINA', 'A-B-C-NORTE', ''], ['2', 'BOMBA', 'A-B-C-NORTE', '1'])
  const stock = mb52(['m1', 'P1', '0', '0', 'USD', 'ZREP'])
  const mes = (mat: string, q: number, v: number, o: string, fecha: string, clase = '261') => salida(mat, q, v, o, clase, fecha)
  const g = cruzaGastoPorMaquina(mb51(
    mes('m1', -1, -10, 'o1', '2030-02-03'), mes('m1', -1, -5, 'o1', '2030-03-01'), mes('m2', -1, -5, 'o2', '2030-03-20'),
    mes('m2', -1, -4, 'o3', '2030-03-21'), mes('m2', 1, 4, 'o3', '2030-03-22', '262'),
    mes('m1', 2, 12, 'o1', '2030-04-02', '262'), mes('m3', -1, -1, 'o2', '2030-04-09'),
    mes('m3', -1, -2, 'o1', 'sin fecha'),
  ), ordenes, equipos, stock)
  const m = g!.maquinas[0]!

  it('agrupa por mes de la fecha contable, con el grupo sin fecha al final', () => {
    expect(m.meses.map((x) => [x.mes, x.valor, x.ordenes])).toEqual([
      ['2030-02', 10, ['o1']],
      ['2030-03', 10, ['o1', 'o2', 'o3']],
      ['2030-04', -11, ['o1', 'o2']],
      [null, 2, ['o1']],
    ])
  })

  it('los meses suman el gasto de la máquina; partir una orden en meses no cambia el total', () => {
    expect(m.meses.reduce((s, x) => s + x.valor, 0)).toBe(m.valor)
    expect(g).toMatchObject({ total: 11, conMaquina: 11 })
    expect(m.ordenes).toBe(3)
  })

  it('cuenta la orden aunque su neto del mes sea 0, y los materiales distintos con movimiento', () => {
    const marzo = m.meses[1]!
    expect(marzo.clases).toEqual([{ clase: 'ZA30', ordenes: 2 }, { clase: 'ZA31', ordenes: 1 }])
    expect(marzo.materiales.map((x) => [x.material, x.cantidad, x.valor])).toEqual([['m1', 1, 5], ['m2', 1, 5]])
  })

  it('trae cada orden con su clase, monto y materiales, de la más cara a la más barata', () => {
    expect(m.ordenesDetalle.map((o) => [o.orden, o.clase, o.inicio, o.valor, o.materiales.length])).toEqual([
      ['o2', 'ZA30', '2030-02-01', 6, 2], ['o1', 'ZA31', '2030-02-01', 5, 2], ['o3', 'ZA30', '2030-02-01', 0, 1],
    ])
    expect(m.ordenesDetalle.reduce((s, o) => s + o.valor, 0)).toBe(m.valor)
  })

  it('cada material sabe su tipo, su última salida y las clases de orden donde se usó', () => {
    expect(m.materiales.find((x) => x.material === 'm1')).toMatchObject({ tipo: 'ZREP', clases: ['ZA31'] })
    expect(m.materiales.find((x) => x.material === 'm2')).toMatchObject({ tipo: null, ultima: '2030-03-22', clases: ['ZA30'] })
  })

  it('en un mes con devoluciones ordena por importe absoluto', () => {
    expect(m.meses[2]!.materiales.map((x) => [x.material, x.cantidad, x.valor])).toEqual([['m1', -2, -12], ['m3', 1, 1]])
  })

  it('un rango suma sus meses y cuenta cada orden una sola vez', () => {
    const r = gastoEnRango(m, '2030-02', '2030-03')
    expect(r).toMatchObject({ valor: 20, ordenes: 3, meses: [{ mes: '2030-02', valor: 10, ordenes: 1 }, { mes: '2030-03', valor: 10, ordenes: 3 }] })
    expect(r.mayor?.mes.mes).toBe('2030-02')
    expect(r.mayor?.parte).toBe(0.5)
  })

  it('sin gasto positivo no hay mes mayor; el grupo sin fecha no entra a ningún rango', () => {
    expect(gastoEnRango(m, '2030-04', '2030-04')).toMatchObject({ valor: -11, ordenes: 2, mayor: null })
    expect(gastoEnRango(m, '2030-01', '2030-12').valor).toBe(9)
    expect(gastoEnRango(m, '2031-01', '2031-12')).toMatchObject({ meses: [], valor: 0, ordenes: 0, mayor: null })
  })
})
