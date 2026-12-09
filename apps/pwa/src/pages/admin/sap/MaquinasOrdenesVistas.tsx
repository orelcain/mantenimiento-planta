/**
 * Vistas PURAS del «Análisis» de SAP sobre máquinas y órdenes.
 * - `GastoPorMaquinaVista`: qué máquinas gastan más, qué repuestos usan y cuáles están en cero.
 * - `OrdenesVista`: órdenes del IW39 por máquina y las atrasadas.
 * - `AvisosVista`: avisos del IW29 por máquina, con «Parada» y sin orden.
 * - `EquiposVista`: máquinas del IH08, su criticidad, sus componentes y lo que hay que revisar en el maestro.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, CampoBusqueda, Pill, SegmentedControl, UMBRAL_BUSQUEDA } from '@/components/piel'
import { normaliza } from '@/services/sap/sapCarga'
import {
  claveArea,
  CLASE_CORRECTIVA,
  CLASE_MEJORA,
  CLASE_PREVENTIVA,
  nombreArea,
  type AnalisisIw39,
  type ResumenOrdenes,
} from '@/services/sap/analisisIw39'
import {
  NOMBRE_TIPO,
  nombreAreaAviso,
  TIPOS_AVISO,
  type EstadoAviso,
  type ResumenAvisos,
} from '@/services/sap/analisisIw29'
import type { GastoMaquina, GastoPorMaquina } from '@/services/sap/gastoPorMaquina'
import type { CifrasEquipo, MaquinaSap, ResumenEquipos } from '@/services/sap/analisisIh08'
import type { CorrectivosMaquina, ParadasSinResolver, RepuestoCriticoEnCero } from '@/services/sap/preguntasSap'
import { Cifra } from './AnalisisSapVistas'
import { cifra, fechaCorta, valorConMoneda } from './formatoSap'
import { GastoPorMesMaquina } from './GastoPorMesVista'
import { OrdenesMaquina, RepuestosMaquina, type FiltroStock } from './PanelMaquina'
import type { LineaDeVida } from '@/services/sap/lineaDeVida'
import type { FocoGlobal } from './preguntasQueResponde'

const POR_VEZ = 10

type Areas = AnalisisIw39['areas']

const ordenesTexto = (n: number) => `${cifra(n)} ${n === 1 ? 'orden' : 'órdenes'}`

interface ListaPorPartesProps<T> {
  filas: T[]
  vacio: string
  /** Texto en que se busca (código y nombre). Con él, la lista de más de 15 filas lleva buscador. */
  buscarEn?: (fila: T) => string
  etiquetaBusqueda?: string
  children: (fila: T) => ReactNode
}

/** Lista de a 10, con buscador si pasa de 15 filas. Con otro filtro, montarla con otra `key`. */
function ListaPorPartes<T>({ filas: todas, vacio, buscarEn, etiquetaBusqueda = 'Buscar en la lista', children }: ListaPorPartesProps<T>) {
  const [mostrar, setMostrar] = useState(POR_VEZ)
  const [texto, setTexto] = useState('')
  if (todas.length === 0) return <p className="text-footnote text-muted-foreground">{vacio}</p>
  // El umbral mira la lista entera: el buscador no desaparece mientras se escribe.
  const conBuscador = buscarEn !== undefined && todas.length > UMBRAL_BUSQUEDA
  const q = conBuscador ? normaliza(texto.trim()) : ''
  const filas = q === '' || !buscarEn ? todas : todas.filter((f) => normaliza(buscarEn(f)).includes(q))
  const busca = (t: string) => {
    setTexto(t)
    setMostrar(POR_VEZ)
  }
  return (
    <>
      {conBuscador && (
        <CampoBusqueda value={texto} onChange={busca} etiqueta={etiquetaBusqueda} placeholder="Buscar por código o nombre" className="my-2" />
      )}
      {filas.length === 0 ? (
        <p className="py-3 text-footnote text-muted-foreground">Nada coincide con la búsqueda.</p>
      ) : (
        <ul className="min-w-0 divide-y divide-border">{filas.slice(0, mostrar).map(children)}</ul>
      )}
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <p className="text-footnote tabular-nums text-muted-foreground">
          Mostrando {cifra(Math.min(mostrar, filas.length))} de {cifra(filas.length)}
        </p>
        {filas.length > mostrar && (
          <Button variant="plain" onClick={() => setMostrar((n) => n + POR_VEZ)}>Mostrar más</Button>
        )}
      </div>
    </>
  )
}

/* ------------------------------------------------------ Gasto por máquina */

const TODAS = 'todas'
const OTRAS = 'otras'
/** Áreas con botón propio en el filtro; el resto va en «Otras». */
const AREAS_CON_BOTON = 2

function areasPrincipales(maquinas: readonly GastoMaquina[]): string[] {
  const valor = new Map<string, number>()
  for (const m of maquinas) {
    const a = claveArea(m.ubicacion)
    valor.set(a, (valor.get(a) ?? 0) + m.valor)
  }
  return [...valor].sort((x, y) => y[1] - x[1]).slice(0, AREAS_CON_BOTON).map(([a]) => a)
}

type VistaMaquina = 'mes' | 'ordenes' | 'repuestos'

interface DetalleMaquinaProps {
  maquina: GastoMaquina
  areas: Areas
  moneda: string | null
  hasta: string | null
  vidaDe?: (material: string) => LineaDeVida | null
}

function DetalleMaquina({ maquina: m, areas, moneda, hasta, vidaDe }: DetalleMaquinaProps) {
  const [vista, setVista] = useState<VistaMaquina>(hasta ? 'mes' : 'ordenes')
  const [filtroInicial, setFiltroInicial] = useState<{ filtro: FiltroStock; vez: number }>({ filtro: 'todos', vez: 0 })
  const preventivas = m.ordenesDetalle.filter((o) => o.clase === CLASE_PREVENTIVA).length
  const correctivas = m.ordenesDetalle.filter((o) => o.clase === CLASE_CORRECTIVA).length
  const verEnCero = () => {
    setFiltroInicial((f) => ({ filtro: 'cero', vez: f.vez + 1 }))
    setVista('repuestos')
  }
  const segmentos: { value: VistaMaquina; label: string }[] = [
    ...(hasta ? [{ value: 'mes' as const, label: 'Por mes' }] : []),
    { value: 'ordenes', label: 'Órdenes' },
    { value: 'repuestos', label: 'Repuestos' },
  ]
  return (
    <>
      <div className="space-y-1">
        <p className="break-words text-headline">{`${m.nombre || m.equipo} · ${nombreArea(areas, m.ubicacion)}`}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">
          {`${m.equipo} · ${valorConMoneda(m.valor, moneda)} en el período · ${ordenesTexto(m.ordenes)}`}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-ctl bg-muted p-3">
          <p className="text-title3 tabular-nums">{cifra(m.ordenes)}</p>
          <p className="text-caption text-muted-foreground">{`órdenes · ${cifra(preventivas)} preventivas, ${cifra(correctivas)} correctivas`}</p>
        </div>
        <div className="rounded-ctl bg-muted p-3">
          <p className="text-title3 tabular-nums">{cifra(m.usados)}</p>
          <p className="text-caption text-muted-foreground">materiales usados</p>
        </div>
        <button
          type="button"
          onClick={verEnCero}
          disabled={m.enCero === 0}
          className="rounded-ctl bg-muted p-3 text-left disabled:cursor-default"
        >
          <span className={`block text-title3 tabular-nums ${m.enCero > 0 ? 'text-warning' : ''}`}>{cifra(m.enCero)}</span>
          <span className="block text-caption text-muted-foreground">{`repuestos usados, hoy en cero${m.enCero > 0 ? ' ›' : ''}`}</span>
        </button>
      </div>
      <SegmentedControl<VistaMaquina>
        ariaLabel="Vista del detalle de la máquina"
        value={vista}
        onChange={setVista}
        segments={segmentos}
        ajustado
      />
      {vista === 'mes' && hasta && (
        <>
          <p className="text-headline">{`Gasto por mes${moneda ? ` (${moneda})` : ''}`}</p>
          <GastoPorMesMaquina maquina={m} moneda={moneda} hasta={hasta} />
          {m.equipos.length > 1 && (
            <div className="space-y-1 text-footnote">
              <p className="font-semibold">{`Equipos que suma${moneda ? ` (${moneda})` : ''}`}</p>
              <ul className="space-y-1">
                {m.equipos.map((e) => (
                  <li key={e.equipo} className="flex justify-between gap-3">
                    <span className="min-w-0 break-words">{e.nombre || e.equipo}</span>
                    <span className="shrink-0 tabular-nums">{cifra(e.valor)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      {vista === 'ordenes' && <OrdenesMaquina maquina={m} moneda={moneda} />}
      {vista === 'repuestos' && (
        <RepuestosMaquina key={filtroInicial.vez} maquina={m} inicial={filtroInicial.filtro} vidaDe={vidaDe} hasta={hasta} moneda={moneda} />
      )}
    </>
  )
}

export interface GastoPorMaquinaVistaProps {
  gasto: GastoPorMaquina
  areas: Areas
  moneda: string | null
  desde: string | null
  hasta: string | null
  /** Reportes ya vencidos. */
  porActualizar: string[]
  /** Correctivos por máquina principal; null mientras no se puedan contar. */
  correctivos?: ReadonlyMap<string, CorrectivosMaquina> | null
  /** Si el IW29 está: sin él, los correctivos son solo órdenes ZA30. */
  conAvisos?: boolean
  criticosEnCero?: RepuestoCriticoEnCero[]
  /** Línea de vida de un material (MB51 + MB52); sin ella no se dibuja. */
  vidaDe?: (material: string) => LineaDeVida | null
  /** Sección a mostrar al llegar desde «Preguntas que responde» o la consulta; `vez` cambia en cada toque. */
  foco?: FocoMaquinas | null
}

/** Con `equipo`, abre esa máquina en el detalle. */
export interface FocoMaquinas {
  seccion: FocoGlobal
  vez: number
  equipo?: string
}

const SIN_CORRECTIVOS: CorrectivosMaquina = { avisosMc: 0, ordenesCorrectivas: 0, paradas: 0 }
const totalCorrectivos = (c: CorrectivosMaquina) => c.avisosMc + c.ordenesCorrectivas

export function GastoPorMaquinaVista({
  gasto: g, areas, moneda, desde, hasta, porActualizar, correctivos = null, conAvisos = false, criticosEnCero = [], foco = null, vidaDe,
}: GastoPorMaquinaVistaProps) {
  const [orden, setOrden] = useState<'gasto' | 'correctivos'>('gasto')
  const [area, setArea] = useState(TODAS)
  const [elegida, setElegida] = useState<string | null>(null)
  const detalle = useRef<HTMLElement>(null)
  const seccionGasto = useRef<HTMLElement>(null)
  const seccionCero = useRef<HTMLElement>(null)
  const seccionSinMaquina = useRef<HTMLElement>(null)

  // Llegar desde una pregunta: ordenar si hace falta y llevar la sección a la vista.
  // Se repite una vez si los correctivos llegan después (el IW29 se lee aparte); no al cambiar el orden a mano.
  const vezFoco = foco?.vez
  const seccionFoco = foco?.seccion
  const hayCorrectivos = correctivos !== null
  const equipoFoco = foco?.equipo
  useEffect(() => {
    if (!seccionFoco) return
    if (seccionFoco === 'correctivos' && hayCorrectivos) setOrden('correctivos')
    if (seccionFoco === 'gasto') setOrden('gasto')
    if (equipoFoco) {
      setArea(TODAS)
      setElegida(equipoFoco)
      detalle.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    const destino = { gasto: seccionGasto, correctivos: seccionGasto, 'en-cero': seccionCero, 'sin-maquina': seccionSinMaquina }[seccionFoco]
    destino.current?.scrollIntoView?.({ block: 'start' })
  }, [vezFoco, seccionFoco, hayCorrectivos, equipoFoco])

  const principales = areasPrincipales(g.maquinas)
  const corr = (equipo: string) => correctivos?.get(equipo) ?? SIN_CORRECTIVOS
  const filtradas = g.maquinas.filter((m) => {
    const a = claveArea(m.ubicacion)
    return area === TODAS || (area === OTRAS ? !principales.includes(a) : a === area)
  })
  const visibles =
    orden === 'correctivos' && correctivos
      ? [...filtradas].sort((x, y) => totalCorrectivos(corr(y.equipo)) - totalCorrectivos(corr(x.equipo)) || y.valor - x.valor)
      : filtradas
  const maquina = visibles.find((m) => m.equipo === elegida) ?? visibles[0]
  const maximo = Math.max(1, ...visibles.map((m) => m.valor))

  const elige = (equipo: string) => {
    setElegida(equipo)
    // En celular el detalle queda bajo la lista: sin esto, tocar una máquina parece no hacer nada.
    if (window.matchMedia?.('(max-width: 1023px)').matches) detalle.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        {desde && hasta && (
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`Consumo de bodega del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`}
          </p>
        )}
        {porActualizar.map((r) => <Pill key={r} tone="warning">{`${r} por actualizar`}</Pill>)}
        {g.sinOrden.ordenes > 0 && (
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`Órdenes con consumo que no están en el IW39: ${cifra(g.sinOrden.ordenes)} (${valorConMoneda(g.sinOrden.valor, moneda)}).`}
          </p>
        )}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra valor={valorConMoneda(g.conMaquina, moneda)} detalle={`en repuestos y materiales, en ${cifra(g.maquinas.length)} máquinas`} />
        <Cifra valor={g.total > 0 ? `${cifra((g.conMaquina / g.total) * 100)} %` : '—'} detalle="del consumo a órdenes tiene máquina" />
        <Cifra valor={valorConMoneda(g.sinMaquina, moneda)} detalle="sin máquina, solo ubicación" />
        <Cifra valor={cifra(g.repuestosEnCero)} detalle="repuestos usados en máquinas, hoy en cero" />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <section ref={seccionGasto} aria-label="Gasto por máquina" className="min-w-0 scroll-mt-24 space-y-4 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">{`Gasto por máquina${moneda ? ` (${moneda})` : ''}`}</p>
            {correctivos && (
              <SegmentedControl<'gasto' | 'correctivos'>
                ariaLabel="Orden de las máquinas"
                value={orden}
                onChange={setOrden}
                segments={[{ value: 'gasto', label: 'Más gasto' }, { value: 'correctivos', label: 'Más correctivos' }]}
                ajustado
              />
            )}
          </div>
          {orden === 'correctivos' && (
            <p className="text-footnote text-muted-foreground">
              {conAvisos
                ? 'Correctivos = avisos MC (IW29) + órdenes ZA30 (IW39) del período, de la máquina y sus componentes.'
                : 'Sin el IW29: solo órdenes ZA30 del período.'}
            </p>
          )}
          <div className="min-w-0 overflow-x-auto">
            <SegmentedControl<string>
              className="w-fit"
              ariaLabel="Área de las máquinas"
              value={area}
              onChange={setArea}
              segments={[
                { value: TODAS, label: 'Todas' },
                ...principales.map((a) => ({ value: a, label: nombreArea(areas, a) })),
                { value: OTRAS, label: 'Otras' },
              ]}
              ajustado
            />
          </div>
          <ListaPorPartes
            key={`${area}-${orden}`}
            filas={visibles}
            vacio="Ninguna máquina con gasto en esta área."
            buscarEn={(m) => `${m.nombre} ${m.equipo} ${nombreArea(areas, m.ubicacion)}`}
            etiquetaBusqueda="Buscar máquina por código o nombre"
          >
            {(m) => (
              <li key={m.equipo}>
                <button
                  type="button"
                  aria-pressed={m === maquina}
                  onClick={() => elige(m.equipo)}
                  className={`flex min-h-11 w-full items-center gap-3 rounded-ctl px-2 py-3 text-left ${m === maquina ? 'bg-muted' : ''}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-subhead font-semibold">{m.nombre || m.equipo}</span>
                    <span className="block text-footnote tabular-nums text-muted-foreground">
                      {[
                        nombreArea(areas, m.ubicacion),
                        m.equipo,
                        ordenesTexto(m.ordenes),
                        ...(m.equipos.length > 1 ? [`${cifra(m.equipos.length)} equipos`] : []),
                        ...(orden === 'correctivos'
                          ? [`${cifra(totalCorrectivos(corr(m.equipo)))} correctivos`, `${cifra(corr(m.equipo).paradas)} con parada`]
                          : []),
                      ].join(' · ')}
                    </span>
                    <span className="mt-1 block h-1.5" aria-hidden="true">
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${Math.max(0, (m.valor / maximo) * 100)}%` }}
                      />
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block text-subhead font-semibold">{cifra(m.valor)}</span>
                    {m.enCero > 0 && <span className="block text-footnote text-muted-foreground">{`${cifra(m.enCero)} en cero`}</span>}
                  </span>
                </button>
              </li>
            )}
          </ListaPorPartes>
        </section>

        <section ref={detalle} aria-label="Detalle de la máquina" className="min-w-0 scroll-mt-24 space-y-4 rounded-card bg-card p-4">
          {maquina ? (
            <DetalleMaquina key={maquina.equipo} maquina={maquina} areas={areas} moneda={moneda} hasta={hasta} vidaDe={vidaDe} />
          ) : (
            <p className="text-footnote text-muted-foreground">Elige una máquina.</p>
          )}
        </section>
      </div>

      {criticosEnCero.length > 0 && (
        <section ref={seccionCero} aria-label="Repuestos de máquinas críticas en cero" className="min-w-0 scroll-mt-24 space-y-2 rounded-card bg-card p-4">
          <p className="text-headline">Repuestos de máquinas críticas en cero</p>
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`${cifra(criticosEnCero.length)} repuestos que usaron máquinas A en el período y hoy están en cero. Primero los que usan más máquinas.`}
          </p>
          <ListaPorPartes filas={criticosEnCero} vacio="" buscarEn={(x) => `${x.material} ${x.descripcion}`} etiquetaBusqueda="Buscar repuesto por código o nombre">
            {(x) => (
              <li key={x.material} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-subhead">{x.descripcion || x.material}</p>
                  <p className="break-words text-footnote tabular-nums text-muted-foreground">{`${x.material} · ${x.maquinas.join(', ')}`}</p>
                </div>
                <span className="shrink-0 text-subhead tabular-nums">{`${cifra(x.maquinas.length)} ${x.maquinas.length === 1 ? 'máquina' : 'máquinas'}`}</span>
              </li>
            )}
          </ListaPorPartes>
        </section>
      )}

      {g.ubicaciones.length > 0 && (
        <section ref={seccionSinMaquina} aria-label="Consumo sin máquina" className="min-w-0 scroll-mt-24 space-y-2 rounded-card bg-card p-4">
          <p className="text-headline">{`Consumo sin máquina${moneda ? ` (${moneda})` : ''}`}</p>
          <p className="text-footnote text-muted-foreground">La orden no trae equipo: se muestra la ubicación.</p>
          <ListaPorPartes filas={g.ubicaciones} vacio="" buscarEn={(u) => `${u.nombre} ${u.ubicacion}`} etiquetaBusqueda="Buscar ubicación">
            {(u) => (
              <li key={u.ubicacion} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-subhead">{u.nombre || u.ubicacion || 'Sin ubicación'}</p>
                  <p className="text-footnote tabular-nums text-muted-foreground">
                    {`${nombreArea(areas, u.ubicacion)} · ${ordenesTexto(u.ordenes)}`}
                  </p>
                </div>
                <span className="shrink-0 text-subhead tabular-nums">{cifra(u.valor)}</span>
              </li>
            )}
          </ListaPorPartes>
        </section>
      )}
    </div>
  )
}

/* ---------------------------------------------------------------- Órdenes */

export interface OrdenesVistaProps {
  resumen: ResumenOrdenes
  areas: Areas
  avisos: string[]
  datosAl: string
  porActualizar: boolean
}

function Conteo({ rotulo, n }: { rotulo: string; n: number }) {
  return (
    <span className="w-20 text-right">
      <span className="block text-subhead tabular-nums">{cifra(n)}</span>
      <span className="block text-caption text-muted-foreground">{rotulo}</span>
    </span>
  )
}

export function OrdenesVista({ resumen: r, areas, avisos, datosAl, porActualizar }: OrdenesVistaProps) {
  const [filtro, setFiltro] = useState<'con' | 'sin'>('con')
  const atrasadas = r.atrasadas.filter((o) => (o.equipo !== '') === (filtro === 'con'))
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(datosAl)}</p>
        {porActualizar && <Pill tone="warning">Por actualizar</Pill>}
        {avisos.map((a) => <p key={a} role="status" className="text-footnote text-muted-foreground">{a}</p>)}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra valor={cifra(r.preventivas)} detalle={`preventivas (${CLASE_PREVENTIVA}) en ${r.anio}`} />
        <Cifra valor={cifra(r.correctivas)} detalle={`correctivas (${CLASE_CORRECTIVA}) en ${r.anio}`} />
        <Cifra valor={cifra(r.atrasadas.length)} detalle={`atrasadas, de ${cifra(r.abiertas)} abiertas`} />
        <Cifra valor={cifra(r.sinEquipo)} detalle={`sin equipo, de ${cifra(r.total)} órdenes ${r.anio}`} />
      </div>

      <p className="text-footnote tabular-nums text-muted-foreground">
        {`Proyectos y mejoras (${CLASE_MEJORA}) en ${r.anio}: ${cifra(r.mejoras)}.`}
        {r.otras > 0 && ` Otras clases: ${cifra(r.otras)}.`}
      </p>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <section aria-label="Órdenes por máquina" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <p className="flex min-h-11 items-center text-headline">Órdenes por máquina</p>
          <ListaPorPartes filas={r.porEquipo} vacio="Ninguna orden trae equipo." buscarEn={(e) => `${e.nombre} ${e.equipo}`} etiquetaBusqueda="Buscar máquina por código o nombre">
            {(e) => (
              <li key={e.equipo} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words text-subhead font-semibold">{e.nombre || e.equipo}</p>
                  <p className="text-footnote tabular-nums text-muted-foreground">{`${nombreArea(areas, e.ubicacion)} · ${e.equipo}`}</p>
                </div>
                <div className="ml-auto flex shrink-0">
                  <Conteo rotulo="correctivas" n={e.correctivas} />
                  <Conteo rotulo="preventivas" n={e.preventivas} />
                  <Conteo rotulo="atrasadas" n={e.atrasadas} />
                </div>
              </li>
            )}
          </ListaPorPartes>
        </section>

        <section aria-label="Órdenes atrasadas" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">Atrasadas</p>
            <SegmentedControl<'con' | 'sin'>
              ariaLabel="Filtro de órdenes atrasadas"
              value={filtro}
              onChange={setFiltro}
              segments={[{ value: 'con', label: 'Con máquina' }, { value: 'sin', label: 'Sin máquina' }]}
              ajustado
            />
          </div>
          <p className="text-footnote text-muted-foreground">
            Siguen abiertas y su fecha de término ya pasó. «Trabajo notificado»: hecho en SAP, falta cerrarla.
          </p>
          <ListaPorPartes
            key={filtro}
            filas={atrasadas}
            vacio="Ninguna orden atrasada."
            buscarEn={(o) => `${o.orden} ${o.texto} ${o.nombreEquipo} ${o.nombreUbicacion}`}
            etiquetaBusqueda="Buscar orden por número, texto o máquina"
          >
            {(o) => (
              <li key={o.orden} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-subhead">{o.texto || o.orden}</p>
                  <p className="break-words text-footnote tabular-nums text-muted-foreground">
                    {`${o.nombreEquipo || o.nombreUbicacion || 'Sin ubicación'} · ${nombreArea(areas, o.ubicacion)} · ${o.orden}`}
                  </p>
                  {o.notificada && <p className="text-footnote text-muted-foreground">Trabajo notificado</p>}
                </div>
                <span className="shrink-0 text-subhead tabular-nums">{`${cifra(o.dias)} ${o.dias === 1 ? 'día' : 'días'}`}</span>
              </li>
            )}
          </ListaPorPartes>
        </section>
      </div>
    </div>
  )
}

/* ----------------------------------------------------------------- Avisos */

export interface AvisosVistaProps {
  resumen: ResumenAvisos
  areas: Areas
  advertencias: string[]
  datosAl: string
  porActualizar: boolean
  /** Con «Parada» y sin resolver; null sin el IW39. */
  paradasSinResolver?: ParadasSinResolver | null
}

const ESTADO_AVISO: Record<EstadoAviso, string> = { abierto: 'Abierto', tratamiento: 'En tratamiento', cerrado: 'Cerrado', '': '' }

const avisosTexto = (n: number) => `${cifra(n)} ${n === 1 ? 'aviso' : 'avisos'}`

export function AvisosVista({ resumen: r, areas, advertencias, datosAl, porActualizar, paradasSinResolver = null }: AvisosVistaProps) {
  const [filtro, setFiltro] = useState<'con' | 'sin'>('con')
  const [pendiente, setPendiente] = useState<'sinOrden' | 'abierta'>('sinOrden')
  const area = (ubicacion: string) => nombreAreaAviso(areas, ubicacion)
  const tipos = TIPOS_AVISO.map((t) => `${t} ${NOMBRE_TIPO[t]} ${cifra(r.porTipo[t])}`)
  if (r.sinPrefijo > 0) tipos.push(`sin prefijo ${cifra(r.sinPrefijo)}`)
  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">
          {r.desde && r.hasta ? `Avisos del ${fechaCorta(r.desde)} al ${fechaCorta(r.hasta)} · datos al ${fechaCorta(datosAl)}` : `Datos al ${fechaCorta(datosAl)}`}
        </p>
        {porActualizar && <Pill tone="warning">Por actualizar</Pill>}
        {advertencias.map((a) => <p key={a} role="status" className="text-footnote text-muted-foreground">{a}</p>)}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra valor={cifra(r.total)} detalle={`avisos · ${cifra(r.porTipo.MC)} correctivos (MC)`} />
        <Cifra valor={cifra(r.conParada)} detalle={`con «Parada», ${cifra(r.paradasCorrectivas)} de ellos correctivos`} />
        <Cifra valor={cifra(r.sinOrden.length)} detalle="avisos sin orden" />
        <Cifra valor={cifra(r.sinEquipo)} detalle="sin equipo, solo ubicación" />
      </div>

      <p className="text-footnote tabular-nums text-muted-foreground">{`Prefijos: ${tipos.join(' · ')}.`}</p>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <section aria-label="Avisos por máquina" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <p className="flex min-h-11 items-center text-headline">Avisos por máquina</p>
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`${cifra(r.porMaquina.length)} máquinas. Primero las con más paradas.`}
          </p>
          <ListaPorPartes filas={r.porMaquina} vacio="Ningún aviso trae equipo." buscarEn={(m) => `${m.nombre} ${m.equipo}`} etiquetaBusqueda="Buscar máquina por código o nombre">
            {(m) => (
              <li key={m.equipo} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="break-words text-subhead font-semibold">{m.nombre || m.equipo}</p>
                  <p className="text-footnote tabular-nums text-muted-foreground">{`${area(m.ubicacion)} · ${m.equipo}`}</p>
                </div>
                <div className="ml-auto flex shrink-0">
                  <Conteo rotulo="con parada" n={m.paradas} />
                  <Conteo rotulo="correctivos" n={m.correctivos} />
                  <Conteo rotulo="avisos" n={m.avisos} />
                </div>
              </li>
            )}
          </ListaPorPartes>
        </section>

        <section aria-label="Avisos con parada" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">Con «Parada»</p>
            <SegmentedControl<'con' | 'sin'>
              ariaLabel="Filtro de avisos con parada"
              value={filtro}
              onChange={setFiltro}
              segments={[
                { value: 'con', label: `Con máquina ${cifra(r.paradasConMaquina.length)}` },
                { value: 'sin', label: `Sin máquina ${cifra(r.conParada - r.paradasConMaquina.length)}` },
              ]}
              ajustado
            />
          </div>
          {filtro === 'con' ? (
            <>
              <p className="text-footnote text-muted-foreground">
                Marcados «Parada» en SAP; los más recientes primero. El tiempo detenido se mira en Shoplogix.
              </p>
              <ListaPorPartes
                key="con"
                filas={r.paradasConMaquina}
                vacio="Ningún aviso con parada trae equipo."
                buscarEn={(v) => `${v.aviso} ${v.texto} ${v.nombreEquipo} ${v.equipo}`}
                etiquetaBusqueda="Buscar aviso por número, texto o máquina"
              >
                {(v) => (
                  <li key={v.aviso} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="break-words text-subhead">{v.texto || v.aviso}</p>
                      <p className="break-words text-footnote tabular-nums text-muted-foreground">
                        {`${v.nombreEquipo || v.equipo} · ${area(v.ubicacion)} · ${v.aviso}`}
                      </p>
                    </div>
                    <span className="shrink-0 text-subhead tabular-nums">{v.fecha ? fechaCorta(v.fecha) : '—'}</span>
                  </li>
                )}
              </ListaPorPartes>
            </>
          ) : (
            <>
              <p className="text-footnote text-muted-foreground">El aviso no trae equipo: se agrupa por ubicación.</p>
              <ListaPorPartes
                key="sin"
                filas={r.paradasSinMaquina}
                vacio="Todos los avisos con parada traen equipo."
                buscarEn={(u) => `${u.nombre} ${u.ubicacion}`}
                etiquetaBusqueda="Buscar ubicación"
              >
                {(u) => (
                  <li key={u.ubicacion} className="flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="break-words text-subhead">{u.nombre || u.ubicacion || 'Sin ubicación'}</p>
                      <p className="break-words text-footnote tabular-nums text-muted-foreground">{`${area(u.ubicacion)} · ${u.ubicacion}`}</p>
                    </div>
                    <span className="shrink-0 text-subhead tabular-nums">{avisosTexto(u.avisos)}</span>
                  </li>
                )}
              </ListaPorPartes>
            </>
          )}
        </section>
      </div>

      {paradasSinResolver && (
        <section aria-label="Paradas sin resolver" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">Paradas sin resolver</p>
            <SegmentedControl<'sinOrden' | 'abierta'>
              ariaLabel="Filtro de paradas sin resolver"
              value={pendiente}
              onChange={setPendiente}
              segments={[
                { value: 'sinOrden', label: `Sin orden ${cifra(paradasSinResolver.sinOrden.length)}` },
                { value: 'abierta', label: `Orden abierta ${cifra(paradasSinResolver.ordenAbierta.length)}` },
              ]}
              ajustado
            />
          </div>
          <p className="text-footnote text-muted-foreground">
            {pendiente === 'sinOrden'
              ? 'Avisos con «Parada» para los que nadie abrió una orden; los más antiguos primero.'
              : 'Avisos con «Parada» cuya orden sigue abierta en el IW39; los más antiguos primero.'}
          </p>
          <ListaPorPartes
            key={pendiente}
            filas={pendiente === 'sinOrden' ? paradasSinResolver.sinOrden : paradasSinResolver.ordenAbierta}
            vacio="Ningún aviso con parada en esta situación."
            buscarEn={(v) => `${v.aviso} ${v.orden ?? ''} ${v.texto} ${v.nombreEquipo} ${v.nombreUbicacion} ${v.ubicacion}`}
            etiquetaBusqueda="Buscar aviso por número, texto o máquina"
          >
            {(v) => (
              <li key={v.aviso} className="flex items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="break-words text-subhead">{v.texto || v.aviso}</p>
                  <p className="break-words text-footnote tabular-nums text-muted-foreground">
                    {`${v.nombreEquipo || v.nombreUbicacion || v.ubicacion || 'Sin ubicación'} · ${area(v.ubicacion)} · ${v.orden ? `orden ${v.orden}` : v.aviso}`}
                  </p>
                </div>
                <span className="shrink-0 text-subhead tabular-nums">{v.fecha ? fechaCorta(v.fecha) : '—'}</span>
              </li>
            )}
          </ListaPorPartes>
        </section>
      )}

      <section aria-label="Avisos sin orden" className="min-w-0 space-y-2 rounded-card bg-card p-4">
        <p className="text-headline">Avisos sin orden</p>
        <p className="text-footnote tabular-nums text-muted-foreground">
          Nadie abrió una orden para ellos; los más antiguos primero.
          {r.ordenFueraIw39 !== null && r.ordenFueraIw39 > 0 &&
            ` Además, ${avisosTexto(r.ordenFueraIw39)} con una orden que no está en el IW39.`}
        </p>
        <ListaPorPartes
          filas={r.sinOrden}
          vacio="Todos los avisos tienen orden."
          buscarEn={(v) => `${v.aviso} ${v.texto} ${v.nombreEquipo} ${v.nombreUbicacion} ${v.ubicacion}`}
          etiquetaBusqueda="Buscar aviso por número, texto o máquina"
        >
          {(v) => (
            <li key={v.aviso} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="break-words text-subhead">{v.texto || v.aviso}</p>
                <p className="break-words text-footnote tabular-nums text-muted-foreground">
                  {`${v.nombreEquipo || v.nombreUbicacion || v.ubicacion || 'Sin ubicación'} · ${area(v.ubicacion)} · ${v.aviso}`}
                </p>
                {v.estado === 'abierto' ? (
                  <Pill tone="warning">Abierto</Pill>
                ) : (
                  v.estado !== '' && <p className="text-footnote text-muted-foreground">{ESTADO_AVISO[v.estado]}</p>
                )}
              </div>
              <span className="w-24 shrink-0 whitespace-nowrap text-right text-subhead tabular-nums">
                {v.dias === null ? '—' : `${cifra(v.dias)} ${v.dias === 1 ? 'día' : 'días'}`}
              </span>
            </li>
          )}
        </ListaPorPartes>
      </section>
    </div>
  )
}

/* ---------------------------------------------------------------- Equipos */

export interface EquiposVistaProps {
  resumen: ResumenEquipos
  areas: Areas
  datosAl: string
  /** Rótulo del período de avisos y preventivas. */
  periodo: string
  porActualizar: string[]
  /** Reportes que no están y cuyas cifras faltan. */
  faltan: string[]
}

type FiltroAbc = 'todas' | 'A' | 'B' | 'C'

const equiposTexto = (n: number) => `${cifra(n)} ${n === 1 ? 'equipo' : 'equipos'}`

function CifrasFila({ c }: { c: CifrasEquipo }) {
  return (
    <div className="ml-auto flex shrink-0">
      <Conteo rotulo="avisos" n={c.avisos} />
      <Conteo rotulo="con parada" n={c.paradas} />
      {c.preventivas !== null && <Conteo rotulo="preventivas" n={c.preventivas} />}
    </div>
  )
}

function DetalleEquipos({ maquina: m, resumen, areas }: { maquina: MaquinaSap; resumen: ResumenEquipos; areas: Areas }) {
  const arbol = resumen.arbol(m.equipo)
  return (
    <>
      <div className="space-y-1">
        <p className="break-words text-headline">{`${m.nombre || m.equipo} · ${nombreArea(areas, m.ubicacion)}`}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">
          {[m.abc ? `Crítica ${m.abc}` : 'Sin criticidad', m.equipo, equiposTexto(m.equipos)].join(' · ')}
        </p>
        <p className="text-footnote text-muted-foreground">Las cifras de la máquina suman sus componentes.</p>
      </div>
      <ListaPorPartes filas={arbol} vacio="" buscarEn={(e) => `${e.nombre} ${e.equipo}`} etiquetaBusqueda="Buscar equipo por código o nombre">
        {(e) => (
          <li key={e.equipo} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1 basis-52" style={{ paddingLeft: `${Math.min(e.nivel, 3)}rem` }}>
              <p className="break-words text-subhead">
                {e.nombre || e.equipo}
                {e.abc && <span className="ml-2 text-footnote text-muted-foreground">{e.abc}</span>}
              </p>
              <p className="text-footnote tabular-nums text-muted-foreground">{e.nivel === 0 ? `${e.equipo} · máquina` : e.equipo}</p>
            </div>
            <CifrasFila c={e} />
          </li>
        )}
      </ListaPorPartes>
    </>
  )
}

export function EquiposVista({ resumen: r, areas, datosAl, periodo, porActualizar, faltan }: EquiposVistaProps) {
  const [filtro, setFiltro] = useState<FiltroAbc>('todas')
  const [elegida, setElegida] = useState<string | null>(null)
  const detalle = useRef<HTMLElement>(null)
  const visibles = filtro === 'todas' ? r.maquinas : r.maquinas.filter((m) => m.abc === filtro)
  const maquina = visibles.find((m) => m.equipo === elegida) ?? visibles[0]
  const area = (ubicacion: string) => nombreArea(areas, ubicacion)

  const elige = (equipo: string) => {
    setElegida(equipo)
    if (window.matchMedia?.('(max-width: 1023px)').matches) detalle.current?.scrollIntoView({ block: 'start' })
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">{`Equipos al ${fechaCorta(datosAl)} · avisos y preventivas ${periodo}`}</p>
        {porActualizar.map((x) => <Pill key={x} tone="warning">{`${x} por actualizar`}</Pill>)}
        {faltan.length > 0 && (
          <p role="status" className="text-footnote text-muted-foreground">{`Sin ${faltan.join(' ni ')}: faltan esas cifras.`}</p>
        )}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra valor={cifra(r.maquinas.length)} detalle={`máquinas, con ${cifra(r.equipos)} equipos en total`} />
        <Cifra valor={cifra(r.porAbc.A)} detalle={`máquinas críticas (A) · ${cifra(r.porAbc.B)} B · ${cifra(r.porAbc.C)} C`} />
        <Cifra
          valor={r.criticasSinPreventiva ? cifra(r.criticasSinPreventiva.length) : '—'}
          detalle="máquinas A sin preventiva en el período"
        />
        <Cifra valor={cifra(r.revisar.length)} detalle="equipos para revisar en el maestro" />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-start">
        <section aria-label="Máquinas" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">Máquinas</p>
            <SegmentedControl<FiltroAbc>
              ariaLabel="Criticidad de las máquinas"
              value={filtro}
              onChange={setFiltro}
              segments={[{ value: 'todas', label: 'Todas' }, { value: 'A', label: 'A' }, { value: 'B', label: 'B' }, { value: 'C', label: 'C' }]}
              ajustado
            />
          </div>
          <p className="text-footnote text-muted-foreground">Primero las críticas (A); dentro, las con más avisos.</p>
          <ListaPorPartes
            key={filtro}
            filas={visibles}
            vacio="Ninguna máquina con esta criticidad."
            buscarEn={(m) => `${m.nombre} ${m.equipo} ${area(m.ubicacion)}`}
            etiquetaBusqueda="Buscar máquina por código o nombre"
          >
            {(m) => (
              <li key={m.equipo}>
                <button
                  type="button"
                  aria-pressed={m === maquina}
                  onClick={() => elige(m.equipo)}
                  className={`flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-ctl px-2 py-3 text-left ${m === maquina ? 'bg-muted' : ''}`}
                >
                  <span className="min-w-0 flex-1 basis-52">
                    <span className="block break-words text-subhead font-semibold">
                      {m.nombre || m.equipo}
                      {m.abc && <span className="ml-2 font-normal text-muted-foreground">{m.abc}</span>}
                    </span>
                    <span className="block text-footnote tabular-nums text-muted-foreground">
                      {`${area(m.ubicacion)} · ${m.equipo} · ${equiposTexto(m.equipos)}`}
                    </span>
                  </span>
                  <CifrasFila c={m} />
                </button>
              </li>
            )}
          </ListaPorPartes>
        </section>

        <section ref={detalle} aria-label="Equipos de la máquina" className="min-w-0 scroll-mt-24 space-y-4 rounded-card bg-card p-4">
          {maquina ? (
            <DetalleEquipos key={maquina.equipo} maquina={maquina} resumen={r} areas={areas} />
          ) : (
            <p className="text-footnote text-muted-foreground">Elige una máquina.</p>
          )}
        </section>
      </div>

      {r.criticasSinPreventiva && (
        <section aria-label="Críticas sin preventiva" className="min-w-0 space-y-2 rounded-card bg-card p-4">
          <p className="text-headline">Críticas sin preventiva</p>
          <p className="text-footnote text-muted-foreground">
            {`Máquinas A sin ninguna orden preventiva (${CLASE_PREVENTIVA}) en el período, ni en sus componentes.`}
          </p>
          <ListaPorPartes
            filas={r.criticasSinPreventiva}
            vacio="Todas las máquinas A tienen preventiva."
            buscarEn={(m) => `${m.nombre} ${m.equipo}`}
            etiquetaBusqueda="Buscar máquina por código o nombre"
          >
            {(m) => (
              <li key={m.equipo} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="break-words text-subhead">{m.nombre || m.equipo}</p>
                  <p className="text-footnote tabular-nums text-muted-foreground">{`${area(m.ubicacion)} · ${m.equipo}`}</p>
                </div>
                <span className="shrink-0 text-subhead tabular-nums">{avisosTexto(m.avisos)}</span>
              </li>
            )}
          </ListaPorPartes>
        </section>
      )}

      <section aria-label="Para revisar en el maestro" className="min-w-0 space-y-2 rounded-card bg-card p-4">
        <p className="text-headline">Para revisar en el maestro</p>
        <p className="text-footnote text-muted-foreground">Datos del IH08 que dejan un equipo mal colgado o sin área.</p>
        <ListaPorPartes filas={r.revisar} vacio="Nada que revisar." buscarEn={(e) => `${e.nombre} ${e.equipo}`} etiquetaBusqueda="Buscar equipo por código o nombre">
          {(e) => (
            <li key={e.equipo} className="py-3">
              <p className="break-words text-subhead">{e.nombre || e.equipo}</p>
              <p className="break-words text-footnote tabular-nums text-muted-foreground">{`${e.motivos.join('; ')} · ${e.equipo}`}</p>
            </li>
          )}
        </ListaPorPartes>
      </section>
    </div>
  )
}
