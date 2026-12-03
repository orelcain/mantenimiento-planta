/**
 * Vitrina del árbol editable (etapa 2) con el caso Baader 142. Todo vive en memoria: el guardado
 * se inyecta por props y no toca Firestore.
 */
import { useMemo, useState } from 'react'
import { ArbolFallasVista } from '@/components/acr/ArbolFallasCard'
import { armarArboles } from '@/services/acr/arbolFallas'
import { arbolDesdeFamilia, type ArbolGuardado, type Quien } from '@/services/acr/arbolEditable'
import { ACR_BAADER_142, EVENTOS_BAADER_142 } from './arbolFallasDemo'

const QUIEN_DEMO: Quien = { uid: 'vitrina', nombre: 'Vitrina' }

export function ArbolEditableDemo() {
  const familia = useMemo(() => armarArboles([ACR_BAADER_142], EVENTOS_BAADER_142)[0], [])
  const [guardados, setGuardados] = useState<ArbolGuardado[]>(() =>
    familia ? [arbolDesdeFamilia(familia, QUIEN_DEMO, 'demo', '2026-09-24T12:00:00.000Z')] : [],
  )
  if (!familia) return null
  return (
    <ArbolFallasVista
      arboles={[familia]}
      acrs={[ACR_BAADER_142]}
      guardados={guardados}
      editable={{
        quien: QUIEN_DEMO,
        plantId: 'demo',
        onGuardar: async (arbol) => {
          setGuardados([arbol])
        },
      }}
    />
  )
}
