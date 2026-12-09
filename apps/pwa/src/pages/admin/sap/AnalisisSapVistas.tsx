/**
 * Vistas PURAS del «Análisis» de SAP: se prueban con render y datos de mentira, sin Firestore.
 * - `AnalisisMb52Vista`: lo que sale del MB52 (cifras, barras por tipo, tabla de materiales con filtros).
 * - `AnalisisMb51Vista`: consumo del MB51 (cifras, barras por mes, tabla de materiales).
 * - `CruceStockConsumoVista`: MB52 × MB51, repuestos en cero que se usan y stock sin movimiento.
 * - `ReporteSinAnalisisVista`: IW29, IH08 (o MB51 e IW39 sin cargar) hasta que haya análisis para ellos. Sin cifras inventadas.
 * - `GlobalAnalisisVista`: qué cruces entre reportes son posibles y qué reporte falta para cada uno.
 */
import { useState, type ReactNode } from 'react'
import {
  Button,
  CampoBusqueda,
  Pill,
  SegmentedControl,
  ThOrdenable,
  UMBRAL_BUSQUEDA,
  useOrden,
  type ColumnaOrden,
} from '@/components/piel'
import type { AnalisisMb51, ConsumoMaterial } from '@/services/sap/analisisMb51'
import type { AnalisisMb52, MaterialStock } from '@/services/sap/analisisMb52'
import { DIAS_SALIDA_PRIORITARIO, type CruceStockConsumo, type RepuestoEnCero } from '@/services/sap/cruceStockConsumo'
import { precioUnitario } from '@/services/sap/precioUnitario'
import { normaliza, REPORTE_INFO, type CargaSap, type ReporteSap } from '@/services/sap/sapCarga'
import { cifra, conUnidad, fechaCorta, MESES, tituloUnitario, unitario, valorConMoneda } from './formatoSap'

const MOSTRAR_POR_VEZ = 50

/* ---------------------------------------------------------------- MB52 */

type FiltroMb52 = 'todos' | 'con-stock' | 'en-cero' | 'no-usar'

const SEGMENTOS_FILTRO: { value: FiltroMb52; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'con-stock', label: 'Con stock' },
  { value: 'en-cero', label: 'En cero' },
  { value: 'no-usar', label: '«NO USAR»' },
]

export interface AnalisisMb52VistaProps {
  analisis: AnalisisMb52
  datosAl: string
  porActualizar: boolean
  hayMb51: boolean
}

export function Cifra({ valor, detalle }: { valor: string; detalle: string }) {
  return (
    <div className="min-w-0 space-y-1 rounded-card bg-card p-4">
      <p className="text-stat tabular-nums text-foreground">{valor}</p>
      <p className="text-footnote text-muted-foreground">{detalle}</p>
    </div>
  )
}

export function AnalisisMb52Vista({ analisis: a, datosAl, porActualizar, hayMb51 }: AnalisisMb52VistaProps) {
  const tipos = a.porTipo.map((t) => t.tipo)
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<FiltroMb52>('todos')
  const [tipo, setTipo] = useState<string>(tipos.includes('ZREP') ? 'ZREP' : 'todos')

  const busqueda = normaliza(texto.trim())
  const filtrados = a.materiales.filter((m) => {
    if (tipo !== 'todos' && m.tipo !== tipo) return false
    if (filtro === 'con-stock' && !(m.cantidad > 0)) return false
    if (filtro === 'en-cero' && m.cantidad !== 0) return false
    if (filtro === 'no-usar' && !m.noUsar) return false
    if (busqueda === '') return true
    return normaliza(m.material).includes(busqueda) || normaliza(m.descripcion).includes(busqueda)
  })
  const columnasStock: ColumnaTabla<MaterialStock>[] = [
    COLUMNA_MATERIAL,
    {
      id: 'descripcion',
      titulo: 'Descripción',
      valor: (m) => m.descripcion,
      celda: (m) => (
        <>
          <span className="break-words">{m.descripcion}</span>
          {m.noUsar && <Pill tone="warning" className="ml-2">NO USAR</Pill>}
        </>
      ),
    },
    { id: 'stock', titulo: 'Stock', numero: true, valor: (m) => m.cantidad, celda: (m) => conUnidad(m.cantidad, m.unidad) },
    columnaUnitario(a.moneda),
    { id: 'valor', titulo: a.moneda ?? 'Valor', numero: true, valor: (m) => m.valor, celda: (m) => valorOTexto(m.valor) },
  ]

  const maxValor = Math.max(0, ...a.porTipo.map((t) => t.valor ?? 0))
  const maxN = Math.max(1, ...a.porTipo.map((t) => t.n))

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(datosAl)}</p>
        {porActualizar && <Pill tone="warning">Por actualizar</Pill>}
      {a.avisos.map((aviso) => (
        <p key={aviso} role="status" className="text-footnote text-muted-foreground">{aviso}</p>
      ))}
      {!hayMb51 && (
        <p className="text-footnote text-muted-foreground">
          Falta MB51 para saber qué ceros son urgentes y qué stock no se mueve.
        </p>
      )}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          valor={a.valorTotal === null ? 'Sin valor' : valorConMoneda(a.valorTotal, a.moneda)}
          detalle="valor del stock"
        />
        <Cifra valor={cifra(a.conStock)} detalle={`de ${cifra(a.totalMateriales)} materiales con stock`} />
        <Cifra valor={cifra(a.zrep.enCero)} detalle={`de ${cifra(a.zrep.total)} materiales ZREP en cero`} />
        <Cifra
          valor={a.materialesAl80 === null ? '—' : cifra(a.materialesAl80)}
          detalle="materiales suman el 80 % del valor"
        />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
        <section aria-label="Stock por tipo de material" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="text-headline">
            Valor por tipo de material{a.moneda ? ` (${a.moneda})` : ''}
          </p>
          <ul className="space-y-3">
            {a.porTipo.map((t) => {
              const pct = t.valor !== null ? (maxValor > 0 ? ((t.valor ?? 0) / maxValor) * 100 : 0) : (t.n / maxN) * 100
              return (
                <li key={t.tipo} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-footnote">
                    <span className="min-w-0 break-words">{t.tipo}</span>
                    <span className="shrink-0 tabular-nums">
                      {t.valor !== null ? cifra(t.valor) : `${cifra(t.n)} materiales`}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="space-y-1 text-footnote text-muted-foreground">
            <p className="tabular-nums">
              «NO USAR»: {cifra(a.noUsar.total)} materiales ({cifra(a.noUsar.conStock)} con stock).
            </p>
            <p className="tabular-nums">
              Con stock y valor 0: {a.conStockValorCero === null ? 'sin valor' : cifra(a.conStockValorCero)}.
            </p>
          </div>
        </section>

        <section aria-label="Materiales del stock" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="text-headline">Materiales</p>
          <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <CampoBusqueda value={texto} onChange={setTexto} etiqueta="Buscar material por código o descripción" />
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value)}
              aria-label="Tipo de material"
              className="min-h-[44px] min-w-0 rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
            >
              <option value="todos">Todos los tipos</option>
              {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <SegmentedControl<FiltroMb52>
            ariaLabel="Filtro de materiales"
            value={filtro}
            onChange={setFiltro}
            segments={SEGMENTOS_FILTRO}
          />

          <TablaMateriales
            filas={filtrados}
            columnas={columnasStock}
            reinicio={`${tipo}|${filtro}|${busqueda}`}
            vacio="Ningún material coincide con el filtro."
          />
        </section>
      </div>
    </div>
  )
}

/** Estado vacío del MB52: sin carga vigente, invita a subirla en Archivos. */
export function SinCargaMb52Vista({ onIrArchivos }: { onIrArchivos: () => void }) {
  return (
    <section className="space-y-3 rounded-card bg-card p-4">
      <p className="text-body">Sube el MB52 en Archivos para ver el stock, su valor y los materiales en cero.</p>
      <Button variant="plain" onClick={onIrArchivos}>Ir a Archivos</Button>
    </section>
  )
}

/** El archivo no trae las columnas que hacen falta para el análisis. */
export function ErrorColumnasVista({ reporte, faltan }: { reporte: Exclude<ReporteSap, 'OTRO'>; faltan: string[] }) {
  return (
    <p role="alert" className="text-footnote text-ink-crit">
      {`Al archivo ${reporte} le faltan columnas: ${faltan.join(', ')}. Vuelve a exportarlo desde SAP con esas columnas.`}
    </p>
  )
}

/* ---------------------------------------------------------------- MB51 */


function valorOTexto(valor: number | null): string {
  return valor === null ? 'Sin valor' : cifra(valor)
}

interface ColumnaTabla<T> extends ColumnaOrden<T> {
  titulo: string
  celda: (fila: T) => ReactNode
}

const COLUMNA_MATERIAL: ColumnaTabla<{ material: string }> = {
  id: 'material',
  titulo: 'Material',
  valor: (m) => m.material,
  celda: (m) => m.material,
}

const COLUMNA_DESCRIPCION: ColumnaTabla<{ descripcion: string }> = {
  id: 'descripcion',
  titulo: 'Descripción',
  valor: (m) => m.descripcion,
  celda: (m) => m.descripcion,
}

/** «USD/UN»: valor ÷ cantidad de la misma fila (`precioUnitario`). Igual en todas las tablas de materiales. */
function columnaUnitario<T extends { valor: number | null; cantidad: number }>(moneda: string | null): ColumnaTabla<T> {
  return {
    id: 'unitario',
    titulo: tituloUnitario(moneda),
    numero: true,
    valor: (m) => precioUnitario(m.valor, m.cantidad),
    celda: (m) => unitario(precioUnitario(m.valor, m.cantidad)),
  }
}

interface TablaMaterialesProps<T> {
  filas: T[]
  columnas: ColumnaTabla<T>[]
  /** Cambia con los filtros de fuera: vuelve a 50 filas sin perder el orden elegido. */
  reinicio?: string
  /** Buscador propio, si la lista pasa de 15 filas (la búsqueda de fuera ya filtró `filas`). */
  buscable?: boolean
  vacio?: string
}

/**
 * Tabla de materiales: encabezado fijo que ordena (clic, Enter o Espacio), 50 filas por vez y, si `buscable`,
 * buscador por código o descripción. Se ordena todo y después se corta: «Mostrar más» sigue el orden elegido.
 */
function TablaMateriales<T extends { material: string; descripcion: string }>({
  filas,
  columnas,
  reinicio = '',
  buscable = false,
  vacio = 'Ningún material coincide.',
}: TablaMaterialesProps<T>) {
  const [mostrar, setMostrar] = useState(MOSTRAR_POR_VEZ)
  const [texto, setTexto] = useState('')
  const [claveVista, setClaveVista] = useState(reinicio)
  if (claveVista !== reinicio) {
    setClaveVista(reinicio)
    setMostrar(MOSTRAR_POR_VEZ)
  }
  const conBuscador = buscable && filas.length > UMBRAL_BUSQUEDA
  const q = conBuscador ? normaliza(texto.trim()) : ''
  const buscadas = q === '' ? filas : filas.filter((m) => normaliza(m.material).includes(q) || normaliza(m.descripcion).includes(q))
  const { ordenadas, alternar, sentidoDe } = useOrden(buscadas, columnas)
  const visibles = ordenadas.slice(0, mostrar)
  const busca = (t: string) => {
    setTexto(t)
    setMostrar(MOSTRAR_POR_VEZ)
  }
  return (
    <>
      {conBuscador && <CampoBusqueda value={texto} onChange={busca} etiqueta="Buscar material por código o descripción" />}
      {visibles.length === 0 ? (
        <p className="text-footnote text-muted-foreground">{vacio}</p>
      ) : (
        <div className="max-h-[28rem] min-w-0 overflow-auto rounded-ctl pr-3">
          <table className="w-full min-w-[34rem] text-footnote">
            <thead className="sticky top-0 z-[1] bg-card align-bottom text-muted-foreground">
              <tr>
                {columnas.map((c) => (
                  <ThOrdenable
                    key={c.id}
                    sentido={sentidoDe(c.id)}
                    onOrdenar={() => alternar(c.id)}
                    alinear={c.numero ? 'right' : 'left'}
                    className="pr-3 font-normal last:pr-0"
                  >
                    {c.titulo}
                  </ThOrdenable>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibles.map((f) => (
                <tr key={f.material} className="border-t border-border">
                  {columnas.map((c) => (
                    <td
                      key={c.id}
                      className={`py-2 pr-3 tabular-nums last:pr-0 ${c.numero ? 'whitespace-nowrap text-right' : 'break-words'}`}
                    >
                      {c.celda(f)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-footnote tabular-nums text-muted-foreground">
          Mostrando {cifra(visibles.length)} de {cifra(ordenadas.length)}
        </p>
        {ordenadas.length > mostrar && (
          <Button variant="plain" onClick={() => setMostrar((n) => n + MOSTRAR_POR_VEZ)}>Mostrar más</Button>
        )}
      </div>
    </>
  )
}

/** Meses que el archivo no cubre enteros (primero y último): sin esta marca parecen una caída del consumo. */
function mesesIncompletos(desde: string | null, hasta: string | null): Set<string> {
  const incompletos = new Set<string>()
  if (desde !== null && Number(desde.slice(8)) > 7) incompletos.add(desde.slice(0, 7))
  if (hasta !== null) {
    const finDeMes = new Date(Number(hasta.slice(0, 4)), Number(hasta.slice(5, 7)), 0).getDate()
    if (Number(hasta.slice(8)) < finDeMes) incompletos.add(hasta.slice(0, 7))
  }
  return incompletos
}

function ConsumoPorMes({ analisis: a }: { analisis: AnalisisMb51 }) {
  const hayOrdenes = a.consumoOrdenes !== null
  const maximo = Math.max(1, ...a.porMes.map((m) => m.valor ?? 0))
  const incompletos = mesesIncompletos(a.desde, a.hasta)
  // 88 %: deja sitio para la cifra sobre la barra más alta.
  const alto = (n: number) => `${(Math.max(0, n) / maximo) * 88}%`
  return (
    <section aria-label="Consumo por mes" className="min-w-0 space-y-4 rounded-card bg-card p-4">
      <p className="text-headline">
        Consumo por mes{a.consumo === null ? '' : ` (miles${a.moneda ? ` de ${a.moneda}` : ''})`}
      </p>
      {a.consumo === null ? (
        <p className="text-footnote text-muted-foreground">Sin valores en el archivo.</p>
      ) : (
        <>
          {hayOrdenes && (
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-footnote text-muted-foreground">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded-full bg-primary" />A órdenes
              </span>
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 w-3 rounded-full bg-primary/40" />Resto (centros de costo y cargo personal)
              </span>
            </div>
          )}
          <div className="min-w-0 overflow-x-auto">
            <ul className="flex min-w-full gap-2">
              {a.porMes.map((m) => {
                const total = m.valor ?? 0
                const ordenes = m.valorOrdenes ?? 0
                const nombre = MESES[Number(m.mes.slice(5)) - 1] ?? m.mes
                return (
                  <li key={m.mes} className="relative min-w-8 flex-1 text-center text-caption tabular-nums">
                    <span className="sr-only">
                      {`${nombre} ${m.mes.slice(0, 4)}: ${valorConMoneda(total, a.moneda)}${hayOrdenes ? `, a órdenes ${cifra(ordenes)}` : ''}`}
                    </span>
                    <div aria-hidden="true">
                      <div className="flex h-64 flex-col justify-end">
                        <span className="pb-1">{cifra(total / 1000)}</span>
                        {hayOrdenes && (
                          <div className="mb-0.5 shrink-0 rounded-t bg-primary/40" style={{ height: alto(total - ordenes) }} />
                        )}
                        <div className="shrink-0 bg-primary" style={{ height: alto(hayOrdenes ? ordenes : total) }} />
                      </div>
                      <p className="pt-1 text-muted-foreground">{`${nombre}${incompletos.has(m.mes) ? '*' : ''}`}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
          {incompletos.size > 0 && <p className="text-footnote text-muted-foreground">* Mes incompleto en el archivo.</p>}
        </>
      )}
    </section>
  )
}

type FiltroMb51 = 'todos' | 'ordenes' | 'sin-orden'

const SEGMENTOS_MB51: { value: FiltroMb51; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'ordenes', label: 'A órdenes' },
  { value: 'sin-orden', label: 'Sin orden' },
]

export interface AnalisisMb51VistaProps {
  analisis: AnalisisMb51
  datosAl: string
  porActualizar: boolean
}

export function AnalisisMb51Vista({ analisis: a, datosAl, porActualizar }: AnalisisMb51VistaProps) {
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<FiltroMb51>('todos')
  const hayOrdenes = a.consumoOrdenes !== null
  const pctOrdenes =
    a.consumoOrdenes !== null && a.consumo !== null && a.consumo > 0
      ? ` (${cifra((a.consumoOrdenes / a.consumo) * 100)} %)`
      : ''

  const busqueda = normaliza(texto.trim())
  /** Valor que cuenta para el filtro «A órdenes» o «Sin orden». */
  const parte = (m: ConsumoMaterial) =>
    filtro === 'ordenes' ? (m.valorOrdenes ?? 0) : (m.valor ?? 0) - (m.valorOrdenes ?? 0)
  const buscados = a.materiales.filter(
    (m) => busqueda === '' || normaliza(m.material).includes(busqueda) || normaliza(m.descripcion).includes(busqueda),
  )
  const filas =
    filtro === 'todos' ? buscados : buscados.filter((m) => parte(m) >= 0.01).sort((x, y) => parte(y) - parte(x))

  const columnas: ColumnaTabla<ConsumoMaterial>[] = [
    COLUMNA_MATERIAL,
    COLUMNA_DESCRIPCION,
    { id: 'cantidad', titulo: 'Cantidad', numero: true, valor: (m) => m.cantidad, celda: (m) => conUnidad(m.cantidad, m.unidad) },
    { id: 'dias', titulo: 'Días con salida', numero: true, valor: (m) => m.diasConSalida, celda: (m) => cifra(m.diasConSalida) },
    ...(hayOrdenes
      ? [{
          id: 'ordenes',
          titulo: 'A órdenes',
          numero: true,
          valor: (m: ConsumoMaterial) => m.valorOrdenes,
          celda: (m: ConsumoMaterial) => valorOTexto(m.valorOrdenes),
        }]
      : []),
    columnaUnitario(a.moneda),
    { id: 'valor', titulo: a.moneda ?? 'Valor', numero: true, valor: (m) => m.valor, celda: (m) => valorOTexto(m.valor) },
  ]

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(datosAl)}</p>
        {porActualizar && <Pill tone="warning">Por actualizar</Pill>}
        {a.avisos.map((aviso) => (
          <p key={aviso} role="status" className="text-footnote text-muted-foreground">{aviso}</p>
        ))}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          valor={a.consumo === null ? 'Sin valor' : valorConMoneda(a.consumo, a.moneda)}
          detalle="consumo neto de toda la bodega"
        />
        <Cifra
          valor={a.consumoOrdenes === null ? 'Sin valor' : valorConMoneda(a.consumoOrdenes, a.moneda)}
          detalle={`cargado a órdenes de trabajo${pctOrdenes}`}
        />
        <Cifra valor={a.compras === null ? 'Sin valor' : valorConMoneda(a.compras, a.moneda)} detalle="en compras recibidas" />
        <Cifra
          valor={cifra(a.movimientos)}
          detalle={a.desde && a.hasta ? `movimientos, del ${fechaCorta(a.desde)} al ${fechaCorta(a.hasta)}` : 'movimientos'}
        />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] lg:items-start">
        <ConsumoPorMes analisis={a} />
        <section aria-label="Materiales consumidos" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="text-headline">Materiales con más consumo</p>
          <div className="grid min-w-0 gap-3 xl:grid-cols-[minmax(0,1fr)_auto]">
            <CampoBusqueda value={texto} onChange={setTexto} etiqueta="Buscar material por código o descripción" />
            {hayOrdenes && (
              <SegmentedControl<FiltroMb51>
                ariaLabel="Filtro de consumo"
                value={filtro}
                onChange={setFiltro}
                segments={SEGMENTOS_MB51}
                ajustado
              />
            )}
          </div>
          <TablaMateriales filas={filas} columnas={columnas} reinicio={`${filtro}|${busqueda}`} />
        </section>
      </div>
    </div>
  )
}

/* ---------------------------------------------------------------- MB52 × MB51 */

export interface CruceStockConsumoVistaProps {
  cruce: CruceStockConsumo
  monedaStock: string | null
  monedaConsumo: string | null
  stockAl: string
  consumoHasta: string | null
  /** Reportes ya vencidos: «MB52», «MB51». */
  porActualizar: string[]
}

type FiltroCruce = 'prioritarios' | 'todos'

const SEGMENTOS_CRUCE: { value: FiltroCruce; label: string }[] = [
  { value: 'prioritarios', label: 'Prioritarios' },
  { value: 'todos', label: 'Todos' },
]

export function CruceStockConsumoVista({
  cruce: c,
  monedaStock,
  monedaConsumo,
  stockAl,
  consumoHasta,
  porActualizar,
}: CruceStockConsumoVistaProps) {
  const [filtro, setFiltro] = useState<FiltroCruce>('prioritarios')
  const enCero = filtro === 'todos' ? c.enCeroConConsumo : c.enCeroConConsumo.filter((m) => m.prioritario)

  const columnasCero: ColumnaTabla<RepuestoEnCero>[] = [
    COLUMNA_MATERIAL,
    COLUMNA_DESCRIPCION,
    { id: 'dias', titulo: 'Días con salida', numero: true, valor: (m) => m.diasConSalida, celda: (m) => cifra(m.diasConSalida) },
    { id: 'cantidad', titulo: 'Consumo', numero: true, valor: (m) => m.cantidad, celda: (m) => conUnidad(m.cantidad, m.unidad) },
    {
      id: 'ultima',
      titulo: 'Última salida',
      numero: true,
      valor: (m) => m.ultimaSalida,
      celda: (m) => (m.ultimaSalida ? fechaCorta(m.ultimaSalida) : '—'),
    },
    columnaUnitario(monedaConsumo),
    { id: 'valor', titulo: monedaConsumo ?? 'Valor', numero: true, valor: (m) => m.valor, celda: (m) => valorOTexto(m.valor) },
  ]
  const columnasQuietos: ColumnaTabla<MaterialStock>[] = [
    COLUMNA_MATERIAL,
    COLUMNA_DESCRIPCION,
    { id: 'cantidad', titulo: 'Stock', numero: true, valor: (m) => m.cantidad, celda: (m) => conUnidad(m.cantidad, m.unidad) },
    columnaUnitario(monedaStock),
    { id: 'valor', titulo: monedaStock ?? 'Valor', numero: true, valor: (m) => m.valor, celda: (m) => valorOTexto(m.valor) },
  ]

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">
          {`Stock al ${fechaCorta(stockAl)}${c.desde && consumoHasta ? ` · Consumo del ${fechaCorta(c.desde)} al ${fechaCorta(consumoHasta)}` : ''}`}
        </p>
        {porActualizar.map((r) => <Pill key={r} tone="warning">{`${r} por actualizar`}</Pill>)}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra valor={cifra(c.prioritarios)} detalle="repuestos en cero prioritarios" />
        <Cifra valor={cifra(c.enCeroConConsumo.length)} detalle={`en cero con consumo, de ${cifra(c.zrepEnCero)} ZREP en cero`} />
        <Cifra valor={cifra(c.sinMovimiento.length)} detalle="ZREP con stock y sin movimiento" />
        <Cifra
          valor={c.valorSinMovimiento === null ? 'Sin valor' : valorConMoneda(c.valorSinMovimiento, monedaStock)}
          detalle="valor del stock sin movimiento"
        />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <section aria-label="Repuestos en cero con consumo" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <div className="flex min-h-11 flex-wrap items-center justify-between gap-3">
            <p className="text-headline">En cero y se usan</p>
            <SegmentedControl<FiltroCruce>
              ariaLabel="Filtro de repuestos en cero"
              value={filtro}
              onChange={setFiltro}
              segments={SEGMENTOS_CRUCE}
              ajustado
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-footnote text-muted-foreground">
            <Pill tone="warning">Criterio propuesto</Pill>
            <p>{`Prioritario: salidas en ${DIAS_SALIDA_PRIORITARIO} o más días distintos. No muestra si ya hay un pedido en curso.`}</p>
          </div>
          <TablaMateriales filas={enCero} columnas={columnasCero} reinicio={filtro} buscable />
        </section>

        <section aria-label="Repuestos con stock sin movimiento" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="flex min-h-11 items-center text-headline">Con stock y sin movimiento</p>
          <p className="text-footnote tabular-nums text-muted-foreground">
            {`${c.desde ? `Desde el ${fechaCorta(c.desde)}. ` : ''}No significa que sobren: algunos pueden ser críticos.`}
          </p>
          <TablaMateriales filas={c.sinMovimiento} columnas={columnasQuietos} buscable />
        </section>
      </div>
    </div>
  )
}

/* ------------------------------------------- IW29 / IW39 / IH08 */

const QUE_RESPONDE: Record<Exclude<ReporteSap, 'MB52' | 'OTRO'>, string> = {
  MB51: 'qué ceros son urgentes y qué stock no se mueve',
  IW29: 'las fallas y avisos por equipo',
  IW39: 'el estado de las órdenes de trabajo',
  IH08: 'a qué equipo pertenece cada dato',
}

export function ReporteSinAnalisisVista({ reporte, carga }: { reporte: Exclude<ReporteSap, 'MB52' | 'OTRO'>; carga: CargaSap | null }) {
  if (carga === null) {
    return (
      <section className="space-y-2 rounded-card bg-card p-4">
        <p className="text-headline">{REPORTE_INFO[reporte].nombre}</p>
        <p className="text-body">
          Sube el {reporte} en Archivos. Con él sabremos {QUE_RESPONDE[reporte]}.
        </p>
      </section>
    )
  }
  return (
    <section className="min-w-0 space-y-4 rounded-card bg-card p-4">
      <div className="space-y-1">
        <p className="text-headline">{REPORTE_INFO[reporte].nombre}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(carga.datosAl)}</p>
      </div>
      <p className="text-body">
        Cargado con {cifra(carga.totalFilas)} filas. El análisis se construye con tus columnas reales.
      </p>
      <div className="space-y-2">
        <p className="text-subhead font-semibold">Columnas del archivo</p>
        <ul className="flex flex-wrap gap-2">
          {carga.columnas.map((c, i) => (
            <li key={`${c}-${i}`} className="rounded-ctl bg-muted px-3 py-1 text-footnote break-words">{c}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Global */

export type CargadosAnalisis = Record<'MB52' | 'MB51' | 'IW29' | 'IW39' | 'IH08', boolean>

/** Cruces ya construidos: solo se listan mientras les falte un reporte. */
const CRUCES_LISTOS = new Set(['Stock + consumo', 'Consumo + órdenes + equipos'])

const CRUCES: { nombre: string; responde: string; requiere: (keyof CargadosAnalisis)[] }[] = [
  { nombre: 'Stock + consumo', responde: 'Stock por agotarse', requiere: ['MB52', 'MB51'] },
  { nombre: 'Consumo + órdenes + equipos', responde: 'Repuestos por máquina', requiere: ['MB52', 'MB51', 'IW39', 'IH08'] },
  { nombre: 'Órdenes + avisos + equipos', responde: 'Costo y fallas por equipo', requiere: ['IW39', 'IW29', 'IH08'] },
]

/** Cruces por construir, más los construidos a los que les falta un reporte. */
export function GlobalAnalisisVista({ cargados }: { cargados: CargadosAnalisis }) {
  const pendientes = CRUCES.filter((c) => !CRUCES_LISTOS.has(c.nombre) || !c.requiere.every((r) => cargados[r]))
  const faltanDe = (c: (typeof CRUCES)[number]) => c.requiere.filter((r) => !cargados[r])
  const { ordenadas, alternar, sentidoDe } = useOrden(pendientes, [
    { id: 'cruce', valor: (c) => c.nombre },
    { id: 'responde', valor: (c) => c.responde },
    { id: 'estado', numero: true, valor: (c) => faltanDe(c).length },
  ])
  return (
    <section className="min-w-0 space-y-4 rounded-card bg-card p-4">
      <div className="space-y-1">
        <p className="text-headline">Próximos cruces</p>
        <p className="text-footnote text-muted-foreground">Cada cruce necesita sus reportes cargados. Sin cifras hasta que estén.</p>
      </div>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[28rem] text-footnote">
          <thead className="text-muted-foreground">
            <tr>
              <ThOrdenable sentido={sentidoDe('cruce')} onOrdenar={() => alternar('cruce')} className="pr-3 font-normal">Cruce</ThOrdenable>
              <ThOrdenable sentido={sentidoDe('responde')} onOrdenar={() => alternar('responde')} className="pr-3 font-normal">Responde</ThOrdenable>
              <ThOrdenable sentido={sentidoDe('estado')} onOrdenar={() => alternar('estado')} className="font-normal">Estado</ThOrdenable>
            </tr>
          </thead>
          <tbody>
            {ordenadas.map((c) => {
              const faltan = faltanDe(c)
              return (
                <tr key={c.nombre} className="border-t border-border align-top">
                  <td className="py-3 pr-3">
                    <p className="text-body">{c.nombre}</p>
                    <p className="text-footnote text-muted-foreground">{c.requiere.join(' + ')}</p>
                  </td>
                  <td className="py-3 pr-3">{c.responde}</td>
                  <td className="py-3">
                    {faltan.length === 0 ? (
                      <Pill tone="ok">Listo para construir</Pill>
                    ) : (
                      <div className="space-y-1">
                        <Pill tone="warning">Faltan datos</Pill>
                        <p className="text-footnote text-muted-foreground">Falta {faltan.join(', ')}</p>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
