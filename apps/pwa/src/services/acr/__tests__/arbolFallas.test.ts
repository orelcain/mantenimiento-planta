import { describe, expect, it } from 'vitest'
import { armarArboles, barreraDeCausa, resumenBarreras } from '../arbolFallas'
import { ACR_BAADER_142, EVENTOS_BAADER_142, acrDePrueba } from '@/pages/dev/arbolFallasDemo'

describe('armarArboles · caso Baader 142', () => {
  const arboles = armarArboles([ACR_BAADER_142], EVENTOS_BAADER_142)

  it('arma una sola familia Baader 142', () => {
    expect(arboles).toHaveLength(1)
    expect(arboles[0]?.base).toBe('evisceradora baader 142')
    expect(arboles[0]?.nombre).toBe('Baader 142')
  })

  it('el tope suma solo los eventos que requieren análisis (N1 y N2, sin la inspección)', () => {
    const tope = arboles[0]?.topes[0]
    expect(arboles[0]?.topes).toHaveLength(1)
    expect(tope?.eventos).toBe(2)
    expect(tope?.minutos).toBe(15)
    expect(tope?.lineas).toEqual(['N1', 'N2'])
    expect(tope?.acrIds).toEqual(['acr-b142-1'])
  })

  it('tiene 3 ramas, todas sin barrera salvo la pendiente de c2', () => {
    const ramas = arboles[0]?.topes[0]?.ramas ?? []
    expect(ramas.map((r) => [r.causaId, r.barrera])).toEqual([
      ['c1', 'sin'],
      ['c2', 'pendiente'],
      ['c3', 'sin'],
    ])
    expect(arboles[0]?.ramas).toBe(3)
    expect(arboles[0]?.ramasConBarrera).toBe(0)
    expect(resumenBarreras(arboles)).toEqual({ ramas: 3, conBarrera: 0 })
  })

  it('candidatos: expulsador junta x1 y x2; los aislados sin detención (excavador, guías) no salen; r1 y la inspección tampoco', () => {
    const cands = arboles[0]?.candidatos ?? []
    expect(cands.map((c) => [c.titulo, c.eventos, c.minutos])).toEqual([
      ['Expulsador', 2, 5],
    ])
    const conDetencion = armarArboles([], [
      { id: 'd1', tipo: 'correctivo', equipo: 'BAADER 200', descripcion: 'Se desmonta raspador lado operador', fechaTurno: '2026-09-24', minutosParada: 3 },
      { id: 'd2', tipo: 'correctivo', equipo: 'CASINO', descripcion: 'Cambio de tubos fluorescentes', fechaTurno: '2026-09-16', minutosParada: null },
    ])
    expect(conDetencion.map((a) => [a.nombre, a.candidatos.length])).toEqual([['Baader 200', 1]])
    expect(cands.flatMap((c) => c.eventoIds)).not.toContain('r1')
    expect(cands.flatMap((c) => c.eventoIds)).not.toContain('e-n3')
  })
})

describe('barreraDeCausa', () => {
  const acrCon = (verificacion: 'eficaz' | 'pendiente' | 'no_eficaz', estado: 'pendiente' | 'hecha') =>
    acrDePrueba({
      id: 'x',
      acciones: [{ id: 'a', texto: '', fuerza: 'fuerte', causaId: 'c1', responsable: '', fechaLimite: null, estado }],
      verificacion: { criterio: '', dias: 30, resultado: verificacion },
    })

  it('acción fuerte hecha con verificación eficaz = con', () => {
    expect(barreraDeCausa(acrCon('eficaz', 'hecha'), 'c1').barrera).toBe('con')
  })

  it('acción fuerte hecha con verificación pendiente = pendiente', () => {
    expect(barreraDeCausa(acrCon('pendiente', 'hecha'), 'c1').barrera).toBe('pendiente')
  })

  it('acción fuerte hecha con verificación no eficaz = pendiente (no cumple «con»)', () => {
    expect(barreraDeCausa(acrCon('no_eficaz', 'hecha'), 'c1').barrera).toBe('pendiente')
  })

  it('sin acciones ligadas a la causa = sin', () => {
    expect(barreraDeCausa(acrCon('eficaz', 'hecha'), 'otra').barrera).toBe('sin')
  })
})

describe('armarArboles · reglas de borrador y de causa JK', () => {
  it('un ACR en borrador no arma tope y su evento no sale como candidato', () => {
    const borrador = acrDePrueba({ id: 'b1', estado: 'borrador', eventoBitacoraIds: ['x2'] })
    const arboles = armarArboles([borrador], EVENTOS_BAADER_142)
    const todos = arboles.flatMap((a) => [...a.topes, ...a.candidatos])
    expect(arboles[0]?.topes).toEqual([])
    expect(todos.flatMap((x) => ('eventoIds' in x ? x.eventoIds : []))).not.toContain('x2')
  })

  it('dos ACR con la misma causaJK comparten tope y listan las ramas de ambos', () => {
    const a = acrDePrueba({ id: 'j1', causaJK: 'Resorte', causas: [{ id: 'k1', texto: 'Causa A', nivel: 'fisica', m6: null }] })
    const b = acrDePrueba({ id: 'j2', causaJK: 'Resorte', fechaTurno: '2026-10-01', causas: [{ id: 'k2', texto: 'Causa B', nivel: 'latente', m6: null }] })
    const arboles = armarArboles([a, b], [])
    expect(arboles[0]?.topes).toHaveLength(1)
    expect(arboles[0]?.topes[0]?.titulo).toBe('Resorte')
    expect(arboles[0]?.topes[0]?.ramas.map((r) => r.texto)).toEqual(['Causa A', 'Causa B'])
    expect(arboles[0]?.ramas).toBe(2)
  })
})
