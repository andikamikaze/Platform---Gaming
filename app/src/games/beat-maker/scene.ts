import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  MAX_CHAIN,
  ROWS,
  STEPS,
  TRACKS,
  type BeatCell,
  cellKey,
  cellSet,
  clamp,
  stepMs,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BeatMakerSession, type CheckOutcome } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD_BG = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARN = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");
const CELL_BASE = 0x1b2440;
const BEAT_BASE = 0x2b3654;

const WHITE = 0xffffff;

export interface BeatMakerSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Routes pad, tempo and playback input to the room while the jam is online. */
export interface BeatMakerOnlineControls {
  toggle(r: number, s: number): void;
  nudgeBpm(delta: number): void;
  setPlaying(playing: boolean): void;
}

interface CellNode {
  rect: Phaser.GameObjects.Rectangle;
  r: number;
  s: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  gridLeft: number;
  gridTop: number;
  cellW: number;
  cellH: number;
  labelW: number;
  headerH: number;
  beatH: number;
}

function trackColor(row: number): number {
  const hue = TRACKS[row]?.hue ?? "#888888";
  return Number.parseInt(hue.replace("#", ""), 16);
}

function hexColor(value: number): string {
  return `#${value.toString(16).padStart(6, "0")}`;
}

/**
 * Phaser view for beat-maker: the 8x16 drum grid, the looping playhead and the
 * input wiring. Rules, scoring and levels live in logic.ts/levels.ts/session.ts.
 */
export class BeatMakerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: BeatMakerSceneCallbacks;
  private readonly session: BeatMakerSession;

  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private readonly stepLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowDots: Phaser.GameObjects.Arc[] = [];
  private readonly cellNodes: CellNode[] = [];
  private readonly beatBars: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    gridLeft: 0,
    gridTop: 0,
    cellW: 24,
    cellH: 24,
    labelW: 72,
    headerH: 18,
    beatH: 14,
  };

  private cursor: BeatCell = { r: 0, s: 0 };
  private showCursor = false;
  private hintPad: BeatCell | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private playing = false;
  private playStep = -1;
  private playAccum = 0;
  private slowPreview = false;
  private onlineControls: BeatMakerOnlineControls | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;

  constructor(shell: GameShell, callbacks: BeatMakerSceneCallbacks = {}) {
    super("beat-maker");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new BeatMakerSession({
      onHud: () => this.updateHud(),
      onResult: (outcome) => this.handleResult(outcome),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics();
    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      this.resultTimer?.remove(false);
      this.resultTimer = null;
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.advancePlayback(delta);
  }

  setPaused(paused: boolean): void {
    this.stopPlayback();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.restart();
    this.afterLevelChange();
  }

  /** Always replays the current level, even after a clear. */
  replayLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.startLevel(this.session.levelIndex);
    this.afterLevelChange();
  }

  nextLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.nextLevel();
    this.afterLevelChange();
  }

  prevLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.prevLevel();
    this.afterLevelChange();
  }

  toggleMode(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.setMode(!this.session.campaignMode);
    this.afterLevelChange();
  }

  hint(): void {
    if (this.isFrozen()) return;
    if (!this.session.campaignMode) {
      this.showMessage("No target in free play", WARN);
      return;
    }
    const cell = this.session.hint();
    if (!cell) {
      this.showMessage("Pattern complete", ACCENT);
      return;
    }
    this.hintPad = cell;
    this.refreshCells();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2200, () => {
      this.hintTimer = null;
      this.hintPad = null;
      this.refreshCells();
    });
  }

  cheatFillNext(): void {
    if (this.onlineControls) return;
    const cell = this.session.fillNext();
    if (cell) this.flash(cell.r, cell.s);
    this.refreshCells();
    this.updateHud();
  }

  cheatFillAll(): void {
    if (this.onlineControls) return;
    this.session.fillAll();
    this.refreshCells();
    this.updateHud();
  }

  cheatTempo(delta: number): void {
    if (this.onlineControls) {
      this.onlineControls.nudgeBpm(delta);
      return;
    }
    this.session.setBpm(delta);
    this.updateHud();
  }

  cheatToggleSlow(): boolean {
    this.slowPreview = !this.slowPreview;
    return this.slowPreview;
  }

  isSlow(): boolean {
    return this.slowPreview;
  }

  /** The campaign session shared with the online controller. */
  get beatSession(): BeatMakerSession {
    return this.session;
  }

  setOnlineControls(controls: BeatMakerOnlineControls | null): void {
    this.onlineControls = controls;
  }

  /** Redraws grid, HUD and playhead after an online snapshot arrives. */
  refreshOnline(): void {
    this.refreshCells();
    this.updateHud();
    this.updatePlayhead();
  }

  /** Applies the shared playing flag without sending another action. */
  setOnlinePlaying(playing: boolean): void {
    if (playing) this.startPlayback();
    else this.stopPlayback();
  }

  private afterLevelChange(): void {
    this.hintPad = null;
    this.playStep = -1;
    this.updateHud();
    this.refreshCells();
    this.updatePlayhead();
  }

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        return;
      }
      this.restartLevel();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.togglePlayback();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.prevLevel();
      return;
    }
    if (event.code === "KeyF") {
      event.preventDefault();
      this.toggleMode();
      return;
    }
    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (this.isFrozen()) return;

    const moves: Record<string, readonly [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[event.code];
    if (move) {
      this.moveCursor(move[0], move[1]);
      event.preventDefault();
      return;
    }
    if (event.key >= "1" && event.key <= "8") {
      this.cursor = { r: Number(event.key) - 1, s: this.cursor.s };
      this.showCursor = true;
      this.refreshCells();
      event.preventDefault();
      return;
    }
    if (event.code === "Minus") {
      this.cheatTempo(-10);
      event.preventDefault();
      return;
    }
    if (event.code === "Equal") {
      this.cheatTempo(10);
      event.preventDefault();
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.tagName === "BUTTON") return;
      this.tapCell(this.cursor.r, this.cursor.s);
      event.preventDefault();
    }
  }

  private toggleHelp(): void {
    this.stopPlayback();
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    this.stopPlayback();
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }

  private pollPad(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      tap: this.shell.consumePress(0, "tap"),
      play: this.shell.consumePress(0, "play"),
      check: this.shell.consumePress(0, "check"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.tap) this.tapCell(this.cursor.r, this.cursor.s);
    if (pressed.play) this.togglePlayback();
    if (pressed.check) this.checkCampaign();
    if (pressed.hint) this.hint();
  }

  private moveCursor(dr: number, ds: number): void {
    this.showCursor = true;
    this.cursor = {
      r: clamp(this.cursor.r + dr, 0, ROWS - 1),
      s: clamp(this.cursor.s + ds, 0, STEPS - 1),
    };
    this.refreshCells();
  }

  private tapCell(r: number, s: number): void {
    if (this.isFrozen()) return;
    this.showCursor = true;
    this.cursor = { r, s };
    if (this.hintPad?.r === r && this.hintPad.s === s) this.hintPad = null;
    if (this.onlineControls) {
      this.onlineControls.toggle(r, s);
      this.refreshCells();
      return;
    }
    const on = this.session.toggle(r, s);
    this.refreshCells();
    this.updateHud();
    if (on) this.flash(r, s);
  }

  private checkCampaign(): void {
    if (this.onlineControls) return;
    if (!this.session.campaignMode) {
      this.showMessage("Free play has no target", WARN);
      return;
    }
    this.session.check();
  }

  private togglePlayback(): void {
    if (this.onlineControls) {
      this.onlineControls.setPlaying(!this.playing);
      return;
    }
    if (this.playing) this.stopPlayback();
    else this.startPlayback();
  }

  private startPlayback(): void {
    if (this.playing || this.isFrozen()) return;
    this.playing = true;
    this.playStep = 0;
    this.playAccum = 0;
    this.stepForward();
  }

  private stopPlayback(): void {
    if (!this.playing && this.playStep < 0) return;
    this.playing = false;
    this.playStep = -1;
    this.playAccum = 0;
    this.updatePlayhead();
  }

  private advancePlayback(delta: number): void {
    if (!this.playing) return;
    const bpm = this.slowPreview ? this.session.bpm / 2 : this.session.bpm;
    const interval = stepMs(bpm);
    this.playAccum += delta;
    let guard = 0;
    while (this.playAccum >= interval && guard < 8) {
      this.playAccum -= interval;
      this.stepForward();
      guard += 1;
    }
  }

  private stepForward(): void {
    const step = this.playStep;
    for (const cell of this.session.seq) {
      if (cell.s === step) this.flash(cell.r, step);
    }
    this.playStep = (step + 1) % STEPS;
    this.updatePlayhead();
  }

  private updatePlayhead(): void {
    this.beatBars.forEach((bar, s) => {
      const on = this.playing && s === this.playStep;
      bar.setFillStyle(on ? ACCENT : BEAT_BASE, on ? 1 : 0.8);
    });
    this.refreshCells();
  }

  private flash(r: number, s: number): void {
    const node = this.cellNodes[cellKey(r, s)];
    if (!node) return;
    this.tweens.killTweensOf(node.rect);
    node.rect.setScale(1);
    // The legacy timing window doubles as the visual hit length.
    const duration = clamp(this.session.level.windowMs * 0.5, 40, 100);
    this.tweens.add({
      targets: node.rect,
      scaleX: 1.16,
      scaleY: 1.16,
      duration,
      yoyo: true,
    });
  }

  private showMessage(text: string, color: number): void {
    this.messageText?.destroy();
    const label = this.add
      .text(this.metrics.left + this.metrics.width / 2, this.metrics.top + this.metrics.height / 2, text, {
        fontFamily: "monospace",
        fontSize: "16px",
        fontStyle: "bold",
        color: hexColor(color),
      })
      .setOrigin(0.5)
      .setDepth(20);
    label.setStroke("#000000", 4);
    this.messageText = label;
    this.tweens.add({
      targets: label,
      y: label.y - 28,
      alpha: 0,
      duration: 1200,
      ease: "Cubic.easeOut",
      onComplete: () => {
        label.destroy();
        if (this.messageText === label) this.messageText = null;
      },
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleResult(outcome: CheckOutcome): void {
    this.updateHud();
    if (!outcome.passed) {
      this.showMessage(`${outcome.score}% - need ${outcome.target}%`, DANGER);
      return;
    }
    this.stopPlayback();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.replayLevel() }];
      actions.push({
        label: outcome.level >= CAMPAIGN_LEVELS ? "Level 101+" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      const suffix = outcome.newBest ? " New best!" : "";
      const more = outcome.campaignComplete ? " Campaign complete - endless levels are open." : "";
      this.shell.showDialog("result", {
        title: `Level ${outcome.level} Clear`,
        body: `Score ${outcome.score}% (target ${outcome.target}%).${suffix}${more}`,
        actions,
      });
    });
  }

  private buildBoard(): void {
    for (let s = 0; s < STEPS; s += 1) {
      const label = this.add
        .text(0, 0, String(s + 1), { fontFamily: "monospace", fontSize: "10px", color: MUTED })
        .setOrigin(0.5);
      this.stepLabels.push(label);
    }

    for (let r = 0; r < ROWS; r += 1) {
      const track = TRACKS[r];
      const label = this.add
        .text(0, 0, track?.name ?? `Track ${r + 1}`, {
          fontFamily: "monospace",
          fontSize: "10px",
          fontStyle: "bold",
          color: MUTED,
        })
        .setOrigin(0, 0.5);
      const dot = this.add.circle(0, 0, 3.5, trackColor(r));
      this.rowLabels.push(label);
      this.rowDots.push(dot);

      for (let s = 0; s < STEPS; s += 1) {
        const rect = this.add
          .rectangle(0, 0, 10, 10, CELL_BASE)
          .setStrokeStyle(1, WHITE, 0.1)
          .setInteractive({ useHandCursor: true });
        rect.on("pointerdown", () => this.tapCell(r, s));
        this.cellNodes.push({ rect, r, s });
      }
    }

    for (let s = 0; s < STEPS; s += 1) {
      this.beatBars.push(this.add.rectangle(0, 0, 10, 4, BEAT_BASE));
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = clamp(Math.min(width, height) * 0.03, 8, 22);
    const boardW = Math.max(160, width - margin * 2);
    const boardH = Math.max(140, height - margin * 2);
    const left = (width - boardW) / 2;
    const top = (height - boardH) / 2;
    const labelW = clamp(boardW * 0.1, 42, 88);
    const headerH = clamp(boardH * 0.05, 14, 26);
    const beatH = clamp(boardH * 0.04, 10, 20);
    const gridW = Math.max(80, boardW - labelW - 14);
    const gridH = Math.max(80, boardH - headerH - beatH - 20);
    const cellW = gridW / STEPS;
    const cellH = gridH / ROWS;
    const gridLeft = left + labelW;
    const gridTop = top + headerH;
    this.metrics = {
      left,
      top,
      width: boardW,
      height: boardH,
      gridLeft,
      gridTop,
      cellW,
      cellH,
      labelW,
      headerH,
      beatH,
    };

    const bg = this.boardBg;
    if (bg) {
      bg.clear();
      bg.fillStyle(BOARD_BG, 1);
      bg.fillRoundedRect(left, top, boardW, boardH, 14);
      bg.lineStyle(1, BORDER, 1);
      bg.strokeRoundedRect(left, top, boardW, boardH, 14);
    }

    const stepFont = clamp(Math.floor(cellW * 0.38), 7, 11);
    this.stepLabels.forEach((label, s) => {
      label.setPosition(gridLeft + (s + 0.5) * cellW, top + headerH * 0.5).setFontSize(stepFont);
      label.setColor(s % 4 === 0 ? TEXT : MUTED);
    });

    const rowFont = clamp(Math.floor(cellH * 0.3), 7, 11);
    this.rowLabels.forEach((label, r) => {
      const y = gridTop + (r + 0.5) * cellH;
      label.setPosition(left + 8, y).setFontSize(rowFont);
      this.rowDots[r]?.setPosition(left + labelW - 12, y);
    });

    const gap = clamp(Math.min(cellW, cellH) * 0.14, 1.5, 5);
    const innerW = Math.max(4, cellW - gap);
    const innerH = Math.max(4, cellH - gap);
    for (const node of this.cellNodes) {
      node.rect.setPosition(gridLeft + (node.s + 0.5) * cellW, gridTop + (node.r + 0.5) * cellH);
      node.rect.setSize(innerW, innerH);
    }

    const beatY = gridTop + ROWS * cellH + 8 + beatH * 0.5;
    this.beatBars.forEach((bar, s) => {
      bar.setPosition(gridLeft + (s + 0.5) * cellW, beatY);
      bar.setSize(Math.max(3, cellW * 0.68), Math.max(3, beatH * 0.5));
    });

    this.refreshCells();
  }

  private refreshCells(): void {
    const session = this.session;
    const active = cellSet(session.seq);
    const target = session.campaignMode ? cellSet(session.level.seq) : new Set<number>();

    for (const node of this.cellNodes) {
      const key = cellKey(node.r, node.s);
      const hue = trackColor(node.r);
      const on = active.has(key);
      const isTarget = target.has(key);
      const inPlay = this.playing && node.s === this.playStep;
      const isHint = this.hintPad !== null && this.hintPad.r === node.r && this.hintPad.s === node.s;
      const isCursor = this.showCursor && this.cursor.r === node.r && this.cursor.s === node.s;

      if (on && (!session.campaignMode || isTarget)) node.rect.setFillStyle(hue, 1);
      else if (on) node.rect.setFillStyle(DANGER, 0.9);
      else if (isTarget) node.rect.setFillStyle(hue, 0.2);
      else node.rect.setFillStyle(hue, 0.09);

      if (isCursor) node.rect.setStrokeStyle(2.5, WHITE, 0.95);
      else if (isHint) node.rect.setStrokeStyle(3, WARN, 1);
      else if (inPlay) node.rect.setStrokeStyle(1.5, WHITE, 0.55);
      else if (isTarget) node.rect.setStrokeStyle(1.5, hue, 0.9);
      else node.rect.setStrokeStyle(1, hue, 0.28);
    }
  }

  private updateHud(): void {
    const session = this.session;
    const campaign = session.campaignMode;
    this.shell.setChip("level", campaign ? String(session.levelIndex) : "FREE");
    this.shell.setChip("target", campaign ? `${session.level.targetScore}%` : "-");
    this.shell.setChip("score", campaign ? `${session.score}%` : `${session.seq.length} hits`);
    this.shell.setChip("best", campaign ? `${session.best}%` : "-");
    this.shell.setChip("hits", `${session.seq.length}/${campaign ? session.targetSize : MAX_CHAIN}`);
    this.shell.setChip("tempo", String(session.bpm));
  }
}
