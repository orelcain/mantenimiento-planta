/**
 * PROTOTIPO «monitor v2» (no producción, ?glass=v2).
 *
 * Nace del panel MiroFish del 26-10 (28 respuestas) y del reel «Glassy
 * Dashboard V2»: lo que envejecía el monitor no era la falta de vidrio sino
 * los párrafos dentro de las tarjetas y los números que no destacaban. Cada
 * tarjeta responde UNA pregunta con UNA cifra grande y una píldora de
 * contexto. El «por qué» vuelve en dos niveles, sin ensuciar la vista de lejos:
 *  · gráficos con hover (PC) / toque (celular) que muestran el punto exacto;
 *  · cada tarjeta se toca y abre su detalle: hoja desde abajo en celular,
 *    panel lateral en PC.
 * Lo de siempre sigue debajo, plegado en «Ver análisis completo».
 *
 * Vistas: `CabeceraV2`, `MonitorV2` (El turno) y los tipos de Análisis (la vista vive en `AnalisisV2`).
 */
/* eslint-disable react-refresh/only-export-components -- el formato y los primitivos se comparten con AnalisisV2 (a esos solo se les agregó `export`) */
import { CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Clock, Cpu, Filter, Info, Minimize2, Wrench, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ListCell, ListGroup, Pill, Sheet } from '@/components/piel'
import type { PillTone } from '@/components/piel/Pill'
import type { HoraExtra } from './horaExtra'
import type { DuenoPerdida } from '@/services/shoplogix/monitorEventos'
import type { MonitorStatus } from '@/services/shoplogix/publicShiftMonitor.service'
import { cuotaA, type PacePoint } from '@/services/shoplogix/monitorCompare'
import type { HourlyRow } from '@/services/shoplogix/monitorHourly'
import type { ParetoRow } from '@/services/shoplogix/monitorPareto'
import type { SemanaReparto } from './repartoSemanal'
import { contenedorPlural, vaciasEtiqueta, type Cascada, type Contenedor } from './cascadaTurno'
import type { DetalleCascada, DuenoDetalle, HoraDetalle, RenglonDetalle } from './cascadaDetalle'
import type { DetalleCascadaMeta } from './cascadaMetaDetalle'
import { CascadaMetaV2 } from './CascadaMetaV2'
import { DUENO_UI } from './duenoUi'
import { useZoomGesto, type Ventana } from './useZoomGesto'
import { Globo, Icono, Tarjeta } from './AmpliarV2'
import { CifrasExpedientePC } from './CifrasExpedientePC'
import { DetalleExpedientePC } from './DetalleExpedientePC'
import { PiezasExpedientePC, TurnoExpedientePC } from './TurnoExpedientePC'
import { useEntradaEscalonada, useEsPc } from './ampliarHooks'
import { etiquetaMaquina, paradasDetalle, varaDeMinuto, type VaciosTurno } from './ritmoVivo'
import { desgloseDe, detencionesPorMinuto, varaCambio, type Desglose } from './desglose'
import { BotonInfo, GloboCarros, GloboRitmo } from './GlobosFranja'
import { DesglosePiezas } from './DesglosePiezas'
import { detencionLinea } from './desgloseVista'
import { cascadaPorMeta, type CascadaPorMeta } from './cascadaPerilla'
import { bandasEnteras, diaMesPerilla, MODO_UMBRAL_POR_OMISION, perillaVigenteEn, tonoVara, umbralEntero, type ModoUmbral, type PerillaPublica, type PerillasDeLinea, type VaraUmbral } from './perilla'
import { EditorPerilla, type PerillaEditorDatos } from './EditorPerilla'
import { EditorUmbral, type EfectoBaader, type UmbralEditorDatos } from './EditorUmbral'
import { useIsAdmin } from '@/store/authStore'
import type { PestanaMonitor } from './BarraLateralPC'
import { horaDelCuadro, minutoDeDatos, piezasMostradas } from './aEstaHora'
import { useCifrasVivas, VistaVivaCtx, type VistaViva } from './useCifrasVivas'
import { CifraViva } from './CifraViva'
import { horasEnCuadro } from './horaAHoraViva'
import { adelanteAtras, cifraTurnoAnterior, deLaMeta, minutosCompletos, type ParadasMaquina } from './ejeTurno'
import { FranjaCinta } from './FranjaCinta'
import { filasDeBaader } from './baadersMinuto'
import { RitmoDetalle } from './RitmoBaaders'
import type { DatosAporte } from './aporteBaaders'
import type { ParoPedido } from './tarjetasEvDatos'
import { ModoPantallaCtx, useMedirModo } from './unaPantalla'
import { GraficoRitmoVivo, type EjeDatos } from './GraficoRitmoVivo'
import { useRelojDeDatos } from './useRelojDeDatos'
import { ChipDesfase } from './ChipDesfase'
import { ReproduccionCtx, useReproduccion, useReproduccionMinuto, type Reproduccion } from './useReproduccionMinuto'
import type { EntradaRep, Tope } from './reproduccionMinuto'
import type { Lectura } from './relojDeDatos'

// ── Formato ──────────────────────────────────────────────────────────────────

export const int = (n: number) => Math.round(n).toLocaleString('es-CL')
export const dec = (n: number, d = 1) => n.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d })
export const firmado = (n: number, f: (x: number) => string = int) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${f(Math.abs(n))}`
export const horas = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`)
export const hhmm = (iso: string) => iso.slice(11, 16)
/** Para una cifra grande: «8,2 h» cabe en media tarjeta de celular; «8 h 13 min» no. */
const horasCifra = (min: number) => (min >= 60 ? `${dec(min / 60)} h` : `${Math.round(min)} min`)
const relojDe = (ms: number) => new Date(ms).toISOString().slice(11, 16)
export const semanaCorta = (k: string) => `${k.slice(8, 10)}/${k.slice(5, 7)}`

/** Color de relleno por dueño, como variable CSS (el SVG no lee clases bg-*). */
export const RELLENO: Record<DuenoPerdida, string> = {
  mantencion: 'var(--v2-mant)',
  externo: 'var(--v2-ext)',
  'sin-imputar': 'var(--v2-gris)',
  programado: 'var(--v2-prog)',
}
const DUENOS = ['mantencion', 'externo', 'sin-imputar'] as const

// ── Interacción ──────────────────────────────────────────────────────────────

/**
 * Elemento activo de un gráfico: hover con mouse, toque con el dedo (el toque
 * alterna). `stopPropagation` para que tocar una barra no abra el detalle de
 * la tarjeta que la contiene.
 */
function useActivo() {
  const [activo, setActivo] = useState<number | null>(null)
  const en = (i: number) => ({
    onPointerEnter: (e: ReactPointerEvent) => { if (e.pointerType === 'mouse') setActivo(i) },
    onClick: (e: { stopPropagation: () => void }) => { e.stopPropagation(); setActivo((a) => (a === i ? null : i)) },
  })
  const salir = { onPointerLeave: (e: ReactPointerEvent) => { if (e.pointerType === 'mouse') setActivo(null) } }
  return { activo, en, salir }
}

// ── Detalle: hoja (celular) / panel lateral (PC) ─────────────────────────────

export function PanelDetalle({ abierto, titulo, sub, onClose, children, forma = 'panel' }: {
  abierto: boolean; titulo: string; sub?: string; onClose: () => void; children: ReactNode
  /** `expediente`: en PC, ventana con la pregunta al costado (los detalles de Análisis). */
  forma?: 'panel' | 'expediente'
}) {
  const pc = useEsPc()
  useEffect(() => {
    if (!abierto || !pc || forma === 'expediente') return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [abierto, pc, onClose, forma])
  if (!pc) {
    return (
      <Sheet
        open={abierto}
        onClose={onClose}
        title={titulo}
        description={sub}
        surface="grouped"
        /* El mismo «Reducir» de Piezas, Camino y Ritmo en vivo: todas las hojas de cifras se cierran igual. */
        headerAction={<button type="button" onClick={onClose} className="v2-amp tap-44" aria-label={`Reducir ${titulo}`}><Minimize2 className="h-3.5 w-3.5" aria-hidden /><span>Reducir</span></button>}
      >
        <div className="v2-vars space-y-5 pb-4">{children}</div>
      </Sheet>
    )
  }
  if (forma === 'expediente') return <DetalleExpedientePC abierto={abierto} titulo={titulo} sub={sub} onClose={onClose}>{children}</DetalleExpedientePC>
  if (!abierto) return null
  return createPortal(
    <div className="fixed inset-0 z-[100]">
      <div className="absolute inset-0 bg-black/25" onClick={onClose} aria-hidden />
      <aside role="dialog" aria-modal="true" aria-label={titulo} className="v2-panel-lateral v2-vars absolute inset-y-3 right-3 flex w-[460px] max-w-[calc(100vw-24px)] flex-col rounded-[32px] text-foreground">
        <div className="flex items-start gap-3 px-6 pb-3 pt-6">
          <div className="min-w-0 flex-1">
            <h2 className="text-[22px] font-semibold leading-tight tracking-tight">{titulo}</h2>
            {sub && <p className="mt-1 text-[14px] text-muted-foreground">{sub}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="tap-44 inline-flex h-9 w-9 items-center justify-center rounded-full bg-muted-foreground/[0.12] text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3 pb-6">{children}</div>
      </aside>
    </div>,
    document.body,
  )
}

export function Grupo({ titulo, nota, children }: { titulo?: string; nota?: string; children: ReactNode }) {
  return <ListGroup title={titulo} footer={nota}>{children}</ListGroup>
}

/**
 * La fila de cifra de las hojas de detalle (Piezas del turno, Ritmo de la línea, Respuesta de Mantención): el rótulo a 15/400
 * a la izquierda y la cifra a 17/600 (tabular) a la derecha, con su nota a 12 px bajo cada uno; mínimo 44 px de alto.
 * Es local a propósito: el `ListCell` compartido, en celular, pone el rótulo grande y la cifra chica debajo (la jerarquía
 * al revés para una hoja de números) y lo usan otras pantallas.
 */
export function FilaCifra({ title, value, valueSub, subtitle }: { title: ReactNode; value: ReactNode; valueSub?: ReactNode; subtitle?: ReactNode }) {
  return (
    <div className="relative flex min-h-[44px] items-center justify-between gap-3 px-4 py-2.5 before:absolute before:left-4 before:right-0 before:top-0 before:h-px before:bg-border before:content-[''] first:before:hidden">
      <div className="min-w-0 flex-1">
        <div className="text-[15px] leading-tight text-foreground">{title}</div>
        {subtitle && <div className="mt-0.5 text-[12px] leading-tight text-muted-foreground">{subtitle}</div>}
      </div>
      <div className="shrink-0 text-right tabular-nums">
        <div className="text-[17px] font-semibold leading-tight text-foreground">{value}</div>
        {valueSub && <div className="mt-0.5 text-[12px] leading-tight text-muted-foreground">{valueSub}</div>}
      </div>
    </div>
  )
}

export const Punto = ({ color }: { color: string }) => <i className="block h-3 w-3 rounded-full" style={{ background: color }} />

// ── Primitivos de tarjeta ────────────────────────────────────────────────────

/** «meta a las 14:32 10.667» del ampliado de Piezas: la cuota y su hora en el MISMO instante que la cifra (`useCifrasVivas`). */
function MetaALaHoraViva({ hora, piezas }: { hora: string | null; piezas: number }) {
  const v = useCifrasVivas()
  const h = v?.tMs != null ? relojDe(v.tMs) : hora
  return (
    <span className="text-[13px] tabular-nums text-muted-foreground">
      meta {h ? `a las ${h}` : 'a esta hora'} <b className="font-semibold text-foreground">{int(v?.cuota ?? piezas)}</b>
    </span>
  )
}

/** El turno anterior a esta hora, con el «N adelante / atrás» del MISMO cuadro que la cifra grande (`useCifrasVivas`). */
function FilaPrevioViva({ calc, respaldo, cerrado }: {
  calc: (tMs: number | null, hechas: number) => { label: string; modo: 'al-cierre' | 'a-esta-hora'; piezas: number; diff: number } | null
  respaldo: { label: string; modo: 'al-cierre' | 'a-esta-hora'; piezas: number; diff: number }
  cerrado: boolean
}) {
  const v = useCifrasVivas()
  const c = (v && !cerrado ? calc(v.tMs, v.hechas) : null) ?? respaldo
  return <FilaCifra title={`${c.label} ${c.modo === 'al-cierre' ? 'al cierre' : 'a esta hora'}`} value={`${int(c.piezas)} pz`} valueSub={`${adelanteAtras(c.diff)} ${cerrado ? 'este turno' : 'hoy'}`} />
}

/** «Faltan» / «Meta superada» del ampliado, con las piezas del mismo instante que la cifra grande. */
function FaltanViva({ meta, mostradas }: { meta: number; mostradas: number }) {
  const hechas = useCifrasVivas()?.hechas ?? mostradas
  const pct = Math.round((hechas / meta) * 100)
  return hechas >= meta
    ? <FilaCifra title="Meta superada" value={hechas - meta > 0 ? `${int(hechas - meta)} pz adelante` : 'en la meta'} valueSub={`${pct} % hecho`} />
    : <FilaCifra title="Faltan" value={`${int(meta - hechas)} pz`} valueSub={`${pct} % hecho`} />
}

/** «Faltan para la meta» del detalle «Al cierre»: la meta menos las hechas del cuadro, la misma resta de «Faltan» en «Piezas del turno». */
function FaltanMetaCierreViva({ faltan, meta }: { faltan: number; meta: number | null }) {
  const hechas = useCifrasVivas()?.hechas
  return <>{int(hechas != null && meta != null ? Math.max(0, meta - Math.round(hechas)) : faltan)} pz</>
}

/** «Por máquina» del ampliado: las piezas de esa Baader en el MISMO cuadro que la cifra grande (suman «Piezas del turno»). */
function PiezasMaquinaViva({ nombre, piezas }: { nombre: string; piezas: number }) {
  const v = useCifrasVivas()?.porMaquina?.find((m) => m.nombre === nombre)?.valor ?? piezas
  return <>{int(v)} pz</>
}

function Cifra({ valor, unidad, chica }: { valor: ReactNode; unidad?: string; chica?: boolean }) {
  return (
    <div className="mt-3 flex items-baseline gap-1.5">
      <span className={`${chica ? 'v2-cifra-chica' : 'v2-cifra'} tabular-nums font-semibold leading-none tracking-tight text-foreground`}>{valor}</span>
      {unidad && <span className="text-[15px] text-muted-foreground">{unidad}</span>}
    </div>
  )
}

function Contexto({ tono, children, nota }: { tono: PillTone; children: ReactNode; nota?: string }) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
      <Pill tone={tono} className="tabular-nums">{children}</Pill>
      {nota && <span className="text-[13px] tabular-nums text-muted-foreground">{nota}</span>}
    </div>
  )
}

export function Leyenda({ items }: { items: Array<{ color: string; label: string; trazo?: 'linea' | 'punteada' }> }) {
  return (
    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5">
          {it.trazo === 'punteada'
            ? <i className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: it.color }} />
            : it.trazo === 'linea'
              ? <i className="h-[3px] w-4 rounded-full" style={{ background: it.color }} />
              : <i className="h-2 w-2 rounded-full" style={{ background: it.color }} />}
          {it.label}
        </span>
      ))}
    </div>
  )
}

/** Barra horizontal con etiqueta y valor: el «Spending by category» del reel, sin dona. */
function FilaBarra({ label, sub, valor, frac, color }: { label: string; sub?: string; valor: string; frac: number; color: string }) {
  return (
    <li className="min-w-0">
      <div className="flex items-baseline justify-between gap-3 text-[15px]">
        <span className="min-w-0 truncate text-foreground">{label}</span>
        <span className="shrink-0 tabular-nums text-muted-foreground">{valor}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted-foreground/[0.12]">
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, frac * 100))}%`, background: color }} />
      </div>
      {sub && <div className="mt-1 text-[12px] text-muted-foreground">{sub}</div>}
    </li>
  )
}

/** 0 = solo lo esencial · 1 = «Ver más» (tarjetas nuevas) · 2 = además la versión clásica. */
export type VistaV2 = 0 | 1 | 2

function BotonDetalle({ vista, onVista, conMas = true }: { vista: VistaV2; onVista: (v: VistaV2) => void; conMas?: boolean }) {
  const abierto = conMas ? vista >= 1 : vista === 2
  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => onVista(abierto ? 0 : conMas ? 1 : 2)}
        className="tap-44 flex min-h-[44px] items-center gap-1.5 rounded-full px-4 py-2 text-[15px] text-primary transition-colors hover:bg-primary/10"
      >
        {abierto ? 'Ver menos' : conMas ? 'Ver más del turno' : 'Ver versión clásica'}
        <ChevronDown className={`h-4 w-4 transition-transform ${abierto ? 'rotate-180' : ''}`} />
      </button>
      {conMas && vista >= 1 && (
        <button type="button" onClick={() => onVista(vista === 2 ? 1 : 2)} className="tap-44 inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[13px] text-muted-foreground hover:text-foreground">
          {vista === 2 ? 'Ocultar versión clásica' : 'Ver versión clásica (todo el detalle de antes)'}
        </button>
      )}
      <a href={urlClasico()} className="tap-44 inline-flex min-h-[44px] items-center rounded-full px-3 py-1 text-[13px] text-muted-foreground hover:text-foreground">
        Volver al monitor anterior
      </a>
    </div>
  )
}

/** Misma URL con ?glass=clasico: el monitor de antes, sin el v2. */
function urlClasico(): string {
  const u = new URL(window.location.href)
  u.searchParams.set('glass', 'clasico')
  return u.pathname + u.search
}

const ic = 'h-3.5 w-3.5'

// ── Velocidad minuto a minuto ────────────────────────────────────────────────

/** Ciclos por minuto de cada máquina, tal como los entrega Shoplogix (el pulso del turno). */
export interface MinutoTurno {
  desde: string
  maquinas: Array<{ id: string; nombre: string; esperado: number | null; cycles: number[] }>
}

/** Una parada ubicada en el reloj (ms, misma base que `MinutoTurno.desde`). */
export interface EventoMarcado {
  desdeMs: number
  hastaMs: number
  causa: string | null
  /** La máquina de la parada (id de `MinutoTurno.maquinas`). null = no se sabe: se marca en todas. */
  maquinaId?: string | null
}

type TonoMinuto = 'ok' | 'warn' | 'crit' | 'sin'
/** Una vara de minuto (la de `perilla.ts`): su valor, de dónde sale y, con perilla, su modo y sus partes. */
export type VaraDeMinuto = VaraUmbral
/** Tono de un minuto contra SU vara: con perilla, «a ritmo» es la perilla completa; sin perilla, el 75 % de siempre. */
function tonoDeMinuto(v: number, vara: VaraDeMinuto): TonoMinuto {
  const t = tonoVara(v, vara)
  return t === 'bien' ? 'ok' : t === 'atento' ? 'warn' : t === 'mal' ? 'crit' : 'sin'
}

/**
 * % de los `n` minutos en que la fila anduvo a ritmo, cada minuto contra SU vara (`varaK[k]`, con su fuente). Null si la fila
 * no tiene esperado de Shoplogix o no hay minutos. Puro: lo prueba `__tests__/perillaConsumidores.test.ts`.
 */
export function pctARitmoFila(cycles: number[], varaK: VaraDeMinuto[], n: number, esperado: number | null): number | null {
  if (esperado == null || n === 0) return null
  /* Sin vara en ningún minuto (meta 0 y sin perilla) no hay umbral: la celda dice «—», no un porcentaje sin referencia. */
  if (!varaK.slice(0, n).some((v) => v?.cpm != null && v.cpm > 0)) return null
  let ok = 0
  for (let k = 0; k < n; k++) if (tonoDeMinuto(cycles[k] ?? 0, varaK[k] ?? { cpm: null, fuente: 'shoplogix' }) === 'ok') ok++
  return Math.round((ok / n) * 100)
}

/**
 * Lo que la tarjeta «Minutos a ritmo de la línea» muestra de una Baader con cada modo (A2-2b): el umbral del último minuto y el % de
 * minutos a ritmo de todo el turno, con la vara de cada minuto escrita en ese modo (solo las de perilla; las de Shoplogix no cambian).
 * Usa `umbralEntero` y `pctARitmoFila`, igual que la franja: con el modo vigente, da lo mismo que la franja. Puro.
 */
export function efectoDeModos(cycles: number[], varaK: VaraDeMinuto[], n: number, esperado: number | null): Record<ModoUmbral, { umbral: number | null; pct: number | null }> {
  const kUlt = Math.max(0, n - 1)
  const con = (modo: ModoUmbral) => {
    const vk = varaK.map((v) => (v.fuente === 'perilla' ? { ...v, modo } : v))
    return { umbral: vk[kUlt] ? umbralEntero(vk[kUlt]) : null, pct: pctARitmoFila(cycles, vk, n, esperado) }
  }
  return { calibrado: con('calibrado'), optimo: con('optimo') }
}
/* Paleta calma: lo normal va en el acento y solo lo que se queda atrás toma color (ámbar y coral apagados). */
const COLOR_MINUTO: Record<TonoMinuto, string> = {
  ok: 'var(--v2-bien)',
  warn: 'var(--v2-atento)',
  crit: 'var(--v2-mal)',
  sin: 'var(--v2-prog)',
}
const RELLENO_MINUTO = (t: TonoMinuto) => `linear-gradient(to top, color-mix(in srgb, ${COLOR_MINUTO[t]} 35%, transparent), ${COLOR_MINUTO[t]})`

/** Ancho de barra con el que el número del minuto se lee bien (el mismo objetivo del clásico). */
const PX_BARRA_V2 = 19
/** Desde este ancho la cifra entra adentro de la barra. */
const PX_NUMERO_V2 = 15
/** Margen interno de cada franja: las columnas de minuto quedan alineadas entre franjas. */
const PAD_MINUTO = 12
const PASOS_MARCA = [5, 10, 15, 30, 60, 120]

/** Una cifra de la franja: el porcentaje y, si hay, una línea corta debajo. Ancho fijo (clase de Tailwind: 72 o 80 px bajo 640 px, 76 o 120 desde 640): las columnas cuadran con sus rótulos de arriba. */
function CifraFranja({ ancho, valor, pie, principal }: { ancho: string; valor: number | null; pie?: ReactNode; principal: boolean }) {
  return (
    <div className={`text-right ${ancho}`}>
      <span className={`${principal ? 'text-[28px] lg:text-[34px]' : 'text-[22px]'} font-semibold leading-none tabular-nums tracking-tight`}>
        {valor != null ? Math.round(valor) : '—'}
      </span>
      {valor != null && <span className="text-[13px] text-muted-foreground"> %</span>}
      {pie && <div className="text-[12px] leading-snug text-muted-foreground">{pie}</div>}
    </div>
  )
}

/**
 * Una franja por máquina y arriba la línea (la suma), una barra por minuto del turno.
 * Cada franja abre con sus dos cifras: carros con pieza (lo que contó sobre lo que daba andando, con la vara de cada minuto) y
 * minutos a ritmo (sobre todo el turno: la detención resta). Bajo el nombre va su vara, y con `perillaEditor` (solo admin) el editor.
 *
 * El zoom es el del clásico (`useZoomGesto`): en el celular abre en los últimos minutos con la
 * cifra adentro de cada barra y siguiendo el presente; se pellizca para acercar o alejar, se
 * arrastra para recorrer y «ver todo el turno» vuelve al turno entero. Con ancho de sobra (PC)
 * abre con el turno completo. Pasar el mouse o tocar marca el mismo minuto en todas las franjas.
 * Las cabeceras quedan pegadas al borde visible mientras el contenido se desplaza.
 */
export function MinutoTurnoV2({ d, cerrado, marca, onQuitarMarca, perillas, carros, perillaEditor, umbralEditor, paradas, unidad }: {
  d: MinutoTurno; cerrado: boolean; marca?: EventoMarcado | null; onQuitarMarca?: () => void; perillas?: PerillasDeLinea | null
  /** «carros» o «silletas», la unidad que la página resuelve para la máquina (`unidadDeMaquinas`). Sin ella, «carros». */
  unidad?: 'carros' | 'silletas' | null
  /** Carros con pieza del turno completo (`vaciosTurnoDe` sobre la serie entera). La franja no los recalcula: la Baader elegida no cambia la regla. */
  carros?: VaciosTurno | null
  /** Quién puede anotar la perilla (solo admin): la línea y quien firma. Sin ella, la franja no ofrece el editor. */
  perillaEditor?: PerillaEditorDatos | null
  /** Quién puede cambiar el modo del umbral (solo admin, como `perillaEditor`). Sin ella, la cabecera no ofrece «Cambiar». */
  umbralEditor?: UmbralEditorDatos | null
  /** Las detenciones del turno (los 4 campos de `paradasDetalle`): de ahí salen el desglose y sus causas. Sin ellas, todo anda. */
  paradas?: ParadasMaquina | null
}) {
  const [i, setI] = useState<number | null>(null)
  const esAdmin = useIsAdmin()
  const [editando, setEditando] = useState<string | null>(null)
  const [editandoUmbral, setEditandoUmbral] = useState(false)
  /* El globo abierto de la franja («clave» + qué ⓘ: `c1:` carros, `c2:` minutos a ritmo) y la fila con el desglose abierto. La línea
     se llama «linea» en ambos. */
  const [globo, setGlobo] = useState<string | null>(null)
  const [desgloseAbierto, setDesgloseAbierto] = useState<string | null>(null)
  const [infoAbierta, setInfoAbierta] = useState(false)
  const t0 = Date.parse(d.desde)
  /* Sin máquinas, Math.min() da Infinity y el Array.from de abajo revienta. */
  let n = d.maquinas.length ? Math.min(...d.maquinas.map((m) => m.cycles.length)) : 0
  const suma = Array.from({ length: n }, (_, k) => d.maquinas.reduce((a, m) => a + (m.cycles[k] ?? 0), 0))
  /* Cerrado, los minutos en cero DESPUÉS de la última pieza no son una línea parada: el turno ya terminó. */
  if (cerrado) while (n > 2 && suma[n - 1] === 0) n--

  const medidorRef = useRef<HTMLDivElement>(null)
  const [anchoPx, setAnchoPx] = useState(0)
  useEffect(() => {
    const el = medidorRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setAnchoPx(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  /* Ventana de partida: en PC, si el turno entero entra a ~2,5 px por minuto, se muestra completo;
     en el celular (y si no entra), los minutos que caben con cifra legible, pegados al presente. */
  const util = Math.max(0, anchoPx - 2 * PAD_MINUTO)
  const ventanaDef = util <= 0 ? null : anchoPx >= 600 && util >= n * 2.5 ? n : Math.max(12, Math.min(60, Math.floor(util / PX_BARRA_V2)))
  const [tocado, setTocado] = useState(false)
  const [ventana, setVentana] = useState<Ventana | null>(null)
  useEffect(() => {
    if (tocado || ventanaDef == null) return
    setVentana(n > ventanaDef ? { desdeMin: n - ventanaDef, hastaMin: n } : null)
  }, [n, tocado, ventanaDef])
  const zg = useZoomGesto({
    dominioMin: Math.max(1, n),
    ventana,
    /* El scroll programado también publica: es gesto de la persona solo si la vista dejó la cola. */
    onVentana: (v) => {
      const esCola = v != null && v.hastaMin >= n - 2
        && ventanaDef != null && Math.abs((v.hastaMin - v.desdeMin) - ventanaDef) <= 2
      if (!esCola) setTocado(true)
      setVentana(v)
    },
  })
  /* Mientras nadie tomó el control, el scroll queda clavado al presente. */
  const scrollRef = zg.props.ref
  useEffect(() => {
    if (tocado) return
    const el = scrollRef.current
    if (el) el.scrollLeft = el.scrollWidth
  })
  /* Con zoom, la vista que mira la cola también avanza con los minutos nuevos; la que se fue a la historia no se toca. */
  const nPrevRef = useRef(n)
  useEffect(() => {
    const prev = nPrevRef.current
    nPrevRef.current = n
    if (n <= prev || !tocado || ventana == null || ventana.hastaMin < prev - 2) return
    const delta = n - prev
    setVentana({ desdeMin: ventana.desdeMin + delta, hastaMin: ventana.hastaMin + delta })
  }, [n, tocado, ventana])

  /* La parada marcada en minutos del gráfico. Al llegar una marca nueva, la vista se acerca a ella con
     un respiro proporcional (mín. 3 min) para que se vea qué venía antes y después. */
  const marcaMin = marca && Number.isFinite(t0)
    ? { desde: (marca.desdeMs - t0) / 60_000, hasta: (marca.hastaMs - t0) / 60_000 }
    : null
  const marcaClave = marca ? `${marca.desdeMs}-${marca.hastaMs}` : null
  useEffect(() => {
    if (!marcaMin || n < 2) return
    const aire = Math.max(3, (marcaMin.hasta - marcaMin.desde) * 0.8)
    setTocado(true)
    setVentana({
      desdeMin: Math.max(0, marcaMin.desde - aire),
      hastaMin: Math.min(n, Math.max(marcaMin.hasta + aire, marcaMin.desde + aire + 6)),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo cuando cambia la parada elegida
  }, [marcaClave])

  const varias = d.maquinas.length > 1
  /* La vara de cada minuto: la perilla vigente o, si no hay, el esperado de Shoplogix (sin perillas, el mismo esperado de siempre).
     El escalar de la fila («esperado N pz/min», la referencia) va con el último minuto. */
  const kUlt = Math.max(0, n - 1)
  const varasDeLinea = (k: number) => d.maquinas.map((m) => varaDeMinuto(m, t0, k, perillas))
  /* La línea va a ritmo con la perilla solo si TODAS sus Baaders la tienen en ese minuto; si una va con el esperado
     de Shoplogix, la línea va al 75 % de la suma (igual que el mockup aprobado: 37 con 17 + 16 + 16 y una sin perilla). Con perilla, la
     línea lleva el modo y `partes`: su umbral calibrado es la suma de los de sus Baaders (17 + 16 + 16 = 49 → 46). */
  const varaLineaK: VaraDeMinuto[] = Array.from({ length: n }, (_, k) => {
    const vs = varasDeLinea(k)
    if (!vs.every((v) => v.cpm != null)) return { cpm: null, fuente: 'shoplogix' }
    const cpm = vs.reduce<number>((a, v) => a + (v.cpm ?? 0), 0)
    if (!vs.every((v) => v.fuente === 'perilla')) return { cpm, fuente: 'shoplogix' }
    return { cpm, fuente: 'perilla', modo: perillas?.modo ?? MODO_UMBRAL_POR_OMISION, partes: d.maquinas.length }
  })
  const filas = [
    ...(varias
      ? [{
          nombre: 'Línea',
          nota: `las ${d.maquinas.length} suman`,
          esperado: d.maquinas.every((m) => m.esperado != null) ? varasDeLinea(kUlt).reduce<number>((a, v) => a + (v.cpm ?? 0), 0) : null,
          esperadoK: varaLineaK.map((v) => v.cpm),
          varaK: varaLineaK,
          cycles: suma,
          principal: true,
          id: null as string | null,
          meta: null as number | null,
          vigente: null as PerillaPublica | null,
        }]
      : []),
    ...d.maquinas.map((m) => {
      const varaK = Array.from({ length: n }, (_, k) => varaDeMinuto(m, t0, k, perillas))
      return {
        nombre: m.nombre, nota: null as string | null, esperado: varaDeMinuto(m, t0, kUlt, perillas).cpm,
        esperadoK: varaK.map((v) => v.cpm), varaK,
        cycles: m.cycles, principal: !varias, id: m.id as string | null,
        /* La meta es el esperado de Shoplogix tal cual (sin perilla); la vara de la fila ya es la perilla cuando la hay. */
        meta: m.esperado, vigente: perillaVigenteEn(perillas, m.id, t0 + kUlt * 60_000),
      }
    }),
  ]
  const aRitmo = (f: (typeof filas)[number]) => pctARitmoFila(f.cycles, f.varaK, n, f.esperado)
  /* El desglose de cada fila (A2-2a): los mismos `n`, `cycles` y vara del último minuto que el frente (`pctARitmoFila`); la suma de
     sus filas a ritmo es la cifra del frente. Las detenciones salen de las paradas de cada Baader; la línea, de sus tres. La línea va
     con sus zonas y sin filas propias (`porZona` no: sus zonas necesitan la suma de sus filas para partir la barra). */
  const paradasPorId = useMemo(() => paradasDetalle(paradas ?? { stopEvents: null, stopReasons: null, stopMachines: null, enCurso: [] }), [paradas])
  const detPorId = new Map(d.maquinas.map((m) => [m.id, detencionesPorMinuto(paradasPorId.get(m.id), t0, n)] as const))
  const detLinea = detencionLinea(d.maquinas.map((m) => paradasPorId.get(m.id)), t0, n)
  /* El tiempo de producción de cada Baader sale de la misma cascada que la tarjeta («Dónde se fueron las piezas»): el «de Y» del
     desglose tiene que ser ese número y no otro. */
  const produccionPorId = useMemo(() => new Map(cascadaPorMeta({
    serie: { desde: d.desde, maquinas: d.maquinas.map((m) => ({ id: m.id, nombre: m.nombre, esperado: m.esperado, cycles: m.cycles })) },
    n,
    paradas: paradasPorId,
    perillas: perillas ?? null,
  }).baaders.map((b) => [b.id, b.minProduccion] as const)), [d, n, paradasPorId, perillas])
  /* Con una sola máquina no hay «Baader» que nombrar: la franja dice «la máquina» (la unidad es carros o silletas, la de la máquina). */
  const unidadTxt = unidad ?? 'carros'
  const maquinaTxt = varias ? 'Baader' : 'máquina'
  const desgloseDeFila = (f: (typeof filas)[number]): Desglose | null => {
    const vara = f.varaK[kUlt]
    const det = f.id == null ? detLinea : detPorId.get(f.id)
    if (!vara || !det || n === 0) return null
    return desgloseDe({ cycles: f.cycles, n, vara, con: det.con, razon: det.razon })
  }
  const parasDeFila = (f: (typeof filas)[number]) => (f.id == null
    ? d.maquinas.flatMap((m) => paradasPorId.get(m.id) ?? [])
    : paradasPorId.get(f.id) ?? [])
  /* Carros con pieza: el de cada Baader; la línea, la suma, solo si todas tienen vara (como su esperado). */
  const carrosDe = (id: string | null): number | null => {
    if (!carros) return null
    if (id == null) return d.maquinas.every((m) => m.esperado != null) ? carros.linea.pct : null
    return carros.maquinas.find((x) => x.id === id)?.pct ?? null
  }
  /* El editor de la perilla: solo admin y solo si la página lo ofrece (línea vigente, sesión con datos). */
  const puedeEditar = esAdmin && perillaEditor != null
  /* El modo del umbral (A2-2b): el publicado, o calibrado por omisión. Solo admin y con datos de línea, como el editor de perilla. */
  const modoVigente: ModoUmbral = perillas?.modo ?? MODO_UMBRAL_POR_OMISION
  const puedeEditarUmbral = esAdmin && umbralEditor != null
  /* El efecto por Baader de cada modo (la tarjeta U2): solo las Baaders, la línea no va en la tabla. */
  const efectoBaaders: EfectoBaader[] = puedeEditarUmbral
    ? filas.filter((f) => f.id != null).map((f) => {
      const e = efectoDeModos(f.cycles, f.varaK, n, f.esperado)
      return { nombre: f.nombre, perilla: f.vigente ? f.vigente.cpm : null, calibrado: e.calibrado, optimo: e.optimo }
    })
    : []
  const indice =(e: { clientX: number; currentTarget: HTMLDivElement }) => {
    const r = e.currentTarget.getBoundingClientRect()
    const ancho = r.width - 2 * PAD_MINUTO
    return Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - r.left - PAD_MINUTO) / Math.max(1, ancho)) * n)))
  }
  const pxBarra = util > 0 ? (util * zg.zoom) / Math.max(1, n) : 0
  const conNumeros = pxBarra >= PX_NUMERO_V2
  const separadas = pxBarra >= 6
  /* Marcas de reloj con el paso más chico que no se pisa (~48 px entre marcas). */
  const paso = PASOS_MARCA.find((p) => p * pxBarra >= 48) ?? 120
  const marcas: number[] = []
  for (let k = 1; k < n; k++) if (Math.round((t0 + k * 60_000) / 60_000) % paso === 0) marcas.push(k)
  const X = (k: number) => ((k + 0.5) / n) * 100
  const pegado = { left: PAD_MINUTO, width: util > 0 ? util : undefined }

  return (
    <div ref={medidorRef} className="mt-4">
      {/* Rótulos una sola vez, arriba: cada columna cuadra con su cifra en cada franja (mismo ancho y mismo margen derecho).
          Bajo 640 px cada rótulo se parte dentro de su columna (72 y 80 px; el mockup aprobado usa 72 en las dos); desde 640 px, como antes. */}
      <div className="flex items-end justify-end gap-3.5 pr-3 text-right text-[12px] leading-[15px] text-muted-foreground">
        {puedeEditarUmbral && (
          <span className="mr-auto text-left">
            Umbral {modoVigente === 'optimo' ? 'óptimo' : 'calibrado'} ·{' '}
            <button type="button" aria-expanded={editandoUmbral} onClick={() => setEditandoUmbral((v) => !v)} className="tap-44 font-semibold text-brand-ink">
              Cambiar
            </button>
          </span>
        )}
        <span className="w-[72px] sm:w-[76px]">{unidadTxt} <br className="sm:hidden" />con pieza</span>
        <span className="w-[80px] sm:w-[120px]">minutos <br className="sm:hidden" />a ritmo{modoVigente === 'optimo' ? ' óptimo' : ''}</span>
      </div>
      {editandoUmbral && puedeEditarUmbral && umbralEditor && (
        <div className="mb-3">
          <EditorUmbral datos={umbralEditor} modoVigente={modoVigente} perillas={perillas} efecto={efectoBaaders} onCerrar={() => setEditandoUmbral(false)} />
        </div>
      )}
      <div {...zg.props} className="v2-minuto-scroll relative overflow-x-auto" style={{ touchAction: 'pan-x pan-y', scrollbarWidth: 'none' }}>
        <div
          className="relative cursor-crosshair select-none"
          style={{ width: `${zg.zoom * 100}%` }}
          onPointerMove={(e) => { if (e.pointerType === 'mouse') setI(indice(e)) }}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setI(null) }}
          onClick={(e) => { e.stopPropagation(); const k = indice(e); setI((a) => (a === k ? null : k)) }}
        >
          {filas.map((f) => {
            const tope = Math.max(1, (f.esperado ?? 0) * 1.15, ...f.cycles.slice(0, n))
            const pct = aRitmo(f)
            /* La clave de la fila en los globos y el desglose: el id de la Baader, o «linea» (la fila de la suma, sin id). */
            const clave = f.id ?? 'linea'
            const desg = desgloseDeFila(f)
            const carrosF = carrosDe(f.id)
            const varaF = f.varaK[kUlt] ?? { cpm: null, fuente: 'shoplogix' as const }
            /* «con N o más por minuto»: el umbral entero de la vara vigente al final del turno (con perilla, la perilla completa). */
            const umbral = f.varaK[kUlt] ? umbralEntero(f.varaK[kUlt]) : null
            const yEsperado = f.esperado != null ? (f.esperado / tope) * 100 : null
            /* La parada marcada vive DENTRO de las barras de su máquina (y de la línea, que la suma):
               sus minutos quedan plenos sobre un fondo tenue y el resto se apaga. Las otras máquinas
               se apagan enteras: se ve de un vistazo cuál Baader fue. */
            const conMarca = marcaMin != null && marcaMin.hasta > 0 && marcaMin.desde < n
            const filaMarcada = conMarca && (f.principal || !marca?.maquinaId || f.id === marca.maquinaId)
            const k0 = conMarca ? Math.max(0, Math.floor(marcaMin!.desde)) : -1
            const k1 = conMarca ? Math.min(n - 1, Math.max(k0, Math.ceil(marcaMin!.hasta) - 1)) : -1
            return (
              /* Fondo y contenido en la misma celda de grilla: el fondo de la línea queda pegado
                 al borde visible (sticky) y no se va con el desplazamiento. */
              <div key={f.nombre} className="mb-3 grid">
                {f.principal && (
                  <div className="v2-subtarjeta pointer-events-none sticky left-0 col-start-1 row-start-1 rounded-card" style={{ width: anchoPx || undefined }} />
                )}
                <div className={`relative col-start-1 row-start-1 ${f.principal ? 'py-3 lg:py-4' : ''}`} style={{ paddingInline: PAD_MINUTO }}>
                  <div className="sticky z-10 mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3 sm:flex sm:justify-between" style={pegado}>
                    <div className="min-w-0">
                      <div className={f.principal ? 'text-[15px] font-semibold text-foreground' : 'text-[14px] font-medium text-foreground'}>
                        {f.nombre}
                        {f.nota && <span className="font-normal text-muted-foreground"> · {f.nota}</span>}
                      </div>
                      <div className="text-[13px] tabular-nums text-muted-foreground">
                        {i != null
                          ? <><b className="font-semibold text-foreground">{int(f.cycles[i] ?? 0)} pz</b>{f.esperadoK[i] != null ? ` de ${dec(f.esperadoK[i]!, 0)} esperadas` : ''} a las {relojDe(t0 + i * 60_000)}</>
                          : f.principal
                            ? (f.esperado != null ? `esperado ${dec(f.esperado, 0)} pz/min` : 'pz por minuto')
                            : <>{f.vigente
                                ? <>perilla {int(f.vigente.cpm)} · <span className="whitespace-nowrap">anotada {diaMesPerilla(f.vigente.desde)}</span>{f.vigente.motivo ? <> · {f.vigente.motivo}</> : null}</>
                                : <span style={{ color: 'var(--v2-atento-texto)' }}>sin perilla anotada</span>}
                              {f.meta != null ? ` · meta Shoplogix ${dec(f.meta, 0)}` : ''}</>}
                      </div>
                      {puedeEditar && !f.principal && f.id != null && (
                        <button
                          type="button"
                          aria-expanded={editando === f.id}
                          onClick={() => setEditando(editando === f.id ? null : f.id)}
                          className="tap-44 mt-0.5 block text-left text-[13px] font-semibold text-brand-ink"
                        >
                          {f.vigente ? 'Cambiar perilla' : 'Anotar perilla'}
                        </button>
                      )}
                    </div>
                    <div className="flex shrink-0 gap-3.5">
                      <CifraFranja
                        ancho="w-[72px] sm:w-[76px]"
                        valor={carrosF}
                        principal={f.principal}
                        pie={f.id != null
                          ? <>similar a <br className="sm:hidden" />la {maquinaTxt}{carrosF != null && <BotonInfo etiqueta={`Cómo se calculan los ${unidadTxt} con pieza`} abierto={globo === `c1:${clave}`} alCambiar={(v) => setGlobo(v ? `c1:${clave}` : null)} />}</>
                          : undefined}
                      />
                      <CifraFranja
                        ancho="w-[80px] sm:w-[120px]"
                        valor={pct}
                        principal={f.principal}
                        pie={umbral != null
                          ? <>con {umbral} o más <br className="sm:hidden" />por minuto{desg != null && <BotonInfo etiqueta="Cómo se cuentan los minutos a ritmo" abierto={globo === `c2:${clave}`} alCambiar={(v) => setGlobo(v ? `c2:${clave}` : null)} />}</>
                          : null}
                      />
                    </div>
                  </div>
                  {editando === f.id && puedeEditar && perillaEditor && f.id != null && (
                    <div className="sticky z-10" style={pegado}>
                      <EditorPerilla
                        machineId={f.id}
                        nombre={f.nombre}
                        datos={perillaEditor}
                        vigente={f.vigente}
                        meta={f.meta}
                        perillas={perillas}
                        onCerrar={() => setEditando(null)}
                      />
                    </div>
                  )}
                  {globo === `c2:${clave}` && desg != null && (
                    <div className="sticky z-10" style={pegado}>
                      <GloboRitmo
                        linea={f.id == null}
                        nombre={f.nombre}
                        n={desg.zonas[0]?.n ?? 0}
                        total={n}
                        umbral={desg.umbral}
                        vara={varaF}
                        detenida={desg.zonas[3]?.n ?? 0}
                        bajo={n - (desg.zonas[0]?.n ?? 0) - (desg.zonas[3]?.n ?? 0)}
                        carros={carrosF}
                        unidad={unidadTxt}
                        unica={!varias}
                        onVerDesglose={() => { setGlobo(null); setDesgloseAbierto(clave) }}
                      />
                    </div>
                  )}
                  {globo === `c1:${clave}` && f.id != null && carrosF != null && (
                    <div className="sticky z-10" style={pegado}>
                      <GloboCarros
                        nombre={f.nombre}
                        carros={carrosF}
                        conPerilla={varaF.fuente === 'perilla'}
                        perilla={varaF.cpm}
                        meta={f.meta}
                        unidad={unidadTxt}
                        unica={!varias}
                      />
                    </div>
                  )}
                  {desgloseAbierto === clave && desg != null && (
                    <div className="sticky z-10" style={pegado}>
                      <DesglosePiezas
                        nombre={f.id == null ? 'línea' : f.nombre}
                        linea={f.id == null}
                        n={n}
                        desglose={desg}
                        vara={varaF}
                        paradas={parasDeFila(f)}
                        produccionMin={f.id == null ? null : (produccionPorId.get(f.id) ?? null)}
                        cambio={varaCambio(f.varaK)}
                        onCerrar={() => setDesgloseAbierto(null)}
                      />
                    </div>
                  )}
                  <div className={`relative flex items-end ${f.principal ? 'h-28 lg:h-36' : 'h-10 lg:h-12'}`} style={{ gap: separadas ? 2 : 0 }}>
                    {filaMarcada && (
                      <span
                        className="v2-marca-parada pointer-events-none absolute inset-y-0 rounded-t-[6px]"
                        style={{ left: `${(k0 / n) * 100}%`, width: `${((k1 - k0 + 1) / n) * 100}%` }}
                      />
                    )}
                    {yEsperado != null && (
                      <span className="pointer-events-none absolute inset-x-0 border-t border-dashed" style={{ bottom: `${yEsperado}%`, borderColor: 'var(--v2-tenue)' }} />
                    )}
                    {f.cycles.slice(0, n).map((v, k) => {
                      const t = tonoDeMinuto(v, f.varaK[k] ?? { cpm: null, fuente: 'shoplogix' })
                      return (
                        <span
                          key={k}
                          className="relative min-w-0 flex-1 transition-opacity duration-150"
                          style={{
                            height: `${Math.max(v > 0 ? 6 : 2, (v / tope) * 100)}%`,
                            background: RELLENO_MINUTO(t),
                            borderRadius: separadas ? '3px 3px 0 0' : 0,
                            opacity: i != null ? (i === k ? 1 : 0.35)
                              : conMarca ? (filaMarcada && k >= k0 && k <= k1 ? 1 : filaMarcada ? 0.4 : 0.22)
                              : 1,
                          }}
                        >
                          {conNumeros && v > 0 && (
                            <b className={`pointer-events-none absolute inset-x-0 bottom-0.5 text-center font-semibold tabular-nums text-foreground/90 ${f.principal ? 'text-[12px]' : 'text-[11px]'}`}>
                              {v}
                            </b>
                          )}
                        </span>
                      )
                    })}
                    {i != null && (
                      <span className="pointer-events-none absolute -inset-y-1 w-px" style={{ left: `${X(i)}%`, background: 'var(--v2-secundaria)' }} />
                    )}
                  </div>
                </div>
              </div>
            )
          })}
          <div className="relative h-5 text-[12px] tabular-nums text-muted-foreground" style={{ marginInline: PAD_MINUTO }}>
            {marcas.map((k) => (
              <span key={k} className="absolute -translate-x-1/2" style={{ left: `${X(k)}%` }}>
                {relojDe(t0 + k * 60_000)}
              </span>
            ))}
          </div>
        </div>
      </div>
      {marca && (
        <div className="v2-subtarjeta mt-3 flex items-center justify-between gap-3 rounded-card px-3 py-2 text-[13px]">
          <span className="min-w-0">
            <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: 'var(--v2-mal)' }} />
            <b className="font-semibold text-foreground">{marca.causa ?? 'Detención'}</b>
            <span className="tabular-nums text-muted-foreground">
              {' '}· {relojDe(marca.desdeMs)}–{relojDe(marca.hastaMs)} · {dec((marca.hastaMs - marca.desdeMs) / 60_000, 1)} min
            </span>
          </span>
          {onQuitarMarca && (
            <button type="button" onClick={onQuitarMarca} className="tap-44 shrink-0 rounded-full px-3 py-1 font-medium text-foreground" style={{ background: 'rgb(142 142 147 / 0.14)' }}>
              Quitar
            </button>
          )}
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
        {(['ok', 'warn', 'crit'] as const).map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_MINUTO[t] }} />
            {t === 'ok' ? 'a ritmo' : t === 'warn' ? 'bajo' : 'muy bajo'}
          </span>
        ))}
        <button
          type="button"
          aria-label="Enteros de cada máquina"
          aria-expanded={infoAbierta}
          onClick={() => setInfoAbierta((v) => !v)}
          className="tap-44 inline-flex h-[22px] w-[22px] items-center justify-center rounded-full text-muted-foreground"
          style={{ border: '1px solid currentColor' }}
        >
          <Info className={ic} aria-hidden />
        </button>
        <span className="ml-auto">{cerrado ? 'turno cerrado' : `hasta las ${relojDe(t0 + (n - 1) * 60_000)}`}</span>
      </div>
      {infoAbierta && (
        <ul className="v2-subtarjeta mt-2 space-y-1 rounded-card px-3 py-2 text-[13px] leading-snug text-muted-foreground">
          {d.maquinas.map((m) => {
            const b = bandasEnteras(varaDeMinuto(m, t0, kUlt, perillas))
            const texto = b == null
              ? 'sin vara para juzgar sus minutos'
              : b.bajo < b.aRitmo
                ? `a ritmo con ${b.aRitmo} o más; bajo de ${b.bajo} a ${b.aRitmo - 1}; muy bajo con ${b.bajo - 1} o menos`
                : `a ritmo con ${b.aRitmo} o más; muy bajo con ${b.aRitmo - 1} o menos`
            return <li key={m.id}>{etiquetaMaquina(m.nombre)}: {texto}</li>
          })}
        </ul>
      )}
      <div className="mt-2 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
        <span>{zg.acercado ? 'arrastra para recorrer el turno' : 'pellizca o usa ctrl + rueda para acercar'}</span>
        {zg.acercado && (
          <button
            type="button"
            onClick={() => { setTocado(true); zg.verTodo() }}
            className="tap-44 shrink-0 rounded-full px-3 py-1.5 font-medium text-foreground"
            style={{ background: 'rgb(142 142 147 / 0.14)' }}
          >
            Ver todo el turno
          </button>
        )}
        {!zg.acercado && ventanaDef != null && ventanaDef < n && (
          <button
            type="button"
            onClick={() => setTocado(false)}
            className="tap-44 shrink-0 rounded-full px-3 py-1.5 font-medium text-foreground"
            style={{ background: 'rgb(142 142 147 / 0.14)' }}
          >
            Últimos minutos
          </button>
        )}
      </div>
    </div>
  )
}

/** «17,0 pz/min · prom. 13,2»: el ahora del contador y el promedio del turno, la misma vara del clásico. */
function velMaquina(m: { ahora: number | null; promedio: number | null }): string {
  if (m.ahora != null) return `${dec(m.ahora)} pz/min${m.promedio != null ? ` · prom. ${dec(m.promedio)}` : ''}`
  return m.promedio != null ? `${dec(m.promedio)} pz/min promedio` : '—'
}

// ── Gráficos ─────────────────────────────────────────────────────────────────

/** Curva suave (Catmull-Rom → Bézier): la línea del reel, no un serrucho. */
function suave(ps: Array<[number, number]>): string {
  if (ps.length < 2) return ''
  let d = `M${ps[0]![0].toFixed(2)},${ps[0]![1].toFixed(2)}` // decimal-tecnico: coordenadas SVG
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[Math.max(0, i - 1)]!, p1 = ps[i]!, p2 = ps[i + 1]!, p3 = ps[Math.min(ps.length - 1, i + 2)]!
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]!.toFixed(2)},${c1[1]!.toFixed(2)} ${c2[0]!.toFixed(2)},${c2[1]!.toFixed(2)} ${p2[0].toFixed(2)},${p2[1].toFixed(2)}` // decimal-tecnico: coordenadas SVG
  }
  return d
}

/** Una curva acumulada cada `paso` minutos: menos puntos, curva limpia. */
function ralear(ps: PacePoint[], paso = 15): PacePoint[] {
  if (ps.length <= 2) return ps
  const out: PacePoint[] = [ps[0]!]
  let sig = ps[0]!.minutes + paso
  for (const p of ps) if (p.minutes >= sig) { out.push(p); sig = p.minutes + paso }
  const ult = ps[ps.length - 1]!
  if (out[out.length - 1] !== ult) out.push(ult)
  return out
}

/** Piezas de una curva acumulada en el minuto `m` (interpolado); null fuera de rango. */
function valorEn(ps: PacePoint[] | null | undefined, m: number): number | null {
  if (!ps?.length) return null
  if (m < ps[0]!.minutes) return 0
  if (m > ps[ps.length - 1]!.minutes) return null
  for (let i = 0; i < ps.length - 1; i++) {
    const a = ps[i]!, b = ps[i + 1]!
    if (m >= a.minutes && m <= b.minutes) return b.minutes === a.minutes ? b.pieces : a.pieces + ((m - a.minutes) / (b.minutes - a.minutes)) * (b.pieces - a.pieces)
  }
  return ps[ps.length - 1]!.pieces
}

type CurvaDatos = { hoy: PacePoint[]; previo: { label: string; curve: PacePoint[] } | null; objetivo: PacePoint[] | null; maxMin: number }

/**
 * La curva se dibuja en un sistema 0-100 × 0-100 estirado al alto de la
 * pantalla (`preserveAspectRatio="none"` + trazo que no escala): en celular
 * 190 px, en PC 300 px. Antes el alto salía del ancho y en PC la curva medía
 * 400 px mientras en el celular quedaba en 110. Los puntos van en HTML para
 * que no se estiren en óvalo.
 */
function Curva({ curva, inicioMs, alto, conDiferencia, proyeccion, enVivo }: {
  curva: CurvaDatos
  inicioMs: number | null
  /** Alto fijo en px (la capa ampliada); sin él, 190 en celular y 300 en PC. */
  alto?: number
  /** El globo suma «± N pz vs meta»: la diferencia contra el ritmo de la meta a esa hora. */
  conDiferencia?: boolean
  /** Hasta dónde llega el turno al cierre a este ritmo (la cifra de «Al cierre»), punteada. */
  proyeccion?: { min: number; piezas: number } | null
  /** Turno en curso: la meta del minuto actual es «a esta hora»; la de un minuto pasado (o de un turno cerrado), «a esa hora». */
  enVivo?: boolean
}) {
  const [m, setM] = useState<number | null>(null)
  const techo = Math.max(1, ...curva.hoy.map((p) => p.pieces), ...(curva.previo?.curve.map((p) => p.pieces) ?? []), ...(curva.objetivo?.map((p) => p.pieces) ?? []), proyeccion?.piezas ?? 0)
  const max = techo * 1.06
  const X = (min: number) => (min / Math.max(1, curva.maxMin)) * 100
  const Y = (v: number) => 100 - (v / max) * 100
  const pts = (ps: PacePoint[]) => ralear(ps).map((p) => [X(p.minutes), Y(p.pieces)] as [number, number])
  const hoy = pts(curva.hoy)
  const ult = curva.hoy[curva.hoy.length - 1]
  const marcas = Array.from({ length: Math.floor(curva.maxMin / 120) + 1 }, (_, i) => i * 120)
  const mover = (e: ReactPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setM(Math.max(0, Math.min(curva.maxMin, ((e.clientX - r.left) / r.width) * curva.maxMin)))
  }
  const vHoy = m != null ? valorEn(curva.hoy, m) : null
  const vPrev = m != null && curva.previo ? valorEn(curva.previo.curve, m) : null
  const vObj = m != null ? valorEn(curva.objetivo, m) : null
  const punto = (v: number | null, color: string, r = 4) => v != null && m != null && (
    <span className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-[rgb(var(--card))]" style={{ left: `${X(m)}%`, top: `${Y(v)}%`, width: r * 2, height: r * 2, background: color }} />
  )

  return (
    <div className="mt-4">
      <div
        className={`relative touch-pan-y select-none ${alto ? '' : 'h-[190px] lg:h-[300px]'}`}
        style={alto ? { height: alto } : undefined}
        onPointerMove={mover}
        onPointerDown={(e) => { e.stopPropagation(); mover(e) }}
        onClick={(e) => e.stopPropagation()}
        onPointerLeave={(e) => { if (e.pointerType === 'mouse') setM(null) }}
        role="img"
        aria-label="Piezas hechas del turno comparadas con el turno anterior"
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible">
          <defs>
            <linearGradient id="v2-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--v2-acento)" stopOpacity="0.3" />
              <stop offset="100%" stopColor="var(--v2-acento)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <line key={f} x1={0} x2={100} y1={Y(techo * f)} y2={Y(techo * f)} stroke="var(--v2-reja)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
          ))}
          {curva.objetivo && <path d={suave(pts(curva.objetivo))} fill="none" stroke="var(--v2-tenue)" strokeWidth={1.5} strokeDasharray="4 6" vectorEffect="non-scaling-stroke" />}
          {curva.previo && <path d={suave(pts(curva.previo.curve))} fill="none" stroke="var(--v2-secundaria)" strokeWidth={2.5} strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          {proyeccion && ult && (
            <path d={`M${X(ult.minutes).toFixed(2)},${Y(ult.pieces).toFixed(2)} L${X(proyeccion.min).toFixed(2)},${Y(proyeccion.piezas).toFixed(2)}`} fill="none" stroke="var(--v2-acento)" strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" opacity={0.8} vectorEffect="non-scaling-stroke" /> /* decimal-tecnico: coordenadas SVG */
          )}
          {hoy.length > 1 && (
            <>
              <path d={`${suave(hoy)} L${hoy[hoy.length - 1]![0].toFixed(2)},100 L0,100 Z`} fill="url(#v2-area)" /> {/* decimal-tecnico: coordenadas SVG */}
              <path d={suave(hoy)} fill="none" stroke="var(--v2-acento)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {ult && m == null && (
          <>
            <span className="pointer-events-none absolute h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-20" style={{ left: `${X(ult.minutes)}%`, top: `${Y(ult.pieces)}%`, background: 'var(--v2-acento)' }} />
            <span className="pointer-events-none absolute h-[9px] w-[9px] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${X(ult.minutes)}%`, top: `${Y(ult.pieces)}%`, background: 'var(--v2-acento)' }} />
          </>
        )}
        {m != null && (
          <>
            <span className="pointer-events-none absolute inset-y-0 w-px" style={{ left: `${X(m)}%`, background: 'var(--v2-tenue)' }} />
            {punto(vObj, 'var(--v2-tenue)', 3)}
            {punto(vPrev, 'var(--v2-secundaria)')}
            {punto(vHoy, 'var(--v2-acento)', 5)}
            <Globo x={X(m)}>
              <div className="font-medium tabular-nums text-foreground">
                {inicioMs != null ? relojDe(inicioMs + m * 60_000) : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`}
              </div>
              {vHoy != null && <div className="tabular-nums"><span style={{ color: 'var(--v2-acento)' }}>●</span> Hoy {int(vHoy)} pz</div>}
              {vPrev != null && <div className="tabular-nums text-muted-foreground">● {curva.previo!.label} {int(vPrev)} pz{vHoy != null ? ` (${adelanteAtras(vHoy - vPrev)})` : ''}</div>}
              {vObj != null && <div className="tabular-nums text-muted-foreground">┄ Meta a {enVivo && ult != null && m != null && Math.floor(m) === Math.floor(ult.minutes) ? 'esta' : 'esa'} hora {int(vObj)} pz</div>}
              {conDiferencia && vHoy != null && vObj != null && (
                <div className="font-medium tabular-nums" style={{ color: vHoy - vObj < 0 ? 'var(--v2-mal-texto)' : 'var(--v2-bien)' }}>{adelanteAtras(vHoy - vObj)}</div>
              )}
            </Globo>
          </>
        )}
      </div>
      <div className="relative mt-1.5 h-4 text-[11px] tabular-nums text-muted-foreground">
        {marcas.map((mm) => (
          <span key={mm} className={`absolute ${mm === 0 ? '' : '-translate-x-1/2'}`} style={{ left: `${X(mm)}%` }}>
            {inicioMs != null ? relojDe(inicioMs + mm * 60_000) : `${mm / 60} h`}
          </span>
        ))}
      </div>
      <Leyenda items={[
        { color: 'var(--v2-acento)', label: 'Hoy', trazo: 'linea' },
        ...(curva.previo ? [{ color: 'var(--v2-secundaria)', label: curva.previo.label, trazo: 'linea' as const }] : []),
        ...(curva.objetivo ? [{ color: 'var(--v2-tenue)', label: 'Ritmo de la meta', trazo: 'punteada' as const }] : []),
        ...(proyeccion ? [{ color: 'var(--v2-acento)', label: 'Al cierre, a este ritmo', trazo: 'punteada' as const }] : []),
      ]} />
    </div>
  )
}

type Riel = Array<{ label: string; mttr: number | null; hoy?: boolean }>

/** Mini barras del MTTR turno a turno: la racha de Mantención en una mirada. */
function RielMttr({ riel }: { riel: Riel }) {
  const { activo, en, salir } = useActivo()
  const max = Math.max(1, ...riel.map((r) => r.mttr ?? 0))
  const a = activo != null ? riel[activo] : null
  return (
    <div className="relative mt-5" {...salir}>
      {a && activo != null && (
        <Globo x={((activo + 0.5) / riel.length) * 100}>
          <div className="font-medium text-foreground">{a.hoy ? 'Hoy' : a.label}</div>
          <div className="tabular-nums text-muted-foreground">{a.mttr != null ? `${dec(a.mttr)} min por falla` : 'Sin fallas técnicas'}</div>
        </Globo>
      )}
      <div className="flex h-16 items-end gap-1.5 lg:h-20" aria-label="Minutos por falla en los últimos turnos">
        {riel.map((r, i) => (
          <div key={`${r.label}-${i}`} className="flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end" {...en(i)}>
            <div
              className="w-full rounded-ctl transition-opacity"
              style={{
                height: r.mttr != null ? `${Math.max(10, (r.mttr / max) * 100)}%` : '5%',
                background: r.hoy ? 'var(--v2-mant)' : 'var(--v2-secundaria)',
                opacity: activo != null && activo !== i ? 0.45 : r.mttr != null ? 1 : 0.4,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {/* El rótulo es «27/10 T2»: en dos renglones («27/10» / «T2»), nunca cortado con «…» (a 375 px ningún rótulo cabía en uno). */}
        {riel.map((r, i) => {
          const [dia, turno] = r.hoy ? ['Hoy', ''] : r.label.split(' ')
          return (
            <span key={`${r.label}-l${i}`} className={`min-w-0 flex-1 text-center text-[11px] leading-[13px] ${r.hoy ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
              {dia}
              {turno ? <><br />{turno}</> : null}
            </span>
          )
        })}
      </div>
    </div>
  )
}

function BarrasHora({ filas, metaPorHora, cerrado = false }: { filas: HourlyRow[]; metaPorHora: number | null; cerrado?: boolean }) {
  const { activo, en, salir } = useActivo()
  const max = Math.max(1, metaPorHora ?? 0, ...filas.map((h) => h.piecesPerHour)) * 1.08
  const mejor = filas.filter((h) => !h.partial).reduce<HourlyRow | null>((a, h) => (!a || h.pieces > a.pieces ? h : a), null)
  const a = activo != null ? filas[activo] : null
  return (
    <div className="relative mt-6" {...salir}>
      {a && activo != null && (
        <Globo x={((activo + 0.5) / filas.length) * 100}>
          <div className="font-medium tabular-nums text-foreground">{hhmm(a.from)}–{hhmm(a.to)}{a.partial && !cerrado ? ' · en curso' : ''}</div>
          <div className="tabular-nums text-muted-foreground">{int(a.pieces)} pz · {int(a.piecesPerHour)} pz/h</div>
          {metaPorHora != null && <div className="tabular-nums text-muted-foreground">{firmado(a.piecesPerHour - metaPorHora)} pz/h vs meta</div>}
        </Globo>
      )}
      <div className="relative flex h-44 items-end gap-1.5 lg:h-64 lg:gap-3">
        {metaPorHora != null && (
          <div className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed" style={{ bottom: `${(metaPorHora / max) * 100}%`, borderColor: 'var(--v2-tenue)' }}>
            <span className="absolute -top-5 right-0 text-[11px] tabular-nums text-muted-foreground">meta {int(metaPorHora)} pz/h</span>
          </div>
        )}
        {filas.map((h, i) => (
          <div key={h.hourStart} className="flex h-full min-w-0 flex-1 cursor-pointer flex-col items-center justify-end gap-1" {...en(i)}>
            <span className="hidden text-[11px] tabular-nums text-muted-foreground sm:block">{int(h.pieces)}</span>
            <div
              className="w-full rounded-ctl transition-opacity"
              style={{
                height: `${Math.max(2, (h.piecesPerHour / max) * 100)}%`,
                background: h === mejor ? 'var(--v2-acento)' : 'var(--v2-secundaria)',
                opacity: activo != null && activo !== i ? 0.4 : h.partial ? 0.45 : 1,
              }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-1.5 lg:gap-3">
        {filas.map((h, i) => (
          <span key={h.hourStart} className={`min-w-0 flex-1 truncate text-center text-[11px] tabular-nums text-muted-foreground ${filas.length > 8 && i % 2 ? 'invisible sm:visible' : ''}`}>{hhmm(h.from)}</span>
        ))}
      </div>
      <Leyenda items={[
        { color: 'var(--v2-acento)', label: 'Mejor hora' },
        { color: 'var(--v2-secundaria)', label: 'Resto' },
        ...(metaPorHora != null ? [{ color: 'var(--v2-tenue)', label: 'Ritmo de la meta', trazo: 'punteada' as const }] : []),
      ]} />
    </div>
  )
}

/**
 * El turno hora a hora: barras de la línea contra la meta por hora (las del Análisis) y, debajo, la tabla con las
 * piezas de la línea y de CADA Baader en esas mismas horas, marcando la mejor y la peor hora completa.
 * Línea y Baader salen de la misma serie de 5 min del turno, así que en cada hora las Baader suman la línea.
 */
function HoraAHora({ filas: filasBase, metaPorHora, porMaquina: porMaquinaBase, total: totalBase, cerrado = false }: { filas: HourlyRow[]; metaPorHora: number | null; porMaquina: Array<{ nombre: string; piezas: number[] }>; total: number; cerrado?: boolean }) {
  /* La hora en curso sigue al reloj de la cola (el mismo instante que la cifra grande): `horasEnCuadro` decide la hora por el instante
     del cuadro y arma la fila en curso con lo que falta para las hechas, para la línea y para cada Baader; las horas cerradas no se
     mueven. Cerrado, o sin reloj de vista, la tabla de siempre. */
  const vivas = useCifrasVivas()
  const enVivo = !cerrado && vivas != null && vivas.tMs != null
  const total = vivas && !cerrado ? Math.round(vivas.hechas) : totalBase
  const { filas, porMaquina } = enVivo && vivas
    ? horasEnCuadro({ filas: filasBase, porMaquina: porMaquinaBase, hechas: vivas.hechas, hechasPorMaquina: vivas.porMaquina, tMs: vivas.tMs })
    : { filas: filasBase, porMaquina: porMaquinaBase }
  const sumaHoras = filas.reduce((a, h) => a + h.pieces, 0)
  const completas = filas.filter((h) => !h.partial)
  const mejor = completas.reduce<HourlyRow | null>((a, h) => (!a || h.pieces > a.pieces ? h : a), null)
  const peor = completas.reduce<HourlyRow | null>((a, h) => (!a || h.pieces < a.pieces ? h : a), null)
  const cols = `minmax(96px,1.3fr) repeat(${1 + porMaquina.length}, minmax(0,1fr))`
  return (
    <div>
      <h4 className="text-[15px] font-semibold leading-tight text-foreground">Hora a hora</h4>
      <p className="text-[13px] text-muted-foreground">piezas de cada hora desde el arranque{metaPorHora != null ? ` · punteada: meta de ${int(metaPorHora)} pz por hora` : ''}</p>
      <BarrasHora filas={filas} metaPorHora={metaPorHora} cerrado={cerrado} />
      <div className="mt-4 overflow-x-auto">
        <div role="table" aria-label="Piezas por hora de la línea y de cada máquina" className="min-w-[420px] text-[13px] tabular-nums">
          <div role="row" className="grid gap-x-3 border-b border-border/60 pb-1.5 font-medium text-muted-foreground" style={{ gridTemplateColumns: cols }}>
            <span role="columnheader">Hora</span>
            <span role="columnheader" className="text-right">Línea</span>
            {porMaquina.map((m) => <span key={m.nombre} role="columnheader" className="truncate text-right">{etiquetaMaquina(m.nombre)}</span>)}
          </div>
          {filas.map((h, i) => {
            /* «en curso» solo con el turno en vivo: cerrado, la última hora está incompleta pero ya no corre. */
            const marca = h.partial ? (cerrado ? null : 'en curso') : h === mejor && mejor !== peor ? 'mejor' : h === peor && mejor !== peor ? 'peor' : null
            return (
              <div key={h.hourStart} role="row" className="grid items-baseline gap-x-3 border-b border-border/30 py-1.5 last:border-0" style={{ gridTemplateColumns: cols }}>
                <span role="cell" className="text-foreground">
                  {hhmm(h.from)}–{hhmm(h.to)}
                  {marca && <b className="ml-1.5 text-[12px] font-semibold" style={{ color: marca === 'mejor' ? 'var(--v2-bien)' : marca === 'peor' ? 'var(--v2-mal-texto)' : undefined }}>{marca}</b>}
                </span>
                <span role="cell" className="text-right font-semibold text-foreground">{int(h.pieces)}</span>
                {porMaquina.map((m) => <span key={m.nombre} role="cell" className="text-right text-muted-foreground">{m.piezas[i] != null ? int(m.piezas[i]!) : '—'}</span>)}
              </div>
            )
          })}
        </div>
      </div>
      {sumaHoras !== total && (
        <p className="mt-2 text-[12px] leading-snug text-muted-foreground">
          Las horas suman {int(sumaHoras)} pz: llegan hasta el último tramo de 5 min que Shoplogix sincronizó. «Piezas del turno» ({int(total)}) es la cifra de la franja, leída de Shoplogix, y suma además {int(Math.abs(total - sumaHoras))} pz del {cerrado ? 'último tramo' : 'tramo en curso'}{total < sumaHoras ? ' (ajuste del contador)' : ''}.
        </p>
      )}
    </div>
  )
}

// ── El turno ─────────────────────────────────────────────────────────────────

export interface MonitorV2Props {
  piezas: number
  corteHora: string | null
  /** El turno hora a hora (las mismas filas del Análisis) con la meta por hora y las piezas de cada Baader en esas mismas horas. */
  horas?: { filas: HourlyRow[]; metaPorHora: number | null; porMaquina: Array<{ nombre: string; piezas: number[] }> } | null
  /** Lo que tocaba a esta hora según la cuota (la MISMA cifra que «Camino a la meta»): la vara de la curva ampliada. */
  cuota?: {
    piezas: number
    hora: string | null
    /** La curva de la cuota (minutos desde la primera pieza) y ese origen: con ellos la vista la lee en la hora de cada cuadro. */
    optimal?: PacePoint[] | null
    primeraPiezaMs?: number | null
  } | null
  meta: number | null
  /** Lo hecho fuera del horario que Shoplogix atribuyó a este turno (`horaExtraDelTurno`): la franja y el detalle lo separan. */
  horaExtra?: HoraExtra | null
  proyeccion: number | null
  /** Promedio del turno andando: piezas ÷ minutos produciendo (el «promedio turno» del clásico). */
  ritmo: number | null
  /** El «Ahora» del contador de Shoplogix (pulso); null con el turno cerrado o sin pulso. */
  ritmoAhora: number | null
  ritmoNecesario: number | null
  setPoint: number | null
  vsAyer: { label: string; pieces: number; diff: number } | null
  mant: { fallas: number; fallaMin: number; mttr: number | null; mttrPrevio: number | null; dispPct: number | null } | null
  /** Fallas técnicas del turno, en orden. */
  eventos: Array<{ maquina: string; desde: string; hasta: string; min: number; causa: string | null; causas: string[] }>
  /** MTTR de los turnos previos (más antiguo primero) + el de hoy al final. */
  rielMttr: Riel
  perdidas: Array<{ dueno: DuenoPerdida; min: number }>
  /** Las mismas paradas en minutos de MÁQUINA (los que muestra «Camino a la meta»), y cuántas máquinas tiene la línea. */
  perdidasMaquina?: { min: number; maquinas: number } | null
  causas: Array<{ causa: string; min: number; dueno: DuenoPerdida; veces: number }>
  programadas: Array<{ causa: string; min: number }>
  maquinas: Array<{ name: string; status: MonitorStatus; desdeMin: number | null; ahora: number | null; promedio: number | null; razon: string | null; piezas: number; dispPct: number | null }>
  curva: CurvaDatos | null
  /** Hora de planta de la primera pieza (ms wall-clock): el eje y el globo hablan en hora de reloj. */
  inicioMs: number | null
  cierre: { hora: string | null; quedaMin: number | null; faltan: number | null; colacionMin: number | null; extraCpm: number | null; extraFactible: boolean | null } | null
  ritmoInfo: { recienteCpm: number | null; recienteMin: number | null; medianaCpm: number | null; mejorCpm: number | null; muestras: number | null; setPointFecha: string | null; setPointMetodo: string | null }
  mantPorMaquina: Array<{ name: string; disp: number | null; fallas: number; fallaMin: number; mttr: number | null; microN: number; microMin: number }>
  cerrado: boolean
  /** Lo que se ve al tocar «Ver más del turno». */
  mas: MasDelTurno
  /** Bajo el gráfico: el control del pulso («se refresca en ~N s · actualizar ahora») que deja `ReglaDeRitmo` con
      `parte="maquinas"`. La tabla «Cada máquina» ya no va: vive en la tarjeta Ritmo de la franja. Si falta, la tarjeta Máquinas de siempre. */
  ritmoLinea?: ReactNode
  /** Tarjeta «Grader» (resumen público del espejo, `live.grader`), bajo Ritmo. Sin ella, nada. */
  graderTurno?: ReactNode
  /** Las 4 tarjetas de Eviscerado (`TarjetasEviscerado`, 06-12): con ellas no van la franja ni la tarjeta Grader (cada dato en una sola tarjeta). */
  tarjetasEv?: ReactNode
  /** Lo que va justo debajo de «Ritmo en vivo» («Gates y P0»). */
  bajoRitmo?: ReactNode
  /** Abre la hoja de las tarjetas de Eviscerado en un minuto, una hora o una detención: los enlaces del minuto elegido en «Ritmo en vivo». */
  abrirDetalleEv?: (tipo: 'min' | 'hora' | 'paro', ms: number, paro?: ParoPedido) => void
  /** Lo que cada Baader aporta al promedio y cómo se compara consigo misma (`armarAporte`): la tarjeta Ritmo y su detalle. */
  aporte?: DatosAporte | null
  /** El control del pulso (`PulsoVivo`) para el detalle de Ritmo: el mismo que `ritmoLinea` deja bajo el gráfico. */
  ritmoPulso?: ReactNode
  /** Media de 15 min de la línea, andando (`duro15.cpm`): la nota de «Ritmo de la línea» en la franja. null sin dato. */
  ritmoMedia15?: number | null
  /** Ritmo andando que pide la meta (el «para la meta» de la regla del clásico): la misma base que la media y el promedio. */
  ritmoPedido?: number | null
  /** El detalle de «Ampliar» del gráfico «Ritmo en vivo» (`RitmoVivoAmpliado`, con «Último minuto, pieza a pieza»). */
  ritmoVivoAmpliado?: ReactNode
  /** Clave que, al CAMBIAR, abre ese detalle: el «ver ›» de una parada en Camino a la meta. */
  ritmoVivoAbrirCon?: string | null
  /** Banda de estado (la parada en curso con su cronómetro): arriba de todo, en PC y en celular. Sin parada no dibuja nada. */
  banda?: ReactNode
  /** «Camino a la meta» del monitor clásico como celda de la franja (`TiempoDelTurno v2="celda"`, con su «Ampliar»). */
  caminoMeta?: ReactNode
  /** Tarjeta exprés del Duelo de equipos (`TarjetaDueloV2`): hora N del turno, los dos equipos y la mini carrera. Solo con «Ver más». */
  duelo?: ReactNode
  vista: VistaV2
  onVista: (v: VistaV2) => void
  /** La última lectura del contador de Shoplogix (valor y hora de planta): el reloj de datos mueve la cifra grande entre lecturas. */
  lectura?: Lectura | null
  /** Valores de las últimas lecturas del contador (más viejo primero): para saber si la línea paró desde antes de abrir la página. */
  semilla?: number[]
  /** El gráfico «Ritmo en vivo» (acumulado, barras por minuto, cada Baader y paradas en un mismo eje de tiempo). Sin él no hay gráfico. */
  eje?: EjeDatos | null
  /**
   * Reproducción del último minuto (Fase 6): el minuto cerrado de la serie vuelto a pasar pieza a pieza, con el contador
   * vivo como techo. Sin ella (turno cerrado, sin serie, contador caído) la cifra sigue la recta de siempre.
   */
  repro?: { entrada: EntradaRep | null; tope: Tope | null } | null
  /** La causa de la detención en curso (`live.currentReason`, en español): va en la nota del «en pausa» de Contra la meta,
      porque el aviso «Ahora mismo» que la daba se calla cuando la franja está en pantalla. null si no hay o no se sabe. */
  causaParada?: string | null
  /** Qué turno se está mirando (su `shiftDocId`): al cambiar, la cifra de piezas salta directo en vez de contar desde el otro turno. */
  turnoId?: string | null
  /** Hay una banda de parada a la vista (`BandaParadaV2` pintó algo): ella ya dice la causa, así que la franja no la repite. */
  conBanda?: boolean
}

type ClaveTurno = 'cierre' | 'ritmo' | 'mant' | 'maquinas' | 'perdido'

/**
 * El monitor v2. Aquí vive la reproducción del último minuto y se reparte por contexto a las tarjetas que la dibujan
 * (aunque lleguen como `ReactNode` desde la página): `useReproduccion()`.
 */
export function MonitorV2(p: MonitorV2Props) {
  /* Con la página en un `ProveedorReproduccion` hay UN solo reloj para todo (franja, Duelo, TV): se usa ese. Sin él (tests,
     pantallas sueltas) el monitor arma el suyo. */
  const compartida = useReproduccion()
  return compartida ? <MonitorV2Cuerpo {...p} rep={compartida} /> : <MonitorV2ConReloj {...p} />
}

function MonitorV2ConReloj(p: MonitorV2Props) {
  const rep = useReproduccionMinuto(p.repro?.entrada ?? null, p.repro?.tope ?? null)
  return (
    <ReproduccionCtx.Provider value={rep}>
      <MonitorV2Cuerpo {...p} rep={rep} />
    </ReproduccionCtx.Provider>
  )
}

function MonitorV2Cuerpo(p: MonitorV2Props & { rep: Reproduccion }) {
  const raizRef = useRef<HTMLDivElement>(null)
  useEntradaEscalonada(raizRef)
  /* El reloj de datos: la cifra de piezas (celular y PC) y la punta de la curva avanzan entre lecturas reales de Shoplogix.
     Con la reproducción activa la cifra sube un escalón por pieza del último minuto cerrado; si no, la recta de siempre. */
  const relojRecta = useRelojDeDatos(p.lectura ?? null, p.semilla, p.turnoId)
  const reloj = p.rep.activa ? p.rep.reloj : relojRecta
  const [abierta, setAbierta] = useState<ClaveTurno | null>(null)
  const abrir = (k: ClaveTurno) => () => setAbierta(k)
  /* En PC (≥1024 px) los detalles son ventanas expediente (lienzo «Resto del Monitor en PC», opción A del 10-11). */
  const pc = useEsPc()
  /* Las piezas que la vista dice en TODAS partes (franja, gráfico, Camino a la meta y este detalle): lo que la reproducción
     muestra en reposo, o el contador vivo sin ella. El detalle de «Piezas del turno» no puede decir otra cifra que la celda. */
  const mostradas = piezasMostradas(p.repro, p.piezas)
  /* PR B: el reloj y la cuota en la hora de CADA cuadro, para que hechas, cuota y «A esta hora» avancen juntas (`useCifrasVivas`). */
  const optimal = p.cuota?.optimal ?? null
  const origenCuota = p.cuota?.primeraPiezaMs ?? null
  const metaVista = p.meta ?? null
  const cuotaEn = useMemo(
    () => (optimal && origenCuota != null ? (tMs: number) => cuotaA(optimal, minutoDeDatos(tMs, origenCuota), metaVista) : null),
    [optimal, origenCuota, metaVista],
  )
  const vistaViva = useMemo<VistaViva>(
    () => ({ reloj, cuotaEn, meta: metaVista, mostradas, cerrado: p.cerrado }),
    [reloj, cuotaEn, metaVista, mostradas, p.cerrado],
  )
  /* «Necesario para la meta» en base andando, como lo dice la franja; sin él (turno cerrado, sin pace) el de reloj de siempre. */
  const necesarioAndando = p.ritmoPedido ?? p.ritmoNecesario
  const cierreVsMeta = p.proyeccion != null && p.meta ? p.proyeccion - p.meta : null
  const deltaMttr = p.mant?.mttr != null && p.mant.mttrPrevio != null ? p.mant.mttr - p.mant.mttrPrevio : null
  const totalPerdida = p.perdidas.reduce((a, x) => a + x.min, 0)
  const corriendo = p.maquinas.filter((m) => m.status === 'produciendo').length
  const maxCausa = Math.max(1, ...p.causas.map((c) => c.min))
  const conProyeccion = !p.cerrado && p.proyeccion != null
  const fallasMin = p.eventos.reduce((a, e) => a + e.min, 0)
  const finCurva = p.curva?.hoy[p.curva.hoy.length - 1]?.minutes ?? 0

  const detalleDe = (clave: ClaveTurno | null): { titulo: string; sub?: string; cuerpo: ReactNode } | null => {
    switch (clave) {
      case 'cierre': return {
        titulo: 'Al cierre', sub: p.cierre?.hora ? `Proyección hasta las ${p.cierre.hora}` : undefined,
        cuerpo: (
          <Grupo nota="Piezas de ahora + el ritmo andando × los minutos productivos que quedan (sin la colación pendiente).">
            {p.proyeccion != null && <ListCell title="Proyección" value={`${int(p.proyeccion)} pz`} valueSub={cierreVsMeta != null ? deLaMeta(cierreVsMeta) : undefined} />}
            {p.cierre?.faltan != null && <ListCell title="Faltan para la meta" value={<FaltanMetaCierreViva faltan={p.cierre.faltan} meta={p.meta ?? null} />} />}
            {p.cierre?.quedaMin != null && <ListCell title="Tiempo que queda" value={horas(p.cierre.quedaMin)} />}
            {p.cierre?.colacionMin != null && p.cierre.colacionMin > 0 && <ListCell title="Colación pendiente" value={horas(p.cierre.colacionMin)} />}
            {p.ritmoNecesario != null && <ListCell title="Ritmo necesario" value={`${dec(p.ritmoNecesario)} pz/min`} />}
            {p.cierre?.extraCpm != null && <ListCell title="Con una hora extra" value={`${dec(p.cierre.extraCpm)} pz/min`} valueSub={p.cierre.extraFactible ? 'alcanzable' : 'fuera de alcance'} />}
          </Grupo>
        ),
      }
      case 'ritmo': {
        const filasR = filasDeBaader(p, p.eje ?? null)
        const varias = filasR.length > 1
        const minuto = p.eje?.minuto ?? null
        const nMin = minuto ? minutosCompletos(minuto.maquinas) : 0
        const hora = minuto && nMin > 0 && !p.cerrado ? relojDe(Date.parse(minuto.desde) + (nMin - 1) * 60_000) : null
        return {
          titulo: 'Ritmo',
          sub: varias
            ? `${hora ? `Último minuto: ${hora}` : 'Promedio del turno'} · cada Baader suma la línea`
            : 'Piezas por minuto mientras la línea anda',
          cuerpo: (
            <RitmoDetalle
              p={p}
              reloj={reloj}
              filas={filasR}
              referencias={(
                <>
                  <Grupo titulo="Referencias de la línea" nota="«Andando» descuenta los minutos detenidos: es la velocidad real cuando la línea produce.">
                    {/* La misma media de 15 min que la franja (`ritmoMedia15`): la cadencia de 30 min que había aquí ya no se dice en ninguna parte. */}
                    {!p.cerrado && p.ritmoMedia15 != null && <FilaCifra title="Media 15 min (andando)" value={`${dec(p.ritmoMedia15)} pz/min`} />}
                    {necesarioAndando != null && <FilaCifra title="Necesario para la meta" value={`${dec(necesarioAndando)} pz/min`} valueSub="mientras la línea anda" />}
                    {p.ritmoInfo.medianaCpm != null && <FilaCifra title="Lo normal de esta línea" value={`${dec(p.ritmoInfo.medianaCpm)} pz/min`} valueSub={p.ritmoInfo.muestras ? `mediana de ${p.ritmoInfo.muestras} turnos` : undefined} />}
                    {p.ritmoInfo.mejorCpm != null && <FilaCifra title="Mejor turno" value={`${dec(p.ritmoInfo.mejorCpm)} pz/min`} />}
                    {p.setPoint != null && <FilaCifra title="Set point" value={`${dec(p.setPoint, 0)} pz/min`} valueSub={[p.ritmoInfo.setPointMetodo, p.ritmoInfo.setPointFecha].filter(Boolean).join(' · ') || undefined} />}
                  </Grupo>
                  {p.aporte && p.aporte.esAporte && (
                    <p className="rb-pie">
                      <b>Aporte</b>: lo que cada Baader pone en el promedio del turno; las {varias ? 'Baader' : 'cifras'} suman el de la línea.
                      {(p.aporte.conUltimo || p.aporte.conProm) && <> <b>▲▼</b>: cada Baader contra sí misma; {p.aporte.conUltimo && <><b>vs último</b> es el turno anterior del mismo número</>}{p.aporte.conUltimo && p.aporte.conProm && ' y '}{p.aporte.conProm && <><b>vs prom. {p.aporte.turnosProm}</b> el promedio de sus últimos {p.aporte.turnosProm}</>}. Menos de 0,3 va en raya.</>}
                    </p>
                  )}
                </>
              )}
            />
          ),
        }
      }
      case 'mant': return {
        titulo: 'Respuesta de Mantención', sub: p.mant?.fallas ? `${p.mant.fallas} ${p.mant.fallas === 1 ? 'falla técnica' : 'fallas técnicas'} · ${horas(p.mant.fallaMin)}` : 'Sin fallas técnicas en el turno',
        cuerpo: (
          <>
            <Grupo nota="Minutos por falla = minutos de falla técnica ÷ número de fallas (MTTR). Turnos previos: promedio de los últimos con fallas.">
              <FilaCifra title="Hoy" value={p.mant?.mttr != null ? `${dec(p.mant.mttr)} min por falla` : p.mant && p.mant.fallas === 0 ? 'sin fallas' : '—'} />
              {p.mant?.mttrPrevio != null && <FilaCifra title="Turnos previos" value={`${dec(p.mant.mttrPrevio)} min por falla`} valueSub={deltaMttr != null ? `${firmado(deltaMttr, (n) => dec(n))} min hoy` : undefined} />}
              {p.mant?.dispPct != null && <FilaCifra title="Disponibilidad técnica" value={`${dec(p.mant.dispPct)} %`} />}
            </Grupo>
            {p.mantPorMaquina.length > 0 && (
              <Grupo titulo="Por máquina">
                {p.mantPorMaquina.map((m) => (
                  <FilaCifra
                    key={m.name}
                    title={m.name}
                    subtitle={`${m.fallas} ${m.fallas === 1 ? 'falla' : 'fallas'} · ${horas(m.fallaMin)}${m.microN ? ` · ${m.microN} micro (${horas(m.microMin)})` : ''}`}
                    value={m.disp != null ? `${dec(m.disp)} %` : '—'}
                    valueSub={m.mttr != null ? `MTTR ${dec(m.mttr)} min` : undefined}
                  />
                ))}
              </Grupo>
            )}
            {p.eventos.length > 0 && (
              <Grupo titulo="Fallas del turno">
                {p.eventos.slice().reverse().map((e, i) => (
                  <FilaCifra key={`${e.desde}-${i}`} title={e.causas.join(' · ') || 'Falla técnica'} subtitle={`${e.maquina} · ${hhmm(e.desde)}–${hhmm(e.hasta)}`} value={horas(e.min)} />
                ))}
              </Grupo>
            )}
          </>
        ),
      }
      case 'maquinas': return {
        titulo: 'Máquinas', sub: `${corriendo} de ${p.maquinas.length} corriendo`,
        cuerpo: (
          <Grupo>
            {p.maquinas.map((m) => (
              <ListCell
                key={m.name}
                title={m.name}
                subtitle={m.status === 'detenida' ? `${m.razon ?? 'Detenida'}${m.desdeMin != null ? ` · hace ${Math.round(m.desdeMin)} min` : ''}` : m.status === 'produciendo' ? 'Corriendo' : 'Sin datos'}
                value={m.ahora != null ? `${dec(m.ahora)} pz/min` : m.promedio != null ? `${dec(m.promedio)} pz/min` : '—'}
                valueSub={`${m.ahora != null && m.promedio != null ? `promedio ${dec(m.promedio)} · ` : ''}${int(m.piezas)} pz${m.dispPct != null ? ` · ${dec(m.dispPct, 0)} % arriba` : ''}`}
              />
            ))}
          </Grupo>
        ),
      }
      case 'perdido': return {
        titulo: 'Tiempo perdido', sub: `${horas(totalPerdida)} de línea recuperables`,
        cuerpo: (
          <>
            <Grupo titulo="Por dueño" nota="Minutos equivalentes de línea: una máquina detenida de tres cuenta un tercio.">
              {p.perdidas.map((x) => <ListCell key={x.dueno} leading={<Punto color={RELLENO[x.dueno]} />} title={DUENO_UI[x.dueno].corto} value={horas(x.min)} />)}
            </Grupo>
            <Grupo titulo="Todas las causas">
              {p.causas.map((c) => <ListCell key={c.causa} leading={<Punto color={RELLENO[c.dueno]} />} title={c.causa} subtitle={`${c.veces} ${c.veces === 1 ? 'vez' : 'veces'}`} value={horas(c.min)} />)}
            </Grupo>
            {p.programadas.length > 0 && (
              <Grupo titulo="Programado (no cuenta como pérdida)">
                {p.programadas.map((c) => <ListCell key={c.causa} title={c.causa} value={horas(c.min)} />)}
              </Grupo>
            )}
          </>
        ),
      }
      default: return null
    }
  }
  const detalle = detalleDe(abierta)
  /* En PC, «Fallas de equipos» y «Tiempo perdido» abren la misma ventana expediente (mockup A del 09-11). */
  const ventanaCifras = (abiertaPC: boolean, cerrar: () => void) => <CifrasExpedientePC open={abiertaPC} onClose={cerrar} datos={p} />

  /* El turno anterior con UNA cifra, la MISMA de la leyenda del gráfico (`cifraTurnoAnterior`): en vivo, el valor de su curva en el
     mismo minuto desde la primera pieza (lo que se dibuja); cerrado, su total (el mismo de «Comparado con otros días»).
     Sin gráfico o sin lectura (no hay con qué alinear el minuto) queda la de siempre, `p.vsAyer`. */
  /* La UNA cifra del turno anterior, en la hora del cuadro: `calcPrevio` la calcula para un instante y sus piezas (la fila viva la
     vuelve a pedir con cada pieza, así «N adelante / atrás» se mueve con la cifra grande). Sin reloj, el instante y las piezas
     del cuadro de ahora. */
  const calcPrevio = (tCuadro: number | null, hechas: number) => {
    const previo = p.curva?.previo
    const eje = p.eje
    if (!previo || !eje) return null
    const totalMin = (eje.finMs - eje.iniMs) / 60_000
    const ultimaMin = tCuadro != null ? Math.min(totalMin, Math.max(0, (tCuadro - eje.iniMs) / 60_000)) : 0
    const baseMin = eje.primeraPiezaMs != null ? (eje.primeraPiezaMs - eje.iniMs) / 60_000 : 0
    const c = cifraTurnoAnterior({ curva: previo.curve, cerrado: p.cerrado, ultimaMin, baseMin })
    return c ? { label: previo.label, ...c, diff: hechas - c.piezas } : null
  }
  const previoUna = (() => {
    const cuadro = reloj.cuadro()
    if (!p.cerrado && cuadro.ultima?.atMs == null) return null
    return calcPrevio(horaDelCuadro(cuadro), cuadro.valor ?? p.piezas)
  })()

  /* «a esta altura» (`p.vsAyer`, alineado por el arranque del turno y no por la primera pieza) solo sale donde no hay con qué
     alinear el minuto: sin gráfico, o sin lectura del contador. Con gráfico y lectura pero una curva previa que no llega a ese
     minuto, la leyenda no dice cifra y la hoja tampoco: UNA sola definición del turno anterior, no dos alineaciones distintas. */
  const previoSinAlinear = !p.curva?.previo || !p.eje || (!p.cerrado && reloj.cuadro().ultima?.atMs == null)

  /* Piezas ahora, ampliado: la curva acumulada real del turno contra el mismo turno de otros días y el ritmo de la meta,
     con cursor; debajo el turno HORA A HORA (línea y cada Baader) y la lista de siempre (meta, faltan, contra ayer). */
  const ampliadoPiezas = (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <Cifra valor={<CifraViva reloj={reloj} respaldo={mostradas} />} unidad="pz" />
        {p.cuota && !p.cerrado && <MetaALaHoraViva hora={p.cuota.hora} piezas={p.cuota.piezas} />}
      </div>
      {p.curva && (
        <Curva
          curva={p.curva}
          inicioMs={p.inicioMs}
          alto={280}
          conDiferencia
          enVivo={!p.cerrado}
          proyeccion={conProyeccion && p.curva.maxMin > finCurva + 1 ? { min: p.curva.maxMin, piezas: p.proyeccion! } : null}
        />
      )}
      {p.horas && p.horas.filas.length > 0 && <HoraAHora filas={p.horas.filas} metaPorHora={p.horas.metaPorHora} porMaquina={p.horas.porMaquina} total={mostradas} cerrado={p.cerrado} />}
      {p.horaExtra && (
        <Grupo nota="Lo de fuera del horario lo contó Shoplogix y ya está en la cifra; aquí solo se separa.">
          <FilaCifra title="En horario" value={`${int(p.horaExtra.enHorario)} pz`} />
          {p.horaExtra.antes > 0 && <FilaCifra title="Antes del horario" value={`+${int(p.horaExtra.antes)} pz`} />}
          {p.horaExtra.despues && <FilaCifra title="Hora extra" subtitle={`${hhmm(p.horaExtra.despues.desde)}–${hhmm(p.horaExtra.despues.hasta)}`} value={`+${int(p.horaExtra.despues.piezas)} pz`} />}
        </Grupo>
      )}
      <Grupo>
        {p.meta != null && <FilaCifra title="Meta del turno" value={`${int(p.meta)} pz`} />}
        {/* Con la meta cumplida «Faltan 0 pz» no dice nada: se dice cuánto se pasó. */}
        {p.meta != null && <FaltanViva meta={p.meta} mostradas={mostradas} />}
        {previoUna
          ? <FilaPrevioViva calc={calcPrevio} respaldo={previoUna} cerrado={p.cerrado} />
          : previoSinAlinear && p.vsAyer && <FilaCifra title={`${p.vsAyer.label} a esta hora`} value={`${int(p.vsAyer.pieces)} pz`} valueSub={`${adelanteAtras(p.vsAyer.diff)} hoy`} />}
      </Grupo>
      {p.maquinas.length > 1 && (
        <Grupo titulo="Por máquina">
          {p.maquinas.map((m) => <FilaCifra key={m.name} title={m.name} value={<PiezasMaquinaViva nombre={m.name} piezas={m.piezas} />} />)}
        </Grupo>
      )}
    </div>
  )

  /* En PC, «Piezas del turno» abre la ventana expediente: costado con la cifra, la meta y cada máquina; a la derecha la curva y
     la tabla hora a hora cerrada con el turno. Las mismas cifras que la capa del celular (`ampliadoPiezas`). */
  const ventanaPiezas = (abiertaPC: boolean, cerrar: () => void) => (
    <PiezasExpedientePC
      abierta={abiertaPC}
      onClose={cerrar}
      p={p}
      mostradas={mostradas}
      grafico={p.curva ? (
        <Curva
          curva={p.curva}
          inicioMs={p.inicioMs}
          alto={220}
          conDiferencia
          enVivo={!p.cerrado}
          proyeccion={conProyeccion && p.curva.maxMin > finCurva + 1 ? { min: p.curva.maxMin, piezas: p.proyeccion! } : null}
        />
      ) : null}
      previo={previoUna ? { calc: calcPrevio, respaldo: previoUna } : null}
      vsAyer={!previoUna && previoSinAlinear ? p.vsAyer : null}
    />
  )
  const cerrarDetalle = () => setAbierta(null)
  const modoPantalla = useMedirModo(raizRef, p.tarjetasEv != null, p.bajoRitmo != null)

  return (
    <VistaVivaCtx.Provider value={vistaViva}>
    <ModoPantallaCtx.Provider value={modoPantalla}>
    <div ref={raizRef} data-una-pantalla={modoPantalla.alcance === 'normal' ? undefined : modoPantalla.alcance} data-apretado={modoPantalla.apretado ? '' : undefined} className="monitor-v2 flex flex-col gap-[12px] min-[1600px]:gap-[16px]">
      {/* UN solo orden en todos los anchos: la parada en curso (si hay) → la franja de cifras → «Ritmo en vivo» (el gráfico
          unido) → «Cada máquina · aporte» → «Ver más del turno». Duelo, fallas y tiempo perdido viven bajo «Ver más». */}
      {p.banda}

      {p.tarjetasEv ?? <FranjaCinta p={p} reloj={reloj} ampliadoPiezas={ampliadoPiezas} ventanaPiezasPC={ventanaPiezas} abrir={(k) => setAbierta(k)} camino={p.caminoMeta} />}

      {p.eje
        ? <GraficoRitmoVivo p={p} e={p.eje} reloj={reloj} ampliado={p.ritmoVivoAmpliado} abrirCon={p.ritmoVivoAbrirCon} sinResumenMicro={p.tarjetasEv != null} onAbrirDetalle={p.tarjetasEv != null ? p.abrirDetalleEv : undefined} />
        : (
          /* El gráfico necesita el inicio y el fin previsto del turno y la serie por minuto (o la curva de hoy): sin ellos se dice. */
          <section className="v2-tarjeta rounded-card px-5 py-4" aria-label="Ritmo en vivo">
            <h3 className="text-[17px] font-semibold leading-[22px] text-foreground">Ritmo en vivo</h3>
            <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground">Sin el fin previsto del turno o sin la serie por minuto de Shoplogix no se puede dibujar el gráfico.</p>
          </section>
        )}

      {p.bajoRitmo}

      {/* Cada máquina · aporte. */}
      {p.ritmoLinea
        ? <div className="v2-clasico v2-ritmo min-w-0">{p.ritmoLinea}</div>
        : (
          <Tarjeta onAbrir={abrir('maquinas')} icono={<Cpu className={ic} />} titulo="Máquinas" sub={`${corriendo} de ${p.maquinas.length} corriendo`}>
            <ul className="mt-4 space-y-3">
              {p.maquinas.map((m) => (
                <li key={m.name} className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-[15px] text-foreground">{m.name}</div>
                    <div className="text-[13px] tabular-nums text-muted-foreground">
                      {m.status === 'detenida' ? (m.razon ?? 'Detenida') : velMaquina(m)}
                    </div>
                  </div>
                  {m.status === 'detenida'
                    ? <Pill tone="critical" dot className="tabular-nums">{m.desdeMin != null ? `${Math.round(m.desdeMin)} min` : 'Detención'}</Pill>
                    : m.status === 'produciendo' ? <Pill tone="ok" dot>Corre</Pill> : <Pill tone="neutral">Sin datos</Pill>}
                </li>
              ))}
            </ul>
          </Tarjeta>
        )}
      {p.graderTurno && !p.tarjetasEv ? <div className="min-w-0">{p.graderTurno}</div> : null}

      {/* «Ver más del turno»: lo que ya no vive en la vista principal (el Duelo exprés, las fallas y a dónde se fue el tiempo)
          y, debajo, lo de siempre. */}
      {p.vista >= 1 && (
        <>
          {p.duelo && <div className="min-w-0">{p.duelo}</div>}
          <div className="grid grid-cols-1 gap-3 min-[1024px]:grid-cols-2 min-[1600px]:gap-4">
            <Tarjeta ampliado={detalleDe('mant')?.cuerpo} subAmpliado={detalleDe('mant')?.sub} ventanaPC={ventanaCifras} icono={<Wrench className={ic} />} titulo="Fallas de equipos" sub={p.eventos.length ? `${p.eventos.length} en el turno · ${horas(fallasMin)}` : 'ninguna en el turno'}>
              {p.rielMttr.length > 1 && <RielMttr riel={p.rielMttr} />}
              {p.eventos.length > 0 && (
                <ol className="mt-4 space-y-3">
                  {p.eventos.slice(-4).reverse().map((e, i) => (
                    <li key={`${e.desde}-${i}`} className="flex items-start gap-3">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full" style={{ background: 'var(--v2-mant)' }} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2 text-[15px]">
                          {/* La causa baja de renglón en vez de cortarse con «…» («Baader 200/CUCHILLERIA RASCAD…» a 375 px). */}
                          <span className="min-w-0 break-words text-foreground">{e.causa ?? 'Falla técnica'}</span>
                          <span className="shrink-0 tabular-nums font-medium text-foreground">{horas(e.min)}</span>
                        </div>
                        <div className="text-[13px] tabular-nums text-muted-foreground">{e.maquina} · {hhmm(e.desde)}–{hhmm(e.hasta)}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </Tarjeta>

            <Tarjeta ampliado={detalleDe('perdido')?.cuerpo} subAmpliado={detalleDe('perdido')?.sub} ventanaPC={ventanaCifras} icono={<Clock className={ic} />} titulo="Tiempo perdido" sub={p.perdidasMaquina && p.perdidasMaquina.maquinas > 1 ? `minutos de línea: ${int(p.perdidasMaquina.min)} min de máquina ÷ ${p.perdidasMaquina.maquinas}` : 'minutos de línea, por dueño y causa'}>
              <Cifra valor={horasCifra(totalPerdida)} chica />
              {totalPerdida > 0 && (
                <>
                  <div className="mt-3 flex h-2.5 gap-1 overflow-hidden">
                    {p.perdidas.filter((x) => x.min > 0).map((x) => (
                      <div key={x.dueno} className="h-full rounded-full" style={{ flex: x.min, background: RELLENO[x.dueno] }} />
                    ))}
                  </div>
                  <Leyenda items={p.perdidas.filter((x) => x.min > 0).map((x) => ({ color: RELLENO[x.dueno], label: `${DUENO_UI[x.dueno].corto} ${horas(x.min)}` }))} />
                  <ul className="mt-4 space-y-3">
                    {p.causas.slice(0, 4).map((c) => (
                      <FilaBarra key={c.causa} label={c.causa} valor={horas(c.min)} frac={c.min / maxCausa} color={RELLENO[c.dueno]} />
                    ))}
                  </ul>
                </>
              )}
            </Tarjeta>
          </div>
          <MasDelTurnoV2 mas={p.mas} cerrado={p.cerrado} />
        </>
      )}
      <BotonDetalle vista={p.vista} onVista={p.onVista} />

      {pc ? (
        <>
          {/* «Mantención: ver detalle» y «Tiempo perdido» abren la ventana que ya existe para ellos, sin repetir su contenido. */}
          <CifrasExpedientePC open={abierta === 'mant' || abierta === 'perdido'} onClose={cerrarDetalle} datos={p} />
          <TurnoExpedientePC clave={abierta === 'ritmo' || abierta === 'cierre' || abierta === 'maquinas' ? abierta : null} onClose={cerrarDetalle} p={p} reloj={reloj} />
        </>
      ) : (
        <PanelDetalle abierto={detalle != null} titulo={detalle?.titulo ?? ''} sub={detalle?.sub} onClose={cerrarDetalle}>
          {detalle?.cuerpo}
        </PanelDetalle>
      )}
    </div>
    </ModoPantallaCtx.Provider>
    </VistaVivaCtx.Provider>
  )
}

// ── Análisis ─────────────────────────────────────────────────────────────────

export interface MonitorV2AnalisisProps {
  pareto: { rows: ParetoRow[]; totalMin: number; totalPiezas: number; shifts: number; porDueno: Partial<Record<DuenoPerdida, number>> } | null
  semanas: SemanaReparto[]
  /** dateKey de hoy en hora de planta: marca la semana en curso. */
  hoy?: string | null
  horas: HourlyRow[]
  /** pz/h que pide la meta, para la línea de referencia de «hora por hora». */
  metaPorHora: number | null
  vista: VistaV2
  onVista: (v: VistaV2) => void
}

// ── Cabecera (barra flotante + título grande, como el reel) ─────────────────

/** La navegación de turnos del celular (< 768 px): `‹ fecha ›` en UN renglón; el texto de la fecha lo pone `CabeceraV2`. */
export interface NavTurnosMovil {
  /** Cuántos turnos atrás se está mirando (0 = el actual). */
  atras: number
  puedeAnterior: boolean
  onAnterior: () => void
  onSiguiente: () => void
  /** Atajo al presente: el chip «Ir al actual» sale siempre que no se mira el turno actual. */
  onActual: () => void
  /** «Ver otro día»: tocar la fecha abre la lista de turnos de los últimos 45 días. */
  onOtroDia?: () => void
}

/**
 * `‹ Turno 1 · mar 27 oct · 21:30 → 04:50 ›`: las flechas son de 44 × 44 y solo ícono (con su nombre accesible); el texto
 * puede bajar a dos renglones dentro de los 44 px en vez de cortarse. Mirando un turno viejo, debajo dice cuántos turnos atrás
 * es y ofrece volver al actual. Sin historial (un solo turno) no hay flechas: solo la fecha.
 */
function FilaTurnoMovil({ texto, nav }: { texto: string; nav: NavTurnosMovil | null }) {
  const flecha = 'inline-flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full text-foreground/80 transition-colors enabled:hover:bg-muted disabled:opacity-30'
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-1" role="group" aria-label="Turno que se mira">
      {nav && (
        <button type="button" aria-label="Turno anterior" disabled={!nav.puedeAnterior} onClick={nav.onAnterior} className={flecha}>
          <ChevronLeft className="h-[20px] w-[20px]" aria-hidden />
        </button>
      )}
      <div className="min-w-0 flex-1 px-1 text-center">
        {/* Con «Ver otro día», la fecha es el botón (como el título de un selector en iOS): el chevron lo anuncia. */}
        {nav?.onOtroDia ? (
          <button
            type="button"
            onClick={nav.onOtroDia}
            aria-label={`${texto}. Ver otro día`}
            className="inline-flex min-h-[44px] max-w-full items-center justify-center gap-1 rounded-full px-2 text-[13px] leading-[18px] tabular-nums text-foreground/80 transition-colors hover:bg-muted"
          >
            <span className="min-w-0 first-letter:uppercase">{texto}</span>
            <ChevronDown className="h-4 w-4 shrink-0 text-primary" aria-hidden />
          </button>
        ) : (
          <p className="text-[13px] leading-[18px] tabular-nums text-foreground/80 first-letter:uppercase">{texto}</p>
        )}
        {/* `mb-[6px]`: aire bajo el chip; su área táctil (44 de alto, centrada, `tap-44`) invadía la de las pestañas de abajo y perdía 3 px. */}
        {nav && nav.atras > 0 && (
          <div className="mb-[6px] mt-0.5 flex items-center justify-center gap-2 text-[12px] leading-[16px] text-muted-foreground">
            <span>hace {nav.atras} {nav.atras === 1 ? 'turno' : 'turnos'}</span>
            <button type="button" onClick={nav.onActual} className="tap-44 rounded-full bg-primary/[0.13] px-2 py-0.5 text-[12px] font-semibold text-foreground transition-opacity hover:opacity-80">
              Ir al actual
            </button>
          </div>
        )}
      </div>
      {nav && (
        <button type="button" aria-label="Turno siguiente" disabled={nav.atras === 0} onClick={nav.onSiguiente} className={flecha}>
          <ChevronRight className="h-[20px] w-[20px]" aria-hidden />
        </button>
      )}
    </div>
  )
}

export function CabeceraV2({ titulo, area, estado, tema, cambioLinea, navTurnos, sub, pestana, onPestana, selectorPc, marca, subCorto, navMovil, conGrader = false }: {
  titulo: string
  area: string | null
  estado: ReactNode
  tema: ReactNode
  /** El cambio de línea en el celular (Eviscerado ↔ Filete, y «Inicio» con sesión de supervisor). */
  cambioLinea: ReactNode
  navTurnos: ReactNode
  sub: string
  pestana: PestanaMonitor
  onPestana: (p: PestanaMonitor) => void
  /** El selector de línea DENTRO de la barra de PC (El turno y Análisis); reemplaza al texto del área. El Duelo no lo pasa: trae el suyo. */
  selectorPc?: ReactNode
  /** De dónde salen las cifras, UNA vez en toda la vista: «Shoplogix 02:35». Solo con el turno en vivo. */
  marca?: string | null
  /** La fecha en corto del celular («Turno 1 · mar 27 oct · 21:30 → 04:50»); sin ella, `sub`. */
  subCorto?: string
  /** La navegación de turnos del celular en un renglón; null = sin historial. */
  navMovil?: NavTurnosMovil | null
  /** La línea tiene grader: suma la pestaña «Grader» después de Análisis. */
  conGrader?: boolean
}) {
  /* Celular (< lg): la barra flotante y PEGADA arriba (48 px + 8 de aire; el estado y de dónde salen las cifras van de
     subtítulo, así siempre se ve si el turno está en vivo, detenido o terminado), el selector de línea, `‹ fecha ›` en un
     renglón y las pestañas. El título grande («El turno») solo se muestra desde 768 px: debajo, el segmentado ya titula
     (queda para los lectores de pantalla). PC (lg+): UNA barra de 56 px, pegada arriba: línea · estado · turno y su
     horario a la izquierda, el selector de línea y la navegación de turnos a la derecha. Las pestañas, Modo TV, el tema
     e Inicio viven en la barra lateral (`BarraLateralPC`). Sin título grande. */
  const ancho = `mx-auto max-w-3xl ${pestana === 'turno' ? 'px-[16px] md:max-w-none' : 'px-3'}`
  const pestanas = (
    <div className="v2-segmentado flex rounded-full p-1" role="tablist">
      {([['turno', 'El turno'], ['analisis', 'Análisis'], ...(conGrader ? [['grader', 'Grader'] as const] : []), ['duelo', 'Duelo']] as const).map(([id, rotulo]) => (
        <button
          key={id}
          role="tab"
          aria-selected={pestana === id}
          onClick={() => onPestana(id)}
          className={`tap-44 rounded-full px-4 py-1.5 text-[14px] transition-colors ${pestana === id ? 'v2-seg-activo font-medium' : 'text-muted-foreground hover:text-foreground'}`}
        >
          {rotulo}
        </button>
      ))}
    </div>
  )
  /* La barra de PC arranca donde arranca el contenido: 24 px (32 desde 1600) en El turno; el resto de las pestañas conserva su gutter. */
  const pcPad = pestana === 'turno' ? 'px-[24px] min-[1600px]:px-[32px]' : 'px-6'
  return (
    <>
      <div className="v2-cabecera sticky top-0 z-20 pt-[8px] lg:hidden">
        <div className={ancho}>
          <div className="v2-barra flex h-[48px] items-center gap-2.5 rounded-full pl-2 pr-2">
            <Icono grande><Cpu className="h-4 w-4" /></Icono>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-semibold leading-tight">{titulo}</div>
              {/* Un renglón de 18 px (el alto de su línea: a 16 recortaba descendentes y el halo del punto que respira): si la marca no
                  cabe junto al estado baja al renglón de abajo y queda oculta (todo o nada: la hora cortada con «…» no sirve de nada). */}
              <div className="flex h-[18px] min-w-0 flex-wrap items-center gap-x-1 overflow-hidden text-[12px] leading-[18px] md:hidden">
                <span className="v2-estado-mini shrink-0">{estado}</span>
                {marca && <span className="whitespace-nowrap tabular-nums text-muted-foreground">· {marca}</span>}
              </div>
              {(area || marca) && <div className="hidden truncate text-[12px] text-muted-foreground md:block">{[area, marca].filter(Boolean).join(' · ')}</div>}
            </div>
            <span className="hidden md:inline-flex">{estado}</span>
            <span className="ml-auto inline-flex">{tema}</span>
          </div>
        </div>
      </div>
      <div className={`${ancho} pt-[12px] md:pt-5 lg:hidden`}>
        {cambioLinea && <div className="mb-[8px] md:mb-4">{cambioLinea}</div>}
        <div className="flex flex-col gap-[8px] md:gap-4">
          <div className="contents min-w-0 px-1 md:block">
            <h1 className="sr-only text-[34px] font-semibold leading-none tracking-tight md:not-sr-only">{pestana === 'turno' ? 'El turno' : pestana === 'analisis' ? 'Análisis' : pestana === 'grader' ? 'Grader' : 'Duelo'}</h1>
            <p className="mt-2 hidden text-[15px] tabular-nums text-muted-foreground first-letter:uppercase md:block">{sub}</p>
          </div>
          <div className="md:hidden"><FilaTurnoMovil texto={subCorto ?? sub} nav={navMovil ?? null} /></div>
          <div className="flex min-w-0 px-1 empty:hidden"><ChipDesfase /></div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden md:contents">{navTurnos}</div>
            {pestanas}
          </div>
        </div>
      </div>

      <div className={`v2-cabecera v2-barra-pc sticky top-0 z-20 hidden h-14 items-center gap-4 ${pcPad} lg:flex`}>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="flex min-w-0 items-center gap-2.5">
            <h1 className="min-w-0 truncate text-[15px] font-semibold leading-tight">{titulo}</h1>
            {estado}
            <ChipDesfase />
            {!selectorPc && area && <span className="hidden truncate text-[13px] text-muted-foreground xl:inline">{area.startsWith(titulo) ? area.slice(titulo.length).replace(/^[\s·]+/, '') || area : area}</span>}
          </div>
          <p className="flex min-w-0 items-baseline text-[13px] leading-tight tabular-nums text-muted-foreground" title={marca ? `${sub} · ${marca}` : sub}>
            <span className="min-w-0 truncate first-letter:uppercase">{sub}</span>
            {marca && <span className="shrink-0 whitespace-nowrap">&nbsp;· {marca}</span>}
          </p>
        </div>
        {selectorPc}
        {navTurnos}
      </div>
    </>
  )
}

// ── «Ver más del turno»: lo que antes vivía en el análisis completo ─────────

export interface MasDelTurno {
  cascada: Cascada | null
  /** Máquina · causa · hora de cada pérdida de la cascada, cuadrado a sus totales. */
  cascadaDetalle?: DetalleCascada | null
  /** La cascada a la meta de Shoplogix con la perilla y su «Ver detalle». Sin ella (turno sin serie), se pinta la cascada anterior. */
  cascadaMeta?: { cascada: CascadaPorMeta; detalle: DetalleCascadaMeta; contenedor: Contenedor } | null
  /** `desde`/`hasta`: el rango del turno (solo cerrado; la página lo arma con la ventana y el fin real). `nMaquinas`: el N de la línea. */
  tiempo: { windowMin: number; producingMin: number; plannedMin: number; recoverableMin: number; desde?: string | null; hasta?: string | null; nMaquinas?: number | null } | null
  /** Otros días comparados a la misma altura del turno (o completos, cerrado). */
  comparado: Array<{ label: string; piezas: number; hoy: boolean }> | null
}

/** Sin imputar: rayado gris, para que no se confunda con un dueño. */
const RAYADO = 'repeating-linear-gradient(135deg, var(--v2-gris) 0 3px, transparent 3px 6px)'
const RELLENO_DETALLE: Record<DuenoDetalle, string> = { mantencion: 'var(--v2-mant)', externo: 'var(--v2-ext)', 'sin-imputar': RAYADO }
const NOMBRE_DUENO: Record<DuenoDetalle, string> = { mantencion: 'Mantención', externo: 'Externo', 'sin-imputar': 'Sin imputar' }
const pct = (n: number, t: number) => `${t > 0 ? Math.round((n / t) * 100) : 0} %`
const vecesTxt = (n: number) => `${int(n)} ${n === 1 ? 'vez' : 'veces'}`

type FilaAbrible = 'detenciones' | 'micro' | 'vacias'
type VistaDetalle = 'maquina' | 'causa' | 'hora'

/** Una barra partida por dueño (o de un solo color). `ancho` en %. */
function BarraPartes({ partes, color, ancho, alto = 'h-2' }: { partes?: Partial<Record<DuenoDetalle, number>>; color?: string; ancho: number; alto?: string }) {
  const tramos = partes ? DUENOS.filter((d) => (partes[d] ?? 0) > 0) : []
  return (
    <div className={`flex ${alto} gap-px overflow-hidden rounded-full`} style={{ width: `${Math.max(3, Math.min(100, ancho))}%` }}>
      {tramos.length
        ? tramos.map((d) => <i key={d} className="block h-full" style={{ flex: partes![d], background: RELLENO_DETALLE[d] }} />)
        : <i className="block h-full w-full" style={{ background: color }} />}
    </div>
  )
}

/** Renglones de una vista (máquina o causa): nombre, barra, piezas y su contexto. */
function RenglonesDetalle({ filas, total, color, sub }: { filas: RenglonDetalle[]; total: number; color: string; sub: (r: RenglonDetalle) => string }) {
  const max = Math.max(1, ...filas.map((r) => r.piezas))
  return (
    <ul className="mt-3 space-y-2.5">
      {filas.map((r) => (
        <li key={r.nombre} className="min-w-0">
          <div className="grid grid-cols-[minmax(0,6.5rem)_1fr_auto] items-center gap-2 text-[13px]">
            <span className="truncate text-foreground" title={r.nombre}>{r.nombre}</span>
            <BarraPartes partes={r.partes} color={r.dueno ? RELLENO_DETALLE[r.dueno] : color} ancho={(r.piezas / max) * 100} />
            <span className="tabular-nums text-foreground">{firmado(-r.piezas)} pz</span>
          </div>
          <div className="mt-0.5 pl-0 text-[12px] tabular-nums text-muted-foreground sm:pl-[7rem]">{sub(r)} · {pct(r.piezas, total)}</div>
        </li>
      ))}
    </ul>
  )
}

/** Columnas por hora de planta. Con muchas horas los valores no caben: se nombra la más cara. */
function HorasDetalle({ horasFila, color }: { horasFila: HoraDetalle[]; color: string }) {
  const max = Math.max(1, ...horasFila.map((h) => h.piezas))
  const peor = horasFila.reduce((a, h) => (h.piezas > a.piezas ? h : a), horasFila[0]!)
  const conValor = horasFila.length <= 7
  const parciales = horasFila.filter((h) => h.parcialMin != null)
  return (
    <>
      <div className="mt-3 grid h-24 items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${horasFila.length}, minmax(0, 1fr))` }}>
        {horasFila.map((h) => (
          <div key={h.hora} className="flex h-full min-w-0 flex-col items-stretch justify-end gap-1" title={`${h.hora} h · ${firmado(-h.piezas)} pz`}>
            {conValor && <span className="text-center text-[12px] tabular-nums text-foreground">{h.piezas > 0 ? firmado(-h.piezas) : '0'}</span>}
            <div className="flex flex-col-reverse overflow-hidden rounded-t-[6px] rounded-b-[2px]" style={{ height: `${(h.piezas / max) * 56}px`, minHeight: h.piezas > 0 ? 3 : 0 }}>
              {h.partes && DUENOS.some((d) => (h.partes![d] ?? 0) > 0)
                ? DUENOS.filter((d) => (h.partes![d] ?? 0) > 0).map((d) => <i key={d} className="block" style={{ flex: h.partes![d], background: RELLENO_DETALLE[d] }} />)
                : <i className="block h-full" style={{ background: color }} />}
            </div>
            <span className="text-center text-[12px] tabular-nums text-muted-foreground">{h.hora}{h.parcialMin != null ? '*' : ''}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] tabular-nums text-muted-foreground">
        La hora más cara: {peor.hora} h, {firmado(-peor.piezas)} pz.
        {parciales.length ? ` * Hora incompleta: ${parciales.map((h) => `${h.hora} h (${h.parcialMin} min)`).join(', ')}.` : ''}
      </p>
    </>
  )
}

const SinDato = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 rounded-[10px] border border-dashed border-muted-foreground/30 px-3 py-2.5 text-[13px] text-muted-foreground">{children}</p>
)
const Nota = ({ children }: { children: ReactNode }) => <p className="mt-3 text-[12px] leading-snug text-muted-foreground">{children}</p>

/** El cuerpo de una fila abierta: pestañas Máquina · Causa · Hora. */
function DetalleFila({ fila, c, d, vista, onVista }: { fila: FilaAbrible; c: Cascada; d: DetalleCascada; vista: VistaDetalle; onVista: (v: VistaDetalle) => void }) {
  const cont = contenedorPlural(c.contenedor)
  const pasoVacio = c.contenedor === 'carro' ? 'el carro pasó vacío' : 'la silleta pasó vacía'
  const color = fila === 'vacias' ? 'var(--v2-ext)' : 'var(--v2-mant)'
  const total = fila === 'detenciones' ? d.responde.total - d.responde.micro - d.responde.vacias : fila === 'micro' ? d.responde.micro : d.responde.vacias
  const v = fila === 'detenciones' ? d.detenciones : fila === 'micro' ? d.micro : d.vacias
  const pestanas: Array<[VistaDetalle, string]> = [['maquina', 'Máquina'], ['causa', 'Causa'], ['hora', 'Hora']]
  let cuerpo: ReactNode = null
  if (vista === 'maquina') {
    cuerpo = v?.maquina?.length ? (
      <>
        <RenglonesDetalle filas={v.maquina} total={total} color={color} sub={(r) =>
          fila === 'vacias' ? (r.esperado != null ? `pide ${dec(r.esperado, 0)} pz/min` : 'sin objetivo')
            : `${r.minutos != null ? `${horas(r.minutos)} de máquina · ` : ''}${vecesTxt(r.veces ?? 0)}`} />
        <Nota>{fila === 'vacias'
          ? 'Repartido según lo que cada máquina se quedó bajo su esperado en los minutos que andaba.'
          : 'Repartido según el tiempo que cada máquina estuvo detenida.'}</Nota>
      </>
    ) : <SinDato>Sin dato por máquina en este turno.</SinDato>
  } else if (vista === 'causa') {
    if (fila === 'detenciones' && v?.causa?.length) {
      const sin = d.responde.sinImputar
      cuerpo = (
        <>
          <RenglonesDetalle filas={v.causa} total={total} color={color} sub={(r) =>
            [NOMBRE_DUENO[r.dueno ?? 'sin-imputar'], r.maquinas?.join(', '), r.veces ? vecesTxt(r.veces) : null].filter(Boolean).join(' · ')} />
          {sin > 0 && <Nota>{int(sin)} pz ({pct(sin, total)}) sin imputar: si nadie anota la causa, no se puede defender.</Nota>}
        </>
      )
    } else if (fila === 'micro' && d.micro) {
      const seg = d.micro.segundosPromedio
      cuerpo = (
        <>
          <RenglonesDetalle filas={d.micro.causa ?? []} total={total} color={color} sub={(r) =>
            [r.veces ? vecesTxt(r.veces) : null, seg != null ? `${int(seg)} s promedio` : null].filter(Boolean).join(' · ') || 'sin detalle'} />
          <Nota>Shoplogix las registra como «Microdetención», sin causa de origen. Se sabe la máquina, la hora y cuánto duran; el porqué, no.</Nota>
        </>
      )
    } else if (fila === 'vacias') {
      cuerpo = <SinDato>Sin dato de causa: Shoplogix no registra por qué {pasoVacio}. La línea andaba: no es tiempo de equipo detenido.</SinDato>
    } else cuerpo = <SinDato>Sin dato de causa en este turno.</SinDato>
  } else {
    cuerpo = v?.hora?.length ? <HorasDetalle horasFila={v.hora} color={color} /> : <SinDato>Sin dato por hora en este turno.</SinDato>
  }
  return (
    <div className="mt-3" onClick={(e) => e.stopPropagation()}>
      <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-muted-foreground/[0.12] p-0.5" role="tablist" aria-label={`Detalle por ${cont}`}>
        {pestanas.map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={vista === id}
            onClick={() => onVista(id)}
            className={`tap-44 rounded-[10px] py-1.5 text-[13px] transition-colors ${vista === id ? 'bg-card font-medium text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {cuerpo}
    </div>
  )
}

/** «Quién responde de las N»: el dato que separa a Mantención del resto. */
function QuienResponde({ d, c }: { d: DetalleCascada; c: Cascada }) {
  const r = d.responde
  const partes = [
    { k: 'Mantención', n: r.mantencion, fondo: 'var(--v2-mant)', op: 1 },
    { k: 'Externo', n: r.externo, fondo: 'var(--v2-ext)', op: 1 },
    { k: 'Sin imputar', n: r.sinImputar, fondo: RAYADO, op: 1 },
    { k: 'Micro', n: r.micro, fondo: 'var(--v2-mant)', op: 0.5 },
    { k: vaciasEtiqueta(c.contenedor), n: r.vacias, fondo: 'var(--v2-ext)', op: 0.45 },
  ].filter((x) => x.n > 0)
  if (!partes.length) return null
  return (
    <div className="v2-subtarjeta mt-4 rounded-[14px] p-3">
      <div className="text-[13px] tabular-nums text-muted-foreground">Quién responde de las {int(r.total)}</div>
      <div className="mt-2 flex h-2.5 gap-0.5 overflow-hidden rounded-full" role="img" aria-label={partes.map((x) => `${x.k} ${int(x.n)}`).join(', ')}>
        {partes.map((x) => <i key={x.k} className="block h-full" style={{ flex: x.n, background: x.fondo, opacity: x.op }} />)}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[12px] tabular-nums text-foreground">
        {partes.map((x) => (
          <span key={x.k} className="inline-flex items-center gap-1.5">
            <i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.fondo, opacity: x.op, border: x.fondo === RAYADO ? '1px solid var(--v2-gris)' : undefined }} />
            {x.k} {int(x.n)}
          </span>
        ))}
      </div>
    </div>
  )
}

/** «Dónde se fueron las piezas»: cascada horizontal; cada pérdida cuelga de lo que quedaba y se abre en su detalle. */
function CascadaV2({ c, d }: { c: Cascada; d: DetalleCascada | null }) {
  const [abierta, setAbierta] = useState<FilaAbrible | null>(null)
  const [vistas, setVistas] = useState<Record<FilaAbrible, VistaDetalle>>({ detenciones: 'maquina', micro: 'maquina', vacias: 'maquina' })
  let resto = c.capacidad
  const filas = c.pasos.map((paso) => {
    if (paso.clave === 'capacidad' || paso.clave === 'producido') return { paso, desde: 0, hasta: Math.abs(paso.piezas) }
    const hasta = resto
    resto = resto + paso.piezas
    return { paso, desde: resto, hasta }
  })
  const color = (k: string) => (k === 'capacidad' ? 'var(--v2-secundaria)' : k === 'producido' ? 'var(--v2-acento)' : k === 'vacias' ? 'var(--v2-ext)' : 'var(--v2-mant)')
  const info = (p: Cascada['pasos'][number]) => {
    if (p.clave === 'vacias') return 'andando, sin pieza'
    return [p.minutos != null ? `${horas(p.minutos)} de línea` : null, p.veces ? vecesTxt(p.veces) : null].filter(Boolean).join(' · ')
  }
  return (
    <>
      {d && <QuienResponde d={d} c={c} />}
      <ul className="mt-4 space-y-1">
        {filas.map(({ paso, desde, hasta }) => {
          const abrible = d != null && (paso.clave === 'detenciones' || paso.clave === 'micro' || paso.clave === 'vacias')
          const clave = paso.clave as FilaAbrible
          const ab = abrible && abierta === clave
          const alternar = () => setAbierta((a) => (a === clave ? null : clave))
          const cabeza = (
            <>
              <div className="flex items-baseline justify-between gap-3 text-[15px]">
                <span className="inline-flex min-w-0 items-center gap-1.5 text-foreground">
                  {abrible && <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${ab ? '' : '-rotate-90'}`} aria-hidden />}
                  <span className="truncate">{paso.etiqueta}</span>
                </span>
                <span className={`shrink-0 tabular-nums ${paso.piezas < 0 ? 'text-muted-foreground' : 'font-medium text-foreground'}`}>{paso.piezas < 0 ? firmado(paso.piezas) : int(paso.piezas)} pz</span>
              </div>
              <div className="relative mt-1.5 h-3 rounded-full bg-muted-foreground/[0.08]">
                <div className="absolute inset-y-0 rounded-full" style={{ left: `${(desde / c.capacidad) * 100}%`, width: `${Math.max(0.8, ((hasta - desde) / c.capacidad) * 100)}%`, background: color(paso.clave) }} />
              </div>
              {paso.piezas < 0 && !ab && info(paso) && <div className="mt-1 text-[12px] tabular-nums text-muted-foreground">{info(paso)}</div>}
            </>
          )
          return (
            <li key={paso.clave} className={`-mx-2.5 rounded-[14px] px-2.5 py-2 ${ab ? 'v2-subtarjeta' : ''}`}>
              {abrible ? (
                <button type="button" className="block w-full text-left" aria-expanded={ab} onClick={(e) => { e.stopPropagation(); alternar() }}>
                  {cabeza}
                </button>
              ) : cabeza}
              {ab && d && <DetalleFila fila={clave} c={c} d={d} vista={vistas[clave]} onVista={(v) => setVistas((x) => ({ ...x, [clave]: v }))} />}
            </li>
          )
        })}
      </ul>
      {d && !abierta && <p className="mt-2 text-[12px] text-muted-foreground">Toca una pérdida para ver máquina, causa y hora.</p>}
    </>
  )
}

/** Barra del tiempo del turno: produciendo / programado / recuperable. */
function TiempoV2({ t }: { t: NonNullable<MasDelTurno['tiempo']> }) {
  const partes = [
    { k: 'Produciendo', min: t.producingMin, color: 'var(--v2-acento)' },
    /* El punto de la leyenda en `--v2-gris` (75 %): el 40 % de `--v2-prog` daba ~1,5:1 sobre la tarjeta, bajo el 3:1 de un gráfico. */
    { k: (t.nMaquinas ?? 0) > 1 ? 'Detención programada, toda la línea' : 'Detención programada', min: t.plannedMin, color: 'var(--v2-gris)' },
    // Solo la línea ENTERA detenida: por eso es menos que «Tiempo perdido», que suma también las paradas de una máquina de N.
    { k: 'Línea entera detenida', min: t.recoverableMin, color: 'var(--v2-mant)' },
  ]
  const tot = Math.max(1, partes.reduce((a, x) => a + x.min, 0))
  return (
    <>
      <div className="mt-4 flex h-3 gap-1 overflow-hidden">
        {partes.filter((x) => x.min > 0).map((x) => <div key={x.k} className="h-full rounded-full" style={{ flex: x.min, background: x.color }} />)}
      </div>
      <ul className="mt-4 space-y-2">
        {partes.map((x) => (
          <li key={x.k} className="flex items-center justify-between gap-3 text-[15px]">
            <span className="inline-flex min-w-0 items-center gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: x.color }} /><span className="min-w-0 leading-snug" data-rotulo-tiempo>{x.k}</span></span>
            <span className="shrink-0 tabular-nums text-muted-foreground">{horas(x.min)} · {Math.round((x.min / tot) * 100)} %</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function MasDelTurnoV2({ mas, cerrado }: { mas: MasDelTurno; cerrado: boolean }) {
  const c = mas.cascada
  const t = mas.tiempo
  const comp = mas.comparado ?? []
  const maxComp = Math.max(1, ...comp.map((x) => x.piezas))
  const hoyComp = comp.find((x) => x.hoy)
  const otros = comp.filter((x) => !x.hoy)
  const mediaOtros = otros.length ? otros.reduce((a, x) => a + x.piezas, 0) / otros.length : null
  return (
    <div className="flex flex-col gap-3 lg:gap-4">
      <div className="px-1 pt-2">
        <h2 className="text-[22px] font-semibold tracking-tight lg:text-[26px]">Más del turno</h2>
        <p className="text-[15px] text-muted-foreground">Dónde se fueron las piezas y cómo se usó el tiempo</p>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {mas.cascadaMeta ? (
          <CascadaMetaV2 cascada={mas.cascadaMeta.cascada} detalle={mas.cascadaMeta.detalle} contenedor={mas.cascadaMeta.contenedor} />
        ) : c && (
          <Tarjeta icono={<Filter className={ic} />} titulo="Dónde se fueron las piezas" sub={`capacidad a ${dec(c.ritmoMaquina, 0)} pz/min · ${horas(c.minutosEnMarcha + c.minutosDetenida)}`}>
            <Cifra valor={int(c.perdido)} unidad="pz no hechas" chica />
            <Contexto tono="info" nota={`detenida ${int(c.perdidoParado)} · andando ${int(c.perdidoAndando)}`}>{Math.round(c.silletasLlenasPor100)} de cada 100 {contenedorPlural(c.contenedor)} con pieza</Contexto>
            <CascadaV2 c={c} d={mas.cascadaDetalle ?? null} />
          </Tarjeta>
        )}
        {t && (
          <Tarjeta icono={<Clock className={ic} />} titulo="Tiempo del turno" sub={`${horas(t.windowMin)} ${cerrado ? 'de turno' : 'transcurridos'}${cerrado && t.desde && t.hasta ? ` · ${hhmm(t.desde)} → ${hhmm(t.hasta)}` : ''}`}>
            <Cifra valor={`${Math.round((t.producingMin / Math.max(1, t.windowMin)) * 100)} %`} unidad="del tiempo produciendo" chica />
            <TiempoV2 t={t} />
          </Tarjeta>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
        {comp.length > 1 && (
          <Tarjeta icono={<CalendarRange className={ic} />} titulo="Comparado con otros días" sub={cerrado ? 'el mismo turno de otros días, completo' : 'el mismo turno de otros días, a esta misma hora'}>
            {hoyComp && mediaOtros != null && (
              <>
                <Cifra valor={firmado(hoyComp.piezas - mediaOtros)} unidad="pz vs el promedio" chica />
                <Contexto tono={hoyComp.piezas >= mediaOtros ? 'ok' : 'critical'}>hoy {int(hoyComp.piezas)} · promedio {int(mediaOtros)}</Contexto>
              </>
            )}
            <ul className="mt-4 space-y-3">
              {comp.map((x) => (
                <FilaBarra key={x.label + (x.hoy ? '-hoy' : '')} label={x.hoy ? 'Hoy' : x.label} valor={`${int(x.piezas)} pz`} frac={x.piezas / maxComp} color={x.hoy ? 'var(--v2-acento)' : 'var(--v2-secundaria)'} />
              ))}
            </ul>
          </Tarjeta>
        )}
      </div>
    </div>
  )
}
