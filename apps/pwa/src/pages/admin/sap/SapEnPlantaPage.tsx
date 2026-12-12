/**
 * SapEnPlantaPage — /admin/sap (solo la cuenta con permiso SAP). Su propio apartado, separado de Diagnóstico Matrix:
 * - «Archivos»: carga manual de los reportes SAP (Excel) y su historial.
 * - «Análisis»: buscador de repuestos y lectura de los reportes ya cargados.
 *   `/admin/sap?codigo=<SAP>` abre directo la ficha de ese repuesto (destino para enlazar desde Repuestos o el visor 3D).
 * - «Lector automático»: alta del instalador, llaves, versión publicada y estado del lector de SAP GUI (solo lectura).
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { SegmentedControl } from '@/components/piel'
import { auth } from '@/services/firebase'
import { usePermisoSap } from '@/services/sap/usePermisoSap'
import { AnalisisSap } from './AnalisisSap'
import { CargaSapCard } from './CargaSapCard'
import { LectorSapCard } from './LectorSapCard'
import { SapEnPlantaCard } from './SapEnPlantaCard'

type PestanaSap = 'archivos' | 'analisis' | 'lector'

export function SapEnPlantaPage() {
  const permiso = usePermisoSap()
  const [params] = useSearchParams()
  // Con un repuesto o una máquina en la dirección se abre el Análisis, que es donde se ven.
  const [pestana, setPestana] = useState<PestanaSap>(() =>
    params.has('codigo') || params.has('maquina') || params.has('critico') ? 'analisis' : 'archivos',
  )
  return (
    <div className="space-y-6 lg:space-y-0">
      {/* En PC el Análisis usa todo el alto: su fila de pestañas trae «Archivos ›» y este encabezado se recoge. */}
      <div className={`flex flex-wrap items-start justify-between gap-4 ${permiso === 'si' && pestana === 'analisis' ? 'lg:hidden' : 'lg:mb-6'}`}>
        <div className="min-w-0 space-y-1">
          <h1 className="text-title1">SAP en planta</h1>
          <p className="text-footnote text-muted-foreground">
            Reportes de SAP para mantención: sube los Excel, revisa el análisis y el lector del PC de planta. Solo lee: no graba nada en SAP.
          </p>
        </div>
        {permiso === 'si' && (
          <SegmentedControl<PestanaSap>
            ariaLabel="Vista de SAP en planta"
            value={pestana}
            onChange={setPestana}
            ajustado
            segments={[
              { value: 'archivos', label: 'Archivos' },
              { value: 'analisis', label: 'Análisis' },
              { value: 'lector', label: 'Lector automático' },
            ]}
          />
        )}
      </div>
      {permiso === 'cargando' && <p className="text-footnote text-muted-foreground">Revisando tu permiso…</p>}
      {permiso === 'no' && (
        <div className="space-y-1">
          <p className="text-body">Esta cuenta no tiene permiso para usar SAP.</p>
          <p className="text-footnote text-muted-foreground">
            SAP usa una sesión personal. El permiso se da en la consola de Firebase: colección sapLectorPermisos, documento con este id:
          </p>
          <p className="select-all break-all text-footnote">{auth.currentUser?.uid}</p>
        </div>
      )}
      {permiso === 'si' && (
        <>
          {pestana === 'archivos' && <CargaSapCard />}
          {pestana === 'analisis' && <AnalisisSap onIrArchivos={() => setPestana('archivos')} />}
          {pestana === 'lector' && (
            <div className="space-y-6">
              <p className="text-footnote text-muted-foreground">
                En pausa: el servidor SAP de la empresa tiene bloqueados los scripts. Se retoma si TI los autoriza.
              </p>
              <LectorSapCard />
              <SapEnPlantaCard />
            </div>
          )}
        </>
      )}
    </div>
  )
}
