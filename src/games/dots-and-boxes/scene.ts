/*
 * Phaser view for Dots and Boxes. Rules, the bot and campaign state live in
 * logic.ts/session.ts; this file draws the dot grid and turns pointer,
 * keyboard and touch-pad input into session moves.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { allEdgeKeys, clamp, objectiveText, parseEdge, sideCount } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DotsSession, type RoundResult } from "./session";

const C = cartridge("dots-and-boxes");

const BACKGROUND = C.fieldDeep;
const PAPER = C.paper;
const PAPER_SHADE = MIX.silverLight;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const PLAYER = VGA.navy;
const PLAYER_LIGHT = VGA.blue;
const PLAYER_DARK = MIX.deepNavy;
const BOT = VGA.maroon;
const BOT_LIGHT = VGA.red;
const BOT_DARK = MIX.deepMaroon;
const HINT = VGA.green;
const HINT_LIGHT = VGA.lime;
const HINT_DARK = MIX.deepGreen;
const MARK = VGA.yellow;
const DANGER = VGA.maroon;

const FRAME_PAD = 16;
const SCORE_BAND = 28;
const SCORE_INNER = 4;

type Direction = "up" | "down" | "left" | "right";

interface EdgeGeometry {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

interface PixelRect {
  x: number;
  y: number;
  w: number;
  h: number;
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
  private frameGfx: Phaser.GameObjects.Graphics | null = null;
  private boxGfx: Phaser.GameObjects.Graphics | null = null;
  private guideGfx: Phaser.GameObjects.Graphics | null = null;
  private lineGfx: Phaser.GameObjects.Graphics | null = null;
  private cursorGfx: Phaser.GameObjects.Graphics | null = null;
  private dotGfx: Phaser.GameObjects.Graphics | null = null;
  private countTexts: Phaser.GameObjects.Text[] = [];
  private scoreLabels: Phaser.GameObjects.Text[] = [];
  private scoreValues: Phaser.GameObjects.Text[] = [];
  private scoreWells: PixelRect[] = [];
  private readonly zones = new Map<string, Phaser.GameObjects.Zone>();

  private gap = 72;
  private originX = 0;
  private originY = 0;

  private seenBoxes: number[] = [];
  private flashBoxes = new Set<number>();
  private flashStep = 0;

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

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.resultTimer?.remove(false);
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.botElapsed = 0;
    this.hoverKey = null;
    this.session.newGame();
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.resultTimer?.remove(false);
    this.shell.hideDialog("result");
    this.botElapsed = 0;
    this.hoverKey = null;
    this.session.cheatGoTo(index);
    this.buildBoard();
    this.updateHud();
    this.announce();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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

    this.frameGfx = this.add.graphics();
    this.boxGfx = this.add.graphics();
    this.guideGfx = this.add.graphics();
    this.lineGfx = this.add.graphics();
    this.cursorGfx = this.add.graphics();
    this.dotGfx = this.add.graphics();
    layer.add([this.frameGfx, this.boxGfx, this.guideGfx, this.lineGfx, this.cursorGfx, this.dotGfx]);

    this.countTexts = [];
    for (let index = 0; index < size * size; index += 1) {
      const text = this.add
        .text(0, 0, "0", pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
        .setOrigin(0.5)
        .setVisible(false);
      layer.add(text);
      this.countTexts.push(text);
    }

    this.scoreLabels = [];
    this.scoreValues = [];
    const labels = ["YOU", "BOT", "TURN"] as const;
    labels.forEach((label, index) => {
      const valueColor = index === 0 ? PLAYER : index === 1 ? BOT : INK;
      const labelText = this.add
        .text(0, 0, label, pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
        .setOrigin(0, 0.5);
      const valueText = this.add
        .text(0, 0, index === 2 ? "YOU" : "0", pixelTextStyle(14, hex(valueColor), { bold: true }))
        .setOrigin(1, 0.5);
      layer.add([labelText, valueText]);
      this.scoreLabels.push(labelText);
      this.scoreValues.push(valueText);
    });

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
    this.seenBoxes = this.session.state.boxes.slice();
    this.flashBoxes.clear();
    this.flashStep = 0;
    this.layoutBoard();
  }

  private destroyBoard(): void {
    this.boardLayer?.destroy(true);
    this.boardLayer = null;
    this.frameGfx = null;
    this.boxGfx = null;
    this.guideGfx = null;
    this.lineGfx = null;
    this.cursorGfx = null;
    this.dotGfx = null;
    this.countTexts = [];
    this.scoreLabels = [];
    this.scoreValues = [];
    this.scoreWells = [];
    this.seenBoxes = [];
    this.flashBoxes.clear();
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
    // Dot grid geometry is shared with the room e2e test: keep the formula.
    this.gap = Math.floor(
      clamp(Math.min((width - margin * 2) / size, (availableHeight - margin * 2) / size), 26, 112),
    );
    this.originX = Math.floor((width - this.gap * size) / 2);
    this.originY = Math.floor(Math.max(margin / 2, (availableHeight - this.gap * size) / 2));

    const span = this.gap * size + FRAME_PAD * 2;
    const bandY = this.originY - FRAME_PAD + span;
    const wellWidth = Math.floor((span - SCORE_INNER * 4) / 3);
    const wellHeight = SCORE_BAND - SCORE_INNER * 2;
    this.scoreWells = [0, 1, 2].map((index) => ({
      x: this.originX - FRAME_PAD + SCORE_INNER + index * (wellWidth + SCORE_INNER),
      y: bandY + SCORE_INNER,
      w: wellWidth,
      h: wellHeight,
    }));
    this.scoreWells.forEach((well, index) => {
      this.scoreLabels[index]?.setPosition(well.x + 5, Math.round(well.y + well.h / 2));
      this.scoreValues[index]?.setPosition(well.x + well.w - 5, Math.round(well.y + well.h / 2));
    });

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
    const frameGfx = this.frameGfx;
    const boxGfx = this.boxGfx;
    const guideGfx = this.guideGfx;
    const lineGfx = this.lineGfx;
    const cursorGfx = this.cursorGfx;
    const dotGfx = this.dotGfx;
    if (!frameGfx || !boxGfx || !guideGfx || !lineGfx || !cursorGfx || !dotGfx) return;

    this.syncClaimFlash();

    frameGfx.clear();
    boxGfx.clear();
    guideGfx.clear();
    lineGfx.clear();
    cursorGfx.clear();
    dotGfx.clear();

    const state = this.session.state;
    const size = state.size;
    const canAct = this.canAct();
    const dotRadius = Math.round(clamp(this.gap * 0.09, 3, 6));
    const barThickness = Math.max(4, Math.min(10, Math.round((this.gap * 0.16) / 2) * 2));
    const boxInset = Math.max(3, Math.round(this.gap * 0.15));

    this.drawFrame(frameGfx, size);
    this.drawScoreboard(frameGfx);

    for (let row = 0; row < size; row += 1) {
      for (let col = 0; col < size; col += 1) {
        const index = row * size + col;
        const owner = state.boxes[index] ?? 0;
        const left = this.dotX(col) + boxInset;
        const top = this.dotY(row) + boxInset;
        const span = this.gap - boxInset * 2;
        if (owner !== 0) this.drawClaimedBox(boxGfx, left, top, span, owner);

        const text = this.countTexts[index];
        if (text) {
          const show = this.session.cheats.counts && owner === 0 && !state.over;
          text.setVisible(show);
          if (show) {
            const count = sideCount(state, row, col);
            text.setText(String(count));
            text.setColor(hex(count >= 3 ? DANGER : INK_MUTED));
            text.setFontSize(this.gap >= 64 ? 14 : 12);
            text.setPosition(
              Math.round(this.dotX(col) + this.gap / 2),
              Math.round(this.dotY(row) + this.gap / 2),
            );
          }
        }
      }
    }

    for (const key of Object.keys(state.edges)) {
      if (state.edges[key]) continue;
      const geometry = this.edgeGeometry(key);
      if (geometry) this.drawSlot(guideGfx, geometry, dotRadius);
    }

    for (const key of Object.keys(state.edges)) {
      const owner = state.edges[key] ?? 0;
      if (owner === 0) continue;
      const geometry = this.edgeGeometry(key);
      if (!geometry) continue;
      const rect = this.barRect(geometry, barThickness, dotRadius);
      if (!rect) continue;
      if (owner === 1) this.drawBar(lineGfx, rect, PLAYER, PLAYER_LIGHT, PLAYER_DARK);
      else this.drawBar(lineGfx, rect, BOT, BOT_LIGHT, BOT_DARK);
    }

    for (const index of this.flashBoxes) {
      const row = Math.floor(index / size);
      const col = index % size;
      this.drawClaimFlash(
        cursorGfx,
        this.dotX(col) + boxInset,
        this.dotY(row) + boxInset,
        this.gap - boxInset * 2,
      );
    }

    if (canAct && this.hoverKey && !state.edges[this.hoverKey]) {
      const geometry = this.edgeGeometry(this.hoverKey);
      const rect = geometry ? this.barRect(geometry, barThickness, dotRadius) : null;
      if (rect) ditherFill(cursorGfx, rect.x, rect.y, rect.w, rect.h, PAPER, PLAYER, DITHER.check25, 2);
    }

    if (canAct && this.cursorKey && !state.edges[this.cursorKey]) {
      const geometry = this.edgeGeometry(this.cursorKey);
      const rect = geometry ? this.barRect(geometry, barThickness, dotRadius) : null;
      if (rect) this.dashedRect(cursorGfx, rect.x - 3, rect.y - 3, rect.w + 6, rect.h + 6);
    }

    const hint = this.session.hintKey;
    if (hint && !state.edges[hint]) {
      const geometry = this.edgeGeometry(hint);
      const rect = geometry ? this.barRect(geometry, barThickness, dotRadius) : null;
      if (rect) {
        bevelRect(cursorGfx, rect.x, rect.y, rect.w, rect.h, {
          fill: HINT,
          light: HINT_LIGHT,
          dark: HINT_DARK,
          thickness: 1,
        });
        const cx = Math.round(rect.x + rect.w / 2);
        const cy = Math.round(rect.y + rect.h / 2);
        const out: Array<[number, number]> = [
          [cx, cy - 5],
          [cx + 5, cy],
          [cx, cy + 5],
          [cx - 5, cy],
        ];
        const inside: Array<[number, number]> = [
          [cx, cy - 2],
          [cx + 2, cy],
          [cx, cy + 2],
          [cx - 2, cy],
        ];
        fillPolygon(cursorGfx, out, MARK);
        fillPolygon(cursorGfx, inside, HINT_DARK);
      }
    }

    const last = state.last;
    if (last && state.edges[last]) {
      const geometry = this.edgeGeometry(last);
      const rect = geometry ? this.barRect(geometry, barThickness, dotRadius) : null;
      if (rect) {
        const cx = Math.round(rect.x + rect.w / 2);
        const cy = Math.round(rect.y + rect.h / 2);
        pixelRect(cursorGfx, cx - 3, cy - 3, 6, 6, INK);
        pixelRect(cursorGfx, cx - 2, cy - 2, 4, 4, MARK);
      }
    }

    for (let row = 0; row <= size; row += 1) {
      for (let col = 0; col <= size; col += 1) {
        const x = this.dotX(col);
        const y = this.dotY(row);
        pixelEllipse(dotGfx, x, y, dotRadius, dotRadius, INK);
        pixelRect(dotGfx, x - dotRadius + 1, y - dotRadius + 1, 2, 2, VGA.gray);
      }
    }

    this.syncScoreTexts();
  }

  private drawFrame(g: Phaser.GameObjects.Graphics, size: number): void {
    const x = this.originX - FRAME_PAD;
    const y = this.originY - FRAME_PAD;
    const span = this.gap * size + FRAME_PAD * 2;
    const totalH = span + SCORE_BAND;
    hardShadow(g, x, y, span, totalH, 3);
    bevelRect(g, x, y, span, totalH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x + 4, y + 4, span - 8, span - 8, PAPER, {
      light: PAPER_SHADE,
      dark: VGA.gray,
      thickness: 2,
    });
  }

  private drawScoreboard(g: Phaser.GameObjects.Graphics): void {
    for (const well of this.scoreWells) {
      if (well.w <= 0 || well.h <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: VGA.gray,
        thickness: 2,
      });
    }
    const turnWell = this.scoreWells[2];
    if (!turnWell || turnWell.w <= 0) return;
    const over = this.session.state.over;
    const color = over ? VGA.gray : this.session.state.turn === 1 ? PLAYER : BOT;
    pixelRect(g, turnWell.x + 3, turnWell.y + turnWell.h + 1, turnWell.w - 6, 2, color);
  }

  private drawClaimedBox(
    g: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    span: number,
    owner: number,
  ): void {
    const team = owner === 1 ? PLAYER : BOT;
    const light = owner === 1 ? PLAYER_LIGHT : BOT_LIGHT;
    const dark = owner === 1 ? PLAYER_DARK : BOT_DARK;
    ditherFill(g, left, top, span, span, PAPER, team, DITHER.check50, 2);
    pixelRect(g, left, top, span, 2, team);
    pixelRect(g, left, top + span - 2, span, 2, team);
    pixelRect(g, left, top, 2, span, team);
    pixelRect(g, left + span - 2, top, 2, span, team);
    if (span >= 12) {
      pixelRect(g, left + 2, top + 2, span - 4, 1, light);
      pixelRect(g, left + 2, top + 2, 1, span - 4, light);
      pixelRect(g, left + 2, top + span - 3, span - 4, 1, dark);
      pixelRect(g, left + span - 3, top + 2, 1, span - 4, dark);
    }
  }

  private drawClaimFlash(g: Phaser.GameObjects.Graphics, left: number, top: number, span: number): void {
    if (this.flashStep % 2 === 0) return;
    const grow = (3 - this.flashStep) * 2;
    pixelRect(g, left - grow - 2, top - grow - 2, span + grow * 2 + 4, 2, MARK);
    pixelRect(g, left - grow - 2, top + span + grow, span + grow * 2 + 4, 2, MARK);
    pixelRect(g, left - grow - 2, top - grow, 2, span + grow * 2, MARK);
    pixelRect(g, left + span + grow, top - grow, 2, span + grow * 2, MARK);
  }

  private syncClaimFlash(): void {
    const boxes = this.session.state.boxes;
    const fresh: number[] = [];
    for (let index = 0; index < boxes.length; index += 1) {
      if ((boxes[index] ?? 0) !== 0 && (this.seenBoxes[index] ?? 0) === 0) fresh.push(index);
    }
    this.seenBoxes = boxes.slice();
    if (fresh.length === 0) return;
    this.flashBoxes = new Set(fresh);
    this.flashStep = 3;
    this.tweens.add({
      targets: this,
      flashStep: 0,
      duration: 360,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.renderBoard(),
      onComplete: () => {
        this.flashBoxes.clear();
        this.flashStep = 0;
        this.renderBoard();
      },
    });
  }

  private drawSlot(g: Phaser.GameObjects.Graphics, geometry: EdgeGeometry, dotRadius: number): void {
    const clear = dotRadius + 3;
    if (geometry.y1 === geometry.y2) {
      const x = Math.min(geometry.x1, geometry.x2) + clear;
      const w = Math.abs(geometry.x2 - geometry.x1) - clear * 2;
      if (w <= 0) return;
      pixelRect(g, x, geometry.y1, w, 1, CHROME);
      pixelRect(g, x, geometry.y1 + 1, w, 1, PAPER_SHADE);
      return;
    }
    const y = Math.min(geometry.y1, geometry.y2) + clear;
    const h = Math.abs(geometry.y2 - geometry.y1) - clear * 2;
    if (h <= 0) return;
    pixelRect(g, geometry.x1, y, 1, h, CHROME);
    pixelRect(g, geometry.x1 + 1, y, 1, h, PAPER_SHADE);
  }

  private barRect(geometry: EdgeGeometry, thickness: number, dotRadius: number): PixelRect | null {
    const clear = dotRadius + 2;
    if (geometry.y1 === geometry.y2) {
      const x = Math.min(geometry.x1, geometry.x2) + clear;
      const w = Math.abs(geometry.x2 - geometry.x1) - clear * 2;
      if (w <= 0) return null;
      return { x, y: geometry.y1 - thickness / 2, w, h: thickness };
    }
    const y = Math.min(geometry.y1, geometry.y2) + clear;
    const h = Math.abs(geometry.y2 - geometry.y1) - clear * 2;
    if (h <= 0) return null;
    return { x: geometry.x1 - thickness / 2, y, w: thickness, h };
  }

  private drawBar(
    g: Phaser.GameObjects.Graphics,
    rect: PixelRect,
    fill: number,
    light: number,
    dark: number,
  ): void {
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, { fill, light, dark, thickness: 1 });
  }

  private dashedRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const dash = 4;
    const step = 7;
    const t = 2;
    for (let ox = 0; ox < w; ox += step) {
      const len = Math.min(dash, w - ox);
      pixelRect(g, x + ox, y, len, t, INK);
      pixelRect(g, x + ox, y + h - t, len, t, INK);
    }
    for (let oy = 0; oy < h; oy += step) {
      const len = Math.min(dash, h - oy);
      pixelRect(g, x, y + oy, t, len, INK);
      pixelRect(g, x + w - t, y + oy, t, len, INK);
    }
  }

  private syncScoreTexts(): void {
    const state = this.session.state;
    const seatColors = this.seatColors();
    this.setText(this.scoreValues[0], String(this.session.you));
    this.setText(this.scoreValues[1], String(this.session.them));
    const turnValue = state.over
      ? "OVER"
      : this.session.onlineMode
        ? state.turn === this.session.onlineSeat + 1
          ? "YOU"
          : `P${state.turn}`
        : state.turn === 1
          ? "YOU"
          : "BOT";
    this.setText(this.scoreValues[2], turnValue);
    this.scoreValues[0]?.setColor(hex(seatColors.you));
    this.scoreValues[1]?.setColor(hex(seatColors.them));
    this.scoreValues[2]?.setColor(hex(state.over ? INK_MUTED : state.turn === 1 ? PLAYER : BOT));
  }

  private seatColors(): { you: number; them: number } {
    if (this.session.onlineMode && this.session.onlineSeat === 1) return { you: BOT, them: PLAYER };
    return { you: PLAYER, them: BOT };
  }

  private setText(text: Phaser.GameObjects.Text | undefined, value: string): void {
    if (!text || text.text === value) return;
    text.setText(value);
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
