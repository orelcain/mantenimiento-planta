/**
 * Tarjeta «Gates y P0» (compacta, opción A del 07-12), debajo de «Ritmo en vivo»: qué gate dejó de recibir, cuál está por cerrar y por qué
 * sube P0. Todo sale de `vivo/grader` (sin sesión) en el instante del reloj de la Baader, el mismo de las 4 tarjetas. Se carga con React.lazy.
 * El aviso sube a una línea sobre «Ritmo en vivo» (`#aviso-gates`). Con datos atrasados no hay aviso: se dice la hora.
 *
 * La caída y el llenado se dibujan con los cuadros del reloj y no tocan React; los textos se rehacen una vez por segundo. Con «reducir
 * movimiento» todo avanza por pasos de 2 s, salvo «Con movimiento» (`movimiento.ts`). Fuera de pantalla no dibuja, pero el aviso sigue al día.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, CircleAlert, TriangleAlert } from 'lucide-react'
import { aWallClockMs } from '@/lib/horaDePlanta'
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { cn } from '@/lib/utils'
import { useMovimientoReducido, useSistemaReducido } from './ampliarHooks'
import { traerALaVista } from './bordeLibre'
import { BIN_SUPUESTO, altoGates, dibujarGates, esAnchoPc, filasTotales, suavizarGates, type ColoresGates, type SuaveGates } from './gatesCanvas'
import type { DuenoCausa, GatesPublico } from './gatesPublicar'
import { abrirGates, estadoGates, gatesAtrasadas, haceTexto, instanteGates, type EstadoGates, type GatesAbierto } from './gatesVivo'
import { tDelCuadro } from './graderReloj'
import { alternarMovimiento, useMovimientoPedido } from './movimiento'
import { hhmm, hhmmss } from './tarjetasEvDatos'
import { useReproduccion } from './useReproduccionMinuto'
import type { CuadroReloj } from './useRelojDeDatos'

/** Cuánto avanzan por cuadro el llenado y el ancho de las gates. */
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

export default function GatesP0({ gates, turno }: { gates: GatesPublico | null; turno: string }) {
  const a = useGatesAcumuladas(gates, turno)
  const rep = useReproduccion()
  const reloj = rep?.activa ? rep.reloj : null
  const sistemaReducido = useSistemaReducido()
  const conMovimiento = useMovimientoPedido()
  const reducido = useMovimientoReducido()
  const seccion = useRef<HTMLElement>(null)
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
    let suave: SuaveGates | null = null
    let atrasada = false
    const instante = (c: CuadroReloj | null) => instanteGates(c ? tDelCuadro(c) : null, a.leidoMs)

    const pintar = (tMs: number, quieta: boolean) => {
      const cv = lienzo.current
      const x = cv?.getContext('2d')
      if (!cv || !x || !estado || !colores) return
      const w = cv.clientWidth
      if (!w) return
      const cinta = !reducido && !atrasada
      const h = altoGates(w, cinta, filasTotales(estado).length)
      const d = Math.max(1, window.devicePixelRatio || 1)
      if (cv.style.height !== `${h}px`) cv.style.height = `${h}px`
      if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) {
        cv.width = Math.round(w * d)
        cv.height = Math.round(h * d)
      }
      x.setTransform(d, 0, 0, d, 0, 0)
      x.clearRect(0, 0, w, h)
      const mueve = !reducido && !quieta
      suave = suavizarGates(suave, estado, mueve ? SUAVE : 1)
      dibujarGates(x, w, a, estado, tMs, colores, { caida: mueve && cinta, cinta, suave, ahora: atrasada ? hhmm(tMs) : 'ahora', atrasada })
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
      setPc(esAnchoPc(lienzo.current?.clientWidth ?? 0))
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
  const atrasada = vista != null && gatesAtrasadas(vista.edadS)
  const aviso = !atrasada && v?.nivel ? v : null
  const Icono = aviso?.nivel === 'mal' ? TriangleAlert : CircleAlert
  const colorAviso = aviso?.nivel === 'mal' ? 'var(--v2-mal-texto)' : 'var(--v2-atento-texto)'
  const estimado = e?.gates.some((q, g) => g > 0 && q.meta == null && q.bin > 0)
  return (
    <>
      {aviso && lugarAviso && createPortal(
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
      <section ref={seccion} className="v2-tarjeta min-w-0 rounded-card px-2.5 py-3.5 tabular-nums lg:px-5 lg:py-4" aria-label="Gates y P0">
        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
          <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Gates y P0</h3>
          <p className="text-[20px] font-semibold leading-[25px] text-foreground">P0 {atrasada && e ? `a las ${hhmm(e.tMs)}: ` : ''}{e?.p0.pct == null ? '—' : `${coma1(e.p0.pct)} %`}</p>
          {e && <p>{milesPunto(e.p0.n)} de {milesPunto(e.p0.total)} pz en 10 min · {milesPunto(e.p0.turno)} en el turno</p>}
          <div className="ml-auto flex flex-wrap items-center gap-x-3.5 gap-y-0.5">
            <p className="hidden flex-wrap gap-x-3 lg:flex">
              {([['pieza a gate', 'var(--v2-acento)', 'rounded-full'], ['P0 seteo', 'var(--v2-ext)', 'rounded-full'], ['P0 Mantención', 'var(--v2-mant)', 'rounded-[2px]']] as const).map(([t, c, r]) => (
                <span key={t} className="flex items-center gap-1"><i className={cn('inline-block h-[9px] w-[9px]', r)} style={{ background: c }} aria-hidden />{t}</span>
              ))}
            </p>
            <p ref={gris} className={cn(atrasada && 'rounded-full bg-muted px-2.5 py-[3px] font-medium')}>
              {vista ? (atrasada ? `Datos de las ${hhmm(vista.e.tMs)}, ${haceTexto(vista.edadS)}` : `${vista.quieta ? 'datos hasta las' : 'piezas de las'} ${hhmmss(vista.e.tMs)} · ${haceTexto(vista.edadS)}`) : ' '}
            </p>
            {sistemaReducido && (
              <button
                type="button"
                aria-pressed={conMovimiento}
                onClick={alternarMovimiento}
                title="Este equipo pide reducir el movimiento. El botón lo activa en todo el monitor y queda guardado en este equipo."
                className={cn('flex min-h-[44px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-4 text-[15px] font-medium leading-5', conMovimiento ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground')}
              >
                {conMovimiento && <Check className="h-4 w-4" aria-hidden />}Con movimiento
              </button>
            )}
          </div>
        </div>
        <div className="mb-2 mt-0.5 flex flex-wrap gap-x-5 gap-y-0.5 text-[13px] leading-[18px] text-muted-foreground">
          {aviso
            ? <p className="lg:hidden"><b className="font-semibold" style={{ color: colorAviso }}>{aviso.titulo}.</b> {aviso.detalle}</p>
            : !atrasada && v && <p className="text-foreground">{v.titulo}</p>}
          <ul className="flex flex-wrap gap-x-2.5" aria-label="Causas de P0 en 10 minutos">
            {e?.causas.slice(0, 4).map((c) => (
              <li key={`${c.dueno}${c.rotulo}`} className="flex items-center gap-1">
                <i className={cn('inline-block h-2 w-2 shrink-0', c.dueno === 'mantencion' ? 'rounded-[2px]' : 'rounded-full')} style={{ background: COLOR_DUENO[c.dueno] }} title={DUENO[c.dueno]} aria-label={DUENO[c.dueno]} role="img" />
                {c.rotulo} <b className="font-semibold text-foreground">{c.n}</b>
              </li>
            ))}
          </ul>
          <p>
            Próximos cierres: {!atrasada && e && e.prox.length > 0 ? e.prox.slice(0, 3).map((p, i) => (
              <span key={p.g}>{i > 0 && ' · '}<b className="font-semibold text-foreground">G{p.g}</b> {p.min < 1 ? 'en menos de 1 min' : `en ~${Math.round(p.min)} min`}</span>
            )) : 'sin estimación'}
          </p>
        </div>
        <canvas ref={lienzo} className="block w-full text-foreground" style={{ height: altoGates(0, !reducido) }} role="img" aria-label={vista ? descripcion(vista) : 'Gates y P0'} />
        <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">
          {pc ? 'Junto a' : 'Bajo'} cada gate, piezas desde el último cierre. Línea gris: cierre. Abajo, el total del turno{e && e.lotes.length > 1 ? ' y por lote' : ' y su lote'}.{estimado ? ` Azul claro: aún no se sabe con cuántas cierra; se llena contra ${BIN_SUPUESTO}.` : ''}{pc ? '' : ' P, Premium; I, Industrial.'}
        </p>
      </section>
    </>
  )
}
