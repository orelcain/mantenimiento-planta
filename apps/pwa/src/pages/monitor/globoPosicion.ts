/**
 * Dónde va el globo de una micro en PC (dos columnas, 640 px de ancho y de 250 a 430 px de alto según lo que diga) respecto del gráfico.
 *
 * Lógica PURA (sin React ni DOM): recibe medidas en píxeles y devuelve el `top` y el `left` dentro del lienzo. Lo usa `GloboMicroPc`, que mide.
 *
 * Qué resuelve. El globo se apoya 10 px sobre la primera fila Ev y centrado en la marca, para no tapar las filas ni la marca. Con el gráfico de
 * 1366 × 768 (379 px de alto) solo hay 226 px entre el borde de arriba del gráfico y esa fila, y el globo mide casi siempre más: sobresale por
 * arriba. Eso no es grave mientras se vea entero, pero el encabezado fijo de la página (sticky, z-20) queda ENCIMA de la tarjeta: con la
 * página al final del scroll (la posición natural para ver las tres filas) el globo quedaba parcialmente bajo el encabezado y la línea
 * que dice de qué micro habla se perdía. Medido en 70 globos reales de Chonchi: en 32 el borde de arriba quedaba bajo el encabezado y
 * en 26 la línea de la hora y la Baader se tapaba en parte (9 por completo).
 *
 * La regla:
 *  1. Encima de la fila Ev 1, centrado en la marca, si cabe sin quedar bajo el encabezado.
 *  2. Si no cabe, se baja lo justo para que arranque justo debajo del encabezado (la identificación de la micro, que es lo que manda, queda a
 *     la vista). Bajado así tapa el borde de arriba de las filas Ev; para no tapar la MARCA que el usuario está señalando, se corre hacia un
 *     lado de ella (a su derecha si cabe en el gráfico; si no, a su izquierda; si ninguna cabe, queda centrado).
 */

/** Aire (px) entre el borde de abajo del globo y la parte alta de la primera fila Ev. */
export const GLOBO_SOBRE_FILA = 10
/** Aire (px) entre la marca y el borde del globo cuando se corre a un lado. */
export const GLOBO_AIRE_MARCA = 14

export interface EntradaUbicacion {
  /** Parte alta del lienzo del gráfico en la ventana (`getBoundingClientRect().top`), en px. */
  lienzoTop: number
  /** Parte alta de la primera fila Ev dentro del lienzo, en px. */
  filaTop: number
  /** Alto del globo ya dibujado, en px. */
  alto: number
  /** Primer px de la ventana que el encabezado fijo no tapa (su borde de abajo más el aire), en px. */
  minTop: number
  /** x de la marca de la micro dentro del lienzo, en px. */
  marcaX: number
  /** Ancho del globo, en px. */
  ancho: number
  /** El menor `left` y el mayor borde derecho que el globo puede tener dentro del lienzo, en px. */
  izqMin: number
  derMax: number
}

export interface Ubicacion {
  /** `top` del globo dentro del lienzo (negativo: sobresale por arriba del gráfico). */
  top: number
  /** `left` del globo dentro del lienzo. */
  left: number
  /** `arriba`: cabe sobre la fila Ev 1, como siempre. `bajado`: se bajó lo justo para no quedar bajo el encabezado. */
  lado: 'arriba' | 'bajado'
}

export function ubicarGloboPc(e: EntradaUbicacion): Ubicacion {
  const acota = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
  /* Centrado en la marca y dentro del gráfico. */
  const centrado = acota(e.marcaX - e.ancho / 2, e.izqMin, e.derMax - e.ancho)
  /* Con el borde de abajo GLOBO_SOBRE_FILA px sobre la fila Ev 1. */
  const ideal = e.filaTop - GLOBO_SOBRE_FILA - e.alto
  /* El menor `top` (en el lienzo) cuyo borde de arriba queda debajo del encabezado fijo. */
  const minimo = e.minTop - e.lienzoTop
  if (ideal >= minimo) return { top: ideal, left: centrado, lado: 'arriba' }
  /* Bajado: si llega a pasar sobre la primera fila Ev, se corre a un lado de la marca para no taparla. */
  const pasaSobreLaFila = minimo + e.alto > e.filaTop
  if (pasaSobreLaFila) {
    const aLaDerecha = e.marcaX + GLOBO_AIRE_MARCA
    if (aLaDerecha + e.ancho <= e.derMax) return { top: minimo, left: aLaDerecha, lado: 'bajado' }
    const aLaIzquierda = e.marcaX - GLOBO_AIRE_MARCA - e.ancho
    if (aLaIzquierda >= e.izqMin) return { top: minimo, left: aLaIzquierda, lado: 'bajado' }
  }
  return { top: minimo, left: centrado, lado: 'bajado' }
}

// ── El globo del minuto: al extremo opuesto del puntero ─────────────────────

/** Extremo del gráfico en que se apoya el globo del minuto. */
export type LadoGlobo = 'izq' | 'der'
/** Aire (px) entre el minuto señalado y el globo: más cerca que esto, el globo se cambia de extremo. */
export const GLOBO_AIRE_MINUTO = 24
/** Aire (px) entre el minuto y el globo cuando el gráfico es angosto y el globo va junto al minuto. */
const GLOBO_JUNTO_AL_MINUTO = 16

export interface EntradaLado {
  /** Borde izquierdo de la columna del minuto señalado dentro del área del gráfico, y su ancho (px). */
  x: number
  anchoMinuto: number
  /** Ancho del área del gráfico y del globo (px). */
  anchoGrafico: number
  anchoGlobo: number
  /** El extremo en que ya está (null: recién aparece). */
  previo: LadoGlobo | null
  /** Fijado con un clic: no cambia de extremo, para que no se escape al ir a tocarlo. */
  fijo?: boolean
}

export interface LadoUbicado {
  lado: LadoGlobo
  /** `left` del globo dentro del área del gráfico. */
  left: number
  /** `false`: el gráfico es tan angosto que el globo no cabe en ningún extremo sin tocar el minuto, y va junto a él. */
  enExtremo: boolean
}

/**
 * Dónde va el globo del minuto a lo ancho (Orel, 08-12): en el EXTREMO OPUESTO al minuto señalado, para que no tape lo que se está mirando
 * (el minuto, sus vecinos y las filas de abajo). Antes iba pegado al minuto (a 16 px) y tapaba justo eso.
 *
 * Se queda quieto mientras el puntero recorre el gráfico: solo se cambia de extremo cuando el minuto llega a `GLOBO_AIRE_MINUTO` px de él
 * (sin eso saltaría de lado a lado al cruzar el centro). Fijado con un clic no se mueve. Con el gráfico tan angosto que no cabe en ningún
 * extremo sin tocar el minuto, va junto al minuto, como antes.
 */
export function ladoGloboMinuto(e: EntradaLado): LadoUbicado {
  const izq = 0
  const der = Math.max(0, e.anchoGrafico - e.anchoGlobo)
  const left = (l: LadoGlobo) => (l === 'izq' ? izq : der)
  const libre = (l: LadoGlobo) => (l === 'izq' ? e.x >= e.anchoGlobo + GLOBO_AIRE_MINUTO : e.x + e.anchoMinuto <= der - GLOBO_AIRE_MINUTO)
  if (e.previo && (e.fijo || libre(e.previo))) return { lado: e.previo, left: left(e.previo), enExtremo: true }
  const opuesto: LadoGlobo = e.x + e.anchoMinuto / 2 >= e.anchoGrafico / 2 ? 'izq' : 'der'
  const otro: LadoGlobo = opuesto === 'izq' ? 'der' : 'izq'
  if (libre(opuesto)) return { lado: opuesto, left: left(opuesto), enExtremo: true }
  if (libre(otro)) return { lado: otro, left: left(otro), enExtremo: true }
  const aLaIzquierda = e.x - e.anchoGlobo - GLOBO_JUNTO_AL_MINUTO
  if (aLaIzquierda >= 0) return { lado: 'izq', left: aLaIzquierda, enExtremo: false }
  return { lado: 'der', left: Math.max(0, Math.min(der, e.x + e.anchoMinuto + GLOBO_JUNTO_AL_MINUTO)), enExtremo: false }
}
