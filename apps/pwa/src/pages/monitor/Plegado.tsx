/**
 * Bloque plegado de la pestaña Grader: lo que se mira después, no lo que se actúa. Todo sigue en la página (no se
 * elimina nada): `<details>` nativo, con la fila de 44 px y el chevron que gira solo con `transform`.
 */
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'

export function Plegado({ titulo, sub, children, abierto = false, className }: { titulo: string; sub?: string; children: React.ReactNode; abierto?: boolean; className?: string }) {
  return (
    <details open={abierto} className={cn('group v2-tarjeta min-w-0 rounded-card', className)} data-testid="plegado">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-[15px] font-medium leading-tight text-foreground">{titulo}</span>
          {sub && <span className="mt-0.5 block text-[13px] leading-[18px] text-muted-foreground">{sub}</span>}
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90" aria-hidden />
      </summary>
      <div className="space-y-3 px-1 pb-1 lg:px-2">{children}</div>
    </details>
  )
}
