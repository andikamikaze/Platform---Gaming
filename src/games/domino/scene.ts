/*
 * Phaser view for Domino. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the table and turns pointer,
 * keyboard and touch-pad input into moves.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * chain window around a green felt well, beveled ivory tiles with pixel pips,
 * a silver hand rack and sunken score cells. Game rules stay in the session.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  type DominoMove,
  type DominoTile,
  type Side,
  TARGET,
  otherSeat,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DominoSession, MODE_NAMES, type DominoResult } from "./session";

/* Domino has no cartridge entry yet: the fallback set supplies the accents. */
const C = cartridge("domino");

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const NAVY = VGA.navy;
const DEEP_NAVY = MIX.deepNavy;
const ACCENT = C.accent;
const REWARD = C.reward;
const DANGER = C.danger;
const HINT = VGA.lime;
const SELECTED = VGA.yellow;
/* OS tooltip cream reads as old ivory at tile size. */
const IVORY = 0xffffe1;
const IVORY_SHADE = MIX.silverLight;

const TILE_W = 52;
const TILE_H = 34;
const TILE_VERT_W = 34;
const TILE_VERT_H = 52;
const MINI_W = 28;
const MINI_H = 14;
const CHAIN_GAP = 3;
const END_RADIUS = 20;
const END_LEFT_X = END_RADIUS + 12;
const CHAIN_VIEW_LEFT = END_RADIUS * 2 + 32;

const AI_DELAY_MIN = 650;
const AI_DELAY_MAX = 1200;
const RESULT_DELAY = 700;
const HINT_MS = 2400;

type Pip = readonly [number, number];

/** Normalised pip positions inside one half of a tile. */
const PIPS: Readonly<Record<number, readonly Pip[]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.28, 0.28],
    [0.72, 0.72],
  ],
  3: [
    [0.28, 0.28],
    [0.5, 0.5],
    [0.72, 0.72],
  ],
  4: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  5: [
    [0.28, 0.28],
    [0.72, 0.28],
    [0.5, 0.5],
    [0.28, 0.72],
    [0.72, 0.72],
  ],
  6: [
    [0.28, 0.22],
    [0.72, 0.22],
    [0.28, 0.5],
    [0.72, 0.5],
    [0.28, 0.78],
    [0.72, 0.78],
  ],
};

/* Small domino mark stamped on tile backs and the opponent plaque. */
const DOMINO_MARK = [
  ".####.",
  ".#..#.",
  ".#.#.#.",
  ".####.",
  ".#.#.#.",
  ".#..#.",
  ".####.",
] as const;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface TileStyle {
  width?: number;
  height?: number;
  vertical?: boolean;
  dim?: boolean;
  selected?: boolean;
  hint?: boolean;
}

export interface DominoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface ChainDrag {
  startX: number;
  startPan: number;
}

export class DominoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: DominoSceneHooks;
  readonly session: DominoSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private felt: Phaser.GameObjects.TileSprite | null = null;
  private oppLayer: Phaser.GameObjects.Container | null = null;
  private chainLayer: Phaser.GameObjects.Container | null = null;
  private handLayer: Phaser.GameObjects.Container | null = null;
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private statusG: Phaser.GameObjects.Graphics | null = null;
  private oppLabel: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private stateTag: Phaser.GameObjects.Text | null = null;
  private scoreCells: Phaser.GameObjects.Text[] = [];
  private chainZone: Phaser.GameObjects.Zone | null = null;

  private selected: number | null = null;
  private oneShotHint: DominoMove | null = null;
  private chainPan = 0;
  private chainDrag: ChainDrag | null = null;
  private chainOverflow = false;
  private chainPop = 1;
  private flashMessage = "";

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private flashTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: DominoResult | null = null;
  private lastHandoffKey = "";

  constructor(shell: GameShell, hooks: DominoSceneHooks) {
    super("domino");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DominoSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        2,
        2,
        patternTexture(this, "domino-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0)
      .setDepth(-3);
    this.felt = this.add
      .tileSprite(0, 0, 2, 2, patternTexture(this, "domino-felt", FELT, FELT_DEEP, DITHER.check25, 2))
      .setOrigin(0)
      .setDepth(1);
    this.boardBg = this.add.graphics().setDepth(0);
    this.oppLayer = this.add.container(0, 0).setDepth(2);
    this.chainLayer = this.add.container(0, 0).setDepth(3);
    this.handLayer = this.add.container(0, 0).setDepth(4);
    this.statusG = this.add.graphics().setDepth(9);
    this.oppLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(10);
    this.scoreCells = [0, 1, 2].map(() =>
      this.add
        .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
        .setOrigin(0.5)
        .setDepth(10),
    );
    this.stateTag = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(CHROME_LIGHT), { bold: true }),
        backgroundColor: hex(NAVY),
        padding: { left: 4, right: 4, top: 1, bottom: 1 },
      })
      .setOrigin(1, 0.5)
      .setDepth(10);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0.5)
      .setDepth(10);
    this.chainZone = this.add.zone(0, 0, 10, 10).setOrigin(0).setInteractive();
    this.chainZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      this.chainDrag = { startX: pointer.x, startPan: this.chainPan };
    });

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.hintTimer?.remove(false);
      this.flashTimer?.remove(false);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.off("wheel", this.onWheel, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.layout();
    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncHandoff();
    this.syncOnline();
  }

  private syncOnline(): void {
    const state = this.session.state;
    const key = this.session.onlineMode
      ? `${state.round}|${state.turn}|${state.chain.length}|${state.hands[0].length}|${state.hands[1].length}|${this.session.hand.length}`
      : "";
    if (key === "" || key === this.onlineKey) return;
    this.onlineKey = key;
    this.renderAll();
    this.updateHud();
  }

  private onlineKey = "";

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.restart();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.newGame();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.next();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary campaign level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.cheatJump(index);
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /* ------------------------------ cheat bridge ------------------------------ */

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get canUndo(): boolean {
    return this.session.canUndo;
  }

  get canSkipBot(): boolean {
    return !this.session.twoPlayer && !this.session.over && this.session.state.turn === 1;
  }

  get canAddPoints(): boolean {
    return !this.session.twoPlayer && !this.session.over && this.session.state.mode === "fives";
  }

  get canWinRound(): boolean {
    return !this.session.twoPlayer && !this.session.over;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.renderAll();
  }

  togglePeekCheat(): void {
    this.session.togglePeek();
    this.renderAll();
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.renderHand();
  }

  undoCheat(): void {
    this.cancelResult();
    this.pendingResult = null;
    this.shell.hideDialog("result");
    if (!this.session.undo()) return;
    this.cancelAi();
    this.selected = null;
    this.oneShotHint = null;
    this.renderAll();
    this.updateHud();
  }

  skipBotCheat(): void {
    if (!this.session.skipBot()) return;
    this.cancelAi();
    this.renderAll();
    this.updateHud();
  }

  addPointsCheat(): void {
    if (!this.session.addPoints()) return;
    this.renderAll();
    this.updateHud();
  }

  winRoundCheat(): void {
    if (!this.session.winRound()) return;
    this.renderAll();
    this.updateHud();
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
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("wheel", this.onWheel, this);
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
    if (event.code === "KeyM") {
      event.preventDefault();
      this.openMenu();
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
    if (event.code === "KeyL") {
      this.chooseSide("L");
      return;
    }
    if (event.code === "KeyE") {
      this.chooseSide("R");
      return;
    }
    if (event.code === "KeyD") {
      this.drawMove();
      return;
    }
    if (event.code === "KeyK") {
      this.passMove();
      return;
    }
    if (event.code === "KeyU") {
      this.undoCheat();
      return;
    }
    if (event.code === "Escape") {
      this.selected = null;
      this.renderAll();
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

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.chainDrag) return;
    this.chainPan = this.chainDrag.startPan + (pointer.x - this.chainDrag.startX);
    this.renderChain();
  }

  private onPointerUp(): void {
    this.chainDrag = null;
  }

  private onWheel(
    _pointer: Phaser.Input.Pointer,
    _over: unknown,
    _dx: number,
    dy: number,
  ): void {
    if (!this.chainOverflow) return;
    this.chainPan -= dy;
    this.renderChain();
  }

  private pollPad(): void {
    if (this.isFrozen()) return;
    const seat = this.shell.getActiveSeat();
    if (this.shell.consumePress(seat, "left")) this.cycleSelection(-1);
    if (this.shell.consumePress(seat, "right")) this.cycleSelection(1);
    if (this.shell.consumePress(seat, "play")) this.playSelected();
    if (this.shell.consumePress(seat, "draw")) this.drawMove();
    if (this.shell.consumePress(seat, "pass")) this.passMove();
    if (this.shell.consumePress(seat, "hint")) this.showHint();
    if (this.shell.consumePress(seat, "mode")) this.openMenu();
  }

  private cycleSelection(delta: number): void {
    const indexes = this.session.legalTileIndexes();
    if (!indexes.length) return;
    const position = this.selected === null ? -1 : indexes.indexOf(this.selected);
    const next =
      position < 0
        ? indexes[delta > 0 ? 0 : indexes.length - 1]
        : indexes[(position + delta + indexes.length) % indexes.length];
    this.selected = next ?? null;
    this.renderAll();
  }

  private playSelected(): void {
    if (!this.session.turnIsHuman) return;
    const indexes = this.session.legalTileIndexes();
    if (!indexes.length) return;
    if (this.selected === null || !indexes.includes(this.selected)) {
      this.selected = indexes[0] ?? null;
    }
    if (this.selected === null) return;
    const sides = this.session.legalSides(this.selected);
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd) {
      this.renderAll();
      return;
    }
    const side = sides.includes("R") ? "R" : sides[0];
    if (side) this.doPlay(this.selected, side);
  }

  private chooseSide(side: Side): void {
    if (this.selected === null || !this.session.turnIsHuman) return;
    const sides = this.session.legalSides(this.selected);
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd && sides.includes(side)) {
      this.doPlay(this.selected, side);
    }
  }

  private onTileTap(tileIdx: number): void {
    if (!this.session.turnIsHuman) return;
    const sides = this.session.legalSides(tileIdx);
    if (!sides.length) {
      this.flash("No match");
      return;
    }
    if (sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd) {
      this.selected = this.selected === tileIdx ? null : tileIdx;
      this.renderAll();
      return;
    }
    const side = sides.includes("R") ? "R" : sides[0];
    if (side) this.doPlay(tileIdx, side);
  }

  private doPlay(tileIdx: number, side: Side): void {
    if (!this.session.playTile(tileIdx, side)) return;
    this.selected = null;
    this.oneShotHint = null;
    this.afterChange();
  }

  private drawMove(): void {
    if (!this.session.drawTile()) return;
    this.selected = null;
    this.afterChange();
  }

  private passMove(): void {
    if (!this.session.passMove()) return;
    this.selected = null;
    this.afterChange();
  }

  private afterChange(): void {
    if (this.session.state.last?.kind === "play") this.popChain();
    this.renderAll();
    this.updateHud();
  }

  /** Stepped pop on the newest chain tile, never a smooth curve. */
  private popChain(): void {
    this.chainPop = 1.3;
    this.tweens.killTweensOf(this);
    this.tweens.add({
      targets: this,
      chainPop: 1,
      duration: 180,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.renderChain(),
      onComplete: () => {
        this.chainPop = 1;
        this.renderChain();
      },
    });
  }

  private flash(message: string): void {
    this.flashMessage = message;
    this.renderStatus();
    this.flashTimer?.remove(false);
    this.flashTimer = this.time.delayedCall(900, () => {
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
        if (this.session.botStep()) this.afterChange();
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
    return `${this.session.levelIndex}|${this.session.state.round}|${this.session.state.turn}|${this.session.handoffPending}`;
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
    });
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width } = this.scale;
    this.desktop?.setSize(width, this.scale.height);

    const chainTop = this.chainTop;
    const chainBottom = this.chainBottom;
    const frameX = 6;
    const frameY = chainTop - 4;
    const frameW = width - 12;
    const frameH = chainBottom - chainTop + 8;
    this.felt
      ?.setPosition(frameX + 4, frameY + 4)
      .setSize(Math.max(8, frameW - 8), Math.max(8, frameH - 8));

    const g = this.boardBg;
    if (g) {
      g.clear();

      // Silver chain window with a black sunken well; felt fills the well.
      hardShadow(g, frameX, frameY, frameW, frameH, 3);
      bevelRect(g, frameX, frameY, frameW, frameH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(g, frameX + 2, frameY + 2, frameW - 4, frameH - 4, INK, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });

      // Top strip: opponent plaque on the left, three sunken score cells right.
      const compact = width < 480;
      const cellW = compact ? 56 : 72;
      const cellH = 22;
      const gap = 4;
      const total = cellW * 3 + gap * 2;
      const startX = width - 10 - total;
      const top = 7;
      for (let i = 0; i < 3; i += 1) {
        wellRect(g, startX + i * (cellW + gap), top, cellW, cellH, PAPER, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
      const plaqueW = Math.max(88, startX - 20);
      bevelRect(g, 10, top, plaqueW, cellH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      stampSprite(g, DOMINO_MARK, { "#": INK }, 22, top + 11, 1);

      this.oppLabel?.setPosition(32, top + Math.floor(cellH / 2));
      this.scoreCells.forEach((text, index) => {
        text.setPosition(
          startX + index * (cellW + gap) + Math.floor(cellW / 2),
          top + Math.floor(cellH / 2),
        );
      });
    }

    this.chainZone?.setPosition(CHAIN_VIEW_LEFT, chainTop);
    this.chainZone?.setSize(Math.max(40, width - CHAIN_VIEW_LEFT * 2), chainBottom - chainTop);

    this.renderAll();
  }

  private get chainTop(): number {
    return 74;
  }

  private get chainBottom(): number {
    return Math.max(this.chainTop + 80, this.scale.height - 150);
  }

  private get chainMidY(): number {
    return (this.chainTop + this.chainBottom) / 2;
  }

  /* --------------------------------- render --------------------------------- */

  private renderAll(): void {
    if (!this.chainLayer) return;
    this.renderOpponent();
    this.renderChain();
    this.renderStatus();
    this.renderHand();
  }

  private renderOpponent(): void {
    const layer = this.oppLayer;
    if (!layer) return;
    layer.removeAll(true);
    const oppSeat = otherSeat(this.session.mySeat);
    const hand = this.session.state.hands[oppSeat];
    const name = this.seatName(oppSeat).toUpperCase().slice(0, 8);
    this.oppLabel?.setText(`${name} \u00b7 ${hand.length}`);

    const reveal = this.session.cheats.reveal && !this.session.twoPlayer;
    const gap = 3;
    const perRow = Math.max(4, Math.floor((this.scale.width - 24 + gap) / (MINI_W + gap)));
    const shown = hand.slice(0, perRow * 2);
    shown.forEach((tile, index) => {
      const row = Math.floor(index / perRow);
      const inRow = Math.min(perRow, shown.length - row * perRow);
      const rowWidth = inRow * MINI_W + (inRow - 1) * gap;
      const x = Math.floor((this.scale.width - rowWidth) / 2 + (index % perRow) * (MINI_W + gap));
      const y = 34 + row * (MINI_H + gap);
      const graphics = this.add.graphics();
      if (reveal) this.drawTile(graphics, x, y, tile, { width: MINI_W, height: MINI_H });
      else this.drawBack(graphics, x, y, MINI_W, MINI_H);
      layer.add(graphics);
    });

    if (hand.length > shown.length) {
      const more = this.add
        .text(
          this.scale.width - 14,
          34 + Math.floor(MINI_H / 2),
          `+${hand.length - shown.length}`,
          pixelTextStyle(12, hex(CHROME_LIGHT), { bold: true }),
        )
        .setOrigin(1, 0.5);
      layer.add(more);
    }
  }

  private renderChain(): void {
    const layer = this.chainLayer;
    if (!layer) return;
    layer.removeAll(true);

    const width = this.scale.width;
    const midY = this.chainMidY;
    const viewportLeft = CHAIN_VIEW_LEFT;
    const viewportWidth = Math.max(40, width - viewportLeft * 2);
    const entries = this.session.state.chain;

    const baseWidths = entries.map((entry) => (entry.L === entry.R ? TILE_VERT_W : TILE_W));
    const total =
      baseWidths.reduce((sum, value) => sum + value, 0) + Math.max(0, entries.length - 1) * CHAIN_GAP;
    const scale = total > viewportWidth ? Math.max(0.3, viewportWidth / total) : 1;
    const contentWidth = total * scale;
    const overflow = Math.max(0, contentWidth - viewportWidth);
    this.chainOverflow = overflow > 0;
    this.chainPan = clamp(this.chainPan, -overflow / 2, overflow / 2);

    if (!entries.length) {
      const plaqueW = Math.min(viewportWidth, 260);
      const plaqueX = Math.floor(width / 2 - plaqueW / 2);
      const plaqueY = Math.floor(midY - 12);
      const graphics = this.add.graphics();
      bevelRect(graphics, plaqueX, plaqueY, plaqueW, 24, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      layer.add(graphics);
      const empty = this.add
        .text(width / 2, midY, "PLAY ANY TILE TO START", pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
        .setOrigin(0.5);
      layer.add(empty);
    } else {
      let x = viewportLeft + (viewportWidth - contentWidth) / 2 + this.chainPan;
      entries.forEach((entry, index) => {
        const vertical = entry.L === entry.R;
        const baseW = vertical ? TILE_VERT_W : TILE_W;
        const baseH = vertical ? TILE_VERT_H : TILE_H;
        const w = baseW * scale;
        const tileH = baseH * scale;
        const pop = index === entries.length - 1 ? this.chainPop : 1;
        const drawW = w * pop;
        const drawH = tileH * pop;
        const graphics = this.add.graphics();
        this.drawTile(
          graphics,
          x + (w - drawW) / 2,
          midY - drawH / 2,
          { a: entry.L, b: entry.R },
          { width: drawW, height: drawH, vertical },
        );
        layer.add(graphics);
        x += w + CHAIN_GAP * scale;
      });
    }

    const sides = this.selected === null ? [] : this.session.legalSides(this.selected);
    const ambiguous =
      sides.length === 2 && this.session.state.leftEnd !== this.session.state.rightEnd;
    this.drawEnd("L", END_LEFT_X, midY, this.session.state.leftEnd, ambiguous && sides.includes("L"));
    this.drawEnd("R", width - END_LEFT_X, midY, this.session.state.rightEnd, ambiguous && sides.includes("R"));

    const stamp = this.chainStamp();
    if (stamp) {
      const tag = this.add
        .text(width / 2, this.chainTop + 14, stamp.label, {
          ...pixelTextStyle(12, hex(stamp.ink), { bold: true }),
          backgroundColor: hex(stamp.bg),
          padding: { left: 6, right: 6, top: 2, bottom: 2 },
        })
        .setOrigin(0.5);
      layer.add(tag);
    }
  }

  private chainStamp(): { label: string; ink: number; bg: number } | null {
    const state = this.session.state;
    if (state.over) {
      const kind = state.endInfo?.kind;
      if (kind === "locked") return { label: "BOARD LOCKED", ink: VGA.white, bg: DANGER };
      if (kind === "target") return { label: "TARGET REACHED", ink: INK, bg: REWARD };
      return { label: "DOMINO!", ink: VGA.white, bg: VGA.green };
    }
    if (state.passes > 0) return { label: `PASS ${state.passes}/2`, ink: INK, bg: SELECTED };
    if (this.session.turnIsHuman && !this.session.legalTileIndexes().length) {
      return this.session.canDraw
        ? { label: "NO MATCH \u00b7 DRAW", ink: VGA.white, bg: DANGER }
        : { label: "NO MATCH \u00b7 PASS", ink: VGA.white, bg: DANGER };
    }
    return null;
  }

  private drawEnd(side: Side, cx: number, cy: number, value: number | null, live: boolean): void {
    const layer = this.chainLayer;
    if (!layer) return;
    const r = END_RADIUS;
    const graphics = this.add.graphics();

    hardShadow(graphics, cx - r - 2, cy - r - 1, r * 2 + 4, r * 2 + 2, 2);
    bevelRect(graphics, cx - r - 2, cy - r - 2, r * 2 + 4, r * 2 + 4, {
      fill: live ? SELECTED : CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(graphics, cx - r + 2, cy - r + 2, r * 2 - 4, r * 2 - 4, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    if (live) {
      const dir = side === "L" ? 1 : -1;
      fillPolygon(
        graphics,
        [
          [cx + dir * (r + 4), cy - 7],
          [cx + dir * (r + 4), cy + 7],
          [cx + dir * (r + 13), cy],
        ],
        SELECTED,
      );
    }
    layer.add(graphics);

    const label = this.add
      .text(cx, cy, value === null ? "\u2013" : String(value), pixelTextStyle(24, hex(value === null ? MIX.inkMuted : INK), { family: "display" }))
      .setOrigin(0.5);
    layer.add(label);

    const caption = this.add
      .text(cx, cy + r + 10, side === "L" ? "LEFT" : "RIGHT", pixelTextStyle(12, hex(CHROME_LIGHT), { bold: true }))
      .setOrigin(0.5);
    layer.add(caption);

    if (live) {
      const zone = this.add
        .zone(cx, cy, r * 2, r * 2)
        .setInteractive(new Phaser.Geom.Circle(r, r, r), Phaser.Geom.Circle.Contains);
      zone.on("pointerdown", () => this.chooseSide(side));
      layer.add(zone);
    }
  }

  private renderStatus(): void {
    const text = this.statusText;
    const g = this.statusG;
    const width = this.scale.width;
    const height = this.scale.height;
    const wellW = Math.min(width - 24, 620);
    const wellX = Math.round((width - wellW) / 2);
    const wellY = height - 144;
    const wellH = 24;
    const tag = this.statusTag();

    if (g) {
      g.clear();
      hardShadow(g, wellX, wellY, wellW, wellH, 2);
      wellRect(g, wellX, wellY, wellW, wellH, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const tone = this.statusTone();
      pixelRect(g, wellX + 2, wellY + 2, 5, wellH - 4, tone);
      pixelRect(g, wellX + 9, wellY + 8, 8, 8, tone);
      pixelRect(g, wellX + 9, wellY + 15, 8, 1, INK);
      pixelRect(g, wellX + 16, wellY + 8, 1, 8, INK);
    }

    if (tag) {
      this.stateTag?.setText(tag).setVisible(true).setPosition(wellX + wellW - 8, wellY + wellH / 2);
    } else {
      this.stateTag?.setVisible(false);
    }

    const [cellA, cellB, cellC] = this.scoreCellText();
    this.scoreCells[0]?.setText(cellA);
    this.scoreCells[1]?.setText(cellB);
    this.scoreCells[2]?.setText(cellC);

    if (!text) return;
    text.setPosition(Math.floor(width / 2), wellY + wellH / 2);
    text.setWordWrapWidth(Math.max(120, wellW - (tag ? 72 : 28)));
    text.setText(this.statusMessage());
  }

  private statusTone(): number {
    if (this.flashMessage) return DANGER;
    if (this.session.state.over) return VGA.green;
    if (this.session.handoffPending) return ACCENT;
    if (this.session.turnIsHuman) {
      if (!this.session.legalTileIndexes().length) return this.session.canDraw ? REWARD : DANGER;
      return SELECTED;
    }
    return ACCENT;
  }

  private statusTag(): string {
    const state = this.session.state;
    if (state.over) return "OVER";
    if (this.session.handoffPending) return "PASS";
    if (this.session.turnIsHuman) {
      if (!this.session.legalTileIndexes().length) return this.session.canDraw ? "DRAW" : "PASS";
      return "PLAY";
    }
    if (this.session.onlineMode || this.session.twoPlayer) return `P${state.turn + 1}`;
    return "BOT";
  }

  private scoreCellText(): [string, string, string] {
    const state = this.session.state;
    const fives = state.mode === "fives" || this.session.onlineMode;
    if (fives) {
      return [
        `${this.seatShort(0)} ${state.score[0]}`,
        `${this.seatShort(1)} ${state.score[1]}`,
        `YARD ${state.boneyard.length}`,
      ];
    }
    return [
      `${this.seatShort(0)} ${state.hands[0].length}`,
      `${this.seatShort(1)} ${state.hands[1].length}`,
      `YARD ${state.boneyard.length}`,
    ];
  }

  private seatShort(seat: 0 | 1): string {
    if (this.session.onlineMode) {
      return (this.session.online?.names[seat] ?? `P${seat + 1}`).slice(0, 4).toUpperCase();
    }
    if (this.session.twoPlayer) return `P${seat + 1}`;
    return seat === 0 ? "YOU" : "BOT";
  }

  private statusMessage(): string {
    const state = this.session.state;
    if (this.flashMessage) return this.flashMessage;
    if (this.session.handoffPending) return `Pass the device to Player ${state.turn + 1}`;
    if (state.over) return this.endReason();
    if (this.session.turnIsHuman && !this.session.legalTileIndexes().length) {
      return this.session.canDraw ? "No match - draw from the boneyard" : "No match - pass";
    }
    const last = this.lastMessage();
    if (last) return last;
    if (this.session.mode === "campaign") return `Objective: ${this.session.objectiveLabel}`;
    if (this.session.matchOver) return "Match over";
    return this.session.turnIsHuman ? "Your turn" : `${this.seatName(state.turn)} is thinking...`;
  }

  private lastMessage(): string {
    const last = this.session.state.last;
    if (!last) return "";
    const who = this.seatName(last.by);
    switch (last.kind) {
      case "play":
        return `${who} played ${last.a}|${last.b}${last.gained ? ` (+${last.gained})` : ""}`;
      case "draw":
        return `${who} drew ${last.drew}`;
      case "drawpass":
        return `${who} drew ${last.drew} - passed`;
      case "pass":
        return `${who} passed`;
      case "skip":
        return "Bot skipped";
      case "cheat":
        return "Cheat applied";
      default:
        return "";
    }
  }

  private endReason(): string {
    const end = this.session.state.endInfo;
    if (!end) return "";
    const name = end.winner === null ? "Nobody" : this.seatName(end.winner);
    const my = this.session.mySeat;
    if (end.kind === "domino") return `${name} dominoed${end.gained ? ` (+${end.gained})` : ""}`;
    if (end.kind === "locked") {
      return `Locked - ${this.seatName(my)} ${end.pips[my]} / ${this.seatName(otherSeat(my))} ${end.pips[otherSeat(my)]} pips`;
    }
    return `${name} reached ${TARGET}`;
  }

  private renderHand(): void {
    const layer = this.handLayer;
    if (!layer) return;
    layer.removeAll(true);
    if (this.session.handoffPending) return;
    const hand = this.session.hand;
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 14;

    if (!hand.length) {
      const rackH = 46;
      const rackY = height - 12 - rackH;
      const graphics = this.add.graphics();
      this.drawRack(graphics, margin, rackY, width - margin * 2, rackH);
      layer.add(graphics);
      const empty = this.add
        .text(width / 2, rackY + rackH / 2, "HAND EMPTY", pixelTextStyle(12, hex(CHROME), { bold: true }))
        .setOrigin(0.5);
      layer.add(empty);
      return;
    }

    const gap = 5;
    const available = width - margin * 2;
    const minW = 30;
    const maxPerRow = Math.max(1, Math.floor((available + gap) / (minW + gap)));
    const rows = Math.max(1, Math.ceil(hand.length / maxPerRow));
    const perRow = Math.ceil(hand.length / rows);
    const tileW = Math.max(
      20,
      Math.floor(Math.min(64, (available - gap * (perRow - 1)) / perRow)),
    );
    const tileH = Math.floor(tileW * 0.68);
    const rowGap = 4;
    const totalH = rows * tileH + (rows - 1) * rowGap;
    const baseY = height - 12 - totalH;
    const legal = new Set(this.session.legalTileIndexes());
    const hint = this.currentHint();

    const rack = this.add.graphics();
    this.drawRack(rack, margin - 8, baseY - 10, width - (margin - 8) * 2, totalH + 14);
    layer.add(rack);

    hand.forEach((tile, index) => {
      const row = Math.floor(index / perRow);
      const inRow = Math.min(perRow, hand.length - row * perRow);
      const rowWidth = inRow * tileW + (inRow - 1) * gap;
      const x = Math.floor((width - rowWidth) / 2 + (index % perRow) * (tileW + gap));
      const y = baseY + row * (tileH + rowGap);
      const isLegal = legal.has(index);
      const isSelected = this.selected === index;
      const isHint = hint?.tileIdx === index;
      const graphics = this.add.graphics();
      this.drawTile(graphics, x, isSelected ? y - 4 : y, tile, {
        width: tileW,
        height: tileH,
        dim: !isLegal,
        selected: isSelected,
        hint: isHint,
      });
      layer.add(graphics);

      if (isHint && hint) {
        const badge = this.add
          .text(x + tileW - 2, y - 10, hint.side, {
            ...pixelTextStyle(12, hex(INK), { bold: true }),
            backgroundColor: hex(HINT),
            padding: { left: 3, right: 3, top: 0, bottom: 0 },
          })
          .setOrigin(1, 0);
        layer.add(badge);
      }

      const zone = this.add
        .zone(x, y, tileW, tileH)
        .setOrigin(0)
        .setInteractive({ useHandCursor: isLegal });
      zone.on("pointerdown", () => this.onTileTap(index));
      layer.add(zone);
    });
  }

  private currentHint(): DominoMove | null {
    if (!this.session.turnIsHuman) return null;
    if (this.oneShotHint) return this.oneShotHint;
    if (this.session.cheats.hint) return this.session.hintMove();
    return null;
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hintMove();
    if (!move) return;
    this.oneShotHint = move;
    this.selected = move.tileIdx;
    this.renderAll();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.renderHand();
    });
  }

  /* -------------------------------- tile art -------------------------------- */

  private drawTile(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    tile: DominoTile,
    style: TileStyle = {},
  ): void {
    const vertical = Boolean(style.vertical);
    const width = Math.round(style.width ?? (vertical ? TILE_VERT_W : TILE_W));
    const height = Math.round(style.height ?? (vertical ? TILE_VERT_H : TILE_H));
    const px = Math.round(x);
    const py = Math.round(y);
    if (width < 8 || height < 8) return;

    const dim = Boolean(style.dim);
    const face = dim ? MIX.silverLight : IVORY;
    const shade = dim ? VGA.gray : CHROME_DARK;
    const pip = dim ? VGA.gray : INK;

    // Raised ivory slab: hard shadow, white bevel light, ink bevel dark.
    hardShadow(graphics, px, py, width, height, 2);
    bevelRect(graphics, px, py, width, height, {
      fill: face,
      light: CHROME_LIGHT,
      dark: shade,
      thickness: 2,
    });
    if (!dim) pixelRect(graphics, px + 2, py + height - 3, width - 4, 1, IVORY_SHADE);

    if (vertical) {
      const half = Math.floor(height / 2);
      const inset = Math.max(2, Math.min(4, Math.floor(width * 0.12)));
      pixelRect(graphics, px + inset, py + half - 1, width - inset * 2, 2, pip);
      this.drawPips(graphics, tile.a, px, py, width, half, pip);
      this.drawPips(graphics, tile.b, px, py + half, width, half, pip);
    } else {
      const half = Math.floor(width / 2);
      const inset = Math.max(2, Math.min(4, Math.floor(height * 0.12)));
      pixelRect(graphics, px + half - 1, py + inset, 2, height - inset * 2, pip);
      this.drawPips(graphics, tile.a, px, py, half, height, pip);
      this.drawPips(graphics, tile.b, px + half, py, half, height, pip);
    }

    if (style.hint) this.frame(graphics, px - 2, py - 2, width + 4, height + 4, HINT, 2);
    else if (style.selected) this.frame(graphics, px - 2, py - 2, width + 4, height + 4, SELECTED, 2);
  }

  private drawPips(
    g: Phaser.GameObjects.Graphics,
    value: number,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const pips = PIPS[value] ?? [];
    const radius = Math.max(1, Math.min(3, Math.floor(Math.min(w, h) * 0.1)));
    for (const [nx, ny] of pips) {
      const cx = Math.round(x + nx * w);
      const cy = Math.round(y + ny * h);
      if (radius <= 1) pixelRect(g, cx - 1, cy - 1, 2, 2, color);
      else pixelEllipse(g, cx, cy, radius, radius, color);
    }
  }

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    t = 2,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    pixelRect(g, px, py, pw, t, color);
    pixelRect(g, px, py + ph - t, pw, t, color);
    pixelRect(g, px, py, t, ph, color);
    pixelRect(g, px + pw - t, py, t, ph, color);
  }

  private drawBack(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(width);
    const h = Math.round(height);
    if (w < 8 || h < 8) return;

    hardShadow(graphics, px, py, w, h, 2);
    bevelRect(graphics, px, py, w, h, {
      fill: NAVY,
      light: VGA.blue,
      dark: INK,
      thickness: 2,
    });
    wellRect(graphics, px + 3, py + 3, w - 6, h - 6, DEEP_NAVY, {
      light: INK,
      dark: VGA.blue,
      thickness: 1,
    });

    const innerX = px + 4;
    const innerY = py + 4;
    const innerW = w - 8;
    const innerH = h - 8;
    if (innerW >= 8 && innerH >= 6) {
      for (let offset = -innerH; offset < innerW; offset += 6) {
        const x1 = innerX + Math.max(0, offset);
        const y1 = innerY + Math.max(0, -offset);
        const x2 = innerX + Math.min(innerW, offset + innerH);
        const y2 = innerY + Math.min(innerH, innerW - offset);
        if (x1 < x2) pixelLine(graphics, x1, y1, x2, y2, NAVY, 1);
      }
    }
    if (w >= 20 && h >= 12) {
      stampSprite(graphics, DOMINO_MARK, { "#": CHROME_LIGHT }, px + Math.floor(w / 2), py + Math.floor(h / 2), 1);
    }
  }

  private drawRack(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(w);
    const ph = Math.round(h);
    if (pw < 16 || ph < 16) return;
    hardShadow(g, px, py, pw, ph, 3);
    bevelRect(g, px, py, pw, ph, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, px + 4, py + 4, pw - 8, ph - 8, DEEP_NAVY, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, px + 6, py + 6, pw - 12, 1, NAVY);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private seatName(seat: number): string {
    if (this.session.onlineMode) {
      return this.session.online?.names[seat] ?? `P${seat + 1}`;
    }
    if (this.session.twoPlayer) return `Player ${seat + 1}`;
    return seat === 0 ? "You" : "Bot";
  }

  private turnText(): string {
    const state = this.session.state;
    if (this.session.handoffPending) return "Pass";
    if (state.over) return "Over";
    if (this.session.onlineMode) {
      return state.turn === this.session.onlineSeat ? "You" : `P${state.turn + 1}`;
    }
    if (state.turn === 0) return this.session.twoPlayer ? "P1" : "You";
    return this.session.twoPlayer ? "P2" : "Bot";
  }

  private scoreText(): string {
    const state = this.session.state;
    if (state.mode === "fives" || this.session.onlineMode) {
      const names: [string, string] = this.session.onlineMode
        ? [this.seatName(0), this.seatName(1)]
        : this.session.twoPlayer
          ? ["P1", "P2"]
          : ["You", "Bot"];
      return `${names[0]} ${state.score[0]} \u00b7 ${names[1]} ${state.score[1]}`;
    }
    const record = this.session.record;
    return `${record.wins}W \u00b7 ${record.losses}L`;
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("mode", this.session.modeName);
    this.shell.setChip("turn", this.turnText());
    this.shell.setChip("score", this.scoreText());
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setChip("yard", String(this.session.state.boneyard.length));
    this.shell.setChip("chain", String(this.session.state.chain.length));
    this.shell.setChip("hand", String(this.session.hand.length));
    this.shell.setActiveSeat(
      (this.session.onlineMode ? this.session.onlineSeat : this.session.twoPlayer ? this.session.viewer : 0) as 0 | 1,
    );
  }

  /* --------------------------------- result --------------------------------- */

  private handleRoundEnd(result: DominoResult): void {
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

  private showResult(result: DominoResult): void {
    if (this.session.onlineMode) {
      const title = result.tie ? "Tie" : result.winner === this.session.onlineSeat ? "You win!" : "You lose";
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${this.endReason()}`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title = this.resultTitle(result);
    const actions: Array<{ label: string; variant?: "primary"; onClick?: () => void }> = [];
    if (result.campaign) {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push(
        result.met
          ? { label: "Next level", variant: "primary", onClick: () => this.nextLevel() }
          : { label: "Try again", variant: "primary", onClick: () => this.restartLevel() },
      );
    } else if (result.mode === "fives" && !result.matchOver) {
      actions.push({ label: "Next round", variant: "primary", onClick: () => this.nextRound() });
      actions.push({ label: "Menu", onClick: () => this.openMenu() });
    } else {
      actions.push({ label: "Play again", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Menu", onClick: () => this.openMenu() });
    }

    this.shell.showDialog("result", {
      title,
      body: this.resultBody(result),
      actions,
    });
  }

  private resultTitle(result: DominoResult): string {
    if (result.campaign) return result.met ? "Level clear!" : "Level failed";
    if (result.tie) return "Tie";
    if (result.mode === "fives" && result.matchOver) {
      if (result.winner === null) return "Match over";
      if (result.winner === 0 && !this.session.twoPlayer) return "You win the match";
      return `${this.seatName(result.winner)} wins the match`;
    }
    if (result.winner === null) return "Tie";
    if (result.winner === 0 && !this.session.twoPlayer) return "You win!";
    return `${this.seatName(result.winner)} wins`;
  }

  private resultBody(result: DominoResult): string {
    const parts: string[] = [];
    parts.push(
      result.campaign
        ? `Level ${result.level} \u00b7 ${result.name}.`
        : `${MODE_NAMES[result.mode]} free play.`,
    );
    parts.push(this.endReason());
    if (result.campaign) {
      parts.push(`Objective: ${this.session.objectiveLabel}.`);
      if (result.objective.type === "score_round") {
        parts.push(`You scored ${result.roundPoints[0]}.`);
      }
      if (result.objective.type === "win_margin") parts.push(`Margin ${result.margin}.`);
      parts.push(result.met ? "Objective met." : "Objective not met.");
    } else if (result.mode === "fives") {
      parts.push(`You ${result.score[0]} / Bot ${result.score[1]}.`);
      if (result.matchOver) parts.push("Match complete.");
      else parts.push("First to 100 wins the match.");
    }
    if (result.best) parts.push("New best!");
    else if (result.campaign) parts.push(`Best ${this.session.bestLabel}.`);
    if (result.cheated) parts.push("Cheat used - best score not saved.");
    return parts.join(" ");
  }

  private nextRound(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.session.nextRound();
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.renderAll();
    this.updateHud();
  }

  /* ---------------------------------- menu ---------------------------------- */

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
    const session = this.session;
    const body = h(
      "div",
      { class: "shell-cheats" },
      this.menuButton(`Campaign - Level ${session.unlocked}`, () => {
        session.startLevel(session.unlocked);
        this.afterMenu();
      }),
      this.menuButton("Free play - Draw", () => {
        session.startFreePlay("draw");
        this.afterMenu();
      }),
      this.menuButton("Free play - Block", () => {
        session.startFreePlay("block");
        this.afterMenu();
      }),
      this.menuButton("Free play - All Fives", () => {
        session.startFreePlay("fives");
        this.afterMenu();
      }),
      this.menuButton(`2 players (pass & play): ${session.twoPlayer ? "ON" : "OFF"}`, () => {
        session.setTwoPlayer(!session.twoPlayer);
        this.afterMenu();
        this.openMenu();
      }),
    );
    this.shell.showDialog("menu", {
      title: "Game mode",
      body,
      actions: [{ label: "Close" }],
    });
  }

  private afterMenu(): void {
    this.shell.hideDialog("result");
    this.cancelTimers();
    this.pendingResult = null;
    this.selected = null;
    this.oneShotHint = null;
    this.chainPan = 0;
    this.chainPop = 1;
    this.lastHandoffKey = "";
    this.renderAll();
    this.updateHud();
  }
}
