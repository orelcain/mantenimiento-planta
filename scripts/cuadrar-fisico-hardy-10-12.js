#!/usr/bin/env node
/**
 * cuadrar-fisico-hardy-10-12 — deja el stock de `bodega` igual al inventario FÍSICO de bodega
 * (ZREP_Corregido.xlsx, columna «Stock Corregido», centro AI04 / almacén M001, enviado por
 * bodega el 10-12-2026). Mismo método que cuadrar-sap-29-09.js, pero SOLO stock:
 * no renombra fichas, no cambia códigos de fabricante ni equipos.
 *
 *  - SAP con ficha en `repuestos`: bodega/{sap}.stockActual = físico + movimiento 'ajuste' trazable.
 *    Si el físico es 0, el stock queda en 0 (también con movimiento).
 *  - Si no existe bodega/{sap} y el físico es > 0, se crea el doc de bodega.
 *  - SAP SIN ficha en `repuestos`: no se toca, salvo con --crear-fichas (crea ficha id = SAP, solo si
 *    el físico es > 0). La ficha toma del TSV su clase, grupo/tipo (subFamilia) y precio. Si el TSV trae
 *    `equipo` (p. ej. KNURO, GARIBALDI), se busca ese equipo en `hierarchy` por nombre o código y se
 *    enlaza solo si hay UN candidato claro (el de menor nivel); si no, la ficha queda sin equipo y el
 *    caso sale en el plan. Para forzar o corregir: --mapa-equipos mapa.json  { "KNURO": "<idNodo>", "SEW": null }.
 *  - Stock físico NEGATIVO en la planilla: no se carga; queda en el plan para revisar con bodega.
 *  - SAP con ficha que NO aparece en la planilla: no se toca.
 *
 *   node scripts/cuadrar-fisico-hardy-10-12.js <stock_fisico_hardy_2026-12-10.tsv>                 ← DRY-RUN
 *   node scripts/cuadrar-fisico-hardy-10-12.js <tsv> --write                                       ← aplica
 *   node scripts/cuadrar-fisico-hardy-10-12.js <tsv> --write --crear-fichas                        ← aplica + fichas nuevas
 *
 * ANTES de --write: node scripts/firestore-snapshot.js --dump bodega   (y --dump repuestos si usas --crear-fichas)
 *
 * TSV (UTF-8, con encabezado): sap | nombre | stock_fisico | um | stock_sap | clasificacion
 *   [ | grupo | tipo | equipo | clase | precio ]   ← columnas opcionales, solo se usan al crear fichas
 */
'use strict'
const fs = require('fs')
const path = require('path')
const admin = require('firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(require(path.join(__dirname, '..', 'serviceAccountKey.json'))) })
const db = admin.firestore()
const FieldValue = admin.firestore.FieldValue

const WRITE = process.argv.includes('--write')
const CREAR_FICHAS = process.argv.includes('--crear-fichas')
const iMapa = process.argv.indexOf('--mapa-equipos')
const MAPA = iMapa > 0 ? JSON.parse(fs.readFileSync(process.argv[iMapa + 1], 'utf8')) : {}
const CLASES = new Set(['repuesto', 'insumo', 'herramienta', 'quimico', 'lubricante', 'refrigeracion'])
const FAMILIA = { repuesto: 'REPUESTOS', insumo: 'INSUMOS', herramienta: 'HERRAMIENTAS', quimico: 'INSUMOS', lubricante: 'INSUMOS', refrigeracion: 'REPUESTOS' }
// Etiqueta de equipo del TSV → textos a buscar en el nombre/código del nodo de `hierarchy`.
const BUSCAR = {
  'BAADER 142': ['BAADER 142', 'B142', 'B-142'], 'BAADER 200': ['BAADER 200', 'B200', 'B-200'], MARELEC: ['MARELEC', 'GRADER'],
  'SISTEMA BOMBEO ACOPIO': ['BOMBEO ACOPIO', 'ACOPIO'], 'REFRIGERACION - WITT': ['WITT'], 'REFRIGERACION - VILTER': ['VILTER'],
  'COMPRESORES VILTER NH3': ['VILTER'], 'REFRIGERACION - DANFOSS': ['REFRIGERACION'], REFRIGERACION: ['REFRIGERACION'],
  'DETECTOR DE METALES': ['DETECTOR DE METALES', 'DETECTOR'], 'DESBROZADORA STIHL': ['DESBROZADORA'], 'BBA. BUSCH': ['BUSCH'],
  'STUNER ELECTRICO': ['STUNNER', 'STUNER', 'ATURDIDOR'], 'FILTRO HUER': ['HUER'], 'CINTA CURVA FILETE': ['CINTA CURVA'],
}
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const SRC = process.argv[2]
if (!SRC || SRC.startsWith('--')) { console.error('Falta el .tsv'); process.exit(1) }
const FUENTE = 'Inventario físico bodega 10-12-26 (ZREP_Corregido.xlsx)'
const OUT = path.join(__dirname, '..', '_snapshots', 'cuadrar-fisico-hardy-10-12__plan.json')
const isSapCode = s => /^\d{6,}$/.test(String(s || '').trim())
const unidadBodega = um => (um === 'M' ? 'm' : um === 'KG' ? 'kg' : 'pzas')

// ── 1. leer planilla ──
const lines = fs.readFileSync(SRC, 'utf8').replace(/^﻿/, '').split('\n').filter(l => l.trim())
const head = lines.shift().split('\t').map(h => h.trim())
const col = n => { const i = head.indexOf(n); if (i < 0) { console.error('Falta columna', n); process.exit(1) } return i }
const iS = col('sap'), iN = col('nombre'), iF = col('stock_fisico'), iU = col('um'), iC = col('clasificacion')
const opt = n => head.indexOf(n)
const iG = opt('grupo'), iT = opt('tipo'), iE = opt('equipo'), iK = opt('clase'), iP = opt('precio')
const txt = (c, i) => (i >= 0 ? (c[i] || '').trim() : '')
const fisico = new Map()
for (const l of lines) {
  const c = l.replace(/\r$/, '').split('\t')
  const sap = (c[iS] || '').trim()
  if (!isSapCode(sap)) continue
  const cur = fisico.get(sap)
  const stock = Number(c[iF]) || 0
  if (cur) cur.stock += stock
  else fisico.set(sap, {
    sap, nombre: (c[iN] || '').trim(), stock, um: (c[iU] || 'UN').trim(), clasif: (c[iC] || '').trim(),
    grupo: txt(c, iG), tipo: txt(c, iT), equipo: txt(c, iE), clase: txt(c, iK), precio: Number(txt(c, iP)) || 0,
  })
}

;(async () => {
  const [repSnap, bodSnap, hierSnap] = await Promise.all([
    db.collection('repuestos').get(), db.collection('bodega').get(), CREAR_FICHAS ? db.collection('hierarchy').get() : null,
  ])
  // nodos de equipo y sus ancestros (para areaIds, como backfill-repuestos-area-ids.js)
  const nodos = hierSnap ? hierSnap.docs.map(d => ({ id: d.id, ...d.data() })).filter(n => n.activo !== false) : []
  const nodoPorId = new Map(nodos.map(n => [n.id, n]))
  const ancestros = id => {
    const s = new Set([id]); const n = nodoPorId.get(id)
    if (n) { (n.path || []).forEach(a => s.add(a)); let cur = n.parentId, g = 0; while (cur && g++ < 30) { s.add(cur); cur = nodoPorId.get(cur)?.parentId || null } }
    return [...s]
  }
  const resolucion = {}
  const resolverEquipo = etiqueta => {
    if (!etiqueta) return null
    if (etiqueta in resolucion) return resolucion[etiqueta].nodo
    if (etiqueta in MAPA) {
      const id = MAPA[etiqueta]; const n = id ? nodoPorId.get(id) : null
      resolucion[etiqueta] = { nodo: n || null, como: id ? (n ? 'mapa' : 'mapa: id no existe') : 'mapa: sin equipo', candidatos: [] }
      return resolucion[etiqueta].nodo
    }
    const terminos = (BUSCAR[etiqueta] || [etiqueta]).map(norm)
    const cands = nodos.filter(n => { const t = norm(`${n.nombre} ${n.nombreDescriptivo || ''} ${n.codigo || ''}`); return terminos.some(x => t.includes(x)) })
    const minNivel = Math.min(...cands.map(n => (n.path || []).length))
    const top = cands.filter(n => (n.path || []).length === minNivel)
    const nodo = top.length === 1 ? top[0] : null
    resolucion[etiqueta] = { nodo, como: nodo ? 'nombre' : cands.length ? 'ambiguo' : 'sin coincidencia', candidatos: top.slice(0, 6).map(n => `${n.id} · ${n.nombre}${n.codigo ? ' · ' + n.codigo : ''}`) }
    return nodo
  }
  const conFicha = new Set()
  repSnap.forEach(d => { const s = String(d.data().codigoSAP || '').trim(); if (isSapCode(s)) conFicha.add(s) })
  const idsRepuestos = new Set(repSnap.docs.map(d => d.id))
  const bodega = new Map()
  bodSnap.forEach(d => bodega.set(String(d.data().codigoSAP || d.id).trim(), { id: d.id, ...d.data() }))

  const plan = { cambia: [], aCero: [], crearBodega: [], negativos: [], sinFicha: [], fichasNuevas: [], conFichaNoEnPlanilla: [] }
  let igual = 0
  for (const [sap, r] of fisico) {
    if (r.stock < 0) { plan.negativos.push(r); continue }
    if (!conFicha.has(sap)) {
      if (r.stock > 0) {
        plan.sinFicha.push(r)
        if (CREAR_FICHAS && !idsRepuestos.has(sap)) plan.fichasNuevas.push(r)
        else continue
      } else continue
    }
    const b = bodega.get(sap)
    if (!b) { if (r.stock > 0) plan.crearBodega.push({ ...r, bid: sap }); continue }
    const antes = Number(b.stockActual) || 0
    if (antes === r.stock) { igual++; continue }
    const item = { ...r, bid: b.id, antes, despues: r.stock }
    if (r.stock === 0) plan.aCero.push(item); else plan.cambia.push(item)
  }
  for (const sap of conFicha) if (!fisico.has(sap)) plan.conFichaNoEnPlanilla.push(sap)

  for (const x of plan.fichasNuevas) x.nodo = resolverEquipo(x.equipo)
  plan.equipos = Object.entries(resolucion).map(([etiqueta, r]) => ({
    etiqueta, fichas: plan.fichasNuevas.filter(x => x.equipo === etiqueta).length,
    equipo: r.nodo ? `${r.nodo.id} · ${r.nodo.nombre}` : null, como: r.como, candidatos: r.candidatos,
  }))
  const resumen = {
    sapEnPlanilla: fisico.size,
    stockCambia: plan.cambia.length,
    stockQuedaEnCero: plan.aCero.length,
    bodegaSeCrea: plan.crearBodega.length,
    stockIgual: igual,
    negativosNoSeCargan: plan.negativos.length,
    conStockSinFicha: plan.sinFicha.length,
    fichasNuevas: CREAR_FICHAS ? plan.fichasNuevas.length : '(sin --crear-fichas)',
    fichasNuevasConEquipo: CREAR_FICHAS ? plan.fichasNuevas.filter(x => x.nodo).length : '-',
    fichasQueNoEstanEnPlanilla: plan.conFichaNoEnPlanilla.length,
  }
  console.log('=== CUADRAR FÍSICO HARDY 10-12 ' + (WRITE ? '(--WRITE)' : '(DRY-RUN)') + ' ===')
  console.log(JSON.stringify(resumen, null, 1))
  fs.mkdirSync(path.dirname(OUT), { recursive: true })
  fs.writeFileSync(OUT, JSON.stringify({ resumen, plan }, (k, v) => (k === 'nodo' ? (v ? v.id : null) : v), 1))
  console.log('plan →', OUT)
  console.log('\n-- mayores cambios --')
  ;[...plan.cambia, ...plan.aCero].sort((a, b) => Math.abs(b.despues - b.antes) - Math.abs(a.despues - a.antes)).slice(0, 15)
    .forEach(x => console.log(`${x.sap} ${x.antes} → ${x.despues}  ${x.nombre}`))
  console.log('\n-- negativos en la planilla (revisar con bodega) --')
  plan.negativos.forEach(x => console.log(`${x.sap} ${x.stock}  ${x.nombre}`))
  if (CREAR_FICHAS) {
    console.log('\n-- fichas nuevas por grupo --')
    const porGrupo = {}; plan.fichasNuevas.forEach(x => { porGrupo[x.grupo || '(sin grupo)'] = (porGrupo[x.grupo || '(sin grupo)'] || 0) + 1 })
    Object.entries(porGrupo).forEach(([g, n]) => console.log(`${n}\t${g}`))
    console.log('\n-- equipo de las fichas nuevas (revisar; corregir con --mapa-equipos) --')
    plan.equipos.forEach(e => console.log(`${e.etiqueta} (${e.fichas}) → ${e.equipo || e.como}${!e.equipo && e.candidatos.length ? '  candidatos: ' + e.candidatos.join(' | ') : ''}`))
  }
  if (!WRITE) { console.log('\nDRY-RUN: no se escribió nada.'); process.exit(0) }

  // ── escribir ──
  const now = FieldValue.serverTimestamp()
  let ops = 0
  let batch = db.batch()
  const flush = async () => { await batch.commit(); batch = db.batch(); ops = 0 }
  const add = async fn => { fn(batch); if (++ops >= 400) await flush() }
  const mov = (ref, bid, antes, despues) => add(b => b.set(ref.collection('movimientos').doc(), {
    bodegaItemId: bid, tipo: 'ajuste', cantidad: despues, stockResultante: despues,
    motivo: `Inventario físico bodega 10-12-26: app ${antes === null ? 'sin doc' : antes} → físico ${despues}`,
    realizadoPor: 'script:cuadrar-fisico-hardy-10-12', realizadoPorNombre: 'Inventario físico 10-12-26', createdAt: now,
  }))
  for (const x of plan.fichasNuevas) {
    const clase = CLASES.has(x.clase) ? x.clase : 'repuesto'
    const n = x.nodo
    await add(b => b.set(db.collection('repuestos').doc(x.sap), {
      codigoSAP: x.sap, tieneSap: true, textoBreve: x.nombre, descripcion: '', codigoFabricante: '', valorUnitario: x.precio || 0, unidad: x.um || 'UN',
      cantidadPorMaquina: 0, ubicacionEnPlanta: '', vinculosManual: [], imagenesManual: [], fotosReales: [],
      equipos: n ? [n.id] : [], equiposCodigos: n ? [(n.codigo || '').trim() || `s/c:${n.nombre}`] : [], areaIds: n ? ancestros(n.id) : [],
      clase, familia: FAMILIA[clase], subFamilia: x.tipo || x.clasif || '', parentRepuestoId: null, nombreProvisional: false,
      origen: { de: ['inventario-fisico'], archivo: 'ZREP_Corregido.xlsx', fecha: '2026-12-10', grupo: x.grupo || '', equipoPlanilla: x.equipo || '' },
      createdAt: now, updatedAt: now,
    }))
  }
  for (const x of [...plan.cambia, ...plan.aCero]) {
    const ref = db.collection('bodega').doc(x.bid)
    await add(b => b.update(ref, { stockActual: x.despues, fuenteStock: FUENTE, updatedAt: now }))
    await mov(ref, x.bid, x.antes, x.despues)
  }
  for (const x of plan.crearBodega) {
    const ref = db.collection('bodega').doc(x.bid)
    await add(b => b.set(ref, { codigoSAP: x.sap, stockActual: x.stock, stockMinimo: 0, ubicacionBodega: '', unidad: unidadBodega(x.um), textoBreve: x.nombre, fuenteStock: FUENTE, createdAt: now, updatedAt: now }))
    await mov(ref, x.bid, null, x.stock)
  }
  if (ops) await flush()
  console.log('\n✅ escrito.')
})()
