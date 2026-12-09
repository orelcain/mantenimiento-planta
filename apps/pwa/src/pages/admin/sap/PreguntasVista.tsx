/**
 * Vista PURA de «Preguntas que responde» (portada de Global): 5 grupos en listas agrupadas, dos columnas en
 * escritorio y una en celular. Toda la fila lleva a la sección con el detalle. Las filas salen de
 * `preguntasQueResponde`; aquí no se calcula nada.
 */
import { ListCell, ListGroup, SkeletonLinea } from '@/components/piel'
import { GRUPOS, type DestinoPregunta, type FilaPregunta, type GrupoPregunta } from './preguntasQueResponde'
import { cifra } from './formatoSap'

/** Grupos de cada columna en escritorio; en celular van uno tras otro en este mismo orden. */
const COLUMNAS: GrupoPregunta[][] = [
  ['Gasto', 'Fallas y paradas'],
  ['Preventiva', 'Repuestos y stock', 'Calidad del maestro'],
]

function CifraFila({ fila }: { fila: FilaPregunta }) {
  if (fila.estado === 'cargando') {
    return (
      <div className="w-16">
        <SkeletonLinea ancho="100%" />
      </div>
    )
  }
  if (!fila.respuesta) return null
  return (
    <span className="block min-w-[4.5rem] text-right tabular-nums">
      <span className="block text-title3">{fila.respuesta.cifra}</span>
      {fila.respuesta.unidad && <span className="block text-caption text-muted-foreground">{fila.respuesta.unidad}</span>}
    </span>
  )
}

function Fila({ fila, onIr }: { fila: FilaPregunta; onIr: (d: DestinoPregunta) => void }) {
  const respuesta =
    fila.estado === 'listo' ? fila.respuesta?.texto : fila.estado === 'cargando' ? 'Leyendo los reportes…' : fila.aviso
  return (
    <ListCell
      multilinea
      onClick={() => onIr(fila.destino)}
      className="py-3"
      title={<span className="text-headline">{fila.pregunta}</span>}
      detail={<span className={fila.estado === 'error' ? 'text-ink-crit' : undefined}>{respuesta}</span>}
      subtitle={<span className="text-caption">{fila.destino.etiqueta}</span>}
      trailing={<CifraFila fila={fila} />}
    />
  )
}

export interface PreguntasVistaProps {
  filas: FilaPregunta[]
  onIr: (destino: DestinoPregunta) => void
}

export function PreguntasVista({ filas, onIr }: PreguntasVistaProps) {
  const grupo = (g: GrupoPregunta) => filas.filter((f) => f.grupo === g)
  return (
    <section aria-label="Preguntas que responde" className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="space-y-1">
          <h2 className="text-title3">Preguntas que responde</h2>
          <p className="text-footnote text-muted-foreground">Cada respuesta abre la sección con el detalle.</p>
        </div>
        <p className="text-footnote tabular-nums text-muted-foreground">{`${cifra(filas.length)} preguntas`}</p>
      </div>
      <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start">
        {COLUMNAS.map((columna) => (
          <div key={columna.join()} className="min-w-0 space-y-6">
            {columna.filter((g) => GRUPOS.includes(g)).map((g) => (
              <ListGroup key={g} title={g}>
                {grupo(g).map((f) => <Fila key={f.id} fila={f} onIr={onIr} />)}
              </ListGroup>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}
