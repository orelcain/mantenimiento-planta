// Despiece genérico: cada conjunto separa sus piezas a lo largo de su eje, como en la lámina, con el nº de posición.
// registrar({ nombre, eje: [x,y,z] en la escena, unidad, piezas: [[obj, distancia, pos?]] }); alternar(id); animar(k, camara).
export function despiece({ THREE }) {
  const lista = [], capa = document.body.appendChild(document.createElement('div'));
  capa.className = 'despiece-rotulos';
  capa.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden';
  const rotulo = (txt) => {
    const e = capa.appendChild(document.createElement('span'));
    e.textContent = txt; e.hidden = true;
    e.style.cssText = 'position:absolute;transform:translate(-50%,-50%);background:#fff;border:1px solid #161b26;border-radius:10px;padding:0 6px;font:600 12px/18px system-ui;color:#161b26';
    return e;
  };
  return {
    registrar({ nombre, eje, unidad = 1, piezas }) {
      const id = lista.length, dir = new THREE.Vector3(...eje).normalize().multiplyScalar(unidad);
      lista.push({
        nombre, dir, t: 0, meta: 0,
        piezas: piezas.map(([obj, d, pos]) => {
          obj.userData.despiece = id;
          return { obj, d, base: obj.position.clone(), e: rotulo(pos ?? obj.userData.trasera?.nombre.split(' · ')[0] ?? '') };
        }),
      });
      return id;
    },
    abierto: (id) => !!lista[id].meta,
    alternar(id) { lista[id].meta = lista[id].meta ? 0 : 1; return !!lista[id].meta; },
    animar(k, camara) {
      for (const c of lista) {
        if (!c.meta && !c.t) continue;
        c.t += (c.meta - c.t) * k;
        if (Math.abs(c.meta - c.t) < .002) c.t = c.meta;
        for (const p of c.piezas) {
          const padre = p.obj.parent; padre.updateWorldMatrix(true, false);
          const w = padre.localToWorld(p.base.clone()).addScaledVector(c.dir, p.d * c.t);
          p.obj.position.copy(padre.worldToLocal(w));
          p.e.hidden = c.t < .6 || p.e.textContent === '—';
          if (p.e.hidden) continue;
          p.obj.updateWorldMatrix(false, true);
          const q = new THREE.Box3().setFromObject(p.obj).getCenter(new THREE.Vector3()).project(camara);
          p.e.style.left = (q.x + 1) / 2 * innerWidth + 'px'; p.e.style.top = (1 - q.y) / 2 * innerHeight + 'px';
        }
      }
    },
  };
}
