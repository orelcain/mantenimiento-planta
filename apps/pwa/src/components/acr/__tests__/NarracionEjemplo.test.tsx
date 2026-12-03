import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { NarracionEjemplo, TOTAL_AUDIOS } from '../NarracionEjemplo'
import { PASOS_EJEMPLO } from '@/services/acr/arbolFallasEjemplo'

const ultimo = (a: HTMLMediaElement[]) => a[a.length - 1]

const montar = () => {
  const audios: HTMLMediaElement[] = []
  const play = vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
    audios.push(this)
    return Promise.resolve()
  })
  const pause = vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const vista = render(<NarracionEjemplo />)
  return { audios, play, pause, vista }
}

const terminarAudio = (a: HTMLMediaElement | undefined) =>
  act(() => {
    a?.onended?.(new Event('ended'))
    vi.advanceTimersByTime(500)
  })

const resaltado = () => document.querySelector('[aria-current="step"]')?.textContent ?? null

describe('NarracionEjemplo', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('recorre introducción, pasos y cierre resaltando el paso que suena, y vuelve a reposo', () => {
    vi.useFakeTimers()
    const { audios } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Escuchar a Aiko' }))
    expect(audios[0]?.src).toContain('tutorial-arbol/guia-01.mp3')
    expect(resaltado()).toBeNull()

    for (let i = 0; i < PASOS_EJEMPLO.length; i++) {
      terminarAudio(ultimo(audios))
      expect(resaltado()).toContain(PASOS_EJEMPLO[i]!.titulo)
    }
    terminarAudio(ultimo(audios))
    expect(resaltado()).toBeNull()
    expect(ultimo(audios)?.src).toContain(`guia-0${TOTAL_AUDIOS}.mp3`)
    terminarAudio(ultimo(audios))
    expect(screen.getByRole('button', { name: 'Escuchar a Aiko' })).toBeTruthy()
  })

  it('pausa y sigue en el mismo audio; al desmontar lo corta', () => {
    const { audios, pause, vista } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Escuchar a Aiko' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pausar a Aiko' }))
    fireEvent.click(screen.getByRole('button', { name: 'Seguir escuchando' }))
    expect(audios[1]).toBe(audios[0])
    pause.mockClear()
    vista.unmount()
    expect(pause).toHaveBeenCalled()
  })

  it('si el audio falla vuelve a reposo y lo avisa', () => {
    const { audios } = montar()
    fireEvent.click(screen.getByRole('button', { name: 'Escuchar a Aiko' }))
    act(() => {
      audios[0]?.onerror?.(new Event('error'))
    })
    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Escuchar a Aiko' })).toBeTruthy()
  })
})
