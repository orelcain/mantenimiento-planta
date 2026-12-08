/** La tarjeta de nivel 1 de Eviscerado y sus piezas, comunes a `TarjetasEviscerado` y `TarjetasVivas`. */
import { useMemo, type ReactNode } from 'react'
import { Layers } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MIN_MS, type SerieBaader } from './tarjetasEvDatos'
import type { EntradaTarjetasEv } from './tarjetasEvEntrada'

/** La marca «tiene más dentro» (06-12, Orel): ícono de capas, la misma en tarjetas, filas y tablas. */
export const Capas = () => <span className="inline-grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-muted text-primary align-middle transition-transform duration-200 group-hover:scale-125" aria-hidden><Layers className="h-3.5 w-3.5" /></span>

/**
 * Una tarjeta de nivel 1 (opción B, Orel 07-12): la cifra con su veredicto, un dibujo al lado y una fila de datos con rótulo.
 * Lo relevante se lee sin abrirla; toda la tarjeta sigue siendo un botón que abre su detalle (niveles 2 a 5).
 */
export type Tono = 'bien' | 'mal' | 'atento' | 'neutro'
const TONO: Record<Tono, string | undefined> = { bien: 'var(--v2-bien)', mal: 'var(--v2-mal-texto)', atento: 'var(--v2-atento-texto)', neutro: undefined }
export interface Hecho { k: string; /** Rótulo para el celular (2 columnas de ~66 px). */ kCorto?: string; v: ReactNode; nota?: string }

export function Rica({ titulo, icono, n, u, flote, veredicto, tono = 'neutro', dibujo, ancho = false, hechos, onAbrir }: { titulo: string; icono: ReactNode; n: string; u: string; flote?: ReactNode; veredicto?: ReactNode; tono?: Tono; dibujo?: ReactNode; /** El dibujo bajo la cifra, a todo el ancho (cifras vivas). */ ancho?: boolean; hechos: Array<Hecho | null>; onAbrir: () => void }) {
  const lista = hechos.filter((h): h is Hecho => h != null)
  return (
    <button type="button" onClick={onAbrir} aria-label={`${titulo}: ${n} ${u}. Ver detalle, niveles 2 a 5`} className={cn('rica v2-tarjeta group flex min-w-0 flex-col rounded-card p-3 text-left transition-[transform,opacity] duration-200 hover:-translate-y-0.5 active:opacity-70 lg:p-4', ancho && 'rica-viva')}>
      <span className="flex items-center justify-between gap-2 text-[13px] text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5"><span className="shrink-0 text-primary">{icono}</span><span className="leading-tight">{titulo}</span></span>
        <Capas />
      </span>
      <span className={cn('rica-cuerpo mt-1 block min-w-0', !ancho && 'xl:grid xl:grid-cols-[auto_minmax(0,1fr)] xl:items-center xl:gap-x-4')}>
        <span className="block min-w-0">
          <span className="block text-[24px] font-semibold leading-tight tabular-nums lg:text-[30px]">
            {flote ? <span className="inline-flex">{n}{flote}</span> : n} <small className="block text-[12px] font-normal leading-4 text-muted-foreground lg:inline lg:text-[13px]">{u}</small>
          </span>
          {veredicto != null && <span className={cn('rica-veredicto block text-[12px] font-semibold leading-[17px] tabular-nums lg:text-[13px] lg:leading-[18px]', ancho && 'min-h-[34px] lg:min-h-[36px] min-[1600px]:min-h-[18px]')} style={{ color: TONO[tono], fontWeight: tono === 'neutro' ? 400 : undefined }}>{veredicto}</span>}
        </span>
        {dibujo != null && <span className={cn('rica-dibujo mt-1.5 block min-w-0', !ancho && 'xl:mt-0')}>{dibujo}</span>}
      </span>
      <span className="rica-hechos mt-2 grid flex-1 grid-cols-2 content-start gap-x-3 gap-y-1.5 border-t border-border pt-2 min-[1600px]:grid-cols-4">
        {lista.map((h) => (
          <span key={h.k} className="block min-w-0">
            <span className="block truncate text-[11px] leading-[14px] text-muted-foreground">{h.kCorto ? <><span className="sm:hidden">{h.kCorto}</span><span className="hidden sm:inline">{h.k}</span></> : h.k}</span>
            <span className="block whitespace-nowrap text-[15px] font-semibold leading-5 tabular-nums">{h.v}{h.nota ? <small className="ml-1 text-[12px] font-normal text-muted-foreground">{h.nota}</small> : null}</span>
          </span>
        ))}
      </span>
    </button>
  )
}

/** Lo hecho, lo proyectado hasta el cierre y la meta: la tendencia del turno en una línea. */
export function MiniTendencia({ e, serie, proyeccion, color, alto = 'h-10' }: { e: EntradaTarjetasEv; serie: SerieBaader | null; proyeccion: number | null; color: string; alto?: string }) {
  const puntos = useMemo(() => {
    const out: Array<[number, number]> = []
    if (!serie) return out
    const n = Math.max(0, ...serie.maquinas.map((m) => m.cycles.length))
    const t0 = Date.parse(serie.desde)
    let v = 0
    for (let i = 0; i < n; i++) {
      v += serie.maquinas.reduce((s, m) => s + (m.cycles[i] ?? 0), 0)
      if (i % 5 === 4 || i === n - 1) out.push([t0 + (i + 1) * MIN_MS, v])
    }
    return out
  }, [serie])
  const ult = puntos[puntos.length - 1]
  if (!ult || !(e.finMs > e.iniMs)) return null
  const fin = Math.max(e.finMs, ult[0])
  const max = Math.max(e.meta ?? 0, proyeccion ?? 0, ult[1], 1) * 1.08
  const x = (ms: number) => 2 + ((ms - e.iniMs) / (fin - e.iniMs)) * 145
  const y = (v: number) => 45 - (v / max) * 42
  const trazo = { fill: 'none', vectorEffect: 'non-scaling-stroke' as const, strokeLinecap: 'round' as const }
  return (
    <svg viewBox="0 0 150 48" preserveAspectRatio="none" className={cn('block w-full', alto)} aria-hidden>
      {e.meta ? <line x1={2} x2={148} y1={y(e.meta)} y2={y(e.meta)} stroke="currentColor" strokeOpacity={0.6} strokeDasharray="4 4" {...trazo} /> : null}
      <polyline points={[[e.iniMs, 0] as [number, number], ...puntos].map(([ms, v]) => `${x(ms)},${y(v)}`).join(' ')} stroke="var(--v2-acento)" strokeWidth={2} {...trazo} />
      {proyeccion != null && (
        <>
          <line x1={x(ult[0])} y1={y(ult[1])} x2={x(fin)} y2={y(proyeccion)} stroke={color} strokeWidth={2} strokeDasharray="1 4" {...trazo} />
          <line x1={x(fin)} y1={y(proyeccion)} x2={x(fin)} y2={y(proyeccion)} stroke={color} strokeWidth={6} {...trazo} />
        </>
      )}
    </svg>
  )
}
