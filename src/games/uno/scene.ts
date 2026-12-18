/*
 * Phaser view for Uno. Rules, AI and campaign state live in logic.ts,
 * levels.ts and session.ts; this file draws the table with the shared pixel
 * kit and turns pointer, keyboard and touch-pad input into plays.
 *
 * Visuals follow the OS 9x pixel design system: a chrome-framed, sunken table
 * felt, chunky stamped cards, a beveled draw stack and a silver color picker.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
  type DitherPattern,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  COLORS,
  type UnoCard,
  type UnoColor,
  canPlay,
  cardGlyph,
  cardKey,
  cap,
  isWild,
  topCard,
} from "./logic";
import { UnoSession, type UnoResult } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("uno");
const BACKGROUND = MIX.night;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const ON_DARK = MIX.silverLight;
const HINT = VGA.yellow;
const HINT_EDGE = VGA.lime;
const SELECTED = VGA.yellow;
const ACTION = C.accent;

interface FaceColors {
  face: number;
  deep: number;
  ink: number;
}

/* Card faces stay in the VGA family so every shade is a discrete step. */
const FACE: Record<UnoCard["color"], FaceColors> = {
  red: { face: VGA.red, deep: MIX.deepMaroon, ink: MIX.deepMaroon },
  yellow: { face: VGA.yellow, deep: MIX.deepOlive, ink: MIX.brown },
  green: { face: VGA.green, deep: MIX.deepGreen, ink: MIX.deepGreen },
  blue: { face: VGA.blue, deep: VGA.navy, ink: VGA.navy },
  wild: { face: VGA.black, deep: MIX.deepPurple, ink: VGA.black },
};

const WILD_BANDS = [VGA.red, VGA.yellow, VGA.green, VGA.blue] as const;
const TEXT_STEPS: readonly PixelTextSize[] = [12, 14, 16, 24, 32];

/** Largest tested pixel-font step that fits in `value`. */
function textStep(value: number): PixelTextSize {
  let step: PixelTextSize = 12;
  for (const size of TEXT_STEPS) if (size <= value) step = size;
  return step;
}

/** Adds only the lit cells of a dither pattern, shading what is already drawn. */
function ditherOverlay(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  pattern: DitherPattern = DITHER.check50,
  cell = 2,
): void {
  const px = Math.round(x);
  const py = Math.round(y);
  const w = Math.round(width);
  const h = Math.round(height);
  if (w <= 0 || h <= 0) return;
  const rows = pattern.length;
  const cols = pattern[0]?.length ?? 1;
  const tileW = Math.max(1, cols * cell);
  const tileH = Math.max(1, rows * cell);
  g.fillStyle(color, 1);
  for (let ty = 0; ty < h; ty += tileH) {
    for (let ry = 0; ry < rows; ry += 1) {
      const row = pattern[ry];
      if (!row) continue;
      const cellY = ty + ry * cell;
      if (cellY >= h) break;
      const cellH = Math.min(cell, h - cellY);
      for (let tx = 0; tx < w; tx += tileW) {
        for (let rx = 0; rx < cols; rx += 1) {
          if (!row[rx]) continue;
          const cellX = tx + rx * cell;
          if (cellX >= w) break;
          g.fillRect(px + cellX, py + cellY, Math.min(cell, w - cellX), cellH);
        }
      }
    }
  }
}

/** Respects the OS reduced-motion setting for the one decorative tween. */
function prefersReducedMotion(): boolean {
  return (
    typeof globalThis.matchMedia === "function" &&
    globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Colour initial + rank/symbol, so a face never relies on colour alone. */
function pipLabel(card: UnoCard): string {
  const mark =
    card.kind === "num"
      ? String(card.rank ?? 0)
      : card.kind === "skip"
        ? "S"
        : card.kind === "rev"
          ? "R"
          : card.kind === "draw2"
            ? "+2"
            : card.kind === "wild4"
              ? "W4"
              : "W";
  if (card.color === "wild") return mark;
  return `${card.color.charAt(0).toUpperCase()}${mark}`;
}

/** Text ink that stays readable on each card colour. */
function colorInk(color: UnoColor): number {
  return color === "yellow" || color === "red" ? INK : PAPER;
}

const AI_DELAY_MIN = 650;
const AI_DELAY_MAX = 1200;
const RESULT_DELAY = 700;
const HINT_MS = 2400;

export interface UnoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface CardStyle {
  /** Unplayable: shaded with a discrete dither instead of lowered opacity. */
  dim?: boolean;
  edge?: number;
  edgeWidth?: number;
  /** Corner-bracket accent for cards that can be played right now. */
  bracket?: number;
}

interface HandMetrics {
  cardW: number;
  cardH: number;
  perRow: number;
  rows: number;
  gap: number;
  totalHeight: number;
}

export class UnoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: UnoSceneHooks;
  readonly session: UnoSession;

  private felt: Phaser.GameObjects.TileSprite | null = null;
  private oppLayer: Phaser.GameObjects.Container | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private handLayer: Phaser.GameObjects.Container | null = null;
  private pickerLayer: Phaser.GameObjects.Container | null = null;
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private selected = 0;
  private pickerIndex: number | null = null;
  private oneShotHint: number | null = null;
  private flashMessage = "";
  private handTop = 0;
  private tableMidY = 0;
  private discardPop = 1;
  private lastTopKey = "";

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: UnoResult | null = null;
  private lastHandoffKey = "";

  constructor(shell: GameShell, hooks: UnoSceneHooks) {
    super("uno");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new UnoSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.felt = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "uno-felt", FELT, FELT_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0)
      .setDepth(-1);
    this.boardBg = this.add.graphics().setDepth(0);
    this.oppLayer = this.add.container(0, 0).setDepth(1);
    this.tableLayer = this.add.container(0, 0).setDepth(2);
    this.handLayer = this.add.container(0, 0).setDepth(3);
    this.pickerLayer = this.add.container(0, 0).setDepth(4);
    this.statusText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        align: "center",
        backgroundColor: hex(MIX.night),
        padding: { left: 6, right: 6, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setDepth(10);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.hintTimer?.remove(false);
      this.flashTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.layout();
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncHandoff();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.next();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("menu");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.startLevel(Math.max(1, Math.floor(index)));
    this.session.assisted = true;
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode || session.twoPlayer) {
      return {
        level: Math.max(1, session.levelIndex),
        disabled: true,
        hint: session.onlineMode
          ? "Level jumps are unavailable in online rooms."
          : "Level jumps are disabled in 2-player pass & play.",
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

  get twoPlayer(): boolean {
    return this.session.twoPlayer;
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get freePlayEnabled(): boolean {
    return this.session.cheats.freePlay;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.renderAll();
    this.updateHud();
  }

  toggleFreePlayCheat(): void {
    this.session.toggleFreePlay();
    this.renderAll();
    this.updateHud();
  }

  addWildCheat(): void {
    if (!this.session.addWild()) return;
    this.renderAll();
    this.updateHud();
  }

  burnCheat(): void {
    if (!this.session.burnThree()) return;
    this.renderAll();
    this.updateHud();
  }

  taxCheat(): void {
    if (!this.session.taxBots()) return;
    this.renderAll();
    this.updateHud();
  }

  winCheat(): void {
    if (!this.session.instantWin()) return;
    this.renderAll();
    this.updateHud();
  }

  showHint(): void {
    if (this.pickerIndex !== null) return;
    if (this.isFrozen()) return;
    const index = this.session.hintIndex();
    if (index === null) return;
    this.oneShotHint = index;
    this.selected = index;
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.renderHand();
    });
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen() ||
      this.session.handoffPending
    );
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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (this.isFrozen()) return;

    if (this.pickerIndex !== null) {
      if (event.code === "Escape") {
        event.preventDefault();
        this.pickerIndex = null;
        this.renderAll();
        return;
      }
      const map: Record<string, UnoColor> = {
        Digit1: "red",
        Digit2: "yellow",
        Digit3: "green",
        Digit4: "blue",
      };
      const color = map[event.code];
      if (color) {
        event.preventDefault();
        this.confirmColor(color);
      }
      // The picker owns the keyboard while it is open.
      return;
    }
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.cycleSelection(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.cycleSelection(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.playSelected();
      return;
    }
    if (event.code === "KeyD") {
      event.preventDefault();
      this.drawMove();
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

  /* ---------------------------------- input --------------------------------- */

  private pollPad(): void {
    if (this.isFrozen()) return;
    const seat = this.shell.getActiveSeat();
    const left = this.shell.consumePress(seat, "left");
    const up = this.shell.consumePress(seat, "up");
    const right = this.shell.consumePress(seat, "right");
    const down = this.shell.consumePress(seat, "down");
    const play = this.shell.consumePress(seat, "play");
    const draw = this.shell.consumePress(seat, "draw");
    const hint = this.shell.consumePress(seat, "hint");
    const mode = this.shell.consumePress(seat, "mode");
    // The wild picker is modal: pad presses are swallowed, never queued.
    if (this.pickerIndex !== null) return;
    if (left || up) this.cycleSelection(-1);
    if (right || down) this.cycleSelection(1);
    if (play) this.playSelected();
    if (draw) this.drawMove();
    if (hint) this.showHint();
    if (mode) this.openMenu();
  }

  private cycleSelection(delta: number): void {
    if (this.pickerIndex !== null) return;
    const count = this.session.hand.length;
    if (!count) return;
    this.selected = (this.selected + delta + count) % count;
    this.renderHand();
  }

  private playSelected(): void {
    if (this.pickerIndex !== null) return;
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    const hand = this.session.hand;
    if (!hand.length) return;
    const index = Math.max(0, Math.min(this.selected, hand.length - 1));
    const card = hand[index];
    if (!card) return;
    if (isWild(card)) {
      if (!this.session.cheats.freePlay && !canPlay(card, topCard(this.session.state), this.session.state.currentColor)) {
        this.flash("Doesn't match - play a glowing card or draw");
        return;
      }
      this.pickerIndex = index;
      this.renderAll();
      return;
    }
    this.doPlay(index);
  }

  private onCardTap(index: number): void {
    if (this.pickerIndex !== null) return;
    if (this.isFrozen() || !this.session.turnIsHuman) return;
    const card = this.session.hand[index];
    if (!card) return;
    this.selected = index;
    if (
      isWild(card) &&
      (this.session.cheats.freePlay || canPlay(card, topCard(this.session.state), this.session.state.currentColor))
    ) {
      this.pickerIndex = index;
      this.renderAll();
      return;
    }
    this.doPlay(index);
  }

  private doPlay(index: number): void {
    if (!this.session.playCard(index)) {
      this.flash("Doesn't match - play a glowing card or draw");
      return;
    }
    this.afterChange();
  }

  private drawMove(): void {
    if (this.pickerIndex !== null) return;
    if (this.isFrozen()) return;
    if (!this.session.turnIsHuman) {
      this.flash("Not your turn yet");
      return;
    }
    if (!this.session.drawCard()) return;
    this.afterChange();
  }

  private confirmColor(color: UnoColor): void {
    const index = this.pickerIndex;
    if (index === null) return;
    this.pickerIndex = null;
    if (!this.session.playCard(index, color)) {
      this.renderAll();
      return;
    }
    this.afterChange();
  }

  private afterChange(): void {
    this.pickerIndex = null;
    this.oneShotHint = null;
    this.renderAll();
    this.updateHud();
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.renderStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(1100, () => {
      this.flashTimer = null;
      this.flashMessage = "";
      this.renderStatus();
    });
  }

  /* ---------------------------------- bot ----------------------------------- */

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.needsAi) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.needsAi) return;
    this.aiTimer = this.time.delayedCall(
      AI_DELAY_MIN + Math.random() * (AI_DELAY_MAX - AI_DELAY_MIN),
      () => {
        this.aiTimer = null;
        if (this.isFrozen() || !this.session.needsAi) return;
        if (this.session.botStep()) {
          this.renderAll();
          this.updateHud();
        }
      },
    );
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.cancelResult();
  }

  /* ------------------------------ pass & play ------------------------------- */

  private handoffKey(): string {
    const sizes = this.session.state.players.map((player) => player.hand.length).join(",");
    return `${this.session.levelIndex}|${this.session.state.turn}|${this.session.handoffPending}|${sizes}`;
  }

  private syncHandoff(): void {
    if (!this.session.twoPlayer || !this.session.handoffPending) {
      this.lastHandoffKey = "";
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen()) return;
    const key = this.handoffKey();
    if (key === this.lastHandoffKey) return;
    this.lastHandoffKey = key;
    const seat = this.session.state.turn;
    this.shell.showPassDevice({
      nextPlayer: `Player ${seat + 1} - take the device`,
      message: "Keep your hand hidden. Tap Ready when it is your turn.",
      readyLabel: "I'm ready",
      onReady: () => {
        this.session.confirmHandoff();
        this.renderAll();
        this.updateHud();
      },
      // Cancelling would otherwise leave the round locked with the hand
      // hidden; reopen the shield on the next update instead.
      onCancel: () => {
        this.lastHandoffKey = "";
      },
    });
  }

  /* --------------------------------- layout --------------------------------- */

  private oppRows(): number {
    const count = Math.max(0, this.session.state.nPlayers - 1);
    if (!count) return 0;
    const gap = 6;
    const minW = 132;
    const columns = Math.max(1, Math.floor((this.scale.width - 20 + gap) / (minW + gap)));
    return Math.ceil(count / columns);
  }

  private handMetrics(): HandMetrics {
    const count = Math.max(1, this.session.hand.length);
    const width = this.scale.width;
    const margin = 10;
    const gap = 4;
    const available = Math.max(80, width - margin * 2);
    // 44px is the touch-target floor: an 8-card hand wraps to a second row
    // before it shrinks below it.
    const minW = 44;
    const maxW = 62;
    const maxPerRow = Math.max(1, Math.floor((available + gap) / (minW + gap)));
    const rows = Math.max(1, Math.ceil(count / maxPerRow));
    const perRow = Math.ceil(count / rows);
    const cardW = Math.max(minW, Math.min(maxW, Math.floor((available - gap * (perRow - 1)) / perRow)));
    const cardH = Math.floor(cardW * 1.45);
    return {
      cardW,
      cardH,
      perRow,
      rows,
      gap,
      totalHeight: rows * cardH + (rows - 1) * 6 + 8,
    };
  }

  private layout(): void {
    const width = this.scale.width;
    const metrics = this.handMetrics();
    this.handTop = this.scale.height - 10 - metrics.totalHeight;
    const rows = this.oppRows();
    const oppBottom = rows === 0 ? 8 : 8 + rows * 60;
    this.tableMidY = Math.max(oppBottom + 72, (oppBottom + this.handTop) / 2);

    // Chrome frame around a sunken felt well; the felt itself is a tile sprite.
    // The felt runs behind the hand so the cards sit on the table, not in space.
    const top = oppBottom + 2;
    const height = Math.max(40, this.scale.height - top - 8);
    const feltX = 12;
    const feltY = top + 4;
    const feltW = Math.max(8, width - 24);
    const feltH = Math.max(8, height - 8);
    this.felt?.setPosition(feltX, feltY).setSize(feltW, feltH);
    this.boardBg?.clear();
    if (this.boardBg) {
      hardShadow(this.boardBg, 8, top, width - 16, height, 2);
      // Outline-only bevels: the felt tile sprite shows through the middle.
      bevelRect(this.boardBg, 8, top, width - 16, height, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      bevelRect(this.boardBg, 10, top + 2, width - 20, height - 4, {
        raised: false,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      // Maroon table rail: the red surface identity as a discrete inset line.
      if (feltW > 20 && feltH > 20) {
        pixelRect(this.boardBg, feltX + 4, feltY + 4, feltW - 8, 2, VGA.maroon);
        pixelRect(this.boardBg, feltX + 4, feltY + feltH - 6, feltW - 8, 2, VGA.maroon);
        pixelRect(this.boardBg, feltX + 4, feltY + 4, 2, feltH - 8, VGA.maroon);
        pixelRect(this.boardBg, feltX + feltW - 6, feltY + 4, 2, feltH - 8, VGA.maroon);
      }
    }
    this.renderAll();
  }

  /* --------------------------------- render --------------------------------- */

  private renderAll(): void {
    if (!this.tableLayer) return;
    const handSize = this.session.hand.length;
    this.selected = Math.max(0, Math.min(this.selected, Math.max(0, handSize - 1)));
    if (this.pickerIndex !== null && !this.canPick(this.pickerIndex)) this.pickerIndex = null;
    this.renderOpponents();
    this.renderTable();
    this.renderPicker();
    this.renderHand();
    this.renderStatus();
  }

  private canPick(index: number): boolean {
    if (!this.session.turnIsHuman) return false;
    const card = this.session.hand[index];
    if (!card || !isWild(card)) return false;
    return (
      this.session.cheats.freePlay ||
      canPlay(card, topCard(this.session.state), this.session.state.currentColor)
    );
  }

  private renderOpponents(): void {
    const layer = this.oppLayer;
    if (!layer) return;
    layer.removeAll(true);
    const width = this.scale.width;
    const me = this.session.mySeat;
    const opponents: number[] = [];
    for (let step = 1; step < this.session.state.nPlayers; step += 1) {
      opponents.push((me + step) % this.session.state.nPlayers);
    }
    if (!opponents.length) return;

    const gap = 6;
    const minW = 132;
    const columns = Math.max(1, Math.floor((width - 20 + gap) / (minW + gap)));
    const panelH = 54;

    opponents.forEach((seat, position) => {
      const row = Math.floor(position / columns);
      const column = position % columns;
      const inRow = Math.min(columns, opponents.length - row * columns);
      // Cap the panel so the name and card count stay one glance apart on
      // wide screens, then centre the row like a seat rail.
      const panelW = Math.min(
        280,
        Math.floor((width - 20 - gap * (Math.max(1, inRow) - 1)) / Math.max(1, inRow)),
      );
      const rowW = inRow * panelW + (inRow - 1) * gap;
      const x = Math.round((width - rowW) / 2 + column * (panelW + gap));
      const y = 8 + row * (panelH + gap);
      const player = this.session.state.players[seat];
      const current = this.session.state.turn === seat && !this.session.over;
      const hand = player?.hand ?? [];

      // Mini window: chrome panel with a title strip and a card-back tray.
      const panel = this.add.graphics();
      hardShadow(panel, x, y, panelW, panelH, 2);
      bevelRect(panel, x, y, panelW, panelH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(panel, x + 3, y + 3, panelW - 6, 16, current ? VGA.navy : MIX.silverLight);
      pixelRect(panel, x + 3, y + 18, panelW - 6, 1, CHROME_DARK);
      wellRect(panel, x + panelW - 48, y + 4, 42, 14, PAPER, { thickness: 1 });
      // Turn marker: a stamped arrow, so the active seat is not colour alone.
      if (current) {
        fillPolygon(
          panel,
          [
            [x + 8, y + 7],
            [x + 8, y + 15],
            [x + 14, y + 11],
          ],
          HINT,
        );
      }
      layer.add(panel);

      layer.add(
        this.add
          .text(
            x + (current ? 18 : 8),
            y + 3,
            this.session.playerName(seat),
            pixelTextStyle(12, hex(current ? VGA.white : INK), { bold: true }),
          )
          .setOrigin(0, 0),
      );
      layer.add(
        this.add
          .text(
            x + panelW - 10,
            y + 4,
            hand.length === 1 ? "UNO" : String(hand.length),
            pixelTextStyle(12, hex(hand.length === 1 ? VGA.maroon : INK), { bold: true }),
          )
          .setOrigin(1, 0),
      );

      const reveal = this.session.cheats.reveal && !this.session.twoPlayer;
      const shown = Math.min(hand.length, Math.max(3, Math.floor((panelW - 30) / 11)));
      for (let cardIndex = 0; cardIndex < shown; cardIndex += 1) {
        const cardX = x + 8 + cardIndex * 11;
        const card = hand[cardIndex];
        if (reveal && card) this.drawCardFace(layer, cardX, y + 26, 10, 15, card, {});
        else this.drawCardBack(layer, cardX, y + 26, 10, 15);
      }
      if (hand.length > shown) {
        layer.add(
          this.add
            .text(x + 10 + shown * 11, y + 26, `+${hand.length - shown}`, pixelTextStyle(12, hex(CHROME_DARK)))
            .setOrigin(0, 0),
        );
      }
    });
  }

  private renderTable(): void {
    const layer = this.tableLayer;
    if (!layer) return;
    layer.removeAll(true);
    const width = this.scale.width;
    const midY = this.tableMidY;
    const cardW = Math.round(Math.min(64, Math.max(44, width * 0.16)));
    const cardH = Math.round(cardW * 1.45);
    const deckX = Math.round(width * 0.22);
    const discardX = Math.round(width * 0.62);
    const state = this.session.state;
    const top = topCard(state);

    // A stamped pop whenever the discard changes.
    const topKey = cardKey(top);
    if (topKey !== this.lastTopKey) {
      const first = this.lastTopKey === "";
      this.lastTopKey = topKey;
      if (!first && !prefersReducedMotion()) {
        this.discardPop = 1.4;
        this.tweens.add({
          targets: this,
          discardPop: 1,
          duration: 160,
          ease: (t: number) => Math.floor(t * 4) / 4,
          onUpdate: () => this.renderTable(),
        });
      }
    }

    const g = this.add.graphics();
    layer.add(g);

    /* Draw pile: a beveled stack of card backs, the top one is the hit target. */
    const deckLeft = deckX - Math.floor(cardW / 2);
    const deckTop = midY - Math.floor(cardH / 2);
    const deckEmpty = state.deck.length === 0;
    const stack = deckEmpty ? 0 : state.deck.length < 10 ? 1 : 2;
    for (let step = stack; step >= 1; step -= 1) {
      const sx = deckLeft - step * 3;
      const sy = deckTop - step * 3;
      pixelRect(g, sx + 2, sy + 2, cardW, cardH, INK);
      bevelRect(g, sx, sy, cardW, cardH, {
        fill: VGA.navy,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    if (deckEmpty) {
      // Exhausted pile: a sunken well. Still tappable, because drawing can
      // recycle the discard pile back into the deck.
      wellRect(g, deckLeft, deckTop, cardW, cardH, MIX.deepNavy, {
        thickness: 2,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
      });
      ditherFill(
        g,
        deckLeft + 2,
        deckTop + 2,
        cardW - 4,
        cardH - 4,
        MIX.deepNavy,
        VGA.navy,
        DITHER.check25,
        2,
      );
      layer.add(
        this.add
          .text(
            deckX,
            deckTop + Math.floor(cardH / 2) - 6,
            "EMPTY",
            pixelTextStyle(12, hex(MIX.silverLight), { bold: true }),
          )
          .setOrigin(0.5, 0),
      );
    } else {
      this.drawCardBack(layer, deckLeft, deckTop, cardW, cardH);
    }

    const noMove =
      this.session.turnIsHuman && this.session.legalIndexes().length === 0 && !this.session.over;
    if (noMove) this.drawBracket(g, deckLeft - 8, deckTop - 8, cardW + 8, cardH + 8, HINT);

    wellRect(g, deckX - 40, deckTop + cardH + 6, 80, 18, PAPER);
    layer.add(
      this.add
        .text(
          deckX,
          deckTop + cardH + 8,
          // The label names the available action on your turn.
          `${this.session.turnIsHuman ? "DRAW" : "DECK"} ${state.deck.length}`,
          pixelTextStyle(12, hex(INK), { bold: true }),
        )
        .setOrigin(0.5, 0),
    );

    const deckZone = this.add
      .zone(deckLeft, deckTop, cardW, cardH)
      .setOrigin(0)
      .setInteractive({ useHandCursor: this.session.turnIsHuman });
    deckZone.on("pointerdown", () => this.drawMove());
    layer.add(deckZone);

    /* Direction wheel: two chunky arrows chasing each other. */
    const dirX = Math.round(width * 0.42);
    const dirG = this.add.graphics();
    this.drawDirection(dirG, dirX, midY - 8, state.dir);
    layer.add(dirG);
    layer.add(
      this.add
        .text(
          dirX,
          midY + 30,
          state.dir === 1 ? "CLOCKWISE" : "REVERSED",
          pixelTextStyle(12, hex(PAPER), { bold: true }),
        )
        .setOrigin(0.5, 0),
    );

    /* Discard pile: two silhouettes under the stamped top card. */
    const discardLeft = discardX - Math.floor(cardW / 2);
    const discardTop = midY - Math.floor(cardH / 2);
    pixelRect(g, discardLeft + 6, discardTop + 6, cardW, cardH, INK);
    pixelRect(g, discardLeft + 3, discardTop + 3, cardW, cardH, MIX.inkMuted);
    const grow = Math.max(0, Math.round((this.discardPop - 1) * 12));
    this.drawCardFace(
      layer,
      discardLeft - Math.floor(grow / 2),
      discardTop - Math.floor(grow / 2),
      cardW + grow,
      cardH + grow,
      top,
      {},
    );

    const chipY = discardTop + cardH + 9;
    const chip = FACE[state.currentColor];
    bevelRect(g, discardX - 30, chipY, 14, 14, {
      fill: chip.face,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    // Active colour: swatch + initial + name, never the swatch alone.
    layer.add(
      this.add
        .text(
          discardX - 23,
          chipY + 1,
          state.currentColor.charAt(0).toUpperCase(),
          pixelTextStyle(12, hex(colorInk(state.currentColor)), { bold: true }),
        )
        .setOrigin(0.5, 0),
    );
    layer.add(
      this.add
        .text(
          discardX - 12,
          chipY + 1,
          cap(state.currentColor).toUpperCase(),
          pixelTextStyle(12, hex(PAPER), { bold: true }),
        )
        .setOrigin(0, 0),
    );

    this.renderRoundStamp(layer, width, midY, cardH);
  }

  /** Stamped winner plate after the round ends, before the result dialog. */
  private renderRoundStamp(
    layer: Phaser.GameObjects.Container,
    width: number,
    midY: number,
    cardH: number,
  ): void {
    const state = this.session.state;
    if (state.phase !== "over") return;
    const winner = state.winner;
    const label =
      winner === null
        ? "ROUND OVER"
        : winner === this.session.mySeat
          ? "YOU WIN"
          : `${this.session.playerName(winner).toUpperCase()} WINS`;
    const plateW = Math.min(width - 32, Math.max(132, label.length * 10 + 28));
    const plateH = 28;
    const x = Math.round((width - plateW) / 2);
    const y = Math.round(
      Math.max(8, Math.min(this.handTop - plateH - 20, midY + cardH / 2 + 30)),
    );
    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, x, y, plateW, plateH, 2);
    bevelRect(g, x, y, plateW, plateH, {
      fill: VGA.maroon,
      light: VGA.red,
      dark: MIX.deepMaroon,
      thickness: 2,
    });
    layer.add(
      this.add
        .text(
          x + plateW / 2,
          y + plateH / 2,
          label,
          pixelTextStyle(16, hex(VGA.white), { bold: true }),
        )
        .setOrigin(0.5),
    );
  }

  private renderHand(): void {
    const layer = this.handLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.session.handoffPending) return;
    const hand = this.session.hand;
    if (!hand.length) return;
    const metrics = this.handMetrics();
    const width = this.scale.width;
    const legal = new Set(this.session.legalIndexes());
    const hint = this.oneShotHint;

    hand.forEach((card, index) => {
      const row = Math.floor(index / metrics.perRow);
      const inRow = Math.min(metrics.perRow, hand.length - row * metrics.perRow);
      const rowWidth = inRow * metrics.cardW + (inRow - 1) * metrics.gap;
      const x = Math.round(
        (width - rowWidth) / 2 + (index % metrics.perRow) * (metrics.cardW + metrics.gap),
      );
      const y = Math.round(this.handTop + row * (metrics.cardH + 6));
      const playable = this.session.turnIsHuman && legal.has(index);
      const selected = index === this.selected && this.session.turnIsHuman;
      const hinted = hint === index;
      const offset = selected ? 6 : 0;
      this.drawCardFace(layer, x, y - offset, metrics.cardW, metrics.cardH, card, {
        dim: this.session.turnIsHuman && !playable,
        edge: hinted ? HINT_EDGE : selected ? SELECTED : undefined,
        edgeWidth: hinted || selected ? 3 : 0,
        bracket: playable && !hinted && !selected ? ACTION : undefined,
      });
      if (hinted) {
        layer.add(
          this.add
            .text(x + metrics.cardW - 2, y - offset - 16, "HINT", {
              ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
              backgroundColor: hex(MIX.brown),
              padding: { left: 3, right: 3, top: 1, bottom: 1 },
            })
            .setOrigin(1, 0),
        );
      }
      const zone = this.add
        .zone(x, y - offset, metrics.cardW, metrics.cardH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: playable });
      zone.on("pointerdown", () => this.onCardTap(index));
      layer.add(zone);
    });
  }

  private renderPicker(): void {
    const layer = this.pickerLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.pickerIndex === null) return;
    const width = this.scale.width;
    const panelW = Math.min(330, width - 24);
    const panelH = 104;
    const x = Math.floor((width - panelW) / 2);
    const y = Math.round(
      Phaser.Math.Clamp(this.tableMidY - panelH / 2, 8, Math.max(8, this.handTop - panelH - 8)),
    );

    // Tap anywhere outside the wells to cancel: a full-screen target instead
    // of a tiny text button.
    const backdrop = this.add.zone(0, 0, width, this.scale.height).setOrigin(0).setInteractive();
    backdrop.on("pointerdown", () => {
      this.pickerIndex = null;
      this.renderAll();
    });
    layer.add(backdrop);

    const g = this.add.graphics();
    hardShadow(g, x, y, panelW, panelH, 2);
    bevelRect(g, x, y, panelW, panelH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, panelW - 4, 22, VGA.navy);
    pixelRect(g, x + 2, y + 24, panelW - 4, 1, MIX.deepNavy);
    layer.add(g);

    layer.add(
      this.add
        .text(x + 8, y + 5, "WILD! PICK A COLOR", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0, 0),
    );
    layer.add(
      this.add
        .text(x + panelW - 8, y + 5, "ESC", pixelTextStyle(12, hex(ON_DARK)))
        .setOrigin(1, 0),
    );

    const gap = 6;
    const buttonW = Math.floor((panelW - 24 - gap * 3) / 4);
    COLORS.forEach((color, index) => {
      const bx = x + 12 + index * (buttonW + gap);
      const by = y + 32;
      const face = FACE[color];
      wellRect(g, bx, by, buttonW, 44, face.face);
      ditherFill(g, bx + 2, by + 32, buttonW - 4, 10, face.face, face.deep, DITHER.check25, 2);
      layer.add(
        this.add
          .text(
            bx + Math.floor(buttonW / 2),
            by + 14,
            `${index + 1} ${cap(color).toUpperCase()}`,
            pixelTextStyle(12, hex(colorInk(color)), { bold: true }),
          )
          .setOrigin(0.5, 0),
      );
      const zone = this.add
        .zone(bx, by, buttonW, 44)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.confirmColor(color));
      layer.add(zone);
    });
    layer.add(
      this.add
        .text(x + 12, y + 84, "1-4 pick - tap outside cancels", pixelTextStyle(12, hex(CHROME_DARK)))
        .setOrigin(0, 0),
    );
  }

  private renderStatus(): void {
    const text = this.statusText;
    if (!text) return;
    const message =
      this.flashMessage ||
      this.session.state.lastAction ||
      (this.session.turnIsHuman ? "Your turn - tap a card or the deck" : "");
    text.setPosition(Math.floor(this.scale.width / 2), this.handTop - 16);
    text.setWordWrapWidth(Math.max(120, this.scale.width - 36));
    text.setText(message);
    text.setColor(hex(this.flashMessage ? VGA.yellow : PAPER));
  }

  /* --------------------------------- card art -------------------------------- */

  private drawCardFace(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    card: UnoCard,
    style: CardStyle,
  ): void {
    const dim = style.dim === true;
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.max(8, Math.round(width));
    const h = Math.max(8, Math.round(height));
    const face = FACE[card.color];
    const g = this.add.graphics();

    if (w >= 20) {
      g.fillStyle(INK, 1);
      g.fillRect(px + 3, py + 3, w, h);
    }

    // Black frame with a 2px colored face.
    g.fillStyle(INK, 1);
    g.fillRect(px, py, w, h);
    g.fillStyle(face.face, 1);
    g.fillRect(px + 2, py + 2, w - 4, h - 4);

    // Stepped shade along the bottom edge instead of a gradient.
    if (h >= 36) {
      ditherFill(g, px + 2, py + h - 10, w - 4, 6, face.face, face.deep, DITHER.check25, 2);
      g.fillStyle(face.deep, 1);
      g.fillRect(px + 2, py + h - 4, w - 4, 2);
    }

    // Wild cards carry the four colors as a band across the top.
    if (card.color === "wild" && w >= 16) {
      const bandH = Math.max(3, Math.floor(h * 0.06));
      const bandW = Math.floor((w - 4) / 4);
      WILD_BANDS.forEach((band, index) => {
        g.fillStyle(band, 1);
        g.fillRect(px + 2 + index * bandW, py + 2, index === 3 ? w - 4 - bandW * 3 : bandW, bandH);
      });
    }

    // Face oval.
    const cx = px + Math.floor(w / 2);
    const cy = py + Math.floor(h / 2);
    if (w >= 16) {
      const rx = Math.max(3, Math.floor(w * 0.36));
      const ry = Math.max(4, Math.floor(h * 0.29));
      pixelEllipse(g, cx, cy, rx, ry, PAPER);
      pixelEllipseOutline(g, cx, cy, rx, ry, face.deep, 1);
      if (w >= 18 && (card.kind === "skip" || card.kind === "rev")) {
        this.drawCardSymbol(
          g,
          card,
          cx,
          cy,
          Math.max(8, Math.min(rx * 2 - 6, ry * 2 - 6)),
          face.ink,
        );
      }
    }

    // Unplayable: keep the hue, shade it with a discrete checker instead of
    // lowering opacity (No-Tint Rule).
    if (dim) ditherOverlay(g, px + 2, py + 2, w - 4, h - 4, MIX.deepGray, DITHER.check50, 2);

    // Playable marker: corner brackets in the cartridge accent.
    if (style.bracket !== undefined) {
      this.drawBracket(g, px - 3, py - 3, w + 6, h + 6, style.bracket);
    }

    // Selection / hint frame.
    if (style.edge !== undefined) {
      const t = Math.max(1, Math.round(style.edgeWidth ?? 2));
      const ox = px - t - 1;
      const oy = py - t - 1;
      const ow = w + (t + 1) * 2;
      const oh = h + (t + 1) * 2;
      g.fillStyle(style.edge, 1);
      g.fillRect(ox, oy, ow, t);
      g.fillRect(ox, oy + oh - t, ow, t);
      g.fillRect(ox, oy, t, oh);
      g.fillRect(ox + ow - t, oy, t, oh);
    }
    layer.add(g);

    // Big VT323 rank for numbers and wilds; skip/reverse use stamped symbols.
    if (w >= 18 && card.kind !== "skip" && card.kind !== "rev") {
      layer.add(
        this.add
          .text(
            cx,
            cy,
            cardGlyph(card),
            pixelTextStyle(textStep(Math.round(h * 0.38)), hex(face.ink), {
              family: "display",
              bold: true,
            }),
          )
          .setOrigin(0.5),
      );
    }

    // Corner pips once the card has room for readable text: a colour initial
    // plus the rank/symbol keeps the face readable without colour vision.
    if (w >= 44) {
      const onFace = card.color === "wild" ? PAPER : colorInk(card.color);
      const glyph = pipLabel(card);
      const band = card.color === "wild" ? Math.max(3, Math.floor(h * 0.06)) : 0;
      layer.add(
        this.add
          .text(px + 4, py + 3 + band, glyph, pixelTextStyle(12, hex(onFace), { bold: true }))
          .setOrigin(0, 0),
      );
      layer.add(
        this.add
          .text(px + w - 4, py + h - 3, glyph, pixelTextStyle(12, hex(onFace), { bold: true }))
          .setOrigin(1, 1),
      );
    }
  }

  private drawCardBack(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.max(6, Math.round(width));
    const h = Math.max(8, Math.round(height));
    const g = this.add.graphics();
    if (w >= 20) {
      g.fillStyle(INK, 1);
      g.fillRect(px + 2, py + 2, w, h);
    }
    g.fillStyle(INK, 1);
    g.fillRect(px, py, w, h);
    g.fillStyle(VGA.navy, 1);
    g.fillRect(px + 1, py + 1, w - 2, h - 2);
    if (w >= 12) {
      ditherFill(g, px + 2, py + 2, w - 4, h - 4, VGA.navy, MIX.deepNavy, DITHER.check50, 2);
      g.fillStyle(PAPER, 1);
      g.fillRect(px + 2, py + 2, w - 4, 1);
      g.fillRect(px + 2, py + 2, 1, h - 4);
    }
    const cx = px + Math.floor(w / 2);
    const cy = py + Math.floor(h / 2);
    const rx = Math.max(2, Math.floor(w * 0.28));
    const ry = Math.max(2, Math.floor(h * 0.2));
    pixelEllipse(g, cx, cy, rx, ry, VGA.maroon);
    pixelEllipseOutline(g, cx, cy, rx, ry, MIX.deepMaroon, 1);
    layer.add(g);

    if (w >= 26) {
      layer.add(
        this.add
          .text(
            cx,
            cy,
            "UNO",
            pixelTextStyle(textStep(Math.round(w * 0.26)), hex(VGA.yellow), {
              family: "display",
              bold: true,
            }),
          )
          .setOrigin(0.5),
      );
    }
  }

  /** Skip and reverse marks, stamped as square pixels inside the face oval. */
  private drawCardSymbol(
    g: Phaser.GameObjects.Graphics,
    card: UnoCard,
    cx: number,
    cy: number,
    size: number,
    ink: number,
  ): void {
    if (card.kind === "skip") {
      const radius = Math.max(4, Math.floor(size * 0.42));
      pixelEllipseOutline(g, cx, cy, radius, radius, ink, 2);
      pixelLine(g, cx - radius, cy + radius, cx + radius, cy - radius, ink, 2);
      return;
    }
    // Reverse: two arrows pointing opposite ways.
    const len = Math.max(6, Math.floor(size / 2) - 2);
    const t = 2;
    pixelRect(g, cx - len, cy - 5, len, t, ink);
    fillPolygon(g, [[cx + len, cy - 9], [cx + len + 7, cy - 4], [cx + len, cy + 1]], ink);
    pixelRect(g, cx, cy + 4, len, t, ink);
    fillPolygon(g, [[cx - 1, cy], [cx - 8, cy + 5], [cx - 1, cy + 10]], ink);
  }

  /** Four L-shaped corner ticks; the pixel-kit stand-in for a glow. */
  private drawBracket(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const len = Math.max(6, Math.floor(Math.min(w, h) * 0.2));
    const t = 2;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + w - len, y, len, t, color);
    pixelRect(g, x + w - t, y, t, len, color);
    pixelRect(g, x, y + h - t, len, t, color);
    pixelRect(g, x, y + h - len, t, len, color);
    pixelRect(g, x + w - len, y + h - t, len, t, color);
    pixelRect(g, x + w - t, y + h - len, t, len, color);
  }

  /** Two chasing arrows: clockwise reads right-then-left, reversed flips it. */
  private drawDirection(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    dir: 1 | -1,
  ): void {
    const len = 30;
    const t = 4;
    const left = cx - Math.floor(len / 2);
    const color = HINT;

    pixelRect(g, left, cy - 8, len, t, color);
    const topTip = dir > 0 ? left + len : left;
    fillPolygon(
      g,
      dir > 0
        ? [[topTip, cy - 14], [topTip + 12, cy - 6], [topTip, cy + 2]]
        : [[topTip, cy - 14], [topTip - 12, cy - 6], [topTip, cy + 2]],
      color,
    );

    pixelRect(g, left, cy + 10, len, t, color);
    const bottomTip = dir > 0 ? left : left + len;
    fillPolygon(
      g,
      dir > 0
        ? [[bottomTip, cy + 4], [bottomTip - 12, cy + 12], [bottomTip, cy + 20]]
        : [[bottomTip, cy + 4], [bottomTip + 12, cy + 12], [bottomTip, cy + 20]],
      color,
    );
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private statusLine(): string {
    const state = this.session.state;
    if (state.phase === "over") {
      const winner = state.winner;
      if (winner === null) return "Round over";
      if (winner === this.session.mySeat) return "You win!";
      return `${this.session.playerName(winner)} wins`;
    }
    if (this.session.handoffPending) return "Pass device";
    if (this.session.turnIsHuman) {
      return this.session.legalIndexes().length ? "Your turn" : "No match - draw";
    }
    return `${this.session.playerName(state.turn)} is thinking...`;
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("status", this.statusLine());
    this.shell.setChip("skill", this.session.skillLabel);
    this.shell.setChip("hand", String(this.session.hand.length));
    this.shell.setChip("deck", String(this.session.state.deck.length));
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setActiveSeat(this.session.mySeat as 0 | 1 | 2 | 3);
  }

  /* --------------------------------- result ---------------------------------- */

  private handleRoundEnd(result: UnoResult): void {
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: UnoResult): void {
    if (result.online) {
      const title = result.win ? "You win!" : `${result.winnerName ?? "Player"} wins`;
      const parts = [`Room ${this.session.online?.code ?? ""}.`];
      if (result.reason === "stalemate") parts.push("The piles ran dry - fewest cards took the round.");
      else if (result.win) parts.push("You shed every card first.");
      else parts.push(`${result.winnerName ?? "They"} shed every card first.`);
      this.shell.showDialog("result", {
        title,
        body: parts.join(" "),
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = result.win
      ? result.twoPlayer
        ? `${result.winnerName ?? "Player"} wins!`
        : "You win!"
      : `${result.winnerName ?? "Bot"} wins`;

    const parts: string[] = [];
    const tag = result.endless ? `Endless ${result.level}` : `Level ${result.level}/100`;
    parts.push(`${tag} \u00b7 ${result.name}.`);
    if (result.reason === "stalemate") parts.push("The piles ran dry - fewest cards took the round.");
    else if (result.reason === "cheat") parts.push("Instant-win cheat was used.");
    else if (result.win) parts.push("You shed every card first.");
    else {
      const cards = this.session.state.players[this.session.mySeat]?.hand.length ?? 0;
      parts.push(`They shed every card first. You still hold ${cards} card${cards === 1 ? "" : "s"}.`);
    }
    if (result.clearedCampaign) parts.push("Campaign 100 levels cleared! Endless 101+ is now open.");
    if (result.best) parts.push("New best level!");
    else if (result.campaign) parts.push(`Best level ${this.session.bestLabel}.`);
    if (result.cheated) parts.push("Cheats were used - best level not recorded.");

    const actions: DialogAction[] = [];
    if (result.campaign) {
      if (result.win) {
        actions.push({
          label: result.clearedCampaign ? "Start Endless 101" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry same deal", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Replay level", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Rematch", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }

  /* ---------------------------------- menu ----------------------------------- */

  private menuButton(label: string, onClick: () => void): HTMLElement {
    return h(
      "button",
      {
        class: "shell-button",
        type: "button",
        onclick: () => {
          this.shell.hideDialog("menu");
          onClick();
        },
      },
      label,
    );
  }

  private openMenu(): void {
    if (this.isFrozen()) return;
    const session = this.session;
    if (session.onlineMode) {
      this.shell.showDialog("menu", {
        title: "Online room",
        body: h("p", {
          text: `Room ${session.online?.code ?? ""}. ${
            session.over ? "Round selesai." : "Mode online aktif - menu campaign dinonaktifkan."
          }`,
        }),
        actions: session.over
          ? [{ label: "Rematch", variant: "primary", onClick: () => session.restart() }]
          : [{ label: "Close" }],
      });
      return;
    }
    const body = h(
      "div",
      { class: "shell-cheats" },
      this.menuButton(`Campaign - Level ${session.unlocked}`, () => {
        if (session.twoPlayer) session.setTwoPlayer(false);
        session.startLevel(session.unlocked);
        this.afterMenu();
      }),
      this.menuButton(`2 players (pass & play): ${session.twoPlayer ? "ON" : "OFF"}`, () => {
        session.setTwoPlayer(!session.twoPlayer);
        this.afterMenu();
        this.openMenu();
      }),
    );
    this.shell.showDialog("menu", { title: "Game mode", body, actions: [{ label: "Close" }] });
  }

  private afterMenu(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.lastHandoffKey = "";
    this.resetView();
  }

  private resetView(): void {
    this.selected = 0;
    this.pickerIndex = null;
    this.oneShotHint = null;
    this.flashMessage = "";
    this.discardPop = 1;
    this.lastTopKey = "";
    this.renderAll();
    this.updateHud();
  }
}
