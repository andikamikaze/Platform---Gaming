/*
 * Phaser view for Kelola Kos. All rules live in logic.ts and the campaign
 * state in session.ts; this file reproduces the legacy canvas layout (960x640
 * design space, scaled to fit) - the boarding house, the HUD, the tabbed
 * management panel and the room dialog - and turns pointer, wheel, keyboard
 * and touch-pad input into session actions.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CITIES,
  CLASSES,
  FACILITIES,
  FLOOR_COST,
  HELP_LINES,
  PERKS,
  PILE_CAP_MONTHS,
  PRESTIGE_REQ,
  QUESTS,
  SHOP,
  TALENTS,
  TENANT_MAP,
  TROPHIES,
  clamp,
  currentClass,
  facilityCost,
  facilityLevels,
  formatClock,
  formatMoney,
  formatTime,
  franchiseManagerCost,
  franchiseTierCost,
  kosRate,
  maxRoomLevel,
  perkCost,
  prestigeGain,
  renovateCost,
  resetIn,
  roomRent,
  royaltyRate,
  upgradeCost,
  type KosActionResult,
  type KosRoom,
  type QuestPeriodKey,
} from "./logic";
import { KOS_LEVELS } from "./levels";
import { KelolaKosSession, type KosCheatId, type KosResult } from "./session";

const W = 960;
const H = 640;
const PANEL = { x: 622, y: 56, w: 330, h: 576, top: 166, bottom: 600 } as const;

const TEXT = "#e2e8f0";
const MUTED = "#94a3b8";
const GOLD = "#fbbf24";
const GREEN = "#4ade80";
const DARK_INK = "#1f2937";

const colorCache = new Map<string, number>();
function col(css: string): number {
  const cached = colorCache.get(css);
  if (cached !== undefined) return cached;
  const hex = css.startsWith("#") ? css.slice(1) : css;
  const value = Number.parseInt(hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex, 16) || 0;
  colorCache.set(css, value);
  return value;
}

function lerpColor(from: number, to: number, t: number): number {
  const a = [(from >> 16) & 255, (from >> 8) & 255, from & 255];
  const b = [(to >> 16) & 255, (to >> 8) & 255, to & 255];
  const c = a.map((v, i) => Math.round(v + ((b[i] ?? 0) - v) * t));
  return ((c[0] ?? 0) << 16) | ((c[1] ?? 0) << 8) | (c[2] ?? 0);
}

type TabKey =
  | "bangun"
  | "fasilitas"
  | "quest"
  | "prestasi"
  | "toko"
  | "waralaba"
  | "renovasi"
  | "peringkat"
  | "bantuan";

const TABS: readonly { key: TabKey; icon: string }[] = [
  { key: "bangun", icon: "🏗️" },
  { key: "fasilitas", icon: "✨" },
  { key: "quest", icon: "🎯" },
  { key: "prestasi", icon: "🏅" },
  { key: "toko", icon: "🛒" },
  { key: "waralaba", icon: "🏙️" },
  { key: "renovasi", icon: "🔄" },
  { key: "peringkat", icon: "🏆" },
  { key: "bantuan", icon: "❓" },
];

const SUB_QUEST: readonly QuestPeriodKey[] = ["daily", "weekly", "monthly"];
const QUEST_LABEL: Record<QuestPeriodKey, string> = { daily: "Harian", weekly: "Mingguan", monthly: "Bulanan" };

type PrestasiKey = "trofi" | "bakat" | "perk";
const SUB_PRESTASI: readonly PrestasiKey[] = ["trofi", "bakat", "perk"];
const PRESTASI_LABEL: Record<PrestasiKey, string> = { trofi: "🏅 Trofi", bakat: "⭐ Bakat", perk: "🔧 Perk" };

const PAD_CONTROLS = ["up", "down", "left", "right", "collect", "upgrade", "renovate", "hint"] as const;

interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
  fn: () => void;
}

interface RoomDynamic {
  pileText: Phaser.GameObjects.Text;
  pileBar: Phaser.GameObjects.Rectangle;
  moodBar: Phaser.GameObjects.Rectangle;
}

interface DynamicRefs {
  money?: Phaser.GameObjects.Text;
  rate?: Phaser.GameObjects.Text;
  stars?: Phaser.GameObjects.Text;
  dollars?: Phaser.GameObjects.Text;
  rating?: Phaser.GameObjects.Text;
  occupancy?: Phaser.GameObjects.Text;
  targetBar?: Phaser.GameObjects.Rectangle;
  bottomTotal?: Phaser.GameObjects.Text;
  rent?: Phaser.GameObjects.Text;
  boost?: Phaser.GameObjects.Text;
  magnet?: Phaser.GameObjects.Text;
}

interface ToastEntry {
  msg: string;
  until: number;
}

export interface KosSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class KelolaKosScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: KosSceneHooks;
  private readonly session: KelolaKosSession;

  private root: Phaser.GameObjects.Container | null = null;
  private skyLayer: Phaser.GameObjects.Container | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private panelLayer: Phaser.GameObjects.Container | null = null;
  private modalLayer: Phaser.GameObjects.Container | null = null;
  private toastLayer: Phaser.GameObjects.Container | null = null;
  private panelContent: Phaser.GameObjects.Container | null = null;
  private panelMask: Phaser.GameObjects.Graphics | null = null;
  private layer: Phaser.GameObjects.Container | null = null;

  private boardRegions: Region[] = [];
  private panelRegions: Region[] = [];
  private modalRegions: Region[] = [];
  private regions: Region[] = [];

  private tab: TabKey = "bangun";
  private subQuest: QuestPeriodKey = "daily";
  private subPrestasi: PrestasiKey = "trofi";
  private scroll: Record<TabKey, number> = {
    bangun: 0,
    fasilitas: 0,
    quest: 0,
    prestasi: 0,
    toko: 0,
    waralaba: 0,
    renovasi: 0,
    peringkat: 0,
    bantuan: 0,
  };
  private scrollMax = 0;
  private modal: { room: number } | null = null;
  private armPrestige = false;
  private armUntil = 0;
  private toasts: ToastEntry[] = [];
  private dyn: DynamicRefs = {};
  private dynRooms = new Map<number, RoomDynamic>();

  private dragged = false;
  private pressDown: { y: number; scroll: number; inPanel: boolean } | null = null;
  private overRegion = false;

  private lastRev = -1;
  private hudTimer = 0;
  private panelTimer = 0;
  private skyTimer = 0;
  private ready = false;

  constructor(shell: GameShell, hooks: KosSceneHooks) {
    super("kelola-kos");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new KelolaKosSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.root = this.add.container(0, 0);
    this.skyLayer = this.add.container(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.panelLayer = this.add.container(0, 0);
    this.modalLayer = this.add.container(0, 0);
    this.toastLayer = this.add.container(0, 0);
    this.root.add([this.skyLayer, this.boardLayer, this.panelLayer, this.modalLayer, this.toastLayer]);

    this.bindInput();
    this.applyCamera();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.onShutdown());

    this.ready = true;
    this.renderSky();
    this.renderAll();
    if (this.session.run.done) {
      const result = this.session.result();
      if (result) this.showResult(result);
    }
  }

  update(_time: number, delta: number): void {
    const dt = Number.isFinite(delta) ? Math.min(0.25, Math.max(0, delta) / 1000) : 0;
    const blocked = this.blocked();
    if (!blocked && !this.session.run.done) this.session.tick(dt);

    this.drainMessages();
    this.consumePad();
    if (this.armPrestige && Date.now() > this.armUntil) {
      this.armPrestige = false;
      this.renderPanel();
    }
    if (this.toasts.some((entry) => entry.until <= Date.now())) {
      this.toasts = this.toasts.filter((entry) => entry.until > Date.now());
      this.renderToasts();
    }

    this.hudTimer += delta;
    if (this.hudTimer >= 250) {
      this.hudTimer = 0;
      this.updateHud();
      this.refreshDynamic();
      this.renderToasts();
    }

    this.skyTimer += delta;
    if (this.skyTimer >= 1000) {
      this.skyTimer = 0;
      this.renderSky();
    }

    this.panelTimer += delta;
    if (this.panelTimer >= 1000) {
      this.panelTimer = 0;
      if (!this.blocked() && !this.session.run.done) {
        this.renderPanel();
        if (this.modal) this.renderModal();
      }
    }

    if (this.session.state.rev !== this.lastRev) {
      this.lastRev = this.session.state.rev;
      this.renderAll();
    }
  }

  /* ------------------------------- public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.hideOverlays();
    this.modal = null;
    this.lastRev = -1;
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.hideOverlays();
    this.modal = null;
    this.lastRev = -1;
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  cheat(id: KosCheatId): void {
    this.session.cheat(id);
    this.drainMessages();
    this.lastRev = -1;
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const zone = this.add.zone(0, 0, W, H).setOrigin(0).setInteractive();
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.onPointerMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));
    this.input.on("wheel", (pointer: Phaser.Input.Pointer, _objects: unknown, _dx: number, dy: number) => {
      this.onWheel(pointer, dy);
    });

    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-LEFT", () => this.cycleTab(-1));
    keyboard.on("keydown-RIGHT", () => this.cycleTab(1));
    keyboard.on("keydown-UP", () => this.scrollBy(-140));
    keyboard.on("keydown-DOWN", () => this.scrollBy(140));
    keyboard.on("keydown-C", () => this.collectAllRooms());
    keyboard.on("keydown-EQUALS", () => this.adjustRent(50e3));
    keyboard.on("keydown-MINUS", () => this.adjustRent(-50e3));
    keyboard.on("keydown-R", () => this.restartLevel());
    keyboard.on("keydown-H", () => this.hooks.onHelp());
    keyboard.on("keydown-SPACE", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.collectAllRooms();
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => {
        const entry = TABS[index];
        if (!entry) return;
        this.tab = entry.key;
        this.renderPanel();
      });
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private consumePad(): void {
    const pressed = new Set<string>();
    for (const control of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) pressed.add(control);
    }
    if (pressed.size === 0 || this.blocked()) return;
    if (pressed.has("up")) this.scrollBy(-140);
    if (pressed.has("down")) this.scrollBy(140);
    if (pressed.has("left")) this.cycleTab(-1);
    if (pressed.has("right")) this.cycleTab(1);
    if (pressed.has("collect")) this.collectAllRooms();
    if (pressed.has("upgrade")) this.upgradeFirst();
    if (pressed.has("renovate")) this.renovateFirst();
    if (pressed.has("hint")) this.toast(this.session.level.note);
  }

  private blocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.blocked()) return;
    const { x, y } = this.local(pointer);
    this.dragged = false;
    this.pressDown = this.modal
      ? null
      : {
          y: pointer.y,
          scroll: this.scroll[this.tab] ?? 0,
          inPanel: x >= PANEL.x && y >= PANEL.y && y <= PANEL.bottom,
        };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.blocked()) return;
    const { x, y } = this.local(pointer);
    const region = this.hitRegion(x, y);
    if (Boolean(region) !== this.overRegion) {
      this.overRegion = Boolean(region);
      this.input.setDefaultCursor(region ? "pointer" : "default");
    }
    const down = this.pressDown;
    if (down?.inPanel && this.panelContent) {
      const dy = (pointer.y - down.y) / this.cameras.main.zoom;
      if (Math.abs(dy) > 8) this.dragged = true;
      if (this.dragged) {
        const next = clamp(down.scroll - dy, 0, this.scrollMax);
        this.panelContent.y = -(next - down.scroll);
      }
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const down = this.pressDown;
    this.pressDown = null;
    if (this.dragged && down) {
      const offset = this.panelContent?.y ?? 0;
      this.scroll[this.tab] = clamp((this.scroll[this.tab] ?? 0) - offset, 0, this.scrollMax);
      if (this.panelContent) this.panelContent.y = 0;
      this.dragged = false;
      this.renderPanel();
      return;
    }
    this.dragged = false;
    if (this.blocked()) return;
    const { x, y } = this.local(pointer);
    this.hitRegion(x, y)?.fn();
  }

  private onWheel(pointer: Phaser.Input.Pointer, dy: number): void {
    if (this.blocked() || this.modal) return;
    const { x, y } = this.local(pointer);
    if (x < PANEL.x || y < PANEL.top || y > PANEL.bottom) return;
    this.scroll[this.tab] = clamp((this.scroll[this.tab] ?? 0) + dy * 0.6, 0, this.scrollMax);
    this.renderPanel();
  }

  private local(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: pointer.worldX, y: pointer.worldY };
  }

  private hitRegion(x: number, y: number): Region | null {
    const groups = this.modal ? [this.modalRegions] : [this.panelRegions, this.boardRegions];
    for (const group of groups) {
      for (let index = group.length - 1; index >= 0; index -= 1) {
        const region = group[index];
        if (region && x >= region.x && x <= region.x + region.w && y >= region.y && y <= region.y + region.h) {
          return region;
        }
      }
    }
    return null;
  }

  private applyCamera(): void {
    const camera = this.cameras.main;
    const zoom = Math.min(this.scale.width / W, this.scale.height / H);
    camera.setZoom(zoom > 0 ? zoom : 1);
    camera.centerOn(W / 2, H / 2);
  }

  private onResize(): void {
    this.applyCamera();
  }

  private onShutdown(): void {
    this.session.dispose();
    this.panelMask?.destroy();
    this.panelMask = null;
    this.scale.off("resize", this.onResize, this);
    this.input.keyboard?.removeAllListeners();
  }

  /* -------------------------------- actions -------------------------------- */

  private incomeMul(): number {
    return this.session.level.modifiers.incomeMul;
  }

  private costMul(): number {
    return this.session.level.modifiers.costMul;
  }

  private after(result: KosActionResult): void {
    void result;
    this.drainMessages();
  }

  private drainMessages(): void {
    for (const message of this.session.takeMessages()) this.toast(message);
  }

  private toast(message: string): void {
    if (!message) return;
    this.toasts.push({ msg: message, until: Date.now() + 2600 });
    if (this.toasts.length > 4) this.toasts.shift();
    this.renderToasts();
  }

  private tapRoom(index: number): void {
    const room = this.session.state.rooms[index];
    if (!room) return;
    const rent = roomRent(this.session.state, room, this.incomeMul());
    if (room.pile >= rent * 0.35) {
      this.session.collect(room);
      this.drainMessages();
      this.refreshDynamic();
    } else {
      this.modal = { room: index };
      this.renderModal();
    }
  }

  private collectRoom(room: KosRoom): void {
    this.session.collect(room);
    this.drainMessages();
    this.refreshDynamic();
    if (this.modal) this.renderModal();
  }

  private collectAllRooms(): void {
    if (this.blocked() || this.session.run.done) return;
    this.session.collectAllRooms();
    this.drainMessages();
    this.refreshDynamic();
  }

  private renovateRoom(index: number): void {
    const room = this.session.state.rooms[index];
    if (!room) return;
    this.after(this.session.renovate(room));
  }

  private upgradeRoom(index: number): void {
    const room = this.session.state.rooms[index];
    if (!room) return;
    this.after(this.session.upgrade(room));
  }

  private renovateFirst(): void {
    const index = this.session.state.rooms.findIndex((room) => room.state === "empty");
    if (index < 0) {
      this.toast("Tidak ada kamar kosong untuk direnovasi");
      return;
    }
    this.renovateRoom(index);
  }

  private upgradeFirst(): void {
    const max = maxRoomLevel(this.session.state);
    const index = this.session.state.rooms.findIndex((room) => room.t && room.lv < max);
    if (index < 0) {
      this.toast("Tidak ada kamar terisi yang bisa di-upgrade");
      return;
    }
    this.upgradeRoom(index);
  }

  private adjustRent(delta: number): void {
    if (this.blocked()) return;
    this.session.adjustRent(delta);
    this.refreshDynamic();
    this.renderPanel();
  }

  private cycleTab(direction: number): void {
    if (this.blocked()) return;
    const index = TABS.findIndex((entry) => entry.key === this.tab);
    const next = TABS[(index + direction + TABS.length) % TABS.length];
    if (!next) return;
    this.tab = next.key;
    this.renderPanel();
  }

  private scrollBy(delta: number): void {
    if (this.blocked()) return;
    this.scroll[this.tab] = clamp((this.scroll[this.tab] ?? 0) + delta, 0, this.scrollMax);
    this.renderPanel();
  }

  private closeModal(): void {
    this.modal = null;
    this.modalRegions = [];
    this.modalLayer?.removeAll(true);
  }

  private hideOverlays(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: KosResult): void {
    const title = result.won
      ? result.endless
        ? `Endless ${result.level - KOS_LEVELS} Clear!`
        : `Level ${result.level} Clear!`
      : "Waktu Habis";
    const note = result.cheated
      ? " (cheat dipakai - progres tidak disimpan)"
      : result.best
        ? " Best income baru!"
        : "";
    const body =
      `Pendapatan ${formatMoney(result.income)} / ${formatMoney(result.target)}\n` +
      `Waktu ${formatClock(result.elapsed)} / ${formatClock(result.timeLimit)}\n` +
      `Sisa uang ${formatMoney(result.cash)}.${note}\n` +
      `Level ${result.level} - ${result.levelName}`;
    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= KOS_LEVELS ? "Masuk Endless" : `Lanjut Level ${result.level + 1}`,
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.endless ? `E${session.levelIndex - KOS_LEVELS}` : `${session.levelIndex}/${KOS_LEVELS}`);
    this.shell.setChip(
      "target",
      `${formatMoney(session.state.stats.income)} / ${formatMoney(session.level.targetMoney)}`,
    );
    this.shell.setChip("time", formatClock(session.timeLeft));
    this.shell.setChip("best", `Lv ${session.unlocked}`);
  }

  /* -------------------------------- region kit ------------------------------ */

  private reg(x: number, y: number, w: number, h: number, fn: () => void): void {
    this.regions.push({ x, y, w, h, fn });
  }

  private box(
    x: number,
    y: number,
    w: number,
    h: number,
    fill: number,
    radius = 10,
    stroke?: number,
    alpha = 1,
  ): Phaser.GameObjects.Graphics {
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, alpha);
    graphics.fillRoundedRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    if (stroke !== undefined) {
      graphics.lineStyle(1, stroke, 1);
      graphics.strokeRoundedRect(x, y, w, h, Math.min(radius, w / 2, h / 2));
    }
    this.layer?.add(graphics);
    return graphics;
  }

  private txt(
    value: string,
    x: number,
    y: number,
    size = 13,
    color = TEXT,
    align: "left" | "center" | "right" = "left",
    weight: "600" | "700" | "800" = "600",
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: "system-ui, sans-serif",
        fontSize: `${size}px`,
        color,
        fontStyle: weight === "600" ? "normal" : "bold",
      })
      .setOrigin(align === "center" ? 0.5 : align === "right" ? 1 : 0, 0.5);
    this.layer?.add(node);
    return node;
  }

  private bar(x: number, y: number, w: number, h: number, progress: number, color: number): void {
    this.box(x, y, w, h, col("#1e293b"), h / 2);
    if (progress > 0) this.box(x, y, Math.max(h, w * clamp(progress, 0, 1)), h, color, h / 2);
  }

  private btn(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fn: (() => void) | null,
    options: { disabled?: boolean; bg?: string; fg?: string; size?: number } = {},
  ): void {
    const disabled = options.disabled ?? false;
    this.box(x, y, w, h, col(disabled ? "#334155" : (options.bg ?? "#f59e0b")), 8);
    this.txt(
      label,
      x + w / 2,
      y + h / 2 + 1,
      options.size ?? 13,
      disabled ? "#94a3b8" : (options.fg ?? DARK_INK),
      "center",
      "700",
    );
    if (!disabled && fn) this.reg(x, y, w, h, fn);
  }

  /* ------------------------------ panel scroll ------------------------------ */

  private sy(y: number): number {
    return y - (this.scroll[this.tab] ?? 0);
  }

  private visible(y: number, h: number): boolean {
    const shifted = this.sy(y);
    return shifted + h > PANEL.top && shifted < PANEL.bottom;
  }

  private ptxt(
    value: string,
    x: number,
    y: number,
    size = 13,
    color = TEXT,
    align: "left" | "center" | "right" = "left",
    weight: "600" | "700" | "800" = "600",
  ): void {
    if (this.visible(y, 14)) this.txt(value, x, this.sy(y), size, color, align, weight);
  }

  private pbox(x: number, y: number, w: number, h: number, fill: number, radius = 10, stroke?: number): void {
    if (this.visible(y, h)) this.box(x, this.sy(y), w, h, fill, radius, stroke);
  }

  private pbar(x: number, y: number, w: number, h: number, progress: number, color: number): void {
    if (this.visible(y, h)) this.bar(x, this.sy(y), w, h, progress, color);
  }

  private pbtn(
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    fn: (() => void) | null,
    options: { disabled?: boolean; bg?: string; fg?: string; size?: number } = {},
  ): void {
    if (this.visible(y, h)) this.btn(x, this.sy(y), w, h, label, fn, options);
  }

  private preg(x: number, y: number, w: number, h: number, fn: () => void): void {
    if (this.visible(y, h)) this.reg(x, this.sy(y), w, h, fn);
  }

  private finishScroll(y: number): void {
    this.scrollMax = Math.max(0, y - PANEL.bottom);
  }

  /* --------------------------------- layers --------------------------------- */

  private renderAll(): void {
    if (!this.root || !this.boardLayer || !this.panelLayer || !this.modalLayer) return;
    this.boardLayer.removeAll(true);
    this.modalLayer.removeAll(true);
    this.boardRegions = [];
    this.modalRegions = [];
    this.dyn = {};
    this.dynRooms.clear();

    this.layer = this.boardLayer;
    this.regions = this.boardRegions;
    this.drawBuilding();
    this.drawHud();
    this.drawBottom();

    this.renderPanel();
    if (this.modal) this.renderModal();
    this.renderToasts();
    this.updateHud();
  }

  private renderSky(): void {
    if (!this.skyLayer) return;
    this.skyLayer.removeAll(true);
    this.layer = this.skyLayer;
    const state = this.session.state;
    const phase = state.dayTime / 180;
    const daylight = 0.5 + 0.5 * Math.sin(phase * Math.PI * 2);
    const night = 1 - daylight;
    const graphics = this.add.graphics();
    graphics.fillGradientStyle(
      lerpColor(0x7dd3fc, 0x0f172a, night),
      lerpColor(0x7dd3fc, 0x0f172a, night),
      lerpColor(0xe0f2fe, 0x1e293b, night),
      lerpColor(0xe0f2fe, 0x1e293b, night),
      1,
    );
    graphics.fillRect(0, 0, W, H);
    this.skyLayer.add(graphics);
    if (night > 0.4) {
      graphics.fillStyle(col("#e2e8f0"), (night - 0.4) / 0.6);
      for (let index = 0; index < 24; index += 1) {
        const sx = ((index * 137 + 40) % 600) + 8;
        const sy = ((index * 89 + 20) % 220) + 56;
        graphics.fillRect(sx, sy, 2, 2);
      }
    }
    const pass = phase < 0.5 ? phase * 2 : (phase - 0.5) * 2;
    this.txt(daylight > 0.5 ? "☀️" : "🌙", 40 + 540 * pass, 84, 22, "#fff", "center");
    this.box(0, 588, 618, 52, lerpColor(0x4a7c59, 0x1e293b, night), 0);
  }

  /* --------------------------------- board ---------------------------------- */

  private drawBuilding(): void {
    const state = this.session.state;
    for (let floor = state.floors + 1; floor <= 4; floor += 1) {
      const y = 588 - floor * 120;
      this.box(20, y + 6, 568, 108, col("#94a3b8"), 8, undefined, 0.15);
      const next = floor === state.floors + 1;
      const label = next
        ? state.expansion
          ? `🏗️ Bangun Lantai ${floor} · ${formatMoney(FLOOR_COST[floor - 1] ?? 0)}`
          : `🔒 Lantai ${floor} — butuh Paket Ekspansi`
        : `🔒 Lantai ${floor}`;
      this.txt(label, 304, y + 60, 13, next && state.expansion ? GOLD : "#64748b", "center", "700");
      if (next) this.reg(20, y + 6, 568, 108, () => this.after(this.session.buyFloor()));
    }
    const topY = 588 - state.floors * 120;
    this.box(14, topY - 8, 580, state.floors * 120 + 8, col("#cbd5e1"), 6);
    this.box(10, topY - 28, 588, 22, col("#b45309"), 6);
    this.txt(
      `${state.kosName} · ${currentClass(state).emoji}`,
      304,
      topY - 17,
      12,
      "#fff7ed",
      "center",
      "700",
    );
    for (let floor = 1; floor <= state.floors; floor += 1) {
      const fy = 588 - floor * 120;
      for (let slot = 0; slot < 6; slot += 1) {
        const index = (floor - 1) * 6 + slot;
        const room = state.rooms[index];
        if (room) this.drawRoom(room, index, 20 + slot * 96, fy + 10);
      }
    }
  }

  private drawRoom(room: KosRoom, index: number, x: number, y: number): void {
    const state = this.session.state;
    const w = 88;
    const h = 100;
    let bg = "#f8fafc";
    if (room.state === "empty") bg = "#e2e8f0";
    else if (room.state === "ready") bg = "#fef9c3";
    else if (room.t) {
      const tenant = TENANT_MAP[room.t.type];
      bg = tenant?.vip ? "#fdf4ff" : tenant?.minRating ? "#eef2ff" : tenant?.premium ? "#ecfdf5" : "#f0f9ff";
    }
    this.box(x, y, w, h, col(bg), 8, col("#94a3b8"));
    this.box(x + 4, y + 4, 34, 16, col("#0f172a"), 5);
    this.txt(`Lv.${room.lv}`, x + 21, y + 12, 10, GOLD, "center", "700");

    if (room.state === "empty") {
      this.txt("🔨", x + w / 2, y + 40, 24, "#000", "center");
      this.txt("Renovasi", x + w / 2, y + 62, 10, "#475569", "center");
      this.txt(formatMoney(renovateCost(state, this.costMul())), x + w / 2, y + 78, 10, "#b45309", "center", "700");
      this.reg(x, y, w, h, () => this.renovateRoom(index));
      return;
    }
    if (room.state === "ready") {
      this.txt("⏳", x + w / 2, y + 42, 22, "#000", "center");
      this.txt("Menunggu…", x + w / 2, y + 68, 10, "#92400e", "center");
      this.reg(x, y, w, h, () =>
        this.toast("⏳ Penghuni datang sendiri - turunkan tarif atau pakai 🧲 Magnet"),
      );
      return;
    }
    if (!room.t) return;

    const tenant = TENANT_MAP[room.t.type];
    this.reg(x, y, w, h, () => this.tapRoom(index));
    this.txt(tenant?.emoji ?? "👤", x + w / 2, y + 34, 26, "#000", "center");
    const name = tenant?.name ?? "Penghuni";
    this.txt(name.length > 11 ? `${name.slice(0, 10)}…` : name, x + w / 2, y + 56, 9, "#334155", "center");
    const pileText = this.txt("", x + w / 2, y + 74, 15, "#000", "center");
    this.box(x + 6, y + h - 24, w - 12, 5, col("#1e293b"), 2);
    const pileBar = this.add.rectangle(x + 6, y + h - 21.5, w - 12, 5, 0xf59e0b).setOrigin(0, 0.5).setScale(0, 1);
    this.layer?.add(pileBar);
    this.box(x + 6, y + h - 12, w - 12, 6, col("#1e293b"), 3);
    const moodBar = this.add.rectangle(x + 6, y + h - 9, w - 12, 6, 0x22c55e).setOrigin(0, 0.5).setScale(0, 1);
    this.layer?.add(moodBar);
    this.dynRooms.set(index, { pileText, pileBar, moodBar });

    const canUpgrade = room.lv < maxRoomLevel(state);
    this.box(x + w - 24, y + 4, 20, 16, col(canUpgrade ? "#f59e0b" : "#94a3b8"), 5);
    this.txt("▲", x + w - 14, y + 12, 10, DARK_INK, "center", "800");
    if (canUpgrade) this.reg(x + w - 24, y + 4, 20, 16, () => this.upgradeRoom(index));
  }

  private drawHud(): void {
    const state = this.session.state;
    const incomeMul = this.incomeMul();
    this.box(0, 0, W, 52, col("#0f172a"), 0, undefined, 0.92);
    this.txt(`🏠 ${state.kosName} · ${state.owner}`, 16, 14, 12, "#cbd5e1");
    this.dyn.money = this.txt(`💰 ${formatMoney(state.money)}`, 16, 36, 17, GOLD, "left", "800");
    this.dyn.rate = this.txt(
      `+${formatMoney(kosRate(state, incomeMul) + royaltyRate(state, incomeMul))}/dtk`,
      260,
      36,
      12,
      GREEN,
    );
    this.dyn.stars = this.txt(`⭐ ${state.stars}`, 600, 14, 13, "#fde68a");
    this.dyn.dollars = this.txt(`💵 ${state.dollars}`, 680, 14, 13, "#86efac");
    this.dyn.rating = this.txt(`★ ${state.rating.toFixed(1).replace(".", ",")}`, 760, 14, 13, "#fcd34d");
    const cls = currentClass(state);
    this.txt(`${cls.emoji} ${cls.name}`, 600, 36, 12, TEXT);
    let occupied = 0;
    for (const room of state.rooms) if (room.t) occupied += 1;
    this.dyn.occupancy = this.txt(`🛏️ ${occupied}/${state.rooms.length}`, 800, 36, 12, TEXT);

    this.box(0, 49, 618, 3, col("#1e293b"), 0);
    const progress = clamp(state.stats.income / this.session.level.targetMoney, 0, 1);
    this.dyn.targetBar = this.add.rectangle(0, 50.5, 618, 3, 0xfbbf24).setOrigin(0, 0.5).setScale(progress, 1);
    this.layer?.add(this.dyn.targetBar);
  }

  private drawBottom(): void {
    const state = this.session.state;
    this.box(0, 592, 618, 48, col("#0f172a"), 0, undefined, 0.85);
    let total = 0;
    for (const room of state.rooms) total += room.pile;
    this.box(16, 598, 240, 36, col("#22c55e"), 8);
    this.reg(16, 598, 240, 36, () => this.collectAllRooms());
    this.dyn.bottomTotal = this.txt(`💰 Tagih Semua · ${formatMoney(total)}`, 136, 616, 13, "#052e16", "center", "700");
    this.btn(272, 598, 36, 36, "−", () => this.adjustRent(-50e3), { bg: "#334155", fg: TEXT, size: 16 });
    this.dyn.rent = this.txt(`💸 ${formatMoney(state.baseRent)}/bln`, 376, 616, 13, TEXT, "center");
    this.btn(444, 598, 36, 36, "+", () => this.adjustRent(50e3), { bg: "#334155", fg: TEXT, size: 16 });
    this.dyn.boost = this.txt("", 496, 608, 11, GOLD);
    this.dyn.magnet = this.txt("", 496, 626, 11, "#93c5fd");
  }

  /* --------------------------------- panel ---------------------------------- */

  private renderPanel(): void {
    if (!this.panelLayer) return;
    this.panelLayer.removeAll(true);
    this.panelMask?.destroy();
    this.panelMask = null;
    this.panelContent = null;
    this.panelRegions = [];
    this.layer = this.panelLayer;
    this.regions = this.panelRegions;

    this.box(PANEL.x, PANEL.y, PANEL.w, PANEL.h, col("#0f172a"), 12, undefined, 0.9);
    this.drawTabs();

    const content = this.add.container(0, 0);
    this.panelLayer.add(content);
    const maskGraphics = this.add.graphics();
    maskGraphics.fillStyle(0xffffff, 1);
    maskGraphics.fillRect(PANEL.x + 4, PANEL.top, PANEL.w - 8, PANEL.bottom - PANEL.top);
    maskGraphics.setVisible(false);
    this.panelMask = maskGraphics;
    content.setMask(maskGraphics.createGeometryMask());
    this.panelContent = content;

    this.layer = content;
    this.scroll[this.tab] = clamp(this.scroll[this.tab] ?? 0, 0, this.scrollMax);
    this.drawPanelContent();
    this.scroll[this.tab] = clamp(this.scroll[this.tab] ?? 0, 0, this.scrollMax);

    this.layer = this.panelLayer;
    this.btn(898, 604, 22, 22, "▲", () => this.scrollBy(-140), { bg: "#1e293b", fg: TEXT, size: 10 });
    this.btn(924, 604, 22, 22, "▼", () => this.scrollBy(140), { bg: "#1e293b", fg: TEXT, size: 10 });
  }

  private drawTabs(): void {
    TABS.forEach((entry, index) => {
      const column = index % 3;
      const row = Math.floor(index / 3);
      const x = 628 + column * 106;
      const y = 62 + row * 32;
      this.box(x, y, 100, 28, col(this.tab === entry.key ? "#f59e0b" : "#1e293b"), 7);
      this.txt(entry.icon, x + 50, y + 15, 14, this.tab === entry.key ? DARK_INK : TEXT, "center");
      this.reg(x, y, 100, 28, () => {
        this.tab = entry.key;
        this.renderPanel();
      });
    });
  }

  private drawPanelContent(): void {
    this.scrollMax = 0;
    if (this.tab === "bangun") this.renderBangun();
    else if (this.tab === "fasilitas") this.renderFasilitas();
    else if (this.tab === "quest") this.renderQuest();
    else if (this.tab === "prestasi") this.renderPrestasi();
    else if (this.tab === "toko") this.renderToko();
    else if (this.tab === "waralaba") this.renderWaralaba();
    else if (this.tab === "renovasi") this.renderRenovasi();
    else if (this.tab === "peringkat") this.renderPeringkat();
    else this.renderBantuan();
  }

  private renderBangun(): void {
    const state = this.session.state;
    const cls = currentClass(state);
    let y = PANEL.top + 6;
    this.ptxt("🏗️ Bangun & Kelas", PANEL.x + 16, y + 8, 14, GOLD, "left", "800");
    y += 28;
    this.pbox(PANEL.x + 12, y, PANEL.w - 24, 56, col("#1e293b"), 8);
    this.ptxt("📦 Paket Ekspansi", PANEL.x + 22, y + 14, 12, TEXT, "left", "700");
    this.ptxt(
      state.expansion ? "Aktif — lantai & premium terbuka" : "Lantai 2–4, fasilitas & penghuni premium",
      PANEL.x + 22,
      y + 36,
      9,
      MUTED,
    );
    if (!state.expansion) {
      this.pbtn(PANEL.x + 216, y + 12, 92, 30, "500 jt / 25⭐", () => this.after(this.session.buyExpansion()), {
        bg: "#a855f7",
        fg: "#fff",
        size: 9,
      });
    } else {
      this.ptxt("✅", PANEL.x + 262, y + 28, 16, GREEN, "center");
    }
    y += 64;
    for (let floor = 2; floor <= 4; floor += 1) {
      this.pbox(PANEL.x + 12, y, PANEL.w - 24, 44, col("#1e293b"), 8);
      const built = state.floors >= floor;
      this.ptxt(`Lantai ${floor} (+6 kamar)`, PANEL.x + 22, y + 22, 12, built ? GREEN : TEXT, "left", "700");
      if (built) this.ptxt("✅ terbangun", PANEL.x + 258, y + 22, 10, GREEN, "center");
      else if (floor === state.floors + 1) {
        this.pbtn(
          PANEL.x + 208,
          y + 7,
          100,
          30,
          formatMoney(FLOOR_COST[floor - 1] ?? 0),
          () => this.after(this.session.buyFloor()),
          { disabled: !state.expansion || state.money < (FLOOR_COST[floor - 1] ?? Infinity), size: 10 },
        );
      } else {
        this.ptxt("🔒", PANEL.x + 258, y + 22, 12, "#64748b", "center");
      }
      y += 50;
    }
    const next = CLASSES[state.cls + 1];
    this.pbox(PANEL.x + 12, y, PANEL.w - 24, 112, col("#1e293b"), 8);
    this.ptxt(
      `Kelas: ${cls.emoji} ${cls.name} (×${cls.mult.toFixed(2)})`,
      PANEL.x + 22,
      y + 16,
      12,
      TEXT,
      "left",
      "700",
    );
    if (next) {
      this.ptxt(
        `Naik ke ${next.name} (×${next.mult.toFixed(2)}, maks Lv.${next.maxLv})`,
        PANEL.x + 22,
        y + 38,
        10,
        MUTED,
      );
      this.ptxt(
        `Syarat: ${formatMoney(next.cost ?? 0)} · ★${(next.rating ?? 0).toFixed(1)} · ${next.rooms ?? 0} kamar`,
        PANEL.x + 22,
        y + 56,
        10,
        MUTED,
      );
      const ok =
        state.money >= (next.cost ?? Infinity) &&
        state.rating >= (next.rating ?? 0) &&
        state.rooms.length >= (next.rooms ?? 0);
      this.pbtn(PANEL.x + 22, y + 72, 286, 30, "⬆️ Naik Kelas", () => this.after(this.session.upgradeClass()), {
        disabled: !ok,
        bg: "#22c55e",
        fg: "#052e16",
      });
    } else {
      this.ptxt("Kelas maksimum 🎉", PANEL.x + 22, y + 44, 12, GREEN, "left", "700");
    }
    y += 120;

    this.ptxt("Ringkasan gedung", PANEL.x + 22, y + 8, 12, GOLD, "left", "700");
    let occupied = 0;
    let moodSum = 0;
    for (const room of state.rooms) {
      if (room.t) {
        occupied += 1;
        moodSum += room.t.mood;
      }
    }
    this.ptxt(
      `Terisi ${occupied}/${state.rooms.length} · Mood rata-rata ${occupied ? Math.round(moodSum / occupied) : 0}%`,
      PANEL.x + 22,
      y + 28,
      10,
      MUTED,
    );
    this.ptxt(
      `Bonus fasilitas +${4 * facilityLevels(state)}% · Prestise ×${(1 + 0.1 * Math.sqrt(state.prestige)).toFixed(2)}`,
      PANEL.x + 22,
      y + 46,
      10,
      MUTED,
    );
    y += 64;
    this.finishScroll(y);
  }

  private renderFasilitas(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    this.ptxt("✨ Fasilitas · +4% sewa/tingkat", PANEL.x + 16, y + 8, 13, GOLD, "left", "800");
    y += 26;
    FACILITIES.forEach((facility, index) => {
      this.pbox(PANEL.x + 12, y, PANEL.w - 24, 46, col("#1e293b"), 8);
      this.ptxt(`${facility.emoji} ${facility.name}`, PANEL.x + 22, y + 13, 11, TEXT, "left", "700");
      const level = state.fac[index] ?? 0;
      for (let pip = 0; pip < 5; pip += 1) {
        this.pbox(PANEL.x + 22 + pip * 14, y + 26, 10, 8, col(pip < level ? "#f59e0b" : "#334155"), 2);
      }
      const locked = facility.premium && !state.expansion;
      if (level >= 5) this.ptxt("MAX", PANEL.x + 262, y + 23, 12, GREEN, "center", "800");
      else if (locked) this.ptxt("🔒 Ekspansi", PANEL.x + 262, y + 23, 9, MUTED, "center");
      else {
        this.pbtn(
          PANEL.x + 214,
          y + 8,
          96,
          30,
          formatMoney(facilityCost(state, index, this.costMul())),
          () => this.after(this.session.buyFacility(index)),
          { disabled: state.money < facilityCost(state, index, this.costMul()), size: 10 },
        );
      }
      y += 52;
    });
    this.ptxt(`Total bonus: +${4 * facilityLevels(state)}% sewa semua kamar`, PANEL.x + 22, y + 8, 10, MUTED);
    y += 24;
    this.finishScroll(y);
  }

  private progressText(def: { key: string; target: number }, value: number): string {
    if (def.key === "income") return `${formatMoney(value)} / ${formatMoney(def.target)}`;
    if (def.key === "play") return `${Math.floor(value / 60)} / ${def.target / 60} mnt`;
    return `${Math.floor(value)} / ${def.target}`;
  }

  private renderQuest(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    SUB_QUEST.forEach((period, index) => {
      const x = PANEL.x + 12 + index * 102;
      this.pbox(x, y, 98, 26, col(this.subQuest === period ? "#f59e0b" : "#1e293b"), 7);
      this.ptxt(QUEST_LABEL[period], x + 49, y + 14, 11, this.subQuest === period ? DARK_INK : TEXT, "center", "700");
      this.preg(x, y, 98, 26, () => {
        this.subQuest = period;
        this.scroll[this.tab] = 0;
        this.renderPanel();
      });
    });
    y += 34;
    const period = this.subQuest;
    const quest = state.q[period];
    this.ptxt(`Reset dalam ${resetIn(period, Date.now())}`, PANEL.x + 22, y + 6, 10, MUTED);
    y += 18;
    for (const def of QUESTS[period]) {
      this.pbox(PANEL.x + 12, y, PANEL.w - 24, 70, col("#1e293b"), 8);
      this.ptxt(def.desc, PANEL.x + 22, y + 14, 11, TEXT, "left", "700");
      const value = quest ? (quest.c[def.key] ?? 0) : 0;
      this.pbar(PANEL.x + 22, y + 26, 180, 8, value / def.target, 0x22c55e);
      this.ptxt(this.progressText(def, value), PANEL.x + 22, y + 50, 9, MUTED);
      const done = value >= def.target;
      const claimed = Boolean(quest?.claimed[def.id]);
      if (claimed) this.ptxt("✅ selesai", PANEL.x + 258, y + 44, 10, GREEN, "center", "700");
      else {
        this.pbtn(
          PANEL.x + 212,
          y + 32,
          98,
          28,
          done ? `Klaim ${formatMoney(def.reward)}` : formatMoney(def.reward),
          () => this.after(this.session.claimQuest(period, def.id)),
          { disabled: !done, bg: "#22c55e", fg: "#052e16", size: 9 },
        );
      }
      y += 78;
    }
    this.finishScroll(y);
  }

  private renderPrestasi(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    SUB_PRESTASI.forEach((key, index) => {
      const x = PANEL.x + 12 + index * 102;
      this.pbox(x, y, 98, 26, col(this.subPrestasi === key ? "#f59e0b" : "#1e293b"), 7);
      this.ptxt(PRESTASI_LABEL[key], x + 49, y + 14, 11, this.subPrestasi === key ? DARK_INK : TEXT, "center", "700");
      this.preg(x, y, 98, 26, () => {
        this.subPrestasi = key;
        this.scroll[this.tab] = 0;
        this.renderPanel();
      });
    });
    y += 34;

    if (this.subPrestasi === "trofi") {
      this.ptxt("Total hadiah: 106 ⭐ seumur akun", PANEL.x + 22, y + 6, 10, MUTED);
      y += 18;
      for (const trophy of TROPHIES) {
        this.pbox(PANEL.x + 12, y, PANEL.w - 24, 48, col("#1e293b"), 8);
        this.ptxt(`${trophy.emoji} ${trophy.name}`, PANEL.x + 22, y + 13, 11, TEXT, "left", "700");
        this.ptxt(trophy.desc, PANEL.x + 22, y + 33, 9, MUTED);
        const claimed = state.claimed[trophy.id];
        const ok = trophy.cond(state);
        if (claimed) this.ptxt("✅", PANEL.x + 262, y + 24, 13, GREEN, "center");
        else {
          this.pbtn(
            PANEL.x + 216,
            y + 9,
            92,
            28,
            `${ok ? "Klaim " : ""}${trophy.stars} ⭐`,
            () => this.after(this.session.claimTrophy(trophy.id)),
            { disabled: !ok, bg: "#22c55e", fg: "#052e16", size: 10 },
          );
        }
        y += 54;
      }
    } else if (this.subPrestasi === "bakat") {
      this.ptxt("Permanen — tidak hilang saat Renovasi Total", PANEL.x + 22, y + 6, 10, MUTED);
      y += 18;
      for (const talent of TALENTS) {
        this.pbox(PANEL.x + 12, y, PANEL.w - 24, 58, col("#1e293b"), 8);
        this.ptxt(`${talent.emoji} ${talent.name}`, PANEL.x + 22, y + 14, 11, TEXT, "left", "700");
        this.ptxt(talent.desc, PANEL.x + 22, y + 32, 9, MUTED);
        const level = state.talents[talent.id] ?? 0;
        for (let pip = 0; pip < 5; pip += 1) {
          this.pbox(PANEL.x + 22 + pip * 14, y + 44, 10, 7, col(pip < level ? "#fbbf24" : "#334155"), 2);
        }
        if (level >= 5) this.ptxt("MAX", PANEL.x + 262, y + 29, 12, GREEN, "center", "800");
        else {
          this.pbtn(
            PANEL.x + 216,
            y + 15,
            92,
            28,
            `${talent.costs[level] ?? 0} ⭐`,
            () => this.after(this.session.buyTalent(talent.id)),
            { disabled: state.stars < (talent.costs[level] ?? Infinity), size: 10 },
          );
        }
        y += 64;
      }
    } else {
      this.ptxt("Permanen — dibeli dengan ⭐", PANEL.x + 22, y + 6, 10, MUTED);
      y += 18;
      for (const perk of PERKS) {
        this.pbox(PANEL.x + 12, y, PANEL.w - 24, 58, col("#1e293b"), 8);
        const level = state.perks[perk.id] ?? 0;
        this.ptxt(
          `${perk.emoji} ${perk.name} · Lv.${level}${perk.max < 99 ? `/${perk.max}` : ""}`,
          PANEL.x + 22,
          y + 14,
          11,
          TEXT,
          "left",
          "700",
        );
        this.ptxt(perk.desc, PANEL.x + 22, y + 34, 9, MUTED);
        if (level >= perk.max) this.ptxt("MAX", PANEL.x + 262, y + 29, 12, GREEN, "center", "800");
        else {
          this.pbtn(
            PANEL.x + 216,
            y + 15,
            92,
            28,
            `${perkCost(perk, level)} ⭐`,
            () => this.after(this.session.buyPerk(perk.id)),
            { disabled: state.stars < perkCost(perk, level), size: 10 },
          );
        }
        y += 64;
      }
    }
    this.finishScroll(y);
  }

  private renderToko(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    this.ptxt(`🛒 Toko · 💵 ${state.dollars} Dollar`, PANEL.x + 16, y + 8, 13, GOLD, "left", "800");
    y += 24;
    this.ptxt("Dollar dari juara papan mingguan (20/10/5 💵)", PANEL.x + 22, y + 6, 9, MUTED);
    y += 18;
    for (const item of SHOP) {
      this.pbox(PANEL.x + 12, y, PANEL.w - 24, 44, col("#1e293b"), 8);
      this.ptxt(`${item.emoji} ${item.name}`, PANEL.x + 22, y + 12, 11, TEXT, "left", "700");
      this.ptxt(item.desc, PANEL.x + 22, y + 31, 9, MUTED);
      if (item.locked) this.ptxt("🔒", PANEL.x + 262, y + 22, 13, "#64748b", "center");
      else {
        this.pbtn(
          PANEL.x + 222,
          y + 8,
          86,
          28,
          `${item.cost} 💵`,
          () => this.after(this.session.buyShop(item.id)),
          { disabled: state.dollars < item.cost, size: 10 },
        );
      }
      y += 50;
    }
    this.finishScroll(y);
  }

  private renderWaralaba(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    this.ptxt(
      `🏙️ Waralaba · ${formatMoney(royaltyRate(state, this.incomeMul()))}/dtk`,
      PANEL.x + 16,
      y + 8,
      13,
      GOLD,
      "left",
      "800",
    );
    y += 24;
    this.ptxt("Royalti otomatis, ikut tumbuh bersama kosmu", PANEL.x + 22, y + 6, 9, MUTED);
    y += 18;
    CITIES.forEach((city, index) => {
      const franchise = state.fr[index];
      if (!franchise) return;
      this.pbox(PANEL.x + 12, y, PANEL.w - 24, 62, col("#1e293b"), 8);
      this.ptxt(
        `${city.name} · royalti ${city.pct * 100}%`,
        PANEL.x + 22,
        y + 14,
        12,
        franchise.owned ? GREEN : TEXT,
        "left",
        "700",
      );
      if (!franchise.owned) {
        this.ptxt("Belum dibuka", PANEL.x + 22, y + 38, 9, MUTED);
        this.pbtn(
          PANEL.x + 208,
          y + 16,
          100,
          30,
          formatMoney(city.cost),
          () => this.after(this.session.franchiseBuy(index)),
          { disabled: state.money < city.cost, size: 10 },
        );
      } else {
        this.ptxt(`Tier ${franchise.tier}/5${franchise.mgr ? " · 🤵 +40%" : ""}`, PANEL.x + 22, y + 32, 9, MUTED);
        if (franchise.tier < 5) {
          this.pbtn(
            PANEL.x + 118,
            y + 32,
            96,
            24,
            `▲ ${formatMoney(franchiseTierCost(index, franchise))}`,
            () => this.after(this.session.franchiseTier(index)),
            { disabled: state.money < franchiseTierCost(index, franchise), size: 8 },
          );
        } else {
          this.ptxt("Tier MAX", PANEL.x + 166, y + 44, 9, GREEN, "center");
        }
        if (!franchise.mgr) {
          this.pbtn(
            PANEL.x + 220,
            y + 32,
            88,
            24,
            `🤵 ${formatMoney(franchiseManagerCost(index))}`,
            () => this.after(this.session.franchiseManager(index)),
            { disabled: state.money < franchiseManagerCost(index), size: 8 },
          );
        } else {
          this.ptxt("offline ✅", PANEL.x + 264, y + 44, 9, GREEN, "center");
        }
      }
      y += 68;
    });
    this.finishScroll(y);
  }

  private renderRenovasi(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    this.ptxt("🔄 Renovasi Total (Prestise)", PANEL.x + 16, y + 8, 13, GOLD, "left", "800");
    y += 26;
    this.ptxt("Reset kos dari awal → dapat ⭐ permanen.", PANEL.x + 22, y + 6, 10, MUTED);
    y += 22;
    this.ptxt(`Pendapatan siklus: ${formatMoney(state.cycleIncome)}`, PANEL.x + 22, y + 6, 12, TEXT, "left", "700");
    y += 18;
    this.pbar(PANEL.x + 22, y, 286, 10, state.cycleIncome / PRESTIGE_REQ, 0xa855f7);
    y += 18;
    this.ptxt(`Syarat minimal: ${formatMoney(PRESTIGE_REQ)}`, PANEL.x + 22, y + 6, 10, MUTED);
    y += 22;
    this.ptxt(`Hadiah sekarang: +${prestigeGain(state)} ⭐`, PANEL.x + 22, y + 6, 13, GOLD, "left", "800");
    y += 20;
    this.ptxt(`⭐ = √(pendapatan ÷ 5 jt) × (1 + 0,12 × Bakat Bintang)`, PANEL.x + 22, y + 6, 9, MUTED);
    y += 18;
    this.ptxt(
      `Pengali prestise: ×${(1 + 0.1 * Math.sqrt(state.prestige)).toFixed(2)} (renovasi ke-${state.prestige})`,
      PANEL.x + 22,
      y + 6,
      10,
      MUTED,
    );
    y += 24;
    this.ptxt("Tetap: ⭐ · bakat · perk · trofi · cabang · 💵", PANEL.x + 22, y + 6, 10, GREEN);
    y += 18;
    this.ptxt("Reset: kamar · uang · kelas · fasilitas · lantai", PANEL.x + 22, y + 6, 10, "#f87171");
    y += 26;
    this.ptxt("Tips: renovasi saat pertumbuhan melambat,", PANEL.x + 22, y + 6, 9, MUTED);
    y += 14;
    this.ptxt("bukan saat masih bisa naik cepat.", PANEL.x + 22, y + 6, 9, MUTED);
    y += 22;
    const ok = state.cycleIncome >= PRESTIGE_REQ;
    const label = this.armPrestige
      ? "⚠️ Yakin? Ketuk lagi untuk RESET"
      : `🔄 Renovasi Total (+${prestigeGain(state)} ⭐)`;
    this.pbtn(
      PANEL.x + 16,
      y,
      298,
      44,
      label,
      () => {
        if (!this.armPrestige) {
          this.armPrestige = true;
          this.armUntil = Date.now() + 4000;
          this.renderPanel();
        } else {
          this.armPrestige = false;
          this.after(this.session.prestige());
        }
      },
      { disabled: !ok, bg: this.armPrestige ? "#ef4444" : "#a855f7", fg: "#fff", size: 13 },
    );
    y += 54;
    this.finishScroll(y);
  }

  private renderPeringkat(): void {
    const state = this.session.state;
    let y = PANEL.top + 6;
    this.ptxt("🏆 Papan Mingguan", PANEL.x + 16, y + 8, 13, GOLD, "left", "800");
    y += 24;
    this.ptxt(`Reset ${resetIn("weekly", Date.now())} · Juara 1/2/3: 20/10/5 💵`, PANEL.x + 22, y + 6, 9, MUTED);
    y += 20;
    if (state.lb) {
      const elapsed = Math.max(0, (Date.now() - state.lb.start) / 1000);
      const rows = state.lb.bots.map((bot) => ({ name: bot.name, score: bot.rate * elapsed, me: false }));
      rows.push({ name: `${state.owner} (kamu)`, score: state.lb.income, me: true });
      rows.sort((a, b) => b.score - a.score);
      rows.forEach((row, index) => {
        this.pbox(PANEL.x + 12, y, PANEL.w - 24, 34, col(row.me ? "#78350f" : "#1e293b"), 7);
        this.ptxt(`${index + 1}. ${row.name}`, PANEL.x + 22, y + 17, 11, row.me ? GOLD : TEXT, "left", row.me ? "800" : "600");
        this.ptxt(formatMoney(row.score), PANEL.x + 296, y + 17, 10, MUTED, "right");
        y += 38;
      });
    }
    this.ptxt("Skor = pendapatan minggu ini. Main aktif untuk naik!", PANEL.x + 22, y + 8, 9, MUTED);
    y += 22;
    this.finishScroll(y);
  }

  private renderBantuan(): void {
    let y = PANEL.top + 6;
    for (const line of HELP_LINES) {
      if (line) this.ptxt(line, PANEL.x + 18, y + 7, 10, "#cbd5e1");
      y += 18;
    }
    this.finishScroll(y);
  }

  /* --------------------------------- modal ---------------------------------- */

  private renderModal(): void {
    if (!this.modalLayer) return;
    const entry = this.modal;
    if (!entry) return;
    const state = this.session.state;
    const room = state.rooms[entry.room];
    if (!room) {
      this.closeModal();
      return;
    }
    this.modalLayer.removeAll(true);
    this.modalRegions = [];
    this.layer = this.modalLayer;
    this.regions = this.modalRegions;

    const backdrop = this.add.graphics();
    backdrop.fillStyle(0x020617, 0.6);
    backdrop.fillRect(0, 0, W, H);
    this.modalLayer.add(backdrop);
    this.reg(0, 0, W, H, () => this.closeModal());

    const x = 260;
    const y = 150;
    const w = 440;
    const h = 330;
    this.box(x, y, w, h, col("#0f172a"), 14, col("#334155"));
    this.reg(x, y, w, h, () => {});

    const tenant = room.t ? TENANT_MAP[room.t.type] : null;
    this.txt(tenant ? `${tenant.emoji} ${tenant.name}` : "Kamar kosong", x + 24, y + 34, 18, GOLD, "left", "800");
    this.txt(`Kamar Lv.${room.lv} · ${currentClass(state).name}`, x + 24, y + 58, 12, MUTED);
    const rent = roomRent(state, room, this.incomeMul());
    const cls = currentClass(state);
    if (tenant && room.t) {
      this.txt(`Bayaran ×${tenant.pay} · Betah ${"⭐".repeat(tenant.betah)}`, x + 24, y + 88, 12, TEXT);
      this.txt(`Mood ${Math.round(room.t.mood)}% · Sisa tinggal ${formatTime(room.t.stay)}`, x + 24, y + 110, 12, TEXT);
      this.bar(x + 24, y + 124, w - 48, 8, room.t.mood / 100, room.t.mood > 60 ? 0x22c55e : room.t.mood > 30 ? 0xf59e0b : 0xef4444);
      this.txt(`Sewa ${formatMoney(rent)}/bln`, x + 24, y + 152, 13, GREEN, "left", "700");
      this.txt(`Tumpukan ${formatMoney(room.pile)} / ${formatMoney(rent * PILE_CAP_MONTHS)}`, x + 24, y + 176, 12, GOLD);
      this.txt("Tagih sebelum penuh — kalau penuh penghuni bisa pindah!", x + 24, y + 200, 10, MUTED);
    } else if (room.state === "ready") {
      this.txt("Kamar siap — penghuni baru akan datang sendiri.", x + 24, y + 100, 12, TEXT);
    } else {
      this.txt("Renovasi kamar ini agar penghuni bisa masuk.", x + 24, y + 100, 12, TEXT);
    }
    this.txt(`Kelas ${cls.emoji} ${cls.name} · ×${cls.mult.toFixed(2)}`, x + 24, y + 226, 10, MUTED);

    if (room.t || room.pile >= 1) {
      this.btn(x + 24, y + h - 64, 180, 40, `💰 Tagih ${formatMoney(room.pile)}`, () => this.collectRoom(room), {
        disabled: room.pile < 1,
        bg: "#22c55e",
        fg: "#052e16",
      });
    } else if (room.state === "empty") {
      this.btn(
        x + 24,
        y + h - 64,
        180,
        40,
        `🔨 Renovasi ${formatMoney(renovateCost(state, this.costMul()))}`,
        () => {
          this.after(this.session.renovate(room));
          this.renderModal();
        },
        { disabled: state.money < renovateCost(state, this.costMul()), bg: "#22c55e", fg: "#052e16", size: 12 },
      );
    } else {
      this.btn(x + 24, y + h - 64, 180, 40, "⏳ Menunggu…", null, { disabled: true });
    }

    const canUpgrade = room.lv < maxRoomLevel(state);
    this.btn(
      x + 220,
      y + h - 64,
      196,
      40,
      canUpgrade ? `▲ Upgrade ${formatMoney(upgradeCost(room, this.costMul()))}` : "Level MAKS",
      () => {
        this.after(this.session.upgrade(room));
        this.renderModal();
      },
      { disabled: !canUpgrade || state.money < upgradeCost(room, this.costMul()), bg: "#f59e0b" },
    );
    this.btn(x + w - 40, y + 12, 28, 28, "✖", () => this.closeModal(), { bg: "#334155", fg: TEXT });
  }

  /* --------------------------------- toasts --------------------------------- */

  private renderToasts(): void {
    if (!this.toastLayer) return;
    this.toastLayer.removeAll(true);
    this.layer = this.toastLayer;
    const now = Date.now();
    this.toasts = this.toasts.filter((entry) => entry.until > now);
    this.toasts.forEach((entry, index) => {
      const width = Math.min(560, 24 + entry.msg.length * 7.2);
      this.box(310 - width / 2, 60 + index * 30, width, 26, col("#0f172a"), 13, undefined, 0.9);
      this.txt(entry.msg, 310, 73 + index * 30, 11, "#fde68a", "center");
    });
  }

  /* -------------------------------- dynamic -------------------------------- */

  private refreshDynamic(): void {
    const state = this.session.state;
    const incomeMul = this.incomeMul();
    this.dyn.money?.setText(`💰 ${formatMoney(state.money)}`);
    this.dyn.rate?.setText(`+${formatMoney(kosRate(state, incomeMul) + royaltyRate(state, incomeMul))}/dtk`);
    this.dyn.stars?.setText(`⭐ ${state.stars}`);
    this.dyn.dollars?.setText(`💵 ${state.dollars}`);
    this.dyn.rating?.setText(`★ ${state.rating.toFixed(1).replace(".", ",")}`);
    let occupied = 0;
    for (const room of state.rooms) if (room.t) occupied += 1;
    this.dyn.occupancy?.setText(`🛏️ ${occupied}/${state.rooms.length}`);
    const progress = clamp(state.stats.income / this.session.level.targetMoney, 0, 1);
    this.dyn.targetBar?.setScale(progress, 1);
    let total = 0;
    for (const room of state.rooms) total += room.pile;
    this.dyn.bottomTotal?.setText(`💰 Tagih Semua · ${formatMoney(total)}`);
    this.dyn.rent?.setText(`💸 ${formatMoney(state.baseRent)}/bln`);
    this.dyn.boost?.setText(state.boostLeft > 0 ? `⚡×3 ${formatTime(state.boostLeft)}` : "");
    this.dyn.magnet?.setText(state.magnetLeft > 0 ? `🧲 ${formatTime(state.magnetLeft)}` : "");

    for (const [index, dynamic] of this.dynRooms) {
      const room = state.rooms[index];
      if (!room) continue;
      const rent = roomRent(state, room, incomeMul);
      const cap = rent * PILE_CAP_MONTHS;
      const pileProgress = cap > 0 ? clamp(room.pile / cap, 0, 1) : 0;
      dynamic.pileBar.setScale(pileProgress, 1);
      dynamic.pileBar.setFillStyle(room.pile >= cap - 1 ? 0xef4444 : 0xf59e0b);
      dynamic.pileText.setText(room.pile >= rent * 0.35 ? (room.pile >= cap - 1 ? "💰❗" : "💰") : "");
      if (room.t) {
        dynamic.moodBar.setScale(clamp(room.t.mood / 100, 0, 1), 1);
        dynamic.moodBar.setFillStyle(room.t.mood > 60 ? 0x22c55e : room.t.mood > 30 ? 0xf59e0b : 0xef4444);
      }
    }
  }
}
