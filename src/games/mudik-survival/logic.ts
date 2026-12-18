/*
 * Mudik Survival prototype rules (pure): a seeded roguelike run home.
 * Choose a vehicle and an emotional goal, then spend resources
 * (fuel, food, money, stamina, family mood) leg by leg until the
 * village is reached — or the road wins.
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

export type VehicleId = "motor" | "mobil" | "bus" | "kereta";
export type GoalId = "orangtua" | "oleholeh" | "reuni";
export type DestId = "kampung" | "nelayan" | "kota";
export type LegAction = "lanjut" | "istirahat" | "pintasan" | "tol" | "bekal";

export const DESTINATIONS: readonly { id: DestId; name: string; legs: number; hint: string }[] = [
  { id: "kampung", name: "Kampung Halaman", legs: 10, hint: "Rute klasik 10 leg." },
  { id: "nelayan", name: "Desa Nelayan", legs: 12, hint: "Lebih jauh, angin laut di ujung jalan." },
  { id: "kota", name: "Kota Keluarga", legs: 14, hint: "Perjalanan terpanjang tahun ini." },
];

export interface Vehicle {
  id: VehicleId;
  name: string;
  fuelCost: number;
  moneyCost: number;
  comfort: number;
  locked?: boolean;
}

export const VEHICLES: readonly Vehicle[] = [
  { id: "motor", name: "Motor", fuelCost: 13, moneyCost: 0, comfort: 0 },
  { id: "mobil", name: "Mobil", fuelCost: 17, moneyCost: 10, comfort: 2 },
  { id: "bus", name: "Bus", fuelCost: 9, moneyCost: 45, comfort: 1, locked: true },
  { id: "kereta", name: "Kereta", fuelCost: 2, moneyCost: 80, comfort: 3, locked: true },
];

export const GOALS: readonly { id: GoalId; name: string; hint: string }[] = [
  { id: "orangtua", name: "Temui Orang Tua", hint: "Bonus bila mood keluarga tetap hangat." },
  { id: "oleholeh", name: "Bawa Oleh-Oleh", hint: "Bonus bila makananmu masih utuh." },
  { id: "reuni", name: "Reuni Keluarga", hint: "Bonus bila staminamu masih kuat." },
];

export const TOTAL_LEGS = 10;

export interface RunState {
  vehicle: VehicleId;
  goal: GoalId;
  destId: DestId;
  legsTotal: number;
  pos: number;
  fuel: number;
  food: number;
  money: number;
  stamina: number;
  mood: number;
  legs: number;
  over: boolean;
  won: boolean;
  notice: string;
}

export function freshRun(vehicle: VehicleId, goal: GoalId, destId: DestId = "kampung"): RunState {
  return {
    vehicle,
    goal,
    destId,
    legsTotal: DESTINATIONS.find((d) => d.id === destId)?.legs ?? TOTAL_LEGS,
    pos: 0,
    fuel: 100,
    food: 80,
    money: 620,
    stamina: 92,
    mood: 72,
    legs: 0,
    over: false,
    won: false,
    notice: "Perjalanan dimulai. Pilih aksi tiap leg: 1 Lanjut, 2 Pintasan, 3 Tol, 4 Istirahat.",
  };
}

interface GameEvent {
  text: string;
  fuel?: number;
  food?: number;
  money?: number;
  stamina?: number;
  mood?: number;
}

const BAD_EVENTS: readonly GameEvent[] = [
  { text: "Ban bocor! Berhenti sebentar untuk tambal.", stamina: -14, money: -25 },
  { text: "Macet horor di pasar tumpah.", stamina: -12, mood: -6 },
  { text: "Hujan deras dan jalan licin.", stamina: -10, fuel: -5 },
  { text: "Jalan rusak berlubang.", stamina: -16, money: -15 },
  { text: "Penyekatan untuk perbaikan jalan.", food: -8, mood: -5 },
  { text: "Kabut tebal, jarak pandang turun.", stamina: -8 },
  { text: "Jembatan sempit antre panjang.", stamina: -10, mood: -4 },
  { text: "Hujan deras di tikungan pegunungan.", stamina: -12, food: -6 },
];

const GOOD_EVENTS: readonly GameEvent[] = [
  { text: "Warga memberi gorengan hangat di perempatan.", food: 14, mood: 8 },
  { text: "Jalan lancar, bonus waktu.", stamina: 6, mood: 6 },
  { text: "Tumpangan kebaikan: diajak makan di warung.", food: 18, money: -10 },
  { text: "Rest area bersih dan murah.", stamina: 16, mood: 6, money: -15 },
  { text: "Ibu penjual kopi membekali perjalananmu.", food: 10, mood: 10 },
  { text: "Anak kecil melambaikan tangan dari halte.", mood: 12 },
];

function clamp01(v: number): number {
  return Math.max(0, Math.min(100, Math.round(v)));
}

function applyEvent(state: RunState, ev: GameEvent): void {
  state.fuel = clamp01(state.fuel + (ev.fuel ?? 0));
  state.food = clamp01(state.food + (ev.food ?? 0));
  state.money = Math.max(-999, state.money + (ev.money ?? 0));
  state.stamina = clamp01(state.stamina + (ev.stamina ?? 0));
  state.mood = clamp01(state.mood + (ev.mood ?? 0));
  state.notice = ev.text;
}

export function resolveLeg(state: RunState, action: LegAction, rng: RandomFn): RunState {
  if (state.over) return state;
  const vehicle = VEHICLES.find((v) => v.id === state.vehicle) ?? VEHICLES[0]!;
  const next: RunState = { ...state };
  next.legs += 1;
  let progressed = false;

  if (action === "bekal") {
    if (next.food < 15) {
      next.notice = "Bekal tidak cukup untuk dibagi. Cari warung saat istirahat.";
      return next;
    }
    next.food = clamp01(next.food - 15);
    next.stamina = clamp01(next.stamina + 22);
    next.mood = clamp01(next.mood + 5);
    next.notice = "Makan bekal di bahu jalan. Tenaga pulih, hati hangat.";
    return next;
  }
  if (action === "istirahat") {
    next.stamina = clamp01(next.stamina + 30);
    next.mood = clamp01(next.mood + 10);
    next.food = clamp01(next.food - 10);
    next.fuel = clamp01(next.fuel + 45);
    next.money -= 45;
    next.notice = "Istirahat di rest area: makan, isi bensin, badan segar lagi.";
    if (rng() < 0.4) {
      applyEvent(next, GOOD_EVENTS[Math.floor(rng() * GOOD_EVENTS.length)]!);
    }
  } else {
    const fuelCost = Math.round(
      vehicle.fuelCost * (action === "tol" ? 0.7 : action === "pintasan" ? 1.4 : 1),
    );
    next.fuel = clamp01(next.fuel - fuelCost);
    next.money -= vehicle.moneyCost + (action === "tol" ? 60 : 0);
    next.food = clamp01(next.food - 8);
    next.stamina = clamp01(next.stamina - (action === "pintasan" ? 24 : action === "tol" ? 8 : 15) + vehicle.comfort);
    next.mood = clamp01(next.mood - 3);
    next.pos = Math.min(next.legsTotal, next.pos + (action === "pintasan" ? 2 : 1));
    progressed = true;
    next.notice = action === "pintasan" ? "Jalur tikus ditempuh — lebih jauh, lebih berisiko." : action === "tol" ? "Melaju di tol yang relatif sepi." : "Jalan terus menuju kampung.";
    const chance = action === "pintasan" ? 0.8 : action === "tol" ? 0.25 : 0.5;
    if (rng() < chance) {
      const pool = rng() < 0.72 ? BAD_EVENTS : GOOD_EVENTS;
      applyEvent(next, pool[Math.floor(rng() * pool.length)]!);
    }
  }

  if (progressed && next.pos >= next.legsTotal) {
    next.over = true;
    next.won = true;
    next.notice = "Sampai kampung! Keluarga menyambut di depan rumah.";
    return next;
  }
  if (next.stamina <= 0) {
    next.over = true;
    next.won = false;
    next.notice = "Pingsan di perjalanan. Mudik tahun ini gagal — coba lagi tahun depan.";
    return next;
  }
  if (next.fuel <= 0 && next.money < 20) {
    next.over = true;
    next.won = false;
    next.notice = "Bensin habis dan uang tidak cukup. Perjalanan berhenti di tengah jalan.";
    return next;
  }
  return next;
}

export function runScore(state: RunState): number {
  if (!state.won) return 0;
  let score = Math.round((state.fuel + state.food + state.stamina + state.mood) / 4) * 4;
  if (state.goal === "orangtua" && state.mood >= 50) score += 120;
  if (state.goal === "oleholeh" && state.food >= 30) score += 120;
  if (state.goal === "reuni" && state.stamina >= 30) score += 120;
  score -= state.legs * 4;
  return Math.max(0, Math.min(999, score));
}
