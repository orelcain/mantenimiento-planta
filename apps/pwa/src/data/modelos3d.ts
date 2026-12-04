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
    { pos: 40, nombre: 'Guía', nodo: 'g40', material: 'acero', montado: [145, 40.8, 165.5], explosionado: [145.6, 293.65, 165.5] },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [145, 0, 165.5], explosionado: [144.38, 167.27, 165.5] },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [145, -8, 129.5], explosionado: [144.55, 117.98, 129.5] },
    { pos: 43, nombre: 'Guía', nodo: 'g43', material: 'acero', montado: [145, 40.8, 10], explosionado: [145.6, 293.65, 10] },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [145, 0, 10], explosionado: [145.15, 173.92, 10] },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [145, -8, 46], explosionado: [145.13, 115.52, 46] },
    { pos: 40, nombre: 'Guía', nodo: 'g40', material: 'acero', montado: [21, 40.8, 10], explosionado: [-43.25, 361.4, 10], rot: [0, 180, 0] },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [21, 0, 10], explosionado: [-38.63, 212.15, 10] },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [21, -8, 46], explosionado: [-42.01, 181.52, 46] },
    { pos: 43, nombre: 'Guía', nodo: 'g43', material: 'acero', montado: [21, 40.8, 165.5], explosionado: [-43.85, 362.45, 165.5], rot: [0, 180, 0] },
    { pos: 44, nombre: 'Casquillo distanciador 10,2/14x41,9', nodo: 'cas44', material: 'acero', montado: [21, 0, 165.5], explosionado: [-41.95, 245.14, 165.5] },
    { pos: 41, nombre: 'Pasador cilíndrico 10m6x50', nodo: 'pas41', material: 'acero', montado: [21, -8, 129.5], explosionado: [-42.38, 220.09, 129.5] },
    { pos: 42, nombre: 'Parte superior', nodo: 'p42', material: 'acero', montado: [0, 51.9, 0], explosionado: [0, 709, 0] },
    { pos: 20, nombre: 'Excéntrico', nodo: 'e20', material: 'acero', montado: [44.5, -44.1, 70.5], explosionado: [44.5, 412.9, 70.5] },
    { pos: 20, nombre: 'Excéntrico', nodo: 'e20', material: 'acero', montado: [124.5, -44.1, 70.5], explosionado: [124.5, 383.95, 70.5], rot: [0, -97.5, 0] },
    { pos: 45, nombre: 'Grapa de cola izquierda', nodo: 'g45', material: 'acero', montado: [44.5, 93, 70.5], explosionado: [44.5, 855.5, 70.5] },
    { pos: 46, nombre: 'Grapa de cola derecha', nodo: 'g46', material: 'acero', montado: [124.5, 93, 70.5], explosionado: [124.5, 907.2, 70.5] },
    { pos: 47, nombre: 'Tornillo de la grapa', nodo: 't47', material: 'oscuro', montado: [44.5, 74, 70.5], explosionado: [44.5, 905.9, 70.5] },
    { pos: 47, nombre: 'Tornillo de la grapa', nodo: 't47', material: 'oscuro', montado: [124.5, 74, 70.5], explosionado: [124.5, 935, 70.5] },
    { pos: 2, nombre: 'Eje', nodo: 'e2', material: 'acero', montado: [58, 10, 78], explosionado: [57.9, 10, 273.65] },
    { pos: 2, nombre: 'Eje', nodo: 'e2d', material: 'acero', montado: [114, 10, 78], explosionado: [248.9, 10, 273.65] },
    { pos: 11, nombre: 'Perno con collar', nodo: 't11', material: 'oscuro', montado: [58, 36, 84], explosionado: [58, -64.67, -134.65], rotExplosionado: [0, 0, -10.9] },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [58, 26, 84], explosionado: [58, -135.53, -146.12], rotExplosionado: [0, 0, -10.9] },
    { pos: 9, nombre: 'Placa', nodo: 'p9', material: 'acero', montado: [58, 26, 84], explosionado: [58, -157.8, -153.76], rotExplosionado: [0, 0, -10.9] },
    { pos: 7, nombre: 'Resorte', nodo: 'm7', material: 'acero', montado: [58, 10, 118], explosionado: [59.62, -240.92, -84.87], rotExplosionado: [0, 0, -10.9] },
    { pos: 4, nombre: 'Segmento dentado', nodo: 's4', material: 'acero', montado: [58, 10, 136], explosionado: [58, -256.09, -47.52], rotExplosionado: [0, 0, -10.9] },
    { pos: 6, nombre: 'Tornillo M8x10', nodo: 't6', material: 'oscuro', montado: [67, 10, 130], explosionado: [58, -277.11, -79.23], rot: [-90, 0, 0], rotExplosionado: [0, 0, 79.1] },
    { pos: 3, nombre: 'Anillo de retención', nodo: 'a3', material: 'acero', montado: [58, 10, 110], explosionado: [58, -238.6, 8.29], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0] },
    { pos: 3, nombre: 'Anillo de retención', nodo: 'a3', material: 'acero', montado: [58, 10, 150], explosionado: [58, -238.59, 19.37], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0] },
    { pos: 12, nombre: 'Perno con collar', nodo: 't11', material: 'oscuro', montado: [114, 36, 84], explosionado: [251, 333.76, 260.13], rotExplosionado: [0, 0, 10.8] },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [114, 26, 84], explosionado: [251, 281.38, 272.28], rotExplosionado: [0, 0, 10.8] },
    { pos: 9, nombre: 'Placa', nodo: 'p9d', material: 'acero', montado: [114, 26, 84], explosionado: [251, 257.06, 283.91], rotExplosionado: [0, 0, 10.8] },
    { pos: 8, nombre: 'Resorte', nodo: 'm8', material: 'acero', montado: [114, 10, 118], explosionado: [248.56, 205.48, 380.7], rotExplosionado: [0, 0, 10.8] },
    { pos: 5, nombre: 'Segmento dentado', nodo: 's5', material: 'acero', montado: [114, 10, 136], explosionado: [251, 162.2, 398.38], rotExplosionado: [0, 0, 10.8] },
    { pos: 6, nombre: 'Tornillo M8x10', nodo: 't6d', material: 'oscuro', montado: [123, 10, 130], explosionado: [251, 260.49, 476.3], rot: [-90, 0, 0], rotExplosionado: [0, 0, -79.2] },
    { pos: 3, nombre: 'Anillo de retención', nodo: 'a3', material: 'acero', montado: [114, 10, 110], explosionado: [251, 203.6, 465.12], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0] },
    { pos: 3, nombre: 'Anillo de retención', nodo: 'a3', material: 'acero', montado: [114, 10, 150], explosionado: [251, 203.56, 476.23], rot: [-90, 0, 0], rotExplosionado: [-90, 0, 0] },
    { pos: 15, nombre: 'Palanca', nodo: 'l15', material: 'acero', montado: [62, 30, 176], explosionado: [64, 96.4, 432.26] },
    { pos: 16, nombre: 'Palanca', nodo: 'l16', material: 'acero', montado: [104, 30, 176], explosionado: [251, 77.48, 418.92] },
    { pos: 14, nombre: 'Tornillo M8x30', nodo: 't14', material: 'oscuro', montado: [60, -70, 186], explosionado: [68, -64.36, 347.67], rot: [-90, 0, 0] },
    { pos: 14, nombre: 'Tornillo M8x30', nodo: 't14', material: 'oscuro', montado: [130, -45, 191], explosionado: [361.17, 26.63, 430], rot: [0, 0, -90] },
    { pos: 13, nombre: 'Excéntrico', nodo: 'x13', material: 'oscuro', montado: [66, -82, 216], explosionado: [68, 19.3, 535.3], rot: [90, 0, 0] },
    { pos: 13, nombre: 'Excéntrico', nodo: 'x13', material: 'oscuro', montado: [114, -55, 216], explosionado: [262, 8.22, 544.64], rot: [90, 0, 0] },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [130, -12.6, 120], explosionado: [83, -114.54, 89.66] },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [130, -12.6, 120], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0] },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [36, -12.6, 51], explosionado: [83, -114.54, 89.66] },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [36, -12.6, 51], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0] },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [130, -12.6, 51], explosionado: [83, -114.54, 89.66] },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [130, -12.6, 51], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0] },
    { pos: 51, nombre: 'Arandela', nodo: 'a51', material: 'acero', montado: [36, -12.6, 120], explosionado: [83, -114.54, 89.66] },
    { pos: 50, nombre: 'Tornillo M6x8', nodo: 't50', material: 'oscuro', montado: [36, -12.6, 120], explosionado: [83, -141.23, 89.66], rot: [180, 0, 0] },
    { pos: 1, nombre: 'Placa inferior (vista de detalle)', nodo: 'p1r', material: 'acero', montado: [0, 0, 0], explosionado: [304.78, 783.92, 306.5], soloExplosionado: true },
    { pos: 30, nombre: 'Palanca', nodo: 'l30', material: 'acero', montado: [53.47, 7, 51], explosionado: [360, 943, 357.5] },
    { pos: 31, nombre: 'Arandela', nodo: 'a31', material: 'acero', montado: [53.22, 2, 51], explosionado: [359.75, 907.74, 357.5] },
    { pos: 34, nombre: 'Distanciador', nodo: 's34', material: 'acero', montado: [22.53, 0, 51], explosionado: [329.06, 856.7, 357.5] },
    { pos: 34, nombre: 'Distanciador', nodo: 's34', material: 'acero', montado: [83.93, 0, 51], explosionado: [390.46, 856.7, 357.5] },
    { pos: 32, nombre: 'Arandela', nodo: 'a32', material: 'acero', montado: [53.19, -13, 51], explosionado: [359.72, 689.99, 357.5] },
    { pos: 33, nombre: 'Tuerca', nodo: 'n33', material: 'oscuro', montado: [53.22, -21, 51], explosionado: [359.75, 637.92, 357.5] },
    { pos: 36, nombre: 'Soporte', nodo: 'b36', material: 'acero', montado: [49.72, -21, 51], explosionado: [356.25, 600.17, 357.5] },
    { pos: 35, nombre: 'Tornillo M8x12', nodo: 't35', material: 'oscuro', montado: [22.48, -24, 51], explosionado: [329.01, 523.99, 357.5], rot: [180, 0, 0] },
    { pos: 35, nombre: 'Tornillo M8x12', nodo: 't35', material: 'oscuro', montado: [83.93, -24, 51], explosionado: [390.46, 500.85, 357.5], rot: [180, 0, 0] },
    { pos: 21, nombre: 'Leva', nodo: 'c21', material: 'acero', montado: [142.79, -11, 51], explosionado: [449.32, 476.13, 357.5] },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [171.56, -29, 51], explosionado: [478.09, 417.24, 357.5] },
    { pos: 25, nombre: 'Perno', nodo: 'b25', material: 'oscuro', montado: [171.33, -29, 51], explosionado: [477.86, 373.27, 357.5], rot: [180, 0, 0] },
    { pos: 22, nombre: 'Leva', nodo: 'c22', material: 'acero', montado: [62.7, -11, 51], explosionado: [369.23, 476.18, 357.5] },
    { pos: 23, nombre: 'Arandela', nodo: 'a23', material: 'acero', montado: [62.72, -21, 51], explosionado: [369.25, 422.47, 357.5] },
    { pos: 23, nombre: 'Arandela', nodo: 'a23', material: 'acero', montado: [142.74, -21, 51], explosionado: [449.27, 407.18, 357.5] },
    { pos: 24, nombre: 'Tornillo M8x20', nodo: 't24', material: 'oscuro', montado: [62.97, -23, 51], explosionado: [369.5, 376, 357.5], rot: [180, 0, 0] },
    { pos: 24, nombre: 'Tornillo M8x20', nodo: 't24', material: 'oscuro', montado: [142.74, -23, 51], explosionado: [449.27, 360.99, 357.5], rot: [180, 0, 0] },
    { pos: 10, nombre: 'Rodillo', nodo: 'r10', material: 'acero', montado: [34.83, -29, 51], explosionado: [341.36, 414.73, 357.5] },
    { pos: 25, nombre: 'Perno', nodo: 'b25', material: 'oscuro', montado: [35.03, -29, 51], explosionado: [341.56, 369.36, 357.5], rot: [180, 0, 0] },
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

/**
 * Pusher de Knuro (999 9001, SAP 3300138377) — manual KF 3.01, pág. 123 (16.1.7 «Pusher»).
 * La lámina es un render raster en perspectiva, no una isométrica vectorial: se mide con `comparar_px.py` (silueta por color, cámara
 * en perspectiva ajustada); ronda 3: ninguna pieza llega aún a 95/5 (ver NOTAS.md del taller). Cotas: cilindro Festo CRDSNU-32-100 (Ø32, vástago Ø12 M10x1,25); el
 * resto, proporciones de la imagen con la escala del cilindro. Geometría: taller
 * `C:/Users/orelc/dev/taller-3d/pusher-knuro/gen_pusher.py`. Montado: supuesto (el manual no acota).
 * Marco en mm: X = de través, Y = altura, Z = eje del pusher (+ hacia la placa de empuje).
 */
export const PUSHER_KNURO: Modelo3D = {
  id: 'knuro-pusher',
  titulo: 'Pusher completo · Knuro',
  enConjunto: 'el pusher',
  glb: 'modelos3d/knuro-pusher.glb',
  piezas: [
    { pos: 1, nombre: 'Cilindro CRDSNU-32-100', nodo: 'k0566', material: 'acero', montado: [0, 0, -33], explosionado: [0, 0, -225.5] },
    { pos: 2, nombre: 'Brida', nodo: 'f1045', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 34.8] },
    { pos: 3, nombre: 'Guía para empujador', nodo: 'g1016', material: 'acero', montado: [0, 0, 0], explosionado: [0, 0, 67.1] },
    { pos: 4, nombre: 'Casquillo', nodo: 'c1018', material: 'oscuro', montado: [-35, 0, 114], explosionado: [-35, 0, 272.1] },
    { pos: 4, nombre: 'Casquillo', nodo: 'c1018', material: 'oscuro', montado: [35, 0, 114], explosionado: [35, 0, 272.1] },
    { pos: 5, nombre: 'Varilla deslizante', nodo: 'v1017', material: 'acero', montado: [-35, 0, 15], explosionado: [-35, 0, 355.2] },
    { pos: 5, nombre: 'Varilla deslizante', nodo: 'v1017', material: 'acero', montado: [35, 0, 15], explosionado: [35, 0, 355.2] },
    { pos: 6, nombre: 'Placa de empuje', nodo: 'p9002', material: 'acero', montado: [0, 0, 245], explosionado: [0, 0, 624.3] },
  ],
  variantes: [
    { id: 'pusher', etiqueta: 'Pusher', fig: '16.1.7', conjunto: '999 9001', identificacion: 'Cilindro con brida, guía y placa de empuje',
      partes: { 1: '999 0566', 2: '999 1045', 3: '999 1016', 4: '999 1018', 5: '999 1017', 6: '999 9002' } },
  ],
  vistaLamina: { dir: [-1, 0.35, -0.45], objetivo: [0, 0, 180] },
  altoVisor: 420,
  nota: 'Montado supuesto: el manual no acota el montaje. Proporciones tomadas de la lámina (render en perspectiva).',
  fuente: 'Manual Knuro KF 3.01, pág. 123 (16.1.7)',
}

export const MODELOS_3D: readonly Modelo3D[] = [PRISMA_B142, CARRO_B142, PUSHER_KNURO]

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
