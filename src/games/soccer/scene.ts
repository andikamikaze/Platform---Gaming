/*
 * Phaser view for Soccer. All rules, physics and bot AI live in
 * logic.ts/session.ts; this file draws the pitch, players, ball and effects
 * with the shared pixel kit, and turns keyboard, pointer and touch-pad input
 * into a HumanInput.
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
  BALL_R,
  BOT,
  CX,
  CY,
  H,
  LEFT,
  PLAYER_R,
  RIGHT,
  TOP,
  W,
  clamp,
  type HumanInput,
  type MatchState,
  type PlayerState,
  type SoccerEvent,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MiniSoccerSession, type SoccerMatchResult } from "./session";

const HUD_INTERVAL_MS = 120;

const PAL = cartridge("soccer");

/* -------------------------------- VGA roles -------------------------------- */

const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const TURF = PAL.field;
const TURF_DEEP = PAL.fieldDeep;
const LINE = PAPER;
const NET = MIX.silverLight;
const NET_DARK = VGA.gray;
const TEAM_A = VGA.blue;
const TEAM_A_DARK = VGA.navy;
const TEAM_A_LIGHT = VGA.cyan;
const TEAM_B = VGA.red;
const TEAM_B_DARK = VGA.maroon;
const TEAM_B_LIGHT = VGA.magenta;
const BALL = PAPER;
const BALL_DARK = INK;
const ACCENT = PAL.accent;
const REWARD = PAL.reward;

/* -------------------------------- sprites ---------------------------------- */

/** 8x8 title-bar icon: a football with a dark patch. */
const BALL_ICON = [
  "..WWWW..",
  ".WKKKKW.",
  "WKKWWKKW",
  "WKWWWWKW",
  "WKWWWWKW",
  "WKKWWKKW",
  ".WKKKKW.",
  "..WWWW..",
] as const;

/** 13x13 team A player, stamped at 2x: pointed striker silhouette. */
const PLAYER_ROWS_A = [
  "......K......",
  ".....KAK.....",
  "....KAAAK....",
  "...KAAAAAK...",
  "..KAAAAAAAK..",
  ".KAAAAAAAAAK.",
  "KAAAAWWAAAAAK",
  ".KAAWWWWAAAK.",
  "..KAAWWAAAK..",
  "..KAAAAAAAK..",
  ".KAAAAAAAAAK.",
  "..KKAAAAAKK..",
  "....KKKKK....",
] as const;

/** 13x13 team B player, stamped at 2x: square defender silhouette. */
const PLAYER_ROWS_B = [
  "..KKKKKKKKK..",
  ".KAAAAAAAAAK.",
  ".KAAAAAAAAAK.",
  ".KAWWWWWWWAK.",
  ".KAWAAAAAWAK.",
  ".KAWAAAAAWAK.",
  ".KAWAAAAAWAK.",
  ".KAWAAAAAWAK.",
  ".KAWWWWWWWAK.",
  ".KAAAAAAAAAK.",
  ".KAAAAAAAAAK.",
  ".KKAAAAAAAKK.",
  "..KKKKKKKKK..",
] as const;

/**
 * Stepped tone for effects and trails: the same colour family walks down the
 * VGA ladder instead of fading out with opacity.
 */
function stepTone(color: number, k: number): number {
  if (k < 0.4) return color;
  switch (color) {
    case VGA.white:
      return k < 0.7 ? VGA.silver : VGA.gray;
    case VGA.yellow:
      return k < 0.7 ? VGA.olive : MIX.deepOlive;
    case VGA.lime:
      return k < 0.7 ? VGA.green : MIX.deepGreen;
    case VGA.blue:
      return k < 0.7 ? VGA.navy : MIX.deepNavy;
    case VGA.red:
      return k < 0.7 ? VGA.maroon : MIX.deepMaroon;
    case VGA.cyan:
      return k < 0.7 ? VGA.teal : MIX.deepTeal;
    default:
      return k < 0.7 ? MIX.inkMuted : MIX.deepGray;
  }
}

interface Projection {
  scale: number;
  ox: number;
  oy: number;
}

interface Effect {
  kind: "ring" | "spark";
  x: number;
  y: number;
  start: number;
  dur: number;
  col: number;
}

export interface MiniSoccerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MiniSoccerScene extends Phaser.Scene {
  readonly session: MiniSoccerSession;

  private readonly shell: GameShell;
  private readonly hooks: MiniSoccerSceneHooks;

  private deskG: Phaser.GameObjects.Graphics | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private turf: Phaser.GameObjects.TileSprite | null = null;
  private pitchG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleHint: Phaser.GameObjects.Text | null = null;
  private teamLeftText: Phaser.GameObjects.Text | null = null;
  private teamRightText: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private flashText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private numberTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { scale: 1, ox: 0, oy: 0 };
  private readonly keys = new Set<string>();
  private pointer = { x: CX, y: CY, t: -1e9 };
  private mouseLeft = false;
  private pending = { slide: false, pass: false, switch: false };
  private prevShoot = false;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private pitchKey = "";
  private effects: Effect[] = [];
  private trail: Array<{ x: number; y: number }> = [];

  constructor(shell: GameShell, hooks: MiniSoccerSceneHooks) {
    super("soccer");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniSoccerSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.deskG = this.add.graphics();
    this.world = this.add.container(0, 0);
    this.chromeG = this.add.graphics();
    this.turf = this.makeTurf();
    this.pitchG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.titleText = this.add
      .text(24, 13, "SOCCER.EXE", pixelTextStyle(12, hex(PAPER), { family: "display" }))
      .setOrigin(0, 0.5);
    this.titleHint = this.add
      .text(W - 10, 13, "H HELP \u00b7 I HINT \u00b7 C CHEAT \u00b7 B PAD", pixelTextStyle(12, hex(NET)))
      .setOrigin(1, 0.5);
    this.teamLeftText = this.add
      .text(LEFT + 12, 31, "BIRU", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.teamRightText = this.add
      .text(RIGHT - 12, 31, "MERAH", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(1, 0.5);
    this.targetText = this.add
      .text(CX, 31, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.scoreText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.timerText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.flashText = this.add
      .text(CX, 116, "", {
        ...pixelTextStyle(24, hex(PAPER), { family: "display", bold: true }),
        backgroundColor: hex(PAPER),
        padding: { x: 10, y: 3 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5)
      .setVisible(false);

    for (let i = 0; i < 14; i += 1) {
      const text = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(PAPER), { bold: true }))
        .setOrigin(0.5)
        .setVisible(false);
      this.numberTexts.push(text);
    }

    const layers: Phaser.GameObjects.GameObject[] = [this.chromeG];
    if (this.turf) layers.push(this.turf);
    layers.push(this.pitchG, this.entityG, this.fxG);
    if (this.titleText) layers.push(this.titleText);
    if (this.titleHint) layers.push(this.titleHint);
    if (this.teamLeftText) layers.push(this.teamLeftText);
    if (this.teamRightText) layers.push(this.teamRightText);
    if (this.targetText) layers.push(this.targetText);
    if (this.scoreText) layers.push(this.scoreText);
    if (this.timerText) layers.push(this.timerText);
    if (this.flashText) layers.push(this.flashText);
    if (this.hintText) layers.push(this.hintText);
    layers.push(...this.numberTexts);
    this.world.add(layers);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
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
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const input = this.buildInput();
      if (this.session.online) {
        this.session.online.sendLocalInput(input);
        this.session.online.update();
      } else {
        this.session.advance(dt, input);
      }
      for (const event of this.session.takeEvents()) this.handleEvent(event);
    }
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
    if (this.session.online) return;
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  goLevel(delta: number): void {
    if (this.session.online) return;
    const target = this.session.mode === "match" ? this.session.levelIndex : this.session.levelIndex + delta;
    if (target < 1) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.cheatGoTo(Math.max(1, Math.floor(Number(index) || 1)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheat dinonaktifkan di room online.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      min: 1,
      max: CAMPAIGN_LEVELS + 9999,
      hint: `Level 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Lompatan level adalah latihan.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cheatEnabled(key: Parameters<MiniSoccerSession["cheatEnabled"]>[0]): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: Parameters<MiniSoccerSession["toggleCheat"]>[0]): boolean {
    return this.session.toggleCheat(key);
  }

  resetCheats(): void {
    this.session.resetCheats();
  }

  cheatGoal(): void {
    this.session.cheatGoal();
    this.updateHud();
  }

  cheatClear(): void {
    this.session.cheatClear();
    this.updateHud();
  }

  startFriendly(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.startFriendly();
    this.resetView();
  }

  resumeCampaign(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.resumeCampaign();
    this.resetView();
  }

  private resetView(): void {
    this.pitchKey = "";
    this.effects = [];
    this.trail = [];
    this.prevShoot = false;
    this.pending = { slide: false, pass: false, switch: false };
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

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) {
      this.pending.slide = true;
      return;
    }
    this.mouseLeft = true;
    this.trackPointer(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.trackPointer(pointer);
  }

  private handlePointerUp(): void {
    this.mouseLeft = false;
  }

  private trackPointer(pointer: Phaser.Input.Pointer): void {
    const { scale, ox, oy } = this.projection;
    if (scale <= 0) return;
    this.pointer.x = clamp((pointer.x - ox) / scale, 0, W);
    this.pointer.y = clamp((pointer.y - oy) / scale, 0, H);
    this.pointer.t = this.clockMs;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const movement = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"];
    if (movement.includes(event.code)) {
      event.preventDefault();
      this.keys.add(event.code);
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      if (this.shell.isDialogOpen()) return;
      if (this.terminalPhase()) {
        this.advanceAfterResult();
        return;
      }
      this.keys.add(event.code);
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "ShiftLeft":
      case "ShiftRight":
        event.preventDefault();
        this.pending.slide = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.pending.pass = true;
        break;
      case "KeyQ":
        event.preventDefault();
        this.pending.switch = true;
        break;
      case "Enter":
        if (this.terminalPhase() && !this.shell.isDialogOpen()) {
          event.preventDefault();
          this.advanceAfterResult();
        }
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
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private buildInput(): HumanInput {
    const held = (code: string): boolean => this.keys.has(code);
    const left = held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = held("KeyW") || held("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = held("KeyS") || held("ArrowDown") || this.shell.isControlDown(0, "down");
    const shootHeld = held("Space") || this.mouseLeft || this.shell.isControlDown(0, "shoot");
    const rel = this.prevShoot && !shootHeld;
    this.prevShoot = shootHeld;
    const input: HumanInput = {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
      ao: this.clockMs - this.pointer.t < 1500,
      ax: this.pointer.x,
      ay: this.pointer.y,
      held: shootHeld,
      rel,
      sl: this.pending.slide,
      pa: this.pending.pass,
      sw: this.pending.switch,
    };
    this.pending = { slide: false, pass: false, switch: false };
    return input;
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "switch")) this.pending.switch = true;
    if (this.shell.consumePress(0, "pass")) this.pending.pass = true;
    if (this.shell.consumePress(0, "slide")) this.pending.slide = true;
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private terminalPhase(): boolean {
    const phase = this.session.state.phase;
    return phase === "clear" || phase === "fail" || phase === "end";
  }

  private advanceAfterResult(): void {
    const phase = this.session.state.phase;
    if (phase === "clear") {
      this.nextLevel();
    } else if (phase === "fail") {
      this.restartLevel();
    } else if (phase === "end") {
      this.startFriendly();
    }
  }

  /* -------------------------------- panels -------------------------------- */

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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(160, height * 0.26) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.projection = {
      scale,
      ox: (width - W * scale) / 2,
      oy: margin + Math.max(0, (availableH - H * scale) / 2),
    };
    this.world?.setPosition(this.projection.ox, this.projection.oy);
    this.world?.setScale(scale);

    const desk = this.deskG;
    if (desk) {
      desk.clear();
      ditherFill(desk, 0, 0, width, height, DESK, DESK_DEEP, DITHER.check50, 4);
    }

    this.titleText?.setPosition(24, 13);
    this.titleHint?.setPosition(W - 10, 13);
    this.teamLeftText?.setPosition(LEFT + 12, 31);
    this.teamRightText?.setPosition(RIGHT - 12, 31);
    this.targetText?.setPosition(CX, 31);
    this.scoreText?.setPosition(100, 501);
    this.timerText?.setPosition(208, 501);
    this.flashText?.setPosition(CX, 116);
    this.hintText?.setPosition(LEFT + 214, 501);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const state = this.session.state;
    this.pushTrail(state.ball.x, state.ball.y);
    this.drawPitch();
    this.drawEntities(state);
    this.drawEffects();
    this.drawTexts(state);
  }

  /** Keeps a short trail of past ball positions, clearing it on teleports. */
  private pushTrail(x: number, y: number): void {
    const last = this.trail[this.trail.length - 1];
    if (!last) {
      this.trail.push({ x, y });
      return;
    }
    const d = Math.hypot(x - last.x, y - last.y);
    if (d > 60) {
      this.trail = [{ x, y }];
      return;
    }
    if (d < 6) return;
    this.trail.push({ x, y });
    if (this.trail.length > 6) this.trail.shift();
  }

  /**
   * Pitch dither as a cached repeating texture. The graphics fallback keeps
   * the scene working where textures are unavailable (unit tests).
   */
  private makeTurf(): Phaser.GameObjects.TileSprite | null {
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
    const key = patternTexture(this, "soccer-turf", TURF, TURF_DEEP, DITHER.check25, 4);
    return factory.tileSprite(LEFT, TOP, RIGHT - LEFT, BOT - TOP, key).setOrigin(0, 0);
  }

  private drawPitch(): void {
    const g = this.pitchG;
    const chrome = this.chromeG;
    if (!g || !chrome) return;
    const state = this.session.state;
    const key = `${this.session.levelIndex}|${state.type}|${state.mouthHalf}`;
    if (key === this.pitchKey) return;
    this.pitchKey = key;
    g.clear();
    chrome.clear();
    const mouthHalf = state.mouthHalf;
    const y0 = CY - mouthHalf;
    const y1 = CY + mouthHalf;

    /* Silver OS window with a navy title bar and a sunken pitch panel. */
    bevelRect(chrome, 0, 0, W, H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(chrome, 4, 4, W - 8, 18, TITLE);
    pixelRect(chrome, 4, 22, W - 8, 2, TITLE_DEEP);
    stampSprite(chrome, BALL_ICON, { W: PAPER, K: INK }, 12, 13, 1);
    wellRect(chrome, 12, 38, W - 24, 446, TURF_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Toolbar team markers: pointed team A, square team B. */
    pixelLine(chrome, LEFT + 2, 27, LEFT + 7, 31, TEAM_A, 2);
    pixelLine(chrome, LEFT + 7, 31, LEFT + 2, 35, TEAM_A, 2);
    pixelRect(chrome, RIGHT - 8, 28, 6, 6, TEAM_B);

    /* Score and clock wells in the status bar. */
    const wellInk = { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 };
    wellRect(chrome, LEFT, 490, 120, 22, PAPER, wellInk);
    wellRect(chrome, LEFT + 128, 490, 70, 22, PAPER, wellInk);
    wellRect(chrome, LEFT + 206, 490, RIGHT - LEFT - 206, 22, PAPER, wellInk);
    pixelLine(chrome, 46, 497, 51, 501, TEAM_A, 2);
    pixelLine(chrome, 51, 501, 46, 505, TEAM_A, 2);
    pixelRect(chrome, 146, 498, 6, 6, TEAM_B);
    pixelEllipseOutline(chrome, 180, 501, 4, 4, INK, 1);
    pixelLine(chrome, 180, 501, 180, 498, INK, 1);
    pixelLine(chrome, 180, 501, 183, 501, INK, 1);

    /* Goal wells with a stepped net, one per side. */
    for (const side of [0, 1] as const) {
      const nx = side === 0 ? LEFT - 24 : RIGHT;
      wellRect(chrome, nx, y0, 24, mouthHalf * 2, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      for (let i = 1; i < 4; i += 1) {
        pixelLine(chrome, nx + i * 6, y0 + 2, nx + i * 6, y1 - 2, NET_DARK, 1);
      }
      for (let i = 1; i < 6; i += 1) {
        const y = y0 + i * ((mouthHalf * 2) / 6);
        pixelLine(chrome, nx + 2, y, nx + 22, y, NET, 1);
      }
    }

    /* Turf fallback when textures are unavailable; stripes alternate phase. */
    if (!this.turf) {
      ditherFill(g, LEFT, TOP, RIGHT - LEFT, BOT - TOP, TURF, TURF_DEEP, DITHER.check25, 4);
    }
    for (let i = 1; i < 8; i += 2) {
      ditherFill(g, LEFT + i * 100, TOP, 100, BOT - TOP, TURF, VGA.green, DITHER.check25, 4);
    }

    /* Touchlines, halfway line, centre circle and spot. */
    pixelLine(g, LEFT, TOP, RIGHT, TOP, LINE, 2);
    pixelLine(g, LEFT, BOT, RIGHT, BOT, LINE, 2);
    pixelLine(g, LEFT, TOP, LEFT, BOT, LINE, 2);
    pixelLine(g, RIGHT, TOP, RIGHT, BOT, LINE, 2);
    pixelLine(g, CX, TOP, CX, BOT, LINE, 2);
    pixelEllipseOutline(g, CX, CY, 52, 52, LINE, 2);
    pixelRect(g, CX - 2, CY - 2, 5, 5, LINE);

    /* Penalty boxes: three sides each, the touchline closes them. */
    for (const side of [0, 1] as const) {
      const x0 = side === 0 ? LEFT : RIGHT - 64;
      const x1 = x0 + 64;
      pixelLine(g, x0, CY - mouthHalf - 40, x1, CY - mouthHalf - 40, LINE, 2);
      pixelLine(g, x0, CY + mouthHalf + 40, x1, CY + mouthHalf + 40, LINE, 2);
      pixelLine(g, side === 0 ? x1 : x0, CY - mouthHalf - 40, side === 0 ? x1 : x0, CY + mouthHalf + 40, LINE, 2);
    }

    /* Goal posts: beveled blocks on the goal line. */
    for (const side of [0, 1] as const) {
      const px = side === 0 ? LEFT : RIGHT;
      for (const py of [y0, y1]) {
        bevelRect(g, px - 3, py - 3, 6, 6, {
          fill: PAPER,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
      }
    }

    /* Obstacles: raised arena blocks with a dithered skirt and hatch. */
    for (const ob of state.level?.obstacles ?? []) {
      bevelRect(g, ob.x, ob.y, ob.w, ob.h, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (ob.w > 8 && ob.h > 8) {
        ditherFill(g, ob.x + 2, ob.y + ob.h - 6, ob.w - 4, 4, PAPER, CHROME, DITHER.check50, 2);
        pixelLine(g, ob.x + 8, ob.y + ob.h - 8, ob.x + ob.w - 8, ob.y + 8, CHROME_DARK, 2);
      }
    }
  }

  private drawEntities(state: MatchState): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();

    state.players.forEach((p, i) => this.drawPlayer(g, p, i === state.ctrl));

    this.drawBall(g, state);

    /* Charge meter above the controlled player, segmented. */
    const me = state.players[state.ctrl];
    if (me && me.charge > 0.02) {
      const w = 34;
      const x = Math.round(me.x - w / 2);
      const y = Math.round(me.y - PLAYER_R - 16);
      wellRect(g, x, y, w, 7, MIX.deepGray, { light: CHROME, dark: INK, thickness: 1 });
      const tone = me.charge > 0.85 ? ACCENT : REWARD;
      for (let i = 0; i < 8; i += 1) {
        const t = (i + 0.5) / 8;
        pixelRect(g, x + 1 + i * 4, y + 1, 3, 5, t <= me.charge ? tone : TURF_DEEP);
      }
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, p: PlayerState, mine: boolean): void {
    const body = p.team === 0 ? TEAM_A : TEAM_B;
    const dark = p.team === 0 ? TEAM_A_DARK : TEAM_B_DARK;
    const light = p.team === 0 ? TEAM_A_LIGHT : TEAM_B_LIGHT;
    const stunned = p.stun > 0;
    const sliding = p.slide > 0;
    const px = Math.round(p.x);
    const py = Math.round(p.y);

    pixelEllipse(g, px + 2, py + 4, PLAYER_R - 2, 4, TURF_DEEP);

    if (sliding) {
      pixelEllipse(g, px - p.fx * 10, py - p.fy * 10, 16, 6, PAL.surfaceDeep);
      pixelLine(
        g,
        px - p.fx * 8,
        py - p.fy * 8,
        px - p.fx * 26,
        py - p.fy * 26,
        PAPER,
        2,
      );
      pixelLine(
        g,
        px - p.fx * 4 + p.fy * 8,
        py - p.fy * 4 - p.fx * 8,
        px - p.fx * 16 + p.fy * 8,
        py - p.fy * 16 - p.fx * 8,
        CHROME,
        2,
      );
    }

    const rows = p.team === 0 ? PLAYER_ROWS_A : PLAYER_ROWS_B;
    stampSprite(
      g,
      rows,
      {
        K: stunned ? MIX.inkMuted : dark,
        A: stunned ? VGA.gray : body,
        W: stunned ? MIX.silverLight : light,
      },
      px,
      py,
      2,
    );

    if (p.role === "gk") pixelRect(g, px - 5, py - PLAYER_R - 1, 10, 2, PAPER);

    /* Facing boot: a short pixel stub past the body edge. */
    pixelLine(
      g,
      px + p.fx * 9,
      py + p.fy * 9,
      px + p.fx * (PLAYER_R + 7),
      py + p.fy * (PLAYER_R + 7),
      stunned ? VGA.gray : PAPER,
      2,
    );

    if (stunned) {
      pixelRect(g, px - 10, py - PLAYER_R - 7, 3, 3, ACCENT);
      pixelRect(g, px + 7, py - PLAYER_R - 10, 3, 3, ACCENT);
    }

    /* Controlled player: corner brackets, a shape cue that is not colour-only. */
    if (mine) {
      const r = PLAYER_R + 5;
      const arm = 5;
      for (const [dx, dy, sx, sy] of [
        [-r, -r, 1, 1],
        [r, -r, -1, 1],
        [-r, r, 1, -1],
        [r, r, -1, -1],
      ] as const) {
        const x = px + dx;
        const y = py + dy;
        pixelLine(g, x, y, x + arm * sx, y, ACCENT, 2);
        pixelLine(g, x, y, x, y + arm * sy, ACCENT, 2);
      }
    }
  }

  private drawBall(g: Phaser.GameObjects.Graphics, state: MatchState): void {
    const b = state.ball;
    pixelEllipse(g, Math.round(b.x) + 2, Math.round(b.y) + 3, BALL_R, 4, TURF_DEEP);

    for (let i = 0; i < this.trail.length; i += 1) {
      const dot = this.trail[i];
      if (!dot) continue;
      const k = (i + 1) / this.trail.length;
      const size = k > 0.66 ? 2 : k > 0.33 ? 3 : 4;
      pixelRect(
        g,
        Math.round(dot.x) - size / 2,
        Math.round(dot.y) - size / 2,
        size,
        size,
        k > 0.66 ? VGA.gray : k > 0.33 ? VGA.silver : MIX.silverLight,
      );
    }

    const bx = Math.round(b.x);
    const by = Math.round(b.y);
    pixelEllipse(g, bx, by, BALL_R, BALL_R, BALL);
    pixelEllipseOutline(g, bx, by, BALL_R, BALL_R, BALL_DARK, 2);
    const angle = ((b.x + b.y) * 3 * Math.PI) / 180;
    const patch: Array<[number, number]> = [];
    for (let i = 0; i < 5; i += 1) {
      const a = angle + (i / 5) * Math.PI * 2 - Math.PI / 2;
      patch.push([bx + Math.cos(a) * 4, by + Math.sin(a) * 4]);
    }
    fillPolygon(g, patch, BALL_DARK);
    pixelRect(g, bx - 4, by - 5, 2, 2, PAPER);
    pixelRect(g, bx + 3, by + 2, 2, 2, PAPER);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    this.effects = this.effects.filter((effect) => this.clockMs - effect.start < effect.dur);
    g.clear();
    for (const effect of this.effects) {
      const t = (this.clockMs - effect.start) / effect.dur;
      const color = stepTone(effect.col, t);
      if (effect.kind === "ring") {
        const r = 6 + Math.round(t * 17) * 2;
        pixelEllipseOutline(g, effect.x, effect.y, r, r, color, t < 0.5 ? 2 : 1);
      } else {
        for (let ray = 0; ray < 8; ray += 1) {
          const a = (ray / 8) * Math.PI * 2;
          const inner = 10 + Math.round(t * 8);
          const outer = inner + Math.max(2, Math.round((1 - t) * 10));
          pixelLine(
            g,
            effect.x + Math.cos(a) * inner,
            effect.y + Math.sin(a) * inner,
            effect.x + Math.cos(a) * outer,
            effect.y + Math.sin(a) * outer,
            color,
            2,
          );
        }
      }
    }
  }

  private drawTexts(state: MatchState): void {
    if (this.flashText) {
      const msg = state.msg;
      if (msg) {
        const blink = msg.t > 0.3 || Math.floor(msg.t * 12) % 2 === 0;
        this.flashText
          .setVisible(blink)
          .setText(msg.text)
          .setColor(hex(msg.tone === "blue" ? TEAM_A : msg.tone === "red" ? TEAM_B : INK));
      } else {
        this.flashText.setVisible(false);
      }
    }

    for (let i = 0; i < this.numberTexts.length; i += 1) {
      const node = this.numberTexts[i];
      if (!node) continue;
      const p = state.players[i];
      if (!p) {
        node.setVisible(false);
        continue;
      }
      node
        .setVisible(true)
        .setText(String(p.num))
        .setPosition(p.x, p.y)
        .setColor(p.stun > 0 ? hex(VGA.gray) : hex(PAPER));
    }

    if (this.hintText) {
      const text = this.session.hintOn ? this.hintLine(state) : "";
      this.hintText.setVisible(Boolean(text)).setText(text);
    }
  }

  private hintLine(state: MatchState): string {
    if (state.phase === "clear") return "Hint: tekan Spasi untuk level berikutnya";
    if (state.phase === "fail") return "Hint: tekan Spasi untuk mengulang level";
    if (state.phase === "end") return "Hint: tekan Spasi untuk main lagi";
    if (state.phase === "goal") return "Hint: gol! Kick off berikutnya untuk tim yang kebobolan";
    if (state.phase === "kickoff" || state.phase === "toss") return "Hint: bersiap \u00b7 arahkan ke gawang kanan";
    const owner = state.owner >= 0 ? state.players[state.owner] : undefined;
    if (owner && owner.team === 0) return "Hint: tahan tembak untuk tenaga, lepas untuk menendang \u00b7 E oper";
    return "Hint: dekatkan pemain ke bola untuk menggiring \u00b7 Q ganti pemain \u00b7 Shift slide";
  }

  private handleEvent(event: SoccerEvent): void {
    const x = event.x ?? CX;
    const y = event.y ?? CY;
    switch (event.type) {
      case "kick":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 260, col: REWARD });
        break;
      case "pass":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 240, col: PAPER });
        break;
      case "slide":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 300, col: ACCENT });
        break;
      case "tackle":
        this.effects.push({ kind: "spark", x, y, start: this.clockMs, dur: 300, col: ACCENT });
        break;
      case "goal":
        this.effects.push({
          kind: "ring",
          x,
          y,
          start: this.clockMs,
          dur: 700,
          col: event.team === 0 ? TEAM_A : TEAM_B,
        });
        this.cameras.main.shake(180, 0.006);
        break;
      default:
        break;
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip(
      "level",
      session.onlineMode
        ? "ONLINE"
        : session.mode === "match"
          ? "FRIENDLY"
          : session.endless
            ? `E${session.levelIndex}`
            : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${state.score[0]} : ${state.score[1]}`);
    this.shell.setChip("target", state.level ? `${state.score[0]}/${state.level.target}` : "\u2013");
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(state.t))));
    this.shell.setChip("best", String(session.bestLevel));
    this.shell.setChip("status", this.statusText());

    this.scoreText?.setText(`${state.score[0]} : ${state.score[1]}`);
    this.timerText?.setText(String(Math.max(0, Math.ceil(state.t))));
    this.targetText?.setText(state.level ? `TARGET ${state.level.target}` : "FRIENDLY");
  }

  private statusText(): string {
    const state = this.session.state;
    switch (state.phase) {
      case "toss":
        return "Undian";
      case "kickoff":
        return "Kick off";
      case "play":
        return this.session.hintOn ? "Main \u00b7 hint" : "Main";
      case "goal":
        return "Gol!";
      case "clear":
        return "Level selesai";
      case "fail":
        return "Waktu habis";
      case "end":
        return "Selesai";
      default:
        return "Siap";
    }
  }

  private showResult(result: SoccerMatchResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    let title = "";
    const lines: string[] = [];
    if (result.phase === "clear") {
      title = `Level ${result.level} selesai!`;
      lines.push(`Target ${result.target} gol tercapai (${result.score[0]} : ${result.score[1]}).`);
      if (result.campaignComplete) lines.push("Campaign 100 selesai! Mode endless 101+ terbuka.");
      else lines.push(`Level berikutnya: ${result.level + 1}.`);
      if (result.best) lines.push("Rekor level terbaik diperbarui!");
      actions.push({ label: "Level berikutnya", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Ulangi", onClick: () => this.restartLevel() });
    } else if (result.phase === "fail") {
      title = "Waktu habis";
      lines.push(`Baru ${result.score[0]} dari ${result.target} gol. Coba lagi!`);
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Friendly match", onClick: () => this.startFriendly() });
    } else {
      const draw = result.score[0] === result.score[1];
      title = draw ? "Seri" : result.won ? "Kamu menang!" : "Kamu kalah";
      lines.push(`Skor akhir ${result.score[0]} : ${result.score[1]} vs bot.`);
      actions.push({ label: "Main lagi", variant: "primary", onClick: () => this.startFriendly() });
      actions.push({ label: "Kembali ke campaign", onClick: () => this.resumeCampaign() });
    }
    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions,
    });
  }
}
