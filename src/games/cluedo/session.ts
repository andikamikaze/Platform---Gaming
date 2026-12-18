/*
 * Cluedo session: case file, dealing, dice movement on the mansion grid,
 * suggestion/refutation flow, accusations, detective notebooks and bot
 * deduction. Board data and reachability live in logic.ts. No Phaser, no DOM.
 */
import {
  ALL_GAME_CARDS,
  SECRET_PASSAGES,
  START_CELLS,
  SUSPECTS,
  WEAPONS,
  cardById,
  cellKey,
  distanceToRoom,
  mulberry32,
  possibleCards,
  reachableCells,
  refutationOrder,
  rollDice,
  roomAt,
  roomById,
  roomCard,
  roomCenter,
  shuffle,
  suspectCard,
  weaponCard,
  type RandomFn,
  type SuspectId,
  type WeaponId,
} from "./logic";

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";
export type Phase = "move" | "suggest" | "refute" | "endturn" | "over";

export interface CluedoSeat {
  index: number;
  suspect: SuspectId;
  name: string;
  kind: SeatKind;
  pos: { x: number; y: number };
  hand: string[];
  active: boolean;
  accused: boolean;
  /** Cards this seat knows (own hand, shown cards, manual marks). */
  notebook: Set<string>;
  shownToMe: Set<string>;
  unrefuted: { suspect: string; weapon: string; room: string }[];
  /** True when another suggestion pulled this token into a room this round. */
  pulledBySuggestion: boolean;
}

export interface CaseFile {
  suspect: string;
  weapon: string;
  room: string;
}

export interface PendingRefutation {
  suggester: number;
  suspect: SuspectId;
  weapon: WeaponId;
  roomId: string;
  order: number[];
  index: number;
  current: number | null;
  candidates: string[];
}

export interface RefutationOutcome {
  suggester: number;
  bySeat: number | null;
  cardId: string | null;
  needsHumanRefuter: boolean;
}

export interface CluedoResult {
  winner: number | null;
  caseFile: CaseFile;
}

export interface CluedoEvents {
  onHud?: () => void;
  onResult?: (result: CluedoResult) => void;
}

function seatName(setup: SetupKind, suspect: (typeof SUSPECTS)[number]): string {
  if (setup === "vsBot") {
    return suspect.id === "scarlett" ? "You (Scarlett)" : suspect.name;
  }
  return suspect.name;
}

export class CluedoSession {
  seats: CluedoSeat[] = [];
  caseFile: CaseFile = { suspect: "", weapon: "", room: "" };
  weaponRooms = new Map<string, string>();
  turn = 0;
  phase: Phase = "move";
  dice: { d1: number; d2: number; total: number } | null = null;
  reachable = new Map<string, { x: number; y: number; dist: number }>();
  pendingRefutation: PendingRefutation | null = null;
  lastOutcome: RefutationOutcome | null = null;
  winner: number | null = null;
  message = "";
  setupKind: SetupKind = "vsBot";
  seatCount = 3;
  cheated = false;

  private readonly events: CluedoEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;

  constructor(events: CluedoEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.setup("vsBot", 3);
    this.ready = true;
  }

  get over(): boolean {
    return this.phase === "over";
  }

  get current(): CluedoSeat | null {
    return this.seats[this.turn] ?? null;
  }

  private emit(): void {
    if (this.ready) this.events.onHud?.();
  }

  setup(kind: SetupKind, seatCount: number, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(3, Math.min(4, Math.trunc(seatCount)));
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    const inPlay = SUSPECTS.slice(0, this.seatCount);
    const caseSuspect = shuffle(SUSPECTS.map((s) => suspectCard(s.id)), rng)[0] as string;
    const caseWeapon = shuffle(WEAPONS.map((w) => weaponCard(w.id)), rng)[0] as string;
    const caseRoom = shuffle(
      [
        "study", "hall", "lounge", "library", "billiard-room", "dining-room",
        "conservatory", "ballroom", "kitchen",
      ].map(roomCard),
      rng,
    )[0] as string;
    this.caseFile = { suspect: caseSuspect, weapon: caseWeapon, room: caseRoom };
    const caseSet = new Set([caseSuspect, caseWeapon, caseRoom]);
    const deck = shuffle(
      ALL_GAME_CARDS.map((c) => c.id).filter((id) => !caseSet.has(id)),
      rng,
    );
    this.seats = inPlay.map((suspect, index) => {
      const hand: string[] = [];
      const [startX, startY] = START_CELLS[suspect.id] as readonly [number, number];
      return {
        index,
        suspect: suspect.id,
        name: seatName(kind, suspect),
        kind: kind === "vsBot" && index > 0 ? "bot" : "human",
        pos: { x: startX, y: startY },
        hand,
        active: true,
        accused: false,
        notebook: new Set<string>(),
        shownToMe: new Set<string>(),
        unrefuted: [],
        pulledBySuggestion: false,
      };
    });
    // Deal round-robin starting with seat 0 (extras land in turn order).
    deck.forEach((cardId, i) => {
      (this.seats[i % this.seatCount] as CluedoSeat).hand.push(cardId);
    });
    for (const seat of this.seats) {
      for (const cardId of seat.hand) seat.notebook.add(cardId);
    }
    const weaponRooms = shuffle(
      ["study", "hall", "lounge", "library", "billiard-room", "dining-room", "conservatory", "ballroom", "kitchen"],
      rng,
    ).slice(0, WEAPONS.length);
    this.weaponRooms = new Map(WEAPONS.map((w, i) => [w.id, weaponRooms[i] as string]));
    this.turn = 0; // Miss Scarlett (seat 0) always starts.
    this.phase = "move";
    this.dice = null;
    this.reachable = new Map();
    this.pendingRefutation = null;
    this.lastOutcome = null;
    this.winner = null;
    this.settled = false;
    this.message = `${(this.seats[0] as CluedoSeat).name} starts - roll the dice to move!`;
    this.emit();
  }

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, seed);
  }

  /** Pause menu: deals a brand-new case with the current setup. */
  newGame(): void {
    this.cheated = false;
    this.restart();
  }

  /* -------------------------------- movement -------------------------------- */

  currentRoomId(): string | null {
    const seat = this.current;
    if (!seat) return null;
    return roomAt(seat.pos.x, seat.pos.y)?.id ?? null;
  }

  canRoll(): boolean {
    return (
      !this.over &&
      this.phase === "move" &&
      this.dice === null &&
      this.current?.active === true
    );
  }

  canPassage(): boolean {
    if (this.phase !== "move" || this.dice !== null) return false;
    const roomId = this.currentRoomId();
    return roomId !== null && SECRET_PASSAGES[roomId] !== undefined;
  }

  canStayAndSuggest(): boolean {
    return (
      this.phase === "move" &&
      this.dice === null &&
      this.current?.pulledBySuggestion === true &&
      this.currentRoomId() !== null
    );
  }

  private blockedCorridorCells(forSeat: number): Set<string> {
    const blocked = new Set<string>();
    for (const seat of this.seats) {
      if (seat.index === forSeat) continue;
      if (!roomAt(seat.pos.x, seat.pos.y)) blocked.add(cellKey(seat.pos.x, seat.pos.y));
    }
    return blocked;
  }

  roll(): { d1: number; d2: number; total: number } | null {
    if (!this.canRoll()) return null;
    const seat = this.current as CluedoSeat;
    seat.pulledBySuggestion = false;
    this.dice = rollDice(this.rng);
    this.reachable = reachableCells(seat.pos, this.dice.total, this.blockedCorridorCells(seat.index));
    this.message = `${seat.name} rolled ${this.dice.d1} + ${this.dice.d2} = ${this.dice.total}. Pick a highlighted square!`;
    this.emit();
    return this.dice;
  }

  moveTo(x: number, y: number): boolean {
    const seat = this.current;
    if (!seat || this.phase !== "move" || !this.dice) return false;
    if (!this.reachable.has(cellKey(x, y))) return false;
    seat.pos = { x, y };
    this.reachable = new Map();
    const room = roomAt(x, y);
    if (room) {
      this.phase = "suggest";
      this.message = `${seat.name} entered the ${room.name}. Make a suggestion!`;
    } else {
      this.phase = "endturn";
      this.message = `${seat.name} moved through the hall. End turn or accuse.`;
    }
    this.emit();
    return true;
  }

  usePassage(): boolean {
    if (!this.canPassage()) return false;
    const seat = this.current as CluedoSeat;
    const from = roomAt(seat.pos.x, seat.pos.y) as { name: string; id: string };
    const toId = SECRET_PASSAGES[from.id] as string;
    seat.pos = roomCenter(toId);
    seat.pulledBySuggestion = false;
    this.phase = "suggest";
    this.message = `${seat.name} took the secret passage ${from.name} to ${roomById(toId)?.name}! Make a suggestion.`;
    this.emit();
    return true;
  }

  stayAndSuggest(): boolean {
    if (!this.canStayAndSuggest()) return false;
    const seat = this.current as CluedoSeat;
    seat.pulledBySuggestion = false;
    this.phase = "suggest";
    this.message = `${seat.name} stays in the ${roomAt(seat.pos.x, seat.pos.y)?.name} and suggests.`;
    this.emit();
    return true;
  }

  /* ------------------------------- suggestions ------------------------------ */

  makeSuggestion(suspect: SuspectId, weapon: WeaponId): RefutationOutcome | null {
    if (this.phase !== "suggest") return null;
    const seat = this.current;
    const roomId = this.currentRoomId();
    if (!seat || !roomId) return null;
    // Move the named tokens into this room.
    const suspectSeat = this.seats.find((s) => s.suspect === suspect);
    if (suspectSeat && suspectSeat.index !== seat.index) {
      suspectSeat.pos = roomCenter(roomId);
      suspectSeat.pulledBySuggestion = true;
    }
    this.weaponRooms.set(weapon, roomId);
    this.pendingRefutation = {
      suggester: seat.index,
      suspect,
      weapon,
      roomId,
      order: refutationOrder(this.seats.length, seat.index),
      index: 0,
      current: null,
      candidates: [],
    };
    this.phase = "refute";
    this.message = `${seat.name} suggests ${SUSPECTS.find((s) => s.id === suspect)?.name} did it with the ${WEAPONS.find((w) => w.id === weapon)?.name} in the ${roomById(roomId)?.name}.`;
    this.emit();
    return this.advanceRefutation();
  }

  /** Advance past bot refuters (and empty hands) until a human must show a card or it resolves. */
  advanceRefutation(): RefutationOutcome {
    const pending = this.pendingRefutation;
    if (!pending) {
      return { suggester: this.turn, bySeat: null, cardId: null, needsHumanRefuter: false };
    }
    const named = [suspectCard(pending.suspect), weaponCard(pending.weapon), roomCard(pending.roomId)];
    while (pending.index < pending.order.length) {
      const refuterIndex = pending.order[pending.index] as number;
      const refuter = this.seats[refuterIndex] as CluedoSeat;
      const candidates = refuter.hand.filter((id) => named.includes(id));
      if (candidates.length === 0) {
        pending.index += 1;
        continue;
      }
      if (refuter.kind === "human") {
        pending.current = refuterIndex;
        pending.candidates = candidates;
        this.emit();
        return { suggester: pending.suggester, bySeat: refuterIndex, cardId: null, needsHumanRefuter: true };
      }
      // Bot refuter: show a random matching card.
      const shown = candidates[Math.floor(this.rng() * candidates.length)] as string;
      return this.finishRefutation(refuterIndex, shown);
    }
    return this.finishRefutation(null, null);
  }

  showCard(cardId: string): RefutationOutcome | null {
    const pending = this.pendingRefutation;
    if (!pending || pending.current === null) return null;
    if (!pending.candidates.includes(cardId)) return null;
    return this.finishRefutation(pending.current, cardId);
  }

  private finishRefutation(bySeat: number | null, cardId: string | null): RefutationOutcome {
    const pending = this.pendingRefutation as PendingRefutation;
    const suggester = this.seats[pending.suggester] as CluedoSeat;
    if (cardId) {
      suggester.notebook.add(cardId);
      suggester.shownToMe.add(cardId);
      const refuter = this.seats[bySeat as number] as CluedoSeat;
      this.message = `${refuter.name} showed a card to ${suggester.name}.`;
    } else {
      suggester.unrefuted.push({
        suspect: suspectCard(pending.suspect),
        weapon: weaponCard(pending.weapon),
        room: roomCard(pending.roomId),
      });
      this.message = `Nobody could refute ${suggester.name}'s suggestion!`;
    }
    const outcome: RefutationOutcome = {
      suggester: pending.suggester,
      bySeat,
      cardId,
      needsHumanRefuter: false,
    };
    this.lastOutcome = outcome;
    this.pendingRefutation = null;
    this.phase = "endturn";
    this.emit();
    return outcome;
  }

  /* ------------------------------- accusations ------------------------------ */

  accuse(suspect: SuspectId, weapon: WeaponId, roomId: string): boolean {
    if (this.over || this.phase === "refute") return false;
    const seat = this.current;
    if (!seat || seat.accused || !seat.active) return false;
    seat.accused = true;
    const correct =
      suspectCard(suspect) === this.caseFile.suspect &&
      weaponCard(weapon) === this.caseFile.weapon &&
      roomCard(roomId) === this.caseFile.room;
    if (correct) {
      this.winner = seat.index;
      this.phase = "over";
      this.message = `${seat.name} solved the case!`;
      this.settle();
      this.emit();
      return true;
    }
    seat.active = false;
    this.message = `${seat.name}'s accusation was wrong - eliminated!`;
    if (this.seats.every((s) => !s.active)) {
      this.winner = null;
      this.phase = "over";
      this.message = "Everyone accused wrongly - the case goes unsolved!";
      this.settle();
    } else {
      this.phase = "endturn";
    }
    this.emit();
    return false;
  }

  endTurn(): void {
    if (this.over || this.phase === "refute") return;
    let next = this.turn;
    for (let i = 0; i < this.seats.length; i += 1) {
      next = (next + 1) % this.seats.length;
      if ((this.seats[next] as CluedoSeat).active) break;
    }
    this.turn = next;
    this.phase = "move";
    this.dice = null;
    this.reachable = new Map();
    const seat = this.seats[next] as CluedoSeat;
    this.message = `${seat.name} to play - roll, use a passage, or stay and suggest.`;
    this.emit();
  }

  /* --------------------------------- notebook ------------------------------- */

  toggleNotebook(seatIndex: number, cardId: string): void {
    const seat = this.seats[seatIndex];
    if (!seat) return;
    if (seat.notebook.has(cardId)) {
      // Own hand cards stay marked.
      if (!seat.hand.includes(cardId)) seat.notebook.delete(cardId);
    } else {
      seat.notebook.add(cardId);
    }
    this.emit();
  }

  deduce(seatIndex: number): ReturnType<typeof possibleCards> {
    const seat = this.seats[seatIndex] as CluedoSeat;
    return possibleCards(new Set(seat.hand), seat.shownToMe, seat.unrefuted);
  }

  /** Cheat helper: the hidden case file as a readable line. */
  peekCaseFile(): string {
    const name = (id: string): string => cardById(id)?.name ?? id;
    return `${name(this.caseFile.suspect)} / ${name(this.caseFile.weapon)} / ${name(this.caseFile.room)}`;
  }

  /* ----------------------------------- bot ---------------------------------- */

  /** One bot step. Returns true when the bot acted. */
  botStep(): boolean {
    if (this.over) return false;
    if (this.phase === "refute") {
      const pending = this.pendingRefutation;
      if (!pending || pending.current !== null) return false; // waiting on a human
      this.advanceRefutation();
      return true;
    }
    const seat = this.current;
    if (!seat || seat.kind !== "bot" || !seat.active) return false;
    if (this.phase === "endturn") {
      if (this.botMaybeAccuse(seat)) return true;
      this.endTurn();
      return true;
    }
    if (this.phase === "move") {
      const deduction = this.deduce(seat.index);
      if (deduction.suspect.size === 1 && deduction.weapon.size === 1 && deduction.room.size === 1) {
        if (this.botAccuseFromSets(seat, deduction)) return true;
      }
      if (this.canStayAndSuggest() && this.rng() < 0.5) {
        this.stayAndSuggest();
        return true;
      }
      const roomId = this.currentRoomId();
      if (roomId && SECRET_PASSAGES[roomId] !== undefined && this.rng() < 0.35) {
        this.usePassage();
        return true;
      }
      if (this.dice === null) this.roll();
      const target = this.chooseBotMove(seat);
      if (target) this.moveTo(target.x, target.y);
      else this.endTurn();
      return true;
    }
    if (this.phase === "suggest") {
      const deduction = this.deduce(seat.index);
      const suspect = pickRandom([...deduction.suspect], this.rng) ?? suspectCard(seat.suspect);
      const weapon = pickRandom([...deduction.weapon], this.rng) ?? weaponCard("rope");
      this.makeSuggestion(
        suspect.replace("suspect:", "") as SuspectId,
        weapon.replace("weapon:", "") as WeaponId,
      );
      return true;
    }
    return false;
  }

  private botMaybeAccuse(seat: CluedoSeat): boolean {
    const deduction = this.deduce(seat.index);
    if (deduction.suspect.size === 1 && deduction.weapon.size === 1 && deduction.room.size === 1) {
      return this.botAccuseFromSets(seat, deduction);
    }
    return false;
  }

  private botAccuseFromSets(
    seat: CluedoSeat,
    sets: { suspect: Set<string>; weapon: Set<string>; room: Set<string> },
  ): boolean {
    const suspect = [...sets.suspect][0]?.replace("suspect:", "") as SuspectId | undefined;
    const weapon = [...sets.weapon][0]?.replace("weapon:", "") as WeaponId | undefined;
    const room = [...sets.room][0]?.replace("room:", "");
    if (!suspect || !weapon || !room) return false;
    void seat;
    this.accuse(suspect, weapon, room);
    return true;
  }

  private chooseBotMove(seat: CluedoSeat): { x: number; y: number } | null {
    if (this.reachable.size === 0) return null;
    const deduction = this.deduce(seat.index);
    let best: { x: number; y: number } | null = null;
    let bestScore = -Infinity;
    for (const cell of this.reachable.values()) {
      const room = roomAt(cell.x, cell.y);
      let score = -cell.dist * 2 + this.rng() * 2;
      if (room) {
        score += deduction.room.has(roomCard(room.id)) ? 100 : 10;
        // Prefer rooms where the bot has not yet suggested.
        const suggestedHere = seat.unrefuted.some((u) => u.room === roomCard(room.id));
        if (!suggestedHere) score += 15;
      } else {
        score -= distanceToRoom({ x: cell.x, y: cell.y }, this.blockedCorridorCells(seat.index)) * 3;
      }
      if (score > bestScore) {
        bestScore = score;
        best = { x: cell.x, y: cell.y };
      }
    }
    return best;
  }

  private settle(): void {
    if (this.settled) return;
    this.settled = true;
    if (this.ready) {
      this.events.onResult?.({
        winner: this.winner,
        caseFile: { ...this.caseFile },
      });
    }
  }
}

function pickRandom<T>(items: T[], rng: RandomFn): T | null {
  if (items.length === 0) return null;
  return items[Math.floor(rng() * items.length)] as T;
}
