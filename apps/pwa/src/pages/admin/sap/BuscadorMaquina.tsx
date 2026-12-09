/**
 * Buscador de máquina para la consulta «Gasto mes a mes»: se escribe parte del nombre, el área o el código
 * y aparecen las coincidencias con su gasto. Sin texto, muestra las que más gastan.
 */
import { useId, useState } from 'react'
import { filtraMaquinas, type OpcionMaquina } from './buscaMaquina'
import { cifra } from './formatoSap'

export interface BuscadorMaquinaProps {
  opciones: readonly OpcionMaquina[]
  value: string
  onChange: (equipo: string) => void
}

export function BuscadorMaquina({ opciones, value, onChange }: BuscadorMaquinaProps) {
  const id = useId()
  const elegida = opciones.find((o) => o.equipo === value)
  const [texto, setTexto] = useState('')
  const [abierto, setAbierto] = useState(false)
  const [activa, setActiva] = useState(0)
  const lista = filtraMaquinas(opciones, texto)
  const elige = (o: OpcionMaquina) => {
    onChange(o.equipo)
    setTexto('')
    setAbierto(false)
  }
  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="mb-1 block text-footnote text-muted-foreground">Máquina</label>
      <input
        id={id}
        type="search"
        role="combobox"
        aria-expanded={abierto}
        aria-controls={`${id}-lista`}
        aria-autocomplete="list"
        aria-activedescendant={abierto && lista[activa] ? `${id}-${lista[activa]!.equipo}` : undefined}
        autoComplete="off"
        value={abierto ? texto : elegida ? `${elegida.nombre} · ${elegida.area}` : ''}
        placeholder="Nombre, área o código"
        onFocus={() => {
          setAbierto(true)
          setActiva(0)
        }}
        onBlur={() => setAbierto(false)}
        onChange={(e) => {
          setTexto(e.target.value)
          setActiva(0)
          setAbierto(true)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setAbierto(true)
            setActiva((a) => Math.min(a + 1, lista.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActiva((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter' && abierto && lista[activa]) {
            e.preventDefault()
            elige(lista[activa]!)
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            setAbierto(false)
            e.currentTarget.blur()
          }
        }}
        className="min-h-[44px] w-full min-w-0 rounded-ctl border border-border bg-card px-3 text-footnote text-foreground placeholder:text-muted-foreground"
      />
      {abierto && (
        <ul
          id={`${id}-lista`}
          role="listbox"
          aria-label="Máquinas"
          className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-ctl border border-border bg-card py-1 shadow-lg"
        >
          {lista.length === 0 && <li className="px-3 py-3 text-footnote text-muted-foreground">Ninguna máquina coincide.</li>}
          {!texto.trim() && lista.length > 0 && (
            <li aria-hidden="true" className="px-3 pb-1 pt-2 text-caption text-muted-foreground">Las que más gastan · escribe para buscar</li>
          )}
          {lista.map((o, i) => (
            <li
              key={o.equipo}
              id={`${id}-${o.equipo}`}
              role="option"
              aria-selected={i === activa}
              onMouseDown={(e) => {
                e.preventDefault()
                elige(o)
              }}
              onMouseEnter={() => setActiva(i)}
              className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 ${i === activa ? 'bg-muted' : ''}`}
            >
              <span className="min-w-0 flex-1">
                <span className="block break-words text-subhead">{o.nombre}</span>
                <span className="block text-footnote text-muted-foreground">
                  {o.area} · <span className="tabular-nums">{o.equipo}</span>
                </span>
              </span>
              <span className="shrink-0 text-footnote tabular-nums text-muted-foreground">{cifra(o.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
