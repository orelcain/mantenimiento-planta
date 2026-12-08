/**
 * Prueba de RENDER de «Carga manual desde SAP» con datos de mentira (sin Firestore ni lectura de archivos).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CargaSap, EstadoReporte } from '@/services/sap/sapCarga'
import { CargaSapVista, type BorradorVista, type CargaSapVistaProps, type FilaReporteVista } from '../CargaSapVista'

afterEach(cleanup)

const carga = (over: Partial<CargaSap> = {}): CargaSap => ({
  id: 'c1',
  reporte: 'MB52',
  archivo: 'MB52_planta.xlsx',
  hoja: 'Hoja1',
  columnas: ['Material', 'Almacén'],
  totalFilas: 120,
  totalPartes: 1,
  huella: 'h',
  datosAl: '2026-03-15',
  subidaPor: 'u',
  subidaEnMs: 1_700_000_000_000,
  estado: 'lista',
  ...over,
})

function filas(): FilaReporteVista[] {
  return ['MB52', 'MB51', 'IW29', 'IW39', 'IH08', 'OTRO'].map((r) => {
    const reporte = r as FilaReporteVista['reporte']
    const estado: EstadoReporte = reporte === 'MB52' ? 'al-dia' : reporte === 'OTRO' ? 'guardado' : 'sin-cargar'
    return {
      reporte,
      estado,
      vigente: reporte === 'MB52' ? carga() : null,
      dias: reporte === 'MB52' ? 2 : null,
      historial: reporte === 'MB52' ? [carga()] : [],
    }
  })
}

const borrador: BorradorVista = {
  archivo: 'mb52_marzo.xlsx',
  tamano: '1,2 MB',
  hoja: 'Hoja1',
  columnas: ['Material', 'Almacén'],
  filas: 3,
  muestra: [
    ['000123', 'PL01'],
    ['000045', 'PL02'],
    ['000777', 'PL01'],
  ],
  reporte: 'MB52',
  reporteDetectado: 'MB52',
  aviso: null,
  datosAl: '2026-03-15',
  hoyIso: '2026-03-17',
  errorDatos: null,
}

function props(over: Partial<CargaSapVistaProps> = {}): CargaSapVistaProps {
  return {
    resumen: { alDia: 1, porActualizar: 0, sinCargar: 4 },
    filas: filas(),
    borrador: null,
    progreso: null,
    error: null,
    ok: null,
    cargando: false,
    errorLista: null,
    onArchivo: vi.fn(),
    onCambiarReporte: vi.fn(),
    onCambiarDatosAl: vi.fn(),
    onGuardar: vi.fn(),
    onCancelar: vi.fn(),
    onBorrar: vi.fn(),
    ...over,
  }
}

describe('CargaSapVista · vista previa antes de guardar', () => {
  it('sin archivo elegido no hay vista previa ni botón Guardar', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.queryByRole('button', { name: 'Guardar carga' })).toBeNull()
    expect(screen.queryByLabelText('Vista previa antes de guardar')).toBeNull()
  })

  it('con un borrador muestra archivo, filas, columnas, selector de reporte y las primeras filas antes de guardar', () => {
    render(<CargaSapVista {...props({ borrador })} />)
    expect(screen.getByLabelText('Vista previa antes de guardar')).toBeTruthy()
    expect(screen.getByText('mb52_marzo.xlsx')).toBeTruthy()
    expect(screen.getByText(/3 filas · 2 columnas/)).toBeTruthy()
    expect(screen.getByLabelText('Tipo de reporte')).toBeTruthy()
    expect(screen.getByText('000123')).toBeTruthy() // el código con ceros se ve tal cual
    expect(screen.getByRole('button', { name: 'Guardar carga' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
  })

  it('Cancelar llama a onCancelar y no guarda', () => {
    const p = props({ borrador })
    render(<CargaSapVista {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(p.onCancelar).toHaveBeenCalledTimes(1)
    expect(p.onGuardar).not.toHaveBeenCalled()
  })

  it('Guardar carga llama a onGuardar', () => {
    const p = props({ borrador })
    render(<CargaSapVista {...p} />)
    fireEvent.click(screen.getByRole('button', { name: 'Guardar carga' }))
    expect(p.onGuardar).toHaveBeenCalledTimes(1)
  })

  it('una fecha de datos no válida deshabilita Guardar y muestra el motivo', () => {
    render(<CargaSapVista {...props({ borrador: { ...borrador, errorDatos: 'La fecha de los datos no puede ser futura.' } })} />)
    expect(screen.getByRole('button', { name: 'Guardar carga' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/no puede ser futura/)).toBeTruthy()
  })

  it('aviso de detección distinto del preseleccionado se muestra', () => {
    render(<CargaSapVista {...props({ borrador: { ...borrador, aviso: 'Este archivo parece IW29. Revisa el tipo antes de guardar.' } })} />)
    expect(screen.getByText(/Este archivo parece IW29/)).toBeTruthy()
  })
})

describe('CargaSapVista · progreso y error', () => {
  it('muestra «Guardando parte 2 de 4…» durante la escritura y bloquea Guardar', () => {
    render(<CargaSapVista {...props({ borrador, progreso: { parte: 2, total: 4 } })} />)
    expect(screen.getByText('Guardando parte 2 de 4…')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Guardar carga' }).hasAttribute('disabled')).toBe(true)
  })

  it('un error se muestra en la vista previa', () => {
    render(<CargaSapVista {...props({ borrador, error: 'Este archivo ya está cargado.' })} />)
    expect(screen.getByRole('alert').textContent).toContain('Este archivo ya está cargado.')
  })

  it('el mensaje de éxito solo aparece cuando la vista lo recibe', () => {
    render(<CargaSapVista {...props({ ok: 'Carga guardada: mb52_marzo.xlsx.' })} />)
    expect(screen.getByRole('status').textContent).toContain('Carga guardada')
  })
})

describe('CargaSapVista · filas por reporte y vigencia', () => {
  it('muestra el resumen y una fila por reporte en el orden acordado', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByLabelText('Resumen de vigencia').textContent).toBe('1 al día · 0 por actualizar · 4 sin cargar')
    const nombres = ['MB52 Stock', 'MB51 Consumos', 'IW29 Avisos', 'IW39 Órdenes', 'IH08 Equipos', 'Otro']
    for (const n of nombres) expect(screen.getByText(n)).toBeTruthy()
    expect(screen.queryByText(/ME2M|IP24/)).toBeNull()
  })

  it('fecha de datos en DD-MM-AAAA sin corrimiento', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText(/Datos al 15-03-2026 · hace 2 días · 120 filas/)).toBeTruthy()
  })

  it('Otro se guarda sin vigencia', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText('Guardado')).toBeTruthy()
  })
})
