/*
 * Pure Battleship rules, combat, AI and fleet helpers, ported from
 * Gaming/battleship.js. No Phaser, no DOM: the scene, the campaign and the
 * unit tests all share this module.
 *
 * Sides are 0 = the human/viewer and 1 = the opponent (AI or second player).
 * `players[side].shots` is what that side knows about the *other* board, and
 * `players[side].scans` is the sonar/radar intel on the other board.
 */

export const BOARD_SIZE = 10;

export interface ShipDef {
  readonly name: string;
  readonly len: number;
}

/** Legacy fleet order: index 0 is the Carrier, 4 the Destroyer. */
export const FLEET: readonly ShipDef[] = [
  { name: "Carrier", len: 5 },
  { name: "Battleship", len: 4 },
  { name: "Cruiser", len: 3 },
  { name: "Submarine", len: 3 },
  { name: "Destroyer", len: 2 },
];

export const TOTAL_SHIP_CELLS = FLEET.reduce((sum, ship) => sum + ship.len, 0);

export const COSTS = {
  mine: 20,
  radar: 30,
  strike: 50,
  repair: 35,
  torpedo: 40,
  aircraft: 65,
  submarine: 55,
  nuclear: 100,
  emp: 45,
} as const;

export type Buyable = keyof typeof COSTS;

export const START_MONEY = 60;
export const HIT_PAY = 12;
export const SINK_PAY = 25;
export const INCOME = 5;

export type Side = 0 | 1;
/** Row/column pair. */
export type Cell = [row: number, col: number];
/** Legacy fleet spec entry: row, column, 1 = horizontal. */
export type ShipSpec = readonly [row: number, col: number, horiz: number];

export const ORTH: readonly Cell[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/* ------------------------------- grid helpers ------------------------------ */

export function opponent(side: Side): Side {
  return side === 0 ? 1 : 0;
}

export function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

export function parseCellKey(key: string): Cell {
  const [row, col] = key.split(",");
  return [Number(row), Number(col)];
}

/** Ship cells for an anchor plus orientation, or null when it leaves the board. */
export function cellsOf(row: number, col: number, len: number, horiz: boolean): Cell[] | null {
  const out: Cell[] = [];
  for (let step = 0; step < len; step += 1) {
    const r = horiz ? row : row + step;
    const c = horiz ? col + step : col;
    if (!inBounds(r, c)) return null;
    out.push([r, c]);
  }
  return out;
}

/**
 * Legacy placement rule: inside the board and never touching another ship,
 * not even diagonally (a one-cell buffer around every hull).
 */
export function canPlace(
  grid: readonly (readonly number[])[],
  row: number,
  col: number,
  len: number,
  horiz: boolean,
): boolean {
  const cells = cellsOf(row, col, len, horiz);
  if (!cells) return false;
  for (const [r, c] of cells) {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (inBounds(r2, c2) && (grid[r2]?.[c2] ?? -1) >= 0) return false;
      }
    }
  }
  return true;
}

/* --------------------------------- ships ---------------------------------- */

export interface Ship {
  name: string;
  len: number;
  cells: Cell[] | null;
  horiz: boolean;
  hits: number;
  sunk: boolean;
}

export type ShotMark = "miss" | "hit" | "sunk" | "mine";
export type ScanMark = 0 | 1 | 2;

export interface PlayerState {
  name: string;
  money: number;
  ready: boolean;
  stun: boolean;
  ships: Ship[];
  mines: Cell[];
  /** Marks this side has made on the opponent's board. */
  shots: Record<string, ShotMark>;
  /** Radar/submarine intel on the opponent's board. */
  scans: Record<string, ScanMark>;
}

export function createPlayer(name: string, money: number = START_MONEY): PlayerState {
  return {
    name,
    money,
    ready: false,
    stun: false,
    ships: FLEET.map((def) => ({
      name: def.name,
      len: def.len,
      cells: null,
      horiz: true,
      hits: 0,
      sunk: false,
    })),
    mines: [],
    shots: {},
    scans: {},
  };
}

/** Board of ship indexes (-1 for water), rebuilt from the placed hulls. */
export function fleetGrid(player: PlayerState): number[][] {
  const grid: number[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => -1),
  );
  player.ships.forEach((ship, index) => {
    for (const [r, c] of ship.cells ?? []) {
      const line = grid[r];
      if (line) line[c] = index;
    }
  });
  return grid;
}

export function allPlaced(player: PlayerState): boolean {
  return player.ships.every((ship) => ship.cells !== null);
}

export function allSunk(player: PlayerState): boolean {
  return player.ships.every((ship) => ship.sunk);
}

export function shipCells(ship: Ship): Cell[] {
  return ship.cells ?? [];
}

/** Places one not-yet-placed ship; returns false when the spot is illegal. */
export function placeShip(
  player: PlayerState,
  shipIndex: number,
  row: number,
  col: number,
  horiz: boolean,
): boolean {
  const ship = player.ships[shipIndex];
  if (!ship || ship.cells) return false;
  if (!canPlace(fleetGrid(player), row, col, ship.len, horiz)) return false;
  ship.cells = cellsOf(row, col, ship.len, horiz);
  ship.horiz = horiz;
  return ship.cells !== null;
}

export function clearFleet(player: PlayerState): void {
  for (const ship of player.ships) {
    ship.cells = null;
    ship.hits = 0;
    ship.sunk = false;
    ship.horiz = true;
  }
}

/** Legacy autoFleet: random tries, then a full scan, with an injected RNG. */
export function autoPlaceFleet(player: PlayerState, random: () => number): boolean {
  const grid = fleetGrid(player);
  for (const ship of player.ships) {
    if (ship.cells) continue;
    let done = false;
    for (let attempt = 0; attempt < 400 && !done; attempt += 1) {
      const horiz = random() < 0.5;
      const row = Math.floor(random() * BOARD_SIZE);
      const col = Math.floor(random() * BOARD_SIZE);
      if (canPlace(grid, row, col, ship.len, horiz)) {
        ship.cells = cellsOf(row, col, ship.len, horiz);
        ship.horiz = horiz;
        for (const [r, c] of ship.cells ?? []) {
          const line = grid[r];
          if (line) line[c] = 1;
        }
        done = true;
      }
    }
    if (!done) {
      outer: for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < BOARD_SIZE; col += 1) {
          for (const horiz of [true, false]) {
            if (canPlace(grid, row, col, ship.len, horiz)) {
              ship.cells = cellsOf(row, col, ship.len, horiz);
              ship.horiz = horiz;
              for (const [r, c] of ship.cells ?? []) {
                const line = grid[r];
                if (line) line[c] = 1;
              }
              done = true;
              break outer;
            }
          }
        }
      }
    }
    if (!done) return false;
  }
  return true;
}

/**
 * Legacy placeFleetFromSpec: handcrafted fleet positions first, then a scan
 * fallback so a bad spec can never leave a ship unplaced.
 */
export function placeFleetFromSpec(player: PlayerState, spec: readonly ShipSpec[] | undefined): boolean {
  const grid = fleetGrid(player);
  const put = (shipIndex: number, row: number, col: number, horiz: boolean): boolean => {
    const ship = player.ships[shipIndex];
    if (!ship || ship.cells) return false;
    if (!canPlace(grid, row, col, ship.len, horiz)) return false;
    ship.cells = cellsOf(row, col, ship.len, horiz);
    ship.horiz = horiz;
    for (const [r, c] of ship.cells ?? []) {
      const line = grid[r];
      if (line) line[c] = shipIndex;
    }
    return true;
  };

  spec?.forEach((entry, index) => {
    put(index, entry[0], entry[1], entry[2] === 1);
  });

  for (let index = 0; index < player.ships.length; index += 1) {
    if (player.ships[index]?.cells) continue;
    let done = false;
    for (let row = 0; row < BOARD_SIZE && !done; row += 1) {
      for (let col = 0; col < BOARD_SIZE && !done; col += 1) {
        for (const horiz of [true, false]) {
          if (put(index, row, col, horiz)) {
            done = true;
            break;
          }
        }
      }
    }
    if (!done) return false;
  }
  return true;
}

/* -------------------------------- geometry -------------------------------- */

export interface Bounds {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export function box(cells: readonly Cell[]): Bounds {
  let r0 = BOARD_SIZE;
  let c0 = BOARD_SIZE;
  let r1 = -1;
  let c1 = -1;
  for (const [r, c] of cells) {
    r0 = Math.min(r0, r);
    c0 = Math.min(c0, c);
    r1 = Math.max(r1, r);
    c1 = Math.max(c1, c);
  }
  if (r1 < 0) return { r0: 0, c0: 0, r1: 0, c1: 0 };
  return { r0, c0, r1, c1 };
}

/** Center plus the four orthogonal neighbours (airstrike footprint). */
export function plusCells(row: number, col: number): Cell[] {
  const out: Cell[] = [[row, col]];
  for (const [dr, dc] of ORTH) {
    const r = row + dr;
    const c = col + dc;
    if (inBounds(r, c)) out.push([r, c]);
  }
  return out;
}

/** 3×3 footprint centred on the cell (radar, submarine sonar, nuclear). */
export function area3(row: number, col: number): Cell[] {
  const out: Cell[] = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (inBounds(row + dr, col + dc)) out.push([row + dr, col + dc]);
    }
  }
  return out;
}

/** 3 columns × 2 rows bombing footprint (aircraft). */
export function area32(row: number, col: number): Cell[] {
  const out: Cell[] = [];
  for (let dr = 0; dr < 2; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (inBounds(row + dr, col + dc)) out.push([row + dr, col + dc]);
    }
  }
  return out;
}

/** Full ray from the launch cell to the board edge along one axis (torpedo). */
export function rayCells(row: number, col: number, horiz: boolean): Cell[] {
  const out: Cell[] = [];
  for (let step = 0; step < BOARD_SIZE; step += 1) {
    const r = horiz ? row : row + step;
    const c = horiz ? col + step : col;
    if (!inBounds(r, c)) break;
    out.push([r, c]);
  }
  return out;
}

/* --------------------------------- state ---------------------------------- */

export type Phase = "setup" | "battle" | "over";
export type EventResult = "miss" | "hit" | "sunk" | "scan" | "mine" | "nuclear" | "repair";

export interface EventCell {
  r: number;
  c: number;
  res: EventResult;
}

export interface BattleEvent {
  id: number;
  type: string;
  board: Side | null;
  cells: EventCell[];
  actor?: Side;
  n?: number;
  ship?: string;
  path?: Cell[];
  horiz?: boolean;
  detonated?: boolean;
  stunned?: string;
  reason?: string;
  winner?: Side;
  name?: string;
  level?: number;
  objective?: string;
  text?: string;
  kind?: string;
}

export interface BattleshipState {
  phase: Phase;
  turn: Side;
  winner: Side | null;
  players: [PlayerState, PlayerState];
  aiSkill: number;
  shotLimit: number;
  /** Basic shots fired per side; the level shot limit only counts side 0. */
  shotsFiredBy: [number, number];
  objective: string;
  level: number;
  levelName: string;
  endless: boolean;
  reason?: "fleet" | "shotlimit";
  ev: BattleEvent;
}

export interface StateOptions {
  level: number;
  levelName: string;
  objective: string;
  aiSkill: number;
  shotLimit: number;
  playerMoney: number;
  aiMoney: number;
  endless?: boolean;
  playerName?: string;
  aiName?: string;
}

export function createState(options: StateOptions): BattleshipState {
  return {
    phase: "setup",
    turn: 0,
    winner: null,
    players: [
      createPlayer(options.playerName ?? "You", options.playerMoney),
      createPlayer(options.aiName ?? "AI", options.aiMoney),
    ],
    aiSkill: options.aiSkill,
    shotLimit: options.shotLimit,
    shotsFiredBy: [0, 0],
    objective: options.objective,
    level: options.level,
    levelName: options.levelName,
    endless: options.endless ?? false,
    ev: { id: 0, type: "start", board: null, cells: [] },
  };
}

function setEvent(
  state: BattleshipState,
  type: string,
  board: Side | null,
  cells: EventCell[],
  extra: Partial<BattleEvent> = {},
): void {
  state.ev = { id: state.ev.id + 1, type, board, cells, ...extra };
}

/** Cheat feedback rides the same event channel as combat. */
export function cheatEvent(state: BattleshipState, text: string, kind: "good" | "bad" = "good"): void {
  setEvent(state, "cheat", null, [], { text, kind });
}

/* ------------------------------ combat core ------------------------------- */

export type ShotResult = "miss" | "hit" | "sunk" | "mine";

interface Resolved {
  res: ShotResult;
  ship?: Ship;
}

function markSunk(player: PlayerState, ship: Ship): void {
  ship.sunk = true;
  player.money += SINK_PAY;
  for (const [r, c] of ship.cells ?? []) player.shots[cellKey(r, c)] = "sunk";
}

/** Basic shell: mines detonate and stun the attacker, ships take a hit. */
export function resolveShot(state: BattleshipState, attacker: Side, row: number, col: number): Resolved {
  const p = state.players[attacker];
  const d = state.players[opponent(attacker)];
  const k = cellKey(row, col);
  const grid = fleetGrid(d);
  const mineIndex = d.mines.findIndex(([r, c]) => r === row && c === col);
  const shipIndex = grid[row]?.[col] ?? -1;

  if (mineIndex >= 0 && shipIndex < 0) {
    d.mines.splice(mineIndex, 1);
    p.shots[k] = "miss";
    p.stun = true;
    return { res: "mine" };
  }
  if (shipIndex < 0) {
    p.shots[k] = "miss";
    return { res: "miss" };
  }
  const ship = d.ships[shipIndex];
  if (!ship) {
    p.shots[k] = "miss";
    return { res: "miss" };
  }
  ship.hits += 1;
  p.shots[k] = "hit";
  p.money += HIT_PAY;
  if (ship.hits >= ship.len) {
    markSunk(p, ship);
    return { res: "sunk", ship };
  }
  return { res: "hit", ship };
}

/** Special weapons hit hulls directly: no mines, no stun, no double damage. */
function forceHit(state: BattleshipState, attacker: Side, row: number, col: number): Resolved | null {
  const p = state.players[attacker];
  const d = state.players[opponent(attacker)];
  const k = cellKey(row, col);
  if (p.shots[k]) return null;
  const shipIndex = fleetGrid(d)[row]?.[col] ?? -1;
  if (shipIndex < 0) {
    p.shots[k] = "miss";
    return { res: "miss" };
  }
  const ship = d.ships[shipIndex];
  if (!ship) {
    p.shots[k] = "miss";
    return { res: "miss" };
  }
  ship.hits += 1;
  p.shots[k] = "hit";
  p.money += HIT_PAY;
  if (ship.hits >= ship.len) {
    markSunk(p, ship);
    return { res: "sunk", ship };
  }
  return { res: "hit", ship };
}

export function checkWin(state: BattleshipState, side: Side): boolean {
  if (!allSunk(state.players[opponent(side)])) return false;
  state.phase = "over";
  state.winner = side;
  state.reason = "fleet";
  setEvent(state, "over", null, [], { winner: side, objective: state.objective });
  return true;
}

/** Turn hand-off; a stunned player loses their next turn. */
export function passTurn(state: BattleshipState, from: Side): void {
  let next = opponent(from);
  const stunned = state.players[next];
  if (stunned.stun) {
    stunned.stun = false;
    state.ev.stunned = stunned.name;
    next = from;
  }
  state.turn = next;
  state.players[next].money += INCOME;
}

function maybeFailShotLimit(state: BattleshipState, actor: Side): void {
  if (state.phase !== "battle" || actor !== 0) return;
  const limit = state.shotLimit | 0;
  if (!limit) return;
  if ((state.shotsFiredBy[0] | 0) >= limit && state.winner === null) {
    state.phase = "over";
    state.winner = 1;
    state.reason = "shotlimit";
    setEvent(state, "over", null, [], {
      winner: 1,
      objective: state.objective,
      reason: "shotlimit",
    });
  }
}

/** Basic shot. Returns false when the action is illegal for this turn. */
export function fire(state: BattleshipState, side: Side, row: number, col: number): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  if (!inBounds(row, col)) return false;
  const p = state.players[side];
  if (p.shots[cellKey(row, col)]) return false;
  state.shotsFiredBy[side] = (state.shotsFiredBy[side] | 0) + 1;
  const out = resolveShot(state, side, row, col);
  if (out.res === "sunk" && out.ship) {
    setEvent(
      state,
      "sunk",
      opponent(side),
      shipCells(out.ship).map(([r, c]) => ({ r, c, res: "sunk" as const })),
      { actor: side, ship: out.ship.name },
    );
  } else {
    setEvent(state, out.res, opponent(side), [{ r: row, c: col, res: out.res }], { actor: side });
  }
  if (checkWin(state, side)) return true;
  if (out.res === "miss" || out.res === "mine") passTurn(state, side);
  maybeFailShotLimit(state, side);
  return true;
}

/* ----------------------------- special weapons ---------------------------- */

/** Airstrike: plus-shaped blast, spends the turn when nothing was hit. */
export function useStrike(state: BattleshipState, side: Side, row: number, col: number): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  if (p.money < COSTS.strike || !inBounds(row, col)) return false;
  const cells = plusCells(row, col).filter(([r, c]) => !p.shots[cellKey(r, c)]);
  if (cells.length === 0) return false;
  p.money -= COSTS.strike;
  let any = false;
  const fx: EventCell[] = [];
  for (const [r, c] of cells) {
    const out = resolveShot(state, side, r, c);
    if (out.res === "hit" || out.res === "sunk") any = true;
    fx.push({ r, c, res: out.res });
  }
  const n = fx.filter((entry) => entry.res === "hit" || entry.res === "sunk").length;
  setEvent(state, "strike", opponent(side), fx, { actor: side, n });
  if (checkWin(state, side)) return true;
  if (!any) passTurn(state, side);
  return true;
}

/** Radar: 3×3 sonar sweep, always spends the turn. */
export function useRadar(state: BattleshipState, side: Side, row: number, col: number): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (p.money < COSTS.radar || !inBounds(row, col)) return false;
  p.money -= COSTS.radar;
  const grid = fleetGrid(d);
  for (const [r, c] of area3(row, col)) {
    p.scans[cellKey(r, c)] =
      (grid[r]?.[c] ?? -1) >= 0 ? 1 : d.mines.some(([mr, mc]) => mr === r && mc === c) ? 2 : 0;
  }
  setEvent(state, "radar", opponent(side), [{ r: row, c: col, res: "scan" }], { actor: side });
  passTurn(state, side);
  return true;
}

/**
 * Torpedo: runs along a full row/column, marking water as it goes and stopping
 * on the first ship (hit) or enemy mine (detonation + stun).
 */
export function useTorpedo(
  state: BattleshipState,
  side: Side,
  row: number,
  col: number,
  horiz: boolean,
): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (p.money < COSTS.torpedo || !inBounds(row, col)) return false;
  p.money -= COSTS.torpedo;
  const grid = fleetGrid(d);
  const path = rayCells(row, col, horiz);
  const cells: EventCell[] = [];
  let detonated = false;

  for (const [r, c] of path) {
    const k = cellKey(r, c);
    if (p.shots[k]) continue; // already marked: fly past it
    const mineIndex = d.mines.findIndex(([mr, mc]) => mr === r && mc === c);
    const shipIndex = grid[r]?.[c] ?? -1;
    if (mineIndex >= 0 && shipIndex < 0) {
      d.mines.splice(mineIndex, 1);
      p.shots[k] = "mine";
      p.stun = true;
      cells.push({ r, c, res: "mine" });
      detonated = true;
      break;
    }
    if (shipIndex >= 0) {
      const ship = d.ships[shipIndex];
      if (!ship) break;
      ship.hits += 1;
      p.shots[k] = "hit";
      p.money += HIT_PAY;
      if (ship.hits >= ship.len) markSunk(p, ship);
      cells.push({ r, c, res: ship.sunk ? "sunk" : "hit" });
      break;
    }
    p.shots[k] = "miss";
    cells.push({ r, c, res: "miss" });
  }

  const n = cells.filter((entry) => entry.res === "hit" || entry.res === "sunk").length;
  setEvent(state, "torpedo", opponent(side), cells, {
    actor: side,
    n,
    path,
    horiz,
    detonated,
  });
  if (checkWin(state, side)) return true;
  if (!n) passTurn(state, side);
  return true;
}

/** Aircraft: bombs a 3×2 footprint, spends the turn when nothing was hit. */
export function useAircraft(state: BattleshipState, side: Side, row: number, col: number): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  if (p.money < COSTS.aircraft || !inBounds(row, col)) return false;
  p.money -= COSTS.aircraft;
  const cells: EventCell[] = [];
  for (const [r, c] of area32(row, col)) {
    if (p.shots[cellKey(r, c)]) continue;
    const out = forceHit(state, side, r, c);
    if (out) cells.push({ r, c, res: out.res });
  }
  const n = cells.filter((entry) => entry.res === "hit" || entry.res === "sunk").length;
  setEvent(state, "aircraft", opponent(side), cells, { actor: side, n });
  if (checkWin(state, side)) return true;
  if (!n) passTurn(state, side);
  return true;
}

/** Submarine: guaranteed strike on an intact, unhit hull cell + 3×3 sonar. */
export function useSubmarine(
  state: BattleshipState,
  side: Side,
  random: () => number = Math.random,
): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (p.money < COSTS.submarine) return false;
  const options: Cell[] = [];
  for (const ship of d.ships) {
    if (!ship.cells || ship.sunk) continue;
    for (const [r, c] of ship.cells) {
      if (!p.shots[cellKey(r, c)]) options.push([r, c]);
    }
  }
  if (options.length === 0) return false;
  p.money -= COSTS.submarine;
  const target = options[Math.floor(random() * options.length)] ?? options[0];
  if (!target) return false;
  const [row, col] = target;
  const grid = fleetGrid(d);
  for (const [r, c] of area3(row, col)) {
    p.scans[cellKey(r, c)] =
      (grid[r]?.[c] ?? -1) >= 0 ? 1 : d.mines.some(([mr, mc]) => mr === r && mc === c) ? 2 : 0;
  }
  const out = forceHit(state, side, row, col);
  const cells: EventCell[] = [{ r: row, c: col, res: "scan" }];
  if (out) cells.push({ r: row, c: col, res: out.res });
  setEvent(state, "submarine", opponent(side), cells, { actor: side, n: out ? 1 : 0 });
  if (checkWin(state, side)) return true;
  return true; // guaranteed hit: keep the turn
}

/** Nuclear bomb: instantly sinks every ship caught in the 3×3 blast. */
export function useNuclear(state: BattleshipState, side: Side, row: number, col: number): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (p.money < COSTS.nuclear || !inBounds(row, col)) return false;
  const grid = fleetGrid(d);
  const area = area3(row, col);
  if (!area.some(([r, c]) => (grid[r]?.[c] ?? -1) >= 0 && !d.ships[grid[r]?.[c] ?? 0]?.sunk)) {
    return false;
  }
  p.money -= COSTS.nuclear;
  const sunkNames = new Set<string>();
  const cells: EventCell[] = [];
  for (const [r, c] of area) {
    const index = grid[r]?.[c] ?? -1;
    const k = cellKey(r, c);
    if (index >= 0) {
      const ship = d.ships[index];
      if (!ship) continue;
      if (!ship.sunk) {
        ship.sunk = true;
        ship.hits = ship.len;
        sunkNames.add(ship.name);
        p.money += SINK_PAY;
      }
      for (const [sr, sc] of ship.cells ?? []) p.shots[cellKey(sr, sc)] = "sunk";
      cells.push({ r, c, res: "sunk" });
    } else {
      p.shots[k] = "miss";
      cells.push({ r, c, res: "miss" });
    }
  }
  cells.push({ r: row, c: col, res: "nuclear" });
  setEvent(state, "nuclear", opponent(side), cells, { actor: side, n: sunkNames.size });
  checkWin(state, side);
  return true;
}

/** EMP: disables the enemy's next turn. */
export function useEmp(state: BattleshipState, side: Side): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (d.stun || p.money < COSTS.emp) return false;
  p.money -= COSTS.emp;
  d.stun = true;
  setEvent(state, "emp", null, [], { actor: side });
  return true;
}

/** Repair: removes one hit from the most damaged ship. */
export function useRepair(state: BattleshipState, side: Side): boolean {
  if (state.phase !== "battle" || state.turn !== side) return false;
  const p = state.players[side];
  const d = state.players[opponent(side)];
  const damaged = p.ships.filter((ship) => ship.cells !== null && !ship.sunk && ship.hits > 0);
  if (damaged.length === 0 || p.money < COSTS.repair) return false;
  const ship = damaged.reduce((worst, entry) => (entry.hits > worst.hits ? entry : worst));
  p.money -= COSTS.repair;
  ship.hits -= 1;
  for (const [r, c] of ship.cells ?? []) {
    const k = cellKey(r, c);
    if (d.shots[k] === "hit") {
      delete d.shots[k];
      break;
    }
  }
  setEvent(state, "repair", null, [], { actor: side, ship: ship.name });
  return true;
}

/* --------------------------------- mines ---------------------------------- */

export function mineAllowed(state: BattleshipState, side: Side, row: number, col: number): boolean {
  const p = state.players[side];
  const d = state.players[opponent(side)];
  if (!inBounds(row, col) || p.money < COSTS.mine) return false;
  if ((fleetGrid(p)[row]?.[col] ?? -1) >= 0) return false;
  if (p.mines.some(([r, c]) => r === row && c === col)) return false;
  if (d.shots[cellKey(row, col)]) return false;
  return true;
}

export function placeMine(state: BattleshipState, side: Side, row: number, col: number): boolean {
  const p = state.players[side];
  const phaseOk =
    state.phase === "setup" ? !p.ready : state.phase === "battle" && state.turn === side;
  if (!phaseOk || !mineAllowed(state, side, row, col)) return false;
  p.money -= COSTS.mine;
  p.mines.push([row, col]);
  setEvent(state, "mineplace", null, [], { actor: side });
  return true;
}

export function mineSpot(state: BattleshipState, side: Side, random: () => number): Cell | null {
  const free: Cell[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      if (mineAllowed(state, side, r, c)) free.push([r, c]);
    }
  }
  return free.length > 0 ? (free[Math.floor(random() * free.length)] ?? null) : null;
}

/* ------------------------------ battle start ------------------------------ */

export function startBattle(state: BattleshipState, random: () => number): void {
  state.phase = "battle";
  state.turn = random() < 0.5 ? 0 : 1;
  setEvent(state, "start", null, [], {
    name: state.players[state.turn].name,
    level: state.level,
    objective: state.objective,
  });
}

/** Places the AI fleet from the level spec plus its starting mines. */
export function prepareAi(
  state: BattleshipState,
  spec: readonly ShipSpec[] | undefined,
  mines: number,
  random: () => number,
): void {
  const ai = state.players[1];
  placeFleetFromSpec(ai, spec);
  for (let i = 0; i < mines; i += 1) {
    const spot = mineSpot(state, 1, random);
    if (spot) placeMine(state, 1, spot[0], spot[1]);
  }
  ai.ready = true;
}

/* ----------------------------------- AI ------------------------------------ */

function clampSkill(value: number): number {
  return Math.max(0, Math.min(4, Math.trunc(value)));
}

/** Targeting heuristic: known scan contacts, then hunt around hits, then parity. */
export function aiPick(state: BattleshipState, side: Side, random: () => number): Cell | null {
  const p = state.players[side];
  const tried = (r: number, c: number): boolean => Boolean(p.shots[cellKey(r, c)]);

  const scanHits: Cell[] = [];
  for (const key of Object.keys(p.scans)) {
    if (p.scans[key] === 1 && !p.shots[key]) scanHits.push(parseCellKey(key));
  }
  if (scanHits.length > 0) return scanHits[Math.floor(random() * scanHits.length)] ?? null;

  const pending: Cell[] = [];
  for (const key of Object.keys(p.shots)) {
    if (p.shots[key] === "hit") pending.push(parseCellKey(key));
  }
  if (pending.length > 0) {
    for (let i = 0; i < pending.length; i += 1) {
      for (let j = i + 1; j < pending.length; j += 1) {
        const a = pending[i];
        const b = pending[j];
        if (!a || !b) continue;
        const [r1, c1] = a;
        const [r2, c2] = b;
        let candidates: Cell[] = [];
        if (r1 === r2) {
          const lo = Math.min(c1, c2);
          const hi = Math.max(c1, c2);
          candidates = [
            [r1, lo - 1],
            [r1, hi + 1],
          ];
        } else if (c1 === c2) {
          const lo = Math.min(r1, r2);
          const hi = Math.max(r1, r2);
          candidates = [
            [lo - 1, c1],
            [hi + 1, c1],
          ];
        }
        const ok = candidates.filter(([r, c]) => inBounds(r, c) && !tried(r, c));
        if (ok.length > 0) return ok[Math.floor(random() * ok.length)] ?? null;
      }
    }
    const options: Cell[] = [];
    for (const [r, c] of pending) {
      for (const [dr, dc] of ORTH) {
        const r2 = r + dr;
        const c2 = c + dc;
        if (inBounds(r2, c2) && !tried(r2, c2)) options.push([r2, c2]);
      }
    }
    if (options.length > 0) return options[Math.floor(random() * options.length)] ?? null;
  }

  let free: Cell[] = [];
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const v = p.scans[cellKey(r, c)];
      if (!tried(r, c) && v !== 0 && v !== 2) free.push([r, c]);
    }
  }
  if (free.length === 0) {
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) if (!tried(r, c)) free.push([r, c]);
    }
  }
  if (free.length === 0) return null;
  const parity = free.filter(([r, c]) => (r + c) % 2 === 0);
  const pool = parity.length > 0 ? parity : free;
  return pool[Math.floor(random() * pool.length)] ?? null;
}

/** Best center for a blast weapon: a pending hit, else a scan contact. */
export function aiStrikeCenter(state: BattleshipState, side: Side): Cell | null {
  const p = state.players[side];
  const pending: Cell[] = [];
  for (const key of Object.keys(p.shots)) {
    if (p.shots[key] === "hit") pending.push(parseCellKey(key));
  }
  if (pending.length > 0) return pending[0] ?? null;
  const contacts: Cell[] = [];
  for (const key of Object.keys(p.scans)) {
    if (p.scans[key] === 1 && !p.shots[key]) contacts.push(parseCellKey(key));
  }
  return contacts[0] ?? null;
}

/**
 * One AI decision, ported from the legacy aiTurn: maybe repair, maybe lay a
 * mine, maybe spend on a special weapon, otherwise aim and fire.
 */
export function aiTurn(state: BattleshipState, random: () => number = Math.random): boolean {
  if (state.phase !== "battle" || state.turn !== 1 || state.winner !== null) return false;
  const ai = state.players[1];
  const human = state.players[0];
  const skill = clampSkill(state.aiSkill);

  const damaged = ai.ships.some((ship) => ship.cells !== null && !ship.sunk && ship.hits > 0);
  if (damaged && ai.money >= COSTS.repair && random() < 0.2 + skill * 0.08) useRepair(state, 1);
  if (ai.money >= COSTS.mine && ai.mines.length < 2 + skill && random() < 0.05 + skill * 0.04) {
    const spot = mineSpot(state, 1, random);
    if (spot) placeMine(state, 1, spot[0], spot[1]);
  }

  const center = aiStrikeCenter(state, 1);
  if (
    skill >= 3 &&
    center &&
    ai.money >= COSTS.nuclear &&
    random() < 0.08 + skill * 0.02 &&
    useNuclear(state, 1, center[0], center[1])
  ) {
    return true;
  }
  if (
    skill >= 2 &&
    center &&
    ai.money >= COSTS.aircraft &&
    random() < 0.1 + skill * 0.03 &&
    useAircraft(state, 1, center[0], center[1])
  ) {
    return true;
  }
  if (skill >= 2 && ai.money >= COSTS.submarine && random() < 0.1 + skill * 0.03 && useSubmarine(state, 1, random)) {
    return true;
  }
  if (skill >= 2 && ai.money >= COSTS.emp && !human.stun && random() < 0.06 + skill * 0.03 && useEmp(state, 1)) {
    return true;
  }
  if (
    skill >= 1 &&
    center &&
    ai.money >= COSTS.strike &&
    random() < 0.2 + skill * 0.1 &&
    useStrike(state, 1, center[0], center[1])
  ) {
    return true;
  }
  if (skill >= 1 && ai.money >= COSTS.radar && random() < 0.1 + skill * 0.04) {
    if (useRadar(state, 1, Math.floor(random() * BOARD_SIZE), Math.floor(random() * BOARD_SIZE))) {
      return true;
    }
  }

  let pick = aiPick(state, 1, random);
  if ((skill <= 0 && random() < 0.35) || (skill === 1 && random() < 0.15)) {
    const free: Cell[] = [];
    for (let r = 0; r < BOARD_SIZE; r += 1) {
      for (let c = 0; c < BOARD_SIZE; c += 1) if (!ai.shots[cellKey(r, c)]) free.push([r, c]);
    }
    if (free.length > 0) pick = free[Math.floor(random() * free.length)] ?? pick;
  }
  if (pick) fire(state, 1, pick[0], pick[1]);
  else passTurn(state, 1);
  return true;
}

/* ------------------------------ seeded random ----------------------------- */

/** Legacy LCG used by the endless fleet generator and by tests. */
export function createSeededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 0x100000000;
  };
}

/** Legacy genFleetFromSeed: deterministic, gap-respecting fleet layout. */
export function generateFleet(seed: number): ShipSpec[] {
  const random = createSeededRandom(seed);
  const grid: number[][] = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => -1),
  );
  const result: ShipSpec[] = [];
  const mark = (row: number, col: number, len: number, horiz: boolean, index: number): void => {
    for (let i = 0; i < len; i += 1) {
      const r = horiz ? row : row + i;
      const c = horiz ? col + i : col;
      const line = grid[r];
      if (line) line[c] = index;
    }
  };

  for (let index = 0; index < FLEET.length; index += 1) {
    const len = FLEET[index]?.len ?? 2;
    let done = false;
    for (let attempt = 0; attempt < 900 && !done; attempt += 1) {
      const horiz = random() < 0.5;
      const row = Math.floor(random() * BOARD_SIZE);
      const col = Math.floor(random() * BOARD_SIZE);
      if (canPlace(grid, row, col, len, horiz)) {
        mark(row, col, len, horiz, index);
        result.push([row, col, horiz ? 1 : 0]);
        done = true;
      }
    }
    if (!done) {
      outer: for (let row = 0; row < BOARD_SIZE; row += 1) {
        for (let col = 0; col < BOARD_SIZE; col += 1) {
          for (const horiz of [true, false]) {
            if (canPlace(grid, row, col, len, horiz)) {
              mark(row, col, len, horiz, index);
              result.push([row, col, horiz ? 1 : 0]);
              done = true;
              break outer;
            }
          }
        }
      }
    }
    if (!done) {
      // Legacy fallback: a fixed column of ships, always legal on 10×10.
      return [
        [0, 0, 1],
        [2, 0, 1],
        [4, 0, 1],
        [6, 0, 1],
        [8, 0, 1],
      ];
    }
  }
  return result;
}
