/**
 * «Buscar» de SAP en planta: un repuesto por código SAP o por palabras («motor», «rodamiento 6205») y su ficha:
 * stock SAP y de la bodega de la PWA, último cambio (fecha, orden, equipo), quién lo hizo según la bitácora,
 * el historial de cambios y la línea de vida. Presentación pura: los datos llegan armados (`services/sap/buscadorSap`).
 */
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Package } from 'lucide-react'
import { CampoBusqueda, Pill } from '@/components/piel'
import type { DatoBodega } from '@/services/bitacora/repuestosBitacora'
import { CLASE_CORRECTIVA, CLASE_PREVENTIVA } from '@/services/sap/analisisIw39'
import { buscaMateriales, type CambioSap, type FichaSap, type MaterialBuscable } from '@/services/sap/buscadorSap'
import type { LineaDeVida } from '@/services/sap/lineaDeVida'
import type { RepuestoPwa } from '@/services/sap/buscadorSap.service'
import { cifra, conUnidad, fechaCorta, valorConMoneda } from './formatoSap'
import { GraficoVida } from './PanelMaquina'
import { Atras, Encabezado, Fila, Lista, Tarjeta } from './PantallasNivel'

/** Filas de historial visibles antes de «Ver todos». */
const VISIBLES = 6

function textoStock(m: Pick<MaterialBuscable, 'stock' | 'unidad'>): string {
  if (m.stock === null) return 'sin MB52'
  if (m.stock <= 0) return 'en cero'
  return conUnidad(m.stock, m.unidad)
}

/* ----------------------------------------------------------------- Lista */

export interface BuscadorSapVistaProps {
  indice: readonly MaterialBuscable[]
  /** Avisos de lo que falta cargar o no se pudo leer (cada uno una línea). */
  avisos: readonly string[]
  onAbrir: (material: string) => void
  /** Texto inicial (al volver de una ficha). */
  textoInicial?: string
  onTexto?: (texto: string) => void
}

export function BuscadorSapVista({ indice, avisos, onAbrir, textoInicial = '', onTexto }: BuscadorSapVistaProps) {
  const [texto, setTexto] = useState(textoInicial)
  const resultados = useMemo(() => buscaMateriales(indice, texto), [indice, texto])
  const cambia = (t: string) => {
    setTexto(t)
    onTexto?.(t)
  }
  return (
    <section aria-label="Buscar repuesto" className="min-w-0 max-w-3xl space-y-3">
      <CampoBusqueda value={texto} onChange={cambia} etiqueta="Buscar repuesto por código SAP o descripción" placeholder="Código SAP o palabras: motor, rodamiento 6205…" />
      {avisos.map((a) => (
        <p key={a} className="text-footnote text-muted-foreground">{a}</p>
      ))}
      {texto.trim() === '' ? (
        <p className="text-footnote text-muted-foreground">
          {`Busca entre ${cifra(indice.length)} materiales. Al abrir uno ves su stock, cuándo se cambió por última vez, en qué orden y quién.`}
        </p>
      ) : resultados.length === 0 ? (
        <p className="text-body">{`Nada con «${texto.trim()}». Prueba con otra palabra o con el código sin ceros.`}</p>
      ) : (
        <>
          <p className="text-footnote tabular-nums text-muted-foreground">
            {resultados.length === 40 ? 'Los primeros 40: escribe algo más para acotar.' : `${cifra(resultados.length)} ${resultados.length === 1 ? 'resultado' : 'resultados'}`}
          </p>
          <Lista>
            {resultados.map((m) => (
              <Fila
                key={m.material}
                titulo={m.nombreComun || m.descripcion || m.material}
                detalle={
                  <span className="tabular-nums">
                    {[m.material, m.nombreComun ? m.descripcion : '', m.soloCatalogo ? 'solo en el catálogo de la PWA' : ''].filter(Boolean).join(' · ')}
                  </span>
                }
                valor={m.soloCatalogo ? '' : textoStock(m)}
                onClick={() => onAbrir(m.material)}
              />
            ))}
          </Lista>
        </>
      )}
    </section>
  )
}

/* ----------------------------------------------------------------- Ficha */

const fechaDiaMes = (iso: string) => fechaCorta(iso).slice(0, 5)

function TextoQuien({ c }: { c: CambioSap }) {
  if (c.quien === null) return <span className="text-muted-foreground">quién: no está en la bitácora</span>
  return (
    <span>
      {c.tecnicos.join(', ')}
      {c.quien === 'mismo-dia' && <span className="text-muted-foreground"> (probable: bitácora del mismo día)</span>}
    </span>
  )
}

function ClaseOrden({ clase }: { clase: string }) {
  if (!clase) return null
  const nombre = clase === CLASE_CORRECTIVA ? 'correctiva' : clase === CLASE_PREVENTIVA ? 'preventiva' : clase
  return <Pill tone="info">{nombre}</Pill>
}

/** Una fila del historial: cuándo, cuánto, qué orden y en qué equipo, y quién. */
function FilaCambio({ c, unidad }: { c: CambioSap; unidad: string }) {
  const o = c.ordenSap
  return (
    <li className="space-y-0.5 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 break-words text-subhead">{o?.texto || (c.orden ? `Orden ${c.orden}` : 'Salida sin orden')}</span>
        <span className="shrink-0 text-subhead tabular-nums">{conUnidad(c.cantidad, unidad)}</span>
      </div>
      <div className="flex flex-wrap items-center gap-x-2 text-footnote text-muted-foreground">
        <span className="tabular-nums">{fechaCorta(c.fecha)}</span>
        {c.orden && <span className="tabular-nums">{`OT ${c.orden}`}</span>}
        {o && <ClaseOrden clase={o.clase} />}
        {o && (o.nombreEquipo || o.equipo) && <span className="break-words">{o.nombreEquipo || o.equipo}</span>}
      </div>
      <p className="text-footnote">
        <TextoQuien c={c} />
      </p>
    </li>
  )
}

export interface FichaRepuestoSapProps {
  ficha: FichaSap
  /** Bodega de la PWA: `undefined` leyendo, `null` si no está. */
  bodega: DatoBodega | null | undefined
  /** Ficha de Repuestos de la PWA (máquinas donde va, mínimo): `undefined` leyendo, `null` si no está. */
  repuestoPwa?: RepuestoPwa | null
  /** Nombre de un equipo por su código ('' si no se sabe). */
  nombreEquipo?: (codigo: string) => string
  vida: LineaDeVida | null
  /** Última fecha del MB51 (para el eje de la línea de vida). */
  hasta: string | null
  stockAl: string | null
  moneda: string | null
  /** Estado de la lectura de la bitácora. */
  bitacora: 'cargando' | 'listo' | 'error'
  hayIw39: boolean
  hayMb51: boolean
  onVolver: () => void
}

export function FichaRepuestoSap({ ficha: f, bodega, repuestoPwa, nombreEquipo, vida, hasta, stockAl, moneda, bitacora, hayIw39, hayMb51, onVolver }: FichaRepuestoSapProps) {
  const [todos, setTodos] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const titulo = f.nombreComun || f.descripcion || f.material
  const ultimo = f.cambios[0]
  const copiar = () => {
    void navigator.clipboard?.writeText(f.material).then(() => {
      setCopiado(true)
      setTimeout(() => setCopiado(false), 1500)
    })
  }
  const cambios = todos ? f.cambios : f.cambios.slice(0, VISIBLES)
  const minimo = repuestoPwa?.stockMinimo ?? null
  const stockPwa = bodega?.stock ?? null
  const bajoMinimo = minimo !== null && stockPwa !== null && stockPwa < minimo
  const equipos = repuestoPwa?.equipos ?? []
  return (
    <section aria-label={`Repuesto ${titulo}`} className="min-w-0 space-y-4">
      <Atras onClick={onVolver}>Buscar</Atras>
      <div className="space-y-1">
        <h2 className="break-words text-title2">{titulo}</h2>
        <p className="text-footnote text-muted-foreground">
          <span className="tabular-nums">{f.material}</span>
          {f.nombreComun && f.descripcion && ` · ${f.descripcion}`}
          {f.tipo && ` · ${f.tipo}`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copiar} className="flex min-h-11 items-center gap-1.5 rounded-full bg-card px-4 text-subhead text-primary">
          {copiado ? <Check aria-hidden="true" className="h-4 w-4" /> : <Copy aria-hidden="true" className="h-4 w-4" />}
          {copiado ? 'Copiado' : 'Copiar código'}
        </button>
        <Link to={`/repuestos?sap=${encodeURIComponent(f.material)}`} className="flex min-h-11 items-center gap-1.5 rounded-full bg-card px-4 text-subhead text-primary">
          <Package aria-hidden="true" className="h-4 w-4" />
          Ver en Bodega
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tarjeta
          valor={f.stock === null ? '—' : f.stock <= 0 ? 'En cero' : conUnidad(f.stock, f.unidad)}
          texto={f.stock === null ? 'no está en el MB52' : `stock SAP${stockAl ? ` al ${fechaDiaMes(stockAl)}` : ''}${f.valorStock ? ` · ${valorConMoneda(f.valorStock, moneda)}` : ''}`}
          aviso={f.stock !== null && f.stock <= 0}
        />
        <Tarjeta
          valor={bodega === undefined ? '…' : bodega?.stock == null ? '—' : conUnidad(bodega.stock, bodega.unidad || f.unidad)}
          texto={bodega === undefined ? 'bodega PWA' : bodega === null ? 'no está en la bodega PWA' : `bodega PWA${bodega.ubicacion ? ` · ${bodega.ubicacion}` : ''}${minimo !== null ? ` · mínimo ${cifra(minimo)}` : ''}`}
          aviso={bajoMinimo}
        />
        <Tarjeta valor={ultimo ? fechaCorta(ultimo.fecha) : '—'} texto={hayMb51 ? 'último cambio' : 'sin MB51 cargado'} />
        <Tarjeta valor={f.ultimaEntrada ? fechaCorta(f.ultimaEntrada.fecha) : '—'} texto={f.ultimaEntrada ? `última compra · ${conUnidad(f.ultimaEntrada.cantidad, f.unidad)}` : 'última compra'} />
      </div>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
        <div className="min-w-0 space-y-2">
          <Encabezado
            titulo={f.cambios.length > 0 ? `Cambios · ${cifra(f.cambios.length)}` : 'Cambios'}
            accion={!todos && f.cambios.length > VISIBLES ? `Ver los ${cifra(f.cambios.length)}` : undefined}
            onAccion={() => setTodos(true)}
          />
          {f.cambios.length === 0 ? (
            <p className="rounded-card bg-card p-4 text-footnote text-muted-foreground">
              {hayMb51 ? 'No salió de bodega en el período del MB51 cargado.' : 'Sube el MB51 en Archivos para ver cuándo y en qué orden se cambió.'}
            </p>
          ) : (
            <ul className="min-w-0 divide-y divide-border rounded-card bg-card px-4">
              {cambios.map((c) => (
                <FilaCambio key={`${c.fecha}|${c.orden}`} c={c} unidad={f.unidad} />
              ))}
            </ul>
          )}
          {f.cambios.length > 0 && !hayIw39 && <p className="text-footnote text-muted-foreground">Sin IW39 solo se ve el número de la orden.</p>}
          {bitacora === 'error' && <p className="text-footnote text-ink-crit">No pude leer la bitácora: no se sabe quién hizo cada cambio.</p>}
        </div>

        <div className="min-w-0 space-y-4">
          {vida && hasta && (
            <div className="min-w-0 rounded-card bg-card p-4">
              <GraficoVida vida={vida} hasta={hasta} descripcion={titulo} />
            </div>
          )}
          {equipos.length > 0 && (
            <div className="min-w-0 space-y-2">
              <Encabezado titulo={`Dónde va · ${cifra(equipos.length)}`} />
              <ul className="min-w-0 divide-y divide-border rounded-card bg-card px-4">
                {equipos.slice(0, VISIBLES).map((e) => (
                  <li key={e} className="flex min-h-11 items-center justify-between gap-3 py-2">
                    <span className="min-w-0 break-words text-subhead">{nombreEquipo?.(e) || `Equipo ${e}`}</span>
                    <span className="shrink-0 text-footnote tabular-nums text-muted-foreground">{e}</span>
                  </li>
                ))}
              </ul>
              {equipos.length > VISIBLES && <p className="text-footnote text-muted-foreground">{`Y ${cifra(equipos.length - VISIBLES)} más: la lista completa está en Bodega.`}</p>}
            </div>
          )}
          <div className="min-w-0 space-y-2">
            <Encabezado titulo="En la bitácora" />
            {bitacora === 'cargando' ? (
              <p className="text-footnote text-muted-foreground">Leyendo la bitácora…</p>
            ) : f.eventos.length === 0 ? (
              <p className="rounded-card bg-card p-4 text-footnote text-muted-foreground">Nadie anotó este repuesto en la bitácora este año.</p>
            ) : (
              <ul className="min-w-0 divide-y divide-border rounded-card bg-card px-4">
                {f.eventos.slice(0, VISIBLES).map((e) => (
                  <li key={e.id} className="space-y-0.5 py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 break-words text-subhead">{e.equipo || 'Sin equipo'}</span>
                      <span className="shrink-0 text-subhead tabular-nums">{conUnidad(e.cantidad, f.unidad)}</span>
                    </div>
                    <p className="text-footnote text-muted-foreground">
                      <span className="tabular-nums">{fechaCorta(e.fecha)}</span>
                      {e.avisoSap && <span className="tabular-nums">{` · aviso ${e.avisoSap}`}</span>}
                      {e.resumen && ` · ${e.resumen}`}
                    </p>
                    <p className="text-footnote">{e.tecnicos.join(', ') || 'sin técnico'}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
      <p className="text-footnote text-muted-foreground">
        Los cambios son las salidas de bodega a una orden (MB51). SAP no dice quién hizo el trabajo: el nombre sale de la bitácora, unido por el aviso de la orden o, si no, por el mismo día.
      </p>
    </section>
  )
}
