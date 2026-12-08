/**
 * «Análisis» de SAP: contenedor. Lee las cargas vigentes de Firestore, relee las filas del MB52 (solo ese reporte
 * se analiza hoy) y decide qué vista pintar. La lógica está en `services/sap/analisisMb52.ts` y la presentación
 * en `AnalisisSapVistas.tsx`, que se prueba sin Firestore.
 */
import { useMemo, useState } from 'react'
import { SegmentedControl } from '@/components/piel'
import { analizaMb52, type ResultadoMb52 } from '@/services/sap/analisisMb52'
import { estadoReporte, fechaLocalIso, type CargaSap, type ReporteSap } from '@/services/sap/sapCarga'
import { useCargasSap, useFilasCarga } from '@/services/sap/sapCarga.service'
import {
  AnalisisMb52Vista,
  ErrorMb52Vista,
  GlobalAnalisisVista,
  ReporteSinAnalisisVista,
  SinCargaMb52Vista,
  type CargadosAnalisis,
} from './AnalisisSapVistas'

type Pestana = 'global' | 'MB52' | 'MB51' | 'IW29' | 'IW39' | 'IH08'

const PESTANAS: { value: Pestana; label: string }[] = [
  { value: 'global', label: 'Global' },
  { value: 'MB52', label: 'MB52 Stock' },
  { value: 'MB51', label: 'MB51' },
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

function ContenidoMb52({
  carga,
  porActualizar,
  hayMb51,
  onIrArchivos,
}: {
  carga: CargaSap | null
  porActualizar: boolean
  hayMb51: boolean
  onIrArchivos: () => void
}) {
  const columnas = carga?.columnas
  const { filas, cargando, error } = useFilasCarga(carga)
  const resultado: ResultadoMb52 | null = useMemo(
    () => (columnas && filas ? analizaMb52(columnas, filas) : null),
    [columnas, filas],
  )

  if (!carga) return <SinCargaMb52Vista onIrArchivos={onIrArchivos} />
  if (error) return <MensajeError>{`No pude leer el MB52: ${error}`}</MensajeError>
  if (cargando || resultado === null) return <p className="text-footnote text-muted-foreground">Cargando el análisis…</p>
  if (!resultado.ok) return <ErrorMb52Vista faltan={resultado.faltan} />

  return (
    <AnalisisMb52Vista
      analisis={resultado.analisis}
      datosAl={carga.datosAl}
      porActualizar={porActualizar}
      hayMb51={hayMb51}
    />
  )
}

export function AnalisisSap({ onIrArchivos }: AnalisisSapProps) {
  const { cargas, error } = useCargasSap()
  const [pestana, setPestana] = useState<Pestana>('MB52')
  const hoyIso = fechaLocalIso(new Date())
  const lista: CargaSap[] = cargas ?? []
  const vigente = (r: ReporteSap) => estadoReporte(r, lista, hoyIso)

  if (cargas === null && error === null) {
    return <p className="text-footnote text-muted-foreground">Cargando las cargas…</p>
  }
  if (error) return <MensajeError>{error}</MensajeError>

  const mb52 = vigente('MB52')
  const cargados: CargadosAnalisis = {
    MB52: mb52.vigente !== null,
    MB51: vigente('MB51').vigente !== null,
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
          onChange={setPestana}
          segments={PESTANAS}
          ajustado
        />
      </div>

      {pestana === 'global' && <GlobalAnalisisVista cargados={cargados} />}
      {pestana === 'MB52' && (
        <ContenidoMb52
          carga={mb52.vigente}
          porActualizar={mb52.estado === 'por-actualizar'}
          hayMb51={cargados.MB51}
          onIrArchivos={onIrArchivos}
        />
      )}
      {pestana !== 'global' && pestana !== 'MB52' && (
        <ReporteSinAnalisisVista reporte={pestana} carga={vigente(pestana).vigente} />
      )}
    </div>
  )
}
