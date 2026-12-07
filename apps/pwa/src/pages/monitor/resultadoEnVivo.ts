import { adelanteAtras, int } from './ejeTurno'

/**
 * «Resultado del turno» con el turno EN CURSO (Orel, 07-12): la proyección al cierre, la misma de «Ritmo en vivo», y no lo hecho menos
 * la meta completa (a media mañana eso siempre parece un atraso). null sin proyección.
 */
export function resultadoEnVivo(a: { proyeccion: number | null; meta: number | null; detenida: boolean; aHora: number | null }): { n: string; u: string; contraMeta: string; aEstaHora: string | null; dif: number | null; pausa: boolean } | null {
  if (a.proyeccion == null || !Number.isFinite(a.proyeccion)) return null
  const meta = a.meta != null && a.meta > 0 ? a.meta : null
  const dif = meta != null && !a.detenida ? Math.round(a.proyeccion) - meta : null
  return {
    n: a.detenida ? 'en pausa' : int(a.proyeccion),
    u: a.detenida ? 'línea detenida' : 'pz al cierre',
    contraMeta: meta == null ? 'Sin meta del turno' : dif == null ? `Meta ${int(meta)}` : dif === 0 ? `en la meta de ${int(meta)}` : `${adelanteAtras(dif)} de la meta ${int(meta)}`,
    aEstaHora: a.aHora != null ? `a esta hora ${adelanteAtras(a.aHora)}` : null,
    dif,
    pausa: a.detenida,
  }
}
