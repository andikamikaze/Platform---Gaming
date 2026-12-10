/*
 * Phaser view for Selling Simulator. All rules live in logic.ts and the
 * campaign state in session.ts; this file draws the warung, the phone apps
 * and the village, and turns pointer/keyboard/pad input into actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  ACHIEVEMENTS,
  DENOMS,
  EMP_NAMES,
  FISH,
  ING_CAP,
  INGREDIENTS,
  ING_IDS,
  JOBS,
  MENU,
  MENU_MAP,
  PHONE_APPS,
  RODS,
  STORIES,
  TRAY_MAX,
  UPGRADES,
  VILLAGERS,
  WEEKDAYS,
  clamp,
  clockStr,
  dailyServeTarget,
  dailyTarget,
  dayInfo,
  fishPool,
  fmt,
  fmtN,
  ingPrice,
  isLebaran,
  isRamadan,
  levelMissions,
  levelReady,
  menuSellPrice,
  orderText,
  partOfDay,
  pasarDeals,
  rollWeather,
  seasonOf,
  stars,
  statusText,
  upgCost,
  type FishDef,
  type SellingAction,
  type SellingState,
} from "./logic";
import { SELLING_LEVELS } from "./levels";
import { SellingSession, type SellingResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");

const WOOD = 0x2b1c10;
const WOOD_2 = 0x3a2417;
const LINE = 0x6b4423;
const GOLD_N = 0xffcf4d;
const CREAM_N = 0xfff3d9;
const GREEN_N = 0x37c26e;
const RED_N = 0xe5533c;
const CREAM = "#fff3d9";
const GOLD = "#ffcf4d";
const GREEN = "#37c26e";
const RED = "#e5533c";
const INK = "#4a2f1b";

const SPOTS: readonly { id: string; icon: string; name: string; sub: string }[] = [
  { id: "warung", icon: "🏪", name: "Warungku", sub: "Kembali jualan" },
  { id: "kolam", icon: "🎣", name: "Kolam Ikan", sub: "Mancing & fishdex" },
  { id: "sawah", icon: "🌾", name: "Sawah", sub: "Kerja panen" },
  { id: "sekolah", icon: "🏫", name: "Sekolah", sub: "Kuis harian" },
  { id: "lapangan", icon: "🎪", name: "Lapangan", sub: "Festival & job" },
  { id: "pasar", icon: "🛒", name: "Pasar Minggu", sub: "Diskon Minggu" },
  { id: "bank", icon: "🏦", name: "Bank Desa", sub: "Pinjaman" },
  { id: "masjid", icon: "🕌", name: "Masjid", sub: "Tenang & rep" },
  { id: "rumah", icon: "🏠", name: "Rumah", sub: "Istirahat / tidur" },
];

interface ShopMetrics {
  w: number;
  h: number;
  u: number;
  wide: boolean;
}

interface ButtonOptions {
  active?: boolean;
  variant?: "primary" | "danger" | "ghost";
}

interface RowAction {
  label: string;
  enabled?: boolean;
  variant?: "primary" | "danger" | "ghost";
  onClick: () => void;
}

interface ListRow {
  label: string;
  detail?: string;
  value?: string;
  valueColor?: string;
  actions?: RowAction[];
}

interface ListContent {
  rows: ListRow[];
  footer?: string;
}

interface DynamicRefs {
  clock?: Phaser.GameObjects.Text;
  patienceBar?: Phaser.GameObjects.Rectangle;
  patienceText?: Phaser.GameObjects.Text;
  marker?: Phaser.GameObjects.Rectangle;
  changeBar?: Phaser.GameObjects.Rectangle;
}

export interface SellingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SellingSimulatorScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SellingSceneHooks;
  private readonly session: SellingSession;
  private root: Phaser.GameObjects.Container | null = null;
  private metricsCache: ShopMetrics = { w: 0, h: 0, u: 1, wide: false };
  private dyn: DynamicRefs = {};
  private markerBounds = { left: 0, width: 0 };
  private hintText = "";
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private lastRev = -1;
  private hudT = 0;
  private ready = false;

  constructor(shell: GameShell, hooks: SellingSceneHooks) {
    super("selling-simulator");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SellingSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.root = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const blocked = this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
    if (!blocked && !this.session.state.over) {
      this.session.tick(Math.min(0.05, delta / 1000));
      this.hudT += delta;
      if (this.hudT > 250) {
        this.hudT = 0;
        this.updateHud();
      }
    }
    if (!blocked && !this.shell.isPaused() && !this.session.state.phoneOpen && this.session.state.view === "warung") this.consumePad();
    if (this.session.state.rev !== this.lastRev) this.renderAll();
    this.updateDynamic();
  }

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.lastRev = -1;
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.lastRev = -1;
    this.renderAll();
    this.updateHud();
  }

  cheat(id: string): void {
    this.session.cheat(id);
    this.lastRev = -1;
    this.renderAll();
    this.updateHud();
  }

  isCheatOn(id: "perfect" | "patient" | "noChange"): boolean {
    return this.session.state.cheat[id];
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.guard(() => this.tryMain());
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      this.guard(() => {
        if (this.session.state.over) this.nextLevel();
        else this.tryMain();
      });
    });
    keyboard.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.guard(() => this.act({ type: "undo" }));
    });
    keyboard.on("keydown-X", () => this.guard(() => this.act({ type: "clear" })));
    keyboard.on("keydown-B", () => this.guard(() => this.act({ type: "wrap" })));
    keyboard.on("keydown-I", () => this.guard(() => this.showHint()));
    keyboard.on("keydown-H", () => this.guard(() => this.hooks.onHelp()));
    keyboard.on("keydown-C", () => this.guard(() => this.hooks.onCheats()));
    keyboard.on("keydown-R", () => {
      if (this.shell.isDialogOpen("result")) this.restartLevel();
      else this.guard(() => this.restartLevel());
    });
    keyboard.on("keydown-N", () => {
      if (this.session.state.over && (this.shell.isDialogOpen("result") || !this.shell.isDialogOpen())) this.nextLevel();
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => this.guard(() => {
        const item = MENU[index];
        if (item) this.act({ type: "pick", id: item.id });
      }));
    });
    keyboard.addCapture("SPACE,ENTER,BACKSPACE,X,B,I,N,R,H,C");
  }

  private guard(fn: () => void): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen()) return;
    fn();
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "main")) this.tryMain();
    if (this.shell.consumePress(0, "undo")) this.act({ type: "undo" });
    if (this.shell.consumePress(0, "wrap")) this.act({ type: "wrap" });
    if (this.shell.consumePress(0, "clear")) this.act({ type: "clear" });
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  private tryMain(): void {
    const state = this.session.state;
    if (state.over) return;
    if (state.frying) this.act({ type: "fryStop" });
    else if (state.phase === "cook") this.act({ type: "stop", pos: state.markerT });
    else this.act({ type: "cook" });
  }

  private act(action: SellingAction): void {
    this.session.apply(action);
    this.renderAll();
  }

  private showHint(): void {
    this.hintText = this.session.hint();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(4000, () => {
      this.hintText = "";
      this.renderAll();
    });
    this.renderAll();
  }

  private onResize(): void {
    this.renderAll();
  }

  /* ------------------------------- result dialog ------------------------------ */

  private showResult(result: SellingResult): void {
    const title = result.cheated
      ? "Day closed (cheated)"
      : result.passed
        ? "Target tercapai!"
        : result.dayEarned >= result.targetProfit
          ? "Omzet cukup, pelanggan kurang"
          : "Warung tutup";
    const tag = result.endless ? " [ENDLESS]" : ` / ${SELLING_LEVELS}`;
    const best = result.best ? " New best!" : "";
    const cheat = result.cheated ? " Cheat run - progress not saved." : "";
    const body =
      `Hari ${result.level}${tag} - ${result.levelName}. ` +
      `Pemasukan ${fmt(result.dayEarned)} · Pengeluaran ${fmt(result.daySpent)} · Laba ${fmt(result.profit)}. ` +
      `Pelanggan ${result.dayServed}/${result.targetServed} · Target omzet ${fmt(result.targetProfit)}.` +
      `${best}${cheat}`;
    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        { label: result.passed ? "Replay" : "Retry", variant: result.passed ? undefined : "primary", onClick: () => this.restartLevel() },
        { label: result.endless ? "Next endless day" : "Next level", variant: result.passed ? "primary" : undefined, onClick: () => this.nextLevel() },
      ],
    });
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    if (!this.ready) return;
    const state = this.session.state;
    this.shell.setChip("level", state.levelEndless ? `E${state.day}` : `${state.day}/${SELLING_LEVELS}`);
    this.shell.setChip("money", fmt(state.money));
    this.shell.setChip("rep", `${Math.round(state.rep)} ${"★".repeat(stars(state)) || "-"}`);
    this.shell.setChip("clock", clockStr(state.time));
    this.shell.setChip("target", `${fmt(dailyTarget(state))} · ${dailyServeTarget(state)}org`);
    this.shell.setChip("best", fmt(Math.max(state.best, this.session.bestProfit)));
    this.shell.setChip("weather", state.weather);
    this.shell.setChip("status", statusText(state));
  }

  /* -------------------------------- rendering ------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    this.dyn = {};
    this.markerBounds = { left: 0, width: 0 };
    this.lastRev = this.session.state.rev;
    const m = this.metrics();
    this.metricsCache = m;
    const state = this.session.state;
    if (state.phoneOpen) this.drawPhone(m);
    else if (state.view === "desa") this.drawVillage(m);
    else this.drawShop(m);
  }

  private metrics(): ShopMetrics {
    const w = this.scale.width;
    const h = this.scale.height;
    const u = clamp(Math.min(w / 440, h / 660), 0.6, 1.6);
    return { w, h, u, wide: w >= 760 && w / Math.max(1, h) >= 1.15 };
  }

  private fs(size: number): number {
    return Math.max(6.5, size * this.metricsCache.u);
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color = TEXT,
    originX = 0,
    originY = 0,
    wrap?: number,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.round(this.fs(size) * 10) / 10}px`,
        color,
        fontStyle: "bold",
        ...(wrap ? { wordWrap: { width: Math.max(20, wrap) } } : {}),
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    stroke?: number,
    radius = 4,
    alpha = 1,
  ): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(fill, alpha);
    g.fillRoundedRect(x, y, Math.max(1, w), Math.max(1, h), radius);
    if (stroke !== undefined) {
      g.lineStyle(1, stroke, 1);
      g.strokeRoundedRect(x, y, Math.max(1, w), Math.max(1, h), radius);
    }
    return g;
  }

  private hit(x: number, y: number, w: number, h: number, onClick: () => void): void {
    const zone = this.add.zone(x + w / 2, y + h / 2, Math.max(2, w), Math.max(2, h)).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    this.root?.add(zone);
  }

  private button(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    enabled: boolean,
    onClick: () => void,
    options: ButtonOptions = {},
  ): void {
    const { active = false, variant } = options;
    const fill = variant === "primary" ? 0xf0a92e : variant === "danger" ? 0x7f2d24 : active ? 0x3d4a26 : WOOD;
    const stroke = active || variant === "primary" ? GOLD_N : LINE;
    const color = variant === "primary" ? "#3a2417" : enabled || active ? CREAM : "#7a6a52";
    this.box(x, y, w, h, fill, stroke, 4, enabled || active ? 1 : 0.5);
    const size = Math.min(9.5, h * 0.42, (w / Math.max(4, label.length)) * 1.7);
    this.label(x + w / 2, y + h / 2, label, Math.max(6.2, size), color, 0.5, 0.5);
    if (enabled) this.hit(x, y, w, h, onClick);
  }

  private trim(value: string, max: number): string {
    return value.length > max ? `${value.slice(0, max - 1)}…` : value;
  }

  /* ---------------------------------- shop ---------------------------------- */

  private drawShop(m: ShopMetrics): void {
    const pad = 6 * m.u;
    const gap = 4 * m.u;
    const fullW = m.w - pad * 2;
    let y = pad;

    const cardH = (m.wide ? 58 : 66) * m.u;
    this.drawCustomerCard(m, pad, y, fullW, cardH);
    y += cardH + gap;

    const controlsH = 16 * m.u;
    this.drawControls(m, pad, y, fullW, controlsH);
    y += controlsH + gap;

    if (m.wide) {
      const colGap = 6 * m.u;
      const leftW = (fullW - colGap) * 0.54;
      const rightX = pad + leftW + colGap;
      const rightW = fullW - leftW - colGap;
      let ly = y;
      ly += this.drawMenu(m, pad, ly, leftW) + gap;
      this.drawIngredients(m, pad, ly, leftW);
      let ry = y;
      ry += this.drawPlate(m, rightX, ry, rightW) + gap;
      const actionsH = 18 * m.u;
      this.drawActions(m, rightX, ry, rightW, actionsH);
      ry += actionsH + gap;
      const barH = this.drawBar(m, rightX, ry, rightW);
      ry += barH + (barH > 0 ? gap : 0);
      const noteH = 20 * m.u;
      this.drawNote(m, rightX, ry, rightW, noteH);
      ry += noteH + gap;
      if (this.session.state.change) {
        const changeH = this.drawChange(m, rightX, ry, rightW);
        this.drawCloseRow(m, rightX, ry + changeH + gap, rightW);
      } else {
        ry += this.drawLedger(m, rightX, ry, rightW) + gap;
        this.drawPacksAndClose(m, rightX, ry, rightW);
      }
      return;
    }

    y += this.drawMenu(m, pad, y, fullW) + gap;
    y += this.drawIngredients(m, pad, y, fullW) + gap;
    y += this.drawPlate(m, pad, y, fullW) + gap;
    const actionsH = 18 * m.u;
    this.drawActions(m, pad, y, fullW, actionsH);
    y += actionsH + gap;
    const barH = this.drawBar(m, pad, y, fullW);
    y += barH + (barH > 0 ? gap : 0);
    const noteH = 22 * m.u;
    this.drawNote(m, pad, y, fullW, noteH);
    y += noteH + gap;
    if (this.session.state.change) {
      const changeH = this.drawChange(m, pad, y, fullW);
      this.drawCloseRow(m, pad, y + changeH + gap, fullW);
    } else {
      y += this.drawLedger(m, pad, y, fullW) + gap;
      this.drawPacksAndClose(m, pad, y, fullW);
    }
  }

  private drawCustomerCard(m: ShopMetrics, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    this.box(x, y, w, h, CREAM_N, LINE, 6);
    this.box(x, y, w, 4 * m.u, RED_N, undefined, 2);

    const customer = state.customer;
    if (customer) {
      const tags = `${customer.bungkus ? " · 🥡 bungkus" : ""}${customer.big ? " · BORONGAN" : ""}`;
      this.label(x + 6 * m.u, y + 6 * m.u, this.trim(`${customer.name}${tags}`, 48), 9, "#8e2318");
      this.dyn.patienceText = this.label(x + w - 6 * m.u, y + 6 * m.u, `${Math.round(customer.patience)}%`, 8, "#8a6d1a", 1, 0);
      this.label(x + 6 * m.u, y + 18 * m.u, this.trim(`"Minta ${orderText(customer.items)}."`, 90), 7.6, INK, 0, 0, w - 12 * m.u);
      const barY = y + h - 9 * m.u;
      this.box(x + 6 * m.u, barY, w - 12 * m.u, 5 * m.u, 0xeee3c8, undefined, 2.5);
      this.dyn.patienceBar = this.add
        .rectangle(x + 6 * m.u, barY, w - 12 * m.u, 5 * m.u, GREEN_N)
        .setOrigin(0, 0);
      this.root?.add(this.dyn.patienceBar);
    } else {
      this.label(x + 6 * m.u, y + 6 * m.u, '🍛 Warung "Sumber Rasa"', 9, "#8e2318");
      this.label(x + w - 6 * m.u, y + 6 * m.u, statusText(state), 8, "#8a6d1a", 1, 0);
      this.dyn.clock = this.label(
        x + 6 * m.u,
        y + 19 * m.u,
        `${partOfDay(state)} · ${clockStr(state.time)} · ${state.weather}${state.blackoutT > 0 ? " · ⚡ mati listrik" : ""}`,
        7.6,
        INK,
      );
    }

    const info = dayInfo(state.day);
    const season = seasonOf(state.day);
    const flags = `${isRamadan(state.day) ? " · Ramadan" : ""}${isLebaran(state.day) ? " · Lebaran" : ""}`;
    this.label(
      x + 6 * m.u,
      y + h - 16 * m.u,
      this.trim(`${season.icon} ${season.name} · ${WEEKDAYS[info.wd] ?? "-"} tgl ${info.dom} · ${state.levelName}${flags}`, 96),
      6.8,
      "#6b4a2f",
      0,
      0,
      w - 12 * m.u,
    );
  }

  private drawControls(m: ShopMetrics, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    const gap = 3 * m.u;
    const bw = (w - gap * 4) / 5;
    const labels = [
      { text: "📱 HP", onClick: () => this.act({ type: "phone" }) },
      { text: "🗺️ Desa", onClick: () => this.act({ type: "village" }) },
      { text: `⏩ x${state.speed}`, onClick: () => this.act({ type: "speed" }) },
      { text: "📣 Promo", onClick: () => this.act({ type: "promo" }) },
      { text: "💡 Hint", onClick: () => this.showHint() },
    ];
    labels.forEach((item, index) => {
      this.button(x + index * (bw + gap), y, bw, h, item.text, true, item.onClick);
    });
  }

  private drawMenu(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const cols = w > 460 * m.u ? 6 : 4;
    const gap = 3 * m.u;
    const tileW = (w - gap * (cols - 1)) / cols;
    const tileH = (w > 460 * m.u ? 40 : 44) * m.u;
    const rows = Math.ceil(MENU.length / cols);
    MENU.forEach((item, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const tx = x + col * (tileW + gap);
      const ty = y + row * (tileH + gap);
      const count = state.stock[item.id] ?? 0;
      const canCook =
        (state.ing[item.ing] ?? 0) > 0 && (!item.fry || (!state.frying && (state.ing.minyak ?? 0) > 0));
      this.box(tx, ty, tileW, tileH, WOOD_2, LINE, 5, count <= 0 ? 0.5 : 1);
      this.label(tx + 3 * m.u, ty + 1 * m.u, item.emoji, 11);
      this.label(tx + tileW - 3 * m.u, ty + 2 * m.u, String(count), 7.4, count <= 0 ? RED : CREAM, 1, 0);
      this.label(tx + 3 * m.u, ty + 14 * m.u, this.trim(item.name, cols > 4 ? 12 : 10), 6.4, CREAM, 0, 0, tileW - 5 * m.u);
      this.label(tx + 3 * m.u, ty + 23 * m.u, fmt(menuSellPrice(state, item.id)), 6.4, GOLD);
      this.button(
        tx + 2 * m.u,
        ty + tileH - 12 * m.u,
        tileW - 4 * m.u,
        10 * m.u,
        `${item.fry ? "🔥" : "🍲"} ${INGREDIENTS[item.ing]?.emoji ?? ""}`,
        canCook,
        () => this.act({ type: "cookTray", id: item.id }),
      );
      this.hit(tx, ty, tileW, tileH - 13 * m.u, () => this.act({ type: "pick", id: item.id }));
    });
    return rows * (tileH + gap);
  }

  private drawIngredients(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const cols = w > 460 * m.u ? 6 : 4;
    const gap = 3 * m.u;
    const pillW = (w - gap * (cols - 1)) / cols;
    const pillH = 16 * m.u;
    const rows = Math.ceil(ING_IDS.length / cols);
    ING_IDS.forEach((id, index) => {
      const ingredient = INGREDIENTS[id];
      if (!ingredient) return;
      const col = index % cols;
      const row = Math.floor(index / cols);
      const px = x + col * (pillW + gap);
      const py = y + row * (pillH + gap);
      const cost = ingPrice(state, id) * 2;
      const enabled = state.money >= cost;
      this.box(px, py, pillW, pillH, CREAM_N, LINE, 8, enabled ? 1 : 0.45);
      this.label(px + 3 * m.u, py + 2.5 * m.u, `${ingredient.emoji}${state.ing[id] ?? 0}`, 6.8, INK);
      this.label(px + pillW - 3 * m.u, py + 3 * m.u, fmtN(cost), 5.9, "#9c6a12", 1, 0);
      if (enabled) this.hit(px, py, pillW, pillH, () => this.act({ type: "buyIng", id }));
    });
    return rows * (pillH + gap);
  }

  private drawPlate(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const gap = 3 * m.u;
    const slot = Math.min(30 * m.u, (w - gap * (TRAY_MAX - 1)) / TRAY_MAX);
    for (let index = 0; index < TRAY_MAX; index += 1) {
      const id = state.plate[index];
      const sx = x + index * (slot + gap);
      this.box(sx, y, slot, slot, id ? CREAM_N : 0xffffff, id ? GOLD_N : LINE, 5, id ? 1 : 0.08);
      if (id) this.label(sx + slot / 2, y + slot / 2, MENU_MAP[id]?.emoji ?? "?", slot * 0.5, INK, 0.5, 0.5);
    }
    let exact = "";
    if (state.customer && state.plate.length) {
      exact = sameOrderText(state.plate, state.customer.items)
        ? "✓ sesuai pesanan"
        : state.plate.length > state.customer.items.length
          ? "terlalu banyak"
          : "belum lengkap";
    }
    this.label(x + w, y + slot / 2, exact, 6.5, exact.startsWith("✓") ? GREEN : MUTED, 1, 0.5);
    return slot;
  }

  private drawActions(m: ShopMetrics, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    const gap = 3 * m.u;
    const bw = (w - gap * 3) / 4;
    const canMain =
      state.phase === "prep" ? Boolean(state.customer && state.plate.length) : state.phase === "cook" || Boolean(state.frying);
    this.button(x, y, bw, h, "Undo", state.phase === "prep" && state.plate.length > 0, () => this.act({ type: "undo" }));
    this.button(
      x + bw + gap,
      y,
      bw,
      h,
      state.frying ? "Angkat" : state.phase === "cook" ? "Stop!" : "Masak",
      canMain,
      () => this.tryMain(),
      { variant: "primary" },
    );
    this.button(
      x + (bw + gap) * 2,
      y,
      bw,
      h,
      "Bungkus",
      state.phase === "prep" && state.plate.includes("nasi"),
      () => this.act({ type: "wrap" }),
    );
    this.button(x + (bw + gap) * 3, y, bw, h, "Clear", state.plate.length > 0, () => this.act({ type: "clear" }));
  }

  private drawBar(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const frying = Boolean(state.frying);
    if (!frying && state.phase !== "cook") return 0;
    const barH = 15 * m.u;
    this.box(x, y, w, barH, WOOD, LINE, 8);
    const zoneStart = frying ? 0.65 : 0.4;
    const zoneEnd = frying ? 0.9 : 0.6;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(0xffffff, 0.18);
    g.fillRect(x + zoneStart * w, y, (zoneEnd - zoneStart) * w, barH);
    g.lineStyle(1, 0xffffff, 0.7);
    g.strokeRect(x + zoneStart * w, y, (zoneEnd - zoneStart) * w, barH);
    const pos = frying && state.frying ? state.frying.t / 100 : state.markerT;
    this.dyn.marker = this.add.rectangle(x + clamp(pos, 0, 1) * w, y - 2 * m.u, 4 * m.u, barH + 4 * m.u, 0x1d1d24).setOrigin(0.5, 0);
    this.root?.add(this.dyn.marker);
    this.markerBounds = { left: x, width: w };
    this.label(
      x,
      y + barH + 2 * m.u,
      frying ? "Angkat di zona hijau 65–90% (sempurna 72–85%)" : "Stop marker tepat di tengah!",
      6.4,
      "#ffe9a8",
    );
    return barH + 10 * m.u;
  }

  private drawNote(m: ShopMetrics, x: number, y: number, w: number, h: number): void {
    const note = this.hintText || this.session.state.last.text || "";
    if (!note) return;
    const color = this.hintText ? GOLD : "#ffe0a8";
    this.label(x, y, this.trim(note, Math.max(40, Math.floor(w / (6.2 * m.u)) * 1.6)), 6.6, color, 0, 0, w);
    void h;
  }

  private drawChange(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const change = state.change;
    if (!change) return 0;
    const h = 86 * m.u;
    this.box(x, y, w, h, CREAM_N, GOLD_N, 6);
    this.label(
      x + 5 * m.u,
      y + 3 * m.u,
      this.trim(`💵 Bayar ${fmt(change.total)} · uang ${fmt(change.bill)} · beri ${fmt(change.due - change.given)}`, 70),
      7,
      INK,
      0,
      0,
      w - 10 * m.u,
    );
    const gap = 2 * m.u;
    const cols = 4;
    const bw = (w - 10 * m.u - gap * (cols - 1)) / cols;
    const bh = 14 * m.u;
    DENOMS.forEach((denom, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      this.button(
        x + 5 * m.u + col * (bw + gap),
        y + 14 * m.u + row * (bh + gap),
        bw,
        bh,
        fmt(denom),
        change.given + denom <= change.due,
        () => this.act({ type: "denom", value: denom }),
      );
    });
    const footY = y + h - 26 * m.u;
    this.label(x + 5 * m.u, footY, `Terima: ${fmt(change.given)}`, 6.6, INK);
    const fw = 44 * m.u;
    this.button(x + w - 5 * m.u - fw * 3 - gap * 2, footY - 2 * m.u, fw, 12 * m.u, "Berikan", true, () => this.act({ type: "giveChange" }), {
      variant: "primary",
    });
    this.button(x + w - 5 * m.u - fw * 2 - gap, footY - 2 * m.u, fw, 12 * m.u, "Reset", true, () => this.act({ type: "resetChange" }));
    this.button(x + w - 5 * m.u - fw, footY - 2 * m.u, fw, 12 * m.u, "Lewati", true, () => this.act({ type: "skipChange" }));
    this.box(x + 5 * m.u, y + h - 8 * m.u, w - 10 * m.u, 4 * m.u, 0xe5d9c0, undefined, 2);
    this.dyn.changeBar = this.add
      .rectangle(x + 5 * m.u, y + h - 8 * m.u, w - 10 * m.u, 4 * m.u, GREEN_N)
      .setOrigin(0, 0);
    this.root?.add(this.dyn.changeBar);
    return h;
  }

  private drawLedger(m: ShopMetrics, x: number, y: number, w: number): number {
    const state = this.session.state;
    const profit = state.dayEarned - state.daySpent;
    const pct = clamp(Math.round((state.dayEarned / Math.max(1, dailyTarget(state))) * 100), 0, 100);
    const rowH = 10 * m.u;
    const rows: Array<[string, string, string]> = [
      ["Pemasukan", `+${fmt(state.dayEarned)}`, GREEN],
      ["Pengeluaran", `-${fmt(state.daySpent)}`, RED],
      ["Laba hari ini", fmt(profit), CREAM],
    ];
    rows.forEach(([label, value, color], index) => {
      this.label(x, y + index * rowH, label, 6.6, "#e8d3a8");
      this.label(x + w, y + index * rowH, value, 6.6, color, 1, 0);
    });
    const barY = y + rows.length * rowH + 2 * m.u;
    this.box(x, barY, w, 4 * m.u, 0xffffff, undefined, 2, 0.14);
    const fill = this.add.rectangle(x, barY, w, 4 * m.u, GREEN_N).setOrigin(0, 0);
    fill.setScale(pct / 100, 1);
    this.root?.add(fill);
    this.label(x + w / 2, barY + 5 * m.u, `Target ${pct}% · ${fmt(dailyTarget(state))}`, 6.2, "#e8d3a8", 0.5, 0);
    return rows.length * rowH + 12 * m.u;
  }

  private drawPacksAndClose(m: ShopMetrics, x: number, y: number, w: number): void {
    const state = this.session.state;
    const rowH = 13 * m.u;
    let yy = y;
    state.packs.slice(0, 2).forEach((pack, index) => {
      this.label(x, yy + 2 * m.u, this.trim(`🥡 ${pack.sig.replace(/\+/g, " + ")} ×${pack.count}`, 40), 6.4, CREAM);
      this.button(x + w - 56 * m.u, yy, 56 * m.u, rowH - 2 * m.u, `Jual ${fmtN(Math.round((pack.value * 0.8) / 500) * 500)}`, true, () =>
        this.act({ type: "sellPack", index }),
      );
      yy += rowH;
    });
    this.button(x, yy + 2 * m.u, w, 15 * m.u, state.over ? "Tutup" : "Tutup warung", !state.over, () => this.act({ type: "closeDay" }), {
      variant: "danger",
    });
  }

  private drawCloseRow(m: ShopMetrics, x: number, y: number, w: number): void {
    const over = this.session.state.over;
    this.button(x, y, w, 15 * m.u, over ? "Tutup" : "Tutup warung", !over, () => this.act({ type: "closeDay" }), {
      variant: "danger",
    });
  }

  /* ---------------------------------- phone ---------------------------------- */

  private drawPhone(m: ShopMetrics): void {
    const state = this.session.state;
    const pad = 6 * m.u;
    this.box(0, 0, m.w, m.h, BACKGROUND, undefined, 0);
    this.box(pad, pad, m.w - pad * 2, m.h - pad * 2, WOOD, LINE, 8);
    const x = pad + 5 * m.u;
    const y = pad + 5 * m.u;
    const w = m.w - pad * 2 - 10 * m.u;
    this.label(x, y, "📱 HP Warung", 10, GOLD);
    this.button(x + w - 48 * m.u, y - 2 * m.u, 48 * m.u, 14 * m.u, "Tutup", true, () => this.act({ type: "phoneClose" }));

    let nx = x;
    let ny = y + 18 * m.u;
    const appH = 13 * m.u;
    const appW = Math.min(58 * m.u, (w - 3 * m.u * 7) / 8);
    for (const [id, icon, name] of PHONE_APPS) {
      if (nx + appW > x + w + 0.5) {
        nx = x;
        ny += appH + 2 * m.u;
      }
      this.button(nx, ny, appW, appH, `${icon}${name}`, true, () => this.act({ type: "phoneApp", app: id }), {
        active: state.phoneApp === id,
      });
      nx += appW + 2 * m.u;
    }
    ny += appH + 6 * m.u;
    this.drawPhoneApp(m, state.phoneApp, x, ny, w, pad + m.h - pad - 5 * m.u - ny);
  }

  private drawPhoneApp(m: ShopMetrics, app: string, x: number, y: number, w: number, h: number): void {
    if (app === "home") {
      this.drawPhoneHome(m, x, y, w);
      return;
    }
    if (app === "kalender") {
      this.drawCalendar(m, x, y, w);
      return;
    }
    const content = this.phoneRows(app);
    this.drawList(m, x, y, w, h, content.rows, content.footer);
  }

  private drawPhoneHome(m: ShopMetrics, x: number, y: number, w: number): void {
    const state = this.session.state;
    const heroH = 38 * m.u;
    this.box(x, y, w, heroH, 0x33200f, GOLD_N, 6);
    this.label(x + 6 * m.u, y + 2 * m.u, fmt(state.money), 15, "#8dff9f");
    const info = dayInfo(state.day);
    this.label(
      x + 6 * m.u,
      y + 22 * m.u,
      `Level ${state.level} · ${stars(state)}★ · ${WEEKDAYS[info.wd] ?? "-"}, tgl ${info.dom}`,
      7,
      "#ffe9a8",
    );
    const gy = y + heroH + 6 * m.u;
    const cols = 3;
    const gap = 3 * m.u;
    const bw = (w - gap * (cols - 1)) / cols;
    const bh = 22 * m.u;
    PHONE_APPS.filter(([id]) => id !== "home").forEach(([id, icon, name], index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      this.button(x + col * (bw + gap), gy + row * (bh + gap), bw, bh, `${icon} ${name}`, true, () =>
        this.act({ type: "phoneApp", app: id }),
      );
    });
    void m;
  }

  private drawCalendar(m: ShopMetrics, x: number, y: number, w: number): void {
    const state = this.session.state;
    const info = dayInfo(state.day);
    const season = seasonOf(state.day);
    this.label(x, y, `${season.icon} ${season.name} · Tahun ${info.year}`, 8, TEXT);
    this.label(
      x,
      y + 10 * m.u,
      `${WEEKDAYS[info.wd] ?? "-"}, tanggal ${info.dom} · ${state.weather}`,
      6.8,
      MUTED,
    );
    const gap = 2 * m.u;
    const cellW = (w - gap * 6) / 7;
    const cellH = 20 * m.u;
    const top = y + 20 * m.u;
    for (let day = 1; day <= 28; day += 1) {
      const col = (day - 1) % 7;
      const row = Math.floor((day - 1) / 7);
      const cx = x + col * (cellW + gap);
      const cy = top + row * (cellH + gap);
      const today = day === info.dom;
      this.box(cx, cy, cellW, cellH, today ? GOLD_N : 0xffffff, EDGE, 4, today ? 1 : 0.08);
      this.label(cx + cellW / 2, cy + 2 * m.u, String(day), 7, today ? "#3a2417" : CREAM, 0.5, 0);
      const event = day === 17 ? "🧹" : day === 28 ? "🎉" : "";
      if (event) this.label(cx + cellW / 2, cy + 10 * m.u, event, 6.5, INK, 0.5, 0);
    }
    this.label(
      x,
      top + 4 * (cellH + gap),
      "17: Kerja Bakti · 28: Festival · Minggu: Pasar Minggu diskon 10%.",
      6.4,
      MUTED,
      0,
      0,
      w,
    );
    this.label(
      x,
      top + 4 * (cellH + gap) + 8 * m.u,
      isRamadan(state.day) ? "🌙 Bulan Ramadan: siang sepi, 16-19 ramai takjil!" : isLebaran(state.day) ? "🎉 Lebaran! THR & pembeli ramai." : "",
      6.4,
      GOLD,
      0,
      0,
      w,
    );
  }

  private phoneRows(app: string): ListContent {
    const state = this.session.state;
    switch (app) {
      case "belanja":
        return {
          rows: ING_IDS.map((id) => {
            const ingredient = INGREDIENTS[id];
            const cost = ingPrice(state, id) * 2;
            return {
              label: `${ingredient?.emoji ?? ""} ${ingredient?.name ?? id}`,
              detail: `stok ${state.ing[id] ?? 0}`,
              value: fmt(cost),
              actions: [
                {
                  label: "+2",
                  enabled: state.money >= cost,
                  onClick: () => this.act({ type: "buyIng", id }),
                },
              ],
            };
          }),
          footer: `Kapasitas bahan ${ING_CAP}. Harga berubah tiap minggu${dayInfo(state.day).wd === 6 ? " · Pasar Minggu -10%" : ""}.`,
        };
      case "harga":
        return {
          rows: [
            ...[80, 90, 100, 110, 120, 130].map((value) => ({
              label: `Markup ${value}%`,
              value: state.markup === value ? "AKTIF" : "",
              actions: [
                {
                  label: state.markup === value ? "✓" : "Set",
                  enabled: state.markup !== value,
                  onClick: () => this.act({ type: "markup", value }),
                },
              ],
            })),
            ...MENU.map((item) => ({ label: `${item.emoji} ${item.name}`, value: fmt(menuSellPrice(state, item.id)) })),
          ],
          footer: "Markup mempengaruhi harga jual, tip, dan kesabaran pelanggan.",
        };
      case "upgrade": {
        const rows: ListRow[] = UPGRADES.map((upgrade) => {
          const owned = Boolean(state.upgrades[upgrade.id]);
          const cost = upgCost(state, upgrade);
          return {
            label: `${upgrade.icon} ${upgrade.name}`,
            detail: `Lv${upgrade.lv} · ${upgrade.desc}`,
            actions: [
              {
                label: owned ? "✓" : state.level < upgrade.lv ? `Lv${upgrade.lv}` : fmtN(cost),
                enabled: !owned && state.level >= upgrade.lv && state.money >= cost,
                onClick: () => this.act({ type: "buyUpgrade", id: upgrade.id }),
              },
            ],
          };
        });
        state.employees.forEach((name, index) => {
          rows.push({
            label: `🧑‍💼 ${name}`,
            actions: [{ label: "Pecat", variant: "danger", onClick: () => this.act({ type: "fire", index }) }],
          });
        });
        if (state.employees.length < 10) {
          const cost = 250000 + 60000 * state.employees.length;
          rows.push({
            label: `Rekrut ${EMP_NAMES[state.employees.length] ?? "karyawan"}`,
            detail: "Gaji 25rb/hari · auto-serve",
            value: fmt(cost),
            actions: [{ label: "Hire", enabled: state.money >= cost, onClick: () => this.act({ type: "hire" }) }],
          });
        }
        return { rows, footer: "Naik level warung dengan menyelesaikan misi." };
      }
      case "dompet": {
        const profit = state.dayEarned - state.daySpent;
        return {
          rows: [
            { label: "Saldo", value: fmt(state.money) },
            { label: "Masuk hari ini", value: `+${fmt(state.dayEarned)}`, valueColor: GREEN },
            { label: "Keluar hari ini", value: `-${fmt(state.daySpent)}`, valueColor: RED },
            { label: "Laba hari ini", value: fmt(profit) },
            ...state.packs.map((pack, index) => ({
              label: `🥡 ${pack.sig.replace(/\+/g, " + ")} ×${pack.count}`,
              actions: [
                {
                  label: `Jual ${fmtN(Math.round((pack.value * 0.8) / 500) * 500)}`,
                  onClick: () => this.act({ type: "sellPack", index }),
                },
              ],
            })),
          ],
          footer: state.packs.length ? "Nasi bungkus dijual 80% dari nilai." : "Belum ada bungkus. Susun piring + Bungkus.",
        };
      }
      case "kas":
        return {
          rows: state.kas.slice(0, 30).map((entry) => ({
            label: `H${entry.d} ${entry.t} ${entry.l}`,
            value: `${entry.a >= 0 ? "+" : "-"}${fmtN(Math.abs(entry.a))}`,
            valueColor: entry.a >= 0 ? GREEN : RED,
          })),
          footer: state.kas.length ? "Buku kas 30 transaksi terakhir." : "Belum ada transaksi.",
        };
      case "misi": {
        const missions = levelMissions(state);
        const rows: ListRow[] = [];
        if (levelReady(state)) {
          rows.push({
            label: "🎉 Semua misi selesai!",
            actions: [{ label: "Naik Level!", variant: "primary", onClick: () => this.act({ type: "levelUp" }) }],
          });
        }
        missions.forEach((mission) => {
          rows.push({
            label: `${mission.icon} ${mission.label}`,
            detail: `${fmtN(Math.min(mission.cur, mission.tgt))}/${fmtN(mission.tgt)}`,
            value: mission.cur >= mission.tgt ? "✓" : "",
            valueColor: GREEN,
          });
        });
        return { rows, footer: state.level >= 10 ? "Level warung maksimal." : `Level warung ${state.level} · selesaikan 5 misi untuk naik.` };
      }
      case "hutang": {
        const rows: ListRow[] = [];
        if (state.loan.amt > 0) {
          rows.push({
            label: "🏦 Pinjaman bank",
            detail: `Jatuh tempo H${state.loan.due}${state.day > state.loan.due ? " · TELAT" : ""}`,
            value: fmt(state.loan.amt),
            actions: [
              {
                label: "Lunasi",
                enabled: state.money >= state.loan.amt,
                onClick: () => this.act({ type: "repay" }),
              },
            ],
          });
        } else {
          rows.push({
            label: "🏦 Pinjam bank",
            detail: "500rb cair, kembali 550rb / 7 hari",
            actions: [{ label: "Pinjam", onClick: () => this.act({ type: "borrow" }) }],
          });
        }
        state.hutang.forEach((debt, index) => {
          rows.push({
            label: `🙏 ${debt.n}`,
            detail: `H${debt.d}${debt.late ? " · telat" : ""}`,
            value: fmt(debt.amt),
            actions: debt.late
              ? [
                  { label: "Tagih", onClick: () => this.act({ type: "tagih", index }) },
                  { label: "Ikhlas", variant: "primary", onClick: () => this.act({ type: "ikhlas", index }) },
                ]
              : [],
          });
        });
        return { rows, footer: "Kasbon warga otomatis lunas sebagian saat tutup hari." };
      }
      case "kontak": {
        const rows: ListRow[] = [];
        for (const villager of VILLAGERS) {
          const affinity = state.affinity[villager.id] ?? 0;
          const storyIndex = state.stories[villager.id] ?? 0;
          const story = (STORIES[villager.id] ?? [])[storyIndex];
          rows.push({
            label: `${villager.icon} ${villager.name}`,
            detail: `❤️${affinity} · cerita ${storyIndex}/${(STORIES[villager.id] ?? []).length} · fav ${MENU_MAP[villager.fav]?.name ?? villager.fav}`,
            actions: [
              { label: "Ngobrol", onClick: () => this.act({ type: "talk", id: villager.id }) },
              { label: "Hadiah", onClick: () => this.act({ type: "gift", id: villager.id }) },
              ...(story && affinity >= story.req
                ? [{ label: "Cerita", variant: "primary" as const, onClick: () => this.act({ type: "story", id: villager.id }) }]
                : []),
            ],
          });
        }
        return { rows, footer: "Hadiah menu favorit menambah kedekatan & reputasi." };
      }
      case "wishlist":
        return {
          rows: state.wishes.map((wish) => {
            const villager = VILLAGERS.find((v) => v.id === wish.v);
            const item = MENU_MAP[wish.id];
            const has = (state.stock[wish.id] ?? 0) > 0;
            return {
              label: `${villager?.icon ?? "👤"} ${villager?.name ?? wish.v} ingin ${item?.emoji ?? ""} ${item?.name ?? wish.id}`,
              detail: has ? "Stok tersedia" : "Stok habis",
              actions: [
                {
                  label: "Hadiahkan",
                  enabled: has,
                  onClick: () => this.act({ type: "giftWish", v: wish.v, id: wish.id }),
                },
              ],
            };
          }),
          footer: "Wishlist reset harian. Hadiah wishlist memberi bonus Rp5.000.",
        };
      case "ulasan": {
        const average = state.reviews.length
          ? (state.reviews.reduce((sum, review) => sum + review.s, 0) / state.reviews.length).toFixed(1)
          : "-";
        return {
          rows: state.reviews.map((review) => ({
            label: `${review.n} ${"★".repeat(review.s)}${"☆".repeat(5 - review.s)}`,
            detail: `${review.t} · H${review.d}`,
          })),
          footer: `${average}★ · ${state.reviews.length} ulasan`,
        };
      }
      case "prestasi":
        return {
          rows: ACHIEVEMENTS.map((achievement) => ({
            label: `${achievement.icon} ${achievement.name}`,
            value: state.ach.includes(achievement.id) ? "✓" : "…",
            valueColor: state.ach.includes(achievement.id) ? GREEN : MUTED,
          })),
          footer: `${state.ach.length}/${ACHIEVEMENTS.length} prestasi`,
        };
      case "peringkat": {
        const rows = [
          { n: "Warung Bu Tejo", om: 9200000 + 520000 * (state.day - 1) },
          { n: "Toko Bang Jaya", om: 7600000 + 430000 * (state.day - 1) },
          { n: "Warung Kang Ohan", om: 5900000 + 360000 * (state.day - 1) },
          { n: "Toserba Makmur", om: 4700000 + 300000 * (state.day - 1) },
          { n: "Warung Kamu", om: state.stats.earned, me: true },
        ].sort((a, b) => b.om - a.om);
        return {
          rows: rows.map((row, index) => ({
            label: `${index + 1}. ${row.n}`,
            value: fmt(row.om),
            valueColor: row.me ? GOLD : CREAM,
          })),
          footer: "Peringkat omzet kampung.",
        };
      }
      case "panduan":
        return {
          rows: [
            { label: "Loop", detail: "masak/goreng → sajikan pelanggan → dapat uang & reputasi → belanja bahan → upgrade/level up." },
            { label: "Kembalian/QRIS", detail: "beri kembalian pas untuk tip. QRIS bisa otomatis." },
            { label: "Level/Misi", detail: "selesaikan 5 misi untuk naik level, dapat bonus & buka upgrade." },
            { label: "Desa", detail: "mancing/fishdex, kerja sampingan, kuis, festival tgl 28, kontak/wishlist/cerita." },
            { label: "Save", detail: "progres campaign tersimpan di gamespace.v2." },
          ],
        };
      default:
        return { rows: [{ label: "App tidak dikenal." }] };
    }
  }

  private drawList(
    m: ShopMetrics,
    x: number,
    y: number,
    w: number,
    h: number,
    rows: readonly ListRow[],
    footer?: string,
  ): void {
    const state = this.session.state;
    const rowH = Math.max(20 * m.u, 23 * m.u);
    const footerH = footer ? 12 * m.u : 0;
    const pagerH = 12 * m.u;
    const perPage = Math.max(1, Math.floor((h - footerH - pagerH) / rowH));
    const pages = Math.max(1, Math.ceil(rows.length / perPage));
    const page = clamp(state.phonePage, 0, pages - 1);
    const slice = rows.slice(page * perPage, page * perPage + perPage);
    let yy = y;
    for (const row of slice) {
      this.box(x, yy, w, rowH - 2 * m.u, 0xffffff, undefined, 4, 0.06);
      const actions = row.actions ?? [];
      const actionW = 52 * m.u;
      const actionsTotal = actions.length * (actionW + 2 * m.u);
      this.label(x + 4 * m.u, yy + 2 * m.u, this.trim(row.label, actionsTotal > 0 ? 34 : 52), 7, CREAM);
      if (row.detail) this.label(x + 4 * m.u, yy + 11 * m.u, this.trim(row.detail, actionsTotal > 0 ? 40 : 60), 5.9, "#c9b58f");
      if (row.value && actionsTotal === 0) {
        this.label(x + w - 4 * m.u, yy + 3 * m.u, row.value, 7, row.valueColor ?? GOLD, 1, 0);
      }
      let ax = x + w - 4 * m.u - actionsTotal;
      for (const action of actions) {
        this.button(ax, yy + 2 * m.u, actionW, rowH - 6 * m.u, action.label, action.enabled !== false, action.onClick, {
          variant: action.variant,
        });
        ax += actionW + 2 * m.u;
      }
      yy += rowH;
    }
    if (footer) this.label(x, y + h - footerH - pagerH, this.trim(footer, Math.floor(w / (5.6 * m.u))), 5.9, "#c9b58f", 0, 0, w);
    if (pages > 1) {
      const py = y + h - pagerH;
      this.button(x, py, 34 * m.u, pagerH - m.u, "◀", page > 0, () => {
        state.phonePage = page - 1;
        this.renderAll();
      });
      this.label(x + 40 * m.u, py + 2 * m.u, `${page + 1}/${pages}`, 6.2, MUTED);
      this.button(x + w - 34 * m.u, py, 34 * m.u, pagerH - m.u, "▶", page < pages - 1, () => {
        state.phonePage = page + 1;
        this.renderAll();
      });
    }
  }

  /* ---------------------------------- village --------------------------------- */

  private drawVillage(m: ShopMetrics): void {
    const state = this.session.state;
    const pad = 6 * m.u;
    const info = dayInfo(state.day);
    const season = seasonOf(state.day);
    this.box(0, 0, m.w, m.h, BACKGROUND, undefined, 0);
    this.label(pad, pad, "🗺️ Peta Kampung", 10, TEXT);
    this.label(
      m.w - pad,
      pad + 2 * m.u,
      `${season.icon} ${season.name} · ${WEEKDAYS[info.wd] ?? "-"} ${clockStr(state.time)}`,
      6.6,
      MUTED,
      1,
      0,
    );

    const gap = 3 * m.u;
    const cols = 3;
    const bw = (m.w - pad * 2 - gap * (cols - 1)) / cols;
    const bh = 17 * m.u;
    const activeSpot = state.mini ? miniSpot(state.mini.type) : "";
    SPOTS.forEach((spot, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      this.button(
        pad + col * (bw + gap),
        pad + 16 * m.u + row * (bh + gap),
        bw,
        bh,
        `${spot.icon} ${spot.name}`,
        true,
        () => this.act({ type: "spot", spot: spot.id }),
        { active: spot.id === activeSpot },
      );
    });
    const spotsH = 3 * (bh + gap);
    const top = pad + 16 * m.u + spotsH + 4 * m.u;
    const contentH = m.h - top - pad;
    this.box(pad, top, m.w - pad * 2, contentH, 0xffffff, EDGE, 6, 0.05);

    const mini = state.mini;
    if (mini) {
      this.drawMini(m, mini, pad + 4 * m.u, top + 4 * m.u, m.w - pad * 2 - 8 * m.u, contentH - 8 * m.u);
      return;
    }
    if (info.wd === 6) {
      const deals = pasarDeals(state.day);
      const rows: ListRow[] = deals.map((deal) => {
        const bought = state.pasarBought[deal.k] === state.day;
        const cost = Math.max(1000, Math.round((ingPrice(state, deal.item.ing) * 0.5) / 50) * 50);
        return {
          label: `${deal.item.emoji} ${deal.item.name}`,
          detail: "paket hemat",
          value: fmt(cost),
          actions: [
            {
              label: bought ? "Habis" : "Beli",
              enabled: !bought,
              onClick: () => this.act({ type: "pasarBuy", k: deal.k, pid: deal.item.id }),
            },
          ],
        };
      });
      this.label(pad + 8 * m.u, top + 6 * m.u, "🛒 Pasar Kaget Minggu", 8, GOLD);
      this.drawList(m, pad + 8 * m.u, top + 16 * m.u, m.w - pad * 2 - 16 * m.u, contentH - 22 * m.u, rows);
      return;
    }
    this.label(
      pad + 8 * m.u,
      top + 6 * m.u,
      "Tip: Kolam untuk mancing/fishdex, Sawah/Sekolah untuk kerja & kuis, Lapangan untuk festival (tgl 28).",
      6.4,
      MUTED,
      0,
      0,
      m.w - pad * 2 - 16 * m.u,
    );
  }

  private drawMini(m: ShopMetrics, mini: NonNullable<SellingState["mini"]>, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    switch (mini.type) {
      case "fish": {
        const pool = fishPool(state);
        const dex = Object.keys(state.fishdex).length;
        const inventory = state.fish.map((id) => FISH.find((f) => f.id === id)).filter((f): f is FishDef => Boolean(f));
        const value = inventory.reduce((sum, fish) => sum + fish.value, 0);
        this.label(x, y, `🎣 Kolam Ikan · ${RODS[state.rod]?.name ?? "-"}`, 8, GOLD);
        this.label(x, y + 10 * m.u, `Fishdex ${dex}/${FISH.length} · ember ${inventory.length} · ${fmt(value)}`, 6.6, CREAM);
        this.label(x, y + 18 * m.u, this.trim(mini.msg ?? "", 70), 6.6, "#ffe0a8", 0, 0, w);
        let by = y + 28 * m.u;
        const bw = w / 3 - 2 * m.u;
        if (mini.phase === "bite") {
          this.button(x, by, bw, 16 * m.u, "TARIK!", true, () => this.act({ type: "fishHook" }), { variant: "primary" });
        } else if (mini.phase === "wait") {
          this.button(x, by, bw, 16 * m.u, "...menunggu...", false, () => undefined);
        } else {
          this.button(x, by, bw, 16 * m.u, "Lempar Kail", true, () => this.act({ type: "fishCast" }));
        }
        this.button(x + bw + 2 * m.u, by, bw, 16 * m.u, "Jual Ikan", state.fish.length > 0, () => this.act({ type: "fishSell" }));
        this.button(x + (bw + 2 * m.u) * 2, by, bw, 16 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        if (state.rod < RODS.length - 1) {
          const rod = RODS[state.rod + 1];
          if (rod) {
            const cost = Math.round(rod.cost * (state.perks.rodDisc ? 0.75 : 1));
            this.button(x, by + 18 * m.u, w, 14 * m.u, `Upgrade ${rod.name} · ${fmt(cost)}`, state.money >= cost, () =>
              this.act({ type: "fishRod" }),
            );
          }
        }
        this.label(x, by + 34 * m.u, `Ikan tersedia: ${pool.map((fish) => fish.icon).join(" ") || "-"}`, 6.2, MUTED);
        void h;
        return;
      }
      case "job":
      case "fest": {
        const job = mini.type === "job" && mini.id ? JOBS[mini.id] : undefined;
        const title = job ? `${job.icon} ${job.name}` : mini.kind === "karung" ? "🏃 Balap Karung" : "🍘 Makan Kerupuk";
        this.label(x, y, title, 8, GOLD);
        if (job) this.label(x, y + 10 * m.u, job.desc, 6.4, CREAM);
        this.label(x, y + 18 * m.u, `Taps ${mini.taps ?? 0}/${mini.goal ?? 0} · sisa ${Math.ceil(mini.left ?? 0)}s`, 6.6, CREAM);
        this.box(x, y + 27 * m.u, w, 5 * m.u, 0xffffff, undefined, 2.5, 0.14);
        const fill = this.add.rectangle(x, y + 27 * m.u, w, 5 * m.u, GREEN_N).setOrigin(0, 0);
        fill.setScale(clamp((mini.taps ?? 0) / Math.max(1, mini.goal ?? 1), 0, 1), 1);
        this.root?.add(fill);
        if (mini.done) {
          this.label(x, y + 36 * m.u, mini.msg ?? "", 6.6, GOLD);
          this.button(x, y + 46 * m.u, w, 15 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        } else {
          this.button(
            x,
            y + 36 * m.u,
            w,
            18 * m.u,
            "TAP!",
            true,
            () => this.act({ type: mini.type === "job" ? "jobTap" : "festTap" }),
            { variant: "primary" },
          );
        }
        return;
      }
      case "quiz":
      case "festQuiz": {
        const questions = mini.qs ?? [];
        const question = questions[mini.qi ?? 0];
        this.label(x, y, mini.type === "quiz" ? "🏫 Kuis Sekolah" : "🎪 Cerdas Cermat", 8, GOLD);
        this.label(x, y + 10 * m.u, `Soal ${(mini.qi ?? 0) + 1}/${questions.length} · Skor ${mini.score ?? 0}`, 6.4, MUTED);
        if (!question || mini.done) {
          this.label(x, y + 20 * m.u, mini.msg ?? "", 6.6, CREAM);
          this.button(x, y + 30 * m.u, w, 15 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
          return;
        }
        this.label(x, y + 20 * m.u, question.q, 7.4, CREAM, 0, 0, w);
        question.a.forEach((answer, index) => {
          this.button(x, y + 32 * m.u + index * 16 * m.u, w, 14 * m.u, answer, true, () =>
            this.act({ type: mini.type === "quiz" ? "quizAnswer" : "festQuizAnswer", index }),
          );
        });
        return;
      }
      case "jobpick": {
        this.label(x, y, "💪 Kerja Sampingan", 8, GOLD);
        const rows: ListRow[] = (mini.jobs ?? []).map((id) => {
          const job = JOBS[id];
          const done = state.jobDay[id] === state.day;
          return {
            label: `${job?.icon ?? ""} ${job?.name ?? id}`,
            detail: `${fmt(job?.pay ?? 0)} · -${job?.en ?? 0} energi`,
            actions: [
              {
                label: done ? "Selesai" : "Kerja",
                enabled: !done,
                onClick: () => this.act({ type: "jobStart", id }),
              },
            ],
          };
        });
        this.drawList(m, x, y + 12 * m.u, w, h - 26 * m.u, rows);
        this.button(x, y + h - 14 * m.u, w, 13 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        return;
      }
      case "festpick": {
        const isFest = dayInfo(state.day).dom === 28;
        this.label(x, y, "🎪 Lapangan Desa", 8, GOLD);
        this.label(
          x,
          y + 10 * m.u,
          isFest ? "Festival hari ini! Pilih lomba:" : "Festival diadakan tanggal 28. Kerja bakti tetap bisa.",
          6.4,
          CREAM,
          0,
          0,
          w,
        );
        const options = [
          { id: "kerupuk", label: "🍘 Makan Kerupuk", prize: "30rb" },
          { id: "karung", label: "🏃 Balap Karung", prize: "35rb" },
          { id: "cerdas", label: "🧠 Cerdas Cermat", prize: "60rb" },
        ];
        options.forEach((option, index) => {
          this.button(x, y + 22 * m.u + index * 16 * m.u, w * 0.62, 14 * m.u, `${option.label} · ${option.prize}`, isFest, () =>
            this.act({ type: "festStart", id: option.id }),
          );
        });
        this.button(x, y + 22 * m.u + 3 * 16 * m.u, w * 0.62, 14 * m.u, "🧹 Kerja Bakti", state.jobDay.bakti !== state.day, () =>
          this.act({ type: "jobStart", id: "bakti" }),
        );
        this.button(x, y + h - 14 * m.u, w, 13 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        return;
      }
      case "bank": {
        const total = state.hutang.reduce((sum, debt) => sum + debt.amt, 0);
        this.label(x, y, "🏦 Bank Desa", 8, GOLD);
        this.label(x, y + 10 * m.u, `Saldo ${fmt(state.money)} · piutang ${fmt(total)} · pinjaman ${fmt(state.loan.amt)}`, 6.4, CREAM);
        if (state.loan.amt > 0) {
          this.button(x, y + 20 * m.u, w, 14 * m.u, `Lunasi pinjaman ${fmt(state.loan.amt)}`, state.money >= state.loan.amt, () =>
            this.act({ type: "repay" }),
          );
        } else {
          this.button(x, y + 20 * m.u, w, 14 * m.u, "Pinjam Rp500.000", true, () => this.act({ type: "borrow" }));
        }
        const rows: ListRow[] = state.hutang.map((debt, index) => ({
          label: `🙏 ${debt.n}`,
          detail: `H${debt.d}${debt.late ? " · telat" : ""}`,
          value: fmt(debt.amt),
          actions: debt.late
            ? [
                { label: "Tagih", onClick: () => this.act({ type: "tagih", index }) },
                { label: "Ikhlas", variant: "primary", onClick: () => this.act({ type: "ikhlas", index }) },
              ]
            : [],
        }));
        this.drawList(m, x, y + 40 * m.u, w, h - 56 * m.u, rows);
        this.button(x, y + h - 14 * m.u, w, 13 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        return;
      }
      case "rumah": {
        this.label(x, y, "🏠 Rumah", 8, GOLD);
        this.label(
          x,
          y + 10 * m.u,
          `Energi ${Math.round(state.energy)}% · Hari ${state.day} · ${clockStr(state.time)} · besok ${rollWeather(state.day + 1)}`,
          6.4,
          CREAM,
        );
        this.label(x, y + 20 * m.u, "Tidur menutup hari, membayar gaji, memproses kasbon/pinjaman, lalu mulai hari berikutnya.", 6.2, MUTED, 0, 0, w);
        this.button(x, y + 32 * m.u, w, 14 * m.u, "😴 Tidur & Ganti Hari", true, () => this.act({ type: "sleep" }), { variant: "primary" });
        this.button(x, y + 48 * m.u, w, 14 * m.u, "☕ Istirahat (+15 energi, -30 menit)", state.energy < 100, () =>
          this.act({ type: "restHome" }),
        );
        this.button(x, y + h - 14 * m.u, w, 13 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        return;
      }
      case "masjid": {
        const prayed = state.prayedDay === state.day;
        const sedekahDone = state.sedekahDay === state.day;
        const info = dayInfo(state.day);
        const jumatNow = info.wd === 4 && state.time >= 11 * 60 && state.time <= 13 * 60;
        this.label(x, y, "🕌 Masjid Kampung", 8, GOLD);
        this.label(x, y + 10 * m.u, `Reputasi ${Math.round(state.rep)} · Energi ${Math.round(state.energy)}% · ${prayed ? "sudah doa" : "belum"}`,
          6.4, CREAM);
        this.label(
          x,
          y + 20 * m.u,
          jumatNow ? "🕌 Waktu Sholat Jumat! Bonus doa lebih besar." : "Berdoa memberi bonus kecil sekali sehari. Sholat Jumat (Jumat 11:00-13:00) lebih besar.",
          6.2,
          MUTED,
          0,
          0,
          w,
        );
        this.button(x, y + 36 * m.u, w, 14 * m.u, prayed ? "Sudah berdoa hari ini" : `🙏 Doa & Tenang (+${jumatNow ? 5 : 2} rep, +${jumatNow ? 20 : 10} energi)`, !prayed, () => this.act({ type: "pray" }));
        this.button(x, y + 52 * m.u, w, 14 * m.u, sedekahDone ? "Sudah sedekah hari ini" : "🤲 Sedekah Rp5.000 (+3 rep)", !sedekahDone && state.money >= 5000, () => this.act({ type: "sedekah" }));
        this.button(x, y + h - 14 * m.u, w, 13 * m.u, "Tutup", true, () => this.act({ type: "miniClose" }));
        return;
      }
      default:
        return;
    }
  }

  /* --------------------------------- dynamic -------------------------------- */

  private updateDynamic(): void {
    const state = this.session.state;
    if (this.dyn.clock) this.dyn.clock.setText(`${partOfDay(state)} · ${clockStr(state.time)} · ${state.weather}${state.blackoutT > 0 ? " · ⚡ mati listrik" : ""}`);
    if (this.dyn.patienceText && state.customer) this.dyn.patienceText.setText(`${Math.round(clamp(state.customer.patience, 0, 100))}%`);
    if (this.dyn.patienceBar && state.customer) {
      const patience = clamp(state.customer.patience, 0, 100);
      this.dyn.patienceBar.setScale(patience / 100, 1);
      this.dyn.patienceBar.setFillStyle(patience > 50 ? GREEN_N : patience > 25 ? 0xf0a92e : RED_N);
    }
    if (this.dyn.marker) {
      const pos = state.frying ? state.frying.t / 100 : state.markerT;
      this.dyn.marker.x = this.markerBounds.left + clamp(pos, 0, 1) * this.markerBounds.width;
    }
    if (this.dyn.changeBar && state.change) {
      this.dyn.changeBar.setScale(clamp(state.change.left / state.change.span, 0, 1), 1);
    }
  }
}

/* ---------------------------------- helpers --------------------------------- */

function miniSpot(type: string): string {
  switch (type) {
    case "fish":
      return "kolam";
    case "job":
    case "jobpick":
      return "sawah";
    case "quiz":
      return "sekolah";
    case "fest":
    case "festQuiz":
    case "festpick":
      return "lapangan";
    case "bank":
      return "bank";
    case "rumah":
      return "rumah";
    case "masjid":
      return "masjid";
    default:
      return "";
  }
}

function sameOrderText(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.slice().sort().join(",") === b.slice().sort().join(",");
}
