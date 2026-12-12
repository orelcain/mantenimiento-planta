/**
 * Tests de informeReunion (node:test — correr con `node --test`).
 *
 * Fixtures sintéticos: un turno de día de 3 evisceradoras, una falla KNURO en
 * EV 1 enlazada a un evento de la Bitácora con repuestos, una detención sin
 * imputar en EV 2 y un evento de la fileteadora que NO debe colarse.
 */

const { test, describe } = require('node:test')
const assert = require('node:assert')
const {
  construirInformeReunion, tiemposEvento, esDeOtraFamilia, cuadrantes, recurrencia,
} = require('../informeReunion')
const { generarInformeReunion } = require('../informeReunionPdf')

const T = (hhmm) => new Date(`2026-12-11T${hhmm}:00Z`)
const st = (type, desde, hasta, reason = '', name = 'Detencion') => ({ type, name, reason, startAt: T(desde), endAt: T(hasta) })

const machines = [
  { machineName: 'EV 1', states: [
    st('uptime', '08:00', '09:00', '', 'Produciendo'),
    st('downtime', '09:00', '09:40', 'KNURO'),
    st('uptime', '09:40', '12:00', '', 'Produciendo'),
    st('break', '12:00', '12:30', 'COLACION'),
    st('uptime', '12:30', '16:00', '', 'Produciendo'),
  ] },
  { machineName: 'EV 2', states: [
    st('uptime', '08:00', '10:00', '', 'Produciendo'),
    st('downtime', '10:00', '10:10', ''),
    st('uptime', '10:10', '12:00', '', 'Produciendo'),
    st('break', '12:00', '12:30', 'COLACION'),
    st('uptime', '12:30', '16:00', '', 'Produciendo'),
  ] },
]
const meta = { planta: 'chonchi', areaLabel: 'Eviscerados Chonchi', turnoLabel: 'Turno Día', fechaLabel: '2026-12-11' }

const eventos = [
  { id: 'e1', fechaTurno: '2026-12-11', banda: 'dia', equipo: 'Knuro línea 1', horaInicio: '09:05', horaTermino: '09:40',
    impacto: 'con-parada', minutosParada: 35, descripcion: 'Se cambia rodamiento del knuro', registradoPor: 'Técnico A',
    repuestos: [{ codigoSAP: '1001', nombre: 'RODAMIENTO 6205', cantidad: 2 }], estado: 'listo' },
  { id: 'e2', fechaTurno: '2026-12-11', banda: 'dia', equipo: 'BAADER 200 fileteadora', horaInicio: '09:10', horaTermino: '09:30',
    impacto: 'con-parada', minutosParada: 20, descripcion: 'Cambio cuchillo', repuestos: [{ codigoSAP: '2002', nombre: 'CUCHILLO', cantidad: 1 }] },
  { id: 'e3', fechaTurno: '2026-12-11', banda: 'dia', equipo: 'Bomba riles', horaInicio: '14:00', horaTermino: null,
    impacto: 'no-aplica', descripcion: 'Revisar sello de bomba', pendiente: true },
  { id: 'e4', fechaTurno: '2026-12-11', banda: 'dia', equipo: 'EV 3', horaInicio: '11:00', estado: 'borrador', descripcion: 'en redacción' },
]

const jk = (id, eventosJK) => ({ id, dateKey: id.slice(0, 10), jackKnife: { v: 1, eventos: eventosJK, uptimeMin: 400 } })
const turnosJK = [
  jk('2026-10-20_Turno Dia', [['Correas', 0, 5]]),
  jk('2026-10-25_Turno Dia', [['Correas', 0, 5], ['Lógica', 0, 3]]),
  jk('2026-11-25_Turno Dia', [['Knuro', 0, 30], ['Correas', 0, 2]]),
  jk('2026-12-05_Turno Dia', [['Knuro', 0, 45], ['Knuro', 0, 20]]),
  jk('2026-12-11_Turno Dia', [['Knuro', 0, 40]]),
]
const acrs = [
  { id: 'a1', causaJK: 'Knuro', acciones: [
    { texto: 'Cambiar rodamientos cada 3 meses', responsable: 'Jefe Mant.', fechaLimite: '2026-12-01', estado: 'pendiente' },
  ] },
]

const datos = () => construirInformeReunion({
  machines, windowStart: T('08:00'), windowEnd: T('16:00'), meta, shiftDocId: '2026-12-11_Turno Dia',
  turnosJK, eventosBitacora: eventos, acrs,
})

describe('informeReunion', () => {
  test('disponibilidad por máquina', () => {
    const d = datos()
    const ev1 = d.maquinas.find((m) => m.maquina === 'EV 1')
    // 410 min de producción, 40 de falla → 91,1 %
    assert.strictEqual(ev1.dispTecnicaPct, 91.1)
    assert.strictEqual(ev1.mantencion.n, 1)
    const ev2 = d.maquinas.find((m) => m.maquina === 'EV 2')
    assert.strictEqual(ev2.dispTecnicaPct, 100) // lo sin imputar no baja la técnica
    assert.ok(ev2.dispOperacionalPct < 100)
  })

  test('detenciones imputadas y sin imputar', () => {
    const k = datos().detenciones
    assert.deepStrictEqual(k.mantencion, { n: 1, min: 40 })
    assert.deepStrictEqual(k.sinImputar, { n: 1, min: 10 })
    assert.strictEqual(k.coberturaPct, 80)
  })

  test('qué pasó: enlaza la falla con la Bitácora y no se lleva el evento de la fileteadora', () => {
    const d = datos()
    assert.strictEqual(d.fallas.length, 1)
    assert.strictEqual(d.fallas[0].causa, 'Knuro')
    assert.deepStrictEqual(d.fallas[0].quePaso.map((q) => q.eventoId), ['e1'])
    assert.ok(!d.otrosTrabajos.some((t) => t.eventoId === 'e2'))
    assert.ok(!d.otrosTrabajos.some((t) => t.eventoId === 'e4'), 'los borradores no cuentan')
  })

  test('repuestos del turno', () => {
    assert.deepStrictEqual(datos().repuestos.map((r) => [r.codigoSAP, r.cantidad]), [['1001', 2]])
  })

  test('recurrencia: Knuro aparece este mes como aguda y crónica', () => {
    const rec = datos().recurrencia
    assert.ok(rec.disponible)
    const knuro = rec.causas.find((c) => c.causa === 'Knuro')
    // 11-25, 12-05 (x2) y 12-11 caen en los 30 días; en los 30 anteriores no había Knuro.
    assert.strictEqual(knuro.ahora.ev, 4)
    assert.strictEqual(knuro.ahora.q, 'amb')
    assert.strictEqual(knuro.cambio, 'nueva')
    assert.match(knuro.frase, /No aparecía en los 30 días anteriores/)
  })

  test('acciones: usa el ACR y marca la vencida; el pendiente del turno sale aparte', () => {
    const a = datos().acciones
    assert.strictEqual(a.porCausa[0].registradas.length, 1)
    assert.strictEqual(a.porCausa[0].registradas[0].vencida, true)
    assert.strictEqual(a.porCausa[0].sugerida, null)
    assert.deepStrictEqual(a.pendientesTurno.map((p) => p.equipo), ['Bomba riles'])
  })

  test('sin ACR: sugiere por cuadrante y lo declara como faltante', () => {
    const d = construirInformeReunion({
      machines, windowStart: T('08:00'), windowEnd: T('16:00'), meta, shiftDocId: '2026-12-11_Turno Dia',
      turnosJK, eventosBitacora: eventos, acrs: [],
    })
    const c = d.acciones.porCausa[0]
    assert.strictEqual(c.registradas.length, 0)
    assert.ok(d.faltantes.some((f) => /sin acción registrada/.test(f)))
  })

  test('Yal: sin Bitácora lo dice y no inventa qué pasó', () => {
    const d = construirInformeReunion({
      machines, windowStart: T('08:00'), windowEnd: T('16:00'), meta: { ...meta, planta: 'yal' }, shiftDocId: '2026-12-11_Turno Dia',
      turnosJK, eventosBitacora: eventos, acrs, bitacoraAplica: false,
    })
    assert.strictEqual(d.fallas[0].quePaso.length, 0)
    assert.strictEqual(d.repuestos.length, 0)
    assert.match(d.faltantes[0], /no lleva Bitácora/)
  })

  test('el PDF sale de una sola página', () => {
    const pdf = generarInformeReunion(datos())
    assert.ok(Buffer.isBuffer(pdf) && pdf.length > 1000)
    const paginas = (pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length
    assert.strictEqual(paginas, 1)
  })
})

describe('piezas', () => {
  test('tiemposEvento: banda tarde que cruza medianoche', () => {
    const t = tiemposEvento({ fechaTurno: '2026-12-11', banda: 'tarde', horaInicio: '23:30', horaTermino: '00:20' })
    assert.strictEqual(t.desdeMs, Date.parse('2026-12-11T23:30:00Z'))
    assert.strictEqual(t.hastaMs, Date.parse('2026-12-12T00:20:00Z'))
  })

  test('esDeOtraFamilia', () => {
    assert.strictEqual(esDeOtraFamilia('chonchi', 'BAADER 200'), true)
    assert.strictEqual(esDeOtraFamilia('chonchi', 'BAADER 142 N2'), false)
    assert.strictEqual(esDeOtraFamilia('chonchi', 'Knuro'), false)
    assert.strictEqual(esDeOtraFamilia('filete', 'Evisceradora 2'), true)
  })

  test('cuadrantes: mismo umbral que la card de la PWA', () => {
    const q = cuadrantes([{ jackKnife: { eventos: [['A', 0, 10], ['A', 0, 10], ['A', 0, 10], ['B', 0, 60]] } }])
    // un = 4/2 = 2 eventos, um = 90/4 = 22,5 min
    assert.strictEqual(q.get('A').q, 'cro')
    assert.strictEqual(q.get('B').q, 'agu')
  })

  test('recurrencia sin historial', () => {
    assert.deepStrictEqual(recurrencia({ turnosJK: [], shiftDocId: 'x', causas: ['A'] }), { disponible: false, causas: [] })
  })
})

describe('informeReunionDatos (Firestore simulado, solo lectura)', () => {
  const { armarInformeReunion } = require('../informeReunionDatos')
  // Firestore de juguete: registra las consultas y nunca escribe.
  function dbFalso() {
    const consultas = []
    const docSnap = (id, data) => ({ id, data: () => data, get: (k) => data[k] })
    const query = (ruta, docs) => {
      const q = {
        where: (...a) => { consultas.push([ruta, 'where', ...a.map(String)]); return q },
        select: () => q,
        limit: () => q,
        get: async () => ({ empty: docs.length === 0, docs }),
      }
      return q
    }
    const db = {
      consultas,
      collection: (c) => {
        if (c === 'bitacoraEventos') return query(c, eventos.map((e) => docSnap(e.id, e)))
        if (c === 'rootCauseAnalysis') return query(c, acrs.map((a) => docSnap(a.id, a)))
        return {
          doc: () => ({
            collection: () => ({
              ...query('shifts', turnosJK.map((t) => docSnap(t.id, t))),
              doc: () => ({
                get: async () => ({ data: () => ({ shiftId: 'Turno Dia' }) }),
                collection: () => query('machines', machines.map((m) => docSnap(m.machineName, { ...m, shiftStart: T('08:00'), shiftEnd: T('16:00') }))),
              }),
            }),
          }),
        }
      },
    }
    return db
  }
  const FieldPath = { documentId: () => '__name__' }

  test('arma el informe de Chonchi con las tres fuentes', async () => {
    const db = dbFalso()
    const d = await armarInformeReunion({ db, FieldPath, plant: 'chonchi', shiftDocId: '2026-12-11_Turno Dia', logger: { warn() {} } })
    assert.strictEqual(d.meta.turnoLabel, 'Turno Día')
    assert.strictEqual(d.fallas[0].quePaso[0].eventoId, 'e1')
    assert.ok(d.recurrencia.disponible)
    assert.ok(db.consultas.some((c) => c[0] === 'bitacoraEventos' && c[2] === 'plantId' && c[4] === 'chonchi'))
  })

  test('Yal no consulta la Bitácora', async () => {
    const db = dbFalso()
    const d = await armarInformeReunion({ db, FieldPath, plant: 'yal', shiftDocId: '2026-12-11_Turno Dia', logger: { warn() {} } })
    assert.ok(!db.consultas.some((c) => c[0] === 'bitacoraEventos'))
    assert.match(d.faltantes[0], /no lleva Bitácora/)
  })
})
