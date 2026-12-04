/**
 * Vitrina de desarrollo: el panel de detalle del repuesto (`RepuestoDetailPanel` real) con
 * piezas que tienen modelo 3D. Ruta `/dev/vista-3d`, solo en desarrollo. No lee ni escribe
 * Firestore: los datos imitan los documentos reales de `repuestos` (BAADER 142, catálogo 499).
 */
import { useState } from 'react'
import { RepuestoDetailPanel } from '@/components/repuestos/RepuestoDetailPanel'
import type { AreaRepuestoRow } from '@/hooks/repuestos/useAreaRepuestos'

const base = { valorUnitario: 0, equipos: [{ machineId: 'b142', machineName: 'BAADER 142 N°1' }], stockActual: 0, stockMinimo: 0, ubicacionBodega: '', unidad: 'UN', stockStatus: 'ok' } as const

const PIEZAS: AreaRepuestoRow[] = [
  { ...base, rowKey: 'baader-142-1422001022', codigoSAP: '', codigoFabricante: '1422001022', textoBreve: '', descripcion: 'Prisma, montado' },
  { ...base, rowKey: 'baader-142-1422001011', codigoSAP: '', codigoFabricante: '1422001011', textoBreve: 'Prisma', descripcion: 'Prisma' },
  { ...base, rowKey: 'baader-142-1422001032', codigoSAP: '', codigoFabricante: '1422001032', textoBreve: 'Perno', descripcion: 'Perno' },
  { ...base, rowKey: 'baader-142-1421720000', codigoSAP: '3300115239', codigoFabricante: '1421720000', textoBreve: '', descripcion: 'Carro con grapa de cola' },
  { ...base, rowKey: 'baader-142-1422003001', codigoSAP: '', codigoFabricante: '1422003001', textoBreve: '', descripcion: 'Placa inferior del carro' },
  { ...base, rowKey: '3300140920', codigoSAP: '3300140920', codigoFabricante: '1422003103', textoBreve: '', descripcion: 'Perno con collar (pos. 11 y 12)' },
  { ...base, rowKey: '3300107039', codigoSAP: '3300107039', codigoFabricante: '1422003019', textoBreve: '', descripcion: 'Grapa de cola izquierda' },
  { ...base, rowKey: '3300012209', codigoSAP: '3300012209', codigoFabricante: '30810612', textoBreve: 'TORNILLO 30810612', descripcion: 'Tornillo hexagonal', bodegaId: '3300012209', stockActual: 36, ubicacionBodega: 'C-7' },
  { ...base, rowKey: '3300138377', codigoSAP: '3300138377', codigoFabricante: '999 9001', textoBreve: 'CILINDRO COMPLETO 999 9001', descripcion: 'Pusher completo (Knuro)' },
  { ...base, rowKey: 'knuro-999-1045', codigoSAP: '', codigoFabricante: '999 1045', textoBreve: 'BRIDA 9991045', descripcion: 'Brida del pusher' },
  { ...base, rowKey: '3300138401', codigoSAP: '3300138401', codigoFabricante: '999 1017', textoBreve: 'VARILLA DESLIZANTE 9991017', descripcion: 'Varilla deslizante del pusher' },
] as unknown as AreaRepuestoRow[]

export function Vista3DDevPage() {
  const [i, setI] = useState(0)
  const item = PIEZAS[i] ?? null
  return (
    <div className="flex h-screen bg-background">
      <nav className="flex w-56 flex-col gap-1 p-3">
        {PIEZAS.map((p, k) => (
          <button key={p.rowKey} onClick={() => setI(k)} className={['rounded-ctl px-3 py-2 text-left text-footnote', k === i ? 'bg-muted text-foreground' : 'text-muted-foreground'].join(' ')}>
            {p.codigoFabricante} · {p.descripcion}
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 justify-end">
        <RepuestoDetailPanel item={item} areaName="Eviscerado" onClose={() => {}} loadMovimientos={async () => []} />
      </div>
    </div>
  )
}
