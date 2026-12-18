/*
 * Phaser view for Counting Farm. All rules live in logic.ts/session.ts; this
 * file draws the retro farm window - a dithered teal desktop, a silver frame
 * with a navy title bar, the meadow pen as a sunken well, chunky animal
 * sprites, beveled answer keys and the segmented round clock - and turns
 * pointer, keyboard and touch-pad input into picks.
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
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { ANIMAL_PIXELS } from "./art";
import { CAMPAIGN_LEVELS, PRAISE, placeAnimals, pluralLabel } from "./logic";
import { CountingFarmSession } from "./session";

const C = cartridge("counting-farm");

/* OS 9x chrome: teal desktop, silver window, navy title, paper wells. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const TITLE_INK = VGA.white;

/* Farm cartridge: VGA meadow, wooden pen and a barn in the field. */
const SKY = VGA.cyan;
const SKY_LIGHT = VGA.white;
const MEADOW = VGA.green;
const MEADOW_DEEP = MIX.deepGreen;
const WOOD = MIX.brown;
const WOOD_LIGHT = MIX.brownLight;
const WOOD_DARK = MIX.deepMaroon;
const BARN = VGA.maroon;
const BARN_LIGHT = VGA.red;
const BARN_DARK = MIX.deepMaroon;

/* Answer states reuse the success / danger triples from the design system. */
const SUCCESS = VGA.green;
const SUCCESS_LIGHT = VGA.lime;
const SUCCESS_DEEP = MIX.deepGreen;
const DANGER = VGA.maroon;
const DANGER_LIGHT = VGA.red;
const DANGER_DEEP = MIX.deepMaroon;
const HINT = C.reward;
const HINT_INK = MIX.deepOlive;

const DESIGN_WIDTH = 640;
const DESIGN_HEIGHT = 420;
const TITLE_H = 22;
const HINT_MS = 1400;
const DESKTOP_KEY = "counting-farm-desktop";

const GRASS_TUFTS: ReadonlyArray<readonly [number, number]> = [
  [80, 190],
  [300, 170],
  [560, 195],
  [600, 250],
  [70, 240],
  [340, 380],
  [180, 380],
  [500, 380],
];

const FLOWERS: ReadonlyArray<readonly [number, number]> = [
  [240, 220],
  [440, 250],
  [130, 300],
  [560, 330],
  [300, 330],
];

const CLOUDS: ReadonlyArray<readonly [number, number, number]> = [
  [64, 40, 46],
  [236, 22, 62],
  [376, 56, 38],
];

/** 9x9 title mark: a red barn on a navy tile inside a white frame. */
const TITLE_MARK = [
  "WWWWWWWWW",
  "WNNNNNNNW",
  "WNNNRRNNW",
  "WNNRRRNNW",
  "WNRRRRRNW",
  "WNRRYRRNW",
  "WNRRRRRNW",
  "WNNNNNNNW",
  "WWWWWWWWW",
] as const;

/** 5x5 star used in the score well. */
const STAR_ART = ["..A..", ".AAA.", "AAAAA", ".AAA.", "A.A.A"] as const;

export interface CountingFarmSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface OptionNode {
  value: number;
  /** Invisible interactive rectangle; the beveled key face is painted in `faces`. */
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  badge: Phaser.GameObjects.Text;
  left: number;
  top: number;
  width: number;
  height: number;
}

interface KeyState {
  fill: number;
  light: number;
  dark: number;
  raised: boolean;
  ink: number;
  badge: number;
  hint: boolean;
  cursor: boolean;
  mark: "check" | "cross" | null;
  hidden: boolean;
}

interface BoardMetrics {
  width: number;
  height: number;
  compact: boolean;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  questionX: number;
  questionY: number;
  questionW: number;
  questionH: number;
  paddock: { x: number; y: number; width: number; height: number };
  optionY: number;
  optionWidth: number;
  optionHeight: number;
  optionGap: number;
  feedbackX: number;
  feedbackY: number;
  feedbackW: number;
  feedbackH: number;
  starsX: number;
  starsY: number;
  starsW: number;
  starsH: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Phaser view for Counting Farm; rules and campaign state live elsewhere. */
export class CountingFarmScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: CountingFarmSceneCallbacks;
  private readonly session: CountingFarmSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private readonly boardObjects: Phaser.GameObjects.GameObject[] = [];
  private optionNodes: OptionNode[] = [];
  private faces: Phaser.GameObjects.Graphics | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private starText: Phaser.GameObjects.Text | null = null;
  private timerBar: Phaser.GameObjects.Graphics | null = null;
  private metrics: BoardMetrics | null = null;

  private cursor = 0;
  private hintRemaining = 0;

  constructor(shell: GameShell, callbacks: CountingFarmSceneCallbacks = {}) {
    super("counting-farm");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new CountingFarmSession({ onHud: () => this.updateHud() });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.buildBoard(true);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      ok: this.shell.consumePress(0, "ok"),
      hint: this.shell.consumePress(0, "hint"),
    };

    if (pressed.hint) this.hint();
    if (this.isFrozen()) return;

    if (pressed.left || pressed.up) this.moveCursor(-1);
    if (pressed.right || pressed.down) this.moveCursor(1);
    if (pressed.ok) this.pickSelected();

    const beforeSecond = this.session.timeLeftSec;
    const levelBefore = this.session.levelIndex;
    const result = this.session.tick(Math.min(delta, 250));
    if (result === "advanced") {
      this.buildBoard(true);
      if (levelBefore === CAMPAIGN_LEVELS) this.showCampaignComplete();
      return;
    }
    if (result === "timeout") {
      this.drawOptionStates();
      this.renderFeedback();
    }
    if (this.session.phase === "playing" && this.session.timeLeftSec !== beforeSecond) {
      this.updateHud();
    }
    this.drawTimerBar();

    if (this.hintRemaining > 0) {
      this.hintRemaining -= delta;
      if (this.hintRemaining <= 0) {
        this.hintRemaining = 0;
        this.drawOptionStates();
        this.renderFeedback();
      }
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["left", "right", "up", "down", "ok", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.buildBoard(true);
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.buildBoard(true);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.cheatJump(index);
    this.buildBoard(true);
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice rounds.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintRemaining = HINT_MS;
    this.drawOptionStates();
    this.feedbackText
      ?.setText(`Hint: the answer is highlighted. Count the ${this.levelNoun()}!`)
      .setColor(hex(HINT_INK));
  }

  isRevealOn(): boolean {
    return this.session.reveal;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  fiftyCheat(): void {
    const hidden = this.session.fifty();
    if (hidden === null) return;
    if (this.session.level.options[this.cursor] === hidden) this.moveCursor(1);
    this.drawOptionStates();
  }

  addStarCheat(): void {
    this.session.addStar();
    this.updateHud();
  }

  skipCheat(): void {
    if (!this.session.skip()) return;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  /** Milestone result dialog once level 100 is cleared and endless opens. */
  private showCampaignComplete(): void {
    this.shell.showDialog("result", {
      title: "Level 100 complete!",
      body: "Endless levels are unlocked from 101. Keep counting!",
      actions: [
        { label: "Keep playing", variant: "primary" },
        {
          label: "Replay level 100",
          onClick: () => {
            this.session.start(CAMPAIGN_LEVELS);
            this.buildBoard(true);
            this.updateHud();
          },
        },
      ],
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(): boolean {
    return this.session.phase === "playing" && !this.isFrozen();
  }

  private levelNoun(): string {
    const target = this.session.level.target;
    return target === null ? "animals" : pluralLabel(target);
  }

  private handleResize(): void {
    this.buildBoard(false);
  }

  /* -------------------------------- rendering -------------------------------- */

  private measure(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(220, height - padBand - margin);
    const winW = Math.max(240, Math.round(Math.min(width - margin * 2, 760)));
    const winH = Math.max(200, Math.floor(Math.min(usable, 620)));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(Math.max(margin, (usable - winH) / 2));

    const titleX = winX + 3;
    const titleY = winY + 3;
    const titleW = winW - 6;
    const pad = winW < 340 ? 4 : 6;
    const innerX = winX + pad;
    const innerY = titleY + TITLE_H + pad;
    const innerW = winW - pad * 2;
    const innerH = winY + winH - pad - innerY;

    const compact = innerH < 380;
    const gap = compact ? 5 : 8;
    const feedbackH = compact ? 18 : 24;
    const feedbackY = innerY + innerH - feedbackH;
    const starsW = compact ? 54 : 66;
    const feedbackW = innerW - starsW - gap;
    const optionHeight = compact ? 44 : 56;
    const optionY = feedbackY - gap - optionHeight;
    const questionH = compact ? 26 : 34;
    const paddockY = innerY + questionH + gap;
    const paddockH = Math.max(60, optionY - gap - paddockY);
    const optionGap = compact ? 8 : 14;
    const optionWidth = Math.max(48, Math.min(compact ? 96 : 132, (innerW - optionGap * 2) / 3));

    return {
      width,
      height,
      compact,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      questionX: innerX,
      questionY: innerY,
      questionW: innerW,
      questionH,
      paddock: { x: innerX, y: paddockY, width: innerW, height: paddockH },
      optionY,
      optionWidth,
      optionHeight,
      optionGap,
      feedbackX: innerX,
      feedbackY,
      feedbackW,
      feedbackH,
      starsX: innerX + innerW - starsW,
      starsY: feedbackY,
      starsW,
      starsH: feedbackH,
    };
  }

  private buildBoard(resetCursor: boolean): void {
    this.clearBoard();
    if (resetCursor) this.cursor = 0;
    this.hintRemaining = 0;

    const metrics = this.measure();
    this.metrics = metrics;

    this.drawChrome(metrics);
    this.drawPaddock(metrics);
    this.drawAnimals(metrics);
    this.drawFence(metrics);
    this.drawQuestion(metrics);
    this.buildOptions(metrics);
    this.buildFeedback(metrics);

    this.timerBar = this.add.graphics();
    this.boardObjects.push(this.timerBar);

    this.drawOptionStates();
    this.renderFeedback();
    this.drawTimerBar();
  }

  private clearBoard(): void {
    for (const object of this.boardObjects) object.destroy();
    this.boardObjects.length = 0;
    this.optionNodes = [];
    this.faces = null;
    this.feedbackText = null;
    this.starText = null;
    this.timerBar = null;
  }

  private questionLabel(): string {
    const target = this.session.level.target;
    return target === null ? "How many animals in total?" : `How many ${pluralLabel(target)}?`;
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0.5,
    originY = 0.5,
    bold = false,
    family: "ui" | "display" = "ui",
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(size, hex(color), { bold, family }))
      .setOrigin(originX, originY);
    this.boardObjects.push(node);
    return node;
  }

  /* --------------------------------- windows --------------------------------- */

  private drawChrome(m: BoardMetrics): void {
    const g = this.add.graphics();
    this.boardObjects.push(g);
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with the stamped barn mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, TITLE_DEEP);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, CHROME_DARK);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, CHROME_LIGHT);
    stampSprite(
      g,
      TITLE_MARK,
      { W: CHROME_LIGHT, N: TITLE, R: BARN_LIGHT, Y: HINT },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    this.text(
      m.titleX + 20,
      m.titleY + Math.floor(TITLE_H / 2),
      "COUNTING.EXE",
      12,
      TITLE_INK,
      0,
      0.5,
      true,
    );
    const level =
      this.session.levelIndex > CAMPAIGN_LEVELS ? `E${this.session.levelIndex}` : `LV ${this.session.levelIndex}`;
    this.text(m.titleX + m.titleW - 6, m.titleY + Math.floor(TITLE_H / 2), level, 12, TITLE_INK, 1, 0.5, true);

    // Sunken wells for the question, the status line and the star count.
    for (const box of [
      { x: m.questionX, y: m.questionY, w: m.questionW, h: m.questionH },
      { x: m.feedbackX, y: m.feedbackY, w: m.feedbackW, h: m.feedbackH },
      { x: m.starsX, y: m.starsY, w: m.starsW, h: m.starsH },
    ]) {
      wellRect(g, box.x, box.y, box.w, box.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  /* --------------------------------- meadow ---------------------------------- */

  private paddockInner(m: BoardMetrics): Box {
    return {
      x: m.paddock.x + 3,
      y: m.paddock.y + 3,
      w: m.paddock.width - 6,
      h: m.paddock.height - 6,
    };
  }

  private horizonOf(inner: Box): number {
    return inner.y + Math.max(18, Math.round(inner.h * 0.28));
  }

  private drawPaddock(m: BoardMetrics): void {
    const g = this.add.graphics();
    this.boardObjects.push(g);
    const inner = this.paddockInner(m);
    const sx = inner.w / DESIGN_WIDTH;
    const sy = inner.h / DESIGN_HEIGHT;
    const horizon = this.horizonOf(inner);

    wellRect(g, m.paddock.x, m.paddock.y, m.paddock.width, m.paddock.height, MEADOW_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Sky with blocky clouds and a dithered haze over the horizon.
    pixelRect(g, inner.x, inner.y, inner.w, horizon - inner.y, SKY);
    for (const [cx, cy, cw] of CLOUDS) {
      const px = inner.x + Math.round(cx * sx);
      const py = inner.y + Math.round(cy * sy);
      const w = Math.max(6, Math.round(cw * sx));
      pixelRect(g, px, py, w, 3, SKY_LIGHT);
      pixelRect(g, px + 3, py - 2, Math.max(2, w - 6), 2, SKY_LIGHT);
    }
    ditherFill(g, inner.x, horizon - 6, inner.w, 6, SKY, SKY_LIGHT, DITHER.check25, 2);

    // Meadow: flat VGA green with stepped dark bands instead of a gradient.
    const fieldH = inner.y + inner.h - horizon;
    pixelRect(g, inner.x, horizon, inner.w, fieldH, MEADOW);
    ditherFill(g, inner.x, horizon, inner.w, 6, MEADOW_DEEP, MEADOW, DITHER.check50, 2);
    pixelRect(g, inner.x, horizon, inner.w, 2, MEADOW_DEEP);
    for (const fraction of [0.16, 0.32, 0.5, 0.7]) {
      const rowY = horizon + Math.round(fieldH * fraction);
      ditherFill(g, inner.x, rowY, inner.w, 3, MEADOW, MEADOW_DEEP, DITHER.check50, 2);
      pixelRect(g, inner.x, rowY + 3, inner.w, 1, MEADOW_DEEP);
    }
    const nearY = horizon + Math.round(fieldH * 0.84);
    ditherFill(g, inner.x, nearY, inner.w, 6, MEADOW, MEADOW_DEEP, DITHER.check50, 2);
    pixelRect(g, inner.x, nearY + 6, inner.w, inner.y + inner.h - nearY - 6, MEADOW_DEEP);

    this.drawBarn(g, inner, horizon, sx, sy);
    this.drawMeadowDetails(g, inner, horizon, sx, sy);
  }

  /** Beveled barn with a gabled roof, white trim, loft window and braced door. */
  private drawBarn(
    g: Phaser.GameObjects.Graphics,
    inner: Box,
    horizon: number,
    sx: number,
    sy: number,
  ): void {
    const bw = Math.max(44, Math.round(112 * sx));
    const bh = Math.max(26, Math.round(48 * sy));
    const bx = inner.x + inner.w - bw - Math.max(10, Math.round(26 * sx));
    const bottom = horizon + Math.max(2, Math.round(8 * sy));
    const top = bottom - bh;
    const roofH = Math.max(14, Math.round(bh * 0.62));
    const roofPad = Math.max(3, Math.round(4 * sx));
    const roofW = bw + roofPad * 2;
    const rx = bx - roofPad;

    // Gable roof: dark silhouette first, then the lit face and ridge.
    fillPolygon(
      g,
      [
        [rx, top],
        [rx + roofW, top],
        [rx + Math.floor(roofW / 2), top - roofH],
      ],
      BARN_DARK,
    );
    fillPolygon(
      g,
      [
        [rx + 2, top - 2],
        [rx + roofW - 2, top - 2],
        [rx + Math.floor(roofW / 2), top - roofH + 3],
      ],
      BARN,
    );
    pixelLine(g, rx + Math.floor(roofW / 2), top - roofH, rx + 2, top - 2, BARN_LIGHT, 1);

    // Body with a raised bevel and a white eave line.
    bevelRect(g, bx, top, bw, bh, { fill: BARN, light: BARN_LIGHT, dark: BARN_DARK, thickness: 2 });
    pixelRect(g, bx, top, bw, 2, CHROME_LIGHT);

    // Braced door.
    const dw = Math.max(10, Math.round(bw * 0.42));
    const dh = Math.max(10, Math.round(bh * 0.66));
    const dx = bx + Math.floor((bw - dw) / 2);
    const dy = bottom - dh;
    bevelRect(g, dx, dy, dw, dh, { fill: BARN_DARK, light: BARN_LIGHT, dark: INK, thickness: 1 });
    pixelLine(g, dx + 2, dy + 2, dx + dw - 2, dy + dh - 2, CHROME_LIGHT, 1);
    pixelLine(g, dx + dw - 2, dy + 2, dx + 2, dy + dh - 2, CHROME_LIGHT, 1);

    // Hayloft window under the gable.
    const hw = Math.max(4, Math.round(bw * 0.18));
    const hh = Math.max(4, Math.round(bh * 0.22));
    const hx = bx + Math.floor((bw - hw) / 2);
    pixelRect(g, hx, top + 4, hw, hh, TITLE_DEEP);
    pixelRect(g, hx + 1, top + 5, Math.max(1, hw - 2), Math.max(1, hh - 2), HINT);
  }

  private drawMeadowDetails(
    g: Phaser.GameObjects.Graphics,
    inner: Box,
    horizon: number,
    sx: number,
    sy: number,
  ): void {
    for (const [gx, gy] of GRASS_TUFTS) {
      const px = Math.round(inner.x + gx * sx);
      const py = Math.round(inner.y + gy * sy);
      if (py < horizon + 4) continue;
      pixelRect(g, px, py, 1, 5, MEADOW_DEEP);
      pixelRect(g, px - 3, py + 2, 1, 4, MEADOW_DEEP);
      pixelRect(g, px + 3, py + 2, 1, 4, MEADOW_DEEP);
    }
    for (const [fx, fy] of FLOWERS) {
      const px = Math.round(inner.x + fx * sx);
      const py = Math.round(inner.y + fy * sy);
      if (py < horizon + 4) continue;
      pixelRect(g, px, py - 3, 2, 2, CHROME_LIGHT);
      pixelRect(g, px - 3, py - 1, 2, 2, CHROME_LIGHT);
      pixelRect(g, px + 1, py - 1, 2, 2, CHROME_LIGHT);
      pixelRect(g, px, py + 1, 2, 2, CHROME_LIGHT);
      pixelRect(g, px, py - 1, 2, 2, VGA.yellow);
    }
  }

  private drawAnimals(m: BoardMetrics): void {
    const level = this.session.level;
    const placement = placeAnimals(level.animals, level.layoutSeed);
    const inner = this.paddockInner(m);
    const horizon = this.horizonOf(inner);
    const sx = inner.w / DESIGN_WIDTH;
    const sy = inner.h / DESIGN_HEIGHT;
    const g = this.add.graphics();
    this.boardObjects.push(g);

    for (const animal of placement.placed) {
      const sprite = ANIMAL_PIXELS[animal.kind];
      const scale = Math.max(1, Math.round(4 * placement.scale * sx));
      const rows =
        animal.flip === -1 ? sprite.rows.map((row) => [...row].reverse().join("")) : sprite.rows;
      const width = Math.max(...rows.map((row) => row.length));
      const x = Math.round(inner.x + animal.x * sx);
      const y = Math.round(inner.y + animal.y * sy);

      // A flat ground shadow keeps the sprite planted without any blur.
      if (y > horizon + 2) {
        const shadowW = Math.max(6, Math.round(width * scale * 0.5));
        pixelRect(
          g,
          x - Math.floor(shadowW / 2),
          y + Math.round((rows.length * scale) / 2) - 1,
          shadowW,
          2,
          MEADOW_DEEP,
        );
      }
      stampSprite(g, rows, sprite.palette, x, y, scale);
    }
  }

  private drawFence(m: BoardMetrics): void {
    const g = this.add.graphics();
    this.boardObjects.push(g);
    const inner = this.paddockInner(m);
    const sx = inner.w / DESIGN_WIDTH;
    const sy = inner.h / DESIGN_HEIGHT;
    const railH = Math.max(2, Math.round(4 * sy));
    const postW = Math.max(2, Math.round(5 * sx));
    const topY = inner.y + Math.max(6, Math.round(12 * sy));
    const bottomY = inner.y + inner.h - Math.max(18, Math.round(24 * sy));
    const leftX = inner.x + Math.max(4, Math.round(8 * sx));
    const rightX = inner.x + inner.w - Math.max(4, Math.round(8 * sx)) - postW;
    const span = rightX + postW - leftX;

    this.woodBar(g, leftX, topY, span, railH);
    this.woodBar(g, leftX, bottomY, span, railH);
    this.woodPost(g, leftX, topY, postW, bottomY - topY + railH);
    this.woodPost(g, rightX, topY, postW, bottomY - topY + railH);

    const step = Math.max(36, Math.round(80 * sx));
    for (let px = leftX + step; px < rightX; px += step) {
      this.woodPost(g, px, topY - Math.round(4 * sy), postW, railH + Math.round(10 * sy));
      this.woodPost(g, px, bottomY - Math.round(4 * sy), postW, railH + Math.round(10 * sy));
    }
  }

  private woodBar(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    pixelRect(g, x, y, w, h, WOOD);
    pixelRect(g, x, y, w, 1, WOOD_LIGHT);
    pixelRect(g, x, y + h - 1, w, 1, WOOD_DARK);
  }

  private woodPost(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    pixelRect(g, x, y, w, h, WOOD);
    pixelRect(g, x, y, 1, h, WOOD_LIGHT);
    pixelRect(g, x + w - 1, y, 1, h, WOOD_DARK);
  }

  /* -------------------------------- question --------------------------------- */

  private drawQuestion(m: BoardMetrics): void {
    const level = this.session.level;
    const size: PixelTextSize = m.compact ? 12 : 14;
    let textX = m.questionX + 8;

    if (level.target) {
      const sprite = ANIMAL_PIXELS[level.target];
      const iconScale = m.questionH >= 32 ? 2 : 1;
      const iconW = Math.max(...sprite.rows.map((row) => row.length));
      const icon = this.add.graphics();
      this.boardObjects.push(icon);
      stampSprite(
        icon,
        sprite.rows,
        sprite.palette,
        m.questionX + 8 + Math.round((iconW * iconScale) / 2),
        m.questionY + Math.round(m.questionH / 2),
        iconScale,
      );
      textX = m.questionX + 8 + iconW * iconScale + 8;
    }

    this.text(
      textX,
      m.questionY + Math.floor(m.questionH / 2),
      this.questionLabel(),
      size,
      INK,
      0,
      0.5,
      true,
    );
  }

  /* --------------------------------- answers --------------------------------- */

  private buildOptions(m: BoardMetrics): void {
    const total = 3 * m.optionWidth + 2 * m.optionGap;
    const startX = Math.round(m.width / 2 - total / 2);

    this.faces = this.add.graphics();
    this.boardObjects.push(this.faces);

    this.session.level.options.forEach((value, index) => {
      const left = Math.round(startX + index * (m.optionWidth + m.optionGap));
      const top = m.optionY;
      const width = Math.floor(m.optionWidth);
      const height = Math.floor(m.optionHeight);
      const cx = left + Math.floor(width / 2);
      const cy = top + Math.floor(height / 2);

      const hit = this.add
        .rectangle(cx, cy, width, height, INK, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(value));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.drawOptionStates();
      });

      const labelSize: PixelTextSize = height >= 50 ? 32 : height >= 36 ? 24 : 16;
      const label = this.text(cx, cy + 1, String(value), labelSize, INK, 0.5, 0.5, false, "display");
      const badge = this.text(left + 5, top + 3, String(index + 1), 12, INK_MUTED, 0, 0, true);

      this.optionNodes.push({ value, hit, label, badge, left, top, width, height });
      this.boardObjects.push(hit);
    });
  }

  private optionState(index: number): KeyState {
    const level = this.session.level;
    const pick = this.session.lastPick;
    const playing = this.session.phase === "playing";
    const revealed = pick !== null && !pick.skipped;
    const node = this.optionNodes[index];
    const value = node?.value ?? 0;
    const hidden = value === this.session.fiftyHidden;
    const isCorrect = value === level.correct;
    const isPicked = pick?.value === value;

    const state: KeyState = {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      raised: true,
      ink: INK,
      badge: INK_MUTED,
      hint: false,
      cursor: false,
      mark: null,
      hidden,
    };

    if (hidden) {
      Object.assign(state, {
        fill: MIX.silverLight,
        light: CHROME,
        dark: CHROME_DARK,
        raised: false,
        ink: INK_MUTED,
      });
      return state;
    }

    if (revealed) {
      if (isCorrect) {
        Object.assign(state, {
          fill: SUCCESS,
          light: SUCCESS_LIGHT,
          dark: SUCCESS_DEEP,
          ink: VGA.white,
          badge: VGA.white,
          mark: "check" as const,
        });
      } else if (isPicked && !pick?.correct) {
        Object.assign(state, {
          fill: DANGER,
          light: DANGER_LIGHT,
          dark: DANGER_DEEP,
          raised: false,
          ink: VGA.white,
          badge: VGA.white,
          mark: "cross" as const,
        });
      } else {
        Object.assign(state, {
          fill: MIX.silverLight,
          light: CHROME,
          dark: CHROME_DARK,
          raised: false,
          ink: INK_MUTED,
        });
      }
    } else if (playing && (this.session.reveal || this.hintRemaining > 0) && isCorrect) {
      state.hint = true;
    } else if (playing && index === this.cursor) {
      state.cursor = true;
    }

    return state;
  }

  private drawOptionStates(): void {
    const enabled = this.session.phase === "playing";
    this.optionNodes.forEach((node, index) => {
      const state = this.optionState(index);
      node.label
        .setText(state.hidden ? "?" : String(node.value))
        .setColor(hex(state.ink))
        .setAlpha(state.hidden ? 0.6 : 1);
      node.badge.setColor(hex(state.badge)).setAlpha(state.hidden ? 0.5 : 1);
      if (enabled && !state.hidden) node.hit.setInteractive({ useHandCursor: true });
      else node.hit.disableInteractive();
    });
    this.redrawFaces();
  }

  private redrawFaces(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (!m) return;
    this.drawOptionKeys(g);
    this.drawFeedbackIcon(g, m);
  }

  private drawOptionKeys(g: Phaser.GameObjects.Graphics): void {
    this.optionNodes.forEach((node, index) => {
      const state = this.optionState(index);
      bevelRect(g, node.left, node.top, node.width, node.height, {
        fill: state.fill,
        light: state.light,
        dark: state.dark,
        raised: state.raised,
        thickness: 2,
      });
      if (state.hint) {
        this.ring(g, node.left + 4, node.top + 4, node.width - 8, node.height - 8, HINT);
      }
      if (state.cursor) {
        this.ring(g, node.left + 4, node.top + 4, node.width - 8, node.height - 8, TITLE);
      }
      if (state.mark === "check") this.drawMark(g, node, "check");
      else if (state.mark === "cross") this.drawMark(g, node, "cross");
    });
  }

  /** Two-pixel inset ring used for focus and hint states. */
  private ring(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    if (w <= t * 2 || h <= t * 2) return;
    pixelRect(g, x, y, w, t, color);
    pixelRect(g, x, y + h - t, w, t, color);
    pixelRect(g, x, y + t, t, h - t * 2, color);
    pixelRect(g, x + w - t, y + t, t, h - t * 2, color);
  }

  private drawMark(
    g: Phaser.GameObjects.Graphics,
    node: OptionNode,
    mark: "check" | "cross",
  ): void {
    const x = node.left + node.width - 13;
    const y = node.top + 5;
    if (mark === "check") {
      pixelLine(g, x, y + 3, x + 2, y + 5, VGA.white, 2);
      pixelLine(g, x + 2, y + 5, x + 7, y, VGA.white, 2);
    } else {
      pixelLine(g, x, y, x + 6, y + 6, VGA.white, 2);
      pixelLine(g, x + 6, y, x, y + 6, VGA.white, 2);
    }
  }

  /* --------------------------------- status ---------------------------------- */

  private buildFeedback(m: BoardMetrics): void {
    const starScale = m.starsH >= 22 ? 2 : 1;
    const star = this.add.graphics();
    this.boardObjects.push(star);
    stampSprite(
      star,
      STAR_ART,
      { A: HINT },
      m.starsX + 8 + Math.round((5 * starScale) / 2),
      m.starsY + Math.floor(m.starsH / 2),
      starScale,
    );
    this.starText = this.text(
      m.starsX + 8 + 5 * starScale + 4,
      m.starsY + Math.floor(m.starsH / 2),
      String(this.session.stars),
      12,
      INK,
      0,
      0.5,
      true,
    );

    this.feedbackText = this.text(
      m.feedbackX + 22,
      m.feedbackY + Math.floor(m.feedbackH / 2),
      "",
      12,
      INK_MUTED,
      0,
      0.5,
      true,
    );
    this.feedbackText.setWordWrapWidth(Math.max(60, m.feedbackW - 30), true);
  }

  private drawFeedbackIcon(g: Phaser.GameObjects.Graphics, m: BoardMetrics): void {
    const pick = this.session.lastPick;
    let tone: number = TITLE;
    let kind: "info" | "check" | "cross" | "hint" = "info";
    if (pick) {
      if (pick.skipped) {
        tone = INK_MUTED;
        kind = "hint";
      } else if (pick.correct) {
        tone = SUCCESS;
        kind = "check";
      } else {
        tone = DANGER;
        kind = "cross";
      }
    } else if (this.session.reveal || this.hintRemaining > 0) {
      tone = VGA.olive;
      kind = "hint";
    }

    const x = m.feedbackX + 8;
    const y = m.feedbackY + Math.floor((m.feedbackH - 10) / 2);
    pixelRect(g, x, y, 10, 10, tone);

    if (kind === "check") {
      pixelLine(g, x + 2, y + 5, x + 4, y + 7, VGA.white, 2);
      pixelLine(g, x + 4, y + 7, x + 8, y + 2, VGA.white, 2);
    } else if (kind === "cross") {
      pixelLine(g, x + 2, y + 2, x + 7, y + 7, VGA.white, 2);
      pixelLine(g, x + 7, y + 2, x + 2, y + 7, VGA.white, 2);
    } else {
      pixelRect(g, x + 4, y + 2, 2, 4, VGA.white);
      pixelRect(g, x + 4, y + 7, 2, 2, VGA.white);
    }
  }

  private renderFeedback(): void {
    const text = this.feedbackText;
    if (!text) return;
    const level = this.session.level;
    const pick = this.session.lastPick;
    let message = "";
    let color: number = INK_MUTED;

    if (pick) {
      if (pick.timeout) {
        message = `Time's up! The answer is ${level.correct}.`;
        color = DANGER;
      } else if (pick.skipped) {
        message = "Round skipped.";
      } else if (pick.correct) {
        const praise = PRAISE[this.session.levelIndex % PRAISE.length] ?? PRAISE[0];
        message = `${praise} +1`;
        color = SUCCESS;
      } else {
        message = `Not quite. The answer is ${level.correct}.`;
        color = DANGER;
      }
    } else if (this.session.reveal) {
      message = `Cheat on: the answer is ${level.correct}.`;
      color = HINT_INK;
    } else if (level.target) {
      message = `Tap the number of ${pluralLabel(level.target)}.`;
    } else {
      message = "Tap the number of animals.";
    }

    text.setText(message).setColor(hex(color));
    this.redrawFaces();
  }

  private drawTimerBar(): void {
    const bar = this.timerBar;
    const metrics = this.metrics;
    if (!bar || !metrics) return;
    bar.clear();
    if (!this.session.timed) return;

    const limit = this.session.timeLimitMs;
    const ratio = limit > 0 ? Math.max(0, Math.min(1, this.session.timeLeftMs / limit)) : 0;
    const x = metrics.paddock.x + 10;
    const w = Math.max(24, metrics.paddock.width - 20);
    const y = metrics.paddock.y + metrics.paddock.height - 12;
    const h = 8;

    pixelRect(bar, x - 1, y - 1, w + 2, h + 2, INK);
    pixelRect(bar, x, y, w, h, MIX.silverLight);

    const segments = Math.max(8, Math.min(40, Math.floor(w / 12)));
    const gap = 1;
    const cell = (w - 2) / segments;
    const filled = Math.round(ratio * segments);
    const tone = ratio <= 0.3 ? DANGER_LIGHT : ratio <= 0.6 ? VGA.yellow : SUCCESS_LIGHT;

    for (let index = 0; index < segments; index += 1) {
      const segX = x + 1 + Math.round(index * cell);
      const segEnd = x + 1 + Math.round((index + 1) * cell);
      const segW = Math.max(1, segEnd - segX - gap);
      if (index < filled) {
        pixelRect(bar, segX, y + 1, segW, h - 2, tone);
        pixelRect(bar, segX, y + 1, segW, 1, CHROME_LIGHT);
      } else {
        pixelRect(bar, segX, y + 1, segW, h - 2, CHROME);
      }
    }
  }

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("stars", String(session.stars));
    this.shell.setChip("time", session.timed ? `${session.timeLeftSec}s` : "\u2014");
    const best = session.bestMs;
    this.shell.setChip("best", best === null ? "\u2014" : `${(best / 1000).toFixed(1)}s`);
    this.starText?.setText(String(session.stars));
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private moveCursor(direction: number): void {
    if (!this.canPlay()) return;
    const options = this.session.level.options;
    for (let step = 0; step < options.length; step += 1) {
      this.cursor = (this.cursor + direction + options.length) % options.length;
      if (options[this.cursor] !== this.session.fiftyHidden) break;
    }
    this.drawOptionStates();
  }

  private pickSelected(): void {
    const value = this.session.level.options[this.cursor];
    if (value !== undefined) this.pick(value);
  }

  private pick(value: number): void {
    if (!this.canPlay()) return;
    const outcome = this.session.answer(value);
    if (outcome === "ignored") return;
    const index = this.session.level.options.indexOf(value);
    if (index >= 0) this.cursor = index;
    this.drawOptionStates();
    this.renderFeedback();
    this.updateHud();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.callbacks.onCheats?.();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (event.code === "Enter") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen() || this.isFrozen()) return;
      this.pickSelected();
      event.preventDefault();
      return;
    }

    if (target instanceof HTMLElement && target.tagName === "BUTTON") return;
    if (this.isFrozen()) return;

    if (event.key >= "1" && event.key <= "3") {
      const value = this.session.level.options[Number(event.key) - 1];
      if (value !== undefined) this.pick(value);
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "ArrowUp") {
      this.moveCursor(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight" || event.code === "ArrowDown") {
      this.moveCursor(1);
      event.preventDefault();
    } else if (event.code === "Space") {
      this.pickSelected();
      event.preventDefault();
    }
  }
}
