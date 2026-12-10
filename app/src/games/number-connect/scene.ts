/*
 * Phaser view for Number Connect. All rules live in logic.ts/session.ts; this
 * file draws the 6x6 board and turns pointer/keyboard/pad input into actions.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type Cell, type Pair, SIZE, adjacent, pathValid, sameCell } from "./logic";
import { NumberConnectSession, type RoundResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const MUTED = tokenColor("color-text-muted", "dark") ?? 0x94a3b8;

/* Legacy tile palette from Gaming/number-connect.js. */
const TILE_COLORS: Record<number, number> = {
  2: 0xffffff,
  4: 0xf8fafc,
  8: 0xf1f5f9,
  16: 0xe2e8f0,
  32: 0xccfbf1,
  64: 0x99f6e4,
  128: 0x5eead4,
  256: 0x2dd4bf,
  512: 0x14b8a6,
  1024: 0x0d9488,
  2048: 0x0f766e,
  4096: 0x115e59,
  8192: 0x134e4a,
};
const TILE_FALLBACK = 0x134e4a;
const DARK_TEXT = "#0f172a";

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

interface TileNode {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

export interface NumberConnectSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Number Connect; rules and campaign state live elsewhere. */
export class NumberConnectScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NumberConnectSceneHooks;
  private readonly session: NumberConnectSession;

  private boardBg: Phaser.GameObjects.Rectangle | null = null;
  private overlay: Phaser.GameObjects.Graphics | null = null;
  private badge: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private noteTimer: Phaser.Time.TimerEvent | null = null;
  private readonly tiles: TileNode[] = [];
  private origin: BoardOrigin = { left: 0, top: 0, cell: 64 };

  private cursor: Cell = { r: 0, c: 0 };
  private selection: Cell[] = [];
  private hint: Pair | null = null;
  private dragging = false;
  private gesture: "new" | "extend" | "confirmLast" | "" = "";
  private downCell: Cell | null = null;
  private dragMoved = false;

  constructor(shell: GameShell, hooks: NumberConnectSceneHooks) {
    super("number-connect");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NumberConnectSession({
      onHud: () => this.updateHud(),
      onRound: (result) => this.handleRound(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.rectangle(0, 0, 10, 10, PANEL).setStrokeStyle(1, EDGE);
    this.buildTiles();
    this.overlay = this.add.graphics().setDepth(2);
    this.badge = this.add
      .text(0, 0, "\u00d72", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: "#0f766e" })
      .setOrigin(0.5)
      .setDepth(3)
      .setVisible(false);
    this.noteText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(4)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.noteTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.renderAll();
  }

  update(): void {
    const directions: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dr, dc);
    }
    if (this.shell.consumePress(0, "pick")) this.pickAtCursor();
    if (this.shell.consumePress(0, "merge")) this.submitMerge();
    if (this.shell.consumePress(0, "undo")) this.undoSelection();
    if (this.shell.consumePress(0, "clear")) this.clearSelection();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetSelection();
    this.renderAll();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetSelection();
    this.renderAll();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const pair = this.session.hint();
    if (!pair) {
      this.note("No merge available - try New board.");
      return;
    }
    this.hint = pair;
    this.renderOverlay();
    this.note("Hint: merge the highlighted pair");
  }

  bestMoveCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.playBest()) this.note("No merge available - try New board.");
    this.afterBoardAction();
  }

  doubleCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.doubleAt(this.cursor)) this.note("Nothing to double there.");
    this.afterBoardAction();
  }

  scoreCheat(): void {
    if (this.isFrozen()) return;
    this.session.addScore(500);
    this.updateHud();
    this.note("Cheat: +500 score");
  }

  targetCheat(): void {
    if (this.isFrozen()) return;
    this.hint = null;
    if (!this.session.placeTarget(this.cursor)) this.note("Pick an empty board cell first.");
    this.afterBoardAction();
  }

  reshuffleCheat(): void {
    if (this.isFrozen()) return;
    this.session.reshuffle();
    this.resetSelection();
    this.renderAll();
    this.note("Cheat: fresh solvable board");
  }

  skipCheat(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("result");
    this.session.skip();
    this.resetSelection();
    this.renderAll();
    this.note("Cheat: level skipped");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private resetSelection(): void {
    this.selection = [];
    this.hint = null;
    this.dragging = false;
    this.gesture = "";
    this.downCell = null;
    this.dragMoved = false;
  }

  private afterBoardAction(): void {
    this.selection = [];
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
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
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.pickAtCursor();
    });
    keyboard?.on("keydown-ENTER", () => this.submitMerge());
    keyboard?.on("keydown-BACKSPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.undoSelection();
    });
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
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
    const margin = 12;
    const boardSize = Math.max(160, Math.min(width - margin * 2, height - margin * 2, 620));
    const cell = boardSize / SIZE;
    this.origin = {
      left: width / 2 - boardSize / 2,
      top: height / 2 - boardSize / 2,
      cell,
    };
    this.boardBg?.setPosition(width / 2, height / 2).setSize(boardSize + 14, boardSize + 14);

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const node = this.tileAt(r, c);
        if (!node) continue;
        const center = this.cellCenter(r, c);
        node.rect
          .setPosition(center.x, center.y)
          .setSize(Math.max(8, cell - 6), Math.max(8, cell - 6))
          .setScale(1);
        node.label
          .setPosition(center.x, center.y)
          .setFontSize(Math.max(11, Math.min(30, Math.round(cell * 0.3))))
          .setScale(1);
      }
    }
    this.noteText?.setPosition(width / 2, this.origin.top + boardSize + 18);
    this.renderOverlay();
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return { x: left + (c + 0.5) * cell, y: top + (r + 0.5) * cell };
  }

  private tileAt(r: number, c: number): TileNode | null {
    return this.tiles[r * SIZE + c] ?? null;
  }

  /* -------------------------------- rendering -------------------------------- */

  private buildTiles(): void {
    for (const tile of this.tiles) {
      tile.rect.destroy();
      tile.label.destroy();
    }
    this.tiles.length = 0;
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const rect = this.add.rectangle(0, 0, 10, 10, TILE_COLORS[2] ?? TILE_FALLBACK).setStrokeStyle(1, EDGE);
        const label = this.add
          .text(0, 0, "2", { fontFamily: "monospace", fontSize: "18px", fontStyle: "bold", color: DARK_TEXT })
          .setOrigin(0.5);
        this.tiles.push({ rect, label });
      }
    }
  }

  private renderAll(): void {
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
  }

  private renderTiles(): void {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const node = this.tileAt(r, c);
        if (!node) continue;
        const value = this.session.grid[r]?.[c] ?? 2;
        node.rect.setFillStyle(TILE_COLORS[value] ?? TILE_FALLBACK, 1);
        if (value >= this.session.target) node.rect.setStrokeStyle(2.5, WARNING, 1);
        else node.rect.setStrokeStyle(1, EDGE, 1);
        node.label.setText(String(value));
        node.label.setColor(value >= 256 ? "#ffffff" : DARK_TEXT);
      }
    }
  }

  private renderOverlay(): void {
    const graphics = this.overlay;
    if (!graphics) return;
    graphics.clear();
    const { cell } = this.origin;
    const gap = 4;

    if (this.hint) {
      graphics.lineStyle(2, WARNING, 1);
      for (const point of [this.hint.a, this.hint.b]) {
        const center = this.cellCenter(point.r, point.c);
        graphics.strokeRoundedRect(center.x - cell / 2 + 2, center.y - cell / 2 + 2, cell - 4, cell - 4, 9);
      }
      const from = this.cellCenter(this.hint.a.r, this.hint.a.c);
      const to = this.cellCenter(this.hint.b.r, this.hint.b.c);
      graphics.lineStyle(2, WARNING, 0.7);
      graphics.lineBetween(from.x, from.y, to.x, to.y);
    }

    if (this.selection.length > 0) {
      graphics.fillStyle(ACCENT, 0.16);
      graphics.lineStyle(1.5, ACCENT, 0.55);
      for (const point of this.selection) {
        const center = this.cellCenter(point.r, point.c);
        graphics.fillRoundedRect(center.x - cell / 2 + 2, center.y - cell / 2 + 2, cell - 4, cell - 4, 9);
        graphics.strokeRoundedRect(center.x - cell / 2 + 2, center.y - cell / 2 + 2, cell - 4, cell - 4, 9);
      }
      if (this.selection.length >= 2) {
        graphics.lineStyle(3, ACCENT, 0.85);
        graphics.beginPath();
        this.selection.forEach((point, index) => {
          const center = this.cellCenter(point.r, point.c);
          if (index === 0) graphics.moveTo(center.x, center.y);
          else graphics.lineTo(center.x, center.y);
        });
        graphics.strokePath();
      }
      const last = this.selection[this.selection.length - 1];
      if (last) {
        const center = this.cellCenter(last.r, last.c);
        graphics.lineStyle(2.5, ACCENT, 1);
        graphics.strokeRoundedRect(
          center.x - cell / 2 + gap,
          center.y - cell / 2 + gap,
          cell - gap * 2,
          cell - gap * 2,
          8,
        );
        this.badge?.setPosition(center.x, center.y - cell / 2 + 11).setVisible(this.selection.length >= 2);
      }
    } else {
      this.badge?.setVisible(false);
    }

    const cursorCenter = this.cellCenter(this.cursor.r, this.cursor.c);
    graphics.lineStyle(1.5, MUTED, 0.9);
    graphics.strokeRoundedRect(
      cursorCenter.x - cell / 2 + 1,
      cursorCenter.y - cell / 2 + 1,
      cell - 2,
      cell - 2,
      9,
    );
  }

  private updateHud(): void {
    this.shell.setChip("level", String(this.session.levelIndex));
    this.shell.setChip("target", String(this.session.target));
    this.shell.setChip("round", String(this.session.round));
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip("moves", String(this.session.moves));
    this.shell.setChip("best", String(this.session.bestScore));
  }

  private handleRound(result: RoundResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(350, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const won = result.reason === "target";
      const milestone = won && level === CAMPAIGN_LEVELS;
      const title = won ? (milestone ? "Level 100 complete!" : "Target reached") : "Board frozen";
      const detail = won
        ? milestone
          ? "You cleared the final handcrafted level. Endless mode starts at level 101."
          : `You built the ${result.target} tile.`
        : "No adjacent equal tiles are left. Restart or take the next round.";
      this.shell.showDialog("result", {
        title,
        body: `${detail} Score ${result.score} \u00b7 Moves ${result.moves}.${result.best ? " New best!" : ""}`,
        actions: [
          { label: "View board" },
          { label: "Restart", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private note(message: string): void {
    const text = this.noteText;
    if (!text) return;
    this.noteTimer?.remove(false);
    text.setText(message).setAlpha(1).setVisible(true);
    this.noteTimer = this.time.delayedCall(2200, () => {
      this.noteTimer = null;
      text.setVisible(false);
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const cell = this.cellFromPointer(pointer);
    if (!cell) return;
    this.cursor = { ...cell };
    this.renderOverlay();
    if (this.isFrozen()) return;
    this.press(cell);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    const cell = this.cellFromPointer(pointer);
    if (!cell) {
      this.dragMoved = true;
      return;
    }
    this.moveSelection(cell);
  }

  private onPointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.selection.length >= 2 && !this.isFrozen()) {
      if (this.gesture === "new" || (this.gesture === "confirmLast" && !this.dragMoved)) {
        this.submitMerge();
        return;
      }
    }
    this.renderOverlay();
  }

  private onPointerCancel(): void {
    this.dragging = false;
  }

  private cellFromPointer(pointer: Phaser.Input.Pointer): Cell | null {
    const { left, top, cell } = this.origin;
    if (cell <= 0) return null;
    const c = Math.floor((pointer.x - left) / cell);
    const r = Math.floor((pointer.y - top) / cell);
    if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) return null;
    return { r, c };
  }

  private press(cell: Cell): void {
    const value = this.session.grid[cell.r]?.[cell.c];
    const length = this.selection.length;
    const begin = (gesture: "new" | "extend" | "confirmLast"): void => {
      this.dragging = true;
      this.gesture = gesture;
      this.dragMoved = false;
      this.downCell = { ...cell };
    };

    if (length > 0) {
      const last = this.selection[length - 1];
      if (last && sameCell(last, cell)) {
        begin(length >= 2 ? "confirmLast" : "new");
        return;
      }
      const previous = length >= 2 ? this.selection[length - 2] : null;
      if (previous && sameCell(previous, cell)) {
        this.selection.pop();
        begin("extend");
        this.renderOverlay();
        return;
      }
      if (
        last &&
        value !== undefined &&
        !this.inSelection(cell) &&
        this.session.grid[last.r]?.[last.c] === value &&
        adjacent(last, cell)
      ) {
        this.selection.push({ ...cell });
        begin("extend");
        this.renderOverlay();
        return;
      }
    }

    if (value !== undefined) {
      this.selection = [{ ...cell }];
      begin("new");
    } else {
      this.selection = [];
    }
    this.renderOverlay();
  }

  private moveSelection(cell: Cell): void {
    if (this.selection.length === 0) return;
    if (this.downCell && !sameCell(this.downCell, cell)) this.dragMoved = true;
    const length = this.selection.length;
    const last = this.selection[length - 1];
    if (!last || sameCell(last, cell)) return;
    const previous = length >= 2 ? this.selection[length - 2] : null;
    if (previous && sameCell(previous, cell)) {
      this.selection.pop();
      this.renderOverlay();
      return;
    }
    if (this.inSelection(cell)) return;
    const value = this.session.grid[cell.r]?.[cell.c];
    if (
      value !== undefined &&
      this.session.grid[last.r]?.[last.c] === value &&
      adjacent(last, cell)
    ) {
      this.selection.push({ ...cell });
      this.renderOverlay();
    }
  }

  private inSelection(cell: Cell): boolean {
    return this.selection.some((point) => sameCell(point, cell));
  }

  private submitMerge(): void {
    if (this.isFrozen()) return;
    if (this.selection.length < 2) return;
    if (!pathValid(this.session.grid, this.selection)) return;
    const path = this.selection.map((point) => ({ ...point }));
    this.selection = [];
    this.hint = null;
    const last = path[path.length - 1];
    this.session.merge(path);
    if (last) this.popTile(last);
    this.renderTiles();
    this.renderOverlay();
    this.updateHud();
  }

  private popTile(cell: Cell): void {
    const node = this.tileAt(cell.r, cell.c);
    if (!node) return;
    this.tweens.add({
      targets: [node.rect, node.label],
      scale: { from: 0.8, to: 1 },
      duration: 180,
      ease: "Back.easeOut",
    });
  }

  private clearSelection(): void {
    this.selection = [];
    this.hint = null;
    this.renderOverlay();
  }

  private undoSelection(): void {
    if (this.selection.length === 0) return;
    this.selection.pop();
    this.renderOverlay();
  }

  private moveCursor(dr: number, dc: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.cursor = {
      r: Math.max(0, Math.min(SIZE - 1, this.cursor.r + dr)),
      c: Math.max(0, Math.min(SIZE - 1, this.cursor.c + dc)),
    };
    this.renderOverlay();
  }

  private pickAtCursor(): void {
    if (this.isFrozen()) return;
    const cell = { ...this.cursor };
    if (this.selection.length === 0) {
      this.selection = [cell];
      this.renderOverlay();
      return;
    }
    const last = this.selection[this.selection.length - 1];
    if (!last) return;
    if (sameCell(last, cell)) {
      if (this.selection.length >= 2) this.submitMerge();
      else this.note("Pick a neighbouring equal tile first");
      return;
    }
    const previous = this.selection.length >= 2 ? this.selection[this.selection.length - 2] : null;
    if (previous && sameCell(previous, cell)) {
      this.selection.pop();
      this.renderOverlay();
      return;
    }
    const value = this.session.grid[cell.r]?.[cell.c];
    if (
      value !== undefined &&
      !this.inSelection(cell) &&
      this.session.grid[last.r]?.[last.c] === value &&
      adjacent(last, cell)
    ) {
      this.selection.push(cell);
      this.renderOverlay();
      return;
    }
    this.note("Pick an adjacent tile with the same number");
  }
}
