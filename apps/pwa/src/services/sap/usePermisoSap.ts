/**
 * Permiso de SAP: solo la cuenta con documento `sapLectorPermisos/{uid}` (se crea a mano en la consola de Firebase).
 * La barrera real son las reglas de Firestore; esto solo evita mostrar lo que igual sería rechazado.
 */
import { useEffect, useState } from 'react'
import { doc, getDoc } from '@/services/firestoreTracked'
import { auth, db } from '@/services/firebase'
import { useSesionFirebase } from '@/services/grader/graderDatosHasta'

export type PermisoSap = 'cargando' | 'si' | 'no'

export function usePermisoSap(): PermisoSap {
  const sesion = useSesionFirebase()
  const [v, setV] = useState<PermisoSap>('cargando')
  useEffect(() => {
    const uid = auth.currentUser?.uid
    if (sesion !== 'con' || !uid) return
    let vivo = true
    getDoc(doc(db, 'sapLectorPermisos', uid)).then(
      (s) => { if (vivo) setV(s.exists() ? 'si' : 'no') },
      () => { if (vivo) setV('no') },
    )
    return () => { vivo = false }
  }, [sesion])
  return v
}
