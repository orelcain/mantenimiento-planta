// Modo «Señalar»: tocar una parte, anotar qué está mal y copiar la lista para pegarla en el chat.
export function senalar({ THREE, scene, camara, canvas, INFO }) {
  const CLAVE = 'b142-senalados';
  let activo = false, abajo = null, marcado = null;
  const lista = JSON.parse(localStorage.getItem(CLAVE) || '[]');
  const boton = document.createElement('button');
  boton.textContent = 'Señalar'; boton.setAttribute('aria-pressed', 'false');
  document.querySelector('header').append(boton);
  const caja = document.createElement('aside');
  caja.style.cssText = 'left:12px;right:auto;z-index:3'; caja.hidden = true;
  document.body.append(caja);
  const guardar = () => localStorage.setItem(CLAVE, JSON.stringify(lista));

  function pintar() {
    caja.innerHTML = '<h2>Partes señaladas</h2><div>Toca una parte de la máquina y escribe qué está mal.</div>';
    lista.forEach((p, i) => {
      const t = document.createElement('div'); t.style.marginTop = '8px';
      const n = document.createElement('b'); n.textContent = `${i + 1}. ${p.codigo} · ${p.nombre}`;
      const a = document.createElement('textarea'); a.value = p.nota; a.rows = 2; a.style.width = '100%';
      a.oninput = () => { p.nota = a.value; guardar(); };
      const q = document.createElement('button'); q.textContent = 'Quitar'; q.onclick = () => { lista.splice(i, 1); guardar(); pintar(); };
      t.append(n, a, q); caja.append(t);
    });
    const fila = document.createElement('div'); fila.className = 'row';
    const copiar = document.createElement('button'); copiar.textContent = 'Copiar lista';
    const texto = document.createElement('textarea'); texto.rows = 4; texto.style.width = '100%'; texto.hidden = true;
    copiar.onclick = async () => {
      texto.value = lista.map((p, i) => `${i + 1}. ${p.codigo} (${p.nombre}, en ${p.punto}): ${p.nota || 'sin nota'}`).join('\n');
      try { await navigator.clipboard.writeText(texto.value); copiar.textContent = 'Copiada: pégala en el chat'; }
      catch { texto.hidden = false; texto.select(); }
    };
    fila.append(copiar); caja.append(fila, texto);
  }

  boton.onclick = () => {
    activo = !activo; boton.setAttribute('aria-pressed', activo); caja.hidden = !activo;
    canvas.style.cursor = activo ? 'crosshair' : '';
    canvas.dataset.senalar = activo ? '1' : '';
    if (activo) pintar(); else desmarcar();
  };
  const desmarcar = () => { if (marcado) { marcado.o.material = marcado.mat; marcado = null; } };

  const ray = new THREE.Raycaster();
  // En fase de captura sobre window: en este modo el toque no abre fichas ni mueve tapas.
  addEventListener('pointerdown', (e) => { abajo = [e.clientX, e.clientY]; }, true);
  addEventListener('pointerup', (e) => {
    if (!activo || e.target !== canvas || !abajo || Math.hypot(e.clientX - abajo[0], e.clientY - abajo[1]) > 5) return;
    // sin stopPropagation: la cámara necesita recibir el «soltar»
    ray.setFromCamera(new THREE.Vector2(e.clientX / innerWidth * 2 - 1, 1 - e.clientY / innerHeight * 2), typeof camara === 'function' ? camara() : camara);
    const visible = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    const golpe = ray.intersectObjects(scene.children, true).find((h) => h.object.isMesh && visible(h.object));
    if (!golpe) return;
    let g = null; for (let o = golpe.object; o; o = o.parent) if (INFO[o.userData.id]) g = o;   // el grupo entero: así cada pieza tiene código propio
    const mallas = []; (g || scene).traverse((o) => { if (o.isMesh) mallas.push(o); });
    const id = g ? g.userData.id : '0';
    const codigo = `G${id}-${mallas.indexOf(golpe.object) + 1}`;
    desmarcar();
    marcado = { o: golpe.object, mat: golpe.object.material };
    golpe.object.material = new THREE.MeshBasicMaterial({ color: 0xff8a00, side: THREE.DoubleSide });
    if (!lista.some((p) => p.codigo === codigo)) {
      const p = golpe.point;
      lista.push({ codigo, nombre: g ? INFO[id][0] : 'sin grupo', punto: [p.x, p.y, p.z].map(Math.round).join(' '), nota: '' });
      guardar();
    }
    pintar(); caja.querySelectorAll('textarea')[lista.findIndex((p) => p.codigo === codigo)]?.focus();
  }, true);
}
