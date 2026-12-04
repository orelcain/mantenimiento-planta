"""Parte de atrás del excavador «A» de la BAADER 142 (placa de motores paso a paso, fig. 27) → un solo .glb para el visor 3D.

    python -I -X utf8 scripts/modelos3d/excavador-b142-trasera-a-glb.py <ruta a excavador-geo.js> apps/pwa/public/modelos3d [apps/pwa/src/data/modelos3d.ts]

Entrada: el mismo `excavador-geo.js` del taller inkworks que usa `excavador-b142-a-glb.py` (ronda 10; todas estas piezas
van con f = 1, ya en mm reales; X = b, Y = z, Z = a). Salida: `baader-142-caja-accionamiento.glb`, con un nodo por
subpieza y su hijo `<nodo>_tinta`. Con el tercer argumento reescribe las `piezas` del registro.

A diferencia de las figuras del delantero (una por GLB), aquí las piezas comparten UN montaje, el de la placa. Cada
nodo se deja en su propio marco, con sus giros ya horneados, y se imprime su `montado` y su `explosionado` para el
registro de `apps/pwa/src/data/modelos3d.ts`:
- La polea P130 se dibuja «acostada» en el taller (eje en z): se gira −90° alrededor de a para llevarlo a b.
- El balancín del tensor (y sus rodillos y tornillos) se gira alrededor de su pivote hasta que la correa mida 800 mm
  (como el montaje de `ficha/js/mechanisms/excavador-a.js`: −3,2°).
- Las correas dentadas (800-5M-25 y 450-5M-09) no están en el geo: se arman aquí como lazos planos sobre la línea
  primitiva de las poleas (sin dientes). La 800 pasa por fuera del rodillo del tensor, como en la maqueta.
- Montaje en mm de la lámina: origen en el eje de la polea (agujero de arriba de la columna del medio); b = 0 es la cara
  del motor de la placa; las poleas van del otro lado (+b).
- Explosionado: separado a lo largo de cada eje (b); no es el de la lámina (la lámina reparte las piezas en varias hojas).
No toca el archivo de origen ni los GLB del delantero.
"""
import importlib.util, math, pathlib, sys
import numpy as np

AQUI = pathlib.Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('exc_glb', AQUI / 'excavador-b142-a-glb.py')
exc_glb = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(exc_glb)
prisma_glb = exc_glb.prisma_glb

SALIDA = 'baader-142-caja-accionamiento'
FUENTE = 'catálogo BAADER 499 (EK14200000001), fig. 18, 23, 25, 27-30 y 34; excavador «A», taller inkworks ronda 10'

# Pivote del balancín y centros de las poleas, en mm de la lámina (a, z) con el origen en el eje de la polea.
PIVOTE = (78.4, -229.9)
ROL0 = (-33.6, 106.8)            # rodillo del tensor respecto del pivote, sin girar (a, z)
PINON = (0.0, -183.2)
ENCODER = (0.0, -183.2 - 137.4)
P_POLEA, P_PINON, P_RODILLO = 130 * 5 / (2 * math.pi), 26 * 5 / (2 * math.pi), -17.7    # radios primitivos, mm
P_P28, P_P42 = 28 * 5 / (2 * math.pi), 42 * 5 / (2 * math.pi)


# --- correas -------------------------------------------------------------------------------------------------------
def lazo(cs):
    """Correa cerrada sobre poleas (centro, radio), en el plano (x, y) = (−a, z). Port de `beltLoop` de la maqueta.
    Radio negativo = polea que apoya por el lomo, por fuera del lazo. Devuelve (largo, función punto(s))."""
    mx = sum(c[0][0] for c in cs) / len(cs)
    my = sum(c[0][1] for c in cs) / len(cs)
    cs = sorted(cs, key=lambda c: math.atan2(c[0][1] - my, c[0][0] - mx))
    n = len(cs)
    psi = []
    for i in range(n):
        (c1, r1), (c2, r2) = cs[i], cs[(i + 1) % n]
        dx, dy = c2[0] - c1[0], c2[1] - c1[1]
        psi.append(math.atan2(dy, dx) - math.acos(max(-1.0, min(1.0, (r1 - r2) / math.hypot(dx, dy)))))
    segs = []
    for i in range(n):
        c, r = cs[i]
        a0 = psi[(i - 1) % n]
        sg = 1 if r > 0 else -1
        da = (((psi[i] - a0) * sg) % (2 * math.pi) + 2 * math.pi) % (2 * math.pi)
        segs.append((abs(r) * da, lambda s, c=c, r=r, a0=a0: (c[0] + r * math.cos(a0 + s / r), c[1] + r * math.sin(a0 + s / r))))
        c2, r2 = cs[(i + 1) % n]
        A = (c[0] + r * math.cos(psi[i]), c[1] + r * math.sin(psi[i]))
        B = (c2[0] + r2 * math.cos(psi[i]), c2[1] + r2 * math.sin(psi[i]))
        T = math.hypot(B[0] - A[0], B[1] - A[1])
        segs.append((T, lambda s, A=A, B=B, T=T: (A[0] + (B[0] - A[0]) * s / T, A[1] + (B[1] - A[1]) * s / T)))
    L = sum(g[0] for g in segs)

    def punto(s):
        s %= L
        for ln, f in segs:
            if s <= ln:
                return f(s)
            s -= ln
        return segs[0][1](0)
    return L, punto


def rodillo_en(t):
    """Centro del rodillo (x, y) con el balancín girado t rad, en el marco de la maqueta (x = −a)."""
    px, py = -PIVOTE[0], PIVOTE[1]
    rx, ry = -ROL0[0], ROL0[1]
    return (px + rx * math.cos(t) - ry * math.sin(t), py + rx * math.sin(t) + ry * math.cos(t))


def lazo_800(t):
    return lazo([((0.0, 0.0), P_POLEA), ((-PINON[0], PINON[1]), P_PINON), (rodillo_en(t), P_RODILLO)])


def giro_tensor():
    """El giro más chico del balancín que deja la correa en 800 mm (± 0,4), como la maqueta."""
    mejor = 1e9
    for k in range(241):
        t = -0.3 + 0.6 * k / 240
        if abs(lazo_800(t)[0] - 800.0) < 0.4 and abs(t) < abs(mejor):
            mejor = t
    if mejor > 1e8:
        raise SystemExit('el tensor no encuentra un giro que dé 800 mm')
    return mejor


def malla_correa(punto, L, grueso, ancho, b_centro, n=360):
    """Banda cerrada: la línea primitiva y `grueso` mm hacia afuera, `ancho` mm en b. Devuelve {p, n, e} (b, z, a)."""
    s = np.arange(n) * L / n
    P = np.array([punto(v) for v in s])
    Pn = np.array([punto(v + 0.01) for v in s])
    tx, ty = Pn[:, 0] - P[:, 0], Pn[:, 1] - P[:, 1]
    tl = np.hypot(tx, ty)
    N = np.stack([ty / tl, -tx / tl], 1)                       # normal hacia afuera (a la derecha del sentido de marcha)
    Q = P + N * grueso
    b0, b1 = b_centro - ancho / 2, b_centro + ancho / 2

    def v(xy, b):                                              # (x, y) = (−a, z) → (b, z, a)
        return np.stack([np.full(len(xy), b), xy[:, 1], -xy[:, 0]], 1)
    pi0, pi1, qo0, qo1 = v(P, b0), v(P, b1), v(Q, b0), v(Q, b1)
    tri = []
    sig = (np.arange(n) + 1) % n

    def tira(a, b, c, d, hacia):                               # cuadrilátero a-b-c-d con la normal hacia `hacia`
        for t in ((a, b, c), (a, c, d)):
            F = np.cross(t[1] - t[0], t[2] - t[0])
            flip = np.einsum('ij,ij->i', F, hacia) < 0
            T = np.stack(t, 1)                                  # (n, 3, 3)
            T[flip] = T[flip][:, ::-1]
            tri.append(T)
    xb = np.zeros((n, 3)); xb[:, 0] = 1
    hacia = np.stack([np.zeros(n), N[:, 1], -N[:, 0]], 1)       # normal exterior en (b, z, a)
    tira(qo0, qo0[sig], qo1[sig], qo1, hacia)                  # cara de afuera
    tira(pi0, pi0[sig], pi1[sig], pi1, -hacia)                 # cara de adentro
    tira(pi0, pi0[sig], qo0[sig], qo0, -xb)                    # canto b0
    tira(pi1, pi1[sig], qo1[sig], qo1, xb)                     # canto b1
    T = np.concatenate(tri, 0)                                 # (m, 3, 3)
    p = T.reshape(-1, 3)
    F = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    nor = np.repeat(F / np.maximum(np.linalg.norm(F, axis=1, keepdims=True), 1e-12), 3, axis=0)
    # tinta: los cuatro cantos de la banda
    seg = []
    for anillo in (pi0, pi1, qo0, qo1):
        seg.append(np.stack([anillo, anillo[sig]], 1).reshape(-1, 3))
    return {'p': p.astype('<f4'), 'n': nor.astype('<f4'), 'e': np.concatenate(seg).astype('<f4')}


# --- piezas --------------------------------------------------------------------------------------------------------
def girar_z(V, grados):
    """Giro alrededor de a (eje Z de Three) sobre (b, z): el de la polea acostada."""
    c, s = math.cos(math.radians(grados)), math.sin(math.radians(grados))
    return np.stack([V[:, 0] * c - V[:, 1] * s, V[:, 0] * s + V[:, 1] * c, V[:, 2]], 1)


def girar_tensor(V, t):
    """Giro del balancín alrededor de su pivote, en el plano (a, z): a' = a·cos + z·sin; z' = −a·sin + z·cos."""
    c, s = math.cos(t), math.sin(t)
    return np.stack([V[:, 0], -V[:, 2] * s + V[:, 1] * c, V[:, 2] * c + V[:, 1] * s], 1)


def hornear(e, fn):
    """Aplica `fn` (posiciones) a una malla indexada del geo → {p, n, e} soldable por el escritor del prisma."""
    V = exc_glb.b64(e['v'], '<f4').reshape(-1, 3).astype(np.float64)
    I = exc_glb.b64(e['i'], '<u4')
    V = fn(V)
    p, n = exc_glb.quiebre(V, I)
    lin = fn(exc_glb.b64(e['e'], '<f4').reshape(-1, 3).astype(np.float64)).astype('<f4')
    return {'p': p, 'n': n, 'e': lin}


def entrada(raw, clave, sub):
    if clave not in raw:
        raise SystemExit(f'falta «{clave}» en el geo')
    if sub is None:
        return raw[clave]
    for s in raw[clave]['sub']:
        if s['n'] == sub:
            return s
    raise SystemExit(f'falta «{clave}:{sub}» en el geo')


# (nodo, clave, sub, pos, nombre, material, montado (b, z, a), explosionado (b, z, a), giro)
# El explosionado se separa a lo largo de b en cada eje (eje de la polea z = 0; eje del motor z = −183,2;
# eje del encoder z = −320,6; pivote del tensor a = 78,4).
Eje0, EjeM, EjeE, Tens = (0.0, 0.0), -183.2, -183.2 - 137.4, (-229.9, 78.4)
CORREAS = [('correa44', 44, 'Correa dentada HTD 800-5M-25', (110, 0, 0)), ('correa81', 81, 'Correa dentada HTD 450-5M-09', (180, 0, 0))]
PIEZAS = [
    # placa 4 (fig. 27) — referencia
    ('placaSM', 'placaSM', None, 4, 'Placa de los motores paso a paso 686x375x6', 'acero', (0, 0, 0), (0, 0, 0), None),
    # eje de la polea: palanca 14 con sus topes, soporte 10 con sus rodamientos, segmento dentado P130 con su casquillo
    ('palanca14_palanca', 'palanca14', 'palanca', 14, 'Palanca 20/30x120', 'acero', (-114.5, 0, 0), (-444.5, 0, 0), None),
    ('palanca14_tope_arriba', 'palanca14', 'tope_arriba', 12, 'Tornillo de tope M10x40', 'oscuro', (-114.5, 0, 0), (-444.5, 60, 0), None),
    ('palanca14_tuerca_arriba', 'palanca14', 'tuerca_arriba', 13, 'Tuerca hexagonal M10', 'oscuro', (-114.5, 0, 0), (-444.5, 45, 0), None),
    ('palanca14_tope_abajo', 'palanca14', 'tope_abajo', 12, 'Tornillo de tope M10x40', 'oscuro', (-114.5, 0, 0), (-444.5, -75, 0), None),
    ('palanca14_tuerca_abajo', 'palanca14', 'tuerca_abajo', 13, 'Tuerca hexagonal M10', 'oscuro', (-114.5, 0, 0), (-444.5, -45, 0), None),
    ('palanca14_tornillo23', 'palanca14', 'tornillo23', 23, 'Tornillo cilíndrico M10x30', 'oscuro', (-114.5, 0, 0), (-444.5, 45, 0), None),
    ('lager10_cuerpo', 'lager10', 'cuerpo', 10, 'Soporte de eje con cojinete de brida', 'acero', (0, 0, 0), (-140, 0, 0), None),
    ('lager10_eje', 'lager10', 'eje', 10, 'Eje del soporte', 'acero', (0, 0, 0), (190, 0, 0), None),
    ('lager10_rodamiento_a', 'lager10', 'rodamiento_a', 10, 'Rodamiento S6205-2RS', 'oscuro', (0, 0, 0), (-230, 0, 0), None),
    ('lager10_rodamiento_b', 'lager10', 'rodamiento_b', 10, 'Rodamiento S6205-2RS', 'oscuro', (0, 0, 0), (-50, 0, 0), None),
    ('lager10_distanciador', 'lager10', 'distanciador', 10, 'Anillo distanciador 25,2/35x12', 'acero', (0, 0, 0), (-60, 0, 0), None),
    ('lager10_seguro25', 'lager10', 'seguro25', 10, 'Anillo de seguridad 25x1,2', 'oscuro', (0, 0, 0), (-260, 0, 0), None),
    ('lager10_seguro52', 'lager10', 'seguro52', 10, 'Anillo de seguridad 52x2', 'oscuro', (0, 0, 0), (-290, 0, 0), None),
    ('polea130_polea', 'polea130', 'polea', 43, 'Segmento dentado P130-5M-25', 'acero', (46.5, 0, 0), (316.5, 0, 0), 'polea'),
    ('polea130_casquillo20', 'polea130', 'casquillo20', 43, 'Casquillo 20 del segmento dentado', 'acero', (46.5, 0, 0), (436.5, 0, 0), 'polea'),
    # eje del motor: motor 9, piñón P26 con su cubo, correa 800
    ('motor9', 'motor9', None, 9, 'Motor paso a paso 1,8°', 'oscuro', (0, -183.2, 0), (-230, -183.2, 0), None),
    ('pinon8_pinon', 'pinon8', 'pinon', 8, 'Cubo de apriete con piñón P26', 'oscuro', (6.0, -183.2, 0), (176.0, -183.2, 0), None),
    ('pinon8_pasador3', 'pinon8', 'pasador3', 8, 'Pasador estriado 4x10', 'oscuro', (6.0, -183.2, 0), (206.0, -183.2, 0), None),
    # tensor 7 (pivote en a = 78,4; z = −229,9)
    ('tensor7_brazo', 'tensor7', 'brazo', 7, 'Balancín del tensor', 'acero', (6.0, Tens[0], Tens[1]), (46.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_arandela42a', 'tensor7', 'arandela42a', 42, 'Arandela 13x24x2,5', 'oscuro', (6.0, Tens[0], Tens[1]), (86.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_rodamiento1', 'tensor7', 'rodamiento1', 48, 'Rodamiento S6201-2RS', 'oscuro', (6.0, Tens[0], Tens[1]), (106.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_rodamiento2', 'tensor7', 'rodamiento2', 48, 'Rodamiento S6201-2RS', 'oscuro', (6.0, Tens[0], Tens[1]), (136.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_rodamiento3', 'tensor7', 'rodamiento3', 48, 'Rodamiento S6201-2RS', 'oscuro', (6.0, Tens[0], Tens[1]), (166.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_arandela42b', 'tensor7', 'arandela42b', 42, 'Arandela 13x24x2,5', 'oscuro', (6.0, Tens[0], Tens[1]), (176.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_arandela42c', 'tensor7', 'arandela42c', 42, 'Arandela 13x24x2,5', 'oscuro', (6.0, Tens[0], Tens[1]), (206.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_tornillo41', 'tensor7', 'tornillo41', 41, 'Tornillo hexagonal M12x45', 'oscuro', (6.0, Tens[0], Tens[1]), (246.0, Tens[0], Tens[1]), 'tensor'),
    ('tensor7_tornillo36', 'tensor7', 'tornillo36', 36, 'Tornillo hexagonal M8x30', 'oscuro', (6.0, Tens[0], Tens[1]), (-94.0, Tens[0], Tens[1]), 'tensor'),
    # sensor inductivo 21 (fig. 30)
    ('sensor21_sensor', 'sensor21', 'sensor', 21, 'Interruptor inductivo M12', 'oscuro', (20.7, -61.0, 61.1), (-129.3, -61.0, 61.1), None),
    ('sensor21_tuerca_a', 'sensor21', 'tuerca_a', 21, 'Tuerca del interruptor', 'oscuro', (20.7, -61.0, 61.1), (-89.3, -61.0, 61.1), None),
    ('sensor21_tuerca_b', 'sensor21', 'tuerca_b', 21, 'Tuerca del interruptor', 'oscuro', (20.7, -61.0, 61.1), (-59.3, -61.0, 61.1), None),
    ('sensor21_caja10', 'sensor21', 'caja10', 21, 'Caja de cable M12x1', 'oscuro', (20.7, -61.0, 61.1), (-229.3, -61.0, 61.1), None),
    # encoder (fig. 18 pos. 70-81 y fig. 34)
    ('encoder_soporte70', 'encoder', 'soporte70', 70, 'Soporte del encoder', 'acero', (47.6, -183.2, 0), (107.6, -183.2, 0), None),
    ('encoder_p28_72', 'encoder', 'p28_72', 72, 'Segmento dentado P28-5M-09', 'acero', (47.6, -183.2, 0), (287.6, -183.2, 0), None),
    ('encoder_tornillos73', 'encoder', 'tornillos73', 73, 'Tornillo hexagonal M5x20', 'oscuro', (47.6, -183.2, 0), (377.6, -183.2, 0), None),
    ('encoder_p42_75', 'encoder', 'p42_75', 75, 'Segmento dentado P42-5M-09', 'acero', (47.6, -183.2, 0), (227.6, -183.2, 0), None),
    ('encoder_cubo76', 'encoder', 'cubo76', 76, 'Cubo de apriete del encoder', 'acero', (47.6, -183.2, 0), (167.6, -183.2, 0), None),
    ('encoder_transductor78', 'encoder', 'transductor78', 78, 'Encoder incremental', 'oscuro', (47.6, -183.2, 0), (-102.4, -183.2, 0), None),
]


def main(src, dir_salida, registro=None):
    raw = exc_glb.leer(src)
    t = giro_tensor()
    L800, p800 = lazo_800(t)
    Le, pe = lazo([((-PINON[0], PINON[1]), P_P28), ((-ENCODER[0], ENCODER[1]), P_P42)])
    print(f'giro del tensor {math.degrees(t):.2f}°  correa 800: {L800:.1f} mm  correa del encoder: {Le:.1f} mm')

    geo = {}
    for nodo, clave, sub, _pos, _nombre, _mat, _mon, _exp, giro in PIEZAS:
        e = entrada(raw, clave, sub)
        if giro == 'polea':
            fn = lambda V: girar_z(V, -90.0)
        elif giro == 'tensor':
            fn = lambda V, t=t: girar_tensor(V, t)
        else:
            fn = lambda V: V
        geo[nodo] = hornear(e, fn)
    geo['correa44'] = malla_correa(p800, L800, 4.0, 25.0, 34.0)
    geo['correa81'] = malla_correa(pe, Le, 3.0, 9.0, 53.5)

    prisma_glb.leer_geo = lambda _r, g=geo: g
    dst = pathlib.Path(dir_salida) / f'{SALIDA}.glb'
    prisma_glb.main(src, str(dst))
    exc_glb.rotular(dst, FUENTE)
    # rotular() deja `generator` del delantero: se corrige aquí
    import json, struct
    b = dst.read_bytes()
    lj = struct.unpack_from('<I', b, 12)[0]
    g = json.loads(b[20:20 + lj])
    g['asset']['generator'] = 'scripts/modelos3d/excavador-b142-trasera-a-glb.py'
    js = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    resto = b[20 + lj:]
    dst.write_bytes(struct.pack('<III', 0x46546C67, 2, 20 + len(js) + len(resto)) + struct.pack('<II', len(js), 0x4E4F534A) + js + resto)

    filas = filas_ts()
    print(f'\n{len(filas)} filas para el registro')
    if registro:
        spliciar(registro, filas)


def filas_ts():
    f = lambda v: '[' + ', '.join(f'{x:g}' for x in v) + ']'
    filas = [f"    {{ pos: {pos}, nombre: '{nombre}', nodo: '{nodo}', material: '{mat}', montado: {f(mon)}, explosionado: {f(exp)} }},"
             for nodo, _c, _s, pos, nombre, mat, mon, exp, _g in PIEZAS]
    filas += [f"    {{ pos: {pos}, nombre: '{nombre}', nodo: '{nodo}', material: 'oscuro', montado: [0, 0, 0], explosionado: {f(exp)} }},"
              for nodo, pos, nombre, exp in CORREAS]
    return filas


def spliciar(ruta, filas):
    """Reescribe el bloque `piezas` de CAJA_ACCIONAMIENTO_B142 en el registro (conserva los saltos de línea del archivo)."""
    import re
    txt = pathlib.Path(ruta).read_bytes().decode('utf-8')
    nl = '\r\n' if '\r\n' in txt else '\n'
    m = re.search(r'(export const CAJA_ACCIONAMIENTO_B142[\s\S]*?piezas: \[)[\s\S]*?(\r?\n  \],)', txt)
    if not m:
        raise SystemExit('no encuentro CAJA_ACCIONAMIENTO_B142.piezas en ' + str(ruta))
    txt = txt[:m.start()] + m.group(1) + nl + nl.join(filas) + m.group(2) + txt[m.end():]
    pathlib.Path(ruta).write_bytes(txt.encode('utf-8'))
    print('registro actualizado:', ruta)


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4):
        raise SystemExit(__doc__)
    main(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) == 4 else None)
