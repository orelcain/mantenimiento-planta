// Genera apps/pwa/src/pages/admin/sap/instalarLectorSapScript.ts = instalar-lector-sap.plantilla.ps1 + lector-sap.ps1 +
// vigilante-sap.ps1, cada uno incrustado en un here-string de comillas simples. Fork del generador del instalador del
// espejo (_HERRAMIENTAS/matrix-diagnostico/armar-instalador.mjs + generar-ts.mjs): mismas defensas, nombres propios del lector SAP.
// A diferencia del espejo, la copia del lector que sirve la función no se escribe aquí: la fuente es lector-sap.ps1 mismo.
// Uso: node functions/sap/armar-instalador-sap.mjs                  → reescribe el .ts
//      node functions/sap/armar-instalador-sap.mjs --verificar      → sale con 1 si el .ts no está al día (sin escribir)
//      node functions/sap/armar-instalador-sap.mjs --ps1 <ruta>     → además escribe el instalador (BOM + CRLF) en <ruta>, fuera del repo
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = path.dirname(fileURLToPath(import.meta.url))
const RAIZ = path.resolve(aqui, '..', '..')
const RUTA_LECTOR = path.join(aqui, 'lector-sap.ps1')
const RUTA_VIGILANTE = path.join(aqui, 'vigilante-sap.ps1')
const RUTA_PLANTILLA = path.join(aqui, 'instalar-lector-sap.plantilla.ps1')
const RUTA_TS = path.join(RAIZ, 'apps', 'pwa', 'src', 'pages', 'admin', 'sap', 'instalarLectorSapScript.ts')
const PIEZAS = [
  { marca: '@@LECTOR@@', ruta: RUTA_LECTOR, variable: '$lectorTexto' },
  { marca: '@@VIGILANTE@@', ruta: RUTA_VIGILANTE, variable: '$vigilanteTexto' },
]
// Nada del lector del espejo puede colarse en el instalador SAP (ni su carpeta, tarea, mutex, función o vigilante).
const AJENOS = ['espejo-grader', 'Espejo del grader', 'espejoGraderIngesta', 'EspejoGrader', 'vigilante-espejo.ps1']
const BOM = '﻿'

function leeSinBom(ruta) {
  let t = fs.readFileSync(ruta, 'utf8')
  if (t.charCodeAt(0) === 0xfeff) t = t.slice(1)
  return t.replace(/\r\n/g, '\n')
}

// Primer grupo de la expresión sobre el texto, o lanza si no está (así un cambio de forma no pasa en silencio).
function extrae(texto, rx, etiqueta) {
  const m = rx.exec(texto)
  if (!m) throw new Error('No encuentro ' + etiqueta + '.')
  return m[1]
}

// Arma el instalador (texto con LF, sin BOM) y devuelve también el texto de cada pieza, ya verificado.
export function construyeInstalador() {
  const plantilla = leeSinBom(RUTA_PLANTILLA)
  if (!plantilla.includes("$ALTA = '@@ALTA@@'")) throw new Error('La plantilla debe traer la marca del código de alta.')
  let generado = plantilla
  const textos = {}
  for (const pz of PIEZAS) {
    const t = leeSinBom(pz.ruta).replace(/\n+$/, '')
    const malas = t.split('\n').filter((l) => l.startsWith("'@"))
    if (malas.length) throw new Error(pz.ruta + ": línea que empieza con '@ (cerraría el here-string): " + malas[0])
    if (t.includes('\t')) throw new Error(pz.ruta + ': tabuladores literales; usa `t en el código.')
    if (t.includes('@@')) throw new Error(pz.ruta + ': no puede traer marcas @@.')
    const partes = generado.split(pz.marca)
    if (partes.length !== 2) throw new Error('La plantilla debe tener exactamente una marca ' + pz.marca + '.')
    // split/join: no interpreta $', $& ni $1.
    generado = partes.join(t)
    textos[pz.variable] = t
  }

  // Cruces: lo que la plantilla instala tiene que ser lo que el lector y el vigilante usan.
  const lector = textos['$lectorTexto']
  const vigilante = textos['$vigilanteTexto']
  const urlLector = extrae(lector, /^\$URL_CONTRATO = '([^']+)'/m, 'la URL del lector')
  if (extrae(plantilla, /^\s*\$URL_ALTA = '([^']+)'/m, 'la URL de alta') !== urlLector) throw new Error('La URL de alta de la plantilla no es la del lector.')
  const tarea = extrae(lector, /^\$TAREA = '([^']+)'/m, 'la tarea del lector')
  for (const [nombre, t] of [['plantilla', plantilla], ['vigilante', vigilante]]) {
    const tt = extrae(t, /^\s*\$TAREA = '([^']+)'/m, 'la tarea en la ' + nombre)
    if (tt !== tarea) throw new Error('La tarea de la ' + nombre + ' («' + tt + '») no es la del lector («' + tarea + '»).')
  }
  const mutex = extrae(lector, /New-Object System\.Threading\.Mutex -ArgumentList @\(\$false, '([^']+)'/, 'el mutex del lector')
  for (const [nombre, t, rx] of [
    ['plantilla', plantilla, /^\s*\$MUTEX = '([^']+)'/m],
    ['vigilante', vigilante, /^\$MUTEX = '([^']+)'/m],
  ]) {
    if (extrae(t, rx, 'el mutex de la ' + nombre) !== mutex) throw new Error('El mutex de la ' + nombre + ' no es el del lector («' + mutex + '»).')
  }
  const carpeta = extrae(lector, /Join-Path \(\[string\]\$env:LOCALAPPDATA\) '([^']+)'/, 'la carpeta del lector')
  for (const [nombre, t] of [['plantilla', plantilla], ['vigilante', vigilante]]) {
    if (extrae(t, /Join-Path \$env:LOCALAPPDATA '([^']+)'/, 'la carpeta de la ' + nombre) !== carpeta) throw new Error('La carpeta de la ' + nombre + ' no es la del lector.')
  }
  extrae(lector, /^\$VERSION = '(s[0-9.]+)'\r?$/m, 'la versión del lector (\$VERSION = \'sX.Y\')')

  for (const a of AJENOS) {
    if (generado.includes(a)) throw new Error('El instalador SAP no puede contener «' + a + '»: es del lector del espejo.')
  }

  // Comprobación: cada here-string extraído es idéntico a su fuente.
  for (const [variable, t] of Object.entries(textos)) {
    const inicio = variable + " = @'\n"
    const i0 = generado.indexOf(inicio)
    const i1 = generado.indexOf("\n'@\n", i0)
    if (i0 < 0 || i1 < 0) throw new Error('No se encontró el here-string de ' + variable)
    if (generado.slice(i0 + inicio.length, i1) !== t) throw new Error('El here-string de ' + variable + ' no coincide con su fuente.')
  }
  return { instalador: generado, textos }
}

// Escapa el instalador para una plantilla literal de TypeScript (primero la barra, luego lo que se escapa con barra).
function escapaTs(texto) {
  return texto.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${')
}

// Texto completo del .ts. Comprueba la ida y vuelta: lo que verá el navegador tiene que ser idéntico al instalador.
export function generaTs(instalador) {
  const cuerpo = escapaTs(instalador)
  const vuelta = new Function(`return \`${cuerpo}\``)()
  if (vuelta !== instalador) throw new Error('El texto generado no coincide con el instalador (ida y vuelta).')
  return `/**
 * Instalador del lector SAP (s1.0) que la PWA copia desde /admin/sap: trae un código de alta de un solo uso, deja el
 * lector oculto con una tarea programada que lo arranca y lo repara, y canjea el alta contra sapLectorIngesta.
 * Instalador propio: no toca la carpeta, la tarea, los procesos ni la función del lector del espejo de Matrix.
 * Fuente: functions/sap/armar-instalador-sap.mjs (plantilla instalar-lector-sap.plantilla.ps1 + lector-sap.ps1 + vigilante-sap.ps1).
 * Si una pieza cambia, regenerar con: node functions/sap/armar-instalador-sap.mjs; no editarlo a mano.
 */
export const INSTALADOR_SAP_LISTO = true

export const INSTALAR_LECTOR_SAP_PS1 = \`${cuerpo}\`
`
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const { instalador, textos } = construyeInstalador()
  const ts = generaTs(instalador)
  const resumen = 'lector ' + textos['$lectorTexto'].split('\n').length + ' líneas, vigilante '
    + textos['$vigilanteTexto'].split('\n').length + ' líneas, verificado'
  const iPs1 = args.indexOf('--ps1')
  if (iPs1 >= 0) {
    const destino = args[iPs1 + 1]
    if (!destino) throw new Error('--ps1 necesita una ruta.')
    fs.writeFileSync(destino, Buffer.from(BOM + instalador.replace(/\n/g, '\r\n'), 'utf8'))
    console.log('Instalador escrito (BOM + CRLF) en ' + destino + ': ' + resumen + '.')
  }
  if (args.includes('--verificar')) {
    const actual = fs.existsSync(RUTA_TS) ? fs.readFileSync(RUTA_TS, 'utf8') : ''
    if (actual !== ts) {
      console.error('instalarLectorSapScript.ts no está al día con functions/sap. Corre: node functions/sap/armar-instalador-sap.mjs')
      process.exit(1)
    }
    console.log('instalarLectorSapScript.ts al día (' + resumen + ').')
  } else {
    fs.writeFileSync(RUTA_TS, ts, 'utf8')
    console.log('instalarLectorSapScript.ts generado (' + resumen + ').')
  }
}
