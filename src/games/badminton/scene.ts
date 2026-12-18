/*
 * Phaser view for Badminton. All rules and match state live in
 * logic.ts/session.ts; this file draws the court, players, shuttle and
 * effects with the shared pixel kit, and turns keyboard, pointer and
 * touch-pad input into session input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CX0,
  CX1,
  CY0,
  CY1,
  H,
  NET_Y,
  SHOTS,
  SSL,
  SX0,
  SX1,
  W,
  clamp,
  predictLanding,
  type Seat,
  type ShotType,
  type Shuttle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BadmintonSession,
  type BadmintonMatchResult,
  type CheatKey,
  type InputState,
  type MatchState,
} from "./session";

const PAL = cartridge("badminton");

/* -------------------------------- VGA roles -------------------------------- */

const DESK = VGA.teal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const FIELD = PAL.field;
const FIELD_DEEP = PAL.fieldDeep;
const LINE = PAL.surface;
const NET = PAL.prop;
const NET_LIGHT = MIX.silverLight;
const ME = PAL.accent;
const ME_DARK = VGA.olive;
const FOE = PAL.rival;
const FOE_DARK = VGA.teal;
const REWARD = PAL.reward;
const DANGER = PAL.danger;
const SHADOW = MIX.deepGray;

const HUD_INTERVAL_MS = 100;
const APRON_KEY = "badminton-apron";

/* The court window: title bar, score strip, court apron, status strip. */
const FIELD_X = 8;
const FIELD_Y = 56;
const FIELD_W = W - 16;
const FIELD_H = 728;
const STATUS_Y = 786;

/* -------------------------------- sprites --------------------------------- */

/** 8x8 title-bar icon: a racket with a shuttle dot. */
const WINDOW_ICON = [
  "..WWWW..",
  ".W....W.",
  "W..YY..W",
  "W..YY..W",
  ".W....W.",
  "..WWWW..",
  "....WW..",
  "....WW..",
] as const;

/** 13x13 top-down player, stamped at 2x: head, shoulders and a racket arm. */
const PLAYER_ROWS = [
  "....KKKKK....",
  "...KBBBBBK...",
  "..KBBBBBBBK..",
  "..KBWWWWWBK..",
  "..KBWWWWWBK..",
  "..KBBBBBBBK..",
  ".KKBBBBBBBKK.",
  "KBBBBBBBBBBBK",
  "KBBBBBBBBBBBK",
  ".KBBBBBBBBBK.",
  "..KBBBBBBBK..",
  "..KKBBBBBKK..",
  "....KKKKK....",
] as const;

/** Shuttlecock: feather fan trailing a yellow cork, stamped at 2x. */
const SHUTTLE_CORK_DOWN = [
  ".W.W.W.",
  "WWWWWWW",
  ".WWWWW.",
  "..WWW..",
  "...W...",
  "..YYY..",
  "..YKY..",
] as const;
const SHUTTLE_CORK_UP = [...SHUTTLE_CORK_DOWN].reverse();

/* ------------------------------- interfaces -------------------------------- */

type EffectKind = "ring" | "spark" | "label" | "text";

interface Effect {
  kind: EffectKind;
  start: number;
  dur: number;
  col: number;
  x?: number;
  y?: number;
  text?: string;
}

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface LandingCache {
  shuttle: Shuttle | null;
  x: number;
  y: number;
  landing: { x: number; y: number; in: boolean } | null;
}

interface PointerTrack {
  id: number;
  sx: number;
  sy: number;
  px: number;
  py: number;
  t: number;
  moved: number;
  mouse: boolean;
  smash: boolean;
}

export interface BadmintonSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* ------------------------------- palette reads ----------------------------- */

/** Shot identity stays inside the VGA set: cyan clear, yellow drop, red smash. */
function shotTone(type: ShotType): number {
  switch (type) {
    case "smash":
      return VGA.red;
    case "drop":
      return VGA.yellow;
    case "serve":
      return VGA.lime;
    default:
      return VGA.cyan;
  }
}

/** Stepped trail colours: light at the shuttle, dark at the tail. */
function trailSteps(base: number): readonly [number, number, number] {
  switch (base) {
    case VGA.red:
      return [VGA.red, VGA.maroon, MIX.deepMaroon];
    case VGA.cyan:
      return [VGA.cyan, VGA.teal, MIX.deepTeal];
    case VGA.yellow:
      return [VGA.yellow, VGA.olive, MIX.brown];
    case VGA.lime:
      return [VGA.lime, VGA.green, MIX.deepGreen];
    default:
      return [VGA.silver, VGA.gray, MIX.inkMuted];
  }
}

function levelTag(index: number, endless: boolean): string {
  return endless ? `E${index}` : `L${index}/${CAMPAIGN_LEVELS}`;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

export class BadmintonScene extends Phaser.Scene {
  readonly session: BadmintonSession;

  private readonly shell: GameShell;
  private readonly hooks: BadmintonSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private apron: Phaser.GameObjects.TileSprite | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private netG: Phaser.GameObjects.Graphics | null = null;
  private landingG: Phaser.GameObjects.Graphics | null = null;
  private playerG: Phaser.GameObjects.Graphics | null = null;
  private shuttleG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private effectTexts: Phaser.GameObjects.Text[] = [];
  private hintText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleHint: Phaser.GameObjects.Text | null = null;
  private scoreTexts: Array<Phaser.GameObjects.Text | null> = [null, null];
  private centerText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private serveText: Phaser.GameObjects.Text | null = null;
  private staticKey = "";

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false, left: false, right: false };
  private padVisible = false;
  private reduceMotion = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private lastSwingSeq: number[] = [0, 0];
  private swingAnim: Array<{ type: ShotType; start: number } | null> = [null, null];
  private lastRally = -1;
  private lastEventSeq = 0;
  private trail: Array<{ x: number; y: number; col: number }> = [];
  private effects: Effect[] = [];
  private shakeUntil = 0;
  private netWobbleAt = -1000;
  private landingCache: LandingCache = { shuttle: null, x: 0, y: 0, landing: null };
  private pointerTrack: PointerTrack | null = null;

  constructor(shell: GameShell, hooks: BadmintonSceneHooks) {
    super("badminton");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BadmintonSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.staticKey = "";
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.apron = this.makeApron();
    this.netG = this.add.graphics();
    this.landingG = this.add.graphics();
    this.playerG = this.add.graphics();
    this.shuttleG = this.add.graphics();
    this.fxG = this.add.graphics();

    const layers: Phaser.GameObjects.GameObject[] = [];
    if (this.apron) layers.push(this.apron);
    if (this.courtG) layers.push(this.courtG);
    if (this.netG) layers.push(this.netG);
    if (this.landingG) layers.push(this.landingG);
    if (this.playerG) layers.push(this.playerG);
    if (this.shuttleG) layers.push(this.shuttleG);
    if (this.fxG) layers.push(this.fxG);
    this.world.add(layers);

    this.titleText = this.add
      .text(28, 14, "BADMINTON.EXE", pixelTextStyle(16, hex(PAPER), { family: "display" }))
      .setOrigin(0, 0.5);
    this.titleHint = this.add
      .text(466, 14, "H HELP \u00b7 C CHEATS \u00b7 B PAD", pixelTextStyle(12, hex(NET_LIGHT)))
      .setOrigin(1, 0.5);
    const scoreMe = this.add
      .text(70, 40, "YOU 0", pixelTextStyle(14, hex(TITLE), { bold: true }))
      .setOrigin(0.5);
    const scoreFoe = this.add
      .text(410, 40, "BOT 0", pixelTextStyle(14, hex(TITLE), { bold: true }))
      .setOrigin(0.5);
    this.scoreTexts = [scoreMe, scoreFoe];
    this.centerText = this.add
      .text(240, 40, "L1/100 \u00b7 SERVE", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.captionText = this.add
      .text(16, 800, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5);
    this.noteText = this.add
      .text(16, 818, "", pixelTextStyle(12, hex(MIX.inkMuted)))
      .setOrigin(0, 0.5);
    this.serveText = this.add
      .text(0, 0, "SERVE", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 4, y: 1 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 6, y: 2 },
      })
      .setOrigin(0.5, 1);

    for (let index = 0; index < 8; index += 1) {
      const text = this.add
        .text(0, 0, "", pixelTextStyle(16, hex(PAPER), { bold: true }))
        .setOrigin(0.5)
        .setVisible(false);
      this.effectTexts.push(text);
    }

    this.world.add([
      this.titleText,
      this.titleHint,
      scoreMe,
      scoreFoe,
      this.centerText,
      this.captionText,
      this.noteText,
      this.serveText,
      this.hintText,
      ...this.effectTexts,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.reduceMotion =
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.clockMs += delta;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.inputState());
    this.watch();
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hint();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatPoint(): void {
    this.session.cheatPoint();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.updateHud();
  }

  private resetView(): void {
    this.lastSwingSeq = [this.session.state.players[0].sw, this.session.state.players[1].sw];
    this.lastEventSeq = this.session.state.ev.seq;
    this.lastRally = -1;
    this.swingAnim = [null, null];
    this.trail = [];
    this.effects = [];
    this.landingCache = { shuttle: null, x: 0, y: 0, landing: null };
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private pointerType(pointer: Phaser.Input.Pointer): string {
    return (pointer as unknown as { pointerType?: string }).pointerType ?? "mouse";
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > W || y < 0 || y > H) return;
    const mouse = this.pointerType(pointer) === "mouse";
    const smash = pointer.rightButtonDown();
    const target = this.session.meTarget;
    this.pointerTrack = {
      id: pointer.id,
      sx: x,
      sy: y,
      px: target.x,
      py: target.y,
      t: this.clockMs,
      moved: 0,
      mouse,
      smash,
    };
    if (mouse && !smash) this.session.moveTo(x, y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    const track = this.pointerTrack;
    if (this.pointerType(pointer) === "mouse" && (!track || track.id === pointer.id)) {
      this.session.moveTo(x, y);
    }
    if (track && track.id === pointer.id) {
      const dx = x - track.sx;
      const dy = y - track.sy;
      track.moved = Math.max(track.moved, Math.hypot(dx, dy));
      if (!track.mouse) this.session.moveTo(track.px + dx * 1.35, track.py + dy * 1.35);
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const track = this.pointerTrack;
    if (!track || track.id !== pointer.id) return;
    this.pointerTrack = null;
    if (track.smash) {
      this.actSwing("smash");
      return;
    }
    if (this.clockMs - track.t < 230 && track.moved < 12) this.actSwing("auto");
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const directions: Record<string, keyof typeof this.keys> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) {
      event.preventDefault();
      this.keys[direction] = true;
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
      case "KeyJ":
        event.preventDefault();
        this.actSwing("auto");
        break;
      case "KeyQ":
        event.preventDefault();
        this.actSwing("clear");
        break;
      case "KeyE":
        event.preventDefault();
        this.actSwing("drop");
        break;
      case "KeyX":
        event.preventDefault();
        this.actSwing("smash");
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const directions: Record<string, keyof typeof this.keys> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) this.keys[direction] = false;
  }

  private inputState(): InputState {
    return {
      up: this.keys.up || this.shell.isControlDown(0, "up"),
      down: this.keys.down || this.shell.isControlDown(0, "down"),
      left: this.keys.left || this.shell.isControlDown(0, "left"),
      right: this.keys.right || this.shell.isControlDown(0, "right"),
    };
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hit")) this.actSwing("auto");
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private actSwing(shot: "auto" | "clear" | "drop" | "smash"): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.swing(shot);
    this.updateHud();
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

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(140, height * 0.22) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  /**
   * Apron dither as a cached repeating texture. The graphics fallback keeps
   * the scene working where textures are unavailable (unit tests).
   */
  private makeApron(): Phaser.GameObjects.TileSprite | null {
    const factory = this.add as unknown as {
      tileSprite?: (
        x: number,
        y: number,
        width: number,
        height: number,
        texture: string,
      ) => Phaser.GameObjects.TileSprite;
    };
    if (typeof factory.tileSprite !== "function" || !this.textures) return null;
    const key = patternTexture(this, APRON_KEY, FIELD_DEEP, FIELD, DITHER.check25, 4);
    return factory.tileSprite(FIELD_X, FIELD_Y, FIELD_W, FIELD_H, key).setOrigin(0, 0);
  }

  private render(): void {
    const state = this.session.state;
    if (this.world) {
      const remaining = this.shakeUntil - this.clockMs;
      if (remaining > 0 && !this.reduceMotion) {
        const amount = 3 * (remaining / 150);
        this.world.setPosition(
          Math.round(this.metrics.originX + Math.sin(this.clockMs / 18) * amount),
          Math.round(this.metrics.originY + Math.cos(this.clockMs / 14) * amount),
        );
      } else {
        this.world.setPosition(Math.round(this.metrics.originX), Math.round(this.metrics.originY));
      }
    }
    this.drawCourt();
    this.drawNet();
    this.drawLanding(state);
    this.drawPlayers(state);
    this.drawShuttle(state);
    this.drawEffects();
    this.drawHint(state);
    this.syncReadouts(state);
  }

  private tx(x: number): number {
    return this.session.flip ? W - x : x;
  }

  private ty(y: number): number {
    return this.session.flip ? H - y : y;
  }

  private ta(angle: number): number {
    return this.session.flip ? angle + Math.PI : angle;
  }

  /* ------------------------------ static court --------------------------- */

  private drawCourt(): void {
    const g = this.courtG;
    if (!g || this.staticKey === "court") return;
    this.staticKey = "court";
    g.clear();

    /* OS window with a navy title bar and toolbar strip. */
    bevelRect(g, 0, 0, W, H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, 4, 4, W - 8, 20, TITLE);
    pixelRect(g, 4, 24, W - 8, 2, TITLE_DEEP);
    stampSprite(g, WINDOW_ICON, { W: PAPER, Y: PAL.accent }, 14, 14, 1);
    pixelRect(g, 4, 26, W - 8, 28, CHROME);
    pixelRect(g, 4, 52, W - 8, 2, CHROME_DARK);

    const wellInk = { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 };
    wellRect(g, 8, 30, 124, 20, PAPER, wellInk);
    wellRect(g, 140, 30, 200, 20, PAPER, wellInk);
    wellRect(g, 348, 30, 124, 20, PAPER, wellInk);

    /* Court apron: cached dither texture in play, flat dither fallback elsewhere. */
    if (!this.apron) {
      ditherFill(g, FIELD_X, FIELD_Y, FIELD_W, FIELD_H, FIELD_DEEP, FIELD, DITHER.check25, 4);
    }
    bevelRect(g, 6, 54, W - 12, 732, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
      raised: false,
    });

    /* Court surface. */
    pixelRect(g, CX0, CY0, CX1 - CX0, CY1 - CY0, FIELD);

    /* Court lines: doubles rectangle, singles sidelines, service lines. */
    const line = LINE;
    pixelLine(g, CX0, CY0, CX1, CY0, line, 2);
    pixelLine(g, CX0, CY1, CX1, CY1, line, 2);
    pixelLine(g, CX0, CY0, CX0, CY1, line, 2);
    pixelLine(g, CX1, CY0, CX1, CY1, line, 2);
    pixelLine(g, SX0, CY0, SX0, CY1, line, 2);
    pixelLine(g, SX1, CY0, SX1, CY1, line, 2);
    pixelLine(g, CX0, NET_Y - SSL, CX1, NET_Y - SSL, line, 2);
    pixelLine(g, CX0, NET_Y + SSL, CX1, NET_Y + SSL, line, 2);
    pixelLine(g, CX0, CY0 + 38, CX1, CY0 + 38, line, 2);
    pixelLine(g, CX0, CY1 - 38, CX1, CY1 - 38, line, 2);
    pixelLine(g, 240, CY0, 240, NET_Y - SSL, line, 2);
    pixelLine(g, 240, NET_Y + SSL, 240, CY1, line, 2);

    /* Net shadow on the court floor. */
    ditherFill(g, CX0 - 10, NET_Y + 8, CX1 - CX0 + 20, 8, FIELD, FIELD_DEEP, DITHER.check50, 2);

    /* Status strip with a sunken caption well. */
    pixelRect(g, 4, STATUS_Y, W - 8, H - STATUS_Y - 4, CHROME);
    pixelRect(g, 4, STATUS_Y, W - 8, 2, CHROME_DARK);
    wellRect(g, 8, STATUS_Y + 4, W - 16, 42, PAPER, wellInk);
  }

  /* --------------------------------- net --------------------------------- */

  private drawNet(): void {
    const g = this.netG;
    if (!g) return;
    g.clear();
    const age = this.clockMs - this.netWobbleAt;
    const raw = !this.reduceMotion && age < 350 ? Math.sin(age / 28) * 5 * (1 - age / 350) : 0;
    const wobble = Math.round(raw / 2) * 2;
    const left = CX0 - 10;
    const right = CX1 + 10;

    /* Posts standing on the court edge. */
    pixelRect(g, left - 3, NET_Y - 13, 6, 26, INK);
    pixelRect(g, left - 3, NET_Y - 13, 2, 26, NET_LIGHT);
    pixelRect(g, left - 4, NET_Y + 11, 8, 4, INK);
    pixelRect(g, right - 3, NET_Y - 13, 6, 26, INK);
    pixelRect(g, right - 3, NET_Y - 13, 2, 26, NET_LIGHT);
    pixelRect(g, right - 4, NET_Y + 11, 8, 4, INK);

    /* Broken block column mesh with the tape rail over it. */
    for (let x = left + 4; x < right - 4; x += 12) {
      const t = (x - left) / (right - left);
      const off = Math.round((Math.sin(t * Math.PI) * wobble) / 2) * 2;
      const h = 8 + (Math.floor(x / 12) % 3) * 2;
      const top = NET_Y - Math.round(h / 2) + off;
      pixelRect(g, x, top, 8, h, NET);
      pixelRect(g, x, top, 8, 2, NET_LIGHT);
      pixelRect(g, x, NET_Y - 1 + off, 8, 2, PAPER);
    }
  }

  /* -------------------------------- players ------------------------------ */

  private drawPlayers(state: MatchState): void {
    const g = this.playerG;
    if (!g) return;
    g.clear();
    for (const index of [1, 0] as const) {
      this.drawPlayer(g, state, index);
    }
  }

  private drawPlayer(
    g: Phaser.GameObjects.Graphics,
    state: MatchState,
    index: Seat,
  ): void {
    const player = state.players[index];
    const isMe = index === 0;
    const body = isMe ? ME : FOE;
    const dark = isMe ? ME_DARK : FOE_DARK;
    const x = Math.round(this.tx(player.x));
    const y = Math.round(this.ty(player.y));
    const side = state.sides[index];
    const facing = this.ta(side === "B" ? -Math.PI / 2 : Math.PI / 2);

    /* Serve marker: stepped ring plus a shape arrow, labelled with text. */
    if (state.phase === "serve" && state.server === index) {
      const pulse = this.reduceMotion || Math.floor(this.clockMs / 220) % 2 === 0 ? 22 : 24;
      pixelEllipseOutline(g, x, y, pulse, pulse, body, 2);
      pixelRect(g, x - 4, y - 40, 9, 2, body);
      pixelRect(g, x - 3, y - 38, 7, 2, body);
      pixelRect(g, x - 2, y - 36, 5, 2, body);
      pixelRect(g, x - 1, y - 34, 3, 2, body);
    }

    const bob = player.moving ? Math.round(Math.sin(this.clockMs / 85) * 2) : 0;
    let angle = facing + 0.55;
    let trailArc: { from: number; to: number; col: number } | null = null;
    const anim = this.swingAnim[index];
    if (anim) {
      const profile = SHOTS[anim.type];
      const t = (this.clockMs - anim.start) / profile.dur;
      if (t < 1.35) {
        const eased = 1 - Math.pow(1 - Math.min(1, t), 3);
        angle = facing + profile.a0 + (profile.a1 - profile.a0) * eased;
        if (t < 1) trailArc = { from: facing + profile.a0, to: angle, col: shotTone(anim.type) };
      } else {
        this.swingAnim[index] = null;
      }
    }

    pixelEllipse(g, x + 2, y + 4, 12, 5, SHADOW);
    if (trailArc) this.drawSwingArc(g, x, y + bob, trailArc.from, trailArc.to, trailArc.col);
    if (isMe) {
      this.drawMineBrackets(g, x, y, body);
    } else {
      pixelLine(g, x - 8, y + 18, x, y + 22, dark, 2);
      pixelLine(g, x, y + 22, x + 8, y + 18, dark, 2);
    }

    const rx = Math.cos(angle);
    const ry = Math.sin(angle);
    pixelLine(g, x + rx * 10, y + bob + ry * 10, x + rx * 24, y + bob + ry * 24, dark, 3);
    pixelEllipseOutline(g, x + rx * 30, y + bob + ry * 30, 8, 6, dark, 2);
    stampSprite(g, PLAYER_ROWS, { K: dark, B: body, W: PAPER }, x, y + bob, 2);
  }

  /** Swing silhouette as dashed stepped pixels along the arc. */
  private drawSwingArc(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    a0: number,
    a1: number,
    color: number,
  ): void {
    const steps = 9;
    const span = a1 - a0;
    for (let i = 0; i <= steps; i += 1) {
      if (i % 2 === 1) continue;
      const a = a0 + (span * i) / steps;
      pixelRect(g, px + Math.cos(a) * 26 - 1, py + Math.sin(a) * 26 - 1, 3, 3, color);
    }
  }

  /** Corner brackets mark the seat this client controls. */
  private drawMineBrackets(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    color: number,
  ): void {
    const r = 18;
    const arm = 5;
    for (const [dx, dy, sx, sy] of [
      [-r, -r, 1, 1],
      [r, -r, -1, 1],
      [-r, r, 1, -1],
      [r, r, -1, -1],
    ] as const) {
      const x = px + dx;
      const y = py + dy;
      pixelLine(g, x, y, x + arm * sx, y, color, 2);
      pixelLine(g, x, y, x, y + arm * sy, color, 2);
    }
  }

  /* -------------------------------- shuttle ------------------------------ */

  private drawShuttle(state: MatchState): void {
    const g = this.shuttleG;
    if (!g) return;
    g.clear();
    const shuttle = state.shuttle;
    let x = 0;
    let y = 0;
    let z = 0;
    let vy = 0;
    let vz = 0;
    if (shuttle && shuttle.live) {
      ({ x, y, z, vy, vz } = shuttle);
    } else if (state.phase === "serve") {
      const player = state.players[state.server];
      const dir = state.sides[state.server] === "B" ? -1 : 1;
      x = player.x;
      y = player.y + dir * 20;
      z = 40;
      vy = dir * 10;
      vz = 0;
    } else {
      return;
    }

    const flip = this.session.flip;
    const gx = Math.round(this.tx(x));
    const gy = Math.round(this.ty(y));
    const heightFade = clamp(1 - z / 520, 0.25, 1);
    pixelEllipse(
      g,
      gx,
      gy,
      Math.max(2, Math.round(7 * heightFade + 2)),
      Math.max(1, Math.round(3.5 * heightFade + 1)),
      SHADOW,
    );

    const sx = gx;
    const sy = Math.round(gy - z * 0.5);
    const svy = (flip ? -vy : vy) - vz * 0.5;

    if (shuttle && shuttle.live) {
      const col = shotTone(state.players[shuttle.last].swType);
      this.trail.push({ x: sx, y: sy, col });
      if (this.trail.length > 14) this.trail.shift();
      for (let index = 0; index < this.trail.length; index += 1) {
        const entry = this.trail[index];
        if (!entry) continue;
        const k = (index + 1) / this.trail.length;
        const size = 2 + Math.round(k * 3);
        const step = k > 0.66 ? 0 : k > 0.33 ? 1 : 2;
        const steps = trailSteps(entry.col);
        pixelRect(
          g,
          Math.round(entry.x - size / 2),
          Math.round(entry.y - size / 2),
          size,
          size,
          steps[step] ?? VGA.gray,
        );
      }
    }

    const rows = svy < 0 ? SHUTTLE_CORK_UP : SHUTTLE_CORK_DOWN;
    stampSprite(g, rows, { W: PAPER, Y: PAL.accent, K: INK }, sx, sy, 2);
  }

  /* -------------------------------- landing ------------------------------ */

  private drawLanding(state: MatchState): void {
    const g = this.landingG;
    if (!g) return;
    g.clear();
    const shuttle = state.shuttle;
    if (!shuttle || !shuttle.live) {
      this.landingCache = { shuttle: null, x: 0, y: 0, landing: null };
      return;
    }
    const cache = this.landingCache;
    let landing =
      cache.shuttle === shuttle && Math.abs(cache.x - shuttle.x) < 2 && Math.abs(cache.y - shuttle.y) < 2
        ? cache.landing
        : undefined;
    if (landing === undefined) {
      const topIndex: Seat = state.sides[0] === "T" ? 0 : 1;
      landing = predictLanding(shuttle, topIndex, this.session.gravity, this.session.drag);
      this.landingCache = { shuttle, x: shuttle.x, y: shuttle.y, landing };
    }
    if (!landing) return;
    const x = Math.round(this.tx(landing.x));
    const y = Math.round(this.ty(landing.y));
    const col = landing.in ? REWARD : DANGER;

    /* Dashed approach line as discrete dots. */
    const x0 = Math.round(this.tx(shuttle.x));
    const y0 = Math.round(this.ty(shuttle.y) - shuttle.z * 0.5);
    const length = Math.hypot(x - x0, y - y0);
    const dots = Math.floor(length / 10);
    for (let index = 0; index < dots; index += 1) {
      if (index % 2 === 1) continue;
      const t = dots <= 1 ? 1 : index / (dots - 1);
      pixelRect(g, Math.round(x0 + (x - x0) * t), Math.round(y0 + (y - y0) * t), 2, 2, col);
    }

    const pulse = this.reduceMotion || Math.floor(this.clockMs / 180) % 2 === 0 ? 15 : 17;
    pixelEllipseOutline(g, x, y, pulse, pulse, col, 2);
    if (landing.in) {
      pixelLine(g, x - 7, y, x + 7, y, col, 2);
      pixelLine(g, x, y - 7, x, y + 7, col, 2);
      pixelRect(g, x - 1, y - 1, 3, 3, col);
    } else {
      pixelLine(g, x - 6, y - 6, x + 6, y + 6, col, 2);
      pixelLine(g, x + 6, y - 6, x - 6, y + 6, col, 2);
    }
  }

  /* -------------------------------- effects ------------------------------ */

  private drawEffects(): void {
    this.effects = this.effects.filter((effect) => this.clockMs - effect.start < effect.dur);
    const g = this.fxG;
    if (g) g.clear();
    const texts: Effect[] = [];
    for (const effect of this.effects) {
      const t = (this.clockMs - effect.start) / effect.dur;
      if (effect.kind === "ring" && g) {
        const radius = 6 + Math.round(t * 15) * 2;
        const col = t < 0.34 ? effect.col : t < 0.67 ? VGA.silver : VGA.gray;
        pixelEllipseOutline(g, this.tx(effect.x ?? 0), this.ty(effect.y ?? 0), radius, radius, col, 2);
      } else if (effect.kind === "spark" && g) {
        const x = Math.round(this.tx(effect.x ?? 0));
        const y = Math.round(this.ty(effect.y ?? 0));
        const phase = Math.floor(t * 3);
        for (let ray = 0; ray < 8; ray += 1) {
          const angle = (ray / 8) * Math.PI * 2;
          const inner = 14 + phase * 6;
          pixelLine(
            g,
            Math.round(x + Math.cos(angle) * inner),
            Math.round(y + Math.sin(angle) * inner),
            Math.round(x + Math.cos(angle) * (inner + 8)),
            Math.round(y + Math.sin(angle) * (inner + 8)),
            effect.col,
            2,
          );
        }
      } else if (effect.kind === "label" || effect.kind === "text") {
        texts.push(effect);
      }
    }
    for (let index = 0; index < this.effectTexts.length; index += 1) {
      const node = this.effectTexts[index];
      if (!node) continue;
      const effect = texts[index];
      if (!effect) {
        node.setVisible(false);
        continue;
      }
      const t = (this.clockMs - effect.start) / effect.dur;
      const blink =
        this.reduceMotion || t < 0.6 || Math.floor((t - 0.6) / 0.08) % 2 === 0;
      const x = effect.kind === "text" ? W / 2 : this.tx(effect.x ?? 0);
      const y =
        effect.kind === "text"
          ? H * 0.42 - Math.round((t * 10) / 2) * 2
          : this.ty(effect.y ?? 0) - 14 - Math.round((t * 10) / 2) * 2;
      node
        .setVisible(blink)
        .setText(effect.text ?? "")
        .setColor(hex(effect.col))
        .setPosition(Math.round(x), Math.round(y));
    }
  }

  /* --------------------------------- hint -------------------------------- */

  private drawHint(state: MatchState): void {
    const node = this.hintText;
    if (!node) return;
    if (!this.session.hintOn) {
      node.setVisible(false);
      return;
    }
    let text = "";
    if (state.phase === "serve") {
      text = state.server === 0 ? "Hint: serve - hold a direction to aim" : "Hint: watch the serve";
    } else if (state.shuttle && state.shuttle.live) {
      const shot = this.session.suggestedShot;
      const landing = this.landingCache.landing;
      text = `Hint: ${shot.toUpperCase()}${
        landing ? (landing.in ? " - ring is in court" : " - ring is OUT") : ""
      }`;
    } else if (state.phase !== "over") {
      text = "Hint: recover to the centre";
    }
    if (!text) {
      node.setVisible(false);
      return;
    }
    const player = state.players[0];
    node
      .setVisible(true)
      .setText(text)
      .setPosition(
        Math.round(clamp(this.tx(player.x), 150, W - 150)),
        Math.round(Math.min(780, this.ty(player.y) + 44)),
      );
  }

  /* ------------------------------- readouts ------------------------------ */

  private syncReadouts(state: MatchState): void {
    const session = this.session;
    this.scoreTexts[0]?.setText(`YOU ${session.scoreMe}`);
    this.scoreTexts[1]?.setText(`BOT ${session.scoreOpp}`);

    const phase =
      state.phase === "over"
        ? "OVER"
        : state.phase === "serve"
          ? state.server === 0
            ? "YOUR SERVE"
            : "BOT SERVE"
          : state.phase === "point"
            ? "POINT"
            : "RALLY";
    this.centerText?.setText(
      `${levelTag(session.levelIndex, session.endless)} \u00b7 ${
        session.matchPoint ? "MATCH POINT" : phase
      }`,
    );

    const caption = `${levelTag(session.levelIndex, session.endless)} \u00b7 ${
      session.level.name
    } \u00b7 BEST ${session.bestLevel}`;
    this.captionText?.setText(truncate(caption, 58));
    this.noteText?.setText(truncate(session.level.note, 60));

    const serve = this.serveText;
    if (serve) {
      if (state.phase !== "serve") {
        serve.setVisible(false);
      } else {
        const player = state.players[state.server];
        serve
          .setVisible(true)
          .setText(state.server === 0 ? "YOU SERVE" : "BOT SERVES")
          .setPosition(
            Math.round(clamp(this.tx(player.x), 56, W - 56)),
            Math.round(clamp(this.ty(player.y) - 48, 66, H - 66)),
          );
      }
    }
  }

  /* --------------------------------- watch ------------------------------- */

  private watch(): void {
    const state = this.session.state;
    for (const index of [0, 1] as const) {
      const player = state.players[index];
      if (player.sw !== this.lastSwingSeq[index]) {
        this.lastSwingSeq[index] = player.sw;
        this.swingAnim[index] = { type: player.swType, start: this.clockMs };
        if (player.swType === "smash") {
          this.effects.push({
            kind: "spark",
            x: player.x,
            y: player.y,
            start: this.clockMs,
            dur: 260,
            col: shotTone("smash"),
          });
          this.shakeUntil = this.clockMs + 150;
        }
      }
    }
    if (state.rally !== this.lastRally) {
      this.lastRally = state.rally;
      this.trail = [];
    }
    if (state.ev.seq !== this.lastEventSeq) {
      this.lastEventSeq = state.ev.seq;
      const ev = state.ev;
      if (ev.kind === "toss") {
        this.effects.push({
          kind: "text",
          start: this.clockMs,
          dur: 1300,
          text: ev.server === 0 ? "Your serve" : "Bot serves",
          col: ev.server === 0 ? ME : FOE,
        });
      } else if (ev.kind === "point") {
        const col = ev.winner === 0 ? ME : FOE;
        if (ev.cause === "net") this.netWobbleAt = this.clockMs;
        if (ev.x !== undefined && ev.y !== undefined) {
          this.effects.push({
            kind: "ring",
            x: ev.x,
            y: ev.y,
            start: this.clockMs,
            dur: 600,
            col: ev.in ? col : VGA.silver,
          });
          if (!ev.in) {
            this.effects.push({
              kind: "label",
              x: ev.x,
              y: ev.y,
              start: this.clockMs,
              dur: 800,
              text: "OUT",
              col: VGA.silver,
            });
          }
        }
        this.effects.push({
          kind: "text",
          start: this.clockMs,
          dur: 1100,
          text: ev.winner === 0 ? "You +1" : "Bot +1",
          col,
        });
      }
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${session.scoreMe} : ${session.scoreOpp}`);
    this.shell.setChip(
      "server",
      session.state.phase === "over" ? "\u2013" : session.state.server === 0 ? "YOU" : "BOT",
    );
    this.shell.setChip("mp", session.matchPoint ? "MATCH" : "\u2013");
    this.shell.setChip("shot", session.shotSel.toUpperCase());
    this.shell.setChip("best", String(session.bestLevel));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    const state = session.state;
    if (state.phase === "over") return state.winner === 0 ? "You win" : "Bot wins";
    if (state.phase === "rally") return session.hintOn ? "Rally \u00b7 hint" : "Rally";
    if (state.phase === "point") return "Point";
    return state.server === 0 ? "Your serve" : "Bot serves";
  }

  private showResult(result: BadmintonMatchResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Final score ${result.score[0]} : ${result.score[1]} (to ${result.target}, win by ${result.winBy})`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else lines.push(`Level cleared \u2014 next: ${result.level + 1}.`);
      if (result.best) lines.push("New best level reached!");
    } else {
      lines.push("Try this level again.");
    }
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({
        label: "Try again",
        variant: "primary",
        onClick: () => this.restartLevel(),
      });
    }
    this.shell.showDialog("result", {
      title: result.won ? "You win!" : "Bot wins",
      body: lines.join(" "),
      actions,
    });
  }
}
