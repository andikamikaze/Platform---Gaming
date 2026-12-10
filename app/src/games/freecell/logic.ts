/*
 * FreeCell rules - pure TypeScript, no Phaser, no DOM.
 * Ported from the legacy Gaming/freecell.js implementation.
 */

/** Suit index matches the legacy game: 0 spade, 1 heart, 2 diamond, 3 club. */
export type Suit = 0 | 1 | 2 | 3;

export interface Card {
  readonly suit: Suit;
  readonly rank: number;
}

export const COLUMN_COUNT = 8;
export const FREE_CELL_COUNT = 4;
export const FOUNDATION_COUNT = 4;

export const SUIT_SYMBOLS: readonly string[] = ["\u2660", "\u2665", "\u2666", "\u2663"];

export function isRed(suit: Suit): boolean {
  return suit === 1 || suit === 2;
}

export function rankLabel(rank: number): string {
  if (rank === 1) return "A";
  if (rank === 11) return "J";
  if (rank === 12) return "Q";
  if (rank === 13) return "K";
  return String(rank);
}

/* ------------------------------------------------------------------ */
/*  Dealing - Microsoft FreeCell LCG, identical to the legacy game.     */
/* ------------------------------------------------------------------ */

export function dealFromNumber(dealNumber: number): Card[][] {
  let seed = Math.floor(dealNumber) >>> 0;
  const cards = Array.from({ length: 52 }, (_, index) => index);
  const cols: Card[][] = Array.from({ length: COLUMN_COUNT }, () => []);
  for (let i = 0; i < 52; i += 1) {
    seed = (seed * 214013 + 2531011) % 2147483648;
    const j = (seed >>> 16) % (52 - i);
    const c = cards[j] ?? 0;
    cards[j] = cards[51 - i] ?? 0;
    const col = cols[i % COLUMN_COUNT];
    if (col) col.push({ suit: (3 - (c % 4)) as Suit, rank: (c >> 2) + 1 });
  }
  return cols;
}

/* ------------------------------------------------------------------ */
/*  Player state                                                       */
/* ------------------------------------------------------------------ */

export interface FreeCellPlayer {
  cols: Card[][];
  free: (Card | null)[];
  found: (Card | null)[];
  moves: number;
  cheated: boolean;
  stuck: boolean;
}

export function freshPlayer(dealNumber: number): FreeCellPlayer {
  return {
    cols: dealFromNumber(dealNumber),
    free: Array.from({ length: FREE_CELL_COUNT }, () => null),
    found: Array.from({ length: FOUNDATION_COUNT }, () => null),
    moves: 0,
    cheated: false,
    stuck: false,
  };
}

/* ------------------------------------------------------------------ */
/*  Rule helpers                                                       */
/* ------------------------------------------------------------------ */

export function canTableau(moving: Card, onto: Card | null): boolean {
  if (!onto) return true;
  return moving.rank === onto.rank - 1 && isRed(moving.suit) !== isRed(onto.suit);
}

export function canFoundation(card: Card, top: Card | null): boolean {
  if (!top) return card.rank === 1;
  return card.suit === top.suit && card.rank === top.rank + 1;
}

export function maxMovable(freeCells: number, emptyCols: number): number {
  return (1 + freeCells) * Math.pow(2, emptyCols);
}

export function foundTotal(player: FreeCellPlayer): number {
  let total = 0;
  for (const card of player.found) total += card ? card.rank : 0;
  return total;
}

export function fitFound(player: FreeCellPlayer, card: Card): number {
  for (let i = 0; i < FOUNDATION_COUNT; i += 1) {
    if (canFoundation(card, player.found[i] ?? null)) return i;
  }
  return -1;
}

export function suitSlot(player: FreeCellPlayer, suit: Suit): number {
  for (let i = 0; i < FOUNDATION_COUNT; i += 1) {
    const top = player.found[i];
    if (top && top.suit === suit) return i;
  }
  return -1;
}

export function firstEmptyFoundation(player: FreeCellPlayer): number {
  for (let i = 0; i < FOUNDATION_COUNT; i += 1) if (!player.found[i]) return i;
  return -1;
}

export function freeCount(player: FreeCellPlayer): number {
  let count = 0;
  for (const card of player.free) if (!card) count += 1;
  return count;
}

export function emptyColCount(player: FreeCellPlayer): number {
  let count = 0;
  for (const col of player.cols) if (col.length === 0) count += 1;
  return count;
}

export function moveLimit(player: FreeCellPlayer, destCol: number): number {
  let empty = emptyColCount(player);
  const dest = player.cols[destCol];
  if (destCol >= 0 && dest && dest.length === 0) empty -= 1;
  return maxMovable(freeCount(player), Math.max(0, empty));
}

export function isWon(player: FreeCellPlayer): boolean {
  return foundTotal(player) === 52;
}

/** True when no legal, productive move remains. */
export function isStuck(player: FreeCellPlayer): boolean {
  const cols = player.cols;
  const free = player.free;
  const has = (col: Card[] | undefined): col is Card[] => !!col && col.length > 0;
  const anyCol = cols.some(has);
  const anyFree = free.some((card) => !!card);
  if (!anyCol && !anyFree) return false;
  const freeCells = freeCount(player);
  const emptyCols = emptyColCount(player);
  if (anyCol && freeCells > 0) return false;
  if (emptyCols > 0) return false;
  for (const col of cols) {
    if (has(col) && fitFound(player, col[col.length - 1] as Card) >= 0) return false;
  }
  for (const card of free) if (card && fitFound(player, card) >= 0) return false;
  for (const card of free) {
    if (!card) continue;
    for (const col of cols) {
      if (has(col) && canTableau(card, col[col.length - 1] as Card)) return false;
    }
  }
  const limit = maxMovable(freeCells, emptyCols);
  for (let i = 0; i < cols.length; i += 1) {
    const col = cols[i];
    if (!has(col)) continue;
    let start = col.length - 1;
    while (start > 0) {
      const below = col[start - 1] as Card;
      const card = col[start] as Card;
      if (card.rank !== below.rank - 1 || isRed(card.suit) === isRed(below.suit)) break;
      start -= 1;
    }
    for (let s = start; s < col.length; s += 1) {
      if (col.length - s > limit) continue;
      const head = col[s] as Card;
      for (let d = 0; d < cols.length; d += 1) {
        if (d === i) continue;
        const dest = cols[d];
        if (!dest) continue;
        if (dest.length === 0 || canTableau(head, dest[dest.length - 1] as Card)) return false;
      }
    }
  }
  return true;
}

/* ------------------------------------------------------------------ */
/*  Moves                                                              */
/* ------------------------------------------------------------------ */

export type MoveSource =
  | { zone: "col"; col: number; idx: number }
  | { zone: "cell"; cell: number };

export type MoveTarget =
  | { zone: "col"; col: number }
  | { zone: "cell"; cell: number }
  | { zone: "found"; fi: number };

export interface FreeCellMove {
  from: MoveSource;
  to: MoveTarget;
  wild?: boolean;
}

export function cardsAt(player: FreeCellPlayer, from: MoveSource, wild: boolean): Card[] | null {
  if (from.zone === "col") {
    const col = player.cols[from.col];
    if (!col || from.idx < 0 || from.idx >= col.length) return null;
    if (!wild) {
      for (let j = from.idx; j < col.length - 1; j += 1) {
        const a = col[j] as Card;
        const b = col[j + 1] as Card;
        if (b.rank !== a.rank - 1 || isRed(b.suit) === isRed(a.suit)) return null;
      }
    }
    return col.slice(from.idx);
  }
  const card = player.free[from.cell];
  return card ? [card] : null;
}

export function destOk(
  player: FreeCellPlayer,
  from: MoveSource,
  cards: readonly Card[],
  to: MoveTarget,
  wild: boolean,
): boolean {
  if (!cards.length) return false;
  const head = cards[0] as Card;
  if (to.zone === "col") {
    if (from.zone === "col" && from.col === to.col) return false;
    const dest = player.cols[to.col];
    if (!dest) return false;
    if (!wild && cards.length > moveLimit(player, to.col)) return false;
    return wild || canTableau(head, dest.length ? (dest[dest.length - 1] as Card) : null);
  }
  if (to.zone === "cell") return cards.length === 1 && !player.free[to.cell];
  if (cards.length !== 1) return false;
  if (to.fi >= 0) return canFoundation(head, player.found[to.fi] ?? null);
  return fitFound(player, head) >= 0;
}

function removeFrom(player: FreeCellPlayer, from: MoveSource, count: number): void {
  if (from.zone === "col") player.cols[from.col]?.splice(from.idx, count);
  else player.free[from.cell] = null;
}

function placeTo(player: FreeCellPlayer, to: MoveTarget, cards: readonly Card[]): void {
  const head = cards[0] as Card;
  if (to.zone === "col") {
    const col = player.cols[to.col];
    if (col) for (const card of cards) col.push(card);
  } else if (to.zone === "cell") {
    player.free[to.cell] = head;
  } else {
    let slot = to.fi;
    if (slot < 0) slot = fitFound(player, head);
    if (slot >= 0) player.found[slot] = head;
  }
}

/** Applies a legal move. Returns false (and mutates nothing) when illegal. */
export function applyMove(player: FreeCellPlayer, move: FreeCellMove): boolean {
  const cards = cardsAt(player, move.from, !!move.wild);
  if (!cards || !destOk(player, move.from, cards, move.to, !!move.wild)) return false;
  removeFrom(player, move.from, cards.length);
  placeTo(player, move.to, cards);
  player.moves += 1;
  if (move.wild) player.cheated = true;
  return true;
}

/** Sends every top card that can go home to the foundations. Returns cards moved. */
export function autoHome(player: FreeCellPlayer): number {
  let moved = 0;
  for (;;) {
    let any = false;
    for (let c = 0; c < player.cols.length; c += 1) {
      const col = player.cols[c];
      if (!col || !col.length) continue;
      const card = col[col.length - 1] as Card;
      const slot = fitFound(player, card);
      if (slot >= 0) {
        col.pop();
        player.found[slot] = card;
        moved += 1;
        any = true;
      }
    }
    for (let i = 0; i < player.free.length; i += 1) {
      const card = player.free[i];
      if (!card) continue;
      const slot = fitFound(player, card);
      if (slot >= 0) {
        player.free[i] = null;
        player.found[slot] = card;
        moved += 1;
        any = true;
      }
    }
    if (!any) break;
  }
  if (moved) player.moves += moved;
  return moved;
}

/** Cheat: pull the next needed card of every suit out of the tableau. */
export function pullNext(player: FreeCellPlayer): number {
  let moved = 0;
  for (let suit = 0 as Suit; suit < 4; suit = (suit + 1) as Suit) {
    const slot = suitSlot(player, suit);
    const need = slot >= 0 ? ((player.found[slot] as Card).rank) + 1 : 1;
    if (need > 13) continue;
    let got = false;
    for (let c = 0; c < player.cols.length && !got; c += 1) {
      const col = player.cols[c];
      if (!col) continue;
      for (let i = 0; i < col.length; i += 1) {
        const card = col[i] as Card;
        if (card.suit === suit && card.rank === need) {
          col.splice(i, 1);
          got = true;
          break;
        }
      }
    }
    if (!got) {
      for (let i = 0; i < player.free.length; i += 1) {
        const card = player.free[i];
        if (card && card.suit === suit && card.rank === need) {
          player.free[i] = null;
          got = true;
          break;
        }
      }
    }
    if (!got) continue;
    const target = slot >= 0 ? slot : firstEmptyFoundation(player);
    if (target < 0) continue;
    player.found[target] = { suit, rank: need };
    moved += 1;
  }
  if (moved) {
    player.moves += moved;
    player.cheated = true;
  }
  return moved;
}

/** Cheat: complete every foundation instantly. */
export function instantWin(player: FreeCellPlayer): void {
  for (let suit = 0 as Suit; suit < 4; suit = (suit + 1) as Suit) {
    const slot = suitSlot(player, suit);
    const target = slot >= 0 ? slot : firstEmptyFoundation(player);
    if (target >= 0) player.found[target] = { suit, rank: 13 };
  }
  player.moves += 1;
  player.cheated = true;
}

/* ------------------------------------------------------------------ */
/*  Hint - ported from the legacy heuristic.                           */
/* ------------------------------------------------------------------ */

export interface HintMove {
  from: MoveSource;
  to: MoveTarget;
}

export function findHint(player: FreeCellPlayer): HintMove | null {
  const moves: { from: MoveSource; to: MoveTarget; rank: number }[] = [];
  const add = (from: MoveSource, to: MoveTarget, rank: number): void => {
    moves.push({ from, to, rank });
  };

  for (let c = 0; c < player.cols.length; c += 1) {
    const col = player.cols[c];
    if (!col || !col.length) continue;
    const card = col[col.length - 1] as Card;
    const slot = fitFound(player, card);
    if (slot >= 0) add({ zone: "col", col: c, idx: col.length - 1 }, { zone: "found", fi: slot }, 100 + card.rank);
  }
  for (let i = 0; i < player.free.length; i += 1) {
    const card = player.free[i];
    if (!card) continue;
    const slot = fitFound(player, card);
    if (slot >= 0) add({ zone: "cell", cell: i }, { zone: "found", fi: slot }, 100 + card.rank);
  }
  for (let c = 0; c < player.cols.length; c += 1) {
    const col = player.cols[c];
    if (!col || !col.length) continue;
    let start = col.length - 1;
    while (start > 0) {
      const a = col[start - 1] as Card;
      const b = col[start] as Card;
      if (b.rank !== a.rank - 1 || isRed(b.suit) === isRed(a.suit)) break;
      start -= 1;
    }
    for (let idx = start; idx < col.length; idx += 1) {
      const runLen = col.length - idx;
      const head = col[idx] as Card;
      for (let d = 0; d < player.cols.length; d += 1) {
        if (d === c) continue;
        const dest = player.cols[d];
        if (!dest || !dest.length) continue;
        if (canTableau(head, dest[dest.length - 1] as Card) && runLen <= moveLimit(player, d)) {
          add({ zone: "col", col: c, idx }, { zone: "col", col: d }, 40 + head.rank + runLen * 2);
        }
      }
    }
  }
  for (let i = 0; i < player.free.length; i += 1) {
    const card = player.free[i];
    if (!card) continue;
    for (let d = 0; d < player.cols.length; d += 1) {
      const dest = player.cols[d];
      if (!dest) continue;
      if (!dest.length || canTableau(card, dest[dest.length - 1] as Card)) {
        add({ zone: "cell", cell: i }, { zone: "col", col: d }, 20 + card.rank);
      }
    }
  }
  for (let i = 0; i < player.free.length; i += 1) {
    if (player.free[i]) continue;
    for (let c = 0; c < player.cols.length; c += 1) {
      const col = player.cols[c];
      if (!col || !col.length) continue;
      const card = col[col.length - 1] as Card;
      add({ zone: "col", col: c, idx: col.length - 1 }, { zone: "cell", cell: i }, 10 + card.rank);
    }
  }
  if (!moves.length) return null;
  moves.sort((a, b) => b.rank - a.rank);
  const best = moves[0];
  return best ? { from: best.from, to: best.to } : null;
}
