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
 */
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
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
}

export function PestanasSubrayadas<T extends string>({ value, onChange, grupos, ariaLabel, derecha, className, variante = 'linea', rotulos }: PestanasSubrayadasProps<T>) {
  const fila = useRef<HTMLDivElement>(null)
  const botones = useRef<(HTMLButtonElement | null)[]>([])
  const todas = grupos.flat()
  const elegida = Math.max(0, todas.findIndex((p) => p.value === value))
  const barra = variante === 'barra'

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
  }, [elegida, grupos])

  // Centra la elegida si la fila desborda (celular); en PC no se mueve nada.
  useEffect(() => {
    const cont = fila.current
    const btn = botones.current[elegida]
    if (!cont || !btn || cont.scrollWidth <= cont.clientWidth) return
    const izquierda = btn.offsetLeft - (cont.clientWidth - btn.offsetWidth) / 2
    if (typeof cont.scrollTo === 'function') cont.scrollTo({ left: Math.max(0, izquierda), behavior: 'smooth' })
    else cont.scrollLeft = Math.max(0, izquierda)
  }, [elegida])

  const alTeclear = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const n = todas.length
    const destino =
      e.key === 'ArrowRight' ? (i + 1) % n
      : e.key === 'ArrowLeft' ? (i - 1 + n) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1
      : null
    if (destino == null) return
    e.preventDefault()
    const p = todas[destino]
    if (!p) return
    onChange(p.value)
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
                  {grupo.map((p, k) => {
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
