/** Render de la vista de equipos (IH08). Datos INVENTADOS (el repo es público). */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { analizaIh08, resumeEquipos } from '@/services/sap/analisisIh08'
import type { AvisoSap } from '@/services/sap/analisisIw29'
import type { OrdenSap } from '@/services/sap/analisisIw39'
import { periodoDe } from '@/services/sap/periodoSap'
import { EquiposVista } from '../MaquinasOrdenesVistas'

afterEach(cleanup)

const r = analizaIh08(['Equipo', 'Descripción', 'Ubicac.técnica', 'Equipo superior', 'Indicador ABC'], [
  ['10', 'MAQUINA DIEZ', 'A-B-C-NORTE-L1', '', 'A'],
  ['11', 'MOTOR ONCE', 'A-B-C-NORTE-L1', '10', 'B'],
  ['20', 'MAQUINA VEINTE', 'A-B-C-SUR', '', 'A'],
  ['30', 'BOMBA TREINTA', '', '99', 'C'],
])
if (!r.ok) throw new Error()
const avisos = [{ equipo: '11', parada: true }, { equipo: '10', parada: false }] as AvisoSap[]
const ordenes = new Map([['1', { orden: '1', equipo: '11', clase: 'ZA31', inicio: '2030-02-01' } as OrdenSap]])
const areas = new Map([['A-B-C-NORTE', 'PLANTA NORTE']])

describe('EquiposVista', () => {
  it('muestra cifras, máquinas, componentes, críticas sin preventiva y lo que hay que revisar', () => {
    render(
      <EquiposVista resumen={resumeEquipos(r.analisis, avisos, ordenes, periodoDe('2030-12-31'))} areas={areas} datosAl="2030-03-10" periodo="de 2030" porActualizar={[]} faltan={[]} />,
    )
    expect(screen.getByText('máquinas, con 4 equipos en total')).toBeTruthy()
    expect(screen.getByText('Equipos al 10-03-2030 · avisos y preventivas de 2030')).toBeTruthy()
    expect(screen.getByText('MAQUINA DIEZ · Norte')).toBeTruthy()
    expect(screen.getByText('MOTOR ONCE')).toBeTruthy()
    expect(screen.getAllByText('MAQUINA VEINTE').length).toBe(2)
    expect(screen.getByText('Montado en un equipo que no está en el archivo; Sin ubicación técnica · 30')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'C' }))
    expect(screen.getByText('BOMBA TREINTA · Sin ubicación')).toBeTruthy()
  })

  it('sin IW39 no inventa preventivas y avisa qué falta', () => {
    render(
      <EquiposVista resumen={resumeEquipos(r.analisis, null, null, periodoDe('2030-12-31'))} areas={new Map()} datosAl="2030-03-10" periodo="de 2030" porActualizar={['IH08']} faltan={['IW29', 'IW39']} />,
    )
    expect(screen.getByText('Sin IW29 ni IW39: faltan esas cifras.')).toBeTruthy()
    expect(screen.getByText('IH08 por actualizar')).toBeTruthy()
    expect(screen.queryByText('Críticas sin preventiva')).toBeNull()
    expect(screen.queryAllByText('preventivas').length).toBe(0)
  })
})
