/*
 * Selling Simulator - pure rules and simulation, ported from
 * Gaming/selling-simulator.js. No Phaser, no DOM: the Phaser scene renders
 * this state and the campaign session drives it.
 *
 * The legacy game was a real-time warung tycoon: stock the display, time the
 * wok, serve customers, make change, then spend the profit on upgrades,
 * employees and the village meta game. Every random roll goes through a
 * seeded RNG stored in the state so runs and tests stay deterministic.
 */

/* ---------------------------------- level data ---------------------------------- */

export type Weather = "Cerah" | "Berawan" | "Hujan";

export type ScriptedEventType = "big" | "blackout" | "rain" | "thief" | "shower";

export interface ScriptedEvent {
  atMin: number;
  type: ScriptedEventType;
}

export interface LevelStart {
  money: number;
  rep: number;
  energy: number;
  stockMul: number;
  ingMul: number;
}

export interface LevelMods {
  spawnMul: number;
  patienceMul: number;
  priceMul: number;
}

/** One campaign day. Plain serialisable data (see levels.ts). */
export interface SellingLevelData {
  name: string;
  target: { profit: number; served: number };
  time: { open: number; close: number };
  weather: Weather;
  start: LevelStart;
  mod: LevelMods;
  events: ScriptedEvent[];
  endless?: boolean;
}

/* ------------------------------------ constants ----------------------------------- */

export const TIME_RATE = 4; // game minutes per real second at x1
export const OPEN_AT = 6 * 60;
export const CLOSE_AT = 22 * 60;
export const TRAY_MAX = 8;
export const ING_CAP = 24;
export const DENOMS = [500, 1000, 2000, 5000, 10000, 20000, 50000] as const;
export const WEEKDAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"] as const;

export interface Season {
  name: string;
  icon: string;
  rain: number;
}

export const SEASONS: readonly Season[] = [
  { name: "Musim Panas", icon: "☀️", rain: 0.08 },
  { name: "Musim Cerah", icon: "🌤️", rain: 0.25 },
  { name: "Musim Hujan", icon: "🌧️", rain: 0.62 },
];

export interface IngredientDef {
  name: string;
  emoji: string;
  base: number;
}

export const INGREDIENTS: Record<string, IngredientDef> = {
  beras: { name: "Beras", emoji: "🍚", base: 9000 },
  ayam: { name: "Ayam", emoji: "🍗", base: 14000 },
  telur: { name: "Telur", emoji: "🥚", base: 6000 },
  tempe: { name: "Tempe", emoji: "🟫", base: 5000 },
  kangkung: { name: "Kangkung", emoji: "🥬", base: 4000 },
  kentang: { name: "Kentang", emoji: "🥔", base: 6000 },
  cabai: { name: "Cabai", emoji: "🌶️", base: 5000 },
  sayur: { name: "Sayur segar", emoji: "🥗", base: 4000 },
  krupuk: { name: "Krupuk", emoji: "🍘", base: 3000 },
  minyak: { name: "Minyak", emoji: "🌻", base: 8000 },
  ikan: { name: "Ikan", emoji: "🐟", base: 10000 },
};

export const ING_IDS = Object.keys(INGREDIENTS);

/** Starting ingredient units, in ING_IDS order (legacy table). */
const START_ING: readonly number[] = [5, 3, 3, 3, 3, 3, 3, 3, 4, 5, 2];

export interface MenuItem {
  id: string;
  name: string;
  emoji: string;
  price: number;
  ing: string;
  out: number;
  fry: boolean;
}

export const MENU: readonly MenuItem[] = [
  { id: "nasi", name: "Nasi Putih", emoji: "🍚", price: 3000, ing: "beras", out: 5, fry: false },
  { id: "ayam", name: "Ayam Goreng", emoji: "🍗", price: 8000, ing: "ayam", out: 2, fry: true },
  { id: "ikan", name: "Ikan Bakar", emoji: "🐟", price: 10000, ing: "ikan", out: 1, fry: true },
  { id: "telur", name: "Telur Ceplok", emoji: "🍳", price: 4000, ing: "telur", out: 2, fry: true },
  { id: "tempe", name: "Orek Tempe", emoji: "🟫", price: 3000, ing: "tempe", out: 4, fry: false },
  { id: "kangkung", name: "Tumis Kangkung", emoji: "🥬", price: 3000, ing: "kangkung", out: 4, fry: false },
  { id: "kentang", name: "Balado Kentang", emoji: "🥔", price: 4000, ing: "kentang", out: 4, fry: false },
  { id: "merah", name: "Sambal Merah", emoji: "🌶️", price: 1000, ing: "cabai", out: 5, fry: false },
  { id: "ijo", name: "Sambal Ijo", emoji: "🫑", price: 1000, ing: "cabai", out: 5, fry: false },
  { id: "lalapan", name: "Lalapan", emoji: "🥗", price: 1000, ing: "sayur", out: 4, fry: false },
  { id: "krupuk", name: "Kerupuk", emoji: "🍘", price: 1000, ing: "krupuk", out: 6, fry: false },
];

export const MENU_MAP: Record<string, MenuItem> = {};
for (const item of MENU) MENU_MAP[item.id] = item;

export const MAIN_IDS = ["ayam", "ikan", "telur", "tempe", "kangkung", "kentang"];
export const EXTRA_IDS = ["merah", "ijo", "lalapan", "krupuk"];
export const CUSTOMER_NAMES = [
  "Pak Damar",
  "Bu Siti",
  "Kang Jamal",
  "Mbak Yanti",
  "Pak RT",
  "Ustaz Fadhli",
  "Ibu Sumi",
  "Bang Jaya",
  "Nia",
  "Ucup",
  "Teh Nisa",
  "Mang Ujang",
];
export const EMP_NAMES = ["Budi", "Sari", "Agus", "Dewi", "Rian", "Fitri", "Joko", "Lina", "Hendra", "Maya"];

export interface UpgradeDef {
  id: string;
  name: string;
  icon: string;
  cost: number;
  lv: number;
  desc: string;
}

export const UPGRADES: readonly UpgradeDef[] = [
  { id: "kipas", name: "Kipas Angin", icon: "🌀", cost: 90000, lv: 1, desc: "Pelanggan 15% lebih sabar" },
  { id: "radio", name: "Radio Dangdut", icon: "📻", cost: 120000, lv: 1, desc: "Pelanggan datang lebih sering" },
  { id: "rak2", name: "Rak Tambahan", icon: "🗄️", cost: 180000, lv: 2, desc: "Kapasitas stok etalase +4/menu" },
  { id: "etalase", name: "Etalase Kaca", icon: "🪟", cost: 260000, lv: 2, desc: "Pelanggan 20% lebih sabar" },
  { id: "lampu", name: "Lampu Neon", icon: "💡", cost: 160000, lv: 3, desc: "Malam tetap ramai" },
  { id: "qris", name: "QRIS", icon: "🔳", cost: 240000, lv: 3, desc: "50% bayar QRIS, tanpa kembalian" },
  { id: "teras", name: "Teras & Tenda", icon: "⛺", cost: 380000, lv: 4, desc: "Pelanggan lebih sabar + promo efektif" },
  { id: "cctv", name: "CCTV", icon: "📹", cost: 300000, lv: 4, desc: "Mencegah maling stok" },
  { id: "wifi", name: "WiFi Gratis", icon: "📶", cost: 450000, lv: 5, desc: "Pelanggan makin ramai & sabar" },
  { id: "gudang", name: "Gudang Belakang", icon: "🏚️", cost: 520000, lv: 6, desc: "Kapasitas stok etalase +8/menu" },
];

export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  check: (state: SellingState) => boolean;
}

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  { id: "first", name: "Penjualan Pertama", icon: "🎉", check: (s) => s.stats.served >= 1 },
  { id: "s50", name: "50 Pelanggan", icon: "🛒", check: (s) => s.stats.served >= 50 },
  { id: "s200", name: "200 Pelanggan", icon: "🏅", check: (s) => s.stats.served >= 200 },
  { id: "m1", name: "Omzet Rp1 Juta", icon: "💰", check: (s) => s.stats.earned >= 1e6 },
  { id: "m10", name: "Omzet Rp10 Juta", icon: "💎", check: (s) => s.stats.earned >= 1e7 },
  { id: "l5", name: "Warung Level 5", icon: "🏪", check: (s) => s.level >= 5 },
  { id: "l10", name: "Boss Kampung", icon: "👑", check: (s) => s.level >= 10 },
  { id: "e1", name: "Karyawan Pertama", icon: "🧑‍💼", check: (s) => s.employees.length >= 1 },
  { id: "upg5", name: "5 Upgrade", icon: "🏗️", check: (s) => Object.keys(s.upgrades).length >= 5 },
  { id: "rep5", name: "Reputasi 5 Bintang", icon: "⭐", check: (s) => s.rep >= 98 },
  { id: "chg15", name: "15 Kembalian Sempurna", icon: "💵", check: (s) => s.stats.changePerfect >= 15 },
  { id: "kas5", name: "5 Kasbon Dilunasi", icon: "📒", check: (s) => s.stats.kasbonPaid >= 5 },
  { id: "loan1", name: "Pinjaman Lunas", icon: "🏦", check: (s) => s.stats.loansPaid >= 1 },
  { id: "thr1", name: "THR Lebaran", icon: "🌙", check: (s) => s.stats.thrGot >= 1 },
  { id: "promo5", name: "5x Promosi", icon: "📣", check: (s) => s.stats.promos >= 5 },
  { id: "fish1", name: "Tangkapan Pertama", icon: "🎣", check: (s) => s.stats.fishCaught >= 1 },
  { id: "fish12", name: "Fishdex 12 Ikan", icon: "🐟", check: (s) => Object.keys(s.fishdex).length >= 12 },
  { id: "job5", name: "5 Kerja Sampingan", icon: "💪", check: (s) => s.stats.jobsDone >= 5 },
  { id: "fest1", name: "Juara Festival", icon: "🎪", check: (s) => s.stats.festWins >= 1 },
  { id: "story1", name: "Cerita Warga", icon: "📖", check: (s) => s.stats.storiesSeen >= 1 },
  { id: "wish5", name: "5 Wishlist Terpenuhi", icon: "💖", check: (s) => s.stats.wishesDone >= 5 },
];

export interface Villager {
  id: string;
  name: string;
  icon: string;
  fav: string;
  job: string | null;
  bday: number;
  spot: string;
}

export const VILLAGERS: readonly Villager[] = [
  { id: "damar", name: "Pak Damar", icon: "👨‍🌾", fav: "ayam", job: "galon", bday: 5, spot: "rumah-damar" },
  { id: "siti", name: "Bu Siti", icon: "🧕", fav: "tempe", job: "panen", bday: 12, spot: "sawah" },
  { id: "jamal", name: "Mas Jamal", icon: "🧑", fav: "ikan", job: null, bday: 19, spot: "kolam" },
  { id: "rt", name: "Bu RT", icon: "👩", fav: "kentang", job: null, bday: 23, spot: "rumah-rt" },
  { id: "ustaz", name: "Pak Ustaz", icon: "👳", fav: "telur", job: null, bday: 8, spot: "masjid" },
];

export interface StoryReward {
  rep?: number;
  money?: number;
  rodDisc?: boolean;
  upgDisc?: boolean;
}

export interface Story {
  req: number;
  text: string;
  reward: StoryReward;
  rewardText: string;
}

export const STORIES: Record<string, Story[]> = {
  damar: [
    { req: 25, text: "Dulu Bapak jual galon pakai sepeda tua. Tetangga patungan belikan sepeda baru. Jujur itu berkah.", reward: { rep: 5 }, rewardText: "+5 reputasi" },
    { req: 60, text: "Bapak titip resep ayam bakar keluarga. Pakai baik-baik ya!", reward: { money: 30000 }, rewardText: "+Rp30.000" },
  ],
  siti: [
    { req: 25, text: "Ibu dulu masak kolak subuh-subuh untuk dijual. Capek tapi bahagia.", reward: { rep: 5 }, rewardText: "+5 reputasi" },
    { req: 60, text: "Ini sedikit tabungan Ibu untuk modalmu.", reward: { money: 30000 }, rewardText: "+Rp30.000" },
  ],
  jamal: [
    { req: 25, text: "Kata kakekku, ada ikan langka di kolam saat hujan malam.", reward: { rep: 5 }, rewardText: "+5 reputasi" },
    { req: 60, text: "Sebut namaku, dapat diskon joran! (sudah kubilang ke penjual)", reward: { rodDisc: true }, rewardText: "Diskon joran 25%" },
  ],
  rt: [
    { req: 25, text: "Sejak warungmu ramai, kampung jadi hidup lagi.", reward: { rep: 5 }, rewardText: "+5 reputasi" },
    { req: 60, text: "Ibu urus diskon upgrade dari kas desa.", reward: { upgDisc: true }, rewardText: "Diskon upgrade 10%" },
  ],
  ustaz: [
    { req: 25, text: "Rezeki berkah dari kejujuran dan kerja keras.", reward: { rep: 5 }, rewardText: "+5 reputasi" },
    { req: 60, text: "Doa jamaah menyertai usahamu.", reward: { rep: 10 }, rewardText: "+10 reputasi" },
  ],
};

export interface RodDef {
  name: string;
  cost: number;
}

export const RODS: readonly RodDef[] = [
  { name: "Joran Bambu", cost: 0 },
  { name: "Joran Fiber", cost: 100000 },
  { name: "Joran Carbon", cost: 250000 },
];

export interface FishDef {
  id: string;
  name: string;
  icon: string;
  value: number;
  w: number;
  rod: number;
  time?: "day" | "night";
  weather?: "rain" | "sun";
}

export const FISH: readonly FishDef[] = [
  { id: "lele", name: "Lele", icon: "🐟", value: 4000, w: 26, rod: 0 },
  { id: "nila", name: "Nila", icon: "🐟", value: 5000, w: 22, rod: 0 },
  { id: "mas", name: "Ikan Mas", icon: "🐠", value: 7000, w: 18, rod: 0 },
  { id: "mujair", name: "Mujair", icon: "🐟", value: 6000, w: 18, rod: 0, time: "day" },
  { id: "udang", name: "Udang", icon: "🦐", value: 8000, w: 14, rod: 0 },
  { id: "gabus", name: "Gabus", icon: "🐟", value: 11000, w: 10, rod: 1, weather: "rain" },
  { id: "patin", name: "Patin", icon: "🐟", value: 10000, w: 12, rod: 1 },
  { id: "gurame", name: "Gurame", icon: "🐠", value: 12000, w: 10, rod: 1 },
  { id: "kepiting", name: "Kepiting", icon: "🦀", value: 15000, w: 8, rod: 2 },
  { id: "bawal", name: "Bawal", icon: "🐡", value: 14000, w: 8, rod: 2 },
  { id: "koi", name: "Ikan Koi", icon: "🎏", value: 60000, w: 3, rod: 2, weather: "rain" },
  { id: "arwana", name: "Arwana", icon: "🐉", value: 80000, w: 2, rod: 2, time: "night" },
];

export interface JobDef {
  name: string;
  icon: string;
  goal: number;
  time: number;
  pay: number;
  en: number;
  desc: string;
}

export const JOBS: Record<string, JobDef> = {
  galon: { name: "Antar Galon", icon: "🪣", goal: 12, time: 7, pay: 25000, en: 15, desc: "Ketuk cepat untuk antar galon!" },
  panen: { name: "Bantu Panen Padi", icon: "🌾", goal: 15, time: 8, pay: 30000, en: 18, desc: "Ketuk cepat untuk panen!" },
  bakti: { name: "Kerja Bakti", icon: "🧹", goal: 18, time: 8, pay: 40000, en: 20, desc: "Kerja bakti desa! Upah 2x di tgl 17." },
};

export interface QuizQuestion {
  q: string;
  a: string[];
  c: number;
}

export const QUIZ: readonly QuizQuestion[] = [
  { q: "Ibukota Indonesia?", a: ["Bandung", "Jakarta", "Surabaya", "Medan"], c: 1 },
  { q: "1 kilogram = ... gram", a: ["10", "100", "1000", "10000"], c: 2 },
  { q: "Hewan berkaki empat?", a: ["Ayam", "Bebek", "Kambing", "Angsa"], c: 2 },
  { q: "Bahan utama tempe?", a: ["Kedelai", "Beras", "Jagung", "Gandum"], c: 0 },
  { q: "5 x 12 = ...", a: ["50", "55", "60", "65"], c: 2 },
  { q: "Ikan bernapas dengan...", a: ["Paru-paru", "Insang", "Kulit", "Sayap"], c: 1 },
  { q: "Warna bendera Indonesia?", a: ["Merah Putih", "Putih Merah", "Merah Biru", "Hijau Putih"], c: 0 },
  { q: "20 ribu + 35 ribu = ...", a: ["45 ribu", "50 ribu", "55 ribu", "65 ribu"], c: 2 },
];

export const PHONE_APPS = [
  ["home", "🏠", "Home"],
  ["belanja", "🛒", "Belanja"],
  ["harga", "🏷️", "Harga"],
  ["upgrade", "🏗️", "Upgrade"],
  ["dompet", "👛", "Dompet"],
  ["kas", "📊", "Buku Kas"],
  ["misi", "🎯", "Misi"],
  ["hutang", "📒", "Hutang"],
  ["kontak", "👥", "Kontak"],
  ["wishlist", "💖", "Wishlist"],
  ["ulasan", "⭐", "Ulasan"],
  ["kalender", "📅", "Kalender"],
  ["prestasi", "🏆", "Prestasi"],
  ["peringkat", "📈", "Peringkat"],
  ["panduan", "📖", "Panduan"],
] as const;

export type PhoneApp = (typeof PHONE_APPS)[number][0];

/* ------------------------------------- state -------------------------------------- */

export interface Note {
  kind: string;
  text?: string;
  total?: number;
  quality?: number;
  name?: string;
  good?: boolean;
  tip?: number;
}

export interface Customer {
  name: string;
  items: string[];
  bungkus: boolean;
  patience: number;
  big: boolean;
}

export interface Frying {
  id: string;
  t: number;
}

export interface ChangeState {
  total: number;
  bill: number;
  due: number;
  given: number;
  left: number;
  span: number;
  name: string;
}

export interface Pack {
  sig: string;
  items: string[];
  count: number;
  value: number;
}

export interface KasEntry {
  d: number;
  t: string;
  l: string;
  a: number;
}

export interface Review {
  n: string;
  s: number;
  t: string;
  d: number;
}

export interface Hutang {
  n: string;
  amt: number;
  d: number;
  late: boolean;
}

export interface Loan {
  amt: number;
  due: number;
}

export interface Stats {
  served: number;
  earned: number;
  spent: number;
  restocked: number;
  changePerfect: number;
  kasbonPaid: number;
  loansPaid: number;
  thrGot: number;
  promos: number;
  reviews: number;
  jobs: number;
  fishCaught: number;
  jobsDone: number;
  festWins: number;
  storiesSeen: number;
  wishesDone: number;
}

export interface Wish {
  v: string;
  id: string;
}

export type MiniType =
  | "fish"
  | "job"
  | "quiz"
  | "fest"
  | "festQuiz"
  | "jobpick"
  | "festpick"
  | "bank"
  | "rumah"
  | "masjid";

export interface MiniState {
  type: MiniType;
  phase?: "idle" | "wait" | "bite";
  msg?: string;
  biteT?: number;
  hookT?: number;
  id?: string;
  taps?: number;
  left?: number;
  goal?: number;
  done?: boolean;
  qs?: QuizQuestion[];
  qi?: number;
  score?: number;
  answered?: boolean;
  lastPick?: number;
  correct?: boolean;
  kind?: string;
  jobs?: string[];
}

export type Phase = "between" | "prep" | "cook" | "fry" | "change" | "dayend";
export type ViewMode = "warung" | "desa";

export interface Perks {
  rodDisc?: boolean;
  upgDisc?: boolean;
}

export interface CheatFlags {
  perfect: boolean;
  patient: boolean;
  noChange: boolean;
}

export interface SellingState {
  /** Seeded RNG state (uint32). */
  rng: number;
  /** Bumped on structural changes so the view knows when to rebuild. */
  rev: number;
  day: number;
  levelIndex: number;
  levelData: SellingLevelData;
  levelName: string;
  levelEndless: boolean;
  time: number;
  weather: Weather;
  money: number;
  rep: number;
  energy: number;
  level: number;
  markup: number;
  speed: number;
  muted: boolean;
  changeGame: boolean;
  best: number;
  served: number;
  earned: number;
  dayEarned: number;
  daySpent: number;
  dayServed: number;
  stock: Record<string, number>;
  ing: Record<string, number>;
  packs: Pack[];
  upgrades: Record<string, number>;
  employees: string[];
  stats: Stats;
  kas: KasEntry[];
  reviews: Review[];
  ach: string[];
  hutang: Hutang[];
  loan: Loan;
  promoT: number;
  promoCd: number;
  blackoutT: number;
  showerT: number;
  nextBig: boolean;
  thrYear: number;
  pasarBought: Record<string, number>;
  customer: Customer | null;
  plate: string[];
  phase: Phase;
  frying: Frying | null;
  change: ChangeState | null;
  spawnIn: number;
  last: Note;
  over: boolean;
  early: boolean;
  view: ViewMode;
  phoneOpen: boolean;
  phoneApp: string;
  phonePage: number;
  perks: Perks;
  affinity: Record<string, number>;
  stories: Record<string, number>;
  wishes: Wish[];
  fish: string[];
  rod: number;
  fishdex: Record<string, number>;
  jobDay: Record<string, number>;
  quizDay: number;
  gameDay: Record<string, number>;
  festWins: number;
  mini: MiniState | null;
  prayedDay: number;
  sedekahDay: number;
  _evDone: Record<string, boolean>;
  markerT: number;
  markerDir: number;
  empT: number;
  lastHour: number;
  achT: number;
  cheat: CheatFlags;
  cheated: boolean;
}

/* ----------------------------------- utilities ----------------------------------- */

export function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Legacy deterministic hash used by the level generator. */
export function seed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** mulberry32 step; mutates the state seed and returns 0..1. */
export function nextRandom(state: SellingState): number {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randInt(state: SellingState, a: number, b: number): number {
  return a + Math.floor(nextRandom(state) * (b - a + 1));
}

export function pick<T>(state: SellingState, values: readonly T[]): T {
  if (values.length === 0) throw new Error("pick() from empty list");
  const value = values[Math.min(values.length - 1, Math.floor(nextRandom(state) * values.length))];
  if (value === undefined) throw new Error("pick() missed");
  return value;
}

export function shuffle<T>(state: SellingState, values: readonly T[]): T[] {
  const out = values.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    const a = out[i];
    const b = out[j];
    if (a !== undefined && b !== undefined) {
      out[i] = b;
      out[j] = a;
    }
  }
  return out;
}

export function fmt(value: number): string {
  return "Rp" + fmtN(value);
}

export function fmtN(value: number): string {
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

export function clockStr(min: number): string {
  const h = Math.floor(min / 60) % 24;
  const m = Math.floor(min % 60);
  return String(h).padStart(2, "0") + ":" + String(m).padStart(2, "0");
}

export interface DayInfo {
  wd: number;
  dom: number;
  seasonIdx: number;
  year: number;
}

export function dayInfo(day: number): DayInfo {
  const d = Math.max(1, Math.floor(day));
  return { wd: (d - 1) % 7, dom: ((d - 1) % 28) + 1, seasonIdx: Math.floor(((d - 1) % 84) / 28), year: Math.floor((d - 1) / 84) + 1 };
}

export function seasonOf(day: number): Season {
  return SEASONS[dayInfo(day).seasonIdx] ?? SEASONS[0] ?? { name: "Musim", icon: "🌤️", rain: 0.2 };
}

export function isRamadan(day: number): boolean {
  return dayInfo(day).seasonIdx === 2;
}

export function isLebaran(day: number): boolean {
  return dayInfo(day).year > 1 && ((day - 1) % 84) + 1 <= 2;
}

export function weekNum(day: number): number {
  return Math.floor((day - 1) / 7) + 1;
}

export function partOfDay(state: SellingState): string {
  const h = state.time / 60;
  return h < 11 ? "Pagi" : h < 15 ? "Siang" : h < 19 ? "Sore" : "Malam";
}

/* ---------------------------------- level / state -------------------------------- */

function freshStats(): Stats {
  return {
    served: 0,
    earned: 0,
    spent: 0,
    restocked: 0,
    changePerfect: 0,
    kasbonPaid: 0,
    loansPaid: 0,
    thrGot: 0,
    promos: 0,
    reviews: 0,
    jobs: 0,
    fishCaught: 0,
    jobsDone: 0,
    festWins: 0,
    storiesSeen: 0,
    wishesDone: 0,
  };
}

function bump(state: SellingState): void {
  state.rev += 1;
}

export function cloneLevel(level: SellingLevelData): SellingLevelData {
  return {
    name: level.name,
    target: { ...level.target },
    time: { ...level.time },
    weather: level.weather,
    start: { ...level.start },
    mod: { ...level.mod },
    events: level.events.map((event) => ({ ...event })),
    endless: level.endless,
  };
}

export function applyLevelToState(
  state: SellingState,
  level: SellingLevelData,
  day: number,
  options: { fresh?: boolean } = {},
): void {
  state.day = day;
  state.levelIndex = day;
  state.levelData = cloneLevel(level);
  state.levelName = level.name;
  state.levelEndless = Boolean(level.endless) || day > 100;
  state.weather = level.weather;
  state.time = level.time.open > 0 ? level.time.open : 7 * 60;
  state.energy = 100;
  state.dayEarned = 0;
  state.daySpent = 0;
  state.dayServed = 0;
  state.promoT = 0;
  state.promoCd = 0;
  state.blackoutT = 0;
  state.showerT = 0;
  state.nextBig = false;
  state.customer = null;
  state.plate = [];
  state.frying = null;
  state.change = null;
  state.phase = "between";
  state.spawnIn = 1.6;
  state.over = false;
  state.early = false;
  state._evDone = {};
  state.markerT = 0;
  state.markerDir = 1;
  state.empT = 0;
  state.lastHour = -1;

  const start = level.start;
  if (options.fresh) {
    if (typeof start.money === "number" && start.money > 0) state.money = start.money;
    if (typeof start.rep === "number" && start.rep > 0) state.rep = start.rep;
    if (typeof start.energy === "number") state.energy = start.energy;
    const stockMul = start.stockMul || 1;
    const ingMul = start.ingMul || 1;
    for (const item of MENU) {
      const base = item.id === "nasi" ? 6 : item.fry ? 2 : 3;
      state.stock[item.id] = Math.max(1, Math.round(base * stockMul));
    }
    ING_IDS.forEach((id, index) => {
      const base = START_ING[index] ?? 2;
      state.ing[id] = Math.max(1, Math.round(base * ingMul));
    });
  } else {
    const stockMul = start.stockMul || 1;
    const ingMul = start.ingMul || 1;
    if (stockMul !== 1) {
      for (const item of MENU) {
        const base = item.id === "nasi" ? 6 : item.fry ? 2 : 3;
        state.stock[item.id] = Math.max(state.stock[item.id] ?? 0, Math.round(base * stockMul));
      }
    }
    if (ingMul !== 1) {
      ING_IDS.forEach((id, index) => {
        const base = START_ING[index] ?? 2;
        state.ing[id] = Math.max(state.ing[id] ?? 0, Math.round(base * ingMul));
      });
    }
  }
  bump(state);
}

export function createInitialState(level: SellingLevelData, index: number, seedValue = index * 7919 + 13): SellingState {
  const stock: Record<string, number> = {};
  for (const item of MENU) stock[item.id] = item.id === "nasi" ? 6 : item.fry ? 2 : 3;
  const ing: Record<string, number> = {};
  ING_IDS.forEach((id, i) => {
    ing[id] = START_ING[i] ?? 2;
  });
  const state: SellingState = {
    rng: (seedValue >>> 0) || 1,
    rev: 0,
    day: 1,
    levelIndex: index,
    levelData: cloneLevel(level),
    levelName: level.name,
    levelEndless: false,
    time: 7 * 60,
    weather: level.weather,
    money: 300000,
    rep: 50,
    energy: 100,
    level: 1,
    markup: 100,
    speed: 1,
    muted: false,
    changeGame: true,
    best: 0,
    served: 0,
    earned: 0,
    dayEarned: 0,
    daySpent: 0,
    dayServed: 0,
    stock,
    ing,
    packs: [],
    upgrades: {},
    employees: [],
    stats: freshStats(),
    kas: [],
    reviews: [],
    ach: [],
    hutang: [],
    loan: { amt: 0, due: 0 },
    promoT: 0,
    promoCd: 0,
    blackoutT: 0,
    showerT: 0,
    nextBig: false,
    thrYear: 0,
    pasarBought: {},
    customer: null,
    plate: [],
    phase: "between",
    frying: null,
    change: null,
    spawnIn: 1.6,
    last: { kind: "open" },
    over: false,
    early: false,
    view: "warung",
    phoneOpen: false,
    phoneApp: "home",
    phonePage: 0,
    perks: {},
    affinity: { damar: 5, siti: 5, jamal: 5, rt: 5, ustaz: 5 },
    stories: {},
    wishes: [],
    fish: [],
    rod: 0,
    fishdex: {},
    jobDay: {},
    quizDay: 0,
    gameDay: {},
    festWins: 0,
    mini: null,
    prayedDay: 0,
    sedekahDay: 0,
    _evDone: {},
    markerT: 0,
    markerDir: 1,
    empT: 0,
    lastHour: -1,
    achT: 0,
    cheat: { perfect: false, patient: false, noChange: false },
    cheated: false,
  };
  applyLevelToState(state, level, index, { fresh: true });
  generateWishes(state);
  return state;
}

/** Starts the next campaign day on the same tycoon state (carry-over). */
export function beginDay(state: SellingState, level: SellingLevelData, day: number): void {
  applyLevelToState(state, level, day, { fresh: false });
  state.cheated = false;
  const info = dayInfo(day);
  if (isLebaran(day) && state.thrYear < info.year) {
    state.thrYear = info.year;
    const thr = 100000 * state.level;
    gainMoney(state, thr, "THR Idul Fitri");
    state.stats.thrGot += 1;
  }
  state.jobDay = {};
  state.quizDay = 0;
  state.gameDay = {};
  generateWishes(state);
  const tag = day > 100 ? " [ENDLESS]" : day === 100 ? " [FINAL]" : "";
  setNote(
    state,
    "newday",
    `Hari ${day}${tag}: ${level.name} (${WEEKDAYS[dayInfo(day).wd] ?? "-"}). Target ${fmt(level.target.profit)} · Cuaca: ${state.weather}.`,
  );
}

/* --------------------------------- derived values -------------------------------- */

export function dailyTarget(state: SellingState): number {
  return state.levelData.target.profit;
}

export function dailyServeTarget(state: SellingState): number {
  return state.levelData.target.served;
}

export function stockCap(state: SellingState, id: string): number {
  void id;
  return (
    8 + (state.level - 1) * 2 + (state.upgrades.rak2 ? 4 : 0) + (state.upgrades.gudang ? 8 : 0)
  );
}

export function stars(state: SellingState): number {
  return clamp(Math.round(state.rep / 20), 0, 5);
}

export function rollWeather(day: number): Weather {
  const info = dayInfo(day);
  const r = seed(day * 17 + 3);
  const rain = SEASONS[info.seasonIdx]?.rain ?? 0.2;
  if (r < rain) return "Hujan";
  if (r < rain + 0.25) return "Berawan";
  return "Cerah";
}

export function ingPrice(state: SellingState, id: string): number {
  const def = INGREDIENTS[id];
  if (!def) return 0;
  const m0 = 0.85 + seed(weekNum(state.day) * 131 + ING_IDS.indexOf(id) * 7) * 0.35;
  const m = m0 * (dayInfo(state.day).wd === 6 ? 0.9 : 1);
  return Math.max(50, Math.round((def.base * m) / 50) * 50);
}

export function menuSellPrice(state: SellingState, id: string): number {
  const item = MENU_MAP[id];
  if (!item) return 0;
  const pm = state.levelData.mod.priceMul || 1;
  return Math.max(50, Math.round((item.price * (state.markup / 100) * pm) / 50) * 50);
}

export function upgCost(state: SellingState, upgrade: UpgradeDef): number {
  return Math.round(upgrade.cost * (state.perks.upgDisc ? 0.9 : 1));
}

export function patienceMult(state: SellingState): number {
  let m = 1;
  if (state.upgrades.kipas) m *= 1.15;
  if (state.upgrades.etalase) m *= 1.2;
  if (state.upgrades.wifi) m *= 1.1;
  if (state.upgrades.teras) m *= 1.05;
  if (state.weather === "Hujan" || state.showerT > 0) m *= 1.2;
  else if (state.weather === "Berawan") m *= 1.05;
  if (state.energy < 15) m *= 0.8;
  if (state.rep >= 75) m *= 1.1;
  m *= 1 / (0.55 + (0.45 * state.markup) / 100);
  m *= state.levelData.mod.patienceMul || 1;
  return m;
}

export function spawnInterval(state: SellingState): number {
  let iv = 8.5 - state.rep / 18 - state.level * 0.15;
  if (state.upgrades.radio) iv -= 0.7;
  if (state.upgrades.wifi) iv -= 0.8;
  if (state.weather === "Hujan") iv *= 1.25;
  if (state.blackoutT > 0) iv *= 1.8;
  if (state.promoT > 0) iv *= 0.45;
  if (isLebaran(state.day)) iv *= 0.55;
  if (isRamadan(state.day)) {
    const h = state.time / 60;
    if (h >= 16 && h < 19) iv *= 0.55;
    else if (h < 16) iv *= 1.5;
  }
  iv *= 0.8 + ((state.markup - 100) / 100) * 1.1;
  iv *= state.levelData.mod.spawnMul || 1;
  return clamp(iv, 2.2, 14);
}

export function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.slice().sort().join(",") === b.slice().sort().join(",");
}

export function orderText(items: readonly string[]): string {
  const names = items.map((id) => MENU_MAP[id]?.name ?? id);
  if (names.length === 0) return "";
  if (names.length === 1) return names[0] ?? "";
  return names.slice(0, -1).join(", ") + " sama " + (names[names.length - 1] ?? "");
}

export interface DishQuality {
  quality: number;
  ing: number;
  timing: number;
}

export function dishQuality(order: readonly string[], plate: readonly string[], pos: number): DishQuality {
  const counts: Record<string, number> = {};
  order.forEach((id) => {
    counts[id] = (counts[id] ?? 0) + 1;
  });
  let matched = 0;
  let extra = 0;
  plate.forEach((id) => {
    if ((counts[id] ?? 0) > 0) {
      counts[id] = (counts[id] ?? 0) - 1;
      matched += 1;
    } else extra += 1;
  });
  const ing = clamp(Math.round((matched / Math.max(1, order.length)) * 100 - extra * 15), 0, 100);
  const timing = clamp(Math.round(100 - Math.abs(pos - 0.5) * 200), 0, 100);
  return { quality: Math.round(ing * 0.5 + timing * 0.5), ing, timing };
}

export interface Mission {
  icon: string;
  label: string;
  cur: number;
  tgt: number;
}

export function levelMissions(state: SellingState): Mission[] {
  const level = state.level;
  const serveT = 2 * level * level + 8 * level;
  const earnT = 120000 * level * level;
  const restockT = 5 * level * level + 25 * level;
  const upgT = level;
  const specials: Mission[] = [
    { icon: "⭐", label: "Reputasi 55", cur: state.rep, tgt: 55 },
    { icon: "🧑‍💼", label: "Rekrut 1 karyawan", cur: state.employees.length, tgt: 1 },
    { icon: "📣", label: "Promosi 2 kali", cur: state.stats.promos, tgt: 2 },
    { icon: "💵", label: "5 kembalian sempurna", cur: state.stats.changePerfect, tgt: 5 },
    { icon: "📒", label: "2 kasbon dilunasi", cur: state.stats.kasbonPaid, tgt: 2 },
    { icon: "⭐", label: "10 ulasan pelanggan", cur: state.stats.reviews, tgt: 10 },
    { icon: "🏗️", label: "Punya 6 upgrade", cur: Object.keys(state.upgrades).length, tgt: 6 },
    { icon: "💰", label: "Omzet Rp3.000.000", cur: state.stats.earned, tgt: 3000000 },
    { icon: "👥", label: "3 karyawan", cur: state.employees.length, tgt: 3 },
    { icon: "👑", label: "Layani 320 pelanggan", cur: state.stats.served, tgt: 320 },
  ];
  const special = specials[Math.min(level - 1, specials.length - 1)] ?? specials[0];
  return [
    { icon: "🛒", label: `Layani ${serveT} pelanggan`, cur: state.stats.served, tgt: serveT },
    { icon: "💰", label: `Raih omzet ${fmt(earnT)}`, cur: state.stats.earned, tgt: earnT },
    { icon: "📦", label: `Restok ${restockT} unit`, cur: state.stats.restocked, tgt: restockT },
    { icon: "🔧", label: `Miliki ${upgT} upgrade`, cur: Object.keys(state.upgrades).length, tgt: upgT },
    ...(special ? [special] : []),
  ];
}

export function levelReady(state: SellingState): boolean {
  return state.level < 10 && levelMissions(state).every((m) => m.cur >= m.tgt);
}

export function doLevelUp(state: SellingState): void {
  if (!levelReady(state)) return;
  state.level += 1;
  const bonus = 25000 * state.level;
  gainMoney(state, bonus, "Bonus naik level");
  setNote(state, "levelup", `Naik Level ${state.level}! Bonus ${fmt(bonus)}`);
}

export function addReview(state: SellingState, name: string, good: boolean): void {
  const starsN = clamp(good ? (state.rep >= 80 ? 5 : 4) : 2, 1, 5);
  const txt = good
    ? pick(state, ["Puas banget!", "Cepat & ramah.", "Makanannya enak.", "Harga pas."])
    : pick(state, ["Lama banget…", "Stoknya habis.", "Kurang puas."]);
  state.reviews.unshift({ n: name, s: starsN, t: txt, d: state.day });
  if (state.reviews.length > 30) state.reviews.pop();
  state.stats.reviews += 1;
}

export function checkAchievements(state: SellingState): void {
  let got = false;
  for (const achievement of ACHIEVEMENTS) {
    if (!state.ach.includes(achievement.id) && achievement.check(state)) {
      state.ach.push(achievement.id);
      setNote(state, "ach", `Prestasi: ${achievement.icon} ${achievement.name}`);
      got = true;
    }
  }
  if (got) bump(state);
}

export function generateWishes(state: SellingState): void {
  state.wishes = [];
  const picks = shuffle(state, VILLAGERS).slice(0, 3);
  for (const villager of picks) {
    const options = MENU.filter((m) => m.id !== "nasi");
    state.wishes.push({ v: villager.id, id: pick(state, options).id });
  }
}

/* -------------------------------- money / notes ---------------------------------- */

export function pushKas(state: SellingState, label: string, amount: number): void {
  state.kas.unshift({ d: state.day, t: clockStr(state.time), l: label, a: amount });
  if (state.kas.length > 80) state.kas.pop();
}

export function gainMoney(state: SellingState, amount: number, label: string): void {
  state.money += amount;
  if (amount > 0) {
    state.earned += amount;
    state.dayEarned += amount;
  }
  pushKas(state, label, amount);
  bump(state);
}

export function spendMoney(state: SellingState, amount: number, label: string): boolean {
  if (state.money < amount) {
    setNote(state, "warn", `Uang tidak cukup! Butuh ${fmt(amount)}`);
    return false;
  }
  state.money -= amount;
  state.daySpent += amount;
  state.stats.spent += amount;
  pushKas(state, label, -amount);
  bump(state);
  return true;
}

export function setNote(state: SellingState, kind: string, text: string, extra: Partial<Note> = {}): void {
  state.last = { kind, text, ...extra };
}

export function noteText(state: SellingState): string {
  return state.last.text ?? "";
}

export function statusText(state: SellingState): string {
  if (state.over) return "Selesai";
  if (state.change) return "Kembalian";
  if (state.frying) return "Menggoreng";
  if (state.phase === "cook") return "Stop marker!";
  return state.customer ? "Melayani" : "Menunggu";
}

/* ------------------------------- shop simulation --------------------------------- */

function startChange(state: SellingState, total: number, name: string): void {
  if (state.upgrades.qris && nextRandom(state) < 0.5) {
    setNote(state, "qris", `${name} bayar QRIS — otomatis diterima!`);
    state.phase = "between";
    state.spawnIn = spawnInterval(state);
    bump(state);
    return;
  }
  const bills = [20000, 50000, 100000, 200000, 500000];
  const bill = bills.find((v) => v >= total) ?? Math.ceil(total / 100000) * 100000;
  if (bill - total <= 0) {
    state.phase = "between";
    state.spawnIn = spawnInterval(state);
    bump(state);
    return;
  }
  state.change = { total, bill, due: bill - total, given: 0, left: 12, span: 12, name };
  state.phase = "change";
  bump(state);
}

export function resolveChange(state: SellingState, kind: "give" | "skip" | "timeout"): void {
  const change = state.change;
  if (!change) return;
  if (kind === "give") {
    if (change.given === change.due) {
      const tip = Math.round(change.total * 0.1);
      gainMoney(state, tip, "Tip kembalian sempurna");
      state.stats.changePerfect += 1;
      state.rep = clamp(state.rep + 1, 0, 100);
      setNote(state, "change", `Kembalian pas! Tip +${fmt(tip)}`, { good: true, tip });
    } else {
      state.rep = clamp(state.rep - 1, 0, 100);
      setNote(state, "change", "Kembalian salah — reputasi -1", { good: false });
    }
  } else {
    setNote(state, "change", kind === "timeout" ? "Waktu habis, kembalian dilewati." : "Kembalian dilewati.");
  }
  state.change = null;
  state.phase = "between";
  state.spawnIn = spawnInterval(state);
  bump(state);
}

function maybeKasbon(state: SellingState, total: number, name: string): boolean {
  if (state.changeGame === false || state.phoneOpen) return false;
  if (total > 30000 || nextRandom(state) > 0.08) return false;
  state.hutang.push({ n: name, amt: total, d: state.day, late: false });
  setNote(state, "kasbonAsk", `${name} minta kasbon ${fmt(total)}. Dicatat di Buku Hutang.`);
  return true;
}

export function completeSale(state: SellingState, total: number, name: string, qualityGood: boolean): void {
  state.stats.served += 1;
  state.served += 1;
  state.dayServed += 1;
  state.rep = clamp(state.rep + (qualityGood ? 2 : 1), 0, 100);
  state.energy = clamp(state.energy - 0.5, 0, 100);
  addReview(state, name, qualityGood);
  if (maybeKasbon(state, total, name)) {
    state.customer = null;
    state.phase = "between";
    state.spawnIn = spawnInterval(state);
    bump(state);
    return;
  }
  gainMoney(state, total, `Penjualan ${name}`);
  if (!state.cheat.noChange && state.changeGame) startChange(state, total, name);
  else {
    state.phase = "between";
    state.spawnIn = spawnInterval(state);
  }
  state.customer = null;
  bump(state);
}

export function spawnCustomer(state: SellingState): void {
  const mains: string[] = [];
  const wanted = randInt(state, 1, 2);
  while (mains.length < wanted) {
    const m = pick(state, MAIN_IDS);
    if (!mains.includes(m)) mains.push(m);
  }
  const extras = EXTRA_IDS.filter(() => nextRandom(state) < 0.3);
  const big = state.nextBig;
  state.nextBig = false;
  state.customer = {
    name: pick(state, CUSTOMER_NAMES),
    items: ["nasi", ...mains, ...extras],
    bungkus: nextRandom(state) < 0.35,
    patience: 100,
    big,
  };
  state.plate = [];
  state.phase = "prep";
  setNote(
    state,
    "arrive",
    `${state.customer.name} datang${big ? " (BORONGAN!)" : ""}. Isi piring sesuai pesanan!`,
  );
  bump(state);
}

export function angryLeave(state: SellingState): void {
  state.plate.forEach((id) => {
    state.stock[id] = (state.stock[id] ?? 0) + 1;
  });
  state.plate = [];
  state.rep = clamp(state.rep - 3, 0, 100);
  addReview(state, state.customer ? state.customer.name : "Pelanggan", false);
  setNote(state, "angry", `${state.customer ? state.customer.name : "Pelanggan"} pergi kelaparan. Reputasi -3.`);
  state.customer = null;
  state.phase = "between";
  state.spawnIn = spawnInterval(state);
  bump(state);
}

export function endDay(state: SellingState, early: boolean): void {
  if (state.over) return;
  if (state.frying) state.frying = null;
  if (state.customer) {
    state.plate.forEach((id) => {
      state.stock[id] = (state.stock[id] ?? 0) + 1;
    });
    state.plate = [];
    state.customer = null;
  }
  if (state.change) state.change = null;
  const salary = state.employees.length * 25000;
  if (salary > 0) {
    const pay = Math.min(state.money, salary);
    state.money -= pay;
    pushKas(state, "Gaji karyawan", -pay);
    if (pay < salary) state.rep = clamp(state.rep - 5, 0, 100);
  }
  for (let i = state.hutang.length - 1; i >= 0; i -= 1) {
    const k = state.hutang[i];
    if (!k) continue;
    if (k.d < state.day && !k.late) {
      if (seed(state.day * 31 + i * 7) < 0.9) {
        const pay = Math.round((k.amt * 1.1) / 50) * 50;
        gainMoney(state, pay, `Kasbon lunas: ${k.n}`);
        state.stats.kasbonPaid += 1;
        state.hutang.splice(i, 1);
      } else {
        k.late = true;
      }
    }
  }
  if (state.loan.amt > 0 && state.day > state.loan.due) state.rep = clamp(state.rep - 3, 0, 100);
  state.phase = "dayend";
  state.over = true;
  state.early = Boolean(early);
  state.best = Math.max(state.best, state.dayEarned);
  bump(state);
}

/* -------------------------------- tycoon / village ------------------------------- */

function giftToVillager(state: SellingState, villagerId: string, menuId: string): void {
  const villager = VILLAGERS.find((v) => v.id === villagerId);
  const item = MENU_MAP[menuId];
  if (!villager || !item) return;
  if ((state.stock[menuId] ?? 0) <= 0) {
    setNote(state, "warn", `Stok ${item.name} habis.`);
    return;
  }
  state.stock[menuId] = (state.stock[menuId] ?? 0) - 1;
  const wish = state.wishes.find((w) => w.v === villagerId && w.id === menuId);
  let gain = menuId === villager.fav ? 6 : 3;
  if (wish) {
    gain += 4;
    state.wishes = state.wishes.filter((w) => !(w.v === villagerId && w.id === menuId));
    state.stats.wishesDone += 1;
    gainMoney(state, 5000, "Bonus wishlist");
  }
  if (dayInfo(state.day).dom === villager.bday) {
    gain *= 2;
    setNote(state, "gift", `🎂 Ultah ${villager.name}! Hadiah 2x disukai.`);
  }
  state.affinity[villagerId] = clamp((state.affinity[villagerId] ?? 0) + gain, 0, 100);
  state.rep = clamp(state.rep + 1, 0, 100);
  setNote(state, "gift", `🎁 ${villager.name} senang! ❤️+${gain}`);
  bump(state);
}

function talkToVillager(state: SellingState, villagerId: string): void {
  const villager = VILLAGERS.find((v) => v.id === villagerId);
  if (!villager) return;
  state.affinity[villagerId] = clamp((state.affinity[villagerId] ?? 0) + 2, 0, 100);
  setNote(state, "talk", `💬 Ngobrol dengan ${villager.name}. ❤️+2`);
  bump(state);
}

function showStory(state: SellingState, villagerId: string): void {
  const villager = VILLAGERS.find((v) => v.id === villagerId);
  if (!villager) return;
  const storyIndex = state.stories[villagerId] ?? 0;
  const story = (STORIES[villagerId] ?? [])[storyIndex];
  if (!story || (state.affinity[villagerId] ?? 0) < story.req) {
    setNote(state, "warn", "Belum cukup akrab untuk cerita berikutnya.");
    return;
  }
  state.stories[villagerId] = storyIndex + 1;
  state.stats.storiesSeen += 1;
  if (story.reward.rep) state.rep = clamp(state.rep + story.reward.rep, 0, 100);
  if (story.reward.money) gainMoney(state, story.reward.money, `Hadiah cerita ${villager.name}`);
  if (story.reward.rodDisc) state.perks.rodDisc = true;
  if (story.reward.upgDisc) state.perks.upgDisc = true;
  setNote(state, "story", `📖 ${villager.name}: ${story.text} (${story.rewardText})`);
  bump(state);
}

export function fishPool(state: SellingState): FishDef[] {
  const h = state.time / 60;
  const night = h >= 19 || h < 5;
  const rain = state.weather === "Hujan" || state.showerT > 0;
  return FISH.filter(
    (f) =>
      f.rod <= state.rod &&
      (!f.time || (f.time === "night") === night) &&
      (f.weather !== "rain" || rain) &&
      (f.weather !== "sun" || !rain),
  );
}

export interface PasarDeal {
  k: number;
  item: MenuItem;
}

/** Sunday market deals, deterministic per day (legacy seed formula). */
export function pasarDeals(day: number): PasarDeal[] {
  if (dayInfo(day).wd !== 6) return [];
  const pool = MENU.filter((m) => m.id !== "nasi");
  const deals: PasarDeal[] = [];
  for (let k = 0; k < 3; k += 1) {
    const item = pool[Math.min(pool.length - 1, Math.floor(seed(weekNum(day) * 17 + k * 31) * pool.length))];
    if (item) deals.push({ k, item });
  }
  return deals;
}

function startFishing(state: SellingState): void {
  state.mini = { type: "fish", phase: "idle", msg: "Tekan Lempar Kail, lalu tarik saat ada gigitan!", biteT: 0, hookT: 0 };
  state.view = "desa";
  bump(state);
}

function castLine(state: SellingState): void {
  const mini = state.mini;
  if (!mini || mini.type !== "fish") return;
  mini.phase = "wait";
  mini.msg = "Menunggu gigitan...";
  mini.biteT = randInt(state, 12, 28) / 10;
  mini.hookT = 0;
  bump(state);
}

function hookFish(state: SellingState): void {
  const mini = state.mini;
  if (!mini || mini.type !== "fish") return;
  if (mini.phase !== "bite") {
    mini.phase = "idle";
    mini.msg = "Belum ada ikan! Coba lagi.";
    bump(state);
    return;
  }
  const pool = fishPool(state);
  const totalWeight = pool.reduce((sum, f) => sum + f.w, 0);
  let roll = nextRandom(state) * totalWeight;
  let fish = pool[0];
  for (const f of pool) {
    roll -= f.w;
    if (roll <= 0) {
      fish = f;
      break;
    }
  }
  if (fish) {
    state.fish.push(fish.id);
    state.stats.fishCaught += 1;
    state.fishdex[fish.id] = (state.fishdex[fish.id] ?? 0) + 1;
    if (fish.value >= 50000) {
      state.rep = clamp(state.rep + 2, 0, 100);
      setNote(state, "ach", `🌟 Langka: ${fish.name}!`);
    }
    mini.phase = "idle";
    mini.msg = `Dapat ${fish.icon} ${fish.name} (${fmt(fish.value)})!`;
  }
  bump(state);
}

function sellFishAll(state: SellingState): void {
  if (!state.fish.length) {
    setNote(state, "warn", "Tidak ada ikan di ember.");
    return;
  }
  const total = state.fish.reduce((sum, id) => sum + (FISH.find((f) => f.id === id)?.value ?? 0), 0);
  gainMoney(state, total, "Jual ikan");
  state.fish = [];
  if (state.mini && state.mini.type === "fish") state.mini.msg = `Ikan terjual: +${fmt(total)}`;
  bump(state);
}

function buyRod(state: SellingState): void {
  const next = state.rod + 1;
  const rod = RODS[next];
  if (!rod) return;
  const cost = Math.round(rod.cost * (state.perks.rodDisc ? 0.75 : 1));
  if (!spendMoney(state, cost, `Beli ${rod.name}`)) return;
  state.rod = next;
  setNote(state, "upg", `🎣 ${rod.name} dibeli!`);
}

function startJob(state: SellingState, id: string): void {
  const job = JOBS[id];
  if (!job) return;
  if (state.jobDay[id] === state.day) {
    setNote(state, "warn", "Job ini sudah dikerjakan hari ini.");
    return;
  }
  if (state.energy < job.en) {
    setNote(state, "warn", "Energi tidak cukup.");
    return;
  }
  state.mini = { type: "job", id, taps: 0, left: job.time, goal: job.goal, done: false };
  state.view = "desa";
  bump(state);
}

function tapJob(state: SellingState): void {
  const mini = state.mini;
  if (!mini || mini.type !== "job" || mini.done) return;
  mini.taps = (mini.taps ?? 0) + 1;
  if ((mini.taps ?? 0) >= (mini.goal ?? 0)) finishJob(state, true);
  else bump(state);
}

function finishJob(state: SellingState, ok: boolean): void {
  const mini = state.mini;
  if (!mini || mini.type !== "job" || mini.done || !mini.id) return;
  mini.done = true;
  const job = JOBS[mini.id];
  if (!job) return;
  state.energy = clamp(state.energy - job.en, 0, 100);
  state.jobDay[mini.id] = state.day;
  if (ok) {
    let pay = job.pay;
    if (mini.id === "bakti" && dayInfo(state.day).dom === 17) pay *= 2;
    gainMoney(state, pay, `Kerja: ${job.name}`);
    state.stats.jobsDone += 1;
    setNote(state, "emp", `💪 ${job.name} selesai! +${fmt(pay)}`);
  } else {
    setNote(state, "warn", "😅 Belum selesai. Coba lagi besok.");
  }
  mini.msg = ok ? "Selesai!" : "Gagal";
  bump(state);
}

function startQuiz(state: SellingState): void {
  if (state.quizDay === state.day) {
    setNote(state, "warn", "Kuis hari ini sudah dikerjakan.");
    return;
  }
  const questions = shuffle(state, QUIZ).slice(0, 3).map((q) => ({ ...q, a: [...q.a] }));
  state.mini = { type: "quiz", qs: questions, qi: 0, score: 0, answered: false };
  state.view = "desa";
  bump(state);
}

function answerQuiz(state: SellingState, index: number): void {
  const mini = state.mini;
  if (!mini || mini.type !== "quiz" || mini.answered || !mini.qs) return;
  const question = mini.qs[mini.qi ?? 0];
  if (!question) return;
  mini.answered = true;
  mini.lastPick = index;
  mini.correct = index === question.c;
  if (mini.correct) mini.score = (mini.score ?? 0) + 1;
  mini.qi = (mini.qi ?? 0) + 1;
  mini.answered = false;
  mini.lastPick = -1;
  mini.msg = mini.correct ? "Benar!" : "Salah...";
  if ((mini.qi ?? 0) >= mini.qs.length) finishQuiz(state);
  else bump(state);
}

function finishQuiz(state: SellingState): void {
  const mini = state.mini;
  if (!mini || mini.type !== "quiz") return;
  state.quizDay = state.day;
  const pay = (mini.score ?? 0) * 10000;
  if (pay) gainMoney(state, pay, "Hadiah kuis");
  mini.done = true;
  mini.msg = `Skor ${mini.score ?? 0}/3 · +${fmt(pay)}`;
  setNote(state, "ach", `🏫 Kuis selesai: ${mini.score ?? 0}/3`);
  bump(state);
}

function startFestival(state: SellingState, kind: string): void {
  const info = dayInfo(state.day);
  if (info.dom !== 28) {
    setNote(state, "warn", "Festival hanya tanggal 28!");
    return;
  }
  if (state.gameDay[kind] === state.day) {
    setNote(state, "warn", "Lomba ini sudah dicoba hari ini.");
    return;
  }
  if (kind === "kerupuk") state.mini = { type: "fest", kind, taps: 0, left: 8, goal: 18, done: false };
  else if (kind === "karung") state.mini = { type: "fest", kind, taps: 0, left: 7, goal: 16, done: false };
  else if (kind === "cerdas") {
    const questions = shuffle(state, QUIZ).slice(0, 3).map((q) => ({ ...q, a: [...q.a] }));
    state.mini = { type: "festQuiz", kind, qs: questions, qi: 0, score: 0, answered: false };
  } else return;
  state.view = "desa";
  bump(state);
}

function tapFest(state: SellingState): void {
  const mini = state.mini;
  if (!mini || mini.type !== "fest" || mini.done) return;
  mini.taps = (mini.taps ?? 0) + 1;
  if ((mini.taps ?? 0) >= (mini.goal ?? 0)) finishFest(state, true);
  else bump(state);
}

function finishFest(state: SellingState, ok: boolean): void {
  const mini = state.mini;
  if (!mini || mini.type !== "fest" || mini.done || !mini.kind) return;
  mini.done = true;
  state.gameDay[mini.kind] = state.day;
  if (ok) {
    const pay = mini.kind === "karung" ? 35000 : 30000;
    gainMoney(state, pay, "Juara festival");
    state.stats.festWins += 1;
    state.festWins += 1;
    state.rep = clamp(state.rep + 2, 0, 100);
    setNote(state, "ach", `🏆 Juara ${mini.kind === "karung" ? "Balap Karung" : "Makan Kerupuk"}! +${fmt(pay)}`);
    mini.msg = "Menang!";
  } else {
    setNote(state, "warn", "Belum menang. Coba tahun depan!");
    mini.msg = "Gagal";
  }
  bump(state);
}

function answerFestQuiz(state: SellingState, index: number): void {
  const mini = state.mini;
  if (!mini || mini.type !== "festQuiz" || mini.answered || !mini.qs) return;
  const question = mini.qs[mini.qi ?? 0];
  if (!question) return;
  mini.answered = true;
  mini.lastPick = index;
  mini.correct = index === question.c;
  if (mini.correct) mini.score = (mini.score ?? 0) + 1;
  mini.qi = (mini.qi ?? 0) + 1;
  mini.answered = false;
  mini.lastPick = -1;
  if ((mini.qi ?? 0) >= mini.qs.length) {
    state.gameDay[mini.kind ?? "cerdas"] = state.day;
    mini.done = true;
    const ok = (mini.score ?? 0) >= 2;
    if (ok) {
      gainMoney(state, 60000, "Juara Cerdas Cermat");
      state.stats.festWins += 1;
      state.festWins += 1;
      state.rep = clamp(state.rep + 5, 0, 100);
      setNote(state, "ach", "🏆 Juara Cerdas Cermat!");
      mini.msg = "Menang!";
    } else {
      setNote(state, "warn", "Skor kurang untuk juara.");
      mini.msg = "Belum juara";
    }
  }
  bump(state);
}

/* ---------------------------------- actions -------------------------------------- */

export type SellingActionType =
  | "pick"
  | "undo"
  | "clear"
  | "cook"
  | "stop"
  | "cookTray"
  | "fryStop"
  | "buyIng"
  | "wrap"
  | "sellPack"
  | "denom"
  | "resetChange"
  | "giveChange"
  | "skipChange"
  | "closeDay"
  | "speed"
  | "promo"
  | "phone"
  | "phoneClose"
  | "phoneApp"
  | "village"
  | "openDesa"
  | "spot"
  | "buyUpgrade"
  | "hire"
  | "fire"
  | "levelUp"
  | "markup"
  | "borrow"
  | "repay"
  | "tagih"
  | "ikhlas"
  | "pasarBuy"
  | "toggleSetting"
  | "talk"
  | "gift"
  | "story"
  | "giftWish"
  | "fishCast"
  | "fishHook"
  | "fishSell"
  | "fishRod"
  | "jobStart"
  | "jobTap"
  | "quizAnswer"
  | "festStart"
  | "festTap"
  | "festQuizAnswer"
  | "miniClose"
  | "sleep"
  | "restHome"
  | "pray"
  | "sedekah"
  | "cheat"
  | "cheatAction";

export interface SellingAction {
  type: SellingActionType;
  id?: string;
  index?: number;
  value?: number;
  app?: string;
  key?: string;
  k?: number;
  pid?: string;
  v?: string;
  spot?: string;
  pos?: number;
  auto?: boolean;
}

export function applySellingAction(state: SellingState, action: SellingAction): void {
  if (!action) return;
  if (state.over) return;

  switch (action.type) {
    case "pick": {
      if (state.phase !== "prep" || !state.customer) return;
      const id = action.id ?? "";
      const item = MENU_MAP[id];
      if (!item || (state.stock[id] ?? 0) <= 0 || state.plate.length >= TRAY_MAX) return;
      state.stock[id] = (state.stock[id] ?? 0) - 1;
      state.plate.push(id);
      bump(state);
      return;
    }
    case "undo": {
      if (state.phase !== "prep" || !state.plate.length) return;
      const id = state.plate.pop();
      if (id) state.stock[id] = (state.stock[id] ?? 0) + 1;
      bump(state);
      return;
    }
    case "clear": {
      if (!state.plate.length) return;
      state.plate.forEach((id) => {
        state.stock[id] = (state.stock[id] ?? 0) + 1;
      });
      state.plate = [];
      bump(state);
      return;
    }
    case "cook": {
      if (state.phase !== "prep" || !state.customer || !state.plate.length) return;
      state.phase = "cook";
      state.markerT = 0;
      state.markerDir = 1;
      bump(state);
      return;
    }
    case "stop": {
      if (state.phase !== "cook") return;
      const pos = state.cheat.perfect ? 0.5 : clamp(Number(action.pos) || 0, 0, 1);
      const customer = state.customer;
      if (!customer) {
        state.phase = "prep";
        bump(state);
        return;
      }
      const quality = dishQuality(customer.items, state.plate, pos);
      const base = state.plate.reduce((sum, id) => sum + menuSellPrice(state, id), 0);
      const exact = sameOrder(state.plate, customer.items);
      const tip = customer.patience > 65 && quality.quality >= 60 ? Math.round(base * 0.1) : 0;
      let total = Math.round((base * (0.4 + (quality.quality / 100) * 0.6) + tip + (exact ? 500 : 0)) / 500) * 500;
      if (customer.big) total = Math.round(total * 1.5);
      setNote(
        state,
        "result",
        `${customer.name}: +${fmt(total)} (bahan ${quality.ing} / timing ${quality.timing})${exact ? " · tepat!" : ""}`,
        { total, quality: quality.quality, name: customer.name },
      );
      state.plate = [];
      completeSale(state, total, customer.name, quality.quality >= 60);
      return;
    }
    case "cookTray": {
      const item = MENU_MAP[action.id ?? ""];
      if (!item || state.frying) return;
      if ((state.ing[item.ing] ?? 0) <= 0) {
        setNote(state, "warn", `Bahan ${INGREDIENTS[item.ing]?.name ?? item.ing} habis — beli dulu.`);
        bump(state);
        return;
      }
      if (item.fry) {
        if ((state.ing.minyak ?? 0) <= 0) {
          setNote(state, "warn", "Minyak habis!");
          bump(state);
          return;
        }
        state.ing[item.ing] = (state.ing[item.ing] ?? 0) - 1;
        state.ing.minyak = (state.ing.minyak ?? 0) - 1;
        state.frying = { id: item.id, t: 0 };
        state.phase = "fry";
        setNote(state, "fryStart", `Wajan panas — angkat ${item.name} di zona hijau!`);
      } else {
        state.ing[item.ing] = (state.ing[item.ing] ?? 0) - 1;
        state.stock[item.id] = Math.min(stockCap(state, item.id), (state.stock[item.id] ?? 0) + item.out);
        state.stats.restocked += item.out;
        setNote(state, "restock", `${item.name} +${item.out} porsi.`);
      }
      bump(state);
      return;
    }
    case "fryStop": {
      if (!state.frying) return;
      const t = state.frying.t;
      const item = MENU_MAP[state.frying.id];
      state.frying = null;
      state.phase = state.customer ? "prep" : "between";
      if (!item) {
        bump(state);
        return;
      }
      if (!action.auto && t >= 65 && t <= 90) {
        const bonus = t >= 72 && t <= 85 ? 1 : 0;
        state.stock[item.id] = Math.min(stockCap(state, item.id), (state.stock[item.id] ?? 0) + item.out + bonus);
        state.stats.restocked += item.out + bonus;
        setNote(state, "fryGood", `✅ ${item.name} matang!${bonus ? " Sempurna +1!" : ""}`);
      } else {
        setNote(state, "fryBad", `😖 ${item.name}${action.auto ? " gosong!" : t < 65 ? " masih mentah!" : " gosong!"} Bahan terbuang.`);
      }
      bump(state);
      return;
    }
    case "buyIng": {
      const id = action.id ?? "";
      const ingredient = INGREDIENTS[id];
      if (!ingredient) return;
      const cost = ingPrice(state, id) * 2;
      if (!spendMoney(state, cost, `Beli ${ingredient.name}`)) return;
      state.ing[id] = Math.min(ING_CAP, (state.ing[id] ?? 0) + 2);
      state.stats.restocked += 2;
      setNote(state, "buy", `Beli ${ingredient.name} +2 (${fmt(cost)}).`);
      return;
    }
    case "wrap": {
      if (state.phase !== "prep" || !state.plate.length || !state.plate.includes("nasi")) {
        setNote(state, "warn", "Nasi bungkus harus pakai nasi.");
        bump(state);
        return;
      }
      const value = state.plate.reduce((sum, id) => sum + menuSellPrice(state, id), 0) + 500;
      const sig = state.plate.slice().sort().join("+");
      if (state.customer && state.customer.bungkus && sameOrder(state.plate, state.customer.items)) {
        completeSale(state, value, state.customer.name, true);
        setNote(state, "wrapSale", `🥡 Terjual bungkus: +${fmt(value)}`);
        state.plate = [];
        state.customer = null;
      } else {
        const found = state.packs.find((p) => p.sig === sig);
        if (found) {
          found.count += 1;
          found.value = Math.max(found.value, value);
        } else {
          state.packs.push({ sig, items: state.plate.slice(), count: 1, value });
        }
        state.plate = [];
        setNote(state, "wrap", `🥡 Nasi bungkus disimpan (${fmt(value)}).`);
      }
      bump(state);
      return;
    }
    case "sellPack": {
      const index = Number(action.index);
      const pack = state.packs[index];
      if (!pack) return;
      const value = Math.round((pack.value * 0.8) / 500) * 500;
      gainMoney(state, value, "Jual nasi bungkus");
      pack.count -= 1;
      if (pack.count <= 0) state.packs.splice(index, 1);
      setNote(state, "packSale", `Jual nasi bungkus: +${fmt(value)}`);
      return;
    }
    case "denom": {
      const change = state.change;
      if (!change) return;
      const value = Number(action.value);
      if (!(DENOMS as readonly number[]).includes(value) || change.given + value > change.due) return;
      change.given += value;
      bump(state);
      return;
    }
    case "resetChange": {
      if (!state.change) return;
      state.change.given = 0;
      bump(state);
      return;
    }
    case "giveChange": {
      if (state.change) resolveChange(state, "give");
      return;
    }
    case "skipChange": {
      if (state.change) resolveChange(state, "skip");
      return;
    }
    case "closeDay": {
      endDay(state, true);
      return;
    }
    case "sleep": {
      endDay(state, false);
      return;
    }
    case "speed": {
      state.speed = state.speed === 1 ? 2 : state.speed === 2 ? 4 : 1;
      bump(state);
      return;
    }
    case "promo": {
      if (state.promoCd > 0 || state.promoT > 0) {
        setNote(state, "warn", "Promo masih aktif/cooldown.");
        bump(state);
        return;
      }
      if (!spendMoney(state, 20000, "Promosi warung")) return;
      state.promoT = 45;
      state.promoCd = 120;
      state.stats.promos += 1;
      setNote(state, "promo", "📣 Promosi aktif 45 detik! Pelanggan membludak.");
      return;
    }
    case "phone": {
      state.phoneOpen = !state.phoneOpen;
      if (state.phoneOpen) {
        state.phoneApp = "home";
        state.phonePage = 0;
        state.view = "warung";
      }
      bump(state);
      return;
    }
    case "phoneClose": {
      state.phoneOpen = false;
      bump(state);
      return;
    }
    case "phoneApp": {
      state.phoneApp = action.app ?? "home";
      state.phonePage = 0;
      bump(state);
      return;
    }
    case "village": {
      state.view = state.view === "desa" ? "warung" : "desa";
      if (state.view === "desa") state.phoneOpen = false;
      bump(state);
      return;
    }
    case "openDesa": {
      state.view = "desa";
      state.phoneOpen = false;
      bump(state);
      return;
    }
    case "spot": {
      const spot = action.spot ?? "";
      if (spot === "warung") {
        state.view = "warung";
        state.mini = null;
      } else if (spot === "pasar") {
        if (dayInfo(state.day).wd === 6) setNote(state, "warn", "Pasar kaget tersedia di panel desa!");
        else setNote(state, "warn", "Pasar Minggu hanya buka hari Minggu.");
      } else if (spot === "bank") state.mini = { type: "bank" };
      else if (spot === "rumah") state.mini = { type: "rumah" };
      else if (spot === "masjid") state.mini = { type: "masjid" };
      else if (spot === "kolam") startFishing(state);
      else if (spot === "sawah") state.mini = { type: "jobpick", jobs: ["panen", "galon"] };
      else if (spot === "sekolah") startQuiz(state);
      else if (spot === "lapangan") state.mini = { type: "festpick" };
      if (spot !== "warung") state.view = "desa";
      bump(state);
      return;
    }
    case "buyUpgrade": {
      const upgrade = UPGRADES.find((u) => u.id === action.id);
      if (!upgrade || state.upgrades[upgrade.id]) return;
      if (state.level < upgrade.lv) {
        setNote(state, "warn", `Butuh level ${upgrade.lv}`);
        bump(state);
        return;
      }
      if (!spendMoney(state, upgCost(state, upgrade), `Upgrade ${upgrade.name}`)) return;
      state.upgrades[upgrade.id] = 1;
      setNote(state, "upg", `${upgrade.icon} ${upgrade.name} terpasang!`);
      return;
    }
    case "hire": {
      const count = state.employees.length;
      if (count >= 10) {
        setNote(state, "warn", "Maks 10 karyawan.");
        bump(state);
        return;
      }
      const cost = 250000 + 60000 * count;
      if (!spendMoney(state, cost, `Rekrut ${EMP_NAMES[count] ?? "karyawan"}`)) return;
      state.employees.push(EMP_NAMES[count] ?? `Karyawan ${count + 1}`);
      setNote(state, "hire", `🧑‍💼 ${EMP_NAMES[count] ?? "Karyawan"} bergabung!`);
      return;
    }
    case "fire": {
      const index = Number(action.index);
      const employee = state.employees[index];
      if (!employee) return;
      state.employees.splice(index, 1);
      setNote(state, "warn", `👋 ${employee} berhenti.`);
      bump(state);
      return;
    }
    case "levelUp": {
      doLevelUp(state);
      return;
    }
    case "markup": {
      state.markup = clamp(Number(action.value), 80, 130);
      bump(state);
      return;
    }
    case "borrow": {
      if (state.loan.amt > 0) {
        setNote(state, "warn", "Lunasi pinjaman dulu!");
        bump(state);
        return;
      }
      state.loan = { amt: 550000, due: state.day + 7 };
      gainMoney(state, 500000, "Pinjaman bank desa");
      setNote(state, "loan", "🏦 Rp500.000 cair! Kembalikan 550rb dalam 7 hari.");
      return;
    }
    case "repay": {
      if (state.loan.amt <= 0) return;
      if (!spendMoney(state, state.loan.amt, "Lunasi pinjaman")) return;
      state.loan = { amt: 0, due: 0 };
      state.stats.loansPaid += 1;
      setNote(state, "loan", "🏦 Pinjaman lunas!");
      return;
    }
    case "tagih": {
      const index = Number(action.index);
      const hutang = state.hutang[index];
      if (!hutang) return;
      if (nextRandom(state) < 0.5) {
        const pay = Math.round((hutang.amt * 1.1) / 50) * 50;
        gainMoney(state, pay, `Tagih kasbon: ${hutang.n}`);
        state.stats.kasbonPaid += 1;
        state.hutang.splice(index, 1);
        setNote(state, "kasbon", `💰 Ditagih! ${fmt(pay)}`);
      } else {
        setNote(state, "warn", `🙏 ${hutang.n} belum bisa bayar.`);
      }
      bump(state);
      return;
    }
    case "ikhlas": {
      const index = Number(action.index);
      if (!state.hutang[index]) return;
      state.hutang.splice(index, 1);
      state.rep = clamp(state.rep + 2, 0, 100);
      setNote(state, "kasbon", "🤲 Diikhlaskan. +2 reputasi.");
      bump(state);
      return;
    }
    case "pasarBuy": {
      const k = Number(action.k);
      const pid = action.pid ?? "";
      const item = MENU_MAP[pid];
      if (!item) return;
      if (state.pasarBought[k] === state.day) return;
      const price = Math.round((ingPrice(state, item.ing) * 2 * 0.5) / 50) * 50;
      const cost = Math.max(1000, price);
      if (!spendMoney(state, cost, `Pasar kaget: ${item.name}`)) return;
      const cap = stockCap(state, pid);
      const add = Math.min(5, cap - (state.stock[pid] ?? 0));
      state.stock[pid] = (state.stock[pid] ?? 0) + Math.max(1, add);
      state.pasarBought[k] = state.day;
      state.stats.restocked += Math.max(1, add);
      setNote(state, "buy", `🛒 Pasar kaget: ${item.name} +${Math.max(1, add)}`);
      return;
    }
    case "toggleSetting": {
      if (action.key === "muted") state.muted = !state.muted;
      if (action.key === "changeGame") state.changeGame = !state.changeGame;
      bump(state);
      return;
    }
    case "talk": {
      talkToVillager(state, action.id ?? "");
      return;
    }
    case "gift": {
      const villager = VILLAGERS.find((v) => v.id === action.id);
      if (!villager) return;
      const candidate = [villager.fav, ...MENU.map((m) => m.id)].find((id) => (state.stock[id] ?? 0) > 0);
      if (!candidate) {
        setNote(state, "warn", "Tidak ada stok menu untuk dihadiahkan.");
        bump(state);
        return;
      }
      giftToVillager(state, villager.id, candidate);
      return;
    }
    case "story": {
      showStory(state, action.id ?? "");
      return;
    }
    case "giftWish": {
      giftToVillager(state, action.v ?? "", action.id ?? "");
      return;
    }
    case "fishCast": {
      castLine(state);
      return;
    }
    case "fishHook": {
      hookFish(state);
      return;
    }
    case "fishSell": {
      sellFishAll(state);
      return;
    }
    case "fishRod": {
      buyRod(state);
      return;
    }
    case "jobStart": {
      startJob(state, action.id ?? "");
      return;
    }
    case "jobTap": {
      tapJob(state);
      return;
    }
    case "quizAnswer": {
      answerQuiz(state, Number(action.index));
      return;
    }
    case "festStart": {
      startFestival(state, action.id ?? "");
      return;
    }
    case "festTap": {
      tapFest(state);
      return;
    }
    case "festQuizAnswer": {
      answerFestQuiz(state, Number(action.index));
      return;
    }
    case "miniClose": {
      state.mini = null;
      bump(state);
      return;
    }
    case "restHome": {
      if (state.energy >= 100) {
        setNote(state, "warn", "Energi sudah penuh.");
        bump(state);
        return;
      }
      state.energy = clamp(state.energy + 15, 0, 100);
      state.time = Math.min(CLOSE_AT - 1, state.time + 30);
      setNote(state, "warn", "☕ Istirahat sebentar. +15 energi, waktu +30 menit.");
      bump(state);
      return;
    }
    case "pray": {
      if (state.prayedDay === state.day) {
        setNote(state, "warn", "Kamu sudah berdoa hari ini.");
        bump(state);
        return;
      }
      state.prayedDay = state.day;
      const info = dayInfo(state.day);
      const jumatBonus = info.wd === 4 && state.time >= 11 * 60 && state.time <= 13 * 60;
      const repGain = jumatBonus ? 5 : 2;
      const enGain = jumatBonus ? 20 : 10;
      state.rep = clamp(state.rep + repGain, 0, 100);
      state.energy = clamp(state.energy + enGain, 0, 100);
      setNote(state, "warn", jumatBonus ? `🕌 Sholat Jumat khusyuk! +${repGain} rep, +${enGain} energi.` : `🕌 Doa & tenang. +${repGain} rep, +${enGain} energi.`);
      bump(state);
      return;
    }
    case "sedekah": {
      if (state.sedekahDay === state.day) {
        setNote(state, "warn", "Sedekah hari ini sudah tercatat. Besok lagi ya.");
        bump(state);
        return;
      }
      if (!spendMoney(state, 5000, "Sedekah masjid")) return;
      state.sedekahDay = state.day;
      state.rep = clamp(state.rep + 3, 0, 100);
      setNote(state, "warn", "🤲 Sedekah Rp5.000 diterima. +3 reputasi.");
      return;
    }
    case "cheat": {
      applyCheat(state, action.id ?? "");
      return;
    }
    case "cheatAction": {
      applyCheat(state, action.id ?? "");
      return;
    }
  }
}

export type CheatId = "perfect" | "patient" | "noChange" | "fill" | "points" | "restock";

export function applyCheat(state: SellingState, id: string): void {
  if (id === "perfect" || id === "patient" || id === "noChange") {
    state.cheat[id] = !state.cheat[id];
    state.cheated = true;
    setNote(state, "cheat", `Cheat ${id}: ${state.cheat[id] ? "ON" : "OFF"}`);
    bump(state);
    return;
  }
  if (id === "fill") {
    if (state.phase !== "prep" || !state.customer) return;
    state.plate = [];
    state.customer.items.forEach((itemId) => {
      if ((state.stock[itemId] ?? 0) > 0 && state.plate.length < TRAY_MAX) {
        state.stock[itemId] = (state.stock[itemId] ?? 0) - 1;
        state.plate.push(itemId);
      }
    });
    state.cheated = true;
    setNote(state, "fill", "Piring diisi otomatis (cheat).");
    bump(state);
  } else if (id === "points") {
    state.cheated = true;
    gainMoney(state, 100000, "Cheat uang");
    setNote(state, "cheat", "Cheat: +Rp100.000");
  } else if (id === "restock") {
    state.cheated = true;
    for (const item of MENU) state.stock[item.id] = Math.max(state.stock[item.id] ?? 0, item.out);
    for (const ingId of ING_IDS) state.ing[ingId] = Math.max(state.ing[ingId] ?? 0, 5);
    setNote(state, "cheatRestock", "Etalase & bahan diisi penuh (cheat).");
    bump(state);
  }
}

/* -------------------------------- simulation step -------------------------------- */

function triggerEvent(state: SellingState, type: ScriptedEventType): void {
  if (type === "blackout") {
    state.blackoutT = Math.max(state.blackoutT, 45);
    setNote(state, "warn", "⚡ Mati listrik! Pelanggan berkurang 45 detik.");
  } else if (type === "big") {
    state.nextBig = true;
    setNote(state, "warn", "🛒 Ada pelanggan BORONGAN!");
  } else if (type === "thief") {
    if (state.upgrades.cctv) {
      setNote(state, "warn", "📹 CCTV mengusir maling!");
    } else {
      const stocked = MENU.filter((m) => (state.stock[m.id] ?? 0) > 0);
      if (stocked.length) {
        const item = pick(state, stocked);
        const amount = Math.min(state.stock[item.id] ?? 0, randInt(state, 1, 3));
        state.stock[item.id] = (state.stock[item.id] ?? 0) - amount;
        state.rep = clamp(state.rep - 1, 0, 100);
        setNote(state, "warn", `🥷 Maling! ${item.name} -${amount}. Pasang CCTV.`);
      }
    }
  } else if (type === "rain" || type === "shower") {
    state.showerT = Math.max(state.showerT, 90);
    setNote(state, "warn", "🌧️ Hujan sebentar? Pelanggan lebih sabar.");
  }
  bump(state);
}

function runScriptedEvents(state: SellingState): void {
  const level = state.levelData;
  if (!Array.isArray(level.events)) return;
  level.events.forEach((event, index) => {
    const key = `${index}@${event.atMin}:${event.type}`;
    if (state._evDone[key]) return;
    if (state.time >= event.atMin) {
      state._evDone[key] = true;
      triggerEvent(state, event.type);
    }
  });
}

function eventsHourly(state: SellingState, hour: number): void {
  if (state.over) return;
  if (hour >= 6 && hour < 22) {
    if (nextRandom(state) < 0.04 && state.blackoutT <= 0) triggerEvent(state, "blackout");
    if (!state.upgrades.cctv && nextRandom(state) < 0.03) triggerEvent(state, "thief");
    if (nextRandom(state) < 0.035) triggerEvent(state, "big");
    if (state.weather !== "Hujan" && state.showerT <= 0 && nextRandom(state) < 0.06) triggerEvent(state, "shower");
  }
  const low = MENU.some((m) => (state.stock[m.id] ?? 0) <= 1);
  if (low && nextRandom(state) < 0.5) setNote(state, "warn", "📦 Stok menipis! Restok bahan/masak menu.");
}

export function stepGame(state: SellingState, dtSeconds: number): void {
  if (!state || state.over) return;
  const dt = Math.max(0, Math.min(0.1, dtSeconds));

  if (state.change) {
    state.change.left -= dt;
    if (state.change.left <= 0) resolveChange(state, "timeout");
    return;
  }

  state.time += dt * TIME_RATE * state.speed;
  const hour = Math.floor(state.time / 60);
  if (hour !== state.lastHour) {
    state.lastHour = hour;
    eventsHourly(state, hour);
  }
  runScriptedEvents(state);

  const closeAt = state.levelData.time.close || CLOSE_AT;
  if (state.time >= closeAt) {
    endDay(state, false);
    return;
  }

  if (state.frying) {
    state.frying.t += dt * 42 * state.speed;
    if (state.frying.t >= 100) applySellingAction(state, { type: "fryStop", auto: true });
  } else if (state.phase === "cook") {
    state.markerT += state.markerDir * (0.55 + Math.min(6, state.day) * 0.01) * dt * state.speed;
    if (state.markerT >= 1) {
      state.markerT = 1;
      state.markerDir = -1;
    } else if (state.markerT <= 0) {
      state.markerT = 0;
      state.markerDir = 1;
    }
  }

  if (state.customer) {
    if (!state.cheat.patient) {
      state.customer.patience -= (dt * state.speed * (100 / 32)) / patienceMult(state);
      if (state.customer.patience <= 0) angryLeave(state);
    }
  } else if (state.phase === "between") {
    const openAt = state.levelData.time.open || OPEN_AT;
    const closeAt2 = state.levelData.time.close || CLOSE_AT;
    if (state.time >= openAt && state.time < closeAt2 - 30) {
      state.spawnIn -= dt * state.speed;
      if (state.spawnIn <= 0) spawnCustomer(state);
    }
  }

  if (state.employees.length && state.customer && state.phase === "prep" && !state.frying) {
    state.empT += dt * state.speed;
    const iv = clamp(10 - 0.7 * state.employees.length, 4, 10);
    if (state.empT >= iv) {
      state.empT = 0;
      const customer = state.customer;
      const plateOk = sameOrder(state.plate, customer.items);
      const canBuild =
        state.plate.length === 0 &&
        customer.items.every((id) => (state.stock[id] ?? 0) > 0) &&
        customer.items.length <= TRAY_MAX;
      if (plateOk || canBuild) {
        if (!plateOk) {
          customer.items.forEach((id) => {
            state.stock[id] = (state.stock[id] ?? 0) - 1;
            state.plate.push(id);
          });
        }
        const base = state.plate.reduce((sum, id) => sum + menuSellPrice(state, id), 0);
        const total = Math.round((base * 0.85 + (customer.patience > 65 ? base * 0.05 : 0) + (customer.big ? base * 0.5 : 0)) / 500) * 500;
        state.plate = [];
        state.customer = null;
        state.stats.served += 1;
        state.served += 1;
        state.dayServed += 1;
        state.rep = clamp(state.rep + 1, 0, 100);
        gainMoney(state, total, "Penjualan (karyawan)");
        setNote(state, "emp", `🧑‍💼 Karyawan melayani: +${fmt(total)}`);
        state.phase = "between";
        state.spawnIn = spawnInterval(state);
      }
    }
  } else {
    state.empT = 0;
  }

  state.promoT = Math.max(0, state.promoT - dt * state.speed);
  state.promoCd = Math.max(0, state.promoCd - dt * state.speed);
  state.blackoutT = Math.max(0, state.blackoutT - dt * state.speed);
  state.showerT = Math.max(0, state.showerT - dt * state.speed);

  const mini = state.mini;
  if (mini) {
    if (mini.type === "fish" && mini.phase === "wait") {
      mini.biteT = (mini.biteT ?? 0) - dt * state.speed;
      if ((mini.biteT ?? 0) <= 0) {
        mini.phase = "bite";
        mini.hookT = 1.2;
        mini.msg = "GIGITAN! Tarik sekarang!";
        bump(state);
      }
    } else if (mini.type === "fish" && mini.phase === "bite") {
      mini.hookT = (mini.hookT ?? 0) - dt * state.speed;
      if ((mini.hookT ?? 0) <= 0) {
        mini.phase = "idle";
        mini.msg = "Ikan lepas...";
        bump(state);
      }
    }
    if ((mini.type === "job" || mini.type === "fest") && !mini.done) {
      mini.left = (mini.left ?? 0) - dt * state.speed;
      if ((mini.left ?? 0) <= 0) {
        mini.left = 0;
        if (mini.type === "job") finishJob(state, (mini.taps ?? 0) >= (mini.goal ?? 0));
        else finishFest(state, (mini.taps ?? 0) >= (mini.goal ?? 0));
      }
    }
  }

  state.achT += dt;
  if (state.achT > 2.5) {
    state.achT = 0;
    checkAchievements(state);
  }
}

/* ------------------------------------ hint --------------------------------------- */

export function hint(state: SellingState): string {
  if (state.over) return "Day over - read the report and pick the next step.";
  if (state.change) {
    const due = state.change.due - state.change.given;
    const denom = [...DENOMS].reverse().find((d) => d <= due) ?? 500;
    return `Give ${fmt(due)} change (try ${fmt(denom)}).`;
  }
  if (state.frying) {
    const t = state.frying.t;
    if (t < 65) return "Wait for the green zone before lifting.";
    if (t <= 90) return "Lift now - the fry is in the green zone!";
    return "Lift now, it is burning.";
  }
  if (state.phase === "cook") return "Stop the marker at the center for the best timing.";
  if (state.customer) {
    const counts: Record<string, number> = {};
    state.customer.items.forEach((id) => {
      counts[id] = (counts[id] ?? 0) + 1;
    });
    state.plate.forEach((id) => {
      if ((counts[id] ?? 0) > 0) counts[id] = (counts[id] ?? 0) - 1;
    });
    const missing = Object.entries(counts)
      .filter(([, n]) => n > 0)
      .flatMap(([id, n]) => Array.from({ length: n }, () => id));
    if (missing.length) {
      const text = missing.map((id) => `${MENU_MAP[id]?.name ?? id}${(state.stock[id] ?? 0) <= 0 ? " (need stock!)" : ""}`).join(", ");
      return `Add to the plate: ${text}.`;
    }
    return "Plate matches the order - press Masak.";
  }
  const empty = MENU.find((m) => (state.stock[m.id] ?? 0) <= 0);
  if (empty) return `Restock ${empty.name} - the display is empty.`;
  return "Wait for the next customer, or restock/cook a menu.";
}

/* ------------------------------ solvability estimate ----------------------------- */

/**
 * Optimistic planner used by the campaign validator: a level is considered
 * solvable when the best possible order value across the day beats the profit
 * target. It is intentionally generous (perfect timing, exact orders, big
 * customers, promo boosting the spawn rate) and catches only impossible
 * targets.
 */
export function isLevelSolvable(level: SellingLevelData): boolean {
  const span = level.time.close - level.time.open;
  if (!Number.isFinite(span) || span < 60) return false;
  if (!Number.isFinite(level.target.profit) || level.target.profit <= 0) return false;
  if (!Number.isFinite(level.target.served) || level.target.served < 0) return false;
  const realSeconds = span / TIME_RATE;
  const customers = Math.floor(realSeconds / (2.2 * 0.45)); // shortest spawn gap with promo
  const topPrice = Math.max(...MENU.map((m) => m.price));
  const maxOrder = 3000 + topPrice * 2 + 4 * 1000; // nasi + 2 mains + 4 extras
  const priceFactor = 1.3 * Math.max(1, level.mod.priceMul);
  const maxSale = Math.round(maxOrder * priceFactor * 1.5); // big customer bonus
  return customers * maxSale >= level.target.profit;
}
