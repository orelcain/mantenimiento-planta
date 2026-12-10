/**
 * Centro de Aprendizaje · «Taller Baader 142» (ruta pública `/aprendizaje/baader-142/taller`).
 * Dos vistas: el visor 3D (estático en `public/taller-b142`, copiado con `scripts/actualizar-taller-b142.mjs`)
 * y el avance por fecha (`data/tallerBaader142.ts`).
 */
import { useState } from 'react'
import { useAuthStore } from '@/store'
import { EncabezadoHerramienta, SegmentedControl, Tag } from '@/components/piel'
import { LECTURA_CUERPO, LECTURA_NOTA, LECTURA_TITULO, SeccionLectura } from '@/components/piel/Lectura'
import { APP_VERSION } from '@/constants/version'
import { AVANCES_TALLER_B142, type AvanceTaller } from '@/data/tallerBaader142'

const BASE = `${import.meta.env.BASE_URL}taller-b142`
const VISOR = `${BASE}/maquina/visor.html?v=${APP_VERSION}`

type Vista = 'visor' | 'avance'

const fechaCorta = (iso: string) => iso.split('-').reverse().join('-')

function Dia({ dia }: { dia: AvanceTaller }) {
  const listas = [
    ['Hecho', dia.hecho],
    ['Estimado, falta confirmar', dia.estimado],
    ['Qué sigue', dia.sigue],
  ] as const
  return (
    <SeccionLectura titulo={fechaCorta(dia.fecha)} className="mt-8">
      <h2 className="font-semibold">{dia.titulo}</h2>
      {listas.map(([nombre, items]) => (
        <div key={nombre} className="mt-4">
          <h3 className={LECTURA_NOTA}>{nombre}</h3>
          <ul className={`${LECTURA_CUERPO} mt-1 list-disc pl-5`}>
            {items.map((t) => <li key={t} className="mt-1">{t}</li>)}
          </ul>
        </div>
      ))}
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {dia.capturas.map((c) => (
          <figure key={c.archivo} className="m-0">
            <a href={`${BASE}/capturas/${c.archivo}`} target="_blank" rel="noreferrer">
              <img src={`${BASE}/capturas/${c.archivo}`} alt={c.pie} loading="lazy" className="w-full rounded-ctl border border-border" />
            </a>
            <figcaption className={`${LECTURA_NOTA} mt-1`}>{c.pie}</figcaption>
          </figure>
        ))}
      </div>
    </SeccionLectura>
  )
}

export function TallerBaader142Page() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)
  const [vista, setVista] = useState<Vista>('visor')

  return (
    // Modo «lienzo» (lib/rutasHerramienta.ts): sin sesión no hay layout y la página toma el alto del dispositivo.
    <div className={`flex flex-col bg-background text-foreground ${isAuthenticated ? 'h-full' : 'h-[100dvh]'}`}>
      <EncabezadoHerramienta
        etiquetaVolver="Baader 142"
        volverA="/aprendizaje/maquina/baader-142"
        titulo="Taller Baader 142"
        subtitulo={`En desarrollo · ${fechaCorta(AVANCES_TALLER_B142[0]?.fecha ?? '')}`}
        control={
          <SegmentedControl
            tamano="herramienta"
            ariaLabel="Vista del taller"
            value={vista}
            onChange={setVista}
            segments={[
              { value: 'visor', label: 'Visor 3D' },
              { value: 'avance', label: 'Avance' },
            ]}
          />
        }
      />
      {/* El visor queda montado al mirar el avance: así no se vuelve a descargar ni pierde la vista. */}
      <div className={vista === 'visor' ? 'min-h-0 flex-1' : 'hidden'}>
        <iframe src={VISOR} title="Visor 3D de la BAADER 142" className="block h-full w-full border-0" />
      </div>
      {vista === 'avance' && (
        <main className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[820px] px-4 pb-16 pt-4">
            <div role="status" className="mb-4 flex items-center gap-3 rounded-ctl bg-muted px-4 py-3">
              <Tag tone={5} className="shrink-0">EN DESARROLLO</Tag>
              <p className={LECTURA_NOTA}>Modelo en construcción: no usar sus medidas para fabricar ni ajustar.</p>
            </div>
            <h1 className={LECTURA_TITULO}>Avance del taller, día por día</h1>
            {AVANCES_TALLER_B142.map((d) => <Dia key={d.fecha} dia={d} />)}
          </div>
        </main>
      )}
    </div>
  )
}
