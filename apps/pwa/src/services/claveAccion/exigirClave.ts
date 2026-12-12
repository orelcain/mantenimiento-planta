/**
 * exigirClave — pide la clave de la sesión antes de una escritura sensible
 * (borrar un repuesto, cambiar stock, editar la ficha).
 *
 * Por qué: en planta la PWA queda abierta con la sesión de administrador y los
 * técnicos la usan para buscar repuestos. Buscar y leer no cambian; guardar sí
 * pide la clave de quien tiene la sesión.
 *
 * Se llama desde los hooks y servicios que escriben (useRepuestoCrud, useBodega,
 * repuestosLink, repuestoActions), así cubre todas las pantallas que los usan.
 * Muestra un único <ReAuthConfirmDialog> (montado por <ClaveAccionHost/> en App);
 * si llegan varias escrituras a la vez, comparten el mismo diálogo.
 *
 * Si la persona cancela, rechaza con ClaveCanceladaError y no se escribe nada.
 */
import { create } from 'zustand'
import { auth } from '@/services/firebase'
import { claveVigente, type ConfirmacionClave } from './ventana'

export class ClaveCanceladaError extends Error {
  constructor() {
    super('No se guardó: falta confirmar con la clave.')
    this.name = 'ClaveCanceladaError'
  }
}

interface Espera {
  resolver: () => void
  rechazar: (e: Error) => void
}

interface ClaveAccionState {
  abierto: boolean
  motivo: string
  esperas: Espera[]
  ultima: ConfirmacionClave | null
  /** Lo llama el diálogo cuando la clave se verificó. */
  confirmar: () => void
  /** Lo llama el diálogo al cerrarse (cancelar, Esc, fuera). */
  cerrar: () => void
}

function uidActual(): string | null {
  return auth.currentUser?.uid ?? null
}

export const useClaveAccionStore = create<ClaveAccionState>((set, get) => ({
  abierto: false,
  motivo: '',
  esperas: [],
  ultima: null,
  confirmar: () => {
    const { esperas } = get()
    const uid = uidActual()
    set({ abierto: false, esperas: [], ultima: uid ? { uid, en: Date.now() } : null })
    esperas.forEach((e) => e.resolver())
  },
  cerrar: () => {
    // ReAuthConfirmDialog cierra (onOpenChange(false)) justo ANTES de llamar a
    // onConfirmed, en el mismo tick. Se espera un tick: si llegó la
    // confirmación, ya no hay esperas que rechazar.
    set({ abierto: false })
    setTimeout(() => {
      const { esperas, abierto } = get()
      if (abierto || esperas.length === 0) return
      set({ esperas: [] })
      esperas.forEach((e) => e.rechazar(new ClaveCanceladaError()))
    }, 0)
  },
}))

/**
 * Espera a que la persona confirme su clave. Resuelve al toque si la confirmó
 * hace poco (ver VENTANA_CLAVE_MS). `motivo` completa la frase
 * «Introduce tu contraseña {motivo}.»
 */
export function exigirClave(motivo = 'para guardar este cambio'): Promise<void> {
  const st = useClaveAccionStore.getState()
  const uid = uidActual()
  if (claveVigente(st.ultima, uid, Date.now())) {
    // Cada escritura protegida renueva la ventana.
    useClaveAccionStore.setState({ ultima: { uid: uid as string, en: Date.now() } })
    return Promise.resolve()
  }
  return new Promise<void>((resolver, rechazar) => {
    const actual = useClaveAccionStore.getState()
    useClaveAccionStore.setState({
      abierto: true,
      motivo: actual.abierto ? actual.motivo : motivo,
      esperas: [...actual.esperas, { resolver, rechazar }],
    })
  })
}

/** Para salir de la sesión o en pruebas: la próxima escritura vuelve a pedir la clave. */
export function olvidarClave(): void {
  useClaveAccionStore.setState({ ultima: null })
}
