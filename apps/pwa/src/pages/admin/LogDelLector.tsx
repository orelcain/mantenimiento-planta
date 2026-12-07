/**
 * Sección «Log del lector» de la tarjeta del lector del espejo (lector e1.16.1): trae a distancia las líneas de
 * «recuperar:», «periodo» y «ciclo:» de lector.log del PC de planta, sin ir a planta. Solo un administrador la usa.
 *
 * `LogDelLectorVista` solo presenta (se prueba sin Firestore); `LogDelLector` le conecta el estado del lector, el pedido
 * y la respuesta.
 */
import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { Button, Pill } from '@/components/piel'
import { collection, onSnapshot } from '@/services/firestoreTracked'
import { db } from '@/services/firebase'
import { logger } from '@/lib/logger'
import { formatearFechaCorta, formatearHaceX } from '@/services/grader/diagnosticoMatrix'
import { elegirEstado, estaVivo, type EstadoLector } from '@/services/grader/espejo/espejoEstado'
import { aEstado } from '@/services/grader/espejo/useEspejoGrader'
import { ESPERA_ENVIO_MIN } from '@/services/grader/espejo/recuperarMatrix'
import { VERSION_CON_LOG, estadoLog, hastaDeInput, lectorConLog, type RespuestaLog } from '@/services/grader/espejo/logLector'
import { pedirLog, usePedidoLog, useRespuestaLog } from '@/services/grader/espejo/logLector.service'

export interface LogDelLectorVistaProps {
  lector: EstadoLector | null
  ahoraMs: number
  pedidoEnMs: number | null
  respuesta: RespuestaLog | null
  ocupado: boolean
  error: string | null
  onPedir: (hasta: string) => void
}

export function LogDelLectorVista({ lector, ahoraMs, pedidoEnMs, respuesta, ocupado, error, onPedir }: LogDelLectorVistaProps) {
  const [valor, setValor] = useState('')
  const hasta = hastaDeInput(valor)
  const vivo = lector ? estaVivo(lector.ultimoLatidoMs, ahoraMs) : false
  const conSoporte = lectorConLog(lector?.estado.version)
  const est = estadoLog(pedidoEnMs, respuesta, ahoraMs)
  const puedePedir = Boolean(lector && lector.linea && vivo && conSoporte && !ocupado && est !== 'esperando' && hasta !== null)
  return (
    <div className="space-y-3" data-testid="log-del-lector">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-footnote font-semibold">Log del lector</p>
        {est === 'esperando' && <Pill tone="info" dot="pulse">Pedido</Pill>}
        {est === 'vencido' && <Pill tone="warning" dot>Sin respuesta</Pill>}
        {est === 'recibido' && <Pill tone="ok" dot>Recibido</Pill>}
      </div>

      <label className="flex flex-wrap items-center gap-2 text-footnote">
        <span>Hasta</span>
        <input
          type="datetime-local"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          aria-label="Hasta qué hora (hora de planta)"
          className="h-9 rounded-ctl border border-border bg-background px-2 text-footnote tabular-nums"
        />
        <span className="text-muted-foreground">vacío = hasta ahora</span>
      </label>
      <Button variant="tinted" onClick={() => onPedir(hasta ?? '')} disabled={!puedePedir} aria-label="Pedir log">
        <FileText aria-hidden />Pedir log
      </Button>
      <p className="text-footnote text-muted-foreground">
        Trae las líneas de «recuperar:», «periodo» y «ciclo:» de lector.log, sin la llave ni rutas del PC. El lector lo toma en su próximo envío, hasta {ESPERA_ENVIO_MIN} min.
      </p>
      {lector && !conSoporte && (
        <p className="text-footnote text-ink-warn">El lector instalado es {lector.estado.version || 'anterior'}: publica la {VERSION_CON_LOG} para pedir el log.</p>
      )}
      {lector && conSoporte && !vivo && <p className="text-footnote text-ink-warn">El lector no avisa desde hace rato: no hay quien tome el pedido.</p>}
      {error && <p className="text-footnote text-ink-warn" role="alert">{error}</p>}

      {respuesta && (
        <div className="space-y-1" data-testid="log-respuesta">
          <p className="text-footnote text-muted-foreground tabular-nums">
            {respuesta.lineas.length} líneas{respuesta.hasta ? ` hasta ${respuesta.hasta}` : ''}
            {respuesta.recibidoMs ? ` · ${formatearFechaCorta(respuesta.recibidoMs)} · ${formatearHaceX(respuesta.recibidoMs, ahoraMs)}` : ''}
          </p>
          {respuesta.lineas.length > 0 ? (
            <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-ctl bg-muted p-2 font-mono text-caption">
              {respuesta.lineas.join('\n')}
            </pre>
          ) : (
            <p className="text-footnote text-muted-foreground">El log no tenía líneas de esos tipos hasta esa hora.</p>
          )}
        </div>
      )}
    </div>
  )
}

function useAhora(cadaMs = 15_000): number {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setT(Date.now()), cadaMs)
    return () => clearInterval(id)
  }, [cadaMs])
  return t
}

/** Conecta la vista con Firestore: el estado del lector, el pedido de log y la respuesta. */
export function LogDelLector() {
  const [estados, setEstados] = useState<EstadoLector[] | null>(null)
  const ahora = useAhora()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => onSnapshot(
    collection(db, 'graderEspejoEstado'),
    (snap) => setEstados(snap.docs.map((d) => aEstado(d.id, d.data({ serverTimestamps: 'estimate' })))),
    (e) => { logger.error('LogDelLector', e); setEstados([]) },
  ), [])
  const lector = estados ? elegirEstado(estados) : null
  const linea = lector?.linea ?? ''
  const pedidoEnMs = usePedidoLog(linea)
  const respuesta = useRespuestaLog(linea)
  const pedir = (hasta: string) => {
    setOcupado(true)
    setError(null)
    pedirLog(linea, hasta)
      .catch((x: unknown) => setError(x instanceof Error && x.message.startsWith('Inicia') ? x.message : 'No se pudo guardar el pedido (un pedido por minuto, solo administradores). Inténtalo de nuevo.'))
      .finally(() => setOcupado(false))
  }
  return <LogDelLectorVista lector={lector} ahoraMs={ahora} pedidoEnMs={pedidoEnMs} respuesta={respuesta} ocupado={ocupado} error={error} onPedir={pedir} />
}
