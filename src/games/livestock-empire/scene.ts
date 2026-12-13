/*
 * Phaser view for Livestock Empire. All rules live in logic.ts/session.ts;
 * this file draws the barn, the three herds and the action buttons, and turns
 * pointer, keyboard and touch-pad input into barn actions.
 */
import Phaser from "phaser";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_MAX,
  FEED_BATCH,
  LIVESTOCK_IDS,
  SPECIES,
  buyCost,
  clamp,
  feedUnitCost,
  formatMoney,
  herdSize,
  sellPrice,
  type LivestockAction,
  type LivestockId,
} from "./logic";
import { LivestockSession, type LivestockCheatId, type LivestockResultInfo } from "./session";

const SKY = 0x87ceeb;
const GRASS = 0x90ee90;
const INK = "#111827";
const MUTED = "#475569";
const TARGET_INK = "#9f1239";
const FEED_INK = "#166534";
const READY_INK = "#006400";
const BUTTON_FILL = 0xfef3c7;
const BUTTON_STROKE = 0x92400e;
const BUTTON_TEXT = "#7c2d12";
const DISABLED_FILL = 0xe5e7eb;
const DISABLED_STROKE = 0x9ca3af;
const DISABLED_TEXT = "#9ca3af";
const SELECT_STROKE = 0x2563eb;
const BAR_BG = 0x555555;
const BAR_LOW = 0xffa000;
const BAR_READY = 0x00c853;

type BarnButtonId =
  | "buy-chicken"
  | "buy-cow"
  | "buy-sheep"
  | "buy-feed"
  | "feed"
  | "next-day"
  | "sell-chicken"
  | "sell-cow"
  | "sell-sheep";

interface AnimalTexts {
  label: Phaser.GameObjects.Text;
  count: Phaser.GameObjects.Text;
  pct: Phaser.GameObjects.Text;
  price: Phaser.GameObjects.Text;
  ready: Phaser.GameObjects.Text;
}

interface ButtonNode {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

interface AnimalCenter {
  x: number;
  y: number;
  radius: number;
}

export interface LivestockSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const BUTTON_ORDER: readonly BarnButtonId[] = [
  "buy-chicken",
  "buy-cow",
  "buy-sheep",
  "buy-feed",
  "feed",
  "next-day",
  "sell-chicken",
  "sell-cow",
  "sell-sheep",
];

const BUTTON_LABELS: Record<BarnButtonId, string> = {
  "buy-chicken": "Buy Chicken Max",
  "buy-cow": "Buy Cow Max",
  "buy-sheep": "Buy Sheep Max",
  "buy-feed": "Buy Feed (10)",
  feed: "Feed (10)",
  "next-day": "Next Day",
  "sell-chicken": "Sell Chicken",
  "sell-cow": "Sell Cow",
  "sell-sheep": "Sell Sheep",
};

export class LivestockScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LivestockSceneHooks;
  private readonly session: LivestockSession;

  private bgGfx!: Phaser.GameObjects.Graphics;
  private cardGfx!: Phaser.GameObjects.Graphics;
  private titleText!: Phaser.GameObjects.Text;
  private dayText!: Phaser.GameObjects.Text;
  private moneyText!: Phaser.GameObjects.Text;
  private targetText!: Phaser.GameObjects.Text;
  private feedText!: Phaser.GameObjects.Text;
  private noteText!: Phaser.GameObjects.Text;
  private noticeText!: Phaser.GameObjects.Text;

  private animalTexts!: Record<LivestockId, AnimalTexts>;
  private readonly buttonNodes = new Map<BarnButtonId, ButtonNode>();
  private readonly animalCenters = new Map<LivestockId, AnimalCenter>();

  private selected: LivestockId = "chicken";
  private hudSignature = "";

  constructor(shell: GameShell, hooks: LivestockSceneHooks) {
    super("livestock-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LivestockSession({
      onHud: () => this.updateHud(),
      onResult: (info) => this.handleResult(info),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY);
    this.bgGfx = this.add.graphics().setDepth(0);
    this.cardGfx = this.add.graphics().setDepth(1);

    this.titleText = this.makeText(20, INK, true);
    this.dayText = this.makeText(14, MUTED);
    this.moneyText = this.makeText(20, INK, true).setOrigin(1, 0);
    this.targetText = this.makeText(14, TARGET_INK).setOrigin(1, 0);
    this.feedText = this.makeText(14, FEED_INK).setOrigin(1, 0);
    this.noteText = this.makeText(13, MUTED).setOrigin(0.5, 0);
    this.noticeText = this.makeText(13, "#7c2d12", true).setOrigin(0.5, 0);

    const animals = {} as Record<LivestockId, AnimalTexts>;
    for (const id of LIVESTOCK_IDS) {
      animals[id] = {
        label: this.makeText(18, INK, true).setOrigin(0.5, 0),
        count: this.makeText(18, INK, true).setOrigin(0.5, 0.5),
        pct: this.makeText(13, INK).setOrigin(0.5, 0),
        price: this.makeText(12, FEED_INK, true).setOrigin(0.5, 0),
        ready: this.makeText(12, READY_INK, true).setOrigin(0.5, 0),
      };
    }
    this.animalTexts = animals;

    for (const id of BUTTON_ORDER) {
      const rect = this.add.rectangle(0, 0, 10, 10, BUTTON_FILL).setStrokeStyle(2, BUTTON_STROKE);
      const label = this.makeText(12, BUTTON_TEXT, true).setOrigin(0.5);
      rect
        .setInteractive({ useHandCursor: true })
        .on("pointerdown", () => {
          if (this.isButtonEnabled(id)) this.runButton(id);
        });
      this.buttonNodes.set(id, { rect, label });
    }

    this.bindInput();
    this.layout();
    this.refreshLevelView();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "select")) this.cycleSelected(1);
    if (this.shell.consumePress(0, "buy")) this.buyMax(this.selected);
    if (this.shell.consumePress(0, "sell")) this.sell(this.selected);
    if (this.shell.consumePress(0, "feed")) this.feed();
    if (this.shell.consumePress(0, "next")) this.nextDay();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.refreshLevelView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    if (this.session.state.phase === "won") this.session.next();
    else this.session.restart();
    this.refreshLevelView();
  }

  changeLevel(direction: number): void {
    this.shell.hideDialog("result");
    if (direction < 0) this.session.prev();
    else this.session.next();
    this.refreshLevelView();
  }

  runCheat(id: LivestockCheatId): void {
    this.session.applyCheat(id);
    this.refreshLevelView();
  }

  private makeText(size: number, color: string, bold = false): Phaser.GameObjects.Text {
    return this.add.text(0, 0, "", {
      fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
      fontSize: `${size}px`,
      fontStyle: bold ? "bold" : "normal",
      color,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const pad = Math.round(clamp(width * 0.02, 10, 20));
    const headerH = Math.round(clamp(pad + 66, 64, 92));
    const buttonAreaH = Math.round(clamp(height * 0.32, 120, 184));
    const noteH = 36;
    const gridTop = height - pad - buttonAreaH;
    const animalTop = headerH;
    const animalBottom = Math.max(animalTop + 90, gridTop - noteH);

    this.bgGfx.clear();
    this.bgGfx.fillStyle(SKY, 1);
    this.bgGfx.fillRect(0, 0, width, height * 0.6);
    this.bgGfx.fillStyle(GRASS, 1);
    this.bgGfx.fillRect(0, height * 0.6, width, height * 0.4);

    this.titleText.setPosition(pad, pad);
    this.dayText.setPosition(pad, pad + 26);
    this.moneyText.setPosition(width - pad, pad);
    this.targetText.setPosition(width - pad, pad + 26);
    this.feedText.setPosition(width - pad, pad + 46);
    this.noteText.setPosition(width / 2, gridTop - 26);
    this.noticeText.setPosition(width / 2, gridTop - 9);

    const slot = (width - pad * 2) / 3;
    const midY = animalTop + (animalBottom - animalTop) * 0.5;
    const radius = Math.round(clamp(Math.min(slot * 0.26, (animalBottom - animalTop) * 0.2), 14, 40));
    const labelSize = Math.round(clamp(radius * 0.5, 11, 18));
    const countSize = Math.round(clamp(radius * 0.52, 12, 20));
    const smallSize = Math.round(clamp(radius * 0.36, 9, 13));

    LIVESTOCK_IDS.forEach((id, index) => {
      const x = pad + slot * (index + 0.5);
      this.animalCenters.set(id, { x, y: midY, radius });
      const texts = this.animalTexts[id];
      texts.label.setPosition(x, midY - radius - 20).setFontSize(labelSize);
      texts.count.setPosition(x, midY).setFontSize(countSize);
      texts.pct.setPosition(x, midY + radius + 10).setFontSize(smallSize);
      texts.price.setPosition(x, midY + radius + 40).setFontSize(smallSize);
      texts.ready.setPosition(x, midY + radius + 56).setFontSize(smallSize);
    });

    const cols = 3;
    const rows = 3;
    const gap = Math.round(clamp(width * 0.006, 4, 8));
    const cellW = (width - pad * 2 - gap * (cols - 1)) / cols;
    const cellH = (buttonAreaH - gap * (rows - 1)) / rows;
    BUTTON_ORDER.forEach((id, index) => {
      const node = this.buttonNodes.get(id);
      if (!node) return;
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = pad + cellW / 2 + col * (cellW + gap);
      const y = gridTop + cellH / 2 + row * (cellH + gap);
      node.rect.setPosition(x, y).setSize(cellW, cellH);
      // The input hit area is captured at setInteractive time; rebuild it after
      // resizing so the whole button stays clickable on every screen size.
      node.rect.removeInteractive();
      node.rect.setInteractive({ useHandCursor: true });
      node.label.setPosition(x, y).setFontSize(Math.round(clamp(cellW * 0.075, 9, 13)));
    });
  }

  /* -------------------------------- refresh -------------------------------- */

  private refreshLevelView(): void {
    const state = this.session.state;
    this.titleText.setText(
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${state.levelName}`,
    );
    this.dayText.setText(`Day ${state.day}/${state.dayLimit} · Sales ${state.salesToday}/${state.salesPerDay}`);
    this.moneyText.setText(`Money ${formatMoney(state.money)}`);
    this.targetText.setText(`Target ${formatMoney(state.targetMoney)}`);
    this.feedText.setText(`Feed ${state.feed}`);
    this.noteText.setText(state.levelNote);
    this.noticeText.setText(state.notice);

    for (const id of LIVESTOCK_IDS) {
      const texts = this.animalTexts[id];
      const allowed = state.species.includes(id);
      const count = state.livestock[id];
      const maturity = state.maturity[id];
      texts.label.setText(SPECIES[id].label);
      if (!allowed) {
        texts.count.setText("Locked");
        texts.pct.setText("");
        texts.price.setText("");
        texts.ready.setText("");
        continue;
      }
      texts.count.setText(`x${count.toLocaleString("en-US")}`);
      texts.pct.setText(`${Math.round(maturity)}%`);
      texts.price.setText(`Sell ${formatMoney(sellPrice(id, state.modifiers))}`);
      texts.ready.setText(maturity >= 100 && count > 0 ? "READY TO SELL" : "");
    }

    for (const id of BUTTON_ORDER) {
      const node = this.buttonNodes.get(id);
      if (!node) continue;
      const enabled = this.isButtonEnabled(id);
      node.rect.setFillStyle(enabled ? BUTTON_FILL : DISABLED_FILL);
      node.rect.setStrokeStyle(2, enabled ? BUTTON_STROKE : DISABLED_STROKE);
      node.label.setText(BUTTON_LABELS[id]).setColor(enabled ? BUTTON_TEXT : DISABLED_TEXT);
    }

    this.drawCards();
    this.updateHud();
  }

  private drawCards(): void {
    const g = this.cardGfx;
    g.clear();
    const state = this.session.state;
    for (const id of LIVESTOCK_IDS) {
      const center = this.animalCenters.get(id);
      if (!center) continue;
      const { x, y, radius } = center;
      const allowed = state.species.includes(id);
      const maturity = state.maturity[id];

      g.fillStyle(allowed ? colorOf(SPECIES[id].color) : 0xcccccc, 1);
      g.fillCircle(x, y, radius);
      g.lineStyle(3, 0x000000, 1);
      g.strokeCircle(x, y, radius);

      if (!allowed) continue;

      const barW = Math.min(150, radius * 3.4);
      const barX = x - barW / 2;
      const barY = y + radius + 24;
      g.fillStyle(BAR_BG, 1);
      g.fillRect(barX, barY, barW, 12);
      g.fillStyle(maturity >= 100 ? BAR_READY : BAR_LOW, 1);
      g.fillRect(barX, barY, barW * (clamp(maturity, 0, 100) / 100), 12);
      g.lineStyle(2, 0x000000, 1);
      g.strokeRect(barX, barY, barW, 12);

      if (this.selected === id) {
        g.lineStyle(3, SELECT_STROKE, 0.9);
        g.strokeRoundedRect(x - radius - 12, y - radius - 30, radius * 2 + 24, radius * 2 + 96, 12);
      }
    }
  }

  private updateHud(): void {
    const state = this.session.state;
    const values: Record<string, string> = {
      level: `${this.session.levelIndex}${this.session.endless ? "+" : `/${CAMPAIGN_MAX}`}`,
      day: `${state.day}/${state.dayLimit}`,
      money: formatMoney(state.money),
      target: formatMoney(state.targetMoney),
      feed: String(state.feed),
      sales: `${state.salesToday}/${state.salesPerDay}`,
      best: this.session.best === null ? "\u2013" : formatMoney(this.session.best),
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  /* ------------------------------- actions -------------------------------- */

  private isButtonEnabled(id: BarnButtonId): boolean {
    const state = this.session.state;
    if (state.phase !== "play") return false;
    switch (id) {
      case "buy-chicken":
      case "buy-cow":
      case "buy-sheep": {
        const type = id.slice(4) as LivestockId;
        return state.species.includes(type) && state.money >= buyCost(type, state.modifiers);
      }
      case "buy-feed":
        return state.money >= FEED_BATCH * feedUnitCost(state.modifiers);
      case "feed":
        return state.feed >= FEED_BATCH && herdSize(state) > 0;
      case "next-day":
        return true;
      case "sell-chicken":
      case "sell-cow":
      case "sell-sheep": {
        const type = id.slice(5) as LivestockId;
        return (
          state.species.includes(type) &&
          state.livestock[type] > 0 &&
          state.maturity[type] >= 100 &&
          !state.soldToday[type] &&
          state.salesToday < state.salesPerDay
        );
      }
    }
  }

  private runButton(id: BarnButtonId): void {
    switch (id) {
      case "buy-chicken":
        this.buyMax("chicken");
        break;
      case "buy-cow":
        this.buyMax("cow");
        break;
      case "buy-sheep":
        this.buyMax("sheep");
        break;
      case "buy-feed":
        this.buyFeed();
        break;
      case "feed":
        this.feed();
        break;
      case "next-day":
        this.nextDay();
        break;
      case "sell-chicken":
        this.sell("chicken");
        break;
      case "sell-cow":
        this.sell("cow");
        break;
      case "sell-sheep":
        this.sell("sheep");
        break;
    }
  }

  private act(action: LivestockAction): void {
    this.session.act(action);
    this.refreshLevelView();
  }

  private buyMax(type: LivestockId): void {
    this.selected = type;
    this.act({ type: "buy", kind: type, max: true });
  }

  private sell(type: LivestockId): void {
    this.selected = type;
    this.act({ type: "sell", kind: type });
  }

  private feed(): void {
    this.act({ type: "feed", amount: FEED_BATCH });
  }

  private buyFeed(): void {
    this.act({ type: "buyFeed", amount: FEED_BATCH });
  }

  private nextDay(): void {
    this.act({ type: "nextDay" });
  }

  private select(type: LivestockId): void {
    this.selected = type;
    this.refreshLevelView();
  }

  private cycleSelected(direction: number): void {
    const index = LIVESTOCK_IDS.indexOf(this.selected);
    const next = LIVESTOCK_IDS[(index + direction + LIVESTOCK_IDS.length) % LIVESTOCK_IDS.length];
    if (next) this.select(next);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("SPACE,UP,DOWN,LEFT,RIGHT");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "Enter" || event.code === "KeyN" || event.code === "Space") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "Digit1":
        this.select("chicken");
        break;
      case "Digit2":
        this.select("cow");
        break;
      case "Digit3":
        this.select("sheep");
        break;
      case "ArrowLeft":
        this.cycleSelected(-1);
        break;
      case "ArrowRight":
        this.cycleSelected(1);
        break;
      case "KeyB":
      case "Space":
      case "Enter":
        this.buyMax(this.selected);
        break;
      case "KeyS":
        this.sell(this.selected);
        break;
      case "KeyF":
        this.feed();
        break;
      case "KeyG":
        this.buyFeed();
        break;
      case "KeyN":
        this.nextDay();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  /* -------------------------------- result -------------------------------- */

  private handleResult(info: LivestockResultInfo): void {
    this.updateHud();
    const finished = this.session.state;
    this.time.delayedCall(300, () => {
      if (this.session.state !== finished) return;
      this.shell.hideDialog("cheats");
      this.shell.hideDialog("help");
      const title = info.won
        ? info.cheated
          ? "Level complete (assisted)"
          : "Level complete!"
        : "Out of days";
      const lines: string[] = [];
      if (info.won) {
        lines.push(`Reached ${formatMoney(info.target)} on day ${info.day} with ${formatMoney(info.money)}.`);
        if (info.best !== null) {
          lines.push(`Best on this level: ${formatMoney(info.best)}${info.newBest ? " (new best!)" : ""}.`);
        }
        if (info.cheated) lines.push("Assisted run - progress was not saved.");
      } else {
        lines.push(
          `You collected ${formatMoney(info.money)} of ${formatMoney(info.target)} in ${info.dayLimit} days.`,
        );
        lines.push("Try again: buy livestock, feed them to 100%, then sell before the day ends.");
      }
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (info.won) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else {
        actions[0] = { label: "Retry", variant: "primary", onClick: () => this.restartLevel() };
      }
      this.shell.showDialog("result", { title, body: lines.join(" "), actions });
    });
  }

  private onShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.removeAllListeners();
  }
}

function colorOf(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}
