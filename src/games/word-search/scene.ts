import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { SIZE, type Cell } from "./logic";
import { WordSearchSession, formatTime, type SelectResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
/* No hex token for the soft accent; a muted blue that sits on the dark surface. */
const ACCENT_SOFT = 0x22314d;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";

const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "cancel", "hint"] as const;

export interface WordSearchSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  gridLeft: number;
  gridTop: number;
  cell: number;
  gridSize: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  messageX: number;
  messageY: number;
  messageWidth: number;
}

interface WordNode {
  word: Phaser.GameObjects.Text;
  clue: Phaser.GameObjects.Text;
  index: number;
}

/** Phaser view for word-search; rules and progress live in logic.ts/session.ts. */
export class WordSearchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WordSearchSceneHooks;
  private readonly session: WordSearchSession;

  private cellGfx: Phaser.GameObjects.Graphics | null = null;
  private themeText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private readonly cellTexts: Phaser.GameObjects.Text[] = [];
  private readonly hitRects: Phaser.GameObjects.Rectangle[] = [];
  private wordNodes: WordNode[] = [];

  private metrics: Metrics = {
    gridLeft: 0,
    gridTop: 0,
    cell: 32,
    gridSize: 320,
    panelX: 0,
    panelY: 0,
    panelW: 200,
    panelH: 200,
    messageX: 0,
    messageY: 0,
    messageWidth: 320,
  };

  private dragging = false;
  private padVisible = true;
  private flashCells: Cell[] = [];
  private flashOk = true;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: WordSearchSceneHooks) {
    super("word-search");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WordSearchSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.cellGfx = this.add.graphics();
    this.buildCells();

    this.themeText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "13px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0, 0);
    this.hintText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_WARNING })
      .setOrigin(0, 0);
    this.messageText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "10px", color: TEXT_MUTED })
      .setOrigin(0, 0)
      .setMaxLines(1);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.cancelFlash();
      this.cancelResult();
    });

    this.rebuildLevel();
    if (this.session.consumeHelpPrompt()) this.hooks.onHelp();
  }

  update(): void {
    this.session.setFrozen(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      ok: this.shell.consumePress(0, "ok"),
      cancel: this.shell.consumePress(0, "cancel"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.ok) this.confirmSelection();
    if (pressed.cancel) {
      this.session.cancelSelection();
      this.render();
    }
    if (pressed.hint) this.hintNow();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    this.scene.resume();
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
    this.render();
    this.updateHud();
  }

  restartLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildLevel();
  }

  /* -------------------------------- cheats ------------------------------- */

  hintNow(): void {
    if (!this.canPlay()) return;
    if (!this.session.hintNow()) return;
    this.render();
    this.updateHud();
  }

  autoFindCheat(): void {
    if (!this.canPlay()) return;
    this.afterSelection(this.session.autoFind());
  }

  solveCheat(): void {
    if (!this.canPlay()) return;
    this.session.solveAll();
    this.render();
    this.updateHud();
  }

  toggleRevealCheat(): boolean {
    const revealed = this.session.toggleReveal();
    this.render();
    return revealed;
  }

  isRevealed(): boolean {
    return this.session.revealed;
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuildLevel(): void {
    this.cancelFlash();
    this.cancelResult();
    for (const node of this.wordNodes) {
      node.word.destroy();
      node.clue.destroy();
    }
    this.wordNodes = [];

    this.session.level.words.forEach((entry, index) => {
      const word = this.add
        .text(0, 0, entry.word, { fontFamily: MONO_FONT, fontSize: "13px", color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0, 0);
      const clue = this.add
        .text(0, 0, entry.clue, { fontFamily: UI_FONT, fontSize: "10px", color: TEXT_MUTED })
        .setOrigin(0, 0);
      this.wordNodes.push({ word, clue, index });
    });

    if (this.themeText) {
      const index = this.session.levelIndex;
      this.themeText.setText(
        index <= CAMPAIGN_LEVELS ? `Level ${index} · ${this.session.level.theme}` : `Endless ${index} · ${this.session.level.theme}`,
      );
    }

    this.layout();
    this.updateHud();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const margin = Phaser.Math.Clamp(Math.round(width * 0.02), 10, 18);
    /* The shared touch pad floats over the bottom of the stage. */
    const padBand = Math.min(150, Math.max(84, height * 0.17));
    const contentH = Math.max(200, height - padBand);
    const sideBySide = width >= 600 && width / height >= 1.05;

    let gridSize: number;
    let gridLeft: number;
    let gridTop: number;
    let panelX: number;
    let panelY: number;
    let panelW: number;
    let panelH: number;
    let messageX: number;
    let messageY: number;
    let messageWidth: number;

    if (sideBySide) {
      gridSize = Math.max(160, Math.min(contentH - margin * 2, width * 0.52, 520));
      gridLeft = margin;
      gridTop = margin + Math.max(0, (contentH - margin * 2 - gridSize) / 2);
      panelX = gridLeft + gridSize + margin * 2;
      panelY = margin;
      panelW = Math.max(140, width - panelX - margin);
      panelH = contentH - margin * 2;
      messageX = gridLeft;
      messageY = gridTop + gridSize + 6;
      messageWidth = gridSize;
    } else {
      gridSize = Math.max(150, Math.min(width - margin * 2, contentH * 0.56, 440));
      gridLeft = (width - gridSize) / 2;
      gridTop = margin;
      messageX = margin;
      messageY = gridTop + gridSize + 5;
      messageWidth = width - margin * 2;
      panelX = margin;
      panelY = messageY + 18;
      panelW = width - margin * 2;
      panelH = Math.max(70, contentH - panelY - margin);
    }

    const cell = gridSize / SIZE;
    this.metrics = {
      gridLeft,
      gridTop,
      cell,
      gridSize,
      panelX,
      panelY,
      panelW,
      panelH,
      messageX,
      messageY,
      messageWidth,
    };

    this.positionCells();
    this.layoutPanel();
    this.render();
  }

  private layoutPanel(): void {
    const { panelX, panelY, panelW, panelH, messageX, messageY, messageWidth } = this.metrics;
    this.themeText?.setPosition(panelX, panelY).setFontSize(13);

    const count = this.wordNodes.length;
    const columns = panelW >= 430 && count > 3 ? 2 : 1;
    const rows = Math.max(1, Math.ceil(count / columns));
    const itemH = Math.max(24, Math.min(46, (panelH - 46) / rows));

    this.wordNodes.forEach((node, position) => {
      const column = Math.floor(position / rows);
      const row = position % rows;
      const x = panelX + column * (panelW / columns);
      const y = panelY + 22 + row * itemH;
      node.word.setPosition(x, y).setFontSize(13);
      node.clue
        .setPosition(x, y + 15)
        .setFontSize(10)
        .setWordWrapWidth(Math.max(60, panelW / columns - 12));
    });

    const listBottom = panelY + 22 + rows * itemH;
    this.hintText?.setPosition(panelX, listBottom + 2).setFontSize(10).setWordWrapWidth(panelW);
    this.messageText?.setPosition(messageX, messageY).setFontSize(10).setWordWrapWidth(messageWidth);
  }

  private positionCells(): void {
    const { gridLeft, gridTop, cell } = this.metrics;
    this.hitRects.forEach((rect, index) => {
      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      rect.setPosition(gridLeft + (col + 0.5) * cell, gridTop + (row + 0.5) * cell);
      rect.setSize(cell, cell);
    });
  }

  private render(): void {
    const gfx = this.cellGfx;
    if (!gfx) return;
    const { gridLeft, gridTop, cell } = this.metrics;
    gfx.clear();

    const foundCells = new Set<string>();
    const revealCells = new Set<string>();
    this.session.level.placements.forEach((placement, index) => {
      const target = this.session.found[index] ? foundCells : this.session.revealed ? revealCells : null;
      if (!target) return;
      for (const [row, col] of placement.cells) target.add(`${row},${col}`);
    });

    const hintCells = new Set<string>();
    for (const hint of this.session.hints) {
      if (!this.session.isFound(hint.word)) hintCells.add(`${hint.row},${hint.col}`);
    }

    const selection = new Set<string>();
    for (const [row, col] of this.session.selectionCells()) selection.add(`${row},${col}`);

    const flash = new Set<string>();
    for (const [row, col] of this.flashCells) flash.add(`${row},${col}`);

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const key = `${row},${col}`;
        const x = gridLeft + col * cell;
        const y = gridTop + row * cell;
        const inset = Math.max(1, cell * 0.05);
        const size = cell - inset * 2;
        const radius = Math.max(3, cell * 0.12);

        let fill = SURFACE;
        let fillAlpha = 1;
        let stroke = EDGE;
        let strokeAlpha = 1;
        let strokeWidth = 1;

        if (foundCells.has(key)) {
          fill = SUCCESS;
          fillAlpha = 0.2;
          stroke = SUCCESS;
        } else if (revealCells.has(key)) {
          fill = WARNING;
          fillAlpha = 0.12;
          stroke = WARNING;
          strokeAlpha = 0.6;
        }
        if (selection.has(key) && !foundCells.has(key)) {
          fill = ACCENT_SOFT;
          fillAlpha = 1;
          stroke = ACCENT;
          strokeWidth = 1.5;
        }
        if (flash.has(key)) {
          fill = this.flashOk ? SUCCESS : DANGER;
          fillAlpha = 0.45;
          stroke = this.flashOk ? SUCCESS : DANGER;
        }

        gfx.fillStyle(fill, fillAlpha);
        gfx.fillRoundedRect(x + inset, y + inset, size, size, radius);
        gfx.lineStyle(strokeWidth, stroke, strokeAlpha);
        gfx.strokeRoundedRect(x + inset, y + inset, size, size, radius);

        if (hintCells.has(key)) {
          gfx.lineStyle(Math.max(2, cell * 0.06), WARNING, 1);
          gfx.strokeRoundedRect(x + inset + 2, y + inset + 2, size - 4, size - 4, Math.max(2, radius - 2));
        }
        if (this.session.cursor[0] === row && this.session.cursor[1] === col && !this.session.over) {
          gfx.lineStyle(2, ACCENT, 1);
          gfx.strokeRoundedRect(x + 1, y + 1, cell - 2, cell - 2, radius);
        }
      }
    }

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const text = this.cellTexts[row * SIZE + col];
        if (!text) continue;
        const key = `${row},${col}`;
        text.setPosition(gridLeft + (col + 0.5) * cell, gridTop + (row + 0.5) * cell);
        text.setFontSize(Math.max(10, Math.floor(cell * 0.48)));
        let color = TEXT_INK;
        if (foundCells.has(key)) color = TEXT_SUCCESS;
        else if (revealCells.has(key) || hintCells.has(key)) color = TEXT_WARNING;
        else if (selection.has(key)) color = TEXT_ACCENT;
        text.setColor(color);
        text.setText(this.session.level.grid[row]?.[col] ?? "");
      }
    }

    for (const node of this.wordNodes) {
      const entry = this.session.level.words[node.index];
      const done = entry ? this.session.isFound(entry.word) : false;
      node.word.setColor(done ? TEXT_SUCCESS : TEXT_INK).setAlpha(done ? 0.6 : 1);
      node.clue.setAlpha(done ? 0.35 : 0.8);
      const placement = this.session.level.placements[node.index];
      const first = placement?.cells[0];
      node.clue.setText(
        this.session.revealed && !done && first
          ? `R${first[0] + 1}·C${first[1] + 1} · ${entry?.clue ?? ""}`
          : entry?.clue ?? "",
      );
    }

    this.hintText?.setText(
      this.session.hints.length
        ? this.session.hints.map((hint) => `${hint.word} starts at R${hint.row + 1}·C${hint.col + 1}`).join("\n")
        : "",
    );
    this.messageText?.setText(this.session.message);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("found", `${session.foundCount}/${session.total}`);
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.bestLabel);
    this.shell.setChip("status", this.shell.isPaused() ? "Paused" : session.statusLabel);
  }

  /* -------------------------------- input -------------------------------- */

  private buildCells(): void {
    for (let index = 0; index < SIZE * SIZE; index += 1) {
      const text = this.add
        .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "18px", color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0.5);
      this.cellTexts.push(text);

      const row = Math.floor(index / SIZE);
      const col = index % SIZE;
      const rect = this.add.rectangle(0, 0, 10, 10, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.handleCellDown([row, col]));
      this.hitRects.push(rect);
    }
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
  }

  private cellAt(x: number, y: number): Cell | null {
    const { gridLeft, gridTop, cell } = this.metrics;
    const col = Math.floor((x - gridLeft) / cell);
    const row = Math.floor((y - gridTop) / cell);
    if (row < 0 || row >= SIZE || col < 0 || col >= SIZE) return null;
    return [row, col];
  }

  private handleCellDown(cell: Cell): void {
    if (!this.canPlay()) return;
    this.dragging = true;
    this.session.pointerDown(cell);
    this.render();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging || !pointer.isDown) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (!cell) return;
    this.session.pointerMove(cell);
    this.render();
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragging = false;
    const result = this.session.pointerUp(this.cellAt(pointer.x, pointer.y));
    this.afterSelection(result);
  }

  private moveCursor(rowDelta: number, colDelta: number): void {
    this.session.moveCursor(rowDelta, colDelta);
    this.render();
  }

  private confirmSelection(): void {
    this.afterSelection(this.session.confirm());
  }

  private afterSelection(result: SelectResult): void {
    if ((result.kind === "found" || result.kind === "miss") && result.cells.length) {
      this.flash(result.cells, result.kind === "found");
    }
    this.render();
    this.updateHud();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (event.code === "KeyH" || event.key === "?") {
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
    if (event.code === "KeyG") {
      event.preventDefault();
      this.togglePad();
      return;
    }

    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" || event.code === "Space") {
        if (this.handleDialogEnter()) event.preventDefault();
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.moveCursor(-1, 0);
        break;
      case "ArrowDown":
      case "KeyS":
        this.moveCursor(1, 0);
        break;
      case "ArrowLeft":
      case "KeyA":
        this.moveCursor(0, -1);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveCursor(0, 1);
        break;
      case "Enter":
      case "Space":
        this.confirmSelection();
        break;
      case "Backspace":
      case "KeyX":
        this.session.cancelSelection();
        this.render();
        break;
      default:
        return;
    }
    event.preventDefault();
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

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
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

  /* -------------------------------- effects ------------------------------- */

  private flash(cells: Cell[], ok: boolean): void {
    if (!cells.length) return;
    this.cancelFlash();
    this.flashCells = cells;
    this.flashOk = ok;
    this.render();
    this.flashTimer = this.time.delayedCall(650, () => {
      this.flashTimer = null;
      this.flashCells = [];
      this.render();
    });
  }

  private cancelFlash(): void {
    this.flashTimer?.remove(false);
    this.flashTimer = null;
    this.flashCells = [];
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      if (this.session.levelIndex !== result.level) return;

      const milestone = result.level === CAMPAIGN_LEVELS;
      const endless = result.level > CAMPAIGN_LEVELS;
      const title = milestone ? "Campaign complete!" : endless ? "Endless level clear!" : "Level complete!";
      const parts = [`Level ${result.level}: all ${this.session.total} words found in ${formatTime(result.timeSec)}.`];
      if (result.best) parts.push("New best time!");
      if (milestone) parts.push("Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        {
          label: milestone ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ];
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
