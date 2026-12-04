/**
 * Taller de armado y desarmado de la BAADER 142 (plan `docs/repuestos-3d/TALLER_MAESTRO.md`, opción A).
 *
 * Capa chica sobre el registro `modelos3d.ts` (el mismo de la ficha de Repuestos): dice qué figuras forman
 * cada herramienta, dónde se montan en la máquina, cómo se mueven y qué falta (cajas fantasma, nunca formas
 * inventadas). La numeración de estaciones 1–9 es nuestra: el orden del recorrido del pescado (el manual 498
 * nombra las herramientas por función, sin número).
 *
 * Marco de la escena: el del mecanismo del excavador A (mm; X = avance del carro, Y = arriba, Z = hacia el
 * lado del pescado). La escena lo refleja en X para la vista del operador, como el taller Inkworks.
 */
import { MODELOS_3D, type Modelo3D, type Vec3 } from '@/data/modelos3d'
import {
  BETA, CARRO_TOP, ENCODER, LA, O, PINON, PITCH, PRISMAS_TRAMO, S, TRAVEL, Z_HERRAMIENTA, Z_PLACA,
  cicloExcavadorA, type EstadoA,
} from './excavadorA'

export type Motor = 'SM1' | 'SM2' | 'SM3' | 'SM4' | 'SM5'

/** Figura del catálogo que todavía no tiene modelo cerrado: se dibuja como caja punteada con su número. */
export interface Fantasma {
  fig: string
  nombre: string
  /** Página del PDF 499 (o la nota «sin lámina»). */
  pag?: number
  nota?: string
}

/**
 * Grupo que mueve una pieza. Cada uno gira alrededor de Z del mecanismo:
 * `eje` en O (brazo), `herramienta` en la punta del brazo (caja), `inclinacion` = herramienta + LEAN
 * (rascador y cuchilla), `barra` en el punto fijo F, `polea`/`pinon`/`encoder` en sus ejes de la placa de motores.
 */
export type GrupoMovil = 'fijo' | 'eje' | 'herramienta' | 'inclinacion' | 'barra' | 'polea' | 'pinon' | 'encoder'

/**
 * Marco de la lámina → marco del grupo, igual que `excFrame` del kit: los GLB vienen en mm de la lámina
 * (X = b, Y = z, Z = a). '103' gira +90° en Y; '82' gira −90° (y los dos reflejan Z, compensado por el espejo de la raíz).
 */
export type MarcoLamina = '103' | '82'

/** Dónde va un nodo (o todos) de un modelo del registro, dentro de su grupo móvil. */
export interface Colocacion {
  modelo: string
  /** Nodos del GLB (sin `{v}`); `null` = todas las piezas del modelo. */
  nodos: readonly string[] | null
  grupo: GrupoMovil
  marco: MarcoLamina
  /** Origen del marco en el grupo (mm del mecanismo). */
  pos: Vec3
  /** Giro extra del marco alrededor de Z del grupo (grados): BETA de la caja. */
  rz?: number
  /** Corrimiento extra en mm de la lámina que el registro no trae (barra: 30,1 × f de la fig. 105). */
  extra?: Vec3
}

export interface Herramienta {
  /** 1–9, orden del recorrido del pescado (numeración nuestra). */
  est: number
  /** Nombre del manual 498. */
  nombre: string
  corto: string
  /** Nombre del catálogo 499. */
  nombre499: string
  motor?: Motor
  /** Interruptor del panel, si tiene (1 = excavador A, 2 = puntero, 3 = corte princesa). */
  interruptor?: number
  queHace: string
  /** Ids de `MODELOS_3D` (uno por figura). */
  figuras: readonly string[]
  fantasmas: readonly Fantasma[]
  /** Centro de la estación a lo largo de la línea (mm, X del mecanismo). Esquema: el catálogo no acota. */
  x: number
  montaje: readonly Colocacion[]
  ciclo?: (phi: number, rayas?: number) => EstadoA
}

// Separación entre estaciones: esquema (decisión 04-12 #taller-esqueleto). El A queda en su propio marco (x = 0).
const PASO = 520
const xEst = (est: number) => (est === 9 ? 720 : est === 8 ? 0 : -720 - (7 - est) * PASO)

const F105 = 0.91 / 1.03
const REST_PLACA: Vec3 = [S[0], S[1], Z_PLACA]
const relPlaca = (p: readonly [number, number]): Vec3 => [S[0] - p[0], S[1] - p[1], Z_PLACA]

/** Montaje del excavador A: el mismo armado del taller Inkworks (ronda 10). */
const MONTAJE_A: readonly Colocacion[] = [
  // Eje del soporte: brazo oscilante A (fig. 82), palanca 7 con su tornillo 9 (fig. 83) y anillo de ajuste 4 (fig. 103).
  { modelo: 'baader-142-brazo-a', nodos: null, grupo: 'eje', marco: '82', pos: [0, 0, 60] },
  { modelo: 'baader-142-soporte-b', nodos: ['soporteB_palanca7', 'soporteB_tornillo9'], grupo: 'eje', marco: '103', pos: [0, 0, 29.6] },
  { modelo: 'baader-142-rascador-a', nodos: ['anillo4'], grupo: 'eje', marco: '103', pos: [LA, 0, Z_HERRAMIENTA] },
  // Caja de la punta del brazo con la cubrejunta 5 y el perno 6 (giran BETA); rascador 1 y cuchilla 2 con la inclinación.
  { modelo: 'baader-142-rascador-a', nodos: ['caja7', 'lasche5', 'perno6'], grupo: 'herramienta', marco: '103', pos: [0, 0, 0], rz: BETA },
  { modelo: 'baader-142-rascador-a', nodos: ['rascador1', 'cuchilla2'], grupo: 'inclinacion', marco: '103', pos: [0, 0, 0] },
  // Barra de tracción de 335 mm (fig. 105).
  { modelo: 'baader-142-barra-traccion', nodos: null, grupo: 'barra', marco: '82', pos: [0, 0, 0], extra: [0, 0, 30.1 * F105] },
  // Placa de motores del SM4 (fig. 27): fija, salvo la polea con la palanca 14, el piñón y el encoder.
  { modelo: 'baader-142-caja-accionamiento', grupo: 'fijo', marco: '103', pos: REST_PLACA, nodos: [
    'placaSM', 'lager10_cuerpo', 'lager10_eje', 'lager10_rodamiento_a', 'lager10_rodamiento_b', 'lager10_distanciador', 'lager10_seguro25',
    'lager10_seguro52', 'motor9', 'tensor7_brazo', 'tensor7_arandela42a', 'tensor7_rodamiento1', 'tensor7_rodamiento2', 'tensor7_rodamiento3',
    'tensor7_arandela42b', 'tensor7_arandela42c', 'tensor7_tornillo41', 'tensor7_tornillo36', 'sensor21_sensor', 'sensor21_tuerca_a',
    'sensor21_tuerca_b', 'sensor21_caja10', 'encoder_soporte70', 'encoder_transductor78', 'correa44', 'correa81'] },
  { modelo: 'baader-142-caja-accionamiento', grupo: 'polea', marco: '103', pos: [0, 0, Z_PLACA], nodos: [
    'palanca14_palanca', 'palanca14_tope_arriba', 'palanca14_tuerca_arriba', 'palanca14_tope_abajo', 'palanca14_tuerca_abajo',
    'palanca14_tornillo23', 'polea130_polea', 'polea130_casquillo20'] },
  { modelo: 'baader-142-caja-accionamiento', grupo: 'pinon', marco: '103', pos: relPlaca(PINON), nodos: ['pinon8_pinon', 'pinon8_pasador3', 'encoder_p28_72', 'encoder_tornillos73'] },
  { modelo: 'baader-142-caja-accionamiento', grupo: 'encoder', marco: '103', pos: relPlaca(ENCODER), nodos: ['encoder_p42_75', 'encoder_cubo76'] },
]

export const HERRAMIENTAS_B142: readonly Herramienta[] = [
  { est: 1, nombre: 'Chapaleta medidora de largos', corto: 'Medición', nombre499: 'Medición de longitud', queHace: 'Mide el largo al pasar.',
    figuras: [], fantasmas: [{ fig: '12', nombre: 'Medición de longitud', pag: 58 }], x: xEst(1), montaje: [] },
  { est: 2, nombre: 'Palpador de medición', corto: 'Palpador', nombre499: 'Dispositivo de medición · Codificador de ángulo', queHace: 'Dos puntas registran el contorno y el ano.',
    figuras: [], fantasmas: [
      { fig: '35', nombre: 'Dispositivo de medición (cilindro, correa y encoder)', pag: 114 },
      { fig: '40', nombre: 'Codificador de ángulo (B13)', pag: 124 },
      { fig: '—', nombre: 'Puntas de toque', nota: 'sin lámina propia' },
    ], x: xEst(2), montaje: [] },
  { est: 3, nombre: 'Centraje', corto: 'Centraje', nombre499: 'Zentrierung Meßeinrichtung', motor: 'SM1', queHace: 'Centra el pescado.',
    figuras: [], fantasmas: [{ fig: '41', nombre: 'Centraje del dispositivo de medición', pag: 126 }], x: xEst(3), montaje: [] },
  { est: 4, nombre: 'Puntero', corto: 'Puntero', nombre499: 'Punzón premontado · Dedo palpador · Tobera', interruptor: 2, queHace: 'Penetra en la zona del ano.',
    figuras: [], fantasmas: [
      { fig: '57', nombre: 'Punzón premontado', pag: 162, nota: 'en ronda (otra sesión)' },
      { fig: '65', nombre: 'Dedo palpador', pag: 177, nota: 'cerrado; falta su GLB en la app' },
      { fig: '66', nombre: 'Tobera', pag: 178 },
    ], x: xEst(4), montaje: [] },
  { est: 5, nombre: 'Cuchilla hendedora', corto: 'Cuchilla', nombre499: 'Schlitzmesser · cuchillo de ranurar', motor: 'SM2', queHace: 'Abre el pescado con el disco Ø120.',
    figuras: [], fantasmas: [
      { fig: '54', nombre: 'Cuchillo de ranurar', pag: 150 }, { fig: '55', nombre: 'Brazo oscilante', pag: 154 },
      { fig: '56', nombre: 'Cojinete de cuchilla con el disco', pag: 158 }, { fig: '58', nombre: 'Accionamiento palanca basculante', pag: 166 },
      { fig: '61', nombre: 'Eje', pag: 173 }, { fig: '63', nombre: 'Eje de cuchilla', pag: 175 },
      { fig: '136', nombre: 'Cuchilla circular 120/20x1', pag: 394 }, { fig: '50', nombre: 'Centraje de cuchilla', pag: 142 },
    ], x: xEst(5), montaje: [] },
  { est: 6, nombre: 'Aspirador', corto: 'Aspirador', nombre499: 'Grupo de aspiración', motor: 'SM3', interruptor: 3, queHace: 'Saca las vísceras (corte princesa).',
    figuras: [], fantasmas: [
      { fig: '69', nombre: 'Grupo de aspiración', pag: 182 }, { fig: '70', nombre: 'Articulación', pag: 186 },
      { fig: '72', nombre: 'Soporte', pag: 194 }, { fig: '76', nombre: 'Válvula de cierre', pag: 200 },
      { fig: '77', nombre: 'Amortiguador de tracción', pag: 204 }, { fig: '78', nombre: 'Accionamiento', pag: 208 },
      { fig: '102', nombre: 'Cabeza aspirante', pag: 276 },
    ], x: xEst(6), montaje: [] },
  { est: 7, nombre: 'Excavador B', corto: 'Exc. B', nombre499: 'Kratzer B / Raspador B', motor: 'SM5', interruptor: 3, queHace: 'Raspa tras el corte princesa.',
    figuras: [], fantasmas: [
      { fig: '88', nombre: 'Raspador B', pag: 230 }, { fig: '89', nombre: 'Brazo oscilante B', pag: 234 },
      { fig: '90', nombre: 'Amortiguador de tracción', pag: 236 }, { fig: '91', nombre: 'Accionamiento', pag: 240 },
      { fig: '107', nombre: 'Barra de tracción', pag: 290 }, { fig: '106', nombre: 'Raspador B HK', pag: 288 },
    ], x: xEst(7), montaje: [] },
  { est: 8, nombre: 'Excavador A', corto: 'Exc. A', nombre499: 'Kratzer A / Raspador A', motor: 'SM4', interruptor: 1, queHace: 'Baja, raspa la cavidad abdominal y vuelve a cero.',
    figuras: ['baader-142-rascador-a', 'baader-142-barra-traccion', 'baader-142-brazo-a', 'baader-142-soporte-b', 'baader-142-amortiguador-c', 'baader-142-caja-accionamiento'],
    fantasmas: [
      { fig: '81', nombre: 'Raspador A (conjunto)', pag: 214, nota: 'la lámina del conjunto: sus piezas están en las figuras de arriba' },
      { fig: '104', nombre: 'Caja', pag: 284 },
    ],
    x: xEst(8), montaje: MONTAJE_A, ciclo: cicloExcavadorA },
  { est: 9, nombre: 'Guillotina', corto: 'Guillotina', nombre499: 'sin lámina en el catálogo 2014', queHace: 'Corta el esófago (neumática).',
    figuras: [], fantasmas: [{ fig: '—', nombre: 'Guillotina', nota: 'la máquina nueva la tiene (Orel, 04-12); sin lámina en el catálogo 2014' }], x: xEst(9), montaje: [] },
]

/** Base del taller (no es herramienta): transporte con carro (fig. 149) y prismas (fig. 139–141). */
export const TRANSPORTE_B142 = {
  nombre: 'Transporte',
  figuras: ['baader-142-carro', 'baader-142-prisma'] as const,
  fantasmas: [{ fig: '148', nombre: 'Cadena de transporte (tramo estándar)', pag: undefined, nota: 'en preparación' }] as readonly Fantasma[],
  /** Distancia entre carros (mm): 29 eslabones de 35 mm. */
  travel: TRAVEL,
  pitch: PITCH,
  prismas: PRISMAS_TRAMO,
  carroTop: CARRO_TOP,
}

/**
 * Fidelidad por figura. La meta del taller es por pieza: eje ≥ 95 % y sobra ≤ 5 % (método del carro).
 * Las figuras del excavador A se midieron con la otra métrica (tinta a ≤ 1 mm): cuentan como «aprox.»
 * hasta que se midan con la del carro.
 */
export interface Fidelidad { metodo: 'eje-95' | 'tinta-1mm'; /** Posiciones bajo el 95 % (método eje-95). */ abiertas?: readonly number[] }
export const FIDELIDAD: Record<string, Fidelidad> = {
  'baader-142-carro': { metodo: 'eje-95', abiertas: [41] },
  'baader-142-prisma': { metodo: 'tinta-1mm' },
  'baader-142-rascador-a': { metodo: 'tinta-1mm' },
  'baader-142-barra-traccion': { metodo: 'tinta-1mm' },
  'baader-142-brazo-a': { metodo: 'tinta-1mm' },
  'baader-142-soporte-b': { metodo: 'tinta-1mm' },
  'baader-142-amortiguador-c': { metodo: 'tinta-1mm' },
  'baader-142-caja-accionamiento': { metodo: 'tinta-1mm' },
}

export const modeloPorId = (id: string): Modelo3D | undefined => MODELOS_3D.find(m => m.id === id)

/** Una fila del despiece: posición, nombre y números de parte (uno o varios). */
export interface FilaDespiece {
  modelo: string
  fig: string
  pos: number
  nombre: string
  partes: readonly string[]
  /** Variante (prisma 40°/80°/100°), si el modelo tiene más de una. */
  variante?: string
  /** Pieza bajo el 95 % por pieza (o medida con otra métrica). */
  aprox: boolean
}

/** Despiece de una figura: una fila por posición y número de parte (sin repetir las piezas que van varias veces). */
export function despieceDe(idModelo: string): FilaDespiece[] {
  const m = modeloPorId(idModelo)
  if (!m) return []
  const fid = FIDELIDAD[idModelo]
  const aprox = (pos: number) => !fid || fid.metodo !== 'eje-95' || (fid.abiertas ?? []).includes(pos)
  const filas = new Map<string, FilaDespiece>()
  const varias = m.variantes.length > 1
  for (const v of m.variantes) {
    for (const p of m.piezas) {
      const raw = v.partes[p.pos]
      const partes: readonly string[] = raw === undefined ? [] : typeof raw === 'string' ? [raw] : raw
      const clave = partes.length ? `${p.pos}|${partes.join(',')}` : `${p.pos}|${p.nombre}`
      const ya = filas.get(clave)
      if (ya) { if (varias && ya.variante && !ya.variante.includes(v.etiqueta)) ya.variante += ` · ${v.etiqueta}`; continue }
      filas.set(clave, { modelo: idModelo, fig: v.fig, pos: p.pos, nombre: p.nombre, partes, variante: varias ? v.etiqueta : undefined, aprox: aprox(p.pos) })
    }
  }
  return [...filas.values()].sort((a, b) => a.pos - b.pos)
}

/** Insignia de la herramienta: posiciones cerradas al 95 % sobre el total. */
export function insigniaDe(figuras: readonly string[]): { cerradas: number; total: number } {
  let cerradas = 0, total = 0
  for (const id of figuras) for (const f of despieceDe(id)) { total++; if (!f.aprox) cerradas++ }
  return { cerradas, total }
}

/** Nodos que un montaje pide, por modelo (para verificar contra los GLB). */
export function nodosPedidos(h: Herramienta): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  for (const c of h.montaje) {
    const m = modeloPorId(c.modelo)
    if (!m) continue
    const set = out.get(c.modelo) ?? new Set<string>()
    for (const n of c.nodos ?? m.piezas.map(p => p.nodo)) set.add(n)
    out.set(c.modelo, set)
  }
  return out
}

export const PIVOTES = { eje: O, polea: S, pinon: PINON, encoder: ENCODER } as const
