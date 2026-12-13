/*
 * Phaser view for Pusher Square. All rules live in logic.ts/session.ts;
 * this file draws the Sokoban board and turns pointer, keyboard and pad
 * input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  DIRECTION_ORDER,
  type Direction,
  type SokobanPush,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { PusherSession, levelLabel, starsText, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;

/* Legacy board palette from Gaming/pusher-square.js. */
const FLOOR = 0xeef2f7;
const FLOOR_ALT = 0xe7edf5;
const WALL = 0x334155;
const WALL_EDGE = 0x1e293b;
const TARGET = 0xf59e0b;
const TARGET_INNER = 0xfde68a;
const BOX = 0xb45309;
const BOX_EDGE = 0x92400e;
const BOX_ON = 0x059669;
const BOX_ON_EDGE = 0x047857;
const PUSHER = 0x2563eb;
const PUSHER_EDGE = 0x1d4ed8;
const HINT_FROM = 0xfacc15;
const HINT_TO = 0x22c55e;

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface PusherSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Pusher Square; rules and campaign state live in logic/session. */
export class PusherScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PusherSceneHooks;
  private readonly session: PusherSession;

  private staticLayer: Phaser.GameObjects.Graphics | null = null;
  private pieceLayer: Phaser.GameObjects.Graphics | null = null;
  private hintLayer: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hint: SokobanPush | null = null;
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };

  constructor(shell: GameShell, hooks: PusherSceneHooks) {
    super("pusher-square");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PusherSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticLayer = this.add.graphics().setDepth(0);
    this.pieceLayer = this.add.graphics().setDepth(1);
    this.hintLayer = this.add.graphics().setDepth(2);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    for (const direction of DIRECTION_ORDER) {
      if (this.shell.consumePress(0, direction)) this.tryMove(direction);
    }
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  loadLevel(index: number): void {
    this.session.load(index);
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undo(): void {
    if (this.isFrozen()) return;
    this.clearHint();
    if (!this.session.undo()) return;
    this.drawPieces();
    this.updateHud();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const push = this.session.hint();
    if (!push) return;
    this.hint = push;
    this.drawHint();
    this.animateHint();
  }

  unlockCheat(): void {
    this.session.unlockAll();
    this.updateHud();
    this.openLevels();
  }

  skipCheat(): void {
    this.shell.hideDialog("result");
    this.session.skip();
    this.rebuild();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.drawPieces();
    this.updateHud();
  }

  openLevels(): void {
    this.shell.showDialog("levels", {
      title: "Levels",
      wide: true,
      body: this.buildLevelSelect(),
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.won;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.tryMove("up"));
    keyboard?.on("keydown-DOWN", () => this.tryMove("down"));
    keyboard?.on("keydown-LEFT", () => this.tryMove("left"));
    keyboard?.on("keydown-RIGHT", () => this.tryMove("right"));
    keyboard?.on("keydown-W", () => this.tryMove("up"));
    keyboard?.on("keydown-S", () => this.tryMove("down"));
    keyboard?.on("keydown-A", () => this.tryMove("left"));
    keyboard?.on("keydown-D", () => this.tryMove("right"));
    keyboard?.on("keydown-Z", () => this.undo());
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-I", () => this.showHint());
    keyboard?.on("keydown-L", () => this.openLevels());
    keyboard?.on("keydown-N", () => {
      if (this.session.won) this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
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

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id || this.isFrozen()) return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) this.tryMove(dx > 0 ? "right" : "left");
    else this.tryMove(dy > 0 ? "down" : "up");
  }

  private onPointerCancel(): void {
    this.pointerStart = null;
  }

  private tryMove(direction: Direction): void {
    if (this.isFrozen()) return;
    this.clearHint();
    if (!this.session.move(direction)) return;
    this.drawPieces();
    this.updateHud();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const { rows, cols } = this.session.state;
    const margin = 20;
    const cell = Math.max(
      14,
      Math.min((width - margin * 2) / cols, (height - margin * 2) / rows, 72),
    );
    this.origin = {
      left: Math.floor((width - cell * cols) / 2),
      top: Math.floor((height - cell * rows) / 2),
      cell,
    };
    this.drawStatic();
    this.drawPieces();
    this.drawHint();
    this.positionToast();
  }

  private cellRect(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return { x: left + c * cell, y: top + r * cell };
  }

  /* -------------------------------- rendering -------------------------------- */

  private rebuild(): void {
    this.clearHint();
    this.layout();
    this.updateHud();
  }

  private drawStatic(): void {
    const graphics = this.staticLayer;
    if (!graphics) return;
    const { rows, cols, grid } = this.session.state;
    const { left, top, cell } = this.origin;
    graphics.clear();

    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(left - 8, top - 8, cols * cell + 16, rows * cell + 16, 14);
    graphics.lineStyle(1.5, EDGE, 0.9);
    graphics.strokeRoundedRect(left - 8, top - 8, cols * cell + 16, rows * cell + 16, 14);

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cellData = grid[r]?.[c];
        if (!cellData) continue;
        const { x, y } = this.cellRect(r, c);
        if (cellData.wall) {
          graphics.fillStyle(WALL, 1);
          graphics.fillRect(x, y, cell, cell);
          graphics.lineStyle(1, WALL_EDGE, 1);
          graphics.strokeRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
          continue;
        }
        graphics.fillStyle((r + c) % 2 === 0 ? FLOOR : FLOOR_ALT, 1);
        graphics.fillRect(x, y, cell, cell);
        if (cellData.target) {
          const pad = cell * 0.22;
          graphics.fillStyle(TARGET_INNER, 1);
          graphics.fillCircle(x + cell / 2, y + cell / 2, cell * 0.22);
          graphics.lineStyle(Math.max(2, cell * 0.08), TARGET, 1);
          graphics.strokeCircle(x + cell / 2, y + cell / 2, cell * 0.22);
          graphics.lineStyle(1, TARGET, 0.35);
          graphics.strokeRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2);
        }
      }
    }
  }

  private drawPieces(): void {
    const graphics = this.pieceLayer;
    if (!graphics) return;
    const { rows, cols, grid } = this.session.state;
    const { cell } = this.origin;
    graphics.clear();

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const cellData = grid[r]?.[c];
        if (!cellData?.block) continue;
        const { x, y } = this.cellRect(r, c);
        const onTarget = cellData.target;
        const pad = cell * 0.12;
        graphics.fillStyle(onTarget ? BOX_ON : BOX, 1);
        graphics.fillRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, Math.max(4, cell * 0.12));
        graphics.lineStyle(Math.max(2, cell * 0.06), onTarget ? BOX_ON_EDGE : BOX_EDGE, 1);
        graphics.strokeRoundedRect(
          x + pad,
          y + pad,
          cell - pad * 2,
          cell - pad * 2,
          Math.max(4, cell * 0.12),
        );
        graphics.lineStyle(1, 0xffffff, 0.25);
        graphics.strokeRect(x + pad + 4, y + pad + 4, cell - pad * 2 - 8, cell - pad * 2 - 8);
      }
    }

    const { r, c } = this.session.state.pusher;
    const { x, y } = this.cellRect(r, c);
    const pad = cell * 0.18;
    graphics.fillStyle(PUSHER, 1);
    graphics.fillRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, Math.max(5, cell * 0.16));
    graphics.lineStyle(Math.max(2, cell * 0.06), PUSHER_EDGE, 1);
    graphics.strokeRoundedRect(x + pad, y + pad, cell - pad * 2, cell - pad * 2, Math.max(5, cell * 0.16));
    graphics.fillStyle(0xffffff, 0.9);
    graphics.fillCircle(x + cell * 0.38, y + cell * 0.42, cell * 0.06);
    graphics.fillCircle(x + cell * 0.62, y + cell * 0.42, cell * 0.06);
  }

  private drawHint(): void {
    const graphics = this.hintLayer;
    if (!graphics) return;
    graphics.clear();
    if (!this.hint) return;
    const { cell } = this.origin;
    const draw = (index: number, color: number): void => {
      const r = Math.floor(index / this.session.state.cols);
      const c = index % this.session.state.cols;
      const { x, y } = this.cellRect(r, c);
      graphics.lineStyle(3, color, 1);
      graphics.strokeRoundedRect(x + 2, y + 2, cell - 4, cell - 4, 6);
    };
    draw(this.hint.from, HINT_FROM);
    draw(this.hint.to, HINT_TO);
  }

  private animateHint(): void {
    const layer = this.hintLayer;
    if (!layer) return;
    this.hintTween?.stop();
    layer.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: layer,
      alpha: 0.35,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => layer.setAlpha(1),
    });
  }

  private clearHint(): void {
    if (!this.hint) return;
    this.hint = null;
    this.hintTween?.stop();
    this.hintLayer?.setAlpha(1);
    this.hintLayer?.clear();
  }

  /* ------------------------------ level select ------------------------------- */

  private buildLevelSelect(): HTMLElement {
    const wrap = h("div", {});
    const unlocked = this.session.unlocked;
    const summary = h(
      "p",
      {},
      `${this.session.completedCount()}/${CAMPAIGN_LEVELS} completed · Unlocked ${Math.min(unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}` +
        (unlocked > CAMPAIGN_LEVELS ? ` · Endless ${CAMPAIGN_LEVELS + 1}+` : ""),
    );
    summary.style.cssText = "margin:0 0 10px;font-size:12px;opacity:.8";
    wrap.append(summary);

    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:48vh;overflow:auto;padding:2px";

    for (let index = 1; index <= CAMPAIGN_LEVELS; index += 1) {
      const locked = index > unlocked;
      const stars = this.session.starsFor(index);
      const best = this.session.bestMovesFor(index);
      const current = index === this.session.levelIndex;
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: locked,
          title: levelConfig(index).name,
          onclick: () => {
            this.shell.hideDialog("levels");
            this.loadLevel(index);
          },
        },
        h("b", { text: String(index) }),
        h("span", { text: starsText(stars) }),
        h("small", { text: locked ? "Locked" : best === null ? `Par ${levelConfig(index).par}` : `Best ${best}` }),
      );
      button.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;" +
        "min-height:56px;padding:6px 4px;font-size:11px;line-height:1.1;" +
        (current ? "border-color:var(--color-primary,#38bdf8);" : "");
      const starSpan = button.querySelector("span");
      if (starSpan instanceof HTMLElement) starSpan.style.color = stars > 0 ? "#d97706" : "#64748b";
      grid.append(button);
    }
    wrap.append(grid);

    if (unlocked > CAMPAIGN_LEVELS) {
      const endlessIndex = Math.max(CAMPAIGN_LEVELS + 1, this.session.levelIndex);
      const endless = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("levels");
            this.loadLevel(endlessIndex);
          },
        },
        `Endless ${endlessIndex} (generator)`,
      );
      endless.style.cssText = "margin-top:10px;width:100%";
      wrap.append(endless);
    }

    return wrap;
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("moves", String(this.session.moves));
    const best = this.session.best;
    this.shell.setChip("best", best ? String(best.moves) : "—");
    this.shell.setChip("par", String(this.session.level.par));
    this.shell.setChip("stars", starsText(best?.stars ?? 0));
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.won || this.session.levelIndex !== level) return;
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const campaignNote =
        level === CAMPAIGN_LEVELS ? " Campaign cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} · ${result.moves} moves · par ${result.par} · ${starsText(result.stars)}.` +
          `${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
          { label: "Levels", onClick: () => this.openLevels() },
        ],
      });
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text || !message) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  private positionToast(): void {
    const { top, cell } = this.origin;
    const boardBottom = top + this.session.state.rows * cell;
    this.toastText?.setPosition(
      this.scale.width / 2,
      Math.min(this.scale.height - 16, boardBottom + 26),
    );
  }
}
