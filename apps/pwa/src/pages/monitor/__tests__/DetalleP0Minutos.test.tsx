/**
 * La hoja «Detalle de P0» hasta la pieza (Orel, 09-12-2026): del motivo a su hora («Por hora»), de la hora a su minuto
 * («Minuto a minuto») y en el minuto cada pieza de P0 con su hora exacta, causa, calidad, lote y peso. «‹» vuelve por el mismo camino.
 * Un turno publicado antes del 09-12 (sin `pp`) dice que no trae el detalle por pieza.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { DetalleP0, type P0Turno } from '../GatesP0'
import type { P0Grader } from '../p0Grader'
import type { GraderMinutos } from '../tarjetasEvDatos'

afterEach(() => cleanup())

const M0 = Date.parse('2026-12-07T09:00:00.000Z') / 60_000
const FUERA = 'Fuera de límites'
const FOTO = 'No leído por fotocélula'

/** 09:00 a 09:59: 10 piezas por minuto. P0: a las 09:05 dos de calidad (una fila de 2) y una de calibre; a las 09:12 una foto. */
function p0(conPiezas: boolean, cambio: Partial<P0Grader> = {}): P0Turno {
  const d: P0Grader = {
    tramos: [{ d: '09:00', h: '09:59' }],
    pz: [600],
    kg: [2400],
    motivos: [
      { r: FUERA, n: [3], det: [{ r: 'Fuera de calidad', n: [2] }, { r: 'Fuera de calibre', n: [1] }, { r: 'Con gate disponible', n: [0] }] },
      { r: FOTO, n: [1] },
    ],
    est: 0,
    cod: [`${FUERA}|Fuera de calidad`, `${FUERA}|Fuera de calibre`, FOTO],
    ev: `${M0 + 5}:0:2,${M0 + 5}:1:1,${M0 + 12}:2:1`,
    ...(conPiezas ? { pp: '307:0:2:4750:0:0,331:1::1200:1:0,744:2::0::', pp0: M0, ppCal: ['Industrial', 'CALIDAD D'], ppLote: ['720.260.803'] } : {}),
    ...cambio,
  }
  const min: GraderMinutos = { t0Min: M0, n: Array.from({ length: 60 }, () => 10), p0: [], g: [], kg: [] }
  return { g0: 4, p0Pct: 0.67, mantencionPz: 1, seteoPz: 3, p0Grader: d, min }
}

/**
 * Las mismas tres piezas con los 11 campos (`piezasPublicadas`): la fila de 2 (4,75 kg, «Fuera de calidad») no tenía gate de su calidad y
 * la gate 9 recibía su peso en Premium; la de fotocélula llegó sin peso, sin calidad ni lote, con el motivo estimado.
 */
const COMPLETO: Partial<P0Grader> = {
  pp: '307:0:2:4750:0:0:0:-:0:0,331:1::1200:1:0:1:-::0,744:2::0::::::0:1',
  ppCalib: ['8-10 lb / 10-12 lb', '2-4 lb'],
  ppGate: ['9|8-10 lb|Premium|HG · CONGELADO'],
  ppProd: ['DESTINO FILETE · CONGELADO'],
}

const titulo = () => within(screen.getByRole('dialog')).getAllByRole('heading', { level: 2 })[0]!.textContent
const NB = String.fromCharCode(160)
const texto = () => (screen.getByRole('dialog').textContent ?? '').split(NB).join(' ')

function abrirHasta0905() {
  fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
  fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FUERA}`) })[0]!)
  expect(titulo()).toBe(FUERA)
  fireEvent.click(screen.getByRole('button', { name: '09 h: 3 piezas, abrir minutos' }))
  expect(titulo()).toBe(`${FUERA} · 09 h`)
  expect(texto()).toContain('Minuto a minuto')
  expect(texto()).toContain('Fuera de calidad 2 · Fuera de calibre 1')
  fireEvent.click(screen.getByRole('button', { name: /^09:05/ }))
  expect(titulo()).toBe(`${FUERA} · 09:05`)
}

describe('Detalle de P0: hora, minuto y pieza', () => {
  it('del motivo a la pieza y de vuelta por el mismo camino', () => {
    render(<DetalleP0 p0={p0(true)} />)
    abrirHasta0905()
    const t = texto()
    expect(t).toContain('de 10 piezas que pasaron en ese minuto')
    expect(t).toContain('En este minuto')
    // Cada pieza (un `pp` de la primera versión, 6 campos): hora exacta y causa; calidad · lote · cantidad; el peso por pieza.
    const fila1 = screen.getByText('09:05:07').closest('button')!
    expect(fila1.textContent).toContain('09:05:07 · Fuera de calidad')
    expect(fila1.textContent).toContain('Industrial · Lote 720.260.803 · 2 piezas')
    expect(fila1.textContent).toContain('4,75 kg')
    const fila2 = screen.getByText('09:05:31').closest('button')!
    expect(fila2.textContent).toContain('09:05:31 · Fuera de calibre')
    expect(fila2.textContent).toContain('CALIDAD D · Lote 720.260.803')
    expect(fila2.textContent).toContain('1,20 kg')
    expect(t).not.toContain('09:12:24')
    // «‹» vuelve a la hora, luego al motivo.
    fireEvent.click(screen.getByRole('button', { name: `${FUERA} · 09 h` }))
    expect(titulo()).toBe(`${FUERA} · 09 h`)
    fireEvent.click(screen.getByRole('button', { name: FUERA }))
    expect(titulo()).toBe(FUERA)
  })

  it('desde la hora se llega al minuto de fotocélula y la pieza sale «sin peso»', () => {
    render(<DetalleP0 p0={p0(true)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FOTO}`) })[0]!)
    fireEvent.click(screen.getByRole('button', { name: /^09 h:.*abrir minutos$/ }))
    fireEvent.click(screen.getByRole('button', { name: /^09:12/ }))
    expect(titulo()).toBe(`${FOTO} · 09:12`)
    const fila = screen.getByText('09:12:24').closest('button')!
    expect(fila.textContent).toContain(FOTO)
    expect(fila.textContent).toContain('sin peso')
    fireEvent.click(screen.getByRole('button', { name: `${FOTO} · 09 h` }))
    expect(titulo()).toBe(`${FOTO} · 09 h`)
    fireEvent.click(screen.getByRole('button', { name: FOTO }))
    expect(titulo()).toBe(FOTO)
  })

  it('cambiar el rango estando en un minuto que queda fuera vuelve a la vista del motivo, y «‹» a la raíz', () => {
    render(<DetalleP0 p0={p0(true)} />)
    abrirHasta0905()
    fireEvent.click(screen.getByRole('button', { name: 'Otras horas' }))
    // «Otras horas» parte en el último tramo (09:00 a lo último leído): el minuto 09:05 sigue dentro.
    expect(titulo()).toBe(`${FUERA} · 09:05`)
    // Desde las 09:30 ni el minuto ni la hora tienen P0 de este motivo.
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '09:30' } })
    expect(titulo()).toBe(FUERA)
    fireEvent.click(screen.getByRole('button', { name: 'Detalle de P0' }))
    expect(titulo()).toBe('Detalle de P0')
  })

  it('si el turno pasó el tope, el minuto dice cuántas piezas quedaron sin detalle', () => {
    render(<DetalleP0 p0={p0(true, { pp: '331:1::1200:1:0', ppCorte: 2 })} />)
    abrirHasta0905()
    expect(screen.getByText('09:05:31')).toBeTruthy()
    expect(texto()).toContain('2 pz sin detalle: el turno pasó el tope de 2.000 piezas de P0 publicadas y se guardaron las más recientes.')
  })

  it('«Qué la distingue»: su grupo con su tasa, lo que pasó en otros turnos y la conjetura como asociación', () => {
    const base = p0(true, COMPLETO)
    const historial = [
      { id: 'hoy', hist: null },
      { id: 'ayer', hist: { g: ['10-12 lb · Industrial', '6-8 lb · Premium'], n: [200, 10000], d: [4, 100], m: [FUERA], p: '0:0:60:1,1:0:20:0' }, piezas: [] },
    ]
    render(<DetalleP0 p0={{ ...base, historial, historialId: 'hoy' }} />)
    abrirHasta0905()
    fireEvent.click(screen.getByText('09:05:07').closest('button')!)
    const t = texto()
    expect(t).toContain('Qué la distingue')
    expect(t).toContain('Su grupo1 de cada 310-12 lb · Industrial: 60 de 200 salieron por esta causa en el turno anterior. Resto de las piezas: 0,20 %.')
    expect(t).toContain('Cuando se repitió1 turno anterior')
    expect(t).toContain('Su grupo por esta causa1 de 1 turno60 piezas')
    expect(t).toContain('Conjetura: Se asocia a su grupo, no a las detenciones.')
    expect(t).not.toMatch(/porque/i)
    // Fuera de límites: sin bloque de contexto (solo las no leídas).
    expect(t).not.toContain('Contexto · el estudio')
  })

  it('con los 11 campos: la fila dice calibre y destino, y la ficha muestra todo lo publicado de la pieza', () => {
    render(<DetalleP0 p0={p0(true, COMPLETO)} />)
    abrirHasta0905()
    const fila = screen.getByText('09:05:07').closest('button')!
    expect(fila.textContent).toContain('Industrial · 8-10 lb / 10-12 lb · Lote 720.260.803 · Sin gate de destino · 2 piezas')
    fireEvent.click(fila)
    expect(titulo()).toBe('Pieza de las 09:05:07')
    const t = texto()
    // Cifra grande: el peso de la fila (2 × 4,75 kg) y lo que pesa cada una.
    expect(t).toContain('9,50 kg')
    expect(t).toContain('2 piezas en una fila del Grader, 4,75 kg cada una · pasó a las 09:05:07')
    expect(t).toContain('Por qué salió por P0')
    expect(t).toContain('MotivoFuera de límitesSeteo')
    expect(t).toContain('DetalleFuera de calidad')
    expect(t).toContain('Hay gates para su peso, pero no para su calidad.')
    expect(t).toContain('Origen del motivoPuerta 0 de Matrix')
    expect(t).toContain('Datos de la pieza')
    for (const x of ['HoraHora', 'Peso por pieza4,75 kg', 'Piezas en la fila2', 'Calibre8-10 lb / 10-12 lbpor su peso', 'CalidadIndustrial', 'Lote720.260.803', 'Gate0 (P0)', 'Salió comoDESTINO FILETE · CONGELADO', 'DestinoNinguna gate']) {
      expect(t).toContain(x === 'HoraHora' ? 'Hora09:05:07' : x)
    }
    expect(t).toContain('Ninguna gate recibía su peso y su calidad en ese momento.')
    expect(t).toContain('Recibían su peso, pero en otra calidad:')
    expect(t).toContain('Gate 98-10 lb · PremiumHG · CONGELADO')
    expect(t).not.toContain('sin dato')
    // «‹» vuelve al minuto.
    fireEvent.click(screen.getByRole('button', { name: `${FUERA} · 09:05` }))
    expect(titulo()).toBe(`${FUERA} · 09:05`)
  })

  it('la ficha de una pieza sin peso: «Sin peso» y lo que no vino, «sin dato» atenuado', () => {
    render(<DetalleP0 p0={p0(true, COMPLETO)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FOTO}`) })[0]!)
    fireEvent.click(screen.getByRole('button', { name: /^09 h:.*abrir minutos$/ }))
    fireEvent.click(screen.getByRole('button', { name: /^09:12/ }))
    const fila = screen.getByText('09:12:24').closest('button')!
    expect(fila.textContent).toContain('sin peso')
    fireEvent.click(fila)
    expect(titulo()).toBe('Pieza de las 09:12:24')
    const t = texto()
    expect(t).toContain('Sin peso')
    expect(t).toContain('Origen del motivoEstimado')
    for (const k of ['Peso', 'Calibre', 'Calidad', 'Lote', 'Destino']) expect(t).toContain(`${k}sin dato`)
    // Sin peso no se sabe adónde iba: no hay grupo de gates de destino.
    expect(t).not.toContain('Gates de destino')
    const sinDato = within(screen.getByRole('dialog')).getAllByText('sin dato')
    expect(sinDato).toHaveLength(5)
    for (const x of sinDato) expect(x.className).toContain('text-muted-foreground')
  })

  it('un turno publicado sin pp lo dice en una línea y lo demás sigue', () => {
    render(<DetalleP0 p0={p0(false)} />)
    abrirHasta0905()
    expect(texto()).toContain('Este turno se publicó sin el detalle por pieza.')
    expect(texto()).toContain('de 10 piezas que pasaron en ese minuto')
    expect(screen.queryByText('09:05:07')).toBeNull()
  })

  /** El P0 de `p0(false)` más un minuto (09:20) con `n` piezas de «Fuera de calidad». Sin el 09:05 de la fila de 2, el máximo del motivo es 3 o `n`. */
  const conMinuto = (n: number) => p0(false, { ev: `${M0 + 5}:0:2,${M0 + 5}:1:1,${M0 + 12}:2:1,${M0 + 20}:0:${n}` })

  it('con un minuto de 5 o más piezas, «Minuto más alto» aparece y abre ese minuto', () => {
    render(<DetalleP0 p0={conMinuto(5)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FUERA}`) })[0]!)
    const fila = screen.getByRole('button', { name: /^Minuto más alto · 09:20/ })
    expect(fila.textContent).toContain('5 pz')
    fireEvent.click(fila)
    expect(titulo()).toBe(`${FUERA} · 09:20`)
  })

  it('con el máximo de un minuto en 3 piezas no aparece «Minuto más alto»', () => {
    render(<DetalleP0 p0={conMinuto(3)} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FUERA}`) })[0]!)
    expect(titulo()).toBe(FUERA)
    expect(texto()).toContain('Por hora')
    expect(texto()).not.toContain('Minuto más alto')
  })

  it('«Por tramo» ya no aparece, aunque el turno tenga varios tramos', () => {
    const dosTramos = p0(false, {
      tramos: [{ d: '09:00', h: '09:29' }, { d: '09:30', h: '09:59' }],
      pz: [300, 300],
      kg: [1200, 1200],
      motivos: [
        { r: FUERA, n: [3, 0], det: [{ r: 'Fuera de calidad', n: [2, 0] }, { r: 'Fuera de calibre', n: [1, 0] }, { r: 'Con gate disponible', n: [0, 0] }] },
        { r: FOTO, n: [1, 0] },
      ],
    })
    render(<DetalleP0 p0={dosTramos} />)
    fireEvent.click(screen.getByRole('button', { name: 'Ver detalle de P0' }))
    fireEvent.click(screen.getAllByRole('button', { name: new RegExp(`^${FUERA}`) })[0]!)
    expect(texto()).toContain('Por hora')
    expect(texto()).not.toContain('Por tramo')
  })
})
