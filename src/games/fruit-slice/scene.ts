/*
 * Phaser view for Fruit Slice. All rules live in logic.ts/session.ts; this file
 * draws the 560x520 dojo board, animates the tossed fruit and turns pointer
 * strokes, keyboard and pad input into slices.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { prefersReducedMotion, settingsStore } from "../../core/stores/settings";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  bitmapTexture,
  cartridge,
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BOMB_RADIUS,
  FRUITS,
  GRAVITY,
  HALF_LIFE_SECONDS,
  JUICE_LIFE_SECONDS,
  POP_LIFE_SECONDS,
  RING_LIFE_SECONDS,
  TRAIL_MAX,
  TRAIL_SECONDS,
  clamp,
  findHint,
  type FruitKind,
  type SliceHit,
  type SliceItem,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FruitSliceSession, levelLabel, type CheatKey, type LevelResult } from "./session";
import { createSfx, type Sfx } from "./sfx";
import {
  BLADE_COLORS,
  LIFE_COUNTS,
  TARGET_SCORES,
  createTargetRun,
  settleTargetSwipe,
  sliceTarget,
  stepTargetRun,
  type BladeColor,
  type TargetRun,
} from "./target";

type GameMode = "home" | "campaign" | "target";

const C = cartridge("fruit-slice");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  floor: C.field,
  floorDeep: C.fieldDeep,
  grid: MIX.deepTeal,
  gridBright: VGA.teal,
  sun: MIX.deepMaroon,
  sunRim: VGA.maroon,
  blade: C.accent,
  bladeCore: VGA.white,
  hint: C.rival,
  danger: C.danger,
  reward: C.reward,
  text: C.text,
} as const;

interface FruitStyle {
  skin: number;
  skinDark: number;
  flesh: number;
  leaf: number;
  stem: number;
}

const FRUIT_STYLE: Record<FruitKind, FruitStyle> = {
  apple: { skin: VGA.red, skinDark: VGA.maroon, flesh: VGA.white, leaf: VGA.green, stem: MIX.brown },
  orange: { skin: VGA.yellow, skinDark: MIX.brown, flesh: MIX.silverLight, leaf: VGA.green, stem: MIX.brown },
  melon: { skin: VGA.green, skinDark: MIX.deepGreen, flesh: VGA.lime, leaf: MIX.deepGreen, stem: MIX.deepGreen },
  watermelon: { skin: VGA.green, skinDark: MIX.deepGreen, flesh: VGA.red, leaf: MIX.deepGreen, stem: MIX.deepGreen },
  pineapple: { skin: VGA.yellow, skinDark: MIX.brown, flesh: VGA.yellow, leaf: VGA.green, stem: VGA.green },
  banana: { skin: VGA.yellow, skinDark: MIX.brown, flesh: VGA.white, leaf: VGA.green, stem: MIX.brown },
  strawberry: { skin: VGA.red, skinDark: VGA.maroon, flesh: VGA.white, leaf: VGA.green, stem: VGA.green },
};

interface ItemNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Image;
  ring: Phaser.GameObjects.Graphics;
  glow: Phaser.GameObjects.Graphics;
}

interface HalfEffect {
  node: Phaser.GameObjects.Container;
  vx: number;
  vy: number;
  spin: number;
  rotation: number;
  age: number;
}

interface JuiceEffect {
  node: Phaser.GameObjects.Rectangle;
  vx: number;
  vy: number;
  age: number;
}

interface PopEffect {
  node: Phaser.GameObjects.Text;
  originY: number;
  age: number;
}

interface RingEffect {
  node: Phaser.GameObjects.Graphics;
  color: number;
  age: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

/** Snap the blade to a coarse grid so the trail reads as stepped segments. */
const TRAIL_GRID = 4;
/** Integer step for the dojo floor grid. */
const FLOOR_GRID = 32;

/** Builds a char grid with a dot (transparent) background. */
function emptyGrid(width: number, height: number): string[][] {
  return Array.from({ length: height }, () => Array.from({ length: width }, () => "."));
}

function put(grid: string[][], x: number, y: number, ch: string): void {
  const row = grid[y];
  if (!row || x < 0 || x >= row.length) return;
  row[x] = ch;
}

function rowsOf(grid: string[][]): string[] {
  return grid.map((row) => row.join(""));
}

/**
 * Fruit sprite authored as a shaded pixel sphere: dark on the lower right,
 * a highlight on the upper left, stripes for melon and a stem with a leaf.
 */
function fruitRows(kind: FruitKind): string[] {
  const radius = FRUITS[kind].radius;
  // Extra padding on every side keeps the fruit body centred in the texture.
  const width = radius * 2 + 7;
  const top = 4;
  const height = radius * 2 + 9;
  const grid = emptyGrid(width, height);
  const cx = radius + 3;
  const cy = top + radius;

  if (kind === "banana") {
    // Crescent: a thick arc with a bright inner edge and a stem at the top.
    for (let angle = -72; angle <= 72; angle += 1) {
      const radians = (angle * Math.PI) / 180;
      const x = cx + Math.sin(radians) * radius;
      const y = cy - Math.cos(radians) * radius * 0.9 + radius * 0.4;
      for (let thick = -3; thick <= 3; thick += 1) {
        put(grid, Math.round(x + thick), Math.round(y + Math.abs(thick) * 0.5), thick === 0 ? "H" : "S");
      }
    }
    put(grid, cx - 1, cy - radius + 2, "T");
    put(grid, cx, cy - radius + 1, "T");
    return rowsOf(grid);
  }

  if (kind === "strawberry") {
    // Tapered body with seed specks and a leafy crown.
    for (let dy = -radius; dy <= radius; dy += 1) {
      const taper = 1 - ((dy + radius) / (radius * 2)) * 0.55;
      const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)) * taper);
      for (let dx = -span; dx <= span; dx += 1) {
        let ch = "S";
        if (dy > span * 0.25 && dx > span * 0.2) ch = "D";
        else if (Math.abs(dx) >= span - 1 && dy > -2) ch = "D";
        if ((dx + dy * 3) % 7 === 0) ch = "D";
        put(grid, cx + dx, cy + dy, ch);
      }
    }
    for (let leaf = -2; leaf <= 2; leaf += 1) {
      put(grid, cx + leaf, cy - radius - 1, "L");
      if (Math.abs(leaf) <= 1) put(grid, cx + leaf, cy - radius - 2, "L");
    }
    return rowsOf(grid);
  }

  if (kind === "pineapple") {
    // Narrow diamond-hatched body with a spiky crown.
    const rx = Math.max(4, Math.round(radius * 0.78));
    for (let dy = -radius; dy <= radius; dy += 1) {
      const span = Math.floor(
        Math.sqrt(Math.max(0, radius * radius - dy * dy)) * (rx / radius),
      );
      for (let dx = -span; dx <= span; dx += 1) {
        let ch = "S";
        if (((dx + dy) % 5 + 5) % 5 < 2 || ((dx - dy) % 5 + 5) % 5 < 2) ch = "D";
        else if (dx < -span * 0.4 && dy < 0) ch = "H";
        put(grid, cx + dx, cy + dy, ch);
      }
    }
    for (let leaf = -2; leaf <= 2; leaf += 1) {
      put(grid, cx + leaf, cy - radius - 1, "L");
      put(grid, cx + leaf, cy - radius - 2, "L");
      if (Math.abs(leaf) <= 1) put(grid, cx + leaf, cy - radius - 3, "L");
    }
    return rowsOf(grid);
  }

  for (let dy = -radius; dy <= radius; dy += 1) {
    const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));
    for (let dx = -span; dx <= span; dx += 1) {
      let ch = "S";
      if ((kind === "melon" || kind === "watermelon") && (dx + radius) % 6 < 2) ch = "D";
      else if (kind === "orange" && (dx + radius) % 5 === 0) ch = "D";
      else if (dy > span * 0.35 && dx > span * 0.1) ch = "D";
      else if (Math.abs(dx) >= span - 1 && dy > -2) ch = "D";
      else if (dy < -span * 0.15 && dx < -span * 0.35 && dx > -span * 0.8 && dy > -span * 0.7) {
        ch = "H";
      }
      put(grid, cx + dx, cy + dy, ch);
    }
  }

  put(grid, cx, cy - radius - 1, "T");
  put(grid, cx + 1, cy - radius - 1, "T");
  if (kind === "melon" || kind === "watermelon") {
    put(grid, cx - 1, cy - radius - 2, "L");
    put(grid, cx, cy - radius - 2, "L");
    put(grid, cx + 1, cy - radius - 2, "L");
    put(grid, cx + 2, cy - radius - 2, "L");
  } else {
    put(grid, cx + 1, cy - radius - 2, "L");
    put(grid, cx + 2, cy - radius - 2, "L");
    put(grid, cx + 2, cy - radius - 3, "L");
    put(grid, cx + 3, cy - radius - 2, "L");
  }
  return rowsOf(grid);
}

/** Bomb sprite: black shell, gray rim light, fuse and a spark. */
function bombRows(): string[] {
  const radius = BOMB_RADIUS;
  const width = radius * 2 + 13;
  const height = radius * 2 + 19;
  const grid = emptyGrid(width, height);
  const cx = radius + 6;
  const cy = radius + 9;

  for (let dy = -radius; dy <= radius; dy += 1) {
    const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));
    for (let dx = -span; dx <= span; dx += 1) {
      const rim = (Math.abs(dx) >= span - 1 && dy > 0) || dx + dy > radius * 0.7;
      put(grid, cx + dx, cy + dy, rim ? "G" : "B");
    }
  }
  put(grid, cx - 4, cy - 5, "G");
  put(grid, cx - 5, cy - 4, "G");

  // Skull mark: two sockets, a nose and a toothy jaw.
  for (const [sx, sy] of [
    [-3, -3], [-2, -3], [2, -3], [3, -3],
    [-3, -2], [3, -2],
    [-1, 0], [0, 0], [1, 0],
    [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1],
    [-2, 3], [0, 3], [2, 3],
  ] as const) {
    put(grid, cx + sx, cy + sy, "W");
  }

  const fuse: readonly (readonly [number, number])[] = [
    [0, -1],
    [1, -2],
    [1, -3],
    [2, -4],
    [3, -5],
    [3, -6],
  ];
  for (const [fx, fy] of fuse) put(grid, cx + fx, cy - radius + fy, "F");
  put(grid, cx + 4, cy - radius - 7, "Y");
  put(grid, cx + 5, cy - radius - 7, "Y");
  put(grid, cx + 4, cy - radius - 8, "W");
  return rowsOf(grid);
}

export interface FruitSliceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Fruit Slice; rules and campaign state live in logic/session. */
export class FruitSliceScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FruitSliceSceneHooks;
  private readonly session: FruitSliceSession;

  private board: Phaser.GameObjects.Container | null = null;
  private itemLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private trailGfx: Phaser.GameObjects.Graphics | null = null;
  private cursorGfx: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private readonly itemNodes = new Map<number, ItemNode>();
  private halves: HalfEffect[] = [];
  private juice: JuiceEffect[] = [];
  private pops: PopEffect[] = [];
  private rings: RingEffect[] = [];
  private trail: TrailPoint[] = [];

  private swiping = false;
  private cursor = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2, visible: false };
  private keys = { up: false, down: false, left: false, right: false, slice: false };
  private hintId = -1;
  private hintUntil = 0;

  private mode: GameMode = "home";
  private target: TargetRun | null = null;
  private targetRng: () => number = Math.random;
  private homeLayer: Phaser.GameObjects.Container | null = null;
  private progressGfx: Phaser.GameObjects.Graphics | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private readyText: Phaser.GameObjects.Text | null = null;
  private readonly sfx: Sfx;
  private bladeColor = ART.blade;
  private reduceMotion = false;
  private trailLife = TRAIL_SECONDS;
  private pointer = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2, inside: false };
  private lastPointerTime = 0;
  private suppressPointerUntil = 0;
  private lastCut = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2 };

  constructor(shell: GameShell, hooks: FruitSliceSceneHooks) {
    super("fruit-slice");
    this.shell = shell;
    this.hooks = hooks;
    this.sfx = createSfx(() => this.soundEnabled());
    this.session = new FruitSliceSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);

    this.board = this.add.container(0, 0);
    const background = this.add.graphics();
    this.drawBackground(background);
    const field = this.add
      .tileSprite(
        10,
        10,
        BOARD_WIDTH - 20,
        BOARD_HEIGHT - 20,
        patternTexture(this, "fs-field", ART.floor, ART.floorDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    const grid = this.add.graphics();
    this.drawFloorGrid(grid);

    this.itemLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.trailGfx = this.add.graphics();
    this.cursorGfx = this.add.graphics();
    this.toastBox = this.add.graphics();
    this.toastText = this.add
      .text(BOARD_WIDTH / 2, BOARD_HEIGHT - 32, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setVisible(false);
    this.progressGfx = this.add.graphics();
    this.progressText = this.add
      .text(BOARD_WIDTH / 2, 40, "", pixelTextStyle(12, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setVisible(false);
    this.timerText = this.add
      .text(BOARD_WIDTH - 20, 40, "", pixelTextStyle(12, hex(VGA.silver), { family: "display" }))
      .setOrigin(1, 0.5)
      .setVisible(false);
    this.readyText = this.add
      .text(BOARD_WIDTH / 2, BOARD_HEIGHT / 2, "READY", pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setVisible(false);
    this.homeLayer = this.add.container(0, 0);

    this.board.add([
      background,
      field,
      grid,
      this.itemLayer,
      this.fxLayer,
      this.trailGfx,
      this.progressGfx,
      this.progressText,
      this.timerText,
      this.cursorGfx,
      this.toastBox,
      this.toastText,
      this.readyText,
      this.homeLayer,
    ]);

    this.layout();
    this.populateHome();
    this.applyTargetSettings();
    this.updateHud();
    this.bindInput();
    this.drawCursor();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    const dt = clamp(delta / 1000, 0, 0.05);

    if (!this.isFrozen()) {
      this.updateCursor(dt);
      if (this.mode === "campaign") this.updateCampaign(dt);
      else if (this.mode === "target") this.updateTarget(dt);
    }

    this.updateEffects(dt);
    this.drawTrail(dt);
    this.syncItems();
    this.updateProgress();
  }

  private updateCampaign(dt: number): void {
    const events = this.session.update(dt * this.session.timeScale);
    for (const missed of events.missed) {
      this.popText(
        clamp(missed.x, 30, BOARD_WIDTH - 30),
        BOARD_HEIGHT - 26,
        this.session.cheats.lives ? "\u221e" : "-1",
        hex(ART.danger),
        14,
      );
    }
    for (const hit of events.autoHits) this.playHitFx(hit);
  }

  private updateTarget(dt: number): void {
    const target = this.target;
    if (!target) return;
    const events = stepTargetRun(target, dt * this.session.timeScale, this.targetRng, {
      noBomb: this.session.cheats.noBomb,
      shield: this.session.cheats.lives,
      auto: this.session.cheats.auto,
      wide: this.session.cheats.wide,
      double: this.session.cheats.double,
    });
    if (events.settled) this.showSettlement(events.settled);
    for (const hit of events.autoHits) this.playHitFx(hit);
    if (events.autoHits.length > 0 || events.settled) this.updateHud();
    if (target.run.status !== "playing") this.handleTargetResult();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    if (this.mode === "home") return;
    if (this.mode === "target") {
      this.startTargetRun();
      return;
    }
    this.session.restart();
    this.resetField();
  }

  showHome(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.mode = "home";
    this.target = null;
    this.swiping = false;
    this.cursor.visible = false;
    this.clearField();
    this.homeLayer?.setVisible(true);
    this.populateHome();
    this.canvasCursor(false);
    this.trailLife = TRAIL_SECONDS;
    this.drawCursor();
    this.updateHud();
    this.updateProgress();
  }

  startTargetRun(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.mode = "target";
    this.homeLayer?.setVisible(false);
    this.clearField();
    this.target = createTargetRun(this.session.targetSettings, this.session.anyCheat());
    this.targetRng = Math.random;
    this.swiping = false;
    this.hintId = -1;
    this.hintUntil = 0;
    this.suppressPointerUntil = performance.now() + 150;
    this.trailLife = 0.25;
    this.canvasCursor(true);
    this.applyTargetSettings();
    this.updateHud();
    this.updateProgress();
    this.sfx.unlock();
  }

  startCampaign(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.mode = "campaign";
    this.homeLayer?.setVisible(false);
    this.target = null;
    this.suppressPointerUntil = performance.now() + 150;
    this.trailLife = TRAIL_SECONDS;
    this.canvasCursor(false);
    this.session.start(this.session.levelIndex);
    this.resetField();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetField();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatScore(): void {
    if (this.mode === "home") return;
    if (this.mode === "target" && this.target && this.target.run.status === "playing") {
      this.target.cheated = true;
      this.target.run.score += 50;
      if (this.target.run.score >= this.target.run.target) {
        this.target.run.status = "cleared";
        this.target.run.reason = "Target reached";
      }
      this.updateHud();
      if (this.target.run.status !== "playing") this.handleTargetResult();
      return;
    }
    this.session.addScore();
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  hint(): void {
    if (this.isFrozen()) return;
    const item = this.mode === "target" && this.target ? findHint(this.target.run) : this.session.hint();
    if (!item) {
      this.toast("No fruit on screen");
      return;
    }
    this.hintId = item.id;
    this.hintUntil = this.activeElapsed() + 2.2;
    this.toast("Hint: slice the ringed fruit");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return true;
    if (this.mode === "home") return true;
    if (this.mode === "target") return !this.target || this.target.run.status !== "playing";
    return this.session.run.status !== "playing";
  }

  private resetField(): void {
    this.clearField();
    this.hintId = -1;
    this.hintUntil = 0;
    this.cursor.visible = false;
    this.swiping = false;
    this.drawCursor();
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("pointerup", this.onPointerUp, this);
    this.input.off("pointerupoutside", this.onPointerUp, this);
    this.input.off(Phaser.Input.Events.GAME_OUT, this.onGameOut, this);
    this.input.keyboard?.off("keydown", this.onKeyDown, this);
    this.input.keyboard?.off("keyup", this.onKeyUp, this);
    window.removeEventListener("blur", this.onBlur);
    this.cancelResult();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.clearField();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.board) return;
    const { width, height } = this.scale;
    const padding = 10;
    const factor = Math.max(
      0.05,
      integerScale(
        Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
      ),
    );
    this.board.setScale(factor);
    this.board.setPosition((width - BOARD_WIDTH * factor) / 2, (height - BOARD_HEIGHT * factor) / 2);
  }

  private drawBackground(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    // Raised silver frame around a sunken playfield well.
    bevelRect(graphics, 0, 0, BOARD_WIDTH, BOARD_HEIGHT, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(graphics, 4, 4, BOARD_WIDTH - 8, BOARD_HEIGHT - 8, {
      raised: false,
      fill: VGA.black,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
  }

  /** Dojo floor: pixel grid over the dithered navy field, with a sun emblem. */
  private drawFloorGrid(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    const left = 10;
    const top = 10;
    const right = BOARD_WIDTH - 10;
    const bottom = BOARD_HEIGHT - 10;

    pixelEllipse(graphics, 462, 96, 54, 54, ART.sun);
    pixelEllipseOutline(graphics, 462, 96, 54, 54, ART.sunRim, 2);

    graphics.fillStyle(ART.grid, 1);
    for (let x = left + FLOOR_GRID; x < right; x += FLOOR_GRID) {
      graphics.fillRect(x, top, 1, bottom - top);
    }
    for (let y = top + FLOOR_GRID; y < bottom; y += FLOOR_GRID) {
      graphics.fillRect(left, y, right - left, 1);
    }
    graphics.fillStyle(ART.gridBright, 1);
    for (let x = left + FLOOR_GRID * 4; x < right; x += FLOOR_GRID * 4) {
      graphics.fillRect(x, top, 1, bottom - top);
    }
    for (let y = top + FLOOR_GRID * 4; y < bottom; y += FLOOR_GRID * 4) {
      graphics.fillRect(left, y, right - left, 1);
    }

    pixelRect(graphics, left, top, right - left, 2, MIX.deepTeal);
    pixelRect(graphics, left, bottom - 2, right - left, 2, MIX.deepTeal);
  }

  private boardPoint(x: number, y: number): { x: number; y: number } {
    if (!this.board) return { x, y };
    const scale = this.board.scaleX || 1;
    return { x: (x - this.board.x) / scale, y: (y - this.board.y) / scale };
  }

  private boardContains(x: number, y: number): boolean {
    if (!this.board) return false;
    const scale = this.board.scaleX || 1;
    return (
      x >= this.board.x &&
      x <= this.board.x + BOARD_WIDTH * scale &&
      y >= this.board.y &&
      y <= this.board.y + BOARD_HEIGHT * scale
    );
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on(Phaser.Input.Events.GAME_OUT, this.onGameOut, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.rightButtonDown()) return;
    if (this.mode === "home") return;
    if (performance.now() < this.suppressPointerUntil) return;
    if (!this.boardContains(pointer.x, pointer.y)) return;
    if (this.isFrozen()) return;
    this.sfx.unlock();
    this.cursor.visible = false;
    this.swiping = true;
    this.trail.length = 0;
    const point = this.boardPoint(pointer.x, pointer.y);
    this.pointer = { ...point, inside: true };
    this.lastPointerTime = performance.now();
    this.pushTrail(point.x, point.y);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const point = this.boardPoint(pointer.x, pointer.y);
    this.pointer = { ...point, inside: this.boardContains(pointer.x, pointer.y) };
    if (this.mode === "target") this.cursor.visible = false;
    if (!this.swiping) {
      if (this.mode === "target") this.drawCursor();
      return;
    }
    if (!pointer.isDown) {
      this.endSwipe();
      return;
    }
    if (this.isFrozen()) return;
    const now = performance.now();
    const dt = Math.max(0, (now - this.lastPointerTime) / 1000);
    this.lastPointerTime = now;
    const last = this.trail[this.trail.length - 1];
    if (!last) {
      this.pushTrail(point.x, point.y);
      return;
    }
    this.performSlice(last.x, last.y, point.x, point.y, dt);
    this.pushTrail(point.x, point.y);
  }

  private onPointerUp(): void {
    this.endSwipe();
  }

  private endSwipe(): void {
    if (this.swiping && this.mode === "target" && this.target) {
      const settlement = settleTargetSwipe(this.target);
      if (settlement) this.showSettlement(settlement);
      if (this.target.run.status !== "playing") this.handleTargetResult();
      this.updateHud();
    }
    this.swiping = false;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.mode === "home" && !this.shell.isDialogOpen() && !this.shell.isPaused()) {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.startTargetRun();
        return;
      }
      if (event.code === "KeyC") {
        event.preventDefault();
        this.startCampaign();
        return;
      }
      if (event.code === "KeyS") {
        event.preventDefault();
        this.openSettings();
        return;
      }
    }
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
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyK" || event.code === "KeyI") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (this.isFrozen()) return;

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.keys.up = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "Space":
      case "Enter":
        event.preventDefault();
        this.cursor.visible = true;
        this.keys.slice = true;
        if (!event.repeat) this.sliceAtCursor();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.keys.up = false;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = false;
        break;
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "Space":
      case "Enter":
        this.keys.slice = false;
        break;
      default:
        break;
    }
  }

  private readonly onBlur = (): void => {
    this.keys = { up: false, down: false, left: false, right: false, slice: false };
    this.endSwipe();
    this.pauseTargetOnFocusLoss();
  };

  private readonly onGameOut = (): void => {
    const wasSwiping = this.swiping;
    this.pointer.inside = false;
    this.endSwipe();
    if (wasSwiping) this.pauseTargetOnFocusLoss();
    this.drawCursor();
  };

  private pauseTargetOnFocusLoss(): void {
    if (this.mode !== "target" || !this.target) return;
    if (this.target.run.status !== "playing") return;
    if (!this.shell.isPaused()) this.shell.setPaused(true);
  }

  private pollPad(): void {
    const direction = ["up", "down", "left", "right"].some((control) =>
      this.shell.consumePress(0, control),
    );
    if (direction) this.cursor.visible = true;
    const slice = this.shell.consumePress(0, "slice");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (slice) {
      this.cursor.visible = true;
      this.sliceAtCursor();
    }
    if (hint) this.hint();
  }

  private updateCursor(dt: number): void {
    if (this.cursor.visible) {
      const pad = (control: string): boolean => this.shell.isControlDown(0, control);
      let dx = (this.keys.right || pad("right") ? 1 : 0) - (this.keys.left || pad("left") ? 1 : 0);
      let dy = (this.keys.down || pad("down") ? 1 : 0) - (this.keys.up || pad("up") ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const length = Math.hypot(dx, dy);
        dx /= length;
        dy /= length;
        const previousX = this.cursor.x;
        const previousY = this.cursor.y;
        this.cursor.x = clamp(this.cursor.x + dx * 430 * dt, 10, BOARD_WIDTH - 10);
        this.cursor.y = clamp(this.cursor.y + dy * 430 * dt, 10, BOARD_HEIGHT - 10);
        if (
          this.keys.slice &&
          (this.cursor.x !== previousX || this.cursor.y !== previousY)
        ) {
          this.performSlice(previousX, previousY, this.cursor.x, this.cursor.y, dt);
          this.pushTrail(this.cursor.x, this.cursor.y);
        }
      }
    }
    this.drawCursor();
  }

  private sliceAtCursor(): void {
    if (this.isFrozen()) return;
    this.performSlice(this.cursor.x - 44, this.cursor.y, this.cursor.x + 44, this.cursor.y, 0.016);
    this.pushTrail(this.cursor.x - 44, this.cursor.y);
    this.pushTrail(this.cursor.x + 44, this.cursor.y);
  }

  private performSlice(x1: number, y1: number, x2: number, y2: number, dt = 0): void {
    if (this.isFrozen()) return;
    const ax = clamp(x1, -60, BOARD_WIDTH + 60);
    const ay = clamp(y1, -60, BOARD_HEIGHT + 60);
    const bx = clamp(x2, -60, BOARD_WIDTH + 60);
    const by = clamp(y2, -60, BOARD_HEIGHT + 60);
    if (this.mode === "target" && this.target) {
      const hits = sliceTarget(this.target, ax, ay, bx, by, dt, {
        shield: this.session.cheats.lives,
        wide: this.session.cheats.wide,
        double: this.session.cheats.double,
      });
      for (const hit of hits) this.playHitFx(hit);
      if (hits.length > 0) this.updateHud();
      if (this.target.run.status !== "playing") this.handleTargetResult();
      return;
    }
    const hits = this.session.slice(ax, ay, bx, by);
    for (const hit of hits) this.playHitFx(hit);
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

  /* -------------------------------- rendering -------------------------------- */

  private drawCursor(): void {
    const graphics = this.cursorGfx;
    if (!graphics) return;
    graphics.clear();

    if (this.mode === "target" && this.pointer.inside && !this.cursor.visible) {
      const px = Math.round(this.pointer.x);
      const py = Math.round(this.pointer.y);
      if (this.swiping) {
        // Blade: a bright diagonal stroke with a white edge.
        pixelLine(graphics, px - 14, py + 10, px + 10, py - 14, this.bladeColor, 3);
        pixelLine(graphics, px - 14, py + 10, px + 10, py - 14, ART.bladeCore, 1);
        pixelRect(graphics, px - 2, py - 2, 5, 5, ART.bladeCore);
      } else {
        pixelLine(graphics, px - 12, py, px - 5, py, this.bladeColor, 2);
        pixelLine(graphics, px + 5, py, px + 12, py, this.bladeColor, 2);
        pixelLine(graphics, px, py - 12, px, py - 5, this.bladeColor, 2);
        pixelLine(graphics, px, py + 5, px, py + 12, this.bladeColor, 2);
        pixelEllipseOutline(graphics, px, py, 9, 9, this.bladeColor, 1);
        pixelRect(graphics, px - 1, py - 1, 3, 3, ART.bladeCore);
      }
      return;
    }

    if (!this.cursor.visible) return;
    const x = Math.round(this.cursor.x);
    const y = Math.round(this.cursor.y);
    // Cyan reticle: four ticks, a stepped ring and a white core.
    pixelLine(graphics, x - 12, y, x - 5, y, ART.blade, 2);
    pixelLine(graphics, x + 5, y, x + 12, y, ART.blade, 2);
    pixelLine(graphics, x, y - 12, x, y - 5, ART.blade, 2);
    pixelLine(graphics, x, y + 5, x, y + 12, ART.blade, 2);
    pixelEllipseOutline(graphics, x, y, 9, 9, ART.blade, 1);
    pixelRect(graphics, x - 1, y - 1, 3, 3, ART.bladeCore);
  }

  private pushTrail(x: number, y: number): void {
    this.trail.push({ x, y, age: 0 });
    const max = this.mode === "target" ? 24 : TRAIL_MAX;
    while (this.trail.length > max) this.trail.shift();
  }

  /** Stepped pixel blade: squares along the stroke, cooling from white to the blade colour. */
  private drawTrail(dt: number): void {
    for (let index = this.trail.length - 1; index >= 0; index -= 1) {
      const point = this.trail[index];
      if (!point) continue;
      point.age += dt;
      if (point.age > this.trailLife) this.trail.splice(index, 1);
    }
    const graphics = this.trailGfx;
    if (!graphics) return;
    graphics.clear();
    for (let index = 1; index < this.trail.length; index += 1) {
      const from = this.trail[index - 1];
      const to = this.trail[index];
      if (!from || !to) continue;
      const life = Math.max(0, 1 - to.age / this.trailLife);
      const color = life > 0.66 ? ART.bladeCore : life > 0.33 ? this.bladeColor : MIX.deepTeal;
      const size = life > 0.66 ? 4 : life > 0.33 ? 3 : 2;
      pixelLine(
        graphics,
        Math.round(from.x / TRAIL_GRID) * TRAIL_GRID,
        Math.round(from.y / TRAIL_GRID) * TRAIL_GRID,
        Math.round(to.x / TRAIL_GRID) * TRAIL_GRID,
        Math.round(to.y / TRAIL_GRID) * TRAIL_GRID,
        color,
        size,
      );
    }
  }

  private activeItems(): readonly SliceItem[] {
    if (this.mode === "home") return [];
    return this.mode === "target" && this.target ? this.target.run.items : this.session.run.items;
  }

  private activeElapsed(): number {
    return this.mode === "target" && this.target ? this.target.run.elapsed : this.session.run.elapsed;
  }

  private syncItems(): void {
    const seen = new Set<number>();
    for (const item of this.activeItems()) {
      seen.add(item.id);
      let node = this.itemNodes.get(item.id);
      if (!node) {
        node = this.createItemNode(item);
        this.itemNodes.set(item.id, node);
      }
      node.container.setPosition(Math.round(item.x), Math.round(item.y));
      node.container.setRotation(Phaser.Math.DegToRad(item.angle));
      const elapsed = this.activeElapsed();
      const hinted = item.id === this.hintId && elapsed < this.hintUntil;
      node.ring.setVisible(hinted);
      if (hinted) node.ring.setAlpha(0.55 + 0.45 * Math.sin(elapsed * 9));
      const bomb = item.kind === "bomb";
      node.glow.setVisible(bomb);
      if (bomb) node.glow.setAlpha(0.45 + 0.35 * Math.sin(elapsed * 8));
    }
    for (const [id, node] of [...this.itemNodes]) {
      if (seen.has(id)) continue;
      node.container.destroy();
      this.itemNodes.delete(id);
    }
  }

  private createItemNode(item: SliceItem): ItemNode {
    const container = this.add.container(0, 0);
    const body = this.add.image(0, 0, this.itemTexture(item.kind)).setOrigin(0.5);
    const ring = this.add.graphics();
    const glow = this.add.graphics();
    const radius = item.kind === "bomb" ? BOMB_RADIUS : FRUITS[item.kind].radius;
    pixelEllipseOutline(ring, 0, 0, radius + 9, radius + 9, ART.hint, 2);
    ring.setVisible(false);
    if (item.kind === "bomb") {
      pixelEllipseOutline(glow, 0, 0, radius + 5, radius + 5, ART.danger, 2);
      pixelEllipseOutline(glow, 0, 0, radius + 10, radius + 10, VGA.maroon, 1);
    }
    glow.setVisible(false);
    container.add([glow, body, ring]);
    this.itemLayer?.add(container);
    return { container, body, ring, glow };
  }

  private itemTexture(kind: SliceItem["kind"]): string {
    if (kind === "bomb") {
      return bitmapTexture(this, "fs-bomb", {
        palette: {
          B: VGA.black,
          G: MIX.inkMuted,
          F: MIX.brown,
          Y: VGA.yellow,
          W: VGA.white,
        },
        rows: bombRows(),
      });
    }
    const style = FRUIT_STYLE[kind];
    return bitmapTexture(this, `fs-${kind}`, {
      palette: {
        S: style.skin,
        D: style.skinDark,
        H: VGA.white,
        L: style.leaf,
        T: style.stem,
      },
      rows: fruitRows(kind),
    });
  }

  /* ----------------------------------- FX ------------------------------------ */

  private playHitFx(hit: SliceHit): void {
    const item = hit.item;
    this.lastCut = { x: item.x, y: item.y };
    if (hit.kind === "bomb") {
      this.sfx.bomb();
      this.spawnRing(item.x, item.y, ART.hint);
      for (let index = 0; index < 10; index += 1) {
        this.spawnJuice(item.x, item.y, index % 2 ? ART.danger : ART.hint);
      }
      this.popText(
        item.x,
        item.y - 8,
        hit.shielded ? "SAFE" : "-1",
        hit.shielded ? hex(ART.blade) : hex(ART.danger),
        14,
      );
      if (!this.reduceMotion) {
        this.flash();
        this.cameras.main.shake(300, 0.012);
      }
      return;
    }

    this.sfx.slice();
    if (hit.combo >= 3) this.sfx.combo(hit.combo);
    const style = FRUIT_STYLE[hit.kind];
    const radius = FRUITS[hit.kind].radius;
    const length = Math.hypot(hit.dx, hit.dy) || 1;
    const ux = hit.dx / length;
    const uy = hit.dy / length;
    for (const side of [1, -1]) this.spawnHalf(item, style, radius, side, ux, uy);
    for (let index = 0; index < 5; index += 1) this.spawnJuice(item.x, item.y, style.flesh);
    this.popText(
      item.x,
      item.y - 8,
      `+${hit.points}${hit.combo >= 2 ? ` \u00d7${hit.combo}` : ""}`,
      hit.combo >= 3 ? hex(ART.reward) : hex(ART.text),
      hit.combo >= 3 ? 16 : 14,
    );
  }

  private showSettlement(settlement: { cuts: number; bonus: number }): void {
    if (settlement.bonus <= 0) return;
    this.popText(
      this.lastCut.x,
      this.lastCut.y - 26,
      `+${settlement.bonus} Multi-Cut`,
      hex(ART.reward),
      16,
    );
    this.sfx.combo(settlement.cuts);
  }

  private spawnHalf(
    item: SliceItem,
    style: FruitStyle,
    radius: number,
    side: number,
    ux: number,
    uy: number,
  ): void {
    const container = this.add.container(item.x + side * uy * 6, item.y - side * ux * 6);
    const graphic = this.add.graphics();
    this.drawHalfFruit(graphic, radius, style, side);
    container.add(graphic);
    this.fxLayer?.add(container);
    this.halves.push({
      node: container,
      vx: item.vx * 0.5 + side * uy * 130,
      vy: item.vy * 0.35 - 60 - side * ux * 130,
      spin: side * 320,
      rotation: 0,
      age: 0,
    });
  }

  /** Stepped half disc with a flesh cut edge and a dark rind. */
  private drawHalfFruit(
    graphics: Phaser.GameObjects.Graphics,
    radius: number,
    style: FruitStyle,
    side: number,
  ): void {
    for (let dy = -radius; dy <= radius; dy += 1) {
      const span = Math.floor(Math.sqrt(Math.max(0, radius * radius - dy * dy)));
      if (span <= 0) continue;
      graphics.fillStyle(style.skin, 1);
      graphics.fillRect(side > 0 ? 0 : -span, dy, span, 1);
      graphics.fillStyle(style.skinDark, 1);
      graphics.fillRect(side > 0 ? span - 2 : -span, dy, 2, 1);
      graphics.fillStyle(style.flesh, 1);
      graphics.fillRect(side > 0 ? 0 : -3, dy, 3, 1);
    }
    // Seeds in two stepped clusters.
    graphics.fillStyle(style.skinDark, 1);
    graphics.fillRect(side * 8, -6, 2, 2);
    graphics.fillRect(side * 12, 0, 2, 2);
    graphics.fillRect(side * 7, 6, 2, 2);
  }

  private spawnJuice(x: number, y: number, color: number): void {
    const node = this.add.rectangle(Math.round(x), Math.round(y), 4, 4, color);
    this.fxLayer?.add(node);
    this.juice.push({
      node,
      vx: Phaser.Math.FloatBetween(-110, 110),
      vy: Phaser.Math.FloatBetween(-220, -80),
      age: 0,
    });
  }

  private spawnRing(x: number, y: number, color: number): void {
    const node = this.add.graphics();
    node.setPosition(Math.round(x), Math.round(y));
    this.fxLayer?.add(node);
    this.rings.push({ node, color, age: 0 });
  }

  private popText(x: number, y: number, value: string, color: string, size: PixelTextSize): void {
    const node = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(size, color, { family: "display", bold: true }))
      .setOrigin(0.5);
    node.setShadow(2, 2, "#000000", 0, true, true);
    this.fxLayer?.add(node);
    this.pops.push({ node, originY: y, age: 0 });
  }

  /** Stepped red frame flash instead of an alpha overlay. */
  private flash(): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const frame = this.add.graphics();
    const t = 6;
    pixelRect(frame, 0, 0, BOARD_WIDTH, t, ART.danger);
    pixelRect(frame, 0, BOARD_HEIGHT - t, BOARD_WIDTH, t, ART.danger);
    pixelRect(frame, 0, t, t, BOARD_HEIGHT - t * 2, ART.danger);
    pixelRect(frame, BOARD_WIDTH - t, t, t, BOARD_HEIGHT - t * 2, ART.danger);
    layer.add(frame);
    this.time.delayedCall(140, () => frame.destroy());
  }

  private updateEffects(dt: number): void {
    for (let index = this.halves.length - 1; index >= 0; index -= 1) {
      const half = this.halves[index];
      if (!half) continue;
      half.age += dt;
      half.vy += GRAVITY * dt;
      half.node.x += half.vx * dt;
      half.node.y += half.vy * dt;
      half.rotation += half.spin * dt;
      if (half.age >= HALF_LIFE_SECONDS || half.node.y > BOARD_HEIGHT + 80) {
        half.node.destroy();
        this.halves.splice(index, 1);
        continue;
      }
      half.node.setRotation(Phaser.Math.DegToRad(half.rotation));
      const shrink = Math.round((1 - 0.25 * (half.age / HALF_LIFE_SECONDS)) * 4) / 4;
      half.node.setScale(shrink);
      half.node.setAlpha(1 - half.age / HALF_LIFE_SECONDS);
    }

    for (let index = this.juice.length - 1; index >= 0; index -= 1) {
      const drop = this.juice[index];
      if (!drop) continue;
      drop.age += dt;
      drop.vy += GRAVITY * 0.8 * dt;
      drop.node.x += drop.vx * dt;
      drop.node.y += drop.vy * dt;
      if (drop.age >= JUICE_LIFE_SECONDS) {
        drop.node.destroy();
        this.juice.splice(index, 1);
        continue;
      }
      drop.node.setAlpha(1 - drop.age / JUICE_LIFE_SECONDS);
    }

    for (let index = this.pops.length - 1; index >= 0; index -= 1) {
      const pop = this.pops[index];
      if (!pop) continue;
      pop.age += dt;
      if (pop.age >= POP_LIFE_SECONDS) {
        pop.node.destroy();
        this.pops.splice(index, 1);
        continue;
      }
      const progress = pop.age / POP_LIFE_SECONDS;
      pop.node.setPosition(pop.node.x, pop.originY - 46 * progress);
      pop.node.setScale(1 + 0.3 * Math.max(0, 1 - pop.age / 0.12));
      pop.node.setAlpha(1 - progress);
    }

    for (let index = this.rings.length - 1; index >= 0; index -= 1) {
      const ring = this.rings[index];
      if (!ring) continue;
      ring.age += dt;
      if (ring.age >= RING_LIFE_SECONDS) {
        ring.node.destroy();
        this.rings.splice(index, 1);
        continue;
      }
      const radius = Math.round(8 + ring.age * 460);
      ring.node.clear();
      pixelEllipseOutline(ring.node, 0, 0, radius, radius, ring.color, 2);
      ring.node.setAlpha(1 - ring.age / RING_LIFE_SECONDS);
    }
  }

  private clearField(): void {
    this.tweens.killAll();
    for (const node of this.itemNodes.values()) node.container.destroy();
    this.itemNodes.clear();
    for (const half of this.halves) half.node.destroy();
    this.halves = [];
    for (const drop of this.juice) drop.node.destroy();
    this.juice = [];
    for (const pop of this.pops) pop.node.destroy();
    this.pops = [];
    for (const ring of this.rings) ring.node.destroy();
    this.rings = [];
    this.trail = [];
    this.trailGfx?.clear();
  }

  /* ---------------------------------- toast ---------------------------------- */

  private toast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    const width = Math.max(140, Math.round(text.width) + 24);
    const height = 24;
    const x = Math.round((BOARD_WIDTH - width) / 2);
    const y = BOARD_HEIGHT - 44;
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
    });
    text.setPosition(BOARD_WIDTH / 2, y + height / 2);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
      box.clear();
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    if (this.mode === "home") {
      this.shell.setChip("level", "HOME");
      this.shell.setChip("score", "\u2013");
      this.shell.setChip("target", "\u2013");
      this.shell.setChip("lives", heartString(3, 3));
      this.shell.setChip("combo", "\u2013");
      this.shell.setChip(
        "best",
        String(Math.max(this.session.bestScore, this.session.targetBestScore)),
      );
      return;
    }
    if (this.mode === "target" && this.target) {
      const run = this.target.run;
      this.shell.setChip("level", "RUN");
      this.shell.setChip("score", String(run.score));
      this.shell.setChip("target", String(run.target));
      this.shell.setChip("lives", heartString(run.lives, this.target.settings.lives));
      this.shell.setChip("combo", run.combo >= 2 ? `\u00d7${run.combo}` : "\u2013");
      this.shell.setChip("best", String(this.session.targetBestScore));
      return;
    }
    const run = this.session.run;
    this.shell.setChip(
      "level",
      this.session.levelIndex <= CAMPAIGN_LEVELS
        ? `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`
        : `${this.session.levelIndex}+`,
    );
    this.shell.setChip("score", String(run.score));
    this.shell.setChip("target", String(run.target));
    this.shell.setChip("lives", heartString(run.lives, this.session.maxLives));
    this.shell.setChip("combo", run.combo >= 2 ? `\u00d7${run.combo}` : "\u2013");
    this.shell.setChip("best", String(this.session.bestScore));
  }

  private handleTargetResult(): void {
    const target = this.target;
    if (!target || target.run.status === "playing" || this.resultTimer) return;
    if (this.shell.isDialogOpen("result")) return;
    const won = target.run.status === "cleared";
    const cheated = target.cheated || this.session.anyCheat();
    this.session.recordTargetRun(target.run.score, won, target.run.elapsed, cheated);
    if (won) {
      this.sfx.win();
      this.celebrate();
    }
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(won ? 700 : 350, () => {
      this.resultTimer = null;
      if (this.target !== target || target.run.status === "playing") return;
      const bestTime = this.session.targetBestTime;
      this.shell.showDialog("result", {
        title: won ? "Target Reached!" : "Out of Lives",
        outcome: won ? "win" : "lose",
        body: `Score ${target.run.score}/${target.run.target} \u00b7 Time ${formatTime(target.run.elapsed)} \u00b7 Best ${this.session.targetBestScore}${
          bestTime !== null ? ` \u00b7 Best time ${formatTime(bestTime)}` : ""
        }${cheated ? " \u00b7 Cheat run, not saved." : ""}`,
        actions: [
          { label: "Play Again", variant: "primary", onClick: () => this.startTargetRun() },
          { label: "Home", onClick: () => this.showHome() },
        ],
      });
    });
  }

  private celebrate(): void {
    if (this.reduceMotion) return;
    const colors = [VGA.red, VGA.yellow, VGA.lime, VGA.cyan, VGA.magenta, VGA.white];
    for (let index = 0; index < 32; index += 1) {
      const node = this.add.rectangle(
        Math.round(Math.random() * BOARD_WIDTH),
        Math.round(Math.random() * BOARD_HEIGHT * 0.6),
        4,
        4,
        colors[index % colors.length] ?? VGA.white,
      );
      this.fxLayer?.add(node);
      this.juice.push({
        node,
        vx: Phaser.Math.FloatBetween(-160, 160),
        vy: Phaser.Math.FloatBetween(-260, -40),
        age: 0,
      });
    }
    this.popText(
      BOARD_WIDTH / 2,
      BOARD_HEIGHT / 2 - 40,
      "TARGET REACHED",
      hex(ART.reward),
      24,
    );
  }

  /* ------------------------------- home & settings ---------------------------- */

  private populateHome(): void {
    const layer = this.homeLayer;
    if (!layer) return;
    layer.removeAll(true);

    const panel = this.add.graphics();
    hardShadow(panel, 56, 58, BOARD_WIDTH - 112, 400, 4);
    bevelRect(panel, 54, 56, BOARD_WIDTH - 108, 400, {
      fill: MIX.deepNavy,
      light: VGA.teal,
      dark: VGA.black,
      thickness: 3,
    });
    bevelRect(panel, 62, 64, BOARD_WIDTH - 124, 384, {
      raised: false,
      fill: MIX.night,
      light: MIX.deepTeal,
      dark: VGA.black,
      thickness: 2,
    });

    const title = this.add
      .text(
        BOARD_WIDTH / 2,
        106,
        "FRUIT SLICE",
        pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }),
      )
      .setOrigin(0.5);
    title.setShadow(3, 3, "#000000", 0, true, true);
    const subtitle = this.add
      .text(
        BOARD_WIDTH / 2,
        138,
        "TARGET RUN",
        pixelTextStyle(16, hex(VGA.cyan), { family: "display", bold: true }),
      )
      .setOrigin(0.5);
    const best = this.add
      .text(
        BOARD_WIDTH / 2,
        168,
        `BEST ${this.session.targetBestScore}  \u00b7  TIME ${
          this.session.targetBestTime !== null
            ? formatTime(this.session.targetBestTime)
            : "--:--"
        }`,
        pixelTextStyle(12, hex(VGA.silver)),
      )
      .setOrigin(0.5);

    const config = this.add
      .text(
        BOARD_WIDTH / 2,
        188,
        `TARGET ${this.session.targetSettings.target}  \u00b7  LIVES ${this.session.targetSettings.lives}`,
        pixelTextStyle(12, hex(VGA.yellow)),
      )
      .setOrigin(0.5);

    const buttons = [
      this.homeButton(BOARD_WIDTH / 2, 214, "PLAY TARGET RUN", () => this.startTargetRun()),
      this.homeButton(
        BOARD_WIDTH / 2,
        256,
        `CAMPAIGN \u00b7 LEVEL ${this.session.levelIndex}`,
        () => this.startCampaign(),
      ),
      this.homeButton(BOARD_WIDTH / 2, 298, "SETTINGS", () => this.openSettings()),
      this.homeButton(BOARD_WIDTH / 2, 340, "HOW TO PLAY", () => this.hooks.onHelp()),
    ];
    const footer = this.add
      .text(
        BOARD_WIDTH / 2,
        392,
        "HOLD LEFT BUTTON AND SLICE",
        pixelTextStyle(12, hex(MIX.silverLight)),
      )
      .setOrigin(0.5);

    layer.add([panel, title, subtitle, best, config, ...buttons, footer]);
  }

  private homeButton(
    x: number,
    y: number,
    label: string,
    onClick: () => void,
  ): Phaser.GameObjects.Container {
    const width = 260;
    const height = 32;
    const box = this.add.graphics();
    hardShadow(box, -width / 2 + 2, -height / 2 + 2, width, height, 2);
    bevelRect(box, -width / 2, -height / 2, width, height, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
    });
    const text = this.add
      .text(0, 0, label, pixelTextStyle(14, hex(VGA.black), { family: "display", bold: true }))
      .setOrigin(0.5);
    const hit = this.add
      .zone(0, 0, width, height)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", onClick);
    return this.add.container(x, y, [box, text, hit]);
  }

  private openSettings(): void {
    const settings = this.session.targetSettings;
    const cycle = <T,>(values: readonly T[], current: T): T => {
      const index = values.indexOf(current);
      return values[(index + 1) % values.length] ?? current;
    };
    const button = (label: string, value: string, onClick: () => void): HTMLElement =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            onClick();
            this.openSettings();
          },
        },
        `${label}: ${value}`,
      );

    const body = h(
      "div",
      {},
      h(
        "div",
        { class: "shell-overlay-actions" },
        button("Target score", String(settings.target), () =>
          this.session.setTargetSettings({ target: cycle(TARGET_SCORES, settings.target) }),
        ),
        button("Lives", String(settings.lives), () =>
          this.session.setTargetSettings({ lives: cycle(LIFE_COUNTS, settings.lives) }),
        ),
        button("Sound", settings.sound ? "ON" : "OFF", () =>
          this.session.setTargetSettings({ sound: !settings.sound }),
        ),
        button("Reduced motion", settings.reducedMotion ? "ON" : "OFF", () =>
          this.session.setTargetSettings({ reducedMotion: !settings.reducedMotion }),
        ),
        button("Blade color", settings.bladeColor, () =>
          this.session.setTargetSettings({
            bladeColor: cycle(BLADE_COLORS, settings.bladeColor),
          }),
        ),
      ),
      h("p", {
        class: "shell-cheat-note",
        text: "Target score and lives apply to the next run. Settings are saved locally.",
      }),
    );

    this.shell.showDialog("settings", {
      title: "Target Run Settings",
      body,
      actions: [{ label: "Done", variant: "primary" }],
    });
    this.applyTargetSettings();
    this.time.delayedCall(0, () => this.populateHome());
  }

  private applyTargetSettings(): void {
    const settings = this.session.targetSettings;
    this.reduceMotion = settings.reducedMotion || prefersReducedMotion();
    this.bladeColor = bladeColorValue(settings.bladeColor);
  }

  private soundEnabled(): boolean {
    return this.session.targetSettings.sound && settingsStore.getState().sound;
  }

  private canvasCursor(hide: boolean): void {
    const canvas = this.game.canvas;
    if (canvas) canvas.style.cursor = hide ? "none" : "default";
  }

  private updateProgress(): void {
    const graphics = this.progressGfx;
    const visible = this.mode === "target" && this.target !== null;
    this.progressText?.setVisible(visible);
    this.timerText?.setVisible(visible);
    this.readyText?.setVisible(visible && (this.target?.readyT ?? 0) > 0);
    if (!graphics) return;
    graphics.clear();
    if (!visible || !this.target) return;

    const run = this.target.run;
    const x = 18;
    const y = 16;
    const width = BOARD_WIDTH - 36;
    const height = 12;
    pixelRect(graphics, x, y, width, height, MIX.deepNavy);
    pixelRect(graphics, x, y, width, 1, VGA.teal);
    pixelRect(graphics, x, y + height - 1, width, 1, VGA.black);
    const ratio = clamp(run.score / Math.max(1, run.target), 0, 1);
    const fill = Math.round((width - 4) * ratio);
    const color = ratio >= 0.8 ? ART.reward : ratio >= 0.45 ? VGA.yellow : this.bladeColor;
    if (fill > 0) pixelRect(graphics, x + 2, y + 2, fill, height - 4, color);
    for (let step = 1; step < 4; step += 1) {
      pixelRect(graphics, x + Math.round((width * step) / 4), y + 1, 1, height - 2, VGA.black);
    }
    this.progressText?.setText(`${run.score} / ${run.target}`);
    this.timerText?.setText(formatTime(run.elapsed));
    if (this.readyText && this.target.readyT > 0) {
      this.readyText.setText(this.target.readyT > 0.3 ? "READY" : "SLICE!");
    }
  }

  private handleResult(result: LevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.run.status === "playing") return;
      const won = result.won;
      const title = won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Level 100 Clear!"
          : "Level Clear!"
        : "Level Failed";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.campaignComplete
          ? " Campaign complete! Endless levels 101+ are open."
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won) {
        actions.push({
          label: `Next Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry Level", variant: "primary", onClick: () => this.restartLevel() });
      }
      actions.push({ label: "Home", onClick: () => this.showHome() });
      this.shell.showDialog("result", {
        title,
        body: `${levelLabel(result.level)} \u00b7 ${this.session.run.reason} \u00b7 Score ${result.score}/${result.target}. Best ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}

function heartString(lives: number, max: number): string {
  const full = Math.max(0, Math.min(lives, max));
  return "\u2665".repeat(full) + "\u2661".repeat(Math.max(0, max - full));
}

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(rest).padStart(2, "0")}`;
}

function bladeColorValue(color: BladeColor): number {
  switch (color) {
    case "lime":
      return VGA.lime;
    case "magenta":
      return VGA.magenta;
    case "amber":
      return VGA.yellow;
    case "white":
      return VGA.white;
    default:
      return VGA.cyan;
  }
}
