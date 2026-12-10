/*
 * Klondike Solitaire rules, winnable-deal generator and solver.
 *
 * Ported from Gaming/solitaire.js: the pure rules (tableau/foundation
 * placement, run detection, stock passes), the seeded mulberry32 RNG, the
 * reverse-construction deal generator and the solution replayer are kept
 * behaviour-identical so levels 1-100 stay the same deals.
 *
 * No Phaser, no DOM: this file is validated headlessly by levels.test.ts.
 */

export type Suit = 0 | 1 | 2 | 3;
export type Seat = 0 | 1;

export const SUITS = ["spade", "heart", "diamond", "club"] as const;
export const MAX_PASSES = 3;

export interface Card {
  s: Suit;
  r: number;
  up: boolean;
}

export interface Board {
  cols: Card[][];
  stock: Card[];
  waste: Card[];
  found: Card[][];
  passes: number;
  moves: number;
  stuck: boolean;
  wild: boolean;
}

/** One step of the generated solution, in reverse-construction notation. */
export type SolutionOp =
  | readonly ["S", number]
  | readonly ["A", number, number]
  | readonly ["B" | "C", number, number, number];

export interface Deal {
  cols: Card[][];
  stock: Card[];
  solution: SolutionOp[] | null;
  attempts: number;
}

export type FromZone = { z: "waste" } | { z: "col"; c: number; i: number };
/** A source for "send top card to foundation": the index is optional and defaults to the top. */
export type TopSource = { z: "waste" } | { z: "col"; c: number; i?: number };
export type ToZone = { z: "col"; c: number } | { z: "found"; f: number };

export type MoveAction = { type: "move"; from: FromZone; to: ToZone };
export type CheatKind = "reveal" | "passes" | "wild" | "collect" | "undo";
export type Action =
  | { type: "draw" }
  | { type: "recycle" }
  | MoveAction
  | { type: "restart" }
  | { type: "cheat"; kind: CheatKind };

/* ------------------------------ pure rules ------------------------------- */

export function isRed(s: number): boolean {
  return s === 1 || s === 2;
}

/** Tableau builds down in alternating colors; only a King starts an empty column. */
export function canTableau(card: Card, onto: Card | null | undefined): boolean {
  if (!onto) return card.r === 13;
  return card.r === onto.r - 1 && isRed(card.s) !== isRed(onto.s);
}

/** Foundations build up by suit from the Ace. */
export function canFoundation(card: Card, top: Card | null | undefined): boolean {
  if (!top) return card.r === 1;
  return card.s === top.s && card.r === top.r + 1;
}

export function rankLabel(r: number): string {
  return r === 1 ? "A" : r === 11 ? "J" : r === 12 ? "Q" : r === 13 ? "K" : String(r);
}

/** First index of the longest valid face-up descending run at the bottom of a column. */
export function runStart(col: readonly Card[]): number {
  if (col.length === 0 || !col[col.length - 1]?.up) return col.length;
  let m = col.length - 1;
  while (m > 0) {
    const below = col[m - 1];
    const cur = col[m];
    if (!below || !cur || !below.up || cur.r !== below.r - 1 || isRed(cur.s) === isRed(below.s)) break;
    m -= 1;
  }
  return m;
}

export function flipTop(col: Card[]): void {
  const top = col[col.length - 1];
  if (top && !top.up) top.up = true;
}

export function foundTotal(board: Pick<Board, "found">): number {
  return board.found.reduce((total, pile) => total + pile.length, 0);
}

export function canRecycle(board: Board): boolean {
  return board.stock.length === 0 && board.waste.length > 0 && board.passes < MAX_PASSES - 1;
}

export function findFoundation(board: Board, card: Card): number {
  for (let f = 0; f < 4; f += 1) {
    const pile = board.found[f] ?? [];
    const top = pile.length > 0 ? pile[pile.length - 1] : null;
    if (canFoundation(card, top)) return f;
  }
  return -1;
}

/** True while the board still has any legal draw, recycle or move. */
export function hasAnyMove(board: Board): boolean {
  if (board.wild) return true;
  if (board.stock.length > 0 || canRecycle(board)) return true;

  const wasteTop = board.waste[board.waste.length - 1];
  if (wasteTop) {
    if (findFoundation(board, wasteTop) >= 0) return true;
    for (let c = 0; c < 7; c += 1) {
      const col = board.cols[c] ?? [];
      const onto = col.length > 0 ? col[col.length - 1] : null;
      if (canTableau(wasteTop, onto)) return true;
    }
  }

  for (let c = 0; c < 7; c += 1) {
    const col = board.cols[c] ?? [];
    const top = col[col.length - 1];
    if (top?.up && findFoundation(board, top) >= 0) return true;
  }

  for (let c = 0; c < 7; c += 1) {
    const col = board.cols[c] ?? [];
    if (col.length === 0) continue;
    const rs = runStart(col);
    for (let i = rs; i < col.length; i += 1) {
      const head = col[i];
      if (!head) continue;
      for (let d = 0; d < 7; d += 1) {
        if (d === c) continue;
        const dest = board.cols[d] ?? [];
        const onto = dest.length > 0 ? dest[dest.length - 1] : null;
        if (canTableau(head, onto)) return true;
      }
    }
  }
  return false;
}

/** Best single foundation move (lowest rank), shared by the bot, auto button and cheat. */
export function foundationPick(board: Board): MoveAction | null {
  let best: { r: number; action: MoveAction } | null = null;
  const consider = (card: Card, from: FromZone): void => {
    const f = findFoundation(board, card);
    if (f >= 0 && (!best || card.r < best.r)) {
      best = { r: card.r, action: { type: "move", from, to: { z: "found", f } } };
    }
  };

  const wasteTop = board.waste[board.waste.length - 1];
  if (wasteTop) consider(wasteTop, { z: "waste" });
  for (let c = 0; c < 7; c += 1) {
    const col = board.cols[c] ?? [];
    const top = col[col.length - 1];
    if (top?.up) consider(top, { z: "col", c, i: col.length - 1 });
  }
  return best ? (best as { r: number; action: MoveAction }).action : null;
}

/* ------------------------------ bot heuristic ---------------------------- */

export function botChoose(board: Board): Action | null {
  const foundation = foundationPick(board);
  if (foundation) return foundation;

  const wasteTop = board.waste[board.waste.length - 1];
  const kingWaiting =
    (wasteTop ? wasteTop.r === 13 : false) ||
    board.cols.some((col) => col.length > 1 && col[0]?.up && col[0].r === 13);

  for (let c = 0; c < 7; c += 1) {
    const col = board.cols[c] ?? [];
    if (col.length === 0) continue;
    const rs = runStart(col);
    for (let i = rs; i < col.length; i += 1) {
      const head = col[i];
      if (!head) continue;
      const flips = i > 0 && !col[i - 1]?.up;
      const empties = i === 0;
      if (!flips && !(empties && kingWaiting)) continue;
      if (empties && head.r === 13) continue;
      for (let d = 0; d < 7; d += 1) {
        if (d === c) continue;
        const dest = board.cols[d] ?? [];
        const onto = dest.length > 0 ? dest[dest.length - 1] : null;
        if (empties && !onto) continue;
        if (canTableau(head, onto)) {
          return { type: "move", from: { z: "col", c, i }, to: { z: "col", c: d } };
        }
      }
    }
  }

  if (wasteTop) {
    for (let d = 0; d < 7; d += 1) {
      const dest = board.cols[d] ?? [];
      const onto = dest.length > 0 ? dest[dest.length - 1] : null;
      if (dest.length > 0 && canTableau(wasteTop, onto)) {
        return { type: "move", from: { z: "waste" }, to: { z: "col", c: d } };
      }
    }
    for (let d = 0; d < 7; d += 1) {
      if ((board.cols[d] ?? []).length === 0 && canTableau(wasteTop, null)) {
        return { type: "move", from: { z: "waste" }, to: { z: "col", c: d } };
      }
    }
  }

  if (board.stock.length > 0) return { type: "draw" };
  if (canRecycle(board)) return { type: "recycle" };

  if (wasteTop) {
    for (let c = 0; c < 7; c += 1) {
      const col = board.cols[c] ?? [];
      const top = col[col.length - 1];
      const under = col[col.length - 2];
      if (col.length < 2 || !top?.up || !under) continue;
      if (!under.up || !canTableau(wasteTop, under)) continue;
      for (let d = 0; d < 7; d += 1) {
        if (d === c) continue;
        const dest = board.cols[d] ?? [];
        const onto = dest.length > 0 ? dest[dest.length - 1] : null;
        if (onto && canTableau(top, onto)) {
          return { type: "move", from: { z: "col", c, i: col.length - 1 }, to: { z: "col", c: d } };
        }
      }
    }
  }
  return null;
}

/** Suggested move for the hint button: foundation first, then useful tableau moves. */
export function findHint(board: Board): MoveAction | { type: "draw" } | null {
  const foundation = foundationPick(board);
  if (foundation) return foundation;

  for (let c = 0; c < 7; c += 1) {
    const col = board.cols[c] ?? [];
    if (col.length === 0) continue;
    const rs = runStart(col);
    for (let i = rs; i < col.length; i += 1) {
      const head = col[i];
      if (!head) continue;
      const flips = i > 0 && !col[i - 1]?.up;
      if (!flips && i !== rs) continue;
      for (let d = 0; d < 7; d += 1) {
        if (d === c) continue;
        const dest = board.cols[d] ?? [];
        const onto = dest.length > 0 ? dest[dest.length - 1] : null;
        if (canTableau(head, onto)) {
          return { type: "move", from: { z: "col", c, i }, to: { z: "col", c: d } };
        }
      }
    }
  }

  const wasteTop = board.waste[board.waste.length - 1];
  if (wasteTop) {
    for (let d = 0; d < 7; d += 1) {
      const dest = board.cols[d] ?? [];
      const onto = dest.length > 0 ? dest[dest.length - 1] : null;
      if (canTableau(wasteTop, onto)) {
        return { type: "move", from: { z: "waste" }, to: { z: "col", c: d } };
      }
    }
  }

  if (board.stock.length > 0 || canRecycle(board)) return { type: "draw" };
  return null;
}

/* ------------------------------- seeded RNG ------------------------------ */

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------- solvable deal generator (reverse construction) ------ */

function solveBurials(ups0: readonly number[], t: readonly number[]): Array<[number, number, number]> | null {
  const seen = new Set<string>();
  let nodes = 0;

  function dfs(ups: number[], ds: number[]): Array<[number, number, number]> | null {
    nodes += 1;
    if (nodes > 20000) return null;
    let done = true;
    for (let j = 0; j < 7; j += 1) {
      if (ds[j] !== t[j]) {
        done = false;
        break;
      }
    }
    if (done) {
      for (let j = 0; j < 7; j += 1) if (ups[j] !== 1) return null;
      return [];
    }
    const key = `${ups.join(",")}|${ds.join(",")}`;
    if (seen.has(key)) return null;
    seen.add(key);

    const moves: Array<[number, number, number, number]> = [];
    for (let y = 0; y < 7; y += 1) {
      if ((ups[y] ?? 0) < 2) continue;
      for (let x = 0; x < 7; x += 1) {
        if (x === y || ups[x] !== 1 || (ds[x] ?? 0) >= (t[x] ?? 0)) continue;
        for (let L = (ups[y] ?? 0) - 1; L >= 1; L -= 1) {
          moves.push([((t[x] ?? 0) - (ds[x] ?? 0)) * 10 + L, y, L, x]);
        }
      }
    }
    moves.sort((a, b) => b[0] - a[0]);
    for (const move of moves) {
      const y = move[1];
      const L = move[2];
      const x = move[3];
      const nu = ups.slice();
      const nd = ds.slice();
      nu[y] = (nu[y] ?? 0) - L;
      nu[x] = L;
      nd[x] = (nd[x] ?? 0) + 1;
      const rest = dfs(nu, nd);
      if (rest) {
        rest.unshift([y, L, x]);
        return rest;
      }
    }
    return null;
  }

  return dfs(ups0.slice(), [0, 0, 0, 0, 0, 0, 0]);
}

type BuildOp =
  | ["S", number]
  | ["A", number, number]
  | ["B" | "C", number, number, number];

export function makeSolvableDeal(seed: number): Deal {
  const rng = mulberry32(seed);
  const pick = <T>(arr: readonly T[]): T => arr[(rng() * arr.length) | 0] as T;
  const RESERVED = 6;

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const cols: Card[][] = [[], [], [], [], [], [], []];
    const found = [13, 13, 13, 13];
    const stock: Card[] = [];
    const log: BuildOp[] = [];
    let steps = 0;
    let lat = 0;
    let last: BuildOp | null = null;
    let ok = false;

    while (steps < 600) {
      steps += 1;
      const F = (found[0] ?? 0) + (found[1] ?? 0) + (found[2] ?? 0) + (found[3] ?? 0);
      let T = 0;
      for (const col of cols) T += col.length;
      const S = stock.length;
      if (F === 0 && S === 24) {
        ok = true;
        break;
      }

      let chosen: BuildOp | null = null;
      const empties: number[] = [];
      for (let x = 0; x < 7; x += 1) if ((cols[x] ?? []).length === 0) empties.push(x);

      if (empties.length > 0 && F > 0) {
        const suits: number[] = [];
        for (let s = 0; s < 4; s += 1) if ((found[s] ?? 0) > 0) suits.push(s);
        chosen = ["A", pick(suits), empties[0] as number];
      } else {
        const aopts: BuildOp[] = [];
        const sopts: BuildOp[] = [];
        if (T < 28) {
          for (let s = 0; s < 4; s += 1) {
            if (!found[s]) continue;
            const card: Card = { s: s as Suit, r: found[s] as number, up: true };
            for (let x = 0; x < 7; x += 1) {
              const col = cols[x] ?? [];
              if (x === RESERVED || col.length === 0 || col.length >= 10) continue;
              if (!canTableau(card, col[col.length - 1])) continue;
              aopts.push(["A", s, x]);
            }
          }
        }
        if (S < 24) {
          for (let s = 0; s < 4; s += 1) if ((found[s] ?? 0) > 0) sopts.push(["S", s]);
        }
        if (aopts.length > 0 && sopts.length > 0 && rng() < 0.12) chosen = pick(sopts);
        else if (aopts.length > 0) chosen = pick(aopts);
        else if (sopts.length > 0) chosen = pick(sopts);
        else {
          if (lat >= 14) break;
          const bopts: BuildOp[] = [];
          for (let y = 0; y < 7; y += 1) {
            if (y === RESERVED) continue;
            const col = cols[y] ?? [];
            const rs = runStart(col);
            if (rs >= col.length) continue;
            for (let L = 1; L < col.length - rs; L += 1) {
              const head = col[col.length - L];
              if (!head) continue;
              for (let x = 0; x < 7; x += 1) {
                if (x === y || x === RESERVED) continue;
                const dx = cols[x] ?? [];
                if (dx.length === 0 || dx.length + L > 12) continue;
                if (!canTableau(head, dx[dx.length - 1])) continue;
                bopts.push(["B", y, L, x]);
              }
            }
          }
          if (bopts.length === 0) break;
          let filtered = bopts;
          if (last && last[0] === "B") {
            const prev = last as ["B", number, number, number];
            filtered = bopts.filter(
              (op) =>
                !(
                  op[1] === prev[3] &&
                  op[3] === prev[1] &&
                  op[2] === prev[2]
                ),
            );
            if (filtered.length === 0) filtered = bopts;
          }
          chosen = pick(filtered);
          lat += 1;
        }
      }

      if (!chosen) break;
      if (chosen[0] !== "B") lat = 0;
      last = chosen;
      if (chosen[0] === "S") {
        const s = chosen[1];
        stock.push({ s: s as Suit, r: found[s] as number, up: false });
        found[s] = (found[s] ?? 0) - 1;
      } else if (chosen[0] === "A") {
        const s = chosen[1];
        const x = chosen[2];
        (cols[x] as Card[]).push({ s: s as Suit, r: found[s] as number, up: true });
        found[s] = (found[s] ?? 0) - 1;
      } else {
        const y = chosen[1];
        const L = chosen[2];
        const x = chosen[3];
        const source = cols[y] as Card[];
        const run = source.splice(source.length - L);
        for (const card of run) (cols[x] as Card[]).push(card);
      }
      log.push(chosen);
    }

    if (!ok || cols.some((col) => col.length === 0)) continue;
    const ups0 = cols.map((col) => col.length);
    if (ups0[RESERVED] !== 1) continue;

    const t = [0, 1, 2, 3, 4, 5, 6];
    for (let i = 6; i > 0; i -= 1) {
      const j = (rng() * (i + 1)) | 0;
      const tmp = t[i] as number;
      t[i] = t[j] as number;
      t[j] = tmp;
    }
    if (t[RESERVED] === 0) {
      let k = 0;
      while (k === RESERVED || t[k] === 0) k += 1;
      const tmp = t[RESERVED] as number;
      t[RESERVED] = t[k] as number;
      t[k] = tmp;
    }

    const burial = solveBurials(ups0, t);
    if (!burial) continue;
    for (const move of burial) {
      const y = move[0];
      const L = move[1];
      const x = move[2];
      const source = cols[y] as Card[];
      const run = source.splice(source.length - L);
      const dest = cols[x] as Card[];
      const destTop = dest[dest.length - 1];
      if (destTop) destTop.up = false;
      for (const card of run) dest.push(card);
      log.push(["C", y, L, x]);
    }

    const finalCols: Card[][] = new Array(7);
    for (let j = 0; j < 7; j += 1) finalCols[t[j] as number] = cols[j] as Card[];
    const remap: SolutionOp[] = log.map((op): SolutionOp => {
      if (op[0] === "A") return ["A", op[1], t[op[2]] as number];
      if (op[0] === "B" || op[0] === "C") return [op[0], t[op[1]] as number, op[2], t[op[3]] as number];
      return op;
    });
    return { cols: finalCols, stock, solution: remap, attempts: attempt + 1 };
  }

  /* Extremely unlikely fallback: a plain shuffled deal (not guaranteed winnable). */
  const deck: Card[] = [];
  for (let s = 0; s < 4; s += 1) {
    for (let r = 1; r <= 13; r += 1) deck.push({ s: s as Suit, r, up: false });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = (rng() * (i + 1)) | 0;
    const tmp = deck[i] as Card;
    deck[i] = deck[j] as Card;
    deck[j] = tmp;
  }
  const cols: Card[][] = [[], [], [], [], [], [], []];
  let k = 0;
  for (let row = 0; row < 7; row += 1) {
    for (let c = row; c < 7; c += 1) {
      (cols[c] as Card[]).push(deck[k] as Card);
      k += 1;
    }
  }
  for (const col of cols) {
    const top = col[col.length - 1];
    if (top) top.up = true;
  }
  return { cols, stock: deck.slice(k), solution: null, attempts: 200 };
}

/* --------------------------- solution replaying -------------------------- */

/** Replays a generated solution under strict forward rules. */
export function replaySolution(deal: Deal, solution: readonly SolutionOp[] | null): boolean {
  if (!solution) return false;
  const cols = deal.cols.map((col) => col.map((card) => ({ s: card.s, r: card.r, up: card.up })));
  const stock = deal.stock.map((card) => ({ s: card.s, r: card.r, up: card.up }));
  const waste: Card[] = [];
  const found: Card[][] = [[], [], [], []];
  const ok = (cond: boolean): void => {
    if (!cond) throw new Error("replay");
  };

  try {
    for (let i = solution.length - 1; i >= 0; i -= 1) {
      const op = solution[i];
      if (!op) throw new Error("replay");
      if (op[0] === "S") {
        ok(stock.length > 0);
        const card = stock.pop() as Card;
        card.up = true;
        waste.push(card);
        const s = op[1];
        const pile = found[s] as Card[];
        const top = pile.length > 0 ? pile[pile.length - 1] : null;
        const drawn = waste[waste.length - 1] as Card;
        ok(drawn.s === s && canFoundation(drawn, top));
        pile.push(waste.pop() as Card);
      } else if (op[0] === "A") {
        const s = op[1];
        const x = op[2];
        const col = cols[x] as Card[];
        const card = col[col.length - 1];
        ok(card !== undefined && card.up);
        const pile = found[s] as Card[];
        const top = pile.length > 0 ? pile[pile.length - 1] : null;
        ok(card?.s === s && canFoundation(card as Card, top));
        col.pop();
        pile.push(card as Card);
        flipTop(col);
      } else {
        const y = op[1];
        const L = op[2];
        const x = op[3];
        const col = cols[x] as Card[];
        const idx = col.length - L;
        ok(idx >= 0 && idx >= runStart(col));
        const dest = cols[y] as Card[];
        const onto = dest.length > 0 ? dest[dest.length - 1] : null;
        ok(canTableau(col[idx] as Card, onto));
        const run = col.splice(idx);
        for (const card of run) dest.push(card);
        if (op[0] === "C") {
          ok(col.length > 0 && !col[col.length - 1]?.up);
          flipTop(col);
        } else {
          ok(col.length === 0 || Boolean(col[col.length - 1]?.up));
        }
      }
    }
    ok(
      foundTotal({ found }) === 52 &&
        stock.length === 0 &&
        waste.length === 0 &&
        cols.every((col) => col.length === 0),
    );
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------- boards --------------------------------- */

export function boardFromDeal(deal: Deal): Board {
  return {
    cols: deal.cols.map((col) => col.map((card) => ({ s: card.s, r: card.r, up: card.up }))),
    stock: deal.stock.map((card) => ({ s: card.s, r: card.r, up: false })),
    waste: [],
    found: [[], [], [], []],
    passes: 0,
    moves: 0,
    stuck: false,
    wild: false,
  };
}

export function cloneBoard(board: Board): Board {
  return {
    cols: board.cols.map((col) => col.map((card) => ({ ...card }))),
    stock: board.stock.map((card) => ({ ...card })),
    waste: board.waste.map((card) => ({ ...card })),
    found: board.found.map((pile) => pile.map((card) => ({ ...card }))),
    passes: board.passes,
    moves: board.moves,
    stuck: board.stuck,
    wild: board.wild,
  };
}

/** Cards that a selected run would move: from `index` to the bottom of a column. */
export function runCards(board: Board, c: number, i: number): Card[] | null {
  const col = board.cols[c];
  if (!col || i < 0 || i >= col.length) return null;
  const head = col[i];
  if (!head?.up) return null;
  for (let j = i; j < col.length - 1; j += 1) {
    const a = col[j];
    const b = col[j + 1];
    if (!a?.up || !b?.up || b.r !== a.r - 1 || isRed(b.s) === isRed(a.s)) return null;
  }
  return col.slice(i);
}

export interface HintMove {
  from: FromZone;
  to: ToZone;
}

export function hintMove(board: Board): HintMove | { type: "draw" } | null {
  const hint = findHint(board);
  if (!hint) return null;
  if (hint.type === "draw") return hint;
  return { from: hint.from, to: hint.to };
}

/* --------------------------- two-board race ------------------------------ */

export interface MatchState {
  level: number;
  seed: number;
  boards: [Board, Board];
  turn: Seat;
  phase: "playing" | "over";
  winner: Seat | "draw" | null;
  reason: string;
  last: [string, string];
}

export function createMatch(level: number, seed: number): MatchState {
  const deal = makeSolvableDeal(seed);
  return {
    level,
    seed,
    boards: [boardFromDeal(deal), boardFromDeal(deal)],
    turn: 0,
    phase: "playing",
    winner: null,
    reason: "",
    last: ["", ""],
  };
}

export function seatName(seat: Seat): string {
  return seat === 0 ? "You" : "Bot";
}

/** Applies a draw / recycle / move to one board. Returns false when illegal. */
export function applyBoardAction(board: Board, action: Action): boolean {
  if (action.type === "draw") {
    const card = board.stock.pop();
    if (!card) return false;
    card.up = true;
    board.waste.push(card);
    board.moves += 1;
    return true;
  }

  if (action.type === "recycle") {
    if (!canRecycle(board)) return false;
    board.stock = board.waste.reverse();
    board.waste = [];
    for (const card of board.stock) card.up = false;
    board.passes += 1;
    board.moves += 1;
    return true;
  }

  if (action.type !== "move") return false;
  const from = action.from;
  const to = action.to;
  let cards: Card[];
  let srcCol = -1;
  let srcIdx = -1;

  if (from.z === "waste") {
    const card = board.waste[board.waste.length - 1];
    if (!card) return false;
    cards = [card];
  } else {
    const col = board.cols[from.c];
    if (!col || from.i < 0 || from.i >= col.length || !col[from.i]?.up) return false;
    for (let j = from.i; j < col.length - 1; j += 1) {
      const a = col[j];
      const b = col[j + 1];
      if (!a?.up || !b?.up || b.r !== a.r - 1 || isRed(b.s) === isRed(a.s)) return false;
    }
    cards = col.slice(from.i);
    srcCol = from.c;
    srcIdx = from.i;
  }

  const head = cards[0] as Card;
  if (to.z === "col") {
    if (srcCol === to.c) return false;
    const dest = board.cols[to.c] ?? [];
    const onto = dest.length > 0 ? dest[dest.length - 1] : null;
    if (!board.wild && !canTableau(head, onto)) return false;
  } else {
    if (cards.length !== 1) return false;
    const pile = board.found[to.f] ?? [];
    const top = pile.length > 0 ? pile[pile.length - 1] : null;
    if (!board.wild && !canFoundation(head, top)) return false;
  }

  if (from.z === "waste") board.waste.pop();
  else {
    const col = board.cols[srcCol] as Card[];
    col.splice(srcIdx);
    flipTop(col);
  }
  if (to.z === "col") {
    for (const card of cards) (board.cols[to.c] as Card[]).push(card);
  } else {
    (board.found[to.f] as Card[]).push(head);
  }
  board.wild = false;
  board.moves += 1;
  return true;
}

/** Ends the match when a board is complete or both boards are stuck. */
export function resolveTurn(state: MatchState, seat: Seat): void {
  const board = state.boards[seat];
  const other = state.boards[seat === 0 ? 1 : 0];

  if (foundTotal(board) === 52) {
    state.phase = "over";
    state.winner = seat;
    state.reason = `${seatName(seat)} completed all four foundations.`;
    return;
  }
  if (!hasAnyMove(board) || board.moves > 900) board.stuck = true;
  if (!hasAnyMove(other) || other.moves > 900) other.stuck = true;
  if (board.stuck && other.stuck) {
    const f0 = foundTotal(state.boards[0]);
    const f1 = foundTotal(state.boards[1]);
    state.phase = "over";
    state.winner = f0 > f1 ? 0 : f1 > f0 ? 1 : "draw";
    state.reason = "Both players ran out of moves.";
    return;
  }
  state.turn = other.stuck ? seat : ((1 - seat) as Seat);
}

/** Turn-checked wrapper used by the session for player and bot actions. */
export function applyAction(state: MatchState, seat: Seat, action: Action): boolean {
  if (state.phase !== "playing" || state.turn !== seat) return false;
  const board = state.boards[seat];
  if (board.stuck) return false;
  if (!applyBoardAction(board, action)) return false;
  resolveTurn(state, seat);
  return true;
}
