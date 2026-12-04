"""Convierte la geometría del prisma de la BAADER 142 (prisma-geo.js del taller inkworks) a un .glb
para el visor 3D de Repuestos.

    python -I scripts/modelos3d/prisma-b142-a-glb.py <ruta a prisma-geo.js> apps/pwa/public/modelos3d/baader-142-prisma.glb

Entrada: un módulo JS `export default {clave: {p, n, e}}` con Float32 en base64 (mm, X = b, Y = z, Z = a):
  p/n = sopa de triángulos (posición/normal), e = segmentos de las líneas de tinta precalculadas.
Salida: un GLB con un nodo por pieza (malla soldada e indexada) y, como hijo, `<clave>_tinta` (primitiva LINES).
Las posiciones de montaje/explosionado NO van aquí: viven en `apps/pwa/src/data/modelos3d.ts`, así otra pieza
es un GLB más y una entrada del registro. No toca el archivo de origen.
"""
import base64, json, re, struct, sys
import numpy as np


def leer_geo(ruta):
    txt = open(ruta, encoding='utf-8').read()
    m = re.search(r'export default\s*(\{.*\})\s*;?\s*$', txt, re.S)
    if not m:
        raise SystemExit('no encuentro «export default {...}» en ' + ruta)
    raw = json.loads(m.group(1))
    dec = lambda s: np.frombuffer(base64.b64decode(s), dtype='<f4')
    return {k: {c: dec(v[c]).reshape(-1, 3) for c in ('p', 'n', 'e')} for k, v in raw.items()}


def soldar(p, n):
    """Une vértices con la misma posición y normal (redondeo 1e-4 mm) → (pos, nor, índices)."""
    clave = np.round(np.hstack([p, n]) * 1e4).astype(np.int64)
    _, primero, inv = np.unique(clave, axis=0, return_index=True, return_inverse=True)
    return p[primero], n[primero], inv.astype(np.uint32).ravel()


def main(src, dst):
    geo = leer_geo(src)
    buf = bytearray()
    views, accs, meshes, nodes = [], [], [], []

    def add(arr, target, comp, tipo, minmax=False):
        while len(buf) % 4:
            buf.append(0)
        off = len(buf)
        buf.extend(arr.tobytes())
        views.append({'buffer': 0, 'byteOffset': off, 'byteLength': arr.nbytes, 'target': target})
        a = {'bufferView': len(views) - 1, 'componentType': comp, 'count': int(arr.shape[0]), 'type': tipo}
        if minmax:
            a['min'] = arr.min(axis=0).tolist(); a['max'] = arr.max(axis=0).tolist()
        accs.append(a)
        return len(accs) - 1

    raices = []
    for k, g in geo.items():
        pos, nor, idx = soldar(g['p'], g['n'])
        ap = add(pos.astype('<f4'), 34962, 5126, 'VEC3', True)
        an = add(nor.astype('<f4'), 34962, 5126, 'VEC3')
        ai = add(idx.astype('<u4'), 34963, 5125, 'SCALAR')
        meshes.append({'name': k, 'primitives': [{'attributes': {'POSITION': ap, 'NORMAL': an}, 'indices': ai, 'mode': 4}]})
        malla = len(meshes) - 1
        al = add(g['e'].astype('<f4'), 34962, 5126, 'VEC3', True)
        meshes.append({'name': k + '_tinta', 'primitives': [{'attributes': {'POSITION': al}, 'mode': 1}]})
        nodes.append({'name': k + '_tinta', 'mesh': len(meshes) - 1})
        nodes.append({'name': k, 'mesh': malla, 'children': [len(nodes) - 1]})
        raices.append(len(nodes) - 1)
        print(f'{k:8s} tri {len(g["p"]) // 3:6d}  vért {len(g["p"]):6d} -> {len(pos):6d}  tinta {len(g["e"]) // 2:6d} segm')

    gltf = {
        'asset': {'version': '2.0', 'generator': 'scripts/modelos3d/prisma-b142-a-glb.py'},
        'extras': {'unidades': 'mm', 'marco': 'X = b (de través), Y = z (altura), Z = a (a lo largo de la cadena)',
                   'fuente': 'catálogo BAADER 499 (EK14200000001), fig. 139-141'},
        'scene': 0, 'scenes': [{'nodes': raices}], 'nodes': nodes, 'meshes': meshes,
        'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(buf)}],
    }
    js = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    while len(buf) % 4:
        buf.append(0)
    total = 12 + 8 + len(js) + 8 + len(buf)
    with open(dst, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
        f.write(struct.pack('<II', len(buf), 0x004E4942)); f.write(buf)
    print(f'-> {dst}  {total / 1024:.0f} KB')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
