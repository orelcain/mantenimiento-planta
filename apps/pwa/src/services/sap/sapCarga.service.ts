/**
 * Cargas manuales de reportes SAP en Firestore. Solo la cuenta con permiso SAP (`puedeSap()` en firestore.rules).
 * - `sapCargas/{id}`: cabecera (reporte, archivo, datosAl, huella, estado 'subiendo' | 'lista').
 * - `sapCargas/{id}/partes/{0000}`: `{ n, json }`; json = JSON.stringify de un trozo de filas (texto, por los arrays anidados).
 * Orden: crear en 'subiendo' → escribir partes → update a 'lista'. Éxito solo cuando resuelve el update.
 */
import { useEffect, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type QueryDocumentSnapshot,
} from '@/services/firestoreTracked'
import { auth, db } from '@/services/firebase'
import { aMs } from '@/services/grader/espejo/espejoEstado'
import { filasDesdePartes, parteFilas, REPORTES_SAP, type CargaSap, type ReporteSap } from './sapCarga'

const COLECCION = 'sapCargas'
/** Tope de cargas que muestra la pantalla (las más nuevas). */
const LIMITE_CARGAS = 100

export interface NuevaCarga {
  reporte: ReporteSap
  archivo: string
  hoja: string
  columnas: string[]
  filas: string[][]
  datosAl: string
  huella: string
}

export type ResultadoSubida = { ok: true; id: string } | { ok: false; motivo: 'duplicada' }

export const MENSAJE_DUPLICADA = 'Este archivo ya está cargado.'

/** Sube una carga completa. Antes revisa que no exista otra 'lista' con la misma huella. */
export async function subirCarga(
  carga: NuevaCarga,
  progreso?: (parte: number, total: number) => void,
): Promise<ResultadoSubida> {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Inicia sesión como administrador para subir un archivo.')
  if (!(REPORTES_SAP as readonly string[]).includes(carga.reporte)) throw new Error('El tipo de reporte no es válido.')

  const duplicadas = await getDocs(
    query(collection(db, COLECCION), where('huella', '==', carga.huella), where('estado', '==', 'lista'), limit(1)),
  )
  if (!duplicadas.empty) return { ok: false, motivo: 'duplicada' }

  const partes = parteFilas(carga.filas)
  const ref = doc(collection(db, COLECCION))
  await setDoc(ref, {
    reporte: carga.reporte,
    archivo: carga.archivo,
    hoja: carga.hoja,
    columnas: carga.columnas,
    totalFilas: carga.filas.length,
    totalPartes: partes.length,
    huella: carga.huella,
    datosAl: carga.datosAl,
    subidaPor: uid,
    subidaEn: serverTimestamp(),
    estado: 'subiendo',
  })

  for (let i = 0; i < partes.length; i++) {
    progreso?.(i + 1, partes.length)
    await setDoc(doc(db, COLECCION, ref.id, 'partes', String(i).padStart(4, '0')), {
      n: i,
      json: JSON.stringify(partes[i]),
    })
  }

  await updateDoc(ref, { estado: 'lista' })
  return { ok: true, id: ref.id }
}

/**
 * Lee todas las filas de una carga 'lista' (partes ordenadas por `n`). Lanza error si la carga está incompleta.
 */
export async function leerFilasCarga(carga: CargaSap): Promise<string[][]> {
  const snap = await getDocs(collection(db, COLECCION, carga.id, 'partes'))
  const partes = snap.docs.map((d) => {
    const x = d.data() as Record<string, unknown>
    return { n: typeof x.n === 'number' ? x.n : -1, json: typeof x.json === 'string' ? x.json : '' }
  })
  return filasDesdePartes(carga, partes)
}

/**
 * Filas de una carga, con cargando/error. Relee SOLO si cambia el id de la carga; una respuesta vieja
 * (de otra carga, o de antes de desmontar) se descarta.
 */
export function useFilasCarga(carga: CargaSap | null): { filas: string[][] | null; cargando: boolean; error: string | null } {
  const id = carga?.id ?? null
  const [resultado, setResultado] = useState<{ id: string; filas: string[][] | null; error: string | null } | null>(null)
  useEffect(() => {
    if (!carga) return
    let activo = true
    // Relee solo al cambiar el id: el objeto `carga` cambia en cada snapshot y no debe disparar lecturas.
    leerFilasCarga(carga).then(
      (filas) => {
        if (activo) setResultado({ id: carga.id, filas, error: null })
      },
      (e: unknown) => {
        if (activo) setResultado({ id: carga.id, filas: null, error: e instanceof Error ? e.message : 'No pude leer la carga.' })
      },
    )
    return () => {
      activo = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- relee solo al cambiar el id (ver arriba)
  }, [id])
  if (!carga) return { filas: null, cargando: false, error: null }
  if (resultado === null || resultado.id !== carga.id) return { filas: null, cargando: true, error: null }
  return { filas: resultado.filas, cargando: false, error: resultado.error }
}

function aCarga(d: QueryDocumentSnapshot): CargaSap {
  const x = d.data() as Record<string, unknown>
  return {
    id: d.id,
    reporte: x.reporte as ReporteSap,
    archivo: typeof x.archivo === 'string' ? x.archivo : '',
    hoja: typeof x.hoja === 'string' ? x.hoja : '',
    columnas: Array.isArray(x.columnas) ? (x.columnas as string[]) : [],
    totalFilas: typeof x.totalFilas === 'number' ? x.totalFilas : 0,
    totalPartes: typeof x.totalPartes === 'number' ? x.totalPartes : 0,
    huella: typeof x.huella === 'string' ? x.huella : '',
    datosAl: typeof x.datosAl === 'string' ? x.datosAl : '',
    subidaPor: typeof x.subidaPor === 'string' ? x.subidaPor : '',
    subidaEnMs: aMs(x.subidaEn),
    estado: x.estado === 'lista' ? 'lista' : 'subiendo',
  }
}

/** Cargas más nuevas (hasta 100). `subidaEnMs` llega null mientras la escritura local está pendiente. */
export function useCargasSap(): { cargas: CargaSap[] | null; error: string | null } {
  const [estado, setEstado] = useState<{ cargas: CargaSap[] | null; error: string | null }>({ cargas: null, error: null })
  useEffect(() => {
    return onSnapshot(
      query(collection(db, COLECCION), orderBy('subidaEn', 'desc'), limit(LIMITE_CARGAS)),
      (snap) => setEstado({ cargas: snap.docs.map(aCarga), error: null }),
      () => setEstado({ cargas: null, error: 'No pude leer las cargas. Revisa tu conexión y tu permiso SAP.' }),
    )
  }, [])
  return estado
}

/** Borra las partes y después la cabecera. Sirve también para cargas que quedaron en 'subiendo'. */
export async function borrarCarga(id: string): Promise<void> {
  const partes = await getDocs(collection(db, COLECCION, id, 'partes'))
  const refs = partes.docs.map((d) => d.ref)
  for (let i = 0; i < refs.length; i += 400) {
    const lote = writeBatch(db)
    refs.slice(i, i + 400).forEach((r) => lote.delete(r))
    await lote.commit()
  }
  await deleteDoc(doc(db, COLECCION, id))
}
