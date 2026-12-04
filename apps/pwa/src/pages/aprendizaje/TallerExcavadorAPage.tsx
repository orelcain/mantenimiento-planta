/**
 * Centro de Aprendizaje · Taller interactivo del excavador A · BAADER 142 (ruta pública
 * `/aprendizaje/baader-142/taller-excavador-a`). EN PREPARACIÓN: resume el mecanismo, los globos del taller de
 * Inkworks y la tabla de lo real y lo supuesto. Las piezas de la parte trasera ya se ven en 3D en Repuestos.
 */
import { Link } from 'react-router-dom'
import { EncabezadoHerramienta, Tag } from '@/components/piel'
import { LECTURA_CUERPO, LECTURA_NOTA, LECTURA_TITULO, SeccionLectura } from '@/components/piel/Lectura'
import {
  FASES_EXCAVADOR_A, GLOBOS_EXCAVADOR_A, SIN_DIBUJAR_EXCAVADOR_A, SUPUESTOS_EXCAVADOR_A, type Supuesto,
} from '@/data/tallerExcavadorA'

const FICHA = '/aprendizaje/maquina/baader-142'

const ESTADO: Record<Supuesto['estado'], { texto: string; tono: 'neutral' | 3 | 5 }> = {
  real: { texto: 'Real', tono: 3 },
  supuesto: { texto: 'Supuesto', tono: 'neutral' },
  'por confirmar': { texto: 'Por confirmar en planta', tono: 5 },
}

export function TallerExcavadorAPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <EncabezadoHerramienta etiquetaVolver="Baader 142" volverA={FICHA} titulo="Taller del excavador A" subtitulo="BAADER 142" pegajoso />
      <main className="mx-auto w-full max-w-[720px] px-4 pb-16 pt-4">
        {/* Banda: la ficha todavía no es material de estudio. */}
        <div role="status" className="mb-4 flex items-center gap-3 rounded-ctl bg-muted px-4 py-3">
          <Tag tone={5} className="shrink-0">EN DESARROLLO</Tag>
          <p className={LECTURA_NOTA}>En preparación. El taller interactivo aún no se publica: aquí va lo que ya se sabe y lo que falta medir en planta.</p>
        </div>

        <h1 className={LECTURA_TITULO}>El excavador A baja, raspa y vuelve a cero en cada pescado</h1>
        <p className={`${LECTURA_CUERPO} mt-3`}>
          El taller muestra el mecanismo completo, pieza por pieza y con sus números de parte. Cuando hay duda, manda el manual de despiece
          (catálogo 499) hasta que una medida de planta demuestre lo contrario.
        </p>

        <SeccionLectura titulo="Las cuatro fases" className="mt-8">
          <ol className={`${LECTURA_CUERPO} m-0 list-none p-0`}>
            {FASES_EXCAVADOR_A.map((f, i) => (
              <li key={f} className="flex gap-3 border-t border-border py-[9px]">
                <span className="w-5 shrink-0 tabular-nums text-muted-foreground">{i + 1}</span>
                <span>{f}</span>
              </li>
            ))}
          </ol>
          <p className={`${LECTURA_NOTA} mt-2`}>El interruptor 1 del panel corre el punto de penetración: una raya son unos 5 mm.</p>
        </SeccionLectura>

        <SeccionLectura titulo="Los globos del taller" className="mt-8">
          <ul className={`${LECTURA_CUERPO} m-0 list-none p-0`}>
            {GLOBOS_EXCAVADOR_A.map((g) => (
              <li key={g.id} className="flex items-baseline gap-3 border-t border-border py-[9px]">
                <span className="w-6 shrink-0 font-semibold tabular-nums">{g.id}</span>
                <span className="min-w-0 flex-1">
                  {g.pieza}
                  <span className={`${LECTURA_NOTA} block`}>{g.fuente}</span>
                </span>
                <span className="shrink-0 font-mono tabular-nums text-muted-foreground">{g.parte}</span>
              </li>
            ))}
          </ul>
          <p className={`${LECTURA_NOTA} mt-2`}>
            Las piezas de la placa de motores (globo F) ya se ven en 3D, montadas y explosionadas, en la ficha de cada repuesto en{' '}
            <Link to="/repuestos" className="text-brand-ink hover:underline">Repuestos</Link>.
          </p>
        </SeccionLectura>

        <SeccionLectura titulo="Qué es real y qué es supuesto" className="mt-8">
          <ul className="m-0 list-none p-0">
            {SUPUESTOS_EXCAVADOR_A.map((s) => (
              <li key={s.tema} className="border-t border-border py-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">{s.tema}</span>
                  <Tag tone={ESTADO[s.estado].tono}>{ESTADO[s.estado].texto}</Tag>
                </div>
                <p className={`${LECTURA_CUERPO} mt-1`}>{s.que}</p>
              </li>
            ))}
          </ul>
        </SeccionLectura>

        <SeccionLectura titulo="No está dibujado" className="mt-8">
          <p className={LECTURA_CUERPO}>{SIN_DIBUJAR_EXCAVADOR_A}</p>
        </SeccionLectura>
      </main>
    </div>
  )
}
