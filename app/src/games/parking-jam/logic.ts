/*
 * Pure Parking Jam rules. No Phaser, no DOM: shared by the scene, the level
 * campaign, the session and the unit tests.
 *
 * The lot is a 6x6 grid with an exit on the right edge of row 2. Cars slide
 * along their own axis; a slide of any distance counts as one move. Drive the
 * gold car far enough right that it clears the exit to win.
 */

export const BOARD_SIZE = 6;
export const EXIT_ROW = 2;

export type CarLength = 2 | 3;

export interface Car {
  id: number;
  x: number;
  y: number;
  len: CarLength;
  horiz: boolean;
  main?: boolean;
}

/** A slide: move car `id` to (x, y). Multi-cell slides are one move. */
export interface SlideMove {
  id: number;
  x: number;
  y: number;
}

export interface SolveInfo {
  /** Minimum number of slides, or -1 when the bounded search gives up. */
  par: number;
  /** First slide of an optimal line, when one was found. */
  move: SlideMove | null;
}

export type ParkingDifficulty = "easy" | "classic" | "hard";

export interface GeneratedLevel {
  cars: Car[];
  par: number;
}

export const DIFFICULTIES: Record<ParkingDifficulty, { label: string; cars: number; par: number }> = {
  easy: { label: "Easy", cars: 6, par: 3 },
  classic: { label: "Classic", cars: 8, par: 5 },
  hard: { label: "Hard", cars: 9, par: 8 },
};

function inBounds(value: number, length: number): boolean {
  return value >= 0 && value + length <= BOARD_SIZE;
}

export function cellsOf(car: Pick<Car, "x" | "y" | "len" | "horiz">): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let step = 0; step < car.len; step += 1) {
    cells.push(car.horiz ? [car.x + step, car.y] : [car.x, car.y + step]);
  }
  return cells;
}

export function occupied(cars: readonly Car[], skipId: number): Set<string> {
  const cells = new Set<string>();
  for (const car of cars) {
    if (car.id === skipId) continue;
    for (const [x, y] of cellsOf(car)) cells.add(`${x},${y}`);
  }
  return cells;
}

/** Every single-slide destination for every car (multi-cell slides are one move). */
export function legalMoves(cars: readonly Car[]): SlideMove[] {
  const moves: SlideMove[] = [];
  for (const car of cars) {
    const blocked = occupied(cars, car.id);
    for (const direction of [-1, 1] as const) {
      for (let step = 1; step < BOARD_SIZE; step += 1) {
        const x = car.x + (car.horiz ? direction * step : 0);
        const y = car.y + (car.horiz ? 0 : direction * step);
        if (!inBounds(x, car.horiz ? car.len : 1) || !inBounds(y, car.horiz ? 1 : car.len)) break;
        const leadX = car.horiz ? (direction > 0 ? car.x + car.len - 1 + step : car.x - step) : car.x;
        const leadY = car.horiz ? car.y : direction > 0 ? car.y + car.len - 1 + step : car.y - step;
        if (blocked.has(`${leadX},${leadY}`)) break;
        moves.push({ id: car.id, x, y });
      }
    }
  }
  return moves;
}

export function applyMove(cars: readonly Car[], id: number, x: number, y: number): Car[] {
  return cars.map((car) => (car.id === id ? { ...car, x, y } : car));
}

export function isSolved(cars: readonly Car[]): boolean {
  const main = cars.find((car) => car.main);
  return main !== undefined && main.x + main.len >= BOARD_SIZE;
}

export function keyOf(cars: readonly Car[]): string {
  return cars.map((car) => `${car.x},${car.y}`).join(";");
}

export interface SolveOptions {
  maxNodes?: number;
  maxDepth?: number;
}

interface SearchNode {
  cars: Car[];
  first: SlideMove | null;
}

/**
 * BFS over slides: `par` is the minimum number of slides and `move` is the
 * first slide of an optimal line. Bounded by nodes/depth so it never blocks
 * the UI for long.
 */
export function solveInfo(cars: readonly Car[], options: SolveOptions = {}): SolveInfo {
  const maxNodes = options.maxNodes ?? 12_000;
  const maxDepth = options.maxDepth ?? 24;
  const start = cars.map((car) => ({ ...car }));
  if (isSolved(start)) return { par: 0, move: null };

  const seen = new Set<string>([keyOf(start)]);
  let frontier: SearchNode[] = [{ cars: start, first: null }];
  for (let depth = 1; depth <= maxDepth; depth += 1) {
    const next: SearchNode[] = [];
    for (const node of frontier) {
      for (const move of legalMoves(node.cars)) {
        const moved = applyMove(node.cars, move.id, move.x, move.y);
        const first = node.first ?? move;
        if (isSolved(moved)) return { par: depth, move: first };
        const key = keyOf(moved);
        if (seen.has(key)) continue;
        seen.add(key);
        if (seen.size >= maxNodes) return { par: -1, move: null };
        next.push({ cars: moved, first });
      }
    }
    frontier = next;
    if (frontier.length === 0) break;
  }
  return { par: -1, move: null };
}

export function blockersAhead(cars: readonly Car[]): number {
  const main = cars.find((car) => car.main);
  if (!main) return 0;
  return cars.filter(
    (car) => !car.main && !car.horiz && car.x > main.x && car.y <= EXIT_ROW && car.y + car.len > EXIT_ROW,
  ).length;
}

/** Seeded LCG used by the endless generator (never Math.random). */
export function makeRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function fallbackCars(): Car[] {
  return [
    { id: 0, x: 0, y: EXIT_ROW, len: 2, horiz: true, main: true },
    { id: 1, x: 2, y: 0, len: 3, horiz: false },
  ];
}

function fallbackPar(): number {
  return Math.max(1, solveInfo(fallbackCars()).par);
}

function tryAddCar(rng: () => number, cars: Car[]): void {
  const horiz = rng() < 0.5;
  const len: CarLength = rng() < 0.58 ? 2 : 3;
  const x = Math.floor(rng() * (horiz ? BOARD_SIZE - len + 1 : BOARD_SIZE));
  const y = Math.floor(rng() * (horiz ? BOARD_SIZE : BOARD_SIZE - len + 1));
  // A horizontal car in the exit lane could never clear it.
  if (horiz && y === EXIT_ROW) return;
  const candidate: Car = { id: cars.length, x, y, len, horiz };
  const blocked = occupied(cars, -1);
  if (cellsOf(candidate).every(([cx, cy]) => !blocked.has(`${cx},${cy}`))) cars.push(candidate);
}

/**
 * Random deal adapted from the legacy generator: main car first, then (for the
 * endless mode) one or two deliberate exit blockers, then random cars.
 */
function deal(rng: () => number, target: number, biasBlockers: boolean): Car[] {
  const main: Car = { id: 0, x: Math.floor(rng() * 3), y: EXIT_ROW, len: 2, horiz: true, main: true };
  const cars: Car[] = [main];
  if (biasBlockers) {
    const blockers = 1 + Math.floor(rng() * 2);
    for (let placed = 0; placed < blockers && cars.length < target; placed += 1) {
      const room = BOARD_SIZE - main.x - main.len;
      if (room <= 0) break;
      const x = main.x + main.len + Math.floor(rng() * room);
      const y = Math.floor(rng() * (EXIT_ROW + 1));
      for (const len of [3, 2] as const) {
        if (y + len > BOARD_SIZE) continue;
        const candidate: Car = { id: cars.length, x, y, len, horiz: false };
        const blocked = occupied(cars, -1);
        if (cellsOf(candidate).every(([cx, cy]) => !blocked.has(`${cx},${cy}`))) {
          cars.push(candidate);
          break;
        }
      }
    }
  }
  let guard = 0;
  while (cars.length < target && guard < 300) {
    guard += 1;
    tryAddCar(rng, cars);
  }
  return cars;
}

/** Legacy random deal with a caller-supplied seeded RNG. */
export function generate(rng: () => number, difficulty: ParkingDifficulty = "classic"): GeneratedLevel {
  const config = DIFFICULTIES[difficulty];
  let best: GeneratedLevel | null = null;
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const needPar = attempt < 36 ? config.par : Math.max(2, config.par - 3);
    const cars = deal(rng, config.cars + Math.floor(rng() * 2), false);
    if (blockersAhead(cars) === 0) continue;
    const info = solveInfo(cars, {
      maxNodes: difficulty === "hard" ? 16_000 : 12_000,
      maxDepth: difficulty === "hard" ? 26 : 22,
    });
    if (info.par >= needPar) return { cars, par: info.par };
    if (info.par >= 1 && (!best || info.par > best.par)) best = { cars, par: info.par };
  }
  return best ?? { cars: fallbackCars(), par: fallbackPar() };
}

/**
 * Endless levels 101+: deterministic by level number. Like the legacy
 * generator every candidate is BFS-verified, but the search budget is a fixed
 * attempt count instead of a wall-clock timer so the result never changes.
 */
export function generateEndless(levelNum: number): GeneratedLevel {
  const level = Math.max(101, Math.floor(levelNum));
  const offset = level - 100;
  const rng = makeRng(0x504a0000 ^ ((level * 2654435761) >>> 0));
  const targetCars = Math.min(12, 9 + Math.floor(offset / 25));
  const targetPar = Math.min(14, 7 + Math.floor(offset / 12));
  let best: GeneratedLevel | null = null;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const cars = deal(rng, Math.min(12, targetCars + Math.floor(rng() * 2)), true);
    if (blockersAhead(cars) === 0) continue;
    const info = solveInfo(cars, { maxNodes: 18_000, maxDepth: 30 });
    if (info.par >= targetPar) return { cars, par: info.par };
    if (info.par >= 1 && (!best || info.par > best.par)) best = { cars, par: info.par };
  }
  return best ?? { cars: fallbackCars(), par: fallbackPar() };
}

/** Structural check shared by the campaign validator and the tests. */
export function isValidLevel(cars: readonly Car[]): boolean {
  if (cars.length === 0) return false;
  const seen = new Set<string>();
  let main: Car | null = null;
  for (const car of cars) {
    if (!Number.isInteger(car.id) || car.id < 0) return false;
    if (car.len !== 2 && car.len !== 3) return false;
    if (!Number.isInteger(car.x) || !Number.isInteger(car.y)) return false;
    if (car.horiz) {
      if (car.x < 0 || car.y < 0 || car.x + car.len > BOARD_SIZE || car.y >= BOARD_SIZE) return false;
    } else if (car.x < 0 || car.y < 0 || car.x >= BOARD_SIZE || car.y + car.len > BOARD_SIZE) {
      return false;
    }
    for (const [cx, cy] of cellsOf(car)) {
      const key = `${cx},${cy}`;
      if (seen.has(key)) return false;
      seen.add(key);
    }
    if (car.horiz && car.y === EXIT_ROW && !car.main) return false;
    if (car.main) {
      if (main) return false;
      main = car;
    }
  }
  return main !== null && main.horiz && main.y === EXIT_ROW && main.len === 2;
}

export function immediateWin(cars: readonly Car[]): SlideMove | null {
  for (const move of legalMoves(cars)) {
    if (isSolved(applyMove(cars, move.id, move.x, move.y))) return move;
  }
  return null;
}

/**
 * Legacy bot: win now > force a zugzwang > safe squeeze (never hand over the
 * exit). `rng` only breaks ties; it defaults to a fixed seed so the bot is
 * deterministic.
 */
export function botChoose(
  cars: readonly Car[],
  repeats: Record<string, number> = {},
  rng: () => number = makeRng(0x504a),
): SlideMove | null {
  const moves = legalMoves(cars);
  if (moves.length === 0) return null;
  const win = immediateWin(cars);
  if (win) return win;

  const scored = moves.map((move) => ({ move, next: applyMove(cars, move.id, move.x, move.y) }));
  const safe = scored.filter((entry) => !immediateWin(entry.next));
  const pool = safe.length > 0 ? safe : scored;
  const mainBefore = cars.find((car) => car.main);

  let best: SlideMove | null = null;
  let bestScore = -Infinity;
  for (const { move, next } of pool) {
    const replies = legalMoves(next);
    let opponentSafe = 0;
    for (const reply of replies) {
      if (!immediateWin(applyMove(next, reply.id, reply.x, reply.y))) opponentSafe += 1;
    }
    if (safe.length > 0 && replies.length > 0 && opponentSafe === 0) return move; // every reply loses

    const main = next.find((car) => car.main);
    let score = (main?.x ?? 0) * 1.4 - blockersAhead(next) * 2.2 - opponentSafe * 1.1 + rng() * 2;
    if (mainBefore && move.id === mainBefore.id && move.x < mainBefore.x) score -= 2.5;
    if ((repeats[keyOf(next)] ?? 0) >= 1) score -= 4;
    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }
  return best ?? moves[0] ?? null;
}
