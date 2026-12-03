/**
 * Árbol de fallas editable (etapa 2): el árbol guardado, con compuertas O/Y anidadas, en tres vistas
 * (esquema, diagrama y matriz de causas básicas) y el historial de versiones.
 * Solo presenta: no guarda nada. La edición la recibe por `onEditar`.
 */
import { useMemo } from 'react'
import type { Acr } from '@/services/acr/acr.types'
import { ETIQUETA_6M, ETIQUETA_NIVEL } from '@/services/acr/acr.types'
import { CLASE_BARRERA, ETIQUETA_BARRERA } from './arbolEtiquetas'
import {
  ETIQUETA_COMPUERTA,
  ETIQUETA_ESTADO_NODO,
  barreraDeHoja,
  casosDeNodo,
  hijosDe,
  hojas,
  resumenCaminos,
  topeDe,
  type ArbolGuardado,
  type NodoArbol,
} from '@/services/acr/arbolEditable'
import { Button } from '@/components/piel'
import { cn } from '@/lib/utils'

export type VistaArbol = 'esquema' | 'diagrama' | 'matriz'

/** `2026-09-24` → `24-09-2026`, sin pasar por la zona horaria. */
function fecha(iso: string): string {
  const [anio, mes, dia] = iso.slice(0, 10).split('-')
  return dia && mes && anio ? `${dia}-${mes}-${anio}` : iso
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** Ruta de una hoja: los eventos intermedios (sin el tope), de arriba hacia abajo. */
function rutaDe(nodos: readonly NodoArbol[], nodo: NodoArbol): string {
  const textos: string[] = []
  let actual = nodo.parentId
  while (actual) {
    const padre = nodos.find((n) => n.id === actual)
    if (!padre || padre.parentId === null) break
    textos.unshift(padre.texto)
    actual = padre.parentId
  }
  return textos.join(' · ')
}

function metaDe(arbol: ArbolGuardado, nodo: NodoArbol): string {
  const esHoja = hijosDe(arbol.nodos, nodo.id).length === 0
  const casos = esHoja ? nodo.casos : casosDeNodo(arbol.nodos, nodo.id)
  return [
    ETIQUETA_ESTADO_NODO[nodo.estado],
    nodo.nivel ? ETIQUETA_NIVEL[nodo.nivel] : null,
    nodo.m6 ? ETIQUETA_6M[nodo.m6] : null,
    plural(casos, 'caso', 'casos'),
    nodo.ultimoCaso ? `último ${fecha(nodo.ultimoCaso)}` : null,
  ]
    .filter((p): p is string => p !== null)
    .join(' · ')
}

function textoEvidencias(nodo: NodoArbol): string {
  const n = nodo.evidencias.length
  return `${plural(n, 'evidencia', 'evidencias')}: ${nodo.evidencias.map((e) => e.texto).join(', ')}`
}

interface VistaProps {
  arbol: ArbolGuardado
  acrs: readonly Acr[]
  editable: boolean
  onEditar?: (nodoId: string) => void
}

/** Esquema: lista anidada con sangría. Cada causa muestra su acción, su barrera y sus evidencias. */
function NodoEsquema({ nodo, ...vista }: VistaProps & { nodo: NodoArbol }) {
  const { arbol, acrs, editable, onEditar } = vista
  const hijos = hijosDe(arbol.nodos, nodo.id)
  const esHoja = hijos.length === 0
  const previsto = nodo.estado === 'prevista'
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div
        className={cn(
          'flex min-w-0 flex-col gap-1 rounded-ctl p-3',
          previsto ? 'border border-dashed border-border' : 'border border-transparent',
        )}
      >
        <div className="flex min-w-0 items-start justify-between gap-2">
          <p className="min-w-0 text-body font-semibold text-foreground">{nodo.texto}</p>
          {editable && (
            <Button variant="plain" size="sm" onClick={() => onEditar?.(nodo.id)}>
              Editar
            </Button>
          )}
        </div>
        <p className="text-footnote tabular-nums text-muted-foreground">{metaDe(arbol, nodo)}</p>
        {nodo.accionTexto && <p className="text-footnote text-muted-foreground">{nodo.accionTexto}</p>}
        {esHoja && (
          <p className={cn('text-footnote font-semibold', CLASE_BARRERA[barreraDeHoja(nodo, acrs)])}>
            {ETIQUETA_BARRERA[barreraDeHoja(nodo, acrs)]}
          </p>
        )}
        {nodo.evidencias.length > 0 && <p className="text-footnote tabular-nums text-muted-foreground">{textoEvidencias(nodo)}</p>}
      </div>
      {!esHoja && (
        <div className="flex min-w-0 flex-col gap-2 border-l border-border pl-4">
          <p className="text-footnote font-semibold text-foreground">{ETIQUETA_COMPUERTA[nodo.compuerta]}</p>
          {hijos.map((h) => (
            <NodoEsquema key={h.id} nodo={h} {...vista} />
          ))}
        </div>
      )}
    </div>
  )
}

/** Diagrama (PC): cada nodo es una caja; sus hijos van en una fila bajo su compuerta. */
function NodoDiagrama({ nodo, arbol, acrs, esTope }: { nodo: NodoArbol; arbol: ArbolGuardado; acrs: readonly Acr[]; esTope: boolean }) {
  const hijos = hijosDe(arbol.nodos, nodo.id)
  const esHoja = hijos.length === 0
  return (
    <div className="flex flex-col items-center">
      <div className="flex w-56 max-w-full flex-col gap-1 rounded-ctl bg-muted p-3">
        <span className="text-footnote text-muted-foreground">{esTope ? 'Evento tope' : ETIQUETA_ESTADO_NODO[nodo.estado]}</span>
        <p className="text-body font-semibold text-foreground">{nodo.texto}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">{metaDe(arbol, nodo)}</p>
        {esHoja && (
          <p className={cn('text-footnote font-semibold', CLASE_BARRERA[barreraDeHoja(nodo, acrs)])}>
            {ETIQUETA_BARRERA[barreraDeHoja(nodo, acrs)]}
          </p>
        )}
      </div>
      {!esHoja && (
        <>
          <span className="h-5 w-px bg-border" aria-hidden />
          <p className="rounded-full bg-muted px-4 py-1 text-footnote text-foreground">{ETIQUETA_COMPUERTA[nodo.compuerta]}</p>
          <span className="h-5 w-px bg-border" aria-hidden />
          <div className="relative flex items-start gap-4 pt-5">
            {hijos.length > 1 && <span className="absolute left-0 right-0 top-0 h-px bg-border" aria-hidden />}
            {hijos.map((h) => (
              <div key={h.id} className="relative flex flex-col items-center">
                <span className="absolute -top-5 left-1/2 h-5 w-px bg-border" aria-hidden />
                <NodoDiagrama nodo={h} arbol={arbol} acrs={acrs} esTope={false} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

/** Matriz de causas básicas: una fila por hoja, con su ruta, acción y barrera. */
function MatrizArbol({ arbol, acrs }: { arbol: ArbolGuardado; acrs: readonly Acr[] }) {
  const filas = hojas(arbol.nodos)
  const th = 'py-2 pr-4 text-left text-footnote font-semibold text-muted-foreground'
  const td = 'border-t border-border py-3 pr-4 align-top text-footnote text-foreground'
  return (
    <div className="overflow-x-auto" data-testid="matriz-arbol">
      <table className="w-full min-w-[720px] border-collapse tabular-nums">
        <thead>
          <tr>
            <th className={th}>Causa</th>
            <th className={th}>Estado</th>
            <th className={th}>Último caso</th>
            <th className={th}>Acción</th>
            <th className={th}>Barrera</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((h) => {
            const ruta = rutaDe(arbol.nodos, h)
            const barrera = barreraDeHoja(h, acrs)
            return (
              <tr key={h.id}>
                <td className={cn(td, 'min-w-[240px]')}>
                  <span className="block text-body font-semibold">{h.texto}</span>
                  {ruta && <span className="block text-muted-foreground">{ruta}</span>}
                </td>
                <td className={td}>{ETIQUETA_ESTADO_NODO[h.estado]}</td>
                <td className={cn(td, 'whitespace-nowrap')}>{h.ultimoCaso ? fecha(h.ultimoCaso) : '—'}</td>
                <td className={cn(td, 'min-w-[220px]', !h.accionTexto && 'text-muted-foreground')}>{h.accionTexto ?? 'Ninguna'}</td>
                <td className={cn(td, 'whitespace-nowrap font-semibold', CLASE_BARRERA[barrera])}>{ETIQUETA_BARRERA[barrera]}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** Historial: del cambio más nuevo al más viejo. Cada uno lleva su motivo. */
export function HistorialArbol({ arbol }: { arbol: ArbolGuardado }) {
  const cambios = [...arbol.historial].sort((a, b) => b.version - a.version)
  return (
    <div className="flex min-w-0 flex-col gap-3 border-t border-border pt-4" data-testid="historial-arbol">
      <p className="text-body font-semibold text-foreground">Historial</p>
      {cambios.map((c) => (
        <div key={c.version} className="flex min-w-0 flex-col gap-1">
          <p className="text-footnote tabular-nums text-foreground">
            <span className="font-semibold">{`v${c.version}`}</span>
            {` · ${fecha(c.fecha)} · ${c.porNombre}`}
          </p>
          <p className="text-footnote font-semibold text-foreground">{c.resumen}</p>
          <p className="text-footnote text-muted-foreground">{c.motivo}</p>
        </div>
      ))}
    </div>
  )
}

export interface ArbolAnidadoProps {
  arbol: ArbolGuardado
  acrs: readonly Acr[]
  vista: VistaArbol
  editable?: boolean
  onEditar?: (nodoId: string) => void
}

export function ArbolAnidado({ arbol, acrs, vista, editable = false, onEditar }: ArbolAnidadoProps) {
  const resumen = useMemo(() => resumenCaminos(arbol.nodos, acrs), [arbol.nodos, acrs])
  const tope = topeDe(arbol.nodos)
  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="arbol-anidado">
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-title2 font-semibold tabular-nums text-foreground">
          {`${resumen.cortados} de ${resumen.total} caminos cortados por una barrera`}
        </p>
        <p className="text-footnote text-muted-foreground">
          Un camino es cada combinación mínima de causas que basta para la falla. En una compuerta Y basta cortar una de sus causas.
        </p>
        {resumen.truncado && (
          <p className="text-footnote text-muted-foreground">El árbol tiene más de 64 caminos: la cuenta es parcial.</p>
        )}
      </div>

      {tope && vista === 'esquema' && <NodoEsquema nodo={tope} arbol={arbol} acrs={acrs} editable={editable} onEditar={onEditar} />}
      {tope && vista === 'diagrama' && (
        <div className="overflow-x-auto pb-1" data-testid="diagrama-anidado">
          <NodoDiagrama nodo={tope} arbol={arbol} acrs={acrs} esTope />
        </div>
      )}
      {vista === 'matriz' && <MatrizArbol arbol={arbol} acrs={acrs} />}

      <HistorialArbol arbol={arbol} />
    </div>
  )
}
