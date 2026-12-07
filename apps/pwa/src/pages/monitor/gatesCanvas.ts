/** El dibujo de «Gates y P0»: cinta, bines y huella de 3 min (mockup aprobado, `docs/mockups/gates-en-vivo.html`, `dibA`). */
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { N_GATES } from './gatesPublicar'
import type { EstadoGates, GatesAbierto, PiezaSuelta } from './gatesVivo'

export interface ColoresGates { texto: string; gris: string; reja: string; acento: string; mant: string; ext: string; atento: string; mal: string }

/** Sobre este ancho van los rótulos completos (menos y «Industrial» se montan). */
const ANCHO_PC = 860
export const ALTO_CELULAR = 372
export const altoGates = (ancho: number): number => (ancho >= ANCHO_PC ? 484 : ALTO_CELULAR)

const HUELLA_MS = 180_000
const MIN = 60_000
/** Cuánto viaja la pieza por la cinta y cuánto cae. */
const VIAJE_MS = 1600
const CAIDA_MS = 900
const FUENTE = '-apple-system, "SF Pro Text", "Segoe UI", system-ui, sans-serif'

/** «8-10 lb» → «8-10»; «12-UP lb» → «12+». */
const calibreCorto = (c: string) => c.replace(/\s*lb$/i, '').replace(/-UP$/i, '+')
const calidadCorta = (q: string) => q.replace(/^calidad\s*/i, '').charAt(0).toUpperCase()
const calidadLarga = (q: string) => q.replace(/^CALIDAD\s*/i, 'Calidad ')

export function dibujarGates(x: CanvasRenderingContext2D, W: number, a: GatesAbierto, s: EstadoGates, tMs: number, C: ColoresGates, op: { caida: boolean }): void {
  const pc = W >= ANCHO_PC
  const izq = pc ? 58 : 0
  const cw = (W - izq) / 13.9
  const centro = (g: number) => (g ? izq + cw * (g - 0.5) : izq + cw * 13.15)
  const ancho = (g: number) => (g ? cw : cw * 1.5) - (pc ? 10 : 3)
  const yCinta = 12
  const yBin = pc ? 92 : 72
  const hBin = pc ? 96 : 74
  const yH = yBin + hBin + 14
  const hH = pc ? 180 : 132
  const rad = pc ? 10 : 5
  const r = pc ? 5 : 3.3
  const caja = (cx: number, y: number, w: number, h: number) => { x.beginPath(); x.roundRect(cx - w / 2, y, w, h, rad); x.fill() }
  const letra = (px: number, peso = 400) => { x.font = `${peso} ${px}px ${FUENTE}` }
  const punto = (p: PiezaSuelta, px: number, py: number) => {
    const mant = p.dueno === 'mantencion'
    x.fillStyle = p.g ? C.acento : mant ? C.mant : C.ext
    x.beginPath()
    if (!p.g && mant) x.roundRect(px - r, py - r, 2 * r, 2 * r, 1.5)
    else x.arc(px, py, r, 0, 7)
    x.fill()
  }
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  x.fillStyle = C.reja
  x.beginPath()
  x.roundRect(izq, yCinta - 3, W - izq, 6, 3)
  x.fill()

  for (let g = 0; g < N_GATES; g++) {
    const cx = centro(g)
    const w = ancho(g)
    const q = s.gates[g]!
    const muda = s.mudas.some((m) => m.g === g)
    x.fillStyle = C.reja
    caja(cx, yH, w, hH)
    if (muda) {
      x.globalAlpha = 0.28
      x.fillStyle = C.atento
      caja(cx, yBin - 24, w, yH + hH - yBin + 24)
      x.globalAlpha = 1
      x.fillStyle = C.reja
    }
    caja(cx, yBin, w, hBin)
    const lleno = g && q.meta ? Math.min(1, q.bin / q.meta) : 0
    if (lleno > 0.02) {
      x.save()
      x.beginPath()
      x.roundRect(cx - w / 2, yBin, w, hBin, rad)
      x.clip()
      x.globalAlpha = 0.42
      x.fillStyle = C.acento
      x.fillRect(cx - w / 2, yBin + hBin * (1 - lleno), w, hBin * lleno)
      x.restore()
    }
    x.fillStyle = C.texto
    letra(pc ? 20 : 13, 600)
    x.fillText(milesPunto(g ? q.bin : s.p0.turno), cx, yBin + hBin - (pc ? 26 : 8))
    if (pc) {
      x.fillStyle = C.texto
      letra(13)
      x.fillText(g ? (q.meta ? `de ${q.meta}` : 'piezas') : 'en el turno', cx, yBin + hBin - 9)
    }
    let y = yH + hH + (pc ? 24 : 17)
    x.fillStyle = C.texto
    letra(pc ? 17 : 12, 600)
    x.fillText(g ? `${pc ? 'G' : ''}${g}` : 'P0', cx, y)
    y += pc ? 20 : 15
    letra(pc ? 13 : 11)
    x.fillStyle = C.gris
    if (g === 0) x.fillText('rechazo', cx, y, cw * 1.6)
    else if (q.calibre) {
      const c = calibreCorto(q.calibre)
      x.fillText(pc ? `${c} lb` : c, cx, y, cw - 3)
      x.fillText(pc ? calidadLarga(q.calidad ?? '') : calidadCorta(q.calidad ?? ''), cx, y + (pc ? 17 : 14), cw - 3)
    }
    y += pc ? 44 : 34
    x.fillStyle = muda ? C.mal : C.texto
    letra(pc ? 17 : 12, 600)
    x.fillText(!pc && q.pzMin >= 9.95 ? String(Math.round(q.pzMin)) : coma1(q.pzMin), cx, y)
  }
  if (pc) {
    x.textAlign = 'left'
    letra(13)
    x.fillStyle = C.gris
    const rotulos: Array<[string, number]> = [['cinta', yCinta + 4], ['piezas', yBin + 22], ['desde el', yBin + 40], ['último', yBin + 58], ['cierre', yBin + 76], ['ahora', yH + 14], ['1 min', yH + hH / 3 + 4], ['2 min', yH + (hH * 2) / 3 + 4], ['3 min', yH + hH - 4], ['pz/min', yH + hH + 88]]
    for (const [t, y] of rotulos) x.fillText(t, 0, y)
    x.textAlign = 'center'
  }

  // Donde no hay piezas sueltas (recién abierta): un bloque por minuto, más cargado con más piezas.
  const yDe = (t: number) => yH + 3 + ((tMs - t) / HUELLA_MS) * (hH - 6)
  const t0 = a.pub.t0Min * MIN
  for (let m = Math.max(0, Math.floor((tMs - HUELLA_MS - t0) / MIN)); m < a.pub.min; m++) {
    const ini = t0 + m * MIN
    const desde = Math.max(ini, tMs - HUELLA_MS)
    const hasta = Math.min(ini + MIN, a.cubreMs, tMs)
    if (hasta - desde < 2000) continue
    for (let g = 0; g < N_GATES; g++) {
      let n = a.n[g]![m] ?? 0
      for (const p of a.piezas) if (p.g === g && !p.cierre && p.t >= ini && p.t < ini + MIN) n--
      if (n <= 0) continue
      const w = ancho(g) - (pc ? 12 : 4)
      const alto = yDe(desde) - yDe(hasta) - 2
      x.globalAlpha = 0.2 + 0.4 * Math.min(1, n / 15)
      x.fillStyle = g ? C.acento : C.ext
      x.fillRect(centro(g) - w / 2, yDe(hasta) + 1, w, Math.max(1, alto))
      x.globalAlpha = 1
      if (alto >= 14) {
        x.fillStyle = C.texto
        letra(11)
        x.fillText(String(n), centro(g), yDe(hasta) + alto / 2 + 5)
      }
    }
  }

  a.piezas.forEach((p) => {
    const dt = tMs - p.t
    if (dt >= HUELLA_MS || dt < -VIAJE_MS) return
    const cx = centro(p.g)
    if (p.cierre) {
      if (dt >= 0) { x.fillStyle = C.gris; x.fillRect(cx - ancho(p.g) / 2, yDe(p.t) - 1, ancho(p.g), 2) }
      return
    }
    if (dt < 0) {
      if (op.caida) punto(p, izq + (cx - izq) * (1 + dt / VIAJE_MS), yCinta)
      return
    }
    if (op.caida && dt < CAIDA_MS) {
      const q = dt / CAIDA_MS
      punto(p, cx, yCinta + (yBin + 8 - yCinta) * q * q)
    }
    const j = (((p.t / 1000) * 7 + p.g) % 3) - 1
    punto(p, cx + j * (pc ? ancho(p.g) * 0.2 : 2), yDe(p.t))
  })
}
