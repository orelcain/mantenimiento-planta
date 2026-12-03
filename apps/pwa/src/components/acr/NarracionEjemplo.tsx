/**
 * Guía del ejemplo narrada por Aiko (voz local grabada en `public/tutorial-arbol/`): introducción,
 * un audio por paso de `PASOS_EJEMPLO` y cierre. Resalta el paso que suena. Sin respaldo de voz del
 * navegador: no sería la voz de Aiko; si un audio falla, se detiene y lo avisa.
 */
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/piel'
import { PASOS_EJEMPLO } from '@/services/acr/arbolFallasEjemplo'
import { cn } from '@/lib/utils'

/** Introducción + pasos + cierre. */
export const TOTAL_AUDIOS = PASOS_EJEMPLO.length + 2
const ESPERA_ARRANQUE_MS = 12000
const MARGEN_TOPE_MS = 2500
const PAUSA_ENTRE_AUDIOS_MS = 500

const urlGuia = (indice: number): string =>
  `${import.meta.env.BASE_URL}tutorial-arbol/guia-${String(indice + 1).padStart(2, '0')}.mp3`

type Estado = 'reposo' | 'sonando' | 'pausado'

export function NarracionEjemplo() {
  const [estado, setEstado] = useState<Estado>('reposo')
  const [indice, setIndice] = useState(0)
  const [error, setError] = useState(false)
  const audioRef = useRef<{ indice: number; audio: HTMLAudioElement } | null>(null)
  const precargaRef = useRef<{ indice: number; audio: HTMLAudioElement } | null>(null)
  const listaRef = useRef<HTMLOListElement | null>(null)

  useEffect(() => {
    if (estado !== 'sonando') return
    let vigente = true
    let tope = 0
    let siguiente = 0
    let avanzado = false

    let actual = audioRef.current
    if (!actual || actual.indice !== indice || actual.audio.ended) {
      const precargado = precargaRef.current
      actual = precargado?.indice === indice ? precargado : { indice, audio: new Audio(urlGuia(indice)) }
      audioRef.current = actual
    }
    const a = actual.audio
    if (indice + 1 < TOTAL_AUDIOS) {
      const audio = new Audio(urlGuia(indice + 1))
      audio.preload = 'auto'
      precargaRef.current = { indice: indice + 1, audio }
    }

    const terminado = () => {
      if (!vigente || avanzado) return
      avanzado = true
      siguiente = window.setTimeout(() => {
        if (indice + 1 < TOTAL_AUDIOS) setIndice(indice + 1)
        else {
          audioRef.current = null
          setIndice(0)
          setEstado('reposo')
        }
      }, PAUSA_ENTRE_AUDIOS_MS)
    }
    const fallo = () => {
      if (!vigente || avanzado) return
      a.pause()
      audioRef.current = null
      setError(true)
      setEstado('reposo')
    }
    const arranque = window.setTimeout(fallo, ESPERA_ARRANQUE_MS)
    // El tope cuenta desde que SUENA: una carga lenta no debe cortar la frase.
    a.onplaying = () => {
      window.clearTimeout(arranque)
      window.clearTimeout(tope)
      if (Number.isFinite(a.duration) && a.duration > 0) {
        tope = window.setTimeout(terminado, (a.duration - a.currentTime) * 1000 + MARGEN_TOPE_MS)
      }
    }
    a.onended = terminado
    a.onerror = fallo
    a.play()?.catch(fallo)

    return () => {
      vigente = false
      window.clearTimeout(arranque)
      window.clearTimeout(tope)
      window.clearTimeout(siguiente)
      a.pause()
    }
  }, [estado, indice])

  // El audio 0 es la introducción y el último el cierre: no resaltan ningún paso.
  const paso = estado !== 'reposo' && indice >= 1 && indice <= PASOS_EJEMPLO.length ? indice - 1 : null

  useEffect(() => {
    if (paso === null) return
    const reducido = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
    listaRef.current?.children[paso]?.scrollIntoView?.({ block: 'nearest', behavior: reducido ? 'auto' : 'smooth' })
  }, [paso])

  const alternar = () => {
    setError(false)
    setEstado(estado === 'sonando' ? 'pausado' : 'sonando')
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Button variant="tinted" className="self-start" onClick={alternar}>
        {estado === 'sonando' ? 'Pausar a Aiko' : estado === 'pausado' ? 'Seguir escuchando' : 'Escuchar a Aiko'}
      </Button>
      {error && (
        <p role="alert" className="text-footnote font-semibold text-ink-crit">
          No se pudo reproducir el audio. Revisa la conexión e inténtalo de nuevo.
        </p>
      )}
      <ol ref={listaRef} className="flex min-w-0 flex-col gap-1">
        {PASOS_EJEMPLO.map((p, i) => (
          <li
            key={p.titulo}
            aria-current={paso === i ? 'step' : undefined}
            className={cn(
              '-mx-2 flex min-w-0 flex-col gap-1 rounded-ctl px-2 py-1.5',
              paso === i && 'bg-primary/10',
            )}
          >
            <span className="text-footnote font-semibold tabular-nums text-foreground">{`${i + 1}. ${p.titulo}`}</span>
            <span className="text-footnote text-muted-foreground">{p.texto}</span>
          </li>
        ))}
      </ol>
    </div>
  )
}
