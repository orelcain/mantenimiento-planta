import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CARRO_B142, modelo3dDe, normalizarParte, PRISMA_B142, PUSHER_KNURO, MODELOS_3D } from '../modelos3d'

describe('normalizarParte', () => {
  it('quita espacios, puntos y guiones', () => {
    expect(normalizarParte('1422 001 011')).toBe('1422001011')
    expect(normalizarParte('1422.001-011')).toBe('1422001011')
    expect(normalizarParte(null)).toBe('')
  })
})

describe('modelo3dDe (prisma BAADER 142, catálogo 499 fig. 139-141)', () => {
  it('un conjunto montado abre su variante sin resaltar', () => {
    const e = modelo3dDe('1422001022')
    expect(e?.modelo).toBe(PRISMA_B142)
    expect(e?.variantes.map(v => v.id)).toEqual(['80'])
    expect(e?.resaltar).toEqual([])
  })
  it('el cuerpo de cada ángulo abre su variante con la pos. 1 resaltada', () => {
    expect(modelo3dDe('1422001011')?.variantes.map(v => v.id)).toEqual(['40'])
    expect(modelo3dDe('1422 001 014')?.variantes.map(v => v.id)).toEqual(['100'])
    expect(modelo3dDe('1422001012')?.resaltar).toEqual([1])
  })
  it('perno y bloqueo distinguen el de 100° del de 40/80°', () => {
    expect(modelo3dDe('1422001037')?.variantes.map(v => v.id)).toEqual(['40', '80'])
    expect(modelo3dDe('1422001032')?.variantes.map(v => v.id)).toEqual(['100'])
    expect(modelo3dDe('1422001030')?.resaltar).toEqual([3])
  })
  it('las piezas comunes ofrecen los tres ángulos', () => {
    const e = modelo3dDe('73121001')
    expect(e?.variantes.map(v => v.id)).toEqual(['40', '80', '100'])
    expect(e?.resaltar).toEqual([6])
  })
  it('sin número o con un número ajeno no hay modelo', () => {
    expect(modelo3dDe('', '')).toBeNull()
    expect(modelo3dDe('1422001001', '3300058584')).toBeNull() // prisma antiguo (catálogo 2006), otro diseño
  })
})

describe('modelo3dDe (carro BAADER 142, catálogo 499 fig. 149)', () => {
  it('el conjunto 1421720000 abre el carro sin resaltar', () => {
    const e = modelo3dDe('1421720000')
    expect(e?.modelo).toBe(CARRO_B142)
    expect(e?.resaltar).toEqual([])
  })
  it('la placa inferior resalta la pos. 1 (se tiñe: es acero)', () => {
    expect(modelo3dDe('1422003001')?.resaltar).toEqual([1])
    expect(CARRO_B142.piezas.find(p => p.pos === 1)?.material).toBe('acero')
  })
  it('un número en dos posiciones las resalta ambas (perno con collar 11 y 12)', () => {
    expect(modelo3dDe('1422003103')?.resaltar).toEqual([11, 12])
  })
  it('grapa de cola y componentes de la parte superior (fig. 151)', () => {
    expect(modelo3dDe('1422003019')?.resaltar).toEqual([45])
    expect(modelo3dDe('1422 003 010')?.resaltar).toEqual([42])
  })
  it('cada nodo del registro existe una vez por instancia y la copia del recuadro solo se ve explosionada', () => {
    expect(CARRO_B142.piezas.filter(p => p.pos === 1).map(p => !!p.soloExplosionado)).toEqual([false, true])
    expect(CARRO_B142.piezas.filter(p => p.pos === 10)).toHaveLength(4)
  })
})

describe('modelo3dDe (pusher Knuro 999 9001, manual KF 3.01 pág. 123)', () => {
  it('el conjunto 999 9001 abre el pusher sin resaltar', () => {
    const e = modelo3dDe('999 9001', '3300138377')
    expect(e?.modelo).toBe(PUSHER_KNURO)
    expect(e?.resaltar).toEqual([])
  })
  it('cada parte resalta su posición, con o sin espacios en el número', () => {
    expect(modelo3dDe('999 0566')?.resaltar).toEqual([1])
    expect(modelo3dDe('9991045')?.resaltar).toEqual([2])
    expect(modelo3dDe('9991016')?.resaltar).toEqual([3])
    expect(modelo3dDe('9991018')?.resaltar).toEqual([4])
    expect(modelo3dDe('999 1017')?.resaltar).toEqual([5])
    expect(modelo3dDe('999 9002', '3300138400')?.resaltar).toEqual([6])
  })
  it('casquillos y varillas van dos veces; ninguna pieza es «cuerpo» (todas se tiñen)', () => {
    expect(PUSHER_KNURO.piezas.filter(p => p.pos === 4)).toHaveLength(2)
    expect(PUSHER_KNURO.piezas.filter(p => p.pos === 5)).toHaveLength(2)
    expect(PUSHER_KNURO.piezas.some(p => p.material === 'cuerpo')).toBe(false)
  })
  it('un número ajeno no abre el pusher', () => {
    expect(modelo3dDe('999 0548')).toBeNull()
  })
})

describe('GLB de cada modelo', () => {
  it.each(MODELOS_3D.map(m => [m.id, m] as const))('%s trae cada nodo del registro y su tinta', (_id, m) => {
    const buf = readFileSync(join(process.cwd(), 'public', m.glb))
    const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf8')) as { nodes: { name?: string }[] }
    const nombres = new Set(json.nodes.map(n => n.name))
    const nodos = new Set(m.piezas.flatMap(p => m.variantes.map(v => p.nodo.replace('{v}', v.id))))
    for (const n of nodos) {
      expect(nombres.has(n), n).toBe(true)
      expect(nombres.has(`${n}_tinta`), `${n}_tinta`).toBe(true)
    }
  })
})
