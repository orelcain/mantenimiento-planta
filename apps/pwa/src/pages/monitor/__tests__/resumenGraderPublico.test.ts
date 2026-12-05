/**
 * El resumen del Grader del enlace público corre también en el backend (`functions/lib/resumenGraderPublico.cjs`).
 * Amarra que sea la MISMA regla y que dé las cifras de planta. Datos reales: 30 min del 05-12-2026 (Eviscerado
 * Chonchi, 10:00–10:30), con las cifras contadas aparte, sin pasar por la función (ver `independiente` del fixture).
 */
// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { resumirGraderPublico } from '../resumenGraderPublico'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../../..')
const req = createRequire(import.meta.url)
const fx = JSON.parse(readFileSync(path.join(RAIZ, 'functions', '__tests__', 'fixtures', 'grader-publico-0512.json'), 'utf8')) as {
  ventana: { desde: string; hasta: string }
  filasPiezas: string[]
  filasP0: string[]
  independiente: { piezas: number; g0: number; salida: number; kgSalida: number; calibres: Record<string, number>; motivosP0: Record<string, number> }
}
const ventana = { startMs: Date.parse(fx.ventana.desde), endMs: Date.parse(fx.ventana.hasta) }

describe('resumen del Grader para el enlace público', () => {
  it('functions/lib/resumenGraderPublico.cjs está al día (regenerar: node scripts/build-resumen-grader.mjs)', async () => {
    const script = path.join(RAIZ, 'scripts', 'build-resumen-grader.mjs')
    const { construirResumen, SALIDA } = (await import(/* @vite-ignore */ script)) as { construirResumen: () => Promise<string>; SALIDA: string }
    const commiteado = readFileSync(SALIDA, 'utf8').replace(/\r\n/g, '\n')
    expect(commiteado === (await construirResumen()), 'el .cjs quedó atrás de la regla de la PWA').toBe(true)
  }, 30_000)

  it('misma cuenta que el .cjs del backend', () => {
    const cjs = req(path.join(RAIZ, 'functions', 'lib', 'resumenGraderPublico.cjs')) as { resumirGraderPublico: typeof resumirGraderPublico }
    const args = { filasPiezas: fx.filasPiezas, filasP0: fx.filasP0, ...ventana }
    expect(cjs.resumirGraderPublico(args)).toEqual(resumirGraderPublico(args))
  })

  it('cifras de planta: coincide con lo contado aparte', () => {
    const r = resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: fx.filasP0, ...ventana })!
    const i = fx.independiente
    expect(r.piezas).toBe(i.piezas)
    expect(r.g0).toBe(i.g0)
    expect(r.p0Pct).toBeCloseTo((i.g0 / i.piezas) * 100, 9)
    expect(r.piezasSalida).toBe(i.salida)
    expect(r.kgSalida).toBeCloseTo(i.kgSalida, 2)
    expect(r.pesoMedioKg).toBeCloseTo(i.kgSalida / i.salida, 6)
    // Mantención = «No leído por fotocélula»; seteo = «Fuera de límites» (+ «Puerta no preparada»).
    expect(r.mantencionPz).toBe(i.motivosP0['No leído por fotocélula'])
    expect(r.seteoPz).toBe(i.motivosP0['Fuera de límites'])
    expect(r.mantencionPz + r.seteoPz + r.sinRepartoPz).toBe(r.g0)
    expect(r.exactoPct).toBe(100)
    expect(r.fuenteP0).toBe('espejo')
    // Calibres: los 3 de más salida, y el resto junto; todo suma 100 %.
    expect(r.calibres.map((c) => c.calibre)).toEqual(['8-10 lb', '6-8 lb', '4-6 lb'])
    expect(r.calibres[0]!.pct).toBeCloseTo((i.calibres['8 - 10 LB']! / i.salida) * 100, 6)
    expect(r.calibres.reduce((s, c) => s + c.pct, r.otrosPct)).toBeCloseTo(100, 6)
    expect(r.lote).toBe('720.260.803')
    expect(r.ultima).toBe('10:29')
  })

  it('sin Puerta 0 el reparto se estima y se dice (nunca 100 % exacto)', () => {
    const r = resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: [], ...ventana })!
    expect(r.fuenteP0).toBeNull()
    expect(r.mantencionPz + r.seteoPz + r.sinRepartoPz).toBe(r.g0)
    expect(r.exactoPct).toBe(0)
  })

  it('no inventa: sin piezas en la ventana o con ventana inválida, null', () => {
    expect(resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: [], startMs: Date.parse('2026-12-05T20:00:00Z'), endMs: Date.parse('2026-12-05T21:00:00Z') })).toBeNull()
    expect(resumirGraderPublico({ filasPiezas: [], filasP0: [], ...ventana })).toBeNull()
    expect(resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: [], startMs: ventana.endMs, endMs: ventana.startMs })).toBeNull()
    expect(resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: [], startMs: NaN, endMs: NaN })).toBeNull()
  })

  it('el resultado es JSON plano (sin undefined: Firestore lo rechaza) y sin piezas sueltas', () => {
    const r = resumirGraderPublico({ filasPiezas: fx.filasPiezas, filasP0: fx.filasP0, ...ventana })!
    const texto = JSON.stringify(r)
    expect(JSON.parse(texto)).toEqual(r)
    expect(Object.values(r).every((v) => v !== undefined)).toBe(true)
    // Solo totales: nada que parezca una fila del informe.
    expect(texto).not.toMatch(/\d{2}:\d{2}:\d{2}/)
  })
})
