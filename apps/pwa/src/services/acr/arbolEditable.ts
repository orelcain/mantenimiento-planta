/**
 * Árbol de fallas, etapa 2: árbol por familia de equipo GUARDADO y EDITABLE. Funciones PURAS
 * (sin React ni Firestore): la lectura y escritura viven en `arbolFirestore.ts`.
 *
 * Cada hoja es una causa. Un nodo intermedio combina sus hijos con una compuerta:
 * «O» (basta una) o «Y» (tienen que darse juntas). Un «camino» es un conjunto mínimo de hojas
 * que basta para que ocurra la falla; un camino está cortado si alguna de sus hojas tiene barrera.
 */
import type { Acr, Categoria6M, NivelCausa } from './acr.types'
import { barreraDeCausa, type ArbolFamilia, type EstadoBarrera } from './arbolFallas'

export type Compuerta = 'O' | 'Y'
export type EstadoNodo = 'confirmada' | 'sospecha' | 'prevista'
export interface EvidenciaNodo {
  texto: string
  url: string | null
}
export interface NodoArbol {
  id: string
  parentId: string | null // null solo el tope
  texto: string
  compuerta: Compuerta // cómo se combinan SUS hijos (se ignora en hojas)
  estado: EstadoNodo
  nivel: NivelCausa | null
  m6: Categoria6M | null
  casos: number
  ultimoCaso: string | null // YYYY-MM-DD
  causaRef: { acrId: string; causaId: string } | null
  barreraManual: EstadoBarrera | null // solo para el ejemplo / hojas sin ACR; si hay causaRef, manda el ACR
  accionTexto: string | null
  evidencias: EvidenciaNodo[]
}
export interface CambioArbol {
  version: number
  fecha: string /* ISO */
  porUid: string
  porNombre: string
  motivo: string
  resumen: string
}
export interface ArbolGuardado {
  id: string
  plantId: string
  familia: string /* equipoBase */
  nombre: string /* nombreCorto */
  version: number
  nodos: NodoArbol[]
  historial: CambioArbol[]
  createdBy: string
  createdAt: Date
  updatedAt: Date
}

/** Quién hace el cambio: mismo origen que el resto de la app (uid de Auth y nombre del perfil). */
export interface Quien {
  uid: string
  nombre: string
}

export const MAX_CAMINOS = 64
export const MAX_NODOS = 200
export const MAX_TEXTO = 300
export const MAX_EVIDENCIAS = 10
export const MAX_HISTORIAL = 50

export const ETIQUETA_ESTADO_NODO: Record<EstadoNodo, string> = {
  confirmada: 'Confirmada',
  sospecha: 'Sospecha',
  prevista: 'Prevista',
}

export const ETIQUETA_COMPUERTA: Record<Compuerta, string> = {
  O: 'O · basta una de estas',
  Y: 'Y · tienen que darse juntas',
}

const LARGO_NOMBRE = 40

function corto(texto: string): string {
  const t = texto.trim().replace(/\s+/g, ' ')
  return t.length <= LARGO_NOMBRE ? t : `${t.slice(0, LARGO_NOMBRE - 1).trimEnd()}…`
}

export function hijosDe(nodos: readonly NodoArbol[], id: string): NodoArbol[] {
  return nodos.filter((n) => n.parentId === id)
}

export function topeDe(nodos: readonly NodoArbol[]): NodoArbol | undefined {
  return nodos.find((n) => n.parentId === null)
}

/** Hojas: nodos sin hijos. Un intermedio que pierde todos sus hijos pasa a ser hoja. */
export function hojas(nodos: readonly NodoArbol[]): NodoArbol[] {
  const conHijos = new Set(nodos.map((n) => n.parentId).filter((p): p is string => p !== null))
  return nodos.filter((n) => !conHijos.has(n.id))
}

function descendientes(nodos: readonly NodoArbol[], id: string): Set<string> {
  const out = new Set<string>()
  const cola = [id]
  while (cola.length > 0) {
    const actual = cola.shift() as string
    for (const h of hijosDe(nodos, actual)) {
      if (!out.has(h.id)) {
        out.add(h.id)
        cola.push(h.id)
      }
    }
  }
  return out
}

/** Barrera de una hoja: si está ligada a un ACR existente manda el ACR; si no, lo manual. */
export function barreraDeHoja(nodo: NodoArbol, acrs: readonly Acr[]): EstadoBarrera {
  if (nodo.causaRef) {
    const ref = nodo.causaRef
    const acr = acrs.find((a) => a.id === ref.acrId)
    if (acr) return barreraDeCausa(acr, ref.causaId).barrera
  }
  if (nodo.estado === 'prevista' && !nodo.accionTexto) return 'sin'
  return nodo.barreraManual ?? 'sin'
}

/** Quita los conjuntos repetidos y los que contienen a otro (no son mínimos). */
function minimizar(conjuntos: string[][]): string[][] {
  const unicos = new Map<string, string[]>()
  for (const c of conjuntos) {
    const s = [...new Set(c)].sort()
    unicos.set(s.join('\u0001'), s)
  }
  const ordenados = [...unicos.values()].sort((a, b) => a.length - b.length)
  const minimos: string[][] = []
  for (const c of ordenados) {
    if (!minimos.some((m) => m.every((x) => c.includes(x)))) minimos.push(c)
  }
  return minimos
}

function productoCartesiano(a: string[][], b: string[][]): string[][] {
  const out: string[][] = []
  for (const x of a) for (const y of b) out.push([...x, ...y])
  return out
}

interface EstadoCamino {
  truncado: boolean
}

function caminosDe(nodos: readonly NodoArbol[], id: string, estado: EstadoCamino): string[][] {
  const hijos = hijosDe(nodos, id)
  if (hijos.length === 0) return [[id]]
  const nodo = nodos.find((n) => n.id === id) as NodoArbol
  const subs = hijos.map((h) => caminosDe(nodos, h.id, estado))
  let res: string[][] =
    nodo.compuerta === 'O'
      ? subs.flat()
      : subs.reduce((acc, s) => productoCartesiano(acc, s), [[]] as string[][])
  res = minimizar(res)
  if (res.length > MAX_CAMINOS) {
    estado.truncado = true
    res = res.slice(0, MAX_CAMINOS)
  }
  return res
}

/**
 * Conjuntos mínimos de corte de hojas desde el tope. O = unión de los caminos de cada hijo;
 * Y = combinación de un camino de cada hijo. Tope de 64 caminos, aplicado en cada nivel.
 */
export function caminosMinimos(nodos: readonly NodoArbol[]): { caminos: string[][]; truncado: boolean } {
  const tope = topeDe(nodos)
  if (!tope) return { caminos: [], truncado: false }
  const estado: EstadoCamino = { truncado: false }
  const caminos = caminosDe(nodos, tope.id, estado)
  return { caminos, truncado: estado.truncado }
}

/** «X de Y caminos cortados»: un camino está cortado si alguna de sus hojas tiene barrera 'con'. */
export function resumenCaminos(
  nodos: readonly NodoArbol[],
  acrs: readonly Acr[],
): { total: number; cortados: number; truncado: boolean } {
  const { caminos, truncado } = caminosMinimos(nodos)
  const barreras = new Map(hojas(nodos).map((h) => [h.id, barreraDeHoja(h, acrs)] as const))
  const cortados = caminos.filter((c) => c.some((id) => barreras.get(id) === 'con')).length
  return { total: caminos.length, cortados, truncado }
}

/** Casos de un nodo: en una hoja, sus casos; en un intermedio, los de sus hojas confirmadas. */
export function casosDeNodo(nodos: readonly NodoArbol[], id: string): number {
  const nodo = nodos.find((n) => n.id === id)
  if (!nodo) return 0
  if (hijosDe(nodos, id).length === 0) return nodo.casos
  const r = casosAgregados(nodos, id)
  return r.sinRef + [...r.porAcr.values()].reduce((a, b) => a + b, 0)
}

/**
 * Casos de un nodo intermedio: en O se suman los hijos; en Y cuenta el menor (tienen que darse juntas).
 * Varias causas del MISMO análisis son un solo caso: se cuentan una vez por análisis.
 */
function casosAgregados(nodos: readonly NodoArbol[], id: string): { sinRef: number; porAcr: Map<string, number> } {
  const nodo = nodos.find((n) => n.id === id)
  const hijos = hijosDe(nodos, id)
  if (!nodo) return { sinRef: 0, porAcr: new Map() }
  if (hijos.length === 0) {
    if (nodo.estado !== 'confirmada') return { sinRef: 0, porAcr: new Map() }
    return nodo.causaRef ? { sinRef: 0, porAcr: new Map([[nodo.causaRef.acrId, nodo.casos]]) } : { sinRef: nodo.casos, porAcr: new Map() }
  }
  const partes = hijos.map((h) => casosAgregados(nodos, h.id))
  if (nodo.compuerta === 'Y') {
    const totales = partes.map((p) => p.sinRef + [...p.porAcr.values()].reduce((a, b) => a + b, 0))
    return { sinRef: Math.min(...totales), porAcr: new Map() }
  }
  const porAcr = new Map<string, number>()
  let sinRef = 0
  for (const p of partes) {
    sinRef += p.sinRef
    for (const [k, v] of p.porAcr) porAcr.set(k, Math.max(porAcr.get(k) ?? 0, v))
  }
  return { sinRef, porAcr }
}

/** Id determinista para un nodo nuevo: el siguiente después del mayor `n<numero>` ya usado. */
export function nuevoIdNodo(nodos: readonly NodoArbol[]): string {
  const mayor = nodos.reduce((m, n) => {
    const r = /^n(\d+)$/.exec(n.id)
    return r ? Math.max(m, Number(r[1])) : m
  }, 0)
  return `n${mayor + 1}`
}

/** Id del documento: un árbol por familia, `plantId_familia-con-guiones`. */
export function idArbol(plantId: string, familia: string): string {
  const slug = familia
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return `${plantId}_${slug || 'sin-familia'}`
}

function conHistorial(
  arbol: ArbolGuardado,
  nodos: NodoArbol[],
  quien: Quien,
  motivo: string,
  resumen: string,
  ahoraISO: string,
): ArbolGuardado {
  const texto = motivo.trim()
  if (!texto) throw new Error('El motivo del cambio es obligatorio.')
  const version = arbol.version + 1
  const cambio: CambioArbol = { version, fecha: ahoraISO, porUid: quien.uid, porNombre: quien.nombre, motivo: texto, resumen }
  return {
    ...arbol,
    nodos,
    version,
    historial: [...arbol.historial, cambio].slice(-MAX_HISTORIAL),
    updatedAt: new Date(ahoraISO),
  }
}

function nodoDe(arbol: ArbolGuardado, id: string): NodoArbol {
  const nodo = arbol.nodos.find((n) => n.id === id)
  if (!nodo) throw new Error('No existe la causa que intentas cambiar.')
  return nodo
}

export type CambiosNodo = Partial<Omit<NodoArbol, 'id' | 'parentId'>>

/** Edita un nodo. Sin cambios reales no crea versión. */
export function editarNodo(
  arbol: ArbolGuardado,
  id: string,
  cambios: CambiosNodo,
  quien: Quien,
  motivo: string,
  ahoraISO: string,
): ArbolGuardado {
  if (!motivo.trim()) throw new Error('El motivo del cambio es obligatorio.')
  const original = nodoDe(arbol, id)
  const partes: string[] = []
  const etiqueta = `«${corto(original.texto)}»`
  if (cambios.texto !== undefined && cambios.texto.trim() !== original.texto) {
    partes.push(`Se edita el texto de ${etiqueta}`)
  }
  if (cambios.compuerta !== undefined && cambios.compuerta !== original.compuerta) {
    partes.push(`${etiqueta} pasa de compuerta ${original.compuerta} a ${cambios.compuerta}`)
  }
  if (cambios.estado !== undefined && cambios.estado !== original.estado) {
    partes.push(`Se cambia el estado de ${etiqueta} a ${ETIQUETA_ESTADO_NODO[cambios.estado].toLowerCase()}`)
  }
  const otros = (Object.keys(cambios) as (keyof CambiosNodo)[]).filter(
    (k) => k !== 'texto' && k !== 'compuerta' && k !== 'estado' && JSON.stringify(cambios[k]) !== JSON.stringify(original[k]),
  )
  if (otros.length > 0) partes.push(`Se actualiza ${etiqueta}`)
  if (partes.length === 0) throw new Error('No hay cambios que guardar.')

  const nodo: NodoArbol = { ...original, ...cambios, texto: (cambios.texto ?? original.texto).trim() }
  const nodos = arbol.nodos.map((n) => (n.id === id ? nodo : n))
  return conHistorial(arbol, nodos, quien, motivo, partes.join('; '), ahoraISO)
}

/** Agrega una causa hija a un nodo (el nodo padre pasa a intermedio si era hoja). */
export function agregarHijo(
  arbol: ArbolGuardado,
  parentId: string,
  nodo: Omit<NodoArbol, 'parentId'>,
  quien: Quien,
  motivo: string,
  ahoraISO: string,
): ArbolGuardado {
  if (!motivo.trim()) throw new Error('El motivo del cambio es obligatorio.')
  const padre = nodoDe(arbol, parentId)
  if (arbol.nodos.some((n) => n.id === nodo.id)) throw new Error('Ya existe una causa con ese id.')
  const nuevo: NodoArbol = { ...nodo, parentId: padre.id }
  const resumen = `Se agrega ${`«${corto(nuevo.texto)}»`} bajo «${corto(padre.texto)}»`
  return conHistorial(arbol, [...arbol.nodos, nuevo], quien, motivo, resumen, ahoraISO)
}

/** Quita una hoja. Nunca el tope ni un nodo que tenga causas hijas. */
export function quitarHoja(
  arbol: ArbolGuardado,
  id: string,
  quien: Quien,
  motivo: string,
  ahoraISO: string,
): ArbolGuardado {
  if (!motivo.trim()) throw new Error('El motivo del cambio es obligatorio.')
  const nodo = nodoDe(arbol, id)
  if (nodo.parentId === null) throw new Error('El evento tope no se quita.')
  if (hijosDe(arbol.nodos, id).length > 0) throw new Error('Solo se quitan causas sin causas hijas.')
  const nodos = arbol.nodos.filter((n) => n.id !== id)
  return conHistorial(arbol, nodos, quien, motivo, `Se quita ${`«${corto(nodo.texto)}»`}`, ahoraISO)
}

/** Mueve un nodo bajo otro padre. Prohibido mover el tope o bajo un descendiente propio. */
export function moverNodo(
  arbol: ArbolGuardado,
  id: string,
  nuevoParentId: string,
  quien: Quien,
  motivo: string,
  ahoraISO: string,
): ArbolGuardado {
  if (!motivo.trim()) throw new Error('El motivo del cambio es obligatorio.')
  const nodo = nodoDe(arbol, id)
  if (nodo.parentId === null) throw new Error('El evento tope no se mueve.')
  const nuevo = nodoDe(arbol, nuevoParentId)
  if (nuevoParentId === id || descendientes(arbol.nodos, id).has(nuevoParentId)) {
    throw new Error('No se puede mover una causa bajo una de sus propias causas.')
  }
  if (nodo.parentId === nuevoParentId) throw new Error('No hay cambios que guardar.')
  const nodos = arbol.nodos.map((n) => (n.id === id ? { ...n, parentId: nuevoParentId } : n))
  const resumen = `Se mueve ${`«${corto(nodo.texto)}»`} bajo «${corto(nuevo.texto)}»`
  return conHistorial(arbol, nodos, quien, motivo, resumen, ahoraISO)
}

/**
 * Semilla para «Crear árbol editable». Un solo tope: ese es el tope. Varios topes: un tope genérico
 * «Fallas de {familia}» en compuerta O, con cada tope de la etapa 1 como causa intermedia.
 * Las causas candidatas NO entran.
 */
export function arbolDesdeFamilia(familia: ArbolFamilia, quien: Quien, plantId: string, ahoraISO: string): ArbolGuardado {
  if (familia.topes.length === 0) throw new Error('La familia no tiene análisis cerrados para armar el árbol.')
  const nodos: NodoArbol[] = []
  const nuevo = (parentId: string | null, texto: string, compuerta: Compuerta): NodoArbol => {
    const n: NodoArbol = {
      id: nuevoIdNodo(nodos),
      parentId,
      texto,
      compuerta,
      estado: 'confirmada',
      nivel: null,
      m6: null,
      casos: 0,
      ultimoCaso: null,
      causaRef: null,
      barreraManual: null,
      accionTexto: null,
      evidencias: [],
    }
    nodos.push(n)
    return n
  }

  const multiple = familia.topes.length > 1
  const raiz = nuevo(null, multiple ? `Fallas de ${familia.nombre}` : (familia.topes[0]?.titulo ?? familia.nombre), 'O')
  for (const tope of familia.topes) {
    const padre = multiple ? nuevo(raiz.id, tope.titulo, 'O') : raiz
    if (multiple) {
      padre.ultimoCaso = tope.ultimoCaso || null
    } else {
      raiz.ultimoCaso = tope.ultimoCaso || null
    }
    for (const rama of tope.ramas) {
      const hoja = nuevo(padre.id, rama.texto, 'O')
      hoja.nivel = rama.nivel
      hoja.casos = rama.casos
      hoja.ultimoCaso = rama.ultimoCaso || null
      hoja.causaRef = { acrId: rama.acrId, causaId: rama.causaId }
    }
  }

  const causas = nodos.filter((n) => n.parentId !== null && !nodos.some((h) => h.parentId === n.id)).length
  return {
    id: idArbol(plantId, familia.base),
    plantId,
    familia: familia.base,
    nombre: familia.nombre,
    version: 1,
    nodos,
    historial: [
      {
        version: 1,
        fecha: ahoraISO,
        porUid: quien.uid,
        porNombre: quien.nombre,
        motivo: 'Árbol creado desde los análisis cerrados',
        resumen: `Árbol creado con ${causas} causas`,
      },
    ],
    createdBy: quien.uid,
    createdAt: new Date(ahoraISO),
    updatedAt: new Date(ahoraISO),
  }
}

/** Revisa la forma del árbol antes de guardarlo. Devuelve el primer problema, o null si está bien. */
export function validarArbol(arbol: ArbolGuardado): string | null {
  const nodos = arbol.nodos
  if (nodos.length === 0) return 'El árbol no tiene causas.'
  if (nodos.length > MAX_NODOS) return `Un árbol admite hasta ${MAX_NODOS} causas.`
  const porId = new Map(nodos.map((n) => [n.id, n] as const))
  if (porId.size !== nodos.length) return 'Hay dos causas con el mismo id.'
  if (nodos.filter((n) => n.parentId === null).length !== 1) return 'El árbol debe tener un solo evento tope.'
  if (arbol.historial.length < 1 || arbol.historial.length > MAX_HISTORIAL) {
    return `El historial debe tener entre 1 y ${MAX_HISTORIAL} cambios.`
  }
  for (const n of nodos) {
    const texto = n.texto.trim()
    if (!texto) return 'Hay una causa sin texto.'
    if (texto.length > MAX_TEXTO) return `Un texto pasa de ${MAX_TEXTO} caracteres.`
    if (n.evidencias.length > MAX_EVIDENCIAS) return `Una causa admite hasta ${MAX_EVIDENCIAS} evidencias.`
    if (n.evidencias.some((e) => !e.texto.trim())) return 'Hay una evidencia sin texto.'
    if (n.parentId !== null && !porId.has(n.parentId)) return 'Hay una causa colgando de otra que no existe.'
    const vistos = new Set<string>()
    let actual: NodoArbol | undefined = n
    while (actual && actual.parentId !== null) {
      if (vistos.has(actual.id)) return 'Hay un ciclo entre causas.'
      vistos.add(actual.id)
      actual = porId.get(actual.parentId)
    }
  }
  return null
}
