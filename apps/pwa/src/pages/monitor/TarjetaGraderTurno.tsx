/**
 * Tarjeta «Grader» de «El turno» del monitor de Eviscerado (propuesta A aprobada por Orel el 05-12): el P0 junto a
 * quién actúa (Mantención o seteo), el peso, la salida en toneladas y el calibre. Se lee del resumen que el servidor
 * copia al documento público (`live.grader`, ver `functions/graderPublico.js`): funciona en el enlace SIN sesión.
 * Sin resumen (sin lector o sin piezas) no se dibuja.
 */
import { Gauge } from 'lucide-react'
import { DEFAULT_P0_CRITICAL_PCT } from '@/services/grader/graderP0Thresholds'
import { dec1 } from '@/utils/formatoNumeros'
import type { ResumenGraderPublico } from './resumenGraderPublico'
import { Tarjeta } from './TarjetaVivo'

const nf = new Intl.NumberFormat('es-CL')
const dec = (n: number, d: number) => n.toLocaleString('es-CL', { minimumFractionDigits: d, maximumFractionDigits: d })
/** Opacidad de cada tramo de la barra de calibre (el primero es el de más salida). */
const OPACIDAD = [1, 0.62, 0.38, 0.2]

function Dato({ k, v, sub }: { k: string; v: string; sub: string }) {
  return (
    <div className="min-w-0">
      <p className="text-footnote text-muted-foreground">{k}</p>
      <p className="text-title2 font-semibold tabular-nums">{v}</p>
      <p className="truncate text-footnote text-muted-foreground tabular-nums">{sub}</p>
    </div>
  )
}

function Fila({ k, nota, v }: { k: string; nota: string; v: string }) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3 border-t border-border/60 py-1.5">
      <span className="flex min-w-0 flex-col">
        <span className="text-footnote font-medium text-foreground">{k}</span>
        <span className="text-footnote text-muted-foreground">{nota}</span>
      </span>
      <b className="shrink-0 text-footnote font-semibold tabular-nums">{v}</b>
    </div>
  )
}

export function TarjetaGraderTurno({ g }: { g: ResumenGraderPublico | null | undefined }) {
  if (!g) return null
  const pctDe = (pz: number) => (g.piezas > 0 ? (pz / g.piezas) * 100 : 0)
  // Con Puerta 0 exacta el reparto es medido; sin ella, estimado por el seteo.
  const estimado = g.g0 > 0 && (g.exactoPct ?? 0) < 100
  const rotuloEstimado = estimado ? ' · estimado' : ''
  const tramos = [...g.calibres.map((c) => ({ rotulo: `${c.calibre.replace(/ lb$/, '')} lb`, pct: c.pct })), ...(g.otrosPct >= 0.5 ? [{ rotulo: 'otros', pct: g.otrosPct }] : [])]
  return (
    <Tarjeta icono={<Gauge className="h-[18px] w-[18px]" />} titulo="Grader" sub={`leído hasta ${g.ultima}`}>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <Dato k="A Puerta 0" v={g.p0Pct === null ? '—' : `${dec1(g.p0Pct)} %`} sub={`límite ${dec1(DEFAULT_P0_CRITICAL_PCT)} %`} />
        <Dato k="Peso medio" v={g.pesoMedioKg === null ? '—' : `${dec(g.pesoMedioKg, 2)} kg`} sub="por pieza" />
        <Dato k="Salida" v={`${dec1(g.kgSalida / 1000)} t`} sub={`${nf.format(g.piezasSalida)} pz · gates 1 a 12`} />
      </div>
      {g.g0 > 0 && (
        <div className="mt-2">
          <Fila k="P0 por Mantención" nota={`sin lectura de fotocélula${rotuloEstimado}`} v={`${nf.format(g.mantencionPz)} pz · ${dec(pctDe(g.mantencionPz), 2)} %`} />
          <Fila k="P0 por seteo" nota={`falta gate de calibre o calidad${rotuloEstimado}`} v={`${nf.format(g.seteoPz)} pz · ${dec(pctDe(g.seteoPz), 2)} %`} />
          {g.sinRepartoPz > 0 && <Fila k="P0 sin peso" nota="no se puede repartir" v={`${nf.format(g.sinRepartoPz)} pz`} />}
        </div>
      )}
      {tramos.length > 0 && (
        <div className="mt-2 border-t border-border/60 pt-3">
          <div className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Calibre: ${tramos.map((t) => `${t.rotulo} ${Math.round(t.pct)} %`).join(', ')}`}>
            {tramos.map((t, i) => (
              <i key={t.rotulo} className="block h-full bg-primary" style={{ width: `${t.pct}%`, opacity: OPACIDAD[i] ?? 0.2 }} />
            ))}
          </div>
          <p className="mt-2 flex flex-wrap gap-x-3 text-footnote text-muted-foreground tabular-nums">
            {tramos.map((t) => (
              <span key={t.rotulo}><b className="font-medium text-foreground">{t.rotulo}</b> {Math.round(t.pct)} %</span>
            ))}
          </p>
        </div>
      )}
      {g.lote && <Fila k="Lote" nota="en curso" v={g.lote} />}
    </Tarjeta>
  )
}
