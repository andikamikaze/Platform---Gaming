import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { matchesClue } from "./logic";
import { MAX_MISTAKES, NonogramSession, formatTime, type MarkResult, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD_BG = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const FILL = tokenColor("color-text", "dark") ?? 0xe5e7eb;
const ACCENT = tokenColor("color-warning", "dark") ?? 0xf59e0b;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x22c55e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
const MUTED = tokenColor("color-text-muted", "dark") ?? 0x94a3b8;
const TEXT = tokenValue("color-text", "dark");

interface BoardMetrics {
  left: number;
  top: number;
  gridX: number;
  gridY: number;
  cell: number;
  clueFont: number;
  rowStep: number;
  colStep: number;
  boardW: number;
  boardH: number;
}

export interface NonogramSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for nonogram; all rules live in logic.ts/session.ts. */
export class NonogramScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: NonogramSceneHooks;
  private readonly session: NonogramSession;

  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private cellGfx: Phaser.GameObjects.Graphics | null = null;
  private clueLayer: Phaser.GameObjects.Container | null = null;
  private hitLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;

  private rowClueTexts: Phaser.GameObjects.Text[][] = [];
  private colClueTexts: Phaser.GameObjects.Text[][] = [];
  private cellRects: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    gridX: 0,
    gridY: 0,
    cell: 24,
    clueFont: 12,
    rowStep: 15,
    colStep: 16,
    boardW: 0,
    boardH: 0,
  };

  private cursor = { x: 0, y: 0 };
  private showCursor = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: NonogramSceneHooks) {
    super("nonogram");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new NonogramSession({
      onWin: (result) => this.handleWin(result),
      onLose: () => this.handleLose(),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.boardGfx = this.add.graphics();
    this.cellGfx = this.add.graphics();
    this.clueLayer = this.add.container(0, 0);
    this.hitLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);

    this.buildLevel();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(): void {
    this.session.tick();
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      fill: this.shell.consumePress(0, "fill"),
      mark: this.shell.consumePress(0, "mark"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.fill) this.actAtCursor(false);
    if (pressed.mark) this.actAtCursor(true);
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
    this.updateHud();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.buildLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.buildLevel();
  }

  toggleXMode(): void {
    this.session.toggleXMode();
    this.updateHud();
  }

  /* -------------------------------- cheats ------------------------------- */

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const point = this.session.revealCell();
    if (!point) return;
    this.render();
    this.flashHint(point.x, point.y);
  }

  completeRowCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.completeRow() === null) return;
    this.render();
    this.updateHud();
  }

  solveCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.solvePicture();
    this.render();
    this.updateHud();
  }

  clearMistakesCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.clearMistakes();
    this.updateHud();
  }

  resetTimeCheat(): void {
    if (this.shell.isPaused()) return;
    this.session.resetTime();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildLevel(): void {
    this.cancelResult();
    this.tweens.killAll();
    this.clueLayer?.removeAll(true);
    this.hitLayer?.removeAll(true);
    this.fxLayer?.removeAll(true);
    this.rowClueTexts = [];
    this.colClueTexts = [];
    this.cellRects = [];
    this.cursor = { x: 0, y: 0 };
    this.showCursor = false;

    const width = this.session.width;
    const height = this.session.height;

    for (let y = 0; y < height; y += 1) {
      const clues = this.session.rowClues[y] ?? [];
      const list = clues.length > 0 ? clues : [0];
      const texts = list.map((value) => this.makeClueText(value));
      for (const text of texts) this.clueLayer?.add(text);
      this.rowClueTexts.push(texts);
    }
    for (let x = 0; x < width; x += 1) {
      const clues = this.session.colClues[x] ?? [];
      const list = clues.length > 0 ? clues : [0];
      const texts = list.map((value) => this.makeClueText(value));
      for (const text of texts) this.clueLayer?.add(text);
      this.colClueTexts.push(texts);
    }

    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const rect = this.add
          .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });
        rect.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleCellPointer(x, y, pointer));
        this.hitLayer?.add(rect);
        this.cellRects.push(rect);
      }
    }

    this.layout();
    this.updateHud();
  }

  private makeClueText(value: number): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, String(value), {
        fontFamily: "monospace",
        fontSize: "12px",
        fontStyle: "bold",
        color: TEXT,
      })
      .setOrigin(0.5);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const cols = this.session.width;
    const rows = this.session.height;
    if (cols < 1 || rows < 1) return;

    const maxRow = Math.max(1, ...this.session.rowClues.map((clue) => clue.length));
    const maxCol = Math.max(1, ...this.session.colClues.map((clue) => clue.length));
    const margin = 14;

    let clueFont = 12;
    let cell = 24;
    for (let pass = 0; pass < 3; pass += 1) {
      const rowSpace = maxRow * (clueFont + 3) + 10;
      const colSpace = maxCol * (clueFont + 4) + 8;
      cell = Math.max(
        10,
        Math.min((width - margin * 2 - rowSpace) / cols, (height - margin * 2 - colSpace) / rows, 54),
      );
      clueFont = Math.max(8, Math.min(16, Math.floor(cell * 0.42)));
    }

    const rowStep = clueFont + 3;
    const colStep = clueFont + 4;
    const rowSpace = maxRow * rowStep + 10;
    const colSpace = maxCol * colStep + 8;
    const boardW = rowSpace + cols * cell;
    const boardH = colSpace + rows * cell;
    const left = (width - boardW) / 2;
    const top = (height - boardH) / 2;

    this.metrics = {
      left,
      top,
      gridX: left + rowSpace,
      gridY: top + colSpace,
      cell,
      clueFont,
      rowStep,
      colStep,
      boardW,
      boardH,
    };

    this.drawBoard();
    this.positionClues();
    this.positionCells();
    this.render();
  }

  private drawBoard(): void {
    const gfx = this.boardGfx;
    if (!gfx) return;
    const { left, top, boardW, boardH, gridX, gridY, cell } = this.metrics;
    const cols = this.session.width;
    const rows = this.session.height;

    gfx.clear();
    gfx.fillStyle(BOARD_BG, 1);
    gfx.fillRoundedRect(left - 10, top - 10, boardW + 20, boardH + 20, 14);
    gfx.lineStyle(1, BORDER, 1);
    gfx.strokeRoundedRect(left - 10, top - 10, boardW + 20, boardH + 20, 14);

    for (let index = 0; index <= cols; index += 1) {
      const x = gridX + index * cell;
      const major = index === 0 || index === cols || index % 5 === 0;
      gfx.lineStyle(major ? 2 : 1, BORDER, major ? 1 : 0.4);
      gfx.lineBetween(x, gridY, x, gridY + rows * cell);
    }
    for (let index = 0; index <= rows; index += 1) {
      const y = gridY + index * cell;
      const major = index === 0 || index === rows || index % 5 === 0;
      gfx.lineStyle(major ? 2 : 1, BORDER, major ? 1 : 0.4);
      gfx.lineBetween(gridX, y, gridX + cols * cell, y);
    }
  }

  private positionClues(): void {
    const { gridX, gridY, cell, clueFont, rowStep, colStep } = this.metrics;

    this.rowClueTexts.forEach((texts, y) => {
      const count = texts.length;
      texts.forEach((text, k) => {
        text.setFontSize(clueFont);
        text.setPosition(gridX - 10 - (count - k) * rowStep + rowStep / 2, gridY + y * cell + cell / 2);
      });
    });

    this.colClueTexts.forEach((texts, x) => {
      const count = texts.length;
      texts.forEach((text, j) => {
        text.setFontSize(clueFont);
        text.setPosition(gridX + x * cell + cell / 2, gridY - 8 - (count - j) * colStep + colStep / 2);
      });
    });
  }

  private positionCells(): void {
    const { gridX, gridY, cell } = this.metrics;
    const cols = this.session.width;
    this.cellRects.forEach((rect, index) => {
      const x = index % cols;
      const y = Math.floor(index / cols);
      rect.setPosition(gridX + (x + 0.5) * cell, gridY + (y + 0.5) * cell);
      rect.setScale(cell / 10);
    });
  }

  private render(): void {
    this.renderCells();
    this.renderClues();
  }

  private renderCells(): void {
    const gfx = this.cellGfx;
    if (!gfx) return;
    const { gridX, gridY, cell } = this.metrics;
    const cols = this.session.width;
    const rows = this.session.height;
    const phase = this.session.phase;

    gfx.clear();
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const px = gridX + x * cell;
        const py = gridY + y * cell;
        const mark = this.session.markAt(x, y);
        const wanted = this.session.solution[y]?.[x] === 1;

        if (phase !== "playing") {
          if (wanted) {
            gfx.fillStyle(phase === "won" ? SUCCESS : ACCENT, phase === "won" ? 0.85 : 0.22);
            gfx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
          }
          continue;
        }

        if (mark === 1) {
          gfx.fillStyle(FILL, 1);
          gfx.fillRect(px + 1, py + 1, cell - 2, cell - 2);
        } else if (mark === 2) {
          const inset = Math.max(2, cell * 0.26);
          gfx.lineStyle(Math.max(1.5, cell * 0.06), MUTED, 0.9);
          gfx.lineBetween(px + inset, py + inset, px + cell - inset, py + cell - inset);
          gfx.lineBetween(px + cell - inset, py + inset, px + inset, py + cell - inset);
        }
      }
    }

    if (this.showCursor && phase === "playing") {
      gfx.lineStyle(2, ACCENT, 1);
      gfx.strokeRect(
        gridX + this.cursor.x * cell + 1.5,
        gridY + this.cursor.y * cell + 1.5,
        cell - 3,
        cell - 3,
      );
    }
  }

  private renderClues(): void {
    const rows = this.session.height;
    const cols = this.session.width;

    for (let y = 0; y < rows; y += 1) {
      const clues = this.session.rowClues[y] ?? [];
      const dim = matchesClue(this.session.marks[y] ?? [], clues);
      for (const text of this.rowClueTexts[y] ?? []) text.setAlpha(dim ? 0.35 : 1);
    }
    for (let x = 0; x < cols; x += 1) {
      const clues = this.session.colClues[x] ?? [];
      const column: number[] = [];
      for (let y = 0; y < rows; y += 1) column.push(this.session.markAt(x, y) === 1 ? 1 : 0);
      const dim = matchesClue(column, clues);
      for (const text of this.colClueTexts[x] ?? []) text.setAlpha(dim ? 0.35 : 1);
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("size", `${session.width}×${session.height} · ${session.level.name}`);
    this.shell.setChip("filled", `${session.filledCount}/${session.width * session.height}`);
    this.shell.setChip("mistakes", `${session.mistakes}/${MAX_MISTAKES}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    const best = session.best;
    this.shell.setChip("best", best ? String(best.score) : "—");
    this.shell.setChip("status", this.statusLabel());
  }

  private statusLabel(): string {
    if (this.session.phase === "won") return "WIN";
    if (this.session.phase === "lost") return "LOSE";
    if (this.shell.isPaused()) return "PAUSED";
    if (this.session.xMode) return "X MODE";
    return "PLAYING";
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", this.handleKey, this);
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (event.code === "KeyX") {
      event.preventDefault();
      this.toggleXMode();
      return;
    }
    if (event.code === "KeyN" && this.session.phase === "won") {
      this.nextLevel();
      return;
    }

    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" || event.code === "Space") {
        if (this.shell.isDialogOpen("help")) {
          this.shell.hideDialog("help");
          event.preventDefault();
        } else if (this.shell.isDialogOpen("cheats")) {
          this.shell.hideDialog("cheats");
          event.preventDefault();
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
        this.moveCursor(0, -1);
        event.preventDefault();
        break;
      case "ArrowDown":
        this.moveCursor(0, 1);
        event.preventDefault();
        break;
      case "ArrowLeft":
        this.moveCursor(-1, 0);
        event.preventDefault();
        break;
      case "ArrowRight":
        this.moveCursor(1, 0);
        event.preventDefault();
        break;
      case "Space":
      case "Enter":
        this.actAtCursor(false);
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private moveCursor(dx: number, dy: number): void {
    this.showCursor = true;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, this.session.width - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, this.session.height - 1),
    };
    this.renderCells();
  }

  private actAtCursor(forceMark: boolean): void {
    this.showCursor = true;
    const result = this.session.act(this.cursor.x, this.cursor.y, forceMark);
    this.afterAction(result, this.cursor.x, this.cursor.y);
  }

  private handleCellPointer(x: number, y: number, pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing") return;
    this.cursor = { x, y };
    this.showCursor = true;
    const result = pointer.rightButtonDown() ? this.session.mark(x, y) : this.session.act(x, y);
    this.afterAction(result, x, y);
  }

  private afterAction(result: MarkResult, x: number, y: number): void {
    if (result === "wrong") this.flashCell(x, y);
    this.render();
    this.updateHud();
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

  /* -------------------------------- effects ------------------------------- */

  private flashCell(x: number, y: number): void {
    const { gridX, gridY, cell } = this.metrics;
    const rect = this.add
      .rectangle(gridX + x * cell + 1, gridY + y * cell + 1, cell - 2, cell - 2, DANGER, 0.55)
      .setOrigin(0, 0);
    this.fxLayer?.add(rect);
    this.tweens.add({
      targets: rect,
      alpha: 0,
      duration: 550,
      ease: "Quad.easeOut",
      onComplete: () => rect.destroy(),
    });
  }

  private flashHint(x: number, y: number): void {
    const { gridX, gridY, cell } = this.metrics;
    const rect = this.add
      .rectangle(gridX + x * cell + 1, gridY + y * cell + 1, cell - 2, cell - 2)
      .setOrigin(0, 0)
      .setStrokeStyle(3, ACCENT, 1);
    this.fxLayer?.add(rect);
    this.tweens.add({
      targets: rect,
      alpha: 0.15,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => rect.destroy(),
    });
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const title = result.cheated
        ? "Picture complete (assist)"
        : result.campaignComplete
          ? "Campaign complete!"
          : "Picture complete";
      const parts = [
        `Level ${result.level} "${result.name}" solved in ${formatTime(result.timeSec)} with ` +
          `${result.mistakes} mistake${result.mistakes === 1 ? "" : "s"}.`,
        `Score ${result.score}.`,
      ];
      if (result.cheated) parts.push("Assist used: best score not saved.");
      else if (result.best) parts.push("New best!");
      if (result.campaignComplete) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Play again", onClick: () => this.restartLevel() },
        {
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless 101" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private handleLose(): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(900, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Too many mistakes",
        body: "Five cells were filled that do not belong to the picture. The hidden picture is shown faintly behind the board.",
        actions: [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
