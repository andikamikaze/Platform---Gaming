/*
 * Risk session: territory/army state, reinforce placement, card trading,
 * dice battles with blitz, conquest move-in, eliminations and domination.
 * Map data and battle math live in logic.ts. No Phaser, no DOM.
 *
 * Two-player games use the simplified neutral-army setup from the PRD open
 * questions: territories are dealt to both players and a neutral pool, and
 * victory is by eliminating the rival seat.
 */
import {
  baseReinforcements,
  buildCardDeck,
  connectedThroughOwn,
  findSet,
  isValidSet,
  mulberry32,
  resolveBattle,
  rollDie,
  shuffle,
  startingArmies,
  territoryById,
  territoriesOfContinent,
  tradeInValue,
  type RandomFn,
  type TerritoryCard,
} from "./logic";

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";
export type Phase = "reinforce" | "attack" | "fortify" | "over";

export interface RiskSeat {
  name: string;
  kind: SeatKind;
  hand: string[];
  eliminated: boolean;
}

export interface BattleOutcome {
  from: string;
  to: string;
  attackerDice: number[];
  defenderDice: number[];
  attackerLosses: number;
  defenderLosses: number;
  conquered: boolean;
}

export interface PendingMoveIn {
  from: string;
  to: string;
  min: number;
}

export interface RiskResult {
  winner: number;
}

export interface RiskEvents {
  onHud?: () => void;
  onResult?: (result: RiskResult) => void;
}

export const NEUTRAL = -1;

function seatName(kind: SetupKind, index: number): string {
  if (kind === "vsBot") {
    if (index === 0) return "You";
    return index === 1 ? "Bot" : `Bot ${index}`;
  }
  return `Player ${index + 1}`;
}

export class RiskSession {
  owners = new Map<string, number>();
  armies = new Map<string, number>();
  seats: RiskSeat[] = [];
  turn = 0;
  phase: Phase = "reinforce";
  reinforcementsLeft = 0;
  mustTradeFirst = false;
  cardDeck: TerritoryCard[] = [];
  cardDiscard: TerritoryCard[] = [];
  cardById = new Map<string, TerritoryCard>();
  setsTraded = 0;
  conqueredThisTurn = false;
  pendingMoveIn: PendingMoveIn | null = null;
  pendingForcedTrades = 0;
  fortifyUsed = false;
  lastBattle: BattleOutcome | null = null;
  winner: number | null = null;
  message = "";
  setupKind: SetupKind = "vsBot";
  seatCount = 3;
  cheated = false;
  battleCount = 0;

  private readonly events: RiskEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;

  constructor(events: RiskEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.setup("vsBot", 3);
    this.ready = true;
  }

  get over(): boolean {
    return this.winner !== null;
  }

  get current(): RiskSeat | null {
    return this.seats[this.turn] ?? null;
  }

  private emit(): void {
    if (this.ready) this.events.onHud?.();
  }

  setup(kind: SetupKind, seatCount: number, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(2, Math.min(4, Math.trunc(seatCount)));
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    const deck = shuffle(buildCardDeck(), rng);
    this.cardDeck = deck;
    this.cardDiscard = [];
    this.cardById = new Map(buildCardDeck().map((c) => [c.id, c]));
    this.seats = Array.from({ length: this.seatCount }, (_, i) => ({
      name: seatName(kind, i),
      kind: kind === "vsBot" && i > 0 ? "bot" : "human",
      hand: [],
      eliminated: false,
    }));
    this.owners = new Map();
    this.armies = new Map();
    const territoryIds = shuffle(
      [
        "alaska", "alberta", "ontario", "quebec", "greenland", "western-united-states",
        "eastern-united-states", "central-america", "mexico", "venezuela", "peru", "brazil",
        "argentina", "iceland", "great-britain", "scandinavia", "northern-europe",
        "western-europe", "southern-europe", "ukraine", "egypt", "north-africa",
        "east-africa", "congo", "south-africa", "madagascar", "middle-east", "afghanistan",
        "india", "southeast-asia", "china", "ural", "siberia", "irkutsk", "yakutsk",
        "kamchatka", "mongolia", "japan", "indonesia", "new-guinea", "western-australia",
        "eastern-australia",
      ],
      rng,
    );
    const pool: number[] = this.seatCount === 2 ? [0, 1, NEUTRAL] : [...Array(this.seatCount).keys()];
    territoryIds.forEach((territoryId, i) => {
      const owner = pool[i % pool.length] as number;
      this.owners.set(territoryId, owner);
      this.armies.set(territoryId, 1);
    });
    // Distribute each side's remaining armies at random on its territories.
    const distribute = (owner: number, poolSize: number): void => {
      const owned = [...this.owners.entries()].filter(([, o]) => o === owner).map(([id]) => id);
      let remaining = poolSize - owned.length;
      while (remaining > 0 && owned.length > 0) {
        const pick = owned[Math.floor(rng() * owned.length)] as string;
        this.armies.set(pick, (this.armies.get(pick) ?? 0) + 1);
        remaining -= 1;
      }
    };
    distribute(NEUTRAL, this.seatCount === 2 ? startingArmies(2) : 0);
    for (let i = 0; i < this.seatCount; i += 1) {
      distribute(i, startingArmies(this.seatCount));
    }
    this.turn = 0;
    this.phase = "reinforce";
    this.setsTraded = 0;
    this.conqueredThisTurn = false;
    this.pendingMoveIn = null;
    this.pendingForcedTrades = 0;
    this.fortifyUsed = false;
    this.lastBattle = null;
    this.winner = null;
    this.settled = false;
    this.battleCount = 0;
    this.beginTurn();
    this.emit();
  }

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, seed);
  }

  /** Pause menu: abandon the match and start a fresh default game. */
  newGame(): void {
    this.cheated = false;
    this.setup("vsBot", 3);
  }

  /* --------------------------------- helpers -------------------------------- */

  ownedTerritories(seatIndex: number): string[] {
    return [...this.owners.entries()].filter(([, owner]) => owner === seatIndex).map(([id]) => id);
  }

  ownerOf(territoryId: string): number {
    return this.owners.get(territoryId) ?? NEUTRAL;
  }

  armiesOf(territoryId: string): number {
    return this.armies.get(territoryId) ?? 0;
  }

  private beginTurn(): void {
    const seat = this.seats[this.turn] as RiskSeat;
    this.phase = "reinforce";
    this.reinforcementsLeft = baseReinforcements(this.ownedTerritories(this.turn));
    this.mustTradeFirst = seat.hand.length >= 5 && findSet(this.cardsOf(seat)) !== null;
    this.conqueredThisTurn = false;
    this.fortifyUsed = false;
    this.pendingMoveIn = null;
    this.message = this.mustTradeFirst
      ? `${seat.name}: trade in cards first (5+ in hand)!`
      : `${seat.name}: place ${this.reinforcementsLeft} reinforcements.`;
  }

  cardsOf(seat: RiskSeat): TerritoryCard[] {
    return seat.hand
      .map((id) => this.cardById.get(id))
      .filter((c): c is TerritoryCard => Boolean(c));
  }

  /* -------------------------------- reinforce ------------------------------- */

  placeArmies(territoryId: string, count = 1): boolean {
    if (this.phase !== "reinforce" || this.mustTradeFirst) return false;
    if (this.ownerOf(territoryId) !== this.turn || this.reinforcementsLeft <= 0) return false;
    const placed = Math.min(count, this.reinforcementsLeft);
    this.armies.set(territoryId, this.armiesOf(territoryId) + placed);
    this.reinforcementsLeft -= placed;
    this.emit();
    return true;
  }

  tradeCards(cardIds: readonly string[]): number {
    const seat = this.current;
    if (!seat || this.over) return 0;
    const inReinforce = this.phase === "reinforce";
    if (!inReinforce && this.pendingForcedTrades <= 0) return 0;
    if (cardIds.length !== 3) return 0;
    const cards = cardIds
      .map((id) => this.cardById.get(id))
      .filter((c): c is TerritoryCard => Boolean(c));
    if (cards.length !== 3 || !isValidSet(cards)) return 0;
    for (const id of cardIds) {
      if (!seat.hand.includes(id)) return 0;
    }
    for (const id of cardIds) {
      seat.hand = seat.hand.filter((held) => held !== id);
      this.cardDiscard.push(this.cardById.get(id) as TerritoryCard);
    }
    this.setsTraded += 1;
    const value = tradeInValue(this.setsTraded);
    if (inReinforce) this.reinforcementsLeft += value;
    // +2 armies on each traded territory the seat owns.
    for (const card of cards) {
      if (card.territoryId && this.ownerOf(card.territoryId) === this.turn) {
        this.armies.set(card.territoryId, this.armiesOf(card.territoryId) + 2);
      }
    }
    if (this.pendingForcedTrades > 0) this.pendingForcedTrades -= 1;
    this.mustTradeFirst =
      this.phase === "reinforce" && seat.hand.length >= 5 && findSet(this.cardsOf(seat)) !== null;
    this.message = `${seat.name} traded a set for ${value} armies.`;
    this.emit();
    return value;
  }

  finishReinforce(): boolean {
    if (this.phase !== "reinforce" || this.reinforcementsLeft > 0 || this.mustTradeFirst) {
      return false;
    }
    this.phase = "attack";
    this.message = `${(this.current as RiskSeat).name}: attack a neighbouring territory!`;
    this.emit();
    return true;
  }

  /* ---------------------------------- battle -------------------------------- */

  private roll(count: number): number[] {
    return Array.from({ length: count }, () => rollDie(this.rng)).sort((a, b) => b - a);
  }

  battle(from: string, to: string, requestedDice: number): BattleOutcome | null {
    const single = this.singleBattle(from, to, requestedDice);
    return single;
  }

  private singleBattle(from: string, to: string, requestedDice: number): BattleOutcome | null {
    if (this.phase !== "attack" || this.pendingMoveIn || this.pendingForcedTrades > 0) return null;
    if (this.ownerOf(from) !== this.turn || this.ownerOf(to) === this.turn) return null;
    if (!territoryById(from).adjacent.includes(to)) return null;
    const attackerArmies = this.armiesOf(from);
    if (attackerArmies < 2) return null;
    const attackerCount = Math.max(1, Math.min(3, requestedDice, attackerArmies - 1));
    const defenderCount = Math.min(2, this.armiesOf(to));
    const attackerDice = this.roll(attackerCount);
    const defenderDice = this.roll(defenderCount);
    const result = resolveBattle(attackerDice, defenderDice);
    this.battleCount += 1;
    this.armies.set(from, attackerArmies - result.attackerLosses);
    const defenderLeft = this.armiesOf(to) - result.defenderLosses;
    this.armies.set(to, Math.max(0, defenderLeft));
    const outcome: BattleOutcome = {
      from,
      to,
      attackerDice,
      defenderDice,
      attackerLosses: result.attackerLosses,
      defenderLosses: result.defenderLosses,
      conquered: defenderLeft <= 0,
    };
    this.lastBattle = outcome;
    if (outcome.conquered) {
      this.conquerTerritory(from, to, attackerCount);
    }
    this.message = `${(this.current as RiskSeat).name} attacks ${territoryById(to).name}: -${result.attackerLosses} vs -${result.defenderLosses}.`;
    this.emit();
    return outcome;
  }

  /** Repeatedly battle with maximum dice until the territory falls or options run out. */
  blitz(from: string, to: string): BattleOutcome | null {
    let last: BattleOutcome | null = null;
    for (let i = 0; i < 200; i += 1) {
      last = this.singleBattle(from, to, 3);
      if (!last || last.conquered) break;
      if (this.armiesOf(from) < 2) break;
    }
    return last;
  }

  private conquerTerritory(from: string, to: string, diceUsed: number): void {
    const previousOwner = this.ownerOf(to);
    this.owners.set(to, this.turn);
    this.conqueredThisTurn = true;
    this.pendingMoveIn = { from, to, min: diceUsed };
    const attacker = this.current as RiskSeat;
    this.message = `${attacker.name} conquered ${territoryById(to).name}! Move armies in.`;
    if (previousOwner >= 0 && previousOwner !== this.turn) {
      const defender = this.seats[previousOwner] as RiskSeat;
      if (this.ownedTerritories(previousOwner).length === 0 && !defender.eliminated) {
        defender.eliminated = true;
        attacker.hand.push(...defender.hand);
        defender.hand = [];
        this.message += ` ${defender.name} is eliminated - cards captured!`;
        let owed = 0;
        let count = attacker.hand.length;
        while (count >= 6) {
          count -= 3;
          owed += 1;
        }
        this.pendingForcedTrades = owed;
      }
    }
  }

  moveIn(count: number): boolean {
    const pending = this.pendingMoveIn;
    if (!pending) return false;
    const available = this.armiesOf(pending.from);
    if (count < pending.min || count > available - 1) return false;
    this.armies.set(pending.from, available - count);
    this.armies.set(pending.to, this.armiesOf(pending.to) + count);
    this.message = `${(this.current as RiskSeat).name} moved ${count} armies into ${territoryById(pending.to).name}.`;
    this.pendingMoveIn = null;
    this.checkDomination();
    this.emit();
    return true;
  }

  private checkDomination(): void {
    if (this.over) return;
    const othersAlive = this.seats.some((seat, i) => i !== this.turn && !seat.eliminated);
    if (!othersAlive) {
      this.winner = this.turn;
      this.phase = "over";
      this.settle();
    }
  }

  endAttack(): boolean {
    if (this.phase !== "attack" || this.pendingMoveIn || this.pendingForcedTrades > 0) return false;
    this.phase = "fortify";
    this.message = `${(this.current as RiskSeat).name}: fortify one territory, then end turn.`;
    this.emit();
    return true;
  }

  fortify(from: string, to: string, count: number): boolean {
    if (this.phase !== "fortify" || this.fortifyUsed) return false;
    if (this.ownerOf(from) !== this.turn || this.ownerOf(to) !== this.turn) return false;
    if (from === to) return false;
    const owned = new Set(this.ownedTerritories(this.turn));
    if (!connectedThroughOwn(owned, from, to)) return false;
    const movable = this.armiesOf(from) - 1;
    if (count < 1 || count > movable) return false;
    this.armies.set(from, this.armiesOf(from) - count);
    this.armies.set(to, this.armiesOf(to) + count);
    this.fortifyUsed = true;
    this.message = `${(this.current as RiskSeat).name} fortified ${territoryById(to).name} with ${count}.`;
    this.emit();
    return true;
  }

  endTurn(): boolean {
    if (this.over) return false;
    if (this.phase !== "fortify" && this.phase !== "attack" && this.phase !== "reinforce") return false;
    if (this.pendingMoveIn || this.pendingForcedTrades > 0) return false;
    const seat = this.current as RiskSeat;
    if (this.conqueredThisTurn) {
      const card = this.drawCard();
      if (card) {
        seat.hand.push(card.id);
        this.message = `${seat.name} drew a territory card.`;
      }
    }
    let next = this.turn;
    for (let i = 0; i < this.seats.length; i += 1) {
      next = (next + 1) % this.seats.length;
      if (!(this.seats[next] as RiskSeat).eliminated) break;
    }
    this.turn = next;
    this.beginTurn();
    this.emit();
    return true;
  }

  private drawCard(): TerritoryCard | null {
    if (this.cardDeck.length === 0) {
      this.cardDeck = shuffle(this.cardDiscard, this.rng);
      this.cardDiscard = [];
    }
    return this.cardDeck.pop() ?? null;
  }

  /* ----------------------------------- bot ---------------------------------- */

  botStep(): boolean {
    if (this.over) return false;
    const seat = this.current;
    if (!seat || seat.eliminated) return false;
    if (this.phase === "reinforce") {
      const set = findSet(this.cardsOf(seat));
      if ((this.mustTradeFirst || set !== null) && set !== null) {
        return this.tradeCards(set.map((c) => c.id)) > 0;
      }
      if (this.reinforcementsLeft > 0) {
        const target = this.bestReinforceTarget();
        if (target) return this.placeArmies(target, 1);
        return false;
      }
      return this.finishReinforce();
    }
    if (this.phase === "attack") {
      if (this.pendingForcedTrades > 0) {
        const set = findSet(this.cardsOf(seat));
        return set !== null ? this.tradeCards(set.map((c) => c.id)) > 0 : false;
      }
      if (this.pendingMoveIn) {
        const movable = this.armiesOf(this.pendingMoveIn.from) - 1;
        return this.moveIn(Math.max(this.pendingMoveIn.min, Math.min(movable, this.pendingMoveIn.min + 2)));
      }
      const attack = this.chooseBotAttack();
      if (attack) {
        return this.battle(attack.from, attack.to, 3) !== null;
      }
      return this.endAttack();
    }
    if (this.phase === "fortify") {
      const move = this.chooseBotFortify();
      if (move) this.fortify(move.from, move.to, move.count);
      return this.endTurn();
    }
    return false;
  }

  private bestReinforceTarget(): string | null {
    const owned = this.ownedTerritories(this.turn);
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const territoryId of owned) {
      const territory = territoryById(territoryId);
      const enemies = territory.adjacent.filter((n) => this.ownerOf(n) !== this.turn);
      let score = enemies.length * 10 - this.armiesOf(territoryId);
      // Prefer completing a continent.
      const continent = territoriesOfContinent(territory.continent);
      const ownedInContinent = continent.filter((t) => this.ownerOf(t.id) === this.turn).length;
      if (ownedInContinent === continent.length - 1) score += 40;
      score += this.rng() * 3;
      if (score > bestScore) {
        bestScore = score;
        best = territoryId;
      }
    }
    return best;
  }

  private chooseBotAttack(): { from: string; to: string } | null {
    let best: { from: string; to: string } | null = null;
    let bestScore = -Infinity;
    for (const from of this.ownedTerritories(this.turn)) {
      const fromArmies = this.armiesOf(from);
      if (fromArmies < 3) continue;
      for (const to of territoryById(from).adjacent) {
        if (this.ownerOf(to) === this.turn) continue;
        const targetArmies = this.armiesOf(to);
        let score = (fromArmies - targetArmies) * 2 + this.rng() * 2;
        // Completing a continent is valuable.
        const continent = territoriesOfContinent(territoryById(to).continent);
        const ownedInContinent = continent.filter((t) => this.ownerOf(t.id) === this.turn).length;
        if (ownedInContinent === continent.length - 1) score += 25;
        // Eliminating a weak neighbour.
        const defender = this.ownerOf(to);
        if (defender >= 0 && this.ownedTerritories(defender).length === 1) score += 20;
        if (score > bestScore) {
          bestScore = score;
          best = { from, to };
        }
      }
    }
    // Only attack with a plausible edge (avoid hopeless suicides).
    if (best && bestScore > 1) return best;
    return null;
  }

  private chooseBotFortify(): { from: string; to: string; count: number } | null {
    const owned = new Set(this.ownedTerritories(this.turn));
    let bestFrom: string | null = null;
    let bestFromArmies = 1;
    for (const territoryId of owned) {
      const enemies = territoryById(territoryId).adjacent.some((n) => this.ownerOf(n) !== this.turn);
      if (enemies) continue;
      const armies = this.armiesOf(territoryId);
      if (armies > bestFromArmies) {
        bestFromArmies = armies;
        bestFrom = territoryId;
      }
    }
    if (!bestFrom) return null;
    // Nearest own border territory by BFS distance through own land.
    const visited = new Map<string, string>([[bestFrom, bestFrom]]);
    const queue: { id: string; parent: string }[] = [{ id: bestFrom, parent: bestFrom }];
    while (queue.length > 0) {
      const { id } = queue.shift() as { id: string; parent: string };
      const bordersEnemy = territoryById(id).adjacent.some((n) => this.ownerOf(n) !== this.turn);
      if (bordersEnemy && id !== bestFrom) {
        return { from: bestFrom, to: id, count: bestFromArmies - 1 };
      }
      for (const next of territoryById(id).adjacent) {
        if (owned.has(next) && !visited.has(next)) {
          visited.set(next, id);
          queue.push({ id: next, parent: id });
        }
      }
    }
    return null;
  }

  /* ---------------------------------- ending --------------------------------- */

  private settle(): void {
    if (this.settled || this.winner === null) return;
    this.settled = true;
    if (this.ready) {
      this.events.onResult?.({ winner: this.winner });
    }
  }

  /* ---------------------------------- cheats --------------------------------- */

  cheatAddCard(): void {
    const seat = this.seats[0];
    if (!seat || this.over) return;
    const card = this.drawCard();
    if (card) seat.hand.push(card.id);
    this.cheated = true;
    this.emit();
  }

  cheatAddArmies(): void {
    const owned = this.ownedTerritories(0);
    if (owned.length === 0) return;
    const strongest = owned.sort((a, b) => this.armiesOf(b) - this.armiesOf(a))[0] as string;
    this.armies.set(strongest, this.armiesOf(strongest) + 5);
    this.cheated = true;
    this.emit();
  }
}
