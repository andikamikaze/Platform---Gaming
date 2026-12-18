/*
 * The Game of Life session: seats, spinner movement, stop-sign decisions,
 * automatic bank, card effects and retirement scoring. Rules and data live
 * in logic.ts; this file is the playable state around them. No Phaser, no DOM.
 */
import {
  ACTION_DECK,
  CAREER_DECK,
  CAREER_LANE_ID,
  COLLEGE_ID,
  HOUSE_DECK,
  EARLY_RETIREMENT_BONUS,
  GRADUATE_STOP_ID,
  INVEST_COST,
  INVEST_PAYOUT,
  LOAN_STEP,
  RETIRE_ID,
  START_ID,
  STARTING_MONEY,
  TUITION,
  buildBoard,
  compareFinalScores,
  drawCareerOptions,
  finalScore,
  formatMoney,
  isStopType,
  mulberry32,
  shuffle,
  spaceById,
  type ActionCard,
  type CareerCard,
  type FinalScore,
  type HouseCard,
  type LifeSpace,
  type RandomFn,
} from "./logic";

export type SeatKind = "human" | "bot";
export type SetupKind = "vsBot" | "pass";
export type YesNoTopic = "married" | "family" | "retireEarly";

export interface LifeSeat {
  name: string;
  kind: SeatKind;
  pos: number;
  pathChosen: boolean;
  college: boolean;
  graduated: boolean;
  money: number;
  loans: number;
  career: CareerCard | null;
  houses: HouseCard[];
  family: number;
  married: boolean;
  familyPath: boolean;
  pets: number;
  investment: number | null;
  finished: boolean;
  retireOrder: number | null;
  spins: number;
}

export type PendingDecision =
  | { kind: "pathChoice"; seat: number }
  | { kind: "pickCareer"; seat: number; options: CareerCard[]; fromPathChoice: boolean }
  | { kind: "houseOffer"; seat: number; house: HouseCard }
  | { kind: "investPick"; seat: number }
  | { kind: "yesNo"; seat: number; topic: YesNoTopic }
  | { kind: "graduateSpin"; seat: number };

export interface SpinOutcome {
  seat: number;
  spun: number;
  path: number[];
  to: number;
  message: string;
}

export interface LifeResult {
  scores: FinalScore[];
  winner: number;
  seats: LifeSeat[];
}

export interface LifeEvents {
  onHud?: () => void;
  onResult?: (result: LifeResult) => void;
}

export interface LifeCheats {
  /** Force the next spinner result (1-10), or null for fair. */
  nextSpin: number | null;
  /** Payments never take loans; the bank just covers them. */
  noLoans: boolean;
}

function seatName(kind: SetupKind, index: number): string {
  if (kind === "vsBot") {
    if (index === 0) return "You";
    return index === 1 ? "Bot" : `Bot ${index}`;
  }
  return `Player ${index + 1}`;
}

export class LifeSession {
  readonly board: LifeSpace[] = buildBoard();
  seats: LifeSeat[] = [];
  turn = 0;
  pending: PendingDecision | null = null;
  lastSpin = 0;
  lastPath: number[] = [];
  lastActionCard: ActionCard | null = null;
  message = "";
  cheated = false;
  cheats: LifeCheats = { nextSpin: null, noLoans: false };
  setupKind: SetupKind = "vsBot";
  seatCount = 2;

  private readonly events: LifeEvents;
  private readonly rng: RandomFn;
  private ready = false;
  private settled = false;
  private houseQueue: HouseCard[] = [];
  private actionQueue: ActionCard[] = [];

  constructor(events: LifeEvents = {}, random: RandomFn = Math.random) {
    this.events = events;
    this.rng = random;
    this.setup("vsBot", 2);
    this.ready = true;
  }

  get over(): boolean {
    return this.seats.length > 0 && this.seats.every((s) => s.finished);
  }

  get current(): LifeSeat | null {
    return this.seats[this.turn] ?? null;
  }

  setup(kind: SetupKind, seatCount: number, seed?: number): void {
    this.setupKind = kind;
    this.seatCount = Math.max(2, Math.min(4, Math.trunc(seatCount)));
    const rng = seed !== undefined ? mulberry32(seed) : this.rng;
    this.seats = Array.from({ length: this.seatCount }, (_, index) => ({
      name: seatName(kind, index),
      kind: kind === "vsBot" && index > 0 ? "bot" : "human",
      pos: START_ID,
      pathChosen: false,
      college: false,
      graduated: false,
      money: STARTING_MONEY,
      loans: 0,
      career: null,
      houses: [],
      family: 0,
      married: false,
      familyPath: false,
      pets: 0,
      investment: null,
      finished: false,
      retireOrder: null,
      spins: 0,
    }));
    this.turn = 0;
    this.pending = null;
    this.lastSpin = 0;
    this.lastPath = [];
    this.lastActionCard = null;
    this.settled = false;
    this.houseQueue = shuffle(HOUSE_DECK, rng);
    this.actionQueue = shuffle(ACTION_DECK, rng);
    const first = this.seats[0];
    this.message = first ? `${first.name} to start: choose Career or College Path!` : "";
    if (this.ready) this.events.onHud?.();
  }

  restart(seed?: number): void {
    this.setup(this.setupKind, this.seatCount, seed);
  }

  /** Pause menu: starts a brand-new life run. */
  newGame(): void {
    this.cheated = false;
    this.cheats = { nextSpin: null, noLoans: false };
    this.restart();
  }

  /* ---------------------------------- bank --------------------------------- */

  private pay(seat: LifeSeat, amount: number): void {
    if (amount <= 0) return;
    if (this.cheats.noLoans) {
      seat.money -= amount;
      return;
    }
    if (seat.money >= amount) {
      seat.money -= amount;
      return;
    }
    const need = amount - seat.money;
    const loan = Math.ceil(need / LOAN_STEP) * LOAN_STEP;
    seat.loans += loan;
    seat.money += loan - amount;
  }

  /** Every spin pays matching bonus salaries and investment payouts. */
  private applySpinBonuses(roll: number): void {
    for (const seat of this.seats) {
      if (seat.finished) continue;
      if (seat.career && seat.career.bonusNumber === roll) {
        seat.money += seat.career.bonusSalary;
      }
      if (seat.investment === roll) seat.money += INVEST_PAYOUT;
    }
  }

  private rollSpinner(): number {
    if (this.cheats.nextSpin !== null) {
      const value = this.cheats.nextSpin;
      this.cheats.nextSpin = null;
      return value;
    }
    return 1 + Math.floor(this.rng() * 10);
  }

  /* ---------------------------------- turns -------------------------------- */

  /** Spin and move the current seat. The first spin opens the path choice. */
  spin(): SpinOutcome | null {
    if (this.over || this.pending) return null;
    const seat = this.current;
    if (!seat || seat.finished) return null;
    const seatIndex = this.turn;
    if (!seat.pathChosen) {
      this.pending = { kind: "pathChoice", seat: seatIndex };
      this.message = `${seat.name}: choose the Career Path or the College Path!`;
      if (this.ready) this.events.onHud?.();
      return { seat: seatIndex, spun: 0, path: [], to: seat.pos, message: this.message };
    }
    const roll = this.rollSpinner();
    this.lastSpin = roll;
    seat.spins += 1;
    this.applySpinBonuses(roll);
    const outcome = this.moveSeat(seat, roll);
    return outcome;
  }

  /** Graduate spin at the college stop sign: spin, then pick a career. */
  spinToGraduate(): SpinOutcome | null {
    if (!this.pending || this.pending.kind !== "graduateSpin") return null;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    const roll = this.rollSpinner();
    this.lastSpin = roll;
    this.applySpinBonuses(roll);
    seat.graduated = true;
    this.pending = {
      kind: "pickCareer",
      seat: this.pending.seat,
      options: drawCareerOptions(this.rng, true),
      fromPathChoice: false,
    };
    this.message = `${seat.name} spun a ${roll} - graduated! Pick a career.`;
    if (this.ready) this.events.onHud?.();
    return { seat: this.pending.seat, spun: roll, path: [], to: seat.pos, message: this.message };
  }

  private moveSeat(seat: LifeSeat, roll: number): SpinOutcome {
    const seatIndex = this.turn;
    let pos = seat.pos;
    const travelled: number[] = [];
    for (let step = 0; step < roll; step += 1) {
      const space = spaceById(this.board, pos);
      const next = space.next[0];
      if (next === undefined) break;
      pos = next;
      travelled.push(pos);
      if (isStopType(spaceById(this.board, pos).type)) break;
    }
    seat.pos = pos;
    this.lastPath = travelled;
    const space = spaceById(this.board, pos);
    this.resolveLanding(seat, space);
    return { seat: seatIndex, spun: roll, path: travelled, to: pos, message: this.message };
  }

  private resolveLanding(seat: LifeSeat, space: LifeSpace): void {
    const seatIndex = this.turn;
    switch (space.type) {
      case "payday": {
        const salary = seat.career?.salary ?? 0;
        seat.money += salary;
        this.message = `${seat.name} spun ${this.lastSpin}: Payday! +${formatMoney(salary)} salary.`;
        this.endTurn();
        break;
      }
      case "career": {
        const options = seat.graduated
          ? shuffle(CAREER_DECK, this.rng).slice(0, 2)
          : drawCareerOptions(this.rng, false);
        this.pending = { kind: "pickCareer", seat: seatIndex, options, fromPathChoice: false };
        this.message = `${seat.name} landed on Career - pick a new job!`;
        break;
      }
      case "house": {
        if (this.houseQueue.length === 0) this.houseQueue = shuffle(HOUSE_DECK, this.rng);
        const house = this.houseQueue.pop() as HouseCard;
        this.pending = { kind: "houseOffer", seat: seatIndex, house };
        this.message = `${seat.name} found a house for sale: ${house.name}.`;
        break;
      }
      case "invest": {
        if (seat.investment !== null) {
          this.message = `${seat.name} passed Invest (already on ${seat.investment}).`;
          this.endTurn();
        } else {
          this.pending = { kind: "investPick", seat: seatIndex };
          this.message = `${seat.name} landed on Invest - pick a lucky number!`;
        }
        break;
      }
      case "pet": {
        seat.pets += 1;
        seat.money += 30_000;
        this.message = `${seat.name} adopted a pet! +$30K from the bank.`;
        this.endTurn();
        break;
      }
      case "friend": {
        seat.pets += 1;
        seat.money += 20_000;
        this.message = `${seat.name} made a friend! +$20K.`;
        this.endTurn();
        break;
      }
      case "baby": {
        seat.money += 20_000;
        if (seat.married || seat.familyPath) {
          seat.family += 1;
          this.message = `${seat.name} welcomed a baby! +$20K in gifts.`;
        } else {
          this.message = `${seat.name} landed on Baby: +$20K in gifts.`;
        }
        this.endTurn();
        break;
      }
      case "action": {
        const card = this.drawAction();
        this.lastActionCard = card;
        this.applyActionCard(seat, card);
        this.endTurn();
        break;
      }
      case "graduateStop": {
        this.pending = { kind: "graduateSpin", seat: seatIndex };
        this.message = `${seat.name} reached Spin to Graduate!`;
        break;
      }
      case "stopMarried": {
        if (seat.married) {
          this.message = `${seat.name} is already married.`;
          this.endTurn();
        } else {
          this.pending = { kind: "yesNo", seat: seatIndex, topic: "married" };
          this.message = `${seat.name}: Get Married?`;
        }
        break;
      }
      case "stopFamily": {
        if (seat.familyPath) {
          this.message = `${seat.name} is already on the family path.`;
          this.endTurn();
        } else {
          this.pending = { kind: "yesNo", seat: seatIndex, topic: "family" };
          this.message = `${seat.name}: Grow Your Family?`;
        }
        break;
      }
      case "midlifeStop": {
        const roll = this.rollSpinner();
        this.lastSpin = roll;
        this.applySpinBonuses(roll);
        if (roll <= 5) {
          this.pay(seat, 50_000);
          this.message = `${seat.name} hit a Midlife Spinout (${roll}): pay $50K!`;
        } else {
          seat.money += 100_000;
          this.message = `${seat.name} hit a Midlife Spinout (${roll}): gain $100K!`;
        }
        this.endTurn();
        break;
      }
      case "retireEarlyStop": {
        this.pending = { kind: "yesNo", seat: seatIndex, topic: "retireEarly" };
        this.message = `${seat.name}: Retire Early?`;
        break;
      }
      case "retire": {
        this.finishSeat(seat);
        this.message = `${seat.name} retired!`;
        break;
      }
      default: {
        this.message = `${seat.name} spun ${this.lastSpin} and moved to ${space.label}.`;
        this.endTurn();
        break;
      }
    }
  }

  private drawAction(): ActionCard {
    if (this.actionQueue.length === 0) this.actionQueue = shuffle(ACTION_DECK, this.rng);
    return this.actionQueue.pop() as ActionCard;
  }

  private applyActionCard(seat: LifeSeat, card: ActionCard): void {
    const effect = card.effect;
    if (effect.kind === "gain" || effect.kind === "bonusFromBank") {
      seat.money += effect.amount;
    } else if (effect.kind === "lose") {
      this.pay(seat, effect.amount);
    } else {
      // Steal from the richest other seat (up to what they actually hold).
      let richest: LifeSeat | null = null;
      for (const other of this.seats) {
        if (other === seat || other.finished) continue;
        if (!richest || other.money > richest.money) richest = other;
      }
      const amount = richest ? Math.min(effect.amount, Math.max(0, richest.money)) : 0;
      if (richest && amount > 0) {
        richest.money -= amount;
        seat.money += amount;
      }
    }
    this.message = `${seat.name}: ${card.text}`;
  }

  /* -------------------------------- decisions ------------------------------ */

  choosePath(college: boolean): void {
    if (!this.pending || this.pending.kind !== "pathChoice") return;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    seat.pathChosen = true;
    seat.college = college;
    if (college) {
      seat.pos = COLLEGE_ID;
      this.pay(seat, TUITION);
      this.pending = null;
      this.message = `${seat.name} chose College (tuition ${formatMoney(TUITION)} paid). Spin to move!`;
    } else {
      seat.pos = CAREER_LANE_ID;
      this.pending = {
        kind: "pickCareer",
        seat: this.pending.seat,
        options: drawCareerOptions(this.rng, false),
        fromPathChoice: true,
      };
      this.message = `${seat.name} chose the Career Path - pick a job!`;
    }
    if (this.ready) this.events.onHud?.();
  }

  chooseCareer(index: number): void {
    if (!this.pending || this.pending.kind !== "pickCareer") return;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    const card = this.pending.options[index];
    if (!card) return;
    seat.career = card;
    const fromPath = this.pending.fromPathChoice;
    this.pending = null;
    this.message = `${seat.name} is now a ${card.name} (${formatMoney(card.salary)} salary, bonus on ${card.bonusNumber}).`;
    if (!fromPath) this.endTurn();
    if (this.ready) this.events.onHud?.();
  }

  buyHouse(yes: boolean): void {
    if (!this.pending || this.pending.kind !== "houseOffer") return;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    const house = this.pending.house;
    if (yes) {
      this.pay(seat, house.price);
      seat.houses.push(house);
      this.message = `${seat.name} bought the ${house.name} for ${formatMoney(house.price)}.`;
    } else {
      this.message = `${seat.name} skipped the ${house.name}.`;
    }
    this.pending = null;
    this.endTurn();
    if (this.ready) this.events.onHud?.();
  }

  chooseInvestment(number: number): void {
    if (!this.pending || this.pending.kind !== "investPick") return;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    if (number >= 1 && number <= 10) {
      this.pay(seat, INVEST_COST);
      seat.investment = number;
      this.message = `${seat.name} invested on ${number}: +${formatMoney(INVEST_PAYOUT)} whenever anyone spins it.`;
    } else {
      this.message = `${seat.name} skipped investing.`;
    }
    this.pending = null;
    this.endTurn();
    if (this.ready) this.events.onHud?.();
  }

  answerYesNo(yes: boolean): void {
    if (!this.pending || this.pending.kind !== "yesNo") return;
    const seat = this.seats[this.pending.seat] as LifeSeat;
    const topic = this.pending.topic;
    this.pending = null;
    if (topic === "married") {
      if (yes) {
        seat.married = true;
        seat.family += 1;
        let gifts = 0;
        for (const other of this.seats) {
          if (other === seat || other.finished) continue;
          this.pay(other, 50_000);
          gifts += 50_000;
        }
        seat.money += gifts;
        this.message = `${seat.name} got married! Wedding gifts: +${formatMoney(gifts)}.`;
      } else {
        this.message = `${seat.name} stayed single.`;
      }
      this.endTurn();
    } else if (topic === "family") {
      seat.familyPath = yes;
      this.message = yes
        ? `${seat.name} chose the family path - baby spaces now add pegs!`
        : `${seat.name} skipped the family path.`;
      this.endTurn();
    } else {
      // retireEarly
      if (yes) {
        seat.money += EARLY_RETIREMENT_BONUS;
        this.finishSeat(seat);
        this.message = `${seat.name} retired early with a ${formatMoney(EARLY_RETIREMENT_BONUS)} bonus!`;
      } else {
        this.message = `${seat.name} kept going.`;
        this.endTurn();
      }
    }
    if (this.ready) this.events.onHud?.();
  }

  /* ---------------------------------- bot ---------------------------------- */

  /** Apply a simple heuristic decision for the current bot seat. */
  botDecide(): boolean {
    const pending = this.pending;
    if (!pending) return false;
    const seat = this.seats[pending.seat] as LifeSeat;
    if (!seat || seat.kind !== "bot") return false;
    switch (pending.kind) {
      case "pathChoice": {
        const college = seat.money >= TUITION && this.rng() < 0.6;
        this.choosePath(college);
        break;
      }
      case "pickCareer": {
        let best = 0;
        pending.options.forEach((card, i) => {
          if (card.salary > (pending.options[best] as CareerCard).salary) best = i;
        });
        this.chooseCareer(best);
        break;
      }
      case "houseOffer": {
        this.buyHouse(seat.money >= pending.house.price * 1.5);
        break;
      }
      case "investPick": {
        if (seat.money >= INVEST_COST) this.chooseInvestment(seat.career?.bonusNumber ?? 7);
        else this.chooseInvestment(0);
        break;
      }
      case "graduateSpin": {
        this.spinToGraduate();
        break;
      }
      case "yesNo": {
        if (pending.topic === "married") this.answerYesNo(seat.money > 0);
        else if (pending.topic === "family") this.answerYesNo(this.rng() < 0.5);
        else {
          const mine = this.cashEstimate(seat);
          const bestOther = Math.max(
            0,
            ...this.seats.filter((s) => s !== seat && !s.finished).map((s) => this.cashEstimate(s)),
          );
          this.answerYesNo(mine >= bestOther);
        }
        break;
      }
    }
    return true;
  }

  private cashEstimate(seat: LifeSeat): number {
    return (
      seat.money -
      seat.loans * 1.2 +
      seat.houses.reduce((sum, h) => sum + h.resale, 0) +
      seat.family * 10_000
    );
  }

  /** One bot step: decide if needed, otherwise spin. Returns true if it acted. */
  botAct(): boolean {
    if (this.over) return false;
    const seat = this.current;
    if (!seat || seat.kind !== "bot") return false;
    if (this.pending) return this.botDecide();
    return this.spin() !== null;
  }

  /* --------------------------------- ending -------------------------------- */

  private finishSeat(seat: LifeSeat): void {
    seat.finished = true;
    seat.pos = RETIRE_ID;
    seat.retireOrder = this.seats.filter((s) => s.finished).length - 1;
    this.pending = null;
    if (this.over) {
      this.settle();
    } else {
      this.endTurn();
    }
  }

  private endTurn(): void {
    if (this.seats.length === 0) return;
    let next = this.turn;
    for (let i = 0; i < this.seats.length; i += 1) {
      next = (next + 1) % this.seats.length;
      if (!(this.seats[next] as LifeSeat).finished) break;
    }
    this.turn = next;
    const seat = this.seats[next] as LifeSeat;
    if (!seat.finished && !this.over && !seat.pathChosen) {
      this.message = `${seat.name} to start: choose Career or College Path!`;
    }
  }

  private settle(): void {
    if (this.settled) return;
    this.settled = true;
    const scores = this.seats.map((seat) =>
      finalScore({
        cash: seat.money,
        loans: seat.loans,
        housesResale: seat.houses.reduce((sum, h) => sum + h.resale, 0),
        family: seat.family,
        pets: seat.pets,
        retireOrder: seat.retireOrder ?? 99,
      }),
    );
    let winner = 0;
    for (let i = 1; i < scores.length; i += 1) {
      if (compareFinalScores(scores[i] as FinalScore, scores[winner] as FinalScore) < 0) winner = i;
    }
    this.message = `${(this.seats[winner] as LifeSeat).name} wins the game of life!`;
    if (this.ready) {
      this.events.onHud?.();
      this.events.onResult?.({ scores, winner, seats: this.seats });
    }
  }

  instantFinish(): void {
    const seat = this.current;
    if (!seat || this.over) return;
    this.cheated = true;
    this.pending = null;
    this.finishSeat(seat);
    if (this.ready) this.events.onHud?.();
  }
}

export { GRADUATE_STOP_ID, START_ID };
