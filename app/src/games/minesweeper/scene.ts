/*
 * Phaser view for minesweeper. All rules live in logic.ts/session.ts; this
 * file draws the board and turns pointer/keyboard/pad input into actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { type Cell, neighborCount } from "./logic";
import { MinesweeperSession, formatTime, type LoseResult, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const PANEL = tokenColor("color-surface", "dark") ?? 0x111a30;
const EDGE = tokenColor("color-border", "dark") ?? 0x334155;
const HINT = tokenColor("color-warning", "dark") ?? 0xf59e0b;

const HIDDEN_FILL = 0x1e293b;
const HIDDEN_EDGE = 0x334155;
const OPEN_FILL = 0x0f172a;
const OPEN_EDGE = 0x1e293b;
const DEAD_FILL = 0x7f1d1d;
const DEAD_EDGE = 0xef4444;
const MINE_INK = 0xcbd5e1;
const BAD_FLAG = 0xef4444;
const GOOD_FLAG = 0xfbbf24;
const MUTED = tokenValue("color-text-muted", "dark");

/** Legacy number palette, ported from Gaming/minesweeper.js. */
const NUM_COLORS = [
  "",
  "#93c5fd",
  "#86efac",
  "#fca5a5",
  "#c4b5fd",
  "#fbbf24",
  "#67e8f9",
  "#f9a8d4",
  "#cbd5e1",
] as const;

const RAYS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [0.71, -0.71],
  [0.71, 0.71],
  [-0.71, -0.71],
  [-0.71, 0.71],
];

interface CellNode {
  rect: Phaser.GameObjects.Rectangle;
  marks: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export interface MinesweeperSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for minesweeper. */
export class MinesweeperScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MinesweeperSceneHooks;
  private readonly session: MinesweeperSession;
  private readonly cellNodes: CellNode[] = [];
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private cursorRect: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private cursor: Cell = { x: 0, y: 0 };
  private showCursor = false;
  private hintCell: Cell | null = null;
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 32 };

  constructor(shell: GameShell, hooks: MinesweeperSceneHooks) {
    super("minesweeper");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MinesweeperSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardPanel = this.add.graphics().setDepth(0);
    this.cursorRect = this.add.graphics().setDepth(5);
    this.buildCells();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick();

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      open: this.shell.consumePress(0, "open"),
      flag: this.shell.consumePress(0, "flag"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.guard()) return;
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.open) this.activateCursor();
    if (pressed.flag) {
      this.session.toggleFlagMode();
      this.updateHud();
    }
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  get xrayOn(): boolean {
    return this.session.cheatXray;
  }

  get freezeOn(): boolean {
    return this.session.cheatFreeze;
  }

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

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.previous();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hint(): void {
    if (!this.guard()) return;
    const cell = this.session.hint();
    if (!cell) {
      this.toast("No hidden cell left");
      return;
    }
    this.hintCell = cell;
    this.cursor = { ...cell };
    this.showCursor = true;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintTimer = null;
      this.hintCell = null;
      this.syncCells();
    });
    this.syncCells();
  }

  toggleXray(): void {
    this.session.toggleXray();
    this.syncCells();
    this.updateHud();
  }

  toggleFreeze(): void {
    const frozen = this.session.toggleFreeze();
    this.toast(frozen ? "Timer frozen" : "Timer running");
    this.updateHud();
  }

  flagAll(): void {
    if (!this.session.flagAll()) return;
    this.syncCells();
    this.updateHud();
  }

  revealAll(): void {
    const outcome = this.session.revealAll(this.cursor);
    if (outcome === "ignored") return;
    this.syncCells();
    this.updateHud();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private guard(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown-UP", () => this.moveCursor(0, -1));
      keyboard.on("keydown-DOWN", () => this.moveCursor(0, 1));
      keyboard.on("keydown-LEFT", () => this.moveCursor(-1, 0));
      keyboard.on("keydown-RIGHT", () => this.moveCursor(1, 0));
      keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
        if (this.isUiTarget(event)) return;
        event.preventDefault();
        this.activateCursor();
      });
      keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
        if (this.isUiTarget(event)) return;
        this.activateCursor();
      });
      keyboard.on("keydown-F", () => this.flagCursor());
      keyboard.on("keydown-I", () => this.hint());
      keyboard.on("keydown-R", () => {
        if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
          this.restartLevel();
        }
      });
      keyboard.on("keydown-N", () => {
        if (this.guard()) this.nextLevel();
      });
      keyboard.on("keydown-B", () => {
        if (this.guard()) this.prevLevel();
      });
      keyboard.on("keydown-H", () => this.toggleHelp());
      keyboard.on("keydown-C", () => this.toggleCheats());
      keyboard.addCapture("UP,DOWN,LEFT,RIGHT");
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

  private buildCells(): void {
    for (const node of this.cellNodes) {
      node.rect.destroy();
      node.marks.destroy();
      node.label.destroy();
      node.hit.destroy();
    }
    this.cellNodes.length = 0;

    const { cols, rows } = this.session.level;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const rect = this.add.rectangle(0, 0, 10, 10, HIDDEN_FILL).setStrokeStyle(1, HIDDEN_EDGE).setDepth(1);
        const marks = this.add.graphics().setDepth(2);
        const label = this.add
          .text(0, 0, "", { fontFamily: "monospace", fontStyle: "bold", fontSize: "16px", color: MUTED })
          .setOrigin(0.5)
          .setDepth(3);
        const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(4);
        hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          if (!this.guard()) return;
          if (pointer.rightButtonDown()) this.flagAt(x, y);
          else this.tapAt(x, y);
        });
        this.cellNodes.push({ rect, marks, label, hit });
      }
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const { cols, rows } = this.session.level;
    const margin = 18;
    const cell = Math.max(10, Math.min((width - margin * 2) / cols, (height - margin * 2) / rows, 56));
    const boardWidth = cell * cols;
    const boardHeight = cell * rows;
    const left = (width - boardWidth) / 2;
    const top = (height - boardHeight) / 2;
    this.metrics = { left, top, cell };

    this.boardPanel?.clear();
    if (this.boardPanel) {
      this.boardPanel.fillStyle(PANEL, 1);
      this.boardPanel.fillRoundedRect(left - 8, top - 8, boardWidth + 16, boardHeight + 16, 12);
      this.boardPanel.lineStyle(1, EDGE, 0.9);
      this.boardPanel.strokeRoundedRect(left - 8, top - 8, boardWidth + 16, boardHeight + 16, 12);
    }

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const node = this.cellNodes[y * cols + x];
        if (!node) continue;
        const cx = left + (x + 0.5) * cell;
        const cy = top + (y + 0.5) * cell;
        node.rect.setPosition(cx, cy).setSize(Math.max(4, cell - 2), Math.max(4, cell - 2));
        node.marks.setPosition(cx, cy);
        node.label.setPosition(cx, cy).setFontSize(Math.max(9, Math.floor(cell * 0.52)));
        const hitSize = Math.max(4, cell);
        node.hit.setPosition(cx, cy).setSize(hitSize, hitSize);
        const hitArea = node.hit.input?.hitArea;
        if (hitArea instanceof Phaser.Geom.Rectangle) {
          hitArea.width = hitSize;
          hitArea.height = hitSize;
        }
      }
    }
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x, 0, cols - 1),
      y: Phaser.Math.Clamp(this.cursor.y, 0, rows - 1),
    };
    this.positionToast();
    this.syncCells();
  }

  /* -------------------------------- rendering -------------------------------- */

  private syncCells(): void {
    const state = this.session.state;
    const { cols, rows } = this.session.level;
    const over = this.session.over;
    const xray = this.session.cheatXray;
    const scale = this.metrics.cell / 30;

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const node = this.cellNodes[y * cols + x];
        if (!node) continue;
        const revealed = Boolean(state.revealed[y]?.[x]);
        const flagged = Boolean(state.flags[y]?.[x]);
        const mine = Boolean(state.mines[y]?.[x]);
        const dead = revealed && x === this.session.deadX && y === this.session.deadY;

        node.marks.clear();
        node.label.setText("");

        if (revealed) {
          node.rect.setFillStyle(dead ? DEAD_FILL : OPEN_FILL);
          node.rect.setStrokeStyle(dead ? 1.5 : 1, dead ? DEAD_EDGE : OPEN_EDGE);
          if (mine) {
            this.drawMine(node.marks, scale);
          } else {
            const count = neighborCount(state.mines, x, y);
            if (count > 0) {
              node.label.setText(String(count)).setColor(NUM_COLORS[count] ?? "#e2e8f0");
            }
          }
        } else {
          node.rect.setFillStyle(HIDDEN_FILL);
          node.rect.setStrokeStyle(1, HIDDEN_EDGE);
          if (flagged) {
            this.drawFlag(node.marks, scale, over && !mine);
          } else if (mine && over) {
            this.drawMine(node.marks, scale);
          } else if (mine && xray) {
            node.marks.fillStyle(BAD_FLAG, 0.18);
            node.marks.fillRoundedRect(
              -this.metrics.cell / 2 + 2,
              -this.metrics.cell / 2 + 2,
              this.metrics.cell - 4,
              this.metrics.cell - 4,
              4,
            );
            node.marks.lineStyle(1, BAD_FLAG, 0.45);
            node.marks.strokeRoundedRect(
              -this.metrics.cell / 2 + 2,
              -this.metrics.cell / 2 + 2,
              this.metrics.cell - 4,
              this.metrics.cell - 4,
              4,
            );
          }
        }

        if (this.hintCell && this.hintCell.x === x && this.hintCell.y === y) {
          node.marks.lineStyle(2.5, HINT, 1);
          node.marks.strokeRoundedRect(
            -this.metrics.cell / 2 + 1,
            -this.metrics.cell / 2 + 1,
            this.metrics.cell - 2,
            this.metrics.cell - 2,
            4,
          );
        }
      }
    }
    this.drawCursor();
  }

  private drawMine(graphics: Phaser.GameObjects.Graphics, scale: number): void {
    graphics.lineStyle(Math.max(1, 2 * scale), MINE_INK, 1);
    for (const [dx, dy] of RAYS) {
      graphics.lineBetween(dx * 8.5 * scale, dy * 8.5 * scale, dx * 12.5 * scale, dy * 12.5 * scale);
    }
    graphics.fillStyle(MINE_INK, 1);
    graphics.fillCircle(0, 0, 7 * scale);
    graphics.fillStyle(0x0b1020, 0.55);
    graphics.fillCircle(-2.4 * scale, -2.4 * scale, 1.6 * scale);
  }

  private drawFlag(graphics: Phaser.GameObjects.Graphics, scale: number, wrong: boolean): void {
    const main = wrong ? BAD_FLAG : GOOD_FLAG;
    const line = wrong ? 0xfca5a5 : 0xe2e8f0;
    graphics.lineStyle(Math.max(1, 2 * scale), line, 1);
    graphics.lineBetween(-4 * scale, -9 * scale, -4 * scale, 9 * scale);
    graphics.fillStyle(main, 1);
    graphics.fillTriangle(-3 * scale, -8 * scale, 7 * scale, -4 * scale, -3 * scale, 0);
    graphics.lineStyle(Math.max(1, 2 * scale), line, 1);
    graphics.lineBetween(-8 * scale, 9 * scale, 2 * scale, 9 * scale);
    if (wrong) {
      graphics.lineStyle(Math.max(1, 2.4 * scale), BAD_FLAG, 1);
      graphics.lineBetween(-8 * scale, -8 * scale, 8 * scale, 8 * scale);
      graphics.lineBetween(8 * scale, -8 * scale, -8 * scale, 8 * scale);
    }
  }

  private drawCursor(): void {
    const graphics = this.cursorRect;
    if (!graphics) return;
    graphics.clear();
    const { cols, rows } = this.session.level;
    if (!this.showCursor || this.session.over || this.cursor.x < 0 || this.cursor.y < 0) return;
    if (this.cursor.x >= cols || this.cursor.y >= rows) return;
    const { left, top, cell } = this.metrics;
    const cx = left + this.cursor.x * cell;
    const cy = top + this.cursor.y * cell;
    graphics.lineStyle(2.2, 0xf59e0b, 1);
    graphics.strokeRoundedRect(cx + 1, cy + 1, cell - 2, cell - 2, 4);
  }

  /* ---------------------------------- input ---------------------------------- */

  private moveCursor(dx: number, dy: number): void {
    if (!this.guard()) return;
    const { cols, rows } = this.session.level;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, cols - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, rows - 1),
    };
    this.showCursor = true;
    this.drawCursor();
  }

  private activateCursor(): void {
    if (!this.guard()) return;
    this.showCursor = true;
    this.tapAt(this.cursor.x, this.cursor.y);
  }

  private flagCursor(): void {
    if (!this.guard()) return;
    this.flagAt(this.cursor.x, this.cursor.y);
  }

  private tapAt(x: number, y: number): void {
    if (!this.guard()) return;
    this.cursor = { x, y };
    this.clearHint();
    if (this.session.flagMode) {
      this.session.toggleFlag(x, y);
    } else {
      this.session.reveal(x, y);
    }
    this.syncCells();
    this.updateHud();
  }

  private flagAt(x: number, y: number): void {
    if (!this.guard()) return;
    this.cursor = { x, y };
    this.clearHint();
    this.session.toggleFlag(x, y);
    this.syncCells();
    this.updateHud();
  }

  private clearHint(): void {
    if (!this.hintCell) return;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintCell = null;
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > 100 ? `${session.levelIndex}/∞` : `${session.levelIndex}/100`);
    this.shell.setChip("board", `${session.level.cols}x${session.level.rows}`);
    this.shell.setChip("mines", String(session.minesLeft));
    this.shell.setChip("cleared", String(session.cleared));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.best === null ? "—" : formatTime(session.best));
    this.shell.setChip(
      "status",
      session.phase === "won"
        ? "WON"
        : session.phase === "lost"
          ? "LOST"
          : session.phase === "ready"
            ? "READY"
            : session.flagMode
              ? "FLAG ON"
              : "PLAYING",
    );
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
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 16);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.campaignComplete ? "Campaign complete!" : "Level clear!";
      const suffix = result.cheated ? " Cheat run: no best time saved." : result.best ? " New best time!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} (${this.session.level.name}, ${this.session.level.cols}x${this.session.level.rows}, ` +
          `${this.session.level.mines} mines) cleared in ${formatTime(result.timeSec)}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.time.delayedCall(550, () => {
      if (this.session.phase !== "lost" || this.session.levelIndex !== result.level) return;
      this.shell.showDialog("result", {
        title: "Boom",
        body:
          `You hit a mine on level ${result.level} (${this.session.level.name}) after ${formatTime(result.timeSec)}. ` +
          "Every mine is now shown; wrong flags are crossed out in red.",
        actions: [
          { label: "Previous level", onClick: () => this.prevLevel() },
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
        ],
      });
    });
  }

  private rebuild(): void {
    this.clearHint();
    this.cursor = { x: Math.floor(this.session.level.cols / 2), y: Math.floor(this.session.level.rows / 2) };
    this.showCursor = false;
    this.buildCells();
    this.layout();
    this.updateHud();
  }
}
