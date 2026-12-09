/**
 * Orden por encabezado y búsqueda, una sola vez para todas las tablas (la lógica, en `ordenTabla.ts`).
 * - `ThOrdenable`: `<th aria-sort>` con un `<button>` nativo (Enter/Espacio) y el chevron de Lucide.
 *   El hueco del chevron se reserva siempre: la columna no salta al ordenar.
 * - `CampoBusqueda`: el buscador de las listas (lupa, borrar, 44 px).
 */
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { SentidoOrden } from './ordenTabla'

export interface ThOrdenableProps {
  children: ReactNode
  sentido: SentidoOrden | null
  onOrdenar: () => void
  alinear?: 'left' | 'right'
  className?: string
}

/** Encabezado que ordena. El `<th>` lleva el relleno de la tabla; el botón, la altura táctil. */
export function ThOrdenable({ children, sentido, onOrdenar, alinear = 'left', className }: ThOrdenableProps) {
  const Icono = sentido === 'asc' ? ChevronUp : ChevronDown
  const derecha = alinear === 'right'
  return (
    <th
      scope="col"
      aria-sort={sentido === 'asc' ? 'ascending' : sentido === 'desc' ? 'descending' : 'none'}
      className={cn(derecha ? 'text-right' : 'text-left', className)}
    >
      <button
        type="button"
        onClick={onOrdenar}
        className={cn(
          'group inline-flex min-h-[44px] items-center gap-1 rounded-ctl font-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
          derecha && 'flex-row-reverse',
          sentido ? 'text-foreground' : 'hover:text-foreground',
        )}
      >
        <span>{children}</span>
        <Icono
          aria-hidden="true"
          className={cn(
            'h-3.5 w-3.5 shrink-0 transition-opacity',
            sentido ? 'opacity-100' : 'opacity-0 group-hover:opacity-50 group-focus-visible:opacity-50',
          )}
        />
      </button>
    </th>
  )
}

export interface CampoBusquedaProps {
  value: string
  onChange: (texto: string) => void
  /** Texto del lector de pantalla: qué se busca. */
  etiqueta: string
  placeholder?: string
  className?: string
}

export function CampoBusqueda({ value, onChange, etiqueta, placeholder = 'Buscar por código o descripción', className }: CampoBusquedaProps) {
  return (
    <label className={cn('flex min-h-[44px] min-w-0 items-center gap-2 rounded-ctl bg-muted-foreground/10 px-3', className)}>
      <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={etiqueta}
        className="min-w-0 flex-1 bg-transparent text-subhead text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          aria-label="Borrar búsqueda"
          onClick={() => onChange('')}
          className="-mr-3 grid h-[44px] w-[44px] shrink-0 place-items-center text-muted-foreground"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
    </label>
  )
}
