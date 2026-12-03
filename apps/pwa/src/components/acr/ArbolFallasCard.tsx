/**
 * «Árbol de fallas», etapa 1 (por equipo): cada evento tope (análisis cerrados) con sus causas en
 * compuerta O, la barrera de cada rama y los candidatos de la Bitácora sin análisis.
 * Solo lectura. Lee los ACR (caché de 15 min) y los eventos de la Bitácora de 365 días.
 */
import { useEffect, useMemo, useState } from 'react'
import { listarAcrsConCache, listarEventosRecientes } from '@/services/acr/acrFirestore'
import type { Acr } from '@/services/acr/acr.types'
import type { EventoBitacora } from '@/services/bitacora/bitacora.types'
import { ETIQUETA_FUERZA, ETIQUETA_NIVEL, ETIQUETA_RESULTADO } from '@/services/acr/acr.types'
import { Button, SegmentedControl } from '@/components/piel'
import { EJEMPLO_COMPLETO, PASOS_EJEMPLO } from '@/services/acr/arbolFallasEjemplo'
import { ArbolAnidado, type VistaArbol } from './ArbolAnidado'
import { CLASE_BARRERA, ETIQUETA_BARRERA } from './arbolEtiquetas'
import { EditarNodoSheet } from './EditarNodoSheet'
import { guardarArbol, listarArbolesConCache } from '@/services/acr/arbolFirestore'
import { arbolDesdeFamilia, type ArbolGuardado, type Quien } from '@/services/acr/arbolEditable'
import { BITACORA_PLANTA } from '@/config/bitacora'
import { auth } from '@/services/firebase'
import { useAuthStore } from '@/store'
import {
  armarArboles,
  resumenBarreras,
  type ArbolFamilia,
  type CandidatoArbol,
  type EventoArbol,
  type EventoTopeArbol,
  type RamaArbol,
} from '@/services/acr/arbolFallas'
import { useEsPC } from '@/hooks/useEsPC'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'

interface DatosArbol {
  acrs: Acr[]
  eventos: EventoArbol[]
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

function CuerpoRama({ rama }: { rama: RamaArbol }) {
  return (
    <>
      <p className="text-body font-semibold text-foreground">{rama.texto}</p>
      <p className="text-footnote tabular-nums text-muted-foreground">
        {`Causa ${ETIQUETA_NIVEL[rama.nivel].toLowerCase()} · último caso ${fecha(rama.ultimoCaso)} · ${rama.casos} análisis`}
      </p>
      <p className="text-footnote text-muted-foreground">{textoAccion(rama)}</p>
      <p className={cn('text-footnote font-semibold', CLASE_BARRERA[rama.barrera])}>{ETIQUETA_BARRERA[rama.barrera]}</p>
    </>
  )
}

function Rama({ rama }: { rama: RamaArbol }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 border-t border-border pt-3">
      <CuerpoRama rama={rama} />
    </div>
  )
}

/** Vista de PC: el evento tope arriba, la compuerta y una caja por causa, unidas por líneas. */
function DiagramaTope({ tope, meta }: { tope: EventoTopeArbol; meta: string }) {
  const n = tope.ramas.length
  return (
    <div className="overflow-x-auto pb-1" data-testid="diagrama-tope">
      <div className="flex w-full flex-col items-center">
        <div className="flex w-96 max-w-full flex-col gap-1 rounded-ctl bg-muted p-3">
          <span className="text-footnote text-muted-foreground">Evento tope</span>
          <p className="text-body font-semibold text-foreground">{tope.titulo}</p>
          <p className="text-footnote tabular-nums text-muted-foreground">{meta}</p>
        </div>
        <span className="h-5 w-px bg-border" aria-hidden />
        <p className="rounded-full bg-muted px-4 py-1 text-footnote text-muted-foreground">
          <span className="font-semibold text-foreground">Compuerta O</span>: basta una de las causas
        </p>
        <span className="h-5 w-px bg-border" aria-hidden />
        <div className="flex w-full items-stretch">
          {tope.ramas.map((rama, i) => (
            <div key={`${rama.causaId}:${i}`} className="relative flex min-w-48 flex-1 flex-col px-2 pt-5">
              {n > 1 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute top-0 h-px bg-border',
                    i === 0 ? 'left-1/2 right-0' : i === n - 1 ? 'left-0 right-1/2' : 'left-0 right-0',
                  )}
                />
              )}
              <span className="absolute left-1/2 top-0 h-5 w-px bg-border" aria-hidden />
              <div className="flex flex-1 flex-col gap-1 rounded-ctl bg-muted p-3">
                <CuerpoRama rama={rama} />
              </div>
            </div>
          ))}
        </div>
      </div>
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

export type { VistaArbol }

const VISTAS: readonly { value: VistaArbol; label: string }[] = [
  { value: 'esquema', label: 'Esquema' },
  { value: 'diagrama', label: 'Diagrama' },
  { value: 'matriz', label: 'Matriz' },
]

/** Para qué sirve cada vista: se muestra bajo el selector. */
const PROPOSITO: Record<VistaArbol, string> = {
  esquema: 'Para el día a día y el celular: cada causa con su acción y lo que le falta para tener barrera.',
  diagrama: 'Para explicar la falla en una reunión: se ve de un vistazo cómo las causas llevan al evento tope.',
  matriz: 'Para la revisión semanal: compara las causas y muestra qué falta cerrar en cada una.',
}

/** Vista de revisión: una fila por causa con su acción y lo que falta (fuerza, hecha, verificada). */
function MatrizFamilia({ familia }: { familia: ArbolFamilia }) {
  const filas = familia.topes.flatMap((tope) => tope.ramas.map((rama, i) => ({ tope, rama, clave: `${tope.clave}:${rama.causaId}:${i}` })))
  if (filas.length === 0) return null
  const th = 'py-2 pr-4 text-left text-footnote font-semibold text-muted-foreground'
  const td = 'border-t border-border py-3 pr-4 align-top text-footnote text-foreground'
  return (
    <div className="overflow-x-auto" data-testid="matriz-barreras">
      <table className="w-full min-w-[860px] border-collapse tabular-nums">
        <thead>
          <tr>
            <th className={th}>Causa</th>
            <th className={th}>Último caso</th>
            <th className={th}>Acción</th>
            <th className={th}>Fuerza</th>
            <th className={th}>Hecha</th>
            <th className={th}>Verificación</th>
            <th className={th}>Estado</th>
          </tr>
        </thead>
        <tbody>
          {filas.map(({ tope, rama, clave }) => (
            <tr key={clave}>
              <td className={cn(td, 'min-w-[240px]')}>
                <span className="block text-body font-semibold">{rama.texto}</span>
                <span className="block text-muted-foreground">{`${tope.titulo} · ${ETIQUETA_NIVEL[rama.nivel].toLowerCase()}`}</span>
              </td>
              <td className={cn(td, 'whitespace-nowrap')}>{fecha(rama.ultimoCaso)}</td>
              <td className={cn(td, 'min-w-[220px]', !rama.accion && 'text-muted-foreground')}>{rama.accion?.texto ?? 'Ninguna'}</td>
              <td className={td}>{rama.accion ? ETIQUETA_FUERZA[rama.accion.fuerza] : '—'}</td>
              <td className={td}>{rama.accion ? (rama.accion.estado === 'hecha' ? 'Sí' : 'No') : '—'}</td>
              <td className={td}>{rama.accion ? ETIQUETA_RESULTADO[rama.verificacion] : '—'}</td>
              <td className={cn(td, 'whitespace-nowrap font-semibold', CLASE_BARRERA[rama.barrera])}>{ETIQUETA_BARRERA[rama.barrera]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** Qué puede hacer el usuario en una familia: editar su árbol guardado, o crearlo desde la etapa 1. */
interface AccionesFamilia {
  onEditar?: (nodoId: string) => void
  onCrear?: () => void
}

function Familia({
  familia,
  vista,
  acrs,
  guardado,
  acciones,
}: {
  familia: ArbolFamilia
  vista: VistaArbol
  acrs: readonly Acr[]
  guardado?: ArbolGuardado
  acciones?: AccionesFamilia
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h3 className="text-subhead font-semibold text-muted-foreground">{familia.nombre}</h3>
      {guardado && (
        <ArbolAnidado arbol={guardado} acrs={acrs} vista={vista} editable={!!acciones?.onEditar} onEditar={acciones?.onEditar} />
      )}
      {!guardado && vista === 'matriz' && <MatrizFamilia familia={familia} />}
      {!guardado && vista !== 'matriz' && familia.topes.map((tope) => {
        const partesMeta = [
          `${plural(tope.eventos, 'evento', 'eventos')}${tope.lineas.length ? ` (${tope.lineas.join(', ')})` : ''}`,
          tope.minutos > 0 ? `${tope.minutos} min` : 'sin detención',
          `${tope.acrIds.length} análisis`,
        ]
        if (vista === 'diagrama') return <DiagramaTope key={tope.clave} tope={tope} meta={partesMeta.join(' · ')} />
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
      {!guardado && acciones?.onCrear && familia.topes.length > 0 && (
        <Button variant="tinted" size="sm" className="self-start" onClick={acciones.onCrear}>
          Crear árbol editable
        </Button>
      )}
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

/** Ejemplo completo y guía práctica: se abre a pedido y no suma a las cifras de la planta. */
function Ejemplo({ vista }: { vista: VistaArbol }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <div className="flex min-w-0 flex-col gap-4 border-t border-border pt-4" data-testid="ejemplo-arbol">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-body font-semibold text-foreground">Ejemplo completo</p>
          <p className="text-footnote text-muted-foreground">
            Un caso típico bien cerrado, para guiarse al llenar los propios. No es un dato de la planta.
          </p>
        </div>
        <Button variant="tinted" size="sm" aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          {abierto ? 'Ocultar ejemplo' : 'Ver ejemplo'}
        </Button>
      </div>
      {abierto && (
        <>
          <ol className="flex min-w-0 flex-col gap-3">
            {PASOS_EJEMPLO.map((paso, i) => (
              <li key={paso.titulo} className="flex min-w-0 flex-col gap-1">
                <span className="text-footnote font-semibold tabular-nums text-foreground">{`${i + 1}. ${paso.titulo}`}</span>
                <span className="text-footnote text-muted-foreground">{paso.texto}</span>
              </li>
            ))}
          </ol>
          <ArbolAnidado arbol={EJEMPLO_COMPLETO} acrs={[]} vista={vista} />
        </>
      )}
    </div>
  )
}

/** Cómo se guarda el árbol editable: quién lo hace, en qué planta, y la escritura real. */
export interface ContextoEdicion {
  quien: Quien
  plantId: string
  onGuardar: (arbol: ArbolGuardado, esNuevo: boolean) => Promise<void>
}

/** La vista sin carga de datos: la usa la tarjeta y la vitrina `/dev/acr`. Sin `editable`, es solo lectura. */
export function ArbolFallasVista({
  arboles,
  className,
  guardados = [],
  acrs = [],
  editable,
}: {
  arboles: readonly ArbolFamilia[]
  className?: string
  guardados?: readonly ArbolGuardado[]
  acrs?: readonly Acr[]
  editable?: ContextoEdicion
}) {
  // El número de ramas es de las familias SIN árbol guardado: las guardadas muestran sus caminos.
  const { ramas, conBarrera } = resumenBarreras(arboles.filter((a) => !guardados.some((g) => g.familia === a.base)))
  const esPC = useEsPC()
  const [elegida, setElegida] = useState<VistaArbol | null>(null)
  const [edicion, setEdicion] = useState<{ arbolId: string; nodoId: string; modo: 'editar' | 'hija' } | null>(null)
  const [errorCrear, setErrorCrear] = useState<string | null>(null)
  // Sin elección: diagrama en PC y esquema en celular.
  const vista = elegida ?? (esPC ? 'diagrama' : 'esquema')

  const crear = async (familia: ArbolFamilia) => {
    if (!editable) return
    setErrorCrear(null)
    try {
      await editable.onGuardar(arbolDesdeFamilia(familia, editable.quien, editable.plantId, new Date().toISOString()), true)
    } catch (e: unknown) {
      setErrorCrear(e instanceof Error ? e.message : 'No se pudo crear el árbol.')
    }
  }

  const arbolEditando = edicion ? guardados.find((g) => g.id === edicion.arbolId) : undefined
  return (
    <section className={cn('flex flex-col gap-5 rounded-card bg-card p-4', className)}>
      <h2 className="text-headline font-semibold">Árbol de fallas</h2>

      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-title2 font-semibold tabular-nums text-foreground">{`${conBarrera} de ${ramas} ramas con barrera`}</p>
        <p className="text-footnote text-muted-foreground">Barrera: acción fuerte, hecha y con verificación eficaz.</p>
      </div>

      <div className="flex min-w-0 flex-col gap-2">
        <SegmentedControl value={vista} onChange={setElegida} segments={VISTAS} ariaLabel="Vista del árbol de fallas" className="self-start" />
        <p className="text-footnote text-muted-foreground">{PROPOSITO[vista]}</p>
      </div>

      {errorCrear && (
        <p role="alert" className="text-footnote font-semibold text-ink-crit">
          {errorCrear}
        </p>
      )}

      {arboles.map((familia) => {
        const guardado = guardados.find((g) => g.familia === familia.base)
        const acciones: AccionesFamilia | undefined = editable
          ? guardado
            ? { onEditar: (nodoId: string) => setEdicion({ arbolId: guardado.id, nodoId, modo: 'editar' }) }
            : { onCrear: () => void crear(familia) }
          : undefined
        return (
          <Familia key={familia.base} familia={familia} vista={vista} acrs={acrs} guardado={guardado} acciones={acciones} />
        )
      })}

      {editable && arbolEditando && edicion && (
        <EditarNodoSheet
          key={`${edicion.arbolId}:${edicion.nodoId}:${edicion.modo}`}
          arbol={arbolEditando}
          nodoId={edicion.nodoId}
          modoInicial={edicion.modo}
          quien={editable.quien}
          onGuardar={(nuevo) => editable.onGuardar(nuevo, false)}
          onCerrar={() => setEdicion(null)}
        />
      )}

      <Ejemplo vista={vista} />
    </section>
  )
}

/** Nombre de quien guarda: el mismo origen que la hoja de ACR (perfil de la sesión, o Auth). */
function nombreDe(user: { nombre?: string; apellido?: string } | null | undefined): string {
  const nombre = [user?.nombre?.split(' ')[0], user?.apellido?.split(' ')[0]].filter(Boolean).join(' ')
  return nombre || auth.currentUser?.displayName || auth.currentUser?.email || 'Sin nombre'
}

export function ArbolFallasCard({ className }: { className?: string }) {
  const [datos, setDatos] = useState<DatosArbol | null>(null)
  const [guardados, setGuardados] = useState<ArbolGuardado[]>([])
  const [error, setError] = useState(false)
  const user = useAuthStore((s) => s.user)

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
    // Los árboles editables son un extra: si no se leen, la etapa 1 sigue funcionando.
    listarArbolesConCache()
      .then((lista) => {
        if (vivo) setGuardados(lista)
      })
      .catch((e: unknown) => {
        logger.error('No se pudieron leer los árboles editables', e instanceof Error ? e : undefined)
      })
    return () => {
      vivo = false
    }
  }, [])

  const editable: ContextoEdicion = {
    quien: { uid: auth.currentUser?.uid ?? '', nombre: nombreDe(user) },
    plantId: BITACORA_PLANTA.id,
    onGuardar: async (arbol, esNuevo) => {
      await guardarArbol(arbol, esNuevo)
      setGuardados(await listarArbolesConCache())
    },
  }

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

  return (
    <ArbolFallasVista arboles={arboles} className={className} guardados={guardados} acrs={datos?.acrs ?? []} editable={editable} />
  )
}
