/**
 * Repuesto faltante del pusher de Knuro: brida 999 1045 (sin SAP), parte del conjunto 999 9001.
 *
 * Fuente: manual «Manual KF ver 301 ESPAÑOL», pág. 123, sección 16.1.7 «Pusher 999 9001»
 * (despiece). El manual no le da nombre: es la placa roja entre el cilindro y la guía.
 * El conjunto (repuestos/3300138377) ya la lista en `partes` (ver seed-partes-pusher-knuro.js).
 *
 * Mismo formato que las otras partes del despiece (p. ej. knuro-999-9002): colección plana
 * `repuestos`, id `knuro-999-<n>`, equipos/áreas copiados del conjunto, vínculo a la pág. 123.
 * Idempotente: si el doc ya existe no lo toca.
 *
 * Uso (desde la raíz del clon con serviceAccountKey.json, o SA_DIR=<carpeta>):
 *   node scripts/seed-brida-pusher-knuro.js --dry-run
 *   node scripts/seed-brida-pusher-knuro.js
 */
const path = require('path')
const admin = require('firebase-admin')

const RAIZ = process.env.SA_DIR || path.resolve(__dirname, '..')
admin.initializeApp({ credential: admin.credential.cert(require(path.join(RAIZ, 'serviceAccountKey.json'))) })
const db = admin.firestore()

const DRY = process.argv.includes('--dry-run')
const CONJUNTO_ID = '3300138377' // CILINDRO COMPLETO 999 9001 — «Pusher /Expulsador Completo»
const DOC_ID = 'knuro-999-1045'
const MANUAL_URL = 'https://firebasestorage.googleapis.com/v0/b/mantenimiento-planta-771a3.firebasestorage.app/o/machines%2Fknuro%2Fmanuales%2FManual%20KF%20ver%20301%20ESPA%C3%91OL_1773722642631.pdf?alt=media&token=aaa41e97-41c3-4229-a86b-30b7f25a0bf6'
// Rótulo «999 1045» en la pág. 123 (coordenadas normalizadas, medidas sobre el PDF con fitz).
const CAJA = { x0: 0.2965, y0: 0.4494, x1: 0.356, y1: 0.4777 }

async function main() {
  const ref = db.collection('repuestos').doc(DOC_ID)
  if ((await ref.get()).exists) { console.log(`= ${DOC_ID} ya existe, no se toca`); return }
  const dup = await db.collection('repuestos').where('codigoFabricante', 'in', ['999 1045', '9991045']).get()
  if (!dup.empty) { console.log(`= ya hay repuesto con 999 1045: ${dup.docs.map((d) => d.id).join(', ')}`); return }

  const conj = (await db.collection('repuestos').doc(CONJUNTO_ID).get()).data()
  if (!conj) throw new Error(`no existe el conjunto ${CONJUNTO_ID}`)

  const ahora = admin.firestore.FieldValue.serverTimestamp()
  const doc = {
    codigoFabricante: '999 1045',
    codigoSAP: null,
    tieneSap: false,
    textoBreve: 'BRIDA 9991045',
    descripcion: 'Brida del pusher (placa entre el cilindro y la guía para empujador)',
    nombreManual: 'Brida (999 1045)',
    nombresComunes: ['Brida pusher'],
    tipo: 'PLACA/CHAPA',
    seccion: 'Arribista',
    clase: 'repuesto',
    unidad: 'UN',
    cantidadPorMaquina: 1,
    valorUnitario: 0,
    ubicacionEnPlanta: '',
    numeroSerie: '',
    fotosReales: [],
    parentRepuestoId: null,
    equipos: conj.equipos || [],
    equiposCodigos: conj.equiposCodigos || [],
    areaIds: conj.areaIds || [],
    origen: { de: ['manual'], tipo: 'manual', machines: ['knuro'], fuente: 'Manual KF 3.01, pág. 123 (16.1.7 Pusher 999 9001)' },
    vinculosManual: [{
      id: `vinc_${Date.now()}_123`,
      pagina: 123,
      machineId: 'knuro',
      manualUrl: MANUAL_URL,
      puntos: [
        { x: CAJA.x0, y: CAJA.y0 }, { x: CAJA.x1, y: CAJA.y0 },
        { x: CAJA.x1, y: CAJA.y1 }, { x: CAJA.x0, y: CAJA.y1 },
      ],
      forma: 'poligono',
      color: 'rgba(239, 68, 68, 0.3)',
      descripcion: '999 1045 — BRIDA 9991045',
      sinBorde: false,
    }],
    observaciones: 'Despiece del pusher 999 9001 (manual Knuro KF 3.01, pág. 123). Sin SAP.',
    createdAt: ahora,
    updatedAt: ahora,
  }
  console.log(`${DRY ? '[dry-run] ' : ''}crear repuestos/${DOC_ID}:`)
  console.log(JSON.stringify({ ...doc, createdAt: '<ahora>', updatedAt: '<ahora>' }, null, 2))
  if (!DRY) { await ref.create(doc); console.log(`✓ creado ${DOC_ID}`) }
}

main().then(() => process.exit()).catch((e) => { console.error(e); process.exit(1) })
