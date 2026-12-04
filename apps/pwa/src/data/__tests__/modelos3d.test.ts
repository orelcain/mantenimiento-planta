import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  AMORTIGUADOR_C_B142, BARRA_TRACCION_B142, BRAZO_A_B142, CARRO_B142, modelo3dDe, normalizarParte, PRISMA_B142,
  RASCADOR_A_B142, SOPORTE_B_B142,
} from '../modelos3d'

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

describe('modelo3dDe (excavador «A» BAADER 142, catálogo 499 fig. 103, 105, 82, 83 y 87)', () => {
  it('cada pieza del rascador A resalta su posición en la fig. 103', () => {
    expect(modelo3dDe('1424102036')?.modelo).toBe(RASCADOR_A_B142)
    expect(modelo3dDe('1424102036')?.resaltar).toEqual([1])
    expect(modelo3dDe('1424102001')?.resaltar).toEqual([2]) // cuchilla (dos SAP la nombran)
    expect(modelo3dDe('1420901036')?.resaltar).toEqual([4])
    expect(modelo3dDe('1420901037')?.resaltar).toEqual([5])
    expect(modelo3dDe('1420901038')?.resaltar).toEqual([6])
    expect(modelo3dDe('1420901049')?.resaltar).toEqual([7])
  })
  it('los conjuntos abren su figura sin resaltar', () => {
    expect(modelo3dDe('1424106000')?.modelo).toBe(RASCADOR_A_B142)
    expect(modelo3dDe('1420906000')).toMatchObject({ modelo: BARRA_TRACCION_B142, resaltar: [] })
    expect(modelo3dDe('1420911000')).toMatchObject({ modelo: BRAZO_A_B142, resaltar: [] })
    expect(modelo3dDe('1420902000')).toMatchObject({ modelo: SOPORTE_B_B142, resaltar: [] })
    expect(modelo3dDe('1420903000')).toMatchObject({ modelo: AMORTIGUADOR_C_B142, resaltar: [] })
  })
  it('subpiezas de la barra, el brazo y el soporte', () => {
    expect(modelo3dDe('94000006')).toMatchObject({ modelo: BARRA_TRACCION_B142, resaltar: [5] })
    expect(modelo3dDe('20600101')?.resaltar).toEqual([4])
    expect(modelo3dDe('1420900001')).toMatchObject({ modelo: BRAZO_A_B142, resaltar: [1] })
    expect(modelo3dDe('30810610')?.resaltar).toEqual([3])
    expect(modelo3dDe('1420902004')).toMatchObject({ modelo: SOPORTE_B_B142, resaltar: [7] })
  })
  it('un componente de la fig. 87 sin malla propia no abre ningún modelo', () => {
    expect(modelo3dDe('1420704001')).toBeNull() // cubo del amortiguador: va dentro de la malla única
  })
  it('cada nodo del registro existe en su GLB, con su tinta', () => {
    for (const m of [RASCADOR_A_B142, BARRA_TRACCION_B142, BRAZO_A_B142, SOPORTE_B_B142, AMORTIGUADOR_C_B142]) {
      const b = readFileSync(join(process.cwd(), 'public', m.glb))
      const json = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { nodes: { name: string }[] }
      const nodos = new Set(json.nodes.map(n => n.name))
      for (const p of m.piezas) {
        expect(nodos.has(p.nodo), `${m.id}: ${p.nodo}`).toBe(true)
        expect(nodos.has(`${p.nodo}_tinta`), `${m.id}: ${p.nodo}_tinta`).toBe(true)
      }
    }
  })
})
