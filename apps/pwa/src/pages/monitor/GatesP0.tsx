/**
 * Tarjeta «Gates y P0» (opción A «Caída y bin», aprobada por Orel el 07-12): qué gate dejó de recibir, cuál está por cerrar y por qué
 * sube P0. Todo sale de `vivo/grader` (sin sesión) en el instante del reloj de la Baader, el mismo de las 4 tarjetas. Se carga con React.lazy.
 *
 * La caída se dibuja con los cuadros del reloj y no toca React; los textos y las cifras se rehacen una vez por segundo. Con «reducir
 * movimiento» no hay caída: todo avanza por pasos de 2 s, salvo que quien mira la pida con el botón «Con caída» (se guarda en el aparato;
 * solo aparece con esa preferencia activa y solo afecta a esta tarjeta). Fuera de pantalla o con la pestaña oculta no dibuja.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, CircleAlert, TriangleAlert } from 'lucide-react'
import { aWallClockMs } from '@/lib/horaDePlanta'
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { cn } from '@/lib/utils'
import { useMovimientoReducido } from './ampliarHooks'
import { ALTO_CELULAR, altoGates, dibujarGates, type ColoresGates } from './gatesCanvas'
import type { DuenoCausa, GatesPublico } from './gatesPublicar'
import { abrirGates, estadoGates, instanteGates, mmss, type EstadoGates, type GatesAbierto } from './gatesVivo'
import { tDelCuadro } from './graderReloj'
import { hhmmss } from './tarjetasEvDatos'
import { useReproduccion } from './useReproduccionMinuto'
import type { CuadroReloj } from './useRelojDeDatos'

/** Con la tarjeta así de ancha, P0 va al costado. */
const ANCHO_DOS_COLUMNAS = 1100
const CLAVE_CAIDA = 'monitor-gates-con-caida'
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

/** ¿Pidió ver la caída en este aparato? */
function useCaidaPedida() {
  const [pedida, setPedida] = useState(() => {
    try { return globalThis.localStorage?.getItem(CLAVE_CAIDA) === '1' } catch { return false }
  })
  const alternar = () => {
    const v = !pedida
    setPedida(v)
    try { globalThis.localStorage?.setItem(CLAVE_CAIDA, v ? '1' : '0') } catch { /* sin almacenamiento: queda en memoria */ }
  }
  return [pedida, alternar] as const
}

interface Vista { e: EstadoGates; quieta: boolean; edadS: number }

function descripcion({ e }: Vista): string {
  const gates = e.gates.slice(1).map((q, i) => `Gate ${i + 1}${q.calibre ? `, ${q.calibre} ${q.calidad}` : ''}: ${coma1(q.pzMin)} piezas por minuto, ${q.bin}${q.meta ? ` de ${q.meta}` : ''} piezas desde el último cierre`)
  return `${e.veredicto.titulo}. ${gates.join('. ')}. P0: ${e.p0.turno} en el turno.`
}

export default function GatesP0({ gates, turno }: { gates: GatesPublico | null; turno: string }) {
  const a = useGatesAcumuladas(gates, turno)
  const rep = useReproduccion()
  const reloj = rep?.activa ? rep.reloj : null
  const sistemaReducido = useMovimientoReducido()
  const [caidaPedida, alternarCaida] = useCaidaPedida()
  const reducido = sistemaReducido && !caidaPedida
  const seccion = useRef<HTMLElement>(null)
  const lienzo = useRef<HTMLCanvasElement>(null)
  const gris = useRef<HTMLParagraphElement>(null)
  const [vista, setVista] = useState<Vista | null>(null)
  const [ancha, setAncha] = useState(false)
  const hay = a != null

  useEffect(() => {
    const el = seccion.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setAncha(el.clientWidth >= ANCHO_DOS_COLUMNAS))
    ro.observe(el)
    return () => ro.disconnect()
  }, [hay])

  useEffect(() => {
    if (!a) { setVista(null); return }
    let visible = true // hasta que el observador diga lo contrario: nunca parte en blanco
    let estado: EstadoGates | null = null
    let colores: ColoresGates | null = null
    const instante = (c: CuadroReloj | null) => instanteGates(c ? tDelCuadro(c) : null, a.leidoMs)

    const pintar = (tMs: number, quieta: boolean) => {
      const cv = lienzo.current
      const x = cv?.getContext('2d')
      if (!cv || !x || !estado || !colores) return
      const w = cv.clientWidth
      if (!w) return
      const h = altoGates(w)
      const d = Math.max(1, window.devicePixelRatio || 1)
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d)
        cv.height = Math.round(h * d)
        cv.style.height = `${h}px`
      }
      x.setTransform(d, 0, 0, d, 0, 0)
      x.clearRect(0, 0, w, h)
      dibujarGates(x, w, a, estado, tMs, colores, { caida: !reducido && !quieta })
    }
    /** Cifras, textos y un dibujo. */
    const paso = () => {
      if (!visible || document.hidden) return
      const { tMs, quieta } = instante(reloj ? reloj.cuadro() : null)
      estado = estadoGates(a, tMs)
      const ahora = aWallClockMs(new Date().toISOString())
      setVista({ e: estado, quieta, edadS: ahora == null ? 0 : Math.max(0, (ahora - tMs) / 1000) })
      if (lienzo.current && gris.current) {
        const cs = getComputedStyle(lienzo.current)
        const v = (k: string) => cs.getPropertyValue(k).trim()
        colores = { texto: cs.color, gris: getComputedStyle(gris.current).color, reja: v('--v2-reja'), acento: v('--v2-acento'), mant: v('--v2-mant'), ext: v('--v2-ext'), atento: v('--v2-atento'), mal: v('--v2-mal-texto') }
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
  }, [a, reloj, reducido])

  if (!a) return null
  const e = vista?.e
  const v = e?.veredicto
  const Icono = v?.nivel === 'mal' ? TriangleAlert : CircleAlert
  const max = Math.max(1, ...(e?.causas ?? []).map((c) => c.n))
  return (
    <section ref={seccion} className="v2-tarjeta min-w-0 rounded-card px-2 py-3.5 tabular-nums lg:px-5 lg:py-[18px]" aria-label="Gates y P0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-1.5">
        <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates y P0</h3>
        <p ref={gris} className="text-[13px] leading-[18px] text-muted-foreground">
          {vista ? `${vista.quieta ? 'datos hasta las' : 'piezas de las'} ${hhmmss(vista.e.tMs)} · hace ${mmss(vista.edadS)}` : ' '}
        </p>
      </div>
      <div className="mx-1.5 my-2.5 min-h-[62px]">
        <p className="flex items-center gap-1.5 text-[20px] font-semibold leading-[25px] text-foreground" style={v?.nivel ? { color: v.nivel === 'mal' ? 'var(--v2-mal-texto)' : 'var(--v2-atento-texto)' } : undefined}>
          {v?.nivel ? <Icono className="h-5 w-5 shrink-0" aria-label={v.nivel === 'mal' ? 'Alerta' : 'Atención'} /> : null}
          <span className="min-w-0">{v?.titulo}</span>
        </p>
        <p className="mt-0.5 text-[13px] leading-[18px] text-muted-foreground">{v?.detalle}</p>
      </div>
      <div className={ancha ? 'grid grid-cols-[minmax(0,1fr)_minmax(0,320px)] gap-8 min-[1600px]:grid-cols-[minmax(0,1fr)_minmax(0,400px)]' : undefined}>
        <div className="min-w-0">
          <canvas ref={lienzo} className="block w-full text-foreground" style={{ height: ALTO_CELULAR }} role="img" aria-label={vista ? descripcion(vista) : 'Gates y P0'} />
          <div className="mx-1.5 mt-2 flex items-center justify-between gap-3">
          <p className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[13px] leading-[18px] text-muted-foreground">
            {([['pieza a gate', 'var(--v2-acento)', 'rounded-full'], ['P0 seteo', 'var(--v2-ext)', 'rounded-full'], ['P0 Mantención', 'var(--v2-mant)', 'rounded-[2px]']] as const).map(([t, c, r]) => (
              <span key={t} className="flex items-center gap-1"><i className={cn('inline-block h-[9px] w-[9px]', r)} style={{ background: c }} aria-hidden />{t}</span>
            ))}
          </p>
          {sistemaReducido && (
            <button
              type="button"
              aria-pressed={caidaPedida}
              onClick={alternarCaida}
              title="Este equipo pide reducir el movimiento. El botón muestra la caída solo en esta tarjeta."
              className={cn('flex min-h-[44px] shrink-0 items-center gap-1 rounded-full px-4 text-[15px] font-medium leading-5', caidaPedida ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}
            >
              {caidaPedida && <Check className="h-4 w-4" aria-hidden />}Con caída
            </button>
          )}
          </div>
          <p className="mx-1.5 mt-1 text-[13px] leading-[18px] text-muted-foreground">Arriba, piezas desde el último cierre; abajo, piezas por minuto en 3 min. Línea gris: cierre (fila de Matrix con cantidad 0).{altoGates(lienzo.current?.clientWidth ?? 0) > ALTO_CELULAR ? '' : ' P, Premium; I, Industrial.'}</p>
        </div>
        <div className={cn('min-w-0 px-1.5', !ancha && 'mt-3 border-t border-border pt-3')}>
          <p className="text-[13px] leading-[18px] text-muted-foreground">P0, últimos 10 minutos</p>
          <p className="flex flex-wrap items-baseline gap-x-1.5">
            <span className="text-[28px] font-semibold leading-[34px] text-foreground">{e?.p0.pct == null ? '—' : `${coma1(e.p0.pct)} %`}</span>
            {e && <span className="text-[13px] leading-[18px] text-muted-foreground">{milesPunto(e.p0.n)} de {milesPunto(e.p0.total)} pz · {milesPunto(e.p0.turno)} en el turno</span>}
          </p>
          <ul>
            {e?.causas.slice(0, 4).map((c) => (
              <li key={`${c.dueno}${c.rotulo}`} className="mt-2 text-[13px] leading-[18px]">
                <span className="flex justify-between gap-2"><span className="text-foreground">{c.rotulo} <span className="text-muted-foreground">{DUENO[c.dueno]}</span></span><b className="font-semibold text-foreground">{c.n}</b></span>
                <i className="mt-1 block h-1.5 w-full origin-left rounded-full" style={{ background: COLOR_DUENO[c.dueno], width: `${(c.n / max) * 100}%` }} aria-hidden />
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[13px] leading-[18px] text-muted-foreground">
            Próximos cierres: {e && e.prox.length > 0 ? e.prox.slice(0, 3).map((p, i) => (
              <span key={p.g}>{i > 0 && ' · '}<b className="font-semibold text-foreground">G{p.g}</b> {p.min < 1 ? 'en menos de 1 min' : `en ~${Math.round(p.min)} min`}</span>
            )) : 'sin estimación'}
          </p>
        </div>
      </div>
    </section>
  )
}
