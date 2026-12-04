/**
 * Cinemática del excavador «A» de la BAADER 142, como función pura (sin three).
 *
 * Portada del taller Inkworks `ficha/js/mechanisms/excavador-a.js` (ronda 10), que sigue siendo el banco
 * de pruebas: aquí no se cambia ninguna medida. El kit trabaja en unidades de 100 mm; aquí todo va en mm.
 *
 * REAL (manual 498 y catálogo 499): largos de las dos bielas (335 y 408 mm), 220 mm de la punta al carro,
 * posición cero = la más alta, interruptor 1 (1 raya ≈ 5 mm), inclinación de 15° (tabla 12.9).
 * SUPUESTO (no viene acotado): largo del brazo, radios de palancas, punto fijo de la barra, ángulos de giro,
 * la curva de bajada (la real la calcula el controlador A3C por pescado) y el ritmo.
 *
 * Marco del mecanismo: plano XY, Z hacia el lado del pescado, el carro avanza en +X. La vista del operador
 * lo refleja en X (los carros van de derecha a izquierda); ese espejo lo aplica la escena, no esta función.
 */

const D2R = Math.PI / 180
const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
/** Escalón suave entre a y b (mismo `smooth` del kit). */
export const suave = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t) }

export type P2 = readonly [number, number]

// ---------- geometría (mm) ----------
export const O: P2 = [0, 300]            // eje del soporte (fig. 81 pos. 5)
export const LA = 300                    // largo del brazo oscilante (supuesto)
export const A0 = 0                      // ángulo del brazo en cero (arriba)
export const A1 = -28                    // ángulo de trabajo (supuesto)
export const ROD = 335                   // barra de tracción (manual 12.6.3) — REAL
export const RC = 90                     // radio de la cubrejunta (supuesto)
export const LEVER0 = 100                // ángulo de la cubrejunta con la herramienta a 15°
export const LEAN = -15                  // inclinación (tabla 12.9), punta hacia aguas arriba
export const TOOL = 235                  // del eje de la caja a la punta de la cuchilla (supuesto)
export const LK = 408                    // biela con amortiguador (manual 12.7.4) — REAL
export const RL = 100                    // palanca del soporte (supuesto)
export const RP = 55                     // radio del perno en la polea del SM4 (supuesto)
export const DELTA = 12                  // cuánto cede el resorte al raspar (ilustrativo)
const AMID = (A0 + A1) / 2

/** Punto fijo de la barra de tracción (supuesto; el video no muestra dónde se ancla). */
export const F: P2 = [
  O[0] + RC * Math.cos(LEVER0 * D2R) - (ROD - LA) * Math.cos(AMID * D2R),
  O[1] + RC * Math.sin(LEVER0 * D2R) - (ROD - LA) * Math.sin(AMID * D2R),
]
const qOf = (a: number): P2 => [O[0] + RL * Math.cos((a + 180) * D2R), O[1] + RL * Math.sin((a + 180) * D2R)]
const QM = qOf(AMID)
/** Centro de la polea P130 del motor paso a paso SM4 (eje de la placa de motores, fig. 27). */
export const S: P2 = [QM[0] - RP, QM[1] - LK]

/** Intersección de dos circunferencias; `pick` elige cuál de las dos soluciones. */
export function cc(p1: P2, r1: number, p2: P2, r2: number, pick: (a: P2, b: P2) => P2): P2 {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], d = Math.hypot(dx, dy)
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d)
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a))
  const mx = p1[0] + (a * dx) / d, my = p1[1] + (a * dy) / d
  return pick([mx - (h * dy) / d, my + (h * dx) / d], [mx + (h * dy) / d, my - (h * dx) / d])
}
/** Punta del brazo (eje de la caja). */
export const eOf = (a: number): P2 => [O[0] + LA * Math.cos(a * D2R), O[1] + LA * Math.sin(a * D2R)]
/** Perno distanciador (fig. 103 pos. 6), donde llega la barra de tracción. */
export const cOf = (a: number): P2 => cc(eOf(a), RC, F, ROD, (p, q) => (p[1] > q[1] ? p : q))
/** Giro de la caja (grados), sin la inclinación. */
export const tauOf = (a: number) => { const e = eOf(a), c = cOf(a); return Math.atan2(c[1] - e[1], c[0] - e[0]) / D2R - LEVER0 }
/** Punta de la cuchilla. */
export const tipOf = (a: number): P2 => { const e = eOf(a), t = (tauOf(a) + LEAN) * D2R; return [e[0] + TOOL * Math.sin(t), e[1] - TOOL * Math.cos(t)] }
export { qOf }

// ---------- pescado, carro y cadena ----------
const TIP0 = tipOf(A0), TIP1 = tipOf(A1)
/** Canto superior del carro: 220 mm bajo la punta en cero (tabla 12.9). */
export const CARRO_TOP = TIP0[1] - 220
export const FISH_R = 50                                  // radio del pescado a la altura del ano (esquema)
export const FISH_Y = TIP1[1] + 45 - FISH_R               // la cuchilla entra 45 mm (ilustrativo)
export const ANUS = 78                                    // ano, desde el centro del pescado hacia la cola (esquema)
export const PITCH = 35                                   // paso de la cadena 35×19,6 (fig. 148)
/** Cadena estándar (fig. 147–148): 29 eslabones por tramo y 11 prismas. */
export const PRISMAS_TRAMO = [40, 80, 80, 100, 100, 100, 100, 100, 100, 100, 80] as const
export const TRAVEL = 29 * PITCH                          // 1015 mm entre carros (derivado)
const SCRAPE = (90 * TRAVEL) / 800                        // tramo que raspa (ilustrativo)
const SURF = FISH_Y + FISH_R
const bisect = (f: (x: number) => number, lo: number, hi: number) => { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m } return (lo + hi) / 2 }
const A_CROSS = A0 + (A1 - A0) * bisect((w) => tipOf(A0 + (A1 - A0) * w)[1] - SURF, 0, 1)
const U_CROSS = bisect((u) => (A_CROSS - A0) / (A1 - A0) - u * u * (3 - 2 * u), 0, 1)
const TIPC = tipOf(A_CROSS)
/** Origen del carro (esquema): mismo grado de entrada que en el kit. */
export const X0 = (TIPC[0] - ANUS + 10) - ((TIPC[0] - ANUS + 10 + 318) * TRAVEL) / 800
const DOWN = 20
/** Posición del carro según el avance φ (0–360° por pescado). */
export const xcOf = (phi: number) => X0 + (TRAVEL * phi) / 360
/** Interruptor 1 en rayas (−10…+10) → mm detrás del ano. */
export const penMm = (rayas: number) => 10 + rayas * 5
/** Avances (grados) en que la punta empieza a bajar, entra, termina de bajar y termina de raspar. */
export function fases(rayas = 0) {
  const thC = ((TIPC[0] - ANUS + penMm(rayas) - X0) / TRAVEL) * 360
  const thD = thC - DOWN * U_CROSS
  const thP = thD + DOWN
  const thE = thP + (SCRAPE / TRAVEL) * 360
  return { thD, thC, thP, thE }
}
const bajada = (phi: number, rayas: number) => { const f = fases(rayas); return suave(f.thD, f.thP, phi) * (1 - suave(f.thE, f.thE + 22, phi)) }
export const armOf = (phi: number, rayas = 0) => A0 + (A1 - A0) * bajada(phi, rayas)
const apriete = (phi: number, rayas: number) => { const f = fases(rayas); return suave(f.thP - 4, f.thP + 4, phi) * (1 - suave(f.thE - 4, f.thE + 4, phi)) }
/** Altura de la punta sobre el carro (mm). */
export const tipMm = (phi: number, rayas = 0) => tipOf(armOf(phi, rayas))[1] - CARRO_TOP

export type FaseA = 'cero' | 'baja' | 'raspa' | 'sube'
export function faseDe(phi: number, rayas = 0): FaseA {
  const f = fases(rayas)
  if (phi < f.thD || phi >= f.thE + 22) return 'cero'
  if (phi < f.thP) return 'baja'
  if (phi < f.thE) return 'raspa'
  return 'sube'
}

/** Pose plana de un grupo móvil, en el marco del mecanismo (mm, grados alrededor de Z). */
export interface Pose2 { x: number; y: number; rz: number }

/** Estado del excavador en el avance φ: poses de cada grupo y puntos de las bielas. */
export interface EstadoA {
  phi: number
  /** Eje del soporte con el brazo, la palanca 7 y el anillo 4. */
  eje: Pose2
  /** Caja de la punta del brazo (fig. 103: caja, cubrejunta, perno); el rascador y la cuchilla suman LEAN. */
  herramienta: Pose2
  /** Barra de tracción (fig. 105), desde el punto fijo F hacia el perno distanciador. */
  barra: Pose2
  /** Polea P130 y palanca 14 del SM4 (giran en S). */
  polea: number
  /** Piñón P26 del motor (130/26 de la polea) y P42 del encoder (28/42 del piñón). */
  pinon: number
  encoder: number
  /** Biela de 408 con su resorte: del perno de la polea (k) a la palanca del soporte (q); cede `cede` mm. */
  biela: { k: P2; q: P2; cede: number }
  /** Puntos para verificar largos. */
  e: P2; c: P2
  punta: P2
  fase: FaseA
}

/** Ciclo del excavador A: todo sale de un solo ángulo (avance del carro, grados). */
export function cicloExcavadorA(phi: number, rayas = 0): EstadoA {
  const p = ((phi % 360) + 360) % 360
  const a = armOf(p, rayas)
  const cede = DELTA * apriete(p, rayas)
  const e = eOf(a), c = cOf(a), q = qOf(a)
  const k = cc(S, RP, q, LK - cede, (p1, p2) => (p1[0] > p2[0] ? p1 : p2))
  const polea = Math.atan2(k[1] - S[1], k[0] - S[0]) / D2R + 180
  const pinon = polea * (130 / 26)
  return {
    phi: p,
    eje: { x: O[0], y: O[1], rz: a },
    herramienta: { x: e[0], y: e[1], rz: tauOf(a) },
    barra: { x: F[0], y: F[1], rz: Math.atan2(c[1] - F[1], c[0] - F[0]) / D2R },
    polea, pinon, encoder: pinon * (28 / 42),
    biela: { k, q, cede },
    e, c, punta: tipOf(a),
    fase: faseDe(p, rayas),
  }
}

/** Centro del piñón y del encoder en el marco del mecanismo (placa de motores, fig. 27). */
export const PINON: P2 = [S[0], S[1] - 183.2]
export const ENCODER: P2 = [S[0], S[1] - 183.2 - 137.4]
/** Cara del motor de la placa (Z del mecanismo) y la altura Z de la herramienta y la barra. */
export const Z_PLACA = -214
export const Z_HERRAMIENTA = 262
export const Z_BARRA = Z_HERRAMIENTA - 58
/** Giro de la caja en su marco: deja el perno distanciador en LEVER0 (en la lámina queda a 82,7°). */
export const BETA = LEVER0 - Math.atan2(105.8, 13.6) / D2R
