import * as React from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Lista agrupada estilo iOS — el primitivo que más superficie cubre de la app
 * (docs §5.2). Máquinas, incidencias, repuestos, ajustes: todo es esto.
 *
 * Tres detalles que la hacen leerse "nativa" y que se pierden si se rehace a mano:
 *  1. El separador va INSETADO: arranca después del ícono, no toca el borde.
 *  2. La celda ENTERA es el área táctil (≥44px), nunca solo el chevron — en
 *     planta se usa con guantes.
 *  3. El grupo lleva su encabezado en `caption` fuera de la tarjeta, no dentro.
 */

// `Omit<'title'>`: el atributo HTML nativo solo acepta string y acá el título
// puede llevar marcado (contadores, Pill). El tooltip nativo no se usa.
export interface ListGroupProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Encabezado del grupo: subhead 15 / 600, secundario, formato oración (DESIGN.md §2, iOS 26+). */
  title?: React.ReactNode
  /** Acción a la derecha del encabezado, ej. "Ver todas". */
  action?: React.ReactNode
  /** Nota al pie del grupo, en `footnote`. */
  footer?: React.ReactNode
}

export function ListGroup({ title, action, footer, className, children, ...props }: ListGroupProps) {
  return (
    <section className={cn('flex flex-col', className)} {...props}>
      {(title || action) && (
        <header className="flex items-baseline gap-2 px-4 pb-2">
          {/* Sentence case, no MAYÚSCULAS (Constitución §10). iOS moderno hizo el
              mismo cambio en los encabezados de lista agrupada: "Notificaciones",
              no "NOTIFICACIONES". */}
          {title && (
            <h3 className="text-subhead font-semibold text-muted-foreground">
              {title}
            </h3>
          )}
          {action && <div className="ml-auto text-[0.8rem] font-medium text-primary">{action}</div>}
        </header>
      )}
      {/* Paleta Pizarra: borde de 1 px (--card-edge) y sin sombra, que con reflejo de planta no
          separa; sin Pizarra las clases [[data-paleta=pizarra]_&]: no aplican y queda igual. */}
      <div data-superficie="tarjeta" className="overflow-hidden rounded-card bg-card shadow-[0_1px_4px_rgba(0,0,0,0.05)] dark:shadow-none [[data-paleta=pizarra]_&]:border [[data-paleta=pizarra]_&]:border-card-edge [[data-paleta=pizarra]_&]:shadow-none">
        {children}
      </div>
      {footer && <p className="px-4 pt-2 text-[0.75rem] text-muted-foreground">{footer}</p>}
    </section>
  )
}

export interface ListCellProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Ícono/avatar cuadrado redondeado a la izquierda (28px). */
  leading?: React.ReactNode
  title: React.ReactNode
  subtitle?: React.ReactNode
  /** Valor a la derecha; los números salen tabulares solos. */
  value?: React.ReactNode
  valueSub?: React.ReactNode
  /** Slot libre a la derecha (Pill, Switch…). Va antes del chevron. */
  trailing?: React.ReactNode
  /** Renglón gris opcional entre título y subtítulo (p. ej. el nombre SAP bajo un nombre común). */
  detail?: React.ReactNode
  /** Muestra el chevron de navegación. Se activa solo si hay onClick. */
  chevron?: boolean
  /**
   * `child` = celda subordinada a la de arriba (p. ej. una línea dentro de
   * «Análisis de Turno»). La jerarquía se dice con un carril y peso de texto,
   * NO con una card dentro de otra ni con una línea nueva (§7 y §38).
   */
  variant?: 'default' | 'child'
  /**
   * Título, detalle y subtítulo en varias líneas, sin recortar: filas que son una pregunta con su
   * respuesta (Análisis SAP). Por defecto, el recorte de siempre.
   */
  multilinea?: boolean
  onClick?: React.MouseEventHandler<HTMLDivElement>
}

export function ListCell({
  leading,
  title,
  subtitle,
  detail,
  value,
  valueSub,
  trailing,
  chevron,
  variant = 'default',
  multilinea = false,
  onClick,
  className,
  ...props
}: ListCellProps) {
  const interactive = Boolean(onClick)
  const showChevron = chevron ?? interactive
  const esHijo = variant === 'child'
  return (
    <div
      // El separador es un ::before insetado; `first:` lo oculta en la 1ª celda.
      // `min-h-[44px]` en vez de `min-h-11`: el root global va al 87.5% (85% en
      // móvil, ver index.css), así que min-h-11 (2.75rem) rinde ~37px y no 44 —
      // el piso táctil absoluto de la Constitución §3. No "corregir" a la clase
      // de escala o la celda vuelve a quedar bajo el mínimo táctil.
      className={cn(
        'relative flex min-h-[44px] items-center gap-3 px-4 py-2.5',
        'before:absolute before:right-0 before:top-0 before:h-px before:bg-border before:content-[""]',
        leading || esHijo ? 'before:left-[3.25rem]' : 'before:left-4',
        'first:before:hidden',
        interactive &&
          'cursor-pointer transition-colors duration-150 hover:bg-accent active:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary motion-reduce:transition-none',
        className,
      )}
      onClick={onClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                ;(e.currentTarget as HTMLDivElement).click()
              }
            }
          : undefined
      }
      {...props}
    >
      {esHijo && (
        /* Carril del ancho del ícono del padre: alinea al hijo bajo su título
           y deja el punto donde el ojo ya está mirando. */
        <div className="flex w-7 shrink-0 justify-center" aria-hidden>
          <span className="size-[5px] rounded-full bg-muted-foreground/[0.45]" />
        </div>
      )}
      {leading && <div className="shrink-0">{leading}</div>}
      {/*
        En pantalla angosta el título puede ocupar DOS líneas y el valor baja a
        su propia línea. Antes competían por el mismo ancho y ambos quedaban
        cortados ("correa dañada en el…", "Pe… · telegra…"), que es justo lo que
        la §25 prohíbe: nunca recortar el texto para evitar scroll. La §40 pide
        además que en móvil la arquitectura cambie, no que solo se encoja.
      */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className={cn('text-body leading-tight', multilinea ? 'break-words' : 'line-clamp-2 sm:truncate',
          esHijo ? 'font-normal' : 'font-semibold [[data-skin=apple]_&]:font-normal')}>{title}</div>
        {detail && (
          <div className={cn('text-footnote leading-tight text-muted-foreground', multilinea ? 'mt-0.5 break-words' : 'line-clamp-1')}>{detail}</div>
        )}
        {subtitle && (
          <div className={cn('text-footnote leading-tight text-muted-foreground', multilinea ? 'mt-0.5 break-words' : 'line-clamp-1')}>{subtitle}</div>
        )}
        {(value || valueSub) && (
          <div className="mt-0.5 flex items-baseline gap-1.5 tabular-nums sm:hidden">
            {value && <span className="text-footnote font-semibold [[data-skin=apple]_&]:font-normal [[data-skin=apple]_&]:text-muted-foreground">{value}</span>}
            {valueSub && <span className="text-caption text-muted-foreground">{valueSub}</span>}
          </div>
        )}
      </div>
      {(value || valueSub) && (
        <div className="hidden shrink-0 text-right tabular-nums sm:block">
          {value && <div className="text-footnote font-semibold leading-tight [[data-skin=apple]_&]:font-normal [[data-skin=apple]_&]:text-muted-foreground">{value}</div>}
          {valueSub && <div className="text-caption leading-tight text-muted-foreground">{valueSub}</div>}
        </div>
      )}
      {trailing && <div className="shrink-0">{trailing}</div>}
      {showChevron && <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" aria-hidden />}
    </div>
  )
}

/**
 * Ícono cuadrado de celda.
 * - `status` (por defecto): la inicial del equipo sobre color de estado.
 * - `neutral`: glifo sobre relleno neutro; el color queda para el estado, no para el ícono
 *   (DESIGN.md §3). 30 px de caja y glifo de 18.
 */
export function CellIcon({
  className,
  children,
  tone = 'status',
}: {
  className?: string
  children: React.ReactNode
  tone?: 'status' | 'neutral'
}) {
  return (
    <span
      className={cn(
        'flex items-center justify-center',
        tone === 'neutral'
          ? 'size-[30px] rounded-[8px] bg-muted text-muted-foreground [&_svg]:size-[18px]'
          : 'size-7 rounded-ctl text-[0.62rem] font-bold text-white',
        className,
      )}
    >
      {children}
    </span>
  )
}
