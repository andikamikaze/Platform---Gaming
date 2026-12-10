/*
 * Phaser view for Block Pop. All rules live in logic.ts/session.ts; this file
 * draws the 9x9 board and turns pointer/keyboard/pad input into session taps.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLOR_BY_ID,
  COLS,
  type ColorId,
  type PowerKind,
  ROWS,
  type TapOutcome,
  goalProgress,
  goalText,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BlockPopSession, levelLabel, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const EMPTY_CELL = tokenColor("color-surface", "dark") ?? 0x171b23;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

const COLOR_GLYPH: Record<ColorId, string> = {
  red: "♥",
  yellow: "★",
  blue: "◆",
  green: "✿",
  purple: "☾",
};
const POWER_GLYPH: Record<PowerKind, string> = { rocket: "➜", bomb: "✸", rainbow: "✦" };
const POWER_FILL: Record<PowerKind, number> = { rocket: 0xe11d48, bomb: 0x1e293b, rainbow: 0x7c3aed };

function hexToNumber(hex: string, fallback = 0x94a3b8): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : fallback;
}

interface CellNode {
  rect: Phaser.GameObjects.Rectangle;
  glyph: Phaser.GameObjects.Text;
}

export interface BlockPopSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Block Pop; rules and campaign state live in logic/session. */
export class BlockPopScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPopSceneHooks;
  private readonly session: BlockPopSession;
  private readonly cellNodes: CellNode[] = [];

  private goalText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private cursorRect: Phaser.GameObjects.Rectangle | null = null;
  private boardLeft = 0;
  private boardTop = 0;
  private cellSize = 40;
  private cursorIndex = 40;
  private hintCells: number[] = [];
  private hintTween: Phaser.Tweens.Tween | null = null;
  private idleTimer: Phaser.Time.TimerEvent | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BlockPopSceneHooks) {
    super("block-pop");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPopSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.goalText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: MUTED,
        align: "center",
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5, 0);

    for (let index = 0; index < ROWS * COLS; index += 1) {
      const rect = this.add
        .rectangle(0, 0, 10, 10, EMPTY_CELL)
        .setStrokeStyle(1, EDGE, 0.6)
        .setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.tapCell(index));
      const glyph = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "16px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.cellNodes.push({ rect, glyph });
    }

    this.cursorRect = this.add.rectangle(0, 0, 10, 10).setStrokeStyle(2, ACCENT).setVisible(false);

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
    this.renderBoard();
    this.updateHud();
    this.updateCursor();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.idleTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.hintTween?.stop();
      this.input.keyboard?.removeAllListeners();
    });

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    } else {
      this.resetIdle();
    }
  }

  update(): void {
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const hint = this.shell.consumePress(0, "hint");
    const shuffle = this.shell.consumePress(0, "shuffle");
    if (this.isFrozen()) return;
    if (up) this.cursorStep(-1, 0);
    if (down) this.cursorStep(1, 0);
    if (left) this.cursorStep(0, -1);
    if (right) this.cursorStep(0, 1);
    if (hint) this.hint();
    if (shuffle) this.shuffle();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.afterLoad();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.afterLoad();
  }

  goHome(): void {
    this.shell.hideDialog("result");
    this.session.load(1);
    this.afterLoad();
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.idleTimer?.remove(false);
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.resetIdle();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const group = this.session.hint();
    if (group.length === 0) {
      this.toast("No moves available");
      return;
    }
    this.showHints(group);
    this.toast("Hint highlighted");
  }

  shuffle(): void {
    if (this.isFrozen()) return;
    if (!this.session.shuffle()) return;
    this.clearHints();
    this.renderBoard();
    this.updateHud();
    this.toast("Board shuffled");
    this.resetIdle();
  }

  cheatMoves(): void {
    this.shell.hideDialog("result");
    this.session.addMoves(5);
    this.renderBoard();
    this.updateHud();
    this.toast("+5 moves");
  }

  cheatScore(): void {
    this.shell.hideDialog("result");
    this.session.addScore(500);
    this.renderBoard();
    this.updateHud();
    this.toast("+500 score");
  }

  cheatPower(): void {
    const power = this.session.spawnPowerUp();
    this.renderBoard();
    this.updateHud();
    this.toast(power ? `${power} power-up spawned` : "No space for power-up");
  }

  cheatClear(): void {
    const color = this.session.clearOneColor();
    this.renderBoard();
    this.updateHud();
    this.toast(color ? `Cleared ${COLOR_BY_ID[color].name} blocks` : "No color to clear");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private afterLoad(): void {
    this.cursorIndex = 40;
    this.clearHints();
    this.renderBoard();
    this.updateHud();
    this.updateCursor();
    this.resetIdle();
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.cursorStep(-1, 0));
    keyboard?.on("keydown-DOWN", () => this.cursorStep(1, 0));
    keyboard?.on("keydown-LEFT", () => this.cursorStep(0, -1));
    keyboard?.on("keydown-RIGHT", () => this.cursorStep(0, 1));
    keyboard?.on("keydown-ENTER", () => this.tapCell(this.cursorIndex));
    keyboard?.on("keydown-SPACE", () => this.tapCell(this.cursorIndex));
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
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
    const header = 34;
    const boardSize = Math.max(180, Math.min(width - 16, height - header - 16, 640));
    this.cellSize = boardSize / COLS;
    this.boardLeft = (width - boardSize) / 2;
    this.boardTop = header + Math.max(0, (height - header - boardSize) / 2);

    const gap = Math.max(2, this.cellSize * 0.08);
    for (let index = 0; index < this.cellNodes.length; index += 1) {
      const node = this.cellNodes[index];
      if (!node) continue;
      const row = Math.floor(index / COLS);
      const col = index % COLS;
      const x = this.boardLeft + (col + 0.5) * this.cellSize;
      const y = this.boardTop + (row + 0.5) * this.cellSize;
      node.rect.setPosition(x, y).setSize(this.cellSize - gap, this.cellSize - gap);
      node.glyph.setPosition(x, y).setFontSize(Math.max(10, Math.floor(this.cellSize * 0.42)));
    }

    this.goalText?.setPosition(width / 2, 8).setWordWrapWidth(Math.max(200, boardSize));
    this.toastText?.setPosition(width / 2, height - 16);
    this.updateCursor();
  }

  private updateCursor(): void {
    if (!this.cursorRect) return;
    const row = Math.floor(this.cursorIndex / COLS);
    const col = this.cursorIndex % COLS;
    this.cursorRect
      .setPosition(
        this.boardLeft + (col + 0.5) * this.cellSize,
        this.boardTop + (row + 0.5) * this.cellSize,
      )
      .setSize(Math.max(4, this.cellSize - 4), Math.max(4, this.cellSize - 4))
      .setVisible(true);
  }

  private cursorStep(deltaRow: number, deltaCol: number): void {
    if (this.isFrozen()) return;
    const row = Phaser.Math.Clamp(Math.floor(this.cursorIndex / COLS) + deltaRow, 0, ROWS - 1);
    const col = Phaser.Math.Clamp((this.cursorIndex % COLS) + deltaCol, 0, COLS - 1);
    this.cursorIndex = row * COLS + col;
    this.updateCursor();
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderBoard(): void {
    for (let index = 0; index < this.cellNodes.length; index += 1) {
      const node = this.cellNodes[index];
      if (!node) continue;
      const cell = this.session.state.board[index];
      if (!cell) {
        node.rect.setFillStyle(EMPTY_CELL);
        node.rect.setStrokeStyle(1, EDGE, 0.4);
        node.glyph.setText("").setVisible(false);
        continue;
      }
      const info = COLOR_BY_ID[cell.color];
      node.rect.setFillStyle(cell.power ? POWER_FILL[cell.power] : hexToNumber(info.hex));
      node.rect.setStrokeStyle(1, hexToNumber(info.edge), 0.9);
      node.glyph
        .setText(cell.power ? POWER_GLYPH[cell.power] : COLOR_GLYPH[cell.color])
        .setVisible(true)
        .setAlpha(1);
    }
    this.paintHints();
  }

  private paintHints(): void {
    for (const index of this.hintCells) {
      const node = this.cellNodes[index];
      if (node) node.rect.setStrokeStyle(3, WARNING);
    }
  }

  private showHints(cells: number[]): void {
    this.clearHints();
    this.hintCells = [...cells];
    this.paintHints();
    const glyphs = this.hintCells
      .map((index) => this.cellNodes[index]?.glyph)
      .filter((glyph): glyph is Phaser.GameObjects.Text => Boolean(glyph));
    if (glyphs.length === 0) return;
    this.hintTween = this.tweens.add({
      targets: glyphs,
      alpha: { from: 1, to: 0.3 },
      duration: 380,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        this.hintTween = null;
        this.hintCells = [];
        for (const glyph of glyphs) glyph.setAlpha(1);
        this.renderBoard();
      },
    });
  }

  private clearHints(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    for (const index of this.hintCells) {
      const node = this.cellNodes[index];
      if (node) node.glyph.setAlpha(1);
    }
    this.hintCells = [];
  }

  /* ---------------------------------- input ---------------------------------- */

  private tapCell(index: number): void {
    if (this.isFrozen()) return;
    this.cursorIndex = index;
    this.updateCursor();
    this.clearHints();
    const outcome = this.session.tap(index);
    if (outcome.kind === "none") {
      this.shake(index);
      this.resetIdle();
      return;
    }
    this.animateOutcome(index, outcome);
    this.renderBoard();
    this.updateHud();
    this.resetIdle();
  }

  private shake(index: number): void {
    const node = this.cellNodes[index];
    if (!node) return;
    const baseX = node.rect.x;
    this.tweens.add({
      targets: node.rect,
      x: baseX - 2,
      duration: 50,
      yoyo: true,
      repeat: 2,
      onComplete: () => node.rect.setX(baseX),
    });
  }

  private animateOutcome(index: number, outcome: TapOutcome): void {
    for (const cellIndex of outcome.cells) {
      const node = this.cellNodes[cellIndex];
      if (!node) continue;
      const flash = this.add
        .rectangle(node.rect.x, node.rect.y, node.rect.width, node.rect.height, 0xffffff, 0.9)
        .setDepth(5);
      this.tweens.add({
        targets: flash,
        alpha: 0,
        scaleX: 0.15,
        scaleY: 0.15,
        duration: 240,
        onComplete: () => flash.destroy(),
      });
    }

    const anchor = this.cellNodes[index];
    if (anchor && outcome.gained > 0) {
      const label = this.add
        .text(anchor.rect.x, anchor.rect.y, `+${outcome.gained}`, {
          fontFamily: "monospace",
          fontSize: "14px",
          fontStyle: "bold",
          color: "#ffffff",
          backgroundColor: "#0f172a",
          padding: { left: 6, right: 6, top: 2, bottom: 2 },
        })
        .setOrigin(0.5)
        .setDepth(6);
      this.tweens.add({
        targets: label,
        y: label.y - 30,
        alpha: 0,
        duration: 700,
        onComplete: () => label.destroy(),
      });
    }

    for (const spawned of outcome.spawned) {
      const node = this.cellNodes[spawned];
      if (!node) continue;
      this.tweens.add({
        targets: [node.rect, node.glyph],
        scaleX: { from: 0.4, to: 1 },
        scaleY: { from: 0.4, to: 1 },
        duration: 180,
        ease: "Back.easeOut",
      });
    }

    if (outcome.shuffled) this.toast("No moves left - board shuffled");
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("goal", session.level.goals.map(goalText).join(" + "));
    this.shell.setChip("score", String(session.state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("moves", String(session.state.moves));
    this.goalText?.setText(
      session.level.goals
        .map((goal) => `${goalText(goal)} ${goalProgress(goal, session.state)}/${goal.value}`)
        .join("   "),
    );
  }

  private toast(message: string): void {
    if (!this.toastText) return;
    this.toastTimer?.remove(false);
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private resetIdle(): void {
    this.idleTimer?.remove(false);
    this.idleTimer = null;
    if (this.isFrozen()) return;
    this.idleTimer = this.time.delayedCall(4500, () => {
      this.idleTimer = null;
      if (this.isFrozen()) return;
      const group = this.session.hint();
      if (group.length > 0) this.showHints(group);
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const stars = result.won
        ? `${"★".repeat(result.stars)}${"☆".repeat(Math.max(0, 3 - result.stars))}`
        : "☆☆☆";
      const title = result.won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : "Level complete"
        : "Out of moves";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.best
          ? " New best!"
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Home", onClick: () => this.goHome() });
      this.shell.showDialog("result", {
        title,
        body: `${stars}  Score ${result.score} - ${result.moves} moves left - best ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}
