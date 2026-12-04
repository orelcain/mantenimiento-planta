# Taller de armado y desarmado — BAADER 142 (plan maestro)

Plan del 04-12-2026. Esta etapa **no construye** el taller: inventaría lo que hay, mapea las herramientas de la máquina contra el catálogo 499, propone la arquitectura y el orden de producción. Mockup con 2 opciones enviado a Orel para su OK.

Meta (Orel): un taller 3D interactivo de la BAADER 142 nueva, fiel ≥ 95 % al catálogo de piezas, para practicar cómo funciona cada herramienta y ubicar repuestos.

## 1. Lo que existe hoy (inventario del 04-12)

| Pieza de trabajo | Dónde | Qué trae | Fidelidad | Estado |
|---|---|---|---|---|
| Taller del excavador «A» (baja, raspa y vuelve a cero) | `C:\Users\orelc\dev\elrobotcarpintero\sandbox\inkworks\ficha\` (kit Inkworks adaptado; `?m=excavador-a`) | Mecanismo animado de 4 fases, 13 globos, deslizador del interruptor (±6 rayas), tabla real/supuesto, cadena con prismas y carro, placa de motores trasera | Piezas 62–99 % según la pieza (prismas 83–86 %, tensor 94,7 %, encoder 66,5 %) | Solo lectura en este plan. NOTA.md con 10 rondas |
| Carro de la grapa de cola (fig. 149) | `C:\Users\orelc\dev\taller-3d\carro-b142\` | `gen_carro.py` → geo.js + layout; tabla por pieza `TABLA_95.md` | Método «eje ≥ 95 % y sobra ≤ 5 % por pieza»: 57 filas cerradas, 3 pasadores estancados en 94,3–94,9 % (arco oculto de la elipse) | En PWA (PR #1520) |
| Dedo palpador (fig. 65) | `C:\Users\orelc\dev\taller-3d\dedo-palpador-b142\` | `gen_dedo.py`, 3 rondas, vista 3D | 100 % (cuerpo, casquillos, eje) | Aprobado por Orel 03-12 |
| Punzón premontado (fig. 57) | `C:\Users\orelc\dev\taller-3d\punzon-b142\` | `gen_punzon.py` | En ronda | **Otra sesión lo está cerrando: no se toca** |
| Pusher Knuro | `C:\Users\orelc\dev\taller-3d\pusher-knuro\` | geo.js | — | Otra máquina, fuera de este plan |
| Herramientas comunes | `C:\Users\orelc\dev\taller-3d\herramientas\` | `lamina.py`, `segs.py`, `circulos.py`, `comparar.py`, `ronda.py`, `superponer.py`, `unwarp.py` | — | Base del método |
| Ficha genérica | `C:\Users\orelc\dev\taller-3d\ficha\` | `pieza.html`, siluetas | — | Visor de una pieza |
| Plan de láminas | `docs/repuestos-3d/PLAN.md` | 309 figuras de la 142, orden por SAP y stock, puerta del 85 % | — | 5 primeras aprobadas 03-12 |
| Vista 3D de Repuestos (PWA) | `apps/pwa/src/data/modelos3d.ts`, `components/repuestos/vista3d/`, `public/modelos3d/*.glb` | 1 GLB por figura con nodo `<pieza>_tinta`; montado/explosionado; variantes; enlace por nº de parte | 7 GLB en `main` (prisma, carro, fig. 103, 105, 82, 83, 87) = 11,3 MB | PR #1519, #1520 y #1522 fusionados; #1524 (placa trasera + ficha «Taller del excavador A» en Aprendizaje, iframe) abierto |
| Despiece 2D por hoja | `scripts/planos/extraer_despiece_142.py`, visor de planos (spec en OneDrive `SPEC_DESPIECE_UI_142.md`) | Hojas SVG del catálogo con posiciones cliqueables | Es la lámina misma | Base para «ver la lámina» desde el 3D |

### Lo que el inventario enseña

1. **Hay dos métricas de fidelidad.** La puerta del PLAN (≥ 85 % de la tinta a ≤ 1 mm) y la del carro (eje ≥ 95 % y sobra ≤ 5 % **por pieza**). La meta del 95 % del taller usa la segunda.
2. **El peso manda la arquitectura.** Una herramienta completa pesa 7–10 MB en GLB con tinta (excavador A delantero 6,8 MB + trasero 2,9 MB). La máquina entera (~300 figuras) no cabe cargada de una vez: hay que cargar por herramienta y mostrar el resto con un modelo liviano.
3. **Las piezas se miden aparte y se montan al final** (regla de Orel del 03-12). El taller solo monta piezas ya cerradas; lo que no está cerrado se ve como caja fantasma rotulada «en preparación», nunca como forma inventada.
4. **Manda el despiece** (regla de Orel del 04-12); los videos sirven solo para el movimiento.

## 2. Herramientas de la BAADER 142 contra el catálogo 499

**Cómo las numera el manual.** El manual 498 (2005, p. 18, «10.5 Herramientas») **no les pone número ni letra**: las nombra por función y las mueve con bielas de mando desde cinco motores paso a paso, SM1 a SM5. Las únicas letras son las de los excavadores A y B. Los interruptores del panel sí son números: 1 = excavador A, 2 = puntero, 3 = corte princesa (aspirador y excavador B). El taller usa el orden del recorrido del pescado como número de estación (1–9), y lo declara como numeración nuestra.

**Cuchilla hendedora.** Es un disco Ø120 × 1 mm, agujero Ø20, afilado 4°50', código **94010405**, 1 por máquina (manual 498, tabla 18, p. 60). En la 499 está como «Cuchilla circular 120/20x1» en el conjunto Messer, fig. 136, p. 395. El manual **no dice qué conjunto la sostiene**. Lo probable es el capítulo 6 «Schlitzmesser» (cuchillo de ranurar con brazo oscilante y cojinete de cuchilla, fig. 54–63, movido por SM2 según los esquemas 841 y 883). Es inferencia: se confirma en la lámina de la fig. 56 antes de modelarla (paso 0).

Fuentes: manual 498 y catálogos 499 (2014) y 835 (2006), en `_CATALOGO_IA/fichas_pdf/baader-142/`. Las fichas `.md` son resúmenes: solo las p. 18, 35 y 60 del manual se cotejaron con la imagen. Las páginas son del PDF 499.

| Est. | Herramienta (manual 498) | Motor | Qué hace | Figuras 499 (pág.) | Hecho hoy |
|---|---|---|---|---|---|
| 1 | Chapaleta medidora de largos | — | Mide el largo al pasar | 12 Medición de longitud (58) | — |
| 2 | Palpador de medición | — | Dos puntas registran contorno y ano | 35 Dispositivo de medición (114), 40 Codificador de ángulo (124), 65 Dedo palpador (177) · *duda: cuál es cuál* | Dedo palpador 100 % |
| 3 | Centraje | SM1 | Dos barras sincronizadas centran el pez | 41 Centraje (126) o 50 Centraje de cuchilla (142) · *duda* | — |
| 4 | Puntero (Stichel / punzón) | — | Penetra en la zona del ano | 57 Punzón premontado (162), 66 Tobera (178) | Punzón en ronda (otra sesión) |
| 5 | Cuchilla hendedora (abridora) | SM2 | Corte con disco | 136 Cuchilla (394), 54 Cuchillo de ranurar (150), 55 Brazo oscilante (154), 56 Cojinete de cuchilla (158), 58 Accionamiento palanca basculante (166), 61 Eje (173), 63 Eje de cuchilla (175) · *portador por confirmar* | — |
| 6 | Aspirador | SM3 | Saca vísceras; corte princesa | 69 Grupo de aspiración (182), 70 Articulación (186), 72 Soporte (194), 76 Válvula de cierre (200), 77 Amortiguador de tracción (204), 78 Accionamiento (208), 102 Cabeza aspirante (276) | — |
| 7 | Excavador B | SM5 | Raspa tras el corte princesa | 88 Raspador B (230), 89 Brazo oscilante B (234), 90 Amortiguador de tracción (236), 91 Accionamiento (240), 107 Barra de tracción (290), 106 Raspador B HK (288) | — |
| 8 | Excavador A | SM4 | Raspa la cavidad abdominal | 81 Raspador A (214), 82 Brazo A (218), 83 Soporte (220), 87 Amortiguador de presión (226), 104 Caja (284), 105 Barra de tracción (286), 103 Raspador A HK (280) | Taller animado + 5 GLB en la PWA; placa trasera en PR #1524 |
| 9 | Guillotina (esófago, neumática) | — | Corta el esófago | **sin figura en la 499** · *duda* | — |
| — | Expulsor (limpieza posterior) | — | Saca el pez limpio | 94 Expulsador (246) | — |

Variantes que no van en el taller base: pez pequeño (fig. 199 cabeza aspirante, 203 gatillo), raspador C (opción CFK/PMK, p. 548) y las «HK» (fig. 103 y 106; el catálogo no dice qué significa HK). La placa HK del A ya está aprobada en la herramienta (decisión del 03-12).

**No son herramientas** (van como base del taller): transporte (carro fig. 149 y 175, cadenas 148 y 160, rodillo 176: ya modelados por la sesión del carro), accionamiento común (fig. 18, 20, 25), bastidor y cubiertas (fig. 3, 108), agua (112, 113, 115), vacío (271, 272, 298), neumática (95, 98), lubricación (117) y eléctrico (cap. 70).

### Dudas que se cierran en la lámina, no se suponen

1. Qué conjunto sostiene la cuchilla hendedora (fig. 56 o 136).
2. Palpador: fig. 35/40 o 65, o las dos (una mide, otra toca).
3. Centraje: fig. 41 o 50.
4. Guillotina: sin figura ni nº de parte en las fuentes. Si no aparece, va como caja fantasma «sin lámina».
5. Contradicción del manual: p. 41 dice SM1 = cuchilla y SM2 = centraje; p. 45, p. 67 y los esquemas eléctricos dicen al revés. Manda el esquema eléctrico.

## 3. Arquitectura del taller único

### Motor: la PWA, sobre el registro que ya existe

El taller vive en la PWA (Aprendizaje, `/aprendizaje/baader-142/taller`), en React Three Fiber, y lee el **mismo registro** `modelos3d.ts` que la ficha de Repuestos. Así el enlace pieza → nº de parte → SAP → stock tiene una sola fuente, y cada pieza que se cierra para Repuestos aparece sola en el taller.

Capa nueva, chica: `talleres3d.ts`.

```ts
interface Herramienta {
  est: number              // 1..9, orden del recorrido (numeración nuestra)
  nombre: string           // «Excavador A» (manual 498)
  nombre499: string        // «Kratzer A / Raspador A»
  motor?: 'SM1'|'SM2'|'SM3'|'SM4'|'SM5'
  figuras: string[]        // ids de MODELOS_3D (uno por figura)
  fantasmas: Fantasma[]    // cajas rotuladas para lo que falta: fig., bbox de la lámina, «en preparación»
  ciclo?: (t: number, ajuste: number) => Record<nodo, Pose>  // cinemática pura, con tests
  montaje: Record<idModelo, Pose>  // dónde va cada figura en la máquina
}
```

- **Cinemática como función pura** `ciclo(t)` en TypeScript, con pruebas (largos de biela constantes, puntos de entrada). El excavador A se porta desde `excavador-a.js` del kit; el kit queda como banco de pruebas y no se toca.
- **Carga por herramienta.** La herramienta elegida carga sus GLB completos con tinta (7–10 MB). Las demás se ven como **silueta liviana** (un GLB «lod» por herramienta, < 300 kB, sin tinta, generado del mismo modelo). Toda la máquina andando cuesta menos que una herramienta en detalle.
- **Despiece enlazado.** Al aislar una herramienta: explosionado por figura (las poses `explosionado` del registro), lista de posiciones con nº de parte, SAP y stock, y salto a la ficha de Repuestos y a la hoja 2D del despiece.
- **Lo que no está cerrado no se inventa.** Una figura sin modelo cerrado es una caja fantasma punteada con su número de figura. Una pieza bajo el 95 % lleva la marca «aprox.» en la lista.

### Fidelidad ≥ 95 %

- **Por pieza:** eje ≥ 95 % y sobra ≤ 5 % contra su lámina (método del carro, `herramientas/ronda.py`). Resortes, roscas, pernos y arandelas, a ojo en la hoja lado a lado.
- **Por herramienta:** % de posiciones cerradas. La insignia de la herramienta muestra ese número («Excavador A · 31/38 piezas ≥ 95 %»).
- **Montaje:** posiciones desde los ejes a trazos de la lámina y las cotas del manual; lo que no está acotado va en la tabla «real y supuesto» de cada herramienta.
- **Movimiento:** solo de manual y video, declarado como tal (los videos son de la Baader antigua: sirven para el movimiento, no para la forma).

## 4. Opciones (mockup)

Mockup: `docs/repuestos-3d/mockup-taller-maestro.html`.

- **A · Línea de proceso.** La máquina en isométrica, las 9 estaciones en el orden del pescado. Abajo, un riel de estaciones (1–9) para elegir; botones «Todas andando» / «Solo esta». La elegida se ve en detalle y las otras en silueta. A la derecha, el panel de despiece con posiciones y SAP.
- **B · Banco por herramienta.** Pestañas arriba, una herramienta sobre el banco a la vez. «Todas» es una grilla de miniaturas animadas. Panel de despiece igual.

**Recomiendo A.** Cumple «ver todas andando» como en la máquina real y enseña dónde está cada repuesto. B es más simple de construir, pero separa las herramientas de su lugar y la grilla de 9 animaciones no dice cómo se coordinan. A puede arrancar con 1 herramienta real y 8 fantasmas, así que no cuesta más al principio.

## 5. Orden de producción

| Paso | Qué | Por qué en este orden | Sale con |
|---|---|---|---|
| 0 | Cerrar las 5 dudas en las láminas (fig. 56, 136, 35/40, 41/50, guillotina) | Nada se modela sobre una suposición | Tabla de la sección 2 sin «duda» |
| 1 | Esqueleto: `talleres3d.ts`, riel, carga por herramienta, fantasmas; transporte (carro y cadena) + excavador A | Todo eso ya existe: el taller anda desde el día 1 con 1 herramienta real | PR con la ruta en Aprendizaje (EN DESARROLLO) |
| 2 | Puntero: fig. 57 (otra sesión) + 65 (hecha) + 66 | Ya en curso; lo usa el palpador | Estación 4 real |
| 3 | Excavador B: fig. 88–91, 107 | Calca el patrón y la cinemática del A | Estación 7 real |
| 4 | Aspirador: fig. 77 (en la cola del PLAN) + 69, 70, 72, 76, 78, 102 | Comparte pistón y cubo con fig. 87 y 90; tiene stock | Estación 6 real |
| 5 | Cuchilla hendedora: fig. 54, 55, 56, 58, 61, 63, 136 | El conjunto con más posiciones con SAP (fig. 56: 32 de 33) | Estación 5 real |
| 6 | Medición y centraje: fig. 12, 35, 40, 41 o 50 | Menos repuestos con stock | Estaciones 1–3 |
| 7 | Expulsor (fig. 94) y guillotina | Fig. 94 es grande (55 pos.); la guillotina depende del paso 0 | Línea completa |

Cada paso = tandas de 3–5 figuras aprobadas por Orel (puerta del PLAN), luego un PR que agrega la herramienta al registro. Antes de mostrarlo a técnicos: `revisor-fisica` y `/sin-tics` a los textos.

Fuera de este plan: no tocar `punzon-b142` (otra sesión) ni el kit `sandbox\inkworks` sin OK de Orel.

## Decisiones

- [propuesta 04-12 #taller] Motor del taller · elegí: PWA (R3F) sobre el registro `modelos3d.ts` + capa `talleres3d.ts` · alternativa: extender el kit Inkworks y embeberlo en iframe (más rápido, pero duplica la geometría y deja el SAP fuera de la app)
- [propuesta 04-12 #taller] Distribución · elegí: A, línea de proceso con riel de estaciones · alternativa: B, banco por herramienta con pestañas
- [propuesta 04-12 #taller] «Todas andando» · elegí: siluetas livianas (LOD) + carga perezosa de la elegida · alternativa: cargar todos los GLB (cientos de MB)
- [propuesta 04-12 #taller] Lo que falta modelar · elegí: caja fantasma punteada con su nº de figura · alternativa: ocultar la estación hasta tenerla
- [propuesta 04-12 #taller] Medida del 95 % · elegí: por pieza (eje ≥ 95, sobra ≤ 5) y la herramienta muestra % de piezas cerradas · alternativa: % de tinta del conjunto a ≤ 1 mm
- [propuesta 04-12 #taller] Numeración de estaciones · elegí: 1–9 en el orden del pescado, declarada nuestra, con el nombre del manual 498 y el de la 499 debajo · alternativa: agrupar por motor SM1–SM5
- [propuesta 04-12 #taller] Orden de producción · elegí: esqueleto con A → puntero → B → aspirador → cuchilla → medición/centraje → expulsor y guillotina · alternativa: orden del recorrido del pescado (1 a 9)
