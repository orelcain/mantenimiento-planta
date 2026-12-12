/**
 * informeReunionPdf — dibuja en UNA hoja las seis respuestas de `informeReunion`.
 *
 * Es la hoja que se lee en la reunión. El informe de defensa (turnoDefensaPdf)
 * sigue siendo el respaldo con el detalle de ritmo y cotejo; esta hoja va
 * PRIMERO y responde sin abrir lo demás.
 *
 * Una sola página a propósito: cada bloque tiene un tope de filas y lo que no
 * cabe se dice ("y 3 más en la PWA"). Mismo estilo y paleta que el informe de
 * defensa: tinta y grises, color solo donde codifica un estado.
 */

'use strict'

const { wa, hhmm } = require('./turnoDefensaPdf')

const W = 297
const H = 210
const M = 12
const C = {
  tinta: [31, 31, 31],
  gris: [95, 99, 104],
  marco: [227, 227, 227],
  rojo: [179, 38, 30],
  ambar: [138, 90, 0],
  verde: [24, 128, 56],
}
const T = { titulo: 15, cuerpo: 8.5, chico: 7, rotulo: 7 }
const MM_PT = 0.3528
const altoLinea = (pt) => pt * MM_PT * 1.25
/**
 * Última línea útil antes del pie. jsPDF descarta en silencio lo que cae bajo
 * el borde (ver turnoDefensaPdf): acá lo que no cabe se corta a propósito y se
 * avisa con «sigue en la PWA», antes que perder la hoja única.
 */
const Y_TOPE = H - 16
let recortado = false

const pct = (n) => (n == null ? '--' : `${String(n).replace('.', ',')} %`)
const min = (n) => (n == null ? '--' : `${Math.round(n)} min`)

/** Color de una disponibilidad técnica: bajo 90 % rojo, bajo 97 % ámbar. */
const colorDisp = (p) => (p == null ? C.gris : p < 90 ? C.rojo : p < 97 ? C.ambar : C.tinta)

function rotulo(doc, x, y, texto) {
  doc.setFontSize(T.rotulo).setFont('helvetica', 'bold').setTextColor(...C.gris)
  doc.text(wa(texto.toUpperCase()), x, y)
  doc.setDrawColor(...C.marco).setLineWidth(0.2).line(x, y + 1.2, x + 3, y + 1.2)
  return y + 5
}

/** Texto con salto de línea; devuelve la y siguiente. Corta en `maxLineas`. */
function texto(doc, s, x, y, ancho, { tamano = T.cuerpo, color = C.tinta, negrita = false, maxLineas = 3, pie = false } = {}) {
  if (!pie && y > Y_TOPE) { recortado = true; return y }
  doc.setFontSize(tamano).setFont('helvetica', negrita ? 'bold' : 'normal').setTextColor(...color)
  let lineas = doc.splitTextToSize(wa(s), ancho)
  if (lineas.length > maxLineas) {
    lineas = lineas.slice(0, maxLineas)
    lineas[maxLineas - 1] = `${lineas[maxLineas - 1].replace(/.{0,3}$/, '')}...`
  }
  doc.text(lineas, x, y)
  return y + lineas.length * altoLinea(tamano)
}

/** Tabla simple: cols = [{ t, w, alinear }], filas = [[celda | {t, color, negrita}]]. */
function tabla(doc, x, y, cols, filas) {
  doc.setFontSize(T.chico).setFont('helvetica', 'bold').setTextColor(...C.gris)
  let cx = x
  for (const c of cols) {
    doc.text(wa(c.t), c.alinear === 'der' ? cx + c.w - 1 : cx, y, { align: c.alinear === 'der' ? 'right' : 'left' })
    cx += c.w
  }
  const ancho = cols.reduce((a, c) => a + c.w, 0)
  doc.setDrawColor(...C.marco).setLineWidth(0.2).line(x, y + 1.3, x + ancho, y + 1.3)
  y += 5
  for (const f of filas) {
    if (y > Y_TOPE) { recortado = true; break }
    let alto = altoLinea(T.cuerpo)
    cx = x
    f.forEach((celda, i) => {
      const c = cols[i]
      const val = celda && typeof celda === 'object' ? celda : { t: celda }
      doc.setFontSize(T.cuerpo).setFont('helvetica', val.negrita ? 'bold' : 'normal').setTextColor(...(val.color || C.tinta))
      const lineas = doc.splitTextToSize(wa(val.t == null ? '--' : val.t), c.w - 1.5).slice(0, c.maxLineas || 1)
      doc.text(lineas, c.alinear === 'der' ? cx + c.w - 1 : cx, y, { align: c.alinear === 'der' ? 'right' : 'left' })
      alto = Math.max(alto, lineas.length * altoLinea(T.cuerpo))
      cx += c.w
    })
    y += alto + 1
  }
  return y
}

function masEnPwa(doc, x, y, resto) {
  if (resto <= 0) return y
  return texto(doc, `y ${resto} más en la PWA`, x, y, 100, { tamano: T.chico, color: C.gris })
}

// ── Bloques ─────────────────────────────────────────────────────────────────

function bloqueDisponibilidad(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '1 · Disponibilidad por máquina')
  const w = ancho / 6
  const filas = d.maquinas.map((m) => [
    { t: m.maquina, negrita: true },
    { t: pct(m.dispTecnicaPct), color: colorDisp(m.dispTecnicaPct), negrita: true },
    pct(m.dispOperacionalPct),
    String(m.mantencion.n),
    min(m.mantencion.min),
    m.mttrMin == null ? '--' : min(m.mttrMin),
  ])
  y = tabla(doc, x, y, [
    { t: 'Máquina', w }, { t: 'Disp. técnica', w, alinear: 'der' }, { t: 'Disp. operac.', w, alinear: 'der' },
    { t: 'Fallas', w, alinear: 'der' }, { t: 'Min falla', w, alinear: 'der' }, { t: 'MTTR', w, alinear: 'der' },
  ], filas)
  return texto(doc, 'Técnica: producción ÷ (producción + fallas de Mantención). Operacional: producción ÷ turno sin lo planificado.', x, y + 0.5, ancho, { tamano: T.chico, color: C.gris, maxLineas: 2 })
}

function bloqueDetenciones(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '2 · Detenciones del turno')
  const k = d.detenciones
  const fila = (etiqueta, v, color) => {
    doc.setFontSize(T.cuerpo).setFont('helvetica', 'normal').setTextColor(...C.gris).text(wa(etiqueta), x, y)
    doc.setFont('helvetica', 'bold').setTextColor(...(color || C.tinta)).text(wa(`${v.n} · ${min(v.min)}`), x + ancho, y, { align: 'right' })
    y += altoLinea(T.cuerpo) + 0.8
  }
  fila('Imputadas en Shoplogix', k.imputadas)
  fila('   de Mantención', k.mantencion, k.mantencion.min > 0 ? C.rojo : null)
  fila('   externas / operación', k.externo)
  fila('Sin imputar', k.sinImputar, k.sinImputar.min > 0 ? C.ambar : null)
  fila('Micro detenciones', k.micro)
  return texto(doc, k.coberturaPct == null ? 'Sin detenciones no planificadas.' : `${k.coberturaPct} % de lo detenido tiene causa.`, x, y + 0.5, ancho, { tamano: T.chico, color: C.gris })
}

function bloqueQuePaso(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '3 · Qué pasó')
  if (!d.fallas.length) return texto(doc, 'Sin fallas de Mantención en el turno.', x, y, ancho)
  const tope = 5
  const filas = d.fallas.slice(0, tope).map((f) => [
    f.maquina,
    `${hhmm(f.desdeMs)}-${hhmm(f.hastaMs)}`,
    { t: f.causa, negrita: true },
    min(f.min),
    f.quePaso.length
      ? { t: f.quePaso.map((q) => q.texto + (q.tecnico ? ` (${q.tecnico})` : '')).join(' / ') }
      : { t: 'Sin registro en Bitácora', color: C.ambar },
  ])
  y = tabla(doc, x, y, [
    { t: 'Máquina', w: 18 }, { t: 'Hora', w: 22 }, { t: 'Causa', w: 34, maxLineas: 2 }, { t: 'Min', w: 14, alinear: 'der' },
    { t: 'Qué pasó (Bitácora)', w: ancho - 88, maxLineas: 2 },
  ], filas)
  return masEnPwa(doc, x, y, d.fallas.length - tope)
}

function bloqueRepuestos(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '4 · Repuestos usados')
  if (!d.repuestos.length) return texto(doc, 'Ningún repuesto registrado en la Bitácora del turno.', x, y, ancho, { color: C.gris })
  const tope = 5
  for (const r of d.repuestos.slice(0, tope)) {
    y = texto(doc, `${r.cantidad} × ${r.nombre || 'sin nombre'} · SAP ${r.codigoSAP}${r.equipos.length ? ` · ${r.equipos.join(', ')}` : ''}`, x, y, ancho, { maxLineas: 1 })
  }
  return masEnPwa(doc, x, y, d.repuestos.length - tope)
}

function bloqueRecurrencia(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '5 · ¿Se repite? (Jack-Knife, 30 días)')
  const rec = d.recurrencia
  if (!rec.disponible) return texto(doc, 'Sin historial del Jack-Knife.', x, y, ancho, { color: C.gris })
  if (!rec.causas.length) return texto(doc, 'Sin fallas de Mantención para revisar.', x, y, ancho, { color: C.gris })
  const color = (c) => (c.cambio === 'empeoro' || c.cambio === 'nueva' ? C.rojo : c.cambio === 'mejoro' ? C.verde : C.tinta)
  const tope = 4
  for (const c of rec.causas.slice(0, tope)) {
    y = texto(doc, c.frase, x, y, ancho, { color: color(c), maxLineas: 2 }) + 0.6
  }
  return masEnPwa(doc, x, y, rec.causas.length - tope)
}

function bloqueAcciones(doc, d, x, y, ancho) {
  y = rotulo(doc, x, y, '6 · Qué se hace para que no vuelva a pasar')
  const filas = d.acciones.porCausa
  if (!filas.length && !d.acciones.pendientesTurno.length) return texto(doc, 'Nada que atacar en este turno.', x, y, ancho, { color: C.gris })
  const tope = 4
  for (const c of filas.slice(0, tope)) {
    y = texto(doc, `${c.causa} (${c.maquinas.join(', ')})`, x, y, ancho, { negrita: true, maxLineas: 1 })
    if (c.registradas.length) {
      for (const a of c.registradas.slice(0, 2)) {
        const quien = [a.responsable, a.estado === 'hecha' ? `hecha ${a.hechaEn || ''}`.trim() : a.fechaLimite ? `plazo ${a.fechaLimite}` : 'sin plazo'].filter(Boolean).join(' · ')
        y = texto(doc, `- ${a.texto} (${quien})`, x + 2, y, ancho - 2, { color: a.vencida ? C.rojo : C.tinta, maxLineas: 2 })
      }
    } else if (c.sugerida) {
      y = texto(doc, `- Sin acción registrada. Sugerida: ${c.sugerida}`, x + 2, y, ancho - 2, { color: C.ambar, maxLineas: 2 })
    } else {
      y = texto(doc, '- Sin acción registrada.', x + 2, y, ancho - 2, { color: C.gris })
    }
    y += 0.6
  }
  y = masEnPwa(doc, x, y, filas.length - tope)
  if (d.acciones.pendientesTurno.length) {
    y = texto(doc, `Queda pendiente para el próximo turno: ${d.acciones.pendientesTurno.map((p) => `${p.equipo}: ${p.texto}`).join(' / ')}`, x, y + 0.6, ancho, { maxLineas: 3 })
  }
  return y
}

/**
 * @param {object} d  salida de `construirInformeReunion`
 * @returns {Buffer}
 */
function generarInformeReunion(d) {
  // eslint-disable-next-line global-require
  const { jsPDF } = require('jspdf')
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  recortado = false
  doc.setProperties({ title: `Respuestas del turno - ${d.meta.areaLabel} - ${d.meta.fechaLabel}`, creator: 'PWA Mantención' })

  doc.setFontSize(T.rotulo).setFont('helvetica', 'bold').setTextColor(...C.gris)
  doc.text(wa('RESPUESTAS DEL TURNO'), M, M)
  doc.setFontSize(T.titulo).setFont('helvetica', 'bold').setTextColor(...C.tinta)
  doc.text(wa(`${d.meta.areaLabel} · ${d.meta.turnoLabel} · ${d.meta.fechaLabel}`), M, M + 7)

  const col = (W - M * 2 - 8) / 2
  const xIzq = M
  const xDer = M + col + 8
  let yIzq = M + 16
  let yDer = M + 16

  yIzq = bloqueDisponibilidad(doc, d, xIzq, yIzq, col) + 5
  yDer = bloqueDetenciones(doc, d, xDer, yDer, col) + 5
  let y = Math.max(yIzq, yDer)
  y = bloqueQuePaso(doc, d, M, y, W - M * 2) + 5

  yIzq = bloqueRecurrencia(doc, d, xIzq, y, col) + 4
  yIzq = bloqueRepuestos(doc, d, xIzq, yIzq, col)
  yDer = bloqueAcciones(doc, d, xDer, y, col)

  const pie = [
    recortado ? 'No cupo todo en la hoja: el detalle sigue en la PWA.' : '',
    d.faltantes.length ? `Falta registrar: ${d.faltantes.join(' ')}` : '',
  ].filter(Boolean).join(' ')
  if (pie) texto(doc, pie, M, H - 11, W - M * 2, { tamano: T.chico, color: C.gris, maxLineas: 2, pie: true })
  return Buffer.from(doc.output('arraybuffer'))
}

module.exports = { generarInformeReunion }
