/** Datos compartidos del contenido desplegable de una máquina (ver ContenidoMaquina). */
import type { ElementType } from 'react'
import { FileText, ListChecks, Workflow, Stethoscope } from 'lucide-react'
import type { LearningSection } from '@/data/learningMachines'

export type TipoContenido = LearningSection | 'herramientas'

export const SECCIONES_HUB: { key: LearningSection; label: string; icon: ElementType }[] = [
  { key: 'manual', label: 'Manual', icon: FileText },
  { key: 'procedures', label: 'Procedimientos', icon: ListChecks },
  { key: 'flows', label: 'Flujos', icon: Workflow },
  { key: 'diagnosis', label: 'Diagnóstico', icon: Stethoscope },
]

export interface HerramientaMaquina {
  id: string
  titulo: string
  detalle: string
  tipo: string
  icon: ElementType
  enDesarrollo?: boolean
  onAbrir: () => void
}

