import { describe, expect, it } from 'vitest'
import { frasePantalla, leerMotivoBloqueo } from './espejoEstado'

describe('leerMotivoBloqueo (e1.15)', () => {
  it('lee clase y datos; sin token o con texto raro: null', () => {
    expect(leerMotivoBloqueo('motivo=protector(scr,inact=3s,previa=600s,ev=4802)')).toEqual({ clase: 'protector', scr: true, inact: 3, previa: 600, ev: '4802' })
    expect(leerMotivoBloqueo('motivo=incierto')).toEqual({ clase: 'incierto', scr: false, inact: null, previa: null, ev: null })
    expect(leerMotivoBloqueo(undefined)).toBeNull()
    expect(leerMotivoBloqueo('motivo=otro(inact=3s)')).toBeNull()
  })
})

describe('frasePantalla (e1.15: por qué se bloqueó)', () => {
  it('protector: lo dice en el texto y explica que el pedido no lo frena; la política no se pierde', () => {
    const f = frasePantalla('pedida ultimo-bloqueo 2026-12-05 16:10 motivo=protector(inact=5s,previa=320s) protector=300s(ti)')!
    expect(f.texto).toBe('despierta (pedida a Windows) · último bloqueo 2026-12-05 16:10 (por el protector de pantalla)')
    expect(f.aviso).toMatch(/protector de pantalla con contraseña \(política de TI: 5 min sin uso\); el PC llevaba 5 min sin uso/)
    expect(f.aviso).toMatch(/no lo frena/)
  })

  it('protector visto correr', () => {
    expect(frasePantalla('pedida bloqueada-desde 2026-12-05 16:10 motivo=protector(scr,inact=2s,previa=600s) protector=300s(ti)')!.aviso).toMatch(/el lector lo vio correr/)
  })

  it('a mano: Windows + L con el uso reciente (como indicio)', () => {
    const f = frasePantalla('pedida bloqueada-desde 2026-12-05 16:10 motivo=manual(inact=12s,previa=40s) protector=300s(ti)')!
    expect(f.texto).toBe('despierta (pedida a Windows) · bloqueada desde 2026-12-05 16:10 (a mano)')
    expect(f.aviso).toBe('Parece un bloqueo a mano (Windows + L): Windows marcaba uso del PC 12 s antes y el protector no se vio. Es un indicio: en este PC Windows ya marcó uso sin nadie delante.')
  })

  it('incierto: deja el aviso de e1.7 con la política de TI', () => {
    const f = frasePantalla('pedida ultimo-bloqueo 2026-12-05 16:10 motivo=incierto(inact=30s) protector=300s(ti)')!
    expect(f.texto).toMatch(/\(motivo incierto\)$/)
    expect(f.aviso).toMatch(/política de TI \(protector de pantalla con contraseña a los 5 min\) o alguien la bloqueó a mano/)
  })

  it('sin motivo (lector anterior a e1.15): igual que antes', () => {
    expect(frasePantalla('pedida ultimo-bloqueo 2026-12-05 16:10 protector=300s(ti)')!.texto).toBe('despierta (pedida a Windows) · último bloqueo 2026-12-05 16:10')
  })
})
