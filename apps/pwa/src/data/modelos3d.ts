/**
 * Modelos 3D de repuestos (estilo dibujo técnico) y su enlace por número de parte / SAP.
 *
 * Cada modelo es UN .glb en `public/modelos3d/` con un nodo por pieza (malla) y su hijo
 * `<nodo>_tinta` (líneas precalculadas, primitiva LINES). Aquí va lo que el GLB no sabe:
 * dónde se monta cada pieza, dónde queda en el explosionado de la lámina y qué números
 * de parte la nombran. Agregar otra pieza = un GLB más + una entrada en `MODELOS_3D`.
 *
 * Prisma de la BAADER 142 — catálogo 499 (EK14200000001, 10-12-2014), fig. 139/140/141.
 * Geometría: taller inkworks `gen_prisma.py` (coincide 83-86 % con la lámina), convertida con
 * `scripts/modelos3d/prisma-b142-a-glb.py`. Marco en mm: X = b (de través), Y = altura, Z = a.
 */

export type Vec3 = readonly [number, number, number]

export interface Pieza3D {
  /** Posición en la lámina (1..6). */
  pos: number
  nombre: string
  /** Nodo del GLB; `{v}` se reemplaza por la variante (p. ej. `body{v}` → `body80`). */
  nodo: string
  material: 'cuerpo' | 'acero' | 'oscuro'
  montado: Vec3
  explosionado: Vec3
}

export interface Variante3D {
  id: string
  etiqueta: string
  /** Figura del catálogo y número del conjunto montado. */
  fig: string
  conjunto: string
  /** Número de parte de cada posición en esta variante. */
  partes: Record<number, string>
  /** Cómo se reconoce en planta. */
  identificacion: string
}

export interface Modelo3D {
  id: string
  titulo: string
  /** Ruta bajo `public/` (sin la base). */
  glb: string
  piezas: readonly Pieza3D[]
  variantes: readonly Variante3D[]
  /** Isométrica de la lámina: dirección desde el objetivo hacia el observador, y el objetivo. */
  vistaLamina: { dir: Vec3; objetivo: Vec3 }
  nota?: string
  fuente: string
}

// Ejes de montaje (mm): perno 2, arandela 6 y tornillo 5 en (b = 83; a = −22,5); pasador 4 en (52; −22,5).
const EJE_PERNO = [83, -22.5] as const
const EJE_PASADOR = [52, -22.5] as const

export const PRISMA_B142: Modelo3D = {
  id: 'baader-142-prisma',
  titulo: 'Prisma montado · BAADER 142',
  glb: 'modelos3d/baader-142-prisma.glb',
  piezas: [
    { pos: 1, nombre: 'Prisma', nodo: 'body{v}', material: 'cuerpo', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    // Alturas del explosionado medidas en la lámina (fig. 139). Montado: supuesto, el catálogo no acota.
    { pos: 2, nombre: 'Perno', nodo: 'bolt2', material: 'oscuro', montado: [EJE_PERNO[0], -1, EJE_PERNO[1]], explosionado: [EJE_PERNO[0], 120.7, EJE_PERNO[1]] },
    { pos: 3, nombre: 'Bloqueo en S', nodo: 'plate3', material: 'acero', montado: [0, -6.5, 0], explosionado: [0, -109.1, 0] },
    { pos: 4, nombre: 'Pasador', nodo: 'pin4', material: 'acero', montado: [EJE_PASADOR[0], -14, EJE_PASADOR[1]], explosionado: [EJE_PASADOR[0], -52.5, EJE_PASADOR[1]] },
    { pos: 5, nombre: 'Tornillo M6x12', nodo: 'screw5', material: 'oscuro', montado: [EJE_PERNO[0], -20, EJE_PERNO[1]], explosionado: [EJE_PERNO[0], -209.3, EJE_PERNO[1]] },
    { pos: 6, nombre: 'Arandela 6,4x25x3', nodo: 'washer6', material: 'acero', montado: [EJE_PERNO[0], -16, EJE_PERNO[1]], explosionado: [EJE_PERNO[0], -173.1, EJE_PERNO[1]] },
  ],
  variantes: [
    { id: '40', etiqueta: '40°', fig: '139', conjunto: '1422001021', identificacion: '1 punto en el canto',
      partes: { 1: '1422001011', 2: '1422001037', 3: '1422001038', 4: '1422001033', 5: '30810612', 6: '73121001' } },
    { id: '80', etiqueta: '80°', fig: '140', conjunto: '1422001022', identificacion: '2 puntos en el canto',
      partes: { 1: '1422001012', 2: '1422001037', 3: '1422001038', 4: '1422001033', 5: '30810612', 6: '73121001' } },
    { id: '100', etiqueta: '100°', fig: '141', conjunto: '1422001024', identificacion: 'Sin puntos',
      partes: { 1: '1422001014', 2: '1422001032', 3: '1422001030', 4: '1422001033', 5: '30810612', 6: '73121001' } },
  ],
  vistaLamina: { dir: [-1, 1, 1], objetivo: [83, 0, -22.5] },
  nota: 'Plástico blanco. Orden en la cadena: 40 | 80 ×2 | 100 ×7 | 80.',
  fuente: 'Catálogo 499 BAADER 142, fig. 139-141',
}

export const MODELOS_3D: readonly Modelo3D[] = [PRISMA_B142]

/** Qué mostrar para un repuesto: el modelo, las variantes posibles y la posición a resaltar (sin ella, el conjunto). */
export interface EnlaceModelo3D {
  modelo: Modelo3D
  variantes: readonly Variante3D[]
  resaltar: number | null
}

/** Número de parte normalizado: sin espacios, puntos ni guiones («1422 001 011» = «1422001011»). */
export function normalizarParte(s: string | null | undefined): string {
  return String(s ?? '').replace(/[\s.\-/]/g, '').toUpperCase()
}

/**
 * Busca el modelo 3D de un repuesto por su número de fabricante (o por SAP si el registro lo
 * declara). Un conjunto montado abre su variante sin resaltar; una pieza abre la(s) variante(s)
 * donde aparece, con su posición resaltada.
 */
export function modelo3dDe(codigoFabricante?: string | null, codigoSAP?: string | null): EnlaceModelo3D | null {
  const fab = normalizarParte(codigoFabricante)
  const sap = normalizarParte(codigoSAP)
  if (!fab && !sap) return null
  for (const modelo of MODELOS_3D) {
    const conjunto = modelo.variantes.filter(v => normalizarParte(v.conjunto) === fab)
    if (fab && conjunto.length) return { modelo, variantes: conjunto, resaltar: null }
    let resaltar: number | null = null
    const variantes = modelo.variantes.filter(v => Object.entries(v.partes).some(([pos, parte]) => {
      const p = normalizarParte(parte)
      const hit = (fab && p === fab) || (sap && p === sap)
      if (hit) resaltar = Number(pos)
      return hit
    }))
    if (variantes.length) return { modelo, variantes, resaltar }
  }
  return null
}
