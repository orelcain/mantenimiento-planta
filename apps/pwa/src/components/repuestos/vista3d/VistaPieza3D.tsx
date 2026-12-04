/**
 * VistaPieza3D — tarjeta «Vista 3D» de la ficha del repuesto.
 *
 * Se muestra solo si el repuesto tiene modelo en `data/modelos3d.ts` (por nº de fabricante o SAP).
 * El lienzo three.js se carga diferido: abrir un repuesto sin modelo no baja nada.
 *
 * El fondo es papel blanco fijo en ambos temas (decisión 03-12, opción A del mockup): es un
 * dibujo técnico como la lámina del catálogo y el plástico de la pieza es blanco; en oscuro
 * se leería como otra pieza. El visor 3D es excepción declarada de la piel (HMIs y 3D).
 */
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Box, Maximize2, RotateCcw } from 'lucide-react'
import { Button as PielButton, SegmentedControl, Sheet } from '@/components/piel'
import { ErrorBoundary } from '@/components/ui/ErrorBoundary'
import { modelo3dDe } from '@/data/modelos3d'

const Visor3DPieza = lazy(() => import('./Visor3DPieza'))

const PAPEL = { backgroundColor: '#ffffff' } as const

export function VistaPieza3D({ codigoFabricante, codigoSAP, className }: {
  codigoFabricante?: string | null
  codigoSAP?: string | null
  className?: string
}) {
  const enlace = useMemo(() => modelo3dDe(codigoFabricante, codigoSAP), [codigoFabricante, codigoSAP])
  const primeraVariante = enlace?.variantes[0]?.id ?? ''
  const [variante, setVariante] = useState(primeraVariante)
  // Una pieza suelta (no el cuerpo ni el conjunto) abre explosionada: montada, el perno o el pasador quedan dentro.
  const abrirExplosionado = !!enlace && enlace.resaltar.some(r => enlace.modelo.piezas.find(p => p.pos === r)?.material !== 'cuerpo')
  const [explosionado, setExplosionado] = useState(abrirExplosionado)
  const [vista, setVista] = useState(0)
  const [contexto, setContexto] = useState<'conjunto' | 'pieza'>('conjunto')
  const [grande, setGrande] = useState(false)
  useEffect(() => { setVariante(primeraVariante); setExplosionado(abrirExplosionado) }, [primeraVariante, abrirExplosionado, codigoFabricante])

  if (!enlace) return null
  const { modelo, variantes, resaltar } = enlace
  const v = variantes.find(x => x.id === variante) ?? variantes[0]
  if (!v) return null
  const pieza = resaltar.length ? modelo.piezas.find(p => p.pos === resaltar[0]) : null
  const etiqueta = modelo.variantes.length > 1 ? ` ${v.etiqueta}` : ''
  const rotulo = pieza
    ? `Pos. ${resaltar.join(' y ')} · ${pieza.nombre} en ${modelo.enConjunto}${etiqueta} · fig. ${v.fig}`
    : `Conjunto ${v.conjunto}${etiqueta} · fig. ${v.fig}`

  const lienzo = (alto?: string) => (
    <div className={`relative ${alto ?? ''} overflow-hidden rounded-card ring-1 ring-inset ring-border`} style={alto ? PAPEL : { ...PAPEL, height: modelo.altoVisor ?? 240 }}>
      <ErrorBoundary fallback={<p className="p-4 text-footnote text-muted-foreground">No se pudo mostrar el modelo 3D en este equipo.</p>}>
        <Suspense fallback={<div className="h-full w-full animate-pulse bg-muted/40" aria-label="Cargando modelo 3D" />}>
          <Visor3DPieza modelo={modelo} variante={v.id} explosionado={explosionado} resaltar={resaltar} contexto={contexto} vista={vista} />
        </Suspense>
      </ErrorBoundary>
    </div>
  )

  const controles = (enGrande = false) => (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <PielButton variant="tinted" aria-pressed={explosionado} onClick={() => setExplosionado(x => !x)}>
          {explosionado ? 'Montado' : 'Explosionado'}
        </PielButton>
        <PielButton variant="plain" onClick={() => setVista(n => n + 1)} aria-label="Volver a la vista de la lámina">
          <RotateCcw /> Vista lámina
        </PielButton>
        {!enGrande && (
          <PielButton variant="plain" onClick={() => setGrande(true)} aria-label="Ver el modelo 3D en grande">
            <Maximize2 /> Ampliar
          </PielButton>
        )}
        {resaltar.length > 0 && (
          <SegmentedControl
            ajustado
            ariaLabel="Qué mostrar"
            value={contexto}
            onChange={setContexto}
            segments={[{ value: 'conjunto', label: 'En el conjunto' }, { value: 'pieza', label: 'Solo la pieza' }]}
          />
        )}
        {variantes.length > 1 && (
          <SegmentedControl
            ajustado
            ariaLabel="Ángulo del prisma"
            value={v.id}
            onChange={setVariante}
            segments={variantes.map(x => ({ value: x.id, label: x.etiqueta }))}
          />
        )}
      </div>
    </>
  )
  const textos = (
    <>
      <p className="mt-1.5 text-footnote text-foreground">{rotulo}</p>
      {pieza && <p className="text-footnote text-muted-foreground">Viene montada en el conjunto Nº {v.conjunto}{etiqueta ? ` (${v.etiqueta.trim()})` : ''}.</p>}
      <p className="text-footnote text-muted-foreground">
        En planta: {v.identificacion.toLowerCase()}.{modelo.nota ? ` ${modelo.nota}` : ''}
      </p>
    </>
  )

  return (
    <section className={className} aria-label="Vista 3D de la pieza">
      <div className="mb-1.5 flex items-center gap-1.5 text-caption tracking-wide text-muted-foreground">
        <Box className="h-3.5 w-3.5" aria-hidden />
        Vista 3D
      </div>
      {lienzo()}
      {controles()}
      {textos}
      <Sheet open={grande} onClose={() => setGrande(false)} title={modelo.titulo} size="full" presentacionPC="ventana">
        <div className="flex flex-col gap-1 pb-2">
          {lienzo('h-[62vh]')}
          {controles(true)}
          {textos}
        </div>
      </Sheet>
    </section>
  )
}
