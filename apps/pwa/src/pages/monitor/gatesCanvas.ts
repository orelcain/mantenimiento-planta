/** El dibujo de «Gates y P0»: cinta, caja chica que se llena y huella de 3 min (opción A de `docs/mockups/gates-p0-compacta.html`). */
import { coma1, milesPunto } from '@/services/grader/espejo/alertasGrader'
import { N_GATES } from './gatesPublicar'
import type { EstadoGates, GatesAbierto, PiezaSuelta } from './gatesVivo'

export interface ColoresGates { texto: string; gris: string; reja: string; acento: string; mant: string; ext: string; atento: string; mal: string }

/** Sobre este ancho van los rótulos completos (menos y «Industrial» se montan). */
const ANCHO_PC = 860
export const esAnchoPc = (ancho: number): boolean => ancho >= ANCHO_PC
/** La fila de la cinta, solo con movimiento. */
const ALTO_CINTA = 26
/** Lotes que se dibujan; con uno solo basta su fila. */
const LOTES_VISTOS = 3
export interface FilaTotal { rotulo: string; n: number[] }
/** La fila del turno y una por lote (con un solo lote, una fila). */
export function filasTotales(s: EstadoGates): FilaTotal[] {
  const turno = { rotulo: s.lotes.length === 1 && s.lotes[0]!.lote ? s.lotes[0]!.lote : 'Turno', n: s.totales }
  return s.lotes.length < 2 ? [turno] : [turno, ...s.lotes.slice(0, LOTES_VISTOS).map((l) => ({ rotulo: l.lote || 'sin lote', n: l.n }))]
}
/** La columna de rótulos de la izquierda (PC): cabe un lote y su total. */
const IZQ_PC = 128
const ALTO_FILA_PC = 20
const ALTO_FILA_CEL = 32
export const altoGates = (ancho: number, cinta: boolean, filas = 1): number =>
  (esAnchoPc(ancho) ? 188 + filas * ALTO_FILA_PC : 190 + filas * ALTO_FILA_CEL) + (cinta ? ALTO_CINTA : 0)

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
const calibreCorto = (c: string) => c.replace(/\s*lb$/i, '').replace(/-UP$/i, '+')
const calidadCorta = (q: string) => q.replace(/^calidad\s*/i, '').charAt(0).toUpperCase()
const calidadLarga = (q: string) => q.replace(/^CALIDAD\s*/i, 'Calidad ')

/** Sin piezas en la huella (3 min) y sin aviso: va angosta. La que dejó de recibir nunca se angosta. */
export const gateAngosta = (s: EstadoGates, g: number): boolean => g > 0 && s.gates[g]!.pzMin === 0 && !s.mudas.some((m) => m.g === g)

/** Lo que se mueve de a poco entre cuadros: 1 = ancha, 0 = angosta; y cuánto va llena cada caja. */
export interface SuaveGates { abre: number[]; lleno: number[] }
export function suavizarGates(previo: SuaveGates | null, s: EstadoGates, paso: number): SuaveGates {
  const abre = s.gates.map((_, g) => (gateAngosta(s, g) ? 0 : 1))
  const lleno = s.gates.map((q, g) => (g ? Math.min(1, q.bin / (q.meta ?? BIN_SUPUESTO)) : 0))
  if (!previo || paso >= 1) return { abre, lleno }
  const va = (a: number[], b: number[]) => b.map((x, i) => a[i]! + (x - a[i]!) * paso)
  return { abre: va(previo.abre, abre), lleno: va(previo.lleno, lleno) }
}

/** Centro y ancho de cada columna (índice 0 = P0, al final): las anchas se reparten lo que dejan las angostas. */
export function columnasGates(W: number, abre: readonly number[]): Array<{ cx: number; w: number }> {
  const pc = esAnchoPc(W)
  const izq = pc ? IZQ_PC : 0
  const aire = pc ? 8 : 3
  const fijo = pc ? 40 : 18
  const antesP0 = pc ? 14 : 3
  const orden = [...Array.from({ length: N_GATES - 1 }, (_, i) => i + 1), 0]
  const peso = (g: number) => (g ? abre[g]! : 1.3)
  const base = (g: number) => (g ? fijo * (1 - abre[g]!) : 0)
  const suma = (f: (g: number) => number) => orden.reduce((t, g) => t + f(g), 0)
  const unidad = (W - izq - aire * (orden.length - 1) - antesP0 - suma(base)) / suma(peso)
  const out: Array<{ cx: number; w: number }> = []
  let x = izq
  for (const g of orden) {
    if (g === 0) x += antesP0
    const w = base(g) + unidad * peso(g)
    out[g] = { cx: x + w / 2, w }
    x += w + aire
  }
  return out
}

export interface OpcionesGates { caida: boolean; cinta: boolean; suave: SuaveGates; /** Primer rótulo del eje: «ahora» o la hora de los datos. */ ahora: string; atrasada: boolean }

export function dibujarGates(x: CanvasRenderingContext2D, W: number, a: GatesAbierto, s: EstadoGates, tMs: number, C: ColoresGates, op: OpcionesGates): void {
  const pc = esAnchoPc(W)
  const izq = pc ? IZQ_PC : 0
  const col = columnasGates(W, op.suave.abre)
  const yCinta = 8
  const yBin = op.cinta ? ALTO_CINTA : 0
  const hBin = pc ? 32 : 38
  const yH = yBin + hBin + 5
  const hH = pc ? 104 : 96
  const rad = pc ? 10 : 5
  const r = pc ? 3.5 : 2.6
  const caja = (cx: number, y: number, w: number, h: number) => { x.beginPath(); x.roundRect(cx - w / 2, y, w, h, Math.min(rad, w / 2)); x.fill() }
  const letra = (px: number, peso = 400) => { x.font = `${peso} ${px}px ${FUENTE}` }
  const punto = (p: PiezaSuelta, px: number, py: number, rr = r) => {
    const mant = p.dueno === 'mantencion'
    x.fillStyle = p.g ? C.acento : mant ? C.mant : C.ext
    x.beginPath()
    if (!p.g && mant) x.roundRect(px - rr, py - rr, 2 * rr, 2 * rr, 1.5)
    else x.arc(px, py, rr, 0, 7)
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

  for (let g = 0; g < N_GATES; g++) {
    const { cx, w } = col[g]!
    const q = s.gates[g]!
    const muda = s.mudas.some((m) => m.g === g)
    const angosta = op.suave.abre[g]! < 0.5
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
    const lleno = op.suave.lleno[g]!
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

    // Nombre y piezas desde el último cierre (P0: las del turno).
    const nombre = g ? `${pc ? 'G' : ''}${g}` : 'P0'
    const n = milesPunto(g ? q.bin : s.p0.turno)
    if (pc && !angosta) {
      const meta = g && q.meta ? `/${q.meta}` : ''
      letra(17, 600)
      const a1 = x.measureText(nombre).width
      letra(15)
      const a2 = x.measureText(n).width
      letra(13)
      const a3 = meta ? x.measureText(meta).width : 0
      let tx = cx - (a1 + 6 + a2 + a3) / 2
      const ty = yBin + 22
      x.textAlign = 'left'
      x.fillStyle = C.texto
      letra(17, 600)
      x.fillText(nombre, tx, ty)
      tx += a1 + 6
      letra(15)
      x.fillText(n, tx, ty)
      letra(13)
      x.fillStyle = C.texto
      if (meta) x.fillText(meta, tx + a2, ty)
      x.textAlign = 'center'
    } else {
      x.fillStyle = angosta ? C.gris : C.texto
      letra(13, angosta ? 400 : 600)
      x.fillText(nombre, cx, yBin + (pc ? 14 : 16), w)
      if (!angosta || q.bin > 0) {
        letra(pc ? 13 : 12)
        x.fillStyle = C.texto
        x.fillText(n, cx, yBin + (pc ? 28 : 32), w)
      }
    }

    let y = yH + hH + (pc ? 20 : 16)
    x.fillStyle = muda ? C.mal : angosta ? C.gris : C.texto
    letra(pc ? 15 : 12, 600)
    x.fillText(angosta ? '0' : !pc && q.pzMin >= 9.95 ? String(Math.round(q.pzMin)) : coma1(q.pzMin), cx, y, w + 2)
    y += pc ? 18 : 15
    letra(pc ? 13 : 11)
    x.fillStyle = C.gris
    if (g === 0) { if (pc) x.fillText('rechazo', cx, y, w) }
    else if (q.calibre) {
      const c = calibreCorto(q.calibre)
      if (pc) x.fillText(angosta ? c : `${c} lb ${calidadLarga(q.calidad ?? '')}`, cx, y, w + 6)
      else { x.fillText(c, cx, y, w + 2); x.fillText(calidadCorta(q.calidad ?? ''), cx, y + 14) }
    }
  }
  if (pc) {
    x.textAlign = 'left'
    letra(13)
    x.fillStyle = C.gris
    const rotulos: Array<[string, number]> = [[op.ahora, yH + 11], ['1 min', yH + hH / 3 + 4], ['2 min', yH + (hH * 2) / 3 + 4], ['3 min', yH + hH - 2], ['pz/min', yH + hH + 20]]
    for (const [t, y] of rotulos) x.fillText(t, 0, y)
    x.textAlign = 'center'
  }

  // Totales del turno y por lote, bajo cada gate.
  const yTot = yH + hH + (pc ? 45 : 51)
  filasTotales(s).forEach((f, i) => {
    const total = milesPunto(f.n.reduce((t, n) => t + n, 0))
    const y = yTot + (i + 1) * (pc ? ALTO_FILA_PC : ALTO_FILA_CEL) - (pc ? 4 : 2)
    const yRot = pc ? y : y - 14
    x.fillStyle = C.reja
    x.fillRect(0, yRot - (pc ? 15 : 13), W, 1)
    x.fillStyle = C.gris
    letra(pc ? 13 : 11)
    x.textAlign = 'left'
    x.fillText(f.rotulo, 0, yRot)
    x.fillStyle = C.texto
    letra(pc ? 13 : 11, 600)
    x.textAlign = 'right'
    x.fillText(total, pc ? izq - 10 : W, yRot)
    x.textAlign = 'center'
    const suma = f.n.reduce((t, n) => t + n, 0)
    f.n.forEach((n, g) => {
      x.fillStyle = n ? C.texto : C.gris
      letra(pc ? 13 : 11, 600)
      x.fillText(pc && g === 0 && suma ? `${milesPunto(n)} · ${coma1((n / suma) * 100)} %` : milesPunto(n), col[g]!.cx, y, col[g]!.w + 2)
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
    for (let g = 0; g < N_GATES; g++) {
      let n = a.n[g]![m] ?? 0
      for (const p of a.piezas) if (p.g === g && !p.cierre && p.t >= ini && p.t < ini + MIN) n--
      if (n <= 0) continue
      const w = Math.max(4, col[g]!.w - (pc ? 12 : 4))
      const alto = yDe(desde) - yDe(hasta) - 2
      x.globalAlpha = (0.2 + 0.4 * Math.min(1, n / 15)) * opaco
      x.fillStyle = g ? C.acento : C.ext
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
    const { cx, w } = col[p.g]!
    if (p.cierre) {
      if (dt >= 0) { x.fillStyle = C.gris; x.fillRect(cx - w / 2, yDe(p.t) - 1, w, 2) }
      return
    }
    if (dt < 0) {
      if (op.caida) punto(p, izq + (cx - izq) * (1 + dt / VIAJE_MS), yCinta, r + 1)
      return
    }
    if (op.caida && dt < CAIDA_MS) {
      const q = dt / CAIDA_MS
      punto(p, cx, yCinta + (yBin + hBin / 2 - yCinta) * q * q, r + 1)
    }
    if (op.caida && dt >= CAIDA_MS && dt < CAIDA_MS + MAS_MS) {
      const v = mas.get(p.g)
      mas.set(p.g, { n: (v?.n ?? 0) + 1, dt: Math.min(v?.dt ?? Infinity, dt - CAIDA_MS) })
    }
    const j = (((p.t / 1000) * 7 + p.g) % 3) - 1
    punto(p, cx + j * w * (pc ? 0.22 : 0.26), yDe(p.t))
  })
  x.globalAlpha = 1
  mas.forEach(({ n, dt }, g) => {
    const { cx, w } = col[g]!
    x.globalAlpha = 1 - dt / MAS_MS
    x.fillStyle = g ? C.acento : C.ext
    letra(pc ? 13 : 11, 600)
    x.textAlign = 'right'
    x.fillText(`+${n}`, cx + w / 2, yBin - 2 - (dt / MAS_MS) * 6)
  })
  x.globalAlpha = 1
  x.textAlign = 'center'
}
