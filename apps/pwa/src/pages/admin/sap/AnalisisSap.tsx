/**
 * «Análisis» de SAP: contenedor. Lee las cargas vigentes de Firestore y las filas de cada reporte (pesan varios
 * MB: salvo el MB52, cada uno se lee al abrir la primera pestaña que lo usa; Resumen, Máquinas, Mes a mes,
 * Críticos y Preguntas los leen todos), y decide qué vista pintar. Navegación en UNA fila de pestañas subrayadas
 * (análisis | reportes), forma B aprobada el 09-12. La lógica está en `services/sap/` y la
 * presentación en `AnalisisSapVistas.tsx`, que se prueba sin Firestore.
 */
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Activity, AlertTriangle, BarChart3, Bell, ChevronRight, ClipboardList, Cog, HelpCircle, LayoutGrid, Package, Search, Warehouse, Wrench } from 'lucide-react'
import { PestanasSubrayadas, type PestanaSubrayada } from '@/components/piel'
import { analizaIh08, resumeEquipos, type ResultadoIh08 } from '@/services/sap/analisisIh08'
import { analizaIw29, resumeAvisos, type ResultadoIw29 } from '@/services/sap/analisisIw29'
import { analizaIw39, resumeOrdenes, type ResultadoIw39 } from '@/services/sap/analisisIw39'
import { analizaMb51, type ResultadoMb51 } from '@/services/sap/analisisMb51'
import { analizaMb52, type ResultadoMb52 } from '@/services/sap/analisisMb52'
import { cruzaStockConsumo } from '@/services/sap/cruceStockConsumo'
import { cruzaGastoPorMaquina } from '@/services/sap/gastoPorMaquina'
import { lineaDeVida } from '@/services/sap/lineaDeVida'
import { filasEnPeriodo, periodoDe, type Periodo } from '@/services/sap/periodoSap'
import { correctivosPorMaquina, paradasSinResolver, repuestosCriticosEnCero } from '@/services/sap/preguntasSap'
import { fechaCorta } from './formatoSap'
import { estadoReporte, fechaLocalIso, type CargaSap, type EstadoVigencia, type ReporteSap } from '@/services/sap/sapCarga'
import { useCargasSap, useFilasCarga } from '@/services/sap/sapCarga.service'
import {
  AnalisisMb51Vista,
  AnalisisMb52Vista,
  CruceStockConsumoVista,
  ErrorColumnasVista,
  GlobalAnalisisVista,
  ReporteSinAnalisisVista,
  SinCargaMb52Vista,
  type CargadosAnalisis,
} from './AnalisisSapVistas'
import { ConsultaGastoMes } from './GastoPorMesVista'
import { AvisosVista, EquiposVista, GastoPorMaquinaVista, OrdenesVista, type FocoMaquinas } from './MaquinasOrdenesVistas'
import { PantallaMaquina, PantallaRepuesto, ResumenGlobal } from './PantallasNivel'
import { PreguntasVista } from './PreguntasVista'
import { CriticosVista } from './CriticosVista'
import { candidatosCriticos, fichaCritico } from '@/services/sap/repuestosCriticos'
import { useCriticosGuardados, type CriticoGuardado } from '@/services/sap/criticosSap.service'
import { preguntasQueResponde, type DestinoPregunta, type Leido } from './preguntasQueResponde'
import { BuscadorSapVista, FichaRepuestoSap } from './BuscadorSapVista'
import { fichaSap, indiceBuscable } from '@/services/sap/buscadorSap'
import { useBodegaPwa, useCatalogoPwa, useEventosConRepuestos, useRepuestoPwa } from '@/services/sap/buscadorSap.service'

/** Análisis que cruzan reportes (antes «Global» y «MB52 › Repuestos críticos»). */
type VistaAnalisis = 'buscar' | 'resumen' | 'maquinas' | 'mes' | 'criticos' | 'preguntas' | 'bodega'
/** Un reporte solo. */
type VistaReporte = 'MB52' | 'MB51' | 'IW29' | 'IW39' | 'IH08'
/** Una sola fila de pestañas: cada una es una pantalla (antes reporte → vista → segmento). */
type Vista = VistaAnalisis | VistaReporte

const ROTULOS = ['Análisis', 'Reportes SAP'] as const

/** «Reportes SAP» va plegado en un desplegable (opción A aprobada el 09-12): así la fila cabe a 1230 px. */
const DESPLEGABLES = [false, true] as const

const TEXTO_ESTADO: Record<EstadoVigencia['estado'], string> = {
  'al-dia': 'al día',
  'por-actualizar': 'por actualizar',
  guardado: 'guardado',
  'sin-cargar': 'sin cargar',
}

/** «08-12 · al día» o «sin cargar»: la fecha de los datos de la carga vigente y su estado. */
function detalleCarga(v: EstadoVigencia): string {
  if (!v.vigente) return TEXTO_ESTADO['sin-cargar']
  const [, m, d] = v.vigente.datosAl.split('-')
  return `${d}-${m} · ${TEXTO_ESTADO[v.estado]}`
}

const PESTANAS: readonly (readonly PestanaSubrayada<Vista>[])[] = [
  [
    { value: 'buscar', label: 'Buscar', icono: Search },
    { value: 'resumen', label: 'Resumen', icono: LayoutGrid },
    { value: 'maquinas', label: 'Máquinas', icono: Cog },
    { value: 'mes', label: 'Gasto mes a mes', icono: BarChart3 },
    { value: 'criticos', label: 'Repuestos críticos', icono: AlertTriangle },
    { value: 'preguntas', label: 'Preguntas', icono: HelpCircle },
    { value: 'bodega', label: 'Bodega', icono: Warehouse },
  ],
  [
    { value: 'MB52', codigo: 'MB52', label: 'Stock', icono: Package },
    { value: 'MB51', codigo: 'MB51', label: 'Consumo', icono: Activity },
    { value: 'IW29', codigo: 'IW29', label: 'Avisos', icono: Bell },
    { value: 'IW39', codigo: 'IW39', label: 'Órdenes', icono: ClipboardList },
    { value: 'IH08', codigo: 'IH08', label: 'Equipos', icono: Wrench },
  ],
]

/** Vistas de análisis con pantalla de máquina o repuesto (`?maquina=&repuesto=`) en vez de su contenido. */
const CON_NIVEL: readonly Vista[] = ['resumen', 'maquinas', 'mes', 'preguntas', 'bodega']

/** Reportes que lee cada pestaña (el MB52 siempre). Una vez pedido queda pedido. */
const LEE: Record<Vista, readonly ReporteSap[]> = {
  // Buscar: stock (MB52), cambios (MB51) y la orden de cada cambio (IW39).
  buscar: ['MB51', 'IW39', 'IW29'],
  // Resumen, Máquinas, Mes a mes y Preguntas cruzan los cinco (las preguntas, todos).
  resumen: ['MB51', 'IW39', 'IH08', 'IW29'],
  maquinas: ['MB51', 'IW39', 'IH08', 'IW29'],
  mes: ['MB51', 'IW39', 'IH08', 'IW29'],
  preguntas: ['MB51', 'IW39', 'IH08', 'IW29'],
  criticos: ['MB51', 'IW39', 'IH08', 'IW29'],
  // Bodega cruza MB52 × MB51; su lista de cruces solo mira qué hay cargado.
  bodega: ['MB51'],
  MB52: [],
  MB51: ['MB51'],
  IW39: ['IW39'],
  IW29: ['IW29', 'IH08', 'IW39'],
  IH08: ['IH08', 'IW29', 'IW39'],
}

/** Fecha propia de cada reporte para el período (IW39 lo aplica en su resumen: sus atrasadas pueden ser de antes). */
const FECHA_IW29 = ['fe.notif.', 'fecha de aviso', 'fecha aviso'] as const
const FECHA_MB51 = ['fecha contabiliz.', 'fecha contabilizacion', 'fecha de contabilizacion'] as const
/** Reporte cuya «datos al» fija el período que se muestra en cada pestaña. */
const REPORTE_PERIODO: Record<Vista, ReporteSap> = {
  buscar: 'MB51', resumen: 'MB51', maquinas: 'MB51', mes: 'MB51', criticos: 'MB51', preguntas: 'MB51', bodega: 'MB51',
  MB52: 'MB52', MB51: 'MB51', IW29: 'IW29', IW39: 'IW39', IH08: 'IW39',
}

const textoPeriodo = (p: Periodo) => `del ${fechaCorta(p.desde)} al ${fechaCorta(p.hasta)}`

interface AnalisisSapProps {
  onIrArchivos: () => void
}

function MensajeError({ children }: { children: string }) {
  return <p role="alert" className="text-footnote text-ink-crit">{children}</p>
}

/** Lectura y análisis de un reporte: sin carga, leyendo, error o resultado. */
interface Lectura<R> {
  carga: CargaSap | null
  porActualizar: boolean
  error: string | null
  resultado: R | null
}

/** Lee las filas de la carga y las analiza una sola vez; `analiza` debe ser estable (función de módulo). */
function useAnalisis<R>(
  vigencia: ReturnType<typeof estadoReporte>,
  pedir: boolean,
  analiza: (columnas: readonly string[], filas: readonly string[][]) => R,
  /** Columna de fecha (variantes) que deja solo las filas del período; sin ella, todo el archivo. */
  fechaPeriodo?: readonly string[],
): Lectura<R> {
  const carga = vigencia.vigente
  const { filas, error } = useFilasCarga(pedir ? carga : null)
  const columnas = carga?.columnas
  const datosAl = carga?.datosAl
  const resultado = useMemo(
    () =>
      columnas && filas
        ? analiza(columnas, fechaPeriodo && datosAl ? filasEnPeriodo(columnas, filas, fechaPeriodo, periodoDe(datosAl)) : filas)
        : null,
    [columnas, filas, analiza, fechaPeriodo, datosAl],
  )
  const porActualizar = vigencia.estado === 'por-actualizar'
  // Objeto estable mientras no cambie nada: las preguntas de Global se memorizan sobre él.
  return useMemo(() => ({ carga, porActualizar, error, resultado }), [carga, porActualizar, error, resultado])
}

function Cargando() {
  return <p className="text-footnote text-muted-foreground">Cargando el análisis…</p>
}

function ContenidoMb52({
  lectura: { carga, porActualizar, error, resultado },
  hayMb51,
  onIrArchivos,
}: {
  lectura: Lectura<ResultadoMb52>
  hayMb51: boolean
  onIrArchivos: () => void
}) {
  if (!carga) return <SinCargaMb52Vista onIrArchivos={onIrArchivos} />
  if (error) return <MensajeError>{`No pude leer el MB52: ${error}`}</MensajeError>
  if (resultado === null) return <Cargando />
  if (!resultado.ok) return <ErrorColumnasVista reporte="MB52" faltan={resultado.faltan} />

  return (
    <AnalisisMb52Vista
      analisis={resultado.analisis}
      datosAl={carga.datosAl}
      porActualizar={porActualizar}
      hayMb51={hayMb51}
    />
  )
}

function ContenidoMb51({ lectura: { carga, porActualizar, error, resultado } }: { lectura: Lectura<ResultadoMb51> }) {
  if (!carga) return <ReporteSinAnalisisVista reporte="MB51" carga={null} />
  if (error) return <MensajeError>{`No pude leer el MB51: ${error}`}</MensajeError>
  if (resultado === null) return <Cargando />
  if (!resultado.ok) return <ErrorColumnasVista reporte="MB51" faltan={resultado.faltan} />

  return <AnalisisMb51Vista analisis={resultado.analisis} datosAl={carga.datosAl} porActualizar={porActualizar} />
}

/** El cruce necesita los dos reportes; si falta uno, lo dice la lista de cruces de abajo. */
function ContenidoCruce({ mb52, mb51 }: { mb52: Lectura<ResultadoMb52>; mb51: Lectura<ResultadoMb51> }) {
  const stock = mb52.resultado?.ok ? mb52.resultado.analisis : null
  const consumo = mb51.resultado?.ok ? mb51.resultado.analisis : null
  const cruce = useMemo(() => (stock && consumo ? cruzaStockConsumo(stock, consumo) : null), [stock, consumo])

  if (!mb52.carga || !mb51.carga) return null
  if (mb52.error) return <MensajeError>{`No pude leer el MB52: ${mb52.error}`}</MensajeError>
  if (mb51.error) return <MensajeError>{`No pude leer el MB51: ${mb51.error}`}</MensajeError>
  if (mb52.resultado?.ok === false) return <ErrorColumnasVista reporte="MB52" faltan={mb52.resultado.faltan} />
  if (mb51.resultado?.ok === false) return <ErrorColumnasVista reporte="MB51" faltan={mb51.resultado.faltan} />
  if (!cruce || !stock || !consumo) return <Cargando />

  return (
    <CruceStockConsumoVista
      cruce={cruce}
      monedaStock={stock.moneda}
      monedaConsumo={consumo.moneda}
      stockAl={mb52.carga.datosAl}
      consumoHasta={consumo.hasta}
      porActualizar={[...(mb52.porActualizar ? ['MB52'] : []), ...(mb51.porActualizar ? ['MB51'] : [])]}
    />
  )
}

function ContenidoIw39({ lectura: { carga, porActualizar, error, resultado } }: { lectura: Lectura<ResultadoIw39> }) {
  const analisis = resultado?.ok ? resultado.analisis : null
  const datosAl = carga?.datosAl
  const resumen = useMemo(() => (analisis && datosAl ? resumeOrdenes(analisis, datosAl) : null), [analisis, datosAl])

  if (!carga) return <ReporteSinAnalisisVista reporte="IW39" carga={null} />
  if (error) return <MensajeError>{`No pude leer el IW39: ${error}`}</MensajeError>
  if (resultado?.ok === false) return <ErrorColumnasVista reporte="IW39" faltan={resultado.faltan} />
  if (!analisis || !resumen) return <Cargando />

  return (
    <OrdenesVista
      resumen={resumen}
      areas={analisis.areas}
      avisos={analisis.avisos}
      datosAl={carga.datosAl}
      porActualizar={porActualizar}
    />
  )
}

/** Avisos: IW29 + IH08 (máquina principal). El IW39 solo se usa si ya se leyó, para la nota de órdenes fuera. */
function ContenidoIw29({ iw29, ih08, iw39 }: { iw29: Lectura<ResultadoIw29>; ih08: Lectura<ResultadoIh08>; iw39: Lectura<ResultadoIw39> }) {
  const analisis = iw29.resultado?.ok ? iw29.resultado.analisis : null
  const equipos = ih08.resultado?.ok ? ih08.resultado.analisis : null
  const ordenes = iw39.resultado?.ok ? iw39.resultado.analisis.ordenes : null
  const datosAl = iw29.carga?.datosAl
  const sinIh08 = !ih08.carga || ih08.error !== null || ih08.resultado?.ok === false
  const resumen = useMemo(
    () => (analisis && datosAl && (equipos || sinIh08) ? resumeAvisos(analisis, datosAl, equipos, ordenes) : null),
    [analisis, datosAl, equipos, sinIh08, ordenes],
  )
  const paradas = useMemo(() => (analisis && ordenes ? paradasSinResolver(analisis.avisos, ordenes) : null), [analisis, ordenes])

  if (!iw29.carga) return <ReporteSinAnalisisVista reporte="IW29" carga={null} />
  if (iw29.error) return <MensajeError>{`No pude leer el IW29: ${iw29.error}`}</MensajeError>
  if (iw29.resultado?.ok === false) return <ErrorColumnasVista reporte="IW29" faltan={iw29.resultado.faltan} />
  if (!analisis || !resumen) return <Cargando />

  return (
    <>
      {sinIh08 && <p className="text-footnote text-muted-foreground">Sin el IH08 los avisos se agrupan por equipo, no por máquina principal.</p>}
      <AvisosVista
        resumen={resumen}
        areas={analisis.areas}
        advertencias={analisis.advertencias}
        datosAl={iw29.carga.datosAl}
        porActualizar={iw29.porActualizar}
        paradasSinResolver={paradas}
      />
    </>
  )
}

/** Equipos: IH08, cruzado con el IW29 (avisos) y el IW39 (preventivas) si están. */
function ContenidoIh08({ ih08, iw29, iw39 }: { ih08: Lectura<ResultadoIh08>; iw29: Lectura<ResultadoIw29>; iw39: Lectura<ResultadoIw39> }) {
  const equipos = ih08.resultado?.ok ? ih08.resultado.analisis : null
  const avisos = iw29.resultado?.ok ? iw29.resultado.analisis : null
  const ordenes = iw39.resultado?.ok ? iw39.resultado.analisis : null
  // Un reporte que no está, no se pudo leer o no trae sus columnas no frena la vista: solo faltan sus cifras.
  const fuera = (l: Lectura<{ ok: boolean }>) => !l.carga || l.error !== null || l.resultado?.ok === false
  const sinIw29 = fuera(iw29)
  const sinIw39 = fuera(iw39)
  const datosAl = iw39.carga?.datosAl ?? ih08.carga?.datosAl ?? ''
  const resumen = useMemo(
    () =>
      equipos && (avisos || sinIw29) && (ordenes || sinIw39)
        ? resumeEquipos(equipos, avisos?.avisos ?? null, ordenes?.ordenes ?? null, periodoDe(datosAl))
        : null,
    [equipos, avisos, ordenes, sinIw29, sinIw39, datosAl],
  )

  if (!ih08.carga) return <ReporteSinAnalisisVista reporte="IH08" carga={null} />
  if (ih08.error) return <MensajeError>{`No pude leer el IH08: ${ih08.error}`}</MensajeError>
  if (ih08.resultado?.ok === false) return <ErrorColumnasVista reporte="IH08" faltan={ih08.resultado.faltan} />
  if (!resumen) return <Cargando />

  return (
    <EquiposVista
      resumen={resumen}
      areas={avisos?.areas ?? ordenes?.areas ?? new Map()}
      datosAl={ih08.carga.datosAl}
      periodo={textoPeriodo(periodoDe(datosAl))}
      porActualizar={[...(ih08.porActualizar ? ['IH08'] : []), ...(iw29.porActualizar ? ['IW29'] : []), ...(iw39.porActualizar ? ['IW39'] : [])]}
      faltan={[...(sinIw29 ? ['IW29'] : []), ...(sinIw39 ? ['IW39'] : [])]}
    />
  )
}

interface LecturasMaquinas {
  MB52: Lectura<ResultadoMb52>
  MB51: Lectura<ResultadoMb51>
  IW39: Lectura<ResultadoIw39>
  IH08: Lectura<ResultadoIh08>
  /** Opcional: sin él no hay orden «Más correctivos» por avisos. */
  IW29: Lectura<ResultadoIw29>
}

/** Una lectura como la piden las preguntas: sin carga, leyendo, error o lista. */
function leido<T>(l: Lectura<{ ok: true; analisis: T } | { ok: false; faltan: string[] }>): Leido<T> {
  if (!l.carga) return { estado: 'falta' }
  if (l.error !== null || l.resultado?.ok === false) return { estado: 'error' }
  if (!l.resultado) return { estado: 'cargando' }
  return { estado: 'listo', analisis: l.resultado.analisis, datosAl: l.carga.datosAl }
}

/** Portada de Global: las 23 preguntas con su cifra; cada una lleva a su detalle. */
function ContenidoPreguntas({ lecturas, onIr }: { lecturas: LecturasMaquinas; onIr: (d: DestinoPregunta) => void }) {
  const { MB52, MB51, IW29, IW39, IH08 } = lecturas
  const filas = useMemo(
    () => preguntasQueResponde({ MB52: leido(MB52), MB51: leido(MB51), IW29: leido(IW29), IW39: leido(IW39), IH08: leido(IH08) }),
    [MB52, MB51, IW29, IW39, IH08],
  )
  return <PreguntasVista filas={filas} onIr={onIr} />
}

/** Cruce MB51 × IW39 × IH08 × MB52; undefined mientras falte alguno, null si el MB51 no tiene valores confiables. */
function useGastoMaquinas({ MB52, MB51, IW39, IH08 }: LecturasMaquinas) {
  const stock = MB52.resultado?.ok ? MB52.resultado.analisis : null
  const consumo = MB51.resultado?.ok ? MB51.resultado.analisis : null
  const ordenes = IW39.resultado?.ok ? IW39.resultado.analisis : null
  const equipos = IH08.resultado?.ok ? IH08.resultado.analisis : null
  const gasto = useMemo(
    () => (stock && consumo && ordenes && equipos ? cruzaGastoPorMaquina(consumo, ordenes, equipos, stock) : undefined),
    [stock, consumo, ordenes, equipos],
  )
  return { gasto, consumo, ordenes, equipos }
}

/** Línea de vida de un material: movimientos MB51 hacia atrás desde el stock MB52 de hoy. */
function useVidaDe(lecturas: LecturasMaquinas) {
  const { consumo, ordenes } = useGastoMaquinas(lecturas)
  const stockMb52 = lecturas.MB52.resultado?.ok ? lecturas.MB52.resultado.analisis : null
  return useMemo(() => {
    if (!consumo || !ordenes || !stockMb52) return undefined
    const stockDe = new Map(stockMb52.materiales.map((x) => [x.material, x.cantidad]))
    return (material: string) => {
      const movs = consumo.movimientosPorMaterial.get(material)
      if (!movs || movs.length === 0) return null
      return lineaDeVida(movs, stockDe.get(material) ?? 0, (o) => ordenes.ordenes.get(o)?.clase)
    }
  }, [consumo, ordenes, stockMb52])
}

interface NavegacionNivel {
  onMaquina: (equipo: string) => void
  onRepuesto: (material: string) => void
  onGlobal: () => void
}

/** Resumen de Global: necesita los cuatro reportes; mientras, nada. */
function ContenidoResumen({ lecturas, onMaquina, onVerMaquinas, onRepuesto }: { lecturas: LecturasMaquinas; onMaquina: (e: string) => void; onVerMaquinas: () => void; onRepuesto: (e: string, m: string) => void }) {
  const { gasto, consumo, ordenes } = useGastoMaquinas(lecturas)
  if (!gasto || !consumo || !ordenes || gasto.maquinas.length === 0) return null
  return <ResumenGlobal gasto={gasto} areas={ordenes.areas} moneda={consumo.moneda} onMaquina={onMaquina} onVerMaquinas={onVerMaquinas} onRepuesto={onRepuesto} />
}

/** Pantalla de máquina o de repuesto según la dirección (`?maquina=…&repuesto=…`). */
function ContenidoNivel({ lecturas, equipo, material, nav }: { lecturas: LecturasMaquinas; equipo: string; material: string | null; nav: NavegacionNivel }) {
  const { gasto, consumo, ordenes } = useGastoMaquinas(lecturas)
  const vidaDe = useVidaDe(lecturas)
  if (gasto === null) return <MensajeError>El MB51 no trae la orden o el importe en una sola moneda: no se puede calcular el gasto.</MensajeError>
  if (!gasto || !consumo || !ordenes) return <Cargando />
  const maquina = gasto.maquinas.find((m) => m.equipo === equipo)
  if (!maquina) {
    return (
      <div className="space-y-3">
        <p className="text-body">{`La máquina ${equipo} no tiene consumo en el período.`}</p>
        <button type="button" onClick={nav.onGlobal} className="min-h-11 text-body text-primary">‹ Global</button>
      </div>
    )
  }
  if (material) {
    return (
      <PantallaRepuesto
        key={material}
        material={material}
        gasto={gasto}
        areas={ordenes.areas}
        vida={vidaDe?.(material) ?? null}
        hasta={consumo.hasta}
        desde={maquina.nombre || maquina.equipo}
        onVolver={() => nav.onMaquina(equipo)}
        onMaquina={nav.onMaquina}
      />
    )
  }
  return (
    <PantallaMaquina
      key={equipo}
      maquina={maquina}
      areas={ordenes.areas}
      moneda={consumo.moneda}
      hasta={consumo.hasta}
      onVolver={nav.onGlobal}
      onRepuesto={nav.onRepuesto}
    />
  )
}

/** Consulta «Gasto mes a mes» arriba de Global; no se muestra hasta tener los cuatro reportes. */
function ContenidoConsultaMes({ lecturas, onVer }: { lecturas: LecturasMaquinas; onVer: (equipo: string) => void }) {
  const { gasto, consumo, ordenes } = useGastoMaquinas(lecturas)
  if (!gasto || !consumo?.desde || !consumo.hasta || !ordenes || gasto.maquinas.length === 0) return null
  return (
    <ConsultaGastoMes gasto={gasto} areas={ordenes.areas} moneda={consumo.moneda} desde={consumo.desde} hasta={consumo.hasta} onVer={onVer} />
  )
}

/** Gasto por máquina: necesita los cuatro reportes. */
function ContenidoMaquinas({ lecturas, foco }: { lecturas: LecturasMaquinas; foco: FocoMaquinas | null }) {
  const { IW39 } = lecturas
  const { gasto, consumo, ordenes, equipos } = useGastoMaquinas(lecturas)
  const avisos = lecturas.IW29.resultado?.ok ? lecturas.IW29.resultado.analisis.avisos : null
  const datosAlOrdenes = IW39.carga?.datosAl
  const correctivos = useMemo(
    () => (ordenes && equipos && datosAlOrdenes ? correctivosPorMaquina(avisos ?? [], ordenes.ordenes, equipos, periodoDe(datosAlOrdenes)) : null),
    [avisos, ordenes, equipos, datosAlOrdenes],
  )
  const criticosEnCero = useMemo(() => (gasto && equipos ? repuestosCriticosEnCero(gasto, equipos) : []), [gasto, equipos])
  const vidaDe = useVidaDe(lecturas)

  const reportes = ['MB52', 'MB51', 'IW39', 'IH08'] as const
  const faltan = reportes.filter((r) => !lecturas[r].carga)
  if (faltan.length > 0) return <p className="text-body">{`Para ver el gasto por máquina, sube en Archivos: ${faltan.join(', ')}.`}</p>
  for (const r of reportes) {
    const { error, resultado } = lecturas[r]
    if (error) return <MensajeError>{`No pude leer el ${r}: ${error}`}</MensajeError>
    if (resultado?.ok === false) return <ErrorColumnasVista reporte={r} faltan={resultado.faltan} />
  }
  if (gasto === undefined || !consumo || !ordenes) return <Cargando />
  if (gasto === null) return <MensajeError>El MB51 no trae la orden o el importe en una sola moneda: no se puede calcular el gasto.</MensajeError>

  return (
    <GastoPorMaquinaVista
      gasto={gasto}
      areas={ordenes.areas}
      moneda={consumo.moneda}
      desde={consumo.desde}
      hasta={consumo.hasta}
      porActualizar={reportes.filter((r) => lecturas[r].porActualizar)}
      correctivos={correctivos}
      conAvisos={avisos !== null}
      criticosEnCero={criticosEnCero}
      vidaDe={vidaDe}
      foco={foco}
    />
  )
}

/** Bandeja de repuestos críticos (bloque 3): necesita los cinco reportes y las decisiones guardadas. */
function ContenidoCriticos({
  lecturas,
  seleccionado,
  onSeleccion,
  periodo,
}: {
  lecturas: LecturasMaquinas
  seleccionado: string | null
  onSeleccion: (m: string | null, reemplazar?: boolean) => void
  periodo: string | null
}) {
  const { consumo, ordenes, equipos } = useGastoMaquinas(lecturas)
  const stock = lecturas.MB52.resultado?.ok ? lecturas.MB52.resultado.analisis : null
  const avisos = lecturas.IW29.resultado?.ok ? lecturas.IW29.resultado.analisis.avisos : null
  const iw29Listo = !lecturas.IW29.carga || lecturas.IW29.error !== null || lecturas.IW29.resultado !== null
  const vidaDe = useVidaDe(lecturas)
  const { guardados: leidos, error } = useCriticosGuardados()
  // Sin permiso o sin red, la bandeja igual propone: se trabaja sin lo guardado y se avisa arriba.
  const guardados = useMemo(() => (error ? new Map<string, CriticoGuardado>() : leidos), [error, leidos])
  const resumen = useMemo(
    () => (consumo && ordenes && equipos && stock && iw29Listo ? candidatosCriticos({ mb51: consumo, mb52: stock, iw39: ordenes, ih08: equipos, avisos }) : null),
    [consumo, ordenes, equipos, stock, avisos, iw29Listo],
  )
  const fichaDe = useMemo(() => {
    if (!consumo || !ordenes || !equipos) return null
    const cache = new Map<string, ReturnType<typeof fichaCritico>>()
    return (m: string) => {
      let f = cache.get(m)
      if (!f) {
        f = fichaCritico(m, { mb51: consumo, iw39: ordenes, ih08: equipos, avisos })
        cache.set(m, f)
      }
      return f
    }
  }, [consumo, ordenes, equipos, avisos])
  const bodega = useMemo(() => {
    if (!stock) return []
    const m = new Map<string, { material: string; descripcion: string; unidad: string; stock: number; tipo: string }>()
    for (const x of stock.materiales) {
      const b = m.get(x.material)
      if (b) b.stock += x.cantidad
      else m.set(x.material, { material: x.material, descripcion: x.descripcion, unidad: x.unidad, stock: x.cantidad, tipo: x.tipo })
    }
    return [...m.values()]
  }, [stock])

  const reportes = ['MB52', 'MB51', 'IW39', 'IH08'] as const
  const faltan = reportes.filter((r) => !lecturas[r].carga)
  if (faltan.length > 0) return <p className="text-body">{`Para proponer repuestos críticos, sube en Archivos: ${faltan.join(', ')}.`}</p>
  for (const r of reportes) {
    const { error: e, resultado } = lecturas[r]
    if (e) return <MensajeError>{`No pude leer el ${r}: ${e}`}</MensajeError>
    if (resultado?.ok === false) return <ErrorColumnasVista reporte={r} faltan={resultado.faltan} />
  }
  if (!resumen || !fichaDe || !guardados || !ordenes) return <Cargando />
  return (
    <>
      {error && <MensajeError>{`No pude leer los críticos guardados (${error}). Se muestran los candidatos; guardar puede fallar.`}</MensajeError>}
      {!lecturas.IW29.carga && <p className="text-footnote text-warning">Sin IW29 no se sabe qué órdenes tuvieron parada: solo se proponen los que salen seguido.</p>}
      <CriticosVista
        resumen={resumen}
        guardados={guardados}
        bodega={bodega}
        areas={ordenes.areas}
        hasta={consumo?.hasta ?? null}
        fichaDe={fichaDe}
        vidaDe={(m) => vidaDe?.(m) ?? null}
        seleccionado={seleccionado}
        onSeleccion={onSeleccion}
        periodo={periodo}
      />
    </>
  )
}

/**
 * Buscador por código SAP o palabras y ficha del repuesto (`?codigo=`: Atrás del navegador vuelve a la lista).
 * Usa lo que esté cargado: sin MB51 no hay cambios, sin IW39 la orden va sin texto, sin bitácora no hay quién.
 */
function ContenidoBuscar({ lecturas, pedir }: { lecturas: LecturasMaquinas; pedir: boolean }) {
  const [params, setParams] = useSearchParams()
  const codigo = params.get('codigo')
  const [texto, setTexto] = useState('')
  const { MB52, MB51, IW39, IW29 } = lecturas
  const stock = MB52.resultado?.ok ? MB52.resultado.analisis : null
  const consumo = MB51.resultado?.ok ? MB51.resultado.analisis : null
  const ordenes = IW39.resultado?.ok ? IW39.resultado.analisis : null
  const avisosIw29 = IW29.resultado?.ok ? IW29.resultado.analisis : null
  const catalogo = useCatalogoPwa(pedir)
  const datosAlMb51 = MB51.carga?.datosAl ?? null
  const eventos = useEventosConRepuestos(pedir && codigo !== null, datosAlMb51 ? periodoDe(datosAlMb51).desde : `${fechaLocalIso(new Date()).slice(0, 4)}-01-01`)
  const bodega = useBodegaPwa(codigo)
  const repuestoPwa = useRepuestoPwa(codigo)
  /** Nombre de cada equipo según el IW39 (para las máquinas donde va el repuesto). */
  const nombreEquipo = useMemo(() => {
    const m = new Map<string, string>()
    for (const o of ordenes?.ordenes.values() ?? []) if (o.equipo && o.nombreEquipo && !m.has(o.equipo)) m.set(o.equipo, o.nombreEquipo)
    return m
  }, [ordenes])
  const listaCatalogo = catalogo.estado === 'listo' ? catalogo.datos : null
  const indice = useMemo(() => indiceBuscable(stock, consumo, listaCatalogo ?? []), [stock, consumo, listaCatalogo])
  const listaEventos = eventos.estado === 'listo' ? eventos.datos : null
  const ficha = useMemo(
    () => (codigo ? fichaSap(codigo, { mb52: stock, mb51: consumo, iw39: ordenes, iw29: avisosIw29, catalogo: listaCatalogo ?? [], eventos: listaEventos }) : null),
    [codigo, stock, consumo, ordenes, avisosIw29, listaCatalogo, listaEventos],
  )
  const vida = useMemo(
    () => (ficha && ficha.movimientos.length > 0 ? lineaDeVida(ficha.movimientos, ficha.stock ?? 0, (o) => ordenes?.ordenes.get(o)?.clase) : null),
    [ficha, ordenes],
  )
  const abre = (material: string | null) => {
    const siguiente = new URLSearchParams(params)
    if (material) siguiente.set('codigo', material)
    else siguiente.delete('codigo')
    setParams(siguiente)
  }

  // Leyendo lo que sí está cargado: se espera antes de mostrar una lista a medias.
  const leyendo = (l: Lectura<unknown>) => l.carga !== null && l.error === null && l.resultado === null
  if (leyendo(MB52) || leyendo(MB51) || catalogo.estado === 'cargando') return <Cargando />

  if (ficha) {
    return (
      <FichaRepuestoSap
        key={ficha.material}
        ficha={ficha}
        bodega={bodega}
        repuestoPwa={repuestoPwa}
        nombreEquipo={(e) => nombreEquipo.get(e) ?? ''}
        vida={vida}
        hasta={consumo?.hasta ?? null}
        stockAl={MB52.carga?.datosAl ?? null}
        moneda={stock?.moneda ?? null}
        bitacora={eventos.estado}
        hayIw39={ordenes !== null}
        hayMb51={consumo !== null}
        hayIw29={avisosIw29 !== null}
        traeHora={consumo?.traeHora ?? false}
        onVolver={() => abre(null)}
      />
    )
  }

  const avisos: string[] = []
  const falla = (r: string, l: Lectura<{ ok: boolean }>) =>
    !l.carga ? `Sin ${r} cargado` : l.error !== null || l.resultado?.ok === false ? `No pude leer el ${r}` : null
  const fallaMb52 = falla('MB52', MB52)
  const fallaMb51 = falla('MB51', MB51)
  const fallaIw39 = falla('IW39', IW39)
  if (fallaMb52) avisos.push(`${fallaMb52}: no se ve el stock SAP.`)
  if (fallaMb51) avisos.push(`${fallaMb51}: no se ven los cambios.`)
  if (fallaIw39) avisos.push(`${fallaIw39}: la orden de cada cambio va sin texto ni equipo.`)
  if (catalogo.estado === 'error') avisos.push(catalogo.mensaje)
  return <BuscadorSapVista indice={indice} avisos={avisos} onAbrir={abre} textoInicial={texto} onTexto={setTexto} />
}

function vistaInicial(equipo: string | null, critico: string | null): Vista {
  if (critico) return 'criticos'
  if (equipo) return 'resumen'
  return 'buscar'
}

export function AnalisisSap({ onIrArchivos }: AnalisisSapProps) {
  const { cargas, error } = useCargasSap()
  const [params, setParams] = useSearchParams()
  const equipoUrl = params.get('maquina')
  const materialUrl = params.get('repuesto')
  const criticoUrl = params.get('critico')
  const [vista, setVista] = useState<Vista>(() => vistaInicial(equipoUrl, criticoUrl))
  const hoyIso = fechaLocalIso(new Date())
  const lista: CargaSap[] = cargas ?? []
  const vigente = (r: ReporteSap) => estadoReporte(r, lista, hoyIso)
  // Memorizado: la barra mide su raya cada vez que cambian los grupos.
  const grupos = useMemo(() => {
    const [analisis = [], reportes = []] = PESTANAS
    return [analisis, reportes.map((p) => ({ ...p, detalle: detalleCarga(estadoReporte(p.value as ReporteSap, cargas ?? [], hoyIso)) }))]
  }, [cargas, hoyIso])
  // Una vez pedido queda pedido: volver a la pestaña no relee Firestore.
  const pideTodo = equipoUrl !== null || criticoUrl !== null
  const pideBuscar = vista === 'buscar'
  const [pedirMb51, setPedirMb51] = useState(pideTodo || pideBuscar)
  const [pedirIw39, setPedirIw39] = useState(pideTodo || pideBuscar)
  const [pedirBuscar, setPedirBuscar] = useState(pideBuscar)
  const [pedirIh08, setPedirIh08] = useState(pideTodo)
  const [pedirIw29, setPedirIw29] = useState(pideTodo || pideBuscar)
  const [foco, setFoco] = useState<FocoMaquinas | null>(null)
  const inicio = useRef<HTMLDivElement>(null)
  const mb52 = useAnalisis(vigente('MB52'), true, analizaMb52)
  const mb51 = useAnalisis(vigente('MB51'), pedirMb51, analizaMb51, FECHA_MB51)
  const iw39 = useAnalisis(vigente('IW39'), pedirIw39, analizaIw39)
  const ih08 = useAnalisis(vigente('IH08'), pedirIh08, analizaIh08)
  const iw29 = useAnalisis(vigente('IW29'), pedirIw29, analizaIw29, FECHA_IW29)

  /** Cambia el nivel en la dirección: Atrás del navegador vuelve al anterior. */
  const irNivel = (equipo: string | null, material: string | null = null) => {
    const siguiente = new URLSearchParams(params)
    if (equipo) siguiente.set('maquina', equipo)
    else siguiente.delete('maquina')
    siguiente.delete('critico')
    if (material) siguiente.set('repuesto', material)
    else siguiente.delete('repuesto')
    setParams(siguiente)
    inicio.current?.scrollIntoView?.({ block: 'start' })
  }
  const nav: NavegacionNivel = {
    onMaquina: (equipo) => irNivel(equipo),
    onRepuesto: (material) => irNivel(equipoUrl, material),
    onGlobal: () => irNivel(null),
  }
  const cambiaVista = (v: Vista) => {
    if (equipoUrl || criticoUrl) irNivel(null)
    setVista(v)
    if (v === 'buscar') setPedirBuscar(true)
    for (const r of LEE[v]) {
      if (r === 'MB51') setPedirMb51(true)
      if (r === 'IW39') setPedirIw39(true)
      if (r === 'IH08') setPedirIh08(true)
      if (r === 'IW29') setPedirIw29(true)
    }
  }
  /** Ficha de un crítico en la dirección (`?critico=`): Atrás del navegador vuelve a la lista. Pasar al vecino reemplaza. */
  const eligeCritico = (material: string | null, reemplazar = false) => {
    const siguiente = new URLSearchParams(params)
    if (material) siguiente.set('critico', material)
    else siguiente.delete('critico')
    setParams(siguiente, { replace: reemplazar })
  }

  /** Desde una pregunta: abre la pestaña del reporte o Máquinas con el detalle. */
  const irA = (d: DestinoPregunta) => {
    if (d.pestana !== 'global') {
      cambiaVista(d.pestana)
      inicio.current?.scrollIntoView?.({ block: 'start' })
      return
    }
    cambiaVista('maquinas')
    setFoco((f) => ({ seccion: d.foco, vez: (f?.vez ?? 0) + 1 }))
  }
  /** Desde la consulta mes a mes o el resumen: abre la pantalla de esa máquina. */
  const verMaquina = (equipo: string) => irNivel(equipo)

  if (cargas === null && error === null) {
    return <p className="text-footnote text-muted-foreground">Cargando las cargas…</p>
  }
  if (error) return <MensajeError>{error}</MensajeError>

  const datosAlVista = vigente(REPORTE_PERIODO[vista]).vigente?.datosAl
  const periodoVisible = datosAlVista ? textoPeriodo(periodoDe(datosAlVista)) : null
  const enNivel = equipoUrl !== null && CON_NIVEL.includes(vista)
  const lecturas: LecturasMaquinas = { MB52: mb52, MB51: mb51, IW39: iw39, IH08: ih08, IW29: iw29 }

  const cargados: CargadosAnalisis = {
    MB52: mb52.carga !== null,
    MB51: mb51.carga !== null,
    IW29: iw29.carga !== null,
    IW39: iw39.carga !== null,
    IH08: ih08.carga !== null,
  }

  return (
    <div ref={inicio} className="min-w-0 scroll-mt-24 space-y-5">
      <PestanasSubrayadas<Vista>
        ariaLabel="SAP en planta"
        value={vista}
        onChange={cambiaVista}
        grupos={grupos}
        variante="barra"
        rotulos={ROTULOS}
        desplegables={DESPLEGABLES}
        derecha={
          <button type="button" onClick={onIrArchivos} className="flex min-h-[44px] items-center gap-0.5 text-footnote text-muted-foreground hover:text-foreground">
            Archivos
            <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
          </button>
        }
      />

      {/* Críticos lleva el período en su encabezado; MB52 es una foto de hoy. */}
      {periodoVisible && vista !== 'MB52' && vista !== 'criticos' && (
        <p className="text-footnote tabular-nums text-muted-foreground">{`Período: ${periodoVisible}`}</p>
      )}

      {enNivel && equipoUrl && <ContenidoNivel lecturas={lecturas} equipo={equipoUrl} material={materialUrl} nav={nav} />}
      {vista === 'buscar' && <ContenidoBuscar lecturas={lecturas} pedir={pedirBuscar} />}
      {!enNivel && vista === 'resumen' && (
        <ContenidoResumen lecturas={lecturas} onMaquina={verMaquina} onVerMaquinas={() => cambiaVista('maquinas')} onRepuesto={(e, m) => irNivel(e, m)} />
      )}
      {!enNivel && vista === 'maquinas' && <ContenidoMaquinas lecturas={lecturas} foco={foco} />}
      {!enNivel && vista === 'mes' && <ContenidoConsultaMes lecturas={lecturas} onVer={verMaquina} />}
      {!enNivel && vista === 'preguntas' && <ContenidoPreguntas lecturas={lecturas} onIr={irA} />}
      {!enNivel && vista === 'bodega' && (
        <>
          <ContenidoCruce mb52={mb52} mb51={mb51} />
          <GlobalAnalisisVista cargados={cargados} />
        </>
      )}
      {vista === 'criticos' &&
        (mb52.carga ? (
          <ContenidoCriticos lecturas={lecturas} seleccionado={criticoUrl} onSeleccion={eligeCritico} periodo={periodoVisible} />
        ) : (
          <SinCargaMb52Vista onIrArchivos={onIrArchivos} />
        ))}
      {vista === 'MB52' && <ContenidoMb52 lectura={mb52} hayMb51={cargados.MB51} onIrArchivos={onIrArchivos} />}
      {vista === 'MB51' && <ContenidoMb51 lectura={mb51} />}
      {vista === 'IW39' && <ContenidoIw39 lectura={iw39} />}
      {vista === 'IW29' && <ContenidoIw29 iw29={iw29} ih08={ih08} iw39={iw39} />}
      {vista === 'IH08' && <ContenidoIh08 ih08={ih08} iw29={iw29} iw39={iw39} />}
    </div>
  )
}
