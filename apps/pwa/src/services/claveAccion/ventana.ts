/**
 * Ventana de gracia de la clave por acción (lógica pura, probada).
 *
 * Tras confirmar la clave, las escrituras protegidas de los siguientes
 * VENTANA_CLAVE_MS no la vuelven a pedir: una acción que guarda varias cosas
 * (fusionar un despiece, la carga rápida fila por fila) pide la clave una vez.
 * Cada escritura protegida renueva la ventana; si el equipo queda quieto ese
 * tiempo, la próxima vuelve a pedirla. Si cambia el usuario, se pide siempre.
 */
export const VENTANA_CLAVE_MS = 2 * 60 * 1000

export interface ConfirmacionClave {
  uid: string
  en: number
}

export function claveVigente(
  ultima: ConfirmacionClave | null,
  uidActual: string | null | undefined,
  ahora: number,
  ventanaMs: number = VENTANA_CLAVE_MS,
): boolean {
  if (!ultima || !uidActual) return false
  if (ultima.uid !== uidActual) return false
  const transcurrido = ahora - ultima.en
  return transcurrido >= 0 && transcurrido < ventanaMs
}
