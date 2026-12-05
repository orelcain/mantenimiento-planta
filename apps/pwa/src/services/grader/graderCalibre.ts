/**
 * Normalización de calibre del Z2, sin dependencias de Excel ni de Firebase: la usan el parser del Excel y el
 * resumen del Grader que corre también en el servidor (`functions/lib/resumenGraderPublico.cjs`).
 */
import type { CalibreRange } from './types'

/** Quita tildes, trim, lowercase */
function norm(s: unknown): string {
  if (s == null) return ''
  return String(s)
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/** Nombre canónico del programa 12+ del Z2 (el mismo que la config de rangos de la app). */
export const CALIBRE_12_UP: CalibreRange = '12-UP lb'

/** Normaliza calibre a CalibreRange.
 * Soporta formatos: "6-8", "6-8 lb", "HG 6-8", "HG6-8",
 * "10-UP", "12-UP", "12", "10", "Fuera de Rango", "fuera rango", etc.
 * Medido 08-09 sobre febrero: el Z2 etiqueta "10" (4,6–6,3 kg = 10 y más) y
 * "12" (5,5–7,2 kg = 12 y más); hoy la G12 salía "Other" con 5,9–6,8 kg.
 */
export function normalizeCalibre(v: unknown): CalibreRange {
  const raw = norm(v)
  if (!raw) return 'Other'

  // "Fuera de Rango" / "Out of Range" → Other (special value kept in raw)
  if (raw.includes('fuera') && raw.includes('rango')) return 'Other'
  if (raw.includes('out') && raw.includes('range')) return 'Other'

  const s = raw.replace(/\s+/g, '').replace('–', '-').replace('—', '-')
  // Strip "HG" / "hg" prefix (e.g. "HG 6-8" → "6-8")
  const stripped = s.replace(/^hg/i, '')

  // "10-UP", "12-Up", "N-UP", "10+", "12-mas": desde 12 es el programa 12+; antes, 10-12.
  const up = stripped.match(/^(\d+)\s*-?\s*(up|mas|\+)/i)
  if (up) return Number(up[1]) >= 12 ? CALIBRE_12_UP : '10-12 lb'
  if (/10\s*-\s*12/.test(stripped)) return '10-12 lb'
  // E.g. "6-8", "6-8 lb", "6-8lb"
  const m = stripped.match(/(\d+)\s*-\s*(\d+)/)
  if (m) {
    const lb = `${m[1]}-${m[2]} lb`
    const valid: CalibreRange[] = ['0-2 lb', '2-4 lb', '4-6 lb', '6-8 lb', '8-10 lb', '10-12 lb']
    return valid.includes(lb as CalibreRange) ? (lb as CalibreRange) : 'Other'
  }
  // Un número solo: "12" = 12 y más, "10" = 10 y más (10-12 en la app).
  const solo = stripped.match(/^(\d+)(lb)?$/)
  if (solo) return Number(solo[1]) >= 12 ? CALIBRE_12_UP : Number(solo[1]) >= 10 ? '10-12 lb' : 'Other'
  return 'Other'
}
