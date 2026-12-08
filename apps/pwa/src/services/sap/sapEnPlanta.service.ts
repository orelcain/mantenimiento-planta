/**
 * «SAP en planta» en Firestore. Solo un administrador escribe (reglas):
 * - `sapLectorPedido/{puesto}`: el pedido (`pedidoEn` = hora del servidor, `accion`, `tcode` solo con 'pantalla').
 *   El lector lo toma en su próximo latido y lo vale 10 minutos. Las reglas aceptan un pedido por minuto por puesto.
 * - `sapLectorResultado/{docId}`: la respuesta del lector (la escribe la función de ingesta; lectura solo admin).
 *   docId = `${puesto}__pasivo` | `${puesto}__adjuntar` | `${puesto}__pantalla__${tcode}`.
 * - `sapLectorEstado/{puesto}`: el latido del lector (lo escribe la función; lectura solo admin).
 */
import { useEffect, useState } from 'react'
import { collection, doc, onSnapshot, serverTimestamp, setDoc } from '@/services/firestoreTracked'
import { auth, db } from '@/services/firebase'
import { useSesionFirebase } from '@/services/grader/graderDatosHasta'
import { aMs } from '@/services/grader/espejo/espejoEstado'
import {
  CATALOGO_SAP,
  PUESTO_POR_DEFECTO,
  aEstadoLectorSap,
  docIdResultadoSap,
  errorDeResultado,
  esTcodeDelCatalogo,
  type AccionSap,
  type EstadoLectorSap,
  type ResultadoSapDoc,
} from './sapEnPlanta'

export interface PedidoSap {
  /** `pedidoEn` del último pedido (ms reales), o `null` si no hay. */
  pedidoEnMs: number | null
  pedidoNombre: string | null
  accion: AccionSap | null
  tcode: string | null
}

const SIN_PEDIDO: PedidoSap = { pedidoEnMs: null, pedidoNombre: null, accion: null, tcode: null }

const ACCIONES: readonly string[] = ['pasivo', 'adjuntar', 'pantalla']

export function usePedidoSap(puesto: string): PedidoSap {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<PedidoSap>(SIN_PEDIDO)
  useEffect(() => {
    if (sesion !== 'con' || !puesto) return
    return onSnapshot(
      doc(db, 'sapLectorPedido', puesto),
      (s) => {
        const d = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null
        setV(d
          ? {
            pedidoEnMs: aMs(d.pedidoEn),
            pedidoNombre: typeof d.pedidoNombre === 'string' ? d.pedidoNombre : null,
            accion: typeof d.accion === 'string' && ACCIONES.includes(d.accion) ? (d.accion as AccionSap) : null,
            tcode: typeof d.tcode === 'string' ? d.tcode : null,
          }
          : SIN_PEDIDO)
      },
      () => setV(SIN_PEDIDO),
    )
  }, [puesto, sesion])
  return v
}

/** Respuesta del lector para una acción (y, en 'pantalla', un código). `null` si no hay documento o no aplica. */
export function useResultadoSap(puesto: string, accion: AccionSap, tcode?: string): ResultadoSapDoc | null {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<ResultadoSapDoc | null>(null)
  const docId = puesto ? docIdResultadoSap(puesto, accion, tcode) : null
  useEffect(() => {
    if (sesion !== 'con' || !docId) return
    return onSnapshot(
      doc(db, 'sapLectorResultado', docId),
      (s) => {
        if (!s.exists()) {
          setV(null)
          return
        }
        const d = s.data({ serverTimestamps: 'estimate' })
        setV({
          equipo: typeof d.equipo === 'string' ? d.equipo : '',
          puesto: typeof d.puesto === 'string' ? d.puesto : puesto,
          pedido: typeof d.pedido === 'string' ? d.pedido : '',
          accion: typeof d.accion === 'string' ? d.accion : accion,
          tcode: typeof d.tcode === 'string' ? d.tcode : '',
          json: typeof d.json === 'string' ? d.json : '',
          error: errorDeResultado(typeof d.error === 'string' ? d.error : '', typeof d.json === 'string' ? d.json : ''),
          consola: typeof d.consola === 'string' ? d.consola.slice(0, 400) : '',
          host: typeof d.host === 'string' ? d.host : '',
          recibidoMs: aMs(d.recibido),
        })
      },
      () => setV(null),
    )
  }, [docId, sesion, puesto, accion])
  return v
}

/** Estado del lector SAP (latido). Prefiere el puesto por defecto; si no está, el primero. `null` mientras no hay ninguno. */
export function useEstadoLectorSap(): EstadoLectorSap | null {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<EstadoLectorSap | null>(null)
  useEffect(() => {
    if (sesion !== 'con') return
    return onSnapshot(
      collection(db, 'sapLectorEstado'),
      (snap) => {
        const todos = snap.docs.map((d) => {
          const x = d.data({ serverTimestamps: 'estimate' })
          return aEstadoLectorSap(d.id, x, aMs(x.recibido))
        })
        setV(todos.find((e) => e.puesto === PUESTO_POR_DEFECTO) ?? todos[0] ?? null)
      },
      () => setV(null),
    )
  }, [sesion])
  return v
}

function quien(): { uid: string; nombre: string } {
  const u = auth.currentUser
  if (!u || u.isAnonymous) throw new Error('Inicia sesión para pedir SAP.')
  return { uid: u.uid, nombre: (u.displayName || u.email || '').slice(0, 60) }
}

/** Pide un reconocimiento de solo lectura. 'pantalla' exige un código del catálogo. */
export async function pedirSap(puesto: string, accion: AccionSap, tcode?: string): Promise<void> {
  if (accion === 'pantalla') {
    if (!tcode || !esTcodeDelCatalogo(tcode, CATALOGO_SAP)) throw new Error('Esa transacción no está en el catálogo de solo lectura.')
  }
  const u = quien()
  await setDoc(doc(db, 'sapLectorPedido', puesto), {
    pedidoPor: u.uid,
    pedidoNombre: u.nombre,
    pedidoEn: serverTimestamp(),
    accion,
    ...(accion === 'pantalla' ? { tcode: tcode!.toUpperCase() } : {}),
  })
}
