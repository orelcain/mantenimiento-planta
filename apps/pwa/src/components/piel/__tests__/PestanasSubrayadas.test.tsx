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
})
