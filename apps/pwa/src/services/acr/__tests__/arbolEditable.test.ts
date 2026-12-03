import { describe, expect, it } from 'vitest'
import type { Acr } from '../acr.types'
import { armarArboles } from '../arbolFallas'
import {
  agregarHijo,
  arbolDesdeFamilia,
  barreraDeHoja,
  caminosMinimos,
  casosDeNodo,
  editarNodo,
  hojas,
  idArbol,
  moverNodo,
  quitarHoja,
  resumenCaminos,
  validarArbol,
  type ArbolGuardado,
  type NodoArbol,
  type Quien,
} from '../arbolEditable'
import { EJEMPLO_COMPLETO } from '../arbolFallasEjemplo'
import { ACR_BAADER_142, EVENTOS_BAADER_142 } from '../../../pages/dev/arbolFallasDemo'

const quien: Quien = { uid: 'u1', nombre: 'Mantención' }
const AHORA = '2026-06-01T10:00:00.000Z'

function nodo(p: Partial<NodoArbol> & Pick<NodoArbol, 'id' | 'parentId'>): NodoArbol {
  return {
    texto: `Texto ${p.id}`,
    compuerta: 'O',
    estado: 'confirmada',
    nivel: null,
    m6: null,
    casos: 1,
    ultimoCaso: null,
    causaRef: null,
    barreraManual: null,
    accionTexto: null,
    evidencias: [],
    ...p,
  }
}

function arbol(nodos: NodoArbol[], version = 1): ArbolGuardado {
  return {
    id: 'p_test',
    plantId: 'p',
    familia: 'Test',
    nombre: 'Test',
    version,
    nodos,
    historial: [{ version: 1, fecha: AHORA, porUid: 'u1', porNombre: 'Mantención', motivo: 'Inicio', resumen: 'Inicio' }],
    createdBy: 'u1',
    createdAt: new Date(AHORA),
    updatedAt: new Date(AHORA),
  }
}

/** Tope Y con dos hojas: un solo camino de dos causas. */
const TOPE_Y = arbol([
  nodo({ id: 't', parentId: null, compuerta: 'Y' }),
  nodo({ id: 'a', parentId: 't' }),
  nodo({ id: 'b', parentId: 't' }),
])

function acrCon(causaId: string, estado: 'hecha' | 'pendiente', verificacion: 'eficaz' | 'pendiente'): Acr {
  return {
    id: 'acr-x',
    plantId: 'p',
    eventoBitacoraIds: [],
    equipo: 'EQUIPO',
    fechaTurno: '2026-06-01',
    definicion: 'Definición',
    minutosDetencion: null,
    evidencias: [],
    piezaGuardada: false,
    causas: [{ id: causaId, texto: 'Causa', nivel: 'fisica', m6: 'maquina' }],
    acciones: [{ id: 'ac', texto: 'Acción', fuerza: 'fuerte', causaId, responsable: '', fechaLimite: null, estado }],
    verificacion: { criterio: '', dias: 30, resultado: verificacion },
    estado: 'cerrado',
    createdBy: 'u1',
    createdByNombre: 'Mantención',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    version: 2,
  } as Acr
}

describe('caminos y barreras', () => {
  it('el ejemplo tiene 5 caminos y 1 cortado', () => {
    const { caminos, truncado } = caminosMinimos(EJEMPLO_COMPLETO.nodos)
    expect(truncado).toBe(false)
    expect(caminos.map((c) => [...c].sort())).toEqual(
      expect.arrayContaining([['A1'], ['A2'], ['B1', 'B2'], ['C1'], ['C2']]),
    )
    expect(caminos).toHaveLength(5)
    expect(resumenCaminos(EJEMPLO_COMPLETO.nodos, [])).toEqual({ total: 5, cortados: 1, truncado: false })
  })

  it('una Y con dos hojas es un solo camino de dos causas', () => {
    expect(caminosMinimos(TOPE_Y.nodos).caminos).toEqual([['a', 'b']])
    expect(resumenCaminos(TOPE_Y.nodos, [])).toEqual({ total: 1, cortados: 0, truncado: false })
  })

  it('una Y con una hoja cortada corta el camino entero', () => {
    const conBarrera = arbol([
      nodo({ id: 't', parentId: null, compuerta: 'Y' }),
      nodo({ id: 'a', parentId: 't', barreraManual: 'con' }),
      nodo({ id: 'b', parentId: 't' }),
    ])
    expect(resumenCaminos(conBarrera.nodos, [])).toEqual({ total: 1, cortados: 1, truncado: false })
  })

  it('un intermedio que pierde todos sus hijos pasa a ser hoja', () => {
    const sinHijos = arbol([nodo({ id: 't', parentId: null, compuerta: 'Y' }), nodo({ id: 'a', parentId: 't' })])
    expect(hojas(sinHijos.nodos).map((n) => n.id)).toEqual(['a'])
    expect(caminosMinimos(sinHijos.nodos).caminos).toEqual([['a']])
  })

  it('una O con una hoja y una Y: dos caminos, uno de una causa y otro de dos', () => {
    const a = arbol([
      nodo({ id: 't', parentId: null, compuerta: 'O' }),
      nodo({ id: 'x', parentId: 't' }),
      nodo({ id: 'y', parentId: 't', compuerta: 'Y' }),
      nodo({ id: 'y1', parentId: 'y' }),
      nodo({ id: 'y2', parentId: 'y' }),
    ])
    expect(caminosMinimos(a.nodos).caminos.map((c) => [...c].sort())).toEqual([['x'], ['y1', 'y2']])
  })

  it('trunca a 64 caminos en cada nivel y lo marca', () => {
    // Y de 7 ramas, cada una O con 2 hojas: 2^7 = 128 caminos, se cortan a 64.
    const nodos: NodoArbol[] = [nodo({ id: 'tope', parentId: null, compuerta: 'Y' })]
    for (let i = 0; i < 7; i++) {
      nodos.push(nodo({ id: `m${i}`, parentId: 'tope', compuerta: 'O' }))
      nodos.push(nodo({ id: `m${i}a`, parentId: `m${i}` }))
      nodos.push(nodo({ id: `m${i}b`, parentId: `m${i}` }))
    }
    const r = caminosMinimos(nodos)
    expect(r.truncado).toBe(true)
    expect(r.caminos).toHaveLength(64)
  })

  it('la barrera por causaRef manda sobre la manual', () => {
    const hoja = nodo({ id: 'h', parentId: 't', causaRef: { acrId: 'acr-x', causaId: 'c1' }, barreraManual: 'sin' })
    expect(barreraDeHoja(hoja, [acrCon('c1', 'hecha', 'eficaz')])).toBe('con')
    expect(barreraDeHoja(hoja, [acrCon('c1', 'pendiente', 'pendiente')])).toBe('pendiente')
  })

  it('sin ACR existente la barrera es la manual; una prevista sin acción cuenta como sin', () => {
    const manual = nodo({ id: 'h', parentId: 't', causaRef: { acrId: 'no-existe', causaId: 'c1' }, barreraManual: 'con' })
    expect(barreraDeHoja(manual, [])).toBe('con')
    const prevista = nodo({ id: 'p', parentId: 't', estado: 'prevista', barreraManual: 'con' })
    expect(barreraDeHoja(prevista, [])).toBe('sin')
  })

  it('los casos de un intermedio suman sus hojas confirmadas', () => {
    expect(casosDeNodo(EJEMPLO_COMPLETO.nodos, 'A')).toBe(4)
    expect(casosDeNodo(EJEMPLO_COMPLETO.nodos, 'C')).toBe(0)
  })
})

describe('ediciones', () => {
  it('editar sin motivo lanza', () => {
    expect(() => editarNodo(TOPE_Y, 'a', { texto: 'Nuevo' }, quien, '   ', AHORA)).toThrow(/motivo/)
  })

  it('editar sin cambios reales lanza y no crea versión', () => {
    expect(() => editarNodo(TOPE_Y, 'a', { texto: 'Texto a' }, quien, 'Nada', AHORA)).toThrow(/No hay cambios/)
  })

  it('cada edición sube la versión y agrega el cambio al final del historial', () => {
    const e1 = editarNodo(TOPE_Y, 't', { compuerta: 'O' }, quien, 'Cambio de lógica', AHORA)
    expect(e1.version).toBe(2)
    expect(e1.historial).toHaveLength(2)
    expect(e1.historial[1]).toMatchObject({ version: 2, motivo: 'Cambio de lógica', porUid: 'u1', fecha: AHORA })
    expect(e1.historial[1]?.resumen).toBe('«Texto t» pasa de compuerta Y a O')

    const hijo = { id: 'c', texto: 'Texto c', compuerta: 'O' as const, estado: 'confirmada' as const, nivel: null, m6: null, casos: 1, ultimoCaso: null, causaRef: null, barreraManual: null, accionTexto: null, evidencias: [] }
    const e2 = agregarHijo(e1, 't', hijo, quien, 'Nueva causa', AHORA)
    expect(e2.version).toBe(3)
    expect(e2.historial[e2.historial.length - 1]?.resumen).toMatch(/^Se agrega «Texto c» bajo «Texto t»/)

    const e3 = quitarHoja(e2, 'c', quien, 'Se descartó', AHORA)
    expect(e3.version).toBe(4)
    expect(e3.historial[e3.historial.length - 1]?.resumen).toBe('Se quita «Texto c»')
  })

  it('quitarHoja rechaza el tope y nodos con hijos', () => {
    expect(() => quitarHoja(TOPE_Y, 't', quien, 'Motivo', AHORA)).toThrow(/tope/)
    const conHijos = arbol([nodo({ id: 't', parentId: null }), nodo({ id: 'a', parentId: 't' }), nodo({ id: 'a1', parentId: 'a' })])
    expect(() => quitarHoja(conHijos, 'a', quien, 'Motivo', AHORA)).toThrow(/sin causas hijas/)
  })

  it('moverNodo rechaza mover bajo un descendiente propio y mover el tope', () => {
    const cadena = arbol([nodo({ id: 't', parentId: null }), nodo({ id: 'a', parentId: 't' }), nodo({ id: 'a1', parentId: 'a' })])
    expect(() => moverNodo(cadena, 'a', 'a1', quien, 'Motivo', AHORA)).toThrow(/propias causas/)
    expect(() => moverNodo(cadena, 'a', 'a', quien, 'Motivo', AHORA)).toThrow(/propias causas/)
    expect(() => moverNodo(cadena, 't', 'a', quien, 'Motivo', AHORA)).toThrow(/tope/)
    const movida = moverNodo(cadena, 'a1', 't', quien, 'Se sube', AHORA)
    expect(movida.nodos.find((n) => n.id === 'a1')?.parentId).toBe('t')
    expect(movida.version).toBe(2)
  })

  it('el historial se acota a 50 cambios y se quitan los más viejos', () => {
    let a = TOPE_Y
    for (let i = 0; i < 60; i++) {
      a = editarNodo(a, 'a', { texto: `Texto ${i}` }, quien, `Cambio ${i}`, AHORA)
    }
    expect(a.version).toBe(61)
    expect(a.historial).toHaveLength(50)
    expect(a.historial[a.historial.length - 1]?.motivo).toBe('Cambio 59')
  })
})

describe('semilla desde la etapa 1', () => {
  it('arbolDesdeFamilia con el caso Baader 142: un tope, 3 hojas con causaRef, 0 de 3', () => {
    const [familia] = armarArboles([ACR_BAADER_142], EVENTOS_BAADER_142)
    if (!familia) throw new Error('sin familia')
    const a = arbolDesdeFamilia(familia, quien, 'chonchi', AHORA)
    expect(a.id).toBe(idArbol('chonchi', familia.base))
    expect(a.version).toBe(1)
    expect(a.historial).toHaveLength(1)
    expect(a.nodos.filter((n) => n.parentId === null)).toHaveLength(1)
    const hs = hojas(a.nodos)
    expect(hs).toHaveLength(3)
    expect(hs.every((h) => h.causaRef?.acrId === 'acr-b142-1')).toBe(true)
    expect(validarArbol(a)).toBeNull()
    expect(resumenCaminos(a.nodos, [ACR_BAADER_142])).toEqual({ total: 3, cortados: 0, truncado: false })
  })

  it('con varios topes crea un tope genérico y cada tope como intermedio', () => {
    const familia = {
      base: 'Familia X',
      nombre: 'Familia X',
      candidatos: [],
      ramas: 0,
      ramasConBarrera: 0,
      topes: [
        { clave: 'a', titulo: 'Tope uno', acrIds: ['acr-1'], eventos: 1, minutos: 0, lineas: [], ultimoCaso: '2026-01-01', ramas: [
          { acrId: 'acr-1', causaId: 'c1', texto: 'Causa 1', nivel: 'fisica' as const, casos: 1, ultimoCaso: '2026-01-01', accion: null, barrera: 'sin' as const, verificacion: 'pendiente' as const },
        ] },
        { clave: 'b', titulo: 'Tope dos', acrIds: ['acr-2'], eventos: 1, minutos: 0, lineas: [], ultimoCaso: '2026-02-01', ramas: [
          { acrId: 'acr-2', causaId: 'c2', texto: 'Causa 2', nivel: 'humana' as const, casos: 1, ultimoCaso: '2026-02-01', accion: null, barrera: 'sin' as const, verificacion: 'pendiente' as const },
        ] },
      ],
    }
    const a = arbolDesdeFamilia(familia, quien, 'chonchi', AHORA)
    const raiz = a.nodos.find((n) => n.parentId === null)
    expect(raiz?.texto).toBe('Fallas de Familia X')
    expect(a.nodos.filter((n) => n.parentId === raiz?.id).map((n) => n.texto)).toEqual(['Tope uno', 'Tope dos'])
    expect(hojas(a.nodos)).toHaveLength(2)
    expect(validarArbol(a)).toBeNull()
  })

  it('una familia sin topes no se siembra', () => {
    expect(() =>
      arbolDesdeFamilia({ base: 'X', nombre: 'X', topes: [], candidatos: [], ramas: 0, ramasConBarrera: 0 }, quien, 'p', AHORA),
    ).toThrow(/no tiene análisis/)
  })
})

describe('validarArbol', () => {
  it('acepta el ejemplo completo', () => {
    expect(validarArbol(EJEMPLO_COMPLETO)).toBeNull()
  })

  it('rechaza dos topes, ciclos, textos vacíos y padres inexistentes', () => {
    const dosTopes = arbol([nodo({ id: 't', parentId: null }), nodo({ id: 'u', parentId: null })])
    expect(validarArbol(dosTopes)).toMatch(/un solo evento tope/)

    const ciclo = arbol([
      nodo({ id: 't', parentId: null }),
      nodo({ id: 'a', parentId: 'b' }),
      nodo({ id: 'b', parentId: 'a' }),
    ])
    expect(validarArbol(ciclo)).toMatch(/ciclo|un solo evento tope/)

    const vacio = arbol([nodo({ id: 't', parentId: null }), nodo({ id: 'a', parentId: 't', texto: '  ' })])
    expect(validarArbol(vacio)).toMatch(/sin texto/)

    const colgando = arbol([nodo({ id: 't', parentId: null }), nodo({ id: 'a', parentId: 'zz' })])
    expect(validarArbol(colgando)).toMatch(/no existe/)
  })

  it('rechaza más de 10 evidencias por nodo', () => {
    const evid = Array.from({ length: 11 }, (_, i) => ({ texto: `e${i}`, url: null }))
    const a = arbol([nodo({ id: 't', parentId: null, evidencias: evid })])
    expect(validarArbol(a)).toMatch(/10 evidencias/)
  })
})

describe('casosDeNodo: O suma, Y toma el menor, un análisis cuenta una vez', () => {
  it('ejemplo completo: tope 5, A 4, B 1 (Y), C 0', () => {
    const n = EJEMPLO_COMPLETO.nodos
    const porTexto = (t: string) => n.find((x) => x.texto.startsWith(t))!.id
    expect(casosDeNodo(n, n.find((x) => x.parentId === null)!.id)).toBe(5)
    expect(casosDeNodo(n, porTexto('Falta de lubricación'))).toBe(4)
    expect(casosDeNodo(n, porTexto('Contaminación'))).toBe(1)
    expect(casosDeNodo(n, porTexto('Sobrecarga'))).toBe(0)
  })
})
