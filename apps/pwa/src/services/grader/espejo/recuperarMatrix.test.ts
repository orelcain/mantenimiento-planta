import { describe, it, expect } from 'vitest'
import {
  UMBRAL_RANGO_HORAS,
  avisosMatrix,
  botonEnEspera,
  estadoRecuperar,
  fraseRecuperacion,
  leeRecuperacion,
  lectorConRecuperar,
  minutosAutoValidos,
} from './recuperarMatrix'
import { fraseMatrix, type EstadoLector } from './espejoEstado'

const P = Date.parse('2026-12-05T09:31:00.000Z')
const ISO = new Date(P).toISOString()
const AHORA = P + 2 * 60_000

const base = (matrix: string | undefined, pedidoEnMs: number | null = P, version = 'e1.12', ahoraMs = AHORA) =>
  estadoRecuperar({ pedidoEnMs, pedidoNombre: 'Orel', ahoraMs, matrix, version })

describe('leeRecuperacion', () => {
  it('lee el pedido manual y el automático', () => {
    expect(leeRecuperacion(`recup ${ISO} paso=4/6 en-curso 06:31`)).toEqual({ pedido: ISO, auto: false, paso: 4, resultado: 'en-curso', hora: '06:31' })
    expect(leeRecuperacion('recup auto paso=0/6 espera-uso 18:05')).toEqual({ pedido: null, auto: true, paso: 0, resultado: 'espera-uso', hora: '18:05' })
    expect(leeRecuperacion(`recup ${ISO} paso=3/6 detenido:informes-no-despliega 06:33`)?.resultado).toBe('detenido:informes-no-despliega')
  })
  it('lo que no es una recuperación o no calza el formato da null (los textos de e1.7 no se tocan)', () => {
    for (const t of [undefined, null, '', 'abierto-por-lector 2026-11-22 07:01 esperando', 'no-abre sin-ruta', 'recup', 'recup ayer paso=1/6 x 10:00', `recup ${ISO} paso=7/6 x 10:00`]) {
      expect(leeRecuperacion(t as string | undefined)).toBeNull()
    }
  })
})

describe('lectorConRecuperar y minutos', () => {
  it('desde e1.12', () => {
    expect(lectorConRecuperar('e1.12')).toBe(true)
    expect(lectorConRecuperar('e1.13')).toBe(true)
    expect(lectorConRecuperar('e2.0')).toBe(true)
    expect(lectorConRecuperar('e1.11')).toBe(false)
    expect(lectorConRecuperar('e1.9')).toBe(false)
    expect(lectorConRecuperar(undefined)).toBe(false)
  })
  it('minutos de 10 a 120, enteros', () => {
    expect([9, 10, 15, 120, 121, 12.5, NaN].map(minutosAutoValidos)).toEqual([false, true, true, true, false, false, false])
  })
})

describe('estadoRecuperar', () => {
  it('e1.21: sin respuesta, el botón se libera a los 10 min; en curso, a los 20', () => {
    const espera = (m: string, min: number) => { const t = P + min * 60_000; return botonEnEspera(base(m, P, 'e1.21', t), P, t) }
    expect([espera('', 9), espera('', 11)]).toEqual([true, false])
    expect(base('', P, 'e1.21', P + 11 * 60_000).detalle).toMatch(/pedirla de nuevo/)
    const curso = `recup ${ISO} paso=3/6 en-curso 06:33`
    expect([espera(curso, 15), espera(curso, 21)]).toEqual([true, false])
    expect(espera(`recup ${ISO} paso=3/6 detenido:informes-no-despliega 06:33`, 3)).toBe(false)
    expect([espera('recup auto paso=0/6 espera-uso 06:40', 11), espera('recup auto paso=2/6 en-curso 06:40', 11)]).toEqual([false, true])
  })
  it('e1.21: si «Recuperar solo» tapó la respuesta, a los 10 min se muestra lo que hizo', () => {
    const m = 'recup auto paso=0/6 tope-diario 06:36'
    expect(base(m, P, 'e1.21', P + 8 * 60_000).modo).toBe('pedida')
    const e = base(m, P, 'e1.21', P + 11 * 60_000)
    expect(e.modo).toBe('no-se-puede')
    expect(e.detalle).toMatch(/cada 3 h/)
  })
  it('sin pedido ni recuperación automática no hay estado', () => {
    expect(base(undefined, null).modo).toBe('ninguno')
    expect(base('abierto-por-lector 2026-12-05 06:00 esperando', null).modo).toBe('ninguno')
  })
  it('pedida: aún sin texto del lector, con la hora tope del próximo envío', () => {
    const e = base('')
    expect(e.modo).toBe('pedida')
    expect(e.titulo).toMatch(/^Pedida a las \d{2}:\d{2} por Orel$/)
    expect(e.detalle).toMatch(/hasta las \d{2}:\d{2}/)
  })
  it('pedida hace más de 5 min y sin respuesta: avisa que el lector no la tomó', () => {
    expect(base('', P, 'e1.12', P + 7 * 60_000).detalle).toMatch(/todavía no la tomó/)
  })
  it('un resultado de OTRO pedido no se confunde con este', () => {
    const otro = new Date(P - 3_600_000).toISOString()
    expect(base(`recup ${otro} paso=6/6 recuperado 05:31`).modo).toBe('pedida')
  })
  it('el ISO se compara letra por letra', () => {
    expect(base(`recup ${ISO.replace('.000Z', '.001Z')} paso=6/6 recuperado 06:31`).modo).toBe('pedida')
  })
  it('en curso, con el peldaño y la lista de pasos', () => {
    const e = base(`recup ${ISO} paso=4/6 en-curso 06:31`)
    expect(e.modo).toBe('en-curso')
    expect(e.paso).toBe(4)
    expect(e.titulo).toBe('Paso 4 de 6 · cambiando al informe fusionado')
    expect(e.detalle).toContain('4 Informe fusionado')
  })
  it('recuperado y recuperado-periodo-a-mano (no es falla)', () => {
    const a = base(`recup ${ISO} paso=6/6 recuperado 06:34`)
    expect([a.modo, a.tono, a.titulo]).toEqual(['recuperado', 'ok', 'Matrix quedó en el informe fusionado a las 06:34'])
    const b = base(`recup ${ISO} paso=6/6 recuperado-periodo-a-mano 06:34`)
    expect(b.modo).toBe('recuperado')
    expect(b.detalle).toMatch(/a mano/)
  })
  it('se detuvo, con el peldaño, la causa y qué hacer', () => {
    const e = base(`recup ${ISO} paso=3/6 detenido:informes-no-despliega 06:33`)
    expect([e.modo, e.tono]).toEqual(['detenido', 'critical'])
    expect(e.titulo).toBe('Se detuvo en el paso 3: «Informes» no se desplegó')
    expect(e.detalle).toMatch(/Matrix quedó como estaba/)
    expect(base(`recup ${ISO} paso=2/6 detenido:no-responde 06:33`).detalle).toMatch(/cerrarlo y abrirlo/)
    expect(base(`recup ${ISO} paso=4/6 detenido:algo-nuevo 06:33`).titulo).toBe('Se detuvo en el paso 4: algo-nuevo')
    // e1.12.1: el diagnóstico tras «|» no cambia el motivo y se muestra aparte.
    const tv = base(`recup ${ISO} paso=4/6 detenido:tabla-vacia|it=23/23,pr=1,hab=22,min=1,act=1,enc=+0,f=0,c=0,g=1,l=1,r=060028,v=1 09:18`)
    expect(tv.titulo).toContain('vacía y sin columnas')
    expect(base(`recup ${ISO} paso=6/6 recuperado-periodo-amplio 09:18`).detalle).toContain('Última semana')
    const d = base(`recup ${ISO} paso=4/6 detenido:no-cargo-fusionado|it=3/9,pr=3,hab=5,min=1,act=1,enc=Especie|Lote|Fecha+30 09:18`)
    expect(d.titulo).toBe('Se detuvo en el paso 4: el informe fusionado no cargó')
    expect(d.detalle).toContain('Diagnóstico: it=3/9,pr=3,hab=5,min=1,act=1,enc=Especie')
    // e1.13.1: el fusionado elegido por nombre y la tabla sin columnas (planta sin producción).
    const v = base(`recup ${ISO} paso=4/6 detenido:fusionado-sin-columnas|it=21/23,pr=1,hab=22,min=1,act=1,enc=+0,nom=21/23,fg=1,vis=21:puerta_0_+_pie 00:41`)
    expect(v.titulo).toBe('Se detuvo en el paso 4: eligió el informe fusionado, pero la tabla quedó sin columnas')
    expect(v.detalle).toContain('al empezar a producir el lector lee solo')
    expect(v.detalle).toContain('Diagnóstico: it=21/23,pr=1,hab=22,min=1,act=1,enc=+0,nom=21/23,fg=1,vis=21:puerta_0_+_pie')
  })
  it('e1.16: reinicio de Matrix (en curso, recuperado y detenido) y el informe que sigue vacío', () => {
    const auto = (r: string, paso = 6) => base(`recup auto paso=${paso}/6 ${r} 01:42`, null, 'e1.16')
    expect([auto('reiniciando', 2).modo, auto('reiniciando', 2).titulo]).toEqual(['en-curso', 'Cerrando y abriendo Matrix'])
    for (const [r, frase] of [['', 'Últimas 24 horas'], ['-periodo-amplio', 'Última semana'], ['-periodo-a-mano', 'a mano']] as const) {
      const e = auto(`recuperado-reinicio${r}`)
      expect([e.modo, e.auto]).toEqual(['recuperado', true])
      expect(e.detalle).toMatch(/^Cerró y abrió Matrix\. /)
      expect(e.detalle).toContain(frase)
    }
    const d = auto('detenido:reinicio-no-cargo-fusionado|it=3/9,enc=+0', 4)
    expect(d.titulo).toBe('Se detuvo en el paso 4: el informe fusionado no cargó')
    expect(d.detalle).toMatch(/^Cerró y abrió Matrix, pero no bastó\..*Diagnóstico: it=3\/9/)
    expect(auto('detenido:sin-filas').titulo).toContain('sigue vacío aunque las Baader producen')
    expect(auto('detenido:no-cerro', 2).titulo).toContain('no se dejó cerrar')
    expect(auto('detenido:sin-registro', 2).detalle).toContain('Matrix quedó como estaba')
  })
  it('e1.18: lista de informes distinta (también tras reiniciar) y Baader paradas', () => {
    const auto = (x: string, paso: number) => base(`recup auto paso=${paso}/6 ${x} 08:22`, null, 'e1.18')
    const d = auto('detenido:lista-distinta|hay=13,hab=13,buena=23', 4)
    expect(d.titulo).toBe('Se detuvo en el paso 4: la lista de «Informes» es distinta a la de siempre y no probó a ciegas')
    expect(d.detalle).toContain('STATICGRADER1 [3943]')
    expect(auto('detenido:otro-equipo|eq=YAL_[3942],r=no-cambia', 3).titulo).toBe('Se detuvo en el paso 3: Matrix está en otro equipo y no se dejó cambiar a la Grader')
    expect(d.detalle).toContain('Diagnóstico: hay=13,hab=13,buena=23.')
    expect(auto('detenido:reinicio-lista-distinta|hay=13,hab=13,buena=23', 4).detalle).toMatch(/^Cerró y abrió Matrix, pero no bastó\./)
    const e = auto('espera-baader', 0)
    expect([e.modo, e.titulo, e.auto]).toEqual(['espera', 'Las Baader están detenidas', true])
  })
  it('en espera: PC en uso o sesión bloqueada (el pedido sigue vigente y se reintenta)', () => {
    expect(base(`recup ${ISO} paso=0/6 espera-uso 06:33`).modo).toBe('espera')
    expect(base(`recup ${ISO} paso=0/6 bloqueada 06:33`).modo).toBe('espera')
  })
  it('no se puede: licencia y topes', () => {
    for (const r of ['licencia', 'tope-cierres', 'tope-diario']) {
      const e = base(`recup ${ISO} paso=0/6 ${r} 06:33`)
      expect([e.modo, e.tono]).toEqual(['no-se-puede', 'warning'])
    }
  })
  it('lector anterior a e1.12: no se puede, y dice qué publicar', () => {
    const e = base('', P, 'e1.11')
    expect(e.modo).toBe('no-se-puede')
    expect(e.detalle).toContain('e1.12')
  })
  it('pasada 1 hora el pedido deja de mandar', () => {
    expect(base(`recup ${ISO} paso=6/6 recuperado 06:34`, P, 'e1.12', P + 61 * 60_000).modo).toBe('ninguno')
  })
  it('«Recuperar solo»: sin pedido vigente se muestra lo que hizo, rotulado como automático', () => {
    const e = base('recup auto paso=6/6 recuperado 18:05', null)
    expect([e.modo, e.auto]).toEqual(['recuperado', true])
    const d = base('recup auto paso=0/6 tope-diario 18:05', P - 7_200_000)
    expect([d.modo, d.auto]).toEqual(['no-se-puede', true])
  })
})

describe('fraseMatrix con «recup …» (la fila Matrix de la ficha no se rompe)', () => {
  it('traduce en vez de mostrar el texto crudo', () => {
    const f = fraseMatrix(`recup ${ISO} paso=4/6 en-curso 06:31`)!
    expect(f.texto).toContain('recuperación pedida')
    expect(f.texto).toContain('Paso 4 de 6')
    expect(f.aviso).toBeNull()
    const d = fraseMatrix(`recup ${ISO} paso=3/6 detenido:informes-no-despliega 06:33`)!
    expect(d.aviso).toMatch(/Se detuvo en el paso 3/)
    expect(fraseMatrix('recup auto paso=6/6 recuperado 18:05')!.texto).toContain('recuperación automática')
  })
  it('los textos de e1.7 siguen igual', () => {
    expect(fraseMatrix('abierto-por-lector 2026-11-22 07:01 esperando')!.texto).toBe('lo abrió el lector (2026-11-22 07:01)')
    expect(fraseMatrix('no-abre tope-diario 6')!.aviso).toMatch(/6 veces en 24 h/)
    expect(fraseRecuperacion('no-abre sin-ruta')).toBeNull()
  })
})

const lector = (e: Partial<EstadoLector['estado']>, leidoEn: string | null = '2026-12-05 06:15:00'): EstadoLector => ({
  equipo: 'CH-MANT-P07', linea: 'chonchi', ultimoLatidoMs: P, leidoEn, informe: 'pieza',
  estado: { filasTabla: 19856, ultima: '2026-12-05 05:39:17', rango: ['2026-12-04 21:00:00', '2026-12-13 00:00:00'], ...e },
})

describe('avisosMatrix', () => {
  const AHORA_LOCAL = new Date(2026, 11, 5, 6, 15, 0)
  it('sin filas nuevas ≥30 min con la tabla bien leída (nunca dispara acción: solo informa)', () => {
    const a = avisosMatrix(lector({}), AHORA_LOCAL)
    expect(a.map((x) => x.clave)).toEqual(['sin-filas'])
    expect(a[0]!.texto).toMatch(/hace 35 min/)
    expect(a[0]!.texto).toMatch(/colación/)
  })
  it('menos de 30 min o con error en la tabla: no avisa', () => {
    expect(avisosMatrix(lector({ ultima: '2026-12-05 05:50:00' }), AHORA_LOCAL)).toEqual([])
    expect(avisosMatrix(lector({ error: 'sin-tabla' }), AHORA_LOCAL)).toEqual([])
    expect(avisosMatrix(lector({ filasTabla: 0 }), AHORA_LOCAL)).toEqual([])
  })
  it(`rango que vence en menos de ${UMBRAL_RANGO_HORAS} h o ya venció`, () => {
    expect(avisosMatrix(lector({ ultima: '2026-12-05 06:10:00', rango: ['2026-12-05 00:00:00', '2026-12-05 11:00:00'] }), AHORA_LOCAL).map((x) => x.clave)).toEqual(['rango'])
    expect(avisosMatrix(lector({ ultima: '2026-12-05 06:10:00', rango: ['2026-12-05 00:00:00', '2026-12-05 12:30:00'] }), AHORA_LOCAL)).toEqual([])
    expect(avisosMatrix(lector({ ultima: '2026-12-05 06:10:00', rango: ['2026-12-01 00:00:00', '2026-12-05 00:00:00'] }), AHORA_LOCAL)[0]!.texto).toMatch(/ya terminó/)
  })
  it('pantalla de licencia a la vista', () => {
    expect(avisosMatrix(lector({ error: 'licencia-en-pantalla' }), AHORA_LOCAL).map((x) => x.clave)).toEqual(['licencia'])
  })
  it('sin lector no hay avisos', () => {
    expect(avisosMatrix(null, AHORA_LOCAL)).toEqual([])
  })
})
