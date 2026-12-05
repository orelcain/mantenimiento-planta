/**
 * Empaqueta el resumen del Grader del monitor público (`resumenGraderPublico.ts`) para las Cloud Functions.
 *
 * Mismo método que `build-duelo-nucleo.mjs`: el servidor tiene que contar con la MISMA regla que la pestaña Grader
 * (Mantención/seteo, lote, fuente de Puerta 0); una copia en JS se separa con el primer cambio. El artefacto SÍ se
 * commitea, porque el deploy de Functions solo corre `npm ci` dentro de `functions/`.
 *
 * `xlsx` (que `normalizeCalibre` importa solo para leer Excel) se reemplaza por un módulo vacío: no se usa acá y
 * agregaba 2 MB.
 *
 * Uso:    node scripts/build-resumen-grader.mjs
 * Salida: functions/lib/resumenGraderPublico.cjs
 * Guardia: apps/pwa/src/pages/monitor/__tests__/resumenGraderPublico.test.ts lo regenera en memoria y falla si difiere.
 */
import { createRequire } from 'node:module'
import { writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const SALIDA = path.join(RAIZ, 'functions', 'lib', 'resumenGraderPublico.cjs')
const ENTRADA = 'apps/pwa/src/pages/monitor/resumenGraderPublico.ts'

const BANNER = `/* GENERADO por scripts/build-resumen-grader.mjs desde ${ENTRADA}. NO EDITAR A MANO:
   cambiar la regla en la PWA y correr \`node scripts/build-resumen-grader.mjs\`. */`

/** esbuild llega con Vite (sin dependencia nueva); se resuelve desde la PWA, que es quien lo tiene. */
function cargarEsbuild() {
  const desdePwa = createRequire(path.join(RAIZ, 'apps', 'pwa', 'package.json'))
  return createRequire(desdePwa.resolve('vite'))('esbuild')
}

/** El texto del bundle, con saltos de línea LF (el checkout de Windows puede traer CRLF). */
export async function construirResumen() {
  const r = await cargarEsbuild().build({
    absWorkingDir: RAIZ,
    entryPoints: [ENTRADA],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node20',
    alias: { '@': './apps/pwa/src' },
    plugins: [{ name: 'sin-xlsx', setup(b) { b.onResolve({ filter: /^xlsx$/ }, () => ({ path: 'xlsx', namespace: 'vacio' })); b.onLoad({ filter: /.*/, namespace: 'vacio' }, () => ({ contents: 'module.exports = {}', loader: 'js' })) } }],
    banner: { js: BANNER },
    legalComments: 'none',
    write: false,
    outfile: SALIDA,
    logLevel: 'error',
  })
  return r.outputFiles[0].text.replace(/\r\n/g, '\n')
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const texto = await construirResumen()
  mkdirSync(path.dirname(SALIDA), { recursive: true })
  writeFileSync(SALIDA, texto)
  console.log(`functions/lib/resumenGraderPublico.cjs generado (${Math.round(texto.length / 1024)} KB)`)
}
