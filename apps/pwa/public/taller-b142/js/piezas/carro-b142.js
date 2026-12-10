/* Piezas del carro de la grapa de cola de la BAADER 142 (catálogo 499, Fig. 149, pág. 430).
   La geometría sale de taller-3d/carro-b142/gen_carro.py (cotas medidas en la lámina, en mm; cada pieza ≥ 95 % contra
   la lámina con comparar.py). Marco: X = b, Y = z (altura), Z = a. carro-b142-layout.js dice dónde va cada pieza
   montada y explosionada (como la lámina). Archivos generados: no editar a mano. */
import GEO from './carro-b142-geo.js';
import LAYOUT from './carro-b142-layout.js';

export { LAYOUT };
const dec = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Float32Array(u.buffer); };
const cache = {};
function geom(THREE, key) {
  if (!cache[key]) {
    const G = GEO[key], g = new THREE.BufferGeometry(), e = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(dec(G.p), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(dec(G.n), 3));
    e.setAttribute('position', new THREE.BufferAttribute(dec(G.e), 3));
    cache[key] = { g, e };
  }
  return cache[key];
}
let thinMat = null;
function thinOutline(kit) {      // contorno fino, como en piezas/excavador.js
  if (!thinMat) {
    thinMat = kit.outlineMat.clone();
    thinMat.uniforms = kit.outlineMat.uniforms;
    thinMat.vertexShader = kit.outlineMat.vertexShader.replace('n * uPx *', 'n * uPx * 0.6 *')
      .replace('gl_Position = projectionMatrix * mv;', 'gl_Position = projectionMatrix * mv; gl_Position.z += 0.002 * gl_Position.w;');
  }
  return thinMat;
}

/** Una pieza del carro (nodo del generador) en mm, con sus aristas de tinta precalculadas. */
export function carroPart(kit, key, mat) {
  const { THREE, part } = kit;
  const { g, e } = geom(THREE, key);
  const o = part(g, mat, { edges: false, outline: false });
  o.add(new THREE.LineSegments(e, kit.lineMat));
  o.add(new THREE.Mesh(g, thinOutline(kit)));
  o.name = key;
  return o;
}
