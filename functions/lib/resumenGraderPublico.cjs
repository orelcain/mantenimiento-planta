/* GENERADO por scripts/build-resumen-grader.mjs desde apps/pwa/src/pages/monitor/resumenGraderPublico.ts. NO EDITAR A MANO:
   cambiar la regla en la PWA y correr `node scripts/build-resumen-grader.mjs`. */
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// apps/pwa/src/pages/monitor/resumenGraderPublico.ts
var resumenGraderPublico_exports = {};
__export(resumenGraderPublico_exports, {
  CALIBRES_PUBLICADOS: () => CALIBRES_PUBLICADOS,
  VERSION_RESUMEN_GRADER: () => VERSION_RESUMEN_GRADER,
  resumirGraderPublico: () => resumirGraderPublico
});
module.exports = __toCommonJS(resumenGraderPublico_exports);

// apps/pwa/src/services/grader/graderShiftDisplay.ts
var SHIFT_META_TABLE = {
  "Turno 1": {
    label: "Turno 1 \u2014 Ma\xF1ana",
    shortLabel: "T1",
    period: "ma\xF1ana",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sun",
    emoji: "\u2600",
    isDayLike: true,
    scheduleHint: "07:45\u201314:45"
  },
  "Turno 2": {
    label: "Turno 2 \u2014 Tarde",
    shortLabel: "T2",
    period: "tarde",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sunset",
    emoji: "\u{1F305}",
    isDayLike: true,
    scheduleHint: "14:45\u201300:00"
  },
  "Turno 3": {
    label: "Turno 3 \u2014 Noche",
    shortLabel: "T3",
    period: "noche",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Moon",
    emoji: "\u{1F319}",
    isDayLike: false,
    scheduleHint: "00:00\u201307:00"
  },
  // Variante que Shoplogix emite en chonchi los lunes (madrugada 00:00→~07:00).
  // El nombre y horario los define Shoplogix — no asumir que la lista es fija.
  "Turno 1 Lunes": {
    label: "Turno 1 Lunes \u2014 Madrugada",
    shortLabel: "T1L",
    period: "noche",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sunrise",
    emoji: "\u{1F304}",
    isDayLike: false,
    scheduleHint: "00:00\u201307:00 (lunes)"
  },
  // Producción que Shoplogix registró SIN turno asignado (turno no configurado
  // en Shoplogix para esa ventana — caso real: pesca nocturna del domingo
  // 2026-07-05 en Yal, 11.6k ciclos). Se muestra FIEL, nunca disfrazado de
  // un turno con nombre (decisión PR #157).
  "Unscheduled": {
    label: "Sin turno asignado",
    shortLabel: "S/T",
    period: "desconocido",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Clock",
    emoji: "\u23F1",
    isDayLike: false,
    scheduleHint: "ventana sin turno configurado"
  },
  "Turno d\xEDa": {
    label: "Turno d\xEDa",
    shortLabel: "D\xEDa",
    period: "dia",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sun",
    emoji: "\u2600",
    isDayLike: true,
    scheduleHint: "07:45\u201300:00"
  },
  // Filete emite "Turno Dia" (sin tilde y con D mayúscula). Es el mismo
  // concepto que "Turno día" pero con OTRO string: sin esta entrada la tabla
  // caía al FALLBACK y la UI mostraba "?" como nombre del turno.
  "Turno Dia": {
    label: "Turno D\xEDa",
    shortLabel: "D\xEDa",
    period: "dia",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sun",
    emoji: "\u2600",
    isDayLike: true,
    scheduleHint: "07:30\u201315:45"
  },
  /*
   * Filete emite "Turno Noche L" desde el 2026-08-17 (la variante de los lunes,
   * igual que "Turno 1 Lunes" en Chonchi). Sin entrada propia caia en el
   * fallback y la pantalla mostraba «?» donde va el nombre del turno.
   * Sin `scheduleHint`: no se sabe su horario y no se inventa.
   */
  "Turno Noche L": {
    label: "Turno Noche Lunes",
    shortLabel: "NocheL",
    period: "noche",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Sunrise",
    emoji: "\u{1F304}",
    isDayLike: false,
    scheduleHint: ""
  },
  /* Los resumenes historicos que quedaron sin turno atribuido: decirlo, no «?». */
  "Sin turno": {
    label: "Sin turno asignado",
    shortLabel: "S/T",
    period: "desconocido",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted/20",
    borderColorClass: "border-muted-foreground/30",
    iconName: "Clock",
    emoji: "\u23F1",
    isDayLike: false,
    scheduleHint: ""
  },
  "Turno noche": {
    label: "Turno noche",
    shortLabel: "Noche",
    period: "noche-corta",
    textColorClass: "text-muted-foreground",
    bgColorClass: "bg-muted",
    borderColorClass: "border-border",
    iconName: "Moon",
    emoji: "\u{1F319}",
    isDayLike: false,
    scheduleHint: "23:00\u201307:45"
  }
};
var TABLA_NORMALIZADA = Object.fromEntries(
  Object.entries(SHIFT_META_TABLE).map(([k, v]) => [claveNormalizadaDeTurno(k), v])
);
function claveNormalizadaDeTurno(shiftId) {
  return (shiftId || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim().replace(/\s*\*+$/, "");
}

// apps/pwa/src/services/grader/graderAnalyticsThroughput.ts
var CALIBRE_WEIGHT_RANGES = [
  { calibre: "0-2 lb", label: "0-2 lb (0\u2013916 g)", minGrams: 0, maxGrams: 916 },
  { calibre: "2-4 lb", label: "2-4 lb (916\u20131833 g)", minGrams: 916, maxGrams: 1833 },
  { calibre: "4-6 lb", label: "4-6 lb (1833\u20132749 g)", minGrams: 1833, maxGrams: 2749 },
  { calibre: "6-8 lb", label: "6-8 lb (2749\u20133665 g)", minGrams: 2749, maxGrams: 3665 },
  { calibre: "8-10 lb", label: "8-10 lb (3665\u20134581 g)", minGrams: 3665, maxGrams: 4581 },
  { calibre: "10-12 lb", label: "10+ lb (4581\u20139163 g)", minGrams: 4581, maxGrams: 9163 }
];
var MARELEC_MS4_12_SPECS = {
  model: "MS4/12",
  serialNumber: "3943",
  controller: "Marelec Z2",
  // Anchos de cintas (sección 2.3.2)
  beltWidths: {
    zConveyor: 1200,
    // mm
    accelerationBelt: 300,
    // mm (ambas cintas de aceleración)
    gradingBelt: 300
    // mm
  },
  // Dimensiones máximas de producto aceptadas (sección 2.3.2)
  maxProductDimensions: {
    lengthMm: 1100,
    // mm — peces > 110cm → "too long"
    widthMm: 290
    // mm — casi el ancho total de la cinta (300mm)
  },
  // Velocidad máxima de cintas (sección 2.3.2)
  maxBeltSpeedMps: 1.4,
  // Rango y precisión del sistema de pesaje (sección 2.3.2)
  weighingRangeKg: { min: 0, max: 15 },
  weighingPrecision: [
    { rangeKg: { min: 0, max: 5 }, stdevGrams: 20 },
    { rangeKg: { min: 5, max: 15 }, stdevGrams: 50 }
  ],
  // Salidas (sección 2.3.2)
  outputs: 12,
  outputsSide: "right",
  // Layout del Grading Belt — combinación de plano del manual + mediciones en terreno
  //   Largo total: 17179mm (manual sección 2.3.3 — confirmado en planta)
  //   Sensor (Detection Eye, final Accel Belt 2) → Gate 1 pivot: 1300mm (medición 2026-04-11)
  //   Pitch entre pivots consecutivos: 1370mm uniforme (medición 2026-04-11)
  //   Largo paleta flipper: 475mm (medición 2026-04-11)
  gradingBeltLayout: {
    totalLengthMm: 17179,
    // confirmado en planta
    sensorToGate1Mm: 1300,
    // medición real (vs 1370mm estimado del plano)
    gatePitchMm: 1370,
    // medición real pivot-a-pivot (vs 800mm estimado del plano)
    flipperPaddleLengthMm: 475
    // medición real 2026-04-11
  },
  // Parámetros dis1-dis12 del controlador Z2 (valores reales, foto 2026-04-11)
  // dis1=1250 → físico=1300mm → -50mm anticipo (gate 1)
  // Los offsets Z2 vs físico NO son uniformes — calibración individual por flipper:
  //   offsets (mm): [-50,-470,-240,-210,-230,-300,-370,-490,-560,-455,-200,-520]
  // Ver valores completos en DEFAULT_PHYSICAL_CONFIG.z2ProgrammedDistancesMm
  z2Calibration: {
    sensorToGate1Mm: 1250,
    // dis1 real del Z2
    gate1OffsetFromPhysical: -50
    // Z2 dispara 50mm antes del pivot físico (gate 1)
  },
  // Escala de velocidades de cintas según pantalla Z2 "Velocidad cintas"
  // Derivada de: Sorting belt max 1s = 1781 unidades = 1.4 m/s (spec manual)
  // Factor k = 1.4/1781 = 0.000786 m/s por unidad — mismo para las 4 cintas
  // (verificado: ratio max100ms/max1s ≈ 1.787 uniforme en todas las cintas)
  z2BeltSpeedScale: {
    conversionFactorMpsPerUnit: 786e-6,
    maxUnits1s: { zBelt: 554, accel1: 1432, accel2: 1702, sorting: 1781 },
    // Lectura de referencia operativa (26/12/2025, turno normal):
    referenceReadings: { zBelt: 494, accel1: 1313, accel2: 1560, sorting: 1631 },
    // Velocidades calculadas de la referencia (en m/s):
    referenceMps: { zBelt: 0.39, accel1: 1.03, accel2: 1.23, sorting: 1.28 }
  }
};

// apps/pwa/src/services/grader/graderMatrixP0Causes.ts
var MATRIX_CAUSE_ORDER_OFFICIAL = [
  "fuera_de_limites",
  "no_leido_fotocelula",
  "too_close_too_long",
  "puerta_no_preparada"
];
var MATRIX_CAUSE_ORDER_DERIVED = [
  "fuera_de_calibre",
  "fuera_de_calidad",
  "fuera_de_conservacion",
  "fuera_de_producto",
  "otro"
];
var MATRIX_CAUSE_ORDER_ALL = [
  ...MATRIX_CAUSE_ORDER_OFFICIAL,
  ...MATRIX_CAUSE_ORDER_DERIVED
];

// apps/pwa/src/services/grader/graderAnalyticsClassifier.ts
var CAUSE_META = {
  fuera_de_rango: {
    label: "Fuera de rango",
    description: "Pieza con peso fuera de todos los rangos de calibre configurados en las compuertas activas."
  },
  fuera_de_limites: {
    label: "Fuera de l\xEDmites",
    description: `Objeto fuera de los par\xE1metros dimensionales del sistema (m\xE1x. ${MARELEC_MS4_12_SPECS.maxProductDimensions.lengthMm}mm largo, ${MARELEC_MS4_12_SPECS.maxProductDimensions.widthMm}mm ancho). La pieza va directo a Gate 0. Causas t\xEDpicas: pez demasiado largo, salm\xF3n mal alineado, doble pieza.`
  },
  no_leido_fotocelula: {
    label: "No le\xEDdo por fotoc\xE9lula",
    description: "El Detection Eye (fotoc\xE9lula al final de Accel Belt 2) no detect\xF3 correctamente la pieza. Puede deberse a suciedad en el lente del sensor, mala calibraci\xF3n, o posicionamiento incorrecto de la pieza. La pieza pasa sin clasificar y va a Gate 0."
  },
  too_close_too_long: {
    label: "Too close or too long",
    description: `Piezas demasiado cerca entre s\xED en la cinta (superan el m\xEDnimo de separaci\xF3n del sistema), o la pieza supera la longitud m\xE1xima admitida (${MARELEC_MS4_12_SPECS.maxProductDimensions.lengthMm}mm). Alta tasa indica congestionamiento: reducir alimentaci\xF3n de pockets o aumentar velocidad de cintas de aceleraci\xF3n.`
  },
  puerta_no_preparada: {
    label: "Puerta no preparada",
    description: "Una compuerta (flipper) no estaba lista cuando el sistema intent\xF3 activarla. Ocurre cuando la pieza anterior a\xFAn est\xE1 pasando por el flipper (problema de timing/sincronizaci\xF3n), o por falla mec\xE1nica del cilindro neum\xE1tico. La pieza va a Gate 0 o a la siguiente compuerta."
  },
  otro: {
    label: "Otro / Desconocido",
    description: "Causa de rechazo no clasificada en las categor\xEDas est\xE1ndar del Z2."
  }
};

// apps/pwa/src/services/grader/graderGateObservations.ts
var CALIBRE_ORDER = CALIBRE_WEIGHT_RANGES.map((r) => r.calibre);

// apps/pwa/src/services/grader/graderSegmenter.ts
var SHIFT_WINDOW_TOLERANCE_MS = 60 * 60 * 1e3;
var PRODUCTION_BLOCK_GAP_MS = 20 * 60 * 1e3;
var MAX_ORPHAN_DISTANCE_MS = 4 * 60 * 60 * 1e3;

// apps/pwa/src/services/grader/graderCalibre.ts
function norm(s) {
  if (s == null) return "";
  return String(s).trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}
var CALIBRE_12_UP = "12-UP lb";
function normalizeCalibre(v) {
  const raw = norm(v);
  if (!raw) return "Other";
  if (raw.includes("fuera") && raw.includes("rango")) return "Other";
  if (raw.includes("out") && raw.includes("range")) return "Other";
  const s = raw.replace(/\s+/g, "").replace("\u2013", "-").replace("\u2014", "-");
  const stripped = s.replace(/^hg/i, "");
  const up = stripped.match(/^(\d+)\s*-?\s*(up|mas|\+)/i);
  if (up) return Number(up[1]) >= 12 ? CALIBRE_12_UP : "10-12 lb";
  if (/10\s*-\s*12/.test(stripped)) return "10-12 lb";
  const m = stripped.match(/(\d+)\s*-\s*(\d+)/);
  if (m) {
    const lb = `${m[1]}-${m[2]} lb`;
    const valid = ["0-2 lb", "2-4 lb", "4-6 lb", "6-8 lb", "8-10 lb", "10-12 lb"];
    return valid.includes(lb) ? lb : "Other";
  }
  const solo = stripped.match(/^(\d+)(lb)?$/);
  if (solo) return Number(solo[1]) >= 12 ? CALIBRE_12_UP : Number(solo[1]) >= 10 ? "10-12 lb" : "Other";
  return "Other";
}

// apps/pwa/src/services/grader/espejo/espejoFilas.ts
var RX_FECHA = /^\d{4}-\d{2}-\d{2}$/;
var RX_HORA = /^\d{2}:\d{2}:\d{2}$/;
var RX_ENTERO = /^\d+$/;
var CAMPOS_PIEZA = 12;
function parsearPesoKg(celda) {
  const limpio2 = celda.replace(/kg/i, "").trim();
  if (!limpio2) return null;
  const normal = limpio2.includes(",") ? limpio2.replace(/\./g, "").replace(",", ".") : limpio2;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}
function parsearFila(cadena) {
  if (typeof cadena !== "string") return null;
  const partes = cadena.split("	");
  if (partes.length < CAMPOS_PIEZA) return null;
  const c = partes.map((x) => x.trim());
  const fecha = c[0] ?? "";
  const hora = c[1] ?? "";
  if (!RX_FECHA.test(fecha) || !RX_HORA.test(hora)) return null;
  const celdaCantidad = c[3] ?? "";
  const celdaGate = c[5] ?? "";
  if (!RX_ENTERO.test(celdaCantidad) || !RX_ENTERO.test(celdaGate)) return null;
  const cantidad = Number(celdaCantidad);
  const gate = Number(celdaGate);
  const ts = `${fecha}T${hora}.000Z`;
  if (Number.isNaN(Date.parse(ts))) return null;
  return {
    cadena,
    ts,
    fecha,
    hora,
    pesoKg: parsearPesoKg(c[2] ?? ""),
    cantidad,
    lote: c[4] ?? "",
    gate,
    calidad: c[6] ?? "",
    conservacion: c[7] ?? "",
    calibre: normalizeCalibre(c[8] ?? ""),
    producto: c[9] ?? "",
    turnoMatrix: (c[10] ?? "").toUpperCase().replace(/^TURNO\s*/, "")
  };
}
function deduplicarCadenas(cadenas) {
  return Array.from(new Set(cadenas));
}
function ordenarPorHora(piezas) {
  return [...piezas].sort((a, b) => {
    if (a.ts !== b.ts) return a.ts < b.ts ? -1 : 1;
    return a.cadena < b.cadena ? -1 : a.cadena > b.cadena ? 1 : 0;
  });
}
function parsearFilas(cadenas) {
  const piezas = [];
  let descartadas = 0;
  for (const cad of deduplicarCadenas(cadenas)) {
    const p = parsearFila(cad);
    if (p) piezas.push(p);
    else descartadas++;
  }
  return { piezas: ordenarPorHora(piezas), descartadas };
}
var MS_TURNO = 13 * 36e5;

// apps/pwa/src/services/grader/espejo/pescaVivo.ts
var gramos = (p) => p.pesoKg !== null && p.cantidad > 0 ? p.pesoKg * 1e3 / p.cantidad : 0;
var ms = (p) => Date.parse(p.ts);
var RANGO_CALIBRE_G = {
  "2-4 lb": [900, 1835],
  "4-6 lb": [1835, 2745],
  "6-8 lb": [2745, 3665],
  "8-10 lb": [3665, 4995],
  "10-12 lb": [4585, 5495],
  "12-UP lb": [5495, Infinity]
};
var PROGRAMA_VIGENCIA_MS = 90 * 6e4;
var SeteoInferido = class {
  porGate = /* @__PURE__ */ new Map();
  constructor(piezas) {
    for (const p of piezas) {
      if (p.gate <= 0) continue;
      const l = this.porGate.get(p.gate) ?? [];
      l.push({ t: ms(p), calibre: p.calibre, calidad: p.calidad, producto: p.producto ?? "", conservacion: p.conservacion ?? "" });
      this.porGate.set(p.gate, l);
    }
    for (const l of this.porGate.values()) l.sort((a, b) => a.t - b.t);
  }
  /** Programa de la gate en `t`: la última pieza a ≤ 90 min antes; si no, la siguiente a ≤ 90 min; si no, la más cercana. */
  programa(gate, t) {
    const a = this.porGate.get(gate);
    if (!a || a.length === 0) return null;
    let lo = 0;
    let hi = a.length - 1;
    let i = -1;
    while (lo <= hi) {
      const m = lo + hi >> 1;
      if (a[m].t <= t) {
        i = m;
        lo = m + 1;
      } else hi = m - 1;
    }
    const p = i >= 0 ? a[i] : null;
    const n = a[i + 1] ?? null;
    if (p && t - p.t < PROGRAMA_VIGENCIA_MS) return p;
    if (n && n.t - t < PROGRAMA_VIGENCIA_MS) return n;
    return p ?? n;
  }
  gates() {
    return [...this.porGate.keys()].sort((a, b) => a - b);
  }
};
function derivarP0(z, seteo, gates = seteo.gates()) {
  const w = gramos(z);
  if (!(w > 10)) return null;
  const t = ms(z);
  const cals = Object.entries(RANGO_CALIBRE_G).filter(([, [a, b]]) => w >= a && w < b).map(([c]) => c);
  const conCal = [];
  for (const g of gates) {
    const p = seteo.programa(g, t);
    if (p && cals.includes(p.calibre)) conCal.push({ gate: g, p });
  }
  const gatesCalibre = {};
  for (const x of conCal) (gatesCalibre[x.p.calibre] ??= []).push(x.gate);
  const causa = conCal.length === 0 ? "sin-gate-peso" : conCal.some((x) => x.p.calidad === z.calidad) ? "tenia-gate" : z.calidad === "D" ? "calidad-d" : "calidad-sin-gate";
  return { causa, calibres: cals, gatesCalibre };
}
var CALIBRES_LB = ["0-2 lb", "2-4 lb", "4-6 lb", "6-8 lb", "8-10 lb", "10-12 lb", "12-UP lb"];
var G_POR_LB = 453.592;
function calibrePorPeso(g) {
  const i = Math.min(CALIBRES_LB.length - 1, Math.max(0, Math.floor(g / G_POR_LB / 2)));
  return CALIBRES_LB[i];
}
function perfil(piezas) {
  let n = 0;
  let prem = 0;
  let kg2 = 0;
  const cal = {};
  const calPeso = {};
  const cali = {};
  for (const p of piezas) {
    const g = gramos(p);
    if (p.gate <= 0 || !(g > 10)) continue;
    n += p.cantidad;
    kg2 += p.pesoKg ?? 0;
    if (p.calidad === "Premium") prem += p.cantidad;
    cal[p.calibre] = (cal[p.calibre] ?? 0) + p.cantidad;
    const cp = calibrePorPeso(g);
    calPeso[cp] = (calPeso[cp] ?? 0) + p.cantidad;
    cali[p.calidad] = (cali[p.calidad] ?? 0) + p.cantidad;
  }
  const pcts = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v / n * 100]));
  const calibrePct = pcts(cal);
  let dom = null;
  for (const [k, v] of Object.entries(calibrePct)) if (!dom || v > dom.pct) dom = { calibre: k, pct: v };
  const calibrePesoPct = pcts(calPeso);
  let domPeso = null;
  for (const [k, v] of Object.entries(calibrePesoPct)) if (!domPeso || v > domPeso.pct) domPeso = { calibre: k, pct: v };
  return {
    piezas: n,
    calibreDominante: dom,
    calibrePct,
    calibrePesoPct,
    dominantePeso: domPeso,
    calidadPct: pcts(cali),
    premiumPct: n > 0 ? prem / n * 100 : null,
    pesoMedioKg: n > 0 ? kg2 / n : null,
    kg: kg2
  };
}
var LOTE_MIN_PIEZAS = 30;
function lotesDelTurno(piezas) {
  const tramos = [];
  for (let i = 0; i < piezas.length; i++) {
    const p = piezas[i];
    const u = tramos[tramos.length - 1];
    if (u && u.lote === p.lote) {
      u.hasta = i;
      u.n += p.cantidad;
    } else tramos.push({ lote: p.lote, desde: i, hasta: i, n: p.cantidad });
  }
  const firmes = [];
  for (const t of tramos) {
    const u = firmes[firmes.length - 1];
    if (u && (t.n < LOTE_MIN_PIEZAS || t.lote === u.lote)) {
      u.hasta = t.hasta;
      if (t.lote === u.lote) u.n += t.n;
      continue;
    }
    firmes.push({ ...t });
  }
  return firmes.map((t) => {
    const del = piezas.slice(t.desde, t.hasta + 1).filter((p) => p.lote === t.lote);
    return { lote: t.lote, desdeTs: piezas[t.desde].ts, hastaTs: piezas[t.hasta].ts, piezas: del.reduce((s, p) => s + p.cantidad, 0), perfil: perfil(del) };
  });
}
function loteVivo(piezas) {
  if (piezas.length === 0) return null;
  const l = lotesDelTurno(piezas);
  const actual = l[l.length - 1];
  const ant = l.length > 1 ? l[l.length - 2] : null;
  return { lote: actual.lote, desdeTs: actual.desdeTs, piezas: actual.piezas, perfil: actual.perfil, anterior: ant ? { lote: ant.lote, perfil: ant.perfil } : null };
}

// apps/pwa/src/services/grader/espejo/motivoP0.ts
var DUENO_DE_MOTIVO = {
  "no leido por fotocelula": "mantencion",
  "puerta no preparada": "seteo",
  "fuera de limites": "seteo"
};
var normMotivo = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
var MOTIVO_CANONICO = {
  "no leido por fotocelula": "No le\xEDdo por fotoc\xE9lula",
  "puerta no preparada": "Puerta no preparada",
  "fuera de limites": "Fuera de l\xEDmites"
};
var claveCruce = (ts, kg2) => `${ts.slice(0, 19)}|${kg2.toFixed(2)}`;
function cruzarPuerta0(piezas, registros) {
  const cola = /* @__PURE__ */ new Map();
  for (const r of registros) {
    if (r.weightKg === void 0 || r.weightKg === null) continue;
    const k = claveCruce(r.ts, r.weightKg);
    const l = cola.get(k) ?? [];
    l.push((r.error ?? "").trim());
    cola.set(k, l);
  }
  return piezas.map((p) => {
    if (p.pesoKg === null) return null;
    const l = cola.get(claveCruce(p.ts, p.pesoKg));
    const motivo = l?.shift();
    return motivo === void 0 ? null : motivo;
  });
}
var grupoVacio = () => ({ pz: 0, kg: 0, exactoPz: 0, estimadoPz: 0 });
function sumar(g, p) {
  g.pz += p.cantidad;
  g.kg += p.kg;
  if (p.exacto) g.exactoPz += p.cantidad;
  else g.estimadoPz += p.cantidad;
}
function clasificarP0(piezas, registros) {
  const seteo = new SeteoInferido(piezas);
  const gates = seteo.gates();
  const g0 = piezas.filter((p) => p.gate === 0);
  const motivos = registros && registros.length > 0 ? cruzarPuerta0(g0, registros) : g0.map(() => null);
  const out = {
    pz: 0,
    kg: 0,
    mantencion: grupoVacio(),
    seteo: grupoVacio(),
    sinReparto: grupoVacio(),
    motivos: {},
    exactitud: "sin-piezas",
    pctExacto: null,
    porPieza: []
  };
  g0.forEach((p, i) => {
    const kg2 = p.pesoKg ?? 0;
    const der = derivarP0(p, seteo, gates);
    const causa = der?.causa ?? null;
    const motivo = motivos[i] ?? null;
    const duenoExacto = motivo !== null ? DUENO_DE_MOTIVO[normMotivo(motivo)] : void 0;
    let dueno;
    let exacto = false;
    if (duenoExacto) {
      dueno = duenoExacto;
      exacto = true;
    } else if (causa === null) {
      dueno = "sin-reparto";
    } else {
      dueno = causa === "tenia-gate" ? "mantencion" : "seteo";
    }
    const pieza = { ts: p.ts, cantidad: p.cantidad, kg: kg2, dueno, motivo, exacto, causa, calidad: p.calidad, calibres: der?.calibres ?? [], gatesCalibre: der?.gatesCalibre ?? {} };
    out.porPieza.push(pieza);
    out.pz += p.cantidad;
    out.kg += kg2;
    sumar(dueno === "mantencion" ? out.mantencion : dueno === "seteo" ? out.seteo : out.sinReparto, pieza);
    if (motivo !== null) {
      const clave = MOTIVO_CANONICO[normMotivo(motivo)] ?? motivo;
      const m = out.motivos[clave] ?? { pz: 0, kg: 0 };
      m.pz += p.cantidad;
      m.kg += kg2;
      out.motivos[clave] = m;
    }
  });
  if (out.pz > 0) {
    const exactoPz = out.mantencion.exactoPz + out.seteo.exactoPz + out.sinReparto.exactoPz;
    out.pctExacto = exactoPz / out.pz * 100;
    out.exactitud = exactoPz === 0 ? "estimado" : exactoPz === out.pz ? "exacto" : "mixto";
  }
  return out;
}
var RAFAGA_VENTANA_MS = 15 * 6e4;
var ROTULO_ESTIMADO = {
  "tenia-gate": "Fotoc\xE9lula o puerta (estimado)",
  "calidad-sin-gate": "Sin gate para su calidad (estimado)",
  "sin-gate-peso": "Sin gate para su peso (estimado)",
  "calidad-d": "Calidad D (estimado)"
};

// apps/pwa/src/services/grader/espejo/espejoP0.ts
var RX_FECHA2 = /^\d{4}-\d{2}-\d{2}$/;
var RX_HORA2 = /^\d{2}:\d{2}:\d{2}$/;
var RX_ENTERO2 = /^\d+$/;
var CAMPOS_P0 = 12;
function gramos2(celda) {
  let limpio2 = celda.replace(/g(r(amos)?)?$/i, "").trim();
  if (!limpio2) return void 0;
  if (/^\d{1,3}(\.\d{3})+$/.test(limpio2)) limpio2 = limpio2.replace(/\./g, "");
  const n = parsearPesoKg(limpio2);
  return n === null ? void 0 : n;
}
function parsearFilaP0(cadena) {
  if (typeof cadena !== "string") return null;
  const partes = cadena.split("	");
  if (partes.length < CAMPOS_P0) return null;
  const c = partes.map((x) => x.trim());
  const fecha = c[2] ?? "";
  const hora = c[3] ?? "";
  if (!RX_FECHA2.test(fecha) || !RX_HORA2.test(hora)) return null;
  const ts = `${fecha}T${hora}.000Z`;
  if (Number.isNaN(Date.parse(ts))) return null;
  const celdaCantidad = c[6] ?? "";
  const pieces = RX_ENTERO2.test(celdaCantidad) ? Number(celdaCantidad) : 1;
  const porPieza = gramos2(c[10] ?? "");
  let weightKg = parsearPesoKg(c[8] ?? "") ?? void 0;
  if (weightKg !== void 0 && weightKg > 5e3) weightKg = weightKg / 1e3;
  if (weightKg === void 0 && porPieza !== void 0 && porPieza > 0) weightKg = porPieza * pieces / 1e3;
  const r = { ts, pieces, error: c[9] ?? "" };
  if (weightKg !== void 0) r.weightKg = weightKg;
  if (porPieza !== void 0) r.weightPerPieceGrams = porPieza;
  if (c[7]) r.quality = c[7];
  if (c[1]) r.lot = c[1];
  return r;
}
function registrosP0(cadenas) {
  const out = [];
  for (const cad of new Set(cadenas)) {
    const r = parsearFilaP0(cad);
    if (r) out.push(r);
  }
  return out.sort((a, b) => a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0);
}
function elegirFuenteP0(excel, espejo, ventana) {
  const enVentana = (rs) => {
    if (!rs) return 0;
    if (!ventana) return rs.length;
    let n = 0;
    for (const r of rs) {
      const t = Date.parse(r.ts);
      if (t >= ventana.startMs && t < ventana.endMs) n++;
    }
    return n;
  };
  const nx = enVentana(excel);
  const ne = enVentana(espejo);
  if (nx === 0 && ne === 0) return null;
  if (ne > nx && espejo) return { registros: espejo, fuente: "espejo" };
  return { registros: excel, fuente: "excel" };
}

// apps/pwa/src/pages/monitor/gatesPublicar.ts
var MIN = 6e4;
var N_GATES = 13;
var META_CIERRES = 4;
var META_MIN_PIEZAS = 30;
var GATE_FUERA_MIN = 30;
var EVIDENCIA_PZ = 30;
var PUB_MIN = 60;
var PUB_P0_MIN = 20;
var PUB_LOTES = 6;
var PUB_PIEZAS_S = 240;
var esCierre = (p) => p.cantidad === 0 && p.gate >= 1 && p.gate < N_GATES && /^no aplicable$/i.test((p.cadena.split("	")[2] ?? "").trim());
function eventosDe(piezas, p0) {
  const out = [];
  let k = 0;
  for (const p of piezas) {
    const q = p.gate === 0 ? p0[k++] : void 0;
    const cierre = esCierre(p);
    if (p.gate < 0 || p.gate >= N_GATES || !cierre && !(p.cantidad > 0)) continue;
    out.push({
      t: Date.parse(p.ts),
      g: p.gate,
      n: p.cantidad,
      cierre,
      lote: p.lote,
      cg: p.pesoKg != null && p.cantidad > 0 ? Math.round(p.pesoKg * 100 / p.cantidad) : null,
      calibre: p.calibre,
      calidad: p.calidad,
      firma: `${p.calibre}|${p.calidad}|${p.conservacion}|${p.producto}`,
      ...q ? { p0: q } : {}
    });
  }
  return out;
}
function programaVigente(ps) {
  if (ps.length === 0) return null;
  const racha = (j2) => j2 >= 2 && ps[j2].firma === ps[j2 - 1].firma && ps[j2].firma === ps[j2 - 2].firma;
  let j = ps.length - 1;
  while (j >= 2 && !racha(j)) j--;
  if (!racha(j)) return { i: ps.length - 1, e: ps[ps.length - 1] };
  const e = ps[j];
  let i = j;
  for (let x = j; x >= 0; x--) {
    if (ps[x].firma === e.firma) i = x;
    else if (racha(x)) break;
  }
  return { i, e };
}
function limitesDe(porGate, t, primeraMs) {
  const desdeMs = t - GATE_FUERA_MIN * MIN;
  const vistas = /* @__PURE__ */ new Set();
  const grupos = /* @__PURE__ */ new Map();
  for (let g = 1; g < N_GATES; g++) {
    const ps = porGate[g];
    for (let j = ps.length - 1; j >= 0 && ps[j].t > desdeMs; j--) vistas.add(ps[j].calidad);
    const v = programaVigente(ps);
    if (!v || ps[ps.length - 1].t <= desdeMs) continue;
    const delQ = grupos.get(v.e.calidad) ?? /* @__PURE__ */ new Map();
    grupos.set(v.e.calidad, delQ);
    const x = delQ.get(v.e.calibre) ?? { min: Infinity, max: -Infinity, n: 0, desde: 0, gates: [] };
    delQ.set(v.e.calibre, x);
    x.gates.push(g);
    x.desde = Math.max(x.desde, ps[v.i].t);
    for (let j = v.i; j < ps.length; j++) {
      const p = ps[j];
      if (p.firma !== v.e.firma || p.cg == null) continue;
      x.min = Math.min(x.min, p.cg);
      x.max = Math.max(x.max, p.cg);
      x.n += p.n;
    }
  }
  const porCalidad = /* @__PURE__ */ new Map();
  for (const [calidad, m] of grupos) {
    const o = [...m.values()].filter((x) => x.n > 0).sort((a, b) => a.min - b.min);
    const huecos = [];
    for (let i = 1; i < o.length; i++) {
      const a = o[i - 1];
      const b = o[i];
      const tope = Math.max(...o.slice(0, i).map((x) => x.max));
      if (a.n >= EVIDENCIA_PZ && b.n >= EVIDENCIA_PZ && tope === a.max && b.min - a.max > 1) huecos.push({ calidad, lo: a.max, hi: b.min, desde: Math.max(a.desde, b.desde), baja: a.gates, alta: b.gates });
    }
    const p = o[0];
    porCalidad.set(calidad, { minimo: p && p.n >= EVIDENCIA_PZ ? { cg: p.min, desde: p.desde } : null, huecos });
  }
  return { vistas: t - primeraMs >= GATE_FUERA_MIN * MIN ? vistas : null, porCalidad };
}
function nombreGates(gs) {
  if (gs.length > 2 && gs.every((g, i) => i === 0 || g === gs[i - 1] + 1)) return `G${gs[0]}\u2013G${gs[gs.length - 1]}`;
  const n = gs.map((g) => `G${g}`);
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}` : n.join("");
}
var kg = (cg) => `${Math.floor(cg / 100)},${String(cg % 100).padStart(2, "0")}`;
var nombreCalidad = (c) => /^(premium|industrial)$/i.test(c) ? c : `Calidad ${c.replace(/^calidad\s*/i, "")}`;
function causaDe(e, lim) {
  const q = e.p0;
  const d = q?.dueno ?? "sin-reparto";
  if (!q || d === "sin-reparto") return { r: "Sin peso, no se puede clasificar", d };
  if (!q.exacto) return { r: q.causa && ROTULO_ESTIMADO[q.causa] || "Sin motivo de Matrix (estimado)", d };
  const motivo = MOTIVO_CANONICO[normMotivo(q.motivo ?? "")] ?? q.motivo ?? "";
  if (motivo !== "Fuera de l\xEDmites") return { r: motivo, d };
  if (lim.vistas && e.calidad && !lim.vistas.has(e.calidad)) return { r: `${nombreCalidad(e.calidad)}, ninguna gate la recibe`, d };
  const l = lim.porCalidad.get(e.calidad);
  if (l && e.cg != null) {
    const h = l.huecos.find((x) => e.cg > x.lo && e.cg < x.hi && e.t >= x.desde);
    if (h) {
      return {
        r: `${nombreCalidad(h.calidad)} de ${kg(h.lo + 1)} a ${kg(h.hi - 1)} kg`,
        d,
        h: true,
        x: `${nombreGates(h.baja)} ${h.baja.length > 1 ? "reciben" : "recibe"} hasta ${kg(h.lo)} y ${nombreGates(h.alta)} desde ${kg(h.hi)}.`
      };
    }
    if (l.minimo && e.cg < l.minimo.cg && e.t >= l.minimo.desde) return { r: "Livianas, ninguna gate recibe ese peso", d };
  }
  return { r: "Fuera de l\xEDmites", d };
}
function bines(eventos, hastaMs) {
  const bin = new Array(N_GATES).fill(0);
  const cierres = Array.from({ length: N_GATES }, () => []);
  for (const e of eventos) {
    if (e.t >= hastaMs) break;
    if (e.cierre) {
      cierres[e.g].push(bin[e.g]);
      bin[e.g] = 0;
    } else bin[e.g] += e.n;
  }
  return { bin, cierres };
}
function publicarGates(piezas, p0) {
  const eventos = eventosDe(piezas, p0);
  const porGate = Array.from({ length: N_GATES }, () => []);
  for (const e of eventos) if (!e.cierre) porGate[e.g].push(e);
  const reales = eventos.filter((e) => !e.cierre);
  if (reales.length === 0) return null;
  const primeraMs = reales[0].t;
  const ultimaMs = reales[reales.length - 1].t;
  const finMin = Math.floor(ultimaMs / MIN) + 1;
  const t0Min = Math.max(Math.floor(primeraMs / MIN), finMin - PUB_MIN);
  const min = finMin - t0Min;
  const antes = bines(eventos, t0Min * MIN);
  const lim = limitesDe(porGate, ultimaMs, primeraMs);
  const n = Array.from({ length: N_GATES }, () => new Array(min).fill(0));
  const cierres = Array.from({ length: N_GATES }, () => []);
  const causas = [];
  const porCausa = /* @__PURE__ */ new Map();
  const d = ultimaMs / 1e3 - PUB_PIEZAS_S;
  let s = "";
  for (const e of eventos) {
    const i = Math.floor(e.t / MIN) - t0Min;
    if (i < 0 || i >= min) continue;
    const seg = e.t / 1e3 - d;
    const suelta = seg >= 0 && seg <= PUB_PIEZAS_S;
    const ss = seg.toString(36).padStart(2, "0");
    if (e.cierre) {
      cierres[e.g].push(`${i}:${n[e.g][i]}`);
      if (suelta) s += ss + String.fromCharCode(64 + e.g);
      continue;
    }
    n[e.g][i] += e.n;
    let que = e.g.toString(36);
    if (e.g === 0 && i >= min - PUB_P0_MIN) {
      const c = causaDe(e, lim);
      let j = causas.findIndex((x) => x.r === c.r && x.d === c.d);
      if (j < 0) j = causas.push(c) - 1;
      porCausa.set(`${i}:${j}`, (porCausa.get(`${i}:${j}`) ?? 0) + e.n);
      que += j.toString(36);
    }
    if (suelta) s += (ss + que).repeat(e.n);
  }
  const porLote = /* @__PURE__ */ new Map();
  for (const e of porGate.flat().sort((x, y) => x.t - y.t)) {
    const c = porLote.get(e.lote) ?? new Array(N_GATES).fill(0);
    c[e.g] += e.n;
    porLote.delete(e.lote);
    porLote.set(e.lote, c);
  }
  return {
    t0Min,
    min,
    lotes: [...porLote].reverse().slice(0, PUB_LOTES).map(([l, c]) => ({ l, n: c.map((x) => x || "").join(",") })),
    g: porGate.map((ps, g) => {
      const v = g ? programaVigente(ps)?.e : void 0;
      return {
        n: n[g].map((x) => x || "").join(","),
        tot: ps.reduce((a, e) => a + e.n, 0),
        cal: v?.calibre ?? "",
        q: v?.calidad ?? "",
        b: g ? antes.bin[g] : 0,
        cs: antes.cierres[g].filter((x) => x >= META_MIN_PIEZAS).slice(-META_CIERRES),
        c: cierres[g].join(",")
      };
    }),
    p0: [...porCausa].map(([k, x]) => `${k}:${x}`).join(","),
    causas,
    pz: { d, s }
  };
}

// apps/pwa/src/pages/monitor/p0Historial.ts
var DETENCION_S = 60;
var CERCA_S = 60;
function grupoDe(gramos4, calidad) {
  if (!(gramos4 > 0)) return "";
  return `${calibrePorPeso(gramos4)} \xB7 ${calidad.trim() || "sin calidad"}`;
}
function cercaDeDetencion(reales) {
  const t = reales.map((p) => Math.floor(Date.parse(p.ts) / 1e3));
  const out = t.map(() => false);
  if (t.length === 0) return out;
  let reinicio = t[0];
  for (let i = 0; i < t.length; i++) {
    if (i > 0 && t[i] - t[i - 1] > DETENCION_S) reinicio = t[i];
    if (reinicio !== t[0] && t[i] - reinicio < CERCA_S) out[i] = true;
  }
  let antesHueco = Infinity;
  for (let i = t.length - 1; i >= 0; i--) {
    if (i < t.length - 1 && t[i + 1] - t[i] > DETENCION_S) antesHueco = t[i];
    if (antesHueco - t[i] < CERCA_S) out[i] = true;
  }
  return out;
}
function tablaHistorial(reales, det, p0) {
  const g = [];
  const n = [];
  const d = [];
  const idx = (k) => {
    let i = g.indexOf(k);
    if (i < 0) {
      i = g.push(k) - 1;
      n.push(0);
      d.push(0);
    }
    return i;
  };
  reales.forEach((p2, i) => {
    if (p2.pesoKg == null || !(p2.pesoKg > 0)) return;
    const k = grupoDe(Math.round(p2.pesoKg * 1e3 / p2.cantidad), p2.calidad);
    const j = idx(k);
    n[j] += p2.cantidad;
    if (det[i]) d[j] += p2.cantidad;
  });
  const m = [];
  const filas = /* @__PURE__ */ new Map();
  for (const q of p0) {
    const k = grupoDe(q.g, q.calidad);
    if (!k) continue;
    if (!m.includes(q.motivo)) m.push(q.motivo);
    const clave = `${idx(k)}:${m.indexOf(q.motivo)}${q.est ? ":1" : ""}`;
    const x = filas.get(clave) ?? [0, 0];
    x[0] += q.n;
    if (q.det) x[1] += q.n;
    filas.set(clave, x);
  }
  const p = [...filas].map(([k, [a, b]]) => {
    const [gi, mi, e] = k.split(":");
    return [gi, mi, a, b, e].filter((x) => x !== void 0).join(":");
  }).join(",");
  return { g, n, d, m, p };
}
var RANGO_MS = 30 * 6e4;
var gramos3 = (p) => p.pesoKg != null && p.pesoKg > 0 ? Math.round(p.pesoKg * 1e3 / p.cantidad) : 0;
function contextoFoto(reales, i, destino, ms2 = reales.map((q) => Date.parse(q.ts))) {
  const t = ms2[i];
  const vecina = (k) => reales[k] ? { s: Math.abs(Math.round((ms2[k] - t) / 1e3)), g: gramos3(reales[k]), gate: reales[k].gate } : null;
  let lo = Infinity;
  let hi = -Infinity;
  let n = 0;
  if (destino.length > 0) {
    let a = i;
    while (a > 0 && t - ms2[a - 1] <= RANGO_MS) a--;
    for (let k = a; k < reales.length && ms2[k] - t <= RANGO_MS; k++) {
      const q = reales[k];
      if (k === i) continue;
      const g = gramos3(q);
      if (!g || !destino.some((x) => x.gate === q.gate && x.calibre === q.calibre && x.calidad === q.calidad)) continue;
      n++;
      if (g < lo) lo = g;
      if (g > hi) hi = g;
    }
  }
  const ok = n >= 5 && hi > lo;
  return { ant: vecina(i - 1), sig: vecina(i + 1), lo: ok ? lo : 0, hi: ok ? hi : 0 };
}
function textoContexto(c) {
  const v = (x) => x ? `${x.s}.${x.g}.${x.gate}` : "..";
  return `${v(c.ant)}.${v(c.sig)}.${c.lo ? `${c.lo}.${c.hi}` : "."}`;
}

// apps/pwa/src/pages/monitor/p0Grader.ts
var CORTE_TRAMO_MS = 10 * 6e4;
var TRAMO_MIN_PZ = 30;
var CERO_GATES = 10;
var CERO_MS = 6e4;
var TOPE_PIEZAS_P0 = 2e3;
var FUERA = "Fuera de l\xEDmites";
var FOTO = "No le\xEDdo por fotoc\xE9lula";
var JUNTA = "Too close or too long";
var PUERTA = "Puerta no preparada";
var SIN_PESO = "Sin peso";
function motivoDe(q) {
  const n = normMotivo(q.motivo ?? "");
  if (n.startsWith("too close")) return JUNTA;
  if (n) return MOTIVO_CANONICO[n] ?? q.motivo.trim();
  return q.dueno === "mantencion" ? FOTO : q.dueno === "seteo" ? FUERA : SIN_PESO;
}
var FUERA_CALIDAD = "Fuera de calidad";
var FUERA_CALIBRE = "Fuera de calibre";
var CON_GATE = "Con gate disponible";
var CON_GATE_CIERRE = "Con gate disponible, posible cierre de gate";
var SIN_DATOS = "Sin peso o calidad para saberlo";
var PRUEBA_MS = 30 * 6e4;
var CIERRE_MS = 2e4;
var SEGURO_G = {
  "2-4 lb": [1e3, 1835],
  "4-6 lb": [1835, 2745],
  "6-8 lb": [2745, 3665],
  "8-10 lb": [3665, 4585],
  "10-12 lb": [5100, 5495],
  "12-UP lb": [5495, 8e3]
};
function detallador(piezas) {
  const seteo = new SeteoInferido(piezas);
  const porGate = /* @__PURE__ */ new Map();
  const cierres = [];
  for (const p of piezas) {
    const t = Date.parse(p.ts);
    if (esCierre(p)) cierres.push({ t, gate: p.gate });
    else if (p.gate > 0 && p.cantidad > 0 && p.pesoKg != null) {
      const l = porGate.get(p.gate) ?? [];
      l.push({ t, g: p.pesoKg * 1e3 / p.cantidad, calibre: p.calibre, calidad: p.calidad });
      porGate.set(p.gate, l);
    }
  }
  const recibia = (gate, pr, t, g) => {
    const s = SEGURO_G[pr.calibre];
    if (s && g >= s[0] && g < s[1]) return true;
    const cerca = porGate.get(gate).filter((x) => x.calibre === pr.calibre && x.calidad === pr.calidad && Math.abs(x.t - t) <= PRUEBA_MS);
    const encierra = (l) => l.some((x) => x.g <= g) && l.some((x) => x.g >= g);
    const despues = cerca.filter((x) => x.t > t);
    return encierra(cerca.filter((x) => x.t <= t)) && (despues.length === 0 || encierra(despues));
  };
  const reciben = (q) => {
    if (q.causa === null) return null;
    const g = q.kg * 1e3 / q.cantidad;
    const t = Date.parse(q.ts);
    const out = [];
    for (const gate of porGate.keys()) {
      const pr = seteo.programa(gate, t);
      if (pr && q.calibres.includes(pr.calibre) && recibia(gate, pr, t, g)) {
        out.push({ gate, calibre: pr.calibre, calidad: pr.calidad, producto: [pr.producto, pr.conservacion].filter(Boolean).join(" \xB7 ") });
      }
    }
    return out;
  };
  const detalle = (q) => {
    const lista = reciben(q);
    if (lista === null) return SIN_DATOS;
    const t = Date.parse(q.ts);
    const suyas = lista.filter((x) => x.calidad === q.calidad);
    if (suyas.length > 0) return suyas.every((x) => cierres.some((c) => c.gate === x.gate && t - c.t >= 0 && t - c.t <= CIERRE_MS)) ? CON_GATE_CIERRE : CON_GATE;
    if (/^(calidad )?d$/i.test(q.calidad)) return FUERA_CALIDAD;
    if (lista.length === 0) return FUERA_CALIBRE;
    return /^(todas|grado)?$/i.test(q.calidad) ? SIN_DATOS : FUERA_CALIDAD;
  };
  return { detalle, reciben };
}
function puestasEnCero(piezas) {
  const c = piezas.filter(esCierre).map((p) => ({ ms: Date.parse(p.ts), g: p.gate }));
  const out = [];
  for (let i = 0; i < c.length; i++) {
    const gates = /* @__PURE__ */ new Set();
    let j = i;
    for (; j < c.length && c[j].ms - c[i].ms < CERO_MS; j++) gates.add(c[j].g);
    if (gates.size < CERO_GATES) continue;
    const fin = c[j - 1].ms;
    const antes = piezas.filter((p) => p.cantidad > 0 && Date.parse(p.ts) <= fin).pop();
    const despues = piezas.find((p) => p.cantidad > 0 && Date.parse(p.ts) > fin);
    if (!antes?.lote || !despues?.lote || antes.lote === despues.lote) out.push(fin);
    i = j - 1;
  }
  return out;
}
function tramosDe(ms2, ceros = []) {
  const out = [];
  let desde = 0;
  let ini = 0;
  for (let i = 1; i <= ms2.length; i++) {
    if (i < ms2.length && ms2[i] - ms2[i - 1] < CORTE_TRAMO_MS && !ceros.some((c) => c >= ms2[i - 1] && c < ms2[i])) continue;
    if (i - ini >= TRAMO_MIN_PZ) {
      out.push({ desde, hasta: i, marca: ini });
      desde = i;
    }
    ini = i;
  }
  const u = out[out.length - 1];
  if (!u) return ms2.length > 0 ? [{ desde: 0, hasta: ms2.length, marca: 0 }] : [];
  u.hasta = ms2.length;
  return out;
}
function p0ComoGrader(piezas, p0) {
  const reales = piezas.filter((p) => p.cantidad > 0);
  const tramos = tramosDe(reales.map((p) => Date.parse(p.ts)), puestasEnCero(piezas));
  const ceros = () => tramos.map(() => 0);
  const tramoDe = (ts) => {
    let k = 0;
    tramos.forEach((t, i) => {
      if (ts >= reales[t.desde].ts) k = i;
    });
    return k;
  };
  const kg2 = ceros();
  const out = { tramos: tramos.map((t) => ({ d: reales[t.marca].ts.slice(11, 16), h: reales[t.hasta - 1].ts.slice(11, 16) })), pz: ceros(), kg: kg2, motivos: [], est: 0 };
  tramos.forEach((t, k) => {
    for (let i = t.desde; i < t.hasta; i++) {
      const p = reales[i];
      out.pz[k] += p.cantidad;
      if (p.gate > 0) kg2[k] += p.pesoKg ?? 0;
    }
  });
  out.kg = kg2.map(Math.round);
  const sumar2 = (l, r, q) => {
    let x = l.find((y) => y.r === r);
    if (!x) {
      x = { r, n: ceros() };
      l.push(x);
    }
    x.n[tramoDe(q.ts)] += q.cantidad;
  };
  const det = [{ r: CON_GATE, n: ceros() }];
  const detalleDe = detallador(piezas);
  const cod = [];
  const porMin = /* @__PURE__ */ new Map();
  for (const r of [FUERA, FOTO, JUNTA, PUERTA]) out.motivos.push({ r, n: ceros() });
  const g0 = piezas.filter((p) => p.gate === 0);
  const filas = [];
  const cerca = cercaDeDetencion(reales);
  const idxDe = new Map(reales.map((p, i) => [p, i]));
  const msReales = reales.map((p) => Date.parse(p.ts));
  const corteFilas = p0.filter((q) => q.cantidad > 0).length - TOPE_PIEZAS_P0;
  const paraHist = [];
  p0.forEach((q, i) => {
    if (!(q.cantidad > 0)) return;
    const r = motivoDe(q);
    sumar2(out.motivos, r, q);
    const d = r === FUERA ? detalleDe.detalle(q) : null;
    if (d) sumar2(det, d, q);
    const c = d ? `${r}|${d}` : r;
    if (!cod.includes(c)) cod.push(c);
    const k = `${Math.floor(Date.parse(q.ts) / 6e4)}:${cod.indexOf(c)}`;
    porMin.set(k, (porMin.get(k) ?? 0) + q.cantidad);
    if (!q.motivo) out.est += q.cantidad;
    const p = g0[i]?.ts === q.ts ? g0[i] : void 0;
    const kg3 = p ? p.pesoKg : q.kg > 0 ? q.kg : null;
    const reciben = detalleDe.reciben(q);
    filas.push({
      seg: Math.floor(Date.parse(q.ts) / 1e3),
      c: cod.indexOf(c),
      n: q.cantidad,
      g: kg3 != null && kg3 > 0 ? Math.round(kg3 * 1e3 / q.cantidad) : 0,
      calidad: q.calidad,
      lote: p?.lote ?? "",
      // El calibre de la PIEZA, por su peso (la columna «calibre» de Gate 0 es la etiqueta de la gate: siempre «0 - 2 LB»).
      calibre: q.causa === null ? "" : q.calibres.length > 0 ? q.calibres.join(" / ") : CALIBRE_BAJO,
      destino: reciben && reciben.filter((x) => x.calidad === q.calidad),
      otras: reciben ? reciben.filter((x) => x.calidad !== q.calidad) : [],
      producto: p ? [p.producto, p.conservacion].filter(Boolean).join(" \xB7 ") : "",
      // Origen del motivo, publicado en `exacto` (nombre que no cambia): true = el motivo vino de Matrix (Puerta 0), aunque no
      // se haya reconocido al dueño. NO es `q.exacto`, que solo dice si el dueño salió de Matrix.
      exacto: q.motivo != null,
      det: p ? cerca[idxDe.get(p) ?? -1] === true : false
    });
    const f = filas[filas.length - 1];
    if (r === FOTO && p && idxDe.has(p) && filas.length > corteFilas) f.ctx = textoContexto(contextoFoto(reales, idxDe.get(p), f.destino ?? [], msReales));
    paraHist.push({ g: f.g, calidad: q.calidad, motivo: r, n: q.cantidad, det: f.det === true, est: !q.motivo });
  });
  const suma = (x) => x.n.reduce((t, n) => t + n, 0);
  if (suma(out.motivos[0]) > 0) out.motivos[0].det = det.sort((x, y) => suma(y) - suma(x));
  out.cod = cod;
  out.ev = [...porMin].map(([k, n]) => `${k}:${n}`).join(",");
  return { ...out, ...piezasPublicadas(filas), hist: tablaHistorial(reales, cerca, paraHist) };
}
var CALIBRE_BAJO = "0-2 lb";
function piezasPublicadas(filas) {
  const corte = Math.max(0, filas.length - TOPE_PIEZAS_P0);
  const quedan = filas.slice(corte);
  const pp0 = quedan.length > 0 ? Math.floor(quedan[0].seg / 60) : 0;
  const ppCal = [];
  const ppLote = [];
  const ppCalib = [];
  const ppGate = [];
  const ppProd = [];
  const indice = (l, x) => {
    if (!x) return "";
    if (!l.includes(x)) l.push(x);
    return String(l.indexOf(x));
  };
  const gates = (l, vacia) => l == null ? "" : l.length === 0 ? vacia : [...l].sort((a, b) => a.gate - b.gate).map((x) => indice(ppGate, aTextoGate(x))).join(".");
  const pp = quedan.map((f) => [
    f.seg - pp0 * 60,
    f.c,
    f.n === 1 ? "" : f.n,
    f.g,
    indice(ppCal, f.calidad),
    indice(ppLote, f.lote),
    indice(ppCalib, f.calibre),
    gates(f.destino, "-"),
    gates(f.otras, ""),
    indice(ppProd, f.producto),
    f.exacto === false ? "1" : "",
    f.det ? "1" : "",
    f.ctx ?? ""
  ].join(":").replace(/:+$/, "")).join(",");
  return { pp, pp0, ppCal, ppLote, ppCalib, ppGate, ppProd, ...corte > 0 ? { ppCorte: corte } : {} };
}
var limpio = (s) => s.replace(/[|:,]/g, " ").trim();
var aTextoGate = (x) => `${x.gate}|${limpio(x.calibre)}|${limpio(x.calidad)}|${limpio(x.producto)}`;

// apps/pwa/src/pages/monitor/tarjetasEvDatos.ts
var MIN_MS = 6e4;
var minAbs = (ms2) => Math.floor(ms2 / MIN_MS);
function graderPorMinuto(piezas, iniMs, finMs, mant) {
  const t0 = minAbs(iniMs) * MIN_MS;
  const N = Math.ceil((finMs - t0) / MIN_MS);
  if (!(finMs > iniMs) || !(N > 0)) return null;
  const z = () => new Array(N).fill(0);
  const out = { t0Min: t0 / MIN_MS, n: z(), p0: z(), g: z(), kg: z(), lotes: [] };
  if (mant) out.pm = z();
  const lotes = /* @__PURE__ */ new Map();
  for (const p of piezas) {
    const ms2 = Date.parse(p.ts);
    if (!(ms2 >= iniMs && ms2 < finMs) || !(p.cantidad > 0)) continue;
    const i = Math.floor((ms2 - t0) / MIN_MS);
    let l = lotes.get(p.lote);
    if (!l) {
      l = { lote: p.lote, desde: i, hasta: i + 1, n: 0, p0: 0, g: 0, kg: 0 };
      lotes.set(p.lote, l);
    }
    l.desde = Math.min(l.desde, i);
    l.hasta = Math.max(l.hasta, i + 1);
    out.n[i] += p.cantidad;
    l.n += p.cantidad;
    if (p.gate === 0) {
      out.p0[i] += p.cantidad;
      l.p0 += p.cantidad;
    } else {
      out.g[i] += p.cantidad;
      l.g += p.cantidad;
      if (p.pesoKg != null) {
        const c = Math.round(p.pesoKg * 100);
        out.kg[i] += c;
        l.kg += c;
      }
    }
  }
  out.lotes = [...lotes.values()].sort((a, b) => a.desde - b.desde);
  if (mant && out.pm) for (const q of mant) {
    const ms2 = Date.parse(q.ts);
    if (ms2 >= iniMs && ms2 < finMs) out.pm[Math.floor((ms2 - t0) / MIN_MS)] += q.cantidad;
  }
  return out;
}

// apps/pwa/src/pages/monitor/resumenGraderPublico.ts
var VERSION_RESUMEN_GRADER = 2;
var CALIBRES_PUBLICADOS = 3;
function resumirGraderPublico(args) {
  const { startMs, endMs } = args;
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return null;
  const ini = new Date(startMs).toISOString();
  const fin = new Date(endMs).toISOString();
  const pz = parsearFilas(args.filasPiezas).piezas.filter((p) => p.ts >= ini && p.ts < fin);
  if (pz.length === 0) return null;
  let piezas = 0;
  let g0 = 0;
  let piezasSalida = 0;
  let kgSalida = 0;
  let conPeso = 0;
  const porCalibre = /* @__PURE__ */ new Map();
  for (const p of pz) {
    piezas += p.cantidad;
    if (p.gate === 0) {
      g0 += p.cantidad;
      continue;
    }
    piezasSalida += p.cantidad;
    if (p.pesoKg !== null) {
      kgSalida += p.pesoKg;
      conPeso += p.cantidad;
    }
    porCalibre.set(p.calibre, (porCalibre.get(p.calibre) ?? 0) + p.cantidad);
  }
  const ventana = { startMs, endMs };
  const espejoP0 = registrosP0(args.filasP0);
  const fuente = elegirFuenteP0(args.p0Excel ?? null, espejoP0.length > 0 ? espejoP0 : null, ventana);
  const registros = fuente ? fuente.registros.filter((r) => r.ts >= ini && r.ts < fin) : null;
  const reparto = clasificarP0(pz, registros);
  const orden = [...porCalibre.entries()].sort((a, b) => b[1] - a[1]);
  const pct2 = (n) => piezasSalida > 0 ? n / piezasSalida * 100 : 0;
  const principales = orden.slice(0, CALIBRES_PUBLICADOS);
  const lote = loteVivo(pz)?.lote ?? null;
  const gates = args.conGates ? publicarGates(pz, reparto.porPieza) : null;
  return {
    v: VERSION_RESUMEN_GRADER,
    ultima: pz[pz.length - 1].ts.slice(11, 16),
    piezas,
    g0,
    p0Pct: piezas > 0 ? g0 / piezas * 100 : null,
    mantencionPz: reparto.mantencion.pz,
    seteoPz: reparto.seteo.pz,
    sinRepartoPz: reparto.sinReparto.pz,
    exactoPct: reparto.pctExacto,
    fuenteP0: fuente?.fuente ?? null,
    piezasSalida,
    kgSalida,
    pesoMedioKg: conPeso > 0 ? kgSalida / conPeso : null,
    calibres: principales.map(([calibre, n]) => ({ calibre, pct: pct2(n) })),
    otrosPct: pct2(orden.slice(CALIBRES_PUBLICADOS).reduce((s, [, n]) => s + n, 0)),
    lote: lote && lote !== "" ? lote : null,
    min: graderPorMinuto(pz, startMs, endMs, reparto.porPieza.filter((q) => q.dueno === "mantencion")),
    p0Grader: p0ComoGrader(pz, reparto.porPieza),
    ...gates ? { gates } : {}
  };
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  CALIBRES_PUBLICADOS,
  VERSION_RESUMEN_GRADER,
  resumirGraderPublico
});
