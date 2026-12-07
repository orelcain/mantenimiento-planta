/**
 * Monitor público de turno — payload en vivo para el link/QR sin sesión.
 *
 * Control de Producción necesita ver el avance de piezas de una línea
 * (caso de uso: la Baader 200 de Filete) sin entrar a Shoplogix ni tener
 * cuenta en la PWA. Un token UUID abre `/monitor/{token}`, que lee un único
 * doc público (`publicShiftMonitors/{token}`) con `allow read` acotado por
 * `expiresAt`. Solo lectura: el doc lo escribe SIEMPRE el Admin SDK.
 *
 * Por qué un espejo y no lectura directa de `shoplogix/**`: esa colección
 * exige `isNotAnonymous()` y abrirla expondría todos los turnos de todas las
 * plantas. El espejo publica SOLO los agregados del turno compartido, sin
 * comentarios de operador (texto libre que puede traer nombres o incidentes).
 *
 * Frescura: lo refresca el trigger del doc padre del turno, que el sync
 * reescribe cada ~5 min mientras el turno corre.
 *
 * Dos modos de link:
 *   - `shift` — sigue UN turno concreto. Sirve para compartir "el turno de
 *     ayer" y deja de moverse cuando ese turno termina.
 *   - `line`  — sigue el turno VIGENTE de la línea. Es el que se le deja fijo a
 *     Control de Producción: el mismo QR pegado en la pared vale mañana, porque
 *     en cada refresco el backend vuelve a resolver qué turno está corriendo
 *     (ver `resolveCurrentShiftDocId`).
 *
 * ⚠ Convención de tiempos (la misma del resto del módulo): los timestamps de
 * TURNO (`scheduledStart/End`, `effectiveStart/End`, intervals, states) son
 * wall-clock de planta guardado como UTC → se formatean con getUTC*. En
 * cambio `lastSyncAt` es UTC real. No mezclarlos.
 */

const shoplogixPolling = require('./shoplogix/polling')
const kpisMantencion = require('./shoplogix/kpisMantencion')
const { FieldPath } = require('firebase-admin/firestore')
const { conGrader, lineaDelEspejo, finGraderMs, inicioSiguiente } = require('./graderPublico')
const { conExtras, conImputaciones } = require('./imputacionesPublicas')

/**
 * ── Índice de turnos: la lista se lee UNA vez por refresco ──────────────────
 *
 * Siete funciones de este módulo necesitan "los turnos de la planta" y cada una
 * hacía su propio `listDocuments()` de la colección COMPLETA — que Firestore
 * cobra a una lectura por documento devuelto. Con ~400 turnos acumulados y
 * hasta 12 `buildMonitorLive` por patch, un solo refresco costaba ~4.000
 * lecturas, y el trigger corre ~2 veces por minuto: 6-7 MILLONES de lecturas al
 * día. Fue el 64% de la factura GCP de agosto 2026 (CLP 45.000 solo en reads).
 *
 * El índice materializa esa lista una vez, acotada por rango de id (los ids
 * son `YYYY-MM-DD_Turno`, así que el rango por documentId equivale a un rango
 * de fechas), y viaja por parámetro a todo el árbol de builders. 45 días = la
 * ventana de `buildShiftStats`, la más ancha de todas.
 *
 * ⚠ Trae los DATOS del doc padre, no solo los ids: la mitad de los consumidores
 * hacía después un `getAll` de los mismos docs. Con el índice, ambos pasos son
 * una sola query.
 *
 * ⚠ Todos los consumidores conservan su camino LEGADO (listDocuments + getAll)
 * cuando no reciben índice: los llamadores esporádicos (creación manual de un
 * link, brief de fin de turno) no lo necesitan, y los stubs de los tests no
 * implementan `where`.
 */
const SHIFT_INDEX_LOOKBACK_DAYS = 45

async function loadShiftIndex(db, plantSlug, nowWall = shoplogixPolling.toChileWall(new Date())) {
  const desde = shiftDateKey(nowWall, -SHIFT_INDEX_LOOKBACK_DAYS)
  const snap = await db.collection(`shoplogix/${plantSlug}/shifts`)
    .where(FieldPath.documentId(), '>=', desde)
    .get()
  const entries = snap.docs.map(d => ({ id: d.id, data: d.data() }))
  return { plantSlug, desde, entries, byId: new Map(entries.map(e => [e.id, e])) }
}

const COLLECTION = 'publicShiftMonitors'

/** Versión vigente del desglose de tiempos (`timeBreakdown.tbv`). Ver buildMonitorLive. */
const TBV = 3
/**
 * Versión de la clasificación de causas de `live.mantencion` (fallas, MTTR, disponibilidad). 2 = árbol oficial de
 * imputación (29-10-2026, #1359: FALLA OPERACIONAL, ATASCAMIENTO… dejaron de contarse como Mantención). Un turno del
 * historial medido con otra versión se rearma, si no «Anterior» mostraría para siempre las fallas viejas.
 */
const MANT_CLASIF = 2

/** Intervalo de producción de Shoplogix: 5 minutos fijos. */
const INTERVAL_MIN = 5
/**
 * Tope de tramos de la serie. 192 × 5 min = 16 h: alcanza para un turno
 * completo con su cola fuera de horario.
 *
 * Estaba en 48 (4 h) y recortaba el gráfico por delante: el turno del 10-ago
 * arrancó 07:55 y el eje decía "12:30–16:25", como si la mañana no hubiera
 * existido. El gráfico tiene que cubrir el turno entero o engaña.
 */
const SERIES_MAX_POINTS = 192
/** Ventana "reciente" para la cadencia instantánea. */
const RECENT_INTERVALS = 6   // 30 min
/** Tope de detenciones ubicadas que se publican por turno (un turno real trae ~70). */
const STOP_EVENTS_MAX = 300
/** Comentarios que viajan en el doc. Son 2-3 por turno; 20 es techo de sobra. */
const COMMENTS_MAX = 20
/** Tramos vacíos que se agregan al final para que quepan los últimos paros (1 h). */
const SERIES_TAIL_MAX = 12

/** Timestamp de Firestore / Date / string / número → Date. null si no se puede. */
/**
 * Fecha en el formato compacto de los comentarios viejos: "20260202T220000.000".
 * `new Date()` no lo parsea, y sin esto esos comentarios quedaban sin ubicar.
 */
function parseCompacto(v) {
  if (typeof v !== 'string') return null
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})/.exec(v)
  if (!m) return null
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]))
  return Number.isNaN(d.getTime()) ? null : d
}

function toDate(v) {
  if (!v) return null
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v
  if (typeof v.toDate === 'function') {
    const d = v.toDate()
    return Number.isNaN(d.getTime()) ? null : d
  }
  const d = new Date(v)
  return Number.isNaN(d.getTime()) ? null : d
}

const iso = (d) => (d ? d.toISOString() : null)

/** Etiqueta corta del modelo, espejo de `machineShortLabel` de la PWA. */
function modelLabel(type) {
  switch (type) {
    case 'baader_142': return 'Baader 142'
    case 'baader_200': return 'Baader 200'
    case 'marel_hg':   return 'Marel HG'
    case 'knuro':      return 'Knuro'
    default:           return ''
  }
}

/**
 * Estado actual de una máquina a partir de sus states.
 *
 * `isCurrent` lo marca Shoplogix en el state vigente al momento del sync. Si
 * ningún state lo trae (turno cerrado, o sync que llegó entre estados) se cae
 * al último state por tiempo, que es lo que el operador vería en la pantalla.
 */
function currentStateOf(states) {
  if (!Array.isArray(states) || states.length === 0) return null
  const ordered = [...states].sort((a, b) => {
    const aMs = toDate(a.startAt)?.getTime() ?? 0
    const bMs = toDate(b.startAt)?.getTime() ?? 0
    return aMs - bMs
  })
  return ordered.find(s => s.isCurrent === true) ?? ordered[ordered.length - 1]
}

/**
 * ¿Este state es el relleno "Planned Downtime" de fuera del turno?
 *
 * Shoplogix rellena con él las horas que la ventana de consulta captura de más
 * (la planta simplemente no estaba operando). No es una detención de la línea:
 * meterlo en el denominador del "% produciendo" lo hunde solo, y listarlo entre
 * las detenciones del turno hace que el primer lugar del ranking sea "no
 * estábamos trabajando". Visto en vivo el 10-ago: el % cayó de 72% a 58% al
 * entrar 2 h 41 min de Planned Downtime posteriores al cierre.
 */
function esPlannedDowntime(state) {
  return /planned\s*downtime/i.test(String(state?.reason || '')) ||
         /planned\s*downtime/i.test(String(state?.name || ''))
}

/**
 * ¿Este paro es PLANIFICADO (reglamentario) o RECUPERABLE?
 *
 * La distinción es el corazón del "¿se puede llegar a la cuota?". Sin ella, el
 * turno del 12-08 de Filete mostraba 86 min de detenciones grandes como si
 * fueran el problema — y 77 de esos 86 eran colación, reunión de inicio,
 * ejercicio compensatorio y detención programada. Confundirlos lleva a exigir
 * que se recupere un tiempo que por convenio no se recupera.
 *
 * Lista confirmada por Orel el 12-08. Se compara sin tildes ni mayúsculas
 * porque Shoplogix escribe las causas a mano y ya varían entre turnos.
 *
 * La lista vive en `lib/causasProgramadas.json` y la PWA importa ese MISMO
 * archivo (`esProgramada` en `cascadaPerilla.ts`). La tabla
 * `__tests__/fixtures/causasProgramadas.casos.json` la corren las dos pruebas
 * de paridad (aquí y en vitest): si las reglas se separan, el monitor y la
 * cascada vuelven a dar minutos programados distintos (fue 56 contra 64 min).
 */
const CAUSAS_PLANIFICADAS = require('./lib/causasProgramadas.json')

function esParoPlanificado(reason) {
  /*
   * ⚠ Los espacios INTERNOS también se colapsan. Shoplogix manda
   * "EJERCICIO  COMPENSATORIO" con dos espacios (visto en el turno del 12-08) y
   * sin esto la causa caía en "recuperable" — o sea, se le exigía a la línea
   * recuperar un ejercicio de pausa activa.
   */
  const r = normShiftName(reason).replace(/\s+/g, ' ')
  if (!r) return false
  return CAUSAS_PLANIFICADAS.some(c => r.includes(c))
}

/** 'produciendo' | 'detenida' | 'sin-datos' según el state vigente. */
function statusOf(state) {
  if (!state) return 'sin-datos'
  return state.type === 'uptime' ? 'produciendo' : 'detenida'
}

/*
 * El margen NO es cosmético: en Filete el `scheduledEnd` se deriva del ÚLTIMO
 * intervalo sincronizado, o sea que va corriendo detrás del reloj y siempre
 * queda unos minutos en el pasado. Sin margen, un turno en plena producción se
 * anunciaba como "cerrado" (10-ago: fin derivado 14:36, línea produciendo 14:40).
 */
const CLOSE_MARGIN_MS = 30 * 60 * 1000

/**
 * ¿El turno se puede sellar como cerrado?
 *
 * Pasado el horario (+margen), se sella si ninguna máquina produce O si el
 * último dato de producción es más viejo que el margen. La segunda pata evita
 * el turno zombie: el state vigente no se reescribe cuando Shoplogix deja de
 * mandar datos, así que un turno cuyo final fue uptime quedaba "produciendo"
 * para siempre — el 26-08 en Chonchi la pantalla seguía pronosticando hora
 * extra 2 h 30 min después del último pescado.
 */
function esTurnoSellado({ nowWallMs, scheduledEndMs, hayProduciendo, ultimaProdMs, margenMs = CLOSE_MARGIN_MS }) {
  if (scheduledEndMs == null) return false
  if (nowWallMs <= scheduledEndMs + margenMs) return false
  if (!hayProduciendo) return true
  return ultimaProdMs == null || nowWallMs - ultimaProdMs > margenMs
}

/** dateKey (wall-clock de planta) desplazado `n` días. */
function shiftDateKey(nowWall, n) {
  const d = new Date(nowWall.getTime() + n * 86_400_000)
  return d.toISOString().slice(0, 10)
}

/**
 * Resuelve qué turno está vigente en una línea AHORA. Es el corazón del modo
 * `line`: gracias a esto el mismo link sirve mañana sin regenerarlo.
 *
 * Cómo elige, en orden:
 *   1. El turno cuya ventana contiene el reloj de planta (con 30 min de gracia
 *      al final, porque `scheduledEnd` se deriva del último intervalo
 *      sincronizado y siempre va unos minutos atrasado).
 *   2. Si ninguno lo contiene (estamos entre turnos), el último que YA empezó.
 *      Preferible a no mostrar nada: quien abre el QL a las 20:00 quiere ver
 *      cómo terminó el turno, no una pantalla vacía.
 *
 * Solo mira los dateKey de hoy y ayer: un turno noche que arranca 21:30 queda
 * archivado bajo el día en que arrancó, así que a las 02:00 el vigente es de
 * "ayer". Se leen 2-6 docs padre; nada de subcolecciones.
 *
 * ⚠ Se resuelve SIEMPRE de nuevo, nunca se adopta el turno que disparó el
 * trigger: el re-sync móvil reescribe padres de ayer y de hace 2-3 días, y
 * adoptarlos haría saltar el monitor a un turno viejo.
 *
 * @returns {Promise<string|null>} shiftDocId, o null si la línea no tiene turnos recientes.
 */
async function resolveCurrentShiftDocId(db, plantSlug, nowWall = shoplogixPolling.toChileWall(new Date()), index = null) {
  const wanted = new Set([shiftDateKey(nowWall, 0), shiftDateKey(nowWall, -1)])

  let docs
  if (index) {
    docs = index.entries
      .filter(e => wanted.has(e.id.slice(0, 10)))
      .map(e => ({ id: e.id, exists: true, data: () => e.data }))
  } else {
    const refs = await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()
    const candidates = refs.filter(r => wanted.has(r.id.slice(0, 10)))
    if (candidates.length === 0) return null
    docs = await db.getAll(...candidates)
  }
  const parsed = []
  for (const snap of docs) {
    if (!snap.exists) continue
    const d = snap.data() || {}
    const start = toDate(d.scheduledStart)
    const end = toDate(d.scheduledEnd)
    if (!start) continue
    const pieces = (d.machines || []).reduce((a, m) => a + (m.totalCycles || 0), 0)
    const esUnscheduled = /unscheduled/i.test(d.shiftId || snap.id)
    parsed.push({ id: snap.id, start, end, pieces, esUnscheduled })
  }
  if (parsed.length === 0) return null

  // `Unscheduled` NO es un turno: es el bucket de las horas entre turnos, y
  // desde que el monitor rescata las piezas fuera de horario, su producción ya
  // se suma al turno real. Elegirlo como "vigente" mostraba esas piezas dos
  // veces y con la etiqueta equivocada — visto en producción el 10-ago: ganó
  // `Unscheduled` con 623 pz mientras el `Turno Dia` real llevaba 4.915.
  //
  // Solo se acepta como último recurso, cuando la línea no tiene NINGÚN turno
  // con nombre en hoy/ayer y aun así hubo proceso: mejor mostrar producción mal
  // etiquetada que una pantalla vacía teniendo datos.
  const conNombre = parsed.filter(p => !p.esUnscheduled)
  const elegibles = conNombre.length > 0
    ? conNombre
    : parsed.filter(p => p.pieces >= 50)
  if (elegibles.length === 0) return null

  const nowMs = nowWall.getTime()
  const GRACE_MS = 30 * 60 * 1000

  const vigente = elegibles
    .filter(p => p.start.getTime() <= nowMs && (!p.end || nowMs <= p.end.getTime() + GRACE_MS))
    .sort((a, b) => b.start.getTime() - a.start.getTime())[0]
  if (vigente) return vigente.id

  const yaEmpezados = elegibles
    .filter(p => p.start.getTime() <= nowMs)
    .sort((a, b) => b.start.getTime() - a.start.getTime())
  return yaEmpezados[0]?.id ?? null
}

/** Minutos entre `t` y la ventana [start, end]; 0 si cae dentro. */
function distanciaA(t, ventana) {
  if (!ventana?.start || !ventana?.end) return Number.POSITIVE_INFINITY
  const s = ventana.start.getTime()
  const e = ventana.end.getTime()
  if (t >= s && t < e) return 0
  return t < s ? s - t : t - e
}

/**
 * Máximo hueco entre el turno y su cola para considerarla CONTINUA.
 *
 * La cola es la misma jornada que siguió de largo, no cualquier producción del
 * día. Regla de Orel (11-ago-2026): "solo si las piezas son continuas al turno,
 * no sumarle piezas de otro tiempo horas después".
 *
 * 90 min, medido contra los casos reales: Filete cerró 15:30 y la cola arrancó
 * 15:40 (10 min); en Chonchi las colas arrancan en el mismo minuto del cierre; y
 * Yal 10-jul entró a las 14:05 para un turno que arrancaba 15:15 (65 min) — con
 * 1 h se perdían 2.296 piezas de arranque anticipado REAL por cinco minutos.
 * Lo que la regla debe excluir está a otra escala: el bloque de las 07:15 que el
 * turno noche de Chonchi se llevaba está a 14 h.
 *
 * ⚠ Mismo número que `MAX_CONTINUIDAD_MS` de `graderUnscheduledAttribution.ts`
 * (la matriz). Si cambia uno, cambia el otro: son la misma regla y dos pantallas
 * del mismo turno no pueden dar números distintos.
 */
const MAX_CONTINUIDAD_MS = 90 * 60 * 1000

/**
 * Una cola larga tiene que estar PEGADA al turno. Con un hueco real de sensor
 * antes y horas de duración, no es la jornada que siguió de largo: es OTRO turno
 * que Shoplogix no tiene configurado.
 *
 * Chonchi 26-sep-2026: el Turno 2 cerró 15:00 (última pieza 15:15) y a las 16:15
 * arrancó un turno EXTRAORDINARIO hasta las 22:55, 9.553 piezas. Con la
 * continuidad sola (60 min ≤ 90) se colgó entero del Turno 2 y el brief anunció
 * 22.768 pz y "meta cumplida" para un turno que hizo 13.215 de 15.000.
 *
 * Dos medidas, las mismas que `graderUnscheduledAttribution.ts`:
 *   · hasta 2 h un bloque puede ser cola aunque haya hueco (Filete 15:40→16:30,
 *     Yal 14:05→15:15 anticipado);
 *   · pegado al cierre (≤ 15 min, el corte de tramo) dura lo que dure.
 */
const MAX_DURACION_COLA_SUELTA_MS = 2 * 60 * 60 * 1000
const HUECO_PEGADO_MS = 15 * 60 * 1000

/**
 * Minutos entre un TRAMO [ini, fin] y una ventana; 0 si se solapan.
 *
 * Se mide de borde a borde, no desde el inicio del tramo: un bloque que corre
 * 07:00→07:30 antes de un turno que arranca 08:00 está a 30 min de él, no a 60.
 * Medirlo desde el inicio descartaba arranques anticipados legítimos.
 */
function distanciaTramo(tramo, ventana) {
  if (!ventana?.start || !ventana?.end) return Number.POSITIVE_INFINITY
  const s = ventana.start.getTime()
  const e = ventana.end.getTime()
  if (tramo.end > s && tramo.start < e) return 0
  return tramo.end <= s ? s - tramo.end : tramo.start - e
}

/**
 * ¿El tramo en `t` es la cola de ESTE turno?
 *
 * Dos condiciones, y hacen falta las dos:
 *   1. CONTINUIDAD — pegado al turno (≤ 30 min). Sin esto, en un día de un solo
 *      turno se le colgaba cualquier producción, por lejos que estuviera.
 *   2. CERCANÍA — ningún otro turno del día está más cerca. Si el tramo cae
 *      DENTRO de otro turno, es de ese otro: ya lo tiene contado en su doc.
 *
 * ⚠ Un tramo va a UN turno, nunca a dos ni a ninguno. Por eso el empate se
 * desempata en vez de descartarse (descartarlo perdía las piezas): gana el turno
 * que ya CERRÓ, porque una cola es la continuación de lo que se estaba haciendo,
 * no el adelanto de lo que viene. Como la regla solo mira los bordes, los dos
 * turnos llegan a la misma conclusión aunque se evalúen por separado.
 */
function esColaDeEsteTurno(tramo, ventanaTurno, otrasVentanas) {
  const propia = distanciaTramo(tramo, ventanaTurno)
  if (propia > MAX_CONTINUIDAD_MS) return false
  // Con hueco de sensor, solo una cola corta. Larga y suelta = otro turno.
  // (Acá `end` ya es el FIN del último intervalo, ver agruparTramos.)
  if (propia > HUECO_PEGADO_MS && tramo.end - tramo.start > MAX_DURACION_COLA_SUELTA_MS) return false
  const yaCerro = (v) => Boolean(v?.end) && tramo.start >= v.end.getTime()
  return otrasVentanas.every((v) => {
    const otra = distanciaTramo(tramo, v)
    if (propia !== otra) return propia < otra
    return yaCerro(ventanaTurno) && !yaCerro(v)
  })
}

/** Corte entre dos tramos de producción fuera de turno. */
const OUTSIDE_GAP_MS = 15 * 60 * 1000

/**
 * Piezas mínimas para que un tramo fuera de turno cuente como producción.
 *
 * Bajo esto es ruido: higiene, prueba de línea, giro en vacío. Caso real que
 * fijó el umbral — el 10-ago Filete tenía 6 piezas sueltas a las 06:10, hora y
 * media antes del turno, mientras el tramo posterior al cierre eran 617 piezas
 * de producción de verdad.
 *
 * Es un umbral y no la regla dura "ignorar todo lo anterior al turno" a
 * propósito: el arranque anticipado REAL existe y ya costó un fix entero
 * (turnos que empezaban antes de las 08:00 perdían sus primeros ciclos). Con
 * umbral, 6 piezas se descartan y 300 se cuentan.
 */
const OUTSIDE_MIN_PIECES = 20

/**
 * Tramos de operación de TODAS las máquinas juntas, cortando cuando pasa más de
 * `gapMs` sin una sola pieza. Se usa como denominador de la cadencia: mide el
 * tiempo en que la línea estuvo corriendo, no el reloj entre la primera y la
 * última pieza del día.
 */
function agruparTramosPorGap(machines, gapMs) {
  const ivs = []
  for (const m of machines) {
    for (const iv of m.intervals || []) {
      if ((iv.cycles || 0) <= 0) continue
      const s = toDate(iv.startAt)
      const e = toDate(iv.endAt)
      if (s && e) ivs.push({ s: s.getTime(), e: e.getTime() })
    }
  }
  ivs.sort((a, b) => a.s - b.s)

  const tramos = []
  for (const iv of ivs) {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && iv.s - ultimo.end <= gapMs) ultimo.end = Math.max(ultimo.end, iv.e)
    else tramos.push({ start: iv.s, end: iv.e })
  }
  return tramos
}

/** Agrupa intervals en tramos contiguos (corte cuando hay más de GAP sin piezas). */
function agruparTramos(intervals) {
  const orden = intervals
    .map(iv => ({ iv, s: toDate(iv.startAt)?.getTime(), e: toDate(iv.endAt)?.getTime() }))
    .filter(x => Number.isFinite(x.s) && Number.isFinite(x.e))
    .sort((a, b) => a.s - b.s)

  const tramos = []
  for (const x of orden) {
    const ultimo = tramos[tramos.length - 1]
    if (ultimo && x.s - ultimo.end <= OUTSIDE_GAP_MS) {
      ultimo.end = Math.max(ultimo.end, x.e)
      ultimo.pieces += x.iv.cycles || 0
      ultimo.intervals.push(x.iv)
    } else {
      tramos.push({ start: x.s, end: x.e, pieces: x.iv.cycles || 0, intervals: [x.iv] })
    }
  }
  return tramos
}

/**
 * Recupera la producción que Shoplogix dejó FUERA de la ventana del turno.
 *
 * El problema, con datos del 10-ago-2026 en Filete: el turno estaba definido
 * 07:45→15:30 y así se cerró, pero la línea siguió procesando hasta las 16:27.
 * Esas 623 piezas (más las del arranque anticipado de las 06:10) fueron a parar
 * al doc `Unscheduled`, y el monitor mostraba 4.410 cuando la jornada real
 * habían sido ~5.033. Para Control de Producción eso es plata que no aparece.
 *
 * Qué se rescata: los intervals/states de los docs `Unscheduled` del MISMO día
 * cuyo turno MÁS CERCANO sea el que se está mostrando.
 *
 * ⚠⚠ La cercanía es lo que hace correcta la atribución, y faltaba: bastaba con
 * "no cae dentro de la ventana de ningún turno", así que CUALQUIER turno del día
 * se quedaba con TODAS las colas del día. Caso real Chonchi 10-ago-2026: el
 * turno noche (21:15→05:00) sumaba 1.317 piezas ajenas —1.048 de las 07:15, que
 * son la cola del turno que cerró a esa hora, y 269 de las 17:00, del turno de
 * día— y mostraba 13.487 en vez de 12.170. Se veía hasta en el gráfico: una
 * barra a las 7 de la mañana dentro de un turno que arrancó a las 21:30.
 *
 * Mismo criterio que la matriz (`attributeUnscheduledCycles`): el turno adyacente
 * más cercano se lleva el tramo. Así las cuatro superficies coinciden.
 *
 * @returns {Promise<Map<string, {intervals: Array, states: Array, pieces: number}>>}
 */
async function loadOutsideShiftProduction(db, plantSlug, shiftDocId, ventanaTurno, yaContados = new Map(), index = null) {
  const dateKey = shiftDocId.slice(0, 10)
  const extras = new Map()

  /*
   * El `Unscheduled` de un día cubre 06:00 → 06:00 del siguiente, así que lo
   * suelto ANTERIOR a las 06:00 del día D vive en el doc de D-1. Un turno que
   * arranca a medianoche tiene su arranque anticipado ahí, no en el de su día.
   *
   * Chonchi 15-nov-2026 (domingo): la línea partió 22:10, casi dos horas antes
   * del «Turno 1 Lunes» de las 00:00. Mirando solo el `Unscheduled` del mismo
   * dateKey esas piezas no eran de nadie: `bloquesDelSensor` se las daba al
   * turno del lunes como arranque (compara contra los días ADYACENTES) y este
   * rescate nunca las veía. Ahora los dos miran lo mismo, igual que la matriz
   * (`graderUnscheduledAttribution.ts`).
   *
   * Compiten los turnos con nombre de D-1, D y D+1: sin los vecinos, un turno
   * se llevaría la cola del anterior o el arranque del siguiente.
   */
  const diaMs = Date.parse(`${dateKey}T00:00:00Z`)
  const diaDe = (n) => new Date(diaMs + n * 86_400_000).toISOString().slice(0, 10)
  const ayer = diaDe(-1)
  const vecinos = new Set([ayer, dateKey, diaDe(1)])
  const delEntorno = (id) => id !== shiftDocId && vecinos.has(id.slice(0, 10))

  let snaps
  // El índice solo cubre su ventana: para un turno más viejo (link `shift` de
  // hace meses) se cae al camino legado, que no tiene límite de fecha.
  if (index && ayer >= index.desde) {
    snaps = index.entries
      .filter(e => delEntorno(e.id))
      .map(e => ({ id: e.id, exists: true, data: () => e.data }))
  } else {
    const refs = await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()
    const cercanos = refs.filter(r => delEntorno(r.id))
    snaps = cercanos.length > 0 ? await db.getAll(...cercanos) : []
  }
  if (snaps.length === 0) return extras

  // Los OTROS turnos con nombre del entorno: son los que compiten por cada tramo.
  const otrasVentanas = []
  const unscheduled = []
  for (const snap of snaps) {
    if (!snap.exists) continue
    const d = snap.data() || {}
    const esUnscheduled = /unscheduled/i.test(d.shiftId || snap.id)
    if (esUnscheduled) {
      // El de D+1 no se lee: arranca a las 06:00 de mañana y el de D ya cubre
      // hasta las 08:00 de ese día. De D+1 solo compiten sus turnos con nombre.
      if (snap.id.slice(0, 10) <= dateKey) unscheduled.push({ id: snap.id, start: toDate(d.scheduledStart) })
    } else {
      otrasVentanas.push({ start: toDate(d.scheduledStart), end: toDate(d.scheduledEnd) })
    }
  }
  if (unscheduled.length === 0) return extras

  /*
   * ⚠⚠ Los dos `Unscheduled` se FUNDEN por máquina antes de decidir nada, y
   * cada minuto entra una sola vez. Sus ventanas se pisan: la cola 07:15→08:00
   * del «Turno 1 Lunes» está idéntica en el doc del domingo y en el del lunes
   * (medido: 09-nov, 21 tramos y 1.245 pz repetidos uno a uno; 02-nov, 983).
   * Leerlos por separado contaba esa cola dos veces, y partía en dos un bloque
   * que cruza las 06:00, con lo que cada mitad se juzgaba como cola distinta.
   * Ante dos lecturas del mismo minuto queda la más completa (el tramo en
   * curso solo crece; el doc de ayer se re-sincroniza una vez por hora).
   *
   * Los STATES no comparten rejilla y no se pueden deduplicar por hora: el doc
   * de ayer trae los del día entero SIN recortar —también los que caen dentro
   * de este mismo turno— y el de hoy los trae recortados a su arranque (09-nov:
   * ayer 07:13:42→07:23:27, hoy 07:15:00→07:23:27, el mismo uptime). Así que del
   * de ayer solo valen los que el de hoy no cubre y que no son del turno: en la
   * práctica, lo anterior al arranque. Sin esto el «% produciendo» de los lunes
   * subía entre 31 y 65 min por máquina de tiempo contado dos veces.
   */
  const inicioHoy = unscheduled.find(u => u.id.slice(0, 10) === dateKey)?.start?.getTime() ?? Number.POSITIVE_INFINITY
  const esDelTurno = (ms) => Boolean(ventanaTurno?.start && ventanaTurno?.end)
    && ms >= ventanaTurno.start.getTime() && ms < ventanaTurno.end.getTime()
  const fundidas = new Map()
  for (const { id } of [...unscheduled].sort((a, b) => a.id.localeCompare(b.id))) {
    const deAyer = id.slice(0, 10) < dateKey
    const ms = await db.collection(`shoplogix/${plantSlug}/shifts/${id}/machines`).get()
    ms.forEach(doc => {
      const m = doc.data() || {}
      const acc = fundidas.get(doc.id) || { intervals: new Map(), states: new Map() }
      for (const iv of m.intervals || []) {
        const s = toDate(iv.startAt)?.getTime()
        if (!Number.isFinite(s)) continue
        const previo = acc.intervals.get(s)
        if (!previo || (iv.cycles || 0) > (previo.cycles || 0)) acc.intervals.set(s, iv)
      }
      for (const st of m.states || []) {
        const s = toDate(st.startAt)?.getTime()
        if (!Number.isFinite(s)) continue
        if (deAyer && (s >= inicioHoy || esDelTurno(s))) continue
        const previo = acc.states.get(s)
        const fin = (x) => toDate(x.endAt)?.getTime() ?? 0
        if (!previo || fin(st) > fin(previo)) acc.states.set(s, st)
      }
      fundidas.set(doc.id, acc)
    })
  }

  {
    const maquinas = [...fundidas.entries()].map(([id, acc]) => ({
      id,
      data: () => ({ intervals: [...acc.intervals.values()], states: [...acc.states.values()] }),
    }))
    maquinas.forEach(doc => {
      const m = doc.data() || {}
      const yaEnElTurno = yaContados.get(doc.id) || new Set()
      const candidatos = (m.intervals || []).filter(iv => {
        if ((iv.cycles || 0) <= 0) return false
        const s = toDate(iv.startAt)
        if (!s) return false
        // Dedupe por timestamp, NO solo por la ventana declarada: el doc del
        // turno guarda intervals más allá de su propio `scheduledEnd` y
        // Shoplogix repite esos mismos minutos en `Unscheduled`. Verificado el
        // 10-ago en Filete: 15:30=47 y 15:35=65 estaban idénticos en los dos
        // docs, y filtrar solo por ventana los sumaba dos veces (112 piezas
        // infladas). El doble conteo es el peor error posible en esta pantalla:
        // nadie que mire el link tiene cómo detectarlo.
        if (yaEnElTurno.has(s.getTime())) return false
        // Lo que cae DENTRO de otro turno con nombre ya lo cuenta ese turno.
        return !otrasVentanas.some(v => distanciaTramo({ start: s.getTime(), end: s.getTime() + 1 }, v) === 0)
      })

      // La pertenencia se decide sobre el BLOQUE completo, no sobre cada
      // intervalo: es la cola de este turno o no lo es, entero. Y los tramos se
      // encadenan antes de decidir, porque la producción real viene con huecos:
      // Yal 10-jul son 2.296 piezas a las 14:05, 14:40 y 15:00 antes de un turno
      // que arrancó 15:15 — medido tramo a tramo, el primero se quedaba fuera.
      const utiles = agruparTramos(candidatos)
        // Solo los tramos con producción de verdad (ver OUTSIDE_MIN_PIECES).
        .filter(t => t.pieces >= OUTSIDE_MIN_PIECES)
      const cadenas = []
      for (const t of [...utiles].sort((a, b) => a.start - b.start)) {
        const ult = cadenas[cadenas.length - 1]
        if (ult && t.start - ult.end <= MAX_CONTINUIDAD_MS) {
          ult.end = Math.max(ult.end, t.end)
          ult.tramos.push(t)
        } else {
          cadenas.push({ start: t.start, end: t.end, tramos: [t] })
        }
      }
      const tramos = cadenas
        .filter(c => esColaDeEsteTurno(c, ventanaTurno, otrasVentanas))
        .flatMap(c => c.tramos)

      /*
       * El state VIGENTE del día se publica APARTE de los rescatados, incluso
       * cuando no hay cola que rescatar (el dedupe por `yaContados` puede dejar
       * `tramos` vacío porque el doc del turno ya trae esos mismos minutos).
       * Cuando el turno termina, Shoplogix escribe la detención del cierre solo
       * en este bucket: sin esto la máquina quedaba congelada en su último
       * uptime — "produciendo" horas después del último pescado (26-08 Chonchi).
       * No entra a `states` (esos suman al % produciendo); solo dice el AHORA.
       */
      const vigente = [...(m.states || [])]
        .filter(st => {
          const s = toDate(st.startAt)
          return s && !otrasVentanas.some(v => distanciaA(s.getTime(), v) === 0)
        })
        .sort((a, b) => (toDate(a.startAt)?.getTime() ?? 0) - (toDate(b.startAt)?.getTime() ?? 0))
        .pop() ?? null
      const conVigente = (prev) => {
        if (vigente) {
          const nuevoMs = toDate(vigente.startAt)?.getTime() ?? 0
          const prevMs = prev.stateVigente ? (toDate(prev.stateVigente.startAt)?.getTime() ?? 0) : -1
          if (nuevoMs > prevMs) prev.stateVigente = vigente
        }
        return prev
      }

      if (tramos.length === 0) {
        extras.set(doc.id, conVigente(extras.get(doc.id) || { intervals: [], states: [], pieces: 0, stateVigente: null }))
        return
      }

      const intervals = tramos.flatMap(t => t.intervals)

      // Los states solo se rescatan si SOLAPAN un tramo con producción real.
      // Sin esta poda entraban las horas muertas del bucket `Unscheduled` (que
      // legítimamente dura casi todo el día) y el "% produciendo" se desplomaba
      // por tiempo en que la planta ni siquiera estaba operando.
      const states = (m.states || []).filter(st => {
        const s = toDate(st.startAt)
        const e = toDate(st.endAt)
        if (!s || !e) return false
        // Un state que cae dentro de otro turno es de ese turno: el solape con
        // un tramo rescatado no alcanza para traérselo.
        if (otrasVentanas.some(v => distanciaA(s.getTime(), v) === 0)) return false
        return tramos.some(t => e.getTime() > t.start && s.getTime() < t.end)
      })

      const prev = conVigente(extras.get(doc.id) || { intervals: [], states: [], pieces: 0, stateVigente: null })
      prev.intervals.push(...intervals)
      prev.states.push(...states)
      prev.pieces += intervals.reduce((a, iv) => a + (iv.cycles || 0), 0)
      extras.set(doc.id, prev)
    })
  }

  return extras
}

/**
 * Compone el payload público de un turno.
 *
 * @returns {Promise<object|null>} null si el turno no tiene máquinas sincronizadas.
 */
/**
 * Horario PROGRAMADO del turno y su cuota, desde `graderModuleConfigs`.
 *
 * ⚠ No confundir con el `scheduledEnd` que ya viaja en `live`: ese se deriva
 * del ÚLTIMO intervalo sincronizado, o sea que va corriendo detrás del reloj y
 * siempre queda unos minutos en el pasado (la nota de `shiftClosed` lo explica).
 * Sirve para "hasta cuándo hay datos", NO para "cuánto falta para el cierre":
 * con él, el tiempo restante da siempre ~0 y no se puede recomendar un ritmo.
 *
 * Devuelve `{ plannedEnd: Date|null, quotaPieces: number|null }`.
 */
/**
 * Cierre APRENDIDO de los turnos anteriores con el mismo nombre.
 *
 * Es el camino por defecto, y a propósito: pedirle a alguien que cargue a mano
 * el horario de cada turno de cada línea envejece mal — la semana que Filete
 * pase a tener turno día Y tarde, la config quedaría vieja sin que nadie se
 * entere y el monitor recomendaría contra un cierre que ya no existe. Los
 * turnos ya cerrados sí dicen la verdad: su `effectiveEnd` quedó fijo en la
 * última pieza real.
 *
 * Se toma la MEDIANA de la hora de cierre y no el promedio: un turno que se
 * cortó temprano por falta de materia prima no debe arrastrar la referencia.
 *
 * ⚠ Solo turnos con producción de verdad (`MIN_PIEZAS_HISTORIAL`): un turno de
 * 40 piezas que murió a los 20 minutos no dice a qué hora cierra ese turno.
 */
const HISTORIAL_TURNOS = 8
const MIN_PIEZAS_HISTORIAL = 200

async function inferShiftEndFromHistory(db, plantSlug, shiftId, scheduledStart, currentShiftDocId, index = null) {
  if (!shiftId || !scheduledStart) return null
  try {
    const esMismo = (id) =>
      id !== currentShiftDocId &&
      !/unscheduled/i.test(id) &&
      normShiftName(id.slice(11)) === normShiftName(shiftId)

    let snaps
    if (index) {
      snaps = index.entries
        .filter(e => esMismo(e.id))
        .sort((a, b) => b.id.localeCompare(a.id))
        .slice(0, HISTORIAL_TURNOS * 2)
        .map(e => ({ id: e.id, exists: true, data: () => e.data }))
    } else {
      const refs = await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()
      const mismos = refs.filter(r => esMismo(r.id))
      if (mismos.length === 0) return null

      // Los más recientes primero: el id arranca con el dateKey.
      mismos.sort((a, b) => b.id.localeCompare(a.id))
      snaps = await db.getAll(...mismos.slice(0, HISTORIAL_TURNOS * 2))
    }
    if (snaps.length === 0) return null

    /** Minutos desde medianoche del cierre de cada turno con producción real. */
    const cierres = []
    /*
     * Ritmo de cada turno pasado, en pz/min sobre el TIEMPO DE RELOJ de su
     * ventana efectiva — no sobre el uptime.
     *
     * La base importa: el ritmo requerido se calcula sobre los minutos de reloj
     * que faltan, y esos minutos van a incluir paradas igual que las incluyeron
     * los turnos anteriores. Medido sobre uptime, el histórico daría 11,5 pz/min
     * y el requerido 16 — dos números en bases distintas que no se pueden
     * comparar, que es lo que la pantalla invita a hacer.
     */
    const ritmos = []
    for (const snap of snaps) {
      if (!snap.exists) continue
      const d = snap.data() || {}
      const piezas = (d.machines || []).reduce((a, m) => a + (m.totalCycles || 0), 0)
      if (piezas < MIN_PIEZAS_HISTORIAL) continue
      const fin = toDate(d.effectiveEnd) ?? toDate(d.scheduledEnd)
      if (!fin) continue
      cierres.push(fin.getUTCHours() * 60 + fin.getUTCMinutes())

      const ini = toDate(d.effectiveStart) ?? toDate(d.scheduledStart)
      if (ini) {
        const min = (fin.getTime() - ini.getTime()) / 60_000
        if (min > 30) ritmos.push(piezas / min)
      }
      if (cierres.length >= HISTORIAL_TURNOS) break
    }
    /*
     * Con 2 muestras ya se da una referencia, y la pantalla dice cuántas son.
     * Un turno NUEVO (Shoplogix lo dará de alta solo, p. ej. "Turno 2" de
     * Filete cuando arranque el segundo turno) tardaría tres días en tener 3
     * muestras, y esos son justo los días en que nadie sabe a qué ritmo ir.
     * Con 1 sola no: un primer turno raro fijaría la referencia entera.
     */
    if (cierres.length < 2) return null

    cierres.sort((a, b) => a - b)
    const mid = Math.floor(cierres.length / 2)
    const medianaMin = cierres.length % 2 === 0
      ? Math.round((cierres[mid - 1] + cierres[mid]) / 2)
      : cierres[mid]

    const end = new Date(Date.UTC(
      scheduledStart.getUTCFullYear(), scheduledStart.getUTCMonth(), scheduledStart.getUTCDate(),
      Math.floor(medianaMin / 60), medianaMin % 60, 0, 0,
    ))
    if (end.getTime() <= scheduledStart.getTime()) end.setUTCDate(end.getUTCDate() + 1)

    // Mediana y mejor de los ritmos pasados. La mediana es "lo normal", el
    // mejor es "lo que esta línea demostró que puede" — el techo realista.
    let paceMedianCpm = null
    let paceBestCpm = null
    if (ritmos.length >= 2) {
      const ord = [...ritmos].sort((a, b) => a - b)
      const m = Math.floor(ord.length / 2)
      paceMedianCpm = ord.length % 2 === 0 ? (ord[m - 1] + ord[m]) / 2 : ord[m]
      paceBestCpm = ord[ord.length - 1]
    }
    return { end, muestras: cierres.length, paceMedianCpm, paceBestCpm, paceSamples: ritmos.length }
  } catch {
    return null
  }
}

/**
 * Cierre estimado a partir de la DURACIÓN típica de la línea, no de la hora.
 *
 * ⚠ Por qué hace falta: `inferShiftEndFromHistory` aprende la HORA de cierre de
 * los turnos con el mismo nombre, y eso no sirve para un tramo `Unscheduled`
 * —que además descarta a propósito—. En Filete el turno noche no está definido
 * en Shoplogix y su horario CAMBIA de un día para otro (17-08: 00:00→08:00;
 * 18-08: 21:00→05:00; el de día 09:00→17:00). La hora de cierre es distinta
 * cada vez; lo que se mantiene es cuánto DURA: los 11 turnos productivos de la
 * línea miden entre 449 y 461 min, con mediana 452 (7 h 32).
 *
 * Sumada al arranque real, esa mediana da 07:52 / 04:32 / 16:32 para los tres
 * casos de arriba — dentro de media hora de lo que dice la planta, y sin que
 * nadie tenga que configurar nada a diario.
 *
 * Devuelve null si no hay al menos MIN_MUESTRAS_DURACION turnos con producción
 * real: con menos, una duración rara fijaría la referencia entera.
 */
const MIN_MUESTRAS_DURACION = 4

async function inferShiftEndFromDuration(db, plantSlug, scheduledStart, currentShiftDocId, index = null) {
  if (!scheduledStart) return null
  try {
    /* Acá SÍ entran todos los nombres: se mide cuánto dura un turno de esta
       línea, no cuándo cierra uno que se llame igual. */
    const esOtro = (id) => id !== currentShiftDocId && !/unscheduled/i.test(id)

    let snaps
    if (index) {
      snaps = index.entries
        .filter(e => esOtro(e.id))
        .sort((a, b) => b.id.localeCompare(a.id))
        .slice(0, HISTORIAL_TURNOS * 2)
        .map(e => ({ id: e.id, exists: true, data: () => e.data }))
    } else {
      const refs = await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()
      const otros = refs.filter((r) => esOtro(r.id))
      if (otros.length === 0) return null
      otros.sort((a, b) => b.id.localeCompare(a.id))
      snaps = await db.getAll(...otros.slice(0, HISTORIAL_TURNOS * 2))
    }
    if (snaps.length === 0) return null

    const duraciones = []
    for (const snap of snaps) {
      if (!snap.exists) continue
      const d = snap.data() || {}
      const piezas = (d.machines || []).reduce((a, m) => a + (m.totalCycles || 0), 0)
      if (piezas < MIN_PIEZAS_HISTORIAL) continue
      const ini = toDate(d.effectiveStart) ?? toDate(d.scheduledStart)
      const fin = toDate(d.effectiveEnd) ?? toDate(d.scheduledEnd)
      if (!ini || !fin) continue
      const min = Math.round((fin.getTime() - ini.getTime()) / 60000)
      if (min > 60 && min < 16 * 60) duraciones.push(min)
    }
    if (duraciones.length < MIN_MUESTRAS_DURACION) return null

    duraciones.sort((a, b) => a - b)
    const m = Math.floor(duraciones.length / 2)
    const mediana = duraciones.length % 2 === 0
      ? Math.round((duraciones[m - 1] + duraciones[m]) / 2)
      : duraciones[m]

    const ini = toDate(scheduledStart)
    if (!ini) return null
    return { end: new Date(ini.getTime() + mediana * 60000), muestras: duraciones.length, duracionMin: mediana }
  } catch {
    return null
  }
}

/** "Turno Dia" y "Turno día" son el mismo turno: se comparan sin tildes. */
function normShiftName(s) {
  return String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

/** Tope del motivo publicado de una perilla, en caracteres (la PWA lo aplica al guardar; aquí se vuelve a aplicar). */
const MOTIVO_PERILLA_MAX = 60

/**
 * Una perilla de velocidad, saneada. Null si no es usable: sin un cpm positivo
 * o sin `desde` con fecha válida, no se publica. Salen `cpm`, `desde` y, solo si
 * hay texto, `motivo` (recortado y con tope de 60). Nunca `por`: el monitor público
 * no muestra quién anotó (el editor de admin lo lee de graderModuleConfigs).
 */
function normPerilla(v) {
  const cpm = Number(v?.cpm)
  const t = typeof v?.desde === 'string' ? Date.parse(v.desde) : NaN
  if (!(cpm > 0) || !Number.isFinite(t)) return null
  const motivo = typeof v?.motivo === 'string' ? Array.from(v.motivo.trim()).slice(0, MOTIVO_PERILLA_MAX).join('').trim() : ''
  return motivo ? { cpm, desde: v.desde, motivo } : { cpm, desde: v.desde }
}

/**
 * Perillas de velocidad por máquina del doc de la línea: `monitorPerillas` (la
 * vigente de cada máquina) y `monitorPerillasHistorial` (máx. 100, la más nueva al
 * final). Viajan en el payload porque el monitor público no puede leer
 * graderModuleConfigs. Solo admin las escribe: la regla está en firestore.rules.
 * `modo` (calibrado u óptimo) viene de `monitorUmbralARitmo`, que también es solo
 * admin. Sin el dato o con un valor desconocido, la respuesta va sin `modo` y la
 * PWA lo toma por calibrado. Null si la línea no tiene ninguna perilla ni modo.
 */
const MODOS_UMBRAL = ['calibrado', 'optimo']

function leerPerillas(data) {
  const actual = {}
  if (data?.monitorPerillas && typeof data.monitorPerillas === 'object') {
    for (const [machineId, v] of Object.entries(data.monitorPerillas)) {
      const p = normPerilla(v)
      if (p) actual[machineId] = p
    }
  }
  const historial = []
  if (Array.isArray(data?.monitorPerillasHistorial)) {
    for (const h of data.monitorPerillasHistorial) {
      const p = normPerilla(h)
      if (p && typeof h.machineId === 'string' && h.machineId) historial.push({ ...p, machineId: h.machineId })
    }
  }
  const modo = MODOS_UMBRAL.includes(data?.monitorUmbralARitmo?.modo) ? data.monitorUmbralARitmo.modo : null
  if (Object.keys(actual).length === 0 && historial.length === 0 && !modo) return null
  const perillas = { actual, historial: historial.slice(-100) }
  if (modo) perillas.modo = modo
  return perillas
}

async function loadPlannedShift(db, plantSlug, shiftId, scheduledStart) {
  const vacio = { plannedEnd: null, quotaPieces: null, setPoint: null, perillas: null, pesoPromedioKg: null, quotaOrigen: null }
  if (!shiftId || !scheduledStart) return vacio
  /*
   * Cada `plantSlug` del monitor es UNA línea, así que el id de config se
   * deriva sin arrastrar `plantLineId` por cuatro firmas. Mismo `configDocId`
   * que la PWA: la línea principal de Chonchi vive en 'global'.
   */
  const docId = { chonchi: 'global', yal: 'yal-eviscerado', filete: 'chonchi-filete' }[plantSlug]
  if (!docId) return vacio
  try {
    const snap = await db.doc(`graderModuleConfigs/${docId}`).get()
    if (!snap.exists) return vacio
    /*
     * El set point es de la LÍNEA, no del turno: se resuelve ANTES de buscar la
     * entrada de horario, para que la primera noche de un turno nuevo —sin
     * entrada todavía— no pierda también la referencia de máquina. Lo edita un
     * supervisor en la PWA; acá solo se valida que sea un número usable.
     */
    const spRaw = snap.data()?.monitorSetPoint
    const setPoint = spRaw && Number(spRaw.cpm) > 0
      ? {
        cpm: Number(spRaw.cpm),
        medidoEl: typeof spRaw.medidoEl === 'string' ? spRaw.medidoEl : null,
        metodo: typeof spRaw.metodo === 'string' ? spRaw.metodo : null,
        por: typeof spRaw.por === 'string' ? spRaw.por : null,
      }
      : null
    /*
     * Perillas por máquina: mismo doc y misma resolución que el set point, así que
     * se leen ANTES del horario, por la misma razón: la primera noche de un turno
     * nuevo no pierde la velocidad de la perilla.
     */
    const perillas = leerPerillas(snap.data())
    const schedule = snap.data()?.shiftSchedule
    if (!Array.isArray(schedule)) return { ...vacio, setPoint, perillas }
    /*
     * Comparación TOLERANTE de nombre de turno. Filete llama al suyo
     * "Turno Dia" y la config guarda "Turno día": comparando literal, Filete
     * nunca encontraba su horario. Es el mismo tropiezo que ya rompió antes la
     * comparación de turnos por nombre fijo — se normalizan tildes y mayúsculas.
     */
    // ̀-ͯ = los diacríticos que separa NFD. Escapado y no literal:
    // un archivo con otro encoding convertiría el rango en basura silenciosa.
    const entry = schedule.find(s => normShiftName(s?.shiftId) === normShiftName(shiftId))
    if (!entry) return { ...vacio, setPoint, perillas }

    const endH = Number(entry.endHour)
    const endM = Number(entry.endMinute ?? 0)
    if (!Number.isFinite(endH)) return vacio

    // Wall-clock, igual que el resto del monitor: se construye sobre el DÍA del
    // inicio y se suma un día si el turno cruza medianoche.
    const end = new Date(Date.UTC(
      scheduledStart.getUTCFullYear(), scheduledStart.getUTCMonth(), scheduledStart.getUTCDate(),
      endH, endM, 0, 0,
    ))
    if (end.getTime() <= scheduledStart.getTime()) end.setUTCDate(end.getUTCDate() + 1)

    /*
     * `quota` es `{ value, unit }` y la unidad importa: una cuota en KG no es
     * una meta de piezas y compararla contra los ciclos daría un disparate.
     * Solo se toma cuando viene en piezas.
     */
    const quota = Number(entry.quota?.value)
    const enPiezas = entry.quota?.unit === 'pieces'
    /*
     * El peso promedio del pescado, cargado a mano durante el turno.
     *
     * ⚠ Shoplogix cuenta CICLOS, no kilos: en todo el payload no hay un solo
     * campo de peso. Pero producción pide TONELADAS —"70 t", y cuántas piezas
     * son depende del calibre del día— y las toneladas reales salen del Excel
     * del Grader, que no es en vivo. Con este peso el monitor puede estimar en
     * vivo cuántas toneladas van y cuántas darían al cierre.
     */
    /*
     * ⚠ El peso es DEL TURNO, no del nombre de turno (Orel, 29-08): la entry
     * se reusa cada día y el peso del turno de ayer aparecía hoy como si
     * alguien lo hubiera medido. El vigente sale del ÚLTIMO registro del
     * historial DEL TURNO (filtrado abajo); el campo plano `pesoPromedioKg`
     * solo vale como legacy si su `pesoPromedioAt` cae dentro del turno
     * vigente (docs de antes del historial).
     */
    const pesoRaw = Number(entry.pesoPromedioKg)
    const pesoLegacyValido = (() => {
      if (!(Number.isFinite(pesoRaw) && pesoRaw > 0)) return false
      const at = new Date(entry.pesoPromedioAt ?? '')
      if (Number.isNaN(at.getTime())) return false
      const wall = shoplogixPolling.toChileWall(at)
      return wall.getTime() >= scheduledStart.getTime() - 90 * 60_000
    })()
    /*
     * El HISTORIAL del peso (Orel, 28-08): el calibre cambia durante el turno
     * y cada registro rige desde su hora. Acá se filtra al TURNO VIGENTE — la
     * entry es por nombre y arrastra registros del turno de ayer.
     *
     * ⚠ HUSOS: `at` viene en UTC REAL (lo escribió el cliente con
     * toISOString) y `scheduledStart` es wall-clock de planta sellado como
     * UTC. Se convierte con `toChileWall` ANTES de comparar — nunca comparar
     * las dos bases sin convertir. Se publica `atWall` para que la UI
     * formatee con getUTC* como el resto de las horas de turno.
     */
    const pesoRegistros = (Array.isArray(entry.pesoHistorial) ? entry.pesoHistorial : [])
      .map((r) => {
        const real = new Date(r?.at ?? '')
        const kg = Number(r?.pesoKg)
        if (Number.isNaN(real.getTime()) || !(kg > 0)) return null
        const wall = shoplogixPolling.toChileWall(real)
        /* `at` (UTC real) viaja como CLAVE del registro: es lo que permite
           eliminar o corregir uno puntual desde el monitor. */
        return { at: real.toISOString(), atWall: wall.toISOString(), pesoKg: kg }
      })
      .filter(Boolean)
      .filter((r) => Date.parse(r.atWall) >= scheduledStart.getTime() - 90 * 60_000)
      .sort((a, b) => Date.parse(a.atWall) - Date.parse(b.atWall))
      /* Registros CONSECUTIVOS con el mismo peso se colapsan al primero: el
         doble-guardado «por si acaso» (visto en vivo: dos 4.000 seguidos)
         mostraría dos tramos idénticos que se leen como error. */
      .filter((r, i, arr) => i === 0 || r.pesoKg !== arr[i - 1].pesoKg)
      .slice(0, 24)
    const origen = entry.quotaOrigen && Number(entry.quotaOrigen.toneladas) > 0
      ? {
        toneladas: Number(entry.quotaOrigen.toneladas),
        pesoPromedioKg: Number(entry.quotaOrigen.pesoPromedioKg) || null,
      }
      : null
    return {
      plannedEnd: end,
      setPoint,
      perillas,
      /* El vigente: último registro DEL turno; legacy solo si cae dentro. */
      pesoPromedioKg: pesoRegistros.length > 0
        ? pesoRegistros[pesoRegistros.length - 1].pesoKg
        : (pesoLegacyValido ? pesoRaw : null),
      pesoRegistros,
      quotaOrigen: origen,
      quotaPieces: enPiezas && Number.isFinite(quota) && quota > 0 ? quota : null,
      /*
       * `endPinned` lo marca quien fija el cierre A PROPÓSITO desde el monitor.
       * Sin él no se puede distinguir un horario cargado hace meses —que envejeció
       * y por eso el historial le gana— de una decisión que alguien acaba de
       * tomar mirando la pantalla, que sí tiene que mandar.
       */
      endPinned: entry.endPinned === true,
    }
  } catch {
    // La config es un extra: si no se puede leer, el monitor sigue igual.
    return vacio
  }
}

/**
 * @param {{parent: object, machines: Array}|null} fuente — un turno que NO existe
 *   como doc en Firestore: el bloque que marcó el sensor dentro de `Unscheduled`
 *   (ver `turnosDelSensor`). Trae su padre sintético y sus máquinas ya recortadas
 *   al bloque, así que no se lee nada ni se rescata cola: el bloque ES la jornada.
 */
/**
 * El cierre del horario oficial de Shoplogix para ESTE turno, o null.
 *
 * Coherente = fin posterior al inicio, duración de turno creíble (≤ 16 h) y
 * arranque a menos de 12 h del del doc — las mismas vallas que el sync usa para
 * no guardar la plantilla de otro día (`isOfficialScheduleSane`).
 */
function cierreOficialCoherente(parent, scheduledStart) {
  const ini = toDate(parent?.officialSchedule?.start)
  const fin = toDate(parent?.officialSchedule?.end)
  if (!ini || !fin) return null
  const dur = fin.getTime() - ini.getTime()
  if (!(dur > 0 && dur <= 16 * 3600_000)) return null
  if (scheduledStart && Math.abs(ini.getTime() - scheduledStart.getTime()) > 12 * 3600_000) return null
  return fin
}

async function buildMonitorLive(db, plantSlug, shiftDocId, index = null, fuente = null) {
  let parent
  let machines
  if (fuente) {
    parent = fuente.parent
    machines = [...fuente.machines]
    if (machines.length === 0) return null
  } else {
    const parentRef = db.doc(`shoplogix/${plantSlug}/shifts/${shiftDocId}`)
    // El doc padre ya viene en el índice (se cargó en la misma invocación, tras
    // el write que disparó el trigger): releerlo sería pagar la misma lectura.
    const enIndice = index?.byId.get(shiftDocId)
    const [parentSnap, machinesSnap] = await Promise.all([
      enIndice ? Promise.resolve(null) : parentRef.get(),
      parentRef.collection('machines').get(),
    ])

    if (machinesSnap.empty) return null

    parent = enIndice ? enIndice.data : (parentSnap.exists ? parentSnap.data() : {})

    machines = machinesSnap.docs
      .map(d => ({ id: d.id, ...d.data() }))
  }
  machines.sort((a, b) => String(a.machineName || '').localeCompare(String(b.machineName || '')))

  // Piezas que la línea hizo fuera del horario del turno (ver
  // `loadOutsideShiftProduction`). Se fusionan en los intervals/states de cada
  // máquina para que TODO —serie, cadencia, estado actual— hable de la jornada
  // real y no del recorte de Shoplogix; el desglose se publica aparte.
  const ventanaTurno = {
    start: toDate(parent.scheduledStart) ?? toDate(machines[0]?.scheduledStart),
    end:   toDate(parent.scheduledEnd)   ?? toDate(machines[0]?.scheduledEnd),
  }
  // Minutos que el turno ya tiene, por máquina — la base del dedupe.
  const yaContados = new Map(
    machines.map(m => [
      m.id,
      new Set((m.intervals || []).map(iv => toDate(iv.startAt)?.getTime()).filter(Boolean)),
    ]),
  )

  let extras = new Map()
  if (!fuente) {
    try {
      extras = await loadOutsideShiftProduction(db, plantSlug, shiftDocId, ventanaTurno, yaContados, index)
    } catch (err) {
      // Nunca dejar al monitor sin datos por no poder rescatar la cola.
      extras = new Map()
    }
  }

  for (const m of machines) {
    const extra = extras.get(m.id)
    if (!extra) continue
    m.intervals = [...(m.intervals || []), ...extra.intervals]
    m.states = [...(m.states || []), ...extra.states]
    m.totalCycles = (m.totalCycles || 0) + extra.pieces
  }

  /*
   * Qué es "fuera del horario" se decide por la HORA REAL del tramo, no por el
   * doc del que vino.
   *
   * ⚠ Visto el 13-08 en Filete con la línea en hora extra: los tramos 15:30 y
   * 15:35 (49 pz, pasado el cierre de 15:30) estaban en el doc del turno Y
   * duplicados en `Unscheduled`. El dedupe —correcto, evita contarlos dos
   * veces— los dejaba del lado "dentro del turno", así que el chip "+N fuera
   * del horario" no aparecía hasta que Shoplogix dejaba de escribirlos en el
   * doc del turno (ayer, recién a las 15:40). La hora extra se contaba pero no
   * se veía, y eso se lee como que la app dejó de contarla.
   *
   * Se conserva el criterio viejo como UNIÓN: lo rescatado del bucket
   * `Unscheduled` sigue siendo "fuera" aunque la ventana del turno venga
   * derivada del último intervalo (Yal) y no permita clasificar por tiempo.
   */
  const fueraDeVentana = (ms) => {
    if (ventanaTurno.end && ms >= ventanaTurno.end.getTime()) return true
    if (ventanaTurno.start && ms < ventanaTurno.start.getTime()) return true
    return false
  }
  const outsideIntervals = []
  for (const m of machines) {
    const rescatados = new Set(
      (extras.get(m.id)?.intervals || []).map(iv => toDate(iv.startAt)?.getTime()).filter(Boolean),
    )
    for (const iv of m.intervals || []) {
      if ((iv.cycles || 0) <= 0) continue
      const s = toDate(iv.startAt)
      if (!s) continue
      if (rescatados.has(s.getTime()) || fueraDeVentana(s.getTime())) outsideIntervals.push(iv)
    }
  }
  const outsidePieces = outsideIntervals.reduce((a, iv) => a + (iv.cycles || 0), 0)

  // ── Ventana de producción ────────────────────────────────────────────────
  // Misma regla que `buildLineSnapshot` de la PWA: la cadencia se divide por la
  // ventana REAL (primera → última pieza), no por la del turno. En Filete el
  // turno de Shoplogix abarca 24 h y dividir por él daba 2 pz/h para un turno
  // que corrió 6 h.
  let firstMs = Infinity
  let lastMs = -Infinity
  for (const m of machines) {
    for (const ivRaw of m.intervals || []) {
      if ((ivRaw.cycles || 0) <= 0) continue
      const s = toDate(ivRaw.startAt)
      const e = toDate(ivRaw.endAt)
      if (s) firstMs = Math.min(firstMs, s.getTime())
      if (e) lastMs = Math.max(lastMs, e.getTime())
    }
  }
  const hasProduction = Number.isFinite(firstMs) && lastMs > firstMs

  const scheduledStart = toDate(parent.scheduledStart) ?? toDate(machines[0]?.scheduledStart) ?? toDate(machines[0]?.shiftStart)
  const scheduledEnd   = toDate(parent.scheduledEnd)   ?? toDate(machines[0]?.scheduledEnd)   ?? toDate(machines[0]?.shiftEnd)

  const effectiveStart = hasProduction ? new Date(firstMs) : toDate(parent.effectiveStart)
  const effectiveEnd   = hasProduction ? new Date(lastMs)  : toDate(parent.effectiveEnd)

  // Horas de OPERACIÓN: de la primera a la última pieza, descontando los huecos
  // largos en que la línea no estaba corriendo. Sin descontarlos, rescatar la
  // cola de después del turno abarataba la cadencia — el 10-ago la jornada
  // pasaba a medir 10,3 h (06:10→16:30) por un hueco de 1,5 h en la mañana, y
  // los 557 pz/h reales se leían como 487.
  const IDLE_GAP_MS = 30 * 60 * 1000
  const tramosOperacion = agruparTramosPorGap(machines, IDLE_GAP_MS)
  const operatingMs = tramosOperacion.reduce((a, t) => a + (t.end - t.start), 0)

  const effectiveHours = operatingMs > 0 ? operatingMs / 3_600_000 : 0
  const shiftHours = scheduledStart && scheduledEnd
    ? (scheduledEnd.getTime() - scheduledStart.getTime()) / 3_600_000
    : 0
  const windowSource = effectiveHours > 0 ? 'effective' : 'shift'
  const windowHours = effectiveHours > 0 ? effectiveHours : shiftHours

  // ── Agregados de línea ───────────────────────────────────────────────────
  const totalPieces = machines.reduce((a, m) => a + (m.totalCycles || 0), 0)
  /* Lo de adentro se DERIVA del total: así los dos números siempre suman, sin
     importar por qué doc llegó cada tramo. */
  const shiftPieces = Math.max(0, totalPieces - outsidePieces)
  const expectedPieces = machines.reduce((a, m) => a + (m.expectedTotalCycles || 0), 0)

  const piecesPerHour = windowHours > 0 ? totalPieces / windowHours : 0
  const piecesPerMinute = piecesPerHour / 60

  // Tiempos: al agregado del turno se le suma el de la cola fuera de horario,
  // por categoría. El % se calcula sobre el tiempo RASTREADO (no sobre la
  // ventana del turno ni sobre el reloj): así no lo distorsionan los huecos en
  // que la máquina no estuvo bajo seguimiento. Con la cola vacía da exactamente
  // el mismo número que el `shiftRuntime` de Shoplogix — verificado contra el
  // turno del 10-ago: 18.105 / (18.105+5.985+615) = 73,3%, igual que su 73,28%.
  const sumaExtras = (tipo) => {
    let sec = 0
    for (const m of machines) {
      for (const st of extras.get(m.id)?.states || []) {
        if (st.type === tipo && !esPlannedDowntime(st)) sec += st.durationSec || 0
      }
    }
    return sec
  }
  const uptimeSec = machines.reduce((a, m) => a + (m.shiftRuntimeBreakdown?.uptimeSec || 0), 0) + sumaExtras('uptime')
  const downtimeSec = machines.reduce((a, m) => a + (m.shiftRuntimeBreakdown?.downtimeSec || 0), 0) + sumaExtras('downtime')
  const breakSec = machines.reduce((a, m) => a + (m.shiftRuntimeBreakdown?.breakSec || 0), 0) + sumaExtras('break')
  const trackedSec = uptimeSec + downtimeSec + breakSec
  const uptimePct = trackedSec > 0 ? (uptimeSec / trackedSec) * 100 : 0

  // Tramos de producción fuera del horario del turno, agrupados (un corte cada
  // vez que hay más de 15 min sin piezas). Es lo que la pantalla nombra como
  // "antes/después del horario" — sin los rangos, el número suelto no se puede
  // contrastar con lo que la gente vio en la línea.
  const outsideRanges = agruparTramos(outsideIntervals).map(t => ({
    from: new Date(t.start).toISOString(),
    to: new Date(t.end).toISOString(),
    pieces: t.pieces,
    /** `antes` = arrancó antes del turno; `despues` = siguió tras el cierre. */
    kind: ventanaTurno.start && t.start < ventanaTurno.start.getTime() ? 'antes' : 'despues',
  }))

  // ── Detenciones: UNA sola fuente para la lista y para el gráfico ─────────
  // Antes se calculaban por separado y divergían: la lista decía "Micro
  // Detencion 85×" y el gráfico dibujaba 55 bandas. La diferencia eran states
  // repetidos entre el doc del turno y el de la cola (57) y states de duración
  // CERO (53), que no son un paro observable ni se pueden ubicar en el tiempo.
  // Ahora los eventos se deduplican una vez y de ahí sale todo.
  //
  // El formato es comprimido a propósito (índice de razón + inicio + duración):
  // con ~70 paros por turno y 6 turnos de historial, repetir el texto de la
  // razón en cada evento engorda el doc sin aportar nada.
  const stopReasons = []
  const eventosCrudos = []
  // `m` = índice en `stopMachines`: de qué máquina es cada parada (Eviscerado tiene 3 Baader y
  // el análisis tiene que poder decir cuál es la que para).
  const stopMachines = machines.map(m => m.id)
  for (const [mi, m] of machines.entries()) {
    for (const st of m.states || []) {
      if (st.type === 'uptime') continue
      if (esPlannedDowntime(st)) continue
      const desde = toDate(st.startAt)
      const sec = st.durationSec || 0
      if (!desde || sec <= 0) continue
      const reason = (st.reason || st.name || 'Sin razón').trim()
      let r = stopReasons.indexOf(reason)
      if (r === -1) { stopReasons.push(reason); r = stopReasons.length - 1 }
      eventosCrudos.push({ r, f: desde.toISOString(), s: sec, m: mi })
    }
  }
  const vistosEv = new Set()
  const stopEvents = eventosCrudos
    .filter(e => {
      const k = `${e.m}|${e.r}|${e.f}|${e.s}`
      if (vistosEv.has(k)) return false
      vistosEv.add(k)
      return true
    })
    .sort((a, b) => (a.f < b.f ? -1 : 1))
    .slice(0, STOP_EVENTS_MAX)

  // La lista sale de los mismos eventos: si dice "4×", el gráfico marca 4.
  const stopAcc = new Map()
  for (const e of stopEvents) {
    const reason = stopReasons[e.r]
    const prev = stopAcc.get(reason) || { reason, sec: 0, count: 0 }
    prev.sec += e.s
    prev.count += 1
    stopAcc.set(reason, prev)
  }
  const topStops = [...stopAcc.values()].sort((a, b) => b.sec - a.sec).slice(0, 5)

  /*
   * Comentarios que el operador escribe en Shoplogix sobre una detención.
   *
   * Es el único texto en castellano que hay en todo el turno: "Se corre
   * litografiado y se debe detener y ordenar" explica una FALLA OPERACIONAL de
   * 10 min mucho mejor que la etiqueta. Sin esto, quien mira el monitor ve la
   * causa pero no el motivo, y tiene que ir a preguntar.
   *
   * Dos formas conviven en la data: la nueva (`startAt`/`endAt` Timestamp +
   * `reasonValue`) y la vieja de febrero (`start`/`end` string compacto +
   * `matchValue`). Se leen las dos porque el historial las mezcla.
   *
   * Se deduplica por `key`: el mismo comentario aparece en el doc del turno y
   * en el de la cola `Unscheduled`, y sin esto sale repetido.
   */
  const comentarios = []
  const vistosCom = new Set()
  for (const m of machines) {
    for (const c of m.comments || []) {
      const texto = String(c.text || '').trim()
      if (!texto) continue
      const k = c.key || `${texto}|${c.startAt || c.start || ''}`
      if (vistosCom.has(k)) continue
      vistosCom.add(k)
      const desde = toDate(c.startAt) || parseCompacto(c.start)
      const hasta = toDate(c.endAt) || parseCompacto(c.end)
      comentarios.push({
        t: texto,
        r: String(c.reasonValue || c.matchValue || '').trim() || null,
        f: desde ? desde.toISOString() : null,
        h: hasta ? hasta.toISOString() : null,
      })
    }
  }
  comentarios.sort((a, b) => (a.f || '') < (b.f || '') ? 1 : -1)

  /*
   * Desglose planificado / recuperable, con las causas VISIBLES en los dos
   * grupos. Agrupar el planificado en un solo número invita a sospechar que se
   * esconde algo: si la colación se lleva 56 min, que se lea "colación 56 min".
   *
   * ⚠⚠ Se mide sobre la LÍNEA DE TIEMPO del turno, minuto a minuto, y no
   * sumando las duraciones de cada máquina. Yal tiene TRES Baader: sumadas, sus
   * paradas daban 811 + 193 + 21 min contra una ventana de 291 — la barra
   * marcaba 352% y la colación aparecía como "179 min · 6×" cuando fueron 60
   * minutos, dos veces. En Filete, con una sola máquina, la suma coincidía con
   * la ventana y el error no se veía.
   *
   * Cada minuto se clasifica UNA vez y con esta prioridad: si alguna máquina
   * produjo, la línea estaba produciendo; después el convenio; después lo
   * recuperable. Así el total nunca pasa de la ventana.
   */
  /*
   * ⚠⚠ El TAMAÑO de la rejilla es el LAPSO REAL (effectiveStart→effectiveEnd),
   * no los minutos de operación. `windowHours` descuenta los huecos >30 min
   * (decisión correcta para la cadencia pz/h), pero la rejilla se indexa por
   * hora real: dimensionarla con los minutos descontados la cortaba ANTES del
   * final del turno, exactamente tantos minutos como hueco hubo.
   *
   * Visto en Filete el 14-08 (colación de 43 min > 30): rejilla hasta las
   * 14:35 con el turno corriendo hasta las 15:25 — los últimos 50 min
   * desaparecían del desglose entero. La fila decía "Micro 23×" con 28 paros
   * reales, una Detencion de 6 min a las 15:24 no salía en NINGUNA fila, y el
   * ritmo andando daba 13,5 con ~11,8 reales (las piezas de la cola contaban,
   * sus minutos produciendo no).
   */
  /*
   * La rejilla arranca en la primera pieza… salvo que el turno haya empezado
   * con una parada de CONVENIO (la reunión de inicio). Chonchi 28-09: reunión
   * 09:15→09:24 en las tres máquinas y primera pieza 09:20 — la rejilla cortaba
   * la reunión en 5 min y «Programado» mentía. Solo se retrocede hasta el
   * arranque programado, y solo por una parada de convenio: un arranque
   * anticipado o una falla antes de la primera pieza no mueven nada.
   */
  let inicioRejilla = effectiveStart
  if (effectiveStart && scheduledStart && scheduledStart < effectiveStart) {
    for (const m of machines) {
      for (const st of m.states || []) {
        if (st.type === 'uptime' || esPlannedDowntime(st)) continue
        const d = toDate(st.startAt)
        const reason = (st.reason || st.name || '').trim()
        if (!d || !esParoPlanificado(reason)) continue
        if (d >= scheduledStart && d < inicioRejilla) inicioRejilla = d
      }
    }
  }
  const spanMin = inicioRejilla && effectiveEnd && effectiveEnd > inicioRejilla
    ? Math.round((effectiveEnd.getTime() - inicioRejilla.getTime()) / 60_000)
    : Math.max(0, Math.round(windowHours * 60))
  const minVentana = spanMin
  const t0Ventana = inicioRejilla ? inicioRejilla.getTime() : null

  /*
   * La rejilla va de 10 en 10 segundos, no de minuto en minuto: una micro
   * detención de 40 s pintaba un minuto entero, y con 37 de ellas en un turno
   * de Filete el error se acumula en decenas de minutos. Un turno de 12 h son
   * 4.320 celdas — nada.
   */
  const PASO_SEG = 10
  const celdas = Math.max(0, minVentana * (60 / PASO_SEG))
  const aMin = (n) => Math.round((n * PASO_SEG) / 60)

  /** Marca [desde, hasta) en una rejilla, redondeando al paso más cercano. */
  const marcar = (rejilla, desdeMs, hastaMs, valor) => {
    const a = Math.max(0, Math.round((desdeMs - t0Ventana) / (PASO_SEG * 1000)))
    const b = Math.min(celdas, Math.round((hastaMs - t0Ventana) / (PASO_SEG * 1000)))
    for (let i = a; i < b; i++) rejilla[i] = valor
  }

  /*
   * La línea de tiempo se arma en DOS pasos, y el orden importa.
   *
   * 1. Cada máquina resuelve su propia línea: primero sus `uptime`, y encima
   *    sus paradas. Las paradas pisan el uptime a propósito — los states de una
   *    misma máquina llegan duplicados entre el doc del turno y el de la cola
   *    `Unscheduled`, y un uptime solapado tapaba la parada. Así, con UNA sola
   *    máquina, las 37 micro detenciones de Filete daban "0 min frenaron la
   *    línea", que es justo lo contrario de la verdad.
   * 2. La línea produce en un minuto si ALGUNA máquina lo estaba produciendo.
   *    Recién ahí, sobre los minutos que quedaron sin producción, se reparte el
   *    convenio y lo recuperable.
   */
  const linea = new Uint8Array(celdas)  // 1 produce, 2 convenio, 3 recuperable
  if (t0Ventana != null) {
    for (const m of machines) {
      const gm = new Uint8Array(celdas)
      for (const st of m.states || []) {
        const d = toDate(st.startAt)
        const sec = st.durationSec || 0
        if (!d || sec <= 0) continue
        if (st.type === 'uptime') marcar(gm, d.getTime(), d.getTime() + sec * 1000, 1)
      }
      for (const st of m.states || []) {
        const d = toDate(st.startAt)
        const sec = st.durationSec || 0
        if (!d || sec <= 0 || st.type === 'uptime') continue
        marcar(gm, d.getTime(), d.getTime() + sec * 1000, 4)  // parada de ESTA máquina
      }
      for (let i = 0; i < celdas; i++) if (gm[i] === 1) linea[i] = 1
    }
  }

  /** Minutos de la ventana cubiertos por cada causa, ya sin solapes. */
  const porCausa = new Map()
  if (t0Ventana != null) {
    for (const e of stopEvents) {
      const reason = stopReasons[e.r]
      let g = porCausa.get(reason)
      if (!g) { g = new Uint8Array(celdas); porCausa.set(reason, g) }
      const a = new Date(e.f).getTime()
      marcar(g, a, a + e.s * 1000, 1)
    }
    // Convenio antes que recuperable: una colación no se "recupera".
    for (const [reason, g] of porCausa) {
      const valor = esParoPlanificado(reason) ? 2 : 3
      for (let i = 0; i < celdas; i++) if (g[i] && linea[i] === 0) linea[i] = valor
    }
  }

  /*
   * Minutos de MÁQUINA por causa: cuánto estuvo detenida cada máquina, sumado.
   *
   * `min` (la causa activa en alguna máquina) y `lineMin` (la línea entera
   * parada) no dicen cuánto costó que UNA Baader se parara mientras las otras
   * seguían: Chonchi 28-09, PUNTO CERO dejó la Ev 1 once minutos detenida
   * (09:43→09:54) y el bloque decía «0 min · 0 pz». Regla de Orel (28-09): cada
   * máquina es su peso en la línea —en Chonchi, cada Baader 1/3— así que
   * `equivMin` = minutos de máquina × 1/N es lo que la línea dejó de producir.
   * Nunca pasa de lo que la línea puede dar: tres máquinas paradas a la vez 5
   * min son 15 de máquina y 5 equivalentes, igual que `lineMin`.
   *
   * Cada máquina se resuelve en su propia rejilla: los states repetidos entre
   * el doc del turno y la cola `Unscheduled` se pisan en vez de sumarse.
   */
  const nMaquinas = Math.max(1, machines.length)
  const celdasMaquina = new Map()
  if (t0Ventana != null) {
    for (const m of machines) {
      const propias = new Map()
      for (const st of m.states || []) {
        if (st.type === 'uptime' || esPlannedDowntime(st)) continue
        const d = toDate(st.startAt)
        const sec = st.durationSec || 0
        if (!d || sec <= 0) continue
        const reason = (st.reason || st.name || 'Sin razón').trim()
        let g = propias.get(reason)
        if (!g) { g = new Uint8Array(celdas); propias.set(reason, g) }
        marcar(g, d.getTime(), d.getTime() + sec * 1000, 1)
      }
      for (const [reason, g] of propias) {
        let n = 0
        for (let i = 0; i < g.length; i++) if (g[i]) n++
        celdasMaquina.set(reason, (celdasMaquina.get(reason) || 0) + n)
      }
    }
  }
  const minutosDeMaquina = (reason) => {
    const n = celdasMaquina.get(reason) || 0
    const machineMin = Math.round(((n * PASO_SEG) / 60) * 10) / 10
    return { machineMin, equivMin: Math.round((machineMin / nMaquinas) * 10) / 10 }
  }

  /**
   * Minutos y tramos contiguos de una causa. "2x" son dos paradas reales, no
   * dos máquinas parando por lo mismo.
   *
   * `lineMin` son los minutos en que ADEMÁS la línea entera estuvo detenida.
   * Con varias máquinas los dos números se separan mucho y esa diferencia es el
   * dato: KNURO se llevó 107 min de UNA Baader de Chonchi mientras las otras
   * dos seguían, así que la línea no perdió esos minutos. Sin distinguirlo, la
   * barra dice "recuperable 7 min" y el detalle "107 min", y parece un error.
   */
  const resumir = (g) => {
    let celdasCausa = 0, tramos = 0, previo = 0, celdasLinea = 0
    const rangos = []
    for (let i = 0; i < g.length; i++) {
      if (g[i]) {
        celdasCausa++
        if (linea[i] !== 1) celdasLinea++
        if (!previo) { tramos++; rangos.push([i, i + 1]) } else rangos[rangos.length - 1][1] = i + 1
      }
      previo = g[i]
    }
    return { min: aMin(celdasCausa), count: tramos, lineMin: aMin(celdasLinea), rangos }
  }

  /*
   * Los MISMOS tramos que cuenta `count`, ubicados en el reloj (detalle semanal
   * de «De quién fue la pérdida», 27-10-2026: «al tocar una causa, en qué
   * paradas ocurrió»). Salen de la misma rejilla, así que «9 veces» lista 9
   * paradas. `t` = inicio en hora de planta (wall-clock, como todo Shoplogix),
   * `o` = segundos desde el inicio de la rejilla (para ordenar turnos que
   * cruzan la medianoche), `s` = segundos que duró el tramo, `m` = índices en `stopMachines` de las
   * máquinas que tuvieron esa causa dentro del tramo.
   */
  const tramosDe = (reason, rangos) => {
    if (t0Ventana == null) return []
    const r = stopReasons.indexOf(reason)
    const propios = stopEvents.filter(e => e.r === r)
    return rangos.map(([a, b]) => {
      const desde = t0Ventana + a * PASO_SEG * 1000
      const hasta = t0Ventana + b * PASO_SEG * 1000
      const m = [...new Set(propios
        .filter(e => { const x = new Date(e.f).getTime(); return x < hasta && x + e.s * 1000 > desde })
        .map(e => e.m))].sort((x, y) => x - y)
      return { t: new Date(desde).toISOString().slice(11, 19), o: a * PASO_SEG, s: (b - a) * PASO_SEG, m }
    })
  }

  const planificados = []
  const recuperables = []
  for (const [reason, g] of [...porCausa.entries()].sort()) {
    const r = resumir(g)
    if (r.min <= 0) continue
    if (esParoPlanificado(reason)) {
      planificados.push({ reason, min: r.min, count: r.count, lineMin: r.lineMin, ...minutosDeMaquina(reason) })
    } else {
      recuperables.push({
        reason, min: r.min, count: r.count, lineMin: r.lineMin, ...minutosDeMaquina(reason),
        tramos: tramosDe(reason, r.rangos),
      })
    }
  }
  planificados.sort((a, b) => b.min - a.min)
  recuperables.sort((a, b) => b.min - a.min)

  let cProd = 0, cPlan = 0, cRec = 0
  for (let i = 0; i < linea.length; i++) {
    if (linea[i] === 1) cProd++
    else if (linea[i] === 2) cPlan++
    else if (linea[i] === 3) cRec++
  }
  const producingMin = aMin(cProd)
  const plannedMin = aMin(cPlan)
  const recoverableMin = aMin(cRec)

  // ── Serie temporal (suma de todas las máquinas por bucket de 5 min) ──────
  // Se guarda también el desglose POR máquina: el monitor dibuja la curva de
  // velocidad de cada Baader (pedido de Orel 26-08) y reparte la media de
  // 15 min entre ellas. Mismos buckets, misma ventana — así las curvas
  // individuales suman la de línea en vez de contar otra historia.
  const byBucket = new Map()
  const byBucketDeMaquina = new Map()
  for (const m of machines) {
    const propio = new Map()
    byBucketDeMaquina.set(m.id, propio)
    for (const ivRaw of m.intervals || []) {
      const s = toDate(ivRaw.startAt)
      if (!s) continue
      const key = s.getTime()
      byBucket.set(key, (byBucket.get(key) || 0) + (ivRaw.cycles || 0))
      propio.set(key, (propio.get(key) || 0) + (ivRaw.cycles || 0))
    }
  }
  const seriesAll = [...byBucket.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([t, pieces]) => ({ t: new Date(t).toISOString(), pieces }))

  // La serie termina en el último tramo CON piezas, pero la línea sigue
  // detenida un rato después y esas detenciones no tendrían dónde dibujarse:
  // la lista decía "Micro Detencion 58×" y el gráfico marcaba 55. Se extiende
  // con tramos vacíos hasta cubrir el último paro — con tope, para que un
  // evento raro y lejano no estire el gráfico una hora de nada.
  const ultimoParoMs = stopEvents.length > 0
    ? Math.max(...stopEvents.map(e => new Date(e.f).getTime() + e.s * 1000))
    : 0
  if (seriesAll.length > 0 && ultimoParoMs > 0) {
    let t = new Date(seriesAll[seriesAll.length - 1].t).getTime()
    let extra = 0
    while (t + INTERVAL_MIN * 60_000 <= ultimoParoMs && extra < SERIES_TAIL_MAX) {
      t += INTERVAL_MIN * 60_000
      seriesAll.push({ t: new Date(t).toISOString(), pieces: 0 })
      extra++
    }
  }

  const series = seriesAll.slice(-SERIES_MAX_POINTS)

  /*
   * El arranque PRODUCTIVO: el primer bucket con piezas, saltando picos
   * sueltos. La madrugada del 17-08 la línea pasó 3 piezas a las 21:45 y
   * arrancó de verdad a las 00:20; tomar el pico como arranque corría el
   * cierre estimado casi tres horas. Misma regla que el cliente
   * (`monitorActividad.desdePrimeraPieza`), y el mismo umbral.
   */
  const HUECO_ARRANQUE_MIN = 60
  const arranqueProductivo = (() => {
    const conPz = seriesAll.filter((p) => (p.pieces || 0) > 0)
    if (conPz.length === 0) return null
    let elegido = conPz[0]
    for (let i = 1; i < conPz.length; i++) {
      const huecoMin = (Date.parse(conPz[i].t) - Date.parse(conPz[i - 1].t)) / 60000 - INTERVAL_MIN
      if (huecoMin > HUECO_ARRANQUE_MIN) elegido = conPz[i]
      else break
    }
    return toDate(elegido.t)
  })()

  // Cadencia reciente: últimos 30 min de intervalos sincronizados. Cero es un
  // dato válido y buscado (la línea está parada AHORA), no un hueco.
  const recentSlice = seriesAll.slice(-RECENT_INTERVALS)
  const recentPieces = recentSlice.reduce((a, p) => a + p.pieces, 0)
  const recentMinutes = recentSlice.length * INTERVAL_MIN
  const recentPiecesPerMinute = recentMinutes > 0 ? recentPieces / recentMinutes : 0

  // ── Por máquina ──────────────────────────────────────────────────────────
  const machinesOut = machines.map(m => {
    // Mismo criterio que el % de línea (uptime sobre tiempo rastreado), para que
    // los dos números se puedan comparar. `shiftRuntime` no sirve acá: es del
    // turno y no conoce la cola de después del cierre.
    const b = m.shiftRuntimeBreakdown || {}
    const extraStates = extras.get(m.id)?.states || []
    // El estado ACTUAL: el del turno, salvo que el bucket `Unscheduled` tenga
    // uno más nuevo (`stateVigente`) y el turno no traiga un `isCurrent` real.
    // Al cerrar el turno, la detención del cierre vive solo en ese bucket, y
    // mirando únicamente los states del turno la máquina quedaba congelada en
    // su último uptime — "produciendo" horas después del último pescado.
    let st = currentStateOf(m.states)
    const vigente = extras.get(m.id)?.stateVigente
    if (
      vigente && st?.isCurrent !== true &&
      (!st || (toDate(vigente.startAt)?.getTime() ?? 0) > (toDate(st.startAt)?.getTime() ?? 0))
    ) {
      st = vigente
    }
    const pieces = m.totalCycles || 0
    const mHours = windowHours > 0 ? windowHours : 0
    const secDe = (tipo) => (
      (tipo === 'uptime' ? b.uptimeSec : tipo === 'downtime' ? b.downtimeSec : b.breakSec) || 0
    ) + extraStates.filter(s => s.type === tipo).reduce((a, s) => a + (s.durationSec || 0), 0)
    const mUptime = secDe('uptime')
    const mTracked = mUptime + secDe('downtime') + secDe('break')
    return {
      id: m.id,
      name: m.machineName || m.id,
      model: modelLabel(m.machineType),
      pieces,
      piecesPerHour: mHours > 0 ? pieces / mHours : 0,
      uptimePct: mTracked > 0 ? (mUptime / mTracked) * 100 : 0,
      /* Segundos andando (estado uptime) de esta máquina: la base del llenado por
         puesto del Duelo de equipos (piezas ÷ (esperado × minutos andando)). */
      uptimeSec: Math.round(mUptime),
      // Piezas de ESTA máquina en cada bucket de `series` (mismo orden). Los
      // buckets sin dato van en 0 — incluida la cola extendida de paros.
      serie: series.map(p => byBucketDeMaquina.get(m.id)?.get(Date.parse(p.t)) || 0),
      // Objetivo de ESTA máquina en pz/min: la mediana del `targetRate` que
      // Shoplogix reporta por tramo (en Chonchi: Ev1 19, Ev2/Ev3 16 — no son
      // el mismo modelo). Mediana y no máximo: los tramos parciales traen el
      // objetivo escalado hacia abajo y un pico raro no debe definirlo.
      targetCpm: (() => {
        const ts = (m.intervals || [])
          .map(iv => iv.targetRate)
          .filter(v => Number.isFinite(v) && v > 0)
          .sort((a, b) => a - b)
        return ts.length ? ts[Math.floor(ts.length / 2)] : null
      })(),
      status: statusOf(st),
      currentReason: st ? (st.reason || st.name || null) : null,
      currentSinceAt: st ? iso(toDate(st.startAt)) : null,
    }
  })

  // Estado de línea: produciendo si CUALQUIER máquina lo está.
  const producing = machinesOut.filter(m => m.status === 'produciendo')
  const status = machinesOut.every(m => m.status === 'sin-datos')
    ? 'sin-datos'
    : (producing.length > 0 ? 'produciendo' : 'detenida')

  // ¿Turno cerrado? Se compara wall-clock contra wall-clock (ver nota de
  // convención arriba). El proceso de Cloud Functions corre en UTC, así que el
  // "ahora" de planta se deriva con el mismo helper que usa el sync —
  // `new Date()` a secas iría 3-4 h adelantado. La decisión vive en
  // `esTurnoSellado` (ver su nota: margen de Filete + turno zombie).
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const stopped = machinesOut.filter(m => m.status === 'detenida')
  // Último dato de PRODUCCIÓN conocido (turno + cola rescatada), wall-clock.
  let ultimaProdMs = hasProduction ? lastMs : null
  for (const ex of extras.values()) {
    for (const iv of ex.intervals || []) {
      if ((iv.cycles || 0) <= 0) continue
      const e = toDate(iv.endAt)
      if (e && (ultimaProdMs == null || e.getTime() > ultimaProdMs)) ultimaProdMs = e.getTime()
    }
  }
  const shiftClosed = esTurnoSellado({
    nowWallMs: nowWall.getTime(),
    scheduledEndMs: scheduledEnd ? scheduledEnd.getTime() : null,
    hayProduciendo: producing.length > 0,
    ultimaProdMs,
    margenMs: CLOSE_MARGIN_MS,
  })

  /*
   * ── KPIs de Mantención, publicados al monitor ─────────────────────────────
   * La respuesta del turno: quién falló, cuánto costó y qué tan rápido se
   * repuso. Van al doc público porque Producción mira ESTA pantalla (pedido de
   * Orel, 26-08): la evidencia de que Mantención responde tiene que estar donde
   * está el público, no solo en la vista interna. Sale de los states que este
   * build ya tiene en la mano — cero lecturas extra.
   */
  const mantencion = (() => {
    const fin = effectiveEnd ?? scheduledEnd
    if (!scheduledStart || !fin) return null
    const ventana = { start: scheduledStart, end: new Date(fin.getTime() + 10 * 60_000) }
    const eventosTodos = []
    const rangosSinCausa = []
    /* Las causas IMPUTADAS (todas, no solo las técnicas), agregadas entre
       máquinas: la tarjeta de Mantención decía «100%» y ni una palabra de los
       389 min de MMPP que el supervisor SÍ imputó — Orel lo leyó como «el
       monitor no registra las imputaciones» (28-08, verificado contra la
       fuente: las imputaciones estaban, el payload no las publicaba). */
    const imputadasAcc = {}
    /* Micro detención por HORA DE PRODUCCIÓN (hora 1 = los primeros 60 min desde la primera pieza, el mismo origen que
       `curvaCompacta`), en segundos de MÁQUINA sumados entre máquinas: la MISMA regla que `microMin` (clasificación oficial
       sobre los states saneados), así que `microH` suma lo que suma `mic` en `resumenDuelo`. Un tramo se reparte entre las
       horas que cruza; lo que cae antes de la primera pieza va a la hora 1 y lo posterior al fin, a la última, para que el
       total no se pierda. Sin primera pieza no hay eje: queda vacío. */
    const t0Prod = arranqueProductivo ? arranqueProductivo.getTime() : null
    const nHorasMicro = t0Prod != null ? Math.min(16, Math.max(1, Math.ceil((fin.getTime() - t0Prod) / 3_600_000))) : 0
    const microSegPorHora = new Array(nHorasMicro).fill(0)
    const repartirMicro = (aMs, bMs) => {
      if (!nHorasMicro) return
      for (let h = 0; h < nHorasMicro; h++) {
        const desde = h === 0 ? -Infinity : t0Prod + h * 3_600_000
        const hasta = h === nHorasMicro - 1 ? Infinity : t0Prod + (h + 1) * 3_600_000
        const seg = (Math.min(bMs, hasta) - Math.max(aMs, desde)) / 1000
        if (seg > 0) microSegPorHora[h] += seg
      }
    }
    const porMaquina = machines.map((m) => {
      /* Los states traen Timestamps de Firestore; el módulo espera fechas
         parseables (`new Date(Timestamp)` da NaN y el saneo lo bota todo). */
      const statesNorm = (m.states || []).map((s) => ({
        ...s,
        startAt: toDate(s.startAt),
        endAt: toDate(s.endAt),
      }))
      const saneados = kpisMantencion.sanearStates(statesNorm, ventana)
      /* Los tramos sin causa de ESTA máquina, recortados a la ventana: abajo
         se intersectan entre máquinas para decir cuánto estuvo la LÍNEA
         entera detenida sin causa (no la suma máquina a máquina). */
      rangosSinCausa.push(
        saneados
          .filter((s) => kpisMantencion.clasificaCausa(s) === 'sin-imputar')
          .map((s) => [
            Math.max(new Date(s.startAt).getTime(), ventana.start.getTime()),
            Math.min(new Date(s.endAt).getTime(), ventana.end.getTime()),
          ]),
      )
      const k = kpisMantencion.kpisDeMaquina(saneados)
      for (const s of saneados) {
        if (kpisMantencion.clasificaCausa(s) !== 'micro') continue
        /* `durationSec` ya es el solape con la ventana: el tramo recortado arranca en max(inicio, ventana.start). */
        const a = Math.max(new Date(s.startAt).getTime(), ventana.start.getTime())
        repartirMicro(a, a + s.durationSec * 1000)
      }
      for (const e of k.eventosFalla) {
        eventosTodos.push({
          maquina: m.machineName || m.id,
          desde: e.desde,
          hasta: e.hasta,
          min: Math.round(e.sec / 6) / 10,
          causas: e.causas,
          paros: e.paros,
        })
      }
      const causasFalla = Object.entries(k.grupos.falla?.causas ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([causa, sec]) => ({ causa, min: Math.round(sec / 6) / 10 }))
      /* Acumular TODAS las causas con reason anotado (falla, externo,
         planificado, excedido) para el desglose de imputadas del turno. El
         bucket viaja para que la UI pueda decir de quién es cada una. */
      for (const [clase, g] of Object.entries(k.grupos)) {
        if (clase === 'sin-imputar' || clase === 'micro') continue
        for (const [causa, sec] of Object.entries(g.causas ?? {})) {
          const acc = imputadasAcc[causa] || (imputadasAcc[causa] = { sec: 0, bucket: clase })
          acc.sec += sec
        }
      }
      return {
        name: m.machineName || m.id,
        dispTecnicaPct: k.dispTecnicaPct != null ? Math.round(k.dispTecnicaPct * 10) / 10 : null,
        eventosFalla: k.eventosFalla.length,
        fallaMin: Math.round((k.grupos.falla?.sec ?? 0) / 6) / 10,
        mttrMin: k.mttrMin != null ? Math.round(k.mttrMin * 10) / 10 : null,
        mtbfMin: k.mtbfMin != null ? Math.round(k.mtbfMin * 10) / 10 : null,
        microN: k.grupos.micro?.n ?? 0,
        microMin: Math.round((k.grupos.micro?.sec ?? 0) / 6) / 10,
        /*
         * Detenciones SIN causa anotada. Sin esto la tarjeta decía «100% ·
         * sin fallas» con paros sin imputar a la vista — una falsa realidad
         * (Orel, 26-08 con el turno noche recién arrancando): cualquiera de
         * esos paros puede SER una falla que nadie categorizó todavía.
         */
        sinImputarN: k.grupos['sin-imputar']?.n ?? 0,
        sinImputarMin: Math.round((k.grupos['sin-imputar']?.sec ?? 0) / 6) / 10,
        causasFalla,
      }
    })
    return {
      /** Versión de la clasificación de causas (`MANT_CLASIF`): un turno cacheado con otra se rearma. */
      clasif: MANT_CLASIF,
      porMaquina,
      /** Micro detención (min de máquina, suma entre máquinas) por hora de producción. Ver `repartirMicro`. */
      microH: microSegPorHora.map((s) => Math.round(s / 6) / 10),
      /** Los eventos del turno, del más caro al más barato. Tope chico: el doc es público. */
      eventos: eventosTodos.sort((a, b) => b.min - a.min).slice(0, 6),
      /** Minutos con TODAS las máquinas detenidas sin causa a la vez. */
      sinImputarLineaMin: Math.round(kpisMantencion.interseccionSec(rangosSinCausa) / 6) / 10,
      /** Las causas IMPUTADAS del turno (minutos de máquina, sumados), de la
          más cara a la más barata. Tope 8: el doc es público. */
      imputadas: Object.entries(imputadasAcc)
        .sort((a, b) => b[1].sec - a[1].sec)
        .slice(0, 8)
        .map(([causa, x]) => ({ causa, min: Math.round(x.sec / 6) / 10, bucket: x.bucket })),
    }
  })()

  /*
   * Cierre del turno, en tres niveles y en este orden:
   *
   *   1. FIJADO a mano (`endPinned`) — alguien lo decidió mirando la pantalla.
   *      Una decisión explícita le gana a cualquier cálculo.
   *   2. HISTORIAL — la mediana de los turnos anteriores con el mismo nombre.
   *      Es el caso normal y el que no hay que mantener: cuando Filete pase a
   *      tener día y tarde, cada turno aprende su horario solo.
   *   3. CONFIG sin fijar — un horario cargado alguna vez. Último recurso.
   *
   * El historial le gana a la config sin fijar a propósito: la config es una
   * intención que envejece sin que nadie se entere. Medido el 12-08, la de
   * Chonchi dice que el Turno 2 cierra 17:15 y los últimos 8 turnos cerraron a
   * las 15:00 — recomendar un ritmo contra un cierre que no ocurre regala dos
   * horas que no existen.
   */
  const shiftIdActual = parent.shiftId ?? machines[0]?.shiftId
  const cfg = await loadPlannedShift(db, plantSlug, shiftIdActual, scheduledStart)
  const planned = { quotaPieces: cfg.quotaPieces, pesoPromedioKg: cfg.pesoPromedioKg ?? null, pesoRegistros: cfg.pesoRegistros ?? [], quotaOrigen: cfg.quotaOrigen ?? null }
  const setPoint = cfg.setPoint ?? null
  const perillas = cfg.perillas ?? null

  let plannedEnd = null
  let plannedEndSource = null
  let plannedEndSamples = null

  /*
   * El historial se consulta SIEMPRE, incluso con el cierre fijado a mano: el
   * pin decide la hora de cierre, pero el ritmo de los turnos pasados sigue
   * siendo la referencia con la que se juzga si la meta es realista.
   */
  const inferido = await inferShiftEndFromHistory(db, plantSlug, shiftIdActual, scheduledStart, shiftDocId, index)

  /*
   * 0. SHOPLOGIX — si el turno tiene horario oficial, ese es el cierre y punto.
   *    Regla de Orel (28-09-2026): «Shoplogix manda con el horario». Caso que lo
   *    fijó: el Turno 2 de Chonchi del 28-09 estaba programado 09:15→17:00 y el
   *    monitor estimaba 14:44 por los turnos anteriores, con la línea todavía
   *    produciendo a las 16:09 — el «ritmo para llegar» se calculaba contra un
   *    cierre que ya había pasado. Lo de abajo (fijado, historial, config,
   *    duración) queda para cuando Shoplogix no dice nada: un `Unscheduled`, un
   *    turno nuevo sin plantilla.
   */
  const oficialFin = cierreOficialCoherente(parent, scheduledStart)

  /*
   * Un bloque SIN turno en Shoplogix (el que marcó el sensor, o el cajón
   * `Unscheduled`) no tiene cierre que estimar. Chonchi 15-11-2026: Eviscerado
   * partió 22:10 sin turno y el monitor anunció «22:10 → 05:43» por la duración
   * típica de la línea. Orel: «no debería dejar de contar a esa hora sino hasta
   * que deje de contar el turno, porque a veces se hacen horas extra». Sin
   * horario oficial ni uno fijado a mano, `plannedEnd` queda null y la pantalla
   * dice desde cuándo corre y que sigue en curso.
   */
  const sinHorario = fuente != null || /unscheduled/i.test(String(shiftDocId))

  if (oficialFin) {
    plannedEnd = oficialFin
    plannedEndSource = 'shoplogix'
  } else if (cfg.plannedEnd && cfg.endPinned) {
    plannedEnd = cfg.plannedEnd
    plannedEndSource = 'fijado'
  } else if (sinHorario) {
    // Nada que estimar: ver arriba.
  } else {
    if (inferido) {
      plannedEnd = inferido.end
      plannedEndSource = 'historial'
      plannedEndSamples = inferido.muestras
    } else if (cfg.plannedEnd) {
      plannedEnd = cfg.plannedEnd
      plannedEndSource = 'config'
    } else {
      /*
       * Último recurso, y el único que sirve cuando el turno NO está definido
       * en Shoplogix: estimar por DURACIÓN típica de la línea. Va al final a
       * propósito — un horario real, aprendido o configurado, siempre le gana
       * a una duración promediada.
       */
      /* Se cuenta desde que la línea ARRANCÓ, no desde el horario declarado:
         para un `Unscheduled` ese horario es el borde de la ventana (06:00) y
         sumarle la duración daría un cierre a media tarde. */
      const porDuracion = await inferShiftEndFromDuration(
        db, plantSlug, arranqueProductivo ?? scheduledStart, shiftDocId, index,
      )
      if (porDuracion) {
        plannedEnd = porDuracion.end
        plannedEndSource = 'duracion'
        plannedEndSamples = porDuracion.muestras
      }
    }
  }

  let finGrader
  if (lineaDelEspejo(plantSlug) != null) {
    const inicioMs = scheduledStart ? scheduledStart.getTime() : NaN
    const fin = finGraderMs({
      inicioMs,
      finRealMs: effectiveEnd ? effectiveEnd.getTime() : NaN,
      finPrevistoMs: (plannedEnd ?? scheduledEnd)?.getTime() ?? NaN,
      cerrado: shiftClosed,
      siguienteMs: inicioSiguiente(index?.entries, inicioMs),
    })
    finGrader = fin == null ? null : new Date(fin).toISOString()
  }

  return {
    updatedAt: new Date().toISOString(),
    lastSyncAt: iso(toDate(parent.lastSyncAt)),
    /*
     * El contador VIVO del whiteboard de Shoplogix, capturado por el sync del
     * rollup con su hora (UTC real). Es el mismo número que la pantalla de
     * planta: los buckets de 5 min corren un bucket detrás y la diferencia se
     * leía como descuadre. null en turnos sin rollup (históricos, pre-deploy).
     */
    /* > 0, no solo "es número": los turnos que ya pasaron su cierre quedaron
       con un 0 congelado del bug del 13-08 (el rollup devolvía la plantilla
       del día siguiente y se guardaba su cero). Exponerlo haría que cualquier
       consumidor lea "Shoplogix marcaba 0" con la línea en 4.707 piezas. */
    shoplogixLive: parent.officialLive && parent.officialLive.totalCycles > 0
      ? {
          totalCycles: parent.officialLive.totalCycles,
          at: iso(toDate(parent.officialLive.at)),
        }
      : null,
    scheduledStart: iso(scheduledStart),
    scheduledEnd: iso(scheduledEnd),
    /*
     * Cierre PROGRAMADO y cuota del turno, de la config del módulo. Van aparte
     * de `scheduledEnd` a propósito: aquél se deriva del último intervalo y
     * corre detrás del reloj, así que sirve para "hasta cuándo hay datos" pero
     * no para "cuánto falta". Con estos dos, el monitor puede recomendar el
     * ritmo necesario para llegar. null cuando el turno no está en la config.
     */
    plannedEnd: iso(plannedEnd),
    /** 'shoplogix' | 'fijado' | 'historial' | 'config' | 'duracion' | null — para poder decirlo en pantalla. */
    plannedEndSource,
    /**
     * Set point operacional de la máquina, editado por un supervisor en la PWA
     * (graderModuleConfigs.monitorSetPoint). Con fecha y método porque la
     * fuente es parte del dato: 18 pz/min medidos con cronómetro no es lo mismo
     * que un dato del PLC, y la pantalla lo dice.
     */
    setPoint,
    /*
     * Perillas por máquina (velocidad configurada en cada máquina) y su historial.
     * Viajan como `setPoint`: el monitor público no puede leer graderModuleConfigs.
     * La vara del minuto sale de ellas en la PWA (pages/monitor/perilla.ts).
     */
    perillas,
    /** Turnos anteriores usados cuando se infirió del historial. */
    plannedEndSamples,
    /*
     * Ritmo de los turnos anteriores, en pz/min sobre tiempo de reloj. Es la
     * referencia con la que se juzga si un "necesitas 16 pz/min" es realista:
     * el objetivo del sensor puede decir 20 y la línea no haber pasado nunca
     * de 12,7 — medido en Filete sobre 9 turnos.
     */
    paceMedianCpm: inferido?.paceMedianCpm ?? null,
    paceBestCpm: inferido?.paceBestCpm ?? null,
    paceSamples: inferido?.paceSamples ?? null,
    quotaPieces: planned.quotaPieces,
    pesoPromedioKg: planned.pesoPromedioKg ?? null,
    /** Historial de pesos del turno (atWall + kg): las toneladas del monitor
        se calculan por TRAMOS con el peso vigente de cada uno. */
    pesoRegistros: planned.pesoRegistros ?? [],
    quotaOrigen: planned.quotaOrigen ?? null,
    /*
     * Nombre del turno tal como lo da Shoplogix. Va en el payload para que el
     * monitor pueda fijar el cierre DE ESTE turno sin adivinarlo del id del
     * documento — que trae el dateKey pegado y ya rompió una comparación antes.
     */
    shiftName: shiftIdActual ?? null,
    effectiveStart: iso(effectiveStart),
    effectiveEnd: iso(effectiveEnd),
    shiftClosed,
    /** Hasta cuándo cuenta el Grader: sigue unos minutos después de las Baader (`finGraderMs`). Solo en líneas con Grader. */
    ...(finGrader === undefined ? {} : { finGrader }),
    /** KPIs de Mantención del turno (ver bloque de arriba). Ausente en docs viejos. */
    mantencion,
    totalPieces,
    /** Desglose de `totalPieces`: lo que Shoplogix metió dentro del turno… */
    shiftPieces,
    /** …y lo que la línea hizo fuera de esa ventana (ver outsideRanges). */
    outsidePieces,
    outsideRanges,
    expectedPieces,
    piecesPerHour,
    piecesPerMinute,
    windowHours,
    windowSource,
    recentPieces,
    recentMinutes,
    recentPiecesPerMinute,
    uptimePct,
    uptimeSec,
    downtimeSec,
    breakSec,
    status,
    machinesProducing: producing.length,
    machinesTotal: machinesOut.length,
    currentReason: status === 'detenida' ? (stopped[0]?.currentReason ?? null) : null,
    currentSinceAt: status === 'detenida' ? (stopped[0]?.currentSinceAt ?? null) : null,
    machines: machinesOut,
    series,
    topStops,
    /*
     * A dónde se fue el tiempo del turno, medido sobre la línea de tiempo: los
     * tres números y el resto suman la ventana, con varias máquinas o con una.
     */
    timeBreakdown: {
      /*
       * Versión de la rejilla. v2 = dimensionada por el lapso real (fix del
       * recorte de cola, #562). Viaja EN el desglose porque las dos cachés
       * (history y forecastHistory) reusan lives ya publicados: sin la marca
       * acá, un live viejo se re-sellaba como nuevo y los récords mezclaban
       * turnos medidos con dos varas.
       */
      /* v3 (28-09-2026): `machineMin`/`equivMin` por causa y la reunión de
         inicio completa. Sube la vara: los lives cacheados con v2 se recomponen. */
      tbv: TBV,
      /** Máquinas de la línea: el N del peso 1/N de `equivMin`. */
      nMaquinas,
      windowMin: minVentana,
      producingMin,
      plannedMin,
      recoverableMin,
      planned: planificados,
      recoverable: recuperables,
    },
    /** Razones, para que los eventos no repitan el texto en cada uno. */
    comments: comentarios.slice(0, COMMENTS_MAX),
    stopReasons,
    /** Ids de máquina, referenciados por índice desde `stopEvents[].m`. */
    stopMachines,
    /** Detenciones ubicadas en el tiempo: `r` = índice en stopReasons, `m` = índice en stopMachines. */
    stopEvents,
  }
}

/** Cuántos turnos anteriores se publican para deslizar. */
const HISTORY_MAX = 6
/** Días hacia atrás donde buscarlos. */
const HISTORY_LOOKBACK_DAYS = 12
/** Piezas mínimas para que un turno entre al historial (bajo eso no hubo proceso). */
const HISTORY_MIN_PIECES = 50

/**
 * Un bloque sin turno tiene que durar MÁS que la cola más larga admisible para
 * ser un turno del sensor: la misma vara que lo rechazó como cola (2 h).
 */
const SENSOR_SHIFT_MIN_MS = MAX_DURACION_COLA_SUELTA_MS

/**
 * Los bloques de producción de un `Unscheduled` que NINGÚN turno con nombre
 * reclama y que tienen tamaño de turno: el turno que marcó el sensor.
 *
 * Chonchi 26-sep-2026: hubo un turno extraordinario 16:15→22:55 (9.553 pz) que
 * nadie declaró en Shoplogix. Ya no se cuelga del Turno 2 como cola (ver
 * `esColaDeEsteTurno`), pero tampoco puede desaparecer del monitor: es
 * producción real de la línea, con sus paros y su cadencia, y Producción la va
 * a buscar en el link. Las horas salen del sensor —primera y última pieza—,
 * no de un horario que no existe.
 *
 * Qué NO entra: colas (las que sí son de un turno), ruido, y bloques cortos.
 * Un rato suelto de madrugada (293 ciclos un domingo) no es un turno y
 * mostrarlo como tal inventaría uno.
 *
 * ⚠ La vara de las 2 h es para un bloque que YA TERMINÓ: ahí hay que decidir si
 * fue un turno o un rato suelto. Mientras el bloque sigue corriendo no hay nada
 * que decidir —la línea está produciendo y ningún turno con nombre lo reclama—
 * y esperar 2 h dejaba el monitor mostrando el turno de ayer con la línea
 * andando. Chonchi 15-nov-2026: partieron 22:10 de un domingo, dos horas antes
 * del turno del lunes, y a las 22:50 Shoplogix llevaba 1.392 pz que el link no
 * mostraba (lo reportó Orel en vivo). Un bloque EN CURSO entra con la vara de
 * «esto es un turno y no una prueba» (`FORECAST_MIN_PIECES`). Si se corta antes
 * de las 2 h vuelve a salir: no deja un turno inventado en el historial. Y si
 * arranca un turno con nombre pegado a él, pasa a ser su arranque anticipado
 * (ver `loadOutsideShiftProduction`).
 *
 * @param {Array} machines — docs de `machines` del `Unscheduled`
 * @param {Array<{start: Date, end: Date}>} ventanasConNombre — turnos del día y adyacentes
 * @param {number|null} nowWallMs — reloj de PLANTA (wall-clock, el mismo de los
 *   intervals); null = no hay bloque en curso que valga (un doc ya cerrado).
 * @returns {Array<{start: number, end: number, pieces: number}>}
 */
function bloquesDelSensor(machines, ventanasConNombre, nowWallMs = null) {
  const sueltos = []
  for (const m of machines) {
    for (const iv of m.intervals || []) {
      if ((iv.cycles || 0) <= 0) continue
      const s = toDate(iv.startAt)
      if (!s) continue
      // Dentro de un turno con nombre ya lo cuenta ese turno.
      if (ventanasConNombre.some(v => distanciaA(s.getTime(), v) === 0)) continue
      sueltos.push(iv)
    }
  }
  const utiles = agruparTramos(sueltos).filter(t => t.pieces >= OUTSIDE_MIN_PIECES)
  const cadenas = []
  for (const t of [...utiles].sort((a, b) => a.start - b.start)) {
    const ult = cadenas[cadenas.length - 1]
    if (ult && t.start - ult.end <= MAX_CONTINUIDAD_MS) {
      ult.end = Math.max(ult.end, t.end)
      ult.pieces += t.pieces
    } else {
      cadenas.push({ start: t.start, end: t.end, pieces: t.pieces })
    }
  }
  // Mismo margen con que se sella un turno: la última pieza sincronizada va
  // siempre unos minutos detrás del reloj.
  const enCurso = (c) => nowWallMs != null
    && nowWallMs >= c.start
    && nowWallMs - c.end <= CLOSE_MARGIN_MS
    && c.pieces >= FORECAST_MIN_PIECES
  return cadenas.filter(c =>
    (c.end - c.start > SENSOR_SHIFT_MIN_MS || enCurso(c))
    && c.pieces >= HISTORY_MIN_PIECES
    // Si algún turno con nombre lo reclama como cola, es de ese turno.
    && !ventanasConNombre.some(v => esColaDeEsteTurno(c, v, ventanasConNombre.filter(o => o !== v))))
}

/** `HH:MM` wall-clock de un ms derivado de intervals (ya viene como wall-clock-as-UTC). */
function hhmmWall(ms) {
  const d = new Date(ms)
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
}

/**
 * Recorta las máquinas del `Unscheduled` a UN bloque y les da el resumen que
 * `buildMonitorLive` espera de un turno: totales del bloque, tiempos sumados
 * de sus propios states (el `shiftRuntimeBreakdown` del doc es de las 24 h) y
 * `expectedTotalCycles` en 0 — un turno que Shoplogix no configuró no tiene
 * meta, y heredarle la de las 24 h lo pondría «bajo meta» siempre.
 */
function maquinasDelBloque(machines, bloque) {
  const HOLGURA = 15 * 60_000
  return machines.map(m => {
    const intervals = (m.intervals || []).filter(iv => {
      const s = toDate(iv.startAt)
      return s && s.getTime() >= bloque.start && s.getTime() < bloque.end
    })
    const states = (m.states || []).filter(st => {
      const s = toDate(st.startAt)
      return s && s.getTime() >= bloque.start - HOLGURA && s.getTime() <= bloque.end + HOLGURA
    })
    const seg = (tipo) => states
      .filter(st => st.type === tipo && !esPlannedDowntime(st))
      .reduce((a, st) => a + (st.durationSec || 0), 0)
    return {
      ...m,
      intervals,
      states,
      totalCycles: intervals.reduce((a, iv) => a + (iv.cycles || 0), 0),
      expectedTotalCycles: 0,
      shiftRuntimeBreakdown: { uptimeSec: seg('uptime'), downtimeSec: seg('downtime'), breakSec: seg('break') },
      scheduledStart: new Date(bloque.start),
      scheduledEnd: new Date(bloque.end),
    }
  }).filter(m => m.totalCycles > 0)
}

/**
 * Los turnos del sensor de un `Unscheduled`, listos para `buildMonitorLive`.
 *
 * El id es `${dateKey}_Unscheduled@HH:MM` (hora de arranque real): conserva
 * «Unscheduled» para que la PWA sepa que no tiene horario configurado, y la
 * hora lo hace único y estable entre refrescos, que es lo que permite reusar
 * el live ya publicado igual que con cualquier turno cerrado.
 *
 * @returns {Promise<Array<{id: string, start: Date, end: Date, pieces: number, fuenteDocId: string, fuente: {parent: object, machines: Array}}>>}
 */
async function turnosDelSensor(db, plantSlug, unschId, unschParent, ventanasConNombre, nowWallMs = null) {
  const snap = await db.collection(`shoplogix/${plantSlug}/shifts/${unschId}/machines`).get()
  if (snap.empty) return []
  const machines = snap.docs.map(d => ({ id: d.id, ...d.data() }))
  const dateKey = unschId.slice(0, 10)
  return bloquesDelSensor(machines, ventanasConNombre, nowWallMs).map(b => {
    const id = `${dateKey}_Unscheduled@${hhmmWall(b.start)}`
    const parent = {
      shiftId: id.slice(11),
      scheduledStart: new Date(b.start),
      scheduledEnd: new Date(b.end),
      effectiveStart: new Date(b.start),
      effectiveEnd: new Date(b.end),
      lastSyncAt: unschParent?.lastSyncAt ?? null,
    }
    return { id, start: new Date(b.start), end: new Date(b.end), pieces: b.pieces, fuenteDocId: unschId, fuente: { parent, machines: maquinasDelBloque(machines, b) } }
  })
}

/**
 * Turnos anteriores de la línea, para poder deslizar hacia atrás desde el link.
 *
 * Reusa lo ya publicado (`prevHistory`) en vez de recomponer los seis en cada
 * refresco: **un turno cerrado ya no cambia**, y recomponerlo cuesta leer su
 * subcolección de máquinas más el rescate de piezas fuera de horario. Se
 * recompone solo el más reciente del historial, que todavía puede moverse por
 * el re-sync móvil (reescribe ayer cada hora y hace 2-3 días una vez al día).
 *
 * @returns {Promise<Array<{shiftDocId: string, dateKey: string, shiftId: string, live: object, extraordinario?: object}>>}
 *
 * @param {{prev: object, next: object}|null} sinTurno — memoria de qué
 *   `Unscheduled` ya se revisaron buscando turnos del sensor, por `lastSyncAt`
 *   del padre. Con el mismo sello, se reusan las entradas ya publicadas y no se
 *   lee su subcolección: en régimen el costo extra de esto es cero.
 */
async function buildMonitorHistory(db, plantSlug, currentShiftDocId, prevHistory = [], index = null, sinTurno = null) {
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const desde = shiftDateKey(nowWall, -HISTORY_LOOKBACK_DAYS)

  const esUnscheduled = (id) => /unscheduled/i.test(id)
  const esCandidato = (id) =>
    id !== currentShiftDocId &&
    id.slice(0, 10) >= desde

  let snaps
  if (index) {
    snaps = index.entries
      .filter(e => esCandidato(e.id))
      .map(e => ({ id: e.id, exists: true, data: () => e.data }))
  } else {
    const refs = await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()
    const candidatos = refs.filter(r => esCandidato(r.id))
    if (candidatos.length === 0) return []
    snaps = await db.getAll(...candidatos)
  }
  const turnos = []
  const conNombre = []   // {dateKey, ventana}: contra qué se mide lo suelto
  const unscheduled = []
  for (const snap of snaps) {
    if (!snap.exists) continue
    const d = snap.data() || {}
    if (esUnscheduled(snap.id)) { unscheduled.push({ id: snap.id, data: d }); continue }
    const start = toDate(d.scheduledStart)
    const end = toDate(d.scheduledEnd)
    if (start && end) conNombre.push({ dateKey: snap.id.slice(0, 10), ventana: { start, end } })
    const pieces = (d.machines || []).reduce((a, m) => a + (m.totalCycles || 0), 0)
    // Ordenar por el horario REAL y no por el id: "Turno 1" de Chonchi arranca
    // 21:30 y "Turno 2" a las 09:00, así que alfabéticamente quedan al revés.
    if (start && pieces >= HISTORY_MIN_PIECES) turnos.push({ id: snap.id, start, pieces })
  }
  // El turno vigente también compite por lo suelto de su día (no está en `snaps`).
  const vigente = index?.byId.get(currentShiftDocId)?.data
  if (vigente && !esUnscheduled(currentShiftDocId)) {
    const start = toDate(vigente.scheduledStart)
    const end = toDate(vigente.scheduledEnd)
    if (start && end) conNombre.push({ dateKey: currentShiftDocId.slice(0, 10), ventana: { start, end } })
  }

  const previos = new Map((prevHistory || []).map(h => [h.shiftDocId, h]))

  // Los turnos que marcó el sensor (ver `turnosDelSensor`).
  for (const u of unscheduled) {
    const sello = iso(toDate(u.data.lastSyncAt))
    /*
     * El sello dice «este Unscheduled ya se revisó», y eso solo vale mientras
     * siga publicado el historial que se construyó con él. Si el historial
     * viene vacío —se reconstruye de cero, o alguien lo reseteó— el sello haría
     * saltar la revisión sin nada que reusar y el turno del sensor se perdería
     * para siempre: pasó el 29-09 al recomponer los monitores tras el re-sync,
     * y el extraordinario del 26-09 desapareció del link de Chonchi.
     */
    const hayHistorialPrevio = (prevHistory || []).length > 0
    // Además del sello, el live reusado tiene que estar medido con la vara
    // vigente: sin esto el turno del sensor se quedaba con el desglose tbv 2
    // después del cambio a minutos de máquina (28-09).
    const conVaraVigente = [...previos.values()].every(h =>
      h.extraordinario?.fuenteDocId !== u.id || h.live?.timeBreakdown?.tbv === TBV)
    const yaVisto = hayHistorialPrevio && sello && sinTurno?.prev?.[u.id] === sello && conVaraVigente
    if (sinTurno && sello) sinTurno.next[u.id] = sello
    if (yaVisto) {
      // Mismo sello que la última vez: lo publicado sigue valiendo, sin leer.
      for (const h of previos.values()) {
        if (h.extraordinario?.fuenteDocId === u.id && h.live) {
          turnos.push({ id: h.shiftDocId, start: new Date(h.extraordinario.desde), pieces: h.live.totalPieces || 0, cacheado: h })
        }
      }
      continue
    }
    const dia = Date.parse(`${u.id.slice(0, 10)}T00:00:00Z`)
    const ventanas = conNombre
      .filter(c => Math.abs(Date.parse(`${c.dateKey}T00:00:00Z`) - dia) <= 86_400_000)
      .map(c => c.ventana)
    try {
      for (const t of await turnosDelSensor(db, plantSlug, u.id, u.data, ventanas, nowWall.getTime())) turnos.push(t)
    } catch {
      // Sin turnos del sensor este refresco; el historial normal sigue igual.
      if (sinTurno) delete sinTurno.next[u.id]
    }
  }
  turnos.sort((a, b) => b.start.getTime() - a.start.getTime())

  const out = []
  for (let i = 0; i < turnos.length && out.length < HISTORY_MAX; i++) {
    const t = turnos[i]
    const { id } = t
    // Un turno del sensor con sello vigente: se reusa tal cual, esté donde esté.
    if (t.cacheado) { out.push(t.cacheado); continue }
    const cacheado = previos.get(id)
    // i === 0 es el turno inmediatamente anterior: puede seguir moviéndose.
    // Y solo se reusa un live medido con la rejilla vigente: uno viejo dejaría
    // «Anterior» mostrando el desglose recortado para siempre.
    if (cacheado?.live && i > 0 && cacheado.live.timeBreakdown?.tbv === TBV
      && (cacheado.live.mantencion == null || cacheado.live.mantencion.clasif === MANT_CLASIF)) { out.push(cacheado); continue }
    try {
      const live = await buildMonitorLive(db, plantSlug, id, index, t.fuente ?? null)
      if (!live) continue
      const entrada = { shiftDocId: id, dateKey: id.slice(0, 10), shiftId: id.slice(11), live }
      if (t.fuente) {
        /*
         * Lo que la PWA necesita para decirlo bien: que este turno lo marcó el
         * sensor y no Shoplogix, con sus horas reales. `fuenteDocId` es lo que
         * permite reusarlo mientras el `Unscheduled` no cambie.
         */
        entrada.extraordinario = { desde: iso(t.start), hasta: iso(t.end), fuenteDocId: t.fuenteDocId }
      }
      out.push(entrada)
    } catch {
      if (cacheado?.live) out.push(cacheado)
    }
  }
  return out
}

/**
 * ── Turno de archivo: UN turno pasado, a pedido ─────────────────────────────
 *
 * El doc del monitor trae solo los últimos `HISTORY_MAX` turnos con su `live`
 * completo (la flecha instantánea). Orel pidió poder revisar al menos el último
 * mes desde el mismo link (20-11-2026). Subir `HISTORY_MAX` a ~60 acercaba el
 * doc al tope de 1 MB de Firestore, lo hacía pesado en el celular y encarecía
 * cada refresco. En vez de eso, «Ver otro día» pide UN turno a la función
 * `publicMonitorTurno`, autenticada con el mismo token del link.
 *
 * El listado de qué turnos existen NO cuesta nada: sale de `shiftStats`, que ya
 * viaja en el doc (45 días, todos los turnos con ≥ 500 pz).
 *
 * ⚠ Solo turnos con nombre. Los turnos del sensor (`Unscheduled@HH:MM`)
 * necesitan recortar el `Unscheduled` contra los turnos vecinos
 * (`turnosDelSensor`); `shiftStats` tampoco los lista, así que el selector
 * nunca los ofrece. Los recientes siguen visibles con la flecha.
 */
const ARCHIVO_COLLECTION = 'publicMonitorArchivo'
/** Hasta dónde se puede pedir: la misma ventana de `shiftStats`, que es la que arma el selector. */
const ARCHIVO_MAX_DIAS = SHIFT_INDEX_LOOKBACK_DAYS
/**
 * Un turno de más de 4 días ya no cambia: el re-sync móvil reescribe hasta 3
 * días atrás. Hasta entonces el archivo guardado vale 30 min.
 */
const ARCHIVO_ESTABLE_DIAS = 4
const ARCHIVO_TTL_RECIENTE_MS = 30 * 60_000
/** `YYYY-MM-DD_Nombre`: sin `/` (sería otra ruta de Firestore) y con largo acotado. */
const ARCHIVO_ID_RE = /^(\d{4}-\d{2}-\d{2})_([^/]{1,60})$/

/**
 * ¿Se puede pedir este turno? Devuelve el motivo del rechazo, o null si vale.
 * Pura: el endpoint la usa antes de leer nada.
 */
function motivoRechazoArchivo(shiftDocId, nowWall = shoplogixPolling.toChileWall(new Date())) {
  const m = ARCHIVO_ID_RE.exec(String(shiftDocId || ''))
  if (!m) return 'FORMATO'
  if (/unscheduled/i.test(m[2])) return 'SENSOR'
  if (m[1] < shiftDateKey(nowWall, -ARCHIVO_MAX_DIAS)) return 'MUY_VIEJO'
  if (m[1] > shiftDateKey(nowWall, 1)) return 'FUTURO'
  return null
}

/**
 * Índice acotado alrededor de UN turno (−15 d … +3 d): lo que `buildMonitorLive`
 * mira de vecinos (cola fuera de horario: ayer/hoy/mañana; inferencias de
 * cierre: turnos recientes). Sin índice caería al camino legado, que lista la
 * colección completa (~400 lecturas) — inaceptable en un endpoint público.
 */
async function loadShiftIndexAround(db, plantSlug, dateKey) {
  const dia = Date.parse(`${dateKey}T00:00:00Z`)
  const desde = new Date(dia - 15 * 86_400_000).toISOString().slice(0, 10)
  const hasta = new Date(dia + 3 * 86_400_000).toISOString().slice(0, 10)
  const snap = await db.collection(`shoplogix/${plantSlug}/shifts`)
    .where(FieldPath.documentId(), '>=', desde)
    .where(FieldPath.documentId(), '<', `${hasta}~`)
    .get()
  const entries = snap.docs.map(d => ({ id: d.id, data: d.data() }))
  return { plantSlug, desde, entries, byId: new Map(entries.map(e => [e.id, e])) }
}

/**
 * La lista de turnos que ofrece «Ver otro día»: solo id, hora de arranque y
 * piezas, de los 45 días del índice. ~90 entradas × ~40 B ≈ 4 KB en el doc y
 * cero lecturas (el índice ya está cargado). No se usa `shiftStats` para esto:
 * tiene tope de 62 turnos, que en una planta de 3 turnos son 3 semanas.
 *
 * Mismos criterios que el historial: sin `Unscheduled` (ver arriba), con el
 * piso de piezas de `HISTORY_MIN_PIECES` y sin el turno vigente.
 *
 * @returns {Array<{id: string, ini: string|null, pz: number}>} del más nuevo al más viejo.
 */
function listarTurnosArchivo(index, currentShiftDocId) {
  if (!index) return []
  const out = []
  for (const e of index.entries) {
    if (e.id === currentShiftDocId || /unscheduled/i.test(e.id) || !ARCHIVO_ID_RE.test(e.id)) continue
    const d = e.data || {}
    const pz = (d.machines || []).reduce((a, m) => a + (m.totalCycles || 0), 0)
    if (pz < HISTORY_MIN_PIECES) continue
    const s = toDate(d.scheduledStart)
    out.push({ id: e.id, ini: s ? hhmmWall(s.getTime()) : null, pz, _t: s ? s.getTime() : 0 })
  }
  // Por el arranque REAL, no por el id: «Turno 1» de Chonchi arranca 21:30 y «Turno 2» a las 09:00.
  out.sort((a, b) => (b.id.slice(0, 10).localeCompare(a.id.slice(0, 10))) || (b._t - a._t) || b.id.localeCompare(a.id))
  return out.map(({ _t, ...r }) => r)
}

/** ¿El archivo guardado sirve todavía? Misma vara que el historial: rejilla y clasificación vigentes. */
function archivoVigente(guardado, dateKey, nowWall, nowMs = Date.now()) {
  const live = guardado?.live
  if (!live || live.timeBreakdown?.tbv !== TBV) return false
  if (live.mantencion != null && live.mantencion.clasif !== MANT_CLASIF) return false
  if (dateKey <= shiftDateKey(nowWall, -ARCHIVO_ESTABLE_DIAS)) return true
  const edad = nowMs - Date.parse(guardado.builtAt || '')
  return Number.isFinite(edad) && edad < ARCHIVO_TTL_RECIENTE_MS
}

/**
 * Un turno pasado, con la misma forma que una entrada de `history`. Lo arma
 * una vez y lo guarda en `publicMonitorArchivo` (solo servidor): el segundo
 * que lo pida no lee `shoplogix/`.
 *
 * @returns {Promise<{shiftDocId: string, dateKey: string, shiftId: string, live: object}|null>}
 *   null si el turno no existe o no tiene máquinas.
 */
async function buildTurnoArchivo(db, plantSlug, shiftDocId, { nowWall = shoplogixPolling.toChileWall(new Date()), nowMs = Date.now() } = {}) {
  const dateKey = shiftDocId.slice(0, 10)
  const ref = db.collection(ARCHIVO_COLLECTION).doc(`${plantSlug}__${shiftDocId}`)
  let guardado = null
  try {
    const snap = await ref.get()
    guardado = snap.exists ? snap.data() : null
  } catch {
    guardado = null
  }
  /* Las causas imputadas no se guardan en el archivo: se leen al pedirlo, porque un turno viejo se puede imputar hoy. */
  const entrada = async (live) => (await conImputaciones(db, { plantSlug }, [{ shiftDocId, dateKey, shiftId: shiftDocId.slice(11), live }]))[0]
  const vigente = archivoVigente(guardado, dateKey, nowWall, nowMs)
  /* Un archivo guardado antes del 07-12 no trae el Grader: se le agrega una vez, sin volver a armar el turno. */
  const faltaGrader = lineaDelEspejo(plantSlug) != null && vigente && !('grader' in guardado.live)
  if (vigente && !faltaGrader) return entrada(guardado.live)
  if (faltaGrader) {
    const conG = await conGrader(db, { plantSlug, shiftDocId }, guardado.live)
    if ('grader' in conG) {
      try {
        await ref.set({ ...guardado, live: conG })
      } catch {
        // Sin guardar igual se responde.
      }
    }
    return entrada(conG)
  }

  const index = await loadShiftIndexAround(db, plantSlug, dateKey)
  if (!index.byId.has(shiftDocId)) return null
  const armado = await buildMonitorLive(db, plantSlug, shiftDocId, index)
  if (!armado) return null
  const live = lineaDelEspejo(plantSlug) != null ? await conGrader(db, { plantSlug, shiftDocId }, armado) : armado
  try {
    await ref.set({ plantSlug, shiftDocId, live, builtAt: new Date(nowMs).toISOString() })
  } catch {
    // Sin guardar igual se responde: la próxima vez se vuelve a armar.
  }
  return entrada(live)
}

/** Turnos del MISMO nombre que se publican para pronosticar el cierre. */
const FORECAST_MAX = 10
/** Un punto cada 15 min alcanza para proyectar y deja el resumen liviano. */
const FORECAST_STEP_MIN = 15
/** Debajo de esto no fue un turno: fue una prueba o un arranque abortado. */
const FORECAST_MIN_PIECES = 500
const FORECAST_MIN_PROD_MIN = 60

/**
 * Resumen liviano de un turno para el pronóstico: su curva acumulada indexada
 * en minutos desde el arranque, más los tres datos que usa el diagnóstico.
 *
 * No viaja la serie completa (~100 puntos por turno): con diez turnos eso
 * engordaría el doc público sin aportar — proyectar no necesita el detalle de
 * cinco minutos.
 */
function resumirParaForecast(live) {
  const serie = (live?.series || []).filter(p => p && p.t)
  if (serie.length < 3) return null
  const t0 = Date.parse(serie[0].t)
  if (Number.isNaN(t0)) return null

  /*
   * ⚠⚠ Objetos {m, p} y NO pares [m, p]: **Firestore rechaza los arrays
   * anidados** ("Property array contains an invalid nested entity") y el write
   * del patch falla ENTERO — no solo este campo. Costó tener el monitor
   * congelado 25 minutos en producción el 13-08: el cálculo se había probado
   * leyendo, nunca escribiendo.
   */
  const curve = []
  let acum = 0
  let proximo = 0
  for (const p of serie) {
    acum += p.pieces || 0
    const min = Math.round((Date.parse(p.t) - t0) / 60_000) + 5
    if (min >= proximo) {
      curve.push({ m: min, p: acum })
      proximo = min + FORECAST_STEP_MIN
    }
  }
  // El cierre siempre entra: es el punto que ancla toda la proyección.
  const ultimo = curve[curve.length - 1]
  const finMin = Math.round((Date.parse(serie[serie.length - 1].t) - t0) / 60_000) + 5
  if (!ultimo || ultimo.m !== finMin) curve.push({ m: finMin, p: acum })
  if (curve.length < 3) return null

  /*
   * ⚠ Fuera los turnos que apenas arrancaron. Visto al probarlo en Filete: el
   * 1-ago figura con 180 piezas en 16 minutos —una prueba, no un turno— y como
   * referencia envenena las dos cosas que alimenta: su ratio distorsiona la
   * proyección y su velocidad (11 pz/min en 16 min) el diagnóstico.
   */
  const total = live.totalPieces ?? acum
  const producingMin = live.timeBreakdown?.producingMin ?? 0
  if (total < FORECAST_MIN_PIECES || producingMin < FORECAST_MIN_PROD_MIN) return null

  const micro = (live.topStops || []).find(s => /micro/i.test(s.reason || ''))
  /*
   * El desglose del tiempo viaja entero: sin ventana/convenio/paradas del turno
   * anterior no se puede explicar POR QUE hoy cerro distinto (el 14-08 hizo 788
   * pz menos que el 13 siendo mas rapido: la diferencia era 80 min de ventana
   * y 17 de convenio, y eso solo se ve con estos tres numeros).
   */
  const tb = live.timeBreakdown || {}
  return {
    curve, total, producingMin, micro: micro?.count ?? null,
    /*
     * Lo que Shoplogix esperaba de este turno YA CERRADO. Es la unica forma de
     * tener una meta firme cuando nadie cargo una cuota: en el turno EN CURSO
     * `expectedPieces` se completa sobre la marcha (medido la noche del 25-08:
     * 15.821 -> 20.875 en el mismo turno), asi que como meta en vivo corre
     * hacia arriba. Ver `objetivoDelTurno` en la PWA.
     */
    expected: live.expectedPieces ?? null,
    windowMin: tb.windowMin ?? null,
    plannedMin: tb.plannedMin ?? null,
    recoverableMin: tb.recoverableMin ?? null,
    // La versión viene del PROPIO desglose: sellarla con una constante acá
    // re-etiquetaría como nuevos números medidos con la vara vieja.
    tbv: tb.tbv ?? null,
  }
}


/**
 * Cuántos turnos guarda el arreglo liviano de estadísticas. 62 = un mes de 31 días con dos turnos: el «mes» del Duelo
 * cubre el mes ENTERO (con 40, ~20 días, se le caían los primeros días). Medido el 29-10: cada entrada pesa 3,6 KB
 * (Eviscerado) y el doc 291 KB; con 62 queda en ~370 KB, lejos del límite de 1 MB. Las 22 nuevas se arman de a
 * `STATS_NUEVOS_POR_CORRIDA`.
 */
const STATS_MAX = 62
/**
 * Cuántas entradas NUEVAS se construyen por corrida.
 *
 * ⚠ `buildMonitorLive` lee los ciclos del turno: construir 40 de una es un
 * pico de lecturas y de tiempo en una función que corre cada pocos minutos.
 * El arreglo se va llenando solo, unas pocas por vez, y mientras tanto la app
 * usa las que ya hay — que es exactamente cómo se comporta hoy el historial.
 */
const STATS_NUEVOS_POR_CORRIDA = 5

/**
 * Gracia de las imputaciones tardías (fase 3 de `docs/PLAN_CIERRE_DUELO.md`, 29-10-2026).
 *
 * ⚠ Las causas se imputan DESPUÉS del turno. El re-sync móvil las trae a
 * `shoplogix/` hasta J+3 a las 12:00 (ayer cada hora; hace 2 y 3 días, una vez
 * al día), pero el caché de abajo reusaba toda entrada con `i > 0`: las noches
 * Ev del 27 y 28-10 siguieron con «Detencion» 96 y 91 min sin imputar cuando
 * Shoplogix ya decía ACUMULACION RECHAZO, Falta MMPP… Si la causa hubiera sido
 * técnica, el Duelo habría contado mal la falla sin ningún aviso.
 *
 * Por eso una entrada de los últimos STATS_GRACIA_DIAS se rearma cuando cambia
 * la huella de su turno (`hu`). `lastSyncAt` no sirve de huella: el re-sync
 * horario lo mueve aunque nada cambie. Tope por corrida aparte del de nuevos.
 */
const STATS_GRACIA_DIAS = 3
const STATS_GRACIA_POR_CORRIDA = 2

/**
 * Huella de lo que puede cambiar en un turno cerrado: piezas y causas por
 * máquina. Sale del doc padre que el índice ya leyó (`machines[].stateAggregates`,
 * sumado por el sync desde los mismos states), así que no cuesta lecturas.
 * null = el padre no trae agregados: sin huella no se rearma nada.
 */
function huellaTurno(parent) {
  const ms = Array.isArray(parent?.machines) ? parent.machines : []
  if (!ms.some(m => Array.isArray(m?.stateAggregates))) return null
  const base = ms
    .map(m => [String(m.machineid ?? m.name ?? ''), m.totalCycles ?? 0,
      (m.stateAggregates || []).map(s => [s.type ?? '', s.name ?? '', s.reason ?? '', s.durationSec ?? 0, s.count ?? 0].join('|')).sort()])
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  return require('crypto').createHash('sha1').update(JSON.stringify(base)).digest('base64').slice(0, 12)
}

/**
 * Estadística LIVIANA de los últimos turnos, de TODOS los nombres.
 *
 * Por qué existe además de `forecastHistory`:
 *  - `forecastHistory` guarda la CURVA (lo pesado) y solo del MISMO turno,
 *    porque su trabajo es pronosticar el cierre.
 *  - Esto guarda lo que necesitan el Pareto, la banda y la tendencia —minutos
 *    y causas—, sin curva y con día y noche juntos, para poder comparar un
 *    turno contra otro y elegir la ventana («últimos 5/10/30»).
 *
 * Sin esto, «lo que se repite» solo podía mirar los 6 turnos de `history`, que
 * cargan la serie completa de cada uno y por eso son pocos.
 */
/** Tope de paradas por turno en `shiftStats[].paradas` (se guardan las más largas). */
const PARADAS_MAX = 120

/** `recoverable[].tramos` → `[{ c, t, s, m }]` en orden de reloj, con tope. */
function paradasCompactas(recoverable) {
  const todas = []
  recoverable.forEach((c, ci) => {
    for (const x of c.tramos || []) {
      if (!x || typeof x.t !== 'string' || !(x.s > 0)) continue
      todas.push({ c: ci, t: x.t, s: x.s, m: Array.isArray(x.m) ? x.m : [], o: x.o ?? 0 })
    }
  })
  const recortadas = todas.length > PARADAS_MAX
    ? todas.slice().sort((a, b) => b.s - a.s).slice(0, PARADAS_MAX)
    : todas
  // Por `o` y no por `t`: en el turno de noche 01:10 va después de 23:40.
  return recortadas.sort((a, b) => a.o - b.o).map(({ o: _o, ...x }) => x)
}

/**
 * Índice del arranque PRODUCTIVO de una serie de 5 min (primer tramo con piezas,
 * saltando picos sueltos). Es la MISMA regla que `arranqueProductivo` de
 * `buildMonitorLive` y que `desdePrimeraPieza` de la PWA: el eje de la curva del
 * rival tiene que partir del mismo origen que el de hoy. -1 si no hay piezas.
 */
function indiceArranqueProductivo(serie) {
  const conPz = []
  serie.forEach((p, i) => { if ((p.pieces || 0) > 0) conPz.push(i) })
  if (conPz.length === 0) return -1
  let inicio = conPz[0]
  for (let k = 1; k < conPz.length; k++) {
    const huecoMin = (conPz[k] - conPz[k - 1] - 1) * INTERVAL_MIN
    if (huecoMin > 60) inicio = conPz[k]
    else break
  }
  return inicio
}

/** Una parada tiene que durar al menos esto para marcarse en el gráfico del Duelo. */
const EV_MIN_SEG = 300
/** Tope de marcas por turno en `shiftStats[].duelo.ev` (se guardan las más largas). */
const EV_MAX = 16

/**
 * Las paradas largas de un turno para el gráfico del Duelo: `[{ n, o, d, p? }]` con `n` = causa, `o` = minutos desde
 * el inicio PLANIFICADO, `d` = minutos de duración y `p: 1` si es programada (colación, reunión…). Las máquinas se
 * unen por causa (si tres Baader paran a la vez por la misma causa es UNA marca) y solo quedan las de 5 min o más.
 * Sale de `stopEvents`, así que la colación y la falta de materia prima ya vienen ahí. Siempre devuelve un arreglo.
 */
function eventosDelDuelo(l, iniMs) {
  if (!Number.isFinite(iniMs)) return []
  const causas = l?.stopReasons || []
  const porCausa = new Map()
  for (const e of l?.stopEvents || []) {
    const n = causas[e.r]
    const f = Date.parse(e.f)
    if (!n || !Number.isFinite(f) || !(e.s > 0)) continue
    if (!porCausa.has(n)) porCausa.set(n, [])
    porCausa.get(n).push([f, f + e.s * 1000])
  }
  const out = []
  for (const [n, rangos] of porCausa) {
    rangos.sort((x, y) => x[0] - y[0])
    const unidos = []
    for (const r of rangos) {
      const u = unidos[unidos.length - 1]
      if (u && r[0] <= u[1]) u[1] = Math.max(u[1], r[1])
      else unidos.push([r[0], r[1]])
    }
    for (const [d0, d1] of unidos) {
      if ((d1 - d0) / 1000 < EV_MIN_SEG) continue
      out.push({ n, o: Math.round((d0 - iniMs) / 60_000), d: Math.round((d1 - d0) / 60_000), ...(esParoPlanificado(n) ? { p: 1 } : {}) })
    }
  }
  return out.sort((x, y) => y.d - x.d).slice(0, EV_MAX).sort((x, y) => x.o - y.o)
}

/**
 * Lo que el Duelo de equipos necesita de un turno YA CERRADO y que `shiftStats`
 * no traía. Todo compacto y sin `undefined` (Firestore lo rechaza):
 *  - `h0`: hora planificada de inicio (HH:MM, hora de planta). De acá sale si el
 *    turno fue de día o de noche — no del nombre.
 *  - `ini`: minutos entre ese inicio planificado y el arranque productivo (tramos de 5 min).
 *  - `uh`: piezas de la última hora del horario planificado.
 *  - `mic`: minutos de micro detención sumados entre máquinas (clasificación oficial).
 *  - `alim`: llenado por puesto = piezas ÷ (esperado × minutos andando), tope 100.
 *  - `ev`: paradas de 5 min o más (colación, falta de materia prima, fallas…) ubicadas desde el
 *    inicio planificado, para marcarlas en la carrera. Ver `eventosDelDuelo`.
 *  - `cv`/`cvp`/`cvm`: curva acumulada compacta (cada 15 min) para correr un turno pasado. Ver `curvaCompacta`.
 */
function resumenDuelo(l, serieMin = null) {
  const serie = (l?.series || []).filter(p => p && p.t)
  const iniMs = Date.parse(l?.scheduledStart ?? '')
  const finMs = Date.parse(l?.plannedEnd ?? l?.scheduledEnd ?? '')
  const i0 = indiceArranqueProductivo(serie)
  const ini = i0 >= 0 && Number.isFinite(iniMs)
    ? Math.max(0, Math.round((Date.parse(serie[i0].t) - iniMs) / 60_000))
    : null
  const uh = Number.isFinite(finMs) && serie.length
    ? serie
      .filter(p => { const t = Date.parse(p.t); return t >= finMs - 60 * 60_000 && t < finMs })
      .reduce((a, p) => a + (p.pieces || 0), 0)
    : null
  const mant = l?.mantencion?.porMaquina
  const mic = Array.isArray(mant) ? Math.round(mant.reduce((a, m) => a + (m.microMin || 0), 0) * 10) / 10 : null
  /* ⚠ Los datos que faltan NO viajan como null: la clave simplemente no existe
     (el test de «documento válido» exige que ningún valor sea null/undefined). */
  const alim = (l?.machines || []).map(m => ({
    n: m.name,
    ...(m.targetCpm > 0 && m.uptimeSec > 0
      ? { f: Math.min(100, Math.round((100 * (m.pieces || 0)) / (m.targetCpm * (m.uptimeSec / 60)))) }
      : {}),
  }))
  return {
    ...(Number.isFinite(iniMs) ? { h0: new Date(iniMs).toISOString().slice(11, 16) } : {}),
    ...(ini != null ? { ini } : {}),
    ...(uh != null ? { uh } : {}),
    ...(mic != null ? { mic } : {}),
    alim,
    ev: eventosDelDuelo(l, iniMs),
    ...curvaCompacta(l),
    /* Micro por hora de producción y por máquina, con la MISMA regla que `mic` (ver `microH` en `buildMonitorLive`):
       `micH` suma ≈ `mic` y `micM` es `mic` por máquina, en el orden de `machines`. Siempre arreglos (vacíos sin dato):
       `micH` presente es lo que marca al turno como ya rearmado en el caché. */
    micH: Array.isArray(l?.mantencion?.microH) ? l.mantencion.microH : [],
    micM: Array.isArray(mant) ? mant.map((m) => Math.round((m.microMin || 0) * 10) / 10) : [],
    ...minutosA90(serieMin, l?.machines),
  }
}

/** Una máquina rinde «a ritmo» cuando produce al menos esta fracción de su esperado en el minuto. */
const V90_FRACCION = 0.9

/**
 * Minutos sostenidos a ≥ 90 % del esperado, de la serie minuto a minuto ARCHIVADA del turno (`seriesMinuto`):
 *  - `v90`: minutos en que la LÍNEA (suma de máquinas) produjo ≥ 90 % de la suma de sus esperados.
 *  - `v90m`: lo mismo por máquina, en el orden de `machines` (máquina que falta en la serie: no se publica nada).
 * Sin esperado en alguna máquina no se puede afirmar «a ritmo»: `v90` y `v90m` no viajan, pero `v90m: []` queda como
 * marca de «ya mirado» (si no, el caché volvería a rearmar ese turno para siempre). Sin serie: `{}` (la clave
 * no existe y el turno sigue sin dato, que es lo honesto: Shoplogix no devuelve el minuto a minuto de turnos viejos).
 */
function minutosA90(serieMin, machines) {
  if (!serieMin) return {}
  if (!Array.isArray(serieMin.maquinas) || !serieMin.maquinas.length || !Array.isArray(machines) || !machines.length) return { v90m: [] }
  const porId = new Map(serieMin.maquinas.map((m) => [m.id, m]))
  const mias = machines.map((m) => porId.get(m.id))
  if (mias.some((m) => !m || !Array.isArray(m.cycles) || !(m.esperado > 0))) return { v90m: [] }
  const largo = Math.min(...mias.map((m) => m.cycles.length))
  const esperadoLinea = mias.reduce((a, m) => a + m.esperado, 0)
  let linea = 0
  const porMaq = mias.map(() => 0)
  for (let i = 0; i < largo; i++) {
    let suma = 0
    mias.forEach((m, k) => {
      const c = m.cycles[i] || 0
      suma += c
      if (c >= V90_FRACCION * m.esperado) porMaq[k]++
    })
    if (suma >= V90_FRACCION * esperadoLinea) linea++
  }
  return { v90: linea, v90m: porMaq }
}

/** Paso (min) de la curva compacta `shiftStats[].duelo.cv`: ~32 puntos por turno de 8 h. */
const DUELO_CV_PASO_MIN = 15

/**
 * Curva acumulada compacta de un turno cerrado, para que el Duelo corra un turno PASADO contra el del otro horario
 * de su jornada (`rivalCurve` solo existe para el turno vigente). Mismo origen que `curvaDesdeArranque` (el arranque
 * productivo). Formato: `cv` = piezas acumuladas a los minutos `paso, 2·paso, …`; el ÚLTIMO valor es el cierre del
 * turno y cae en el minuto `cvm` (casi nunca múltiplo del paso). `cvp` = paso. Sin curva: `cv: []` (nunca null ni
 * undefined: Firestore) — y un arreglo siempre presente es lo que marca el turno como ya rearmado en el caché.
 */
function curvaCompacta(live, paso = DUELO_CV_PASO_MIN) {
  const vacia = { cv: [], cvp: paso }
  const serie = (live?.series || []).filter(p => p && p.t)
  const i0 = indiceArranqueProductivo(serie)
  if (i0 < 0) return vacia
  let ult = serie.length - 1
  while (ult > i0 && !((serie[ult].pieces || 0) > 0)) ult--
  const t0 = Date.parse(serie[i0].t)
  if (Number.isNaN(t0)) return vacia
  const pts = []
  let acum = 0
  for (let i = i0; i <= ult; i++) {
    acum += serie[i].pieces || 0
    pts.push({ m: Math.round((Date.parse(serie[i].t) - t0) / 60_000) + INTERVAL_MIN, p: acum })
  }
  const fin = pts[pts.length - 1]
  if (!fin || !(fin.m > 0)) return vacia
  const n = Math.ceil(fin.m / paso)
  const cv = []
  let j = 0
  for (let k = 1; k < n; k++) {
    while (j + 1 < pts.length && pts[j + 1].m <= k * paso) j++
    cv.push(pts[j].m <= k * paso ? pts[j].p : 0)
  }
  cv.push(fin.p)
  return { cv, cvp: paso, cvm: fin.m }
}

async function buildShiftStats(db, plantSlug, currentShiftDocId, prev = [], history = [], forecast = [], index = null, descartados = null, seriesMin = []) {
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const desde = shiftDateKey(nowWall, -SHIFT_INDEX_LOOKBACK_DAYS)

  const idsCrudos = index
    ? index.entries.map(e => e.id)
    : (await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()).map(r => r.id)
  const ids = idsCrudos
    /*
     * ⚠ Sin «Unscheduled»: es el cajón de lo que cae fuera de horario, no un
     * turno — el historial ya lo descarta por la misma razón. Se coló en la
     * primera corrida real (16-08) porque el de 520 pz pasaba el piso de
     * piezas, y habría aparecido como «turno» propio en el selector Día/Noche.
     */
    .filter(id => id.slice(0, 10) >= desde && id !== currentShiftDocId && id.slice(11) !== 'Unscheduled')
    .sort()
    .reverse()
    .slice(0, STATS_MAX)

  const previos = new Map((prev || []).map(h => [h.shiftDocId, h]))
  // Lives que este mismo refresco ya construyó: se aprovechan gratis.
  // Solo los que ya traen `tramos` por causa (lives anteriores al 27-10-2026 no
  // los tienen y se reconstruyen para poder armar `paradas`).
  const yaConstruidos = new Map([
    ...(history || [])
      .filter(h => h.live?.timeBreakdown?.tbv === TBV && (h.live.timeBreakdown.recoverable || []).every(c => Array.isArray(c.tramos))
        /* Los lives anteriores al micro por hora no lo traen: reusarlos sellaría `micH: []` para siempre. */
        && (h.live.mantencion == null || Array.isArray(h.live.mantencion.microH)))
      .map(h => [h.shiftDocId, h.live]),
  ])
  const conCurva = new Set((forecast || []).map(f => f.shiftDocId))
  /* Series minuto a minuto archivadas (≤ 6 turnos): de ahí salen los minutos a ≥ 90 % de `duelo.v90`. */
  const serieDe = new Map((seriesMin || []).filter(e => e && e.shiftDocId).map(e => [e.shiftDocId, e]))

  /* Sin índice (llamadores esporádicos) no hay huella: se conserva el caché de siempre. */
  const desdeGracia = shiftDateKey(nowWall, -STATS_GRACIA_DIAS)
  const huellaDe = (id) => (index ? huellaTurno(index.byId.get(id)?.data) : null)

  const out = []
  let nuevos = 0
  let rearmadosGracia = 0
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    const cacheado = previos.get(id)
    const hu = huellaDe(id)
    /* Una entrada sin `hu` (anterior a este cambio, o armada con un live del historial) cuenta como cambio: se rearma una vez. */
    const cambioEnGracia = i > 0 && !!cacheado && hu != null && id.slice(0, 10) >= desdeGracia && cacheado.hu !== hu
    if (cambioEnGracia && rearmadosGracia >= STATS_GRACIA_POR_CORRIDA) { out.push(cacheado); continue }
    // i === 0 es el turno anterior: el re-sync móvil todavía puede moverlo.
    // `porMaquina` entra con el mismo criterio que `expected` en el pronóstico:
    // sin forzar el rearmado, las entradas viejas nunca lo tendrían y el delta
    // por máquina tardaría 45 días en poblarse solo. Se compara contra
    // `undefined` a propósito — un turno sin máquinas guarda `[]` y NO se rearma.
    if (cacheado && i > 0 && !cambioEnGracia && cacheado.tbv === TBV && cacheado.porMaquina !== undefined && cacheado.paradas !== undefined && cacheado.duelo !== undefined && Array.isArray(cacheado.duelo.ev) && Array.isArray(cacheado.duelo.cv)
      /* 5b (28-10-2026): micro por hora/máquina y minutos de línea por causa. Un turno sin ellos se rearma de a
         STATS_NUEVOS_POR_CORRIDA; y uno que ahora SÍ tiene su serie minuto a minuto archivada y aún no trae `v90m`, una vez. */
      && Array.isArray(cacheado.duelo.micH) && Array.isArray(cacheado.duelo.micM)
      && (cacheado.recoverable || []).every(c => c.lineMin !== undefined)
      && (Array.isArray(cacheado.duelo.v90m) || !serieDe.has(id))) {
      out.push(cacheado); continue
    }
    /*
     * ⚠ Los DESCARTADOS también se recuerdan. Un turno que no pasa el piso de
     * piezas (o no tiene desglose) nunca entra al arreglo, así que el caché de
     * arriba jamás lo encuentra — y se reconstruía COMPLETO en cada refresco,
     * para siempre. Con 5 pruebas descartadas eran +15 barridos de colección
     * por patch, permanentes (parte de la fuga de agosto 2026). El descarte de
     * un turno cerrado es tan estable como su resumen: se anota una vez y no
     * se vuelve a mirar (salvo en i === 0, que aún puede moverse).
     */
    if (descartados && i > 0 && !cacheado && descartados.has(id)) continue
    /* Si cambió en gracia, el live del historial puede ser el viejo: se lee de nuevo desde `shoplogix/`. */
    const live = cambioEnGracia ? null : yaConstruidos.get(id)
    if (!live && !cambioEnGracia && nuevos >= STATS_NUEVOS_POR_CORRIDA) {
      if (cacheado) out.push(cacheado)
      continue
    }
    try {
      const l = live || await buildMonitorLive(db, plantSlug, id, index)
      if (cambioEnGracia) rearmadosGracia++
      else if (!live) nuevos++
      const tb = l?.timeBreakdown
      if (!tb || !(tb.windowMin > 0)) {
        if (cacheado) out.push(cacheado)
        else if (i > 0) descartados?.add(id)
        continue
      }
      /*
       * ⚠ El MISMO piso de piezas que el pronóstico, y por la misma razón: en
       * Filete el 1-ago figura con 180 piezas y el 28-jul con 42 — son
       * pruebas, no turnos. Coladas en la muestra envenenan las tres piezas
       * que alimenta: un "turno" de 16 min con 5 de parada da 31% de tiempo
       * recuperable y arrastra la mediana, la banda y el ranking.
       * Solo el piso de PIEZAS (no el de minutos): es el criterio robusto y
       * las dos pruebas reales caen por él.
       */
      const total = l.totalPieces ?? 0
      if (total < FORECAST_MIN_PIECES) {
        if (cacheado) out.push(cacheado)
        else if (i > 0) descartados?.add(id)
        continue
      }
      out.push({
        shiftDocId: id,
        dateKey: id.slice(0, 10),
        shiftId: id.slice(11),
        total,
        producingMin: tb.producingMin ?? 0,
        windowMin: tb.windowMin ?? null,
        plannedMin: tb.plannedMin ?? null,
        recoverableMin: tb.recoverableMin ?? null,
        /* Las causas, que es lo que `forecastHistory` no trae: sin ellas el
           Pareto no puede mirar más allá de los 6 turnos de `history`.
           Solo reason/min/count — ni paradas sueltas ni comentarios. */
        recoverable: (tb.recoverable || []).map(c => ({
          reason: c.reason, min: c.min, count: c.count ?? 0,
          /* Minutos de LÍNEA y equivalentes (peso 1/N por máquina) de la causa, los mismos que muestra «El turno»:
             el «Por qué» del Duelo usa `equivMin ?? lineMin ?? min` y cuadra con él. Solo si el desglose los trae. */
          ...(Number.isFinite(c.lineMin) ? { lineMin: c.lineMin } : {}),
          ...(Number.isFinite(c.equivMin) ? { equivMin: c.equivMin } : {}),
        })),
        /*
         * Piezas de CADA máquina en ese turno (pedido de Orel, 31-08: «que cada
         * Baader compita contra sí misma»). Con `producingMin` de acá arriba, la
         * PWA reconstruye el mismo «aporte al promedio» que muestra en vivo
         * (piezas ÷ minutos produciendo de la línea) para turnos pasados.
         *
         * Va acá y NO en `forecastHistory` a propósito: ese arreglo filtra por
         * NOMBRE EXACTO de turno, y en Chonchi el turno de hoy se llama «Turno 1
         * Lunes» mientras los otros lunes se llaman «Turno 1» — comparar por
         * nombre exacto dejaba 4 turnos en 30 días. Este arreglo trae todos los
         * nombres y la PWA agrupa por NÚMERO de turno. Además, tocar el filtro
         * de `forecastHistory` cambiaría el pronóstico, que no está en cuestión.
         * Costo: ~3 máquinas × 40 turnos ≈ 3,5 KB. Claves cortas por eso.
         */
        porMaquina: (l.machines || []).map(m => ({ n: m.name, p: m.pieces ?? 0 })),
        /*
         * Cada parada recuperable del turno, ubicada en el reloj (detalle por
         * semana de «De quién fue la pérdida», 27-10-2026). Son los tramos de
         * LÍNEA que cuenta `recoverable[].count`: `c` = índice en `recoverable`,
         * `t` = inicio HH:MM:SS hora de planta, `s` = segundos, `m` = índices en
         * `porMaquina` (mismo orden que `machines`). Existe desde los turnos
         * reconstruidos a partir del 27-10-2026; antes, la PWA dice «sin dato».
         * Tope de PARADAS_MAX por turno (las más largas) para no engordar el doc:
         * ~50 paradas × 40 turnos × ~35 B ≈ 70 KB.
         */
        paradas: paradasCompactas(tb.recoverable || []),
        /* Duelo de equipos (27-10-2026): arranque, última hora, micro detenciones
           y llenado por puesto de este turno. Ver `resumenDuelo`. */
        duelo: resumenDuelo(l, serieDe.get(id)),
        /*
         * ⚠⚠ NUNCA `undefined` en un doc de Firestore: lo rechaza y el write
         * del patch falla ENTERO — no solo este campo. Pasó el 16-08: cada
         * refresco de CADA monitor murió con «Cannot use undefined as a
         * Firestore value (shiftStats.0.tieneCurva)» y el espejo quedó
         * congelado 40 minutos. El mismo gotcha del 13-08 con los arrays
         * anidados, y la misma causa: probado leyendo (tests), nunca
         * escribiendo. El campo solo existe cuando es true.
         */
        ...(conCurva.has(id) ? { tieneCurva: true } : {}),
        /* Huella del turno con que se armó; solo si el live se leyó recién (uno del historial puede venir de antes). */
        ...(!live && hu != null ? { hu } : {}),
        tbv: tb.tbv ?? null,
      })
    } catch {
      if (cacheado) out.push(cacheado)
    }
  }
  return out
}

/**
 * Turnos anteriores DEL MISMO NOMBRE, para pronosticar el cierre.
 *
 * ⚠ Por qué no alcanza con `history`: ese trae los seis turnos cronológicos
 * anteriores, y en Yal conviven tres turnos por día — quedaban solo dos
 * comparables y el pronóstico no aparecía nunca. Mezclar el turno de día con
 * el de noche no es una opción: tienen otra dotación y otra duración.
 *
 * Mismo truco de costo que `buildMonitorHistory`: un turno cerrado no cambia,
 * así que se reusa lo ya publicado y solo se compone lo que falta. Además se
 * aprovechan los `live` que el historial acaba de construir.
 */
async function buildForecastHistory(db, plantSlug, currentShiftDocId, shiftId, prev = [], history = [], index = null, descartados = null) {
  if (!shiftId) return []
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const desde = shiftDateKey(nowWall, -30)

  const esCandidato = (id) =>
    id !== currentShiftDocId &&
    id.slice(0, 10) >= desde &&
    id.slice(11) === shiftId

  const candidatos = index
    ? index.entries.filter(e => esCandidato(e.id))
    : (await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()).filter(r => esCandidato(r.id))
  if (candidatos.length === 0) return []

  const previos = new Map((prev || []).map(h => [h.shiftDocId, h]))
  // Solo lives de la rejilla vigente: uno viejo acá se resumiría y quedaría
  // sellado como nuevo con números de la vara vieja — cache poisoning silencioso.
  const yaConstruidos = new Map((history || [])
    .filter(h => h.live?.timeBreakdown?.tbv === TBV)
    .map(h => [h.shiftDocId, h.live]))
  const ids = candidatos.map(r => r.id).sort().reverse().slice(0, FORECAST_MAX)

  const out = []
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]
    // i === 0 es el turno anterior: el re-sync móvil todavía puede moverlo.
    // Un cacheado sin el desglose (o con el de la rejilla RECORTADA, tbv<2)
    // es de un código anterior: se reconstruye una vez y queda.
    //
    // `expected` entra con el mismo criterio: sin el se pierde la unica meta
    // firme cuando nadie carga cuota (ver `objetivoDelTurno` en la PWA), y sin
    // forzar el rearmado los cacheados nunca lo tendrian — la mediana tardaria
    // una semana en poblarse sola. Se compara contra `undefined` a proposito:
    // un turno donde el sensor no espero nada guarda `null` y NO se rearma.
    const cacheado = previos.get(id)
    const completo = cacheado && cacheado.windowMin != null && cacheado.tbv === TBV
      && cacheado.expected !== undefined
    if (completo && i > 0) { out.push(cacheado); continue }
    // Descartado conocido (prueba de 180 pz, arranque abortado): no se
    // reconstruye en cada refresco — misma razón que en `buildShiftStats`.
    if (descartados && i > 0 && !cacheado && descartados.has(id)) continue
    try {
      const live = yaConstruidos.get(id) || await buildMonitorLive(db, plantSlug, id, index)
      const resumen = live && resumirParaForecast(live)
      if (resumen) out.push({ shiftDocId: id, dateKey: id.slice(0, 10), ...resumen })
      else if (cacheado) out.push(cacheado)
      else if (i > 0) descartados?.add(id)
    } catch {
      if (cacheado) out.push(cacheado)
    }
  }
  return out
}

/** Un punto cada 5 min: la curva del rival del Duelo (≈100 puntos por turno). */
const RIVAL_STEP_MIN = 5

/**
 * Curva acumulada del turno, medida desde el arranque productivo (mismo origen
 * que `cumulativeFromStart` de la PWA), submuestreada a `RIVAL_STEP_MIN`. Objetos
 * {m, p} y no pares: Firestore rechaza los arrays anidados. Sin la cola vacía
 * que el backend agrega para ver el último paro.
 */
function curvaDesdeArranque(live) {
  const serie = (live?.series || []).filter(p => p && p.t)
  const i0 = indiceArranqueProductivo(serie)
  if (i0 < 0) return null
  let ult = serie.length - 1
  while (ult > i0 && !((serie[ult].pieces || 0) > 0)) ult--
  const t0 = Date.parse(serie[i0].t)
  if (Number.isNaN(t0)) return null
  const curve = []
  let acum = 0
  let proximo = 0
  for (let i = i0; i <= ult; i++) {
    acum += serie[i].pieces || 0
    const m = Math.round((Date.parse(serie[i].t) - t0) / 60_000) + INTERVAL_MIN
    if (m >= proximo || i === ult) {
      curve.push({ m, p: acum })
      proximo = m + RIVAL_STEP_MIN
    }
  }
  return curve.length >= 3 ? curve : null
}

/**
 * La curva del último turno CERRADO del OTRO nombre (día ↔ noche), para el
 * duelo directo de hoy. Un turno cerrado no cambia, así que se reusa lo ya
 * publicado y solo se recompone si es el turno inmediatamente anterior (el
 * re-sync móvil todavía puede moverlo) o si cambió el rival. Devuelve null si no
 * hay un rival presentable: con `merge`, un campo que no se manda se queda.
 */
async function buildRivalCurve(db, plantSlug, currentShiftDocId, shiftId, prev = null, history = [], index = null, descartados = null) {
  if (!shiftId || !currentShiftDocId) return null
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const desde = shiftDateKey(nowWall, -7)
  const idsCrudos = index
    ? index.entries.map(e => e.id)
    : (await db.collection(`shoplogix/${plantSlug}/shifts`).listDocuments()).map(r => r.id)
  const todos = idsCrudos
    .filter(id => id !== currentShiftDocId && id.slice(11) !== 'Unscheduled' && id.slice(0, 10) >= desde && id.slice(0, 10) <= currentShiftDocId.slice(0, 10))
    .sort()
    .reverse()
  const masReciente = todos[0]
  const candidatos = todos.filter(id => id.slice(11) !== shiftId).slice(0, 3)
  const yaConstruidos = new Map((history || [])
    .filter(h => h.live?.timeBreakdown?.tbv === TBV)
    .map(h => [h.shiftDocId, h.live]))
  for (const id of candidatos) {
    if (prev && prev.shiftDocId === id && id !== masReciente && Array.isArray(prev.curve)) return prev
    if (descartados && id !== masReciente && descartados.has(id)) continue
    try {
      const live = yaConstruidos.get(id) || await buildMonitorLive(db, plantSlug, id, index)
      const curve = live && curvaDesdeArranque(live)
      const total = live?.totalPieces ?? 0
      if (!curve || total < FORECAST_MIN_PIECES) { descartados?.add(id); continue }
      const tb = live.timeBreakdown || {}
      const h0 = Date.parse(live.scheduledStart ?? '')
      return {
        shiftDocId: id,
        dateKey: id.slice(0, 10),
        shiftId: id.slice(11),
        ...(Number.isFinite(h0) ? { h0: new Date(h0).toISOString().slice(11, 16) } : {}),
        curve,
        total,
        producingMin: tb.producingMin ?? 0,
        ...(tb.windowMin != null ? { windowMin: tb.windowMin } : {}),
      }
    } catch {
      /* este candidato no se pudo armar: se prueba el siguiente */
    }
  }
  return null
}

/** Máximo de series archivadas (≈5-10 KB cada una): las mismas ~6 del historial. */
const SERIES_ARCHIVO_MAX = 6

/**
 * Archiva la serie minuto a minuto del turno que el pulso venía midiendo.
 *
 * POR QUÉ: Shoplogix solo entrega los buckets de 1 min en una ventana de ~12 h,
 * así que al navegar a un turno viejo el monitor caía a las curvas de 5 min
 * («¿es un bug?» — Orel, 30-08, mirando el turno del jueves). Guardando la
 * serie al refrescar, el historial conserva las barras para siempre.
 *
 * Se llama en CADA refresh de modo línea: mientras el turno corre la entrada
 * se va actualizando (la última, ya cerrado, cubre el turno completo), y al
 * rotar al turno siguiente la entrada del viejo queda sellada. Solo protege
 * turnos desde hoy — los que ya salieron de la ventana de 12 h no se pueden
 * reconstruir.
 *
 * @param {object} monitor doc ANTERIOR del monitor (pulse + shiftDocId + live
 *   describen al turno que se venía midiendo).
 * @returns {Array<object>|null} lista nueva de `seriesMinuto`, o null si no
 *   hay nada que archivar (sin serie, serie parcial, o ventana ilegible).
 */
function archivarSerieMinuto(monitor) {
  const prevId = monitor?.shiftDocId
  const serie = monitor?.pulse?.serieMinuto
  const liveAnterior = monitor?.live
  if (!prevId || !serie?.maquinas?.length || !liveAnterior) return null

  const t0 = Date.parse(serie.desde)
  const ini = Date.parse(liveAnterior.effectiveStart ?? liveAnterior.scheduledStart ?? '')
  if (!Number.isFinite(t0) || !Number.isFinite(ini)) return null
  /* Serie PARCIAL (el turno empezó antes de la ventana de 12 h): no se
     archiva — unas barras que arrancan a mitad del turno se leen como si el
     turno hubiera arrancado ahí. Mejor las curvas de siempre. */
  if (t0 > ini + 15 * 60_000) return null

  const finTurno = Date.parse(
    liveAnterior.effectiveEnd ?? liveAnterior.plannedEnd ?? liveAnterior.scheduledEnd ?? '',
  )
  const largo = Math.min(...serie.maquinas.map(m => (m.cycles || []).length))
  const desdeIdx = Math.max(0, Math.round((ini - t0) / 60_000))
  /* Recorte con 30 min de gracia tras el fin (la hora extra existe); sin fin
     legible, todo lo que haya. */
  const hastaIdx = Number.isFinite(finTurno)
    ? Math.min(largo, Math.max(desdeIdx + 2, Math.round((finTurno + 30 * 60_000 - t0) / 60_000)))
    : largo
  if (hastaIdx - desdeIdx < 2) return null

  const entrada = {
    shiftDocId: prevId,
    desde: new Date(t0 + desdeIdx * 60_000).toISOString(),
    /* `...m` a propósito: conserva id/esperado/lo que el pulso publique, solo
       recorta los ciclos a la ventana del turno. */
    maquinas: serie.maquinas.map(m => ({ ...m, cycles: (m.cycles || []).slice(desdeIdx, hastaIdx) })),
  }
  const resto = (monitor.seriesMinuto || []).filter(e => e && e.shiftDocId !== prevId)
  return [entrada, ...resto].slice(0, SERIES_ARCHIVO_MAX)
}

/**
 * Refresca un monitor. En modo `line` además re-resuelve qué turno está
 * vigente, así que devuelve también los campos de identidad del turno para que
 * la cabecera del link cambie sola al cambiar de turno.
 *
 * @returns {Promise<object|null>} patch a mergear en el doc, o null si no hay nada que publicar.
 */
/**
 * Decide qué se publica como ACTUAL: el turno con nombre vigente, o el turno
 * del sensor si es posterior a él y el turno con nombre ya cerró. El que baja
 * pasa al historial en la primera posición; el orden cronológico se conserva.
 *
 * @returns {{shiftDocId: string, live: object, history: Array, extraordinario: object|null}}
 */
function ordenarSensorComoActual(shiftDocId, live, history) {
  const normal = { shiftDocId, live, history, extraordinario: null }
  const sensor = history[0]
  if (!sensor?.extraordinario || !live?.shiftClosed) return normal
  const cierre = Date.parse(live.scheduledEnd ?? live.effectiveEnd ?? '')
  const arranque = Date.parse(sensor.extraordinario.desde)
  if (!Number.isFinite(cierre) || !Number.isFinite(arranque) || arranque < cierre) return normal
  return {
    shiftDocId: sensor.shiftDocId,
    live: sensor.live,
    extraordinario: sensor.extraordinario,
    history: [
      { shiftDocId, dateKey: shiftDocId.slice(0, 10), shiftId: shiftDocId.slice(11), live },
      ...history.slice(1),
    ].slice(0, HISTORY_MAX),
  }
}

/** Cada cuánto se vuelven a buscar las líneas hermanas: cambian cuando alguien genera o vence un link, no cada refresco. */
const HERMANAS_TTL_MS = 60 * 60 * 1000

/**
 * Las líneas con monitor de línea (mismo listado que `LINEAS_CON_MONITOR` de la PWA,
 * `apps/pwa/src/services/shoplogix/monitorDeLinea.ts`; el test de paridad en `dueloEquipos.test.js` lo vigila).
 * Yal es otra planta: entra como referencia en el selector.
 */
const LINEAS_MONITOR_HERMANAS = ['chonchi-eviscerado', 'chonchi-filete', 'yal-eviscerado']

/**
 * Los otros monitores de LÍNEA vigentes (de cualquier planta de `LINEAS_MONITOR_HERMANAS`), para el selector del
 * monitor, que tiene que funcionar sin sesión. Una sola consulta `plantLineId in [...]`; el filtro de `mode` y de
 * vencimiento va en memoria (no pide índice compuesto). De cada línea se queda con el link que vence más tarde.
 * Devuelve `[{ nombre, token, plantLineId }]` ordenado por `plantLineId`, o null si el monitor no trae `plantLineId`.
 * `nombre` es solo respaldo: la PWA arma el rótulo desde `plantLineId`.
 */
async function lineasHermanasDe(db, monitor, nowMs = Date.now()) {
  const id = String(monitor?.plantLineId || '')
  if (!id) return null
  const snap = await db.collection(COLLECTION)
    .where('plantLineId', 'in', LINEAS_MONITOR_HERMANAS)
    .get()
  const ahora = new Date(nowMs).toISOString()
  const porLinea = new Map()
  for (const d of snap.docs) {
    const x = d.data() || {}
    if (x.mode !== 'line' || !LINEAS_MONITOR_HERMANAS.includes(x.plantLineId)) continue
    if (x.plantLineId === id || d.id === monitor.token) continue
    if (String(x.expiresAt || '') <= ahora) continue
    const previo = porLinea.get(x.plantLineId)
    if (!previo || String(x.expiresAt) > String(previo.expiresAt)) {
      porLinea.set(x.plantLineId, { token: d.id, nombre: x.areaLabel || x.plantLineId, plantLineId: x.plantLineId, expiresAt: x.expiresAt })
    }
  }
  return [...porLinea.values()]
    .sort((a, b) => a.plantLineId.localeCompare(b.plantLineId, 'es'))
    .map(({ nombre, token, plantLineId }) => ({ nombre, token, plantLineId }))
}

/** El trozo del parche con las líneas hermanas; vacío si aún están al día o no se pudieron buscar. */
async function patchHermanas(db, monitor, nowMs = Date.now()) {
  if (!monitor?.plantLineId) return {}
  const at = Date.parse(monitor.lineasHermanasAt || '')
  // Las listas guardadas antes de Yal no traen `plantLineId`: se buscan otra vez aunque no hayan vencido.
  const completas = Array.isArray(monitor.lineasHermanas) && monitor.lineasHermanas.every((h) => h?.plantLineId)
  if (completas && Number.isFinite(at) && nowMs - at < HERMANAS_TTL_MS) return {}
  try {
    const lineas = await lineasHermanasDe(db, monitor, nowMs)
    return lineas ? { lineasHermanas: lineas, lineasHermanasAt: new Date(nowMs).toISOString() } : {}
  } catch {
    return {}
  }
}

/**
 * Falla repetida para el Monitor (28-10-2026): la serie mensual, el ranking de
 * causas y la serie semanal `semanas` («fallas repetidas de Mantención», 03-11-2026)
 * que el cron `recalcularFallaRepetida` dejó en
 * `shoplogixReincidencia/{planta}`, más los avisos de ESTE turno: máquinas que
 * acaban de soltar un paro de una causa que vuelve en ≤ 8 h de operación al
 * menos 3 de cada 10 veces. Costo: 1 lectura del resumen + las máquinas del
 * turno, una vez por planta y evento. Nunca tumba el refresco: ante cualquier
 * error devuelve null y el Monitor no muestra la tarjeta.
 */
async function buildFallaRepetida(db, plantSlug, shiftDocId, cache = new Map()) {
  const k = `${plantSlug}|${shiftDocId}`
  if (cache.has(k)) return cache.get(k)
  let out = null
  try {
    const fallaRepetida = require('./shoplogix/fallaRepetida')
    const resumen = await db.doc(`shoplogixReincidencia/${plantSlug}`).get()
    if (resumen.exists) {
      const r = resumen.data() || {}
      const causas = Array.isArray(r.causas) ? r.causas : []
      const ms = await db.collection(`shoplogix/${plantSlug}/shifts/${shiftDocId}/machines`).get()
      const maquinas = ms.docs.map(m => ({ id: m.id, name: String(m.data()?.machineName || m.id), states: m.data()?.states || [] }))
      const nowWallMs = shoplogixPolling.toChileWall(new Date()).getTime()
      out = {
        meses: Array.isArray(r.meses) ? r.meses : [],
        semanas: Array.isArray(r.semanas) ? r.semanas : [],
        causas: causas.slice(0, 10),
        avisos: fallaRepetida.avisosFallaRepetida(maquinas, causas, nowWallMs),
        desde: r.desde || null,
        calculadoEl: r.calculadoEl?.toDate ? r.calculadoEl.toDate().toISOString() : (r.calculadoEl || null),
      }
    }
  } catch (e) {
    out = null
  }
  cache.set(k, out)
  return out
}

async function buildMonitorPatch(db, monitor, currentShiftDocIdByPlant = new Map(), shiftIndexByPlant = new Map(), fallaByPlant = new Map()) {
  const plantSlug = monitor.plantSlug
  if (!plantSlug) return null

  // El índice de turnos se carga UNA vez por planta y se comparte entre los
  // monitores del mismo evento (ver `loadShiftIndex`). Si no se puede cargar
  // (stub de tests sin `where`, o un error transitorio), todo el árbol degrada
  // solo al camino legado — más caro, nunca menos correcto.
  let index = shiftIndexByPlant.get(plantSlug)
  if (index === undefined) {
    try { index = await loadShiftIndex(db, plantSlug) } catch { index = null }
    shiftIndexByPlant.set(plantSlug, index)
  }

  // Descartados de las cachés livianas: viajan en el doc para no reconstruir
  // las mismas pruebas en cada refresco. Los Set se mutan dentro de los
  // builders; acá solo se serializan de vuelta, podados a su ventana.
  const statsSkip = new Set(Array.isArray(monitor.statsDescartados) ? monitor.statsDescartados : [])
  const forecastSkip = new Set(Array.isArray(monitor.forecastDescartados) ? monitor.forecastDescartados : [])
  const nowWall = shoplogixPolling.toChileWall(new Date())
  const podado = (set, dias) => {
    const min = shiftDateKey(nowWall, -dias)
    return [...set].filter(id => id.slice(0, 10) >= min).sort()
  }

  if (monitor.mode !== 'line') {
    // Un link de turno fijo tampoco tiene por qué ser una isla: se le publican
    // igual los turnos anteriores para poder deslizar.
    const live = await buildMonitorLive(db, plantSlug, monitor.shiftDocId, index)
    if (!live) return null
    const sinTurno = { prev: monitor.sinTurnoRevisados || {}, next: {} }
    const history = await buildMonitorHistory(db, plantSlug, monitor.shiftDocId, monitor.history, index, sinTurno)
    const fh = await buildForecastHistory(
      db, plantSlug, monitor.shiftDocId, String(monitor.shiftDocId).slice(11),
      monitor.forecastHistory, history, index, forecastSkip,
    )
    return {
      /* `live` y `history` con el Grader y las causas imputadas (ver `imputacionesPublicas.js`). */
      ...(await conExtras(db, monitor, { shiftDocId: monitor.shiftDocId, live, history })),
      sinTurnoRevisados: sinTurno.next,
      /* Lo que ofrece «Ver otro día» (ver `listarTurnosArchivo`). */
      ...(index ? { archivoTurnos: listarTurnosArchivo(index, monitor.shiftDocId) } : {}),
      forecastHistory: fh,
      /* Liviano y con TODOS los turnos: habilita elegir la ventana y comparar
         un turno contra el otro. Ver `buildShiftStats`. */
      shiftStats: await buildShiftStats(
        db, plantSlug, monitor.shiftDocId, monitor.shiftStats, history, fh, index, statsSkip,
      ),
      statsDescartados: podado(statsSkip, SHIFT_INDEX_LOOKBACK_DAYS),
      forecastDescartados: podado(forecastSkip, 30),
      /* Duelo de equipos: el último turno cerrado del OTRO nombre. */
      rivalCurve: await buildRivalCurve(
        db, plantSlug, monitor.shiftDocId, String(monitor.shiftDocId).slice(11), monitor.rivalCurve, history, index, forecastSkip,
      ),
      ...(await patchHermanas(db, monitor)),
      /* Falla repetida: serie mensual, ranking y avisos al soltar un paro. */
      fallaRepetida: await buildFallaRepetida(db, plantSlug, monitor.shiftDocId, fallaByPlant),
    }
  }

  // Modo línea: el turno vigente se resuelve una vez por planta y se reusa
  // entre los monitores de esa misma línea.
  let shiftDocId = currentShiftDocIdByPlant.get(plantSlug)
  if (shiftDocId === undefined) {
    shiftDocId = await resolveCurrentShiftDocId(db, plantSlug, undefined, index)
    currentShiftDocIdByPlant.set(plantSlug, shiftDocId)
  }
  if (!shiftDocId) return null

  const live = await buildMonitorLive(db, plantSlug, shiftDocId, index)
  if (!live) return null

  const sinTurno = { prev: monitor.sinTurnoRevisados || {}, next: {} }
  /*
   * Si el refresco anterior puso al turno del sensor como ACTUAL (ver abajo),
   * su entrada vive en `live`, no en `history`: se le devuelve al historial
   * previo para que el sello de su `Unscheduled` lo pueda reusar sin releer.
   */
  const historialPrevio = monitor.extraordinario && monitor.live
    ? [{ shiftDocId: monitor.shiftDocId, dateKey: String(monitor.shiftDocId).slice(0, 10), shiftId: String(monitor.shiftDocId).slice(11), live: monitor.live, extraordinario: monitor.extraordinario }, ...(monitor.history || [])]
    : monitor.history
  const history = await buildMonitorHistory(db, plantSlug, shiftDocId, historialPrevio, index, sinTurno)
  const fhLinea = await buildForecastHistory(
    db, plantSlug, shiftDocId, shiftDocId.slice(11), monitor.forecastHistory, history, index, forecastSkip,
  )

  /*
   * El turno que marcó el sensor es el ACTUAL cuando vino DESPUÉS del turno
   * con nombre y este ya cerró. Chonchi 26-sep-2026: el extraordinario
   * 16:15→22:55 quedaba «1 turno atrás» del Turno 2 que cerró a las 15:00 —
   * el último turno de la semana, atrasado en el tiempo (lo vio Orel). El
   * vigente sigue resolviéndose entre turnos con nombre (`resolveCurrentShiftDocId`);
   * acá solo se corrige el orden de lo que se publica. En cuanto arranque un
   * turno con nombre nuevo, ese es el vigente y el sensor vuelve al historial.
   */
  const publicado = ordenarSensorComoActual(shiftDocId, live, history)
  /* El archivo de barras del turno que se venía midiendo (ver
     `archivarSerieMinuto`). Solo modo línea: en un link de turno fijo el pulso
     mide al turno VIGENTE de la planta, no al fijo, y archivarle esa serie le
     colgaría barras de otro turno. */
  const seriesMinuto = archivarSerieMinuto(monitor)
  return {
    /* `live` y `history` con el Grader y las causas imputadas (ver `imputacionesPublicas.js`). */
    ...(await conExtras(db, monitor, publicado)),
    /* null cuando el actual es un turno con nombre: con `merge` un campo que no
       se manda se queda, y el monitor seguiría diciendo «extraordinario». */
    extraordinario: publicado.extraordinario,
    sinTurnoRevisados: sinTurno.next,
    ...(seriesMinuto ? { seriesMinuto } : {}),
    /* Lo que ofrece «Ver otro día» (ver `listarTurnosArchivo`). */
    ...(index ? { archivoTurnos: listarTurnosArchivo(index, publicado.shiftDocId) } : {}),
    /* Turnos del mismo nombre: es lo que hace posible pronosticar en las
       líneas con varios turnos por día. */
    forecastHistory: fhLinea,
    /* Liviano y con TODOS los turnos: habilita elegir la ventana y comparar
       un turno contra el otro. Ver `buildShiftStats`. */
    shiftStats: await buildShiftStats(db, plantSlug, shiftDocId, monitor.shiftStats, history, fhLinea, index, statsSkip, seriesMinuto || monitor.seriesMinuto || []),
    statsDescartados: podado(statsSkip, SHIFT_INDEX_LOOKBACK_DAYS),
    forecastDescartados: podado(forecastSkip, 30),
    /* Duelo de equipos: el último turno cerrado del OTRO nombre. */
    rivalCurve: await buildRivalCurve(
      db, plantSlug, shiftDocId, shiftDocId.slice(11), monitor.rivalCurve, history, index, forecastSkip,
    ),
    /* Selector de línea del Duelo (sin sesión): los otros monitores vigentes de la planta. */
    ...(await patchHermanas(db, monitor)),
    /* Falla repetida: serie mensual, ranking y avisos al soltar un paro. */
    fallaRepetida: await buildFallaRepetida(db, plantSlug, publicado.shiftDocId, fallaByPlant),
    shiftDocId: publicado.shiftDocId,
    dateKey: publicado.shiftDocId.slice(0, 10),
    shiftId: publicado.shiftDocId.slice(11),
  }
}

/**
 * Devuelve el link de línea de una planta, creándolo si no existe.
 *
 * Lo llama el aviso de arranque de turno, así que la regla de oro es que el
 * **token no cambie**: un QR impreso o un mensaje viejo de Telegram tienen que
 * seguir funcionando. Por eso reusa el monitor vigente y solo le extiende la
 * vigencia; nunca crea uno nuevo si ya hay.
 *
 * Si hay más de uno vigente (alguien generó uno a mano desde la app), se queda
 * con el que vence más tarde y renueva ese: repartir avisos entre dos links de
 * la misma línea sería peor que elegir cualquiera de forma estable.
 *
 * @param {object} p.meta — etiquetas de la línea para la cabecera del monitor.
 * @returns {Promise<{token: string, created: boolean}|null>} null si la línea aún no tiene turnos.
 */
async function ensureLineMonitor(db, plantSlug, { ttlDays = 30, meta = {} } = {}) {
  const nowMs = Date.now()
  const nuevoVencimiento = new Date(nowMs + ttlDays * 86_400_000).toISOString()

  const snap = await db.collection(COLLECTION).where('scope', '==', `line|${plantSlug}`).get()
  const vigentes = snap.docs
    .filter(d => String(d.data()?.expiresAt || '') > new Date(nowMs).toISOString())
    .sort((a, b) => String(b.data().expiresAt).localeCompare(String(a.data().expiresAt)))

  if (vigentes.length > 0) {
    const doc = vigentes[0]
    const patch = {}
    // Renovar solo si de verdad hace falta: una escritura por arranque de turno
    // no cuesta nada, pero tampoco aporta si al link le quedan semanas.
    if (String(doc.data().expiresAt) < new Date(nowMs + 7 * 86_400_000).toISOString()) {
      patch.expiresAt = nuevoVencimiento
      patch.ttlHours = ttlDays * 24
    }
    // Las etiquetas SÍ se refrescan: quien genera desde la app manda las de
    // `plantLines.ts`, que son más descriptivas que las que arma el backend.
    // Cambiar el rótulo no cambia el token, que es lo que hay que preservar.
    for (const k of ['plantLineId', 'areaLabel', 'lineLabel', 'machineKindLong', 'targetPieces']) {
      if (meta[k] != null && meta[k] !== doc.data()[k]) patch[k] = meta[k]
    }
    if (Object.keys(patch).length > 0) await doc.ref.set(patch, { merge: true })
    return { token: doc.id, created: false }
  }

  // Crear un link compone live + historial: con índice sale por una query en
  // vez de barrer la colección varias veces. Si no se puede (stub de tests),
  // el camino legado sigue funcionando igual.
  let index = null
  try { index = await loadShiftIndex(db, plantSlug) } catch { index = null }

  const shiftDocId = await resolveCurrentShiftDocId(db, plantSlug, undefined, index)
  const live = shiftDocId ? await buildMonitorLive(db, plantSlug, shiftDocId, index) : null
  // Con historial desde el minuto uno: un link recién creado ya se puede
  // deslizar hacia atrás, sin esperar al primer refresco del trigger.
  const sinTurno = { prev: {}, next: {} }
  const history = shiftDocId ? await buildMonitorHistory(db, plantSlug, shiftDocId, [], index, sinTurno) : []

  const token = require('crypto').randomUUID()
  await db.collection(COLLECTION).doc(token).set({
    token,
    mode: 'line',
    plantSlug,
    dateKey: shiftDocId ? shiftDocId.slice(0, 10) : '',
    shiftId: shiftDocId ? shiftDocId.slice(11) : '',
    shiftDocId: shiftDocId ?? null,
    scope: `line|${plantSlug}`,
    plantLineId:     meta.plantLineId ?? null,
    areaLabel:       meta.areaLabel ?? null,
    lineLabel:       meta.lineLabel ?? null,
    machineKindLong: meta.machineKindLong ?? null,
    targetPieces:    meta.targetPieces ?? null,
    createdBy: 'Mantención (automático)',
    createdByUid: 'system',
    createdAt: new Date(nowMs).toISOString(),
    expiresAt: nuevoVencimiento,
    ttlHours: ttlDays * 24,
    live,
    history,
    sinTurnoRevisados: sinTurno.next,
  })
  return { token, created: true }
}

/**
 * Suma a cada máquina la producción que quedó FUERA del horario del turno y
 * devuelve el desglose. La usa el brief de fin de turno (checkShiftEndBriefs)
 * para que el mensaje de Telegram anuncie la jornada real y no el recorte de
 * Shoplogix — el mismo número que muestran el monitor público y la matriz.
 *
 * ⚠ Muta `machines` a propósito: suma `totalCycles` y concatena `states`, para
 * que el total, los paros y el % contra target del brief hablen todos de lo
 * mismo. `shiftRuntime` NO se toca (es el uptime que calcula Shoplogix para su
 * ventana; recomponerlo para la cola sería inventar).
 *
 * @param {object} parent — doc padre del turno (por su `scheduledStart/End`)
 * @param {Array<{id:string,totalCycles:number,intervals:Array,states:Array}>} machines
 * @returns {Promise<{pieces:number, start:Date|null, end:Date|null, lastPieceAt:Date|null}>}
 *   `lastPieceAt` va en wall-clock-as-UTC como todo lo derivado de intervals:
 *   quien lo compare con el reloj real tiene que convertirlo.
 */
async function sumarColaAMaquinas(db, plantSlug, shiftDocId, parent, machines, index = null) {
  const vacio = { pieces: 0, start: null, end: null, lastPieceAt: null }
  const ventanaTurno = { start: toDate(parent.scheduledStart), end: toDate(parent.scheduledEnd) }
  if (!ventanaTurno.start || !ventanaTurno.end) return vacio

  const yaContados = new Map(
    machines.map(m => [
      m.id,
      new Set((m.intervals || []).map(iv => toDate(iv.startAt)?.getTime()).filter(Boolean)),
    ]),
  )

  const extras = await loadOutsideShiftProduction(db, plantSlug, shiftDocId, ventanaTurno, yaContados, index)
  if (extras.size === 0) return vacio

  let pieces = 0
  let start = null
  let end = null
  for (const m of machines) {
    const extra = extras.get(m.id)
    if (!extra) continue
    m.totalCycles = (m.totalCycles || 0) + extra.pieces
    m.states = [...(m.states || []), ...(extra.states || [])]
    pieces += extra.pieces
    for (const iv of extra.intervals) {
      const s = toDate(iv.startAt)
      const e = toDate(iv.endAt) || s
      if (s && (!start || s < start)) start = s
      if (e && (!end || e > end)) end = e
    }
  }
  return { pieces, start, end, lastPieceAt: end }
}

/**
 * ¿El write del doc padre trae algún cambio REAL, o es solo el sello del sync?
 *
 * El sync reescribe el padre en CADA ciclo aunque no haya pasado nada: renueva
 * `lastSyncAt` (y `officialSyncedAt` / `officialLive.at`) incondicionalmente —
 * y a propósito, porque el verificador de arranque y la PWA leen esa marca para
 * saber que el sync está vivo. Pero para el monitor público un write así es
 * ruido: reconstruir el payload con los mismos datos produce el mismo payload.
 * De madrugada, con la línea detenida, ese ruido era el 100% de los refrescos.
 *
 * Compara before/after IGNORANDO esas marcas de tiempo. Cualquier duda (campos
 * raros, docs a medio migrar) responde false — o sea "sí cambió, refresca":
 * el costo de un refresco de más es plata; el de uno de menos, una pantalla
 * mintiendo.
 */
function parentSinCambioReal(before, after) {
  if (!before || !after) return false
  try {
    return huellaParent(before) === huellaParent(after)
  } catch {
    return false
  }
}

function huellaParent(data) {
  const limpio = { ...data }
  delete limpio.lastSyncAt
  delete limpio.officialSyncedAt
  if (limpio.officialLive && typeof limpio.officialLive === 'object') {
    limpio.officialLive = { ...limpio.officialLive }
    delete limpio.officialLive.at
  }
  return huellaEstable(limpio)
}

/** JSON con claves ordenadas y Timestamps/Dates normalizados a epoch-ms. */
function huellaEstable(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (typeof v.toMillis === 'function') return String(v.toMillis())
  if (v instanceof Date) return String(v.getTime())
  if (Array.isArray(v)) return '[' + v.map(huellaEstable).join(',') + ']'
  return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + huellaEstable(v[k])).join(',') + '}'
}

module.exports = {
  buildFallaRepetida,
  normPerilla,
  leerPerillas,
  COLLECTION,
  esTurnoSellado,
  CLOSE_MARGIN_MS,
  buildMonitorLive,
  buildMonitorHistory,
  buildForecastHistory,
  buildShiftStats,
  huellaTurno,
  STATS_GRACIA_DIAS,
  STATS_GRACIA_POR_CORRIDA,
  buildRivalCurve,
  resumenDuelo,
  minutosA90,
  curvaCompacta,
  eventosDelDuelo,
  lineasHermanasDe,
  LINEAS_MONITOR_HERMANAS,
  patchHermanas,
  inferShiftEndFromDuration,
  buildMonitorPatch,
  archivarSerieMinuto,
  resolveCurrentShiftDocId,
  ensureLineMonitor,
  // Lo usa también el brief de fin de turno (checkShiftEndBriefs): la cola de
  // producción fuera del horario tiene que dar el MISMO número en el monitor,
  // en la matriz y en el mensaje de Telegram.
  loadOutsideShiftProduction,
  sumarColaAMaquinas,
  OUTSIDE_MIN_PIECES,
  loadShiftIndex,
  parentSinCambioReal,
  // exportados para tests
  esParoPlanificado,
  CAUSAS_PLANIFICADAS,
  cierreOficialCoherente,
  bloquesDelSensor,
  motivoRechazoArchivo,
  listarTurnosArchivo,
  archivoVigente,
  buildTurnoArchivo,
  loadShiftIndexAround,
  ARCHIVO_COLLECTION,
  ordenarSensorComoActual,
  currentStateOf,
  statusOf,
  modelLabel,
  toDate,
}
