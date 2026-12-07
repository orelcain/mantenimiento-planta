/**
 * Las causas imputadas en el monitor para un turno. Todos ven las del doc público (`live.imputadas`); con sesión de
 * técnico, supervisor o admin se leen además las de `paros`, así quien imputa las ve al instante sin esperar el refresco.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { logger } from '@/lib/logger'
import { annotateSensorStop, getParosDeTurno } from '@/services/paros'
import { lineaDelMonitor } from '@/services/shoplogix/monitorDeLinea'
import { useAuthStore } from '@/store/authStore'
import { categoriaDeCausa, type Imputacion } from './causasParos'
import type { EntradaTarjetasEv } from './tarjetasEvEntrada'
import type { Paro } from './tarjetasEvDatos'

/** Los mismos roles que `isTechnician()` de las reglas de Firestore, que son la defensa real. */
const ROLES = ['tecnico', 'supervisor', 'admin']

export type Imputar = (paros: Paro[], causa: string) => Promise<void>

export function useImputaciones(e: EntradaTarjetasEv): { imputaciones: Imputacion[]; imputar: Imputar | null } {
  const user = useAuthStore((s) => s.user)
  const { dateKey, shiftId, planta, maquinas } = e
  const linea = lineaDelMonitor(e.lineaId, planta)?.id ?? null
  const puede = Boolean(user && user.activo !== false && ROLES.includes(user.rol) && planta && linea)
  const turno = `${planta}|${dateKey}|${shiftId}`
  // Con su turno: al cambiar de turno no se muestran las del anterior.
  const [propias, setPropias] = useState<{ turno: string; lista: EntradaTarjetasEv['imputadas'] }>({ turno, lista: [] })

  useEffect(() => {
    if (!puede || !planta) return
    let vivo = true
    getParosDeTurno({ plantSlug: planta, dateKey, shiftId })
      .then((ps) => {
        if (!vivo) return
        const leidas = ps.map((p) => ({ maquinaId: p.machineid ?? '', desdeMs: p.fecha.getTime(), min: p.duracionMin, causa: p.causa }))
        // Lo guardado mientras se leía va primero: manda sobre la lectura.
        setPropias((a) => ({ turno, lista: a.turno === turno ? [...a.lista, ...leidas] : leidas }))
      })
      .catch((err) => logger.warn('[monitor] no se leyeron las causas imputadas', { error: String(err) }))
    return () => { vivo = false }
  }, [puede, planta, dateKey, shiftId, turno])

  const imputaciones = useMemo(() => {
    const lista = propias.turno === turno && puede ? propias.lista : []
    const vistas = new Set<string>()
    const out: Imputacion[] = []
    for (const x of [...lista, ...e.imputadas]) {
      const maquina = maquinas.findIndex((m) => m.id === x.maquinaId)
      const k = `${maquina}|${x.desdeMs}`
      if (maquina < 0 || vistas.has(k)) continue
      vistas.add(k)
      out.push({ maquina, desdeMs: x.desdeMs, min: x.min, causa: x.causa })
    }
    return out
  }, [propias, turno, puede, e.imputadas, maquinas])

  const imputar = useCallback<Imputar>(async (paros, causa) => {
    if (!planta || !linea) return
    const hechas = await Promise.allSettled(paros.map(async (p) => {
      const m = maquinas[p.maquina]!
      const min = Math.round(p.evMin * 10) / 10
      await annotateSensorStop({
        plantLineId: linea, plantSlug: planta, dateKey, shiftId, machineid: m.id, machineName: m.name,
        startAt: new Date(p.evDesdeMs), durationMin: min, causa, categoria: categoriaDeCausa(causa),
        tecnico: user?.nombre ?? user?.email ?? undefined, deLista: true,
      })
      return { maquinaId: m.id, desdeMs: p.evDesdeMs, min, causa }
    }))
    const bien = hechas.flatMap((h) => (h.status === 'fulfilled' ? [h.value] : []))
    if (bien.length > 0) setPropias((a) => ({ turno, lista: [...bien, ...(a.turno === turno ? a.lista : [])] }))
    const mala = hechas.find((h): h is PromiseRejectedResult => h.status === 'rejected')
    if (mala) throw mala.reason
  }, [planta, linea, dateKey, shiftId, maquinas, user, turno])

  return { imputaciones, imputar: puede ? imputar : null }
}
