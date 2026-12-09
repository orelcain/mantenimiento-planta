import { describe, expect, it } from 'vitest'
import type { AvisoSap } from './analisisIw29'
import type { AnalisisIh08, EquipoSap } from './analisisIh08'
import type { AnalisisIw39, OrdenSap } from './analisisIw39'
import type { AnalisisMb51, MovimientoMaterial } from './analisisMb51'
import type { AnalisisMb52, MaterialStock } from './analisisMb52'
import { candidatosCriticos, estadoStock, fichaCritico, lecturaCritico, ordenesConParada, puntoDePedido } from './repuestosCriticos'

// Datos sintéticos: códigos, máquinas y textos inventados.
const equipo = (nombre: string, abc: EquipoSap['abc'], superior = ''): EquipoSap => ({
  nombre, ubicacion: 'P1-AR', superior, abc, status: '', anio: '', fabricante: '', nombreUbicacion: '',
})
const ih08 = {
  equipos: new Map<string, EquipoSap>([
    ['MA', equipo('MAQUINA A', 'A')],
    ['MA-1', equipo('COMPONENTE DE A', 'B', 'MA')],
    ['MB', equipo('MAQUINA B', 'B')],
  ]),
} as AnalisisIh08

const orden = (o: string, clase: string, eq: string, aviso = ''): OrdenSap => ({
  orden: o, clase, texto: `Trabajo ${o}`, equipo: eq, nombreEquipo: '', ubicacion: '', nombreUbicacion: '',
  inicio: null, fin: null, abierta: false, notificada: true, noEjecutada: false, aviso,
})
const iw39 = {
  ordenes: new Map<string, OrdenSap>([
    ['O1', orden('O1', 'ZA30', 'MA-1', 'AV1')],
    ['O2', orden('O2', 'ZA31', 'MA')],
    ['O3', orden('O3', 'ZA31', 'MA')],
    ['O4', orden('O4', 'ZA30', 'MB')],
    ['O5', orden('O5', 'ZA30', 'MA')],
  ]),
  areas: new Map(),
  avisos: [],
} as unknown as AnalisisIw39

const aviso = (a: string, parada: boolean, o = ''): AvisoSap => ({
  aviso: a, fecha: null, texto: '', tipo: 'MC', equipo: '', nombreEquipo: '', ubicacion: '', nombreUbicacion: '',
  parada, orden: o, estado: 'cerrado', duracionParada: null,
})
const avisos = [aviso('AV1', true), aviso('AV2', true, 'O5'), aviso('AV3', false, 'O2')]

const mov = (fecha: string, cantidad: number, clase: string, o = ''): MovimientoMaterial => ({ fecha, cantidad, clase, orden: o })
const movimientos = new Map<string, MovimientoMaterial[]>([
  // R1: repara una parada (O1 vía aviso de la orden), además sale 3 días en A y una compra.
  ['R1', [mov('2026-01-05', 4, '101'), mov('2026-02-01', -1, '261', 'O1'), mov('2026-03-01', -2, '261', 'O2'), mov('2026-03-10', -1, '261', 'O3'), mov('2026-03-11', 1, '262', 'O3')]],
  // R2: sale 3 días en A, sin parada.
  ['R2', [mov('2026-01-01', -1, '261', 'O2'), mov('2026-01-02', -1, '261', 'O2'), mov('2026-01-03', -1, '261', 'O3')]],
  // R3: solo en máquina B (no entra).
  ['R3', [mov('2026-01-01', -1, '261', 'O4'), mov('2026-01-02', -1, '261', 'O4'), mov('2026-01-03', -1, '261', 'O4')]],
  // R4: repara parada vía el aviso IW29 que trae la orden O5.
  ['R4', [mov('2026-05-01', -1, '261', 'O5')]],
  // C1: consumible (no ZREP) en una parada: no entra.
  ['C1', [mov('2026-05-01', -1, '261', 'O5')]],
  // R5: dos salidas en A (no llega a 3 días) y traspaso: no entra.
  ['R5', [mov('2026-01-01', -1, '261', 'O2'), mov('2026-01-02', -1, '261', 'O2'), mov('2026-01-03', -5, '311')]],
])
const mb51 = { movimientosPorMaterial: movimientos, materiales: [] } as unknown as AnalisisMb51
const stock = (material: string, cantidad: number, tipo = 'ZREP'): MaterialStock => ({
  material, descripcion: `Repuesto ${material}`, tipo, unidad: 'UN', cantidad, valor: null, noUsar: false,
})
const mb52 = { materiales: [stock('R1', 1), stock('R2', 0), stock('R3', 0), stock('R4', 0), stock('C1', 0, 'ZCON'), stock('R5', 0)] } as unknown as AnalisisMb52

describe('ordenesConParada', () => {
  it('liga por el aviso de la orden y por la orden del aviso', () => {
    expect([...ordenesConParada(iw39, avisos)].sort()).toEqual(['O1', 'O5'])
  })
  it('sin IW29 no hay paradas', () => {
    expect(ordenesConParada(iw39, null).size).toBe(0)
  })
})

describe('candidatosCriticos', () => {
  const r = candidatosCriticos({ mb51, mb52, iw39, ih08, avisos })
  it('propone los que repararon paradas en A o salen 3 días en A', () => {
    expect(r.candidatos.map((c) => c.material)).toEqual(['R4', 'R2', 'R1'])
    expect(r.enCero).toBe(2)
    expect(r.ambos).toBe(1)
  })
  it('cuenta paradas, días, máquinas A y uso por falla', () => {
    const c = r.candidatos.find((x) => x.material === 'R1')!
    expect(c).toMatchObject({ paradas: 1, dias: 3, usados: 3, porFalla: 1, reparoParadas: true, saleSeguido: true, enCero: false })
    expect(c.maquinasA.map((m) => m.equipo)).toEqual(['MA'])
  })
})

describe('fichaCritico', () => {
  const f = fichaCritico('R1', { mb51, iw39, ih08, avisos })
  it('lista los usos por orden con parada, clase y neto', () => {
    expect(f.usos.map((u) => [u.orden, u.clase, u.conParada, u.cantidad, u.saco, u.devolvio])).toEqual([
      ['O3', 'ZA31', false, 0, 1, 1],
      ['O2', 'ZA31', false, 2, 2, 0],
      ['O1', 'ZA30', true, 1, 1, 0],
    ])
    expect(f.usos[2]!.maquina).toBe('MAQUINA A')
    expect(f.entradas).toEqual([{ fecha: '2026-01-05', cantidad: 4 }])
    expect(f).toMatchObject({ usados: 3, porFalla: 1, preventiva: 2, ultimoUso: '2026-03-10' })
  })
  it('arma la lectura en prosa', () => {
    expect(lecturaCritico(f, 1)).toBe('2 de los 3 se usaron en preventivas (ZA31), en marzo. 1 fue por falla, en 1 orden; detuvo la máquina. Último uso: 10-03-2026.')
    expect(lecturaCritico(fichaCritico('R9', { mb51, iw39, ih08, avisos }), 0)).toBe('No tuvo consumo en el período.')
  })
})

describe('punto de pedido y estado', () => {
  it('techo(falla × plazo / 365) + 1', () => {
    expect(puntoDePedido(2, 30)).toBe(2)
    expect(puntoDePedido(0, 90)).toBe(1)
    expect(puntoDePedido(365, 10)).toBe(11)
    expect(puntoDePedido(-3, 30)).toBe(1)
  })
  it('PEDIR bajo el mínimo, OK desde el mínimo', () => {
    expect(estadoStock(0, 2)).toEqual({ estado: 'pedir', cantidad: 2 })
    expect(estadoStock(1, 2)).toEqual({ estado: 'pedir', cantidad: 1 })
    expect(estadoStock(2, 2)).toEqual({ estado: 'ok' })
    expect(estadoStock(-1, 1)).toEqual({ estado: 'pedir', cantidad: 1 })
  })
})
