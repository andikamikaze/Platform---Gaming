/*
 * Catan session: snake-order setup, dice production, the robber, building,
 * bank/player trading, development cards, awards and win detection. Hex
 * graph and cards live in logic.ts. No Phaser, no DOM.
 */
import {
  COSTS,
  RESOURCES,
  TERRAIN_RESOURCE,
  adjacentVertices,
  buildDevDeck,
  buildHexBoard,
  canAfford,
  emptyHand,
  handTotal,
  longestRoadLength,
  mulberry32,
  pay,
  settlementSpotScore,
  type DevCardKind,
  type HandCounts,
  type HexBoard,
  type RandomFn,
  type Resource,
} from "./logic";

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";
export type Phase =
  | "setup"
  | "roll"
  | "discard"
  | "robberMove"
  | "steal"
  | "main"
  | "freeRoads"
  | "yearOfPlenty"
  | "monopoly"
  | "tradeResponse"
  | "over";

export interface DevCard {
  kind: DevCardKind;
  boughtTurn: number;
}

export interface CatanSeat {
  name: string;
  kind: SeatKind;
  hand: HandCounts;
  devHand: DevCard[];
  vpCards: number;
  playedKnights: number;
  settlements: Set<string>;
  cities: Set<string>;
  roadsBuilt: number;
}

export interface PendingDiscard {
  seat: number;
  remaining: number;
}

export interface TradeOffer {
  from: number;
  to: number;
  give: Partial<HandCounts>;
  want: Partial<HandCounts>;
}

export interface CatanResult {
  winner: number;
  vp: number[];
  targetVp: number;
}

export interface CatanEvents {
  onHud?: () => void;
  onResult?: (result: CatanResult) => void;
}

export const SUPPLY = { road: 15, settlement: 5, city: 4 } as const;
const RESOURCE_WEIGHT: Record<Resource, number> = {
  lumber: 1,
  brick: 1,
  wool: 1.1,
  grain: 1.15,
  ore: 1.3,
};

function seatName(kind: SetupKind, index: number): string {
  if (kind === "vsBot") {
    if (index === 0) return "You";
    return index === 1 ? "Bot" : `Bot ${index}`;
  }
  return `Player ${index + 1}`;
}

export class CatanSession {
  board!: HexBoard;
  seats: CatanSeat[] = [];
  buildings = new Map<string, number>(); // vertex -> seat (settlement or city)
  cities = new Set<string>();
  roads = new Map<string, number>(); // edge -> seat
  bank: HandCounts = emptyHand();
  devDeck: DevCardKind[] = [];
  robberTile = "";
  turn = 0;
  turnCounter = 0;
  phase: Phase = "setup";
  setupQueue: number[] = [];
  setupStep = 0;
  setupStage: "settlement" | "road" = "settlement";
  setupSettlementVertex: string | null = null;
  private readonly setupCounts = new Map<number, number>();
  dice: { d1: number; d2: number; sum: number } | null = null;
  discardQueue: PendingDiscard[] = [];
  stealCandidates: number[] = [];
  freeRoadsLeft = 0;
  yearOfPlentyLeft = 0;
  devPlayedThisTurn = false;
  pendingOffer: TradeOffer | null = null;
  longestHolder: number | null = null;
  largestArmyHolder: number | null = null;
  winner: number | null = null;
  result: CatanResult | null = null;
  message = "";
  targetVp = 10;
  lastRoll = 0;
  cheated = false;
  forceRoll: number | null = null;
  setupKind: SetupKind = "vsBot";
  seatCount = 3;

  private readonly events: CatanEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;

  constructor(events: CatanEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.setup("vsBot", 3, 10);
    this.ready = true;
  }

  get over(): boolean {
    return this.winner !== null;
  }

  get current(): CatanSeat | null {
    return this.seats[this.turn] ?? null;
  }

  get setupSeat(): number | null {
    return this.setupQueue[this.setupStep] ?? null;
  }

  private emit(): void {
    if (this.ready) this.events.onHud?.();
  }

  setup(kind: SetupKind, seatCount: number, targetVp = 10, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(3, Math.min(4, Math.trunc(seatCount)));
    this.targetVp = targetVp;
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    const boardSeed = Math.floor(rng() * 1_000_000_000);
    this.board = buildHexBoard(boardSeed);
    this.buildings = new Map();
    this.cities = new Set();
    this.roads = new Map();
    this.bank = { lumber: 19, brick: 19, wool: 19, grain: 19, ore: 19 };
    this.devDeck = buildDevDeck(rng);
    this.robberTile = this.board.desertId;
    this.seats = Array.from({ length: this.seatCount }, (_, i) => ({
      name: seatName(kind, i),
      kind: kind === "vsBot" && i > 0 ? "bot" : "human",
      hand: emptyHand(),
      devHand: [],
      vpCards: 0,
      playedKnights: 0,
      settlements: new Set(),
      cities: new Set(),
      roadsBuilt: 0,
    }));
    const forward = Array.from({ length: this.seatCount }, (_, i) => i);
    this.setupQueue = [...forward, ...[...forward].reverse()];
    this.setupStep = 0;
    this.setupStage = "settlement";
    this.setupSettlementVertex = null;
    this.setupCounts.clear();
    this.turn = 0;
    this.turnCounter = 0;
    this.phase = "setup";
    this.dice = null;
    this.lastRoll = 0;
    this.discardQueue = [];
    this.stealCandidates = [];
    this.freeRoadsLeft = 0;
    this.yearOfPlentyLeft = 0;
    this.devPlayedThisTurn = false;
    this.pendingOffer = null;
    this.longestHolder = null;
    this.largestArmyHolder = null;
    this.winner = null;
    this.result = null;
    this.settled = false;
    const first = this.seats[this.setupSeat ?? 0];
    this.message = first
      ? `Setup: ${first.name}, place a settlement!`
      : "";
    this.emit();
  }

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, this.targetVp, seed);
  }

  /** Pause menu: starts a brand-new match at the default setup. */
  newGame(): void {
    this.forceRoll = null;
    this.cheated = false;
    this.setup("vsBot", 3, 10);
  }

  /* ------------------------------ placement rules --------------------------- */

  legalSettlementVertex(seatIndex: number, vertexId: string, duringSetup: boolean): boolean {
    const seat = this.seats[seatIndex];
    if (!seat || !this.board.vertexById.has(vertexId)) return false;
    if (this.buildings.has(vertexId)) return false;
    for (const adjacent of adjacentVertices(this.board, vertexId)) {
      if (this.buildings.has(adjacent)) return false;
    }
    if (duringSetup) return true;
    if (seat.settlements.size + seat.cities.size >= SUPPLY.settlement) return false;
    // Must connect to an own road.
    for (const edgeId of this.board.edgesAtVertex.get(vertexId) ?? []) {
      if (this.roads.get(edgeId) === seatIndex) return true;
    }
    return false;
  }

  legalRoadEdge(seatIndex: number, edgeId: string, duringSetup: boolean): boolean {
    const seat = this.seats[seatIndex];
    const edge = this.board.edgeById.get(edgeId);
    if (!seat || !edge || this.roads.has(edgeId)) return false;
    if (seat.roadsBuilt >= SUPPLY.road) return false;
    if (duringSetup) {
      return edge.a === this.setupSettlementVertex || edge.b === this.setupSettlementVertex;
    }
    for (const endpoint of [edge.a, edge.b]) {
      const buildingOwner = this.buildings.get(endpoint);
      if (buildingOwner === seatIndex) return true;
      if (buildingOwner !== undefined) continue; // cannot build through rivals
      for (const incident of this.board.edgesAtVertex.get(endpoint) ?? []) {
        if (this.roads.get(incident) === seatIndex) return true;
      }
    }
    return false;
  }

  placeSettlement(seatIndex: number, vertexId: string): boolean {
    const duringSetup = this.phase === "setup";
    if (!duringSetup && this.phase !== "main") return false;
    const seat = this.seats[seatIndex];
    if (!seat) return false;
    if (!duringSetup) {
      if (seatIndex !== this.turn || !canAfford(seat.hand, COSTS.settlement)) return false;
    }
    if (!this.legalSettlementVertex(seatIndex, vertexId, duringSetup)) return false;
    if (!duringSetup) {
      pay(seat.hand, COSTS.settlement);
      this.returnToBank(COSTS.settlement);
    }
    this.buildings.set(vertexId, seatIndex);
    seat.settlements.add(vertexId);
    if (duringSetup) {
      this.setupSettlementVertex = vertexId;
      this.setupStage = "road";
      const count = (this.setupCounts.get(seatIndex) ?? 0) + 1;
      this.setupCounts.set(seatIndex, count);
      if (count === 2) {
        // Starting resources from the second settlement's neighbours.
        const vertex = this.board.vertexById.get(vertexId);
        for (const tileId of vertex?.tiles ?? []) {
          const tile = this.board.tileById.get(tileId);
          const res = tile ? TERRAIN_RESOURCE[tile.terrain] : null;
          if (res && this.bank[res] > 0) {
            this.bank[res] -= 1;
            seat.hand[res] += 1;
          }
        }
      }
      this.message = `${seat.name} placed a settlement. Now a road!`;
    } else {
      this.message = `${seat.name} built a settlement.`;
      this.recomputeAwards();
      this.checkWin();
    }
    this.emit();
    return true;
  }

  placeRoad(seatIndex: number, edgeId: string): boolean {
    const duringSetup = this.phase === "setup";
    const free = this.phase === "freeRoads";
    if (!duringSetup && !free && this.phase !== "main") return false;
    const seat = this.seats[seatIndex];
    if (!seat) return false;
    if (!duringSetup && !free) {
      if (seatIndex !== this.turn || !canAfford(seat.hand, COSTS.road)) return false;
    }
    if (!this.legalRoadEdge(seatIndex, edgeId, duringSetup)) return false;
    if (!duringSetup && !free) {
      pay(seat.hand, COSTS.road);
      this.returnToBank(COSTS.road);
    }
    this.roads.set(edgeId, seatIndex);
    seat.roadsBuilt += 1;
    if (duringSetup) {
      this.setupStep += 1;
      this.setupStage = "settlement";
      this.setupSettlementVertex = null;
      if (this.setupStep >= this.setupQueue.length) {
        this.phase = "roll";
        this.turn = 0;
        this.message = `${(this.seats[0] as CatanSeat).name} to roll!`;
      } else {
        const next = this.seats[this.setupSeat as number] as CatanSeat;
        this.message = `Setup: ${next.name}, place a settlement!`;
      }
    } else if (free) {
      this.freeRoadsLeft -= 1;
      this.message = `${seat.name} built a free road (${this.freeRoadsLeft} left).`;
      if (this.freeRoadsLeft <= 0) this.phase = "main";
    } else {
      this.message = `${seat.name} built a road.`;
    }
    this.recomputeAwards();
    if (!duringSetup) this.checkWin();
    this.emit();
    return true;
  }

  private returnToBank(cost: Partial<HandCounts>): void {
    for (const [res, amount] of Object.entries(cost)) {
      this.bank[res as Resource] += amount ?? 0;
    }
  }

  /* ---------------------------------- rolls --------------------------------- */

  rollDice(): { d1: number; d2: number; sum: number } | null {
    if (this.phase !== "roll") return null;
    const seat = this.current;
    if (!seat) return null;
    let d1: number;
    let d2: number;
    if (this.forceRoll !== null && this.forceRoll >= 2 && this.forceRoll <= 12) {
      const sum = this.forceRoll;
      this.forceRoll = null;
      d1 = Math.min(6, sum - 1);
      d2 = sum - d1;
    } else {
      d1 = 1 + Math.floor(this.rng() * 6);
      d2 = 1 + Math.floor(this.rng() * 6);
    }
    const sum = d1 + d2;
    this.dice = { d1, d2, sum };
    this.lastRoll = sum;
    if (sum === 7) {
      this.discardQueue = this.seats
        .map((s, i) => ({ seat: i, total: handTotal(s.hand) }))
        .filter((entry) => entry.total > 7)
        .map((entry) => ({ seat: entry.seat, remaining: Math.floor(entry.total / 2) }));
      this.message = `${seat.name} rolled a 7 - the robber strikes!`;
      this.phase = this.discardQueue.length > 0 ? "discard" : "robberMove";
    } else {
      this.distribute(sum);
      this.phase = "main";
      this.message = `${seat.name} rolled ${sum}.`;
    }
    this.emit();
    return this.dice;
  }

  private distribute(sum: number): void {
    // Count recipients per resource first (official shortage rule).
    const gains = new Map<number, Partial<HandCounts>>();
    const recipientsByResource = new Map<Resource, Set<number>>();
    for (const tile of this.board.tiles) {
      if (tile.number !== sum || tile.id === this.robberTile) continue;
      const res = TERRAIN_RESOURCE[tile.terrain];
      if (!res) continue;
      for (const vertexId of this.board.verticesOfTile.get(tile.id) ?? []) {
        const owner = this.buildings.get(vertexId);
        if (owner === undefined) continue;
        const amount = this.cities.has(vertexId) ? 2 : 1;
        const existing = gains.get(owner) ?? {};
        existing[res] = (existing[res] ?? 0) + amount;
        gains.set(owner, existing);
        const set = recipientsByResource.get(res) ?? new Set<number>();
        set.add(owner);
        recipientsByResource.set(res, set);
      }
    }
    for (const [seatIndex, gain] of gains) {
      const seat = this.seats[seatIndex] as CatanSeat;
      for (const [resKey, amount] of Object.entries(gain)) {
        const res = resKey as Resource;
        const recipients = recipientsByResource.get(res) as Set<number>;
        let grant = amount ?? 0;
        if (this.bank[res] < grant) {
          grant = recipients.size === 1 ? this.bank[res] : 0;
        }
        this.bank[res] -= grant;
        seat.hand[res] += grant;
      }
    }
  }

  discardCards(seatIndex: number, counts: Partial<HandCounts>): boolean {
    const pending = this.discardQueue[0];
    if (this.phase !== "discard" || !pending || pending.seat !== seatIndex) return false;
    const seat = this.seats[seatIndex] as CatanSeat;
    const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
    if (total !== pending.remaining) return false;
    for (const [resKey, amount] of Object.entries(counts)) {
      const res = resKey as Resource;
      const value = amount ?? 0;
      if ((seat.hand[res] ?? 0) < value) return false;
    }
    for (const [resKey, amount] of Object.entries(counts)) {
      const res = resKey as Resource;
      const value = amount ?? 0;
      seat.hand[res] -= value;
      this.bank[res] += value;
    }
    this.discardQueue.shift();
    const next = this.discardQueue[0];
    if (next) {
      this.message = `${(this.seats[next.seat] as CatanSeat).name} must discard ${next.remaining} cards.`;
    } else {
      this.phase = "robberMove";
      this.message = `${(this.current as CatanSeat).name}: move the robber!`;
    }
    this.emit();
    return true;
  }

  moveRobber(tileId: string): boolean {
    if (this.phase !== "robberMove") return false;
    if (!this.board.tileById.has(tileId) || tileId === this.robberTile) return false;
    this.robberTile = tileId;
    const candidates = new Set<number>();
    for (const vertexId of this.board.verticesOfTile.get(tileId) ?? []) {
      const owner = this.buildings.get(vertexId);
      if (owner !== undefined && owner !== this.turn && handTotal((this.seats[owner] as CatanSeat).hand) > 0) {
        candidates.add(owner);
      }
    }
    this.stealCandidates = [...candidates];
    const tile = this.board.tileById.get(tileId);
    const active = this.current as CatanSeat;
    if (this.stealCandidates.length === 0) {
      this.phase = "main";
      this.message = `${active.name} moved the robber to the ${tile?.terrain}. Nobody to steal from.`;
    } else {
      this.phase = "steal";
      this.message = `${active.name} moved the robber - choose who to steal from.`;
    }
    this.emit();
    return true;
  }

  stealFrom(targetIndex: number): boolean {
    if (this.phase !== "steal" || !this.stealCandidates.includes(targetIndex)) return false;
    const active = this.current as CatanSeat;
    const target = this.seats[targetIndex] as CatanSeat;
    const pool: Resource[] = [];
    for (const res of RESOURCES) {
      for (let i = 0; i < target.hand[res]; i += 1) pool.push(res);
    }
    if (pool.length > 0) {
      const stolen = pool[Math.floor(this.rng() * pool.length)] as Resource;
      target.hand[stolen] -= 1;
      active.hand[stolen] += 1;
      this.message = `${active.name} stole a ${stolen} from ${target.name}.`;
    }
    this.stealCandidates = [];
    this.phase = "main";
    this.emit();
    return true;
  }

  /* ---------------------------------- main phase ---------------------------- */

  buildCity(vertexId: string): boolean {
    if (this.phase !== "main") return false;
    const seat = this.current;
    if (!seat) return false;
    if (this.buildings.get(vertexId) !== this.turn) return false;
    if (this.cities.has(vertexId)) return false;
    if (seat.cities.size >= SUPPLY.city) return false;
    if (!canAfford(seat.hand, COSTS.city)) return false;
    pay(seat.hand, COSTS.city);
    this.returnToBank(COSTS.city);
    seat.settlements.delete(vertexId);
    seat.cities.add(vertexId);
    this.cities.add(vertexId);
    this.message = `${seat.name} upgraded to a city!`;
    this.recomputeAwards();
    this.checkWin();
    this.emit();
    return true;
  }

  buyDevCard(): DevCardKind | null {
    if (this.phase !== "main" || this.devDeck.length === 0) return null;
    const seat = this.current;
    if (!seat || !canAfford(seat.hand, COSTS.devCard)) return null;
    pay(seat.hand, COSTS.devCard);
    this.returnToBank(COSTS.devCard);
    const kind = this.devDeck.pop() as DevCardKind;
    if (kind === "victory") {
      seat.vpCards += 1;
      this.message = `${seat.name} bought a development card (secret).`;
    } else {
      seat.devHand.push({ kind, boughtTurn: this.turnCounter });
      this.message = `${seat.name} bought a development card.`;
    }
    this.checkWin();
    this.emit();
    return kind;
  }

  playableDevIndex(seatIndex: number, kind: DevCardKind): number {
    const seat = this.seats[seatIndex];
    if (!seat || this.devPlayedThisTurn) return -1;
    return seat.devHand.findIndex(
      (card) => card.kind === kind && card.boughtTurn !== this.turnCounter,
    );
  }

  playDevCard(kind: DevCardKind): boolean {
    if (this.phase !== "main" || this.devPlayedThisTurn) return false;
    const seat = this.current;
    if (!seat) return false;
    const index = this.playableDevIndex(this.turn, kind);
    if (index < 0) return false;
    seat.devHand.splice(index, 1);
    this.devPlayedThisTurn = true;
    switch (kind) {
      case "knight": {
        seat.playedKnights += 1;
        this.phase = "robberMove";
        this.message = `${seat.name} played a Knight - move the robber!`;
        this.recomputeAwards();
        break;
      }
      case "roadBuilding": {
        this.freeRoadsLeft = 2;
        this.phase = "freeRoads";
        this.message = `${seat.name} played Road Building - place 2 free roads!`;
        break;
      }
      case "yearOfPlenty": {
        this.yearOfPlentyLeft = 2;
        this.phase = "yearOfPlenty";
        this.message = `${seat.name} played Year of Plenty - choose 2 resources.`;
        break;
      }
      case "monopoly": {
        this.phase = "monopoly";
        this.message = `${seat.name} played Monopoly - choose a resource!`;
        break;
      }
      default:
        return false;
    }
    this.checkWin();
    this.emit();
    return true;
  }

  chooseYearOfPlentyResource(resource: Resource): boolean {
    if (this.phase !== "yearOfPlenty" || this.yearOfPlentyLeft <= 0) return false;
    const seat = this.current;
    if (!seat || this.bank[resource] <= 0) return false;
    this.bank[resource] -= 1;
    seat.hand[resource] += 1;
    this.yearOfPlentyLeft -= 1;
    this.message = `${seat.name} took a ${resource} (${this.yearOfPlentyLeft} left).`;
    if (this.yearOfPlentyLeft <= 0) this.phase = "main";
    this.emit();
    return true;
  }

  chooseMonopolyResource(resource: Resource): boolean {
    if (this.phase !== "monopoly") return false;
    const seat = this.current;
    if (!seat) return false;
    let taken = 0;
    this.seats.forEach((other, i) => {
      if (i === this.turn) return;
      taken += other.hand[resource];
      other.hand[resource] = 0;
    });
    seat.hand[resource] += taken;
    this.phase = "main";
    this.message = `${seat.name} monopolised ${resource}: took ${taken} cards!`;
    this.emit();
    return true;
  }

  cancelFreeRoads(): void {
    if (this.phase === "freeRoads") {
      this.freeRoadsLeft = 0;
      this.phase = "main";
      this.emit();
    }
  }

  harborRatio(seatIndex: number, resource: Resource): number {
    let best = 4;
    for (const harbor of this.board.harbors) {
      const edge = this.board.edgeById.get(harbor.edgeId);
      if (!edge) continue;
      const touches = [edge.a, edge.b].some((v) => this.buildings.get(v) === seatIndex);
      if (!touches) continue;
      if (harbor.kind === resource) best = Math.min(best, 2);
      else if (harbor.kind === "generic") best = Math.min(best, 3);
    }
    return best;
  }

  bankTrade(giveResource: Resource, getResource: Resource): boolean {
    if (this.phase !== "main" || giveResource === getResource) return false;
    const seat = this.current;
    if (!seat) return false;
    const ratio = this.harborRatio(this.turn, giveResource);
    if (seat.hand[giveResource] < ratio || this.bank[getResource] <= 0) return false;
    seat.hand[giveResource] -= ratio;
    this.bank[giveResource] += ratio;
    this.bank[getResource] -= 1;
    seat.hand[getResource] += 1;
    this.message = `${seat.name} traded ${ratio} ${giveResource} for 1 ${getResource}.`;
    this.emit();
    return true;
  }

  proposeTrade(to: number, give: Partial<HandCounts>, want: Partial<HandCounts>): boolean {
    if (this.phase !== "main" || this.pendingOffer) return false;
    const seat = this.current;
    const target = this.seats[to];
    if (!seat || !target || to === this.turn) return false;
    if (!canAfford(seat.hand, give)) return false;
    if (!canAfford(target.hand, want)) return false;
    const offer: TradeOffer = { from: this.turn, to, give: { ...give }, want: { ...want } };
    if (target.kind === "bot") {
      const accepted = this.botAcceptsTrade(offer);
      this.message = accepted
        ? `${target.name} accepted your trade!`
        : `${target.name} declined your trade.`;
      if (accepted) this.executeTrade(offer);
      this.emit();
      return accepted;
    }
    this.pendingOffer = offer;
    this.phase = "tradeResponse";
    this.message = `${(this.seats[to] as CatanSeat).name}: ${seat.name} offers a trade - accept?`;
    this.emit();
    return true;
  }

  respondTrade(accept: boolean): void {
    if (this.phase !== "tradeResponse" || !this.pendingOffer) return;
    const offer = this.pendingOffer;
    this.pendingOffer = null;
    this.phase = "main";
    if (accept) {
      this.executeTrade(offer);
      this.message = "Trade accepted!";
    } else {
      this.message = "Trade declined.";
    }
    this.emit();
  }

  private executeTrade(offer: TradeOffer): void {
    const from = this.seats[offer.from] as CatanSeat;
    const to = this.seats[offer.to] as CatanSeat;
    for (const [resKey, amount] of Object.entries(offer.give)) {
      const res = resKey as Resource;
      from.hand[res] -= amount ?? 0;
      to.hand[res] += amount ?? 0;
    }
    for (const [resKey, amount] of Object.entries(offer.want)) {
      const res = resKey as Resource;
      to.hand[res] -= amount ?? 0;
      from.hand[res] += amount ?? 0;
    }
  }

  private botAcceptsTrade(offer: TradeOffer): boolean {
    const value = (bundle: Partial<HandCounts>): number =>
      Object.entries(bundle).reduce((sum, [res, amount]) => sum + (amount ?? 0) * RESOURCE_WEIGHT[res as Resource], 0);
    // Bot receives "give" and pays "want".
    return value(offer.give) >= value(offer.want) * 0.85;
  }

  endTurn(): boolean {
    if (this.phase !== "main") return false;
    this.turn = (this.turn + 1) % this.seats.length;
    this.turnCounter += 1;
    this.phase = "roll";
    this.dice = null;
    this.devPlayedThisTurn = false;
    const seat = this.current as CatanSeat;
    this.message = `${seat.name} to roll!`;
    this.emit();
    return true;
  }

  /* ---------------------------------- scoring ------------------------------- */

  victoryPoints(seatIndex: number): number {
    const seat = this.seats[seatIndex];
    if (!seat) return 0;
    let vp = seat.settlements.size + seat.cities.size * 2 + seat.vpCards;
    if (this.longestHolder === seatIndex) vp += 2;
    if (this.largestArmyHolder === seatIndex) vp += 2;
    return vp;
  }

  longestFor(seatIndex: number): number {
    return longestRoadLength(this.board, this.roads, seatIndex, this.buildings);
  }

  private recomputeAwards(): void {
    const lengths = this.seats.map((_, i) => this.longestFor(i));
    const maxLength = Math.max(0, ...lengths);
    if (maxLength >= 5) {
      const leaders = lengths.map((len, i) => (len === maxLength ? i : -1)).filter((i) => i >= 0);
      if (this.longestHolder !== null && lengths[this.longestHolder] === maxLength) {
        // Holder keeps the award on ties.
      } else if (leaders.length === 1) {
        this.longestHolder = leaders[0] as number;
      } else {
        this.longestHolder = null;
      }
    } else {
      this.longestHolder = null;
    }
    const knights = this.seats.map((s) => s.playedKnights);
    const maxKnights = Math.max(0, ...knights);
    if (maxKnights >= 3) {
      const leaders = knights.map((n, i) => (n === maxKnights ? i : -1)).filter((i) => i >= 0);
      if (this.largestArmyHolder !== null && knights[this.largestArmyHolder] === maxKnights) {
        // keep on tie
      } else if (leaders.length === 1) {
        this.largestArmyHolder = leaders[0] as number;
      } else {
        this.largestArmyHolder = null;
      }
    } else {
      this.largestArmyHolder = null;
    }
  }

  private checkWin(): void {
    if (this.over || this.phase === "setup") return;
    const vp = this.victoryPoints(this.turn);
    if (vp >= this.targetVp) {
      this.winner = this.turn;
      this.phase = "over";
      this.settle();
    }
  }

  private settle(): void {
    if (this.settled || this.winner === null) return;
    this.settled = true;
    const vp = this.seats.map((_, i) => this.victoryPoints(i));
    this.result = { winner: this.winner, vp, targetVp: this.targetVp };
    this.message = `${(this.seats[this.winner] as CatanSeat).name} wins with ${vp[this.winner]} victory points!`;
    if (this.ready) this.events.onResult?.(this.result);
  }

  /* ----------------------------------- bot ---------------------------------- */

  botSetupStep(): boolean {
    const seatIndex = this.setupSeat;
    if (seatIndex === null || this.phase !== "setup") return false;
    const seat = this.seats[seatIndex] as CatanSeat;
    if (seat.kind !== "bot") return false;
    if (this.setupStage === "settlement") {
      let best: string | null = null;
      let bestScore = -Infinity;
      for (const vertex of this.board.vertices) {
        if (!this.legalSettlementVertex(seatIndex, vertex.id, true)) continue;
        const score = settlementSpotScore(this.board, vertex.id) + this.rng() * 2;
        if (score > bestScore) {
          bestScore = score;
          best = vertex.id;
        }
      }
      return best !== null && this.placeSettlement(seatIndex, best);
    }
    let best: string | null = null;
    let bestScore = -Infinity;
    for (const edge of this.board.edges) {
      if (!this.legalRoadEdge(seatIndex, edge.id, true)) continue;
      const far = edge.a === this.setupSettlementVertex ? edge.b : edge.a;
      const score = settlementSpotScore(this.board, far) + this.rng() * 2;
      if (score > bestScore) {
        bestScore = score;
        best = edge.id;
      }
    }
    return best !== null && this.placeRoad(seatIndex, best);
  }

  /** One bot step per call; returns true when it acted. */
  botAct(): boolean {
    if (this.phase === "setup") return this.botSetupStep();
    if (this.over) return false;
    switch (this.phase) {
      case "roll": {
        return this.rollDice() !== null;
      }
      case "discard": {
        const pending = this.discardQueue[0];
        if (!pending || this.seats[pending.seat]?.kind !== "bot") return false;
        const seat = this.seats[pending.seat] as CatanSeat;
        const counts = emptyHand();
        let remaining = pending.remaining;
        const order = [...RESOURCES].sort((a, b) => seat.hand[b] - seat.hand[a]);
        for (const res of order) {
          const take = Math.min(remaining, seat.hand[res]);
          counts[res] = take;
          remaining -= take;
          if (remaining <= 0) break;
        }
        return this.discardCards(pending.seat, counts);
      }
      case "robberMove": {
        if (this.current?.kind !== "bot") return false;
        let bestTile: string | null = null;
        let bestScore = -Infinity;
        for (const tile of this.board.tiles) {
          if (tile.id === this.robberTile) continue;
          let score = this.rng() * 2;
          for (const vertexId of this.board.verticesOfTile.get(tile.id) ?? []) {
            const owner = this.buildings.get(vertexId);
            if (owner !== undefined && owner !== this.turn && tile.number) {
              score += 6 - Math.abs(7 - tile.number);
            }
          }
          if (score > bestScore) {
            bestScore = score;
            bestTile = tile.id;
          }
        }
        return bestTile !== null && this.moveRobber(bestTile);
      }
      case "steal": {
        if (this.current?.kind !== "bot" || this.stealCandidates.length === 0) return false;
        const target = this.stealCandidates[Math.floor(this.rng() * this.stealCandidates.length)] as number;
        return this.stealFrom(target);
      }
      case "freeRoads": {
        if (this.current?.kind !== "bot") return false;
        let best: string | null = null;
        let bestScore = -Infinity;
        for (const edge of this.board.edges) {
          if (!this.legalRoadEdge(this.turn, edge.id, false)) continue;
          const score =
            settlementSpotScore(this.board, edge.a) + settlementSpotScore(this.board, edge.b) + this.rng();
          if (score > bestScore) {
            bestScore = score;
            best = edge.id;
          }
        }
        if (best) {
          if (this.placeRoad(this.turn, best)) return true;
        }
        this.cancelFreeRoads();
        return true;
      }
      case "yearOfPlenty": {
        if (this.current?.kind !== "bot") return false;
        const seat = this.current;
        const scarcest = [...RESOURCES]
          .filter((r) => this.bank[r] > 0)
          .sort((a, b) => seat.hand[a] - seat.hand[b])[0];
        return scarcest ? this.chooseYearOfPlentyResource(scarcest) : false;
      }
      case "monopoly": {
        if (this.current?.kind !== "bot") return false;
        let bestRes: Resource = "ore";
        let bestTotal = -1;
        for (const res of RESOURCES) {
          const total = this.seats.reduce((sum, s, i) => (i === this.turn ? sum : sum + s.hand[res]), 0);
          if (total > bestTotal) {
            bestTotal = total;
            bestRes = res;
          }
        }
        return this.chooseMonopolyResource(bestRes);
      }
      case "main": {
        return this.botMainStep();
      }
      default:
        return false;
    }
  }

  private botMainStep(): boolean {
    const seat = this.current;
    if (!seat || seat.kind !== "bot") return false;
    // Play a useful dev card first (one per turn).
    if (!this.devPlayedThisTurn) {
      const robberOnMine = (this.board.verticesOfTile.get(this.robberTile) ?? []).some(
        (v) => this.buildings.get(v) === this.turn,
      );
      if (this.playableDevIndex(this.turn, "knight") >= 0 && (robberOnMine || this.rng() < 0.35)) {
        return this.playDevCard("knight");
      }
      if (this.playableDevIndex(this.turn, "monopoly") >= 0) {
        const richest = Math.max(
          ...RESOURCES.map((res) =>
            this.seats.reduce((sum, s, i) => (i === this.turn ? 0 : sum + s.hand[res]), 0),
          ),
        );
        if (richest >= 4) return this.playDevCard("monopoly");
      }
      if (this.playableDevIndex(this.turn, "yearOfPlenty") >= 0 && (seat.hand.lumber === 0 || seat.hand.brick === 0)) {
        return this.playDevCard("yearOfPlenty");
      }
      if (this.playableDevIndex(this.turn, "roadBuilding") >= 0 && this.rng() < 0.6) {
        return this.playDevCard("roadBuilding");
      }
    }
    // Build a city on the best settlement.
    if (canAfford(seat.hand, COSTS.city)) {
      let best: string | null = null;
      let bestScore = -Infinity;
      for (const vertexId of seat.settlements) {
        const score = settlementSpotScore(this.board, vertexId);
        if (score > bestScore) {
          bestScore = score;
          best = vertexId;
        }
      }
      if (best) return this.buildCity(best);
    }
    // Build a settlement.
    if (canAfford(seat.hand, COSTS.settlement)) {
      let best: string | null = null;
      let bestScore = -Infinity;
      for (const vertex of this.board.vertices) {
        if (!this.legalSettlementVertex(this.turn, vertex.id, false)) continue;
        const score = settlementSpotScore(this.board, vertex.id) + this.rng() * 2;
        if (score > bestScore) {
          bestScore = score;
          best = vertex.id;
        }
      }
      if (best) return this.placeSettlement(this.turn, best);
    }
    // Buy a development card.
    if (canAfford(seat.hand, COSTS.devCard) && this.devDeck.length > 0 && this.rng() < 0.7) {
      return this.buyDevCard() !== null;
    }
    // Build a road toward a good spot.
    if (canAfford(seat.hand, COSTS.road)) {
      let best: string | null = null;
      let bestScore = -Infinity;
      for (const edge of this.board.edges) {
        if (!this.legalRoadEdge(this.turn, edge.id, false)) continue;
        const score =
          Math.max(settlementSpotScore(this.board, edge.a), settlementSpotScore(this.board, edge.b)) +
          this.rng() * 2;
        if (score > bestScore) {
          bestScore = score;
          best = edge.id;
        }
      }
      if (best) return this.placeRoad(this.turn, best);
    }
    // Bank-trade toward a settlement/city/dev card.
    if (this.botBankTrade()) return true;
    return this.endTurn();
  }

  private botBankTrade(): boolean {
    const seat = this.current;
    if (!seat) return false;
    const targets: (readonly [Partial<HandCounts>, Resource])[] = [
      [COSTS.settlement, "lumber"],
      [COSTS.settlement, "brick"],
      [COSTS.city, "ore"],
      [COSTS.devCard, "grain"],
    ];
    for (const [cost, missing] of targets) {
      if ((seat.hand[missing] ?? 0) > 0) continue;
      for (const res of RESOURCES) {
        if (res === missing) continue;
        const ratio = this.harborRatio(this.turn, res);
        if (seat.hand[res] >= ratio && this.bank[missing] > 0) {
          void cost;
          return this.bankTrade(res, missing);
        }
      }
    }
    return false;
  }

  /* ---------------------------------- cheats --------------------------------- */

  addResources(resource: Resource, amount: number): void {
    const seat = this.seats[0];
    if (!seat) return;
    seat.hand[resource] += amount;
    this.cheated = true;
    this.emit();
  }
}
