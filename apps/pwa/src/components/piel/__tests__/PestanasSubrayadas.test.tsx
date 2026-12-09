// @vitest-environment happy-dom
import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { PestanasSubrayadas } from '../PestanasSubrayadas'

function Montado() {
  const [v, setV] = useState('b')
  return (
    <PestanasSubrayadas
      ariaLabel="Secciones"
      value={v}
      onChange={setV}
      grupos={[
        [{ value: 'a', label: 'Resumen' }, { value: 'b', label: 'Lista', cuenta: 12 }],
        [{ value: 'c', codigo: 'MB52', label: 'Stock' }],
      ]}
      derecha={<span>Archivos</span>}
    />
  )
}

const tab = (n: string) => screen.getByRole('tab', { name: n })

afterEach(cleanup)

describe('PestanasSubrayadas', () => {
  it('nombra cada pestaña con su código y su cuenta, separados por espacio', () => {
    render(<Montado />)
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Resumen', 'Lista 12', 'MB52 Stock'])
    expect(tab('Lista 12').getAttribute('aria-selected')).toBe('true')
    expect(tab('Resumen').getAttribute('tabindex')).toBe('-1')
  })

  it('las flechas recorren todos los grupos con vuelta y mueven el foco', () => {
    render(<Montado />)
    fireEvent.keyDown(tab('Lista 12'), { key: 'ArrowRight' })
    expect(tab('MB52 Stock').getAttribute('aria-selected')).toBe('true')
    expect(document.activeElement).toBe(tab('MB52 Stock'))
    fireEvent.keyDown(tab('MB52 Stock'), { key: 'ArrowRight' })
    expect(tab('Resumen').getAttribute('aria-selected')).toBe('true')
    fireEvent.keyDown(tab('Resumen'), { key: 'End' })
    expect(tab('MB52 Stock').getAttribute('aria-selected')).toBe('true')
  })

  it('el contenido de la derecha no es una pestaña', () => {
    render(<Montado />)
    expect(screen.getAllByRole('tab')).toHaveLength(3)
    expect(screen.getByText('Archivos').closest('[role=tablist]')).toBeNull()
  })

  describe('grupo desplegable', () => {
    function ConMenu({ inicial = 'a' }: { inicial?: string }) {
      const [v, setV] = useState(inicial)
      return (
        <>
          <PestanasSubrayadas
            ariaLabel="SAP"
            value={v}
            onChange={setV}
            variante="barra"
            rotulos={['Análisis', 'Reportes SAP']}
            desplegables={[false, true]}
            grupos={[
              [{ value: 'a', label: 'Resumen' }],
              [
                { value: 'MB52', codigo: 'MB52', label: 'Stock', detalle: '08-12 · al día' },
                { value: 'MB51', codigo: 'MB51', label: 'Consumo', detalle: 'sin cargar' },
              ],
            ]}
          />
          <output data-testid="vista">{v}</output>
          <button type="button">fuera</button>
        </>
      )
    }
    const menuBtn = () => screen.getAllByRole('tab')[1]!

    it('sin reporte elegido el botón dice el rótulo del grupo y no está seleccionado', () => {
      render(<ConMenu />)
      expect(screen.getAllByRole('tab')).toHaveLength(2)
      expect(menuBtn().textContent).toBe('Reportes SAP')
      expect(menuBtn().getAttribute('aria-haspopup')).toBe('menu')
      expect(menuBtn().getAttribute('aria-expanded')).toBe('false')
      expect(menuBtn().getAttribute('aria-selected')).toBe('false')
    })

    it('abre el menú con la fecha de cada carga y elige un reporte', () => {
      render(<ConMenu />)
      fireEvent.click(menuBtn())
      expect(menuBtn().getAttribute('aria-expanded')).toBe('true')
      const items = screen.getAllByRole('menuitemradio')
      expect(items.map((it) => it.textContent)).toEqual(['MB52 Stock08-12 · al día', 'MB51 Consumosin cargar'])
      fireEvent.click(items[1]!)
      expect(screen.getByTestId('vista').textContent).toBe('MB51')
      expect(screen.queryByRole('menu')).toBeNull()
      expect(menuBtn().textContent).toBe('MB51 Consumo')
      expect(menuBtn().getAttribute('aria-selected')).toBe('true')
    })

    it('flecha abajo abre, flechas recorren, Escape cierra y clic fuera cierra', async () => {
      render(<ConMenu inicial="MB52" />)
      fireEvent.keyDown(menuBtn(), { key: 'ArrowDown' })
      const menu = screen.getByRole('menu')
      await new Promise((r) => requestAnimationFrame(() => r(null)))
      const items = screen.getAllByRole('menuitemradio')
      expect(items[0]!.getAttribute('aria-checked')).toBe('true')
      expect(document.activeElement).toBe(items[0])
      fireEvent.keyDown(menu, { key: 'ArrowDown' })
      expect(document.activeElement).toBe(items[1])
      fireEvent.keyDown(menu, { key: 'ArrowDown' })
      expect(document.activeElement).toBe(items[0])
      fireEvent.keyDown(menu, { key: 'Escape' })
      expect(screen.queryByRole('menu')).toBeNull()
      expect(document.activeElement).toBe(menuBtn())
      fireEvent.click(menuBtn())
      fireEvent.pointerDown(screen.getByText('fuera'))
      expect(screen.queryByRole('menu')).toBeNull()
    })

    it('las flechas de la fila llegan al desplegable sin cambiar la vista', () => {
      render(<ConMenu />)
      fireEvent.keyDown(screen.getByRole('tab', { name: 'Resumen' }), { key: 'ArrowRight' })
      expect(document.activeElement).toBe(menuBtn())
      expect(screen.getByTestId('vista').textContent).toBe('a')
    })
  })
})
