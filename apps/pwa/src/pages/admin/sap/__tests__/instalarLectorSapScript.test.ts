/**
 * El instalador del lector SAP queda corriendo en el PC de planta: debe llegar INTACTO (lector y vigilante idénticos a
 * sus fuentes en functions/sap), no llevar ninguna llave dentro del texto que se pega, hablar solo con sapLectorIngesta
 * y no tocar nada del lector del espejo de Matrix (carpeta, tarea, mutex, procesos ni función).
 * Fork de apps/pwa/src/pages/admin/__tests__/instalarLectorEspejoScript.test.ts.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { INSTALADOR_SAP_LISTO, INSTALAR_LECTOR_SAP_PS1 } from '../instalarLectorSapScript'
import { versionDeLectorSap } from '@/services/sap/sapLectorVersion'

const S = INSTALAR_LECTOR_SAP_PS1
// __tests__ → sap → admin → pages → src → pwa → apps → raíz del repo.
const RAIZ = resolve(__dirname, '../../../../../../..')
const URL_SAP = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/sapLectorIngesta'

// Fuente tal como la incrusta el generador: sin BOM, LF y sin saltos finales.
const fuente = (relativa: string): string =>
  readFileSync(resolve(RAIZ, relativa), 'utf8').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\n+$/, '')
const LECTOR = fuente('functions/sap/lector-sap.ps1')
const VIGILANTE = fuente('functions/sap/vigilante-sap.ps1')

// Texto que queda dentro del here-string de una variable del instalador.
const dentroDe = (variable: string): string => {
  const marca = variable + " = @'\n"
  const i0 = S.indexOf(marca)
  expect(i0).toBeGreaterThan(-1)
  const i1 = S.indexOf("\n'@\n", i0 + marca.length)
  return S.slice(i0 + marca.length, i1)
}

describe('INSTALAR_LECTOR_SAP_PS1', () => {
  it('no está vacío y va en un solo bloque para pegar', () => {
    expect(S.length).toBeGreaterThan(5000)
    const codigo = S.split('\n').filter((l) => l.trim() !== '' && !l.startsWith('#'))
    expect(codigo[0]?.startsWith('& {')).toBe(true)
    expect(codigo[codigo.length - 1]).toBe('}')
  })

  it('está marcado como listo (el provisional decía false)', () => {
    expect(INSTALADOR_SAP_LISTO).toBe(true)
  })

  it('el lector incrustado reproduce functions/sap/lector-sap.ps1 byte a byte (salvo BOM y saltos finales)', () => {
    expect(dentroDe('$lectorTexto')).toBe(LECTOR)
  })

  it('el vigilante incrustado reproduce functions/sap/vigilante-sap.ps1', () => {
    expect(dentroDe('$vigilanteTexto')).toBe(VIGILANTE)
  })

  it('la versión que declara el lector es s1.0 y la reconoce la PWA', () => {
    expect(versionDeLectorSap(S)).toBe('s1.0')
    expect(S.match(/^\$VERSION = '/gm)?.length).toBe(1)
  })

  it('usa la tarea «Lector SAP», la carpeta lector-sap y el mutex del lector SAP', () => {
    expect(S).toContain("$TAREA = 'Lector SAP'")
    expect(S).toContain("Join-Path $env:LOCALAPPDATA 'lector-sap'")
    expect(S).toContain("$MUTEX = 'Local\\SapLectorLector'")
    expect(LECTOR).toContain("'Local\\SapLectorLector'")
  })

  it('no contiene nada del lector del espejo: ni carpeta, tarea, mutex, función ni vigilante', () => {
    for (const ajeno of ['espejo-grader', 'Espejo del grader', 'espejoGraderIngesta', 'EspejoGrader', 'vigilante-espejo.ps1']) {
      expect(S).not.toContain(ajeno)
    }
  })

  it('envía solo a la función SAP (sapLectorIngesta) y a ninguna otra', () => {
    const urls = S.match(/https?:\/\/[^\s'"]+/g) ?? []
    expect(new Set(urls)).toEqual(new Set([URL_SAP]))
  })

  it('trae solo la marca del código de alta (la PWA la reemplaza) y nunca una llave', () => {
    expect(S.match(/@@ALTA@@/g)?.length).toBe(1)
    expect(S).toContain("$ALTA = '@@ALTA@@'")
    expect(S).not.toMatch(/Bearer [A-Za-z0-9_-]{43}/)
    expect(S).not.toMatch(/\$ALTA = '[A-Za-z0-9_-]{43}'/)
    expect(S).not.toContain('-AsSecureString')
  })

  it('canjea el código sin Authorization, guarda la llave cifrada y limpia el historial pase lo que pase', () => {
    expect(S).toContain('$cuerpo = ConvertTo-Json -InputObject @{ v = 1; alta = $ALTA; equipo = $equipo } -Compress')
    expect(S).toContain('[IO.File]::WriteAllText($archivoLlave, (ConvertFrom-SecureString $ss), $UTF8)')
    expect(S).toMatch(/\} finally \{\s+Limpia-Historial\s+\}/)
    expect(S).toContain("$_ -notlike ('*' + $ALTA + '*')")
  })

  it('una sola tarea de usuario, oculta y sin privilegios; nada en Run ni en Inicio', () => {
    expect(S).toContain('-WindowStyle Hidden')
    expect(S.match(/Register-ScheduledTask -TaskName \$TAREA /g)?.length).toBe(2) // con y sin «al iniciar sesión»
    expect(S.match(/Register-ScheduledTask/g)?.length).toBe(2)
    expect(S).toContain('-LogonType Interactive -RunLevel Limited')
    expect(S).toContain('-MultipleInstances IgnoreNew')
    expect(S).toContain('-ExecutionTimeLimit (New-TimeSpan -Minutes 3) -Hidden')
    expect(S).not.toMatch(/schtasks|RunLevel Highest|CurrentVersion\\Run|shell:startup|Startup\\/i)
  })

  it('el vbs de arranque va oculto (Run con ventana 0) y lo lanza wscript con //B', () => {
    expect(S).toContain(", 0, True'")
    expect(S).toContain("'//B //Nologo \"' + $vbs + '\"'")
  })

  it('el vigilante solo mata al lector por su PID, sin nombres de proceso ni taskkill', () => {
    expect(VIGILANTE).toContain("if ($proc -and ([string]$proc.CommandLine) -like ('*' + $lector + '*')) {")
    expect(VIGILANTE.match(/Stop-Process/g)?.length).toBe(1)
    expect(VIGILANTE).not.toMatch(/Stop-Process -Name|taskkill|Get-Process powershell/i)
  })

  it('la app lo detiene para siempre (REVOCADA → el vigilante borra la tarea)', () => {
    expect(LECTOR).toContain('function Marca-Revocada')
    expect(VIGILANTE).toContain("Unregister-ScheduledTask -TaskName $TAREA -Confirm:$false -ErrorAction Stop; VLog 'REVOCADA")
  })

  it('ninguna variable se escribe con otra mayúscula (PowerShell no las distingue)', () => {
    const grupos = new Map<string, Set<string>>()
    for (const v of S.match(/\$[A-Za-z_][A-Za-z0-9_]*/g) ?? []) {
      const k = v.toLowerCase()
      if (!grupos.has(k)) grupos.set(k, new Set())
      grupos.get(k)!.add(v)
    }
    const choques = [...grupos.values()].filter((g) => g.size > 1).map((g) => [...g].join('/'))
    expect(choques).toEqual([])
  })

  it('sin tabuladores literales (al pegar en consola disparan el autocompletado)', () => {
    expect(S).not.toContain('\t')
  })
})
