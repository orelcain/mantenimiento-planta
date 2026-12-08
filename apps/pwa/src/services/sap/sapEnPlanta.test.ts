import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  CATALOGO_SAP,
  agrupaPorGrupo,
  camposPantalla,
  cruzaCatalogo,
  docIdResultadoSap,
  esDelPedido,
  esTcodeDelCatalogo,
  explicaEstadoAdjunto,
  errorDeResultado,
  explicaError,
  leeResultadoSap,
  menuSinCodigos,
  puedePedirSap,
  resumenPasivo,
  sesionDeTrabajo,
  tcodeDeNodo,
  transaccionesDelMenu,
  vigenciaPedido,
  type ResultadoSap,
} from './sapEnPlanta'

// Las muestras reales del lector (contrato con functions/). Solo se leen; no se copian.
// src/services/sap → src → pwa → apps → raíz del repo (5 niveles).
const RAIZ = resolve(__dirname, '../../../../..')
const muestra = (nombre: string): ResultadoSap =>
  JSON.parse(readFileSync(resolve(RAIZ, 'functions/__tests__/sap/muestras', nombre), 'utf8')) as ResultadoSap

describe('copia del catálogo', () => {
  it('sapCatalogo.json es idéntico al de functions/ (si difieren, falla)', () => {
    const fuente = readFileSync(resolve(RAIZ, 'functions/sap/catalogo-transacciones.json'), 'utf8')
    const copia = readFileSync(resolve(__dirname, 'sapCatalogo.json'), 'utf8')
    expect(copia).toBe(fuente)
  })

  it('trae las 57 transacciones, 12 de prioridad 1', () => {
    expect(CATALOGO_SAP).toHaveLength(57)
    expect(CATALOGO_SAP.filter((t) => t.prioridad === 1)).toHaveLength(12)
  })
})

describe('leeResultadoSap', () => {
  it('JSON roto o vacío → null', () => {
    expect(leeResultadoSap('{"v":1,')).toBeNull()
    expect(leeResultadoSap('')).toBeNull()
    expect(leeResultadoSap(null)).toBeNull()
    expect(leeResultadoSap('[1,2]')).toBeNull()
  })

  it('JSON válido → objeto', () => {
    expect(leeResultadoSap('{"v":1,"accion":"pasivo"}')).toEqual({ v: 1, accion: 'pasivo' })
  })
})

describe('tcodeDeNodo', () => {
  it('saca el código al inicio del texto del nodo', () => {
    expect(tcodeDeNodo('IW29 - Visualizar avisos')).toBe('IW29')
    expect(tcodeDeNodo('ZPM001 - Parte propio')).toBe('ZPM001')
    expect(tcodeDeNodo('S_ALR_87013611 - Informe')).toBe('S_ALR_87013611')
    expect(tcodeDeNodo('/SAPAPO/X - Algo')).toBe('/SAPAPO/X')
  })

  it('texto sin código → null', () => {
    expect(tcodeDeNodo('Favoritos')).toBeNull()
    expect(tcodeDeNodo('Menú de usuario para OPEREZ')).toBeNull()
    expect(tcodeDeNodo('Avisos "de planta" \\ PM')).toBeNull()
  })
})

describe('menú', () => {
  const menu = muestra('adjuntar-normal.json').adjunto!.menu!

  it('códigos únicos con texto, y marca los que cuelgan de Favoritos', () => {
    const codigos = transaccionesDelMenu(menu.nodos)
    const tcodes = codigos.map((c) => c.tcode)
    expect(new Set(tcodes).size).toBe(tcodes.length)
    const mb52 = codigos.find((c) => c.tcode === 'MB52')
    expect(mb52).toEqual({ tcode: 'MB52', texto: 'MB52 - Lista de stocks en almacen', favorito: true })
    expect(codigos.find((c) => c.tcode === 'IW29')?.favorito).toBe(true)
  })

  it('menuSinCodigos: solo verdadero si ninguna entrada trae código', () => {
    expect(menuSinCodigos({ estado: 'ok', nodos: [{ k: 'a', n: 0, c: 0, x: 'Favoritos' }] })).toBe(true)
    expect(menuSinCodigos(menu)).toBe(false)
    expect(menuSinCodigos(null)).toBe(false)
  })
})

describe('cruzaCatalogo', () => {
  const resultado = muestra('adjuntar-normal.json')
  const cruce = cruzaCatalogo(CATALOGO_SAP, resultado)
  const porCodigo = (t: string) => cruce.filas.find((f) => f.tcode === t)!

  it('una fila por transacción del catálogo', () => {
    expect(cruce.filas).toHaveLength(57)
  })

  it('el tanteo manda: cada fila tanteada toma la clase del tanteo', () => {
    const clases: Record<string, string> = { abierta: 'abierta', denegada: 'denegada', 'no-existe': 'no-existe', emergente: 'emergente' }
    let cuantas = 0
    for (const t of resultado.adjunto!.tanteo!) {
      const esperado = clases[t.clase]
      if (!esperado || !esTcodeDelCatalogo(t.tcode)) continue
      expect(porCodigo(t.tcode.toUpperCase()).estado).toBe(esperado)
      cuantas++
    }
    expect(cuantas).toBeGreaterThan(0)
  })

  it('sin tanteo pero en el menú → en-menu; ni uno ni otro → sin-probar', () => {
    const tanteados = new Set(resultado.adjunto!.tanteo!.map((t) => t.tcode.toUpperCase()))
    const enMenu = new Set(transaccionesDelMenu(resultado.adjunto!.menu!.nodos).map((c) => c.tcode))
    for (const f of cruce.filas) {
      if (tanteados.has(f.tcode)) continue
      expect(f.estado).toBe(enMenu.has(f.tcode) ? 'en-menu' : 'sin-probar')
    }
  })

  it('fueraDelCatalogo: solo códigos del menú que no están en el catálogo', () => {
    const catalogo = new Set(CATALOGO_SAP.map((t) => t.tcode))
    expect(cruce.fueraDelCatalogo.every((c) => !catalogo.has(c.tcode))).toBe(true)
    const todos = transaccionesDelMenu(resultado.adjunto!.menu!.nodos)
    expect(cruce.fueraDelCatalogo.length).toBe(todos.filter((c) => !catalogo.has(c.tcode)).length)
  })

  it('sin resultado → todo sin-probar y sin menú', () => {
    const vacio = cruzaCatalogo(CATALOGO_SAP, null)
    expect(vacio.filas.every((f) => f.estado === 'sin-probar')).toBe(true)
    expect(vacio.fueraDelCatalogo).toEqual([])
  })
})

describe('agrupaPorGrupo', () => {
  it('agrupa por grupo sin perder filas', () => {
    const grupos = agrupaPorGrupo(CATALOGO_SAP)
    expect(grupos.reduce((n, g) => n + g.filas.length, 0)).toBe(57)
    expect(grupos.every((g) => g.filas.every((f) => f.grupo === g.grupo))).toBe(true)
  })
})

describe('explicaEstadoAdjunto y explicaError', () => {
  it('ok → null; cada estado de falla tiene su frase con qué hacer', () => {
    expect(explicaEstadoAdjunto('ok')).toBeNull()
    expect(explicaEstadoAdjunto('sin-objeto')).toContain('Opciones → Accesibilidad y scripting → Scripting → Habilitar scripting')
    expect(explicaEstadoAdjunto('apagado-servidor')).toContain('sapgui/user_scripting')
    expect(explicaEstadoAdjunto('sin-conexion')).toContain('Inicia sesión en SAP y vuelve a pedir')
    expect(explicaEstadoAdjunto('sesiones-ocupadas')).toContain('Ciérralo y vuelve a pedir')
    expect(explicaEstadoAdjunto('sin-sesion-propia')).toContain('6 ventanas')
    for (const e of ['sin-motor', 'sin-sesion-iniciada']) expect(explicaEstadoAdjunto(e)).toBeTruthy()
  })

  it('error: tiempo-agotado explica el aviso; sin-resultado muestra la consola', () => {
    expect(explicaError('', '')).toBeNull()
    expect(explicaError('tiempo-agotado', '')).toContain('un script intenta acceder a SAP GUI')
    expect(explicaError('sin-resultado', 'Falló el COM\n')).toBe('Falló el COM')
    expect(explicaError('resultado-muy-grande', '')).toBeTruthy()
  })
  it('error dentro del json del script: se lee y se explica; el del lector manda', () => {
    for (const e of ['accion-desconocida', 'tcode-fuera-de-catalogo']) {
      expect(errorDeResultado('', JSON.stringify({ v: 1, error: e }))).toBe(e)
      expect(explicaError(e, '')).toContain('Publica la versión actual')
    }
    expect(errorDeResultado('tiempo-agotado', '{"error":"accion-desconocida"}')).toBe('tiempo-agotado')
    expect(errorDeResultado('', '{"v":1}')).toBe('')
    expect(errorDeResultado('', '')).toBe('')
  })
})

describe('resumenPasivo y sesión', () => {
  it('lee instalado, abierto, mismo usuario, misma sesión y scripting', () => {
    const pasivo = {
      host: '64',
      instalado: 'C:/SAP/FrontEnd/SAPgui/sapshcut.exe 7.70',
      sesionWinLector: 1,
      procesos: [{ nombre: 'saplogon.exe', pid: 10, sesionWin: 1, version: '7.70', mismoUsuario: true }],
      registro: { UserScripting: '1' },
    }
    expect(resumenPasivo(pasivo)).toEqual({
      instalado: 'C:/SAP/FrontEnd/SAPgui/sapshcut.exe 7.70',
      abierto: true,
      mismoUsuario: true,
      mismaSesionWin: true,
      scripting: 'encendido',
    })
  })

  it('sin procesos → comparaciones en null; scripting vacío = sin dato', () => {
    const r = resumenPasivo({ host: '64', instalado: '', sesionWinLector: 1, procesos: [], registro: { UserScripting: '' } })!
    expect(r).toEqual({ instalado: null, abierto: false, mismoUsuario: null, mismaSesionWin: null, scripting: 'sin-dato' })
    expect(resumenPasivo({ host: '64', instalado: '', sesionWinLector: 1, procesos: [], registro: { UserScripting: '0' } })!.scripting).toBe('apagado')
  })

  it('sesionDeTrabajo toma la primera libre', () => {
    const s = sesionDeTrabajo(muestra('adjuntar-normal.json').adjunto)
    expect(s?.usuario).toBe('OPEREZ')
    expect(s?.sistema).toBe('PRD')
  })
})

describe('campos de la pantalla', () => {
  it('camposPantalla devuelve los editables (m: 1) de la pantalla tanteada', () => {
    const campos = camposPantalla(muestra('pantalla-mb52.json'), 'MB52')
    expect(campos.length).toBeGreaterThan(0)
    expect(campos.every((c) => c.m === 1)).toBe(true)
    expect(campos.map((c) => c.i)).toContain('wnd[0]/usr/ctxtWERKS-LOW')
  })
})

describe('vigencia y pedidos', () => {
  const t0 = Date.UTC(2026, 11, 8, 12, 0, 0)

  it('pendiente hasta 10 min, vencido desde 10', () => {
    expect(vigenciaPedido(t0, t0 + 4 * 60_000)).toEqual({ estado: 'pendiente', minutos: 4, hace: 'hace 4 min' })
    expect(vigenciaPedido(t0, t0 + 9 * 60_000 + 59_000).estado).toBe('pendiente')
    expect(vigenciaPedido(t0, t0 + 10 * 60_000)).toEqual({ estado: 'vencido', minutos: 10, hace: 'hace 10 min' })
    expect(vigenciaPedido(t0, t0 + 20_000).hace).toBe('hace menos de 1 min')
  })

  it('un resultado solo es del pedido si su ISO coincide con el pedido vigente', () => {
    const iso = new Date(t0).toISOString()
    expect(esDelPedido(iso, t0)).toBe(true)
    expect(esDelPedido(new Date(t0 - 60_000).toISOString(), t0)).toBe(false)
    expect(esDelPedido(iso, null)).toBe(false)
    expect(esDelPedido('', t0)).toBe(false)
  })

  it('puedePedirSap respeta el minuto entre pedidos', () => {
    expect(puedePedirSap(null, t0)).toBe(true)
    expect(puedePedirSap(t0, t0 + 59_000)).toBe(false)
    expect(puedePedirSap(t0, t0 + 60_000)).toBe(true)
  })

  it('docId: pantalla exige código; el resto usa la acción', () => {
    expect(docIdResultadoSap('L1', 'pasivo')).toBe('L1__pasivo')
    expect(docIdResultadoSap('L1', 'adjuntar')).toBe('L1__adjuntar')
    expect(docIdResultadoSap('L1', 'pantalla', 'MB52')).toBe('L1__pantalla__MB52')
    expect(docIdResultadoSap('L1', 'pantalla')).toBeNull()
  })
})
