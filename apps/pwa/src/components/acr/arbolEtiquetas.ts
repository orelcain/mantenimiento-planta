/** Etiquetas y colores de la barrera del árbol de fallas. Compartidos por la etapa 1 y la 2. */
import type { EstadoBarrera } from '@/services/acr/arbolFallas'

export const ETIQUETA_BARRERA: Record<EstadoBarrera, string> = {
  sin: 'Sin barrera',
  pendiente: 'Barrera pendiente',
  con: 'Con barrera',
}

/** Colores semánticos de texto (los mismos de la Pill: crítico, advertencia, ok). */
export const CLASE_BARRERA: Record<EstadoBarrera, string> = {
  sin: 'text-ink-crit',
  pendiente: 'text-ink-warn',
  con: 'text-ink-ok',
}
