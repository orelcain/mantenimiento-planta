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

describe('firestore.rules · sapCargas (carga manual de reportes SAP)', () => {
  const i = REGLAS.indexOf('match /sapCargas/{id}')
  const fin = REGLAS.indexOf('\n    // ANÁLISIS GRADER', i)
  const todo = REGLAS.slice(i, fin)
  const iPartes = todo.indexOf('match /partes/{n}')
  // Padre y subcolección por separado: el allow update de partes no debe colarse en las aserciones del padre.
  const padre = todo.slice(0, iPartes)
  const hijo = todo.slice(iPartes)
  const crea = padre.slice(padre.indexOf('allow create'), padre.indexOf('allow update'))
  const actualiza = padre.slice(padre.indexOf('allow update'))
  const hijoCrea = hijo.slice(hijo.indexOf('allow create'), hijo.indexOf('allow update'))

  it('existe; leer y borrar piden permiso SAP; crear y actualizar con reglas propias', () => {
    expect(i).toBeGreaterThan(0)
    expect(padre).toContain('allow read, delete: if puedeSap();')
    expect(padre).toContain('allow create: if puedeSap()')
    expect(padre).toContain('allow update: if puedeSap()')
  })
  it('create: solo los 11 campos, dueño, hora del servidor y estado inicial subiendo', () => {
    expect(crea).toContain(
      "request.resource.data.keys().hasOnly(['reporte', 'archivo', 'hoja', 'columnas', 'totalFilas', 'totalPartes', 'huella', 'datosAl', 'subidaPor', 'subidaEn', 'estado'])",
    )
    expect(crea).toContain('request.resource.data.subidaPor == request.auth.uid')
    expect(crea).toContain('request.resource.data.subidaEn == request.time')
    expect(crea).toContain("request.resource.data.estado == 'subiendo'")
  })
  it('reporte solo de la lista vigente (sin ME2M ni IP24); datosAl con formato AAAA-MM-DD', () => {
    expect(crea).toContain("request.resource.data.reporte in ['MB52', 'MB51', 'IW29', 'IW39', 'IH08', 'OTRO']")
    expect(crea).not.toContain('ME2M')
    expect(crea).not.toContain('IP24')
    expect(crea).toContain('request.resource.data.datosAl is string')
    expect(crea).toContain("request.resource.data.datosAl.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')")
  })
  it('totales enteros acotados: 50.000 filas y 30 partes', () => {
    expect(crea).toContain('request.resource.data.totalFilas is int && request.resource.data.totalFilas <= 50000')
    expect(crea).toContain('request.resource.data.totalPartes is int && request.resource.data.totalPartes <= 30')
  })
  it('update solo cambia estado de subiendo a lista', () => {
    expect(actualiza).toContain("request.resource.data.diff(resource.data).affectedKeys().hasOnly(['estado'])")
    expect(actualiza).toContain("resource.data.estado == 'subiendo'")
    expect(actualiza).toContain("request.resource.data.estado == 'lista'")
  })
  it('partes: leer y borrar con permiso; crear solo {n, json} con tope de 700.000 caracteres; sin update', () => {
    expect(hijo).toContain('allow read, delete: if puedeSap();')
    expect(hijoCrea).toContain("request.resource.data.keys().hasOnly(['n', 'json'])")
    expect(hijoCrea).toContain('request.resource.data.n is int')
    expect(hijoCrea).toContain('request.resource.data.json is string')
    expect(hijoCrea).toContain('request.resource.data.json.size() <= 700000')
    expect(hijo).toContain('allow update: if false;')
  })
})
