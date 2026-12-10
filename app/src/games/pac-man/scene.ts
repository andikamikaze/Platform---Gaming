/*
 * Phaser view for Pac Man. Rules, ghost AI and campaign state live in
 * logic.ts and session.ts; this file draws the maze and actors and turns
 * keyboard, pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLS,
  DIRS,
  GHOST_DEFS,
  ROWS,
  ROTATION,
  type Dir,
  floatPos,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { type CheatKey, PacSession, type PacGhost, type PacResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x05070f;
const WALL = 0x131f47;
const WALL_EDGE = 0x2b3f8c;
const DOT = 0xfcd34d;
const PELLET = 0xfde68a;
const PAC = 0xfacc15;
const HOUSE = 0xf9a8d4;
const DOOR = 0xfbbf24;
const EYE_WHITE = 0xffffff;
const EYE_PUPIL = 0x1e293b;
const HINT = 0xfacc15;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface PacManSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ghostColor(hex: string): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : 0xf87171;
}

export class PacManScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PacManSceneHooks;
  private readonly session: PacSession;

  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dotG: Phaser.GameObjects.Graphics | null = null;
  private actorG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private readyText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 24 };
  private lastLevelKey = "";
  private lastDotsKey = "";
  private chompPhase = 0;
  private dragging = false;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: PacManSceneHooks) {
    super("pac-man");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PacSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticG = this.add.graphics();
    this.dotG = this.add.graphics();
    this.actorG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.readyText = this.add
      .text(0, 0, "READY!", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "18px",
        color: "#facc15",
      })
      .setOrigin(0.5);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "13px", fontStyle: "bold", color: "#f8fafc" })
      .setOrigin(0.5)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.readyText?.setVisible(false);
      return;
    }
    this.pollPad();
    this.session.update(delta / 1000);
    this.chompPhase += delta * 0.013;
    this.sync();
    this.readyText?.setVisible(this.session.phase === "ready");
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheatState;
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  disableCheats(): void {
    this.session.disableCheats();
  }

  addScore(): void {
    this.session.addScoreCheat();
  }

  addLife(): void {
    this.session.addLifeCheat();
  }

  skipLevel(): void {
    this.session.skipLevelCheat();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const path = this.session.hintPath();
    const graphics = this.hintG;
    if (!graphics) return;
    if (path.length === 0) {
      this.showToast("No hint available");
      return;
    }
    graphics.clear();
    graphics.fillStyle(HINT, 0.9);
    const { left, top, cell } = this.metrics;
    for (const [x, y] of path) {
      graphics.fillCircle(left + (x + 0.5) * cell, top + (y + 0.5) * cell, Math.max(1.5, cell * 0.12));
    }
    this.hintTween?.stop();
    graphics.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: graphics,
      alpha: 0.15,
      duration: 260,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        graphics.clear();
        graphics.setAlpha(1);
      },
    });
  }

  private resetView(): void {
    this.lastLevelKey = "";
    this.lastDotsKey = "";
    this.hintG?.clear();
    this.sync(true);
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.session.queueDir("up");
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.session.queueDir("down");
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.session.queueDir("left");
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.session.queueDir("right");
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.phase === "clear") this.nextLevel();
        else if (this.session.phase === "over") this.restartLevel();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "clear") this.nextLevel();
        else if (this.session.phase === "over") this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.dragging = true;
    this.steerTo(pointer.x, pointer.y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.steerTo(pointer.x, pointer.y);
  }

  private handlePointerUp(): void {
    this.dragging = false;
  }

  private steerTo(px: number, py: number): void {
    const { left, top, cell } = this.metrics;
    const targetX = (px - left) / cell - 0.5;
    const targetY = (py - top) / cell - 0.5;
    const pos = floatPos(this.session.pac);
    const dx = targetX - pos.x;
    const dy = targetY - pos.y;
    if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return;
    const dir: Dir =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    this.session.queueDir(dir);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "up")) this.session.queueDir("up");
    if (this.shell.consumePress(0, "down")) this.session.queueDir("down");
    if (this.shell.consumePress(0, "left")) this.session.queueDir("left");
    if (this.shell.consumePress(0, "right")) this.session.queueDir("right");
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = Math.max(12, Math.min(width, height) * 0.03);
    const cell = Math.max(
      8,
      Math.min((width - margin * 2) / COLS, (height - margin * 2) / ROWS, 56),
    );
    const boardW = cell * COLS;
    const boardH = cell * ROWS;
    this.metrics = { left: (width - boardW) / 2, top: (height - boardH) / 2, cell };

    const fontSize = Math.max(12, Math.round(cell * 0.55));
    this.readyText?.setPosition(width / 2, this.metrics.top + boardH * 0.68);
    this.readyText?.setStyle({ fontSize: `${fontSize}px` });
    this.toastText?.setPosition(width / 2, this.metrics.top + boardH + Math.min(26, cell * 0.8));
    this.sync(true);
  }

  /* -------------------------------- rendering ------------------------------ */

  private sync(force = false): void {
    const levelKey = String(this.session.levelIndex);
    if (force || levelKey !== this.lastLevelKey) {
      this.lastLevelKey = levelKey;
      this.drawStatic();
    }
    const dotsKey = `${this.session.levelIndex}:${this.session.dotsLeft}`;
    if (force || dotsKey !== this.lastDotsKey) {
      this.lastDotsKey = dotsKey;
      this.drawDots();
    }
    this.drawActors();
  }

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.metrics;

    for (let y = 0; y < ROWS; y += 1) {
      let x = 0;
      while (x < COLS) {
        if (this.session.tiles[y]?.[x] !== "#") {
          x += 1;
          continue;
        }
        let x2 = x;
        while (x2 + 1 < COLS && this.session.tiles[y]?.[x2 + 1] === "#") x2 += 1;
        const rx = left + x * cell + 1;
        const ry = top + y * cell + 1;
        const rw = (x2 - x + 1) * cell - 2;
        const rh = cell - 2;
        const radius = Math.max(2, Math.min(6, cell * 0.28));
        graphics.fillStyle(WALL, 1);
        graphics.fillRoundedRect(rx, ry, rw, rh, radius);
        graphics.lineStyle(1, WALL_EDGE, 1);
        graphics.strokeRoundedRect(rx, ry, rw, rh, radius);
        x = x2 + 1;
      }
    }

    // Ghost house outline and its yellow door, like the legacy board.
    graphics.lineStyle(1, HOUSE, 0.35);
    graphics.strokeRoundedRect(
      left + 8 * cell + 1.5,
      top + 6 * cell + 1.5,
      3 * cell - 3,
      2 * cell - 3,
      Math.max(3, cell * 0.28),
    );
    graphics.fillStyle(DOOR, 1);
    graphics.fillRoundedRect(
      left + 9 * cell + 2,
      top + 6 * cell + cell * 0.375,
      cell - 4,
      Math.max(2, cell * 0.16),
      1,
    );
  }

  private drawDots(): void {
    const graphics = this.dotG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.metrics;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const content = this.session.tiles[y]?.[x];
        if (content !== "." && content !== "o") continue;
        const cx = left + (x + 0.5) * cell;
        const cy = top + (y + 0.5) * cell;
        if (content === ".") {
          graphics.fillStyle(DOT, 0.85);
          graphics.fillCircle(cx, cy, Math.max(1.2, cell * 0.105));
        } else {
          graphics.fillStyle(PELLET, 1);
          graphics.fillCircle(cx, cy, Math.max(2.4, cell * 0.27));
        }
      }
    }
  }

  private drawActors(): void {
    const graphics = this.actorG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.metrics;
    const now = this.time.now;

    for (const ghost of this.session.ghosts) {
      if (!ghost.active || this.session.phase === "dead") continue;
      const pos = floatPos(ghost);
      const cx = left + (pos.x + 0.5) * cell;
      let cy = top + (pos.y + 0.5) * cell;
      if (ghost.state === "house" && ghost.exitT > 0) {
        cy += Math.sin((now / 1000) * 4 + ghost.i * 1.7) * cell * 0.08;
      }
      this.drawGhost(graphics, cx, cy, cell, ghost);
    }

    const pac = this.session.pac;
    if (pac.alive || this.session.phase === "dead") {
      const pos = floatPos(pac);
      const cx = left + (pos.x + 0.5) * cell;
      const cy = top + (pos.y + 0.5) * cell;
      let radius = cell * 0.42;
      let mouth = 0.22;
      let rotation = ROTATION[pac.dir];
      if (this.session.phase === "dead") {
        const progress = 1 - Math.max(0, this.session.deadT) / 1.35;
        radius *= Math.max(0.001, 1 - progress);
        rotation += progress * 540;
        mouth = 0.1 + progress * 2.9;
      } else if (this.session.phase === "playing") {
        mouth = 0.08 + 0.45 * Math.abs(Math.sin(this.chompPhase));
      }
      this.drawPac(graphics, cx, cy, radius, mouth, rotation);
    }
  }

  private drawPac(
    graphics: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    mouth: number,
    rotation: number,
  ): void {
    const angle = Phaser.Math.DegToRad(rotation);
    const m = Math.max(0.04, Math.min(3.1, mouth));
    graphics.fillStyle(PAC, 1);
    graphics.beginPath();
    graphics.moveTo(cx, cy);
    graphics.arc(cx, cy, radius, angle + m, angle + Math.PI * 2 - m, false);
    graphics.closePath();
    graphics.fillPath();
  }

  private drawGhost(
    graphics: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cell: number,
    ghost: PacGhost,
  ): void {
    const def = GHOST_DEFS[ghost.i];
    if (!def) return;
    const r = cell * 0.38;
    const eyesOnly = ghost.state === "eyes";
    const fright = ghost.fright && !eyesOnly;
    const flashing =
      fright && this.session.frightT < 2 && Math.floor(this.session.frightT * 6) % 2 === 0;

    if (!eyesOnly) {
      const color = fright ? (flashing ? 0xe5e7eb : 0x3b82f6) : ghostColor(def.color);
      graphics.fillStyle(color, 1);
      graphics.fillCircle(cx, cy - r * 0.1, r);
      graphics.fillRect(cx - r, cy - r * 0.1, r * 2, r * 0.95);
      graphics.fillCircle(cx - r * 0.62, cy + r * 0.8, r * 0.3);
      graphics.fillCircle(cx, cy + r * 0.8, r * 0.3);
      graphics.fillCircle(cx + r * 0.62, cy + r * 0.8, r * 0.3);

      if (fright) {
        graphics.fillStyle(flashing ? 0x3b82f6 : 0xffffff, 1);
        graphics.fillCircle(cx - r * 0.34, cy - r * 0.18, r * 0.16);
        graphics.fillCircle(cx + r * 0.34, cy - r * 0.18, r * 0.16);
        graphics.lineStyle(Math.max(1, r * 0.12), flashing ? 0x3b82f6 : 0xffffff, 1);
        const zigY = cy + r * 0.42;
        graphics.beginPath();
        graphics.moveTo(cx - r * 0.45, zigY);
        for (let i = 0; i < 4; i += 1) {
          graphics.lineTo(
            cx - r * 0.45 + (i + 1) * r * 0.225,
            zigY + (i % 2 === 0 ? -r * 0.14 : r * 0.14),
          );
        }
        graphics.strokePath();
      }
    }

    if (!fright) {
      const delta = DIRS[ghost.dir];
      const eyeRadius = eyesOnly ? r * 0.3 : r * 0.24;
      const pupilRadius = eyesOnly ? r * 0.14 : r * 0.11;
      const ex = r * 0.36;
      const ey = -r * 0.15;
      graphics.fillStyle(EYE_WHITE, 1);
      graphics.fillCircle(cx - ex, cy + ey, eyeRadius);
      graphics.fillCircle(cx + ex, cy + ey, eyeRadius);
      graphics.fillStyle(EYE_PUPIL, 1);
      graphics.fillCircle(
        cx - ex + delta[0] * eyeRadius * 0.45,
        cy + ey + delta[1] * eyeRadius * 0.45,
        pupilRadius,
      );
      graphics.fillCircle(
        cx + ex + delta[0] * eyeRadius * 0.45,
        cy + ey + delta[1] * eyeRadius * 0.45,
        pupilRadius,
      );
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private statusLabel(): string {
    switch (this.session.phase) {
      case "ready":
        return "Get ready";
      case "playing":
        return this.session.frightT > 0 ? "Frightened" : "Playing";
      case "dead":
        return "Ouch!";
      case "clear":
        return "Level clear";
      case "over":
        return "Game over";
      default:
        return "Ready";
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.pac.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("dots", String(session.dotsLeft));
    this.shell.setChip("lives", String(session.pac.lives));
    this.shell.setChip("mode", "Solo");
    this.shell.setChip("status", this.statusLabel());
  }

  /* --------------------------------- dialogs -------------------------------- */

  private handleResult(result: PacResult): void {
    this.sync(true);
    this.updateHud();
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Game over";
    const lines = [
      `Level ${result.level} \u00b7 score ${result.score}${result.cheated ? "" : ` \u00b7 best ${result.best}`}.`,
    ];
    if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
    else if (result.newBest) lines.push("New best score!");
    if (result.won && result.campaignComplete) lines.push("Endless levels 101+ are next.");
    if (result.won && result.endless) lines.push("Endless maze cleared!");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private showToast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    text.setText(message).setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1200,
      duration: 400,
      ease: "Power2",
    });
  }
}
