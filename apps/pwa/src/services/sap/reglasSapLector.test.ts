import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guardarraíl de las colecciones `sapLector*` (lector SAP, fork de `graderEspejo*`) en `firestore.rules`: si alguien
 * afloja una cláusula, falla acá y no en planta. Mismo método que `reglasRecuperar.test.ts`.
 */
const REGLAS = readFileSync(join(process.cwd(), '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n')
function bloque(nombre: string): { i: number; B: string; ESC: string } {
  const i = REGLAS.indexOf(`match /${nombre}/{`)
  const B = REGLAS.slice(i, REGLAS.indexOf('\n    }\n', i))
  return { i, B, ESC: B.slice(B.indexOf('allow create'), B.indexOf('allow delete')) }
}

describe('firestore.rules · sapLectorPedido (pedido del admin a un puesto)', () => {
  const { i, B, ESC } = bloque('sapLectorPedido')
  it('existe; leer y escribir piden admin; nadie borra', () => {
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if puedeSap();')
    expect(ESC).toContain('allow create, update: if puedeSap()')
    expect(B).toContain('allow delete: if false;')
  })
  it('id de puesto corto y solo los 5 campos del pedido', () => {
    expect(ESC).toContain("puesto.matches('^[a-z0-9_-]{1,40}$')")
    expect(ESC).toContain("request.resource.data.keys().hasOnly(['pedidoPor', 'pedidoNombre', 'pedidoEn', 'accion', 'tcode'])")
  })
  it('quién lo pidió es quien escribe, cuándo lo pone el servidor y el nombre acotado', () => {
    expect(ESC).toContain('request.resource.data.pedidoPor == request.auth.uid')
    expect(ESC).toContain('request.resource.data.pedidoEn == request.time')
    expect(ESC).toContain('request.resource.data.pedidoNombre is string')
    expect(ESC).toContain('request.resource.data.pedidoNombre.size() <= 60')
  })
  it('accion en la lista; tcode con su forma solo con pantalla y no puede venir en las otras', () => {
    expect(ESC).toContain("request.resource.data.accion in ['pasivo', 'adjuntar', 'pantalla']")
    expect(ESC).toContain("request.resource.data.accion == 'pantalla'")
    expect(ESC).toContain("request.resource.data.tcode.matches('^[A-Z0-9_]{2,20}$')")
    expect(ESC).toContain("request.resource.data.accion != 'pantalla' && !('tcode' in request.resource.data)")
  })
  it('como mucho un pedido por minuto', () => {
    expect(ESC).toContain("(resource == null || request.time > resource.data.pedidoEn + duration.value(1, 'm'))")
  })
})

describe('firestore.rules · sapLectorEstado y sapLectorResultado (solo la función escribe)', () => {
  for (const nombre of ['sapLectorEstado', 'sapLectorResultado']) {
    const { i, B } = bloque(nombre)
    it(`${nombre}: lectura solo admin, escritura cerrada`, () => {
      expect(i).toBeGreaterThan(0)
      expect(B).toContain('allow read: if puedeSap();')
      expect(B).toContain('allow write: if false;')
    })
  }
})

describe('firestore.rules · sapLectorAltas, sapLectorLlaves y sapLectorVersion (solo admin)', () => {
  it('altas: lectura admin, alta de un solo uso con hora del servidor, sin update ni delete', () => {
    const { i, B, ESC } = bloque('sapLectorAltas')
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if puedeSap();')
    expect(ESC).toContain("hash.matches('^[0-9a-f]{64}$')")
    expect(ESC).toContain('request.resource.data.usada == false')
    expect(ESC).toContain('request.resource.data.creadaEn == request.time')
    expect(B).toContain('allow update, delete: if false;')
  })
  it('llaves: el admin solo lee y revoca (sin vuelta atrás); crear es de la función', () => {
    const { i, B } = bloque('sapLectorLlaves')
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if puedeSap();')
    expect(B).toContain('allow update: if puedeSap()')
    expect(B).toContain("affectedKeys().hasOnly(['revocada', 'revocadaEn'])")
    expect(B).toContain('request.resource.data.revocada == true')
    expect(B).toContain('allow create, delete: if false;')
  })
  it('version: solo el doc actual, versión s<mayor>.<menor>, quien publica es quien firma', () => {
    const { i, B, ESC } = bloque('sapLectorVersion')
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow read: if puedeSap();')
    expect(ESC).toContain("doc == 'actual'")
    expect(ESC).toContain("request.resource.data.version.matches('^s[0-9]{1,2}[.][0-9]{1,2}$')")
    expect(ESC).toContain('request.resource.data.publicadaPor == request.auth.uid')
  })
})

describe('firestore.rules · sapLectorPermisos (SAP es de una sola cuenta)', () => {
  it('cada quien lee solo el suyo y nadie lo escribe desde la app', () => {
    const { i, B } = bloque('sapLectorPermisos')
    expect(i).toBeGreaterThan(0)
    expect(B).toContain('allow get: if isAuthenticated() && request.auth.uid == uid;')
    expect(B).toContain('allow list, write: if false;')
  })
  it('puedeSap exige admin Y permiso; ninguna regla sapLector usa isAdmin() a secas', () => {
    expect(REGLAS).toContain('return isAdmin() && exists(/databases/$(database)/documents/sapLectorPermisos/$(request.auth.uid));')
    for (const c of ['Altas', 'Llaves', 'Version', 'Pedido', 'Estado', 'Resultado']) {
      expect(bloque(`sapLector${c}`).B).not.toContain('isAdmin()')
      expect(bloque(`sapLector${c}`).B).toContain('allow read: if puedeSap();')
    }
  })
})
