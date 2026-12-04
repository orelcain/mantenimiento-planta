# Repuestos 3D en serie — plan

Stock de modelos 3D tipo lámina, con explosionado, hechos desde el catálogo del fabricante y enlazados a la ficha del repuesto (nº de parte o SAP). Método: skill `repuesto-3d-desde-manual`. Inventario del 03-12-2026.

## Puerta de calidad (igual que el prisma)

1. **≥ 85 % de la tinta a ≤ 1 mm** en `comparar.py`, medido sobre las posiciones de cuerpo (las que dan la forma). Resortes, roscas, pernos y arandelas se revisan a ojo en la hoja lado a lado.
2. Hoja lado a lado enviada a Orel y **su OK visual**. Sin OK no pasa a la PWA.
3. PR por tanda de 3 a 5 piezas aprobadas, con capturas Playwright y bump de versión. Nunca a `main`.

Si una pieza no mejora en dos rondas, se vuelve a medir. Lámina sin isométrica limpia o sin números de parte: «descartada» con el motivo.

## Primeras 5 piezas (OK de Orel el 03-12) (todas BAADER 142, catálogo 499, lámina vectorial)

| # | Fig. | Pieza | Nº parte | SAP | Stock | Por qué | El 85 % se mide sobre |
|---|---|---|---|---|---|---|---|
| 1 | 65 | Dedo palpador | 1420606010 | 3300041295 | 14 | Mayor stock de la 142; pieza simple: sirve de canario para calibrar el taller | varilla doblada + casquillo |
| 2 | 57 | Punzón, premontado | 1420606150 | 3300115665 | 1 | Lleva el dedo palpador (reutiliza la #1); 14 de 16 posiciones con SAP | soporte (1), eje (2), cubo (3), palancas; resortes a ojo |
| 3 | 25 | Segmento dentado HTD B | 1420202020 | 3300054682 | 4 | Polea dentada con stock; forma de revolución, rápida | disco dentado + casquillo |
| 4 | 77 | Amortiguador de tracción de aspirador | 1420704000 | 3300098563 | 1 (mín. 1) | Con stock mínimo fijado; comparte pistón y cubo con las fig. 87 y 90 | cubo (1), pistón (2), cubo fijador (3), tornillo de cierre (12); resorte, vástagos y cabezas a ojo |
| 5 | 259 | Cojinete de brida | 1426501008 | 3300057805 | 6 | Stock 6; placa con casquillo con borde, rápida | placa + casquillo con borde |

Alternativas si Orel prefiere conjuntos más grandes: fig. 102 Cabeza aspirante (20 pos., 9 con SAP), fig. 56 Cojinete de cuchilla (33 pos., 13 con SAP), fig. 94 Expulsador limpieza posterior (55 pos.).

## Inventario

| Catálogo | Figuras | Posiciones | Posiciones con SAP | Lámina |
|---|---|---|---|---|
| BAADER 142 — 499 (2014) | 309 | 3.372 | 1.549 | Vectorial (5 figuras con raster) |
| BAADER 200 — 549 «n° parte y materiales» | 213 | 3.801 | 1.872 | **Escaneada** (imagen ~2.200 px por página) |
| GEA PowerPak 184 — mecánico | 361 | 3.854 | 130 | Vectorial, sin isométrica verificada |
| GEA PowerPak 184 — herramental | 72 | 522 | 16 | Vectorial |
| GEA PowerPak 108 (5550) — mecánico | 275 | 2.075 | 85 | Vectorial |

«Con SAP» cuenta también pernos y arandelas DIN que se repiten en muchas figuras; la prioridad usa solo las posiciones propias de la máquina.

### Validación de los lectores

- **142:** 1.323 de 1.324 posiciones coinciden con `posicionManual` de Firestore (99,9 %).
- **200:** 1.127 de 1.189 (95 %). Fallan las filas con varios números de parte o con un renglón corrido (p. ej. fig. 24-1). La página de lámina de las sub-figuras sin dibujo propio hereda la anterior (9-10 y 9-13 → p. 112): revisar al elegir.
- **GEA:** el lector pierde algunas filas cuando falta un campo (por eso aparecen clases RSPC vacías). Las clases RSPC (A consumible, B desgaste, C esencial, D repuesto, E herramental; leído de la p. 1 del catálogo) sirven de señal de desgaste.

## Riesgos y supuestos

- **Señal «se cambia seguido» casi nula:** 0 salidas registradas en bodega para la 142 y la 200 (los 674 movimientos son ajustes de inventario), 12 líneas de repuestos en la bitácora y 3 solicitudes. El orden usa SAP, stock y stock mínimo, no consumo. **Orel debe corregir el orden** si sabe qué piezas se cambian más.
- La solicitud entregada «AMORTIGUADOR 1421003000» quedó con el SAP 3300054757, que en el maestro es «GRIFO ESFERICO 34972519». El SAP del amortiguador es 3300098565. Se anota, no se corrige.
- **BAADER 200:** el método mide sobre el vector y este catálogo es escaneado. Antes de comprometer filas de la 200 hace falta una pieza canario que pruebe el método en raster.
- **GEA:** falta verificar la escala por hoja y si las vistas son isométricas verdaderas. También pide canario.
- Fuera de este plan: el carro de la 142 (fig. 149, 175, 148 y 160, y la 176 Rodillo, que cuelga del carro CFK) lo trabaja la sesión `carro-b142-3d`.
- No se crean repuestos en Firestore: los faltantes se listan en cada PR.

## Textos breves erróneos vistos (no se corrigen)

- 3300041295 «SOPORTE 1420606010»: es el dedo palpador.
- 3300074755 «PALANCA 1420400009»: es un eje.
- 3300064644 «PLACA 1426502002»: es un cojinete de brida.

## Tabla de piezas y conjuntos

Los scripts del inventario (lectores de los PDF y cruce de solo lectura con Firestore) viven fuera del repo, en la carpeta de notas de la sesión (`repuestos-3d-serie/`).

Una fila por figura con al menos una posición con SAP (o el conjunto con SAP). Orden: propuestas, luego máquina 142 → 200 → GEA y puntaje (posiciones propias con SAP ×2 + con stock ×2 + stock mínimo + solicitudes). «Equipos»: máximo de equipos enlazados entre sus posiciones. «Pág.»: página del PDF con la lámina.

Estados: pendiente · propuesta · en ronda · aprobada · en PWA · descartada.

| # | Máquina | Fig. | Conjunto | Nº parte | SAP conjunto | Stock conj. | Pos. | Pos. con SAP | Propias con stock | Equipos | Pág. | Estado | % | PR |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | BAADER 142 | 65 | Dedo palpador | 1420606010 | 3300041295 | 14 | 1 | 1 | 1 | 6 | 177 | aprobada (OK 3D de Orel 03-12) | 100 (cuerpo y 2 casquillos, eje) |  |
| 2 | BAADER 142 | 57 | Punzón, premontado | 1420606150 | 3300115665 | 1 | 16 | 14 | 5 | 7 | 162 | OK 03-12, cola #2 |  |  |
| 3 | BAADER 142 | 25 | Segmento dentado HTD B | 1420202020 | 3300054682 | 4 | 1 | 0 | 0 | 6 | 92 | OK 03-12, cola #3 |  |  |
| 4 | BAADER 142 | 77 | Amortiguador de tracción de aspirador | 1420704000 | 3300098563 | 1 | 16 | 11 | 1 | 7 | 204 | OK 03-12, cola #4 |  |  |
| 5 | BAADER 142 | 259 | Cojinete de brida | 1426501008 | 3300057805 | 6 | 1 | 1 | 1 | 6 | 747 | OK 03-12, cola #5 |  |  |
| 6 | BAADER 142 | 94 | Expulsador limpieza posterior | 1425703000 | 3300084343 | 0 | 55 | 43 | 14 | 7 | 246 | pendiente |  |  |
| 7 | BAADER 142 | 149 | Carro | 1421720000 | 3300115239 | 0 | 39 | 31 | 9 | 7 | 430 | otra sesión (carro-b142-3d) |  |  |
| 8 | BAADER 142 | 8 | Entrada | 1420102000 | — | — | 65 | 35 | 9 | 7 | 44 | pendiente |  |  |
| 9 | BAADER 142 | 112 | Conducción de agua | 1426800000 | — | — | 62 | 27 | 10 | 7 | 314 | pendiente |  |  |
| 10 | BAADER 142 | 70 | Articulación de aspiración | 1420711000 | — | — | 41 | 27 | 8 | 7 | 186 | pendiente |  |  |
| 11 | BAADER 142 | 20 | Eje motriz | 1420202000 | — | — | 73 | 51 | 9 | 7 | 80 | pendiente |  |  |
| 12 | BAADER 142 | 175 | Carro CFK | 1425214000 | — | — | 47 | 22 | 10 | 7 | 494 | otra sesión (carro-b142-3d) |  |  |
| 13 | BAADER 142 | 56 | Cojinete de cuchilla | 1420602000 | — | — | 33 | 32 | 9 | 7 | 158 | pendiente |  |  |
| 14 | BAADER 142 | 108 | Cubierta | 1426700000 | — | — | 64 | 33 | 6 | 7 | 292 | pendiente |  |  |
| 15 | BAADER 142 | 41 | Centraje | 1420400000 | — | — | 41 | 24 | 9 | 7 | 126 | pendiente |  |  |
| 16 | BAADER 142 | 12 | Medición de longitud | 1420103000 | — | — | 29 | 22 | 5 | 7 | 58 | pendiente |  |  |
| 17 | BAADER 142 | 115 | Conducción de agua | 1426805000 | — | — | 23 | 15 | 4 | 7 | 330 | pendiente |  |  |
| 18 | BAADER 142 | 126 | Instalación previa de aparatos/cables | 1427000422 | — | — | 13 | 10 | 7 | 6 | 366 | pendiente |  |  |
| 19 | BAADER 142 | 102 | Cabeza aspirante | 1425713000 | — | — | 20 | 16 | 6 | 7 | 276 | pendiente |  |  |
| 20 | BAADER 142 | 18 | Accionamiento | 1420200000 | — | — | 45 | 27 | 6 | 7 | 68 | pendiente |  |  |
| 21 | BAADER 142 | 54 | Cuchillo de ranurar | 1420600000 | 3300133357 | 0 | 30 | 21 | 5 | 7 | 150 | pendiente |  |  |
| 22 | BAADER 142 | 122 | Unidad controladora, completo | 1427015000 | — | — | 19 | 8 | 5 | 7 | 356 | pendiente |  |  |
| 23 | BAADER 142 | 50 | Centraje de cuchilla | 1420501000 | — | — | 36 | 25 | 6 | 7 | 142 | pendiente |  |  |
| 24 | BAADER 142 | 76 | Válvula de cierre | 1420713000 | 3300133356 | 0 | 30 | 11 | 4 | 7 | 200 | pendiente |  |  |
| 25 | BAADER 142 | 95 | Mando neumático | 1421300000 | — | — | 70 | 19 | 4 | 7 | 254 | pendiente |  |  |
| 26 | BAADER 142 | 199 | Cabeza aspirante | 1424001000 | — | — | 17 | 14 | 5 | 7 | 570 | pendiente |  |  |
| 27 | BAADER 142 | 78 | Accionamiento de aspirador | 1420705000 | — | — | 28 | 19 | 4 | 7 | 208 | pendiente |  |  |
| 28 | BAADER 142 | 172 | Accionamiento CFK | 1420252000 | — | — | 42 | 29 | 5 | 7 | 480 | pendiente |  |  |
| 29 | BAADER 142 | 274 | Caja de distribución, completo | 1427302000 | — | — | 20 | 10 | 1 | 7 | 778 | pendiente |  |  |
| 30 | BAADER 142 | 55 | Brazo oscilante | 1420601000 | — | — | 28 | 20 | 4 | 7 | 154 | pendiente |  |  |
| 31 | BAADER 142 | 91 | Accionamiento | 1421004000 | — | — | 27 | 17 | 5 | 7 | 240 | pendiente |  |  |
| 32 | BAADER 142 | 99 | Gatillo | 1420304000 | — | — | 30 | 24 | 5 | 7 | 268 | pendiente |  |  |
| 33 | BAADER 142 | 203 | Gatillo, pescado pequeño | 1420310000 | — | — | 30 | 24 | 5 | 7 | 580 | pendiente |  |  |
| 34 | BAADER 142 | 207 | Cabeza aspirante | 1424201000 | — | — | 17 | 14 | 4 | 7 | 596 | pendiente |  |  |
| 35 | BAADER 142 | 3 | Infraestructura | 1420100000 | — | — | 77 | 25 | 3 | 7 | 16 | pendiente |  |  |
| 36 | BAADER 142 | 180 | Conducción de agua CFK | 1426852000 | — | — | 24 | 7 | 1 | 7 | 510 | pendiente |  |  |
| 37 | BAADER 142 | 113 | Conducción de agua | 1426806000 | — | — | 14 | 8 | 0 | 7 | 324 | pendiente |  |  |
| 38 | BAADER 142 | 148 | Longitud parcial de cadena | 1421722000 | — | — | 10 | 5 | 3 | 7 | 428 | otra sesión (carro-b142-3d) |  |  |
| 39 | BAADER 142 | 272 | Conexión de vacio | 1426101000 | 3300133355 | 0 | 13 | 11 | 0 | 7 | 772 | pendiente |  |  |
| 40 | BAADER 142 | 90 | Amortiguador de tracción de rascador B | 1421003000 | 3300098565 | 0 | 16 | 12 | 2 | 7 | 236 | pendiente |  |  |
| 41 | BAADER 142 | 215 | Cabeza aspirante | 1424601000 | — | — | 16 | 11 | 3 | 7 | 620 | pendiente |  |  |
| 42 | BAADER 142 | 59 | Instalación previa de aparatos/cables | 1427400401 | — | — | 5 | 5 | 2 | 6 | 170 | pendiente |  |  |
| 43 | BAADER 142 | 160 | Longitud parcial de cadena, 875 mm | 1422701000 | — | — | 10 | 4 | 3 | 7 | 452 | otra sesión (carro-b142-3d) |  |  |
| 44 | BAADER 142 | 255 | Accionamiento de cinta | 1426531000 | — | — | 26 | 18 | 3 | 7 | 736 | pendiente |  |  |
| 45 | BAADER 142 | 87 | Amortiguador de presión | 1420903000 | 3300098564 | 0 | 14 | 11 | 2 | 7 | 226 | pendiente |  |  |
| 46 | BAADER 142 | 158 | Cadena transportadora 7 SK | 1424402000 | — | — | 24 | 8 | 2 | 7 | 446 | pendiente |  |  |
| 47 | BAADER 142 | 253 | Expulsor | 1426511000 | — | — | 27 | 21 | 1 | 7 | 730 | pendiente |  |  |
| 48 | BAADER 142 | 179 | Neumática CFK | 1425266000 | — | — | 15 | 5 | 2 | 7 | 506 | pendiente |  |  |
| 49 | BAADER 142 | 120 | Caja de distribución 2, completo | 1427022000 | — | — | 33 | 3 | 2 | 7 | 348 | pendiente |  |  |
| 50 | BAADER 142 | 306 | Limpieza de la tubería | 1420717000 | — | — | 44 | 13 | 0 | 7 | 862 | pendiente |  |  |
| 51 | BAADER 142 | 35 | Dispositivo de medición | 1420300000 | — | — | 13 | 11 | 2 | 7 | 114 | pendiente |  |  |
| 52 | BAADER 142 | 105 | Barra de tracción | 1420906000 | — | — | 5 | 4 | 2 | 7 | 286 | pendiente |  |  |
| 53 | BAADER 142 | 117 | Lubricación central | 1426900000 | — | — | 22 | 4 | 2 | 7 | 336 | pendiente |  |  |
| 54 | BAADER 142 | 187 | Suplemento piezas básicas CFK | 1425205000 | — | — | 23 | 7 | 2 | 7 | 530 | pendiente |  |  |
| 55 | BAADER 142 | 263 | Longitud parcial de cadena | 1426533004 | — | — | 5 | 4 | 2 | 6 | 754 | pendiente |  |  |
| 56 | BAADER 142 | 264 | Longitud parcial de cadena | 1426533005 | — | — | 5 | 4 | 2 | 6 | 756 | pendiente |  |  |
| 57 | BAADER 142 | 265 | Longitud parcial de cadena | 1426533006 | — | — | 5 | 4 | 2 | 6 | 758 | pendiente |  |  |
| 58 | BAADER 142 | 266 | Longitud parcial de cadena | 1426533007 | — | — | 5 | 4 | 2 | 6 | 760 | pendiente |  |  |
| 59 | BAADER 142 | 72 | Soporte | 1420702000 | — | — | 8 | 3 | 2 | 7 | 194 | pendiente |  |  |
| 60 | BAADER 142 | 119 | Caja de distribución 1, completo | 1427021000 | — | — | 43 | 3 | 1 | 7 | 342 | pendiente |  |  |
| 61 | BAADER 142 | 124 | Dispositivo de control compacto, premont | 1427007000 | — | — | 5 | 2 | 2 | 6 | 362 | pendiente |  |  |
| 62 | BAADER 142 | 146 | Suplemento cadena transportadora 5+1 SK CFK | 1420000129 | — | — | 3 | 2 | 2 | 6 | 424 | pendiente |  |  |
| 63 | BAADER 142 | 151 | Parte superior | 1422003042 | — | — | 11 | 6 | 2 | 7 | 438 | pendiente |  |  |
| 64 | BAADER 142 | 166 | Caja de distribución, completo | 1427602000 | — | — | 22 | 2 | 2 | 7 | 460 | pendiente |  |  |
| 65 | BAADER 142 | 177 | Brazo oscilante | 1425700180 | 3300133891 | 0 | 3 | 3 | 2 | 7 | 503 | pendiente |  |  |
| 66 | BAADER 142 | 61 | Eje | 1420601005 | 3300040054 | 0 | 2 | 2 | 2 | 7 | 173 | pendiente |  |  |
| 67 | BAADER 142 | 150 | Placa, abajo | 1422003001 | — | — | 2 | 2 | 1 | 6 | 436 | pendiente |  |  |
| 68 | BAADER 142 | 227 | Expulsión de pescado | 1426520001 | — | — | 35 | 11 | 0 | 7 | 660 | pendiente |  |  |
| 69 | BAADER 142 | 242 | Base con motor | 1421765004 | — | — | 24 | 9 | 2 | 7 | 702 | pendiente |  |  |
| 70 | BAADER 142 | 271 | Bomba de vacío, premontado | 1426100101 | — | — | 30 | 16 | 0 | 7 | 768 | pendiente |  |  |
| 71 | BAADER 142 | 298 | Conexión de vacio | 1426102000 | — | — | 10 | 7 | 0 | 7 | 840 | pendiente |  |  |
| 72 | BAADER 142 | 58 | Accionamiento de palanca basculante | 1420604000 | — | — | 13 | 7 | 1 | 7 | 166 | pendiente |  |  |
| 73 | BAADER 142 | 69 | Grupo de aspiración | 1420700000 | — | — | 21 | 10 | 1 | 7 | 182 | pendiente |  |  |
| 74 | BAADER 142 | 171 | Suplemento piezas CFK | 1425201000 | — | — | 35 | 8 | 1 | 7 | 474 | pendiente |  |  |
| 75 | BAADER 142 | 2 | Contenido | 1420000000 | — | — | 58 | 3 | 0 | 6 | 8 | pendiente |  |  |
| 76 | BAADER 142 | 19 | Inversión | 1420201000 | 3300120614 | 0 | 17 | 12 | 1 | 7 | 76 | pendiente |  |  |
| 77 | BAADER 142 | 36 | Cojinete, gatillo | 1420303000 | — | — | 19 | 7 | 1 | 7 | 118 | pendiente |  |  |
| 78 | BAADER 142 | 39 | Instalación previa de aparatos/cables | 1427000404 | — | — | 2 | 2 | 1 | 6 | 123 | pendiente |  |  |
| 79 | BAADER 142 | 82 | Brazo oscilante A, completo | 1420911000 | — | — | 3 | 2 | 1 | 7 | 218 | pendiente |  |  |
| 80 | BAADER 142 | 88 | Raspador B | 1421000000 | — | — | 17 | 11 | 1 | 7 | 230 | pendiente |  |  |
| 81 | BAADER 142 | 89 | Brazo oscilante B, completo | 1421011000 | — | — | 3 | 2 | 1 | 7 | 234 | pendiente |  |  |
| 82 | BAADER 142 | 116 | Tubo rociador, completo | 1422003076 | — | — | 12 | 7 | 0 | 7 | 334 | pendiente |  |  |
| 83 | BAADER 142 | 123 | Dispositivo de control compacto, complet | 1427006000 | — | — | 6 | 2 | 1 | 6 | 360 | pendiente |  |  |
| 84 | BAADER 142 | 153 | Corredera, completo | 1422003104 | — | — | 2 | 2 | 1 | 6 | 441 | pendiente |  |  |
| 85 | BAADER 142 | 184 | Instalación previa de aparatos/cables | 1427600400 | — | — | 6 | 3 | 0 | 6 | 524 | pendiente |  |  |
| 86 | BAADER 142 | 189 | Canalización CFK | 1425211000 | — | — | 6 | 2 | 1 | 7 | 540 | pendiente |  |  |
| 87 | BAADER 142 | 307 | Distribuidor | 1420717010 | — | — | 18 | 6 | 1 | 7 | 868 | pendiente |  |  |
| 88 | BAADER 142 | 309 | PCS de la máquina 270 | 1427017177 | — | — | 3 | 2 | 1 | 6 | 874 | pendiente |  |  |
| 89 | BAADER 142 | 9 | Cojinete | 1420102005 | 3300084235 | 1 | 1 | 1 | 1 | 6 | 54 | pendiente |  |  |
| 90 | BAADER 142 | 10 | Brida | 1420102039 | 3300084236 | 0 | 1 | 1 | 1 | 6 | 55 | pendiente |  |  |
| 91 | BAADER 142 | 28 | Cojinete, premontado | 1420210000 | — | — | 6 | 4 | 1 | 6 | 102 | pendiente |  |  |
| 92 | BAADER 142 | 34 | Instalación previa de aparatos/cables | 1427400402 | 3300115664 | 0 | 1 | 1 | 1 | 6 | 112 | pendiente |  |  |
| 93 | BAADER 142 | 37 | Brida | 1420501021 | — | — | 2 | 1 | 1 | 6 | 121 | pendiente |  |  |
| 94 | BAADER 142 | 42 | Cojinete | 1420400021 | — | — | 1 | 1 | 1 | 6 | 132 | pendiente |  |  |
| 95 | BAADER 142 | 49 | Centraje de cuchilla | 1420500000 | — | — | 8 | 6 | 1 | 7 | 140 | pendiente |  |  |
| 96 | BAADER 142 | 62 | Cojinete de brida | 1420601010 | — | — | 2 | 1 | 1 | 6 | 174 | pendiente |  |  |
| 97 | BAADER 142 | 64 | Palanca | 1420602020 | 3300074764 | 0 | 1 | 1 | 1 | 6 | 176 | pendiente |  |  |
| 98 | BAADER 142 | 67 | Cojinete de brida | 1420604008 | — | — | 2 | 1 | 1 | 6 | 179 | pendiente |  |  |
| 99 | BAADER 142 | 73 | Cojinete de brida | 1420702001 | — | — | 1 | 1 | 1 | 6 | 196 | pendiente |  |  |
| 100 | BAADER 142 | 79 | Cojinete de brida | 1420705001 | — | — | 2 | 1 | 1 | 6 | 212 | pendiente |  |  |
| 101 | BAADER 142 | 83 | Soporte | 1420902000 | — | — | 9 | 3 | 1 | 7 | 220 | pendiente |  |  |
| 102 | BAADER 142 | 92 | Cojinete de brida | 1421004001 | — | — | 2 | 1 | 1 | 6 | 244 | pendiente |  |  |
| 103 | BAADER 142 | 103 | Rascador | 1424106000 | — | — | 15 | 9 | 0 | 7 | 280 | pendiente |  |  |
| 104 | BAADER 142 | 107 | Barra de tracción | 1421006000 | — | — | 3 | 2 | 1 | 7 | 290 | pendiente |  |  |
| 105 | BAADER 142 | 136 | Cuchilla | 1428200000 | — | — | 1 | 1 | 1 | 6 | 394 | pendiente |  |  |
| 106 | BAADER 142 | 142 | Rascador | 1424112100 | — | — | 15 | 9 | 0 | 7 | 412 | pendiente |  |  |
| 107 | BAADER 142 | 152 | Placa, superior | 1422003010 | — | — | 1 | 1 | 1 | 6 | 440 | pendiente |  |  |
| 108 | BAADER 142 | 181 | Lubrificación central CFK | 1425269000 | — | — | 18 | 3 | 1 | 7 | 514 | pendiente |  |  |
| 109 | BAADER 142 | 216 | Rascador | 1424612000 | — | — | 15 | 9 | 0 | 7 | 624 | pendiente |  |  |
| 110 | BAADER 142 | 247 | Rodaja de cierre | 1426504080 | — | — | 4 | 3 | 0 | 7 | 716 | pendiente |  |  |
| 111 | BAADER 142 | 252 | Cojinete de brida | 1426502002 | 3300064644 | 0 | 1 | 1 | 1 | 6 | 728 | pendiente |  |  |
| 112 | BAADER 142 | 254 | Cojinete | 1426506007 | 3300084432 | 0 | 1 | 1 | 1 | 6 | 734 | pendiente |  |  |
| 113 | BAADER 142 | 27 | Placa de motores pasa a paso | 1420204000 | — | — | 42 | 34 | 0 | 7 | 96 | pendiente |  |  |
| 114 | BAADER 142 | 30 | Instalación previa de aparatos/cables | 1427000402 | — | — | 2 | 2 | 0 | 6 | 105 | pendiente |  |  |
| 115 | BAADER 142 | 32 | Instalación previa de aparatos/cables | 1427000403 | — | — | 2 | 2 | 0 | 6 | 109 | pendiente |  |  |
| 116 | BAADER 142 | 33 | Motor de coriente trifásica, premontado | 1420206000 | — | — | 8 | 4 | 1 | 7 | 110 | pendiente |  |  |
| 117 | BAADER 142 | 40 | Codificador de ángulo | 1420302000 | 3300133358 | 0 | 8 | 3 | 1 | 7 | 124 | pendiente |  |  |
| 118 | BAADER 142 | 60 | Casquillo de cojinete | 1420601007 | 3300057802 | 0 | 1 | 1 | 1 | 6 | 172 | pendiente |  |  |
| 119 | BAADER 142 | 63 | Eje de cuchilla | 1420602006 | 3300035311 | 1 | 1 | 1 | 1 | 6 | 175 | pendiente |  |  |
| 120 | BAADER 142 | 74 | Casquillo | 1420702022 | 3300140922 | 1 | 1 | 1 | 1 | 6 | 197 | pendiente |  |  |
| 121 | BAADER 142 | 81 | Raspador A | 1420900000 | — | — | 14 | 9 | 0 | 7 | 214 | pendiente |  |  |
| 122 | BAADER 142 | 100 | Placa de cojinete | 1420301012 | 3300081201 | 0 | 1 | 1 | 1 | 6 | 272 | pendiente |  |  |
| 123 | BAADER 142 | 104 | Caja, completo | 1420901049 | 3300115238 | 0 | 1 | 1 | 1 | 6 | 284 | pendiente |  |  |
| 124 | BAADER 142 | 109 | Cubierta | 1426701000 | 3300084390 | 0 | 7 | 5 | 1 | 7 | 308 | pendiente |  |  |
| 125 | BAADER 142 | 110 | Cubierta | 1426703000 | 3300084386 | 0 | 7 | 5 | 1 | 7 | 310 | pendiente |  |  |
| 126 | BAADER 142 | 111 | Cubierta | 1426752001 | — | — | 10 | 6 | 1 | 7 | 312 | pendiente |  |  |
| 127 | BAADER 142 | 118 | Equipo eléctrico | 1427000000 | — | — | 9 | 1 | 1 | 6 | 340 | pendiente |  |  |
| 128 | BAADER 142 | 121 | Caja de transformador, completo | 1427004000 | — | — | 13 | 1 | 1 | 7 | 352 | pendiente |  |  |
| 129 | BAADER 142 | 125 | Dispositivo de control compacto | 1420208000 | 3300087784 | 0 | 7 | 2 | 1 | 7 | 364 | pendiente |  |  |
| 130 | BAADER 142 | 129 | Equipo eléctrico, Optimización 1 | 1427400000 | 3300101542 | 2 | 2 | 2 | 0 | 6 | 376 | pendiente |  |  |
| 131 | BAADER 142 | 133 | Piezas adicionales, 575V/60Hz | 1427000232 | — | — | 7 | 2 | 0 | 7 | 384 | pendiente |  |  |
| 132 | BAADER 142 | 137 | Accesorios | 1428900000 | — | — | 22 | 6 | 0 | 7 | 396 | pendiente |  |  |
| 133 | BAADER 142 | 183 | Caja de distribución, completo | 1427601000 | — | — | 19 | 1 | 1 | 6 | 520 | pendiente |  |  |
| 134 | BAADER 142 | 191 | Rascador de aspiración | 1425707050 | — | — | 21 | 4 | 1 | 7 | 548 | pendiente |  |  |
| 135 | BAADER 142 | 240 | Cinta de control 3,5m | 1426535000 | — | — | 16 | 4 | 0 | 7 | 694 | pendiente |  |  |
| 136 | BAADER 142 | 251 | Inversión de cinta | 1426502000 | — | — | 13 | 10 | 1 | 7 | 724 | pendiente |  |  |
| 137 | BAADER 142 | 256 | Rejilla protectora de introducción | 1421765003 | — | — | 11 | 4 | 1 | 7 | 742 | pendiente |  |  |
| 138 | BAADER 142 | 284 | 284 | 1427000242 | — | — | 1 | 1 | 1 | 6 | 808 | pendiente |  |  |
| 139 | BAADER 142 | 97 | Instalación previa de aparatos/cables | 1427000407 | — | — | 1 | 1 | 0 | 6 | 265 | pendiente |  |  |
| 140 | BAADER 142 | 194 | Cubierta sin cinta de control CFK | 1420000166 | — | — | 17 | 9 | 0 | 7 | 556 | pendiente |  |  |
| 141 | BAADER 142 | 222 | Chapaleta, completo | 1425667016 | — | — | 16 | 10 | 0 | 7 | 644 | pendiente |  |  |
| 142 | BAADER 142 | 226 | Piezas adicionales | 1425902000 | — | — | 34 | 17 | 0 | 7 | 654 | pendiente |  |  |
| 143 | BAADER 142 | 11 | Tubo de agua, completo | 1420102090 | — | — | 7 | 1 | 0 | 6 | 56 | pendiente |  |  |
| 144 | BAADER 142 | 26 | Refrigeración del motor | 1420202035 | — | — | 8 | 4 | 0 | 7 | 94 | pendiente |  |  |
| 145 | BAADER 142 | 31 | Placa de motores pasa a paso | 1420205000 | — | — | 25 | 19 | 0 | 7 | 106 | pendiente |  |  |
| 146 | BAADER 142 | 51 | Cojinete | 1420501001 | — | — | 1 | 1 | 0 | 7 | 146 | pendiente |  |  |
| 147 | BAADER 142 | 52 | Placa | 1420501012 | — | — | 1 | 1 | 0 | 7 | 147 | pendiente |  |  |
| 148 | BAADER 142 | 71 | Entrada, completo | 1420701030 | 3300119230 | 0 | 1 | 1 | 0 | 6 | 192 | pendiente |  |  |
| 149 | BAADER 142 | 75 | Brida, completo | 1420702039 | — | — | 3 | 2 | 0 | 6 | 198 | pendiente |  |  |
| 150 | BAADER 142 | 86 | Brida, completo | 1420902017 | — | — | 3 | 2 | 0 | 6 | 224 | pendiente |  |  |
| 151 | BAADER 142 | 98 | Grupo de manteniemiento, completo | 34974101 | 3300074773, 3300132183 | 0 | 5 | 1 | 0 | 6 | 266 | pendiente |  |  |
| 152 | BAADER 142 | 106 | Rascador | 1424102137 | — | — | 11 | 7 | 0 | 7 | 288 | pendiente |  |  |
| 153 | BAADER 142 | 114 | Tubo rociador, premontado | 1426818000 | — | — | 5 | 1 | 0 | 7 | 328 | pendiente |  |  |
| 154 | BAADER 142 | 144 | Adaptador | 1422003075 | — | — | 5 | 2 | 0 | 7 | 420 | pendiente |  |  |
| 155 | BAADER 142 | 154 | Leva, izquierda | 1420100086 | 3300120623 | 1 | 2 | 2 | 0 | 7 | 442 | pendiente |  |  |
| 156 | BAADER 142 | 156 | Leva, derecha | 1420100088 | 3300120624 | 1 | 2 | 2 | 0 | 7 | 444 | pendiente |  |  |
| 157 | BAADER 142 | 167 | Suplemento caja de distribución | 1427600101 | — | — | 3 | 1 | 0 | 6 | 464 | pendiente |  |  |
| 158 | BAADER 142 | 173 | Cojinete | 1425701000 | — | — | 13 | 6 | 0 | 7 | 488 | pendiente |  |  |
| 159 | BAADER 142 | 185 | Suplemento caja de distribución | 1427600100 | — | — | 3 | 1 | 0 | 6 | 526 | pendiente |  |  |
| 160 | BAADER 142 | 193 | Rascador de aspiración | 1424102138 | — | — | 11 | 7 | 0 | 7 | 554 | pendiente |  |  |
| 161 | BAADER 142 | 204 | Rascador | 1424013100 | — | — | 11 | 7 | 0 | 7 | 584 | pendiente |  |  |
| 162 | BAADER 142 | 206 | Suplemento pescado grande, HK | 1420000242 | — | — | 18 | 3 | 0 | 7 | 588 | pendiente |  |  |
| 163 | BAADER 142 | 208 | Rascador | 1424212000 | — | — | 15 | 8 | 0 | 7 | 600 | pendiente |  |  |
| 164 | BAADER 142 | 209 | Rascador | 1424213100 | — | — | 11 | 7 | 0 | 7 | 604 | pendiente |  |  |
| 165 | BAADER 142 | 211 | Rascador B pescado descabezado | 1424513100 | — | — | 11 | 7 | 0 | 7 | 608 | pendiente |  |  |
| 166 | BAADER 142 | 217 | Rascador | 1424613100 | — | — | 11 | 7 | 0 | 7 | 628 | pendiente |  |  |
| 167 | BAADER 142 | 223 | Tubo de agua, completo | 1426520042 | — | — | 5 | 1 | 0 | 6 | 648 | pendiente |  |  |
| 168 | BAADER 142 | 234 | Cinta de control HK, 2m | 1426521000 | — | — | 17 | 4 | 0 | 7 | 676 | pendiente |  |  |
| 169 | BAADER 142 | 237 | Cinta de control 3m | 1426530000 | — | — | 16 | 3 | 0 | 7 | 684 | pendiente |  |  |
| 170 | BAADER 142 | 267 | Accesorios cinta de control | 1426589000 | — | — | 3 | 2 | 0 | 6 | 762 | pendiente |  |  |
| 171 | BAADER 142 | 280 | Ciclón | 1425100000 | — | — | 5 | 2 | 0 | 6 | 802 | pendiente |  |  |
| 172 | BAADER 142 | 293 | Suplemento ciclón fijación a la pared | 1420000212 | — | — | 17 | 5 | 0 | 7 | 822 | pendiente |  |  |
| 173 | BAADER 142 | 295 | Suplemento ciclón versión de pie | 1420000213 | — | — | 17 | 5 | 0 | 7 | 828 | pendiente |  |  |
| 174 | BAADER 142 | 297 | Bomba de vacío | 1420000200 | — | — | 27 | 10 | 0 | 7 | 836 | pendiente |  |  |
| 175 | BAADER 142 | 302 | Sistema de vacío aspiración de mano | 1420000521 | — | — | 23 | 6 | 0 | 7 | 850 | pendiente |  |  |
| 176 | BAADER 142 | 305 | Complemento limpieza de la tubería | 1420000177 | — | — | 5 | 1 | 0 | 6 | 860 | pendiente |  |  |
| 177 | BAADER 142 | 308 | PCS piezas iguales | 1427016000 | — | — | 11 | 1 | 0 | 6 | 872 | pendiente |  |  |
| 178 | BAADER 142 | 4 | Bastidor | 1420101000 | — | — | 46 | 9 | 0 | 7 | 30 | pendiente |  |  |
| 179 | BAADER 142 | 14 | Leva completo, izquierda | 1420100105 | 3300115340 | 0 | 2 | 1 | 0 | 7 | 63 | pendiente |  |  |
| 180 | BAADER 142 | 16 | Leva completo, derecha | 1420100108 | 3300115341 | 1 | 2 | 1 | 0 | 7 | 65 | pendiente |  |  |
| 181 | BAADER 142 | 21 | Eje | 1420202001 | 3300054689 | 0 | 2 | 0 | 0 | 7 | 88 | pendiente |  |  |
| 182 | BAADER 142 | 22 | Eje | 1420202011 | 3300054664 | 1 | 2 | 0 | 0 | 6 | 89 | pendiente |  |  |
| 183 | BAADER 142 | 23 | Cubo fijador, completo | 1761304008 | 3300058564 | 0 | 1 | 1 | 0 | 6 | 90 | pendiente |  |  |
| 184 | BAADER 142 | 24 | Eje | 1420202019 | 3300054683 | 1 | 1 | 0 | 0 | 6 | 91 | pendiente |  |  |
| 185 | BAADER 142 | 29 | Eje | 1420210001 | 3300058568 | 4 | 2 | 0 | 0 | 7 | 104 | pendiente |  |  |
| 186 | BAADER 142 | 43 | Palanca, soldado | 1420400013 | 3300074729 | 1 | 1 | 0 | 0 | 6 | 133 | pendiente |  |  |
| 187 | BAADER 142 | 44 | Palanca, soldado | 1420400015 | 3300074734 | 1 | 1 | 0 | 0 | 6 | 134 | pendiente |  |  |
| 188 | BAADER 142 | 45 | Palanca, soldado | 1420400014 | 3300074733 | 1 | 1 | 0 | 0 | 6 | 135 | pendiente |  |  |
| 189 | BAADER 142 | 46 | Eje | 1420400016 | 3300074753 | 1 | 1 | 0 | 0 | 6 | 136 | pendiente |  |  |
| 190 | BAADER 142 | 47 | Eje | 1420400009 | 3300074755 | 1 | 1 | 0 | 0 | 6 | 137 | pendiente |  |  |
| 191 | BAADER 142 | 48 | Eje | 1420400018 | 3300074754 | 1 | 1 | 0 | 0 | 6 | 138 | pendiente |  |  |
| 192 | BAADER 142 | 66 | Tobera | 1420602026 | 3300075071 | 0 | 1 | 0 | 0 | 6 | 178 | pendiente |  |  |
| 193 | BAADER 142 | 68 | Palanca | 1420604010 | 3300074769, 3300106471 | 2 | 1 | 0 | 0 | 6 | 180 | pendiente |  |  |
| 194 | BAADER 142 | 80 | Palanca | 1420705005 | 3300058573 | 0 | 1 | 0 | 0 | 6 | 213 | pendiente |  |  |
| 195 | BAADER 142 | 84 | Cojinete | 1420902001 | 3300035306 | 3 | 1 | 1 | 0 | 6 | 222 | pendiente |  |  |
| 196 | BAADER 142 | 85 | Casquillo | 1420902002 | 3300057834 | 3 | 1 | 0 | 0 | 7 | 223 | pendiente |  |  |
| 197 | BAADER 142 | 93 | Palanca | 1421004005 | 3300058574 | 5 | 1 | 0 | 0 | 6 | 245 | pendiente |  |  |
| 198 | BAADER 142 | 139 | Prisma, montado | 1422001021 | — | — | 6 | 1 | 0 | 7 | 406 | en PWA | 83-86 % | #1519 |
| 199 | BAADER 142 | 140 | Prisma, montado | 1422001022 | — | — | 6 | 1 | 0 | 7 | 408 | en PWA | 83-86 % | #1519 |
| 200 | BAADER 142 | 141 | Prisma, montado | 1422001024 | — | — | 6 | 1 | 0 | 7 | 410 | en PWA | 83-86 % | #1519 |
| 201 | BAADER 142 | 143 | Dispositivo de ajuste | 1428905000 | — | — | 19 | 8 | 0 | 7 | 416 | pendiente |  |  |
| 202 | BAADER 142 | 145 | Plataforma de trabajo | 95721612 | — | — | 7 | 2 | 0 | 7 | 422 | pendiente |  |  |
| 203 | BAADER 142 | 155 | Leva, izquierda | 1420100093 | 3300115240 | 0 | 1 | 1 | 0 | 6 | 443 | pendiente |  |  |
| 204 | BAADER 142 | 157 | Leva, derecha | 1420100098 | 3300115241 | 0 | 1 | 1 | 0 | 6 | 445 | pendiente |  |  |
| 205 | BAADER 142 | 161 | Leva, derecha | 1420127001 | — | — | 2 | 1 | 0 | 7 | 454 | pendiente |  |  |
| 206 | BAADER 142 | 162 | Leva, derecha | 1420127002 | — | — | 1 | 1 | 0 | 6 | 455 | pendiente |  |  |
| 207 | BAADER 142 | 163 | Leva, izquierda | 1420127004 | — | — | 2 | 1 | 0 | 7 | 456 | pendiente |  |  |
| 208 | BAADER 142 | 164 | Leva, izquierda | 1420127005 | — | — | 1 | 1 | 0 | 6 | 457 | pendiente |  |  |
| 209 | BAADER 142 | 168 | Suplemento deposito de reserva | 1420000115 | — | — | 4 | 3 | 0 | 7 | 466 | pendiente |  |  |
| 210 | BAADER 142 | 169 | Artesa de almacenamiento | 1426401000 | — | — | 23 | 10 | 0 | 7 | 468 | pendiente |  |  |
| 211 | BAADER 142 | 176 | Rodillo | 1425700004 | 3300111950 | 12 | 1 | 0 | 0 | 6 | 502 | pendiente |  |  |
| 212 | BAADER 142 | 178 | Cojinete | 1425702000 | — | — | 11 | 4 | 0 | 7 | 504 | pendiente |  |  |
| 213 | BAADER 142 | 186 | Tensor de correa | 1425709000 | — | — | 9 | 1 | 0 | 7 | 528 | pendiente |  |  |
| 214 | BAADER 142 | 190 | Herramientas CFK | 1425213000 | — | — | 13 | 3 | 0 | 7 | 542 | pendiente |  |  |
| 215 | BAADER 142 | 195 | Chapaleta, premontado | 1426767002 | — | — | 10 | 6 | 0 | 7 | 560 | pendiente |  |  |
| 216 | BAADER 142 | 200 | Hoja delantera | 1424101002 | 3300011881, 3300106177 | 5 | 3 | 0 | 0 | 6 | 574 | pendiente |  |  |
| 217 | BAADER 142 | 201 | Prisma, premontado | 1422001067 | — | — | 6 | 1 | 0 | 7 | 576 | pendiente |  |  |
| 218 | BAADER 142 | 202 | Prisma, premontado | 1422001068 | — | — | 6 | 1 | 0 | 7 | 578 | pendiente |  |  |
| 219 | BAADER 142 | 214 | Suplemento Coho, 7SK | 1420000276 | — | — | 8 | 3 | 0 | 7 | 616 | pendiente |  |  |
| 220 | BAADER 142 | 219 | Piezas adicionales | 1424302000 | — | — | 17 | 10 | 0 | 7 | 632 | pendiente |  |  |
| 221 | BAADER 142 | 221 | Piezas adicionales | 1425802000 | — | — | 24 | 11 | 0 | 7 | 638 | pendiente |  |  |
| 222 | BAADER 142 | 230 | Extensión de la base 250-500 | 1426501059 | — | — | 10 | 2 | 0 | 7 | 668 | pendiente |  |  |
| 223 | BAADER 142 | 231 | Extensión de la base 500-750 | 1426501060 | — | — | 10 | 2 | 0 | 7 | 670 | pendiente |  |  |
| 224 | BAADER 142 | 232 | Extensión de la base 0-250mm | 1426501062 | — | — | 10 | 3 | 0 | 7 | 672 | pendiente |  |  |
| 225 | BAADER 142 | 235 | Parte central HK, 2m | 1426522000 | — | — | 10 | 5 | 0 | 7 | 680 | pendiente |  |  |
| 226 | BAADER 142 | 238 | Parte central | 1426534000 | — | — | 10 | 5 | 0 | 7 | 688 | pendiente |  |  |
| 227 | BAADER 142 | 241 | Parte central | 1426536000 | — | — | 18 | 6 | 0 | 7 | 698 | pendiente |  |  |
| 228 | BAADER 142 | 243 | Tubo de cable | 1426504027 | — | — | 4 | 1 | 0 | 7 | 706 | pendiente |  |  |
| 229 | BAADER 142 | 244 | Articulacion, estándar | 1421765100 | — | — | 5 | 2 | 0 | 7 | 708 | pendiente |  |  |
| 230 | BAADER 142 | 245 | Articulacion | 1421765001 | — | — | 16 | 6 | 0 | 7 | 710 | pendiente |  |  |
| 231 | BAADER 142 | 249 | Cubierta | 1421765002 | — | — | 8 | 3 | 0 | 7 | 720 | pendiente |  |  |
| 232 | BAADER 142 | 257 | Rejilla protectora de introducción | 1426501053 | — | — | 10 | 2 | 0 | 7 | 744 | pendiente |  |  |
| 233 | BAADER 142 | 258 | Eje | 1426501001 | 3300057804 | 2 | 2 | 0 | 0 | 6 | 746 | pendiente |  |  |
| 234 | BAADER 142 | 262 | Cadena 3,5m | 1426537000 | 3300115713 | 0 | 3 | 0 | 0 | 6 | 752 | pendiente |  |  |
| 235 | BAADER 142 | 270 | Bomba de vacío | 1420000101 | 3300083785 | 0 | 1 | 0 | 0 | 6 | 766 | pendiente |  |  |
| 236 | BAADER 142 | 279 | Suplemento ciclón fijación a la pared | 1420000103 | — | — | 8 | 3 | 0 | 7 | 800 | pendiente |  |  |
| 237 | BAADER 142 | 283 | Piezas adicionales sonda de nivel | 1420000118 | 3300128967 | 0 | 1 | 0 | 0 | 0 | 807 | pendiente |  |  |
| 238 | BAADER 142 | 286 | Suplemento ciclón versión de pie | 1420000108 | — | — | 8 | 2 | 0 | 7 | 810 | pendiente |  |  |
| 239 | BAADER 142 | 287 | Piezas adicionales, soporte | 1420000104 | — | — | 10 | 2 | 0 | 7 | 812 | pendiente |  |  |
| 240 | BAADER 142 | 296 | Sistema de vacío aspiración de mano | 1420000520 | — | — | 23 | 5 | 0 | 7 | 832 | pendiente |  |  |
| 241 | BAADER 142 | 303 | Bomba de vacío | 1420000220 | 3300133354 | 0 | 2 | 0 | 0 | 6 | 854 | pendiente |  |  |
| 242 | BAADER 200 | 108-1-2 | Cuchillas separadora sin extensión | 2004139000 | — | — | 73 | 47 | 9 | 7 | 526 | pendiente (ráster) |  |  |
| 243 | BAADER 200 | 9-1-2 | Mando de herramientas | 2004008000 | — | — | 55 | 41 | 8 | 7 | 96 | pendiente (ráster) |  |  |
| 244 | BAADER 200 | 5-1 | Cuchilla de vientre | — | — | — | 59 | 41 | 9 | 7 | 56 | pendiente (ráster) |  |  |
| 245 | BAADER 200 | 5-2 | Cuchilla de vientre, derecha | — | — | — | 66 | 41 | 7 | 7 | 60 | pendiente (ráster) |  |  |
| 246 | BAADER 200 | 108-1-1 | Cuchillas separadora sin extensión | 2004139000 | — | — | 78 | 51 | 8 | 7 | 526 | pendiente (ráster) |  |  |
| 247 | BAADER 200 | 34-1-1 | Conducción de agua | 2006800000 | — | — | 27 | 18 | 5 | 7 | 228 | pendiente (ráster) |  |  |
| 248 | BAADER 200 | 103-11-1 | Dispositivo raspador 0°, izquierda | 2004401000 | — | — | 58 | 35 | 7 | 7 | 454 | pendiente (ráster) |  |  |
| 249 | BAADER 200 | 103-12-1 | Dispositivo raspador 0°, derecha | 2004402000 | — | — | 57 | 36 | 7 | 7 | 464 | pendiente (ráster) |  |  |
| 250 | BAADER 200 | 9-1 | Mando de herramientas | 2004008000 | — | — | 42 | 32 | 7 | 7 | 88 | pendiente (ráster) |  |  |
| 251 | BAADER 200 | 9-1-3 | Mando de herramientas | 2004008000 | — | — | 38 | 20 | 7 | 7 | 100 | pendiente (ráster) |  |  |
| 252 | BAADER 200 | 5-3 | Cuchilla de vientre, izquierda | — | — | — | 61 | 40 | 6 | 7 | 64 | pendiente (ráster) |  |  |
| 253 | BAADER 200 | 103-18-2 | Dispositivo raspador 30°, izquierda | 2004303000 | — | — | 100 | 50 | 6 | 7 | 490 | pendiente (ráster) |  |  |
| 254 | BAADER 200 | 9-1-1 | Mando de herramientas | 2004008000 | — | — | 34 | 20 | 7 | 7 | 92 | pendiente (ráster) |  |  |
| 255 | BAADER 200 | 11-1 | Entrada de pescado | 2004010000 | — | — | 47 | 33 | 5 | 7 | 132 | pendiente (ráster) |  |  |
| 256 | BAADER 200 | 103-18 | Dispositivo raspador 30°, izquierda | 2004303000 | — | — | 104 | 50 | 5 | 7 | 480 | pendiente (ráster) |  |  |
| 257 | BAADER 200 | 101-5 | Piezas adicionales mesa de alimentación | — | — | — | 46 | 21 | 7 | 7 | 408 | pendiente (ráster) |  |  |
| 258 | BAADER 200 | 4-1 | Transporte de pescado | 2004002000 | 3300135529 | 0 | 26 | 14 | 6 | 7 | 42 | pendiente (ráster) |  |  |
| 259 | BAADER 200 | 12-2 | Soporte, completo | 2001201000 | — | — | 61 | 32 | 4 | 7 | 146 | pendiente (ráster) |  |  |
| 260 | BAADER 200 | 81-3 | Alineador de filetes neumático | 2004177000 | — | — | 33 | 14 | 6 | 7 | 284 | pendiente (ráster) |  |  |
| 261 | BAADER 200 | 22-1-1 | Mando de cuchillas separadora | 2002200000 | — | — | 36 | 24 | 4 | 7 | 158 | pendiente (ráster) |  |  |
| 262 | BAADER 200 | 36-1-1 | Conducto de engrase | 2006900000 | — | — | 8 | 5 | 5 | 7 | 228 | pendiente (ráster) |  |  |
| 263 | BAADER 200 | 14-1 | Cortador de separación | — | — | — | 21 | 13 | 5 | 7 | 156 | pendiente (ráster) |  |  |
| 264 | BAADER 200 | 22-1 | Mando de cuchillas separadora | 2002200000 | — | — | 36 | 23 | 4 | 7 | 158 | pendiente (ráster) |  |  |
| 265 | BAADER 200 | 34-1 | Conducción de agua | 2006800000 | — | — | 28 | 10 | 2 | 7 | 228 | pendiente (ráster) |  |  |
| 266 | BAADER 200 | 9-10 | Palanca de mando | 520177 | 3300135386 | 0 | 5 | 5 | 5 | 7 | 112 | pendiente (ráster) |  |  |
| 267 | BAADER 200 | 9-3 | Palanca de mando | 518127 | — | — | 11 | 8 | 3 | 7 | 106 | pendiente (ráster) |  |  |
| 268 | BAADER 200 | 9-6 | Palanca de mando | 518147 | — | — | 11 | 8 | 3 | 7 | 110 | pendiente (ráster) |  |  |
| 269 | BAADER 200 | 103-21 | Palanca de mando | 518127 | — | — | 11 | 8 | 3 | 7 | 504 | pendiente (ráster) |  |  |
| 270 | BAADER 200 | 103-22 | Palanca de mando | 518147 | — | — | 11 | 8 | 3 | 7 | 506 | pendiente (ráster) |  |  |
| 271 | BAADER 200 | 11-1-1 | Entrada de pescado | 2004010000 | — | — | 27 | 20 | 4 | 7 | 136 | pendiente (ráster) |  |  |
| 272 | BAADER 200 | 24-1 | Elemento de accionamiento | 2002600000 | — | — | 15 | 10 | 4 | 7 | 186 | pendiente (ráster) |  |  |
| 273 | BAADER 200 | 24-1-1 | Elemento de accionamiento | 2002600000 | — | — | 21 | 16 | 4 | 7 | 188 | pendiente (ráster) |  |  |
| 274 | BAADER 200 | 102-1 | Piezas adicionales guía de espinas superor | 2004108000 | — | — | 24 | 13 | 4 | 7 | 424 | pendiente (ráster) |  |  |
| 275 | BAADER 200 | 102-4 | Piezas adicionales guía de espinas superor | 2004111000 | — | — | 25 | 13 | 4 | 7 | 430 | pendiente (ráster) |  |  |
| 276 | BAADER 200 | 10-2 | Cojinete de cuchilla, izquierda | 510507 | — | — | 12 | 8 | 3 | 7 | 128 | pendiente (ráster) |  |  |
| 277 | BAADER 200 | 10-3 | Cojinete de cuchilla, derecha | — | — | — | 11 | 8 | 3 | 7 | 130 | pendiente (ráster) |  |  |
| 278 | BAADER 200 | 70-5 | Accionamiento | 2002601000 | — | — | 20 | 11 | 4 | 7 | 274 | pendiente (ráster) |  |  |
| 279 | BAADER 200 | 83-1 | Juego de reconstrucción grupo quitapieles | 752197 | — | — | 29 | 14 | 2 | 7 | 322 | pendiente (ráster) |  |  |
| 280 | BAADER 200 | 101-1 | Piezas adicionales mesa de alimentación | 2004101000 | — | — | 34 | 17 | 4 | 7 | 408 | pendiente (ráster) |  |  |
| 281 | BAADER 200 | 101-3 | Piezas adicionales mesa de alimentación | 2004102000 | — | — | 33 | 17 | 4 | 7 | 408 | pendiente (ráster) |  |  |
| 282 | BAADER 200 | 102-3 | Piezas adicionales guía de espinas superor | 2004109000 | — | — | 21 | 12 | 4 | 7 | 428 | pendiente (ráster) |  |  |
| 283 | BAADER 200 | 102-5 | Piezas adicionales guía de espinas superor | 2004115000 | — | — | 24 | 12 | 4 | 7 | 434 | pendiente (ráster) |  |  |
| 284 | BAADER 200 | 104-2 | Piezas adicionales dispositivo raspador | 2004163000 | — | — | 9 | 8 | 4 | 7 | 512 | pendiente (ráster) |  |  |
| 285 | BAADER 200 | 70-3-1 | Caja de distribución | 2007015000 | — | — | 39 | 6 | 1 | 7 | 264 | pendiente (ráster) |  |  |
| 286 | BAADER 200 | 81-2 | Volvedor de filetes neumático | 2004176000 | — | — | 31 | 11 | 3 | 7 | 284 | pendiente (ráster) |  |  |
| 287 | BAADER 200 | 103-18-1 | Dispositivo raspador 30°, izquierda | 2004303000 | — | — | 46 | 24 | 2 | 7 | 486 | pendiente (ráster) |  |  |
| 288 | BAADER 200 | 103-18-3 | Dispositivo raspador 30°, izquierda | 2004303000 | — | — | 52 | 27 | 2 | 7 | 496 | pendiente (ráster) |  |  |
| 289 | BAADER 200 | 6-1-1 | Guía de silletas | 2004007000 | — | — | 42 | 22 | 2 | 7 | 78 | pendiente (ráster) |  |  |
| 290 | BAADER 200 | 9-13 | Palanca de mando | — | — | — | 5 | 3 | 2 | 7 | 112 | pendiente (ráster) |  |  |
| 291 | BAADER 200 | 81-1-11 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 9 | 5 | 1 | 7 | 284 | pendiente (ráster) |  |  |
| 292 | BAADER 200 | 5-4 | Palanca de mando | 524427 | — | — | 8 | 5 | 1 | 7 | 68 | pendiente (ráster) |  |  |
| 293 | BAADER 200 | 5-5 | Palanca de mando | — | — | — | 7 | 5 | 1 | 7 | 70 | pendiente (ráster) |  |  |
| 294 | BAADER 200 | 5-6 | Palanca de mando | 520137 | — | — | 8 | 5 | 1 | 7 | 72 | pendiente (ráster) |  |  |
| 295 | BAADER 200 | 9-2 | Palanca de mando, cortador de separación | — | — | — | 11 | 6 | 1 | 7 | 104 | pendiente (ráster) |  |  |
| 296 | BAADER 200 | 9-5 | Palanca de mando | 2000906000 | 3300135384 | 0 | 11 | 5 | 1 | 7 | 108 | pendiente (ráster) |  |  |
| 297 | BAADER 200 | 24-3 | Tensor de cadena | 2002603000 | — | — | 7 | 5 | 2 | 7 | 196 | pendiente (ráster) |  |  |
| 298 | BAADER 200 | 24-5 | Tensor de correa, izquierda | 520037 | — | — | 14 | 9 | 2 | 7 | 198 | pendiente (ráster) |  |  |
| 299 | BAADER 200 | 24-6 | Tensor de correa, derecha | 520047 | — | — | 14 | 9 | 2 | 7 | 200 | pendiente (ráster) |  |  |
| 300 | BAADER 200 | 38-2 | Bloqueo | 2018802000 | — | — | 19 | 7 | 2 | 7 | 256 | pendiente (ráster) |  |  |
| 301 | BAADER 200 | 38-3 | Bloqueo | — | — | — | 16 | 6 | 2 | 7 | 256 | pendiente (ráster) |  |  |
| 302 | BAADER 200 | 4-2 | Reversión de silletas | 510417 | — | — | 12 | 8 | 2 | 7 | 50 | pendiente (ráster) |  |  |
| 303 | BAADER 200 | 12-1 | Guiá de espinas | 2004011000 | — | — | 53 | 22 | 2 | 7 | 142 | pendiente (ráster) |  |  |
| 304 | BAADER 200 | 18-2 | Cinta descargadora, izquierda | 2004179050 | — | — | 24 | 11 | 2 | 7 | 158 | pendiente (ráster) |  |  |
| 305 | BAADER 200 | 18-3 | Cinta descargadora, derecha | 2004179051 | — | — | 23 | 10 | 2 | 7 | 158 | pendiente (ráster) |  |  |
| 306 | BAADER 200 | 36-1-3 | Conducto de engrase | 2006900000 | — | — | 4 | 2 | 2 | 7 | 228 | pendiente (ráster) |  |  |
| 307 | BAADER 200 | 103-14 | Barra de tracción | 631697 | — | — | 5 | 4 | 2 | 7 | 464 | pendiente (ráster) |  |  |
| 308 | BAADER 200 | 103-16 | Barra de tracción | — | — | — | 5 | 4 | 2 | 7 | 472 | pendiente (ráster) |  |  |
| 309 | BAADER 200 | 3-1-2 | Piezas de montaje, soporte | 2004001000 | — | — | 24 | 12 | 1 | 7 | 26 | pendiente (ráster) |  |  |
| 310 | BAADER 200 | 6-3 | Caballete | — | — | — | 16 | 7 | 1 | 7 | 84 | pendiente (ráster) |  |  |
| 311 | BAADER 200 | 9-11 | Palanca de mando | 520207 | — | — | 7 | 4 | 1 | 7 | 112 | pendiente (ráster) |  |  |
| 312 | BAADER 200 | 14-2 | Cortador de separación, premontado | 2001401000 | — | — | 23 | 13 | 2 | 7 | 158 | pendiente (ráster) |  |  |
| 313 | BAADER 200 | 90-1 | Convertidor de frecuencia | 2006202000 | — | — | 22 | 8 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 314 | BAADER 200 | 106-1 | Piezas adicionales de montaje soporte | — | — | — | 4 | 2 | 2 | 1 | 524 | pendiente (ráster) |  |  |
| 315 | BAADER 200 | 9-8 | Palanca de mando | — | — | — | 18 | 8 | 2 | 7 | 112 | pendiente (ráster) |  |  |
| 316 | BAADER 200 | 9-9 | Leva | 2000904000 | — | — | 4 | 4 | 2 | 7 | 112 | pendiente (ráster) |  |  |
| 317 | BAADER 200 | 24-2 | Tensor de cadena | 526677 | — | — | 7 | 4 | 2 | 7 | 194 | pendiente (ráster) |  |  |
| 318 | BAADER 200 | 32-1-4 | Cubierta | 2004015000 | — | — | 31 | 16 | 2 | 7 | 228 | pendiente (ráster) |  |  |
| 319 | BAADER 200 | 92-1 | Piezas adicionales salmon | 2000000113 | — | — | 6 | 2 | 2 | 7 | 368 | pendiente (ráster) |  |  |
| 320 | BAADER 200 | 101-4 | Piezas adicionales mesa de alimentación | 2004103000 | — | — | 34 | 16 | 2 | 7 | 408 | pendiente (ráster) |  |  |
| 321 | BAADER 200 | 103-15 | Palanca de mando | 2000902000 | — | — | 14 | 5 | 2 | 7 | 472 | pendiente (ráster) |  |  |
| 322 | BAADER 200 | 103-23 | Ajuste | 2002400000 | — | — | 25 | 12 | 1 | 7 | 508 | pendiente (ráster) |  |  |
| 323 | BAADER 200 | 107-3 | Piezas adicionales cortador de separación | — | — | — | 8 | 7 | 1 | 7 | 526 | pendiente (ráster) |  |  |
| 324 | BAADER 200 | 3-1-3 | Piezas de montaje, soporte | 2004001000 | — | — | 17 | 7 | 1 | 7 | 30 | pendiente (ráster) |  |  |
| 325 | BAADER 200 | 81-1-10 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 4 | 2 | 1 | 7 | 284 | pendiente (ráster) |  |  |
| 326 | BAADER 200 | 82-2 | Caja de distribución | 2007017000 | — | — | 9 | 2 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 327 | BAADER 200 | 103-10 | Dispositivo raspador 0° | 2004301000 | — | — | 25 | 15 | 1 | 7 | 442 | pendiente (ráster) |  |  |
| 328 | BAADER 200 | 4-4 | Silleta de transporte | — | — | — | 5 | 5 | 1 | 7 | 50 | pendiente (ráster) |  |  |
| 329 | BAADER 200 | 10-1 | Cuchilla dorsal | — | — | — | 34 | 17 | 1 | 7 | 124 | pendiente (ráster) |  |  |
| 330 | BAADER 200 | 24-7 | Tensor de correa | — | — | — | 10 | 5 | 1 | 7 | 202 | pendiente (ráster) |  |  |
| 331 | BAADER 200 | 34-2 | Conducción de agua | 2006802000 | — | — | 6 | 3 | 0 | 7 | 228 | pendiente (ráster) |  |  |
| 332 | BAADER 200 | 93-3 | Cinta descargadora, izquierda | — | — | — | 26 | 12 | 1 | 7 | 384 | pendiente (ráster) |  |  |
| 333 | BAADER 200 | 103-11 | Dispositivo raspador 0°, izquierda | 2004401000 | — | — | 69 | 33 | 1 | 7 | 448 | pendiente (ráster) |  |  |
| 334 | BAADER 200 | 103-12 | Dispositivo raspador 0°, derecha | 2004402000 | — | — | 69 | 33 | 1 | 7 | 458 | pendiente (ráster) |  |  |
| 335 | BAADER 200 | 103-19 | Cojinete de palanca, izquierda | — | — | — | 10 | 4 | 1 | 7 | 500 | pendiente (ráster) |  |  |
| 336 | BAADER 200 | 103-20 | Palanca, derecha | — | — | — | 10 | 4 | 1 | 7 | 502 | pendiente (ráster) |  |  |
| 337 | BAADER 200 | 70-3-2 | Caja de distribución | 2007015000 | — | — | 11 | 1 | 1 | 7 | 264 | pendiente (ráster) |  |  |
| 338 | BAADER 200 | 3-2 | Instalación previa de herramientas/ | 2007000409 | — | — | 9 | 1 | 1 | 7 | 30 | pendiente (ráster) |  |  |
| 339 | BAADER 200 | 3-3 | Guía de silletas | — | — | — | 3 | 2 | 1 | 7 | 30 | pendiente (ráster) |  |  |
| 340 | BAADER 200 | 4-1-2 | Transporte de pescado | 2004002000 | 3300135529 | 0 | 7 | 1 | 1 | 7 | 46 | pendiente (ráster) |  |  |
| 341 | BAADER 200 | 4-3 | Amortiguador | — | — | — | 5 | 3 | 1 | 7 | 50 | pendiente (ráster) |  |  |
| 342 | BAADER 200 | 6-1 | Guía de silletas | 2004007000 | — | — | 31 | 13 | 0 | 7 | 74 | pendiente (ráster) |  |  |
| 343 | BAADER 200 | 6-2 | Riel de guia, izquierda | — | — | — | 7 | 2 | 1 | 7 | 82 | pendiente (ráster) |  |  |
| 344 | BAADER 200 | 6-4 | Riel de guia, derecha | — | — | — | 7 | 2 | 1 | 7 | 86 | pendiente (ráster) |  |  |
| 345 | BAADER 200 | 12-3 | Guía de espinas, adelante | 2004012000 | — | — | 36 | 20 | 1 | 7 | 150 | pendiente (ráster) |  |  |
| 346 | BAADER 200 | 12-4 | Guía de  espinas, atras | — | — | — | 3 | 2 | 1 | 1 | 154 | pendiente (ráster) |  |  |
| 347 | BAADER 200 | 18-1-2 | Cinta evacuadora de filetes | 2004018000 | — | — | 33 | 13 | 0 | 7 | 158 | pendiente (ráster) |  |  |
| 348 | BAADER 200 | 70-1 | Equipo eléctrico | 2007000000 | — | — | 7 | 2 | 1 | 7 | 256 | pendiente (ráster) |  |  |
| 349 | BAADER 200 | 70-2 | Motor de corriente trifásica | 2002604000 | — | — | 7 | 5 | 1 | 7 | 264 | pendiente (ráster) |  |  |
| 350 | BAADER 200 | 82-1 | Piezas adicionales eléctrico BA 200/BA 52 | 2007000112 | — | — | 1 | 1 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 351 | BAADER 200 | 86-1 | Chapas de mesa (Salmon) | 2000000120 | — | — | 27 | 15 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 352 | BAADER 200 | 86-2 | Chapas de mesa (Pescado blanco) | — | — | — | 21 | 13 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 353 | BAADER 200 | 86-3 | Chapas de mesa (YT, Sea Bream) | — | — | — | 25 | 15 | 1 | 7 | 322 | pendiente (ráster) |  |  |
| 354 | BAADER 200 | 92-1-4 | Piezas adicionales salmon | 2000000113 | — | — | 6 | 4 | 0 | 7 | 376 | pendiente (ráster) |  |  |
| 355 | BAADER 200 | 93-1 | Cinta descargadora, largo | 2006402000 | — | — | 26 | 11 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 356 | BAADER 200 | 93-2 | Cinta descargadora, derecha | — | — | — | 25 | 11 | 1 | 7 | 384 | pendiente (ráster) |  |  |
| 357 | BAADER 200 | 103-17 | Palanca de mando | 2000901000 | — | — | 21 | 7 | 1 | 7 | 476 | pendiente (ráster) |  |  |
| 358 | BAADER 200 | 104-1 | Piezas adicionales dispositivo raspador | — | — | — | 7 | 5 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 359 | BAADER 200 | 107-1 | Piezas adicionales cortador de separación | — | — | — | 8 | 6 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 360 | BAADER 200 | 107-5 | Piezas adicionales cortador de separación | — | — | — | 4 | 4 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 361 | BAADER 200 | 107-10 | Came | — | — | — | 4 | 3 | 1 | 7 | 526 | pendiente (ráster) |  |  |
| 362 | BAADER 200 | 109-1 | Piezas adicionales cuchillas vientre/dorso | 2004140000 | — | — | 12 | 5 | 1 | 7 | 558 | pendiente (ráster) |  |  |
| 363 | BAADER 200 | 110-1 | Piezas adicionales cuchillas | — | — | — | 2 | 2 | 0 | 1 | 562 | pendiente (ráster) |  |  |
| 364 | BAADER 200 | 3-4 | Guía de silletas | — | — | — | 3 | 2 | 0 | 7 | 30 | pendiente (ráster) |  |  |
| 365 | BAADER 200 | 18-1 | Cinta evacuadora de filetes | 2004018000 | — | — | 39 | 19 | 0 | 7 | 158 | pendiente (ráster) |  |  |
| 366 | BAADER 200 | 36-1-2 | Conducto de engrase | 2006900000 | — | — | 7 | 1 | 0 | 7 | 228 | pendiente (ráster) |  |  |
| 367 | BAADER 200 | 81-1-2 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 5 | 1 | 0 | 1 | 284 | pendiente (ráster) |  |  |
| 368 | BAADER 200 | 81-1-8 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 6 | 3 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 369 | BAADER 200 | 1-1 | Soporte | 2000200000 | — | — | 21 | 4 | 0 | 7 | 12 | pendiente (ráster) |  |  |
| 370 | BAADER 200 | 1-1-1 | Soporte | 2000200000 | — | — | 20 | 5 | 0 | 7 | 16 | pendiente (ráster) |  |  |
| 371 | BAADER 200 | 3-1 | Piezas de montaje, soporte | 2004001000 | — | — | 17 | 6 | 0 | 7 | 20 | pendiente (ráster) |  |  |
| 372 | BAADER 200 | 3-1-1 | Piezas de montaje, soporte | 2004001000 | — | — | 43 | 20 | 0 | 7 | 22 | pendiente (ráster) |  |  |
| 373 | BAADER 200 | 3-1-4 | Piezas de montaje, soporte | 2004001000 | — | — | 25 | 11 | 0 | 7 | 30 | pendiente (ráster) |  |  |
| 374 | BAADER 200 | 4-1-1 | Transporte de pescado | 2004002000 | 3300135529 | 0 | 13 | 8 | 0 | 7 | 46 | pendiente (ráster) |  |  |
| 375 | BAADER 200 | 9-12 | Palanca de mando | — | — | — | 4 | 2 | 0 | 7 | 112 | pendiente (ráster) |  |  |
| 376 | BAADER 200 | 18-1-1 | Cinta evacuadora de filetes | 2004018000 | — | — | 14 | 8 | 0 | 7 | 158 | pendiente (ráster) |  |  |
| 377 | BAADER 200 | 24-1-2 | Elemento de accionamiento | 2002600000 | — | — | 6 | 4 | 0 | 7 | 192 | pendiente (ráster) |  |  |
| 378 | BAADER 200 | 26-1 | Artesa de almacenamiento | 2003100000 | — | — | 16 | 6 | 0 | 7 | 202 | pendiente (ráster) |  |  |
| 379 | BAADER 200 | 27-1 | Soporte | 2003400000 | — | — | 9 | 5 | 0 | 7 | 202 | pendiente (ráster) |  |  |
| 380 | BAADER 200 | 27-1-1 | Soporte | 2003400000 | — | — | 31 | 8 | 0 | 7 | 202 | pendiente (ráster) |  |  |
| 381 | BAADER 200 | 27-1-2 | Soporte | 2003400000 | — | — | 31 | 8 | 0 | 7 | 202 | pendiente (ráster) |  |  |
| 382 | BAADER 200 | 27-2 | Pedestal ajustable | 402847 | — | — | 22 | 8 | 0 | 7 | 202 | pendiente (ráster) |  |  |
| 383 | BAADER 200 | 32-1 | Cubierta | 2004015000 | — | — | 23 | 13 | 0 | 7 | 218 | pendiente (ráster) |  |  |
| 384 | BAADER 200 | 32-1-1 | Cubierta | 2004015000 | — | — | 24 | 14 | 0 | 7 | 222 | pendiente (ráster) |  |  |
| 385 | BAADER 200 | 38-1 | Bloqueo | 2008800000 | — | — | 3 | 1 | 0 | 7 | 228 | pendiente (ráster) |  |  |
| 386 | BAADER 200 | 38-1-1 | Bloqueo | 2008800000 | — | — | 4 | 2 | 0 | 7 | 228 | pendiente (ráster) |  |  |
| 387 | BAADER 200 | 80-1 | Piezas adicionales contador de pescado | — | — | — | 17 | 3 | 0 | 7 | 280 | pendiente (ráster) |  |  |
| 388 | BAADER 200 | 80-1-1 | Piezas adicionales contador de pescado | — | — | — | 9 | 4 | 0 | 7 | 282 | pendiente (ráster) |  |  |
| 389 | BAADER 200 | 81-1 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 10 | 4 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 390 | BAADER 200 | 81-1-1 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 3 | 2 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 391 | BAADER 200 | 81-1-3 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 3 | 1 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 392 | BAADER 200 | 81-1-4 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 19 | 3 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 393 | BAADER 200 | 81-1-5 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 21 | 9 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 394 | BAADER 200 | 81-1-7 | Juego de reconstrucción BA 200/BA 52 | 2006002000 | — | — | 9 | 3 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 395 | BAADER 200 | 81-2-1 | Volvedor de filetes neumático | 2004176000 | — | — | 7 | 2 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 396 | BAADER 200 | 81-6 | Volante | — | — | — | 4 | 2 | 0 | 7 | 284 | pendiente (ráster) |  |  |
| 397 | BAADER 200 | 81-7 | Cojinete | — | — | — | 12 | 5 | 0 | 7 | 322 | pendiente (ráster) |  |  |
| 398 | BAADER 200 | 83-1-1 | Juego de reconstrucción grupo quitapieles | 752197 | — | — | 25 | 8 | 0 | 7 | 322 | pendiente (ráster) |  |  |
| 399 | BAADER 200 | 85-1 | Piezas adicionales lanzaderos de residuos | — | — | — | 4 | 2 | 0 | 7 | 322 | pendiente (ráster) |  |  |
| 400 | BAADER 200 | 93-1-1 | Cinta descargadora, largo | 2006402000 | — | — | 7 | 4 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 401 | BAADER 200 | 93-1-2 | Cinta descargadora, largo | 2006402000 | — | — | 24 | 5 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 402 | BAADER 200 | 93-1-3 | Cinta descargadora, largo | 2006402000 | — | — | 22 | 10 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 403 | BAADER 200 | 93-1-4 | Cinta descargadora, largo | 2006402000 | — | — | 6 | 4 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 404 | BAADER 200 | 93-1-5 | Cinta descargadora, largo | 2006402000 | — | — | 5 | 1 | 0 | 7 | 384 | pendiente (ráster) |  |  |
| 405 | BAADER 200 | 101-10 | Alineador para aletas | 635827 | — | — | 4 | 1 | 0 | 1 | 418 | pendiente (ráster) |  |  |
| 406 | BAADER 200 | 101-11 | Alineador para aletas | 2001101000 | — | — | 7 | 2 | 0 | 7 | 420 | pendiente (ráster) |  |  |
| 407 | BAADER 200 | 101-12 | Alineador para aletas 1 | — | — | — | 7 | 2 | 0 | 7 | 422 | pendiente (ráster) |  |  |
| 408 | BAADER 200 | 103-10-1 | Dispositivo raspador 0° | 2004301000 | — | — | 15 | 10 | 0 | 7 | 446 | pendiente (ráster) |  |  |
| 409 | BAADER 200 | 103-13 | Bloqueo | 2001303000 | — | — | 9 | 3 | 0 | 7 | 464 | pendiente (ráster) |  |  |
| 410 | BAADER 200 | 104-4 | Piezas adicionales dispositivo raspador | 2004153000 | — | — | 7 | 3 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 411 | BAADER 200 | 104-5 | Piezas adicionales dispositivo raspador | — | — | — | 9 | 4 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 412 | BAADER 200 | 105-1 | Piezas adicionales silleta | 2004166000 | — | — | 4 | 1 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 413 | BAADER 200 | 105-2 | Piezas adicionales silleta | 2004166000 | — | — | 4 | 1 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 414 | BAADER 200 | 105-3 | Piezas adicionales silleta | — | — | — | 4 | 1 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 415 | BAADER 200 | 105-4 | Piezas adicionales silleta | — | — | — | 4 | 1 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 416 | BAADER 200 | 105-5 | Piezas adicionales silleta | — | — | — | 4 | 1 | 0 | 7 | 512 | pendiente (ráster) |  |  |
| 417 | BAADER 200 | 107-4 | Piezas adicionales cortador de separación | — | — | — | 4 | 2 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 418 | BAADER 200 | 107-11 | Came | — | — | — | 4 | 2 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 419 | BAADER 200 | 108-1 | Cuchillas separadora sin extensión | 2004139000 | — | — | 2 | 2 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 420 | BAADER 200 | 108-2 | Cuchillas separadoras D=200 en D=250 | 2015402000 | — | — | 10 | 5 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 421 | BAADER 200 | 108-2-1 | Cuchillas separadoras D=200 en D=250 | 2015402000 | — | — | 8 | 3 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 422 | BAADER 200 | 108-2-2 | Cuchillas separadoras D=200 en D=250 | 2015402000 | — | — | 4 | 2 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 423 | BAADER 200 | 108-3 | Bloqueado de la cuchilla separadora | — | — | — | 10 | 6 | 0 | 7 | 526 | pendiente (ráster) |  |  |
| 424 | BAADER 200 | 109-3 | Piezas adicionales cuchillas vientre/dorso | 2004141000 | — | — | 12 | 4 | 0 | 7 | 558 | pendiente (ráster) |  |  |
| 425 | BAADER 200 | 112-2 | Piezas adicionales volvedor de filetes | 2000000112 | — | — | 15 | 2 | 0 | 7 | 570 | pendiente (ráster) |  |  |
| 426 | BAADER 200 | 113-1 | Piezas adicionales leva | 2004149000 | — | — | 5 | 2 | 0 | 7 | 576 | pendiente (ráster) |  |  |
| 427 | BAADER 200 | 113-4 | Piezas adicionales leva | — | — | — | 5 | 2 | 0 | 7 | 576 | pendiente (ráster) |  |  |
| 428 | GEA 184 mec. | 4-10_lifting_device | 4-10_lifting_device | — | — | — | 78 | 3 | 1 | 1 | 240 | pendiente (escala sin verificar) |  |  |
| 429 | GEA 184 mec. | 5-10_lifting_device | 5-10_lifting_device | — | — | — | 78 | 3 | 1 | 1 | 263 | pendiente (escala sin verificar) |  |  |
| 430 | GEA 184 mec. | 10-10_lifting_device | 10-10_lifting_device | — | — | — | 87 | 3 | 1 | 1 | 436 | pendiente (escala sin verificar) |  |  |
| 431 | GEA 184 mec. | 18-1503_guide_module | 18-1503_guide_module | — | — | — | 66 | 1 | 1 | 1 | 761 | pendiente (escala sin verificar) |  |  |
| 432 | GEA 184 mec. | 18-1504_guide_module | 18-1504_guide_module | — | — | — | 66 | 1 | 1 | 1 | 767 | pendiente (escala sin verificar) |  |  |
| 433 | GEA 184 mec. | 18-1505_guide_module | 18-1505_guide_module | — | — | — | 66 | 1 | 1 | 1 | 773 | pendiente (escala sin verificar) |  |  |
| 434 | GEA 184 mec. | 17-10_support_rail | 17-10_support_rail | — | — | — | 18 | 1 | 1 | 1 | 689 | pendiente (escala sin verificar) |  |  |
| 435 | GEA 184 mec. | 3-510_balancer | 3-510_balancer | — | — | — | 59 | 1 | 1 | 1 | 203 | pendiente (escala sin verificar) |  |  |
| 436 | GEA 184 mec. | 8-540_holder | 8-540_holder | — | — | — | 13 | 2 | 2 | 1 | 373 | pendiente (escala sin verificar) |  |  |
| 437 | GEA 184 mec. | 3-520-110_drive | 3-520-110_drive | — | — | — | 12 | 1 | 1 | 1 | 214 | pendiente (escala sin verificar) |  |  |
| 438 | GEA 184 mec. | 8-404-10-700_drive | 8-404-10-700_drive | — | — | — | 12 | 1 | 1 | 1 | 345 | pendiente (escala sin verificar) |  |  |
| 439 | GEA 184 mec. | 9-100-390_mounting_plate | 9-100-390_mounting_plate | — | — | — | 45 | 1 | 1 | 1 | 388 | pendiente (escala sin verificar) |  |  |
| 440 | GEA 184 mec. | 1-2200_stay | 1-2200_stay | — | — | — | 11 | 2 | 2 | 1 | 167 | pendiente (escala sin verificar) |  |  |
| 441 | GEA 184 mec. | 1-2200-50_sensor | 1-2200-50_sensor | — | — | — | 2 | 2 | 2 | 0 | 169 | pendiente (escala sin verificar) |  |  |
| 442 | GEA 184 mec. | 1-2201_stay | 1-2201_stay | — | — | — | 11 | 2 | 2 | 1 | 171 | pendiente (escala sin verificar) |  |  |
| 443 | GEA 184 mec. | 1-2201-50_sensor | 1-2201-50_sensor | — | — | — | 2 | 2 | 2 | 0 | 173 | pendiente (escala sin verificar) |  |  |
| 444 | GEA 184 mec. | 1-2202_stay | 1-2202_stay | — | — | — | 12 | 2 | 2 | 1 | 175 | pendiente (escala sin verificar) |  |  |
| 445 | GEA 184 mec. | 1-2202-40_sensor | 1-2202-40_sensor | — | — | — | 2 | 2 | 2 | 0 | 177 | pendiente (escala sin verificar) |  |  |
| 446 | GEA 184 mec. | 3-220_drive | 3-220_drive | — | — | — | 22 | 1 | 1 | 0 | 187 | pendiente (escala sin verificar) |  |  |
| 447 | GEA 184 mec. | 3-520-10_drive | 3-520-10_drive | — | — | — | 39 | 1 | 1 | 1 | 208 | pendiente (escala sin verificar) |  |  |
| 448 | GEA 184 mec. | 3-520-150_protection | 3-520-150_protection | — | — | — | 48 | 2 | 2 | 1 | 219 | pendiente (escala sin verificar) |  |  |
| 449 | GEA 184 mec. | 3-520-150-140_sensor | 3-520-150-140_sensor | — | — | — | 2 | 2 | 2 | 0 | 222 | pendiente (escala sin verificar) |  |  |
| 450 | GEA 184 mec. | 3-900_film_track_alignment | 3-900_film_track_alignment | — | — | — | 9 | 2 | 2 | 1 | 234 | pendiente (escala sin verificar) |  |  |
| 451 | GEA 184 mec. | 15-10-570_sensor | 15-10-570_sensor | — | — | — | 2 | 2 | 2 | 0 | 620 | pendiente (escala sin verificar) |  |  |
| 452 | GEA 184 mec. | 15-110-150_sensor | 15-110-150_sensor | — | — | — | 2 | 2 | 2 | 0 | 648 | pendiente (escala sin verificar) |  |  |
| 453 | GEA 184 mec. | 18-700_safety_cover | 18-700_safety_cover | — | — | — | 18 | 2 | 2 | 1 | 733 | pendiente (escala sin verificar) |  |  |
| 454 | GEA 184 mec. | 18-700-70_sensor | 18-700-70_sensor | — | — | — | 2 | 2 | 2 | 0 | 735 | pendiente (escala sin verificar) |  |  |
| 455 | GEA 184 mec. | 18-705_protection_hood | 18-705_protection_hood | — | — | — | 10 | 2 | 2 | 1 | 737 | pendiente (escala sin verificar) |  |  |
| 456 | GEA 184 mec. | 18-705-50_sensor | 18-705-50_sensor | — | — | — | 2 | 2 | 2 | 0 | 739 | pendiente (escala sin verificar) |  |  |
| 457 | GEA 184 mec. | 18-710_protection_hood | 18-710_protection_hood | — | — | — | 10 | 2 | 2 | 1 | 741 | pendiente (escala sin verificar) |  |  |
| 458 | GEA 184 mec. | 18-710-30_sensor | 18-710-30_sensor | — | — | — | 2 | 2 | 2 | 0 | 743 | pendiente (escala sin verificar) |  |  |
| 459 | GEA 184 mec. | 18-880_safety_cover | 18-880_safety_cover | — | — | — | 7 | 2 | 2 | 1 | 751 | pendiente (escala sin verificar) |  |  |
| 460 | GEA 184 mec. | 18-880-30_sensor | 18-880-30_sensor | — | — | — | 2 | 2 | 2 | 0 | 753 | pendiente (escala sin verificar) |  |  |
| 461 | GEA 184 mec. | 18-1503-170_sensor | 18-1503-170_sensor | — | — | — | 2 | 2 | 2 | 1 | 765 | pendiente (escala sin verificar) |  |  |
| 462 | GEA 184 mec. | 18-1504-170_sensor | 18-1504-170_sensor | — | — | — | 2 | 2 | 2 | 1 | 771 | pendiente (escala sin verificar) |  |  |
| 463 | GEA 184 mec. | 18-1505-170_sensor | 18-1505-170_sensor | — | — | — | 2 | 2 | 2 | 1 | 777 | pendiente (escala sin verificar) |  |  |
| 464 | GEA 184 mec. | 18-1513-150_sensor | 18-1513-150_sensor | — | — | — | 2 | 2 | 2 | 0 | 781 | pendiente (escala sin verificar) |  |  |
| 465 | GEA 184 mec. | 8-520-10_film_brake | 8-520-10_film_brake | — | — | — | 30 | 1 | 1 | 1 | 365 | pendiente (escala sin verificar) |  |  |
| 466 | GEA 184 mec. | 8-521-10_film_brake | 8-521-10_film_brake | — | — | — | 30 | 1 | 1 | 1 | 371 | pendiente (escala sin verificar) |  |  |
| 467 | GEA 184 mec. | 9-100-390-290_valve_block | 9-100-390-290_valve_block | — | — | — | 35 | 1 | 0 | 1 | 395 | pendiente (escala sin verificar) |  |  |
| 468 | GEA 184 mec. | 9-100-390-430_mounting_plate | 9-100-390-430_mounting_plate | — | — | — | 42 | 1 | 1 | 1 | 412 | pendiente (escala sin verificar) |  |  |
| 469 | GEA 184 mec. | 15-70_chain_tensioner | 15-70_chain_tensioner | — | — | — | 22 | 2 | 1 | 1 | 636 | pendiente (escala sin verificar) |  |  |
| 470 | GEA 184 mec. | 5-530_basic_equipment | 5-530_basic_equipment | — | — | — | 44 | 2 | 0 | 1 | 285 | pendiente (escala sin verificar) |  |  |
| 471 | GEA 184 mec. | 8-630_splice_recognition | 8-630_splice_recognition | — | — | — | 5 | 1 | 1 | 1 | 375 | pendiente (escala sin verificar) |  |  |
| 472 | GEA 184 mec. | 10-3010_counter_ledge | 10-3010_counter_ledge | — | — | — | 8 | 1 | 1 | 0 | 533 | pendiente (escala sin verificar) |  |  |
| 473 | GEA 184 mec. | 13_cutting_-_punching | 13_cutting_-_punching | — | — | — | 6 | 1 | 1 | 1 | 566 | pendiente (escala sin verificar) |  |  |
| 474 | GEA 184 mec. | 15-10_casing | 15-10_casing | — | — | — | 63 | 1 | 1 | 1 | 611 | pendiente (escala sin verificar) |  |  |
| 475 | GEA 184 mec. | 15-110_cowling | 15-110_cowling | — | — | — | 16 | 1 | 1 | 1 | 644 | pendiente (escala sin verificar) |  |  |
| 476 | GEA 184 mec. | 22-10_tool | 22-10_tool | — | — | — | 11 | 5 | 0 | 1 | 855 | pendiente (escala sin verificar) |  |  |
| 477 | GEA 184 mec. | 3-310_splice_recognition | 3-310_splice_recognition | — | — | — | 5 | 1 | 1 | 1 | 195 | pendiente (escala sin verificar) |  |  |
| 478 | GEA 184 mec. | 5-540-40_pneumatic_cylinder | 5-540-40_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 294 | pendiente (escala sin verificar) |  |  |
| 479 | GEA 184 mec. | 5-540-60_pneumatic_cylinder | 5-540-60_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 296 | pendiente (escala sin verificar) |  |  |
| 480 | GEA 184 mec. | 5-560-20_pneumatic_cylinder | 5-560-20_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 302 | pendiente (escala sin verificar) |  |  |
| 481 | GEA 184 mec. | 5-560-30_pneumatic_cylinder | 5-560-30_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 304 | pendiente (escala sin verificar) |  |  |
| 482 | GEA 184 mec. | 10-560-20-30_pneumatic_cylinder | 10-560-20-30_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 460 | pendiente (escala sin verificar) |  |  |
| 483 | GEA 184 mec. | 10-560-20-40_pneumatic_cylinder | 10-560-20-40_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 462 | pendiente (escala sin verificar) |  |  |
| 484 | GEA 184 mec. | 10-560-30-30_pneumatic_cylinder | 10-560-30-30_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 466 | pendiente (escala sin verificar) |  |  |
| 485 | GEA 184 mec. | 10-560-30-40_pneumatic_cylinder | 10-560-30-40_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 468 | pendiente (escala sin verificar) |  |  |
| 486 | GEA 184 mec. | 10-720-10_pneumatic_cylinder | 10-720-10_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 474 | pendiente (escala sin verificar) |  |  |
| 487 | GEA 184 mec. | 10-720-90_pneumatic_cylinder | 10-720-90_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 478 | pendiente (escala sin verificar) |  |  |
| 488 | GEA 184 mec. | 10-721-10_pneumatic_cylinder | 10-721-10_pneumatic_cylinder | — | — | — | 2 | 1 | 1 | 0 | 482 | pendiente (escala sin verificar) |  |  |
| 489 | GEA 184 mec. | 10-3020_welding_bar | 10-3020_welding_bar | — | — | — | 11 | 1 | 1 | 1 | 535 | pendiente (escala sin verificar) |  |  |
| 490 | GEA 184 mec. | 16-520_cassette | 16-520_cassette | — | — | — | 35 | 1 | 1 | 1 | 683 | pendiente (escala sin verificar) |  |  |
| 491 | GEA 184 mec. | 18-860_protection_hood | 18-860_protection_hood | — | — | — | 16 | 1 | 1 | 1 | 745 | pendiente (escala sin verificar) |  |  |
| 492 | GEA 184 mec. | 18-1503-150_light_barrier | 18-1503-150_light_barrier | — | — | — | 3 | 1 | 1 | 0 | — | pendiente (escala sin verificar) |  |  |
| 493 | GEA 184 mec. | 18-1504-150_light_barrier | 18-1504-150_light_barrier | — | — | — | 3 | 1 | 1 | 0 | — | pendiente (escala sin verificar) |  |  |
| 494 | GEA 184 mec. | 18-1505-150_light_barrier | 18-1505-150_light_barrier | — | — | — | 3 | 1 | 1 | 0 | — | pendiente (escala sin verificar) |  |  |
| 495 | GEA 184 mec. | 18-1513_flap_valve | 18-1513_flap_valve | — | — | — | 18 | 1 | 1 | 1 | 779 | pendiente (escala sin verificar) |  |  |
| 496 | GEA 184 mec. | 18-1563_protective_wall | 18-1563_protective_wall | — | — | — | 24 | 1 | 1 | 1 | 808 | pendiente (escala sin verificar) |  |  |
| 497 | GEA 184 mec. | 18-1564_protective_wall | 18-1564_protective_wall | — | — | — | 24 | 1 | 1 | 1 | 812 | pendiente (escala sin verificar) |  |  |
| 498 | GEA 184 mec. | 18-1565_protective_wall | 18-1565_protective_wall | — | — | — | 24 | 1 | 1 | 1 | 816 | pendiente (escala sin verificar) |  |  |
| 499 | GEA 184 mec. | 3-180_chain_reversing | 3-180_chain_reversing | — | — | — | 8 | 3 | 0 | 0 | 185 | pendiente (escala sin verificar) |  |  |
| 500 | GEA 184 mec. | 15-10-320_track_curve | 15-10-320_track_curve | — | — | — | 8 | 3 | 0 | 0 | 618 | pendiente (escala sin verificar) |  |  |
| 501 | GEA 184 mec. | 5-540_valve_block | 5-540_valve_block | — | — | — | 17 | 1 | 0 | 1 | 292 | pendiente (escala sin verificar) |  |  |
| 502 | GEA 184 mec. | 10-935-10_hinge | 10-935-10_hinge | — | — | — | 9 | 1 | 0 | 1 | 522 | pendiente (escala sin verificar) |  |  |
| 503 | GEA 184 mec. | 10-935-20_hinge | 10-935-20_hinge | — | — | — | 10 | 1 | 0 | 1 | 524 | pendiente (escala sin verificar) |  |  |
| 504 | GEA 184 mec. | 15-10-310_track_curve | 15-10-310_track_curve | — | — | — | 7 | 3 | 0 | 0 | 616 | pendiente (escala sin verificar) |  |  |
| 505 | GEA 184 mec. | 15-190-10_conveyor | 15-190-10_conveyor | — | — | — | 19 | 2 | 0 | 1 | 656 | pendiente (escala sin verificar) |  |  |
| 506 | GEA 184 mec. | 3-500-120_deflection_roller | 3-500-120_deflection_roller | — | — | — | 4 | 1 | 0 | 0 | 201 | pendiente (escala sin verificar) |  |  |
| 507 | GEA 184 mec. | 5-560_valve_block | 5-560_valve_block | — | — | — | 20 | 1 | 0 | 1 | 300 | pendiente (escala sin verificar) |  |  |
| 508 | GEA 184 mec. | 8-460_roll | 8-460_roll | — | — | — | 7 | 1 | 0 | 0 | 354 | pendiente (escala sin verificar) |  |  |
| 509 | GEA 184 mec. | 8-520-20_roll | 8-520-20_roll | — | — | — | 7 | 1 | 0 | 0 | 367 | pendiente (escala sin verificar) |  |  |
| 510 | GEA 184 mec. | 8-521_film_brake | 8-521_film_brake | — | — | — | 10 | 1 | 0 | 1 | 369 | pendiente (escala sin verificar) |  |  |
| 511 | GEA 184 mec. | 10-560_valve_block | 10-560_valve_block | — | — | — | 10 | 1 | 0 | 1 | 456 | pendiente (escala sin verificar) |  |  |
| 512 | GEA 184 mec. | 10-560-20_valve_block | 10-560-20_valve_block | — | — | — | 8 | 1 | 0 | 1 | 458 | pendiente (escala sin verificar) |  |  |
| 513 | GEA 184 mec. | 10-560-30_valve_block | 10-560-30_valve_block | — | — | — | 7 | 1 | 0 | 1 | 464 | pendiente (escala sin verificar) |  |  |
| 514 | GEA 184 mec. | 10-760_manifold | 10-760_manifold | — | — | — | 7 | 1 | 0 | 0 | 484 | pendiente (escala sin verificar) |  |  |
| 515 | GEA 184 herr. | 10-10-160_sealing_tool | 10-10-160_sealing_tool | — | — | — | 37 | 1 | 1 | 1 | 36 | pendiente (escala sin verificar) |  |  |
| 516 | GEA 184 herr. | 10-10-161_sealing_tool | 10-10-161_sealing_tool | — | — | — | 37 | 1 | 1 | 1 | 58 | pendiente (escala sin verificar) |  |  |
| 517 | GEA 184 herr. | 10-10-170_connecting_set | 10-10-170_connecting_set | — | — | — | 14 | 3 | 1 | 1 | 78 | pendiente (escala sin verificar) |  |  |
| 518 | GEA 184 herr. | 10-10-110_sealing_form | 10-10-110_sealing_form | — | — | — | 17 | 1 | 0 | 1 | 34 | pendiente (escala sin verificar) |  |  |
| 519 | GEA 184 herr. | 10-20-150_seal_support_frame | 10-20-150_seal_support_frame | — | — | — | 4 | 1 | 1 | 0 | 92 | pendiente (escala sin verificar) |  |  |
| 520 | GEA 184 herr. | 10-10-20_lower_part,_format | 10-10-20_lower_part,_format | — | — | — | 15 | 1 | 0 | 1 | 24 | pendiente (escala sin verificar) |  |  |
| 521 | GEA 184 herr. | 10-10-50_deep_draw_lid | 10-10-50_deep_draw_lid | — | — | — | 19 | 1 | 0 | 1 | 28 | pendiente (escala sin verificar) |  |  |
| 522 | GEA 184 herr. | 10-10-15_retainer | 10-10-15_retainer | — | — | — | 10 | 1 | 0 | 1 | 22 | pendiente (escala sin verificar) |  |  |
| 523 | GEA 184 herr. | 10-10-160-100_pressure_plate | 10-10-160-100_pressure_plate | — | — | — | 5 | 1 | 0 | 1 | 41 | pendiente (escala sin verificar) |  |  |
| 524 | GEA 184 herr. | 10-10-160-380-10_hinge | 10-10-160-380-10_hinge | — | — | — | 9 | 1 | 0 | 1 | 52 | pendiente (escala sin verificar) |  |  |
| 525 | GEA 184 herr. | 10-10-160-380-20_hinge | 10-10-160-380-20_hinge | — | — | — | 10 | 1 | 0 | 1 | 54 | pendiente (escala sin verificar) |  |  |
| 526 | GEA 184 herr. | 10-10-161-100_pressure_plate | 10-10-161-100_pressure_plate | — | — | — | 5 | 1 | 0 | 1 | 63 | pendiente (escala sin verificar) |  |  |
| 527 | GEA 184 herr. | 10-10-161-380-10_hinge | 10-10-161-380-10_hinge | — | — | — | 9 | 1 | 0 | 1 | 72 | pendiente (escala sin verificar) |  |  |
| 528 | GEA 184 herr. | 10-10-161-380-20_hinge | 10-10-161-380-20_hinge | — | — | — | 10 | 1 | 0 | 1 | 74 | pendiente (escala sin verificar) |  |  |
| 529 | GEA 108 mec. | 17-10_support_rail | 17-10_support_rail | — | — | — | 10 | 1 | 1 | 1 | 540 | pendiente (escala sin verificar) |  |  |
| 530 | GEA 108 mec. | 8-175_swivel_arm | 8-175_swivel_arm | — | — | — | 40 | 2 | 1 | 1 | 308 | pendiente (escala sin verificar) |  |  |
| 531 | GEA 108 mec. | 1-2200_stay | 1-2200_stay | — | — | — | 10 | 2 | 2 | 1 | 102 | pendiente (escala sin verificar) |  |  |
| 532 | GEA 108 mec. | 1-2201_stay | 1-2201_stay | — | — | — | 10 | 2 | 2 | 1 | 106 | pendiente (escala sin verificar) |  |  |
| 533 | GEA 108 mec. | 3-500-40-20_swivel_arm | 3-500-40-20_swivel_arm | — | — | — | 17 | 2 | 1 | 1 | 161 | pendiente (escala sin verificar) |  |  |
| 534 | GEA 108 mec. | 5-10-10_lifting_device | 5-10-10_lifting_device | — | — | — | 49 | 1 | 0 | 0 | 194 | pendiente (escala sin verificar) |  |  |
| 535 | GEA 108 mec. | 10-10-10_lifting_device | 10-10-10_lifting_device | — | — | — | 49 | 1 | 0 | 0 | 364 | pendiente (escala sin verificar) |  |  |
| 536 | GEA 108 mec. | 18-563-110_assembly | 18-563-110_assembly | — | — | — | 2 | 2 | 2 | 1 | — | pendiente (escala sin verificar) |  |  |
| 537 | GEA 108 mec. | 18-573-110_assembly | 18-573-110_assembly | — | — | — | 2 | 2 | 2 | 1 | — | pendiente (escala sin verificar) |  |  |
| 538 | GEA 108 mec. | 18-700_safety_cover | 18-700_safety_cover | — | — | — | 10 | 2 | 2 | 1 | 606 | pendiente (escala sin verificar) |  |  |
| 539 | GEA 108 mec. | 18-710_protection_hood | 18-710_protection_hood | — | — | — | 9 | 2 | 2 | 1 | 614 | pendiente (escala sin verificar) |  |  |
| 540 | GEA 108 mec. | 18-720_protection_hood | 18-720_protection_hood | — | — | — | 13 | 2 | 2 | 1 | 618 | pendiente (escala sin verificar) |  |  |
| 541 | GEA 108 mec. | 18-730_protection | 18-730_protection | — | — | — | 11 | 2 | 2 | 1 | 622 | pendiente (escala sin verificar) |  |  |
| 542 | GEA 108 mec. | 18-880_safety_cover | 18-880_safety_cover | — | — | — | 6 | 2 | 2 | 1 | 637 | pendiente (escala sin verificar) |  |  |
| 543 | GEA 108 mec. | 3-220_drive | 3-220_drive | — | — | — | 20 | 1 | 1 | 0 | 141 | pendiente (escala sin verificar) |  |  |
| 544 | GEA 108 mec. | 3-230_drive | 3-230_drive | — | — | — | 20 | 1 | 1 | 0 | 143 | pendiente (escala sin verificar) |  |  |
| 545 | GEA 108 mec. | 8-190-200_valve_block | 8-190-200_valve_block | — | — | — | 31 | 1 | 0 | 1 | 318 | pendiente (escala sin verificar) |  |  |
| 546 | GEA 108 mec. | 8-190-420_mounting_plate | 8-190-420_mounting_plate | — | — | — | 52 | 1 | 1 | 1 | 331 | pendiente (escala sin verificar) |  |  |
| 547 | GEA 108 mec. | 15-70_chain_tensioner | 15-70_chain_tensioner | — | — | — | 21 | 2 | 1 | 1 | 485 | pendiente (escala sin verificar) |  |  |
| 548 | GEA 108 mec. | 13_cutting_-_punching | 13_cutting_-_punching | — | — | — | 5 | 1 | 1 | 1 | 420 | pendiente (escala sin verificar) |  |  |
| 549 | GEA 108 mec. | 15-10_casing | 15-10_casing | — | — | — | 61 | 1 | 1 | 1 | 458 | pendiente (escala sin verificar) |  |  |
| 550 | GEA 108 mec. | 22-10_tool | 22-10_tool | — | — | — | 10 | 5 | 0 | 1 | 664 | pendiente (escala sin verificar) |  |  |
| 551 | GEA 108 mec. | 1-2200-50_sensor | 1-2200-50_sensor | — | — | — | 1 | 1 | 1 | 0 | 104 | pendiente (escala sin verificar) |  |  |
| 552 | GEA 108 mec. | 1-2201-50_sensor | 1-2201-50_sensor | — | — | — | 1 | 1 | 1 | 0 | 108 | pendiente (escala sin verificar) |  |  |
| 553 | GEA 108 mec. | 5-10_lifting_device | 5-10_lifting_device | — | — | — | 9 | 1 | 1 | 1 | 192 | pendiente (escala sin verificar) |  |  |
| 554 | GEA 108 mec. | 5-540-40_pneumatic_cylinder | 5-540-40_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 225 | pendiente (escala sin verificar) |  |  |
| 555 | GEA 108 mec. | 5-540-60_pneumatic_cylinder | 5-540-60_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 227 | pendiente (escala sin verificar) |  |  |
| 556 | GEA 108 mec. | 5-560-90_pneumatic_cylinder | 5-560-90_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 235 | pendiente (escala sin verificar) |  |  |
| 557 | GEA 108 mec. | 5-560-100_pneumatic_cylinder | 5-560-100_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 237 | pendiente (escala sin verificar) |  |  |
| 558 | GEA 108 mec. | 8-171_pneumatic | 8-171_pneumatic | — | — | — | 1 | 1 | 1 | 1 | 306 | pendiente (escala sin verificar) |  |  |
| 559 | GEA 108 mec. | 10-10_lifting_device | 10-10_lifting_device | — | — | — | 9 | 1 | 1 | 1 | 362 | pendiente (escala sin verificar) |  |  |
| 560 | GEA 108 mec. | 10-560-20_pneumatic_cylinder | 10-560-20_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 388 | pendiente (escala sin verificar) |  |  |
| 561 | GEA 108 mec. | 10-560-30_pneumatic_cylinder | 10-560-30_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 390 | pendiente (escala sin verificar) |  |  |
| 562 | GEA 108 mec. | 10-565-30_pneumatic_cylinder | 10-565-30_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 396 | pendiente (escala sin verificar) |  |  |
| 563 | GEA 108 mec. | 10-565-40_pneumatic_cylinder | 10-565-40_pneumatic_cylinder | — | — | — | 1 | 1 | 1 | 0 | 398 | pendiente (escala sin verificar) |  |  |
| 564 | GEA 108 mec. | 15-10-570_sensor | 15-10-570_sensor | — | — | — | 1 | 1 | 1 | 0 | 467 | pendiente (escala sin verificar) |  |  |
| 565 | GEA 108 mec. | 16-520_cassette | 16-520_cassette | — | — | — | 33 | 1 | 1 | 1 | 534 | pendiente (escala sin verificar) |  |  |
| 566 | GEA 108 mec. | 18-500_stay | 18-500_stay | — | — | — | 7 | 1 | 1 | 1 | 578 | pendiente (escala sin verificar) |  |  |
| 567 | GEA 108 mec. | 18-500-40_sensor | 18-500-40_sensor | — | — | — | 1 | 1 | 1 | 0 | 580 | pendiente (escala sin verificar) |  |  |
| 568 | GEA 108 mec. | 18-563_door | 18-563_door | — | — | — | 10 | 1 | 1 | 1 | 592 | pendiente (escala sin verificar) |  |  |
| 569 | GEA 108 mec. | 18-573_door | 18-573_door | — | — | — | 10 | 1 | 1 | 1 | 597 | pendiente (escala sin verificar) |  |  |
| 570 | GEA 108 mec. | 18-700-50_sensor | 18-700-50_sensor | — | — | — | 1 | 1 | 1 | 0 | 608 | pendiente (escala sin verificar) |  |  |
| 571 | GEA 108 mec. | 18-705_rear_wall | 18-705_rear_wall | — | — | — | 6 | 1 | 1 | 1 | 610 | pendiente (escala sin verificar) |  |  |
| 572 | GEA 108 mec. | 18-705-40_sensor | 18-705-40_sensor | — | — | — | 1 | 1 | 1 | 0 | 612 | pendiente (escala sin verificar) |  |  |
| 573 | GEA 108 mec. | 18-710-30_sensor | 18-710-30_sensor | — | — | — | 1 | 1 | 1 | 0 | 616 | pendiente (escala sin verificar) |  |  |
| 574 | GEA 108 mec. | 18-720-50_sensor | 18-720-50_sensor | — | — | — | 1 | 1 | 1 | 0 | 620 | pendiente (escala sin verificar) |  |  |
| 575 | GEA 108 mec. | 18-730-70_sensor | 18-730-70_sensor | — | — | — | 1 | 1 | 1 | 0 | 624 | pendiente (escala sin verificar) |  |  |
| 576 | GEA 108 mec. | 18-735_rear_wall | 18-735_rear_wall | — | — | — | 6 | 1 | 1 | 1 | 626 | pendiente (escala sin verificar) |  |  |
| 577 | GEA 108 mec. | 18-735-40_sensor | 18-735-40_sensor | — | — | — | 1 | 1 | 1 | 0 | 628 | pendiente (escala sin verificar) |  |  |
| 578 | GEA 108 mec. | 18-860_protection_hood | 18-860_protection_hood | — | — | — | 13 | 1 | 1 | 1 | 630 | pendiente (escala sin verificar) |  |  |
| 579 | GEA 108 mec. | 18-880-30_sensor | 18-880-30_sensor | — | — | — | 1 | 1 | 1 | 0 | 639 | pendiente (escala sin verificar) |  |  |
| 580 | GEA 108 mec. | 5-530_basic_equipment | 5-530_basic_equipment | — | — | — | 28 | 1 | 0 | 1 | 216 | pendiente (escala sin verificar) |  |  |
| 581 | GEA 108 mec. | 10-550_basic_equipment | 10-550_basic_equipment | — | — | — | 28 | 1 | 0 | 1 | 379 | pendiente (escala sin verificar) |  |  |
| 582 | GEA 108 mec. | 5-540_valve_block | 5-540_valve_block | — | — | — | 16 | 1 | 0 | 1 | 223 | pendiente (escala sin verificar) |  |  |
| 583 | GEA 108 mec. | 10-560_valve_block | 10-560_valve_block | — | — | — | 20 | 1 | 0 | 1 | 386 | pendiente (escala sin verificar) |  |  |
| 584 | GEA 108 mec. | 15-10-310_track_curve | 15-10-310_track_curve | — | — | — | 6 | 3 | 0 | 0 | 463 | pendiente (escala sin verificar) |  |  |
| 585 | GEA 108 mec. | 15-10-320_track_curve | 15-10-320_track_curve | — | — | — | 6 | 3 | 0 | 0 | 465 | pendiente (escala sin verificar) |  |  |
| 586 | GEA 108 mec. | 15-190-30_conveyor | 15-190-30_conveyor | — | — | — | 18 | 2 | 0 | 1 | 507 | pendiente (escala sin verificar) |  |  |
| 587 | GEA 108 mec. | 3-180_chain_reversing | 3-180_chain_reversing | — | — | — | 6 | 3 | 0 | 0 | 139 | pendiente (escala sin verificar) |  |  |
| 588 | GEA 108 mec. | 4-10-10_connection_unit | 4-10-10_connection_unit | — | — | — | 5 | 1 | 0 | 1 | 173 | pendiente (escala sin verificar) |  |  |
| 589 | GEA 108 mec. | 5-560_valve_block | 5-560_valve_block | — | — | — | 18 | 1 | 0 | 1 | 231 | pendiente (escala sin verificar) |  |  |
| 590 | GEA 108 mec. | 10-565_valve_block | 10-565_valve_block | — | — | — | 17 | 1 | 0 | 1 | 394 | pendiente (escala sin verificar) |  |  |
