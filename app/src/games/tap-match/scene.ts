import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { GROUP_MIN, SIZE, type Tile } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TapMatchSession, type MatchResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD_BG = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;

/** Legacy tile palette: red, blue, green, amber, purple. */
const TILE_COLORS = [0xef4444, 0x3b82f6, 0x22c55e, 0xf59e0b, 0xa855f7] as const;

const HINT_MS = 2200;

export interface TapMatchSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  k: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface CellPoint {
  r: number;
  c: number;
}

/** Phaser view for tap-match; all rules live in logic.ts/session.ts. */
export class TapMatchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: TapMatchSceneCallbacks;
  private readonly session: TapMatchSession;
  private readonly tileNodes = new Map<number, TileNode>();
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private cursorRect: Phaser.GameObjects.Graphics | null = null;
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 48 };
  private cursor: CellPoint = { r: 3, c: 3 };
  private showCursor = false;
  private hintNodes: TileNode[] = [];
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: TapMatchSceneCallbacks = {}) {
    super("tap-match");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new TapMatchSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics();
    this.cursorRect = this.add.graphics();
    this.layout();
    this.syncBoard(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(): void {
    this.pollPad();
    this.updateBot();
  }

  setPaused(paused: boolean): void {
    this.cancelBot();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetBoard();
    this.updateHud();
  }

  addPointsCheat(): void {
    this.session.addPoints();
    this.refreshAfterAction();
  }

  addMovesCheat(): void {
    this.session.addMoves();
    this.refreshAfterAction();
  }

  shuffleCheat(): void {
    this.session.shuffleCheat();
    this.refreshAfterAction();
  }

  paintCheat(): void {
    this.session.paintCheat();
    this.refreshAfterAction();
  }

  skipBotCheat(): void {
    if (this.session.skipBotCheat()) this.refreshAfterAction();
  }

  winCheat(): void {
    this.session.winCheat();
    this.refreshAfterAction();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const group = this.session.hintGroup();
    if (group.length === 0) return;
    this.clearHint();
    for (const [r, c] of group) {
      const tile = this.session.board[r]?.[c];
      if (!tile) continue;
      const node = this.tileNodes.get(tile.id);
      if (!node) continue;
      node.ring.setVisible(true);
      this.hintNodes.push(node);
      this.tweens.add({ targets: node.ring, alpha: 0.25, duration: 260, yoyo: true, repeat: 3 });
    }
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.clearHint();
    });
  }

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused() || this.session.phase !== "playing";
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.shell.isDialogOpen() && !this.shell.isPaused() && this.session.phase === "playing") {
        this.showCursor = true;
        this.tapCell(this.cursor.r, this.cursor.c);
        event.preventDefault();
      }
      return;
    }
    if (this.isFrozen()) return;

    if (event.code === "ArrowUp" || event.code === "KeyW") this.moveCursor(-1, 0);
    else if (event.code === "ArrowDown" || event.code === "KeyS") this.moveCursor(1, 0);
    else if (event.code === "ArrowLeft" || event.code === "KeyA") this.moveCursor(0, -1);
    else if (event.code === "ArrowRight" || event.code === "KeyD") this.moveCursor(0, 1);
    else if (event.code === "KeyK") this.hint();
    else return;
    event.preventDefault();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }

  private pollPad(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      tap: this.shell.consumePress(0, "tap"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.tap) {
      this.showCursor = true;
      this.tapCell(this.cursor.r, this.cursor.c);
    }
    if (pressed.hint) this.hint();
  }

  private moveCursor(dr: number, dc: number): void {
    this.showCursor = true;
    this.cursor = {
      r: Phaser.Math.Clamp(this.cursor.r + dr, 0, SIZE - 1),
      c: Phaser.Math.Clamp(this.cursor.c + dc, 0, SIZE - 1),
    };
    this.drawCursor();
  }

  private tapCell(r: number, c: number): void {
    this.cursor = { r, c };
    this.drawCursor();
    if (this.isFrozen()) return;
    if (this.session.turn !== 0) {
      this.floatText(r, c, "Wait", "#fbbf24");
      return;
    }
    if (this.session.playerTap(r, c)) this.refreshAfterAction();
    else this.floatText(r, c, `${GROUP_MIN}+ same color`, "#f87171");
  }

  private tapTileId(id: number): void {
    const cell = this.cellOf(id);
    if (cell) this.tapCell(cell.r, cell.c);
  }

  private cellOf(id: number): CellPoint | null {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (this.session.board[r]?.[c]?.id === id) return { r, c };
      }
    }
    return null;
  }

  private refreshAfterAction(): void {
    this.clearHint();
    this.syncBoard();
    this.updateHud();
    const event = this.session.lastEvent;
    if (event?.t === "clear") {
      this.floatText(event.cy, event.cx, `+${event.pts}`, event.seat === 0 ? "#93c5fd" : "#fbbf24");
      if (event.shuffled) this.floatText(SIZE / 2 - 1, SIZE / 2, "Shuffled", "#fbbf24");
    } else if (event?.t === "cheat") {
      this.floatText(SIZE / 2 - 1, SIZE / 2, event.text, "#fbbf24");
    }
  }

  private updateBot(): void {
    if (this.botTimer) {
      if (this.isFrozen() || this.session.turn !== 1) this.cancelBot();
      return;
    }
    if (this.isFrozen() || this.session.turn !== 1) return;
    const delay = 750 + ((this.session.seq * 137) % 650);
    this.botTimer = this.time.delayedCall(delay, () => {
      this.botTimer = null;
      if (this.isFrozen() || this.session.turn !== 1) return;
      if (this.session.botTap()) this.refreshAfterAction();
    });
  }

  private cancelBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private resetBoard(): void {
    this.clearHint();
    this.cancelBot();
    for (const node of this.tileNodes.values()) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.tileNodes.clear();
    this.cursor = { r: 3, c: 3 };
    this.showCursor = false;
    this.syncBoard(true);
    this.drawCursor();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 20;
    const boardSize = Math.max(120, Math.min(width - margin * 2, height - margin * 2, 720));
    const cell = boardSize / SIZE;
    this.metrics = {
      left: width / 2 - boardSize / 2,
      top: height / 2 - boardSize / 2,
      cell,
    };

    const bg = this.boardBg;
    if (bg) {
      bg.clear();
      bg.fillStyle(BOARD_BG, 1);
      bg.fillRoundedRect(this.metrics.left, this.metrics.top, boardSize, boardSize, 16);
      bg.lineStyle(1, BORDER, 1);
      bg.strokeRoundedRect(this.metrics.left, this.metrics.top, boardSize, boardSize, 16);
      bg.lineStyle(1, BORDER, 0.35);
      for (let i = 1; i < SIZE; i += 1) {
        const x = this.metrics.left + i * cell;
        const y = this.metrics.top + i * cell;
        bg.lineBetween(x, this.metrics.top, x, this.metrics.top + boardSize);
        bg.lineBetween(this.metrics.left, y, this.metrics.left + boardSize, y);
      }
    }

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const tile = this.session.board[r]?.[c];
        if (!tile) continue;
        const node = this.tileNodes.get(tile.id);
        if (!node) continue;
        const center = this.cellCenter(r, c);
        node.container.setPosition(center.x, center.y);
        node.hit.setScale(cell / 10);
        this.drawFace(node);
        this.drawRing(node);
      }
    }
    if (this.cursorRect) this.children.bringToTop(this.cursorRect);
    this.drawCursor();
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: left + (c + 0.5) * cell, y: top + (r + 0.5) * cell };
  }

  private syncBoard(instant = false): void {
    const desired = new Map<number, { r: number; c: number; k: number }>();
    const newPerColumn = new Array<number>(SIZE).fill(0);
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        const tile = row[c];
        if (!tile) continue;
        desired.set(tile.id, { r, c, k: tile.k });
        if (!this.tileNodes.has(tile.id)) newPerColumn[c] = (newPerColumn[c] ?? 0) + 1;
      }
    }

    for (const [id, node] of [...this.tileNodes]) {
      if (desired.has(id)) continue;
      this.tileNodes.delete(id);
      if (instant) {
        node.container.destroy();
        continue;
      }
      this.tweens.add({
        targets: node.container,
        scaleX: 1.35,
        scaleY: 1.35,
        alpha: 0,
        duration: 180,
        onComplete: () => node.container.destroy(),
      });
    }

    for (const [id, cell] of desired) {
      const existing = this.tileNodes.get(id);
      if (!existing) {
        const spawnRow = cell.r - (newPerColumn[cell.c] ?? 0);
        this.createTile({ id, k: cell.k }, cell.r, cell.c, spawnRow, instant);
        continue;
      }
      if (existing.k !== cell.k) {
        existing.k = cell.k;
        this.drawFace(existing);
      }
      const target = this.cellCenter(cell.r, cell.c);
      if (instant) existing.container.setPosition(target.x, target.y);
      else this.tweens.add({ targets: existing.container, x: target.x, y: target.y, duration: 220, ease: "Cubic.easeOut" });
    }
    this.drawCursor();
  }

  private createTile(tile: Tile, r: number, c: number, spawnRow: number, instant: boolean): void {
    const face = this.add.graphics();
    const ring = this.add.graphics().setVisible(false);
    const hit = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.tapTileId(tile.id));
    const container = this.add.container(0, 0, [face, ring, hit]);
    hit.setScale(this.metrics.cell / 10);
    const node: TileNode = { container, face, ring, hit, k: tile.k };
    this.tileNodes.set(tile.id, node);

    const spawn = this.cellCenter(spawnRow, c);
    const target = this.cellCenter(r, c);
    container.setPosition(instant ? target.x : spawn.x, instant ? target.y : spawn.y);
    if (!instant) {
      this.tweens.add({ targets: container, x: target.x, y: target.y, duration: 260, delay: 90, ease: "Cubic.easeOut" });
    }
    this.drawFace(node);
    this.drawRing(node);
  }

  private drawFace(node: TileNode): void {
    const size = Math.max(10, this.metrics.cell * 0.84);
    const radius = size * 0.22;
    const color = TILE_COLORS[node.k % TILE_COLORS.length] ?? 0x888888;
    node.face.clear();
    node.face.fillStyle(0x000000, 0.18);
    node.face.fillRoundedRect(-size / 2, -size / 2 + size * 0.06, size, size, radius);
    node.face.fillStyle(color, 1);
    node.face.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
    node.face.fillStyle(0xffffff, 0.18);
    node.face.fillRoundedRect(-size / 2 + size * 0.1, -size / 2 + size * 0.1, size * 0.8, size * 0.22, radius * 0.5);
  }

  private drawRing(node: TileNode): void {
    const size = this.metrics.cell * 0.94;
    node.ring.clear();
    node.ring.lineStyle(Math.max(2, this.metrics.cell * 0.04), HINT, 1);
    node.ring.strokeRoundedRect(-size / 2, -size / 2, size, size, size * 0.24);
  }

  private drawCursor(): void {
    const graphics = this.cursorRect;
    if (!graphics) return;
    graphics.clear();
    if (!this.showCursor) return;
    const { cell } = this.metrics;
    const center = this.cellCenter(this.cursor.r, this.cursor.c);
    graphics.lineStyle(2, 0xffffff, 0.9);
    graphics.strokeRoundedRect(center.x - cell / 2 + 3, center.y - cell / 2 + 3, cell - 6, cell - 6, cell * 0.24);
    this.children.bringToTop(graphics);
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    for (const node of this.hintNodes) {
      this.tweens.killTweensOf(node.ring);
      node.ring.setAlpha(1).setVisible(false);
    }
    this.hintNodes = [];
  }

  private floatText(r: number, c: number, text: string, color: string): void {
    const center = this.cellCenter(r, c);
    const label = this.add
      .text(center.x, center.y, text, {
        fontFamily: "monospace",
        fontSize: "15px",
        fontStyle: "bold",
        color,
      })
      .setOrigin(0.5);
    label.setStroke("#000000", 3);
    this.tweens.add({
      targets: label,
      y: center.y - 26,
      alpha: 0,
      duration: 850,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy(),
    });
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : String(session.levelIndex),
    );
    this.shell.setChip("turn", session.phase === "over" ? "OVER" : session.turn === 0 ? "YOU" : "BOT");
    this.shell.setChip("score", String(session.scores[0]));
    this.shell.setChip("moves", String(session.movesLeft[0]));
    this.shell.setChip("bot", `${session.scores[1]} · ${session.movesLeft[1]}mv`);
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("best", String(session.unlockedLevel));
  }

  private handleResult(result: MatchResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const title = result.winner === -1 ? "Draw" : result.winner === 0 ? "You win!" : "Bot wins";
      const parts = [
        `Level ${result.level}: ${result.scores[0]} - ${result.scores[1]} (target ${result.target}).`,
      ];
      if (result.cheated) parts.push("Cheat used: progress was not saved.");
      if (result.campaignComplete) parts.push("Campaign complete! Endless levels 101+ are open.");
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.winner === 0) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Level 101+" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }
}
