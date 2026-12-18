/*
 * Phaser view for Supermarket Empire. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the store floor, the shelf planogram
 * and the manager ledger, and turns pointer, keyboard and touch-pad input
 * into shop actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x store manager's office on a
 * dithered teal desktop. The aisle map is a sunken tiled floor under a striped
 * awning, with beveled shelf fixtures and stamped customer tokens. The ledger
 * is a raised silver window whose figures sit in sunken wells, the day clock is
 * a segmented strip, and the receipt well closes the panel. Rules, economy and
 * HUD cadence stay in the session/logic modules.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  ITEM_IDS,
  ITEM_LABELS,
  RESTOCK,
  SHELF_X,
  clamp,
  formatMoney,
  marketingUpgradeCost,
  maxPriceFor,
  restockCostFor,
  shelfUpgradeCost,
  totalStock,
  type CustomerState,
  type ItemId,
  type SupermarketAction,
} from "./logic";
import { SupermarketSession, type SupermarketResult } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

/* Cartridge roles: red field, white surface, yellow accent. */
const C = cartridge("supermarket-empire");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* VGA chrome for the OS 9x office. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WALL = VGA.teal;
const WALL_DEEP = MIX.deepTeal;

/* One VGA hue per product line, with a dark step for icon plates. */
const ITEM_COLORS: Record<ItemId, number> = {
  apple: VGA.red,
  bread: VGA.yellow,
  milk: VGA.cyan,
  electronics: VGA.purple,
};
const ITEM_SHADES: Record<ItemId, number> = {
  apple: MIX.deepMaroon,
  bread: MIX.deepOlive,
  milk: MIX.deepNavy,
  electronics: MIX.deepPurple,
};

/* Cached dither tiles: wallpaper and the tiled floor are baked once. */
const TEX_WALL = "supermarket-empire-wall";
const TEX_FLOOR = "supermarket-empire-floor";

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ITEM_ICONS: Record<ItemId, readonly string[]> = {
  apple: ["...#..", "..##..", ".####.", "######", ".####.", "..##.."],
  bread: ["......", ".####.", "######", "######", ".####."],
  milk: ["..##..", ".####.", ".#..#.", "#....#", "#.##.#", "#.##.#", "#....#"],
  electronics: ["######", "#....#", "#.##.#", "#.##.#", "#....#", "######", ".#..#."],
};

const PERSON_ICON: readonly string[] = [
  "..###..",
  "..###..",
  "...#...",
  ".#####.",
  "#..#..#",
  "...#...",
  "..###..",
  "..#.#..",
  "..#.#..",
];

const QUESTION_ICON: readonly string[] = [".###.", "#...#", "....#", "...#.", "..#..", ".....", "..#.."];

const CART_ICON: readonly string[] = [
  "#......",
  "#.####.",
  "#.....#",
  "#.....#",
  ".#####.",
  "..#.#..",
];

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface LayoutMetrics {
  wide: boolean;
  store: Rect;
  panel: Rect;
}

interface StoreTransform {
  originX: number;
  originY: number;
  scale: number;
}

interface BarRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CustomerNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  bubble: Phaser.GameObjects.Graphics;
  artScale: number;
}

export interface SupermarketSceneHooks {
  onHelp: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, Math.max(1, max - 1))}…` : value;
}

export class SupermarketEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SupermarketSceneHooks;
  private readonly session: SupermarketSession;
  private root: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private selected: ItemId = "apple";
  private ready = false;
  private tickAccum = 0;
  private storeTransform: StoreTransform = { originX: 0, originY: 0, scale: 1 };
  private dayBar: Phaser.GameObjects.Graphics | null = null;
  private dayBarRect: BarRect = { x: 0, y: 0, w: 0, h: 0 };
  private dayText: Phaser.GameObjects.Text | null = null;
  private readonly stockTexts = new Map<ItemId, Phaser.GameObjects.Text>();
  private readonly priceTexts = new Map<ItemId, Phaser.GameObjects.Text>();
  private readonly stockBars = new Map<ItemId, Phaser.GameObjects.Graphics>();
  private readonly stockBarRects = new Map<ItemId, BarRect>();
  private readonly panelDetails = new Map<ItemId, Phaser.GameObjects.Text>();
  private readonly customerNodes = new Map<number, CustomerNode>();
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SupermarketSceneHooks) {
    super("supermarket-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SupermarketSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => {
        if (this.ready) this.showResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, WALL, WALL_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const blocked = this.keysBlocked();
    if (!blocked && !this.session.state.result) {
      this.tickAccum += delta;
      let steps = 0;
      while (this.tickAccum >= 100 && steps < 5) {
        this.tickAccum -= 100;
        steps += 1;
        this.session.tick();
      }
      if (this.session.state.result) this.tickAccum = 0;
      if (steps > 0) this.syncLive();
    }
    if (!blocked) this.consumePad();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.tickAccum = 0;
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.tickAccum = 0;
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.tickAccum = 0;
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.tickAccum = 0;
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const guard = (fn: () => void): (() => void) => () => {
      if (!this.keysBlocked()) fn();
    };
    const digits = ["ONE", "TWO", "THREE", "FOUR"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, guard(() => this.selectByIndex(index)));
    });
    keyboard.on("keydown-LEFT", guard(() => this.cycleItem(-1)));
    keyboard.on("keydown-A", guard(() => this.cycleItem(-1)));
    keyboard.on("keydown-RIGHT", guard(() => this.cycleItem(1)));
    keyboard.on("keydown-D", guard(() => this.cycleItem(1)));
    keyboard.on("keydown-UP", guard(() => this.changePrice(this.selected, 1)));
    keyboard.on("keydown-W", guard(() => this.changePrice(this.selected, 1)));
    keyboard.on("keydown-DOWN", guard(() => this.changePrice(this.selected, -1)));
    keyboard.on("keydown-S", guard(() => this.changePrice(this.selected, -1)));
    const restock = (): void => {
      if (!this.keysBlocked()) this.restock(this.selected);
    };
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      restock();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      event.preventDefault();
      restock();
    });
    keyboard.on("keydown-U", guard(() => this.upgradeShelf()));
    keyboard.on("keydown-M", guard(() => this.upgradeMarketing()));
    keyboard.on("keydown-H", guard(() => this.hooks.onHelp()));
    keyboard.on("keydown-R", () => this.restartLevel());
    keyboard.on("keydown-N", () => {
      if (this.session.state.result === "won") this.nextLevel();
    });
    keyboard.addCapture("LEFT,RIGHT,UP,DOWN,SPACE,ENTER,ONE,TWO,THREE,FOUR");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "left")) this.cycleItem(-1);
    if (this.shell.consumePress(0, "right")) this.cycleItem(1);
    if (this.shell.consumePress(0, "up")) this.changePrice(this.selected, 1);
    if (this.shell.consumePress(0, "down")) this.changePrice(this.selected, -1);
    if (this.shell.consumePress(0, "restock")) this.restock(this.selected);
    if (this.shell.consumePress(0, "shelf")) this.upgradeShelf();
    if (this.shell.consumePress(0, "marketing")) this.upgradeMarketing();
  }

  private selectByIndex(index: number): void {
    const item = ITEM_IDS[index];
    if (item) this.selectItem(item);
  }

  private selectItem(item: ItemId): void {
    if (this.keysBlocked()) return;
    this.selected = item;
    this.renderAll();
  }

  private cycleItem(direction: number): void {
    const index = ITEM_IDS.indexOf(this.selected);
    const next = ITEM_IDS[(index + direction + ITEM_IDS.length) % ITEM_IDS.length];
    if (next) this.selectItem(next);
  }

  private restock(item: ItemId): void {
    this.selected = item;
    this.act({ type: "restock", item });
  }

  private changePrice(item: ItemId, direction: number): void {
    this.selected = item;
    this.act({ type: "change_price", item, delta: direction });
  }

  private upgradeShelf(): void {
    this.act({ type: "upgrade_shelf" });
  }

  private upgradeMarketing(): void {
    this.act({ type: "upgrade_marketing" });
  }

  private act(action: SupermarketAction): void {
    if (this.keysBlocked()) return;
    if (!this.session.apply(action)) {
      this.toast(this.failureMessage(action));
      return;
    }
    this.renderAll();
  }

  private failureMessage(action: SupermarketAction): string {
    if (action.type === "restock") return `Stok ${ITEM_LABELS[action.item]} gagal: uang kurang atau rak penuh.`;
    if (action.type === "change_price") return "Harga tidak bisa diubah lagi.";
    if (action.type === "upgrade_shelf") return "Uang tidak cukup untuk upgrade rak.";
    return "Uang tidak cukup untuk upgrade marketing.";
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastText?.setText(message).setVisible(message.length > 0);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastMessage = "";
      this.toastText?.setText("").setVisible(false);
    });
  }

  private onResize(): void {
    this.wall?.setSize(this.scale.width, this.scale.height);
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: SupermarketResult): void {
    const title = result.won ? `Level ${result.level} Selesai!` : `Level ${result.level} Gagal`;
    const note = result.won
      ? result.endless
        ? "Endless: progres tersimpan, level berikutnya makin sulit."
        : result.level >= 100
          ? "Level 100 selesai! Mode endless 101+ terbuka."
          : "Progres campaign tersimpan. Lanjut ke level berikutnya."
      : "Coba lagi level ini. Progres tidak berubah.";
    const suffix = result.best ? " New best!" : "";
    const body = result.won
      ? `Target ${formatMoney(result.targetMoney)} tercapai pada hari ${result.day} dari ${result.dayLimit}. ` +
        `Uang akhir ${formatMoney(result.money)} (${result.served} pelanggan dilayani).${suffix} ${note}`
      : `Target ${formatMoney(result.targetMoney)} belum tercapai. ` +
        `Uang akhir ${formatMoney(result.money)} pada hari ${result.dayLimit}. ${note}`;
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.level >= 100 ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const level = this.session.level;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(level.targetMoney));
    this.shell.setChip("day", `${Math.min(state.day, level.dayLimit)}/${level.dayLimit}`);
    this.shell.setChip("rep", `${Math.round(state.reputation)}%`);
    this.shell.setChip("stock", String(totalStock(state.inventory)));
    this.shell.setChip("best", formatMoney(this.session.bestMoney));
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    this.customerNodes.clear();
    this.stockTexts.clear();
    this.priceTexts.clear();
    this.stockBars.clear();
    this.stockBarRects.clear();
    this.panelDetails.clear();
    this.dayBar = null;
    this.dayText = null;
    this.toastText = null;
    const metrics = this.computeMetrics();
    this.drawStore(metrics);
    this.drawPanel(metrics);
    this.syncLive();
  }

  private computeMetrics(): LayoutMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const wide = width >= 760 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = Math.max(300, Math.min(400, width * 0.32));
      const storeWidth = width - panelWidth - margin * 3;
      return {
        wide,
        store: { left: margin, top: margin, width: storeWidth, height: height - margin * 2 },
        panel: {
          left: margin * 2 + storeWidth,
          top: margin,
          width: panelWidth,
          height: height - margin * 2,
        },
      };
    }
    const storeHeight = Math.max(150, Math.min(340, height * 0.46));
    return {
      wide,
      store: { left: margin, top: margin, width: width - margin * 2, height: storeHeight },
      panel: {
        left: margin,
        top: margin * 2 + storeHeight,
        width: width - margin * 2,
        height: Math.max(120, height - storeHeight - margin * 3),
      },
    };
  }

  /* ------------------------------- store floor ------------------------------- */

  private drawStore(metrics: LayoutMetrics): void {
    const store = metrics.store;
    const chrome = this.add.graphics();
    this.root?.add(chrome);

    hardShadow(chrome, store.left, store.top, store.width, store.height, 3, INK);
    bevelRect(chrome, store.left, store.top, store.width, store.height, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(chrome, store.left + 2, store.top + 2, store.width - 4, 18, TITLE);
    pixelRect(chrome, store.left + 2, store.top + 20, store.width - 4, 1, TITLE_DEEP);
    this.label(store.left + 8, store.top + 3, "AISLE MAP", 12, TEXT, 0, 0, true);
    this.label(
      store.left + store.width - 8,
      store.top + 3,
      `LV ${this.session.levelIndex}${this.session.endless ? "+" : ""}`,
      12,
      TEXT,
      1,
      0,
      true,
    );

    const mapX = store.left + 8;
    const mapY = store.top + 28;
    const mapW = store.width - 16;
    const mapH = Math.max(60, store.height - 28 - 42);
    wellRect(chrome, mapX, mapY, mapW, mapH, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });

    const floorKey = patternTexture(this, TEX_FLOOR, PAPER, MIX.silverLight, DITHER.check50, 4);
    this.root?.add(
      this.add.tileSprite(mapX + 2, mapY + 2, mapW - 4, mapH - 4, floorKey).setOrigin(0, 0),
    );

    const scale = Math.min((mapW - 16) / 960, (mapH - 16) / 580);
    const originX = mapX + (mapW - 960 * scale) / 2;
    const originY = mapY + (mapH - 580 * scale) / 2;
    this.storeTransform = { originX, originY, scale };
    const px = (x: number): number => originX + x * scale;
    const py = (y: number): number => originY + y * scale;

    const map = this.add.graphics();
    this.root?.add(map);

    /* Striped awning across the top of the shop front. */
    const stripe = 10;
    for (let x = mapX + 2; x < mapX + mapW - 2; x += stripe) {
      const w = Math.min(stripe, mapX + mapW - 2 - x);
      const color = Math.floor((x - mapX) / stripe) % 2 === 0 ? FIELD : PAPER;
      pixelRect(map, x, mapY + 2, w, 6, color);
      fillPolygon(
        map,
        [
          [x, mapY + 8],
          [x + w, mapY + 8],
          [x + w / 2, mapY + 13],
        ],
        color,
      );
    }
    pixelRect(map, mapX + 2, mapY + 2, mapW - 4, 1, FIELD_DEEP);

    /* Aisle guide lines. */
    for (let row = 1; row <= 4; row += 1) {
      pixelLine(map, px(60), py(240 + row * 60), px(900), py(240 + row * 60), VGA.gray, 1);
    }

    /* Entrance mat on the right, checkout counter on the left. */
    const matW = Math.min(120, mapW * 0.26);
    const matX = mapX + mapW - matW - 14;
    const matY = mapY + mapH - 14;
    ditherFill(map, matX, matY, matW, 10, SURFACE_DEEP, PAPER, DITHER.check25, 2);
    pixelRect(map, matX, matY, 2, 10, CHROME_DARK);
    pixelRect(map, matX + matW - 2, matY, 2, 10, CHROME_DARK);

    const counterW = Math.min(150, mapW * 0.34);
    const counterX = mapX + 12;
    const counterY = mapY + mapH - 26;
    hardShadow(map, counterX, counterY, counterW, 16, 2, INK);
    bevelRect(map, counterX, counterY, counterW, 16, {
      fill: MIX.brown,
      light: VGA.yellow,
      dark: MIX.deepMaroon,
      thickness: 2,
    });
    stampSprite(map, CART_ICON, { "#": PAPER }, counterX + 12, counterY + 8, 1);
    if (counterW >= 96) {
      this.label(counterX + 26, counterY + 2, "KASIR", 12, PAPER, 0, 0, true);
    }

    /* Shelf fixtures: the planogram row. */
    const spacing = 200 * scale;
    for (const item of ITEM_IDS) {
      const shelfW = Math.round(clamp(spacing * 0.8, 22, 150));
      const shelfH = Math.round(clamp(100 * scale, 40, 100));
      const center = px(SHELF_X[item]);
      const x = clamp(center - shelfW / 2, mapX + 3, mapX + mapW - shelfW - 3);
      const y = Math.max(mapY + 16, py(86));
      const active = item === this.selected;
      const showLabel = shelfW >= 56;
      const showText = shelfW >= 56 && shelfH >= 54;

      if (active) {
        bevelRect(map, x - 3, y - 3, shelfW + 6, shelfH + 6, {
          raised: true,
          light: ACCENT,
          dark: ACCENT,
          thickness: 2,
        });
      }
      hardShadow(map, x, y, shelfW, shelfH, 2, INK);
      bevelRect(map, x, y, shelfW, shelfH, {
        fill: MIX.brown,
        light: VGA.yellow,
        dark: MIX.deepMaroon,
        thickness: 2,
      });
      pixelRect(map, x + 2, y + 2, shelfW - 4, 11, ITEM_SHADES[item]);
      if (showLabel) {
        this.label(
          x + shelfW / 2,
          y + 1,
          ellipsize(ITEM_LABELS[item], Math.max(3, Math.floor((shelfW - 6) / 7))),
          12,
          TEXT,
          0.5,
          0,
          true,
        );
      }

      const innerW = shelfW - 6;
      const cols = Math.max(1, Math.min(3, Math.floor(innerW / 8)));
      const blockW = Math.max(3, Math.floor((innerW - (cols - 1) * 2) / cols));
      const rows = shelfH >= 48 ? 2 : 1;
      if (innerW >= 8) pixelRect(map, x + 3, y + 15, innerW, rows * 9 + 2, PAPER);
      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          pixelRect(
            map,
            x + 4 + col * (blockW + 2),
            y + 16 + row * 9,
            blockW,
            7,
            ITEM_COLORS[item],
          );
        }
      }

      const bar: BarRect = {
        x: x + 4,
        y: y + shelfH - (showText ? 24 : 10),
        w: shelfW - 8,
        h: Math.max(4, Math.min(6, Math.floor(shelfH / 8))),
      };
      this.stockBarRects.set(item, bar);
      pixelRect(map, bar.x, bar.y, bar.w, bar.h, INK);
      const barNode = this.add.graphics();
      this.root?.add(barNode);
      this.stockBars.set(item, barNode);

      if (showText) {
        pixelRect(map, x + 2, y + shelfH - 16, shelfW - 4, 14, PAPER);
        this.priceTexts.set(item, this.label(x + 4, y + shelfH - 16, "", 12, INK));
        this.stockTexts.set(item, this.label(x + shelfW - 4, y + shelfH - 16, "", 12, INK, 1, 0));
      }

      const zone = this.add
        .zone(x, y, shelfW, shelfH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.selectItem(item));
      this.root?.add(zone);
    }

    /* Day clock strip along the bottom of the window. */
    this.dayText = this.label(store.left + 8, store.top + store.height - 34, "", 12, INK, 0, 0, true);
    wellRect(chrome, store.left + 8, store.top + store.height - 20, store.width - 16, 14, INK, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.dayBarRect = { x: store.left + 10, y: store.top + store.height - 18, w: store.width - 20, h: 10 };
    this.dayBar = this.add.graphics();
    this.root?.add(this.dayBar);

    this.toastText = this.add
      .text(mapX + mapW / 2, mapY + mapH - 22, this.toastMessage, {
        ...pixelTextStyle(12, hex(ACCENT), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setOrigin(0.5, 0.5)
      .setVisible(this.toastMessage.length > 0);
    this.root?.add(this.toastText);
  }

  /* --------------------------------- ledger ---------------------------------- */

  private drawPanel(metrics: LayoutMetrics): void {
    const panel = metrics.panel;
    const level = this.session.level;
    const g = this.add.graphics();
    this.root?.add(g);

    hardShadow(g, panel.left, panel.top, panel.width, panel.height, 3, INK);
    bevelRect(g, panel.left, panel.top, panel.width, panel.height, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, panel.left + 2, panel.top + 2, panel.width - 4, 18, TITLE);
    pixelRect(g, panel.left + 2, panel.top + 20, panel.width - 4, 1, TITLE_DEEP);
    this.label(panel.left + 8, panel.top + 3, "STORE LEDGER", 12, TEXT, 0, 0, true);
    this.label(
      panel.left + panel.width - 8,
      panel.top + 3,
      `LV ${this.session.levelIndex}${this.session.endless ? "+" : ""}`,
      12,
      TEXT,
      1,
      0,
      true,
    );

    const pad = 8;
    const left = panel.left + pad;
    const innerW = panel.width - pad * 2;
    const compact = panel.height < 320;
    const tight = panel.height < 190;
    let y = panel.top + 26;

    if (!tight) {
      this.label(
        left,
        y,
        ellipsize(
          `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${level.name}`,
          Math.max(8, Math.floor(innerW / 7)),
        ),
        14,
        INK,
        0,
        0,
        true,
      );
      y += 20;
      if (!compact) {
        wellRect(g, left, y, innerW, 18, PAPER, {
          light: CHROME_LIGHT,
          dark: SURFACE_DEEP,
          thickness: 1,
        });
        this.label(
          left + 6,
          y + 2,
          ellipsize(
            `Target ${formatMoney(level.targetMoney)} · ${level.dayLimit} hari · sewa ${formatMoney(level.rent)}/hari`,
            Math.max(8, Math.floor((innerW - 12) / 7)),
          ),
          12,
          MUTED,
        );
        y += 22;
      }
    }

    const rowH = Math.max(
      26,
      Math.min(
        48,
        Math.floor(
          (panel.height - (y - panel.top) - (tight ? 30 : 40)) / ITEM_IDS.length,
        ),
      ),
    );
    for (const item of ITEM_IDS) {
      const active = item === this.selected;
      const rowHeight = rowH - 4;

      bevelRect(g, left, y, innerW, rowHeight, {
        fill: active ? PAPER : CHROME,
        light: CHROME_LIGHT,
        dark: active ? TITLE : CHROME_DARK,
        thickness: active ? 2 : 1,
      });

      const plate = Math.min(18, rowHeight - 6);
      wellRect(g, left + 4, y + 4, plate, plate, ITEM_COLORS[item], {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      stampSprite(
        g,
        ITEM_ICONS[item],
        { "#": ITEM_SHADES[item] },
        left + 4 + plate / 2,
        y + 4 + plate / 2,
        1,
      );
      const showDetail = rowHeight >= 30;
      this.label(
        left + 26,
        showDetail ? y + 1 : y + Math.max(1, Math.floor((rowHeight - 14) / 2)),
        ITEM_LABELS[item],
        12,
        INK,
        0,
        0,
        true,
      );

      if (showDetail) {
        const detail = this.add
          .text(left + 26, y + 15, this.itemDetail(item), pixelTextStyle(12, hex(MUTED)))
          .setOrigin(0, 0);
        this.root?.add(detail);
        this.panelDetails.set(item, detail);
      }

      const buttonH = showDetail ? Math.max(16, rowHeight - 14) : Math.max(14, rowHeight - 10);
      const buttonY = y + (rowHeight - buttonH) / 2;
      const smallW = 26;
      const restockW = Math.min(84, Math.max(56, innerW * 0.26));
      const bx = left + innerW - smallW * 2 - restockW - 10;
      const restockLabel =
        buttonH >= 30
          ? `Stok +${RESTOCK[item].amount}\n${formatMoney(restockCostFor(level, item))}`
          : `+${RESTOCK[item].amount} ${formatMoney(restockCostFor(level, item))}`;
      const priceSize: PixelTextSize = buttonH >= 22 ? 16 : 12;
      this.drawButton(g, bx, buttonY, restockW, buttonH, restockLabel, true, false, () =>
        this.restock(item),
      );
      this.drawButton(g, bx + restockW + 4, buttonY, smallW, buttonH, "−", true, false, () =>
        this.changePrice(item, -1),
      priceSize);
      this.drawButton(
        g,
        bx + restockW + 4 + smallW + 4,
        buttonY,
        smallW,
        buttonH,
        "+",
        true,
        false,
        () => this.changePrice(item, 1),
        priceSize,
      );

      const selectW = Math.max(40, bx - left - 6);
      const zone = this.add
        .zone(left, y, selectW, rowHeight)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.selectItem(item));
      this.root?.add(zone);

      y += rowH;
    }

    y += 6;
    const halfW = (innerW - 6) / 2;
    const upgradeH = tight ? 18 : 26;
    this.drawButton(g, left, y, halfW, upgradeH, `Rak +50 · ${formatMoney(shelfUpgradeCost(level))}`, true, false, () =>
      this.upgradeShelf(),
    );
    this.drawButton(
      g,
      left + halfW + 6,
      y,
      halfW,
      upgradeH,
      `Marketing · ${formatMoney(marketingUpgradeCost(level))}`,
      true,
      false,
      () => this.upgradeMarketing(),
    );
    y += upgradeH + 6;

    const remaining = panel.top + panel.height - pad - y;
    if (remaining >= 34) {
      const noteH = Math.min(remaining, 72);
      wellRect(g, left, y, innerW, noteH, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      const hint = `Pelanggan menerima ${ITEM_LABELS[this.selected]} sampai ${formatMoney(
        maxPriceFor(level, this.selected),
      )}.`;
      const note = this.add.text(left + 6, y + 4, `${level.note}\n${hint}`, {
        ...pixelTextStyle(12, hex(INK)),
        wordWrap: { width: innerW - 12 },
      });
      this.root?.add(note);

      const footerY = y + noteH + 8;
      if (panel.top + panel.height - pad - footerY >= 40) {
        this.drawReceiptFooter(g, left, footerY, innerW);
      }
    }
  }

  private drawReceiptFooter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
  ): void {
    const pattern = [2, 1, 1, 2, 1, 3, 1, 1, 2, 1, 2, 2, 1, 1, 3, 1, 1, 2, 1, 2];
    let cursor = x;
    let index = 0;
    while (cursor < x + width - 2) {
      const barW = pattern[index % pattern.length] ?? 1;
      const visible = Math.min(barW, x + width - 2 - cursor);
      if (index % 2 === 0) pixelRect(g, cursor, y, visible, 20, INK);
      cursor += barW + 1;
      index += 1;
    }
    this.label(
      x + width / 2,
      y + 22,
      `SM-${String(this.session.levelIndex).padStart(3, "0")} · TERIMA KASIH`,
      12,
      MUTED,
      0.5,
      0,
    );
  }

  private drawButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    labelText: string,
    enabled: boolean,
    active: boolean,
    onClick: () => void,
    size: PixelTextSize = 12,
  ): void {
    if (width <= 0 || height <= 0) return;
    bevelRect(g, x, y, width, height, {
      fill: active ? TITLE : enabled ? CHROME : SURFACE,
      light: active ? ACCENT : CHROME_LIGHT,
      dark: active ? TITLE_DEEP : CHROME_DARK,
      thickness: 2,
    });
    if (!enabled && !active) {
      ditherFill(g, x + 2, y + 2, width - 4, height - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
    }
    this.label(
      x + width / 2,
      y + height / 2,
      labelText,
      size,
      active ? TEXT : enabled ? INK : MUTED,
      0.5,
      0.5,
      true,
      "center",
    );
    if (enabled) {
      const zone = this.add
        .zone(x + width / 2, y + height / 2, width, height)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      this.root?.add(zone);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    bold = false,
    align: "left" | "center" = "left",
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, { ...pixelTextStyle(size, hex(color), { bold }), align })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private itemDetail(item: ItemId): string {
    const state = this.session.state;
    return `stok ${state.inventory[item]} · harga ${formatMoney(state.prices[item])}`;
  }

  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
    empty: number,
  ): void {
    const seg = 6;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : empty);
    }
  }

  /* ----------------------------- live (per tick) ----------------------------- */

  private syncLive(): void {
    if (!this.root) return;
    const state = this.session.state;
    const level = this.session.level;

    for (const item of ITEM_IDS) {
      this.stockTexts.get(item)?.setText(String(state.inventory[item]));
      const priceText = this.priceTexts.get(item);
      if (priceText) {
        const tooPricey = state.prices[item] > maxPriceFor(level, item);
        priceText.setText(`${formatMoney(state.prices[item])}${tooPricey ? "!" : ""}`);
        priceText.setColor(hex(tooPricey ? VGA.maroon : INK));
      }
      this.panelDetails.get(item)?.setText(this.itemDetail(item));

      const bar = this.stockBars.get(item);
      const rect = this.stockBarRects.get(item);
      if (bar && rect) {
        bar.clear();
        const ratio = Math.min(1, state.inventory[item] / 20);
        this.segmentedBar(bar, rect.x, rect.y, rect.w, rect.h, ratio, ITEM_COLORS[item], MIX.deepGray);
      }
    }

    if (this.dayBar && this.dayBarRect.w > 0) {
      const rect = this.dayBarRect;
      this.dayBar.clear();
      const ratio = Math.max(0, Math.min(1, state.time / 100));
      this.segmentedBar(
        this.dayBar,
        rect.x,
        rect.y,
        rect.w,
        rect.h,
        ratio,
        state.time > 80 ? VGA.yellow : REWARD,
        MIX.deepGray,
      );
    }
    this.dayText?.setText(
      `Hari ${Math.min(state.day, level.dayLimit)}/${level.dayLimit} · ` +
        `${formatMoney(state.money)} / ${formatMoney(level.targetMoney)} · ${Math.floor(state.time)}%`,
    );

    this.syncCustomers();
  }

  private syncCustomers(): void {
    const { originX, originY, scale } = this.storeTransform;
    const alive = new Set<number>();
    for (const customer of this.session.state.customers) {
      alive.add(customer.id);
      let node = this.customerNodes.get(customer.id);
      if (!node) {
        node = this.createCustomerNode(scale);
        this.customerNodes.set(customer.id, node);
      }
      node.container.setPosition(
        Math.round(originX + customer.x * scale),
        Math.round(originY + customer.y * scale),
      );
      this.drawCustomer(node, customer.state);
    }
    for (const [id, node] of [...this.customerNodes]) {
      if (alive.has(id)) continue;
      node.container.destroy(true);
      this.customerNodes.delete(id);
    }
  }

  private createCustomerNode(scale: number): CustomerNode {
    const body = this.add.graphics();
    const bubble = this.add.graphics();
    const container = this.add.container(0, 0, [bubble, body]);
    this.root?.add(container);
    return { container, body, bubble, artScale: Math.max(1, Math.min(2, Math.round(scale * 3))) };
  }

  private drawCustomer(node: CustomerNode, state: CustomerState): void {
    const s = node.artScale;
    const color = state === "happy" ? REWARD : state === "angry" ? DANGER : PROP;
    node.body.clear();
    stampSprite(node.body, PERSON_ICON, { "#": color }, 0, -4 * s, s);

    node.bubble.clear();
    const shopping = state === "walking" || state === "buying";
    if (!shopping) return;
    const bubbleY = -9 * s - 5 * s;
    pixelEllipse(node.bubble, 0, bubbleY, 5 * s, 3 * s, PAPER);
    pixelRect(node.bubble, -s, bubbleY + 2 * s, 2 * s, 2 * s, PAPER);
    stampSprite(node.bubble, QUESTION_ICON, { "#": INK }, 0, bubbleY, s);
  }
}
