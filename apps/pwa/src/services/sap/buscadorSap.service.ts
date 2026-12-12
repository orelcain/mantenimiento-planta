/**
 * Lecturas del buscador de «SAP en planta». Solo lee: no escribe nada en Firestore.
 * - Catálogo de repuestos de la PWA: el índice liviano `repuestosIndice/sap` (el mismo de la bitácora, ya en caché).
 * - Bitácora: los eventos con repuestos desde el 01-01 del año, UNA lectura por sesión y solo al abrir el buscador.
 * - Bodega de la PWA: `bodega/{sap}` del repuesto abierto (una lectura).
 * - Ficha del repuesto en la PWA: `repuestos/{sap}` del repuesto abierto, por las máquinas donde va y su mínimo.
 */
import { useEffect, useState } from 'react'
import { collection, doc, getDoc, getDocs, limit, orderBy, query, where } from '@/services/firestoreTracked'
import { db } from '@/services/firebase'
import { BITACORA_COLECCION, BITACORA_PLANTA } from '@/config/bitacora'
import { fuenteRepuestosFirestore } from '@/services/bitacora/repuestosFirestore'
import type { DatoBodega } from '@/services/bitacora/repuestosBitacora'
import { fechaLocal } from '@/services/bitacora/turnoMantencion'
import { useSesionFirebase } from '@/services/grader/graderDatosHasta'
import type { EventoParaFicha, MaterialCatalogo } from './buscadorSap'

/** Mismo techo que el Historial de la bitácora: una temporada cargada no se lee entera. */
const TOPE_EVENTOS = 1500

export type Lectura<T> = { estado: 'cargando' } | { estado: 'listo'; datos: T } | { estado: 'error'; mensaje: string }

/** Catálogo de la PWA para buscar por nombre común. Si falla, el buscador sigue con lo de SAP. */
export function useCatalogoPwa(pedir: boolean): Lectura<readonly MaterialCatalogo[]> {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<Lectura<readonly MaterialCatalogo[]>>({ estado: 'cargando' })
  useEffect(() => {
    if (!pedir || sesion !== 'con') return
    let vivo = true
    fuenteRepuestosFirestore
      .todos()
      .then((lista) => vivo && setV({ estado: 'listo', datos: lista }))
      .catch(() => vivo && setV({ estado: 'error', mensaje: 'No pude leer el catálogo de repuestos de la PWA.' }))
    return () => {
      vivo = false
    }
  }, [pedir, sesion])
  return v
}

let cacheEventos: { desde: string; promesa: Promise<EventoParaFicha[]> } | null = null

function leeEventos(desde: string): Promise<EventoParaFicha[]> {
  if (cacheEventos?.desde === desde) return cacheEventos.promesa
  const promesa = getDocs(
    query(
      collection(db, BITACORA_COLECCION),
      where('fechaTurno', '>=', desde),
      where('fechaTurno', '<=', fechaLocal(new Date())),
      orderBy('fechaTurno', 'desc'),
      limit(TOPE_EVENTOS),
    ),
  )
    .then((snap) =>
      snap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as EventoParaFicha & { plantId?: string })
        .filter((e) => e.plantId === BITACORA_PLANTA.id && (e.repuestos?.length ?? 0) > 0),
    )
    .catch((e: unknown) => {
      cacheEventos = null
      throw e
    })
  cacheEventos = { desde, promesa }
  return promesa
}

/** Eventos de la bitácora con repuestos desde `desde` (AAAA-MM-DD). */
export function useEventosConRepuestos(pedir: boolean, desde: string | null): Lectura<readonly EventoParaFicha[]> {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<Lectura<readonly EventoParaFicha[]>>({ estado: 'cargando' })
  useEffect(() => {
    if (!pedir || !desde || sesion !== 'con') return
    let vivo = true
    leeEventos(desde)
      .then((lista) => vivo && setV({ estado: 'listo', datos: lista }))
      .catch(() => vivo && setV({ estado: 'error', mensaje: 'No pude leer la bitácora: no se sabe quién hizo cada cambio.' }))
    return () => {
      vivo = false
    }
  }, [pedir, desde, sesion])
  return v
}

/** Ubicación y stock de la bodega de la PWA para un código. `undefined` mientras lee; `null` si no está. */
export function useBodegaPwa(codigo: string | null): DatoBodega | null | undefined {
  const [v, setV] = useState<{ codigo: string; dato: DatoBodega | null } | null>(null)
  useEffect(() => {
    if (!codigo) return
    let vivo = true
    fuenteRepuestosFirestore
      .bodegaDe([codigo])
      .then((m) => vivo && setV({ codigo, dato: m.get(codigo) ?? null }))
      .catch(() => vivo && setV({ codigo, dato: null }))
    return () => {
      vivo = false
    }
  }, [codigo])
  return v && v.codigo === codigo ? v.dato : undefined
}

/** Lo que la ficha de Repuestos de la PWA agrega: dónde va y su stock mínimo. */
export interface RepuestoPwa {
  /** Códigos SAP de los equipos donde va (denormalizado en la ficha). */
  equipos: string[]
  stockMinimo: number | null
}

/** Ficha `repuestos/{codigo}` de la PWA. `undefined` mientras lee; `null` si no está o no se pudo leer. */
export function useRepuestoPwa(codigo: string | null): RepuestoPwa | null | undefined {
  const [v, setV] = useState<{ codigo: string; dato: RepuestoPwa | null } | null>(null)
  useEffect(() => {
    if (!codigo) return
    let vivo = true
    const desde = (d: Record<string, unknown>): RepuestoPwa => ({
      equipos: Array.isArray(d.equiposCodigos) ? d.equiposCodigos.map((x) => String(x ?? '').trim()).filter(Boolean) : [],
      stockMinimo: typeof d.stockMinimo === 'number' ? d.stockMinimo : null,
    })
    // El id del documento ES el código SAP cuando existe; si no, se busca por el campo.
    getDoc(doc(db, 'repuestos', codigo))
      .then(async (snap) => {
        if (snap.exists()) return desde(snap.data())
        const q = await getDocs(query(collection(db, 'repuestos'), where('codigoSAP', '==', codigo), limit(1)))
        const d = q.docs[0]
        return d ? desde(d.data()) : null
      })
      .then((dato) => vivo && setV({ codigo, dato }))
      .catch(() => vivo && setV({ codigo, dato: null }))
    return () => {
      vivo = false
    }
  }, [codigo])
  return v && v.codigo === codigo ? v.dato : undefined
}
