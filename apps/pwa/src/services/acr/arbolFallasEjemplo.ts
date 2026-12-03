/**
 * Ejemplo completo del árbol de fallas: un caso típico (rodamiento de una bomba) bien cerrado,
 * para aprender a llenar los propios. NO es un dato de la planta: no sale de Firestore ni suma
 * a ningún indicador. Muestra los tres estados de barrera a propósito.
 */
import type { AccionAcr } from './acr.types'
import type { ArbolFamilia } from './arbolFallas'

function accion(id: string, causaId: string, texto: string, fuerza: AccionAcr['fuerza'], estado: AccionAcr['estado']): AccionAcr {
  return { id, texto, fuerza, causaId, responsable: 'Mantención', fechaLimite: '2026-03-20', estado, hechaEn: estado === 'hecha' ? '2026-03-18' : null }
}

export const ARBOL_EJEMPLO: ArbolFamilia = {
  base: 'ejemplo',
  nombre: 'Bomba de agua (ejemplo)',
  ramas: 3,
  ramasConBarrera: 1,
  candidatos: [],
  topes: [
    {
      clave: 'ejemplo:rodamiento',
      titulo: 'Falla el rodamiento del motor de la bomba',
      acrIds: ['ejemplo-1'],
      eventos: 3,
      minutos: 95,
      lineas: [],
      ultimoCaso: '2026-03-12',
      ramas: [
        {
          causaId: 'ej-fisica',
          texto: 'El rodamiento trabajó sin grasa suficiente',
          nivel: 'fisica',
          casos: 1,
          ultimoCaso: '2026-03-12',
          accion: accion('ej-a1', 'ej-fisica', 'Instalar un engrasador automático en el motor', 'fuerte', 'hecha'),
          barrera: 'con',
          verificacion: 'eficaz',
        },
        {
          causaId: 'ej-humana',
          texto: 'El engrase dependía de que alguien se acordara',
          nivel: 'humana',
          casos: 1,
          ultimoCaso: '2026-03-12',
          accion: accion('ej-a2', 'ej-humana', 'Agregar el engrase a la pauta semanal, con firma', 'media', 'hecha'),
          barrera: 'sin',
          verificacion: 'eficaz',
        },
        {
          causaId: 'ej-latente',
          texto: 'El lavado con agua a presión llega al sello del motor',
          nivel: 'latente',
          casos: 1,
          ultimoCaso: '2026-03-12',
          accion: accion('ej-a3', 'ej-latente', 'Poner un protector contra salpicaduras sobre el sello', 'fuerte', 'pendiente'),
          barrera: 'pendiente',
          verificacion: 'eficaz',
        },
      ],
    },
  ],
}

/** Guía práctica: los pasos para llenar un análisis de modo que su árbol quede completo. */
export const PASOS_EJEMPLO: readonly { titulo: string; texto: string }[] = [
  { titulo: 'Evento tope', texto: 'Escribe qué falló en una frase corta, y usa la misma frase cada vez que se repita.' },
  {
    titulo: 'Tres causas',
    texto: 'La física es qué se rompió y por qué. La humana, qué se hizo o se dejó de hacer. La latente, qué del sistema lo permitió.',
  },
  {
    titulo: 'Una acción por causa',
    texto: 'Liga cada acción a su causa. Es fuerte si no depende de la memoria: un rediseño, un tope o algo automático. Una pauta o un aviso no alcanzan para ser barrera.',
  },
  {
    titulo: 'Cerrar la barrera',
    texto: 'Marca la acción como hecha y anota si la verificación fue eficaz. Recién ahí la rama dice «Con barrera».',
  },
]
