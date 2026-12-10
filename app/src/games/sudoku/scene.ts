import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CELLS, candidateMask } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { SudokuSession, formatTime, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const NOTE_FONT = "'JetBrains Mono', 'Cascadia Mono', 'Consolas', monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const LINE_STRONG = 0x475569;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const ACCENT_SOFT = 0x1e2f4d;
const PEER = 0x1a2231;
const SAME = 0x213a5c;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_USER = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_HINT = tokenValue("color-warning", "dark") || "#f0b357";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#ff6b6b";

interface CellNode {
  bg: Phaser.GameObjects.Rectangle;
  value: Phaser.GameObjects.Text;
  notes: Phaser.GameObjects.Text;
}

interface TrayNode {
  bg: Phaser.GameObjects.Rectangle;
  digit: Phaser.GameObjects.Text;
  count: Phaser.GameObjects.Text;
}

export interface SudokuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

type MoveDirection = "up" | "down" | "left" | "right";

function notesText(mask: number): string {
  const lines: string[] = [];
  for (let row = 0; row < 3; row += 1) {
    const parts: string[] = [];
    for (let col = 0; col < 3; col += 1) {
      const digit = row * 3 + col + 1;
      parts.push(mask & (1 << digit) ? String(digit) : "\u00a0");
    }
    lines.push(parts.join(" "));
  }
  return lines.join("\n");
}

/** Phaser view for sudoku; all rules live in logic.ts/session.ts. */
export class SudokuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SudokuSceneHooks;
  private readonly session: SudokuSession;
  private readonly cellNodes: CellNode[] = [];
  private readonly trayNodes: TrayNode[] = [];
  private readonly boxLines: Phaser.GameObjects.Rectangle[] = [];
  private boardFrame: Phaser.GameObjects.Rectangle | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private messageTimer: Phaser.Time.TimerEvent | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private boardLeft = 0;
  private boardTop = 0;

  constructor(shell: GameShell, hooks: SudokuSceneHooks) {
    super("sudoku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SudokuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.buildBoard();
    this.buildTray();
    this.messageText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.messageTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
    this.announceLevel();
  }

  update(): void {
    this.session.tick();
    if (this.shell.consumePress(0, "up")) this.moveCursor("up");
    if (this.shell.consumePress(0, "down")) this.moveCursor("down");
    if (this.shell.consumePress(0, "left")) this.moveCursor("left");
    if (this.shell.consumePress(0, "right")) this.moveCursor("right");
    if (this.shell.consumePress(0, "notes")) this.toggleNotes();
    if (this.shell.consumePress(0, "erase")) this.eraseNotes();
    if (this.shell.consumePress(0, "hint")) this.useHint();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "notes", "erase", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.render();
    this.announceLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.render();
    this.announceLevel();
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleRevealCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMessage("Only while playing", true);
      return;
    }
    const on = this.session.toggleReveal();
    this.render();
    this.showMessage(on ? "Solution revealed - run marked assisted" : "Solution hidden");
  }

  fillSelectedCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    if (!this.session.fillSelected()) {
      this.showMessage("Select an empty cell first", true);
      return;
    }
    this.render();
  }

  fillFiveCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    const filled = this.session.fillFive();
    this.render();
    if (filled === 0) this.showMessage("The board is already full", true);
    else this.showMessage(`${filled} cells filled - run marked assisted`);
  }

  autoNotesCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.autoNotes();
    this.render();
    this.showMessage("Notes filled with every candidate");
  }

  resetMistakesCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.resetMistakes();
    this.render();
    this.showMessage("Mistakes reset - run marked assisted");
  }

  addHintsCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.addHints();
    this.render();
    this.showMessage("Hint budget topped up");
  }

  solveCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.solveAll();
    this.render();
  }

  useHint(): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.hints <= 0) {
      this.showMessage("No hints left - use the cheats menu for more", true);
      return;
    }
    const index = this.session.useHint();
    if (index < 0) {
      this.showMessage("Nothing left to hint", true);
      return;
    }
    this.render();
    this.pulse(index, HINT);
  }

  eraseNotes(): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.eraseNotes()) {
      this.render();
      return;
    }
    const selected = this.session.selected;
    if (selected >= 0 && (this.session.grid[selected] ?? 0) > 0 && !this.session.isGiven(selected)) {
      this.showMessage("Correct digits are locked", true);
    }
  }

  toggleNotes(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.notesMode = !this.session.notesMode;
    this.render();
    this.showMessage(this.session.notesMode ? "Notes mode on" : "Notes mode off");
  }

  /* ------------------------------ rendering ------------------------------ */

  private buildBoard(): void {
    for (let index = 0; index < CELLS; index += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      const value = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "20px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      const notes = this.add
        .text(0, 0, "", {
          fontFamily: NOTE_FONT,
          fontSize: "8px",
          color: TEXT_MUTED,
          align: "center",
          lineSpacing: -3,
        })
        .setOrigin(0.5);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (pointer.rightButtonDown()) {
          this.toggleNotes();
          return;
        }
        this.selectCell(index);
      });
      this.cellNodes.push({ bg, value, notes });
    }

    for (let step = 1; step <= 2; step += 1) {
      this.boxLines.push(this.add.rectangle(0, 0, 2, 10, LINE_STRONG));
      this.boxLines.push(this.add.rectangle(0, 0, 10, 2, LINE_STRONG));
    }
    this.boardFrame = this.add.rectangle(0, 0, 10, 10, 0x000000, 0).setStrokeStyle(2, LINE_STRONG);
  }

  private buildTray(): void {
    for (let digit = 1; digit <= 9; digit += 1) {
      const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE);
      const label = this.add
        .text(0, 0, String(digit), { fontFamily: UI_FONT, fontSize: "18px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      const count = this.add
        .text(0, 0, "9", { fontFamily: UI_FONT, fontSize: "9px", color: TEXT_MUTED })
        .setOrigin(0.5);
      bg.setInteractive({ useHandCursor: true });
      bg.on("pointerdown", () => this.pressDigit(digit));
      this.trayNodes.push({ bg, digit: label, count });
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usableHeight = Math.max(240, height - padBand - 8);
    const margin = 12;
    const gap = 10;
    const messageHeight = 18;
    const trayHeight = Math.max(42, Math.min(58, usableHeight * 0.1));
    const boardSize = Math.max(
      160,
      Math.min(width - margin * 2, usableHeight - trayHeight - gap - messageHeight - 12, 600),
    );
    const cell = boardSize / 9;

    const totalHeight = boardSize + gap + trayHeight + messageHeight;
    const startY = Math.max(4, (usableHeight - totalHeight) / 2);
    this.boardLeft = width / 2 - boardSize / 2;
    this.boardTop = startY;

    for (let index = 0; index < this.cellNodes.length; index += 1) {
      const node = this.cellNodes[index];
      if (!node) continue;
      const row = Math.floor(index / 9);
      const col = index % 9;
      const x = this.boardLeft + col * cell + cell / 2;
      const y = this.boardTop + row * cell + cell / 2;
      node.bg.setPosition(x, y).setSize(Math.max(4, cell - 1), Math.max(4, cell - 1));
      node.value.setPosition(x, y).setFontSize(Math.max(10, Math.round(cell * 0.52)));
      node.notes.setPosition(x, y).setFontSize(Math.max(5, Math.round(cell * 0.19)));
      node.notes.setLineSpacing(-Math.max(1, Math.round(cell * 0.06)));
    }

    for (let step = 1; step <= 2; step += 1) {
      const vertical = this.boxLines[(step - 1) * 2];
      const horizontal = this.boxLines[(step - 1) * 2 + 1];
      vertical?.setPosition(this.boardLeft + step * 3 * cell, this.boardTop + boardSize / 2).setSize(2, boardSize);
      horizontal?.setPosition(this.boardLeft + boardSize / 2, this.boardTop + step * 3 * cell).setSize(boardSize, 2);
    }
    this.boardFrame
      ?.setPosition(this.boardLeft + boardSize / 2, this.boardTop + boardSize / 2)
      .setSize(boardSize + 2, boardSize + 2);

    const trayTop = this.boardTop + boardSize + gap;
    const slot = boardSize / 9;
    for (let index = 0; index < this.trayNodes.length; index += 1) {
      const node = this.trayNodes[index];
      if (!node) continue;
      const x = this.boardLeft + index * slot + slot / 2;
      node.bg.setPosition(x, trayTop + trayHeight / 2).setSize(Math.max(12, slot - 4), trayHeight);
      node.digit.setPosition(x, trayTop + trayHeight * 0.4).setFontSize(Math.max(12, Math.round(trayHeight * 0.38)));
      node.count.setPosition(x, trayTop + trayHeight * 0.78).setFontSize(Math.max(7, Math.round(trayHeight * 0.16)));
    }

    this.messageText
      ?.setPosition(width / 2, trayTop + trayHeight + 6)
      .setWordWrapWidth(Math.max(180, Math.min(width - 32, 560)));

    this.render();
  }

  private render(): void {
    this.renderBoard();
    this.renderTray();
    this.updateHud();
  }

  private renderBoard(): void {
    const session = this.session;
    const selected = session.selected;
    const selectedValue = selected >= 0 ? (session.grid[selected] ?? 0) : 0;
    const selectedRow = selected >= 0 ? Math.floor(selected / 9) : -1;
    const selectedCol = selected >= 0 ? selected % 9 : -1;
    const selectedBox = selected >= 0 ? Math.floor(selectedRow / 3) * 3 + Math.floor(selectedCol / 3) : -1;

    for (let index = 0; index < this.cellNodes.length; index += 1) {
      const node = this.cellNodes[index];
      if (!node) continue;
      const value = session.grid[index] ?? 0;
      const given = session.isGiven(index);
      const isSelected = index === selected;
      const row = Math.floor(index / 9);
      const col = index % 9;
      const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      const isPeer = !isSelected && selected >= 0 && (row === selectedRow || col === selectedCol || box === selectedBox);
      const isSame = !isSelected && value > 0 && value === selectedValue;

      let fill = SURFACE;
      if (given) fill = SURFACE_MUTED;
      if (isPeer) fill = PEER;
      if (isSame) fill = SAME;
      if (isSelected) fill = ACCENT_SOFT;
      node.bg.setFillStyle(fill);

      let stroke = EDGE;
      let strokeWidth = 1;
      if (isSelected) {
        stroke = ACCENT;
        strokeWidth = 2;
      } else if (index === session.hintCell) {
        stroke = HINT;
        strokeWidth = 3;
      } else if (index === session.lastCell) {
        stroke = SUCCESS;
        strokeWidth = 2;
      }
      node.bg.setStrokeStyle(strokeWidth, stroke);

      if (value > 0) {
        node.value.setText(String(value)).setVisible(true);
        node.value.setColor(given ? TEXT : session.hinted[index] ? TEXT_SUCCESS : TEXT_USER);
        node.notes.setText("").setVisible(false);
      } else if (session.reveal) {
        const ghost = session.level.solution[index] ?? 0;
        node.value.setText(ghost > 0 ? String(ghost) : "").setVisible(ghost > 0);
        node.value.setColor(TEXT_MUTED);
        node.notes.setText("").setVisible(false);
      } else {
        node.value.setText("").setVisible(false);
        const mask = session.notes[index] ?? 0;
        node.notes.setText(mask ? notesText(mask) : "").setVisible(mask !== 0);
      }
    }
  }

  private renderTray(): void {
    const session = this.session;
    const counts = new Array<number>(10).fill(0);
    for (const value of session.grid) {
      if (value >= 0 && value <= 9) counts[value] = (counts[value] ?? 0) + 1;
    }
    const selectedEmpty = session.selected >= 0 && (session.grid[session.selected] ?? 0) === 0;
    const selectedMask = selectedEmpty ? candidateMask(session.grid, session.selected) : 0;

    for (let index = 0; index < this.trayNodes.length; index += 1) {
      const node = this.trayNodes[index];
      if (!node) continue;
      const digit = index + 1;
      const left = 9 - (counts[digit] ?? 0);
      const impossible = session.notesMode && selectedEmpty && !(selectedMask & (1 << digit));
      const disabled = session.over || left <= 0 || impossible;
      node.count.setText(String(left));
      node.bg.setFillStyle(disabled ? SURFACE_MUTED : SURFACE);
      node.bg.setStrokeStyle(1, session.notesMode && !disabled ? HINT : EDGE);
      node.digit.setColor(disabled ? TEXT_MUTED : session.notesMode ? TEXT_HINT : TEXT);
      node.count.setColor(TEXT_MUTED);
      node.digit.setAlpha(disabled ? 0.45 : 1);
    }
  }

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level}+` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("mistakes", `${session.mistakes}/3`);
    this.shell.setChip("hints", String(session.hints));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.bestTimeSec > 0 ? formatTime(session.bestTimeSec) : "—");
    this.shell.setChip(
      "status",
      session.over ? (session.solved ? "SOLVED" : "OVER") : session.notesMode ? "NOTES" : "PLAY",
    );
  }

  private announceLevel(): void {
    const level = this.session.levelIndex;
    if (level > CAMPAIGN_LEVELS) this.showMessage(`Endless ${level} - ${this.session.level.givens} givens`);
    else this.showMessage(`Level ${level}/${CAMPAIGN_LEVELS} - ${this.session.level.givens} givens`);
  }

  private showMessage(text: string, error = false): void {
    if (!this.messageText) return;
    this.messageTimer?.remove(false);
    this.messageTimer = null;
    this.messageText.setText(text);
    this.messageText.setColor(error ? TEXT_DANGER : TEXT_MUTED);
    if (!text) return;
    this.messageTimer = this.time.delayedCall(2800, () => {
      this.messageTimer = null;
      this.messageText?.setText("");
    });
  }

  /* -------------------------------- effects ------------------------------ */

  private pulse(index: number, color: number): void {
    const node = this.cellNodes[index];
    if (!node) return;
    this.hintTween?.stop();
    node.bg.setFillStyle(color);
    node.bg.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: node.bg,
      alpha: 0.3,
      duration: 240,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        node.bg.setAlpha(1);
        this.hintTween = null;
        this.renderBoard();
      },
    });
  }

  private flash(index: number): void {
    const node = this.cellNodes[index];
    if (!node) return;
    this.tweens.killTweensOf(node.bg);
    node.bg.setFillStyle(DANGER);
    node.bg.setAlpha(1);
    this.tweens.add({
      targets: node.bg,
      alpha: 0.35,
      duration: 110,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        node.bg.setAlpha(1);
        this.renderBoard();
      },
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (target instanceof HTMLElement && target.closest("button") && (key === "Enter" || key === " ")) return;

    if (lower === "h" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (lower === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (lower === "r" && this.guardInput()) {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (!this.guardInput()) return;

    if (lower === "n" || key === " ") {
      event.preventDefault();
      this.toggleNotes();
      return;
    }
    if (lower === "t") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (key === "Enter") {
      event.preventDefault();
      if (this.session.over) {
        if (this.session.solved) this.nextLevel();
        else this.restartLevel();
      }
      return;
    }
    if (key === "ArrowUp" || lower === "w") {
      event.preventDefault();
      this.moveCursor("up");
      return;
    }
    if (key === "ArrowDown" || lower === "s") {
      event.preventDefault();
      this.moveCursor("down");
      return;
    }
    if (key === "ArrowLeft" || lower === "a") {
      event.preventDefault();
      this.moveCursor("left");
      return;
    }
    if (key === "ArrowRight" || lower === "d") {
      event.preventDefault();
      this.moveCursor("right");
      return;
    }

    let digit = 0;
    if (key.length === 1 && key >= "1" && key <= "9") digit = Number(key);
    else if (event.code.startsWith("Digit")) digit = Number(event.code.slice(5)) || 0;
    else if (event.code.startsWith("Numpad")) digit = Number(event.code.slice(6)) || 0;
    if (digit >= 1 && digit <= 9) {
      event.preventDefault();
      if (event.shiftKey) this.toggleNote(digit);
      else this.pressDigit(digit);
      return;
    }
    if (key === "Backspace" || key === "Delete" || key === "0") {
      event.preventDefault();
      this.eraseNotes();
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

  private selectCell(index: number): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.select(index);
    this.render();
  }

  private moveCursor(direction: MoveDirection): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.moveSelection(direction);
    this.render();
  }

  private pressDigit(digit: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.selected < 0) {
      this.showMessage("Select a cell first", true);
      return;
    }
    if (this.session.notesMode) {
      this.toggleNote(digit);
      return;
    }
    const cell = this.session.selected;
    const outcome = this.session.placeDigit(digit);
    if (outcome === "wrong") {
      this.showMessage("Wrong digit - mistake counted", true);
      this.render();
      this.flash(cell);
      return;
    }
    if (outcome === "locked") {
      this.showMessage("That cell is locked", true);
      return;
    }
    if (outcome === "lost") this.flash(cell);
    this.render();
  }

  private toggleNote(digit: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.selected < 0) {
      this.showMessage("Select a cell first", true);
      return;
    }
    if (!this.session.toggleNote(digit)) {
      this.showMessage(`${digit} is not possible here`, true);
      return;
    }
    this.render();
  }

  /* -------------------------------- result ------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const campaignDone = result.solved && result.level === CAMPAIGN_LEVELS;
      const title = result.solved
        ? campaignDone
          ? "Campaign complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level} complete`
            : "Level complete"
        : "Out of mistakes";
      const parts = [`Level ${result.level}`, formatTime(result.timeSec)];
      if (result.cheated) parts.push("assisted run - no record saved");
      else if (result.best) parts.push("new best time");

      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" · ")}.`,
        actions: result.solved
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: campaignDone ? "Start endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
