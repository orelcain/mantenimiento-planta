/**
 * Versión del lector SAP (lógica pura, sin Firestore). Fork de `espejoVersionLogica.ts` con la forma propia del lector SAP:
 * `s<mayor>.<menor>` (p. ej. `s1.0`). El instalador trae `$VERSION = 's1.0'` y la marca `$ALTA = '@@ALTA@@'`.
 */
export { instaladorConAlta } from '@/services/grader/espejo/espejoVersionLogica'

/** Vigencia del código de alta: lo que tarda el admin en pegarlo en el PC de planta. */
export const VIGENCIA_ALTA_MIN = 25

const RX_VERSION_EN_LECTOR = /^\$VERSION = '(s[0-9.]+)'\r?$/m
const RX_VERSION_VALIDA = /^s\d{1,2}\.\d{1,2}$/

/** Versión que declara el lector (`s<mayor>.<menor>`), o `null` si no trae una válida. */
export function versionDeLectorSap(texto: string): string | null {
  const v = RX_VERSION_EN_LECTOR.exec(texto)?.[1]
  if (!v) return null
  return RX_VERSION_VALIDA.test(v) ? v : null
}

/** Formato válido de una versión publicable del lector SAP. */
export function esVersionSapValida(version: string): boolean {
  return RX_VERSION_VALIDA.test(version)
}
