/**
 * informeReunion — la hoja de "respuestas para la reunión" del fin de turno.
 *
 * PURO (sin Firestore ni fetch). Junta en una sola estructura lo que hoy vive
 * repartido en la PWA, para contestar las seis preguntas que siempre salen en
 * la reunión:
 *
 *   1. ¿Qué disponibilidad tuvo cada máquina?         → Shoplogix (states)
 *   2. ¿Cuántas detenciones, imputadas y sin imputar? → Shoplogix + árbol de imputación
 *   3. ¿Qué pasó en la máquina?                       → falla Shoplogix + evento de la Bitácora
 *   4. ¿Qué repuesto se gastó?                        → `repuestos` de los eventos de la Bitácora
 *   5. ¿Es una falla recurrente?                      → Jack-Knife: cuadrante 30 días vs 30 días previos
 *   6. ¿Qué se hace para que no vuelva a pasar?       → acciones de los ACR + pendientes de la Bitácora
 *
 * Reglas (las mismas del informe de defensa, `informeTurno.js`):
 *  - Se afirma lo que el dato muestra. Lo que no está registrado se dice
 *    ("sin registro en Bitácora", "sin acción registrada"), no se inventa.
 *  - Una acción SUGERIDA (por el cuadrante del Jack-Knife) se marca como
 *    sugerida: no es un compromiso de nadie.
 *  - Todos los instantes en wall-clock-as-UTC, igual que el resto del módulo
 *    Shoplogix. Los eventos de la Bitácora (fecha + HH:mm de planta) se pasan
 *    a esa misma escala, así se comparan sin convertir zonas.
 */

'use strict'

const { clasificaCausa, sanearStates, kpisDeMaquina } = require('./kpisMantencion')
const { matchImputacion } = require('./imputacion')

const DIA_MS = 86_400_000
/** Margen para asociar un evento de la Bitácora a una falla de Shoplogix. */
const MARGEN_ENLACE_MS = 15 * 60_000
/** Ventana del Jack-Knife: la misma «30 días» que usa la card de la PWA. */
const VENTANA_JK_DIAS = 30

/** Cuadrantes del Jack-Knife, mismos nombres y acción que la PWA (jackKnife.ts). */
const CUADRANTE = {
  amb: { etiqueta: 'aguda y crónica', accion: 'Prioridad 1: causa raíz y tiempo de reparación.' },
  agu: { etiqueta: 'aguda', accion: 'Bajar el tiempo de reparación: repuestos a mano, procedimiento y acceso.' },
  cro: { etiqueta: 'crónica', accion: 'Causa raíz para que no se repita: diseño, táctica de mantención, operación o capacitación.' },
  ok: { etiqueta: 'normal', accion: 'Mantener y vigilar.' },
}
/** Orden de gravedad, para decir si una causa empeoró o mejoró de cuadrante. */
const GRAVEDAD = { ok: 0, cro: 1, agu: 2, amb: 3 }

/**
 * Familia de equipos de cada planta Shoplogix. Sirve para NO pegarle a un
 * eviscerado un evento de la Bitácora que habla de la fileteadora: la Bitácora
 * es de toda la planta Chonchi y su `equipo` es texto libre.
 */
const FAMILIA = {
  chonchi: /142|EVISC|\bEV\s?\d/,
  yal: /142|EVISC|\bEV\s?\d/,
  filete: /200|FILET/,
}

// ── Utilidades ───────────────────────────────────────────────────────────────

function aMs(t) {
  if (t == null || t === '') return null
  if (typeof t === 'number') return Number.isFinite(t) ? t : null
  if (t instanceof Date) return Number.isFinite(t.getTime()) ? t.getTime() : null
  if (typeof t.toMillis === 'function') return t.toMillis()
  if (typeof t.toDate === 'function') return t.toDate().getTime()
  if (typeof t._seconds === 'number') return t._seconds * 1000
  const n = new Date(t).getTime()
  return Number.isFinite(n) ? n : null
}

const normaliza = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()
const r1 = (n) => Math.round(n * 10) / 10

/** Hoja de Mantención del árbol (la clave del Jack-Knife), o null. */
function hojaMantencion(raw) {
  const m = matchImputacion(raw)
  return m.bucket === 'mantencion' && m.leaf ? m.leaf.label : null
}

/** Nombre corto de la máquina: «YAL EV 2» → «EV 2». */
const maquinaCorta = (n) => String(n || '').replace(/^YAL\s+/i, '').trim()

// ── 1 y 2. Disponibilidad y detenciones por máquina ─────────────────────────

/**
 * Disponibilidad técnica por máquina = producción ÷ (producción + fallas de
 * Mantención). Es la de `kpisMantencion.kpisDeMaquina`: lo planificado, lo
 * externo y lo sin imputar no la bajan, porque no son tiempo de equipo malo.
 * La disponibilidad OPERACIONAL (contra todo el tiempo del turno) va al lado,
 * para que nadie confunda una con otra en la reunión.
 */
function porMaquina({ machines, windowStart, windowEnd }) {
  const ventana = { start: new Date(aMs(windowStart)), end: new Date(aMs(windowEnd)) }
  const turnoMin = (ventana.end - ventana.start) / 60_000
  return (machines || []).map((m) => {
    const states = (m.states || []).map((s) => ({ ...s, startAt: new Date(aMs(s.startAt)), endAt: new Date(aMs(s.endAt)) }))
    const saneados = sanearStates(states, ventana)
    const k = kpisDeMaquina(saneados)
    const g = (cl) => k.grupos[cl] || { n: 0, sec: 0 }
    const minDe = (cl) => g(cl).sec / 60
    const planificadoMin = minDe('planificado')
    const tiempoDisponible = Math.max(0, turnoMin - planificadoMin)
    return {
      maquina: maquinaCorta(m.machineName),
      dispTecnicaPct: k.dispTecnicaPct == null ? null : r1(k.dispTecnicaPct),
      dispOperacionalPct: tiempoDisponible > 0 ? r1((k.uptimeMin / tiempoDisponible) * 100) : null,
      produccionMin: r1(k.uptimeMin),
      mttrMin: k.mttrMin == null ? null : r1(k.mttrMin),
      mtbfMin: k.mtbfMin == null ? null : r1(k.mtbfMin),
      // Detenciones. `n` de fallas = eventos encadenados (unidad del MTTR); el resto, filas de Shoplogix.
      mantencion: { n: k.eventosFalla.length, min: r1(minDe('falla')) },
      externo: { n: g('externo').n + g('excedido').n, min: r1(minDe('externo') + minDe('excedido')) },
      planificado: { n: g('planificado').n, min: r1(planificadoMin) },
      sinImputar: { n: g('sin-imputar').n, min: r1(minDe('sin-imputar')) },
      micro: { n: g('micro').n, min: r1(minDe('micro')) },
      eventosFalla: k.eventosFalla.map((e) => ({
        desdeMs: aMs(e.desde), hastaMs: aMs(e.hasta), min: r1(e.sec / 60), paros: e.paros,
        causas: e.causas, causaJK: e.causas.map(hojaMantencion).find(Boolean) || null,
      })),
    }
  })
}

function sumar(filas, campo) {
  return filas.reduce((a, f) => ({ n: a.n + f[campo].n, min: r1(a.min + f[campo].min) }), { n: 0, min: 0 })
}

function resumenDetenciones(maquinas) {
  const mantencion = sumar(maquinas, 'mantencion')
  const externo = sumar(maquinas, 'externo')
  const sinImputar = sumar(maquinas, 'sinImputar')
  const micro = sumar(maquinas, 'micro')
  const imputadasMin = mantencion.min + externo.min
  const total = imputadasMin + sinImputar.min
  return {
    imputadas: { n: mantencion.n + externo.n, min: r1(imputadasMin) },
    mantencion,
    externo,
    sinImputar,
    micro,
    // Cobertura de imputación sin micro detenciones: cuánto de lo no planificado tiene causa.
    coberturaPct: total > 0 ? Math.round((imputadasMin / total) * 100) : null,
  }
}

// ── 3 y 4. Bitácora: qué pasó y qué repuestos ───────────────────────────────

/** Mitad de cada banda de Mantención, para ubicar un evento sin hora. */
const MITAD_BANDA = { dia: '12:00', tarde: '20:00', noche: '04:00' }

/** Inicio y fin de un evento de la Bitácora en wall-clock-as-UTC. */
function tiemposEvento(ev) {
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(ev.fechaTurno || '') ? ev.fechaTurno : null
  if (!fecha) return null
  const hora = /^\d{2}:\d{2}$/.test(ev.horaInicio || '') ? ev.horaInicio : MITAD_BANDA[ev.banda] || null
  if (!hora) return null
  const aHora = (h) => {
    let t = Date.parse(`${fecha}T${h}:00Z`)
    // La banda tarde (16-00) arranca el día de `fechaTurno`; una hora de madrugada es del día siguiente.
    if (ev.banda === 'tarde' && Number(h.slice(0, 2)) < 12) t += DIA_MS
    return t
  }
  const desdeMs = aHora(hora)
  let hastaMs = /^\d{2}:\d{2}$/.test(ev.horaTermino || '') ? aHora(ev.horaTermino) : null
  if (hastaMs != null && hastaMs < desdeMs) hastaMs += DIA_MS
  if (hastaMs == null) hastaMs = desdeMs + (Number(ev.minutosParada) || 0) * 60_000
  return { desdeMs, hastaMs, sinHora: !ev.horaInicio }
}

/** ¿El texto del equipo nombra explícitamente OTRA familia de máquinas? */
function esDeOtraFamilia(planta, equipo) {
  const txt = normaliza(equipo)
  return Object.entries(FAMILIA).some(([p, re]) => p !== planta && FAMILIA[p] !== FAMILIA[planta] && re.test(txt) && !(FAMILIA[planta] && FAMILIA[planta].test(txt)))
}

/** Eventos de la Bitácora del turno: listos, dentro de la ventana y no de otra línea. */
function eventosDelTurno({ eventos, windowStart, windowEnd, planta }) {
  const t0 = aMs(windowStart)
  const t1 = aMs(windowEnd)
  return (eventos || [])
    .filter((ev) => ev && ev.estado !== 'borrador')
    .map((ev) => ({ ev, t: tiemposEvento(ev) }))
    .filter(({ ev, t }) => t && t.desdeMs >= t0 && t.desdeMs < t1 && !esDeOtraFamilia(planta, ev.equipo))
}

/** `jk:planta:turno:inicioMs` → inicioMs (o null). */
function inicioDeJkClave(clave, planta) {
  const m = /^jk:([^:]+):.*:(\d+)$/.exec(String(clave || ''))
  if (!m || (planta && m[1] !== planta)) return null
  return Number(m[2])
}

/** Primer renglón legible de un evento: título o descripción, corto. */
function textoEvento(ev) {
  const base = (ev.titulo && ev.titulo.trim()) || String(ev.descripcion || '').trim()
  const corto = base.replace(/\s+/g, ' ')
  return corto.length > 140 ? `${corto.slice(0, 137)}...` : corto
}

/**
 * Le asigna a cada falla de Shoplogix los eventos de la Bitácora que la
 * explican. Primero por `jkClave` (el técnico lo enlazó desde el Jack-Knife),
 * después por solape de horario ±15 min con un evento que detuvo o afectó.
 *
 * Cada evento va a UNA sola falla: si a la misma hora fallaron varias máquinas
 * (KNURO en EV 1, CORREAS en EV 2), el evento se queda con la que su texto
 * nombra (causa, después máquina) y, si no nombra ninguna, con la de mayor
 * solape. Sin esa regla el cambio de rodamiento del knuro aparecía también
 * como explicación de la falla de correas.
 */
function enlazarFallas({ maquinas, eventosTurno, planta }) {
  const fallas = []
  for (const m of maquinas) {
    for (const f of m.eventosFalla) {
      fallas.push({
        maquina: m.maquina,
        causa: f.causaJK || f.causas[0] || '(sin causa)',
        causaJK: f.causaJK,
        desdeMs: f.desdeMs,
        hastaMs: f.hastaMs,
        min: f.min,
        paros: f.paros,
        quePaso: [],
        repuestos: [],
      })
    }
  }
  const usados = new Set()
  for (const { ev, t } of eventosTurno) {
    const jk = inicioDeJkClave(ev.jkClave, planta)
    let candidatas
    if (jk != null) {
      candidatas = fallas.filter((f) => jk >= f.desdeMs - 2 * 60_000 && jk <= f.hastaMs)
    } else if (['con-parada', 'afecta-sin-detener'].includes(ev.impacto) && !t.sinHora) {
      candidatas = fallas.filter((f) => t.desdeMs <= f.hastaMs + MARGEN_ENLACE_MS && t.hastaMs >= f.desdeMs - MARGEN_ENLACE_MS)
    } else continue
    if (!candidatas.length) continue
    const txt = normaliza(`${ev.equipo} ${ev.titulo || ''} ${ev.descripcion || ''}`)
    const puntaje = (f) => {
      let p = 0
      if (normaliza(f.causa).split(/[^A-Z0-9]+/).some((w) => w.length >= 4 && txt.includes(w))) p += 2
      const num = (/(\d+)\s*$/.exec(f.maquina) || [])[1]
      if (num && new RegExp(`(EV|N|LINEA|MAQUINA)\\s*${num}\\b`).test(txt)) p += 1
      const solape = Math.min(t.hastaMs, f.hastaMs) - Math.max(t.desdeMs, f.desdeMs)
      return p * 1e12 + solape
    }
    const mejor = candidatas.reduce((a, f) => (puntaje(f) > puntaje(a) ? f : a))
    mejor.quePaso.push({ eventoId: ev.id, texto: textoEvento(ev), tecnico: ev.registradoPor || null, avisoSap: ev.avisoSap || null })
    mejor.repuestos.push(...(ev.repuestos || []))
    usados.add(ev.id)
  }
  fallas.sort((a, b) => b.min - a.min || a.desdeMs - b.desdeMs)
  // Lo que Mantención hizo y no corresponde a una falla (preventivos, ajustes, montajes).
  const otrosTrabajos = eventosTurno
    .filter(({ ev }) => !usados.has(ev.id))
    .map(({ ev, t }) => ({
      eventoId: ev.id,
      equipo: ev.equipo || '',
      tipo: ev.tipo === 'otro' ? ev.tipoOtro || 'otro' : ev.tipo,
      texto: textoEvento(ev),
      desdeMs: t.sinHora ? null : t.desdeMs,
      minutosParada: ev.impacto === 'con-parada' ? ev.minutosParada || 0 : 0,
      pendiente: !!ev.pendiente,
    }))
  return { fallas, otrosTrabajos }
}

/** Repuestos del turno sumados por código SAP, con el equipo donde se usaron. */
function repuestosDelTurno(eventosTurno) {
  const porCodigo = new Map()
  for (const { ev } of eventosTurno) {
    for (const r of ev.repuestos || []) {
      const codigo = String(r.codigoSAP || '').trim()
      if (!codigo) continue
      const x = porCodigo.get(codigo) || { codigoSAP: codigo, nombre: r.nombreComun || r.nombre || '', cantidad: 0, equipos: [] }
      x.cantidad += Number(r.cantidad) || 0
      const eq = String(ev.equipo || '').trim()
      if (eq && !x.equipos.includes(eq)) x.equipos.push(eq)
      porCodigo.set(codigo, x)
    }
  }
  return [...porCodigo.values()].sort((a, b) => b.cantidad - a.cantidad || a.codigoSAP.localeCompare(b.codigoSAP))
}

// ── 5. Recurrencia: Jack-Knife ──────────────────────────────────────────────

const restarDias = (dateKey, dias) => {
  const d = new Date(`${dateKey}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - dias)
  return d.toISOString().slice(0, 10)
}

/** Turnos válidos del Jack-Knife, ordenados (misma regla que `prepararTurnos` de la PWA). */
function turnosValidos(crudos) {
  return (crudos || [])
    .filter((t) => t && !/_Unscheduled$/.test(t.id) && t.jackKnife && t.jackKnife.uptimeMin > 0)
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

/** Cuadrantes por causa en un rango de turnos. Mismo cálculo que `calcularJackKnife` (vista imputadas). */
function cuadrantes(turnos) {
  const acc = new Map()
  for (const t of turnos) {
    for (const [causa, , min] of t.jackKnife.eventos || []) {
      const x = acc.get(causa) || { ev: 0, min: 0 }
      x.ev++
      x.min += min
      acc.set(causa, x)
    }
  }
  const filas = [...acc.entries()]
  const N = filas.reduce((s, [, x]) => s + x.ev, 0)
  const D = filas.reduce((s, [, x]) => s + x.min, 0)
  const un = filas.length ? N / filas.length : 0
  const um = N ? D / N : 0
  const out = new Map()
  for (const [k, x] of filas) {
    const mttr = x.min / x.ev
    const q = x.ev > un ? (mttr > um ? 'amb' : 'cro') : (mttr > um ? 'agu' : 'ok')
    out.set(k, { ev: x.ev, min: r1(x.min), mttr: r1(mttr), q })
  }
  return out
}

/**
 * Para cada causa de Mantención del turno: en qué cuadrante del Jack-Knife
 * está en los últimos 30 días (hasta este turno) y en cuál estaba en los 30
 * días anteriores. Es la pregunta «¿se está repitiendo?» con el mismo criterio
 * que la card de la PWA, así el informe y la pantalla no se contradicen.
 */
function recurrencia({ turnosJK, shiftDocId, causas }) {
  const turnos = turnosValidos(turnosJK)
  const idx = turnos.findIndex((t) => t.id === shiftDocId)
  const hasta = idx >= 0 ? idx : turnos.length - 1
  if (hasta < 0) return { disponible: false, causas: [] }
  const fin = turnos[hasta].dateKey || turnos[hasta].id.slice(0, 10)
  const iniAhora = restarDias(fin, VENTANA_JK_DIAS - 1)
  const iniAntes = restarDias(fin, 2 * VENTANA_JK_DIAS - 1)
  const fecha = (t) => t.dateKey || t.id.slice(0, 10)
  const ahora = turnos.slice(0, hasta + 1).filter((t) => fecha(t) >= iniAhora)
  const antes = turnos.slice(0, hasta + 1).filter((t) => fecha(t) >= iniAntes && fecha(t) < iniAhora)
  const qAhora = cuadrantes(ahora)
  const qAntes = cuadrantes(antes)
  const lista = [...new Set(causas.filter(Boolean))].map((causa) => {
    const a = qAhora.get(causa) || null
    const b = qAntes.get(causa) || null
    let cambio = 'sin-historia'
    if (a && b) cambio = GRAVEDAD[a.q] > GRAVEDAD[b.q] ? 'empeoro' : GRAVEDAD[a.q] < GRAVEDAD[b.q] ? 'mejoro' : 'igual'
    else if (a && antes.length) cambio = 'nueva'
    return {
      causa,
      ahora: a && { ...a, etiqueta: CUADRANTE[a.q].etiqueta },
      antes: b && { ...b, etiqueta: CUADRANTE[b.q].etiqueta },
      cambio,
      frase: fraseRecurrencia(causa, a, b, cambio, antes.length > 0),
    }
  })
  // Primero lo que empeoró o apareció; después por minutos del mes.
  const orden = { empeoro: 0, nueva: 1, igual: 2, 'sin-historia': 3, mejoro: 4 }
  lista.sort((x, y) => orden[x.cambio] - orden[y.cambio] || ((y.ahora && y.ahora.min) || 0) - ((x.ahora && x.ahora.min) || 0))
  return { disponible: true, turnosAhora: ahora.length, turnosAntes: antes.length, causas: lista }
}

function fraseRecurrencia(causa, a, b, cambio, hayAntes) {
  if (!a) return `${causa}: sin eventos en el Jack-Knife de los últimos 30 días.`
  const base = `${causa}: ${a.ev} ${a.ev === 1 ? 'evento' : 'eventos'} y ${Math.round(a.min)} min en 30 días, ${CUADRANTE[a.q].etiqueta}`
  if (cambio === 'empeoro') return `${base}. Pasó de ${CUADRANTE[b.q].etiqueta} a ${CUADRANTE[a.q].etiqueta}.`
  if (cambio === 'mejoro') return `${base}. Mejoró: antes era ${CUADRANTE[b.q].etiqueta}.`
  if (cambio === 'igual') return `${base}, igual que los 30 días anteriores.`
  if (cambio === 'nueva') return `${base}. No aparecía en los 30 días anteriores.`
  return `${base}.${hayAntes ? '' : ' Sin historia previa para comparar.'}`
}

// ── 6. Acciones ─────────────────────────────────────────────────────────────

/**
 * Qué se está haciendo para que no se repita, por causa. Manda lo registrado:
 * acciones de los ACR (por `causaJK` o por un evento de la Bitácora enlazado a
 * la falla) y pendientes que dejó el turno. Si no hay nada, se dice, y se
 * agrega la acción que corresponde al cuadrante como SUGERIDA.
 */
function acciones({ fallas, recurrenciaCausas, acrs, eventosTurno, hoy }) {
  const porCausa = new Map()
  for (const f of fallas) {
    const k = f.causaJK || f.causa
    const x = porCausa.get(k) || { causa: k, maquinas: new Set(), min: 0, eventoIds: new Set() }
    x.maquinas.add(f.maquina)
    x.min += f.min
    f.quePaso.forEach((q) => x.eventoIds.add(q.eventoId))
    porCausa.set(k, x)
  }
  const filas = [...porCausa.values()].sort((a, b) => b.min - a.min).map((x) => {
    const rec = recurrenciaCausas.find((r) => r.causa === x.causa)
    const deAcr = (acrs || [])
      .filter((a) => a && (a.causaJK === x.causa || (a.eventoBitacoraIds || []).some((id) => x.eventoIds.has(id))))
      .flatMap((a) => (a.acciones || []).map((ac) => ({ ...ac, acrId: a.id })))
    const registradas = deAcr
      .filter((ac) => ac.estado === 'pendiente' || (ac.hechaEn && ac.hechaEn >= restarDias(hoy, 30)))
      .map((ac) => ({
        texto: ac.texto,
        responsable: ac.responsable || null,
        fechaLimite: ac.fechaLimite || null,
        estado: ac.estado,
        hechaEn: ac.hechaEn || null,
        vencida: ac.estado === 'pendiente' && !!ac.fechaLimite && ac.fechaLimite < hoy,
      }))
    const q = rec && rec.ahora ? rec.ahora.q : null
    return {
      causa: x.causa,
      maquinas: [...x.maquinas],
      minTurno: r1(x.min),
      registradas,
      sugerida: registradas.length === 0 && q && q !== 'ok' ? CUADRANTE[q].accion : null,
    }
  })
  // Todo lo que el turno dejó marcado como pendiente, esté o no enlazado a una falla.
  const pendientesTurno = (eventosTurno || []).filter(({ ev }) => ev.pendiente && !ev.cierre)
    .map(({ ev }) => ({ equipo: ev.equipo || '', texto: textoEvento(ev) }))
  return { porCausa: filas, pendientesTurno }
}

// ── Armado ──────────────────────────────────────────────────────────────────

/**
 * @param {object} p
 * @param {Array}  p.machines      docs de máquina del turno ({ machineName, states })
 * @param {*}      p.windowStart   inicio del turno (wall-clock-as-UTC)
 * @param {*}      p.windowEnd
 * @param {object} p.meta          { planta, areaLabel, turnoLabel, fechaLabel }
 * @param {string} p.shiftDocId
 * @param {Array}  [p.turnosJK]    docs padre de turnos: { id, dateKey, jackKnife }
 * @param {Array}  [p.eventosBitacora]  eventos de `bitacoraEventos` alrededor del turno
 * @param {Array}  [p.acrs]        docs de `rootCauseAnalysis`
 * @param {boolean}[p.bitacoraAplica]  false si la planta no lleva Bitácora (Yal)
 */
function construirInformeReunion({
  machines, windowStart, windowEnd, meta, shiftDocId,
  turnosJK = null, eventosBitacora = null, acrs = null, bitacoraAplica = true,
}) {
  const planta = meta && meta.planta
  const maquinas = porMaquina({ machines, windowStart, windowEnd })
  const detenciones = resumenDetenciones(maquinas)
  const eventosTurno = bitacoraAplica && eventosBitacora ? eventosDelTurno({ eventos: eventosBitacora, windowStart, windowEnd, planta }) : []
  const { fallas, otrosTrabajos } = enlazarFallas({ maquinas, eventosTurno, planta })
  const repuestos = repuestosDelTurno(eventosTurno)
  const causasTurno = fallas.map((f) => f.causaJK)
  const rec = turnosJK ? recurrencia({ turnosJK, shiftDocId, causas: causasTurno }) : { disponible: false, causas: [] }
  const hoy = String(shiftDocId || '').slice(0, 10)
  const acc = acciones({ fallas, recurrenciaCausas: rec.causas, acrs, eventosTurno, hoy })

  // Lo que falta para que el informe responda completo. Se imprime al pie.
  const faltantes = []
  if (!bitacoraAplica) faltantes.push('Esta planta no lleva Bitácora: no hay qué pasó ni repuestos.')
  else if (!eventosBitacora) faltantes.push('No se pudo leer la Bitácora.')
  const sinRegistro = fallas.filter((f) => f.quePaso.length === 0).length
  if (bitacoraAplica && eventosBitacora && sinRegistro) {
    faltantes.push(`${sinRegistro} de ${fallas.length} fallas sin evento en la Bitácora.`)
  }
  if (detenciones.sinImputar.min >= 1) {
    faltantes.push(`${Math.round(detenciones.sinImputar.min)} min de detención sin imputar en Shoplogix.`)
  }
  if (!rec.disponible) faltantes.push('Sin historial del Jack-Knife para medir recurrencia.')
  const sinAccion = acc.porCausa.filter((c) => c.registradas.length === 0).length
  if (acrs && sinAccion) faltantes.push(`${sinAccion} causa(s) sin acción registrada (ACR).`)
  if (!acrs) faltantes.push('No se pudieron leer los ACR.')

  return {
    v: 1,
    meta,
    maquinas: maquinas.map(({ eventosFalla, ...resto }) => resto),
    detenciones,
    fallas,
    otrosTrabajos,
    repuestos,
    recurrencia: rec,
    acciones: acc,
    faltantes,
  }
}

module.exports = {
  construirInformeReunion,
  porMaquina,
  resumenDetenciones,
  tiemposEvento,
  eventosDelTurno,
  enlazarFallas,
  repuestosDelTurno,
  recurrencia,
  cuadrantes,
  acciones,
  esDeOtraFamilia,
  CUADRANTE,
}
