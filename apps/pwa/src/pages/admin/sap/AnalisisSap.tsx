/**
 * «Análisis» de SAP: contenedor. Lee las cargas vigentes de Firestore y las filas del MB52 y del MB51 (este pesa
 * varios MB: solo se lee al abrir MB51 o Global), y decide qué vista pintar. La lógica está en `services/sap/` y la
 * presentación en `AnalisisSapVistas.tsx`, que se prueba sin Firestore.
 */
import { useMemo, useState } from 'react'
import { SegmentedControl } from '@/components/piel'
import { analizaMb51, type ResultadoMb51 } from '@/services/sap/analisisMb51'
import { analizaMb52, type ResultadoMb52 } from '@/services/sap/analisisMb52'
import { cruzaStockConsumo } from '@/services/sap/cruceStockConsumo'
import { estadoReporte, fechaLocalIso, type CargaSap, type ReporteSap } from '@/services/sap/sapCarga'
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

type Pestana = 'global' | 'MB52' | 'MB51' | 'IW29' | 'IW39' | 'IH08'

const PESTANAS: { value: Pestana; label: string }[] = [
  { value: 'global', label: 'Global' },
  { value: 'MB52', label: 'MB52 Stock' },
  { value: 'MB51', label: 'MB51 Consumo' },
  { value: 'IW29', label: 'IW29' },
  { value: 'IW39', label: 'IW39' },
  { value: 'IH08', label: 'IH08' },
]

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
): Lectura<R> {
  const carga = vigencia.vigente
  const { filas, error } = useFilasCarga(pedir ? carga : null)
  const columnas = carga?.columnas
  const resultado = useMemo(() => (columnas && filas ? analiza(columnas, filas) : null), [columnas, filas, analiza])
  return { carga, porActualizar: vigencia.estado === 'por-actualizar', error, resultado }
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

export function AnalisisSap({ onIrArchivos }: AnalisisSapProps) {
  const { cargas, error } = useCargasSap()
  const [pestana, setPestana] = useState<Pestana>('MB52')
  const hoyIso = fechaLocalIso(new Date())
  const lista: CargaSap[] = cargas ?? []
  const vigente = (r: ReporteSap) => estadoReporte(r, lista, hoyIso)
  // Una vez pedido queda pedido: volver a la pestaña no relee Firestore.
  const [pedirMb51, setPedirMb51] = useState(false)
  const mb52 = useAnalisis(vigente('MB52'), true, analizaMb52)
  const mb51 = useAnalisis(vigente('MB51'), pedirMb51, analizaMb51)

  const cambiaPestana = (p: Pestana) => {
    setPestana(p)
    if (p === 'global' || p === 'MB51') setPedirMb51(true)
  }

  if (cargas === null && error === null) {
    return <p className="text-footnote text-muted-foreground">Cargando las cargas…</p>
  }
  if (error) return <MensajeError>{error}</MensajeError>

  const cargados: CargadosAnalisis = {
    MB52: mb52.carga !== null,
    MB51: mb51.carga !== null,
    IW29: vigente('IW29').vigente !== null,
    IW39: vigente('IW39').vigente !== null,
    IH08: vigente('IH08').vigente !== null,
  }

  return (
    <div className="min-w-0 space-y-6">
      <div className="min-w-0 overflow-x-auto">
        <SegmentedControl<Pestana>
          ariaLabel="Reporte a analizar"
          value={pestana}
          onChange={cambiaPestana}
          segments={PESTANAS}
          ajustado
        />
      </div>

      {pestana === 'global' && (
        <>
          <ContenidoCruce mb52={mb52} mb51={mb51} />
          <GlobalAnalisisVista cargados={cargados} />
        </>
      )}
      {pestana === 'MB52' && (
        <ContenidoMb52 lectura={mb52} hayMb51={cargados.MB51} onIrArchivos={onIrArchivos} />
      )}
      {pestana === 'MB51' && <ContenidoMb51 lectura={mb51} />}
      {pestana !== 'global' && pestana !== 'MB52' && pestana !== 'MB51' && (
        <ReporteSinAnalisisVista reporte={pestana} carga={vigente(pestana).vigente} />
      )}
    </div>
  )
}
