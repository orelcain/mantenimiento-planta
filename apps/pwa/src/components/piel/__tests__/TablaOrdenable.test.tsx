import { describe, expect, it } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { ordena, siguienteOrden, useOrden } from '../ordenTabla'
import { ThOrdenable, CampoBusqueda } from '../TablaOrdenable'

interface F { id: string; n: number | null; t: string }
const filas: F[] = [
  { id: 'a', n: 5, t: 'Rodamiento' },
  { id: 'b', n: null, t: 'álabe' },
  { id: 'c', n: 12, t: 'Correa' },
  { id: 'd', n: 5, t: '' },
]

describe('ordena', () => {
  it('ordena números y deja los vacíos al final en los dos sentidos', () => {
    expect(ordena(filas, (f) => f.n, 'asc').map((f) => f.id)).toEqual(['a', 'd', 'c', 'b'])
    expect(ordena(filas, (f) => f.n, 'desc').map((f) => f.id)).toEqual(['c', 'a', 'd', 'b'])
  })

  it('textos sin distinguir tildes ni mayúsculas; vacío al final', () => {
    expect(ordena(filas, (f) => f.t, 'asc').map((f) => f.id)).toEqual(['b', 'c', 'a', 'd'])
  })

  it('códigos con orden numérico y fechas ISO', () => {
    const cods = ['3300000100', '330000020', '3300000099'].map((t) => ({ t }))
    expect(ordena(cods, (f) => f.t, 'asc').map((f) => f.t)).toEqual(['330000020', '3300000099', '3300000100'])
    const fechas = ['2026-03-01', '2025-12-31', '2026-01-15'].map((t) => ({ t }))
    expect(ordena(fechas, (f) => f.t, 'desc').map((f) => f.t)).toEqual(['2026-03-01', '2026-01-15', '2025-12-31'])
  })

  it('no muta la entrada', () => {
    const copia = [...filas]
    ordena(filas, (f) => f.n, 'desc')
    expect(filas).toEqual(copia)
  })
})

describe('siguienteOrden', () => {
  it('natural → inverso → inicial; otra columna parte en su natural', () => {
    const uno = siguienteOrden(null, 'n', 'desc')
    expect(uno).toEqual({ id: 'n', sentido: 'desc' })
    const dos = siguienteOrden(uno, 'n', 'desc')
    expect(dos).toEqual({ id: 'n', sentido: 'asc' })
    expect(siguienteOrden(dos, 'n', 'desc')).toBeNull()
    expect(siguienteOrden(dos, 't', 'asc')).toEqual({ id: 't', sentido: 'asc' })
  })
})

function Tabla() {
  const { ordenadas, alternar, sentidoDe } = useOrden(filas, [{ id: 'n', numero: true, valor: (f: F) => f.n }])
  return (
    <table>
      <thead>
        <tr>
          <ThOrdenable sentido={sentidoDe('n')} onOrdenar={() => alternar('n')} alinear="right">Cantidad</ThOrdenable>
        </tr>
      </thead>
      <tbody>
        {ordenadas.map((f) => (
          <tr key={f.id}><td>{f.id}</td></tr>
        ))}
      </tbody>
    </table>
  )
}

describe('ThOrdenable + useOrden', () => {
  it('ordena con clic, anuncia aria-sort y vuelve al orden inicial', () => {
    render(<Tabla />)
    const th = screen.getByRole('columnheader', { name: 'Cantidad' })
    const ids = () => screen.getAllByRole('cell').map((c) => c.textContent)
    expect(th.getAttribute('aria-sort')).toBe('none')
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
    fireEvent.click(screen.getByRole('button', { name: 'Cantidad' }))
    expect(th.getAttribute('aria-sort')).toBe('descending')
    expect(ids()).toEqual(['c', 'a', 'd', 'b'])
    fireEvent.click(screen.getByRole('button', { name: 'Cantidad' }))
    expect(th.getAttribute('aria-sort')).toBe('ascending')
    fireEvent.click(screen.getByRole('button', { name: 'Cantidad' }))
    expect(th.getAttribute('aria-sort')).toBe('none')
    expect(ids()).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('CampoBusqueda', () => {
  it('borra con el botón', () => {
    let valor = 'correa'
    render(<CampoBusqueda value={valor} onChange={(v) => { valor = v }} etiqueta="Buscar" />)
    fireEvent.click(screen.getByRole('button', { name: 'Borrar búsqueda' }))
    expect(valor).toBe('')
  })
})
