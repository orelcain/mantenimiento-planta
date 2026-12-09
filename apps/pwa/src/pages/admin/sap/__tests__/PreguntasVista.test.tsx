/** «Preguntas que responde»: constructor y vista. Datos INVENTADOS (el repo es público). */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { analizaIh08 } from '@/services/sap/analisisIh08'
import { analizaIw29 } from '@/services/sap/analisisIw29'
import { analizaIw39 } from '@/services/sap/analisisIw39'
import { PreguntasVista } from '../PreguntasVista'
import { porcentaje, preguntasQueResponde, type EntradaPreguntas } from '../preguntasQueResponde'

afterEach(cleanup)

const DATOS_AL = '2030-03-05'
const ok = <T,>(r: { ok: true; analisis: T } | { ok: false; faltan: string[] }): T => {
  if (!r.ok) throw new Error(r.faltan.join())
  return r.analisis
}
const listo = <T,>(analisis: T) => ({ estado: 'listo' as const, analisis, datosAl: DATOS_AL })

const IW29 = ok(analizaIw29(
  ['Notificación', 'Fe.notif.', 'Descripción', 'Ubicac.técnica', 'Equipo', 'Parada', 'Orden', 'Status sistema', 'Descripción (2)', 'Duración parada'],
  [
    ['1', '2030-03-01', 'MC FALLA', 'X-Y-Z-NORTE', '52', 'X', '', 'MEAB', 'BOMBA INVENTADA', '1.5'],
    ['2', '2030-03-02', 'MC FALLA', 'X-Y-Z-NORTE', '52', 'X', '9001', 'MEAB', 'BOMBA INVENTADA', ''],
    ['3', '2030-03-03', 'MC FALLA', 'X-Y-Z-NORTE', '52', '', '', 'MEAB', 'BOMBA INVENTADA', ''],
    ['4', '2030-03-03', 'MP REVISAR', 'X-Y-Z-NORTE', '', '', '', 'MEAB', '', ''],
  ],
))
const IW39 = ok(analizaIw39(
  ['Orden', 'Clase de orden', 'Status sistema', 'Equipo', 'Descripción', 'Ubicac.técnica', 'Descripción (2)', 'Fe.inic.extrema', 'Fe.fin extrema'],
  [
    ['9001', 'ZA30', 'LIB.', '52', 'BOMBA INVENTADA', 'X-Y-Z-NORTE', 'PLANTA NORTE', '2030-03-01', '2030-03-02'],
    ['9002', 'ZA31', 'CTEC NOTI', '51', 'MÁQUINA INVENTADA', 'X-Y-Z-NORTE', 'PLANTA NORTE', '2030-02-01', '2030-02-02'],
    ['9003', 'ZA31', 'CTEC NEJE', '51', 'MÁQUINA INVENTADA', 'X-Y-Z-NORTE', 'PLANTA NORTE', '2030-02-01', '2030-02-02'],
  ],
))
const IH08 = ok(analizaIh08(['Equipo', 'Descripción', 'Ubicac.técnica', 'Equipo superior', 'Indicador ABC'], [
  ['51', 'MÁQUINA INVENTADA', 'X-Y-Z-NORTE', '', 'A'], ['52', 'BOMBA INVENTADA', 'X-Y-Z-NORTE', '51', 'B'],
]))

const SIN_NADA: EntradaPreguntas = { MB52: { estado: 'falta' }, MB51: { estado: 'falta' }, IW29: { estado: 'falta' }, IW39: { estado: 'falta' }, IH08: { estado: 'falta' } }

describe('preguntasQueResponde', () => {
  it('arma 23 preguntas en 5 grupos y sin reportes dice qué falta, sin cifra', () => {
    const filas = preguntasQueResponde(SIN_NADA)
    expect(filas).toHaveLength(23)
    expect(new Set(filas.map((f) => f.grupo)).size).toBe(5)
    expect(filas.every((f) => f.estado === 'falta' && f.respuesta === null)).toBe(true)
    expect(filas.find((f) => f.pregunta === '¿Cuántos avisos no indican equipo?')?.aviso).toBe('Falta cargar IW29')
    expect(filas[0]?.aviso).toBe('Falta cargar MB51, IW39, IH08 y MB52')
  })

  it('leyendo y error no inventan la cifra', () => {
    const filas = preguntasQueResponde({ ...SIN_NADA, IW29: { estado: 'cargando' }, IW39: { estado: 'error' } })
    const de = (p: string) => filas.find((f) => f.pregunta === p)!
    expect(de('¿Cuántos avisos no indican equipo?')).toMatchObject({ estado: 'cargando', respuesta: null })
    expect(de('¿Cuántas órdenes están atrasadas?')).toMatchObject({ estado: 'error', aviso: 'No se pudo leer el IW39' })
  })

  it('responde con los reportes que hay y lleva a su sección', () => {
    const filas = preguntasQueResponde({ ...SIN_NADA, IW29: listo(IW29), IW39: listo(IW39), IH08: listo(IH08) })
    const de = (p: string) => filas.find((f) => f.pregunta === p)!
    expect(de('¿Cuántas fallas detuvieron un equipo?').respuesta).toEqual({ texto: '2 de 4 avisos llevan «Parada».', cifra: '50 %' })
    expect(de('¿Qué paradas siguen sin resolver?').respuesta?.cifra).toBe('2')
    expect(de('¿Qué máquina tiene más correctivos?').respuesta?.texto).toBe('MÁQUINA INVENTADA (Norte): 3 avisos MC y 1 orden ZA30.')
    expect(de('¿Qué equipos fallan una y otra vez?').respuesta).toMatchObject({ cifra: '1', unidad: 'equipos' })
    expect(de('¿Se hace la preventiva programada?').respuesta).toEqual({
      texto: '1 de 2 preventivas vencidas tienen notificación; 1 se cerró sin ejecutar.', cifra: '50,0 %',
    })
    expect(de('¿Se registra cuánto dura una parada?').respuesta?.texto).toBe('Solo 1 de 2 avisos con parada traen duración: las horas de parada no son confiables.')
    expect(de('¿Qué máquina tiene más correctivos?').destino).toMatchObject({ pestana: 'global', foco: 'correctivos' })
    expect(de('¿Cuánto vale la bodega?').estado).toBe('falta')
  })

  it('porcentaje con base cero', () => {
    expect([porcentaje(1, 0), porcentaje(1, 3), porcentaje(1, 3, 1)]).toEqual(['—', '33 %', '33,3 %'])
  })
})

describe('PreguntasVista', () => {
  it('toda la fila lleva al detalle', () => {
    const onIr = vi.fn()
    render(<PreguntasVista filas={preguntasQueResponde({ ...SIN_NADA, IW29: listo(IW29) })} onIr={onIr} />)
    expect(screen.getByText('23 preguntas')).toBeTruthy()
    expect(screen.getAllByText('Falta cargar IW39').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText('2 de 4 avisos llevan «Parada».'))
    expect(onIr).toHaveBeenCalledWith({ pestana: 'IW29', etiqueta: 'IW29 Avisos' })
  })
})
