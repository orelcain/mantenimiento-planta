#!/usr/bin/env node
/**
 * Copia el visor 3D del «Taller Baader 142» a apps/pwa/public/taller-b142 (estáticos).
 *
 * Uso: node scripts/actualizar-taller-b142.mjs <carpeta «ficha» del taller>
 *      (o con la variable TALLER_B142_DIR)
 *
 * Sigue los imports desde maquina/index.html y los `fetch('./archivo')` de los módulos, y suma todo `.json` de
 * `maquina/` (p. ej. sap-b142.json: solo códigos y descripciones), así que viaja lo que el visor usa y los datos
 * nuevos entran solos. NUNCA viajan `.bak` ni `.md` (respaldos y notas), ni los `.vN.js` de respaldo. El HTML sale como
 * `visor.html`: el service worker trata `…/index.html` como la app y lo guardaría encima de ella.
 * No viajan las láminas del catálogo, los respaldos ni las notas. No toca
 * `public/taller-b142/capturas/` (las capturas del avance se agregan aparte).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const origen = resolve(process.argv[2] ?? process.env.TALLER_B142_DIR ?? '')
const ENTRADA = 'maquina/index.html'
const entrada = join(origen, ENTRADA)
if (!existsSync(entrada)) {
  console.error('Falta la carpeta del taller: node scripts/actualizar-taller-b142.mjs <ruta a …/inkworks/ficha>')
  process.exit(1)
}
const destino = join(dirname(fileURLToPath(import.meta.url)), '..', 'apps', 'pwa', 'public', 'taller-b142')

/** Quita o cambia un fragmento del HTML; si el visor cambió y ya no está, avisa en vez de publicar a medias. */
function cambiar(html, patron, nuevo, que) {
  if (!patron.test(html)) throw new Error(`No encontré ${que} en index.html: revisar este script`)
  return html.replace(patron, nuevo)
}

function adaptar(html) {
  html = cambiar(html, /<button id="bCalco"/, '<button id="bCalco" hidden', 'el botón «Calcar Fig. 2»')
  html = cambiar(html, / src="\.\.\/mockups\/fig2-hd\.png"/, '', 'la lámina del calco')
  html = cambiar(html, /\s*<img alt="Lámina del grupo [^>]*>/, '', 'la lámina de cada grupo')
  return cambiar(html, /\$\{taller \? `<a class="btn"[^`]*` : ''\}/, '', 'el enlace a los talleres sueltos')
}

const archivos = new Map() // ruta relativa a `ficha` → contenido
const RE_IMPORT = /(?:^|[;\n])\s*(?:import|export)\b[^'";]*?\bfrom\s*['"]([^'"]+)['"]|(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]\s*\)/g

function resolver(especificador, desde) {
  if (especificador === 'three') return 'vendor/three/three.module.js'
  if (especificador.startsWith('three/addons/')) return `vendor/three/addons/${especificador.slice(13)}`
  // Como el navegador sobre el servidor del taller: un `../` de más se queda en la raíz de `ficha`.
  if (especificador.startsWith('.')) return new URL(especificador, `http://taller/${desde}`).pathname.slice(1)
  return null
}

function seguir(nombre) {
  if (archivos.has(nombre)) return
  const ruta = join(origen, nombre)
  if (!existsSync(ruta)) throw new Error(`Dependencia inexistente: ${nombre}`)
  if (RESPALDO.test(nombre)) throw new Error(`${nombre} es un respaldo o una nota y no se publica`)
  let texto = readFileSync(ruta, 'utf8').replaceAll('\r\n', '\n')
  if (nombre === ENTRADA) texto = adaptar(texto)
  // El contenido publicado no lleva nombres de personas: se quitan los créditos entre paréntesis de los comentarios.
  if (!nombre.startsWith('vendor/')) {
    texto = texto.replace(/\s*\([^()\n]*\bOrel\b[^()\n]*\)/g, '')
    const resto = texto.match(/^.*(\bOrel\b|[A-Za-z]:[\\/]+Users).*$/m)
    if (resto) throw new Error(`${nombre} nombra a una persona o una ruta local: ${resto[0].trim().slice(0, 160)}`)
  }
  const deps = []
  for (const m of [...texto.matchAll(RE_IMPORT)]) {
    const especificador = m[1] ?? m[2] ?? m[3]
    const dep = resolver(especificador, nombre)
    if (!dep) continue
    deps.push(dep)
    if (!especificador.startsWith('.')) continue
    // Publicado bajo una subcarpeta, el `../` de más saldría de `taller-b142`: se reescribe la ruta exacta.
    let exacta = posix.relative(posix.dirname(nombre), dep)
    if (!exacta.startsWith('.')) exacta = `./${exacta}`
    if (exacta !== especificador) texto = texto.replace(m[0], m[0].replace(especificador, exacta))
  }
  // Datos o módulos que el visor pide con fetch('./archivo'): se siguen igual que un import.
  for (const m of texto.matchAll(/\bfetch\(\s*['"](\.{1,2}\/[^'"?#]+)['"]/g)) deps.push(resolver(m[1], nombre))
  archivos.set(nombre, texto)
  deps.forEach(seguir)
}

const RESPALDO = /\.bak(\.|$)|\.md$|\.v\d+\.[a-z]+$/i
seguir(ENTRADA)
// Todo .json del visor (datos), aunque ningún módulo lo nombre con una ruta literal.
for (const f of readdirSync(join(origen, 'maquina'))) if (/\.json$/i.test(f) && !RESPALDO.test(f)) seguir(`maquina/${f}`)
for (const nombre of archivos.keys()) if (RESPALDO.test(nombre)) throw new Error(`Un respaldo o nota entraría en el paquete: ${nombre}`)

for (const carpeta of ['maquina', 'js', 'vendor']) rmSync(join(destino, carpeta), { recursive: true, force: true })
let bytes = 0
for (const [nombre, texto] of archivos) {
  const salida = join(destino, nombre === ENTRADA ? 'maquina/visor.html' : nombre)
  mkdirSync(dirname(salida), { recursive: true })
  writeFileSync(salida, texto)
  bytes += Buffer.byteLength(texto)
}
console.log(`${archivos.size} archivos · ${(bytes / 1e6).toFixed(1)} MB → ${destino}`)
