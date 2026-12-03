/**
 * Hoja para editar una causa del árbol guardado, o para agregarle una causa hija. Cada guardado
 * exige un motivo y crea una versión nueva. Esta hoja NO escribe: calcula el árbol nuevo con las
 * funciones puras y se lo entrega a `onGuardar`, que decide cómo guardarlo.
 */
import { useState } from 'react'
import { Button, SegmentedControl, Sheet } from '@/components/piel'
import type { NivelCausa } from '@/services/acr/acr.types'
import { ETIQUETA_NIVEL } from '@/services/acr/acr.types'
import {
  ETIQUETA_ESTADO_NODO,
  MAX_EVIDENCIAS,
  MAX_TEXTO,
  agregarHijo,
  editarNodo,
  hijosDe,
  nuevoIdNodo,
  quitarHoja,
  type ArbolGuardado,
  type CambiosNodo,
  type NodoArbol,
  type Compuerta,
  type EstadoNodo,
  type Quien,
} from '@/services/acr/arbolEditable'

export interface EditarNodoSheetProps {
  arbol: ArbolGuardado
  nodoId: string
  /** `editar`: cambia la causa. `hija`: agrega una causa dentro de `nodoId`. */
  modoInicial: 'editar' | 'hija'
  quien: Quien
  onGuardar: (nuevo: ArbolGuardado) => Promise<void>
  onCerrar: () => void
}

type Nivel = NivelCausa | 'ninguno'

const CAMPO =
  'w-full rounded-ctl border-0 bg-muted-foreground/10 px-3 py-2.5 text-body leading-snug text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-primary'

const SEG_ESTADO: { value: EstadoNodo; label: string }[] = (
  ['confirmada', 'sospecha', 'prevista'] as const
).map((value) => ({ value, label: ETIQUETA_ESTADO_NODO[value] }))

const SEG_NIVEL: { value: Nivel; label: string }[] = [
  { value: 'ninguno', label: 'Sin nivel' },
  { value: 'fisica', label: ETIQUETA_NIVEL.fisica },
  { value: 'humana', label: ETIQUETA_NIVEL.humana },
  { value: 'latente', label: ETIQUETA_NIVEL.latente },
]

const SEG_COMPUERTA: { value: Compuerta; label: string }[] = [
  { value: 'O', label: 'O · basta una' },
  { value: 'Y', label: 'Y · todas juntas' },
]

export function EditarNodoSheet({ arbol, nodoId, modoInicial, quien, onGuardar, onCerrar }: EditarNodoSheetProps) {
  const nodo = arbol.nodos.find((n) => n.id === nodoId)
  const esTope = nodo?.parentId === null
  const esNueva = modoInicial === 'hija'
  const [modo, setModo] = useState<'editar' | 'hija'>(modoInicial)
  const hijoNuevo = modo === 'hija'

  const [texto, setTexto] = useState(esNueva || !nodo ? '' : nodo.texto)
  const [compuerta, setCompuerta] = useState<Compuerta>(esNueva || !nodo ? 'O' : nodo.compuerta)
  const [estado, setEstado] = useState<EstadoNodo>(esNueva || !nodo ? 'confirmada' : nodo.estado)
  const [nivel, setNivel] = useState<Nivel>(esNueva || !nodo?.nivel ? 'ninguno' : nodo.nivel)
  const [accion, setAccion] = useState(esNueva || !nodo?.accionTexto ? '' : nodo.accionTexto)
  const [evidencias, setEvidencias] = useState<string[]>(esNueva || !nodo ? [] : nodo.evidencias.map((e) => e.texto))
  const [nuevaEvidencia, setNuevaEvidencia] = useState('')
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  if (!nodo) return null
  const actual: NodoArbol = nodo

  const tieneHijos = hijosDe(arbol.nodos, actual.id).length > 0
  const conCausaRef = nodo.causaRef !== null
  const puedeQuitarse = !hijoNuevo && !esTope && !tieneHijos
  const versionNueva = arbol.version + 1
  const motivoListo = motivo.trim().length > 0
  const textoListo = texto.trim().length > 0 && texto.trim().length <= MAX_TEXTO

  function cambiarModo(nuevo: 'editar' | 'hija') {
    setModo(nuevo)
    setError(null)
    if (nuevo === 'hija') {
      setTexto('')
      setCompuerta('O')
      setEstado('confirmada')
      setNivel('ninguno')
      setAccion('')
      setEvidencias([])
    }
  }

  function agregarEvidencia() {
    const t = nuevaEvidencia.trim()
    if (!t || evidencias.length >= MAX_EVIDENCIAS) return
    setEvidencias([...evidencias, t])
    setNuevaEvidencia('')
  }

  async function ejecutar(calcular: () => ArbolGuardado) {
    setError(null)
    setGuardando(true)
    try {
      const nuevo = calcular()
      await onGuardar(nuevo)
      setGuardando(false)
      onCerrar()
    } catch (e: unknown) {
      setGuardando(false)
      setError(e instanceof Error ? e.message : 'No se pudo guardar el cambio.')
    }
  }

  function guardar() {
    const ahora = new Date().toISOString()
    const evid = evidencias.map((t) => ({ texto: t, url: null }))
    ejecutar(() => {
      if (hijoNuevo) {
        return agregarHijo(
          arbol,
          actual.id,
          {
            id: nuevoIdNodo(arbol.nodos),
            texto: texto.trim(),
            compuerta: 'O',
            estado,
            nivel: nivel === 'ninguno' ? null : nivel,
            m6: null,
            casos: 0,
            ultimoCaso: null,
            causaRef: null,
            barreraManual: null,
            accionTexto: accion.trim() || null,
            evidencias: evid,
          },
          quien,
          motivo,
          ahora,
        )
      }
      const cambios: CambiosNodo = {
        texto: texto.trim(),
        estado,
        nivel: nivel === 'ninguno' ? null : nivel,
        evidencias: evid,
      }
      if (tieneHijos) cambios.compuerta = compuerta
      if (!conCausaRef) cambios.accionTexto = accion.trim() || null
      return editarNodo(arbol, actual.id, cambios, quien, motivo, ahora)
    })
  }

  function quitar() {
    const ahora = new Date().toISOString()
    ejecutar(() => quitarHoja(arbol, actual.id, quien, motivo, ahora))
  }

  const titulo = hijoNuevo ? 'Nueva causa' : 'Editar causa'
  const descripcion = hijoNuevo ? `Dentro de «${nodo.texto}»` : `Versión ${arbol.version} · se guarda como versión ${versionNueva}`

  return (
    <Sheet
      open
      onClose={onCerrar}
      title={titulo}
      description={descripcion}
      actions={
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Button variant="filled" disabled={!motivoListo || !textoListo || guardando} onClick={guardar}>
            {`Guardar versión ${versionNueva}`}
          </Button>
          {!hijoNuevo && (
            <Button variant="tinted" disabled={guardando} onClick={() => cambiarModo('hija')}>
              Agregar causa hija
            </Button>
          )}
          {puedeQuitarse && (
            <Button variant="destructive" disabled={!motivoListo || guardando} onClick={quitar}>
              Quitar
            </Button>
          )}
        </div>
      }
    >
      <div className="flex min-w-0 flex-col gap-5">
        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-footnote font-semibold text-foreground">Texto de la causa</span>
          <textarea
            rows={3}
            value={texto}
            maxLength={MAX_TEXTO}
            onChange={(e) => setTexto(e.target.value)}
            className={CAMPO}
          />
        </label>

        {tieneHijos && !hijoNuevo && (
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-footnote font-semibold text-foreground">Cómo se combinan sus causas</span>
            <SegmentedControl
              ariaLabel="Compuerta de la causa"
              value={compuerta}
              onChange={setCompuerta}
              segments={SEG_COMPUERTA}
            />
          </div>
        )}

        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-footnote font-semibold text-foreground">Estado</span>
          <SegmentedControl ariaLabel="Estado de la causa" value={estado} onChange={setEstado} segments={SEG_ESTADO} />
        </div>

        {!tieneHijos && (
          <div className="flex min-w-0 flex-col gap-1.5">
            <span className="text-footnote font-semibold text-foreground">Nivel</span>
            <SegmentedControl ariaLabel="Nivel de la causa" value={nivel} onChange={setNivel} segments={SEG_NIVEL} />
          </div>
        )}

        {!conCausaRef && (
          <label className="flex min-w-0 flex-col gap-1.5">
            <span className="text-footnote font-semibold text-foreground">Acción</span>
            <textarea rows={2} value={accion} onChange={(e) => setAccion(e.target.value)} className={CAMPO} />
          </label>
        )}

        <div className="flex min-w-0 flex-col gap-2">
          <span className="text-footnote font-semibold text-foreground">Evidencias</span>
          {evidencias.length === 0 && <p className="text-footnote text-muted-foreground">Sin evidencias.</p>}
          {evidencias.map((t, i) => (
            <div key={`${i}:${t}`} className="flex min-w-0 items-start justify-between gap-2">
              <p className="min-w-0 text-footnote text-foreground">{t}</p>
              <Button variant="plain" size="sm" onClick={() => setEvidencias(evidencias.filter((_, j) => j !== i))}>
                Quitar
              </Button>
            </div>
          ))}
          {evidencias.length < MAX_EVIDENCIAS && (
            <div className="flex min-w-0 items-center gap-2">
              <input
                aria-label="Nueva evidencia"
                value={nuevaEvidencia}
                onChange={(e) => setNuevaEvidencia(e.target.value)}
                placeholder="Describe la evidencia"
                className={CAMPO}
              />
              <Button variant="plain" size="sm" disabled={!nuevaEvidencia.trim()} onClick={agregarEvidencia}>
                Agregar evidencia
              </Button>
            </div>
          )}
        </div>

        <label className="flex min-w-0 flex-col gap-1.5">
          <span className="text-footnote font-semibold text-foreground">Motivo del cambio (obligatorio)</span>
          <textarea
            rows={2}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Qué pasó para cambiar el árbol"
            className={CAMPO}
          />
        </label>

        {error && (
          <p role="alert" className="text-footnote font-semibold text-ink-crit">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}
