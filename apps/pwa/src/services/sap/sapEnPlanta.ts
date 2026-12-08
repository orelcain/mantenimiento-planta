/**
 * «SAP en planta»: reconocimiento de SAP GUI de solo lectura que el lector del PC de planta hace a pedido.
 * Lógica PURA (sin Firestore, sin React): eso vive en `sapEnPlanta.service.ts`.
 *
 * Contrato: `functions/sap/sap-reconocer.vbs` (cabecera: reglas y acciones) y las muestras de
 * `functions/__tests__/sap/muestras/*.json`. El catálogo es una copia de `functions/espejo/sap/catalogo-transacciones.json`
 * (`sapCatalogo.json`); una prueba exige que las dos copias sean idénticas.
 */
import catalogoJson from './sapCatalogo.json'

export type AccionSap = 'pasivo' | 'adjuntar' | 'pantalla'

/** Un pedido vale 10 minutos; pasados, la tarjeta dice «Venció: vuelve a pedir». */
export const SAP_VIGENCIA_MIN = 10
/** El lector late cada minuto con SAP abierto y cada 5 min si no: el pedido espera hasta ese latido. */
export const SAP_ESPERA_CON_SAP_MIN = 1
export const SAP_ESPERA_SIN_SAP_MIN = 5
/** Las reglas de Firestore aceptan un pedido por minuto por línea. */
export const SAP_ESPERA_ENTRE_PEDIDOS_MS = 60_000

export type EstadoAdjunto =
  | 'ok'
  | 'sin-objeto'
  | 'sin-motor'
  | 'sin-conexion'
  | 'apagado-servidor'
  | 'sin-sesion-iniciada'
  | 'sesiones-ocupadas'
  | 'sin-sesion-propia'

export type ErrorSap = '' | 'tiempo-agotado' | 'sin-resultado' | 'resultado-muy-grande' | 'accion-desconocida' | 'tcode-fuera-de-catalogo'

export type ClaseTanteo = 'abierta' | 'denegada' | 'no-existe' | 'emergente' | 'otro' | 'error'

export type EstadoCatalogo = 'abierta' | 'denegada' | 'no-existe' | 'emergente' | 'en-menu' | 'sin-probar'

export interface TransaccionCatalogo {
  tcode: string
  grupo: string
  tipo: string
  prioridad: number
  nombre: string
  paraQue: string
}

export interface NodoMenu {
  k: string
  /** Nivel de anidado; 0 = raíz (p. ej. «Favoritos»). */
  n: number
  /** 1 = carpeta, 0 = hoja. */
  c: number
  x: string
}

export interface ObjetoPantalla {
  i: string
  t: string
  s?: string
  x?: string
  /** 1 = campo editable. */
  m?: number
}

export interface MensajeSap {
  tipo: string
  id: string
  num: string
  texto: string
}

export interface TanteoSap {
  tcode: string
  clase: ClaseTanteo
  transaccion?: string
  programa?: string
  dynpro?: string
  titulo?: string
  msg?: MensajeSap
  objetos?: ObjetoPantalla[] | null
  emergente?: unknown
  detalle?: string
}

export interface SesionSap {
  id: string
  ocupada: boolean
  sistema: string
  mandante: string
  usuario: string
  idioma: string
  transaccion: string
  modo?: string
}

export interface ConexionSap {
  desc: string
  apagadoServidor: boolean
  sesiones: SesionSap[]
}

export interface ProcesoSap {
  nombre: string
  pid: number
  sesionWin: number
  version: string
  mismoUsuario: boolean
}

export interface PasivoSap {
  host: string
  instalado: string
  sesionWinLector: number
  procesos: ProcesoSap[]
  registro: Record<string, string>
}

export interface MenuSap {
  estado: string
  id?: string
  nodos: NodoMenu[]
  truncado?: boolean
}

export interface AdjuntoSap {
  estado: EstadoAdjunto | string
  detalle: string
  conexiones?: ConexionSap[]
  propia?: { id: string; inicio: string; cerrada: boolean } | null
  menu?: MenuSap | null
  su56?: TanteoSap | null
  tanteo?: TanteoSap[]
  detenidoPor?: string
}

/** Lo que devuelve el script (`json` del resultado). Los campos opcionales dependen de la acción. */
export interface ResultadoSap {
  v: number
  versionSap: string
  accion: AccionSap | string
  inicio?: string
  tcode?: string
  pasivo?: PasivoSap
  adjunto?: AdjuntoSap
  segundos?: number
  detenidoPor?: string
  error?: string
}

/** Un documento `sapLectorResultado/{docId}` ya leído (`recibido` en ms). */
export interface ResultadoSapDoc {
  equipo: string
  puesto: string
  /** ISO del pedido atendido. */
  pedido: string
  accion: string
  tcode: string
  json: string
  error: ErrorSap | string
  consola: string
  host: string
  recibidoMs: number | null
}

export interface CodigoMenu {
  tcode: string
  texto: string
  favorito: boolean
}

export interface FilaCatalogo extends TransaccionCatalogo {
  estado: EstadoCatalogo
  enMenu: boolean
  favorito: boolean
}

export interface CruceCatalogo {
  filas: FilaCatalogo[]
  /** Códigos del menú que NO están en el catálogo (aquí salen las transacciones Z propias de la empresa). */
  fueraDelCatalogo: CodigoMenu[]
  nodosLeidos: number
  truncado: boolean
}

export const CATALOGO_SAP: readonly TransaccionCatalogo[] = catalogoJson.transacciones as TransaccionCatalogo[]

/** Lee el `json` del resultado. Texto roto o vacío → null. */
export function leeResultadoSap(json: string | null | undefined): ResultadoSap | null {
  if (!json) return null
  try {
    const v: unknown = JSON.parse(json)
    return v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as ResultadoSap) : null
  } catch {
    return null
  }
}

/** Código de transacción al inicio del texto de un nodo («IW29 - Visualizar avisos» → IW29). Sin código → null. */
export function tcodeDeNodo(texto: string): string | null {
  const codigo = /^\s*(\/?[A-Z][A-Z0-9_]*(?:\/[A-Z0-9_]+)*)\s+-\s/.exec(texto)?.[1]
  return codigo && codigo.length >= 2 ? codigo : null
}

/** Códigos únicos del menú, con su texto y si cuelgan de «Favoritos» (nodo raíz de nivel 0). */
export function transaccionesDelMenu(nodos: readonly NodoMenu[]): CodigoMenu[] {
  const porCodigo = new Map<string, CodigoMenu>()
  let enFavoritos = false
  for (const nodo of nodos) {
    if (nodo.n === 0) enFavoritos = nodo.x.trim() === 'Favoritos'
    const tcode = tcodeDeNodo(nodo.x)
    if (!tcode) continue
    const previo = porCodigo.get(tcode)
    if (previo) {
      previo.favorito = previo.favorito || enFavoritos
    } else {
      porCodigo.set(tcode, { tcode, texto: nodo.x.trim(), favorito: enFavoritos })
    }
  }
  return [...porCodigo.values()]
}

/** Verdadero si el menú se leyó pero ninguna entrada trae código (falta «Visualizar nombres técnicos» en SAP). */
export function menuSinCodigos(menu: MenuSap | null | undefined): boolean {
  if (!menu || !menu.nodos || menu.nodos.length === 0) return false
  return menu.nodos.every((nodo) => tcodeDeNodo(nodo.x) === null)
}

/** Clase del tanteo → estado del catálogo. «otro» = abrió una pantalla distinta; «error» = no se pudo probar. */
const CLASE_A_ESTADO: Record<ClaseTanteo, EstadoCatalogo> = {
  abierta: 'abierta',
  otro: 'abierta',
  denegada: 'denegada',
  'no-existe': 'no-existe',
  emergente: 'emergente',
  error: 'sin-probar',
}

/**
 * Una fila por transacción del catálogo. El tanteo manda; si no se tanteó pero aparece en el menú → 'en-menu';
 * si no, 'sin-probar'. Además, los códigos del menú que no están en el catálogo.
 */
export function cruzaCatalogo(
  catalogo: readonly TransaccionCatalogo[],
  resultado: ResultadoSap | null,
): CruceCatalogo {
  const adjunto = resultado?.adjunto
  const tanteo = new Map<string, ClaseTanteo>()
  for (const t of adjunto?.tanteo ?? []) tanteo.set(t.tcode.toUpperCase(), t.clase)

  const menu = adjunto?.menu ?? null
  const codigosMenu = transaccionesDelMenu(menu?.nodos ?? [])
  const enMenu = new Map<string, CodigoMenu>()
  for (const c of codigosMenu) enMenu.set(c.tcode, c)
  const enCatalogo = new Set(catalogo.map((t) => t.tcode.toUpperCase()))

  const filas: FilaCatalogo[] = catalogo.map((t) => {
    const code = t.tcode.toUpperCase()
    const clase = tanteo.get(code)
    const menuDe = enMenu.get(code)
    const estado: EstadoCatalogo = clase !== undefined
      ? CLASE_A_ESTADO[clase]
      : menuDe ? 'en-menu' : 'sin-probar'
    return { ...t, estado, enMenu: menuDe !== undefined, favorito: menuDe?.favorito ?? false }
  })

  return {
    filas,
    fueraDelCatalogo: codigosMenu.filter((c) => !enCatalogo.has(c.tcode.toUpperCase())),
    nodosLeidos: menu?.nodos?.length ?? 0,
    truncado: menu?.truncado === true,
  }
}

/** Agrupa filas por `grupo`, en el orden en que aparece cada grupo. */
export function agrupaPorGrupo<T extends { grupo: string }>(filas: readonly T[]): Array<{ grupo: string; filas: T[] }> {
  const grupos = new Map<string, T[]>()
  for (const f of filas) {
    const lista = grupos.get(f.grupo)
    if (lista) lista.push(f)
    else grupos.set(f.grupo, [f])
  }
  return [...grupos.entries()].map(([grupo, lista]) => ({ grupo, filas: lista }))
}

const TEXTO_ESTADO_ADJUNTO: Partial<Record<EstadoAdjunto, string>> = {
  'sin-objeto': 'SAP GUI no está abierto en ese PC, o tiene el scripting apagado en sus opciones (Opciones → Accesibilidad y scripting → Scripting → Habilitar scripting).',
  'sin-motor': 'No se pudo usar el motor de scripting de SAP GUI en ese PC. Revisa que SAP GUI esté instalado y vuelve a pedir.',
  'apagado-servidor': 'El servidor SAP tiene el scripting apagado. Solo TI puede habilitarlo (parámetro sapgui/user_scripting). No se intenta otra vía.',
  'sin-conexion': 'SAP Logon está abierto pero sin sesión. Inicia sesión en SAP y vuelve a pedir.',
  'sin-sesion-iniciada': 'SAP tiene una conexión abierta pero sin sesión iniciada. Inicia sesión en SAP y vuelve a pedir.',
  'sesiones-ocupadas': 'SAP está ocupado o con un cuadro de diálogo abierto. Ciérralo y vuelve a pedir.',
  'sin-sesion-propia': 'No se pudo abrir una ventana propia: SAP permite 6 ventanas por sesión. Cierra una y vuelve a pedir.',
}

/** Frase con QUÉ HACER para un `adjunto.estado` distinto de `ok`. `ok` → null. */
export function explicaEstadoAdjunto(estado: string): string | null {
  if (estado === 'ok') return null
  return TEXTO_ESTADO_ADJUNTO[estado as EstadoAdjunto]
    ?? `Estado no reconocido (${estado}). Copia el resultado y avísame.`
}

/**
 * Error de un resultado: el del lector, o el que el script dejó DENTRO del json (`accion-desconocida`,
 * `tcode-fuera-de-catalogo`: llegan con el error del lector vacío). Los estados de SAP van por `adjunto.estado`.
 */
export function errorDeResultado(error: string, json: string): string {
  if (error) return error
  const interno = (leeResultadoSap(json) as { error?: unknown } | null)?.error
  return typeof interno === 'string' ? interno : ''
}

/** Frase con QUÉ HACER para `error`. Sin error → null. «sin-resultado» muestra la consola tal cual. */
export function explicaError(error: string, consola: string): string | null {
  switch (error) {
    case '':
      return null
    case 'tiempo-agotado':
      return 'El script no terminó en 3 minutos. ¿Quedó esperando el aviso “un script intenta acceder a SAP GUI”? Acéptalo en ese PC y vuelve a pedir.'
    case 'sin-resultado':
      return consola.trim() || 'El script no dejó resultado ni consola.'
    case 'resultado-muy-grande':
      return 'El resultado fue más grande de lo que el lector puede enviar. Copia el resultado y avísame.'
    case 'accion-desconocida':
      return 'El lector de ese PC no conoce ese pedido. Publica la versión actual del lector y vuelve a pedir.'
    case 'tcode-fuera-de-catalogo':
      return 'El lector de ese PC no tiene esa transacción en su catálogo y no la abrió. Publica la versión actual del lector y vuelve a pedir.'
    default:
      return `Error no reconocido (${error}). Copia el resultado y avísame.`
  }
}

/** Texto de `detenidoPor` tal cual, o null si no hay. */
export function textoDetenido(detenidoPor: string | undefined | null): string | null {
  const t = (detenidoPor ?? '').trim()
  return t ? t : null
}

/** Resumen de la columna «Revisar el PC» (paso 1). */
export interface ResumenPasivo {
  instalado: string | null
  abierto: boolean
  /** null = no hay procesos de SAP GUI que comparar. */
  mismoUsuario: boolean | null
  /** null = no hay procesos de SAP GUI que comparar. */
  mismaSesionWin: boolean | null
  scripting: 'sin-dato' | 'apagado' | 'encendido'
}

export function resumenPasivo(pasivo: PasivoSap | undefined | null): ResumenPasivo | null {
  if (!pasivo) return null
  const procesos = pasivo.procesos ?? []
  const registro = pasivo.registro ?? {}
  const valor = registro.UserScripting ?? ''
  return {
    instalado: pasivo.instalado ? pasivo.instalado : null,
    abierto: procesos.length > 0,
    mismoUsuario: procesos.length === 0 ? null : procesos.some((p) => p.mismoUsuario === true),
    mismaSesionWin: procesos.length === 0 ? null : procesos.some((p) => p.sesionWin === pasivo.sesionWinLector),
    scripting: valor === '1' ? 'encendido' : valor === '0' ? 'apagado' : 'sin-dato',
  }
}

/** La sesión que el reconocimiento usó: la primera libre; si todas están ocupadas, la primera. */
export function sesionDeTrabajo(adjunto: AdjuntoSap | undefined | null): SesionSap | null {
  const sesiones = (adjunto?.conexiones ?? []).flatMap((c) => c.sesiones ?? [])
  return sesiones.find((s) => !s.ocupada) ?? sesiones[0] ?? null
}

/** Campos editables (`m: 1`) de la pantalla de selección que tanteó `tcode`. */
export function camposPantalla(resultado: ResultadoSap | null, tcode: string): ObjetoPantalla[] {
  const t = (resultado?.adjunto?.tanteo ?? []).find((x) => x.tcode.toUpperCase() === tcode.toUpperCase())
  return (t?.objetos ?? []).filter((o) => o.m === 1)
}

/** Clave del documento de resultado (`sapLectorResultado/{docId}`). Pantalla sin código → null. */
export function docIdResultadoSap(puesto: string, accion: AccionSap, tcode?: string): string | null {
  if (accion === 'pantalla') {
    return tcode ? `${puesto}__pantalla__${tcode}` : null
  }
  return `${puesto}__${accion}`
}

/** Puesto por defecto del lector SAP (el PC de planta que hoy tiene el lector). */
export const PUESTO_POR_DEFECTO = 'chonchi'

/** Estado del lector SAP (`sapLectorEstado/{puesto}`), ya leído. */
export interface EstadoLectorSap {
  puesto: string
  equipo: string
  version: string
  sapAbierto: boolean
  corrida: string
  ultimo: string
  log: string[]
  recibidoMs: number | null
}

/** Mapea el documento de estado. Campos ausentes o de otro tipo → valores neutros, nunca un dato inventado. */
export function aEstadoLectorSap(puesto: string, d: Record<string, unknown>, recibidoMs: number | null): EstadoLectorSap {
  const texto = (x: unknown) => (typeof x === 'string' ? x : '')
  return {
    puesto,
    equipo: texto(d.equipo),
    version: texto(d.version),
    sapAbierto: d.sapAbierto === true,
    corrida: texto(d.corrida),
    ultimo: texto(d.ultimo),
    log: Array.isArray(d.log) ? d.log.filter((l): l is string => typeof l === 'string') : [],
    recibidoMs,
  }
}

/** Frase del latido: cuánto hace que el lector avisó. */
export function latidoHace(recibidoMs: number | null, ahoraMs: number): string {
  if (recibidoMs === null) return 'sin latido registrado'
  const min = Math.max(0, Math.floor((ahoraMs - recibidoMs) / 60_000))
  return min < 1 ? 'hace menos de 1 min' : `hace ${min} min`
}

/** Texto de cuándo toma el lector un pedido, según si SAP está abierto en ese PC. */
export function esperaDelLector(sapAbierto: boolean | null): string {
  return sapAbierto
    ? `hasta ${SAP_ESPERA_CON_SAP_MIN} min con SAP abierto`
    : `hasta ${SAP_ESPERA_SIN_SAP_MIN} min si no`
}

/** ¿El código está en el catálogo de solo lectura? (Comparación sin mayúsculas.) */
export function esTcodeDelCatalogo(tcode: string, catalogo: readonly TransaccionCatalogo[] = CATALOGO_SAP): boolean {
  const c = tcode.toUpperCase()
  return catalogo.some((t) => t.tcode.toUpperCase() === c)
}

export interface VigenciaPedido {
  /** pendiente = dentro de los 10 minutos; vencido = pasaron. */
  estado: 'pendiente' | 'vencido'
  minutos: number
  /** «hace N min» o «hace menos de 1 min». */
  hace: string
}

export function vigenciaPedido(pedidoEnMs: number, ahoraMs: number): VigenciaPedido {
  const minutos = Math.max(0, Math.floor((ahoraMs - pedidoEnMs) / 60_000))
  return {
    estado: minutos >= SAP_VIGENCIA_MIN ? 'vencido' : 'pendiente',
    minutos,
    hace: minutos < 1 ? 'hace menos de 1 min' : `hace ${minutos} min`,
  }
}

/** Un resultado es respuesta del pedido vigente solo si su `pedido` (ISO) es ese mismo pedido. */
export function esDelPedido(pedidoIso: string | null | undefined, pedidoEnMs: number | null): boolean {
  if (pedidoEnMs === null || !pedidoIso) return false
  const ms = Date.parse(pedidoIso)
  return !Number.isNaN(ms) && ms === pedidoEnMs
}

/** La PWA puede pedir de nuevo cuando pasó un minuto desde el último pedido (regla de Firestore). */
export function puedePedirSap(pedidoEnMs: number | null, ahoraMs: number): boolean {
  return pedidoEnMs === null || ahoraMs - pedidoEnMs >= SAP_ESPERA_ENTRE_PEDIDOS_MS
}
