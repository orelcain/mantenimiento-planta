/**
 * Vista previa de la hoja «Respuestas del turno» con datos REALES, sin enviar
 * nada y sin escribir en Firestore. Deja un PDF y un JSON por turno.
 *
 * Uso (desde functions/):
 *   node scripts/vista-previa-informe-reunion.js <salida> [turnos-por-planta] [plantas]
 *   node scripts/vista-previa-informe-reunion.js ./out-reunion 3 chonchi,filete
 *
 * Toma los últimos turnos cerrados de cada planta. Necesita
 * `serviceAccountKey.json` (mismo valor por defecto que dry-run-informe-turno.js;
 * se puede apuntar con SERVICE_ACCOUNT_KEY).
 */

const fs = require('fs')
const path = require('path')
const admin = require('firebase-admin')

const { armarInformeReunion } = require('../shoplogix/informeReunionDatos')
const { generarInformeReunion } = require('../shoplogix/informeReunionPdf')

const SALIDA = process.argv[2] || './out-reunion'
const POR_PLANTA = Number(process.argv[3] || 3)
const PLANTAS = (process.argv[4] || 'chonchi,filete').split(',')
const KEY = process.env.SERVICE_ACCOUNT_KEY
  || 'D:/a/APP leventamiento de insidencias en planta/serviceAccountKey.json'

if (!admin.apps.length) admin.initializeApp({ credential: admin.credential.cert(require(KEY)) })
const db = admin.firestore()
const { FieldPath } = admin.firestore

async function main() {
  fs.mkdirSync(SALIDA, { recursive: true })
  for (const plant of PLANTAS) {
    // Los ids son `YYYY-MM-DD_<turno>`. Se lee la última semana por rango
    // ascendente de id (no pide índice compuesto) y se toman los más recientes.
    const desde = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10)
    const snap = await db.collection('shoplogix').doc(plant).collection('shifts')
      .where(FieldPath.documentId(), '>=', desde).select('endBriefSentAt').get()
    const cerrados = snap.docs.slice().reverse()
      .filter((d) => !/_Unscheduled$/.test(d.id) && d.get('endBriefSentAt')).slice(0, POR_PLANTA)
    for (const d of cerrados) {
      const datos = await armarInformeReunion({ db, FieldPath, plant, shiftDocId: d.id })
      const base = path.join(SALIDA, `reunion-${plant}-${d.id.replace(/[^\w.-]+/g, '-')}`)
      if (datos.motivo) { console.log(`${plant} ${d.id}: ${datos.motivo}`); continue }
      fs.writeFileSync(`${base}.json`, JSON.stringify(datos, null, 2))
      fs.writeFileSync(`${base}.pdf`, generarInformeReunion(datos))
      console.log(`${plant} ${d.id}: ${datos.fallas.length} fallas, ${datos.repuestos.length} repuestos · falta: ${datos.faltantes.join(' ') || 'nada'}`)
    }
  }
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1) })
