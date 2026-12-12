// Cara trasera de la BAADER 142: tapas pos. 23 (removibles) y el accionamiento que hay detrás.
// BASE: catálogo de partes 499 (serie 1420000821), Fig. 18 (accionamiento), 20 (eje motriz), 27 (placa SM 40), 31 (placa SM 41)
// y 33 (motor trifásico). Inventario completo y estado de cada posición: dev/taller-3d/TRASERA_PARTES.md.
// El video 20261211_022714000_iOS.MOV solo sirve para comprobar aspecto y movimiento.
// Las láminas no tienen cotas: pasos (≈222 mm y 183 mm eje→motor, leídos a ojo del isométrico), contornos y posiciones son ESTIMADOS.
import { excPart, excFrame, subKeys } from '../js/piezas/excavador.js';
import { lamina } from './lamina.js';
import { smooth } from '../js/kit.js';
import { ORG_PLATO, acerar } from './plato-htd.js';

export function trasera({ THREE, kit, mm, K, E, malla, bloque, barra, tubo, tapasEn, grupo, exModel }) {
  const U = 100 * K;                       // unidades de escena por «unidad de taller» (100 mm)
  const M = kit.M;
  const INOX = 0xe3e7ee, OSC = 0xc4cbd6, NEGRO = 0x555f70, CHAPA = 0xcfc4d2;
  const ficha = (o, nombre, detalle, extra) => { o.userData.trasera = { nombre, detalle, ...extra }; return o; };

  // ── Tapas pos. 23 (cada una en su grupo) y tirantes pos. 1
  const W = E.ancho, P0 = E.tapaCajaPaso, B = P0 - 2, H = E.tapaCajaH, z0 = E.alto - H - 4, z1 = z0 + H, T35 = E.tapaCajaT;
  const tapas = [];
  // sacada: se abate hacia atrás sobre su canto inferior y baja 500 mm; queda acostada, sin tapar el mecanismo
  const canto = mm(0, W, z0), ejeX = new THREE.Vector3(1, 0, 0);
  const abate = (o, t) => { o.quaternion.setFromAxisAngle(ejeX, -t * Math.PI / 2); o.position.copy(canto).applyQuaternion(o.quaternion).negate().add(canto); o.position.y -= K * 500 * t; };
  for (let i = 0; i < E.tapaCajaN; i++) {
    const g = new THREE.Group(); tapasEn.add(g);
    const a0 = i * P0 + 1, fx = (f) => a0 + f * B;
    const cara = new THREE.Shape([[a0, z0], [a0 + B, z0], [a0 + B, z1], [a0, z1]].map((p) => new THREE.Vector2(...p)));
    for (let k = 0; k < 5; k++) {           // 5 ranuras de ventilación inclinadas
      const u = .52 + .076 * k;
      cara.holes.push(new THREE.Path([[fx(u), z1 - 277], [fx(u + .05), z1 - 277], [fx(u + .154), z1 - 434], [fx(u + .104), z1 - 434]].map((p) => new THREE.Vector2(...p))));
    }
    for (const f of [.04, .96]) cara.holes.push(new THREE.Path().absarc(fx(f), z1 - 580, 9, 0, Math.PI * 2, true));
    const m = malla(g, new THREE.ExtrudeGeometry(cara, { depth: 3, bevelEnabled: false }), INOX, 30);
    m.scale.setScalar(K); m.position.copy(mm(0, W, 0));
    for (const r of [[a0, a0 + 3, z0, z1], [a0 + B - 3, a0 + B, z0, z1], [a0, a0 + B, z1 - 3, z1], [a0, a0 + B, z0, z0 + 3]])
      bloque(g, ['ala', r[0], r[1], W - T35, W - 3, r[2], r[3]], INOX);
    for (const [f, dz] of [[.49, 280], [.97, 440]]) barra(g, mm(fx(.01), W - 4, z1 - dz), mm(fx(f), W - 4, z1 - dz), K * 3, OSC, 6);   // pliegues
    for (const f of [.1, .9]) bloque(g, ['gancho', fx(f) - 22, fx(f) + 22, W - 20, W - 3, z1 - 18, z1 - 3], NEGRO);
    barra(g, mm(fx(.14), W - 14, z0 + 16), mm(fx(.9), W - 14, z0 + 16), K * 9, OSC, 12);        // perfil inferior
    // id 67: sigue siendo parte del grupo «Cubierta y tapas»
    ficha(g, `23 · 1426700101 · Tapa trasera ${i + 1} de ${E.tapaCajaN}`, 'Manual de partes, Fig. 108 (págs. 292–302). Ancho dibujado 748 mm (estimado: 5 × 846 no cabe en 3750)', { tapa: tapas.length });
    tapas.push({ g, t: 0, meta: 0 });
  }
  const tirantes = new THREE.Group(); tapasEn.add(tirantes);
  for (let i = 1; i < E.tapaCajaN; i++) bloque(tirantes, ['tirante', i * P0 - E.tirante / 2, i * P0 + E.tirante / 2, W - T35 - 5, W - T35, z0, z1], OSC);
  ficha(tirantes, '1 · 1426700004 · Tirantes (traviesas) de la caja', 'Manual de partes, Fig. 108 (págs. 292–302), hojas 02-03. Salen con el botón «Tapas traseras»');

  // ── Mecanismos. Marco de cada estación: el mismo del excavador (1 u = 100 mm, eje de la polea en el origen, X reflejada,
  // +Z hacia el frente; la cara del motor de la placa queda en z = −2,14).
  const raiz = grupo;
  const Zm = -2.14, PB = E.traPlacaB + 214;      // b de la cara de la placa (mm)
  const PASO = 222, EJE = 183;                   // ESTIMADOS: leídos a ojo del isométrico de las Fig. 18 y 27
  const gris = new THREE.LineBasicMaterial({ color: 0x333c4e, transparent: true, opacity: 0.6 });
  const chapaPlaca = new THREE.MeshStandardMaterial({ color: CHAPA, roughness: .7, metalness: .1, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  // ficha de pieza: «pos · nº · nombre»
  const pz = (o, pos, nro, nombre, fig, nota) => ficha(o, `${pos} · ${nro} · ${nombre}`, `Manual de partes, ${lamina(fig)}${nota ? '. ' + nota : ''}`);
  const exc = (key, mat, org = [0, 0, 0], orz = 0, pos = [0, 0, Zm]) => {
    const outer = new THREE.Group(); outer.position.set(...pos);
    const fr = excFrame(THREE, key, '103'); outer.add(fr);
    for (const k of key.includes(':') ? [key] : subKeys(key)) {
      const o = excPart(kit, k, mat); o.position.set(...org); o.rotation.z = orz; fr.add(o);
      for (const c of o.children) { if (c.isLineSegments) c.material = gris; if (c.isMesh && c.material.isShaderMaterial) c.visible = false; }
    }
    return outer;
  };
  const marco = (a, z) => { const g = new THREE.Group(); g.position.copy(mm(a, E.traPlacaB, z)); g.scale.set(-U, U, U); raiz.add(g); return g; };
  const en = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  const cil = (r, h, mat, seg = 32) => kit.part(new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2), mat, { outline: false });
  const caja = (x, y, z, mat) => kit.part(new THREE.BoxGeometry(x, y, z), mat, { outline: false });
  const nuevo = (padre) => { const g = new THREE.Group(); padre.add(g); return g; };

  // correa cerrada sobre varias poleas [centro, radio]; radio negativo = rodillo por el lomo (igual que en el excavador)
  const lazo = (cs) => {
    const c0 = cs.reduce((p, c) => [p[0] + c[0][0] / cs.length, p[1] + c[0][1] / cs.length], [0, 0]);
    cs = [...cs].sort((u, v) => Math.atan2(u[0][1] - c0[1], u[0][0] - c0[0]) - Math.atan2(v[0][1] - c0[1], v[0][0] - c0[0]));
    const n = cs.length, psi = cs.map(([c1, r1], i) => { const [c2, r2] = cs[(i + 1) % n], dx = c2[0] - c1[0], dy = c2[1] - c1[1]; return Math.atan2(dy, dx) - Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / Math.hypot(dx, dy)))); });
    const segs = [];
    for (let i = 0; i < n; i++) {
      const [c, r] = cs[i], a0 = psi[(i + n - 1) % n], sg = Math.sign(r), da = ((((psi[i] - a0) * sg) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      segs.push({ len: Math.abs(r) * da, p: (s) => [c[0] + r * Math.cos(a0 + s / r), c[1] + r * Math.sin(a0 + s / r)] });
      const [c2, r2] = cs[(i + 1) % n], A = [c[0] + r * Math.cos(psi[i]), c[1] + r * Math.sin(psi[i])], Bb = [c2[0] + r2 * Math.cos(psi[i]), c2[1] + r2 * Math.sin(psi[i])], T = Math.hypot(Bb[0] - A[0], Bb[1] - A[1]);
      segs.push({ len: T, p: (s) => [A[0] + ((Bb[0] - A[0]) * s) / T, A[1] + ((Bb[1] - A[1]) * s) / T] });
    }
    const L = segs.reduce((t, g) => t + g.len, 0);
    const en_ = (s) => { s = ((s % L) + L) % L; for (const g of segs) { if (s <= g.len) return g.p(s); s -= g.len; } return segs[0].p(0); };
    const N = Math.max(240, Math.round(L / .05) * 4);   // 4 puntos por diente (paso 5 mm)
    const forma = (d) => new THREE.Shape(Array.from({ length: N }, (_, k) => { const q = en_((k / N) * L), r = en_((k / N) * L + .001), tx = r[0] - q[0], ty = r[1] - q[1], l = Math.hypot(tx, ty) || 1, e = typeof d === 'function' ? d(k) : d; return new THREE.Vector2(q[0] + (e * ty) / l, q[1] - (e * tx) / l); }));
    return { L, at: en_, geo: (t, w) => { const s = forma(t); s.holes.push(new THREE.Path(forma((k) => (k % 4 < 2 ? 0 : -.018)).getPoints(N))); return new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2); } };
  };
  const paso = (z) => z * 0.05 / (2 * Math.PI);   // radio primitivo de una polea HTD 5M, en unidades de taller
  const correas = [];
  const negroCorrea = new THREE.MeshStandardMaterial({ color: 0x1d2027, roughness: .9, side: THREE.DoubleSide });
  function correa(padre, cs, z, ancho, giro) {
    const l = lazo(cs), g = nuevo(padre);
    const gc = l.geo(.05, ancho), banda = en(new THREE.Mesh(gc, negroCorrea), 0, 0, z); g.add(banda);
    banda.add(new THREE.LineSegments(new THREE.EdgesGeometry(gc, 30), gris));
    const marcas = [0, .08, .16].map((f) => { const m = caja(.06, .06, ancho + .02, M.alloy); g.add(m); return [m, f]; });
    correas.push({ l, z, marcas, giro });
    return g;
  }
  // polea dentada chica: maciza con pestañas, perfil de dientes extruido (paso 5 mm); «chaveta» abre el chavetero
  const agujero = (chaveta) => {
    if (!chaveta) return new THREE.Path().absarc(0, 0, .12, 0, Math.PI * 2, true);
    const r = .12, h = .03, t = Math.asin(h / r), pts = Array.from({ length: 33 }, (_, k) => { const a = Math.PI / 2 + t + k * (2 * Math.PI - 2 * t) / 32; return new THREE.Vector2(r * Math.cos(a), r * Math.sin(a)); });
    return new THREE.Path([...pts, new THREE.Vector2(h, .155), new THREE.Vector2(-h, .155)]);
  };
  const rueda = (g, dientes, z, ancho, pestanas, chaveta) => {
    const r = paso(dientes);
    const s = new THREE.Shape(Array.from({ length: dientes * 4 }, (_, k) => { const a = k * Math.PI / 2 / dientes, q = k % 4 < 2 ? r - .006 : r - .026; return new THREE.Vector2(q * Math.cos(a), q * Math.sin(a)); }));
    s.holes.push(agujero(chaveta));
    const geo = new THREE.ExtrudeGeometry(s, { depth: ancho, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -ancho / 2);
    const aro = en(new THREE.Mesh(geo, M.alloy), 0, 0, z); aro.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 75), gris)); g.add(aro);
    if (pestanas) for (const d of [-1, 1]) {
      const f = new THREE.Shape(); f.absarc(0, 0, r + .035, 0, Math.PI * 2); f.holes.push(agujero(chaveta));
      const gf = new THREE.ExtrudeGeometry(f, { depth: .02, bevelEnabled: false, curveSegments: 32 }).translate(0, 0, -.01);
      const m = en(new THREE.Mesh(gf, M.alloy), 0, 0, z + d * (ancho / 2 + .01)); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(gf, 30), gris)); g.add(m);
    }
    g.add(en(cil(.04, .04, M.dark, 12), -r * .6, r * .25, z - ancho / 2 - .02));
  };
  const forma = (g, shape, depth, z, mat) => {        // placa plana extruida desde z hacia +z, con sus aristas
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 48 });
    const m = en(new THREE.Mesh(geo, mat), 0, 0, z); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), gris)); g.add(m); return m;
  };
  // tornillo de cabeza allen con el eje en Y; (x, y) = cara donde asienta la cabeza. r = radio de cabeza, s = entrecaras
  function allen(g, x, y, z, r, s, largo) {
    const c = new THREE.Shape(); c.absarc(0, 0, r, 0, Math.PI * 2);
    c.holes.push(new THREE.Path(Array.from({ length: 6 }, (_, k) => new THREE.Vector2(s / Math.sqrt(3) * Math.cos(k * Math.PI / 3), s / Math.sqrt(3) * Math.sin(k * Math.PI / 3)))));
    const alto = r * 1.25, geo = new THREE.ExtrudeGeometry(c, { depth: alto, bevelEnabled: false, curveSegments: 24 }).rotateX(-Math.PI / 2);
    const cab = en(new THREE.Mesh(geo, M.steel), x, y + .02, z); cab.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), gris)); g.add(cab);
    const disco = (rr, h, yy, mat) => g.add(en(kit.part(new THREE.CylinderGeometry(rr, rr, h, 24), mat, { outline: false }), x, yy, z));
    disco(s / Math.sqrt(3), .01, y + .02 + alto * .35, M.dark);   // fondo del hexágono
    disco(r * 1.2, .02, y + .01, M.alloy);                        // arandela
    disco(r * .62, largo, y - largo / 2, M.dark);                 // vástago: cruza la ranura
  }
  // Platos P130 y P110: geometría del taller (Fig. 25) con chavetero, 2 tornillos M10x50 y, en la P130, el casquillo 20.
  // La cavidad con el cubo mira hacia afuera por atrás; la P110 es la misma construcción con 110 dientes (ESTIMADA).
  const plato = (g, dientes, dz = 0) => { const o = exc(`polea${dientes}`, M.alloy, ORG_PLATO, -Math.PI / 2, [0, 0, Zm + dz]); o.traverse((c) => acerar(c, M)); g.add(o); };
  const p130 = (g, dz = 0) => plato(g, 130, dz);
  const p110 = (g, dz) => plato(g, 110, dz);
  // anillo de apriete partido (Fig. 27 pos. 3) con su tornillo allen M8 (pos. 24)
  const anillo = (g, z) => {
    const s = new THREE.Shape(); s.absarc(0, 0, .3, .07, 2 * Math.PI - .07, false); s.absarc(0, 0, .12, 2 * Math.PI - .17, .17, true);
    forma(g, s, .16, z - .08, M.alloy);
    allen(g, .22, .2, z, .065, .06, .36);
  };

  // tensor: mismo cálculo que el excavador (gira hasta que la correa P130–P26 mida 800 mm)
  const BAJO = 185;                          // distancia entre los dos ejes del aspirador (dib. 30, a escala); ESTIMADO
  const PIN = [0, -EJE / 100], ENC = [0, -3.206], PIV = [-.784, -2.299], ROL0 = [.336, 1.068], RROL = -.177;
  const rolAt = (t) => [PIV[0] + ROL0[0] * Math.cos(t) - ROL0[1] * Math.sin(t), PIV[1] + ROL0[0] * Math.sin(t) + ROL0[1] * Math.cos(t)];
  const tensorDe = (dientes, pin, rp) => {
    let TT = 0, best = 1e9;
    for (let k = 0; k <= 160; k++) { const t = -.7 + k * 1.4 / 160, e = Math.abs(lazo([[[0, 0], paso(dientes)], [pin, rp], [rolAt(t), RROL]]).L - 8); if (e < best) { best = e; TT = t; } }
    return TT;
  };

  const placas = [], oscilan = [], conjuntos = [];   // conjuntos: datos para el despiece (despiece.js)
  const motriz = [], trifasico = [];                 // [pieza, distancia sobre el eje; + hacia el frente]
  const verComo = (o) => { o.userData.trasera.detalle += '. Al tocarla, las placas quedan transparentes y los toques pasan a lo de atrás'; o.userData.trasera.placa = placas.length; placas.push(o); };

  // ── Placas de motores (Fig. 27 pos. 4 y Fig. 31 pos. 1): chapa con pestaña superior, taladros de soporte, motor y paso.
  const zFilaDe = () => {   // altura del eje del excavador A, sacada del propio modelo del excavador
    let p = null;
    exModel.root.traverse((o) => { if (!p && o.name?.startsWith('polea130')) { p = o; while (p.parent !== exModel.root) p = p.parent; } });
    return { polea: p, a: E.excavadorA - 100 * p.position.x, z: E.cadenaEjeZ + 100 * (p.position.y - exModel.root.userData.ejeCadena) };
  };
  const { polea: poleaExc, a: aA, z: zF } = zFilaDe();
  // Visto desde atrás, a mayor = más a la izquierda. Orden: Centraje · Cuchilla · Aspirador · Excavador A · Excavador B (dib. 30)
  const col40 = [aA - PASO, aA, aA + PASO], col41 = [aA + 2 * PASO, aA + 3 * PASO];
  const colC = aA - 2 * PASO;   // plato de la herramienta C (retirada, la reemplazó el Knuro): sigue instalado, a la derecha del excavador B
  function placa(cols, extra) {
    const g = nuevo(raiz), a0 = cols[0] - 118, a1 = cols[cols.length - 1] + 100, z0 = zF - 300, z1 = zF + 75;
    const P = (v) => new THREE.Vector2(...v);
    const s = new THREE.Shape([[a0 + 25, z0], [a1, z0], [a1, z1], [a0, z1], [a0, z0 + 70], [a0 + 25, z0 + 45]].map(P));
    const hueco = (a, z, r) => s.holes.push(new THREE.Path().absarc(a, z, r, 0, Math.PI * 2, true));
    for (const a of cols) {
      hueco(a, zF, 42); hueco(a, zF - EJE, 36); hueco(a - 62, zF - EJE + 30, 14);
      for (let k = 0; k < 6; k++) hueco(a + 62 * Math.cos(k * Math.PI / 3 + .5), zF + 62 * Math.sin(k * Math.PI / 3 + .5), 5);
      for (const [dx, dz] of [[-55, -55], [55, -55], [-55, 55], [55, 55]]) hueco(a + dx, zF - EJE + dz * .9, 5);
    }
    if (extra) hueco(cols[cols.length - 1], zF - 92, 24);
    for (const [da, z] of [[a0 + 12, z1 - 20], [a1 - 12, z1 - 20], [a0 + 12, z0 + 90], [a1 - 12, z0 + 20]]) hueco(da, z, 7);
    const m = malla(g, new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false }), CHAPA, 30);
    m.scale.setScalar(K); m.position.copy(mm(0, PB, 0)); m.material = chapaPlaca;
    bloque(g, ['pestaña', a0, a1, PB - 28, PB - 3, z1 - 3, z1], CHAPA);
    bloque(g, ['pestaña', a0 + 25, a1, PB - 18, PB - 3, z0, z0 + 3], CHAPA);
    return g;
  }
  const p41 = placa(col41, false); pz(p41, '41', '1420205000', 'Placa SM (chapa 1420204004)', '18 y 31', 'Posición a lo largo de la caja estimada'); verComo(p41);
  const p40 = placa([colC, ...col40], true); pz(p40, '40', '1420204000', 'Placa SM (chapa 1420204004)', '18 y 27', 'La del excavador A; posición a lo largo estimada'); verComo(p40);

  // barras verticales y distanciadores hexagonales donde se cuelgan las placas (Fig. 18 hoja 02, sin número)
  for (const a of [col40[0] - 130, (col40[2] + col41[0]) / 2, col41[1] + 112]) {
    const g = nuevo(raiz);
    bloque(g, ['barra', a - 12, a + 12, PB - 45, PB - 8, zF - 310, zF + 95], OSC);
    for (const z of [zF - 280, zF + 55]) barra(g, mm(a, PB - 150, z), mm(a, PB - 45, z), K * 11, OSC, 6);
    pz(g, '—', 'sin número', 'Barra de montaje de las placas', '18 hoja 02', 'Dibujada en la lámina, sin posición; medidas estimadas');
  }

  // ── Una estación: soporte de eje + polea + correa 44 + tensor + (motor con cubo y encoder)
  const APRIETE = 'Cubo partido con ranura, apretado por 2 tornillos M10x50 de cabeza allen (Fig. 18 pos. 45 y arandela 46)';
  function estacion(a, o) {
    const m = marco(a, o.z ?? zF), R = paso(o.dientes), f = o.fig, dz = o.dz || 0;
    const [pinC, pinR] = o.desde || [PIN, paso(26)];
    const polea = nuevo(m);
    if (o.dientes === 130) p130(polea); else p110(polea, dz);
    pz(polea, o.dientes === 110 ? '42' : '43', o.dientes === 110 ? '1420204001' : '1420202020', `Polea dentada P${o.dientes}-5M-25 · ${o.herr}`, o.dientes === 110 ? '18' : '18 y 25',
      APRIETE + (o.dientes === 130 ? '. Casquillo 20 y chavetero según la lámina' : '. Forma ESTIMADA: copia la construcción de la P130 de la Fig. 25') + '. Herramienta según el dib. 30; posición a lo largo estimada' + (o.nota ? '. ' + o.nota : ''));
    const lag = exc('lager10', M.alloy); m.add(lag); pz(lag, f === 31 ? '6' : '10', '1420210000', 'Soporte de eje premontado', `${f} y 28`);
    const ini = o.eje ?? -.55, eje = en(cil(.115, 1.6 - ini, M.steel, 20), 0, 0, Zm + (1.6 + ini) / 2); m.add(eje); pz(eje, '1', '1420210001', 'Eje del soporte', '28', 'Largo estimado');
    const lev = exc('palanca14', M.steel, [-114.5, 0, 0]); m.add(lev); pz(lev, f === 31 ? '10' : '14', '1420210002', 'Palanca de tope', f, 'Va por la cara del motor');
    const TT = tensorDe(o.dientes, pinC, pinR);
    const ten = new THREE.Group(); ten.position.set(...PIV, dz); ten.rotation.z = TT; ten.add(exc('tensor7', M.steel, [6, 0, 0])); m.add(ten);
    pz(ten, f === 31 ? '3' : '7', '1761304019', 'Brazo tensor con 3 rodamientos', f);
    const u = { polea, dientes: o.dientes, amp: o.amp || 0, ang: 0, m, de: o.de, exc: o.exc, lev };   // lev: la palanca 1420210002 (la usa el grupo 5, Centraje de cuchilla)
    const piezas = [[polea, -4.4], [lag, 1.1], [eje, 2.7], [lev, 3.9], [ten, -.8]];
    u.piezas = piezas;
    conjuntos.push({ nombre: `${o.herr} · P${o.dientes}`, eje: [0, 0, 1], unidad: U, piezas });
    const c = correa(m, [[[0, 0], R], [pinC, pinR], [rolAt(TT), RROL]], Zm - .34 + dz, .25, () => u.ang * R);
    pz(c, '44', '37750011', 'Correa dentada HTD 800-5M-25', '18', o.correaNota);
    piezas.push([c, -3.4]);
    if (!o.motor) { oscilan.push(u); return u; }
    const [mp, mn] = o.motor;
    const mot = exc('motor9', M.dark, [0, -EJE, 0]); m.add(mot); pz(mot, mp, mn, 'Motor paso a paso', f, mn === '41702014' ? 'Modelo distinto al 41702013; se dibuja con la misma carcasa (estimado)' : '');
    const pin = nuevo(m); pin.position.set(...PIN, 0);
    const hub = exc('pinon8', M.dark, [6, 0, 0]); pin.add(hub); pz(hub, f === 31 ? '4' : '8', '1761304008', 'Cubo de apriete con piñón', `${f} y 23`);
    const p28 = nuevo(pin); p28.add(exc('encoder:p28_72', M.alloy, [47.6, 0, 0]), exc('encoder:tornillos73', M.dark, [47.6, 0, 0]));
    p28.add(en(cil(.16, .1, M.alloy, 24), 0, 0, Zm - .66), en(caja(.24, .05, .03, M.dark), 0, 0, Zm - .72));
    pz(p28, '72', '1420204010', 'Polea P28 del encoder (tornillos pos. 73)', '18 hoja 03');
    const enc = nuevo(m); enc.position.set(...ENC, 0);
    const p42 = exc('encoder:p42_75', M.alloy, [47.6, 137.4, 0]); enc.add(p42); pz(p42, '75', '1420204011', 'Polea P42 del encoder', '18 hoja 03');
    const nab = exc('encoder:cubo76', M.steel, [47.6, 137.4, 0]); enc.add(nab); pz(nab, '76', '1420204012', 'Cubo de apriete del encoder', '18 hoja 03');
    enc.add(en(caja(.35, .05, .03, M.dark), 0, 0, Zm - .66));
    const sen = exc('encoder:transductor78', M.dark, [47.6, -EJE, 0]); m.add(sen); pz(sen, '78', '1427400402', 'Encoder incremental (transductor 44600581)', '18 hoja 03 y 34');
    const sop = exc('encoder:soporte70', M.steel, [47.6, -EJE, 0]); m.add(sop);
    pz(sop, o.s71 ? '71' : '70', o.s71 ? '1420204014' : '1420204013', 'Soporte del encoder', '18 hoja 03', o.s71 ? 'Cuál estación lleva el 71 es estimado' : '');
    const c2 = correa(m, [[PIN, paso(28)], [ENC, paso(42)]], Zm - .535, .09, () => u.ang * (u.dientes / 26) * paso(28));
    pz(c2, '81', '37750003', 'Correa del encoder HTD 450-5M-09', '18 hoja 03');
    piezas.push([mot, 1.8], [hub, -1.6], [p28, -2.2], [p42, -1.4], [nab, -1.9], [sen, -1], [sop, -.5], [c2, -2.8]);
    u.pin = pin; u.enc = enc;
    oscilan.push(u);
    return u;
  }
  const M9 = (p) => [p, '41702013'];
  // Reparto: orden del dib. 30. Placa 41 = Centraje y Cuchilla; placa 40 = Aspirador (columna doble), Excavador A y B.
  const sm1 = estacion(col41[1], { herr: 'Centraje (SM1)', fig: 31, dientes: 130, motor: ['12', '41702014'], amp: 58, nota: 'Cuál de los dos motores de la placa 41 la mueve es estimado' });
  estacion(col41[0], { herr: 'Cuchilla hendedora (SM2)', fig: 31, dientes: 130, motor: M9('5'), amp: -50, nota: 'Cuál de los dos motores de la placa 41 la mueve es estimado' });
  // Aspirador (SM3): abajo motor 20 → P130 + P56 en el mismo eje; la P56 mueve la P110 de arriba (cadena deducida)
  {
    const herr = 'Aspirador (SM3)', a = col40[2];
    const bajo = estacion(a, { herr, z: zF - BAJO, fig: 27, dientes: 130, motor: ['20', '41702014'], amp: 44, eje: -.92, s71: false,
      correaNota: 'Del motor 20 a la P130 inferior (deducido)', nota: 'P130 inferior del aspirador, con la P56 en el mismo eje' });
    estacion(a, { herr, fig: 27, dientes: 110, dz: -.28, eje: -.75, de: bajo, desde: [[0, -BAJO / 100], paso(56)],
      correaNota: 'De la P56 inferior a la P110 (2.ª etapa, deducido)', nota: 'Lleva la palanca del aspirador' });
    const m = bajo.m;
    const p2 = nuevo(m); rueda(p2, 56, Zm - .62, .25, true, true);
    pz(p2, '2', '1420204002', `Polea dentada P56-5M-25 · ${herr}`, '27 hoja 02', 'Maciza, con pestañas y chavetero. Gira con la P130 inferior y mueve la P110 (deducido); profundidad estimada');
    const c3 = nuevo(m); anillo(c3, Zm - .84);
    pz(c3, '3', '1420204003', 'Anillo de apriete partido con tornillo allen M8x30 (pos. 24)', '27 hoja 02', 'Medidas estimadas');
    // chapa 5: delante de la placa 40, con alas dobladas; arriba el soporte 10, abajo el motor 20, ranura lateral
    const p5 = nuevo(m), s = new THREE.Shape([[-.72, -2.45], [.72, -2.45], [.72, .72], [-.72, .72]].map((v) => new THREE.Vector2(...v)));
    const hueco = (x, y, r) => s.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
    hueco(0, 0, .42); hueco(0, -EJE / 100, .36); hueco(.18, -.9, .07);
    for (const [x, y] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { hueco(x, y, .05); hueco(x * 1.1, y - EJE / 100, .05); }
    const r = new THREE.Path(); r.absarc(.52, -.72, .07, 0, Math.PI, false); r.absarc(.52, -1.1, .07, Math.PI, 2 * Math.PI, false); s.holes.push(r);
    forma(p5, s, .04, Zm - .19, chapaPlaca);
    for (const x of [-.72, .68]) { const caj = new THREE.BoxGeometry(.04, 3.17, .17), ala = en(new THREE.Mesh(caj, chapaPlaca), x + .02, -.865, Zm - .085); ala.add(new THREE.LineSegments(new THREE.EdgesGeometry(caj), gris)); p5.add(ala); }
    pz(p5, '5', '1420204005', 'Placa de motor (chapa doblada)', '27 hoja 02', 'Contorno, taladros y alas leídos a ojo: ESTIMADOS');
    bajo.sigue = [p2, c3];
    bajo.piezas.push([p5, -.6], [p2, -5.6], [c3, -6.4]);
  }
  estacion(col40[1], { herr: 'Excavador A (SM4)', fig: 27, dientes: 130, motor: M9('9'), exc: true, s71: true, nota: 'Mueve el excavador A: gira sincronizada con su palanca' });
  estacion(col40[0], { herr: 'Excavador B (SM5)', fig: 27, dientes: 130, motor: M9('9'), amp: 56 });
  // Herramienta C (retirada): el plato y su motor siguen en la máquina; el Knuro ocupó su lugar. Tamaño de motor y amplitud ESTIMADOS.
  estacion(colC, { herr: 'Herramienta C (retirada, reemplazada por el Knuro)', fig: 27, dientes: 130, motor: M9('9'), amp: 0, nota: 'Plato visto en el video; ya no mueve herramienta. Motor y posición a lo largo ESTIMADOS' });

  // interruptores y sensores de la placa (pos. 21 / 11)
  for (const [a, pos, fig] of [[col40[1] + PASO / 2, '21', 27], [col41[0] + PASO / 2, '11', 31]]) {
    const g = nuevo(raiz); barra(g, mm(a, PB - 70, zF - 110), mm(a, PB + 8, zF - 110), K * 6, 0x555f70, 12);
    pz(g, pos, '1427000' + (fig === 27 ? '402' : '403'), 'Preinstalación: interruptor inductivo M12', `${fig} y ${fig === 27 ? 30 : 32}`, 'Ubicación en la placa estimada');
  }

  // ── Eje motriz (Fig. 18 pos. 5 = Fig. 20; lo mismo dibujan las Fig. 158 h02, 165 y 171 h03). Rehecho el 12-12 según FICHA_EXTREMO_MOTRIZ.md.
  // Topología (Fig. 20, hojas 01-02): motor 100 → piñón 15 → P130 del eje 17 · cubo 16 (eje 17) → P130 del eje 11 · P56 25 (eje 11) → P110 24 (eje 1).
  // Fondo = x local (a la derecha del observador), y = alto, z = profundidad. `o` = mm hacia el observador desde la cara de la placa 4.
  const aM = E.ruedaCadenaA, zM = E.cadenaEjeZ;
  const dm = marco(aM, zM);
  const FIG = '20';
  const chapaD = (g, s, b, color) => { const m = malla(g, new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false }), color, 30); m.scale.setScalar(K); m.position.copy(mm(aM, b, zM)); m.material = chapaPlaca; };
  const SEP = 1.6, SEP1 = 1.7, X1 = 0, X11 = -SEP1, Y11 = -.65, X17 = X11 - SEP, Y17 = Y11 - .42, YM = SEP + Y17;   // v14: el eje 1 (anclado a la rueda de cadena de la pared) queda 0,65 u más alto y 0,3 u más cerca que el 11, medido en la 165/171/158; por eso se bajan y acercan el 11 y el 17.   // ejes 1 · 11 · 17 (el 17 y el motor 100 más bajos que el 11 en 42 mm, ESTIMADO ±10 mm: medido en las Fig. 158, 165 y 171, donde el piñón 4 y el centro del disco caen ≈0,4 u bajo lo que daba la fila); motor 100 sobre el 17 (160 mm entre los ejes 17-11 y 200 mm entre el 11 y el 1 (subido de 176 tras superponer la lámina: el P24 caía 40 mm a la izquierda), motor a 160 sobre el 17: medidos sobre la lámina 171, ESTIMADO ±10 %; el tensor absorbe la holgura de la HTD 800-5M)
  const zo = (o) => Zm - o / 100;                // z local de un plano a o mm del observador
  const dzo = (o) => (34 - o) / 100;             // dz de un plato P130/P110 cuya correa queda en o
  const sx = (xl) => -100 * xl;                  // x del contorno de placa (mm) desde x local
  const OP = { p17: 40, web: 66, p11: 90, p56: -45, enc: -10 };   // planos (mm): el P130 del eje 11 queda ≈50 mm más cerca del observador que el del 17 (medido en la lámina 171); el resto ESTIMADO
  const cilY = (r, h, mat, seg = 16) => kit.part(new THREE.CylinderGeometry(r, r, h, seg), mat, { outline: false });
  const cilX = (r, h, mat, seg = 16) => kit.part(new THREE.CylinderGeometry(r, r, h, seg).rotateZ(Math.PI / 2), mat, { outline: false });
  const contorno = (pts, huecos) => {
    const s = new THREE.Shape(pts.map((v) => new THREE.Vector2(...v)));
    for (const [x, y, r] of huecos) s.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
    return s;
  };
  const c6 = (x, y) => Array.from({ length: 6 }, (_, k) => [x + 62 * Math.cos(k * Math.PI / 3 + .5), y + 62 * Math.sin(k * Math.PI / 3 + .5), 5]);
  const SP9 = [[-4.25, -1], [-.9, -1], [-.9, 2.2]], SP27 = [-2.8, -1];   // pernos 9 y distanciador 27 (x local, y)
  // Placa 4 (Fig. 20, crop_fig20h1_placa4): 2 agujeros grandes con círculo de 6 tornillos (ejes 17 y 11), ranura desde el borde superior, agujeros chicos.
  // La ranura cae sobre el eje 17 (fondo a la altura del eje del motor, que pasa por ella): D por p.80 y la 171. Los 4 tornillos de la brida del motor y el contorno son ESTIMADOS.
  const h4 = [[sx(X17), 100 * Y17, 40], [sx(X11), 100 * Y11, 40], ...c6(sx(X17), 100 * Y17), ...c6(sx(X11), 100 * Y11),
    ...[[-55, -55], [55, -55], [-55, 55], [55, 55]].map(([dx, dy]) => [sx(X17) + dx, 100 * YM + dy, 5]),
    ...[...SP9, SP27].map(([x, y]) => [sx(x), 100 * y, 9]), [sx(-4.4), 190 + 100 * Y11, 5], [sx(-4.4), 120 + 100 * Y11, 5], [sx(-.7), 190 + 100 * Y11, 5], [sx(-.7), 120 + 100 * Y11, 5], [sx(-2.0), 200 + 100 * Y11, 5]];
  const pl4 = nuevo(raiz);
  chapaD(pl4, contorno([[40, -185], [460, -185], [460, 175], [392, 175], [392, 80], [368, 80], [368, 175], [40, 175]], h4), PB, CHAPA);
  pz(pl4, '4', '1420202004', 'Placa del eje motriz', FIG, 'Agujeros de los ejes 17 y 11 con 6 tornillos y ranura desde el borde superior: de la lámina (p.80). Contorno y agujero del motor: ESTIMADOS'); verComo(pl4);
  motriz.push([pl4, 0]);
  // Placa 6 (Träger): soporte grande pegado a la pared, con repisa abajo y dos aletas ranuradas a un lado (Fig. 18 h01 y 171). Medidas ESTIMADAS.
  const ranura = (s, x, y, len, r) => { const p = new THREE.Path(); p.absarc(x, y + len / 2, r, 0, Math.PI, false); p.absarc(x, y - len / 2, r, Math.PI, 2 * Math.PI, false); s.holes.push(p); };
  const B6 = PB - 215;   // el motor 100 mide ≈210 mm hacia la pared: la placa 6 queda justo detrás de él (ESTIMADO)
  const s6 = contorno([[-160, -300], [540, -300], [540, 150], [-160, 150]], [[0, 0, 40], ...c6(0, 0), [-100, 100, 8], [-100, -100, 8], [460, 100, 8], [460, -260, 8], [100, -260, 8]]);
  ranura(s6, 280, -150, 60, 8); ranura(s6, 120, -150, 60, 8); ranura(s6, 480, -40, 70, 8);
  const pl6 = nuevo(raiz); chapaD(pl6, s6, B6, CHAPA);
  bloque(pl6, ['repisa', aM - 160, aM + 540, B6, B6 + 90, zM - 300, zM - 292]);
  bloque(pl6, ['ala', aM - 120, aM + 540, B6, B6 + 80, zM + 147, zM + 150]);
  for (const y of [20, -140]) bloque(pl6, ['aleta', aM + 536, aM + 544, B6, B6 + 100, zM + y, zM + y + 35]);
  pz(pl6, '6', '1420202006', 'Soporte del eje motriz (placa grande con repisa y aletas ranuradas)', FIG, 'En la lámina va detrás del motor, junto a la pared. Contorno ESTIMADO; la distancia a la placa 4 (215 mm, justo detrás del motor) también'); verComo(pl6);
  motriz.push([pl6, 3.2]);
  for (const [[x, y], pos, nro] of [...SP9.map((p) => [p, '9', '1420202009']), [SP27, '27', '1420202023']]) {
    const g = nuevo(raiz); barra(g, mm(aM + sx(x), B6, zM + 100 * y), mm(aM + sx(x), PB - 3, zM + 100 * y), K * 17, OSC, 6);
    pz(g, pos, nro, pos === '9' ? 'Perno distanciador' : 'Distanciador', FIG, 'Largo entre las placas 4 y 6: ESTIMADO');
    motriz.push([g, 1.6]);
  }
  // mm → marco: x local = −a/100, y = z/100, z local = Zm + (PB − b)/100
  const zl = (b) => Zm + (PB - b) / 100;
  const largoZ = (o, b0, b1) => o.position.setZ((zl(b0) + zl(b1)) / 2);
  const eje1 = en(cil(.115, 5.2, M.steel, 24), X1, 0, 0); largoZ(eje1, PB + 105, PB - 415); dm.add(eje1); pz(eje1, '1', '1420202001', 'Eje motriz', FIG, 'Largo estimado');
  const tubo2 = nuevo(dm);
  tubo2.add(en(cil(.36, 1.0, M.alloy), 0, 0, (zl(B6) + zl(B6 - 100)) / 2));
  for (const b of [B6 - 6, B6 - 90]) tubo2.add(en(cil(.65, .1, M.alloy), 0, 0, zl(b)));
  pz(tubo2, '2', '1420202002', 'Tubo portacojinete', FIG, 'Largo estimado');
  const h7 = en(cil(.55, .2, M.steel), 0, 0, zl(PB - 385)); dm.add(h7); pz(h7, '7', '1420202007', 'Cubo de la rueda de cadena (la rueda 8 está en la cadena, al frente)', FIG);
  const f6 = en(cil(1.1, .12, M.steel), 0, 0, zl(PB - 330)); dm.add(f6); pz(f6, '6', '1420200001', 'Brida Ø220', '18', 'Va en la pared de la caja; profundidad estimada');
  for (const [b, pos, nro] of [[PB - 40, '39', '33006304'], [PB - 355, '40', '33006206']]) {
    const g = nuevo(dm); g.add(new THREE.Mesh(new THREE.TorusGeometry(.27, .07, 10, 28), M.steel)); g.position.z = zl(b); pz(g, pos, nro, 'Rodamiento', FIG);
    motriz.push([g, pos === '39' ? 1.2 : 4.4]);
  }
  // P110 (24) en el eje 1, DETRÁS de la placa 4 y a su derecha; recibe la correa 105 de la P56 (25) del eje 11
  const g24 = nuevo(dm); g24.position.x = X1; p110(g24, dzo(OP.p56));
  pz(g24, '24', '1420204001', 'Polea dentada P110-5M-25 · Eje motriz (SM6)', FIG, 'Detrás de la placa 4, asoma por su borde derecho (lámina 171). Cubo partido, ranura y 2 tornillos M10 (pos. 112). Forma ESTIMADA: copia la construcción de la P130');
  motriz.push([eje1, 6.5], [tubo2, 3.4], [h7, 5], [f6, 4.2], [g24, 2.2]);
  // Eje 17 (P130 + cubo 16, por la cara de los platos; brida 5 por la cara del motor) y eje 11 (brida 10 y P130 por la cara de los platos; P56 25 y anillo 26 detrás)
  const g18 = [[X17, OP.p17, '17', '1420202019', 1.6, 5, '1420202005', -8, -40, 25, -2.6], [X11, OP.p11, '11', '1420202011', 2.4, 10, '1420202010', 8, 32, -5, -5.2]].map(([x, o, eje, nroEje, largo, bpos, bnro, ofl, otub, ocen, dist]) => {
    const y = eje === '17' ? Y17 : Y11, g = nuevo(dm); g.position.set(x, y, 0); p130(g, dzo(o));
    pz(g, '18', '1420202020', `Polea dentada P130-5M-25 · Eje motriz (SM6), eje ${eje}`, FIG, 'Cubo partido, ranura y 2 tornillos M10 (pos. 112). Plano a lo largo del eje: ESTIMADO' + (eje === '11' ? '. Es el más cercano al observador (pasa por delante del U-soporte 12)' : '. Queda detrás del U-soporte 12'));
    motriz.push([g, dist]);
    const w = en(cil(.115, largo, M.steel, 20), x, y, zo(ocen)); dm.add(w); pz(w, eje, nroEje, 'Eje', FIG, 'Largo estimado');
    motriz.push([w, eje === '17' ? -.4 : -1]);
    const br = nuevo(dm); br.add(en(cil(.62, .1, M.alloy), x, y, zo(ofl)), en(cil(.4, eje === '17' ? .75 : .6, M.alloy), x, y, zo(otub)));
    pz(br, String(bpos), bnro, 'Cojinete embridado', FIG, eje === '17' ? 'Por la cara del motor de la placa 4' : 'Por la cara de los platos de la placa 4 (lectura de la Fig. 20; corrige el «detrás» del encargo)');
    motriz.push([br, eje === '17' ? 1 : -1.5]);
    return g;
  });
  const p25 = nuevo(dm); p25.position.set(X11, Y11, 0); rueda(p25, 56, zo(OP.p56), .25, true, true);
  pz(p25, '25', '1420204002', 'Polea dentada P56-5M-25 (anillo opresor 26)', FIG, 'En el eje 11, detrás de la placa 4; mueve la P110 por la correa 105. La correa 31 del motor trifásico (Fig. 18) queda junto a ella: conflicto sin resolver en las láminas');
  const a26 = nuevo(dm); a26.add(en(cil(.2, .13, M.steel), X11, Y11, zo(OP.p56 - 25)));
  pz(a26, '26', '1420204003', 'Anillo opresor de la P56 (con tornillo 111)', FIG, 'Medidas estimadas');
  const h16 = nuevo(dm); h16.position.set(X17, Y17, 0); h16.add(exc('pinon8', M.dark, [6, 0, 0], 0, [0, 0, Zm - (OP.p11 - 34) / 100]));
  pz(h16, '16', '1420202017', 'Cubo de apriete con piñón (26 dientes)', FIG, 'Al extremo del eje 17, delante del U-soporte; su correa va al P130 del eje 11');
  // motor paso a paso 100 + refrigeración 21 + junta 99, detrás de la placa 4 (el cuerpo mide ≈260 mm hacia la pared)
  const m100 = exc('motor9', M.dark, [0, 0, 0], 0, [X17, YM, Zm]); dm.add(m100); pz(m100, '100', '41702013', 'Motor paso a paso (junta pos. 99)', FIG, 'Sitio en la placa ESTIMADO (sobre el eje 17, como en la lámina 171)');
  const YB = Y11 + SEP;   // el bloque conserva la altura calcada de su contorno en las Fig. 165/171 (1,6 u sobre el eje 11), no la del eje del motor
  const ref = nuevo(dm);
  {  // bloque partido que abraza el motor (Fig. 26): 2 mitades, 3 codos GEK 6-1/8, tubito vertical entre dos codos y 2 espárragos largos
    const medio = (sg) => { const s = new THREE.Shape(); s.moveTo(-.78, sg * .02); s.lineTo(-.72, sg * .02); s.absarc(0, sg * .02, .72, sg > 0 ? Math.PI : -Math.PI, 0, sg > 0); s.lineTo(.78, sg * .02); s.lineTo(.78, sg * .78); s.lineTo(-.78, sg * .78); s.closePath(); return s; };
    for (const sg of [1, -1]) { const geo = new THREE.ExtrudeGeometry(medio(sg), { depth: 1.1, bevelEnabled: false, curveSegments: 24 }); const m = en(new THREE.Mesh(geo, M.alloy), X17, YB, zo(-25)); m.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 30), gris)); ref.add(m); }
    const zz = zo(-55), xi = X17 - .78;
    ref.add(en(cilY(.04, .8, M.steel), xi - .12, YB, zz));                                   // tubito vertical
    for (const sg of [1, -1]) ref.add(en(cilX(.06, .2, M.steel), xi - .05, YB + sg * .4, zz), en(cilY(.06, .14, M.steel), xi - .12, YB + sg * .36, zz));   // codos 1 y 2
    ref.add(en(cilX(.06, .2, M.steel), xi - .05, YB - .4, zo(-105)), en(cilY(.06, .14, M.steel), xi - .12, YB - .44, zo(-105)));   // codo 3 (puerto trasero inferior, Fig. 26 pos. 7)
    ref.add(en(cilX(.05, .32, M.steel, 10), xi - .1, YB + .4, zo(-105)), en(cilX(.07, .06, M.steel, 6), xi - .26, YB + .4, zo(-105)));   // racor de manguera pos. 6
    for (const sg of [1, -1]) ref.add(en(cilY(.05, .08, M.steel, 10), X17 + .1, YB + sg * .79, zo(-60)));   // tapones pos. 5
    for (const [x, o] of [[-.5, -45], [.5, -105]]) {   // espárragos largos con tuerca
      ref.add(en(cilY(.04, 1.75, M.steel, 10), X17 + x, YB, zo(o)), en(kit.part(new THREE.CylinderGeometry(.09, .09, .08, 6), M.steel, { outline: false }), X17 + x, YB + .86, zo(o)));
    }
  }
  pz(ref, '21', '1420202035', 'Refrigeración del motor: bloque partido, 3 codos GEK 6-1/8, tubito y 2 espárragos', '20 y 26', 'Forma de la lámina 171 y de la Fig. 26 (p.94); medidas ESTIMADAS. No es neumática. Altura: contorno calcado de la 165/171, ≈42 mm sobre el eje del motor 100 (el centro del disco y el piñón 4 quedan más bajos en las mismas láminas): diferencia NO resuelta');
  const h15 = nuevo(dm); h15.position.set(X17, YM, 0); h15.add(exc('pinon8', M.dark, [6, 0, 0], 0, [0, 0, Zm - (OP.p17 - 34) / 100]), en(cil(.09, .75, M.steel, 12), 0, 0, zo(20)));
  pz(h15, '15', '1761304008', 'Cubo de apriete con piñón (26 dientes) del motor 100', FIG, 'Delante de la placa 4, en el plano del P130 del eje 17');
  // Plato perforado con su sensor de pulso (Fig. 165, kit 7 SK «Elektrischer Zusatz»): sobre el eje del motor 100, delante del piñón 15 (ventana en L fija a la placa 4)
  const DISCO = 58, RD = .8;   // RD: radio medido sobre la Fig. 165 (elipse del disco ≈0,78 de la del P130 derecho, que mide Ø206 mm) → Ø ≈160 mm
  const disco = nuevo(dm); disco.position.set(X17, YM, 0);
  { const sh = new THREE.Shape(); sh.absarc(0, 0, RD, 0, 2 * Math.PI);
    for (let k = 0; k < 6; k++) { const a = (k + .5) * Math.PI / 3; sh.holes.push(new THREE.Path().absarc(.55 * Math.cos(a), .55 * Math.sin(a), .14, 0, 2 * Math.PI, true)); }
    forma(disco, sh, .06, zo(DISCO + 3), M.alloy); disco.add(en(cil(.13, .14, M.steel, 16), 0, 0, zo(DISCO + 6))); }   // cubo: el eje es el del motor (dentro del piñón 15)
  pz(disco, '—', 'sin número', 'Plato perforado de 6 agujeros con cubo (sensor de pulso)', '165', 'Kit 7 SK, sin nº de parte propio (la Fig. 165 solo lista 10, 20, 40). Va en el eje del motor 100 (el centro del disco coincide con el del piñón 15 en las Fig. 165, 171 y 158), delante de la placa 4 y detrás del brazo del U-soporte. Diámetro (≈0,78 del P130, medido en la lámina), espesor y plano a lo largo del eje ESTIMADOS');
  const sensor = nuevo(dm);
  {  // hoja en L con ventana fijada a la placa 4, a la izquierda del disco (Fig. 165), sobre el brazo tensor 22: pata vertical + pata baja; el sensor va en su extremo, delante del disco, sobre el círculo de agujeros
    const pts = [[-.55, .55], [-.15, .55], [-.15, -.15], [.55, -.15], [.55, -.55], [-.55, -.55]];
    const ang = new THREE.Shape(pts.map((v) => new THREE.Vector2(...v)));
    ang.holes.push(new THREE.Path([[-.45, -.4], [-.25, -.4], [-.25, -.05], [-.45, -.05]].map((v) => new THREE.Vector2(...v))));
    const hoja = nuevo(sensor); hoja.position.set(X17 - .8, YM - .35, 0); forma(hoja, ang, .05, zo(25), chapaPlaca);   // apoyada sobre la cara del brazo tensor 22 (o = 20 mm), sin tocar la placa
    const xh = X17 - .45, yh = YM - .32;   // cabeza del sensor: a .45 u a la izquierda y .32 u bajo el centro del disco (sobre el círculo de agujeros), 30 mm delante de su cara
    sensor.add(en(caja(.14, .14, .66, M.steel), X17 - 1.0, yh, zo(58)), en(caja(.6, .12, .12, M.steel), X17 - .72, yh, zo(92)),   // soporte desde la hoja (fuera del radio del disco) y brazo hasta la cabeza
      en(cil(.14, .12, M.steel, 16), xh, yh, zo(92)), en(cil(.1, .5, M.dark, 16), xh, yh, zo(112)),   // abrazadera y cuerpo cilíndrico
      en(cil(.06, .2, M.steel, 10), xh, yh, zo(145)), en(cilY(.03, .55, M.dark, 8), xh, yh - .3, zo(152))); }   // racor y cable
  pz(sensor, '—', 'sin número', 'Sensor de pulso con racor y cable, sobre soporte angular en L con ventana', '165', 'Kit 7 SK, sin nº de parte propio; forma tomada de la Fig. 165. Medidas y fijación ESTIMADAS: en la lámina el soporte en L se confunde con el brazo tensor 22 y con el borde de la ranura de la placa 4, así que la hoja se apoya sobre el brazo; la cabeza queda a ≈0,45 u a la izquierda y ≈0,3 u bajo el centro del disco');
  motriz.push([disco, -7.8], [sensor, -6.2]);
  motriz.push([p25, 2.8], [a26, 3.6], [h16, -6.8], [m100, 1.6], [ref, 3.6], [h15, -1.6]);
  // correas 105 y tensores 22 (3 de cada una). Recorrido deducido de las 3 etapas de la Fig. 20.
  let osc100 = 0, g110 = 0, g17 = 0, g11 = 0;
  const lazoT = (c1, r1, c2, r2, lado, z, giro, nota, dc, dt) => {
    const dx = c2[0] - c1[0], dy = c2[1] - c1[1], l = Math.hypot(dx, dy), nx = -dy / l * lado, ny = dx / l * lado;
    const rm = (r1 + r2) / 2, mid = [(c1[0] + c2[0]) / 2, (c1[1] + c2[1]) / 2], L0 = lazo([[c1, r1], [c2, r2]]).L;
    let off = rm + .09, best = 1e9;   // el rodillo empuja el ramal hasta que la correa mide 800 mm (el lazo sin rodillo mide L0)
    for (let k = 0; k <= 90; k++) { const o = rm + .09 - k * .012, e = Math.abs(lazo([[c1, r1], [c2, r2], [[mid[0] + nx * o, mid[1] + ny * o], RROL]]).L - 8); if (e < best) { best = e; off = o; } }
    const rol = [mid[0] + nx * off, mid[1] + ny * off];
    const c = correa(dm, [[c1, r1], [c2, r2], [rol, RROL]], z, .25, giro); pz(c, '105', '37750011', 'Correa dentada HTD 800-5M-25', FIG, nota);
    c.userData.trasera.detalle += `. Sin tensor el lazo mide ${Math.round(L0 * 100)} mm; el rodillo se coloca para cerrar 800 mm (hunde el ramal ${Math.round((rm + .09 - off) * 100)} mm más que el dibujo base)`;
    const th = Math.atan2(-ny, -nx) - Math.atan2(ROL0[1], ROL0[0]), D = Math.hypot(...ROL0);
    const t = nuevo(dm); t.position.set(rol[0] + nx * D, rol[1] + ny * D, z - Zm + .34); t.rotation.z = th; t.add(exc('tensor7', M.steel, [6, 0, 0]));
    pz(t, '22', '1761304019', 'Brazo tensor con 3 rodamientos (pos. 30)', FIG);
    motriz.push([c, dc], [t, dt]);
    return [c, t];
  };
  lazoT([X17, YM], paso(26), [X17, Y17], paso(130), -1, zo(OP.p17), () => osc100 * paso(26), 'Del piñón 15 del motor 100 al P130 del eje 17 (deducido)', -2.6, -.9);
  const [c16, t16] = lazoT([X17, Y17], paso(26), [X11, Y11], paso(130), -1, zo(OP.p11), () => g17 * paso(26), 'Del cubo 16 (eje 17) al P130 del eje 11 (deducido)', -5.0, -3.8);
  lazoT([X11, Y11], paso(56), [X1, 0], paso(110), 1, zo(OP.p56), () => g11 * paso(56), 'De la P56 25 (eje 11) a la P110 24 (eje 1) (deducido)', 2.4, 3.2);
  // U-soporte 12: por delante del plato del eje 17 y por detrás del del eje 11 (lámina 171); lleva el cojinete del extremo del eje 17
  const h12 = nuevo(dm), uy = [Y17 - .3, Y11 + .6];
  h12.add(en(caja(3.95, uy[1] - uy[0], .08, M.steel), -2.275, (uy[0] + uy[1]) / 2, zo(OP.web)));
  for (const x of [-4.25, -.3]) h12.add(en(caja(.08, uy[1] - uy[0], OP.web / 100, M.steel), x, (uy[0] + uy[1]) / 2, zo(OP.web / 2)));
  h12.add(en(new THREE.Mesh(new THREE.TorusGeometry(.2, .06, 10, 24), M.steel), X17, Y17, zo(OP.web + 6)));
  pz(h12, '12', '1420202012', 'Soporte en U', FIG, 'Pasa por delante del plato del eje 17 y por detrás del del eje 11 (D por la lámina 171). Medidas ESTIMADAS');
  motriz.push([h12, -3.6]);
  // Encoder pos. 14 (44600581) en su soporte 10 (1425700048): cuelga del extremo del eje 1 (Fig. 158). P24-5M-09 en el eje, P56-5M-09 en el encoder, correa 12 HTD 500-5M-09.
  const YE = 1.49, zE = zo(OP.enc);
  const pe24 = nuevo(dm); pe24.position.x = X1; rueda(pe24, 24, zE, .09, true, true); pe24.add(en(cil(.12, .2, M.steel, 16), 0, 0, zo(OP.enc - 17)));
  pz(pe24, '11', '2212100003', 'Polea dentada P24-5M-09 BB (casquillo 8, chaveta 9, arandela 27, tornillo M8x35)', '158 h02', 'Extremo del eje 1; casquillo 1425700046 y chaveta 1425700047. Plano a lo largo del eje ESTIMADO');
  const pe56 = nuevo(dm); pe56.position.set(X1, YE, 0); rueda(pe56, 56, zE, .09, true, true); pe56.add(en(cil(.13, .17, M.steel, 16), 0, 0, zo(OP.enc + 13)));
  pz(pe56, '6', '1420252008', 'Polea dentada P56-5M-09 con cubo pos. 5 (1420204012) y tornillo M6x20', '158 h02', 'Sobre el eje del encoder');
  const enc = nuevo(dm); enc.add(en(cil(.29, .62, M.dark, 24), X1, YE, zo(OP.enc - 68)), en(cil(.05, .5, M.steel, 10), X1, YE, zo(OP.enc - 25)));
  pz(enc, '14', '44600581', 'Encoder incremental', '158 h02', 'Dibujado como cilindro: forma ESTIMADA');
  const sop = nuevo(dm); sop.add(en(caja(.95, .5, .08, M.steel), -.1, YE, zo(OP.enc - 28)), en(caja(.5, .12, .5, M.steel), -.4, YE + .31, zo(OP.enc - 6)));
  pz(sop, '10', '1425700048', 'Soporte del encoder (3 tornillos M4x12, pos. 20)', '158 h02', 'Sujeción a la placa 4 y forma ESTIMADAS');
  const c12 = correa(dm, [[[X1, 0], paso(24)], [[X1, YE], paso(56)]], zE, .09, () => g110 * paso(24));
  pz(c12, '12', '37750001', 'Correa dentada HTD 500-5M-09', '158 h02', 'Del P24 del eje 1 a la P56 del encoder');
  motriz.push([pe24, -7.2], [pe56, -7.2], [enc, -6.2], [sop, -4.6], [c12, -7.4]);
  // Variante «7 SK» (Fig. 158): piñón pos. 4 (1420202030) + correa 13 HTD 835-5M-25 (37750021) en lugar del cubo 16 y su correa 105.
  // La sustitución es DEDUCIDA de 3 láminas (Fig. 158 h02, 165 y 171 h03 dibujan el piñón 4 y la correa 13 y no el cubo 16 ni su correa 105): visible por defecto;
  // variante7SK(false) vuelve a la versión de la Fig. 20 (cubo 16 + correa 105 + tensor 22).
  const v7 = nuevo(dm); v7.position.set(X17, Y17, 0);
  v7.add(exc('pinon8', M.dark, [6, 0, 0], 0, [0, 0, Zm - (OP.p11 - 34) / 100]));
  pz(v7, '4', '1420202030', 'Cubo fijador con piñón (variante 7 SK)', '158 h02', 'DEDUCIDO de 3 láminas (Fig. 158, 165 y 171): sustituye al cubo 16 (pos. 16) y a su correa 105; la Fig. 20 dibuja el cubo 16. Se cambia de versión con __tras.tras.variante7SK(false)');
  const c13 = correa(dm, [[[X17, Y17], paso(26)], [[X11, Y11], paso(130)]], zo(OP.p11), .25, () => g17 * paso(26));
  pz(c13, '13', '37750021', 'Correa dentada HTD 835-5M-25 (variante 7 SK)', '158 h02', 'DEDUCIDO de 3 láminas: reemplaza a la correa 105 del cubo 16 (ver pos. 4). A 160 mm entre ejes no cierra 835 mm (NC: sin tensor propio en las láminas)');
  motriz.push([v7, -6.8], [c13, -5.0]);
  h16.visible = c16.visible = t16.visible = false;   // el cubo 16, su correa 105 y su tensor 22 solo se ven con variante7SK(false)
  // ángulo 9 con el tornillo tensor 60 en la punta exterior (Fig. 20 hoja 02: oreja del soporte 6)
  const a9 = nuevo(raiz); bloque(a9, ['ang', aM - 252, aM - 246, B6 - 30, B6 + 30, zM + 40, zM + 180], OSC); bloque(a9, ['ang', aM - 252, aM - 190, B6 - 30, B6 + 30, zM + 174, zM + 180], OSC);
  barra(a9, mm(aM - 270, B6, zM + 90), mm(aM - 170, B6, zM + 90), K * 6, M.steel.color?.getHex() ?? OSC, 6);
  pz(a9, '9', '1420200002', 'Ángulo del tensado del conjunto (tornillo 60)', '18 y 20', 'Ubicación estimada');

  // ── Motor trifásico (Fig. 18 pos. 63 = Fig. 33), delante de la placa 4, con la correa 31 hasta la polea 25
  const BAJA = Y11 + 2.13, LADO = X11 + 2.04;   // arriba a la derecha del eje 11, centros a 295 mm (correa 800-5M-15), en diagonal; antes iba a la izquierda, donde ahora está el motor 100
  const brida = nuevo(dm); brida.position.x = LADO;
  { const s = new THREE.Shape(); s.moveTo(-.9, -.6); s.lineTo(.6, -.9); s.quadraticCurveTo(1.05, 0, .75, .85); s.lineTo(-.55, .85); s.lineTo(-.95, .3); s.closePath();
    s.holes.push(new THREE.Path().absarc(0, 0, .5, 0, Math.PI * 2, true));
    const ran = new THREE.Path(); ran.absarc(0, 0, .8, -.55, .55, false); ran.absarc(0, 0, .72, .55, -.55, true); s.holes.push(ran);
    brida.add(en(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .08, bevelEnabled: false }), chapaPlaca), 0, BAJA, Zm + 1.4)); }
  pz(brida, '2', '881807', 'Placa del motor con ranura curva', '33');
  const m3 = nuevo(dm); m3.position.x = LADO;
  m3.add(en(cil(.62, 1.7, M.dark), 0, BAJA, Zm + 2.4), en(cil(.68, .14, M.steel), 0, BAJA, Zm + 1.55), en(cil(.66, .35, M.steel), 0, BAJA, Zm + 3.4), en(caja(.6, .6, .75, M.steel), -.8, BAJA, Zm + 2.2));
  for (let k = 0; k < 6; k++) m3.add(en(cil(.66, .05, M.steel), 0, BAJA, Zm + 1.85 + k * .22));
  // El motor va DENTRO de la caja (detrás de la pared delantera, b ≥ 617): cuerpo hacia las tapas traseras, polea hacia el frente.
  // Brida y motor se dibujan en espejo en fondo (4 % más cortos para que quepan antes de las tapas): medidas estimadas.
  for (const o of [brida, m3]) { o.scale.z = -.96; o.position.z = Zm + .95 + .96 * (Zm + 1.4); }
  pz(m3, '1', '40108663', 'Motor trifásico (conjunto pos. 63 · 1420206000)', '33 y 18', 'Medidas estimadas');
  // detalle de la Fig. 33: tapa del ventilador, tapa de la bornera y los 4 tornillos de la brida
  m3.add(en(cil(.52, .22, M.dark), 0, BAJA, Zm + 3.68), en(cil(.11, .06, M.dark, 16), -1.1, BAJA, Zm + 2.2));
  // eje del motor hasta la P28, que ahora comparte plano con la P56 25 (m3 va escalado en z: se corrige la posición y el largo)
  m3.add(en(cil(.09, 1.3 / .96, M.steel, 12), 0, BAJA, (Zm + .95 + .96 * (Zm + 1.4) - (Zm + .9)) / .96));
  for (let k = 0; k < 4; k++) m3.add(en(cil(.07, .1, M.dark, 6), .57 * Math.cos(k * Math.PI / 2 + .79), BAJA + .57 * Math.sin(k * Math.PI / 2 + .79), Zm + 1.38));
  const p4 = nuevo(dm); p4.position.set(LADO, BAJA, 0); rueda(p4, 28, zo(OP.p56 - 25), .15, true);  pz(p4, '4', '1420601001', 'Polea dentada P28-5M-15', '33', 'Va junto a la P56 25 (comparten plano); el eje del motor trifásico cruza hasta ella: ESTIMADO');
  for (const [z, r, pos, nro] of [[Zm + 1.3, .17, '3', '1420206001'], [Zm + 1.04, .22, '5', '73121007']]) { const g = nuevo(dm); g.add(en(cil(r, .07, M.steel), LADO, BAJA, z)); pz(g, pos, nro, 'Arandela del eje del motor', '33'); trifasico.push([g, pos === '3' ? .6 : -1.4]); }
  let gEje = 0;
  const c31 = correa(dm, [[[X11, Y11], paso(56)], [[LADO, BAJA], paso(28)]], zo(OP.p56 - 25), .15, () => gEje * paso(56));
  pz(c31, '31', '37750006', 'Correa dentada HTD 800-5M-15', '18');
  trifasico.push([m3, -3], [brida, -1.4], [p4, -.5], [c31, -2.8]);
  conjuntos.push({ nombre: 'Eje motriz', eje: [0, 0, 1], unidad: U, piezas: motriz }, { nombre: 'Motor trifásico', eje: [0, 0, 1], unidad: U, piezas: trifasico });

  // ── Fig. 18 pos. 82: soporte con caja de preinstalación (pos. 78 · 1427400402), en la pared lateral
  const s82 = nuevo(raiz); bloque(s82, ['s82', E.cajaCorte1 + 3, col40[0] - 155, PB - 40, PB - 36, zF - 60, zF + 150], OSC);
  pz(s82, '82', '1420204017', 'Soporte de la caja de cables', '18 hoja 03', 'Ubicación estimada');
  const cx = nuevo(raiz); bloque(cx, ['caja', E.cajaCorte1 + 7, col40[0] - 160, PB - 36, PB - 12, zF - 20, zF + 120], NEGRO);
  pz(cx, '—', 'sin número', 'Caja sobre el soporte 82', '18 hoja 03', 'Dibujada sin posición en la lámina');

  // ── Animación: las poleas con motor paso a paso salen, esperan y VUELVEN una vez por ciclo (video); la cadena gira continuo
  let phiAntes = null, total = 0, excCero = null;
  // giro de la polea del excavador A, medido en el marco de su estación (así plato y palanca van juntos)
  const giroExc = (m) => {
    poleaExc.updateWorldMatrix(true, false); m.updateWorldMatrix(true, false);
    const inv = m.matrixWorld.clone().invert(), p = (x) => new THREE.Vector3(x, 0, 0).applyMatrix4(poleaExc.matrixWorld).applyMatrix4(inv);
    const d = p(1).sub(p(0)), t = Math.atan2(d.y, d.x);
    excCero ??= t;
    return Math.atan2(Math.sin(t - excCero), Math.cos(t - excCero));
  };
  for (const u of oscilan) if (u.exc) giroExc(u.m);   // el cero es la pose de reposo de la carga, no la del primer cuadro (?phi=)
  return {
    tapas, conjuntos, sm1,   // sm1: estación del plato 1 (SM1), la mueve la biela del grupo 5
    ocultar: false,   // ?vista=trasera: las sacadas no se dibujan
    todas(v) { for (const t of tapas) t.meta = v ? 1 : 0; },
    discoSensor(v = true) { disco.visible = sensor.visible = v; },
    variante7SK(v = true) { v7.visible = c13.visible = v; h16.visible = c16.visible = t16.visible = !v; },
    placasTransparentes(si = !placas[0].userData.vidrio) {   // todas juntas: las placas vecinas se solapan
      const vidrio = new THREE.MeshBasicMaterial({ color: 0x8fb4e8, transparent: true, opacity: .15, depthWrite: false });
      for (const p of placas) { p.userData.vidrio = si; p.traverse((o) => { if (!o.isMesh || o.material.isShaderMaterial) return; o.userData.solido ||= o.material; o.material = si ? vidrio : o.userData.solido; }); }
    },
    animar(k, phi) {
      for (const t of tapas) { t.t += (t.meta - t.t) * k; abate(t.g, t.t); t.g.visible = !(this.ocultar && t.t > .98); }
      const todas = Math.min(...tapas.map((t) => t.t));   // los tirantes salen cuando se quitan todas
      abate(tirantes, todas); tirantes.visible = !(this.ocultar && todas > .98);
      if (phiAntes !== null) total += ((phi - phiAntes + 540) % 360) - 180; else total = 0;
      phiAntes = phi;
      const s = smooth(60, 90, phi) * (1 - smooth(210, 250, phi));
      for (const u of oscilan) {
        u.ang = u.exc ? giroExc(u.m) : u.de ? u.de.ang * 56 / 110 : u.amp * Math.PI / 180 * s;
        u.polea.rotation.z = u.ang;
        for (const o of u.sigue || []) o.rotation.z = u.ang;
        if (!u.pin) continue;
        u.pin.rotation.z = u.ang * (u.dientes / 26);
        u.enc.rotation.z = u.pin.rotation.z * (28 / 42);
      }
      g110 = total * Math.PI / 180 * E.cadenaEslabonesTramo / E.ruedaCadenaDientes;
      g11 = g110 * 110 / 56; g17 = g11 * 130 / 26; osc100 = g17 * 130 / 26;   // cadena: P110 ← P56 25 (eje 11) ← cubo 16 (eje 17) ← piñón 15 (motor 100)
      gEje = g11;                        // la correa 31 del trifásico comparte la P56 25 (ilustrativo)
      g24.rotation.z = g110; h15.rotation.z = osc100; disco.rotation.z = osc100; pe24.rotation.z = g110; pe56.rotation.z = g110 * 24 / 56;
      for (const o of [g18[0], h16, v7]) o.rotation.z = g17;
      for (const o of [g18[1], p25]) o.rotation.z = g11;
      p4.rotation.z = gEje * 2;
      for (const c of correas) { const d = c.giro(); for (const [m, f] of c.marcas) { const q = c.l.at(d + f * c.l.L * 2.1); m.position.set(q[0], q[1], c.z); } }
    },
  };
}
