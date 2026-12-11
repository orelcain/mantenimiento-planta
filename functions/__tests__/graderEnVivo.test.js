/** Lectura en vivo automática de la ingesta y publicación del Grader tras cada lectura (07-12). */
const { test } = require('node:test')
const assert = require('node:assert')
const E = require('../espejoGrader')
const G = require('../graderPublico')
const fx = require('./fixtures/grader-publico-0512.json')

const WALL = Date.parse('2026-12-07T02:00:00Z')
const AHORA = Date.parse('2026-12-07T05:00:00Z')
const H = 3_600_000
const pieza = (extra = {}, previo = { vivoAuto: { ventanaMs: AHORA - H } }) => E.vivoAutomatico({
  informe: 'pieza', estado: { ultima: '2026-12-07 01:59:53', parcial: false, error: '', huecos: '', recarga: '', ...extra }, previo, ahoraMs: AHORA, ahoraWallMs: WALL,
})

test('produciendo: en vivo; sin ventana guardada también', () => {
  assert.deepEqual(pieza(), { vivo: true, ventanaMs: AHORA - H })
  assert.deepEqual(pieza({}, null), { vivo: true, ventanaMs: AHORA })
})
test('línea detenida o sin última pieza: sin vivo, y cuenta como ventana de huecos', () => {
  assert.deepEqual(pieza({ ultima: '2026-12-07 01:40:00' }), { vivo: false, ventanaMs: AHORA })
  assert.equal(pieza({ ultima: '' }).vivo, false)
  assert.equal(pieza({ ultima: '2026-12-08 01:40:00' }).vivo, false)
})
test('huecos: cada 2 h una respuesta sin vivo; rellenando, hasta 15 min', () => {
  assert.deepEqual(pieza({}, { vivoAuto: { ventanaMs: AHORA - 2 * H } }), { vivo: false, ventanaMs: AHORA })
  assert.equal(pieza({ huecos: 'rellenando 10/50 1h' }, { vivoAuto: { ventanaMs: AHORA - 5 * 60_000 } }).vivo, false)
  assert.equal(pieza({ huecos: 'rellenando 10/50 1h' }, { vivoAuto: { ventanaMs: AHORA - 16 * 60_000 } }).vivo, true)
  assert.equal(pieza({ parcial: true }, { vivoAuto: { ventanaMs: AHORA - 3 * H } }).vivo, true)
})
test('Puerta 0 usa la última pieza guardada y no abre la ventana', () => {
  const p0 = (ultima) => E.vivoAutomatico({ informe: 'p0', estado: {}, previo: { estado: { ultima }, vivoAuto: { ventanaMs: AHORA - 3 * H } }, ahoraMs: AHORA, ahoraWallMs: WALL })
  assert.deepEqual(p0('2026-12-07 01:59:00'), { vivo: true, ventanaMs: AHORA - 3 * H })
  assert.equal(p0('2026-12-07 01:00:00').vivo, false)
})
test('recarga de historia: sin vivo; terminada, sí', () => {
  assert.equal(pieza({ recarga: 'leyendo 1/2 3' }).vivo, false)
  assert.equal(pieza({ recarga: 'terminada 300' }).vivo, true)
})
test('la respuesta: el pedido a mano manda sobre el automático', () => {
  const manual = { vivoHasta: 'x', vivoSeg: 30 }
  assert.equal(E.respuestaVivo(manual, { vivo: false }, AHORA), manual)
  assert.equal(E.respuestaVivo(null, { vivo: true }, AHORA).vivoSeg, E.VIVO_AUTO_SEG)
  assert.equal(E.respuestaVivo(null, { vivo: false }, AHORA), null)
  assert.equal(E.respuestaVivo(null, null, AHORA), null)
})

const ts = (n) => ({ toMillis: () => n })
function dbVivo(monitores) {
  const escritos = []
  const pedidos = []
  return {
    escritos, pedidos,
    doc: (ruta) => ({
      ruta,
      set: async (datos, op) => { escritos.push({ ruta, datos, op }) },
      get: async () => { const e = [...escritos].reverse().find((x) => x.ruta === ruta); return { exists: Boolean(e), data: () => e?.datos } },
    }),
    collection: (nombre) => {
      // `graderDailySummaries/{id}/meta`: sin Excel de Puerta 0 (turno cerrado).
      const vacia = { where: () => vacia, get: async () => ({ docs: [] }) }
      if (nombre === 'graderDailySummaries') return { doc: () => ({ collection: () => vacia }) }
      const q = { where: () => q, select: () => q, get: async () => ({ docs: monitores.map((m, i) => ({ id: `t${i}`, data: () => m })) }) }
      return q
    },
    getAll: async (...refs) => {
      pedidos.push(...refs.map((r) => r.ruta))
      return refs.map((r) => ({ exists: r.ruta.endsWith('/10'), data: () => ({ filas: r.ruta.includes('/horas/') ? fx.filasPiezas : fx.filasP0 }) }))
    },
  }
}
const FECHA = fx.filasPiezas[0].split('\t')[0]
const monitor = (x = {}) => ({ plantSlug: 'chonchi', plantLineId: 'chonchi-eviscerado', expiresAt: '2099-01-01', shiftDocId: `${FECHA}_Turno 2`, live: { scheduledStart: `${FECHA}T07:15:00.000Z`, scheduledEnd: `${FECHA}T15:00:00.000Z`, shiftClosed: false }, ...x })
const antes = { ultimoLatido: ts(1) }
const despues = { linea: 'chonchi', ultimoLatido: ts(2), leidoEn: 'L', estado: { leidas: 5, error: '' } }
const op = (cache = new Map()) => ({ ahoraWallMs: Date.parse(`${FECHA}T14:30:00Z`), sello: 'S', cache })

test('publica el resumen sellado con el turno, una cuenta para dos monitores', async () => {
  const db = dbVivo([monitor(), monitor()])
  assert.equal(await G.publicarGraderVivo(db, antes, despues, op()), 2)
  assert.equal(db.escritos[0].ruta, 'publicShiftMonitors/t0/vivo/grader')
  assert.equal(db.escritos[0].datos.graderTurno, `${FECHA}_Turno 2`)
  assert.ok(db.escritos[0].datos.grader.piezas > 0)
  assert.equal(db.pedidos.length, 16)
  // «Gates y P0» (07-12): viaja solo acá.
  assert.equal(db.escritos[0].datos.grader.gates.g.length, 13)
  assert.match(db.escritos[0].datos.grader.gates.pz.s, /^(?:[0-9a-z]{2}(?:[1-9abc]|[A-L]|0[0-9a-z]))+$/)
})
test('la segunda lectura solo baja la hora en curso y la anterior', async () => {
  const cache = new Map()
  const db = dbVivo([monitor()])
  await G.publicarGraderVivo(db, antes, despues, op(cache))
  const uno = db.escritos[0].datos.grader
  db.pedidos.length = 0
  await G.publicarGraderVivo(db, antes, despues, op(cache))
  assert.deepEqual(db.pedidos.map((r) => r.slice(-2)).sort(), ['13', '13', '14', '14'])
  assert.deepEqual(db.escritos[1].datos.grader, uno)
})
test('poniéndose al día relee el turno entero y no deja horas a medias en memoria', async () => {
  const con = (estado) => ({ ...despues, ultimoLatido: ts(1), estado: { ...despues.estado, ...estado } })
  const casos = [
    [antes, { parcial: true }], [con({ parcial: true }), {}], [con({ error: 'otro-informe' }), {}],
    [antes, { relectura: true }],
  ]
  for (const [previa, estado] of casos) {
    const cache = new Map()
    const db = dbVivo([monitor()])
    await G.publicarGraderVivo(db, antes, despues, op(cache))
    assert.ok(cache.size > 0)
    db.pedidos.length = 0
    await G.publicarGraderVivo(db, previa, { ...despues, estado: { ...despues.estado, ...estado } }, op(cache))
    assert.equal(db.pedidos.length, 16)
    assert.equal(cache.size, 0)
  }
})
test('sin piezas nuevas solo renueva la hora de lectura; sin latido, con error o vencido, nada', async () => {
  const db = dbVivo([monitor()])
  await G.publicarGraderVivo(db, antes, { ...despues, estado: { leidas: 0 } }, op())
  assert.deepEqual(db.escritos[0].op, { merge: true })
  assert.ok(!('grader' in db.escritos[0].datos))
  assert.equal(await G.publicarGraderVivo(db, antes, { ...despues, ultimoLatido: ts(1) }, op()), 0)
  assert.equal(await G.publicarGraderVivo(db, antes, { ...despues, estado: { error: 'sin-matrix' } }, op()), 0)
  assert.equal(await G.publicarGraderVivo(dbVivo([monitor({ expiresAt: '2020' })]), antes, despues, op()), 0)
  assert.equal(await G.publicarGraderVivo(dbVivo([monitor({ live: { shiftClosed: true } })]), antes, despues, op()), 0) // sin ventana: nada que publicar
})
const cerrado = () => monitor({ live: { ...monitor().live, shiftClosed: true, finGrader: `${FECHA}T16:15:00.000Z` } })
test('turno cerrado: publica lo que llegó después del cierre, una vez por cambio de total (09-12)', async () => {
  const db = dbVivo([cerrado()])
  assert.equal(await G.publicarGraderVivo(db, antes, despues, op()), 1)
  assert.equal(db.escritos[0].datos.graderTurno, `${FECHA}_Turno 2`)
  assert.equal(db.escritos[0].datos.grader.gates.g.length, 13)
  assert.equal(db.escritos[0].op, undefined)
  // Otra lectura con el mismo total no reescribe: entre turnos el lector lee cada ~50 s.
  assert.equal(await G.publicarGraderVivo(db, antes, { ...despues, ultimoLatido: ts(3) }, op()), 0)
  assert.equal(db.escritos.length, 1)
})
test('turno cerrado: sin piezas leídas no escribe nada, ni la hora de lectura', async () => {
  const db = dbVivo([cerrado()])
  assert.equal(await G.publicarGraderVivo(db, antes, { ...despues, estado: { leidas: 0 } }, op()), 0)
  assert.equal(db.escritos.length, 0)
})
