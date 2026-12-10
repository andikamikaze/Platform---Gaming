/*
 * Blackjack rules, dealer AI, basic-strategy hint and the table engine,
 * ported from Gaming/blackjack.js. No Phaser, DOM or timers of its own: the
 * scene injects `later`/`clearTimers` so the engine also runs headlessly in
 * tests and the campaign validator.
 *
 * Legacy rules kept: 4-deck shoe reshuffled under 60 cards, dealer stands on
 * all 17s, blackjack pays 3:2 (rounded down), no splits/insurance, a coin flip
 * decides who acts first each hand, and the campaign levels are bankroll
 * targets with a round limit.
 */

export type RandomFn = () => number;
export type Suit = 0 | 1 | 2 | 3;

export interface Card {
  r: number;
  s: Suit;
}

/** Plain, serialisable campaign payload (levels 1-100 + generator 101+). */
export interface BlackjackLevelData {
  startBank: number;
  target: number;
  maxRounds: number;
  seed: number;
}

/** A loaded level: campaign payload plus its 1-based number. */
export interface BlackjackLevel extends BlackjackLevelData {
  num: number;
  endless: boolean;
}

export const START_BANK = 200;
export const MIN_BET = 10;
export const SHOE_DECKS = 4;
export const RESHUFFLE_AT = 60;
export const CHIPS = [10, 25, 50, 100] as const;

export const RANK_TEXT: Readonly<Record<number, string>> = {
  11: "J",
  12: "Q",
  13: "K",
  14: "A",
};
export const SUIT_CHARS = ["\u2660", "\u2665", "\u2666", "\u2663"] as const;

export function rankText(rank: number): string {
  return RANK_TEXT[rank] ?? String(rank);
}

export function cardText(card: Card): string {
  return `${rankText(card.r)}${SUIT_CHARS[card.s] ?? "?"}`;
}

export function cardKey(card: Card): string {
  return `${card.r}.${card.s}`;
}

/* ----------------------------- seeded random ----------------------------- */

/** mulberry32: the same seeded RNG the legacy campaign used. */
export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), 1 | value);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], random: RandomFn): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = copy[index];
    const b = copy[swap];
    if (a === undefined || b === undefined) continue;
    copy[index] = b;
    copy[swap] = a;
  }
  return copy;
}

export function makeDeck(): Card[] {
  const deck: Card[] = [];
  for (let s = 0; s < 4; s += 1) {
    for (let r = 2; r <= 14; r += 1) deck.push({ r, s: s as Suit });
  }
  return deck;
}

/** One 4-deck shoe, shuffled with the given random source. */
export function newShoe(random: RandomFn = Math.random): Card[] {
  const shoe: Card[] = [];
  for (let deck = 0; deck < SHOE_DECKS; deck += 1) {
    for (const card of makeDeck()) shoe.push(card);
  }
  return shuffle(shoe, random);
}

/** The exact shoe a campaign level starts from (seed ^ 0xA5C3, legacy). */
export function shoeFor(seed: number): Card[] {
  return newShoe(mulberry32((seed | 0) ^ 0xa5c3));
}

/* --------------------------------- rules --------------------------------- */

export interface HandValue {
  total: number;
  soft: boolean;
}

/** Best total: aces count 11 while that does not bust, else 1. */
export function handValue(cards: readonly Card[]): HandValue {
  let total = 0;
  let aces = 0;
  for (const card of cards) {
    if (card.r === 14) {
      total += 1;
      aces += 1;
    } else if (card.r >= 11) total += 10;
    else total += card.r;
  }
  if (aces > 0 && total + 10 <= 21) return { total: total + 10, soft: true };
  return { total, soft: false };
}

export function isBlackjack(cards: readonly Card[]): boolean {
  return cards.length === 2 && handValue(cards).total === 21;
}

/** Dealer up-card as a blackjack value (face cards 10, ace 11). */
export function upValue(card: Card | undefined): number {
  if (!card) return 10;
  if (card.r === 14) return 11;
  return Math.min(10, card.r);
}

/* ---------------------------------- hint --------------------------------- */

export type BlackjackAction = "hit" | "stand" | "double";

/** Compact multi-deck basic strategy for the hint (no split/insurance). */
export function basicStrategy(cards: readonly Card[], dealerUp: number, canDouble: boolean): BlackjackAction {
  const value = handValue(cards);
  const total = value.total;
  if (value.soft) {
    if (total >= 19) return "stand";
    if (total === 18) {
      if (canDouble && dealerUp >= 3 && dealerUp <= 6) return "double";
      return dealerUp <= 8 ? "stand" : "hit";
    }
    if (total === 17) return canDouble && dealerUp >= 3 && dealerUp <= 6 ? "double" : "hit";
    if (total >= 15) return canDouble && dealerUp >= 4 && dealerUp <= 6 ? "double" : "hit";
    if (total >= 13) return canDouble && dealerUp >= 5 && dealerUp <= 6 ? "double" : "hit";
    return "hit";
  }
  if (total >= 17) return "stand";
  if (total >= 13) return dealerUp <= 6 ? "stand" : "hit";
  if (total === 12) return dealerUp >= 4 && dealerUp <= 6 ? "stand" : "hit";
  if (total === 11) return canDouble ? "double" : "hit";
  if (total === 10) return canDouble && dealerUp <= 9 ? "double" : "hit";
  if (total === 9) return canDouble && dealerUp >= 3 && dealerUp <= 6 ? "double" : "hit";
  return "hit";
}

export interface Hint {
  action: BlackjackAction;
  text: string;
}

export function hintFor(cards: readonly Card[], dealerUp: number, canDouble: boolean): Hint | null {
  if (cards.length === 0) return null;
  const action = basicStrategy(cards, dealerUp, canDouble);
  const text = action === "double" ? "Hint: double down." : action === "stand" ? "Hint: stand." : "Hint: hit.";
  return { action, text };
}

/* ------------------------------ table state ------------------------------ */

export interface PlayerResult {
  kind: "win" | "lose" | "push";
  text: string;
}

export interface BlackjackPlayer {
  name: string;
  bank: number;
  bet: number;
  stake: number;
  lastBet: number;
  cards: Card[];
  done: boolean;
  doubled: boolean;
  ready: boolean;
  out: boolean;
  result: PlayerResult | null;
  wins: number;
  losses: number;
}

export interface DealerState {
  cards: Card[];
  revealed: boolean;
}

export type BlackjackPhase = "bet" | "player" | "dealer" | "settle" | "over";

export interface BlackjackCheats {
  /** Show the dealer hole card. */
  xray: boolean;
  /** Show the next card in the shoe. */
  peek: boolean;
  /** Force the next deal into a player blackjack. */
  rig: boolean;
}

/** Fully serialisable table state. */
export interface BlackjackState {
  phase: BlackjackPhase;
  round: number;
  roundsDealt: number;
  order: "player" | "dealer";
  msg: string;
  levelNum: number;
  level: BlackjackLevel;
  target: number;
  maxRounds: number;
  startBank: number;
  levelCleared: boolean;
  levelFailed: boolean;
  shoe: Card[];
  dealer: DealerState;
  turn: number;
  player: BlackjackPlayer;
  cheats: BlackjackCheats;
  cheatsUsed: boolean;
}

export interface EngineLevelResult {
  level: number;
  cleared: boolean;
  cheated: boolean;
  bank: number;
  rounds: number;
  target: number;
  maxRounds: number;
}

export interface BlackjackDeps {
  later: (ms: number, fn: () => void) => void;
  clearTimers?: () => void;
  publish?: () => void;
  onLevelEnd?: (result: EngineLevelResult) => void;
}

function freshPlayer(name: string, startBank: number): BlackjackPlayer {
  const bank = Number.isFinite(startBank) ? Math.max(0, Math.floor(startBank)) : START_BANK;
  return {
    name,
    bank,
    bet: 0,
    stake: 0,
    lastBet: 0,
    cards: [],
    done: false,
    doubled: false,
    ready: false,
    out: false,
    result: null,
    wins: 0,
    losses: 0,
  };
}

/**
 * Solo blackjack table against the dealer. `load` a campaign level, then
 * `begin`; the injected scheduler drives the dealer and the settle delay so
 * the scene can render every intermediate state.
 */
export class BlackjackEngine {
  private S: BlackjackState | null = null;
  private random: RandomFn = Math.random;
  private readonly deps: BlackjackDeps;

  constructor(deps: BlackjackDeps) {
    this.deps = deps;
  }

  get state(): BlackjackState | null {
    return this.S;
  }

  private require(): BlackjackState {
    if (!this.S) throw new Error("Blackjack engine has no table loaded.");
    return this.S;
  }

  private publish(): void {
    this.deps.publish?.();
  }

  /* ------------------------------- lifecycle ------------------------------ */

  /** Loads a level without publishing HUD events (safe from a constructor). */
  load(level: BlackjackLevel): void {
    this.deps.clearTimers?.();
    this.random = mulberry32((level.seed | 0) ^ 0xa5c3);
    this.S = {
      phase: "bet",
      round: 0,
      roundsDealt: 0,
      order: "player",
      msg: `Level ${level.num}: reach $${level.target} in ${level.maxRounds} rounds.`,
      levelNum: level.num,
      level,
      target: level.target,
      maxRounds: level.maxRounds,
      startBank: level.startBank,
      levelCleared: false,
      levelFailed: false,
      shoe: newShoe(this.random),
      dealer: { cards: [], revealed: false },
      turn: -1,
      player: freshPlayer("You", level.startBank),
      cheats: { xray: false, peek: false, rig: false },
      cheatsUsed: false,
    };
  }

  /** Starts the loaded level: publishes the first HUD update. */
  begin(): void {
    const S = this.require();
    S.msg = `Level ${S.levelNum}: reach $${S.target} in ${S.maxRounds} rounds.`;
    this.publish();
  }

  /* --------------------------------- shoe --------------------------------- */

  private draw(): Card {
    const S = this.require();
    if (S.shoe.length === 0) S.shoe = newShoe(this.random);
    const card = S.shoe.pop();
    if (!card) throw new Error("Blackjack shoe is empty.");
    return card;
  }

  /** Legacy rig: stack the shoe so the player gets A + 10 next deal. */
  private rigBlackjack(): void {
    const S = this.require();
    let shoe = S.shoe;
    let aceIndex = shoe.findIndex((card) => card.r === 14);
    let tenIndex = shoe.findIndex((card) => card.r >= 10 && card.r <= 13);
    if (aceIndex < 0 || tenIndex < 0) {
      shoe = S.shoe = newShoe(this.random);
      aceIndex = shoe.findIndex((card) => card.r === 14);
      tenIndex = shoe.findIndex((card) => card.r >= 10 && card.r <= 13);
    }
    if (aceIndex < 0 || tenIndex < 0 || shoe.length < 6) return;
    const ace = shoe[aceIndex];
    const ten = shoe[tenIndex];
    if (!ace || !ten) return;
    const high = Math.max(aceIndex, tenIndex);
    const low = Math.min(aceIndex, tenIndex);
    shoe.splice(high, 1);
    shoe.splice(low, 1);
    const filler1 = shoe.pop();
    const filler2 = shoe.pop();
    if (!filler1 || !filler2) return;
    // pop order: A -> player, filler -> dealer, 10 -> player.
    shoe.push(filler2, ten, filler1, ace);
  }

  /* -------------------------------- betting ------------------------------- */

  placeChip(value: number): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const player = S.player;
    if (player.out || player.ready) return false;
    if (!(CHIPS as readonly number[]).includes(value)) return false;
    if (player.bet + value > player.bank) return false;
    player.bet += value;
    this.publish();
    return true;
  }

  clearBet(): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const player = S.player;
    if (!player.bet && !player.ready) return false;
    player.bet = 0;
    player.ready = false;
    this.publish();
    return true;
  }

  rebet(): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet") return false;
    const player = S.player;
    if (player.ready || !(player.lastBet > 0) || player.lastBet > player.bank) return false;
    player.bet = player.lastBet;
    this.publish();
    return true;
  }

  /** Locks the bet and deals the next round. */
  deal(): boolean {
    const S = this.S;
    if (!S || S.phase !== "bet" || S.player.ready) return false;
    if (S.player.bet < MIN_BET) return false;
    S.player.ready = true;
    this.startDeal();
    return true;
  }

  /* ------------------------------- gameplay ------------------------------- */

  private startDeal(): void {
    const S = this.require();
    if (S.roundsDealt >= S.maxRounds) {
      this.endLevel(false, "rounds");
      return;
    }
    if (S.shoe.length < RESHUFFLE_AT) S.shoe = newShoe(this.random);
    if (S.cheats.rig) {
      this.rigBlackjack();
      S.cheats.rig = false;
    }
    S.round += 1;
    S.roundsDealt += 1;
    S.order = this.random() < 0.5 ? "player" : "dealer";
    S.msg = S.order === "dealer" ? "Coin flip - dealer acts first." : "Coin flip - you act first.";
    S.dealer = { cards: [], revealed: false };
    const player = S.player;
    player.stake = player.bet;
    player.lastBet = player.bet;
    player.bank -= player.stake;
    player.cards = [];
    player.done = false;
    player.doubled = false;
    player.result = null;
    for (let index = 0; index < 2; index += 1) {
      player.cards.push(this.draw());
      S.dealer.cards.push(this.draw());
    }
    if (isBlackjack(S.dealer.cards)) {
      S.dealer.revealed = true;
      this.settleAll();
      return;
    }
    if (isBlackjack(player.cards)) player.done = true;
    if (player.done) {
      S.dealer.revealed = true;
      this.settleAll();
      return;
    }
    if (S.order === "dealer") this.beginDealer();
    else this.nextTurn();
  }

  private nextTurn(): void {
    const S = this.require();
    const player = S.player;
    if (!player.out && player.cards.length > 0 && !player.done) {
      S.phase = "player";
      S.turn = 0;
      this.publish();
      return;
    }
    S.turn = -1;
    if (!S.dealer.revealed) this.beginDealer();
    else this.settleAll();
  }

  private beginDealer(): void {
    const S = this.require();
    S.phase = "dealer";
    S.dealer.revealed = true;
    this.publish();
    this.deps.later(700, () => this.dealerStep());
  }

  private dealerStep(): void {
    const S = this.S;
    if (!S) return;
    const value = handValue(S.dealer.cards).total;
    const need =
      S.order === "dealer" ||
      (S.player.cards.length > 0 && handValue(S.player.cards).total <= 21 && !isBlackjack(S.player.cards));
    if (need && value < 17) {
      S.dealer.cards.push(this.draw());
      this.publish();
      this.deps.later(620, () => this.dealerStep());
      return;
    }
    if (S.order === "dealer" && value <= 21 && !S.player.done) {
      this.nextTurn();
      return;
    }
    this.settleAll();
  }

  hit(): boolean {
    const S = this.S;
    if (!S || S.phase !== "player" || S.turn !== 0 || S.player.done) return false;
    const player = S.player;
    player.cards.push(this.draw());
    if (handValue(player.cards).total >= 21) {
      player.done = true;
      this.publish();
      this.deps.later(600, () => this.nextTurn());
    } else {
      this.publish();
    }
    return true;
  }

  stand(): boolean {
    const S = this.S;
    if (!S || S.phase !== "player" || S.turn !== 0 || S.player.done) return false;
    S.player.done = true;
    this.nextTurn();
    return true;
  }

  double(): boolean {
    const S = this.S;
    if (!S || S.phase !== "player" || S.turn !== 0 || S.player.done) return false;
    const player = S.player;
    if (player.cards.length !== 2 || player.bank < player.stake) return false;
    player.bank -= player.stake;
    player.stake *= 2;
    player.doubled = true;
    player.cards.push(this.draw());
    player.done = true;
    this.publish();
    this.deps.later(650, () => this.nextTurn());
    return true;
  }

  private settleAll(): void {
    const S = this.require();
    this.deps.clearTimers?.();
    S.phase = "settle";
    S.turn = -1;
    S.dealer.revealed = true;
    const player = S.player;
    if (!player.out && player.cards.length > 0) {
      const dealerValue = handValue(S.dealer.cards).total;
      const dealerBlackjack = isBlackjack(S.dealer.cards);
      const playerValue = handValue(player.cards).total;
      const playerBlackjack = isBlackjack(player.cards);
      let kind: PlayerResult["kind"];
      let text: string;
      if (playerValue > 21) {
        player.losses += 1;
        kind = "lose";
        text = `Bust -\$${player.stake}`;
      } else if (playerBlackjack && !dealerBlackjack) {
        const win = Math.floor(player.stake * 1.5);
        player.bank += player.stake + win;
        player.wins += 1;
        kind = "win";
        text = `Blackjack +\$${win}`;
      } else if (dealerBlackjack && !playerBlackjack) {
        player.losses += 1;
        kind = "lose";
        text = `Dealer blackjack -\$${player.stake}`;
      } else if (dealerValue > 21) {
        player.bank += player.stake * 2;
        player.wins += 1;
        kind = "win";
        text = `Dealer bust +\$${player.stake}`;
      } else if (playerValue > dealerValue) {
        player.bank += player.stake * 2;
        player.wins += 1;
        kind = "win";
        text = `Win +\$${player.stake}${player.doubled ? " (2x)" : ""}`;
      } else if (playerValue < dealerValue) {
        player.losses += 1;
        kind = "lose";
        text = `Dealer ${dealerValue} -\$${player.stake}`;
      } else {
        player.bank += player.stake;
        kind = "push";
        text = "Push";
      }
      player.result = { kind, text };
    }
    this.publish();
    this.deps.later(2600, () => this.backToBet());
  }

  private backToBet(): void {
    const S = this.S;
    if (!S) return;
    const player = S.player;
    player.bet = 0;
    player.stake = 0;
    player.cards = [];
    player.done = false;
    player.doubled = false;
    player.ready = false;
    player.result = null;
    player.out = player.bank < MIN_BET;
    S.dealer = { cards: [], revealed: false };
    S.turn = -1;
    if (player.bank >= S.target) {
      this.endLevel(true, "target");
      return;
    }
    if (player.out) {
      this.endLevel(false, "bank");
      return;
    }
    if (S.roundsDealt >= S.maxRounds) {
      this.endLevel(false, "rounds");
      return;
    }
    S.msg = "";
    S.phase = "bet";
    this.publish();
  }

  private endLevel(won: boolean, reason: "target" | "bank" | "rounds"): void {
    const S = this.require();
    this.deps.clearTimers?.();
    S.turn = -1;
    S.dealer.revealed = true;
    S.levelCleared = won;
    S.levelFailed = !won;
    S.phase = "over";
    S.msg = won
      ? `Level ${S.levelNum} cleared!`
      : reason === "rounds"
        ? "Round limit reached before target."
        : "Out of chips before target.";
    this.publish();
    this.deps.onLevelEnd?.({
      level: S.levelNum,
      cleared: won,
      cheated: S.cheatsUsed,
      bank: S.player.bank,
      rounds: S.roundsDealt,
      target: S.target,
      maxRounds: S.maxRounds,
    });
  }

  /* --------------------------------- cheats -------------------------------- */

  setCheat(key: keyof BlackjackCheats, on: boolean): void {
    const S = this.require();
    if (key === "rig" && on && S.phase !== "bet") return;
    S.cheats[key] = on;
    if (on) S.cheatsUsed = true;
    this.publish();
  }

  /** Legacy +$500 bankroll; also revives the table after a failed level. */
  addMoney(): void {
    const S = this.require();
    const player = S.player;
    player.bank += 500;
    player.out = false;
    S.cheatsUsed = true;
    if (S.phase === "over") {
      this.deps.clearTimers?.();
      player.bet = 0;
      player.stake = 0;
      player.cards = [];
      player.done = false;
      player.doubled = false;
      player.ready = false;
      player.result = null;
      player.out = player.bank < MIN_BET;
      S.dealer = { cards: [], revealed: false };
      S.turn = -1;
      S.msg = "Cheat: +$500 bankroll.";
      S.phase = "bet";
      S.levelCleared = false;
      S.levelFailed = false;
    }
    this.publish();
  }

  /** Next card that will be drawn (top of the shoe), for the peek cheat. */
  peekCard(): Card | null {
    const S = this.S;
    if (!S || S.shoe.length === 0) return null;
    return S.shoe[S.shoe.length - 1] ?? null;
  }
}

/* ------------------------------- playout -------------------------------- */

export interface PlayoutSummary {
  over: boolean;
  cleared: boolean;
  rounds: number;
  finalBank: number;
  target: number;
}

/**
 * Headless playout for the campaign validator: basic strategy, minimum bets,
 * and a queue instead of real timers. Proves a seeded level deals legally and
 * runs to a terminal state; reaching the target is luck plus bet sizing, not
 * something a search can guarantee in a casino game.
 */
export function playOutLevel(level: BlackjackLevel, maxSteps = 2000): PlayoutSummary {
  const queue: Array<() => void> = [];
  const engine = new BlackjackEngine({
    later: (_ms, fn) => {
      queue.push(fn);
    },
  });
  engine.load(level);
  engine.begin();
  let steps = 0;
  while (engine.state && engine.state.phase !== "over" && steps < maxSteps) {
    steps += 1;
    const state = engine.state;
    if (!state) break;
    if (state.phase === "bet") {
      if (!engine.placeChip(MIN_BET)) break;
      engine.deal();
      continue;
    }
    if (state.phase === "player" && state.turn === 0 && !state.player.done) {
      const canDouble = state.player.cards.length === 2 && state.player.bank >= state.player.stake;
      const action = basicStrategy(state.player.cards, upValue(state.dealer.cards[0]), canDouble);
      if (action === "double") engine.double();
      else if (action === "stand") engine.stand();
      else engine.hit();
      continue;
    }
    const next = queue.shift();
    if (next) next();
    else break;
  }
  const state = engine.state;
  return {
    over: Boolean(state && state.phase === "over"),
    cleared: Boolean(state?.levelCleared),
    rounds: state?.roundsDealt ?? 0,
    finalBank: state?.player.bank ?? 0,
    target: level.target,
  };
}
