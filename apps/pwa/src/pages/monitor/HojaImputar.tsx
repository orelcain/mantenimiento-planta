/** La hoja «Imputar» de una detención (07-12): la causa sugerida, la lista de Shoplogix y aplicarla a las otras Baader. */
import { useState } from 'react'
import { Check } from 'lucide-react'
import { Button } from '@/components/piel/Button'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import { CATEGORIA_META, type ImputacionCategoria } from '@/services/shoplogix/imputacionTaxonomy'
import { DEDUCIDA, HOJAS, alMismoTiempo, hojasCortas } from './causasParos'
import type { Paro } from './tarjetasEvDatos'
import type { Imputar } from './useImputaciones'

const Grupo = ({ t }: { t: string }) => <p className="mb-1 mt-5 text-[13px] text-muted-foreground">{t}</p>

function Opcion({ t, tipo = 'radio', on, onElegir }: { t: string; tipo?: 'radio' | 'checkbox'; on: boolean; onElegir: () => void }) {
  return (
    <button type="button" role={tipo} aria-checked={on} onClick={onElegir} className="flex min-h-[44px] w-full items-center justify-between gap-3 border-t border-border/60 py-2 text-left text-[15px]">
      {t}
      <span className={cn('grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2', on ? 'border-primary bg-primary text-primary-foreground' : 'border-border')} aria-hidden>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
    </button>
  )
}

export function HojaImputar({ p, paros, nMaquinas, onGuardar, onListo }: { p: Paro; paros: Paro[]; nMaquinas: number; onGuardar: Imputar; onListo: () => void }) {
  const sugerida = p.deducida ? DEDUCIDA[p.deducida].causa : null
  const [causa, setCausa] = useState<string | null>(p.tipo === 'imputada' ? p.causa : sugerida)
  const [todas, setTodas] = useState(p.deducida != null)
  const [verTodas, setVerTodas] = useState(false)
  const [estado, setEstado] = useState<'listo' | 'guardando' | 'error'>('listo')
  const otras = alMismoTiempo(paros, p)
  const cortas = hojasCortas(p)
  const visibles = causa && causa !== sugerida && !cortas.includes(causa) ? [causa, ...cortas] : cortas
  const opcion = (t: string) => <Opcion key={t} t={t} on={causa === t} onElegir={() => setCausa(t)} />
  const guardar = async () => {
    if (!causa) return
    setEstado('guardando')
    try {
      await onGuardar(todas ? [p, ...otras] : [p], causa)
      onListo()
    } catch (err) {
      logger.error('[monitor] no se pudo imputar', err instanceof Error ? err : new Error(String(err)))
      setEstado('error')
    }
  }
  return (
    <>
      <div role="radiogroup" aria-label="Causa de la detención">
        {sugerida && <><Grupo t="Sugerida" />{opcion(sugerida)}</>}
        {!verTodas ? (
          <>
            <Grupo t="Lista de Shoplogix" />
            {visibles.map(opcion)}
            <button type="button" onClick={() => setVerTodas(true)} className="flex min-h-[44px] w-full items-center border-t border-border/60 text-[15px] text-primary">Ver todas</button>
          </>
        ) : (
          [...(Object.keys(CATEGORIA_META) as ImputacionCategoria[]), undefined].map((c) => {
            const hojas = HOJAS.filter((h) => h.categorias[0] === c && h.label !== sugerida)
            if (hojas.length === 0) return null
            return (
              <div key={c ?? 'otras'}>
                <Grupo t={c ? CATEGORIA_META[c].label : 'Otras'} />
                {hojas.map((h) => <Opcion key={h.label} t={h.categorias.length > 1 ? `${h.label} (eléctrica o mecánica)` : h.label} on={causa === h.label} onElegir={() => setCausa(h.label)} />)}
              </div>
            )
          })
        )}
      </div>
      {otras.length > 0 && (
        <div className="mt-5">
          <Opcion tipo="checkbox" t={otras.length + 1 === nMaquinas ? `Aplicar a las ${nMaquinas} Baader` : 'Aplicar también a la otra Baader detenida'} on={todas} onElegir={() => setTodas(!todas)} />
        </div>
      )}
      {estado === 'error' && <p role="alert" className="mt-3 text-[13px] text-ink-crit">No se guardó todo. Revisa la conexión y vuelve a intentarlo.</p>}
      <Button className="mt-4 h-[50px] w-full" disabled={!causa || estado === 'guardando'} onClick={() => void guardar()}>{estado === 'guardando' ? 'Guardando…' : 'Guardar'}</Button>
      <p className="mt-2 text-[13px] text-muted-foreground">Si Shoplogix le pone otra causa, manda la de Shoplogix.</p>
    </>
  )
}
