/**
 * Lo que se despliega bajo una máquina en el hub de Aprendizaje (04-12-2026):
 * los primeros títulos de una sección (manual, procedimientos, flujos,
 * diagnóstico) o sus simuladores y talleres. Lo usan la tabla de PC y las
 * filas del celular, para que ambos muestren lo mismo.
 *
 * Los títulos se piden al desplegar (no al cargar el hub) y quedan en memoria.
 */
import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import type { LearningSection } from '@/data/learningMachines'
import {
  listManualSections, listProcedures, listFlows, listDiagnosis,
} from '@/services/learningContent'
import { cn } from '@/lib/utils'
import { SECCIONES_HUB, type HerramientaMaquina, type TipoContenido } from './contenidoMaquinaDatos'

const MAX_TITULOS = 4
const cache = new Map<string, string[]>()

async function cargarTitulos(slug: string, tipo: LearningSection): Promise<string[]> {
  const clave = `${slug}:${tipo}`
  const guardado = cache.get(clave)
  if (guardado) return guardado
  let titulos: string[]
  if (tipo === 'manual') titulos = (await listManualSections(slug)).map(s => s.title)
  else if (tipo === 'procedures') titulos = (await listProcedures(slug)).map(p => p.title)
  else if (tipo === 'flows') titulos = (await listFlows(slug)).map(f => f.title)
  else titulos = (await listDiagnosis(slug)).map(d => d.title || d.symptom)
  cache.set(clave, titulos)
  return titulos
}

const fila = 'flex min-h-[44px] w-full items-center gap-3 border-b border-foreground/10 py-1.5 text-left last:border-b-0 hover:bg-foreground/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
const tile = 'flex size-7 shrink-0 items-center justify-center rounded-[8px] bg-muted text-brand-ink'

interface Props {
  slug: string
  tipo: TipoContenido
  /** Cantidad que mostraba la cifra; se usa para el «Ver los N». */
  total: number
  herramientas: HerramientaMaquina[]
  onAbrirSeccion: (s: LearningSection) => void
}

export function ContenidoMaquina({ slug, tipo, total, herramientas, onAbrirSeccion }: Props) {
  const [titulos, setTitulos] = useState<string[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (tipo === 'herramientas') return
    let vivo = true
    setTitulos(null); setError(false)
    cargarTitulos(slug, tipo)
      .then(t => { if (vivo) setTitulos(t) })
      .catch(() => { if (vivo) setError(true) })
    return () => { vivo = false }
  }, [slug, tipo])

  if (tipo === 'herramientas') {
    return (
      <div className="flex flex-col">
        {herramientas.map(h => {
          const Icon = h.icon
          return (
            <button key={h.id} type="button" onClick={h.onAbrir} className={fila}>
              <span className={tile}><Icon className="size-4" /></span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] text-foreground">
                  {h.titulo}{h.enDesarrollo && <span className="text-muted-foreground"> · en desarrollo</span>}
                </span>
                <span className="truncate text-[13px] text-muted-foreground">{h.detalle}</span>
              </span>
              <span className="shrink-0 text-[12px] text-muted-foreground">{h.tipo}</span>
            </button>
          )
        })}
      </div>
    )
  }

  const seccion = SECCIONES_HUB.find(s => s.key === tipo)!
  const Icon = seccion.icon
  if (error) {
    return <p className="py-3 text-[13px] text-muted-foreground">No se pudo cargar la lista. Ábrela en la ficha.</p>
  }
  if (!titulos) {
    return (
      <div className="flex flex-col gap-2 py-2" aria-busy="true">
        {Array.from({ length: Math.min(total, MAX_TITULOS) || 1 }, (_, i) => (
          <div key={i} className="h-8 animate-pulse rounded-ctl bg-muted" />
        ))}
      </div>
    )
  }
  const visibles = titulos.slice(0, MAX_TITULOS)
  const n = Math.max(total, titulos.length)
  return (
    <div className="flex flex-col">
      {visibles.map((t, i) => (
        <button key={`${i}-${t}`} type="button" onClick={() => onAbrirSeccion(tipo)} className={fila}>
          <span className={tile}><Icon className="size-4" /></span>
          <span className="min-w-0 flex-1 truncate text-[15px] text-foreground">{t}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={() => onAbrirSeccion(tipo)}
        className={cn('inline-flex min-h-[40px] items-center gap-1 self-start text-[13px] text-brand-ink hover:underline')}
      >
        {n > visibles.length ? `Ver los ${n} en la ficha` : 'Abrir en la ficha'}
        <ChevronRight className="size-3.5" />
      </button>
    </div>
  )
}
