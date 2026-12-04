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
  // Excavador «A» (fig. 103, 105, 82, 83 y 87): SAP y textos como en `repuestos`.
  { ...base, rowKey: 'baader-142-1424106000', codigoSAP: '', codigoFabricante: '1424106000', textoBreve: '', descripcion: 'Rascador A (conjunto)' },
  { ...base, rowKey: 'baader-142-1424102036', codigoSAP: '', codigoFabricante: '1424102036', textoBreve: '', descripcion: 'Rascador de membrana' },
  { ...base, rowKey: '3300012259', codigoSAP: '3300012259', codigoFabricante: '1424102001', textoBreve: 'CUCHILLO RASCADOR 1424102001', descripcion: 'Cuchilla de rascador' },
  { ...base, rowKey: 'baader-142-1420901036', codigoSAP: '', codigoFabricante: '1420901036', textoBreve: '', descripcion: 'Anillo de ajuste' },
  { ...base, rowKey: 'baader-142-1420901037', codigoSAP: '', codigoFabricante: '1420901037', textoBreve: '', descripcion: 'Cubrejunta' },
  { ...base, rowKey: 'baader-142-1420901038', codigoSAP: '', codigoFabricante: '1420901038', textoBreve: '', descripcion: 'Perno distanciador' },
  { ...base, rowKey: '3300115238', codigoSAP: '3300115238', codigoFabricante: '1420901049', textoBreve: 'CAJA 1420901049', descripcion: 'Caja, completo' },
  { ...base, rowKey: 'baader-142-1420906000', codigoSAP: '', codigoFabricante: '1420906000', textoBreve: '', descripcion: 'Barra de tracción' },
  { ...base, rowKey: '3300035292', codigoSAP: '3300035292', codigoFabricante: '94000006', textoBreve: 'CABEZA ARTICULADA  94000006', descripcion: 'Cabeza articulada' },
  { ...base, rowKey: 'baader-142-1420911000', codigoSAP: '', codigoFabricante: '1420911000', textoBreve: '', descripcion: 'Brazo oscilante A, completo' },
  { ...base, rowKey: '3300111943', codigoSAP: '3300111943', codigoFabricante: '1420901032', textoBreve: 'CASQUILLO 1420901032', descripcion: 'Casquillo' },
  { ...base, rowKey: 'baader-142-1420902000', codigoSAP: '', codigoFabricante: '1420902000', textoBreve: '', descripcion: 'Soporte' },
  { ...base, rowKey: 'baader-142-1420902004', codigoSAP: '', codigoFabricante: '1420902004', textoBreve: '', descripcion: 'Palanca de bloqueo' },
  { ...base, rowKey: 'baader-142-1420903000', codigoSAP: '3300098564', codigoFabricante: '1420903000', textoBreve: 'AMORTIGUADOR 1420903000', descripcion: 'Amortiguador de presión' },
  // Parte de atrás del excavador «A» (placa de motores, fig. 27): conjunto y piezas.
  { ...base, rowKey: 'baader-142-1420204000', codigoSAP: '', codigoFabricante: '1420204000', textoBreve: '', descripcion: 'Placa de motores paso a paso (conjunto)' },
  { ...base, rowKey: 'baader-142-1420204004', codigoSAP: '', codigoFabricante: '1420204004', textoBreve: '', descripcion: 'Placa de los motores' },
  { ...base, rowKey: 'baader-142-41702013', codigoSAP: '', codigoFabricante: '41702013', textoBreve: '', descripcion: 'Motor paso a paso 1,8°' },
  { ...base, rowKey: 'baader-142-1761304008', codigoSAP: '', codigoFabricante: '1761304008', textoBreve: '', descripcion: 'Cubo de apriete con piñón P26' },
  { ...base, rowKey: 'baader-142-1761304019', codigoSAP: '', codigoFabricante: '1761304019', textoBreve: '', descripcion: 'Balancín del tensor' },
  { ...base, rowKey: 'baader-142-1420202020', codigoSAP: '', codigoFabricante: '1420202020', textoBreve: '', descripcion: 'Segmento dentado P130-5M-25' },
  { ...base, rowKey: 'baader-142-1420210000', codigoSAP: '', codigoFabricante: '1420210000', textoBreve: '', descripcion: 'Soporte de eje, premontado' },
  { ...base, rowKey: 'baader-142-1420210002', codigoSAP: '', codigoFabricante: '1420210002', textoBreve: '', descripcion: 'Palanca 20/30x120' },
  { ...base, rowKey: 'baader-142-42303107', codigoSAP: '', codigoFabricante: '42303107', textoBreve: '', descripcion: 'Interruptor inductivo M12' },
  { ...base, rowKey: 'baader-142-37750011', codigoSAP: '', codigoFabricante: '37750011', textoBreve: '', descripcion: 'Correa dentada HTD 800-5M-25' },
  { ...base, rowKey: 'baader-142-44600581', codigoSAP: '', codigoFabricante: '44600581', textoBreve: '', descripcion: 'Encoder incremental' },
  { ...base, rowKey: 'baader-142-1420204013', codigoSAP: '', codigoFabricante: '1420204013', textoBreve: '', descripcion: 'Soporte del encoder' },
] as unknown as AreaRepuestoRow[]

export function Vista3DDevPage() {
  const [i, setI] = useState(0)
  const item = PIEZAS[i] ?? null
  return (
    <div className="flex h-screen bg-background">
      <nav className="flex w-56 shrink-0 flex-col gap-1 overflow-y-auto p-3">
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
