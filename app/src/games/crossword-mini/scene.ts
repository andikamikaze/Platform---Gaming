import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { GRID_SIZE, type CrosswordSlot, type Direction } from "./logic";
import { CrosswordMiniSession, type PlaceResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;
/* No hex token for the soft accent; a muted blue that sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#0b1120";

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  [..."ZXCVBNM", "word", "del"],
];

export interface CrosswordSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CellNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  letter: Phaser.GameObjects.Text;
  num: Phaser.GameObjects.Text;
}

interface ClueNode {
  slot: CrosswordSlot;
  text: Phaser.GameObjects.Text;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  key: string;
}

interface Metrics {
  cell: number;
  gridLeft: number;
  gridTop: number;
  gridSize: number;
  clueX: number;
  clueY: number;
  clueWidth: number;
  clueHeight: number;
  keyTop: number;
  keyHeight: number;
  boardH: number;
}

/** Phaser view for crossword-mini; rules and progress live in logic.ts/session.ts. */
export class CrosswordMiniScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CrosswordSceneHooks;
  private readonly session: CrosswordMiniSession;

  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly cellNodes: CellNode[] = [];
  private clueHeaders: Partial<Record<Direction, Phaser.GameObjects.Text>> = {};
  private clueNodes: Record<Direction, ClueNode[]> = { across: [], down: [] };
  private readonly keyNodes: KeyNode[] = [];

  private keyboardVisible = false;
  private flashIndex: number | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private peekTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private metrics: Metrics = {
    cell: 56,
    gridLeft: 0,
    gridTop: 0,
    gridSize: 280,
    clueX: 0,
    clueY: 0,
    clueWidth: 200,
    clueHeight: 120,
    keyTop: 0,
    keyHeight: 34,
    boardH: 0,
  };

  constructor(shell: GameShell, hooks: CrosswordSceneHooks) {
    super("crossword-mini");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CrosswordMiniSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.keyboardVisible =
      typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true;

    this.boardGfx = this.add.graphics();
    this.buildCells();
    this.buildKeyboard();
    this.toastText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "11px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5)
      .setAlpha(0)
      .setDepth(20);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      window.removeEventListener("keydown", this.captureLetter, true);
      this.cancelTimers();
    });

    this.rebuildLevel();
  }

  update(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      dir: this.shell.consumePress(0, "dir"),
      next: this.shell.consumePress(0, "next"),
      del: this.shell.consumePress(0, "del"),
      hint: this.shell.consumePress(0, "hint"),
      keys: this.shell.consumePress(0, "keys"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    let changed = false;
    if (pressed.up) {
      this.session.moveSelection(-1, 0);
      changed = true;
    }
    if (pressed.down) {
      this.session.moveSelection(1, 0);
      changed = true;
    }
    if (pressed.left) {
      this.session.moveSelection(0, -1);
      changed = true;
    }
    if (pressed.right) {
      this.session.moveSelection(0, 1);
      changed = true;
    }
    if (pressed.dir) {
      this.session.toggleDir();
      changed = true;
    }
    if (pressed.next) {
      this.session.nextWord(false);
      changed = true;
    }
    if (pressed.del) {
      this.session.retreat();
      changed = true;
    }
    if (pressed.keys) this.toggleKeyboard();
    if (pressed.hint) this.hint();
    if (changed) this.render();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    this.scene.resume();
    for (const control of ["up", "down", "left", "right", "dir", "next", "del", "hint", "keys"]) {
      this.shell.consumePress(0, control);
    }
    this.render();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildLevel();
  }

  /* -------------------------------- cheats ------------------------------- */

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const index = this.session.revealLetter();
    if (index === null) return;
    this.render();
    this.flashHint(index);
  }

  revealWordCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const targets = this.session.revealWord();
    if (!targets.length) return;
    this.render();
    const last = targets[targets.length - 1];
    if (last !== undefined) this.flashHint(last);
  }

  peekCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const duration = this.session.peek();
    if (!duration) return;
    this.render();
    this.peekTimer?.remove(false);
    this.peekTimer = this.time.delayedCall(duration + 30, () => {
      this.peekTimer = null;
      this.render();
    });
  }

  solveCheat(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.solveGrid();
    this.render();
    this.updateHud();
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuildLevel(): void {
    this.cancelResult();
    this.cancelFlash();
    this.peekTimer?.remove(false);
    this.peekTimer = null;

    for (const header of Object.values(this.clueHeaders)) header?.destroy();
    for (const node of [...this.clueNodes.across, ...this.clueNodes.down]) node.text.destroy();
    this.clueHeaders = {};
    this.clueNodes = { across: [], down: [] };

    for (const dir of ["across", "down"] as const) {
      this.clueHeaders[dir] = this.add
        .text(0, 0, dir === "across" ? "ACROSS" : "DOWN", {
          fontFamily: MONO_FONT,
          fontSize: "11px",
          color: TEXT_ACCENT,
          fontStyle: "bold",
        })
        .setOrigin(0, 0);
      for (const slot of this.session.puzzle[dir]) {
        const text = this.add
          .text(0, 0, `${slot.n}. ${slot.clue}`, {
            fontFamily: UI_FONT,
            fontSize: "12px",
            color: TEXT_INK,
            wordWrap: { width: 160 },
          })
          .setOrigin(0, 0)
          .setInteractive({ useHandCursor: true });
        text.on("pointerdown", () => {
          if (!this.canPlay()) return;
          this.session.selectCell(this.session.firstEmptyOf(slot), dir);
          this.render();
        });
        this.clueNodes[dir].push({ slot, text });
      }
    }

    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
    this.updateHud();
    this.showToast(
      this.session.levelIndex > CAMPAIGN_LEVELS
        ? `Endless ${this.session.levelIndex} - solve the 5x5 grid`
        : `Level ${this.session.levelIndex}/${CAMPAIGN_LEVELS} - solve the 5x5 grid`,
    );
  }

  private render(): void {
    const session = this.session;
    const slot = session.currentSlot();
    const wordCells = new Set<number>(slot ? slot.cells : []);
    const peeking = session.isPeeking();
    const playable = !session.over;

    for (let i = 0; i < this.cellNodes.length; i += 1) {
      const node = this.cellNodes[i];
      if (!node) continue;
      const black = session.puzzle.solution[i] === null;
      if (black) {
        node.bg.setFillStyle(BACKGROUND, 1).setStrokeStyle(1, BACKGROUND, 0);
        node.letter.setText("");
        node.num.setText("");
        continue;
      }

      const selected = i === session.sel && playable;
      const inWord = wordCells.has(i) && i !== session.sel && playable;
      const value = session.filled[i] ?? "";
      const ghost = !value && peeking;
      const flaring = this.flashIndex === i;

      node.letter.setText(value || (ghost ? session.puzzle.solution[i] ?? "" : ""));
      node.letter.setAlpha(ghost ? 0.4 : 1);
      node.letter.setFontStyle(ghost ? "italic" : "bold");
      node.letter.setColor(selected ? TEXT_ON_ACCENT : TEXT_INK);
      node.num.setText(session.puzzle.numbers[i] ? String(session.puzzle.numbers[i]) : "");
      node.num.setColor(selected ? TEXT_ON_ACCENT : TEXT_MUTED);

      node.bg.setFillStyle(
        flaring ? DANGER : selected ? ACCENT : inWord ? ACCENT_SOFT : SURFACE,
        1,
      );
      node.bg.setStrokeStyle(selected ? 2 : 1, flaring ? DANGER : selected ? ACCENT : EDGE, 1);
    }

    for (const dir of ["across", "down"] as const) {
      for (const node of this.clueNodes[dir]) {
        const done = node.slot.cells.every((cell) => session.filled[cell]);
        const active = slot !== null && slot.dir === dir && slot.n === node.slot.n;
        node.text.setColor(active ? TEXT_ACCENT : TEXT_INK);
        node.text.setAlpha(done ? 0.5 : 1);
      }
    }

    for (const node of this.keyNodes) {
      node.bg.setAlpha(playable ? 1 : 0.4);
      node.label.setAlpha(playable ? 1 : 0.4);
    }
  }

  private drawBoard(): void {
    const gfx = this.boardGfx;
    if (!gfx) return;
    const { gridLeft, gridTop, gridSize } = this.metrics;
    gfx.clear();
    gfx.fillStyle(SURFACE_MUTED, 1);
    gfx.fillRoundedRect(gridLeft - 6, gridTop - 6, gridSize + 12, gridSize + 12, 12);
    gfx.lineStyle(1, EDGE, 1);
    gfx.strokeRoundedRect(gridLeft - 6, gridTop - 6, gridSize + 12, gridSize + 12, 12);
  }

  private positionCells(): void {
    const { cell, gridLeft, gridTop } = this.metrics;
    const inner = Math.max(8, cell - 4);
    this.cellNodes.forEach((node, index) => {
      const row = Math.floor(index / GRID_SIZE);
      const col = index % GRID_SIZE;
      node.container.setPosition(gridLeft + (col + 0.5) * cell, gridTop + (row + 0.5) * cell);
      node.bg.setSize(inner, inner);
      node.letter.setFontSize(Math.max(10, Math.floor(cell * 0.42)));
      node.num
        .setFontSize(Math.max(7, Math.floor(cell * 0.16)))
        .setPosition(-inner / 2 + 3, -inner / 2 + 2);
    });
  }

  private layoutClues(): void {
    const { clueX, clueY, clueWidth, clueHeight } = this.metrics;
    const gap = 10;
    const columnWidth = Math.max(60, (clueWidth - gap) / 2);
    const blocks: Array<{ dir: Direction; header: Phaser.GameObjects.Text | undefined; nodes: ClueNode[] }> = [
      { dir: "across", header: this.clueHeaders.across, nodes: this.clueNodes.across },
      { dir: "down", header: this.clueHeaders.down, nodes: this.clueNodes.down },
    ];

    const estimate = (text: string, font: number): number => {
      const charsPerLine = Math.max(8, Math.floor(columnWidth / (font * 0.58)));
      const lines = Math.max(1, Math.ceil(text.length / charsPerLine));
      return lines * (font + 3);
    };

    let font = Phaser.Math.Clamp(Math.round(clueWidth * 0.03), 9, 13);
    for (let attempt = 0; attempt < 6; attempt += 1) {
      let needed = 0;
      for (const block of blocks) {
        let height = 18;
        for (const node of block.nodes) height += estimate(node.text.text, font) + 5;
        needed = Math.max(needed, height);
      }
      if (needed <= clueHeight || font <= 8) break;
      font -= 1;
    }

    blocks.forEach((block, column) => {
      const x = clueX + column * (columnWidth + gap);
      let y = clueY;
      block.header?.setPosition(x, y).setFontSize(Math.max(9, font - 1));
      y += 18;
      for (const node of block.nodes) {
        node.text.setPosition(x, y).setFontSize(font).setWordWrapWidth(columnWidth).setLineSpacing(2);
        node.text.setVisible(y < clueY + clueHeight + font);
        y += estimate(node.text.text, font) + 5;
      }
    });
  }

  private layoutKeyboard(): void {
    if (!this.keyboardVisible) return;
    const width = this.scale.width;
    const { keyTop, keyHeight } = this.metrics;
    const gap = 4;
    const unit = Math.min(46, (width - 28 - gap * 9) / 10);
    KEY_ROWS.forEach((row, rowIndex) => {
      const widths = row.map((key) => (key === "word" || key === "del" ? unit * 1.6 : unit));
      const total = widths.reduce((sum, value) => sum + value, 0) + gap * (row.length - 1);
      let x = width / 2 - total / 2;
      const y = keyTop + rowIndex * (keyHeight + gap);
      row.forEach((key, index) => {
        const node = this.keyNodes.find((entry) => entry.key === key);
        const keyWidth = widths[index] ?? unit;
        if (node) {
          node.container.setPosition(x + keyWidth / 2, y + keyHeight / 2);
          node.bg.setSize(keyWidth, keyHeight);
          node.label.setFontSize(Math.max(9, Math.round(keyHeight * 0.34)));
        }
        x += keyWidth + gap;
      });
    });
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const margin = Phaser.Math.Clamp(Math.round(width * 0.02), 10, 18);
    /* The shared touch pad floats over the bottom of the stage. */
    const padBand = Math.min(150, Math.max(84, height * 0.17));
    const contentH = Math.max(180, height - padBand);
    const keyboardH = this.keyboardVisible ? Math.min(138, contentH * 0.32) : 0;
    const boardH = Math.max(140, contentH - keyboardH);
    const sideBySide = width >= 760 && width / height >= 1.05;

    const gridSize = sideBySide
      ? Math.max(160, Math.min(boardH - margin * 2, width * 0.5, 480))
      : Math.max(140, Math.min(width - margin * 2, boardH * 0.54, 400));
    const cell = gridSize / GRID_SIZE;

    let gridLeft: number;
    let gridTop: number;
    let clueX: number;
    let clueY: number;
    let clueWidth: number;
    let clueHeight: number;

    if (sideBySide) {
      gridLeft = margin;
      gridTop = Math.max(margin, (boardH - gridSize) / 2);
      clueX = gridLeft + gridSize + margin;
      clueY = margin;
      clueWidth = Math.max(120, width - clueX - margin);
      clueHeight = Math.max(80, boardH - margin * 2);
    } else {
      gridLeft = (width - gridSize) / 2;
      gridTop = margin;
      clueX = margin;
      clueY = gridTop + gridSize + margin;
      clueWidth = Math.max(120, width - margin * 2);
      clueHeight = Math.max(60, boardH - clueY - margin);
    }

    this.metrics = {
      cell,
      gridLeft,
      gridTop,
      gridSize,
      clueX,
      clueY,
      clueWidth,
      clueHeight,
      keyTop: boardH + 4,
      keyHeight: Math.max(24, (keyboardH - 16) / 3 - 4),
      boardH,
    };

    this.drawBoard();
    this.positionCells();
    this.layoutClues();
    this.layoutKeyboard();
    this.toastText?.setPosition(width / 2, Math.max(20, boardH - 12));
    this.render();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("letters", String(session.score));
    this.shell.setChip("misses", String(session.misses));
    this.shell.setChip("left", String(session.left()));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", session.statusLabel);
  }

  /* -------------------------------- effects ------------------------------- */

  private flashCell(index: number): void {
    this.cancelFlash();
    this.flashIndex = index;
    this.render();
    this.flashTimer = this.time.delayedCall(620, () => {
      this.flashTimer = null;
      if (this.flashIndex !== index) return;
      this.flashIndex = null;
      this.render();
    });
  }

  private cancelFlash(): void {
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.flashIndex = null;
  }

  private flashHint(index: number): void {
    const { cell, gridLeft, gridTop } = this.metrics;
    const row = Math.floor(index / GRID_SIZE);
    const col = index % GRID_SIZE;
    const rect = this.add
      .rectangle(gridLeft + col * cell + 2, gridTop + row * cell + 2, cell - 4, cell - 4)
      .setOrigin(0, 0)
      .setStrokeStyle(3, ACCENT, 1);
    this.tweens.add({
      targets: rect,
      alpha: 0.15,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => rect.destroy(),
    });
  }

  private showToast(message: string): void {
    const toast = this.toastText;
    if (!toast) return;
    toast.setText(message).setAlpha(1);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1700, () => {
      this.toastTimer = null;
      toast.setAlpha(0);
    });
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(500, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;

      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = result.cheated
        ? "Grid solved (assist)"
        : milestone
          ? "Campaign complete!"
          : endless
            ? "Endless level clear!"
            : "Puzzle complete";
      const parts = [
        `Level ${result.level}`,
        `${result.score} letters`,
        `${result.misses} miss${result.misses === 1 ? "" : "es"}`,
      ];
      if (result.cheated) parts.push("assist used - best score not saved");
      else if (result.best) parts.push("New best!");
      if (milestone) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        {
          label: milestone ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" · "), actions });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private cancelTimers(): void {
    this.cancelFlash();
    this.cancelResult();
    this.peekTimer?.remove(false);
    this.peekTimer = null;
    this.toastTimer?.remove(false);
    this.toastTimer = null;
  }

  /* -------------------------------- input -------------------------------- */

  private buildCells(): void {
    for (let index = 0; index < GRID_SIZE * GRID_SIZE; index += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.handleCellPointer(index));
      const letter = this.add
        .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "18px", color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0.5);
      const num = this.add
        .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "8px", color: TEXT_MUTED, fontStyle: "bold" })
        .setOrigin(0, 0);
      const container = this.add.container(0, 0, [bg, letter, num]);
      this.cellNodes.push({ container, bg, letter, num });
    }
  }

  private buildKeyboard(): void {
    for (const row of KEY_ROWS) {
      for (const key of row) {
        const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
        bg.setInteractive({ useHandCursor: true });
        bg.on("pointerdown", () => this.pressKey(key));
        bg.on("pointerover", () => this.hoverKey(key, true));
        bg.on("pointerout", () => this.hoverKey(key, false));
        const label = this.add
          .text(0, 0, key === "word" ? "Word" : key === "del" ? "Del" : key, {
            fontFamily: UI_FONT,
            fontSize: "12px",
            color: TEXT_INK,
            fontStyle: "bold",
          })
          .setOrigin(0.5);
        const container = this.add.container(0, 0, [bg, label]);
        container.setVisible(this.keyboardVisible);
        this.keyNodes.push({ container, bg, label, key });
      }
    }
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    window.addEventListener("keydown", this.captureLetter, true);
  }

  /**
   * Letters are gameplay input while solving. The capture listener runs before
   * the shared shell's KeyP pause shortcut, so P types a letter; Shift turns
   * H/C/P/R back into shortcuts (legacy behavior).
   */
  private readonly captureLetter = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[a-zA-Z]$/.test(event.key)) return;
    const lower = event.key.toLowerCase();
    if (event.shiftKey && (lower === "h" || lower === "c" || lower === "p" || lower === "r")) return;
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.tryPlace(event.key.toUpperCase());
  };

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (target instanceof HTMLElement && target.closest("button") && (event.key === "Enter" || event.key === " ")) {
      return;
    }

    const typing = this.canPlay();
    const shortcut = event.shiftKey || !typing;

    if (event.code === "KeyH" && shortcut) {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC" && shortcut) {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyR" && shortcut) {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (this.handleDialogEnter()) {
        event.preventDefault();
        return;
      }
      if (this.shell.isPaused()) return;
      if (this.session.over) {
        event.preventDefault();
        this.nextLevel();
        return;
      }
      if (this.canPlay()) {
        event.preventDefault();
        this.session.toggleDir();
        this.render();
      }
      return;
    }

    if (!this.canPlay()) return;
    switch (event.code) {
      case "ArrowLeft":
        this.session.moveSelection(0, -1);
        break;
      case "ArrowRight":
        this.session.moveSelection(0, 1);
        break;
      case "ArrowUp":
        this.session.moveSelection(-1, 0);
        break;
      case "ArrowDown":
        this.session.moveSelection(1, 0);
        break;
      case "Backspace":
        this.session.retreat();
        break;
      case "Tab":
        this.session.nextWord(event.shiftKey);
        break;
      default:
        return;
    }
    event.preventDefault();
    this.render();
  }

  private handleDialogEnter(): boolean {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return true;
    }
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return true;
    }
    if (!this.shell.isDialogOpen("result")) return false;
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest("[data-shell-dialogs]")) return false;
    this.nextLevel();
    return true;
  }

  private handleCellPointer(index: number): void {
    if (!this.canPlay()) return;
    if (this.session.puzzle.solution[index] === null) return;
    if (index === this.session.sel) this.session.toggleDir();
    else this.session.selectCell(index);
    this.render();
  }

  private pressKey(key: string): void {
    if (!this.canPlay()) return;
    if (key === "del") {
      this.session.retreat();
      this.render();
      return;
    }
    if (key === "word") {
      this.session.nextWord(false);
      this.render();
      return;
    }
    this.tryPlace(key);
  }

  private hoverKey(key: string, over: boolean): void {
    const node = this.keyNodes.find((entry) => entry.key === key);
    if (!node || !this.canPlay()) return;
    node.bg.setFillStyle(over ? SURFACE_MUTED : SURFACE);
  }

  private tryPlace(letter: string): void {
    const result: PlaceResult = this.session.place(letter);
    this.render();
    if (result.kind === "wrong") {
      this.flashCell(result.index);
      this.showToast("Not quite - try another letter");
    } else if (result.kind === "correct") {
      this.showToast("Correct - keep going");
    }
  }

  private toggleKeyboard(): void {
    this.keyboardVisible = !this.keyboardVisible;
    for (const node of this.keyNodes) node.container.setVisible(this.keyboardVisible);
    this.layout();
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

  private canPlay(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.session.over;
  }
}
