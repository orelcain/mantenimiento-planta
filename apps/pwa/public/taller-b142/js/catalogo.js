/* =========================================================================
   Catálogo de piezas para el selector de los talleres.
   Fuente: catálogo de repuestos 499 de la BAADER 142 (EK 1420000821, 10-12-2014),
   extraído en la PWA (data/codigos-fabricante/baader-142.json, solo lectura).
   SAP: el mapeo nº de material → código SAP vive en el maestro `repuestos` de la PWA
   (Firestore); aquí va solo la copia local que existe. Si se agrega un código a SAP, el rótulo
   lo muestra con su botón de copiar.
   ========================================================================= */

/** Fig. 149 «Carro 1421720000/A6», págs. 431-434: posición → [nº de material, descripción, cantidad]. */
export const FIG149 = {
  1: ['1422003001', 'Placa, abajo', 1], 2: ['1422003027', 'Eje', 2], 3: ['31781605', 'Arandela de ajuste', 4],
  4: ['1422003029', 'Segmento dentado', 1], 5: ['1422003039', 'Segmento dentado', 1], 6: ['30810810', 'Tornillo hexagonal', 2],
  7: ['38030218', 'Resorte de brazos', 1], 8: ['38030219', 'Resorte de brazos', 1], 9: ['1422002009', 'Placa', 2],
  10: ['4630430009', 'Rodillo', 4], 11: ['1422003103', 'Perno con collar', 1], 12: ['1422003103', 'Perno con collar', 1],
  13: ['1422003028', 'Excéntrico', 2], 14: ['30810830', 'Tornillo hexagonal', 2], 15: ['1422003030', 'Grapa, izquierda', 1],
  16: ['1422003031', 'Grapa, derecha', 1], 20: ['1422003017', 'Excéntrico', 2], 21: ['1422003032', 'Palanca', 1],
  22: ['1422003036', 'Palanca', 1], 23: ['73121008', 'Arandela', 2], 24: ['30810820', 'Tornillo hexagonal', 2],
  25: ['1422002011', 'Perno con collar', 2], 30: ['1422003046', 'Palanca, completo', 1], 31: ['31801010', 'Arandela', 1],
  32: ['38020242', 'Resorte de disco', 1], 33: ['30831010', 'Tuerca hexagonal', 1], 34: ['1422003047', 'Centraje', 2],
  35: ['30810812', 'Tornillo hexagonal', 2], 36: ['37310206', 'Eslabón, ejecución b', 1], 40: ['1422003008', 'Guía', 2],
  41: ['32821050', 'Pasador cilíndrico', 4], 42: ['1422003042', 'Parte superior', 1], 43: ['1422003108', 'Guía', 2],
  44: ['1422003107', 'Casquillo distanciador', 4], 45: ['1422003019', 'Grapa de cola, izquierda', 1],
  46: ['1422003020', 'Grapa de cola, derecha', 1], 47: ['1422003021', 'Tornillo', 2], 50: ['30810608', 'Tornillo hexagonal', 4],
  51: ['31800064', 'Arandela', 4],
};

/** Fig. 151 «Parte superior 1422003042/A2» (pos. 42 de la Fig. 149), págs. 438-439: posición → [nº de material, descripción, cantidad]. */
export const FIG151 = {
  1: ['1422003010', 'Placa, superior', 1], 2: ['1422003104', 'Corredera, completo', 1], 3: ['1422003114', 'Casquillo con borde', 2],
  4: ['1422003115', 'Arandela', 2], 5: ['31060208', 'Arandela de cierre 8,7/13,5x2', 2], 6: ['30810830', 'Tornillo hexagonal M8x30', 1],
  7: ['30810840', 'Tornillo hexagonal M8x40', 1], 8: ['20600080', 'Tuerca hexagonal M8', 2], 9: ['30810825', 'Tornillo hexagonal M8x25', 1],
  10: ['38010160', 'Resorte de tracción 2,5x21x80', 1], 11: ['30811065', 'Tornillo hexagonal M10x65', 4],
};
/** Fig. 153 «Taco de corredera» (Gleitstein) 1422003088, catálogo 499, pág. 441: los 2 tacos de la corredera (pos. 2 de la Fig. 151). Nodo `u2t`. */
export const FIG153 = { 1: ['1422003088', 'Taco de corredera', 2] };
/** Nodo del modelo (taller-3d/carro-b142) → posición de la Fig. 151. Los nodos de la 42 llevan pos. 42 en el layout. */
export const NODO153 = { u2t: 1 };
export const NODO151 = { p42: 1, u2: 2, u3: 3, u4: 4, u5: 5, u6: 6, u7: 7, u8: 8, u9: 9, u10: 10, u11: 11 };

/** nº de material → código SAP. Copia local: apps/pwa/public/planos/baader-142-860 y -888/partes.json (04-12).
 *  Las demás piezas no tienen SAP en los datos locales (el maestro `repuestos` está en Firestore). */
export const SAP = { 41702013: '3300016112', 42303107: '3300098470', 44600581: '3300070291', 38010160: '3300011875' };

/** Ficha de una pieza del carro (Fig. 149; la 42 por nodo, Fig. 151) a partir de su posición y del nombre que usa el modelo. */
export function fichaCarro(pos, { nombre = '', nodo = '' } = {}) {
  if (String(pos) === '42' && NODO153[nodo]) {      // los tacos de la corredera: Fig. 153
    const [material, desc, cantidad] = FIG153[NODO153[nodo]];
    return { pos: '2', nombre: desc, nombreModelo: '', material, sap: SAP[material] || '', cantidad, fuente: 'Fig. 153 · catálogo 499 · pág. 441 · Gleitstein de la pos. 2 de la Fig. 151', nodo };
  }
  const p151 = String(pos) === '42' ? NODO151[nodo] : undefined;      // la 42 va despiezada: ficha de la Fig. 151
  if (p151) {
    const [material, desc, cantidad] = FIG151[p151];
    return { pos: String(p151), nombre: desc, nombreModelo: '', material, sap: SAP[material] || '', cantidad, fuente: 'Fig. 151 · catálogo 499 · págs. 438-439 · pos. 42 de la Fig. 149', nodo };
  }
  const c = FIG149[pos];
  const material = c?.[0] || '';
  const norm = (t) => String(t).toLowerCase().replace(/[^a-záéíóúñ0-9]/g, '');
  return {
    pos: String(pos), nombre: c?.[1] || nombre, nombreModelo: nombre && c && norm(nombre) !== norm(c[1]) ? nombre : '',
    material, sap: SAP[material] || '', cantidad: c?.[2] || '', fuente: 'Fig. 149 · catálogo 499', nodo,
  };
}

/** Ficha a partir de un texto «Nombre · 1234567890» (piezas del excavador). */
export function fichaDeTexto(pos, texto, fuente = '', nodo = '') {
  const partes = String(texto).split('·').map((s) => s.trim());
  const ult = partes[partes.length - 1];
  const material = /^\d{6,}$/.test(ult) ? ult : '';
  const nombre = material ? partes.slice(0, -1).join(' · ') : partes.join(' · ');
  return { pos: String(pos ?? ''), nombre, nombreModelo: '', material, sap: SAP[material] || '', cantidad: '', fuente, nodo };
}

/** Prismas montados, Fig. 139 (40°, 1422001021), 140 (80°, 1422001022) y 141 (100°, 1422001024). */
const PRISMA = {
  40: { fig: 'Fig. 139', body: '1422001011', bolt2: '1422001037', plate3: '1422001038' },
  80: { fig: 'Fig. 140', body: '1422001012', bolt2: '1422001037', plate3: '1422001038' },
  100: { fig: 'Fig. 141', body: '1422001014', bolt2: '1422001032', plate3: '1422001030' },
};
const PRISMA_POS = { body: ['1', 'Prisma'], bolt2: ['2', 'Perno'], plate3: ['3', 'Bloqueo'], pin4: ['4', 'Clavija', '1422001033'], screw5: ['5', 'Tornillo hexagonal', '30810612'], washer6: ['6', 'Arandela', '73121001'] };
/** Ficha de una pieza del prisma: key = body40 | bolt2 | plate3 | pin4 | screw5 | washer6. */
export function fichaPrisma(deg, key) {
  const k = key.startsWith('body') ? 'body' : key;
  const [pos, nombre, fijo] = PRISMA_POS[k] || ['?', key];
  const material = fijo || PRISMA[deg]?.[k] || '';
  return { pos, nombre: k === 'body' ? `Prisma ${deg}°` : nombre, nombreModelo: '', material, sap: SAP[material] || '', cantidad: '', fuente: `${PRISMA[deg]?.fig || ''} · catálogo 499`, nodo: key };
}
