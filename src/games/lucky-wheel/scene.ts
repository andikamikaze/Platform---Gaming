/*
 * Phaser view for Lucky Wheel. Wheel rules, campaign and progress live in
 * logic.ts/levels.ts/session.ts; this file draws the wheel and side panel and
 * turns pointer, keyboard and touch-pad input into spins.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLLECT_KEYS,
  SEGMENT_DEGREES,
  SEGMENTS,
  SPIN_MS,
  targetShort,
  targetText,
  type CheatKey,
  type CheatOutcome,
  type CollectKey,
  type WheelIcon,
} from "./logic";
import { CAMPAIGN_LEVELS, targetTypeLabel } from "./levels";
import { LuckyWheelSession, type LuckyWheelLevelResult } from "./session";

const UI_FONT = "'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const GOLD = tokenColor("color-warning", "dark") ?? 0xe3b341;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x34d399;
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#f87171";
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const GOLD_TEXT = "#fde68a";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";

const WEDGE_DARK = 0x1c2434;
const WEDGE_LIGHT = 0x242e42;
const WEDGE_JACKPOT = 0x3d2f12;
const WHEEL_RIM = 0x0e1420;
const HUB_FILL = 0x111827;

const SEGMENT_GLYPHS: Readonly<Record<WheelIcon, string>> = {
  star: "\u2605",
  candy: "\u2756",
  gem: "\u25c6",
  ticket: "\u25a4",
  coin: "$",
  jackpot: "\u265b",
  mystery: "?",
};

const PRIZE_GLYPHS: Readonly<Record<CollectKey, string>> = {
  star: "\u2605",
  candy: "\u2756",
  gem: "\u25c6",
  ticket: "\u25a4",
  coin: "$",
  mystery: "?",
};

const RESULT_DELAY = 420;

export interface LuckyWheelSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  wide: boolean;
  radius: number;
  wheelX: number;
  wheelY: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  unit: number;
}

interface WedgeLabel {
  holder: Phaser.GameObjects.Container;
  glyph: Phaser.GameObjects.Text;
  short: Phaser.GameObjects.Text;
}

interface PrizeCell {
  rect: Phaser.GameObjects.Rectangle;
  glyph: Phaser.GameObjects.Text;
}

export class LuckyWheelScene extends Phaser.Scene {
  readonly session: LuckyWheelSession;

  private readonly shell: GameShell;
  private readonly hooks: LuckyWheelSceneHooks;
  private readonly padsVisible: boolean;

  private ready = false;
  private spinning = false;
  private metrics: Metrics | null = null;

  private wheel: Phaser.GameObjects.Container | null = null;
  private wheelGraphics: Phaser.GameObjects.Graphics | null = null;
  private wedgeLabels: WedgeLabel[] = [];
  private pointer: Phaser.GameObjects.Graphics | null = null;
  private hub: Phaser.GameObjects.Container | null = null;
  private hubCircle: Phaser.GameObjects.Arc | null = null;
  private hubLabel: Phaser.GameObjects.Text | null = null;
  private hubCost: Phaser.GameObjects.Text | null = null;

  private levelText: Phaser.GameObjects.Text | null = null;
  private nameText: Phaser.GameObjects.Text | null = null;
  private coinsText: Phaser.GameObjects.Text | null = null;
  private statsText: Phaser.GameObjects.Text | null = null;
  private goalText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private cells: PrizeCell[] = [];

  private spinTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: LuckyWheelSceneHooks) {
    super("lucky-wheel");
    this.shell = shell;
    this.hooks = hooks;
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.session = new LuckyWheelSession({
      onHud: () => this.updateHud(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.drawWheelBase();
    this.createHub();
    this.createPanel();
    this.bindInput();
    this.shell.setPadsVisible(this.padsVisible);
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.spinTween?.stop();
      this.spinTween = null;
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.ready = true;
    this.layout();
    this.session.begin();
  }

  update(): void {
    if (!this.ready) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const control of ["spin", "hint", "prev", "next"]) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "spin")) this.trySpin();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "prev")) this.prevLevel();
    if (this.shell.consumePress(0, "next")) this.nextLevel();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["spin", "hint", "prev", "next"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.next();
    this.resetView();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.prev();
    this.resetView();
  }

  startAt(index: number): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.startAt(index);
    this.resetView();
  }

  /** Used by the cheats dialog in index.ts. */
  applyCheat(key: CheatKey): CheatOutcome {
    if (this.shell.isDialogOpen("result")) return "blocked";
    const outcome = this.session.cheat(key);
    this.render();
    return outcome;
  }

  showHint(): void {
    if (!this.ready) return;
    this.hintText?.setText(this.session.hint());
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(3200, () => {
      this.hintTimer = null;
      this.hintText?.setText("");
    });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", this.handleKey, this);
    keyboard.addCapture("SPACE,ENTER");
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.repeat) return;
    const code = event.code;
    const key = event.key.toLowerCase();

    if (code === "KeyH" || key === "h") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC" || key === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if ((code === "KeyP" || key === "p") && this.shell.isDialogOpen()) {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      return;
    }
    if (code === "KeyR" || key === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyN" || key === "n") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (code === "KeyB" || key === "b") {
      event.preventDefault();
      this.prevLevel();
      return;
    }
    if (code === "KeyK" || key === "k") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (code === "Space" || code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.trySpin();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* -------------------------------- game flow ------------------------------ */

  private trySpin(): void {
    if (!this.ready || this.spinning || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const start = this.session.startSpin();
    if (!start) return;
    this.spinning = true;
    this.render();
    this.updateHud();
    this.animateWheel(start.rotation);
  }

  private animateWheel(targetDegrees: number): void {
    if (!this.wheel) {
      this.spinning = false;
      return;
    }
    this.spinTween?.stop();
    this.spinTween = this.tweens.add({
      targets: this.wheel,
      rotation: Phaser.Math.DegToRad(targetDegrees),
      duration: SPIN_MS,
      ease: "Cubic.easeOut",
      onComplete: () => {
        this.spinTween = null;
        this.finishSpin();
      },
    });
  }

  private finishSpin(): void {
    if (!this.ready) return;
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(180, () => this.finishSpin());
      return;
    }
    this.spinning = false;
    this.session.resolveSpin();
    this.render();
  }

  private cancelSpin(): void {
    this.spinTween?.stop();
    this.spinTween = null;
    this.spinning = false;
  }

  private resetView(): void {
    this.wheel?.setRotation(0);
    this.hintText?.setText("");
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.render();
  }

  private handleLevelEnd(result: LuckyWheelLevelResult): void {
    this.updateHud();
    this.time.delayedCall(RESULT_DELAY, () => this.showResult(result));
  }

  private showResult(result: LuckyWheelLevelResult): void {
    if (!this.ready) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(220, () => this.showResult(result));
      return;
    }
    const title = result.cleared
      ? result.endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
        : result.level >= CAMPAIGN_LEVELS
          ? "Campaign Complete!"
          : `Level ${result.level} Clear!`
      : `Level ${result.level} Failed`;
    const parts = [
      result.target,
      `balance ${result.coins}`,
      `${result.spinsUsed} spins used`,
      `best balance ${result.bestCoins} \u00b7 best level ${result.bestLevel}`,
    ];
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Level 1", onClick: () => this.startAt(1) },
        ];
    this.shell.showDialog("result", { title, body: parts.join(" \u00b7 "), actions });
  }

  /* -------------------------------- rendering ------------------------------ */

  private drawWheelBase(): void {
    this.wheel = this.add.container(0, 0);
    this.wheelGraphics = this.add.graphics();
    this.wheel.add(this.wheelGraphics);
    this.wedgeLabels = SEGMENTS.map((segment) => {
      const glyph = this.add.text(0, 0, SEGMENT_GLYPHS[segment.icon], { fontFamily: UI_FONT, color: "#dfe5f1" });
      glyph.setOrigin(0.5);
      const short = this.add.text(0, 0, segment.short, { fontFamily: UI_FONT, color: "#dfe5f1", fontStyle: "bold" });
      short.setOrigin(0.5);
      const holder = this.add.container(0, 0, [glyph, short]);
      holder.setRotation(Phaser.Math.DegToRad(0));
      this.wheel?.add(holder);
      return { holder, glyph, short };
    });
    this.pointer = this.add.graphics();
  }

  private createHub(): void {
    this.hubCircle = this.add.circle(0, 0, 10, HUB_FILL).setStrokeStyle(4, GOLD);
    this.hubLabel = this.add
      .text(0, 0, "SPIN", { fontFamily: UI_FONT, fontStyle: "bold", color: "#f8fafc" })
      .setOrigin(0.5);
    this.hubCost = this.add.text(0, 0, "-10", { fontFamily: UI_FONT, fontStyle: "bold", color: GOLD_TEXT }).setOrigin(0.5);
    this.hub = this.add.container(0, 0, [this.hubCircle, this.hubLabel, this.hubCost]);
    this.hubCircle.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.trySpin());
  }

  private createPanel(): void {
    this.levelText = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: MUTED });
    this.nameText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontStyle: "bold", color: TEXT });
    this.coinsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, fontStyle: "bold", color: GOLD_TEXT });
    this.statsText = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: MUTED });
    this.goalText = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: TEXT });
    this.bannerText = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: MUTED, align: "center" });
    this.hintText = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: GOLD_TEXT });

    this.cells = COLLECT_KEYS.map((key) => {
      const rect = this.add.rectangle(0, 0, 10, 10, PANEL).setStrokeStyle(1, EDGE);
      const glyph = this.add
        .text(0, 0, PRIZE_GLYPHS[key], { fontFamily: UI_FONT, fontStyle: "bold", color: MUTED })
        .setOrigin(0.5)
        .setAlpha(0.5);
      return { rect, glyph };
    });
  }

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 8;
    const usable = Math.max(220, height - padBand);
    const margin = Math.max(10, Math.min(22, width * 0.025));
    const wide = width >= 720;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));

    let radius: number;
    let wheelX: number;
    let wheelY: number;
    let panelX: number;
    let panelY: number;
    let panelW: number;
    let panelH: number;

    if (wide) {
      const wheelSize = Math.min(usable - margin * 2, width * 0.54, 560);
      radius = Math.max(70, wheelSize / 2 - 10);
      wheelX = margin + wheelSize / 2;
      wheelY = usable / 2;
      panelX = margin + wheelSize + margin;
      panelY = margin;
      panelW = width - panelX - margin;
      panelH = usable - margin * 2;
    } else {
      const wheelSize = Math.min(width - margin * 2, usable * 0.52, 420);
      radius = Math.max(60, wheelSize / 2 - 6);
      wheelX = width / 2;
      wheelY = margin + wheelSize / 2;
      panelX = margin;
      panelY = margin + wheelSize + 8;
      panelW = width - margin * 2;
      panelH = usable - panelY - 4;
    }
    this.metrics = { width, height, wide, radius, wheelX, wheelY, panelX, panelY, panelW, panelH, unit };

    this.drawWheel(radius);
    this.layoutHub(radius, unit);
    this.layoutPointer(radius);
    this.layoutPanel(unit);
    this.render();
  }

  private drawWheel(radius: number): void {
    const graphics = this.wheelGraphics;
    if (!graphics) return;
    graphics.clear();

    for (let index = 0; index < SEGMENTS.length; index += 1) {
      const segment = SEGMENTS[index];
      if (!segment) continue;
      const middle = index * SEGMENT_DEGREES - 90;
      const start = Phaser.Math.DegToRad(middle - SEGMENT_DEGREES / 2);
      const end = Phaser.Math.DegToRad(middle + SEGMENT_DEGREES / 2);
      const fill = segment.icon === "jackpot" ? WEDGE_JACKPOT : index % 2 ? WEDGE_DARK : WEDGE_LIGHT;
      graphics.fillStyle(fill, 1);
      graphics.slice(0, 0, radius, start, end, false);
      graphics.fillPath();
      graphics.lineStyle(2, WHEEL_RIM, 1);
      graphics.slice(0, 0, radius, start, end, false);
      graphics.strokePath();
    }

    graphics.lineStyle(3, GOLD, 0.9);
    graphics.strokeCircle(0, 0, radius + 4);
    graphics.fillStyle(WHEEL_RIM, 1);
    graphics.fillCircle(0, 0, radius * 0.47);
    graphics.lineStyle(2, 0x2a3550, 1);
    graphics.strokeCircle(0, 0, radius * 0.47);

    this.wheel?.setPosition(this.metrics?.wheelX ?? 0, this.metrics?.wheelY ?? 0);
    this.wedgeLabels.forEach((label, index) => {
      label.holder.setRotation(Phaser.Math.DegToRad(index * SEGMENT_DEGREES));
      label.glyph.setPosition(0, -radius * 0.72).setFontSize(Math.max(12, Math.round(radius * 0.19)));
      label.short.setPosition(0, -radius * 0.5).setFontSize(Math.max(8, Math.round(radius * 0.075)));
    });
  }

  private layoutHub(radius: number, unit: number): void {
    const metrics = this.metrics;
    if (!metrics || !this.hub || !this.hubCircle || !this.hubLabel || !this.hubCost) return;
    const hubRadius = Math.max(30, Math.min(radius * 0.34, 50 * unit));
    this.hub.setPosition(metrics.wheelX, metrics.wheelY);
    this.hubCircle.setRadius(hubRadius);
    this.hubLabel.setFontSize(Math.max(10, Math.round(hubRadius * 0.32)));
    this.hubLabel.setPosition(0, -hubRadius * 0.16);
    this.hubCost.setFontSize(Math.max(8, Math.round(hubRadius * 0.22)));
    this.hubCost.setPosition(0, hubRadius * 0.28);
  }

  private layoutPointer(radius: number): void {
    const metrics = this.metrics;
    const pointer = this.pointer;
    if (!metrics || !pointer) return;
    const top = metrics.wheelY - radius - 16;
    pointer.clear();
    pointer.fillStyle(GOLD, 1);
    pointer.lineStyle(2, WHEEL_RIM, 1);
    pointer.beginPath();
    pointer.moveTo(metrics.wheelX - 11, top);
    pointer.lineTo(metrics.wheelX + 11, top);
    pointer.lineTo(metrics.wheelX, top + 22);
    pointer.closePath();
    pointer.fillPath();
    pointer.strokePath();
  }

  private layoutPanel(unit: number): void {
    const metrics = this.metrics;
    if (!metrics) return;
    const { panelX: x, panelY: y, panelW: w, unit: u } = metrics;
    const pad = 10 * u;
    let cursor = y + 4 * u;
    const fs = (size: number): number => Math.max(9, Math.round(size * unit));

    this.levelText?.setPosition(x, cursor).setFontSize(fs(10));
    cursor += fs(10) + 4 * u;
    this.nameText?.setPosition(x, cursor).setFontSize(fs(15));
    cursor += fs(15) + 6 * u;
    this.coinsText?.setPosition(x, cursor).setFontSize(fs(30));
    cursor += fs(30) + 2 * u;
    this.statsText?.setPosition(x, cursor).setFontSize(fs(11));
    cursor += fs(11) + 4 * u;
    this.goalText?.setPosition(x, cursor).setFontSize(fs(11)).setWordWrapWidth(Math.max(120, w));
    cursor += fs(11) * (metrics.wide ? 2.4 : 1.4) + 6 * u;

    const gap = 6 * u;
    const cellSize = Math.min(40 * u, (w - gap * (this.cells.length - 1)) / this.cells.length, 44);
    this.cells.forEach((cell, index) => {
      cell.rect.setPosition(x + index * (cellSize + gap) + cellSize / 2, cursor + cellSize / 2);
      cell.rect.setSize(cellSize, cellSize);
      cell.glyph.setPosition(cell.rect.x, cell.rect.y).setFontSize(Math.max(10, Math.round(cellSize * 0.46)));
    });
    cursor += cellSize + 8 * u;

    this.bannerText
      ?.setPosition(x + w / 2, cursor)
      .setFontSize(fs(11))
      .setOrigin(0.5, 0)
      .setWordWrapWidth(Math.max(120, w - pad));
    cursor += fs(11) * 2.4 + 4 * u;
    this.hintText
      ?.setPosition(x, Math.min(cursor, y + metrics.panelH - fs(11) * 2))
      .setFontSize(fs(10))
      .setWordWrapWidth(Math.max(120, w));
  }

  private render(): void {
    if (!this.ready) return;
    const session = this.session;
    const player = session.player;
    const level = session.level;

    this.levelText?.setText(`LV ${session.levelChip} \u00b7 ${targetTypeLabel(level)}`);
    this.nameText?.setText(level.name);
    this.coinsText?.setText(String(player.coins));
    const forced = player.forced === null ? "" : ` \u00b7 Next ${SEGMENTS[player.forced]?.short ?? "?"}`;
    this.statsText?.setText(`Spins ${player.spins} \u00b7 Cost -${level.spinCost}${forced}`);
    this.goalText?.setText(`Goal: ${targetText(level.target)}`);

    this.cells.forEach((cell, index) => {
      const key = COLLECT_KEYS[index];
      const got = key !== undefined && player.collected.includes(key);
      cell.rect.setFillStyle(got ? 0x1d3a30 : PANEL, 1);
      cell.rect.setStrokeStyle(1, got ? ACCENT : EDGE);
      cell.glyph.setColor(got ? SUCCESS_TEXT : MUTED).setAlpha(got ? 1 : 0.5);
    });

    let banner: string;
    let bannerColor: string = MUTED;
    if (session.phase === "spinning") {
      banner = "Spinning\u2026";
    } else if (session.phase === "over") {
      banner = session.reason;
      bannerColor = session.won ? SUCCESS_TEXT : DANGER_TEXT;
    } else if (session.last) {
      const last = session.last;
      const sign = last.pay > 0 ? `+${last.pay}` : last.pay < 0 ? `\u2212${-last.pay}` : "\u00b10";
      banner = `${last.label} ${sign}${last.isNew ? " \u00b7 NEW prize!" : ""}`;
      bannerColor = last.pay > 0 ? SUCCESS_TEXT : last.pay < 0 ? DANGER_TEXT : MUTED;
    } else {
      banner = `Each spin costs ${level.spinCost} coins.`;
    }
    this.bannerText?.setText(banner).setColor(bannerColor);

    const enabled = session.canSpin;
    if (this.hubCircle) {
      this.hubCircle.setStrokeStyle(4, enabled ? GOLD : EDGE);
      this.hubCircle.setFillStyle(HUB_FILL, enabled ? 1 : 0.55);
      if (this.hubCircle.input) this.hubCircle.input.enabled = enabled;
    }
    this.hubLabel?.setAlpha(enabled ? 1 : 0.5);
    this.hubCost?.setAlpha(enabled ? 1 : 0.5).setText(`-${level.spinCost}`);
    this.hub?.setScale(enabled ? 1 : 0.97);
  }

  private updateHud(): void {
    if (!this.ready) return;
    const session = this.session;
    this.shell.setChip("level", session.levelChip);
    this.shell.setChip("coins", String(session.player.coins));
    this.shell.setChip("spins", String(session.player.spins));
    this.shell.setChip("prizes", `${session.player.collected.length}/6`);
    this.shell.setChip("target", targetShort(session.level.target));
    this.shell.setChip("best", session.bestCoins > 0 ? String(session.bestCoins) : "\u2014");
  }
}
