/**
 * Vistas PURAS del «Análisis» de SAP: se prueban con render y datos de mentira, sin Firestore.
 * - `AnalisisMb52Vista`: lo que sale del MB52 (cifras, barras por tipo, tabla de materiales con filtros).
 * - `ReporteSinAnalisisVista`: MB51, IW29, IW39, IH08 hasta que haya análisis para ellos. Sin cifras inventadas.
 * - `GlobalAnalisisVista`: qué cruces entre reportes son posibles y qué reporte falta para cada uno.
 */
import { useState } from 'react'
import { Button, Pill, SegmentedControl } from '@/components/piel'
import type { AnalisisMb52 } from '@/services/sap/analisisMb52'
import { normaliza, REPORTE_INFO, type CargaSap, type ReporteSap } from '@/services/sap/sapCarga'

const MOSTRAR_POR_VEZ = 50

function cifra(n: number): string {
  return n.toLocaleString('es-CL', { maximumFractionDigits: 0 })
}

function fechaCorta(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}-${m}-${y}`
}

function valorConMoneda(valor: number, moneda: string | null): string {
  const numero = cifra(valor)
  return moneda ? `${moneda} ${numero}` : numero
}

/* ---------------------------------------------------------------- MB52 */

type FiltroMb52 = 'todos' | 'con-stock' | 'en-cero' | 'no-usar'

const SEGMENTOS_FILTRO: { value: FiltroMb52; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'con-stock', label: 'Con stock' },
  { value: 'en-cero', label: 'En cero' },
  { value: 'no-usar', label: '«NO USAR»' },
]

export interface AnalisisMb52VistaProps {
  analisis: AnalisisMb52
  datosAl: string
  porActualizar: boolean
  hayMb51: boolean
}

function Cifra({ valor, detalle }: { valor: string; detalle: string }) {
  return (
    <div className="min-w-0 space-y-1 rounded-card bg-card p-4">
      <p className="text-stat tabular-nums text-foreground">{valor}</p>
      <p className="text-footnote text-muted-foreground">{detalle}</p>
    </div>
  )
}

export function AnalisisMb52Vista({ analisis: a, datosAl, porActualizar, hayMb51 }: AnalisisMb52VistaProps) {
  const tipos = a.porTipo.map((t) => t.tipo)
  const [texto, setTexto] = useState('')
  const [filtro, setFiltro] = useState<FiltroMb52>('todos')
  const [tipo, setTipo] = useState<string>(tipos.includes('ZREP') ? 'ZREP' : 'todos')
  const [mostrar, setMostrar] = useState(MOSTRAR_POR_VEZ)

  const busqueda = normaliza(texto.trim())
  const filtrados = a.materiales.filter((m) => {
    if (tipo !== 'todos' && m.tipo !== tipo) return false
    if (filtro === 'con-stock' && !(m.cantidad > 0)) return false
    if (filtro === 'en-cero' && m.cantidad !== 0) return false
    if (filtro === 'no-usar' && !m.noUsar) return false
    if (busqueda === '') return true
    return normaliza(m.material).includes(busqueda) || normaliza(m.descripcion).includes(busqueda)
  })
  const visibles = filtrados.slice(0, mostrar)

  const maxValor = Math.max(0, ...a.porTipo.map((t) => t.valor ?? 0))
  const maxN = Math.max(1, ...a.porTipo.map((t) => t.n))

  return (
    <div className="min-w-0 space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(datosAl)}</p>
        {porActualizar && <Pill tone="warning">Por actualizar</Pill>}
      {a.avisos.map((aviso) => (
        <p key={aviso} role="status" className="text-footnote text-muted-foreground">{aviso}</p>
      ))}
      {!hayMb51 && (
        <p className="text-footnote text-muted-foreground">
          Falta MB51 para saber qué ceros son urgentes y qué stock no se mueve.
        </p>
      )}
      </div>

      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cifra
          valor={a.valorTotal === null ? 'Sin valor' : valorConMoneda(a.valorTotal, a.moneda)}
          detalle="valor del stock"
        />
        <Cifra valor={cifra(a.conStock)} detalle={`de ${cifra(a.totalMateriales)} materiales con stock`} />
        <Cifra valor={cifra(a.zrep.enCero)} detalle={`de ${cifra(a.zrep.total)} materiales ZREP en cero`} />
        <Cifra
          valor={a.materialesAl80 === null ? '—' : cifra(a.materialesAl80)}
          detalle="materiales suman el 80 % del valor"
        />
      </div>

      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:items-start">
        <section aria-label="Stock por tipo de material" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="text-headline">
            Valor por tipo de material{a.moneda ? ` (${a.moneda})` : ''}
          </p>
          <ul className="space-y-3">
            {a.porTipo.map((t) => {
              const pct = t.valor !== null ? (maxValor > 0 ? ((t.valor ?? 0) / maxValor) * 100 : 0) : (t.n / maxN) * 100
              return (
                <li key={t.tipo} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-footnote">
                    <span className="min-w-0 break-words">{t.tipo}</span>
                    <span className="shrink-0 tabular-nums">
                      {t.valor !== null ? cifra(t.valor) : `${cifra(t.n)} materiales`}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="space-y-1 text-footnote text-muted-foreground">
            <p className="tabular-nums">
              «NO USAR»: {cifra(a.noUsar.total)} materiales ({cifra(a.noUsar.conStock)} con stock).
            </p>
            <p className="tabular-nums">
              Con stock y valor 0: {a.conStockValorCero === null ? 'sin valor' : cifra(a.conStockValorCero)}.
            </p>
          </div>
        </section>

        <section aria-label="Materiales del stock" className="min-w-0 space-y-4 rounded-card bg-card p-4">
          <p className="text-headline">Materiales</p>
          <div className="grid min-w-0 gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
            <input
              type="search"
              value={texto}
              onChange={(e) => { setTexto(e.target.value); setMostrar(MOSTRAR_POR_VEZ) }}
              placeholder="Buscar por código o descripción"
              aria-label="Buscar material por código o descripción"
              className="min-h-[44px] min-w-0 rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
            />
            <select
              value={tipo}
              onChange={(e) => { setTipo(e.target.value); setMostrar(MOSTRAR_POR_VEZ) }}
              aria-label="Tipo de material"
              className="min-h-[44px] min-w-0 rounded-ctl border border-border bg-card px-3 text-footnote text-foreground"
            >
              <option value="todos">Todos los tipos</option>
              {tipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <SegmentedControl<FiltroMb52>
            ariaLabel="Filtro de materiales"
            value={filtro}
            onChange={(f) => { setFiltro(f); setMostrar(MOSTRAR_POR_VEZ) }}
            segments={SEGMENTOS_FILTRO}
          />

          {visibles.length === 0 ? (
            <p className="text-footnote text-muted-foreground">Ningún material coincide con el filtro.</p>
          ) : (
            <div className="max-h-[28rem] min-w-0 overflow-auto rounded-ctl pr-3">
              <table className="w-full min-w-[30rem] text-footnote">
                <thead className="sticky top-0 bg-card text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-2 pr-3 text-left font-normal">Material</th>
                    <th scope="col" className="py-2 pr-3 text-left font-normal">Descripción</th>
                    <th scope="col" className="py-2 pr-3 text-right font-normal">Stock</th>
                    <th scope="col" className="py-2 text-right font-normal">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((m) => (
                    <tr key={m.material} className="border-t border-border">
                      <td className="py-2 pr-3 tabular-nums">{m.material}</td>
                      <td className="min-w-0 py-2 pr-3">
                        <span className="break-words">{m.descripcion}</span>
                        {m.noUsar && <Pill tone="warning" className="ml-2">NO USAR</Pill>}
                      </td>
                      <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums">
                        {cifra(m.cantidad)} {m.unidad}
                      </td>
                      <td className="whitespace-nowrap py-2 text-right tabular-nums">
                        {m.valor === null ? 'Sin valor' : cifra(m.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-footnote tabular-nums text-muted-foreground">
              Mostrando {cifra(visibles.length)} de {cifra(filtrados.length)}
            </p>
            {filtrados.length > mostrar && (
              <Button variant="plain" onClick={() => setMostrar((n) => n + MOSTRAR_POR_VEZ)}>Mostrar más</Button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

/** Estado vacío del MB52: sin carga vigente, invita a subirla en Archivos. */
export function SinCargaMb52Vista({ onIrArchivos }: { onIrArchivos: () => void }) {
  return (
    <section className="space-y-3 rounded-card bg-card p-4">
      <p className="text-body">Sube el MB52 en Archivos para ver el stock, su valor y los materiales en cero.</p>
      <Button variant="plain" onClick={onIrArchivos}>Ir a Archivos</Button>
    </section>
  )
}

/** Error del MB52: el archivo no trae las columnas que hacen falta para el análisis. */
export function ErrorMb52Vista({ faltan }: { faltan: string[] }) {
  return (
    <p role="alert" className="text-footnote text-ink-crit">
      {`Al archivo MB52 le faltan columnas: ${faltan.join(', ')}. Vuelve a exportarlo desde SAP con esas columnas.`}
    </p>
  )
}

/* ------------------------------------------- MB51 / IW29 / IW39 / IH08 */

const QUE_RESPONDE: Record<Exclude<ReporteSap, 'MB52' | 'OTRO'>, string> = {
  MB51: 'qué ceros son urgentes y qué stock no se mueve',
  IW29: 'las fallas y avisos por equipo',
  IW39: 'el estado de las órdenes de trabajo',
  IH08: 'a qué equipo pertenece cada dato',
}

export function ReporteSinAnalisisVista({ reporte, carga }: { reporte: Exclude<ReporteSap, 'MB52' | 'OTRO'>; carga: CargaSap | null }) {
  if (carga === null) {
    return (
      <section className="space-y-2 rounded-card bg-card p-4">
        <p className="text-headline">{REPORTE_INFO[reporte].nombre}</p>
        <p className="text-body">
          Sube el {reporte} en Archivos. Con él sabremos {QUE_RESPONDE[reporte]}.
        </p>
      </section>
    )
  }
  return (
    <section className="min-w-0 space-y-4 rounded-card bg-card p-4">
      <div className="space-y-1">
        <p className="text-headline">{REPORTE_INFO[reporte].nombre}</p>
        <p className="text-footnote tabular-nums text-muted-foreground">Datos al {fechaCorta(carga.datosAl)}</p>
      </div>
      <p className="text-body">
        Cargado con {cifra(carga.totalFilas)} filas. El análisis se construye con tus columnas reales.
      </p>
      <div className="space-y-2">
        <p className="text-subhead font-semibold">Columnas del archivo</p>
        <ul className="flex flex-wrap gap-2">
          {carga.columnas.map((c, i) => (
            <li key={`${c}-${i}`} className="rounded-ctl bg-muted px-3 py-1 text-footnote break-words">{c}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------------------------------------------------------------- Global */

export type CargadosAnalisis = Record<'MB52' | 'MB51' | 'IW29' | 'IW39' | 'IH08', boolean>

const CRUCES: { nombre: string; responde: string; requiere: (keyof CargadosAnalisis)[] }[] = [
  { nombre: 'Stock + consumo', responde: 'Stock por agotarse', requiere: ['MB52', 'MB51'] },
  { nombre: 'Consumo + órdenes + equipos', responde: 'Repuestos por máquina', requiere: ['MB51', 'IW39', 'IH08'] },
  { nombre: 'Órdenes + avisos + equipos', responde: 'Costo y fallas por equipo', requiere: ['IW39', 'IW29', 'IH08'] },
]

export function GlobalAnalisisVista({ cargados }: { cargados: CargadosAnalisis }) {
  return (
    <section className="min-w-0 space-y-4 rounded-card bg-card p-4">
      <div className="space-y-1">
        <p className="text-headline">Cruces posibles entre reportes</p>
        <p className="text-footnote text-muted-foreground">Cada cruce necesita sus reportes cargados. Sin cifras hasta que estén.</p>
      </div>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full min-w-[28rem] text-footnote">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-3 text-left font-normal">Cruce</th>
              <th scope="col" className="py-2 pr-3 text-left font-normal">Responde</th>
              <th scope="col" className="py-2 text-left font-normal">Estado</th>
            </tr>
          </thead>
          <tbody>
            {CRUCES.map((c) => {
              const faltan = c.requiere.filter((r) => !cargados[r])
              return (
                <tr key={c.nombre} className="border-t border-border align-top">
                  <td className="py-3 pr-3">
                    <p className="text-body">{c.nombre}</p>
                    <p className="text-footnote text-muted-foreground">{c.requiere.join(' + ')}</p>
                  </td>
                  <td className="py-3 pr-3">{c.responde}</td>
                  <td className="py-3">
                    {faltan.length === 0 ? (
                      <Pill tone="ok">Listo para construir</Pill>
                    ) : (
                      <div className="space-y-1">
                        <Pill tone="warning">Faltan datos</Pill>
                        <p className="text-footnote text-muted-foreground">Falta {faltan.join(', ')}</p>
                      </div>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
