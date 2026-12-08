/**
 * «Gates y P0» (gates iguales y subtarjetas al costado, opción A del 07-12), debajo de «Ritmo en vivo»: qué gate dejó de recibir, cuál está por cerrar y por qué
 * sube P0. Todo sale de `vivo/grader` (sin sesión) en el instante del reloj de la Baader, el mismo de las 4 tarjetas. Se carga con React.lazy.
 * El aviso sube a una línea sobre «Ritmo en vivo» (`#aviso-gates`). Con datos atrasados no hay aviso: se dice la hora.
 *
 * La caída y el llenado se dibujan con los cuadros del reloj y no tocan React; los textos se rehacen una vez por segundo. Con «reducir
 * movimiento» todo avanza por pasos de 2 s, salvo «Con movimiento» (`movimiento.ts`). Fuera de pantalla no dibuja, pero el aviso sigue al día.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronRight, CircleAlert, TriangleAlert } from 'lucide-react'
import { aWallClockMs } from '@/lib/horaDePlanta'
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { cn } from '@/lib/utils'
import { Sheet } from '@/components/piel/Sheet'
import { useMovimientoReducido, useSistemaReducido } from './ampliarHooks'
import { traerALaVista } from './bordeLibre'
import { BIN_SUPUESTO, altoGates, calibreCorto, calidadLarga, dibujarGates, esAnchoPc, filasTotales, soloFilaTurno, suavizarGates, type ColoresGates } from './gatesCanvas'
import type { DuenoCausa, GatesPublico } from './gatesPublicar'
import { abrirGates, estadoGates, gatesAtrasadas, haceTexto, instanteGates, lotesLeidos, type EstadoGates, type GatesAbierto } from './gatesVivo'
import { tDelCuadro } from './graderReloj'
import { CON_GATE, CON_GATE_CIERRE, FUERA_CALIBRE, FUERA_CALIDAD, minutoDelTurno, p0DeRango, p0DeTramo, type P0Grader } from './p0Grader'
import { alternarMovimiento, useMovimientoPedido } from './movimiento'
import { hhmm, hhmmss, type GraderMinutos } from './tarjetasEvDatos'
import { useModoPantalla } from './unaPantalla'
import { useReproduccion } from './useReproduccionMinuto'
import type { CuadroReloj } from './useRelojDeDatos'

/** Cuánto avanza por cuadro el llenado de las gates. */
const SUAVE = 0.12
const DUENO: Record<DuenoCausa, string> = { mantencion: 'Mantención', seteo: 'Seteo', 'sin-reparto': 'Sin clasificar' }
const COLOR_DUENO: Record<DuenoCausa, string> = { mantencion: 'var(--v2-mant)', seteo: 'var(--v2-ext)', 'sin-reparto': 'var(--v2-gris)' }

/** Las lecturas del turno acumuladas (las piezas vienen de 4 en 4 min); se vacían al cambiar de turno. */
function useGatesAcumuladas(pub: GatesPublico | null, turno: string): GatesAbierto | null {
  const guardado = useRef<{ turno: string; a: GatesAbierto | null }>({ turno, a: null })
  return useMemo(() => {
    const a = abrirGates(pub, guardado.current.turno === turno ? guardado.current.a : null)
    guardado.current = { turno, a }
    return a
  }, [pub, turno])
}

interface Vista { e: EstadoGates; quieta: boolean; edadS: number }

function descripcion({ e, edadS }: Vista): string {
  const gates = e.gates.slice(1).map((q, i) => `Gate ${i + 1}${q.calibre ? `, ${q.calibre} ${q.calidad}` : ''}: ${coma1(q.pzMin)} piezas por minuto, ${q.bin}${q.meta ? ` de ${q.meta}` : ''} piezas desde el último cierre, ${e.totales[i + 1]} en el turno`)
  const lotes = e.lotes.map((l) => ` Lote ${l.lote || 'sin nombre'}: ${l.n.reduce((t, n) => t + n, 0)} piezas, ${l.n[0]} a P0.`).join('')
  return `${gatesAtrasadas(edadS) ? `Datos de las ${hhmm(e.tMs)}` : e.veredicto.titulo}. ${gates.join('. ')}. P0: ${e.p0.turno} en el turno.${lotes}`
}

/** El P0 del turno, del mismo resumen que «Ritmo en vivo»: las dos tarjetas dicen lo mismo. */
export interface P0Turno { g0: number; p0Pct: number | null; mantencionPz: number; seteoPz: number; p0Grader?: P0Grader; min?: GraderMinutos | null }

const ROTULO = 'text-[15px] font-semibold leading-5 text-foreground'
function Sub({ titulo, nota, children }: { titulo: string; nota?: string; children: ReactNode }) {
  return (
    <div className="v2-tarjeta min-w-0 rounded-card px-4 py-3 text-[13px] leading-[18px] text-muted-foreground">
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-2"><h3 className={ROTULO}>{titulo}</h3>{nota && <span>{nota}</span>}</div>
      {children}
    </div>
  )
}
function Dato({ k, v, nota }: { k: string; v: string; nota?: string }) {
  return <p className="flex flex-wrap justify-between gap-x-2 py-0.5"><span>{k}</span><span><b className="font-semibold text-foreground">{v}</b>{nota}</span></p>
}
const p0DeLote = (l: { piezas: number; p0: number }) => `${milesPunto(l.p0)}${l.piezas > 0 ? ` · ${coma1((l.p0 / l.piezas) * 100)} %` : ''}`

const coma2 = (x: number) => x.toLocaleString('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

const EXPLICA: Record<string, string> = {
  [FUERA_CALIDAD]: 'Hay gates para su peso, pero no para su calidad.',
  [FUERA_CALIBRE]: 'Ninguna gate recibe ese peso.',
  [CON_GATE]: 'Había una gate para su peso y su calidad. Causa sin determinar.',
  [CON_GATE_CIERRE]: 'Su gate había cerrado hasta 20 s antes.',
}
/** El desglose de un motivo; lo que tenía gate va aparte, al final (Orel, 08-12). */
function Desglose({ det }: { det: Array<{ r: string; n: number }> }) {
  const conGate = (r: string) => r === CON_GATE || r === CON_GATE_CIERRE
  const grupos = [det.filter((q) => q.n > 0 && !conGate(q.r)), det.filter((q) => conGate(q.r) && (q.n > 0 || q.r === CON_GATE))]
  return (
    <>
      {grupos.map((g, i) => g.length > 0 && (
        <div key={i} className="mb-1.5 border-l-2 border-border pl-2">
          {g.map((q) => (
            <div key={q.r} className="py-0.5">
              <p className="flex justify-between gap-x-2 text-foreground"><span>{q.r}</span><span>{milesPunto(q.n)}</span></p>
              {EXPLICA[q.r] && q.n > 0 && <p className="text-[13px] leading-[18px]">{EXPLICA[q.r]}</p>}
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

/** Los botones del P0: un tramo (su índice), el turno o las horas que se elijan. */
const TURNO = -1
const LIBRE = -2

/** Las mismas líneas que «Resultados Clasificación» del Grader. Parte en el último tramo: es el que cuenta esa pantalla. */
function ComoElGrader({ d, min, cerrado }: { d: P0Grader; min: GraderMinutos | null; cerrado: boolean }) {
  const ultimo = d.tramos.length - 1
  /** null = el último tramo, aunque empiece uno nuevo. */
  const [elegido, setElegido] = useState<number | null>(null)
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const libre = min != null && d.ev != null
  const k = elegido === LIBRE && libre ? LIBRE : ultimo < 1 ? TURNO : elegido != null && elegido < 0 ? TURNO : Math.min(elegido ?? ultimo, ultimo)
  const ini = libre ? minutoDelTurno(desde, min) : null
  const fin = libre ? (hasta ? minutoDelTurno(hasta, min) : min.t0Min + min.n.length - 1) : null
  const error = k !== LIBRE ? null : ini == null || fin == null ? 'Elige horas dentro del turno.' : fin < ini ? '«Hasta» va después de «Desde».' : null
  const x = error ? null : k === LIBRE ? p0DeRango(d, min!, ini!, fin!) : p0DeTramo(d, k === TURNO ? null : k)
  const conPct = (n: number) => `${milesPunto(n)}${x && x.pz > 0 ? ` · ${coma2((n / x.pz) * 100)} %` : ''}`
  const opciones: Array<[number, string]> = [
    ...(ultimo > 0 ? d.tramos.map((t, i): [number, string] => [i, i === ultimo && !cerrado ? `Desde ${t.d}` : `${t.d} a ${t.h}`]) : []),
    [TURNO, 'Turno'],
    ...(libre ? [[LIBRE, 'Elegir horas'] as [number, string]] : []),
  ]
  const elegir = (v: number) => {
    if (v === LIBRE && !desde) setDesde(d.tramos[ultimo]?.d ?? '')
    setElegido(v === ultimo ? null : v)
  }
  return (
    <>
      {opciones.length > 1 && (
        <div className="mb-1.5 grid grid-cols-2 gap-1" role="group" aria-label="Tramo del P0">
          {opciones.map(([v, t], i) => (
            <button key={v} type="button" aria-pressed={k === v} onClick={() => elegir(v)} className={cn('min-h-[44px] rounded-full px-2 text-[13px] font-medium', i === opciones.length - 1 && opciones.length % 2 === 1 && 'col-span-2', k === v ? 'bg-primary text-primary-foreground' : 'bg-[var(--v2-reja)] text-foreground')}>{t}</button>
          ))}
        </div>
      )}
      {k === LIBRE && (
        <div className="mb-1.5 grid grid-cols-2 gap-2">
          {([['Desde', desde, setDesde], ['Hasta', hasta, setHasta]] as const).map(([t, v, poner]) => (
            <label key={t} className="min-w-0">{t}
              <input type="time" value={v} onChange={(ev) => poner(ev.target.value)} className="mt-0.5 block min-h-[44px] w-full min-w-0 rounded-[10px] bg-[var(--v2-reja)] px-2 text-[15px] text-foreground" />
            </label>
          ))}
          <p className="col-span-2">{error ?? (hasta ? 'Los dos minutos se cuentan.' : 'Sin «Hasta», cuenta hasta lo último leído.')}</p>
        </div>
      )}
      {x && (
        <>
          <Dato k="P0 total" v={conPct(x.motivos.reduce((s, m) => s + m.n, 0))} />
          {x.motivos.map((m) => (
            <div key={m.r}>
              <Dato k={m.r} v={conPct(m.n)} />
              {m.n > 0 && <Desglose det={m.det} />}
            </div>
          ))}
          <div className="mt-1 border-t border-border pt-1">
            <Dato k="Piezas" v={milesPunto(x.pz)} />
            <Dato k="Kilos a gates" v={milesPunto(x.kg)} />
          </div>
        </>
      )}
      {ultimo > 0 && k === ultimo && <p className="mt-1">Este tramo se compara con la pantalla del Grader, que parte de cero tras una detención o al cerrar casi todas las gates a la vez sin cambiar de lote.</p>}
      {d.est > 0 && <p className="mt-1">{milesPunto(d.est)} pz del turno con motivo estimado.</p>}
    </>
  )
}

function P0DelTurno({ p0, cerrado = false }: { p0: P0Turno; cerrado?: boolean }) {
  if (p0.p0Grader) return <ComoElGrader d={p0.p0Grader} min={p0.min ?? null} cerrado={cerrado} />
  const sinClasificar = p0.g0 - p0.seteoPz - p0.mantencionPz
  return (
    <>
      <Dato k="Seteo" v={milesPunto(p0.seteoPz)} />
      <Dato k="Fotocélula" v={milesPunto(p0.mantencionPz)} />
      {sinClasificar > 0 && <Dato k="Sin clasificar" v={milesPunto(sinClasificar)} />}
    </>
  )
}

/** El botón de la subtarjeta P0 y su hoja (Orel, 07-12): en el inicio queda solo el resumen. */
function DetalleP0({ p0, cerrado = false, diezMin }: { p0: P0Turno | null; cerrado?: boolean; diezMin?: ReactNode }) {
  const [abierta, setAbierta] = useState(false)
  if (!p0 && !diezMin) return null
  const grupo = 'rounded-card bg-card px-4 py-3'
  return (
    <>
      <button type="button" aria-haspopup="dialog" aria-label="Ver detalle de P0" onClick={() => setAbierta(true)} className="-mb-2 mt-1 flex min-h-[44px] w-full items-center justify-between border-t border-border text-[15px] font-medium text-primary">
        Ver detalle<ChevronRight className="h-4 w-4" aria-hidden />
      </button>
      <Sheet open={abierta} onClose={() => setAbierta(false)} title="Detalle de P0" surface="grouped" presentacionPC="compacta">
        <div className="v2-vars v2-piel space-y-3 pb-4 text-[15px] leading-5 tabular-nums text-muted-foreground">
          {p0 && (
            <div className={grupo}>
              <h3 className={cn(ROTULO, 'mb-2')}>Por motivo</h3>
              {!p0.p0Grader && <Dato k="Turno" v={textoTurno(p0)} />}
              <P0DelTurno p0={p0} cerrado={cerrado} />
            </div>
          )}
          {diezMin && <div className={grupo}>{diezMin}</div>}
        </div>
      </Sheet>
    </>
  )
}
/** El P0 partido como la pantalla del Grader (Orel, 07-12): sus cuatro motivos con dos decimales, del tramo que esa pantalla cuenta. */
function SubP0({ p0, diez, nota, cerrado = false, detalle }: { p0: P0Turno | null; diez?: { pct: number | null; n: number; total: number } | null; nota?: string; cerrado?: boolean; detalle: ReactNode }) {
  const d = p0?.p0Grader
  if (!d || d.tramos.length === 0) {
    return (
      <Sub titulo="P0" nota={nota}>
        <p className={CIFRA}>{diez ? (diez.pct == null ? '—' : `${coma1(diez.pct)} %`) : p0?.p0Pct == null ? '—' : `${coma1(p0.p0Pct)} %`}</p>
        {diez && <p>{milesPunto(diez.n)} de {milesPunto(diez.total)} pz</p>}
        {p0 && <Dato k="Turno" v={textoTurno(p0)} />}
        {detalle}
      </Sub>
    )
  }
  const k = d.tramos.length - 1
  const x = p0DeTramo(d, k)
  const n = x.motivos.reduce((s, m) => s + m.n, 0)
  const pct = (q: number) => (x.pz > 0 ? `${coma2((q / x.pz) * 100)} %` : '—')
  const t = d.tramos[k]!
  return (
    <Sub titulo="P0" nota={cerrado ? `${t.d} a ${t.h}` : `desde las ${t.d}`}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2"><b className={CIFRA}>{pct(n)}</b><span>{milesPunto(n)} de {milesPunto(x.pz)} pz</span></p>
      {x.motivos.map((m) => <Dato key={m.r} k={m.r} v={pct(m.n)} nota={` · ${milesPunto(m.n)}`} />)}
      <Dato k="Peso clasificado" v={`${milesPunto(x.kg)} kg`} />
      {diez && <Dato k={nota ? nota[0]!.toUpperCase() + nota.slice(1) : ''} v={diez.pct == null ? '—' : `${coma1(diez.pct)} %`} />}
      {detalle}
    </Sub>
  )
}
const CIFRA = 'text-[22px] font-semibold leading-7 text-foreground'
const textoTurno = (p0: P0Turno) => `${milesPunto(p0.g0)}${p0.p0Pct == null ? '' : ` · ${coma1(p0.p0Pct)} %`}`

function SubLotes({ pub }: { pub: GatesPublico }) {
  const lotes = lotesLeidos(pub)
  const uno = lotes[0]
  if (!uno) return null
  return lotes.length === 1 ? (
    <Sub titulo={`Lote ${uno.lote || 'sin nombre'}`}>
      <Dato k="Piezas" v={milesPunto(uno.piezas)} />
      <Dato k="A gates" v={milesPunto(uno.piezas - uno.p0)} />
      <Dato k="A P0" v={p0DeLote(uno)} />
    </Sub>
  ) : (
    <Sub titulo="Lotes" nota="piezas y P0">
      {lotes.slice(0, 3).map((l) => <Dato key={l.lote} k={l.lote || 'sin nombre'} v={milesPunto(l.piezas)} nota={` · P0 ${p0DeLote(l)}`} />)}
    </Sub>
  )
}

/** Con el turno cerrado (Orel, 07-12): los totales finales, quietos, hasta que empiece el turno siguiente. */
function GatesCierre({ a, p0 }: { a: GatesAbierto; p0: P0Turno | null }) {
  const una = useModoPantalla().alcance === 'todo'
  const gates = a.pub.g.slice(1)
  const mayor = Math.max(1, ...gates.map((q) => q.tot))
  return (
    <div role="region" data-gates="" className={cn('grid min-w-0 tabular-nums', una ? 'gates-una' : 'gap-3 xl:grid-cols-[minmax(0,1fr)_300px]')} aria-label="Gates y P0 del turno cerrado">
      <div className="v2-tarjeta min-w-0 rounded-card px-2.5 py-3.5 lg:px-5 lg:py-4">
        <div className="flex flex-wrap items-baseline gap-x-3.5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
          <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates</h3>
          <p>Turno cerrado</p>
          <p className="ml-auto">{milesPunto(gates.reduce((t, q) => t + q.tot, 0))} pz a gates</p>
        </div>
        <ul className={cn('grid grid-cols-6 gap-x-1.5 gap-y-3 lg:grid-cols-12 lg:gap-x-2', una ? 'mt-1' : 'mt-3')}>
          {gates.map((q, i) => (
            <li key={i} className={cn('min-w-0 text-center text-[11px] leading-[14px] lg:text-[13px] lg:leading-[18px]', q.tot ? 'text-foreground' : 'text-muted-foreground')}>
              <p className="text-[13px] font-semibold leading-[18px] lg:text-[15px]"><span className="sr-only">Gate {i + 1}</span><span aria-hidden>G{i + 1}</span></p>
              <div className={cn('relative my-1 h-20 overflow-hidden rounded-[10px]', una ? 'lg:h-16' : 'lg:h-28')} style={{ background: 'var(--v2-reja)' }} aria-hidden>
                <div className="absolute inset-x-0 bottom-0 h-full origin-bottom" style={{ background: 'var(--v2-acento)', opacity: 0.6, transform: `scaleY(${q.tot / mayor})` }} />
              </div>
              <p className="font-semibold">{milesPunto(q.tot)}</p>
              {q.cal && (
                <p className="whitespace-nowrap text-muted-foreground">{calibreCorto(q.cal)} lb<br />{calidadLarga(q.q)}</p>
              )}
            </li>
          ))}
        </ul>
        <p className={una ? 'sr-only' : 'mt-2 text-[13px] leading-[18px] text-muted-foreground'}>Piezas del turno por gate, con el último calibre y calidad de cada una.</p>
      </div>
      <div className={cn('grid min-w-0', una ? 'gates-lado' : 'content-start gap-3 sm:grid-cols-2 xl:grid-cols-1')}>
        {p0 && (
          <SubP0 p0={p0} nota="turno" cerrado detalle={<DetalleP0 p0={p0} cerrado />} />
        )}
        <SubLotes pub={a.pub} />
      </div>
    </div>
  )
}

interface Props { gates: GatesPublico | null; turno: string; p0: P0Turno | null }

export default function GatesP0({ cerrado, ...p }: Props & { cerrado: boolean }) {
  const a = useMemo(() => (cerrado ? abrirGates(p.gates) : null), [cerrado, p.gates])
  if (!cerrado) return <GatesEnVivo {...p} />
  return a ? <GatesCierre a={a} p0={p.p0} /> : null
}

function GatesEnVivo({ gates, turno, p0 }: Props) {
  const a = useGatesAcumuladas(gates, turno)
  const rep = useReproduccion()
  const reloj = rep?.activa ? rep.reloj : null
  const sistemaReducido = useSistemaReducido()
  const conMovimiento = useMovimientoPedido()
  const reducido = useMovimientoReducido()
  const modo = useModoPantalla()
  const una = modo.alcance === 'todo'
  const talle = !una ? 'normal' : modo.apretado ? 'apretada' : 'una'
  const seccion = useRef<HTMLDivElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const gris = useRef<HTMLParagraphElement>(null)
  const [vista, setVista] = useState<Vista | null>(null)
  const [pc, setPc] = useState(false)
  const [lugarAviso, setLugarAviso] = useState<HTMLElement | null>(null)
  // En cada paso: el lugar vive en otra parte del monitor y puede rehacerse.
  useEffect(() => { setLugarAviso(document.getElementById('aviso-gates')) }, [vista])

  useEffect(() => {
    if (!a) { setVista(null); return }
    let visible = true // hasta que el observador diga lo contrario: nunca parte en blanco
    let estado: EstadoGates | null = null
    let colores: ColoresGates | null = null
    let lleno: number[] | null = null
    let atrasada = false
    const instante = (c: CuadroReloj | null) => instanteGates(c ? tDelCuadro(c) : null, a.leidoMs)

    const pintar = (tMs: number, quieta: boolean) => {
      const cv = lienzo.current
      const x = cv?.getContext('2d')
      if (!cv || !x || !estado || !colores) return
      const w = cv.clientWidth
      if (!w) return
      const cinta = !reducido && !atrasada
      const h = altoGates(w, cinta, filasTotales(estado, soloFilaTurno(w, talle)).length, talle)
      const d = Math.max(1, window.devicePixelRatio || 1)
      if (cv.style.height !== `${h}px`) cv.style.height = `${h}px`
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d)
        cv.height = Math.round(h * d)
      }
      x.setTransform(d, 0, 0, d, 0, 0)
      x.clearRect(0, 0, w, h)
      const mueve = !reducido && !quieta
      lleno = suavizarGates(lleno, estado, mueve ? SUAVE : 1)
      dibujarGates(x, w, a, estado, tMs, colores, { talle, caida: mueve && cinta, cinta, lleno, ahora: atrasada ? hhmm(tMs) : 'ahora', atrasada })
    }
    /** Cifras, textos y un dibujo. */
    const paso = () => {
      if (document.hidden) return
      const { tMs, quieta } = instante(reloj ? reloj.cuadro() : null)
      estado = estadoGates(a, tMs)
      const ahora = aWallClockMs(new Date().toISOString())
      const edadS = ahora == null ? 0 : Math.max(0, (ahora - tMs) / 1000)
      atrasada = gatesAtrasadas(edadS)
      setVista({ e: estado, quieta, edadS })
      if (!visible) return
      setPc(esAnchoPc(lienzo.current?.clientWidth ?? 0, una))
      if (lienzo.current && gris.current) {
        const cs = getComputedStyle(lienzo.current)
        const v = (k: string) => cs.getPropertyValue(k).trim()
        colores = { texto: cs.color, gris: getComputedStyle(gris.current).color, reja: v('--v2-reja'), acento: v('--v2-acento'), atento: v('--v2-atento'), mal: v('--v2-mal-texto') }
      }
      pintar(tMs, quieta)
    }
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([x]) => { visible = !!x?.isIntersecting; paso() }, { rootMargin: '80px' })
    if (seccion.current) io?.observe(seccion.current)
    const timer = window.setInterval(paso, reducido ? 2000 : 1000)
    document.addEventListener('visibilitychange', paso)
    window.addEventListener('resize', paso)
    let pintado = NaN
    const baja = reloj && !reducido ? reloj.alCuadro((c) => {
      if (!visible || document.hidden) return
      const { tMs, quieta } = instante(c)
      if (tMs === pintado) return
      pintado = tMs
      pintar(tMs, quieta)
    }) : null
    paso()
    return () => {
      io?.disconnect()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', paso)
      window.removeEventListener('resize', paso)
      baja?.()
    }
  }, [a, reloj, reducido, una, talle])

  if (!a) return null
  const e = vista?.e
  const v = e?.veredicto
  const atrasada = vista != null && gatesAtrasadas(vista.edadS)
  const aviso = !atrasada && v?.nivel ? v : null
  const Icono = aviso?.nivel === 'mal' ? TriangleAlert : CircleAlert
  const colorAviso = aviso?.nivel === 'mal' ? 'var(--v2-mal-texto)' : 'var(--v2-atento-texto)'
  const nota10 = atrasada && e ? `10 min hasta las ${hhmm(e.tMs)}` : 'últimos 10 min'
  const estimado = e?.gates.some((q, g) => g > 0 && q.meta == null && q.bin > 0)
  return (
    <>
      {/* Apretada, las gates están a la vista: el aviso va en su propio título y no ocupa otra fila. */}
      {aviso && lugarAviso && talle !== 'apretada' && createPortal(
        <div
          role="status"
          className="flex min-h-[44px] items-center gap-2 rounded-card px-4 text-[15px] leading-5 lg:px-5"
          style={{ background: `color-mix(in srgb, ${aviso.nivel === 'mal' ? 'var(--v2-mal)' : 'var(--v2-atento)'} 16%, rgb(var(--card)))` }}
        >
          <p className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none" style={{ color: colorAviso }}>
            <Icono className="h-5 w-5 shrink-0" aria-label={aviso.nivel === 'mal' ? 'Alerta' : 'Atención'} />
            <b className="font-semibold tabular-nums">{aviso.titulo}</b>
          </p>
          <p className="hidden min-w-0 flex-1 truncate text-foreground lg:block">{aviso.detalle}</p>
          <button type="button" onClick={() => { if (seccion.current) traerALaVista(seccion.current) }} className="min-h-[44px] shrink-0 pl-2 font-medium text-primary">Ver gates</button>
        </div>,
        lugarAviso,
      )}
      <div role="region" ref={seccion} data-gates="" className={cn('grid min-w-0 tabular-nums', una ? 'gates-una' : 'gap-3 xl:grid-cols-[minmax(0,1fr)_300px]')} aria-label="Gates y P0">
        <div className="v2-tarjeta min-w-0 rounded-card px-2.5 py-3.5 lg:px-5 lg:py-4">
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
            <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates</h3>
            {aviso && talle === 'apretada' && (
              <p role="status" className="flex min-w-0 flex-1 items-center gap-1.5 whitespace-nowrap">
                <Icono className="h-4 w-4 shrink-0" style={{ color: colorAviso }} aria-label={aviso.nivel === 'mal' ? 'Alerta' : 'Atención'} />
                <b className="font-semibold" style={{ color: colorAviso }}>{aviso.titulo}</b>
                <span className="min-w-0 truncate text-foreground">{aviso.detalle}</span>
              </p>
            )}
            {!aviso && !atrasada && v && <p className="text-foreground">{v.titulo}</p>}
            <div className="ml-auto flex flex-wrap items-center gap-x-3.5 gap-y-0.5">
              <p ref={gris} className={cn(atrasada && 'rounded-full bg-muted px-2.5 py-[3px] font-medium')}>
                {vista ? (atrasada ? `Datos de las ${hhmm(vista.e.tMs)}, ${haceTexto(vista.edadS)}` : `${vista.quieta ? 'datos hasta las' : 'piezas de las'} ${hhmmss(vista.e.tMs)} · ${haceTexto(vista.edadS)}`) : ' '}
              </p>
              {sistemaReducido && (
                <button
                  type="button"
                  aria-pressed={conMovimiento}
                  onClick={alternarMovimiento}
                  title="Este equipo pide reducir el movimiento. El botón lo activa en todo el monitor y queda guardado en este equipo."
                  className={cn('flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-[15px] font-medium leading-5', talle === 'apretada' ? 'tap-44 min-h-[24px]' : 'min-h-[44px]', conMovimiento ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}
                >
                  {conMovimiento && <Check className="h-4 w-4" aria-hidden />}Con movimiento
                </button>
              )}
            </div>
          </div>
          {aviso && <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground lg:hidden"><b className="font-semibold" style={{ color: colorAviso }}>{aviso.titulo}.</b> {aviso.detalle}</p>}
          <div className={una ? 'h-1' : 'h-2'} aria-hidden />
          <canvas ref={lienzo} className="block w-full text-foreground" style={{ height: altoGates(0, !reducido) }} role="img" aria-label={vista ? descripcion(vista) : 'Gates y P0'} />
          <p className={una ? 'sr-only' : 'mt-1 text-[13px] leading-[18px] text-muted-foreground'}>
            Arriba, piezas desde el último cierre. Línea gris: cierre. Abajo, pz/min, calibre, calidad y total a gates del turno{e && e.lotes.length > 1 ? ' y por lote' : ''}.{estimado ? ` Azul claro: aún no se sabe con cuántas cierra; se llena contra ${BIN_SUPUESTO}.` : ''}{pc ? '' : ' P, Premium; I, Industrial.'}
          </p>
        </div>
        <div className={cn('grid min-w-0', una ? 'gates-lado' : 'content-start gap-3 sm:grid-cols-2 xl:grid-cols-1')}>
          <SubP0 p0={p0} diez={e?.p0 ?? null} nota={nota10} detalle={<DetalleP0 p0={p0} diezMin={e && e.causas.length > 0 && (
              <>
                <h3 className={cn(ROTULO, 'mb-1')}>{atrasada ? `Los ${nota10}` : 'Últimos 10 min'}</h3>
                <ul aria-label="Causas de P0 en 10 minutos">
                  {e.causas.slice(0, 4).map((c) => (
                    <li key={`${c.dueno}${c.rotulo}`} className="flex items-baseline gap-1.5 py-0.5">
                      <i className={cn('inline-block h-2 w-2 shrink-0', c.dueno === 'mantencion' ? 'rounded-[2px]' : 'rounded-full')} style={{ background: COLOR_DUENO[c.dueno] }} title={DUENO[c.dueno]} aria-label={DUENO[c.dueno]} role="img" />
                      <span className="min-w-0 flex-1">{c.rotulo}</span><b className="font-semibold text-foreground">{c.n}</b>
                    </li>
                  ))}
                </ul>
              </>
            )} />} />
          <div className={cn('min-w-0', una ? 'space-y-[var(--una-aire)]' : 'contents')}>
          <Sub titulo="Próximos cierres">
            {!atrasada && e && e.prox.length > 0
              ? e.prox.slice(0, 3).map((p) => <Dato key={p.g} k={`G${p.g}`} v={p.min < 1 ? 'menos de 1 min' : `~${Math.round(p.min)} min`} />)
              : <p>Sin estimación</p>}
          </Sub>
          <SubLotes pub={a.pub} />
          </div>
        </div>
      </div>
    </>
  )
}
