/*
 * Pure Airport Manager rules, ported from Gaming/airport-manager.js.
 * No Phaser, no DOM: the scene renders a SimState and the campaign
 * validator flies the greedy autopilot headlessly.
 */

export const MAX_DELAYS = 3;
export const MAX_HOLDING = 5;
export const APPROACH_SPEED = 190;
export const TAXI_SPEED = 80;
export const TAKEOFF_SPEED = 240;
export const ROLL_EXIT_X = 910;

export interface Ring {
  x: number;
  y: number;
}

export interface Runway {
  id: number;
  x0: number;
  x1: number;
  y: number;
}

export interface Gate {
  id: number;
  x: number;
  y: number;
}

export interface HoldPattern {
  cx: number;
  cy: number;
  r0: Ring;
  r1: Ring;
  speed: number;
}

export interface Terminal {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
}

export interface Tower {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtraBuilding {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  h: number;
  c: [string, string, string];
}

export interface AirportTheme {
  sky: [string, string];
  grass: string;
  night: number;
  rain: number;
  label: string;
}

export interface AirportLayout {
  id: string;
  name: string;
  seed: number;
  wind: number;
  theme: AirportTheme;
  runways: Runway[];
  gates: Gate[];
  hold: HoldPattern;
  terminal: Terminal;
  tower: Tower;
  taxiY: number;
  road?: number;
  extras: ExtraBuilding[];
  water?: Array<[number, number]>;
  fuel?: number;
  radar?: number;
  hangar?: number;
  parked?: Array<[number, number]>;
}

/* Ported verbatim from Gaming/airport-manager.js LAYOUTS (label separator fixed). */
export const LAYOUTS: readonly AirportLayout[] = [
  {
    id: "hub",
    name: "Central Hub",
    seed: 101,
    wind: 240,
    theme: {
      sky: [
        "#bae6fd",
        "#e0f2fe"
      ],
      grass: "#79b57e",
      night: 0,
      rain: 0,
      label: "DAY · WIND 240/8"
    },
    runways: [
      {
        id: 0,
        x0: 60,
        x1: 840,
        y: 396
      },
      {
        id: 1,
        x0: 60,
        x1: 840,
        y: 454
      }
    ],
    gates: [
      {
        id: 0,
        x: 180,
        y: 296
      },
      {
        id: 1,
        x: 440,
        y: 296
      },
      {
        id: 2,
        x: 700,
        y: 296
      }
    ],
    hold: {
      cx: 440,
      cy: 108,
      r0: {
        x: 112,
        y: 56
      },
      r1: {
        x: 190,
        y: 96
      },
      speed: 0.55
    },
    terminal: {
      x0: 130,
      y0: 242,
      x1: 750,
      y1: 278,
      h: 26
    },
    tower: {
      x: 100,
      y: 336,
      w: 40,
      h: 56
    },
    taxiY: 454,
    road: 500,
    extras: [
      {
        x0: 70,
        y0: 186,
        x1: 150,
        y1: 218,
        h: 14,
        c: [
          "#bfdbfe",
          "#7dd3fc",
          "#38bdf8"
        ]
      }
    ]
  },
  {
    id: "regional",
    name: "Regional Field",
    seed: 202,
    wind: 190,
    theme: {
      sky: [
        "#fbcfe8",
        "#fed7aa"
      ],
      grass: "#8faf7e",
      night: 0,
      rain: 0,
      label: "SUNSET · WIND 190/6"
    },
    runways: [
      {
        id: 0,
        x0: 80,
        x1: 800,
        y: 424
      }
    ],
    gates: [
      {
        id: 0,
        x: 220,
        y: 288
      },
      {
        id: 1,
        x: 420,
        y: 288
      },
      {
        id: 2,
        x: 620,
        y: 288
      }
    ],
    hold: {
      cx: 420,
      cy: 98,
      r0: {
        x: 100,
        y: 52
      },
      r1: {
        x: 168,
        y: 88
      },
      speed: 0.58
    },
    terminal: {
      x0: 170,
      y0: 236,
      x1: 670,
      y1: 266,
      h: 22
    },
    tower: {
      x: 110,
      y: 344,
      w: 36,
      h: 48
    },
    taxiY: 424,
    extras: [
      {
        x0: 60,
        y0: 180,
        x1: 160,
        y1: 214,
        h: 16,
        c: [
          "#dbeafe",
          "#93c5fd",
          "#60a5fa"
        ]
      },
      {
        x0: 730,
        y0: 184,
        x1: 830,
        y1: 216,
        h: 14,
        c: [
          "#dbeafe",
          "#93c5fd",
          "#60a5fa"
        ]
      }
    ]
  },
  {
    id: "crosswind",
    name: "Crosswind Port",
    seed: 303,
    wind: 300,
    theme: {
      sky: [
        "#a5f3fc",
        "#e0f2fe"
      ],
      grass: "#79b57e",
      night: 0,
      rain: 0,
      label: "DAY · XWIND 300/12"
    },
    runways: [
      {
        id: 0,
        x0: 50,
        x1: 830,
        y: 384
      },
      {
        id: 1,
        x0: 180,
        x1: 850,
        y: 462
      }
    ],
    gates: [
      {
        id: 0,
        x: 140,
        y: 292
      },
      {
        id: 1,
        x: 320,
        y: 292
      },
      {
        id: 2,
        x: 500,
        y: 292
      },
      {
        id: 3,
        x: 680,
        y: 292
      }
    ],
    hold: {
      cx: 430,
      cy: 96,
      r0: {
        x: 120,
        y: 54
      },
      r1: {
        x: 198,
        y: 90
      },
      speed: 0.52
    },
    terminal: {
      x0: 100,
      y0: 238,
      x1: 760,
      y1: 270,
      h: 24
    },
    tower: {
      x: 82,
      y: 342,
      w: 38,
      h: 54
    },
    taxiY: 462,
    extras: [
      {
        x0: 730,
        y0: 180,
        x1: 840,
        y1: 214,
        h: 16,
        c: [
          "#bfdbfe",
          "#7dd3fc",
          "#38bdf8"
        ]
      }
    ]
  },
  {
    id: "cargo",
    name: "Cargo Complex",
    seed: 404,
    wind: 270,
    theme: {
      sky: [
        "#0f172a",
        "#334155"
      ],
      grass: "#3f6b4a",
      night: 1,
      rain: 0,
      label: "NIGHT · WIND 270/5"
    },
    runways: [
      {
        id: 0,
        x0: 70,
        x1: 850,
        y: 398
      },
      {
        id: 1,
        x0: 70,
        x1: 850,
        y: 456
      }
    ],
    gates: [
      {
        id: 0,
        x: 130,
        y: 294
      },
      {
        id: 1,
        x: 290,
        y: 294
      },
      {
        id: 2,
        x: 440,
        y: 294
      },
      {
        id: 3,
        x: 590,
        y: 294
      },
      {
        id: 4,
        x: 750,
        y: 294
      }
    ],
    hold: {
      cx: 440,
      cy: 94,
      r0: {
        x: 132,
        y: 50
      },
      r1: {
        x: 214,
        y: 86
      },
      speed: 0.5
    },
    terminal: {
      x0: 90,
      y0: 240,
      x1: 800,
      y1: 270,
      h: 24
    },
    tower: {
      x: 60,
      y: 338,
      w: 36,
      h: 50
    },
    taxiY: 456,
    fuel: 1,
    parked: [
      [
        200,
        340
      ],
      [
        500,
        340
      ]
    ],
    extras: [
      {
        x0: 50,
        y0: 178,
        x1: 170,
        y1: 212,
        h: 18,
        c: [
          "#fde68a",
          "#fbbf24",
          "#d97706"
        ]
      },
      {
        x0: 730,
        y0: 178,
        x1: 850,
        y1: 212,
        h: 18,
        c: [
          "#fde68a",
          "#fbbf24",
          "#d97706"
        ]
      }
    ]
  },
  {
    id: "island",
    name: "Island Hop",
    seed: 505,
    wind: 90,
    theme: {
      sky: [
        "#67e8f9",
        "#cffafe"
      ],
      grass: "#86c98a",
      night: 0,
      rain: 0,
      label: "DAY · SEA BREEZE 090/10"
    },
    runways: [
      {
        id: 0,
        x0: 120,
        x1: 760,
        y: 420
      }
    ],
    gates: [
      {
        id: 0,
        x: 260,
        y: 292
      },
      {
        id: 1,
        x: 460,
        y: 292
      },
      {
        id: 2,
        x: 640,
        y: 292
      }
    ],
    hold: {
      cx: 430,
      cy: 96,
      r0: {
        x: 110,
        y: 52
      },
      r1: {
        x: 180,
        y: 88
      },
      speed: 0.56
    },
    terminal: {
      x0: 210,
      y0: 238,
      x1: 690,
      y1: 268,
      h: 22
    },
    tower: {
      x: 150,
      y: 340,
      w: 34,
      h: 46
    },
    taxiY: 420,
    water: [
      [
        0,
        470
      ],
      [
        880,
        470
      ],
      [
        880,
        520
      ],
      [
        0,
        520
      ]
    ],
    extras: [
      {
        x0: 700,
        y0: 180,
        x1: 800,
        y1: 212,
        h: 14,
        c: [
          "#bae6fd",
          "#7dd3fc",
          "#38bdf8"
        ]
      }
    ]
  },
  {
    id: "coastal",
    name: "Coastal Sunset",
    seed: 606,
    wind: 210,
    theme: {
      sky: [
        "#f97316",
        "#fde68a"
      ],
      grass: "#9ab87a",
      night: 0,
      rain: 0,
      label: "SUNSET · WIND 210/7"
    },
    runways: [
      {
        id: 0,
        x0: 70,
        x1: 820,
        y: 400
      },
      {
        id: 1,
        x0: 140,
        x1: 860,
        y: 458
      }
    ],
    gates: [
      {
        id: 0,
        x: 180,
        y: 292
      },
      {
        id: 1,
        x: 380,
        y: 292
      },
      {
        id: 2,
        x: 580,
        y: 292
      },
      {
        id: 3,
        x: 760,
        y: 292
      }
    ],
    hold: {
      cx: 440,
      cy: 96,
      r0: {
        x: 120,
        y: 52
      },
      r1: {
        x: 196,
        y: 88
      },
      speed: 0.54
    },
    terminal: {
      x0: 130,
      y0: 238,
      x1: 800,
      y1: 268,
      h: 24
    },
    tower: {
      x: 80,
      y: 340,
      w: 36,
      h: 50
    },
    taxiY: 458,
    water: [
      [
        0,
        0
      ],
      [
        880,
        0
      ],
      [
        880,
        40
      ],
      [
        0,
        40
      ]
    ],
    extras: [
      {
        x0: 60,
        y0: 180,
        x1: 150,
        y1: 212,
        h: 14,
        c: [
          "#fed7aa",
          "#fdba74",
          "#fb923c"
        ]
      }
    ]
  },
  {
    id: "metro",
    name: "Metro International",
    seed: 707,
    wind: 250,
    theme: {
      sky: [
        "#93c5fd",
        "#dbeafe"
      ],
      grass: "#79b57e",
      night: 0,
      rain: 0,
      label: "DAY · WIND 250/9"
    },
    runways: [
      {
        id: 0,
        x0: 50,
        x1: 840,
        y: 372
      },
      {
        id: 1,
        x0: 50,
        x1: 840,
        y: 424
      },
      {
        id: 2,
        x0: 120,
        x1: 860,
        y: 476
      }
    ],
    gates: [
      {
        id: 0,
        x: 120,
        y: 288
      },
      {
        id: 1,
        x: 260,
        y: 288
      },
      {
        id: 2,
        x: 400,
        y: 288
      },
      {
        id: 3,
        x: 540,
        y: 288
      },
      {
        id: 4,
        x: 680,
        y: 288
      },
      {
        id: 5,
        x: 800,
        y: 288
      }
    ],
    hold: {
      cx: 440,
      cy: 92,
      r0: {
        x: 140,
        y: 48
      },
      r1: {
        x: 220,
        y: 84
      },
      speed: 0.5
    },
    terminal: {
      x0: 80,
      y0: 234,
      x1: 840,
      y1: 264,
      h: 26
    },
    tower: {
      x: 40,
      y: 330,
      w: 36,
      h: 52
    },
    taxiY: 476,
    road: 505,
    radar: 1,
    parked: [
      [
        300,
        330
      ],
      [
        620,
        330
      ]
    ],
    extras: [
      {
        x0: 760,
        y0: 176,
        x1: 860,
        y1: 210,
        h: 16,
        c: [
          "#bfdbfe",
          "#7dd3fc",
          "#38bdf8"
        ]
      }
    ]
  },
  {
    id: "highland",
    name: "Highland Storm",
    seed: 808,
    wind: 320,
    theme: {
      sky: [
        "#475569",
        "#94a3b8"
      ],
      grass: "#5f8f6a",
      night: 0,
      rain: 1,
      label: "RAIN · WIND 320/14"
    },
    runways: [
      {
        id: 0,
        x0: 90,
        x1: 810,
        y: 410
      },
      {
        id: 1,
        x0: 160,
        x1: 850,
        y: 464
      }
    ],
    gates: [
      {
        id: 0,
        x: 200,
        y: 292
      },
      {
        id: 1,
        x: 400,
        y: 292
      },
      {
        id: 2,
        x: 600,
        y: 292
      },
      {
        id: 3,
        x: 760,
        y: 292
      }
    ],
    hold: {
      cx: 430,
      cy: 96,
      r0: {
        x: 118,
        y: 52
      },
      r1: {
        x: 192,
        y: 88
      },
      speed: 0.52
    },
    terminal: {
      x0: 150,
      y0: 238,
      x1: 800,
      y1: 268,
      h: 24
    },
    tower: {
      x: 100,
      y: 340,
      w: 36,
      h: 50
    },
    taxiY: 464,
    hangar: 1,
    extras: [
      {
        x0: 60,
        y0: 178,
        x1: 140,
        y1: 212,
        h: 16,
        c: [
          "#e2e8f0",
          "#cbd5e1",
          "#94a3b8"
        ]
      }
    ]
  }
];

export const CALLSIGNS: readonly string[] = ["TZ", "GA", "JT", "QZ", "ID", "SJ"];
export const LIVERIES: readonly string[] = [
  "#ef4444",
  "#3b82f6",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
];

export function layoutById(id: string): AirportLayout {
  return LAYOUTS.find((entry) => entry.id === id) ?? (LAYOUTS[0] as AirportLayout);
}

/* ------------------------------- level data ------------------------------- */

export type FlightKind = "pax" | "cargo" | "emergency";

export interface FlightSpec {
  callsign: string;
  kind: FlightKind;
  patience: number;
  unloadMs: number;
  gap: number;
  size: number;
  bonus: number;
}

/** Plain, serialisable level payload (legacy LEVELS entry). */
export interface AirportLevel {
  name: string;
  layout: string;
  maxDelays: number;
  targetHandled: number;
  targetScore: number;
  timeLimitMs: number;
  flights: FlightSpec[];
}

export const FLIGHT_KINDS: readonly FlightKind[] = ["pax", "cargo", "emergency"];

/* -------------------------------- runtime -------------------------------- */

export type PlanePhase =
  | "holding"
  | "cleared"
  | "approach"
  | "roll"
  | "taxi"
  | "unload"
  | "ready"
  | "takeoff"
  | "climb"
  | "divert"
  | "gone";

export interface Waypoint {
  x: number;
  y: number;
}

export interface Plane {
  id: number;
  callsign: string;
  kind: FlightKind;
  livery: string;
  size: number;
  bonus: number;
  phase: PlanePhase;
  slot: number;
  ang: number;
  alt: number;
  x: number;
  y: number;
  patience: number;
  patienceMax: number;
  unloadMs: number;
  runway: number;
  gate: number;
  unloadT: number;
  taxi: Waypoint[] | null;
  speed: number;
}

export interface Cheats {
  freeze: boolean;
  fast: boolean;
  slow: boolean;
}

export type CheatKey = "freeze" | "fast" | "slow" | "reset" | "auto" | "win";

export type SimEventType = "touch" | "takeoff" | "delay" | "score" | "alert";

export interface SimEvent {
  t: SimEventType;
  x: number;
  y: number;
  txt?: string;
}

export type SimResultReason = "done" | "delays" | "time" | "target" | "collision" | "cheat";

export interface SimResult {
  reason: SimResultReason;
}

export interface SimState {
  levelNum: number;
  name: string;
  layout: AirportLayout;
  maxDelays: number;
  targetHandled: number;
  targetScore: number;
  timeLimitMs: number;
  total: number;
  queue: FlightSpec[];
  spawned: number;
  planes: Plane[];
  nextId: number;
  time: number;
  spawnT: number;
  handled: number;
  diverted: number;
  delays: number;
  score: number;
  events: SimEvent[];
  cheats: Cheats;
  result: SimResult | null;
}

/* -------------------------------- helpers -------------------------------- */

/** Seeded mulberry32 (the legacy generator RNG). Never Math.random. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashStr(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeFlight(state: SimState, spec: FlightSpec): Plane {
  const used = new Set(
    state.planes.filter((plane) => plane.phase === "holding").map((plane) => plane.slot),
  );
  let slot = 0;
  while (used.has(slot) && slot < MAX_HOLDING - 1) slot += 1;
  const id = state.nextId;
  state.nextId += 1;
  const ang = slot * 1.256 + (id % 7) * 0.13;
  const hold = state.layout.hold;
  const ring = slot < 3 ? hold.r0 : hold.r1;
  const kind = spec.kind;
  return {
    id,
    callsign: spec.callsign,
    kind,
    livery: LIVERIES[hashStr(spec.callsign) % LIVERIES.length] ?? "#3b82f6",
    size: spec.size,
    bonus: spec.bonus,
    phase: "holding",
    slot,
    ang,
    alt: 1,
    x: hold.cx + ring.x * Math.cos(ang),
    y: hold.cy + ring.y * Math.sin(ang),
    patience: spec.patience,
    patienceMax: spec.patience,
    unloadMs: spec.unloadMs,
    runway: -1,
    gate: -1,
    unloadT: 0,
    taxi: null,
    speed: 0,
  };
}

export function makeState(level: AirportLevel, levelNum = 1): SimState {
  const layout = layoutById(level.layout);
  return {
    levelNum,
    name: level.name,
    layout,
    maxDelays: level.maxDelays,
    targetHandled: level.targetHandled,
    targetScore: level.targetScore,
    timeLimitMs: level.timeLimitMs,
    total: level.flights.length,
    queue: level.flights.map((flight) => ({ ...flight })),
    spawned: 0,
    planes: [],
    nextId: 1,
    time: 0,
    spawnT: level.flights.length > 0 ? (level.flights[0]?.gap ?? 1200) : 1200,
    handled: 0,
    diverted: 0,
    delays: 0,
    score: 0,
    events: [],
    cheats: { freeze: false, fast: false, slow: false },
    result: null,
  };
}

export function runwayBusy(state: SimState, runwayId: number, excludeId = -1): boolean {
  return state.planes.some(
    (plane) =>
      plane.id !== excludeId &&
      plane.runway === runwayId &&
      (plane.phase === "cleared" ||
        plane.phase === "approach" ||
        plane.phase === "roll" ||
        plane.phase === "takeoff" ||
        plane.phase === "climb"),
  );
}

export function gateBusy(state: SimState, gateId: number, excludeId = -1): boolean {
  return state.planes.some(
    (plane) =>
      plane.id !== excludeId &&
      plane.gate === gateId &&
      (plane.phase === "cleared" ||
        plane.phase === "approach" ||
        plane.phase === "roll" ||
        plane.phase === "taxi" ||
        plane.phase === "unload" ||
        plane.phase === "ready"),
  );
}

export function canClearLanding(state: SimState, planeId: number, runwayId: number): boolean {
  const plane = state.planes.find((entry) => entry.id === planeId);
  if (!plane || plane.phase !== "holding") return false;
  if (runwayId < 0 || runwayId >= state.layout.runways.length) return false;
  return !runwayBusy(state, runwayId, planeId);
}

export function canAssignGate(state: SimState, planeId: number, gateId: number): boolean {
  const plane = state.planes.find((entry) => entry.id === planeId);
  if (!plane || plane.phase !== "holding") return false;
  if (gateId < 0 || gateId >= state.layout.gates.length) return false;
  return !gateBusy(state, gateId, planeId);
}

export function tryClear(state: SimState, planeId: number, runwayId: number, gateId: number): boolean {
  if (!canClearLanding(state, planeId, runwayId)) return false;
  if (!canAssignGate(state, planeId, gateId)) return false;
  const plane = state.planes.find((entry) => entry.id === planeId);
  if (!plane) return false;
  plane.runway = runwayId;
  plane.gate = gateId;
  plane.phase = "cleared";
  return true;
}

function startTakeoff(plane: Plane, layout: AirportLayout): void {
  const gate = layout.gates[plane.gate];
  const runway = layout.runways[plane.runway];
  if (!gate || !runway) return;
  plane.phase = "takeoff";
  plane.taxi = [
    { x: gate.x, y: runway.y },
    { x: ROLL_EXIT_X, y: runway.y },
  ];
  plane.speed = TAXI_SPEED;
}

export type DepartResult = "ok" | "no" | "collision";

export function forceDepart(state: SimState, planeId: number): DepartResult {
  const plane = state.planes.find((entry) => entry.id === planeId);
  if (!plane || (plane.phase !== "unload" && plane.phase !== "ready")) return "no";
  if (runwayBusy(state, plane.runway, plane.id)) {
    state.result = { reason: "collision" };
    return "collision";
  }
  startTakeoff(plane, state.layout);
  return "ok";
}

export function stepWorld(state: SimState, dtMs: number): void {
  if (state.result) return;
  let dt = Math.min(dtMs, 120);
  if (state.cheats.slow) dt *= 0.5;
  const seconds = dt / 1000;
  state.time += dt;

  if (state.timeLimitMs > 0 && state.time >= state.timeLimitMs && !state.result) {
    const metHandled = state.handled >= state.targetHandled;
    const metScore = state.score >= (state.targetScore || 0);
    state.result = { reason: metHandled && metScore ? "done" : "time" };
    return;
  }

  state.spawnT -= dt;
  if (state.spawnT <= 0 && state.queue.length > 0) {
    const holding = state.planes.filter((plane) => plane.phase === "holding").length;
    if (holding < MAX_HOLDING) {
      const spec = state.queue.shift();
      if (spec) {
        const flight = makeFlight(state, spec);
        state.planes.push(flight);
        state.spawned += 1;
        if (flight.kind === "emergency") {
          state.events.push({ t: "alert", x: flight.x, y: flight.y, txt: "EMERGENCY" });
        }
        state.spawnT += state.queue.length > 0 ? (state.queue[0]?.gap ?? 0) : 0;
      }
    } else {
      state.spawnT = 600;
    }
  }

  const hold = state.layout.hold;
  for (const plane of state.planes) {
    if (plane.phase === "holding") {
      plane.ang += hold.speed * seconds;
      const ring = plane.slot < 3 ? hold.r0 : hold.r1;
      plane.x = hold.cx + ring.x * Math.cos(plane.ang);
      plane.y = hold.cy + ring.y * Math.sin(plane.ang);
      plane.alt = 1;
      if (!state.cheats.freeze) {
        plane.patience -= dt;
        if (plane.patience <= 0) {
          plane.phase = "divert";
          state.delays += 1;
          state.diverted += 1;
          state.events.push({ t: "delay", x: plane.x, y: plane.y, txt: "DELAY" });
        }
      }
    } else if (plane.phase === "cleared") {
      plane.phase = "approach";
      plane.speed = APPROACH_SPEED;
    } else if (plane.phase === "approach") {
      const runway = state.layout.runways[plane.runway];
      if (!runway) {
        plane.phase = "gone";
        continue;
      }
      const tx = runway.x0 - 10;
      const ty = runway.y;
      const dx = tx - plane.x;
      const dy = ty - plane.y;
      const distance = Math.hypot(dx, dy);
      plane.alt = Math.max(0, Math.min(1, distance / 420));
      const step = plane.speed * seconds;
      if (distance <= step || distance < 1) {
        plane.x = tx;
        plane.y = ty;
        plane.alt = 0;
        plane.phase = "roll";
        plane.speed = APPROACH_SPEED;
        state.events.push({ t: "touch", x: plane.x, y: plane.y });
      } else {
        plane.x += (dx / distance) * step;
        plane.y += (dy / distance) * step;
      }
    } else if (plane.phase === "roll") {
      const runway = state.layout.runways[plane.runway];
      if (!runway) {
        plane.phase = "gone";
        continue;
      }
      plane.alt = 0;
      plane.x += plane.speed * seconds;
      plane.speed = Math.max(TAXI_SPEED, plane.speed - 90 * seconds);
      const gate = state.layout.gates[plane.gate];
      const exitX = gate
        ? Math.max(runway.x0 + 110, Math.min(runway.x1 - 20, gate.x + 40))
        : runway.x1 - 20;
      if (plane.x >= exitX) {
        plane.phase = "taxi";
        plane.taxi = gate
          ? [
              { x: gate.x, y: runway.y },
              { x: gate.x, y: gate.y + 8 },
            ]
          : [{ x: plane.x, y: runway.y }];
        plane.speed = TAXI_SPEED;
      }
    } else if (plane.phase === "taxi" || plane.phase === "takeoff") {
      plane.alt = 0;
      const waypoint = plane.taxi?.[0];
      if (waypoint) {
        const dx = waypoint.x - plane.x;
        const dy = waypoint.y - plane.y;
        const distance = Math.hypot(dx, dy);
        const step = plane.speed * seconds;
        if (distance <= step || distance < 1) {
          plane.x = waypoint.x;
          plane.y = waypoint.y;
          plane.taxi?.shift();
          if (plane.phase === "takeoff") plane.speed = Math.min(TAKEOFF_SPEED, plane.speed + 300 * seconds);
          if (!plane.taxi || plane.taxi.length === 0) {
            if (plane.phase === "taxi") {
              plane.phase = "unload";
              plane.unloadT = 0;
            } else {
              plane.phase = "climb";
              plane.alt = 0;
              state.events.push({ t: "takeoff", x: plane.x, y: plane.y });
            }
          }
        } else {
          plane.x += (dx / distance) * step;
          plane.y += (dy / distance) * step;
          if (plane.phase === "takeoff") plane.speed = Math.min(TAKEOFF_SPEED, plane.speed + 300 * seconds);
        }
      }
    } else if (plane.phase === "climb") {
      plane.x += plane.speed * seconds;
      plane.y -= 40 * seconds;
      plane.alt = Math.min(1.3, plane.alt + 0.55 * seconds);
      if (plane.x > 940 || plane.alt >= 1.3) {
        plane.phase = "gone";
        state.handled += 1;
        const gain = 1 + plane.bonus;
        state.score += gain;
        state.events.push({ t: "score", x: plane.x - 60, y: plane.y, txt: `+${gain}` });
      }
    } else if (plane.phase === "unload") {
      plane.alt = 0;
      plane.unloadT += dt;
      if (plane.unloadT >= (state.cheats.fast ? 600 : plane.unloadMs)) plane.phase = "ready";
    } else if (plane.phase === "ready") {
      plane.alt = 0;
      if (!runwayBusy(state, plane.runway)) startTakeoff(plane, state.layout);
    } else if (plane.phase === "divert") {
      plane.x += 190 * seconds;
      plane.y -= 130 * seconds;
      plane.alt = Math.min(1.3, plane.alt + 0.4 * seconds);
      if (plane.x > 940 || plane.y < -60) plane.phase = "gone";
    }
  }

  state.planes = state.planes.filter((plane) => plane.phase !== "gone");
  const maxDelays = Number.isFinite(state.maxDelays) ? state.maxDelays : MAX_DELAYS;
  if (state.delays >= maxDelays) {
    state.result = { reason: "delays" };
  } else if (state.spawned >= state.total && state.queue.length === 0 && state.planes.length === 0) {
    const metHandled = state.handled >= (state.targetHandled || state.total);
    const metScore = state.score >= (state.targetScore || 0);
    state.result = { reason: metHandled && metScore ? "done" : "target" };
  }
}

export interface AutoClear {
  planeId: number;
  runway: number;
  gate: number;
}

/** Legacy pickAutoClear: most urgent holding plane with a free runway and gate. */
export function pickAutoClear(state: SimState): AutoClear | null {
  const holding = state.planes
    .filter((plane) => plane.phase === "holding")
    .sort((a, b) => a.patience - b.patience);
  for (const plane of holding) {
    const runway = state.layout.runways.find((entry) => !runwayBusy(state, entry.id, plane.id));
    const gate = state.layout.gates.find((entry) => !gateBusy(state, entry.id, plane.id));
    if (runway && gate) return { planeId: plane.id, runway: runway.id, gate: gate.id };
  }
  return null;
}

/**
 * Legacy greedy autopilot: every 100 ms clear every holding plane that has a
 * free runway and gate (most urgent first). Used to prove a level winnable.
 */
export function greedySolvable(level: AirportLevel, maxTimeMs = 300_000): boolean {
  const state = makeState(level);
  for (let elapsed = 0; elapsed < maxTimeMs; elapsed += 100) {
    const holding = state.planes
      .filter((plane) => plane.phase === "holding")
      .sort((a, b) => a.patience - b.patience);
    for (const plane of holding) {
      const runway = state.layout.runways.find((entry) => !runwayBusy(state, entry.id, plane.id));
      const gate = state.layout.gates.find((entry) => !gateBusy(state, entry.id, plane.id));
      if (runway && gate) tryClear(state, plane.id, runway.id, gate.id);
    }
    stepWorld(state, 100);
    if (state.result) return state.result.reason === "done";
  }
  return false;
}

/* ----------------------------- endless levels ----------------------------- */

/** Legacy generateEndlessLevel with a seeded RNG and greedy verification. */
export function generateEndless(levelNum: number): AirportLevel {
  const level = Math.max(101, Math.floor(levelNum));
  const seed = ((level * 2654435761) ^ 0x9e3779b9) >>> 0;
  const pick = mulberry32(seed);
  const layout = LAYOUTS[Math.floor(pick() * LAYOUTS.length)] ?? (LAYOUTS[0] as AirportLayout);
  const difficulty = Math.max(0, level - 100);

  for (let attempt = 0; attempt < 24; attempt += 1) {
    const attemptSeed = (seed + attempt * 7919) >>> 0;
    const rng = mulberry32(attemptSeed);
    const total = Math.min(16, 9 + Math.floor(rng() * 5) + Math.floor(difficulty / 8));
    const base = Math.max(5600, 7000 - difficulty * 18 + rng() * 1600);
    const flights: FlightSpec[] = [];
    for (let i = 0; i < total; i += 1) {
      const kindRoll = rng();
      const emergencyChance = Math.min(0.22, 0.12 + difficulty * 0.002);
      const cargoChance = Math.min(0.32, 0.22 + difficulty * 0.0015);
      const kind: FlightKind =
        kindRoll < emergencyChance ? "emergency" : kindRoll < emergencyChance + cargoChance ? "cargo" : "pax";
      const prefix =
        kind === "emergency" ? "MED" : kind === "cargo" ? "CG" : (CALLSIGNS[Math.floor(rng() * CALLSIGNS.length)] ?? "TZ");
      const callsign = `${prefix}-${200 + Math.floor(rng() * 700)}`;
      const patienceBase = Math.max(36000, 56000 - difficulty * 120 + rng() * 18000);
      const patience = patienceBase * (kind === "emergency" ? 0.62 : kind === "cargo" ? 1.12 : 1);
      flights.push({
        callsign,
        kind,
        size: kind === "cargo" ? 1.18 : kind === "emergency" ? 0.92 : 0.88 + rng() * 0.3,
        bonus: kind === "emergency" ? 2 : kind === "cargo" ? 1 : 0,
        patience,
        unloadMs: Math.max(
          2600,
          (3400 + rng() * 2000) * (kind === "cargo" ? 1.55 : kind === "emergency" ? 0.82 : 1) - difficulty * 8,
        ),
        gap: i === 0 ? 1200 : Math.max(4800, base - i * 120 + (rng() * 1400 - 700)),
      });
    }
    const candidate: AirportLevel = {
      name: `Endless Shift ${level}`,
      layout: layout.id,
      maxDelays: difficulty >= 25 ? 2 : 3,
      targetHandled: total,
      targetScore: 0,
      timeLimitMs: 0,
      flights,
    };
    if (greedySolvable(candidate)) return candidate;
  }

  const flights: FlightSpec[] = [];
  for (let i = 0; i < 10; i += 1) {
    flights.push({
      callsign: `TZ-${200 + i}`,
      kind: "pax",
      size: 1,
      bonus: 0,
      patience: 65000,
      unloadMs: 3800,
      gap: i === 0 ? 1200 : 7600,
    });
  }
  return {
    name: `Endless Shift ${level}`,
    layout: layout.id,
    maxDelays: 3,
    targetHandled: 10,
    targetScore: 0,
    timeLimitMs: 0,
    flights,
  };
}

/* -------------------------------- validation -------------------------------- */

/** Structural problems with a level payload; empty when it is fine. */
export function validateAirportLevel(level: AirportLevel): string[] {
  const problems: string[] = [];
  if (!LAYOUTS.some((layout) => layout.id === level.layout)) {
    problems.push(`Unknown layout "${level.layout}".`);
  }
  if (!Number.isInteger(level.maxDelays) || level.maxDelays < 1) {
    problems.push("maxDelays must be a positive integer.");
  }
  if (!Array.isArray(level.flights) || level.flights.length === 0) {
    problems.push("A level needs at least one flight.");
    return problems;
  }
  if (level.flights.length > 32) problems.push("Too many flights for the holding pattern.");
  if (!Number.isInteger(level.targetHandled) || level.targetHandled < 1) {
    problems.push("targetHandled must be a positive integer.");
  } else if (level.targetHandled > level.flights.length) {
    problems.push(`targetHandled ${level.targetHandled} exceeds ${level.flights.length} flights.`);
  }
  if (!Number.isFinite(level.targetScore) || level.targetScore < 0) {
    problems.push("targetScore must be >= 0.");
  }
  if (!Number.isFinite(level.timeLimitMs) || level.timeLimitMs < 0) {
    problems.push("timeLimitMs must be >= 0.");
  }
  level.flights.forEach((flight, index) => {
    const tag = `flight ${index + 1}`;
    if (!flight.callsign.trim()) problems.push(`${tag}: empty callsign.`);
    if (!FLIGHT_KINDS.includes(flight.kind)) problems.push(`${tag}: unknown kind "${flight.kind}".`);
    if (!Number.isFinite(flight.patience) || flight.patience <= 0) problems.push(`${tag}: patience must be > 0.`);
    if (!Number.isFinite(flight.unloadMs) || flight.unloadMs <= 0) problems.push(`${tag}: unloadMs must be > 0.`);
    if (!Number.isFinite(flight.gap) || flight.gap < 0) problems.push(`${tag}: gap must be >= 0.`);
    if (!Number.isFinite(flight.size) || flight.size <= 0) problems.push(`${tag}: size must be > 0.`);
    if (!Number.isFinite(flight.bonus) || flight.bonus < 0) problems.push(`${tag}: bonus must be >= 0.`);
  });
  return problems;
}
