/**
 * Lector SAP: lógica PURA de la ingesta. Sin Firebase. Fork de espejoGrader.js (no lo importa: copias propias).
 * `puesto` = el equivalente de `linea` en Matrix. Todo cuelga de él.
 */
const { createHash, randomBytes } = require('crypto')
const fs = require('fs')
const path = require('path')

const VERSION_CUERPO = 1
const PUESTO_DEFECTO = 'chonchi'
const LECTOR_RUTA = path.join(__dirname, 'sap', 'lector-sap.ps1')
const CATALOGO_RUTA = path.join(__dirname, 'sap', 'catalogo-transacciones.json')

// Alta de un solo uso (mismo formato que la llave) y vigencia (25 min desde creadaEn, hora del servidor).
const RE_ALTA = /^[A-Za-z0-9_-]{43}$/
const VIGENCIA_ALTA_MS = 25 * 60 * 1000
const RE_LLAVE_HEADER = /^Bearer ([A-Za-z0-9_-]{43})$/
const RE_EQUIPO = /^[A-Za-z0-9_-]{1,40}$/
const RE_PUESTO = /^[a-z0-9_-]{1,40}$/
const RE_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})$/
const RE_VERSION = /^s\d{1,2}\.\d{1,2}$/
const RE_TCODE = /^[A-Z0-9_]{2,20}$/

// Pedido vigente 10 min desde pedidoEn (el pedido de Matrix es 1 h; este canal es más corto a propósito).
const SAP_VIGENCIA_MS = 10 * 60 * 1000
const SAP_ACCIONES = ['pasivo', 'adjuntar', 'pantalla']
const SAP_ERRORES = ['', 'tiempo-agotado', 'sin-resultado', 'resultado-muy-grande']
const SAP_HOSTS = ['64', '32']
const SAP_JSON_MAX = 480000
const SAP_CONSOLA_MAX = 400
const LATIDO_TEXTO_MAX = 200
const LATIDO_LOG_MAX_LINEAS = 30

// Catálogo de transacciones de SOLO LECTURA: el canal nunca transporta un tcode que no esté aquí.
const SAP_CATALOGO = new Set(
  require(CATALOGO_RUTA).transacciones.map((t) => t.tcode),
)

function hashLlave(llave) {
  return createHash('sha256').update(String(llave), 'utf8').digest('hex')
}

// Devuelve la llave (43 base64url) o null si la cabecera no tiene ese formato.
function extraerLlave(headerAuthorization) {
  if (typeof headerAuthorization !== 'string') return null
  const m = RE_LLAVE_HEADER.exec(headerAuthorization)
  return m ? m[1] : null
}

/** Puesto de la llave (campo `puesto` del documento). Sin dato válido = 'chonchi'. */
function puestoDeLlave(doc) {
  const p = doc && typeof doc.puesto === 'string' ? doc.puesto : ''
  return RE_PUESTO.test(p) ? p : PUESTO_DEFECTO
}

function esObjetoPlano(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

/** Llave nueva: 32 bytes aleatorios en base64url (43 caracteres). */
function generarLlave() {
  return randomBytes(32).toString('base64url')
}

/**
 * Cuerpo del canje de alta: `{ v: 1, alta: '<43>', equipo }` (sin Authorization).
 * @returns {{ok: true, codigo: string, equipo: string} | {ok: false, error: string}}
 */
function validarAlta(body) {
  if (!esObjetoPlano(body)) return { ok: false, error: 'cuerpo no es objeto' }
  if (body.v !== VERSION_CUERPO) return { ok: false, error: 'versión no soportada' }
  if (typeof body.alta !== 'string' || !RE_ALTA.test(body.alta)) return { ok: false, error: 'código de alta mal formado' }
  if (typeof body.equipo !== 'string' || !RE_EQUIPO.test(body.equipo)) return { ok: false, error: 'equipo no válido' }
  return { ok: true, codigo: body.alta, equipo: body.equipo }
}

/**
 * ¿Se puede canjear este documento de alta? '' si sí; si no, el motivo.
 * `creadaEnMs` = creadaEn del servidor en milisegundos (Timestamp.toMillis()).
 */
function motivoAltaNoVigente(doc, ahoraMs) {
  if (!doc) return 'código desconocido'
  if (doc.usada === true) return 'código ya usado'
  if (typeof doc.creadaEnMs !== 'number') return 'código vencido'
  if (doc.creadaEnMs > ahoraMs + 60 * 1000) return 'código con fecha no válida'
  if (ahoraMs - doc.creadaEnMs >= VIGENCIA_ALTA_MS) return 'código vencido'
  return ''
}

/** Versión declarada en el texto del lector (`$VERSION = 's1.0'`), o null. */
function versionDeLector(texto) {
  const m = /^\$VERSION = '(s[0-9.]+)'\r?$/m.exec(String(texto))
  return m && RE_VERSION.test(m[1]) ? m[1] : null
}

/**
 * El lector que va dentro de esta función: bytes EXACTOS que se sirven, su sha256 y su versión.
 * Se lee en tiempo de ejecución (perezoso), no al cargar el módulo.
 */
function lectorIncluido(ruta = LECTOR_RUTA) {
  const bytes = fs.readFileSync(ruta)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  return { bytes, sha256, version: versionDeLector(bytes.toString('utf8')) }
}

/** `s1.10` → [1, 10]; null si no tiene la forma. */
function partesVersion(v) {
  const m = typeof v === 'string' ? /^s(\d{1,2})\.(\d{1,2})$/.exec(v) : null
  return m ? [Number(m[1]), Number(m[2])] : null
}

/**
 * Qué versión debe correr en planta. Solo se ofrece si un admin publicó EXACTAMENTE la versión que trae esta función
 * (un merge no cambia nada en planta hasta que se pulsa «Publicar»). Con `enPlanta` (la versión que reporta el PC),
 * solo se ofrece si es MÁS NUEVA que la que corre: nunca una bajada.
 * @returns {{version: string, sha256: string} | null}
 */
function actualizacionVigente(publicado, incluido, enPlanta) {
  if (!publicado || !incluido || !incluido.version) return null
  if (publicado.version !== incluido.version) return null
  const nueva = partesVersion(incluido.version)
  const actual = partesVersion(enPlanta)
  if (nueva && actual) {
    const cmp = nueva[0] !== actual[0] ? nueva[0] - actual[0] : nueva[1] - actual[1]
    if (cmp <= 0) return null
  }
  return { version: incluido.version, sha256: incluido.sha256 }
}

/**
 * Pedido de SAP vigente (10 min desde pedidoEn). 'pantalla' exige un tcode del catálogo.
 * @returns {{sapPedido: string, sapAccion: string, sapTcode?: string} | null}
 */
function sapPedidoVigente(pedidoMs, accion, tcode, ahoraMs) {
  if (typeof pedidoMs !== 'number' || !Number.isFinite(pedidoMs)) return null
  if (typeof ahoraMs !== 'number' || !Number.isFinite(ahoraMs)) return null
  const edad = ahoraMs - pedidoMs
  if (edad < -60 * 1000 || edad > SAP_VIGENCIA_MS) return null
  if (!SAP_ACCIONES.includes(accion)) return null
  const out = { sapPedido: new Date(pedidoMs).toISOString(), sapAccion: accion }
  if (accion === 'pantalla') {
    if (typeof tcode !== 'string' || !SAP_CATALOGO.has(tcode)) return null
    out.sapTcode = tcode
  }
  return out
}

/**
 * Latido: `{ v:1, equipo, version, sapAbierto, corrida, ultimo, log }`. El log NO rechaza el latido: se queda con
 * las últimas 30 líneas y cada una recorta a 200 (el latido sin log sigue siendo útil; el rechazo lo dejaría mudo).
 * @returns {{ok: true, datos: object} | {ok: false, error: string}}
 */
function validarLatido(body) {
  if (!esObjetoPlano(body)) return { ok: false, error: 'cuerpo no es objeto' }
  if (body.v !== VERSION_CUERPO) return { ok: false, error: 'versión no soportada' }
  if (typeof body.equipo !== 'string' || !RE_EQUIPO.test(body.equipo)) return { ok: false, error: 'equipo no válido' }
  if (typeof body.version !== 'string' || !RE_VERSION.test(body.version)) return { ok: false, error: 'versión del lector no válida' }
  if (typeof body.sapAbierto !== 'boolean') return { ok: false, error: 'sapAbierto no es booleano' }
  if (typeof body.corrida !== 'string') return { ok: false, error: 'corrida no es texto' }
  if (typeof body.ultimo !== 'string') return { ok: false, error: 'ultimo no es texto' }
  if (!Array.isArray(body.log)) return { ok: false, error: 'log no es lista' }
  // El lector s1.0 manda el log anidado ([[líneas]]): se aplana (visto en planta el 08-12; sin esto, todo latido daba 400).
  const ultimas = body.log.flat().slice(-LATIDO_LOG_MAX_LINEAS)
  if (!ultimas.every((l) => typeof l === 'string')) return { ok: false, error: 'línea de log no es texto' }
  return {
    ok: true,
    datos: {
      equipo: body.equipo,
      version: body.version,
      sapAbierto: body.sapAbierto,
      corrida: body.corrida.slice(0, LATIDO_TEXTO_MAX),
      ultimo: body.ultimo.slice(0, LATIDO_TEXTO_MAX),
      log: ultimas.map((l) => l.slice(0, LATIDO_TEXTO_MAX)),
    },
  }
}

/**
 * Resultado: `{ v:1, sap: { equipo, pedido, accion, tcode, json, error, consola, host } }`.
 * `json` ('' si no hubo) debe parsear como objeto; `error` ('' o de la lista cerrada). Hay que traer uno de los dos;
 * un parcial con error (p. ej. json + tiempo-agotado) es válido.
 * @returns {{ok: true, datos: object} | {ok: false, error: string}}
 */
function validarSap(body) {
  if (!esObjetoPlano(body)) return { ok: false, error: 'cuerpo no es objeto' }
  if (body.v !== VERSION_CUERPO) return { ok: false, error: 'versión no soportada' }
  const s = body.sap
  if (!esObjetoPlano(s)) return { ok: false, error: 'sap no es objeto' }
  if (typeof s.equipo !== 'string' || !RE_EQUIPO.test(s.equipo)) return { ok: false, error: 'equipo no válido' }
  if (typeof s.pedido !== 'string' || !RE_ISO.test(s.pedido) || Number.isNaN(Date.parse(s.pedido))) {
    return { ok: false, error: 'pedido no válido' }
  }
  if (!SAP_ACCIONES.includes(s.accion)) return { ok: false, error: 'acción no válida' }
  const tcode = s.tcode === undefined || s.tcode === null ? '' : s.tcode
  if (typeof tcode !== 'string') return { ok: false, error: 'tcode no es texto' }
  if (s.accion === 'pantalla') {
    if (!SAP_CATALOGO.has(tcode)) return { ok: false, error: 'tcode fuera del catálogo' }
  } else if (tcode !== '') {
    return { ok: false, error: 'tcode solo con pantalla' }
  }
  const json = s.json === undefined || s.json === null ? '' : s.json
  if (typeof json !== 'string') return { ok: false, error: 'json no es texto' }
  if (json.length > SAP_JSON_MAX) return { ok: false, error: 'json demasiado grande' }
  if (json !== '') {
    let parsed
    try { parsed = JSON.parse(json) } catch { return { ok: false, error: 'json no parsea' } }
    if (!esObjetoPlano(parsed)) return { ok: false, error: 'json no es objeto' }
  }
  const error = s.error === undefined || s.error === null ? '' : s.error
  if (!SAP_ERRORES.includes(error)) return { ok: false, error: 'error fuera de la lista' }
  if (json === '' && error === '') return { ok: false, error: 'sin json ni error' }
  const consola = s.consola === undefined || s.consola === null ? '' : s.consola
  if (typeof consola !== 'string') return { ok: false, error: 'consola no es texto' }
  if (!SAP_HOSTS.includes(s.host)) return { ok: false, error: 'host no válido' }
  return {
    ok: true,
    datos: {
      equipo: s.equipo,
      pedido: s.pedido,
      accion: s.accion,
      tcode,
      json,
      error,
      consola: consola.slice(0, SAP_CONSOLA_MAX),
      host: s.host,
    },
  }
}

/**
 * ID del documento de resultado: `${puesto}__pasivo` | `${puesto}__adjuntar` | `${puesto}__pantalla__${tcode}`.
 * @returns {string | null}
 */
function docSap(puesto, accion, tcode) {
  if (typeof puesto !== 'string' || !RE_PUESTO.test(puesto)) return null
  if (accion === 'pasivo' || accion === 'adjuntar') return `${puesto}__${accion}`
  if (accion === 'pantalla' && typeof tcode === 'string' && RE_TCODE.test(tcode)) return `${puesto}__pantalla__${tcode}`
  return null
}

module.exports = {
  VERSION_CUERPO,
  PUESTO_DEFECTO,
  LECTOR_RUTA,
  RE_VERSION,
  VIGENCIA_ALTA_MS,
  SAP_VIGENCIA_MS,
  SAP_ACCIONES,
  SAP_CATALOGO,
  SAP_JSON_MAX,
  SAP_CONSOLA_MAX,
  LATIDO_LOG_MAX_LINEAS,
  hashLlave,
  extraerLlave,
  puestoDeLlave,
  generarLlave,
  validarAlta,
  motivoAltaNoVigente,
  versionDeLector,
  lectorIncluido,
  actualizacionVigente,
  sapPedidoVigente,
  validarLatido,
  validarSap,
  docSap,
}
