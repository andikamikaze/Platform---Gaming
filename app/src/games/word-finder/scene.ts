import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import { platform } from "../../core/platform";
import { prefersReducedMotion } from "../../core/stores/settings";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { WordFinderAudio } from "./audio";
import { CAMPAIGN_LEVELS, MAX_WHEEL, MIN_WORD_LENGTH, createSeededRandom, wheelCounts } from "./logic";
import {
  WordFinderSession,
  type HintResult,
  type SubmitResult,
  type WinResult,
} from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#0b1120";

const LETTER_RADIUS = 30;

export interface WordFinderSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
  onLevels: () => void;
}

interface CellNode {
  bg: Phaser.GameObjects.Rectangle;
  text: Phaser.GameObjects.Text;
  row: number;
  col: number;
}

interface WheelNode {
  circle: Phaser.GameObjects.Arc;
  label: Phaser.GameObjects.Text;
}

interface Point {
  x: number;
  y: number;
}

interface Metrics {
  cell: number;
  gap: number;
  gridLeft: number;
  gridTop: number;
  gridWidth: number;
  gridHeight: number;
  pillY: number;
  pillLeft: number;
  pillRight: number;
  pillHeight: number;
  wheelX: number;
  wheelY: number;
  ring: number;
}

type NoticeTone = "info" | "error" | "success";

/** Phaser view for Word Finder; rules and progress live in logic.ts/session.ts. */
export class WordFinderScene extends Phaser.Scene {
  readonly state: WordFinderSession;
  private readonly shell: GameShell;
  private readonly hooks: WordFinderSceneHooks;
  private readonly audio = new WordFinderAudio();

  private readonly cellNodes = new Map<number, CellNode>();
  private wheelNodes: WheelNode[] = [];
  private wheelPositions: Point[] = [];
  private readonly highlightCells = new Set<number>();
  private trail: Phaser.GameObjects.Graphics | null = null;
  private gridGfx: Phaser.GameObjects.Graphics | null = null;
  private pillBg: Phaser.GameObjects.Rectangle | null = null;
  private pillText: Phaser.GameObjects.Text | null = null;
  private backspaceBg: Phaser.GameObjects.Rectangle | null = null;
  private backspaceText: Phaser.GameObjects.Text | null = null;
  private submitBg: Phaser.GameObjects.Rectangle | null = null;
  private submitText: Phaser.GameObjects.Text | null = null;
  private centerCircle: Phaser.GameObjects.Arc | null = null;
  private centerLabel: Phaser.GameObjects.Text | null = null;

  private metrics: Metrics = {
    cell: 40,
    gap: 2,
    gridLeft: 0,
    gridTop: 0,
    gridWidth: 0,
    gridHeight: 0,
    pillY: 0,
    pillLeft: 0,
    pillRight: 0,
    pillHeight: 44,
    wheelX: 0,
    wheelY: 0,
    ring: 60,
  };

  private dragActive = false;
  private dragMoved = false;
  private reduceMotion = false;
  private notice: { text: string; tone: NoticeTone } | null = null;
  private noticeTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintFlashTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: WordFinderSceneHooks) {
    super("word-finder");
    this.shell = shell;
    this.hooks = hooks;
    this.state = new WordFinderSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.reduceMotion =
      this.state.settings.reducedMotion || (typeof window !== "undefined" && prefersReducedMotion());
    this.audio.enabled = this.state.settings.sound;

    this.gridGfx = this.add.graphics().setDepth(0);
    this.trail = this.add.graphics().setDepth(1);
    this.buildPill();
    this.buildWheelCenter();

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      window.removeEventListener("keydown", this.captureLetter, true);
      this.cancelNotice();
      this.resultTimer?.remove(false);
      this.hintFlashTimer?.remove(false);
      this.audio.destroy();
    });

    this.rebuild();
  }

  update(): void {
    const pressed = {
      shuffle: this.shell.consumePress(0, "shuffle"),
      hint: this.shell.consumePress(0, "hint"),
      submit: this.shell.consumePress(0, "submit"),
      menu: this.shell.consumePress(0, "menu"),
    };
    if (pressed.menu && !this.shell.isPaused() && !this.shell.isDialogOpen()) this.hooks.onMenu();
    if (!this.canPlay()) return;
    if (pressed.shuffle) this.shuffle();
    if (pressed.hint) this.hintLetter();
    if (pressed.submit) this.submitSelection();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.state.pause(paused);
    if (paused) this.scene.pause();
    else {
      this.scene.resume();
      this.render();
    }
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.next();
    this.rebuild();
  }

  replayLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.replay();
    this.rebuild();
  }

  goToLevel(index: number): void {
    if (!this.state.isUnlocked(index)) return;
    this.cancelResult();
    this.shell.hideDialog("result");
    this.state.start(index);
    this.rebuild();
  }

  applySettings(): void {
    this.audio.enabled = this.state.settings.sound;
    this.reduceMotion =
      this.state.settings.reducedMotion || (typeof window !== "undefined" && prefersReducedMotion());
  }

  dispose(): void {
    this.audio.destroy();
  }

  /* -------------------------------- actions ------------------------------ */

  shuffle(): void {
    if (!this.canPlay()) return;
    this.state.shuffle();
    this.audio.play("tap");
    this.haptic("light");
    this.render();
  }

  hintLetter(): void {
    if (!this.canPlay()) return;
    const result = this.state.hintLetter();
    if (result.kind === "none") {
      this.noticeFor(result);
      this.audio.play("invalid");
      this.render();
      return;
    }
    this.audio.play("hint");
    this.haptic("medium");
    this.setNotice(`Hint · ${result.word ?? ""}`, "info");
    if (result.cell !== undefined) this.flashCells([result.cell]);
    this.render();
  }

  hintWord(): void {
    if (!this.canPlay()) return;
    const result = this.state.hintWord();
    if (result.kind === "none") {
      this.noticeFor(result);
      this.audio.play("invalid");
      this.render();
      return;
    }
    this.audio.play("hint");
    this.haptic("medium");
    this.setNotice(`Hint · ${result.word ?? ""}`, "info");
    this.flashCells(this.state.cellsFor(result.word ?? ""));
    this.render();
  }

  solveCheat(): void {
    this.state.solveCheat();
    this.audio.play("found");
    this.render();
  }

  grantCoins(amount: number): void {
    this.state.grantCoins(amount);
    this.render();
  }

  unlockNext(): void {
    this.state.unlockNext();
    this.render();
  }

  private noticeFor(result: HintResult): void {
    if (result.reason === "unaffordable") this.setNotice(`Need ${result.cost} coins`, "error");
    else this.setNotice("Nothing left to hint", "info");
  }

  /* -------------------------------- submit -------------------------------- */

  submitSelection(): void {
    if (!this.canPlay()) return;
    if (this.state.selection.length === 0) return;
    const result = this.state.submit();
    this.afterSubmit(result);
    this.render();
  }

  private afterSubmit(result: SubmitResult): void {
    switch (result.kind) {
      case "short":
        this.audio.play("invalid");
        this.setNotice(`Use at least ${MIN_WORD_LENGTH} letters`, "error");
        this.shake();
        break;
      case "invalid":
        this.audio.play("invalid");
        this.setNotice(`${result.word} is not in the dictionary`, "error");
        this.shake();
        break;
      case "repeat":
        this.audio.play("invalid");
        this.setNotice(`${result.word} is already found`, "info");
        break;
      case "target":
        this.audio.play("found");
        this.haptic("medium");
        this.setNotice(`${result.word}!`, "success");
        this.flashCells(this.state.cellsFor(result.word));
        break;
      case "bonus":
        this.audio.play("bonus");
        this.haptic("light");
        this.setNotice(result.coins > 0 ? `Bonus ${result.word} +${result.coins}` : `Bonus ${result.word}`, "success");
        break;
    }
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    this.cancelNotice();
    this.highlightCells.clear();
    for (const node of this.cellNodes.values()) {
      node.bg.destroy();
      node.text.destroy();
    }
    this.cellNodes.clear();
    for (const node of this.wheelNodes) {
      node.circle.destroy();
      node.label.destroy();
    }
    this.wheelNodes = [];
    this.wheelPositions = [];

    const rows = this.state.level.grid.length;
    const cols = this.state.level.grid[0]?.length ?? 0;
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if (this.state.level.grid[row]?.[col] === "#") continue;
        const index = row * cols + col;
        const bg = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, EDGE, 0.6).setDepth(2);
        const text = this.add
          .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "18px", color: TEXT_INK, fontStyle: "bold" })
          .setOrigin(0.5)
          .setDepth(3);
        this.cellNodes.set(index, { bg, text, row, col });
      }
    }

    this.state.wheel.forEach((_, index) => {
      const circle = this.add
        .circle(0, 0, LETTER_RADIUS, SURFACE)
        .setStrokeStyle(2, EDGE)
        .setDepth(4)
        .setInteractive(new Phaser.Geom.Circle(LETTER_RADIUS, LETTER_RADIUS, LETTER_RADIUS), Phaser.Geom.Circle.Contains);
      circle.on("pointerdown", () => this.onLetterDown(index));
      const label = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "22px", color: TEXT_INK, fontStyle: "bold" })
        .setOrigin(0.5)
        .setDepth(5);
      this.wheelNodes.push({ circle, label });
      this.wheelPositions.push({ x: 0, y: 0 });
    });

    this.layout();
    this.render();
    this.updateHud();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width < 2 || height < 2) return;

    const rows = this.state.level.grid.length;
    const cols = this.state.level.grid[0]?.length ?? 1;
    const count = Math.max(3, Math.min(MAX_WHEEL, this.state.wheel.length));
    const margin = Phaser.Math.Clamp(Math.round(width * 0.025), 8, 18);
    const padBand = Math.min(140, Math.max(76, height * 0.16));
    const contentH = Math.max(240, height - padBand);
    const sideBySide = width >= 700 && width / height >= 1.05;
    const gap = 2;
    const pillH = 44;

    const minRing = (LETTER_RADIUS * 2 + 6) / (2 * Math.sin(Math.PI / count));
    let ring = Math.max(minRing, LETTER_RADIUS * 1.55);
    let cell = 44;
    let gridLeft = 0;
    let gridTop = 0;
    let pillY = 0;
    let pillLeft = margin;
    let pillRight = width - margin;
    let wheelX = width / 2;
    let wheelY = 0;

    if (sideBySide) {
      const half = width / 2;
      cell = Phaser.Math.Clamp(
        Math.min((half - margin * 2 - gap * (cols - 1)) / cols, (contentH - margin * 2 - pillH - 24) / rows),
        24,
        60,
      );
      const gridWidth = cols * cell + (cols - 1) * gap;
      const gridHeight = rows * cell + (rows - 1) * gap;
      gridLeft = (half - gridWidth) / 2;
      gridTop = (contentH - gridHeight) / 2;
      pillLeft = half + margin;
      pillRight = width - margin;
      const wheelHalf = (width - half) / 2;
      ring = Math.min(ring, Math.max(44, wheelHalf - LETTER_RADIUS - margin));
      const totalH = pillH + 14 + (ring + LETTER_RADIUS) * 2;
      const top = Math.max(margin, (contentH - totalH) / 2);
      pillY = top;
      wheelX = half + wheelHalf;
      wheelY = top + pillH + 14 + ring + LETTER_RADIUS;
    } else {
      cell = Phaser.Math.Clamp(Math.min((width - margin * 2 - gap * (cols - 1)) / cols, 56), 24, 56);
      for (let step = 0; step < 120; step += 1) {
        const gridHeight = rows * cell + (rows - 1) * gap;
        const total = margin * 2 + gridHeight + 10 + pillH + 10 + (ring + LETTER_RADIUS) * 2;
        if (total <= contentH) break;
        if (cell > 24) cell = Math.max(24, cell - 1);
        else if (ring > minRing) ring = Math.max(minRing, ring - 1);
        else break;
      }
      const gridWidth = cols * cell + (cols - 1) * gap;
      const gridHeight = rows * cell + (rows - 1) * gap;
      gridLeft = (width - gridWidth) / 2;
      gridTop = margin;
      pillY = gridTop + gridHeight + 10;
      wheelY = pillY + pillH + 12 + ring + LETTER_RADIUS;
    }

    this.metrics = {
      cell,
      gap,
      gridLeft,
      gridTop,
      gridWidth: cols * cell + (cols - 1) * gap,
      gridHeight: rows * cell + (rows - 1) * gap,
      pillY,
      pillLeft,
      pillRight,
      pillHeight: pillH,
      wheelX,
      wheelY,
      ring,
    };

    this.positionCells();
    this.positionWheel();
    this.positionPill();
    this.drawGridFrame();
    this.renderTrail();
  }

  private positionCells(): void {
    const { cell, gap, gridLeft, gridTop } = this.metrics;
    for (const node of this.cellNodes.values()) {
      node.bg.setPosition(gridLeft + node.col * (cell + gap) + cell / 2, gridTop + node.row * (cell + gap) + cell / 2);
      node.bg.setSize(cell, cell);
      node.text
        .setPosition(node.bg.x, node.bg.y)
        .setFontSize(Math.max(12, Math.floor(cell * 0.46)));
    }
  }

  private positionWheel(): void {
    const { wheelX, wheelY, ring } = this.metrics;
    const count = this.wheelNodes.length;
    this.wheelNodes.forEach((node, index) => {
      const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count);
      const x = wheelX + Math.cos(angle) * ring;
      const y = wheelY + Math.sin(angle) * ring;
      node.circle.setPosition(x, y);
      node.label.setPosition(x, y);
      this.wheelPositions[index] = { x, y };
    });
    this.centerCircle?.setPosition(wheelX, wheelY);
    this.centerLabel?.setPosition(wheelX, wheelY);
    const centerRadius = Phaser.Math.Clamp(ring * 0.3, 18, 26);
    this.centerCircle?.setRadius(centerRadius);
    if (this.centerCircle?.input) {
      this.centerCircle.input.hitArea = new Phaser.Geom.Circle(centerRadius, centerRadius, centerRadius);
    }
    this.centerLabel?.setFontSize(Math.max(14, Math.round(centerRadius * 0.8)));
  }

  private positionPill(): void {
    const { pillY, pillLeft, pillRight, pillHeight } = this.metrics;
    const centerY = pillY + pillHeight / 2;
    const backspaceSize = 44;
    const submitWidth = 84;
    this.backspaceBg?.setPosition(pillLeft + backspaceSize / 2, centerY).setSize(backspaceSize, pillHeight);
    this.backspaceText?.setPosition(pillLeft + backspaceSize / 2, centerY);
    this.submitBg?.setPosition(pillRight - submitWidth / 2, centerY).setSize(submitWidth, pillHeight);
    this.submitText?.setPosition(pillRight - submitWidth / 2, centerY);
    const left = pillLeft + backspaceSize + 6;
    const right = pillRight - submitWidth - 6;
    this.pillBg?.setPosition((left + right) / 2, centerY).setSize(Math.max(40, right - left), pillHeight);
    this.pillText?.setPosition((left + right) / 2, centerY);
  }

  private drawGridFrame(): void {
    const gfx = this.gridGfx;
    if (!gfx) return;
    const { gridLeft, gridTop, gridWidth, gridHeight } = this.metrics;
    gfx.clear();
    gfx.fillStyle(SURFACE, 0.45);
    gfx.fillRoundedRect(gridLeft - 6, gridTop - 6, gridWidth + 12, gridHeight + 12, 10);
    gfx.lineStyle(1, EDGE, 0.8);
    gfx.strokeRoundedRect(gridLeft - 6, gridTop - 6, gridWidth + 12, gridHeight + 12, 10);
  }

  private render(): void {
    this.renderGrid();
    this.renderWheel();
    this.renderPill();
    this.renderTrail();
  }

  private renderGrid(): void {
    const filled = this.state.filledCells();
    for (const [index, node] of this.cellNodes) {
      const letter = filled.get(index) ?? "";
      const flashing = this.highlightCells.has(index);
      node.text.setText(letter);
      node.text.setColor(letter ? TEXT_INK : TEXT_MUTED);
      node.bg.setFillStyle(flashing ? SUCCESS : letter ? SURFACE_MUTED : SURFACE, 1);
      node.bg.setStrokeStyle(flashing ? 2 : 1, flashing ? SUCCESS : letter ? ACCENT : EDGE, letter ? 1 : 0.6);
    }
  }

  private renderWheel(): void {
    const counts = wheelCounts(this.state.level.letters);
    const used = new Map<string, number>();
    for (const index of this.state.selection) {
      const ch = this.state.wheel[index] ?? "";
      used.set(ch, (used.get(ch) ?? 0) + 1);
    }
    this.wheelNodes.forEach((node, index) => {
      const ch = this.state.wheel[index] ?? "";
      const selected = this.state.selection.includes(index);
      const exhausted = !selected && (used.get(ch) ?? 0) >= (counts.get(ch) ?? 0);
      node.circle.setFillStyle(selected ? ACCENT : SURFACE, 1);
      node.circle.setStrokeStyle(2, selected ? ACCENT : EDGE, 1);
      node.circle.setAlpha(exhausted ? 0.35 : 1);
      node.label.setText(ch.toUpperCase());
      node.label.setColor(selected ? TEXT_ON_ACCENT : TEXT_INK);
      node.label.setAlpha(exhausted ? 0.35 : 1);
    });
  }

  private renderPill(): void {
    const notice = this.notice;
    const word = this.state.selectionWord();
    const text = notice?.text ?? word;
    this.pillText?.setText(text);
    this.pillText?.setColor(
      notice ? (notice.tone === "error" ? "#fca5a5" : notice.tone === "success" ? "#86efac" : TEXT_ACCENT) : word ? TEXT_INK : TEXT_MUTED,
    );
    this.pillBg?.setStrokeStyle(2, notice?.tone === "error" ? DANGER : notice ? ACCENT : EDGE, 1);
    this.pillBg?.setFillStyle(notice ? SURFACE_MUTED : SURFACE, 1);

    const hasSelection = this.state.selection.length > 0;
    this.backspaceBg?.setAlpha(hasSelection ? 1 : 0.4);
    this.backspaceText?.setAlpha(hasSelection ? 1 : 0.4);
    this.submitBg?.setAlpha(hasSelection ? 1 : 0.4);
    this.submitText?.setAlpha(hasSelection ? 1 : 0.4);
  }

  private renderTrail(): void {
    const gfx = this.trail;
    if (!gfx) return;
    gfx.clear();
    const points = this.state.selection
      .map((index) => this.wheelPositions[index])
      .filter((point): point is Point => point !== undefined);
    if (points.length < 2) return;
    gfx.lineStyle(6, ACCENT, 0.45);
    gfx.beginPath();
    const first = points[0];
    if (!first) return;
    gfx.moveTo(first.x, first.y);
    for (const point of points.slice(1)) gfx.lineTo(point.x, point.y);
    gfx.strokePath();
  }

  /* -------------------------------- effects ------------------------------ */

  private flashCells(cells: readonly number[]): void {
    if (!cells.length) return;
    for (const cell of cells) this.highlightCells.add(cell);
    this.renderGrid();
    this.hintFlashTimer?.remove(false);
    this.hintFlashTimer = this.time.delayedCall(600, () => {
      this.hintFlashTimer = null;
      this.highlightCells.clear();
      this.renderGrid();
    });
  }

  private shake(): void {
    if (this.reduceMotion) return;
    const target = this.pillBg;
    if (!target) return;
    const origin = target.x;
    this.tweens.add({
      targets: target,
      x: origin + 7,
      duration: 55,
      yoyo: true,
      repeat: 3,
      onComplete: () => target.setX(origin),
    });
  }

  private celebrate(): void {
    if (this.reduceMotion) return;
    const width = this.scale.width;
    const random = createSeededRandom((this.state.levelIndex * 7919 + this.state.foundCount) >>> 0);
    const colors = [ACCENT, SUCCESS, WARNING];
    for (let i = 0; i < 26; i += 1) {
      const x = width / 2 + (random() - 0.5) * 140;
      const y = this.metrics.gridTop + this.metrics.gridHeight / 2;
      const dot = this.add.circle(x, y, 3 + random() * 4, colors[i % colors.length] ?? ACCENT).setDepth(30);
      this.tweens.add({
        targets: dot,
        x: x + (random() - 0.5) * width * 0.85,
        y: y + 40 + random() * 180,
        alpha: 0,
        duration: 650 + random() * 550,
        ease: "Cubic.easeOut",
        onComplete: () => dot.destroy(),
      });
    }
  }

  private setNotice(text: string, tone: NoticeTone): void {
    this.notice = { text, tone };
    this.noticeTimer?.remove(false);
    this.noticeTimer = this.time.delayedCall(1500, () => {
      this.noticeTimer = null;
      this.notice = null;
      this.renderPill();
    });
    this.renderPill();
  }

  private cancelNotice(): void {
    this.noticeTimer?.remove(false);
    this.noticeTimer = null;
    this.notice = null;
  }

  private haptic(style: "light" | "medium" | "heavy"): void {
    if (!this.state.settings.vibration) return;
    void platform.haptic(style);
  }

  /* -------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.audio.play("complete");
    this.celebrate();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(this.reduceMotion ? 120 : 520, () => {
      this.resultTimer = null;
      if (this.state.levelIndex !== result.level) return;

      const title = result.campaignComplete
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? "Endless level clear!"
          : result.firstClear
            ? "Level complete!"
            : "Level cleared";
      const parts = [
        `+${result.coins} coins`,
        `${result.bonus} bonus word${result.bonus === 1 ? "" : "s"}`,
      ];
      if (result.noHint) parts.push("no-hint bonus");
      if (result.allBonus) parts.push("all-bonus bonus");
      if (result.hints > 0) parts.push(`${result.hints} hint${result.hints === 1 ? "" : "s"} used`);
      if (!result.firstClear) parts.push("replay - rewards already claimed");

      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.replayLevel() },
        { label: "Levels", onClick: () => this.hooks.onLevels() },
        {
          label: result.campaignComplete ? "Start endless" : "Next level",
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

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    window.addEventListener("keydown", this.captureLetter, true);

    this.centerCircle?.on("pointerdown", () => this.shuffle());
    this.backspaceBg?.on("pointerdown", () => {
      if (!this.canPlay()) return;
      this.state.removeLast();
      this.render();
    });
    this.submitBg?.on("pointerdown", () => this.submitSelection());
  }

  private buildPill(): void {
    this.backspaceBg = this.add.rectangle(0, 0, 44, 44, SURFACE).setStrokeStyle(1, EDGE).setDepth(4).setInteractive({ useHandCursor: true });
    this.backspaceText = this.add
      .text(0, 0, "⌫", { fontFamily: UI_FONT, fontSize: "20px", color: TEXT_INK })
      .setOrigin(0.5)
      .setDepth(5);
    this.pillBg = this.add.rectangle(0, 0, 10, 44, SURFACE).setStrokeStyle(2, EDGE).setDepth(4);
    this.pillText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "18px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(5);
    this.submitBg = this.add.rectangle(0, 0, 84, 44, ACCENT).setDepth(4).setInteractive({ useHandCursor: true });
    this.submitText = this.add
      .text(0, 0, "SUBMIT", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_ON_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(5);
  }

  private buildWheelCenter(): void {
    this.centerCircle = this.add.circle(0, 0, 22, SURFACE_MUTED).setStrokeStyle(1, EDGE).setDepth(4).setInteractive({ useHandCursor: true });
    this.centerLabel = this.add
      .text(0, 0, "⇄", { fontFamily: UI_FONT, fontSize: "18px", color: TEXT_ACCENT, fontStyle: "bold" })
      .setOrigin(0.5)
      .setDepth(5);
  }

  private onLetterDown(index: number): void {
    if (!this.canPlay()) return;
    this.cancelNotice();
    this.dragActive = true;
    this.dragMoved = false;
    this.state.toggleWheel(index);
    this.audio.play("tap");
    this.render();
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragActive) return;
    const index = this.letterAt(pointer.x, pointer.y);
    if (index === null) return;
    if (this.state.selection.includes(index)) {
      if (this.state.trimTo(index)) {
        this.dragMoved = true;
        this.render();
      }
      return;
    }
    if (this.state.appendWheel(index)) {
      this.dragMoved = true;
      this.render();
    }
  }

  private onPointerUp(): void {
    if (!this.dragActive) return;
    this.dragActive = false;
    if (this.dragMoved && this.state.selection.length >= MIN_WORD_LENGTH) this.submitSelection();
  }

  private letterAt(x: number, y: number): number | null {
    let best: number | null = null;
    let bestDistance = LETTER_RADIUS + 8;
    this.wheelPositions.forEach((point, index) => {
      const distance = Math.hypot(point.x - x, point.y - y);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  }

  private typeLetter(letter: string): void {
    const index = this.state.wheel.findIndex(
      (ch, position) => ch === letter && !this.state.selection.includes(position),
    );
    if (index < 0) return;
    if (!this.state.appendWheel(index)) return;
    this.render();
  }

  private handleKey(event: KeyboardEvent): void {
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Enter") {
      event.preventDefault();
      this.submitSelection();
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      this.state.removeLast();
      this.render();
    }
  }

  /**
   * Letters are gameplay input. Stopping propagation keeps the shell's global
   * P shortcut from pausing while the player spells a word.
   */
  private readonly captureLetter = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!/^[a-zA-Z]$/.test(event.key)) return;
    if (!this.canPlay()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    this.typeLetter(event.key.toLowerCase());
  };

  private canPlay(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen() && !this.state.over;
  }

  /* --------------------------------- hud ---------------------------------- */

  private updateHud(): void {
    const state = this.state;
    this.shell.setChip("level", state.levelLabel);
    this.shell.setChip("coins", String(state.coins));
    this.shell.setChip("words", `${state.foundCount}/${state.targetCount}`);
    this.shell.setChip("bonus", `${state.bonusFound.size}/${state.bonusTotal}`);
  }
}
