/**
 * Vistas PURAS del gasto mes a mes de una máquina (MB51 × IW39 × IH08).
 * - `GastoPorMesMaquina`: barras de enero a diciembre y, debajo, qué se usó en el mes tocado.
 * - `ConsultaGastoMes`: máquina + desde + hasta → frase, tabla mes a mes y total.
 * Las cifras salen de `cruzaGastoPorMaquina` y `gastoEnRango`; aquí no se calcula nada que no sea formato.
 */
import { useState, type ReactNode } from 'react'
import { Button, CampoBusqueda, ThOrdenable, UMBRAL_BUSQUEDA, useOrden } from '@/components/piel'
import { normaliza } from '@/services/sap/sapCarga'
import { CLASE_CORRECTIVA, CLASE_MEJORA, CLASE_PREVENTIVA, nombreArea, type AnalisisIw39 } from '@/services/sap/analisisIw39'
import { gastoEnRango, type GastoMaquina, type GastoMes, type GastoPorMaquina } from '@/services/sap/gastoPorMaquina'
import { BuscadorMaquina } from './BuscadorMaquina'
import { cifra, MESES, mayuscula, nombreMes, usoConPrecio, valorConMoneda } from './formatoSap'

const POR_VEZ = 10

const ordenesTexto = (n: number) => `${cifra(n)} ${n === 1 ? 'orden' : 'órdenes'}`

const TIPO_CLASE: Record<string, [string, string]> = {
  [CLASE_CORRECTIVA]: ['correctiva', 'correctivas'],
  [CLASE_PREVENTIVA]: ['preventiva', 'preventivas'],
  [CLASE_MEJORA]: ['de mejora', 'de mejora'],
}

/** «3 órdenes preventivas (ZA31)» o, si hay varias clases, «4 órdenes (2 ZA30, 2 ZA31)». */
function textoClases(m: GastoMes): string {
  const n = m.ordenes.length
  const [unica] = m.clases
  if (m.clases.length === 1 && unica) {
    const tipo = TIPO_CLASE[unica.clase]
    if (tipo) return `${ordenesTexto(n)} ${n === 1 ? tipo[0] : tipo[1]} (${unica.clase})`
  }
  return `${ordenesTexto(n)} (${m.clases.map((c) => `${cifra(c.ordenes)} ${c.clase || 'sin clase'}`).join(', ')})`
}

/** Los 12 meses AAAA-MM del año. */
const mesesDelAnio = (anio: string) => MESES.map((_, i) => `${anio}-${String(i + 1).padStart(2, '0')}`)

/** El mes de más gasto (si no hay positivos, el de mayor importe); null sin meses. */
function mesMayor(meses: readonly GastoMes[]): string | null {
  const con = meses.filter((m): m is GastoMes & { mes: string } => m.mes !== null)
  const mayor = con.reduce<(GastoMes & { mes: string }) | null>((x, m) => (x === null || m.valor > x.valor ? m : x), null)
  return mayor?.mes ?? null
}

interface BarrasProps {
  meses: readonly GastoMes[]
  /** AAAA de las barras. */
  anio: string
  /** Último mes con datos (AAAA-MM): los siguientes se muestran «—». */
  hastaMes: string
  elegido: string | null
  onElegir: (mes: string) => void
  moneda: string | null
  /** Meses fuera de la consulta se atenúan. */
  rango?: { desde: string; hasta: string }
}

/** Línea de tiempo del año: una barra por mes; el mes negativo baja de la línea en tono de aviso. */
function BarrasMes({ meses, anio, hastaMes, elegido, onElegir, moneda, rango }: BarrasProps) {
  const valor = new Map(meses.filter((m) => m.mes !== null).map((m) => [m.mes as string, m.valor]))
  const maxPos = Math.max(0, ...valor.values())
  const maxNeg = Math.max(0, ...[...valor.values()].map((v) => -v))
  // Parte del alto sobre la línea; el resto queda para los meses bajo cero.
  const arriba = maxPos + maxNeg > 0 ? maxPos / (maxPos + maxNeg) : 1
  return (
    <ul className="flex min-w-0 gap-1" aria-label={`Gasto por mes ${anio}`}>
      {mesesDelAnio(anio).map((mes, i) => {
        const v = valor.get(mes)
        const futuro = mes > hastaMes
        const activo = mes === elegido
        const fuera = rango !== undefined && (mes < rango.desde || mes > rango.hasta)
        const etiqueta = futuro ? '—' : cifra(v ?? 0)
        return (
          <li key={mes} className="min-w-0 flex-1">
            <button
              type="button"
              disabled={v === undefined}
              aria-pressed={activo}
              aria-label={`${nombreMes(mes)}: ${futuro ? 'sin datos aún' : valorConMoneda(v ?? 0, moneda)}`}
              onClick={() => onElegir(mes)}
              className={`flex w-full min-w-0 flex-col items-stretch rounded-ctl pb-1 text-center text-caption tabular-nums disabled:cursor-default ${fuera ? 'opacity-40' : ''}`}
            >
              {/* La cifra de cada mes cabe desde 1280 px; antes, solo la del mes tocado. */}
              <span
                aria-hidden="true"
                className={`h-4 whitespace-nowrap ${activo ? 'font-semibold' : 'invisible text-muted-foreground xl:visible'}`}
              >
                {etiqueta}
              </span>
              <span aria-hidden="true" className="flex h-36 flex-col px-0.5">
                <span className="flex flex-col justify-end" style={{ height: `${arriba * 100}%` }}>
                  {v !== undefined && v > 0 && (
                    <span
                      className={`block min-h-0.5 rounded-t-sm ${activo ? 'bg-primary' : 'bg-primary/30'}`}
                      style={{ height: `${(v / maxPos) * 100}%` }}
                    />
                  )}
                </span>
                <span className="flex flex-1 flex-col justify-start border-t border-border">
                  {v !== undefined && v < 0 && (
                    <span
                      className={`block min-h-0.5 rounded-b-sm bg-warning ${activo ? '' : 'opacity-60'}`}
                      style={{ height: `${(-v / maxNeg) * 100}%` }}
                    />
                  )}
                </span>
              </span>
              <span aria-hidden="true" className={`pt-1 ${activo ? 'font-semibold' : 'text-muted-foreground'}`}>
                {MESES[i]}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** Qué se usó en un mes: cifra, órdenes por clase, parte del año y materiales de a 10. */
function DetalleMes({ mes: m, total, moneda }: { mes: GastoMes; total: number; moneda: string | null }) {
  const [mostrar, setMostrar] = useState(POR_VEZ)
  const [texto, setTexto] = useState('')
  const conBuscador = m.materiales.length > UMBRAL_BUSQUEDA
  const q = conBuscador ? normaliza(texto.trim()) : ''
  const materiales = q === '' ? m.materiales : m.materiales.filter((x) => normaliza(`${x.material} ${x.descripcion}`).includes(q))
  const titulo = m.mes === null ? 'Sin fecha contable' : mayuscula(nombreMes(m.mes))
  return (
    <div className="min-w-0 space-y-2">
      <div className="space-y-1">
        <p className="text-headline">{`${titulo} · ${valorConMoneda(m.valor, moneda)}`}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">
          {[
            textoClases(m),
            `${cifra(m.materiales.length)} materiales`,
            ...(total > 0 && m.valor > 0 ? [`${cifra((m.valor / total) * 100)} % del período`] : []),
          ].join(' · ')}
        </p>
      </div>
      {conBuscador && (
        <CampoBusqueda
          value={texto}
          onChange={(t) => {
            setTexto(t)
            setMostrar(POR_VEZ)
          }}
          etiqueta="Buscar material del mes por código o descripción"
        />
      )}
      {materiales.length === 0 && <p className="text-footnote text-muted-foreground">Ningún material coincide.</p>}
      <ul className="min-w-0 divide-y divide-border">
        {materiales.slice(0, mostrar).map((x) => (
          <li key={x.material} className="flex items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="break-words text-subhead">{x.descripcion || x.material}</p>
              <p className="text-footnote tabular-nums text-muted-foreground">
                {`${x.material} · ${usoConPrecio(x, moneda)}`}
              </p>
            </div>
            <span className="shrink-0 text-right text-subhead tabular-nums">{cifra(x.valor)}</span>
          </li>
        ))}
      </ul>
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
        <p className="text-footnote tabular-nums text-muted-foreground">
          {`Mostrando ${cifra(Math.min(mostrar, materiales.length))} de ${cifra(materiales.length)}`}
        </p>
        {materiales.length > mostrar && (
          <Button variant="plain" onClick={() => setMostrar((n) => n + POR_VEZ)}>Mostrar más</Button>
        )}
      </div>
    </div>
  )
}

export interface GastoPorMesMaquinaProps {
  maquina: GastoMaquina
  moneda: string | null
  /** Último día con datos del MB51 (AAAA-MM-DD): fija el año y los meses «—». */
  hasta: string
  rango?: { desde: string; hasta: string }
  /** Mes abierto al montar; por defecto el de más gasto. */
  inicial?: string | null
  /** Solo las barras: tocar un mes llama aquí (la pantalla de máquina abre el detalle aparte). */
  onMes?: (mes: string) => void
}

/** Barras del año + detalle del mes tocado. Montar con otra `key` al cambiar de máquina o de rango. */
export function GastoPorMesMaquina({ maquina: m, moneda, hasta, rango, inicial, onMes }: GastoPorMesMaquinaProps) {
  const [elegido, setElegido] = useState<string | null>(inicial ?? mesMayor(m.meses))
  const mes = m.meses.find((x) => x.mes === elegido)
  const negativos = m.meses.filter((x) => x.mes !== null && x.valor < 0).map((x) => nombreMes(x.mes as string, false))
  const sinFecha = m.meses.find((x) => x.mes === null)
  return (
    <div className="min-w-0 space-y-4">
      <div className="space-y-2">
        <BarrasMes
          meses={m.meses}
          anio={hasta.slice(0, 4)}
          hastaMes={hasta.slice(0, 7)}
          elegido={elegido}
          onElegir={onMes ?? setElegido}
          moneda={moneda}
          rango={rango}
        />
        <p className="text-footnote text-muted-foreground">
          {`Toca un mes para ver qué se usó.${
            negativos.length > 0
              ? ` ${mayuscula(negativos.join(' y '))} ${negativos.length === 1 ? 'queda' : 'quedan'} bajo cero: se devolvió a bodega más de lo que se sacó.`
              : ''
          }`}
        </p>
        {sinFecha && (
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`Sin fecha contable: ${valorConMoneda(sinFecha.valor, moneda)}, no entra en ningún mes.`}
          </p>
        )}
      </div>
      {onMes ? null : mes ? (
        <DetalleMes key={mes.mes} mes={mes} total={m.valor} moneda={moneda} />
      ) : (
        <p className="text-footnote text-muted-foreground">Sin consumo ese mes.</p>
      )}
    </div>
  )
}

/* --------------------------------------------------------------- Consulta */

function Selector({ etiqueta, value, onChange, children }: { etiqueta: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-footnote text-muted-foreground">
      {etiqueta}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-[44px] min-w-0 rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
      >
        {children}
      </select>
    </label>
  )
}

export interface ConsultaGastoMesProps {
  gasto: GastoPorMaquina
  areas: AnalisisIw39['areas']
  moneda: string | null
  /** Primer y último día con datos del MB51 (AAAA-MM-DD). */
  desde: string
  hasta: string
  /** Lleva a «Gasto por máquina» con esa máquina abierta. */
  onVer: (equipo: string) => void
}

/** Consulta por máquina y período: frase, tabla mes a mes y, al lado, la línea de tiempo del año. */
export function ConsultaGastoMes({ gasto: g, areas, moneda, desde, hasta, onVer }: ConsultaGastoMesProps) {
  const meses = mesesDelAnio(hasta.slice(0, 4)).filter((m) => m >= desde.slice(0, 7) && m <= hasta.slice(0, 7))
  const primero = meses[0] ?? hasta.slice(0, 7)
  const ultimo = meses[meses.length - 1] ?? hasta.slice(0, 7)
  const [equipo, setEquipo] = useState(g.maquinas[0]?.equipo ?? '')
  const [mesDesde, setMesDesde] = useState(primero)
  const [mesHasta, setMesHasta] = useState(ultimo)
  const maquina = g.maquinas.find((m) => m.equipo === equipo) ?? g.maquinas[0]
  const r = maquina ? gastoEnRango(maquina, mesDesde, mesHasta) : null
  const { ordenadas: mesesTabla, alternar, sentidoDe } = useOrden(r?.meses ?? [], [
    { id: 'mes', valor: (m) => m.mes },
    { id: 'ordenes', numero: true, valor: (m) => m.ordenes },
    { id: 'valor', numero: true, valor: (m) => m.valor },
  ])
  if (!maquina || !r) return null

  const opciones = g.maquinas.map((m) => ({ equipo: m.equipo, nombre: m.nombre || m.equipo, area: nombreArea(areas, m.ubicacion), valor: m.valor }))
  const cambiaDesde = (v: string) => {
    setMesDesde(v)
    if (v > mesHasta) setMesHasta(v)
  }
  const cambiaHasta = (v: string) => {
    setMesHasta(v)
    if (v < mesDesde) setMesDesde(v)
  }
  const opcionesMes = meses.map((m) => <option key={m} value={m}>{mayuscula(nombreMes(m))}</option>)

  return (
    <section aria-label="Gasto mes a mes" className="min-w-0 space-y-4">
      <div className="space-y-1">
        <h2 className="text-title3">Gasto mes a mes</h2>
        <p className="text-footnote text-muted-foreground">Elige una máquina y un período: el gasto de la máquina y sus componentes, por mes.</p>
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <div className="grid min-w-0 gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <BuscadorMaquina opciones={opciones} value={maquina.equipo} onChange={setEquipo} />
            <Selector etiqueta="Desde" value={mesDesde} onChange={cambiaDesde}>{opcionesMes}</Selector>
            <Selector etiqueta="Hasta" value={mesHasta} onChange={cambiaHasta}>{opcionesMes}</Selector>
          </div>

          <p className="text-body">
            <span className="font-semibold">{`${valorConMoneda(r.valor, moneda)} en ${ordenesTexto(r.ordenes)}.`}</span>
            {r.mayor && r.meses.length > 1 &&
              ` ${mayuscula(nombreMes(r.mayor.mes.mes as string, false))} concentra el ${cifra(r.mayor.parte * 100)} %: ${textoClases(r.mayor.mes)} con ${cifra(r.mayor.mes.materiales.length)} materiales.`}
            {r.valor < 0 && ' Queda bajo cero: en el período se devolvió a bodega más de lo que se sacó.'}
            {r.meses.length === 0 && ' Sin consumo en esos meses.'}
          </p>

          {r.meses.length > 0 && (
            <table className="w-full text-subhead">
              <thead>
                <tr className="border-b border-border text-left text-footnote text-muted-foreground">
                  <ThOrdenable sentido={sentidoDe('mes')} onOrdenar={() => alternar('mes')} className="font-normal">Mes</ThOrdenable>
                  <ThOrdenable sentido={sentidoDe('ordenes')} onOrdenar={() => alternar('ordenes')} alinear="right" className="font-normal">Órdenes</ThOrdenable>
                  <ThOrdenable sentido={sentidoDe('valor')} onOrdenar={() => alternar('valor')} alinear="right" className="font-normal">{moneda ?? 'Valor'}</ThOrdenable>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {mesesTabla.map((m) => (
                  <tr key={m.mes}>
                    <td className="py-3">{mayuscula(nombreMes(m.mes, false))}</td>
                    <td className="py-3 text-right tabular-nums">{cifra(m.ordenes)}</td>
                    <td className={`py-3 text-right tabular-nums ${m.valor < 0 ? 'text-warning' : ''}`}>{cifra(m.valor)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border font-semibold">
                  <th scope="row" className="py-3 text-left">Total</th>
                  <td className="py-3 text-right tabular-nums">{cifra(r.ordenes)}</td>
                  <td className="py-3 text-right tabular-nums">{cifra(r.valor)}</td>
                </tr>
              </tfoot>
            </table>
          )}
          {r.meses.length > 1 && (
            <p className="text-footnote text-muted-foreground">Una orden con consumo en dos meses cuenta una vez en el total.</p>
          )}
          <Button variant="plain" className="-ml-2 h-auto min-h-[44px] whitespace-normal text-left" onClick={() => onVer(maquina.equipo)}>
            {`Ver en Gasto por máquina › ${maquina.nombre || maquina.equipo}`}
          </Button>
        </div>

        <div className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <div className="space-y-1">
            <p className="break-words text-headline">{`${maquina.nombre || maquina.equipo} · ${nombreArea(areas, maquina.ubicacion)}`}</p>
            <p className="text-footnote tabular-nums text-muted-foreground">
              {`${maquina.equipo} · ${valorConMoneda(maquina.valor, moneda)} en el período · ${ordenesTexto(maquina.ordenes)}`}
            </p>
          </div>
          <p className="text-headline">{`Gasto por mes${moneda ? ` (${moneda})` : ''}`}</p>
          <GastoPorMesMaquina
            key={`${maquina.equipo}|${mesDesde}|${mesHasta}`}
            maquina={maquina}
            moneda={moneda}
            hasta={hasta}
            rango={{ desde: mesDesde, hasta: mesHasta }}
            inicial={r.mayor?.mes.mes ?? r.meses[0]?.mes ?? null}
          />
        </div>
      </div>
    </section>
  )
}
