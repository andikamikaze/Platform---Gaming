/*
 * Phaser view for block-shift. All rules live in logic.ts/session.ts; this
 * file draws the 4x5 tray, the exit zone and the pieces, and turns pointer,
 * keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  type BlockShiftMode,
  type PieceDef,
  CAMPAIGN_LEVEL_COUNT,
  COLS,
  MODES,
  ROWS,
} from "./logic";
import { BlockShiftSession, type BlockShiftResult, formatTime } from "./session";
import { blockShiftCampaign } from "./levels";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const CELL_FILL = 0x1d1638;
const ORANGE = 0xff6b2c;
const PURPLE = 0x7a5af5;
const YELLOW = 0xffd43b;
const HINT = tokenColor("color-warning", "dark") ?? 0xffd43b;
const OK = tokenColor("color-success", "dark") ?? 0x4ade80;
const MUTED = tokenValue("color-text-muted", "dark");

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  width: number;
  height: number;
}

interface DragState {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  cell: number;
  axis: "x" | "y" | null;
  offset: number;
  ranges: { up: number; down: number; left: number; right: number };
  container: Phaser.GameObjects.Container;
  baseX: number;
  baseY: number;
  moved: boolean;
}

export interface BlockShiftSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function shade(color: number, factor = 0.62): number {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

/** Phaser view for block-shift. */
export class BlockShiftScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockShiftSceneHooks;
  private readonly session: BlockShiftSession;

  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private goalLayer: Phaser.GameObjects.Graphics | null = null;
  private ghostLayer: Phaser.GameObjects.Graphics | null = null;
  private exitLayer: Phaser.GameObjects.Graphics | null = null;
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private markersLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private readonly pieceNodes = new Map<string, Phaser.GameObjects.Container>();
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 50, width: 200, height: 250 };
  private drag: DragState | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: BlockShiftSceneHooks) {
    super("block-shift");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockShiftSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardPanel = this.add.graphics().setDepth(0);
    this.goalLayer = this.add.graphics().setDepth(1);
    this.ghostLayer = this.add.graphics().setDepth(2);
    this.piecesLayer = this.add.container(0, 0).setDepth(3);
    this.markersLayer = this.add.container(0, 0).setDepth(4);
    this.exitLayer = this.add.graphics().setDepth(1);

    this.titleText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "12px", color: MUTED })
      .setOrigin(0.5)
      .setDepth(5);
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
      this.hintTween?.stop();
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.padMove(direction);
    }
    if (this.shell.consumePress(0, "select")) this.cycleSelection();
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "undo")) this.undo();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.setPaused(false);
    this.cancelDrag();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    if (!this.session.goTo(target)) {
      this.toast("Clear the campaign to unlock endless levels.");
      return;
    }
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.renderAll();
    this.updateHud();
  }

  jumpToMode(mode: BlockShiftMode): void {
    const entry = blockShiftCampaign.levels.find((level) => level.data.mode === mode);
    if (!entry) return;
    if (!this.session.canNavigate(entry.index)) {
      this.toast(`Clear level ${entry.index - 1} to unlock ${MODES[mode].label}.`);
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    this.session.load(entry.index);
    this.renderAll();
    this.updateHud();
  }

  cycleSelection(): void {
    if (this.isFrozen()) return;
    this.session.cycleSelection();
    this.renderAll();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) {
      this.toast("Nothing to undo.");
      return;
    }
    this.renderAll();
    this.updateHud();
  }

  get hintOn(): boolean {
    return this.session.hintOn;
  }

  get ghostOn(): boolean {
    return this.session.ghostOn;
  }

  toggleHint(): void {
    const on = this.session.toggleHint();
    this.renderAll();
    this.toast(on ? "Hint path shown." : "Hint path hidden.");
  }

  toggleGhost(): void {
    const on = this.session.toggleGhost();
    this.renderAll();
    this.toast(on ? "Target outline shown." : "Target outline hidden.");
  }

  autoStep(): void {
    if (this.isFrozen()) return;
    if (!this.session.autoStep()) {
      this.toast("No hint move available.");
      return;
    }
    this.renderAll();
    this.updateHud();
  }

  addLimit(): void {
    this.session.addLimit(20);
    this.toast("Move limit +20.");
    this.updateHud();
  }

  solveNow(): void {
    if (this.isFrozen()) return;
    this.session.solveNow();
    this.renderAll();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
    this.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.shell.isDialogOpen()) return;
    // While paused only restart makes sense; the shell overlay owns the rest.
    if (this.shell.isPaused() && event.code !== "KeyR") return;
    let handled = true;
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.moveSelected(-1, 0);
        break;
      case "ArrowDown":
      case "KeyS":
        this.moveSelected(1, 0);
        break;
      case "ArrowLeft":
      case "KeyA":
        this.moveSelected(0, -1);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveSelected(0, 1);
        break;
      case "Tab":
        this.cycleSelection();
        break;
      case "KeyZ":
        this.undo();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      case "BracketLeft":
        this.goLevel(-1);
        break;
      case "BracketRight":
        this.goLevel(1);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  private padMove(direction: "up" | "down" | "left" | "right"): void {
    const delta: Record<typeof direction, readonly [number, number]> = {
      up: [-1, 0],
      down: [1, 0],
      left: [0, -1],
      right: [0, 1],
    };
    const [dr, dc] = delta[direction];
    this.moveSelected(dr, dc);
  }

  private moveSelected(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    const steps = this.session.moveSelected(dr, dc);
    if (steps > 0) {
      this.renderAll();
      this.updateHud();
    }
  }

  private pointerDown(id: string, pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.session.select(id);
    const container = this.pieceNodes.get(id);
    if (!container) return;
    const ranges = { up: 0, down: 0, left: 0, right: 0 };
    const at = this.session.board[id];
    if (at) {
      for (const anchor of this.session.anchorTargets()) {
        if (anchor.dr === -1) ranges.up = Math.max(ranges.up, at.r - anchor.r);
        if (anchor.dr === 1) ranges.down = Math.max(ranges.down, anchor.r - at.r);
        if (anchor.dc === -1) ranges.left = Math.max(ranges.left, at.c - anchor.c);
        if (anchor.dc === 1) ranges.right = Math.max(ranges.right, anchor.c - at.c);
      }
    }
    this.drag = {
      id,
      pointerId: pointer.id,
      startX: pointer.x,
      startY: pointer.y,
      cell: this.metrics.cell,
      axis: null,
      offset: 0,
      ranges,
      container,
      baseX: container.x,
      baseY: container.y,
      moved: false,
    };
    this.renderMarkers();
  }

  private pointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const dx = pointer.x - drag.startX;
    const dy = pointer.y - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    drag.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    drag.offset =
      drag.axis === "x"
        ? Phaser.Math.Clamp(dx, -drag.ranges.left * drag.cell, drag.ranges.right * drag.cell)
        : Phaser.Math.Clamp(dy, -drag.ranges.up * drag.cell, drag.ranges.down * drag.cell);
    drag.container.setPosition(
      drag.baseX + (drag.axis === "x" ? drag.offset : 0),
      drag.baseY + (drag.axis === "y" ? drag.offset : 0),
    );
    drag.container.setDepth(30);
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    this.drag = null;
    const axis = drag.axis;
    const steps = Math.round(drag.offset / drag.cell);
    if (!drag.moved || axis === null || steps === 0) {
      this.renderAll();
      return;
    }
    const dr = axis === "y" ? Math.sign(steps) : 0;
    const dc = axis === "x" ? Math.sign(steps) : 0;
    this.session.applySteps(drag.id, dr, dc, Math.abs(steps));
    this.renderAll();
    this.updateHud();
  }

  private cancelDrag(): void {
    if (!this.drag) return;
    this.drag.container.setDepth(3);
    this.drag = null;
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const topReserve = 40;
    const bottomReserve = 26;
    const availableW = Math.max(120, width - 24);
    const availableH = Math.max(160, height - topReserve - bottomReserve);
    const boardW = Math.min(availableW, availableH * (COLS / ROWS), 420);
    const boardH = boardW * (ROWS / COLS);
    const left = (width - boardW) / 2;
    const top = topReserve + Math.max(0, (availableH - boardH) / 2);
    this.metrics = { left, top, cell: boardW / COLS, width: boardW, height: boardH };

    const panel = this.boardPanel;
    if (panel) {
      panel.clear();
      panel.fillStyle(PANEL, 1);
      panel.fillRoundedRect(left - 8, top - 8, boardW + 16, boardH + 16, 14);
      panel.lineStyle(1, EDGE, 0.8);
      panel.strokeRoundedRect(left - 8, top - 8, boardW + 16, boardH + 16, 14);
      panel.fillStyle(CELL_FILL, 1);
      for (let row = 0; row < ROWS; row += 1) {
        for (let col = 0; col < COLS; col += 1) {
          panel.fillRoundedRect(
            left + col * this.metrics.cell + 1.5,
            top + row * this.metrics.cell + 1.5,
            this.metrics.cell - 3,
            this.metrics.cell - 3,
            Math.max(3, this.metrics.cell * 0.1),
          );
        }
      }
    }

    const exit = this.exitLayer;
    if (exit) {
      const notchW = Math.min(boardW * 0.4, this.metrics.cell * 1.4);
      const notchX = left + this.metrics.cell + (2 * this.metrics.cell - notchW) / 2;
      const notchY = top + boardH - 1;
      exit.clear();
      exit.fillStyle(0x0b0718, 1);
      exit.fillRoundedRect(notchX, notchY, notchW, 12, { tl: 0, tr: 0, bl: 8, br: 8 });
      exit.fillStyle(ORANGE, 0.9);
      const gap = notchW / 3;
      for (let marker = 0; marker < 2; marker += 1) {
        const mx = notchX + gap * (marker + 0.5) + gap * 0.5;
        exit.fillTriangle(mx - 5, notchY + 2, mx + 5, notchY + 2, mx, notchY + 9);
      }
    }

    this.titleText?.setPosition(width / 2, Math.max(12, top - 24));
    this.titleText?.setFontSize(Math.max(10, Math.min(14, this.metrics.cell * 0.24)));
    this.positionToast();
    this.renderAll();
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.drawGoal();
    this.drawGhost();
    this.renderPieces();
    this.renderMarkers();
    this.titleText?.setText(
      this.session.mode === "pro"
        ? "Fill the exit with both orange bars"
        : "Bring the orange 2x2 block to the exit",
    );
  }

  private drawGoal(): void {
    const g = this.goalLayer;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    const won = this.session.winner === 1;
    const color = won ? OK : ORANGE;
    g.clear();
    g.fillStyle(color, 0.1);
    g.fillRoundedRect(left + cell + 2, top + 3 * cell + 2, 2 * cell - 4, 2 * cell - 4, 8);
    this.dashedRect(g, left + cell + 2, top + 3 * cell + 2, 2 * cell - 4, 2 * cell - 4, color, 0.7, Math.max(4, cell * 0.14), Math.max(3, cell * 0.08));
    const cx = left + 2 * cell;
    const cy = top + 4 * cell;
    const size = cell * 0.32;
    g.fillStyle(color, 0.22);
    g.fillTriangle(cx - size, cy + size * 0.6, cx + size, cy + size * 0.6, cx, cy - size * 0.7);
  }

  private drawGhost(): void {
    const g = this.ghostLayer;
    if (!g) return;
    g.clear();
    if (!this.session.ghostOn) return;
    const { left, top, cell } = this.metrics;
    const dash = Math.max(3, cell * 0.1);
    const gap = Math.max(2, cell * 0.07);
    if (this.session.mode === "pro") {
      this.dashedRect(g, left + cell + 3, top + 3 * cell + 3, 2 * cell - 6, cell - 6, ORANGE, 0.9, dash, gap);
      this.dashedRect(g, left + cell + 3, top + 4 * cell + 3, 2 * cell - 6, cell - 6, ORANGE, 0.9, dash, gap);
    } else {
      this.dashedRect(g, left + cell + 3, top + 3 * cell + 3, 2 * cell - 6, 2 * cell - 6, ORANGE, 0.9, dash, gap);
    }
  }

  private renderPieces(): void {
    this.piecesLayer?.removeAll(true);
    this.pieceNodes.clear();
    if (!this.piecesLayer) return;
    for (const piece of this.session.pieces) {
      const at = this.session.board[piece.id];
      if (!at) continue;
      const container = this.add.container(
        this.metrics.left + at.c * this.metrics.cell,
        this.metrics.top + at.r * this.metrics.cell,
      );
      this.drawPiece(container, piece, this.metrics.cell);
      const hit = this.add
        .rectangle(
          (piece.w * this.metrics.cell) / 2,
          (piece.h * this.metrics.cell) / 2,
          piece.w * this.metrics.cell,
          piece.h * this.metrics.cell,
          0xffffff,
          0,
        )
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerDown(piece.id, pointer));
      container.add(hit);
      this.piecesLayer.add(container);
      this.pieceNodes.set(piece.id, container);
    }
  }

  private drawPiece(container: Phaser.GameObjects.Container, piece: PieceDef, cell: number): void {
    const graphics = this.add.graphics();
    const w = piece.w * cell - 4;
    const h = piece.h * cell - 4;
    const base = piece.kind === "R" || piece.kind === "O" ? ORANGE : piece.kind === "S" ? YELLOW : PURPLE;
    const radius = Math.max(4, Math.min(w, h) * 0.18);
    graphics.fillStyle(base, 1);
    graphics.fillRoundedRect(2, 2, w, h, radius);
    graphics.fillStyle(0xffffff, 0.22);
    graphics.fillRoundedRect(4, 4, w - 4, Math.max(3, (h - 8) * 0.26), Math.max(3, radius - 1));
    graphics.lineStyle(2, shade(base), 0.9);
    graphics.strokeRoundedRect(2, 2, w, h, radius);

    graphics.fillStyle(0x000000, 0.22);
    const cx = 2 + w / 2;
    const cy = 2 + h / 2;
    if (piece.shape === "tri") {
      const size = Math.min(w, h) * 0.3;
      graphics.fillTriangle(cx - size, cy + size * 0.6, cx + size, cy + size * 0.6, cx, cy - size * 0.7);
    } else if (piece.shape === "dot") {
      graphics.fillCircle(cx, cy, Math.min(w, h) * 0.22);
    } else if (piece.shape === "vbar") {
      graphics.fillRoundedRect(2 + w * 0.3, 2 + h * 0.16, w * 0.4, h * 0.68, w * 0.16);
    } else {
      graphics.fillRoundedRect(2 + w * 0.16, 2 + h * 0.3, w * 0.68, h * 0.4, h * 0.16);
    }

    if (this.session.selected === piece.id) {
      graphics.lineStyle(3, 0xffffff, 0.95);
      graphics.strokeRoundedRect(1, 1, w + 2, h + 2, radius + 1);
    }
    container.add(graphics);
  }

  private renderMarkers(): void {
    this.markersLayer?.removeAll(true);
    if (!this.markersLayer) return;
    const piece = this.session.byId[this.session.selected];
    if (!piece) return;
    const { left, top, cell } = this.metrics;

    for (const anchor of this.session.over ? [] : this.session.anchorTargets()) {
      const marker = this.add
        .rectangle(
          left + anchor.c * cell + (piece.w * cell) / 2,
          top + anchor.r * cell + (piece.h * cell) / 2,
          piece.w * cell - 8,
          piece.h * cell - 8,
          OK,
          0.14,
        )
        .setStrokeStyle(2, OK, 0.8)
        .setInteractive({ useHandCursor: true });
      marker.on("pointerdown", () => {
        if (this.isFrozen()) return;
        this.session.gotoAnchor(anchor.r, anchor.c);
        this.renderAll();
        this.updateHud();
      });
      this.markersLayer.add(marker);
    }

    if (this.session.hintOn) {
      const hint = this.session.hintMove();
      const at = hint ? this.session.board[hint.id] : undefined;
      const hintPiece = hint ? this.session.byId[hint.id] : undefined;
      if (hint && at && hintPiece) {
        const marker = this.add
          .rectangle(
            left + (at.c + hint.dc) * cell + (hintPiece.w * cell) / 2,
            top + (at.r + hint.dr) * cell + (hintPiece.h * cell) / 2,
            hintPiece.w * cell - 10,
            hintPiece.h * cell - 10,
            HINT,
            0.2,
          )
          .setStrokeStyle(2, HINT, 0.95)
          .setInteractive({ useHandCursor: true });
        marker.on("pointerdown", () => {
          if (this.isFrozen()) return;
          this.session.selected = hint.id;
          this.session.applySteps(hint.id, hint.dr, hint.dc, 1);
          this.renderAll();
          this.updateHud();
        });
        this.markersLayer.add(marker);
        const node = this.pieceNodes.get(hint.id);
        if (node) {
          this.hintTween = this.tweens.add({
            targets: node,
            alpha: 0.55,
            duration: 320,
            yoyo: true,
            repeat: -1,
          });
        }
      }
    }
  }

  private dashedRect(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    alpha: number,
    dash: number,
    gap: number,
  ): void {
    graphics.lineStyle(2, color, alpha);
    const segment = dash + gap;
    for (let offset = 0; offset < w; offset += segment) {
      const length = Math.min(dash, w - offset);
      graphics.lineBetween(x + offset, y, x + offset + length, y);
      graphics.lineBetween(x + offset, y + h, x + offset + length, y + h);
    }
    for (let offset = 0; offset < h; offset += segment) {
      const length = Math.min(dash, h - offset);
      graphics.lineBetween(x, y + offset, x, y + offset + length);
      graphics.lineBetween(x + w, y + offset, x + w, y + offset + length);
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level =
      session.levelIndex > CAMPAIGN_LEVEL_COUNT
        ? `E${session.levelIndex - CAMPAIGN_LEVEL_COUNT}`
        : `${session.levelIndex}/${CAMPAIGN_LEVEL_COUNT}`;
    this.shell.setChip("level", level);
    this.shell.setChip("mode", MODES[session.mode].label);
    this.shell.setChip("moves", `${session.moves}/${session.limit}`);
    this.shell.setChip("par", session.par === null ? "\u2014" : String(session.par));
    this.shell.setChip("best", session.best > 0 ? String(session.best) : "\u2014");
    this.shell.setChip("time", formatTime(session.timeSec));
  }

  private handleResult(result: BlockShiftResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const campaignCleared = result.won && level === CAMPAIGN_LEVEL_COUNT;
      const title = result.cheated
        ? "Solved with cheat"
        : result.won
          ? campaignCleared
            ? "Campaign complete!"
            : "Level complete"
          : "Out of moves";
      const lines: string[] = [
        `${MODES[this.session.mode].label} - Level ${level} - ${result.moves}/${result.limit} moves`,
        `PAR ${result.par ?? "\u2014"} - Time ${formatTime(result.timeSec)} - Best ${this.session.best || "\u2014"}`,
      ];
      if (result.cheated) lines.push("Cheat run: progress and best score were not saved.");
      else if (result.best) lines.push("New best move count!");
      if (campaignCleared) lines.push("Level 101+ endless mode is unlocked.");
      this.shell.showDialog("result", {
        title,
        body: h(
          "div",
          {},
          ...lines.map((line) => h("p", { text: line })),
        ),
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: campaignCleared ? "Start endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private toast(message: string): void {
    if (!this.toastText) return;
    this.toastTimer?.remove(false);
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.metrics.top + this.metrics.height + 18);
  }
}
