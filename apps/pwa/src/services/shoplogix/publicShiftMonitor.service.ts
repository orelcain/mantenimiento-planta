/**
 * Monitor público de turno — cliente.
 *
 * Un supervisor genera un link/QR desde Análisis de Turno y Control de
 * Producción lo abre en `/monitor/{token}` SIN sesión: ve el avance de piezas
 * de la línea (total, pz/min, pz/h), el turno y su horario, el estado de la
 * máquina y los paros. Solo lectura.
 *
 * El doc espejo lo escribe siempre el backend (`functions/publicMonitor.js`):
 * las reglas dejan `publicShiftMonitors` en `write: if false` y la lectura
 * abierta pero acotada a links vigentes. Acá solo se llama a los callables y
 * se escucha el doc.
 *
 * ⚠ Timestamps: los de TURNO (`scheduledStart/End`, `effectiveStart/End`,
 * `series[].t`) son wall-clock de planta serializado como UTC → formatear con
 * getUTC*. `lastSyncAt` y `updatedAt` son UTC reales → comparables con
 * Date.now().
 */

import type { ResumenGraderPublico } from '@/pages/monitor/resumenGraderPublico'
import { doc, onSnapshot } from '@/services/firestoreTracked'
import { db } from '../firebase'

const COLLECTION = 'publicShiftMonitors'

export type MonitorStatus = 'produciendo' | 'detenida' | 'sin-datos'

export interface PublicMonitorMachine {
  id: string
  name: string
  /** "Baader 200" — vacío si el modelo no está registrado. */
  model: string
  pieces: number
  piecesPerHour: number
  uptimePct: number
  status: MonitorStatus
  currentReason: string | null
  currentSinceAt: string | null
  /**
   * Piezas de esta máquina por bucket de 5 min, alineada 1:1 con `series` de
   * la línea (mismo índice = mismo tramo). Ausente en docs anteriores al
   * despliegue que la publica.
   */
  serie?: number[]
  /**
   * Objetivo de esta máquina en pz/min (mediana del targetRate que reporta
   * Shoplogix por tramo; en Chonchi Ev1=19 y Ev2/Ev3=16). Ausente en docs
   * previos; null si el sensor nunca lo reportó.
   */
  targetCpm?: number | null
  /** Segundos andando (estado uptime). Base del llenado por puesto del Duelo; ausente en docs previos. */
  uptimeSec?: number
}

/**
 * Resumen liviano de un turno anterior DEL MISMO NOMBRE, para pronosticar.
 *
 * `history` trae los seis turnos cronológicos y en las líneas con varios turnos
 * por día quedaban solo dos comparables — mezclar el de día con el de noche no
 * es una opción.
 *
 * ⚠ `curve` son objetos `{m: minuto de turno, p: piezas acumuladas}` cada 15
 * min y no pares `[m, p]`: Firestore rechaza los arrays anidados y el write del
 * doc falla entero.
 */
export interface ForecastHistoryShift {
  shiftDocId: string
  dateKey: string
  curve: Array<{ m: number; p: number }>
  total: number
  producingMin: number
  micro: number | null
  /**
   * Lo que Shoplogix esperaba de este turno YA CERRADO (suma de
   * `expectedTotalCycles`). Es la meta firme cuando nadie cargó cuota: en el
   * turno EN CURSO el mismo campo se completa sobre la marcha. Ver
   * `objetivoDelTurno`. Ausente en entradas cacheadas de antes.
   */
  expected?: number | null
  /**
   * Desglose del tiempo del turno, para explicar por qué hoy cerró distinto
   * («Qué cambió contra ayer») y para los récords por componente.
   * Ausentes en entradas cacheadas antes de publicarse — el backend las
   * reconstruye una vez y quedan.
   */
  windowMin?: number | null
  plannedMin?: number | null
  recoverableMin?: number | null
}

export interface PublicMonitorLive {
  /** Resumen del Grader del turno (solo totales), copiado por el servidor para el enlace sin sesión. Ausente sin lector o sin piezas. */
  grader?: ResumenGraderPublico | null
  updatedAt: string
  lastSyncAt: string | null
  /** El contador VIVO del whiteboard de Shoplogix al momento del sync (el
      mismo número de la pantalla de planta). `at` es UTC real. null en turnos
      históricos o anteriores al deploy del rollup vivo. */
  shoplogixLive?: { totalCycles: number; at: string | null } | null
  scheduledStart: string | null
  scheduledEnd: string | null
  /**
   * Cierre PROGRAMADO del turno, de la config del módulo.
   *
   * ⚠ Distinto de `scheduledEnd`, que se deriva del último intervalo
   * sincronizado y va corriendo detrás del reloj: con aquél el tiempo restante
   * da siempre ~0. Para "cuánto falta para el cierre" se usa éste.
   * Ausente en docs escritos antes de que el backend lo publicara.
   */
  plannedEnd?: string | null
  /**
   * De dónde salió `plannedEnd`. `shoplogix` es el caso normal desde el
   * 28-09-2026: el horario oficial del turno manda. El resto solo cuando
   * Shoplogix no dice nada: `historial` (mediana de los turnos anteriores con
   * el mismo nombre), `config`, `duracion`, o `fijado` a mano.
   */
  plannedEndSource?: 'shoplogix' | 'fijado' | 'historial' | 'config' | 'duracion' | null
  /**
   * Set point operacional de la máquina, editado por un supervisor en la PWA.
   * `medidoEl`/`metodo`/`por` viajan porque la fuente es parte del dato.
   */
  setPoint?: { cpm: number; medidoEl: string | null; metodo: string | null; por: string | null } | null
  /**
   * Perillas (velocidad configurada en cada máquina) de la línea. `actual` = la
   * vigente por máquina; `historial` = todas las anotaciones (máx. 100), la más
   * nueva al final. Null si la línea no tiene ninguna perilla anotada.
   */
  perillas?: { actual: Record<string, { cpm: number; desde: string; motivo?: string }>; historial: Array<{ cpm: number; desde: string; machineId: string; motivo?: string }>; modo?: 'calibrado' | 'optimo' } | null
  /** Nombre del turno según Shoplogix — con él se fija el cierre de ESTE turno. */
  shiftName?: string | null
  /** Turnos anteriores usados, cuando se aprendió del historial. */
  plannedEndSamples?: number | null
  /**
   * Ritmo de los turnos anteriores en pz/min, sobre TIEMPO DE RELOJ (no sobre
   * uptime) — la misma base en la que se calcula el ritmo requerido, para que
   * los dos números se puedan comparar.
   */
  paceMedianCpm?: number | null
  /** El mejor de esos turnos: lo que esta línea demostró que puede dar. */
  paceBestCpm?: number | null
  paceSamples?: number | null
  /** Cuota del turno según la config del módulo. */
  quotaPieces?: number | null
  /**
   * Historial de pesos promedio del turno (hora de PLANTA en `atWall`, wall
   * sellado como UTC — formatear con getUTC*). Cada registro rige desde su
   * hora; las toneladas se calculan por tramos con `toneladasPorTramos`.
   * Ausente en docs previos.
   */
  pesoRegistros?: Array<{ at?: string; atWall: string; pesoKg: number }>
  /**
   * Peso promedio del pescado, kg por pieza, cargado a mano durante el turno.
   * Shoplogix cuenta ciclos y no manda kilos: sin este dato el monitor no puede
   * estimar una sola tonelada, y las reales llegan después por el Grader.
   */
  pesoPromedioKg?: number | null
  /** Cuando la cuota se pidió en toneladas: el pedido original. */
  quotaOrigen?: { toneladas: number; pesoPromedioKg: number | null } | null
  effectiveStart: string | null
  effectiveEnd: string | null
  shiftClosed: boolean
  /** Hasta cuándo cuenta el Grader (sigue unos minutos después de las Baader). Ausente sin Grader o en turnos publicados antes del 07-12. */
  finGrader?: string | null
  /** Jornada completa = `shiftPieces` + `outsidePieces`. */
  totalPieces: number
  /** Lo que Shoplogix metió DENTRO de la ventana del turno. */
  shiftPieces?: number
  /** Lo que la línea hizo fuera de esa ventana (arranque anticipado o cola). */
  outsidePieces?: number
  outsideRanges?: Array<{ from: string; to: string; pieces: number; kind: 'antes' | 'despues' }>
  expectedPieces: number
  piecesPerHour: number
  piecesPerMinute: number
  windowHours: number
  windowSource: 'effective' | 'shift'
  recentPieces: number
  recentMinutes: number
  recentPiecesPerMinute: number
  uptimePct: number
  uptimeSec: number
  downtimeSec: number
  breakSec: number
  status: MonitorStatus
  machinesProducing: number
  machinesTotal: number
  currentReason: string | null
  currentSinceAt: string | null
  machines: PublicMonitorMachine[]
  series: Array<{ t: string; pieces: number }>
  topStops: Array<{ reason: string; sec: number; count: number }>
  /**
   * A dónde se fue el tiempo del turno.
   *
   * ⚠ La separación planificado / recuperable es el corazón de "¿se llega a la
   * cuota?": exigir que se recupere una colación es pedir un imposible. Las
   * causas van con su detalle en los dos grupos, no agrupadas en un total —
   * un "planificado: 78 min" sin desglose invita a sospechar que se esconde algo.
   */
  timeBreakdown?: {
    /** Versión de la rejilla (2 = lapso real, fix #562). Ausente en docs viejos. */
    tbv?: number | null
    windowMin: number
    /** Minutos de LÍNEA: los tres suman la ventana, con una máquina o con tres. */
    producingMin: number
    plannedMin: number
    recoverableMin: number
    /**
     * `min` son los minutos que la causa estuvo activa en alguna máquina;
     * `lineMin`, los que además frenaron la línea entera. Con varias máquinas
     * los dos se separan mucho y esa diferencia es el dato: en Chonchi KNURO se
     * llevó 98 min de UNA Baader y solo 4 detuvieron la línea.
     */
    planned: Array<{ reason: string; min: number; count: number; lineMin?: number }>
    /**
     * `machineMin`: minutos que cada máquina estuvo detenida por la causa,
     * sumados. `equivMin`: su equivalente de línea por el peso de cada máquina
     * (1/N) — lo que se traduce a piezas desde el 28-09-2026. Ausentes en
     * payloads viejos (tbv < 3): ahí se cae a `lineMin`.
     */
    recoverable: Array<{ reason: string; min: number; count: number; lineMin?: number; machineMin?: number; equivMin?: number }>
    /** Máquinas de la línea (el N de `equivMin`). Ausente en tbv < 3. */
    nMaquinas?: number
  } | null
  /**
   * KPIs de Mantención del turno, calculados por el backend desde los states
   * (fallas ENCADENADAS en eventos; micro y planificado aparte — ver
   * `functions/shoplogix/kpisMantencion.js`). Producción mira esta pantalla:
   * la respuesta de Mantención tiene que estar donde está el público
   * (pedido de Orel, 26-08). Ausente en docs anteriores al deploy.
   */
  mantencion?: {
    porMaquina: Array<{
      name: string
      dispTecnicaPct: number | null
      eventosFalla: number
      fallaMin: number
      mttrMin: number | null
      mtbfMin: number | null
      microN: number
      microMin: number
      /** Micro (min) de ESTA máquina por hora de producción. Ausente hasta que el backend lo publique. */
      microH?: number[]
      /** Detenciones sin causa anotada: con esto la tarjeta no reclama 100%
          mientras haya paros que nadie imputó. Ausente en docs previos. */
      sinImputarN?: number
      sinImputarMin?: number
      causasFalla: Array<{ causa: string; min: number }>
    }>
    eventos: Array<{
      maquina: string
      desde: string
      hasta: string
      min: number
      causas: string[]
      paros: number
    }>
    /**
     * Minutos con TODAS las máquinas detenidas sin causa A LA VEZ — el tiempo
     * de LÍNEA de verdad, contra la suma máquina a máquina de arriba.
     * Ausente en docs previos al despliegue que lo publica.
     */
    sinImputarLineaMin?: number
    /**
     * Micro detención (min de máquina, sumada entre máquinas) por HORA DE PRODUCCIÓN: la hora 1 son los primeros 60 min
     * desde la primera pieza. Suma lo mismo que `porMaquina[].microMin` (misma clasificación). Ausente en docs previos
     * al 28-10-2026 (el Duelo en PC dice «sin dato»).
     */
    microH?: number[]
    /**
     * Las causas IMPUTADAS del turno (todas: técnicas, externas, programadas
     * y excedidas — minutos de máquina sumados), de la más cara a la más
     * barata. Es lo que faltaba para que la tarjeta CUANTIFIQUE las
     * imputaciones que el supervisor sí anotó (Orel, 28-08). Ausente en docs
     * previos.
     */
    imputadas?: Array<{ causa: string; min: number; bucket: string }>
  } | null
  /** Razones de detención, referenciadas por índice desde `stopEvents`. */
  stopReasons?: string[]
  /** Ids de máquina referenciados por índice desde `stopEvents[].m`. Ausente en docs previos. */
  stopMachines?: string[]
  /** Detenciones ubicadas: `r` índice de razón, `f` inicio ISO, `s` segundos, `m` índice de máquina. */
  stopEvents?: Array<{ r: number; f: string; s: number; m?: number }>
  /**
   * Lo que el operador escribió en Shoplogix sobre una detención: `t` el texto,
   * `r` la causa a la que lo asoció, `f`/`h` la ventana (ISO wall-clock).
   *
   * Es el único texto en castellano de todo el turno. "Se corre litografiado y
   * se debe detener y ordenar" explica una FALLA OPERACIONAL de 10 min mucho
   * mejor que la etiqueta.
   */
  comments?: Array<{ t: string; r: string | null; f: string | null; h: string | null }>
}

/**
 * `shift` sigue un turno fijo; `line` sigue el turno VIGENTE de la línea y el
 * backend le cambia solo el turno al que apunta (link que no se regenera).
 * Ausente en los docs creados antes del modo línea → se tratan como `shift`.
 */
export type MonitorMode = 'shift' | 'line'

/**
 * El PULSO: el contador vivo de Shoplogix, leído cada minuto.
 *
 * Los buckets de producción son de 5 min y no existen hasta que cierran; este
 * contador es el del instante y es el mismo número que muestra la pantalla de
 * planta. Con dos lecturas seguidas sale el ritmo instantáneo (`cpm`).
 */
export interface PulsoMonitor {
  /** ISO de la última lectura. */
  at: string
  /** Acumulado del turno en ese instante. */
  totalCycles: number
  /** Piezas por minuto entre las dos últimas lecturas. null si no se puede. */
  cpm: number | null
  /**
   * El ritmo de AHORA de cada máquina, de la MISMA ventana que `cpm`: por
   * construcción suman el de la línea (el id es el machineid de Shoplogix,
   * el mismo de `machines[].id`). Ausente en docs previos al despliegue que
   * lo publica o cuando el desglose no se puede garantizar.
   */
  porMaquina?: Array<{ id: string; cpm: number }>
  /**
   * El último ritmo VIVO conocido cuando `cpm` está mudo (discontinuidad del
   * contador): el backend lo arrastra hasta 10 min con su hora, para que la
   * pantalla siga mostrando el «ahora» real —con edad— en vez de caer a la
   * media de 15 min. Ausente cuando `cpm` viene con número.
   */
  vivoPrevio?: { cpm: number; at: string; porMaquina?: Array<{ id: string; cpm: number }> }
  /** Las últimas lecturas, para dibujar el pulso reciente. `porMaquina` es el
      ACUMULADO del turno por máquina en esa lectura (mismo corte que
      `totalCycles`, minuto parcial incluido). */
  lecturas?: Array<{ at: string; totalCycles: number; porMaquina?: Record<string, number> }>
  /** 'buckets-1min' cuando el ritmo es el dato duro de Shoplogix (piezas
      contadas del último minuto cerrado), no derivado del contador. */
  fuente?: string
  /** El minuto que el ritmo describe, wall-clock-as-UTC como `series[].t`. */
  minuto?: { desde: string; hasta: string }
  /** Hasta qué instante hay datos de todas las máquinas y lo que va del minuto en curso (hora de planta, como `minuto`). */
  horizonte?: { hasta: string; parcial?: { desde: string; seg: number; maquinas: Array<{ id: string; cycles: number }> } }
  /** Esperado oficial de Shoplogix sumado (Chonchi: 19+16+16 = 51). */
  esperadoCpm?: number
  /**
   * La serie del turno minuto a minuto por máquina (buckets de 1 min de
   * Shoplogix, solo cerrados): rejilla continua desde `desde`, índice =
   * minuto. Es lo que dibujan las barras del monitor. Ausente en docs
   * anteriores al despliegue que la publica.
   */
  serieMinuto?: {
    desde: string
    maquinas: Array<{ id: string; esperado: number | null; cycles: number[] }>
  }
}

/** Un turno pasado con su `live` completo: una entrada de `history`, o uno pedido con «Ver otro día». */
export interface TurnoMonitorEntrada {
  shiftDocId: string
  dateKey: string
  shiftId: string
  live: PublicMonitorLive
  /**
   * Presente cuando el turno lo marcó el SENSOR y no Shoplogix: un bloque
   * de producción sin turno configurado, con tamaño de turno (Chonchi
   * 26-sep-2026: extraordinario 16:15→22:55). Sus horas son la primera y la
   * última pieza. No tiene meta: nadie la puso.
   */
  extraordinario?: { desde: string; hasta: string; fuenteDocId?: string }
}

export interface PublicShiftMonitorDoc {
  token: string
  /** Los otros monitores de línea vigentes (de cualquier planta con monitor; para el selector, sin sesión). `plantLineId` manda el rótulo. */
  lineasHermanas?: Array<{ nombre: string; token: string; plantLineId?: string }>
  mode?: MonitorMode
  plantSlug: string
  dateKey: string
  shiftId: string
  shiftDocId: string
  plantLineId: string | null
  areaLabel: string | null
  lineLabel: string | null
  machineKindLong: string | null
  targetPieces: number | null
  createdBy: string
  createdAt: string
  expiresAt: string
  ttlHours: number
  live: PublicMonitorLive | null
  /**
   * Contador vivo de Shoplogix, refrescado cada minuto (ver `PulsoMonitor`).
   * Ausente en monitores creados antes de esta función o fuera de turno.
   */
  pulse?: PulsoMonitor | null
  /**
   * Turnos anteriores de la línea, del más reciente al más viejo, para poder
   * deslizar hacia atrás sin sesión. Los compone el backend con el mismo
   * formato que `live`. Ausente en docs creados antes de esta función.
   */
  /**
   * Presente cuando el turno ACTUAL publicado es uno que marcó el sensor (vino
   * después del último turno con nombre, ya cerrado). Mismo formato que en
   * `history`. `null` cuando el actual es un turno con nombre.
   */
  extraordinario?: { desde: string; hasta: string; fuenteDocId?: string } | null
  history?: TurnoMonitorEntrada[]
  /**
   * Los turnos que ofrece «Ver otro día» (45 días): solo id, arranque HH:MM y
   * piezas. El `live` de cada uno se pide a `publicMonitorTurno` al abrirlo.
   * Ausente en docs anteriores a esta función (la PWA cae a `shiftStats`).
   */
  archivoTurnos?: Array<{ id: string; ini: string | null; pz: number }>
  /**
   * Las series minuto a minuto ARCHIVADAS de los últimos turnos (mismo formato
   * que `pulse.serieMinuto`, más el turno dueño): Shoplogix solo entrega los
   * buckets de 1 min en una ventana de ~12 h, y sin este archivo los turnos
   * viejos caían a las curvas de 5 min. Las guarda `archivarSerieMinuto` en
   * cada refresh de modo línea. Ausente en docs anteriores a la función.
   */
  seriesMinuto?: Array<{
    shiftDocId: string
    desde: string
    maquinas: Array<{ id: string; esperado: number | null; cycles: number[] }>
  }>
  /** Turnos del MISMO nombre, resumidos, para el pronóstico del cierre. */
  forecastHistory?: ForecastHistoryShift[]
  /**
   * Estadística LIVIANA de los últimos ~40 turnos, de TODOS los nombres.
   *
   * Sin curva (eso vive en `forecastHistory`) pero CON las causas, que es lo
   * que permite mirar «los últimos 30» en vez de los 6 de `history` — ese
   * carga la serie completa de cada turno y por eso son pocos. Y con día y
   * noche juntos, para poder comparar un turno contra el otro.
   *
   * ⚠ Ausente en docs que el backend todavía no repobló: el arreglo se llena
   * de a pocos turnos por corrida. Todo lo que lo use tiene que funcionar sin
   * él, cayendo a `history`/`forecastHistory`.
   */
  shiftStats?: ShiftStat[]
  /**
   * Duelo de equipos: la curva acumulada (desde el arranque productivo, cada 5
   * min) del último turno CERRADO del OTRO nombre (día ↔ noche). Ver
   * `buildRivalCurve`. null/ausente si no hay un rival presentable.
   */
  rivalCurve?: RivalCurve | null
  /**
   * Falla repetida (28-10-2026): paros de Mantención cuya misma causa vuelve en
   * la misma máquina en ≤ 8 h de operación. Serie y ranking los calcula el cron
   * diario `recalcularFallaRepetida`; los avisos, cada refresco. Ausente hasta
   * la primera corrida del cron; null si falló.
   */
  fallaRepetida?: FallaRepetidaMonitor | null
}

export interface FallaRepetidaMes {
  /** YYYY-MM */
  mes: string
  /** Episodios con 8 h de operación por delante (los demás todavía no se saben). */
  episodios: number
  /** De esos, cuántos volvieron en ≤ 8 h de operación. */
  vuelven: number
  tasa: number
  /** Menos de 30 episodios: la tasa del mes es ruido. */
  pocosDatos: boolean
}

export interface FallaRepetidaCausa {
  causa: string
  episodios: number
  vuelven: number
  tasa: number
  /** Tasa de un momento cualquiera de operación (la referencia contra la que se lee `tasa`). */
  azar: number
}

export interface FallaRepetidaAviso {
  machineId: string
  machineName: string
  causa: string
  /** Fin del paro, wall-clock-as-UTC. */
  finAt: string
  vuelven: number
  episodios: number
  /** «6 de cada 10». */
  deCada10: number
  /** Este paro ya era la vuelta de uno anterior del turno. */
  esRepeticion: boolean
}

/** Una semana con turnos del KPI «fallas repetidas de Mantención» (la serie la arma el cron; el cálculo de tramos está en `fallasRepetidasKpi.ts`). */
export interface FallaRepetidaSemana {
  /** Lunes de la semana, YYYY-MM-DD. */
  semana: string
  turnos: number
  /** Fallas de máquina (Mantención) de más de 5 min. */
  fallas: number
  /** De esas, cuántas tuvieron otra en la misma Baader antes de 2 h. */
  repetidas: number
}

export interface FallaRepetidaMonitor {
  meses: FallaRepetidaMes[]
  causas: FallaRepetidaCausa[]
  avisos: FallaRepetidaAviso[]
  desde: string | null
  calculadoEl: string | null
  /** Serie semanal (la semana en curso incluida) del KPI de Análisis «Lo que se repite». Ausente si el cron aún no la calculó. */
  semanas?: FallaRepetidaSemana[]
}

/** Curva del último turno cerrado del otro horario. `curve` son objetos `{m, p}` (Firestore rechaza arrays anidados). */
export interface RivalCurve {
  shiftDocId: string
  dateKey: string
  shiftId: string
  /** Hora planificada de inicio (HH:MM, hora de planta): de acá sale si fue turno de día o de noche. */
  h0?: string
  curve: Array<{ m: number; p: number }>
  total: number
  producingMin: number
  windowMin?: number
}

/**
 * Lo que el Duelo necesita de un turno cerrado y `ShiftStat` no traía. Las claves
 * que faltan simplemente no existen (turnos que el backend todavía no rearma).
 */
export interface ShiftDuelo {
  /** Hora planificada de inicio, HH:MM de planta. */
  h0?: string
  /** Minutos entre el inicio planificado y el arranque productivo. */
  ini?: number
  /** Piezas de la última hora del horario planificado. */
  uh?: number
  /** Minutos de micro detención sumados entre máquinas. */
  mic?: number
  /** Llenado por puesto: piezas ÷ (esperado × minutos andando), tope 100. */
  alim: Array<{ n: string; f?: number }>
  /**
   * Paradas de 5 min o más, unidas entre máquinas por causa: `n` causa, `o` minutos desde el inicio planificado,
   * `d` minutos de duración, `p: 1` si es programada (colación, reunión). Ausente hasta que el backend rearma el turno.
   */
  ev?: Array<{ n: string; o: number; d: number; p?: 1 }>
  /**
   * Curva acumulada compacta del turno: piezas a los minutos `cvp, 2·cvp, …` desde el arranque productivo; el último
   * valor es el cierre y cae en el minuto `cvm`. `[]` = el turno no tiene curva. Ausente hasta que el backend rearma
   * el turno. Con ella un turno PASADO corre contra el del otro horario de su jornada (`rivalCurve` es solo del vigente).
   */
  cv?: number[]
  /** Paso de `cv`, en minutos. */
  cvp?: number
  /** Minuto en que cae el último valor de `cv`. */
  cvm?: number
  /**
   * Micro detención por hora de producción (min de máquina, sumados) y por máquina (orden de `alim`/`porMaquina`), con la
   * MISMA regla que `mic`. `[]` = sin dato; ausentes hasta que el backend rearma el turno (28-10-2026).
   */
  micH?: number[]
  micM?: number[]
  /**
   * Micro por máquina Y por hora de producción (filas en el orden de `micM`): el mapa de calor Baader × hora. Todavía NO lo
   * publica el backend: ausente = «sin dato» por celda (no se reparte el total por hora entre máquinas).
   */
  micHM?: number[][]
  /**
   * Minutos sostenidos a ≥ 90 % del esperado: de la línea (`v90`) y de cada máquina (`v90m`, orden de `porMaquina`).
   * Salen de la serie minuto a minuto archivada: turnos sin ella no los traen (no se inventan). `v90m: []` = mirado
   * sin poder afirmarlo (sin esperado en alguna máquina).
   */
  v90?: number
  v90m?: number[]
}

/** Un turno resumido, sin curva. Ver `buildShiftStats` en las functions. */
export interface ShiftStat {
  shiftDocId: string
  dateKey: string
  shiftId: string
  total: number
  producingMin: number
  windowMin?: number | null
  plannedMin?: number | null
  recoverableMin?: number | null
  /**
   * Causas recuperables del turno: `reason`, minutos (de máquina) y cantidad de paradas. `lineMin` = minutos en que la
   * LÍNEA entera estuvo detenida por la causa y `equivMin` = minutos de máquina × 1/N: los mismos que usa «El turno».
   * Ausentes hasta que el backend rearma el turno (28-10-2026).
   */
  recoverable?: Array<{ reason: string; min: number; count: number; lineMin?: number; equivMin?: number }>
  /**
   * Piezas de cada máquina en ese turno (`n` nombre, `p` piezas). Con
   * `producingMin` reconstruye el «aporte al promedio» de turnos pasados —
   * ver `pages/monitor/aporteHistorico.ts`. Las entradas viejas del espejo no
   * lo tienen hasta que el backend las rearma.
   */
  porMaquina?: Array<{ n: string; p: number }>
  /**
   * Paradas recuperables del turno ubicadas en el reloj: los mismos tramos que
   * cuenta `recoverable[].count`. `c` = índice en `recoverable`, `t` = inicio
   * HH:MM:SS hora de planta, `s` = segundos, `m` = índices en `porMaquina`.
   * Solo en turnos rearmados desde el 27-10-2026 (ausente = «sin dato»).
   */
  paradas?: Array<{ c: number; t: string; s: number; m?: number[] }>
  /** Datos del Duelo de equipos; ausente en turnos anteriores al 27-10-2026 hasta que el backend los rearma. */
  duelo?: ShiftDuelo
  tbv?: number | null
}

/** Duraciones que acepta el backend (horas). 720 = 30 días. */
export const MONITOR_TTL_CHOICES = [12, 24, 72, 168, 720] as const
export type MonitorTtlHours = (typeof MONITOR_TTL_CHOICES)[number]

export interface CreateMonitorParams {
  mode?: MonitorMode
  plantSlug: string
  /** Obligatorios en modo `shift`; ignorados en modo `line`. */
  dateKey?: string
  shiftId?: string
  plantLineId?: string
  areaLabel?: string
  lineLabel?: string
  machineKindLong?: string
  targetPieces?: number
  ttlHours?: MonitorTtlHours
}

async function callable<TReq extends object, TRes>(name: string, data: TReq): Promise<TRes> {
  const [{ getFunctions, httpsCallable }, app] = await Promise.all([
    import('firebase/functions'),
    import('@/services/firebase').then(m => m.default),
  ])
  const fn = httpsCallable<TReq, TRes>(getFunctions(app), name)
  const res = await fn(data)
  return res.data
}

/**
 * Genera el link público. Requiere rol supervisor/admin (lo valida el backend).
 *
 * En modo `shift` falla si el turno todavía no tiene datos sincronizados — así
 * el link no nace apuntando a una pantalla vacía. En modo `line` se permite
 * crearlo fuera de turno (justamente sirve para el próximo), pero no sobre una
 * línea que nunca sincronizó.
 */
export function createPublicShiftMonitor(
  params: CreateMonitorParams,
): Promise<{ token: string; expiresAt: string; ttlHours: number }> {
  return callable('createPublicShiftMonitor', params)
}

/** Revoca el link: deja de funcionar para todos los que lo tengan. */
export function revokePublicShiftMonitor(token: string): Promise<{ ok: boolean }> {
  return callable('revokePublicShiftMonitor', { token })
}

/**
 * Escucha el doc del monitor en vivo. El backend lo reescribe cada vez que el
 * sync de Shoplogix cierra un ciclo (~5 min mientras el turno corre), así que
 * la pantalla se actualiza sola sin polling.
 *
 * `onError` cubre el caso de link vencido/revocado: las reglas dejan de dar
 * lectura y Firestore emite permission-denied.
 */
export function subscribePublicShiftMonitor(
  token: string,
  onUpdate: (doc: PublicShiftMonitorDoc | null) => void,
  onError: (err: Error) => void,
): () => void {
  return onSnapshot(
    doc(db, COLLECTION, token),
    (snap) => onUpdate(snap.exists() ? (snap.data() as PublicShiftMonitorDoc) : null),
    (err) => onError(err instanceof Error ? err : new Error(String(err))),
  )
}

/** El Grader tras cada lectura del PC de planta (~100 s en vivo), sin esperar el refresco de 5 min del doc del monitor. */
export interface GraderVivoDoc {
  shiftDocId: string
  /** El turno de `grader` (una lectura sin piezas nuevas renueva `leidoEn` y conserva el resumen). */
  graderTurno?: string
  grader?: PublicMonitorLive['grader']
  leidoEn?: string | null
}

/** Sin documento, sin permiso o sin red: null, y el monitor sigue con `live.grader`. */
export function subscribeGraderVivo(token: string, onUpdate: (d: GraderVivoDoc | null) => void): () => void {
  return onSnapshot(
    doc(db, COLLECTION, token, 'vivo', 'grader'),
    (snap) => onUpdate(snap.exists() ? (snap.data() as GraderVivoDoc) : null),
    () => onUpdate(null),
  )
}

/** La lectura de Shoplogix de mitad de minuto (`publicMonitorRefrescar` con `vivo`), en un doc chico. */
export interface PulsoVivoDoc { shiftDocId: string; pulse: PulsoMonitor }

export function subscribePulsoVivo(token: string, onUpdate: (d: PulsoVivoDoc | null) => void): () => void {
  return onSnapshot(
    doc(db, COLLECTION, token, 'vivo', 'pulso'),
    (snap) => onUpdate(snap.exists() ? (snap.data() as PulsoVivoDoc) : null),
    () => onUpdate(null),
  )
}

/** El monitor con el pulso más nuevo de los dos (el del doc grande o el de mitad de minuto, si es del mismo turno). */
export function conPulsoMasNuevo<T extends Pick<PublicShiftMonitorDoc, 'shiftDocId' | 'pulse'>>(d: T | null, v: PulsoVivoDoc | null): T | null {
  if (!d || !v?.pulse || v.shiftDocId !== d.shiftDocId) return d
  return Date.parse(v.pulse.at) > Date.parse(d.pulse?.at ?? '1970-01-01') ? { ...d, pulse: v.pulse } : d
}

// ─── Telemetría de uso (anónima) ─────────────────────────────────────────────

/** Cada cuánto late la pantalla pública mientras está a la vista. */
const HEARTBEAT_SEC = 120

const PING_URL = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/publicMonitorPing'
const REFRESCAR_URL = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/publicMonitorRefrescar'

/**
 * Pide a Shoplogix el contador vivo AHORA, sin esperar al pulso automático.
 *
 * ⚠ Adelanta «cuántas van» y el ritmo — es el mismo request liviano del pulso.
 * NO fuerza el sync completo del día (la curva, las paradas y el historial
 * siguen su ciclo de 5 min): eso son ~7 requests por planta y decenas de
 * segundos, demasiado para un botón que cualquiera con el link puede tocar.
 *
 * El servidor tiene throttle propio: si el pulso ya es fresco devuelve el que
 * hay con `yaFresco: true`, y eso NO es un error — es el dato más nuevo que
 * existe. El contador de Shoplogix se refresca cada ~2 min, así que pedirlo
 * más seguido devolvería el mismo número.
 *
 * No lanza: un botón de refrescar que rompe la pantalla es peor que uno que no
 * hace nada. Devuelve `null` si falló y quien llama decide qué mostrar.
 */
export async function refrescarPulso(token: string, vivo = false): Promise<
  { pulse: PulsoMonitor | null; yaFresco: boolean; esperaSeg?: number } | null
> {
  try {
    const r = await fetch(REFRESCAR_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(vivo ? { token, vivo: true } : { token }),
    })
    if (!r.ok) return null
    const d = await r.json()
    return { pulse: d.pulse ?? null, yaFresco: Boolean(d.yaFresco), esperaSeg: d.esperaSeg }
  } catch {
    return null
  }
}
const TURNO_URL = 'https://us-central1-mantenimiento-planta-771a3.cloudfunctions.net/publicMonitorTurno'

/**
 * Trae UN turno pasado que no viaja en el doc («Ver otro día»), autenticado con
 * el mismo token del link. Ver `buildTurnoArchivo` en functions/publicMonitor.js.
 *
 * No lanza: devuelve `null` si falló (link vencido, turno inexistente, red o
 * función aún no desplegada) y quien llama ofrece reintentar o volver.
 */
export async function pedirTurnoArchivo(token: string, shiftDocId: string): Promise<TurnoMonitorEntrada | null> {
  try {
    const r = await fetch(TURNO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, shiftDocId }),
    })
    if (!r.ok) return null
    const d = await r.json()
    const e = d?.entrada
    return e && e.shiftDocId === shiftDocId && e.live ? (e as TurnoMonitorEntrada) : null
  } catch {
    return null
  }
}

const VIEWER_KEY = 'monitorViewerId'

/**
 * Identificador ALEATORIO del navegador, para poder contar dispositivos
 * distintos sin saber quién los usa. No se deriva de nada del aparato ni de la
 * persona; borrar los datos del navegador lo reinicia.
 */
function getViewerId(): string {
  try {
    const guardado = localStorage.getItem(VIEWER_KEY)
    if (guardado) return guardado
    const nuevo = crypto.randomUUID()
    localStorage.setItem(VIEWER_KEY, nuevo)
    return nuevo
  } catch {
    // Navegador sin localStorage (modo privado estricto): id efímero. Contará
    // como un dispositivo nuevo cada vez, y es preferible a no contar nada.
    return crypto.randomUUID()
  }
}

async function enviarPing(token: string, event: 'open' | 'ping', extra: { secs?: number; viewingPast?: boolean }) {
  try {
    await fetch(PING_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // `keepalive` para que el último latido salga aunque se cierre la pestaña.
      keepalive: true,
      body: JSON.stringify({ token, viewerId: getViewerId(), event, ...extra }),
    })
  } catch {
    // La telemetría JAMÁS puede romper la pantalla de quien vino a mirar piezas.
  }
}

/**
 * Registra el uso del monitor: una apertura al entrar y un latido cada 2 min
 * mientras la pestaña está visible (si está en segundo plano no se cuenta como
 * tiempo mirado, que es lo honesto).
 *
 * @param viewingPastRef — función que dice si en ese momento se está mirando un
 *   turno anterior, para saber si el deslizamiento se usa.
 * @returns función de limpieza
 */
export function trackMonitorUsage(token: string, viewingPastRef: () => boolean): () => void {
  void enviarPing(token, 'open', { viewingPast: viewingPastRef() })

  let visibleDesde = document.visibilityState === 'visible' ? Date.now() : null

  const onVisibility = () => {
    if (document.visibilityState === 'visible') {
      visibleDesde = Date.now()
    } else if (visibleDesde) {
      const secs = Math.round((Date.now() - visibleDesde) / 1000)
      visibleDesde = null
      if (secs > 5) void enviarPing(token, 'ping', { secs, viewingPast: viewingPastRef() })
    }
  }
  document.addEventListener('visibilitychange', onVisibility)

  const id = setInterval(() => {
    if (document.visibilityState !== 'visible' || !visibleDesde) return
    const secs = Math.round((Date.now() - visibleDesde) / 1000)
    visibleDesde = Date.now()
    if (secs > 5) void enviarPing(token, 'ping', { secs, viewingPast: viewingPastRef() })
  }, HEARTBEAT_SEC * 1000)

  return () => {
    clearInterval(id)
    document.removeEventListener('visibilitychange', onVisibility)
    if (visibleDesde) {
      const secs = Math.round((Date.now() - visibleDesde) / 1000)
      if (secs > 5) void enviarPing(token, 'ping', { secs, viewingPast: viewingPastRef() })
    }
  }
}

export interface MonitorUsageStats {
  opens: number
  viewersCount: number
  secondsViewed: number
  firstOpenAt: number | null
  lastOpenAt: number | null
  devices: { movil?: number; escritorio?: number }
  shiftViews: { actual?: number; anteriores?: number }
  byDay: Record<string, { opens: number; secs: number; viewers: string[] }>
  byHour: Record<string, number>
  viewers: Record<string, { firstSeen: number; lastSeen: number; opens?: number; secs?: number; device?: string }>
}

/**
 * Estadísticas de uso del link. Solo para gente de la app (las reglas exigen
 * sesión): quien abre el link mira el turno, no quiénes más lo abrieron.
 */
export function subscribeMonitorStats(
  token: string,
  onUpdate: (stats: MonitorUsageStats | null) => void,
): () => void {
  return onSnapshot(
    doc(db, 'publicShiftMonitorStats', token),
    (snap) => onUpdate(snap.exists() ? (snap.data() as MonitorUsageStats) : null),
    () => onUpdate(null),
  )
}

/** Dispositivos con actividad en los últimos `min` minutos. */
export function contarMirandoAhora(stats: MonitorUsageStats | null, min = 10): number {
  if (!stats?.viewers) return 0
  const corte = Date.now() - min * 60_000
  return Object.values(stats.viewers).filter(v => (v.lastSeen || 0) >= corte).length
}

// ─── Apodos de los aparatos (nota interna) ───────────────────────────────────

/**
 * Nombre que Mantención le pone a cada aparato que abre el monitor
 * ("celular de Control", "PC de la sala").
 *
 * ⚠ Es una nota INTERNA: vive en su propia colección, la lee solo gente con
 * sesión y NUNCA se copia al doc público. Quien abre el link no ve —ni debe
 * ver— cómo lo llamaron del otro lado.
 */
export function subscribeMonitorLabels(
  token: string,
  onUpdate: (labels: Record<string, string>) => void,
): () => void {
  return onSnapshot(
    doc(db, 'publicShiftMonitorLabels', token),
    (snap) => onUpdate((snap.data()?.labels ?? {}) as Record<string, string>),
    () => onUpdate({}),
  )
}

/** Guarda (o borra, con nombre vacío) el apodo de un aparato. */
export async function setMonitorLabel(token: string, viewerId: string, label: string): Promise<void> {
  const limpio = label.trim().slice(0, 40)
  const { setDoc, deleteField } = await import('@/services/firestoreTracked')
  await setDoc(
    doc(db, 'publicShiftMonitorLabels', token),
    { labels: { [viewerId]: limpio || deleteField() }, updatedAt: new Date().toISOString() },
    { merge: true },
  )
}
