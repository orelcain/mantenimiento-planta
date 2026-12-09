/** Filtro puro del buscador de máquina. */
export interface OpcionMaquina {
  equipo: string
  nombre: string
  area: string
  valor: number
}

const MAX = 8

const normaliza = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** Todas las palabras deben aparecer en nombre, área o código; sin texto, las de más gasto. */
export function filtraMaquinas(opciones: readonly OpcionMaquina[], texto: string, max = MAX): OpcionMaquina[] {
  const palabras = normaliza(texto).split(/\s+/).filter(Boolean)
  const lista = palabras.length === 0
    ? [...opciones]
    : opciones.filter((o) => {
        const h = normaliza(`${o.nombre} ${o.area} ${o.equipo}`)
        return palabras.every((p) => h.includes(p))
      })
  return lista.sort((x, y) => y.valor - x.valor || x.nombre.localeCompare(y.nombre, 'es')).slice(0, max)
}
