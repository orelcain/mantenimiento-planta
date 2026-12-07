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
