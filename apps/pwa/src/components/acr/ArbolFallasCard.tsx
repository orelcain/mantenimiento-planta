/**
 * «Árbol de fallas», etapa 1 (por equipo): cada evento tope (análisis cerrados) con sus causas en
 * compuerta O, la barrera de cada rama y los candidatos de la Bitácora sin análisis.
 * Solo lectura. Lee los ACR (caché de 15 min) y los eventos de la Bitácora de 365 días.
 */
import { useEffect, useMemo, useState } from 'react'
import { listarAcrsConCache, listarEventosRecientes } from '@/services/acr/acrFirestore'
import type { Acr } from '@/services/acr/acr.types'
import type { EventoBitacora } from '@/services/bitacora/bitacora.types'
import { ETIQUETA_FUERZA, ETIQUETA_NIVEL } from '@/services/acr/acr.types'
import {
  armarArboles,
  resumenBarreras,
  type ArbolFamilia,
  type CandidatoArbol,
  type EstadoBarrera,
  type EventoArbol,
  type RamaArbol,
} from '@/services/acr/arbolFallas'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'

interface DatosArbol {
  acrs: Acr[]
  eventos: EventoArbol[]
}

const ETIQUETA_BARRERA: Record<EstadoBarrera, string> = {
  sin: 'Sin barrera',
  pendiente: 'Barrera pendiente',
  con: 'Con barrera',
}

/** Colores semánticos de texto (los mismos de la Pill: crítico, advertencia, ok). */
const CLASE_BARRERA: Record<EstadoBarrera, string> = {
  sin: 'text-ink-crit',
  pendiente: 'text-ink-warn',
  con: 'text-ink-ok',
}

/** Los documentos de la Bitácora vienen sin tipar: se completan los campos que el árbol lee. */
function normalizarEvento(e: EventoBitacora): EventoArbol {
  return {
    id: e.id,
    tipo: e.tipo ?? '',
    equipo: e.equipo ?? '',
    descripcion: e.descripcion ?? '',
    fechaTurno: e.fechaTurno ?? '',
    minutosParada: typeof e.minutosParada === 'number' ? e.minutosParada : null,
  }
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** `2026-09-24` → `24-09-2026`. */
function fecha(iso: string): string {
  const [anio, mes, dia] = iso.split('-')
  return dia && mes && anio ? `${dia}-${mes}-${anio}` : iso
}

function textoAccion(rama: RamaArbol): string {
  const a = rama.accion
  if (!a) return 'Sin acción asociada a esta causa.'
  return `Acción ${ETIQUETA_FUERZA[a.fuerza].toLowerCase()}, ${a.estado === 'hecha' ? 'hecha' : 'pendiente'}: ${a.texto}`
}

function Rama({ rama }: { rama: RamaArbol }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t border-border pt-3">
      <p className="text-body font-semibold text-foreground">{rama.texto}</p>
      <p className="text-footnote tabular-nums text-muted-foreground">
        {`Causa ${ETIQUETA_NIVEL[rama.nivel].toLowerCase()} · último caso ${fecha(rama.ultimoCaso)} · ${rama.casos} análisis`}
      </p>
      <p className="text-footnote text-muted-foreground">{textoAccion(rama)}</p>
      <p className={cn('text-footnote font-semibold', CLASE_BARRERA[rama.barrera])}>{ETIQUETA_BARRERA[rama.barrera]}</p>
    </div>
  )
}

function Candidato({ candidato }: { candidato: CandidatoArbol }) {
  const partes = [
    candidato.lineas.join(', '),
    plural(candidato.eventos, 'evento', 'eventos'),
    candidato.minutos > 0 ? `${candidato.minutos} min` : 'sin detención',
    `último ${fecha(candidato.ultimo)}`,
  ].filter((p) => p !== '')
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t border-border pt-3">
      <p className="text-body text-foreground">{candidato.titulo}</p>
      <p className="text-footnote tabular-nums text-muted-foreground">{partes.join(' · ')}</p>
      {/* Con un solo evento el título ya es la descripción: no se repite. */}
      {candidato.eventos > 1 && <p className="text-footnote text-muted-foreground">{candidato.detalle}</p>}
    </div>
  )
}

function Familia({ familia }: { familia: ArbolFamilia }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h3 className="text-subhead font-semibold text-muted-foreground">{familia.nombre}</h3>
      {familia.topes.map((tope) => {
        const partesMeta = [
          `${plural(tope.eventos, 'evento', 'eventos')}${tope.lineas.length ? ` (${tope.lineas.join(', ')})` : ''}`,
          tope.minutos > 0 ? `${tope.minutos} min` : 'sin detención',
          `${tope.acrIds.length} análisis`,
        ]
        return (
          <div key={tope.clave} className="flex min-w-0 flex-col gap-2">
            <span className="text-footnote text-muted-foreground">Evento tope</span>
            <p className="text-body font-semibold text-foreground">{tope.titulo}</p>
            <p className="text-footnote tabular-nums text-muted-foreground">{partesMeta.join(' · ')}</p>
            <p className="text-footnote text-muted-foreground">Compuerta O: basta una de las causas</p>
            {tope.ramas.map((rama, i) => (
              <Rama key={`${rama.causaId}:${i}`} rama={rama} />
            ))}
          </div>
        )
      })}
      {familia.candidatos.length > 0 && (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-footnote font-semibold text-muted-foreground">Candidatos de la Bitácora, sin análisis</p>
          {familia.candidatos.map((c) => (
            <Candidato key={c.clave} candidato={c} />
          ))}
        </div>
      )}
    </div>
  )
}

/** La vista sin carga de datos: la usa la tarjeta y la vitrina `/dev/acr`. */
export function ArbolFallasVista({ arboles, className }: { arboles: readonly ArbolFamilia[]; className?: string }) {
  const { ramas, conBarrera } = resumenBarreras(arboles)
  return (
    <section className={cn('flex flex-col gap-5 rounded-card bg-card p-4', className)}>
      <h2 className="text-headline font-semibold">Árbol de fallas</h2>

      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-title2 font-semibold tabular-nums text-foreground">{`${conBarrera} de ${ramas} ramas con barrera`}</p>
        <p className="text-footnote text-muted-foreground">Barrera: acción fuerte, hecha y con verificación eficaz.</p>
      </div>

      {arboles.map((familia) => (
        <Familia key={familia.base} familia={familia} />
      ))}
    </section>
  )
}

export function ArbolFallasCard({ className }: { className?: string }) {
  const [datos, setDatos] = useState<DatosArbol | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vivo = true
    Promise.all([listarAcrsConCache(), listarEventosRecientes(365)])
      .then(([acrs, eventos]) => {
        if (vivo) setDatos({ acrs, eventos: eventos.map(normalizarEvento) })
      })
      .catch((e: unknown) => {
        logger.error('No se pudo armar el árbol de fallas', e instanceof Error ? e : undefined)
        if (vivo) setError(true)
      })
    return () => {
      vivo = false
    }
  }, [])

  const arboles = useMemo(() => (datos ? armarArboles(datos.acrs, datos.eventos) : null), [datos])

  const superficie = cn('flex flex-col gap-5 rounded-card bg-card p-4', className)

  if (error) {
    return (
      <section className={superficie}>
        <h2 className="text-headline font-semibold">Árbol de fallas</h2>
        <p className="text-footnote text-muted-foreground">No se pudo armar el árbol de fallas.</p>
      </section>
    )
  }

  if (!arboles) {
    return (
      <section className={superficie}>
        <h2 className="text-headline font-semibold">Árbol de fallas</h2>
        <p className="text-footnote text-muted-foreground">Cargando…</p>
      </section>
    )
  }

  if (arboles.length === 0) {
    return (
      <section className={superficie}>
        <h2 className="text-headline font-semibold">Árbol de fallas</h2>
        <p className="text-footnote text-muted-foreground">
          Aún no hay análisis cerrados ni fallas en la Bitácora para armar el árbol.
        </p>
      </section>
    )
  }

  return <ArbolFallasVista arboles={arboles} className={className} />
}
