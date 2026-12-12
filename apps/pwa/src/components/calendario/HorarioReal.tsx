import { useEffect, useMemo, useRef, useState } from 'react'
import { Activity, Check, ChevronLeft, ChevronRight, CloudOff } from 'lucide-react'
import { ListGroup, SegmentedControl, Skeleton } from '@/components/piel'
import { cn } from '@/lib/utils'
import { logger } from '@/lib/logger'
import {
  DIAS_CORTOS,
  OCUPANTES,
  SLOTS_POR_DIA,
  agruparTramos,
  slotsAHorasDecimal,
  type MaquinaRueda,
  type Ocupante,
} from '@/services/ruedaVentanas'
import {
  HIGIENE_MIN_POR_DEFECTO,
  LINEA_LABEL,
  ahoraDePlanta,
  aplicarOcupacion,
  dateKeyUTC,
  lineaDeMaquina,
  lunesDe,
  ocupacionSemana,
  rotuloSemana,
  sumarDias,
  tramosPlantilla,
  type TramoProduccion,
} from '@/services/horarioReal'
import { cargarSemanaShoplogix, type SemanaShoplogix } from '@/services/horarioReal.service'
import { CampoEntero } from './CampoEntero'

/**
 * Trae el horario de la máquina desde lo que de verdad pasó.
 *
 * La rueda quedó con la base de ejemplo porque cargar seis máquinas a mano no lo
 * hizo nadie. Acá la ocupación de una semana sale de Shoplogix (proceso hasta la
 * última pieza de cada turno, colaciones como higiene en colación, higiene desde
 * la última pieza) o del horario de planta como referencia. Se mira antes de
 * aplicarla y reemplaza SOLO la capa de ocupación: lo planificado para
 * Mantención queda donde estaba.
 */

type Fuente = 'shoplogix' | 'plantilla'

const BG_OCUPANTE: Record<Ocupante, string> = {
  P: 'bg-cat-1-tint',
  H: 'bg-cat-7-tint',
  X: 'bg-cat-7-tint',
  C: 'bg-cat-3-tint',
  '0': 'bg-muted-foreground',
}
const OPACIDAD_OCUPANTE: Record<Ocupante, number> = { P: 0.5, H: 0.62, X: 0.62, C: 0.45, '0': 0.14 }

const SIN_COLACIONES: TramoProduccion[] = []

function ocupanteDe(v: string): Ocupante {
  return (OCUPANTES as string[]).includes(v) ? (v as Ocupante) : '0'
}

function contar(areas: string, c: string): number {
  let n = 0
  for (const x of areas) if (x === c) n++
  return n
}

function FilaPrevia({ etiqueta, areas }: { etiqueta: string; areas: string }) {
  const grupos = useMemo(() => agruparTramos(areas), [areas])
  return (
    <div className="flex items-center gap-2">
      <span className="w-9 shrink-0 text-caption text-muted-foreground">{etiqueta}</span>
      <div className="relative flex h-5 min-w-0 flex-1 overflow-hidden rounded-[4px] bg-muted/30">
        {grupos.map((g) => {
          const oc = ocupanteDe(g.valor)
          return (
            <div
              key={g.inicio}
              className={BG_OCUPANTE[oc]}
              style={{ width: `${(g.largo * 100) / SLOTS_POR_DIA}%`, opacity: OPACIDAD_OCUPANTE[oc] }}
            />
          )
        })}
      </div>
      <span className="w-14 shrink-0 text-right font-mono text-caption tabular-nums text-muted-foreground">
        {slotsAHorasDecimal(contar(areas, '0'))} h
      </span>
    </div>
  )
}

export interface HorarioRealProps {
  maquina: MaquinaRueda
  onAplicar: (m: MaquinaRueda) => void
}

export function HorarioReal({ maquina, onAplicar }: HorarioRealProps) {
  const linea = lineaDeMaquina(maquina.id)
  const [fuente, setFuente] = useState<Fuente>(linea ? 'shoplogix' : 'plantilla')
  // Por defecto la semana PASADA: la actual está a medias y saldría con días vacíos.
  const [lunes, setLunes] = useState<Date>(() => sumarDias(lunesDe(ahoraDePlanta()), -7))
  const [higieneMin, setHigieneMin] = useState(HIGIENE_MIN_POR_DEFECTO)
  const [real, setReal] = useState<SemanaShoplogix | null>(null)
  const [estado, setEstado] = useState<'inactivo' | 'cargando' | 'listo' | 'error'>('inactivo')
  const [hecho, setHecho] = useState<string | null>(null)

  // Lo leído vale para UNA máquina y UNA semana: al cambiar cualquiera, se olvida.
  const clave = `${maquina.id}|${lunes.getTime()}`
  const claveRef = useRef(clave)
  claveRef.current = clave

  useEffect(() => {
    setFuente(lineaDeMaquina(maquina.id) ? 'shoplogix' : 'plantilla')
    setHecho(null)
  }, [maquina.id])

  useEffect(() => {
    setReal(null)
    setEstado('inactivo')
  }, [clave])

  // A pedido y no al abrir: son ≈12 turnos con los estados de cada máquina, y no
  // hay por qué pagar esas lecturas cada vez que alguien mira la pestaña.
  const leer = () => {
    const pedida = clave
    setEstado('cargando')
    cargarSemanaShoplogix(maquina.id, lunes)
      .then((r) => {
        if (pedida !== claveRef.current) return
        if (!r) {
          setEstado('error')
          return
        }
        setReal(r)
        setEstado('listo')
      })
      .catch((e) => {
        logger.error('Horario real: no se pudo leer Shoplogix', e instanceof Error ? e : new Error(String(e)))
        if (pedida === claveRef.current) setEstado('error')
      })
  }

  const tramos = useMemo(
    () => (fuente === 'plantilla' ? tramosPlantilla(lunes) : real?.tramos ?? null),
    [fuente, lunes, real],
  )
  const colaciones = fuente === 'shoplogix' && real ? real.colaciones : SIN_COLACIONES
  const areas = useMemo(
    () => (tramos ? ocupacionSemana(tramos, lunes, higieneMin, colaciones) : null),
    [tramos, lunes, higieneMin, colaciones],
  )
  const sinDatos = fuente === 'shoplogix' && estado === 'listo' && (real?.tramos.length ?? 0) === 0
  const listo = fuente === 'plantilla' || estado === 'listo'
  const puedeAplicar = !!areas && !sinDatos && listo
  const semanaFutura = dateKeyUTC(lunes) > dateKeyUTC(lunesDe(ahoraDePlanta()))

  const aplicar = () => {
    if (!areas) return
    onAplicar(aplicarOcupacion(maquina, areas))
    setHecho(
      fuente === 'shoplogix'
        ? `Horario de ${maquina.nombre} tomado de Shoplogix, semana ${rotuloSemana(lunes)}`
        : `Horario de planta aplicado a ${maquina.nombre}`,
    )
    setTimeout(() => setHecho(null), 5000)
  }

  const campo = 'h-11 w-20 rounded-ctl border border-border bg-background px-2.5 text-body text-foreground tabular-nums'
  const flecha =
    'flex h-11 w-11 items-center justify-center rounded-full bg-muted/50 text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
  const accionSecundaria =
    'flex min-h-[44px] items-center gap-1.5 rounded-full bg-muted/50 px-3.5 text-body font-medium text-foreground'
  const accion =
    'flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary px-3.5 text-body font-medium text-primary-foreground disabled:opacity-40'

  return (
    <ListGroup
      title="Horario real"
      footer="Higiene entra cuando la línea para: en colación y desde la última pieza del turno. Reemplaza la ocupación de los 7 días; lo planificado para Mantención no se toca y se puede deshacer."
    >
      <div className="flex flex-col gap-4 p-4">
        {hecho && (
          <p role="status" className="flex items-center gap-1.5 rounded-ctl bg-cat-2-tint/15 px-3 py-2 text-footnote text-cat-2-ink">
            <Check className="h-3.5 w-3.5 shrink-0" />
            {hecho}
          </p>
        )}

        <SegmentedControl<Fuente>
          value={fuente}
          onChange={setFuente}
          ariaLabel="De dónde sale el horario"
          segments={[
            { value: 'shoplogix', label: 'Lo que pasó (Shoplogix)' },
            { value: 'plantilla', label: 'Horario de planta' },
          ]}
        />

        {fuente === 'shoplogix' && !linea && (
          <p className="text-footnote text-muted-foreground">
            {maquina.nombre} no está enlazada a una línea de Shoplogix. Usa el horario de planta o cópialo de otra máquina.
          </p>
        )}
        {fuente === 'shoplogix' && linea && (
          <p className="flex items-center gap-1.5 text-footnote text-muted-foreground">
            <Activity className="h-3.5 w-3.5 shrink-0" />
            Proceso hasta la última pieza de cada turno ({LINEA_LABEL[linea]}); las colaciones quedan como higiene en colación.
          </p>
        )}
        {fuente === 'plantilla' && (
          <p className="text-footnote text-muted-foreground">
            Eviscerado y filete: lunes 00:00–07:15, día 09:15–17:15 y noches 21:15–05:15 hasta el sábado. Sin horas extra ni colaciones.
          </p>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex items-center gap-1.5">
            <button aria-label="Semana anterior" onClick={() => setLunes((l) => sumarDias(l, -7))} className={flecha}>
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-[8.5rem] text-center font-mono text-footnote tabular-nums text-foreground">
              {rotuloSemana(lunes)}
            </span>
            <button aria-label="Semana siguiente" onClick={() => setLunes((l) => sumarDias(l, 7))} className={flecha}>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <label className="flex flex-col gap-1 text-caption text-muted-foreground">
            Higiene tras la última pieza (min)
            <CampoEntero
              value={higieneMin}
              min={0}
              step={15}
              onChange={(v) => setHigieneMin(Math.min(480, v))}
              aria-label="Minutos de higiene tras la última pieza"
              className={campo}
            />
          </label>
        </div>

        {fuente === 'shoplogix' && linea && estado !== 'cargando' && (
          <button onClick={leer} className={cn(accionSecundaria, 'self-start')}>
            {estado === 'listo' ? 'Volver a leer' : 'Leer Shoplogix'}
          </button>
        )}

        {fuente === 'shoplogix' && estado === 'cargando' && (
          <div role="status" aria-label="Leyendo Shoplogix" className="flex flex-col gap-1.5">
            {DIAS_CORTOS.map((d) => (
              <Skeleton key={d} className="h-5" />
            ))}
          </div>
        )}
        {fuente === 'shoplogix' && estado === 'error' && (
          <p className="flex items-center gap-1.5 text-footnote text-destructive">
            <CloudOff className="h-3.5 w-3.5 shrink-0" />
            No se pudo leer Shoplogix. Revisa la conexión o los permisos.
          </p>
        )}
        {sinDatos && (
          <p className="text-footnote text-muted-foreground">
            {semanaFutura
              ? 'Esa semana todavía no pasa. Para semanas futuras usa el horario de planta.'
              : `Shoplogix no tiene producción de esta máquina esa semana (${real?.turnos ?? 0} turnos leídos).`}
          </p>
        )}
        {fuente === 'shoplogix' && estado === 'listo' && real && real.tramos.length > 0 && (
          <p className="text-footnote text-muted-foreground">
            {real.conUltimaPieza} de {real.turnos} turnos con la última pieza de la máquina
            {real.colaciones.length > 0 ? `, ${real.colaciones.length} colaciones` : ''}.
            {real.conUltimaPieza < real.turnos ? ' El resto, con la ventana de la línea.' : ''}
          </p>
        )}

        {areas && !sinDatos && listo && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-caption text-muted-foreground">
              <span>Vista previa</span>
              <span>Libre por día</span>
            </div>
            {areas.map((a, i) => (
              <FilaPrevia key={i} etiqueta={DIAS_CORTOS[i] ?? ''} areas={a} />
            ))}
          </div>
        )}

        <button onClick={aplicar} disabled={!puedeAplicar} className={cn(accion, 'self-start')}>
          Aplicar a {maquina.nombre}
        </button>
      </div>
    </ListGroup>
  )
}
