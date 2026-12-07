/**
 * Log del lector a distancia (lector e1.16.1), lógica pura. La ficha pide el log con `graderEspejoPedidoLog/{linea}`;
 * el lector contesta una vez en su próximo envío con las líneas de «recuperar:», «periodo» y «ciclo:» de lector.log
 * (hasta la hora pedida) y quedan en `graderEspejoLog/{linea}`.
 */
import { VIGENCIA_PEDIDO_MS } from './recuperarMatrix'

export const VERSION_CON_LOG = 'e1.16.1'

function partes(v: string | undefined): number[] | null {
  const m = /^e(\d{1,2}(?:\.\d{1,2}){0,2})$/.exec(v ?? '')
  return m ? m[1]!.split('.').map(Number) : null
}

/** ¿El lector contesta «Pedir log»? Sin versión conocida, se supone que no. */
export function lectorConLog(version: string | undefined): boolean {
  const a = partes(version)
  const b = partes(VERSION_CON_LOG)!
  if (!a) return false
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0
    const y = b[i] ?? 0
    if (x !== y) return x > y
  }
  return true
}

/**
 * Del valor de un `<input type="datetime-local">` ('AAAA-MM-DDTHH:MM', hora de planta) al `hasta` del pedido
 * ('AAAA-MM-DD HH:MM'). Vacío = hasta ahora. `null` si no tiene esa forma.
 */
export function hastaDeInput(valor: string): string | null {
  if (!valor) return ''
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(:\d{2}(\.\d+)?)?$/.exec(valor)
  return m ? `${m[1]} ${m[2]}` : null
}

export interface RespuestaLog {
  /** ISO del pedido que contestó el lector. */
  pedido: string
  hasta: string
  lineas: string[]
  recibidoMs: number | null
}

export type EstadoLog = 'ninguno' | 'esperando' | 'vencido' | 'recibido'

/**
 * Dónde va el pedido: `esperando` mientras el lector no conteste el último pedido (vale 1 h), `vencido` si pasó la hora
 * sin respuesta, `recibido` si la respuesta es la del último pedido (o no hay pedido más nuevo).
 */
export function estadoLog(pedidoEnMs: number | null, respuesta: RespuestaLog | null, ahoraMs: number): EstadoLog {
  if (pedidoEnMs === null) return respuesta ? 'recibido' : 'ninguno'
  if (respuesta && respuesta.pedido === new Date(pedidoEnMs).toISOString()) return 'recibido'
  return ahoraMs - pedidoEnMs > VIGENCIA_PEDIDO_MS ? 'vencido' : 'esperando'
}
