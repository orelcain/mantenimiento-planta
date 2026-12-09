/** IW29 (avisos). Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIh08 } from './analisisIh08'
import { analizaIw29, nombreAreaAviso, resumeAvisos, tipoAviso } from './analisisIw29'

const COL = ['Notificación', 'Fe.notif.', 'Descripción', 'Ubicac.técnica', 'Equipo', 'Parada', 'Orden', 'Status sistema', 'Descripción (2)', 'Descripción (3)']
type Op = Partial<Record<'fecha' | 'texto' | 'ub' | 'equipo' | 'parada' | 'orden' | 'status' | 'nombreUb', string>>
const aviso = (n: string, o: Op = {}) => [
  n, o.fecha ?? '2030-03-01', o.texto ?? 'MP REVISAR', o.ub ?? 'A-B-C-NORTE-L1', o.equipo ?? '', o.parada ?? '',
  o.orden ?? '900', o.status ?? 'METR ORAS', o.equipo ? `EQ ${o.equipo}` : '', o.nombreUb ?? 'LINEA UNO',
]
function iw29(...f: string[][]) {
  const r = analizaIw29(COL, f)
  if (!r.ok) throw new Error(r.faltan.join())
  return r.analisis
}
const ih08 = () => {
  const r = analizaIh08(['Equipo', 'Descripción', 'Ubicac.técnica', 'Equipo superior'], [
    ['10', 'MAQUINA DIEZ', 'A-B-C-NORTE', ''], ['11', 'MOTOR ONCE', 'A-B-C-NORTE', '10'], ['20', 'MAQUINA VEINTE', 'A-B-C-SUR', ''],
  ])
  if (!r.ok) throw new Error()
  return r.analisis
}

describe('analizaIw29', () => {
  it('dice qué columnas faltan', () => {
    expect(analizaIw29(['Notificación'], [])).toMatchObject({ ok: false, faltan: expect.arrayContaining(['Parada', 'Orden']) })
  })

  it('cuenta repetidos, ignora filas sin número y lee estado y parada', () => {
    const a = iw29(aviso('1', { parada: 'x', status: 'MECE ORAS' }), aviso('1'), aviso(''), aviso('2', { status: 'MEAB' }))
    expect(a.avisos.map((v) => [v.aviso, v.parada, v.estado])).toEqual([['1', true, 'cerrado'], ['2', false, 'abierto']])
    expect(a.advertencias).toEqual(['Avisos repetidos que no se contaron: 1.'])
  })

  it('tipo por las 2 primeras letras', () => {
    expect(['MC CAMBIO', 'mp-montaje', 'MJ', 'CC POLEA', 'MPCC POLEA', 'AP MC', 'REVISION'].map(tipoAviso)).toEqual(['MC', 'MP', 'MJ', 'CC', '', '', ''])
  })

  it('área del sitio entero se rotula «(general)»', () => {
    const a = iw29(aviso('1', { ub: 'A-B-C', nombreUb: 'CENTRO' }), aviso('2', { ub: 'A-B-C-NORTE', nombreUb: 'PLANTA NORTE' }))
    expect(nombreAreaAviso(a.areas, 'A-B-C')).toBe('Centro (general)')
    expect(nombreAreaAviso(a.areas, 'A-B-C-NORTE-L1')).toBe('Norte')
    expect(nombreAreaAviso(a.areas, '')).toBe('Sin ubicación')
  })
})

describe('duración de la parada', () => {
  it('se lee si la columna está; vacía o no numérica queda en null', () => {
    const r = analizaIw29([...COL, 'Duración parada'], [[...aviso('1', { parada: 'X' }), '2.5'], [...aviso('2'), ''], [...aviso('3'), 'abc']])
    if (!r.ok) throw new Error()
    expect(r.analisis.traeDuracionParada).toBe(true)
    expect(r.analisis.avisos.map((v) => v.duracionParada)).toEqual([2.5, null, null])
  })

  it('sin la columna no falla y lo dice', () => {
    const a = iw29(aviso('1'))
    expect([a.traeDuracionParada, a.avisos[0]?.duracionParada]).toEqual([false, null])
  })
})

describe('resumeAvisos', () => {
  const a = iw29(
    aviso('1', { texto: 'MC FALLA', equipo: '11', parada: 'X', fecha: '2030-03-05' }),
    aviso('2', { texto: 'MP CAMBIO', equipo: '10', parada: 'X', fecha: '2030-03-07' }),
    aviso('3', { texto: 'MC FALLA', equipo: '10' }),
    aviso('4', { texto: 'MC FALLA', equipo: '20', fecha: '2030-02-01' }),
    aviso('5', { texto: 'OTRO', parada: 'X', ub: 'A-B-C-SUR-L2', nombreUb: 'LINEA DOS' }),
    aviso('6', { orden: '', fecha: '2030-03-01' }),
    aviso('7', { orden: '', fecha: '2030-01-01', parada: 'X', ub: 'A-B-C-SUR-L2' }),
    aviso('8', { orden: '999' }),
  )

  it('agrupa por máquina principal: más paradas primero', () => {
    const r = resumeAvisos(a, '2030-03-11', ih08(), new Set(['900']))
    expect(r.porMaquina.map((m) => [m.equipo, m.nombre, m.avisos, m.correctivos, m.paradas])).toEqual([
      ['10', 'MAQUINA DIEZ', 3, 2, 2],
      ['20', 'MAQUINA VEINTE', 1, 1, 0],
    ])
  })

  it('cifras, paradas sin máquina por ubicación, sin orden y orden fuera del IW39', () => {
    const r = resumeAvisos(a, '2030-03-11', ih08(), new Set(['900']))
    expect(r).toMatchObject({
      total: 8, desde: '2030-01-01', hasta: '2030-03-07', sinPrefijo: 1, conParada: 4, paradasCorrectivas: 1, sinEquipo: 4, ordenFueraIw39: 1,
    })
    expect(r.porTipo).toEqual({ MC: 3, MP: 4, MJ: 0, MR: 0, CC: 0 })
    expect(r.paradasConMaquina.map((v) => v.aviso)).toEqual(['2', '1'])
    expect(r.paradasSinMaquina).toEqual([{ ubicacion: 'A-B-C-SUR-L2', nombre: 'LINEA DOS', avisos: 2 }])
    expect(r.sinOrden.map((v) => [v.aviso, v.dias])).toEqual([['7', 69], ['6', 10]])
  })

  it('sin IH08 agrupa por equipo; sin IW39 no cuenta órdenes fuera', () => {
    const r = resumeAvisos(a, '2030-03-11', null, null)
    expect(r.porMaquina.map((m) => [m.equipo, m.nombre])).toEqual([['10', 'EQ 10'], ['11', 'EQ 11'], ['20', 'EQ 20']])
    expect(r.ordenFueraIw39).toBeNull()
  })
})
