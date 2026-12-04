# Pusher Knuro 999 9001 — taller (04-12)

Lámina: manual KF 3.01 pág. 123 (16.1.7). Raster 2848×1374 (`lam/p123.png`, xref 554 del PDF), render en perspectiva con colores.

## Herramientas
- `mascaras.py` → `lam/masks.npz`: máscara de color por pieza (k0566 gris, f1045 rojo, g1016 amarillo, c1018 oscuro ×2, v1017 azul ×2, p9002 gris+naranja). Vista: `lam/etiquetas.png`.
- `gen_pusher.py`: geometría (manifold3d), marco X = b, Y = z, Z = a (+ hacia la placa). `python -I -X utf8 pusher-knuro/gen_pusher.py` → `out/knuro-pusher-geo.js` + `layout.json`.
- `comparar_px.py`: proyecta cada pieza (cámara en perspectiva: az, el, roll, s px/mm, tx, ty, distancia) y mide por pieza: dentro / sobra (tolerancia 1 mm ≈ s px) e IoU. Imagen `out/lado.png` (lámina gris, modelo contorno rojo).
  - `rejilla`: búsqueda gruesa de orientación (≈4 min). `ajustar N`: Nelder-Mead de cámara + desplazamiento en a de cada pieza (`out/camara.json`).
- Las siluetas se comparan rellenas (fill_holes): el detalle interior (ranuras de la guía, estrías) todavía NO se mide; falta una pasada de bordes (Canny) dentro de cada máscara.

## Estado
Ver la tabla de rondas abajo. Meta de Orel: ≥ 95 dentro, ≤ 5 sobra, POR PIEZA.

| Ronda | k0566 | f1045 | g1016 | c1018 | v1017 | p9002 |
|---|---|---|---|---|---|---|
| 0 (rejilla, sin ajustar) | 46,9/49,5 | 36,4/44,8 | 72,6/27,8 | 31,0/48,2 | 33,7/52,9 | 77,1/45,6 |
| 1 (cámara ajustada) | 70,0/24,4 | 62,9/3,2 | 82,8/14,6 | 33,8/40,5 | 26,8/58,2 | 77,6/43,1 |
| 2 (varillas y casquillos separados en b, no en z) | 83,0/11,7 | 65,7/6,5 | 87,8/7,9 | 52,2/8,4 | 58,6/11,8 | 75,7/38,7 |
| 3 (varilla Ø24, casquillo Ø40×60, placa 130×700, brida 210×300) | 84,9/10,2 | 69,8/7,2 | 87,0/7,1 | 89,3/17,8 | 75,6/20,0 | 92,5/41,3 |

(dentro % / sobra %; cámara en `out/camara.json`: az −0,071, el −1,093, roll 0,275, s 2,317 px/mm, dist 3651)

## Pendientes ronda 4 (leer `out/lado.png`)
- p9002: sobra 41 % → la placa es más angosta de lo que parece (ancho b ≈ 40-60, no 130) y el bloque naranja es una cuña (ver lámina), no un prisma.
- f1045: dentro 70 → la caja roja se extiende más a la izquierda/abajo que la placa (revisar proporción caja/placa y espesor de la caja en a).
- v1017: sobra 20 → ajustar largo (≈ 215) y punta roscada.
- c1018: sobra 18 → Ø algo menor (≈ 36).
- k0566: falta la tapa trasera (más larga) y el resalto de la tuerca.
- Después de las siluetas: segunda métrica de bordes (Canny) dentro de cada máscara para ranuras de la guía y estrías.
