import { describe, it, expect } from 'vitest'
import { claveVigente, VENTANA_CLAVE_MS } from '../ventana'

describe('claveVigente', () => {
  const t0 = 1_000_000

  it('sin confirmación previa pide la clave', () => {
    expect(claveVigente(null, 'u1', t0)).toBe(false)
  })

  it('sin sesión pide la clave', () => {
    expect(claveVigente({ uid: 'u1', en: t0 }, null, t0 + 1)).toBe(false)
  })

  it('dentro de la ventana y mismo usuario no la pide', () => {
    expect(claveVigente({ uid: 'u1', en: t0 }, 'u1', t0 + VENTANA_CLAVE_MS - 1)).toBe(true)
  })

  it('al cumplirse la ventana la vuelve a pedir', () => {
    expect(claveVigente({ uid: 'u1', en: t0 }, 'u1', t0 + VENTANA_CLAVE_MS)).toBe(false)
  })

  it('si cambió el usuario la pide aunque esté dentro de la ventana', () => {
    expect(claveVigente({ uid: 'u1', en: t0 }, 'u2', t0 + 1)).toBe(false)
  })

  it('un reloj que retrocede no deja la clave abierta', () => {
    expect(claveVigente({ uid: 'u1', en: t0 }, 'u1', t0 - 5)).toBe(false)
  })
})
