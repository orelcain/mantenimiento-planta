/**
 * Resumen del Grader en el monitor público (node:test nativo): lee solo las horas del turno, no inventa nada sin
 * lector, no rompe el refresco si falla y nunca escribe `undefined`. Datos reales: `fixtures/grader-publico-0512.json`.
 */
const { test } = require('node:test')
const assert = require('node:assert')
const G = require('../graderPublico')
const fx = require('./fixtures/grader-publico-0512.json')

/** `db` falso: `getAll` devuelve el fixture en la hora 10 y nada en las demás; registra qué se pidió. */
function dbFalso({ falla = false } = {}) {
  const pedidos = []
  const consultas = []
  return {
    pedidos,
    consultas,
    doc: (ruta) => ({ ruta }),
    collection: (n) => ({
      doc: (id) => ({ collection: (sub) => ({ where: () => ({ get: async () => { consultas.push(`${n}/${id}/${sub}`); return { docs: [] } } }) }) }),
    }),
    getAll: async (...refs) => {
      if (falla) throw new Error('sin red')
      pedidos.push(...refs.map((r) => r.ruta))
      return refs.map((r) => {
        const sub = r.ruta.split('/')[2]
        const filas = r.ruta.endsWith('/10') ? (sub === 'horas' ? fx.filasPiezas : fx.filasP0) : null
        return { exists: filas !== null, data: () => ({ filas }) }
      })
    },
  }
}
const live = { scheduledStart: '2026-12-05T10:00:00.000Z', plannedEnd: '2026-12-05T10:30:00.000Z', scheduledEnd: '2026-12-05T10:25:00.000Z', shiftClosed: false }
const ref = { plantSlug: 'chonchi', plantLineId: 'chonchi-eviscerado', shiftDocId: '2026-12-05_Turno 2' }

test('ventana: inicio programado y fin planificado; cerrado usa el fin real; sin fin válido, 13 h', () => {
  assert.deepEqual(G.ventanaDeLive(live), { startMs: Date.parse('2026-12-05T10:00:00Z'), endMs: Date.parse('2026-12-05T10:30:00Z') })
  const cerrado = { ...live, shiftClosed: true, effectiveEnd: '2026-12-05T10:20:00.000Z' }
  assert.equal(G.ventanaDeLive(cerrado).endMs, Date.parse('2026-12-05T10:20:00Z'))
  const sinFin = { scheduledStart: live.scheduledStart }
  assert.equal(G.ventanaDeLive(sinFin).endMs, Date.parse('2026-12-05T23:00:00Z'))
  assert.equal(G.ventanaDeLive({}), null)
})

test('horas: un documento por hora del turno, con el cruce de medianoche, y con tope', () => {
  const h = G.horasDeVentana(Date.parse('2026-12-05T22:30:00Z'), Date.parse('2026-12-06T01:10:00Z'))
  assert.deepEqual(h.map((x) => `${x.fecha}/${x.hh}`), ['2026-12-05/22', '2026-12-05/23', '2026-12-06/00', '2026-12-06/01'])
  assert.equal(G.horasDeVentana(0, 1e12).length, 24)
})

test('solo Eviscerado Chonchi tiene lector; un link viejo sin línea de Chonchi cuenta como Eviscerado', () => {
  assert.equal(G.lineaDelEspejo('chonchi', 'chonchi-eviscerado'), 'chonchi')
  assert.equal(G.lineaDelEspejo('chonchi', undefined), 'chonchi')
  assert.equal(G.lineaDelEspejo('yal', 'yal-eviscerado'), null)
  assert.equal(G.lineaDelEspejo('filete', 'chonchi-filete'), null)
  assert.equal(G.lineaDelEspejo('chonchi', 'chonchi-empaque'), null)
})

test('conGrader publica solo totales y lee únicamente las horas del turno (1 + 1 documentos)', async () => {
  const db = dbFalso()
  const out = await G.conGrader(db, ref, live)
  assert.ok(!('gates' in out.grader), 'gates solo va en vivo/grader')
  assert.equal(out.grader.v, 2)
  assert.equal(out.grader.min.n.reduce((a, b) => a + b, 0), out.grader.piezas, 'el detalle por minuto suma el total')
  assert.equal(out.grader.g0, fx.independiente.g0)
  assert.equal(out.grader.piezasSalida, fx.independiente.salida)
  assert.equal(out.grader.mantencionPz, fx.independiente.motivosP0['No leído por fotocélula'])
  assert.deepEqual(db.pedidos, ['graderEspejo/chonchi__2026-12-05/horas/10', 'graderEspejo/chonchi__2026-12-05/p0/10'])
  assert.equal(db.consultas.length, 0, 'turno en curso: no hay Excel que buscar')
  assert.equal(JSON.stringify(out).includes('undefined'), false)
  assert.equal(out.scheduledStart, live.scheduledStart, 'el resto del live no se toca')
})

test('turno cerrado: además busca la Puerta 0 del Excel con el mismo id que la pestaña', async () => {
  const db = dbFalso()
  await G.conGrader(db, ref, { ...live, shiftClosed: true, effectiveEnd: live.plannedEnd })
  assert.deepEqual(db.consultas, ['graderDailySummaries/2026-12-05__Turno 2/meta'])
})

test('sin lector o sin piezas: grader null (con merge una clave omitida dejaba la del turno anterior) y el resto igual', async () => {
  const sinLinea = await G.conGrader(dbFalso(), { ...ref, plantSlug: 'yal', plantLineId: 'yal-eviscerado' }, live)
  assert.equal(sinLinea.grader, null)
  const sinPiezas = await G.conGrader(dbFalso(), ref, { ...live, scheduledStart: '2026-12-05T18:00:00.000Z', plannedEnd: '2026-12-05T19:00:00.000Z' })
  assert.equal(sinPiezas.grader, null)
  assert.equal(sinPiezas.scheduledStart, '2026-12-05T18:00:00.000Z')
  /* Un live que venía con el grader del turno anterior lo pierde. */
  const viejo = await G.conGrader(dbFalso(), ref, { ...live, scheduledStart: '2026-12-05T18:00:00.000Z', plannedEnd: '2026-12-05T19:00:00.000Z', grader: { piezas: 18036 } })
  assert.equal(viejo.grader, null)
  assert.equal(await G.conGrader(dbFalso(), ref, null), null)
})

test('historial: agrega el Grader a los turnos que no lo traen, no relee los ya leídos y recalcula el más reciente', async () => {
  const h = (grader) => ({ shiftDocId: ref.shiftDocId, live: { ...live, ...(grader === undefined ? {} : { grader }) } })
  const out = await G.historialConGrader(dbFalso(), ref, [h(null), h(undefined), h(null), h({ piezas: 5 })])
  assert.ok(!JSON.stringify(out).includes('"gates"'), 'gates solo va en vivo/grader')
  assert.ok(out[0].live.grader.piezas > 0, 'el más reciente se recalcula')
  assert.ok(out[1].live.grader.piezas > 0, 'sin la clave: se lee')
  assert.equal(out[2].live.grader, null)
  assert.equal(out[3].live.grader.piezas, 5)
  /* 10-12: un turno con p0Grader sin `hist` (publicado antes) se relee una vez para traer la tabla del historial; con `hist`, no. */
  const sinHist = await G.historialConGrader(dbFalso(), ref, [h(null), h({ piezas: 5, p0Grader: { pz: [1] } }), h({ piezas: 7, p0Grader: { pz: [1], hist: { g: [] } } })])
  assert.ok(sinHist[1].live.grader.p0Grader.hist, 'sin hist: se relee y trae la tabla')
  assert.equal(sinHist[2].live.grader.piezas, 7, 'con hist: no se relee')
  const db = dbFalso()
  const yal = [h(undefined)]
  assert.equal(await G.historialConGrader(db, { plantSlug: 'yal', plantLineId: 'yal-eviscerado' }, yal), yal)
  assert.equal(db.pedidos.length, 0)
  const falla = await G.historialConGrader(dbFalso({ falla: true }), ref, [h(undefined), h(undefined)])
  assert.equal('grader' in falla[1].live, false, 'con error queda sin la clave y se reintenta')
})

test('error de lectura: se omite la clave grader (el merge conserva la publicada) y el resto queda igual', async () => {
  const conFallo = await G.conGrader(dbFalso({ falla: true }), ref, live)
  assert.equal('grader' in conFallo, false)
  assert.deepEqual(conFallo, live)
  const conViejo = await G.conGrader(dbFalso({ falla: true }), ref, { ...live, grader: { piezas: 18036 } })
  assert.equal('grader' in conViejo, false)
})

// ── La cola del Grader (07-12): sigue contando unos 4 min después de que paran las Baader ──
const ms = (iso) => Date.parse(`${iso}Z`)
const fin = (x) => { const r = G.finGraderMs(x); return r == null ? null : new Date(r).toISOString().slice(0, 16) }
const noche = { inicioMs: ms('2026-12-03T21:15:00'), finRealMs: ms('2026-12-04T05:00:00'), finPrevistoMs: ms('2026-12-04T05:00:00'), cerrado: true, siguienteMs: ms('2026-12-04T07:15:00') }

test('cola, turno cerrado: 15 min tras la última pieza de las Baader; si pararon antes, no llega al previsto', () => {
  assert.equal(fin(noche), '2026-12-04T05:15')
  assert.equal(fin({ ...noche, finRealMs: ms('2026-12-04T04:40:00') }), '2026-12-04T04:55')
  assert.equal(fin({ ...noche, finRealMs: ms('2026-12-03T23:55:00') }), '2026-12-04T00:10', 'cruza la medianoche')
  assert.equal(fin({ ...noche, finRealMs: NaN }), '2026-12-04T05:00')
})

test('cola, turno en curso: al menos el fin previsto, y la hora extra lo corre', () => {
  const vivo = { ...noche, cerrado: false, siguienteMs: NaN }
  assert.equal(fin({ ...vivo, finRealMs: ms('2026-12-04T02:00:00') }), '2026-12-04T05:00')
  assert.equal(fin({ ...vivo, finRealMs: ms('2026-12-04T05:50:00') }), '2026-12-04T06:05')
  assert.equal(fin({ ...vivo, finPrevistoMs: NaN, finRealMs: NaN }), null)
  assert.equal(fin({ ...vivo, inicioMs: NaN }), null)
})

test('cola: nunca pasa del inicio del turno siguiente, aunque estén pegados o la hora extra lo alcance', () => {
  for (const real of ['2026-12-04T05:00:00', '2026-12-04T05:30:00']) {
    assert.equal(fin({ ...noche, finRealMs: ms(real), siguienteMs: ms('2026-12-04T05:05:00') }), '2026-12-04T05:05')
  }
})

test('turno siguiente: el primero con nombre que parte después; los Unscheduled y el propio no cuentan', () => {
  const t = (id, iso) => ({ id, data: { scheduledStart: { toDate: () => new Date(`${iso}Z`) } } })
  const idx = [t('b_Turno 2', '2026-12-04T07:15:00'), t('c_Turno 1', '2026-12-04T21:15:00'), t('a_Turno 1', '2026-12-03T21:15:00'), t('x_Unscheduled', '2026-12-04T06:00:00'), { id: 'sin', data: {} }]
  assert.equal(G.inicioSiguiente(idx, noche.inicioMs), ms('2026-12-04T07:15:00'))
  assert.ok(Number.isNaN(G.inicioSiguiente(idx, ms('2026-12-04T21:15:00'))))
  assert.ok(Number.isNaN(G.inicioSiguiente(undefined, 0)))
})

test('ventana: manda finGrader; un turno publicado sin él conserva su regla', () => {
  const cerrado = { ...live, shiftClosed: true, effectiveEnd: '2026-12-05T10:20:00.000Z' }
  assert.equal(G.ventanaDeLive({ ...cerrado, finGrader: '2026-12-05T10:35:00.000Z' }).endMs, ms('2026-12-05T10:35:00'))
  assert.equal(G.ventanaDeLive({ ...cerrado, finGrader: null }).endMs, ms('2026-12-05T10:20:00'))
})

test('una pieza cuenta en un solo turno y ninguna se pierde: dos turnos pegados suman lo mismo que el tramo completo', async () => {
  const conFin = (ini, finGrader) => G.conGrader(dbFalso(), ref, { ...live, shiftClosed: true, scheduledStart: ini, effectiveEnd: '2026-12-05T10:08:00.000Z', finGrader })
  const tope = '2026-12-05T10:10:00.000Z'
  const a = (await conFin('2026-12-05T10:00:00.000Z', tope)).grader
  const b = (await conFin(tope, '2026-12-05T11:00:00.000Z')).grader
  const todo = (await conFin('2026-12-05T10:00:00.000Z', '2026-12-05T11:00:00.000Z')).grader
  assert.ok(todo.piezas > 0)
  assert.equal((a?.piezas ?? 0) + (b?.piezas ?? 0), todo.piezas)
})

test('hora extra en vivo: la lectura publica las piezas de después del fin previsto', async () => {
  const sin = await G.conGrader(dbFalso(), ref, { ...live, plannedEnd: '2026-12-05T10:01:00.000Z' })
  const con = await G.conGrader(dbFalso(), ref, { ...live, plannedEnd: '2026-12-05T10:01:00.000Z', finGrader: '2026-12-05T10:30:00.000Z' })
  assert.ok(con.grader.piezas > (sin.grader?.piezas ?? 0))
})
