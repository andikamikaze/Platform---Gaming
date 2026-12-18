/*
 * Ship Simulator play session: the live ship, the open world, the clock, the
 * contract board and the saved shipping company. Rules and physics live in
 * logic.ts; the scene only renders this state, forwards input and opens the
 * port dialogs. Progress is stored under gamespace.v2.ship-simulator.
 */
import {
  FIXED_DT,
  HULL_MAX,
  MINUTES_PER_SECOND,
  MOOR_SPEED,
  START_CLOCK,
  UPGRADES,
  type ActiveContract,
  type ContractOffer,
  type DeliveryResult,
  type ShipState,
  type TrafficShipState,
  type UpgradeId,
  type Upgrades,
  type Weather,
  acceptOffer,
  checkBerth,
  createShip,
  createTraffic,
  freshUpgrades,
  fuelCapacity,
  generateOffers,
  nearestPort,
  payoutFor,
  shipParams,
  snapToBerth,
  stepShip,
  stepTraffic,
  trafficBodies,
  upgradeCost,
  weatherAt,
} from "./logic";
import {
  type Berth,
  type Port,
  type World,
  clamp,
  portById,
  portInRange,
  WORLD,
} from "./world";

const STORAGE_KEY = "gamespace.v2.ship-simulator";
const SCHEMA = 2;
const START_MONEY = 25000;
const REPAIR_PRICE = 45;
const TOW_FEE = 5000;
const SAVE_INTERVAL_S = 8;

export type MessageTone = "info" | "warn" | "good";

export interface ShipStats {
  deliveries: number;
  failed: number;
  distance: number;
  earnings: number;
}

export interface ShipProgress {
  schema: number;
  money: number;
  reputation: number;
  fuel: number;
  hull: number;
  upgrades: Upgrades;
  contract: ActiveContract | null;
  pos: { x: number; y: number; heading: number } | null;
  clockMin: number;
  stats: ShipStats;
}

export interface DockingPermission {
  portId: string;
  berthIndex: number;
}

export interface PortSnapshot {
  port: Port;
  berth: Berth | null;
  money: number;
  fuel: number;
  fuelCapacity: number;
  hull: number;
  reputation: number;
  contract: ActiveContract | null;
  deliveryReady: boolean;
}

export interface UpgradeSnapshot {
  id: UpgradeId;
  name: string;
  desc: string;
  level: number;
  maxLevel: number;
  cost: number;
  affordable: boolean;
}

export interface ShipSessionEvents {
  onHud?: () => void;
  onMessage?: (text: string, tone?: MessageTone) => void;
  /** Fired when the ship moors (port id) or casts off (null). */
  onDocked?: (portId: string | null) => void;
  onDelivery?: (result: DeliveryResult) => void;
  onSunk?: () => void;
}

export function freshProgress(): ShipProgress {
  return {
    schema: SCHEMA,
    money: START_MONEY,
    reputation: 0,
    fuel: fuelCapacity(freshUpgrades()),
    hull: HULL_MAX,
    upgrades: freshUpgrades(),
    contract: null,
    pos: null,
    clockMin: START_CLOCK,
    stats: { deliveries: 0, failed: 0, distance: 0, earnings: 0 },
  };
}

function loadProgress(): ShipProgress {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null") as Partial<ShipProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const fresh = freshProgress();
    const upgrades = { ...fresh.upgrades };
    for (const key of Object.keys(upgrades) as UpgradeId[]) {
      const level = Math.floor(Number(raw.upgrades?.[key]) || 0);
      upgrades[key] = clamp(level, 0, 4);
    }
    const contract = raw.contract && typeof raw.contract === "object" ? (raw.contract as ActiveContract) : null;
    return {
      schema: SCHEMA,
      money: Math.max(0, Math.round(Number(raw.money) || 0)),
      reputation: clamp(Math.floor(Number(raw.reputation) || 0), 0, 5),
      fuel: clamp(Number(raw.fuel) || 0, 0, fuelCapacity(upgrades)),
      hull: clamp(Number(raw.hull) || HULL_MAX, 0, HULL_MAX),
      upgrades,
      contract,
      pos:
        raw.pos && Number.isFinite(raw.pos.x) && Number.isFinite(raw.pos.y)
          ? { x: Number(raw.pos.x), y: Number(raw.pos.y), heading: Number(raw.pos.heading) || 0 }
          : null,
      clockMin: Math.max(START_CLOCK, Number(raw.clockMin) || START_CLOCK),
      stats: {
        deliveries: Math.max(0, Math.floor(Number(raw.stats?.deliveries) || 0)),
        failed: Math.max(0, Math.floor(Number(raw.stats?.failed) || 0)),
        distance: Math.max(0, Math.floor(Number(raw.stats?.distance) || 0)),
        earnings: Math.max(0, Math.floor(Number(raw.stats?.earnings) || 0)),
      },
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ShipProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: the company stays in memory for this session */
  }
}

export class ShipSimulatorSession {
  readonly world: World = WORLD;
  ship: ShipState;
  traffic: TrafficShipState[];
  clockMin: number;
  weather: Weather;
  contract: ActiveContract | null;
  dockedPort: string | null = null;
  permission: DockingPermission | null = null;
  upgrades: Upgrades;
  money: number;
  reputation: number;
  stats: ShipStats;
  paused = false;

  private progress: ShipProgress;
  private readonly events: ShipSessionEvents;
  private readonly weatherSeed = 991;
  private offers = new Map<string, ContractOffer[]>();
  private acc = 0;
  private saveAccum = 0;
  private sunkTimer = 0;
  private sunkReported = false;
  private hitCooldown = 0;
  private warnCooldown = 0;
  private lastPortId = "merak";
  private elapsed = 0;

  constructor(events: ShipSessionEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    this.upgrades = { ...this.progress.upgrades };
    this.money = this.progress.money;
    this.reputation = this.progress.reputation;
    this.stats = { ...this.progress.stats };
    this.clockMin = this.progress.clockMin;
    this.contract = this.progress.contract;
    this.weather = weatherAt(this.clockMin, this.weatherSeed);
    this.traffic = createTraffic(this.world);

    const startPort = portById(this.world, "merak") ?? this.world.ports[0]!;
    const spawn = this.progress.pos ?? spawnPoint(startPort);
    this.ship = createShip(spawn.x, spawn.y, spawn.heading);
    this.ship.fuel = this.progress.fuel;
    this.ship.hull = this.progress.hull;
    if (this.contract) {
      this.ship.cargoTons = this.contract.tons;
      this.ship.cargoIntegrity = 1;
    }
  }

  /* ------------------------------- getters ------------------------------- */

  get fuelCapacity(): number {
    return fuelCapacity(this.upgrades);
  }

  get fuelCost(): number {
    const missing = this.fuelCapacity - this.ship.fuel;
    return missing < 1 ? 0 : Math.ceil(missing * 3);
  }

  get repairCost(): number {
    return Math.ceil((HULL_MAX - this.ship.hull) * REPAIR_PRICE);
  }

  get atPort(): Port | null {
    return this.dockedPort ? portById(this.world, this.dockedPort) ?? null : null;
  }

  get nearbyPort(): Port | null {
    return portInRange(this.world, this.ship.x, this.ship.y);
  }

  get deliveryReady(): boolean {
    return Boolean(this.contract && this.dockedPort === this.contract.toPort);
  }

  /* ------------------------------ lifecycle ------------------------------ */

  pause(paused: boolean): void {
    this.paused = paused;
  }

  /** Advances the world in fixed 1/60 s steps. */
  advance(dtReal: number): void {
    if (this.paused) return;
    const dt = clamp(Number.isFinite(dtReal) ? dtReal : 0, 0, 0.1);
    if (dt <= 0) return;
    this.acc += dt;
    let steps = 0;
    while (this.acc >= FIXED_DT && steps < 8) {
      this.tick(FIXED_DT);
      this.acc -= FIXED_DT;
      steps += 1;
    }
    if (steps >= 8) this.acc = 0;
  }

  private tick(dt: number): void {
    this.elapsed += dt;
    this.clockMin += dt * MINUTES_PER_SECOND;
    this.weather = weatherAt(this.clockMin, this.weatherSeed);
    stepTraffic(this.world, this.traffic, dt);

    if (this.dockedPort) {
      // Moored ships still burn clock and idle fuel, but do not move.
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.power *= Math.exp(-dt * 4);
    } else {
      const input = this.rudderInput;
      const report = stepShip(
        this.ship,
        dt,
        input,
        { world: this.world, weather: this.weather, elapsed: this.elapsed, traffic: trafficBodies(this.traffic) },
        shipParams(this.upgrades),
      );
      if (this.hitCooldown > 0) this.hitCooldown -= dt;
      if (report.impact > 2.5 && this.events.onMessage && this.hitCooldown <= 0) {
        this.hitCooldown = 1.6;
        const label =
          report.impact > 8
            ? report.hitKind === "ship"
              ? "Tabrakan dengan kapal lain!"
              : report.hitKind === "rock"
                ? "Karang! Lambung rusak."
                : report.hitKind === "buoy"
                  ? "Menabrak pelampung."
                  : "Kandas / menabrak dermaga!"
            : "Sentuhan keras di lambung.";
        this.events.onMessage(label, "warn");
      }
      if (report.grounded && this.events.onMessage && this.warnCooldown <= 0) {
        this.warnCooldown = 4;
        this.events.onMessage("Air dangkal - kapal menyentuh dasar!", "warn");
      }
      if (report.fuelEmpty && this.events.onMessage && this.warnCooldown <= 0) {
        this.warnCooldown = 4;
        this.events.onMessage("Bahan bakar habis - mesin mati. Panggil bantuan di pelabuhan.", "warn");
      }
      if (report.overheated && this.events.onMessage && this.warnCooldown <= 0) {
        this.warnCooldown = 4;
        this.events.onMessage("Mesin kepanasan - turunkan telegraph!", "warn");
      }
      if (this.warnCooldown > 0) this.warnCooldown -= dt;
    }

    // Sinking takes a few seconds, then the crew abandons ship.
    if (this.ship.sinking) {
      this.sunkTimer += dt;
      if (this.sunkTimer > 3.5 && !this.sunkReported) {
        this.sunkReported = true;
        this.contract = null;
        this.ship.cargoTons = 0;
        this.stats.failed += 1;
        this.reputation = Math.max(0, this.reputation - 1);
        this.events.onSunk?.();
        this.persist();
      }
    }

    this.saveAccum += dt;
    if (this.saveAccum >= SAVE_INTERVAL_S) {
      this.saveAccum = 0;
      this.persist();
    }
  }

  private rudderInput = { left: false, right: false };

  /** Called by the scene every frame with the held keys. */
  setRudder(left: boolean, right: boolean): void {
    this.rudderInput = { left, right };
  }

  /* ------------------------------ controls ------------------------------ */

  telegraph(delta: number): void {
    if (this.dockedPort || this.ship.sinking) return;
    const next = clamp(this.ship.order + delta, -4, 4);
    if (next === this.ship.order) return;
    this.ship.order = next;
    this.events.onHud?.();
  }

  toggleAnchor(): void {
    if (this.dockedPort || this.ship.sinking) return;
    this.ship.anchor = !this.ship.anchor;
    this.message(this.ship.anchor ? "Jangkar diturunkan." : "Jangkar diangkat.", "info");
    this.events.onHud?.();
  }

  /* ------------------------------ docking ------------------------------ */

  requestDocking(): void {
    if (this.dockedPort) {
      this.message("Kapal sudah sandar. Tekan E untuk membuka layanan pelabuhan.", "info");
      return;
    }
    const port = this.nearbyPort;
    if (!port) {
      this.message("Radio: belum ada pelabuhan dalam jangkauan.", "warn");
      return;
    }
    const berth: Berth | undefined = port.berths[0];
    if (!berth) return;
    this.permission = { portId: port.id, berthIndex: berth.index };
    const side = berth.index === 0 ? "kiri" : "kanan";
    this.message(
      `Harbor master ${port.name}: izin sandar di dermaga ${side}. Pelan-pelan, di bawah ${MOOR_SPEED.toFixed(1).replace(".", ",")} m/s, sejajar dermaga.`,
      "good",
    );
    this.events.onHud?.();
  }

  tryMoor(): void {
    if (this.dockedPort) {
      this.unmoor();
      return;
    }
    if (this.ship.anchor) {
      this.toggleAnchor();
    }
    if (!this.permission) {
      this.message("Minta izin sandar dulu (P) dekat pelabuhan.", "info");
      return;
    }
    const port = portById(this.world, this.permission.portId);
    const berth = port?.berths.find((entry) => entry.index === this.permission?.berthIndex);
    if (!port || !berth) return;
    const check = checkBerth(berth, this.ship);
    if (!check.ok) {
      this.message(check.reason ?? "Belum bisa sandar.", "warn");
      return;
    }
    snapToBerth(this.ship, berth);
    this.dockedPort = port.id;
    this.lastPortId = port.id;
    this.message(`Tali terikat di ${port.name}.`, "good");
    this.events.onDocked?.(port.id);
    this.persist();
    this.events.onHud?.();
  }

  private unmoor(): void {
    const port = this.atPort;
    this.dockedPort = null;
    this.permission = null;
    this.ship.order = 0;
    this.ship.power = 0;
    if (port) {
      this.ship.heading = Math.atan2(port.dir.y, port.dir.x);
      this.ship.x += port.dir.x * 14;
      this.ship.y += port.dir.y * 14;
    }
    this.message("Lepas sandar. Hati-hati saat manuver keluar.", "info");
    this.events.onDocked?.(null);
    this.persist();
    this.events.onHud?.();
  }

  /** Unmoor without a dialog (the port panel's "back to sea" action). */
  castOff(): void {
    if (this.dockedPort) this.unmoor();
  }

  /* ------------------------------ contracts ------------------------------ */

  offersFor(portId: string): ContractOffer[] {
    const port = portById(this.world, portId);
    if (!port) return [];
    const hour = Math.floor(this.clockMin / 60);
    const key = `${portId}:${hour}:${this.reputation}`;
    const cached = this.offers.get(key);
    if (cached) return cached;
    const offers = generateOffers(this.world, portId, this.clockMin, this.reputation);
    this.offers.set(key, offers);
    return offers;
  }

  acceptOffer(offerId: string): boolean {
    const port = this.atPort;
    if (!port) return false;
    if (this.contract) {
      this.message("Selesaikan atau batalkan kontrak yang sedang berjalan dulu.", "warn");
      return false;
    }
    const offer = this.offersFor(port.id).find((entry) => entry.id === offerId);
    if (!offer) return false;
    this.contract = acceptOffer(offer, this.clockMin, this.ship.cargoIntegrity);
    this.ship.cargoTons = offer.tons;
    this.ship.cargoIntegrity = 1;
    this.message(`Kargo ${offer.tons} t dimuat. Tujuan: ${portById(this.world, offer.toPort)?.name ?? offer.toPort}.`, "good");
    this.persist();
    this.events.onHud?.();
    return true;
  }

  abandonContract(): void {
    if (!this.contract) return;
    this.contract = null;
    this.ship.cargoTons = 0;
    this.ship.cargoIntegrity = 1;
    this.reputation = Math.max(0, this.reputation - 1);
    this.message("Kontrak dibatalkan. Reputasi turun.", "warn");
    this.persist();
    this.events.onHud?.();
  }

  deliverContract(): DeliveryResult | null {
    if (!this.contract || !this.deliveryReady) return null;
    const result = payoutFor(this.contract, this.clockMin, this.ship.cargoIntegrity);
    this.money += result.totalPay;
    this.reputation = Math.min(5, this.reputation + 1);
    this.stats.deliveries += 1;
    this.stats.distance += Math.round(result.distance);
    this.stats.earnings += result.totalPay;
    this.contract = null;
    this.ship.cargoTons = 0;
    this.ship.cargoIntegrity = 1;
    this.persist();
    this.events.onDelivery?.(result);
    this.events.onHud?.();
    return result;
  }

  /* ------------------------------ port services ------------------------------ */

  buyFuel(): boolean {
    if (!this.atPort?.services.fuel) return false;
    const cost = this.fuelCost;
    if (cost <= 0) {
      this.message("Tangki sudah penuh.", "info");
      return false;
    }
    if (this.money < cost) {
      this.message("Uang tidak cukup untuk isi bahan bakar.", "warn");
      return false;
    }
    this.money -= cost;
    this.ship.fuel = this.fuelCapacity;
    this.message(`Isi bahan bakar penuh (-$${cost.toLocaleString("en-US")}).`, "good");
    this.persist();
    this.events.onHud?.();
    return true;
  }

  repairHull(): boolean {
    if (!this.atPort?.services.repair) return false;
    const cost = this.repairCost;
    if (cost <= 0) {
      this.message("Lambung masih utuh.", "info");
      return false;
    }
    if (this.money < cost) {
      this.message("Uang tidak cukup untuk perbaikan.", "warn");
      return false;
    }
    this.money -= cost;
    this.ship.hull = HULL_MAX;
    this.message(`Perbaikan selesai (-$${cost.toLocaleString("en-US")}).`, "good");
    this.persist();
    this.events.onHud?.();
    return true;
  }

  upgradeSnapshots(): UpgradeSnapshot[] {
    const port = this.atPort;
    return UPGRADES.map((spec) => {
      const level = this.upgrades[spec.id];
      const cost = upgradeCost(spec.id, level);
      return {
        id: spec.id,
        name: spec.name,
        desc: spec.desc,
        level,
        maxLevel: spec.maxLevel,
        cost,
        affordable: Boolean(port?.services.shipyard) && level < spec.maxLevel && this.money >= cost,
      };
    });
  }

  buyUpgrade(id: UpgradeId): boolean {
    const port = this.atPort;
    if (!port?.services.shipyard) {
      this.message("Pelabuhan ini tidak punya galangan kapal.", "warn");
      return false;
    }
    const level = this.upgrades[id];
    if (level >= 4) return false;
    const cost = upgradeCost(id, level);
    if (this.money < cost) {
      this.message("Uang tidak cukup untuk upgrade.", "warn");
      return false;
    }
    this.money -= cost;
    this.upgrades[id] = level + 1;
    if (id === "tank") this.ship.fuel = Math.min(this.ship.fuel, this.fuelCapacity);
    this.message(`Upgrade terpasang (-$${cost.toLocaleString("en-US")}).`, "good");
    this.persist();
    this.events.onHud?.();
    return true;
  }

  /* ------------------------------ cheats ------------------------------ */

  cheatMoney(amount: number): void {
    this.money = Math.max(0, this.money + Math.round(amount));
    this.events.onHud?.();
  }

  cheatFuel(): void {
    this.ship.fuel = this.fuelCapacity;
    this.events.onHud?.();
  }

  cheatRepair(): void {
    this.ship.hull = HULL_MAX;
    this.ship.sinking = false;
    this.sunkTimer = 0;
    this.sunkReported = false;
    this.events.onHud?.();
  }

  /** Cheat: berth instantly at the closest harbour and open its services. */
  cheatDock(portId?: string): void {
    const port = portId ? portById(this.world, portId) : nearestPort(this.world, this.ship.x, this.ship.y);
    if (!port) return;
    const berth = port.berths[0];
    if (!berth) return;
    snapToBerth(this.ship, berth);
    this.dockedPort = port.id;
    this.permission = { portId: port.id, berthIndex: berth.index };
    this.lastPortId = port.id;
    this.message(`Cheat: sandar di ${port.name}.`, "info");
    this.events.onDocked?.(port.id);
    this.persist();
    this.events.onHud?.();
  }

  /* ------------------------------ recovery ------------------------------ */

  /** R key / pause restart: back to the last port's approach, keeping the company. */
  restartToPort(): void {
    const port = portById(this.world, this.lastPortId) ?? this.world.ports[0]!;
    const fuel = this.ship.fuel;
    const hull = this.ship.hull;
    this.dockedPort = null;
    this.permission = null;
    const spawn = spawnPoint(port);
    this.ship = createShip(spawn.x, spawn.y, spawn.heading);
    this.ship.fuel = clamp(fuel, 1, this.fuelCapacity);
    this.ship.hull = Math.max(40, hull);
    if (this.contract) {
      this.ship.cargoTons = this.contract.tons;
      this.ship.cargoIntegrity = 1;
    }
    this.sunkTimer = 0;
    this.sunkReported = false;
    this.message(`Derek ke ${port.name}.`, "info");
    this.events.onDocked?.(null);
    this.events.onHud?.();
  }

  /** After sinking: tow the wreck in, restore some hull, pay the fee. */
  towToPort(): void {
    const port = portById(this.world, this.lastPortId) ?? this.world.ports[0]!;
    const fuel = this.ship.fuel;
    this.money = Math.max(0, this.money - TOW_FEE);
    this.dockedPort = null;
    this.permission = null;
    this.contract = null;
    const towSpawn = spawnPoint(port);
    this.ship = createShip(towSpawn.x, towSpawn.y, towSpawn.heading);
    this.ship.fuel = Math.max(60, fuel);
    this.ship.hull = 40;
    this.sunkTimer = 0;
    this.sunkReported = false;
    this.message(`Kapal diderek ke ${port.name} (-$${TOW_FEE.toLocaleString("en-US")}).`, "info");
    this.events.onDocked?.(null);
    this.persist();
    this.events.onHud?.();
  }

  newGame(): void {
    this.progress = freshProgress();
    this.upgrades = { ...this.progress.upgrades };
    this.money = this.progress.money;
    this.reputation = 0;
    this.stats = { ...this.progress.stats };
    this.clockMin = START_CLOCK;
    this.contract = null;
    this.dockedPort = null;
    this.permission = null;
    this.offers = new Map();
    this.sunkTimer = 0;
    this.sunkReported = false;
    this.lastPortId = "merak";
    const port = this.world.ports[0]!;
    const spawn = spawnPoint(port);
    this.ship = createShip(spawn.x, spawn.y, spawn.heading);
    this.ship.fuel = this.fuelCapacity;
    saveProgress(this.progress);
    this.events.onDocked?.(null);
    this.events.onHud?.();
  }

  /* ------------------------------ persistence ------------------------------ */

  persist(): void {
    this.progress = {
      schema: SCHEMA,
      money: Math.round(this.money),
      reputation: this.reputation,
      fuel: Math.round(this.ship.fuel),
      hull: Math.round(this.ship.hull),
      upgrades: { ...this.upgrades },
      contract: this.contract,
      pos: { x: Math.round(this.ship.x), y: Math.round(this.ship.y), heading: this.ship.heading },
      clockMin: Math.round(this.clockMin),
      stats: { ...this.stats },
    };
    saveProgress(this.progress);
  }

  /* ------------------------------ helpers ------------------------------ */

  message(text: string, tone: MessageTone = "info"): void {
    this.events.onMessage?.(text, tone);
  }

  /** Port panel data for the scene dialogs. */
  portSnapshot(): PortSnapshot | null {
    const port = this.atPort;
    if (!port) return null;
    return {
      port,
      berth: port.berths.find((berth) => berth.portId === port.id) ?? null,
      money: this.money,
      fuel: this.ship.fuel,
      fuelCapacity: this.fuelCapacity,
      hull: this.ship.hull,
      reputation: this.reputation,
      contract: this.contract,
      deliveryReady: this.deliveryReady,
    };
  }

  /** Heading toward the berth the player was told to use, for the guide arrow. */
  permissionBerth(): Berth | null {
    if (!this.permission) return null;
    const port = portById(this.world, this.permission.portId);
    return port?.berths.find((entry) => entry.index === this.permission?.berthIndex) ?? null;
  }

  /** Bearing from the ship to the active contract's destination port. */
  contractBearing(): number | null {
    if (!this.contract) return null;
    const port = portById(this.world, this.contract.toPort);
    if (!port) return null;
    return Math.atan2(port.basin.y - this.ship.y, port.basin.x - this.ship.x);
  }

  contractPort(): Port | null {
    return this.contract ? portById(this.world, this.contract.toPort) ?? null : null;
  }
}

/** Player spawn off a port's approach lane, on the open-mouth side. */
function spawnPoint(port: Port): { x: number; y: number; heading: number } {
  const perp = { x: -port.dir.y, y: port.dir.x };
  const x = port.approach.x - perp.x * 85;
  const y = port.approach.y - perp.y * 85;
  return { x, y, heading: Math.atan2(port.basin.y - y, port.basin.x - x) };
}
