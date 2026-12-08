/**
 * SapEnPlantaPage — /admin/sap (solo la cuenta con permiso SAP). Su propio apartado, separado de Diagnóstico Matrix:
 * - «Lector SAP del PC de planta»: alta del instalador, llaves, versión publicada y estado del lector.
 * - «SAP en planta»: reconocimiento de SAP GUI de solo lectura, a pedido del lector.
 */
import { useState } from 'react'
import { SegmentedControl } from '@/components/piel'
import { auth } from '@/services/firebase'
import { usePermisoSap } from '@/services/sap/usePermisoSap'
import { CargaSapCard } from './CargaSapCard'
import { LectorSapCard } from './LectorSapCard'
import { SapEnPlantaCard } from './SapEnPlantaCard'

type PestanaSap = 'archivos' | 'lector'

export function SapEnPlantaPage() {
  const permiso = usePermisoSap()
  const [pestana, setPestana] = useState<PestanaSap>('archivos')
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-title2">SAP en planta</h1>
        <p className="text-footnote text-muted-foreground">
          Lector propio de SAP GUI en el PC de planta. Solo lee: no ejecuta ni graba nada en SAP.
        </p>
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
          <SegmentedControl<PestanaSap>
            ariaLabel="Vista de SAP en planta"
            value={pestana}
            onChange={setPestana}
            segments={[
              { value: 'archivos', label: 'Archivos SAP' },
              { value: 'lector', label: 'Lector automático' },
            ]}
          />
          {pestana === 'archivos' && <CargaSapCard />}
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
