// PASO A PASO VISUAL de despiece (módulo reutilizable). Método completo: taller-3d/manual499/METODO_DESPIECE.md
//
//   const pp = pasoAPaso({ THREE, piezas, pasos, camara, area, marcar, alCambiar, abrirLista, cerrar });
//   pp.mostrar(0)   abre la barra de pasos      pp.ir(n) salta a un paso       pp.cerrar() vuelve todo a su sitio
//   pp.animar(camara)  llamarlo UNA VEZ por cuadro (mueve las piezas y coloca el rótulo de la herramienta)
//
// piezas: [{ k, g, d }]  k = clave de la pieza, g = su THREE.Group (posición 0 = armada), d = distancia de salida por defecto
//         (en unidades de la escena; el signo es el sentido). Una misma k puede repetirse (arandelas bajo cabeza y bajo tuerca).
// pasos:  [{ texto, corto, piezas: [k…], dir?: [x,y,z], dist?, herramienta? }]
//         texto  = explicación completa (la lista)   corto = UNA línea de apoyo bajo el contador
//         piezas = las que SALEN en este paso (salen en ese orden, escalonadas; las de pasos anteriores se quedan fuera;
//                  una pieza sale en el PRIMER paso donde aparece). [] = paso sin movimiento (seguridad, armado).
//         dir    = dirección de salida en el marco de las piezas (por defecto [0,0,1]); dist = distancia que reemplaza a la d de cada pieza:
//                  un número (todas) o { k: distancia } (solo esas; las demás conservan su d). Sirve para sacar un subconjunto como una unidad.
//         herramienta = { tipo: 'allen' | 'llave' | 'manual', medida: '6 mm', k: pieza donde se apoya, hijo?: nº de hijo del grupo
//                         (p. ej. un tornillo de varios), n?: cuál de las piezas repetidas, sobre?: «tornillo 25 (M8)» }  o un arreglo de ellas
// Al avanzar: se enciende el rótulo con la herramienta y su medida junto a la cabeza (línea guía), y recién ahí las piezas salen por
// su eje con movimiento suave. Retroceder las devuelve en orden inverso. Funciona a mano, con las flechas ◀ ▶ y en el celular.
// marcar(ksDelPaso, ksDondeVaLaHerramienta) lo pone el anfitrión (naranjo = lo que sale, azul = donde se aplica la herramienta).
// area() → { x0, y0, x1, y1 }: zona de pantalla libre para el rótulo (fuera de las barras).
const NOMBRE = { allen: 'Llave allen', llave: 'Llave de boca', manual: 'A mano' };
const ICONO = {
  allen: '<path d="M7 4v26h24" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="7" cy="4" r="3" fill="currentColor"/>',
  llave: '<g transform="rotate(-40 20 20)"><rect x="3" y="17" width="22" height="6" rx="3" fill="currentColor"/><path d="M23 11h9v18h-9v-6h4v-6h-4z" fill="currentColor"/></g>',
  manual: '<path d="M12 30V14a2 2 0 0 1 4 0v8m0-10a2 2 0 0 1 4 0v10m0-8a2 2 0 0 1 4 0v8m0-6a2 2 0 0 1 4 0v8c0 5-3 8-8 8h-3c-4 0-6-3-8-6l-2-4a2 2 0 0 1 4-1l2 3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
};

export function pasoAPaso({ THREE, piezas, pasos, camara, area, marcar, alCambiar = () => {}, abrirLista = () => {}, cerrar = () => {}, encuadre = () => {}, titulo = 'Orden deducido de la lámina' }) {
  const css = document.head.appendChild(document.createElement('style'));
  css.textContent = `
    #ppBarra{position:fixed;left:8px;right:8px;bottom:8px;z-index:4;box-sizing:border-box;width:min(720px,calc(100% - 16px));margin:0 auto;padding:8px 10px;background:rgba(255,255,255,.96);border:1px solid #c3cad4;border-radius:10px;box-shadow:0 2px 10px rgba(0,0,0,.18);touch-action:manipulation}
    @media (min-width:601px){ body:has(#excbPanel:not([hidden])) #ppBarra{margin:0;left:8px;right:292px;width:auto} }
    #ppBarra[hidden]{display:none}
    #ppBarra .ppFila{display:flex;align-items:center;gap:6px}
    #ppBarra .ppCont{font:700 16px/1.2 system-ui;color:#161b26} #ppBarra .ppOrden{font:500 12px/1.2 system-ui;color:#4a5363}
    #ppBarra .ppCab{flex:1;min-width:0}
    #ppBarra .ppTexto{margin:6px 0 8px;font:500 14px/1.3 system-ui;color:#161b26;min-height:18px}
    #ppBarra button{min-height:44px;min-width:44px;font:600 15px system-ui;border:1px solid #98a2b3;background:#f2f4f7;border-radius:8px;touch-action:manipulation;cursor:pointer}
    #ppBarra button.ppMov{flex:1;min-height:48px;background:#ff8a00;color:#161b26;border-color:#c46a00} #ppBarra button.ppMov.ppAtras{background:#f2f4f7;border-color:#98a2b3}
    #ppBarra button:disabled{opacity:.4;cursor:default}
    #ppHerr{position:fixed;inset:0;z-index:3;pointer-events:none;overflow:hidden}
    #ppHerr svg.ppLinea{position:absolute;inset:0;width:100%;height:100%}
    #ppHerr .ppRot{position:absolute;display:flex;gap:8px;align-items:center;box-sizing:border-box;max-width:min(230px,60vw);padding:5px 9px 5px 6px;background:#fff;border:2px solid #1e78e6;border-radius:10px;color:#08306b;box-shadow:0 2px 8px rgba(0,0,0,.28);font:700 14px/1.2 system-ui}
    #ppHerr .ppRot svg{flex:none;width:34px;height:34px;color:#1e78e6} #ppHerr .ppRot small{display:block;font:500 12px/1.2 system-ui;color:#33405a}
    #ppHerr .ppRot[hidden]{display:none}`;
  const el = (tag, attr = {}, ...h) => { const e = Object.assign(document.createElement(tag), attr); e.append(...h); return e; };
  const cont = el('b', { className: 'ppCont' }), orden = el('span', { className: 'ppOrden', textContent: titulo }), texto = el('p', { className: 'ppTexto' });
  const bAtras = el('button', { className: 'ppMov ppAtras', textContent: '◀ Retroceder', onclick: () => ir(i - 1) });
  const bSig = el('button', { className: 'ppMov', textContent: 'Avanzar ▶', onclick: () => ir(i + 1) });
  const bLista = el('button', { textContent: 'Lista', title: 'Todos los pasos', 'aria-label': 'Lista de pasos', onclick: () => abrirLista() });
  const bX = el('button', { textContent: '✕', title: 'Cerrar el paso a paso y armar todo', 'aria-label': 'Cerrar el paso a paso', onclick: () => cerrarTodo() });
  const barra = document.body.appendChild(el('div', { id: 'ppBarra', hidden: true },
    el('div', { className: 'ppFila' }, el('div', { className: 'ppCab' }, cont, el('br'), orden), bLista, bX), texto, el('div', { className: 'ppFila' }, bAtras, bSig)));
  const capa = document.body.appendChild(el('div', { id: 'ppHerr' }));
  const NS = 'http://www.w3.org/2000/svg';
  const svg = capa.appendChild(document.createElementNS(NS, 'svg')); svg.setAttribute('class', 'ppLinea');

  // primer paso donde sale cada pieza, y la dirección/distancia de ese paso
  const primero = new Map();
  pasos.forEach((p, n) => p.piezas.forEach((k) => { if (!primero.has(k)) primero.set(k, n); }));
  const est = new Map(piezas.map((p) => [p, { t: 0, de: 0, a: 0, t0: 0 }]));
  const ease = (u) => u * u * (3 - 2 * u), DUR = 650, ESPERA = 380, ESCALON = 110;
  let i = -1, rots = [];
  const dirDe = (p) => { const s = pasos[primero.get(p.k)], d = s?.dist; return new THREE.Vector3(...(s?.dir ?? [0, 0, 1])).normalize().multiplyScalar(typeof d === 'object' ? d[p.k] ?? p.d : d ?? p.d); };

  function ir(n) {
    n = Math.max(0, Math.min(pasos.length - 1, n));
    const ahora = performance.now(), salto = Math.abs(n - i) > 1 || i < 0, avanza = n > i;
    i = n;
    for (const p of piezas) {
      const f = primero.get(p.k), meta = f !== undefined && f <= n ? 1 : 0, e = est.get(p);
      if (e.a === meta) continue;
      const orden = pasos[f]?.piezas.indexOf(p.k) ?? 0, tot = pasos[f]?.piezas.length ?? 1;
      e.de = e.t; e.a = meta;
      e.t0 = ahora + (salto ? 0 : meta ? ESPERA + orden * ESCALON : (tot - 1 - orden) * ESCALON);
    }
    const s = pasos[n], hs = [].concat(s.herramienta ?? []);
    marcar(s.piezas, hs.map((h) => h.k));
    for (const r of rots) r.e.remove();
    rots = hs.map((h) => {
      const tipo = h.tipo ?? 'manual';
      const e = capa.appendChild(el('div', { className: 'ppRot', hidden: true }));
      e.innerHTML = `<svg viewBox="0 0 40 34" aria-hidden="true">${ICONO[tipo]}</svg><div>${h.nombre ?? NOMBRE[tipo]}${h.medida ? ' ' + h.medida : ''}${h.sobre ? `<small>${h.sobre}</small>` : ''}</div>`;
      const l = svg.appendChild(document.createElementNS(NS, 'line')), c = svg.appendChild(document.createElementNS(NS, 'circle'));
      l.setAttribute('stroke', '#1e78e6'); l.setAttribute('stroke-width', '2.5'); c.setAttribute('r', '6'); c.setAttribute('fill', '#1e78e6'); c.setAttribute('stroke', '#fff'); c.setAttribute('stroke-width', '2');
      return { h, e, l, c };
    });
    svg.replaceChildren(...rots.flatMap((r) => [r.l, r.c]));
    pintar();
    alCambiar(n);
    return avanza;
  }
  function pintar() {
    const s = pasos[i];
    cont.textContent = `Paso ${i + 1} de ${pasos.length}`; texto.textContent = s?.corto ?? s?.texto ?? '';
    bAtras.disabled = i <= 0; bSig.disabled = i >= pasos.length - 1;
    document.documentElement.style.setProperty('--ppAlto', barra.hidden ? '0px' : barra.offsetHeight + 8 + 'px');
  }
  function mostrar(n = 0) { barra.hidden = false; ir(n); document.documentElement.style.setProperty('--ppAlto', barra.offsetHeight + 8 + 'px'); encuadre(); }
  function cerrarTodo() { reiniciar(); cerrar(); }
  // vuelve todo a su sitio de inmediato (sin animar): al cerrar o salir
  function reiniciar() {
    i = -1; barra.hidden = true; marcar([], []);
    for (const r of rots) r.e.remove();
    rots = []; svg.replaceChildren();
    for (const p of piezas) { const e = est.get(p); e.t = e.de = e.a = 0; p.g.position.set(0, 0, 0); }
    document.documentElement.style.setProperty('--ppAlto', '0px');
  }
  addEventListener('keydown', (e) => {
    if (barra.hidden || e.target.closest?.('input,textarea,select') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowRight') { ir(i + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { ir(i - 1); e.preventDefault(); }
  });
  addEventListener('resize', () => { if (!barra.hidden) pintar(); });

  const v = new THREE.Vector3(), caja = new THREE.Box3();
  function animar(cam) {
    if (i < 0) return;
    const ahora = performance.now();
    for (const p of piezas) {
      const e = est.get(p);
      if (ahora >= e.t0 && e.t !== e.a) { const u = Math.min(1, (ahora - e.t0) / DUR); e.t = e.de + (e.a - e.de) * ease(u); if (u >= 1) e.t = e.a; }
      p.g.position.copy(dirDe(p)).multiplyScalar(e.t);
    }
    // rótulo de la herramienta junto a la cabeza, con línea guía; se acomoda dentro del área libre sin tapar el punto
    const z = area(), puestos = [], w = innerWidth, h = innerHeight;
    for (const r of rots) {
      const ps = piezas.filter((p) => p.k === r.h.k), p = ps[r.h.n ?? 0] ?? ps[0];
      if (!p) { r.e.hidden = true; continue; }
      p.g.updateWorldMatrix(true, true);
      caja.setFromObject(p.g.children[r.h.hijo ?? 0] ?? p.g).getCenter(v).project(cam);
      const ax = (v.x + 1) / 2 * w, ay = (1 - v.y) / 2 * h;
      r.e.hidden = v.z > 1;
      if (r.e.hidden) continue;
      const rw = r.e.offsetWidth, rh = r.e.offsetHeight;
      let mejor = null;
      for (const [dx, dy] of [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]]) {
        const sep = 46;
        let x = dx > 0 ? ax + sep : dx < 0 ? ax - sep - rw : ax - rw / 2, y = dy < 0 ? ay - sep - rh : ay + sep;
        x = Math.max(z.x0 + 4, Math.min(z.x1 - rw - 4, x)); y = Math.max(z.y0 + 4, Math.min(z.y1 - rh - 4, y));
        const cruza = puestos.some((q) => x < q[0] + q[2] && x + rw > q[0] && y < q[1] + q[3] && y + rh > q[1]);
        const sobre = ax > x - 18 && ax < x + rw + 18 && ay > y - 18 && ay < y + rh + 18;   // tapa el punto
        const mala = (cruza ? 2 : 0) + (sobre ? 1 : 0);
        if (!mejor || mala < mejor.mala) mejor = { x, y, mala };
        if (!mala) break;
      }
      puestos.push([mejor.x, mejor.y, rw, rh]);
      r.e.style.left = mejor.x + 'px'; r.e.style.top = mejor.y + 'px';
      const bx = Math.max(mejor.x, Math.min(mejor.x + rw, ax)), by = Math.max(mejor.y, Math.min(mejor.y + rh, ay));
      r.l.setAttribute('x1', bx); r.l.setAttribute('y1', by); r.l.setAttribute('x2', ax); r.l.setAttribute('y2', ay);
      r.c.setAttribute('cx', ax); r.c.setAttribute('cy', ay);
    }
  }
  return {
    mostrar, ir, cerrar: reiniciar, animar, pintar,
    get indice() { return i; }, get activo() { return i >= 0 && !barra.hidden; }, total: pasos.length,
    alto: () => (barra.hidden ? 0 : barra.offsetHeight + 8),
    estaFuera: (k) => { const p = piezas.find((x) => x.k === k); return p ? est.get(p).t : 0; },
    quieto: () => piezas.every((p) => { const e = est.get(p); return e.t === e.a; }),
  };
}
