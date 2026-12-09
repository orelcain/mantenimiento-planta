/**
 * Análisis PURO del reporte MB52 (stock en almacén). Sin Firestore ni React: recibe las columnas y las filas
 * ya leídas. Las columnas se ubican por NOMBRE (normalizado, con variantes), nunca por posición.
 *
 * Reglas:
 * - Filas sin Material son totales del Excel: se excluyen y se cuentan (`filasExcluidas`).
 * - Celdas numéricas vienen como texto con punto decimal. Una celda no vacía que no sea número NO se toma
 *   como 0 en silencio: se cuenta en `celdasInvalidas` y se avisa.
 * - Un mismo material en varios almacenes se agrupa (suma cantidad y valor) antes de contar.
 * - Más de una moneda: no se suman valores (valor null y aviso). Sin columna de valor: valor null, no 0.
 */
import { normaliza } from './sapCarga'

const NUMERO = /^-?\d+(\.\d+)?$/
const SIN_TIPO = '(sin tipo)'
const UMBRAL_VALOR = 0.8

const VARIANTES = {
  material: ['material'],
  descripcion: ['descripcion del material', 'descripcion material', 'descripcion'],
  tipo: ['tipo de material', 'tipo material'],
  unidad: ['unidad medida base', 'unidad de medida base', 'um base'],
  libre: ['libre utilizacion', 'libre util.', 'libre util'],
  valor: ['valor libre util.', 'valor libre utilizacion', 'valor libre util'],
  moneda: ['moneda'],
} as const

/** Columnas sin las que no hay análisis. El nombre es el que ve la persona. */
const REQUERIDAS: { clave: 'material' | 'libre'; nombre: string }[] = [
  { clave: 'material', nombre: 'Material' },
  { clave: 'libre', nombre: 'Libre utilización' },
]

export interface MaterialStock {
  material: string
  descripcion: string
  tipo: string
  unidad: string
  cantidad: number
  /** null cuando no hay valor confiable (sin columna o más de una moneda). */
  valor: number | null
  noUsar: boolean
}

export interface TipoStock {
  tipo: string
  n: number
  enCero: number
  valor: number | null
}

export interface AnalisisMb52 {
  totalMateriales: number
  conStock: number
  enCero: number
  negativos: number
  valorTotal: number | null
  moneda: string | null
  /** Cuántos materiales (de mayor a menor valor) suman el 80 % del valor. null si no hay valor. */
  materialesAl80: number | null
  porTipo: TipoStock[]
  zrep: { total: number; enCero: number }
  noUsar: { total: number; conStock: number }
  /** Materiales con stock y valor 0. null si no hay valor. */
  conStockValorCero: number | null
  /** Ordenada por valor de mayor a menor (o por cantidad si no hay valor). */
  materiales: MaterialStock[]
  filasExcluidas: number
  celdasInvalidas: number
  avisos: string[]
}

export type ResultadoMb52 = { ok: true; analisis: AnalisisMb52 } | { ok: false; faltan: string[] }

interface Acumulado {
  material: string
  descripcion: string
  tipo: string
  unidad: string
  cantidad: number
  valor: number
}

/** Posición de la primera variante que calza con un encabezado normalizado; -1 si no hay. */
export function indice(columnas: readonly string[], variantes: readonly string[]): number {
  const normalizadas = columnas.map(normaliza)
  for (const v of variantes) {
    const i = normalizadas.indexOf(v)
    if (i !== -1) return i
  }
  return -1
}

export function celda(fila: readonly string[], i: number): string {
  return i === -1 ? '' : (fila[i] ?? '').trim()
}

/** Vacía → 0 (sin aviso). Número con punto decimal → su valor. Cualquier otra cosa → inválida. */
export function leeNumero(texto: string): { ok: true; n: number } | { ok: false } {
  if (texto === '') return { ok: true, n: 0 }
  if (!NUMERO.test(texto)) return { ok: false }
  return { ok: true, n: Number(texto) }
}

export function redondea2(n: number): number {
  return Math.round(n * 100) / 100
}

export function analizaMb52(columnas: readonly string[], filas: readonly string[][]): ResultadoMb52 {
  const faltan = REQUERIDAS.filter((r) => indice(columnas, VARIANTES[r.clave]) === -1).map((r) => r.nombre)
  if (faltan.length > 0) return { ok: false, faltan }

  const iMaterial = indice(columnas, VARIANTES.material)
  const iDescripcion = indice(columnas, VARIANTES.descripcion)
  const iTipo = indice(columnas, VARIANTES.tipo)
  const iUnidad = indice(columnas, VARIANTES.unidad)
  const iLibre = indice(columnas, VARIANTES.libre)
  const iValor = indice(columnas, VARIANTES.valor)
  const iMoneda = indice(columnas, VARIANTES.moneda)
  const sinValor = iValor === -1

  const monedas = new Set<string>()
  const porMaterial = new Map<string, Acumulado>()
  let filasExcluidas = 0
  let celdasInvalidas = 0

  for (const fila of filas) {
    const material = celda(fila, iMaterial)
    if (material === '') {
      filasExcluidas++
      continue
    }
    const cantidad = leeNumero(celda(fila, iLibre))
    const valor = sinValor ? { ok: true as const, n: 0 } : leeNumero(celda(fila, iValor))
    if (!cantidad.ok) celdasInvalidas++
    if (!valor.ok) celdasInvalidas++
    const moneda = celda(fila, iMoneda)
    if (moneda !== '') monedas.add(moneda)

    const acum = porMaterial.get(material) ?? {
      material,
      descripcion: '',
      tipo: '',
      unidad: '',
      cantidad: 0,
      valor: 0,
    }
    if (acum.descripcion === '') acum.descripcion = celda(fila, iDescripcion)
    if (acum.tipo === '') acum.tipo = celda(fila, iTipo)
    if (acum.unidad === '') acum.unidad = celda(fila, iUnidad)
    if (cantidad.ok) acum.cantidad += cantidad.n
    if (valor.ok) acum.valor += valor.n
    porMaterial.set(material, acum)
  }

  const valorValido = !sinValor && monedas.size <= 1
  const moneda = monedas.size === 1 ? ([...monedas][0] ?? null) : null

  const materiales: MaterialStock[] = [...porMaterial.values()].map((a) => ({
    material: a.material,
    descripcion: a.descripcion,
    tipo: a.tipo || SIN_TIPO,
    unidad: a.unidad,
    cantidad: a.cantidad,
    valor: valorValido ? redondea2(a.valor) : null,
    noUsar: normaliza(a.descripcion).includes('no usar'),
  }))

  materiales.sort((a, b) => {
    const principal = valorValido ? (b.valor ?? 0) - (a.valor ?? 0) : b.cantidad - a.cantidad
    return principal !== 0 ? principal : a.material.localeCompare(b.material)
  })

  const valorTotal = valorValido ? redondea2(materiales.reduce((s, m) => s + (m.valor ?? 0), 0)) : null

  let materialesAl80: number | null = null
  if (valorTotal !== null) {
    if (valorTotal <= 0) {
      materialesAl80 = 0
    } else {
      const meta = valorTotal * UMBRAL_VALOR
      let acumulado = 0
      let n = 0
      for (const m of materiales) {
        if (acumulado >= meta - 1e-6) break
        if ((m.valor ?? 0) <= 0) break
        acumulado += m.valor ?? 0
        n++
      }
      materialesAl80 = n
    }
  }

  const tiposMapa = new Map<string, TipoStock>()
  for (const m of materiales) {
    const t = tiposMapa.get(m.tipo) ?? { tipo: m.tipo, n: 0, enCero: 0, valor: valorValido ? 0 : null }
    t.n++
    if (m.cantidad === 0) t.enCero++
    t.valor = valorValido && t.valor !== null ? redondea2(t.valor + (m.valor ?? 0)) : null
    tiposMapa.set(m.tipo, t)
  }
  const porTipo = [...tiposMapa.values()].sort((a, b) =>
    valorValido ? (b.valor ?? 0) - (a.valor ?? 0) || a.tipo.localeCompare(b.tipo) : b.n - a.n || a.tipo.localeCompare(b.tipo),
  )

  const zrepMateriales = materiales.filter((m) => m.tipo === 'ZREP')
  const noUsarMateriales = materiales.filter((m) => m.noUsar)

  const avisos: string[] = []
  if (sinValor) avisos.push('No hay columna «Valor libre util.»: el análisis no muestra valores.')
  if (!sinValor && monedas.size > 1) {
    avisos.push(`El archivo trae ${monedas.size} monedas (${[...monedas].join(', ')}): no se suman valores.`)
  }
  if (!sinValor && iMoneda === -1) avisos.push('No hay columna «Moneda»: el valor no lleva moneda.')
  if (celdasInvalidas > 0) {
    avisos.push(
      celdasInvalidas === 1
        ? '1 celda no es número y no se contó.'
        : `${celdasInvalidas.toLocaleString('es-CL')} celdas no son números y no se contaron.`,
    )
  }
  if (filasExcluidas > 0) {
    avisos.push(`Se excluyeron ${filasExcluidas.toLocaleString('es-CL')} filas de totales (sin material).`)
  }

  return {
    ok: true,
    analisis: {
      totalMateriales: materiales.length,
      conStock: materiales.filter((m) => m.cantidad > 0).length,
      enCero: materiales.filter((m) => m.cantidad === 0).length,
      negativos: materiales.filter((m) => m.cantidad < 0).length,
      valorTotal,
      moneda,
      materialesAl80,
      porTipo,
      zrep: { total: zrepMateriales.length, enCero: zrepMateriales.filter((m) => m.cantidad === 0).length },
      noUsar: { total: noUsarMateriales.length, conStock: noUsarMateriales.filter((m) => m.cantidad > 0).length },
      conStockValorCero: valorValido ? materiales.filter((m) => m.cantidad > 0 && m.valor === 0).length : null,
      materiales,
      filasExcluidas,
      celdasInvalidas,
      avisos,
    },
  }
}
