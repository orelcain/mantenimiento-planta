/** Buscador SAP: índice, búsqueda y ficha. Datos INVENTADOS (el repo es público). */
import { describe, expect, it } from 'vitest'
import { analizaIw29 } from './analisisIw29'
import { analizaIw39 } from './analisisIw39'
import { analizaMb51, registroDe } from './analisisMb51'
import { analizaMb52 } from './analisisMb52'
import { buscaMateriales, claveCodigo, fichaSap, indiceBuscable, turnoDelRegistro, type EventoParaFicha } from './buscadorSap'

const mb52 = (() => {
  const r = analizaMb52(
    ['Material', 'Descripción del material', 'Libre utilización', 'Valor libre util.', 'Moneda', 'Almacén'],
    [
      ['000000000010001', 'MOTOR TRIFASICO 2HP', '1', '100', 'USD', 'A1'],
      ['10001', 'MOTOR TRIFASICO 2HP', '2', '200', 'USD', 'A2'],
      ['10002', 'RODAMIENTO 6205', '0', '0', 'USD', 'A1'],
    ],
  )
  if (!r.ok) throw new Error('mb52')
  return r.analisis
})()

const mb51 = (() => {
  const r = analizaMb51(
    ['Material', 'Descripción material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Orden'],
    [
      ['10001', 'MOTOR TRIFASICO 2HP', '101', '2030-01-10', '3', ''],
      ['10001', 'MOTOR TRIFASICO 2HP', '261', '2030-02-01', '-1', '8001'],
      ['10001', 'MOTOR TRIFASICO 2HP', '261', '2030-03-01', '-2', '8002'],
      ['10001', 'MOTOR TRIFASICO 2HP', '262', '2030-03-01', '1', '8002'], // devuelve uno el mismo día
      ['10002', 'RODAMIENTO 6205', '261', '2030-03-04', '-1', '8003'],
      ['10002', 'RODAMIENTO 6205', '262', '2030-03-04', '1', '8003'], // salió y volvió: no es cambio
      ['10003', 'SELLO SOLO ENTRADA', '101', '2030-03-05', '4', ''],
    ],
  )
  if (!r.ok) throw new Error('mb51')
  return r.analisis
})()

const iw39 = (() => {
  const r = analizaIw39(
    ['Orden', 'Clase de orden', 'Texto breve', 'Status sistema', 'Equipo', 'Descripción', 'Ubicac.técnica', 'Fe.inic.extrema', 'Fe.fin extrema', 'Aviso'],
    [
      ['8001', 'ZA30', 'MOTOR QUEMADO', 'CTEC', '70', 'BOMBA INVENTADA', 'X-Y', '2030-02-01', '2030-02-01', '5001'],
      ['8002', 'ZA31', 'PREVENTIVA MOTOR', 'CTEC', '70', 'BOMBA INVENTADA', 'X-Y', '2030-03-01', '2030-03-01', ''],
    ],
  )
  if (!r.ok) throw new Error('iw39')
  return r.analisis
})()

const catalogo = [
  { codigoSAP: '10001', nombre: 'MOTOR TRIFASICO 2HP', nombreComun: 'motor bomba agua' },
  { codigoSAP: '20001', nombre: 'CORREA HTD', nombreComun: '' },
]

const evento = (x: Partial<EventoParaFicha>): EventoParaFicha => ({
  id: 'e', fechaTurno: '2030-01-01', equipo: 'Bomba', titulo: null, descripcion: '', registradoPor: null, autorNombre: 'Cuenta',
  participantes: [], repuestos: [], avisoSap: null, ...x,
})

describe('claveCodigo', () => {
  it('quita los ceros de la izquierda y deja el resto', () => {
    expect(claveCodigo(' 000010001 ')).toBe('10001')
    expect(claveCodigo('0')).toBe('0')
  })
})

describe('indiceBuscable y buscaMateriales', () => {
  const indice = indiceBuscable(mb52, mb51, catalogo)

  it('une MB52, MB51 y el catálogo sin repetir el código con ceros', () => {
    expect(indice.map((m) => claveCodigo(m.material)).sort()).toEqual(['10001', '10002', '10003', '20001'])
    const motor = indice.find((m) => claveCodigo(m.material) === '10001')!
    expect(motor.stock).toBe(3) // dos almacenes
    expect(motor.nombreComun).toBe('motor bomba agua')
    expect(indice.find((m) => m.material === '20001')!.soloCatalogo).toBe(true)
  })

  it('por código: exacto primero, con o sin ceros', () => {
    expect(buscaMateriales(indice, '0010002')[0]!.descripcion).toBe('RODAMIENTO 6205')
    const empiezan = buscaMateriales(indice, '1000').map((m) => claveCodigo(m.material))
    expect(empiezan[0]).toBe('10001') // el que tiene stock primero
    expect([...empiezan].sort()).toEqual(['10001', '10002', '10003'])
  })

  it('por palabras, sin tildes ni mayúsculas, todas deben estar', () => {
    expect(buscaMateriales(indice, 'Motor agua').map((m) => claveCodigo(m.material))).toEqual(['10001'])
    expect(buscaMateriales(indice, 'rodamiento 6205')).toHaveLength(1)
    expect(buscaMateriales(indice, 'motor sello')).toHaveLength(0)
    expect(buscaMateriales(indice, '   ')).toHaveLength(0)
  })
})

describe('fichaSap', () => {
  it('cambios por día y orden, netos de devoluciones, con la orden del IW39', () => {
    const f = fichaSap('10001', { mb52, mb51, iw39, catalogo, eventos: [] })
    expect(f.stock).toBe(3)
    expect(f.valorStock).toBe(300)
    expect(f.cambios.map((c) => [c.fecha, c.orden, c.cantidad])).toEqual([
      ['2030-03-01', '8002', 1],
      ['2030-02-01', '8001', 1],
    ])
    expect(f.cambios[1]!.ordenSap?.texto).toBe('MOTOR QUEMADO')
    expect(f.totalSalido).toBe(2)
    expect(f.ultimaEntrada).toEqual({ fecha: '2030-01-10', cantidad: 3 })
  })

  it('una salida que vuelve el mismo día no es un cambio', () => {
    expect(fichaSap('10002', { mb52, mb51, iw39, catalogo, eventos: [] }).cambios).toEqual([])
  })

  it('quién: por el aviso de la orden (seguro) y, si no, por el mismo día (probable)', () => {
    const eventos = [
      evento({ id: 'a', fechaTurno: '2030-02-03', registradoPor: 'Ana', avisoSap: '0005001', repuestos: [{ codigoSAP: '10001', nombre: '', cantidad: 1 }] }),
      evento({ id: 'b', fechaTurno: '2030-03-02', registradoPor: 'Beto', participantes: ['Ana'], repuestos: [{ codigoSAP: '10001', nombre: '', cantidad: 1 }] }),
      evento({ id: 'c', fechaTurno: '2030-03-01', registradoPor: 'Ciro', estado: 'borrador', repuestos: [{ codigoSAP: '10001', nombre: '', cantidad: 1 }] }),
      evento({ id: 'd', fechaTurno: '2030-03-01', registradoPor: 'Dina', repuestos: [{ codigoSAP: '99999', nombre: '', cantidad: 1 }] }),
    ]
    const f = fichaSap('10001', { mb52, mb51, iw39, catalogo, eventos })
    expect(f.eventos.map((e) => e.id)).toEqual(['b', 'a']) // sin borradores ni otros repuestos
    const [marzo, febrero] = f.cambios
    expect(febrero).toMatchObject({ quien: 'aviso', tecnicos: ['Ana'] }) // aviso 5001, aunque el evento es 2 días después
    expect(marzo).toMatchObject({ quien: 'mismo-dia', tecnicos: ['Beto', 'Ana'] })
  })

  it('sin datos: ficha vacía con lo del catálogo', () => {
    const f = fichaSap('20001', { mb52: null, mb51: null, iw39: null, catalogo, eventos: null })
    expect(f).toMatchObject({ descripcion: 'CORREA HTD', stock: null, cambios: [], ultimaEntrada: null, eventos: [] })
  })
})

describe('registroDe', () => {
  it('lee la hora en sus formas y usa la fecha de entrada si viene', () => {
    expect(registroDe('2030-01-01', '', '14:32:10')).toBe('2030-01-01 14:32')
    expect(registroDe('2030-01-01', '2030-01-02', '031500')).toBe('2030-01-02 03:15')
    expect(registroDe('2030-01-01', '', '2:05:00 p. m.')).toBe('2030-01-01 14:05')
    expect(registroDe('2030-01-01', '', '')).toBeNull()
    expect(registroDe('2030-01-01', '', '25:00')).toBeNull()
  })
})

describe('turnoDelRegistro', () => {
  it('asigna día 08-16, tarde 16-24 y noche 00-08 por la hora', () => {
    expect(turnoDelRegistro('2030-01-01 08:00')).toEqual({ fecha: '2030-01-01', banda: 'dia' })
    expect(turnoDelRegistro('2030-01-01 23:59')).toEqual({ fecha: '2030-01-01', banda: 'tarde' })
    expect(turnoDelRegistro('2030-01-02 03:10')).toEqual({ fecha: '2030-01-02', banda: 'noche' })
    expect(turnoDelRegistro(null)).toBeNull()
  })
})

describe('fichaSap con aviso y turno', () => {
  const mb51Hora = (() => {
    const r = analizaMb51(
      ['Material', 'Descripción material', 'Clase de movimiento', 'Fecha contabiliz.', 'Cantidad', 'Orden', 'Hora de entrada', 'Centro de coste'],
      [
        ['10001', 'MOTOR TRIFASICO 2HP', '261', '2030-02-01', '-1', '8001', '22:40:00', ''],
        ['10001', 'MOTOR TRIFASICO 2HP', '201', '2030-02-03', '-1', '', '10:00:00', 'CC-INVENTADO'],
      ],
    )
    if (!r.ok) throw new Error('mb51 hora')
    return r.analisis
  })()
  const iw29 = (() => {
    const r = analizaIw29(
      ['Notificación', 'Fe.notif.', 'Descripción', 'Ubicac.técnica', 'Equipo', 'Parada', 'Orden', 'Status sistema', 'Autor del aviso'],
      [['5001', '2030-02-01', 'MOTOR CON RUIDO', 'X-Y', '70', 'X', '8001', 'MECE', 'PERSONA INVENTADA']],
    )
    if (!r.ok) throw new Error('iw29')
    return r.analisis
  })()

  it('une orden → aviso con su autor, turno por hora de registro y centro de coste', () => {
    const f = fichaSap('10001', { mb52, mb51: mb51Hora, iw39, iw29, catalogo, eventos: [] })
    expect(mb51Hora.traeHora).toBe(true)
    const [sinOrden, conOrden] = f.cambios
    expect(conOrden?.aviso).toEqual({ numero: '5001', texto: 'MOTOR CON RUIDO', fecha: '2030-02-01', nombre: 'PERSONA INVENTADA' })
    expect(conOrden?.turno).toEqual({ fecha: '2030-02-01', banda: 'tarde' })
    expect(conOrden?.registro).toBe('2030-02-01 22:40')
    expect(sinOrden?.aviso).toBeNull()
    expect(sinOrden?.centroCoste).toBe('CC-INVENTADO')
    expect(sinOrden?.turno?.banda).toBe('dia')
  })

  it('sin hora ni IW29: sin turno y solo el número de aviso de la orden', () => {
    const f = fichaSap('10001', { mb52, mb51, iw39, catalogo, eventos: [] })
    const c = f.cambios.find((x) => x.orden === '8001')
    expect(c?.turno).toBeNull()
    expect(c?.aviso).toBeNull()
    expect(c?.numeroAviso).toBe('5001')
  })
})
