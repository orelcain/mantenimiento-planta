// Platos P130 y P110: geometría de taller-3d/segmento-htd-b142 (Fig. 25). Reemplaza la 'polea130' del excavador y añade
// 'polea110', así excPart/excFrame las montan igual que cualquier otra pieza. La P110 es ESTIMADA.
import GEO from '../js/piezas/excavador-geo.js';
import { PIEZAS } from '../js/piezas/excavador.js';
import SEG from './segmento-htd-b142-geo.js';

Object.assign(GEO, SEG);
PIEZAS.polea110 = { n: 'P110', nombre: 'Polea dentada P110-5M-25 · 1420204001', fig: 'Forma estimada a partir de la Fig. 25', mat: 'alloy', f: 1 };

/** b (mm) de la cara ciega del plato: 30 de ancho centrados en la correa (b = 34). */
export const ORG_PLATO = [19, 0, 0];
export const acerar = (o, M) => { if (o.name.includes(':tornillo')) o.children[0].material = M.steel; return o; };
