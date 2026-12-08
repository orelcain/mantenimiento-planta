import { describe, expect, it } from 'vitest'
import { esVersionSapValida, instaladorConAlta, versionDeLectorSap } from './sapLectorVersion'

describe('versionDeLectorSap', () => {
  it('lee $VERSION = s<mayor>.<menor> del instalador', () => {
    expect(versionDeLectorSap("$VERSION = 's1.0'\r\n")).toBe('s1.0')
    expect(versionDeLectorSap("$VERSION = 's12.3'\n")).toBe('s12.3')
  })

  it('sin línea de versión, o con forma de Matrix (e…), → null', () => {
    expect(versionDeLectorSap('nada de versión')).toBeNull()
    expect(versionDeLectorSap("$VERSION = 'e4.2'\n")).toBeNull()
    expect(versionDeLectorSap("$VERSION = 's1.0.2'\n")).toBeNull()
  })
})

describe('esVersionSapValida', () => {
  it('acepta solo s<mayor>.<menor>', () => {
    expect(esVersionSapValida('s1.0')).toBe(true)
    expect(esVersionSapValida('s1')).toBe(false)
    expect(esVersionSapValida('e1.0')).toBe(false)
    expect(esVersionSapValida('s1.0.1')).toBe(false)
  })
})

describe('instaladorConAlta (reusa la marca de alta del instalador)', () => {
  const codigo = 'A'.repeat(43)
  it('reemplaza la única marca @@ALTA@@ por el código', () => {
    const out = instaladorConAlta("$VERSION = 's1.0'\n$ALTA = '@@ALTA@@'\n", codigo)
    expect(out).toBe(`$VERSION = 's1.0'\n$ALTA = '${codigo}'\n`)
  })

  it('código con formato incorrecto → error', () => {
    expect(() => instaladorConAlta("$ALTA = '@@ALTA@@'\n", 'corto')).toThrow()
  })
})
