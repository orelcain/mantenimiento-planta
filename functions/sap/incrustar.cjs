// Regenera el bloque <sap-reconocer.vbs> de functions/sap/lector-sap.ps1: el .vbs va como arreglo de líneas entre
// comillas simples ($SAP_VBS = @( 'línea' … ) -join CRLF) entre las líneas marcador. Así el .vbs viaja dentro del lector
// verificado por sha256 (no se baja por red). Conserva el BOM y el fin de línea del .ps1. Sin dependencias.
// Uso: node incrustar.cjs            → reescribe el bloque
//      node incrustar.cjs --verificar → sale con 1 si el bloque difiere del .vbs (sin escribir)
const fs = require('fs')
const path = require('path')

const RUTA_PS1 = path.join(__dirname, 'lector-sap.ps1')
const RUTA_VBS = path.join(__dirname, 'sap-reconocer.vbs')
const MARCA_INI = '# <sap-reconocer.vbs>'
const MARCA_FIN = '# </sap-reconocer.vbs>'
// Forma del bloque: un arreglo de líneas entre comillas simples, no un here-string. El instalador (armar-instalador.mjs)
// embebe el lector en su propio here-string y rechaza cualquier línea que empiece con '@; un here-string aquí lo rompería.
const INICIO_ARREGLO = '$SAP_VBS = @('
const FIN_ARREGLO = ') -join "`r`n"'

// Texto del .vbs en LF, sin los saltos finales.
function vbsNormalizado(textoVbs) {
  return textoVbs.replace(/^﻿/, '').replace(/\r\n/g, '\n').replace(/\n+$/, '')
}

// Bloque nuevo, desde la marca de inicio hasta la de fin (ambas incluidas), o lanza si el .vbs no cabe.
function bloque(textoVbs) {
  const vbs = vbsNormalizado(textoVbs)
  if (vbs.includes('\t')) throw new Error('el .vbs tiene tabuladores literales (el instalador los rechaza)')
  if (vbs.includes('@@')) throw new Error('el .vbs trae «@@» (el instalador lo rechaza)')
  if (vbs.split('\n').some((l) => l.startsWith('@'))) throw new Error('el .vbs tiene una línea que empieza con @')
  const lineas = vbs.split('\n').map((l) => "'" + l.replace(/'/g, "''") + "'")
  return [MARCA_INI, INICIO_ARREGLO, ...lineas, FIN_ARREGLO, MARCA_FIN]
}

// Separa el .ps1 en BOM, fin de línea, líneas y posición de las marcas (exactamente una de cada una).
function partir(buf) {
  const conBom = buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf
  const cuerpo = (conBom ? buf.subarray(3) : buf).toString('utf8')
  const eol = cuerpo.includes('\r\n') ? '\r\n' : '\n'
  const lineas = cuerpo.replace(/\r\n/g, '\n').split('\n')
  const i0 = lineas.indexOf(MARCA_INI)
  const i1 = lineas.indexOf(MARCA_FIN)
  if (i0 < 0 || i1 < 0 || lineas.indexOf(MARCA_INI, i0 + 1) >= 0 || lineas.indexOf(MARCA_FIN, i1 + 1) >= 0 || i1 < i0) {
    throw new Error('el .ps1 debe traer una sola pareja de marcas ' + MARCA_INI + ' … ' + MARCA_FIN)
  }
  return { conBom, eol, lineas, i0, i1 }
}

// Texto del .vbs tal como queda incrustado en un .ps1 (LF, sin el salto final). null si no hay bloque.
function leerIncrustado(buf) {
  const { lineas, i0, i1 } = partir(buf)
  const dentro = lineas.slice(i0 + 1, i1)
  if (dentro[0] !== INICIO_ARREGLO || dentro[dentro.length - 1] !== FIN_ARREGLO) return null
  const elementos = dentro.slice(1, -1)
  if (elementos.some((l) => !/^'.*'$/.test(l))) return null
  return elementos.map((l) => l.slice(1, -1).split("''").join("'")).join('\n')
}

// Nuevo contenido del .ps1 con el bloque regenerado.
function incrustar(buf, textoVbs) {
  const p = partir(buf)
  const nuevas = [...p.lineas.slice(0, p.i0), ...bloque(textoVbs), ...p.lineas.slice(p.i1 + 1)]
  const texto = nuevas.join('\n').split('\n').join(p.eol)
  return Buffer.concat([p.conBom ? Buffer.from([0xef, 0xbb, 0xbf]) : Buffer.alloc(0), Buffer.from(texto, 'utf8')])
}

module.exports = { vbsNormalizado, bloque, leerIncrustado, incrustar, RUTA_PS1, RUTA_VBS }

if (require.main === module) {
  const verificar = process.argv.includes('--verificar')
  const buf = fs.readFileSync(RUTA_PS1)
  const vbs = fs.readFileSync(RUTA_VBS, 'utf8')
  if (verificar) {
    const dentro = leerIncrustado(buf)
    if (dentro === null || dentro !== vbsNormalizado(vbs)) {
      console.error('El bloque <sap-reconocer.vbs> de lector-sap.ps1 no coincide con sap-reconocer.vbs. Corre: node incrustar.cjs')
      process.exit(1)
    }
    console.log('Bloque <sap-reconocer.vbs> al día.')
  } else {
    fs.writeFileSync(RUTA_PS1, incrustar(buf, vbs))
    console.log('Bloque <sap-reconocer.vbs> regenerado en lector-sap.ps1.')
  }
}
