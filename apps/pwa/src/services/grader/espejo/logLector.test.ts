import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { estadoLog, hastaDeInput, lectorConLog } from './logLector'

describe('logLector (e1.16.1)', () => {
  it('lectorConLog: desde e1.16.1', () => {
    expect(lectorConLog('e1.16.1')).toBe(true)
    expect(lectorConLog('e1.17')).toBe(true)
    expect(lectorConLog('e1.16')).toBe(false)
    expect(lectorConLog('e1.14.1')).toBe(false)
    expect(lectorConLog(undefined)).toBe(false)
  })

  it('hastaDeInput: datetime-local a «AAAA-MM-DD HH:MM»; vacío = hasta ahora', () => {
    expect(hastaDeInput('')).toBe('')
    expect(hastaDeInput('2026-12-07T02:45')).toBe('2026-12-07 02:45')
    expect(hastaDeInput('2026-12-07T02:45:30')).toBe('2026-12-07 02:45')
    expect(hastaDeInput('2026-12-07')).toBeNull()
  })

  it('estadoLog: esperando, vencido a la hora y recibido cuando el pedido de la respuesta es el último', () => {
    const P = Date.parse('2026-12-07T05:19:00.000Z')
    const r = { pedido: new Date(P).toISOString(), hasta: '', lineas: [], recibidoMs: P + 60_000 }
    expect(estadoLog(null, null, P)).toBe('ninguno')
    expect(estadoLog(null, r, P)).toBe('recibido')
    expect(estadoLog(P, null, P + 60_000)).toBe('esperando')
    expect(estadoLog(P, null, P + 61 * 60_000)).toBe('vencido')
    expect(estadoLog(P, r, P + 2 * 60_000)).toBe('recibido')
    expect(estadoLog(P + 10 * 60_000, r, P + 11 * 60_000)).toBe('esperando')
  })
})

/** Guardarraíl de las reglas del log del lector: si alguien afloja una cláusula, falla acá y no en planta. */
const REGLAS = readFileSync(join(process.cwd(), '..', '..', 'firestore.rules'), 'utf8').replace(/\r\n/g, '\n')
function bloque(nombre: string): string {
  const i = REGLAS.indexOf(`match /${nombre}/{linea}`)
  expect(i).toBeGreaterThan(0)
  return REGLAS.slice(i, REGLAS.indexOf('\n    }\n', i))
}

describe('firestore.rules · log del lector (e1.16.1)', () => {
  it('graderEspejoPedidoLog: solo admin, 4 campos, hora del servidor, hasta con forma y un pedido por minuto', () => {
    const B = bloque('graderEspejoPedidoLog')
    expect(B).toContain('allow read: if isAdmin();')
    expect(B).toContain('allow create, update: if isAdmin()')
    expect(B).toContain("request.resource.data.keys().hasOnly(['pedidoPor', 'pedidoNombre', 'pedidoEn', 'hasta'])")
    expect(B).toContain('request.resource.data.pedidoPor == request.auth.uid')
    expect(B).toContain('request.resource.data.pedidoEn == request.time')
    expect(B).toContain("request.resource.data.hasta.matches('^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}$')")
    expect(B).toContain("(resource == null || request.time > resource.data.pedidoEn + duration.value(1, 'm'))")
    expect(B).toContain('allow delete: if false;')
  })
  it('graderEspejoLog: lee solo admin; escribe solo la función', () => {
    const B = bloque('graderEspejoLog')
    expect(B).toContain('allow read: if isAdmin();')
    expect(B).toContain('allow write: if false;')
  })
})
