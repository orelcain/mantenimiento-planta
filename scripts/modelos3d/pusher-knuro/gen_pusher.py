"""Pusher Knuro 999 9001 (manual KF 3.01, pág. 123, 16.1.7) — una malla por número de fabricante.

python -I -X utf8 pusher-knuro/gen_pusher.py  →  pusher-knuro/out/knuro-pusher-geo.js + layout.json

La lámina es un render raster en perspectiva (no una isométrica vectorial): no se puede medir con
medir.py/comparar.py. Cotas: cilindro Festo CRDSNU-32-100 (Ø32, carrera 100, vástago Ø12 M10x1,25);
el resto, proporciones de la imagen nativa (2848 px) con la escala del cilindro (~2,36 px/mm).
Marco en mm: X = b (de través), Y = z (altura), Z = a (eje del pusher, + hacia la placa de empuje).
Origen: cara +a de la brida (donde apoya la guía).
"""
import json, math, pathlib, sys
import manifold3d as mf

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'herramientas'))
from geo_util import to_arrays, feature_lines           # noqa: E402

mf.set_circular_segments(48)
Man, CS = mf.Manifold, mf.CrossSection
OUT = HERE / 'out'; OUT.mkdir(exist_ok=True)


def caja(x0, x1, y0, y1, z0, z1):
    return Man.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0])


def cil(r, h, eje='z', c=(0, 0, 0), seg=48):
    m = Man.cylinder(h, r, r, seg)
    if eje == 'y': m = m.rotate([-90, 0, 0])
    elif eje == 'x': m = m.rotate([0, 90, 0])
    return m.translate(list(c))


def rrect(w, h, r):
    """Rectángulo redondeado centrado (CrossSection)."""
    return CS.square([w - 2 * r, h - 2 * r], True).offset(r, mf.JoinType.Round, 2.0, 24)


def prisma_rr(w, h, r, prof, eje='z', c=(0, 0, 0)):
    """Rectángulo redondeado w×h extruido prof. eje 'z': w en X, h en Y. 'y': w en X, h en Z. 'x': w en Z, h en Y."""
    m = Man.extrude(rrect(w, h, r), prof)                          # en Z, 0..prof
    if eje == 'y': m = m.rotate([-90, 0, 0])                       # extrusión en Y; h → −Z
    elif eje == 'x': m = m.rotate([0, 90, 0])                      # extrusión en X; w → −Z
    return m.translate(list(c))


def hexa_z(s, h, c=(0, 0, 0)):
    r = s / math.sqrt(3)
    pts = [(r * math.cos(math.radians(30 + 60 * i)), r * math.sin(math.radians(30 + 60 * i))) for i in range(6)]
    return Man.extrude(CS([pts]), h).translate(list(c))


def revol_z(tramos, seg=48):
    """Sólido de revolución en Z: tramos (a0, a1, r0, r1)."""
    m = None
    for a0, a1, r0, r1 in tramos:
        c = Man.cylinder(a1 - a0, r0, r1, seg).translate([0, 0, a0])
        m = c if m is None else m + c
    return m


P, LAY = {}, []


def pon(nodo, pos, montado, explosionado, nombre):
    LAY.append({'nodo': nodo, 'pos': pos, 'nombre': nombre, 'montado': list(montado), 'explosionado': list(explosionado)})


# ---------- Pos. 1 · 999 0566 · Cilindro CRDSNU-32-100 (marco: cara del resalto roscado en a = 0, eje en Z) ----------
def cilindro():
    cuerpo = revol_z([
        (-236, -208, 20, 20),        # tapa trasera
        (-208, -48, 18, 18),         # camisa Ø36
        (-48, -22, 20, 20),          # tapa delantera
        (-22, -12, 23, 23),          # tuerca de fijación Ø46
        (-12, 0, 15, 15),            # resalto roscado M30x1,5
    ])
    # tapas con planos y agujero transversal (como en la lámina)
    for a0 in (-236, -48):
        cuerpo = cuerpo - (caja(-30, 30, 17, 30, a0 - 1, a0 + 27) + caja(-30, 30, -30, -17, a0 - 1, a0 + 27))
        cuerpo = cuerpo - cil(4.5, 60, 'x', (-30, 0, a0 + 13))
    # tuerca: dos ranuras de llave
    cuerpo = cuerpo - (caja(-4, 4, 20, 30, -22.5, -11.5) + caja(-4, 4, -30, -20, -22.5, -11.5))
    vastago = cil(6, 278, 'z', (0, 0, 0)) + cil(5, 18, 'z', (0, 0, 278))           # Ø12 + rosca M10
    tuerca = hexa_z(17, 8, (0, 0, 258)) - cil(5, 10, 'z', (0, 0, 257))
    return cuerpo + vastago + tuerca


# ---------- Pos. 2 · 999 1045 · Brida (placa + caja, cara +a en a = 0) ----------
def brida():
    placa = prisma_rr(210, 300, 6, 6, 'z', (0, 0, -6))
    caja_ = prisma_rr(170, 250, 8, 39, 'z', (0, 0, -45))
    m = placa + caja_
    m = m - prisma_rr(150, 210, 6, 2.5, 'z', (0, 0, -1.5))                        # rebaje de la guía en la cara +a
    for x, y in [(-88, -120), (88, -120), (-88, 120), (88, 120), (-88, -40), (88, -40), (-88, 40), (88, 40), (0, -127), (0, 127)]:
        m = m - cil(3.3, 10, 'z', (x, y, -8))                                       # agujeros de fijación
    m = m - cil(7, 60, 'z', (0, 0, -50))                                            # paso del vástago
    m = m - cil(15, 12, 'z', (0, 0, -46))                                           # alojamiento del resalto roscado
    for x in (-35, 35):
        m = m - cil(13, 60, 'z', (x, 0, -50))                                        # paso de las varillas
    for x, y in [(-50, -60), (50, -60), (-50, 60), (50, 60)]:
        m = m - caja(x - 6, x + 6, y - 4, y + 4, -1.5 - 8, -1.5)                    # ranuras de las orejas de la guía
    return m


# ---------- Pos. 3 · 999 1016 · Guía para empujador (jaula, a 0..170) ----------
GL, GW, GH = 170.0, 120.0, 130.0


def guia():
    m = caja(-GW / 2, GW / 2, -GH / 2, GH / 2, 0, GL)
    m = m - caja(-GW / 2 + 9, GW / 2 - 9, -GH / 2 + 9, GH / 2 - 9, -1, GL - 12)    # hueco, abierto hacia la brida
    # caras ±b: ranura larga + agujero cuadrado redondeado
    for x in (-GW / 2 - 1, GW / 2 - 10):
        for y in (-30, 30):
            m = m - prisma_rr(104, 34, 9, 12, 'x', (x, y, 64))
    # caras ±z
    for y in (-GH / 2 - 1, GH / 2 - 10):
        for x in (-28, 28):
            m = m - prisma_rr(34, 104, 9, 12, 'y', (x, y, 64))
    # ventanas cuadradas cerca del extremo +a (donde asoman los casquillos)
    for x in (-GW / 2 - 1, GW / 2 - 10):
        for y in (-30, 30):
            m = m - prisma_rr(30, 30, 7, 12, 'x', (x, y, 138))
    # placa extrema: alojamientos de casquillos y paso del vástago
    for x in (-35, 35):
        m = m - cil(20, 40, 'z', (x, 0, GL - 20))
    m = m - cil(7, 40, 'z', (0, 0, GL - 20))
    # orejas hacia la brida
    for x, y in [(-50, -60), (50, -60), (-50, 60), (50, 60)]:
        m = m + caja(x - 5.5, x + 5.5, y - 3.5, y + 3.5, -8, 0.5)
    return m


# ---------- Pos. 4 · 999 1018 · Casquillo (Ø30 × 40, collar Ø34, agujero Ø16) ----------
def casquillo():
    m = revol_z([(0, 56, 20, 20), (56, 60, 22, 22)])
    for a in range(4, 52, 4):
        m = m - (revol_z([(a, a + 1.5, 21, 21)]) - revol_z([(a, a + 1.5, 19.3, 19.3)]))   # estrías
    return m - cil(12, 64, 'z', (0, 0, -2))


# ---------- Pos. 5 · 999 1017 · Varilla deslizante (Ø16 × 230, cuello y rosca M10 en +a) ----------
def varilla():
    return revol_z([(0, 1.5, 10.5, 12), (1.5, 225, 12, 12), (225, 230, 12, 9), (230, 236, 8, 8), (236, 250, 6, 6)])


# ---------- Pos. 6 · 999 9002 · Placa de empuje (bloque + placa) ----------
def placa_empuje():
    bloque = prisma_rr(110, 200, 5, 40, 'z', (0, 0, 0))
    bloque = bloque - prisma_rr(80, 160, 4, 30, 'z', (0, 0, -1))                     # bolsillo (nervado en la lámina)
    for x in (-35, 35):
        bloque = bloque - cil(5, 50, 'z', (x, 0, -1))
    bloque = bloque - cil(5, 50, 'z', (0, 0, -1))
    placa = prisma_rr(130, 700, 4, 12, 'z', (0, 0, 40))
    return bloque + placa


P['k0566'] = cilindro()
P['f1045'] = brida()
P['g1016'] = guia()
P['c1018'] = casquillo()
P['v1017'] = varilla()
P['p9002'] = placa_empuje()

# Montado (supuesto: la lámina no acota el montaje) y explosionado a lo largo de a, en el orden de la lámina.
pon('k0566', 1, (0, 0, -33), (0, 0, -260), 'Cilindro CRDSNU-32-100')
pon('f1045', 2, (0, 0, 0), (0, 0, 0), 'Brida')
pon('g1016', 3, (0, 0, 0), (0, 0, 60), 'Guía para empujador')
for y in (-35, 35):
    pon('c1018', 4, (y, 0, GL - 56), (y, 0, GL + 110), 'Casquillo')
for y in (-35, 35):
    pon('v1017', 5, (y, 0, 15), (y, 0, 340), 'Varilla deslizante')
pon('p9002', 6, (0, 0, 245), (0, 0, 620), 'Placa de empuje')


def main():
    geo = {}
    for k, m in P.items():
        p, n, nt = to_arrays(m)
        geo[k] = {'p': p, 'n': n, 'e': feature_lines(m, flat_min=40.0, width_min=2.0)}
        print(f'{k:6s} {nt:6d} tri')
    (OUT / 'knuro-pusher-geo.js').write_text('export default ' + json.dumps(geo) + ';\n', encoding='utf8')
    (OUT / 'layout.json').write_text(json.dumps({'piezas': LAY}, ensure_ascii=False, indent=1), encoding='utf8')


if __name__ == '__main__':
    main()
