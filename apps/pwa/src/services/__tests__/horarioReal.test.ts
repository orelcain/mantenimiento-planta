import { describe, it, expect } from 'vitest'
import {
  SLOTS_POR_SEMANA,
  ahoraDePlanta,
  aplicarOcupacion,
  dateKeyUTC,
  horasProcesoPorDia,
  lineaDeMaquina,
  lunesDe,
  maquinasShoplogixDe,
  ocupacionSemana,
  rotuloSemana,
  sumarDias,
  tramoDeTurno,
  tramosDeEstados,
  tramosDeTurnos,
  type EstadoMaquina,
  tramosPlantilla,
  type TurnoShoplogix,
} from '../horarioReal'
import { SLOTS_POR_DIA, maquinaNueva, slotDeHora } from '../ruedaVentanas'
import { CHONCHI_EVISCERADORAS, CHONCHI_FILETE } from '../shoplogix/shoplogixMachines'

/** Fecha wall-clock-as-UTC, como la guarda Shoplogix. */
const w = (iso: string) => new Date(`${iso}Z`)
const LUNES = w('2026-12-07T00:00:00')

function turno(p: Partial<TurnoShoplogix>): TurnoShoplogix {
  return {
    effectiveStart: null, effectiveEnd: null,
    officialStart: null, officialEnd: null,
    scheduledStart: null, scheduledEnd: null,
    ...p,
  }
}

/** Lo que hay en el día `d` desde `h:m` durante `n` tramos. */
function tramo(dias: string[], d: number, h: number, m: number, n: number): string {
  const i = slotDeHora(h, m)
  return dias[d]!.slice(i, i + n)
}

describe('semana', () => {
  it('lunesDe vuelve al lunes 00:00 desde cualquier día y hora', () => {
    expect(dateKeyUTC(lunesDe(w('2026-12-07T00:00:00')))).toBe('2026-12-07')
    expect(dateKeyUTC(lunesDe(w('2026-12-10T15:30:00')))).toBe('2026-12-07')
    expect(dateKeyUTC(lunesDe(w('2026-12-13T23:59:00')))).toBe('2026-12-07') // domingo
    expect(lunesDe(w('2026-12-13T23:59:00')).getUTCHours()).toBe(0)
  })

  it('sumarDias y rotuloSemana', () => {
    expect(dateKeyUTC(sumarDias(LUNES, 6))).toBe('2026-12-13')
    expect(rotuloSemana(LUNES)).toMatch(/7.*dic.*13.*dic/)
  })

  it('ahoraDePlanta pasa la hora a reloj de Chiloé (UTC-3 en verano)', () => {
    const r = ahoraDePlanta(new Date('2026-12-12T05:40:00Z'))
    expect(r.toISOString().slice(0, 16)).toBe('2026-12-12T02:40')
  })
})

describe('ocupacionSemana', () => {
  it('sin tramos deja la semana vacía', () => {
    const dias = ocupacionSemana([], LUNES)
    expect(dias).toHaveLength(7)
    expect(dias.every((d) => d === '0'.repeat(SLOTS_POR_DIA))).toBe(true)
  })

  it('redondea hacia afuera: 09:13–17:16 ocupa 09:10–17:20', () => {
    const dias = ocupacionSemana([{ inicio: w('2026-12-07T09:13:00'), fin: w('2026-12-07T17:16:00') }], LUNES, 0)
    expect(tramo(dias, 0, 9, 5, 1)).toBe('0')
    expect(tramo(dias, 0, 9, 10, 1)).toBe('P')
    expect(tramo(dias, 0, 17, 15, 1)).toBe('P')
    expect(tramo(dias, 0, 17, 20, 1)).toBe('0')
  })

  it('una noche que cruza medianoche se reparte entre los dos días', () => {
    const dias = ocupacionSemana([{ inicio: w('2026-12-08T21:15:00'), fin: w('2026-12-09T05:15:00') }], LUNES, 0)
    expect(tramo(dias, 1, 21, 15, 33)).toBe('P'.repeat(33)) // hasta 24:00
    expect(tramo(dias, 2, 0, 0, 63)).toBe('P'.repeat(63)) // 00:00–05:15
    expect(tramo(dias, 2, 5, 15, 1)).toBe('0')
  })

  it('pinta higiene después del proceso, solo donde queda libre', () => {
    const dias = ocupacionSemana([{ inicio: w('2026-12-07T00:00:00'), fin: w('2026-12-07T07:15:00') }], LUNES, 120)
    expect(tramo(dias, 0, 7, 10, 1)).toBe('P')
    expect(tramo(dias, 0, 7, 15, 24)).toBe('H'.repeat(24)) // 07:15–09:15
    expect(tramo(dias, 0, 9, 15, 1)).toBe('0')
  })

  it('la higiene se corta si el siguiente turno entra antes', () => {
    const dias = ocupacionSemana(
      [
        { inicio: w('2026-12-07T00:00:00'), fin: w('2026-12-07T07:15:00') },
        { inicio: w('2026-12-07T08:15:00'), fin: w('2026-12-07T17:15:00') }, // hora extra
      ],
      LUNES,
      120,
    )
    expect(tramo(dias, 0, 7, 15, 12)).toBe('H'.repeat(12))
    expect(tramo(dias, 0, 8, 15, 1)).toBe('P')
    expect(tramo(dias, 0, 17, 15, 24)).toBe('H'.repeat(24))
  })

  it('recorta lo que cae fuera de la semana', () => {
    const dias = ocupacionSemana(
      [
        { inicio: w('2026-12-06T21:00:00'), fin: w('2026-12-07T02:00:00') }, // empieza el domingo anterior
        { inicio: w('2026-12-13T22:00:00'), fin: w('2026-12-14T06:00:00') }, // termina el lunes siguiente
      ],
      LUNES,
      0,
    )
    expect(tramo(dias, 0, 0, 0, 24)).toBe('P'.repeat(24))
    expect(tramo(dias, 0, 2, 0, 1)).toBe('0')
    expect(tramo(dias, 6, 22, 0, 24)).toBe('P'.repeat(24))
    expect(dias.join('').length).toBe(SLOTS_POR_SEMANA)
  })

  it('ignora tramos inválidos (fin antes del inicio, fechas rotas)', () => {
    const dias = ocupacionSemana(
      [
        { inicio: w('2026-12-07T10:00:00'), fin: w('2026-12-07T09:00:00') },
        { inicio: new Date('x'), fin: w('2026-12-07T09:00:00') },
      ],
      LUNES,
    )
    expect(dias.join('')).toBe('0'.repeat(SLOTS_POR_SEMANA))
  })
})

describe('tramoDeTurno', () => {
  const a = w('2026-12-07T09:20:00')
  const b = w('2026-12-07T17:05:00')
  const c = w('2026-12-07T09:15:00')
  const d = w('2026-12-07T17:15:00')

  it('prefiere la ventana efectiva', () => {
    expect(tramoDeTurno(turno({ effectiveStart: a, effectiveEnd: b, officialStart: c, officialEnd: d }))).toEqual({ inicio: a, fin: b })
  })

  it('cae al oficial y luego al programado en docs viejos', () => {
    expect(tramoDeTurno(turno({ officialStart: c, officialEnd: d, scheduledStart: a, scheduledEnd: b }))).toEqual({ inicio: c, fin: d })
    expect(tramoDeTurno(turno({ scheduledStart: a, scheduledEnd: b }))).toEqual({ inicio: a, fin: b })
  })

  it('descarta fechas en cero (doc corrupto) y turnos vacíos', () => {
    expect(tramoDeTurno(turno({ effectiveStart: new Date(0), effectiveEnd: b }))).toBeNull()
    expect(tramosDeTurnos([turno({}), turno({ scheduledStart: a, scheduledEnd: b })])).toHaveLength(1)
  })
})

describe('plantilla de eviscerado y filete', () => {
  const dias = ocupacionSemana(tramosPlantilla(LUNES), LUNES)

  it('lunes: noche 00:00–07:15, higiene 07:15–09:15, día 09:15–17:15', () => {
    expect(tramo(dias, 0, 0, 0, 87)).toBe('P'.repeat(87))
    expect(tramo(dias, 0, 7, 15, 24)).toBe('H'.repeat(24))
    expect(tramo(dias, 0, 9, 15, 96)).toBe('P'.repeat(96))
  })

  it('entre el día y la noche queda ventana libre (17:15–21:15 menos higiene)', () => {
    expect(tramo(dias, 1, 17, 15, 24)).toBe('H'.repeat(24))
    expect(tramo(dias, 1, 19, 15, 24)).toBe('0'.repeat(24))
    expect(tramo(dias, 1, 21, 15, 1)).toBe('P')
  })

  it('la última noche termina el sábado 05:15 y el domingo queda libre', () => {
    expect(tramo(dias, 5, 5, 10, 1)).toBe('P')
    expect(tramo(dias, 5, 5, 15, 24)).toBe('H'.repeat(24))
    expect(tramo(dias, 5, 9, 15, 1)).toBe('0')
    expect(dias[6]).toBe('0'.repeat(SLOTS_POR_DIA))
  })

  it('suma 7,25 h el lunes de madrugada + 8 h de día + 2,75 h de noche', () => {
    expect(horasProcesoPorDia(dias)[0]).toBeCloseTo(7.25 + 8 + 2.75)
  })
})

describe('aplicarOcupacion', () => {
  it('reemplaza la ocupación y conserva la capa de Mantención', () => {
    const m = maquinaNueva('baader142-n1', 'Baader 142 · N1')
    const mant = '1'.repeat(SLOTS_POR_DIA)
    const conPlan = { ...m, semana: m.semana.map((d) => ({ ...d, mant })) }
    const areas = ocupacionSemana(tramosPlantilla(LUNES), LUNES)
    const r = aplicarOcupacion(conPlan, areas)
    expect(r.semana.map((d) => d.areas)).toEqual(areas)
    expect(r.semana.every((d) => d.mant === mant)).toBe(true)
  })

  it('un día mal formado no pisa el existente', () => {
    const m = maquinaNueva('gea', 'GEA')
    const r = aplicarOcupacion(m, ['corto'])
    expect(r.semana[0]).toEqual(m.semana[0])
  })
})

describe('lineaDeMaquina', () => {
  it('enlaza las máquinas semilla con su línea y deja fuera las desconocidas', () => {
    expect(lineaDeMaquina('baader142-n2')).toBe('chonchi')
    expect(lineaDeMaquina('grader')).toBe('chonchi')
    expect(lineaDeMaquina('baader200')).toBe('filete')
    expect(lineaDeMaquina('gea')).toBe('filete')
    expect(lineaDeMaquina('zunchadora')).toBeNull()
  })
})

describe('higiene desde la última pieza (regla de terreno)', () => {
  it('una colación dentro del turno queda como higiene en colación (X), redondeada hacia adentro', () => {
    const dias = ocupacionSemana(
      [{ inicio: w('2026-12-07T09:15:00'), fin: w('2026-12-07T17:15:00') }],
      LUNES,
      0,
      [{ inicio: w('2026-12-07T13:02:00'), fin: w('2026-12-07T13:43:00') }],
    )
    expect(tramo(dias, 0, 13, 0, 1)).toBe('P')
    expect(tramo(dias, 0, 13, 5, 7)).toBe('X'.repeat(7)) // 13:05–13:40
    expect(tramo(dias, 0, 13, 40, 1)).toBe('P')
  })

  it('una colación fuera del proceso no ocupa nada', () => {
    const dias = ocupacionSemana([], LUNES, 0, [{ inicio: w('2026-12-07T13:00:00'), fin: w('2026-12-07T13:45:00') }])
    expect(dias.join('')).toBe('0'.repeat(SLOTS_POR_SEMANA))
  })

  it('con hora extra la higiene corre con la última pieza, no con el horario oficial', () => {
    // Turno oficial hasta 17:15, última pieza 19:02: higiene desde 19:05.
    const dias = ocupacionSemana([{ inicio: w('2026-12-07T09:15:00'), fin: w('2026-12-07T19:02:00') }], LUNES, 60)
    expect(tramo(dias, 0, 19, 0, 1)).toBe('P')
    expect(tramo(dias, 0, 19, 5, 12)).toBe('H'.repeat(12))
    expect(tramo(dias, 0, 20, 5, 1)).toBe('0')
  })

  it('el largo de referencia es configurable: 0 no pinta higiene', () => {
    const dias = ocupacionSemana([{ inicio: w('2026-12-07T09:15:00'), fin: w('2026-12-07T17:15:00') }], LUNES, 0)
    expect(tramo(dias, 0, 17, 15, 1)).toBe('0')
  })
})

describe('tramosDeEstados', () => {
  const e = (desde: string, hasta: string, type: string, reason = ''): EstadoMaquina => ({
    startAt: w(`2026-12-07T${desde}:00`),
    endAt: w(`2026-12-07T${hasta}:00`),
    type,
    reason,
  })

  it('proceso del primer al último uptime; los paros del medio siguen siendo proceso', () => {
    const r = tramosDeEstados([[e('09:20', '11:00', 'uptime'), e('11:00', '11:30', 'downtime', 'Falla'), e('11:30', '18:47', 'uptime')]])
    expect(r.produccion).toEqual({ inicio: w('2026-12-07T09:20:00'), fin: w('2026-12-07T18:47:00') })
  })

  it('toma la última pieza de CUALQUIER máquina y la colación en que paran TODAS', () => {
    const r = tramosDeEstados([
      [e('09:15', '13:00', 'uptime'), e('13:00', '13:45', 'break', 'COLACIÓN'), e('13:45', '17:00', 'uptime')],
      [e('09:30', '13:15', 'uptime'), e('13:15', '14:00', 'break', 'Colacion'), e('14:00', '17:40', 'uptime')],
    ])
    expect(r.produccion?.fin).toEqual(w('2026-12-07T17:40:00'))
    expect(r.colaciones).toEqual([{ inicio: w('2026-12-07T13:15:00'), fin: w('2026-12-07T13:45:00') }])
  })

  it('una máquina sin estados no opina; sin uptime no hay proceso', () => {
    const r = tramosDeEstados([[], [e('09:00', '10:00', 'uptime')]])
    expect(r.produccion).toEqual({ inicio: w('2026-12-07T09:00:00'), fin: w('2026-12-07T10:00:00') })
    expect(tramosDeEstados([[e('09:00', '10:00', 'downtime', 'Sin pescado')]])).toEqual({ produccion: null, colaciones: [] })
  })
})

describe('maquinasShoplogixDe', () => {
  it('N1/N2/N3 = Evisceradora 1/2/3; la Grader escucha a las tres; B200 y GEA a la Baader 200', () => {
    expect(maquinasShoplogixDe('baader142-n2')).toEqual([CHONCHI_EVISCERADORAS[1]!.machineid])
    expect(maquinasShoplogixDe('grader')).toEqual(CHONCHI_EVISCERADORAS.map((m) => m.machineid))
    expect(maquinasShoplogixDe('gea')).toEqual(CHONCHI_FILETE.map((m) => m.machineid))
    expect(maquinasShoplogixDe('zunchadora')).toEqual([])
  })
})
