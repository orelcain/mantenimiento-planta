/**
 * Tests de `buildMonitorLive` (node:test nativo — correr con `node --test`).
 *
 * Este payload es lo ÚNICO que ve Control de Producción en el link público, y
 * se publica sin sesión: si un número sale mal acá, sale mal en la pantalla de
 * alguien que no tiene cómo contrastarlo contra la app.
 *
 * Invariantes que fijan estos tests:
 *   1. La cadencia se divide por la ventana REAL de producción, no por la del
 *      turno (en Filete el turno de Shoplogix es larguísimo y dividir por él
 *      daba pz/h absurdamente bajos).
 *   2. Un turno con la línea produciendo NUNCA se anuncia como cerrado: el
 *      `scheduledEnd` se deriva del último intervalo sincronizado, así que
 *      siempre queda unos minutos en el pasado (bug real visto el 10-ago-2026,
 *      turno vivo rotulado "Turno cerrado").
 *   3. La cadencia reciente mira los últimos 30 min y un 0 es un dato válido
 *      (la línea está parada AHORA), no un hueco.
 */

const { test } = require('node:test')
const assert = require('node:assert')

const { buildMonitorLive, currentStateOf, statusOf, inferShiftEndFromDuration } = require('../publicMonitor')

/** Ahora en wall-clock de planta, que es el reloj de los datos de turno. */
function nowWall() {
  const now = new Date()
  const offsetH = -Number(
    now.toLocaleString('en-US', { timeZone: 'America/Santiago', timeZoneName: 'shortOffset' })
      .split('GMT')[1],
  )
  return new Date(now.getTime() - offsetH * 3600 * 1000)
}

const iso = (d) => new Date(d)

/** Stub mínimo del Firestore Admin SDK: solo lo que usa buildMonitorLive. */
function fakeDb({ parent, machines }) {
  return {
    doc: () => ({
      get: async () => ({ exists: !!parent, data: () => parent }),
      collection: () => ({
        get: async () => ({
          empty: machines.length === 0,
          docs: machines.map((m, i) => ({ id: m.machineid || `m${i}`, data: () => m })),
        }),
      }),
    }),
  }
}

/** Genera `count` intervalos de 5 min desde `startMs` con `cycles` piezas. */
function intervals(startMs, count, cycles) {
  return Array.from({ length: count }, (_, i) => ({
    startAt: iso(startMs + i * 5 * 60_000),
    endAt: iso(startMs + (i + 1) * 5 * 60_000),
    cycles,
    expectedCycles: 100,
  }))
}

test('la cadencia se calcula sobre la ventana real de producción, no la del turno', async () => {
  // Turno "de 24 h" (el caso Filete) con 2 h de producción real a 60 pz cada
  // 5 min = 720 pz/h. Si el denominador fuera la ventana del turno darían 60.
  const start = Date.UTC(2026, 7, 8, 8, 0, 0)
  const live = await buildMonitorLive(
    fakeDb({
      parent: {
        scheduledStart: iso(Date.UTC(2026, 7, 8, 0, 0, 0)),
        scheduledEnd: iso(Date.UTC(2026, 7, 9, 0, 0, 0)),
        lastSyncAt: iso(Date.UTC(2026, 7, 8, 10, 0, 0)),
      },
      machines: [{
        machineid: 'b200',
        machineName: 'Linea 1',
        machineType: 'baader_200',
        totalCycles: 1440,
        expectedTotalCycles: 2400,
        shiftRuntime: 0.8,
        shiftRuntimeBreakdown: { uptimeSec: 5760, downtimeSec: 1440, breakSec: 0 },
        intervals: intervals(start, 24, 60),
        states: [],
      }],
    }),
    'filete', '2026-08-08_Turno Dia',
  )

  assert.equal(live.totalPieces, 1440)
  assert.equal(live.windowSource, 'effective')
  assert.equal(live.windowHours, 2)
  assert.equal(live.piecesPerHour, 720)
  assert.equal(live.piecesPerMinute, 12)
  // Últimos 6 tramos de 5 min = 30 min × 60 pz = 360 pz → 12 pz/min.
  assert.equal(live.recentMinutes, 30)
  assert.equal(live.recentPieces, 360)
  assert.equal(live.recentPiecesPerMinute, 12)
})

test('un turno con la línea produciendo no se anuncia como cerrado', async () => {
  // El escenario exacto del bug: `scheduledEnd` en el pasado inmediato (se
  // deriva del último intervalo sincronizado) con la máquina en uptime.
  const end = nowWall().getTime() - 4 * 60_000
  const start = end - 2 * 3600_000

  const live = await buildMonitorLive(
    fakeDb({
      parent: { scheduledStart: iso(start), scheduledEnd: iso(end), lastSyncAt: new Date() },
      machines: [{
        machineid: 'b200',
        machineName: 'Linea 1',
        machineType: 'baader_200',
        totalCycles: 500,
        shiftRuntime: 0.9,
        shiftRuntimeBreakdown: { uptimeSec: 6000, downtimeSec: 600, breakSec: 0 },
        intervals: intervals(start, 24, 21),
        states: [{ startAt: iso(end - 600_000), endAt: iso(end), durationSec: 600, type: 'uptime', name: 'Produciendo', reason: '', isCurrent: true }],
      }],
    }),
    'filete', 'hoy_Turno Dia',
  )

  assert.equal(live.status, 'produciendo')
  assert.equal(live.shiftClosed, false, 'una línea produciendo no puede estar en un turno "cerrado"')
})

test('un turno viejo y sin producción sí queda marcado como cerrado', async () => {
  const end = Date.UTC(2026, 0, 5, 17, 0, 0)
  const start = Date.UTC(2026, 0, 5, 9, 0, 0)

  const live = await buildMonitorLive(
    fakeDb({
      parent: { scheduledStart: iso(start), scheduledEnd: iso(end), lastSyncAt: iso(end) },
      machines: [{
        machineid: 'b200',
        machineName: 'Linea 1',
        machineType: 'baader_200',
        totalCycles: 300,
        shiftRuntime: 0.5,
        shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 3600, breakSec: 0 },
        intervals: intervals(start, 12, 25),
        states: [{ startAt: iso(end - 1800_000), endAt: iso(end), durationSec: 1800, type: 'downtime', name: 'Detencion', reason: 'LIMPIEZA', isCurrent: true }],
      }],
    }),
    'filete', '2026-01-05_Turno Dia',
  )

  assert.equal(live.shiftClosed, true)
  assert.equal(live.status, 'detenida')
  assert.equal(live.currentReason, 'LIMPIEZA')
  assert.deepEqual(live.topStops, [{ reason: 'LIMPIEZA', sec: 1800, count: 1 }])
})

test('la línea parada AHORA reporta 0 pz/min recientes (no un hueco)', async () => {
  const start = Date.UTC(2026, 7, 8, 8, 0, 0)
  const live = await buildMonitorLive(
    fakeDb({
      parent: { scheduledStart: iso(start), scheduledEnd: iso(start + 4 * 3600_000), lastSyncAt: iso(start) },
      machines: [{
        machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
        totalCycles: 600, shiftRuntime: 0.5,
        shiftRuntimeBreakdown: { uptimeSec: 1800, downtimeSec: 1800, breakSec: 0 },
        // 10 tramos produciendo y luego 6 tramos en cero (media hora parada).
        intervals: [...intervals(start, 10, 60), ...intervals(start + 50 * 60_000, 6, 0)],
        states: [],
      }],
    }),
    'filete', '2026-08-08_Turno Dia',
  )

  assert.equal(live.recentPieces, 0)
  assert.equal(live.recentPiecesPerMinute, 0)
  assert.equal(live.totalPieces, 600, 'el acumulado del turno no se ve afectado por la pausa')
})

test('sin máquinas sincronizadas devuelve null (no un turno vacío)', async () => {
  const live = await buildMonitorLive(fakeDb({ parent: {}, machines: [] }), 'filete', 'x_Turno Dia')
  assert.equal(live, null)
})

test('currentStateOf prefiere isCurrent y cae al último por tiempo', () => {
  const a = { startAt: iso(1000), name: 'A', type: 'uptime' }
  const b = { startAt: iso(2000), name: 'B', type: 'downtime', isCurrent: true }
  const c = { startAt: iso(3000), name: 'C', type: 'downtime' }

  assert.equal(currentStateOf([a, b, c]).name, 'B')
  assert.equal(currentStateOf([a, c]).name, 'C', 'sin isCurrent gana el más reciente')
  assert.equal(currentStateOf([]), null)
  assert.equal(statusOf(null), 'sin-datos')
  assert.equal(statusOf(a), 'produciendo')
  assert.equal(statusOf(c), 'detenida')
})

// ─────────────────────────────────────────────────────────────────────────────
// Modo `line`: el link que NO hay que regenerar cada día.
//
// Lo que se juega acá es que el QR pegado en la pared apunte siempre al turno
// correcto. Los dos modos de equivocarse son simétricos y ambos rompen la
// confianza en la pantalla: quedarse pegado en el turno de ayer, o saltar a un
// turno viejo porque el re-sync móvil reescribió su doc padre.
// ─────────────────────────────────────────────────────────────────────────────

const { resolveCurrentShiftDocId, buildMonitorPatch } = require('../publicMonitor')

/** db falso con varios docs padre de turno, direccionables por id. */
function fakeShiftsDb(parents, machinesByShift = {}) {
  const ids = Object.keys(parents)
  const machinesDocs = (id) => {
    const ms = machinesByShift[id] || []
    return { empty: ms.length === 0, docs: ms.map((m, i) => ({ id: m.machineid || `m${i}`, data: () => m })), forEach(f) { this.docs.forEach(f) } }
  }
  return {
    collection: (path) => {
      // `.../shifts/{id}/machines` — lo usa el rescate de piezas fuera de turno.
      const mm = /\/shifts\/(.+)\/machines$/.exec(path)
      if (mm) return { get: async () => machinesDocs(mm[1]) }
      return {
        listDocuments: async () => ids.map(id => ({ id, path: `${path}/${id}` })),
        limit: () => ({ get: async () => ({ empty: ids.length === 0 }) }),
      }
    },
    getAll: async (...refs) => refs.map(r => ({
      id: r.id,
      exists: true,
      data: () => parents[r.id],
    })),
    doc: (path) => {
      const id = path.split('/shifts/')[1]
      return {
        get: async () => ({ exists: !!parents[id], data: () => parents[id] }),
        collection: () => ({ get: async () => machinesDocs(id) }),
      }
    },
  }
}

const hoy = (h, m = 0) => {
  const w = nowWall()
  return new Date(Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate(), h, m))
}
const dk = (d) => d.toISOString().slice(0, 10)

/*
 * Reloj de planta FIJO (wall-clock-as-UTC). `resolveCurrentShiftDocId` recibe
 * el ahora por parámetro, así que estos escenarios no tienen por qué depender
 * de la hora a la que corre el test. Armados con `nowWall()` fallaban de
 * madrugada: a las 00:xx el turno «viejo» y el vigente arrancaban los dos a las
 * 00:00 y empataban; a las 03:xx pasaba lo mismo con el guard `hora < 3`.
 */
const enPlanta = (dia, h, m = 0) => new Date(Date.UTC(2026, 8, dia, h, m))

test('modo línea: elige el turno cuya ventana contiene el reloj de planta', async () => {
  const w = enPlanta(15, 12, 20)
  // Turno "vigente" = arrancó a las 11:00 y sigue; el de madrugada terminó hace
  // horas, y el corto arrancó DESPUÉS pero ya cerró (fuera de la gracia de 30
  // min): si ganara «el último que empezó», saldría ese.
  const vigenteId = '2026-09-15_Turno Dia'
  const viejoId = '2026-09-15_Turno Madrugada'
  const cortoId = '2026-09-15_Turno Corto'

  const db = fakeShiftsDb({
    [viejoId]:   { shiftId: 'Turno Madrugada', scheduledStart: enPlanta(15, 4), scheduledEnd: enPlanta(15, 6), machines: [{ totalCycles: 900 }] },
    [vigenteId]: { shiftId: 'Turno Dia',       scheduledStart: enPlanta(15, 11), scheduledEnd: enPlanta(15, 13, 20), machines: [{ totalCycles: 500 }] },
    [cortoId]:   { shiftId: 'Turno Corto',     scheduledStart: enPlanta(15, 11, 15), scheduledEnd: enPlanta(15, 11, 30), machines: [{ totalCycles: 120 }] },
  })

  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), vigenteId)
})

test('modo línea: pasada la medianoche sigue al turno noche que arrancó AYER', async () => {
  // La hora a la que el test de arriba fallaba cuando dependía del reloj real:
  // acá se prueba el código en ese mismo minuto, con el caso de planta.
  const w = enPlanta(15, 0, 20)
  const nocheAyer = '2026-09-14_Turno Noche'

  const db = fakeShiftsDb({
    '2026-09-14_Turno Dia': { shiftId: 'Turno Dia',   scheduledStart: enPlanta(14, 8),     scheduledEnd: enPlanta(14, 16), machines: [{ totalCycles: 3000 }] },
    [nocheAyer]:            { shiftId: 'Turno Noche', scheduledStart: enPlanta(14, 21, 30), scheduledEnd: enPlanta(15, 5), machines: [{ totalCycles: 1200 }] },
    '2026-09-15_Turno Dia': { shiftId: 'Turno Dia',   scheduledStart: enPlanta(15, 8),     scheduledEnd: enPlanta(15, 16), machines: [{ totalCycles: 0 }] },
  })

  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), nocheAyer)
})

test('modo línea: entre turnos cae al último que ya empezó, no a una pantalla vacía', async () => {
  const w = enPlanta(15, 12, 20)

  const tempranoId = '2026-09-15_Turno A'
  const anteriorId = '2026-09-15_Turno B'

  const db = fakeShiftsDb({
    [tempranoId]: { shiftId: 'Turno A', scheduledStart: enPlanta(15, 0), scheduledEnd: enPlanta(15, 1), machines: [{ totalCycles: 100 }] },
    [anteriorId]: { shiftId: 'Turno B', scheduledStart: enPlanta(15, 9), scheduledEnd: enPlanta(15, 10), machines: [{ totalCycles: 800 }] },
  })

  // Ninguno contiene el ahora (el más reciente terminó hace ~2 h, fuera de la
  // gracia de 30 min) → gana el que arrancó más tarde.
  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), anteriorId)
})

test('modo línea: un turno FUTURO todavía no es el vigente', async () => {
  const w = nowWall()
  const hora = w.getUTCHours()
  if (hora > 20) return

  const actualId = `${dk(w)}_Turno Dia`
  const futuroId = `${dk(w)}_Turno Noche`

  const db = fakeShiftsDb({
    [actualId]: { shiftId: 'Turno Dia',   scheduledStart: hoy(Math.max(0, hora - 1)), scheduledEnd: new Date(w.getTime() + 30 * 60_000), machines: [{ totalCycles: 400 }] },
    [futuroId]: { shiftId: 'Turno Noche', scheduledStart: new Date(w.getTime() + 3 * 3600_000), scheduledEnd: new Date(w.getTime() + 11 * 3600_000), machines: [] },
  })

  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), actualId)
})

test('modo línea: Unscheduled con ruido no se disfraza de turno', async () => {
  const w = nowWall()
  const hora = w.getUTCHours()
  const realId = `${dk(w)}_Turno Dia`
  const ruidoId = `${dk(w)}_Unscheduled`

  const db = fakeShiftsDb({
    [realId]:  { shiftId: 'Turno Dia',   scheduledStart: hoy(Math.max(0, hora - 2)), scheduledEnd: new Date(w.getTime() + 60 * 60_000), machines: [{ totalCycles: 3000 }] },
    // Arranca DESPUÉS que el real: sin el filtro de ruido ganaría por ser el más reciente.
    [ruidoId]: { shiftId: 'Unscheduled', scheduledStart: hoy(Math.max(0, hora - 1)), scheduledEnd: new Date(w.getTime() + 60 * 60_000), machines: [{ totalCycles: 12 }] },
  })

  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), realId)
})

test('modo línea: sin turnos de hoy ni de ayer devuelve null (no inventa uno viejo)', async () => {
  const db = fakeShiftsDb({
    '2026-01-05_Turno Dia': { shiftId: 'Turno Dia', scheduledStart: iso(Date.UTC(2026, 0, 5, 9)), scheduledEnd: iso(Date.UTC(2026, 0, 5, 17)), machines: [{ totalCycles: 3000 }] },
  })
  assert.equal(await resolveCurrentShiftDocId(db, 'filete', nowWall()), null)
})

test('el patch de un monitor de línea reapunta el turno; el de un turno fijo no se mueve', async () => {
  const w = nowWall()
  const hora = w.getUTCHours()
  const vigenteId = `${dk(w)}_Turno Dia`
  const viejoId = '2026-01-05_Turno Dia'

  const maquina = (cycles) => ({
    machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
    totalCycles: cycles, shiftRuntime: 0.8,
    shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 600, breakSec: 0 },
    intervals: intervals(hoy(Math.max(0, hora - 1)).getTime(), 6, 50),
    states: [],
  })

  const db = fakeShiftsDb(
    {
      [vigenteId]: { shiftId: 'Turno Dia', scheduledStart: hoy(Math.max(0, hora - 1)), scheduledEnd: new Date(w.getTime() + 3600_000), machines: [{ totalCycles: 300 }] },
      [viejoId]:   { shiftId: 'Turno Dia', scheduledStart: iso(Date.UTC(2026, 0, 5, 9)), scheduledEnd: iso(Date.UTC(2026, 0, 5, 17)), machines: [{ totalCycles: 3000 }] },
    },
    { [vigenteId]: [maquina(300)], [viejoId]: [maquina(3000)] },
  )

  // El monitor de línea guardaba el turno de enero: debe saltar al vigente.
  const linea = await buildMonitorPatch(db, { mode: 'line', plantSlug: 'filete', shiftDocId: viejoId })
  assert.equal(linea.shiftDocId, vigenteId)
  assert.equal(linea.dateKey, dk(w))
  assert.equal(linea.shiftId, 'Turno Dia')
  assert.equal(linea.live.totalPieces, 300)

  // El de turno fijo se queda donde está, aunque haya uno vigente.
  const fijo = await buildMonitorPatch(db, { mode: 'shift', plantSlug: 'filete', shiftDocId: viejoId })
  assert.equal(fijo.shiftDocId, undefined, 'un link de turno fijo no debe reapuntar')
  assert.equal(fijo.live.totalPieces, 3000)
})

// ─────────────────────────────────────────────────────────────────────────────
// `ensureLineMonitor`: el link que se manda por Telegram al arrancar el turno.
//
// La invariante que importa es que el TOKEN NO CAMBIE: el mensaje de Telegram
// de ayer y el QR impreso tienen que seguir abriendo la misma pantalla. Un
// "creo uno nuevo cada arranque" pasaría todos los tests de contenido y aun así
// rompería lo único que hace útil al link.
// ─────────────────────────────────────────────────────────────────────────────

const { ensureLineMonitor } = require('../publicMonitor')

/** db falso con la colección de monitores en memoria + los turnos del stub. */
function fakeMonitorsDb(monitors, shiftsDb = null) {
  const store = { ...monitors }
  return {
    collection: (name) => {
      if (name === 'publicShiftMonitors') {
        return {
          where: () => ({
            get: async () => ({
              docs: Object.entries(store).map(([id, data]) => ({
                id,
                data: () => data,
                ref: { set: async (patch) => { store[id] = { ...store[id], ...patch } } },
              })),
            }),
          }),
          doc: (id) => ({ set: async (d) => { store[id] = d } }),
        }
      }
      return shiftsDb ? shiftsDb.collection(name) : { listDocuments: async () => [] }
    },
    doc: (path) => (shiftsDb ? shiftsDb.doc(path) : { get: async () => ({ exists: false }) }),
    getAll: async (...refs) => (shiftsDb ? shiftsDb.getAll(...refs) : []),
    _store: store,
  }
}

const enDias = (n) => new Date(Date.now() + n * 86_400_000).toISOString()

test('ensureLineMonitor reusa el token vigente en vez de crear otro', async () => {
  const vence = enDias(20)
  const db = fakeMonitorsDb({
    'tok-viejo': { scope: 'line|filete', expiresAt: vence },
  })

  const res = await ensureLineMonitor(db, 'filete', { ttlDays: 30 })

  assert.equal(res.token, 'tok-viejo', 'el QR impreso tiene que seguir sirviendo')
  assert.equal(res.created, false)
  assert.equal(Object.keys(db._store).length, 1, 'no debe aparecer un token nuevo')
  assert.equal(db._store['tok-viejo'].expiresAt, vence, 'con vigencia de sobra no se reescribe')
})

test('ensureLineMonitor renueva la vigencia cuando queda poca, sin cambiar el token', async () => {
  const db = fakeMonitorsDb({
    'tok-porvencer': { scope: 'line|filete', expiresAt: enDias(2) },
  })

  const res = await ensureLineMonitor(db, 'filete', { ttlDays: 30 })

  assert.equal(res.token, 'tok-porvencer')
  assert.ok(db._store['tok-porvencer'].expiresAt > enDias(25), 'debió extenderse a ~30 días')
})

test('ensureLineMonitor ignora los vencidos y crea uno nuevo', async () => {
  const w = nowWall()
  const vigenteId = `${dk(w)}_Turno Dia`
  const shifts = fakeShiftsDb(
    { [vigenteId]: { shiftId: 'Turno Dia', scheduledStart: hoy(Math.max(0, w.getUTCHours() - 1)), scheduledEnd: new Date(w.getTime() + 3600_000), machines: [{ totalCycles: 10 }] } },
    { [vigenteId]: [{
      machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
      totalCycles: 10, shiftRuntime: 1,
      shiftRuntimeBreakdown: { uptimeSec: 600, downtimeSec: 0, breakSec: 0 },
      intervals: intervals(hoy(Math.max(0, w.getUTCHours() - 1)).getTime(), 2, 5),
      states: [],
    }] },
  )
  const db = fakeMonitorsDb({ 'tok-vencido': { scope: 'line|filete', expiresAt: enDias(-1) } }, shifts)

  const res = await ensureLineMonitor(db, 'filete', { ttlDays: 30, meta: { areaLabel: 'Filete' } })

  assert.equal(res.created, true)
  assert.notEqual(res.token, 'tok-vencido')
  const nuevo = db._store[res.token]
  assert.equal(nuevo.mode, 'line')
  assert.equal(nuevo.scope, 'line|filete')
  assert.equal(nuevo.shiftDocId, vigenteId, 'nace apuntando al turno vigente')
  assert.equal(nuevo.live.totalPieces, 10)
})

test('ensureLineMonitor se queda con el que vence más tarde si hay varios', async () => {
  const db = fakeMonitorsDb({
    'tok-a': { scope: 'line|filete', expiresAt: enDias(3) },
    'tok-b': { scope: 'line|filete', expiresAt: enDias(25) },
  })
  const res = await ensureLineMonitor(db, 'filete', { ttlDays: 30 })
  assert.equal(res.token, 'tok-b')
})

test('el brief de inicio lleva el link solo cuando hay uno', () => {
  const brief = require('../shoplogix/turnoBrief')
  const url = 'https://x/monitor/abc'

  const con = brief.componerBriefInicioTurno({ plantLabel: 'Filete', shiftId: 'Turno Dia', officialSchedule: null, currentJob: null, officialTargets: null, monitorUrl: url })
  assert.ok(con.includes(url))
  assert.ok(/sin login/i.test(con), 'hay que decir que el link es compartible')

  const sin = brief.componerBriefInicioTurno({ plantLabel: 'Filete', shiftId: 'Turno Dia', officialSchedule: null, currentJob: null, officialTargets: null })
  assert.ok(!sin.includes('monitor'), 'sin link no debe quedar una línea colgando')
  assert.ok(!/\n\n$/.test(sin), 'ni una línea en blanco al final')
})

// ─────────────────────────────────────────────────────────────────────────────
// Piezas producidas FUERA de la ventana del turno.
//
// Caso real que motivó esto (Filete, 10-ago-2026): Shoplogix cerró el turno a
// las 15:30 y la línea siguió procesando hasta las 16:27. Esas 617 piezas se
// fueron al bucket `Unscheduled` y el monitor mostraba 4.410 cuando la jornada
// habían sido 5.027. Para Control de Producción eso es producción que no
// aparece, y es exactamente lo que se comparte por el link.
// ─────────────────────────────────────────────────────────────────────────────

/** Máquina con intervals de 5 min desde `startMs`. */
const maq = (cycles, startMs, count, over = {}) => ({
  machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
  totalCycles: cycles,
  shiftRuntime: 0.8,
  shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 900, breakSec: 0 },
  intervals: intervals(startMs, count, cycles / count),
  states: [],
  ...over,
})

test('la producción de después del cierre del turno se suma y se desglosa', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'

  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 4410 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(Date.UTC(2026, 7, 10, 6, 0)), scheduledEnd: iso(Date.UTC(2026, 7, 10, 17, 0)), machines: [{ totalCycles: 617 }] },
    },
    {
      [turnoId]: [maq(4410, inicio, 90)],
      // Cola: 12 tramos de 5 min desde las 15:30, justo tras el cierre.
      [unschId]: [maq(600, fin, 12)],
    },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.shiftPieces, 4410, 'lo que Shoplogix metió en el turno')
  assert.equal(live.outsidePieces, 600, 'lo que la línea hizo después del cierre')
  assert.equal(live.totalPieces, 5010, 'el número grande es la jornada completa')
  assert.equal(live.outsideRanges.length, 1)
  assert.equal(live.outsideRanges[0].kind, 'despues')
  assert.equal(live.outsideRanges[0].pieces, 600)
})

test('un tramo de ruido fuera de turno NO se cuenta (higiene, prueba de línea)', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'

  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 4410 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(Date.UTC(2026, 7, 10, 6, 0)), scheduledEnd: iso(fin), machines: [{ totalCycles: 6 }] },
    },
    {
      [turnoId]: [maq(4410, inicio, 90)],
      // 6 piezas sueltas a las 06:10, hora y media antes del turno (el caso real).
      [unschId]: [maq(6, Date.UTC(2026, 7, 10, 6, 10), 3)],
    },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.outsidePieces, 0, '6 piezas antes del turno son ruido, no producción')
  assert.equal(live.totalPieces, 4410)
  assert.deepEqual(live.outsideRanges, [])
})

test('un arranque anticipado GRANDE sí se cuenta (no es una regla contra lo previo)', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'

  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 4410 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(Date.UTC(2026, 7, 10, 6, 0)), scheduledEnd: iso(fin), machines: [{ totalCycles: 300 }] },
    },
    {
      [turnoId]: [maq(4410, inicio, 90)],
      [unschId]: [maq(300, Date.UTC(2026, 7, 10, 7, 0), 6)],   // 07:00→07:30
    },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.outsidePieces, 300)
  assert.equal(live.outsideRanges[0].kind, 'antes')
})

test('lo que ya está dentro de la ventana del turno no se cuenta dos veces', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'

  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 4410 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 500 }] },
    },
    {
      [turnoId]: [maq(4410, inicio, 90)],
      // Intervals a las 10:00, DENTRO del turno: ya están contados.
      [unschId]: [maq(500, Date.UTC(2026, 7, 10, 10, 0), 10)],
    },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.outsidePieces, 0, 'doble conteo: el peor error posible acá')
  assert.equal(live.totalPieces, 4410)
})

test('un hueco largo sin producción no diluye la cadencia', async () => {
  const turnoId = '2026-08-10_Turno Dia'
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 18, 0)

  // 1 h produciendo, 4 h de nada, 1 h produciendo: 1.200 pz en 2 h de operación
  // = 600 pz/h. Si el denominador fuera de la primera a la última pieza (6 h),
  // saldrían 200 pz/h y la línea parecería tres veces más lenta de lo que fue.
  const db = fakeShiftsDb(
    { [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 1200 }] } },
    { [turnoId]: [{
      machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
      totalCycles: 1200, shiftRuntime: 0.5,
      shiftRuntimeBreakdown: { uptimeSec: 7200, downtimeSec: 0, breakSec: 0 },
      intervals: [
        ...intervals(inicio, 12, 50),
        ...intervals(Date.UTC(2026, 7, 10, 13, 0), 12, 50),
      ],
      states: [],
    }] },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.windowHours, 2, 'solo cuentan los tramos en que la línea corrió')
  assert.equal(live.piecesPerHour, 600)
})

test('los minutos que el turno YA tiene no se suman aunque Shoplogix los repita', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const cierre = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'

  // El caso real: el doc del turno guarda intervals MÁS ALLÁ de su propio
  // `scheduledEnd` (15:30 y 15:35), y Shoplogix repite esos mismos minutos en
  // `Unscheduled`. Filtrar solo por la ventana declarada los contaba dos veces.
  //
  // Desde #529 (13-08) «fuera del horario» lo decide la HORA del tramo y no el
  // doc del que vino: 15:30 y 15:35 ya pasaron el cierre, así que son hora
  // extra aunque estén en el doc del turno. Antes quedaban «dentro» y el chip
  // de hora extra no aparecía hasta que Shoplogix dejaba de escribirlos ahí.
  const delTurno = [...intervals(inicio, 88, 50), ...intervals(cierre, 2, 56)]
  const delUnsch = [...intervals(cierre, 2, 56), ...intervals(Date.UTC(2026, 7, 10, 15, 40), 10, 50)]

  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(cierre), machines: [{ totalCycles: 4512 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(Date.UTC(2026, 7, 10, 6, 0)), scheduledEnd: iso(Date.UTC(2026, 7, 10, 17, 0)), machines: [{ totalCycles: 612 }] },
    },
    {
      [turnoId]: [{ ...maq(4512, inicio, 88), intervals: delTurno }],
      [unschId]: [{ ...maq(612, cierre, 12), intervals: delUnsch }],
    },
  )

  const live = await buildMonitorLive(db, 'filete', turnoId)

  assert.equal(live.totalPieces, 5012, 'sin las 112 piezas repetidas')
  assert.equal(live.outsidePieces, 612, 'los 2 tramos pasado el cierre + los 10 que el turno NO tenía, cada uno UNA vez')
  assert.equal(live.shiftPieces, 4400, 'dentro del horario quedan solo los 88 tramos de 08:00 a 15:30')
  assert.equal(fmtHHMM(live.outsideRanges[0].from), '15:30', 'la hora extra se ve desde el primer minuto pasado el cierre')

  // Y la serie tampoco puede tener el minuto repetido.
  const claves = live.series.map(p => p.t)
  assert.equal(new Set(claves).size, claves.length, 'un mismo minuto no puede aparecer dos veces')
})

/** HH:MM en wall-clock, igual que la vista pública. */
function fmtHHMM(isoStr) {
  const d = new Date(isoStr)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

// ─────────────────────────────────────────────────────────────────────────────
// Historial de turnos: deslizar hacia atrás desde el mismo link.
// ─────────────────────────────────────────────────────────────────────────────

const { buildMonitorHistory } = require('../publicMonitor')

test('el historial va del turno más reciente al más viejo, por horario real', async () => {
  const w = nowWall()
  const d0 = dk(w)
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${d0}_Turno 2`

  const maquina = (c, startMs) => ({
    machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
    totalCycles: c, shiftRuntime: 0.8,
    shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 600, breakSec: 0 },
    intervals: intervals(startMs, 6, c / 6), states: [],
  })

  // Ojo con el orden: en Chonchi "Turno 1" arranca 21:30 y "Turno 2" a las
  // 09:00, así que ordenar por el id daría el orden cronológico al revés.
  const t1Ayer = `${d1}_Turno 1`   // 21:30 de ayer → el MÁS reciente de los previos
  const t2Ayer = `${d1}_Turno 2`   // 09:00 de ayer
  const hAyer = (h) => new Date(Date.UTC(Number(d1.slice(0, 4)), Number(d1.slice(5, 7)) - 1, Number(d1.slice(8, 10)), h))

  const db = fakeShiftsDb(
    {
      [actual]: { shiftId: 'Turno 2', scheduledStart: hoy(9), scheduledEnd: hoy(17), machines: [{ totalCycles: 3000 }] },
      [t2Ayer]: { shiftId: 'Turno 2', scheduledStart: hAyer(9), scheduledEnd: hAyer(17), machines: [{ totalCycles: 2000 }] },
      [t1Ayer]: { shiftId: 'Turno 1', scheduledStart: hAyer(21), scheduledEnd: hAyer(23), machines: [{ totalCycles: 2500 }] },
    },
    {
      [actual]: [maquina(3000, hoy(9).getTime())],
      [t2Ayer]: [maquina(2000, hAyer(9).getTime())],
      [t1Ayer]: [maquina(2500, hAyer(21).getTime())],
    },
  )

  const hist = await buildMonitorHistory(db, 'chonchi', actual, [])

  assert.equal(hist.length, 2)
  assert.equal(hist[0].shiftDocId, t1Ayer, 'el Turno 1 de las 21:30 es más reciente que el Turno 2 de las 09:00')
  assert.equal(hist[1].shiftDocId, t2Ayer)
  assert.equal(hist[0].live.totalPieces, 2500)
})

test('el historial descarta turnos sin proceso y el Unscheduled', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const vacio = `${d1}_Turno Dia`
  const unsch = `${d1}_Unscheduled`
  const hAyer = (h) => new Date(Date.UTC(Number(d1.slice(0, 4)), Number(d1.slice(5, 7)) - 1, Number(d1.slice(8, 10)), h))

  const db = fakeShiftsDb(
    {
      [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
      [vacio]:  { shiftId: 'Turno Dia', scheduledStart: hAyer(8), scheduledEnd: hAyer(16), machines: [{ totalCycles: 12 }] },
      [unsch]:  { shiftId: 'Unscheduled', scheduledStart: hAyer(6), scheduledEnd: hAyer(23), machines: [{ totalCycles: 4000 }] },
    },
    {},
  )

  const hist = await buildMonitorHistory(db, 'filete', actual, [])
  assert.deepEqual(hist, [], '12 piezas no son un turno, y Unscheduled no es un turno')
})

test('el historial reusa lo ya publicado salvo el turno inmediatamente anterior', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const anteayer = `${d2}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const maquina = (c, startMs) => ({
    machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
    totalCycles: c, shiftRuntime: 0.8,
    shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 600, breakSec: 0 },
    intervals: intervals(startMs, 6, c / 6), states: [],
  })

  const db = fakeShiftsDb(
    {
      [actual]:    { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
      [ayer]:      { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
      [anteayer]:  { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 1000 }] },
    },
    {
      [ayer]:     [maquina(2000, hDe(d1, 8).getTime())],
      [anteayer]: [maquina(1000, hDe(d2, 8).getTime())],
    },
  )

  // El de anteayer viene cacheado con un valor imposible: si se reusa, sale tal
  // cual; si se recompusiera, saldría 1000. Desde #564 solo se reusa un live
  // medido con la rejilla vigente (`timeBreakdown.tbv === 2`).
  const prev = [
    { shiftDocId: ayer, dateKey: d1, shiftId: 'Turno Dia', live: { totalPieces: 999999, timeBreakdown: { tbv: 3 } } },
    { shiftDocId: anteayer, dateKey: d2, shiftId: 'Turno Dia', live: { totalPieces: 888888, timeBreakdown: { tbv: 3 } } },
  ]

  const hist = await buildMonitorHistory(db, 'filete', actual, prev)

  assert.equal(hist[0].live.totalPieces, 2000, 'el turno anterior se recompone: el re-sync móvil todavía lo toca')
  assert.equal(hist[1].live.totalPieces, 888888, 'los más viejos se reusan: ya no cambian')

  // …pero un live medido con la rejilla vieja (sin tbv, o con otra) se
  // recompone: reusarlo dejaba «Anterior» con el desglose recortado para
  // siempre y envenenaba la caché del pronóstico (#564).
  const prevViejo = [
    { shiftDocId: anteayer, dateKey: d2, shiftId: 'Turno Dia', live: { totalPieces: 888888 } },
  ]
  const histViejo = await buildMonitorHistory(db, 'filete', actual, prevViejo)
  assert.equal(histViejo[1].live.totalPieces, 1000, 'sin la rejilla vigente no se reusa')

  // 29-10 (#1359): un live con `mantencion` medida con la clasificación vieja (sin `clasif`) se rearma; si no, «Anterior»
  // seguía contando FALLA OPERACIONAL como falla de Mantención. Con la vigente se reusa.
  const conMant = (clasif) => [{ shiftDocId: anteayer, dateKey: d2, shiftId: 'Turno Dia', live: { totalPieces: 888888, timeBreakdown: { tbv: 3 }, mantencion: { porMaquina: [], ...(clasif ? { clasif } : {}) } } }]
  assert.equal((await buildMonitorHistory(db, 'filete', actual, conMant(null)))[1].live.totalPieces, 1000, 'clasificación vieja: se rearma')
  assert.equal((await buildMonitorHistory(db, 'filete', actual, conMant(2)))[1].live.totalPieces, 888888, 'clasificación vigente: se reusa')
})

test('Unscheduled NUNCA gana como turno vigente, ni con mucha producción', async () => {
  const w = nowWall()
  const hora = w.getUTCHours()
  const turnoId = `${dk(w)}_Turno Dia`
  const unschId = `${dk(w)}_Unscheduled`

  // El caso real del 10-ago: el Unscheduled arrancó ANTES y su ventana llega
  // más lejos, así que por horario ganaba — y mostraba 623 pz como si fueran el
  // turno, cuando el turno real llevaba 4.915 (y ya incluía esas 623).
  const db = fakeShiftsDb({
    [unschId]: { shiftId: 'Unscheduled', scheduledStart: hoy(Math.max(0, hora - 2)), scheduledEnd: new Date(w.getTime() + 3600_000), machines: [{ totalCycles: 623 }] },
    [turnoId]: { shiftId: 'Turno Dia', scheduledStart: hoy(Math.max(0, hora - 1)), scheduledEnd: hoy(Math.max(1, hora)), machines: [{ totalCycles: 4915 }] },
  })

  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), turnoId)
})

test('…salvo que la línea no tenga ningún turno con nombre (mejor eso que nada)', async () => {
  const w = nowWall()
  const unschId = `${dk(w)}_Unscheduled`
  const db = fakeShiftsDb({
    [unschId]: { shiftId: 'Unscheduled', scheduledStart: hoy(Math.max(0, w.getUTCHours() - 1)), scheduledEnd: new Date(w.getTime() + 3600_000), machines: [{ totalCycles: 900 }] },
  })
  assert.equal(await resolveCurrentShiftDocId(db, 'filete', w), unschId)
})

test('ensureLineMonitor refresca las etiquetas sin cambiar el token', async () => {
  const vence = enDias(20)
  const db = fakeMonitorsDb({
    'tok': { scope: 'line|filete', expiresAt: vence, areaLabel: 'Filete', machineKindLong: 'Baader 200 · Línea 1' },
  })

  // Quien genera desde la app manda las etiquetas de plantLines.ts, más
  // descriptivas que las que arma el backend.
  const res = await ensureLineMonitor(db, 'filete', {
    ttlDays: 30,
    meta: { machineKindLong: 'Baader 200 · Línea 1 de Filete', targetPieces: 5000 },
  })

  assert.equal(res.token, 'tok', 'el token no puede cambiar por un cambio de rótulo')
  assert.equal(db._store['tok'].machineKindLong, 'Baader 200 · Línea 1 de Filete')
  assert.equal(db._store['tok'].targetPieces, 5000)
  assert.equal(db._store['tok'].expiresAt, vence, 'con vigencia de sobra no se toca')
})


/* ─────────────────────────────────────────────────────────────────────────────
 * buildShiftStats — la estadística LIVIANA que habilita elegir la ventana
 * («últimos 5/10/30») y comparar el turno de día contra el de noche.
 * ────────────────────────────────────────────────────────────────────────── */
const { buildShiftStats } = require('../publicMonitor')

/** Una máquina con ciclos repartidos, como la usa el test del historial. */
const maquinaStats = (c, startMs) => ({
  machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
  totalCycles: c, shiftRuntime: 0.8,
  shiftRuntimeBreakdown: { uptimeSec: 3600 * 3, downtimeSec: 600, breakSec: 0 },
  // 30 tramos de 5 min = 150 min produciendo: bien por encima del mínimo.
  intervals: intervals(startMs, 30, c / 30), states: [],
})

test('shiftStats trae los DOS turnos, no solo el del monitor', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const noche = `${d1}_Turno Noche`
  const dia = `${d1}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))

  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [dia]:    { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [noche]:  { shiftId: 'Turno Noche', scheduledStart: hDe(d1, 20), scheduledEnd: hDe(d1, 23), machines: [{ totalCycles: 1500 }] },
  }, {
    [dia]:   [maquinaStats(2000, hDe(d1, 8).getTime())],
    [noche]: [maquinaStats(1500, hDe(d1, 20).getTime())],
  })

  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  const nombres = out.map(o => o.shiftId).sort()
  // ⚠ El forecastHistory filtra por MISMO nombre; este arreglo NO: sin los dos
  // turnos adentro no hay «día vs noche» que comparar.
  assert.ok(nombres.includes('Turno Noche'), 'el nocturno tiene que estar')
  assert.ok(nombres.includes('Turno Dia'), 'y el diurno también')
  assert.ok(!out.some(o => o.shiftDocId === actual), 'el turno vigente no se guarda: ya viaja en `live`')
})

test('⚠ shiftStats NO carga la curva: es lo que lo hace liviano', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]:   { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
  }, { [ayer]: [maquinaStats(2000, hDe(d1, 8).getTime())] })

  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  assert.ok(out.length > 0, 'sin entradas el test no probaría nada')
  for (const o of out) {
    assert.equal(o.curve, undefined, 'la curva vive en forecastHistory, no acá')
    assert.ok('recoverable' in o, 'las causas SÍ, que es lo que el Pareto necesita')
  }
})

test('shiftStats reusa lo cacheado y no reconstruye turnos viejos', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const anteayer = `${d2}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const db = fakeShiftsDb({
    [actual]:   { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]:     { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [anteayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 1000 }] },
  })

  // Valor imposible: si se reusa sale tal cual; si se recompone, saldría 1000.
  const prev = [{ shiftDocId: anteayer, dateKey: d2, shiftId: 'Turno Dia', total: 777777, windowMin: 480, tbv: 3 }]
  const out = await buildShiftStats(db, 'filete', actual, prev, [], [])
  const viejo = out.find(o => o.shiftDocId === anteayer)
  assert.equal(viejo?.total, 777777, 'un turno cerrado no cambia: se reusa')
})


test('shiftStats descarta las PRUEBAS, igual que el pronostico', async () => {
  /*
   * En Filete el 1-ago figura con 180 piezas en 16 minutos y el 28-jul con 42:
   * son pruebas, no turnos. Coladas en la muestra envenenan las tres piezas
   * que alimenta — un turno de 16 min con 5 de parada da 31% de recuperable y
   * arrastra la mediana, la banda y el ranking.
   */
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const bueno = `${d1}_Turno Dia`
  const prueba = `${d2}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))

  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [bueno]:  { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [prueba]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 180 }] },
  }, {
    [bueno]:  [maquinaStats(2000, hDe(d1, 8).getTime())],
    // 180 piezas en 3 tramos: la prueba del 1-ago, tal cual.
    [prueba]: [{
      machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
      totalCycles: 180, shiftRuntime: 0.8,
      shiftRuntimeBreakdown: { uptimeSec: 960, downtimeSec: 60, breakSec: 0 },
      intervals: intervals(hDe(d2, 8).getTime(), 3, 60), states: [],
    }],
  })

  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  assert.ok(out.some(o => o.shiftDocId === bueno), 'el turno de verdad entra')
  assert.ok(!out.some(o => o.shiftDocId === prueba), 'la prueba de 180 pz NO entra')
})


test('shiftStats es un documento Firestore VALIDO: sin undefined en ningun campo', async () => {
  /*
   * El bug que congelo el espejo 40 min el 16-08: `tieneCurva: undefined`.
   * Firestore rechaza undefined y el write del patch falla ENTERO — cada
   * refresco de cada monitor murio en silencio. Este test recorre el resumen
   * como lo recorre Firestore: ningun valor puede ser undefined.
   */
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]:   { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
  }, { [ayer]: [maquinaStats(2000, hDe(d1, 8).getTime())] })

  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  assert.ok(out.length > 0)
  const sinUndefined = (v, ruta) => {
    assert.notEqual(v, undefined, `undefined en ${ruta}: Firestore rechaza el write ENTERO`)
    if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) sinUndefined(x, `${ruta}.${k}`)
  }
  out.forEach((o, i) => sinUndefined(o, `shiftStats[${i}]`))
})


test('shiftStats descarta Unscheduled: no es un turno, es el cajon de fuera de horario', async () => {
  // Se colo en la primera corrida real (16-08): el Unscheduled del 13-08 tenia
  // 520 pz y pasaba el piso de piezas. Habria aparecido como "turno" propio en
  // el selector Dia/Noche.
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const bueno = `${d1}_Turno Dia`
  const cajon = `${d1}_Unscheduled`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [bueno]:  { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [cajon]:  { shiftId: 'Unscheduled', scheduledStart: hDe(d1, 16), scheduledEnd: hDe(d1, 20), machines: [{ totalCycles: 600 }] },
  }, {
    [bueno]: [maquinaStats(2000, hDe(d1, 8).getTime())],
    [cajon]: [maquinaStats(600, hDe(d1, 16).getTime())],
  })
  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  assert.ok(out.some(o => o.shiftDocId === bueno), 'el turno real entra')
  assert.ok(!out.some(o => o.shiftId === 'Unscheduled'), 'el cajon NO entra, ni con 600 pz')
})

/*
 * El cierre estimado por DURACIÓN. Es el único que sirve cuando el turno no
 * está definido en Shoplogix: su HORA de cierre cambia día a día (Filete
 * 17-08 cerraba 08:00, el 18-08 a las 05:00) pero su DURACIÓN no.
 */
test('inferShiftEndFromDuration: suma la duración mediana al arranque real', async () => {
  const turno = (id, iniIso, finIso, piezas) => ({
    id,
    exists: true,
    data: () => ({
      effectiveStart: new Date(iniIso),
      effectiveEnd: new Date(finIso),
      machines: [{ totalCycles: piezas }],
    }),
  })
  // 5 turnos de ~452 min, los mismos números reales de Filete.
  const docs = [
    turno('2026-08-10_Turno Dia', '2026-08-10T07:55:00Z', '2026-08-10T15:30:00Z', 4410),
    turno('2026-08-11_Turno Dia', '2026-08-11T08:00:00Z', '2026-08-11T15:30:00Z', 3275),
    turno('2026-08-12_Turno Dia', '2026-08-12T07:48:00Z', '2026-08-12T15:30:00Z', 4278),
    turno('2026-08-13_Turno Dia', '2026-08-13T07:50:00Z', '2026-08-13T15:29:00Z', 4294),
    turno('2026-08-14_Turno Dia', '2026-08-14T07:52:00Z', '2026-08-14T15:24:00Z', 3919),
  ]
  const db = {
    collection: () => ({ listDocuments: async () => docs.map((d) => ({ id: d.id })) }),
    getAll: async (...refs) => refs.map((r) => docs.find((d) => d.id === r.id)),
  }

  const r = await inferShiftEndFromDuration(db, 'filete', new Date('2026-08-17T00:20:00Z'), '2026-08-16_Unscheduled')
  assert.ok(r, 'debería estimar un cierre')
  assert.equal(r.duracionMin, 455)                       // mediana de 455/450/462/459/452
  // Arranque 00:20 + 7 h 35 → 07:55, la planta dice "hasta las 08:00 aprox".
  assert.equal(r.end.toISOString().slice(11, 16), '07:55')
  assert.equal(r.muestras, 5)
})

test('inferShiftEndFromDuration: sin muestras suficientes NO inventa un cierre', async () => {
  const docs = [{
    id: '2026-08-10_Turno Dia',
    exists: true,
    data: () => ({
      effectiveStart: new Date('2026-08-10T07:55:00Z'),
      effectiveEnd: new Date('2026-08-10T15:30:00Z'),
      machines: [{ totalCycles: 4410 }],
    }),
  }]
  const db = {
    collection: () => ({ listDocuments: async () => docs.map((d) => ({ id: d.id })) }),
    getAll: async (...refs) => refs.map((r) => docs.find((d) => d.id === r.id)),
  }
  const r = await inferShiftEndFromDuration(db, 'filete', new Date('2026-08-17T00:20:00Z'), 'x')
  assert.equal(r, null)
})

/* ─────────────────────────────────────────────────────────────────────────────
 * Control de costo Firestore (fuga de agosto 2026: 6-7M lecturas/día).
 * Tres mecanismos: el índice de turnos (una query en vez de N barridos), el
 * debounce del trigger (writes sin cambio real no refrescan) y la memoria de
 * turnos descartados (las pruebas de 180 pz no se reconstruyen por siempre).
 * ────────────────────────────────────────────────────────────────────────── */
const { parentSinCambioReal, buildShiftStats: buildShiftStatsCosto } = require('../publicMonitor')

test('debounce: un write que solo renueva lastSyncAt NO cuenta como cambio', () => {
  const base = {
    shiftId: 'Turno Dia',
    scheduledStart: new Date('2026-08-30T08:00:00Z'),
    machines: [{ machineid: 'b200', totalCycles: 4000 }],
    officialLive: { totalCycles: 4100, at: new Date('2026-08-30T14:00:00Z') },
    officialSyncedAt: new Date('2026-08-30T14:00:00Z'),
    lastSyncAt: new Date('2026-08-30T14:00:00Z'),
  }
  const soloSello = {
    ...base,
    lastSyncAt: new Date('2026-08-30T14:05:00Z'),
    officialSyncedAt: new Date('2026-08-30T14:05:00Z'),
    officialLive: { ...base.officialLive, at: new Date('2026-08-30T14:05:00Z') },
  }
  assert.equal(parentSinCambioReal(base, soloSello), true, 'solo cambió el sello del sync')

  const conPiezas = { ...soloSello, machines: [{ machineid: 'b200', totalCycles: 4100 }] }
  assert.equal(parentSinCambioReal(base, conPiezas), false, 'las piezas subieron: hay que refrescar')

  assert.equal(parentSinCambioReal(null, base), false, 'un doc nuevo siempre refresca')
  assert.equal(parentSinCambioReal(base, null), false, 'un borrado también')
})

test('debounce: los Timestamps de Firestore se comparan por valor, no por identidad', () => {
  const ts = (ms) => ({ toMillis: () => ms })
  const a = { scheduledStart: ts(1000), lastSyncAt: ts(5000) }
  const b = { scheduledStart: ts(1000), lastSyncAt: ts(9000) }
  assert.equal(parentSinCambioReal(a, b), true)
  const c = { scheduledStart: ts(2000), lastSyncAt: ts(9000) }
  assert.equal(parentSinCambioReal(a, c), false)
})

test('shiftStats recuerda los descartados y no vuelve a leer sus máquinas', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const bueno = `${d1}_Turno Dia`
  const prueba = `${d2}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))

  const parents = {
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [bueno]:  { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [prueba]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 180 }] },
  }
  const machinesByShift = {
    [bueno]:  [maquinaStats(2000, hDe(d1, 8).getTime())],
    [prueba]: [{
      machineid: 'b200', machineName: 'Linea 1', machineType: 'baader_200',
      totalCycles: 180, shiftRuntime: 0.8,
      shiftRuntimeBreakdown: { uptimeSec: 960, downtimeSec: 60, breakSec: 0 },
      intervals: intervals(hDe(d2, 8).getTime(), 3, 60), states: [],
    }],
  }
  const lecturasMaquinas = new Map()
  const conContador = (dbBase) => ({
    ...dbBase,
    doc: (path) => {
      const id = path.split('/shifts/')[1]
      const original = dbBase.doc(path)
      return {
        ...original,
        collection: (...args) => {
          lecturasMaquinas.set(id, (lecturasMaquinas.get(id) || 0) + 1)
          return original.collection(...args)
        },
      }
    },
  })
  const db = conContador(fakeShiftsDb(parents, machinesByShift))

  // Primera corrida: la prueba se construye, se descarta y queda anotada.
  const descartados = new Set()
  const out1 = await buildShiftStatsCosto(db, 'filete', actual, [], [], [], null, descartados)
  assert.ok(!out1.some(o => o.shiftDocId === prueba), 'la prueba no entra al arreglo')
  assert.ok(descartados.has(prueba), 'y queda anotada como descartada')

  // Segunda corrida, con la anotación: la prueba NI SIQUIERA se vuelve a leer.
  lecturasMaquinas.clear()
  const out2 = await buildShiftStatsCosto(db, 'filete', actual, out1, [], [], null, descartados)
  assert.equal(lecturasMaquinas.get(prueba) ?? 0, 0, 'cero lecturas de sus máquinas')
  assert.ok(out2.some(o => o.shiftDocId === bueno), 'el turno real sigue disponible')
})

test('el índice de turnos evita el barrido: con índice, resolver no toca listDocuments', async () => {
  const w = nowWall()
  const vigenteId = `${dk(w)}_Turno Dia`
  const index = {
    plantSlug: 'filete',
    desde: dk(new Date(w.getTime() - 45 * 86_400_000)),
    entries: [{
      id: vigenteId,
      data: {
        shiftId: 'Turno Dia',
        scheduledStart: new Date(w.getTime() - 60 * 60_000),
        scheduledEnd: new Date(w.getTime() + 60 * 60_000),
        machines: [{ totalCycles: 500 }],
      },
    }],
    byId: new Map(),
  }
  // Un db que revienta si alguien intenta el camino caro.
  const dbProhibido = {
    collection: () => { throw new Error('listDocuments NO debe llamarse con índice') },
    getAll: () => { throw new Error('getAll NO debe llamarse con índice') },
  }
  const r = await resolveCurrentShiftDocId(dbProhibido, 'filete', w, index)
  assert.equal(r, vigenteId)
})

// ─────────────────────────────────────────────────────────────────────────────
// El turno que marcó el sensor (Chonchi 26-sep-2026): un bloque sin turno con
// tamaño de turno entra al historial con sus horas reales y sin meta.
// ─────────────────────────────────────────────────────────────────────────────

const { bloquesDelSensor } = require('../publicMonitor')

test('un extraordinario sin configurar entra al historial como turno del sensor, sin meta', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno 2`
  const t2Ayer = `${d1}_Turno 2`
  const unsch = `${d1}_Unscheduled`
  const hAyer = (h, m = 0) => new Date(Date.UTC(Number(d1.slice(0, 4)), Number(d1.slice(5, 7)) - 1, Number(d1.slice(8, 10)), h, m))
  const maquina = (c, startMs, n) => ({
    machineid: 'ev1', machineName: 'Evisceradora 1', machineType: 'baader_142',
    totalCycles: c, shiftRuntime: 0.8,
    shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 600, breakSec: 0 },
    intervals: intervals(startMs, n, c / n), states: [],
  })
  // Turno 2 07:15→15:00 con 93 tramos; el Unscheduled trae el arranque anticipado
  // (06:00→07:00, cola del Turno 2) y el extraordinario 16:15→22:55 (con pausa 19:00→19:45).
  const extraordinario = [...intervals(hAyer(16, 15).getTime(), 33, 70), ...intervals(hAyer(19, 45).getTime(), 38, 70)]
  const db = fakeShiftsDb(
    {
      [actual]: { shiftId: 'Turno 2', scheduledStart: hoy(7, 15), scheduledEnd: hoy(15), machines: [{ totalCycles: 3000 }] },
      [t2Ayer]: { shiftId: 'Turno 2', scheduledStart: hAyer(7, 15), scheduledEnd: hAyer(15), machines: [{ totalCycles: 13215 }] },
      [unsch]:  { shiftId: 'Unscheduled', scheduledStart: hAyer(6), scheduledEnd: hAyer(23, 37), lastSyncAt: hAyer(23, 40), machines: [{ totalCycles: 5330 }] },
    },
    {
      [actual]: [maquina(3000, hoy(7, 15).getTime(), 6)],
      [t2Ayer]: [maquina(13215, hAyer(7, 15).getTime(), 93)],
      [unsch]:  [{ ...maquina(360, hAyer(6).getTime(), 12), intervals: [...intervals(hAyer(6).getTime(), 12, 30), ...extraordinario] }],
    },
  )

  const sinTurno = { prev: {}, next: {} }
  const hist = await buildMonitorHistory(db, 'chonchi', actual, [], null, sinTurno)

  assert.equal(hist.length, 2, 'el Turno 2 de ayer y el turno del sensor')
  const sensor = hist.find(h => h.extraordinario)
  assert.ok(sensor, 'el extraordinario está en el historial')
  assert.equal(sensor.shiftDocId, `${d1}_Unscheduled@16:15`)
  assert.equal(sensor.live.totalPieces, 71 * 70, 'todas sus piezas, ninguna del arranque anticipado')
  assert.equal(sensor.live.expectedPieces, 0, 'sin meta: Shoplogix no lo configuró')
  assert.equal(fmtHHMM(sensor.extraordinario.desde), '16:15')
  assert.equal(fmtHHMM(sensor.live.effectiveEnd), '22:55', 'las horas las marca el sensor')
  assert.equal(hist[0].shiftDocId, sensor.shiftDocId, 'es el más reciente: va primero')
  const t2 = hist.find(h => h.shiftDocId === t2Ayer)
  assert.equal(t2.live.totalPieces, 13215 + 360, 'el Turno 2 se queda solo con su arranque anticipado')
  assert.equal(sinTurno.next[unsch], hAyer(23, 40).toISOString(), 'queda el sello del Unscheduled revisado')

  // Segundo refresco con el mismo sello: se reusa sin volver a leer.
  const dbSinMaquinas = fakeShiftsDb(
    {
      [actual]: { shiftId: 'Turno 2', scheduledStart: hoy(7, 15), scheduledEnd: hoy(15), machines: [{ totalCycles: 3000 }] },
      [t2Ayer]: { shiftId: 'Turno 2', scheduledStart: hAyer(7, 15), scheduledEnd: hAyer(15), machines: [{ totalCycles: 13215 }] },
      [unsch]:  { shiftId: 'Unscheduled', scheduledStart: hAyer(6), scheduledEnd: hAyer(23, 37), lastSyncAt: hAyer(23, 40), machines: [{ totalCycles: 5330 }] },
    },
    { [t2Ayer]: [maquina(13215, hAyer(7, 15).getTime(), 93)] },
  )
  const otra = { prev: sinTurno.next, next: {} }
  const hist2 = await buildMonitorHistory(dbSinMaquinas, 'chonchi', actual, hist, null, otra)
  assert.ok(hist2.find(h => h.shiftDocId === sensor.shiftDocId), 'el turno del sensor sigue publicado sin releer su subcolección')

  // Sin historial previo el sello NO alcanza: se recompone (si no, el turno del
  // sensor se perdía al reconstruir el historial desde cero — 29-09, tras el re-sync).
  const hist2b = await buildMonitorHistory(db, 'chonchi', actual, [], null, { prev: sinTurno.next, next: {} })
  assert.ok(hist2b.find(h => h.extraordinario), 'el turno del sensor vuelve a salir aunque el sello ya estuviera')

  // Con un desglose de la vara vieja NO se reusa aunque el sello coincida: se recompone.
  const viejo = hist.map(h => h.extraordinario ? { ...h, live: { ...h.live, timeBreakdown: { ...h.live.timeBreakdown, tbv: 2 } } } : h)
  const hist3 = await buildMonitorHistory(db, 'chonchi', actual, viejo, null, { prev: sinTurno.next, next: {} })
  assert.equal(hist3.find(h => h.extraordinario).live.timeBreakdown.tbv, 3, 'recompuesto con la vara vigente')
})

test('bloquesDelSensor: una cola, ruido o un rato corto NO son un turno', () => {
  const D = (h, m = 0) => Date.UTC(2026, 8, 25, h, m)
  const turno2 = { start: new Date(D(7, 15)), end: new Date(D(15)) }
  const maq = (ivs) => [{ intervals: ivs, states: [] }]
  // Cola pegada al cierre (15:10→16:05): es del Turno 2.
  assert.deepEqual(bloquesDelSensor(maq(intervals(D(15, 10), 11, 60)), [turno2]), [])
  // 6 piezas sueltas: ruido.
  assert.deepEqual(bloquesDelSensor(maq(intervals(D(3), 1, 6)), [turno2]), [])
  // 50 min de madrugada con producción: corto, no es un turno.
  assert.deepEqual(bloquesDelSensor(maq(intervals(D(2), 10, 40)), [turno2]), [])
  // 16:15→22:55 con hueco de una hora antes: turno del sensor.
  const b = bloquesDelSensor(maq([...intervals(D(16, 15), 33, 70), ...intervals(D(19, 45), 38, 70)]), [turno2])
  assert.equal(b.length, 1)
  assert.equal(b[0].pieces, 71 * 70)
})

// ─────────────────────────────────────────────────────────────────────────────
// Arranque anticipado que cruza la medianoche (Chonchi, domingo 15-nov-2026).
//
// La línea partió 22:10, casi dos horas antes del «Turno 1 Lunes» de las 00:00.
// Shoplogix guardó esas piezas en el `Unscheduled` del DOMINGO y el monitor
// siguió mostrando el Turno 2 del sábado (4.261 pz, cerrado) con la línea
// andando: a las 22:55 iban 1.578 pz que el link no mostraba.
//
// Dos huecos distintos, los dos fijados acá:
//   1. Mientras el bloque corre y ningún turno con nombre lo reclama, es el
//      turno ACTUAL — no hay que esperar las 2 h de la vara de los cerrados.
//   2. Cuando arranca el turno del lunes, esas piezas son SU arranque: el
//      rescate tiene que mirar el `Unscheduled` de ayer, y sin contar dos veces
//      la cola del lunes, que Shoplogix repite en los dos documentos.
// ─────────────────────────────────────────────────────────────────────────────

test('bloquesDelSensor: un bloque EN CURSO que nadie reclama es turno sin esperar las 2 h', () => {
  const D = (d, h, m = 0) => Date.UTC(2026, 10, d, h, m)
  const turno2Sabado = { start: new Date(D(14, 7, 15)), end: new Date(D(14, 15)) }
  const maq1 = (ivs) => [{ intervals: ivs, states: [] }]
  // Los tramos reales del 15-nov: 22:10→22:55, 1.578 pz.
  const real = [61, 99, 216, 184, 180, 212, 184, 206, 198, 38]
    .map((c, i) => ({ startAt: new Date(D(15, 22, 10 + i * 5)), endAt: new Date(D(15, 22, 15 + i * 5)), cycles: c }))
  const ultimo = D(15, 23, 0)

  // Sin reloj (un doc ya cerrado) rige la vara de siempre: 50 min no es un turno.
  assert.deepEqual(bloquesDelSensor(maq1(real), [turno2Sabado]), [])

  // 23:02, dos minutos después del último tramo: está corriendo → es el actual.
  const b = bloquesDelSensor(maq1(real), [turno2Sabado], D(15, 23, 2))
  assert.equal(b.length, 1)
  assert.equal(b[0].pieces, 1578)
  assert.equal(b[0].start, D(15, 22, 10))

  // Se cortó hace más de 30 min sin llegar a 2 h: vuelve a salir, no inventa un turno.
  assert.deepEqual(bloquesDelSensor(maq1(real), [turno2Sabado], ultimo + 31 * 60_000), [])

  // Un rato suelto (293 pz) no entra ni corriendo: es una prueba, no un turno.
  const rato = real.slice(0, 3).map((iv, i) => ({ ...iv, cycles: [61, 99, 133][i] }))
  assert.deepEqual(bloquesDelSensor(maq1(rato), [turno2Sabado], D(15, 22, 27)), [])

  // La hora extra pegada a un turno con nombre sigue siendo de ESE turno, aunque esté corriendo.
  const horaExtra = intervals(D(14, 15), 8, 100)   // 15:00→15:40, 800 pz
  assert.deepEqual(bloquesDelSensor(maq1(horaExtra), [turno2Sabado], D(14, 15, 42)), [])

  // El reloj es el de PLANTA: con la hora UTC real (3 h adelante) el bloque parecería cortado.
  assert.deepEqual(bloquesDelSensor(maq1(real), [turno2Sabado], D(16, 2, 2)), [])
})

/** Evisceradora con los tramos dados (5 min c/u). */
const ev1 = (ivs) => ({
  machineid: 'ev1', machineName: 'Evisceradora 1', machineType: 'baader_142',
  totalCycles: ivs.reduce((a, iv) => a + iv.cycles, 0),
  shiftRuntime: 0.8,
  shiftRuntimeBreakdown: { uptimeSec: 3600, downtimeSec: 600, breakSec: 0 },
  intervals: ivs, states: [],
})

test('el arranque de antes de medianoche se le suma al turno que parte a las 00:00, y la cola repetida entra UNA vez', async () => {
  const D = (d, h, m = 0) => Date.UTC(2026, 10, d, h, m)
  const lunes = '2026-11-16_Turno 1 Lunes'
  const unschDom = '2026-11-15_Unscheduled'
  const unschLun = '2026-11-16_Unscheduled'
  const turno = intervals(D(16, 0), 87, 140)          // 00:00→07:15, 12.180 pz
  const anticipado = intervals(D(15, 22, 10), 22, 180) // 22:10→00:00, 3.960 pz
  const cola = intervals(D(16, 7, 15), 9, 110)         // 07:15→08:00, 990 pz
  const padres = {
    '2026-11-14_Turno 2': { shiftId: 'Turno 2', scheduledStart: iso(D(14, 7, 15)), scheduledEnd: iso(D(14, 15)), machines: [{ totalCycles: 4261 }] },
    [lunes]: { shiftId: 'Turno 1 Lunes', scheduledStart: iso(D(16, 0)), scheduledEnd: iso(D(16, 7, 15)), machines: [{ totalCycles: 12180 }] },
    // El `Unscheduled` del domingo llega hasta las 08:00 del lunes: trae el
    // arranque Y la misma cola que también guarda el del lunes.
    [unschDom]: { shiftId: 'Unscheduled', scheduledStart: iso(D(15, 6)), scheduledEnd: iso(D(16, 8)), machines: [{ totalCycles: 4950 }] },
    [unschLun]: { shiftId: 'Unscheduled', scheduledStart: iso(D(16, 7, 15)), scheduledEnd: iso(D(17, 7, 15)), machines: [{ totalCycles: 990 }] },
  }
  const db = fakeShiftsDb(padres, {
    [lunes]: [ev1(turno)],
    [unschDom]: [ev1([...anticipado, ...cola])],
    [unschLun]: [ev1(cola)],
  })

  const live = await buildMonitorLive(db, 'chonchi', lunes)

  assert.equal(live.shiftPieces, 12180, 'lo que Shoplogix metió en el turno')
  assert.equal(live.outsidePieces, 3960 + 990, 'arranque del domingo + cola del lunes, la cola una sola vez')
  assert.equal(live.totalPieces, 12180 + 3960 + 990)
  const antes = live.outsideRanges.filter(r => r.kind === 'antes')
  const despues = live.outsideRanges.filter(r => r.kind === 'despues')
  assert.equal(antes.length, 1)
  assert.equal(antes[0].pieces, 3960)
  assert.equal(fmtHHMM(antes[0].from), '22:10', 'el arranque real, del día anterior')
  assert.equal(despues.length, 1)
  assert.equal(despues[0].pieces, 990)

  // Un lunes NORMAL (sin arranque anticipado) da lo mismo que antes de leer el
  // domingo: la cola está en los dos docs y no puede sumarse dos veces.
  // Tampoco el TIEMPO: el doc del domingo trae los states del día entero sin
  // recortar (los del turno incluidos) y el del lunes los trae recortados a
  // las 07:15 — el caso real del 09-nov, que inflaba el uptime 31 min.
  const st = (ini, fin, type = 'uptime') => ({ startAt: iso(ini), endAt: iso(fin), durationSec: (fin - ini) / 1000, type, name: 'Produciendo' })
  const statesDom = [st(D(16, 6, 30), D(16, 7, 13)), st(D(16, 7, 13), D(16, 7, 23)), st(D(16, 7, 23), D(16, 7, 45))]
  const statesLun = [st(D(16, 7, 15), D(16, 7, 23)), st(D(16, 7, 23), D(16, 7, 45))]
  const dbNormal = fakeShiftsDb(padres, {
    [lunes]: [ev1(turno)],
    [unschDom]: [{ ...ev1(cola), states: statesDom }],
    [unschLun]: [{ ...ev1(cola), states: statesLun }],
  })
  const normal = await buildMonitorLive(dbNormal, 'chonchi', lunes)
  assert.equal(normal.outsidePieces, 990)
  assert.equal(normal.totalPieces, 12180 + 990)
  // 3.600 s del turno + los 30 min de cola (07:15→07:45) que trae el doc del lunes.
  assert.equal(normal.uptimeSec, 3600 + 30 * 60, 'el tiempo de la cola entra una sola vez')

  // Con arranque anticipado, sus states (antes de las 00:00) sí vienen del domingo.
  const dbAnticipado = fakeShiftsDb(padres, {
    [lunes]: [ev1(turno)],
    [unschDom]: [{ ...ev1([...anticipado, ...cola]), states: [st(D(15, 22, 10), D(15, 23, 58)), ...statesDom] }],
    [unschLun]: [{ ...ev1(cola), states: statesLun }],
  })
  const conArranque = await buildMonitorLive(dbAnticipado, 'chonchi', lunes)
  assert.equal(conArranque.uptimeSec, 3600 + 108 * 60 + 30 * 60, 'turno + arranque del domingo + cola, nada repetido')
})

test('el bloque sin turno EN CURSO llega al historial con el reloj de planta (no el UTC del servidor)', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const t2Ayer = `${d1}_Turno 2`
  const unsch = `${dk(w)}_Unscheduled`
  const hAyer = (h, m = 0) => new Date(Date.UTC(Number(d1.slice(0, 4)), Number(d1.slice(5, 7)) - 1, Number(d1.slice(8, 10)), h, m))
  // Diez tramos de 5 min que terminan hace 2 min: la línea está corriendo.
  const inicio = Math.floor((w.getTime() - 52 * 60_000) / 300_000) * 300_000
  const corriendo = intervals(inicio, 10, 150)
  const db = fakeShiftsDb(
    {
      [t2Ayer]: { shiftId: 'Turno 2', scheduledStart: hAyer(7, 15), scheduledEnd: hAyer(15), machines: [{ totalCycles: 4261 }] },
      [unsch]: { shiftId: 'Unscheduled', scheduledStart: new Date(inicio), scheduledEnd: new Date(inicio + 50 * 60_000), lastSyncAt: new Date(), machines: [{ totalCycles: 1500 }] },
    },
    { [t2Ayer]: [ev1(intervals(hAyer(7, 15).getTime(), 93, 45))], [unsch]: [ev1(corriendo)] },
  )

  const hist = await buildMonitorHistory(db, 'chonchi', t2Ayer, [], null, { prev: {}, next: {} })
  const sensor = hist.find(h => h.extraordinario)
  assert.ok(sensor, 'el bloque en curso sale como turno del sensor')
  assert.equal(sensor.live.totalPieces, 1500)
  assert.equal(sensor.live.shiftClosed, false, 'y abierto: es lo que vuelve a encender el pulso de 1 min')
})

test('leer el Unscheduled de ayer no le regala al turno de hoy la cola del turno de anoche', async () => {
  const D = (d, h, m = 0) => Date.UTC(2026, 10, d, h, m)
  const noche = '2026-11-12_Turno 1'
  const dia = '2026-11-13_Turno 2'
  const unsch12 = '2026-11-12_Unscheduled'
  // Cola del turno noche 05:00→05:50 (a 85 min del Turno 2 de las 07:15: dentro
  // de la continuidad, así que solo la cercanía decide de quién es).
  const cola = intervals(D(13, 5), 10, 60)
  const padres = {
    [noche]: { shiftId: 'Turno 1', scheduledStart: iso(D(12, 21, 15)), scheduledEnd: iso(D(13, 5)), machines: [{ totalCycles: 13766 }] },
    [dia]: { shiftId: 'Turno 2', scheduledStart: iso(D(13, 7, 15)), scheduledEnd: iso(D(13, 15)), machines: [{ totalCycles: 8941 }] },
    [unsch12]: { shiftId: 'Unscheduled', scheduledStart: iso(D(12, 6)), scheduledEnd: iso(D(13, 7, 15)), machines: [{ totalCycles: 600 }] },
  }
  const db = fakeShiftsDb(padres, {
    [noche]: [ev1(intervals(D(12, 21, 15), 93, 148))],
    [dia]: [ev1(intervals(D(13, 7, 15), 93, 96))],
    [unsch12]: [ev1(cola)],
  })

  const liveDia = await buildMonitorLive(db, 'chonchi', dia)
  assert.equal(liveDia.outsidePieces, 0, 'la cola de anoche es del turno de anoche')
  assert.equal(liveDia.totalPieces, 93 * 96)

  const liveNoche = await buildMonitorLive(db, 'chonchi', noche)
  assert.equal(liveNoche.outsidePieces, 600, 'el turno noche conserva su cola')

  // La cola del Grader: la noche cierra con su hora extra (05:50) + 15 min; con un turno pegado a las 05:55, ahí se corta.
  assert.equal(liveNoche.effectiveEnd, '2026-11-13T05:50:00.000Z')
  assert.equal(liveNoche.finGrader, '2026-11-13T06:05:00.000Z')
  const entries = Object.entries(padres).map(([id, data]) => ({ id, data: id === dia ? { ...data, scheduledStart: iso(D(13, 5, 55)) } : data }))
  const pegado = await buildMonitorLive(db, 'chonchi', noche, { plantSlug: 'chonchi', desde: '2026-11-01', entries, byId: new Map(entries.map(e => [e.id, e])) })
  assert.equal(pegado.finGrader, '2026-11-13T05:55:00.000Z')
})

const { ordenarSensorComoActual } = require('../publicMonitor')

test('el turno del sensor posterior a un turno cerrado pasa a ser el ACTUAL; el de nombre baja a «1 atrás»', () => {
  const t2 = { shiftClosed: true, scheduledStart: '2026-09-26T07:15:00.000Z', scheduledEnd: '2026-09-26T15:00:00.000Z', totalPieces: 13215 }
  const sensor = {
    shiftDocId: '2026-09-26_Unscheduled@16:15', dateKey: '2026-09-26', shiftId: 'Unscheduled@16:15',
    live: { shiftClosed: true, totalPieces: 9553 },
    extraordinario: { desde: '2026-09-26T16:15:00.000Z', hasta: '2026-09-26T22:55:00.000Z', fuenteDocId: '2026-09-26_Unscheduled' },
  }
  const t1Ayer = { shiftDocId: '2026-09-25_Turno 1', dateKey: '2026-09-25', shiftId: 'Turno 1', live: { totalPieces: 16346 } }

  const out = ordenarSensorComoActual('2026-09-26_Turno 2', t2, [sensor, t1Ayer])
  assert.equal(out.shiftDocId, sensor.shiftDocId, 'el último de la semana es el actual')
  assert.equal(out.live.totalPieces, 9553)
  assert.deepEqual(out.extraordinario, sensor.extraordinario)
  assert.equal(out.history[0].shiftDocId, '2026-09-26_Turno 2', 'el Turno 2 queda un paso atrás')
  assert.equal(out.history[0].live.totalPieces, 13215)
  assert.equal(out.history[1].shiftDocId, '2026-09-25_Turno 1', 'y el resto conserva su orden')

  // Con el turno con nombre EN CURSO, manda él: el sensor es historia.
  const enCurso = { ...t2, shiftClosed: false }
  const sigue = ordenarSensorComoActual('2026-09-26_Turno 2', enCurso, [sensor, t1Ayer])
  assert.equal(sigue.shiftDocId, '2026-09-26_Turno 2')
  assert.equal(sigue.extraordinario, null, 'se manda null para limpiar el campo con merge')

  // Un sensor ANTERIOR al turno con nombre (arranque anticipado largo) tampoco lo desplaza.
  const antes = { ...sensor, extraordinario: { ...sensor.extraordinario, desde: '2026-09-26T03:00:00.000Z' } }
  assert.equal(ordenarSensorComoActual('2026-09-26_Turno 2', t2, [antes]).shiftDocId, '2026-09-26_Turno 2')
})

const { cierreOficialCoherente } = require('../publicMonitor')

test('el cierre lo da el horario de Shoplogix cuando existe (Chonchi Turno 2, 28-09)', () => {
  const S = (h, m = 0) => new Date(Date.UTC(2026, 8, 28, h, m))
  const parent = { officialSchedule: { start: S(9, 15), end: S(17, 0) } }
  assert.equal(cierreOficialCoherente(parent, S(9, 15)).toISOString(), S(17, 0).toISOString())
  // Sin horario oficial: no hay cierre de Shoplogix, se cae a la estimación.
  assert.equal(cierreOficialCoherente({}, S(9, 15)), null)
  // Plantilla de OTRO día (arranca 24 h después): no se usa.
  const otroDia = { officialSchedule: { start: new Date(Date.UTC(2026, 8, 29, 9, 15)), end: new Date(Date.UTC(2026, 8, 29, 17, 0)) } }
  assert.equal(cierreOficialCoherente(otroDia, S(9, 15)), null)
  // Invertido o absurdo: no se usa.
  assert.equal(cierreOficialCoherente({ officialSchedule: { start: S(17), end: S(9) } }, S(9, 15)), null)
  assert.equal(cierreOficialCoherente({ officialSchedule: { start: S(0), end: new Date(Date.UTC(2026, 8, 29, 20)) } }, S(0)), null)
})

// ─────────────────────────────────────────────────────────────────────────────
// Camino a la meta (28-09-2026): minutos de MÁQUINA por causa y su equivalente
// de línea por peso (1/N), y la reunión de inicio completa aunque la primera
// pieza llegue después.
// ─────────────────────────────────────────────────────────────────────────────

test('una Baader parada con las otras dos andando: 11 min de máquina, 3,7 equivalentes, 0 de línea', async () => {
  const S = (h, m = 0) => Date.UTC(2026, 8, 28, h, m)
  const st = (a, b, type, reason = '') => ({ startAt: new Date(a), endAt: new Date(b), durationSec: (b - a) / 1000, type, reason, name: reason ? 'Detencion' : 'Produccion' })
  const maq = (id, states) => ({
    machineid: id, machineName: id, machineType: 'baader_142', totalCycles: 600,
    shiftRuntimeBreakdown: { uptimeSec: 3000, downtimeSec: 660, breakSec: 540 },
    intervals: intervals(S(9, 20), 12, 50), states,
  })
  const reunion = (id) => st(S(9, 15), S(9, 24), 'break', 'REUNION INICIO TURNO')
  const machines = [
    maq('ev1', [reunion('ev1'), st(S(9, 24), S(9, 43), 'uptime'), st(S(9, 43), S(9, 54), 'downtime', 'PUNTO CERO'), st(S(9, 54), S(10, 20), 'uptime')]),
    maq('ev2', [reunion('ev2'), st(S(9, 24), S(10, 20), 'uptime')]),
    maq('ev3', [reunion('ev3'), st(S(9, 24), S(10, 20), 'uptime')]),
  ]
  const id = '2026-09-28_Turno 2'
  const db = fakeShiftsDb(
    { [id]: { shiftId: 'Turno 2', scheduledStart: new Date(S(9, 15)), scheduledEnd: new Date(S(17)), machines: [{ totalCycles: 1800 }] } },
    { [id]: machines },
  )
  const live = await buildMonitorLive(db, 'chonchi', id)
  const tb = live.timeBreakdown
  assert.equal(tb.tbv, 3)
  assert.equal(tb.nMaquinas, 3)
  const pc = tb.recoverable.find(c => c.reason === 'PUNTO CERO')
  assert.equal(pc.machineMin, 11, 'la Ev 1 estuvo 11 min detenida')
  assert.equal(pc.equivMin, 3.7, '11 min de una de tres máquinas')
  assert.equal(pc.lineMin, 0, 'la línea entera nunca paró')
  const re = tb.planned.find(c => c.reason === 'REUNION INICIO TURNO')
  assert.equal(re.min, 9, 'la reunión completa 09:15→09:24, no recortada en la primera pieza (09:20)')
})


test('shiftStats.paradas: los MISMOS tramos que cuenta `count`, ubicados en el reloj', async () => {
  /*
   * Detalle por semana de «De quién fue la pérdida» (27-10-2026): al tocar una
   * causa se listan las paradas en que ocurrió. Si `count` dice 2, la lista trae
   * 2 — salen de la misma rejilla. Dos estados solapados de la misma causa son
   * UNA parada, no dos.
   */
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const hDe = (d, h, m = 0) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h, m))
  const t0 = hDe(d1, 8).getTime()
  const parada = (h, m, sec, reason) => ({ startAt: hDe(d1, h, m).toISOString(), durationSec: sec, type: 'downtime', name: 'Detencion', reason })
  const maq = maquinaStats(2000, t0)
  maq.states = [
    parada(9, 0, 300, 'CUCHILLERIA'),
    parada(9, 2, 240, 'CUCHILLERIA'), // solapada: misma parada
    parada(10, 20, 120, 'CUCHILLERIA'),
    parada(10, 0, 180, 'ACUMULACION'),
  ]
  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]:   { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
  }, { [ayer]: [maq] })

  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  const t = out.find(o => o.shiftDocId === ayer)
  assert.ok(t, 'el turno tiene que estar')
  const ci = t.recoverable.findIndex(c => c.reason === 'CUCHILLERIA')
  assert.ok(ci >= 0)
  const propias = t.paradas.filter(p => p.c === ci)
  assert.equal(propias.length, t.recoverable[ci].count, '«N veces» y la lista cuadran')
  assert.equal(propias.length, 2)
  assert.equal(propias[0].t, '09:00:00')
  assert.equal(propias[0].s, 360, '09:00 → 09:06: la solapada alarga, no suma otra')
  assert.deepEqual(propias[0].m, [0])
  // En orden de reloj, mezclando causas.
  assert.deepEqual(t.paradas.map(p => p.t), ['09:00:00', '10:00:00', '10:20:00'])
})

test('shiftStats rearma un turno cacheado que todavía no trae `paradas`', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const anteayer = `${d2}_Turno Dia`
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  const db = fakeShiftsDb({
    [actual]:   { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]:     { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [anteayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 1000 }] },
  }, { [anteayer]: [maquinaStats(1000, hDe(d2, 8).getTime())] })
  const prev = [{ shiftDocId: anteayer, dateKey: d2, shiftId: 'Turno Dia', total: 777777, windowMin: 480, tbv: 3, porMaquina: [] }]
  const out = await buildShiftStats(db, 'filete', actual, prev, [], [])
  const viejo = out.find(o => o.shiftDocId === anteayer)
  assert.ok(Array.isArray(viejo?.paradas), 'se rearma para sumar las paradas')
  assert.notEqual(viejo.total, 777777)
})

/* ── 5b (28-10-2026): lo que el Duelo en PC necesita de shiftStats ─────────── */

test('shiftStats.duelo: micro por hora y por máquina con la MISMA regla que `mic` (cuadran)', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const hDe = (d, h, m = 0) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h, m))
  const t0 = hDe(d1, 8).getTime()
  const micro = (h, m, s) => ({ startAt: hDe(d1, h, m).toISOString(), endAt: new Date(hDe(d1, h, m).getTime() + s * 1000).toISOString(), durationSec: s, type: 'downtime', name: 'Micro Detencion' })
  const a = { ...maquinaStats(2000, t0), machineid: 'm-a', machineName: 'Ev 1' }
  const b = { ...maquinaStats(1000, t0), machineid: 'm-b', machineName: 'Ev 2' }
  a.states = [micro(8, 10, 90), micro(8, 59, 120)] // la 2.ª cruza el límite entre la 1.ª y la 2.ª hora de producción
  b.states = [micro(8, 59, 120), micro(9, 30, 66)]
  const db = fakeShiftsDb({
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 11), machines: [{ totalCycles: 3000 }] },
  }, { [ayer]: [a, b] })
  const out = await buildShiftStats(db, 'eviscerado', actual, [], [], [])
  const d = out.find(o => o.shiftDocId === ayer)?.duelo
  assert.ok(d, 'el turno tiene que estar')
  assert.deepEqual(d.micM, [3.5, 3.1], 'por máquina: lo mismo que suma `mic`')
  assert.equal(d.mic, 6.6)
  const suma = Math.round(d.micH.reduce((x, y) => x + y, 0) * 10) / 10
  assert.ok(Math.abs(suma - d.mic) <= 0.15, `micH (${suma}) cuadra con mic (${d.mic})`)
  assert.equal(d.micH[0], 3.5, 'hora 1: 90 s + 60 s de la que cruza en una máquina + 60 s de la que cruza en la otra')
  assert.equal(d.micH[1], 3.1, 'hora 2: el resto de las dos que cruzan (60 s + 60 s) y la de 09:30 (66 s)')
  assert.ok(d.micH.length >= 3, 'una entrada por hora de producción del turno (aunque no tenga micro)')
})

test('shiftStats.recoverable trae lineMin y equivMin, y un turno cacheado sin ellos se rearma', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const anteayer = `${d2}_Turno Dia`
  const hDe = (d, h, m = 0) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h, m))
  const maq = (d) => {
    const m = maquinaStats(2000, hDe(d, 8).getTime())
    m.states = [{ startAt: hDe(d, 9).toISOString(), durationSec: 600, type: 'downtime', name: 'Detencion', reason: 'CUCHILLERIA' }]
    return m
  }
  const parents = {
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [anteayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 2000 }] },
  }
  const db = fakeShiftsDb(parents, { [ayer]: [maq(d1)], [anteayer]: [maq(d2)] })
  const out = await buildShiftStats(db, 'filete', actual, [], [], [])
  const t = out.find(o => o.shiftDocId === ayer)
  const c = t.recoverable.find(x => x.reason === 'CUCHILLERIA')
  assert.equal(c.lineMin, 10, 'con una sola máquina, toda su parada es parada de línea')
  assert.equal(c.equivMin, 10)
  // Reconstruido una vez, el caché lo reusa; sin `lineMin` o sin `micH` se rearma.
  const reusado = await buildShiftStats(db, 'filete', actual, out, [], [])
  assert.deepEqual(reusado.find(o => o.shiftDocId === anteayer), out.find(o => o.shiftDocId === anteayer), 'completo: se reusa tal cual')
  const viejo = out.map(o => o.shiftDocId === anteayer
    ? { ...o, total: 777777, recoverable: o.recoverable.map(({ lineMin: _l, equivMin: _e, ...r }) => r) }
    : o)
  const rearmado = await buildShiftStats(db, 'filete', actual, viejo, [], [])
  const r = rearmado.find(o => o.shiftDocId === anteayer)
  assert.notEqual(r.total, 777777, 'sin lineMin se rearma')
  assert.equal(r.recoverable.find(x => x.reason === 'CUCHILLERIA').lineMin, 10)
  const sinMicro = out.map(o => o.shiftDocId === anteayer ? { ...o, total: 777777, duelo: { ...o.duelo, micH: undefined } } : o)
  const rearmado2 = await buildShiftStats(db, 'filete', actual, sinMicro, [], [])
  assert.notEqual(rearmado2.find(o => o.shiftDocId === anteayer).total, 777777, 'sin micH se rearma')
})

test('shiftStats.duelo: v90 sale de la serie minuto a minuto archivada y un turno cacheado sin v90m se rearma una vez', async () => {
  const w = nowWall()
  const d1 = dk(new Date(w.getTime() - 86_400_000))
  const d2 = dk(new Date(w.getTime() - 2 * 86_400_000))
  const actual = `${dk(w)}_Turno Dia`
  const ayer = `${d1}_Turno Dia`
  const anteayer = `${d2}_Turno Dia`
  const hDe = (d, h, m = 0) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h, m))
  const parents = {
    [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] },
    [ayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d1, 8), scheduledEnd: hDe(d1, 16), machines: [{ totalCycles: 2000 }] },
    [anteayer]: { shiftId: 'Turno Dia', scheduledStart: hDe(d2, 8), scheduledEnd: hDe(d2, 16), machines: [{ totalCycles: 2000 }] },
  }
  const mk = (d) => ({ ...maquinaStats(2000, hDe(d, 8).getTime()), machineid: 'm-a', machineName: 'Ev 1' })
  const db = fakeShiftsDb(parents, { [ayer]: [mk(d1)], [anteayer]: [mk(d2)] })
  // Esperado 20: el umbral es 0,9 × 20 = 18. Minutos: 20, 18, 17, 0, 25 → 3 a ritmo.
  const serie = (id) => ({ shiftDocId: id, desde: hDe(id.slice(0, 10), 8).toISOString(), maquinas: [{ id: 'm-a', esperado: 20, cycles: [20, 18, 17, 0, 25] }] })
  const out = await buildShiftStats(db, 'filete', actual, [], [], [], null, null, [serie(ayer)])
  const d = out.find(o => o.shiftDocId === ayer).duelo
  assert.equal(d.v90, 3)
  assert.deepEqual(d.v90m, [3])
  assert.equal(out.find(o => o.shiftDocId === anteayer).duelo.v90, undefined, 'sin serie archivada no hay dato (y no se inventa)')
  // Sin esperado en alguna máquina no se puede afirmar «a ritmo»: ni v90 ni v90m, pero queda la marca de mirado.
  const sinEsperado = { shiftDocId: ayer, desde: serie(ayer).desde, maquinas: [{ id: 'm-a', esperado: null, cycles: [20, 18] }] }
  const o2 = await buildShiftStats(db, 'filete', actual, [], [], [], null, null, [sinEsperado])
  assert.deepEqual(o2.find(o => o.shiftDocId === ayer).duelo.v90m, [])
  assert.equal(o2.find(o => o.shiftDocId === ayer).duelo.v90, undefined)
  // Un turno ya cacheado sin v90m, cuya serie ahora sí está archivada, se rearma; sin serie se reusa.
  const cache = out.map(o => o.shiftDocId === anteayer ? { ...o, total: 777777 } : o)
  const sinSerie = await buildShiftStats(db, 'filete', actual, cache, [], [], null, null, [serie(ayer)])
  assert.equal(sinSerie.find(o => o.shiftDocId === anteayer).total, 777777, 'sin serie archivada el caché manda')
  const conSerie = await buildShiftStats(db, 'filete', actual, cache, [], [], null, null, [serie(ayer), serie(anteayer)])
  assert.notEqual(conSerie.find(o => o.shiftDocId === anteayer).total, 777777)
  assert.equal(conSerie.find(o => o.shiftDocId === anteayer).duelo.v90, 3)
})

/* ──────────────────────────────────────────────────────────────────────────
 * Gracia de imputaciones tardías (fase 3 de PLAN_CIERRE_DUELO, 29-10-2026):
 * las causas se imputan después del turno y el re-sync las trae hasta J+3.
 * Una entrada de esos días se rearma cuando cambia la huella de su turno.
 * ────────────────────────────────────────────────────────────────────────── */
const { huellaTurno, STATS_GRACIA_DIAS, STATS_GRACIA_POR_CORRIDA } = require('../publicMonitor')

test('huellaTurno cambia con una causa imputada y no con el orden ni con lastSyncAt', () => {
  const agg = (reason) => [{ type: 'downtime', name: 'Detencion', reason, durationSec: 600, count: 1 }]
  const p = (reason, extra = {}) => ({ ...extra, machines: [
    { machineid: 'a', totalCycles: 10, stateAggregates: agg(reason) },
    { machineid: 'b', totalCycles: 20, stateAggregates: [] },
  ] })
  const sinImputar = huellaTurno(p(''))
  assert.ok(sinImputar)
  assert.notEqual(huellaTurno(p('ACUMULACION RECHAZO')), sinImputar, 'imputar la causa cambia la huella')
  assert.equal(huellaTurno(p('', { lastSyncAt: new Date() })), sinImputar, 'el re-sync horario solo mueve lastSyncAt')
  const alReves = { machines: [...p('').machines].reverse() }
  assert.equal(huellaTurno(alReves), sinImputar, 'el orden de las máquinas no importa')
  assert.equal(huellaTurno({ machines: [{ totalCycles: 5 }] }), null, 'sin agregados no hay huella')
  assert.equal(huellaTurno(undefined), null)
})

const { describe } = require('node:test')

describe('shiftStats: gracia de imputaciones tardías', () => {
  const DIA = 86_400_000
  const hDe = (d, h) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)), h))
  /** Escenario: hoy + turnos de hace 1..n días; `reason` = la causa que Shoplogix tiene HOY en cada uno. */
  const escenario = (dias, reason = 'ACUMULACION RECHAZO', nombres = ['Turno Dia']) => {
    const w = nowWall()
    const actual = `${dk(w)}_Turno Dia`
    const parents = { [actual]: { shiftId: 'Turno Dia', scheduledStart: hoy(8), scheduledEnd: hoy(16), machines: [{ totalCycles: 3000 }] } }
    const machines = {}
    const ids = []
    for (const n of dias) for (const nombre of nombres) {
      const d = dk(new Date(w.getTime() - n * DIA))
      const id = `${d}_${nombre}`
      const h0 = nombre === 'Turno Noche' ? 13 : 4
      ids.push(id)
      const m = maquinaStats(2000, hDe(d, h0).getTime())
      m.states = [{ startAt: hDe(d, h0 + 1).toISOString(), durationSec: 600, type: 'downtime', name: 'Detencion', reason }]
      machines[id] = [m]
      parents[id] = { shiftId: nombre, scheduledStart: hDe(d, h0), scheduledEnd: hDe(d, h0 + 8),
        machines: [{ machineid: 'b200', totalCycles: 2000, stateAggregates: [{ type: 'downtime', name: 'Detencion', reason, durationSec: 600, count: 1 }] }] }
    }
    const entries = Object.entries(parents).map(([id, data]) => ({ id, data }))
    const index = { plantSlug: 'filete', desde: '2000-01-01', entries, byId: new Map(entries.map(e => [e.id, e])) }
    return { db: fakeShiftsDb(parents, machines), actual, ids, index }
  }
  /** Lo publicado antes de imputar: armado con la causa vacía y marcado con un total imposible. */
  const publicadoAntes = async (dias) => {
    const e = escenario(dias, '')
    const out = await buildShiftStats(e.db, 'filete', e.actual, [], [], [], e.index)
    return out.map(o => ({ ...o, total: 777777 }))
  }

  test('una entrada en gracia se rearma cuando Shoplogix imputa la causa, y queda con la causa nueva', async () => {
    const prev = await publicadoAntes([1, 2])
    const e = escenario([1, 2])
    const out = await buildShiftStats(e.db, 'filete', e.actual, prev, [], [], e.index)
    const t = out.find(o => o.shiftDocId === e.ids[1])
    assert.notEqual(t.total, 777777, 'cambió la huella: se rearma')
    assert.ok(t.recoverable.some(c => c.reason === 'ACUMULACION RECHAZO'), 'con la causa imputada')
    assert.equal(t.hu, huellaTurno(e.index.byId.get(e.ids[1]).data))
    // Rearmada, la siguiente corrida la reusa tal cual.
    const otra = await buildShiftStats(e.db, 'filete', e.actual, out.map(o => ({ ...o, total: 888888 })), [], [], e.index)
    assert.equal(otra.find(o => o.shiftDocId === e.ids[1]).total, 888888, 'sin cambio: se reusa')
  })

  test('fuera de la gracia lo publicado queda fijo aunque Shoplogix cambie', async () => {
    const lejos = STATS_GRACIA_DIAS + 2
    const prev = await publicadoAntes([1, lejos])
    const e = escenario([1, lejos])
    const out = await buildShiftStats(e.db, 'filete', e.actual, prev, [], [], e.index)
    assert.equal(out.find(o => o.shiftDocId === e.ids[1]).total, 777777)
  })

  test('sin índice no hay huella: el caché se reusa como antes', async () => {
    const prev = await publicadoAntes([1, 2])
    const e = escenario([1, 2])
    const out = await buildShiftStats(e.db, 'filete', e.actual, prev, [], [])
    assert.equal(out.find(o => o.shiftDocId === e.ids[1]).total, 777777)
  })

  test('tope por corrida: con más cambios que el tope, el resto espera a la próxima', async () => {
    // Día y noche de ayer y anteayer: i = 0 siempre se rearma; los otros tres cambian y el tope deja pasar 2.
    const nombres = ['Turno Dia', 'Turno Noche']
    const prev = (await buildShiftStats(escenario([1, 2], '', nombres).db, 'filete', escenario([1, 2], '', nombres).actual, [], [], [], escenario([1, 2], '', nombres).index))
      .map(o => ({ ...o, total: 777777 }))
    const e = escenario([1, 2], 'ACUMULACION RECHAZO', nombres)
    const out = await buildShiftStats(e.db, 'filete', e.actual, prev, [], [], e.index)
    assert.equal(out.length, 4, 'los cuatro turnos siguen en el arreglo')
    const rearmados = out.filter((o, i) => i > 0 && o.total !== 777777).length
    assert.equal(rearmados, STATS_GRACIA_POR_CORRIDA)
    const despues = await buildShiftStats(e.db, 'filete', e.actual, out, [], [], e.index)
    assert.equal(despues.filter(o => o.total === 777777).length, 0, 'la corrida siguiente rearma el que faltaba')
  })

  test('una entrada en gracia sin huella guardada se rearma una vez', async () => {
    const prev = (await publicadoAntes([1, 2])).map(({ hu: _h, ...o }) => o)
    const e = escenario([1, 2], '')
    const out = await buildShiftStats(e.db, 'filete', e.actual, prev, [], [], e.index)
    const t = out.find(o => o.shiftDocId === e.ids[1])
    assert.notEqual(t.total, 777777)
    assert.ok(t.hu)
  })
})

// ── Bloque sin turno: sin cierre inventado (Chonchi 15-11-2026) ─────────────

{
  /* Cinco turnos de ~7 h 30: con ellos `inferShiftEndFromDuration` estima un
     cierre para cualquier arranque. Es lo que dio «22:10 → 05:43». */
  const historial = ['10', '11', '12', '13', '14'].map((d) => ({
    id: `2026-11-${d}_Turno 1`,
    data: {
      effectiveStart: new Date(`2026-11-${d}T00:00:00Z`),
      effectiveEnd: new Date(`2026-11-${d}T07:33:00Z`),
      machines: [{ totalCycles: 20_000 }],
    },
  }))
  const index = { entries: historial, byId: new Map(historial.map((e) => [e.id, e.data])) }
  const maquinaBloque = (startMs, n) => ({
    machineid: 'ev1', machineName: 'Ev 1', machineType: 'baader_142',
    totalCycles: n * 60, expectedTotalCycles: 0,
    shiftRuntimeBreakdown: { uptimeSec: n * 300, downtimeSec: 0, breakSec: 0 },
    intervals: intervals(startMs, n, 60),
    states: [{ startAt: iso(startMs), endAt: iso(startMs + n * 300_000), durationSec: n * 300, type: 'uptime', name: 'Produciendo', reason: '', isCurrent: true }],
  })

  test('un bloque del sensor (sin turno en Shoplogix) NO publica un cierre estimado', async () => {
    const ahora = nowWall().getTime()
    const start = ahora - 70 * 60_000
    const fin = ahora - 3 * 60_000
    const parent = { shiftId: 'Unscheduled@22:10', scheduledStart: iso(start), scheduledEnd: iso(fin), effectiveStart: iso(start), effectiveEnd: iso(fin), lastSyncAt: new Date() }
    const live = await buildMonitorLive(fakeDb({ parent: null, machines: [] }), 'test', '2026-11-15_Unscheduled@22:10', index,
      { parent, machines: [maquinaBloque(start, 13)] })
    assert.equal(live.plannedEnd, null, 'sin horario oficial no hay hora de término')
    assert.equal(live.plannedEndSource, null)
    assert.equal(live.shiftClosed, false, 'sigue en curso')
    assert.equal(live.totalPieces, 13 * 60)
  })

  test('un turno CON nombre y sin horario oficial conserva su cierre estimado por duración', async () => {
    const ahora = nowWall().getTime()
    const start = ahora - 70 * 60_000
    const live = await buildMonitorLive(
      fakeDb({ parent: { scheduledStart: iso(start), scheduledEnd: iso(ahora - 3 * 60_000), lastSyncAt: new Date() }, machines: [maquinaBloque(start, 13)] }),
      'test', '2026-11-16_Turno Nuevo', index,
    )
    assert.equal(live.plannedEndSource, 'duracion')
    assert.ok(live.plannedEnd)
  })
}

test('hora extra al inicio Y al final: total, serie de 5 min y por máquina cuentan TODO, nada se corta en el horario', async () => {
  const inicio = Date.UTC(2026, 7, 10, 8, 0)
  const fin = Date.UTC(2026, 7, 10, 15, 30)
  const turnoId = '2026-08-10_Turno Dia'
  const unschId = '2026-08-10_Unscheduled'
  // Arranque 60 min antes (12 tramos) y 2 h 30 de hora extra después (30 tramos), en el cajón Unscheduled.
  const antes = maq(1200, inicio - 60 * 60_000, 12)
  const despues = maq(1500, fin, 30)
  const db = fakeShiftsDb(
    {
      [turnoId]: { shiftId: 'Turno Dia', scheduledStart: iso(inicio), scheduledEnd: iso(fin), machines: [{ totalCycles: 4500 }] },
      [unschId]: { shiftId: 'Unscheduled', scheduledStart: iso(Date.UTC(2026, 7, 10, 6, 0)), scheduledEnd: iso(Date.UTC(2026, 7, 10, 19, 0)), machines: [{ totalCycles: 2700 }] },
    },
    {
      [turnoId]: [maq(4500, inicio, 90)],
      [unschId]: [{ ...antes, intervals: [...antes.intervals, ...despues.intervals], totalCycles: 2700 }],
    },
  )
  const live = await buildMonitorLive(db, 'filete', turnoId)
  assert.equal(live.totalPieces, 1200 + 4500 + 1500)
  const sumaSerie = live.series.reduce((a, p) => a + (p.pieces || 0), 0)
  assert.equal(sumaSerie, live.totalPieces, 'la serie de 5 min (de donde sale «hora por hora») llega a la hora extra')
  assert.equal(live.machines.reduce((a, m) => a + (m.pieces || 0), 0), live.totalPieces, 'por máquina también')
  assert.equal(Date.parse(live.effectiveEnd), fin + 150 * 60_000, 'el fin real es la última pieza de la hora extra')
  assert.equal(Date.parse(live.effectiveStart), inicio - 60 * 60_000, 'y el inicio real, la primera del arranque')
})
