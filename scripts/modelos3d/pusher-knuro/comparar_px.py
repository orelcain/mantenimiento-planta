"""Comparador raster: silueta proyectada de cada pieza vs máscara de color de la lámina.
python -I -X utf8 pusher-knuro/comparar_px.py [ajustar] [N]
Métrica por pieza (tolerancia 1 mm = s px): dentro = % de la máscara de la lámina cubierta por el modelo
(dilatado), sobra = % del modelo fuera de la máscara (dilatada). Cámara: perspectiva con distancia libre."""
import json, sys, pathlib, numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd, optimize as op
H = pathlib.Path(__file__).parent; sys.path.insert(0, str(H))
import gen_pusher as G
MK = dict(np.load(H/'lam/masks.npz')); SH = next(iter(MK.values())).shape
MESH = {}
for k, m in G.P.items():
    me = m.to_mesh(); MESH[k] = (np.asarray(me.vert_properties)[:, :3], np.asarray(me.tri_verts))
CAMF = H/'out/camara.json'
def base(c):
    az, el, roll = c[:3]
    d = np.array([-np.cos(el)*np.cos(az), np.sin(el), -np.cos(el)*np.sin(az)])
    r = np.cross([0, 1, 0], d); r /= np.linalg.norm(r); u = np.cross(d, r)
    cr, sr = np.cos(roll), np.sin(roll)
    return d, cr*r + sr*u, -sr*r + cr*u
def proy(P, c):
    d, r, u = base(c); s, tx, ty, dist = c[3:7]
    f = dist / (dist - P @ d)
    return np.stack([tx + s*f*(P @ r), ty - s*f*(P @ u)], 1)
def silueta(nodo, c, offs, k=1.0):
    V, T = MESH[nodo]; img = Image.new('L', (int(SH[1]*k), int(SH[0]*k)), 0); dr = ImageDraw.Draw(img)
    for p in G.LAY:
        if p['nodo'] != nodo: continue
        e = np.array(p['explosionado'], float); e[2] += offs.get(nodo, 0.0)
        q = proy(V + e, c) * k
        for t in q[T]: dr.polygon([tuple(t[0]), tuple(t[1]), tuple(t[2])], fill=1)
    return nd.binary_fill_holes(np.asarray(img, bool))
NOD = list(MK)
def medir(c, offs, k=1.0, tol=None):
    tol = tol or max(1, round(c[3]*k)); out = {}
    for n in NOD:
        L = MK[n] if k == 1 else np.asarray(Image.fromarray(MK[n]).resize((int(SH[1]*k), int(SH[0]*k))), bool)
        M = silueta(n, c, offs, k)
        dentro = (L & nd.binary_dilation(M, iterations=tol)).sum() / max(1, L.sum())
        sobra = (M & ~nd.binary_dilation(L, iterations=tol)).sum() / max(1, M.sum())
        iou = (L & M).sum() / max(1, (L | M).sum())
        out[n] = dict(dentro=round(100*dentro, 1), sobra=round(100*sobra, 1), iou=round(100*iou, 1))
    return out
def cargar():
    if CAMF.exists(): j = json.loads(CAMF.read_text()); return np.array(j['c']), j['offs']
    return np.array([0.35, 0.3, 0.0, 2.36, 1250.0, 420.0, 3000.0]), {}
def principal():
    c, offs = cargar()
    if 'ajustar' in sys.argv:
        ks = sorted(offs) or NOD
        def f(x):
            cc = x[:7]; oo = dict(zip(NOD, x[7:]))
            m = medir(cc, oo, 0.125, 1); return -sum(v['iou'] for v in m.values())
        x0 = np.concatenate([c, [offs.get(n, 0.0) for n in NOD]])
        st = np.array([0.05, 0.05, 0.03, 0.1, 20, 20, 500] + [20]*len(NOD))
        r = op.minimize(f, x0, method='Nelder-Mead', options=dict(maxfev=int(sys.argv[sys.argv.index('ajustar')+1]) if len(sys.argv) > 2 else 800, initial_simplex=np.vstack([x0] + [x0 + np.eye(len(x0))[i]*st[i] for i in range(len(x0))]), xatol=1e-3, fatol=1e-2))
        c = r.x[:7]; offs = dict(zip(NOD, r.x[7:])); CAMF.parent.mkdir(exist_ok=True)
        CAMF.write_text(json.dumps({'c': list(map(float, c)), 'offs': {k: float(v) for k, v in offs.items()}}, indent=1)); print('f', r.fun, r.nfev)
    m = medir(c, offs); print(json.dumps(m)); print('cam', np.round(c, 3).tolist(), {k: round(v, 1) for k, v in offs.items()})
    # imagen: lámina (gris) vs modelo (contorno rojo)
    img = np.full(SH + (3,), 255, np.uint8)
    for n in NOD:
        img[MK[n]] = (200, 200, 200); M = silueta(n, c, offs); img[M & ~nd.binary_erosion(M, iterations=3)] = (220, 0, 0)
    Image.fromarray(img).resize((1068, 515)).save(H/'out/lado.png')

def rejilla():
    U = np.zeros(SH, bool)
    for m in MK.values(): U |= m
    ys, xs = np.nonzero(U); cx, cy = (xs.min()+xs.max())/2, (ys.min()+ys.max())/2
    allv = np.vstack([MESH[p['nodo']][0][::7] + np.array(p['explosionado']) for p in G.LAY])
    best = (-1, None)
    for az in np.radians(np.arange(-180, 180, 15)):
        for el in np.radians(np.arange(-60, 61, 15)):
            for roll in np.radians(np.arange(-45, 46, 15)):
                c = np.array([az, el, roll, 2.36, 0, 0, 3000.0]); q = proy(allv, c)
                c[4] = cx - (q[:, 0].min()+q[:, 0].max())/2; c[5] = cy - (q[:, 1].min()+q[:, 1].max())/2
                sc = sum(v['iou'] for v in medir(c, {}, 0.125, 1).values())
                if sc > best[0]: best = (sc, c)
    print('rejilla', round(best[0], 1), np.round(best[1], 3).tolist())
    CAMF.parent.mkdir(exist_ok=True); CAMF.write_text(json.dumps({'c': list(map(float, best[1])), 'offs': {}}))
if __name__ == '__main__':
    if 'rejilla' in sys.argv: rejilla()
    principal()
