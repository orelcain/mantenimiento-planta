/** Preguntas cruzadas y período. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIh08 } from './analisisIh08'
import type { AvisoSap } from './analisisIw29'
import { analizaIw39, type AnalisisIw39, type OrdenAtrasada, type OrdenSap } from './analisisIw39'
import type { AnalisisMb51 } from './analisisMb51'
import type { GastoPorMaquina } from './gastoPorMaquina'
import { enPeriodo, filasEnPeriodo, periodoDe } from './periodoSap'
import {
  concentracionTop,
  consumoPorClase,
  consumoSinOrden,
  correctivosPorMaquina,
  cumplimientoPreventiva,
  equiposConFallasRepetidas,
  paradasSinResolver,
  preventivasAtrasadasCriticas,
  registroDuracionParada,
  repuestosCriticosEnCero,
} from './preguntasSap'

const p = periodoDe('2030-06-15')
const h = analizaIh08(['Equipo', 'Descripción', 'Equipo superior', 'Indicador ABC'], [
  ['10', 'MAQUINA DIEZ', '', 'A'], ['11', 'MOTOR ONCE', '10', 'B'], ['20', 'MAQUINA VEINTE', '', 'B'],
])
if (!h.ok) throw new Error()
const ih08 = h.analisis
const av = (aviso: string, o: Partial<AvisoSap>) => ({ aviso, equipo: '', tipo: 'MP', parada: false, orden: '', fecha: '2030-02-01', ...o }) as AvisoSap
const od = (orden: string, o: Partial<OrdenSap>) => [orden, { orden, equipo: '', clase: 'ZA31', inicio: '2030-02-01', abierta: false, ...o }] as [string, OrdenSap]

describe('periodoSap', () => {
  it('va del 01-01 a datos al y filtra filas por la columna de fecha', () => {
    expect(p).toEqual({ desde: '2030-01-01', hasta: '2030-06-15' })
    expect([enPeriodo('2029-12-31', p), enPeriodo('2030-06-15', p), enPeriodo('2030-06-16', p), enPeriodo(null, p)]).toEqual([false, true, false, false])
    expect(filasEnPeriodo(['Fecha contabiliz.'], [['2030-01-01'], ['2029-05-05'], ['']], ['fecha contabiliz.'], p)).toEqual([['2030-01-01']])
    expect(filasEnPeriodo(['Otra'], [['x']], ['fecha contabiliz.'], p)).toEqual([['x']])
  })
})

describe('preguntasSap', () => {
  it('cuenta correctivos y paradas por máquina principal, solo ZA30 del período', () => {
    const avisos = [av('1', { equipo: '11', tipo: 'MC', parada: true }), av('2', { equipo: '10', tipo: 'MC' }), av('3', { tipo: 'MC' })]
    const ordenes = new Map([od('7', { equipo: '11', clase: 'ZA30' }), od('8', { equipo: '10', clase: 'ZA30', inicio: '2029-01-01' }), od('9', { equipo: '20' })])
    expect(Object.fromEntries(correctivosPorMaquina(avisos, ordenes, ih08, p))).toEqual({
      '10': { avisosMc: 2, ordenesCorrectivas: 1, paradas: 1 },
    })
  })

  it('junta repuestos en cero de máquinas A', () => {
    const mat = (material: string, enCero: boolean, valor: number) => ({ material, descripcion: `PIEZA ${material}`, unidad: 'UN', cantidad: 1, valor, stock: 0, enCero })
    const g = { maquinas: [
      { equipo: '10', nombre: 'MAQUINA DIEZ', materiales: [mat('A1', true, 5), mat('A2', false, 9)] },
      { equipo: '20', nombre: 'MAQUINA VEINTE', materiales: [mat('A1', true, 3)] },
    ] } as unknown as GastoPorMaquina
    expect(repuestosCriticosEnCero(g, ih08)).toEqual([{ material: 'A1', descripcion: 'PIEZA A1', maquinas: ['MAQUINA DIEZ'], valor: 5 }])
  })

  it('separa paradas sin orden y con orden abierta', () => {
    const avisos = [av('1', { parada: true, fecha: '2030-03-01' }), av('2', { parada: true, orden: '7' }), av('3', { parada: true, orden: '8' }), av('4', {})]
    const r = paradasSinResolver(avisos, new Map([od('7', { abierta: true }), od('8', {})]))
    expect([r.sinOrden.map((v) => v.aviso), r.ordenAbierta.map((v) => v.aviso)]).toEqual([['1'], ['2']])
  })
})

describe('preguntas nuevas', () => {
  it('concentración de las que más gastan', () => {
    const g = { conMaquina: 200, maquinas: [{ valor: 100 }, { valor: 60 }, { valor: 40 }] } as unknown as GastoPorMaquina
    expect(concentracionTop(g, 2)).toBeCloseTo(0.8)
    expect(concentracionTop({ ...g, conMaquina: 0 }, 2)).toBeNull()
  })

  it('consumo a órdenes por clase, con la orden fuera del IW39 aparte', () => {
    const mb51 = { consumoOrdenes: 100, porOrden: [{ orden: '7', valor: 60 }, { orden: '8', valor: 30 }, { orden: '9', valor: 10 }] } as unknown as AnalisisMb51
    const iw39 = { ordenes: new Map([od('7', { clase: 'ZA31' }), od('8', { clase: 'ZA30' })]) } as unknown as AnalisisIw39
    expect(consumoPorClase(mb51, iw39)).toEqual({ total: 100, clases: [{ clase: 'ZA31', valor: 60 }, { clase: 'ZA30', valor: 30 }, { clase: '', valor: 10 }] })
    expect(consumoPorClase({ ...mb51, consumoOrdenes: null }, iw39)).toBeNull()
  })

  it('consumo sin orden y sus materiales', () => {
    const mb51 = {
      consumo: 50, consumoOrdenes: 20,
      materiales: [
        { material: 'M1', descripcion: 'ACEITE', valor: 25, valorOrdenes: 20 },
        { material: 'M2', descripcion: 'GRASA', valor: 25, valorOrdenes: 0 },
      ],
    } as unknown as AnalisisMb51
    expect(consumoSinOrden(mb51)).toEqual({ valor: 30, total: 50, materiales: [{ material: 'M2', descripcion: 'GRASA', valor: 25 }, { material: 'M1', descripcion: 'ACEITE', valor: 5 }] })
  })

  it('equipos con fallas repetidas: el equipo del aviso, solo MC', () => {
    const avisos = [
      ...['1', '2', '3'].map((n) => av(n, { equipo: '11', tipo: 'MC', nombreEquipo: 'MOTOR ONCE' })),
      av('4', { equipo: '10', tipo: 'MC' }), av('5', { equipo: '10', tipo: 'MC' }), av('6', { equipo: '10' }), av('7', { tipo: 'MC' }),
    ]
    expect(equiposConFallasRepetidas(avisos, 3).map((e) => [e.equipo, e.avisos])).toEqual([['11', 3]])
    expect(equiposConFallasRepetidas(avisos, 2).map((e) => e.equipo)).toEqual(['11', '10'])
  })

  it('preventivas vencidas del período: hechas y cerradas sin ejecutar', () => {
    const r = analizaIw39(['Orden', 'Clase de orden', 'Status sistema', 'Equipo', 'Ubicac.técnica', 'Fe.inic.extrema', 'Fe.fin extrema'], [
      ['1', 'ZA31', 'CTEC NOTI', '', '', '2030-02-01', '2030-02-02'],
      ['2', 'ZA31', 'CTEC NEJE', '', '', '2030-02-01', '2030-02-02'],
      ['3', 'ZA31', 'LIB.', '', '', '2030-02-01', '2030-02-02'],
      ['4', 'ZA31', 'LIB.', '', '', '2030-06-01', '2030-06-20'], // vence después de datos al
      ['5', 'ZA31', 'CTEC NOTI', '', '', '2029-12-01', '2029-12-02'], // antes del período
      ['6', 'ZA30', 'CTEC NOTI', '', '', '2030-02-01', '2030-02-02'],
    ])
    if (!r.ok) throw new Error()
    expect(r.analisis.ordenes.get('2')?.noEjecutada).toBe(true)
    expect(cumplimientoPreventiva(r.analisis.ordenes, p)).toEqual({ vencidas: 3, ejecutadas: 1, noEjecutadas: 1 })
  })

  it('preventivas atrasadas por máquina principal A', () => {
    const at = (orden: string, equipo: string, clase = 'ZA31') => ({ orden, equipo, clase, dias: 3 }) as OrdenAtrasada
    const r = preventivasAtrasadasCriticas([at('1', '11'), at('2', '10'), at('3', '20'), at('4', '10', 'ZA30'), at('5', '')], ih08)
    expect(r).toEqual([{ equipo: '10', nombre: 'MAQUINA DIEZ', ubicacion: '', atrasadas: 2 }])
  })

  it('cuántas paradas registran su duración', () => {
    const avisos = [av('1', { parada: true, duracionParada: 2 }), av('2', { parada: true, duracionParada: 0 }), av('3', { parada: true, duracionParada: null }), av('4', { duracionParada: 5 })]
    expect(registroDuracionParada(avisos)).toEqual({ conParada: 3, conDuracion: 1 })
  })
})
