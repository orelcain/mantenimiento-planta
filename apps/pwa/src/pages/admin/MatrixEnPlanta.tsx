/**
 * Sección «Matrix en planta» de la tarjeta del lector del espejo (lector e1.12): deja Matrix en el informe fusionado
 * sin ir al PC de planta, y enciende «Recuperar solo». Solo la usa un administrador (las reglas de Firestore lo exigen).
 *
 * `MatrixEnPlantaVista` solo presenta (se prueba sin Firestore); `MatrixEnPlanta` le conecta el estado del lector, el
 * pedido y la regla automática. El lector nunca escribe al grader: solo cambia lo que Matrix tiene a la vista.
 */
import { useEffect, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button, Pill, type PillTone } from '@/components/piel'
import { Checkbox, Switch } from '@/components/ui'
import { collection, onSnapshot } from '@/services/firestoreTracked'
import { db } from '@/services/firebase'
import { logger } from '@/lib/logger'
import { cn } from '@/lib/utils'
import { formatearFechaCorta, formatearHaceX } from '@/services/grader/diagnosticoMatrix'
import { elegirEstado, estaVivo, msDeFechaPlanta, type EstadoLector } from '@/services/grader/espejo/espejoEstado'
import { aEstado } from '@/services/grader/espejo/useEspejoGrader'
import {
  AUTO_MAX_MINUTOS,
  AUTO_MIN_MINUTOS,
  AUTO_MINUTOS_POR_DEFECTO,
  ESPERA_ENVIO_MIN,
  VERSION_CON_RECUPERAR,
  avisosMatrix,
  estadoRecuperar,
  lectorConRecuperar,
  minutosAutoValidos,
  type EstadoRecuperar,
} from '@/services/grader/espejo/recuperarMatrix'
import {
  guardarRecuperarAuto,
  pedirRecuperarMatrix,
  usePedidoRecuperar,
  useRecuperarAuto,
  type PedidoRecuperar,
} from '@/services/grader/espejo/recuperarMatrix.service'

function Fila({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-footnote text-muted-foreground">{k}</dt>
      <dd className="text-right text-footnote font-medium tabular-nums">{v}</dd>
    </div>
  )
}

/** Qué informe tiene Matrix a la vista, según lo que mandó el lector (sin tocar nada de Matrix). */
function textoInforme(est: EstadoLector): string {
  const err = est.estado.error
  if (err === 'sin-matrix') return 'Matrix cerrado'
  if (err === 'otro-informe') return 'otro informe en pantalla'
  if (err === 'tabla-vacia') return 'tabla vacía, sin columnas'
  if (err === 'sin-filas') return 'Puerta 0 + Pieza pieza grader + extras (vacío)'
  if (err === 'sin-tabla') return 'sin tabla a la vista'
  if (err === 'licencia-en-pantalla') return 'pantalla de licencia'
  if (est.p0?.estado.via === 'fusion') return 'Puerta 0 + Pieza pieza grader + extras'
  return 'Pieza pieza Grader'
}

/** El reloj de la PWA como «hora de pared» (la convención del monitor: wall-clock-as-UTC). */
function paredDe(ahoraMs: number): number {
  const d = new Date(ahoraMs)
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds())
}

function textoRango(rango: string[] | undefined, ahora: number): string {
  const fin = rango?.[1]
  const finMs = msDeFechaPlanta(fin)
  if (!rango || rango.length < 2 || finMs === null) return '—'
  const pared = paredDe(ahora)
  const horas = (finMs - pared) / 3_600_000
  const corto = (t: string) => `${t.slice(8, 10)}-${t.slice(5, 7)} ${t.slice(11, 16)}`
  const vence = horas <= 0 ? 'ya venció' : horas < 48 ? `vence en ${Math.floor(horas)} h` : `vence en ${Math.floor(horas / 24)} d`
  return `${corto(rango[0]!)} → ${corto(rango[1]!)} · ${vence}`
}

const TONO_FILA: Record<EstadoRecuperar['modo'], string> = {
  ninguno: '',
  pedida: 'border-border',
  'en-curso': 'border-primary/40',
  recuperado: 'border-border',
  detenido: 'border-border',
  espera: 'border-border',
  'no-se-puede': 'border-border',
}

/** La fila de estado que reemplaza a la píldora «Leyendo» tras pulsar «Recuperar Matrix». */
function FilaEstado({ e }: { e: EstadoRecuperar }) {
  if (e.modo === 'ninguno') return null
  const tono: PillTone = e.tono
  return (
    <div className={cn('space-y-1 rounded-ctl border p-3', TONO_FILA[e.modo])} data-testid="recuperar-estado" data-modo={e.modo} role="status">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-footnote font-medium">{e.titulo}</p>
        <Pill tone={tono} dot={e.modo === 'en-curso' ? 'pulse' : true}>{e.etiqueta}</Pill>
      </div>
      {e.detalle && <p className="text-footnote text-muted-foreground">{e.detalle}</p>}
    </div>
  )
}

export interface MatrixEnPlantaVistaProps {
  lector: EstadoLector | null
  ahoraMs: number
  pedido: PedidoRecuperar
  /** Minutos de «Recuperar solo»: `null` mientras se lee, 0 apagada. */
  auto: number | null
  ocupado: boolean
  error: string | null
  onRecuperar: (cerrar: boolean) => void
  onGuardarAuto: (minutos: number) => void
}

export function MatrixEnPlantaVista({ lector, ahoraMs, pedido, auto, ocupado, error, onRecuperar, onGuardarAuto }: MatrixEnPlantaVistaProps) {
  const [cerrar, setCerrar] = useState(false)
  const [minutos, setMinutos] = useState<string>(String(auto && auto > 0 ? auto : AUTO_MINUTOS_POR_DEFECTO))
  useEffect(() => { if (auto && auto > 0) setMinutos(String(auto)) }, [auto])
  const est = lector?.estado
  const vivo = lector ? estaVivo(lector.ultimoLatidoMs, ahoraMs) : false
  const conSoporte = lectorConRecuperar(est?.version)
  const estado = estadoRecuperar({ pedidoEnMs: pedido.pedidoEnMs, pedidoNombre: pedido.pedidoNombre, ahoraMs, matrix: est?.matrix, version: est?.version })
  const esperando = estado.modo === 'pedida' || estado.modo === 'en-curso' || estado.modo === 'espera'
  const avisos = avisosMatrix(lector, new Date(ahoraMs))
  const n = Number(minutos)
  const nValido = minutosAutoValidos(n)
  const encendida = (auto ?? 0) > 0
  const puedePedir = Boolean(lector && lector.linea && vivo && conSoporte && !ocupado && !esperando)
  const ultimaPieza = est?.ultima ? est.ultima.slice(11, 19) : null
  const ultimaMs = msDeFechaPlanta(est?.ultima)
  return (
    <div className="space-y-3" data-testid="matrix-en-planta">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-footnote font-semibold">Matrix en planta</p>
        {!lector ? <Pill tone="neutral">Sin lector</Pill> : vivo ? <Pill tone="ok" dot>Leyendo</Pill> : <Pill tone="warning" dot>Sin lectura</Pill>}
      </div>

      {lector && est && (
        <dl className="space-y-1">
          <Fila k="Informe" v={textoInforme(lector)} />
          <Fila k="Última pieza" v={ultimaPieza ? `${ultimaPieza}${ultimaMs !== null ? ` · ${formatearHaceX(ultimaMs, paredDe(ahoraMs))}` : ''}` : '—'} />
          <Fila k="Rango" v={textoRango(est.rango, ahoraMs)} />
          <Fila k="Último latido" v={lector.ultimoLatidoMs ? `${formatearFechaCorta(lector.ultimoLatidoMs)} · ${formatearHaceX(lector.ultimoLatidoMs, ahoraMs)}` : 'nunca'} />
        </dl>
      )}

      <FilaEstado e={estado} />

      <div className="space-y-2">
        <Button variant="tinted" onClick={() => onRecuperar(cerrar)} disabled={!puedePedir} aria-label="Recuperar Matrix">
          <RotateCcw aria-hidden />Recuperar Matrix
        </Button>
        <label className="flex min-h-11 items-center gap-3 text-footnote">
          <Checkbox checked={cerrar} onCheckedChange={(v) => setCerrar(v === true)} aria-label="Si no responde o «Informes» no abre, cerrarlo y abrirlo" />
          <span>Si no responde o «Informes» no abre, cerrarlo y abrirlo</span>
        </label>
        <p className="text-footnote text-muted-foreground">
          Deja Matrix en el informe fusionado con «Últimas 24 horas». El lector toma el pedido en su próximo envío, hasta {ESPERA_ENVIO_MIN} min. Nunca escribe al grader.
        </p>
        {lector && !conSoporte && (
          <p className="text-footnote text-ink-warn">El lector instalado es {est?.version || 'anterior'}: publica la {VERSION_CON_RECUPERAR} en «Versión del lector» para poder recuperar Matrix.</p>
        )}
        {lector && conSoporte && !vivo && <p className="text-footnote text-ink-warn">El lector no avisa desde hace rato: no hay quien tome el pedido.</p>}
        {error && <p className="text-footnote text-ink-warn" role="alert">{error}</p>}
      </div>

      <div className="space-y-2 border-t border-border/60 pt-3" data-testid="recuperar-solo">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-footnote font-semibold">Recuperar solo</p>
            <p className="text-footnote text-muted-foreground">{encendida ? `Encendido: actúa a los ${auto} min` : 'Apagado hasta probar una vez con el botón'}</p>
          </div>
          <Switch
            checked={encendida}
            disabled={auto === null || ocupado || (!encendida && !nValido)}
            onCheckedChange={(v) => onGuardarAuto(v ? n : 0)}
            aria-label="Recuperar solo"
          />
        </div>
        <label className="flex flex-wrap items-center gap-2 text-footnote">
          <span>Actúa si pasan</span>
          <input
            type="number"
            inputMode="numeric"
            min={AUTO_MIN_MINUTOS}
            max={AUTO_MAX_MINUTOS}
            value={minutos}
            onChange={(e) => setMinutos(e.target.value)}
            aria-label="Minutos sin leer antes de actuar"
            className="h-9 w-20 rounded-ctl border border-border bg-background px-2 text-right text-footnote tabular-nums"
          />
          <span>min sin tabla, en otro informe o con Matrix cerrado (enseguida si el lector acaba de abrirlo en otro informe), y nadie usó el PC en los últimos 10 min.</span>
        </label>
        {encendida && nValido && n !== auto && (
          <Button size="sm" variant="tinted" disabled={ocupado} onClick={() => onGuardarAuto(n)}>Guardar {n} min</Button>
        )}
        {!nValido && <p className="text-footnote text-ink-warn">Los minutos van de {AUTO_MIN_MINUTOS} a {AUTO_MAX_MINUTOS}.</p>}
        <p className="text-footnote text-muted-foreground">
          A cualquier hora. Como mucho 1 vez cada 30 min y 6 al día. Si falla dos veces seguidas y las Baader están produciendo, cierra y abre Matrix: hasta 3 cierres en 24 h, contando los que pidas con el botón y la casilla. También actúa si el informe sigue vacío 30 min con las Baader produciendo. Solo avisa, sin tocar Matrix: 30 min sin filas nuevas (puede ser colación o planta detenida), rango que vence en menos de 6 h y pantalla de licencia a la vista.
        </p>
      </div>

      {avisos.map((a) => (
        <p key={a.clave} className="text-footnote text-ink-warn" data-testid={`aviso-${a.clave}`}>{a.texto}</p>
      ))}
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

function msgError(x: unknown, base: string): string {
  return x instanceof Error && x.message.startsWith('Inicia') ? x.message : base
}

/** Conecta la vista con Firestore: el estado del lector, el pedido manual y la regla automática. */
export function MatrixEnPlanta() {
  const [estados, setEstados] = useState<EstadoLector[] | null>(null)
  const ahora = useAhora()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => onSnapshot(
    collection(db, 'graderEspejoEstado'),
    (snap) => setEstados(snap.docs.map((d) => aEstado(d.id, d.data({ serverTimestamps: 'estimate' })))),
    (e) => { logger.error('MatrixEnPlanta', e); setEstados([]) },
  ), [])
  const lector = estados ? elegirEstado(estados) : null
  const linea = lector?.linea ?? ''
  const pedido = usePedidoRecuperar(linea)
  const auto = useRecuperarAuto(linea)
  const recuperar = (cerrar: boolean) => {
    setOcupado(true)
    setError(null)
    pedirRecuperarMatrix(linea, cerrar)
      .catch((x: unknown) => setError(msgError(x, 'No se pudo guardar el pedido (un pedido por minuto, solo administradores). Inténtalo de nuevo.')))
      .finally(() => setOcupado(false))
  }
  const guardarAuto = (minutos: number) => {
    setOcupado(true)
    setError(null)
    guardarRecuperarAuto(linea, minutos)
      .catch((x: unknown) => setError(msgError(x, 'No se pudo guardar «Recuperar solo» (solo administradores). Inténtalo de nuevo.')))
      .finally(() => setOcupado(false))
  }
  return (
    <MatrixEnPlantaVista lector={lector} ahoraMs={ahora} pedido={pedido} auto={auto} ocupado={ocupado} error={error} onRecuperar={recuperar} onGuardarAuto={guardarAuto} />
  )
}
