/*
 * Phaser view for Snake. All rules live in logic.ts/session.ts; this file
 * draws the arena, food and snakes, and turns keyboard, pointer and touch-pad
 * input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { DIR_VECTORS, PAD_CONTROLS, type Dir } from "./logic";
import { type CheatKey, type SnakeEnd, type SnakeResult, SnakeSession } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const GRID = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;

const WALL = 0x94a3b8;
const FOOD = 0xef4444;
const FOOD_HI = 0xfecaca;
const HINT = 0xfacc15;
const EYE = 0x0f172a;
const DEAD = 0x94a3b8;

interface SnakePalette {
  head: number;
  body: readonly number[];
}

const SNAKE_COLORS: readonly SnakePalette[] = [
  { head: 0x34d399, body: [0x10b981, 0x0d9668, 0x047857, 0x065f46] },
  { head: 0xfbbf24, body: [0xf59e0b, 0xd97706, 0xb45309, 0x92400e] },
];

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface SnakeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SnakeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakeSceneHooks;
  readonly session: SnakeSession;

  private panelG: Phaser.GameObjects.Graphics | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private origin: BoardOrigin = { left: 0, top: 0, cell: 24 };
  private lastStaticKey = "";
  private lastDynamicKey = "";
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: SnakeSceneHooks) {
    super("snake");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SnakeSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.panelG = this.add.graphics();
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.hintG = this.add.graphics();

    this.captionText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: "#94a3b8" })
      .setOrigin(0.5, 1);
    this.countText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "72px",
        color: "#f8fafc",
        stroke: "#0b1120",
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setVisible(false);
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
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
    });

    this.sync(true);
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    this.session.update(delta);
    this.sync();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    if (this.denyOnline()) return;
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  toggleMode(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    const mode = this.session.toggleMode();
    this.resetView();
    this.showToast(mode === "duel" ? "VS Bot duel" : "Solo run");
  }

  private denyOnline(): boolean {
    if (!this.session.onlineMode) return false;
    this.showToast("Not available in online rooms");
    return true;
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
    if (this.denyOnline()) return false;
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  hint(): void {
    if (this.denyOnline()) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const path = this.session.hintPath();
    if (path.length === 0) {
      this.showToast("No hint available");
      return;
    }
    const graphics = this.hintG;
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(HINT, 0.85);
    for (const cell of path) {
      const center = this.cellCenter(cell);
      graphics.fillCircle(center.x, center.y, Math.max(2, this.origin.cell * 0.14));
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
    this.lastStaticKey = "";
    this.lastDynamicKey = "";
    this.hintG?.clear();
    this.sync(true);
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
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
        this.steer("U");
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.steer("D");
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.steer("L");
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.steer("R");
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyN":
        if (this.session.over) this.nextLevel();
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
      case "KeyM":
        this.toggleMode();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "over") this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) {
      if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? "R" : "L");
      else this.steer(dy > 0 ? "D" : "U");
      return;
    }

    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell !== null) this.steerToward(cell);
  }

  private pollPad(): void {
    for (const [control, dir] of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) this.steer(dir);
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "duel")) this.toggleMode();
  }

  private steer(dir: Dir): void {
    this.session.queueDir(this.session.localSeat, dir);
  }

  private steerToward(cell: number): void {
    const head = this.session.snakes[0][0];
    if (head === undefined) return;
    const size = this.session.arena.size;
    let dx = (cell % size) - (head % size);
    let dy = ((cell / size) | 0) - ((head / size) | 0);
    if (this.session.arena.wrap || this.session.level.mods.includes("wrap")) {
      if (dx > size / 2) dx -= size;
      else if (dx < -size / 2) dx += size;
      if (dy > size / 2) dy -= size;
      else if (dy < -size / 2) dy += size;
    }
    if (dx === 0 && dy === 0) return;
    if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? "R" : "L");
    else this.steer(dy > 0 ? "D" : "U");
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
    const size = this.session.arena.size;
    const margin = 18;
    const captionSpace = 30;
    const available = Math.max(
      80,
      Math.min(width - margin * 2, height - margin * 2 - captionSpace),
    );
    const cell = Math.max(6, Math.min(available / size, 44));
    const boardSize = cell * size;
    this.origin = {
      left: Math.floor((width - boardSize) / 2),
      top: Math.floor((height - boardSize) / 2 + captionSpace / 2),
      cell,
    };
    this.captionText?.setPosition(width / 2, this.origin.top - 8);
    this.countText?.setPosition(width / 2, this.origin.top + boardSize / 2);
    this.toastText?.setPosition(width / 2, this.origin.top + boardSize + 18);
    this.sync(true);
  }

  private cellCenter(cell: number): { x: number; y: number } {
    const { left, top, cell: size } = this.origin;
    const grid = this.session.arena.size;
    return {
      x: left + ((cell % grid) + 0.5) * size,
      y: top + (((cell / grid) | 0) + 0.5) * size,
    };
  }

  private cellAt(px: number, py: number): number | null {
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;
    const x = Math.floor((px - left) / cell);
    const y = Math.floor((py - top) / cell);
    if (x < 0 || y < 0 || x >= grid || y >= grid) return null;
    return y * grid + x;
  }

  /* -------------------------------- rendering -------------------------------- */

  private sync(force = false): void {
    const staticKey = `${this.session.levelIndex}|${this.session.mode}|${this.session.arena.seed}|${this.session.arena.size}`;
    if (force || staticKey !== this.lastStaticKey) {
      this.lastStaticKey = staticKey;
      this.drawStatic();
      this.updateCaption();
    }

    const dynamicKey =
      `${this.session.tick}|${this.session.food}|${this.session.phase}|` +
      `${this.session.snakes[0].join(".")}|${this.session.snakes[1].join(".")}|` +
      `${this.session.dirs[0]}|${this.session.dirs[1]}`;
    if (force || dynamicKey !== this.lastDynamicKey) {
      this.lastDynamicKey = dynamicKey;
      this.drawDynamic();
    }

    const counting = this.session.phase === "count";
    this.countText?.setVisible(counting);
    if (counting) this.countText?.setText(String(this.session.countdown));
  }

  private drawStatic(): void {
    const panel = this.panelG;
    const graphics = this.staticG;
    if (!panel || !graphics) return;
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;
    const board = grid * cell;

    panel.clear();
    panel.fillStyle(PANEL, 1);
    panel.fillRoundedRect(left - 8, top - 8, board + 16, board + 16, 14);
    panel.lineStyle(1, EDGE, 1);
    panel.strokeRoundedRect(left - 8, top - 8, board + 16, board + 16, 14);

    graphics.clear();
    graphics.lineStyle(1, GRID, 0.35);
    for (let i = 0; i <= grid; i += 1) {
      graphics.lineBetween(left + i * cell, top, left + i * cell, top + board);
      graphics.lineBetween(left, top + i * cell, left + board, top + i * cell);
    }

    graphics.fillStyle(WALL, 1);
    for (const wall of this.session.arena.walls) {
      const x = wall % grid;
      const y = (wall / grid) | 0;
      graphics.fillRoundedRect(left + x * cell + 1, top + y * cell + 1, cell - 2, cell - 2, Math.max(2, cell * 0.22));
    }

    if (this.session.arena.wrap || this.session.level.mods.includes("wrap")) {
      graphics.lineStyle(2, ACCENT, 0.55);
      graphics.strokeRoundedRect(left + 1, top + 1, board - 2, board - 2, 8);
    }
  }

  private drawDynamic(): void {
    const graphics = this.dynamicG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;

    if (this.session.food >= 0) {
      const x = left + ((this.session.food % grid) + 0.5) * cell;
      const y = top + (((this.session.food / grid) | 0) + 0.5) * cell;
      graphics.fillStyle(FOOD, 1);
      graphics.fillCircle(x, y, Math.max(2, cell * 0.36));
      graphics.fillStyle(FOOD_HI, 1);
      graphics.fillCircle(x - cell * 0.1, y - cell * 0.1, Math.max(1, cell * 0.1));
    }

    // Rival first, player on top (legacy render order).
    for (const seat of [1, 0] as const) {
      const snake = this.session.snakes[seat];
      if (snake.length === 0) continue;
      const dead = !this.session.alive[seat];
      const palette = SNAKE_COLORS[seat] ?? SNAKE_COLORS[0];
      const bodyColors = palette?.body ?? [];
      const headColor = palette?.head ?? DEAD;
      const total = snake.length;
      for (let i = total - 1; i >= 0; i -= 1) {
        const index = snake[i];
        if (index === undefined) continue;
        const x = left + (index % grid) * cell;
        const y = top + ((index / grid) | 0) * cell;
        const t = total > 1 ? i / (total - 1) : 0;
        const shade =
          bodyColors.length > 0
            ? (bodyColors[Math.min(bodyColors.length - 1, Math.floor(t * bodyColors.length))] ?? headColor)
            : headColor;
        const fill = dead ? DEAD : i === 0 ? headColor : shade;
        graphics.fillStyle(fill, dead ? 0.75 : 1);
        graphics.fillRoundedRect(x + 1.5, y + 1.5, cell - 3, cell - 3, Math.max(2, cell * 0.26));

        if (i === 0) {
          const dv = DIR_VECTORS[this.session.dirs[seat]];
          const cx = x + cell / 2;
          const cy = y + cell / 2;
          const forward = cell * 0.14;
          const side = cell * 0.16;
          graphics.fillStyle(dead ? 0x64748b : EYE, 1);
          graphics.fillCircle(cx + dv[0] * forward - dv[1] * side, cy + dv[1] * forward + dv[0] * side, Math.max(1, cell * 0.08));
          graphics.fillCircle(cx + dv[0] * forward + dv[1] * side, cy + dv[1] * forward - dv[0] * side, Math.max(1, cell * 0.08));
        }
      }
    }
  }

  private updateCaption(): void {
    if (this.session.onlineMode) {
      const color = this.session.localSeat === 0 ? "green" : "amber";
      this.captionText?.setText(`Online duel · you are the ${color} snake`);
      return;
    }
    const level = this.session.level;
    const mods = level.mods.length > 0 ? ` · ${level.mods.join(" + ")}` : "";
    this.captionText?.setText(`${levelLabel(this.session.levelIndex)} · ${level.name}${mods}`);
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
    const seat = session.localSeat;
    this.shell.setChip("level", session.onlineMode ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.scores[seat] ?? 0));
    this.shell.setChip("length", String(session.snakes[seat]?.length ?? 0));
    this.shell.setChip(
      "goal",
      session.onlineMode ? `${session.target} length` : `${session.level.target.food} food`,
    );
    this.shell.setChip("mode", session.onlineMode ? "Online" : session.twoPlayers ? "VS Bot" : "Solo");
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: SnakeResult): void {
    this.sync(true);
    this.updateHud();
    const title = result.won
      ? result.end?.type === "race"
        ? "Level complete!"
        : "You win!"
      : result.winner === -1
        ? "Draw"
        : result.end?.type === "race"
          ? "Bot wins"
          : "Game over";

    const lines: string[] = [];
    const summary = this.endText(result.end);
    if (summary) lines.push(summary);
    lines.push(
      `Level ${result.level} · score ${result.scores[0]} · length ${result.lengths[0]}/${result.target}` +
        (result.cheated ? "" : ` · best ${this.session.bestScore}`),
    );
    if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
    else if (result.best) lines.push("New best score!");
    if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");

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

  private endText(end: SnakeEnd | null): string {
    if (!end) return "";
    if (end.type === "race") {
      return end.slot === 0
        ? `You reached the target length ${this.session.target}.`
        : "The bot reached the target length first.";
    }
    if (end.type === "full") return "The arena is completely full.";
    if (end.type === "double") return "Both snakes crashed in the same tick - the longer snake wins.";
    const who = end.slot === 0 ? "You" : "The bot";
    const what =
      end.cause === "wall"
        ? "the wall"
        : end.cause === "block"
          ? "an arena block"
          : end.cause === "tail"
            ? "your own tail"
            : "the other snake";
    return `${who} crashed into ${what}.`;
  }
}
