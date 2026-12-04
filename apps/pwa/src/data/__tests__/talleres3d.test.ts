import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  A0, CARRO_TOP, DELTA, F, LK, RC, ROD, RP, S, cicloExcavadorA, fases, penMm, tipMm, xcOf, TRAVEL,
} from '../talleres3d/excavadorA'
import { HERRAMIENTAS_B142, TRANSPORTE_B142, despieceDe, insigniaDe, modeloPorId, nodosPedidos } from '../talleres3d'

const dist = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!)
const PASOS = Array.from({ length: 721 }, (_, i) => i / 2)

describe('cinemática del excavador A', () => {
  it.each([-10, 0, 10])('la barra de tracción mide 335 mm en todo el ciclo (rayas %i)', (rayas) => {
    for (const phi of PASOS) {
      const s = cicloExcavadorA(phi, rayas)
      expect(dist(s.c, F)).toBeCloseTo(ROD, 6)
      expect(dist(s.c, s.e)).toBeCloseTo(RC, 6)
    }
  })

  it.each([-10, 0, 10])('la biela con amortiguador suma 408 mm con lo que cede el resorte (rayas %i)', (rayas) => {
    let cedioAlgo = false
    for (const phi of PASOS) {
      const s = cicloExcavadorA(phi, rayas)
      expect(dist(s.biela.q, s.biela.k) + s.biela.cede).toBeCloseTo(LK, 6)
      expect(dist(s.biela.k, S)).toBeCloseTo(RP, 6)
      expect(s.biela.cede).toBeGreaterThanOrEqual(0)
      expect(s.biela.cede).toBeLessThanOrEqual(DELTA + 1e-9)
      if (s.biela.cede > DELTA / 2) cedioAlgo = true
    }
    expect(cedioAlgo).toBe(true)
  })

  it('en cero la punta queda 220 mm sobre el carro y el brazo arriba', () => {
    const s = cicloExcavadorA(0)
    expect(s.eje.rz).toBe(A0)
    expect(s.fase).toBe('cero')
    expect(tipMm(0)).toBeCloseTo(220, 6)
    expect(s.punta[1] - CARRO_TOP).toBeCloseTo(220, 6)
  })

  it('las fases van en orden: empieza a bajar, entra, termina de bajar, termina de raspar', () => {
    for (const rayas of [-10, 0, 10]) {
      const f = fases(rayas)
      expect(f.thD).toBeLessThan(f.thC)
      expect(f.thC).toBeLessThan(f.thP)
      expect(f.thP).toBeLessThan(f.thE)
      expect(f.thE + 22).toBeLessThan(360)
      expect(f.thD).toBeGreaterThan(0)
    }
    expect(cicloExcavadorA((fases().thP + fases().thE) / 2).fase).toBe('raspa')
  })

  it('el interruptor 1 corre la entrada: una raya ≈ 5 mm de avance del carro', () => {
    expect(penMm(1) - penMm(0)).toBe(5)
    const grados = fases(1).thC - fases(0).thC
    expect(grados * TRAVEL / 360).toBeCloseTo(5, 6)
  })

  it('la punta baja mientras raspa y vuelve a cero al terminar el ciclo', () => {
    const f = fases()
    expect(tipMm((f.thP + f.thE) / 2)).toBeLessThan(tipMm(0) - 50)
    expect(tipMm(359.9)).toBeCloseTo(220, 3)
    expect(cicloExcavadorA(360).phi).toBe(0)
  })

  it('el carro avanza un tramo (1015 mm) por ciclo', () => {
    expect(xcOf(360) - xcOf(0)).toBeCloseTo(TRAVEL, 6)
    expect(TRAVEL).toBe(1015)
  })

  it('el piñón P26 gira 5 veces la polea P130 y el encoder 28/42 del piñón', () => {
    const s = cicloExcavadorA(fases().thP)
    expect(s.pinon).toBeCloseTo(s.polea * 5, 9)
    expect(s.encoder).toBeCloseTo(s.pinon * (28 / 42), 9)
  })
})

describe('registro del taller', () => {
  it('9 estaciones numeradas 1–9 en el orden del pescado', () => {
    expect(HERRAMIENTAS_B142.map(h => h.est)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
    const xs = HERRAMIENTAS_B142.map(h => h.x)
    for (let i = 1; i < xs.length; i++) expect(xs[i]!).toBeGreaterThan(xs[i - 1]!)
  })

  it('toda figura citada existe en el registro de modelos 3D', () => {
    for (const h of HERRAMIENTAS_B142) for (const id of h.figuras) expect(modeloPorId(id), id).toBeDefined()
    for (const id of TRANSPORTE_B142.figuras) expect(modeloPorId(id), id).toBeDefined()
  })

  it('las estaciones sin modelo muestran al menos una caja fantasma', () => {
    for (const h of HERRAMIENTAS_B142) if (!h.figuras.length) expect(h.fantasmas.length, h.nombre).toBeGreaterThan(0)
  })

  it('cada nodo que pide el montaje existe en su GLB', () => {
    const a = HERRAMIENTAS_B142.find(h => h.est === 8)!
    for (const [id, nodos] of nodosPedidos(a)) {
      const m = modeloPorId(id)!
      const glb = readFileSync(resolve(__dirname, '../../../public', m.glb))
      const n = glb.readUInt32LE(12)
      const json = JSON.parse(glb.subarray(20, 20 + n).toString('utf8')) as { nodes: { name?: string }[] }
      const nombres = new Set(json.nodes.map(x => x.name))
      for (const nodo of nodos) expect(nombres.has(nodo), `${id}: ${nodo}`).toBe(true)
    }
  })

  it('el despiece del excavador A trae números de parte reales y marca «aprox.» lo que no está al 95 %', () => {
    const filas = despieceDe('baader-142-rascador-a')
    expect(filas.find(f => f.pos === 1)?.partes).toEqual(['1424102036'])
    expect(filas.every(f => f.aprox)).toBe(true)
    const placa = despieceDe('baader-142-caja-accionamiento')
    expect(new Set(placa.map(f => f.pos)).size).toBe(placa.length) // un renglón por posición y nº de parte
    expect(placa.find(f => f.pos === 44)?.partes).toEqual(['37750011'])
  })

  it('el carro cuenta sus piezas al 95 % y deja abiertos los pasadores 41', () => {
    const filas = despieceDe('baader-142-carro')
    expect(filas.find(f => f.pos === 41)?.aprox).toBe(true)
    expect(filas.find(f => f.pos === 42)?.aprox).toBe(false)
    const { cerradas, total } = insigniaDe(['baader-142-carro'])
    expect(cerradas).toBe(total - filas.filter(f => f.aprox).length)
    expect(cerradas).toBeGreaterThan(0)
  })

  it('el prisma junta en una fila la pieza que comparten varias variantes', () => {
    const filas = despieceDe('baader-142-prisma')
    const tornillo = filas.filter(f => f.pos === 5)
    expect(tornillo).toHaveLength(1)
    expect(tornillo[0]!.variante).toBe('40° · 80° · 100°')
    expect(filas.filter(f => f.pos === 1)).toHaveLength(3)
  })
})
