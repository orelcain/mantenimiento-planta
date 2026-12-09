/**
 * PestanasSubrayadas — fila de pestañas de texto con raya de 2 px bajo la elegida (barra de navegación
 * de una página ancha de PC, estilo Fiori/Mac). No reemplaza a `SegmentedControl`: este es para elegir
 * entre DOS a CUATRO vistas hermanas; las pestañas subrayadas son para una sección con muchas pantallas
 * (p. ej. /admin/sap: Resumen, Máquinas… | MB52, MB51…), donde la cápsula no cabe en una fila.
 *
 * - Grupos separados por un filete vertical; cada pestaña puede llevar un código (mono 13, terciario)
 *   antes del rótulo y una cuenta (mono 13) después.
 * - Texto 15; la elegida en semibold con la raya en el acento; filete inferior `border-border`.
 * - En celular la fila hace scroll horizontal y la elegida se centra al cambiar.
 * - Teclado (WAI-ARIA «Tabs», activación automática): un tope de Tab, ←/→ con vuelta, Inicio/Fin.
 * - Targets de 44 px literales (la raíz de la app no es 16 px).
 * - Un grupo puede ir plegado en UN botón desplegable (`desplegables`): muestra la opción elegida (con la
 *   raya) o el rótulo del grupo, y abre un menú anclado con cada opción y su `detalle` a la derecha.
 *   Menú WAI-ARIA «Menu button»: ↓/Intro/Espacio abren, ↑↓ recorren, Intro elige, Esc cierra.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { clasePestanaSubrayada } from './clasePestanaSubrayada'

export interface PestanaSubrayada<T extends string> {
  value: T
  label: ReactNode
  /** Código antes del rótulo (p. ej. «MB52»), en mono 13 y color terciario. */
  codigo?: string
  /** Cuenta después del rótulo (p. ej. 345), en mono 13. */
  cuenta?: ReactNode
  /** Ícono Lucide antes del rótulo (solo en la variante «barra»). */
  icono?: LucideIcon
  /** Texto a la derecha de la opción en el menú de un grupo desplegable (p. ej. «08-12 · al día»). */
  detalle?: ReactNode
}

export interface PestanasSubrayadasProps<T extends string> {
  value: T
  onChange: (value: T) => void
  /** Uno o más grupos; entre grupos va un filete vertical. */
  grupos: readonly (readonly PestanaSubrayada<T>[])[]
  ariaLabel: string
  /** Contenido a la derecha de la fila (p. ej. un enlace «Archivos ›»); no es pestaña. */
  derecha?: ReactNode
  className?: string
  /**
   * «linea» (por defecto): texto sobre un filete, para pestañas dentro de una superficie.
   * «barra»: barra de navegación de la página (superficie propia, íconos, rótulo por grupo y separadores).
   */
  variante?: 'linea' | 'barra'
  /** Rótulo de cada grupo (variante «barra»), p. ej. «Análisis», «Reportes SAP». */
  rotulos?: readonly string[]
  /** Por grupo: `true` lo pliega en un botón desplegable (el rótulo del grupo es su texto si no hay elegida). */
  desplegables?: readonly boolean[]
}

/** Lugar de la fila: una pestaña o el botón desplegable de un grupo. */
type Puesto<T extends string> = { tipo: 'tab'; p: PestanaSubrayada<T> } | { tipo: 'menu'; g: number }

/** Ancho del menú (px), tope para no salirse de la pantalla del celular. */
const ANCHO_MENU = 340

export function PestanasSubrayadas<T extends string>({ value, onChange, grupos, ariaLabel, derecha, className, variante = 'linea', rotulos, desplegables }: PestanasSubrayadasProps<T>) {
  const fila = useRef<HTMLDivElement>(null)
  const botones = useRef<(HTMLButtonElement | null)[]>([])
  const barra = variante === 'barra'
  const puestos: Puesto<T>[] = grupos.flatMap((grupo, g): Puesto<T>[] =>
    desplegables?.[g] ? [{ tipo: 'menu', g }] : grupo.map((p) => ({ tipo: 'tab', p })),
  )
  const elegida = Math.max(
    0,
    puestos.findIndex((pu) => (pu.tipo === 'tab' ? pu.p.value === value : (grupos[pu.g] ?? []).some((p) => p.value === value))),
  )

  // Raya de la elegida: un solo elemento que se desliza (transform) de una pestaña a otra.
  const [raya, setRaya] = useState<{ x: number; w: number; animar: boolean } | null>(null)
  useLayoutEffect(() => {
    const medir = (animar: boolean) => {
      const btn = botones.current[elegida]
      if (!btn) return
      setRaya({ x: btn.offsetLeft, w: btn.offsetWidth, animar })
    }
    setRaya((r) => {
      const btn = botones.current[elegida]
      return btn ? { x: btn.offsetLeft, w: btn.offsetWidth, animar: r != null } : r
    })
    if (typeof ResizeObserver === 'undefined' || !fila.current) return
    const ro = new ResizeObserver(() => medir(false))
    ro.observe(fila.current)
    return () => ro.disconnect()
    // `value` cuenta: dentro de un desplegable cambia el ancho del botón sin cambiar de puesto.
  }, [elegida, grupos, value])

  // Centra la elegida si la fila desborda (celular); en PC no se mueve nada.
  useEffect(() => {
    const cont = fila.current
    const btn = botones.current[elegida]
    if (!cont || !btn || cont.scrollWidth <= cont.clientWidth) return
    const izquierda = btn.offsetLeft - (cont.clientWidth - btn.offsetWidth) / 2
    if (typeof cont.scrollTo === 'function') cont.scrollTo({ left: Math.max(0, izquierda), behavior: 'smooth' })
    else cont.scrollLeft = Math.max(0, izquierda)
  }, [elegida])

  /** ←/→/Inicio/Fin entre puestos. Una pestaña se activa al llegar; el desplegable solo recibe el foco. */
  const alTeclear = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const n = puestos.length
    const destino =
      e.key === 'ArrowRight' ? (i + 1) % n
      : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : null
    if (destino == null) return
    e.preventDefault()
    const pu = puestos[destino]
    if (!pu) return
    if (pu.tipo === 'tab') onChange(pu.p.value)
    botones.current[destino]?.focus()
  }

  let i = -1
  return (
    <div className={cn('flex min-w-0 items-stretch', barra ? 'rounded-card bg-card px-3 shadow-sm lg:px-4' : '', className)}>
      {/* Solo las pestañas se desplazan: lo de la derecha (p. ej. «Archivos ›») queda siempre a la vista. */}
      <div ref={fila} className={cn('min-w-0 flex-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', !barra && 'border-b border-border')}>
        <div role="tablist" aria-label={ariaLabel} className={cn('relative flex w-max items-stretch', barra ? 'gap-0' : 'gap-6 min-[1700px]:gap-7')}>
          {grupos.map((grupo, g) => (
            <div key={g} className={cn('flex items-stretch', barra ? 'gap-0' : 'gap-[18px] min-[1700px]:gap-[22px]')}>
              {g > 0 && <span aria-hidden="true" className={cn('w-px shrink-0 self-stretch bg-border', barra ? 'mx-3 my-3 min-[1700px]:mx-4' : 'my-2.5')} />}
              <div className="flex flex-col justify-end">
                {barra && rotulos?.[g] && (
                  <span className="hidden whitespace-nowrap px-2.5 pt-2 text-caption text-muted-foreground lg:block">{rotulos[g]}</span>
                )}
                <div className={cn('flex items-stretch', barra ? 'gap-0' : 'gap-[18px] min-[1700px]:gap-[22px]')}>
                  {desplegables?.[g]
                    ? (() => {
                        i += 1
                        const idx = i
                        return (
                          <GrupoDesplegable
                            opciones={grupo}
                            value={value}
                            onChange={onChange}
                            rotulo={rotulos?.[g] ?? 'Más'}
                            on={idx === elegida}
                            barra={barra}
                            enfocable={idx === elegida}
                            botonRef={(el) => { botones.current[idx] = el }}
                            onTeclaFila={(e) => alTeclear(e, idx)}
                          />
                        )
                      })()
                    : grupo.map((p, k) => {
                    i += 1
                    const idx = i
                    const on = idx === elegida
                    const Icono = p.icono
                    // Separador entre pestañas: se apaga junto a la elegida para que ella respire.
                    const sepApagado = idx === elegida || idx - 1 === elegida
                    return (
                      <div key={p.value} className="flex items-stretch">
                        {barra && k > 0 && (
                          <span
                            aria-hidden="true"
                            className={cn(
                              'my-auto h-4 w-px shrink-0 bg-border transition-opacity duration-300 motion-reduce:transition-none',
                              sepApagado ? 'opacity-0' : 'opacity-100',
                            )}
                          />
                        )}
                        <button
                          ref={(el) => { botones.current[idx] = el }}
                          type="button"
                          role="tab"
                          aria-selected={on}
                          tabIndex={on ? 0 : -1}
                          onClick={() => onChange(p.value)}
                          onKeyDown={(e) => alTeclear(e, idx)}
                          className={cn(clasePestanaSubrayada(on, !barra), barra && 'gap-1.5 px-2.5 min-[1700px]:px-3')}
                        >
                          {barra && Icono && (
                            <Icono aria-hidden="true" className={cn('hidden h-4 w-4 shrink-0 transition-transform duration-300 motion-reduce:transition-none min-[1600px]:block', on ? 'scale-110' : 'scale-100 opacity-70')} />
                          )}
                          {/* El espacio va dentro del texto: así el nombre accesible es «MB52 Stock», no «MB52Stock». */}
                          {p.codigo && <span className="whitespace-pre font-mono text-footnote font-normal text-foreground/40">{`${p.codigo} `}</span>}
                          {p.label}
                          {p.cuenta != null && <span className="whitespace-pre font-mono text-footnote tabular-nums">{` ${p.cuenta}`}</span>}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ))}
          {barra && raya && (
            <span
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute bottom-0 left-0 h-[3px] w-[100px] origin-left rounded-t-full bg-primary',
                raya.animar && 'transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none',
              )}
              style={{ transform: `translateX(${raya.x}px) scaleX(${raya.w / 100})` }}
            />
          )}
        </div>
      </div>
      {derecha && <div className={cn('hidden shrink-0 items-center pl-6 lg:flex', !barra && 'border-b border-border')}>{derecha}</div>}
    </div>
  )
}

interface GrupoDesplegableProps<T extends string> {
  opciones: readonly PestanaSubrayada<T>[]
  value: T
  onChange: (value: T) => void
  /** Texto del botón cuando ninguna opción del grupo está elegida. */
  rotulo: string
  /** La vista activa es de este grupo: el botón muestra la opción, en acento, con la raya. */
  on: boolean
  barra: boolean
  enfocable: boolean
  botonRef: (el: HTMLButtonElement | null) => void
  /** ←/→ de la fila (el botón también es un puesto de la fila). */
  onTeclaFila: (e: KeyboardEvent<HTMLButtonElement>) => void
}

/** Botón «Reportes SAP ⌄» / «MB52 Stock ⌄» con su menú anclado (portal: el scroll de la fila no lo recorta). */
function GrupoDesplegable<T extends string>({ opciones, value, onChange, rotulo, on, barra, enfocable, botonRef, onTeclaFila }: GrupoDesplegableProps<T>) {
  const id = useId()
  const boton = useRef<HTMLButtonElement | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number; ancho: number } | null>(null)
  const actual = opciones.find((o) => o.value === value)
  const Icono = actual?.icono

  const ubicar = useCallback(() => {
    const b = boton.current
    if (!b) return
    const r = b.getBoundingClientRect()
    const vw = window.innerWidth
    const ancho = Math.min(ANCHO_MENU, vw - 16)
    setPos({ top: r.bottom + 6, left: Math.max(8, Math.min(r.left, vw - ancho - 8)), ancho })
  }, [])

  const cerrar = useCallback((devolverFoco: boolean) => {
    setAbierto(false)
    if (devolverFoco) boton.current?.focus()
  }, [])

  const abrir = (foco: 'elegida' | 'primera' | 'ultima' = 'elegida') => {
    ubicar()
    setAbierto(true)
    const n = opciones.length
    const k = foco === 'primera' ? 0 : foco === 'ultima' ? n - 1 : Math.max(0, opciones.findIndex((o) => o.value === value))
    // Tras pintar el portal.
    requestAnimationFrame(() => items.current[k]?.focus())
  }

  // Clic fuera, scroll o cambio de tamaño: cerrar o reubicar.
  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node
      if (menu.current?.contains(t) || boton.current?.contains(t)) return
      cerrar(false)
    }
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('resize', ubicar)
    window.addEventListener('scroll', ubicar, true)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('resize', ubicar)
      window.removeEventListener('scroll', ubicar, true)
    }
  }, [abierto, cerrar, ubicar])

  const alTeclearBoton = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      abrir('elegida')
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      abrir('ultima')
    } else if (e.key === 'Escape' && abierto) {
      e.preventDefault()
      cerrar(true)
    } else onTeclaFila(e)
  }

  const elegir = (v: T) => {
    onChange(v)
    cerrar(true)
  }

  const alTeclearMenu = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = opciones.length
    const actualFoco = items.current.findIndex((el) => el === document.activeElement)
    const destino =
      e.key === 'ArrowDown' ? (actualFoco + 1) % n
      : e.key === 'ArrowUp' ? (actualFoco - 1 + n) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : null
    if (destino != null) {
      e.preventDefault()
      items.current[destino]?.focus()
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      cerrar(true)
    } else if (e.key === 'Tab') cerrar(false)
  }

  return (
    <>
      <button
        ref={(el) => {
          boton.current = el
          botonRef(el)
        }}
        type="button"
        role="tab"
        aria-selected={on}
        aria-haspopup="menu"
        aria-expanded={abierto}
        aria-controls={abierto ? id : undefined}
        tabIndex={enfocable ? 0 : -1}
        onClick={() => (abierto ? cerrar(false) : abrir())}
        onKeyDown={alTeclearBoton}
        className={cn(clasePestanaSubrayada(on, !barra), barra && 'gap-1.5 px-2.5 min-[1700px]:px-3')}
      >
        {barra && Icono && on && (
          <Icono aria-hidden="true" className="hidden h-4 w-4 shrink-0 scale-110 min-[1600px]:block" />
        )}
        {actual ? (
          <>
            {actual.codigo && <span className={cn('whitespace-pre font-mono text-footnote font-normal', on ? 'text-primary/70' : 'text-foreground/40')}>{`${actual.codigo} `}</span>}
            {actual.label}
          </>
        ) : (
          rotulo
        )}
        <ChevronDown
          aria-hidden="true"
          className={cn('h-4 w-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none', abierto && 'rotate-180')}
        />
      </button>
      {abierto && pos &&
        createPortal(
          <div
            ref={menu}
            id={id}
            role="menu"
            aria-label={rotulo}
            onKeyDown={alTeclearMenu}
            className="piel-fade-in fixed z-50 rounded-card bg-popover p-1.5 text-popover-foreground shadow-[0_12px_40px_rgba(0,0,0,0.28)] ring-1 ring-border"
            style={{ top: pos.top, left: pos.left, width: pos.ancho }}
          >
            {opciones.map((o, k) => {
              const marcada = o.value === value
              return (
                <button
                  key={o.value}
                  ref={(el) => { items.current[k] = el }}
                  type="button"
                  role="menuitemradio"
                  aria-checked={marcada}
                  tabIndex={-1}
                  onClick={() => elegir(o.value)}
                  className={cn(
                    'grid min-h-[44px] w-full grid-cols-[auto_1fr_auto_16px] items-center gap-3 rounded-ctl px-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 motion-reduce:transition-none',
                    marcada ? 'bg-accent' : 'hover:bg-accent/60 focus-visible:bg-accent/60',
                  )}
                >
                  <span className="whitespace-pre font-mono text-footnote text-foreground/40">{o.codigo ? `${o.codigo} ` : ''}</span>
                  <span className={cn('truncate text-subhead', marcada && 'font-semibold')}>{o.label}</span>
                  <span className="whitespace-nowrap text-footnote tabular-nums text-muted-foreground">{o.detalle}</span>
                  {marcada ? <Check aria-hidden="true" className="h-4 w-4 text-primary" /> : <span aria-hidden="true" />}
                </button>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
