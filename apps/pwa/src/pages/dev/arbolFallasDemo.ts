/**
 * Fixture del árbol de fallas: familia Baader 142 (caso real del 24-09-2026).
 * Los textos de las causas c3 y de las acciones son abreviados para el test; los eventos y la
 * definición del ACR son los del caso.
 */
import type { Acr } from '@/services/acr/acr.types'
import type { EventoArbol } from '@/services/acr/arbolFallas'

export function acrDePrueba(p: Partial<Acr> & Pick<Acr, 'id'>): Acr {
  return {
    version: 2,
    plantId: 'test',
    eventoBitacoraIds: [],
    equipo: 'EVISCERADORA BAADER 142 N1',
    fechaTurno: '2026-09-24',
    definicion: '',
    minutosDetencion: null,
    evidencias: [],
    piezaGuardada: false,
    causas: [],
    acciones: [],
    verificacion: { criterio: '', dias: 30, resultado: 'pendiente' },
    estado: 'cerrado',
    createdBy: 'test',
    createdByNombre: 'test',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    ...p,
  }
}

export const ACR_BAADER_142: Acr = acrDePrueba({
  id: 'acr-b142-1',
  eventoBitacoraIds: ['e-n1'],
  definicion: 'Se corta resorte ingreso chapaleta baader 1. Se reemplaza y normaliza',
  causas: [
    { id: 'c1', texto: 'Corte de resorte de ingreso de chapaleta por impacto de alta energía', nivel: 'fisica', m6: 'maquina' },
    { id: 'c2', texto: 'Al cambiar el resorte no se guarda el cortado ni se anotan sus horas', nivel: 'humana', m6: 'mano_obra' },
    { id: 'c3', texto: 'Estandarización incompleta del rediseño/mejora en las máquinas N1 y N2 respecto a la N3', nivel: 'latente', m6: 'metodo' },
  ],
  acciones: [
    { id: 'a1', texto: 'Instalar regulador de aire en las evisceradoras N1 y N2 para amortiguar el golpe de la chapaleta', fuerza: 'fuerte', causaId: 'c2', responsable: '', fechaLimite: null, estado: 'pendiente' },
    { id: 'a2', texto: 'Actualizar el estándar de mantenimiento y lista de chequeo para asegurar la regulación de aire en todas las líneas', fuerza: 'media', causaId: 'c3', responsable: '', fechaLimite: null, estado: 'pendiente' },
  ],
})

export const EVENTOS_BAADER_142: EventoArbol[] = [
  { id: 'e-n1', tipo: 'correctivo', equipo: 'EVISCERADORA BAADER 142 N1', descripcion: 'Se corta resorte ingreso chapaleta baader 1. Se reemplaza y normaliza', fechaTurno: '2026-09-24', minutosParada: 7 },
  { id: 'e-n2', tipo: 'correctivo', equipo: 'EVISCERADORA BAADER 142 N2', descripcion: 'Se corta resorte ingreso chapaleta baader 2…. Se reemplaza y normaliza', fechaTurno: '2026-09-24', minutosParada: 8 },
  { id: 'e-n3', tipo: 'inspeccion', equipo: 'EVISCERADORA BAADER 142 N3', descripcion: 'Se detecta ruido muy fuerte en chapaleta ingreso baader, se instala regulador aire', fechaTurno: '2026-09-20', minutosParada: null },
  { id: 'x1', tipo: 'falla', equipo: 'EVISCERADORA BAADER 142 N2', descripcion: 'Al realizar pruebas se observa expulsador sueltos ya que sus pernos le falta reaprete', fechaTurno: '2026-09-16', minutosParada: null },
  { id: 'x2', tipo: 'correctivo', equipo: 'EVISCERADORA BAADER 142 N2', descripcion: 'Pescado quedó atrapado en expulsador haciendo q este no se contraiga adecuadamente mientras q cinta prismas interior seguía su paso', fechaTurno: '2026-09-25', minutosParada: 5 },
  { id: 'x3', tipo: 'correctivo', equipo: 'EVISCERADORA BAADER 142 N2', descripcion: 'Excavador B atascado, se normaliza durante ejercicios compensatorios, sin tiempo muerto', fechaTurno: '2026-09-24', minutosParada: null },
  { id: 'x4', tipo: 'correctivo', equipo: 'EVISCERADORA BAADER 142 N1', descripcion: 'Se reaprietan guías herramienta 1 Knuro, estaban sueltas', fechaTurno: '2026-09-23', minutosParada: null },
  { id: 'r1', tipo: 'rutinario', equipo: 'EVISCERADORA BAADER 142 N1', descripcion: 'Se desmontan prismas interiores baader 142 N1', fechaTurno: '2026-09-23', minutosParada: null },
]
