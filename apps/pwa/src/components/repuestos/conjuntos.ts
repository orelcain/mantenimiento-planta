/**
 * Conjunto → partes (lista de materiales) de los repuestos.
 *
 * Un conjunto (p. ej. el prisma montado de la BAADER 142 o el pusher de Knuro) se compra con
 * su SAP; sus partes tienen nº de fabricante y a veces SAP propio. La relación vive en el
 * CONJUNTO (`partes`: códigos de fabricante o SAP), porque una parte puede ir en varios
 * conjuntos (el tornillo 30810612 va en los tres prismas) y un conjunto puede ser parte de otro.
 *
 * Fuentes: el registro 3D (`data/modelos3d.ts`, variante → conjunto y partes) y el campo
 * `partes` del repuesto en Firestore. Lógica pura: el hub la evalúa sobre las filas cargadas.
 */
import { MODELOS_3D, normalizarParte } from '@/data/modelos3d'

export interface FilaBom {
  rowKey: string
  codigoSAP: string
  codigoFabricante: string
  textoBreve: string
  partes?: string[]
}

const codigos = (f: Pick<FilaBom, 'codigoSAP' | 'codigoFabricante'>): string[] =>
  [normalizarParte(f.codigoFabricante), normalizarParte(f.codigoSAP)].filter(Boolean)

/** Código normalizado del conjunto → códigos normalizados de sus partes. */
export function mapaDePartes(filas: readonly FilaBom[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>()
  const sumar = (conjunto: string, partes: readonly string[]) => {
    if (!conjunto) return
    const s = m.get(conjunto) ?? new Set<string>()
    for (const p of partes) { const n = normalizarParte(p); if (n && n !== conjunto) s.add(n) }
    if (s.size) m.set(conjunto, s)
  }
  for (const modelo of MODELOS_3D) for (const v of modelo.variantes) sumar(normalizarParte(v.conjunto), Object.values(v.partes).flat())
  for (const f of filas) if (f.partes?.length) for (const c of codigos(f)) sumar(c, f.partes)
  return m
}

/** Conjuntos que llevan esta fila, y partes de esta fila si es un conjunto (filas cargadas, sin repetir). */
export function relacionConjunto<F extends FilaBom>(fila: F, filas: readonly F[], mapa: Map<string, Set<string>>): { conjuntos: F[]; partes: F[] } {
  const porCodigo = new Map<string, F[]>()
  for (const f of filas) for (const c of codigos(f)) porCodigo.set(c, [...(porCodigo.get(c) ?? []), f])
  const propios = new Set(codigos(fila))
  const resolver = (cods: Iterable<string>): F[] => {
    const vistos = new Map<string, F>()
    for (const c of cods) for (const f of porCodigo.get(c) ?? []) if (f.rowKey !== fila.rowKey) vistos.set(f.rowKey, f)
    return [...vistos.values()]
  }
  const partes = resolver([...propios].flatMap((c) => [...(mapa.get(c) ?? [])]))
  const conjuntos = resolver([...mapa.entries()].filter(([, ps]) => [...propios].some((c) => ps.has(c))).map(([k]) => k))
  return { conjuntos, partes }
}
