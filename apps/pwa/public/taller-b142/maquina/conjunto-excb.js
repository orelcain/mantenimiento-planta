import { lamina } from './lamina.js';
import { pasoAPaso } from './pasoapaso.js';
// Piloto de despiece: «Motor paso a paso del excavador B» (SM5). Se ve solo, se saca, se explota y se arma; al tocar una pieza
// sale posición, nº de parte, nombre y SAP. Base: catálogo 499, Fig. 18, 23, 25, 27 (hojas 1 y 2), 28, 29 y 34.
// Las piezas calcadas son copias de la estación de trasera-b142.js; la tornillería suelta se dibuja aquí con las medidas del nombre.
// «Cómo se desarma» es un paso a paso visual con el módulo reutilizable pasoapaso.js (ver su cabecera y manual499/METODO_DESPIECE.md).
// SOLO datos del catálogo: nada de stock, precios ni movimientos (los datos SAP en vivo se conectarán dentro de la PWA).

// Cruce por nº de parte con repuestos_baader142.json y _CATALOGO_REPUESTOS_SAP_BAADER142.md: coincide solo el interruptor (11-12-2026).
// Códigos SAP: Maestro de Repuestos (INVENTARIO, hoja «Buscar»), solo código y descripción SAP; sin stock, precios ni movimientos.
const SAPJ = await (await fetch('./sap-b142.json')).json();
const SAP = new Proxy({}, { get: (_, k) => { const e = (SAPJ.b142[k] || SAPJ.otras[k] || [])[0]; if (e) return e[0] + ' · ' + e[1] + (SAPJ.b142[k] ? '' : ' (en ' + e[2] + ')'); const d = (SAPJ.porDesc[k] || [])[0]; return d ? 'POSIBLE (dudoso): ' + d[0] + ' · «' + d[1] + '», registrado en la fila de ' + d[3] : undefined; } });

// clave: [pos, nº de parte, nombre del manual, figura, cantidad en esta estación, nota]
const D = {
  p4: ['4', '1420204004', 'Placa', '27', 1, 'Trozo de la placa SM 40, translúcido y de referencia. Contorno ESTIMADO'],
  p43: ['43', '1420202020', 'Segmento dentado HTD B P130-5M-25', '18 y 25', 1],
  p21: ['11 (Fig. 30)', '42303107', 'Interruptor de proximidad inductivo (ifm IFT203)', '30 y 27 pos. 21', 1, 'La preinstalación 1427000402 (pos. 21) trae 3; que uno sea de esta estación es DEDUCIDO y su sitio en la placa ESTIMADO. El cable se pide aparte'],
  p21c: ['10 (Fig. 30)', '42900053', 'Caja de cable M12x1', '30', 1, 'En la lista SAP hay «Cable M12 (patch)» 3300103402, sin nº de parte: confirmar'],
  p43c: ['2 (Fig. 25)', '1420202025', 'Casquillo (Buchse 20)', '25', 1],
  p45: ['45 + 46', '30835551 / 31800105', 'Tornillo cilíndrico M10x50 + arandela 10,5x20x2', '18', 2],
  p44: ['44', '37750011', 'Correa dentada HTD 800-5M-25', '18', 1, 'En la lista SAP de planta hay «Correa 800 5M 25 mm (baader nuevas)» 3300084243, pero SIN nº de parte: confirmar antes de pedir con ese código'],
  p81: ['81', '37750003', 'Correa dentada HTD 450-5M-09', '18 hoja 03', 1],
  p72: ['72', '1420204010', 'Segmento dentado HTD BB P28-5M-09', '18 hoja 03', 1],
  p73: ['73 + 74', '30810520 / 31800053', 'Tornillo hexagonal M5x20 + arandela 5,3x10x1', '18 hoja 03', 2],
  p75: ['75', '1420204011', 'Segmento dentado HTD P42-5M-09', '18 hoja 03', 1],
  p76: ['76', '1420204012', 'Cubo fijador (del encoder)', '18 hoja 03', 1],
  p77: ['77', '30835524', 'Tornillo cilíndrico M6x20', '18 hoja 03', 1, 'Orientación ESTIMADA'],
  p78: ['1 (Fig. 34)', '44600581', 'Transductor giratorio, incremental (encoder)', '34 y 18 hoja 03', 1, 'En la Fig. 18 aparece como pos. 78, dentro de la preinstalación 1427400402'],
  p79: ['79', '30810412', 'Tornillo hexagonal M4x12', '18 hoja 03', 3],
  p80: ['80', '31800043', 'Arandela 4,3x9x0,8', '18 hoja 03', 3],
  p70: ['70', '1420204013', 'Soporte (del encoder)', '18 hoja 03', 1, 'La lámina usa 70 o 71 según la estación; que el excavador B lleve el 70 es ESTIMADO. Sus tornillos a la placa no tienen posición en la lámina y no se dibujan'],
  p9: ['9', '41702013', 'Motor paso a paso 1,8 grado', '27 hoja 01', 1, 'Motor comprado: ninguna lámina del catálogo desglosa su interior, así que no se abre'],
  p29: ['29', '30810830', 'Tornillo hexagonal M8x30', '27 hoja 01', 4],
  p30: ['30', '31800084', 'Arandela 8,4x16x1,6', '27 hoja 01', 8, '4 bajo la cabeza del tornillo 29 y 4 bajo la tuerca 31'],
  p31: ['31', '20600080', 'Tuerca hexagonal M8', '27 hoja 01', 4],
  p8: ['8', '1761304008', 'Cubo fijador, completo (piñón con cubo de apriete)', '27 y 23', 1],
  p8p: ['3 (Fig. 23)', '32810045', 'Pasador estriado 4x10', '23', 1],
  p25: ['25', '30835533', 'Tornillo cilíndrico M8x20', '27 hoja 01', 1, 'Posición en el cubo ESTIMADA'],
  p10: ['4 (Fig. 28)', '1761304015', 'Cojinete de brida 52/99x92', '28', 1, 'Cuerpo del soporte premontado 1420210000 (pos. 10 de la Fig. 27)'],
  e1: ['1 (Fig. 28)', '1420210001', 'Eje', '28 y 29', 1, 'Largos ESTIMADOS'],
  c2: ['2 (Fig. 29)', '31836622', 'Muelle de ajuste (chaveta) A6x6x22', '29', 1, 'En qué extremo va cada chaveta es deducido del dibujo'],
  c3: ['3 (Fig. 29)', '31836636', 'Muelle de ajuste (chaveta) A6x6x36', '29', 1, 'En qué extremo va cada chaveta es deducido del dibujo'],
  e3: ['3 (Fig. 28)', '1420210003', 'Anillo distanciador 25,2/35x12', '28', 1, 'Va del lado del plato (deducido del orden de la lámina)'],
  rb: ['5 (Fig. 28)', '33136205', 'Rodamiento de bolas S6205-2RS, lado plato', '28', 1],
  ra: ['5 (Fig. 28)', '33136205', 'Rodamiento de bolas S6205-2RS, lado palanca', '28', 1],
  s6: ['6 (Fig. 28)', '31850251', 'Anillo de retención 25x1,2 (seeger de eje)', '28', 1],
  s7: ['7 (Fig. 28)', '31860522', 'Anillo de retención 52x2 (seeger de alojamiento)', '28', 1],
  p34: ['34', '30810820', 'Tornillo hexagonal M8x20', '27 hoja 01', 4],
  p35: ['35', '31800084', 'Arandela 8,4x16x1,6', '27 hoja 01', 4],
  p14: ['14', '1420210002', 'Palanca 20/30x120', '27 hoja 01', 1],
  p12: ['12', '1420210004', 'Tornillo de tope M10x40', '27 hoja 01', 2],
  p13: ['13', '20600100', 'Tuerca hexagonal M10', '27 hoja 01', 2],
  p23: ['23', '30835547', 'Tornillo cilíndrico M10x30', '27 hoja 01', 1],
  p7: ['7', '1761304019', 'Brazo oscilante (tensor)', '27 hoja 01', 1],
  p36: ['36', '30810830', 'Tornillo hexagonal M8x30 (giro del tensor)', '27 hoja 01', 1],
  p37: ['37', '31800084', 'Arandela 8,4x16x1,6', '27 hoja 01', 2],
  p38: ['38', '30831008', 'Tuerca hexagonal M8', '27 hoja 01', 1],
  p39: ['39', '31801008', 'Arandela 8,4x24x2', '27 hoja 01', 1],
  p40: ['40', '30810815', 'Tornillo hexagonal M8x16 (apriete en la ranura)', '27 hoja 01', 1],
  p41: ['41', '30811245', 'Tornillo hexagonal M12x45 (eje del rodillo)', '27 hoja 01', 1],
  p42: ['42', '31800130', 'Arandela 13x24x2,5', '27 hoja 01', 3],
  p48: ['48', '33136201', 'Rodamiento de bolas S6201-2RS (rodillo tensor)', '27 hoja 01', 3],
};

// Orden de desarme DEDUCIDO de las láminas (de afuera hacia adentro). El catálogo de partes no trae procedimiento.
// Formato del módulo pasoapaso.js: texto (lista), corto (una línea), piezas que salen, herramienta (medida deducida del tamaño del tornillo:
// hexagonal M4→7, M5→8, M8→13, M10→16/17, M12→19 mm; cilíndrico con hueco allen M6→5, M8→6, M10→8 mm; el catálogo no la trae).
const PASOS = [
  { texto: 'Antes de tocar: detener, cortar y bloquear la energía. Retirar la tapa trasera (pos. 23 de la Fig. 108).', corto: 'Detener, cortar y bloquear la energía; sacar la tapa.', piezas: [] },
  { texto: 'Correa del encoder: aflojar el soporte 70 y sacar la correa 81 (es la más externa).', corto: 'Sacar la correa 81 del encoder (la más externa).', piezas: ['p81'],
    herramienta: { tipo: 'manual', nombre: 'A mano', k: 'p81', sobre: 'correa 81, sin herramienta' } },
  { texto: 'Destensar: aflojar el tornillo 40 de la ranura y el 36 del giro; sacar la correa 44. Desenchufar la caja de cable del interruptor (se saca solo si se cambia).', corto: 'Aflojar el tornillo 40 y sacar la correa 44.', piezas: ['p40', 'p39', 'p44', 'p21c', 'p21'],
    herramienta: { tipo: 'llave', medida: '13 mm', k: 'p40', sobre: 'tornillo 40 (M8)' } },
  { texto: 'Polea P28: sacar los tornillos 73 con arandelas 74 y la polea 72.', corto: 'Sacar los tornillos 73 y la polea P28.', piezas: ['p73', 'p72'],
    herramienta: { tipo: 'llave', medida: '8 mm', k: 'p73', sobre: 'tornillos 73 (M5)' } },
  { texto: 'Piñón: aflojar el 25 y extraer el cubo 8 del eje del motor (cuidar el pasador 4x10).', corto: 'Aflojar el tornillo 25 y sacar el piñón.', piezas: ['p25', 'p8', 'p8p'],
    herramienta: { tipo: 'allen', medida: '6 mm', k: 'p25', sobre: 'tornillo 25 (M8)' } },
  { texto: 'Motor: sujetarlo, sacar tuercas 31, arandelas 30 y tornillos 29, y retirarlo por el lado de adentro.', corto: 'Sujetar el motor y sacar tuercas y tornillos 29.', piezas: ['p31', 'p30', 'p29', 'p9'],
    herramienta: { tipo: 'llave', medida: '13 mm', k: 'p29', sobre: 'tornillos 29 y tuercas 31 (M8)' } },
  { texto: 'Plato: aflojar los 2 tornillos 45 y sacar el plato P130 del eje.', corto: 'Aflojar los 2 tornillos 45 y sacar el plato.', piezas: ['p45', 'p43', 'p43c'],
    herramienta: { tipo: 'allen', medida: '8 mm', k: 'p45', sobre: 'tornillos 45 (M10)' } },
  { texto: 'Palanca: marcar su posición, aflojar el 23 y sacarla con sus topes 12 y tuercas 13.', corto: 'Marcar la palanca, aflojar el 23 y sacarla.', piezas: ['p23', 'p14', 'p12', 'p13'],
    herramienta: { tipo: 'allen', medida: '8 mm', k: 'p23', sobre: 'tornillo 23 (M10)' } },
  { texto: 'Encoder: aflojar 77 y sacar cubo 76 y polea 75; sacar 79 y 80, el encoder y el soporte 70.', corto: 'Sacar cubo, polea, encoder y su soporte 70.', piezas: ['p77', 'p76', 'p75', 'p79', 'p80', 'p78', 'p70'],
    herramienta: [{ tipo: 'allen', medida: '5 mm', k: 'p77', sobre: 'tornillo 77 (M6)' }, { tipo: 'llave', medida: '7 mm', k: 'p79', hijo: 0, sobre: 'tornillos 79 (M4)' }] },
  { texto: 'Tensor: sacar tuerca 38, arandelas 37 y tornillo 36; el brazo 7 sale con su rodillo (41, 42, 48).', corto: 'Sacar el tornillo 36 y retirar el brazo con su rodillo.', piezas: ['p38', 'p37', 'p36', 'p7', 'p41', 'p42', 'p48'],
    herramienta: [{ tipo: 'llave', medida: '13 mm', k: 'p36', sobre: 'tornillo 36 y tuerca 38 (M8)' }, { tipo: 'llave', medida: '19 mm', k: 'p41', sobre: 'tornillo 41 (M12)' }] },
  { texto: 'Soporte de eje: sacar los 4 tornillos 34 con arandelas 35 y retirar el soporte con su eje.', corto: 'Sacar los 4 tornillos 34 y retirar el soporte.', piezas: ['p34', 'p35', 'p10', 'e1', 'e3', 'rb', 'ra', 's6', 's7', 'c2', 'c3'], dist: { p10: 1.4, e1: 1.4, e3: 1.4, rb: 1.4, ra: 1.4, s6: 1.4, s7: 1.4, c2: 1.4, c3: 1.4 },   // el soporte sale como unidad, con su eje, rodamientos y seguros
    herramienta: { tipo: 'llave', medida: '13 mm', k: 'p34', hijo: 0, sobre: 'tornillos 34 (M8, ×4)' } },
  { texto: 'Armado: en orden inverso. Alinear piñón y plato, tensar con el 40 y volver a referenciar motor y encoder antes de producir.', corto: 'Armar en orden inverso (Retroceder) y referenciar.', piezas: [] },
];

const RODAMIENTOS = [
  ['Soporte de eje: 2 × S6205-2RS (33136205)', [
    'Sacar el soporte de la máquina (pasos 1 a 3, 7, 8 y 11) y llevarlo al banco.',
    'Retirar chavetas, anillo distanciador 3 y los seeger del lado de la palanca: primero el 52x2 (pos. 7) y después el 25x1,2 (pos. 6).',
    'Sacar el eje con prensa, sin golpear la punta; extraer cada rodamiento (pos. 5) con extractor.',
    'Montar los nuevos empujando solo por el aro que entra apretado; reponer seeger (que asienten en su ranura) y distanciador. Girar a mano: suave y sin juego.',
  ], ['s7', 's6', 'ra', 'rb', 'e3']],
  ['Rodillo tensor: 3 × S6201-2RS (33136201)', [
    'Correa destensada y fuera (pasos 1 a 3).',
    'Sacar el tornillo 41, anotar el orden de las arandelas 42 y sacar los 3 rodamientos 48. No hace falta desmontar el brazo.',
    'Montar los 3 nuevos con las arandelas en el mismo orden y apretar el 41.',
  ], ['p41', 'p42', 'p48']],
];

export function conjuntoExcB({ THREE, kit, scene, tras, desp, cam, ctl, ir, getAlto, canvas }) {
  const base = tras.conjuntos.find((c) => c.nombre.startsWith('Excavador B'));
  const m = base.piezas[0][0].parent;                       // marco de la estación (1 u = 100 mm; +z hacia adentro de la máquina)
  const U = Math.abs(m.scale.x), M = kit.M;
  m.updateWorldMatrix(true, true);
  const inv = m.matrixWorld.clone().invert();
  const G = new THREE.Group(); G.position.copy(m.position); G.quaternion.copy(m.quaternion); G.scale.copy(m.scale); G.visible = false; scene.add(G);

  const piezas = [];   // { k, g, d }
  const pieza = (k, d, ...hijos) => { const g = new THREE.Group(); g.userData.excb = k; g.add(...hijos); G.add(g); piezas.push({ k, g, d }); };
  const copia = (o) => { const c = o.clone(true); inv.clone().multiply(o.matrixWorld).decompose(c.position, c.quaternion, c.scale); return c; };
  const de = (nombre) => { let o; m.traverse((x) => { if (x.name === nombre) o = x; }); if (!o) throw new Error('conjunto excB: falta ' + nombre); return copia(o); };
  const correa = (pos) => { let o; m.traverse((x) => { if (x.userData.trasera?.nombre.startsWith(pos + ' · ')) o = x; }); const c = copia(o); while (c.children.length > 1) c.remove(c.children[1]); return c; };   // sin las marcas de giro

  // ── tornillería (eje en z; h = hacia dónde queda la cabeza)
  const raya = new THREE.LineBasicMaterial({ color: 0x333c4e, transparent: true, opacity: .7 });
  const solido = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), raya)); return o; };
  const cil = (r, l, seg = 24) => new THREE.CylinderGeometry(r, r, l, seg).rotateX(Math.PI / 2);
  const hexForma = (r) => Array.from({ length: 6 }, (_, i) => new THREE.Vector2(r * Math.cos(i * Math.PI / 3), r * Math.sin(i * Math.PI / 3)));
  const aro = (forma, ri, t) => { forma.holes.push(new THREE.Path().absarc(0, 0, ri, 0, Math.PI * 2, true)); return new THREE.ExtrudeGeometry(forma, { depth: t, bevelEnabled: false, curveSegments: 20 }); };
  const arandela = (x, y, z0, ri, ro, t) => { const s = new THREE.Shape(); s.absarc(0, 0, ro, 0, Math.PI * 2); return solido(aro(s, ri, t), M.alloy, x, y, z0); };
  const tuerca = (x, y, z0, ri, r, t) => solido(aro(new THREE.Shape(hexForma(r)), ri, t), M.steel, x, y, z0);
  const tornillo = (x, y, z, h, { d, r, alto, largo, allen }) => {
    const g = new THREE.Group(); g.position.set(x, y, z);
    g.add(solido(cil(r, alto, allen ? 24 : 6), allen ? M.dark : M.steel, 0, 0, h * alto / 2), solido(cil(d / 2, largo, 16), M.steel, 0, 0, -h * largo / 2));
    if (allen) g.add(solido(cil(r * .55, .006, 6), M.alloy, 0, 0, h * (alto + .004)));
    return g;
  };
  const M8 = { d: .08, r: .075, alto: .055 };
  const arA = (x, y, z0) => arandela(x, y, z0, .042, .08, .016);
  const chaveta = (largo, z) => {
    const w = .06, s = new THREE.Shape(), a = largo / 2 - w / 2;
    s.absarc(a, 0, w / 2, -Math.PI / 2, Math.PI / 2); s.absarc(-a, 0, w / 2, Math.PI / 2, 3 * Math.PI / 2);
    const geo = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).rotateY(Math.PI / 2);   // largo a lo largo de z
    geo.center(); return solido(geo, M.dark, 0, .115, z);
  };

  // ── Placa (referencia): detrás de las bridas del soporte y del motor, con sus pasos
  {
    const s = new THREE.Shape([[-1.5, -2.85], [1.1, -2.85], [1.1, .75], [-1.5, .75]].map((v) => new THREE.Vector2(...v)));
    const h = (x, y, r) => s.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
    h(0, 0, .34); h(0, -1.83, .32); h(-.785, -2.30, .045); h(-.98, -1.215, .045);
    for (const [x, y] of [[.41, 0], [-.41, 0], [0, .41], [0, -.41]]) h(x, y, .045);
    for (const [x, y] of [[0, -1.185], [0, -2.475], [.645, -1.83], [-.645, -1.83]]) h(x, y, .045);
    h(.75, -.75, .065);
    const vidrio = new THREE.MeshBasicMaterial({ color: 0x8fb4e8, transparent: true, opacity: .16, depthWrite: false, side: THREE.DoubleSide });
    pieza('p4', 0, solido(new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }), vidrio, 0, 0, -2.17));
  }

  // ── Eje del plato (de atrás hacia adelante)
  pieza('p45', -4.4, de('polea130:tornillo1'), de('polea130:tornillo2'));
  pieza('p43c', -4.1, de('polea130:casquillo20'));
  pieza('p43', -3.4, de('polea130:polea'));
  const e3 = de('lager10:distanciador'); e3.position.z -= .27;   // por fuera del rodamiento, como el orden de la Fig. 28
  pieza('e3', -2.75, e3);
  pieza('rb', -2.3, de('lager10:rodamiento_b'));
  pieza('e1', -1.4, de('lager10:eje'));
  pieza('c3', -1.4, chaveta(.36, -2.4));
  pieza('c2', -1.4, chaveta(.22, -1.08));
  pieza('p10', 0, de('lager10:cuerpo'));
  pieza('ra', .8, de('lager10:rodamiento_a'));
  pieza('s6', 1.4, de('lager10:seguro25'));
  pieza('s7', 1.9, de('lager10:seguro52'));
  pieza('p14', 2.9, de('palanca14:palanca'));
  pieza('p23', 3.4, de('palanca14:tornillo23'));
  pieza('p13', 3.4, de('palanca14:tuerca_arriba'), de('palanca14:tuerca_abajo'));
  pieza('p12', 3.9, de('palanca14:tope_arriba'), de('palanca14:tope_abajo'));
  const f4 = [[.41, 0], [-.41, 0], [0, .41], [0, -.41]];
  pieza('p35', -.15, ...f4.map(([x, y]) => arA(x, y, -2.186)));
  pieza('p34', -.4, ...f4.map(([x, y]) => tornillo(x, y, -2.186, -1, { ...M8, largo: .2 })));

  // ── Correas
  pieza('p44', -5.2, correa('44'));
  pieza('p81', -5.8, correa('81'));

  // ── Motor, piñón y polea P28
  const fm = [[0, -1.185], [0, -2.475], [.645, -1.83], [-.645, -1.83]];
  pieza('p9', 2.4, de('motor9'));
  pieza('p30', 4.8, ...fm.map(([x, y]) => arA(x, y, -2.02)));
  pieza('p29', 5.5, ...fm.map(([x, y]) => tornillo(x, y, -2.004, 1, { ...M8, largo: .3 })));
  pieza('p30', -.7, ...fm.map(([x, y]) => arA(x, y, -2.186)));
  pieza('p31', -1.2, ...fm.map(([x, y]) => tuerca(x, y, -2.251, .04, .075, .065)));
  pieza('p8', -2, de('pinon8:pinon'));
  pieza('p8p', -1.5, de('pinon8:pasador3'));
  const t25 = tornillo(0, 0, 0, 1, { d: .08, r: .065, alto: .08, largo: .2, allen: true }); t25.rotation.y = Math.PI / 2; t25.position.set(.14, -1.66, -2.26);
  pieza('p25', -2, t25);
  pieza('p72', -3.2, de('encoder:p28_72'));
  pieza('p73', -4.1, de('encoder:tornillos73'));

  // ── Encoder
  const fe = [[-.17, -3.05], [.14, -3.06], [-.05, -3.42]];
  pieza('p70', -.5, de('encoder:soporte70'));
  pieza('p78', 1.2, de('encoder:transductor78'));
  pieza('p80', -.9, ...fe.map(([x, y]) => arandela(x, y, -2.319, .022, .045, .009)));
  pieza('p79', -1.3, ...fe.map(([x, y]) => tornillo(x, y, -2.319, -1, { d: .04, r: .04, alto: .028, largo: .12 })));
  pieza('p76', -2.4, de('encoder:cubo76'));
  const t77 = tornillo(0, 0, 0, 1, { d: .06, r: .05, alto: .06, largo: .2, allen: true }); t77.rotation.x = -Math.PI / 2; t77.position.set(0, -3.1, -2.47);
  pieza('p77', -2.4, t77);
  pieza('p75', -3.4, de('encoder:p42_75'));

  // ── Interruptor M12 (Fig. 30) y su caja de cable; sitio ESTIMADO
  pieza('p21', 1.5, solido(cil(.06, .5), M.alloy, .75, -.75, -2.05), solido(cil(.075, .04, 6), M.steel, .75, -.75, -2.12), solido(cil(.045, .04), M.dark, .75, -.75, -2.32));
  const cono = new THREE.CylinderGeometry(.04, .08, .3, 24).rotateX(Math.PI / 2);
  pieza('p21c', 2.7, solido(cil(.085, .1, 6), M.dark, .75, -.75, -1.75), solido(cono, M.dark, .75, -.75, -1.55), solido(cil(.03, .15), M.dark, .75, -.75, -1.33));

  // ── Tensor
  pieza('p7', -.9, de('tensor7:brazo'));
  pieza('p42', -1.4, de('tensor7:arandela42a'));
  pieza('p42', -1.75, de('tensor7:arandela42b'));
  for (const [n, d] of [[1, -2.2], [2, -2.7], [3, -3.2]]) pieza('p48', d, de('tensor7:rodamiento' + n));
  pieza('p42', -3.7, de('tensor7:arandela42c'));
  pieza('p41', -4.4, de('tensor7:tornillo41'));
  pieza('p36', -2.2, de('tensor7:tornillo36'));
  pieza('p37', -1.6, arA(-.785, -2.30, -2.296));
  pieza('p37', .7, arA(-.785, -2.30, -2.14));
  pieza('p38', 1.3, tuerca(-.785, -2.30, -2.124, .04, .075, .065));
  pieza('p39', -1.7, arandela(-.98, -1.215, -2.3, .042, .12, .02));
  pieza('p40', -2.2, tornillo(-.98, -1.215, -2.3, -1, { ...M8, largo: .16 }));

  // rótulo: las posiciones de otras láminas llevan su figura delante (28·1 = Fig. 28 pos. 1), para no repetir números
  const pos = (k) => { if (k === 'p4') return '—'; const [n, f] = D[k][0].split(' (Fig. '); return f ? `${f.slice(0, -1)}·${n}` : n.split(' ')[0]; };
  const conj = desp.registrar({ nombre: 'Motor excavador B', eje: [0, 0, 1], unidad: U, piezas: piezas.map((p) => [p.g, p.d, pos(p.k)]) });

  // ── Interfaz
  const css = document.head.appendChild(document.createElement('style'));
  css.textContent = `
    body.excb.excb-sin-numeros .despiece-rotulos { display:none }
    body.excb header, body.excb #pins, body.excb footer, body.excb #ficha { display:none }
    #excbBarra{position:fixed;left:0;right:0;top:0;z-index:4;display:flex;flex-wrap:wrap;gap:6px;padding:8px;background:rgba(248,249,251,.94)}
    #excbBarra b{flex:1 0 100%;font-size:14px} #excbBarra button,#excbPanel button{min-height:44px;min-width:44px;touch-action:manipulation}
    #excbPanel .row:first-child{position:sticky;top:-12px;background:#fff;margin:-12px 0 4px;padding:8px 0 4px;z-index:1}
    #excbPanel{z-index:4;top:112px;box-sizing:border-box;overflow-wrap:anywhere;overflow-x:hidden}
    #excbPanel dl{margin:6px 0;display:grid;grid-template-columns:auto 1fr;gap:2px 10px} #excbPanel dt{color:#4a5363} #excbPanel dd{margin:0;font-weight:600}
    #excbPanel ol{padding-left:20px;margin:6px 0} #excbPanel li{margin-bottom:6px;padding:6px 2px;min-height:44px;cursor:pointer} #excbPanel li.on{background:#ffe3bf} #excbPanel .nota{color:#4a5363;font-size:13px;margin-bottom:6px}
    #excbPanel .lista button{display:block;width:100%;text-align:left;margin-top:4px}
    
    #excbBarra[hidden],#excbPanel[hidden]{display:none}
    body.excb:has(#excbPanel:not([hidden])) #mover{right:306px}
    @media (max-width:600px){ #excbPanel{top:auto;bottom:var(--ppAlto,0px);max-height:36vh;max-height:36dvh} #excbBarra button{flex:1 1 auto;padding:5px 6px} body.excb:has(#excbPanel:not([hidden])) #mover{display:none} }`;
  const el = (tag, attr = {}, ...hijos) => { const e = Object.assign(document.createElement(tag), attr); e.append(...hijos); return e; };
  const barra = document.body.appendChild(el('div', { id: 'excbBarra', hidden: true }));
  const panel = document.body.appendChild(el('aside', { id: 'excbPanel', hidden: true }));
  const boton = (t, fn) => { const b = el('button', { textContent: t, onclick: fn }); barra.append(b); return b; };

  let activo = false, sacado = false, esSolo = false, fuera = 0, guardado = [], previo = null, vistaCam = null;
  const solo = (si) => {
    if (si === esSolo) return;
    esSolo = si;
    if (si) { guardado = scene.children.filter((o) => o !== G && !o.isLight && o.visible); for (const o of guardado) o.visible = false; }
    else { for (const o of guardado) o.visible = true; guardado = []; }
  };
  const desarmar = () => { if (desp.abierto(conj)) desp.alternar(conj); };

  // ── «Cómo se desarma» paso a paso VISUAL (módulo pasoapaso.js): rótulo con la herramienta y su medida junto a la cabeza,
  // luego cada pieza sale por su eje con movimiento suave; Avanzar/Retroceder conservan o revierten lo ya sacado. Orden DEDUCIDO de las láminas.
  const pp = pasoAPaso({
    THREE, piezas, pasos: PASOS, camara: () => vistaCam,
    area: () => { const w = innerWidth, h = innerHeight, movil = w <= 600; return { x0: 8, y0: barra.offsetHeight + 4, x1: !movil && !panel.hidden ? w - 290 : w - 8, y1: h - pp.alto() - (movil && !panel.hidden ? panel.offsetHeight + 12 : 8) }; },
    marcar: (ks, herr) => marcar(ks, herr), encuadre: () => encuadre(), abrirLista: () => verPasos(),
    alCambiar: (n) => { for (const [j, x] of [...panel.querySelectorAll('ol.lpasos li')].entries()) x.classList.toggle('on', j === n); sacado = true; solo(true); if (desp.abierto(conj)) desarmar(); pintarBarra(); },
    cerrar: () => { marcar([]); sacado = false; solo(false); pintarBarra(); encuadre(); },
  });
  const pasoOff = () => { if (pp.activo) pp.cerrar(); };

  barra.append(el('b', { textContent: 'Motor paso a paso · excavador B (SM5)' }));
  boton('Salir', () => salir());
  const bSacar = boton('Sacar', () => { pasoOff(); marcar([]); sacado = !sacado; if (!sacado) { desarmar(); solo(false); } pintarBarra(); encuadre(); });
  const bSolo = boton('Verlo solo', () => { pasoOff(); marcar([]); solo(!esSolo); if (esSolo) sacado = true; pintarBarra(); encuadre(); });
  const bExp = boton('Explotar', () => { pasoOff(); marcar([]); if (desp.abierto(conj)) desarmar(); else { sacado = true; solo(true); desp.alternar(conj); } pintarBarra(); encuadre(); });
  boton('Cómo se desarma', () => { panel.hidden = true; pp.mostrar(0); });
  boton('Piezas', () => verLista());
  const bNum = boton('Números', () => numeros(document.body.classList.contains('excb-sin-numeros')));
  const numeros = (si) => { document.body.classList.toggle('excb-sin-numeros', !si); bNum.setAttribute('aria-pressed', si); };
  function pintarBarra() {
    bSacar.textContent = sacado ? 'Volver a poner' : 'Sacar'; bSolo.setAttribute('aria-pressed', esSolo);
    bExp.textContent = desp.abierto(conj) ? 'Armar' : 'Explotar'; bExp.setAttribute('aria-pressed', desp.abierto(conj));
  }

  // marcar piezas en naranjo
  const naranjo = new THREE.MeshBasicMaterial({ color: 0xff8a00, side: THREE.DoubleSide });
  let marcadas = [];
  const azul = new THREE.MeshBasicMaterial({ color: 0x1e78e6, side: THREE.DoubleSide });   // donde se apoya la herramienta
  const marcar = (ks, herr = []) => {
    for (const o of marcadas) o.material = o.userData.antes;
    marcadas = [];
    for (const p of piezas) {
      const mat = herr.includes(p.k) ? azul : ks.includes(p.k) ? naranjo : null;
      if (mat) p.g.traverse((o) => { if (o.isMesh && !o.material.isShaderMaterial) { o.userData.antes = o.material; o.material = mat; marcadas.push(o); } });
    }
  };

  const abrirPanel = (...hijos) => {
    const antes = panel.hidden;
    panel.replaceChildren(el('div', { className: 'row' }, el('button', { textContent: 'Cerrar', onclick: () => { panel.hidden = true; if (pp.activo) pp.ir(pp.indice); else marcar([]); encuadre(); } })), ...hijos);
    panel.hidden = false; panel.scrollTop = 0;
    if (antes) encuadre();
  };
  function ficha(k) {
    const [p, nro, nombre, fig, cant, nota] = D[k];
    const paso = PASOS.map((x, i) => (x.piezas.includes(k) ? i + 1 : 0)).filter(Boolean);
    const dl = el('dl');
    for (const [a, b] of [['Posición', p], ['Nº de parte', nro], ['Código SAP', SAP[nro] || 'sin código SAP: está en el Maestro de Repuestos pero sin código'], ['Cantidad aquí', String(cant)], ['Lámina', 'Manual de partes, ' + lamina(fig)], ['Paso de desarme', paso.join(' y ') || '—']])
      dl.append(el('dt', { textContent: a }), el('dd', { textContent: b }));
    const rod = RODAMIENTOS.findIndex((r) => r[2].includes(k));
    marcar([k]);
    abrirPanel(el('h2', { textContent: nombre }), dl, ...(nota ? [el('div', { className: 'nota', textContent: nota })] : []),
      ...(rod < 0 ? [] : [el('button', { textContent: 'Cómo se cambia el rodamiento', onclick: () => verPasos(rod) })]));
  }
  function verPasos(rod) {
    if (!pp.activo) marcar([]);
    const lista = (textos, claves) => el('ol', {}, ...textos.map((t, i) => el('li', {
      textContent: t, onclick: (e) => { for (const x of panel.querySelectorAll('li')) x.classList.toggle('on', x === e.currentTarget); marcar(claves(i)); },
    })));
    const cambios = RODAMIENTOS.flatMap(([t, pasos, ks]) => [el('h2', { textContent: t }), lista(pasos, () => ks)]);
    const ol = el('ol', { className: 'lpasos' }, ...PASOS.map((x, i) => el('li', { textContent: x.texto, className: i === pp.indice ? 'on' : '', onclick: () => { if (!pp.activo) pp.mostrar(i); else pp.ir(i); [...ol.children].forEach((y, j) => y.classList.toggle('on', j === i)); } })));
    const desarme = [el('h2', { textContent: 'Cómo se desarma' }), el('div', { className: 'nota', textContent: 'Orden DEDUCIDO de las láminas (el catálogo de partes no trae procedimiento). Toca un paso para ir a él. Las medidas de llave se deducen del tamaño del tornillo (no vienen en el catálogo): confirmar en terreno.' }), ol];
    const sec = [el('h2', { textContent: 'Cambio de rodamientos' }), el('div', { className: 'nota', textContent: 'Procedimiento deducido de las Fig. 27 y 28.' }), ...cambios];
    abrirPanel(...(rod === undefined ? [...desarme, ...sec] : [...sec, ...desarme]));
  }
  function verLista() {
    marcar([]);
    const ks = [...new Set(piezas.map((p) => p.k))];
    abrirPanel(el('h2', { textContent: `Piezas (${ks.length})` }), el('div', { className: 'nota', textContent: `Con código SAP en el Maestro de Repuestos: ${ks.filter((k) => SAP[D[k][1]]).length}.` }),
      el('div', { className: 'lista' }, ...ks.map((k) => el('button', { textContent: `${D[k][0]} · ${D[k][2]}`, onclick: () => ficha(k) }))));
  }

  // ── Cámara: encuadra el conjunto (armado o explotado) en el espacio que dejan la barra y el panel
  function encuadre() {
    if (!activo) return;
    const w = innerWidth, h = innerHeight, movil = w <= 600;
    const abierto = desp.abierto(conj) || pp.activo, pts = [];
    for (const p of piezas) {
      if (p.k === 'p4' && abierto) continue;
      const antes = p.g.position.clone(); p.g.position.set(0, 0, 0); p.g.updateWorldMatrix(true, true);
      const b = new THREE.Box3().setFromObject(p.g); p.g.position.copy(antes);
      b.translate(new THREE.Vector3(0, 0, (abierto ? p.d * U : 0) + ((sacado ? -1 : 0) - fuera) * 9 * U));
      for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
    }
    const dir = new THREE.Vector3(...(movil ? [.3, .75, -.55] : abierto ? [1, .38, -.42] : [.75, .4, -.7])).normalize();
    const der = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), arr = dir.clone().cross(der);
    const rango = (v) => { const a = pts.map((p) => p.dot(v)); return [Math.min(...a), Math.max(...a)]; };
    const x = rango(der), y = rango(arr), z = rango(dir);
    const y0 = barra.offsetHeight, y1 = pp.activo ? h - pp.alto() - (movil && !panel.hidden ? panel.offsetHeight + 12 : 4) : movil && !panel.hidden ? h - panel.offsetHeight - 12 : h - (movil ? 60 : 10), x0 = 8, x1 = !movil && !panel.hidden ? w - 290 : w - 8;
    const alto = Math.max((y[1] - y[0]) * h / (y1 - y0), (x[1] - x[0]) * h / (x1 - x0)) * (sacado ? (movil ? (pp.activo ? 1.25 : 1.08) : 1.2) : 1.5);
    const upp = alto / h, dx = (x0 + x1) / 2 - w / 2, dy = (y0 + y1) / 2 - h / 2;
    const t = der.clone().multiplyScalar((x[0] + x[1]) / 2 - dx * upp).addScaledVector(arr, (y[0] + y[1]) / 2 + dy * upp).addScaledVector(dir, (z[0] + z[1]) / 2);
    cam.clearViewOffset();
    ir({ t, pos: t.clone().addScaledVector(dir, 3000), alto });
  }

  const senal = () => [...document.querySelectorAll('header button')].find((b) => b.textContent === 'Señalar');
  const pulsado = (id) => document.getElementById(id).getAttribute('aria-pressed') === 'true';
  function entrar() {
    if (activo) return;
    if (senal()?.getAttribute('aria-pressed') === 'true') senal().click();
    activo = true; sacado = false; fuera = 0;
    previo = { tapas: tras.tapas.map((t) => t.meta), ocultar: tras.ocultar, vidrio: pulsado('bEstr'), pos: cam.position.clone(), t: ctl.target.clone(), alto: getAlto() / cam.zoom };
    tras.ocultar = true; tras.todas(true); for (const t of tras.tapas) t.t = 1;
    if (!previo.vidrio) document.getElementById('bEstr').click();
    if (!document.getElementById('moverCaja').hidden) document.getElementById('bMover').click();
    m.visible = false; G.visible = true; G.position.copy(m.position);
    document.body.classList.add('excb'); numeros(innerWidth > 600); barra.hidden = false;   // en el celular los números parten apagados
    canvas.dataset.conjunto = '1';
    marcar(piezas.map((p) => p.k).filter((k) => k !== 'p4'));   // al entrar, el conjunto queda en naranjo dentro de la máquina
    pintarBarra(); encuadre();
  }
  function salir() {
    marcar([]); desarmar(); solo(false); pp.cerrar();
    for (const p of piezas) p.g.position.set(0, 0, 0);
    activo = false; sacado = false; fuera = 0;
    G.visible = false; m.visible = true; panel.hidden = true; barra.hidden = true;
    document.body.classList.remove('excb'); delete canvas.dataset.conjunto;
    tras.ocultar = previo.ocultar; tras.tapas.forEach((t, i) => { t.meta = previo.tapas[i]; });
    if (!previo.vidrio) document.getElementById('bEstr').click();
    ir({ t: previo.t, pos: previo.pos, alto: previo.alto });   // vuelve a la vista desde la que se entró
  }

  // ── Tocar una pieza: con el dedo se busca también alrededor, para los tornillos chicos
  const ray = new THREE.Raycaster(); let abajo = null;
  canvas.addEventListener('pointerdown', (e) => { abajo = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', (e) => {
    if (!activo || !vistaCam || !abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > (e.pointerType === 'touch' ? 10 : 5)) return;
    let elegido = null;
    for (const r of e.pointerType === 'touch' ? [0, 8, 16, 24] : [0, 4]) {
      for (let i = 0; i < (r ? 8 : 1) && (!elegido || elegido === 'p4'); i++) {
        const x = e.clientX + r * Math.cos(i * Math.PI / 4), y = e.clientY + r * Math.sin(i * Math.PI / 4);
        ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), vistaCam);
        for (const g of ray.intersectObject(G, true)) {
          if (!g.object.isMesh || g.object.material.isShaderMaterial || !g.object.visible) continue;
          let o = g.object; while (o && !o.userData.excb) o = o.parent;
          if (!o) continue;
          if (o.userData.excb !== 'p4') { elegido = o.userData.excb; break; }
          elegido ||= 'p4';
        }
      }
      if (elegido && elegido !== 'p4') break;
    }
    if (elegido) ficha(elegido);
  });
  addEventListener('resize', () => { if (activo) encuadre(); });

  return {
    entrar, salir, piezas, G, conj, datos: D, ficha, pp,
    animar(k, camara) {
      vistaCam = camara;
      if (!activo) return;
      fuera += ((sacado ? -1 : 0) - fuera) * k;
      pp.animar(camara);
      G.position.copy(m.position); G.position.z += fuera * 9 * U;
      m.visible = false;
    },
  };
}
