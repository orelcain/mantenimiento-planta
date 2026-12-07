/**
 * «Recuperar Matrix a distancia» (lector e1.12), lógica pura: qué dice la ficha tras pedir la recuperación y qué avisos
 * da sobre Matrix. El reloj se inyecta (`ahoraMs`) para poder probarlo. Sin Firestore: eso vive en `recuperarMatrix.service.ts`.
 *
 * El lector deja su avance en la clave `matrix` del latido: `recup <pedidoISO|auto> paso=N/6 <resultado> HH:mm`
 * (≤200 caracteres). El pedido de la PWA se reconoce comparando el ISO letra por letra con `new Date(pedidoEnMs)
 * .toISOString()`, que es lo mismo que la función de ingesta le entrega al lector.
 *
 * Plomería verificada con arneses; la calidad de la escalera contra un Matrix real se verifica en planta.
 */
import type { EstadoLector } from './espejoEstado'

/** Primera versión del lector que entiende `recuperar`. */
export const VERSION_CON_RECUPERAR = 'e1.12'
/** Un pedido vale 1 hora, igual que el de Puerta 0 (la función deja de entregarlo después). */
export const VIGENCIA_PEDIDO_MS = 60 * 60 * 1000
/** El lector toma el pedido en su próximo envío (cada 5 min). */
export const ESPERA_ENVIO_MIN = 5
/** Sin respuesta del lector en este plazo, el botón se libera. */
export const LIBERA_BOTON_MIN = 10
/** Una recuperación pedida que sigue «en curso» (puede incluir un reinicio de Matrix) bloquea el botón hasta aquí. */
export const LIBERA_EN_CURSO_MIN = 20
/** Sin filas nuevas con la tabla bien leída: desde aquí la ficha avisa (puede ser colación). */
export const UMBRAL_SIN_FILAS_MIN = 30
/** Rango de Matrix que vence en menos de estas horas: la ficha avisa. */
export const UMBRAL_RANGO_HORAS = 6
/** «Recuperar solo»: minutos sin leer antes de actuar. 0 = apagada. */
export const AUTO_MIN_MINUTOS = 10
export const AUTO_MAX_MINUTOS = 120
export const AUTO_MINUTOS_POR_DEFECTO = 15
/** Los 6 peldaños de la escalera, tal como los numera el lector. */
export const PASOS_RECUPERAR = [
  'Abierto',
  'Responde',
  'Informes a la vista',
  'Informe fusionado',
  'Periodo',
  'Actualizar y leer',
] as const

/** Lo que está haciendo el lector en cada peldaño (para la fila «En curso»). */
const ACCION_PASO = [
  'abriendo Matrix',
  'comprobando que responde',
  'desplegando «Informes»',
  'cambiando al informe fusionado',
  'eligiendo «Últimas 24 horas»',
  'actualizando y leyendo',
] as const

export interface RecuperacionLeida {
  /** ISO del pedido manual, o `null` si la hizo la regla «Recuperar solo». */
  pedido: string | null
  auto: boolean
  /** 0 = barrera antes del primer peldaño. */
  paso: number
  resultado: string
  /** «HH:mm» en la hora del PC de planta. */
  hora: string
}

const RE_RECUP = /^recup (\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z|auto) paso=([0-6])\/6 (\S+) (\d{2}:\d{2})$/

/** Interpreta la clave `matrix` cuando trae una recuperación; `null` si es otro texto (e1.7) o no calza el formato. */
export function leeRecuperacion(matrix: string | undefined | null): RecuperacionLeida | null {
  const m = matrix ? RE_RECUP.exec(matrix) : null
  if (!m) return null
  return {
    pedido: m[1] === 'auto' ? null : m[1]!,
    auto: m[1] === 'auto',
    paso: Number(m[2]),
    resultado: m[3]!,
    hora: m[4]!,
  }
}

function partes(v: string | undefined): number[] | null {
  const m = /^e(\d{1,2}(?:\.\d{1,2}){0,2})$/.exec(v ?? '')
  return m ? m[1]!.split('.').map(Number) : null
}

/** ¿El lector entiende «Recuperar Matrix»? Sin versión conocida, se supone que no. */
export function lectorConRecuperar(version: string | undefined): boolean {
  const a = partes(version)
  const b = partes(VERSION_CON_RECUPERAR)!
  if (!a) return false
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return true
}

/** Minutos válidos de «Recuperar solo»: entero de 10 a 120. */
export function minutosAutoValidos(n: number): boolean {
  return Number.isInteger(n) && n >= AUTO_MIN_MINUTOS && n <= AUTO_MAX_MINUTOS
}

export type ModoRecuperar = 'ninguno' | 'pedida' | 'en-curso' | 'recuperado' | 'detenido' | 'espera' | 'no-se-puede'
/** Tono de la píldora de estado (el nombre calza con `Pill`). */
export type TonoRecuperar = 'neutral' | 'info' | 'ok' | 'critical' | 'warning'

export interface EstadoRecuperar {
  modo: ModoRecuperar
  tono: TonoRecuperar
  /** Texto corto de la píldora. */
  etiqueta: string
  titulo: string
  detalle: string | null
  /** Peldaño actual (1 a 6) cuando se está en curso; `null` si no aplica. */
  paso: number | null
  /** La hizo la regla «Recuperar solo», no un botón. */
  auto: boolean
}

const NINGUNO: EstadoRecuperar = { modo: 'ninguno', tono: 'neutral', etiqueta: '', titulo: '', detalle: null, paso: null, auto: false }

function hhmm(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Por qué se detuvo la escalera y qué hacer; `motivo` es lo que viene tras «detenido:». */
function motivoDetenido(motivo: string): { causa: string; consejo: string } {
  switch (motivo) {
    case 'informes-no-despliega':
      return { causa: '«Informes» no se desplegó', consejo: 'Repite con la casilla de cerrarlo y abrirlo marcada.' }
    case 'lista-distinta':
      return { causa: 'la lista de «Informes» es distinta a la de siempre y no probó a ciegas', consejo: 'Revisa en el PC de planta que arriba a la derecha de Matrix diga STATICGRADER1 [3943] y elige el informe fusionado a mano.' }
    case 'otro-equipo':
      return { causa: 'Matrix está en otro equipo y no se dejó cambiar a la Grader', consejo: 'Elige STATICGRADER1 [3943] arriba a la derecha de Matrix, en el PC de planta.' }
    case 'sin-categoria-informes':
      return { causa: 'no encontró el menú «Informes»', consejo: 'Hay que revisar Matrix en el PC de planta: el menú no se ve como siempre.' }
    case 'sin-item-habilitado':
      return { causa: 'no había un informe habilitado en «Informes»', consejo: 'Hay que elegir el informe fusionado a mano en el PC de planta.' }
    case 'informe-fuera-de-vista':
      return { causa: 'el último informe de la lista quedó fuera de la vista', consejo: 'Hay que elegir el informe fusionado a mano en el PC de planta.' }
    case 'clic-no-enviado':
      return { causa: 'Windows no entregó el clic a Matrix', consejo: 'Hay que elegir el informe fusionado a mano en el PC de planta.' }
    case 'fusionado-sin-columnas':
      return {
        causa: 'eligió el informe fusionado, pero la tabla quedó sin columnas',
        consejo: 'Con la planta detenida es lo esperable (sin filas Matrix no muestra encabezados): al empezar a producir el lector lee solo. Si hay producción, revisa Matrix en el PC de planta.',
      }
    case 'sin-filas':
      return { causa: 'el informe fusionado sigue vacío aunque las Baader producen', consejo: 'Revisa en el PC de planta que Matrix reciba datos del Grader.' }
    case 'no-cerro':
      return { causa: 'Matrix no se dejó cerrar', consejo: 'Ciérralo y ábrelo en el PC de planta.' }
    case 'sin-registro':
      return { causa: 'no pudo anotar el cierre y por eso no cerró Matrix', consejo: 'El detalle está en lector.log del PC de planta.' }
    case 'no-cargo-fusionado':
      return { causa: 'el informe fusionado no cargó', consejo: 'Hay que revisar Matrix en el PC de planta.' }
    case 'tabla-vacia':
      return { causa: 'Matrix muestra la tabla vacía y sin columnas', consejo: 'Hay que revisar Matrix en el PC de planta: puede estar sin conexión o con un cuadro encima.' }
    case 'no-responde':
      return { causa: 'Matrix no responde', consejo: 'Repite con «Si no responde o «Informes» no abre, cerrarlo y abrirlo» marcada, o ciérralo en el PC de planta.' }
    case 'sin-pid':
      return { causa: 'no pudo identificar el proceso de Matrix', consejo: 'Ábrelo una vez a mano en el PC de planta para que el lector guarde su ruta.' }
    case 'sin-ventana':
      return { causa: 'Matrix no mostró su ventana principal', consejo: 'Hay que revisar Matrix en el PC de planta.' }
    case 'error':
      return { causa: 'falló inesperadamente', consejo: 'El detalle está en lector.log del PC de planta.' }
    default:
      return { causa: motivo, consejo: 'El detalle está en lector.log del PC de planta.' }
  }
}

function desdeLectura(r: RecuperacionLeida, pedidoPor: string | null): EstadoRecuperar {
  const por = r.auto ? 'Recuperar solo' : pedidoPor ? `Pedida por ${pedidoPor}` : 'Pedida desde la app'
  const base = { auto: r.auto }
  // e1.16: «recuperado-reinicio…» es el mismo resultado, pero antes cerró y abrió Matrix.
  if (r.resultado.startsWith('recuperado-reinicio')) {
    const e = desdeLectura({ ...r, resultado: r.resultado.replace('recuperado-reinicio', 'recuperado') }, pedidoPor)
    return { ...e, detalle: `Cerró y abrió Matrix.${e.detalle ? ` ${e.detalle}` : ''}` }
  }
  switch (r.resultado) {
    case 'reiniciando':
      return { ...base, modo: 'en-curso', tono: 'info', etiqueta: 'En curso', titulo: 'Cerrando y abriendo Matrix', detalle: `${por} · Matrix no dejaba llegar al informe.`, paso: 2 }
    case 'en-curso': {
      const paso = Math.min(6, Math.max(1, r.paso))
      return {
        ...base,
        modo: 'en-curso',
        tono: 'info',
        etiqueta: 'En curso',
        titulo: `Paso ${paso} de 6 · ${ACCION_PASO[paso - 1]}`,
        detalle: `${por} · ${PASOS_RECUPERAR.map((p, i) => `${i + 1} ${p}`).join(' · ')}`,
        paso,
      }
    }
    case 'recuperado':
      return { ...base, modo: 'recuperado', tono: 'ok', etiqueta: 'Recuperado', titulo: `Matrix quedó en el informe fusionado a las ${r.hora}`, detalle: 'Con «Últimas 24 horas». El lector actualiza y lee en su próximo ciclo.', paso: null }
    case 'recuperado-periodo-amplio':
      return { ...base, modo: 'recuperado', tono: 'ok', etiqueta: 'Recuperado', titulo: `Matrix quedó en el informe fusionado a las ${r.hora}`, detalle: 'Con «Última semana», porque la tabla estaba vacía. Vuelve solo a «Últimas 24 horas» cuando haya piezas recientes.', paso: null }
    case 'recuperado-periodo-a-mano':
      return {
        ...base,
        modo: 'recuperado',
        tono: 'ok',
        etiqueta: 'Recuperado',
        titulo: `Matrix quedó en el informe fusionado a las ${r.hora}`,
        detalle: 'Matrix no tomó «Últimas 24 horas»: elige el periodo a mano una vez en el PC de planta.',
        paso: null,
      }
    case 'espera-uso':
      return { ...base, modo: 'espera', tono: 'warning', etiqueta: 'En espera', titulo: 'Alguien usa el PC de planta', detalle: 'No toca Matrix mientras haya una persona. Reintenta solo en cada envío, mientras el pedido siga vigente.', paso: null }
    case 'espera-baader':
      return { ...base, modo: 'espera', tono: 'warning', etiqueta: 'En espera', titulo: 'Las Baader están detenidas', detalle: 'Ya intentó 3 veces en 24 h con la planta detenida. Vuelve a intentarlo solo cuando produzcan.', paso: null }
    case 'bloqueada':
      return { ...base, modo: 'espera', tono: 'warning', etiqueta: 'En espera', titulo: 'La sesión de Windows del PC de planta está bloqueada', detalle: 'Reintenta solo cuando se desbloquee.', paso: null }
    case 'licencia':
      return { ...base, modo: 'no-se-puede', tono: 'warning', etiqueta: 'No se puede', titulo: 'Pantalla de licencia de Matrix a la vista', detalle: 'El lector no la toca ni la lee. Hay que cerrarla en planta.', paso: null }
    case 'tope-cierres':
      return { ...base, modo: 'no-se-puede', tono: 'warning', etiqueta: 'No se puede', titulo: 'Ya cerró Matrix 3 veces en 24 h', detalle: 'No lo cierra más hoy: hay que revisarlo en el PC de planta.', paso: null }
    case 'tope-diario':
      return { ...base, modo: 'no-se-puede', tono: 'warning', etiqueta: 'No se puede', titulo: 'Ya llegó al tope de intentos de las últimas 24 h', detalle: r.auto && r.paso === 0 ? 'Vuelve a intentar solo cada 3 h mientras las Baader produzcan.' : 'Como mucho abre Matrix 6 veces al día: hay que revisarlo en el PC de planta.', paso: null }
    default: {
      const crudo = r.resultado.startsWith('detenido:') ? r.resultado.slice('detenido:'.length) : r.resultado
      // Desde e1.12.1 el lector agrega «|<diagnóstico>» (ítem pulsado, encabezados que vio…) tras el motivo.
      const corte = crudo.indexOf('|')
      const motivoLeido = corte < 0 ? crudo : crudo.slice(0, corte)
      // e1.16: «reinicio-<motivo>»: se detuvo después de cerrar y abrir Matrix.
      const reinicio = motivoLeido.startsWith('reinicio-')
      const motivo = reinicio ? motivoLeido.slice('reinicio-'.length) : motivoLeido
      const diagnostico = corte < 0 ? '' : crudo.slice(corte + 1)
      const { causa, consejo } = motivoDetenido(motivo)
      const dondeParo = r.paso > 0 ? `Se detuvo en el paso ${r.paso}: ${causa}` : `Se detuvo: ${causa}`
      return { ...base, modo: 'detenido', tono: 'critical', etiqueta: 'Se detuvo', titulo: dondeParo, detalle: `${reinicio ? 'Cerró y abrió Matrix, pero no bastó.' : 'Matrix quedó como estaba.'} ${consejo}${diagnostico ? ` Diagnóstico: ${diagnostico}.` : ''}`, paso: r.paso > 0 ? r.paso : null }
    }
  }
}

export interface EntradaEstadoRecuperar {
  /** `pedidoEn` del último pedido manual (ms reales), o `null` si no hay. */
  pedidoEnMs: number | null
  pedidoNombre?: string | null
  ahoraMs: number
  /** Clave `matrix` del último latido. */
  matrix: string | undefined
  /** Versión del lector que contestó. */
  version: string | undefined
}

/**
 * Estado que muestra la ficha. Manda el pedido manual vigente (menos de 1 h); sin él, lo que haya hecho «Recuperar solo»
 * si el lector lo dejó escrito. Un resultado que corresponde a otro pedido (más viejo) no se muestra.
 */
export function estadoRecuperar(e: EntradaEstadoRecuperar): EstadoRecuperar {
  const leida = leeRecuperacion(e.matrix)
  const vigente = e.pedidoEnMs !== null && e.ahoraMs - e.pedidoEnMs <= VIGENCIA_PEDIDO_MS && e.ahoraMs - e.pedidoEnMs >= -60_000
  const nombre = e.pedidoNombre?.trim() || null
  if (vigente) {
    const iso = new Date(e.pedidoEnMs!).toISOString()
    if (!lectorConRecuperar(e.version)) {
      return {
        ...NINGUNO,
        modo: 'no-se-puede',
        tono: 'warning',
        etiqueta: 'No se puede',
        titulo: `El lector del PC de planta es ${e.version || 'una versión anterior'} y no entiende «Recuperar Matrix»`,
        detalle: `Publica ${VERSION_CON_RECUPERAR} más abajo en «Versión del lector» y espera a que se actualice.`,
      }
    }
    if (leida && leida.pedido === iso) return desdeLectura(leida, nombre)
    const libre = e.ahoraMs - e.pedidoEnMs! > LIBERA_BOTON_MIN * 60_000
    // El lector escribe una sola clave: «Recuperar solo» puede haber tapado la respuesta del pedido. Se muestra lo último que hizo.
    if (libre && leida?.auto) return desdeLectura(leida, null)
    const venceMs = e.pedidoEnMs! + ESPERA_ENVIO_MIN * 60_000
    return {
      ...NINGUNO,
      modo: 'pedida',
      tono: 'neutral',
      etiqueta: 'Pedida',
      titulo: `Pedida a las ${hhmm(e.pedidoEnMs!)}${nombre ? ` por ${nombre}` : ''}`,
      detalle: e.ahoraMs <= venceMs ? `El lector la toma en su próximo envío, hasta las ${hhmm(venceMs)}.` : libre ? 'No llegó respuesta del lector. Puedes pedirla de nuevo.' : 'El lector todavía no la tomó: revisa que esté vivo.',
    }
  }
  if (leida && leida.auto) return desdeLectura(leida, null)
  return NINGUNO
}

/** ¿El botón «Recuperar Matrix» sigue esperando? Un pedido sin respuesta lo libera a los 10 min (antes, 1 h). */
export function botonEnEspera(estado: EstadoRecuperar, pedidoEnMs: number | null, ahoraMs: number): boolean {
  const min = pedidoEnMs === null ? Infinity : (ahoraMs - pedidoEnMs) / 60_000
  if (estado.modo === 'en-curso') return estado.auto || min <= LIBERA_EN_CURSO_MIN
  return (estado.modo === 'pedida' || estado.modo === 'espera') && min <= LIBERA_BOTON_MIN
}

/** Frase corta para la fila «Matrix» cuando la clave trae una recuperación (la usa `fraseMatrix`). */
export function fraseRecuperacion(matrix: string | undefined): { texto: string; aviso: string | null } | null {
  const r = leeRecuperacion(matrix)
  if (!r) return null
  const e = desdeLectura(r, null)
  const quien = r.auto ? 'recuperación automática' : 'recuperación pedida'
  const aviso = e.modo === 'detenido' || e.modo === 'no-se-puede' ? `${e.titulo}. ${e.detalle ?? ''}`.trim() : null
  return { texto: `${quien} · ${e.etiqueta.toLowerCase()} · ${e.titulo} (${r.hora})`, aviso }
}

function msFechaPlanta(t: string | undefined): number | null {
  const m = t ? /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(t) : null
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]))
  return Number.isFinite(ms) ? ms : null
}

export interface AvisoMatrix {
  clave: 'sin-filas' | 'rango' | 'licencia'
  texto: string
}

/**
 * Avisos de la sección «Matrix en planta». Ninguno dispara una acción: solo informan (el lector nunca actúa por
 * «sin filas nuevas», que puede ser colación o planta detenida).
 * - Sin filas nuevas: la tabla se lee bien (sin error, con filas) y la última pieza va ≥30 min detrás de la lectura.
 * - Rango: el fin del rango de Matrix vence en menos de 6 h (hora de pared de planta, como el aviso de fechas fijas).
 * - Licencia: la pantalla de licencia de Matrix está a la vista.
 */
export function avisosMatrix(est: EstadoLector | null, ahora: Date): AvisoMatrix[] {
  if (!est) return []
  const e = est.estado
  const out: AvisoMatrix[] = []
  if (e.error === 'licencia-en-pantalla') out.push({ clave: 'licencia', texto: 'Pantalla de licencia de Matrix a la vista: el lector no la toca ni la lee. Hay que cerrarla en planta.' })
  const tablaOk = !e.error && typeof e.filasTabla === 'number' && e.filasTabla > 0
  const ultima = msFechaPlanta(e.ultima)
  const leido = msFechaPlanta(est.leidoEn ?? undefined)
  if (tablaOk && ultima !== null && leido !== null) {
    const min = Math.floor((leido - ultima) / 60_000)
    if (min >= UMBRAL_SIN_FILAS_MIN) {
      out.push({ clave: 'sin-filas', texto: `Sin filas nuevas hace ${min} min. Matrix lee bien la tabla; puede ser colación o planta detenida. No se recupera solo: decide tú.` })
    }
  }
  const fin = e.rango?.[1]
  const finMs = msFechaPlanta(fin)
  if (finMs !== null) {
    const pared = Date.UTC(ahora.getFullYear(), ahora.getMonth(), ahora.getDate(), ahora.getHours(), ahora.getMinutes(), ahora.getSeconds())
    const faltanH = (finMs - pared) / 3_600_000
    if (faltanH < UMBRAL_RANGO_HORAS) {
      out.push({
        clave: 'rango',
        texto: faltanH <= 0 ? 'El rango de Matrix ya terminó: las piezas posteriores no se leen. Pon a mano el fin del rango.' : `El rango de Matrix vence en menos de ${UMBRAL_RANGO_HORAS} h. Pon a mano el fin del rango.`,
      })
    }
  }
  return out
}
