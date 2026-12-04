"""Convierte las piezas del excavador «A» de la BAADER 142 (excavador-geo.js del taller inkworks, ronda 9) a un
.glb por figura del catálogo, para el visor 3D de Repuestos.

    python -I scripts/modelos3d/excavador-b142-a-glb.py <ruta a excavador-geo.js> apps/pwa/public/modelos3d

Entrada: `export default {clave: {v, i, e}}` o `{clave: {sub: [{n, v, i, e, o}]}}` con Float32/Uint32 en base64,
en mm «de trabajo» de cada lámina (X = b, Y = z, Z = a). `o` = corrimiento de la subpieza en el explosionado.
Cada figura se midió con una escala de trabajo y lleva un factor `f` (PIEZAS de `ficha/js/piezas/excavador.js`)
que la deja en mm reales: aquí se hornea en los vértices, en las líneas y en `o` (el visor no escala piezas).

Salida: un GLB por figura (abrir la cuchilla no baja el amortiguador) con un nodo por pieza o subpieza
(`barra8_varilla`, …) y su hijo `<nodo>_tinta` (LINES). Las normales son de quiebre a 30°, como `creased()` del
taller. Imprime los corrimientos `o × f` para el registro `apps/pwa/src/data/modelos3d.ts`. No toca el origen.
"""
import base64, importlib.util, json, pathlib, re, sys
import numpy as np

AQUI = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('prisma_glb', AQUI / 'prisma-b142-a-glb.py')
prisma_glb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(prisma_glb)

# Factor f de cada lámina (ronda 9): escala de trabajo / escala medida (pt por mm).
F103, F105, F82 = 0.6 / 0.7, 0.91 / 1.03, 0.65 / 0.637
FIGURAS = {
    'baader-142-excavador-a-fig103': (F103, ['rascador1', 'cuchilla2', 'anillo4', 'lasche5', 'perno6', 'caja7'], 'fig. 103'),
    'baader-142-barra-traccion': (F105, ['barra8'], 'fig. 105'),
    'baader-142-brazo-a': (F82, ['brazoA'], 'fig. 82'),
    'baader-142-soporte-b': (1.0, ['soporteB'], 'fig. 83'),
    'baader-142-amortiguador-c': (1.0, ['amortC'], 'fig. 87'),
}


def b64(s, dt):
    return np.frombuffer(base64.b64decode(s), dtype=dt)


def quiebre(V, I, grados=30.0):
    """Malla indexada → sopa de triángulos con normales de quiebre (promedia las caras vecinas a ≤ `grados`)."""
    T = I.reshape(-1, 3)
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
    F = np.cross(b - a, c - a)
    U = F / np.maximum(np.linalg.norm(F, axis=1, keepdims=True), 1e-12)
    nt = len(T)
    vert = T.ravel()
    cara = np.repeat(np.arange(nt), 3)
    orden = np.argsort(vert, kind='stable')
    vs, cs = vert[orden], cara[orden]
    cortes = np.flatnonzero(np.diff(vs)) + 1
    N = np.zeros((nt * 3, 3))
    cosq = np.cos(np.radians(grados))
    pos_en_cara = np.tile(np.arange(3), nt)[orden]
    for grupo_c, grupo_k in zip(np.split(cs, cortes), np.split(pos_en_cara, cortes)):
        Ug, Fg = U[grupo_c], F[grupo_c]
        M = (Ug @ Ug.T) >= cosq          # quién se promedia con quién
        S = M @ Fg
        N[grupo_c * 3 + grupo_k] = S
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    P = V[T].reshape(-1, 3)
    return P.astype('<f4'), N.astype('<f4')


def leer(ruta):
    txt = open(ruta, encoding='utf-8').read()
    m = re.search(r'export default\s*(\{.*\})\s*;?\s*$', txt, re.S)
    if not m:
        raise SystemExit('no encuentro «export default {...}» en ' + ruta)
    return json.loads(m.group(1))


def pieza(e, f):
    V = b64(e['v'], '<f4').reshape(-1, 3).astype(np.float64) * f
    I = b64(e['i'], '<u4')
    p, n = quiebre(V, I)
    lin = (b64(e['e'], '<f4').reshape(-1, 3) * f).astype('<f4')
    return {'p': p, 'n': n, 'e': lin}


def rotular(dst, fuente):
    """Corrige generador y fuente en el JSON del GLB (el escritor del prisma los trae fijos)."""
    import struct
    b = pathlib.Path(dst).read_bytes()
    lj = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20 + lj])
    g['asset']['generator'] = 'scripts/modelos3d/excavador-b142-a-glb.py'
    g['extras']['fuente'] = fuente
    js = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    resto = b[20 + lj:]
    pathlib.Path(dst).write_bytes(struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(resto))
                                  + struct.pack('<II', len(js), 0x4E4F534A) + js + resto)


def main(src, dir_salida):
    raw = leer(src)
    dir_salida = pathlib.Path(dir_salida)
    for nombre, (f, claves, fig) in FIGURAS.items():
        geo, corr = {}, {}
        for k in claves:
            if k not in raw:
                raise SystemExit(f'falta «{k}» en {src}')
            if 'sub' in raw[k]:
                for s in raw[k]['sub']:
                    nodo = f'{k}_{s["n"]}'
                    geo[nodo] = pieza(s, f)
                    corr[nodo] = [round(x * f, 1) for x in s.get('o', [0, 0, 0])]
            else:
                geo[k] = pieza(raw[k], f)
        prisma_glb.leer_geo = lambda _r, g=geo: g          # reutiliza soldar + escritura del GLB del prisma
        print(f'== {nombre} ({fig}, f = {f:.4f})')
        dst = dir_salida / f'{nombre}.glb'
        prisma_glb.main(src, str(dst))
        rotular(dst, f'catálogo BAADER 499 (EK14200000001), {fig}; excavador «A», taller inkworks ronda 9')
        for nodo, o in corr.items():
            print(f'   explosionado {nodo}: {o}')


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2])
