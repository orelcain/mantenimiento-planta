/** El dibujo de «Gates y P0»: cinta, caja chica que se llena y huella de 3 min de las 12 gates, siempre del mismo ancho. P0 va en su subtarjeta (Orel, 07-12). */
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { N_GATES } from './gatesPublicar'
import type { EstadoGates, GatesAbierto } from './gatesVivo'

export interface ColoresGates { texto: string; gris: string; reja: string; acento: string; atento: string; mal: string }

/** Sobre este ancho van los rótulos completos (menos y «Industrial» se montan). */
const ANCHO_PC = 860
/** En una pantalla, con rótulos de 11 px y la columna de la izquierda más angosta, alcanza con esto. */
const ANCHO_PC_UNA = 640
export const esAnchoPc = (ancho: number, una = false): boolean => ancho >= (una ? ANCHO_PC_UNA : ANCHO_PC)
/** `una` = en una pantalla de PC; `apretada` = además, con menos alto (`unaPantalla.ts`). */
export type TalleGates = 'normal' | 'una' | 'apretada'
/** La fila de la cinta, solo con movimiento. */
const ALTO_CINTA = 26
/** Lotes que se dibujan; con uno solo basta su fila. */
const LOTES_VISTOS = 3
export interface FilaTotal { rotulo: string; n: number[] }
/** Piezas a gates: la fila del turno y una por lote (con un solo lote, una fila). Índice 0 = P0, no se dibuja. */
export function filasTotales(s: EstadoGates, soloTurno = false): FilaTotal[] {
  const turno = { rotulo: 'Turno', n: s.totales }
  return soloTurno || s.lotes.length < 2 ? [turno] : [turno, ...s.lotes.slice(0, LOTES_VISTOS).map((l) => ({ rotulo: l.lote || 'sin lote', n: l.n }))]
}
/** La columna de rótulos de la izquierda (PC): cabe un lote y su total. */
const IZQ_PC = 128
const IZQ_ESTRECHA = 92
/** En una pantalla estrecha: solo el total del turno (los lotes van en su subtarjeta). */
export const soloFilaTurno = (ancho: number, talle: TalleGates): boolean => talle === 'apretada' || (talle === 'una' && ancho < ANCHO_PC)
const ALTO_FILA_PC = 20
const ALTO_FILA_CEL = 32
const ALTO_FILA_UNA = 17
export const altoGates = (ancho: number, cinta: boolean, filas = 1, talle: TalleGates = 'normal'): number =>
  (talle !== 'normal' && esAnchoPc(ancho, true) ? (talle === 'apretada' ? 121 : 153) + filas * ALTO_FILA_UNA : esAnchoPc(ancho) ? 216 + filas * ALTO_FILA_PC : 190 + filas * ALTO_FILA_CEL) + (cinta ? ALTO_CINTA : 0)

const HUELLA_MS = 180_000
const MIN = 60_000
/** Cuánto viaja la pieza por la cinta, cuánto cae y cuánto dura su «+1». */
const VIAJE_MS = 1600
const CAIDA_MS = 900
const MAS_MS = 800
/** Sin cierres repetidos no se sabe con cuántas cierra: la caja se llena contra esto, en tono claro. */
export const BIN_SUPUESTO = 130
const FUENTE = '-apple-system, "SF Pro Text", "Segoe UI", system-ui, sans-serif'

/** «8-10 lb» → «8-10»; «12-UP lb» → «12+». */
export const calibreCorto = (c: string) => c.replace(/\s*lb$/i, '').replace(/-UP$/i, '+')
const calidadCorta = (q: string) => q.replace(/^calidad\s*/i, '').charAt(0).toUpperCase()
export const calidadLarga = (q: string) => q.replace(/^CALIDAD\s*/i, 'Calidad ')

/** Sin piezas en la huella (3 min) y sin aviso: sus cifras van en gris. */
export const gateSinPiezas = (s: EstadoGates, g: number): boolean => g > 0 && s.gates[g]!.pzMin === 0 && !s.mudas.some((m) => m.g === g)

/** Cuánto va llena cada caja; se mueve de a poco entre cuadros. */
export function suavizarGates(previo: number[] | null, s: EstadoGates, paso: number): number[] {
  const lleno = s.gates.map((q, g) => (g ? Math.min(1, q.bin / (q.meta ?? BIN_SUPUESTO)) : 0))
  return !previo || paso >= 1 ? lleno : lleno.map((x, i) => previo[i]! + (x - previo[i]!) * paso)
}

const columnaIzq = (W: number, una: boolean): number => (!esAnchoPc(W, una) ? 0 : W < ANCHO_PC ? IZQ_ESTRECHA : IZQ_PC)
/** Centro y ancho de las gates 1 a 12 (el índice 0, P0, no tiene columna): todas iguales, reciban o no. */
export function columnasGates(W: number, una = false): Array<{ cx: number; w: number } | null> {
  const pc = esAnchoPc(W, una)
  const izq = columnaIzq(W, una)
  const aire = !pc ? 3 : W < ANCHO_PC ? 5 : 8
  const n = N_GATES - 1
  const w = (W - izq - aire * (n - 1)) / n
  return [null, ...Array.from({ length: n }, (_, i) => ({ cx: izq + i * (w + aire) + w / 2, w }))]
}

export interface OpcionesGates { talle?: TalleGates; caida: boolean; cinta: boolean; lleno: readonly number[]; /** Primer rótulo del eje: «ahora» o la hora de los datos. */ ahora: string; atrasada: boolean }

export function dibujarGates(x: CanvasRenderingContext2D, W: number, a: GatesAbierto, s: EstadoGates, tMs: number, C: ColoresGates, op: OpcionesGates): void {
  const talle = op.talle ?? 'normal'
  const pc = esAnchoPc(W, talle !== 'normal')
  const una = pc && talle !== 'normal'
  /** Los rótulos de una columna estrecha: «Industrial» cabe a 11 px. */
  const chica = pc && W >= ANCHO_PC ? 13 : 11
  const filaPc = una ? ALTO_FILA_UNA : ALTO_FILA_PC
  const izq = columnaIzq(W, talle !== 'normal')
  const col = columnasGates(W, talle !== 'normal')
  const yCinta = 8
  const yBin = op.cinta ? ALTO_CINTA : 0
  const hBin = una ? (talle === 'apretada' ? 34 : 38) : pc ? 44 : 38
  const yH = yBin + hBin + 5
  const hH = una ? (talle === 'apretada' ? 26 : 54) : pc ? 104 : 96
  const rad = pc ? 10 : 5
  const r = pc ? 3.5 : 2.6
  const caja = (cx: number, y: number, w: number, h: number) => { x.beginPath(); x.roundRect(cx - w / 2, y, w, h, Math.min(rad, w / 2)); x.fill() }
  const letra = (px: number, peso = 400) => { x.font = `${peso} ${px}px ${FUENTE}` }
  const punto = (px: number, py: number, rr = r) => {
    x.fillStyle = C.acento
    x.beginPath()
    x.arc(px, py, rr, 0, 7)
    x.fill()
  }
  x.textAlign = 'center'
  x.textBaseline = 'alphabetic'
  if (op.cinta) {
    x.fillStyle = C.reja
    x.beginPath()
    x.roundRect(izq, yCinta - 3, W - izq, 6, 3)
    x.fill()
  }

  for (let g = 1; g < N_GATES; g++) {
    const { cx, w } = col[g]!
    const q = s.gates[g]!
    const muda = s.mudas.some((m) => m.g === g)
    const callada = gateSinPiezas(s, g)
    x.fillStyle = C.reja
    caja(cx, yH, w, hH)
    caja(cx, yBin, w, hBin)
    if (muda) {
      x.globalAlpha = 0.28
      x.fillStyle = C.atento
      caja(cx, yBin, w, hBin)
      caja(cx, yH, w, hH)
      x.globalAlpha = 1
    }
    const lleno = op.lleno[g]!
    if (lleno > 0.005) {
      x.save()
      x.beginPath()
      x.roundRect(cx - w / 2, yBin, w, hBin, Math.min(rad, w / 2))
      x.clip()
      x.globalAlpha = q.meta ? 0.42 : 0.18
      x.fillStyle = C.acento
      x.fillRect(cx - w / 2, yBin + hBin * (1 - lleno), w, hBin * lleno)
      x.restore()
    }

    // Nombre y piezas desde el último cierre.
    x.fillStyle = callada ? C.gris : C.texto
    letra(pc ? 15 : 13, 600)
    x.fillText(`${pc ? 'G' : ''}${g}`, cx, yBin + (talle === 'apretada' && una ? 15 : una ? 16 : pc ? 18 : 16), w)
    letra(pc ? (W >= ANCHO_PC ? 13 : 12) : 12)
    x.fillText(`${milesPunto(q.bin)}${pc && q.meta ? `/${q.meta}` : ''}`, cx, yBin + (talle === 'apretada' && una ? 29 : una ? 32 : pc ? 36 : 32), w)

    let y = yH + hH + (una ? 16 : pc ? 20 : 16)
    x.fillStyle = muda ? C.mal : callada ? C.gris : C.texto
    letra(pc ? 15 : 12, 600)
    x.fillText(!pc && q.pzMin >= 9.95 ? String(Math.round(q.pzMin)) : coma1(q.pzMin), cx, y, w + 2)
    y += una ? 16 : pc ? 18 : 15
    letra(chica)
    x.fillStyle = C.gris
    if (q.calibre) {
      const c = calibreCorto(q.calibre)
      x.fillText(pc ? `${c} lb` : c, cx, y, w + 2)
      x.fillText(pc ? calidadLarga(q.calidad ?? '') : calidadCorta(q.calidad ?? ''), cx, y + (una ? 15 : pc ? 16 : 14), w + 2)
    }
  }
  if (pc) {
    x.textAlign = 'left'
    letra(chica)
    x.fillStyle = C.gris
    const rotulos: Array<[string, number]> = [[op.ahora, yH + 11], ...(una ? [] : [['1 min', yH + hH / 3 + 4], ['2 min', yH + (hH * 2) / 3 + 4]] as Array<[string, number]>), ['3 min', yH + hH - 2], ['pz/min', yH + hH + (una ? 16 : 20)]]
    for (const [t, y] of rotulos) x.fillText(t, 0, y)
    x.textAlign = 'center'
  }

  // Totales del turno y por lote, bajo cada gate.
  const yTot = yH + hH + (una ? 53 : pc ? 61 : 51)
  filasTotales(s, soloFilaTurno(W, talle)).forEach((f, i) => {
    const total = milesPunto(f.n.slice(1).reduce((t, n) => t + n, 0))
    const y = yTot + (i + 1) * (pc ? filaPc : ALTO_FILA_CEL) - (pc ? 4 : 2)
    const yRot = pc ? y : y - 14
    x.fillStyle = C.reja
    x.fillRect(0, yRot - (una ? 13 : pc ? 15 : 13), W, 1)
    x.fillStyle = C.gris
    letra(pc ? 13 : 11)
    x.textAlign = 'left'
    x.fillText(f.rotulo, 0, yRot)
    x.fillStyle = C.texto
    letra(pc ? 13 : 11, 600)
    x.textAlign = 'right'
    x.fillText(total, pc ? izq - 10 : W, yRot)
    x.textAlign = 'center'
    f.n.forEach((n, g) => {
      const c = col[g]
      if (!c) return
      x.fillStyle = n ? C.texto : C.gris
      letra(pc ? 13 : 11, 600)
      x.fillText(milesPunto(n), c.cx, y, c.w + 2)
    })
  })

  if (op.atrasada) x.globalAlpha = 0.5
  const opaco = x.globalAlpha
  // Donde no hay piezas sueltas (recién abierta): un bloque por minuto, más cargado con más piezas.
  const yDe = (t: number) => yH + 4 + ((tMs - t) / HUELLA_MS) * (hH - 8)
  const t0 = a.pub.t0Min * MIN
  for (let m = Math.max(0, Math.floor((tMs - HUELLA_MS - t0) / MIN)); m < a.pub.min; m++) {
    const ini = t0 + m * MIN
    const desde = Math.max(ini, tMs - HUELLA_MS)
    const hasta = Math.min(ini + MIN, a.cubreMs, tMs)
    if (hasta - desde < 2000) continue
    for (let g = 1; g < N_GATES; g++) {
      let n = a.n[g]![m] ?? 0
      for (const p of a.piezas) if (p.g === g && !p.cierre && p.t >= ini && p.t < ini + MIN) n--
      if (n <= 0) continue
      const w = Math.max(4, col[g]!.w - (pc ? 12 : 4))
      const alto = yDe(desde) - yDe(hasta) - 2
      x.globalAlpha = (0.2 + 0.4 * Math.min(1, n / 15)) * opaco
      x.fillStyle = C.acento
      x.fillRect(col[g]!.cx - w / 2, yDe(hasta) + 1, w, Math.max(1, alto))
      x.globalAlpha = opaco
      if (alto >= 14) {
        x.fillStyle = C.texto
        letra(11)
        x.fillText(String(n), col[g]!.cx, yDe(hasta) + alto / 2 + 4)
      }
    }
  }

  const mas = new Map<number, { n: number; dt: number }>()
  a.piezas.forEach((p) => {
    const dt = tMs - p.t
    if (dt >= HUELLA_MS || dt < -VIAJE_MS) return
    const c = col[p.g]
    if (!c) return
    const { cx, w } = c
    if (p.cierre) {
      if (dt >= 0) { x.fillStyle = C.gris; x.fillRect(cx - w / 2, yDe(p.t) - 1, w, 2) }
      return
    }
    if (dt < 0) {
      if (op.caida) punto(izq + (cx - izq) * (1 + dt / VIAJE_MS), yCinta, r + 1)
      return
    }
    if (op.caida && dt < CAIDA_MS) {
      const q = dt / CAIDA_MS
      punto(cx, yCinta + (yBin + hBin / 2 - yCinta) * q * q, r + 1)
    }
    if (op.caida && dt >= CAIDA_MS && dt < CAIDA_MS + MAS_MS) {
      const v = mas.get(p.g)
      mas.set(p.g, { n: (v?.n ?? 0) + 1, dt: Math.min(v?.dt ?? Infinity, dt - CAIDA_MS) })
    }
    const j = (((p.t / 1000) * 7 + p.g) % 3) - 1
    punto(cx + j * w * (pc ? 0.22 : 0.26), yDe(p.t))
  })
  x.globalAlpha = 1
  mas.forEach(({ n, dt }, g) => {
    const { cx, w } = col[g]!
    x.globalAlpha = 1 - dt / MAS_MS
    x.fillStyle = C.acento
    letra(pc ? 13 : 11, 600)
    x.textAlign = 'right'
    x.fillText(`+${n}`, cx + w / 2, yBin - 2 - (dt / MAS_MS) * 6)
  })
  x.globalAlpha = 1
  x.textAlign = 'center'
}
