import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import {
  MAX_BYTES_ARCHIVO,
  MAX_BYTES_PARTE,
  MAX_PARTES,
  detectaReporte,
  diasEntre,
  estadoReporte,
  fechaLocalIso,
  huella,
  leeLibroSap,
  normaliza,
  parteFilas,
  resumenVigencia,
  validaDatosAl,
  type CargaSap,
} from './sapCarga'

/** Buffer de un libro en memoria. */
function xlsxBuf(aoa: unknown[][], nombreHoja = 'Hoja1', extra?: (ws: XLSX.WorkSheet) => void): ArrayBuffer {
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  extra?.(ws)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, nombreHoja)
  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
}

const enc = new TextEncoder()
/** Texto tabulado en UTF-16LE con BOM, como lo deja SAP en algunas exportaciones. */
function utf16Bom(texto: string): ArrayBuffer {
  const body = new Uint8Array(texto.length * 2)
  for (let i = 0; i < texto.length; i++) {
    const c = texto.charCodeAt(i)
    body[i * 2] = c & 0xff
    body[i * 2 + 1] = c >> 8
  }
  const out = new Uint8Array(body.length + 2)
  out[0] = 0xff
  out[1] = 0xfe
  out.set(body, 2)
  return out.buffer
}
function bytes(texto: string): ArrayBuffer {
  return enc.encode(texto).buffer as ArrayBuffer
}

describe('leeLibroSap · encabezado y limpieza', () => {
  it('encuentra los encabezados en la fila 4, descarta filas vacías y completa el ancho', async () => {
    const buf = xlsxBuf([
      ['Reporte de prueba'],
      [],
      ['Centro de planta'],
      ['Material', 'Texto', 'Libre utilización'],
      ['100001', 'Rodamiento 6205', 12],
      [],
      ['100002', 'Correa', 3],
    ])
    const libro = await leeLibroSap(buf, 'mb52.xlsx')
    expect(libro.columnas).toEqual(['Material', 'Texto', 'Libre utilización'])
    expect(libro.filas).toEqual([
      ['100001', 'Rodamiento 6205', '12'],
      ['100002', 'Correa', '3'],
    ])
  })

  it('toma la hoja con más filas', async () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['A'], ['1']]), 'Corta')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Material', 'Almacén'], ['1', 'X'], ['2', 'Y'], ['3', 'Z']]), 'Larga')
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer
    const libro = await leeLibroSap(buf, 'dos-hojas.xlsx')
    expect(libro.hoja).toBe('Larga')
    expect(libro.filas).toHaveLength(3)
  })

  it('encabezados repetidos llevan sufijo y los vacíos se llaman «Columna N»', async () => {
    const buf = xlsxBuf([
      ['Material', 'Material', '', 'Texto'],
      ['1', '2', '3', 'a'],
    ])
    const libro = await leeLibroSap(buf, 'x.xlsx')
    expect(libro.columnas).toEqual(['Material', 'Material (2)', 'Columna 3', 'Texto'])
  })

  it('códigos con ceros a la izquierda guardados como texto se conservan tal cual', async () => {
    const buf = xlsxBuf([
      ['Material', 'Cantidad'],
      ['000123', 5],
      ['000045', 7],
    ])
    const libro = await leeLibroSap(buf, 'ceros.xlsx')
    expect(libro.filas[0]?.[0]).toBe('000123')
    expect(libro.filas[1]?.[0]).toBe('000045')
  })

  it('números sin separador de miles y con punto decimal', async () => {
    const buf = xlsxBuf([
      ['Material', 'Valor'],
      ['1', 1234567.5],
      ['2', 0.25],
    ])
    const libro = await leeLibroSap(buf, 'numeros.xlsx')
    expect(libro.filas[0]?.[1]).toBe('1234567.5')
    expect(libro.filas[1]?.[1]).toBe('0.25')
  })

  it('fechas como YYYY-MM-DD: una fecha de Excel no se corre de día en ninguna zona horaria', async () => {
    // 15-03-2026 como serial de Excel, con formato de fecha (sin pasar por new Date).
    const serial = (Date.UTC(2026, 2, 15) - Date.UTC(1899, 11, 30)) / 86_400_000
    const buf = xlsxBuf([
      ['Material', 'Fecha'],
      ['1', serial],
    ], 'Hoja1', (ws) => {
      ws['B2'] = { t: 'n', v: serial, z: 'dd.mm.yyyy' }
    })
    const libro = await leeLibroSap(buf, 'fechas.xlsx')
    expect(libro.filas[0]?.[1]).toBe('2026-03-15')
  })

  it('texto tabulado UTF-16 con BOM: encabezados, ceros a la izquierda y tildes', async () => {
    const texto = 'Material\tAlmacén\tLibre utilización\r\n000123\tPL01\t12\r\n000045\tPL02\t7\r\n'
    const libro = await leeLibroSap(utf16Bom(texto), 'mb52.xls')
    expect(libro.columnas).toEqual(['Material', 'Almacén', 'Libre utilización'])
    expect(libro.filas).toEqual([
      ['000123', 'PL01', '12'],
      ['000045', 'PL02', '7'],
    ])
  })

  it('texto tabulado en windows-1252 (latin1): «Almacén» con la é de un byte', async () => {
    const texto = 'Material\tAlmacén\n000123\tPL01\n'
    const b = new Uint8Array(texto.length)
    for (let i = 0; i < texto.length; i++) b[i] = texto.charCodeAt(i) // é = 0xE9, un byte en latin1
    const libro = await leeLibroSap(b.buffer as ArrayBuffer, 'latin1.xls')
    expect(libro.columnas).toEqual(['Material', 'Almacén'])
    expect(libro.filas[0]).toEqual(['000123', 'PL01'])
  })

  it('texto tabulado UTF-8 sin BOM', async () => {
    const libro = await leeLibroSap(bytes('Material\tAlmacén\n1\tPL01\n2\tPL02\n'), 'u8.xls')
    expect(libro.columnas).toEqual(['Material', 'Almacén'])
    expect(libro.filas).toHaveLength(2)
  })

  it('tope de tamaño: más de 15 MB se rechaza con el mensaje para acotar en SAP', async () => {
    const grande = new ArrayBuffer(MAX_BYTES_ARCHIVO + 1)
    await expect(leeLibroSap(grande, 'grande.xlsx')).rejects.toThrow(/15 MB/)
  })

  it('archivo sin filas de datos: error claro', async () => {
    await expect(leeLibroSap(xlsxBuf([['Material', 'Almacén']]), 'vacio.xlsx')).rejects.toThrow(/no tiene filas/)
  })
})

describe('detectaReporte', () => {
  it('reconoce MB52 por Material + Libre utilización + Almacén, sin tildes ni mayúsculas', () => {
    expect(detectaReporte(['Material', 'Centro', 'Almacén', 'LIBRE UTILIZACION'])).toBe('MB52')
    expect(detectaReporte(['material', 'almacen', 'Libre util.'])).toBe('MB52')
  })
  it('reconoce MB51 por Clase de movimiento + Doc.material', () => {
    expect(detectaReporte(['Material', 'Clase de movimiento', 'Doc.material'])).toBe('MB51')
    expect(detectaReporte(['Material', 'CMv', 'Documento material'])).toBe('MB51')
  })
  it('reconoce IW29 y IW39', () => {
    expect(detectaReporte(['Aviso', 'Cl.aviso', 'Descripción'])).toBe('IW29')
    expect(detectaReporte(['Orden', 'Clase de orden', 'Texto breve'])).toBe('IW39')
  })
  it('compara por igualdad: «Doc.material» no cuenta como «Material»', () => {
    expect(detectaReporte(['Doc.material', 'Libre utilización', 'Almacén'])).toBe('otro')
  })
  it('ninguno o dos calzando → otro', () => {
    expect(detectaReporte(['Foo', 'Bar'])).toBe('otro')
    // Encabezados de MB52 y de IW29 a la vez: calzan dos firmas → otro.
    expect(detectaReporte(['Material', 'Almacén', 'Libre utilización', 'Aviso', 'Cl.aviso', 'Descripción'])).toBe('otro')
  })
  it('normaliza quitando tildes y espacios', () => {
    expect(normaliza('  Almacén  ')).toBe('almacen')
  })
})

describe('parteFilas', () => {
  it('reparte en trozos ≤ 600.000 bytes y no pierde filas', () => {
    const texto = 'x'.repeat(2000)
    const filas = Array.from({ length: 1000 }, (_, i) => [String(i), texto])
    const partes = parteFilas(filas)
    expect(partes.length).toBeGreaterThan(1)
    expect(partes.flat()).toEqual(filas)
    for (const p of partes) {
      expect(enc.encode(JSON.stringify(p)).length).toBeLessThanOrEqual(MAX_BYTES_PARTE)
    }
  })
  it('una sola fila que no cabe da error claro', () => {
    expect(() => parteFilas([['x'.repeat(MAX_BYTES_PARTE)]])).toThrow(/demasiado grande/)
  })
  it('más de 30 partes da error que dice qué hacer', () => {
    const texto = 'y'.repeat(100_000)
    const filas = Array.from({ length: 200 }, () => [texto]) // ~20 MB: 200 partes
    expect(() => parteFilas(filas)).toThrow(new RegExp(`máximo ${MAX_PARTES}`))
  })
})

describe('huella', () => {
  it('sha256 hex del contenido (vector conocido «abc»)', async () => {
    const h = await huella(bytes('abc'))
    expect(h).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('vigencia (con datosAl, no con la fecha de subida)', () => {
  const carga = (over: Partial<CargaSap>): CargaSap => ({
    id: 'c',
    reporte: 'MB52',
    archivo: 'mb52.xlsx',
    hoja: 'Hoja1',
    columnas: [],
    totalFilas: 1,
    totalPartes: 1,
    huella: 'h',
    datosAl: '2026-03-10',
    subidaPor: 'u',
    subidaEnMs: 1,
    estado: 'lista',
    ...over,
  })
  const hoy = '2026-03-17'

  it('sin cargas → sin cargar', () => {
    expect(estadoReporte('MB52', [], hoy)).toEqual({ estado: 'sin-cargar', vigente: null, dias: null })
  })
  it('justo en el borde (7 días para MB52) sigue al día; un día más, por actualizar', () => {
    const alBorde = carga({ datosAl: '2026-03-10' }) // 7 días hasta el 17
    expect(estadoReporte('MB52', [alBorde], '2026-03-17')).toMatchObject({ estado: 'al-dia', dias: 7 })
    expect(estadoReporte('MB52', [alBorde], '2026-03-18')).toMatchObject({ estado: 'por-actualizar', dias: 8 })
  })
  it('dos cargas con distinto datosAl: manda la de datosAl mayor, aunque se haya subido antes', () => {
    const vieja = carga({ id: 'a', datosAl: '2026-03-16', subidaEnMs: 100 })
    const nueva = carga({ id: 'b', datosAl: '2026-03-12', subidaEnMs: 999 })
    const r = estadoReporte('MB52', [nueva, vieja], hoy)
    expect(r.vigente?.id).toBe('a')
    expect(r.dias).toBe(1)
  })
  it('empate de datosAl: manda la subida más nueva', () => {
    const a = carga({ id: 'a', datosAl: '2026-03-16', subidaEnMs: 100 })
    const b = carga({ id: 'b', datosAl: '2026-03-16', subidaEnMs: 200 })
    expect(estadoReporte('MB52', [a, b], hoy).vigente?.id).toBe('b')
  })
  it('las cargas en subiendo no cuentan como vigentes', () => {
    expect(estadoReporte('MB52', [carga({ estado: 'subiendo' })], hoy).estado).toBe('sin-cargar')
  })
  it('OTRO no tiene vigencia: guardado', () => {
    expect(estadoReporte('OTRO', [carga({ reporte: 'OTRO', datosAl: '2020-01-01' })], hoy).estado).toBe('guardado')
  })
  it('resumen cuenta los 5 reportes con vigencia (sin Otro)', () => {
    const cargas = [carga({ reporte: 'MB52', datosAl: '2026-03-16' }), carga({ id: 'x', reporte: 'MB51', datosAl: '2026-01-01' })]
    expect(resumenVigencia(cargas, hoy)).toEqual({ alDia: 1, porActualizar: 1, sinCargar: 3 })
  })
})

describe('fecha local y datosAl', () => {
  it('fechaLocalIso usa el calendario local (un día a las 23:30 no pasa al siguiente)', () => {
    expect(fechaLocalIso(new Date(2026, 2, 15, 23, 30))).toBe('2026-03-15')
    expect(fechaLocalIso(new Date(2026, 0, 1, 0, 5))).toBe('2026-01-01')
  })
  it('diasEntre cuenta días completos sin depender de la zona', () => {
    expect(diasEntre('2026-03-10', '2026-03-17')).toBe(7)
    expect(diasEntre('2026-02-27', '2026-03-01')).toBe(2) // 2026 no es bisiesto
  })
  it('validaDatosAl: formato, fecha real y no futura', () => {
    expect(validaDatosAl('2026-03-17', '2026-03-17')).toBeNull()
    expect(validaDatosAl('2026-03-18', '2026-03-17')).toMatch(/futura/)
    expect(validaDatosAl('2026-02-30', '2026-03-17')).toMatch(/no existe/)
    expect(validaDatosAl('17-03-2026', '2026-03-17')).toMatch(/formato/)
  })
})
