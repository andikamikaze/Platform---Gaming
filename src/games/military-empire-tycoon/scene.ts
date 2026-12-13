/*
 * Phaser view for Military Empire: the base cards, tax control, target/rival
 * progress and HUD. Rules live in logic.ts, campaign state in session.ts.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BUILDING_KEYS,
  BUILDING_LABELS,
  buildCost,
  clamp,
  formatMoney,
  formatTime,
  hqMultiplier,
  production,
  rivalReachSecond,
  taxAmount,
  type BuildingKey,
} from "./logic";
import { MilitarySession, type CheatId, type MilitaryResult } from "./session";

const UI_FONT = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const BOARD_BG = 0x0d1420;
const CARD = 0x16233c;
const CARD_DIM = 0x141a26;
const CARD_OK = 0x14532d;
const FOCUS = 0xf59e0b;
const GOOD = 0x4ade80;
const BAD = 0xf87171;
const GOLD = 0xfbbf24;
const TAX_ON = 0x166534;

type FocusItem = BuildingKey | "tax";
const FOCUS_ITEMS: readonly FocusItem[] = [...BUILDING_KEYS, "tax"];
const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "tax"] as const;

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface SceneMetrics {
  width: number;
  height: number;
  compact: boolean;
  base: Rect;
  panel: Rect;
}

export interface MilitarySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for military-empire-tycoon; all rules live in logic.ts/session.ts. */
export class MilitaryEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MilitarySceneHooks;
  private readonly session: MilitarySession;
  private root: Phaser.GameObjects.Container | null = null;
  private focusIndex = 0;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: MilitarySceneHooks) {
    super("military-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MilitarySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.renderAll, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.renderAll, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.session.tick(delta);
    const pressed = new Set<string>();
    for (const control of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) pressed.add(control);
    }
    if (pressed.size === 0 || this.keysBlocked()) return;
    if (pressed.has("left") || pressed.has("up")) this.moveFocus(-1);
    if (pressed.has("right") || pressed.has("down")) this.moveFocus(1);
    if (pressed.has("ok")) this.activateFocus();
    if (pressed.has("tax")) this.collectTax();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.next();
    this.updateHud();
  }

  cheat(id: CheatId): void {
    this.session.cheat(id);
    this.updateHud();
  }

  /* ---------------------------------- input --------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => {
        const kind = BUILDING_KEYS[index];
        if (kind) this.tryBuild(kind);
      });
    });
    keyboard.on("keydown-T", () => this.collectTax());
    keyboard.on("keydown-UP", () => this.moveFocus(-1));
    keyboard.on("keydown-DOWN", () => this.moveFocus(1));
    keyboard.on("keydown-LEFT", () => this.moveFocus(-1));
    keyboard.on("keydown-RIGHT", () => this.moveFocus(1));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.activateFocus();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private moveFocus(direction: number): void {
    if (this.keysBlocked()) return;
    const count = FOCUS_ITEMS.length;
    this.focusIndex = (this.focusIndex + direction + count) % count;
    this.renderAll();
  }

  private activateFocus(): void {
    if (this.keysBlocked()) return;
    const item = FOCUS_ITEMS[this.focusIndex];
    if (!item) return;
    if (item === "tax") this.collectTax();
    else this.tryBuild(item);
  }

  private tryBuild(kind: BuildingKey): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    const cost = buildCost(kind, state.def);
    if (
      state.resources.money < cost.money ||
      state.resources.steel < cost.steel ||
      state.resources.fuel < cost.fuel
    ) {
      const extras = `${cost.steel ? `, ${cost.steel} steel` : ""}${cost.fuel ? `, ${cost.fuel} fuel` : ""}`;
      this.toast(`Need ${formatMoney(cost.money)}${extras}.`);
      return;
    }
    if (!this.session.build(kind)) return;
    if (!this.session.state.over) this.toast(`${BUILDING_LABELS[kind]} upgraded.`);
  }

  private collectTax(): void {
    if (this.keysBlocked()) return;
    const amount = taxAmount(this.session.state.buildings, this.session.level);
    if (!this.session.collectTax()) return;
    if (!this.session.state.over) this.toast(`Tax collected: +${formatMoney(amount)}.`);
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastMessage = "";
      this.renderAll();
    });
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: MilitaryResult): void {
    const title = result.won ? "Target reached!" : "Level failed";
    const why =
      result.reason === "rival"
        ? "The rival reached the target first."
        : result.reason === "time"
          ? "Time ran out before the target."
          : result.reason === "cheat"
            ? "Won with a cheat."
            : `You reached ${formatMoney(result.money)}.`;
    const suffix = result.cheated ? " Cheats were used; progress was not saved." : result.best ? " New best!" : "";
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      body:
        `${why}${suffix}\n` +
        `Money ${formatMoney(result.money)} / ${formatMoney(result.target)} · time left ${formatTime(result.timeLeft)} · ` +
        `rival ${formatMoney(result.rivalMoney)} · score ${result.score}.`,
      actions,
    });
  }

  private hideAllDialogs(): void {
    for (const name of ["result", "help", "cheats"]) this.shell.hideDialog(name);
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("money", formatMoney(state.resources.money));
    this.shell.setChip("target", formatMoney(state.def.targetMoney));
    this.shell.setChip("time", formatTime(state.timeLeft));
    this.shell.setChip("rival", formatMoney(state.rivalMoney));
    this.shell.setChip("steel", String(Math.floor(state.resources.steel)));
    this.shell.setChip("fuel", String(Math.floor(state.resources.fuel)));
    this.shell.setChip("manpower", String(Math.floor(state.resources.manpower)));
    this.shell.setChip("score", String(state.score));
    this.renderAll();
  }

  /* -------------------------------- rendering ------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.drawBase(metrics);
    this.drawPanel(metrics);
    this.drawToast(metrics);
  }

  private computeMetrics(): SceneMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const gap = 8;
    const wide = width >= 720 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.32, 240, 380);
      const baseWidth = width - panelWidth - margin * 3;
      return {
        width,
        height,
        compact: false,
        base: { left: margin, top: margin, width: baseWidth, height: height - margin * 2 },
        panel: {
          left: margin * 2 + baseWidth,
          top: margin,
          width: panelWidth,
          height: height - margin * 2,
        },
      };
    }
    const baseHeight = Math.max(150, height * 0.62);
    const panelTop = margin + baseHeight + gap;
    return {
      width,
      height,
      compact: true,
      base: { left: margin, top: margin, width: width - margin * 2, height: baseHeight },
      panel: {
        left: margin,
        top: panelTop,
        width: width - margin * 2,
        height: Math.max(60, height - panelTop - margin),
      },
    };
  }

  private drawBase(metrics: SceneMetrics): void {
    const area = metrics.base;
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);

    g.fillStyle(BOARD_BG, 1);
    g.fillRoundedRect(area.left, area.top, area.width, area.height, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(area.left, area.top, area.width, area.height, 10);

    const pad = Math.max(6, Math.min(10, area.width * 0.02));
    const titleSize = this.textSize(metrics, 11);
    this.label(
      area.left + pad,
      area.top + pad,
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${state.def.name}`,
      titleSize,
      TEXT,
    );

    const taxHeight = Math.max(24, Math.min(36, area.height * 0.09));
    const taxRect: Rect = {
      left: area.left + pad,
      top: area.top + area.height - pad - taxHeight,
      width: area.width - pad * 2,
      height: taxHeight,
    };

    const gridTop = area.top + pad + titleSize + 8;
    const gridHeight = Math.max(40, taxRect.top - 8 - gridTop);
    const gap = 6;
    const cols = 2;
    const rows = 3;
    const cardWidth = (area.width - pad * 2 - gap) / cols;
    const cardHeight = (gridHeight - gap * (rows - 1)) / rows;

    this.drawBuildingCard(
      g,
      { left: area.left + pad, top: gridTop, width: cardWidth * 2 + gap, height: cardHeight },
      "hq",
      metrics,
    );

    const small: readonly BuildingKey[] = ["mine", "refinery", "barracks", "trainingCamp"];
    small.forEach((kind, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2) + 1;
      this.drawBuildingCard(
        g,
        {
          left: area.left + pad + col * (cardWidth + gap),
          top: gridTop + row * (cardHeight + gap),
          width: cardWidth,
          height: cardHeight,
        },
        kind,
        metrics,
      );
    });

    this.drawActionButton(
      g,
      taxRect,
      `COLLECT TAX  +${formatMoney(taxAmount(state.buildings, state.def))}`,
      !state.over,
      FOCUS_ITEMS[this.focusIndex] === "tax",
      () => this.collectTax(),
      metrics,
    );
  }

  private drawBuildingCard(
    g: Phaser.GameObjects.Graphics,
    rect: Rect,
    kind: BuildingKey,
    metrics: SceneMetrics,
  ): void {
    const state = this.session.state;
    const cost = buildCost(kind, state.def);
    const affordable =
      state.resources.money >= cost.money &&
      state.resources.steel >= cost.steel &&
      state.resources.fuel >= cost.fuel;
    const focused = FOCUS_ITEMS[this.focusIndex] === kind;
    const level = state.buildings[kind];

    g.fillStyle(affordable ? CARD : CARD_DIM, state.over ? 0.5 : 1);
    g.fillRoundedRect(rect.left, rect.top, rect.width, rect.height, 6);
    g.lineStyle(focused ? 2 : 1, focused ? FOCUS : affordable ? CARD_OK : EDGE, 1);
    g.strokeRoundedRect(rect.left, rect.top, rect.width, rect.height, 6);

    const pad = 6;
    const titleSize = this.cardTextSize(rect, metrics, 0.36);
    this.label(rect.left + pad, rect.top + pad, BUILDING_LABELS[kind], titleSize, TEXT);
    this.label(rect.left + rect.width - pad, rect.top + pad, `Lv ${level}`, titleSize, GOLD, 1, 0);

    const effectSize = this.cardTextSize(rect, metrics, 0.32);
    this.label(rect.left + pad, rect.top + rect.height * 0.44, this.effectLabel(kind), effectSize, MUTED);

    const costSize = this.cardTextSize(rect, metrics, 0.32);
    const extras = `${cost.steel ? ` · ${cost.steel} steel` : ""}${cost.fuel ? ` · ${cost.fuel} fuel` : ""}`;
    this.label(
      rect.left + pad,
      rect.top + rect.height - pad - costSize,
      `${formatMoney(cost.money)}${extras}`,
      costSize,
      affordable ? GOOD : BAD,
    );

    const zone = this.add
      .zone(rect.left, rect.top, rect.width, rect.height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      this.focusIndex = Math.max(0, FOCUS_ITEMS.indexOf(kind));
      this.tryBuild(kind);
    });
    this.root?.add(zone);
  }

  private effectLabel(kind: BuildingKey): string {
    const state = this.session.state;
    const prod = production(state.buildings, state.def);
    if (kind === "hq") return `x${hqMultiplier(state.buildings).toFixed(2)} all output`;
    if (kind === "mine") return `+${prod.steel.toFixed(1)} steel/s`;
    if (kind === "refinery") return `+${prod.fuel.toFixed(1)} fuel/s`;
    if (kind === "barracks") return `+${prod.manpower.toFixed(1)} troops/s`;
    return `+${(20 * hqMultiplier(state.buildings) * state.def.modifiers.incomeMul).toFixed(1)} $/s`;
  }

  private drawActionButton(
    g: Phaser.GameObjects.Graphics,
    rect: Rect,
    label: string,
    enabled: boolean,
    active: boolean,
    onClick: () => void,
    metrics: SceneMetrics,
  ): void {
    g.fillStyle(active ? TAX_ON : CARD, enabled || active ? 1 : 0.45);
    g.fillRoundedRect(rect.left, rect.top, rect.width, rect.height, 6);
    g.lineStyle(active ? 2 : 1, active ? FOCUS : EDGE, enabled || active ? 1 : 0.35);
    g.strokeRoundedRect(rect.left, rect.top, rect.width, rect.height, 6);
    this.label(
      rect.left + rect.width / 2,
      rect.top + rect.height / 2,
      label,
      this.textSize(metrics, 10.5),
      enabled || active ? TEXT : MUTED,
      0.5,
      0.5,
    );
    if (enabled) {
      const zone = this.add
        .zone(rect.left, rect.top, rect.width, rect.height)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      this.root?.add(zone);
    }
  }

  private drawPanel(metrics: SceneMetrics): void {
    const area = metrics.panel;
    if (area.width < 40 || area.height < 30) return;
    const state = this.session.state;
    const def = state.def;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(PANEL, 0.96);
    g.fillRoundedRect(area.left, area.top, area.width, area.height, 10);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(area.left, area.top, area.width, area.height, 10);

    const pad = Math.max(6, Math.min(10, area.width * 0.025));
    const innerWidth = area.width - pad * 2;
    const bottom = area.top + area.height - pad;
    const size = this.textSize(metrics, 10.5);
    let y = area.top + pad;

    const line = (text: string, color: string | number, font: number): void => {
      if (y + font > bottom) return;
      this.label(area.left + pad, y, text, font, color);
      y += font + 4;
    };

    line(`LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""}`, GOLD, size);
    line(def.name, TEXT, size);
    const rivalIn = Math.max(0, rivalReachSecond(def) - state.elapsed);
    line(`Time ${formatTime(state.timeLeft)} · Rival in ${formatTime(rivalIn)}`, TEXT, size);

    y += 2;
    const barHeight = Math.max(6, Math.min(10, area.height * 0.03));
    const target = Math.max(1, def.targetMoney);
    const moneyPct = Math.min(1, state.resources.money / target);
    const rivalPct = Math.min(1, state.rivalMoney / target);
    if (y + barHeight * 2 + size + 12 <= bottom) {
      this.label(
        area.left + pad,
        y,
        `You ${formatMoney(state.resources.money)} · Rival ${formatMoney(state.rivalMoney)} / ${formatMoney(target)}`,
        Math.max(7, size - 1),
        MUTED,
      );
      y += size + 2;
      this.drawBar(g, area.left + pad, y, innerWidth, barHeight, moneyPct, GOOD);
      y += barHeight + 3;
      this.drawBar(g, area.left + pad, y, innerWidth, Math.max(4, barHeight * 0.6), rivalPct, BAD);
      y += barHeight + 8;
    }

    const best = this.session.best;
    line(`Score ${state.score} · Best ${best ? formatMoney(best.money) : "—"}`, MUTED, Math.max(7, size - 1));

    const remaining = bottom - y;
    if (remaining > size + 8 && !metrics.compact) {
      const note = this.add.text(area.left + pad, y, def.note, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(7, size - 2)}px`,
        color: MUTED,
        wordWrap: { width: innerWidth },
      });
      this.root?.add(note);
      y += note.height + 4;
    }

    if (bottom - y > size) {
      line("1-5 build · T tax · R restart · H help · C cheats", MUTED, Math.max(6.5, size - 2));
    }
  }

  private drawBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    pct: number,
    color: number,
  ): void {
    g.fillStyle(0x0b1220, 1);
    g.fillRoundedRect(x, y, width, height, height / 2);
    if (pct > 0) {
      g.fillStyle(color, 0.9);
      g.fillRoundedRect(x, y, Math.max(3, width * Math.min(1, pct)), height, height / 2);
    }
  }

  private drawToast(metrics: SceneMetrics): void {
    if (!this.toastMessage) return;
    const width = Math.min(metrics.width - 24, 520);
    const height = Math.max(24, this.textSize(metrics, 11) + 14);
    const left = (metrics.width - width) / 2;
    const top = metrics.height - height - 10;
    const g = this.add.graphics();
    this.root?.add(g);
    g.fillStyle(0x111827, 0.95);
    g.fillRoundedRect(left, top, width, height, 6);
    g.lineStyle(1, FOCUS, 0.8);
    g.strokeRoundedRect(left, top, width, height, 6);
    this.label(
      left + width / 2,
      top + height / 2,
      this.toastMessage,
      this.textSize(metrics, 10.5),
      TEXT,
      0.5,
      0.5,
    );
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: number,
    color: string | number,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, {
        fontFamily: UI_FONT,
        fontSize: `${Math.max(6.5, size)}px`,
        color: typeof color === "number" ? `#${color.toString(16).padStart(6, "0")}` : color,
        fontStyle: "bold",
      })
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }

  private textSize(metrics: SceneMetrics, base: number): number {
    const factor = clamp(Math.min(metrics.width / 520, metrics.height / 420), 0.72, 1.35);
    return base * factor;
  }

  private cardTextSize(rect: Rect, metrics: SceneMetrics, factor: number): number {
    return Math.max(6.5, Math.min(this.textSize(metrics, 10.5), rect.height * factor));
  }
}
