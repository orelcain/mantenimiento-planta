import { apilar, manualDelTurno, nivelDe, pilaDePedido } from '../tarjetasEvDatos'
import { describe, expect, it } from 'vitest'
import fx from './fixtureEviscerado0512.json'
import {
  barrasP0, contraOtrosTurnos, dondeSeFueron, graderPorMinuto, horaMetaCumplida, horasDelTurno, hhmm, hhmmss, interseccion, porLote,
  graderAlineado, graderEnEje, minutosPorBarraP0, peoresP0, p0Seteo, textoP0, topeP0, referenciasRitmo, ritmoDeHora, ritmoTurno, tipoDeCausa, versusMaquina, versusTurnos, type GraderMinutos,
} from '../tarjetasEvDatos'

const L = fx.live
const ini = Date.parse(L.scheduledStart)
const fin = Date.parse(L.scheduledEnd)
const finProd = Date.parse(L.effectiveEnd)
const r1 = (n: number | null) => (n == null ? null : Number(n.toFixed(1)))
const donde = dondeSeFueron({ stopEvents: L.stopEvents, stopReasons: L.stopReasons, nMaquinas: 3, iniMs: ini, finMs: fin })
const grader = fx.graderMin as GraderMinutos

describe('Dónde se fueron las piezas (05-12, ventana de Shoplogix 07:15–15:00)', () => {
  it('cuadra los minutos de control', () => {
    expect(r1(donde.totalMin)).toBe(251.3)
    expect(donde.porMaquina.map((m) => r1(m.sinCausa.min))).toEqual([33, 74.7, 81.7])
    expect(donde.porMaquina.map((m) => m.micro.min)).toEqual([7.5, 5.25, 6])
    expect(r1(donde.porTipo.programada.min)).toBe(43.2)
    expect(donde.porMaquina.map((m) => r1(m.programada.min))).toEqual([43.2, 0, 0])
    expect(donde.porTipo.micro.n).toBe(38)
    expect(donde.porTipo.sinCausa.n).toBe(14)
    expect(r1(donde.lineaEntera.min)).toBe(71.7)
    expect(r1(donde.lineaSinCausa.min)).toBe(30.5)
    expect(donde.lineaSinCausa.tramos.map(([a, b]) => `${hhmmss(a)}–${hhmmss(b)}`)).toEqual(['11:40:00–12:01:18', '14:50:50–15:00:00'])
  })
  it('clasifica las causas', () => {
    expect(tipoDeCausa('Detencion')).toBe('sinCausa')
    expect(tipoDeCausa('Micro Detencion')).toBe('micro')
    expect(tipoDeCausa('COLACION')).toBe('programada')
  })
  it('intersección vacía y sin listas', () => {
    expect(interseccion([])).toEqual([])
    expect(interseccion([[[0, 10]], [[10, 20]]])).toEqual([])
  })
})

describe('Ritmo (andando)', () => {
  const r = ritmoTurno({ manual: L.grader.piezas - L.shiftPieces, baader: L.shiftPieces, maquinas: L.machines, andandoMin: L.producingMin })
  it('línea, Baader, manual y cada Baader', () => {
    expect([r1(r.linea), r1(r.baader), r1(r.manual)]).toEqual([45.9, 42.1, 3.8])
    expect(r.porMaquina.map((m) => r1(m.cpm))).toEqual([15.1, 12.8, 14.2])
  })
  it('mejor y normal en base andando (43,7 y 39,1), sin el turno actual', () => {
    const ref = referenciasRitmo(fx.shiftStats, 'Turno 2', '2026-12-05')!
    expect([r1(ref.mejor), r1(ref.normal), ref.turnos]).toEqual([43.7, 39.1, 8])
  })
  it('sin turnos anteriores no hay referencia', () => {
    expect(referenciasRitmo([], 'Turno 2', null)).toBeNull()
    expect(versusTurnos([], 'Turno 2', null, 40)).toEqual({ vsUltimo: null, vsProm5: null })
  })
  it('versus el último turno de día', () => {
    const v = versusTurnos(fx.shiftStats, 'Turno 2', '2026-12-05', L.shiftPieces / L.producingMin)
    expect(r1(v.vsUltimo)).toBe(1.2)
    expect(r1(v.vsProm5)).toBe(5.5)
    const e1 = versusMaquina(fx.shiftStats, 'Turno 2', '2026-12-05', 'Evisceradora 1', 5917 / 393)
    expect([r1(e1.vsUltimo), r1(e1.vsProm5)]).toEqual([2, 3.1])
  })
})

describe('Hora a hora (hora corregida 4 min)', () => {
  const horas = horasDelTurno({ serie: fx.serie, finMs: finProd, grader })
  it('horas 07 a 14, con Baader y Grader corridos', () => {
    expect(horas.map((h) => h.h)).toEqual([7, 8, 9, 10, 11, 12, 13, 14])
    expect(horas.map((h) => h.baaderTotal)).toEqual([1538, 2537, 2451, 2719, 295, 2341, 2499, 2159])
    expect(horas.map((h) => h.grader)).toEqual([1626, 2773, 2696, 2958, 413, 2515, 2679, 2376])
    expect(horas.map((h) => h.p0)).toEqual([20, 45, 38, 65, 13, 53, 41, 26])
    expect(horas.reduce((s, h) => s + h.grader!, 0)).toBe(18036)
    expect(horas[0]!.baader).toEqual([611, 376, 551])
    expect(horas.map((h) => h.andandoMin)).toEqual([40, 60, 58, 60, 8, 59, 60, 51])
  })
  it('ritmo por hora: 11 h sin ritmo de línea', () => {
    expect(r1(ritmoDeHora(horas[0]!).linea)).toBe(40.6)
    expect(ritmoDeHora(horas[4]!).linea).toBeNull()
    expect(r1(ritmoDeHora(horas[4]!).maquinas[0]!)).toBe(12.9)
  })
  it('sin Grader las columnas quedan null', () => {
    const h = horasDelTurno({ serie: fx.serie, finMs: finProd })
    expect(h[0]!.grader).toBeNull()
    expect(h[0]!.manual).toBeNull()
  })
})

describe('Resultado del turno', () => {
  it('la pieza 15.000 de las Baader pasó a las 14:14', () => {
    expect(hhmm(horaMetaCumplida(fx.serie, 15000, finProd)!)).toBe('14:14')
    expect(horaMetaCumplida(fx.serie, 99999, finProd)).toBeNull()
  })
  it('contra los 10 turnos de día anteriores', () => {
    const c = contraOtrosTurnos(fx.shiftStats, 'Turno 2', { dateKey: '2026-12-05', total: 16539 }, 15000)
    expect(c.de).toBe(11)
    expect(c.lugar).toBe(4)
    expect(c.llegaron).toBe(4)
    expect(Math.round(c.promedio!)).toBe(14943)
    expect(c.mejor?.total).toBe(19455)
    expect(c.barras[c.barras.length - 1]!.actual).toBe(true)
  })
})

describe('Grader por minuto desde piezas', () => {
  const t = (hm: string) => `2026-12-05T${hm}.000Z`
  const pz = [
    { ts: t('07:15:10'), cantidad: 1, gate: 3, pesoKg: 3.5, lote: 'A' },
    { ts: t('07:15:40'), cantidad: 1, gate: 0, pesoKg: 2, lote: 'A' },
    { ts: t('07:16:05'), cantidad: 0, gate: 5, pesoKg: 9, lote: 'A' },
    { ts: t('07:17:00'), cantidad: 1, gate: 4, pesoKg: null, lote: 'B' },
    { ts: t('07:30:00'), cantidad: 1, gate: 4, pesoKg: 4, lote: 'B' },
  ]
  const g = graderPorMinuto(pz, Date.parse(t('07:15:00')), Date.parse(t('07:20:00')), [{ ts: t('07:15:40'), cantidad: 1 }])!
  it('cuenta piezas, P0, kg y lotes; ignora cantidad 0 y fuera de ventana', () => {
    expect(g.n).toEqual([2, 0, 1, 0, 0])
    expect(g.p0).toEqual([1, 0, 0, 0, 0])
    expect(g.kg).toEqual([350, 0, 0, 0, 0])
    expect(g.pm).toEqual([1, 0, 0, 0, 0])
    expect(porLote(g).map((l) => [l.lote, l.n, l.p0, l.aGates, l.kg])).toEqual([['A', 2, 1, 1, 3.5], ['B', 1, 0, 1, 0]])
  })
  it('ventana vacía', () => {
    expect(graderPorMinuto([], 10, 10)).toBeNull()
  })
})

describe('El Grader en Ritmo en vivo', () => {
  const ge = graderEnEje({ grader, serie: fx.serie, iniMs: ini, finMs: finProd, cerrado: true })!
  it('acumulado del Grader 18.036 y manual 1.497 al cierre', () => {
    expect(ge.total).toBe(18036)
    expect(ge.grader[ge.grader.length - 1]!.v).toBe(18036)
    expect(ge.manualFinal).toBe(1497)
  })
  it('en vivo la manual se lee donde el Grader va (no se cierra con el total)', () => {
    const vivo = graderEnEje({ grader, serie: fx.serie, iniMs: ini, finMs: finProd })!
    expect(vivo.manualFinal).toBe(18036 - 16507)
  })
  it('cada minuto del Grader a su hora real, y sigue después de la última pieza de las Baader', () => {
    let ult = grader.n.length - 1
    while (grader.n[ult] === 0) ult--
    expect(ge.grader[ge.grader.length - 1]!.min).toBe(grader.t0Min + ult + 1 - ini / 60_000)
    const s = { desde: new Date(ini).toISOString(), maquinas: [{ id: 'a', nombre: 'Ev 1', cycles: [40, 40, 0, 0] }] }
    const g = { t0Min: ini / 60_000, n: [0, 0, 0, 0, 45, 45], p0: [0, 0, 0, 0, 0, 2], g: [0, 0, 0, 0, 45, 43], kg: [0, 0, 0, 0, 0, 0] } as GraderMinutos
    const e = graderEnEje({ grader: g, serie: s, iniMs: ini, finMs: ini + 4 * 60_000 })!
    expect(e.grader.slice(-2)).toEqual([{ min: 5, v: 45 }, { min: 6, v: 90 }])
    expect(e.manual.slice(-2)).toEqual([{ min: 5, v: 5 }, { min: 6, v: 10 }])
    expect(e.minutos[5]!.p0).toBe(2)
  })
  it('Puerta 0 por minuto: 301 del turno', () => {
    expect(ge.minutos.reduce((s, m) => s + m.p0, 0)).toBe(301)
    expect(ge.minutos.reduce((s, m) => s + m.n, 0)).toBe(18036)
  })
  it.each([1, 5, 10, 60])('las barras de Puerta 0 cada %i min suman el turno y cortan en el reloj', (cada) => {
    const b = barrasP0({ minutos: ge.minutos, offsetMin: Math.round((Date.parse(fx.serie.desde) - ini) / 60_000), iniMs: ini, totalMin: (finProd - ini) / 60_000, cada })
    expect(b.reduce((s, q) => s + q.p0, 0)).toBe(301)
    expect(b.reduce((s, q) => s + q.n, 0)).toBe(18036)
    expect(b.every((q) => ((ini / 60_000 + q.desdeMin) % cada) === 0)).toBe(true)
    expect(new Set(b.map((q) => q.desdeMin)).size).toBe(b.length)
  })
  it('el acumulado nunca baja y avanza en el tiempo', () => {
    expect(ge.grader.every((p, i) => i === 0 || p.v >= ge.grader[i - 1]!.v)).toBe(true)
    expect(ge.grader.every((p, i) => i === 0 || p.min > ge.grader[i - 1]!.min)).toBe(true)
  })
  it('sin Grader por minuto (doc v1) no hay líneas', () => {
    expect(graderEnEje({ grader: null, serie: fx.serie, iniMs: ini, finMs: finProd })).toBeNull()
    expect(graderEnEje({ grader: { ...grader, n: grader.n.map(() => 0) }, serie: fx.serie, iniMs: ini, finMs: finProd })).toBeNull()
  })
})

describe('Niveles del detalle: apilar', () => {
  it('baja de nivel en nivel hasta el 5', () => {
    expect(apilar(['ritmo', 'hora:1'], 'min:2')).toEqual(['ritmo', 'hora:1', 'min:2'])
    expect(apilar(['ritmo', 'hora:1', 'min:2'], 'paro:7')).toEqual(['ritmo', 'hora:1', 'min:2', 'paro:7'])
  })
  /* Orel, 08-12: desde el minuto 10:05, «A gates» botaba el minuto y la hora del camino y «‹» llevaba a Ritmo. */
  it('volver deja el camino exactamente como estaba, se abra lo que se abra', () => {
    const caminos = [['ritmo', 'hora:1', 'min:2'], ['ritmo', 'hora:1', 'min:2', 'paro:7'], ['donde', 'hdet:1', 'paro:2'], ['piezas', 'p0'], ['ritmo', 'hora:1']]
    const destinos = ['gates', 'p0', 'ev:0', 'maq:0', 'tipo:micro', 'paro:5', 'hora:9', 'min:8', 'piezas', 'manual', 'lotes', 'tipo:micro:1']
    for (const camino of caminos) {
      for (const x of destinos) {
        if (camino.includes(x)) continue
        const p = apilar(camino, x)
        expect(p[p.length - 1]).toBe(x)
        /* «‹» quita la última vista: lo que queda es el camino de antes, entero. */
        expect(p.slice(0, -1)).toEqual(camino)
      }
    }
  })
  it('una vista que ya está en el camino no se repite: se vuelve a ella', () => {
    expect(apilar(['piezas', 'hora:1', 'min:2'], 'hora:1')).toEqual(['piezas', 'hora:1'])
    let p = ['donde']
    for (const x of ['paro:3', 'maq:0', 'hdet:1', 'paro:3', 'maq:0', 'hdet:1', 'paro:3']) { p = apilar(p, x); expect(new Set(p).size).toBe(p.length) }
    expect(p).toEqual(['donde', 'paro:3'])
  })
  it('el nivel es de la vista y no pasa de 5, aunque el camino para volver sea más largo', () => {
    /* Contando pasos, este camino (todo con el ícono de capas) rotulaba la detención «Nivel 6». */
    expect(['piezas', 'p0', 'hora:1', 'min:2', 'paro:7'].map(nivelDe)).toEqual([2, 3, 3, 4, 5])
    /* Detención › la Baader › esa causa en la Baader › otra detención: 5, 3, 4 y 5; «‹» desanda el camino entero. */
    expect(['donde', 'hdet:1', 'paro:2', 'maq:0', 'tipo:micro:0', 'paro:9'].map(nivelDe)).toEqual([2, 4, 5, 3, 4, 5])
    expect(nivelDe('tipo:micro')).toBe(3)
    expect(nivelDe('hdet:1:2')).toBe(4)
    for (const id of ['piezas', 'ritmo', 'meta', 'donde', 'p0', 'gates', 'peso', 'lotes', 'ev:0', 'manual', 'turnos', 'mant', 'tipo:x', 'tipo:x:1', 'linea', 'maq:0', 'hora:1', 'micro', 'hdet:1', 'tramo:1:2', 'min:1', 'paro:1', 'imputar:1']) {
      expect(nivelDe(id)).toBeGreaterThanOrEqual(2)
      expect(nivelDe(id)).toBeLessThanOrEqual(5)
    }
  })
})

describe('manualDelTurno · la tarjeta y «Ritmo en vivo» dicen lo mismo (07-12)', () => {
  const I = Date.UTC(2026, 11, 7, 0, 0)
  /* 60 min: las Baader sacan 40 por minuto; el Grader ve 45 por minuto, 4 min después. */
  const serie = { desde: new Date(I).toISOString(), maquinas: [{ id: 'a', nombre: 'Ev 1', cycles: new Array<number>(60).fill(40) }] }
  const n = Array.from({ length: 60 }, (_, i) => (i < 4 ? 0 : 45))
  const z = new Array<number>(60).fill(0)
  const min = { t0Min: I / 60_000, n, p0: z, g: n, kg: z, lotes: [] } as GraderMinutos
  const g = { piezas: 56 * 45, min }
  const base = { grader: g, baader: 2400, serie, iniMs: I, finMs: I + 3_600_000 }
  it('en vivo no resta lo que va camino al Grader', () => {
    expect(manualDelTurno({ ...base, cerrado: false })).toEqual({ manual: 56 * 5, enCamino: 160 })
    const ge = graderEnEje({ grader: min, serie, iniMs: I, finMs: I + 3_600_000 })!
    expect(manualDelTurno({ ...base, cerrado: false })!.manual).toBe(ge.manualFinal)
  })
  it('cerrado, sin serie o sin minutos: Grader − Baader; sin Grader, null', () => {
    const directo = { manual: 120, enCamino: 0 }
    expect(manualDelTurno({ ...base, cerrado: true })).toEqual(directo)
    expect(manualDelTurno({ ...base, serie: null, cerrado: false })).toEqual(directo)
    expect(manualDelTurno({ ...base, grader: { piezas: 2520 }, cerrado: false })).toEqual(directo)
    expect(manualDelTurno({ ...base, grader: null, cerrado: false })).toBeNull()
  })
  it('con el lector atrasado la manual no sale negativa y la suma cuadra', () => {
    const m = manualDelTurno({ ...base, grader: { piezas: 450, min: { ...min, n: n.map((v, i) => (i < 14 ? v : 0)) } }, cerrado: false })!
    expect(m.manual).toBe(50)
    expect(2400 + m.manual - m.enCamino).toBe(450)
  })
})

describe('pilaDePedido · Ritmo en vivo abre la hoja de las tarjetas', () => {
  const H = Date.UTC(2026, 11, 6, 10, 0)
  const horas = [{ ms: H - 3_600_000 }, { ms: H }]
  const desde = H - 3_600_000 + 30_000
  const paros = [
    { maquina: 0, desdeMs: H + 18 * 60_000, hastaMs: H + 20 * 60_000, min: 2, causa: 'x', tipo: 'sinCausa' as const },
    { maquina: 1, desdeMs: H + 15 * 60_000, hastaMs: H + 25 * 60_000, min: 10, causa: 'y', tipo: 'sinCausa' as const },
  ]
  const ctx = { horas, serieDesdeMs: desde, paros }
  it('la hora: Ritmo › esa hora', () => {
    expect(pilaDePedido({ tipo: 'hora', ms: H + 23 * 60_000 }, ctx)).toEqual(['ritmo', `hora:${H}`])
  })
  it('el minuto: Ritmo › hora › minuto en la grilla de la serie (que parte a los :30 s)', () => {
    expect(pilaDePedido({ tipo: 'min', ms: H + 23 * 60_000 }, ctx)).toEqual(['ritmo', `hora:${H}`, `min:${H + 22 * 60_000 + 30_000}`])
  })
  it('la detención: la más larga que toca ese minuto', () => {
    expect(pilaDePedido({ tipo: 'paro', ms: H + 19 * 60_000 }, ctx)).toEqual(['donde', 'paro:1'])
    expect(pilaDePedido({ tipo: 'paro', ms: H + 40 * 60_000 }, ctx)).toBeNull()
  })
  it('la detención que nombra el enlace, aunque otra más larga toque el mismo minuto (07-12)', () => {
    const m = H + 13 * 60_000
    const cortas = [
      { maquina: 0, desdeMs: m - 10_000, hastaMs: m + 5_000, min: 0.25, causa: 'x', tipo: 'micro' as const },
      { maquina: 1, desdeMs: m + 50_000, hastaMs: m + 80_000, min: 0.5, causa: 'x', tipo: 'micro' as const },
    ]
    const c = { ...ctx, paros: cortas, maquinaIds: ['a', 'b'] }
    expect(pilaDePedido({ tipo: 'paro', ms: m, paro: { desdeMs: m - 10_000, hastaMs: m + 5_000, maquinaId: 'a' } }, c)).toEqual(['donde', 'paro:0'])
    expect(pilaDePedido({ tipo: 'paro', ms: m, paro: { desdeMs: m - 10_000, hastaMs: m + 5_000, maquinaId: null } }, c)).toEqual(['donde', 'paro:0'])
    /* Dos Baader paradas a la vez: manda la máquina. Sin coincidencia, vuelve a la más larga del minuto. */
    const juntas = { ...ctx, maquinaIds: ['a', 'b'], paros: [cortas[0]!, { ...cortas[0]!, maquina: 1 }] }
    expect(pilaDePedido({ tipo: 'paro', ms: m, paro: { desdeMs: m - 10_000, hastaMs: m + 5_000, maquinaId: 'b' } }, juntas)).toEqual(['donde', 'paro:1'])
    expect(pilaDePedido({ tipo: 'paro', ms: m, paro: { desdeMs: H, hastaMs: H + 1000, maquinaId: 'a' } }, c)).toEqual(['donde', 'paro:1'])
  })
  it('fuera del turno no hay a dónde ir', () => {
    expect(pilaDePedido({ tipo: 'hora', ms: H + 3 * 3_600_000 }, ctx)).toBeNull()
  })
})

describe('Puerta 0 por minuto', () => {
  const T0 = 1_000_000 // minuto absoluto, inicio de la serie
  const g = (o: Partial<GraderMinutos> = {}): GraderMinutos => ({ t0Min: T0, n: [5, 0, 0, 0, 3, 40, 0, 0], p0: [1, 0, 0, 0, 0, 4, 0, 0], g: [4, 0, 0, 0, 3, 36, 0, 0], kg: [0, 0, 0, 0, 0, 9000, 0, 0], pm: [0, 0, 0, 0, 0, 1, 0, 0], ...o })
  it('va a su hora real; lo previo, al primer minuto; más allá del Grader no hay dato', () => {
    expect(graderAlineado(g(), T0 * 60_000)).toHaveLength(6)
    const m = graderAlineado(g(), (T0 + 4) * 60_000)
    expect(m).toEqual([{ n: 8, p0: 1, pm: 0, g: 7, kg: 0 }, { n: 40, p0: 4, pm: 1, g: 36, kg: 90 }])
    expect(p0Seteo(m[1]!)).toBe(3)
    expect(textoP0(m[1]!)).toBe('4 pz de 40 (10,0 %)')
  })
  it('sin clasificar no hay fotocélula ni seteo; el seteo nunca es negativo', () => {
    expect(graderAlineado(g({ pm: undefined }), T0 * 60_000)[1]!.pm).toBeNull()
    expect(p0Seteo({ p0: 2, pm: null })).toBeNull()
    expect(p0Seteo({ p0: 2, pm: 3 })).toBe(0)
    expect(textoP0({ n: 0, p0: 0 })).toBe('sin piezas en el Grader')
  })
  it('sin piezas del Grader, vacío; el tope y el agrupado según el ancho', () => {
    expect(graderAlineado(g({ n: [0, 0], p0: [0, 0] }), T0 * 60_000)).toEqual([])
    expect([0, 3, 9, 12, 101].map(topeP0)).toEqual([2, 4, 10, 15, 150])
    expect([12, 2, 1.5, 1.2, 0.46].map(minutosPorBarraP0)).toEqual([1, 1, 1, 5, 10])
  })
  it('lleva cifra en las 3 peores barras; la que se pisa no se reemplaza por una más baja ni se marcan las de 1 pieza', () => {
    const b = (desdeMin: number, p0: number) => ({ desdeMin, hastaMin: desdeMin + 1, n: 40, p0, pm: 0 })
    expect(peoresP0([b(0, 2), b(20, 5), b(25, 4), b(60, 3), b(90, 3), b(120, 3)], 2).map((q) => [q.b.desdeMin, q.conHora])).toEqual([[20, true], [60, true]])
    expect(peoresP0([b(0, 5), b(20, 4)], 2).map((q) => q.conHora)).toEqual([true, false])
    expect(peoresP0([b(0, 1), b(50, 1)], 2)).toEqual([])
  })
  it('lo que cae fuera del eje va al último minuto', () => {
    const b = barrasP0({ minutos: [{ n: 2, p0: 1, pm: 1, g: 1, kg: 0 }, { n: 2, p0: 1, pm: 0, g: 1, kg: 0 }], offsetMin: 9, iniMs: T0 * 60_000, totalMin: 10, cada: 1 })
    expect(b).toEqual([{ desdeMin: 9, hastaMin: 10, n: 4, p0: 2, pm: 1 }])
  })
})
