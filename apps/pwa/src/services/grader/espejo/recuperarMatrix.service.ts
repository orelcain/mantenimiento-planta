/**
 * «Recuperar Matrix a distancia» (lector e1.12) en Firestore. Solo un administrador escribe (reglas):
 * - `graderEspejoRecuperar/{linea}`: el pedido manual (`pedidoEn` = hora del servidor, `cerrar` = permiso de cerrar y
 *   abrir Matrix si no responde). La función de ingesta se lo pasa al lector en su próximo envío y le da 1 hora de vida.
 * - `graderEspejoRecuperarAuto/{linea}`: la regla «Recuperar solo» (`minutos` 0 = apagada, o de 10 a 120).
 * Las reglas aceptan un pedido por minuto por línea.
 */
import { useEffect, useState } from 'react'
import { doc, onSnapshot, serverTimestamp, setDoc } from '@/services/firestoreTracked'
import { auth, db } from '../../firebase'
import { useSesionFirebase } from '../graderDatosHasta'
import { aMs } from './espejoEstado'
import { minutosAutoValidos } from './recuperarMatrix'

export interface PedidoRecuperar {
  /** `pedidoEn` del último pedido (ms reales), o `null` si no hay. */
  pedidoEnMs: number | null
  pedidoNombre: string | null
  cerrar: boolean
}

const SIN_PEDIDO: PedidoRecuperar = { pedidoEnMs: null, pedidoNombre: null, cerrar: false }

export function usePedidoRecuperar(linea: string): PedidoRecuperar {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<PedidoRecuperar>(SIN_PEDIDO)
  useEffect(() => {
    if (sesion !== 'con' || !linea) return
    return onSnapshot(
      doc(db, 'graderEspejoRecuperar', linea),
      (s) => {
        const d = s.exists() ? s.data({ serverTimestamps: 'estimate' }) : null
        setV(d
          ? { pedidoEnMs: aMs(d.pedidoEn), pedidoNombre: typeof d.pedidoNombre === 'string' ? d.pedidoNombre : null, cerrar: d.cerrar === true }
          : SIN_PEDIDO)
      },
      () => setV(SIN_PEDIDO),
    )
  }, [linea, sesion])
  return v
}

/** Minutos de la regla «Recuperar solo»; `null` mientras se lee, `0` apagada. */
export function useRecuperarAuto(linea: string): number | null {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<number | null>(null)
  useEffect(() => {
    if (sesion !== 'con' || !linea) return
    return onSnapshot(
      doc(db, 'graderEspejoRecuperarAuto', linea),
      (s) => {
        const m = s.exists() ? s.data()?.minutos : 0
        setV(typeof m === 'number' && Number.isInteger(m) ? m : 0)
      },
      () => setV(0),
    )
  }, [linea, sesion])
  return v
}

function quien(): { uid: string; nombre: string } {
  const u = auth.currentUser
  if (!u || u.isAnonymous) throw new Error('Inicia sesión para recuperar Matrix.')
  return { uid: u.uid, nombre: (u.displayName || u.email || '').slice(0, 60) }
}

/** «Recuperar Matrix»: `cerrar` solo si la persona marcó «Si no responde o «Informes» no abre, cerrarlo y abrirlo». */
export async function pedirRecuperarMatrix(linea: string, cerrar: boolean): Promise<void> {
  const u = quien()
  await setDoc(doc(db, 'graderEspejoRecuperar', linea), {
    pedidoPor: u.uid,
    pedidoNombre: u.nombre,
    pedidoEn: serverTimestamp(),
    cerrar: cerrar === true,
  })
}

/** «Recuperar solo»: 0 apaga la regla; si no, de 10 a 120 minutos. */
export async function guardarRecuperarAuto(linea: string, minutos: number): Promise<void> {
  if (minutos !== 0 && !minutosAutoValidos(minutos)) throw new Error('Los minutos van de 10 a 120.')
  const u = quien()
  await setDoc(doc(db, 'graderEspejoRecuperarAuto', linea), {
    pedidoPor: u.uid,
    pedidoNombre: u.nombre,
    pedidoEn: serverTimestamp(),
    minutos,
  })
}
