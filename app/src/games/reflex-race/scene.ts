/*
 * Phaser view for Reflex Race. Round generation, bot timing and match state
 * live in logic.ts/session.ts; this file draws the card, the object grid and
 * the round timer, and turns pointer, keyboard and touch-pad input into taps.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  clamp,
  colorOf,
  objectLabel,
  type CardSpec,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type CheatKey, type MatchResult, type SfxName, ReflexRaceSession, levelLabel } from "./session";

const FONT = "system-ui, sans-serif";

const DESIGN_W = 640;
const DESIGN_H = 700;
const CARD_X = 40;
const CARD_Y = 24;
const CARD_W = 560;
const CARD_H = 104;
const GRID_X = 40;
const GRID_Y = 156;
const GRID_W = 560;
const GRID_H = 424;
const TIMER_X = 40;
const TIMER_Y = 616;
const TIMER_W = 560;
const TIMER_H = 14;
const STATUS_Y = 654;

const BACKGROUND = 0x0f1218;
const PANEL = 0x171b23;
const PANEL_LINE = 0x2b3340;
const OBJECT_FILL = 0x1d232d;
const STROKE = 0x0b0d10;
const GOOD = 0x22c55e;
const BAD = 0xef4444;
const WARN = 0xf59e0b;
const ACCENT = 0x60a5fa;
const TEXT = "#f4f6fa";
const MUTED = "#9aa4b2";
const GOOD_CSS = "#22c55e";
const BAD_CSS = "#ef4444";
const WARN_CSS = "#f59e0b";

const SHAPE_PATHS = [
  '<circle cx="50" cy="50" r="34"/>',
  '<rect x="17" y="17" width="66" height="66" rx="10"/>',
  '<path d="M50 13 87 84H13Z"/>',
  '<path d="M50 10 90 50 50 90 10 50Z"/>',
  '<path d="M50 8 61.8 38.4 94 40.2 69 60.6 77.4 92 50 73.8 22.6 92 31 60.6 6 40.2 38.2 38.4Z"/>',
] as const;

/** Inline SVG for the help tutorial; colors and paths are constants. */
export function shapeSvg(shape: number, colorHex: string): string {
  const index = clamp(Math.trunc(shape), 0, SHAPE_PATHS.length - 1);
  return (
    '<svg viewBox="0 0 100 100" width="100%" height="100%" aria-hidden="true" focusable="false">' +
    `<g fill="${colorHex}" stroke="#27272a" stroke-width="4" stroke-linejoin="round">${SHAPE_PATHS[index] ?? ""}</g>` +
    "</svg>"
  );
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

export interface ReflexRaceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ObjectNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
}

interface GridMetrics {
  left: number;
  top: number;
  cellW: number;
  cellH: number;
  gap: number;
}

export class ReflexRaceScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ReflexRaceSceneHooks;
  private readonly session: ReflexRaceSession;

  private world: Phaser.GameObjects.Container | null = null;
  private cardLayer: Phaser.GameObjects.Container | null = null;
  private gridLayer: Phaser.GameObjects.Container | null = null;
  private selectionLayer: Phaser.GameObjects.Graphics | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private statusLabel: Phaser.GameObjects.Text | null = null;

  private readonly objectNodes: ObjectNode[] = [];
  private metrics: GridMetrics = { left: 0, top: 0, cellW: 0, cellH: 0, gap: 12 };
  private selected = 0;
  private renderedToken = "";
  private padVisible = false;
  private hudAccumulator = 0;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private resultPending: MatchResult | null = null;
  private audio: AudioContext | null = null;
  private lastStatus = "";

  constructor(shell: GameShell, hooks: ReflexRaceSceneHooks) {
    super("reflex-race");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ReflexRaceSession({
      onHud: () => this.updateHud(),
      onMatchEnd: (result) => this.handleMatchEnd(result),
      onSfx: (name) => this.playSfx(name),
      onFeedback: (seat, index, correct) => this.showFeedback(seat, index, correct),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.cardLayer = this.add.container(0, 0);
    this.gridLayer = this.add.container(0, 0);
    this.selectionLayer = this.add.graphics();
    this.timerBg = this.add.rectangle(TIMER_X, TIMER_Y, TIMER_W, TIMER_H, 0x2a323d).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(TIMER_X, TIMER_Y, TIMER_W, TIMER_H, GOOD).setOrigin(0, 0.5);
    this.statusLabel = this.add
      .text(DESIGN_W / 2, STATUS_Y, "", {
        fontFamily: FONT,
        fontSize: "16px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0.5);
    this.world = this.add.container(0, 0, [
      this.cardLayer,
      this.gridLayer,
      this.selectionLayer,
      this.timerBg,
      this.timerFill,
      this.statusLabel,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.syncRound();
    this.updateHud();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) this.session.advance(delta);
    this.syncRound();
    this.drawTimer();
    this.drawSelection();
    this.updateStatus();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= 100) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) {
      if (this.scene.isActive()) this.scene.pause();
    } else if (this.scene.isPaused()) {
      this.scene.resume();
    }
  }

  restartMatch(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.resetView();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  get soundEnabled(): boolean {
    return this.session.soundOn;
  }

  get vibrationEnabled(): boolean {
    return this.session.vibrationOn;
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.drawSelection();
    this.updateHud();
    return on;
  }

  toggleSound(): boolean {
    const on = this.session.toggleSound();
    if (on) this.playSfx("tick");
    return on;
  }

  toggleVibration(): boolean {
    const on = this.session.toggleVibration();
    if (on) this.buzz(30);
    return on;
  }

  markHelpSeen(): void {
    this.session.markHelpSeen();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    const audio = this.audio;
    this.audio = null;
    if (audio) void audio.close().catch(() => undefined);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(180, height * 0.3) : 0;
    const usableHeight = Math.max(160, height - padReserve);
    const scale = clamp(
      Math.min((width - 16) / DESIGN_W, (usableHeight - 16) / DESIGN_H),
      0.1,
      2.4,
    );
    const offsetX = (width - DESIGN_W * scale) / 2;
    const offsetY = (usableHeight - DESIGN_H * scale) / 2;
    this.world?.setPosition(offsetX, offsetY).setScale(scale);
  }

  private resetView(): void {
    this.renderedToken = "";
    this.syncRound();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (/^[1-9]$/.test(event.key)) {
      if (this.frozen()) return;
      event.preventDefault();
      this.tapIndex(Number(event.key) - 1);
      return;
    }
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartMatch();
        break;
      default:
        break;
    }
  };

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
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  private pollPad(): void {
    if (this.frozen()) {
      for (const control of ["left", "right", "up", "down", "tap"]) {
        this.shell.consumePress(0, control);
      }
      return;
    }
    if (this.shell.consumePress(0, "left")) this.moveSelection(-1);
    if (this.shell.consumePress(0, "right")) this.moveSelection(1);
    if (this.shell.consumePress(0, "up")) this.moveSelection(-3);
    if (this.shell.consumePress(0, "down")) this.moveSelection(3);
    if (this.shell.consumePress(0, "tap")) this.tapIndex(this.selected);
  }

  private moveSelection(delta: number): void {
    const size = this.session.objects.length;
    if (size === 0) return;
    const col = this.selected % 3;
    let next = this.selected;
    if (delta === -1 && col > 0) next = this.selected - 1;
    else if (delta === 1 && col < 2 && this.selected + 1 < size) next = this.selected + 1;
    else if (delta === -3 && this.selected >= 3) next = this.selected - 3;
    else if (delta === 3 && this.selected + 3 < size) next = this.selected + 3;
    this.selected = clamp(next, 0, size - 1);
    this.drawSelection();
  }

  private tapIndex(index: number): void {
    if (index < 0 || index >= this.session.objects.length) return;
    this.selected = index;
    this.session.tap(index);
    this.drawSelection();
  }

  /* -------------------------------- rendering ------------------------------- */

  private syncRound(): void {
    const token = `${this.session.levelIndex}:${this.session.roundNo}`;
    if (token === this.renderedToken) return;
    this.renderedToken = token;
    this.selected = 0;
    this.renderCard();
    this.buildObjects();
    this.drawSelection();
    this.drawTimer();
    this.updateStatus();
  }

  private renderCard(): void {
    const layer = this.cardLayer;
    if (!layer) return;
    layer.removeAll(true);

    const panel = this.add.graphics();
    panel.fillStyle(PANEL, 1);
    panel.fillRoundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 18);
    panel.lineStyle(1, PANEL_LINE, 1);
    panel.strokeRoundedRect(CARD_X, CARD_Y, CARD_W, CARD_H, 18);
    layer.add(panel);

    const card: CardSpec | null = this.session.card;
    if (!card) return;

    const shape = this.add.graphics();
    this.drawShape(shape, card.shape, CARD_X + 64, CARD_Y + CARD_H / 2, 62, hexColor(colorOf(card.color).hex), STROKE);
    const kicker = this.add.text(
      CARD_X + 112,
      CARD_Y + 22,
      this.session.isMatch ? "MATCH BOTH" : "AVOID BOTH",
      { fontFamily: FONT, fontSize: "13px", fontStyle: "bold", color: MUTED },
    );
    const label = this.add.text(CARD_X + 112, CARD_Y + 44, objectLabel(card), {
      fontFamily: FONT,
      fontSize: "24px",
      fontStyle: "bold",
      color: TEXT,
    });

    const tagColor = this.session.isMatch ? GOOD : WARN;
    const tagBg = this.add.graphics();
    tagBg.fillStyle(tagColor, 0.16);
    tagBg.fillRoundedRect(CARD_X + CARD_W - 140, CARD_Y + 22, 116, 30, 15);
    tagBg.lineStyle(1, tagColor, 0.5);
    tagBg.strokeRoundedRect(CARD_X + CARD_W - 140, CARD_Y + 22, 116, 30, 15);
    const tag = this.add
      .text(CARD_X + CARD_W - 82, CARD_Y + 37, this.session.isMatch ? "MATCH" : "NO MATCH", {
        fontFamily: FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color: this.session.isMatch ? GOOD_CSS : WARN_CSS,
      })
      .setOrigin(0.5);

    layer.add([shape, kicker, label, tagBg, tag]);
  }

  private buildObjects(): void {
    const layer = this.gridLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.objectNodes.length = 0;

    const size = this.session.objects.length;
    if (size === 0) return;
    const rows = Math.ceil(size / 3);
    const gap = 12;
    const cellW = (GRID_W - gap * 2) / 3;
    const cellH = Math.min(168, (GRID_H - gap * (rows - 1)) / rows);
    const totalH = rows * cellH + (rows - 1) * gap;
    this.metrics = { left: GRID_X, top: GRID_Y + (GRID_H - totalH) / 2, cellW, cellH, gap };

    for (let index = 0; index < size; index += 1) {
      const center = this.cellCenter(index);
      const entry = this.session.objects[index];
      const bg = this.add
        .rectangle(0, 0, cellW - 8, cellH - 8, OBJECT_FILL)
        .setStrokeStyle(1, PANEL_LINE, 1);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.tapIndex(index));

      const shape = this.add.graphics();
      if (entry) {
        const radius = Math.min(cellW, cellH) * 0.26;
        this.drawShape(shape, entry.shape, 0, -8, radius * 2, hexColor(colorOf(entry.color).hex), STROKE);
      }
      const key = this.add
        .text(cellW / 2 - 18, cellH / 2 - 18, String(index + 1), {
          fontFamily: FONT,
          fontSize: "13px",
          fontStyle: "bold",
          color: MUTED,
        })
        .setOrigin(0.5);
      const container = this.add.container(center.x, center.y, [bg, shape, key]);
      layer.add(container);
      this.objectNodes.push({ index, container, bg });
    }
  }

  private cellCenter(index: number): { x: number; y: number } {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const { left, top, cellW, cellH, gap } = this.metrics;
    return {
      x: left + col * (cellW + gap) + cellW / 2,
      y: top + row * (cellH + gap) + cellH / 2,
    };
  }

  private cellRect(index: number): { x: number; y: number; w: number; h: number } {
    const center = this.cellCenter(index);
    const w = this.metrics.cellW - 8;
    const h = this.metrics.cellH - 8;
    return { x: center.x - w / 2, y: center.y - h / 2, w, h };
  }

  private drawSelection(): void {
    const graphics = this.selectionLayer;
    if (!graphics) return;
    graphics.clear();
    if (this.objectNodes.length === 0) return;
    const rect = this.cellRect(this.selected);
    graphics.lineStyle(3, ACCENT, 0.95);
    graphics.strokeRoundedRect(rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6, 14);
    if (this.session.cheatEnabled("reveal") && this.session.answerIndex >= 0) {
      const answer = this.cellRect(this.session.answerIndex);
      graphics.lineStyle(3, WARN, 0.95);
      graphics.strokeRoundedRect(answer.x - 6, answer.y - 6, answer.w + 12, answer.h + 12, 16);
    }
  }

  private drawTimer(): void {
    const fill = this.timerFill;
    if (!fill) return;
    const ratio = this.session.timerRatio;
    fill.setSize(Math.max(0, TIMER_W * ratio), TIMER_H);
    fill.setFillStyle(ratio < 0.28 ? BAD : ratio < 0.55 ? WARN : GOOD);
  }

  private updateStatus(): void {
    const text = this.session.statusText();
    if (text === this.lastStatus) return;
    this.lastStatus = text;
    this.statusLabel?.setText(text);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("you", String(session.scores[0]));
    this.shell.setChip("bot", String(session.scores[1]));
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("round", session.card ? (session.isMatch ? "MATCH" : "NO MATCH") : "-");
    this.shell.setChip("best", levelLabel(session.unlocked));
    this.shell.setChip("status", session.statusText());
  }

  private drawShape(
    graphics: Phaser.GameObjects.Graphics,
    shape: number,
    x: number,
    y: number,
    size: number,
    fill: number,
    stroke: number,
  ): void {
    const half = size / 2;
    const line = Math.max(2, size * 0.06);
    graphics.fillStyle(fill, 1);
    graphics.lineStyle(line, stroke, 1);
    switch (((shape % 5) + 5) % 5) {
      case 0:
        graphics.fillCircle(x, y, half);
        graphics.strokeCircle(x, y, half);
        break;
      case 1:
        graphics.fillRoundedRect(x - half, y - half, size, size, size * 0.14);
        graphics.strokeRoundedRect(x - half, y - half, size, size, size * 0.14);
        break;
      case 2:
        graphics.fillTriangle(x, y - half, x + half, y + half, x - half, y + half);
        graphics.strokeTriangle(x, y - half, x + half, y + half, x - half, y + half);
        break;
      case 3: {
        const points = [
          new Phaser.Math.Vector2(x, y - half),
          new Phaser.Math.Vector2(x + half, y),
          new Phaser.Math.Vector2(x, y + half),
          new Phaser.Math.Vector2(x - half, y),
        ];
        graphics.fillPoints(points, true);
        graphics.strokePoints(points, true);
        break;
      }
      default: {
        const points: Phaser.Math.Vector2[] = [];
        const inner = half * 0.45;
        for (let index = 0; index < 10; index += 1) {
          const angle = -Math.PI / 2 + (index * Math.PI) / 5;
          const radius = index % 2 === 0 ? half : inner;
          points.push(new Phaser.Math.Vector2(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius));
        }
        graphics.fillPoints(points, true);
        graphics.strokePoints(points, true);
        break;
      }
    }
  }

  private showFeedback(seat: 0 | 1, index: number, correct: boolean): void {
    const node = this.objectNodes[index];
    if (!node) return;
    node.bg.setStrokeStyle(3, correct ? GOOD : BAD, 1);
    this.time.delayedCall(420, () => {
      if (node.bg.active) node.bg.setStrokeStyle(1, PANEL_LINE, 1);
    });
    if (!correct) this.shake(node);
    const text = correct ? (seat === 0 ? "+1" : "BOT +1") : `-${this.session.level.mods.penalty}`;
    const color = correct ? (seat === 0 ? GOOD_CSS : WARN_CSS) : BAD_CSS;
    this.floatText(index, text, color);
  }

  private floatText(index: number, text: string, color: string): void {
    const center = this.cellCenter(index);
    const label = this.add
      .text(center.x, center.y - 12, text, {
        fontFamily: FONT,
        fontSize: "22px",
        fontStyle: "bold",
        color,
      })
      .setOrigin(0.5);
    this.gridLayer?.add(label);
    this.tweens.add({
      targets: label,
      y: center.y - 58,
      alpha: 0,
      duration: 720,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  private shake(node: ObjectNode): void {
    const baseX = node.container.x;
    this.tweens.add({
      targets: node.container,
      x: baseX + 7,
      duration: 45,
      yoyo: true,
      repeat: 3,
      onComplete: () => node.container.setX(baseX),
    });
  }

  /* --------------------------------- audio ---------------------------------- */

  private playSfx(name: SfxName): void {
    if (!this.session.soundOn) return;
    switch (name) {
      case "good":
        this.tone(660, 0.08, "triangle", 0.04);
        this.tone(990, 0.1, "triangle", 0.035, 0.07);
        this.buzz(25);
        break;
      case "bad":
        this.tone(150, 0.16, "sawtooth", 0.045);
        this.buzz([40, 40, 40]);
        break;
      case "bot":
        this.tone(300, 0.12, "sine", 0.03);
        break;
      case "win":
        [523, 659, 784, 1047].forEach((freq, index) =>
          this.tone(freq, 0.14, "triangle", 0.04, index * 0.1),
        );
        this.buzz([30, 50, 30]);
        break;
      case "lose":
        [392, 330, 262].forEach((freq, index) => this.tone(freq, 0.16, "sine", 0.035, index * 0.12));
        break;
      case "tick":
        this.tone(880, 0.05, "square", 0.02);
        break;
    }
  }

  private tone(
    frequency: number,
    duration: number,
    type: OscillatorType,
    gain: number,
    delay = 0,
  ): void {
    try {
      const context = (this.audio ??= createAudioContext());
      if (!context) return;
      if (context.state === "suspended") void context.resume();
      const start = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, start);
      volume.gain.setValueAtTime(gain, start);
      volume.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + duration + 0.02);
    } catch {
      /* audio unavailable */
    }
  }

  private buzz(pattern: number | number[]): void {
    if (!this.session.vibrationOn) return;
    try {
      if (typeof navigator.vibrate === "function") navigator.vibrate(pattern);
    } catch {
      /* haptics unavailable */
    }
  }

  /* --------------------------------- results -------------------------------- */

  private handleMatchEnd(result: MatchResult): void {
    this.updateHud();
    this.resultPending = result;
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(600, () => {
      this.resultTimer = null;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: MatchResult): void {
    const title = result.won ? "You win!" : result.draw ? "Draw" : "Bot wins";
    const lines: string[] = [
      `You ${result.scores[0]} : ${result.scores[1]} Bot - Level ${levelLabel(result.level)} (${result.name}).`,
    ];
    if (result.won) {
      lines.push(
        result.campaignComplete
          ? "Campaign 100 cleared - endless 101+ unlocked!"
          : `Level ${result.level + 1} unlocked.`,
      );
    } else if (result.draw) {
      lines.push("No winner. Retry to keep going.");
    } else {
      lines.push("The bot took it. Retry the level - progress is safe.");
    }
    if (result.cheated) lines.push("Cheat match: progress was not saved.");
    if (result.best) lines.push("New best level!");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartMatch() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartMatch() });
    }
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultPending = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  openLevels(): void {
    const session = this.session;
    const body = h(
      "div",
      {},
      h("p", { text: `Level ${session.levelIndex} - ${session.level.name}` }),
      h("p", {
        text: `First to ${session.level.targetPoints} points - bot reacts in ~${Math.round(session.level.bot.reactionMs)}ms.`,
      }),
      h("p", {
        text: `${session.level.boardSize} objects - ${session.level.timeLimitSec}s per round - ${session.level.attrSet.shapes} shapes x ${session.level.attrSet.colors} colors.`,
      }),
      h("p", { text: `Highest unlocked level: ${session.unlocked} (${CAMPAIGN_LEVELS} handcrafted, then endless).` }),
    );
    const actions: DialogAction[] = [
      {
        label: "Previous",
        close: false,
        onClick: () => {
          if (session.goTo(session.levelIndex - 1)) this.resetView();
          this.openLevels();
        },
      },
      {
        label: "Next",
        close: false,
        onClick: () => {
          if (session.goTo(session.levelIndex + 1)) this.resetView();
          this.openLevels();
        },
      },
      { label: "Start level", variant: "primary", onClick: () => this.restartMatch() },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions });
  }
}
