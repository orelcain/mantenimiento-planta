import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Guardarraíl del árbol de fallas editable (`arbolesFalla`) en `firestore.rules`. Lee el texto de
 * las reglas, igual que `reglasAcr.test.ts`: si alguien afloja el permiso o quita el control de
 * versión, falla acá y no en planta.
 */
// CRLF → LF: el archivo se guarda con fin de línea de Windows y los textos de abajo usan `\n`.
const REGLAS = readFileSync(join(process.cwd(), '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n')

function bloque(marca: string, fin: string): string {
  const i = REGLAS.indexOf(marca)
  if (i < 0) throw new Error(`No se encontró «${marca}» en firestore.rules`)
  return REGLAS.slice(i, REGLAS.indexOf(fin, i))
}

const PERMISOS = bloque('match /arbolesFalla/', '\n    }\n')
// Los cortes se buscan DENTRO del bloque: `allow create:` también aparece en otras colecciones.
const CREAR = PERMISOS.slice(PERMISOS.indexOf('allow create:'), PERMISOS.indexOf('allow update:'))
const ACTUALIZAR = PERMISOS.slice(PERMISOS.indexOf('allow update:'), PERMISOS.indexOf('allow delete:'))

describe('firestore.rules · arbolesFalla (árbol de fallas editable)', () => {
  it('leer es para técnicos activos y borrar, solo admin', () => {
    expect(PERMISOS).toContain('allow read: if isActiveUser();')
    expect(PERMISOS).toContain('allow delete: if isAdmin();')
    expect(PERMISOS).not.toContain('isSupervisor()')
    expect(PERMISOS).not.toContain('isNotAnonymous()')
  })

  it('crear exige version 1, un solo cambio en el historial y el autor', () => {
    expect(CREAR).toContain('request.resource.data.version == 1')
    expect(CREAR).toContain('request.resource.data.historial.size() == 1')
    expect(CREAR).toContain('request.resource.data.createdBy == request.auth.uid')
  })

  it('actualizar exige version + 1 (evita pisar cambios simultáneos)', () => {
    expect(ACTUALIZAR).toContain('request.resource.data.version == resource.data.version + 1')
    expect(ACTUALIZAR).toContain('request.resource.data.historial.size() <= 50')
    expect(ACTUALIZAR).toContain('request.resource.data.plantId == resource.data.plantId')
    expect(ACTUALIZAR).toContain('request.resource.data.familia == resource.data.familia')
    expect(ACTUALIZAR).toContain('request.resource.data.createdBy == resource.data.createdBy')
    expect(ACTUALIZAR).toContain('request.resource.data.createdAt == resource.data.createdAt')
  })

  it('crear y actualizar limitan las claves del documento y los nodos a 200', () => {
    for (const texto of [CREAR, ACTUALIZAR]) {
      expect(texto).toContain(
        "request.resource.data.keys().hasOnly(['plantId', 'familia', 'nombre', 'version', 'nodos', 'historial', 'createdBy', 'createdAt', 'updatedAt'])",
      )
      expect(texto).toContain('request.resource.data.nodos.size() <= 200')
    }
  })
})
