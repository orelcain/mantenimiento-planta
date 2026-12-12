/**
 * Carga manual de reportes SAP: lo que la persona exporta desde SAP GUI a Excel/CSV y sube a la PWA.
 * Lógica PURA (sin Firestore): lectura del libro, detección del reporte, partición para Firestore,
 * vigencia por reporte. La persistencia vive en `sapCarga.service.ts`.
 *
 * Los encabezados reales de esta planta todavía no se han visto: las firmas de `detectaReporte` son
 * supuestas y solo sugieren; la persona elige el reporte en un <select>.
 */

/** Reportes que la PWA reconoce. `OTRO` es el cajón para lo que no tiene fila propia. */
export const REPORTES_SAP = ['MB52', 'MB51', 'IW29', 'IW39', 'IH08', 'OTRO'] as const
export type ReporteSap = (typeof REPORTES_SAP)[number]
/** Resultado de la detección por encabezados: `otro` si no calza exacto con un solo reporte. */
export type ReporteDetectado = 'MB52' | 'MB51' | 'IW29' | 'IW39' | 'otro'

export const MAX_BYTES_ARCHIVO = 15 * 1024 * 1024
export const MAX_FILAS = 50_000
export const MAX_PARTES = 30
export const MAX_BYTES_PARTE = 600_000

export const MENSAJE_TOPE_ARCHIVO =
  'El archivo es demasiado grande para subirlo (máximo 15 MB o 50.000 filas). En SAP acota las fechas o el almacén y vuelve a exportar.'

export interface LibroSap {
  hoja: string
  columnas: string[]
  filas: string[][]
}

/**
 * VIGENCIAS y datos de cada reporte. UN solo lugar.
 * PROPUESTA (no decidida por Orel): días que un reporte se considera «al día» desde la fecha de sus datos
 * (`datosAl`). Se ajustan aquí; el resto de la pantalla se calcula desde esta tabla.
 * `OTRO` no tiene vigencia: se guarda y no se evalúa.
 */
export const REPORTE_INFO: Record<ReporteSap, { nombre: string; paraQue: string; vigenciaDias: number | null }> = {
  MB52: { nombre: 'MB52 Stock', paraQue: 'Stock en almacén por material', vigenciaDias: 7 },
  MB51: { nombre: 'MB51 Consumos', paraQue: 'Movimientos de material: consumos y entradas', vigenciaDias: 30 },
  IW29: { nombre: 'IW29 Avisos', paraQue: 'Avisos de avería y mantención', vigenciaDias: 7 },
  IW39: { nombre: 'IW39 Órdenes', paraQue: 'Órdenes de trabajo y su estado', vigenciaDias: 7 },
  IH08: { nombre: 'IH08 Equipos', paraQue: 'Maestro de equipos del centro', vigenciaDias: 90 },
  OTRO: { nombre: 'Otro', paraQue: 'Reportes sin fila propia', vigenciaDias: null },
}

/** Firmas por encabezado (normalizados). Cada grupo: cualquiera de sus variantes sirve. Calzar TODOS los grupos. */
const FIRMAS: Record<Exclude<ReporteDetectado, 'otro'>, string[][]> = {
  MB52: [['material'], ['libre utilizacion', 'libre util.'], ['almacen']],
  MB51: [['material'], ['clase de movimiento', 'clase mov.', 'cmv'], ['doc.material', 'documento material']],
  IW29: [['aviso'], ['clase de aviso', 'cl.aviso'], ['descripcion']],
  IW39: [['orden'], ['clase de orden', 'cl.orden'], ['texto breve']],
}

/** Minúsculas, sin tildes ni espacios sobrantes. Compara encabezados por igualdad, no por contención. */
export function normaliza(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
}

/** Sugerencia de reporte por encabezados. Solo sugiere: la persona puede cambiarlo. */
export function detectaReporte(columnas: string[]): ReporteDetectado {
  const presentes = new Set(columnas.map(normaliza))
  const calzan = (Object.keys(FIRMAS) as (keyof typeof FIRMAS)[]).filter((r) =>
    FIRMAS[r].every((grupo) => grupo.some((variante) => presentes.has(normaliza(variante)))),
  )
  return calzan.length === 1 ? (calzan[0] ?? 'otro') : 'otro'
}

/** Fecha YYYY-MM-DD del calendario LOCAL de una fecha (sin pasar por UTC: no corre el día). */
export function fechaLocalIso(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Valida `datosAl`: formato YYYY-MM-DD, fecha real y no futura respecto de `hoyIso`. Devuelve el error o null. */
export function validaDatosAl(iso: string, hoyIso: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'La fecha de los datos no tiene el formato AAAA-MM-DD.'
  const [y, m, d] = partesIso(iso)
  const real = new Date(Date.UTC(y, m - 1, d))
  if (real.getUTCFullYear() !== y || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) {
    return 'La fecha de los datos no existe.'
  }
  if (iso > hoyIso) return 'La fecha de los datos no puede ser futura.'
  return null
}

/** Días completos de `desdeIso` a `hastaIso` (ambas YYYY-MM-DD). Aritmética en UTC: sin corrimiento de zona. */
export function diasEntre(desdeIso: string, hastaIso: string): number {
  const a = aUtc(desdeIso)
  const b = aUtc(hastaIso)
  return Math.round((b - a) / 86_400_000)
}

function aUtc(iso: string): number {
  const [y, m, d] = partesIso(iso)
  return Date.UTC(y, m - 1, d)
}

/** Año, mes y día de un YYYY-MM-DD (sin undefined bajo noUncheckedIndexedAccess). */
function partesIso(iso: string): [number, number, number] {
  const [y = 0, m = 0, d = 0] = iso.split('-').map(Number)
  return [y, m, d]
}

/** Huella sha256 hex del archivo: sirve para no duplicar una carga ya lista. */
export async function huella(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

/* ----------------------------- lectura del libro ----------------------------- */

/** Lee un .xlsx, .xls, .csv o texto tabulado exportado de SAP. Toma la hoja con más filas. */
export async function leeLibroSap(buf: ArrayBuffer, nombre: string): Promise<LibroSap> {
  if (buf.byteLength > MAX_BYTES_ARCHIVO) throw new Error(MENSAJE_TOPE_ARCHIVO)
  const XLSX = await import('xlsx')
  const bytes = new Uint8Array(buf)
  const esOffice = (bytes[0] === 0x50 && bytes[1] === 0x4b) || (bytes[0] === 0xd0 && bytes[1] === 0xcf)
  let libro
  try {
    if (esOffice) {
      libro = XLSX.read(buf, { type: 'array', cellNF: true, cellText: false })
    } else {
      const texto = decodificaTexto(buf)
      libro = XLSX.read(texto, { type: 'string', ...(esMarcado(texto) ? {} : { FS: separadorTexto(texto) }) })
    }
  } catch {
    throw new Error(`No pude leer «${nombre}». Revisa que sea el Excel o CSV exportado desde SAP.`)
  }

  let mejor: { hoja: string; matriz: string[][] } | null = null
  for (const hoja of libro.SheetNames) {
    const matriz = matrizDeHoja(XLSX, libro.Sheets[hoja])
    const conDatos = matriz.filter((f) => f.some((c) => c !== '')).length
    if (!mejor || conDatos > mejor.matriz.filter((f) => f.some((c) => c !== '')).length) mejor = { hoja, matriz }
  }
  if (!mejor) throw new Error(`«${nombre}» no tiene hojas con datos.`)

  const tabla = extraeTabla(mejor.matriz)
  if (tabla.filas.length === 0) throw new Error(`«${nombre}» no tiene filas de datos debajo de los encabezados.`)
  if (tabla.filas.length > MAX_FILAS) throw new Error(MENSAJE_TOPE_ARCHIVO)
  return { hoja: mejor.hoja, columnas: tabla.columnas, filas: tabla.filas }
}

/** Texto plano: UTF-16 (BOM o ceros alternados), UTF-8 o windows-1252 (SAP en español suele venir así). */
function decodificaTexto(buf: ArrayBuffer): string {
  const b = new Uint8Array(buf)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b.subarray(2))
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder('utf-16be').decode(b.subarray(2))
  const muestra = b.subarray(0, Math.min(b.length, 400))
  let ceros = 0
  for (let i = 1; i < muestra.length; i += 2) if (muestra[i] === 0) ceros++
  if (muestra.length > 4 && ceros > muestra.length / 4) return new TextDecoder('utf-16le').decode(b)
  if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder('utf-8').decode(b.subarray(3))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b)
  } catch {
    return new TextDecoder('windows-1252').decode(b)
  }
}

/** HTML o MHTML (.xls de SAP): xlsx lo lee sin separador. */
function esMarcado(texto: string): boolean {
  return texto.trimStart().startsWith('<')
}

/** Separador del texto tabulado: el que más aparece en las primeras líneas. Tabulador gana en SAP. */
function separadorTexto(texto: string): string {
  const lineas = texto.split(/\r?\n/).filter((l) => l.trim() !== '').slice(0, 10)
  const cuenta = (sep: string) => lineas.reduce((n, l) => n + l.split(sep).length - 1, 0)
  const candidatos = ['\t', ';', ',']
  return candidatos.reduce((mejor, sep) => (cuenta(sep) > cuenta(mejor) ? sep : mejor), '\t')
}

/** Matriz de texto de una hoja. Fechas como YYYY-MM-DD sin zona horaria; códigos con ceros se conservan. */
function matrizDeHoja(XLSX: typeof import('xlsx'), hoja: import('xlsx').WorkSheet | undefined): string[][] {
  if (!hoja || !hoja['!ref']) return []
  const rango = XLSX.utils.decode_range(hoja['!ref'])
  const matriz: string[][] = []
  for (let f = rango.s.r; f <= rango.e.r; f++) {
    const fila: string[] = []
    for (let c = rango.s.c; c <= rango.e.c; c++) {
      fila.push(textoCelda(XLSX, hoja[XLSX.utils.encode_cell({ r: f, c })]))
    }
    matriz.push(fila)
  }
  return matriz
}

function textoCelda(XLSX: typeof import('xlsx'), celda: import('xlsx').CellObject | undefined): string {
  if (!celda || celda.v === undefined || celda.v === null || celda.t === 'e') return ''
  if (celda.t === 'b') return celda.v ? 'VERDADERO' : 'FALSO'
  if (celda.t === 'n') {
    if (celda.z && XLSX.SSF.is_date(celda.z)) {
      // Solo hora (p. ej. «Hora de entrada» del MB51): número entre 0 y 1 con formato de hora → HH:MM:SS.
      const v = Number(celda.v)
      const formato = typeof celda.z === 'number' ? String(XLSX.SSF.get_table()[celda.z] ?? '') : String(celda.z)
      if (v >= 0 && v < 1 && /h/i.test(formato)) {
        const seg = Math.round(v * 86_400) % 86_400
        const dos = (n: number) => String(n).padStart(2, '0')
        return `${dos(Math.floor(seg / 3600))}:${dos(Math.floor((seg % 3600) / 60))}:${dos(seg % 60)}`
      }
      const p = XLSX.SSF.parse_date_code(Number(celda.v))
      return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`
    }
    // Un número con ceros a la izquierda es un código guardado como texto (p. ej. 000123): se conserva.
    if (typeof celda.w === 'string' && /^0\d+$/.test(celda.w.trim())) return celda.w.trim()
    return Number(celda.v).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 10 })
  }
  return String(celda.v).trim()
}

/** Encabezados en las primeras 30 filas no vacías: la fila con más celdas de texto y datos debajo. */
function extraeTabla(matriz: string[][]): { columnas: string[]; filas: string[][] } {
  const noVacias = matriz.filter((f) => f.some((c) => c !== ''))
  if (noVacias.length === 0) return { columnas: [], filas: [] }
  const candidatas = noVacias.slice(0, 30).map((f, k) => ({ f, k })).filter(({ k }) => k < noVacias.length - 1)
  const esTexto = (c: string) => c !== '' && !/^[-+]?\d[\d.,]*$/.test(c)
  let encabezado: string[] = noVacias[0] ?? []
  let inicio = 1
  let mejor = -1
  for (const { f, k } of candidatas) {
    const puntaje = f.filter(esTexto).length
    if (puntaje > mejor) {
      mejor = puntaje
      encabezado = f
      inicio = k + 1
    }
  }
  const datos = noVacias.slice(inicio)
  const ancho = Math.max(
    encabezado.reduce((n, c, i) => (c !== '' ? i + 1 : n), 0),
    ...datos.map((f) => f.reduce((n, c, i) => (c !== '' ? i + 1 : n), 0)),
  )
  const conteo = new Map<string, number>()
  const columnas = Array.from({ length: ancho }, (_, i) => {
    const base = (encabezado[i] ?? '').replace(/\s+/g, ' ').trim() || `Columna ${i + 1}`
    const n = (conteo.get(base) ?? 0) + 1
    conteo.set(base, n)
    return n === 1 ? base : `${base} (${n})`
  })
  const filas = datos.map((f) => Array.from({ length: ancho }, (_, i) => f[i] ?? ''))
  return { columnas, filas }
}

/* ----------------------------- partición para Firestore ----------------------------- */

const enc = new TextEncoder()

/**
 * Agrupa filas en trozos cuyo JSON (`JSON.stringify(trozo)`) pesa ≤ 600.000 bytes UTF-8.
 * Error claro si una fila sola no cabe o si salen más de 30 partes.
 */
export function parteFilas(filas: string[][]): string[][][] {
  const partes: string[][][] = []
  let actual: string[][] = []
  let bytes = 2 // «[]»
  for (const fila of filas) {
    const b = enc.encode(JSON.stringify(fila)).length
    if (b + 2 > MAX_BYTES_PARTE) throw new Error('Una fila del archivo es demasiado grande para guardarla. Revisa el archivo en SAP.')
    const costo = b + (actual.length > 0 ? 1 : 0) // +1 por la coma
    if (actual.length > 0 && bytes + costo > MAX_BYTES_PARTE) {
      partes.push(actual)
      actual = []
      bytes = 2
    }
    const costoReal = b + (actual.length > 0 ? 1 : 0)
    actual.push(fila)
    bytes += costoReal
  }
  if (actual.length > 0) partes.push(actual)
  if (partes.length > MAX_PARTES) {
    throw new Error(
      `El archivo daría ${partes.length} partes (máximo ${MAX_PARTES}). En SAP acota las fechas o el almacén y vuelve a exportar.`,
    )
  }
  return partes
}

/* ----------------------------- vigencia ----------------------------- */

/** Una carga tal como la ve la pantalla (sin los campos técnicos de subida). */
export const MENSAJE_CARGA_INCOMPLETA =
  'La carga está incompleta: faltan partes o filas. Bórrala del historial y vuelve a subirla.'

/**
 * Reconstruye las filas de una carga desde sus partes. EXIGE que estén todas: nº de partes == `totalPartes`,
 * números de parte 0..N-1 sin huecos y nº de filas == `totalFilas`. Si no, lanza error (nunca un análisis a medias).
 */
export function filasDesdePartes(
  carga: { totalPartes: number; totalFilas: number },
  partes: readonly { n: number; json: string }[],
): string[][] {
  const ordenadas = [...partes].sort((a, b) => a.n - b.n)
  if (ordenadas.length !== carga.totalPartes) throw new Error(MENSAJE_CARGA_INCOMPLETA)
  const filas: string[][] = []
  for (let i = 0; i < ordenadas.length; i++) {
    const parte = ordenadas[i]
    if (!parte || parte.n !== i) throw new Error(MENSAJE_CARGA_INCOMPLETA)
    let trozo: unknown
    try {
      trozo = JSON.parse(parte.json)
    } catch {
      throw new Error(MENSAJE_CARGA_INCOMPLETA)
    }
    if (!Array.isArray(trozo)) throw new Error(MENSAJE_CARGA_INCOMPLETA)
    for (const f of trozo as string[][]) filas.push(f)
  }
  if (filas.length !== carga.totalFilas) throw new Error(MENSAJE_CARGA_INCOMPLETA)
  return filas
}

export interface CargaSap {
  id: string
  reporte: ReporteSap
  archivo: string
  hoja: string
  columnas: string[]
  totalFilas: number
  totalPartes: number
  huella: string
  /** Fecha de los datos (YYYY-MM-DD): es la que mide la vigencia, no la de subida. */
  datosAl: string
  subidaPor: string
  subidaEnMs: number | null
  estado: 'subiendo' | 'lista'
}

export type EstadoReporte = 'al-dia' | 'por-actualizar' | 'sin-cargar' | 'guardado'

export interface EstadoVigencia {
  estado: EstadoReporte
  /** Carga vigente: la «lista» con mayor datosAl; empate, la subida más nueva. */
  vigente: CargaSap | null
  /** Días desde `datosAl` de la vigente hasta hoy; null si no hay carga. */
  dias: number | null
}

/** Estado de un reporte según sus cargas. Más viejo que su vigencia → por actualizar. Igual a la vigencia → al día. */
export function estadoReporte(reporte: ReporteSap, cargas: readonly CargaSap[], hoyIso: string): EstadoVigencia {
  const listas = cargas.filter((c) => c.reporte === reporte && c.estado === 'lista')
  if (listas.length === 0) return { estado: 'sin-cargar', vigente: null, dias: null }
  const vigente = listas.reduce((mejor, c) => {
    if (c.datosAl !== mejor.datosAl) return c.datosAl > mejor.datosAl ? c : mejor
    return (c.subidaEnMs ?? Number.MAX_SAFE_INTEGER) > (mejor.subidaEnMs ?? Number.MAX_SAFE_INTEGER) ? c : mejor
  })
  const dias = diasEntre(vigente.datosAl, hoyIso)
  const vigencia = REPORTE_INFO[reporte].vigenciaDias
  if (vigencia === null) return { estado: 'guardado', vigente, dias }
  return { estado: dias > vigencia ? 'por-actualizar' : 'al-dia', vigente, dias }
}

/** Resumen de los 7 reportes con vigencia (sin «Otro»): N al día · N por actualizar · N sin cargar. */
export function resumenVigencia(cargas: readonly CargaSap[], hoyIso: string): { alDia: number; porActualizar: number; sinCargar: number } {
  const reportes = REPORTES_SAP.filter((r) => REPORTE_INFO[r].vigenciaDias !== null)
  const estados = reportes.map((r) => estadoReporte(r, cargas, hoyIso).estado)
  return {
    alDia: estados.filter((e) => e === 'al-dia').length,
    porActualizar: estados.filter((e) => e === 'por-actualizar').length,
    sinCargar: estados.filter((e) => e === 'sin-cargar').length,
  }
}
