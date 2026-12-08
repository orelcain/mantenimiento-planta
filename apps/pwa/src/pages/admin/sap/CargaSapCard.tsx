/**
 * «Carga manual desde SAP»: la persona exporta un reporte desde SAP a Excel y lo sube. Contenedor: lee el archivo,
 * calcula la huella, prepara la vista previa y guarda en Firestore (`sapCarga.service.ts`). La presentación vive
 * en `CargaSapVista.tsx`, que se prueba sin Firestore.
 */
import { useState } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui'
import {
  MAX_BYTES_ARCHIVO,
  MENSAJE_TOPE_ARCHIVO,
  REPORTES_SAP,
  detectaReporte,
  estadoReporte,
  fechaLocalIso,
  huella,
  leeLibroSap,
  resumenVigencia,
  validaDatosAl,
  type CargaSap,
  type LibroSap,
  type ReporteDetectado,
  type ReporteSap,
} from '@/services/sap/sapCarga'
import { MENSAJE_DUPLICADA, borrarCarga, subirCarga, useCargasSap } from '@/services/sap/sapCarga.service'
import { CargaSapVista, type BorradorVista, type FilaReporteVista } from './CargaSapVista'

interface Borrador {
  archivo: string
  tamanoBytes: number
  libro: LibroSap
  hash: string
  reporte: ReporteSap
  reporteDetectado: ReporteDetectado
  aviso: string | null
  datosAl: string
}

function mensaje(e: unknown): string {
  return e instanceof Error ? e.message : 'Ocurrió un error inesperado.'
}

function megas(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toLocaleString('es-CL', { maximumFractionDigits: 1 })} MB`
}

export function CargaSapCard() {
  const { cargas, error: errorLista } = useCargasSap()
  const [borrador, setBorrador] = useState<Borrador | null>(null)
  const [progreso, setProgreso] = useState<{ parte: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const lista: CargaSap[] = cargas ?? []
  const hoyIso = fechaLocalIso(new Date())
  const resumen = resumenVigencia(lista, hoyIso)
  const filas: FilaReporteVista[] = REPORTES_SAP.map((reporte) => {
    const v = estadoReporte(reporte, lista, hoyIso)
    return {
      reporte,
      estado: v.estado,
      vigente: v.vigente,
      dias: v.dias,
      historial: lista.filter((c) => c.reporte === reporte),
    }
  })

  const onArchivo = async (file: File, reportePreferido: ReporteSap | null) => {
    setError(null)
    setOk(null)
    if (file.size > MAX_BYTES_ARCHIVO) {
      setError(MENSAJE_TOPE_ARCHIVO)
      return
    }
    try {
      const buf = await file.arrayBuffer()
      const libro = await leeLibroSap(buf, file.name)
      const hash = await huella(buf)
      const det = detectaReporte(libro.columnas)
      const reporte: ReporteSap = reportePreferido ?? (det === 'otro' ? 'OTRO' : det)
      const aviso =
        reportePreferido && det !== 'otro' && det !== reportePreferido
          ? `Este archivo parece ${det}. Revisa el tipo antes de guardar.`
          : null
      setBorrador({
        archivo: file.name,
        tamanoBytes: file.size,
        libro,
        hash,
        reporte,
        reporteDetectado: det,
        aviso,
        // Por defecto, la fecha local del archivo: no pasa por UTC, así no se corre el día.
        datosAl: fechaLocalIso(new Date(file.lastModified)),
      })
    } catch (e) {
      setError(mensaje(e))
    }
  }

  const guardar = async () => {
    if (!borrador) return
    if (validaDatosAl(borrador.datosAl, hoyIso)) return
    setError(null)
    setOk(null)
    try {
      const r = await subirCarga(
        {
          reporte: borrador.reporte,
          archivo: borrador.archivo,
          hoja: borrador.libro.hoja,
          columnas: borrador.libro.columnas,
          filas: borrador.libro.filas,
          datosAl: borrador.datosAl,
          huella: borrador.hash,
        },
        (parte, total) => setProgreso({ parte, total }),
      )
      setProgreso(null)
      if (!r.ok) {
        setError(MENSAJE_DUPLICADA)
        return
      }
      setBorrador(null)
      setOk(`Carga guardada: ${borrador.archivo}.`)
    } catch (e) {
      setProgreso(null)
      // Quedó en 'subiendo' (Incompleta): se puede borrar desde el historial.
      setError(`No se guardó del todo: ${mensaje(e)} Quedó como «Incompleta» en el historial; puedes borrarla.`)
    }
  }

  const onBorrar = async (carga: CargaSap) => {
    setError(null)
    setOk(null)
    try {
      await borrarCarga(carga.id)
      setOk('Carga borrada.')
    } catch (e) {
      setError(`No pude borrar la carga: ${mensaje(e)}`)
    }
  }

  const vista: BorradorVista | null = borrador
    ? {
        archivo: borrador.archivo,
        tamano: megas(borrador.tamanoBytes),
        hoja: borrador.libro.hoja,
        columnas: borrador.libro.columnas,
        filas: borrador.libro.filas.length,
        muestra: borrador.libro.filas.slice(0, 5),
        reporte: borrador.reporte,
        reporteDetectado: borrador.reporteDetectado,
        aviso: borrador.aviso,
        datosAl: borrador.datosAl,
        hoyIso,
        errorDatos: validaDatosAl(borrador.datosAl, hoyIso),
      }
    : null

  return (
    <Card>
      <CardHeader>
        <CardTitle>Carga manual desde SAP</CardTitle>
      </CardHeader>
      <CardContent>
        <CargaSapVista
          resumen={resumen}
          filas={filas}
          borrador={vista}
          progreso={progreso}
          error={error}
          ok={ok}
          cargando={cargas === null && errorLista === null}
          errorLista={errorLista}
          onArchivo={onArchivo}
          onCambiarReporte={(reporte) => setBorrador((b) => (b ? { ...b, reporte, aviso: null } : b))}
          onCambiarDatosAl={(datosAl) => setBorrador((b) => (b ? { ...b, datosAl } : b))}
          onGuardar={() => void guardar()}
          onCancelar={() => { setBorrador(null); setError(null) }}
          onBorrar={onBorrar}
        />
      </CardContent>
    </Card>
  )
}
