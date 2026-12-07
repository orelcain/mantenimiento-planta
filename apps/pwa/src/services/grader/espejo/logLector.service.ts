/**
 * Log del lector a distancia (lector e1.16.1) en Firestore. Solo un administrador lee y escribe (reglas):
 * - `graderEspejoPedidoLog/{linea}`: el pedido (`pedidoEn` = hora del servidor, `hasta` '' o 'AAAA-MM-DD HH:MM').
 * - `graderEspejoLog/{linea}`: la respuesta del lector (solo la escribe la función de ingesta).
 */
import { useEffect, useState } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from '@/services/firestoreTracked'
import { auth, db } from '../../firebase'
import { useSesionFirebase } from '../graderDatosHasta'
import { aMs } from './espejoEstado'
import type { RespuestaLog } from './logLector'

export function usePedidoLog(linea: string): number | null {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<number | null>(null)
  useEffect(() => {
    if (sesion !== 'con' || !linea) return
    return onSnapshot(
      doc(db, 'graderEspejoPedidoLog', linea),
      (s) => setV(s.exists() ? aMs(s.data({ serverTimestamps: 'estimate' }).pedidoEn) : null),
      () => setV(null),
    )
  }, [linea, sesion])
  return v
}

export function useRespuestaLog(linea: string): RespuestaLog | null {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<RespuestaLog | null>(null)
  useEffect(() => {
    if (sesion !== 'con' || !linea) return
    return onSnapshot(
      doc(db, 'graderEspejoLog', linea),
      (s) => {
        const d = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null
        setV(d && typeof d.pedido === 'string'
          ? {
              pedido: d.pedido,
              hasta: typeof d.hasta === 'string' ? d.hasta : '',
              lineas: Array.isArray(d.lineas) ? d.lineas.filter((x: unknown): x is string => typeof x === 'string') : [],
              recibidoMs: aMs(d.recibido),
            }
          : null)
      },
      () => setV(null),
    )
  }, [linea, sesion])
  return v
}

/** «Pedir log»: `hasta` '' (hasta ahora) o 'AAAA-MM-DD HH:MM' en hora de planta. Un pedido por minuto. */
export async function pedirLog(linea: string, hasta: string): Promise<void> {
  const u = auth.currentUser
  if (!u || u.isAnonymous) throw new Error('Inicia sesión para pedir el log.')
  await setDoc(doc(db, 'graderEspejoPedidoLog', linea), {
    pedidoPor: u.uid,
    pedidoNombre: (u.displayName || u.email || '').slice(0, 60),
    pedidoEn: serverTimestamp(),
    hasta,
  })
}
