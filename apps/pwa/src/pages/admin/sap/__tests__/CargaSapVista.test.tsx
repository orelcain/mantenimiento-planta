/**
 * Prueba de RENDER de «Archivos SAP» con datos de mentira (sin Firestore ni lectura de archivos).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { CargaSap, EstadoReporte } from '@/services/sap/sapCarga'
import { CargaSapVista, type BorradorVista, type CargaSapVistaProps, type FilaReporteVista } from '../CargaSapVista'

afterEach(cleanup)

/** Fila (tr) de la tabla de reportes. El nombre aparece también en el panel de detalle: se toma la de la tabla. */
function filaDe(nombre: string): HTMLElement {
  const tr = screen.getAllByText(nombre).map((el) => el.closest('tr')).find((x) => x !== null)
  if (!tr) throw new Error(`sin fila para ${nombre}`)
  return tr
}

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

function filas(over: Partial<FilaReporteVista> = {}): FilaReporteVista[] {
  return ['MB52', 'MB51', 'IW29', 'IW39', 'IH08', 'OTRO'].map((r) => {
    const reporte = r as FilaReporteVista['reporte']
    const estado: EstadoReporte = reporte === 'MB52' ? 'al-dia' : reporte === 'OTRO' ? 'guardado' : 'sin-cargar'
    return {
      reporte,
      estado,
      vigente: reporte === 'MB52' ? carga() : null,
      dias: reporte === 'MB52' ? 2 : null,
      historial: reporte === 'MB52' ? [carga()] : [],
      ...(reporte === 'MB52' ? over : {}),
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

describe('CargaSapVista · tabla de reportes y vigencia', () => {
  it('encabezado «N de 5 reportes al día» y una fila por reporte en el orden acordado', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText('1 de 5 reportes al día')).toBeTruthy()
    const nombres = ['MB52 Stock', 'MB51 Consumos', 'IW29 Avisos', 'IW39 Órdenes', 'IH08 Equipos', 'Otro']
    for (const n of nombres) expect(screen.getAllByText(n).length).toBeGreaterThan(0)
    expect(screen.queryByText(/ME2M|IP24/)).toBeNull()
  })

  it('«Sin cargar» aparece solo como estado, no repetido en el texto de la fila', () => {
    render(<CargaSapVista {...props()} />)
    // 4 reportes sin cargar, una pill cada uno. Ningún texto extra.
    expect(screen.getAllByText('Sin cargar')).toHaveLength(4)
  })

  it('no muestra «Historial (0)» cuando no hay cargas', () => {
    render(<CargaSapVista {...props()} />)
    fireEvent.click(filaDe('IW29 Avisos'))
    expect(screen.queryByText(/Historial \(0\)/)).toBeNull()
    expect(screen.getByText('Historial')).toBeTruthy()
    expect(screen.getByText('Todavía no hay cargas de este reporte.')).toBeTruthy()
  })

  it('fecha de datos en DD-MM-AAAA sin corrimiento, con la vigencia', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText(/Datos al 15-03-2026 · hace 2 días · 120 filas/)).toBeTruthy()
  })

  it('las filas se muestran con separador de miles es-CL', () => {
    render(<CargaSapVista {...props({ filas: filas({ vigente: carga({ totalFilas: 7350 }) }) })} />)
    expect(screen.getAllByText(/7.350 filas/).length).toBeGreaterThan(0)
  })

  it('Otro se guarda sin vigencia', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText('Guardado')).toBeTruthy()
  })
})

describe('CargaSapVista · selección y teclado', () => {
  it('por defecto el reporte seleccionado es el primero (MB52) y su guía va visible sin desplegar', () => {
    render(<CargaSapVista {...props()} />)
    expect(screen.getByText('Cómo exportarlo')).toBeTruthy()
    expect(screen.getByText('Arrastra aquí el Excel de MB52 (PC)')).toBeTruthy()
    expect(screen.getByText('Historial (1)')).toBeTruthy()
  })

  it('Enter sobre una fila la selecciona y el panel cambia al reporte elegido', () => {
    render(<CargaSapVista {...props()} />)
    const fila = filaDe('IW29 Avisos')
    fireEvent.keyDown(fila, { key: 'Enter' })
    expect(screen.getByText('Arrastra aquí el Excel de IW29 (PC)')).toBeTruthy()
    expect(fila.getAttribute('aria-current')).toBe('true')
  })

  it('la flecha abajo mueve la selección a la fila siguiente', () => {
    render(<CargaSapVista {...props()} />)
    fireEvent.keyDown(filaDe('MB52 Stock'), { key: 'ArrowDown' })
    expect(screen.getByText('Arrastra aquí el Excel de MB51 (PC)')).toBeTruthy()
  })

  it('Enter sobre el botón de la fila no cambia la selección (el botón sigue activable)', () => {
    const p = props()
    render(<CargaSapVista {...p} />)
    const boton = screen.getAllByRole('button', { name: 'Subir' })[0] as HTMLElement
    fireEvent.keyDown(boton, { key: 'Enter' })
    expect(screen.getByText('Arrastra aquí el Excel de MB52 (PC)')).toBeTruthy()
  })
})
