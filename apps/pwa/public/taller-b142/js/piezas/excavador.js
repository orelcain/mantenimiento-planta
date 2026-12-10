/* Piezas del excavador «A» de la BAADER 142 (catálogo EK14200000001, Fig. 103, 105, 82, 83 y 87), ronda 9.
   La geometría sale de taller/gen_excavador.py (cotas medidas en cada lámina, en mm).
   Marco de cada pieza = marco de su lámina: X = b, Y = z (altura), Z = a. Mismo trazo que el prisma:
   aristas vivas y tangencias precalculadas + contorno fino con normales promediadas. */
import GEO from './excavador-geo.js';
import { fichaDeTexto } from '../catalogo.js';

const bytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const dec = (s) => new Float32Array(bytes(s));
const cache = {}, smooth = {};
export const hasPart = (key) => key in GEO;
/** Datos de una pieza o de una subpieza (clave «barra8:rotula3»). */
const entry = (key) => { const [k, n] = key.split(':'); return n ? GEO[k].sub.find((x) => x.n === n) : GEO[k]; };
/** Malla indexada → triángulos sueltos con normales de quiebre a 30° (como to_arrays del taller). */
function creased(V, I, crease = 30) {
  const nt = I.length / 3, P = new Float32Array(nt * 9), N = new Float32Array(nt * 9), F = new Float32Array(nt * 3), U = new Float32Array(nt * 3);
  for (let f = 0; f < nt; f++) {
    const a = I[3 * f] * 3, b = I[3 * f + 1] * 3, c = I[3 * f + 2] * 3;
    const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) || 1e-12;
    F[3 * f] = nx; F[3 * f + 1] = ny; F[3 * f + 2] = nz; U[3 * f] = nx / l; U[3 * f + 1] = ny / l; U[3 * f + 2] = nz / l;
    for (let k = 0; k < 3; k++) { const v = I[3 * f + k] * 3; P[9 * f + 3 * k] = V[v]; P[9 * f + 3 * k + 1] = V[v + 1]; P[9 * f + 3 * k + 2] = V[v + 2]; }
  }
  const nv = V.length / 3, cnt = new Uint32Array(nv + 1);
  for (let j = 0; j < I.length; j++) cnt[I[j] + 1]++;
  for (let v = 0; v < nv; v++) cnt[v + 1] += cnt[v];
  const adj = new Uint32Array(I.length), fill = cnt.slice(0, nv);
  for (let j = 0; j < I.length; j++) adj[fill[I[j]]++] = (j / 3) | 0;
  const cosc = Math.cos(crease * Math.PI / 180);
  for (let f = 0; f < nt; f++) for (let k = 0; k < 3; k++) {
    const v = I[3 * f + k]; let x = 0, y = 0, z = 0;
    for (let q = cnt[v]; q < cnt[v + 1]; q++) {
      const g = adj[q];
      if (U[3 * g] * U[3 * f] + U[3 * g + 1] * U[3 * f + 1] + U[3 * g + 2] * U[3 * f + 2] >= cosc) { x += F[3 * g]; y += F[3 * g + 1]; z += F[3 * g + 2]; }
    }
    const l = Math.hypot(x, y, z) || 1e-12; N[9 * f + 3 * k] = x / l; N[9 * f + 3 * k + 1] = y / l; N[9 * f + 3 * k + 2] = z / l;
  }
  return { P, N };
}
function geom(THREE, key) {
  if (!cache[key]) {
    const G = entry(key), g = new THREE.BufferGeometry();
    const { P, N } = G.v ? creased(dec(G.v), new Uint32Array(bytes(G.i))) : { P: dec(G.p), N: dec(G.n) };
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.BufferAttribute(dec(G.e), 3));
    cache[key] = { g, e };
  }
  return cache[key];
}
function smoothNormals(THREE, key) {
  if (!smooth[key]) {
    const P = geom(THREE, key).g.attributes.position.array, N = new Float32Array(P.length), acc = new Map();
    const k = (i) => `${Math.round(P[i] * 100)},${Math.round(P[i + 1] * 100)},${Math.round(P[i + 2] * 100)}`;
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
      const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      for (let j = 0; j < 9; j += 3) { const s = acc.get(k(i + j)) || [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; acc.set(k(i + j), s); }
    }
    for (let i = 0; i < P.length; i += 3) { const s = acc.get(k(i)), l = Math.hypot(s[0], s[1], s[2]) || 1; N[i] = s[0] / l; N[i + 1] = s[1] / l; N[i + 2] = s[2] / l; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', geom(THREE, key).g.attributes.position);
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    smooth[key] = g;
  }
  return smooth[key];
}
let thinMat = null;
function thinOutline(kit) {
  if (!thinMat) {
    thinMat = kit.outlineMat.clone();
    thinMat.uniforms = kit.outlineMat.uniforms;
    thinMat.vertexShader = kit.outlineMat.vertexShader.replace('n * uPx *', 'n * uPx * 0.6 *')
      .replace('gl_Position = projectionMatrix * mv;', 'gl_Position = projectionMatrix * mv; gl_Position.z += 0.002 * gl_Position.w;');
  }
  return thinMat;
}

/** Una pieza (clave del generador) como objeto del kit, en mm, con su trazo. */
export function excPart(kit, key, mat) {
  const { THREE, part } = kit;
  const { g, e } = geom(THREE, key);
  const o = part(g, mat, { edges: false, outline: false });
  o.add(new THREE.LineSegments(e, kit.lineMat));
  o.add(new THREE.Mesh(smoothNormals(THREE, key), thinOutline(kit)));
  o.name = key;
  const info = PIEZAS[key.split(':')[0]];
  if (info) o.userData.pieza = fichaDeTexto(info.n, info.nombre, info.fig, key);   // para el selector de piezas
  return o;
}

// Fichas de cada pieza: lámina, escala y dónde cae el origen del modelo en la lámina (para «Vista lámina» y comparar).
// f: factor de escala uniforme de la lámina (ronda 9): la geometría del taller se midió con una escala de trabajo y f la lleva
// a mm reales = escala de trabajo / escala medida. Fig. 103: 0,60 → 0,70 pt/mm (cañas M6 y M8, tuerca M10 y barra de 335);
// Fig. 105: 0,91 → 1,03 (varilla M10 y 335 entre ojos); Fig. 82: 0,65 → 0,637 (agujeros Ø6,4); Fig. 83 y 87 ya en su escala.
const F103 = 0.6 / 0.7, F105 = 0.91 / 1.03, F82 = 0.65 / 0.637;
export const PIEZAS = {
  rascador1: { n: '1', nombre: 'Rascador de membrana · 1424102036', fig: 'Fig. 103 pos. 1', mat: 'valve', f: F103 },
  cuchilla2: { n: '2', nombre: 'Cuchilla de rascador · 1424102001', fig: 'Fig. 103 pos. 2', mat: 'copper', f: F103 },
  anillo4: { n: '4', nombre: 'Anillo de ajuste · 1420901036', fig: 'Fig. 103 pos. 4', mat: 'steel', f: F103 },
  lasche5: { n: '5', nombre: 'Cubrejunta · 1420901037', fig: 'Fig. 103 pos. 5', mat: 'steel', f: F103 },
  perno6: { n: '6', nombre: 'Perno distanciador · 1420901038', fig: 'Fig. 103 pos. 6', mat: 'dark', f: F103 },
  barra8: { n: '8', nombre: 'Barra con rótulas · Fig. 105', fig: 'Fig. 81 pos. 8 y Fig. 105', mat: 'steel', f: F105 },
  brazoA: { n: 'A', nombre: 'Brazo oscilante A completo · 1420911000', fig: 'Fig. 81 pos. A y Fig. 82', mat: 'steel', f: F82 },
  soporteB: { n: 'B', nombre: 'Soporte B · Fig. 83', fig: 'Fig. 81 pos. B y Fig. 83', mat: 'alloy', f: 1 },
  amortC: { n: 'C', nombre: 'Amortiguador C · Fig. 87', fig: 'Fig. 81 pos. C y Fig. 87', mat: 'steel', f: 1 },
  caja7: { n: '7', nombre: 'Caja completa · 1420901049', fig: 'Fig. 103 pos. 7 y Fig. 104', mat: 'alloy', f: F103 },
  // Ronda 10: la parte de atrás (placa SM 40 de la Fig. 27, estación del SM4). Ya en mm reales (f = 1).
  placaSM: { n: 'SM', nombre: 'Placa SM · 1420204004', fig: 'Fig. 18 pos. 40 y Fig. 27 pos. 4', mat: 'steel', f: 1 },
  lager10: { n: '10', nombre: 'Soporte de eje · 1420210000', fig: 'Fig. 27 pos. 10, Fig. 28 y 29', mat: 'alloy', f: 1 },
  palanca14: { n: '14', nombre: 'Palanca 20/30x120 · 1420210002', fig: 'Fig. 27 pos. 12, 13, 14 y 23', mat: 'steel', f: 1 },
  polea130: { n: 'P130', nombre: 'Segmento dentado P130-5M-25 · 1420202020', fig: 'Fig. 18 pos. 43 y Fig. 25', mat: 'alloy', f: 1 },
  pinon8: { n: 'P26', nombre: 'Cubo de apriete con piñón · 1761304008', fig: 'Fig. 27 pos. 8 y Fig. 23', mat: 'dark', f: 1 },
  tensor7: { n: 'T7', nombre: 'Balancín 7 con rodillo · 1761304019', fig: 'Fig. 27 pos. 7, 36–42 y 48', mat: 'steel', f: 1 },
  motor9: { n: 'M9', nombre: 'Motor paso a paso 1,8° · 41702013', fig: 'Fig. 27 pos. 9', mat: 'dark', f: 1 },
  sensor21: { n: 'B4', nombre: 'Interruptor inductivo M12 · 42303107', fig: 'Fig. 27 pos. 21 y Fig. 30', mat: 'dark', f: 1 },
  encoder: { n: 'E', nombre: 'Encoder con P28/P42 · 44600581', fig: 'Fig. 18 pos. 70–81 y Fig. 34', mat: 'alloy', f: 1 },
};

/** Marco de montaje en la maqueta (1 unidad = 100 mm), con la escala de la pieza. Las dos llevan determinante −1 porque la
 *  maqueta dibuja con root.scale.x = −1: así la pieza se ve en pantalla igual que en su lámina (sin espejo).
 *  '103': (X, Y, Z) = (−a, z, −b), eje de la caja a lo largo de Z. '82': (a, z, b), brazo a lo largo de X, ejes de giro en Z. */
export function excFrame(THREE, key, map) {
  const s = 0.01 * (PIEZAS[key.split(':')[0]].f || 1), g = new THREE.Group();
  g.rotation.y = map === '103' ? Math.PI / 2 : -Math.PI / 2;
  g.scale.set(s, s, -s);
  return g;
}
/** Punto (b, z, a) de una pieza, en mm de su lámina, al marco de montaje (sin la posición del contenedor). */
export function excPoint(key, map, b, z, a) {
  const s = 0.01 * (PIEZAS[key.split(':')[0]].f || 1);
  return map === '103' ? [-a * s, z * s, -b * s] : [a * s, z * s, b * s];
}
/** Subpiezas (armadas) de una pieza, o la pieza misma. */
export const subKeys = (key) => (GEO[key].sub ? GEO[key].sub.map((x) => `${key}:${x.n}`) : [key]);

/** Grupo de una pieza sola (o del conjunto, cuando exista), en mm. */
export function buildExcPiece(kit, key, { mats = {}, explode = true } = {}) {
  const { THREE, M } = kit;
  const g = new THREE.Group();
  const info = PIEZAS[key] || {};
  const m = mats[info.mat] || mats.body || M[info.mat] || M.steel;
  const inner = new THREE.Group();
  inner.scale.setScalar(info.f || 1);           // mm reales
  for (const sk of subKeys(key)) {
    const o = excPart(kit, sk, m), off = entry(sk).o;
    if (off && explode) o.position.set(...off);   // explosionado = como la lámina; si no, armado
    inner.add(o);
  }
  g.add(inner);
  return g;
}
