/*
 * Phaser view for Connect Four. Rules, AI and campaign state live in
 * logic.ts/session.ts; this file draws the board and turns pointer, keyboard
 * and touch-pad input into drops.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { COLS, type Player, ROWS, type CellRef, cellAt, lowRow } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ConnectFourSession, levelLabel, type RoundResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const HOLE = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const WIN_RING = tokenValue("color-primary", "dark") || "#7aa7ff";
const THREAT_AI = tokenColor("color-warning", "dark") ?? 0xf0b357;
const THREAT_HUMAN = tokenColor("color-success", "dark") ?? 0x3ecf8e;

/** Legacy disc colours: Red = human, Blue = AI. */
const RED = 0xef4444;
const BLUE = 0x3b82f6;

const AI_DELAY_MS = 650;
const HINT_MS = 2600;

export interface ConnectFourSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export class ConnectFourScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ConnectFourSceneHooks;
  readonly session: ConnectFourSession;

  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private hoverGraphics: Phaser.GameObjects.Graphics | null = null;
  private discsLayer: Phaser.GameObjects.Container | null = null;
  private marksLayer: Phaser.GameObjects.Container | null = null;
  private readonly hitZones: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 64 };

  private hoverColumn: number | null = null;
  private cursorColumn = 3;
  private cursorVisible = false;
  private onlineVersion = -1;
  private oneShotHint: number | null = null;
  private busy = false;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: RoundResult | null = null;

  constructor(shell: GameShell, hooks: ConnectFourSceneHooks) {
    super("connect-four");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ConnectFourSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardGraphics = this.add.graphics();
    this.hoverGraphics = this.add.graphics();
    this.discsLayer = this.add.container(0, 0);
    this.marksLayer = this.add.container(0, 0);
    this.createHitZones();
    this.layout();
    this.rebuild(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncOnline();
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.rebuild(true);
    this.updateHud();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild(true);
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild(true);
    this.updateHud();
  }

  undoCheat(): void {
    if (!this.session.undo()) return;
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.rebuild(true);
    this.updateHud();
  }

  get weakEnabled(): boolean {
    return this.session.cheats.weak;
  }

  get threatsEnabled(): boolean {
    return this.session.cheats.threats;
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get skipArmed(): boolean {
    return this.session.skipAi;
  }

  get aiStrength(): "Easy" | "Hard" {
    return this.session.difficulty === "hard" ? "Hard" : "Easy";
  }

  toggleWeakCheat(): void {
    this.session.toggleWeak();
    this.updateHud();
  }

  toggleThreatsCheat(): void {
    this.session.toggleThreats();
    this.redrawMarks();
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.redrawMarks();
  }

  toggleSkipCheat(): void {
    this.session.toggleSkip();
    this.updateHud();
  }

  toggleDifficultyCheat(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canPlay(): boolean {
    return !this.isFrozen() && !this.session.over && this.session.turnIsHuman;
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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen() || this.session.over || !this.session.turnIsHuman) return;
    if (target instanceof HTMLElement && target.closest("button")) return;
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveCursor(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space" || event.code === "ArrowDown") {
      if (this.cursorVisible) {
        event.preventDefault();
        this.tryDrop(this.cursorColumn);
      }
      return;
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= COLS) {
      event.preventDefault();
      this.cursorColumn = digit - 1;
      this.cursorVisible = true;
      this.tryDrop(this.cursorColumn);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const drop = this.shell.consumePress(0, "drop");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.moveCursor(-1);
    if (right) this.moveCursor(1);
    if (drop && this.cursorVisible) this.tryDrop(this.cursorColumn);
    if (hint) this.showHint();
  }

  private moveCursor(delta: number): void {
    this.cursorVisible = true;
    this.cursorColumn = Phaser.Math.Clamp(this.cursorColumn + delta, 0, COLS - 1);
    this.redrawHover();
  }

  /* --------------------------------- board ---------------------------------- */

  private createHitZones(): void {
    for (let col = 0; col < COLS; col += 1) {
      const zone = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.tryDrop(col));
      zone.on("pointerover", () => {
        this.hoverColumn = col;
        this.redrawHover();
      });
      zone.on("pointerout", () => {
        if (this.hoverColumn === col) this.hoverColumn = null;
        this.redrawHover();
      });
      this.hitZones.push(zone);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 18;
    const reserveTop = 36;
    const cell = Math.max(
      24,
      Math.min((width - margin * 2) / COLS, (height - margin * 2 - reserveTop) / ROWS, 92),
    );
    const boardWidth = cell * COLS;
    const boardHeight = cell * ROWS;
    const left = (width - boardWidth) / 2;
    const top = Math.max(reserveTop, (height - boardHeight) / 2 + reserveTop / 2);
    this.metrics = { left, top, cell };

    this.drawBoard();
    this.hitZones.forEach((zone, col) => {
      zone.setPosition(left + (col + 0.5) * cell, top + boardHeight / 2);
      zone.setSize(cell, boardHeight);
    });
    this.rebuild(true);
  }

  private get discRadius(): number {
    return this.metrics.cell * 0.38;
  }

  private cellCenter(row: number, col: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return { x: left + (col + 0.5) * cell, y: top + (row + 0.5) * cell };
  }

  private drawBoard(): void {
    const graphics = this.boardGraphics;
    if (!graphics) return;
    const { left, top, cell } = this.metrics;
    const width = cell * COLS;
    const height = cell * ROWS;
    graphics.clear();
    graphics.fillStyle(BOARD, 1);
    graphics.fillRoundedRect(left - 6, top - 6, width + 12, height + 12, 18);
    graphics.lineStyle(1, BORDER, 1);
    graphics.strokeRoundedRect(left - 6, top - 6, width + 12, height + 12, 18);
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const center = this.cellCenter(row, col);
        graphics.fillStyle(HOLE, 1);
        graphics.fillCircle(center.x, center.y, this.discRadius * 1.08);
        graphics.lineStyle(1, BORDER, 0.6);
        graphics.strokeCircle(center.x, center.y, this.discRadius * 1.08);
      }
    }
  }

  /* ------------------------------- rendering -------------------------------- */

  private rebuild(instant: boolean): void {
    this.rebuildDiscs(instant);
    this.redrawMarks();
    this.redrawHover();
  }

  private rebuildDiscs(instant: boolean): void {
    const layer = this.discsLayer;
    if (!layer) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);
    this.busy = false;

    const last = this.session.lastMove;
    const winners = new Set(
      (this.session.winCells ?? []).map(([r, c]: CellRef) => `${r},${c}`),
    );
    const finished = this.session.over;

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const player = cellAt(this.session.grid, row, col);
        if (!player) continue;
        const center = this.cellCenter(row, col);
        const isLast = Boolean(last && last.row === row && last.col === col);
        const animate = !instant && isLast;
        const disc = this.makeDisc(center.x, animate ? this.metrics.top - this.metrics.cell : center.y, player);
        if (finished && this.session.winCells) {
          disc.setAlpha(winners.has(`${row},${col}`) ? 1 : 0.45);
        }
        if (animate) {
          this.busy = true;
          this.tweens.add({
            targets: disc,
            y: center.y,
            duration: 260,
            ease: "Cubic.easeIn",
            onComplete: () => {
              this.busy = false;
            },
          });
        }
      }
    }
  }

  private makeDisc(x: number, y: number, player: Player): Phaser.GameObjects.Container {
    const radius = this.discRadius;
    const graphics = this.add.graphics();
    graphics.fillStyle(0x000000, 0.28);
    graphics.fillCircle(1.5, 2.5, radius);
    graphics.fillStyle(player === 1 ? RED : BLUE, 1);
    graphics.fillCircle(0, 0, radius);
    graphics.lineStyle(1.5, 0x000000, 0.35);
    graphics.strokeCircle(0, 0, radius);
    graphics.fillStyle(0xffffff, 0.18);
    graphics.fillCircle(-radius * 0.3, -radius * 0.32, radius * 0.3);
    const container = this.add.container(x, y, [graphics]);
    this.discsLayer?.add(container);
    return container;
  }

  private redrawMarks(): void {
    const layer = this.marksLayer;
    if (!layer) return;
    layer.removeAll(true);

    if (this.session.winCells) {
      for (const [row, col] of this.session.winCells) {
        const center = this.cellCenter(row, col);
        const ring = this.add.graphics();
        ring.lineStyle(3, colorFromText(WIN_RING), 1);
        ring.strokeCircle(center.x, center.y, this.discRadius + 3);
        layer.add(ring);
      }
    }

    if (!this.session.over && this.session.cheats.threats) {
      const threats = this.session.threats();
      if (threats) {
        const labels = new Map<number, string[]>();
        for (const seat of [2, 1] as const) {
          const color = seat === 2 ? THREAT_AI : THREAT_HUMAN;
          threats[seat].forEach((plies, col) => {
            const row = lowRow(this.session.grid, col);
            if (row < 0) return;
            const center = this.cellCenter(row, col);
            const ring = this.add.graphics();
            this.drawDashedCircle(
              ring,
              center.x,
              center.y,
              seat === 2 ? this.discRadius : this.discRadius * 0.76,
              color,
              3,
            );
            layer.add(ring);
            labels.set(col, [...(labels.get(col) ?? []), String(plies)]);
          });
        }
        labels.forEach((plies, col) => {
          const row = lowRow(this.session.grid, col);
          if (row < 0) return;
          const center = this.cellCenter(row, col);
          const text = this.add
            .text(center.x, center.y, plies.join("/"), {
              fontFamily: "monospace",
              fontSize: "11px",
              fontStyle: "bold",
              color: TEXT,
            })
            .setOrigin(0.5);
          text.setStroke("#0f172a", 3);
          layer.add(text);
        });
      }
    }

    const hint = this.currentHint();
    if (hint !== null) {
      const { left, top, cell } = this.metrics;
      const x = left + (hint + 0.5) * cell;
      const marker = this.add.graphics();
      marker.fillStyle(RED, 1);
      marker.fillTriangle(x - 9, top - 26, x + 9, top - 26, x, top - 12);
      layer.add(marker);
      const label = this.add
        .text(x, top - 32, "BEST", {
          fontFamily: "monospace",
          fontSize: "10px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0.5);
      layer.add(label);
    }
  }

  private currentHint(): number | null {
    if (this.session.over) return null;
    if (this.oneShotHint !== null) return this.oneShotHint;
    if (this.session.cheats.hint && this.session.turnIsHuman) return this.session.hintColumn();
    return null;
  }

  private redrawHover(): void {
    const graphics = this.hoverGraphics;
    if (!graphics) return;
    graphics.clear();
    const col = this.hoverColumn ?? (this.cursorVisible ? this.cursorColumn : null);
    if (col === null) return;
    const { left, top, cell } = this.metrics;
    graphics.fillStyle(0xffffff, 0.07);
    graphics.fillRoundedRect(left + col * cell + 2, top + 2, cell - 4, cell * ROWS - 4, 10);
    if (this.session.over || !this.session.turnIsHuman) return;
    const row = lowRow(this.session.grid, col);
    if (row < 0) return;
    const center = this.cellCenter(row, col);
    const color = this.session.myColor === 1 ? RED : BLUE;
    graphics.fillStyle(color, 0.22);
    graphics.fillCircle(center.x, center.y, this.discRadius);
    graphics.lineStyle(2, color, 0.55);
    graphics.strokeCircle(center.x, center.y, this.discRadius);
  }

  private drawDashedCircle(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    radius: number,
    color: number,
    width: number,
  ): void {
    const segments = 24;
    graphics.lineStyle(width, color, 1);
    for (let index = 0; index < segments; index += 2) {
      const from = (index / segments) * Math.PI * 2;
      const to = ((index + 1) / segments) * Math.PI * 2;
      graphics.beginPath();
      graphics.arc(x, y, radius, from, to);
      graphics.strokePath();
    }
  }

  /* --------------------------------- actions -------------------------------- */

  private tryDrop(col: number): void {
    if (!this.canPlay()) return;
    this.cursorColumn = col;
    this.cursorVisible = true;
    if (this.session.humanDrop(col)) this.afterMove();
  }

  private afterMove(): void {
    this.oneShotHint = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.rebuild(false);
    this.updateHud();
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const col = this.session.hintColumn();
    if (col === null) return;
    this.oneShotHint = col;
    this.redrawMarks();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.redrawMarks();
    });
  }

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.needsAi()) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.needsAi()) return;
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi()) return;
      if (this.session.aiDrop()) this.afterMove();
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const online = session.onlineMode;
    this.shell.setChip("turn", session.over ? "OVER" : session.turn === 1 ? "RED" : "BLUE");
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("you", online ? `You: ${session.myColor === 1 ? "Red" : "Blue"}` : "You: Red");
    this.shell.setChip("level", online ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      online
        ? `${session.online?.state.scores[session.onlineSeat] ?? 0}W`
        : `${session.score.wins}W \u00b7 ${session.score.losses}L \u00b7 ${session.score.draws}D`,
    );
    this.shell.setChip(
      "best",
      online ? `Room ${session.online?.code ?? ""}` : session.bestStreak > 0 ? `${session.bestStreak}W` : "\u2014",
    );
    this.shell.setChip("mode", online ? "Online" : `AI ${this.aiStrength}`);
    this.shell.setActiveSeat(session.onlineSeat as 0 | 1 | 2 | 3);
  }

  private statusText(): string {
    const session = this.session;
    if (session.onlineMode) {
      if (session.over) {
        if (session.winner === 0) return "Draw";
        return session.winner === session.myColor ? "You win" : "You lose";
      }
      return session.turnIsHuman ? "Your turn" : `P${session.turn} thinking`;
    }
    if (session.over) {
      if (session.winner === 0) return "Draw";
      return session.winner === 1 ? "You win" : "AI wins";
    }
    if (session.turn === 1) {
      return session.level.objective.type === "win_in"
        ? `Win in ${session.level.objective.moves}`
        : "Your turn";
    }
    return "AI thinking";
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(750, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: RoundResult): void {
    if (this.session.onlineMode) {
      const title = result.draw ? "Draw" : result.won ? "You win!" : "You lose";
      const actions: DialogAction[] = [
        { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${title === "Draw" ? "Papan penuh." : title === "You win!" ? "Kamu menyambung empat lebih dulu." : "Lawan menyambung empat lebih dulu."}`,
        actions,
      });
      return;
    }
    const title = result.draw ? "Draw" : result.won ? "You win!" : "AI wins";
    const parts = [`Level ${result.level} \u00b7 ${result.name}. ${this.session.objectiveText}.`];
    parts.push(`Session ${result.score.wins}-${result.score.losses}-${result.score.draws}.`);
    if (result.won) {
      parts.push(
        result.campaignComplete
          ? "Campaign complete - endless levels unlocked."
          : `Level ${result.level + 1} unlocked.`,
      );
    } else {
      parts.push("Try this level again.");
    }
    if (result.assisted) parts.push("Cheat used - best streak not saved.");
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/** Converts a CSS hex token to the 0xRRGGBB number Phaser wants. */
function colorFromText(value: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  return match?.[1] ? Number.parseInt(match[1], 16) : 0xffffff;
}
