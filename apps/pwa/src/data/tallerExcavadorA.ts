/**
 * Ficha «Taller interactivo del excavador A · BAADER 142» (Centro de Aprendizaje). Resumen de lo que el taller
 * de Inkworks (hoja interactiva, ronda 10) ya muestra y de lo que sigue siendo supuesto. En preparación: el
 * taller corre en el computador de Orel y todavía no se publica; aquí solo va su contenido, sin el modelo.
 * Regla de Orel: el manual de despiece (catálogo 499) manda hasta que se demuestre lo contrario en planta.
 */

export interface Globo { id: string; pieza: string; parte: string; fuente: string }
export interface Supuesto { tema: string; que: string; estado: 'supuesto' | 'por confirmar' | 'real' }

export const FASES_EXCAVADOR_A = [
  'Espera en cero, con la punta arriba.',
  'Baja y penetra detrás del ano del pescado.',
  'Raspa hacia la cabeza mientras el pescado pasa.',
  'Sube y vuelve a cero.',
] as const

export const GLOBOS_EXCAVADOR_A: readonly Globo[] = [
  { id: '1', pieza: 'Rascador de membrana', parte: '1424102036', fuente: 'Fig. 103 pos. 1' },
  { id: '2', pieza: 'Cuchilla de rascador', parte: '1424102001', fuente: 'Fig. 103 pos. 2' },
  { id: '4', pieza: 'Anillo de ajuste', parte: '1420901036', fuente: 'Fig. 103 pos. 4' },
  { id: '5', pieza: 'Cubrejunta', parte: '1420901037', fuente: 'Fig. 103 pos. 5' },
  { id: '6', pieza: 'Perno distanciador', parte: '1420901038', fuente: 'Fig. 103 pos. 6' },
  { id: '7', pieza: 'Caja completa', parte: '1420901049', fuente: 'Fig. 103 pos. 7' },
  { id: '8', pieza: 'Barra de tracción, 335 mm', parte: '1420906000', fuente: 'Fig. 103 pos. 8 y fig. 105' },
  { id: 'A', pieza: 'Brazo oscilante A', parte: '1420911000', fuente: 'Fig. 81 y fig. 82' },
  { id: 'B', pieza: 'Soporte', parte: '1420902000', fuente: 'Fig. 81 y fig. 83' },
  { id: 'C', pieza: 'Amortiguador de presión, 408 mm', parte: '1420903000', fuente: 'Fig. 81 y fig. 87' },
  { id: 'D', pieza: 'Polea del motor paso a paso (segmento dentado P130)', parte: '1420202020', fuente: 'Fig. 18 pos. 43 y fig. 25' },
  { id: 'F', pieza: 'Placa de motores con motor, piñón P26, correa 800, tensor, sensor y encoder', parte: '1420204000', fuente: 'Fig. 27 y fig. 18' },
]

export const SUPUESTOS_EXCAVADOR_A: readonly Supuesto[] = [
  { tema: 'Piezas, nombres y números de parte', que: 'Salen del catálogo 499 (2014). Los largos de las dos bielas, los 220 mm sobre el carro y los 15° de inclinación vienen del manual.', estado: 'real' },
  { tema: 'Choque del encoder con la placa', que: 'Con el soporte 70 abajo, el transductor entra 21,4 mm de fondo y sube 22,1 mm sobre el canto de la placa. Se dejó así, sin suplemento, a la espera de una medida de planta.', estado: 'por confirmar' },
  { tema: 'Pestaña de la placa', que: 'La lámina la dibuja arriba y cruza 10,5 mm la llanta de la P130. Una foto de planta la muestra abajo. Se sigue el despiece hasta que la medida en planta diga otra cosa.', estado: 'por confirmar' },
  { tema: 'Motor paso a paso', que: 'Ø128 × 180 mm, ajustado contra la lámina (calce de 39,7 %). Es una propuesta de forma, sin aprobar.', estado: 'supuesto' },
  { tema: 'Tensor y correa de 800 mm', que: 'El rodillo aprieta por el lomo de la correa: da 800,3 mm con el balancín girado 3,2°, dentro de la ranura del bloqueo.', estado: 'supuesto' },
  { tema: 'Sensor inductivo', que: 'Queda a 86 mm del eje y enfrenta la llanta y el alma de la P130 durante toda la vuelta. O el casquillo sobresale del alma, o el agujero del sensor es otro.', estado: 'por confirmar' },
  { tema: 'Largo del brazo, radios de las palancas y anclaje de la barra de 335 mm', que: 'Las láminas no los acotan: 300 mm de brazo y giro de 28° son supuestos.', estado: 'supuesto' },
  { tema: 'Curva de bajada y raspado', que: 'Ilustrativa. La real la calcula el controlador A3C para cada pescado.', estado: 'supuesto' },
  { tema: 'Variante de la caja (HK)', que: 'El catálogo es el de las máquinas nuevas. No se sabe si las 142 de la planta llevan esa variante.', estado: 'por confirmar' },
]

export const SIN_DIBUJAR_EXCAVADOR_A = 'Resorte de la biela, tornillería, interruptor de aproximación del amortiguador y los dientes de las correas.'
