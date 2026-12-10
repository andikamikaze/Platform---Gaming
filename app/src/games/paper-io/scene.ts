/*
 * Phaser view for Paper.io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the 34x34 arena and turns keyboard,
 * pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { levelLabel } from "./levels";
import { CELL_COUNT, type Dir, GRID_H, GRID_W, MODIFIERS } from "./logic";
import {
  type CheatKey,
  formatTime,
  PaperIoSession,
  PLAYER_NAMES,
  type PaperIoResult,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1220;
const PANEL = tokenColor("color-surface", "dark") ?? 0x0f172a;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const HINT = 0xfacc15;

const EMPTY_HEX = "#111a2e";
const PLAYER_HEX = ["#38bdf8", "#f87171", "#fbbf24", "#a78bfa"] as const;
const TRAIL_HEX = ["#7dd3fc", "#fca5a5", "#fde68a", "#c4b5fd"] as const;
const PLAYER_FILL = [0x38bdf8, 0xf87171, 0xfbbf24, 0xa78bfa] as const;

const PAD_DIRS: readonly (readonly [string, Dir])[] = [
  ["up", 3],
  ["down", 1],
  ["left", 2],
  ["right", 0],
];

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface PaperIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PaperIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PaperIoSceneHooks;
  private readonly session: PaperIoSession;

  private panel: Phaser.GameObjects.Rectangle | null = null;
  private cellImage: Phaser.GameObjects.Image | null = null;
  private cellTexture: Phaser.Textures.CanvasTexture | null = null;
  private headG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private readonly nameTexts: (Phaser.GameObjects.Text | null)[] = [null, null, null, null];
  private readonly cellColors: string[] = new Array<string>(CELL_COUNT).fill("");

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 16 };
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: PaperIoSceneHooks) {
    super("paper-io");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PaperIoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.panel = this.add.rectangle(0, 0, 10, 10, PANEL).setStrokeStyle(1, EDGE);
    this.cellTexture = this.ensureGridTexture();
    this.cellImage =
      this.cellTexture !== null
        ? this.add.image(0, 0, this.cellTexture.key).setOrigin(0, 0)
        : null;
    this.hintG = this.add.graphics();
    this.headG = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "13px", fontStyle: "bold", color: "#f8fafc" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.captionText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "12px", color: "#94a3b8" })
      .setOrigin(0.5, 0);

    for (let id = 0; id < 4; id += 1) {
      this.nameTexts[id] = this.add
        .text(0, 0, PLAYER_NAMES[id]?.[0] ?? "", {
          fontFamily: "monospace",
          fontStyle: "bold",
          fontSize: "10px",
          color: id === 0 ? "#e0f2fe" : "#94a3b8",
        })
        .setOrigin(0.5, 1);
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
    });

    this.updateCells(true);
    this.drawHeads();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    this.session.update(delta / 1000);
    this.updateCells();
    this.drawHeads();
  }

  /* ------------------------------ public actions ----------------------------- */

  get levelIndex(): number {
    return this.session.levelIndex;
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

  cheatAction(action: "time" | "land" | "clear"): void {
    this.session.cheatAction(action);
    this.updateCells();
    this.drawHeads();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    const cells = this.session.hint();
    if (cells.length === 0) {
      this.showToast("No safe path right now");
      return;
    }
    const graphics = this.hintG;
    if (!graphics) return;
    const { left, top, cell } = this.metrics;
    graphics.clear();
    graphics.fillStyle(HINT, 0.9);
    for (const index of cells) {
      const x = left + ((index % GRID_W) + 0.5) * cell;
      const y = top + (((index / GRID_W) | 0) + 0.5) * cell;
      graphics.fillCircle(x, y, Math.max(2, cell * 0.18));
    }
    this.hintTween?.stop();
    graphics.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: graphics,
      alpha: 0.15,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        graphics.clear();
        graphics.setAlpha(1);
      },
    });
  }

  private resetView(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.hintG?.clear();
    this.cellColors.fill("");
    this.updateCells(true);
    this.drawHeads();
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
      else if ((event.code === "Enter" || event.code === "KeyR") && this.shell.isDialogOpen("result")) {
        event.preventDefault();
        const won = this.session.lastResult?.won ?? false;
        if (event.code === "Enter" && won && this.session.canNavigate(this.session.levelIndex + 1)) {
          this.nextLevel();
        } else {
          this.restartLevel();
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.steer(3);
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.steer(1);
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.steer(2);
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.steer(0);
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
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
          if (this.session.lastResult?.won) this.nextLevel();
          else this.restartLevel();
        }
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
      if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? 0 : 2);
      else this.steer(dy > 0 ? 1 : 3);
      return;
    }

    const { left, top, cell } = this.metrics;
    const x = Math.floor((pointer.x - left) / cell);
    const y = Math.floor((pointer.y - top) / cell);
    if (x < 0 || y < 0 || x >= GRID_W || y >= GRID_H) return;
    const player = this.session.game?.players[0];
    if (!player) return;
    const ddx = x - player.cx;
    const ddy = y - player.cy;
    if (ddx === 0 && ddy === 0) return;
    if (Math.abs(ddx) >= Math.abs(ddy)) this.steer(ddx > 0 ? 0 : 2);
    else this.steer(ddy > 0 ? 1 : 3);
  }

  private pollPad(): void {
    for (const [control, dir] of PAD_DIRS) {
      if (this.shell.consumePress(0, control)) this.steer(dir);
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private steer(dir: Dir): void {
    this.session.setDirection(dir);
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
    const padSpace = 64;
    const board = Math.max(120, Math.min(width - margin * 2, height - margin * 2 - padSpace));
    const cell = board / GRID_W;
    const left = (width - board) / 2;
    const top = (height - padSpace - board) / 2;

    this.metrics = { left, top, cell };
    this.panel?.setPosition(left + board / 2, top + board / 2).setSize(board + 12, board + 12);
    this.cellImage?.setPosition(left, top).setDisplaySize(board, board);
    this.captionText?.setPosition(width / 2, top + board + 4);
    this.toastText?.setPosition(width / 2, top + board + 24);
    for (const text of this.nameTexts) text?.setFontSize(Math.max(8, Math.floor(cell * 0.55)));
    this.drawHeads();
  }

  /* -------------------------------- rendering -------------------------------- */

  private ensureGridTexture(): Phaser.Textures.CanvasTexture | null {
    const key = "paper-io-grid";
    if (this.textures.exists(key)) {
      const existing = this.textures.get(key);
      if (existing instanceof Phaser.Textures.CanvasTexture) {
        existing.setFilter(Phaser.Textures.FilterMode.NEAREST);
        return existing;
      }
    }
    const created = this.textures.createCanvas(key, GRID_W, GRID_H);
    created?.setFilter(Phaser.Textures.FilterMode.NEAREST);
    return created;
  }

  private cellColor(k: number): string {
    const g = this.session.game;
    if (!g) return EMPTY_HEX;
    for (const p of g.players) {
      if (p.alive && p.trailSet.has(k)) return TRAIL_HEX[p.id] ?? EMPTY_HEX;
    }
    const owner = g.grid[k] ?? -1;
    return owner >= 0 ? PLAYER_HEX[owner] ?? EMPTY_HEX : EMPTY_HEX;
  }

  private updateCells(force = false): void {
    const texture = this.cellTexture;
    if (!texture) return;
    const ctx = texture.getContext();
    let dirty = false;
    for (let k = 0; k < CELL_COUNT; k += 1) {
      const color = this.cellColor(k);
      if (!force && this.cellColors[k] === color) continue;
      this.cellColors[k] = color;
      ctx.fillStyle = color;
      ctx.fillRect(k % GRID_W, (k / GRID_W) | 0, 1, 1);
      dirty = true;
    }
    if (dirty) texture.refresh();
  }

  private drawHeads(): void {
    const g = this.session.game;
    const graphics = this.headG;
    if (!g || !graphics) return;
    const { left, top, cell } = this.metrics;
    graphics.clear();
    for (const p of g.players) {
      const label = this.nameTexts[p.id];
      if (!p.alive || p.hidden) {
        label?.setVisible(false);
        continue;
      }
      const x = left + p.x * cell;
      const y = top + p.y * cell;
      const size = cell * 0.84;
      const radius = Math.max(1, cell * 0.28);
      graphics.fillStyle(PLAYER_FILL[p.id] ?? 0x38bdf8, 1);
      graphics.fillRoundedRect(x - size / 2, y - size / 2, size, size, radius);
      graphics.lineStyle(Math.max(1, cell * 0.14), p.id === 0 ? 0xffffff : 0x0b1220, 1);
      graphics.strokeRoundedRect(x - size / 2, y - size / 2, size, size, radius);
      label?.setVisible(true).setPosition(x, y - cell * 0.7);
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
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("time", formatTime(this.session.timeLeft));
    this.shell.setChip("land", `${this.session.landShare.toFixed(1)}%`);
    this.shell.setChip("kills", String(this.session.kills));
    this.shell.setChip("best", String(this.session.bestScore));
    const level = this.session.level;
    this.captionText?.setText(
      `${levelLabel(this.session.levelIndex)} · ${level.name} · ${MODIFIERS[level.mod].label} · Goal ${this.session.targetArea}%`,
    );
  }

  private handleResult(result: PaperIoResult): void {
    this.updateCells();
    this.drawHeads();
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      const next = result.level + 1;
      if (result.won && this.session.canNavigate(next)) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
        actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }

      const lines = [result.reason];
      lines.push(
        `Level ${result.level} · land ${result.land.toFixed(1)}% · kills ${result.kills} · score ${result.score}`,
      );
      if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");

      this.shell.showDialog("result", {
        title: result.title,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
    });
  }
}
