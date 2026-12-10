#!/usr/bin/env node
/**
 * SOLO LECTURA. Calcula el `p0Grader` de un turno real con el MISMO empaquetado del servidor
 * (`functions/lib/resumenGraderPublico.cjs`, vía `resumenGraderDeLive` de `functions/graderPublico.js`) y lo deja en
 * `apps/pwa/dev-data/p0-local.json` (ignorado por git, fuera de `public/`). El monitor lo usa en `vite dev` con `?p0local=1`
 * (ver `apps/pwa/src/pages/monitor/p0Local.ts`) para ver el detalle por pieza ANTES de desplegar el servidor.
 *
 *   node scripts/exportar-p0-local.cjs <token del monitor> [YYYY-MM-DD HH:MM inicio del turno]
 *   node scripts/exportar-p0-local.cjs 27b0e71c-cff5-4b16-b1fc-50a96aec10f5 "2026-12-09 07"
 *
 * No escribe nada en Firestore: solo `get`/`getAll`/consultas. La credencial (`serviceAccountKey.json`, gitignored) se busca
 * en este repo y luego en el clon principal; no se imprime ni se copia.
 */
const fs = require('node:fs')
const path = require('node:path')

const RAIZ = path.join(__dirname, '..')
const CLON_PRINCIPAL = 'D:\\a\\APP leventamiento de insidencias en planta'
const SALIDA = path.join(RAIZ, 'apps', 'pwa', 'dev-data', 'p0-local.json')

function requerirDesdeFunctions(mod) {
  for (const base of [path.join(RAIZ, 'functions'), path.join(CLON_PRINCIPAL, 'functions')]) {
    try { return require(require.resolve(mod, { paths: [base] })) } catch { /* siguiente */ }
  }
  throw new Error(`No encontré ${mod} (corre npm ci en functions/)`)
}

function credencial() {
  for (const base of [RAIZ, CLON_PRINCIPAL]) {
    const p = path.join(base, 'serviceAccountKey.json')
    if (fs.existsSync(p)) return p
  }
  throw new Error('No encontré serviceAccountKey.json ni en este repo ni en el clon principal')
}

/** Cuántas filas traen cada columna no vacía, y hasta 4 valores de ejemplo (para el inventario de campos). */
function inventario(filas, nombres) {
  const out = {}
  nombres.forEach((n, i) => {
    const vals = filas.map((f) => (f.split('\t')[i] ?? '').trim())
    const llenos = vals.filter(Boolean)
    out[n] = { llenas: llenos.length, de: filas.length, ejemplos: [...new Set(llenos)].slice(0, 4) }
  })
  return out
}

async function main() {
  const token = process.argv[2]
  const inicio = (process.argv[3] ?? '').replace(' ', 'T')
  if (!token) { console.error('Uso: node scripts/exportar-p0-local.cjs <token> ["YYYY-MM-DD HH"]'); process.exit(1) }
  const admin = requerirDesdeFunctions('firebase-admin')
  admin.initializeApp({ credential: admin.credential.cert(require(credencial())) })
  const db = admin.firestore()
  const { resumenGraderDeLive, leerFilas, horasDeVentana, ventanaDeLive, lineaDelEspejo } = require(path.join(RAIZ, 'functions', 'graderPublico.js'))

  const snap = await db.doc(`publicShiftMonitors/${token}`).get()
  if (!snap.exists) throw new Error(`No existe el monitor ${token}`)
  const m = snap.data()
  const candidatos = [{ shiftDocId: m.shiftDocId, live: m.live }, ...(Array.isArray(m.history) ? m.history : [])]
  const elegido = candidatos.find((c) => c?.live && (!inicio || String(c.live.scheduledStart ?? '').startsWith(inicio)))
  if (!elegido) throw new Error(`Ningún turno del monitor parte en «${inicio}»`)
  const ref = { plantSlug: m.plantSlug, plantLineId: m.plantLineId, shiftDocId: elegido.shiftDocId }
  const g = await resumenGraderDeLive(db, ref, elegido.live)
  if (!g?.p0Grader) throw new Error('El servidor no devolvió p0Grader para ese turno')
  // Los demás turnos del documento, recalculados igual: de ahí salen las conjeturas del historial de la ficha (`?p0local=1`).
  const historial = []
  for (const c of candidatos) {
    if (!c?.live || c.shiftDocId === elegido.shiftDocId) continue
    const h = await resumenGraderDeLive(db, { ...ref, shiftDocId: c.shiftDocId }, c.live)
    historial.push({ shiftDocId: c.shiftDocId, p0Grader: h?.p0Grader ?? null })
  }

  // Inventario: las columnas reales de las piezas de gate 0 y de Puerta 0 en la ventana.
  const v = ventanaDeLive(elegido.live)
  const horas = horasDeVentana(v.startMs, v.endMs)
  const linea = lineaDelEspejo(m.plantSlug, m.plantLineId)
  const [piezas, p0] = await Promise.all([leerFilas(db, linea, horas, 'horas'), leerFilas(db, linea, horas, 'p0')])
  const g0 = piezas.filter((f) => (f.split('\t')[5] ?? '').trim() === '0')
  const inv = {
    piezasGate0: inventario(g0, ['fecha', 'hora', 'peso', 'cantidad', 'lote', 'gate', 'calidad', 'conservacion', 'calibre', 'producto', 'turno', 'ordinal']),
    puerta0: inventario(p0, ['especie', 'lote', 'fecha', 'hora', 'turno', 'gate', 'cantidad', 'calidad', 'peso', 'error', 'pesoGr', 'ordinal']),
    // Gates 1 a 12: qué calibre, calidad, producto y conservación traen (¿hay un «nombre» de gate además de calibre y calidad?).
    gates: (() => {
      const por = {}
      for (const f of piezas) {
        const c = f.split('\t').map((x) => x.trim())
        if (!(Number(c[5]) > 0)) continue
        const k = `gate ${c[5]}`
        por[k] ??= new Set()
        por[k].add([c[8], c[6], c[9], c[7]].join(' · '))
      }
      return Object.fromEntries(Object.entries(por).map(([k, s]) => [k, [...s]]))
    })(),
  }

  const d = g.p0Grader
  const suma = (a) => a.reduce((s, n) => s + n, 0)
  const totales = {
    piezas: suma(d.pz),
    p0: suma(d.motivos.map((x) => suma(x.n))),
    motivos: Object.fromEntries(d.motivos.map((x) => [x.r, suma(x.n)])),
    filasPp: d.pp ? d.pp.split(',').length : 0,
    bytesPp: Buffer.byteLength(JSON.stringify({ pp: d.pp, pp0: d.pp0, ppCal: d.ppCal, ppLote: d.ppLote, ppCorte: d.ppCorte, ...Object.fromEntries(Object.entries(d).filter(([k]) => /^pp[A-Z]/.test(k))) })),
  }
  // Cuánto pesan hoy los documentos públicos (estimación de Firestore), para el techo del detalle por pieza.
  const { tamanoFirestore } = require(path.join(RAIZ, 'functions', 'tamanoDocumento.js'))
  const vivo = await db.doc(`publicShiftMonitors/${token}/vivo/grader`).get()
  totales.documentos = {
    monitorBytes: tamanoFirestore(m),
    vivoGraderBytes: vivo.exists ? tamanoFirestore(vivo.data()) : null,
    historialTurnos: Array.isArray(m.history) ? m.history.length : 0,
    historialConPp: Array.isArray(m.history) ? m.history.filter((h) => h?.live?.grader?.p0Grader?.pp != null).length : 0,
    p0GraderBytes: tamanoFirestore(d),
  }
  fs.mkdirSync(path.dirname(SALIDA), { recursive: true })
  const salida = { exportadoEn: new Date().toISOString(), token, shiftDocId: elegido.shiftDocId, scheduledStart: elegido.live.scheduledStart, totales, p0Grader: d, historial }
  const tmp = `${SALIDA}.tmp`
  fs.writeFileSync(tmp, JSON.stringify(salida))
  fs.renameSync(tmp, SALIDA)
  console.log(JSON.stringify({ shiftDocId: elegido.shiftDocId, scheduledStart: elegido.live.scheduledStart, totales, inventario: inv }, null, 2))
  console.log(`\nEscrito ${path.relative(RAIZ, SALIDA)}`)
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1) })
