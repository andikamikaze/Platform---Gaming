/*
 * Pure Kelola Kos rules: boarding-house economy, tenants, facilities, building
 * classes, prestige, franchises, quests, trophies, the weekly board and the
 * deterministic endless generator. No Phaser, no DOM: the scene, the campaign
 * session, the level validator and the unit tests all share this module.
 *
 * Ported from Gaming/kelola-kos.js.
 */

export const MONTH = 20; // one in-game month = 20 seconds
export const PILE_CAP_MONTHS = 3;
export const UPGRADE_BASE = 250e3;
export const UPGRADE_GROWTH = 1.85;
export const UPGRADE_ADD = 150e3;
export const RENOVATE_BASE = 200e3;
export const PRESTIGE_REQ = 400e6;
export const OFFLINE_CAP = 8 * 3600;
export const WEEK_SECONDS = 604800;

/* ================================ ENTITIES ================================ */

export interface TenantDef {
  id: string;
  emoji: string;
  name: string;
  pay: number;
  betah: number;
  w: number;
  premium?: boolean;
  minRating?: number;
  vip?: boolean;
}

export const TENANTS: readonly TenantDef[] = [
  { id: "mhs", emoji: "🎓", name: "Mahasiswa", pay: 1.0, betah: 4, w: 30 },
  { id: "kar", emoji: "💼", name: "Karyawan", pay: 1.3, betah: 4, w: 22 },
  { id: "band", emoji: "🎸", name: "Anak Band", pay: 1.15, betah: 3, w: 12 },
  { id: "vlog", emoji: "📸", name: "Vlogger", pay: 0.95, betah: 2, w: 10 },
  { id: "prog", emoji: "💻", name: "Programmer", pay: 1.5, betah: 5, w: 10 },
  { id: "guru", emoji: "📖", name: "Guru Ngaji", pay: 1.1, betah: 5, w: 10 },
  { id: "sultan", emoji: "🕶️", name: "Sultan", pay: 2.4, betah: 2, w: 6 },
  { id: "pejabat", emoji: "🎩", name: "Pejabat", pay: 3.0, betah: 4, w: 4, premium: true },
  { id: "artis", emoji: "🌟", name: "Artis", pay: 3.4, betah: 3, w: 3, premium: true },
  { id: "kantor", emoji: "🏢", name: "Karyawan Kantor", pay: 1.75, betah: 5, w: 5, premium: true },
  { id: "bos", emoji: "🤵", name: "Bos Elit", pay: 5.2, betah: 4, w: 3, minRating: 4.0 },
  { id: "kong", emoji: "💎", name: "Konglomerat", pay: 8.5, betah: 3, w: 2, minRating: 4.6 },
  { id: "vvip", emoji: "👑", name: "Tamu VVIP", pay: 12, betah: 5, w: 0, vip: true },
];

export const TENANT_MAP: Readonly<Record<string, TenantDef>> = Object.fromEntries(
  TENANTS.map((tenant) => [tenant.id, tenant]),
);

export const VVIP: TenantDef = TENANTS[TENANTS.length - 1] as TenantDef;
export const STUDENT: TenantDef = TENANTS[0] as TenantDef;

export interface FacilityDef {
  emoji: string;
  name: string;
  base: number;
  premium?: boolean;
}

export const FACILITIES: readonly FacilityDef[] = [
  { emoji: "📶", name: "WiFi Kencang", base: 750e3 },
  { emoji: "❄️", name: "AC & Ventilasi", base: 1.2e6 },
  { emoji: "🍳", name: "Dapur Bersama", base: 2e6 },
  { emoji: "🛵", name: "Area Parkir", base: 3.2e6 },
  { emoji: "🛡️", name: "Keamanan 24 Jam", base: 5e6 },
  { emoji: "🏊", name: "Kolam Renang", base: 7e6, premium: true },
  { emoji: "🛗", name: "Lift", base: 10e6, premium: true },
  { emoji: "🌇", name: "Rooftop Cafe", base: 14e6, premium: true },
];

export interface ClassDef {
  emoji: string;
  name: string;
  mult: number;
  maxLv: number;
  cost?: number;
  rating?: number;
  rooms?: number;
}

export const CLASSES: readonly ClassDef[] = [
  { emoji: "🏠", name: "Kos", mult: 1.0, maxLv: 6 },
  { emoji: "🏡", name: "Kos Eksklusif", mult: 1.4, maxLv: 8, cost: 1.2e9, rating: 3.5, rooms: 12 },
  { emoji: "🏙️", name: "Apartemen", mult: 1.95, maxLv: 10, cost: 12e9, rating: 4.3, rooms: 24 },
];

/** Index n-1 is the cost of building floor n. */
export const FLOOR_COST: readonly number[] = [0, 60e6, 400e6, 2.5e9];

export interface CityDef {
  name: string;
  cost: number;
  pct: number;
}

export const CITIES: readonly CityDef[] = [
  { name: "Bandung", cost: 75e6, pct: 0.02 },
  { name: "Surabaya", cost: 400e6, pct: 0.03 },
  { name: "Yogyakarta", cost: 2e9, pct: 0.04 },
  { name: "Semarang", cost: 10e9, pct: 0.05 },
  { name: "Makassar", cost: 50e9, pct: 0.06 },
  { name: "Jakarta", cost: 250e9, pct: 0.08 },
];

export interface TalentDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  costs: readonly number[];
}

export const TALENTS: readonly TalentDef[] = [
  { id: "bintang", emoji: "⭐", name: "Bintang Ekstra", desc: "+12% hadiah Bintang renovasi / lv", costs: [7, 9, 11, 14, 18] },
  { id: "modal", emoji: "💰", name: "Modal Renovasi", desc: "+Rp 5 jt uang awal era baru / lv", costs: [3, 5, 8, 12, 16] },
  { id: "kavling", emoji: "📶", name: "Kavling Siap", desc: "Era baru mulai dengan WiFi Lv.1-3", costs: [4, 6, 9, 12, 15] },
  { id: "koneksi", emoji: "🧲", name: "Koneksi Luas", desc: "+15% kecepatan penghuni baru / lv", costs: [3, 5, 7, 10, 13] },
  { id: "tukang", emoji: "🔨", name: "Tukang Andal", desc: "-8% biaya renovasi kamar / lv", costs: [2, 4, 6, 9, 12] },
  { id: "nego", emoji: "🛠️", name: "Nego Fasilitas", desc: "-6% harga fasilitas / lv", costs: [2, 4, 6, 9, 12] },
];

export interface PerkDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  max: number;
  base: number;
  growth: number;
}

export const PERKS: readonly PerkDef[] = [
  { id: "modalAwal", emoji: "💰", name: "Modal Awal", desc: "+Rp 2 jt uang awal / lv", max: 10, base: 3, growth: 1.6 },
  { id: "marketing", emoji: "📣", name: "Pemasaran", desc: "+20% peluang penghuni baru / lv", max: 5, base: 4, growth: 1.7 },
  { id: "manajer", emoji: "🤵", name: "Manajer Kos", desc: "Auto-tagih: Lv.2 tiap 4 dtk, Lv.5 tiap 0,5 dtk", max: 5, base: 5, growth: 1.8 },
  { id: "cctv", emoji: "📹", name: "CCTV Online", desc: "+20% pendapatan offline / lv (maks 130%)", max: 6, base: 4, growth: 1.7 },
  { id: "investor", emoji: "📈", name: "Investor Kos", desc: "Pengali semua kamar, tambahan mengecil", max: 99, base: 5, growth: 1.7 },
];

export interface ShopDef {
  id: string;
  emoji: string;
  name: string;
  cost: number;
  desc: string;
  locked?: boolean;
}

export const SHOP: readonly ShopDef[] = [
  { id: "boost", emoji: "⚡", name: "Boost ×3 Pendapatan", cost: 5, desc: "Semua kamar ×3 selama 15 menit" },
  { id: "magnet", emoji: "🧲", name: "Magnet Penghuni", cost: 5, desc: "Kedatangan ×3 selama 15 menit" },
  { id: "mood", emoji: "😊", name: "Mood Semua 100%", cost: 3, desc: "Cegah penghuni pindah" },
  { id: "fill", emoji: "🚀", name: "Isi Semua Kamar", cost: 5, desc: "Semua kamar kosong langsung terisi" },
  { id: "vvip", emoji: "👑", name: "Tamu VVIP", cost: 10, desc: "1 kamar diisi tamu super kaya (60 dtk)" },
  { id: "star1", emoji: "🎁", name: "Bonus Bintang +1", cost: 20, desc: "Langsung dapat 1 ⭐" },
  { id: "star5", emoji: "🎁", name: "Bonus Bintang +5", cost: 80, desc: "Langsung dapat 5 ⭐" },
  { id: "unlimited", emoji: "🔒", name: "Saldo Unlimited", cost: 0, desc: "Segera hadir", locked: true },
];

export interface TrophyDef {
  id: string;
  emoji: string;
  name: string;
  desc: string;
  stars: number;
  cond: (state: KosState) => boolean;
}

export const TROPHIES: readonly TrophyDef[] = [
  { id: "t1", emoji: "🛏️", name: "Kamar Pertama", desc: "Penghuni pertama masuk", stars: 1, cond: (s) => s.stats.tenants >= 1 },
  { id: "t2", emoji: "🏠", name: "Satu Lantai Penuh", desc: "6 kamar terisi bersamaan", stars: 2, cond: (s) => s.rooms.filter((r) => r.t).length >= 6 },
  { id: "t3", emoji: "🏗️", name: "Dua Lantai", desc: "Bangun lantai 2", stars: 3, cond: (s) => s.floors >= 2 },
  { id: "t4", emoji: "🏢", name: "Gedung 4 Lantai", desc: "24 kamar terbangun", stars: 6, cond: (s) => s.floors >= 4 },
  { id: "t5", emoji: "💰", name: "Jutaan Pertama", desc: "Total pendapatan Rp 10 jt", stars: 2, cond: (s) => s.stats.income >= 10e6 },
  { id: "t6", emoji: "💵", name: "Sultan Kos", desc: "Total pendapatan Rp 1 M", stars: 5, cond: (s) => s.stats.income >= 1e9 },
  { id: "t7", emoji: "🏦", name: "Juragan Kos", desc: "Total pendapatan Rp 10 M", stars: 8, cond: (s) => s.stats.income >= 10e9 },
  { id: "t8", emoji: "📶", name: "WiFi Maksimal", desc: "WiFi sampai Lv.5", stars: 3, cond: (s) => (s.fac[0] ?? 0) >= 5 },
  { id: "t9", emoji: "✨", name: "Fasilitas Lengkap", desc: "Semua 8 fasilitas terpasang", stars: 6, cond: (s) => s.fac.every((f) => f >= 1) },
  { id: "t10", emoji: "🏆", name: "Fasilitas Maksimal", desc: "Semua fasilitas Lv.5 (+160%)", stars: 12, cond: (s) => s.fac.every((f) => f >= 5) },
  { id: "t11", emoji: "⭐", name: "Rating 4", desc: "Rating kos ≥ 4,0", stars: 5, cond: (s) => s.rating >= 4 },
  { id: "t12", emoji: "🌟", name: "Rating Sempurna", desc: "Rating kos ≥ 4,9", stars: 8, cond: (s) => s.rating >= 4.9 },
  { id: "t13", emoji: "🎩", name: "Penghuni Premium", desc: "Terima penghuni premium", stars: 4, cond: (s) => s.stats.premiumSeen },
  { id: "t14", emoji: "💎", name: "Penghuni Elit", desc: "Terima Bos / Konglomerat", stars: 8, cond: (s) => s.stats.elitSeen },
  { id: "t15", emoji: "🔄", name: "Era Baru", desc: "Renovasi Total 1×", stars: 5, cond: (s) => s.stats.prestiges >= 1 },
  { id: "t16", emoji: "🏙️", name: "Cabang Pertama", desc: "Buka 1 waralaba", stars: 6, cond: (s) => s.fr.filter((f) => f.owned).length >= 1 },
  { id: "t17", emoji: "🌆", name: "Tiga Cabang", desc: "Buka 3 waralaba", stars: 8, cond: (s) => s.fr.filter((f) => f.owned).length >= 3 },
  { id: "t18", emoji: "🗼", name: "Juragan Jakarta", desc: "Buka cabang Jakarta", stars: 14, cond: (s) => Boolean(s.fr[5]?.owned) },
]; // total 106 ⭐

export type QuestPeriodKey = "daily" | "weekly" | "monthly";

export interface QuestDef {
  id: string;
  desc: string;
  key: string;
  target: number;
  reward: number;
}

export const QUESTS: Readonly<Record<QuestPeriodKey, readonly QuestDef[]>> = {
  daily: [
    { id: "d1", desc: "Tagih sewa 150 kamar", key: "collects", target: 150, reward: 5e6 },
    { id: "d2", desc: "Kumpulkan Rp 100 jt", key: "income", target: 100e6, reward: 20e6 },
    { id: "d3", desc: "Dapat 10 penghuni baru", key: "tenants", target: 10, reward: 8e6 },
    { id: "d4", desc: "Kelola 20 menit", key: "play", target: 1200, reward: 5e6 },
  ],
  weekly: [
    { id: "w1", desc: "Tagih 1.200 kamar", key: "collects", target: 1200, reward: 60e6 },
    { id: "w2", desc: "Renovasi 15 kamar", key: "renovs", target: 15, reward: 100e6 },
    { id: "w3", desc: "Beli 8 fasilitas", key: "facilities", target: 8, reward: 80e6 },
    { id: "w4", desc: "Kumpulkan Rp 10 M", key: "income", target: 10e9, reward: 300e6 },
  ],
  monthly: [
    { id: "m1", desc: "Upgrade kamar 150×", key: "upgrades", target: 150, reward: 600e6 },
    { id: "m2", desc: "Renovasi 50 kamar", key: "renovs", target: 50, reward: 1e9 },
    { id: "m3", desc: "Kumpulkan Rp 50 M", key: "income", target: 50e9, reward: 3e9 },
    { id: "m4", desc: "Renovasi Total 3×", key: "prestiges", target: 3, reward: 6e9 },
  ],
};

export const HELP_LINES: readonly string[] = [
  "CAMPAIGN: 100 level handcrafted + endless 101+.",
  "Target = total pendapatan kumulatif (bukan saldo kas).",
  "Capai target sebelum waktu habis untuk membuka level berikutnya.",
  "",
  "🎯 INTI: isi kamar → tagih sewa → kembangkan kos.",
  "",
  "💰 Sewa menumpuk tiap bulan (1 bulan = 20 dtk).",
  "Ketuk kamar ber-💰 untuk menagih. Kapasitas 3 bulan;",
  "kalau penuh: uang hangus, mood turun, penghuni pindah.",
  "",
  "🔨 Kamar kosong harus direnovasi dulu (Rp 200 rb),",
  "lalu penghuni datang sendiri. Tarif rendah = cepat datang.",
  "",
  "▲ Upgrade kamar: +Rp 150 rb/bln per level, biaya ×1,85.",
  "Maks level: Kos 6, Kos Eksklusif 8, Apartemen 10.",
  "",
  "✨ Fasilitas: +4% sewa SEMUA kamar per tingkat (maks 5).",
  "Prioritaskan WiFi: murah, balik modal paling cepat.",
  "",
  "🏠 Kelas: Kos ×1,00 → Eksklusif ×1,40 → Apartemen ×1,95.",
  "🏗️ Lantai: 2 (Rp 60 jt), 3 (Rp 400 jt), 4 (Rp 2,5 M).",
  "Lantai baru & penghuni premium butuh 📦 Paket Ekspansi.",
  "",
  "★ Rating naik dari kamar terisi, mood & fasilitas.",
  "≥4,0 membuka 🤵 Bos Elit; ≥4,6 membuka 💎 Konglomerat.",
  "",
  "🔄 Renovasi Total: reset kos, dapat ⭐ permanen (bakat).",
  "Syarat: pendapatan siklus Rp 400 jt. Jangan terlalu awal!",
  "",
  "🏙️ Waralaba: royalti otomatis mengikuti pendapatan kos.",
  "🤵 Manajer cabang: +40% & tetap cuan saat offline.",
  "",
  "🏆 Papan mingguan: juara 1/2/3 dapat 20/10/5 💵.",
  "💵 dipakai untuk Boost ×3 / Magnet / Mood di Toko.",
];

/* ================================= STATE ================================= */

export type RoomState = "empty" | "ready" | "occupied";

export interface KosTenant {
  type: string;
  mood: number;
  stay: number;
}

export interface KosRoom {
  lv: number;
  state: RoomState;
  pile: number;
  t: KosTenant | null;
}

export interface KosStats {
  income: number;
  collects: number;
  tenants: number;
  renovs: number;
  upgrades: number;
  facilities: number;
  prestiges: number;
  play: number;
  premiumSeen: boolean;
  elitSeen: boolean;
}

export interface QuestPeriod {
  key: string;
  c: Record<string, number>;
  claimed: Record<string, boolean>;
}

export interface Franchise {
  owned: boolean;
  tier: number;
  mgr: boolean;
}

export interface LeaderboardBot {
  name: string;
  rate: number;
}

export interface Leaderboard {
  week: string;
  start: number;
  income: number;
  bots: LeaderboardBot[];
}

export interface KosState {
  v: 1;
  kosName: string;
  owner: string;
  money: number;
  dollars: number;
  stars: number;
  prestige: number;
  expansion: boolean;
  baseRent: number;
  cls: number;
  floors: number;
  rooms: KosRoom[];
  fac: number[];
  talents: Record<string, number>;
  perks: Record<string, number>;
  fr: Franchise[];
  boostLeft: number;
  magnetLeft: number;
  mgrTimer: number;
  cycleIncome: number;
  rating: number;
  dayTime: number;
  stats: KosStats;
  claimed: Record<string, boolean>;
  q: Record<QuestPeriodKey, QuestPeriod>;
  lb: Leaderboard;
  lastSave: number;
  /** Bumped whenever the visible structure changes (rooms, levels, claims...). */
  rev: number;
}

export interface KosModifiers {
  incomeMul: number;
  costMul: number;
  eventBias: number;
}

export interface KosAi {
  skill: number;
  aggression: number;
}

/** One campaign scenario. Plain serialisable data. */
export interface KosLevel {
  id: number;
  name: string;
  startMoney: number;
  targetMoney: number;
  timeLimitSec: number;
  modifiers: KosModifiers;
  ai: KosAi;
  note: string;
  endless?: boolean;
}

export interface KosActionResult {
  ok: boolean;
  msg: string;
}

const OK: KosActionResult = { ok: true, msg: "" };

function fail(msg: string): KosActionResult {
  return { ok: false, msg };
}

function bump(state: KosState): void {
  state.rev += 1;
}

/* ================================= UTILS ================================= */

/** mulberry32: the legacy seeded RNG (also used for the endless generator). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function formatMoney(n: number): string {
  const value = Math.floor(n);
  const abs = Math.abs(value);
  const tr = (x: number): string => {
    let s = x.toFixed(x < 10 ? 2 : 1);
    if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s.replace(".", ",");
  };
  if (abs >= 1e12) return `Rp ${tr(value / 1e12)} T`;
  if (abs >= 1e9) return `Rp ${tr(value / 1e9)} M`;
  if (abs >= 1e6) return `Rp ${tr(value / 1e6)} jt`;
  if (abs >= 1e3) return `Rp ${tr(value / 1e3)} rb`;
  return `Rp ${value}`;
}

export function formatTime(sec: number): string {
  const value = Math.max(0, Math.floor(sec));
  if (value >= 3600) return `${Math.floor(value / 3600)}j ${Math.floor((value % 3600) / 60)}m`;
  if (value >= 60) return `${Math.floor(value / 60)}m ${value % 60}d`;
  return `${value} dtk`;
}

export function formatClock(sec: number): string {
  const value = Math.max(0, Math.floor(sec));
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export function newRoom(): KosRoom {
  return { lv: 1, state: "empty", pile: 0, t: null };
}

export function cloneKosState(state: KosState): KosState {
  return JSON.parse(JSON.stringify(state)) as KosState;
}

/* ============================== ECONOMY MATH ============================== */

export function facilityLevels(state: KosState): number {
  return state.fac.reduce((total, level) => total + level, 0);
}

export function currentClass(state: KosState): ClassDef {
  return CLASSES[state.cls] ?? (CLASSES[0] as ClassDef);
}

export function maxRoomLevel(state: KosState): number {
  return currentClass(state).maxLv;
}

export function roomRent(state: KosState, room: KosRoom, incomeMul = 1): number {
  if (!room.t) return 0;
  const tenant = TENANT_MAP[room.t.type];
  if (!tenant) return 0;
  const mood = 0.71 + 0.0058 * room.t.mood;
  const investor = state.perks.investor ?? 0;
  return (
    (state.baseRent + UPGRADE_ADD * (room.lv - 1)) *
    tenant.pay *
    (1 + 0.04 * facilityLevels(state)) *
    (1 + 0.1 * Math.sqrt(state.prestige)) *
    (1 + 0.28 * (1 - Math.pow(0.9, investor))) *
    (1 + 0.06 * (state.rating - 3)) *
    currentClass(state).mult *
    mood *
    (state.boostLeft > 0 ? 3 : 1) *
    incomeMul
  );
}

export function kosRate(state: KosState, incomeMul = 1): number {
  let rate = 0;
  for (const room of state.rooms) rate += roomRent(state, room, incomeMul) / MONTH;
  return rate;
}

export function royaltyRate(state: KosState, incomeMul = 1): number {
  const base = kosRate(state, incomeMul);
  let rate = 0;
  state.fr.forEach((franchise, index) => {
    if (!franchise.owned) return;
    const city = CITIES[index];
    if (!city) return;
    rate += base * city.pct * (1 + 0.2 * (franchise.tier - 1)) * (franchise.mgr ? 1.4 : 1);
  });
  return rate;
}

export function ratingTarget(state: KosState): number {
  const built = state.rooms.length;
  let occupied = 0;
  let moodSum = 0;
  for (const room of state.rooms) {
    if (room.t) {
      occupied += 1;
      moodSum += room.t.mood;
    }
  }
  const occupancy = built ? occupied / built : 0;
  const moodAvg = occupied ? moodSum / occupied / 100 : 0;
  const facilityScore = facilityLevels(state) / 40;
  return Math.max(1, Math.min(5, 1 + 4 * (0.45 * occupancy + 0.3 * moodAvg + 0.25 * facilityScore)));
}

export function prestigeGain(state: KosState): number {
  return Math.floor(Math.sqrt(state.cycleIncome / 5e6) * (1 + 0.12 * (state.talents.bintang ?? 0)));
}

export function renovateCost(state: KosState, costMul = 1): number {
  return Math.round(RENOVATE_BASE * (1 - 0.08 * (state.talents.tukang ?? 0)) * costMul);
}

export function upgradeCost(room: KosRoom, costMul = 1): number {
  return Math.round(UPGRADE_BASE * Math.pow(UPGRADE_GROWTH, room.lv - 1) * costMul);
}

export function facilityCost(state: KosState, index: number, costMul = 1): number {
  const def = FACILITIES[index];
  const level = state.fac[index] ?? 0;
  if (!def) return Infinity;
  return Math.round(def.base * Math.pow(2, level) * (1 - 0.06 * (state.talents.nego ?? 0)) * costMul);
}

export function franchiseTierCost(index: number, franchise: Franchise): number {
  const city = CITIES[index];
  if (!city) return Infinity;
  return Math.round(city.cost * 0.6 * franchise.tier);
}

export function franchiseManagerCost(index: number): number {
  const city = CITIES[index];
  return city ? Math.round(city.cost * 0.8) : Infinity;
}

export function perkCost(perk: PerkDef, level: number): number {
  return Math.round(perk.base * Math.pow(perk.growth, level));
}

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

export function monthKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${d.getMonth() + 1}`;
}

export function weekInfo(now: number): { key: string; start: number } {
  const d = new Date(now);
  const back = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - back);
  d.setHours(0, 0, 0, 0);
  return { key: `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, start: d.getTime() };
}

export function resetIn(period: QuestPeriodKey, now: number): string {
  const current = new Date(now);
  let target: Date;
  if (period === "daily") {
    target = new Date(now);
    target.setHours(24, 0, 0, 0);
  } else if (period === "weekly") {
    target = new Date(now);
    target.setDate(current.getDate() + (((8 - current.getDay()) % 7) || 7));
    target.setHours(0, 0, 0, 0);
  } else {
    target = new Date(current.getFullYear(), current.getMonth() + 1, 1);
  }
  return formatTime((target.getTime() - now) / 1000);
}

/* ================================ STATE OPS ================================ */

export function addMoney(state: KosState, amount: number): void {
  state.money += amount;
  state.cycleIncome += amount;
  state.stats.income += amount;
  questCount(state, "income", amount);
  if (state.lb) state.lb.income += amount;
}

export function questCount(state: KosState, key: string, amount: number): void {
  const periods: QuestPeriodKey[] = ["daily", "weekly", "monthly"];
  for (const period of periods) {
    const quest = state.q[period];
    if (quest) quest.c[key] = (quest.c[key] ?? 0) + amount;
  }
}

export function pickTenant(state: KosState, rng: () => number): TenantDef {
  const pool = TENANTS.filter(
    (tenant) =>
      !tenant.vip &&
      (!tenant.premium || state.expansion) &&
      (!tenant.minRating || state.rating >= tenant.minRating),
  );
  const fallback = pool[0] ?? STUDENT;
  let sum = 0;
  for (const tenant of pool) sum += tenant.w;
  let roll = rng() * sum;
  for (const tenant of pool) {
    roll -= tenant.w;
    if (roll <= 0) return tenant;
  }
  return fallback;
}

export function spawnTenant(
  state: KosState,
  room: KosRoom,
  tenant: TenantDef,
  rng: () => number,
): string {
  room.state = "occupied";
  room.pile = 0;
  room.t = {
    type: tenant.id,
    mood: 100,
    stay: tenant.vip ? 60 : (45 + tenant.betah * 40) * (0.75 + rng() * 0.6),
  };
  state.stats.tenants += 1;
  questCount(state, "tenants", 1);
  if (tenant.premium) state.stats.premiumSeen = true;
  if (tenant.minRating) state.stats.elitSeen = true;
  bump(state);
  return tenant.premium || tenant.minRating || tenant.vip ? `${tenant.emoji} ${tenant.name} masuk!` : "";
}

export function collectRoom(state: KosState, room: KosRoom): number {
  if (room.pile < 1) return 0;
  const value = room.pile;
  room.pile = 0;
  addMoney(state, value);
  state.stats.collects += 1;
  questCount(state, "collects", 1);
  if (room.t) room.t.mood = Math.min(100, room.t.mood + 12);
  return value;
}

export function collectAll(state: KosState): { total: number; rooms: number } {
  let total = 0;
  let rooms = 0;
  for (const room of state.rooms) {
    if (room.pile >= 1) {
      total += collectRoom(state, room);
      rooms += 1;
    }
  }
  return { total, rooms };
}

export function renovate(state: KosState, room: KosRoom, costMul = 1): KosActionResult {
  if (room.state !== "empty") return fail("");
  const cost = renovateCost(state, costMul);
  if (state.money < cost) return fail("Uang belum cukup untuk renovasi");
  state.money -= cost;
  room.state = "ready";
  room.pile = 0;
  state.stats.renovs += 1;
  questCount(state, "renovs", 1);
  bump(state);
  return OK;
}

export function upgradeRoom(state: KosState, room: KosRoom, costMul = 1): KosActionResult {
  if (room.lv >= maxRoomLevel(state)) return fail(`Level maks untuk kelas ${currentClass(state).name}`);
  const cost = upgradeCost(room, costMul);
  if (state.money < cost) return fail("Uang belum cukup untuk upgrade");
  state.money -= cost;
  room.lv += 1;
  state.stats.upgrades += 1;
  questCount(state, "upgrades", 1);
  bump(state);
  return OK;
}

export function buyFacility(state: KosState, index: number, costMul = 1): KosActionResult {
  const def = FACILITIES[index];
  const level = state.fac[index] ?? 0;
  if (!def || level >= 5) return fail("");
  if (def.premium && !state.expansion) return fail("Butuh 📦 Paket Ekspansi");
  const cost = facilityCost(state, index, costMul);
  if (state.money < cost) return fail("Uang belum cukup");
  state.money -= cost;
  state.fac[index] = level + 1;
  state.stats.facilities += 1;
  questCount(state, "facilities", 1);
  bump(state);
  return { ok: true, msg: `${def.emoji} ${def.name} Lv.${level + 1}` };
}

export function buyFloor(state: KosState): KosActionResult {
  const next = state.floors + 1;
  if (next > 4) return fail("");
  if (!state.expansion) return fail("Butuh 📦 Paket Ekspansi untuk lantai baru");
  const cost = FLOOR_COST[next - 1] ?? Infinity;
  if (state.money < cost) return fail("Uang belum cukup");
  state.money -= cost;
  state.floors = next;
  for (let index = 0; index < 6; index += 1) state.rooms.push(newRoom());
  bump(state);
  return { ok: true, msg: `🏗️ Lantai ${next} dibangun! +6 kamar` };
}

export function upgradeClass(state: KosState): KosActionResult {
  const next = CLASSES[state.cls + 1];
  if (!next) return fail("");
  if (
    state.money < (next.cost ?? Infinity) ||
    state.rating < (next.rating ?? 0) ||
    state.rooms.length < (next.rooms ?? 0)
  ) {
    return fail("Syarat naik kelas belum terpenuhi");
  }
  state.money -= next.cost ?? 0;
  state.cls += 1;
  bump(state);
  return { ok: true, msg: `🎉 Naik kelas: ${currentClass(state).name}!` };
}

export function buyExpansion(state: KosState): KosActionResult {
  if (state.expansion) return fail("");
  if (state.money >= 500e6) state.money -= 500e6;
  else if (state.stars >= 25) state.stars -= 25;
  else return fail("Butuh Rp 500 jt atau 25 ⭐");
  state.expansion = true;
  bump(state);
  return { ok: true, msg: "📦 Paket Ekspansi aktif! Lantai & premium terbuka" };
}

export function buyTalent(state: KosState, id: string): KosActionResult {
  const talent = TALENTS.find((entry) => entry.id === id);
  const level = state.talents[id] ?? 0;
  if (!talent || level >= 5) return fail("");
  const cost = talent.costs[level] ?? Infinity;
  if (state.stars < cost) return fail("Bintang belum cukup");
  state.stars -= cost;
  state.talents[id] = level + 1;
  bump(state);
  return { ok: true, msg: `${talent.emoji} ${talent.name} Lv.${level + 1}` };
}

export function buyPerk(state: KosState, id: string): KosActionResult {
  const perk = PERKS.find((entry) => entry.id === id);
  const level = state.perks[id] ?? 0;
  if (!perk || level >= perk.max) return fail("");
  const cost = perkCost(perk, level);
  if (state.stars < cost) return fail("Bintang belum cukup");
  state.stars -= cost;
  state.perks[id] = level + 1;
  bump(state);
  return { ok: true, msg: `${perk.emoji} ${perk.name} Lv.${level + 1}` };
}

export function buyShopItem(state: KosState, id: string, rng: () => number): KosActionResult {
  const item = SHOP.find((entry) => entry.id === id);
  if (!item) return fail("");
  if (item.locked) return fail("🔒 Segera hadir");
  if (state.dollars < item.cost) return fail("Dollar belum cukup - menangkan papan mingguan!");
  if (id === "vvip") {
    const room =
      state.rooms.find((entry) => entry.state === "ready") ??
      state.rooms.find((entry) => entry.state === "empty");
    if (!room) return fail("Tidak ada kamar kosong");
    room.state = "ready";
    spawnTenant(state, room, VVIP, rng);
  }
  if (id === "fill") {
    let filled = 0;
    for (const room of state.rooms) {
      if (!room.t) {
        room.state = "ready";
        spawnTenant(state, room, pickTenant(state, rng), rng);
        filled += 1;
      }
    }
    if (!filled) return fail("Semua kamar sudah terisi");
  }
  state.dollars -= item.cost;
  if (id === "boost") state.boostLeft = 900;
  if (id === "magnet") state.magnetLeft = 900;
  if (id === "mood") {
    for (const room of state.rooms) if (room.t) room.t.mood = 100;
  }
  if (id === "star1") state.stars += 1;
  if (id === "star5") state.stars += 5;
  bump(state);
  return { ok: true, msg: `${item.emoji} ${item.name} aktif!` };
}

export function franchiseBuy(state: KosState, index: number): KosActionResult {
  const franchise = state.fr[index];
  const city = CITIES[index];
  if (!franchise || !city || franchise.owned) return fail("");
  if (state.money < city.cost) return fail("Uang belum cukup");
  state.money -= city.cost;
  franchise.owned = true;
  franchise.tier = 1;
  bump(state);
  return { ok: true, msg: `🏙️ Cabang ${city.name} dibuka!` };
}

export function franchiseUpgradeTier(state: KosState, index: number): KosActionResult {
  const franchise = state.fr[index];
  const city = CITIES[index];
  if (!franchise || !city || !franchise.owned || franchise.tier >= 5) return fail("");
  const cost = franchiseTierCost(index, franchise);
  if (state.money < cost) return fail("Uang belum cukup");
  state.money -= cost;
  franchise.tier += 1;
  bump(state);
  return { ok: true, msg: `🏙️ ${city.name} tier ${franchise.tier}!` };
}

export function franchiseHireManager(state: KosState, index: number): KosActionResult {
  const franchise = state.fr[index];
  const city = CITIES[index];
  if (!franchise || !city || !franchise.owned || franchise.mgr) return fail("");
  const cost = franchiseManagerCost(index);
  if (state.money < cost) return fail("Uang belum cukup");
  state.money -= cost;
  franchise.mgr = true;
  bump(state);
  return { ok: true, msg: `🤵 Manajer ${city.name} dipekerjakan (+40% & offline)` };
}

export function freshCycle(state: KosState): void {
  state.money = 1.2e6 + 5e6 * (state.talents.modal ?? 0) + 2e6 * (state.perks.modalAwal ?? 0);
  state.baseRent = 300e3;
  state.cls = 0;
  state.floors = 1;
  state.rooms = [];
  for (let index = 0; index < 6; index += 1) state.rooms.push(newRoom());
  state.fac = [0, 0, 0, 0, 0, 0, 0, 0];
  const kavling = state.talents.kavling ?? 0;
  state.fac[0] = kavling >= 5 ? 3 : kavling >= 3 ? 2 : kavling >= 1 ? 1 : 0;
  state.cycleIncome = 0;
  state.rating = 2;
  state.boostLeft = 0;
  state.magnetLeft = 0;
  state.mgrTimer = 0;
  bump(state);
}

export function doPrestige(state: KosState, rng: () => number): KosActionResult {
  if (state.cycleIncome < PRESTIGE_REQ) return fail("Butuh pendapatan siklus Rp 400 jt");
  const gain = prestigeGain(state);
  state.stars += gain;
  state.prestige += 1;
  state.stats.prestiges += 1;
  questCount(state, "prestiges", 1);
  freshCycle(state);
  const first = state.rooms[0];
  const second = state.rooms[1];
  const third = state.rooms[2];
  if (second) second.state = "ready";
  if (third) third.state = "ready";
  if (first) spawnTenant(state, first, STUDENT, rng);
  return { ok: true, msg: `🔄 Renovasi Total! +${gain} ⭐ permanen` };
}

export function adjustTariff(state: KosState, delta: number): void {
  state.baseRent = clamp(state.baseRent + delta, 100e3, 2e6);
}

/* ============================== PERIODS / META ============================== */

export function newLeaderboard(
  key: string,
  previousIncome: number,
  start: number,
  skill: number,
  rng: () => number,
): Leaderboard {
  const names = [
    "Juragan Asep",
    "Bos Ratna",
    "Juragan Dimas",
    "Ibu Kos Sari",
    "Bang Jago",
    "Juragan Maya",
    "Pak Haji Kos",
    "Neng Geulis",
    "Tuan Besar",
  ];
  const base = previousIncome > 0 ? previousIncome / WEEK_SECONDS : 35;
  const factors = [1.5, 1.2, 1.0, 0.85, 0.7, 0.55, 0.42, 0.3, 0.18];
  const rival = 0.8 + 0.6 * skill;
  const bots = names.map((name, index) => ({
    name,
    rate: base * (factors[index] ?? 0.18) * rival * (0.8 + rng() * 0.4),
  }));
  return { week: key, start, income: 0, bots };
}

/** Rolls daily/weekly/monthly quests and settles last week's board. Returns toast messages. */
export function checkPeriods(
  state: KosState,
  now: number,
  rng: () => number,
  skill = 0,
): string[] {
  const messages: string[] = [];
  const week = weekInfo(now);
  const keys: Record<QuestPeriodKey, string> = { daily: dayKey(now), weekly: week.key, monthly: monthKey(now) };
  const periods: QuestPeriodKey[] = ["daily", "weekly", "monthly"];
  for (const period of periods) {
    const quest = state.q[period];
    if (!quest || quest.key !== keys[period]) state.q[period] = { key: keys[period], c: {}, claimed: {} };
  }
  if (!state.lb) state.lb = newLeaderboard(week.key, 0, week.start, skill, rng);
  if (state.lb.week !== week.key) {
    const previous = state.lb;
    const scores = previous.bots.map((bot) => bot.rate * WEEK_SECONDS);
    const rank = 1 + scores.filter((score) => score > previous.income).length;
    const reward = [20, 10, 5][rank - 1] ?? 0;
    if (reward > 0) {
      state.dollars += reward;
      messages.push(`🏆 Peringkat ${rank} minggu lalu: +${reward} 💵`);
    } else {
      messages.push(`🏆 Minggu lalu peringkat ${rank} - kejar lagi minggu ini!`);
    }
    state.lb = newLeaderboard(week.key, previous.income, week.start, skill, rng);
    bump(state);
  }
  return messages;
}

export function claimQuest(state: KosState, period: QuestPeriodKey, id: string): KosActionResult {
  const def = QUESTS[period].find((quest) => quest.id === id);
  const quest = state.q[period];
  if (!def || !quest || quest.claimed[id]) return fail("");
  if ((quest.c[def.key] ?? 0) < def.target) return fail("");
  quest.claimed[id] = true;
  addMoney(state, def.reward);
  bump(state);
  return { ok: true, msg: `🎯 Quest selesai! +${formatMoney(def.reward)}` };
}

export function checkTrophies(state: KosState, notified: Set<string>): string[] {
  const messages: string[] = [];
  for (const trophy of TROPHIES) {
    if (!state.claimed[trophy.id] && !notified.has(trophy.id) && trophy.cond(state)) {
      notified.add(trophy.id);
      messages.push(`🏅 Trofi baru: ${trophy.name} - klaim di Prestasi!`);
    }
  }
  return messages;
}

export function claimTrophy(state: KosState, id: string): KosActionResult {
  const trophy = TROPHIES.find((entry) => entry.id === id);
  if (!trophy || state.claimed[id] || !trophy.cond(state)) return fail("");
  state.claimed[id] = true;
  state.stars += trophy.stars;
  addMoney(state, trophy.stars * 2e6);
  bump(state);
  return { ok: true, msg: `🏅 ${trophy.name}: +${trophy.stars} ⭐` };
}

/* ================================ SIMULATION ================================ */

export interface TickOptions {
  rng: () => number;
  incomeMul?: number;
  eventBias?: number;
  skill?: number;
  aggression?: number;
  now?: number;
  trophyNotify?: Set<string>;
}

export interface TickReport {
  messages: string[];
  /** True when the visible structure changed and the view should rebuild. */
  structural: boolean;
}

export function tickKos(state: KosState, dt: number, options: TickOptions): TickReport {
  const { rng } = options;
  const incomeMul = options.incomeMul ?? 1;
  const eventBias = options.eventBias ?? 1;
  const skill = options.skill ?? 0;
  const aggression = options.aggression ?? 0;
  const messages: string[] = [];
  let structural = false;

  state.dayTime = (state.dayTime + dt) % 180;
  state.stats.play += dt;
  questCount(state, "play", dt);
  if (state.boostLeft > 0) state.boostLeft = Math.max(0, state.boostLeft - dt);
  if (state.magnetLeft > 0) state.magnetLeft = Math.max(0, state.magnetLeft - dt);

  const attract = Math.max(0.2, Math.min(3, Math.pow(450e3 / state.baseRent, 0.8)));
  let vloggers = 0;
  for (const room of state.rooms) if (room.t?.type === "vlog") vloggers += 1;
  const arriveP =
    0.05 *
    attract *
    (1 + 0.2 * (state.perks.marketing ?? 0)) *
    (1 + 0.15 * (state.talents.koneksi ?? 0)) *
    (state.magnetLeft > 0 ? 3 : 1) *
    (1 + Math.min(0.4, 0.08 * vloggers)) *
    (0.7 + 0.15 * state.rating) *
    eventBias *
    (1.15 - 0.3 * skill);

  let readyCount = 0;
  for (const room of state.rooms) {
    if (room.t) {
      const tenant = TENANT_MAP[room.t.type];
      if (!tenant) continue;
      const rent = roomRent(state, room, incomeMul);
      const cap = rent * PILE_CAP_MONTHS;
      if (room.pile < cap) room.pile = Math.min(cap, room.pile + (rent / MONTH) * dt);
      const full = room.pile >= cap - 1;
      const decay =
        ((full ? 0.9 : 0.1) / (0.7 + 0.12 * tenant.betah)) * (0.85 + 0.5 * aggression);
      room.t.mood = Math.max(
        0,
        Math.min(100, room.t.mood - decay * dt + (room.pile < rent ? 0.06 * dt : 0)),
      );
      room.t.stay -= dt;
      if (room.t.mood <= 0 || room.t.stay <= 0) {
        const angry = room.t.mood <= 0;
        if (angry) messages.push(`😠 ${tenant.name} pindah (mood habis)`);
        room.t = null;
        room.state = angry || rng() < 0.5 ? "empty" : "ready";
        structural = true;
        bump(state);
      }
    } else if (room.state === "ready") {
      readyCount += 1;
      if (rng() < arriveP * dt) {
        const message = spawnTenant(state, room, pickTenant(state, rng), rng);
        if (message) messages.push(message);
        structural = true;
      }
    }
  }

  if (readyCount > 0 && rng() < 0.0015 * dt * eventBias) {
    const ready = state.rooms.filter((room) => room.state === "ready");
    const room = ready[Math.floor(rng() * ready.length)];
    if (room) {
      const message = spawnTenant(state, room, VVIP, rng);
      if (message) messages.push(message);
      structural = true;
    }
  }

  const manager = state.perks.manajer ?? 0;
  if (manager > 0) {
    state.mgrTimer += dt;
    const interval = [0, 8, 4, 2, 1, 0.5][manager] ?? 0.5;
    if (state.mgrTimer >= interval) {
      state.mgrTimer = 0;
      collectAll(state);
    }
  }

  const royalty = royaltyRate(state, incomeMul) * dt;
  if (royalty > 0) addMoney(state, royalty);

  const target = ratingTarget(state);
  state.rating += (target - state.rating) * Math.min(1, dt / 8);

  messages.push(...checkPeriods(state, options.now ?? Date.now(), rng, skill));
  if (options.trophyNotify) messages.push(...checkTrophies(state, options.trophyNotify));

  return { messages, structural };
}

/** Port of the legacy offline/CCTV payout. Returns the granted amount. */
export function grantOffline(state: KosState, dt: number, incomeMul = 1): number {
  const boost = state.boostLeft;
  state.boostLeft = 0;
  const base = kosRate(state, incomeMul);
  let royalty = 0;
  state.fr.forEach((franchise, index) => {
    const city = CITIES[index];
    if (franchise.owned && franchise.mgr && city) {
      royalty += base * city.pct * (1 + 0.2 * (franchise.tier - 1)) * 1.4;
    }
  });
  state.boostLeft = boost;
  const cctv = 0.1 + 0.2 * (state.perks.cctv ?? 0);
  const total = (base * cctv + royalty) * dt;
  if (total > 0) addMoney(state, total);
  return total;
}

/* =============================== DEFAULT STATE =============================== */

export interface StateOptions {
  now?: number;
  rng: () => number;
  owner?: string;
}

export function defaultKosState(options: StateOptions): KosState {
  const now = options.now ?? Date.now();
  const week = weekInfo(now);
  const talents: Record<string, number> = {};
  for (const talent of TALENTS) talents[talent.id] = 0;
  const perks: Record<string, number> = {};
  for (const perk of PERKS) perks[perk.id] = 0;
  return {
    v: 1,
    kosName: "Kos Maju Jaya",
    owner: options.owner ?? "Player",
    money: 1.2e6,
    dollars: 0,
    stars: 0,
    prestige: 0,
    expansion: false,
    baseRent: 300e3,
    cls: 0,
    floors: 1,
    rooms: [],
    fac: [0, 0, 0, 0, 0, 0, 0, 0],
    talents,
    perks,
    fr: CITIES.map(() => ({ owned: false, tier: 0, mgr: false })),
    boostLeft: 0,
    magnetLeft: 0,
    mgrTimer: 0,
    cycleIncome: 0,
    rating: 2,
    dayTime: 30,
    stats: {
      income: 0,
      collects: 0,
      tenants: 0,
      renovs: 0,
      upgrades: 0,
      facilities: 0,
      prestiges: 0,
      play: 0,
      premiumSeen: false,
      elitSeen: false,
    },
    claimed: {},
    q: {
      daily: { key: dayKey(now), c: {}, claimed: {} },
      weekly: { key: week.key, c: {}, claimed: {} },
      monthly: { key: monthKey(now), c: {}, claimed: {} },
    },
    lb: newLeaderboard(week.key, 0, week.start, 0, options.rng),
    lastSave: now,
    rev: 0,
  };
}

/** The legacy campaign start: six rooms, one student, two ready rooms. */
export function makeLevelState(level: KosLevel, options: StateOptions): KosState {
  const state = defaultKosState(options);
  state.kosName = "Kos Maju Jaya";
  state.money = level.startMoney;
  for (let index = 0; index < 6; index += 1) state.rooms.push(newRoom());
  const first = state.rooms[0];
  const second = state.rooms[1];
  const third = state.rooms[2];
  if (second) second.state = "ready";
  if (third) third.state = "ready";
  if (first) {
    first.state = "occupied";
    first.t = { type: "mhs", mood: 100, stay: 205 };
  }
  state.stats.tenants = 1;
  return state;
}

/* ============================== LEVEL VALIDATION ============================== */

export function validateKosLevel(level: KosLevel): string[] {
  const problems: string[] = [];
  if (!Number.isFinite(level.id) || level.id < 1) problems.push("id must be a positive number");
  if (!level.name || !level.name.trim()) problems.push("name is empty");
  if (!Number.isFinite(level.startMoney) || level.startMoney <= 0) problems.push("startMoney must be positive");
  if (!Number.isFinite(level.targetMoney) || level.targetMoney <= 0) problems.push("targetMoney must be positive");
  if (!Number.isFinite(level.timeLimitSec) || level.timeLimitSec <= 0) problems.push("timeLimitSec must be positive");
  if (level.targetMoney < level.startMoney) problems.push("targetMoney should not be below startMoney");
  const mods = level.modifiers;
  if (!mods || !Number.isFinite(mods.incomeMul) || mods.incomeMul <= 0) problems.push("incomeMul must be positive");
  if (!mods || !Number.isFinite(mods.costMul) || mods.costMul <= 0) problems.push("costMul must be positive");
  if (!mods || !Number.isFinite(mods.eventBias) || mods.eventBias <= 0) problems.push("eventBias must be positive");
  const ai = level.ai;
  if (!ai || !Number.isFinite(ai.skill) || ai.skill < 0 || ai.skill > 1) problems.push("ai.skill must be 0..1");
  if (!ai || !Number.isFinite(ai.aggression) || ai.aggression < 0 || ai.aggression > 1) {
    problems.push("ai.aggression must be 0..1");
  }
  if (!level.note || !level.note.trim()) problems.push("note is empty");
  return problems;
}

/* ============================== ENDLESS LEVELS ============================== */

/**
 * Deterministic generator for level 101+, ported from the legacy
 * makeEndlessLevel. `baseTarget` is the final static level's target money
 * (levels.ts passes the level-100 value so this module stays independent).
 */
export function endlessLevel(levelNum: number, baseTarget = 87_500_000): KosLevel {
  const n = Math.max(101, Math.floor(Number(levelNum) || 101));
  const tier = n - 100;
  const rng = mulberry32((n * 2654435761) >>> 0);
  const timeLimitSec = 285 + Math.floor(rng() * 2) * 15;
  const growth = Math.min(1.05, Math.pow(1.005, tier - 1));
  const targetMoney = Math.round(((baseTarget * growth * (timeLimitSec / 300)) / 250e3)) * 250e3;
  const modifiers: KosModifiers = {
    incomeMul: Math.round(Math.max(0.84, 0.9 - Math.min(0.06, tier * 0.001)) * 100) / 100,
    costMul: Math.round(Math.min(1.2, 1.1 + Math.min(0.1, tier * 0.002)) * 100) / 100,
    eventBias: Math.round(Math.max(0.86, 0.94 - Math.min(0.08, tier * 0.001)) * 100) / 100,
  };
  const ai: KosAi = {
    skill: Math.min(1, 0.7 + tier * 0.01),
    aggression: Math.min(1, 0.6 + tier * 0.01),
  };
  const startMoney = Math.round((2e6 + (tier % 4) * 1e6 + rng() * 0.5e6) / 1e5) * 1e5;
  const themes = ["Pasar Pagi", "Hujan Malam", "Kampus Ramai", "Kota Sibuk", "Akhir Pekan", "Musim Wisuda"];
  const theme = themes[Math.floor(rng() * themes.length)] ?? themes[0] ?? "Endless";
  return {
    id: n,
    name: `Endless ${tier} - ${theme}`,
    startMoney,
    targetMoney,
    timeLimitSec,
    modifiers,
    ai,
    note: "Target dan tekanan naik perlahan. Kejar pendapatan kumulatif.",
    endless: true,
  };
}
