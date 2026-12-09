import { cn } from '@/lib/utils'

/** Clase de una pestaña (también la usan las anclas de una ficha, que son enlaces y no pestañas). */
export function clasePestanaSubrayada(activa: boolean): string {
  return cn(
    'relative flex min-h-[44px] shrink-0 items-center whitespace-nowrap text-subhead focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40',
    activa
      ? 'font-semibold text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary'
      : 'text-muted-foreground hover:text-foreground',
  )
}
