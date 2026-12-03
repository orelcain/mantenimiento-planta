/**
 * Acceso a Firestore del árbol de fallas editable (colección `arbolesFalla`, etapa 2).
 * Mismo estilo que `acrFirestore.ts`: `serverTimestamp()` para las marcas de tiempo y caché de
 * lectura de 15 minutos que se limpia al guardar.
 *
 * Reglas: `firestore.rules` → `match /arbolesFalla/{arbolId}`. Las reglas exigen `version + 1`
 * en cada actualización: una escritura con versión vieja se rechaza.
 */
import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  type DocumentData,
} from 'firebase/firestore'
import { db } from '@/services/firebase'
import { BITACORA_PLANTA } from '@/config/bitacora'
import type { ArbolGuardado, CambioArbol, NodoArbol } from './arbolEditable'
import { validarArbol } from './arbolEditable'

export const ARBOLES_COLECCION = 'arbolesFalla'

function aFecha(v: unknown): Date {
  const conv = v as { toDate?: () => Date } | null | undefined
  return typeof conv?.toDate === 'function' ? conv.toDate() : new Date()
}

export function arbolDesdeDoc(id: string, data: DocumentData): ArbolGuardado {
  return {
    id,
    plantId: String(data.plantId ?? ''),
    familia: String(data.familia ?? ''),
    nombre: String(data.nombre ?? ''),
    version: Number(data.version ?? 1),
    nodos: (data.nodos ?? []) as NodoArbol[],
    historial: (data.historial ?? []) as CambioArbol[],
    createdBy: String(data.createdBy ?? ''),
    createdAt: aFecha(data.createdAt),
    updatedAt: aFecha(data.updatedAt),
  }
}

/** Minutos que se reutiliza la lista de árboles (como la de ACR). */
const MINUTOS_CACHE_ARBOLES = 15
let cacheArboles: { vence: number; lista: Promise<ArbolGuardado[]> } | null = null

/**
 * Todos los árboles de la planta, reutilizados 15 minutos. El filtro por planta se hace en el
 * cliente (igual que las demás colecciones de la Bitácora). Si la lectura falla, no se guarda.
 */
export function listarArbolesConCache(): Promise<ArbolGuardado[]> {
  const ahora = Date.now()
  if (cacheArboles && cacheArboles.vence > ahora) return cacheArboles.lista
  const lista = getDocs(query(collection(db, ARBOLES_COLECCION), limit(500)))
    .then((snap) =>
      snap.docs
        .map((d) => arbolDesdeDoc(d.id, d.data({ serverTimestamps: 'estimate' })))
        .filter((a) => a.plantId === BITACORA_PLANTA.id),
    )
    .catch((e: unknown) => {
      cacheArboles = null
      throw e
    })
  cacheArboles = { vence: ahora + MINUTOS_CACHE_ARBOLES * 60_000, lista }
  return lista
}

export function limpiarCacheArboles(): void {
  cacheArboles = null
}

/** Firestore no acepta `undefined`: se quitan antes de escribir. */
function sinUndefined<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/**
 * Guarda el árbol en una transacción. Si es nuevo, el documento no debe existir. Si no, la versión
 * guardada debe ser `version - 1`: si otra persona guardó antes, se rechaza con mensaje claro.
 */
export async function guardarArbol(arbol: ArbolGuardado, esNuevo: boolean): Promise<void> {
  const problema = validarArbol(arbol)
  if (problema) throw new Error(problema)
  const ref = doc(db, ARBOLES_COLECCION, arbol.id)
  const cuerpo = sinUndefined({
    plantId: arbol.plantId,
    familia: arbol.familia,
    nombre: arbol.nombre,
    version: arbol.version,
    nodos: arbol.nodos,
    historial: arbol.historial,
    createdBy: arbol.createdBy,
  })
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref)
    if (esNuevo) {
      if (snap.exists()) throw new Error('Ya hay un árbol para esta familia. Recarga e intenta de nuevo.')
      tx.set(ref, { ...cuerpo, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
      return
    }
    if (!snap.exists()) throw new Error('El árbol ya no existe. Recarga e intenta de nuevo.')
    const guardada = Number(snap.data()?.version ?? 0)
    if (guardada !== arbol.version - 1) {
      throw new Error('Otra persona cambió el árbol. Recarga e intenta de nuevo.')
    }
    // `createdAt` y `createdBy` no se tocan: el merge los conserva.
    tx.set(ref, { ...cuerpo, updatedAt: serverTimestamp() }, { merge: true })
  })
  limpiarCacheArboles()
}
