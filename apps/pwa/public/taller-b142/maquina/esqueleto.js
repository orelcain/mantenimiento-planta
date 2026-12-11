// Esqueleto en mm de la BAADER 142: ÚNICO lugar de las cotas. Cero: piso z = 0, extremo izquierdo del cuerpo a = 0,
// cara delantera b = 0. a = a lo largo (hacia la derecha), b = hacia atrás, z = arriba.
// Cada cota es [valor, fuente]. Fuentes: '498' (dibujo de medidas, manual 2005) · 'lámina' (medido en las isométricas
// del catálogo 499, 2014) · 'catálogo' (cifra escrita en la lista de partes) · 'estimado' · 'planta' (medido en la
// máquina). Si mides algo en planta: cambia el número y pon 'planta'. No hay que tocar código.
const COTAS = {
  largo: [3750, '498'], ancho: [1010, '498'], alto: [1810, '498'],
  // Apoyos: el plano de planta del 498 los acota desde el extremo DERECHO (panel): 293 y 2970.
  apoyoDesdeDerecha1: [2970, '498'], apoyoDesdeDerecha2: [293, '498'],
  apoyoB1: [98, '498'], apoyoB2: [912, '498'],
  // Caja pos. 1 (Fig. 3): tramos separados por las costuras; piso 610 (alzado 498 y pared pos. 5).
  cajaZ0: [610, '498'], cajaB0: [614, 'estimado'], cajaCorte1: [1500, 'estimado'], cajaCorte2: [2750, 'estimado'],
  // Tres cajas (Fig. 4: pos. 7 accionamiento · 6 herramientas · 5 eléctrica); las cinco estaciones van en la de herramientas
  // (barras pos. 3 y 6, Fig. 3 hoja 06). Largos ≈ 1,38 : 1,16 : 1,0 veces el alto en los isométricos. Los 1733 y 2566 del
  // dibujo de medidas del 498 no se atribuyen a las cajas: cortaban la columna del aspirador.
  chapa: [3, 'estimado'],
  // Tapas traseras pos. 23 (1426700101): B846 x H1186 x T35, 5 u., con 4 tirantes pos. 1 (Fig. 108 hojas 02-03: de esquina a
  // esquina de la caja, canto con canto). NO CIERRA: 5 x 846 = 4230 y el cuerpo mide 3750. Se dibujan 5 iguales con paso 750
  // (ESTIMADO). Medir en planta el ancho de una tapa y el largo de la caja.
  tapaCajaB: [846, 'catálogo'], tapaCajaH: [1186, 'catálogo'], tapaCajaT: [35, 'catálogo'], tapaCajaN: [5, 'catálogo'],
  tapaCajaPaso: [750, 'estimado'], tirante: [54, 'lámina'],
  // Cara trasera (trasera-b142.js). traPlacaB: b del cero del marco del excavador (la placa SM queda 214 mm más atrás).
  // Columnas: la del excavador A sale de su modelo; las demás, con paso 225 (video: poleas casi tocándose). Placa 41 y conjunto
  // motriz: lugar estimado. Medir en planta la distancia de cada eje de polea al extremo.
  traPlacaB: [624, 'estimado'], traPaso: [225, 'estimado'], traPlaca41: [1180, 'estimado'], traPar: [2680, 'estimado'], traParDz: [230, 'estimado'],
  // Bisagras y muelles de gas de los capots (Fig. 108 hojas 04/05/11). b, z del anclaje en la tapa RELATIVOS a la bisagra,
  // elegidos para que el recorrido quepa en la carrera A (150 y 250): la lámina no los acota.
  bisagraEntrada: [70, 'estimado'], escuadraZ80: [1480, 'estimado'], escuadraZ82: [1400, 'estimado'],
  ojo80B: [-70, 'estimado'], ojo80Z: [-80, 'estimado'], ojo82B: [-170, 'estimado'], ojo82Z: [-90, 'estimado'],
  // Vigas de piso 19, 20, 21 (Fig. 3 hojas 05-07): dentro del piso de cada tramo.
  vigaB: [700, 'estimado'], vigaAncho: [135, 'lámina'], vigaAlto: [50, 'lámina'], vigaSobrePiso: [25, 'estimado'],
  // Patas (viga de piso transversal) y rueda.
  pataA1: [708, '498'], pataA2: [3385, '498'], pataAncho: [100, '498'], pataZ0: [99, '498'], pataZ1: [186, '498'],
  ruedaA: [630, '498'], ruedaB: [40, 'estimado'], ruedaD: [200, '498'], ruedaZ: [115, '498'], ruedaAncho: [50, 'estimado'],
  pieD: [125, 'lámina'], pieAlto: [18, 'estimado'], vastagoD: [30, 'estimado'],
  // Postes (Fig. 3 hojas 03/04): tubo 100 x 100 delante de la cara de la caja.
  posteB0: [500, 'lámina'], posteLado: [100, 'lámina'], poste1Z: [1693, 'lámina'], poste2Z: [1540, 'lámina'],
  brazoB0: [145, 'lámina'], brazoAlto: [90, 'estimado'],
  // Capots (Fig. 108 hojas 04/05: 30 izquierda, 31 centro, 25 derecha). Largos de sus láminas 109-111.
  bisagraB: [600.6, 'lámina'], bisagraZ: [1810, '498'], capot30A: [62, '498'], capotHolgura: [3, 'estimado'],
  largo30: [830, 'lámina'], largo31: [1335, 'lámina'], largo25: [830, 'lámina'], apertura: [78, '498'],
  // Paredes laterales (Fig. 108 hoja 01). La 5 va a la izquierda del capot 30; la 4 por fuera del extremo derecho del 25.
  paredFondo: [50, 'lámina'], pared5PieZ: [-449, 'lámina'], pared4B: [146, 'estimado'], pared4Z: [592, 'estimado'],
  pared4Ancho: [454, 'lámina'], pared4Alto: [858, 'lámina'], eje8D: [18, 'estimado'], eje8Z1: [490, 'lámina'], eje8Z2: [100, 'lámina'],
  // Armario de salida de cables (volumen), con 2 bisagras y asa: delante de la caja, entre el poste derecho y el extremo.
  armarioA0: [3440, 'estimado'], armarioA1: [3745, 'estimado'], armarioB0: [314, 'estimado'],
  armarioZ0: [710, 'estimado'], armarioZ1: [1695, 'estimado'], armarioBisagraZ1: [800, 'estimado'], armarioBisagraZ2: [1360, 'estimado'], armarioAsaZ: [1150, 'estimado'],
  // Toma de vacío (alzados del 498): eje a 1920 del extremo derecho.
  vacioDesdeDerecha: [1920, '498'], vacioB: [840, '498'],
  // Excavador A con su cadena (pos. 9 y 91), en mm reales (1 u del modelo = 100 mm).
  // cadenaEjeZ: Fig. 146, medido desde el piso de la caja (canto superior del carro ≈ 550 a 585 mm sobre él, menos 83 al eje
  // con el carro asentado sobre el eslabón pos. 36),
  // suponiendo la cadena 357 mm delante de la cara (distancia soporte–carro del modelo): ±100. Coincide con la tapa de la mesa.
  // excavadorA: en la caja del medio (su techo es el de la Fig. 81), a la altura de su agujero con brida (50 % del tramo);
  // que ese sea el agujero del soporte (Fig. 81 pos. 5) NO está confirmado.
  // SIN RESOLVER: la Fig. 146 y las tapas pos. 23 (5 x 846) no cuadran con largo 3750 y caja de 1200 de alto (costura 2).
  cadenaEjeZ: [1087, 'estimado'], excavadorA: [1765, 'estimado'],
  // Lazo de la cadena de transporte. Paso 35 x rodillo 19,6 (Fig. 148); 29 eslabones por tramo y 6 tramos (Fig. 147).
  // Ruedas de 25 dientes (Fig. 19 pos. 5 y Fig. 20 pos. 8). El catálogo las llama «12B-1» (paso 19,05), pero en la Fig. 19
  // miden ≈ 280 ± 15 mm (≈ 4,5 veces el anillo de Ø62 del rodamiento 6206): corresponden a paso 35. MEDIR EN PLANTA el diámetro de una rueda.
  // cadenaPasoMm x eslabones x tramos = largo del lazo; la distancia entre ejes sale de ahí (no se anota).
  // 29 por tramo: eslabón pos. 36 del carro (Fig. 149) + 5 (pos. 2) + 1 acodado + 1 (pos. 4) + 21 (pos. 5).
  // ruedaCadenaA: eje motriz (extremo expulsador). Leído de la ranura de la caja en la Fig. 146 respecto del poste izquierdo,
  // ±150: MEDIR EN PLANTA. El eje loco (mesa) no está medido: sale del largo. Vía de deslizamiento pos. 46: lg 2392,5 (Fig. 3),
  // 215 mm menos que la distancia entre ejes que resulta.
  cadenaPasoMm: [35, 'catálogo'], cadenaEslabonesTramo: [29, 'catálogo'], cadenaTramos: [6, 'catálogo'],
  ruedaCadenaDientes: [25, 'catálogo'], ruedaCadenaA: [417, 'estimado'], viaCadenaLargo: [2392.5, 'catálogo'],
  // Levas pos. 2 y 3 (Fig. 146) en el extremo expulsador, y guías del retorno: radios y separación sin acotar.
  levaR0: [65, 'estimado'], levaR1: [94, 'estimado'], levaB: [68, 'lámina'], guiaRetornoB: [32, 'estimado'],
  // Apertura de las grapas de cola 45/46 (Fig. 149): giran con su excéntrico 20 alrededor del eje vertical de este, movidas por
  // las palancas 21/22 y sus rodillos 10 (radio 28,2 mm del eje) que corren por un tramo RECTO de leva antes de la curva motriz
  // (las curvas 2/3 de la Fig. 146 lo siguen en la media vuelta). Giro puro, sin deslizar el eje (el 20 pasa por un casquillo de
  // la 42). Las dos giran en el MISMO sentido (tijera); en espejo la 45 se mete en la 46. Separación mínima entre las mallas
  // 45 y 46 según el giro (medida en carro-b142-geo.js): 22° → 13,7 mm, 45° → 34,1 mm, 60° → 40,5 mm, 90° → 54,6 mm.
  // levaRectaInicio: eslabones antes de la curva donde empieza la rampa; levaRampa: eslabones que dura la rampa. Sin acotar.
  mordazaGiro: [60, 'estimado'], levaRectaInicio: [6, 'estimado'], levaRampa: [1.5, 'estimado'],
  // Expulsador (manual 498, 10.6 y dib. 10): empuja el pescado fuera de los prismas justo antes de la curva motriz.
  // Knuro: cilindro CRDSNU-32-100 (carrera 100), brida en la cara de la caja. Original (Fig. 94): brazos oscilantes del poste.
  // Knuro rehecho con los videos de planta (11-12). paletaLargo: ≈ 6 prismas (1 cada 70 mm, ±40) en IMG_5368 s 40, donde
  // además se ven 165 px de alto contra 572 de largo (alto aparente ≥ 0,29 del largo, visto en escorzo). En la cámara lenta
  // (142 antigua) el canto cercano de la paleta mide 255-295 px contra ≈ 225 px de carrera (cuadros a 800 px de ancho):
  // alto / carrera ≈ 1,1 con la perspectiva del visor. carrera: del canto bajo en reposo al borde opuesto de los prismas
  // (z 254 a 420); 200 para que el canto bajo, ya metido en la V, termine pasado el ala lejana.
  // paletaBajo/knuroAlto: el canto bajo pasa sobre las alas de los prismas (65,8 mm bajo el vástago, medido en el modelo): no las corta. La lámina dice cilindro CRDSNU-32-100 (carrera 100): NO cuadra; confirmar en planta la placa del cilindro.
  // paletaFrente: canto bajo de la cara de empuje en z del modelo, justo fuera de los prismas. paletaBajo: canto bajo sobre
  // el eje del pescado. knuroAlto: eje del vástago sobre el eje del pescado (cerca de media altura de la paleta). knuroCorrido: centro
  // de la paleta respecto del pescado al salir. horquillaLargo: desde la pared hasta justo detrás de la paleta en reposo.
  // chapaletaSobreEje (Original): canto bajo de las chapaletas sobre el eje del pescado. Golpe: de 0 a golpeEmpuje eslabones
  // después de soltar el pescado, vuelve entre golpeVuelta0 y golpeVuelta1.
  expulsorCarrera: [200, 'estimado'], expulsorBrazo: [300, 'estimado'], expulsorGiro: [22, 'estimado'], expulsorLargo: [450, 'lámina'],
  paletaLargo: [440, 'estimado'], paletaAlto: [130, 'estimado'], paletaBorde: [12, 'estimado'], paletaFrente: [245, 'estimado'],
  paletaBajo: [-43, 'estimado'], horquillaLargo: [205, 'estimado'],
  knuroAlto: [12, 'estimado'], knuroCorrido: [-50, 'estimado'], chapaletaSobreEje: [-10, 'estimado'],
  golpeEmpuje: [2, 'estimado'], golpeVuelta0: [3, 'estimado'], golpeVuelta1: [5.5, 'estimado'],
  // inclinación de reposo de la paleta del Knuro (grados; borde superior hacia la pared). Video: expulsor_camara_lenta.jpg.
  expulsorInclina: [20, 'estimado'],
  // Cinta exterior (equipo especial del manual), volumen simple: borde interior desde la cadena, ancho y caída.
  cintaDesdeCadena: [120, 'estimado'], cintaAncho: [350, 'estimado'], cintaCaida: [320, 'estimado'],
};

export const FUENTES = Object.fromEntries(Object.entries(COTAS).map(([k, v]) => [k, v[1]]));
export const E = Object.fromEntries(Object.entries(COTAS).map(([k, v]) => [k, v[0]]));

/** Techo de cada capot en el marco de su modelo [b0, z0, b1, z1]; (b1, z1) es el canto de la bisagra. */
export const TECHO = { 30: [72, 701.5, 600.6, 748.5], 31: [66, 705, 596.3, 752.5], 25: [72, 701.5, 600.6, 748.5] };

/** Origen (a, b, z) de cada capot: su canto trasero cae en la línea de bisagra común. */
export function capots() {
  const a30 = E.capot30A, a31 = a30 + E.largo30 + E.capotHolgura, a25 = a31 + E.largo31 + E.capotHolgura;
  const o = (id, a, L) => ({ id, a, L, b: E.bisagraB - TECHO[id][2], z: E.bisagraZ - TECHO[id][3] });
  return { 30: o(30, a30, E.largo30), 31: o(31, a31, E.largo31), 25: o(25, a25, E.largo25) };
}

/** Piezas macizas rectas [nombre, a0, a1, b0, b1, z0, z1]. Las dibuja index.html y las usa el chequeo de solape. */
export function solidos() {
  const s = [], t = E.chapa, W = E.ancho;
  const cortes = [0, E.cajaCorte1, E.cajaCorte2, E.largo];
  for (let i = 0; i < 3; i++) {          // caja pos. 1: la cara trasera son las tapas pos. 23 (index.html)
    const a0 = cortes[i] + 1, a1 = cortes[i + 1] - 1;
    const Wc = W - E.tapaCajaT;          // atrás cierran las tapas pos. 23
    s.push(['caja frente', a0, a1, E.cajaB0, E.cajaB0 + t, E.cajaZ0, E.alto], ['caja techo', a0, a1, E.cajaB0, Wc, E.alto - t, E.alto],
      ['caja piso', a0, a1, E.cajaB0, Wc, E.cajaZ0, E.cajaZ0 + t], ['caja costado', a0, a0 + t, E.cajaB0, Wc, E.cajaZ0, E.alto],
      ['caja costado', a1 - t, a1, E.cajaB0, Wc, E.cajaZ0, E.alto]);
    const z = E.cajaZ0 + E.vigaSobrePiso;
    s.push([`viga ${19 + i}`, a0 + 20, a1 - 20, E.vigaB, E.vigaB + E.vigaAncho, z, z + E.vigaAlto]);
  }
  for (const [a, zt] of [[E.pataA1, E.poste1Z], [E.pataA2, E.poste2Z]]) {
    const h = E.pataAncho / 2;
    s.push(['pata', a - h, a + h, 0, W, E.pataZ0, E.pataZ1],
      ['poste', a - E.posteLado / 2, a + E.posteLado / 2, E.posteB0, E.posteB0 + E.posteLado, E.pataZ1, zt]);
  }
  s.push(['brazo', E.pataA2 - 50, E.pataA2 + 50, E.brazoB0, E.posteB0, E.poste2Z - E.brazoAlto, E.poste2Z]);
  const c = capots(), fin25 = c[25].a + c[25].L;
  s.push(['pared 4', fin25, fin25 + E.paredFondo, E.pared4B, E.pared4B + E.pared4Ancho, E.pared4Z, E.pared4Z + E.pared4Alto]);
  s.push(['armario', E.armarioA0, E.armarioA1, E.armarioB0, E.cajaB0, E.armarioZ0, E.armarioZ1]);
  return s;
}

/** Calce del resto de la escena (calcada de la Fig. 2, en sus unidades) con el esqueleto: una sola escala y traslación.
 *  Cada punto: píxel de la lámina [sx, sy], y z (profundidad) o Y (altura) de la escena vieja ↔ (a, b, z) en mm. */
export const CALCE = [
  { px: [935, 828], z: 6, mm: [3500, 0, 1683] },      // panel de control (alzado 498)
  { px: [215, 835], Y: -870, mm: [780, 98, 0] },      // pata izquierda
  { px: [895, 1230], Y: -870, mm: [3457, 98, 0] },    // patas derechas
  { px: [1078, 1125], Y: -870, mm: [3457, 912, 0] },
];
