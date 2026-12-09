import { cn } from '@/lib/utils'

/** Clase de una pestaña (también la usan las anclas de una ficha, que son enlaces y no pestañas). */
export function clasePestanaSubrayada(activa: boolean, conRaya = true): string {
  return cn(
    'relative flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-subhead transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 motion-reduce:transition-none',
    activa
      ? cn('font-semibold', conRaya ? 'text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary' : 'text-primary')
      : 'text-muted-foreground hover:text-foreground',
  )
}
