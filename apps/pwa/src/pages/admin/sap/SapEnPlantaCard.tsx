/**
 * «SAP en planta»: tarjeta de /admin/sap. Pide al lector del PC de planta un reconocimiento de
 * SAP GUI de SOLO LECTURA (pasivo, adjuntar, pantalla) y muestra el resultado. Lógica pura en
 * services/sap/sapEnPlanta.ts; Firestore en services/sap/sapEnPlanta.service.ts.
 *
 * `SapEnPlantaVista` recibe los datos por props (sin Firestore) para poder probarla con las muestras reales.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { Card, CardContent, CardHeader, CardTitle, Button } from '@/components/ui'
import { Pill, type PillTone } from '@/components/piel'
import { Copy } from 'lucide-react'
import { useEstadoLectorSap, pedirSap, usePedidoSap, useResultadoSap, type PedidoSap } from '@/services/sap/sapEnPlanta.service'
import {
  CATALOGO_SAP,
  agrupaPorGrupo,
  camposPantalla,
  cruzaCatalogo,
  esDelPedido,
  explicaEstadoAdjunto,
  explicaError,
  leeResultadoSap,
  menuSinCodigos,
  puedePedirSap,
  resumenPasivo,
  sesionDeTrabajo,
  textoDetenido,
  vigenciaPedido,
  SAP_ESPERA_CON_SAP_MIN,
  SAP_ESPERA_SIN_SAP_MIN,
  type AccionSap,
  type CruceCatalogo,
  type EstadoCatalogo,
  type ResultadoSap,
  type ResultadoSapDoc,
} from '@/services/sap/sapEnPlanta'

const TONO_ESTADO: Record<EstadoCatalogo, { tono: PillTone; texto: string }> = {
  abierta: { tono: 'ok', texto: 'Abierta' },
  denegada: { tono: 'critical', texto: 'Denegada' },
  'no-existe': { tono: 'neutral', texto: 'No existe' },
  emergente: { tono: 'warning', texto: 'Emergente' },
  'en-menu': { tono: 'info', texto: 'En el menú' },
  'sin-probar': { tono: 'neutral', texto: 'Sin probar' },
}

const TEXTO_CAMPO_TANTEO = (c: { x?: string; t: string; i: string }) => c.x ?? c.t

function horaDe(ms: number | null): string {
  if (ms === null) return 'sin hora'
  return new Date(ms).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false })
}

interface VistaProps {
  linea: string
  ahoraMs: number
  pedido: PedidoSap
  pasivo: ResultadoSapDoc | null
  adjunto: ResultadoSapDoc | null
  pantalla: ResultadoSapDoc | null
  tcodeElegido: string
  onTcodeElegido: (tcode: string) => void
  ocupado: AccionSap | null
  error: string | null
  onPedir: (accion: AccionSap, tcode?: string) => void
}

/** Un documento cuenta como respuesta del pedido vigente solo si su `pedido` coincide con el pedido actual. */
function vigente(doc: ResultadoSapDoc | null, pedidoEnMs: number | null): ResultadoSapDoc | null {
  return doc && esDelPedido(doc.pedido, pedidoEnMs) ? doc : null
}

function BotonCopiar({ texto }: { texto: string }) {
  const [copiado, setCopiado] = useState(false)
  if (!texto) return null
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        void navigator.clipboard?.writeText(texto).then(() => setCopiado(true), () => setCopiado(false))
      }}
    >
      <Copy className="h-4 w-4 mr-2" />
      {copiado ? 'Resultado copiado' : 'Copiar resultado'}
    </Button>
  )
}

function Renglon({ etiqueta, children }: { etiqueta: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-1.5 last:border-b-0">
      <span className="text-footnote text-muted-foreground">{etiqueta}</span>
      <span className="text-footnote text-foreground tabular-nums">{children}</span>
    </div>
  )
}

/** Bloque de resultado: atenuado si es de un pedido anterior, con su hora. */
function Atenuado({ actual, recibidoMs, children }: { actual: boolean; recibidoMs: number | null; children: ReactNode }) {
  return (
    <div className={actual ? 'space-y-2' : 'space-y-2 border-l-2 border-border pl-3'}>
      {!actual && (
        <p className="text-caption text-muted-foreground">Resultado de un pedido anterior ({horaDe(recibidoMs)}).</p>
      )}
      {children}
    </div>
  )
}

function PasoPasivo({ doc, actual, ocupadoEste, puede, onPedir }: {
  doc: ResultadoSapDoc | null
  actual: boolean
  ocupadoEste: boolean
  puede: boolean
  onPedir: () => void
}) {
  const res: ResultadoSap | null = doc ? leeResultadoSap(doc.json) : null
  const r = resumenPasivo(res?.pasivo)
  return (
    <section className="space-y-2">
      <h3 className="text-headline">1 · Revisar el PC</h3>
      <p className="text-footnote text-muted-foreground">No toca SAP. Mira si SAP GUI está instalado y abierto, y con qué usuario y sesión.</p>
      <Button size="sm" variant="outline" disabled={!puede || ocupadoEste} onClick={onPedir}>Revisar el PC</Button>
      {doc && (
        <Atenuado actual={actual} recibidoMs={doc.recibidoMs}>
          {doc.error ? (
            <p className="text-footnote text-destructive">{explicaError(doc.error, doc.consola)}</p>
          ) : r && (
            <div>
              <Renglon etiqueta="SAP GUI instalado">{r.instalado ?? 'No se encontró'}</Renglon>
              <Renglon etiqueta="SAP GUI abierto">{r.abierto ? 'Sí' : 'No'}</Renglon>
              <Renglon etiqueta="Mismo usuario y sesión de Windows que el lector">
                {!r.abierto
                  ? 'Sin SAP GUI abierto'
                  : `${r.mismoUsuario ? 'Mismo usuario' : 'Otro usuario'} · ${r.mismaSesionWin ? 'misma sesión' : 'otra sesión'}`}
              </Renglon>
              <Renglon etiqueta="Scripting en el cliente">
                <Pill tone={r.scripting === 'encendido' ? 'ok' : r.scripting === 'apagado' ? 'warning' : 'neutral'}>
                  {r.scripting === 'encendido' ? 'Encendido' : r.scripting === 'apagado' ? 'Apagado' : 'Sin dato'}
                </Pill>
              </Renglon>
            </div>
          )}
          <BotonCopiar texto={doc.json} />
        </Atenuado>
      )}
    </section>
  )
}

function PasoAdjuntar({ doc, actual, ocupadoEste, puede, confirmado, onConfirmar, onPedir }: {
  doc: ResultadoSapDoc | null
  actual: boolean
  ocupadoEste: boolean
  puede: boolean
  confirmado: boolean
  onConfirmar: (v: boolean) => void
  onPedir: () => void
}) {
  const res: ResultadoSap | null = doc ? leeResultadoSap(doc.json) : null
  const adjunto = res?.adjunto
  const sesion = sesionDeTrabajo(adjunto)
  const explicacion = adjunto ? explicaEstadoAdjunto(adjunto.estado) : null
  const cruce: CruceCatalogo | null = res ? cruzaCatalogo(CATALOGO_SAP, res) : null
  const detenido = textoDetenido(adjunto?.detenidoPor ?? res?.detenidoPor)
  return (
    <section className="space-y-2">
      <h3 className="text-headline">2 · Reconocer SAP</h3>
      <p className="text-footnote text-muted-foreground">
        Reconocimiento de solo lectura: usa una ventana propia de SAP, no ejecuta ni graba nada y la cierra al terminar.
      </p>
      <label className="flex items-start gap-2 text-footnote">
        <input
          type="checkbox"
          className="mt-0.5 h-4 w-4 accent-primary"
          checked={confirmado}
          onChange={(e) => onConfirmar(e.target.checked)}
        />
        <span>SAP está abierto con mi sesión y estoy frente a ese PC</span>
      </label>
      <p className="text-caption text-muted-foreground">
        SAP mostrará “un script intenta acceder a SAP GUI”: hay que aceptarlo. Cada transacción no autorizada queda registrada como intento fallido en la cuenta; solo se prueban las 12 de prioridad 1.
      </p>
      <Button size="sm" variant="outline" disabled={!puede || !confirmado || ocupadoEste} onClick={onPedir}>Reconocer SAP</Button>
      {doc && (
        <Atenuado actual={actual} recibidoMs={doc.recibidoMs}>
          {doc.error && <p className="text-footnote text-destructive">{explicaError(doc.error, doc.consola)}</p>}
          {adjunto && (
            <>
              {sesion && (
                <Renglon etiqueta="Sesión usada">{`${sesion.usuario} · ${sesion.sistema} · mandante ${sesion.mandante}`}</Renglon>
              )}
              {explicacion && <p className="text-footnote text-destructive">{explicacion}</p>}
              {detenido && <p className="text-footnote text-destructive">{detenido}</p>}
            </>
          )}
          {cruce && adjunto?.estado === 'ok' && (
            <div className="space-y-3">
              {agrupaPorGrupo(cruce.filas).map((g) => (
                <div key={g.grupo} className="space-y-1">
                  <h4 className="text-footnote font-semibold text-muted-foreground">{g.grupo}</h4>
                  <ul>
                    {g.filas.map((f) => (
                      <li key={f.tcode} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border py-1.5 last:border-b-0">
                        <div className="min-w-0">
                          <p className="text-footnote tabular-nums text-foreground">{f.tcode} · {f.nombre}</p>
                          <p className="text-caption text-muted-foreground">{f.paraQue}</p>
                        </div>
                        <Pill tone={TONO_ESTADO[f.estado].tono} dot={f.estado !== 'sin-probar' && f.estado !== 'no-existe'}>{TONO_ESTADO[f.estado].texto}</Pill>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              <div className="space-y-1">
                <h4 className="text-footnote font-semibold text-muted-foreground">En tu menú y fuera del catálogo</h4>
                {cruce.fueraDelCatalogo.length === 0 ? (
                  <p className="text-caption text-muted-foreground">Ningún código del menú queda fuera del catálogo.</p>
                ) : (
                  <ul>
                    {cruce.fueraDelCatalogo.map((c) => (
                      <li key={c.tcode} className="text-footnote tabular-nums">{c.texto}{c.favorito ? ' · favorito' : ''}</li>
                    ))}
                  </ul>
                )}
                <p className="text-caption text-muted-foreground tabular-nums">
                  Menú leído: {cruce.nodosLeidos} nodos{cruce.truncado ? ' (lista cortada: quedó truncado)' : ''}.
                </p>
                {menuSinCodigos(adjunto.menu) && (
                  <p className="text-footnote text-foreground">
                    Activa en SAP: Detalles → Opciones → Visualizar nombres técnicos, y vuelve a pedir.
                  </p>
                )}
              </div>
            </div>
          )}
          <BotonCopiar texto={doc.json} />
        </Atenuado>
      )}
    </section>
  )
}

function PasoPantalla({ tcode, doc, actual, ocupadoEste, puede, onTcode, onPedir }: {
  tcode: string
  doc: ResultadoSapDoc | null
  actual: boolean
  ocupadoEste: boolean
  puede: boolean
  onTcode: (t: string) => void
  onPedir: () => void
}) {
  const res: ResultadoSap | null = doc ? leeResultadoSap(doc.json) : null
  const tanteo = res?.adjunto?.tanteo?.find((t) => t.tcode.toUpperCase() === tcode.toUpperCase())
  const campos = res ? camposPantalla(res, tcode) : []
  return (
    <section className="space-y-2">
      <h3 className="text-headline">3 · Ver la pantalla de una transacción</h3>
      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Transacción a mirar"
          className="h-9 max-w-full rounded-ctl border border-border bg-card px-2 text-footnote text-foreground"
          value={tcode}
          onChange={(e) => onTcode(e.target.value)}
        >
          {CATALOGO_SAP.map((t) => (
            <option key={t.tcode} value={t.tcode}>{t.tcode} · {t.nombre}</option>
          ))}
        </select>
        <Button size="sm" variant="outline" disabled={!puede || ocupadoEste} onClick={onPedir}>Ver su pantalla</Button>
      </div>
      <p className="text-caption text-muted-foreground">
        También abre SAP: marca la casilla del paso 2. Si tu usuario no tiene permiso, queda un intento fallido en la cuenta.
      </p>
      {doc && (
        <Atenuado actual={actual} recibidoMs={doc.recibidoMs}>
          {doc.error && <p className="text-footnote text-destructive">{explicaError(doc.error, doc.consola)}</p>}
          {tanteo && (
            <>
              <Renglon etiqueta="Clase de la pantalla">{tanteo.clase}</Renglon>
              {tanteo.titulo && <Renglon etiqueta="Título">{tanteo.titulo}</Renglon>}
              {tanteo.msg?.texto && <p className="text-footnote text-muted-foreground">{tanteo.msg.texto}</p>}
            </>
          )}
          {campos.length > 0 && (
            <ul>
              {campos.map((c) => (
                <li key={c.i} className="flex flex-wrap justify-between gap-2 border-b border-border py-1.5 last:border-b-0">
                  <span className="text-footnote text-foreground">{TEXTO_CAMPO_TANTEO(c)}</span>
                  <span className="text-caption text-muted-foreground tabular-nums">{c.i}</span>
                </li>
              ))}
            </ul>
          )}
          <BotonCopiar texto={doc.json} />
        </Atenuado>
      )}
    </section>
  )
}

/** Vista pura de la tarjeta: sin Firestore, para poder probarla con las muestras reales. */
export function SapEnPlantaVista(props: VistaProps & { confirmado?: boolean; onConfirmar?: (v: boolean) => void }) {
  const { linea, ahoraMs, pedido, pasivo, adjunto, pantalla, tcodeElegido, ocupado, error, onPedir } = props
  const [confirmadoLocal, setConfirmadoLocal] = useState(false)
  const confirmado = props.confirmado ?? confirmadoLocal
  const onConfirmar = props.onConfirmar ?? setConfirmadoLocal
  const puede = Boolean(linea) && puedePedirSap(pedido.pedidoEnMs, ahoraMs) && ocupado === null

  // Respuesta del pedido vigente: la de la acción del último pedido (en 'pantalla', la del mismo código).
  const docDelPedido = pedido.accion === 'pasivo' ? pasivo
    : pedido.accion === 'adjuntar' ? adjunto
      : pedido.accion === 'pantalla' && pedido.tcode === tcodeElegido ? pantalla
        : null
  const respondio = vigente(docDelPedido, pedido.pedidoEnMs) !== null
  const estadoPedido = pedido.pedidoEnMs === null ? null : vigenciaPedido(pedido.pedidoEnMs, ahoraMs)

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-headline">SAP en planta</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5">
        <p className="text-footnote text-muted-foreground">
          Reconocimiento de solo lectura: usa una ventana propia de SAP, no ejecuta ni graba nada y la cierra al terminar.
        </p>
        {!linea && <p className="text-footnote text-muted-foreground">Sin lector: no hay a quién pedir el reconocimiento.</p>}
        {estadoPedido && pedido.pedidoEnMs !== null && (
          respondio ? (
            <p className="text-footnote text-muted-foreground">El lector respondió a este pedido.</p>
          ) : estadoPedido.estado === 'vencido' ? (
            <p className="text-footnote text-destructive">Venció: vuelve a pedir.</p>
          ) : (
            <p className="text-footnote text-muted-foreground">
              Pedido {estadoPedido.hace} por {pedido.pedidoNombre ?? 'alguien'}: el lector lo toma en su próximo latido: hasta {SAP_ESPERA_CON_SAP_MIN} min con SAP abierto, hasta {SAP_ESPERA_SIN_SAP_MIN} min si no.
            </p>
          )
        )}
        {!puedePedirSap(pedido.pedidoEnMs, ahoraMs) && (
          <p className="text-caption text-muted-foreground">Espera un minuto entre pedidos.</p>
        )}
        {error && <p className="text-footnote text-destructive">{error}</p>}

        <PasoPasivo
          doc={pasivo}
          actual={vigente(pasivo, pedido.pedidoEnMs) !== null}
          ocupadoEste={ocupado === 'pasivo'}
          puede={puede}
          onPedir={() => onPedir('pasivo')}
        />
        <PasoAdjuntar
          doc={adjunto}
          actual={vigente(adjunto, pedido.pedidoEnMs) !== null}
          ocupadoEste={ocupado === 'adjuntar'}
          puede={puede}
          confirmado={confirmado}
          onConfirmar={onConfirmar}
          onPedir={() => onPedir('adjuntar')}
        />
        <PasoPantalla
          tcode={tcodeElegido}
          doc={pantalla}
          actual={pedido.accion === 'pantalla' && pedido.tcode === tcodeElegido && vigente(pantalla, pedido.pedidoEnMs) !== null}
          ocupadoEste={ocupado === 'pantalla'}
          puede={puede && confirmado}
          onTcode={(t) => props.onTcodeElegido(t)}
          onPedir={() => onPedir('pantalla', tcodeElegido)}
        />
      </CardContent>
    </Card>
  )
}

/** Conecta la vista con Firestore: el lector de la línea, el pedido vigente y las respuestas. */
export function SapEnPlantaCard() {
  const estadoLector = useEstadoLectorSap()
  const [ahoraMs, setAhoraMs] = useState(() => Date.now())
  const [tcodeElegido, setTcodeElegido] = useState(
    () => CATALOGO_SAP.find((t) => t.prioridad === 1)?.tcode ?? CATALOGO_SAP[0]?.tcode ?? '',
  )
  const [ocupado, setOcupado] = useState<AccionSap | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const id = setInterval(() => setAhoraMs(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])

  // El puesto del lector: vacío mientras no exista su latido (sin lector no se puede pedir nada).
  const linea = estadoLector?.puesto ?? ''
  const pedido = usePedidoSap(linea)
  const pasivo = useResultadoSap(linea, 'pasivo')
  const adjunto = useResultadoSap(linea, 'adjuntar')
  const pantalla = useResultadoSap(linea, 'pantalla', tcodeElegido)

  async function onPedir(accion: AccionSap, tcode?: string) {
    setError(null)
    setOcupado(accion)
    try {
      await pedirSap(linea, accion, tcode)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo pedir el reconocimiento.')
    } finally {
      setOcupado(null)
    }
  }

  return (
    <SapEnPlantaVista
      linea={linea}
      ahoraMs={ahoraMs}
      pedido={pedido}
      pasivo={pasivo}
      adjunto={adjunto}
      pantalla={pantalla}
      tcodeElegido={tcodeElegido}
      onTcodeElegido={setTcodeElegido}
      ocupado={ocupado}
      error={error}
      onPedir={(a, t) => void onPedir(a, t)}
    />
  )
}
