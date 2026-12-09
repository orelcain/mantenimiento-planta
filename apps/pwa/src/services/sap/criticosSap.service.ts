/**
 * Decisiones de Orel sobre repuestos críticos: `sapRepuestosCriticos/{material}`.
 * Lectura con sesión iniciada; escritura solo admin (reglas). Solo se guarda el uid, nunca un nombre.
 */
import { useEffect, useState } from 'react'
import { collection, deleteDoc, doc, onSnapshot, serverTimestamp, setDoc } from '@/services/firestoreTracked'
import { auth, db } from '@/services/firebase'

const COLECCION = 'sapRepuestosCriticos'
export const PLAZO_MAXIMO = 730
export const MINIMO_MAXIMO = 9999

export type DecisionCritico = 'critico' | 'descartado'
/** De dónde salió: la bandeja de candidatos o agregado a mano (repuesto de seguro sin consumo). */
export type OrigenCritico = 'candidato' | 'seguro'

export interface CriticoGuardado {
  material: string
  decision: DecisionCritico
  origen: OrigenCritico
  descripcion: string
  /** Plazo de entrega en días, ingresado a mano hasta tener el de SAP. */
  plazoDias: number | null
  stockMinimo: number | null
  decididoEnMs: number | null
}

const entero = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null

function desdeDoc(id: string, d: Record<string, unknown>): CriticoGuardado | null {
  if (d.decision !== 'critico' && d.decision !== 'descartado') return null
  const ts = d.decididoEn as { toMillis?: () => number } | undefined
  return {
    material: id,
    decision: d.decision,
    origen: d.origen === 'seguro' ? 'seguro' : 'candidato',
    descripcion: typeof d.descripcion === 'string' ? d.descripcion : '',
    plazoDias: entero(d.plazoDias, PLAZO_MAXIMO),
    stockMinimo: entero(d.stockMinimo, MINIMO_MAXIMO),
    decididoEnMs: ts?.toMillis?.() ?? null,
  }
}

/** Todas las decisiones, en vivo. null mientras carga. */
export function useCriticosGuardados(): { guardados: Map<string, CriticoGuardado> | null; error: string | null } {
  const [guardados, setGuardados] = useState<Map<string, CriticoGuardado> | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(
    () =>
      onSnapshot(
        collection(db, COLECCION),
        (s) => {
          const m = new Map<string, CriticoGuardado>()
          for (const d of s.docs) {
            const c = desdeDoc(d.id, d.data())
            if (c) m.set(d.id, c)
          }
          setGuardados(m)
        },
        (e) => setError(e.message),
      ),
    [],
  )
  return { guardados, error }
}

export interface NuevaDecision {
  material: string
  decision: DecisionCritico
  origen: OrigenCritico
  descripcion: string
  plazoDias: number | null
  stockMinimo: number | null
}

export async function guardarDecision(n: NuevaDecision): Promise<void> {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Inicia sesión como administrador para guardar.')
  if (!/^[0-9A-Za-z_-]{1,40}$/.test(n.material)) throw new Error('Código de material inválido.')
  // Firestore no acepta undefined: todo campo va con valor o null.
  await setDoc(doc(db, COLECCION, n.material), {
    decision: n.decision,
    origen: n.origen,
    descripcion: n.descripcion.slice(0, 120),
    plazoDias: entero(n.plazoDias, PLAZO_MAXIMO),
    stockMinimo: entero(n.stockMinimo, MINIMO_MAXIMO),
    decididoPor: uid,
    decididoEn: serverTimestamp(),
  })
}

/** Vuelve el repuesto a «Por confirmar». */
export async function deshacerDecision(material: string): Promise<void> {
  await deleteDoc(doc(db, COLECCION, material))
}
