import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import type { ShapeId } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DontBlinkSession, type CheatName } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_MUTED_HEX = tokenColor("color-text-muted", "dark") ?? 0x9aa4b5;

const ACCENT_SOFT = 0x1e2a45;
const SUCCESS_SOFT = 0x123326;
const DANGER_SOFT = 0x3a1a1e;
const WARNING_SOFT = 0x3a2d12;
const HINT_MS = 1600;

export interface DontBlinkSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CellNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  art: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  size: number;
}

/** Phaser view for dont-blink; all rules live in logic.ts/session.ts. */
export class DontBlinkScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: DontBlinkSceneCallbacks;
  private readonly session: DontBlinkSession;

  private cells: CellNode[] = [];
  private flash: Phaser.GameObjects.Rectangle | null = null;
  private phaseText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private timerTrack: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private timerWidth = 200;
  private timerHeight = 8;

  private cursor = 0;
  private kbMode = false;
  private hintUntil = 0;
  private lastRoundId = -1;
  private lastPhase = "";
  private lastHudKey = "";
  private changePainted = false;
  private resultShown = false;
  private campaignShown = false;
  private previousLevel = 0;

  constructor(shell: GameShell, callbacks: DontBlinkSceneCallbacks = {}) {
    super("dont-blink");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new DontBlinkSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.phaseText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "17px",
        color: TEXT_INK,
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5, 0);

    this.timerTrack = this.add.rectangle(0, 0, 10, 8, EDGE).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, ACCENT).setOrigin(0, 0.5);
    this.timerText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "12px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0, 0.5);

    this.messageText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 1);

    // White blink overlay above the grid (grid containers sit at depth 0).
    this.flash = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0).setDepth(50);

    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.syncAll(true);
  }

  update(time: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    if (!frozen) this.session.tick();

    if (this.hintUntil > 0 && time > this.hintUntil) {
      this.hintUntil = 0;
      this.paintCell(this.cells[this.session.round.target]);
    }

    this.syncAll();
    this.pollPad();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /** Shell restart / R: retries the level, or starts a new match after game over. */
  restart(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("campaign");
    this.resultShown = false;
    this.campaignShown = false;
    this.session.pause(false);
    if (this.session.over) this.session.playAgain();
    else this.session.restartLevel();
    this.kbMode = false;
    this.syncAll(true);
  }

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): void {
    this.session.toggleCheat(name);
    if (name === "reveal") this.paintAll();
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintUntil = this.time.now + HINT_MS;
    this.paintCell(this.cells[this.session.round.target]);
    this.messageText?.setText("Hint: the glowing cell is the one that changed.");
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    for (const node of this.cells) node.container.destroy();
    this.cells = [];
    this.cursor = 0;
    this.changePainted = false;
    this.hintUntil = 0;

    const count = this.session.round.n * this.session.round.n;
    for (let index = 0; index < count; index += 1) {
      const bg = this.add.graphics();
      const art = this.add.graphics();
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.choose(index));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.kbMode = false;
        this.paintAll();
      });
      const container = this.add.container(0, 0, [bg, art, hit]);
      this.cells.push({ index, container, bg, art, hit, size: 0 });
    }
    this.layout();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;

    // The shared touch pad floats over the bottom of the stage.
    const padBand = Math.min(210, Math.max(140, height * 0.3));
    const contentBottom = height - padBand;
    const scale = Phaser.Math.Clamp(Math.min(width / 720, height / 560), 0.62, 1.15);

    const phaseSize = Math.max(13, Math.round(17 * scale));
    this.phaseText?.setPosition(width / 2, 12).setFontSize(phaseSize);
    const phaseHeight = this.phaseText?.height ?? 22;

    const footer = Math.max(48, 56 * scale);
    const gridTop = 12 + phaseHeight + 8;
    const gridBottom = contentBottom - footer;
    const availableHeight = Math.max(80, gridBottom - gridTop);
    const availableWidth = Math.max(160, width - 32);

    const n = this.session.round.n;
    const gap = Phaser.Math.Clamp(Math.min(availableWidth, availableHeight) * 0.03, 6, 14);
    const cell = Math.max(
      36,
      Math.min(
        (availableWidth - gap * (n - 1)) / n,
        (availableHeight - gap * (n - 1)) / n,
        150,
      ),
    );
    const boardSize = n * cell + gap * (n - 1);
    const left = width / 2 - boardSize / 2;
    const top = gridTop + Math.max(0, (availableHeight - boardSize) / 2);

    for (const node of this.cells) {
      const col = node.index % n;
      const row = Math.floor(node.index / n);
      node.size = cell;
      node.container.setPosition(left + col * (cell + gap) + cell / 2, top + row * (cell + gap) + cell / 2);
      // Scale the 10x10 hit rectangle so Phaser's input area follows the cell.
      node.hit.setScale(cell / 10);
      this.paintCell(node);
    }

    this.flash?.setPosition(width / 2, top + boardSize / 2).setSize(boardSize + gap, boardSize + gap);

    this.timerWidth = Math.min(boardSize, 360);
    this.timerHeight = Math.max(6, Math.round(8 * scale));
    const timerY = contentBottom - Math.max(24, footer * 0.55);
    this.timerTrack
      ?.setPosition(width / 2 - this.timerWidth / 2, timerY)
      .setSize(this.timerWidth, this.timerHeight);
    this.timerFill?.setPosition(width / 2 - this.timerWidth / 2, timerY);
    this.timerText
      ?.setPosition(width / 2 + this.timerWidth / 2 + 10, timerY)
      .setFontSize(Math.max(10, Math.round(12 * scale)));
    this.messageText
      ?.setPosition(width / 2, contentBottom - 8)
      .setFontSize(Math.max(10, Math.round(12 * scale)))
      .setWordWrapWidth(Math.max(200, width - 36));

    this.syncTimer();
  }

  private paintAll(): void {
    for (const node of this.cells) this.paintCell(node);
  }

  private paintCell(node: CellNode | undefined): void {
    if (!node) return;
    const size = node.size;
    if (size <= 0) return;

    const session = this.session;
    const round = session.round;
    const isTarget = node.index === round.target;
    const cell = session.changeVisible ? round.cells[node.index] : round.watched[node.index];
    if (!cell) return;

    const reveal = session.phase === "reveal" || session.phase === "over";
    const hinting = this.hintUntil > 0 && this.time.now <= this.hintUntil && isTarget;
    const xray = session.cheats.reveal && isTarget && session.phase === "find";
    const correct = reveal && isTarget;
    const wrong = reveal && session.picked === node.index && !session.good;

    let fill = SURFACE;
    let border = EDGE;
    let borderWidth = Math.max(1, size * 0.012);
    if (correct) {
      fill = SUCCESS_SOFT;
      border = SUCCESS;
      borderWidth = Math.max(2, size * 0.026);
    } else if (wrong) {
      fill = DANGER_SOFT;
      border = DANGER;
      borderWidth = Math.max(2, size * 0.026);
    } else if (hinting || xray) {
      fill = WARNING_SOFT;
      border = WARNING;
      borderWidth = Math.max(2, size * 0.024);
    } else if (this.kbMode && this.canPlay() && this.cursor === node.index) {
      fill = ACCENT_SOFT;
      border = ACCENT;
      borderWidth = Math.max(2, size * 0.022);
    }

    const radius = Math.min(18, size * 0.14);
    node.bg.clear();
    node.bg.fillStyle(fill, 1);
    node.bg.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
    node.bg.lineStyle(borderWidth, border, 1);
    node.bg.strokeRoundedRect(-size / 2, -size / 2, size, size, radius);

    node.art.clear();
    drawShape(node.art, cell.shape, cell.color, size * 0.3 * (cell.big ? 1.28 : 1));
  }

  private syncAll(force = false): void {
    const session = this.session;
    if (force || session.roundId !== this.lastRoundId) {
      this.lastRoundId = session.roundId;
      this.rebuild();
    }

    if (session.changeVisible && !this.changePainted) {
      this.changePainted = true;
      this.paintCell(this.cells[session.round.target]);
    }

    if (session.phase === "blink" && this.lastPhase !== "blink") this.playFlash();
    if (session.phase === "reveal" && this.lastPhase !== "reveal") this.paintAll();
    this.lastPhase = session.phase;

    this.syncTexts();
    this.syncTimer();
    this.syncHud();

    if (session.over) this.showResult();
    if (this.previousLevel === CAMPAIGN_LEVELS && session.levelIndex === CAMPAIGN_LEVELS + 1) {
      this.showCampaignDialog();
    }
    this.previousLevel = session.levelIndex;
  }

  private playFlash(): void {
    const flash = this.flash;
    if (!flash) return;
    this.tweens.killTweensOf(flash);
    flash.setAlpha(0);
    this.tweens.add({ targets: flash, alpha: 0.9, duration: 160, yoyo: true, ease: "Sine.easeOut" });
  }

  private syncTexts(): void {
    const session = this.session;
    let phase = "";
    let message = "";
    switch (session.phase) {
      case "watch":
        phase = "Memorize";
        message =
          session.levelIndex > CAMPAIGN_LEVELS
            ? `Endless level ${session.levelIndex} - watch the grid`
            : `Level ${session.levelIndex} - watch the grid`;
        break;
      case "blink":
        phase = "Blink!";
        message = "One cell is changing...";
        break;
      case "find":
        phase = "Spot the change";
        message = "Tap the cell that changed";
        break;
      case "reveal":
        phase = session.good ? "Spotted!" : session.picked === -1 ? "Too slow" : "Missed";
        message = session.good
          ? "Nice - next level"
          : session.lives <= 0
            ? "Out of lives"
            : "Not that one - try again";
        break;
      case "over":
        phase = "Finished";
        message = "Out of lives";
        break;
    }
    this.phaseText?.setText(phase);
    this.messageText?.setText(message);
  }

  private syncTimer(): void {
    const session = this.session;
    const fraction = session.phase === "over" ? 0 : session.timeFraction;
    const low = session.phase === "find" && session.remainingMs <= 5000;
    const color = session.paused
      ? TEXT_MUTED_HEX
      : session.phase === "reveal"
        ? session.good
          ? SUCCESS
          : DANGER
        : low
          ? WARNING
          : ACCENT;

    this.timerFill?.setDisplaySize(Math.max(0, this.timerWidth * fraction), this.timerHeight);
    this.timerFill?.setFillStyle(color);

    let label = "";
    if (session.phase === "watch" || session.phase === "find") label = `${session.timeLeftSec}s`;
    else if (session.phase === "reveal") label = session.good ? "OK" : "X";
    this.timerText?.setText(label);
  }

  private syncHud(): void {
    const session = this.session;
    const time =
      session.phase === "watch" || session.phase === "find"
        ? `${session.timeLeftSec}s`
        : session.phase === "reveal"
          ? session.good
            ? "OK"
            : "X"
          : "--";
    const key = `${session.levelLabel}|${session.score}|${session.lives}|${session.bestLevel}|${time}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("best", `L${session.bestLevel}`);
    this.shell.setChip("time", time);
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const session = this.session;
    this.shell.showDialog("result", {
      title: "Game over",
      body:
        `Reached level ${session.levelIndex} - cleared ${session.score} level${session.score === 1 ? "" : "s"}. ` +
        `Best level ${session.bestLevel}, best score ${session.bestScore}.`,
      actions: [{ label: "Play again", variant: "primary", onClick: () => this.playAgain() }],
    });
  }

  private showCampaignDialog(): void {
    if (this.campaignShown) return;
    this.campaignShown = true;
    this.shell.showDialog("campaign", {
      title: "Campaign complete!",
      body: "All 100 handcrafted levels cleared. Endless generated levels continue from level 101.",
      actions: [{ label: "Keep playing", variant: "primary" }],
    });
  }

  private playAgain(): void {
    this.shell.hideDialog("result");
    this.session.pause(false);
    this.resultShown = false;
    this.campaignShown = false;
    this.session.playAgain();
    this.syncAll(true);
  }

  /* -------------------------------- input -------------------------------- */

  private canPlay(): boolean {
    return this.session.phase === "find" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private choose(index: number): void {
    if (!this.canPlay()) return;
    const event = this.session.pick(index);
    if (event === "ignored") return;
    this.kbMode = false;
    this.cursor = index;
    this.paintAll();
    this.syncTexts();
    this.syncTimer();
    this.syncHud();
  }

  private moveCursor(dx: number, dy: number): void {
    if (!this.canPlay()) return;
    const n = this.session.round.n;
    const row = Math.floor(this.cursor / n);
    const col = this.cursor % n;
    this.cursor = ((row + dy + n) % n) * n + ((col + dx + n) % n);
    this.kbMode = true;
    this.paintAll();
  }

  private pollPad(): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      pick: this.shell.consumePress(0, "pick"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.canPlay()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.pick) this.choose(this.cursor);
    if (pressed.hint) this.hint();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
      this.restart();
      return;
    }
    if (event.code === "KeyP" || event.code === "Escape") return; // the shell owns pause/close

    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    const session = this.session;
    if (session.phase === "over") {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.playAgain();
      }
      return;
    }
    if (session.phase !== "find") return;

    if (/^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      if (index < this.cells.length) this.choose(index);
      event.preventDefault();
      return;
    }

    const n = session.round.n;
    const row = Math.floor(this.cursor / n);
    const col = this.cursor % n;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      this.moveCursor(-1, 0);
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      this.moveCursor(1, 0);
    } else if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.moveCursor(0, -1);
    } else if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.moveCursor(0, 1);
    } else if (event.code === "Enter" || event.code === "Space") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.kbMode = true;
      this.choose(row * n + col);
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
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }
}

function polygon(g: Phaser.GameObjects.Graphics, points: ReadonlyArray<readonly [number, number]>): void {
  const vectors = points.map(([x, y]) => new Phaser.Math.Vector2(x, y));
  g.fillPoints(vectors, true);
  g.strokePoints(vectors, true);
}

function drawShape(g: Phaser.GameObjects.Graphics, shape: ShapeId, color: string, radius: number): void {
  const fill = Number.parseInt(color.replace("#", ""), 16);
  g.fillStyle(Number.isFinite(fill) ? fill : 0xffffff, 1);
  g.lineStyle(Math.max(1, radius * 0.06), 0x000000, 0.16);

  switch (shape) {
    case "circle":
      g.fillCircle(0, 0, radius);
      g.strokeCircle(0, 0, radius);
      break;
    case "square": {
      const side = radius * 1.8;
      g.fillRoundedRect(-side / 2, -side / 2, side, side, radius * 0.3);
      g.strokeRoundedRect(-side / 2, -side / 2, side, side, radius * 0.3);
      break;
    }
    case "triangle":
      polygon(g, [
        [0, -radius],
        [radius * 0.95, radius * 0.8],
        [-radius * 0.95, radius * 0.8],
      ]);
      break;
    case "diamond":
      polygon(g, [
        [0, -radius],
        [radius, 0],
        [0, radius],
        [-radius, 0],
      ]);
      break;
    case "star": {
      const points: Array<readonly [number, number]> = [];
      for (let index = 0; index < 10; index += 1) {
        const angle = -Math.PI / 2 + (index * Math.PI) / 5;
        const length = index % 2 === 0 ? radius : radius * 0.45;
        points.push([Math.cos(angle) * length, Math.sin(angle) * length]);
      }
      polygon(g, points);
      break;
    }
    case "hexagon": {
      const points: Array<readonly [number, number]> = [];
      for (let index = 0; index < 6; index += 1) {
        const angle = -Math.PI / 2 + (index * Math.PI) / 3;
        points.push([Math.cos(angle) * radius, Math.sin(angle) * radius]);
      }
      polygon(g, points);
      break;
    }
  }
}
