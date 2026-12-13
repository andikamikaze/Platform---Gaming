import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, PAD_NOTES } from "./logic";
import { MusicMemorySession, type CheatName, type LoseResult, type WinResult } from "./session";

const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;

const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";

/** Legacy pad palette (green, red, yellow, blue) plus a lit variant. */
const PAD_COLORS = [
  { fill: 0x22c55e, edge: 0x15803d, lit: 0x86efac },
  { fill: 0xef4444, edge: 0xb91c1c, lit: 0xfca5a5 },
  { fill: 0xeab308, edge: 0xa16207, lit: 0xfde047 },
  { fill: 0x3b82f6, edge: 0x1d4ed8, lit: 0x93c5fd },
] as const;

const START_DELAY_MS = 420;
const ROUND_REPLAY_MS = 700;
const NO_FAIL_REPLAY_MS = 650;
const TAP_FLASH_MS = 160;
const DOT_GAP = 8;
const MAX_DOTS = 16;

type PadVisual = "idle" | "lit" | "hint" | "win" | "wrong";

interface PadNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  glow: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  size: number;
}

interface Playback {
  notes: number[];
  elapsed: number;
  flash: number;
  gap: number;
}

interface PendingAction {
  remaining: number;
  run: () => void;
}

export interface MusicMemorySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for music-memory; all rules live in logic.ts/session.ts. */
export class MusicMemoryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: MusicMemorySceneCallbacks;
  private readonly session: MusicMemorySession;
  private readonly pads: PadNode[] = [];
  private readonly dots: Phaser.GameObjects.Arc[] = [];
  private headline: Phaser.GameObjects.Text | null = null;
  private subline: Phaser.GameObjects.Text | null = null;
  private playback: Playback | null = null;
  private pending: PendingAction | null = null;
  private tapFlash: { pad: number; remaining: number } | null = null;
  private litPad = -1;
  private wrongPad = -1;
  private statusText = "Get ready";
  private dotCenter = { x: 0, y: 0 };

  constructor(shell: GameShell, callbacks: MusicMemorySceneCallbacks = {}) {
    super("music-memory");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new MusicMemorySession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.layout();
    this.beginLevel(START_DELAY_MS);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;
    /* Pause gaps and tab switches can deliver huge deltas; keep timers sane. */
    const step = Math.min(Math.max(0, delta), 100);

    if (this.tapFlash) {
      this.tapFlash.remaining -= step;
      if (this.tapFlash.remaining <= 0) {
        this.tapFlash = null;
        this.syncPads();
      }
    }

    if (this.playback) {
      this.advancePlayback(step);
      return;
    }

    if (this.pending) {
      this.pending.remaining -= step;
      if (this.pending.remaining <= 0) {
        const run = this.pending.run;
        this.pending = null;
        run();
      }
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.beginLevel(START_DELAY_MS);
  }

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): void {
    this.session.toggleCheat(name);
    this.syncPads();
    this.updateHud();
  }

  skipLevelCheat(): void {
    this.session.skipLevel();
  }

  resetProgressCheat(): void {
    this.session.resetProgress();
    this.restartLevel();
  }

  /* ------------------------------- board ------------------------------ */

  private buildBoard(): void {
    for (let index = 0; index < 4; index += 1) {
      const bg = this.add.graphics();
      const glow = this.add.graphics();
      const label = this.add
        .text(0, 0, String(index + 1), {
          fontFamily: MONO_FONT,
          color: TEXT,
          fontStyle: "bold",
        })
        .setOrigin(0, 0)
        .setAlpha(0.7);
      const note = this.add
        .text(0, 0, PAD_NOTES[index] ?? "", {
          fontFamily: MONO_FONT,
          color: TEXT,
          fontStyle: "bold",
        })
        .setOrigin(1, 1)
        .setAlpha(0.75);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressPad(index));
      const container = this.add.container(0, 0, [bg, glow, label, note, hit]);
      this.pads.push({ index, container, bg, glow, hit, label, note, size: 0 });
    }

    this.headline = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT, fontStyle: "bold" })
      .setOrigin(0.5);
    this.subline = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5);

    for (let index = 0; index < MAX_DOTS; index += 1) {
      this.dots.push(this.add.circle(0, 0, 4, EDGE));
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(150, Math.max(84, height * 0.18));
    const availableHeight = Math.max(160, height - padBand - 12);
    const availableWidth = Math.max(200, width - 24);
    const gap = Math.max(8, Math.min(14, width * 0.018));
    const header = 52;
    const dotsBlock = 16;
    const board = Math.max(
      120,
      Math.min(availableWidth, availableHeight - header - dotsBlock - 12, 420),
    );
    const pad = Math.max(46, (board - gap) / 2);
    const contentHeight = board + header + dotsBlock;
    const top = Math.max(8, (availableHeight - contentHeight) / 2);
    const centerX = width / 2;
    const gridTop = top + header;

    const headlineSize = Phaser.Math.Clamp(Math.round(width * 0.022), 13, 18);
    const sublineSize = Phaser.Math.Clamp(Math.round(width * 0.016), 10, 13);
    this.headline
      ?.setPosition(centerX, top + 12)
      .setFontSize(headlineSize)
      .setWordWrapWidth(availableWidth);
    this.subline
      ?.setPosition(centerX, top + 30)
      .setFontSize(sublineSize)
      .setWordWrapWidth(availableWidth);

    for (const node of this.pads) {
      const row = Math.floor(node.index / 2);
      const col = node.index % 2;
      node.container.setPosition(
        centerX - board / 2 + pad / 2 + col * (pad + gap),
        gridTop + pad / 2 + row * (pad + gap),
      );
      node.hit.setScale(pad / 10);
      this.drawPad(node, pad, this.visualFor(node));
    }

    this.dotCenter = { x: centerX, y: gridTop + board + 10 };
    this.drawDots();
  }

  private drawPad(node: PadNode, size: number, visual: PadVisual): void {
    node.size = size;
    const half = size / 2;
    const radius = Math.min(26, size * 0.14);
    const palette = PAD_COLORS[node.index] ?? PAD_COLORS[0];
    const lit = visual === "lit";
    const win = visual === "win";
    const wrong = visual === "wrong";
    const hint = visual === "hint";

    const bg = node.bg;
    bg.clear();
    bg.fillStyle(lit || win ? palette.lit : palette.fill, 1);
    bg.fillRoundedRect(-half, -half, size, size, radius);
    bg.fillStyle(palette.edge, 0.55);
    bg.fillRoundedRect(
      -half + size * 0.03,
      half - size * 0.1,
      size - size * 0.06,
      size * 0.06,
      size * 0.03,
    );
    bg.lineStyle(Math.max(2, size * 0.015), palette.edge, 1);
    bg.strokeRoundedRect(-half, -half, size, size, radius);

    const glow = node.glow;
    glow.clear();
    if (lit) {
      glow.lineStyle(Math.max(3, size * 0.03), 0xffffff, 0.85);
      glow.strokeRoundedRect(-half + 2, -half + 2, size - 4, size - 4, Math.max(4, radius - 2));
    } else if (win) {
      glow.lineStyle(Math.max(3, size * 0.025), SUCCESS, 0.9);
      glow.strokeRoundedRect(-half - 4, -half - 4, size + 8, size + 8, radius + 4);
    } else if (wrong) {
      glow.lineStyle(Math.max(3, size * 0.03), DANGER, 0.95);
      glow.strokeRoundedRect(-half - 3, -half - 3, size + 6, size + 6, radius + 3);
    } else if (hint) {
      glow.lineStyle(Math.max(2, size * 0.02), 0xffffff, 0.9);
      glow.strokeRoundedRect(-half - 5, -half - 5, size + 10, size + 10, radius + 5);
    }

    node.label
      .setPosition(-half + size * 0.06, -half + size * 0.05)
      .setFontSize(Math.max(10, Math.round(size * 0.085)));
    node.note
      .setPosition(half - size * 0.06, half - size * 0.05)
      .setFontSize(Math.max(9, Math.round(size * 0.075)));
  }

  private visualFor(node: PadNode): PadVisual {
    if (this.session.over && this.session.won) return "win";
    if (this.wrongPad === node.index) return "wrong";
    if (this.litPad === node.index || this.tapFlash?.pad === node.index) return "lit";
    if (this.session.cheats.hint && this.session.expectedPad === node.index) return "hint";
    return "idle";
  }

  private syncPads(): void {
    for (const node of this.pads) this.drawPad(node, node.size, this.visualFor(node));
    this.drawDots();
  }

  private drawDots(): void {
    const total = Math.min(this.dots.length, this.session.level.sequence.length);
    const span = Math.max(0, total - 1) * DOT_GAP;
    this.dots.forEach((dot, index) => {
      const visible = index < total;
      dot.setVisible(visible);
      if (!visible) return;
      dot.setPosition(this.dotCenter.x - span / 2 + index * DOT_GAP, this.dotCenter.y);
      if (this.session.over && this.session.won) dot.setFillStyle(SUCCESS, 1);
      else if (index < this.session.round - 1) dot.setFillStyle(SUCCESS, 1);
      else if (index === this.session.round - 1) dot.setFillStyle(ACCENT, 1);
      else dot.setFillStyle(EDGE, 1);
    });
  }

  /* -------------------------------- flow ------------------------------ */

  private beginLevel(delayMs: number): void {
    this.halt();
    this.wrongPad = -1;
    this.setStatus(`Level ${this.session.levelIndex}: ${this.session.level.name}`);
    this.updateHud();
    this.syncPads();
    this.schedule(delayMs, () => this.startWatch());
  }

  private startWatch(): void {
    if (this.session.over) return;
    const notes = this.session.beginWatch();
    this.playback = {
      notes,
      elapsed: 0,
      flash: this.session.flashDuration,
      gap: this.session.gapDuration,
    };
    this.setStatus(`Watch... ${this.session.level.name}`);
    this.updateHud();
    this.syncPads();
  }

  private startGo(): void {
    this.session.watchComplete();
    const total = this.session.level.sequence.length;
    this.setStatus(
      `Your turn - ${this.session.round}/${total} note${this.session.round > 1 ? "s" : ""}`,
    );
    this.updateHud();
    this.syncPads();
  }

  private advancePlayback(delta: number): void {
    const playback = this.playback;
    if (!playback) return;
    playback.elapsed += delta;
    const step = Math.max(1, playback.flash + playback.gap);
    const index = Math.floor(playback.elapsed / step);
    const within = playback.elapsed - index * step;
    const note = playback.notes[index];
    const lit =
      index < playback.notes.length && within < playback.flash && note !== undefined ? note : -1;
    this.setLit(lit);
    if (index >= playback.notes.length) {
      this.playback = null;
      this.setLit(-1);
      this.startGo();
    }
  }

  private setLit(pad: number): void {
    if (this.litPad === pad) return;
    this.litPad = pad;
    this.syncPads();
  }

  private schedule(ms: number, run: () => void): void {
    this.pending = { remaining: Math.max(0, ms), run };
  }

  private halt(): void {
    this.playback = null;
    this.pending = null;
    this.tapFlash = null;
    this.litPad = -1;
    this.wrongPad = -1;
  }

  private pressPad(index: number): void {
    if (this.isFrozen()) return;
    const result = this.session.press(index);
    if (result === "ignored") return;

    if (result === "progress" || result === "round-clear" || result === "no-fail") {
      this.tapFlash = { pad: index, remaining: TAP_FLASH_MS };
      this.syncPads();
    }

    if (result === "round-clear") {
      this.setStatus(`Nice! Round ${this.session.round}/${this.session.level.sequence.length}...`);
      this.schedule(ROUND_REPLAY_MS, () => this.startWatch());
    } else if (result === "no-fail") {
      this.setStatus(`No-fail - replaying round ${this.session.round}...`);
      this.schedule(NO_FAIL_REPLAY_MS, () => this.startWatch());
    }
    this.updateHud();
  }

  private handleWin(result: WinResult): void {
    this.halt();
    this.setStatus(`Level ${result.level} clear!`);
    this.updateHud();
    this.syncPads();

    const next = result.level + 1;
    const title = result.endless
      ? "Endless level clear!"
      : result.level === CAMPAIGN_LEVELS
        ? "Campaign clear!"
        : "Level clear!";
    const body = result.endless
      ? `You repeated "${result.name}". Endless level ${next} is ready.`
      : `You repeated "${result.name}". ${
          next > CAMPAIGN_LEVELS ? `Endless level ${next} is ready.` : `Unlocked level ${next}.`
        }`;

    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        { label: "Retry", onClick: () => this.retryLevel() },
        {
          label: next > CAMPAIGN_LEVELS ? "Next endless level" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ],
    });
  }

  private handleLose(result: LoseResult): void {
    this.halt();
    this.wrongPad = result.badIndex;
    this.setStatus("Oops - wrong pad");
    this.updateHud();
    this.syncPads();

    this.shell.showDialog("result", {
      title: "Wrong note",
      body:
        `Note ${result.badIndex + 1} of ${result.round} broke "${result.name}". ` +
        `Score ${result.score}/${this.session.level.targetScore}. Best level ${this.session.bestLevel}. Try again!`,
      actions: [{ label: "Retry", variant: "primary", onClick: () => this.retryLevel() }],
    });
  }

  private retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.beginLevel(START_DELAY_MS);
  }

  private nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.beginLevel(START_DELAY_MS);
  }

  /* ------------------------------- input ------------------------------ */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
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
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        event.preventDefault();
        this.restartLevel();
      }
      return;
    }
    if (event.code === "Escape" || event.code === "KeyP") return;
    if (this.isFrozen()) return;

    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code) ?? /^([1-4])$/.exec(event.key);
    if (digit?.[1]) {
      event.preventDefault();
      this.pressPad(Number(digit[1]) - 1);
      return;
    }
    if ((event.code === "Enter" || event.code === "Space") && this.session.over) {
      event.preventDefault();
      if (this.session.won) this.nextLevel();
      else this.retryLevel();
    }
  }

  private pollPad(): void {
    for (let index = 0; index < 4; index += 1) {
      if (this.shell.consumePress(0, `pad${index + 1}`) && !this.isFrozen()) {
        this.pressPad(index);
      }
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.callbacks.onCheats?.();
  }

  /* -------------------------------- HUD ------------------------------- */

  private setStatus(text: string): void {
    this.statusText = text;
    this.subline?.setText(text);
  }

  private updateHud(): void {
    const session = this.session;
    const prefix =
      session.levelIndex > CAMPAIGN_LEVELS ? "Endless" : `Level ${session.levelIndex}`;
    this.headline?.setText(`${prefix} \u00b7 ${session.level.name}`);
    this.shell.setChip("status", this.statusText);
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", `${session.score}/${session.level.targetScore}`);
    this.shell.setChip("best", String(session.bestLevel));
  }
}
