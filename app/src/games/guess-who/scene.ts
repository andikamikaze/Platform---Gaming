/*
 * Phaser view for Guess Who. Rules, campaign levels and progress live in
 * logic.ts / levels.ts / session.ts; this scene draws the board and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { MAX_CLUES, type RoundState, revealedClues } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { GuessWhoSession, type LoseResult, type WinResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#ff6b6b";

/** Room kept at the bottom of the canvas for the shell's touch pad. */
const PAD_RESERVE = 62;
/** Legacy lock after a guess before the board reacts. */
const RESULT_DELAY = 900;
const OPTION_COUNT = 4;

export interface GuessWhoSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface ClueNode {
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Graphics;
  badgeText: Phaser.GameObjects.Text;
  text: Phaser.GameObjects.Text;
}

interface OptionNode {
  index: number;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

export class GuessWhoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: GuessWhoSceneCallbacks;
  private readonly session: GuessWhoSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private tileBg: Phaser.GameObjects.Graphics | null = null;
  private tileIcon: Phaser.GameObjects.Graphics | null = null;
  private feedback: Phaser.GameObjects.Text | null = null;
  private readonly clueNodes: ClueNode[] = [];
  private readonly optionNodes: OptionNode[] = [];

  private tileSize = 60;
  private optionWidth = 10;
  private optionHeight = 10;
  private cols = 2;
  private cluesLeft = 0;
  private cluesTop = 0;
  private cluesWidth = 0;
  private cluesBottom = 0;
  private cursor = 0;
  private settleTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: GuessWhoSceneCallbacks = {}) {
    super("guess-who");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new GuessWhoSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.after(RESULT_DELAY, () => this.showWinDialog(result)),
      onLose: (result) => this.after(RESULT_DELAY, () => this.showLoseDialog(result)),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.boardLayer = this.add.container(0, 0);
    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.settleTimer?.remove(false);
      this.settleTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(): void {
    // Always drain the pad so presses made while frozen do not fire later.
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      more: this.shell.consumePress(0, "more"),
      guess: this.shell.consumePress(0, "guess"),
    };
    if (this.isFrozen()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.more) this.revealClue();
    if (pressed.guess) this.pick(this.cursor);
  }

  /* ------------------------------- lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["left", "right", "up", "down", "more", "guess"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.cursor = 0;
    this.session.restart();
    this.refresh();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.cursor = 0;
    this.session.next();
    this.refresh();
    this.updateHud();
  }

  /* --------------------------------- cheats -------------------------------- */

  revealAllClues(): void {
    this.session.revealAllCluesCheat();
    this.refresh();
    this.updateHud();
  }

  markAnswer(): void {
    this.session.markAnswerCheat();
    this.refresh();
  }

  solveLevel(): void {
    if (this.session.round.phase !== "playing") return;
    this.session.solveCheat();
    this.refresh();
    this.updateHud();
  }

  restoreLife(): void {
    this.session.restoreLifeCheat();
    this.refresh();
    this.updateHud();
  }

  /* --------------------------------- board --------------------------------- */

  private buildBoard(): void {
    const layer = this.boardLayer;
    if (!layer) return;

    this.tileBg = this.add.graphics();
    this.tileIcon = this.add.graphics();
    layer.add([this.tileBg, this.tileIcon]);

    for (let index = 0; index < MAX_CLUES; index += 1) {
      const bg = this.add.graphics();
      const badge = this.add.graphics();
      const badgeText = this.add
        .text(0, 0, String(index + 1), {
          fontFamily: UI_FONT,
          fontSize: "12px",
          color: "#ffffff",
          fontStyle: "bold",
        })
        .setOrigin(0.5);
      const text = this.add.text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "14px",
        color: TEXT,
        wordWrap: { width: 240 },
      });
      const root = this.add.container(0, 0, [bg, badge, badgeText, text]);
      layer.add(root);
      this.clueNodes.push({ root, bg, badge, badgeText, text });
    }

    for (let index = 0; index < OPTION_COUNT; index += 1) {
      const bg = this.add.graphics();
      const label = this.add
        .text(0, 0, "", {
          fontFamily: UI_FONT,
          fontSize: "15px",
          color: TEXT,
          fontStyle: "bold",
          align: "center",
        })
        .setOrigin(0.5);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(index));
      const root = this.add.container(0, 0, [bg, label, hit]);
      layer.add(root);
      this.optionNodes.push({ index, root, bg, label, hit });
    }

    this.feedback = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "13px",
        color: TEXT_MUTED,
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5, 0);
    layer.add(this.feedback);
  }

  private layout(): void {
    if (!this.boardLayer) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(10, Math.min(18, width * 0.03));
    const contentBottom = height - margin - PAD_RESERVE;

    this.tileSize = Math.max(44, Math.min(76, Math.min(width * 0.16, height * 0.11)));
    const tileX = width / 2;
    const tileY = margin + this.tileSize / 2;
    this.tileBg?.setPosition(tileX, tileY);
    this.tileIcon?.setPosition(tileX, tileY);

    const feedbackHeight = 22;
    const optionGap = 8;
    this.cols = width < 380 ? 1 : 2;
    const optionRows = Math.ceil(OPTION_COUNT / this.cols);
    this.optionHeight = Math.max(
      36,
      Math.min(56, (contentBottom - (margin + this.tileSize + 16)) * 0.11),
    );
    const optionsHeight = optionRows * this.optionHeight + (optionRows - 1) * optionGap;
    const optionsBottom = contentBottom - feedbackHeight - 6;
    const optionsTop = optionsBottom - optionsHeight;
    const optionsWidth = width - margin * 2;

    this.optionWidth = (optionsWidth - optionGap * (this.cols - 1)) / this.cols;
    for (const node of this.optionNodes) {
      const col = node.index % this.cols;
      const row = Math.floor(node.index / this.cols);
      node.root.setPosition(
        margin + col * (this.optionWidth + optionGap) + this.optionWidth / 2,
        optionsTop + row * (this.optionHeight + optionGap) + this.optionHeight / 2,
      );
      node.hit.setSize(this.optionWidth, this.optionHeight);
    }

    this.cluesLeft = margin;
    this.cluesTop = margin + this.tileSize + 14;
    this.cluesWidth = optionsWidth;
    this.cluesBottom = optionsTop - 10;

    this.feedback?.setPosition(width / 2, contentBottom - feedbackHeight + 2);

    this.refresh();
  }

  /* -------------------------------- refresh -------------------------------- */

  private refresh(): void {
    const round = this.session.round;
    this.drawTile(round);
    this.drawClues(round);
    this.drawOptions(round);
    if (this.feedback) {
      this.feedback
        .setText(round.feedback)
        .setColor(
          round.feedbackTone === "good" ? SUCCESS_TEXT : round.feedbackTone === "bad" ? DANGER_TEXT : TEXT_MUTED,
        );
    }
  }

  private drawTile(round: RoundState): void {
    const bg = this.tileBg;
    const icon = this.tileIcon;
    if (!bg || !icon) return;
    const size = this.tileSize;
    const solved = round.phase === "won";
    const color = solved ? SUCCESS : ACCENT;
    const half = size / 2;

    bg.clear();
    bg.fillStyle(solved ? 0x0f2a1e : SURFACE, 1);
    bg.fillRoundedRect(-half, -half, size, size, 14);
    bg.lineStyle(1, solved ? SUCCESS : EDGE, 1);
    bg.strokeRoundedRect(-half, -half, size, size, 14);

    const radius = size * 0.17;
    const cx = -size * 0.06;
    const cy = -size * 0.06;
    icon.clear();
    icon.lineStyle(Math.max(3, size * 0.055), color, 1);
    icon.strokeCircle(cx, cy, radius);
    const start = Math.SQRT1_2 * radius;
    icon.lineBetween(cx + start, cy + start, cx + radius + size * 0.12, cy + radius + size * 0.12);
  }

  private drawClues(round: RoundState): void {
    const visible = revealedClues(round);
    const gap = 8;
    const textLeft = 34;
    const textRight = 12;
    const wrap = Math.max(80, this.cluesWidth - textLeft - textRight);
    const available = Math.max(40, this.cluesBottom - this.cluesTop);
    const base = Math.max(12, Math.min(15, this.scale.width * 0.032));

    for (const [index, node] of this.clueNodes.entries()) {
      const text = visible[index];
      node.root.setVisible(text !== undefined);
      if (text === undefined) continue;
      node.text.setText(text).setFontSize(base).setWordWrapWidth(wrap);
    }

    const measure = (): number[] =>
      this.clueNodes.slice(0, visible.length).map((node) => Math.max(28, node.text.height + 14));

    let heights = measure();
    let total = heights.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, visible.length - 1);
    if (total > available && total > 0) {
      const scale = Math.max(0.72, available / total);
      for (const [index, node] of this.clueNodes.entries()) {
        if (visible[index] === undefined) continue;
        node.text.setFontSize(base * scale).setWordWrapWidth(wrap);
      }
      heights = measure();
      total = heights.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, visible.length - 1);
    }

    let y = this.cluesTop + Math.max(0, (available - total) / 2);
    for (const [index, node] of this.clueNodes.entries()) {
      const rowHeight = heights[index];
      if (rowHeight === undefined) continue;
      node.root.setPosition(this.cluesLeft, y);
      node.bg.clear();
      node.bg.fillStyle(SURFACE, 1);
      node.bg.fillRoundedRect(0, 0, this.cluesWidth, rowHeight, 10);
      node.bg.lineStyle(1, EDGE, 1);
      node.bg.strokeRoundedRect(0, 0, this.cluesWidth, rowHeight, 10);

      const centerY = rowHeight / 2;
      node.badge.clear();
      node.badge.fillStyle(ACCENT, 1);
      node.badge.fillCircle(16, centerY, 11);
      node.badgeText.setPosition(16, centerY);
      node.text.setPosition(textLeft, 7);
      y += rowHeight + gap;
    }
  }

  private drawOptions(round: RoundState): void {
    const width = this.optionWidth;
    const height = this.optionHeight;
    const radius = Math.min(10, height * 0.24);

    for (const node of this.optionNodes) {
      const name = round.options[node.index] ?? "";
      const picked = round.pickedIndex === node.index;
      const correct = name === round.answer;
      const marked = round.markedIndex === node.index;
      const good = marked || (picked && correct);
      const bad = picked && !correct && (round.locked || round.phase === "lost");
      const disabled = round.phase !== "playing" || round.locked;

      node.label
        .setText(name)
        .setFontSize(Math.max(10, Math.min(15, height * 0.36)))
        .setColor(good ? SUCCESS_TEXT : bad ? DANGER_TEXT : disabled ? TEXT_MUTED : TEXT)
        .setAlpha(disabled && !good && !bad ? 0.7 : 1);

      node.bg.clear();
      node.bg.fillStyle(good ? SUCCESS : bad ? DANGER : SURFACE, good || bad ? 0.22 : 1);
      node.bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
      const focus = this.cursor === node.index && round.phase === "playing" && !round.locked;
      node.bg.lineStyle(focus || good || bad ? 2 : 1, good ? SUCCESS : bad ? DANGER : focus ? ACCENT : EDGE, 1);
      node.bg.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);
    }
  }

  /* --------------------------------- input --------------------------------- */

  private pick(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    const outcome = this.session.guess(index);
    this.refresh();
    this.updateHud();
    if (outcome.kind === "wrong") {
      this.after(RESULT_DELAY, () => {
        this.session.unlock();
        this.refresh();
        this.updateHud();
      });
    }
  }

  private revealClue(): void {
    if (this.isFrozen()) return;
    if (!this.session.revealClue()) return;
    this.refresh();
    this.updateHud();
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.isFrozen()) return;
    const col = Phaser.Math.Clamp((this.cursor % this.cols) + dx, 0, this.cols - 1);
    const row = Phaser.Math.Clamp(Math.floor(this.cursor / this.cols) + dy, 0, Math.ceil(OPTION_COUNT / this.cols) - 1);
    this.cursor = Math.min(OPTION_COUNT - 1, row * this.cols + col);
    this.refresh();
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
    if (event.code === "KeyM" || event.key === "?") {
      event.preventDefault();
      this.revealClue();
      return;
    }
    if (this.isFrozen()) return;

    if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      this.pick(Number(event.key) - 1);
      return;
    }
    if (event.code === "ArrowLeft") {
      this.moveCursor(-1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(0, -1);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(0, 1);
      event.preventDefault();
    } else if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.pick(this.cursor);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.callbacks.onCheats?.();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* --------------------------------- timing -------------------------------- */

  private after(ms: number, action: () => void): void {
    this.settleTimer?.remove(false);
    this.settleTimer = this.time.delayedCall(ms, () => {
      this.settleTimer = null;
      action();
    });
  }

  private cancelTimer(): void {
    this.settleTimer?.remove(false);
    this.settleTimer = null;
  }

  /* -------------------------------- results -------------------------------- */

  private showWinDialog(result: WinResult): void {
    this.refresh();
    this.updateHud();
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = endless
      ? `Endless ${result.level} solved!`
      : result.level === CAMPAIGN_LEVELS
        ? "Level 100 clear!"
        : `Level ${result.level} clear!`;
    const body = endless
      ? `You solved ${result.answer}. Endless level ${result.level} cleared. Keep going!`
      : result.level === CAMPAIGN_LEVELS
        ? `It was a ${result.answer}. You cleared all 100 handcrafted levels. Level 101+ is endless mode - new cases keep coming!`
        : `It was a ${result.answer}! Ready for level ${result.nextLevel}?`;
    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        {
          label: result.level >= CAMPAIGN_LEVELS ? "Next endless level" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
        { label: "Replay", onClick: () => this.restartLevel() },
      ],
    });
  }

  private showLoseDialog(result: LoseResult): void {
    this.refresh();
    this.updateHud();
    const label = result.level > CAMPAIGN_LEVELS ? `Endless ${result.level}` : `${result.level}/${CAMPAIGN_LEVELS}`;
    this.shell.showDialog("result", {
      title: "Out of lives",
      body: `The animal was a ${result.answer}. Level ${label} not cleared - try again, detective.`,
      actions: [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const round = this.session.round;
    const level = this.session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("lives", String(round.lives));
    this.shell.setChip("clue", `${round.clueCount}/${MAX_CLUES}`);
    this.shell.setChip(
      "status",
      this.shell.isPaused()
        ? "Paused"
        : round.phase === "won"
          ? "Clear"
          : round.phase === "lost"
            ? "Over"
            : round.locked
              ? "Check"
              : "Playing",
    );
    this.shell.setChip("best", this.session.bestLabel);
  }
}
