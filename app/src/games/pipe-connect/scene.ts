import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { DIRECTIONS, SIZE, cellAt, deltaFor, flowCells } from "./logic";
import { type PipeCheatKind, PipeConnectSession, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const PIPE = tokenColor("color-text-muted", "dark") ?? 0x9aa4b5;
const WATER = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const START = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const FINISH = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WASTE = tokenColor("color-warning", "dark") ?? 0xf0b357;
const HINT = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const CURSOR = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const START_TEXT = tokenValue("color-primary", "dark");
const FINISH_TEXT = tokenValue("color-success", "dark");
const MUTED_TEXT = tokenValue("color-text-muted", "dark");

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
  size: number;
}

interface CellNode {
  container: Phaser.GameObjects.Container;
  tile: Phaser.GameObjects.Graphics;
  pipe: Phaser.GameObjects.Graphics;
  marker: Phaser.GameObjects.Graphics;
  hint: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
}

export interface PipeConnectSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for pipe-connect; all rules live in logic.ts/session.ts. */
export class PipeConnectScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PipeConnectSceneHooks;
  private readonly session: PipeConnectSession;
  private readonly cellNodes: CellNode[] = [];
  private frame: Phaser.GameObjects.Graphics | null = null;
  private cursor: Phaser.GameObjects.Graphics | null = null;
  private startLabel: Phaser.GameObjects.Text | null = null;
  private finishLabel: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private board: BoardOrigin = { left: 0, top: 0, cell: 64, size: SIZE * 64 };
  private selected = { r: 0, c: 0 };
  private hintOn = false;
  private resultShown = false;

  constructor(shell: GameShell, hooks: PipeConnectSceneHooks) {
    super("pipe-connect");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PipeConnectSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.frame = this.add.graphics();
    this.startLabel = this.add
      .text(0, 0, "START", { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: START_TEXT })
      .setDepth(5);
    this.finishLabel = this.add
      .text(0, 0, "FINISH", { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: FINISH_TEXT })
      .setDepth(5);
    this.buildCells();
    this.cursor = this.add.graphics().setDepth(4);
    this.layout();
    this.bindInput();
    this.input.mouse?.disableContextMenu();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.tweens.killAll();
      this.input.keyboard?.removeAllListeners();
    });

    this.session.begin();
    this.updateHud();
    this.maybeScheduleBot();
  }

  update(): void {
    const presses: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, rowDelta, colDelta] of presses) {
      if (this.shell.consumePress(0, control)) this.moveSelection(rowDelta, colDelta);
    }
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected(false);
    if (this.shell.consumePress(0, "rotate-ccw")) this.rotateSelected(true);
  }

  /* ------------------------------ public API --------------------------------- */

  get hintActive(): boolean {
    return this.hintOn;
  }

  get botFrozen(): boolean {
    return this.session.botFrozen;
  }

  get unlimitedMoves(): boolean {
    return this.session.unlimited;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.redrawBoard();
    this.updateHud();
    return this.hintOn;
  }

  runCheat(kind: PipeCheatKind): string {
    const message = this.session.cheat(kind);
    this.redrawBoard();
    this.updateHud();
    if (this.session.phase === "lost") this.showLost();
    this.maybeScheduleBot();
    this.toast(message);
    return message;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.restart();
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.next();
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.stopBot();
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.maybeScheduleBot();
  }

  /* ------------------------------ rendering ---------------------------------- */

  private buildCells(): void {
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const tile = this.add.graphics();
        const pipe = this.add.graphics();
        const marker = this.add.graphics();
        const hint = this.add.graphics();
        const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
        hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(row, col, pointer));
        hit.on("pointerover", () => this.handleHover(row, col));
        const container = this.add.container(0, 0, [tile, pipe, marker, hint, hit]);
        this.cellNodes.push({ container, tile, pipe, marker, hint, hit });
      }
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 36;
    const size = Math.max(120, Math.min(width - margin * 2, height - margin * 2, 620));
    const cell = size / SIZE;
    this.board = { left: width / 2 - size / 2, top: height / 2 - size / 2, cell, size };

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const node = this.cellNodes[row * SIZE + col];
        if (!node) continue;
        node.container.setPosition(
          this.board.left + (col + 0.5) * cell,
          this.board.top + (row + 0.5) * cell,
        );
        node.hit.setSize(cell, cell);
      }
    }
    this.redrawBoard();
  }

  private redrawBoard(): void {
    const level = this.session.level;
    const wet = flowCells(level);
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const node = this.cellNodes[row * SIZE + col];
        if (!node) continue;
        this.drawCell(node, row, col, wet.has(row * SIZE + col));
      }
    }
    this.drawFrame(wet.has(level.dst[0] * SIZE + level.dst[1]));
    this.drawCursor();
  }

  private drawCell(node: CellNode, row: number, col: number, wet: boolean): void {
    const level = this.session.level;
    const size = this.board.cell;
    const half = size / 2;
    const inset = Math.max(1, size * 0.035);
    const radius = Math.max(6, size * 0.16);
    const raw = cellAt(level.grid, row, col);

    node.tile.clear();
    node.pipe.clear();
    node.marker.clear();
    node.hint.clear();

    node.tile.fillStyle(SURFACE, 1);
    node.tile.fillRoundedRect(-half + inset, -half + inset, size - inset * 2, size - inset * 2, radius);
    node.tile.lineStyle(1, EDGE, 1);
    node.tile.strokeRoundedRect(-half + inset, -half + inset, size - inset * 2, size - inset * 2, radius);

    if (raw < 0) {
      this.drawWaste(node.tile, row, col, size);
      return;
    }

    const isSrc = row === level.src[0] && col === level.src[1];
    const isDst = row === level.dst[0] && col === level.dst[1];
    const mask = raw & 15;
    const armWidth = Math.max(4, size * 0.15);
    const pipeColor = wet ? WATER : PIPE;

    for (const [bit] of DIRECTIONS) {
      if ((mask & bit) === 0) continue;
      const [rowDelta, colDelta] = deltaFor(bit);
      node.pipe.lineStyle(armWidth, pipeColor, 1);
      node.pipe.beginPath();
      node.pipe.moveTo(0, 0);
      node.pipe.lineTo(colDelta * half, rowDelta * half);
      node.pipe.strokePath();
    }

    const hub = Math.max(5, size * 0.16);
    node.pipe.fillStyle(wet ? WATER : SURFACE, 1);
    node.pipe.fillCircle(0, 0, hub);
    node.pipe.lineStyle(Math.max(1.5, size * 0.03), pipeColor, 1);
    node.pipe.strokeCircle(0, 0, hub);
    if (wet) {
      node.pipe.fillStyle(BACKGROUND, 1);
      node.pipe.fillCircle(0, 0, hub * 0.45);
    }

    if (isSrc) this.drawStartMarker(node.marker, size);
    else if (isDst) this.drawFinishMarker(node.marker, size, wet);

    if (this.hintOn && !isSrc && !isDst) {
      const target = cellAt(level.sol, row, col);
      if (target > 0 && mask !== target) {
        for (const [bit] of DIRECTIONS) {
          if ((target & bit) === 0) continue;
          this.drawDashedArm(node.hint, bit, half, Math.max(2, size * 0.045));
        }
      }
    }
  }

  private drawWaste(g: Phaser.GameObjects.Graphics, row: number, col: number, size: number): void {
    const scale = size * 0.2;
    g.fillStyle(WASTE, 0.1);
    g.fillRoundedRect(-scale, -scale, scale * 2, scale * 2, scale * 0.3);
    g.lineStyle(Math.max(1.5, size * 0.03), WASTE, 0.9);
    const variant = (row * 31 + col * 17) % 2;
    if (variant === 0) {
      g.strokeRoundedRect(-scale * 0.55, -scale * 0.15, scale * 1.1, scale * 1.35, scale * 0.15);
      g.beginPath();
      g.moveTo(-scale * 0.75, -scale * 0.35);
      g.lineTo(scale * 0.75, -scale * 0.35);
      g.moveTo(-scale * 0.25, -scale * 0.55);
      g.lineTo(scale * 0.25, -scale * 0.55);
      g.strokePath();
      g.beginPath();
      g.moveTo(-scale * 0.2, scale * 0.15);
      g.lineTo(-scale * 0.2, scale * 0.85);
      g.moveTo(scale * 0.2, scale * 0.15);
      g.lineTo(scale * 0.2, scale * 0.85);
      g.strokePath();
    } else {
      g.strokeRoundedRect(-scale * 0.6, -scale * 0.55, scale * 1.2, scale * 1.35, scale * 0.2);
      g.beginPath();
      g.moveTo(-scale * 0.6, -scale * 0.1);
      g.lineTo(scale * 0.6, -scale * 0.1);
      g.moveTo(-scale * 0.6, scale * 0.35);
      g.lineTo(scale * 0.6, scale * 0.35);
      g.strokePath();
    }
  }

  private drawStartMarker(g: Phaser.GameObjects.Graphics, size: number): void {
    const radius = size * 0.21;
    g.fillStyle(BACKGROUND, 1);
    g.fillCircle(0, 0, radius);
    g.lineStyle(Math.max(1.5, size * 0.032), START, 1);
    g.strokeCircle(0, 0, radius);
    g.beginPath();
    g.moveTo(-radius * 0.55, 0);
    g.lineTo(radius * 0.55, 0);
    g.moveTo(0, -radius * 0.55);
    g.lineTo(0, radius * 0.55);
    g.strokePath();
    g.fillStyle(START, 1);
    g.fillCircle(0, 0, Math.max(2, size * 0.045));
  }

  private drawFinishMarker(g: Phaser.GameObjects.Graphics, size: number, wet: boolean): void {
    const radius = size * 0.21;
    const color = wet ? FINISH : PIPE;
    g.fillStyle(BACKGROUND, 1);
    g.fillCircle(0, 0, radius);
    g.lineStyle(Math.max(1.5, size * 0.032), color, 1);
    g.strokeCircle(0, 0, radius);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(wet ? radius * 0.5 : -radius * 0.5, -radius * 0.5);
    g.strokePath();
    g.fillStyle(color, 1);
    g.fillCircle(0, 0, Math.max(2, size * 0.045));
  }

  private drawDashedArm(g: Phaser.GameObjects.Graphics, bit: number, length: number, width: number): void {
    const [rowDelta, colDelta] = deltaFor(bit);
    g.lineStyle(width, HINT, 0.9);
    for (let start = 4; start < length; start += 8) {
      const end = Math.min(length, start + 4);
      g.beginPath();
      g.moveTo(colDelta * start, rowDelta * start);
      g.lineTo(colDelta * end, rowDelta * end);
      g.strokePath();
    }
  }

  private drawFrame(dstWet: boolean): void {
    const g = this.frame;
    if (!g) return;
    const { left, top, size } = this.board;
    const level = this.session.level;
    g.clear();
    g.fillStyle(SURFACE, 0.55);
    g.fillRoundedRect(left - 6, top - 6, size + 12, size + 12, 14);
    g.lineStyle(1, EDGE, 1);
    g.strokeRoundedRect(left - 4, top - 4, size + 8, size + 8, 12);

    this.drawConnector(g, level.srcSide, level.src[0], level.src[1], START);
    this.drawConnector(g, level.dstSide, level.dst[0], level.dst[1], dstWet ? FINISH : PIPE);

    this.finishLabel?.setColor(dstWet ? FINISH_TEXT : MUTED_TEXT);
    this.placeLabel(this.startLabel, level.srcSide, level.src[0], level.src[1]);
    this.placeLabel(this.finishLabel, level.dstSide, level.dst[0], level.dst[1]);
  }

  private connectorAnchor(side: string, row: number, col: number): { x: number; y: number; outerX: number; outerY: number } {
    const { left, top, cell, size } = this.board;
    const x = left + (col + 0.5) * cell;
    const y = top + (row + 0.5) * cell;
    const reach = Math.max(14, cell * 0.34);
    if (side === "L") return { x, y, outerX: left - reach, outerY: y };
    if (side === "R") return { x, y, outerX: left + size + reach, outerY: y };
    if (side === "T") return { x, y, outerX: x, outerY: top - reach };
    return { x, y, outerX: x, outerY: top + size + reach };
  }

  private drawConnector(g: Phaser.GameObjects.Graphics, side: string, row: number, col: number, color: number): void {
    const { x, y, outerX, outerY } = this.connectorAnchor(side, row, col);
    const edgeX = side === "L" ? this.board.left : side === "R" ? this.board.left + this.board.size : x;
    const edgeY = side === "T" ? this.board.top : side === "B" ? this.board.top + this.board.size : y;
    g.lineStyle(Math.max(5, this.board.cell * 0.13), color, 1);
    g.beginPath();
    g.moveTo(edgeX, edgeY);
    g.lineTo(outerX, outerY);
    g.strokePath();
    g.fillStyle(color, 1);
    g.fillCircle(outerX, outerY, Math.max(3, this.board.cell * 0.07));
  }

  private placeLabel(label: Phaser.GameObjects.Text | null, side: string, row: number, col: number): void {
    if (!label) return;
    const { outerX, outerY } = this.connectorAnchor(side, row, col);
    const midX = (outerX + (side === "L" ? this.board.left : side === "R" ? this.board.left + this.board.size : outerX)) / 2;
    if (side === "L" || side === "R") label.setOrigin(0.5, 1).setPosition(midX, outerY - 8);
    else if (side === "T") label.setOrigin(0.5, 1).setPosition(outerX, outerY - 6);
    else label.setOrigin(0.5, 0).setPosition(outerX, outerY + 6);
  }

  private drawCursor(): void {
    const g = this.cursor;
    if (!g) return;
    const { left, top, cell } = this.board;
    g.clear();
    g.lineStyle(2, CURSOR, 0.9);
    this.drawDashedRect(g, left + this.selected.c * cell + 2, top + this.selected.r * cell + 2, cell - 4, cell - 4, 5);
  }

  private drawDashedRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    dash: number,
  ): void {
    const step = dash * 2;
    for (let offset = 0; offset < width; offset += step) {
      const end = Math.min(width, offset + dash);
      g.beginPath();
      g.moveTo(x + offset, y);
      g.lineTo(x + end, y);
      g.moveTo(x + offset, y + height);
      g.lineTo(x + end, y + height);
      g.strokePath();
    }
    for (let offset = 0; offset < height; offset += step) {
      const end = Math.min(height, offset + dash);
      g.beginPath();
      g.moveTo(x, y + offset);
      g.lineTo(x, y + end);
      g.moveTo(x + width, y + offset);
      g.lineTo(x + width, y + end);
      g.strokePath();
    }
  }

  /* ------------------------------ interaction -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-UP", () => this.moveSelection(-1, 0));
    keyboard.on("keydown-W", () => this.moveSelection(-1, 0));
    keyboard.on("keydown-DOWN", () => this.moveSelection(1, 0));
    keyboard.on("keydown-S", () => this.moveSelection(1, 0));
    keyboard.on("keydown-LEFT", () => this.moveSelection(0, -1));
    keyboard.on("keydown-A", () => this.moveSelection(0, -1));
    keyboard.on("keydown-RIGHT", () => this.moveSelection(0, 1));
    keyboard.on("keydown-D", () => this.moveSelection(0, 1));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.rotateSelected(false);
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.rotateSelected(false);
    });
    keyboard.on("keydown-E", () => this.rotateSelected(false));
    keyboard.on("keydown-Q", () => this.rotateSelected(true));
    keyboard.on("keydown-V", () => {
      const on = this.toggleHint();
      this.toast(on ? "Solution hint on" : "Solution hint off");
    });
    keyboard.on("keydown-R", () => {
      if (this.guardInput()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True when the key event belongs to a focused shell control, not the game. */
  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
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

  private handlePointer(row: number, col: number, pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput()) return;
    this.selected = { r: row, c: col };
    this.drawCursor();
    this.rotateCell(row, col, pointer.rightButtonDown());
  }

  private handleHover(row: number, col: number): void {
    if (!this.guardInput()) return;
    if (this.selected.r === row && this.selected.c === col) return;
    this.selected = { r: row, c: col };
    this.drawCursor();
  }

  private moveSelection(rowDelta: number, colDelta: number): void {
    if (!this.guardInput()) return;
    this.selected = {
      r: Math.max(0, Math.min(SIZE - 1, this.selected.r + rowDelta)),
      c: Math.max(0, Math.min(SIZE - 1, this.selected.c + colDelta)),
    };
    this.drawCursor();
  }

  private rotateSelected(ccw: boolean): void {
    if (!this.guardInput()) return;
    this.rotateCell(this.selected.r, this.selected.c, ccw);
  }

  private rotateCell(row: number, col: number, ccw: boolean): void {
    const result = this.session.rotate(row, col, { ccw, actor: this.session.youSeat });
    if (result === "locked") this.toast("START and FINISH are locked");
    else if (result === "waste") this.toast("Waste blocks cannot rotate");
    else if (result === "empty") this.toast("Empty cell");
    else if (result === "not-turn") this.toast(this.session.isBotTurn ? "The bot is thinking..." : "Not your turn");
    else if (result === "not-playing") this.toast("The round is over - restart to play again");
    if (result !== "ok") return;

    this.animateCell(row, col, ccw);
    this.redrawBoard();
    this.updateHud();
    if (this.session.phase === "lost") this.showLost();
    this.maybeScheduleBot();
  }

  private animateCell(row: number, col: number, ccw: boolean): void {
    const node = this.cellNodes[row * SIZE + col];
    if (!node) return;
    this.tweens.killTweensOf(node.pipe);
    node.pipe.setAngle(ccw ? 90 : -90);
    this.tweens.add({ targets: node.pipe, angle: 0, duration: 150, ease: "Cubic.easeOut" });
  }

  private resetPipes(): void {
    for (const node of this.cellNodes) {
      this.tweens.killTweensOf(node.pipe);
      node.pipe.setAngle(0);
    }
  }

  /* ------------------------------ bot / results ------------------------------- */

  private maybeScheduleBot(): void {
    this.stopBot();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.isBotTurn) return;
    this.botTimer = this.time.delayedCall(900, () => {
      this.botTimer = null;
      if (!this.session.isBotTurn || this.shell.isPaused()) return;
      if (this.session.botFrozen) {
        this.session.skipBot();
        this.toast("Bot skipped (frozen) - your turn");
        this.redrawBoard();
        this.updateHud();
        return;
      }
      const move = this.session.botMove();
      if (move) this.animateCell(move.r, move.c, false);
      this.redrawBoard();
      this.updateHud();
      if (this.session.phase === "lost") this.showLost();
    });
  }

  private stopBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex} endless` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("status", session.cheated || this.hintOn ? `${session.statusText} \u00b7 CHEAT` : session.statusText);
    this.shell.setChip("turns", session.unlimited ? "\u221e" : String(session.turns));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("flow", String(flowCells(session.level).size));
    this.shell.setChip("best", session.best === null ? "\u2014" : `${session.best} mv`);
  }

  private handleWin(result: WinResult): void {
    this.resultShown = true;
    this.stopBot();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const youWon = result.winner === this.session.youSeat;
      const title = youWon
        ? result.cheated
          ? "Connected (cheat)"
          : result.best
            ? "New best!"
            : "Pipe connected!"
        : "Bot connected first";
      const body = youWon
        ? `Level ${result.level} cleared in ${result.moves} moves` +
          (result.cheated ? " with cheats - no best saved." : result.best ? " - a new best!" : ".")
        : "The bot completed the flow first. Replay the level and try again.";
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (youWon) actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  private showLost(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    this.stopBot();
    this.time.delayedCall(320, () => {
      if (this.session.phase !== "lost") return;
      this.shell.showDialog("result", {
        title: "Out of moves",
        body: "The shared move budget ran out before the water reached FINISH. Replay the level and trace the blue flow from START.",
        actions: [{ label: "Replay", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "12px",
          color: "#ffffff",
          backgroundColor: "#0f172a",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(60);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 18);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
