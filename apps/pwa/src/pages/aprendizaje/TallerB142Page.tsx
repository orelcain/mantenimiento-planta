/**
 * Centro de Aprendizaje · Taller de armado y desarmado de la BAADER 142 (`/aprendizaje/baader-142/taller`).
 * EN DESARROLLO. Paso 1 del plan `docs/repuestos-3d/TALLER_MAESTRO.md` (opción A, línea de proceso):
 * transporte y excavador A reales; las otras 8 estaciones, como cajas fantasma con su número de figura.
 *
 * El lienzo es papel blanco en ambos temas (decisión 03-12 de la vista 3D: es un dibujo técnico, y el
 * plástico de las piezas es blanco). Lo demás sigue la piel.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { Button, EncabezadoHerramienta, SegmentedControl, Tag } from '@/components/piel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { LECTURA_NOTA } from '@/components/piel/Lectura'
import {
  HERRAMIENTAS_B142, TRANSPORTE_B142, despieceDe, insigniaDe, modeloPorId, type FilaDespiece,
} from '@/data/talleres3d'
import { cicloExcavadorA, tipMm, type FaseA } from '@/data/talleres3d/excavadorA'
import { reducirMovimiento } from '@/components/repuestos/vista3d/materiales'
import { useSapDeParte } from '@/hooks/repuestos/useSapDeParte'
import { normCodigo } from '@/utils/repuestos/normCodigo'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

const EscenaTallerB142 = lazy(() => import('@/components/aprendizaje/tallerB142/EscenaTallerB142'))

const FICHA = '/aprendizaje/maquina/baader-142'
const PAPEL = { backgroundColor: '#ffffff' } as const
const FASE: Record<FaseA, string> = { cero: 'espera en cero', baja: 'baja y penetra', raspa: 'raspa', sube: 'sube y vuelve a cero' }

type Modo = 'todas' | 'sola'
const NINGUNA: readonly string[] = []

export function TallerB142Page() {
  const navigate = useNavigate()
  const sesion = useAuthStore(s => s.isAuthenticated)
  const [est, setEst] = useState(8)
  const [modo, setModo] = useState<Modo>('todas')
  const [explosionar, setExplosionar] = useState(false)
  const [andando, setAndando] = useState(() => !reducirMovimiento())
  const [phi, setPhi] = useState(150)
  const [vista, setVista] = useState(0)
  const [resaltar, setResaltar] = useState<{ modelo: string; pos: number } | null>(null)
  const [listo, setListo] = useState(false)
  const onListo = useCallback(() => setListo(true), [])

  const h = HERRAMIENTAS_B142.find(x => x.est === est)
  const figuras = useMemo(() => (est === 0 ? TRANSPORTE_B142.figuras : h?.figuras ?? NINGUNA), [est, h])
  const fantasmas = est === 0 ? TRANSPORTE_B142.fantasmas : h?.fantasmas ?? []
  const grupos = useMemo(() => figuras.map(id => ({ id, modelo: modeloPorId(id)!, filas: despieceDe(id) })), [figuras])
  const insignia = useMemo(() => insigniaDe(figuras), [figuras])
  const partes = useMemo(() => grupos.flatMap(g => g.filas.flatMap(f => f.partes)), [grupos])
  const { porParte, cargando } = useSapDeParte(partes, sesion)

  // Elegir otra estación: sin resaltado ni explosionado (solo el A se explosiona por ahora).
  useEffect(() => { setResaltar(null); if (est !== 8) setExplosionar(false) }, [est])
  useEffect(() => { if (explosionar) setAndando(false) }, [explosionar])

  const estado = cicloExcavadorA(phi)
  const sapDe = (f: FilaDespiece) => f.partes.map(p => porParte.get(normCodigo(p))).find(Boolean) ?? null
  const elegida = resaltar ? grupos.find(g => g.id === resaltar.modelo)?.filas.find(f => f.pos === resaltar.pos) : undefined
  const sapElegida = elegida ? sapDe(elegida) : null

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <EncabezadoHerramienta etiquetaVolver="Baader 142" volverA={FICHA} titulo="Taller de la BAADER 142" subtitulo="Armado y desarmado" />
      <div role="status" className="mx-4 mt-3 flex items-center gap-3 rounded-ctl bg-muted px-4 py-2.5 lg:mx-6">
        <Tag tone={5} className="shrink-0">EN DESARROLLO</Tag>
        <p className={LECTURA_NOTA}>Paso 1: el transporte y el excavador A con sus piezas reales. Las otras ocho estaciones están en preparación.</p>
      </div>

      <main className="grid flex-1 gap-4 px-4 pb-8 pt-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-6">
        {/* ---------- lienzo ---------- */}
        <section aria-label="Línea de proceso en 3D" className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl ajustado ariaLabel="Qué mostrar" value={modo} onChange={setModo}
              segments={[{ value: 'todas', label: 'Todas andando' }, { value: 'sola', label: 'Solo esta' }]} />
            <Button variant="tinted" size="sm" aria-pressed={explosionar} disabled={est !== 8} onClick={() => setExplosionar(x => !x)}>
              {explosionar ? 'Montar' : 'Explosionar'}
            </Button>
            <Button variant="plain" size="sm" onClick={() => setAndando(x => !x)} aria-label={andando ? 'Detener el ciclo' : 'Andar el ciclo'}>
              {andando ? <Pause /> : <Play />} {andando ? 'Detener' : 'Andar'}
            </Button>
            <Button variant="plain" size="sm" onClick={() => setVista(n => n + 1)}>
              <RotateCcw /> Vista inicial
            </Button>
          </div>

          <div className="relative h-[56vh] min-h-[320px] overflow-hidden rounded-card ring-1 ring-inset ring-border lg:h-[calc(100dvh-16rem)]"
            style={PAPEL} data-taller-listo={listo ? 'si' : 'no'}>
            <ErrorBoundary fallback={<p className="p-4 text-footnote text-muted-foreground">No se pudo mostrar el taller 3D en este equipo.</p>}>
              <Suspense fallback={<div className="h-full w-full animate-pulse bg-muted/40" aria-label="Cargando el taller 3D" />}>
                <EscenaTallerB142 est={est} sola={modo === 'sola'} explosionar={explosionar} andando={andando} phi={phi} onPhi={setPhi}
                  resaltar={resaltar} vista={vista} onListo={onListo} />
              </Suspense>
            </ErrorBoundary>
            {/* Lectura del ciclo: la cuenta el mismo ángulo que mueve la escena. */}
            <p className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/90 px-3 py-1 text-caption tabular-nums text-[#161b26] ring-1 ring-[#d5dae3]">
              Exc. A: {FASE[estado.fase]} · punta {Math.round(tipMm(phi))} mm sobre el carro
            </p>
          </div>

          {!andando && (
            <label className="flex items-center gap-3 text-footnote text-muted-foreground">
              <span className="shrink-0">Avance del carro</span>
              <input type="range" min={0} max={359} step={1} value={Math.round(phi)} onChange={e => setPhi(Number(e.target.value))}
                className="h-11 min-w-0 flex-1 accent-[hsl(var(--primary))]" aria-label="Avance del carro, en grados del ciclo" />
              <span className="w-10 shrink-0 text-right tabular-nums">{Math.round(phi)}°</span>
            </label>
          )}

          {/* Riel de estaciones: el orden del pescado (numeración nuestra; el manual 498 no las numera). */}
          <nav aria-label="Estaciones" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
            {[{ est: 0, corto: 'Transporte', real: true }, ...HERRAMIENTAS_B142.map(x => ({ est: x.est, corto: x.corto, real: x.figuras.length > 0 }))].map(x => (
              <button key={x.est} type="button" onClick={() => setEst(x.est)} aria-pressed={est === x.est}
                className={cn(
                  'flex min-h-[44px] min-w-[76px] shrink-0 flex-col items-start justify-center rounded-ctl border bg-card px-2.5 py-1.5 text-left text-caption leading-tight',
                  'transition-[transform,opacity] duration-[180ms] active:scale-[.97] motion-reduce:transition-none',
                  est === x.est ? 'border-primary ring-2 ring-primary/25' : 'border-border',
                  !x.real && est !== x.est && 'border-dashed text-muted-foreground',
                )}>
                <b className="text-footnote font-semibold tabular-nums">{x.est === 0 ? '·' : x.est}</b>
                {x.corto}
              </button>
            ))}
          </nav>
          <p className={LECTURA_NOTA}>
            Detalle con tinta: la estación elegida. Gris sin tinta: piezas reales de otra estación. Punteado: en preparación (sin modelo cerrado).
            La separación entre estaciones es de esquema.
          </p>
        </section>

        {/* ---------- despiece ---------- */}
        <aside aria-label="Despiece" className="min-w-0 rounded-card bg-card p-4 ring-1 ring-inset ring-border">
          <h2 className="text-headline font-semibold">{est === 0 ? 'Transporte' : h?.nombre}</h2>
          <p className="text-footnote text-muted-foreground">
            {est === 0 ? 'Carro con grapa de cola y prismas · base del taller' : [h?.nombre499, h?.motor, h?.interruptor ? `interruptor ${h.interruptor}` : null].filter(Boolean).join(' · ')}
          </p>
          {est !== 0 && h && <p className="mt-1 text-footnote">{h.queHace}</p>}
          {insignia.total > 0 && (
            <p className="mt-2 inline-block rounded-full bg-muted px-2.5 py-0.5 text-caption tabular-nums">
              {insignia.cerradas}/{insignia.total} posiciones ≥ 95 %
            </p>
          )}

          {grupos.map(g => (
            <div key={g.id} className="mt-4">
              <h3 className="text-footnote font-semibold">Fig. {g.modelo.variantes.map(v => v.fig).join('–')} · {g.modelo.titulo.replace(' · BAADER 142', '')}</h3>
              {g.id === 'baader-142-amortiguador-c' && <p className="text-caption text-muted-foreground">En la escena va solo el eje de la biela (punteado): el modelo es el explosionado de la lámina en una malla.</p>}
              <table className="mt-1 w-full border-collapse text-footnote">
                <thead className="sr-only"><tr><th>Pos.</th><th>Pieza</th><th>Nº de parte, SAP y stock</th></tr></thead>
                <tbody>
                  {g.filas.map(f => {
                    const s = sapDe(f)
                    const activa = resaltar?.modelo === g.id && resaltar.pos === f.pos
                    return (
                      <tr key={`${f.pos}-${f.partes.join()}-${f.nombre}`} aria-selected={activa}
                        onClick={() => setResaltar(activa ? null : { modelo: g.id, pos: f.pos })}
                        className={cn('cursor-pointer border-t border-border align-top', activa && 'bg-primary/[0.13]')}>
                        <td className="w-8 py-2 pr-1 tabular-nums text-muted-foreground">{f.pos || '—'}</td>
                        <td className="py-2 pr-2">
                          {f.nombre}
                          {f.variante && <span className="block text-caption text-muted-foreground">{f.variante}</span>}
                          {f.aprox && <span className="ml-1 text-caption font-semibold text-ink-warn">aprox.</span>}
                        </td>
                        <td className="py-2 text-right font-mono text-caption tabular-nums">
                          {f.partes.length ? f.partes.join(' · ') : '—'}
                          {sesion && (
                            <span className="block text-muted-foreground">
                              {s ? `SAP ${s.sap}${s.stock !== undefined ? ` · stock ${s.stock}` : ''}` : cargando ? '…' : 'sin SAP'}
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          ))}

          {fantasmas.length > 0 && (
            <div className="mt-4">
              <h3 className="text-footnote font-semibold">En preparación</h3>
              <ul className="m-0 list-none p-0 text-footnote text-muted-foreground">
                {fantasmas.map(f => (
                  <li key={`${f.fig}-${f.nombre}`} className="border-t border-dashed border-border py-2">
                    <span className="tabular-nums">fig. {f.fig}</span> · {f.nombre}
                    {f.pag ? <span className="tabular-nums"> · p. {f.pag}</span> : null}
                    {f.nota ? <span className="block text-caption">{f.nota}</span> : null}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            {elegida && (
              <Button variant="tinted" size="sm" onClick={() => navigate(`/repuestos?q=${encodeURIComponent(sapElegida?.sap ?? elegida.partes[0] ?? '')}`)}
                disabled={!elegida.partes.length}>
                Ver en Repuestos
              </Button>
            )}
          </div>
          <p className={`${LECTURA_NOTA} mt-2`}>
            {sesion ? 'Toca una fila para resaltar la pieza. SAP y stock vienen del maestro de Repuestos.' : 'Toca una fila para resaltar la pieza. Inicia sesión para ver el SAP y el stock de cada pieza.'}
            {' '}«aprox.» = pieza aún no medida al 95 % por pieza.
          </p>
        </aside>
      </main>
    </div>
  )
}
