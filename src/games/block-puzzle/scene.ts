/*
 * Phaser view for block-puzzle. All rules live in logic.ts/session.ts; this
 * file draws the 8x8 board and tray and turns pointer/keyboard/pad input into
 * session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BOARD_SIZE,
  type Cell,
  type PieceColor,
  canPlace,
  cellsFor,
  pieceById,
  pieceSize,
} from "./logic";
import { BlockPuzzleSession, formatTime, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const CELL_FILL = 0x232b38;
const HINT = tokenColor("color-warning", "dark") ?? 0xfacc15;
const SELECT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const MUTED = tokenValue("color-text-muted", "dark");

const PIECE_FILL: Record<PieceColor, number> = {
  green: 0x4ade80,
  red: 0xf87171,
  blue: 0x60a5fa,
  yellow: 0xfacc15,
};
const PIECE_DARK: Record<PieceColor, number> = {
  green: 0x16a34a,
  red: 0xdc2626,
  blue: 0x2563eb,
  yellow: 0xca8a04,
};
const PIECE_EDGE: Record<PieceColor, number> = {
  green: 0x166534,
  red: 0x991b1b,
  blue: 0x1e40af,
  yellow: 0x854d0e,
};

interface PieceVisualOptions {
  locked?: boolean;
  selected?: boolean;
  patterns?: boolean;
  onCell?: (dr: number, dc: number, pointer: Phaser.Input.Pointer) => void;
}

interface PendingDrag {
  id: string;
  from: "tray" | "board";
  offsetR: number;
  offsetC: number;
  startX: number;
  startY: number;
  pointerId: number;
}

interface ActiveDrag extends PendingDrag {
  rot: number;
  flip: number;
  cells: Cell[];
  float: Phaser.GameObjects.Container;
  targetRow: number;
  targetCol: number;
  valid: boolean;
}

interface TraySlot {
  x: number;
  y: number;
  cell: number;
  size: number;
}

export interface BlockPuzzleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for block-puzzle. */
export class BlockPuzzleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPuzzleSceneHooks;
  private readonly session: BlockPuzzleSession;

  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private trayPanel: Phaser.GameObjects.Graphics | null = null;
  private hintGraphics: Phaser.GameObjects.Graphics | null = null;
  private ghostGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly cellRects: Phaser.GameObjects.Rectangle[] = [];
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private floatLayer: Phaser.GameObjects.Container | null = null;
  private trayTitle: Phaser.GameObjects.Text | null = null;
  private trayCountText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private boardLeft = 0;
  private boardTop = 0;
  private boardCell = 40;
  private trayLeft = 0;
  private trayTop = 0;
  private trayWidth = 0;
  private trayHeight = 0;
  private wide = false;

  private selectedId: string | null = null;
  private pending: PendingDrag | null = null;
  private drag: ActiveDrag | null = null;
  private lastTap: { id: string; at: number } | null = null;
  private colorBlind = false;

  constructor(shell: GameShell, hooks: BlockPuzzleSceneHooks) {
    super("block-puzzle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPuzzleSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.boardPanel = this.add.graphics().setDepth(0);
    this.trayPanel = this.add.graphics().setDepth(0);

    for (let index = 0; index < BOARD_SIZE * BOARD_SIZE; index += 1) {
      const rect = this.add
        .rectangle(0, 0, 10, 10, CELL_FILL)
        .setStrokeStyle(1, EDGE, 0.55)
        .setDepth(1);
      this.cellRects.push(rect);
    }

    this.hintGraphics = this.add.graphics().setDepth(2);
    this.piecesLayer = this.add.container(0, 0).setDepth(3);
    this.ghostGraphics = this.add.graphics().setDepth(4);
    this.trayLayer = this.add.container(0, 0).setDepth(5);
    this.floatLayer = this.add.container(0, 0).setDepth(10);

    this.trayTitle = this.add
      .text(0, 0, "PIECES", { fontFamily: "monospace", fontStyle: "bold", fontSize: "12px", color: MUTED })
      .setDepth(6);
    this.trayCountText = this.add
      .text(0, 0, "0 left", { fontFamily: "monospace", fontStyle: "bold", fontSize: "12px", color: MUTED })
      .setOrigin(1, 0)
      .setDepth(6);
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
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected();
    if (this.shell.consumePress(0, "flip")) this.flipSelected();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  goHome(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.load(1);
    this.renderAll();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  rotateSelected(): void {
    const id = this.selectedId;
    if (!id || this.isFrozen()) return;
    if (!this.session.rotatePiece(id)) this.toast("Cannot rotate here");
    this.renderAll();
    this.updateHud();
  }

  flipSelected(): void {
    const id = this.selectedId;
    if (!id || this.isFrozen()) return;
    if (!this.session.flipPiece(id)) this.toast("Cannot flip here");
    this.renderAll();
    this.updateHud();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) return;
    this.selectedId = null;
    this.renderAll();
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen()) return;
    if (!this.session.hint(this.selectedId)) return;
    this.renderAll();
    this.updateHud();
  }

  revealCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.revealCheat(this.selectedId)) return;
    this.renderAll();
    this.updateHud();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.renderAll();
    this.updateHud();
  }

  toggleColorBlind(): void {
    this.colorBlind = !this.colorBlind;
    this.renderAll();
    this.toast(this.colorBlind ? "Color-blind patterns on" : "Color-blind patterns off");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-R", () => this.rotateSelected());
    keyboard?.on("keydown-F", () => this.flipSelected());
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-Z", (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.undo();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
    this.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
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
    const pad = 10;
    const wide = width >= 620 && width > height * 1.02;
    this.wide = wide;

    const trayWidth = wide ? Math.max(180, Math.min(300, width * 0.3)) : Math.max(160, width - pad * 2);
    const trayHeight = wide ? Math.max(180, height - pad * 2) : Math.max(110, Math.min(230, height * 0.3));
    const boardAreaW = wide ? width - trayWidth - pad * 3 : width - pad * 2;
    const boardAreaH = wide ? height - pad * 2 : height - trayHeight - pad * 3;
    const boardSize = Math.max(120, Math.min(boardAreaW, boardAreaH, 620));

    this.boardCell = boardSize / BOARD_SIZE;
    this.boardLeft = wide ? pad + (boardAreaW - boardSize) / 2 : (width - boardSize) / 2;
    this.boardTop = pad + Math.max(0, (boardAreaH - boardSize) / 2);

    this.trayLeft = wide ? width - pad - trayWidth : pad;
    this.trayTop = wide ? pad : height - pad - trayHeight;
    this.trayWidth = trayWidth;
    this.trayHeight = trayHeight;

    this.boardPanel?.clear();
    if (this.boardPanel) {
      this.boardPanel.fillStyle(PANEL, 1);
      this.boardPanel.fillRoundedRect(this.boardLeft - 6, this.boardTop - 6, boardSize + 12, boardSize + 12, 12);
      this.boardPanel.lineStyle(1, EDGE, 0.8);
      this.boardPanel.strokeRoundedRect(this.boardLeft - 6, this.boardTop - 6, boardSize + 12, boardSize + 12, 12);
    }
    this.trayPanel?.clear();
    if (this.trayPanel) {
      this.trayPanel.fillStyle(PANEL, 1);
      this.trayPanel.fillRoundedRect(this.trayLeft, this.trayTop, trayWidth, trayHeight, 12);
      this.trayPanel.lineStyle(1, EDGE, 0.8);
      this.trayPanel.strokeRoundedRect(this.trayLeft, this.trayTop, trayWidth, trayHeight, 12);
    }

    for (let index = 0; index < this.cellRects.length; index += 1) {
      const rect = this.cellRects[index];
      if (!rect) continue;
      const row = Math.floor(index / BOARD_SIZE);
      const col = index % BOARD_SIZE;
      rect.setPosition(
        this.boardLeft + (col + 0.5) * this.boardCell,
        this.boardTop + (row + 0.5) * this.boardCell,
      );
      rect.setSize(Math.max(4, this.boardCell - 3), Math.max(4, this.boardCell - 3));
    }

    this.trayTitle?.setPosition(this.trayLeft + 12, this.trayTop + 8);
    this.trayCountText?.setPosition(this.trayLeft + trayWidth - 12, this.trayTop + 8);
    this.positionToast();
    this.renderAll();
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.renderPieces();
    this.renderTray();
    this.drawHints();
  }

  private renderPieces(): void {
    this.piecesLayer?.removeAll(true);
    if (!this.piecesLayer) return;
    for (const [id, placed] of Object.entries(this.session.state.placed)) {
      const container = this.add.container(
        this.boardLeft + placed.x * this.boardCell,
        this.boardTop + placed.y * this.boardCell,
      );
      this.buildPiece(container, id, placed.rot, placed.flip, this.boardCell, 0, 0, {
        locked: placed.locked,
        selected: this.selectedId === id,
        patterns: this.colorBlind,
        onCell: placed.locked
          ? undefined
          : (dr, dc, pointer) => this.pointerDown(id, "board", dr, dc, pointer),
      });
      this.piecesLayer.add(container);
    }
  }

  private renderTray(): void {
    this.trayLayer?.removeAll(true);
    if (!this.trayLayer) return;
    const ids = Object.keys(this.session.state.tray);
    this.trayCountText?.setText(`${ids.length} left`);
    const slots = this.traySlots(ids.length);
    ids.forEach((id, index) => {
      const tray = this.session.state.tray[id];
      const slot = slots[index];
      if (!tray || !slot || !this.trayLayer) return;
      if (this.selectedId === id) {
        const halo = this.add
          .rectangle(slot.x + slot.size / 2, slot.y + slot.size / 2, slot.size - 2, slot.size - 2, 0x000000, 0)
          .setStrokeStyle(2, SELECT);
        this.trayLayer.add(halo);
      }
      const container = this.add.container(slot.x, slot.y);
      const { rows, cols } = pieceSize(cellsFor(id, tray.rot, tray.flip));
      const originX = (slot.size - cols * slot.cell) / 2;
      const originY = (slot.size - rows * slot.cell) / 2;
      this.buildPiece(container, id, tray.rot, tray.flip, slot.cell, originX, originY, {
        selected: this.selectedId === id,
        patterns: this.colorBlind,
        onCell: (dr, dc, pointer) => this.pointerDown(id, "tray", dr, dc, pointer),
      });
      this.trayLayer.add(container);
    });
  }

  private traySlots(count: number): TraySlot[] {
    const pad = 8;
    const header = 28;
    const availableW = Math.max(40, this.trayWidth - pad * 2);
    const availableH = Math.max(40, this.trayHeight - header - pad * 2);
    let cell = this.wide ? 22 : 18;
    let size = cell * 4 + 4;
    let cols = Math.max(1, Math.floor(availableW / size));
    let rows = Math.ceil(Math.max(1, count) / cols);
    while (cell > 7 && rows * size > availableH) {
      cell -= 1;
      size = cell * 4 + 4;
      cols = Math.max(1, Math.floor(availableW / size));
      rows = Math.ceil(Math.max(1, count) / cols);
    }
    const totalW = Math.min(cols, Math.max(1, count)) * size;
    const totalH = rows * size;
    const startX = this.trayLeft + pad + (availableW - totalW) / 2;
    const startY = this.trayTop + header + pad + Math.max(0, (availableH - totalH) / 2);
    const slots: TraySlot[] = [];
    for (let index = 0; index < count; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      slots.push({ x: startX + col * size, y: startY + row * size, cell, size });
    }
    return slots;
  }

  private buildPiece(
    container: Phaser.GameObjects.Container,
    id: string,
    rot: number,
    flip: number,
    cell: number,
    originX: number,
    originY: number,
    options: PieceVisualOptions,
  ): void {
    const piece = pieceById(id);
    const cells = cellsFor(id, rot, flip);
    const fill = PIECE_FILL[piece.color];
    const dark = PIECE_DARK[piece.color];
    const edge = PIECE_EDGE[piece.color];
    const size = Math.max(3, cell - 2);

    for (const [dr, dc] of cells) {
      const cx = originX + dc * cell + cell / 2;
      const cy = originY + dr * cell + cell / 2;
      const rect = this.add
        .rectangle(cx, cy, size, size, fill)
        .setStrokeStyle(options.locked ? 2 : 1, options.locked ? dark : edge);
      if (options.selected) rect.setStrokeStyle(3, SELECT);
      container.add(rect);
      const shine = this.add.rectangle(cx, cy - size * 0.18, size * 0.6, Math.max(1, size * 0.16), 0xffffff, 0.28);
      container.add(shine);
      if (options.onCell) {
        const onCell = options.onCell;
        rect.setInteractive({ useHandCursor: true }).on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          onCell(dr, dc, pointer);
        });
      }
    }

    if (!options.patterns) return;
    for (const [dr, dc] of cells) {
      const cx = originX + dc * cell + cell / 2;
      const cy = originY + dr * cell + cell / 2;
      const mark = Math.max(1.5, cell * 0.14);
      if (piece.color === "green") {
        container.add(this.add.circle(cx, cy, mark, 0xffffff, 0.85));
      } else if (piece.color === "red") {
        container.add(this.add.rectangle(cx, cy, mark * 1.7, mark * 1.7, 0xffffff, 0.85).setAngle(45));
      } else if (piece.color === "blue") {
        container.add(
          this.add.circle(cx, cy, mark, 0xffffff, 0).setStrokeStyle(Math.max(1, cell * 0.05), 0xffffff, 0.85),
        );
      } else {
        container.add(this.add.rectangle(cx, cy, mark * 1.7, mark * 1.7, 0xffffff, 0.85));
      }
    }
  }

  private drawHints(): void {
    this.hintGraphics?.clear();
    if (!this.hintGraphics) return;
    for (const [row, col] of this.session.hintCells) {
      if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) continue;
      this.hintGraphics.fillStyle(HINT, 0.45);
      this.hintGraphics.fillRoundedRect(
        this.boardLeft + col * this.boardCell + 1,
        this.boardTop + row * this.boardCell + 1,
        this.boardCell - 2,
        this.boardCell - 2,
        4,
      );
    }
  }

  /* ---------------------------------- input ---------------------------------- */

  private pointerDown(
    id: string,
    from: "tray" | "board",
    dr: number,
    dc: number,
    pointer: Phaser.Input.Pointer,
  ): void {
    if (this.isFrozen()) return;
    this.pending = {
      id,
      from,
      offsetR: dr,
      offsetC: dc,
      startX: pointer.x,
      startY: pointer.y,
      pointerId: pointer.id,
    };
  }

  private pointerMove(pointer: Phaser.Input.Pointer): void {
    const pending = this.pending;
    if (!pending || pointer.id !== pending.pointerId) return;
    if (!this.drag) {
      const dx = pointer.x - pending.startX;
      const dy = pointer.y - pending.startY;
      if (dx * dx + dy * dy < 36) return;
      this.startDrag();
    }
    if (this.drag) this.updateDrag(pointer);
  }

  private startDrag(): void {
    const pending = this.pending;
    if (!pending) return;
    const source =
      pending.from === "board" ? this.session.state.placed[pending.id] : this.session.state.tray[pending.id];
    if (!source) {
      this.pending = null;
      return;
    }
    const rot = source.rot;
    const flip = source.flip;
    if (pending.from === "board" && !this.session.pickUp(pending.id)) {
      this.pending = null;
      return;
    }
    const float = this.add.container(0, 0);
    this.buildPiece(float, pending.id, rot, flip, this.boardCell, 0, 0, { patterns: this.colorBlind });
    float.setAlpha(0.88);
    this.floatLayer?.add(float);
    this.drag = {
      ...pending,
      rot,
      flip,
      cells: cellsFor(pending.id, rot, flip),
      float,
      targetRow: -1,
      targetCol: -1,
      valid: false,
    };
    this.renderAll();
  }

  private updateDrag(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag) return;
    const cell = this.boardCell;
    drag.float.setPosition(
      pointer.x - (drag.offsetC + 0.5) * cell,
      pointer.y - (drag.offsetR + 0.5) * cell,
    );
    const col = Math.floor((pointer.x - this.boardLeft) / cell) - drag.offsetC;
    const row = Math.floor((pointer.y - this.boardTop) / cell) - drag.offsetR;
    drag.targetRow = row;
    drag.targetCol = col;
    drag.valid = canPlace(this.session.state.board, drag.cells, row, col);
    this.drawGhost(drag);
  }

  private drawGhost(drag: ActiveDrag): void {
    this.ghostGraphics?.clear();
    if (!this.ghostGraphics) return;
    for (const [dr, dc] of drag.cells) {
      const row = drag.targetRow + dr;
      const col = drag.targetCol + dc;
      if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) continue;
      this.ghostGraphics.fillStyle(drag.valid ? 0x4ade80 : 0xf87171, 0.45);
      this.ghostGraphics.fillRoundedRect(
        this.boardLeft + col * this.boardCell + 1,
        this.boardTop + row * this.boardCell + 1,
        this.boardCell - 2,
        this.boardCell - 2,
        4,
      );
    }
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const pending = this.pending;
    if (!pending || pointer.id !== pending.pointerId) return;
    const drag = this.drag;
    this.pending = null;
    this.drag = null;
    if (drag) {
      drag.float.destroy();
      this.ghostGraphics?.clear();
      if (drag.valid) {
        if (this.session.place(drag.id, drag.rot, drag.flip, drag.targetRow, drag.targetCol)) {
          this.selectedId = drag.id;
        }
      }
      this.renderAll();
      this.updateHud();
      return;
    }
    this.handleTap(pending.id);
  }

  private handleTap(id: string): void {
    const now = this.time.now;
    if (this.lastTap && this.lastTap.id === id && now - this.lastTap.at < 320) {
      this.lastTap = null;
      this.selectedId = id;
      this.flipSelected();
      return;
    }
    this.lastTap = { id, at: now };
    this.selectedId = this.selectedId === id ? null : id;
    this.renderAll();
  }

  private cancelDrag(): void {
    this.drag?.float.destroy();
    this.drag = null;
    this.pending = null;
    this.ghostGraphics?.clear();
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("tier", session.level.tier);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("hints", String(session.remainingHints));
    this.shell.setChip("left", String(session.trayCount));
  }

  private toast(message: string): void {
    if (!this.toastText) return;
    this.toastTimer?.remove(false);
    if (!message) {
      this.toastText.setVisible(false);
      this.toastTimer = null;
      return;
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    const y = this.wide ? this.scale.height - 14 : this.trayTop - 12;
    this.toastText?.setPosition(this.scale.width / 2, y);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const stars = "★".repeat(result.stars) + "☆".repeat(Math.max(0, 3 - result.stars));
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const note = result.cheated
        ? "Cheat run - progress was not saved."
        : level === CAMPAIGN_LEVELS
          ? "Level 100 cleared - endless mode unlocked."
          : "";
      this.shell.showDialog("result", {
        title,
        body:
          `${stars}  Level ${level} - ${result.moves} moves - ${result.hintsUsed} hints - ` +
          `${formatTime(result.timeSec)} - score ${result.score}. ${note}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: level === CAMPAIGN_LEVELS ? "Start endless" : "Next level", variant: "primary", onClick: () => this.nextLevel() },
          { label: "Level 1", onClick: () => this.goHome() },
        ],
      });
    });
  }
}
