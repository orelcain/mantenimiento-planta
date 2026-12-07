import { describe, it, expect, afterEach, vi } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'

vi.mock('@/services/firestoreTracked', () => ({ collection: () => null, onSnapshot: () => () => {}, doc: () => null, setDoc: async () => {}, serverTimestamp: () => 0 }))
vi.mock('@/services/firebase', () => ({ db: {}, auth: { currentUser: null } }))
vi.mock('@/services/grader/graderDatosHasta', () => ({ useSesionFirebase: () => 'con' }))

const { MatrixEnPlantaVista } = await import('../MatrixEnPlanta')

afterEach(cleanup)

const P = Date.parse('2026-12-05T09:31:00.000Z')
const ISO = new Date(P).toISOString()
const AHORA = P + 2 * 60_000
const SIN = { pedidoEnMs: null, pedidoNombre: null, cerrar: false }

function lector(matrix = '', version = 'e1.12', error = '') {
  return {
    equipo: 'CH-MANT-P07', linea: 'chonchi', ultimoLatidoMs: AHORA - 60_000, leidoEn: '2026-12-05 06:30:00', informe: 'pieza',
    estado: { version, matrix, error, filasTabla: 19856, ultima: '2026-12-05 06:29:30', rango: ['2026-12-04 21:00:00', '2026-12-13 00:00:00'] },
  }
}

function pintar(o: Partial<React.ComponentProps<typeof MatrixEnPlantaVista>> = {}) {
  const onRecuperar = vi.fn()
  const onGuardarAuto = vi.fn()
  render(
    <MatrixEnPlantaVista lector={lector()} ahoraMs={AHORA} pedido={SIN} auto={0} ocupado={false} error={null} onRecuperar={onRecuperar} onGuardarAuto={onGuardarAuto} {...o} />,
  )
  return { onRecuperar, onGuardarAuto }
}

describe('Matrix en planta (ficha del lector)', () => {
  it('muestra el informe, el rango y el texto de espera del pedido', () => {
    pintar()
    expect(screen.getByText('Matrix en planta')).toBeTruthy()
    expect(screen.getByText('Pieza pieza Grader')).toBeTruthy()
    expect(screen.getByText(/hasta 5 min/)).toBeTruthy()
    expect(screen.getByText(/Nunca escribe al grader/)).toBeTruthy()
  })

  it('«Recuperar Matrix» sin la casilla pide SIN permiso de cerrar; con la casilla, con permiso', () => {
    const { onRecuperar } = pintar()
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar Matrix' }))
    expect(onRecuperar).toHaveBeenLastCalledWith(false)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Si no responde o «Informes» no abre, cerrarlo y abrirlo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Recuperar Matrix' }))
    expect(onRecuperar).toHaveBeenLastCalledWith(true)
  })

  it('el botón se bloquea con el lector anterior a e1.12 y dice qué publicar', () => {
    pintar({ lector: lector('', 'e1.11') })
    expect((screen.getByRole('button', { name: 'Recuperar Matrix' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/publica la e1\.12/)).toBeTruthy()
  })

  it('el botón se bloquea mientras hay un pedido en espera o en curso (un pedido por minuto)', () => {
    pintar({ pedido: { pedidoEnMs: P, pedidoNombre: 'Orel', cerrar: false } })
    expect((screen.getByRole('button', { name: 'Recuperar Matrix' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByTestId('recuperar-estado').getAttribute('data-modo')).toBe('pedida')
    expect(screen.getByText(/Pedida a las/)).toBeTruthy()
  })

  it('en curso muestra el peldaño; recuperado deja el botón libre', () => {
    pintar({ pedido: { pedidoEnMs: P, pedidoNombre: 'Orel', cerrar: false }, lector: lector(`recup ${ISO} paso=4/6 en-curso 06:31`) })
    expect(screen.getByText('Paso 4 de 6 · cambiando al informe fusionado')).toBeTruthy()
    cleanup()
    pintar({ pedido: { pedidoEnMs: P, pedidoNombre: 'Orel', cerrar: false }, lector: lector(`recup ${ISO} paso=6/6 recuperado 06:34`) })
    expect(screen.getByTestId('recuperar-estado').getAttribute('data-modo')).toBe('recuperado')
    expect((screen.getByRole('button', { name: 'Recuperar Matrix' }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('se detuvo: dice en qué paso y qué hacer', () => {
    pintar({ pedido: { pedidoEnMs: P, pedidoNombre: 'Orel', cerrar: false }, lector: lector(`recup ${ISO} paso=3/6 detenido:informes-no-despliega 06:33`) })
    expect(screen.getByText('Se detuvo en el paso 3: «Informes» no se desplegó')).toBeTruthy()
    expect(screen.getByText(/Repite con la casilla de cerrarlo y abrirlo/)).toBeTruthy()
  })

  it('«Recuperar solo»: apagado por defecto; encenderlo guarda los minutos; apagarlo guarda 0', () => {
    const { onGuardarAuto } = pintar()
    expect(screen.getByText('Apagado hasta probar una vez con el botón')).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: 'Recuperar solo' }))
    expect(onGuardarAuto).toHaveBeenLastCalledWith(15)
    cleanup()
    const r = pintar({ auto: 20 })
    fireEvent.click(screen.getByRole('switch', { name: 'Recuperar solo' }))
    expect(r.onGuardarAuto).toHaveBeenLastCalledWith(0)
  })

  it('«Recuperar solo» no deja guardar minutos fuera de 10 a 120', () => {
    const { onGuardarAuto } = pintar()
    fireEvent.change(screen.getByLabelText('Minutos sin leer antes de actuar'), { target: { value: '5' } })
    expect((screen.getByRole('switch', { name: 'Recuperar solo' }) as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText(/Los minutos van de 10 a 120/)).toBeTruthy()
    expect(onGuardarAuto).not.toHaveBeenCalled()
  })

  it('avisos: licencia a la vista y sin filas nuevas (solo informan)', () => {
    pintar({ lector: { ...lector('', 'e1.12', 'licencia-en-pantalla') } })
    expect(screen.getByTestId('aviso-licencia')).toBeTruthy()
    cleanup()
    pintar({ lector: { ...lector(), estado: { ...lector().estado, ultima: '2026-12-05 05:40:00' } } })
    expect(screen.getByTestId('aviso-sin-filas').textContent).toMatch(/Sin filas nuevas hace 50 min/)
  })

  it('sin lector: no se puede pedir', () => {
    pintar({ lector: null })
    expect(screen.getByText('Sin lector')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Recuperar Matrix' }) as HTMLButtonElement).disabled).toBe(true)
  })
})
