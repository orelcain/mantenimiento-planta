/** «Gates y P0»: las reglas contra turnos reales (07-12 y 05-12-2026) y lo que se publica. */
// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { parsearFila, type PiezaEspejo } from '@/services/grader/espejo/espejoFilas'
import { clasificarP0 } from '@/services/grader/espejo/motivoP0'
import { filasReales, lecturasHasta, publicadoA } from './__fixtures__/gatesReales'
import { PUB_PIEZAS_S, esCierre, nombreGates, publicarGates } from '../gatesPublicar'
import { columnasGates, filasTotales, gateSinPiezas } from '../gatesCanvas'
import { abrirGates, estadoGates, gatesAtrasadas, haceTexto, instanteGates, lotesLeidos, metaDeBin, nivelP0 } from '../gatesVivo'
import { resumirGraderPublico } from '../resumenGraderPublico'

const a = (f: string, h: string) => Date.parse(`${f}T${h}Z`)
const causas = (e: ReturnType<typeof estadoGates>) => Object.fromEntries(e.causas.map((c) => [c.rotulo, c.n]))

describe('07-12, G9 deja de recibir', () => {
  const t = a('2026-12-07', '01:52:10')
  it('01:52:10 con lecturas acumuladas', () => {
    const e = estadoGates(lecturasHasta('2026-12-07', '01:53:50', 15), t)
    expect(e.mudas).toEqual([{ g: 9, s: 187, exacto: true }])
    expect(e.veredicto).toEqual({ nivel: 'atento', titulo: 'G9 no recibe hace 3:07', detalle: 'Sus piezas van a G10 (16 pz/min) y G11 (15 pz/min). Revisar G9.' })
    expect(e.p0).toMatchObject({ n: 7, total: 516, turno: 78 })
    expect([e.gates[9]!.bin, e.gates[9]!.meta]).toEqual([2, 104])
    expect([e.gates[6]!.bin, e.gates[6]!.meta]).toEqual([124, 130])
    expect(e.prox.slice(0, 3).map((p) => p.g)).toEqual([11, 6, 10])
  })
  it('recién abierta (una sola lectura): avisa igual y no inventa los segundos', () => {
    const e = estadoGates(abrirGates(publicadoA('2026-12-07', '01:53:50'))!, t)
    expect(e.veredicto.titulo).toBe('G9 no recibe hace más de 2 min')
    expect([e.gates[9]!.bin, e.gates[6]!.bin, e.p0.n]).toEqual([2, 124, 7])
  })
  it('01:40: ningún aviso', () => {
    const e = estadoGates(lecturasHasta('2026-12-07', '01:41:40', 15), a('2026-12-07', '01:40:00'))
    expect(e.mudas).toEqual([])
    expect(e.veredicto.nivel).toBe('')
  })
  it('el bin baja en el instante del cierre, no en el de la lectura (G8, 01:51)', () => {
    const l = lecturasHasta('2026-12-07', '01:53:50', 10)
    const c = l.piezas.find((p) => p.g === 8 && p.cierre)!
    expect(estadoGates(l, c.t - 1000).gates[8]!.bin).toBeGreaterThan(100)
    expect(estadoGates(l, c.t).gates[8]!.bin).toBe(0)
  })
  it('las dos resoluciones cuadran: a minuto cerrado, los bines salen iguales de cualquier lectura posterior', () => {
    const q = a('2026-12-07', '01:45:00') - 1
    const x = estadoGates(lecturasHasta('2026-12-07', '01:46:30', 5), q).gates.slice(1).map((g) => g.bin)
    expect(estadoGates(lecturasHasta('2026-12-07', '01:53:50', 20), q).gates.slice(1).map((g) => g.bin)).toEqual(x)
  })
})

it('totales por gate y por lote: cuadran con el turno en el instante del reloj', () => {
  const e = estadoGates(lecturasHasta('2026-12-07', '01:53:50', 15), a('2026-12-07', '01:52:10'))
  expect(e.totales[0]).toBe(78)
  expect(e.lotes.length).toBeGreaterThan(0)
  e.totales.forEach((n, g) => expect(e.lotes.reduce((s, l) => s + l.n[g]!, 0)).toBe(n))
  expect(filasTotales({ ...e, lotes: [...e.lotes, { lote: 'otro', n: e.totales }] })).toHaveLength(e.lotes.length + 2)
})
it('lo publicado antes, sin lotes: quedan los totales', () => {
  const pub = { ...publicadoA('2026-12-07', '01:53:50') }
  delete pub.lotes
  const e = estadoGates(abrirGates(pub)!, a('2026-12-07', '01:52:10'))
  expect(e.lotes).toEqual([])
  expect(filasTotales(e)).toEqual([{ rotulo: 'Turno', n: e.totales }])
})
it('datos atrasados: desde 6 min, y la edad se lee en horas', () => {
  expect([gatesAtrasadas(360), gatesAtrasadas(361)]).toEqual([false, true])
  expect([haceTexto(100), haceTexto(20373)]).toEqual(['hace 1:40', 'hace 5 h 39 min'])
})
it('las 12 gates miden lo mismo, aunque una no reciba, y usan todo el ancho', () => {
  const e = estadoGates(lecturasHasta('2026-12-07', '01:53:50', 15), a('2026-12-07', '01:52:10'))
  expect([1, 9, 6].map((g) => gateSinPiezas(e, g))).toEqual([true, false, false])
  for (const W of [343, 900, 1280]) {
    const [p0, ...c] = columnasGates(W)
    expect([p0, c.length]).toEqual([null, 12])
    c.forEach((x) => expect(x!.w).toBe(c[0]!.w))
    expect(c[11]!.cx + c[11]!.w / 2).toBeCloseTo(W, 5)
  }
})
it('lo leído de los lotes suma el turno', () => {
  const pub = publicadoA('2026-12-07', '01:53:50')
  const suma = (f: (x: { piezas: number; p0: number }) => number) => lotesLeidos(pub).reduce((s, x) => s + f(x), 0)
  expect(suma((x) => x.p0)).toBe(pub.g[0]!.tot)
  expect(suma((x) => x.piezas)).toBe(pub.g.reduce((s, x) => s + x.tot, 0))
  expect(lotesLeidos({ ...pub, lotes: undefined })).toEqual([])
})

it('05-12 04:50: P0 alto y el hueco de peso CALCULADO', () => {
  const e = estadoGates(lecturasHasta('2026-12-05', '04:51:40', 15), a('2026-12-05', '04:50:00'))
  expect(e.p0).toMatchObject({ n: 19, total: 525 })
  expect(causas(e)).toEqual({ 'Premium de 4,59 a 4,99 kg': 9, 'Calidad D, ninguna gate la recibe': 6, 'No leído por fotocélula': 3, 'Livianas, ninguna gate recibe ese peso': 1 })
  expect(e.causas.find((c) => c.dueno === 'mantencion')?.n).toBe(3)
  expect(e.veredicto).toEqual({ nivel: 'atento', titulo: 'P0 subió a 3,6 %', detalle: '9 Premium de 4,59 a 4,99 kg: G8–G10 reciben hasta 4,58 y G12 desde 5,00. Revisar el límite.' })
})

it('05-12 antes del cambio de programa (04:30): el hueco no se afirma', () => {
  expect(publicadoA('2026-12-05', '04:30:00').causas.some((c) => c.h)).toBe(false)
})

// ── Reglas con piezas sintéticas ────────────────────────────────────────────

const pieza = (ms: number, gate: number, cantidad = 1): PiezaEspejo => {
  const ts = new Date(ms).toISOString()
  return parsearFila([ts.slice(0, 10), ts.slice(11, 19), cantidad ? '3,00 kg' : 'No aplicable', String(cantidad), 'L', String(gate), 'Premium', 'CONGELADO', '6 - 8 LB', 'HG', 'A', `#${gate}`].join('\t'))!
}
const T0 = a('2026-12-07', '10:00:00')
const abrir = (ps: PiezaEspejo[]) => abrirGates(publicarGates(ps, clasificarP0(ps, null).porPieza))!
/** Gates 1 y 2 a 12 pz/min entre `x` y `y` (segundos). */
const ritmo = (x: number, y: number, gs = [1, 2]) => Array.from({ length: Math.ceil((y - x) / 5) }, (_, i) => gs.map((g) => pieza(T0 + (x + i * 5) * 1000, g))).flat()

describe('reglas', () => {
  it('no recibe: 119 s no, 120 s sí; sin hermana nunca', () => {
    const ps = [...ritmo(0, 300), ...ritmo(300, 480, [2])]
    const u = T0 + 295_000
    expect(estadoGates(abrir(ps), u + 119_000).mudas).toEqual([])
    expect(estadoGates(abrir(ps), u + 120_000).mudas.map((m) => m.g)).toEqual([1])
    const sola = ps.map((p) => (p.gate === 2 ? { ...p, calidad: 'Industrial' } : p))
    expect(estadoGates(abrir(sola), u + 200_000).mudas).toEqual([])
  })
  it('un hueco de lectura o la línea detenida no lo dispara', () => {
    const ps = [...ritmo(0, 300), ...ritmo(900, 960, [2])]
    expect(estadoGates(abrir(ps), T0 + 955_000).mudas).toEqual([])
  })
  it('nivel: solo con cierres repetidos (2 de los últimos 4 de 30 o más, a ±10 % del mayor)', () => {
    expect(metaDeBin([104])).toBeNull()
    expect(metaDeBin([104, 29])).toBeNull()
    expect(metaDeBin([200, 100, 101, 10, 104, 54])).toBe(104)
    expect(metaDeBin([100, 90])).toBe(100)
    expect(metaDeBin([100, 89, 60, 40])).toBeNull()
  })
  it('las filas con cantidad 0 son cierres, no piezas', () => {
    const e = estadoGates(abrir([...ritmo(0, 100, [1]), pieza(T0 + 101_000, 1, 0), pieza(T0 + 103_000, 1)]), T0 + 103_000)
    expect(e.gates[1]!.bin).toBe(1)
  })
  it('cierre SOLO con gate 1–12, cantidad 0 y peso «No aplicable»; en otra columna o fila no significa nada', () => {
    const f = (peso: string, n: number, gate: number, resto = 'Premium') => parsearFila(['2026-12-07', '10:00:00', peso, String(n), resto, String(gate), resto, resto, '6 - 8 LB', resto, 'A', '#0'].join('	'))!
    const NA = 'No aplicable'
    expect([f(NA, 0, 1), f(NA, 0, 12)].map(esCierre)).toEqual([true, true])
    expect([f(NA, 0, 0), f(NA, 0, 13), f(NA, 1, 3), f('3,00 kg', 0, 3), f('', 0, 3), f('3,00 kg', 0, 3, NA), f('3,00 kg', 1, 3, NA), f('3,00 kg', 1, 0, NA)].map(esCierre)).toEqual(new Array(8).fill(false))
    const e = estadoGates(abrir([...ritmo(0, 50, [1]), parsearFila(['2026-12-07', '10:00:51', '3,00 kg', '1', 'L', '1', NA, NA, '6 - 8 LB', NA, 'A', '#0'].join('	'))!]), T0 + 51_000)
    expect(e.gates[1]!.bin).toBe(11)
  })
  it('P0: sobre 3,5 % (justo no), mal si es sostenido o dobla, y con 50 piezas al menos', () => {
    const n = (x: number, y = 0) => nivelP0({ n: x, total: 1000 }, { n: y, total: 1000 })
    expect([n(35), n(36), n(36, 36), n(70)]).toEqual(['', 'atento', 'mal', 'mal'])
    expect(nivelP0({ n: 10, total: 49 }, { n: 0, total: 0 })).toBe('')
  })
  it('el instante nunca pasa de lo leído', () => {
    expect(instanteGates(T0 + 1, T0)).toEqual({ tMs: T0, quieta: true })
    expect(instanteGates(null, T0)).toEqual({ tMs: T0, quieta: true })
    expect(instanteGates(T0 - 105_000, T0)).toEqual({ tMs: T0 - 105_000, quieta: false })
    expect(instanteGates(T0 - 20 * 60_000, T0)).toEqual({ tMs: T0, quieta: true })
  })
  it('nombres de gates', () => {
    expect([nombreGates([12]), nombreGates([8, 9]), nombreGates([8, 9, 10]), nombreGates([3, 5, 8])]).toEqual(['G12', 'G8 y G9', 'G8–G10', 'G3, G5 y G8'])
  })
})

describe('acumulado', () => {
  it('une lecturas sin duplicar y se corta con un hueco entre lecturas', () => {
    const p1 = publicadoA('2026-12-07', '01:50:00')
    const p2 = publicadoA('2026-12-07', '01:51:40')
    const x1 = abrirGates(p1)!
    const x2 = abrirGates(p2, x1)!
    expect(x2.cubreMs).toBe(x1.cubreMs)
    const reales = filasReales('2026-12-07').piezas.filter((f) => { const s = Date.parse(`2026-12-07T${f.split('\t')[1]}Z`); return s >= x2.cubreMs && s <= x2.leidoMs && f.split('\t')[3] !== '0' })
    expect(x2.piezas.filter((p) => !p.cierre)).toHaveLength(reales.length)
    expect(abrirGates(p2, x2)!.piezas).toEqual(x2.piezas)
    expect(abrirGates(p2, abrirGates(publicadoA('2026-12-07', '01:30:00')))!.cubreMs).toBe(p2.pz.d * 1000)
  })
  it('sin `gates` o con otra forma: null', () => {
    expect(abrirGates(undefined)).toBeNull()
    expect(abrirGates({ t0Min: 1 } as never)).toBeNull()
  })
})

describe('lo que se publica', () => {
  const pub = publicadoA('2026-12-07', '01:53:50')
  it('por pieza, SOLO segundo + gate y en P0 la causa (Orel, 07-12): otro campo hace fallar este test', () => {
    expect(Object.keys(pub).sort()).toEqual(['causas', 'g', 'lotes', 'min', 'p0', 'pz', 't0Min'])
    // Orel, 07-12: totales por lote. Son sumas por gate, nunca el lote de una pieza.
    for (const l of pub.lotes!) { expect(Object.keys(l).sort()).toEqual(['l', 'n']); expect(l.n).toMatch(/^[\d,]*$/) }
    expect(Object.keys(pub.pz).sort()).toEqual(['d', 's'])
    for (const g of pub.g) expect(Object.keys(g).sort()).toEqual(['b', 'c', 'cal', 'cs', 'n', 'q', 'tot'])
    for (const c of publicadoA('2026-12-05', '04:51:40').causas) expect(['d', 'h', 'r', 'x']).toEqual(expect.arrayContaining(Object.keys(c)))
    const fichas = pub.pz.s.match(/[0-9a-z]{2}(?:[1-9abc]|[A-L]|0[0-9a-z])/g)!
    expect(fichas.join('')).toBe(pub.pz.s)
    const desde = pub.pz.d * 1000
    const n = filasReales('2026-12-07').piezas.filter((f) => { const s = Date.parse(`2026-12-07T${f.split('\t')[1]}Z`); return s >= desde && s <= desde + PUB_PIEZAS_S * 1000 }).length
    expect(fichas).toHaveLength(n)
    for (const f of fichas) expect(parseInt(f.slice(0, 2), 36)).toBeLessThanOrEqual(PUB_PIEZAS_S)
  })
  it('cabe en Firestore: sin arreglos anidados, undefined ni NaN, y bajo 5 KB', () => {
    const ver = (v: unknown, enArreglo: boolean): void => {
      if (Array.isArray(v)) { expect(enArreglo).toBe(false); v.forEach((x) => ver(x, true)) } else if (v && typeof v === 'object') Object.values(v).forEach((x) => ver(x, false))
      else { expect(v).not.toBeUndefined(); if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true) }
    }
    ver(pub, false)
    expect(JSON.stringify(pub).length).toBeLessThan(5000)
  })
  it('solo si se pide (`conGates`)', () => {
    const f = filasReales('2026-12-07')
    const args = { filasPiezas: f.piezas, filasP0: f.p0, startMs: a('2026-12-07', '00:00:00'), endMs: a('2026-12-07', '07:00:00') }
    expect(resumirGraderPublico(args)).not.toHaveProperty('gates')
    expect(resumirGraderPublico({ ...args, conGates: true })!.gates!.g[0]!.tot).toBe(resumirGraderPublico(args)!.g0)
  })
})
