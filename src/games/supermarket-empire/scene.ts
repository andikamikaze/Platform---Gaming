/*
 * Phaser view for Supermarket Empire. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the store, the shelf/price panel and
 * the HUD, and turns pointer, keyboard and touch-pad input into shop actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  ITEM_IDS,
  ITEM_LABELS,
  RESTOCK,
  SHELF_X,
  formatMoney,
  marketingUpgradeCost,
  maxPriceFor,
  restockCostFor,
  shelfUpgradeCost,
  totalStock,
  type ItemId,
  type SupermarketAction,
} from "./logic";
import { SupermarketSession, type SupermarketResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111827;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";
const ACCENT = tokenValue("accent", "dark") || "#38bdf8";

const ITEM_COLORS: Record<ItemId, number> = {
  apple: 0xef4444,
  bread: 0xf59e0b,
  milk: 0x3b82f6,
  electronics: 0x8b5cf6,
};

const FLOOR = 0x0d1526;
const FLOOR_LINE = 0x1e293b;
const SHELF = 0x1f2937;
const BUTTON = 0x16233c;
const BUTTON_ACTIVE = 0x1e3a5f;
const OK = 0x10b981;
const WARN = 0xf59e0b;
const BAD = 0xef4444;
const WALKER = 0x94a3b8;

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
  body: Phaser.GameObjects.Arc;
  bubble: Phaser.GameObjects.Arc;
  mark: Phaser.GameObjects.Text;
}

export interface SupermarketSceneHooks {
  onHelp: () => void;
}

export class SupermarketEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SupermarketSceneHooks;
  private readonly session: SupermarketSession;
  private root: Phaser.GameObjects.Container | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.tickAccum = 0;
    this.renderAll();
    this.updateHud();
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
    this.toastText?.setText(message);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastMessage = "";
      if (this.toastText?.active) this.toastText.setText("");
    });
  }

  private onResize(): void {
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
      const panelWidth = Math.max(270, Math.min(380, width * 0.3));
      const storeWidth = width - panelWidth - margin * 3;
      return {
        wide,
        store: { left: margin, top: margin, width: storeWidth, height: height - margin * 2 },
        panel: { left: margin * 2 + storeWidth, top: margin, width: panelWidth, height: height - margin * 2 },
      };
    }
    const storeHeight = Math.max(150, Math.min(360, height * 0.46));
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

  private drawStore(metrics: LayoutMetrics): void {
    const store = metrics.store;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(store.left, store.top, store.width, store.height, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(store.left, store.top, store.width, store.height, 10);

    const scale = Math.min(store.width / 960, store.height / 580);
    const originX = store.left + (store.width - 960 * scale) / 2;
    const originY = store.top + (store.height - 580 * scale) / 2;
    this.storeTransform = { originX, originY, scale };
    const px = (x: number): number => originX + x * scale;
    const py = (y: number): number => originY + y * scale;

    g.fillStyle(FLOOR, 1);
    g.fillRoundedRect(px(40), py(60), 880 * scale, 505 * scale, Math.max(3, 8 * scale));
    g.lineStyle(1, FLOOR_LINE, 0.6);
    for (let row = 1; row <= 4; row += 1) {
      g.lineBetween(px(60), py(240 + row * 60), px(900), py(240 + row * 60));
    }

    this.dayBarRect = { x: px(50), y: py(20), w: 860 * scale, h: Math.max(8, 24 * scale) };
    this.dayBar = this.add.graphics();
    this.root?.add(this.dayBar);
    this.dayText = this.label(
      px(60),
      py(20) + this.dayBarRect.h / 2,
      "",
      this.fontSize(13, scale),
      TEXT,
      0,
      0.5,
    );

    for (const item of ITEM_IDS) {
      const shelfX = px(SHELF_X[item] - 75);
      const shelfY = py(100);
      const shelfW = 150 * scale;
      const shelfH = 100 * scale;
      g.fillStyle(SHELF, 1);
      g.fillRoundedRect(shelfX, shelfY, shelfW, shelfH, Math.max(2, 6 * scale));
      g.fillStyle(ITEM_COLORS[item], 0.28);
      g.fillRoundedRect(shelfX, shelfY, shelfW, Math.max(2, 5 * scale), Math.max(2, 5 * scale));

      this.label(shelfX + 6 * scale, shelfY + 5 * scale, ITEM_LABELS[item], this.fontSize(15, scale), TEXT);

      const bar: BarRect = {
        x: shelfX + 6 * scale,
        y: shelfY + shelfH * 0.42,
        w: shelfW - 12 * scale,
        h: Math.max(5, shelfH * 0.2),
      };
      this.stockBarRects.set(item, bar);
      const barNode = this.add.graphics();
      this.root?.add(barNode);
      this.stockBars.set(item, barNode);

      this.priceTexts.set(
        item,
        this.label(shelfX + 6 * scale, shelfY + shelfH - 24 * scale, "", this.fontSize(12, scale), TEXT),
      );
      this.stockTexts.set(
        item,
        this.label(shelfX + 6 * scale, shelfY + shelfH - 12 * scale, "", this.fontSize(12, scale), TEXT),
      );

      const zone = this.add
        .zone(shelfX, shelfY, shelfW, shelfH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.selectItem(item));
      this.root?.add(zone);
    }

    this.toastText = this.label(px(60), py(560), this.toastMessage, this.fontSize(13, scale), "#fbbf24", 0, 0.5);
  }

  private drawPanel(metrics: LayoutMetrics): void {
    const panel = metrics.panel;
    const level = this.session.level;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(panel.left, panel.top, panel.width, panel.height, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(panel.left, panel.top, panel.width, panel.height, 10);

    const pad = 8;
    const left = panel.left + pad;
    const innerW = panel.width - pad * 2;
    const compact = panel.height < 300;
    let y = panel.top + pad;

    this.label(
      left,
      y,
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${level.name}`,
      10,
      TEXT,
    );
    y += 14;
    if (!compact) {
      this.label(
        left,
        y,
        `Target ${formatMoney(level.targetMoney)} · ${level.dayLimit} hari · sewa ${formatMoney(level.rent)}/hari`,
        8,
        MUTED,
      );
      y += 13;
    }

    const rowH = Math.max(
      24,
      Math.min(40, Math.floor((panel.height - (y - panel.top) - 40) / ITEM_IDS.length)),
    );
    for (const item of ITEM_IDS) {
      const active = item === this.selected;
      g.fillStyle(active ? BUTTON_ACTIVE : BUTTON, 1);
      g.fillRoundedRect(left, y, innerW, rowH - 4, 6);
      g.lineStyle(1, active ? 0x38bdf8 : EDGE, 1);
      g.strokeRoundedRect(left, y, innerW, rowH - 4, 6);
      g.fillStyle(ITEM_COLORS[item], 1);
      g.fillCircle(left + 8, y + 10, 4);

      this.label(left + 16, y + 3, ITEM_LABELS[item], 9, TEXT);
      const detail = this.add
        .text(left + 16, y + 15, this.itemDetail(item), {
          fontFamily: UI_FONT,
          fontSize: "8px",
          color: MUTED,
        })
        .setOrigin(0, 0);
      this.root?.add(detail);
      this.panelDetails.set(item, detail);

      const buttonH = Math.max(14, rowH - 18);
      const buttonY = y + (rowH - 4 - buttonH) / 2;
      const smallW = 26;
      const restockW = Math.min(88, Math.max(56, innerW * 0.3));
      const bx = left + innerW - smallW * 2 - restockW - 8;
      this.drawButton(
        g,
        bx,
        buttonY,
        restockW,
        buttonH,
        `Stok +${RESTOCK[item].amount}\n${formatMoney(restockCostFor(level, item))}`,
        true,
        false,
        () => this.restock(item),
        7.5,
      );
      this.drawButton(g, bx + restockW + 4, buttonY, smallW, buttonH, "−", true, false, () => this.changePrice(item, -1), 10);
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
        10,
      );

      const selectW = Math.max(40, innerW - (smallW * 2 + restockW + 12));
      const zone = this.add.zone(left, y, selectW, rowH - 4).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.selectItem(item));
      this.root?.add(zone);

      y += rowH;
    }

    y += 6;
    const halfW = (innerW - 6) / 2;
    this.drawButton(
      g,
      left,
      y,
      halfW,
      26,
      `Rak +50 · ${formatMoney(shelfUpgradeCost(level))}`,
      true,
      false,
      () => this.upgradeShelf(),
      8,
    );
    this.drawButton(
      g,
      left + halfW + 6,
      y,
      halfW,
      26,
      `Marketing · ${formatMoney(marketingUpgradeCost(level))}`,
      true,
      false,
      () => this.upgradeMarketing(),
      8,
    );
    y += 32;

    const remaining = panel.top + panel.height - pad - y;
    if (remaining > 12) {
      const hint = `Pelanggan menerima ${ITEM_LABELS[this.selected]} sampai ${formatMoney(
        maxPriceFor(level, this.selected),
      )}.`;
      const note = this.add.text(left, y, `${level.note}\n${hint}`, {
        fontFamily: UI_FONT,
        fontSize: "8px",
        color: MUTED,
        wordWrap: { width: innerW },
      });
      this.root?.add(note);
    }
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
    fontSize = 8,
  ): void {
    g.fillStyle(active ? BUTTON_ACTIVE : BUTTON, enabled || active ? 1 : 0.45);
    g.fillRoundedRect(x, y, width, height, 5);
    g.lineStyle(1, active ? 0x38bdf8 : EDGE, enabled || active ? 1 : 0.35);
    g.strokeRoundedRect(x, y, width, height, 5);
    this.label(
      x + width / 2,
      y + height / 2,
      labelText,
      Math.min(fontSize, height * 0.5),
      enabled || active ? (active ? ACCENT : TEXT) : "#64748b",
      0.5,
      0.5,
    );
    if (enabled) {
      const zone = this.add.zone(x + width / 2, y + height / 2, width, height).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      this.root?.add(zone);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, size)}px`,
        color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private fontSize(base: number, scale: number): number {
    return Math.max(6.5, Math.min(base, base * scale));
  }

  private itemDetail(item: ItemId): string {
    const state = this.session.state;
    return `stok ${state.inventory[item]} · harga ${formatMoney(state.prices[item])}`;
  }

  /* ----------------------------- live (per tick) ----------------------------- */

  private syncLive(): void {
    if (!this.root) return;
    const state = this.session.state;
    const level = this.session.level;

    for (const item of ITEM_IDS) {
      this.stockTexts.get(item)?.setText(`Stok ${state.inventory[item]}`);
      const priceText = this.priceTexts.get(item);
      if (priceText) {
        const tooPricey = state.prices[item] > maxPriceFor(level, item);
        priceText.setText(`Harga ${formatMoney(state.prices[item])}${tooPricey ? "!" : ""}`);
        priceText.setColor(tooPricey ? "#f87171" : TEXT);
      }
      this.panelDetails.get(item)?.setText(this.itemDetail(item));

      const bar = this.stockBars.get(item);
      const rect = this.stockBarRects.get(item);
      if (bar && rect) {
        bar.clear();
        bar.fillStyle(0x0b1220, 1);
        bar.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, Math.min(3, rect.h / 2));
        const ratio = Math.min(1, state.inventory[item] / 20);
        if (ratio > 0) {
          bar.fillStyle(ITEM_COLORS[item], 1);
          bar.fillRoundedRect(rect.x, rect.y, Math.max(2, rect.w * ratio), rect.h, Math.min(3, rect.h / 2));
        }
      }
    }

    if (this.dayBar && this.dayBarRect.w > 0) {
      const rect = this.dayBarRect;
      this.dayBar.clear();
      this.dayBar.fillStyle(0x0b1220, 1);
      this.dayBar.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, Math.min(4, rect.h / 2));
      const ratio = Math.max(0, Math.min(1, state.time / 100));
      const fillW = Math.max(2, rect.w * ratio);
      this.dayBar.fillStyle(state.time > 80 ? WARN : OK, 1);
      this.dayBar.fillRoundedRect(
        rect.x,
        rect.y,
        fillW,
        rect.h,
        Math.min(4, rect.h / 2, fillW / 2),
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
      node.container.setPosition(originX + customer.x * scale, originY + customer.y * scale);
      const happy = customer.state === "happy";
      const angry = customer.state === "angry";
      node.body.setFillStyle(happy ? OK : angry ? BAD : WALKER, 1);
      const shopping = customer.state === "walking" || customer.state === "buying";
      node.bubble.setVisible(shopping);
      node.mark.setVisible(shopping);
    }
    for (const [id, node] of [...this.customerNodes]) {
      if (alive.has(id)) continue;
      node.container.destroy(true);
      this.customerNodes.delete(id);
    }
  }

  private createCustomerNode(scale: number): CustomerNode {
    const radius = Math.max(3, 8 * scale);
    const body = this.add.circle(0, 0, radius, WALKER);
    const bubble = this.add.circle(0, -radius * 2.2, Math.max(2, radius * 0.8), 0xffffff);
    const mark = this.add
      .text(0, -radius * 2.2, "?", {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6, radius * 1.4)}px`,
        color: "#000000",
        fontStyle: "bold",
      })
      .setOrigin(0.5);
    const container = this.add.container(0, 0, [body, bubble, mark]);
    this.root?.add(container);
    return { container, body, bubble, mark };
  }
}
