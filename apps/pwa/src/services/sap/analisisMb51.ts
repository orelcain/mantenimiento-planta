/**
 * Análisis PURO del reporte MB51 (movimientos de material). Sin Firestore ni React.
 *
 * Reglas:
 * - Filas sin Material son totales del Excel: se excluyen y se cuentan.
 * - Consumo = clases 201/202/261/262/Z01/Z02 con el signo invertido (la salida viene negativa y su devolución
 *   positiva, así el neto se resta solo). Compras = 101/102/122. Las 3xx son traspasos: ni consumo ni compra.
 * - El mes y los días con salida salen de «Fecha contabiliz.» (la fecha de documento puede ser de otro año).
 * - Más de una moneda o sin columna de importe: valores null, nunca 0.
 * - El archivo trae «Nombre del usuario»: no se lee.
 * - «Hora de entrada» y «Fecha de entrada» (opcionales): cuándo se registró el movimiento en SAP. Sirven para saber
 *   en qué turno se cargó; puede ser después del cambio real.
 */
import { celda, indice, leeNumero, redondea2 } from './analisisMb52'

const CONSUMO = new Set(['201', '202', '261', '262', 'Z01', 'Z02'])
const COMPRA = new Set(['101', '102', '122'])
const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/

/**
 * «AAAA-MM-DD HH:MM» de cuándo se registró en SAP. La fecha es la de entrada si viene (si no, la contable) y la hora
 * acepta «14:32», «14:32:10», «143210» o «2:32:10 p. m.». null sin hora válida.
 */
export function registroDe(fechaContable: string, fechaEntrada: string, hora: string): string | null {
  const t = hora.trim().toLowerCase()
  let h: number
  let m: number
  const conPuntos = t.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap])?\.?\s*m?\.?$/)
  const seguido = t.match(/^(\d{2})(\d{2})(\d{2})?$/)
  if (conPuntos) {
    h = Number(conPuntos[1])
    m = Number(conPuntos[2])
    const ampm = conPuntos[3]
    if (ampm === 'p' && h < 12) h += 12
    if (ampm === 'a' && h === 12) h = 0
  } else if (seguido) {
    h = Number(seguido[1])
    m = Number(seguido[2])
  } else {
    return null
  }
  if (h > 23 || m > 59) return null
  const fecha = FECHA_ISO.test(fechaEntrada.trim()) ? fechaEntrada.trim() : fechaContable
  return `${fecha} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const VARIANTES = {
  material: ['material'],
  clase: ['clase de movimiento', 'clase mov.', 'cmv'],
  fecha: ['fecha contabiliz.', 'fecha contabilizacion', 'fecha de contabilizacion'],
  cantidad: ['cantidad'],
  descripcion: ['descripcion material', 'descripcion del material', 'descripcion'],
  unidad: ['unidad medida base', 'unidad de medida base', 'um base'],
  importe: ['impte.mon.local', 'importe mon.local', 'importe en moneda local'],
  moneda: ['moneda'],
  orden: ['orden'],
  hora: ['hora de entrada', 'hora entrada', 'hora de registro', 'hora registro', 'hora'],
  centroCoste: ['centro de coste', 'ce.coste', 'centro coste'],
  fechaEntrada: ['fecha de entrada', 'fecha entrada', 'fe.entrada', 'fecha de registro'],
} as const

const REQUERIDAS: { clave: keyof typeof VARIANTES; nombre: string }[] = [
  { clave: 'material', nombre: 'Material' },
  { clave: 'clase', nombre: 'Clase de movimiento' },
  { clave: 'fecha', nombre: 'Fecha contabiliz.' },
  { clave: 'cantidad', nombre: 'Cantidad' },
]

export interface ConsumoMaterial {
  material: string
  descripcion: string
  unidad: string
  /** Consumo neto en unidades: salidas menos devoluciones. */
  cantidad: number
  valor: number | null
  /** Parte del valor cargada a órdenes. null sin valor o sin columna Orden. */
  valorOrdenes: number | null
  /** Días distintos con al menos una salida. */
  diasConSalida: number
  ultimaSalida: string | null
}

export interface ConsumoMes {
  /** AAAA-MM */
  mes: string
  valor: number | null
  valorOrdenes: number | null
}

/** Un movimiento de bodega tal como viene: cantidad con signo de SAP (entrada +, salida −). */
export interface MovimientoMaterial {
  fecha: string
  cantidad: number
  /** Clase de movimiento (101, 261, 262, 311…). */
  clase: string
  orden: string
  /** Cuándo se registró en SAP, «AAAA-MM-DD HH:MM» (hora de entrada). null si el archivo no trae la hora. */
  registro?: string | null
  /** Centro de coste (salidas sin orden); '' sin columna. */
  centroCoste?: string
}

/** Consumo neto de un material en una orden, en un mes. */
export interface ConsumoOrden {
  orden: string
  /** AAAA-MM de «Fecha contabiliz.»; null si la fila no trae fecha válida. */
  mes: string | null
  /** Última fecha contable del material en la orden ese mes. */
  ultima: string | null
  material: string
  descripcion: string
  unidad: string
  cantidad: number
  valor: number
}

export interface AnalisisMb51 {
  movimientos: number
  /** Primera y última fecha contable del archivo. */
  desde: string | null
  hasta: string | null
  moneda: string | null
  consumo: number | null
  consumoOrdenes: number | null
  compras: number | null
  porMes: ConsumoMes[]
  /** Materiales con salidas o devoluciones de consumo, de mayor a menor valor neto. */
  materiales: ConsumoMaterial[]
  /** Consumo cargado a órdenes, una entrada por orden, material y mes. Sus valores solo valen si `consumoOrdenes` no es null. */
  porOrden: ConsumoOrden[]
  /** Todo material con algún movimiento, de cualquier clase. */
  conMovimiento: ReadonlySet<string>
  /** Movimientos con fecha y cantidad válidas, de cualquier clase, por material y en orden de fecha. */
  movimientosPorMaterial: ReadonlyMap<string, MovimientoMaterial[]>
  /** El archivo trae «Hora de entrada»: los movimientos dicen cuándo se registraron. */
  traeHora?: boolean
  filasExcluidas: number
  celdasInvalidas: number
  avisos: string[]
}

export type ResultadoMb51 = { ok: true; analisis: AnalisisMb51 } | { ok: false; faltan: string[] }

interface Acumulado {
  descripcion: string
  unidad: string
  cantidad: number
  valor: number
  valorOrdenes: number
  dias: Set<string>
}

const miles = (n: number) => n.toLocaleString('es-CL')

/** Todos los meses entre dos AAAA-MM, incluidos los extremos: un mes sin consumo se ve como 0, no desaparece. */
function mesesEntre(desde: string, hasta: string): string[] {
  const meses: string[] = []
  let anio = Number(desde.slice(0, 4))
  let mes = Number(desde.slice(5, 7))
  for (;;) {
    const clave = `${anio}-${String(mes).padStart(2, '0')}`
    if (clave > hasta.slice(0, 7)) return meses
    meses.push(clave)
    mes++
    if (mes > 12) {
      mes = 1
      anio++
    }
  }
}

export function analizaMb51(columnas: readonly string[], filas: readonly string[][]): ResultadoMb51 {
  const faltan = REQUERIDAS.filter((r) => indice(columnas, VARIANTES[r.clave]) === -1).map((r) => r.nombre)
  if (faltan.length > 0) return { ok: false, faltan }

  const iMaterial = indice(columnas, VARIANTES.material)
  const iClase = indice(columnas, VARIANTES.clase)
  const iFecha = indice(columnas, VARIANTES.fecha)
  const iCantidad = indice(columnas, VARIANTES.cantidad)
  const iDescripcion = indice(columnas, VARIANTES.descripcion)
  const iUnidad = indice(columnas, VARIANTES.unidad)
  const iImporte = indice(columnas, VARIANTES.importe)
  const iMoneda = indice(columnas, VARIANTES.moneda)
  const iOrden = indice(columnas, VARIANTES.orden)
  const iHora = indice(columnas, VARIANTES.hora)
  const iCentroCoste = indice(columnas, VARIANTES.centroCoste)
  const iFechaEntrada = indice(columnas, VARIANTES.fechaEntrada)

  const monedas = new Set<string>()
  const conMovimiento = new Set<string>()
  const porMaterial = new Map<string, Acumulado>()
  const meses = new Map<string, { valor: number; valorOrdenes: number }>()
  const porOrden = new Map<string, ConsumoOrden>()
  const otrasClases = new Set<string>()
  const movs = new Map<string, MovimientoMaterial[]>()
  let desde: string | null = null
  let hasta: string | null = null
  let movimientos = 0
  let filasExcluidas = 0
  let celdasInvalidas = 0
  let fechasInvalidas = 0
  let consumo = 0
  let consumoOrdenes = 0
  let compras = 0

  for (const fila of filas) {
    const material = celda(fila, iMaterial)
    if (material === '') {
      filasExcluidas++
      continue
    }
    movimientos++
    conMovimiento.add(material)

    const textoFecha = celda(fila, iFecha)
    const fecha = FECHA_ISO.test(textoFecha) ? textoFecha : null
    if (fecha === null) {
      fechasInvalidas++
    } else {
      if (desde === null || fecha < desde) desde = fecha
      if (hasta === null || fecha > hasta) hasta = fecha
    }

    const cantidad = leeNumero(celda(fila, iCantidad))
    const importe = leeNumero(celda(fila, iImporte))
    if (!cantidad.ok) celdasInvalidas++
    if (!importe.ok) celdasInvalidas++
    const moneda = celda(fila, iMoneda)
    if (moneda !== '') monedas.add(moneda)

    const clase = celda(fila, iClase).toUpperCase()
    if (fecha !== null && cantidad.ok) {
      const lista = movs.get(material) ?? []
      lista.push({ fecha, cantidad: cantidad.n, clase, orden: celda(fila, iOrden), registro: registroDe(fecha, celda(fila, iFechaEntrada), celda(fila, iHora)), centroCoste: celda(fila, iCentroCoste) })
      movs.set(material, lista)
    }
    if (COMPRA.has(clase)) {
      if (importe.ok) compras += importe.n
      continue
    }
    if (!CONSUMO.has(clase)) {
      if (!clase.startsWith('3')) otrasClases.add(clase || '(vacía)')
      continue
    }

    const valor = importe.ok ? -importe.n : 0
    const orden = celda(fila, iOrden)
    const valorOrden = orden === '' ? 0 : valor
    consumo += valor
    consumoOrdenes += valorOrden

    const acum = porMaterial.get(material) ?? {
      descripcion: '',
      unidad: '',
      cantidad: 0,
      valor: 0,
      valorOrdenes: 0,
      dias: new Set<string>(),
    }
    if (acum.descripcion === '') acum.descripcion = celda(fila, iDescripcion)
    if (acum.unidad === '') acum.unidad = celda(fila, iUnidad)
    acum.valor += valor
    acum.valorOrdenes += valorOrden
    if (cantidad.ok) {
      acum.cantidad -= cantidad.n
      if (cantidad.n < 0 && fecha !== null) acum.dias.add(fecha)
    }
    porMaterial.set(material, acum)

    if (orden !== '') {
      const mes = fecha === null ? null : fecha.slice(0, 7)
      const clave = `${orden}|${material}|${mes ?? ''}`
      const c = porOrden.get(clave) ?? {
        orden, mes, ultima: null as string | null, material, descripcion: celda(fila, iDescripcion), unidad: celda(fila, iUnidad), cantidad: 0, valor: 0,
      }
      c.valor += valor
      if (fecha !== null && (c.ultima === null || fecha > c.ultima)) c.ultima = fecha
      if (cantidad.ok) c.cantidad -= cantidad.n
      porOrden.set(clave, c)
    }

    if (fecha !== null) {
      const mes = meses.get(fecha.slice(0, 7)) ?? { valor: 0, valorOrdenes: 0 }
      mes.valor += valor
      mes.valorOrdenes += valorOrden
      meses.set(fecha.slice(0, 7), mes)
    }
  }

  const hayValor = iImporte !== -1 && monedas.size <= 1
  const hayOrdenes = hayValor && iOrden !== -1
  const enValor = (n: number) => (hayValor ? redondea2(n) : null)
  const enOrdenes = (n: number) => (hayOrdenes ? redondea2(n) : null)

  const materiales: ConsumoMaterial[] = [...porMaterial].map(([material, a]) => ({
    material,
    descripcion: a.descripcion,
    unidad: a.unidad,
    // Evita restos binarios: 0,3 - 0,1 - 0,2 debe dar 0 y no contar como consumo.
    cantidad: Math.round(a.cantidad * 1e6) / 1e6,
    valor: enValor(a.valor),
    valorOrdenes: enOrdenes(a.valorOrdenes),
    diasConSalida: a.dias.size,
    ultimaSalida: [...a.dias].sort().pop() ?? null,
  }))
  materiales.sort((a, b) => {
    const principal = hayValor ? (b.valor ?? 0) - (a.valor ?? 0) : b.cantidad - a.cantidad
    return principal !== 0 ? principal : a.material.localeCompare(b.material)
  })

  const porMes: ConsumoMes[] =
    desde === null || hasta === null
      ? []
      : mesesEntre(desde, hasta).map((mes) => {
          const m = meses.get(mes) ?? { valor: 0, valorOrdenes: 0 }
          return { mes, valor: enValor(m.valor), valorOrdenes: enOrdenes(m.valorOrdenes) }
        })

  const avisos: string[] = []
  if (iImporte === -1) avisos.push('No hay columna «Impte.mon.local»: el análisis no muestra valores.')
  if (iImporte !== -1 && monedas.size > 1) {
    avisos.push(`El archivo trae ${monedas.size} monedas (${[...monedas].join(', ')}): no se suman valores.`)
  }
  if (iImporte !== -1 && monedas.size === 0) avisos.push('El archivo no indica la moneda: el valor va sin ella.')
  if (iOrden === -1) avisos.push('No hay columna «Orden»: no se sabe qué consumo fue a órdenes.')
  if (celdasInvalidas > 0) {
    avisos.push(
      celdasInvalidas === 1
        ? '1 celda no es número y no se contó.'
        : `${miles(celdasInvalidas)} celdas no son números y no se contaron.`,
    )
  }
  if (fechasInvalidas > 0) avisos.push(`Filas sin fecha contable válida: ${miles(fechasInvalidas)}. No salen en el gráfico por mes.`)
  if (otrasClases.size > 0) {
    avisos.push(`Clases de movimiento que no se cuentan como consumo ni compra: ${[...otrasClases].sort().join(', ')}.`)
  }

  return {
    ok: true,
    analisis: {
      movimientos,
      desde,
      hasta,
      moneda: monedas.size === 1 ? ([...monedas][0] ?? null) : null,
      consumo: enValor(consumo),
      consumoOrdenes: enOrdenes(consumoOrdenes),
      compras: enValor(compras),
      porMes,
      materiales,
      porOrden: [...porOrden.values()],
      conMovimiento,
      traeHora: iHora !== -1,
      movimientosPorMaterial: new Map([...movs].map(([m, l]) => [m, l.sort((x, y) => x.fecha.localeCompare(y.fecha))])),
      filasExcluidas,
      celdasInvalidas,
      avisos,
    },
  }
}
