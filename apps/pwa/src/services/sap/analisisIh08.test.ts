/** IH08 (equipos). Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIh08, resumeEquipos } from './analisisIh08'
import { periodoDe } from './periodoSap'
import type { AvisoSap } from './analisisIw29'
import type { OrdenSap } from './analisisIw39'

const COL = ['Equipo', 'Descripción', 'Ubicac.técnica', 'Descripción (2)', 'Equipo superior', 'Indicador ABC', 'Status sistema', 'Año construc.', 'Fabricante']
const eq = (n: string, sup = '', abc = 'A', ub = 'X-Y-Z-NORTE-L1', status = 'MONT') => [n, `EQUIPO ${n}`, ub, 'LINEA', sup, abc, status, '2030', '']
function ih08(...f: string[][]) {
  const r = analizaIh08(COL, f)
  if (!r.ok) throw new Error(r.faltan.join())
  return r.analisis
}
const aviso = (equipo: string, parada = false) => ({ equipo, parada }) as AvisoSap
const orden = (n: string, equipo: string, clase = 'ZA31', inicio = '2030-02-01') =>
  [n, { orden: n, equipo, clase, inicio }] as [string, OrdenSap]

// 10 ← 11 ← 12 (máquina con nieto), 20 suelta B, 30 C sin ubicación, 40 colgado de 99 (no está), 50 no activo.
const base = () => ih08(eq('10'), eq('11', '10', 'B'), eq('12', '11'), eq('20', '', 'B'), eq('30', '', 'C', ''), eq('40', '99'), eq('50', '', 'A', 'X-Y-Z-SUR', 'DISP NOAC'))

describe('analizaIh08', () => {
  it('dice qué columnas faltan', () => {
    expect(analizaIh08(['Equipo'], [])).toEqual({ ok: false, faltan: ['Equipo superior'] })
  })

  it('lee criticidad, año y nombre de la ubicación', () => {
    expect(base().equipos.get('11')).toMatchObject({ abc: 'B', anio: '2030', nombreUbicacion: 'LINEA', superior: '10' })
  })
})

describe('resumeEquipos', () => {
  it('suma avisos, paradas y preventivas del año en la máquina y sus componentes', () => {
    const avisos = [aviso('10', true), aviso('12'), aviso('12', true), aviso('20'), aviso('77')]
    const ordenes = new Map([orden('1', '12'), orden('2', '10'), orden('3', '10', 'ZA30'), orden('4', '10', 'ZA31', '2029-12-31'), orden('5', '20')])
    const r = resumeEquipos(base(), avisos, ordenes, periodoDe('2030-12-31'))
    expect(r.equipos).toBe(7)
    expect(r.porAbc).toEqual({ A: 3, B: 1, C: 1, sin: 0 })
    const m10 = r.maquinas.find((m) => m.equipo === '10')
    expect(m10).toMatchObject({ equipos: 3, avisos: 3, paradas: 2, preventivas: 2 })
    expect(r.maquinas.map((m) => m.equipo)).toEqual(['10', '40', '50', '20', '30'])
    expect(r.criticasSinPreventiva?.map((m) => m.equipo)).toEqual(['40', '50'])
  })

  it('arma el árbol de la máquina con las cifras de cada equipo', () => {
    const r = resumeEquipos(base(), [aviso('12')], null, periodoDe('2030-12-31'))
    expect(r.arbol('10').map((e) => [e.equipo, e.nivel, e.avisos, e.preventivas])).toEqual([
      ['10', 0, 0, null], ['11', 1, 0, null], ['12', 2, 1, null],
    ])
    expect(r.criticasSinPreventiva).toBeNull()
  })

  it('lista lo que hay que revisar en el maestro', () => {
    expect(resumeEquipos(base(), null, null, periodoDe('2030-12-31')).revisar).toEqual([
      { equipo: '30', nombre: 'EQUIPO 30', motivos: ['Sin ubicación técnica'] },
      { equipo: '40', nombre: 'EQUIPO 40', motivos: ['Montado en un equipo que no está en el archivo'] },
      { equipo: '50', nombre: 'EQUIPO 50', motivos: ['Disponible, no activo'] },
    ])
  })

  it('no se cuelga con un ciclo', () => {
    const r = resumeEquipos(ih08(eq('1', '2'), eq('2', '1')), null, null, periodoDe('2030-12-31'))
    expect(r.maquinas.map((m) => [m.equipo, m.equipos])).toEqual([['1', 2]])
    expect(r.arbol('1').map((e) => e.equipo)).toEqual(['1', '2'])
  })
})
