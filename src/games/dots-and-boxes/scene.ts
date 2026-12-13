/*
 * Phaser view for Dots and Boxes. Rules, the bot and campaign state live in
 * logic.ts/session.ts; this file draws the dot grid and turns pointer,
 * keyboard and touch-pad input into session moves.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { allEdgeKeys, clamp, objectiveText, parseEdge, sideCount } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DotsSession, type RoundResult } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const PLAYER = tokenColor("color-primary", "dark") ?? 0x6366f1;
const BOT = tokenColor("color-danger", "dark") ?? 0xf43f5e;
const HINT = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DOT = 0x64748b;
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#94a3b8";

type Direction = "up" | "down" | "left" | "right";

interface EdgeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface DotsSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class DotsAndBoxesScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DotsSceneHooks;
  readonly session: DotsSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private boxGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private lineGfx: Phaser.GameObjects.Graphics | null = null;
  private cursorGfx: Phaser.GameObjects.Graphics | null = null;
  private dotGfx: Phaser.GameObjects.Graphics | null = null;
  private countTexts: Phaser.GameObjects.Text[] = [];
  private readonly zones = new Map<string, Phaser.GameObjects.Zone>();

  private gap = 72;
  private originX = 0;
  private originY = 0;

  private cursorKey = "";
  private hoverKey: string | null = null;
  private botElapsed = 0;
  private onlineVersion = -1;
  private flashMessage = "";
  private lastStatus = "";
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: DotsSceneHooks) {
    super("dots-and-boxes");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DotsSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layoutBoard, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layoutBoard, this);
      this.flashTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
    this.announce();
  }

  update(_time: number, delta: number): void {
    this.syncOnline();
    this.refreshStatus();
    if (!this.boardLayer) return;

    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "ok")) this.playCursor();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();

    if (this.frozen()) {
      this.botElapsed = 0;
      return;
    }
    if (this.session.state.over) return;

    if (this.session.state.turn === 2 && !this.session.onlineMode) {
      this.botElapsed += delta;
      const delay = this.session.cheats.dumb ? 320 : this.session.effectiveDumb() > 0.5 ? 380 : 560;
      if (this.botElapsed >= delay) {
        this.botElapsed = 0;
        this.session.botMove();
        this.afterSessionChange();
      }
    } else {
      this.botElapsed = 0;
    }
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.ensureCursor();
    this.updateHud();
    this.renderBoard();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "ok", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.botElapsed = 0;
    this.scene.resume();
    this.refreshStatus();
  }

  restartLevel(): void {
    this.resultTimer?.remove(false);
    this.shell.hideDialog("result");
    this.botElapsed = 0;
    this.hoverKey = null;
    this.session.restart();
    this.buildBoard();
    this.updateHud();
    this.announce();
  }

  nextLevel(): void {
    const target = this.session.levelIndex + 1;
    const cleared = this.session.over && this.session.objectiveMet;
    if (!cleared && this.session.unlocked < target) {
      this.flash("Clear this level first");
      return;
    }
    this.resultTimer?.remove(false);
    this.shell.hideDialog("result");
    this.botElapsed = 0;
    this.hoverKey = null;
    this.session.next();
    this.buildBoard();
    this.updateHud();
    this.announce();
  }

  /* -------------------------------- cheats ------------------------------- */

  hintCheat(): void {
    if (this.frozen() || !this.session.canPlay) return;
    const key = this.session.hint();
    if (!key) return;
    this.cursorKey = key;
    this.renderBoard();
    this.flash("Best move highlighted");
  }

  autoClaimCheat(): void {
    if (this.frozen()) return;
    const claimed = this.session.autoClaim();
    this.flash(claimed > 0 ? `Auto-claimed ${claimed} box(es)` : "No open boxes");
    this.afterSessionChange();
  }

  undoCheat(): void {
    this.shell.hideDialog("result");
    if (this.session.undo()) this.flash("Move undone");
    this.afterSessionChange();
  }

  skipBotCheat(): void {
    if (this.frozen()) return;
    if (this.session.skipBot()) this.flash("Bot turn skipped");
    this.afterSessionChange();
  }

  toggleDumbCheat(): boolean {
    const on = this.session.toggleDumb();
    this.flash(on ? "Bot: random moves" : "Bot: level AI");
    return on;
  }

  toggleCountsCheat(): boolean {
    const on = this.session.toggleCounts();
    this.flash(on ? "Side counts on" : "Side counts off");
    this.renderBoard();
    return on;
  }

  get dumbEnabled(): boolean {
    return this.session.cheats.dumb;
  }

  get countsEnabled(): boolean {
    return this.session.cheats.counts;
  }

  /* ------------------------------- helpers ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canAct(): boolean {
    return this.session.canPlay && !this.frozen();
  }

  private announce(): void {
    const starter = this.session.state.turn === 1 ? "you start" : "bot starts";
    this.flash(`Level ${this.session.levelIndex}: ${this.session.level.name} \u00b7 ${starter}`);
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(1600, () => {
      this.flashMessage = "";
      this.refreshStatus();
    });
    this.refreshStatus();
  }

  private statusText(): string {
    if (this.flashMessage) return this.flashMessage;
    if (this.shell.isPaused()) return "Paused";
    if (this.shell.isDialogOpen("help")) return "How to play";
    if (this.shell.isDialogOpen("cheats")) return "Cheats";
    const state = this.session.state;
    if (this.session.onlineMode) {
      if (state.over) {
        if (this.session.you === this.session.them) return "Draw";
        return this.session.you > this.session.them ? "You win!" : "You lose";
      }
      return this.canAct() ? "Your turn" : `${this.session.turnLabel} thinking...`;
    }
    if (state.over) {
      if (this.session.objectiveMet) return "Level clear!";
      return this.session.you === this.session.them ? "Draw - try again" : "Objective failed - try again";
    }
    if (this.canAct()) return "Your turn";
    return "Bot thinking...";
  }

  private refreshStatus(): void {
    const text = this.statusText();
    if (text === this.lastStatus) return;
    this.lastStatus = text;
    this.shell.setChip("status", text);
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("turn", this.session.turnLabel);
    this.shell.setChip("you", String(this.session.you));
    this.shell.setChip("bot", String(this.session.them));
    this.shell.setChip("left", String(this.session.remaining));
    this.shell.setChip("goal", this.session.objectiveLabel);
    this.shell.setChip("mode", this.session.modeLabel);
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : String(this.session.bestScore),
    );
    this.shell.setActiveSeat(
      (this.session.onlineMode ? this.session.onlineSeat : this.session.state.turn - 1) as 0 | 1 | 2 | 3,
    );
    this.refreshStatus();
  }

  private afterSessionChange(): void {
    this.ensureCursor();
    this.updateHud();
    this.renderBoard();
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => {
      if (this.session.onlineMode) {
        const title =
          result.you === result.them ? "Draw" : result.won ? "You win!" : "You lose";
        this.shell.showDialog("result", {
          title,
          body: `Room ${this.session.online?.code ?? ""}. Kamu ${result.you} - ${result.them} lawan.`,
          actions: [
            { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
            { label: "Close" },
          ],
        });
        return;
      }
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const title = result.won
        ? result.best
          ? "New best!"
          : "Level clear!"
        : result.you === result.them
          ? "Draw"
          : "You lose";
      const objectiveLine = `Objective: ${objectiveText(result.objective)} ${result.won ? "\u2713" : "\u2717"}`;
      const cheatLine = result.cheated ? " Cheats were used this round." : "";
      const campaignLine =
        result.won && result.level >= CAMPAIGN_LEVELS ? " Campaign complete - endless levels unlocked!" : "";
      const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
      if (result.won) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: `You ${result.you} - ${result.them} Bot. ${objectiveLine}.${cheatLine}${campaignLine}`,
        actions,
      });
      this.refreshStatus();
    });
  }

  /* -------------------------------- board -------------------------------- */

  private dotX(col: number): number {
    return this.originX + col * this.gap;
  }

  private dotY(row: number): number {
    return this.originY + row * this.gap;
  }

  private edgeGeometry(key: string): EdgeGeometry | null {
    const edge = parseEdge(key);
    if (!edge) return null;
    if (edge.kind === "h") {
      return { x1: this.dotX(edge.col), y1: this.dotY(edge.row), x2: this.dotX(edge.col + 1), y2: this.dotY(edge.row) };
    }
    return { x1: this.dotX(edge.col), y1: this.dotY(edge.row), x2: this.dotX(edge.col), y2: this.dotY(edge.row + 1) };
  }

  private edgeMidpoint(key: string): { x: number; y: number } {
    const edge = parseEdge(key);
    if (!edge) return { x: 0, y: 0 };
    return edge.kind === "h" ? { x: edge.col + 0.5, y: edge.row } : { x: edge.col, y: edge.row + 0.5 };
  }

  private buildBoard(): void {
    this.destroyBoard();
    const size = this.session.state.size;
    const layer = this.add.container(0, 0);
    this.boardLayer = layer;

    this.boxGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.lineGfx = this.add.graphics();
    this.cursorGfx = this.add.graphics();
    this.dotGfx = this.add.graphics();
    layer.add([this.boxGfx, this.guideGfx, this.lineGfx, this.cursorGfx, this.dotGfx]);

    this.countTexts = [];
    for (let index = 0; index < size * size; index += 1) {
      const text = this.add
        .text(0, 0, "0", { fontFamily: UI_FONT, fontSize: "14px", fontStyle: "bold", color: TEXT_MUTED })
        .setOrigin(0.5)
        .setVisible(false);
      layer.add(text);
      this.countTexts.push(text);
    }

    this.zones.clear();
    for (const key of allEdgeKeys(size)) {
      const zone = this.add.zone(0, 0, 10, 10).setOrigin(0.5);
      zone.setInteractive({ useHandCursor: true });
      zone.on("pointerover", () => {
        this.hoverKey = key;
        this.renderBoard();
      });
      zone.on("pointerout", () => {
        if (this.hoverKey === key) this.hoverKey = null;
        this.renderBoard();
      });
      zone.on("pointerdown", () => this.onEdgeTap(key));
      layer.add(zone);
      this.zones.set(key, zone);
    }

    this.cursorKey = this.session.freeKeys[0] ?? allEdgeKeys(size)[0] ?? "";
    this.hoverKey = null;
    this.layoutBoard();
  }

  private destroyBoard(): void {
    this.boardLayer?.destroy(true);
    this.boardLayer = null;
    this.boxGfx = null;
    this.guideGfx = null;
    this.lineGfx = null;
    this.cursorGfx = null;
    this.dotGfx = null;
    this.countTexts = [];
    this.zones.clear();
  }

  private layoutBoard(): void {
    if (!this.boardLayer) return;
    const size = this.session.state.size;
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 30;
    // The touch pad overlays the bottom of the stage; keep the board above it.
    const padReserve = Math.min(88, height * 0.22);
    const availableHeight = Math.max(140, height - padReserve);
    this.gap = clamp(
      Math.min((width - margin * 2) / size, (availableHeight - margin * 2) / size),
      26,
      112,
    );
    this.originX = (width - this.gap * size) / 2;
    this.originY = Math.max(margin / 2, (availableHeight - this.gap * size) / 2);

    for (const [key, zone] of this.zones) {
      const edge = parseEdge(key);
      if (!edge) continue;
      const horizontal = edge.kind === "h";
      const hit = Math.max(22, this.gap * 0.42);
      zone.setPosition(
        this.dotX(edge.col + (horizontal ? 0.5 : 0)),
        this.dotY(edge.row + (horizontal ? 0 : 0.5)),
      );
      zone.setSize(horizontal ? this.gap : hit, horizontal ? hit : this.gap);
    }

    this.renderBoard();
  }

  private renderBoard(): void {
    const boxGfx = this.boxGfx;
    const guideGfx = this.guideGfx;
    const lineGfx = this.lineGfx;
    const cursorGfx = this.cursorGfx;
    const dotGfx = this.dotGfx;
    if (!boxGfx || !guideGfx || !lineGfx || !cursorGfx || !dotGfx) return;

    boxGfx.clear();
    guideGfx.clear();
    lineGfx.clear();
    cursorGfx.clear();
    dotGfx.clear();

    const state = this.session.state;
    const size = state.size;
    const inset = Math.max(6, this.gap * 0.12);
    const lineWidth = Math.max(3, this.gap * 0.07);
    const canAct = this.canAct();

    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const index = row * size + col;
        const owner = state.boxes[index] ?? 0;
        const left = this.dotX(col) + inset;
        const top = this.dotY(row) + inset;
        const span = this.gap - inset * 2;
        const radius = Math.max(4, this.gap * 0.1);
        if (owner !== 0) {
          const color = owner === 1 ? PLAYER : BOT;
          boxGfx.fillStyle(color, 0.16);
          boxGfx.fillRoundedRect(left, top, span, span, radius);
          boxGfx.lineStyle(2, color, 0.5);
          boxGfx.strokeRoundedRect(left, top, span, span, radius);
        }
        const text = this.countTexts[index];
        if (text) {
          const show = this.session.cheats.counts && owner === 0 && !state.over;
          text.setVisible(show);
          if (show) {
            text.setText(String(sideCount(state, row, col)));
            text.setFontSize(Math.max(10, Math.round(this.gap * 0.24)));
            text.setPosition(this.dotX(col) + this.gap / 2, this.dotY(row) + this.gap / 2);
          }
        }
      }
    }

    for (const key of Object.keys(state.edges)) {
      const geometry = this.edgeGeometry(key);
      if (!geometry) continue;
      if (state.edges[key]) continue;
      guideGfx.lineStyle(2, EDGE, 0.55);
      guideGfx.lineBetween(geometry.x1, geometry.y1, geometry.x2, geometry.y2);
    }

    for (const key of Object.keys(state.edges)) {
      const owner = state.edges[key] ?? 0;
      if (owner === 0) continue;
      const geometry = this.edgeGeometry(key);
      if (!geometry) continue;
      lineGfx.lineStyle(lineWidth, owner === 1 ? PLAYER : BOT, 1);
      lineGfx.lineBetween(geometry.x1, geometry.y1, geometry.x2, geometry.y2);
      lineGfx.fillStyle(owner === 1 ? PLAYER : BOT, 1);
      lineGfx.fillCircle(geometry.x1, geometry.y1, lineWidth / 2);
      lineGfx.fillCircle(geometry.x2, geometry.y2, lineWidth / 2);
    }

    if (canAct && this.hoverKey && !state.edges[this.hoverKey]) {
      const geometry = this.edgeGeometry(this.hoverKey);
      if (geometry) {
        cursorGfx.lineStyle(lineWidth, PLAYER, 0.4);
        cursorGfx.lineBetween(geometry.x1, geometry.y1, geometry.x2, geometry.y2);
      }
    }

    if (canAct && this.cursorKey && !state.edges[this.cursorKey]) {
      const geometry = this.edgeGeometry(this.cursorKey);
      if (geometry) {
        cursorGfx.lineStyle(Math.max(4, lineWidth + 1), PLAYER, 0.7);
        this.drawDashed(cursorGfx, geometry, Math.max(5, this.gap * 0.12), Math.max(4, this.gap * 0.08));
      }
    }

    const hint = this.session.hintKey;
    if (hint && !state.edges[hint]) {
      const geometry = this.edgeGeometry(hint);
      if (geometry) {
        cursorGfx.lineStyle(lineWidth + 7, HINT, 0.22);
        cursorGfx.lineBetween(geometry.x1, geometry.y1, geometry.x2, geometry.y2);
        cursorGfx.lineStyle(lineWidth, HINT, 1);
        cursorGfx.lineBetween(geometry.x1, geometry.y1, geometry.x2, geometry.y2);
      }
    }

    const dotRadius = clamp(this.gap * 0.075, 2.5, 6);
    dotGfx.fillStyle(DOT, 1);
    for (let row = 0; row <= size; row += 1) {
      for (let col = 0; col <= size; col += 1) {
        dotGfx.fillCircle(this.dotX(col), this.dotY(row), dotRadius);
      }
    }
  }

  private drawDashed(
    graphics: Phaser.GameObjects.Graphics,
    geometry: EdgeGeometry,
    dash: number,
    space: number,
  ): void {
    const { x1, y1, x2, y2 } = geometry;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    let traveled = 0;
    while (traveled < length) {
      const segment = Math.min(dash, length - traveled);
      const startX = x1 + ux * traveled;
      const startY = y1 + uy * traveled;
      graphics.lineBetween(startX, startY, startX + ux * segment, startY + uy * segment);
      traveled += dash + space;
    }
  }

  /* -------------------------------- input -------------------------------- */

  private ensureCursor(): void {
    const free = this.session.freeKeys;
    if (free.length === 0) return;
    if (free.includes(this.cursorKey)) return;
    const origin = this.edgeMidpoint(this.cursorKey);
    let best = free[0] ?? "";
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const key of free) {
      const point = this.edgeMidpoint(key);
      const distance = (point.x - origin.x) ** 2 + (point.y - origin.y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = key;
      }
    }
    this.cursorKey = best;
  }

  private moveCursor(direction: Direction): void {
    if (this.frozen()) return;
    const free = this.session.freeKeys;
    const pool = free.length > 0 ? free : Object.keys(this.session.state.edges);
    const origin = this.edgeMidpoint(this.cursorKey);
    const vector: Record<Direction, { x: number; y: number }> = {
      up: { x: 0, y: -1 },
      down: { x: 0, y: 1 },
      left: { x: -1, y: 0 },
      right: { x: 1, y: 0 },
    };
    const axis = vector[direction];
    let best: string | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const key of pool) {
      if (key === this.cursorKey) continue;
      const point = this.edgeMidpoint(key);
      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      const along = dx * axis.x + dy * axis.y;
      if (along <= 0) continue;
      const perpendicular = Math.abs(dx * axis.y - dy * axis.x);
      const score = along + perpendicular * 2.5;
      if (score < bestScore) {
        bestScore = score;
        best = key;
      }
    }
    if (best) {
      this.cursorKey = best;
      this.session.hintKey = null;
      this.renderBoard();
    }
  }

  private playCursor(): void {
    if (!this.canAct()) return;
    if (!this.session.freeKeys.includes(this.cursorKey)) return;
    const gained = this.session.playHuman(this.cursorKey);
    if (gained === null) return;
    this.hoverKey = null;
    this.afterSessionChange();
  }

  private onEdgeTap(key: string): void {
    if (!this.canAct()) return;
    if (!this.session.freeKeys.includes(key)) return;
    this.cursorKey = key;
    this.hoverKey = null;
    const gained = this.session.playHuman(key);
    if (gained === null) return;
    this.afterSessionChange();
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

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor("up"));
    keyboard?.on("keydown-DOWN", () => this.moveCursor("down"));
    keyboard?.on("keydown-LEFT", () => this.moveCursor("left"));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor("right"));
    keyboard?.on("keydown-W", () => this.moveCursor("up"));
    keyboard?.on("keydown-S", () => this.moveCursor("down"));
    keyboard?.on("keydown-A", () => this.moveCursor("left"));
    keyboard?.on("keydown-D", () => this.moveCursor("right"));
    keyboard?.on("keydown-ENTER", () => this.playCursor());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.playCursor();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.frozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (!this.frozen()) this.nextLevel();
    });
    keyboard?.on("keydown-U", () => {
      if (!this.frozen()) this.undoCheat();
    });
  }
}
