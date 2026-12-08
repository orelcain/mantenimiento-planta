/**
 * Llaves y versión del lector SAP. Fork de `espejoLlaves.service.ts` con las colecciones propias:
 * - `sapLectorLlaves/{sha256hex}`: la llave del lector (un documento por lector; se revoca con «Detener lector»).
 * - `sapLectorAltas/{sha256hex}`: el código de alta de un solo uso del instalador.
 * - `sapLectorVersion/actual`: la versión que la planta debe bajar.
 * Mismos campos que las de Matrix, con `puesto` donde aquellas dicen `linea`. La llave en claro se devuelve UNA vez.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@/services/firestoreTracked'
import { auth, db } from '@/services/firebase'
import { aMs } from '@/services/grader/espejo/espejoEstado'
import { esHashValido, generarLlave, limpiarNombre } from '@/services/grader/espejo/espejoLlavesLogica'
import { PUESTO_POR_DEFECTO } from './sapEnPlanta'
import { VIGENCIA_ALTA_MIN, esVersionSapValida } from './sapLectorVersion'

export { generarLlave } from '@/services/grader/espejo/espejoLlavesLogica'

const COLECCION = 'sapLectorLlaves'
const COLECCION_ALTAS = 'sapLectorAltas'
const COLECCION_VERSION = 'sapLectorVersion'
const DOC_VERSION_ACTUAL = 'actual'

export interface LlaveSap {
  /** sha256 hex de la llave: id del documento. */
  hash: string
  nombre: string
  puesto: string
  creadaEnMs: number | null
  ultimoUsoMs: number | null
  revocada: boolean
  revocadaEnMs: number | null
}

/** Prepara un código de alta de un solo uso para el instalador del PC de planta. Solo se guarda su hash. */
export async function crearAlta(nombre: string, puesto: string = PUESTO_POR_DEFECTO): Promise<{ codigo: string; venceEnMs: number }> {
  const limpio = limpiarNombre(nombre)
  if (!limpio) throw new Error('Escribe un nombre corto para el instalador.')
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Inicia sesión como administrador para preparar el instalador.')
  const { llave, hash } = await generarLlave()
  const venceEnMs = Date.now() + VIGENCIA_ALTA_MIN * 60_000
  await setDoc(doc(db, COLECCION_ALTAS, hash), {
    nombre: limpio,
    puesto,
    creadaEn: serverTimestamp(),
    creadaPor: uid,
    usada: false,
  })
  return { codigo: llave, venceEnMs }
}

/** Versión que la planta debe bajar (`sapLectorVersion/actual`); `null` si no hay ninguna. */
export async function leerVersionPublicada(): Promise<{ version: string; publicadaEnMs: number | null } | null> {
  const snap = await getDoc(doc(db, COLECCION_VERSION, DOC_VERSION_ACTUAL))
  if (!snap.exists()) return null
  const x = snap.data() as Record<string, unknown>
  if (typeof x.version !== 'string') return null
  return { version: x.version, publicadaEnMs: aMs(x.publicadaEn) }
}

/** Publica la versión para planta. Valida el formato antes de escribir. */
export async function publicarVersion(version: string): Promise<void> {
  if (!esVersionSapValida(version)) throw new Error('La versión no tiene el formato s<mayor>.<menor>.')
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Inicia sesión como administrador para publicar.')
  await setDoc(doc(db, COLECCION_VERSION, DOC_VERSION_ACTUAL), {
    version,
    publicadaEn: serverTimestamp(),
    publicadaPor: uid,
  })
}

export async function listarLlaves(): Promise<LlaveSap[]> {
  const snap = await getDocs(collection(db, COLECCION))
  const out = snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return {
      hash: d.id,
      nombre: typeof x.nombre === 'string' ? x.nombre : d.id.slice(0, 8),
      puesto: typeof x.puesto === 'string' ? x.puesto : PUESTO_POR_DEFECTO,
      creadaEnMs: aMs(x.creadaEn),
      ultimoUsoMs: aMs(x.ultimoUso),
      revocada: x.revocada === true,
      revocadaEnMs: aMs(x.revocadaEn),
    }
  })
  return out.sort((a, b) => (b.creadaEnMs ?? 0) - (a.creadaEnMs ?? 0))
}

export async function revocarLlave(hash: string): Promise<void> {
  if (!esHashValido(hash)) throw new Error('Llave desconocida.')
  await updateDoc(doc(db, COLECCION, hash), { revocada: true, revocadaEn: serverTimestamp() })
}
