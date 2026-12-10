/**
 * Avance diario del «Taller Baader 142» (Centro de Aprendizaje).
 *
 * PARA SUMAR UN DÍA: agregar un bloque AL PRINCIPIO de `AVANCES_TALLER_B142`, dejar sus capturas
 * (webp, ~900 px) en `public/taller-b142/capturas/<aaaa-mm-dd>/` y volver a copiar el visor con
 * `node scripts/actualizar-taller-b142.mjs <carpeta ficha del taller>`.
 */
export interface CapturaTaller {
  /** Ruta dentro de `public/taller-b142/capturas/`. */
  archivo: string
  pie: string
}

export interface AvanceTaller {
  /** aaaa-mm-dd */
  fecha: string
  titulo: string
  hecho: string[]
  estimado: string[]
  sigue: string[]
  capturas: CapturaTaller[]
}

export const AVANCES_TALLER_B142: AvanceTaller[] = [
  {
    fecha: '2026-12-10',
    titulo: 'Esqueleto en milímetros, tapas que abren y cadena en lazo',
    hecho: [
      'Esqueleto común en milímetros para bastidor, capots y paredes, con la fuente de cada cota (dibujo de medidas 2005, catálogo 499 de 2014).',
      'Tapas sobre bisagras, sin superponerse, con muelles de gas, y paredes en su lugar. Cada tapa se abre con un toque.',
      'Manillas en tapas y puerta frontal.',
      'Cadena con carros y excavador A a escala real.',
      'Cadena en lazo cerrado de 6 tramos: 174 eslabones, 6.090 mm.',
      'Botones en pantalla para girar, desplazar y acercar la vista sin mouse.',
    ],
    estimado: [
      'Posición de la cadena (eje a 1.110 mm) y del excavador A.',
      'Ruedas dentadas de 25 dientes y su ubicación en el lazo.',
      'Largo de las tapas (catálogo 2014: 830 / 1.335 / 830 mm), bisagras, escuadras y anclajes de los muelles.',
      'Las estaciones interiores todavía son volúmenes esquemáticos calcados de la Fig. 2, no medidos.',
    ],
    sigue: [
      'Modelar las estaciones 3 a 7, 10 y 12 desde su propia lámina; hoy la cadena las atraviesa.',
      'Corregir la forma de los capots 25 y 31 y la pared posición 5.',
      'Medir en planta: largo de la caja, ancho de la tapa posición 23, diámetro de una rueda y posición del eje motriz.',
    ],
    capturas: [
      { archivo: '2026-12-10/cerrada.webp', pie: 'Vista general con las tapas cerradas' },
      { archivo: '2026-12-10/tapas-abiertas.webp', pie: 'Tapas abiertas sobre sus bisagras' },
      { archivo: '2026-12-10/manilla.webp', pie: 'Manilla de la puerta' },
      { archivo: '2026-12-10/escala-real.webp', pie: 'Cadena y excavador A a escala real' },
      { archivo: '2026-12-10/lazo.webp', pie: 'La cadena en lazo cerrado, sin la carcasa' },
      { archivo: '2026-12-10/motriz.webp', pie: 'Rueda y carros en un extremo del lazo' },
    ],
  },
]
