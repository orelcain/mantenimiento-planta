/**
 * SOLO DESARROLLO (Orel, 09-12-2026): ver el detalle por pieza del P0 con piezas REALES antes de desplegar el servidor.
 *
 * Con `?p0local=1` en la URL y `vite dev`, el `p0Grader` del turno mostrado se reemplaza ENTERO (los índices de `cod` deben salir
 * del mismo cálculo) por el de `apps/pwa/dev-data/p0-local.json`, que deja `node scripts/exportar-p0-local.cjs <token> "<inicio>"`
 * con el mismo empaquetado del servidor. Solo si el `shiftDocId` del JSON es el del turno mostrado. Sin el parámetro, o en el build
 * (`import.meta.env.DEV` es false y el bloque se elimina), devuelve el mismo `p0`.
 */
import { useEffect, useState } from 'react'
import type { P0Grader } from './p0Grader'

/** `historial`: los turnos del `history` recalculados con el mismo empaquetado (para las conjeturas de la ficha). */
export interface HistorialLocal { shiftDocId: string; p0Grader: P0Grader | null }
interface P0LocalJson { shiftDocId: string; p0Grader: P0Grader; historial?: HistorialLocal[] }
/** El turno del último aviso de «JSON de otro turno», para no repetirlo en cada render. */
let avisado = ''

/** ¿La URL pide el P0 local? Solo en desarrollo. */
const pedido = (): boolean => import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('p0local') === '1'

export function useP0Local<T extends { p0Grader?: P0Grader; historialLocal?: HistorialLocal[] } | null>(p0: T, turno: string): T {
  const [local, setLocal] = useState<P0LocalJson | null>(null)
  useEffect(() => {
    if (!pedido()) return
    let vivo = true
    fetch(`${import.meta.env.BASE_URL}dev-data/p0-local.json`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: P0LocalJson | null) => {
        if (!vivo) return
        if (j?.p0Grader && j.shiftDocId) setLocal(j)
        // eslint-disable-next-line no-console -- solo desarrollo: dice por qué no se ve el P0 local
        else console.warn('[p0local] Falta apps/pwa/dev-data/p0-local.json: corre node scripts/exportar-p0-local.cjs <token> "<inicio>"')
      })
      // eslint-disable-next-line no-console -- solo desarrollo
      .catch(() => console.warn('[p0local] No se pudo leer dev-data/p0-local.json'))
    return () => { vivo = false }
  }, [])
  if (!import.meta.env.DEV || !p0 || !local) return p0
  if (local.shiftDocId !== turno) {
    // eslint-disable-next-line no-console -- solo desarrollo: el JSON es de otro turno
    if (avisado !== turno) console.warn(`[p0local] El JSON es de «${local.shiftDocId}» y el monitor muestra «${turno}»: no se reemplaza.`)
    avisado = turno
    return p0
  }
  return { ...p0, p0Grader: local.p0Grader, ...(local.historial ? { historialLocal: local.historial } : {}) }
}
