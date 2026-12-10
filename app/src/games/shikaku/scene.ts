/*
 * Phaser view for Shikaku. All rules live in logic.ts/session.ts; this file
 * draws the grid and turns pointer/keyboard/pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { type Rect, clueInRect, sameRect, validateRect } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ShikakuSession, formatTime, levelLabel, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const TEXT = tokenValue("color-text", "dark") || "#e5e7eb";
const MUTED = tokenColor("color-text-muted", "dark") ?? 0x94a3b8;
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#34d399";
const WARNING_TEXT = tokenValue("color-warning", "dark") || "#fbbf24";

interface Cell {
  r: number;
  c: number;
}

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface ShikakuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Shikaku; rules and campaign state live in logic/session. */
export class ShikakuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShikakuSceneHooks;
  private readonly session: ShikakuSession;

  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private placedGraphics: Phaser.GameObjects.Graphics | null = null;
  private ghostGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly clueTexts: Phaser.GameObjects.Text[] = [];
  private previewBox: Phaser.GameObjects.Rectangle | null = null;
  private hintBox: Phaser.GameObjects.Rectangle | null = null;
  private cursorBox: Phaser.GameObjects.Rectangle | null = null;
  private anchorBox: Phaser.GameObjects.Rectangle | null = null;
  private eraseBox: Phaser.GameObjects.Rectangle | null = null;
  private flashBox: Phaser.GameObjects.Rectangle | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };
  private cursor: Cell = { r: 0, c: 0 };
  private cursorVisible = false;
  private pending: Cell | null = null;
  private dragAnchor: Cell | null = null;
  private dragging = false;
  private preview: Rect | null = null;
  private hint: Rect | null = null;
  private eraseHover: Rect | null = null;
  private eraseMode = false;
  private showSolution = false;

  constructor(shell: GameShell, hooks: ShikakuSceneHooks) {
    super("shikaku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShikakuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.gridGraphics = this.add.graphics().setDepth(0);
    this.ghostGraphics = this.add.graphics().setDepth(1);
    this.placedGraphics = this.add.graphics().setDepth(2);

    this.previewBox = this.add.rectangle(0, 0, 10, 10).setDepth(4).setVisible(false);
    this.hintBox = this.add.rectangle(0, 0, 10, 10).setDepth(4).setVisible(false);
    this.cursorBox = this.add.rectangle(0, 0, 10, 10).setDepth(4).setVisible(false);
    this.anchorBox = this.add.rectangle(0, 0, 10, 10).setDepth(4).setVisible(false);
    this.eraseBox = this.add.rectangle(0, 0, 10, 10).setDepth(4).setVisible(false);
    this.flashBox = this.add.rectangle(0, 0, 10, 10, DANGER, 0.3).setDepth(5).setVisible(false);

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

    this.rebuildClues();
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
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "act")) this.padSet();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "erase")) this.toggleErase();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "clear")) this.clearBoard();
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

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) return;
    this.clearTransient();
    this.renderBoard();
  }

  clearBoard(): void {
    if (this.isFrozen()) return;
    if (!this.session.clear()) return;
    this.clearTransient();
    this.renderBoard();
  }

  toggleErase(): void {
    if (this.isFrozen()) return;
    this.eraseMode = !this.eraseMode;
    this.cancelDraw();
    this.eraseHover = null;
    this.toast(this.eraseMode ? "Erase mode: tap one of your boxes." : "Erase mode off.");
    this.updateFx();
  }

  toggleSolution(): void {
    this.showSolution = !this.showSolution;
    this.renderGhost();
    this.toast(this.showSolution ? "Solution overlay on." : "Solution overlay off.");
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const rect = this.session.hint();
    if (!rect) return;
    this.hint = rect;
    this.updateFx();
  }

  stepCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.stepCheat()) return;
    this.hint = null;
    this.renderBoard();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.renderBoard();
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.session.skip();
    this.rebuild();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor(-1, 0));
    keyboard?.on("keydown-DOWN", () => this.moveCursor(1, 0));
    keyboard?.on("keydown-LEFT", () => this.moveCursor(0, -1));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor(0, 1));
    keyboard?.on("keydown-W", () => this.moveCursor(-1, 0));
    keyboard?.on("keydown-S", () => this.moveCursor(1, 0));
    keyboard?.on("keydown-A", () => this.moveCursor(0, -1));
    keyboard?.on("keydown-D", () => this.moveCursor(0, 1));
    keyboard?.on("keydown-ENTER", () => this.padSet());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.padSet();
    });
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-B", () => this.clearBoard());
    keyboard?.on("keydown-X", () => this.toggleErase());
    keyboard?.on("keydown-I", () => this.hintCheat());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 16;
    const { w, h } = this.session.level;
    const cell = Math.max(
      16,
      Math.min((width - margin * 2) / w, (height - margin * 2) / h, 72),
    );
    const boardW = cell * w;
    const boardH = cell * h;
    this.origin = {
      left: Math.floor((width - boardW) / 2),
      top: Math.floor((height - boardH) / 2),
      cell,
    };
    this.drawGrid();
    this.positionClues();
    this.renderPlaced();
    this.renderGhost();
    this.updateFx();
    this.positionToast();
  }

  private drawGrid(): void {
    const graphics = this.gridGraphics;
    if (!graphics) return;
    const { left, top, cell } = this.origin;
    const { w, h } = this.session.level;
    graphics.clear();
    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(left - 8, top - 8, w * cell + 16, h * cell + 16, 14);
    graphics.lineStyle(1.5, EDGE, 0.9);
    graphics.strokeRoundedRect(left - 8, top - 8, w * cell + 16, h * cell + 16, 14);
    graphics.lineStyle(1, EDGE, 0.55);
    for (let col = 1; col < w; col += 1) {
      graphics.lineBetween(left + col * cell, top, left + col * cell, top + h * cell);
    }
    for (let row = 1; row < h; row += 1) {
      graphics.lineBetween(left, top + row * cell, left + w * cell, top + row * cell);
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private rebuild(): void {
    this.clearTransient();
    this.eraseMode = false;
    this.eraseHover = null;
    this.showSolution = false;
    this.cursor = {
      r: Math.floor(this.session.level.h / 2),
      c: Math.floor(this.session.level.w / 2),
    };
    this.cursorVisible = false;
    this.rebuildClues();
    this.layout();
    this.updateHud();
  }

  private clearTransient(): void {
    this.pending = null;
    this.dragAnchor = null;
    this.dragging = false;
    this.preview = null;
    this.hint = null;
  }

  private rebuildClues(): void {
    for (const text of this.clueTexts) text.destroy();
    this.clueTexts.length = 0;
    for (const clue of this.session.level.clues) {
      const text = this.add
        .text(0, 0, String(clue.n), {
          fontFamily: "monospace",
          fontSize: "18px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0.5)
        .setDepth(3);
      this.clueTexts.push(text);
    }
  }

  private positionClues(): void {
    const { left, top, cell } = this.origin;
    this.session.level.clues.forEach((clue, index) => {
      const text = this.clueTexts[index];
      if (!text) return;
      text.setPosition(left + (clue.c + 0.5) * cell, top + (clue.r + 0.5) * cell);
      text.setFontSize(Math.max(10, Math.round(cell * 0.42)));
      const covering = this.session.placed.find((rect) => clueInRect(clue, rect));
      text.setColor(covering ? (this.isSolutionRect(covering) ? SUCCESS_TEXT : WARNING_TEXT) : TEXT);
    });
  }

  private isSolutionRect(rect: Rect): boolean {
    return this.session.level.solution.some((solution) => sameRect(solution, rect));
  }

  private renderBoard(): void {
    this.renderPlaced();
    this.renderGhost();
    this.updateFx();
    this.updateHud();
  }

  private renderPlaced(): void {
    const graphics = this.placedGraphics;
    if (!graphics) return;
    const { left, top, cell } = this.origin;
    graphics.clear();
    for (const rect of this.session.placed) {
      const color = this.isSolutionRect(rect) ? SUCCESS : WARNING;
      const x = left + rect.x * cell + 2;
      const y = top + rect.y * cell + 2;
      const w = rect.w * cell - 4;
      const h = rect.h * cell - 4;
      graphics.fillStyle(color, 0.16);
      graphics.fillRoundedRect(x, y, w, h, 8);
      graphics.lineStyle(2, color, 0.95);
      graphics.strokeRoundedRect(x, y, w, h, 8);
    }
    this.positionClues();
  }

  private renderGhost(): void {
    const graphics = this.ghostGraphics;
    if (!graphics) return;
    graphics.clear();
    if (!this.showSolution) return;
    const { left, top, cell } = this.origin;
    for (const rect of this.session.level.solution) {
      if (this.session.placed.some((placed) => sameRect(placed, rect))) continue;
      graphics.lineStyle(1.5, MUTED, 0.55);
      graphics.strokeRoundedRect(
        left + rect.x * cell + 4,
        top + rect.y * cell + 4,
        rect.w * cell - 8,
        rect.h * cell - 8,
        6,
      );
    }
  }

  private updateFx(): void {
    const state = this.session.state;
    const { left, top, cell } = this.origin;

    const place = (box: Phaser.GameObjects.Rectangle | null, rect: Rect, pad: number): void => {
      if (!box) return;
      box.setPosition(
        left + (rect.x + rect.w / 2) * cell,
        top + (rect.y + rect.h / 2) * cell,
      );
      box.setSize(Math.max(2, rect.w * cell - pad * 2), Math.max(2, rect.h * cell - pad * 2));
    };

    if (this.preview) {
      const check = validateRect(state, this.preview);
      const color = check.ok ? ACCENT : DANGER;
      place(this.previewBox, this.preview, 2);
      this.previewBox?.setFillStyle(color, 0.14).setStrokeStyle(2.5, color, 1).setVisible(true);
    } else {
      this.previewBox?.setVisible(false);
    }

    if (this.hint) {
      place(this.hintBox, this.hint, 3);
      this.hintBox?.setFillStyle(SUCCESS, 0.08).setStrokeStyle(2.5, SUCCESS, 1).setVisible(true);
    } else {
      this.hintBox?.setVisible(false);
    }

    if (this.eraseHover) {
      place(this.eraseBox, this.eraseHover, 2);
      this.eraseBox?.setFillStyle(DANGER, 0.1).setStrokeStyle(2.5, DANGER, 1).setVisible(true);
    } else {
      this.eraseBox?.setVisible(false);
    }

    if (this.pending) {
      place(this.anchorBox, { x: this.pending.c, y: this.pending.r, w: 1, h: 1 }, 3);
      this.anchorBox?.setFillStyle(ACCENT, 0.08).setStrokeStyle(2, ACCENT, 1).setVisible(true);
    } else {
      this.anchorBox?.setVisible(false);
    }

    if (this.cursorVisible && !this.isFrozen()) {
      place(this.cursorBox, { x: this.cursor.c, y: this.cursor.r, w: 1, h: 1 }, 3);
      this.cursorBox?.setFillStyle(0x000000, 0).setStrokeStyle(2, MUTED, 1).setVisible(true);
    } else {
      this.cursorBox?.setVisible(false);
    }
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    this.cursorVisible = false;
    if (pointer.rightButtonDown()) {
      this.cancelDraw();
      return;
    }
    if (this.eraseMode) {
      this.session.removeAt(cell);
      this.renderBoard();
      return;
    }
    if (this.pending) {
      this.tapCell(cell);
      return;
    }
    this.dragAnchor = cell;
    this.dragging = false;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellFromPointer(pointer);
    if (this.eraseMode) {
      const previous = this.eraseHover;
      this.eraseHover = null;
      if (cell) {
        const rect = this.session.placed.find(
          (placed) =>
            cell.r >= placed.y &&
            cell.r < placed.y + placed.h &&
            cell.c >= placed.x &&
            cell.c < placed.x + placed.w,
        );
        if (rect) this.eraseHover = rect;
      }
      if (previous !== this.eraseHover) this.updateFx();
      return;
    }
    if (!cell) return;
    if (this.dragAnchor) {
      if (cell.r !== this.dragAnchor.r || cell.c !== this.dragAnchor.c) this.dragging = true;
      if (this.dragging) {
        this.preview = this.normalizedRect(this.dragAnchor, cell);
        this.updateFx();
      }
    } else if (this.pending && !(this.pending.r === cell.r && this.pending.c === cell.c)) {
      this.preview = this.normalizedRect(this.pending, cell);
      this.updateFx();
    }
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const anchor = this.dragAnchor;
    if (!anchor) return;
    const cell = this.cellFromPointer(pointer);
    this.dragAnchor = null;
    if (cell && this.dragging && (cell.r !== anchor.r || cell.c !== anchor.c)) {
      this.dragging = false;
      this.preview = null;
      this.tryPlace(this.normalizedRect(anchor, cell));
    } else if (cell && cell.r === anchor.r && cell.c === anchor.c) {
      this.pending = anchor;
      this.preview = { x: anchor.c, y: anchor.r, w: 1, h: 1 };
      this.updateFx();
    } else {
      this.dragging = false;
      this.preview = null;
      this.updateFx();
    }
  }

  private onPointerCancel(): void {
    this.dragAnchor = null;
    this.dragging = false;
    this.eraseHover = null;
    if (!this.pending) this.preview = null;
    this.updateFx();
  }

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    const { w, h } = this.session.level;
    const c = Math.floor((pointer.x - left) / cell);
    const r = Math.floor((pointer.y - top) / cell);
    if (c < 0 || c >= w || r < 0 || r >= h) return null;
    return { r, c };
  }

  private normalizedRect(a: Cell, b: Cell): Rect {
    return {
      x: Math.min(a.c, b.c),
      y: Math.min(a.r, b.r),
      w: Math.abs(a.c - b.c) + 1,
      h: Math.abs(a.r - b.r) + 1,
    };
  }

  private tapCell(cell: Cell): void {
    if (this.eraseMode) {
      this.session.removeAt(cell);
      this.renderBoard();
      return;
    }
    if (this.pending) {
      const anchor = this.pending;
      this.pending = null;
      if (anchor.r === cell.r && anchor.c === cell.c) {
        this.preview = null;
        this.updateFx();
        return;
      }
      this.preview = null;
      this.tryPlace(this.normalizedRect(anchor, cell));
    } else {
      this.pending = cell;
      this.preview = { x: cell.c, y: cell.r, w: 1, h: 1 };
      this.updateFx();
    }
  }

  private tryPlace(rect: Rect): void {
    if (this.isFrozen()) return;
    const check = validateRect(this.session.state, rect);
    if (!check.ok) {
      this.flash(rect);
      this.toast(check.reason);
      this.updateFx();
      return;
    }
    this.pending = null;
    this.preview = null;
    this.hint = null;
    this.session.place(rect);
    this.renderBoard();
  }

  private cancelDraw(): void {
    this.pending = null;
    this.dragAnchor = null;
    this.dragging = false;
    this.preview = null;
    this.updateFx();
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    this.cursor = {
      r: Math.max(0, Math.min(this.session.level.h - 1, this.cursor.r + dr)),
      c: Math.max(0, Math.min(this.session.level.w - 1, this.cursor.c + dc)),
    };
    if (this.pending) {
      if (this.pending.r === this.cursor.r && this.pending.c === this.cursor.c) {
        this.preview = { x: this.cursor.c, y: this.cursor.r, w: 1, h: 1 };
      } else {
        this.preview = this.normalizedRect(this.pending, this.cursor);
      }
    }
    this.updateFx();
  }

  private padSet(): void {
    if (this.isFrozen()) return;
    this.cursorVisible = true;
    this.tapCell(this.cursor);
  }

  private flash(rect: Rect): void {
    const box = this.flashBox;
    if (!box) return;
    const { left, top, cell } = this.origin;
    this.tweens.killTweensOf(box);
    box.setPosition(
      left + (rect.x + rect.w / 2) * cell,
      top + (rect.y + rect.h / 2) * cell,
    );
    box.setSize(rect.w * cell - 4, rect.h * cell - 4);
    box.setAlpha(1).setVisible(true);
    this.tweens.add({
      targets: box,
      alpha: 0,
      duration: 500,
      onComplete: () => box.setVisible(false),
    });
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("size", `${session.level.w}\u00d7${session.level.h}`);
    this.shell.setChip("boxes", `${session.placed.length}/${session.totalRects}`);
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", session.best ? String(session.best.score) : "\u2014");
    this.shell.setChip("time", formatTime(session.timeSec));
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
    const boardBottom = top + this.session.level.h * cell;
    this.toastText?.setPosition(
      this.scale.width / 2,
      Math.min(this.scale.height - 16, boardBottom + 26),
    );
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const campaignNote =
        level === CAMPAIGN_LEVELS ? " Level 100 cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} \u00b7 ${result.moves} moves \u00b7 ${result.hintsUsed} hints \u00b7 ` +
          `${formatTime(result.timeSec)} \u00b7 score ${result.score}.${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }
}
