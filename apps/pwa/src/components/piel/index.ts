/**
 * Primitivos de la NUEVA PIEL (estilo Apple).
 * Normas: docs/NUEVA_PIEL_APPLE_HIG.md · Skill: /nueva-piel-apple
 *
 * Toda UI nueva se compone DESDE acá. Si algo no se puede armar con estos
 * primitivos, la respuesta no es un componente a medida: es agregar (o
 * extender) un primitivo, para que el siguiente lo herede.
 *
 * Ojo: coexisten con `components/ui/*` (shadcn, la piel vieja) mientras dura la
 * migración. Se importan por ruta explícita para que nunca haya duda de cuál es:
 *   import { Button, Pill } from '@/components/piel'
 */
export { Button, buttonVariants, type PielButtonProps } from './Button'
export { Pill, type PillProps, type PillTone } from './Pill'
export { Tag, tagToneClasses, type TagProps, type TagTone } from './Tag'
export {
  ListGroup,
  ListCell,
  CellIcon,
  type ListGroupProps,
  type ListCellProps,
} from './GroupedList'
export { Sheet, type SheetProps } from './Sheet'
export { ActionSheet, type ActionSheetProps } from './ActionSheet'
export { Disclosure, type DisclosureProps } from './Disclosure'
export { StatRing, type StatRingProps } from './StatRing'
export { TabBar, type TabBarProps, type TabItem } from './TabBar'
export { SegmentedControl, type SegmentedControlProps, type Segment } from './SegmentedControl'
export { PestanasSubrayadas, type PestanasSubrayadasProps, type PestanaSubrayada } from './PestanasSubrayadas'
export { clasePestanaSubrayada } from './clasePestanaSubrayada'
export { SwipeRow, type SwipeRowProps, type SwipeAction } from './SwipeRow'
export { EncabezadoHerramienta, type EncabezadoHerramientaProps, type ItemMasHerramienta } from './EncabezadoHerramienta'
export { SelectorSeccion, type SelectorSeccionProps, type OpcionSeccion } from './SelectorSeccion'
export {
  ordena,
  siguienteOrden,
  useOrden,
  UMBRAL_BUSQUEDA,
  type SentidoOrden,
  type ValorOrden,
  type EstadoOrden,
  type ColumnaOrden,
} from './ordenTabla'
export { ThOrdenable, CampoBusqueda, type ThOrdenableProps, type CampoBusquedaProps } from './TablaOrdenable'
export { FoldTable, type FoldTableProps, type FoldTableRow, type FoldTableColumn } from './FoldTable'
export {
  Skeleton,
  SkeletonBloque,
  SkeletonLinea,
  SkeletonFilas,
  SkeletonTabla,
  SkeletonPanel,
  SkeletonGrafico,
  type SkeletonBloqueProps,
  type SkeletonLineaProps,
  type SkeletonFilasProps,
  type SkeletonTablaProps,
  type SkeletonPanelProps,
  type SkeletonGraficoProps,
  type TamanoLineaSkeleton,
} from './Skeleton'
export { SeccionLectura, FilasLectura, type FilaLectura } from './Lectura'
