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
  /** Giro de la pieza en grados (X, Y, Z), si la instancia va girada. */
  rot?: Vec3
  /** Giro solo en la vista explosionada (si la lámina dibuja la pieza girada); reemplaza a `rot`. */
  rotExplosionado?: Vec3
  /** Solo se ve explosionada (una vista de detalle de la lámina que repite otra pieza). */
  soloExplosionado?: boolean
  /** Paso del desarme (1..N, ver `Modelo3D.pasos`) en que esta pieza sale del conjunto. */
  paso?: number
}

export interface Variante3D {
  id: string
  etiqueta: string
  /** Figura del catálogo y número del conjunto montado. */
  fig: string
  conjunto: string
  /** Número de parte de cada posición en esta variante (varios si la lámina detalla sus componentes). */
  partes: Record<number, string | readonly string[]>
  /** Cómo se reconoce en planta. */
  identificacion: string
}

export interface Modelo3D {
  id: string
  titulo: string
  /** Para el rótulo de una pieza: «Pos. 3 · Perno en <enConjunto>». */
  enConjunto: string
  /** Ruta bajo `public/` (sin la base). */
  glb: string
  piezas: readonly Pieza3D[]
  variantes: readonly Variante3D[]
  /** Isométrica de la lámina: dirección desde el objetivo hacia el observador, y el objetivo. */
  vistaLamina: { dir: Vec3; objetivo: Vec3 }
  /** Alto del lienzo en px (240 por defecto); un conjunto grande explosionado necesita más. */
  altoVisor?: number
  /** Desarme en orden: título de cada paso (fijaciones primero, luego subconjuntos); las piezas dicen su `paso`. */
  pasos?: readonly string[]
  nota?: string
  fuente: string
}

// Ejes de montaje (mm): perno 2, arandela 6 y tornillo 5 en (b = 83; a = −22,5); pasador 4 en (52; −22,5).
const EJE_PERNO = [83, -22.5] as const
const EJE_PASADOR = [52, -22.5] as const

export const PRISMA_B142: Modelo3D = {
  id: 'baader-142-prisma',
  titulo: 'Prisma montado · BAADER 142',
  enConjunto: 'el prisma',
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

/**
 * Carro de la BAADER 142 (el que lleva la grapa de cola) — catálogo 499, fig. 149 (conjunto 1421720000).
 * Geometría: taller `C:\Users\orelc\dev\taller-3d\carro-b142\gen_carro.py` (manifold3d), escala de la
 * figura S = 0,4628 pt/mm. Explosionado: el de la lámina (los grupos 3–12, 13–16 y el recuadro van donde
 * los dibuja). Montado: placa, guías, casquillos, pasadores, parte superior y excéntricos según la lámina;
 * el resto es supuesto (el catálogo no acota). La pos. 1 del recuadro repite la placa: solo explosionada.
 */
export const CARRO_B142: Modelo3D = {
  id: 'baader-142-carro',
  titulo: 'Carro con grapa de cola · BAADER 142',
  enConjunto: 'el carro',
  glb: 'modelos3d/baader-142-carro.glb',
  piezas: [
    { pos: 1, nombre: 'Placa inferior', nodo: 'p1', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 40, nombre: 'Guía', nodo: 'g40', material: 'acero', montado: [145, 40.8, 165.5], explosionado: [145.6, 293.65, 165.5], paso: 4 },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [145, 0, 165.5], explosionado: [144.38, 167.27, 165.5], paso: 5 },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [145, -9.1, 129.5], explosionado: [144.55, 117.98, 129.5], paso: 5 },
    { pos: 43, nombre: 'Guía', nodo: 'g43', material: 'acero', montado: [145, 40.8, 10], explosionado: [145.6, 293.65, 10], paso: 4 },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [145, 0, 10], explosionado: [145.15, 173.92, 10], paso: 5 },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [145, -9.1, 46], explosionado: [145.13, 115.52, 46], paso: 5 },
    { pos: 40, nombre: 'Guía', nodo: 'g40', material: 'acero', montado: [21, 40.8, 10], explosionado: [-43.25, 361.4, 10], rot: [0, 180, 0], paso: 4 },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [21, 0, 10], explosionado: [-38.63, 212.15, 10], paso: 5 },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [21, -9.1, 46], explosionado: [-42.01, 181.52, 46], paso: 5 },
    { pos: 43, nombre: 'Guía', nodo: 'g43', material: 'acero', montado: [21, 40.8, 165.5], explosionado: [-43.85, 362.45, 165.5], rot: [0, 180, 0], paso: 4 },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [21, 0, 165.5], explosionado: [-41.95, 245.14, 165.5], paso: 5 },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [21, -9.1, 129.5], explosionado: [-42.38, 220.09, 129.5], paso: 5 },
    { pos: 42, nombre: 'Placa, superior', nodo: 'p42', material: 'acero', montado: [0, 51.9, 0], explosionado: [0, 709, 0], paso: 2 },
    { pos: 42, nombre: 'Corredera, completo', nodo: 'u2', material: 'acero', montado: [0, 38.9, 0], explosionado: [0, 696, 0], paso: 2 },
    { pos: 42, nombre: 'Taco de corredera', nodo: 'u2t', material: 'acero', montado: [0, 38.9, 0], explosionado: [0, 696, 0], paso: 2 },
    { pos: 42, nombre: 'Arandela', nodo: 'u4', material: 'acero', montado: [68.35, 38.9, 7.75], explosionado: [68.35, 696, 7.75], paso: 2 },
    { pos: 42, nombre: 'Arandela', nodo: 'u4', material: 'acero', montado: [83, 38.9, 128], explosionado: [83, 696, 128], paso: 2 },
    { pos: 42, nombre: 'Casquillo con borde', nodo: 'u3', material: 'acero', montado: [68.35, 25.9, 7.75], explosionado: [68.35, 683, 7.75], paso: 2 },
    { pos: 42, nombre: 'Casquillo con borde', nodo: 'u3', material: 'acero', montado: [83, 25.9, 128], explosionado: [83, 683, 128], paso: 2 },
    { pos: 42, nombre: 'Arandela de cierre 8,7/13,5x2', nodo: 'u5', material: 'acero', montado: [68.35, 23.9, 7.75], explosionado: [68.35, 681, 7.75], paso: 2 },
    { pos: 42, nombre: 'Arandela de cierre 8,7/13,5x2', nodo: 'u5', material: 'acero', montado: [83, 23.9, 128], explosionado: [83, 681, 128], paso: 2 },
    { pos: 42, nombre: 'Tornillo M8x30', nodo: 'u6', material: 'acero', montado: [68.35, 23.9, 7.75], explosionado: [68.35, 681, 7.75], rot: [180, 0, 0], paso: 2 },
    { pos: 42, nombre: 'Tuerca M8', nodo: 'u8', material: 'acero', montado: [83, 17.4, 128], explosionado: [83, 674.5, 128], rot: [0, 8, 0], paso: 2 },
    { pos: 42, nombre: 'Tornillo M8x40', nodo: 'u7', material: 'acero', montado: [83, 14.9, 128], explosionado: [83, 672, 128], rot: [180, 0, 0], paso: 2 },
    { pos: 42, nombre: 'Tuerca M8', nodo: 'u8', material: 'acero', montado: [83.2, 23.9, 44], explosionado: [83.2, 681, 44], rot: [0, 16, 0], paso: 2 },
    { pos: 42, nombre: 'Tornillo M8x25', nodo: 'u9', material: 'acero', montado: [83.2, 21.4, 44], explosionado: [83.2, 678.5, 44], rot: [180, 0, 0], paso: 2 },
    { pos: 42, nombre: 'Resorte de tracción 2,5x21x80', nodo: 'u10', material: 'acero', montado: [83.2, 22.65, 44], explosionado: [83.2, 679.75, 44], paso: 2 },
    { pos: 42, nombre: 'Tornillo M10x65', nodo: 'u11', material: 'acero', montado: [21, 52.4, 10], explosionado: [21, 709.5, 10], paso: 2 },
    { pos: 42, nombre: 'Tornillo M10x65', nodo: 'u11', material: 'acero', montado: [145, 52.4, 10], explosionado: [145, 709.5, 10], paso: 2 },
    { pos: 42, nombre: 'Tornillo M10x65', nodo: 'u11', material: 'acero', montado: [21, 52.4, 165.5], explosionado: [21, 709.5, 165.5], paso: 2 },
    { pos: 42, nombre: 'Tornillo M10x65', nodo: 'u11', material: 'acero', montado: [145, 52.4, 165.5], explosionado: [145, 709.5, 165.5], paso: 2 },
    { pos: 20, nombre: 'Excéntrico', nodo: 'e20', material: 'acero', montado: [43.02, -44.1, 72.11], explosionado: [44.5, 412.9, 70.5], paso: 3 },
    { pos: 20, nombre: 'Excéntrico', nodo: 'e20', material: 'acero', montado: [123.04, -44.1, 72.11], explosionado: [124.5, 383.95, 70.5], rot: [0, -97.5, 0], paso: 3 },
    { pos: 45, nombre: 'Grapa de cola izquierda', nodo: 'g45', material: 'acero', montado: [43.02, 93, 72.11], explosionado: [44.5, 855.5, 70.5], paso: 1 },
    { pos: 46, nombre: 'Grapa de cola derecha', nodo: 'g46', material: 'acero', montado: [123.04, 93, 72.11], explosionado: [124.5, 907.2, 70.5], paso: 1 },
    { pos: 47, nombre: 'Tornillo de la grapa', nodo: 't47', material: 'oscuro', montado: [43.02, 74, 72.11], explosionado: [44.5, 905.9, 70.5], paso: 1 },
    { pos: 47, nombre: 'Tornillo de la grapa', nodo: 't47', material: 'oscuro', montado: [123.04, 74, 72.11], explosionado: [124.5, 935, 70.5], paso: 1 },
    { pos: 2, nombre: 'Eje', nodo: 'e2', material: 'acero', montado: [58, 10, 89.5], explosionado: [57.9, 10, 273.65], paso: 8 },
    { pos: 2, nombre: 'Eje', nodo: 'e2d', material: 'acero', montado: [114, 10, 89.5], explosionado: [248.9, 10, 273.65], paso: 8 },
    { pos: 11, nombre: 'Perno con collar', nodo: 't11', material: 'oscuro', montado: [58, 36, 117.27], explosionado: [58, -64.67, -134.65], rotExplosionado: [0, 0, -10.9], paso: 7 },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [58, 26, 117.27], explosionado: [58, -135.53, -146.12], rotExplosionado: [0, 0, -10.9], paso: 7 },
    { pos: 9, nombre: 'Placa', nodo: 'p9', material: 'acero', montado: [58, 26, 117.27], explosionado: [58, -157.8, -153.76], rotExplosionado: [0, 0, -10.9], paso: 7 },
    { pos: 7, nombre: 'Resorte', nodo: 'm7', material: 'acero', montado: [57.5, 11, 138.1], explosionado: [59.62, -240.92, -84.87], rot: [0, 0, 100], rotExplosionado: [0, 0, -10.9], paso: 7 },
    { pos: 4, nombre: 'Segmento dentado', nodo: 's4', material: 'acero', montado: [37.4, 9.45, 149.8], explosionado: [58, -256.09, -47.52], rotExplosionado: [0, 0, -10.9], paso: 7 },
    { pos: 6, nombre: 'Tornillo M8x10', nodo: 't6', material: 'oscuro', montado: [43, 10.05, 144.8], explosionado: [58, -277.11, -79.23], rot: [0, 0, 90], rotExplosionado: [0, 0, 79.1], paso: 7 },
    { pos: 3, nombre: 'Arandela de ajuste', nodo: 'a3', material: 'acero', montado: [58, 10, 150.4], explosionado: [58, -238.6, 8.29], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0], paso: 7 },
    { pos: 3, nombre: 'Arandela de ajuste', nodo: 'a3', material: 'acero', montado: [58, 10, 151], explosionado: [58, -238.59, 19.37], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0], paso: 7 },
    { pos: 12, nombre: 'Perno con collar', nodo: 't11', material: 'oscuro', montado: [114, 36, 117.27], explosionado: [251, 333.76, 260.13], rotExplosionado: [0, 0, 10.8], paso: 7 },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [114, 26, 117.27], explosionado: [251, 281.38, 272.28], rotExplosionado: [0, 0, 10.8], paso: 7 },
    { pos: 9, nombre: 'Placa', nodo: 'p9d', material: 'acero', montado: [114, 26, 117.27], explosionado: [251, 257.06, 283.91], rotExplosionado: [0, 0, 10.8], paso: 7 },
    { pos: 8, nombre: 'Resorte', nodo: 'm8', material: 'acero', montado: [114.5, 11, 138.1], explosionado: [248.56, 205.48, 380.7], rot: [0, 0, -100], rotExplosionado: [0, 0, 10.8], paso: 7 },
    { pos: 5, nombre: 'Segmento dentado', nodo: 's5', material: 'acero', montado: [79, 10.55, 149.8], explosionado: [251, 162.2, 398.38], rotExplosionado: [0, 0, 10.8], paso: 7 },
    { pos: 6, nombre: 'Tornillo M8x10', nodo: 't6d', material: 'oscuro', montado: [129, 9.95, 144.8], explosionado: [251, 260.49, 476.3], rot: [0, 0, -90], rotExplosionado: [0, 0, -79.2], paso: 7 },
    { pos: 3, nombre: 'Arandela de ajuste', nodo: 'a3', material: 'acero', montado: [114, 10, 150.4], explosionado: [251, 203.6, 465.12], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0], paso: 7 },
    { pos: 3, nombre: 'Arandela de ajuste', nodo: 'a3', material: 'acero', montado: [114, 10, 151], explosionado: [251, 203.56, 476.23], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0], paso: 7 },
    { pos: 16, nombre: 'Grapa derecha', nodo: 'l16', material: 'acero', montado: [103.62, 79.8, 174.99], explosionado: [251, 77.48, 418.92], paso: 6 },
    { pos: 14, nombre: 'Tornillo M8x30', nodo: 't14', material: 'oscuro', montado: [142.37, 1, 199.75], explosionado: [361.17, 26.63, 430], rot: [0, 0, -65.81], rotExplosionado: [0, 0, -90], paso: 6 },
    { pos: 13, nombre: 'Excéntrico', nodo: 'x13', material: 'oscuro', montado: [114, 10, 227], explosionado: [262, 8.22, 544.64], rot: [90, 0, 0], rotExplosionado: [90, 0, 0], paso: 6 },
    { pos: 15, nombre: 'Grapa izquierda', nodo: 'l15', material: 'acero', montado: [68.38, 79.8, 174.99], explosionado: [64, 96.4, 432.26], paso: 6 },
    { pos: 14, nombre: 'Tornillo M8x30', nodo: 't14', material: 'oscuro', montado: [29.63, 1, 199.75], explosionado: [68, -64.36, 347.67], rot: [0, 0, 65.81], rotExplosionado: [-90, 0, 0], paso: 6 },
    { pos: 13, nombre: 'Excéntrico', nodo: 'x13', material: 'oscuro', montado: [58, 10, 227], explosionado: [68, 19.3, 535.3], rot: [90, 0, 0], rotExplosionado: [90, 0, 0], paso: 6 },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [130, -13, 120], explosionado: [83, -114.54, 89.66], paso: 9 },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [130, -13, 120], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0], paso: 9 },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [36, -13, 51], explosionado: [83, -114.54, 89.66], paso: 9 },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [36, -13, 51], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0], paso: 9 },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [130, -13, 51], explosionado: [83, -114.54, 89.66], paso: 9 },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [130, -13, 51], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0], paso: 9 },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [36, -13, 120], explosionado: [83, -114.54, 89.66], paso: 9 },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [36, -13, 120], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0], paso: 9 },
    { pos: 1, nombre: 'Placa inferior (vista de detalle)', nodo: 'p1r', material: 'acero', montado: [0, 0, 0], explosionado: [304.78, 783.92, 306.5], soloExplosionado: true, paso: 10 },
    { pos: 30, nombre: 'Palanca', nodo: 'l30', material: 'acero', montado: [70.95, 7, 34.75], explosionado: [360, 943, 357.5], paso: 10 },
    { pos: 31, nombre: 'Arandela', nodo: 'a31', material: 'acero', montado: [70.95, 0.5, 34.75], explosionado: [359.75, 907.74, 357.5], paso: 10 },
    { pos: 34, nombre: 'Centraje', nodo: 's34', material: 'acero', montado: [52, -6.5, 22.5], explosionado: [329.06, 856.7, 357.5], paso: 10 },
    { pos: 34, nombre: 'Centraje', nodo: 's34', material: 'acero', montado: [114, -6.5, 22.5], explosionado: [390.46, 856.7, 357.5], paso: 10 },
    { pos: 32, nombre: 'Resorte de disco 20x10,2x1', nodo: 'a32', material: 'acero', montado: [83, -13, 22.5], explosionado: [359.72, 689.99, 357.5], paso: 10 },
    { pos: 33, nombre: 'Tuerca', nodo: 'n33', material: 'oscuro', montado: [83, -23, 22.5], explosionado: [359.75, 637.92, 357.5], paso: 10 },
    { pos: 36, nombre: 'Soporte', nodo: 'b36', material: 'acero', montado: [97, -11, 5], explosionado: [356.25, 600.17, 357.5], paso: 10 },
    { pos: 35, nombre: 'Tornillo M8x12', nodo: 't35', material: 'oscuro', montado: [52, -14.2, 22.5], explosionado: [329.01, 523.99, 357.5], rot: [180, 0, 0], paso: 10 },
    { pos: 35, nombre: 'Tornillo M8x12', nodo: 't35', material: 'oscuro', montado: [114, -14.2, 22.5], explosionado: [390.46, 500.85, 357.5], rot: [180, 0, 0], paso: 10 },
    { pos: 21, nombre: 'Leva', nodo: 'c21', material: 'acero', montado: [123.04, -36.5, 72.11], explosionado: [449.32, 476.13, 357.5], paso: 10 },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [151.21, -58.6, 72.54], explosionado: [478.09, 417.24, 357.5], paso: 10 },
    { pos: 25, nombre: 'Perno', nodo: 'b25', material: 'oscuro', montado: [151.21, -58.6, 72.54], explosionado: [477.86, 373.27, 357.5], rot: [180, 0, 0], paso: 10 },
    { pos: 22, nombre: 'Leva', nodo: 'c22', material: 'acero', montado: [43.02, -36.5, 72.11], explosionado: [369.23, 476.18, 357.5], paso: 10 },
    { pos: 23, nombre: 'Arandela', nodo: 'a23', material: 'acero', montado: [43.02, -52.25, 72.11], explosionado: [369.25, 422.47, 357.5], paso: 10 },
    { pos: 23, nombre: 'Arandela', nodo: 'a23', material: 'acero', montado: [123.04, -52.25, 72.11], explosionado: [449.27, 407.18, 357.5], paso: 10 },
    { pos: 24, nombre: 'Tornillo M8x20', nodo: 't24', material: 'oscuro', montado: [43.02, -52.45, 72.11], explosionado: [369.5, 376, 357.5], rot: [180, 0, 0], paso: 10 },
    { pos: 24, nombre: 'Tornillo M8x20', nodo: 't24', material: 'oscuro', montado: [123.04, -52.45, 72.11], explosionado: [449.27, 360.99, 357.5], rot: [180, 0, 0], paso: 10 },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [14.85, -58.6, 72.54], explosionado: [341.36, 414.73, 357.5], paso: 10 },
    { pos: 25, nombre: 'Perno', nodo: 'b25', material: 'oscuro', montado: [14.85, -58.6, 72.54], explosionado: [341.56, 369.36, 357.5], rot: [180, 0, 0], paso: 10 },
  ],
  pasos: [
    'Tornillos 47 y grapas de cola 45 y 46',
    'Parte superior 42',
    'Excéntricos 20',
    'Guías 40 y 43',
    'Pasadores 41 y casquillos 44',
    'Tornillos 14 y excéntricos 13; palancas 15 y 16',
    'Grupos laterales: anillos 3, tornillos 6, segmentos 4 y 5, resortes 7 y 8, pernos 11 y 12, rodillos 10, placas 9',
    'Ejes 2',
    'Tornillos 50 y arandelas 51 bajo la placa',
    'Detalle bajo la placa (vista de la lámina)',
  ],
  variantes: [
    { id: '149', etiqueta: 'Fig. 149', fig: '149', conjunto: '1421720000', identificacion: 'Carro de la grapa de cola',
      partes: {
        1: '1422003001', 2: '1422003027', 3: '31781605', 4: '1422003029', 5: '1422003039', 6: '30810810', 7: '38030218', 8: '38030219',
        9: '1422002009', 10: '4630430009', 11: '1422003103', 12: '1422003103', 13: '1422003028', 14: '30810830', 15: '1422003030', 16: '1422003031',
        20: '1422003017', 21: '1422003032', 22: '1422003036', 23: '73121008', 24: '30810820', 25: '1422002011',
        30: '1422003046', 31: '31801010', 32: '38020242', 33: '30831010', 34: '1422003047', 35: '30810812', 36: '37310206',
        40: '1422003008', 41: '32821050', 42: ['1422003042', '1422003010', '1422003104'], 43: '1422003108', 44: '1422003107',
        45: '1422003019', 46: '1422003020', 47: '1422003021', 50: '30810608', 51: '31800064',
      } },
  ],
  vistaLamina: { dir: [-1, 1, 1], objetivo: [83, 20, 88] },
  altoVisor: 420,
  fuente: 'Catálogo 499 BAADER 142, fig. 149-151',
}

/*
 * Excavador «A» de la BAADER 142 — catálogo 499, fig. 103, 105, 82, 83 y 87 (taller inkworks, ronda 9).
 * Geometría: `taller/gen_excavador.py` (manifold3d), cada pieza medida en su lámina; convertida con
 * `scripts/modelos3d/excavador-b142-a-glb.py`, que hornea el factor de escala `f` de cada figura (mm reales).
 * Un GLB por figura: abrir la cuchilla no baja el amortiguador (4 MB).
 * Fig. 103: explosionado = posición de cada pieza en la lámina (se separan a lo largo de b, el eje de la caja;
 * la cuchilla se resolvió con b fijo en la ranura). Montado = ejes a trazos de la lámina, sin el giro de la
 * máquina (BETA y LEAN de la maqueta). Las demás figuras: subpiezas armadas y su corrimiento de la lámina.
 */
const ISO_LAMINA: Vec3 = [-1, 1, 1]

export const RASCADOR_A_B142: Modelo3D = {
  id: 'baader-142-rascador-a',
  titulo: 'Rascador A del excavador · BAADER 142',
  enConjunto: 'el rascador A',
  glb: 'modelos3d/baader-142-excavador-a-fig103.glb',
  piezas: [
    { pos: 7, nombre: 'Caja, completa', nodo: 'caja7', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 1, nombre: 'Rascador de membrana', nodo: 'rascador1', material: 'acero', montado: [-3.4, 0, 0], explosionado: [-70.9, 0, 0] },
    { pos: 2, nombre: 'Cuchilla de rascador', nodo: 'cuchilla2', material: 'acero', montado: [-72.2, -174.5, -5.8], explosionado: [-72.2, -239.5, 34.5] },
    { pos: 4, nombre: 'Anillo de ajuste', nodo: 'anillo4', material: 'acero', montado: [36.9, 0, 0], explosionado: [118.1, 0, 0] },
    { pos: 5, nombre: 'Cubrejunta', nodo: 'lasche5', material: 'acero', montado: [-11.2, 90.7, -11.7], explosionado: [-214.4, 90.7, -11.7] },
    { pos: 6, nombre: 'Perno distanciador', nodo: 'perno6', material: 'oscuro', montado: [58.3, 90.7, -11.7], explosionado: [-58.6, 90.7, -11.7] },
  ],
  variantes: [
    { id: '103', etiqueta: 'Fig. 103', fig: '103', conjunto: '1424106000', identificacion: 'Rascador de membrana con su cuchilla, en la caja de la punta del brazo',
      partes: { 1: '1424102036', 2: '1424102001', 4: '1420901036', 5: '1420901037', 6: '1420901038', 7: '1420901049' } },
  ],
  vistaLamina: { dir: ISO_LAMINA, objetivo: [-50, -60, 0] },
  altoVisor: 360,
  nota: 'Coincidencia con la lámina: cubrejunta 88 %, cuchilla 90 %, caja 84 %, perno 77 %, anillo 75 %, rascador 63 %. El giro del rascador y la altura de la cuchilla, montados, son supuestos. Faltan los tornillos 3 y 9-12 y la barra 8 (en su propia figura).',
  fuente: 'Catálogo 499 BAADER 142, fig. 103',
}

export const BARRA_TRACCION_B142: Modelo3D = {
  id: 'baader-142-barra-traccion',
  titulo: 'Barra de tracción del excavador A · BAADER 142',
  enConjunto: 'la barra de tracción',
  glb: 'modelos3d/baader-142-barra-traccion.glb',
  piezas: [
    { pos: 1, nombre: 'Vástago roscado M10', nodo: 'barra8_varilla', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 2, nombre: 'Tuerca hexagonal M10', nodo: 'barra8_tuerca2', material: 'oscuro', montado: [0, 0, 0], explosionado: [0, 0, -47.5] },
    { pos: 3, nombre: 'Cabeza articulada M10', nodo: 'barra8_rotula3', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, -73.7] },
    { pos: 4, nombre: 'Tuerca hexagonal M10 izquierda', nodo: 'barra8_tuerca4', material: 'oscuro', montado: [0, 0, 0], explosionado: [0, 0, 46.6] },
    { pos: 5, nombre: 'Cabeza articulada M10 izquierda', nodo: 'barra8_rotula5', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 72.9] },
  ],
  variantes: [
    { id: '105', etiqueta: 'Fig. 105', fig: '105', conjunto: '1420906000', identificacion: 'Ojos a 335 mm; un extremo con rosca izquierda',
      partes: { 1: '1420906002', 2: '20600100', 3: '94000005', 4: '20600101', 5: '94000006' } },
  ],
  vistaLamina: { dir: ISO_LAMINA, objetivo: [0, 0, 160] },
  altoVisor: 300,
  nota: 'Coincidencia con la lámina: 90 %. Va con 17 mm de rosca adentro en cada cabeza.',
  fuente: 'Catálogo 499 BAADER 142, fig. 105 (pos. 8 de la fig. 103)',
}

export const BRAZO_A_B142: Modelo3D = {
  id: 'baader-142-brazo-a',
  titulo: 'Brazo oscilante A · BAADER 142',
  enConjunto: 'el brazo oscilante A',
  glb: 'modelos3d/baader-142-brazo-a.glb',
  piezas: [
    { pos: 1, nombre: 'Brazo oscilante A', nodo: 'brazoA_brazo', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 2, nombre: 'Casquillo', nodo: 'brazoA_casquillo2', material: 'acero', montado: [0, 0, 0], explosionado: [-74.5, 0, 0] },
    { pos: 3, nombre: 'Tornillo hexagonal M6x10', nodo: 'brazoA_tornillo3', material: 'oscuro', montado: [0, 0, 0], explosionado: [62.7, 0, 0] },
  ],
  variantes: [
    { id: '82', etiqueta: 'Fig. 82', fig: '82', conjunto: '1420911000', identificacion: 'Brazo de 300 mm entre ejes',
      partes: { 1: '1420900001', 2: '1420901032', 3: '30810610' } },
  ],
  vistaLamina: { dir: ISO_LAMINA, objetivo: [60, 0, 160] },
  altoVisor: 300,
  nota: 'Coincidencia con la lámina: 92 %. La lámina lleva 4 tornillos M6x10; el modelo muestra uno.',
  fuente: 'Catálogo 499 BAADER 142, fig. 82',
}

export const SOPORTE_B_B142: Modelo3D = {
  id: 'baader-142-soporte-b',
  titulo: 'Soporte B del rascador · BAADER 142',
  enConjunto: 'el soporte B',
  glb: 'modelos3d/baader-142-soporte-b.glb',
  piezas: [
    { pos: 1, nombre: 'Soporte (cojinete, casquillo, arandela y brida en una malla)', nodo: 'soporteB_resto', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 7, nombre: 'Palanca de bloqueo', nodo: 'soporteB_palanca7', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 9, nombre: 'Tornillo cilíndrico M8x30', nodo: 'soporteB_tornillo9', material: 'oscuro', montado: [0, 0, 0], explosionado: [0, 59.1, 0] },
  ],
  variantes: [
    { id: '83', etiqueta: 'Fig. 83', fig: '83', conjunto: '1420902000', identificacion: 'Palanca de bloqueo con tornillo cilíndrico',
      partes: { 7: '1420902004', 9: '30030830' } },
  ],
  vistaLamina: { dir: ISO_LAMINA, objetivo: [-100, 0, 0] },
  altoVisor: 300,
  nota: 'Coincidencia con la lámina: 55 %. Solo la palanca 7 y su tornillo 9 están separados; el resto del soporte va en una malla y la membrana sin número no se modeló.',
  fuente: 'Catálogo 499 BAADER 142, fig. 83',
}

export const AMORTIGUADOR_C_B142: Modelo3D = {
  id: 'baader-142-amortiguador-c',
  titulo: 'Amortiguador de presión C · BAADER 142',
  enConjunto: 'el amortiguador C',
  glb: 'modelos3d/baader-142-amortiguador-c.glb',
  piezas: [
    { pos: 0, nombre: 'Amortiguador de presión', nodo: 'amortC', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
  ],
  variantes: [
    { id: '87', etiqueta: 'Fig. 87', fig: '87', conjunto: '1420903000', identificacion: 'Amortiguador de presión del excavador, junto a la biela', partes: {} },
  ],
  vistaLamina: { dir: ISO_LAMINA, objetivo: [-40, 15, 100] },
  altoVisor: 360,
  nota: 'Coincidencia con la lámina: 75 %. La malla reproduce el explosionado de la lámina en una pieza: no se arma y sus componentes no tienen modelo propio.',
  fuente: 'Catálogo 499 BAADER 142, fig. 87',
}

/*
 * Parte de atrás del excavador «A» de la BAADER 142: placa de los motores paso a paso con su accionamiento (fig. 27;
 * fig. 18, 23, 25, 28, 30 y 34 para las piezas de la placa). Taller inkworks, ronda 10; convertida con
 * `scripts/modelos3d/excavador-b142-trasera-a-glb.py` (todas las piezas con f = 1, ya en mm reales).
 * Un solo GLB: las piezas comparten el montaje de la placa. Marco en mm: origen en el eje de la polea (agujero de
 * arriba de la columna del medio), b = 0 la cara del motor de la placa, las poleas del lado +b.
 * Explosionado: separado a lo largo de cada eje, no el de las láminas. Los balancines del tensor y la polea van con su
 * giro de montaje ya horneado. Las dos bielas del excavador (barra de tracción y amortiguador) están en sus figuras
 * 105 y 87; el resorte de la biela no tiene modelo.
 */
export const CAJA_ACCIONAMIENTO_B142: Modelo3D = {
  id: 'baader-142-caja-accionamiento',
  titulo: 'Placa de motores del excavador A · BAADER 142',
  enConjunto: 'la placa de motores',
  glb: 'modelos3d/baader-142-caja-accionamiento.glb',
  piezas: [
    { pos: 4, nombre: 'Placa de los motores paso a paso 686x375x6', nodo: 'placaSM', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 0] },
    { pos: 14, nombre: 'Palanca 20/30x120', nodo: 'palanca14_palanca', material: 'acero', montado: [-114.5, 0, 0], explosionado: [-444.5, 0, 0] },
    { pos: 12, nombre: 'Tornillo de tope M10x40', nodo: 'palanca14_tope_arriba', material: 'oscuro', montado: [-114.5, 0, 0], explosionado: [-444.5, 60, 0] },
    { pos: 13, nombre: 'Tuerca hexagonal M10', nodo: 'palanca14_tuerca_arriba', material: 'oscuro', montado: [-114.5, 0, 0], explosionado: [-444.5, 45, 0] },
    { pos: 12, nombre: 'Tornillo de tope M10x40', nodo: 'palanca14_tope_abajo', material: 'oscuro', montado: [-114.5, 0, 0], explosionado: [-444.5, -75, 0] },
    { pos: 13, nombre: 'Tuerca hexagonal M10', nodo: 'palanca14_tuerca_abajo', material: 'oscuro', montado: [-114.5, 0, 0], explosionado: [-444.5, -45, 0] },
    { pos: 23, nombre: 'Tornillo cilíndrico M10x30', nodo: 'palanca14_tornillo23', material: 'oscuro', montado: [-114.5, 0, 0], explosionado: [-444.5, 45, 0] },
    { pos: 10, nombre: 'Soporte de eje con cojinete de brida', nodo: 'lager10_cuerpo', material: 'acero', montado: [0, 0, 0], explosionado: [-140, 0, 0] },
    { pos: 10, nombre: 'Eje del soporte', nodo: 'lager10_eje', material: 'acero', montado: [0, 0, 0], explosionado: [190, 0, 0] },
    { pos: 10, nombre: 'Rodamiento S6205-2RS', nodo: 'lager10_rodamiento_a', material: 'oscuro', montado: [0, 0, 0], explosionado: [-230, 0, 0] },
    { pos: 10, nombre: 'Rodamiento S6205-2RS', nodo: 'lager10_rodamiento_b', material: 'oscuro', montado: [0, 0, 0], explosionado: [-50, 0, 0] },
    { pos: 10, nombre: 'Anillo distanciador 25,2/35x12', nodo: 'lager10_distanciador', material: 'acero', montado: [0, 0, 0], explosionado: [-60, 0, 0] },
    { pos: 10, nombre: 'Anillo de seguridad 25x1,2', nodo: 'lager10_seguro25', material: 'oscuro', montado: [0, 0, 0], explosionado: [-260, 0, 0] },
    { pos: 10, nombre: 'Anillo de seguridad 52x2', nodo: 'lager10_seguro52', material: 'oscuro', montado: [0, 0, 0], explosionado: [-290, 0, 0] },
    { pos: 43, nombre: 'Segmento dentado P130-5M-25', nodo: 'polea130_polea', material: 'acero', montado: [46.5, 0, 0], explosionado: [316.5, 0, 0] },
    { pos: 43, nombre: 'Casquillo 20 del segmento dentado', nodo: 'polea130_casquillo20', material: 'acero', montado: [46.5, 0, 0], explosionado: [436.5, 0, 0] },
    { pos: 9, nombre: 'Motor paso a paso 1,8°', nodo: 'motor9', material: 'oscuro', montado: [0, -183.2, 0], explosionado: [-230, -183.2, 0] },
    { pos: 8, nombre: 'Cubo de apriete con piñón P26', nodo: 'pinon8_pinon', material: 'oscuro', montado: [6, -183.2, 0], explosionado: [176, -183.2, 0] },
    { pos: 8, nombre: 'Pasador estriado 4x10', nodo: 'pinon8_pasador3', material: 'oscuro', montado: [6, -183.2, 0], explosionado: [206, -183.2, 0] },
    { pos: 7, nombre: 'Balancín del tensor', nodo: 'tensor7_brazo', material: 'acero', montado: [6, -229.9, 78.4], explosionado: [46, -229.9, 78.4] },
    { pos: 42, nombre: 'Arandela 13x24x2,5', nodo: 'tensor7_arandela42a', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [86, -229.9, 78.4] },
    { pos: 48, nombre: 'Rodamiento S6201-2RS', nodo: 'tensor7_rodamiento1', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [106, -229.9, 78.4] },
    { pos: 48, nombre: 'Rodamiento S6201-2RS', nodo: 'tensor7_rodamiento2', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [136, -229.9, 78.4] },
    { pos: 48, nombre: 'Rodamiento S6201-2RS', nodo: 'tensor7_rodamiento3', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [166, -229.9, 78.4] },
    { pos: 42, nombre: 'Arandela 13x24x2,5', nodo: 'tensor7_arandela42b', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [176, -229.9, 78.4] },
    { pos: 42, nombre: 'Arandela 13x24x2,5', nodo: 'tensor7_arandela42c', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [206, -229.9, 78.4] },
    { pos: 41, nombre: 'Tornillo hexagonal M12x45', nodo: 'tensor7_tornillo41', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [246, -229.9, 78.4] },
    { pos: 36, nombre: 'Tornillo hexagonal M8x30', nodo: 'tensor7_tornillo36', material: 'oscuro', montado: [6, -229.9, 78.4], explosionado: [-94, -229.9, 78.4] },
    { pos: 21, nombre: 'Interruptor inductivo M12', nodo: 'sensor21_sensor', material: 'oscuro', montado: [20.7, -61, 61.1], explosionado: [-129.3, -61, 61.1] },
    { pos: 21, nombre: 'Tuerca del interruptor', nodo: 'sensor21_tuerca_a', material: 'oscuro', montado: [20.7, -61, 61.1], explosionado: [-89.3, -61, 61.1] },
    { pos: 21, nombre: 'Tuerca del interruptor', nodo: 'sensor21_tuerca_b', material: 'oscuro', montado: [20.7, -61, 61.1], explosionado: [-59.3, -61, 61.1] },
    { pos: 21, nombre: 'Caja de cable M12x1', nodo: 'sensor21_caja10', material: 'oscuro', montado: [20.7, -61, 61.1], explosionado: [-229.3, -61, 61.1] },
    { pos: 70, nombre: 'Soporte del encoder', nodo: 'encoder_soporte70', material: 'acero', montado: [47.6, -183.2, 0], explosionado: [107.6, -183.2, 0] },
    { pos: 72, nombre: 'Segmento dentado P28-5M-09', nodo: 'encoder_p28_72', material: 'acero', montado: [47.6, -183.2, 0], explosionado: [287.6, -183.2, 0] },
    { pos: 73, nombre: 'Tornillo hexagonal M5x20', nodo: 'encoder_tornillos73', material: 'oscuro', montado: [47.6, -183.2, 0], explosionado: [377.6, -183.2, 0] },
    { pos: 75, nombre: 'Segmento dentado P42-5M-09', nodo: 'encoder_p42_75', material: 'acero', montado: [47.6, -183.2, 0], explosionado: [227.6, -183.2, 0] },
    { pos: 76, nombre: 'Cubo de apriete del encoder', nodo: 'encoder_cubo76', material: 'acero', montado: [47.6, -183.2, 0], explosionado: [167.6, -183.2, 0] },
    { pos: 78, nombre: 'Encoder incremental', nodo: 'encoder_transductor78', material: 'oscuro', montado: [47.6, -183.2, 0], explosionado: [-102.4, -183.2, 0] },
    { pos: 44, nombre: 'Correa dentada HTD 800-5M-25', nodo: 'correa44', material: 'oscuro', montado: [0, 0, 0], explosionado: [110, 0, 0] },
    { pos: 81, nombre: 'Correa dentada HTD 450-5M-09', nodo: 'correa81', material: 'oscuro', montado: [0, 0, 0], explosionado: [180, 0, 0] },
  ],
  variantes: [
    { id: '27', etiqueta: 'Fig. 27', fig: '27', conjunto: '1420204000',
      identificacion: 'Placa de motores paso a paso con la polea de 130 dientes arriba y, abajo, el motor con su piñón de 26 dientes, la correa de 800 mm con su tensor y el encoder',
      partes: {
        4: '1420204004', 7: '1761304019', 8: ['1761304008', '32810045'], 9: '41702013',
        10: ['1420210000', '1420210001', '1420210003', '1761304015', '33136205', '31850251', '31860522'],
        12: '1420210004', 13: '20600100', 14: '1420210002', 21: ['1427000402', '42303107', '42900053'], 23: '30835547',
        36: '30810830', 41: '30811245', 42: '31800130', 43: ['1420202020', '1420202025'], 44: '37750011', 48: '33136201',
        70: '1420204013', 72: '1420204010', 73: '30810520', 75: '1420204011', 76: '1420204012',
        78: ['1427400402', '44600581'], 81: '37750003',
      } },
  ],
  vistaLamina: { dir: [1, 1, 1], objetivo: [0, -150, 0] },
  altoVisor: 420,
  nota: 'Coincidencia con la lámina (tinta a 1 mm o menos): placa 68 %, soporte de eje 65 %, segmento P130 57 %, interruptor 56 %, palanca 48 %, tensor 40 %, motor 40 %, encoder 20 % (solo calza su soporte), piñón P26 83 %. Supuestos, a confirmar en planta: el encoder choca con la placa (el transductor entra 21,4 mm y sube 22,1 mm; se dejó así, sin suplemento); la pestaña de la placa va arriba como dice la lámina y cruza 10,5 mm la llanta de la P130 (una foto de planta la muestra abajo; manda el despiece); el motor (Ø128 × 180) es una propuesta sin aprobar; el tensor apoya por el lomo de la correa (800,3 mm, giro de 3,2°); el sensor va a 86 mm del eje. Las correas son lazos lisos sin dientes. Sin modelo aquí: el resorte de la biela y la tornillería de la placa; las dos bielas están en sus propias figuras (105 y 87).',
  fuente: 'Catálogo 499 BAADER 142, fig. 27 y 18 (hoja 3)',
}

export const MODELOS_3D: readonly Modelo3D[] = [
  PRISMA_B142, CARRO_B142, RASCADOR_A_B142, BARRA_TRACCION_B142, BRAZO_A_B142, SOPORTE_B_B142, AMORTIGUADOR_C_B142,
  CAJA_ACCIONAMIENTO_B142,
]

/** Qué mostrar para un repuesto: el modelo, las variantes posibles y la posición a resaltar (sin ella, el conjunto). */
export interface EnlaceModelo3D {
  modelo: Modelo3D
  variantes: readonly Variante3D[]
  /** Posiciones a resaltar (vacío = el conjunto). Varias si el mismo número va en más de una posición. */
  resaltar: readonly number[]
}

/** Número de parte normalizado: sin espacios, puntos ni guiones («1422 001 011» = «1422001011»). */
export function normalizarParte(s: string | null | undefined): string {
  return String(s ?? '').replace(/[\s.\-/]/g, '').toUpperCase()
}

/**
 * Busca el modelo 3D de un repuesto por su número de fabricante (o por SAP si el registro lo
 * declara). Un conjunto montado abre su variante sin resaltar; una pieza abre la(s) variante(s)
 * donde aparece, con su(s) posición(es) resaltada(s).
 */
export function modelo3dDe(codigoFabricante?: string | null, codigoSAP?: string | null): EnlaceModelo3D | null {
  const fab = normalizarParte(codigoFabricante)
  const sap = normalizarParte(codigoSAP)
  if (!fab && !sap) return null
  for (const modelo of MODELOS_3D) {
    const conjunto = modelo.variantes.filter(v => normalizarParte(v.conjunto) === fab)
    if (fab && conjunto.length) return { modelo, variantes: conjunto, resaltar: [] }
    const resaltar = new Set<number>()
    const variantes = modelo.variantes.filter(v => {
      let hay = false
      for (const [pos, partes] of Object.entries(v.partes)) {
        const lista: readonly string[] = typeof partes === 'string' ? [partes] : partes
        if (lista.some(x => { const p = normalizarParte(x); return (fab && p === fab) || (sap && p === sap) })) { resaltar.add(Number(pos)); hay = true }
      }
      return hay
    })
    if (variantes.length) return { modelo, variantes, resaltar: [...resaltar].sort((a, b) => a - b) }
  }
  return null
}
