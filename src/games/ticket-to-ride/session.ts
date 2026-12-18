/*
 * Ticket to Ride session: train-card economy, route claiming, destination
 * tickets, end-game trigger and final scoring. Map data and helpers live in
 * logic.ts; this file is the playable state around them. No Phaser, no DOM.
 */
import {
  DESTINATION_DECK,
  buildRoutes,
  buildTrainDeck,
  canClaimDouble,
  cityById,
  emptyHand,
  longestPathLength,
  mulberry32,
  planClaim,
  routePoints,
  shuffle,
  ticketCompleted,
  type CardColor,
  type DestinationTicket,
  type RandomFn,
  type Route,
  type TrainColor,
} from "./logic";

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";

export interface RideSeat {
  name: string;
  kind: SeatKind;
  hand: Record<CardColor, number>;
  tickets: DestinationTicket[];
  trainsLeft: number;
  routeScore: number;
  routes: Route[];
}

export interface PendingTickets {
  seat: number;
  offer: DestinationTicket[];
  /** Minimum tickets that must be kept from this offer. */
  minKeep: number;
  setup: boolean;
}

export interface RideResult {
  totals: number[];
  winner: number;
  longest: number[];
  ticketAdjustment: number[];
}

export interface RideEvents {
  onHud?: () => void;
  onResult?: (result: RideResult) => void;
}

export const TRAINS_PER_PLAYER = 45;
export const LONGEST_BONUS = 10;

function seatName(kind: SetupKind, index: number): string {
  if (kind === "vsBot") {
    if (index === 0) return "You";
    return index === 1 ? "Bot" : `Bot ${index}`;
  }
  return `Player ${index + 1}`;
}

/** Shortest-path distance (sum of route lengths) between cities on the full map. */
function buildDistances(routes: readonly Route[]): Map<string, Map<string, number>> {
  const adjacency = new Map<string, { to: string; length: number }[]>();
  for (const route of routes) {
    for (const [from, to] of [
      [route.from, route.to],
      [route.to, route.from],
    ] as const) {
      const list = adjacency.get(from) ?? [];
      list.push({ to, length: route.length });
      adjacency.set(from, list);
    }
  }
  const distances = new Map<string, Map<string, number>>();
  for (const start of adjacency.keys()) {
    const dist = new Map<string, number>([[start, 0]]);
    const frontier: [string, number][] = [[start, 0]];
    while (frontier.length > 0) {
      frontier.sort((a, b) => a[1] - b[1]);
      const [city, d] = frontier.shift() as readonly [string, number];
      if (d > (dist.get(city) ?? Infinity)) continue;
      for (const edge of adjacency.get(city) ?? []) {
        const nd = d + edge.length;
        if (nd < (dist.get(edge.to) ?? Infinity)) {
          dist.set(edge.to, nd);
          frontier.push([edge.to, nd]);
        }
      }
    }
    distances.set(start, dist);
  }
  return distances;
}

export class RideSession {
  readonly routes: Route[] = buildRoutes();
  readonly distances: Map<string, Map<string, number>>;
  seats: RideSeat[] = [];
  claimedBy = new Map<string, number>();
  deck: CardColor[] = [];
  faceUp: (CardColor | null)[] = [null, null, null, null, null];
  discard: CardColor[] = [];
  turn = 0;
  /** Draws remaining in the current draw-cards action (2 per turn). */
  drawsLeft = 2;
  pendingTickets: PendingTickets | null = null;
  finalRound = false;
  private finalTurnsLeft = 0;
  winner: number | null = null;
  result: RideResult | null = null;
  message = "";
  cheated = false;
  setupKind: SetupKind = "vsBot";
  seatCount = 2;
  /** Cheat: next blind deck draw is a locomotive. */
  forceLocoDraw = false;

  private readonly events: RideEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;

  constructor(events: RideEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.distances = buildDistances(this.routes);
    this.setup("vsBot", 2);
    this.ready = true;
  }

  get over(): boolean {
    return this.winner !== null;
  }

  get current(): RideSeat | null {
    return this.seats[this.turn] ?? null;
  }

  private emit(): void {
    if (this.ready) this.events.onHud?.();
  }

  setup(kind: SetupKind, seatCount: number, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(2, Math.min(4, Math.trunc(seatCount)));
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    this.claimedBy = new Map();
    this.deck = buildTrainDeck(rng);
    this.discard = [];
    this.faceUp = [null, null, null, null, null];
    this.refillFaceUp();
    this.seats = Array.from({ length: this.seatCount }, (_, index) => ({
      name: seatName(kind, index),
      kind: kind === "vsBot" && index > 0 ? "bot" : "human",
      hand: emptyHand(),
      tickets: [],
      trainsLeft: TRAINS_PER_PLAYER,
      routeScore: 0,
      routes: [],
    }));
    for (const seat of this.seats) {
      for (let i = 0; i < 4; i += 1) {
        const card = this.drawFromDeck();
        if (card) seat.hand[card] += 1;
      }
    }
    this.turn = 0;
    this.drawsLeft = 2;
    this.finalRound = false;
    this.finalTurnsLeft = 0;
    this.winner = null;
    this.result = null;
    this.settled = false;
    this.destinationDeck = shuffle(DESTINATION_DECK, rng);
    this.pendingTickets = this.offerTickets(0, 2, true);
    const first = this.seats[0];
    this.message = first
      ? `${first.name}: keep at least 2 of your 3 destination tickets!`
      : "";
    this.emit();
  }

  private destinationDeck: DestinationTicket[] = [];

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, seed);
  }

  /** Pause menu: starts a brand-new match with the current table setup. */
  newGame(): void {
    this.cheated = false;
    this.forceLocoDraw = false;
    this.setup(this.setupKind, this.seatCount);
  }

  /* ---------------------------------- deck --------------------------------- */

  private drawFromDeck(): CardColor | null {
    if (this.forceLocoDraw) {
      this.forceLocoDraw = false;
      return "loco";
    }
    if (this.deck.length === 0) {
      this.deck = shuffle(this.discard, this.rng);
      this.discard = [];
    }
    return this.deck.pop() ?? null;
  }

  private refillSlot(slot: number): void {
    const card = this.drawFromDeck();
    this.faceUp[slot] = card;
  }

  private refillFaceUp(): void {
    for (let slot = 0; slot < 5; slot += 1) {
      if (this.faceUp[slot] === null) this.refillSlot(slot);
    }
    // Three or more face-up locomotives: discard the row and redeal it.
    let guard = 0;
    while (this.faceUp.filter((c) => c === "loco").length >= 3 && guard < 3) {
      guard += 1;
      for (const card of this.faceUp) if (card) this.discard.push(card);
      this.faceUp = [null, null, null, null, null];
      for (let slot = 0; slot < 5; slot += 1) this.refillSlot(slot);
    }
  }

  /* --------------------------------- actions -------------------------------- */

  canAct(): boolean {
    return !this.over && !this.pendingTickets;
  }

  /** Draw one train card (blind deck or a face-up slot). Costs one of 2 draws. */
  drawCard(fromDeck: boolean, faceUpIndex = -1): boolean {
    if (!this.canAct() || this.drawsLeft <= 0) return false;
    const seat = this.current;
    if (!seat) return false;
    let card: CardColor | null = null;
    if (fromDeck) {
      card = this.drawFromDeck();
    } else {
      card = this.faceUp[faceUpIndex] ?? null;
      this.faceUp[faceUpIndex] = null;
      this.refillFaceUp();
    }
    if (!card) return false;
    seat.hand[card] += 1;
    const wasFaceUpLoco = !fromDeck && card === "loco";
    this.message = `${seat.name} drew a ${card === "loco" ? "locomotive" : `${card} card`}.`;
    if (wasFaceUpLoco) {
      this.drawsLeft = 0;
    } else {
      this.drawsLeft -= 1;
    }
    this.emit();
    if (this.drawsLeft <= 0) this.endTurn();
    return true;
  }

  claimable(route: Route, seatIndex = this.turn): boolean {
    const seat = this.seats[seatIndex];
    if (!seat || this.claimedBy.has(route.id)) return false;
    if (route.length > seat.trainsLeft) return false;
    if (!canClaimDouble(route, this.claimedBy, seatIndex, this.seats.length)) return false;
    return planClaim(seat.hand, route) !== null;
  }

  claimRoute(routeId: string): boolean {
    if (!this.canAct()) return false;
    const seat = this.current;
    const route = this.routes.find((r) => r.id === routeId);
    if (!seat || !route || !this.claimable(route)) return false;
    const plan = planClaim(seat.hand, route) as { color: CardColor | null; colorCards: number; locos: number };
    if (plan.color && plan.colorCards > 0) {
      seat.hand[plan.color] -= plan.colorCards;
      for (let i = 0; i < plan.colorCards; i += 1) this.discard.push(plan.color);
    }
    if (plan.locos > 0) {
      seat.hand.loco -= plan.locos;
      for (let i = 0; i < plan.locos; i += 1) this.discard.push("loco");
    }
    seat.trainsLeft -= route.length;
    seat.routeScore += routePoints(route.length);
    seat.routes.push(route);
    this.claimedBy.set(route.id, this.turn);
    this.message = `${seat.name} claimed ${cityById(route.from).name} - ${cityById(route.to).name} (+${routePoints(route.length)}).`;
    const triggered = !this.finalRound && seat.trainsLeft <= 2;
    if (triggered) {
      this.finalRound = true;
      this.finalTurnsLeft = this.seats.length;
      this.message += " Final round!";
    }
    this.emit();
    this.endTurn(triggered);
    return true;
  }

  private offerTickets(seat: number, minKeep: number, setup: boolean): PendingTickets | null {
    const offer = this.destinationDeck.splice(0, 3);
    if (offer.length === 0) return null;
    return { seat, offer, minKeep: Math.min(minKeep, offer.length), setup };
  }

  drawTickets(): boolean {
    if (!this.canAct()) return false;
    const pending = this.offerTickets(this.turn, 1, false);
    if (!pending) return false;
    this.pendingTickets = pending;
    this.message = `${(this.seats[this.turn] as RideSeat).name}: keep at least 1 ticket.`;
    this.emit();
    return true;
  }

  keepTickets(indices: readonly number[]): boolean {
    const pending = this.pendingTickets;
    if (!pending) return false;
    if (indices.length < pending.minKeep) return false;
    const seat = this.seats[pending.seat] as RideSeat;
    const kept = indices
      .map((i) => pending.offer[i])
      .filter((t): t is DestinationTicket => Boolean(t));
    if (kept.length < pending.minKeep) return false;
    seat.tickets.push(...kept);
    const returned = pending.offer.filter((_, i) => !indices.includes(i));
    this.destinationDeck.push(...returned);
    this.pendingTickets = null;
    this.message = `${seat.name} kept ${kept.length} ticket${kept.length === 1 ? "" : "s"}.`;
    if (pending.setup) {
      const nextSeat = pending.seat + 1;
      if (nextSeat < this.seats.length) {
        this.pendingTickets = this.offerTickets(nextSeat, 2, true);
        if (this.pendingTickets) {
          this.message = `${(this.seats[nextSeat] as RideSeat).name}: keep at least 2 tickets!`;
          this.emit();
          return true;
        }
      }
    }
    this.emit();
    if (!pending.setup) this.endTurn();
    return true;
  }

  private endTurn(fromTrigger = false): void {
    if (this.over) return;
    if (this.finalRound && !fromTrigger) {
      this.finalTurnsLeft -= 1;
      if (this.finalTurnsLeft <= 0) {
        this.settle();
        return;
      }
    }
    this.turn = (this.turn + 1) % Math.max(1, this.seats.length);
    this.drawsLeft = 2;
    const seat = this.current;
    if (seat) {
      this.message = this.pendingTickets
        ? this.message
        : this.finalRound
          ? `${seat.name} - final round!`
          : `${seat.name} to play.`;
    }
    this.emit();
  }

  /* ---------------------------------- bot ---------------------------------- */

  ticketDistance(ticket: DestinationTicket): number {
    return this.distances.get(ticket.from)?.get(ticket.to) ?? 999;
  }

  private botKeepIndices(pending: PendingTickets): number[] {
    const scored = pending.offer.map((ticket, index) => ({
      index,
      value: ticket.points - this.ticketDistance(ticket) * 0.6,
    }));
    scored.sort((a, b) => b.value - a.value);
    const keep = Math.max(
      pending.minKeep,
      Math.min(pending.offer.length, pending.minKeep + (pending.setup ? 0 : this.rng() < 0.35 ? 1 : 0)),
    );
    return scored.slice(0, keep).map((s) => s.index);
  }

  private bestClaim(seatIndex: number): Route | null {
    const seat = this.seats[seatIndex] as RideSeat;
    let best: Route | null = null;
    let bestValue = 0.5; // claiming must beat simply drawing cards
    for (const route of this.routes) {
      if (!this.claimable(route, seatIndex)) continue;
      const plan = planClaim(seat.hand, route);
      if (!plan) continue;
      let value = routePoints(route.length) - plan.locos * 1.6 + route.length * 0.15;
      for (const ticket of seat.tickets) {
        const before = this.ticketDistance(ticket);
        const owned = [...seat.routes, route];
        if (ticketCompleted(owned, ticket.from, ticket.to) && !ticketCompleted(seat.routes, ticket.from, ticket.to)) {
          value += ticket.points * 0.8;
        } else {
          // Progress toward an unfinished ticket: distance shrinks.
          const after = this.shortestOwnedDistance(owned, ticket.from, ticket.to);
          if (after !== null && after < before) value += 2;
        }
      }
      if (value > bestValue) {
        bestValue = value;
        best = route;
      }
    }
    return best;
  }

  private shortestOwnedDistance(routes: readonly Route[], from: string, to: string): number | null {
    // BFS over owned routes only (unweighted hops, for progress estimation).
    const adjacency = new Map<string, string[]>();
    for (const route of routes) {
      adjacency.set(route.from, [...(adjacency.get(route.from) ?? []), route.to]);
      adjacency.set(route.to, [...(adjacency.get(route.to) ?? []), route.from]);
    }
    const seen = new Map<string, number>([[from, 0]]);
    const queue = [from];
    while (queue.length > 0) {
      const city = queue.shift() as string;
      if (city === to) return seen.get(city) ?? null;
      for (const next of adjacency.get(city) ?? []) {
        if (!seen.has(next)) {
          seen.set(next, (seen.get(city) ?? 0) + 1);
          queue.push(next);
        }
      }
    }
    return null;
  }

  private usefulFaceUp(seat: RideSeat): number {
    // Prefer a face-up card matching the colour of a soon-claimable route.
    let bestIndex = -1;
    let bestScore = -Infinity;
    this.faceUp.forEach((card, index) => {
      if (!card || card === "loco") return;
      let score = 0;
      for (const route of this.routes) {
        if (this.claimedBy.has(route.id) || route.length > seat.trainsLeft) continue;
        if (route.color === card) score = Math.max(score, route.length);
      }
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });
    return bestScore > 0 ? bestIndex : -1;
  }

  /** One bot step. Returns true when the bot acted. */
  botAct(): boolean {
    if (this.over) return false;
    if (this.pendingTickets) {
      const pending = this.pendingTickets;
      if (this.seats[pending.seat]?.kind === "bot") {
        return this.keepTickets(this.botKeepIndices(pending));
      }
      return false;
    }
    const seat = this.current;
    if (!seat || seat.kind !== "bot") return false;
    const claim = this.bestClaim(this.turn);
    if (claim && this.drawsLeft === 2) {
      return this.claimRoute(claim.id);
    }
    if (this.drawsLeft === 2 && seat.tickets.length < 2 && this.rng() < 0.6) {
      return this.drawTickets();
    }
    const faceUpIndex = this.usefulFaceUp(seat);
    if (faceUpIndex >= 0 && this.faceUp[faceUpIndex] !== "loco") {
      return this.drawCard(false, faceUpIndex);
    }
    if (this.drawsLeft > 0) {
      if (this.drawCard(true)) return true;
      // Deck and discard are both empty: fall back to tickets, then pass so
      // the match can never stall.
      if (this.drawTickets()) return true;
      return this.passTurn();
    }
    return false;
  }

  /** Voluntary pass (only reachable when no card, claim or ticket remains). */
  passTurn(): boolean {
    if (this.over || this.pendingTickets) return false;
    const seat = this.current;
    if (!seat) return false;
    this.message = `${seat.name} passes - nothing left to draw or claim.`;
    this.emit();
    this.endTurn();
    return true;
  }

  handTotal(seat: RideSeat): number {
    return Object.values(seat.hand).reduce((sum, n) => sum + n, 0);
  }

  /* --------------------------------- ending -------------------------------- */

  private settle(): void {
    if (this.settled) return;
    this.settled = true;
    const longest = this.seats.map((seat) => longestPathLength(seat.routes));
    const maxLongest = Math.max(0, ...longest);
    const ticketAdjustment = this.seats.map((seat) =>
      seat.tickets.reduce(
        (sum, ticket) =>
          sum + (ticketCompleted(seat.routes, ticket.from, ticket.to) ? ticket.points : -ticket.points),
        0,
      ),
    );
    const totals = this.seats.map(
      (seat, i) =>
        seat.routeScore +
        (ticketAdjustment[i] as number) +
        (longest[i] === maxLongest && maxLongest > 0 ? LONGEST_BONUS : 0),
    );
    let winner: number = 0;
    for (let i = 1; i < totals.length; i += 1) {
      const better =
        (totals[i] as number) > (totals[winner] as number) ||
        ((totals[i] as number) === (totals[winner] as number) &&
          ((longest[i] as number) > (longest[winner] as number) ||
            ((longest[i] as number) === (longest[winner] as number) && i < winner)));
      if (better) winner = i;
    }
    this.winner = winner;
    this.result = { totals, winner, longest, ticketAdjustment };
    this.message = `${(this.seats[winner] as RideSeat).name} wins with ${totals[winner]} points!`;
    if (this.ready) {
      this.emit();
      this.events.onResult?.(this.result);
    }
  }
}

export type { TrainColor };
