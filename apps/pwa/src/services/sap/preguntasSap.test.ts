/** Preguntas cruzadas y período. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIh08 } from './analisisIh08'
import type { AvisoSap } from './analisisIw29'
import type { OrdenSap } from './analisisIw39'
import type { GastoPorMaquina } from './gastoPorMaquina'
import { enPeriodo, filasEnPeriodo, periodoDe } from './periodoSap'
import { correctivosPorMaquina, paradasSinResolver, repuestosCriticosEnCero } from './preguntasSap'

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
