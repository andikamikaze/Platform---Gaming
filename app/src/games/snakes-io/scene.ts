/*
 * Phaser view for Snakes Io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the continuous arena and turns
 * keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  GRID_CELL,
  GRID_N,
  HEAD_R,
  MODS,
  PLAYER_SEAT,
  WALL_INSET,
  WORLD_H,
  WORLD_W,
  clamp,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  SnakesIoSession,
  type SnakesIoResult,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1220;
const PANEL = tokenColor("color-surface", "dark") ?? 0x0f172a;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const GRID = tokenColor("color-border", "dark") ?? 0x334155;

const WALL = 0x94a3b8;
const FOOD_YELLOW = 0xfacc15;
const FOOD_ORANGE = 0xfb923c;
const EYE = 0x0f172a;

interface ArenaView {
  left: number;
  top: number;
  scale: number;
}

export interface SnakesIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function colorNumber(hex: string): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : 0x10b981;
}

export class SnakesIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakesIoSceneHooks;
  private readonly session: SnakesIoSession;

  private panel: Phaser.GameObjects.Rectangle | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private view: ArenaView = { left: 0, top: 0, scale: 1 };
  private staticKey = "";
  private readonly keys = { left: false, right: false, boost: false };
  private pointerBoost = false;
  private mouseOn = true;
  private aim: number | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SnakesIoSceneHooks) {
    super("snakes-io");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SnakesIoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.panel = this.add.rectangle(0, 0, 10, 10, PANEL).setStrokeStyle(1, EDGE);
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.captionText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: "#94a3b8" })
      .setOrigin(0.5, 0);
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "13px", fontStyle: "bold", color: "#f8fafc" })
      .setOrigin(0.5)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("pointercancel", this.handlePointerUp, this);
    });

    this.updateHud();
    this.drawDynamic();
    this.showToast(`Turn order: ${this.session.turnOrder.join(" → ")}`);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    let steer = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (this.shell.isControlDown(0, "right")) steer += 1;
    if (this.shell.isControlDown(0, "left")) steer -= 1;
    const boost = this.keys.boost || this.pointerBoost || this.shell.isControlDown(0, "boost");

    this.session.setInput(clamp(steer, -1, 1), boost, this.mouseOn ? this.aim : null);
    this.session.update(delta / 1000);
    this.drawDynamic();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex + 1)) return;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatState[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    this.session.cheatAction(action);
    this.resetView();
  }

  private resetView(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.aim = null;
    this.pointerBoost = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.boost = false;
    this.staticKey = "";
    this.drawStatic(true);
    this.drawDynamic();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("pointercancel", this.handlePointerUp, this);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      else if (event.code === "Enter" || event.code === "KeyR") {
        if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          const won = this.session.lastResult?.won ?? false;
          if (event.code === "Enter" && won && this.session.canNavigate(this.session.levelIndex + 1)) {
            this.nextLevel();
          } else {
            this.restartLevel();
          }
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        event.preventDefault();
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
      case "ShiftLeft":
      case "ShiftRight":
      case "KeyB":
        this.keys.boost = true;
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyM":
        this.mouseOn = !this.mouseOn;
        this.showToast(`Mouse steering ${this.mouseOn ? "on" : "off"}`);
        event.preventDefault();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Enter":
        if (this.session.phase === "over") {
          event.preventDefault();
          const won = this.session.lastResult?.won ?? false;
          if (won && this.session.canNavigate(this.session.levelIndex + 1)) this.nextLevel();
          else this.restartLevel();
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
      case "ShiftLeft":
      case "ShiftRight":
      case "KeyB":
        this.keys.boost = false;
        break;
      default:
        break;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.mouseOn || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const world = this.toWorld(pointer.x, pointer.y);
    const me = this.session.state?.snakes[PLAYER_SEAT];
    if (!world || !me || !me.alive) return;
    this.aim = Math.atan2(world.y - me.y, world.x - me.x);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerBoost = true;
    this.handlePointerMove(pointer);
  }

  private handlePointerUp(): void {
    this.pointerBoost = false;
  }

  private toWorld(px: number, py: number): { x: number; y: number } | null {
    const { left, top, scale } = this.view;
    const x = (px - left) / scale;
    const y = (py - top) / scale;
    if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return null;
    return { x, y };
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onCheats();
  }

  private hideDialogs(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 14;
    const padSpace = 60;
    const board = Math.max(120, Math.min(width - margin * 2, height - margin * 2 - padSpace));
    const left = (width - board) / 2;
    const top = (height - padSpace - board) / 2;

    this.view = { left, top, scale: board / WORLD_W };
    this.panel?.setPosition(left + board / 2, top + board / 2).setSize(board + 12, board + 12);
    this.captionText?.setPosition(width / 2, top + board + 4).setFontSize(Math.max(9, Math.min(12, board * 0.02)));
    this.toastText?.setPosition(width / 2, top + board + 24);
    this.drawStatic(true);
    this.drawDynamic();
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawStatic(force = false): void {
    const state = this.session.state;
    const graphics = this.staticG;
    if (!state || !graphics) return;
    const key = `${this.session.levelIndex}|${state.seed}|${state.walls.length}|${this.view.scale.toFixed(4)}`;
    if (!force && key === this.staticKey) return;
    this.staticKey = key;

    const { left, top, scale } = this.view;
    const board = WORLD_W * scale;
    graphics.clear();

    graphics.lineStyle(1, GRID, 0.35);
    for (let i = 0; i <= GRID_N; i += 1) {
      const x = left + i * GRID_CELL * scale;
      const y = top + i * GRID_CELL * scale;
      graphics.lineBetween(x, top, x, top + board);
      graphics.lineBetween(left, y, left + board, y);
    }

    graphics.fillStyle(WALL, 1);
    for (const r of state.walls) {
      graphics.fillRoundedRect(
        left + r[0] * scale,
        top + r[1] * scale,
        r[2] * scale,
        r[3] * scale,
        Math.max(2, 6 * scale),
      );
    }

    graphics.lineStyle(2, 0xf87171, 0.38);
    graphics.strokeRoundedRect(
      left + WALL_INSET * scale,
      top + WALL_INSET * scale,
      (WORLD_W - 2 * WALL_INSET) * scale,
      (WORLD_H - 2 * WALL_INSET) * scale,
      Math.max(2, 8 * scale),
    );
  }

  private drawDynamic(): void {
    const state = this.session.state;
    const graphics = this.dynamicG;
    if (!state || !graphics) return;
    const { left, top, scale } = this.view;
    graphics.clear();

    for (const food of state.foods) {
      const x = left + food.x * scale;
      const y = top + food.y * scale;
      const color = food.v === 2 ? FOOD_ORANGE : FOOD_YELLOW;
      graphics.fillStyle(color, 0.16);
      graphics.fillCircle(x, y, food.r * 2.4 * scale);
      graphics.fillStyle(color, 1);
      graphics.fillCircle(x, y, Math.max(1.5, food.r * scale));
    }

    for (const snake of state.snakes) {
      if (!snake.alive) continue;
      const color = colorNumber(snake.color);
      const alpha = snake.wait > 0 ? 0.45 : 0.95;
      const headX = left + snake.x * scale;
      const headY = top + snake.y * scale;

      if (snake.boost) {
        graphics.fillStyle(color, 0.25);
        graphics.fillCircle(headX, headY, (HEAD_R + 6) * scale);
      }

      graphics.lineStyle(Math.max(2, (HEAD_R * 2 - 1) * scale), color, alpha);
      graphics.beginPath();
      graphics.moveTo(headX, headY);
      for (const point of snake.path) {
        graphics.lineTo(left + point.x * scale, top + point.y * scale);
      }
      graphics.strokePath();

      graphics.fillStyle(color, 1);
      graphics.fillCircle(headX, headY, Math.max(2, (HEAD_R + 1) * scale));

      const eye = Math.max(1, 1.7 * scale);
      graphics.fillStyle(EYE, 1);
      graphics.fillCircle(
        headX + Math.cos(snake.ang - 0.6) * 4.4 * scale,
        headY + Math.sin(snake.ang - 0.6) * 4.4 * scale,
        eye,
      );
      graphics.fillCircle(
        headX + Math.cos(snake.ang + 0.6) * 4.4 * scale,
        headY + Math.sin(snake.ang + 0.6) * 4.4 * scale,
        eye,
      );

      if (snake.id === PLAYER_SEAT) {
        graphics.lineStyle(1.5, color, 0.55);
        graphics.strokeCircle(headX, headY, Math.max(3, (HEAD_R + 5) * scale));
      }
    }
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

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("length", String(session.length));
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("rivals", String(session.rivalsAlive));
    this.shell.setChip("best", String(session.bestScore));

    const mod = MODS[session.level.mod];
    this.captionText?.setText(
      `${levelLabel(session.levelIndex)} · ${session.level.name}${mod ? ` · ${mod.label}` : ""}`,
    );
  }

  private handleResult(result: SnakesIoResult): void {
    this.updateHud();
    this.drawDynamic();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(300, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      if (result.won && this.session.canNavigate(result.level + 1)) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });

      const lines = [result.reason];
      lines.push(
        `Level ${result.level} · score ${result.score} · length ${result.length}/${result.target}`,
      );
      if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");
      else if (result.level >= CAMPAIGN_LEVELS) lines.push("Endless arena: levels continue past 100.");

      this.shell.showDialog("result", {
        title: result.title,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
    });
  }
}
