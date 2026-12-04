/**
 * Siluetas de vista para cámara ortográfica: aristas entre una cara que mira a la cámara y otra que no.
 * Dibujan el contorno de cilindros, pasadores y curvas, que las líneas precalculadas del GLB no traen
 * porque dependen del punto de vista. `prepararSilueta` corre una vez por malla; `calcularSilueta`
 * solo cuando cambia la dirección de la cámara. Port del taller (`taller-3d/ficha/silueta.js`).
 */
import * as THREE from 'three'

export interface Silueta {
  V: Float32Array
  N: Float32Array
  /** Por arista: vértice i, vértice j, cara f, cara g. */
  E: Uint32Array
}

const cache = new WeakMap<THREE.BufferGeometry, Silueta>()

export function prepararSilueta(geo: THREE.BufferGeometry): Silueta {
  const hecho = cache.get(geo)
  if (hecho) return hecho
  const pos = geo.attributes.position as THREE.BufferAttribute
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i)
  // soldar por posición (el GLB puede separar vértices por normal)
  const id = new Map<string, number>(), V: number[] = [], remap = new Uint32Array(pos.count)
  for (let v = 0; v < pos.count; v++) {
    const x = pos.getX(v), y = pos.getY(v), z = pos.getZ(v)
    const k = `${Math.round(x * 1e3)},${Math.round(y * 1e3)},${Math.round(z * 1e3)}`
    let j = id.get(k)
    if (j === undefined) { j = V.length / 3; id.set(k, j); V.push(x, y, z) }
    remap[v] = j
  }
  const nT = idx.length / 3, tri = new Uint32Array(idx.length)
  for (let k = 0; k < idx.length; k++) tri[k] = remap[idx[k]!]!
  const N = new Float32Array(nT * 3)
  for (let t = 0; t < nT; t++) {
    const a = tri[t * 3]! * 3, b = tri[t * 3 + 1]! * 3, c = tri[t * 3 + 2]! * 3
    const ux = V[b]! - V[a]!, uy = V[b + 1]! - V[a + 1]!, uz = V[b + 2]! - V[a + 2]!
    const wx = V[c]! - V[a]!, wy = V[c + 1]! - V[a + 1]!, wz = V[c + 2]! - V[a + 2]!
    N[t * 3] = uy * wz - uz * wy; N[t * 3 + 1] = uz * wx - ux * wz; N[t * 3 + 2] = ux * wy - uy * wx
  }
  const ed = new Map<string, number[]>()
  for (let t = 0; t < nT; t++) for (let k = 0; k < 3; k++) {
    const i = tri[t * 3 + k]!, j = tri[t * 3 + (k + 1) % 3]!
    const e = i < j ? `${i}_${j}` : `${j}_${i}`
    const x = ed.get(e)
    if (x) x.push(t); else ed.set(e, [i, j, t])
  }
  const E: number[] = []
  for (const x of ed.values()) if (x.length === 4) E.push(...x)
  const s = { V: new Float32Array(V), N, E: new Uint32Array(E) }
  cache.set(geo, s)
  return s
}

/** `dirLocal`: dirección hacia la cámara en el marco local de la malla. */
export function calcularSilueta(s: Silueta, dirLocal: THREE.Vector3, salida: THREE.BufferGeometry) {
  const { V, N, E } = s, out: number[] = []
  for (let k = 0; k < E.length; k += 4) {
    const f = E[k + 2]! * 3, g = E[k + 3]! * 3
    const df = N[f]! * dirLocal.x + N[f + 1]! * dirLocal.y + N[f + 2]! * dirLocal.z
    const dg = N[g]! * dirLocal.x + N[g + 1]! * dirLocal.y + N[g + 2]! * dirLocal.z
    if ((df > 0) !== (dg > 0)) {
      const i = E[k]! * 3, j = E[k + 1]! * 3
      out.push(V[i]!, V[i + 1]!, V[i + 2]!, V[j]!, V[j + 1]!, V[j + 2]!)
    }
  }
  salida.setAttribute('position', new THREE.Float32BufferAttribute(out, 3))
  salida.computeBoundingSphere()
}
