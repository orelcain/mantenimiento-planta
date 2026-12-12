/* =========================================================================
   EXCAVADOR «A» (rascador / raspador A) de la BAADER 142.
   Fuentes (solo documentación de la máquina real):
     - Catálogo EK14200000001 (2014-12-10), Fig. 81  1420900000_E1 «Raspador A»
     - Catálogo EK14200000001 (2014-12-10), Fig. 103 1424106000_A2 «Rascador A, HK»
     - Manual de instrucciones 142 (2005-12-E): 10.5, 11.5, 12.6.3, 12.7.4, 12.8, 12.9, 13.3
   REAL: piezas, nombres, números de parte, largos de las dos bielas (335 y 408 mm),
         altura de 220 mm sobre el carro, pescado en posición dorsal y cola adelante,
         posición cero = la más alta, interruptor 1 (1 raya = 1 % = unos 5 mm).
   SUPUESTO (no viene acotado en las láminas): largo del brazo, radios de palancas,
         ubicación del punto fijo de la barra de tracción, ángulos de giro, forma del
         pescado y la curva de bajada (la real la calcula el controlador A3C por pescado).
   VIDEO (03-12, tercera ronda; detalle en NOTA.md):
     - Cuál es el «A»: manual dib. 9 (pos. 9 = hoja del excavador A, pos. 7 = excavador B,
       pos. 4 = aspirador) y tabla 12.9 (x: aspirador 875, A 1070, B 1120 mm). En Normar
       mYyE7-nPwGU 2:20 el A es el tubo corto biselado del medio, colgado de su caja; el B,
       el de la izquierda; el tubo grande que entra tras el disco es el aspirador.
     - Inclinación: con la máquina en cero (mYyE7-nPwGU 2:20) la punta del A queda corrida
       hacia aguas arriba (hacia la cabeza del pescado que llega); el B, al revés. Por eso
       LEAN es negativo desde esta ronda. Los 15° son de la tabla 12.9.
     - Los brazos de punta curva que van por fuera del pescado son el dispositivo de
       centraje (dib. 9 pos. 1), no excavadores (cvzaa2lI-jo 0:56-0:58 y 1:33-1:34).
   1 unidad = 100 mm.
   ========================================================================= */
import { HUES, D2R, clamp01, smooth } from '../js/kit.js';
import { buildPrism } from '../js/piezas/prisma.js';
import { excPart, excFrame, excPoint, subKeys } from '../js/piezas/excavador.js';
import { carroPart, LAYOUT as CARRO_LAYOUT } from '../js/piezas/carro-b142.js';
import { fichaCarro } from '../js/catalogo.js';
import { E } from './esqueleto.js';
import { ORG_PLATO, acerar } from './plato-htd.js';

// ---------- geometría del mecanismo (plano XY; Z = hacia el lado del pescado) ----------
const O = [0, 3.0];               // eje del soporte (Fig. 81 pos. 5)
const LA = 3.0;                   // largo del brazo oscilante (supuesto)
const A0 = 0, A1 = -28;            // ángulo del brazo: cero (arriba) y trabajo. En cero la barra de tracción queda horizontal, hacia aguas arriba (video mYyE7-nPwGU 2:20); el giro de 28° es supuesto
const ROD = 3.35;                 // barra de tracción: 335 mm (manual 12.6.3)
const RC = 0.9;                   // radio de la cubrejunta (supuesto)
const LEVER0 = 100;               // ángulo de la cubrejunta con la herramienta a 15°
const LEAN = -15;                 // inclinación (15°, tabla 12.9); punta hacia aguas arriba (video mYyE7-nPwGU 2:20)
const TOOL = 2.35;                // del eje de la caja a la punta de la cuchilla (supuesto)
const AMID = (A0 + A1) / 2;
const F = [                       // punto fijo de la barra de tracción (supuesto; el video no muestra dónde se ancla la del A)
  O[0] + RC * Math.cos(LEVER0 * D2R) - (ROD - LA) * Math.cos(AMID * D2R),
  O[1] + RC * Math.sin(LEVER0 * D2R) - (ROD - LA) * Math.sin(AMID * D2R),
];
const LK = 4.08;                  // biela con amortiguador: 408 mm (manual 12.7.4)
const RL = 1.0;                   // palanca del soporte (supuesto)
const RP = 0.55;                  // radio del perno en la polea del SM4 (supuesto)
const DELTA = 0.12;               // cuánto cede el resorte al raspar (ilustrativo)
const qOf = (a) => [O[0] + RL * Math.cos((a + 180) * D2R), O[1] + RL * Math.sin((a + 180) * D2R)];
const QM = qOf(AMID);
const S = [QM[0] - RP, QM[1] - LK];   // centro de la polea del motor paso a paso

// intersección de dos circunferencias; pick elige cuál de las dos soluciones
function cc(p1, r1, p2, r2, pick) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], d = Math.hypot(dx, dy);
  const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
  const mx = p1[0] + (a * dx) / d, my = p1[1] + (a * dy) / d;
  const s1 = [mx - (h * dy) / d, my + (h * dx) / d], s2 = [mx + (h * dy) / d, my - (h * dx) / d];
  return pick(s1, s2);
}
const eOf = (a) => [O[0] + LA * Math.cos(a * D2R), O[1] + LA * Math.sin(a * D2R)];
const cOf = (a) => cc(eOf(a), RC, F, ROD, (p, q) => (p[1] > q[1] ? p : q));          // perno distanciador
const tauOf = (a) => { const e = eOf(a), c = cOf(a); return Math.atan2(c[1] - e[1], c[0] - e[0]) / D2R - LEVER0; };
const tipOf = (a) => { const e = eOf(a), t = (tauOf(a) + LEAN) * D2R; return [e[0] + TOOL * Math.sin(t), e[1] - TOOL * Math.cos(t)]; };

// ---------- pescado y carro ----------
const TIP0 = tipOf(A0), TIP1 = tipOf(A1);
const CARRO_TOP = TIP0[1] - 2.2;      // 220 mm de la punta al canto superior del carro (tabla 12.9)
const FISH_R = 0.5;                   // radio del pescado a la altura del ano (esquema)
const FISH_Y = TIP1[1] + 0.45 - FISH_R;   // la cuchilla entra 45 mm (ilustrativo)
const FISH_L = 6.0;                   // pescado de 600 mm (esquema)
const ANUS = 0.78;                    // ano, medido desde el centro hacia la cola (esquema)
// Cadena de transporte: un carro por tramo. Hay dos variantes en el catálogo:
//  - 'estandar' (Fig. 147 y 148, 6 tramos 1421722000): 11 prismas, 40° | 80° ×2 | 100° ×7 | 80°. El tramo suma
//    29 eslabones de 35 mm = 1015 mm (derivado: el catálogo no da el largo). Es la de los videos (11 prismas por carro).
//  - '7SK' (Fig. 159 y 160, 7 tramos 1422701000): «Longitud parcial de cadena, 875 mm» = 25 eslabones; 9 prismas, 40° | 80° | 100° ×6 | 80°.
// Cuál lleva la planta no está confirmado (propuesta 03-12): se cambia aquí y todo lo demás se recalcula.
const CHAIN = 'estandar';
const PITCH = E.cadenaPasoMm / 100;   // paso de la cadena de rodillos 35×19,6 (Fig. 148 pos. 2–5)
const CHAINS = {
  estandar: { links: E.cadenaEslabonesTramo, deg: [40, 80, 80, 100, 100, 100, 100, 100, 100, 100, 80] },
  '7SK': { links: 25, deg: [40, 80, 100, 100, 100, 100, 100, 100, 80] },
};
const TRAVEL = CHAINS[CHAIN].links * PITCH;   // distancia entre carros: 10,15 (1015 mm) o 8,75 (875 mm)
// Hasta la sexta ronda TRAVEL era 8 (800 mm, esquema). Para que las fases caigan en los mismos grados, X0 se
// recalcula desde el valor que tenía con TRAVEL = 8 (−3,18) y el tramo que raspa se escala con TRAVEL (ilustrativo).
const SCRAPE = 0.9 * TRAVEL / 8;      // tramo que raspa el excavador «A» (ilustrativo)
const xcOf = (phi) => X0 + (TRAVEL * phi) / 360;
const rayas = (s) => Math.round((s.input - 0.5) * 20);          // interruptor 1: -10 … +10
const penMm = (s) => 10 + rayas(s) * 5;                         // mm detrás del ano
// La penetración se define donde la punta CRUZA la superficie del pescado, no donde termina de bajar.
const SURF = FISH_Y + FISH_R;                                   // lomo ventral a la altura del ano
const bisect = (f, lo, hi) => { for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; };
const A_CROSS = A0 + (A1 - A0) * bisect((w) => tipOf(A0 + (A1 - A0) * w)[1] - SURF, 0, 1);   // ángulo en que la punta toca el pescado
const U_CROSS = bisect((u) => (A_CROSS - A0) / (A1 - A0) - u * u * (3 - 2 * u), 0, 1);        // fracción de la bajada en ese instante
const TIPC = tipOf(A_CROSS);
const X0 = (TIPC[0] - ANUS + 0.1) - (TIPC[0] - ANUS + 0.1 + 3.18) * TRAVEL / 8 - 4.52;   // v4: −4,52 u (≈ −70 px de lámina en x) = calce con c1→c0 de la Fig. 2, con 3 carros   // origen del carro (esquema): mismo grado de entrada que con TRAVEL = 8
const DOWN = 20;                                                // grados de avance que dura la bajada (ilustrativo)
const thC = (s) => ((TIPC[0] - ANUS + penMm(s) / 100 - X0) / TRAVEL) * 360;   // avance en que la punta entra
const thD = (s) => thC(s) - DOWN * U_CROSS;
const thP = (s) => thD(s) + DOWN;
const thE = (s) => thP(s) + (SCRAPE / TRAVEL) * 360;
// La ventana de trabajo puede caer pasado 360° (X0 corrido en v4) y el ciclo va de 0 a 360: se lleva phi a la vuelta que
// empieza justo antes de la bajada (los carros están separados 360°: es el carro siguiente).
const enCiclo = (phi, s) => { const a = thD(s) - 10; return a + ((((phi - a) % 360) + 360) % 360); };
const down = (phi, s) => { const p = enCiclo(phi, s); return smooth(thD(s), thP(s), p) * (1 - smooth(thE(s), thE(s) + 22, p)); };
const armOf = (phi, s) => A0 + (A1 - A0) * down(phi, s);
const squeeze = (phi, s) => { const p = enCiclo(phi, s); return smooth(thP(s) - 4, thP(s) + 4, p) * (1 - smooth(thE(s) - 4, thE(s) + 4, p)); };
const tipMm = (phi, s) => (tipOf(armOf(phi, s))[1] - CARRO_TOP) * 100;

export default {
  id: 'excavador-a',
  meta: {
    pageTitle: 'Excavador A · BAADER 142',
    fig: 'Fig. 81 + 103',
    caption: 'BAADER 142 · excavador «A» (rascador A, HK) · catálogo EK14200000001',
    title: 'Cómo el <em>excavador A</em> baja, raspa y vuelve a cero',
    lede: 'Un motor paso a paso mueve dos bielas. La de 408 mm fija la altura y la de 335 mm fija la inclinación. El pescado pasa por debajo, de cola y boca arriba.',
    titleBlock: { title: 'Excavador «A»', dwg: '1420900000', scale: 'ilustrativa' },
    alt: 'Modelo 3D interactivo del excavador A de la BAADER 142',
    layout: 'sheet',
  },
  cycle: 360,
  start: 150,
  phases: [
    { name: 'Espera en cero', nick: 'arriba', list: 'Cero', short: 'CERO', key: 'En posición cero', color: HUES.grey,
      text: 'La herramienta espera en su posición cero, que es la más alta. Si un pescado quedó mal medido, pasa por debajo sin que lo toque.' },
    { name: 'Baja y penetra', nick: 'entra', list: 'Baja', short: 'BAJA', key: 'Bajando', color: HUES.blue,
      text: 'El motor SM4 gira la polea y el brazo oscilante baja. La cuchilla entra justo detrás del ano y separa el recto. El interruptor 1 corre ese punto: una raya son unos 5 mm.' },
    { name: 'Raspa', nick: 'raspa', list: 'Raspa', short: 'RASPA', key: 'Raspando', color: HUES.red,
      text: 'La cuchilla abre los huecos de espinas y el riñón en la parte trasera de la cavidad, y el tubo aspira la sangre. El resorte del amortiguador deja que la herramienta ceda si el pescado empuja.' },
    { name: 'Sube y vuelve a cero', nick: 'sale', list: 'Sube', short: 'SUBE', key: 'Subiendo', color: HUES.ochre,
      text: 'Al terminar su tramo, el brazo sube y el excavador «B» sigue desde ahí hacia la cabeza. La herramienta queda arriba hasta el pescado siguiente.' },
  ],
  bounds: (s) => [0, thD(s), thP(s), thE(s)],
  instances: { count: 1, label: 'Excavador «A» · un pescado', short: 'Exc. A', offset: [0] },
  driver: {
    inputLabel: 'Interruptor 1',
    inputHint: 'Corre el punto de penetración. Una raya es el 1 % del largo ano-cabeza, unos 5 mm. A la izquierda entra antes; a la derecha, más tarde.',
    input: 0.5,
    target: () => 10,
    inputFormat: (x) => { const r = Math.round((x - 0.5) * 20); return r === 0 ? '0' : `${r > 0 ? '+' : '−'}${Math.abs(r)} rayas`; },
    inertia: 2,
    degPerSec: (rate) => (rate / 60) * 360,
  },
  speeds: [4, 2, 1],
  speed: 2,
  gauge: { max: 250, minor: 10, major: 50, label: 'PUNTA SOBRE EL CARRO', unit: 'mm', value: (s) => tipMm(s.phi[0], s), readout: (v) => Math.round(v) },
  plot: { label: 'Altura de la punta según avanza el carro', x: (phi) => phi / 360, y: (phi, s) => tipMm(phi, s), yUnit: 'mm', xTicks: ['entra', 'avance del carro', 'sale'], yMin: 250 },
  chart: { label: 'Diagrama del ciclo', note: 'Arrastra para recorrer el paso de un pescado. La curva de bajada es ilustrativa: la real la calcula el controlador A3C para cada pescado.', markers: [{ at: (s) => thC(s), kind: 'tick' }] },
  layers: [{ key: 'wall', label: 'Pared', on: true }, { key: 'fish', label: 'Pescado', on: true }],
  view: { target: [-0.6, 1.2, 1.4], dir: [-5.5, 3.0, 9], radius: 4.7, radiusFigure: 5.0, radiusCompact: 5.6, minDist: 8, maxDist: 60, box: [[-5.4, -4.1, -2.9], [5.1, 4.8, 4.2]] },
  compactCallouts: ['1', '2', '8', 'A', 'C'],

  build(kit, { state }) {
    const { THREE, part, ghost, M, markLine, inkRing, springGeometry, scene, toon } = kit;
    const root = new THREE.Group();
    scene.add(root);
    // Vista del operador: en la máquina real los carros avanzan de derecha a izquierda
    // (video Normar Trading mYyE7-nPwGU, 1:40). El cálculo sigue en +X; solo se refleja el dibujo.
    root.scale.x = -1;
    const zCyl = (r, len, seg = 36) => new THREE.CylinderGeometry(r, r, len, seg).rotateX(Math.PI / 2);
    const xBar = (len, hy, hz) => new THREE.BoxGeometry(len, hy, hz).translate(len / 2, 0, 0);
    const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.25), 48, r, 16);
    const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
    // Pieza del taller (ronda 9: Fig. 103, 105, 82 y 83), armada, en su marco de montaje. org = dónde cae el origen de la pieza
    // dentro del marco, en mm de su lámina (b, z, a); pos = posición del marco en el grupo; rz = giro alrededor del eje Z del grupo.
    // orz = giro de la pieza alrededor de su eje a dentro del marco (la P130 se dibuja acostada: −π/2 lleva su eje z a b).
    const exc = (key, map, mat, pos = [0, 0, 0], org = [0, 0, 0], rz = 0, orz = 0) => {
      const outer = new THREE.Group(); outer.position.set(...pos); outer.rotation.z = rz;
      const fr = excFrame(THREE, key, map); outer.add(fr);
      for (const k of key.includes(':') ? [key] : subKeys(key)) { const o = excPart(kit, k, mat); o.position.set(...org); o.rotation.z = orz; fr.add(o); }
      return outer;
    };
    const TOOL_Z = 2.62, ROD_Z = TOOL_Z - 0.58;
    // Fig. 103 armada: los ejes a trazos de la lámina unen el agujero de origen de la cubrejunta 5 con el perno 6, y su otro
    // agujero (14, −86) con el agujero de arriba de la cara de la caja 7. Así el perno queda a 91,4 mm del eje (RC supuesto: 90).
    // Apilado en b desde la cara de la caja: brida del rascador (4 mm) y cubrejunta (9,1 mm) hacia el pescado; el cuerpo del
    // perno vuelve hacia el brazo y su espiga pasa por la cubrejunta.
    const L5 = [-13.6, 105.8];                                        // origen de la cubrejunta en (a, z) respecto del eje, mm de la lámina
    const BETA = LEVER0 * D2R - Math.atan2(L5[1], -L5[0]);             // giro que deja el perno en LEVER0 (en la lámina queda a 82,7°)
    const tp = (b, z, a) => { const [x, y, zz] = excPoint('perno6', '103', b, z, a); return [x * Math.cos(BETA) - y * Math.sin(BETA), x * Math.sin(BETA) + y * Math.cos(BETA), zz]; };
    const red = new THREE.LineBasicMaterial({ color: 0xe5482f });
    // rótula (cabeza de articulación): ojo en el plano XY con su vástago hacia +X (o -X con dir = -1)
    const rodEnd = (dir = 1) => {
      const g = new THREE.Group();
      g.add(part(new THREE.TorusGeometry(0.12, 0.045, 10, 24), M.steel));
      g.add(part(xBar(0.22, 0.09, 0.09).translate(dir > 0 ? 0.1 : -0.32, 0, 0), M.steel));
      return g;
    };
    const hexNut = (x, r = 0.085) => at(part(new THREE.CylinderGeometry(r, r, 0.08, 6).rotateZ(Math.PI / 2), M.dark), x, 0, 0);
    const bolts = (r, n, z, rr = 0.035, a0 = 0) => Array.from({ length: n }, (_, k) => at(part(zCyl(rr, 0.05, 6), M.dark), r * Math.cos(a0 + (k * 2 * Math.PI) / n), r * Math.sin(a0 + (k * 2 * Math.PI) / n), z));
    // une varias geometrías en una sola (en vendor no viene BufferGeometryUtils); sirve para la cadena
    const merge = (geos) => {
      const gs = geos.map((g) => { const n = g.index ? g.toNonIndexed() : g; if (!n.attributes.normal) n.computeVertexNormals(); return n; });
      const count = gs.reduce((s, g) => s + g.attributes.position.count, 0);
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3);
      let o = 0;
      for (const g of gs) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
      const m = new THREE.BufferGeometry();
      m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      return m;
    };
    // polea dentada con ventanas, eje Z (video V1 3:22: poleas de correa dentada con aligeramientos)
    const toothed = (r, teeth, depth, holeR = 0, windows = 0) => {
      const sh = new THREE.Shape(), th = 0.035;
      for (let k = 0; k <= teeth * 4; k++) {
        const a = (k / (teeth * 4)) * Math.PI * 2, rr = (k % 4 < 2) ? r : r - th;
        k === 0 ? sh.moveTo(rr * Math.cos(a), rr * Math.sin(a)) : sh.lineTo(rr * Math.cos(a), rr * Math.sin(a));
      }
      if (holeR) { const h = new THREE.Path(); h.absarc(0, 0, holeR, 0, Math.PI * 2, true); sh.holes.push(h); }
      for (let k = 0; k < windows; k++) { const a = (k * 2 * Math.PI) / windows + 0.5, h = new THREE.Path(); h.absarc(0.55 * r * Math.cos(a), 0.55 * r * Math.sin(a), 0.2 * r, 0, Math.PI * 2, true); sh.holes.push(h); }
      return new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -depth / 2);
    };

    // ----- pared entre el lado del pescado y la caja de accionamiento -----
    const wall = at(ghost(new THREE.BoxGeometry(7.5, 8.4, 0.1)), 0.6, 1.0, -0.2);
    root.add(wall);

    // ----- soporte (Fig. 81 pos. 5): fijo a la pared; su eje gira con el brazo -----
    // Lámina base: Fig. 81 «Raspador A» (EK14200000001, p. 209-211). nom() = nombre al tocar la pieza en la ficha.
    const nom = (o, n, nombre, parte, nota = '') => { o.userData.exc81 = { n, nombre, parte, nota }; return o; };
    const sop = nom(new THREE.Group(), '5', 'Soporte (cojinete de rascador)', '1420902000', 'Fig. 81 pos. 5 y Fig. 83');
    root.add(sop);
    sop.add(at(part(zCyl(0.55, 0.7), M.alloy), O[0], O[1], 0.2));
    sop.add(at(part(zCyl(0.62, 0.1), M.steel), O[0], O[1], -0.1));                                 // brida contra la pared
    sop.add(at(part(new THREE.BoxGeometry(0.5, 0.32, 0.72), M.alloy), O[0], O[1] + 0.62, 0.2));    // bloque superior de la carcasa, a todo el fondo (Fig. 81)
    sop.add(at(part(zCyl(0.44, 0.05), M.steel), O[0], O[1], 0.575));                                 // cara frontal escalonada, anillo del rodamiento (Fig. 81)
    sop.add(at(part(new THREE.CylinderGeometry(0.06, 0.06, 0.12, 6).rotateZ(Math.PI / 2), M.dark), O[0] + 0.58, O[1] + 0.18, 0.3));   // tornillo prisionero de la carcasa (Fig. 81)
    for (const b of bolts(0.52, 4, -0.03, 0.04, Math.PI / 4)) { b.position.x += O[0]; b.position.y += O[1]; sop.add(b); }
    const shaft = new THREE.Group();          // todo lo que gira con el eje del soporte
    at(shaft, O[0], O[1], 0);
    root.add(shaft);
    shaft.add(at(part(zCyl(0.2, 1.3, 20), M.steel), 0, 0, -0.5));
    // palanca de apriete 7 del soporte (Fig. 83, con su tornillo 9): brazo hacia atrás; su primer agujero queda a 98,6 mm (RL = 100)
    shaft.add(nom(exc('soporteB:palanca7', '103', M.steel, [0, 0, -0.75 + 1.046]), '5', 'Soporte: palanca de bloqueo (Fig. 83 pos. 7)', '1420902004'), nom(exc('soporteB:tornillo9', '103', M.dark, [0, 0, -0.75 + 1.046]), '5', 'Soporte: tornillo M8x30 (Fig. 83 pos. 9)', '30030830'));

    // ----- brazo oscilante A (Fig. 82, armado: brazo, casquillo 2 y tornillo 3) -----
    shaft.add(nom(exc('brazoA', '82', M.valve, [0, 0, 0.6]), '1', 'Brazo oscilante A completo', '1420911000', 'Fig. 81 pos. 1 y Fig. 82'));
    // anillo de ajuste (Fig. 103 pos. 4) detrás de la caja, en el muñón de la punta del brazo
    shaft.add(nom(exc('anillo4', '103', M.steel, [LA, 0, TOOL_Z], [43, 0, 0]), '103-4', 'Anillo de ajuste', '1420901036', 'Fig. 103 pos. 4'));

    // ----- rascador de membrana (Fig. 103 pos. 1): gira en la caja -----
    const tool = new THREE.Group();
    root.add(tool);
    // caja 7 (gira con la herramienta sobre el muñón del brazo: lleva el casquillo de la Fig. 104), cubrejunta 5 y perno 6
    tool.add(nom(exc('caja7', '103', M.alloy, [0, 0, 0], [0, 0, 0], BETA), '103-7', 'Caja completa del rascador', '1420901049', 'Fig. 103 pos. 7'));
    tool.add(nom(exc('lasche5', '103', M.steel, [0, 0, 0], [-13.08, L5[1], L5[0]], BETA), '103-5', 'Cubrejunta', '1420901037', 'Fig. 103 pos. 5'));
    tool.add(nom(exc('perno6', '103', M.dark, [0, 0, 0], [68, L5[1], L5[0]], BETA), '103-6', 'Perno distanciador', '1420901038', 'Fig. 103 pos. 6'));
    const lean = new THREE.Group();
    lean.rotation.z = LEAN * D2R;
    tool.add(lean);
    // rascador 1 con la brida contra la cara de la caja; la placa contiene el eje de la caja (unwarp en el plano b, z: ranuras
    // rectangulares). La cuchilla 2 va plana contra la cara −b del tubo, en la ranura: en la lámina sale explosionada a lo largo
    // de a (la ranura atraviesa el tubo en a), así que su desplazamiento en la página fija b + a = 38,7 y con b en la ranura da
    // la cara de arriba en z = −203,6 (la punta a 223 mm del eje; TOOL supone 235). a = centrada en el tubo (supuesto).
    lean.add(nom(exc('rascador1', '103', M.valve, [0, 0, 0], [-4, 0, 0]), '103-1', 'Rascador de membrana', '1424102036', 'Fig. 103 pos. 1'));
    lean.add(nom(exc('cuchilla2', '103', M.copper, [0, 0, 0], [-84.25, -203.6, -6.75]), '103-2', 'Cuchilla del rascador', '1424102001', 'Fig. 103 pos. 2'));

    // ----- barra de tracción (Fig. 103 pos. 8, 335 mm) -----
    const rod = new THREE.Group();
    rod.add(exc('barra8', '82', M.steel, [0, 0, 0], [0, 0, 30.1]));      // Fig. 105 armada: ojos a 335 mm, rosca 17 mm adentro
    nom(rod, '103-8', 'Barra de tracción 335 mm', '1420906000', 'Fig. 103 pos. 8 y Fig. 105');
    rod.position.set(F[0], F[1], ROD_Z);
    root.add(rod);
    const post = at(ghost(zCyl(0.1, ROD_Z + 0.15, 16)), F[0], F[1], (ROD_Z - 0.15) / 2);   // punto fijo (esquemático)
    root.add(post);

    // ----- caja de accionamiento (ronda 10): placa SM del SM4 (Fig. 27, pos. 40, columna del medio), soporte 10, palanca 14,
    // polea P130, motor 9, piñón P26, tensor 7, sensor B4 y encoder (Fig. 18 hoja 3). Todo en mm de la lámina (b, z, a) con el
    // origen en el agujero de arriba de la columna 2 (eje de la polea, = S). b = 0 es la cara del motor de la placa (mira al
    // pescado, +Z); las poleas van del otro lado (+b, −Z). Apilado: palanca b −114,5…−94,5 (Z −1,0…−1,2, delante del ojo de la
    // biela en −0,9); correa centrada en b = 34; P28/P42 del encoder en b 47,6…59,6.
    const ZM_OFF = 0;   // v4: placa de motores detrás de la pared de trabajo (z = -0.2). Con FISH_Z > 0, el lado del pescado es +z; ZM_OFF = 5 la ponía delante de la pared (Fig. 2, sin acotar).
    const Zm = -2.14 + ZM_OFF;                                                                 // cara del motor de la placa
    const pl = (a, z) => [S[0] - a * 0.01, S[1] + z * 0.01];                          // punto (a, z) de la placa en la raíz (+a → −X)
    const spin = (a, z) => { const g = new THREE.Group(); const [x, y] = pl(a, z); g.position.set(x, y, 0); root.add(g); return g; };
    const DRV = [S[0], S[1], Zm];
    const drvG = new THREE.Group(); root.add(drvG);   // accionamiento: dentro del cuerpo, oculto en la vista montada
    drvG.add(exc('placaSM', '103', M.steel, DRV));
    drvG.add(exc('lager10', '103', M.alloy, DRV));
    drvG.add(exc('motor9', '103', M.dark, DRV, [0, -183.2, 0]));
    drvG.add(exc('sensor21', '103', M.valve, DRV, [20.7, -61.0, 61.1]));               // sensor B4 (r 86 mm; el casquillo 20 del plato queda a r 73, según la lámina)
    drvG.add(exc('encoder:soporte70', '103', M.steel, DRV, [47.6, -183.2, 0]));
    drvG.add(exc('encoder:transductor78', '103', M.dark, DRV, [47.6, -183.2, 0]));
    // eje de la polea: palanca 14 (agujero de 61,3 mm; la cinemática sigue con RP = 55) y P130 con el alma hacia la placa
    const pulley = spin(0, 0);
    pulley.add(nom(exc('palanca14', '103', M.steel, [0, 0, Zm], [-114.5, 0, 0]), '27-14', 'Palanca 14 del motor paso a paso', '1420210002', 'No es de la Fig. 81 (Fig. 27): ahí se toma la rótula inferior'));
    const plato = exc('polea130', '103', M.alloy, [0, 0, Zm], ORG_PLATO, 0, -Math.PI / 2); plato.traverse((o) => acerar(o, M)); pulley.add(plato);
    pulley.add(at(part(zCyl(0.09, 0.3, 16), M.dark), -RP, 0, -0.95));                // perno de la biela (en el radio RP)
    // piñón P26 en el eje del motor y la P28 del encoder atornillada a su cara de afuera
    const pinion = spin(0, -183.2);
    pinion.add(exc('pinon8', '103', M.dark, [0, 0, Zm], [6.0, 0, 0]));
    pinion.add(exc('encoder:p28_72', '103', M.alloy, [0, 0, Zm], [47.6, 0, 0]));
    pinion.add(exc('encoder:tornillos73', '103', M.dark, [0, 0, Zm], [47.6, 0, 0]));
    const encP = spin(0, -183.2 - 137.4);                                              // soporte 70: encoder 137,4 mm bajo el piñón
    encP.add(exc('encoder:p42_75', '103', M.alloy, [0, 0, Zm], [47.6, 137.4, 0]));
    encP.add(exc('encoder:cubo76', '103', M.steel, [0, 0, Zm], [47.6, 137.4, 0]));
    // correa cerrada sobre varias poleas (línea primitiva), recorrida en sentido antihorario: largo, punto a distancia s y sólido.
    // Radio negativo = polea que apoya por el lomo, por fuera del lazo (el rodillo del tensor), y la correa la rodea al revés.
    const beltLoop = (cs) => {
      const m = cs.reduce((p, c) => [p[0] + c[0][0] / cs.length, p[1] + c[0][1] / cs.length], [0, 0]);
      cs = [...cs].sort((u, v) => Math.atan2(u[0][1] - m[1], u[0][0] - m[0]) - Math.atan2(v[0][1] - m[1], v[0][0] - m[0]));
      const n = cs.length, psi = [];
      for (let i = 0; i < n; i++) {                                                     // tangente exterior de i a i+1 (normal hacia afuera)
        const [c1, r1] = cs[i], [c2, r2] = cs[(i + 1) % n], dx = c2[0] - c1[0], dy = c2[1] - c1[1];
        psi.push(Math.atan2(dy, dx) - Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / Math.hypot(dx, dy)))));
      }
      const segs = [];
      for (let i = 0; i < n; i++) {
        const [c, r] = cs[i], a0 = psi[(i + n - 1) % n], sg = Math.sign(r), da = ((((psi[i] - a0) * sg) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        segs.push({ len: Math.abs(r) * da, p: (s) => [c[0] + r * Math.cos(a0 + s / r), c[1] + r * Math.sin(a0 + s / r)] });
        const [c2, r2] = cs[(i + 1) % n], A = [c[0] + r * Math.cos(psi[i]), c[1] + r * Math.sin(psi[i])], B = [c2[0] + r2 * Math.cos(psi[i]), c2[1] + r2 * Math.sin(psi[i])], T = Math.hypot(B[0] - A[0], B[1] - A[1]);
        segs.push({ len: T, p: (s) => [A[0] + ((B[0] - A[0]) * s) / T, A[1] + ((B[1] - A[1]) * s) / T] });
      }
      const L = segs.reduce((t, g) => t + g.len, 0);
      const at_ = (s) => { s = ((s % L) + L) % L; for (const g of segs) { if (s <= g.len) return g.p(s); s -= g.len; } return segs[0].p(0); };
      const shape = (off) => { const sh = new THREE.Shape(); for (let k = 0; k <= 240; k++) { const q = at_((k / 240) * L), nq = at_((k / 240) * L + 0.001), tx = nq[0] - q[0], ty = nq[1] - q[1], tl = Math.hypot(tx, ty); const x = q[0] + (ty / tl) * off, y = q[1] - (tx / tl) * off; k ? sh.lineTo(x, y) : sh.moveTo(x, y); } return sh; };
      return { L, at: at_, geo: (t, w) => { const sh = shape(t); sh.holes.push(new THREE.Path(shape(0).getPoints())); return new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2); } };
    };
    const RPUL = 130 * 0.05 / (2 * Math.PI), RPIN = 26 * 0.05 / (2 * Math.PI), RE28 = 28 * 0.05 / (2 * Math.PI), RENC = 42 * 0.05 / (2 * Math.PI), RROL = -0.177;   // rodillo Ø32 por el lomo (+1,7 mm del lomo a la línea primitiva)
    // tensor 7: pivote en (78,4; −229,9) de la placa; su rodillo (3 × 6201) aprieta la correa por fuera, sobre el lomo, y se gira
    // hasta que la correa mida 800 mm (queda a −3,6° en la lámina, dentro de la ranura del bloqueo)
    const PIV = pl(78.4, -229.9), ROL0 = [0.336, 1.068];
    const rolAt = (t) => [PIV[0] + ROL0[0] * Math.cos(t) - ROL0[1] * Math.sin(t), PIV[1] + ROL0[0] * Math.sin(t) + ROL0[1] * Math.cos(t)];
    const PINC = pl(0, -183.2), ENCC = pl(0, -183.2 - 137.4);
    const loopT = (t) => beltLoop([[S, RPUL], [PINC, RPIN], [rolAt(t), RROL]]);
    let TT = 0;
    { let lo = -0.3, hi = 0.3, best = 1e9;                                              // el giro más chico que da 8,00 (800 mm)
      for (let k = 0; k <= 240; k++) { const t = lo + ((hi - lo) * k) / 240, e = Math.abs(loopT(t).L - 8.0); if (e < 0.004 && Math.abs(t) < Math.abs(best)) best = t; }
      TT = best < 1e8 ? best : 0; }
    const tens = spin(78.4, -229.9); tens.rotation.z = TT;
    tens.add(exc('tensor7', '103', M.steel, [0, 0, Zm], [6.0, 0, 0]));
    const belt = loopT(TT);
    root.add(at(part(belt.geo(0.04, 0.25), M.rubber, { edges: false }), 0, 0, Zm - 0.34));          // correa HTD 800-5M-25 (Fig. 18 pos. 44)
    const ebelt = beltLoop([[PINC, RE28], [ENCC, RENC]]);
    root.add(at(part(ebelt.geo(0.03, 0.09), M.rubber, { edges: false }), 0, 0, Zm - 0.535));         // correa HTD 450-5M-09 del encoder (Fig. 18 pos. 81)
    const DRIVE = { belt: belt.L * 100, ebelt: ebelt.L * 100, tensor: TT / D2R, roller: rolAt(TT) };
    const beltMarks = [0, 1, 2].map(() => { const m = part(new THREE.BoxGeometry(0.06, 0.06, 0.26), M.dark, { outline: false }); root.add(m); return m; });
    const amo = new THREE.Group();            // origen en el perno de la polea, eje X hacia la palanca
    root.add(amo);
    const BLK = 1.5;                          // bloque de la varilla, medido desde la rótula inferior (esquema)
    amo.add(rodEnd(1), hexNut(0.36));                                               // rótula inferior (pos. 16)
    amo.add(part(new THREE.CylinderGeometry(0.05, 0.05, BLK + 0.2, 12).rotateZ(Math.PI / 2).translate(0.32 + (BLK + 0.2) / 2, 0, 0), M.dark));   // varilla roscada inferior
    amo.add(at(part(new THREE.CylinderGeometry(0.15, 0.15, 0.05, 20).rotateZ(Math.PI / 2), M.steel), 0.46, 0, 0));   // arandela de apoyo
    const upper = new THREE.Group();          // varilla superior con su bloque: se desliza sobre la inferior
    amo.add(upper);
    upper.add(part(new THREE.CylinderGeometry(0.04, 0.04, LK - BLK - 0.45, 12).rotateZ(Math.PI / 2).translate(-(LK - BLK) / 2 - 0.12, 0, 0), M.steel));
    upper.add(rodEnd(-1));                                                          // rótula superior, a la palanca del soporte
    upper.add(at(part(new THREE.BoxGeometry(0.24, 0.34, 0.3), M.alloy), -(LK - BLK), 0, 0));   // bloque (Fig. 81; en el video, la pletina blanca)
    upper.add(at(part(new THREE.BoxGeometry(0.1, 0.16, 0.42), M.alloy), -(LK - BLK), 0.2, 0.06));
    const spring = part(springGeometry(0.13, 9, 0.022).rotateZ(-Math.PI / 2), M.copper, { edges: false });
    spring.position.x = 0.48;
    amo.add(spring);
    nom(amo, '15', 'Amortiguador de presión, 408 ±3 mm', '1420903000', 'Fig. 81 pos. 15 y Fig. 87');
    // tornillería de las dos rótulas (Fig. 81 pos. 16 a 19); dir = hacia qué lado entra el tornillo
    const rotula = (g, pos, largo, parte, dir) => {
      const w = (n, parte2, nombre, r, z) => g.add(nom(at(part(zCyl(r, 0.035, 20), M.alloy), 0, 0, z), n, nombre, parte2));
      w('16', '94000110', 'Arandela 10,2x14x4 (4 en total)', 0.075, -dir * 0.075);
      w('16', '94000110', 'Arandela 10,2x14x4 (4 en total)', 0.075, dir * 0.075);
      w('17', '31800105', 'Arandela 10,5x20x2 (2 en total)', 0.105, dir * 0.11);
      const t = nom(new THREE.Group(), pos, `Tornillo hexagonal M10x${largo}`, parte);
      t.add(at(part(zCyl(0.085, 0.065, 6), M.dark), 0, 0, -dir * 0.125), at(part(zCyl(0.045, largo / 100, 12), M.dark), 0, 0, dir * (largo / 200 - 0.095)));
      g.add(t);
    };
    rotula(upper, '18', 30, '30811030', 1);
    rotula(amo, '19', 40, '30811040', -1);
    // soporte a la pared (6 y 7), brazo al soporte (3, 4 y 30)
    for (let i = 0; i < 3; i++) {
      const c = Math.cos(Math.PI / 2 + (i * 2 * Math.PI) / 3), n = Math.sin(Math.PI / 2 + (i * 2 * Math.PI) / 3), x = O[0] + 0.47 * c, y = O[1] + 0.47 * n;
      const t = nom(new THREE.Group(), '6', 'Tornillo hexagonal M8x100 (3)', '30810898', 'Sujeta el soporte; entra desde atrás de la pared');
      t.add(at(part(zCyl(0.065, 0.055, 6), M.dark), x, y, -0.31), at(part(zCyl(0.036, 1.0, 10), M.dark), x, y, 0.22));
      root.add(t, nom(at(part(zCyl(0.08, 0.018, 20), M.alloy), x, y, -0.268), '7', 'Arandela 8,4x16x1,6 (3)', '31800084'));
    }
    for (let i = 0; i < 4; i++) {
      const c = 0.3 * Math.cos(Math.PI / 4 + (i * Math.PI) / 2), n = 0.3 * Math.sin(Math.PI / 4 + (i * Math.PI) / 2);
      shaft.add(nom(at(part(zCyl(0.062, 0.014, 20), M.alloy), c, n, 0.72), '3', 'Arandela 6,4x12x1,6 (4)', '31800064'),
        nom(at(part(zCyl(0.05, 0.045, 6), M.dark), c, n, 0.75), '4', 'Tornillo hexagonal M6x12 (4)', '30810612'));
    }
    for (const s of [1, -1]) shaft.add(nom(at(part(zCyl(0.03, 0.1, 10), M.copper), 0.3 * s, 0, 0.67), '30', 'Pasador estriado 6x10 (2)', '32810086', 'Centra el brazo en el soporte'));
    // Fig. 81: el perno 24 se atornilla a la pared y en su espiga entra el ojo fijo de la barra de tracción 8; la clavija 21
    // (colgada de su cadena) la retiene. El LUGAR del anclaje F y el largo del perno hasta el plano de la barra son estimados.
    const perno = nom(new THREE.Group(), '24', 'Perno de anclaje de la barra de tracción', '1420901018', 'Fig. 81 pos. 24; sitio y largo estimados');
    const zT = ROD_Z - 0.09;   // hombro del perno, justo detrás del ojo
    perno.add(at(part(zCyl(0.09, zT + 0.15, 6), M.steel), F[0], F[1], (zT - 0.15) / 2), at(part(zCyl(0.05, 0.34, 12), M.steel), F[0], F[1], zT + 0.17));
    root.add(perno);
    const clav = nom(new THREE.Group(), '21', 'Pasador clavija 4x27 con cadena', '32010001', 'Fig. 81 pos. 21: retiene la barra en el perno 24');
    const zP = ROD_Z + 0.16;
    clav.add(at(part(new THREE.CylinderGeometry(0.022, 0.022, 0.27, 8), M.dark), F[0], F[1], zP),
      at(part(new THREE.TorusGeometry(0.1, 0.016, 8, 20).rotateY(Math.PI / 2), M.dark, { outline: false }), F[0], F[1] + 0.2, zP));
    const cad = new THREE.QuadraticBezierCurve3(new THREE.Vector3(F[0], F[1] + 0.3, zP), new THREE.Vector3(F[0] - 0.1, F[1] + 0.2, 0.5), new THREE.Vector3(F[0] - 0.1, F[1] + 1.5, -0.11));
    for (let i = 0; i <= 28; i++) {
      const e = part(new THREE.TorusGeometry(0.05, 0.014, 6, 14), M.steel, { outline: false });
      e.position.copy(cad.getPoint(i / 28)); e.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cad.getTangent(i / 28));
      e.rotateY(i % 2 ? Math.PI / 2 : 0); e.scale.x = 0.7; clav.add(e);
    }
    clav.add(at(part(new THREE.TorusGeometry(0.1, 0.018, 8, 20), M.steel, { outline: false }), F[0] - 0.1, F[1] + 1.6, -0.12));
    root.add(clav);

    // ----- carro, cadena de transporte, prismas y pescado -----
    // Tramo de cadena (Fig. 148 estándar o Fig. 160 «7 SK»), contado en eslabones de 35 mm desde el inicio del tramo:
    // la cadena de 5 eslabones (pos. 2) va bajo el carro, sujeta por las guías dobladas 10 y 11; sigue el eslabón
    // acodado (pos. 3), el eslabón con orejeta (pos. 4) que lleva el prisma de 40° y la cadena con orejetas (pos. 5),
    // con una orejeta cada 2 pasos (70 mm) y un prisma en cada una. La cadena avanza con el carro.
    const CX = 3.0, CY = CARRO_TOP;
    const CH_Y = CARRO_TOP - 0.83;                                  // eje de los rodillos: placa del carro (59 + 11 mm bajo su canto) sobre las orejetas (13 mm)
    const sX = (sp) => CX + (2.5 - sp) * PITCH;                     // x de un punto a sp eslabones del inicio del tramo (el cuerpo del pescado queda hacia −x)
    // Un tramo = eslabón del carro (pos. 36, i = 0) + 5 de la pos. 2 + acodado (6) + pos. 4 (7) + 21 de la pos. 5 (8 a 28).
    const LUGS = CHAINS[CHAIN].deg.map((_, j) => 7 + 2 * j);          // orejetas con silla: la del 7 es la pos. 4 (40°)
    const LUG_Y = CH_Y + 0.13;                                      // cara superior de las orejetas
    // Una geometría por tipo de eslabón, con el perno de atrás en el origen y el de adelante en (PITCH, 0).
    // outer: mallas exteriores; crank: eslabón acodado (pos. 3), de exterior a interior; lug: orejetas dobladas (ejecución B).
    const linkProto = {};
    const linkPart = (outer, crank, lugged) => {
      const key = `${outer}${crank}${lugged}`;
      if (!linkProto[key]) {
        const ls = new THREE.Shape(), pr = 0.115, wr = 0.075;      // malla en 8 (35 mm de paso, rodillo de 19,6 mm)
        ls.absarc(0, 0, pr, Math.PI / 2, (3 * Math.PI) / 2, false); ls.lineTo(PITCH / 2, -wr);
        ls.absarc(PITCH, 0, pr, -Math.PI / 2, Math.PI / 2, false); ls.lineTo(PITCH / 2, wr); ls.lineTo(0, pr);
        const plateG = new THREE.ExtrudeGeometry(ls, { depth: 0.03, bevelEnabled: false, curveSegments: 8 });
        const geos = [], zo = outer ? 0.165 : 0.125;
        if (crank) {
          for (const s of [1, -1]) { const g = plateG.clone(); g.translate(0, 0, -0.015); const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) + s * (0.165 - 0.04 * (p.getX(k) / PITCH))); g.computeVertexNormals(); geos.push(g); }
        } else for (const s of [1, -1]) geos.push(plateG.clone().translate(0, 0, s * zo - 0.015));
        geos.push(new THREE.CylinderGeometry(0.098, 0.098, 0.22, 14).rotateX(Math.PI / 2));   // rodillo
        geos.push(new THREE.CylinderGeometry(0.035, 0.035, 0.39, 8).rotateX(Math.PI / 2));    // perno
        geos.push(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 6).rotateX(Math.PI / 2).translate(0, 0, 0.21));  // cabeza del perno
        if (lugged) for (const s of [1, -1]) {                       // orejeta con su agujero, a los dos lados
          const xm = PITCH / 2, y0 = LUG_Y - CH_Y;
          geos.push(new THREE.BoxGeometry(0.03, 0.1, PITCH * 0.7).rotateY(Math.PI / 2).translate(xm, 0.08, s * 0.205));
          const lug = new THREE.Shape(); lug.moveTo(-0.12, 0); lug.lineTo(0.12, 0); lug.lineTo(0.12, 0.13); lug.quadraticCurveTo(0.12, 0.17, 0.08, 0.17); lug.lineTo(-0.08, 0.17); lug.quadraticCurveTo(-0.12, 0.17, -0.12, 0.13); lug.lineTo(-0.12, 0);
          const h = new THREE.Path(); h.absarc(0, 0.095, 0.03, 0, Math.PI * 2, true); lug.holes.push(h);
          geos.push(new THREE.ExtrudeGeometry(lug, { depth: 0.025, bevelEnabled: false, curveSegments: 6 }).rotateX(s > 0 ? Math.PI / 2 : -Math.PI / 2).translate(xm, s > 0 ? y0 : y0 - 0.025, s * 0.19));
        }
        linkProto[key] = part(merge(geos), M.steel);
      }
      return linkProto[key].clone();
    };
    const prof = [[0.02, -3.0], [0.35, -2.8], [0.55, -2.2], [0.62, -1.2], [0.58, 0], [FISH_R, ANUS], [0.36, 1.6], [0.2, 2.3], [0.12, 2.7], [0.02, 2.75]];
    // Prisma montado (Fig. 139–141, ronda 8): pieza construida aparte y comparada con su lámina en la misma
    // isométrica (ficha/pieza.html, taller/gen_prisma.py y taller/comparar.py). Cuerpo de 166 × 45 × 80 mm con alas,
    // V simétrica de 40°, 80° o 100°, canal bajo la V, dos ranuras por cara y chaveta inferior; perno 2, bloqueo en S 3,
    // pasador 4, tornillo 5 y arandela 6. La V corre a lo largo de la cadena. Asienta sobre las orejetas (PB).
    // Color: el catálogo no lo da; un solo tono neutro hasta tener una foto de la planta.
    const PB = LUG_Y + 0.135;                                      // base del prisma: la placa en S (pos. 3, 13,5 mm bajo ella) asienta en la orejeta
    const PRISM_MAT = toon('#eef0ec');
    const makePrism = (x, deg) => {
      const p = buildPrism(kit, deg, { mats: { body: PRISM_MAT } });
      p.scale.set(-0.01, 0.01, 0.01);                              // mm → unidades de la ficha; X invertida compensa el espejo de root
      p.rotation.y = Math.PI / 2;                                  // a (largo del prisma) a lo largo de la cadena, b de través
      p.position.set(x + 0.225, PB, -0.83);                        // centro del prisma (a = −22,5; b = 83) sobre la orejeta
      return p;
    };
    // Carro (Fig. 149; armado en la Fig. 148 pos. 1). Placa inferior (pos. 1) con 4 cajas de rodamiento que llevan los
    // 2 ejes (pos. 2) a lo largo de la cadena. En el extremo hacia los prismas, las grapas 15 (paleta) y 16 (gancho) cuelgan
    // de los ejes; en el otro, los segmentos dentados 4 y 5 engranan entre sí (los dos ejes giran juntos, en sentidos
    // opuestos) con sus resortes de brazos 7 y 8, y la placa 9 con el rodillo 10 que sigue la leva. Entre las dos placas,
    // las 4 guías en C (pos. 40 y 43) con la ranura hacia afuera. Arriba, la parte superior (pos. 42) con sus 4 tornillos
    // largos, sus ventanas y las grapas de cola 45 (mordaza dentada) y 46 (bloque con estrías), apretadas por los tornillos 47.
    // Bajo la placa: las palancas 21 y 22 con sus rodillos 10 y la palanca 30. Las guías dobladas 10 y 11 de la
    // Fig. 148 la unen a la cadena. Medidas de esquema; el carro ocupa los 5 eslabones de la pos. 2 (175 mm).
    const PL_X = 1.5, PL_Z = 1.1, LOW_Y = CY - 0.4, AY = CY - 0.25, AZ = 0.2;
    const topShape = new THREE.Shape();     // parte superior (pos. 42), en (x, z)
    topShape.moveTo(-0.7, -0.5); topShape.lineTo(0.7, -0.5); topShape.lineTo(0.7, 0.5); topShape.lineTo(-0.7, 0.5); topShape.lineTo(-0.7, -0.5);
    for (const [x0, x1, z0, z1] of [[-0.5, -0.06, -0.36, 0.04], [0.06, 0.52, -0.36, -0.06], [0.06, 0.52, 0.08, 0.36]]) {
      const h = new THREE.Path(); h.moveTo(x0 + 0.04, z0); h.lineTo(x1 - 0.04, z0); h.quadraticCurveTo(x1, z0, x1, z0 + 0.04); h.lineTo(x1, z1 - 0.04); h.quadraticCurveTo(x1, z1, x1 - 0.04, z1);
      h.lineTo(x0 + 0.04, z1); h.quadraticCurveTo(x0, z1, x0, z1 - 0.04); h.lineTo(x0, z0 + 0.04); h.quadraticCurveTo(x0, z0, x0 + 0.04, z0); topShape.holes.push(h);
    }
    const topGeo = new THREE.ExtrudeGeometry(topShape, { depth: 0.06, bevelEnabled: false, curveSegments: 6 }).rotateX(Math.PI / 2);
    const guideShape = new THREE.Shape();   // guía en C (pos. 40 y 43), perfil en (z, y), ranura hacia afuera
    guideShape.moveTo(0, 0); guideShape.lineTo(0.2, 0); guideShape.lineTo(0.2, 0.07); guideShape.lineTo(0.1, 0.09); guideShape.lineTo(0.1, 0.17);
    guideShape.lineTo(0.2, 0.19); guideShape.lineTo(0.2, 0.26); guideShape.lineTo(0, 0.26); guideShape.lineTo(0, 0);
    const guideGeo = new THREE.ExtrudeGeometry(guideShape, { depth: 0.34, bevelEnabled: false }).translate(0, 0, -0.17).rotateY(-Math.PI / 2);
    const clampGeo = (hook) => {          // grapas 15 (paleta) y 16 (gancho): perfil en (z, y) desde el eje, colgando hacia afuera
      const c = new THREE.Shape();
      c.moveTo(-0.09, 0.08); c.lineTo(0.09, 0.08);
      if (hook) { c.quadraticCurveTo(0.2, 0.06, 0.26, -0.12); c.quadraticCurveTo(0.36, -0.34, 0.24, -0.5); c.lineTo(0.12, -0.46); c.quadraticCurveTo(0.2, -0.3, 0.1, -0.14); c.quadraticCurveTo(0.02, -0.06, -0.09, -0.06); }
      else { c.lineTo(0.12, -0.04); c.lineTo(0.3, -0.36); c.quadraticCurveTo(0.32, -0.46, 0.22, -0.48); c.lineTo(0.06, -0.48); c.lineTo(0.02, -0.12); c.lineTo(-0.09, -0.06); }
      c.lineTo(-0.09, 0.08);
      const h = new THREE.Path(); h.absarc(0, 0, 0.04, 0, Math.PI * 2, true); c.holes.push(h);
      const h2 = new THREE.Path(); h2.absarc(hook ? 0.2 : 0.18, hook ? -0.3 : -0.3, 0.025, 0, Math.PI * 2, true); c.holes.push(h2);   // agujero del excéntrico 13
      return new THREE.ExtrudeGeometry(c, { depth: 0.14, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.07).rotateY(-Math.PI / 2);
    };
    const sector = (r, teeth, phi) => {   // segmento dentado (pos. 4 y 5): un tercio de rueda con dientes, en el plano (z, y), mirando hacia phi
      const s = new THREE.Shape(); s.moveTo(0, 0);
      for (let k = 0; k <= teeth * 4; k++) { const a = phi - Math.PI / 3 + (k / (teeth * 4)) * (2 * Math.PI / 3), rr = k % 4 < 2 ? r : r - 0.035; s.lineTo(rr * Math.sin(a), rr * Math.cos(a)); }
      s.lineTo(0, 0); const h = new THREE.Path(); h.absarc(0, 0, 0.04, 0, Math.PI * 2, true); s.holes.push(h);
      return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035).rotateY(-Math.PI / 2);
    };
    const strip = (pts, t, w) => {         // chapa doblada: polilínea (x, y) con espesor t, ancho w en z
      const up = [], dn = [];
      pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); up.push([p[0] - (dy / l) * t / 2, p[1] + (dx / l) * t / 2]); dn.push([p[0] + (dy / l) * t / 2, p[1] - (dx / l) * t / 2]); });
      const s = new THREE.Shape(); s.moveTo(...up[0]); up.slice(1).forEach((p) => s.lineTo(...p)); dn.reverse().forEach((p) => s.lineTo(...p)); s.lineTo(...up[0]);
      return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2);
    };
    const tailR = 0.62 * prof[8][0], JX = 2.72, JH = FISH_Y + 0.14 - CY;
    const makeCarroEsquema = () => {   // carro de esquema anterior (sin uso: queda de referencia)
      const c = new THREE.Group();
      const plate = new THREE.Shape(); plate.moveTo(-PL_X / 2, -PL_Z / 2); plate.lineTo(PL_X / 2, -PL_Z / 2); plate.lineTo(PL_X / 2, PL_Z / 2); plate.lineTo(-PL_X / 2, PL_Z / 2); plate.lineTo(-PL_X / 2, -PL_Z / 2);
      const ph = new THREE.Path(); ph.absarc(0.1, 0, 0.1, 0, Math.PI * 2, true); plate.holes.push(ph);                          // agujero central de la placa (Fig. 149)
      c.add(at(part(new THREE.ExtrudeGeometry(plate, { depth: 0.08, bevelEnabled: false }).rotateX(Math.PI / 2), M.steel), CX, LOW_Y + 0.08, 0));   // placa inferior (pos. 1)
      for (const z of [-AZ, AZ]) {
        for (const bx of [-0.4, 0.3]) {   // cajas de rodamiento sobre la placa, con su rodillo
          c.add(at(part(new THREE.BoxGeometry(0.2, 0.17, 0.2), M.alloy), CX + bx, LOW_Y + 0.085 + 0.08 - 0.02, z));
          c.add(at(part(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 20).rotateZ(Math.PI / 2), M.steel), CX + bx, AY, z));
        }
        c.add(at(part(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 12).rotateZ(Math.PI / 2), M.steel), CX + 0.13, AY, z));   // eje (pos. 2), de punta a punta
        c.add(at(part(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 20).rotateZ(Math.PI / 2), M.steel), CX - 0.78, AY, z));   // collar del eje
        c.add(at(part(sector(0.2, 7, z > 0 ? -Math.PI / 2 : Math.PI / 2), M.dark), CX + 0.95, AY, z));                          // segmentos dentados (pos. 4 y 5)
        const sp = part(springGeometry(0.07, 5, 0.014).rotateZ(-Math.PI / 2), M.copper, { edges: false }); sp.position.set(CX + 0.76, AY, z); sp.scale.x = 0.12; c.add(sp);   // resortes de brazos (pos. 7 y 8)
        c.add(at(part(clampGeo(z < 0).scale(1, 1, z > 0 ? 1 : -1), M.steel), CX - 0.88, AY, z));                          // grapas 15 (paleta, +z) y 16 (gancho, −z)
        c.add(at(part(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 6).rotateZ(Math.PI / 2), M.dark), CX - 0.96, AY - 0.3, z + Math.sign(z) * 0.18));   // excéntrico 13
      }
      c.add(at(part(new THREE.BoxGeometry(0.14, 0.06, 0.14), M.steel), CX + 1.15, AY + 0.07, AZ));                              // placa 9 sobre el eje
      c.add(at(part(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 20), M.steel), CX + 1.15, AY + 0.15, AZ));                       // rodillo 10x22 (pos. 10) que sigue la leva
      c.add(at(part(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), M.dark), CX + 1.15, AY + 0.22, AZ));                        // perno con collar (pos. 12)
      for (const gx of [-0.5, 0.5]) for (const sg of [1, -1]) c.add(at(part(sg > 0 ? guideGeo : guideGeo.clone().rotateY(Math.PI), M.alloy), CX + gx, LOW_Y + 0.08, sg * (PL_Z / 2 - 0.2)));   // guías (pos. 40 y 43)
      c.add(at(part(topGeo, M.alloy), CX, CY, 0));                                                                               // parte superior (pos. 42)
      c.add(at(part(new THREE.BoxGeometry(1.0, 0.03, 0.1), M.alloy), CX, CY - 0.015, -0.02));                                    // nervio entre ventanas
      for (const bx of [-0.62, 0.62]) for (const bz of [-0.42, 0.42]) c.add(at(part(new THREE.CylinderGeometry(0.055, 0.055, 0.06, 6), M.dark), CX + bx, CY + 0.03, bz));   // 4 tornillos largos de la parte superior
      for (const [bx, bz] of [[-0.28, 0.2], [0.29, 0.22]]) c.add(at(part(new THREE.TorusGeometry(0.07, 0.02, 8, 20).rotateX(Math.PI / 2), M.steel), CX + bx, CY + 0.005, bz));   // casquillos de los excéntricos 20
      // grapas de cola (pos. 45 y 46): bloques sobre la parte superior, con su tornillo 47; aprietan la cola por los dos lados
      for (const sg of [1, -1]) {
        const zj = sg * (tailR + 0.13);
        c.add(at(part(new THREE.BoxGeometry(0.26, 0.16, 0.2), M.alloy), JX, CY + 0.08, zj));
        c.add(at(part(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 6), M.dark), JX, CY + 0.2, zj + sg * 0.04));
        c.add(at(part(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 20), M.steel), JX, CY + 0.18, zj + sg * 0.04));
        if (sg > 0) {     // 45: mordaza de chapa que sube desde el bloque, con dientes en el canto superior
          const j = new THREE.Shape(); j.moveTo(-0.11, 0); j.lineTo(0.11, 0); j.lineTo(0.11, JH - 0.1);
          for (let k = 0; k < 5; k++) { const x0 = 0.11 - k * 0.044; j.lineTo(x0 - 0.022, JH); j.lineTo(x0 - 0.044, JH - 0.04); }
          j.lineTo(-0.11, 0);
          c.add(at(part(new THREE.ExtrudeGeometry(j, { depth: 0.03, bevelEnabled: false }).translate(0, 0, -0.015), M.steel), JX, CY, sg * (tailR + 0.03)));
        } else {          // 46: bloque en L con la cara de apriete estriada
          c.add(at(part(new THREE.BoxGeometry(0.24, JH - 0.04, 0.09), M.alloy), JX, CY + (JH - 0.04) / 2, sg * (tailR + 0.06)));
          for (let k = -2; k <= 2; k++) c.add(at(part(new THREE.BoxGeometry(0.022, JH - 0.14, 0.03), M.steel), JX + k * 0.045, CY + 0.06 + (JH - 0.14) / 2, sg * tailR));
        }
      }
      // bajo la placa: palancas 21 y 22 con rodillos 10 (eje vertical), palanca completa 30 y el eslabón del carro (pos. 36)
      for (const [bx, bz] of [[0.45, 0.44], [-0.45, -0.44]]) {
        c.add(at(part(new THREE.BoxGeometry(0.22, 0.03, 0.14), M.steel), CX + bx, LOW_Y - 0.015, bz));
        c.add(at(part(new THREE.CylinderGeometry(0.11, 0.11, 0.1, 20), M.steel), CX + bx + 0.06, LOW_Y - 0.09, bz));
      }
      c.add(at(part(strip([[-0.55, 0], [0.1, 0], [0.22, -0.04], [0.6, -0.04]], 0.025, 0.12), M.steel), CX, LOW_Y - 0.015, 0.02));   // palanca completa (pos. 30)
      for (const sg of [1, -1]) c.add(at(part(strip([[-0.6, 0], [-0.35, 0], [-0.3, -0.17], [0.3, -0.17], [0.35, 0], [0.6, 0]], 0.025, 0.12), M.steel), CX, LOW_Y, sg * 0.3));   // guías dobladas 10 y 11 (Fig. 148)
      return c;
    };
    // Carro real (Fig. 149, taller-3d/carro-b142, cada pieza ≥ 95 % contra la lámina), montado como en la lámina.
    // Marco del carro en mm: X = b (de través), Y = altura, Z = a (a lo largo). Aquí a va hacia −x (las palancas 15 y 16
    // cuelgan hacia los prismas), b hacia +z, y el canto superior de la parte superior 42 (59 mm) queda en CARRO_TOP.
    const makeCarro = () => {
      const c = new THREE.Group();
      const real = new THREE.Group();
      real.scale.set(-0.01, 0.01, 0.01);      // X (= b) invertida: compensa el espejo de root y el carro queda como en su lámina
      real.rotation.y = -Math.PI / 2;
      real.position.set(CX + 0.925, CH_Y + 0.24, 0.83);       // cara inferior (y = −11) sobre las orejetas del eslabón 36
      const matC = { acero: M.steel, oscuro: M.dark };
      const mord = [43.02, 123.04].map((X) => { const m = new THREE.Group(); m.position.set(X, 0, 72.11); real.add(m); return m; });
      for (const p of CARRO_LAYOUT.piezas) {
        if (p.soloExplosionado || ((p.grupo || 'lamina') !== 'lamina' && ![10, 21, 22, 23, 24, 25, 35].includes(p.pos))) continue;   // bajo la placa: levas 21/22, rodillos y tornillos 35
        const o = carroPart(kit, p.nodo, matC[p.material] || M.steel);
        kit.tag(o, fichaCarro(p.pos, { nombre: p.nombre, nodo: p.nodo }));
        o.position.set(...p.montado);
        o.rotation.set(...(p.rot || [0, 0, 0]).map((g) => (g * Math.PI) / 180), 'XYZ');
        real.add(o);
        // mordaza de cada lado: 45/46, su excéntrico 20, tornillo 47 y la leva 21/22 con su rodillo giran juntos
        const [X, , Z] = p.montado;
        if ([20, 45, 46, 47, 21, 22, 23, 24, 25].includes(p.pos) || (p.pos === 10 && p.grupo === 'recuadro')) {
          const i = X < 83 ? 0 : 1;
          o.position.x -= X < 83 ? 43.02 : 123.04; o.position.z -= 72.11;
          mord[i].add(o);
        }
      }
      c.add(real);
      c.userData.mord = mord;
      // guías dobladas 10 y 11 (Fig. 148): atornilladas bajo la placa (tornillos 50, en a = 51 y 120; b = 36 y 130),
      // bajan a los costados de la cadena sin tocarla. Perfil de esquema: la lámina no lo acota.
      const xA = CX + 0.925 - 1.2, xB = CX + 0.925 - 0.51, y1 = CH_Y + 0.12, y0 = CH_Y;
      for (const sg of [1, -1]) c.add(at(part(strip([[xA - 0.08, y1], [xA + 0.08, y1], [xA + 0.2, y0], [xB - 0.2, y0], [xB - 0.08, y1], [xB + 0.08, y1]], 0.02, 0.12), M.steel), 0, 0, sg * 0.47));
      return c;
    };
    const flow = new THREE.Group();
    root.add(flow);
    const fishMat = toon('#f0b9a4', { transparent: true, opacity: 0.42, depthWrite: false, polygonOffset: false });

    const fishGeo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 28).rotateZ(-Math.PI / 2).scale(1, 1, 0.62);
    const FISH_Z = TOOL_Z + 0.75;
    root.userData.ejeCadena = CH_Y;   // altura del eje de los rodillos, para anclarlo en mm
    // ----- lazo cerrado de la cadena -----
    // Estadio: tramo de trabajo arriba (+x, de la mesa al expulsador), media vuelta en la rueda motriz, retorno abajo y
    // media vuelta en la rueda loca. u = recorrido en ESLABONES: tramo recto = C, media vuelta = Z/2, total = 6 x 29.
    const Z = E.ruedaCadenaDientes, PER_TRAMO = CHAINS[CHAIN].links, TRAMOS = E.cadenaTramos;
    const NL = PER_TRAMO * TRAMOS;                     // eslabones del lazo
    const CT = (NL - Z) / 2;                           // tramo recto, en eslabones
    const RS = (Z * PITCH) / (2 * Math.PI);            // radio primitivo
    const X_MOT = (E.excavadorA - E.ruedaCadenaA) / 100;   // x del modelo (root reflejado): a = excavadorA − 100·x
    const X_LOCA = X_MOT - CT * PITCH;
    const mod = (v) => ((v % NL) + NL) % NL;
    const pathAt = (u) => {
      u = mod(u);
      if (u <= CT) return [X_LOCA + u * PITCH, CH_Y];
      if (u <= CT + Z / 2) { const t = Math.PI / 2 - ((u - CT) * 2 * Math.PI) / Z; return [X_MOT + RS * Math.cos(t), CH_Y - RS + RS * Math.sin(t)]; }
      if (u <= 2 * CT + Z / 2) return [X_MOT - (u - CT - Z / 2) * PITCH, CH_Y - 2 * RS];
      const t = -Math.PI / 2 - ((u - 2 * CT - Z / 2) * 2 * Math.PI) / Z;
      return [X_LOCA + RS * Math.cos(t), CH_Y - RS + RS * Math.sin(t)];
    };
    // coloca o sobre la cuerda entre dos puntos del lazo; t = fracción de la cuerda donde va su origen
    const poner = (o, u0, u1, t = 0) => {
      const p = pathAt(u0), q = pathAt(u1);
      o.position.set(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, 0);
      o.rotation.z = Math.atan2(q[1] - p[1], q[0] - p[0]);
    };
    const units = [-2, -1, 0, 1, 2, 3].slice(0, TRAMOS).map((k) => {   // un grupo por tramo: carro, 29 eslabones y 11 prismas
      const g = new THREE.Group();
      const pivot = new THREE.Group(), cart = new THREE.Group();   // pivot sigue la cadena; cart conserva las coordenadas del carro
      cart.position.set(-(CX + 2 * PITCH), -CH_Y, 0);       // el origen del pivote es el medio del eslabón 36 (x = CX + 0,70)
      const fishG = new THREE.Group();
      fishG.add(new THREE.Mesh(fishGeo, fishMat));
      fishG.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.03), fishMat), 3.0, 0, 0));      // aleta caudal, del color del pescado
      const ring = inkRing(0.07, FISH_R + 0.005, red, 20); ring.position.x = ANUS; fishG.add(ring);            // ano
      fishG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ANUS - 0.08, FISH_R + 0.012, 0), new THREE.Vector3(-0.6, 0.6, 0), new THREE.Vector3(-2.0, 0.6, 0)]), red));   // corte ventral ya
      fishG.position.y = FISH_Y;
      const carro = makeCarro();
      cart.add(fishG, carro);
      const suelto = fishG.clone();                      // el mismo pescado cuando ya salió de las mordazas
      suelto.visible = false; suelto.userData.suelto = true; flow.add(suelto);
      pivot.add(cart);
      g.add(pivot);
      const links = Array.from({ length: PER_TRAMO }, (_, i) => {
        const lugged = LUGS.includes(i);
        const o = linkPart(i < 6 ? i % 2 === 1 : i % 2 === 0, i === 6, lugged || i === 0);   // i = 0: eslabón 36 del carro
        if (lugged) { const pr = makePrism(PITCH / 2, CHAINS[CHAIN].deg[LUGS.indexOf(i)]); pr.position.y -= CH_Y; o.add(pr); }
        g.add(o);
        return o;
      });
      g.userData = { k, fishG, pivot, cart, links, suelto, mord: carro.userData.mord };
      g.position.z = FISH_Z;
      flow.add(g);
      return g;
    });

    // ----- ruedas, eje motriz, levas del extremo y guías del retorno -----
    const lazoG = new THREE.Group();
    lazoG.userData.id = '91';
    root.add(lazoG);
    const rueda = () => {
      const sh = new THREE.Shape(), paso = (2 * Math.PI) / Z, rr = 0.1;
      for (let i = 0; i <= Z * 12; i++) {
        const a = Math.PI / 2 + (i / (Z * 12)) * 2 * Math.PI;
        let d = ((a - Math.PI / 2) % paso + paso) % paso; if (d > paso / 2) d = paso - d;   // distancia angular al hueco
        const l = d * RS, r = l < rr ? RS - Math.sqrt(rr * rr - l * l) : Math.min(RS + 0.065, RS + (l - rr) * 2);
        if (i === 0) sh.moveTo(r * Math.cos(a), r * Math.sin(a)); else sh.lineTo(r * Math.cos(a), r * Math.sin(a));
      }
      for (const [x, y, r] of [[0, 0, 0.31], [0.52, 0, 0.055], [-0.52, 0, 0.055], [0, 0.52, 0.055], [0, -0.52, 0.055]]) { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); sh.holes.push(h); }
      const w = new THREE.Group();
      w.add(part(new THREE.ExtrudeGeometry(sh, { depth: 0.18, bevelEnabled: false }).translate(0, 0, -0.09), M.alloy, { edges: 45 }));
      w.add(part(zCyl(0.32, 0.5), M.steel));
      return w;
    };
    const ejeY = CH_Y - RS;
    const motriz = at(rueda(), X_MOT, ejeY, FISH_Z), loca = at(rueda(), X_LOCA, ejeY, FISH_Z);
    lazoG.add(motriz, loca);
    const zPared = -0.2;                               // cara de la caja
    lazoG.add(at(part(zCyl(0.2, FISH_Z - zPared), M.steel), X_MOT, ejeY, (FISH_Z + zPared) / 2));   // eje motriz hacia la caja
    lazoG.add(at(part(zCyl(0.15, 1.1), M.steel), X_LOCA, ejeY, FISH_Z));                            // eje loco (soporte sin modelar)
    // levas pos. 2 y 3 (Fig. 146): chapas en C por fuera de la rueda motriz, a cada lado
    const leva = new THREE.Shape(), L0 = E.levaR0 / 100, L1 = E.levaR1 / 100;
    leva.absarc(0, 0, L1, -Math.PI / 2, Math.PI / 2, false); leva.absarc(0, 0, L0, Math.PI / 2, -Math.PI / 2, true);
    const levaGeo = new THREE.ExtrudeGeometry(leva, { depth: 0.12, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -0.06);
    for (const s of [1, -1]) lazoG.add(at(part(levaGeo, M.dark), X_MOT, ejeY, FISH_Z + (s * E.levaB) / 100));
    // guías del retorno (Fig. 3 hoja 02): dos barras a los lados de la cadena de abajo
    for (const s of [1, -1]) lazoG.add(at(part(new THREE.BoxGeometry(CT * PITCH, 0.12, 0.08), M.alloy), (X_MOT + X_LOCA) / 2, CH_Y - 2 * RS, FISH_Z + (s * E.guiaRetornoB) / 100));
    // vía de deslizamiento pos. 46 (Fig. 3), bajo el tramo de trabajo, centrada entre las ruedas
    lazoG.add(at(part(new THREE.BoxGeometry(E.viaCadenaLargo / 100, 0.08, 0.14), M.alloy), (X_MOT + X_LOCA) / 2, CH_Y - 0.17, FISH_Z));
    // ----- expulsador intercambiable y cinta exterior -----
    // El pescado sale justo antes de la curva motriz: el eslabón del carro (u = uc + 2) está a medio paso de entrar.
    const U_SALE = CT - 2.5;                                   // en uc
    const X_SALE = X_LOCA + (U_SALE + 2) * PITCH - (CX + 2 * PITCH);   // x del pescado al salir
    const Z_PARED = -0.2;
    const expG = new THREE.Group(); expG.userData.id = '12'; root.add(expG);
    // Knuro 999 9001: piezas de la lámina p123 (base 999 1045, soporte 999 1016, casquillos 999 1018, varillas 999 1017, paleta
    // 999 9002) con formas corregidas por los videos de planta. Marco: x a lo largo de la cadena, y = alto, z = de la pared al frente;
    // origen en el eje del vástago. Tamaños estimados contra los carros.
    const knuro = new THREE.Group(), knuroMovil = new THREE.Group();
    let caraKnuro = 0, caraOrigEn = null;                                         // a de la cara de la placa (unidades), en reposo
    {
      knuro.position.set(X_SALE + E.knuroCorrido / 100, FISH_Y + E.knuroAlto / 100, Z_PARED);
      const Y0 = E.paletaBajo / 100 - E.knuroAlto / 100, Z0 = E.paletaFrente / 100 - Z_PARED;   // canto bajo de la paleta (cara de empuje), local
      const L = E.paletaLargo / 100, H = E.paletaAlto / 100, INC = E.expulsorInclina * D2R;
      const pon = (g, pieza, mat, x, y, z, grupo = knuro) => { const o = at(part(g, mat, { edges: 35, outline: false }), x, y, z); o.userData.pieza = pieza; grupo.add(o); return o; };
      const caja = (dx, dy, dz) => new THREE.BoxGeometry(dx, dy, dz);
      const barra = (r, z0, z1) => new THREE.CylinderGeometry(r, r, z1 - z0, 20).rotateX(Math.PI / 2).translate(0, 0, (z0 + z1) / 2);
      const redondo = (P, w, y0, y1, r) => {                                    // rectángulo de esquinas redondeadas en (x, y)
        P.moveTo(-w / 2 + r, y0); P.lineTo(w / 2 - r, y0); P.quadraticCurveTo(w / 2, y0, w / 2, y0 + r); P.lineTo(w / 2, y1 - r);
        P.quadraticCurveTo(w / 2, y1, w / 2 - r, y1); P.lineTo(-w / 2 + r, y1); P.quadraticCurveTo(-w / 2, y1, -w / 2, y1 - r);
        P.lineTo(-w / 2, y0 + r); P.quadraticCurveTo(-w / 2, y0, -w / 2 + r, y0); return P;
      };
      // inox pulido: metal con un entorno propio (franjas claras y oscuras) para que brille distinto de la pared pintada
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const cx2 = cv.getContext('2d'), gr = cx2.createLinearGradient(0, 0, 256, 0);
      for (let i = 0; i <= 24; i++) gr.addColorStop(i / 24, i % 2 ? '#7b8596' : '#ffffff');           // franjas angostas: que se vean en la chapa plana
      cx2.fillStyle = gr; cx2.fillRect(0, 0, 256, 128);
      const entorno = new THREE.CanvasTexture(cv); entorno.mapping = THREE.EquirectangularReflectionMapping; entorno.colorSpace = THREE.SRGBColorSpace;
      const INOX = new THREE.MeshStandardMaterial({ color: '#e4e8ee', metalness: 1, roughness: 0.1, envMap: entorno, envMapIntensity: 1.15, side: THREE.DoubleSide });
      // paleta 999 9002: silueta rectificada del video (232722000 s 38): cantos de abajo casi vivos, los dos de arriba muy
      // redondeados, canto curvo (rollo) en todo el contorno; gira sobre su canto bajo (el superior queda hacia la pared)
      const silueta = (d) => {                                                   // contorno en (x, h), retraído d
        const P = new THREE.Shape(), a = -L / 2 + d, b = L / 2 - d, y0 = d, y1 = H - d, rx = 0.7 - d, ry = 0.58 - d, r = 0.13 - d / 2;
        P.moveTo(a + r, y0); P.lineTo(b - r, y0); P.quadraticCurveTo(b, y0, b, y0 + r);
        P.lineTo(b + 0.02, y1 - ry); P.bezierCurveTo(b + 0.01, y1 - ry * 0.4, b - rx * 0.35, y1, b - rx, y1);
        P.lineTo(a + rx, y1); P.bezierCurveTo(a + rx * 0.35, y1, a - 0.01, y1 - ry * 0.4, a - 0.02, y1 - ry);
        P.lineTo(a, y0 + r); P.quadraticCurveTo(a, y0, a + r, y0); return P;
      };
      const pal = new THREE.Group(); pal.position.set(0, Y0, Z0); pal.rotation.x = -INC; knuroMovil.add(pal);
      pon(new THREE.ExtrudeGeometry(silueta(0.03), { depth: 0.04, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -0.04), 'paleta 999 9002', INOX, 0, 0, 0, pal);
      const borde = silueta(0.035).getSpacedPoints(160).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, -0.035));
      pon(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(borde, true), 240, 0.032, 10, true), 'canto de la paleta', M.alloy, 0, 0, 0, pal);
      // bloque en cuña detrás de la paleta (999 9002): cara de atrás vertical (donde atornillan vástago y varillas), cara de
      // adelante apoyada en la chapa inclinada, extremos achaflanados
      const zPlaca = (y) => Z0 - (y - Y0) * Math.tan(INC) - 0.04 / Math.cos(INC);       // cara trasera de la chapa a la altura y
      const ZB = 2.12;                                                              // cara de atrás del bloque, en reposo
      const cuna = new THREE.BoxGeometry(1, 1, 1), cp = cuna.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i), y = cp.getY(i), frente = cp.getZ(i) > 0, yy = y * (frente ? 0.62 : 0.48);
        cp.setXYZ(i, x * (frente ? 1.4 : 1.0), yy, frente ? zPlaca(yy) + 0.005 : ZB);
      }
      cuna.computeVertexNormals();
      pon(cuna, 'bloque en cuña 999 9002', M.alloy, 0, 0, 0, knuroMovil);
      // soporte de guías 999 1016 (lámina p123 y video): jaula calada; arriba y abajo 2 ranuras largas + 2 ventanas, a los
      // lados 1 ranura larga + 1 ventana (estampado «999 1018» en planta). Mira a lo largo de z, de la pared a la paleta.
      const Z_BASE = 0.05, Z_FONDO = -0.14 /* antes -0.34: la caja chocaba con el motor 9 (11-12, ESTIMADO) */, ZF = 2.0, AN = 1.08, AL = 0.52, T = 0.07;   // cara de la pared (local), fondo de la caja, fin, ancho, alto
      const rr = (P, x0, x1, y0, y1, r) => { P.moveTo(x0 + r, y0); P.lineTo(x1 - r, y0); P.quadraticCurveTo(x1, y0, x1, y0 + r); P.lineTo(x1, y1 - r); P.quadraticCurveTo(x1, y1, x1 - r, y1); P.lineTo(x0 + r, y1); P.quadraticCurveTo(x0, y1, x0, y1 - r); P.lineTo(x0, y0 + r); P.quadraticCurveTo(x0, y0, x0 + r, y0); return P; };
      const ext = (S, d) => new THREE.ExtrudeGeometry(S, { depth: d, bevelEnabled: false, curveSegments: 6 });
      const Za = Z_FONDO + 0.1, Zv = ZF - 0.56;                                    // inicio y separación ranura/ventana
      const tapa = rr(new THREE.Shape(), -AN / 2, AN / 2, Za, ZF, 0.05);         // (x, z)
      for (const s of [-1, 1]) tapa.holes.push(rr(new THREE.Path(), s * 0.27 - 0.17, s * 0.27 + 0.17, Za + 0.18, Zv, 0.09), rr(new THREE.Path(), s * 0.27 - 0.17, s * 0.27 + 0.17, Zv + 0.1, ZF - 0.12, 0.09));
      const lado = rr(new THREE.Shape(), Za, ZF, -AL / 2 + T, AL / 2 - T, 0.01);  // (z, y)
      lado.holes.push(rr(new THREE.Path(), Za + 0.18, Zv, -0.18, 0.18, 0.09), rr(new THREE.Path(), Zv + 0.1, ZF - 0.12, -0.18, 0.18, 0.09));
      const tapaG = ext(tapa, T).rotateX(Math.PI / 2), ladoG = ext(lado, T).rotateY(-Math.PI / 2);
      pon(tapaG, 'soporte de guías 999 1016', M.steel, 0, AL / 2, 0); pon(tapaG, 'soporte de guías 999 1016', M.steel, 0, -AL / 2 + T, 0);
      for (const x of [AN / 2, -AN / 2 + T]) pon(ladoG, 'soporte de guías 999 1016', M.steel, x, 0, 0);
      const extremo = rr(new THREE.Shape(), -AN / 2 + T, AN / 2 - T, -AL / 2 + T, AL / 2 - T, 0.01);
      for (const x of [-0.27, 0, 0.27]) { const h = new THREE.Path(); h.absarc(x, 0, x ? 0.168 : 0.08, 0, Math.PI * 2, true); extremo.holes.push(h); }
      pon(ext(extremo, 0.09), 'soporte de guías 999 1016', M.steel, 0, 0, ZF - 0.09);
      for (const x of [-0.42, 0.42]) for (const y of [-0.17, 0.17]) pon(caja(0.1, 0.07, Za - Z_FONDO), 'oreja del soporte', M.steel, x, y, (Za + Z_FONDO) / 2);
      // 2 casquillos 999 1018 (con collar) y 2 varillas guía 999 1017; el vástago del cilindro 999 0566 va aparte, al centro
      const tubo = (r, ri, z0, z1) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2, false); const h = new THREE.Path(); h.absarc(0, 0, ri, 0, Math.PI * 2, true); s.holes.push(h); return ext(s, z1 - z0).translate(0, 0, z0); };
      const BUJE = toon('#f2f2ec');
      for (const x of [-0.27, 0.27]) {
        pon(tubo(0.165, 0.101, ZF - 0.5, ZF), 'casquillo 999 1018', BUJE, x, 0, 0);
        pon(tubo(0.185, 0.101, ZF, ZF + 0.04), 'casquillo 999 1018', BUJE, x, 0, 0);
        pon(barra(0.1, -0.5, ZB), 'varilla guía 999 1017', INOX, x, 0, 0, knuroMovil);
        pon(barra(0.13, ZB - 0.07, ZB), 'cuello de varilla', M.alloy, x, 0, 0, knuroMovil);
      }
      pon(barra(0.062, -2.4, ZB), 'vástago del cilindro 999 0566', INOX, 0, 0, 0, knuroMovil);
      pon(new THREE.CylinderGeometry(0.095, 0.095, 0.07, 6).rotateX(Math.PI / 2), 'tuerca del vástago', M.alloy, 0, 0, ZB - 0.04, knuroMovil);
      // base de pared 999 1045: caja con brida atornillada (10 tornillos), abertura rectangular y paso del vástago y varillas
      const brida = rr(new THREE.Shape(), -1.25, 1.25, -0.87, 0.87, 0.05);
      brida.holes.push(rr(new THREE.Path(), -0.87, 0.87, -0.62, 0.62, 0.07));
      pon(ext(brida, 0.09), 'base de pared 999 1045', M.alloy, 0, 0, Z_BASE);
      // caja hundida en la pared (cuatro costados y fondo, donde apoya el soporte) y cilindro 999 0566 por detrás
      const costados = rr(new THREE.Shape(), -0.93, 0.93, -0.68, 0.68, 0.09);
      costados.holes.push(rr(new THREE.Path(), -0.87, 0.87, -0.62, 0.62, 0.07));
      pon(ext(costados, Z_BASE - Z_FONDO), 'base de pared 999 1045', toon('#8b94a2'), 0, 0, Z_FONDO);
      const fondo = rr(new THREE.Shape(), -0.93, 0.93, -0.68, 0.68, 0.09);
      for (const x of [-0.27, 0, 0.27]) { const h = new THREE.Path(); h.absarc(x, 0, x ? 0.102 : 0.064, 0, Math.PI * 2, true); fondo.holes.push(h); }
      pon(ext(fondo, 0.06), 'base de pared 999 1045', toon('#6b7482'), 0, 0, Z_FONDO - 0.06);
      pon(tubo(0.18, 0.064, -2.55, Z_FONDO - 0.06), 'cilindro neumático 999 0566', M.steel, 0, 0, 0);
      pon(barra(0.2, -2.7, -2.55), 'culata del cilindro', M.alloy, 0, 0, 0);
      for (const [x, y] of [[-1.05, 0.745], [-0.34, 0.745], [0.34, 0.745], [1.05, 0.745], [-1.05, -0.745], [-0.34, -0.745], [0.34, -0.745], [1.05, -0.745], [-1.06, 0], [1.06, 0]]) {
        pon(barra(0.065, Z_BASE + 0.09, Z_BASE + 0.15), 'tornillo', M.alloy, x, y, 0);
        pon(new THREE.CylinderGeometry(0.03, 0.03, 0.004, 6).rotateX(Math.PI / 2), 'tornillo', M.dark, x, y, Z_BASE + 0.152);
      }
      // la base va 15 mm bajo el eje del vástago
      for (const o of knuro.children) if (o.userData.pieza === 'base de pared 999 1045' || o.userData.pieza === 'tornillo') o.position.y -= 0.15;
      knuro.add(knuroMovil);
      caraKnuro = Z0;
    }
    // Original BAADER 142 (Fig. 94, 1425703000): soporte 4, brazos 1 y 2, bastidor 7 y chapaletas 16/30. Medidas de esquema.
    const orig = new THREE.Group(), osc = new THREE.Group(), chapa = new THREE.Group(), ZP_O = FISH_Z - 0.75;
    {
      const B = E.expulsorBrazo / 100, L = E.expulsorLargo / 100, ZP = ZP_O;
      orig.position.set(X_SALE, FISH_Y + B, ZP);
      const nom = (o, n) => { o.userData.pieza = n; return o; };
      const SX = L / 2 + 0.2;                                                                  // brazos por fuera de las chapaletas
      for (const sx of [-SX, SX]) {
        osc.add(nom(at(part(new THREE.BoxGeometry(0.25, B, 0.2), M.alloy), sx, -B / 2, 0), 'brazo 1/2'));
        orig.add(nom(at(part(zCyl(0.1, ZP - Z_PARED), M.steel), sx, 0, -(ZP - Z_PARED) / 2), 'eje3'));   // ejes 3 hasta la caja
      }
      orig.add(nom(at(part(new THREE.BoxGeometry(2 * SX + 0.35, 0.55, 0.35), M.steel), 0, 0.1, -0.1), 'soporte 4'));
      // chapaletas 16/30 (450 mm, Fig. 94) de 0,9 de alto con su canto bajo en chapaletaSobreEje; el bastidor 7 encima
      const yBajo = E.chapaletaSobreEje / 100 - B;                                             // canto bajo, desde el eje de giro
      chapa.position.set(0, yBajo + 0.45, 0.12);
      chapa.add(nom(at(part(new THREE.BoxGeometry(L, 0.9, 0.04), M.steel), 0, 0, 0.03), 'chapaleta 16/30'));
      osc.add(nom(at(part(new THREE.BoxGeometry(2 * SX, 0.3, 0.25), M.alloy), 0, yBajo + 1.05, 0), 'bastidor 7'));
      // cara de la chapaleta en su canto bajo para la carrera c: giro g del brazo y β de la chapaleta sobre el eje 17
      caraOrigEn = (c) => {
        const g = c * E.expulsorGiro * D2R, be = c * 0.25, yq = -0.45 * Math.cos(be) + 0.05 * Math.sin(be), zq = 0.45 * Math.sin(be) + 0.05 * Math.cos(be);
        const y = yBajo + 0.45 + yq, z = 0.12 + zq;
        return ZP + Math.max(-y * Math.sin(g) + z * Math.cos(g), -(yBajo + 0.9) * Math.sin(g) + 0.17 * Math.cos(g)) + 0.002;
      };
      osc.add(chapa); orig.add(osc);
    }
    expG.add(knuro, orig);
    orig.visible = false;
    // cinta exterior: volumen simple (sin lámina)
    const Z_CINTA = FISH_Z + E.cintaDesdeCadena / 100, ANCHO = E.cintaAncho / 100, Y_CINTA = FISH_Y - E.cintaCaida / 100;
    const cinta = new THREE.Group(); cinta.userData.id = '12';
    cinta.add(at(part(new THREE.BoxGeometry(9, 0.12, ANCHO), M.dark), X_SALE, Y_CINTA - 0.06, Z_CINTA + ANCHO / 2));
    for (const s of [0, ANCHO]) cinta.add(at(part(new THREE.BoxGeometry(9, 0.5, 0.08), M.alloy), X_SALE, Y_CINTA - 0.2, Z_CINTA + s));
    root.add(cinta);
    let pescadoOn = true, vueltas = 0, phiAntes = null, expulsorAct = 'knuro';
    // apertura de las grapas de cola: rampa del tramo recto de leva, cierra al terminar la media vuelta
    const abreEn = (uCarro) => smooth(CT - E.levaRectaInicio, CT - E.levaRectaInicio + E.levaRampa, uCarro) * (1 - smooth(CT + Z / 2 - 1, CT + Z / 2 + 2, uCarro));
    // cara del expulsor (z del modelo) para una carrera c de 0 a 1: placa del Knuro o chapaletas del Original
    fishGeo.computeBoundingBox();
    const FISH_ANCHO = fishGeo.boundingBox.max.z - fishGeo.boundingBox.min.z;   // ancho del pescado (de través)
    const caraEn = (c) => expulsorAct === 'knuro' ? knuro.position.z + caraKnuro + c * E.expulsorCarrera / 100
      : caraOrigEn(c);
    // tramo recto de leva (pos. 2/3 antes de la curva): su cara interior sigue al rodillo 10 de cada palanca 21/22.
    // Rodillo a (28,17; 0,43) mm del eje del 20 (Fig. 149), r 10,9; carro → modelo en el tramo recto:
    // x = X_LOCA + uc·PASO + 0,925 − Z/100, y = CH_Y + 0,24 + Y/100, z = FISH_Z + 0,83 − X/100 (X, Y, Z en mm del carro).
    {
      const R0 = 28.17, R1 = 0.43, RR = 10.9, ESP = 8, yR = CH_Y + 0.24 - 0.5295;
      for (const [Xa, sg] of [[43.02, -1], [123.04, 1]]) {
        const cara = [], fuera = [];
        for (let k = 0; k <= 40; k++) {
          const uC = CT - E.levaRectaInicio - 1 + (k / 40) * (E.levaRectaInicio + 1), th = -abreEn(uC) * E.mordazaGiro * D2R;   // mismo giro que el grupo
          const ox = sg * R0, X = Xa + ox * Math.cos(th) + R1 * Math.sin(th), Zc = 72.11 - ox * Math.sin(th) + R1 * Math.cos(th);
          const x = X_LOCA + (uC - 2) * PITCH + 0.925 - Zc / 100;
          cara.push([x, FISH_Z + 0.83 - X / 100]);                    // centro del rodillo; abajo se corre por la normal
        }
        const cen = cara.splice(0), off = (k, d) => {                  // punto a distancia d (mm) del centro, por la normal hacia la leva
          const a = cen[Math.max(0, k - 1)], b = cen[Math.min(cen.length - 1, k + 1)];
          let nx = -(b[1] - a[1]), nz = b[0] - a[0]; const l = Math.hypot(nx, nz); nx /= l; nz /= l;
          if (Math.sign(nz) !== -sg) { nx = -nx; nz = -nz; }
          return [cen[k][0] + nx * d / 100, cen[k][1] + nz * d / 100];
        };
        cen.forEach((_, k) => { cara.push(off(k, RR + 0.5)); fuera.push(off(k, RR + 0.5 + ESP)); });
        const sh = new THREE.Shape(); sh.moveTo(cara[0][0], cara[0][1]);   // (x, z): rotateX(π/2) lleva la y del perfil a z
        for (const q of cara.slice(1)) sh.lineTo(q[0], q[1]);
        for (const q of fuera.reverse()) sh.lineTo(q[0], q[1]);
        const g = new THREE.ExtrudeGeometry(sh, { depth: 0.06, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, yR + 0.03, 0);   // 6 mm de alto: bajo las palancas 21/22
        const lv = part(g, M.dark); lv.userData.leva = true; lazoG.add(lv);   // leva recta (estimada: la lámina no la acota)
      }
    }
    const lazo = { NL, CT, RS, X_MOT, X_LOCA, CH_Y, pathAt, units, motriz, loca };

    // ----- pose: todo sale de un solo ángulo (avance del carro) -----
    const cur = { a: A0, d: 0 };
    function pose(theta, dt, st) {
      const phi = st.phi[0];
      const a = armOf(phi, st), d = DELTA * squeeze(phi, st);
      cur.a = a; cur.d = d;
      shaft.rotation.z = a * D2R;
      const e = eOf(a), c = cOf(a);
      tool.position.set(e[0], e[1], TOOL_Z);
      tool.rotation.z = tauOf(a) * D2R;
      rod.rotation.z = Math.atan2(c[1] - F[1], c[0] - F[0]);
      const q = qOf(a);
      const k = cc(S, RP, q, LK - d, (p1, p2) => (p1[0] > p2[0] ? p1 : p2));      // perno de la polea
      pulley.rotation.z = Math.atan2(k[1] - S[1], k[0] - S[0]) + Math.PI;   // la palanca 14 apunta a +a (−X del grupo)
      pinion.rotation.z = pulley.rotation.z * (130 / 26);          // misma correa: el piñón P26 gira 130/26 veces lo que la polea, en el mismo sentido
      encP.rotation.z = pinion.rotation.z * (28 / 42);              // encoder: 28/42 del piñón
      beltMarks.forEach((m, i) => { const q = belt.at(pulley.rotation.z * RPUL + (i * belt.L) / 3); m.position.set(q[0], q[1], Zm - 0.34); });
      amo.position.set(k[0], k[1], -0.9);
      amo.rotation.z = Math.atan2(q[1] - k[1], q[0] - k[0]);
      upper.position.x = LK - d;
      spring.scale.x = (BLK - d - 0.12) - 0.48;
      let u0 = 0, carrera = 0;
      for (const u of units) {
        const { k, pivot, links, fishG } = u.userData;
        const uc = mod((xcOf(phi) - k * TRAVEL + CX - X_LOCA) / PITCH);   // avance del tramo (x = CX del carro en recto)
        poner(pivot, uc + 1.5, uc + 2.5, 0.5);                             // atornillado al eslabón 36: sigue sus dos pernos
        links.forEach((o, i) => poner(o, uc + 1.5 - i, uc + 2.5 - i));
        u.userData.uc = uc;
        // mordazas: abren al llegar a las curvas de leva y cierran al terminar la media vuelta
        const uCarro = uc + 2, abre = abreEn(uCarro);
        // giro puro sobre el eje del 20, las dos en el MISMO sentido (tijera): en espejo las puntas iban juntas hacia +a y
        // la 45 se metía en la 46 entre 10° y 50° (separación 0 mm), por eso no se veían abrir
        u.userData.mord.forEach((m) => { m.rotation.y = -abre * E.mordazaGiro * D2R; });
        // pescado: sujeto hasta la salida; después lo empuja el expulsador y cae a la cinta exterior
        const t = uc - U_SALE, suelto = u.userData.suelto;
        fishG.visible = pescadoOn && uc < U_SALE;                          // pescado solo en el tramo de trabajo
        suelto.visible = pescadoOn && t >= 0 && t < 14;
        const golpe = smooth(0, E.golpeEmpuje, t) * (1 - smooth(E.golpeVuelta0, E.golpeVuelta1, t));   // carrera del expulsador: empuja ya suelto
        if (suelto.visible) {
          // el pescado va delante de la cara del expulsor (lo empuja la placa o la chapaleta); luego cae a la cinta
          const zp = FISH_Z + Math.max(0, caraEn(smooth(0, E.golpeEmpuje, t)) + FISH_ANCHO / 2 + 0.01 - FISH_Z);
          const cae = smooth(E.golpeEmpuje, 6, t), va = smooth(6, 14, t);
          suelto.position.set(X_SALE + va * 2.5, FISH_Y + (Y_CINTA + 0.35 - FISH_Y) * cae * cae, zp + cae * (Z_CINTA + ANCHO / 2 - zp));
          suelto.rotation.x = cae * Math.PI / 2;                           // cae acostado
        }
        if (golpe > carrera) carrera = golpe;
        if (k === -2) u0 = (xcOf(phi) - k * TRAVEL + CX - X_LOCA) / PITCH;
      }
      // las ruedas no vuelven atrás cuando el ciclo reinicia: se cuentan las vueltas
      if (phiAntes !== null && Math.abs(phi - phiAntes) > 180) vueltas += phi < phiAntes ? 1 : -1;
      phiAntes = phi;
      if (st.expC != null) carrera = st.expC;                          // ?c= en el visor: carrera fija
      knuroMovil.position.z = carrera * E.expulsorCarrera / 100;
      osc.rotation.x = -carrera * E.expulsorGiro * D2R;
      chapa.rotation.x = -carrera * 0.25;
      const giro = (2 * Math.PI) / Z, pin = u0 + 1.5 + vueltas * PER_TRAMO;   // los huecos de cada rueda caen en los pernos
      motriz.rotation.z = -(pin - CT) * giro;
      loca.rotation.z = -Math.PI - (pin - 2 * CT - Z / 2) * giro;
    }

    const P = (n, name, at) => ({ n, name, at });
    return {
      root,
      pose,
      lazo,
      setExpulsor(n) { expulsorAct = n; knuro.visible = n === 'knuro'; orig.visible = n === 'original'; },
      expulsor: { U_SALE, X_SALE, knuro, orig, cinta },
      setLayer(key, on) {
        if (key === 'motor') { root.updateMatrixWorld(true); const bx = new THREE.Box3(); for (const o of [...root.children]) if (o !== drvG && o !== wall && o !== post && bx.setFromObject(o).max.z < -1) drvG.add(o); drvG.visible = on; pulley.children[1].visible = on; }   // la palanca 14 queda: de ella cuelga el amortiguador
        if (key === 'wall') { wall.visible = on; post.visible = on; }
        if (key === 'fish') { pescadoOn = on; for (const u of units) { u.userData.fishG.visible = on && !(u.userData.uc >= U_SALE); if (!on) u.userData.suelto.visible = false; } }
      },
      // números = posición en la Fig. 103; letras = piezas de la Fig. 81 y del manual
      callouts: [
        P('1', 'Rascador de membrana · 1424102036', (v) => lean.localToWorld(v.set(...excPoint('rascador1', '103', -62.5, -160, 0)))),
        P('2', 'Cuchilla de rascador · 1424102001', (v) => lean.localToWorld(v.set(...excPoint('cuchilla2', '103', -81.5, -236, 0)))),
        P('4', 'Anillo de ajuste · 1420901036', (v) => shaft.localToWorld(v.set(...excPoint('anillo4', '103', 57, 45.5, 0)).add(new THREE.Vector3(LA, 0, TOOL_Z)))),
        P('5', 'Cubrejunta · 1420901037', (v) => tool.localToWorld(v.set(...tp(-8.5, 45, -5)))),
        P('6', 'Perno distanciador · 1420901038', (v) => tool.localToWorld(v.set(...tp(30, L5[1] + 12, L5[0])))),
        P('7', 'Caja completa · 1420901049', (v) => tool.localToWorld(v.set(...tp(21.5, -34.5, 0)))),
        P('8', 'Barra de tracción, 335 ±5 mm · 1420906000', (v) => rod.localToWorld(v.set(ROD * 0.45, 0.05, 0))),
        P('A', 'Brazo oscilante A · 1420911000', (v) => shaft.localToWorld(v.set(...excPoint('brazoA', '82', 46.5, 14, 150)).add(new THREE.Vector3(0, 0, 0.6)))),
        P('B', 'Soporte · 1420902000', (v) => v.set(-(O[0] - 0.3), O[1] + 0.45, 0.5)),
        P('C', 'Amortiguador de presión, 408 ±3 mm · 1420903000', (v) => amo.localToWorld(v.set(0.9, 0.15, 0))),
        P('D', 'Polea P130 y palanca 14 del SM4 · Fig. 25 y 27', (v) => v.set(-(S[0] + 0.75), S[1] + 0.7, Zm - 0.34)),
        P('F', 'Placa SM del SM4: motor, piñón P26, correa 800, tensor 7, sensor y encoder · Fig. 27 y 18', (v) => v.set(-PINC[0], PINC[1] - 0.3, Zm + 0.1)),
        P('E', 'Carro con abrazadera de cola', (v) => units[1].userData.cart.localToWorld(v.set(3.0, CARRO_TOP - 0.36, 0.55))),
      ],
      readouts: [
        { label: 'Punta sobre el carro', value: ({ phi, s }) => `${Math.round(tipMm(phi, s))} mm` },
        { label: 'Giro del brazo', value: ({ phi, s }) => `${Math.abs(armOf(phi, s) - A0).toFixed(1)}° bajo cero` },
        { label: 'Entra', value: ({ s }) => { const mm = penMm(s); return mm >= 0 ? `${mm} mm detrás del ano` : { text: `${-mm} mm antes del ano`, cls: 'hot' }; } },
        { label: 'Resorte', value: ({ phi, s }) => (squeeze(phi, s) > 0.5 ? { text: 'cediendo', cls: 'on' } : 'libre') },
        { label: 'Ano respecto de la punta', value: ({ phi, s }) => { const mm = Math.round((xcOf(phi) + ANUS - tipOf(armOf(phi, s))[0]) * 100); return mm >= 0 ? `pasó ${mm} mm` : `faltan ${-mm} mm`; } },
      ],
      // para la verificación: distancias que deben quedar constantes
      check: () => {
        const e = eOf(cur.a), c = cOf(cur.a), q = qOf(cur.a);
        const k = cc(S, RP, q, LK - cur.d, (p1, p2) => (p1[0] > p2[0] ? p1 : p2));
        return { drive: DRIVE, rod: Math.hypot(c[0] - F[0], c[1] - F[1]), lever: Math.hypot(c[0] - e[0], c[1] - e[1]), link: Math.hypot(q[0] - k[0], q[1] - k[1]) + cur.d, pin: Math.hypot(k[0] - S[0], k[1] - S[1]), tip: tipOf(cur.a), tau: tauOf(cur.a) + LEAN, surf: SURF, anusX: xcOf(state.phi[0]) + ANUS, fishR: FISH_R, fishY: FISH_Y };
      },
    };
  },
};
