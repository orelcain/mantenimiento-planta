/**
 * Ejemplo completo del árbol de fallas: un caso típico (rodamiento de una bomba) con tres niveles
 * de causa, compuertas O e Y, una causa prevista y tres versiones en el historial. Sirve para
 * aprender a llenar los propios. NO es un dato de la planta: solo lectura, nunca se guarda y no
 * suma a ningún indicador.
 */
import type { ArbolGuardado, NodoArbol } from './arbolEditable'

const ahora = new Date('2026-05-10T00:00:00.000Z')

function nodo(p: Partial<NodoArbol> & Pick<NodoArbol, 'id' | 'parentId' | 'texto'>): NodoArbol {
  return {
    compuerta: 'O',
    estado: 'confirmada',
    nivel: null,
    m6: null,
    casos: 0,
    ultimoCaso: null,
    causaRef: null,
    barreraManual: null,
    accionTexto: null,
    evidencias: [],
    ...p,
  }
}

const EVIDENCIA = (texto: string) => ({ texto, url: null })

export const EJEMPLO_COMPLETO: ArbolGuardado = {
  id: 'ejemplo_bomba-de-agua',
  plantId: 'ejemplo',
  familia: 'ejemplo',
  nombre: 'Bomba de agua de lavado (ejemplo)',
  version: 3,
  createdBy: 'ejemplo',
  createdAt: new Date('2026-03-12T00:00:00.000Z'),
  updatedAt: ahora,
  nodos: [
    nodo({ id: 'tope', parentId: null, texto: 'Falla el rodamiento del motor de la bomba de agua de lavado', compuerta: 'O', casos: 0 }),
    nodo({ id: 'A', parentId: 'tope', texto: 'Falta de lubricación', compuerta: 'O' }),
    nodo({
      id: 'A1',
      parentId: 'A',
      texto: 'El engrase dependía de que alguien se acordara',
      estado: 'confirmada',
      nivel: 'humana',
      m6: 'metodo',
      casos: 3,
      ultimoCaso: '2026-03-12',
      barreraManual: 'con',
      accionTexto: 'Acción fuerte, hecha: engrasador automático en el motor. Verificación eficaz a 60 días.',
      evidencias: [EVIDENCIA('Foto del punto de engrase seco'), EVIDENCIA('Orden de trabajo del cambio de rodamiento')],
    }),
    nodo({
      id: 'A2',
      parentId: 'A',
      texto: 'Se usó una grasa distinta a la indicada',
      estado: 'confirmada',
      nivel: 'fisica',
      m6: 'material',
      casos: 1,
      ultimoCaso: '2026-01-20',
      barreraManual: 'sin',
      accionTexto: 'Acción media, hecha: etiqueta con la grasa correcta en el punto.',
    }),
    nodo({ id: 'B', parentId: 'tope', texto: 'Contaminación del rodamiento', compuerta: 'Y' }),
    nodo({
      id: 'B1',
      parentId: 'B',
      texto: 'El sello del motor estaba dañado',
      estado: 'confirmada',
      nivel: 'fisica',
      m6: 'maquina',
      casos: 1,
      ultimoCaso: '2026-04-02',
      barreraManual: 'sin',
      evidencias: [EVIDENCIA('Agua en la grasa del rodamiento (foto)')],
    }),
    nodo({
      id: 'B2',
      parentId: 'B',
      texto: 'El lavado con agua a presión llega directo al motor',
      estado: 'confirmada',
      nivel: 'latente',
      m6: 'metodo',
      casos: 1,
      ultimoCaso: '2026-04-02',
      barreraManual: 'pendiente',
      accionTexto: 'Acción fuerte, pendiente: protector contra salpicaduras sobre el sello del motor.',
    }),
    nodo({ id: 'C', parentId: 'tope', texto: 'Sobrecarga del rodamiento', compuerta: 'O' }),
    nodo({
      id: 'C1',
      parentId: 'C',
      texto: 'Acople desalineado después de un cambio de motor',
      estado: 'sospecha',
      nivel: 'fisica',
      m6: 'medicion',
      casos: 0,
      barreraManual: 'sin',
      accionTexto: 'Acción media, pendiente: alinear con láser en cada montaje.',
    }),
    nodo({
      id: 'C2',
      parentId: 'C',
      texto: 'La válvula estrangulada saca a la bomba de su punto de trabajo',
      estado: 'prevista',
      nivel: 'latente',
      m6: null,
      casos: 0,
    }),
  ],
  historial: [
    {
      version: 1,
      fecha: '2026-03-12T00:00:00.000Z',
      porUid: 'ejemplo',
      porNombre: 'Mantención',
      motivo: 'Árbol creado desde el análisis del 12-03: solo A1, engrase olvidado. C2 agregada como rama prevista.',
      resumen: 'Árbol creado desde el análisis del 12-03',
    },
    {
      version: 2,
      fecha: '2026-04-02T00:00:00.000Z',
      porUid: 'ejemplo',
      porNombre: 'Mantención',
      motivo: 'Se agrega B, contaminación: el análisis del 02-04 encontró agua en la grasa.',
      resumen: 'Se agrega B',
    },
    {
      version: 3,
      fecha: '2026-05-10T00:00:00.000Z',
      porUid: 'ejemplo',
      porNombre: 'Mantención',
      motivo:
        'B pasa de compuerta O a Y: en 2 inspecciones con lavado a presión el rodamiento no se contaminó; solo falla con el sello dañado.',
      resumen: 'B pasa de compuerta O a Y',
    },
  ],
}

/** Guía práctica: los pasos para llenar un análisis de modo que su árbol quede completo. */
export const PASOS_EJEMPLO: readonly { titulo: string; texto: string }[] = [
  { titulo: 'Evento tope', texto: 'Escribe qué falló en una frase corta, y usa la misma frase cada vez que se repita.' },
  {
    titulo: 'Compuertas',
    texto:
      'O = basta una de las causas. Y = tienen que darse juntas. En una Y, basta cortar una de sus causas para cortar la rama.',
  },
  {
    titulo: 'Tres niveles de causa',
    texto:
      'La física es qué se rompió y por qué. La humana, qué se hizo o se dejó de hacer. La latente, qué del sistema lo permitió. Entre el tope y las causas puede haber un evento intermedio.',
  },
  {
    titulo: 'Confirmada, sospecha o prevista',
    texto: 'Confirmada: ocurrió y tiene casos. Sospecha: se cree, falta comprobarla. Prevista: nunca ocurrió; el árbol la anticipa.',
  },
  {
    titulo: 'Una acción por causa',
    texto:
      'Liga cada acción a su causa. Es fuerte si no depende de la memoria: un rediseño, un tope o algo automático. Una pauta o un aviso no alcanzan para ser barrera. Hay barrera cuando la acción fuerte está hecha y su verificación es eficaz.',
  },
  {
    titulo: 'El árbol cambia',
    texto: 'Cada cambio pide un motivo y queda en el historial. Así se ve cuándo y por qué una causa pasó de una compuerta a otra.',
  },
]
