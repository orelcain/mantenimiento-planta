/**
 * Tarjeta «Lector SAP» de la página /admin/sap: prepara el instalador del lector SAP con un código de alta de un solo uso,
 * lista sus llaves y detiene un lector (revocar la llave), publica la versión que la planta debe bajar y muestra el estado
 * del lector (latido, SAP abierto, último resultado y registro). Fork de `LectorEspejoCard` sin nada de Matrix.
 * El código de alta vive solo en memoria (estado de React); en Firestore queda su hash.
 */
import { useCallback, useEffect, useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle, Button, Input } from '@/components/ui'
import { ActionSheet, Pill } from '@/components/piel'
import { Copy, KeyRound, Loader2 } from 'lucide-react'
import { useToast } from '@/hooks/useToast'
import { logger } from '@/lib/logger'
import { formatearFechaCorta, formatearHaceX } from '@/services/grader/diagnosticoMatrix'
import { PUESTO_POR_DEFECTO, latidoHace, type EstadoLectorSap } from '@/services/sap/sapEnPlanta'
import { useEstadoLectorSap } from '@/services/sap/sapEnPlanta.service'
import {
  crearAlta,
  leerVersionPublicada,
  listarLlaves,
  publicarVersion,
  revocarLlave,
  type LlaveSap,
} from '@/services/sap/sapLlaves.service'
import { VIGENCIA_ALTA_MIN, instaladorConAlta, versionDeLectorSap } from '@/services/sap/sapLectorVersion'
import { INSTALADOR_SAP_LISTO, INSTALAR_LECTOR_SAP_PS1 } from './instalarLectorSapScript'

const NOMBRE_POR_DEFECTO = 'PC SAP'

/** Versión que la planta tiene publicada; `undefined` mientras se lee. */
type VersionPublicada = { version: string; publicadaEnMs: number | null } | null

/** Alta lista para copiar: el código en claro no sale de aquí. */
interface AltaLista {
  codigo: string
  venceEnMs: number
}

function aError(e: unknown): Error {
  return e instanceof Error ? e : new Error(String(e))
}

function horaDe(ms: number): string {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Bloque «Estado del lector»: latido, SAP abierto, último resultado y el registro desplegable. */
export function EstadoLectorSapBloque({ estado, ahoraMs }: { estado: EstadoLectorSap | null; ahoraMs: number }) {
  if (!estado) {
    return <p className="text-xs text-muted-foreground">Todavía no ha llegado ningún latido del lector SAP.</p>
  }
  return (
    <div className="space-y-2">
      <p className="text-xs tabular-nums">Equipo: {estado.equipo || '—'} · Versión: {estado.version || '—'}</p>
      <p className="text-xs tabular-nums">Último latido: {latidoHace(estado.recibidoMs, ahoraMs)}</p>
      <div className="flex items-center gap-2">
        <span className="text-xs">SAP abierto:</span>
        {estado.sapAbierto ? <Pill tone="ok" dot>Sí</Pill> : <Pill tone="neutral">No</Pill>}
      </div>
      {estado.ultimo && <p className="break-words text-xs">Último: {estado.ultimo}</p>}
      {estado.log.length > 0 && (
        <details className="min-w-0 text-xs">
          <summary className="cursor-pointer text-muted-foreground">Registro ({estado.log.length} líneas)</summary>
          <ul className="mt-2 space-y-1 break-words tabular-nums">
            {estado.log.map((l, i) => <li key={i} className="break-words">{l}</li>)}
          </ul>
        </details>
      )}
    </div>
  )
}

export function LectorSapCard() {
  const { toast } = useToast()
  const versionApp = versionDeLectorSap(INSTALAR_LECTOR_SAP_PS1)
  const estado = useEstadoLectorSap()
  const [ahora, setAhora] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 30_000)
    return () => clearInterval(id)
  }, [])
  const [llaves, setLlaves] = useState<LlaveSap[] | null>(null)
  const [errorLista, setErrorLista] = useState<string | null>(null)
  const [nombre, setNombre] = useState(NOMBRE_POR_DEFECTO)
  const [pidiendoNombre, setPidiendoNombre] = useState(false)
  const [creando, setCreando] = useState(false)
  /** El alta en claro vive solo aquí, en memoria, hasta que se cierra el aviso con «Listo». */
  const [alta, setAlta] = useState<AltaLista | null>(null)
  const [porDetener, setPorDetener] = useState<LlaveSap | null>(null)
  const [publicada, setPublicada] = useState<VersionPublicada | undefined>(undefined)
  const [errorPublicada, setErrorPublicada] = useState<string | null>(null)
  const [publicando, setPublicando] = useState(false)
  const [porPublicar, setPorPublicar] = useState(false)

  const cargar = useCallback(async () => {
    try {
      setLlaves(await listarLlaves())
      setErrorLista(null)
    } catch (e) {
      logger.error('LectorSap listar', aError(e))
      setErrorLista('No se pudo leer la lista de llaves. Hace falta sesión de administrador.')
    }
  }, [])

  const cargarPublicada = useCallback(async () => {
    try {
      setPublicada(await leerVersionPublicada())
      setErrorPublicada(null)
    } catch (e) {
      logger.error('LectorSap versión publicada', aError(e))
      setErrorPublicada('No se pudo leer la versión publicada.')
    }
  }, [])

  useEffect(() => { void cargar() }, [cargar])
  useEffect(() => { void cargarPublicada() }, [cargarPublicada])

  async function copiar(texto: string, okTitulo: string) {
    try {
      await navigator.clipboard.writeText(texto)
      toast({ title: okTitulo })
    } catch (e) {
      logger.error('LectorSap copiar', aError(e))
      toast({ title: 'No se pudo copiar', description: 'El navegador bloqueó el portapapeles.', variant: 'destructive' })
    }
  }

  async function preparar() {
    setCreando(true)
    try {
      const { codigo, venceEnMs } = await crearAlta(nombre, PUESTO_POR_DEFECTO)
      setAlta({ codigo, venceEnMs })
      setNombre(NOMBRE_POR_DEFECTO)
      setPidiendoNombre(false)
    } catch (e) {
      logger.error('LectorSap preparar instalador', aError(e))
      toast({ title: 'No se pudo preparar el instalador', description: aError(e).message, variant: 'destructive' })
    } finally {
      setCreando(false)
    }
  }

  function copiarInstalador() {
    if (!alta || !INSTALADOR_SAP_LISTO) return
    let texto: string
    try {
      texto = instaladorConAlta(INSTALAR_LECTOR_SAP_PS1, alta.codigo)
    } catch (e) {
      logger.error('LectorSap armar instalador', aError(e))
      toast({ title: 'No se pudo armar el instalador', description: aError(e).message, variant: 'destructive' })
      return
    }
    void copiar(texto, 'Instalador copiado')
  }

  async function publicar() {
    if (!versionApp) return
    setPorPublicar(false)
    setPublicando(true)
    try {
      await publicarVersion(versionApp)
      toast({ title: `${versionApp} publicada para planta` })
      await cargarPublicada()
    } catch (e) {
      logger.error('LectorSap publicar', aError(e))
      toast({ title: `No se pudo publicar ${versionApp}`, description: aError(e).message, variant: 'destructive' })
    } finally {
      setPublicando(false)
    }
  }

  async function detener(l: LlaveSap) {
    setPorDetener(null)
    try {
      await revocarLlave(l.hash)
      toast({ title: 'Lector detenido', description: `La llave «${l.nombre}» quedó revocada.` })
      await cargar()
    } catch (e) {
      logger.error('LectorSap revocar', aError(e))
      toast({ title: 'No se pudo detener el lector', description: aError(e).message, variant: 'destructive' })
    }
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Lector SAP del PC de planta</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">
          El lector corre en el PC de planta donde está SAP GUI. Cada lector usa una llave propia; detenerlo revoca esa llave.
        </p>

        <ol className="list-decimal space-y-1 pl-4 text-xs" aria-label="Pasos para instalar el lector SAP">
          <li>Prepara el instalador y cópialo.</li>
          <li>En el PC de planta, abre PowerShell, pega y pulsa Enter (un solo pegado; el código vence en {VIGENCIA_ALTA_MIN} min y sirve una vez).</li>
          <li>Espera hasta 5 minutos (hasta 1 con SAP abierto) y mira «Estado del lector»: debe aparecer el equipo y la versión {versionApp ?? 'nueva'}.</li>
          <li>Para detenerlo usa «Detener lector».</li>
        </ol>

        {!INSTALADOR_SAP_LISTO && (
          <p className="text-xs font-medium text-muted-foreground">Instalador aún no generado: no hay nada que preparar ni copiar todavía.</p>
        )}

        {alta ? (
          <div className="space-y-2 rounded-ctl border border-border p-3">
            <p className="text-xs font-medium">Instalador listo · vence a las {horaDe(alta.venceEnMs)} · sirve una sola vez</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={!INSTALADOR_SAP_LISTO} onClick={copiarInstalador}>
                <Copy className="h-4 w-4 mr-2" />
                Copiar instalador ({versionApp ?? '—'})
              </Button>
              <Button size="sm" variant="ghost" onClick={() => { setAlta(null); void cargar() }}>
                Listo
              </Button>
            </div>
          </div>
        ) : pidiendoNombre ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => { e.preventDefault(); if (nombre.trim()) void preparar() }}
          >
            <Input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre corto, por ejemplo PC SAP"
              maxLength={60}
              autoFocus
              aria-label="Nombre del instalador"
              className="h-9 max-w-xs text-sm"
            />
            <Button size="sm" type="submit" disabled={creando || !nombre.trim()}>
              {creando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <KeyRound className="h-4 w-4 mr-2" />}
              Preparar
            </Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => { setPidiendoNombre(false); setNombre(NOMBRE_POR_DEFECTO) }}>
              Cancelar
            </Button>
          </form>
        ) : (
          <Button size="sm" variant="outline" disabled={!INSTALADOR_SAP_LISTO} onClick={() => setPidiendoNombre(true)}>
            <KeyRound className="h-4 w-4 mr-2" />
            Preparar instalador
          </Button>
        )}

        {errorLista && <p className="text-xs text-destructive">{errorLista}</p>}
        {llaves && llaves.length === 0 && !errorLista && (
          <p className="text-xs text-muted-foreground">Todavía no hay llaves.</p>
        )}
        {llaves && llaves.length > 0 && (
          <ul className="space-y-2">
            {llaves.map((l) => (
              <li key={l.hash} className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{l.nombre}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    Creada {l.creadaEnMs ? formatearFechaCorta(l.creadaEnMs) : '—'} · Último uso {l.ultimoUsoMs ? formatearHaceX(l.ultimoUsoMs, ahora) : 'nunca'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {l.revocada ? <Pill tone="neutral">Detenido</Pill> : <Pill tone="ok" dot>Activa</Pill>}
                  {!l.revocada && (
                    <Button size="sm" variant="outline" onClick={() => setPorDetener(l)}>
                      Detener lector
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-2 rounded-ctl border border-border p-3">
          <p className="text-xs font-medium">Versión del lector</p>
          <p className="text-xs tabular-nums">En esta app: {versionApp ?? '—'}</p>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs tabular-nums">
              {publicada === undefined
                ? errorPublicada ? 'Publicada para planta: no se pudo leer' : 'Publicada para planta: leyendo…'
                : publicada
                  ? `Publicada para planta: ${publicada.version}${publicada.publicadaEnMs ? ` · ${formatearFechaCorta(publicada.publicadaEnMs)}` : ''}`
                  : 'Publicada para planta: ninguna'}
            </p>
            {versionApp && publicada?.version === versionApp ? (
              <Pill tone="ok" dot>Publicada</Pill>
            ) : versionApp && publicada !== undefined ? (
              <Button size="sm" variant="outline" disabled={publicando} onClick={() => setPorPublicar(true)}>
                {publicando ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
                Publicar {versionApp}
              </Button>
            ) : null}
          </div>
          {errorPublicada && <p className="text-xs text-destructive">{errorPublicada}</p>}
          <p className="text-xs text-muted-foreground">Un cambio en la app no llega a planta hasta que lo publicas aquí.</p>
        </div>

        <div className="space-y-2 border-t border-border pt-3">
          <p className="text-xs font-medium">Estado del lector</p>
          <EstadoLectorSapBloque estado={estado} ahoraMs={ahora} />
        </div>
      </CardContent>

      <ActionSheet
        open={porDetener !== null}
        title={porDetener ? `¿Detener el lector «${porDetener.nombre}»?` : ''}
        description="La llave queda revocada: ese lector deja de poder enviar datos. Para volver a usarlo hay que preparar otro instalador."
        confirmLabel="Detener lector"
        onConfirm={() => { if (porDetener) void detener(porDetener) }}
        onCancel={() => setPorDetener(null)}
      />

      <ActionSheet
        open={porPublicar && versionApp !== null}
        title={`¿Publicar ${versionApp ?? ''} para planta?`}
        description="La versión queda publicada para el lector del PC de planta. Un cambio en la app no llega a planta antes de publicarlo aquí."
        confirmLabel={`Publicar ${versionApp ?? ''}`}
        onConfirm={() => void publicar()}
        onCancel={() => setPorPublicar(false)}
      />
    </Card>
  )
}
