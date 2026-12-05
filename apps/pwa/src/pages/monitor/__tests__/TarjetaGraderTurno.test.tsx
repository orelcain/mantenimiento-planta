// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { TarjetaGraderTurno } from '../TarjetaGraderTurno'
import type { ResumenGraderPublico } from '../resumenGraderPublico'

/** Cifras del turno del 05-12 (07:20–14:55) que Orel aprobó en la maqueta. */
const G: ResumenGraderPublico = {
  v: 1, ultima: '14:52', piezas: 18032, g0: 301, p0Pct: (301 / 18032) * 100,
  mantencionPz: 93, seteoPz: 208, sinRepartoPz: 0, exactoPct: 100, fuenteP0: 'espejo',
  piezasSalida: 17731, kgSalida: 64259, pesoMedioKg: 64259 / 17731,
  calibres: [{ calibre: '8-10 lb', pct: 49.2 }, { calibre: '6-8 lb', pct: 42.4 }, { calibre: '4-6 lb', pct: 6.5 }],
  otrosPct: 1.9, lote: '720.260.803',
}

describe('tarjeta «Grader» de El turno', () => {
  it('muestra las cifras de la maqueta aprobada', () => {
    render(<TarjetaGraderTurno g={G} />)
    expect(screen.getByText('leído hasta 14:52')).toBeTruthy()
    expect(screen.getByText('1,7 %')).toBeTruthy()
    expect(screen.getByText('3,62 kg')).toBeTruthy()
    expect(screen.getByText('64,3 t')).toBeTruthy()
    expect(screen.getByText('93 pz · 0,52 %')).toBeTruthy()
    expect(screen.getByText('208 pz · 1,15 %')).toBeTruthy()
    expect(screen.getByText('720.260.803')).toBeTruthy()
    expect(screen.getByText('8-10 lb')).toBeTruthy()
  })

  it('con el reparto estimado lo dice', () => {
    render(<TarjetaGraderTurno g={{ ...G, exactoPct: 0, fuenteP0: null }} />)
    expect(screen.getByText(/sin lectura de fotocélula · estimado/)).toBeTruthy()
  })

  it('sin resumen no dibuja nada', () => {
    const { container } = render(<TarjetaGraderTurno g={null} />)
    expect(container.firstChild).toBeNull()
  })
})
