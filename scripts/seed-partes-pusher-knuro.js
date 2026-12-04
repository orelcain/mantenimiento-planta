/**
 * Relación conjunto → partes del pusher de Knuro (999 9001, SAP 3300138377).
 *
 * Fuente: manual «Manual KF ver 301 ESPAÑOL», pág. 123, sección 16.1.7 «Pusher 999 9001»
 * (despiece explosionado). Orel confirmó el 04-12 que el 999 9001 es el pusher completo.
 *
 * Solo agrega el campo `partes` al doc del conjunto (colección plana `repuestos`), sin tocar
 * nada más. Idempotente: une con lo que ya tenga y no escribe si no cambia nada.
 *
 * Uso (desde la raíz del clon con serviceAccountKey.json):
 *   node scripts/seed-partes-pusher-knuro.js --dry-run
 *   node scripts/seed-partes-pusher-knuro.js
 */
const path = require('path')
const admin = require('firebase-admin')

const RAIZ = process.env.SA_DIR || path.resolve(__dirname, '..')
admin.initializeApp({ credential: admin.credential.cert(require(path.join(RAIZ, 'serviceAccountKey.json'))) })
const db = admin.firestore()

const DRY = process.argv.includes('--dry-run')

const CONJUNTOS = [
  {
    docId: '3300138377', // CILINDRO COMPLETO 999 9001 — «Pusher /Expulsador Completo»
    partes: [
      '9990566', // Cilindro CRDSNU-32-100 (SAP 3300138398)
      '9991045', // Brida (aún sin repuesto en Firestore)
      '9991016', // Guía para empujador (SAP 3300138399)
      '9991018', // Casquillo ×2 (SAP 3300138402)
      '9991017', // Varilla deslizante ×2 (SAP 3300138401)
      '9999002', // Placa de empuje (SAP 3300138400)
    ],
  },
]

async function main() {
  for (const { docId, partes } of CONJUNTOS) {
    const ref = db.collection('repuestos').doc(docId)
    const snap = await ref.get()
    if (!snap.exists) { console.error(`✗ ${docId} no existe`); process.exitCode = 1; continue }
    const actuales = snap.data().partes || []
    const nuevas = [...new Set([...actuales, ...partes])]
    if (nuevas.length === actuales.length) { console.log(`= ${docId} ya tiene ${actuales.length} partes`); continue }
    console.log(`${DRY ? '[dry-run] ' : ''}${docId}: partes ${JSON.stringify(actuales)} → ${JSON.stringify(nuevas)}`)
    if (!DRY) await ref.update({ partes: nuevas, updatedAt: admin.firestore.FieldValue.serverTimestamp() })
  }
}

main().then(() => process.exit()).catch((e) => { console.error(e); process.exit(1) })
