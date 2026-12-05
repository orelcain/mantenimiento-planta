import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guardarraíl de `graderEspejoRecuperar` y `graderEspejoRecuperarAuto` (e1.12, «Recuperar Matrix») en
 * `firestore.rules`: si alguien afloja una cláusula, falla acá y no en planta. Mismo método que `reglasPedidoP0.test.ts`.
 */
const REGLAS = readFileSync(join(process.cwd(), '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n')
function bloque(nombre: string): { i: number; B: string; ESC: string } {
  const i = REGLAS.indexOf(`match /${nombre}/{linea}`)
  const B = REGLAS.slice(i, REGLAS.indexOf('\n    }\n', i))
  return { i, B, ESC: B.slice(B.indexOf('allow create, update'), B.indexOf('allow delete')) }
}

describe('firestore.rules · graderEspejoRecuperar (pedido manual)', () => {
  const { i, B, ESC } = bloque('graderEspejoRecuperar')
  it('existe; leer pide sesión no anónima, escribir pide admin; nadie borra', () => {
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if isNotAnonymous();')
    expect(ESC).toContain('allow create, update: if isAdmin()')
    expect(B).toContain('allow delete: if false;')
  })
  it('id de línea corto y solo los 4 campos del pedido', () => {
    expect(ESC).toContain("linea.matches('^[a-z0-9_-]{1,40}$')")
    expect(ESC).toContain("request.resource.data.keys().hasOnly(['pedidoPor', 'pedidoNombre', 'pedidoEn', 'cerrar'])")
  })
  it('quién lo pidió es quien escribe, cuándo lo pone el servidor y cerrar es booleano', () => {
    expect(ESC).toContain('request.resource.data.pedidoPor == request.auth.uid')
    expect(ESC).toContain('request.resource.data.pedidoEn == request.time')
    expect(ESC).toContain('request.resource.data.pedidoNombre.size() <= 60')
    expect(ESC).toContain('request.resource.data.cerrar is bool')
  })
  it('como mucho un pedido por minuto', () => {
    expect(ESC).toContain("(resource == null || request.time > resource.data.pedidoEn + duration.value(1, 'm'))")
  })
})

describe('firestore.rules · graderEspejoRecuperarAuto (regla «Recuperar solo»)', () => {
  const { i, B, ESC } = bloque('graderEspejoRecuperarAuto')
  it('existe; leer pide sesión no anónima, escribir pide admin; nadie borra', () => {
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if isNotAnonymous();')
    expect(ESC).toContain('allow create, update: if isAdmin()')
    expect(B).toContain('allow delete: if false;')
  })
  it('solo los 4 campos y quien escribe es quien firma, con hora del servidor', () => {
    expect(ESC).toContain("linea.matches('^[a-z0-9_-]{1,40}$')")
    expect(ESC).toContain("request.resource.data.keys().hasOnly(['pedidoPor', 'pedidoNombre', 'pedidoEn', 'minutos'])")
    expect(ESC).toContain('request.resource.data.pedidoPor == request.auth.uid')
    expect(ESC).toContain('request.resource.data.pedidoEn == request.time')
  })
  it('minutos entero: 0 (apagada) o de 10 a 120', () => {
    expect(ESC).toContain('request.resource.data.minutos is int')
    expect(ESC).toContain('request.resource.data.minutos == 0 || (request.resource.data.minutos >= 10 && request.resource.data.minutos <= 120)')
  })
})
