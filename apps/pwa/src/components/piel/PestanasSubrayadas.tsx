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
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { clasePestanaSubrayada } from './clasePestanaSubrayada'

export interface PestanaSubrayada<T extends string> {
  value: T
  label: ReactNode
  /** Código antes del rótulo (p. ej. «MB52»), en mono 13 y color terciario. */
  codigo?: string
  /** Cuenta después del rótulo (p. ej. 345), en mono 13. */
  cuenta?: ReactNode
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
}

export function PestanasSubrayadas<T extends string>({ value, onChange, grupos, ariaLabel, derecha, className }: PestanasSubrayadasProps<T>) {
  const fila = useRef<HTMLDivElement>(null)
  const botones = useRef<(HTMLButtonElement | null)[]>([])
  const todas = grupos.flat()
  const elegida = Math.max(0, todas.findIndex((p) => p.value === value))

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
    <div className={cn('flex min-w-0 items-stretch', className)}>
      {/* Solo las pestañas se desplazan: lo de la derecha (p. ej. «Archivos ›») queda siempre a la vista. */}
      <div ref={fila} className="min-w-0 flex-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div role="tablist" aria-label={ariaLabel} className="flex w-max items-stretch gap-6 min-[1700px]:gap-7">
          {grupos.map((grupo, g) => (
            <div key={g} className="flex items-stretch gap-[18px] min-[1700px]:gap-[22px]">
              {g > 0 && <span aria-hidden="true" className="my-2.5 w-px shrink-0 self-stretch bg-border" />}
              {grupo.map((p) => {
                i += 1
                const idx = i
                const on = idx === elegida
                return (
                  <button
                    key={p.value}
                    ref={(el) => { botones.current[idx] = el }}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    tabIndex={on ? 0 : -1}
                    onClick={() => onChange(p.value)}
                    onKeyDown={(e) => alTeclear(e, idx)}
                    className={clasePestanaSubrayada(on)}
                  >
                    {/* El espacio va dentro del texto: así el nombre accesible es «MB52 Stock», no «MB52Stock». */}
                    {p.codigo && <span className="whitespace-pre font-mono text-footnote font-normal text-foreground/40">{`${p.codigo} `}</span>}
                    {p.label}
                    {p.cuenta != null && <span className="whitespace-pre font-mono text-footnote tabular-nums">{` ${p.cuenta}`}</span>}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      {derecha && <div className="hidden shrink-0 items-center border-b border-border pl-6 lg:flex">{derecha}</div>}
    </div>
  )
}
