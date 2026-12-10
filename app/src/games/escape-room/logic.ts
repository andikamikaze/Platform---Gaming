/*
 * Escape Room - pure rules, room layout and solver, ported from
 * Gaming/escape-room.js. No Phaser, no DOM: the campaign, the session,
 * the scene and the tests all share these definitions.
 *
 * A level is one locked room:
 *  - the player has AP_PER_TURN action points per turn and MAX_ROUNDS turns;
 *  - inspecting a free object / carrier / open container costs 1 AP;
 *  - a key opens the desk, a screwdriver the vent, a crowbar the safe;
 *  - four clue carriers hide one digit each and one order location hides the
 *    digit order; the door keypad accepts the 4-digit code.
 */

export const AP_PER_TURN = 3;
export const MAX_ROUNDS = 30;
export const CAMPAIGN_LEVELS = 100;
export const CODE_LENGTH = 4;

export const CONTAINER_IDS = ["desk", "vent", "safe"] as const;
export type ContainerId = (typeof CONTAINER_IDS)[number];

export const FREE_SOURCES = ["rug", "sofa", "bin"] as const;
export type FreeSourceId = (typeof FREE_SOURCES)[number];

export const FREE_CARRIERS = ["clock", "books", "blooms"] as const;
export type FreeCarrierId = (typeof FREE_CARRIERS)[number];

export type CarrierId = FreeCarrierId | ContainerId | "poster";
export type OrderLocation = "painting" | ContainerId;

/** Clickable objects in the room, in the legacy navigation order. */
export const NAV_ORDER = [
  "painting",
  "poster",
  "clock",
  "books",
  "vent",
  "desk",
  "safe",
  "blooms",
  "sofa",
  "bin",
  "rug",
  "door",
] as const;
export type RoomObjectId = (typeof NAV_ORDER)[number];

export const ITEM_IDS = ["key", "screwdriver", "crowbar", "uv"] as const;
export type ItemId = (typeof ITEM_IDS)[number];

export const CARRIER_IDS: readonly CarrierId[] = [
  "clock",
  "books",
  "blooms",
  "poster",
  "desk",
  "vent",
  "safe",
];

export const CARRIER_LABEL: Record<CarrierId, string> = {
  clock: "Jam",
  books: "Buku merah",
  blooms: "Bunga",
  poster: "Poster",
  desk: "Laci meja",
  vent: "Ventilasi",
  safe: "Brankas",
};

export const CARRIER_ICON: Record<CarrierId, string> = {
  clock: "🕒",
  books: "📕",
  blooms: "🌸",
  poster: "🖼️",
  desk: "🗄️",
  vent: "🪟",
  safe: "🔒",
};

export const OBJECT_LABEL: Record<RoomObjectId, string> = {
  door: "pintu",
  painting: "lukisan",
  poster: "poster",
  clock: "jam",
  books: "rak buku",
  blooms: "tanaman",
  desk: "laci meja",
  vent: "ventilasi",
  safe: "brankas",
  rug: "karpet",
  sofa: "sofa",
  bin: "tempat sampah",
};

export const ITEM_LABEL: Record<ItemId, string> = {
  key: "Kunci",
  screwdriver: "Obeng",
  crowbar: "Linggis",
  uv: "Senter UV",
};

export const ITEM_ICON: Record<ItemId, string> = {
  key: "🔑",
  screwdriver: "🪛",
  crowbar: "🧰",
  uv: "🔦",
};

export const CONTAINER_REQ: Record<ContainerId, ItemId> = {
  desk: "key",
  vent: "screwdriver",
  safe: "crowbar",
};

export function isFreeSource(id: RoomObjectId): id is FreeSourceId {
  return (FREE_SOURCES as readonly string[]).includes(id);
}

export function isFreeCarrier(id: RoomObjectId): id is FreeCarrierId {
  return (FREE_CARRIERS as readonly string[]).includes(id);
}

export function isContainer(id: RoomObjectId): id is ContainerId {
  return (CONTAINER_IDS as readonly string[]).includes(id);
}

export function isCarrier(id: RoomObjectId): id is CarrierId {
  return (CARRIER_IDS as readonly string[]).includes(id);
}

/* ------------------------------ level shape ------------------------------ */

export interface Clue {
  digit: number;
  text: string;
}

export interface ContainerContents {
  item?: ItemId;
  order?: boolean;
  clue?: boolean;
}

export interface EscapeObjective {
  type: "escape";
  codeLen: number;
  maxRounds: number;
}

export interface EscapeHazard {
  apPerTurn: number;
  wrongCodeApPenalty: number;
}

/** One room. Plain serialisable data only. */
export interface EscapeRoomLevel {
  id: number;
  level: number;
  seed: number;
  name: string;
  containers: ContainerId[];
  poster: boolean;
  contents: Record<ContainerId, ContainerContents>;
  carriers: CarrierId[];
  order: CarrierId[];
  clues: Partial<Record<CarrierId, Clue>>;
  code: string;
  orderLoc: OrderLocation;
  keySource: FreeSourceId;
  objective: EscapeObjective;
  hazard: EscapeHazard;
  endless?: boolean;
}

export function emptyItems(): Record<ItemId, boolean> {
  return { key: false, screwdriver: false, crowbar: false, uv: false };
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function orderText(level: EscapeRoomLevel): string {
  return `Urutan: ${level.order.map((carrier) => CARRIER_LABEL[carrier]).join(" → ")}.`;
}

/* --------------------------- seeded randomness --------------------------- */

/** mulberry32, identical to the legacy helper. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomInt(random: () => number, n: number): number {
  return Math.floor(random() * n);
}

export function pickRandom<T>(random: () => number, items: readonly T[]): T | undefined {
  if (items.length === 0) return undefined;
  return items[randomInt(random, items.length)];
}

export function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = randomInt(random, i + 1);
    const a = copy[i];
    const b = copy[j];
    if (a === undefined || b === undefined) continue;
    copy[i] = b;
    copy[j] = a;
  }
  return copy;
}

/* ------------------------------ level names ------------------------------ */

export const LEVEL_THEMES = [
  "Ruang Belajar",
  "Kantor",
  "Arsip",
  "Galeri",
  "Brankas Bawah Tanah",
  "Lobi Hotel",
  "Laboratorium",
  "Perpustakaan",
  "Studio Seni",
  "Ruang Kontrol",
  "Gudang Tua",
  "Kabinet Rahasia",
  "Ruang Musik",
  "Observatorium",
  "Bengkel",
  "Ruang Peta",
  "Apotek Lama",
  "Ruang Arsip Rahasia",
  "Kamar Kapten",
  "Ruang Jam",
] as const;

export function levelName(n: number): string {
  const id = Math.max(1, Math.floor(n) || 1);
  if (id <= CAMPAIGN_LEVELS) {
    return `${LEVEL_THEMES[(id - 1) % LEVEL_THEMES.length] ?? "Ruang"} ${id}`;
  }
  return `Endless Room ${id}`;
}

/* -------------------------------- clues ---------------------------------- */

/** Clue text for the endless generator (legacy clueFor). RNG order matters. */
export function clueFor(random: () => number, carrier: CarrierId, digit: number, level: number): Clue {
  if (carrier === "clock") return { digit, text: `Jam berhenti tepat di angka ${digit}.` };
  if (carrier === "books") return { digit, text: `${digit} punggung buku berwarna merah.` };
  if (carrier === "blooms") return { digit, text: `${digit} bunga sedang mekar.` };
  if (carrier === "poster") {
    return level >= 5
      ? { digit, text: `Coretan UV: ${"|".repeat(digit)} (${digit} goresan).` }
      : { digit, text: `Tinta UV memunculkan angka ${digit}.` };
  }
  if (level <= 1) return { digit, text: `Secarik kertas: angka ${digit}.` };
  const r = random();
  if (r < 0.45) {
    const a = randomInt(random, digit + 1);
    return { digit, text: `Catatan: '${a} + ${digit - a}'.` };
  }
  if (r < 0.8 || level < 3) {
    const b = 1 + randomInt(random, 9);
    return { digit, text: `Catatan: '${digit + b} − ${b}'.` };
  }
  return { digit, text: `Catatan: 'setengah dari ${digit * 2}'.` };
}

/** Deterministic clue text for the 100 handcrafted rooms (legacy clueForStatic). */
export function clueForStatic(carrier: CarrierId, digit: number, level: number): Clue {
  if (carrier === "clock") return { digit, text: `Jam berhenti tepat di angka ${digit}.` };
  if (carrier === "books") return { digit, text: `${digit} punggung buku berwarna merah.` };
  if (carrier === "blooms") return { digit, text: `${digit} bunga sedang mekar.` };
  if (carrier === "poster") {
    return level >= 41
      ? { digit, text: `Coretan UV: ${"|".repeat(digit)} (${digit} goresan).` }
      : { digit, text: `Tinta UV memunculkan angka ${digit}.` };
  }
  const v = (digit + level) % 3;
  if (level <= 15) return { digit, text: `Secarik kertas: angka ${digit}.` };
  if (v === 0) {
    const a = Math.floor(digit / 2);
    return { digit, text: `Catatan: '${a} + ${digit - a}'.` };
  }
  if (v === 1) {
    const b = 1 + (level % 9);
    return { digit, text: `Catatan: '${digit + b} − ${b}'.` };
  }
  return { digit, text: `Catatan: 'setengah dari ${digit * 2}'.` };
}

/* ---------------------------- layout validation --------------------------- */

/**
 * Port of the legacy validateLayout: given the item chain (key -> desk ->
 * screwdriver -> vent -> crowbar -> safe -> uv), is every carrier and the
 * order location reachable?
 */
export function validateLayout(level: EscapeRoomLevel): boolean {
  const items = new Set<ItemId>(["key"]);
  const open: Partial<Record<ContainerId, boolean>> = {};
  for (const container of CONTAINER_IDS) {
    if (!level.containers.includes(container)) continue;
    if (!items.has(CONTAINER_REQ[container])) continue;
    open[container] = true;
    const item = level.contents[container].item;
    if (item) items.add(item);
  }
  const accessible = (id: OrderLocation | CarrierId): boolean => {
    if (id === "painting") return true;
    if (id === "poster") return level.poster && items.has("uv");
    if (isFreeCarrier(id)) return true;
    return Boolean(open[id]);
  };
  return level.carriers.every((carrier) => accessible(carrier)) && accessible(level.orderLoc);
}

/* ------------------------------- builders -------------------------------- */

export interface LayoutSpec {
  level: number;
  seed: number;
  containers: ContainerId[];
  poster: boolean;
  keySource: FreeSourceId;
  carriers: CarrierId[];
  order: CarrierId[];
  orderLoc: OrderLocation;
  digitMap: Partial<Record<CarrierId, number>>;
}

/** Port of the legacy buildLayoutFromSpec. */
export function buildLayoutFromSpec(spec: LayoutSpec): EscapeRoomLevel {
  const { level, seed, containers, poster, keySource, carriers, order, orderLoc, digitMap } = spec;
  const contents: Record<ContainerId, ContainerContents> = { desk: {}, vent: {}, safe: {} };
  if (containers.includes("vent")) contents.desk.item = "screwdriver";
  if (containers.includes("safe")) contents.vent.item = "crowbar";
  if (poster) contents.safe.item = "uv";
  for (const container of containers) {
    if (container === orderLoc) contents[container].order = true;
    if (carriers.includes(container)) contents[container].clue = true;
  }
  const clues: Partial<Record<CarrierId, Clue>> = {};
  for (const carrier of carriers) {
    const digit = digitMap[carrier] ?? 1;
    clues[carrier] = clueForStatic(carrier, digit, level);
  }
  const code = order.map((carrier) => String(clues[carrier]?.digit ?? 0)).join("");
  return {
    id: level,
    level,
    seed: seed >>> 0,
    name: levelName(level),
    containers: containers.slice(),
    poster,
    contents,
    carriers: carriers.slice(),
    order: order.slice(),
    clues,
    code,
    orderLoc,
    keySource,
    objective: { type: "escape", codeLen: CODE_LENGTH, maxRounds: MAX_ROUNDS },
    hazard: { apPerTurn: AP_PER_TURN, wrongCodeApPenalty: 2 },
  };
}

/** Port of the legacy endless generator genLayout. */
export function generateLayout(level: number, seed: number): EscapeRoomLevel {
  const random = mulberry32(seed >>> 0);
  const tier = Math.max(1, Math.floor(level) || 1);
  const containers: ContainerId[] = ["desk"];
  if (tier >= 2) containers.push("vent");
  if (tier >= 3) containers.push("safe");
  const poster = tier >= 4;

  const lockedPool: CarrierId[] = [...containers, ...(poster ? (["poster"] as CarrierId[]) : [])];
  let carriers: CarrierId[] = poster ? ["poster"] : [];
  carriers.push(pickRandom(random, containers) ?? "desk");
  const rest = shuffle(
    [...FREE_CARRIERS, ...lockedPool.filter((carrier) => !carriers.includes(carrier))],
    random,
  );
  for (const carrier of rest) {
    if (carriers.length >= 4) break;
    carriers.push(carrier);
  }
  carriers = shuffle(carriers, random);
  const order = shuffle(carriers, random);
  const clues: Partial<Record<CarrierId, Clue>> = {};
  for (const carrier of carriers) {
    clues[carrier] = clueFor(random, carrier, 1 + randomInt(random, 9), tier);
  }
  const code = order.map((carrier) => String(clues[carrier]?.digit ?? 0)).join("");
  const orderLoc: OrderLocation = tier <= 1 ? "painting" : (pickRandom(random, containers) ?? "desk");

  const contents: Record<ContainerId, ContainerContents> = { desk: {}, vent: {}, safe: {} };
  if (containers.includes("vent")) contents.desk.item = "screwdriver";
  if (containers.includes("safe")) contents.vent.item = "crowbar";
  if (poster) contents.safe.item = "uv";
  for (const container of containers) {
    if (container === orderLoc) contents[container].order = true;
    if (carriers.includes(container)) contents[container].clue = true;
  }

  return {
    id: tier,
    level: tier,
    seed: seed >>> 0,
    name: levelName(tier),
    containers,
    poster,
    contents,
    carriers,
    order,
    clues,
    code,
    orderLoc,
    keySource: pickRandom(random, FREE_SOURCES) ?? "rug",
    objective: { type: "escape", codeLen: CODE_LENGTH, maxRounds: MAX_ROUNDS },
    hazard: { apPerTurn: AP_PER_TURN, wrongCodeApPenalty: 2 },
    endless: tier > CAMPAIGN_LEVELS,
  };
}

/* -------------------------------- solver --------------------------------- */

interface SolverState {
  items: ItemId[];
  open: ContainerId[];
  known: CarrierId[];
  orderKnown: boolean;
  keyFound: boolean;
  posterRevealed: boolean;
}

export interface SolveResult {
  actions: number;
}

function solverKey(state: SolverState): string {
  return [
    [...state.items].sort().join(","),
    [...state.open].sort().join(","),
    [...state.known].sort().join(","),
    state.orderKnown ? "1" : "0",
    state.keyFound ? "1" : "0",
    state.posterRevealed ? "1" : "0",
  ].join("|");
}

function solverSuccessors(level: EscapeRoomLevel, state: SolverState): SolverState[] {
  const out: SolverState[] = [];
  const clone = (): SolverState => ({
    items: state.items.slice(),
    open: state.open.slice(),
    known: state.known.slice(),
    orderKnown: state.orderKnown,
    keyFound: state.keyFound,
    posterRevealed: state.posterRevealed,
  });

  if (!state.keyFound) {
    const next = clone();
    next.keyFound = true;
    next.items.push("key");
    out.push(next);
  }
  for (const carrier of FREE_CARRIERS) {
    if (state.known.includes(carrier)) continue;
    const next = clone();
    next.known.push(carrier);
    out.push(next);
  }
  if (level.orderLoc === "painting" && !state.orderKnown) {
    const next = clone();
    next.orderKnown = true;
    out.push(next);
  }
  if (level.poster) {
    if (!state.posterRevealed && state.items.includes("uv")) {
      const next = clone();
      next.posterRevealed = true;
      if (!next.known.includes("poster")) next.known.push("poster");
      out.push(next);
    } else if (state.posterRevealed && !state.known.includes("poster")) {
      const next = clone();
      next.known.push("poster");
      out.push(next);
    }
  }
  for (const container of level.containers) {
    if (state.open.includes(container)) continue;
    if (!state.items.includes(CONTAINER_REQ[container])) continue;
    const next = clone();
    next.open.push(container);
    const contents = level.contents[container];
    if (contents.item && !next.items.includes(contents.item)) next.items.push(contents.item);
    if (contents.clue && !next.known.includes(container)) next.known.push(container);
    if (contents.order) next.orderKnown = true;
    out.push(next);
  }
  return out;
}

/**
 * Breadth-first search for the shortest winning action sequence. Actions are
 * 1 AP each, so a solution must fit in AP_PER_TURN * MAX_ROUNDS actions.
 * Entering the code is the final action.
 */
export function solveLevel(level: EscapeRoomLevel, maxActions = AP_PER_TURN * MAX_ROUNDS): SolveResult | null {
  const start: SolverState = {
    items: [],
    open: [],
    known: [],
    orderKnown: false,
    keyFound: false,
    posterRevealed: false,
  };
  const queue: { state: SolverState; actions: number }[] = [{ state: start, actions: 0 }];
  const seen = new Set<string>([solverKey(start)]);

  while (queue.length > 0) {
    const current = queue.shift();
    if (!current) break;
    if (current.actions >= maxActions) continue;
    if (current.state.orderKnown && level.order.every((carrier) => current.state.known.includes(carrier))) {
      return { actions: current.actions + 1 };
    }
    for (const next of solverSuccessors(level, current.state)) {
      const key = solverKey(next);
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ state: next, actions: current.actions + 1 });
    }
  }
  return null;
}

/* --------------------------- level self-checks ---------------------------- */

/** Structural problems for one room; empty means the data is coherent. */
export function validateLevelData(level: EscapeRoomLevel): string[] {
  const problems: string[] = [];
  if (!Number.isInteger(level.level) || level.level < 1) problems.push("level must be a positive integer");
  if (!/^\d{4}$/.test(level.code)) problems.push(`code "${level.code}" is not 4 digits`);
  if (level.carriers.length !== 4) problems.push(`expected 4 carriers, got ${level.carriers.length}`);
  if (new Set(level.carriers).size !== level.carriers.length) problems.push("carriers must be unique");
  if (level.order.length !== 4) problems.push(`expected 4 order entries, got ${level.order.length}`);
  for (const carrier of level.order) {
    if (!level.carriers.includes(carrier)) problems.push(`order references unknown carrier "${carrier}"`);
  }
  for (const carrier of level.carriers) {
    const clue = level.clues[carrier];
    if (!clue) {
      problems.push(`missing clue for "${carrier}"`);
      continue;
    }
    if (!Number.isInteger(clue.digit) || clue.digit < 1 || clue.digit > 9) {
      problems.push(`clue "${carrier}" has invalid digit ${clue.digit}`);
    }
    if (!clue.text.trim()) problems.push(`clue "${carrier}" has empty text`);
  }
  const expectedCode = level.order.map((carrier) => String(level.clues[carrier]?.digit ?? "?")).join("");
  if (expectedCode !== level.code) problems.push(`code "${level.code}" does not match order digits "${expectedCode}"`);
  if (new Set(level.containers).size !== level.containers.length) problems.push("containers must be unique");
  if (level.orderLoc !== "painting" && !level.containers.includes(level.orderLoc)) {
    problems.push(`order location "${level.orderLoc}" is not reachable`);
  }
  if (!FREE_SOURCES.includes(level.keySource)) problems.push(`invalid key source "${level.keySource}"`);
  for (const container of CONTAINER_IDS) {
    const contents = level.contents[container];
    if (contents.item && !ITEM_IDS.includes(contents.item)) problems.push(`invalid item in "${container}"`);
  }
  if (!validateLayout(level)) problems.push("layout is not solvable: a carrier or the order is unreachable");
  if (!solveLevel(level)) problems.push("no winning action sequence within the AP/round limit");
  return problems;
}
