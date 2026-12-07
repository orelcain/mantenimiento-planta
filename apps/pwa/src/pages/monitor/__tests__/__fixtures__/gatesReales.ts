/**
 * Piezas reales del Grader (espejo de Matrix): 07-12 de 00:00 a 01:54 y 05-12 de 03:00 a 04:52. El JSON viene compacto
 * (`HHMMSS,kg,cantidad,programa,ordinal`; vacío = «No aplicable», 1 y 0); acá se rearman las cadenas originales.
 */
import crudo from './gatesReales.json'
import { parsearFilas } from '@/services/grader/espejo/espejoFilas'
import { registrosP0 } from '@/services/grader/espejo/espejoP0'
import { clasificarP0 } from '@/services/grader/espejo/motivoP0'
import { publicarGates } from '../../gatesPublicar'
import { abrirGates, type GatesAbierto } from '../../gatesVivo'

export type CasoReal = keyof typeof crudo

export function filasReales(f: CasoReal): { piezas: string[]; p0: string[] } {
  const x = crudo[f]
  const piezas = x.piezas.split(';').map((s) => {
    const [h, kg, n, p, o] = s.split(',') as [string, string, string, string, string]
    return [x.fecha, `${h.slice(0, 2)}:${h.slice(2, 4)}:${h.slice(4)}`, kg ? `${kg.replace('.', ',')} kg` : 'No aplicable', n || '1', x.progs[Number(p)]!, `#${o || 0}`].join('\t')
  })
  return { piezas, p0: x.p0 }
}

/** Lo que habría publicado el servidor al leer hasta `hora`. */
export function publicadoA(f: CasoReal, hora: string) {
  const r = filasReales(f)
  const hasta = `${f}T${hora}.000Z`
  const pz = parsearFilas(r.piezas).piezas.filter((p) => p.ts <= hasta)
  return publicarGates(pz, clasificarP0(pz, registrosP0(r.p0).filter((q) => q.ts <= hasta)).porPieza)!
}

/** Lecturas seguidas cada 100 s desde `minutos` antes de `hora` (acumuladas, como en la pantalla). */
export function lecturasHasta(f: CasoReal, hora: string, minutos: number): GatesAbierto {
  const fin = Date.parse(`${f}T${hora}Z`)
  let a: GatesAbierto | null = null
  for (let t = fin - minutos * 60_000; ; t += 100_000) {
    const q = Math.min(t, fin)
    a = abrirGates(publicadoA(f, new Date(q).toISOString().slice(11, 19)), a)
    if (q === fin) return a!
  }
}
