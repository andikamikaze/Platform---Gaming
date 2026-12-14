/*
 * Phaser view for block-color. All rules live in logic.ts/session.ts; this
 * file draws the 9x9 board and the three-slot tray and turns pointer, keyboard
 * and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  GRID,
  SHAPE_BY_ID,
  fitsAt,
  rotationCount,
  shapeSize,
} from "./logic";
import {
  ColorBlockSession,
  goalText,
  levelLabel,
  type PlaceOutcome,
  type WinResult,
} from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const CELL_FILL = 0x232b38;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfacc15;
const MUTED_TEXT = tokenValue("color-text-muted", "dark") || "#94a3b8";

interface Point {
  x: number;
  y: number;
}

interface Rect extends Point {
  w: number;
  h: number;
}

interface TraySlot extends Point {
  size: number;
}

export interface ColorBlockSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function colorNumber(color: string | null): number {
  if (!color) return 0x888888;
  const value = Number.parseInt(color.replace("#", ""), 16);
  return Number.isFinite(value) ? value : 0x888888;
}

function inside(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.w && point.y <= rect.y + rect.h
  );
}

/** Phaser view for block-color. */
export class ColorBlockScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ColorBlockSceneHooks;
  private readonly session: ColorBlockSession;

  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private blockGraphics: Phaser.GameObjects.Graphics | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private trayGraphics: Phaser.GameObjects.Graphics | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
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
  private traySlots: TraySlot[] = [];
  private rotateRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  private cursor: Point = { x: 4, y: 4 };
  private selected = -1;

  constructor(shell: GameShell, hooks: ColorBlockSceneHooks) {
    super("block-color");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ColorBlockSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.gridGraphics = this.add.graphics().setDepth(0);
    this.blockGraphics = this.add.graphics().setDepth(1);
    this.overlayGraphics = this.add.graphics().setDepth(2);
    this.trayGraphics = this.add.graphics().setDepth(3);
    this.trayLayer = this.add.container(0, 0).setDepth(4);
    this.fxLayer = this.add.container(0, 0).setDepth(10);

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
      .setDepth(30)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    // Never update the HUD from the session constructor; the scene owns the
    // shell only after construction, so the first update happens here.
    this.updateHud();
  }

  update(): void {
    const dpad: Array<[string, number, number]> = [
      ["up", 0, -1],
      ["down", 0, 1],
      ["left", -1, 0],
      ["right", 1, 0],
    ];
    for (const [control, dx, dy] of dpad) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dx, dy);
    }
    if (this.shell.consumePress(0, "place")) this.padPlace();
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected(1);
    if (this.shell.consumePress(0, "piece")) this.cycleSelection();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  rotateSelected(dir: 1 | -1): void {
    if (this.isFrozen() || this.selected < 0) return;
    if (!this.session.rotate(this.selected, dir)) {
      this.toast("This piece has no other rotation");
      return;
    }
    this.renderAll();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hintMove();
    if (!move) return;
    this.selected = move.slot;
    this.cursor = { x: move.x, y: move.y };
    this.toast("Hint: piece and spot highlighted");
    this.renderAll();
  }

  get easyPieces(): boolean {
    return this.session.easy;
  }

  cheatWipe(): void {
    if (this.isFrozen()) return;
    const outcome = this.session.cheat("wipe");
    this.renderAll();
    this.updateHud();
    if (outcome) this.playFx(outcome);
  }

  cheatScore(): void {
    if (this.isFrozen()) return;
    this.session.cheat("score");
    this.renderAll();
    this.updateHud();
  }

  cheatReroll(): void {
    if (this.isFrozen()) return;
    this.selected = -1;
    this.session.cheat("reroll");
    this.renderAll();
    this.updateHud();
  }

  cheatEasy(): void {
    if (this.isFrozen()) return;
    this.session.cheat("easy");
    this.toast(this.session.easy ? "Easy pieces on" : "Easy pieces off");
    this.renderAll();
    this.updateHud();
  }

  cheatBest(): void {
    if (this.isFrozen()) return;
    const outcome = this.session.cheat("best");
    this.selected = -1;
    this.renderAll();
    this.updateHud();
    if (outcome) this.playFx(outcome);
    else this.toast("No move available");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing";
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.handlePointerMove(pointer));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat) {
      const repeatable = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"];
      if (!repeatable.includes(event.code)) return;
    }
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.moveCursor(-1, 0);
        return;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.moveCursor(1, 0);
        return;
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        this.moveCursor(0, -1);
        return;
      case "ArrowDown":
      case "KeyS":
        event.preventDefault();
        this.moveCursor(0, 1);
        return;
      case "Digit1":
      case "Digit2":
      case "Digit3":
        event.preventDefault();
        this.selectSlot(Number(event.code.slice(-1)) - 1);
        return;
      case "Enter":
      case "Space":
        event.preventDefault();
        this.padPlace();
        return;
      case "KeyX":
        event.preventDefault();
        this.rotateSelected(1);
        return;
      case "KeyZ":
        event.preventDefault();
        this.rotateSelected(-1);
        return;
      case "KeyI":
        event.preventDefault();
        this.hint();
        return;
      case "KeyR":
        event.preventDefault();
        if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
        this.restartLevel();
        return;
      case "KeyN":
        event.preventDefault();
        if (this.session.phase === "won") this.nextLevel();
        return;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      default:
        return;
    }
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
    const pad = 12;
    const wide = width >= 620 && width > height * 1.02;
    this.wide = wide;

    const trayWidth = wide ? Math.max(190, Math.min(300, width * 0.3)) : Math.max(160, width - pad * 2);
    const trayHeight = wide ? Math.max(200, height - pad * 2) : Math.max(100, Math.min(200, height * 0.28));
    const boardAreaW = wide ? width - trayWidth - pad * 3 : width - pad * 2;
    const boardAreaH = wide ? height - pad * 2 : height - trayHeight - pad * 3;
    const boardSize = Math.max(120, Math.min(boardAreaW, boardAreaH, 620));

    this.boardCell = boardSize / GRID;
    this.boardLeft = wide ? pad + (boardAreaW - boardSize) / 2 : (width - boardSize) / 2;
    this.boardTop = pad + Math.max(0, (boardAreaH - boardSize) / 2);
    this.trayLeft = wide ? width - pad - trayWidth : pad;
    this.trayTop = wide ? pad : height - pad - trayHeight;
    this.trayWidth = trayWidth;
    this.trayHeight = trayHeight;

    this.layoutTray();
    this.drawGrid();
    this.renderAll();
    this.positionToast();
  }

  private layoutTray(): void {
    const gap = 8;
    this.traySlots = [];
    if (this.wide) {
      const size = Math.max(58, Math.min(84, this.trayWidth - 24));
      const startY = this.trayTop + 18 + Math.max(0, (this.trayHeight - size * 3 - gap * 2 - 70) / 2);
      for (let index = 0; index < 3; index += 1) {
        this.traySlots.push({
          x: this.trayLeft + (this.trayWidth - size) / 2,
          y: startY + index * (size + gap),
          size,
        });
      }
      const last = this.traySlots[2];
      const buttonSize = 46;
      this.rotateRect = {
        x: this.trayLeft + (this.trayWidth - buttonSize) / 2,
        y: (last ? last.y + last.size : this.trayTop) + gap,
        w: buttonSize,
        h: buttonSize,
      };
      return;
    }

    const buttonSize = 46;
    const size = Math.max(44, Math.min(78, Math.floor((this.trayWidth - buttonSize - gap * 4) / 3)));
    const total = size * 3 + gap * 2 + gap + buttonSize;
    const startX = this.trayLeft + (this.trayWidth - total) / 2;
    const rowY = this.trayTop + (this.trayHeight - size) / 2;
    for (let index = 0; index < 3; index += 1) {
      this.traySlots.push({ x: startX + index * (size + gap), y: rowY, size });
    }
    this.rotateRect = {
      x: startX + size * 3 + gap * 3,
      y: rowY + (size - buttonSize) / 2,
      w: buttonSize,
      h: buttonSize,
    };
  }

  private drawGrid(): void {
    const graphics = this.gridGraphics;
    if (!graphics) return;
    graphics.clear();
    graphics.fillStyle(PANEL, 1);
    graphics.fillRoundedRect(
      this.boardLeft - 8,
      this.boardTop - 8,
      this.boardCell * GRID + 16,
      this.boardCell * GRID + 16,
      14,
    );
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(
      this.boardLeft - 8,
      this.boardTop - 8,
      this.boardCell * GRID + 16,
      this.boardCell * GRID + 16,
      14,
    );
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        graphics.fillStyle(CELL_FILL, 1);
        graphics.fillRoundedRect(
          this.boardLeft + x * this.boardCell + 1,
          this.boardTop + y * this.boardCell + 1,
          this.boardCell - 2,
          this.boardCell - 2,
          Math.max(2, this.boardCell * 0.14),
        );
      }
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.renderBoard();
    this.renderTray();
    this.renderOverlay();
  }

  private renderBoard(): void {
    const graphics = this.blockGraphics;
    if (!graphics) return;
    graphics.clear();
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const color = this.session.board[y * GRID + x];
        if (!color) continue;
        graphics.fillStyle(colorNumber(color), 1);
        graphics.fillRoundedRect(
          this.boardLeft + x * this.boardCell + 2,
          this.boardTop + y * this.boardCell + 2,
          this.boardCell - 4,
          this.boardCell - 4,
          Math.max(2, this.boardCell * 0.16),
        );
        graphics.lineStyle(1, 0x000000, 0.18);
        graphics.strokeRoundedRect(
          this.boardLeft + x * this.boardCell + 2,
          this.boardTop + y * this.boardCell + 2,
          this.boardCell - 4,
          this.boardCell - 4,
          Math.max(2, this.boardCell * 0.16),
        );
      }
    }
  }

  private renderTray(): void {
    this.trayLayer?.removeAll(true);
    const graphics = this.trayGraphics;
    const layer = this.trayLayer;
    if (!graphics || !layer) return;
    graphics.clear();

    this.session.tray.forEach((id, slot) => {
      const geometry = this.traySlots[slot];
      if (!geometry) return;
      const shape = id ? SHAPE_BY_ID[id] : undefined;
      const selected = this.selected === slot;
      graphics.fillStyle(PANEL, 1);
      graphics.fillRoundedRect(geometry.x, geometry.y, geometry.size, geometry.size, 12);
      graphics.lineStyle(selected ? 2.5 : 1, selected ? ACCENT : EDGE, 1);
      graphics.strokeRoundedRect(geometry.x, geometry.y, geometry.size, geometry.size, 12);

      const label = this.add
        .text(geometry.x + 6, geometry.y + 4, String(slot + 1), {
          fontFamily: "monospace",
          fontSize: "10px",
          color: MUTED_TEXT,
        })
        .setDepth(5);
      layer.add(label);

      if (!shape) {
        graphics.lineStyle(1, EDGE, 0.8);
        graphics.strokeCircle(geometry.x + geometry.size / 2, geometry.y + geometry.size / 2, 6);
        return;
      }

      const { cols, rows } = shapeSize(shape.cells);
      const cell = Math.min(16, (geometry.size - 16) / Math.max(cols, rows, 1));
      const originX = geometry.x + (geometry.size - cols * cell) / 2;
      const originY = geometry.y + (geometry.size - rows * cell) / 2;
      const dead = !this.session.fitsAnywhereRotated(slot);
      const alpha = dead ? 0.3 : 1;
      for (const [cx, cy] of shape.cells) {
        graphics.fillStyle(colorNumber(shape.color), alpha);
        graphics.fillRoundedRect(
          originX + cx * cell + 1,
          originY + cy * cell + 1,
          Math.max(2, cell - 2),
          Math.max(2, cell - 2),
          3,
        );
      }
      if (this.session.hint?.slot === slot) {
        graphics.lineStyle(2, WARNING, 0.9);
        graphics.strokeRoundedRect(geometry.x + 2, geometry.y + 2, geometry.size - 4, geometry.size - 4, 10);
      }
    });

    const selectedId = this.selected >= 0 ? this.session.tray[this.selected] : null;
    const canRotate = selectedId ? rotationCount(selectedId) > 1 : false;
    const button = this.rotateRect;
    graphics.fillStyle(canRotate ? PANEL : CELL_FILL, 1);
    graphics.fillRoundedRect(button.x, button.y, button.w, button.h, 12);
    graphics.lineStyle(1, canRotate ? ACCENT : EDGE, 1);
    graphics.strokeRoundedRect(button.x, button.y, button.w, button.h, 12);
    const rotateText = this.add
      .text(button.x + button.w / 2, button.y + button.h / 2, "\u21bb", {
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "24px",
        color: canRotate ? "#e5e7eb" : MUTED_TEXT,
      })
      .setOrigin(0.5)
      .setDepth(5);
    layer.add(rotateText);
  }

  private renderOverlay(): void {
    const graphics = this.overlayGraphics;
    if (!graphics) return;
    graphics.clear();
    if (this.isFrozen()) return;

    // Cursor outline.
    graphics.lineStyle(1.5, ACCENT, 0.55);
    graphics.strokeRoundedRect(
      this.boardLeft + this.cursor.x * this.boardCell + 2,
      this.boardTop + this.cursor.y * this.boardCell + 2,
      this.boardCell - 4,
      this.boardCell - 4,
      Math.max(2, this.boardCell * 0.14),
    );

    // Ghost of the selected piece at the cursor.
    const selectedId = this.selected >= 0 ? this.session.tray[this.selected] : null;
    const selectedShape = selectedId ? SHAPE_BY_ID[selectedId] : undefined;
    if (selectedShape) {
      const fits = fitsAt(this.session.board, selectedShape.cells, this.cursor.x, this.cursor.y);
      const color = fits ? SUCCESS : DANGER;
      for (const [cx, cy] of selectedShape.cells) {
        const x = this.cursor.x + cx;
        const y = this.cursor.y + cy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        graphics.fillStyle(color, 0.22);
        graphics.fillRoundedRect(
          this.boardLeft + x * this.boardCell + 3,
          this.boardTop + y * this.boardCell + 3,
          this.boardCell - 6,
          this.boardCell - 6,
          Math.max(2, this.boardCell * 0.14),
        );
        graphics.lineStyle(1.5, color, 0.6);
        graphics.strokeRoundedRect(
          this.boardLeft + x * this.boardCell + 3,
          this.boardTop + y * this.boardCell + 3,
          this.boardCell - 6,
          this.boardCell - 6,
          Math.max(2, this.boardCell * 0.14),
        );
      }
    }

    // Hint highlight.
    const hint = this.session.hint;
    const hintShape = hint ? SHAPE_BY_ID[hint.shapeId] : undefined;
    if (hint && hintShape) {
      for (const [cx, cy] of hintShape.cells) {
        const x = hint.x + cx;
        const y = hint.y + cy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        graphics.lineStyle(2.5, WARNING, 0.9);
        graphics.strokeRoundedRect(
          this.boardLeft + x * this.boardCell + 3,
          this.boardTop + y * this.boardCell + 3,
          this.boardCell - 6,
          this.boardCell - 6,
          Math.max(2, this.boardCell * 0.14),
        );
      }
    }
  }

  /* ---------------------------------- input ---------------------------------- */

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point: Point = { x: pointer.x, y: pointer.y };

    if (inside(this.rotateRect, point)) {
      this.rotateSelected(1);
      return;
    }
    for (let slot = 0; slot < this.traySlots.length; slot += 1) {
      const geometry = this.traySlots[slot];
      if (!geometry) continue;
      if (inside({ x: geometry.x, y: geometry.y, w: geometry.size, h: geometry.size }, point)) {
        this.selectSlot(slot);
        return;
      }
    }
    const cell = this.cellAt(point);
    if (!cell) return;
    this.cursor = cell;
    if (this.selected >= 0) this.tryPlace();
    else this.renderOverlay();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellAt({ x: pointer.x, y: pointer.y });
    if (!cell) return;
    if (cell.x === this.cursor.x && cell.y === this.cursor.y) return;
    this.cursor = cell;
    this.renderOverlay();
  }

  private cellAt(point: Point): Point | null {
    const x = Math.floor((point.x - this.boardLeft) / this.boardCell);
    const y = Math.floor((point.y - this.boardTop) / this.boardCell);
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return null;
    return { x, y };
  }

  private selectSlot(slot: number): void {
    const id = this.session.tray[slot];
    if (!id) return;
    if (!this.session.fitsAnywhereRotated(slot)) {
      this.toast("This piece does not fit - clear space first");
      return;
    }
    this.selected = this.selected === slot ? -1 : slot;
    this.renderTray();
    this.renderOverlay();
  }

  private cycleSelection(): void {
    for (let step = 1; step <= 3; step += 1) {
      const slot = (this.selected + step + 3) % 3;
      if (this.session.tray[slot]) {
        this.selected = slot;
        this.renderTray();
        this.renderOverlay();
        return;
      }
    }
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.isFrozen()) return;
    this.cursor = {
      x: Math.max(0, Math.min(GRID - 1, this.cursor.x + dx)),
      y: Math.max(0, Math.min(GRID - 1, this.cursor.y + dy)),
    };
    this.renderOverlay();
  }

  private padPlace(): void {
    if (this.isFrozen()) return;
    if (this.selected < 0) {
      this.cycleSelection();
      if (this.selected < 0) return;
      this.renderOverlay();
      return;
    }
    this.tryPlace();
  }

  private tryPlace(): void {
    if (this.isFrozen() || this.selected < 0) return;
    const outcome = this.session.place(this.selected, this.cursor.x, this.cursor.y);
    if (!outcome) {
      this.toast("Does not fit here");
      return;
    }
    this.selected = -1;
    this.renderAll();
    this.updateHud();
    this.playFx(outcome);
  }

  private playFx(outcome: PlaceOutcome): void {
    if (!this.fxLayer) return;
    const size = Math.max(4, this.boardCell - 6);
    for (const cell of outcome.placed) {
      const rect = this.add
        .rectangle(
          this.boardLeft + (cell.x + 0.5) * this.boardCell,
          this.boardTop + (cell.y + 0.5) * this.boardCell,
          size,
          size,
          colorNumber(cell.color),
          0.9,
        )
        .setDepth(10);
      this.fxLayer.add(rect);
      this.tweens.add({
        targets: rect,
        alpha: 0,
        scale: 0.4,
        duration: 260,
        onComplete: () => rect.destroy(),
      });
    }
    for (const cell of outcome.cleared) {
      const rect = this.add
        .rectangle(
          this.boardLeft + (cell.x + 0.5) * this.boardCell,
          this.boardTop + (cell.y + 0.5) * this.boardCell,
          size,
          size,
          colorNumber(cell.color),
          1,
        )
        .setDepth(11);
      this.fxLayer.add(rect);
      this.tweens.add({
        targets: rect,
        alpha: 0,
        scale: 1.7,
        angle: 14,
        duration: 460,
        onComplete: () => rect.destroy(),
      });
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("lines", String(session.lines));
    this.shell.setChip("goal", goalText(session.level));
    this.shell.setChip("pieces", String(session.trayCount));
    this.shell.setChip("moves", String(session.moves));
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
    const y = this.wide ? this.scale.height - 16 : this.trayTop - 10;
    this.toastText?.setPosition(this.scale.width / 2, y);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(360, () => {
      if (this.session.phase === "playing" || this.session.levelIndex !== level) return;
      const title = result.won ? (result.best ? "New best!" : "Level complete!") : "Level failed";
      const goal = goalText(this.session.level);
      const body =
        `Score ${result.score} \u00b7 ${result.lines} lines \u00b7 ${result.moves} moves` +
        (result.hintsUsed > 0 ? ` \u00b7 ${result.hintsUsed} hints` : "") +
        (result.cheated ? " \u00b7 cheats used" : "") +
        `. Goal: ${goal}.` +
        (result.won && level === CAMPAIGN_LEVELS ? " Campaign complete - endless continues at 101." : "");
      this.shell.showDialog("result", {
        title,
        body,
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
