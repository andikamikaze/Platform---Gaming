/*
 * Phaser view for Target 24. All rules live in logic.ts/session.ts; this file
 * draws the number tiles, the operator row and the countdown, and turns
 * pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type Op, OPS, fmt } from "./logic";
import { type HintStep, type LevelResult, Target24Session } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "'JetBrains Mono', 'Cascadia Mono', 'Consolas', monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x34d399;
const WARNING = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

/* Legacy tile palette: dark navy tiles, teal selection. */
const TILE_FILL = 0x182148;
const TILE_SELECTED = 0x134e4a;
const TILE_INK = "#ffffff";
const GOAL_INK = "#34d399";
const MAX_TILES = 4;

interface TileNode {
  rect: Phaser.GameObjects.Rectangle;
  value: Phaser.GameObjects.Text;
  expr: Phaser.GameObjects.Text;
}

interface OpNode {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  op: Op;
}

interface Metrics {
  centerX: number;
  goalNumberY: number;
  goalSubY: number;
  tilesTop: number;
  tileSize: number;
  gap: number;
  opsTop: number;
  opWidth: number;
  opHeight: number;
  opGap: number;
  exprY: number;
  feedbackY: number;
  timerY: number;
  timerWidth: number;
}

export interface Target24SceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function shortExpr(expr: string): string {
  if (!expr) return "";
  let text = expr;
  if (text.startsWith("(") && text.endsWith(")")) text = text.slice(1, -1);
  return text.length > 18 ? `${text.slice(0, 17)}\u2026` : text;
}

/** Phaser view for Target 24; rules and campaign state live elsewhere. */
export class Target24Scene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: Target24SceneHooks;
  private readonly session: Target24Session;

  private readonly tileNodes: TileNode[] = [];
  private readonly opNodes: OpNode[] = [];
  private goalNumber: Phaser.GameObjects.Text | null = null;
  private goalSub: Phaser.GameObjects.Text | null = null;
  private exprText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private timerBg: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;

  private hint: HintStep | null = null;
  private hintMessage = "";
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private metrics: Metrics = {
    centerX: 0,
    goalNumberY: 0,
    goalSubY: 0,
    tilesTop: 0,
    tileSize: 72,
    gap: 10,
    opsTop: 0,
    opWidth: 56,
    opHeight: 46,
    opGap: 10,
    exprY: 0,
    feedbackY: 0,
    timerY: 0,
    timerWidth: 320,
  };

  constructor(shell: GameShell, hooks: Target24SceneHooks) {
    super("target-24");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new Target24Session({
      onHud: () => this.refreshHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildGoal();
    this.buildTiles();
    this.buildOps();
    this.buildTexts();
    this.buildTimer();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.layout();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const undo = this.shell.consumePress(0, "undo");
    const hint = this.shell.consumePress(0, "hint");
    const skip = this.shell.consumePress(0, "skip");
    const reset = this.shell.consumePress(0, "reset");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    this.session.tick(delta);
    if (undo) this.undoPuzzle();
    if (hint) this.doHint();
    if (skip) this.skipPuzzle();
    if (reset) this.resetPuzzle();
  }

  /* ------------------------------ public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.updateHud();
      this.scene.pause();
      return;
    }
    for (const control of ["undo", "hint", "skip", "reset"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
    this.updateHud();
  }

  restartRun(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.restartRun();
    this.renderAll();
  }

  retryLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.retry();
    this.renderAll();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.next();
    this.renderAll();
  }

  solveCheat(): void {
    this.clearHint();
    this.session.solveCheat();
    this.renderAll();
  }

  resetTimerCheat(): void {
    this.session.resetTimerCheat();
    this.renderAll();
  }

  levelUpCheat(): void {
    this.clearHint();
    this.session.levelUpCheat();
    this.renderAll();
  }

  gotoLevelCheat(level: number): void {
    this.clearHint();
    this.session.gotoLevel(level);
    this.renderAll();
  }

  revealCheat(): void {
    const expr = this.session.reveal();
    this.session.feedback = expr ? `One solution: ${expr}` : "No solution from here - undo a merge.";
    this.session.feedbackTone = expr ? "good" : "bad";
    this.renderAll();
  }

  /* -------------------------------- build -------------------------------- */

  private buildGoal(): void {
    this.goalNumber = this.add
      .text(0, 0, "24", { fontFamily: UI_FONT, fontSize: "42px", fontStyle: "bold", color: GOAL_INK })
      .setOrigin(0.5);
    this.goalSub = this.add
      .text(0, 0, "combine all four numbers", { fontFamily: UI_FONT, fontSize: "13px", color: MUTED })
      .setOrigin(0.5);
  }

  private buildTiles(): void {
    for (let index = 0; index < MAX_TILES; index += 1) {
      const rect = this.add.rectangle(0, 0, 10, 10, TILE_FILL).setStrokeStyle(1, EDGE);
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.tapTile(index));
      const value = this.add
        .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "26px", fontStyle: "bold", color: TILE_INK })
        .setOrigin(0.5);
      const expr = this.add
        .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "9px", color: "#8b93a7" })
        .setOrigin(0.5);
      this.tileNodes.push({ rect, value, expr });
    }
  }

  private buildOps(): void {
    for (const op of OPS) {
      const rect = this.add.rectangle(0, 0, 10, 10, TILE_FILL).setStrokeStyle(1, EDGE);
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", () => this.tapOp(op));
      const label = this.add
        .text(0, 0, op, { fontFamily: UI_FONT, fontSize: "22px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      this.opNodes.push({ rect, label, op });
    }
  }

  private buildTexts(): void {
    this.exprText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "13px", color: MUTED, align: "center" })
      .setOrigin(0.5);
    this.feedbackText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "14px", fontStyle: "bold", color: MUTED, align: "center" })
      .setOrigin(0.5);
  }

  private buildTimer(): void {
    this.timerBg = this.add.rectangle(0, 0, 320, 6, 0xffffff, 0.14).setOrigin(0.5);
    this.timerFill = this.add.rectangle(0, 0, 320, 6, SUCCESS).setOrigin(0, 0.5);
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = width < 440;
    const margin = 12;

    /* Keep the tap targets above the shell touch pad. */
    const padReserve = Math.min(110, Math.max(72, height * 0.18));
    const usable = Math.max(200, height - padReserve);
    const maxWidth = Math.max(180, Math.min(width - margin * 2, 560));

    const tileSize = Math.max(52, Math.min(88, (maxWidth - 40) / 4.3));
    const gap = compact ? 8 : 10;
    const opWidth = Math.max(46, Math.min(64, tileSize * 0.78));
    const opHeight = Math.max(40, Math.min(52, tileSize * 0.6));
    const opGap = compact ? 8 : 10;

    const numberSize = compact ? 34 : 42;
    const goalBlock = numberSize + 24;
    const spacing = compact ? 10 : 14;
    const textBlock = 22 + 6 + 22;
    const total =
      goalBlock + spacing + tileSize + spacing + opHeight + spacing + textBlock + spacing + 8;
    const startY = Math.max(6, (usable - total) / 2);

    const goalNumberY = startY + numberSize / 2;
    const goalSubY = startY + numberSize + 12;
    const tilesTop = startY + goalBlock + spacing;
    const opsTop = tilesTop + tileSize + spacing;
    const exprY = opsTop + opHeight + spacing + 10;
    const feedbackY = exprY + 26;
    const timerY = feedbackY + 28;

    this.metrics = {
      centerX: width / 2,
      goalNumberY,
      goalSubY,
      tilesTop,
      tileSize,
      gap,
      opsTop,
      opWidth,
      opHeight,
      opGap,
      exprY,
      feedbackY,
      timerY,
      timerWidth: Math.min(maxWidth, 360),
    };

    this.goalNumber
      ?.setPosition(width / 2, goalNumberY)
      .setFontSize(numberSize);
    this.goalSub
      ?.setPosition(width / 2, goalSubY)
      .setFontSize(compact ? 11 : 13);
    this.exprText?.setPosition(width / 2, exprY).setWordWrapWidth(maxWidth);
    this.feedbackText?.setPosition(width / 2, feedbackY).setWordWrapWidth(maxWidth);
    this.timerBg?.setPosition(width / 2, timerY).setSize(this.metrics.timerWidth, 6);
    this.timerFill?.setPosition(width / 2 - this.metrics.timerWidth / 2, timerY);

    this.renderTiles();
    this.renderOps();
    this.renderTexts();
    this.renderTimer();
  }

  /* ------------------------------- rendering ----------------------------- */

  private renderAll(): void {
    this.renderTiles();
    this.renderOps();
    this.renderTexts();
    this.renderTimer();
    this.updateHud();
  }

  private renderTiles(): void {
    const { centerX, tilesTop, tileSize, gap } = this.metrics;
    const tiles = this.session.tiles;
    const totalWidth = tiles.length * tileSize + Math.max(0, tiles.length - 1) * gap;
    const left = centerX - totalWidth / 2;
    const hint = this.hint;

    for (let index = 0; index < this.tileNodes.length; index += 1) {
      const node = this.tileNodes[index];
      if (!node) continue;
      const tile = tiles[index];
      if (!tile) {
        node.rect.setVisible(false);
        node.value.setVisible(false);
        node.expr.setVisible(false);
        continue;
      }
      const x = left + index * (tileSize + gap) + tileSize / 2;
      const y = tilesTop + tileSize / 2;
      const selected = index === this.session.selectedTile;
      const hinted = hint !== null && (hint.a === index || hint.b === index);

      node.rect
        .setVisible(true)
        .setPosition(x, y)
        .setSize(tileSize, tileSize)
        .setFillStyle(selected ? TILE_SELECTED : TILE_FILL, 1)
        .setStrokeStyle(hinted ? 2.5 : selected ? 2 : 1, hinted ? WARNING : selected ? ACCENT : EDGE, 1);
      node.value
        .setVisible(true)
        .setPosition(x, y - tileSize * 0.1)
        .setFontSize(Math.max(16, Math.round(tileSize * 0.34)))
        .setText(fmt(tile.v));
      const expr = shortExpr(tile.expr);
      node.expr
        .setVisible(expr.length > 0)
        .setPosition(x, y + tileSize * 0.28)
        .setFontSize(Math.max(8, Math.round(tileSize * 0.115)))
        .setText(expr);
    }
  }

  private renderOps(): void {
    const { centerX, opsTop, opWidth, opHeight, opGap } = this.metrics;
    const totalWidth = this.opNodes.length * opWidth + Math.max(0, this.opNodes.length - 1) * opGap;
    const left = centerX - totalWidth / 2;

    this.opNodes.forEach((node, index) => {
      const x = left + index * (opWidth + opGap) + opWidth / 2;
      const y = opsTop + opHeight / 2;
      const selected = node.op === this.session.selectedOp;
      const hinted = this.hint?.op === node.op;
      node.rect
        .setPosition(x, y)
        .setSize(opWidth, opHeight)
        .setFillStyle(selected || hinted ? TILE_SELECTED : TILE_FILL, 1)
        .setStrokeStyle(hinted ? 2.5 : selected ? 2 : 1, hinted ? WARNING : selected ? ACCENT : EDGE, 1);
      node.label.setPosition(x, y).setFontSize(Math.max(16, Math.round(opHeight * 0.46)));
    });
  }

  private renderTexts(): void {
    const tiles = this.session.tiles;
    const first = tiles[0];
    const expression =
      tiles.length === 1 && first
        ? `Result: ${fmt(first.v)}`
        : `Values left: ${tiles.map((tile) => fmt(tile.v)).join("   ")}`;
    this.exprText?.setText(expression);

    const message = this.hintMessage || this.session.feedback;
    this.feedbackText
      ?.setText(message)
      .setColor(
        this.session.feedbackTone === "good" ? "#34d399" : this.session.feedbackTone === "bad" ? "#f87171" : MUTED,
      );
  }

  private renderTimer(): void {
    const ratio = this.session.timerRatio;
    this.timerFill?.setSize(Math.max(0.001, this.metrics.timerWidth * ratio), 6);
    this.timerFill?.setFillStyle(ratio <= 0.15 ? DANGER : ratio <= 0.35 ? WARNING : SUCCESS, 1);
  }

  private refreshHud(): void {
    this.updateHud();
    this.renderTimer();
  }

  private updateHud(): void {
    const paused = this.shell.isPaused();
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("solved", String(this.session.cleared));
    this.shell.setChip("time", `${this.session.timeLeftSec}s`);
    this.shell.setChip("best", String(this.session.bestCleared));
    this.shell.setChip(
      "status",
      paused && this.session.status === "playing" ? "Paused" : this.session.statusLabel,
    );
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
  }

  private canAct(): boolean {
    return this.session.status === "playing" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private tapTile(index: number): void {
    if (!this.canAct()) return;
    this.clearHint();
    this.session.tapTile(index);
    this.renderAll();
  }

  private tapOp(op: Op): void {
    if (!this.canAct()) return;
    this.clearHint();
    this.session.tapOp(op);
    this.renderAll();
  }

  private undoPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.undo()) return;
    this.clearHint();
    this.renderAll();
  }

  private resetPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.clearHint();
    this.session.reset();
    this.renderAll();
  }

  private skipPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.clearHint();
    this.session.skip();
    this.renderAll();
  }

  doHint(): void {
    if (this.shell.isPaused()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.session.feedback = "No solution from here - undo a merge.";
      this.session.feedbackTone = "bad";
      this.clearHint();
      this.renderAll();
      return;
    }
    const a = this.session.tiles[hint.a];
    const b = this.session.tiles[hint.b];
    this.hint = hint;
    this.hintMessage = `Hint: ${a ? fmt(a.v) : "?"} ${hint.op} ${b ? fmt(b.v) : "?"}`;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(4000, () => {
      this.hintTimer = null;
      this.clearHint();
      this.renderAll();
    });
    this.renderAll();
  }

  private clearHint(): void {
    this.hint = null;
    this.hintMessage = "";
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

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
    if (this.shell.isDialogOpen()) return;
    if (lower === "r") {
      event.preventDefault();
      this.restartRun();
      return;
    }
    if (this.shell.isPaused()) return;

    if (lower === "u") {
      event.preventDefault();
      this.undoPuzzle();
      return;
    }
    if (key === "Enter" || key === " ") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      if (this.session.status === "failed") this.retryLevel();
      else if (this.session.status === "cleared") this.nextLevel();
      return;
    }
    if (key >= "1" && key <= "4") {
      event.preventDefault();
      this.tapTile(Number(key) - 1);
      return;
    }
    const op = this.opForKey(key);
    if (op) {
      event.preventDefault();
      this.tapOp(op);
    }
  }

  private opForKey(key: string): Op | null {
    if (key === "+") return "+";
    if (key === "-") return "-";
    if (key === "x" || key === "X" || key === "*") return "x";
    if (key === "/") return "/";
    return null;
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

  /* -------------------------------- results ------------------------------- */

  private handleResult(result: LevelResult): void {
    this.updateHud();
    if (result.kind === "cleared") {
      if (result.level >= CAMPAIGN_LEVELS) {
        this.time.delayedCall(450, () => this.showCampaignComplete(result.level));
      } else {
        this.scheduleAdvance(result.level);
      }
      return;
    }
    this.time.delayedCall(350, () => this.showFailure(result));
  }

  private scheduleAdvance(level: number): void {
    this.time.delayedCall(1200, () => {
      if (this.session.status !== "cleared" || this.session.levelIndex !== level) return;
      if (this.shell.isDialogOpen()) {
        this.scheduleAdvance(level);
        return;
      }
      this.session.next();
      this.renderAll();
    });
  }

  private showCampaignComplete(level: number): void {
    if (this.session.status !== "cleared" || this.session.levelIndex !== level) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(400, () => this.showCampaignComplete(level));
      return;
    }
    this.shell.showDialog("result", {
      title: "Campaign complete!",
      body: `You cleared all ${CAMPAIGN_LEVELS} handcrafted levels. Level 101+ continues as endless generated puzzles. Solved this run: ${this.session.cleared}.`,
      actions: [
        { label: "View board" },
        { label: "Start endless", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private showFailure(result: LevelResult): void {
    if (this.session.status !== "failed" || this.session.levelIndex !== result.level) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(400, () => this.showFailure(result));
      return;
    }
    this.shell.showDialog("result", {
      title: "Level failed",
      body: `${result.reason}. Level ${result.level} was not cleared. Every puzzle is solvable - undo and retry!`,
      actions: [
        { label: "View board" },
        { label: "Retry level", variant: "primary", onClick: () => this.retryLevel() },
      ],
    });
  }
}
