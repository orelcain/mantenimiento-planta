/**
 * Centro de Aprendizaje en PC (forma B del lienzo, 10-11-2026): el título dice
 * cuánto material hay, las máquinas y los cursos van en tablas con filete que
 * cierran con su total. El celular conserva sus listas (LearningHubPage).
 *
 * 04-12-2026 (mockup «Columna derecha de Aprendizaje»): una sola lista de
 * máquinas. Cada cifra de la tabla y la columna «Simuladores y talleres» se
 * despliegan bajo la fila, una a la vez, con la fila, la cifra y la columna
 * resaltadas. La columna derecha guarda solo lo que no es de una máquina.
 */
import { Fragment, useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { LearningMachine, LearningSection } from '@/data/learningMachines'
import type { MachineContentMeta } from '@/services/learningContent'
import { ContenidoMaquina } from './ContenidoMaquina'
import { SECCIONES_HUB, type HerramientaMaquina, type TipoContenido } from './contenidoMaquinaDatos'

export interface SimuladorPC {
  id: string
  titulo: string
  detalle: string
  enDesarrollo?: boolean
  onAbrir: () => void
}

interface Props {
  /** Áreas de planta (sin cursos), en orden de proceso. */
  areas: { nombre: string; maquinas: LearningMachine[] }[]
  cursos: LearningMachine[]
  metaMap: Record<string, MachineContentMeta>
  /** Recursos que no son de una máquina (variadores, planos…). */
  generales: SimuladorPC[]
  /** Simuladores y talleres de cada máquina, por slug. */
  herramientas: Record<string, HerramientaMaquina[]>
  recientes: LearningMachine[]
  onMaquina: (m: LearningMachine) => void
  onSeccion: (m: LearningMachine, s: LearningSection) => void
}

const tinte = 'bg-primary/[0.09]'

/** Cifra que despliega su contenido; en 0 queda como número apagado. */
function Cifra({ n, abierta, onClick }: { n: number | undefined; abierta: boolean; onClick: () => void }) {
  if (!n) return <span className="text-muted-foreground/70">{n ?? '—'}</span>
  return (
    <button
      type="button"
      aria-expanded={abierta}
      onClick={e => { e.stopPropagation(); onClick() }}
      className={cn(
        'inline-flex min-h-[28px] items-center gap-0.5 rounded-full border px-2.5 font-mono text-[13px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
        abierta ? 'border-primary bg-primary text-primary-foreground' : 'border-foreground/20 text-brand-ink hover:border-primary',
      )}
    >
      {n}<ChevronRight className={cn('size-3 transition-transform', abierta && 'rotate-90')} />
    </button>
  )
}

const th = 'whitespace-nowrap border-b border-foreground/20 px-2.5 py-2 text-left text-[13px] font-medium text-muted-foreground'
const td = 'border-b border-foreground/10 px-2.5 py-2'
const num = 'text-right font-mono tabular-nums'
// La fecha se oculta cuando la tabla queda angosta (contenido < ~1.240 px).
const fecha = 'hidden min-[1464px]:table-cell'

const fmtFecha = (ms?: number | null): string => {
  if (!ms) return '—'
  const d = new Date(ms)
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`
}

function Fila({ nombre, celdas, apagada, resaltada, onClick }: { nombre: ReactNode; celdas: ReactNode; apagada?: boolean; resaltada?: boolean; onClick: () => void }) {
  return (
    <tr className={cn('cursor-pointer', resaltada ? cn(tinte, 'font-semibold [&>td]:border-b-transparent') : 'hover:bg-foreground/[0.04]', apagada && 'text-muted-foreground')} onClick={onClick}>
      <td className={cn(td, 'whitespace-nowrap py-0')}>
        <button type="button" className="inline-flex min-h-[36px] items-center text-left text-[15px] hover:underline focus-visible:underline focus-visible:outline-none" onClick={e => { e.stopPropagation(); onClick() }}>
          {nombre}
        </button>
      </td>
      {celdas}
    </tr>
  )
}

export function HubAprendizajePC({ areas, cursos, metaMap, generales, herramientas, recientes, onMaquina, onSeccion }: Props) {
  // Un solo detalle abierto en toda la tabla.
  const [abierto, setAbierto] = useState<{ slug: string; tipo: TipoContenido } | null>(null)
  const alternar = (slug: string, tipo: TipoContenido) =>
    setAbierto(a => (a && a.slug === slug && a.tipo === tipo ? null : { slug, tipo }))
  const columnaAbierta = (tipo: TipoContenido) => !!abierto && abierto.tipo === tipo
    && areas.some(a => a.maquinas.some(m => m.slug === abierto.slug))
  const hayHerramientas = Object.keys(herramientas).length > 0
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(260px,320px)] items-start gap-10 2xl:grid-cols-[minmax(0,1fr)_minmax(320px,420px)]">
      <div className="flex min-w-0 flex-col gap-6">
        {areas.map(({ nombre, maquinas }) => {
          const total = (k: 'manual' | 'procedures' | 'flows' | 'diagnosis') =>
            maquinas.reduce((s, m) => s + (metaMap[m.slug]?.[k] ?? 0), 0)
          return (
            <section key={nombre} className="flex flex-col gap-2.5">
              <h2 className="text-[15px] font-semibold text-foreground">
                {nombre} <span className="font-mono text-[13px] font-normal text-muted-foreground">{maquinas.length}</span>
              </h2>
              <table className="w-full border-collapse text-[15px] text-foreground">
                <thead>
                  <tr>
                    <th className={th}>Máquina</th>
                    {SECCIONES_HUB.map(s => (
                      <th key={s.key} className={cn(th, 'text-right', columnaAbierta(s.key) && 'font-semibold text-brand-ink')}>{s.label}</th>
                    ))}
                    {hayHerramientas && (
                      <th className={cn(th, 'text-right', columnaAbierta('herramientas') && 'font-semibold text-brand-ink')}>Simuladores y talleres</th>
                    )}
                    <th className={cn(th, 'text-right', fecha)}>Actualizada</th>
                  </tr>
                </thead>
                <tbody>
                  {maquinas.map(m => {
                    const meta = metaMap[m.slug]
                    const vacia = !!meta && meta.manual + meta.procedures + meta.flows + meta.diagnosis === 0
                    const suyas = herramientas[m.slug] ?? []
                    const abiertoAqui = abierto?.slug === m.slug ? abierto.tipo : null
                    const columnas = 5 + (hayHerramientas ? 1 : 0)
                    return (
                      <Fragment key={m.slug}>
                        <Fila
                          apagada={vacia}
                          resaltada={!!abiertoAqui}
                          onClick={() => onMaquina(m)}
                          nombre={vacia
                            ? <><span aria-hidden className="mr-2 inline-block size-[7px] rounded-full bg-ink-warn align-[1px]" />{m.name} · en preparación</>
                            : m.name}
                          celdas={<>
                            {SECCIONES_HUB.map(s => (
                              <td key={s.key} className={cn(td, num, 'py-1')}>
                                <Cifra n={meta?.[s.key]} abierta={abiertoAqui === s.key} onClick={() => alternar(m.slug, s.key)} />
                              </td>
                            ))}
                            {hayHerramientas && (
                              <td className={cn(td, num, 'py-1')}>
                                {suyas.length > 0
                                  ? <Cifra n={suyas.length} abierta={abiertoAqui === 'herramientas'} onClick={() => alternar(m.slug, 'herramientas')} />
                                  : <span className="text-muted-foreground/70">—</span>}
                              </td>
                            )}
                            <td className={cn(td, num, fecha)}>{fmtFecha(meta?.lastUpdatedAt)}</td>
                          </>}
                        />
                        {abiertoAqui && (
                          <tr className={tinte}>
                            <td colSpan={columnas + 1} className="border-b border-foreground/10 px-2.5 pb-2.5 pl-6 pt-0">
                              <div className="rounded-ctl bg-card px-3">
                                <div className="flex items-baseline justify-between gap-3 pb-1 pt-2 text-[13px] text-muted-foreground">
                                  <span>
                                    <span className="font-semibold text-foreground">
                                      {abiertoAqui === 'herramientas' ? 'Simuladores y talleres' : SECCIONES_HUB.find(s => s.key === abiertoAqui)?.label}
                                    </span>
                                    {' · '}{m.name}
                                  </span>
                                </div>
                                <ContenidoMaquina
                                  slug={m.slug}
                                  tipo={abiertoAqui}
                                  total={abiertoAqui === 'herramientas' ? suyas.length : (meta?.[abiertoAqui] ?? 0)}
                                  herramientas={suyas}
                                  onAbrirSeccion={s => onSeccion(m, s)}
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="border-t border-foreground/20 px-2.5 py-2">{maquinas.length} máquinas</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{total('manual')}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{total('procedures')}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{total('flows')}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{total('diagnosis')}</td>
                    {hayHerramientas && (
                      <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>
                        {maquinas.reduce((s, m) => s + (herramientas[m.slug]?.length ?? 0), 0)}
                      </td>
                    )}
                    <td className={cn('border-t border-foreground/20', fecha)} />
                  </tr>
                </tfoot>
              </table>
            </section>
          )
        })}

        {cursos.length > 0 && (() => {
          const v = (m: LearningMachine) => {
            const meta = metaMap[m.slug]
            return {
              lecciones: meta?.manual ?? 0,
              practica: meta?.procedures ?? 0,
              casos: (meta?.flows ?? 0) + (meta?.diagnosis ?? 0),
              examen: meta?.quiz ?? 0,
            }
          }
          const tot = cursos.map(v).reduce((a, b) => ({
            lecciones: a.lecciones + b.lecciones, practica: a.practica + b.practica, casos: a.casos + b.casos, examen: a.examen + b.examen,
          }), { lecciones: 0, practica: 0, casos: 0, examen: 0 })
          return (
            <section className="flex flex-col gap-2.5">
              <h2 className="text-[15px] font-semibold text-foreground">
                Capacitación y normativa <span className="font-mono text-[13px] font-normal text-muted-foreground">{cursos.length}</span>
              </h2>
              <table className="w-full border-collapse text-[15px] text-foreground">
                <thead>
                  <tr>
                    <th className={th}>Curso</th>
                    <th className={cn(th, 'text-right')}>Lecciones</th>
                    <th className={cn(th, 'text-right')}>Práctica</th>
                    <th className={cn(th, 'text-right')}>Casos</th>
                    <th className={cn(th, 'text-right')}>Examen</th>
                  </tr>
                </thead>
                <tbody>
                  {cursos.map(m => {
                    const x = v(m)
                    return (
                      <Fila
                        key={m.slug}
                        onClick={() => onMaquina(m)}
                        nombre={m.name}
                        celdas={<>
                          <td className={cn(td, num)}>{x.lecciones}</td>
                          <td className={cn(td, num)}>{x.practica}</td>
                          <td className={cn(td, num)}>{x.casos}</td>
                          <td className={cn(td, num)}>{x.examen}</td>
                        </>}
                      />
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="font-semibold">
                    <td className="border-t border-foreground/20 px-2.5 py-2">{cursos.length} cursos</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{tot.lecciones}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{tot.practica}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{tot.casos}</td>
                    <td className={cn('border-t border-foreground/20 px-2.5 py-2', num)}>{tot.examen}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          )
        })()}
      </div>

      <aside className="flex min-w-0 flex-col gap-2.5">
        <h2 className="text-[15px] font-semibold text-foreground">
          Para todas las máquinas <span className="font-mono text-[13px] font-normal text-muted-foreground">{generales.length}</span>
        </h2>
        <div className="flex flex-col border-t border-foreground/20">
          {generales.map(s => (
            <button
              key={s.id}
              type="button"
              onClick={s.onAbrir}
              className="flex min-h-[36px] flex-col items-start gap-px border-b border-foreground/10 py-1.5 text-left text-[15px] text-foreground hover:bg-foreground/[0.04]"
            >
              <span>{s.titulo}{s.enDesarrollo && <span className="text-muted-foreground"> · en desarrollo</span>}</span>
              <span className="text-[13px] leading-snug text-muted-foreground">{s.detalle}</span>
            </button>
          ))}
        </div>
        {recientes.length > 0 && (
          <>
            <h2 className="mt-2.5 text-[15px] font-semibold text-foreground">Abierta hace poco</h2>
            <div className="flex flex-col border-t border-foreground/20">
              {recientes.map(m => (
                <button
                  key={m.slug}
                  type="button"
                  onClick={() => onMaquina(m)}
                  className="flex min-h-[36px] items-center border-b border-foreground/10 py-1.5 text-left text-[15px] text-foreground hover:bg-foreground/[0.04]"
                >
                  {m.name}
                </button>
              ))}
            </div>
          </>
        )}
      </aside>
    </div>
  )
}
