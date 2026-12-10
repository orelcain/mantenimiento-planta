/* Prisma montado de la BAADER 142 (catálogo EK14200000001, Fig. 139 = 40°, Fig. 140 = 80°, Fig. 141 = 100°).
   Piezas: 1 prisma, 2 perno (Bolzen), 3 bloqueo en S (Verriegler), 4 pasador (Stift), 5 tornillo M6x12,
   6 arandela 6,4x25x3. La geometría sale de taller/gen_prisma.py (cotas medidas en la lámina, en mm).
   Marco en mm: X = de través (b), Y = altura (z), Z = a lo largo de la cadena (a; 0 = cara del frente, −45 = atrás).
   Color: plástico blanco, según la foto de la planta. Puntos en el canto: 40° = 1, 80° = 2, 100° = 0. */
import GEO from './prisma-geo.js';
import { fichaPrisma } from '../catalogo.js';

const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
const cache = {};
export function prismGeometry(THREE, key) {
  if (!cache[key]) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dec(GEO[key].p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(dec(GEO[key].n), 3));
    const e = new THREE.BufferGeometry();
    e.setAttribute('position', new THREE.BufferAttribute(dec(GEO[key].e), 3));
    cache[key] = { g, e };
  }
  return cache[key];
}

// Contorno fino y parejo: normales promediadas por vértice soldado (sin quiebres en las aristas vivas,
// que con el casco invertido dejaban un borde grueso y manchado) y 0,6 del grosor del kit.
const smooth = {};
function smoothNormals(THREE, key) {
  if (!smooth[key]) {
    const P = prismGeometry(THREE, key).g.attributes.position.array, N = new Float32Array(P.length), acc = new Map();
    const k = (i) => `${Math.round(P[i] * 100)},${Math.round(P[i + 1] * 100)},${Math.round(P[i + 2] * 100)}`;
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i + 3] - P[i], ay = P[i + 4] - P[i + 1], az = P[i + 5] - P[i + 2], bx = P[i + 6] - P[i], by = P[i + 7] - P[i + 1], bz = P[i + 8] - P[i + 2];
      const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      for (let j = 0; j < 9; j += 3) { const s = acc.get(k(i + j)) || [0, 0, 0]; s[0] += n[0]; s[1] += n[1]; s[2] += n[2]; acc.set(k(i + j), s); }
    }
    for (let i = 0; i < P.length; i += 3) { const s = acc.get(k(i)), l = Math.hypot(s[0], s[1], s[2]) || 1; N[i] = s[0] / l; N[i + 1] = s[1] / l; N[i + 2] = s[2] / l; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', prismGeometry(THREE, key).g.attributes.position);
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    smooth[key] = g;
  }
  return smooth[key];
}
let thinMat = null;
function thinOutline(kit) {
  if (!thinMat) {
    thinMat = kit.outlineMat.clone();
    thinMat.uniforms = kit.outlineMat.uniforms;                 // mismo grosor base que fija la página
    thinMat.vertexShader = kit.outlineMat.vertexShader.replace('n * uPx *', 'n * uPx * 0.6 *')
      .replace('gl_Position = projectionMatrix * mv;', 'gl_Position = projectionMatrix * mv; gl_Position.z += 0.002 * gl_Position.w;');   // detrás de las caras: sin puntos sueltos
  }
  return thinMat;
}

// Ejes de montaje (mm): perno 2, placa 3, arandela 6 y tornillo 5 en (b = 83; a = −22,5); pasador 4 en (52; −22,5).
export const AXIS = { bolt: [83, -22.5], pin: [52, -22.5] };
// Alturas de la vista explosionada de la lámina (Fig. 139, medidas en el PDF) y del montaje.
const EXPLODED = { bolt2: 120.7, plate3: -109.1, washer6: -173.1, screw5: -209.3, pin4: -52.5 };
const MOUNTED = { bolt2: -1.0, plate3: -6.5, washer6: -16.0, screw5: -20.0, pin4: -14.0 };   // montado: supuesto, el catálogo no acota

/** Grupo del prisma montado, en mm. deg: 40 | 80 | 100. explode: separa las piezas como en la lámina.
    mats: { body, steel, dark } (materiales del kit). */
export function buildPrism(kit, deg, { explode = false, mats = {} } = {}) {
  const { THREE, part, M } = kit;
  const body = mats.body || kit.toon('#eef0ec');
  const steel = mats.steel || M.steel, dark = mats.dark || M.dark;
  const g = new THREE.Group();
  // aristas vivas y líneas de tangencia precalculadas (como el trazo fino del catálogo) en vez de EdgesGeometry
  const P = (key, mat) => { const { g: geo, e } = prismGeometry(THREE, key); const o = part(geo, mat, { edges: false, outline: false }); /* sin contorno grueso: el trazo sale de las líneas precalculadas */ o.add(new THREE.LineSegments(e, kit.lineMat)); o.add(new THREE.Mesh(smoothNormals(THREE, key), thinOutline(kit))); o.userData.pieza = fichaPrisma(deg, key); return o; };
  const Y = explode ? EXPLODED : MOUNTED;
  g.add(P(`body${deg}`, body));
  const put = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
  put(P('bolt2', dark), AXIS.bolt[0], Y.bolt2, AXIS.bolt[1]);
  put(P('plate3', steel), 0, Y.plate3, 0);
  put(P('washer6', steel), AXIS.bolt[0], Y.washer6, AXIS.bolt[1]);
  put(P('screw5', dark), AXIS.bolt[0], Y.screw5, AXIS.bolt[1]);
  put(P('pin4', steel), AXIS.pin[0], Y.pin4, AXIS.pin[1]);
  return g;
}
