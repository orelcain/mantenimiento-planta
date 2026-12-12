/**
 * ClaveAccionHost — monta una vez el diálogo de clave que usa `exigirClave()`.
 * Va en App, una sola vez. Ver services/claveAccion/exigirClave.ts.
 */
import { ReAuthConfirmDialog } from '@/components/admin/ReAuthConfirmDialog'
import { useClaveAccionStore } from '@/services/claveAccion/exigirClave'

export function ClaveAccionHost() {
  const abierto = useClaveAccionStore((s) => s.abierto)
  const motivo = useClaveAccionStore((s) => s.motivo)
  const confirmar = useClaveAccionStore((s) => s.confirmar)
  const cerrar = useClaveAccionStore((s) => s.cerrar)

  return (
    <ReAuthConfirmDialog
      open={abierto}
      onOpenChange={(o) => { if (!o) cerrar() }}
      reason={motivo}
      onConfirmed={confirmar}
      elevado
    />
  )
}
