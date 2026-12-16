/*
 * Pure The Game of Life rules: branching path graph, career/house/action
 * decks, spinner, bank math and final scoring. No Phaser, no DOM: shared by
 * the scene, the session and unit tests.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

/* --------------------------------- board ---------------------------------- */

export type SpaceType =
  | "start"
  | "careerLane"
  | "college"
  | "collegeStudy"
  | "graduateStop"
  | "payday"
  | "career"
  | "house"
  | "invest"
  | "pet"
  | "friend"
  | "baby"
  | "action"
  | "stopMarried"
  | "stopFamily"
  | "midlifeStop"
  | "retireEarlyStop"
  | "retire";

export interface LifeSpace {
  id: number;
  type: SpaceType;
  label: string;
  next: readonly number[];
}

export const START_ID = 0;
export const CAREER_LANE_ID = 1;
export const COLLEGE_ID = 2;
export const COLLEGE_STUDY_ID = 3;
export const GRADUATE_STOP_ID = 4;
export const MAIN_START_ID = 6;
export const RETIRE_ID = 63;
export const TUITION = 100_000;
export const STARTING_MONEY = 200_000;

const STOP_LABELS: Partial<Record<SpaceType, string>> = {
  stopMarried: "Get Married?",
  stopFamily: "Grow Your Family?",
  midlifeStop: "Midlife Spinout",
  retireEarlyStop: "Retire Early?",
  graduateStop: "Spin to Graduate",
};

function mainType(offset: number): SpaceType {
  if (offset === 57) return "retire";
  if (offset === 18) return "stopMarried";
  if (offset === 44) return "stopFamily";
  if (offset === 34) return "midlifeStop";
  if (offset === 52) return "retireEarlyStop";
  if (offset === 26 || offset === 38 || offset === 48) return "baby";
  const cycle: SpaceType[] = ["payday", "action", "house", "pet", "payday", "invest", "friend", "career"];
  return cycle[offset % cycle.length] as SpaceType;
}

const TYPE_LABELS: Record<SpaceType, string> = {
  start: "Start",
  careerLane: "Career Path",
  college: "College",
  collegeStudy: "College Study",
  graduateStop: "Spin to Graduate",
  payday: "Payday",
  career: "Career",
  house: "House",
  invest: "Invest",
  pet: "Pet",
  friend: "Friend",
  baby: "Baby",
  action: "Action",
  stopMarried: "Get Married?",
  stopFamily: "Grow Your Family?",
  midlifeStop: "Midlife Spinout",
  retireEarlyStop: "Retire Early?",
  retire: "Retire!",
};

/** Full graph: fork at Start (Career vs College), merging into the main path. */
export function buildBoard(): LifeSpace[] {
  const spaces: LifeSpace[] = [
    { id: START_ID, type: "start", label: "Start", next: [CAREER_LANE_ID, COLLEGE_ID] },
    { id: CAREER_LANE_ID, type: "careerLane", label: "Career Path", next: [MAIN_START_ID] },
    { id: COLLEGE_ID, type: "college", label: "College", next: [COLLEGE_STUDY_ID] },
    { id: COLLEGE_STUDY_ID, type: "collegeStudy", label: "College Study", next: [GRADUATE_STOP_ID] },
    { id: GRADUATE_STOP_ID, type: "graduateStop", label: "Spin to Graduate", next: [MAIN_START_ID] },
  ];
  for (let offset = 0; offset <= 57; offset += 1) {
    const id = MAIN_START_ID + offset;
    const type = mainType(offset);
    spaces.push({
      id,
      type,
      label: STOP_LABELS[type] ?? TYPE_LABELS[type],
      next: offset === 57 ? [] : [id + 1],
    });
  }
  return spaces;
}

export function spaceById(board: readonly LifeSpace[], id: number): LifeSpace {
  const space = board.find((s) => s.id === id);
  if (!space) throw new Error(`unknown life space ${id}`);
  return space;
}

export function isStopType(type: SpaceType): boolean {
  return (
    type === "stopMarried" ||
    type === "stopFamily" ||
    type === "midlifeStop" ||
    type === "retireEarlyStop" ||
    type === "graduateStop"
  );
}

/** Draw order for the serpentine render (branch lanes laid out in sequence). */
export const DRAW_ORDER: readonly number[] = [
  START_ID,
  CAREER_LANE_ID,
  COLLEGE_ID,
  COLLEGE_STUDY_ID,
  GRADUATE_STOP_ID,
  ...Array.from({ length: 58 }, (_, i) => MAIN_START_ID + i),
];

export function drawIndexOf(id: number): number {
  return DRAW_ORDER.indexOf(id);
}

export function cellCoord(drawIndex: number): readonly [number, number] {
  const cols = 8;
  const row = Math.floor(drawIndex / cols);
  const inRow = drawIndex % cols;
  return [row % 2 === 0 ? inRow : cols - 1 - inRow, row];
}

export const BOARD_COLS = 8;
export const BOARD_ROWS = Math.ceil(DRAW_ORDER.length / BOARD_COLS);

/* ---------------------------------- cards --------------------------------- */

export interface CareerCard {
  name: string;
  salary: number;
  bonusNumber: number;
  bonusSalary: number;
  /** True when only a college graduate can take this career. */
  collegeRequired: boolean;
}

export const CAREER_DECK: readonly CareerCard[] = [
  { name: "Chef", salary: 50_000, bonusNumber: 3, bonusSalary: 20_000, collegeRequired: false },
  { name: "Firefighter", salary: 60_000, bonusNumber: 7, bonusSalary: 20_000, collegeRequired: false },
  { name: "Mechanic", salary: 70_000, bonusNumber: 2, bonusSalary: 30_000, collegeRequired: false },
  { name: "Teacher", salary: 80_000, bonusNumber: 5, bonusSalary: 30_000, collegeRequired: false },
  { name: "Farmer", salary: 60_000, bonusNumber: 9, bonusSalary: 20_000, collegeRequired: false },
  { name: "Plumber", salary: 90_000, bonusNumber: 4, bonusSalary: 30_000, collegeRequired: false },
  { name: "Vlogger", salary: 100_000, bonusNumber: 8, bonusSalary: 40_000, collegeRequired: false },
  { name: "Pilot", salary: 110_000, bonusNumber: 6, bonusSalary: 40_000, collegeRequired: true },
  { name: "Doctor", salary: 200_000, bonusNumber: 1, bonusSalary: 50_000, collegeRequired: true },
  { name: "Engineer", salary: 150_000, bonusNumber: 10, bonusSalary: 50_000, collegeRequired: true },
  { name: "Lawyer", salary: 170_000, bonusNumber: 3, bonusSalary: 50_000, collegeRequired: true },
  { name: "Scientist", salary: 140_000, bonusNumber: 7, bonusSalary: 40_000, collegeRequired: true },
];

export function drawCareerOptions(rng: RandomFn, college: boolean): CareerCard[] {
  const pool = CAREER_DECK.filter((c) => c.collegeRequired === college);
  return shuffle(pool, rng).slice(0, 2);
}

export interface HouseCard {
  name: string;
  price: number;
  resale: number;
}

export const HOUSE_DECK: readonly HouseCard[] = [
  { name: "Tiny Hut", price: 50_000, resale: 80_000 },
  { name: "City Flat", price: 120_000, resale: 150_000 },
  { name: "Beach House", price: 220_000, resale: 300_000 },
  { name: "Family Home", price: 300_000, resale: 380_000 },
  { name: "Mountain Cabin", price: 180_000, resale: 260_000 },
  { name: "Dream Villa", price: 450_000, resale: 600_000 },
];

export type ActionEffect =
  | { kind: "gain"; amount: number }
  | { kind: "lose"; amount: number }
  | { kind: "stealFromRichest"; amount: number }
  | { kind: "bonusFromBank"; amount: number };

export interface ActionCard {
  text: string;
  effect: ActionEffect;
}

export const ACTION_DECK: readonly ActionCard[] = [
  { text: "Tax refund! Gain $50K.", effect: { kind: "gain", amount: 50_000 } },
  { text: "Car repair. Pay $40K.", effect: { kind: "lose", amount: 40_000 } },
  { text: "Found a garage sale treasure. Gain $30K.", effect: { kind: "gain", amount: 30_000 } },
  { text: "A friend lends you cash. Gain $80K.", effect: { kind: "bonusFromBank", amount: 80_000 } },
  { text: "Fender bender! Pay $60K.", effect: { kind: "lose", amount: 60_000 } },
  { text: "Borrow from the richest rival. Take $50K.", effect: { kind: "stealFromRichest", amount: 50_000 } },
  { text: "Sold old junk online. Gain $40K.", effect: { kind: "gain", amount: 40_000 } },
  { text: "Plumbing emergency. Pay $30K.", effect: { kind: "lose", amount: 30_000 } },
  { text: "Birthday money! Gain $25K.", effect: { kind: "gain", amount: 25_000 } },
  { text: "Investment slows down. Pay $20K.", effect: { kind: "lose", amount: 20_000 } },
];

/* ---------------------------------- bank ---------------------------------- */

/** Loans are issued in $20K increments; interest is settled at retirement. */
export const LOAN_STEP = 20_000;
export const LOAN_INTEREST_RATE = 0.2;
export const INVEST_COST = 10_000;
export const INVEST_PAYOUT = 20_000;
export const EARLY_RETIREMENT_BONUS = 50_000;
export const RETIREMENT_ORDER_BONUS: readonly number[] = [100_000, 75_000, 50_000, 25_000];
export const FAMILY_SCORE_VALUE = 10_000;
export const PET_SCORE_VALUE = 10_000;

export interface FinalScoreLine {
  label: string;
  amount: number;
}

export interface FinalScore {
  lines: FinalScoreLine[];
  total: number;
  family: number;
  retireOrder: number;
}

/** Score one retired player: cash - loans with interest + houses + family + order bonus. */
export function finalScore(input: {
  cash: number;
  loans: number;
  housesResale: number;
  family: number;
  pets: number;
  retireOrder: number;
}): FinalScore {
  const interest = Math.round(input.loans * LOAN_INTEREST_RATE);
  const lines: FinalScoreLine[] = [
    { label: "Cash", amount: input.cash },
    { label: "Loans + interest", amount: -(input.loans + interest) },
    { label: "Houses (sale value)", amount: input.housesResale },
    { label: "Family", amount: input.family * FAMILY_SCORE_VALUE },
    { label: "Pets & friends", amount: input.pets * PET_SCORE_VALUE },
    {
      label: "Retirement bonus",
      amount: RETIREMENT_ORDER_BONUS[input.retireOrder] ?? 0,
    },
  ];
  return {
    lines,
    total: lines.reduce((sum, line) => sum + line.amount, 0),
    family: input.family,
    retireOrder: input.retireOrder,
  };
}

/** Rank finished seats: most money, then most family, then earliest retirement. */
export function compareFinalScores(a: FinalScore, b: FinalScore): number {
  if (b.total !== a.total) return b.total - a.total;
  if (b.family !== a.family) return b.family - a.family;
  return a.retireOrder - b.retireOrder;
}

export function formatMoney(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}$${Number.isInteger(k) ? k.toLocaleString("en-US") : k.toFixed(0)}K`;
  }
  return `${sign}$${abs}`;
}
