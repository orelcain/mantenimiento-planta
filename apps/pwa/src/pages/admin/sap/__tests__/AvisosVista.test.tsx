/** Render de la vista de avisos (IW29). Datos INVENTADOS (el repo es público). */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { analizaIw29, resumeAvisos } from '@/services/sap/analisisIw29'
import { AvisosVista } from '../MaquinasOrdenesVistas'

afterEach(cleanup)

const COL = ['Notificación', 'Fe.notif.', 'Descripción', 'Ubicac.técnica', 'Equipo', 'Parada', 'Orden', 'Status sistema', 'Descripción (2)', 'Descripción (3)']
const r = analizaIw29(COL, [
  ['1', '2030-03-05', 'MC FALLA RODILLO', 'A-B-C-NORTE-L1', '10', 'X', '900', 'METR ORAS', 'MAQUINA DIEZ', 'LINEA UNO'],
  ['2', '2030-03-01', 'MP REVISAR PISO', 'A-B-C-NORTE-L2', '', 'X', '901', 'MECE ORAS', '', 'LINEA DOS'],
  ['3', '2030-01-10', 'MJ PINTAR BARANDA', 'A-B-C', '', '', '', 'MEAB', '', 'CENTRO'],
  ['4', '2030-03-02', 'MP NORTE', 'A-B-C-NORTE', '', '', '902', 'METR', '', 'PLANTA NORTE'],
])
if (!r.ok) throw new Error()
const resumen = resumeAvisos(r.analisis, '2030-03-10', null, new Set(['900', '901']))

describe('AvisosVista', () => {
  it('muestra cifras, máquina, paradas, sin orden y la nota del IW39', () => {
    render(<AvisosVista resumen={resumen} areas={r.analisis.areas} advertencias={[]} datosAl="2030-03-10" porActualizar={false} />)
    expect(screen.getByText('avisos · 1 correctivos (MC)')).toBeTruthy()
    expect(screen.getByText('con «Parada», 1 de ellos correctivos')).toBeTruthy()
    expect(screen.getAllByText('MAQUINA DIEZ').length).toBeGreaterThan(0)
    expect(screen.getByText('MC FALLA RODILLO')).toBeTruthy()
    expect(screen.getByText('MJ PINTAR BARANDA')).toBeTruthy()
    expect(screen.getByText('CENTRO · Centro (general) · 3')).toBeTruthy()
    expect(screen.getByText('Abierto')).toBeTruthy()
    expect(screen.getByText('59 días')).toBeTruthy()
    expect(screen.getByText(/1 aviso con una orden que no está en el IW39/)).toBeTruthy()
  })

  it('«Sin máquina» agrupa las paradas por ubicación', () => {
    render(<AvisosVista resumen={resumen} areas={r.analisis.areas} advertencias={[]} datosAl="2030-03-10" porActualizar={false} />)
    fireEvent.click(screen.getByText('Sin máquina 1'))
    expect(screen.getByText('LINEA DOS')).toBeTruthy()
    expect(screen.getByText('1 aviso')).toBeTruthy()
  })
})
