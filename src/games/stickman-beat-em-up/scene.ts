/*
 * Phaser view for Stickman Beat 'Em Up. All rules, combat, waves and the
 * campaign live in logic.ts/levels.ts/session.ts; this file draws the street
 * as a retro OS 9x window - teal dithered desktop, silver chrome, sunken
 * wells - with VGA pixel fighters, stepped effects and pixel typography, and
 * turns keyboard, pointer and touch-pad input into one InputState.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOSS_LABELS,
  COMBO_NEED,
  DIFFICULTIES,
  DIFFICULTY_KEYS,
  FOE_TYPES,
  GROUND_Y,
  PARRY_WINDOW,
  POWER_LABELS,
  VIEW_H,
  VIEW_W,
  WEAPONS,
  clamp,
  rankFor,
  type BoonKey,
  type CheatAction,
  type CheatKey,
  type FoeKind,
  type FoeState,
  type InputState,
  type PlayerState,
  type PowerKey,
  type SimEvent,
  type WeaponKey,
} from "./logic";
import { CAMPAIGN_LEVELS, levelName } from "./levels";
import { BeatEmUpSession, type BeatEmUpResult } from "./session";

const HUD_INTERVAL_MS = 120;
const MAX_PARTS = 260;

const C = cartridge("stickman-beat-em-up");

/* OS 9x chrome: teal desktop, silver window, navy title, black wells. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const PAPER = C.paper;
const INK = C.ink;

/* Street cartridge: a night city in VGA dither bands. */
const SKY = C.field;
const SKY_DEEP = C.fieldDeep;
const HAZE = C.rival;
const FAR_BUILDING = MIX.deepPurple;
const MID_BUILDING = MIX.inkMuted;
const NEAR_BUILDING = MIX.deepGray;
const WINDOW_LIT = C.reward;
const WINDOW_DIM = MIX.deepNavy;
const MOON = VGA.silver;
const MOON_SHADE = VGA.gray;
const STAR = MIX.silverLight;
const STREET = MIX.deepGray;
const STREET_DEEP = VGA.black;
const CURB = VGA.gray;
const CURB_LIGHT = VGA.silver;
const LAMP_POLE = MIX.inkMuted;
const LAMP_LIGHT = C.reward;
const LANE = C.reward;

/* Fighters: cyan/lime heroes against red, yellow, magenta and white foes. */
const PLAYER_SKIN = [VGA.cyan, VGA.lime] as const;
const PLAYER_SHADE = [MIX.deepTeal, MIX.deepGreen] as const;
const FOE_SKIN: Record<FoeKind, number> = {
  punk: VGA.red,
  slinger: VGA.yellow,
  brute: VGA.magenta,
  shield: VGA.blue,
  ninja: VGA.green,
  boss: VGA.white,
};
const FOE_SHADE: Record<FoeKind, number> = {
  punk: VGA.maroon,
  slinger: VGA.olive,
  brute: VGA.purple,
  shield: MIX.deepNavy,
  ninja: MIX.deepGreen,
  boss: VGA.silver,
};

/** Colorblind-safe alternate palette (blue/orange/white/purple/yellow). */
const CB_FOE_SKIN: Record<FoeKind, number> = {
  punk: VGA.yellow,
  slinger: VGA.blue,
  brute: VGA.white,
  shield: VGA.cyan,
  ninja: VGA.magenta,
  boss: VGA.red,
};

const WEAPON_SKIN: Record<WeaponKey, { shaft: number; glint: number }> = {
  bat: { shaft: MIX.brown, glint: MIX.brownLight },
  pipe: { shaft: VGA.gray, glint: VGA.silver },
  knife: { shaft: VGA.silver, glint: VGA.white },
  sword: { shaft: VGA.silver, glint: VGA.white },
  nunchaku: { shaft: MIX.brownLight, glint: VGA.silver },
  sledge: { shaft: VGA.gray, glint: VGA.white },
};

const POWER_COLOR: Record<PowerKey, number> = {
  shield: VGA.cyan,
  speed: VGA.lime,
  power: VGA.magenta,
  bomb: VGA.red,
  gem: VGA.yellow,
};

/** Player skins unlocked through achievements (index 0 is always free). */
export const SKINS = [
  { name: "Neon", color: VGA.cyan, shade: MIX.deepTeal },
  { name: "Lime", color: VGA.lime, shade: MIX.deepGreen },
  { name: "Gold", color: VGA.yellow, shade: MIX.deepOlive },
  { name: "Crimson", color: VGA.red, shade: VGA.maroon },
] as const;

/** 8x8 title-bar icon: a stickman on guard. */
const TITLE_ICON = [
  "..AAA...",
  ".A...A..",
  "..AAA...",
  "...A....",
  ".AAAAA..",
  "...A....",
  "..A.A...",
  ".A...A..",
] as const;

/** 9x3 crown stamped over the Kingpin's head. */
const CROWN = ["Y...Y...Y", "YY.YYY.YY", "YYYYYYYYY"] as const;

/* OS window metrics, in screen pixels. */
const FRAME = 6;
const TITLE_H = 18;
const HUD_H = 28;
const STATUS_H = 18;
const GAP = 5;
const CHROME_TOP = 3 + TITLE_H + 4;

type PartKind = "spark" | "dust" | "shard" | "ring" | "corpse" | "confetti";

interface Part {
  kind: PartKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  r: number;
  r1: number;
  ft: FoeKind;
  dir: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: number;
  size: 12 | 14 | 16;
  t: number;
  life: number;
}

interface FighterDraw {
  x: number;
  y: number;
  dir: number;
  scale: number;
  color: number;
  shade?: number;
  atk?: { id: string; t: number; dur: number } | null;
  wind?: boolean;
  hurt?: boolean;
  down?: boolean;
  downRot?: number;
  moving?: boolean;
  walk?: number;
  air?: boolean;
  weapon?: WeaponKey | null;
  crown?: boolean;
  t?: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type ActionId = "left" | "right" | "jump" | "attack" | "special" | "guard";

export interface KeyMap {
  left: string[];
  right: string[];
  jump: string[];
  attack: string[];
  special: string[];
  guard: string[];
}

export const DEFAULT_KEYS: KeyMap = {
  left: ["KeyA", "ArrowLeft"],
  right: ["KeyD", "ArrowRight"],
  jump: ["KeyW", "ArrowUp", "Space"],
  attack: ["KeyJ", "KeyZ"],
  special: ["KeyK", "KeyX"],
  guard: ["ShiftLeft", "ShiftRight", "KeyL"],
};

export interface BeatEmUpOptions {
  shake: boolean;
  numbers: boolean;
  sparks: boolean;
  colorblind: boolean;
  keys: KeyMap;
}

export const DEFAULT_OPTIONS: BeatEmUpOptions = {
  shake: true,
  numbers: true,
  sparks: true,
  colorblind: false,
  keys: DEFAULT_KEYS,
};

export const OPTIONS_STORAGE_KEY = "gamespace.v2.stickman-beat-em-up.options";

/** Keys the shell owns; rebinding cannot take them. */
const RESERVED_KEYS = new Set(["KeyH", "KeyC", "KeyM", "KeyB", "KeyR", "KeyO", "Tab", "Enter", "Escape"]);

/** Short human label for a KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (code === "ShiftLeft" || code === "ShiftRight") return "SHIFT";
  if (code === "Space") return "SPACE";
  return code.replace(/^Key/, "").replace(/^Arrow/, "").replace(/^Digit/, "") || code;
}

function loadOptions(): BeatEmUpOptions {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(OPTIONS_STORAGE_KEY) ?? "null") as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object") return { ...DEFAULT_OPTIONS, keys: { ...DEFAULT_KEYS } };
    const keys = { ...DEFAULT_KEYS };
    const stored = raw.keys as Partial<Record<ActionId, unknown>> | undefined;
    if (stored && typeof stored === "object") {
      for (const action of Object.keys(DEFAULT_KEYS) as ActionId[]) {
        const value = stored[action];
        if (Array.isArray(value)) {
          const codes = value.filter((code): code is string => typeof code === "string" && code.length > 0);
          if (codes.length) keys[action] = codes;
        }
      }
    }
    return {
      shake: raw.shake !== false,
      numbers: raw.numbers !== false,
      sparks: raw.sparks !== false,
      colorblind: raw.colorblind === true,
      keys,
    };
  } catch {
    return { ...DEFAULT_OPTIONS, keys: { ...DEFAULT_KEYS } };
  }
}

export interface BeatEmUpSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevels: () => void;
  onMenu: () => void;
  onBoons: () => void;
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** System reduced-motion preference, safe in headless tests. */
function motionReduced(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

function part(partial: Partial<Part> & { kind: PartKind }): Part {
  const base: Part = {
    kind: partial.kind,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    t: 0,
    life: 0.4,
    color: VGA.silver,
    r: 0,
    r1: 0,
    ft: "punk",
    dir: 1,
  };
  return Object.assign(base, partial);
}

/* ------------------------------ tiny synth ------------------------------- */

type SfxKind =
  | "hit"
  | "ko"
  | "hurt"
  | "down"
  | "jump"
  | "pickup"
  | "apple"
  | "break"
  | "special"
  | "ready"
  | "gate"
  | "charge"
  | "throw"
  | "start"
  | "win"
  | "lose";

/** WebAudio port of the legacy `tone`/`sfx` pair; silent when audio is blocked. */
class Synth {
  enabled = true;
  private ctx: AudioContext | null = null;

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, when = 0): void {
    if (!this.enabled) return;
    try {
      this.ctx ??= createAudioContext();
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      /* audio blocked: stay silent */
    }
  }

  sfx(kind: SfxKind): void {
    if (kind === "hit") this.tone(200, 90, 0.07, "square", 0.06);
    else if (kind === "ko") this.tone(300, 60, 0.18, "sawtooth", 0.07);
    else if (kind === "hurt") this.tone(140, 60, 0.2, "sawtooth", 0.08);
    else if (kind === "down") this.tone(220, 40, 0.5, "sawtooth", 0.09);
    else if (kind === "jump") this.tone(240, 420, 0.12, "triangle", 0.05);
    else if (kind === "pickup") {
      this.tone(520, 760, 0.1, "triangle", 0.06);
      this.tone(760, 1040, 0.1, "triangle", 0.05, 0.08);
    } else if (kind === "apple") this.tone(620, 880, 0.12, "triangle", 0.06);
    else if (kind === "break") this.tone(180, 70, 0.15, "square", 0.06);
    else if (kind === "special") {
      this.tone(160, 640, 0.25, "sawtooth", 0.08);
      this.tone(80, 40, 0.3, "square", 0.07);
    } else if (kind === "ready") this.tone(660, 990, 0.14, "triangle", 0.06);
    else if (kind === "gate") {
      this.tone(440, 660, 0.12, "triangle", 0.06);
      this.tone(660, 880, 0.14, "triangle", 0.06, 0.1);
    } else if (kind === "charge") this.tone(90, 180, 0.3, "sawtooth", 0.07);
    else if (kind === "throw") this.tone(360, 200, 0.08, "triangle", 0.04);
    else if (kind === "start") {
      this.tone(330, 495, 0.12, "triangle", 0.06);
      this.tone(495, 660, 0.14, "triangle", 0.06, 0.1);
    } else if (kind === "win") {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.18, "triangle", 0.07, i * 0.12));
    } else if (kind === "lose") {
      [330, 262, 196, 131].forEach((f, i) => this.tone(f, f * 0.9, 0.22, "sawtooth", 0.06, i * 0.15));
    }
  }

  close(): void {
    if (!this.ctx) return;
    void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }
}

/* --------------------------------- scene --------------------------------- */

/** Stickman Beat 'Em Up Phaser scene; state lives in BeatEmUpSession. */
export class StickmanBeatEmUpScene extends Phaser.Scene {
  readonly session: BeatEmUpSession;

  private readonly shell: GameShell;
  private readonly hooks: BeatEmUpSceneHooks;
  private readonly synth = new Synth();

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private sky: Phaser.GameObjects.TileSprite | null = null;
  private street: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private bannerG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private downLabel: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private hpText: Phaser.GameObjects.Text | null = null;
  private comboText: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private wpnText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private readonly floaterTexts: Phaser.GameObjects.Text[] = [];

  private projection = { s: 1, ox: 0, oy: 0 };
  private windowBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private boardBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudWells: { hp: Box; combo: Box; score: Box; wpn: Box } = {
    hp: { x: 0, y: 0, w: 0, h: 0 },
    combo: { x: 0, y: 0, w: 0, h: 0 },
    score: { x: 0, y: 0, w: 0, h: 0 },
    wpn: { x: 0, y: 0, w: 0, h: 0 },
  };

  private camX = 0;
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hurtFlash = 0;
  private hitStop = 0;
  private clockMs = 0;
  private hudAcc = 0;
  private padVisible = false;
  private muted = false;

  /** Player-facing accessibility/feedback options (persisted locally). */
  readonly options: BeatEmUpOptions = loadOptions();
  private rebindAction: ActionId | null = null;
  private padPrev = { jump: false, special: false };

  private parts: Part[] = [];
  private floaters: Floater[] = [];
  private gateAnim = new Map<number, number>();
  private banner = { title: "", sub: "", until: 0 };

  private readonly keys = new Set<string>();
  private attackHeld = false;
  private specialPulse = false;
  private pending = { jump: false, special: false };

  constructor(shell: GameShell, hooks: BeatEmUpSceneHooks) {
    super("stickman-beat-em-up");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BeatEmUpSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    // The desktop is one repeating teal dither; the arena reuses the same
    // trick for its sky and street bands.
    this.desk = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, patternTexture(this, "sbe-desk", DESK, DESK_DEEP, DITHER.check50, 4))
      .setOrigin(0, 0)
      .setDepth(-4);
    this.sky = this.add
      .tileSprite(0, 0, 1, 1, patternTexture(this, "sbe-sky", SKY, SKY_DEEP, DITHER.check50, 4))
      .setOrigin(0, 0)
      .setDepth(-2);
    this.street = this.add
      .tileSprite(0, 0, 1, 1, patternTexture(this, "sbe-street", STREET, STREET_DEEP, DITHER.check50, 4))
      .setOrigin(0, 0)
      .setDepth(-2);

    this.chromeG = this.add.graphics().setDepth(-3);
    this.bgG = this.add.graphics().setDepth(0);
    this.hudG = this.add.graphics().setDepth(0);
    this.worldG = this.add.graphics().setDepth(1);
    this.fxG = this.add.graphics().setDepth(2);
    this.bannerG = this.add.graphics().setDepth(3);

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setDepth(4)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.yellow), { bold: true }))
      .setOrigin(0.5)
      .setDepth(4)
      .setAlpha(0);
    this.bossLabel = this.add
      .text(0, 0, "KINGPIN", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4)
      .setVisible(false);
    this.downLabel = this.add
      .text(0, 0, "DOWN", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5, 1)
      .setDepth(4)
      .setVisible(false);
    this.titleText = this.add
      .text(0, 0, "STICKMAN BEAT 'EM UP", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.levelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(4);
    this.hpText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setDepth(4);
    this.comboText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(C.accent), { bold: true }))
      .setDepth(4);
    this.scoreText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(C.reward), { bold: true }))
      .setDepth(4);
    this.wpnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight), { bold: true }))
      .setDepth(4);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.hintText = this.add
      .text(0, 0, "A/D MOVE \u00b7 J HIT \u00b7 K SP \u00b7 SHIFT GUARD \u00b7 H HELP", pixelTextStyle(12, hex(MIX.inkMuted)))
      .setOrigin(1, 0.5)
      .setDepth(4);
    for (let i = 0; i < 16; i += 1) {
      this.floaterTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
          .setOrigin(0.5, 1)
          .setDepth(4)
          .setAlpha(0),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();
    this.openReadyDialog();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.synth.close();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    if (this.session.phase === "ready" && !this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.openReadyDialog();
    }
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const effective = this.hitStop > 0 ? 0 : dt;
      this.hitStop = Math.max(0, this.hitStop - dt);
      this.session.advance(effective, this.playerInput());
      this.handleEvents(this.session.takeEvents());
    } else {
      this.session.takeEvents();
      this.pending.jump = false;
      this.pending.special = false;
      this.specialPulse = false;
      for (const control of ["left", "right", "up", "down", "jump", "attack", "special", "guard"]) {
        this.shell.consumePress(0, control);
      }
    }
    this.updateCamera(dt);
    this.stepEffects(dt);
    this.render();
    this.updateBanner();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.attackHeld = false;
      this.specialPulse = false;
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
    if (this.session.pendingBoons) this.hooks.onBoons();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.cheatGoTo(index)) {
      this.resetView();
      this.handleEvents(this.session.takeEvents());
    }
  }

  /** Plays an unlocked campaign level without marking the run as cheated. */
  playLevel(index: number): void {
    this.closeDialogs();
    if (this.session.playLevel(index)) {
      this.resetView();
      this.handleEvents(this.session.takeEvents());
    }
  }

  startDaily(): void {
    this.closeDialogs();
    this.session.enterDaily();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  /** Applies an endless boon picked in the shell dialog. */
  chooseBoon(boon: BoonKey): void {
    this.closeDialogs();
    this.session.chooseBoon(boon);
    this.resetView();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  /** Starts the ready level without picking a boon (skip). */
  startLevel(): void {
    this.closeDialogs();
    this.session.discardBoons();
    this.session.start();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  /* --------------------------- options & remap --------------------------- */

  setOption(key: "shake" | "numbers" | "sparks" | "colorblind", value: boolean): void {
    this.options[key] = value;
    this.saveOptions();
  }

  beginRebind(action: ActionId): void {
    this.rebindAction = action;
  }

  get rebinding(): ActionId | null {
    return this.rebindAction;
  }

  keysFor(action: ActionId): readonly string[] {
    return this.options.keys[action];
  }

  resetKeys(): void {
    this.options.keys = { ...DEFAULT_KEYS };
    this.saveOptions();
  }

  private saveOptions(): void {
    try {
      globalThis.localStorage?.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(this.options));
    } catch {
      /* storage blocked: options stay in memory */
    }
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

  /** Restarts the stage from scratch while keeping the active cheat toggles. */
  reseedStage(): void {
    this.session.restartStage(true);
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    this.session.cheatAction(action);
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  private resetView(): void {
    this.parts = [];
    this.floaters = [];
    this.gateAnim.clear();
    this.shake = 0;
    this.hurtFlash = 0;
    this.banner = { title: "", sub: "", until: 0 };
    this.camX = this.cameraTarget();
  }

  private cameraTarget(): number {
    const S = this.session.state;
    const alive = S.players.filter((p) => !p.down);
    const focus = alive.length ? alive.reduce((sum, p) => sum + p.x, 0) / alive.length : (S.players[0]?.x ?? 0);
    const lead = alive[0]?.dir ?? 1;
    return clamp(focus - VIEW_W * 0.45 + lead * 40, 0, Math.max(0, S.world - VIEW_W));
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.attackHeld = false;
    this.specialPulse = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "play") return;
    if (pointer.rightButtonDown()) this.specialPulse = true;
    else this.attackHeld = true;
  };

  private readonly handlePointerUp = (): void => {
    this.attackHeld = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    if (this.rebindAction) {
      if (RESERVED_KEYS.has(event.code)) return;
      event.preventDefault();
      this.options.keys[this.rebindAction] = [event.code];
      this.rebindAction = null;
      this.saveOptions();
      return;
    }
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyM":
        this.muted = !this.muted;
        this.synth.enabled = !this.muted;
        return;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        return;
      case "KeyO":
      case "Tab":
        event.preventDefault();
        this.openMenu();
        return;
      case "KeyR":
        if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
          event.preventDefault();
          this.restartLevel();
        }
        return;
      case "Enter": {
        if (this.shell.isDialogOpen("ready")) {
          event.preventDefault();
          this.startRun();
        } else if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.phase === "win") this.nextLevel();
          else this.restartLevel();
        }
        return;
      }
      default:
        if (this.options.keys.jump.includes(event.code)) {
          event.preventDefault();
          this.pending.jump = true;
        } else if (this.options.keys.special.includes(event.code)) {
          event.preventDefault();
          this.pending.special = true;
        }
        return;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private playerInput(): InputState {
    const held = (codes: readonly string[]): boolean => codes.some((code) => this.keys.has(code));
    const padJump = this.shell.consumePress(0, "jump");
    const padUp = this.shell.consumePress(0, "up");
    const padSpecial = this.shell.consumePress(0, "special");
    const keys = this.options.keys;
    const input: InputState = {
      l: held(keys.left) || this.shell.isControlDown(0, "left"),
      r: held(keys.right) || this.shell.isControlDown(0, "right"),
      j: this.pending.jump || padJump || padUp,
      a: held(keys.attack) || this.attackHeld || this.shell.isControlDown(0, "attack"),
      s: this.pending.special || this.specialPulse || padSpecial,
      g: held(keys.guard) || this.shell.isControlDown(0, "guard"),
    };
    this.pending.jump = false;
    this.pending.special = false;
    this.specialPulse = false;
    return this.pollGamepad(input);
  }

  /** Merges the first connected gamepad: stick/dpad, A jump, X attack, B special, Y guard. */
  private pollGamepad(input: InputState): InputState {
    if (typeof navigator === "undefined" || typeof navigator.getGamepads !== "function") return input;
    let pad: Gamepad | null = null;
    try {
      for (const candidate of navigator.getGamepads()) {
        if (candidate) {
          pad = candidate;
          break;
        }
      }
    } catch {
      return input;
    }
    if (!pad) {
      this.padPrev = { jump: false, special: false };
      return input;
    }
    const dead = 0.35;
    const ax = pad.axes[0] ?? 0;
    const button = (i: number): boolean => !!pad.buttons[i]?.pressed;
    const jump = button(0);
    const special = button(1);
    const attack = button(2);
    const guard = button(3) || button(5) || button(7);
    const out: InputState = {
      l: input.l || ax < -dead || button(14),
      r: input.r || ax > dead || button(15),
      j: input.j || (jump && !this.padPrev.jump),
      a: input.a || attack,
      s: input.s || (special && !this.padPrev.special),
      g: input.g || guard,
    };
    this.padPrev = { jump, special };
    return out;
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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

  private openMenu(): void {
    if (this.shell.isDialogOpen("menu")) {
      this.shell.hideDialog("menu");
      return;
    }
    if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("cheats")) return;
    this.shell.hideDialog("ready");
    this.hooks.onMenu();
  }

  private closeDialogs(): void {
    for (const name of ["ready", "help", "cheats", "levels", "result", "menu", "boons", "options", "achievements"]) {
      this.shell.hideDialog(name);
    }
  }

  /* -------------------------------- dialogs ------------------------------- */

  private openReadyDialog(force = false): void {
    if (!force && this.shell.isDialogOpen("ready")) return;
    this.shell.hideDialog("ready");
    const session = this.session;
    const S = session.state;
    const level = session.level;
    const first =
      S.firstStrike === "players"
        ? "Coin toss: you strike first (+25% damage for 3s)."
        : "Coin toss: the gang ambushes you - defend!";
    const rules = [
      "Move & jump to the gate. Knock out every foe in the block to open it.",
      "Hold ATTACK to auto-chain a 3-hit combo; the third hit launches. Attack in the air = flying kick.",
      "SHIFT taps into a dash (i-frames) and holds into a guard - the first frames parry.",
      `Land ${COMBO_NEED} hits to charge the SPECIAL. Attack a stunned foe to GRAB and throw them.`,
      "Guard + ATTACK throws your weapon. Barrels drop power-ups or explode.",
      'Watch the "!" - attacks are telegraphed. Jump or guard, then punish.',
    ];
    const difficultyRow = h(
      "div",
      { class: "shell-cheats" },
      ...DIFFICULTY_KEYS.map((key) =>
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.session.setDifficulty(key);
              this.openReadyDialog(true);
            },
          },
          key === session.difficulty ? `\u2022 ${DIFFICULTIES[key].label}` : DIFFICULTIES[key].label,
        ),
      ),
    );
    this.shell.showDialog("ready", {
      title: `LEVEL ${session.levelIndex} \u00b7 ${level.name.toUpperCase()}`,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${level.areas.length} blocks \u00b7 par ${S.par}s \u00b7 KO target ${level.target.ko}. ${first}`,
        }),
        h("ul", {}, rules.map((line) => h("li", { text: line }))),
        h("p", {
          class: "shell-cheat-note",
          text: `Difficulty - score x${DIFFICULTIES[session.difficulty].score}:`,
        }),
        difficultyRow,
        h("p", {
          class: "shell-cheat-note",
          text: `Best ${session.bestScore} \u00b7 clears ${session.clears} \u00b7 daily best ${session.dailyBest} (streak ${session.dailyStreak}). O menu, H help, M sound, B touch pad.`,
        }),
      ),
      actions: [
        {
          label: session.endless ? "Start endless" : "START",
          variant: "primary",
          onClick: () => this.startRun(),
        },
        { label: "Daily challenge", onClick: () => this.startDaily() },
        { label: "Choose level", onClick: () => this.hooks.onLevels() },
      ],
    });
  }

  private startRun(): void {
    this.shell.hideDialog("ready");
    this.synth.sfx("start");
    this.session.start();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  private showResult(result: BeatEmUpResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    if (result.daily) {
      actions.push({ label: "Replay daily", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Choose level", onClick: () => this.hooks.onLevels() });
    } else if (result.won) {
      actions.push({
        label: result.endless ? "Next stage" : result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({ label: "Choose level", onClick: () => this.hooks.onLevels() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Choose level", onClick: () => this.hooks.onLevels() });
    }

    const lines: string[] = [];
    const stars = `${"\u2605".repeat(result.stars)}${"\u2606".repeat(3 - result.stars)}`;
    if (result.won) {
      lines.push(
        `Level ${result.level} \u00b7 ${result.name} cleared in ${result.timeSec.toFixed(1)}s (par ${result.par}s) \u00b7 KO ${result.kos}.`,
      );
      if (result.parHit) lines.push("TARGET BEATEN! You cleared under par.");
      lines.push(`Medals ${stars} \u00b7 best rank ${result.rank} \u00b7 ${DIFFICULTIES[result.difficulty].label} difficulty.`);
      lines.push(
        result.level === CAMPAIGN_LEVELS
          ? "Endless 101+ unlocked."
          : result.endless
            ? "Endless continues."
            : `Next: LEVEL ${result.level + 1} \u00b7 ${levelName(result.level + 1)}.`,
      );
    } else {
      lines.push(`The gang dropped you in block ${this.session.state.areaIdx + 1} of level ${result.level}.`);
      lines.push("Apples, guards and specials help a lot.");
    }
    if (result.daily) {
      lines.push(`Daily challenge \u00b7 best today ${result.dailyBest} \u00b7 streak ${result.dailyStreak} day${result.dailyStreak === 1 ? "" : "s"}.`);
    }
    for (const name of result.achievements) lines.push(`Achievement unlocked: ${name}!`);
    if (result.cheated) lines.push("Cheats used - best score not saved.");
    else if (result.newBest) lines.push(`New best score: ${result.bestScore}!`);

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Score" }), h("span", { text: String(result.score) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Best" }), h("span", { text: String(result.bestScore) })),
      h("div", { class: "shell-stat" }, h("b", { text: "KO" }), h("span", { text: String(result.kos) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Rank" }), h("span", { text: result.rank })),
    );

    this.shell.showDialog("result", {
      title: result.won ? (result.endless ? "Endless clear" : "Kingpin dethroned") : "Knocked out",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.3) : 0;
    const availW = Math.max(160, width - margin * 2);
    const availH = Math.max(180, height - margin * 2 - padReserve);
    const overhead = CHROME_TOP + HUD_H + GAP + GAP + STATUS_H + 4;
    const fit = Math.min((availW - FRAME * 2) / VIEW_W, (availH - overhead) / VIEW_H);
    const s = clamp(integerScale(fit) || fit, 0.1, 3);
    const boardW = Math.max(64, Math.round(VIEW_W * s));
    const boardH = Math.max(32, Math.round(VIEW_H * s));
    const winW = boardW + FRAME * 2;
    const winH = overhead + boardH;
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + Math.max(0, (availH - winH) / 2));
    const boardX = winX + FRAME;
    const boardY = winY + CHROME_TOP + HUD_H + GAP;
    this.projection = { s, ox: boardX, oy: boardY };
    this.windowBox = { x: winX, y: winY, w: winW, h: winH };
    this.boardBox = { x: boardX, y: boardY, w: boardW, h: boardH };
    this.statusBox = { x: boardX, y: boardY + boardH + GAP, w: boardW, h: STATUS_H };

    const hudY = winY + CHROME_TOP;
    const hudGap = 3;
    const hpW = Math.round(boardW * 0.34);
    const comboW = Math.round(boardW * 0.22);
    const scoreW = Math.round(boardW * 0.22);
    const wpnW = Math.max(24, boardW - hpW - comboW - scoreW - hudGap * 3);
    this.hudWells = {
      hp: { x: boardX, y: hudY, w: hpW, h: HUD_H },
      combo: { x: boardX + hpW + hudGap, y: hudY, w: comboW, h: HUD_H },
      score: { x: boardX + hpW + comboW + hudGap * 2, y: hudY, w: scoreW, h: HUD_H },
      wpn: { x: boardX + hpW + comboW + scoreW + hudGap * 3, y: hudY, w: wpnW, h: HUD_H },
    };

    const groundY = boardY + Math.round(GROUND_Y * s);
    this.desk?.setPosition(0, 0).setSize(width, height);
    this.sky?.setPosition(boardX, boardY).setSize(boardW, Math.max(1, groundY - boardY));
    this.street?.setPosition(boardX, groundY).setSize(boardW, Math.max(1, boardH - (groundY - boardY)));

    this.titleText?.setPosition(winX + 22, winY + 3 + Math.floor(TITLE_H / 2));
    this.levelText?.setVisible(winW >= 380).setPosition(winX + winW - 8, winY + 3 + Math.floor(TITLE_H / 2));

    const place = (text: Phaser.GameObjects.Text | null, box: Box): void => {
      text?.setPosition(box.x + 5, box.y + 3);
    };
    place(this.hpText, this.hudWells.hp);
    place(this.comboText, this.hudWells.combo);
    place(this.scoreText, this.hudWells.score);
    place(this.wpnText, this.hudWells.wpn);

    this.statusText?.setPosition(this.statusBox.x + 6, this.statusBox.y + Math.floor(STATUS_H / 2));
    this.hintText
      ?.setVisible(boardW >= 620)
      .setPosition(this.statusBox.x + this.statusBox.w - 6, this.statusBox.y + Math.floor(STATUS_H / 2));

    this.camX = clamp(this.camX, 0, Math.max(0, this.session.state.world - VIEW_W));
    this.drawChrome();
    this.drawHud();
    this.updateStatus();
  }

  /** Stage pixel for a world x (camera applied). */
  private sx(x: number): number {
    return Math.round(this.projection.ox + (x - this.camX) * this.projection.s + this.shakeX);
  }

  /** Stage pixel for a world y. */
  private sy(y: number): number {
    return Math.round(this.projection.oy + y * this.projection.s + this.shakeY);
  }

  /** Stage pixel for a fixed view-space x (background layers). */
  private vx(x: number): number {
    return Math.round(this.projection.ox + x * this.projection.s);
  }

  /** Stage pixel for a fixed view-space y. */
  private vy(y: number): number {
    return Math.round(this.projection.oy + y * this.projection.s);
  }

  /* -------------------------------- camera -------------------------------- */

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(target - this.camX) > 900) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shakeX = Math.sin(this.clockMs * 0.12) * this.shake;
    this.shakeY = Math.cos(this.clockMs * 0.15) * this.shake * 0.6;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  }

  /* -------------------------------- events -------------------------------- */

  private handleEvents(events: readonly SimEvent[]): void {
    for (const event of events) this.handleEvent(event);
  }

  private handleEvent(event: SimEvent): void {
    if (event.type === "hit") {
      if (this.options.sparks) this.sparks(event.x ?? 0, event.y ?? 0, event.kill ? VGA.yellow : VGA.red, event.kill ? 10 : 6);
      if (this.options.numbers) {
        this.addTxt(event.x ?? 0, (event.y ?? 0) - 14, String(event.dmg ?? 0), event.boss ? C.reward : VGA.white, 14);
      }
      this.shakeFor(event.kill ? 4 : 1.6);
      if (event.kill) this.hitStop = Math.max(this.hitStop, 0.05);
      this.synth.sfx(event.kill ? "ko" : "hit");
    } else if (event.type === "ko") {
      this.parts.push(part({ kind: "corpse", x: event.x ?? 0, y: GROUND_Y, ft: event.ft ?? "punk", dir: hash01(event.x ?? 0) < 0.5 ? -1 : 1, life: 0.9 }));
      this.addTxt(event.x ?? 0, GROUND_Y - 84, `+${event.score ?? 0}`, C.reward, 14);
    } else if (event.type === "special") {
      this.ring(event.x ?? 0, event.y ?? 0, VGA.cyan, 95);
      if (this.options.sparks) this.sparks(event.x ?? 0, event.y ?? 0, VGA.cyan, 14);
      this.shakeFor(7);
      this.hitStop = Math.max(this.hitStop, 0.07);
      this.synth.sfx("special");
    } else if (event.type === "hurt") {
      this.hurtFlash = 0.22;
      this.shakeFor(3.5);
      if (this.options.numbers) this.addTxt(event.x ?? 0, GROUND_Y - 90, `-${event.dmg ?? 0}`, C.danger, 14);
      this.synth.sfx("hurt");
    } else if (event.type === "down") {
      this.addTxt(event.x ?? 0, GROUND_Y - 96, "DOWN!", C.danger, 16);
      this.synth.sfx("down");
    } else if (event.type === "revive") {
      this.addTxt(event.x ?? 0, GROUND_Y - 96, "REVIVED", VGA.green, 14);
      this.synth.sfx("pickup");
    } else if (event.type === "crate") {
      this.shards(event.x ?? 0, GROUND_Y - 16, MIX.brownLight);
      if (event.power) this.addTxt(event.x ?? 0, GROUND_Y - 58, POWER_LABELS[event.power], C.accent, 12);
      else this.addTxt(event.x ?? 0, GROUND_Y - 58, WEAPONS[event.w ?? "bat"].label.toUpperCase(), C.accent, 12);
      if (event.secret) this.showBanner("SECRET STASH", "Rare gear found");
      this.synth.sfx("pickup");
    } else if (event.type === "apple") {
      this.sparks(event.x ?? 0, GROUND_Y - 30, VGA.green, 6);
      this.addTxt(event.x ?? 0, GROUND_Y - 58, "HEAL", VGA.lime, 12);
      this.synth.sfx("apple");
    } else if (event.type === "break") {
      this.shards(event.x ?? 0, GROUND_Y - 46, VGA.gray);
      this.addTxt(event.x ?? 0, GROUND_Y - 70, "BROKE", VGA.gray, 12);
      this.synth.sfx("break");
    } else if (event.type === "gate") {
      this.gateAnim.set(event.idx ?? 0, 0);
      this.showBanner("BLOCK CLEAR", "GO - the gate is open");
      this.synth.sfx("gate");
    } else if (event.type === "area") {
      this.showBanner(`BLOCK ${(event.idx ?? 0) + 1}`, String(event.name ?? "").toUpperCase());
    } else if (event.type === "ready") {
      this.addTxt(event.x ?? 0, GROUND_Y - 100, "SPECIAL READY", C.accent, 12);
      this.synth.sfx("ready");
    } else if (event.type === "jump") {
      this.dust(event.x ?? 0, GROUND_Y);
      this.synth.sfx("jump");
    } else if (event.type === "land") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "charge") {
      this.shakeFor(3);
      this.synth.sfx("charge");
    } else if (event.type === "bossStun") {
      this.addTxt(event.x ?? 0, GROUND_Y - 110, "PUNISH!", C.reward, 16);
    } else if (event.type === "sweep") {
      this.ring(event.x ?? 0, event.y ?? 0, VGA.red, 100);
      this.shakeFor(4);
    } else if (event.type === "throw") {
      this.synth.sfx("throw");
    } else if (event.type === "rockland") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "first") {
      const players = event.who === "players";
      this.showBanner(players ? "YOU STRIKE FIRST" : "GANG AMBUSH!", players ? "+25% damage for 3 seconds" : "They move first - defend!");
    } else if (event.type === "win") {
      this.confetti();
      this.synth.sfx("win");
    } else if (event.type === "lose") {
      this.synth.sfx("lose");
    } else if (event.type === "dash") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "parry") {
      this.sparks(event.x ?? 0, GROUND_Y - 48, VGA.white, 8);
      this.addTxt(event.x ?? 0, GROUND_Y - 96, "PARRY!", VGA.white, 14);
      this.hitStop = Math.max(this.hitStop, 0.06);
      this.shakeFor(2);
      this.synth.sfx("ready");
    } else if (event.type === "rank") {
      this.addTxt(event.x ?? 0, GROUND_Y - 110, `RANK ${event.rank ?? ""}`, C.reward, 16);
      this.synth.sfx("ready");
    } else if (event.type === "grab") {
      this.addTxt(event.x ?? 0, GROUND_Y - 80, "GRAB", C.accent, 12);
    } else if (event.type === "power") {
      this.sparks(event.x ?? 0, GROUND_Y - 40, VGA.cyan, 8);
      this.addTxt(event.x ?? 0, GROUND_Y - 70, event.name ?? "POWER", C.accent, 12);
      this.synth.sfx("pickup");
    } else if (event.type === "barrel") {
      this.shards(event.x ?? 0, GROUND_Y - 18, MIX.brownLight);
      this.shakeFor(5);
      this.hitStop = Math.max(this.hitStop, 0.04);
      this.synth.sfx("break");
    } else if (event.type === "blink") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "slam") {
      this.ring(event.x ?? 0, event.y ?? GROUND_Y - 16, VGA.red, 130);
      this.shakeFor(6);
      this.synth.sfx("charge");
    }
  }

  /** Screen shake respects the game option and the reduced-motion preference. */
  private shakeFor(amount: number): void {
    if (!this.options.shake || motionReduced()) return;
    this.shake = Math.min(12, this.shake + amount);
  }

  /* ------------------------------- effects -------------------------------- */

  private sparks(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 220;
      this.parts.push(
        part({ kind: "spark", x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.3, color }),
      );
    }
  }

  private dust(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      this.parts.push(
        part({
          kind: "dust",
          x: x + (Math.random() * 16 - 8),
          y: y - 2,
          vx: Math.random() * 60 - 30,
          vy: -20 - Math.random() * 40,
          r: 3 + Math.random() * 3,
          life: 0.4,
          color: VGA.silver,
        }),
      );
    }
  }

  private shards(x: number, y: number, color: number): void {
    for (let i = 0; i < 8; i += 1) {
      this.parts.push(
        part({
          kind: "shard",
          x,
          y,
          vx: Math.random() * 240 - 120,
          vy: -80 - Math.random() * 160,
          life: 0.6,
          color,
        }),
      );
    }
  }

  private ring(x: number, y: number, color: number, r1: number): void {
    this.parts.push(part({ kind: "ring", x, y, r1, life: 0.35, color }));
  }

  private confetti(): void {
    const colors = [VGA.cyan, VGA.lime, VGA.yellow, VGA.magenta, VGA.white];
    for (let i = 0; i < 50; i += 1) {
      this.parts.push(
        part({
          kind: "confetti",
          x: this.camX + Math.random() * VIEW_W,
          y: -10 - Math.random() * 60,
          vx: Math.random() * 80 - 40,
          vy: 60 + Math.random() * 120,
          life: 2.2,
          color: colors[i % colors.length] ?? VGA.cyan,
        }),
      );
    }
  }

  private addTxt(x: number, y: number, text: string, color: number, size: 12 | 14 | 16): void {
    this.floaters.push({ x, y, text, color, size, t: 0, life: 0.8 });
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      if (p.kind === "spark") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.9;
        p.vy *= 0.9;
      } else if (p.kind === "dust") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === "shard" || p.kind === "confetti") {
        p.vy += (p.kind === "shard" ? 700 : 260) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > MAX_PARTS) this.parts.splice(0, this.parts.length - MAX_PARTS);
    for (const f of this.floaters) {
      f.t += dt;
      f.y -= 30 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    for (const [key, value] of this.gateAnim) this.gateAnim.set(key, value + dt);
  }

  private showBanner(title: string, sub: string): void {
    this.banner = { title, sub, until: this.clockMs + 2000 };
  }

  private updateBanner(): void {
    const remaining = this.banner.until - this.clockMs;
    const raw = remaining <= 0 ? 0 : remaining < 400 ? remaining / 400 : 1;
    const alpha = Math.floor(raw * 4) / 4;
    const g = this.bannerG;
    if (g) g.clear();
    const title = this.bannerText;
    const sub = this.bannerSub;
    if (!title || !sub) return;
    if (alpha <= 0 || !this.banner.title) {
      title.setAlpha(0);
      sub.setAlpha(0);
      return;
    }
    title.setText(this.banner.title);
    sub.setText(this.banner.sub);
    const s = this.projection.s;
    const cx = this.vx(VIEW_W / 2);
    const cy = this.vy(VIEW_H * 0.14);
    const maxW = Math.max(120, Math.round(VIEW_W * s) - 8);
    const boxW = Math.min(
      maxW,
      Math.max(Math.round(170 * Math.max(0.6, s)), Math.max(this.banner.title.length * 15, this.banner.sub.length * 8) + 40),
    );
    const boxH = 66;
    const board = this.boardBox;
    const bx = clamp(Math.round(cx - boxW / 2), board.x + 2, Math.max(board.x + 2, board.x + board.w - boxW - 2));
    const by = clamp(Math.round(cy - 32), board.y + 2, Math.max(board.y + 2, board.y + board.h - boxH - 2));
    if (g && remaining > 160) {
      hardShadow(g, bx, by, boxW, boxH, 2);
      bevelRect(g, bx, by, boxW, boxH, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
      pixelRect(g, bx + 3, by + 3, boxW - 6, boxH - 6, TITLE);
      pixelRect(g, bx + 3, by + boxH - 7, boxW - 6, 1, TITLE_DEEP);
    }
    title.setAlpha(alpha).setPosition(bx + Math.round(boxW / 2), by + 22);
    sub.setAlpha(alpha).setPosition(bx + Math.round(boxW / 2), by + 47);
  }

  /* ------------------------------- rendering ------------------------------ */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.drawHud();
    this.renderFloaters();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const now = this.clockMs;
    const left = this.vx(0);
    const width = Math.round(VIEW_W * s);
    const horizon = GROUND_Y - 8;

    // Haze seam above the rooftops: stepped VGA dither bands, never a gradient.
    ditherFill(g, left, this.vy(horizon - 60), width, Math.round(60 * s), SKY, HAZE, DITHER.check25, 4);
    ditherFill(g, left, this.vy(horizon - 12), width, Math.round(12 * s), SKY, MIX.deepPurple, DITHER.check50, 2);

    // Stars: 1-2px VGA specks with a stepped twinkle.
    for (let i = 0; i < 48; i += 1) {
      const x = (((hash01(i) * VIEW_W - this.camX * 0.04) % VIEW_W) + VIEW_W) % VIEW_W;
      const y = hash01(i + 37) * (horizon - 90);
      const phase = Math.floor(now / 380 + i) % 5;
      if (phase === 0) continue;
      const size = phase === 1 ? Math.max(1, Math.round(2 * s)) : Math.max(1, Math.round(s));
      pixelRect(g, this.vx(x), this.vy(y), size, size, phase === 1 ? VGA.white : STAR);
    }

    // Moon: a chunky VGA disc with crater steps and a dithered halo.
    const moonX = this.vx(VIEW_W - 120 - this.camX * 0.02);
    const moonY = this.vy(64);
    const moonR = Math.max(3, Math.round(16 * s));
    ditherEllipse(g, moonX, moonY, moonR + Math.max(3, Math.round(7 * s)), moonR + Math.max(3, Math.round(7 * s)), MIX.inkMuted, {
      cellX: 4,
      cellY: 4,
    });
    pixelEllipse(g, moonX, moonY, moonR, moonR, MOON);
    pixelEllipse(
      g,
      moonX - Math.round(moonR * 0.35),
      moonY - Math.round(moonR * 0.3),
      Math.max(1, Math.round(moonR * 0.3)),
      Math.max(1, Math.round(moonR * 0.3)),
      MOON_SHADE,
    );
    pixelRect(
      g,
      moonX + Math.round(moonR * 0.2),
      moonY + Math.round(moonR * 0.2),
      Math.max(1, Math.round(moonR * 0.25)),
      Math.max(1, Math.round(moonR * 0.25)),
      MOON_SHADE,
    );

    this.drawSkyline(g);
    this.drawLamps(g);
    this.drawGround(g);
  }

  /** Three parallax layers of stepped VGA rooftops. */
  private drawSkyline(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const ground = this.vy(GROUND_Y);
    const layers = [
      { parallax: 0.12, step: 90, minH: 60, varH: 70, color: FAR_BUILDING, light: MIX.deepPurple, windows: 0 },
      { parallax: 0.3, step: 130, minH: 90, varH: 90, color: MID_BUILDING, light: MIX.inkMuted, windows: 1 },
      { parallax: 0.55, step: 180, minH: 50, varH: 60, color: NEAR_BUILDING, light: MIX.deepGray, windows: 2 },
    ] as const;
    for (const layer of layers) {
      const off = this.camX * layer.parallax;
      const k0 = Math.floor(off / layer.step) - 1;
      const k1 = Math.ceil((off + VIEW_W) / layer.step) + 1;
      for (let k = k0; k <= k1; k += 1) {
        const x = this.vx(k * layer.step - off);
        const w = Math.round((layer.step - 18) * s);
        if (w < 4) continue;
        const bh = Math.round((layer.minH + hash01(k * 3.7 + layer.step) * layer.varH) * s);
        const top = ground - bh;
        const stepH = Math.max(2, Math.round(6 * s));
        // Stepped roofline instead of a smooth silhouette.
        pixelRect(g, x, top + stepH * 2, w, bh - stepH * 2, layer.color);
        pixelRect(g, x + Math.round(w * 0.18), top + stepH, Math.round(w * 0.64), stepH, layer.color);
        pixelRect(g, x + Math.round(w * 0.32), top, Math.round(w * 0.36), stepH, layer.color);
        pixelRect(g, x, top + stepH * 2, w, 1, layer.light);
        pixelLine(g, x + Math.floor(w / 2), top, x + Math.floor(w / 2), top - Math.max(2, Math.round(8 * s)), layer.color, 1);
        if (layer.windows > 0 && s >= 0.5) {
          const cellW = Math.max(6, Math.round(16 * s));
          const cellH = Math.max(8, Math.round(22 * s));
          const cols = Math.max(1, Math.floor(w / cellW));
          const rows = Math.max(1, Math.floor(bh / cellH));
          for (let wy = 0; wy < rows; wy += 1) {
            for (let wx = 0; wx < cols; wx += 1) {
              const lit = hash01(k * 13.1 + wy * 3.1 + wx + layer.step);
              if (lit < 0.5) continue;
              const wxX = x + Math.round(8 * s) + wx * cellW;
              const wyY = top + stepH * 2 + Math.round(10 * s) + wy * cellH;
              if (wyY + Math.round(6 * s) > ground - 4) continue;
              pixelRect(g, wxX, wyY, Math.max(2, Math.round(5 * s)), Math.max(2, Math.round(6 * s)), lit > 0.82 ? WINDOW_LIT : WINDOW_DIM);
            }
          }
        }
      }
    }
  }

  private drawLamps(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const ground = this.vy(GROUND_Y);
    const step = 320;
    const headH = Math.round(118 * s);
    for (let k = Math.floor(this.camX / step); k <= Math.ceil((this.camX + VIEW_W) / step); k += 1) {
      const lx = this.vx(k * step + 160 - this.camX);
      const poleW = Math.max(1, Math.round(2 * s));
      pixelLine(g, lx, ground, lx, ground - headH, LAMP_POLE, poleW + 1);
      pixelLine(g, lx, ground - headH, lx + Math.round(12 * s), ground - headH, LAMP_POLE, poleW);
      const hx = lx + Math.round(13 * s);
      const hy = ground - headH;
      bevelRect(g, hx - 2, hy - 2, Math.max(5, Math.round(7 * s)), Math.max(4, Math.round(5 * s)), {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      pixelRect(g, hx, hy, Math.max(2, Math.round(3 * s)), Math.max(2, Math.round(3 * s)), LAMP_LIGHT);
      // Hard-edged light cone via scanline dither.
      ditherPolygon(
        g,
        [
          [hx, hy + Math.round(3 * s)],
          [hx - Math.round(34 * s), ground],
          [hx + Math.round(34 * s), ground],
        ],
        LAMP_LIGHT,
        { rowStep: 5, period: 8, duty: 3 },
      );
    }
  }

  private drawGround(g: Phaser.GameObjects.Graphics): void {
    const s = this.projection.s;
    const ground = this.vy(GROUND_Y);
    const width = Math.round(VIEW_W * s);
    const left = this.vx(0);
    // Raised curb with a sunken groove under it.
    pixelRect(g, left, ground, width, Math.max(2, Math.round(3 * s)), CURB_LIGHT);
    pixelRect(g, left, ground + Math.max(2, Math.round(3 * s)), width, Math.max(1, Math.round(2 * s)), CHROME_DARK);
    const tickStep = 26;
    const tickOff = ((this.camX % tickStep) + tickStep) % tickStep;
    for (let x = -tickOff; x < VIEW_W; x += tickStep) {
      pixelRect(g, this.vx(x), ground + Math.max(5, Math.round(7 * s)), Math.max(2, Math.round(8 * s)), 1, CURB);
    }
    // Road lane dashes, scrolled with the camera.
    const laneY = ground + Math.round(34 * s);
    const dashStep = 90;
    const dashOff = ((this.camX % dashStep) + dashStep) % dashStep;
    const dashW = Math.max(6, Math.round(34 * s));
    const dashH = Math.max(2, Math.round(3 * s));
    for (let x = -dashOff; x < VIEW_W; x += dashStep) {
      pixelRect(g, this.vx(x), laneY, dashW, dashH, LANE);
      pixelRect(g, this.vx(x), laneY + dashH, dashW, Math.max(1, Math.round(s)), MIX.deepOlive);
    }
    // Manhole covers: dithered ellipses on the asphalt.
    for (let k = Math.floor(this.camX / 420) - 1; k <= Math.ceil((this.camX + VIEW_W) / 420); k += 1) {
      const mx = this.vx(k * 420 + 60 - this.camX);
      ditherEllipse(g, mx, ground + Math.round(20 * s), Math.max(3, Math.round(9 * s)), Math.max(1, Math.round(3 * s)), MIX.inkMuted, {
        cellX: 2,
        cellY: 2,
      });
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const S = this.session.state;
    const L = this.session.level;
    const s = this.projection.s;
    const groundY = this.sy(GROUND_Y);

    // Gates between blocks.
    for (let i = 0; i < L.areas.length - 1; i += 1) {
      const area = L.areas[i];
      if (!area) continue;
      const gx = this.sx(area.x1 - 56);
      if (gx < -100 || gx > this.scale.width + 100) continue;
      const open = !!S.cleared[i];
      const animValue = this.gateAnim.get(i);
      const anim = animValue !== undefined ? clamp(animValue / 0.6, 0, 1) : open ? 1 : 0;
      this.drawGate(g, gx, groundY, s, open, anim, i === S.areaIdx);
    }

    // Crates.
    for (const crate of S.crates) {
      if (crate.taken) continue;
      const x = this.sx(crate.x);
      if (x < -50 || x > this.scale.width + 50) continue;
      this.drawCrate(g, x, groundY, s, crate.w, crate.power, crate.secret);
    }

    // Breakable barrels and timed steam vents.
    for (const barrel of S.barrels) {
      if (barrel.taken) continue;
      const x = this.sx(barrel.x);
      if (x < -50 || x > this.scale.width + 50) continue;
      this.drawBarrel(g, x, groundY, s);
    }
    for (const hazard of S.hazards) {
      const x = this.sx(hazard.x);
      if (x < -60 || x > this.scale.width + 60) continue;
      const active = ((S.t + hazard.phase) % Math.max(0.5, hazard.period)) < 0.9;
      this.drawVent(g, x, groundY, s, active);
    }

    // Apples.
    for (const apple of S.apples) {
      if (apple.taken) continue;
      const x = this.sx(apple.x);
      if (x < -30 || x > this.scale.width + 30) continue;
      this.drawApple(g, x, groundY, s, S.t, apple.x);
    }

    // Corpses first, so live fighters draw on top.
    for (const p of this.parts) {
      if (p.kind !== "corpse") continue;
      const progress = clamp(p.t / p.life, 0, 1);
      const type = FOE_TYPES[p.ft];
      const tone = progress < 0.33 ? FOE_SKIN[p.ft] : progress < 0.66 ? FOE_SHADE[p.ft] : MIX.inkMuted;
      this.drawFighter(g, {
        x: this.sx(p.x),
        y: groundY,
        dir: p.dir,
        scale: type.scale * s,
        color: tone,
        shade: MIX.deepGray,
        down: true,
        downRot: Math.min(1, progress * 3) * 1.45,
        crown: p.ft === "boss",
      });
    }

    // Foes.
    for (const foe of S.foes) {
      const x = this.sx(foe.x);
      if (x < -90 || x > this.scale.width + 90) continue;
      this.drawFoe(g, foe, x, this.sy(foe.y), s);
    }

    // Players.
    for (const player of S.players) {
      const x = this.sx(player.x);
      if (x < -90 || x > this.scale.width + 90) continue;
      this.drawPlayer(g, player, x, groundY, s);
    }

    // Thrown rocks with a stepped pixel trail.
    for (const rock of S.rocks) {
      const x = this.sx(rock.x);
      if (x < -30 || x > this.scale.width + 30) continue;
      const y = this.sy(rock.y);
      for (let i = 4; i >= 1; i -= 1) {
        const size = Math.max(1, Math.round((6 - i) * s));
        pixelRect(
          g,
          Math.round(x - rock.vx * 0.02 * i),
          Math.round(y - rock.vy * 0.02 * i),
          size,
          size,
          i < 3 ? MIX.inkMuted : MIX.deepGray,
        );
      }
      pixelEllipse(g, x, y, Math.max(2, Math.round(5 * s)), Math.max(2, Math.round(5 * s)), VGA.gray);
      pixelEllipse(g, x - 1, y - 1, Math.max(1, Math.round(3 * s)), Math.max(1, Math.round(3 * s)), VGA.silver);
    }
  }

  private drawGate(
    g: Phaser.GameObjects.Graphics,
    gx: number,
    groundY: number,
    s: number,
    open: boolean,
    anim: number,
    current: boolean,
  ): void {
    const postW = Math.max(3, Math.round(8 * s));
    const postH = Math.max(20, Math.round(88 * s));
    const span = Math.max(12, Math.round(46 * s));
    const color = open ? C.reward : C.danger;
    const shade = open ? MIX.deepOlive : MIX.deepMaroon;
    for (const px of [gx, gx + span]) {
      hardShadow(g, px, groundY - postH, postW, postH, 2);
      bevelRect(g, px, groundY - postH, postW, postH, {
        fill: MIX.inkMuted,
        light: CHROME_LIGHT,
        dark: VGA.black,
        thickness: 1,
      });
      pixelRect(
        g,
        px + Math.max(1, Math.round(2 * s)),
        groundY - postH + Math.round(6 * s),
        Math.max(1, postW - Math.round(4 * s)),
        Math.max(2, postH - Math.round(12 * s)),
        MIX.deepGray,
      );
    }
    const bars = open ? Math.max(0, 3 - Math.ceil(anim * 3)) : 3;
    for (let bar = 0; bar < bars; bar += 1) {
      const by = groundY - Math.round((66 - bar * 22) * s);
      const bh = Math.max(2, Math.round(4 * s));
      ditherFill(g, gx + postW, by, span - postW, bh, color, shade, DITHER.check75, 2);
      pixelRect(g, gx + postW, by, span - postW, 1, VGA.white);
    }
    // Lock plate, or a blinking GO chevron once the block is clear.
    const plateW = Math.max(8, Math.round(14 * s));
    const plateH = Math.max(7, Math.round(11 * s));
    const plateX = Math.round(gx + span / 2 - plateW / 2);
    const plateY = groundY - Math.round(52 * s);
    bevelRect(g, plateX, plateY, plateW, plateH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const inner = Math.max(4, Math.round(6 * s));
    pixelRect(
      g,
      Math.round(plateX + (plateW - inner) / 2),
      Math.round(plateY + (plateH - inner) / 2),
      inner,
      inner,
      color,
    );
    if (open && current && Math.floor(this.clockMs / 240) % 2 === 0) {
      const ax = gx + span + Math.round(12 * s);
      const ay = groundY - Math.round(46 * s);
      const aw = Math.max(5, Math.round(10 * s));
      const ah = Math.max(4, Math.round(8 * s));
      fillPolygon(g, [[ax, ay - ah], [ax + aw, ay], [ax, ay + ah]], C.reward);
      fillPolygon(g, [[ax + aw + Math.round(4 * s), ay - ah], [ax + aw * 2 + Math.round(4 * s), ay], [ax + aw + Math.round(4 * s), ay + ah]], MIX.deepOlive);
    }
  }

  private drawCrate(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    s: number,
    weapon: WeaponKey,
    power?: PowerKey,
    secret?: boolean,
  ): void {
    const w = Math.max(10, Math.round(30 * s));
    const hgt = Math.max(9, Math.round(25 * s));
    const left = Math.round(x - w / 2);
    const top = groundY - hgt;
    ditherEllipse(g, x, groundY + Math.round(3 * s), Math.round(w * 0.7), Math.max(1, Math.round(3 * s)), VGA.black, {
      cellX: 2,
      cellY: 2,
    });
    hardShadow(g, left, top, w, hgt, 2);
    bevelRect(g, left, top, w, hgt, {
      fill: secret ? MIX.deepOlive : MIX.brown,
      light: secret ? C.reward : MIX.brownLight,
      dark: MIX.deepMaroon,
      thickness: Math.max(1, Math.round(2 * s)),
    });
    const t = Math.max(1, Math.round(2 * s));
    pixelLine(g, left + t, top + t, left + w - t, top + hgt - t, MIX.deepMaroon, 1);
    pixelLine(g, left + w - t, top + t, left + t, top + hgt - t, MIX.deepMaroon, 1);
    const cy = top + Math.round(hgt / 2);
    if (power) {
      // Power-ups get a glowing orb instead of a weapon silhouette.
      const r = Math.max(2, Math.round(6 * s));
      pixelEllipse(g, x, cy, r + 1, r + 1, VGA.black);
      pixelEllipse(g, x, cy, r, r, POWER_COLOR[power]);
      pixelEllipse(g, x - 1, cy - 1, Math.max(1, r - 2), Math.max(1, r - 2), VGA.white);
      return;
    }
    // Weapon icon stamped on the lid.
    const skin = WEAPON_SKIN[weapon];
    const len = Math.max(4, Math.round((weapon === "sword" || weapon === "sledge" ? 11 : weapon === "knife" ? 6 : 9) * s));
    const rise = Math.round(4 * s);
    pixelLine(g, x - len, cy + rise, x + len, cy - rise, VGA.black, Math.max(2, Math.round(5 * s)));
    pixelLine(g, x - len, cy + rise, x + len, cy - rise, skin.shaft, Math.max(1, Math.round(3 * s)));
    pixelLine(g, x, cy, x + len, cy - rise, skin.glint, 1);
  }

  private drawBarrel(g: Phaser.GameObjects.Graphics, x: number, groundY: number, s: number): void {
    const w = Math.max(9, Math.round(22 * s));
    const hgt = Math.max(9, Math.round(26 * s));
    const left = Math.round(x - w / 2);
    const top = groundY - hgt;
    ditherEllipse(g, x, groundY + Math.round(3 * s), Math.round(w * 0.7), Math.max(1, Math.round(3 * s)), VGA.black, {
      cellX: 2,
      cellY: 2,
    });
    hardShadow(g, left, top, w, hgt, 2);
    bevelRect(g, left, top, w, hgt, {
      fill: MIX.brown,
      light: MIX.brownLight,
      dark: MIX.deepMaroon,
      thickness: Math.max(1, Math.round(2 * s)),
    });
    const band = Math.max(1, Math.round(2 * s));
    for (const by of [top + Math.round(hgt * 0.24), top + Math.round(hgt * 0.7)]) {
      pixelRect(g, left, by, w, band, MIX.inkMuted);
      pixelRect(g, left, by, w, 1, VGA.silver);
    }
    pixelRect(g, left + Math.round(w * 0.3), top + band, Math.max(1, Math.round(2 * s)), hgt - band * 2, MIX.brownLight);
  }

  private drawVent(g: Phaser.GameObjects.Graphics, x: number, groundY: number, s: number, active: boolean): void {
    const w = Math.max(12, Math.round(28 * s));
    const left = Math.round(x - w / 2);
    const top = groundY - Math.max(2, Math.round(3 * s));
    pixelRect(g, left, top, w, Math.max(2, Math.round(3 * s)), VGA.gray);
    pixelRect(g, left, top, w, 1, VGA.silver);
    const rib = Math.max(2, Math.round(3 * s));
    for (let rx = left + 2; rx < left + w - 2; rx += rib * 2) {
      pixelRect(g, rx, top, rib, Math.max(1, Math.round(2 * s)), MIX.deepGray);
    }
    if (!active) return;
    const steamH = Math.max(8, Math.round(34 * s));
    ditherFill(g, left + 2, top - steamH, w - 4, steamH, VGA.silver, VGA.white, DITHER.check50, 2);
  }

  private drawApple(
    g: Phaser.GameObjects.Graphics,
    x: number,
    groundY: number,
    s: number,
    time: number,
    seed: number,
  ): void {
    const bob = Math.round(Math.sin(time * 3 + seed * 0.05) * 2 * s);
    const y = groundY - Math.round(13 * s) + bob;
    const r = Math.max(2, Math.round(6 * s));
    ditherEllipse(g, x, groundY + Math.round(2 * s), Math.max(3, Math.round(7 * s)), Math.max(1, Math.round(2 * s)), VGA.black, {
      cellX: 2,
      cellY: 2,
    });
    pixelEllipse(g, x, y, r, r, MIX.deepMaroon);
    pixelEllipse(g, x - 1, y - 1, Math.max(1, r - 1), Math.max(1, r - 1), C.danger);
    pixelRect(g, x - Math.max(1, Math.round(2 * s)), y - Math.max(1, Math.round(3 * s)), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)), VGA.white);
    pixelLine(g, x, y - r, x + Math.round(4 * s), y - r - Math.round(4 * s), VGA.green, Math.max(1, Math.round(2 * s)));
    pixelRect(g, x, y - r - Math.round(2 * s), 1, Math.max(2, Math.round(3 * s)), MIX.brown);
  }

  private drawFoe(g: Phaser.GameObjects.Graphics, foe: FoeState, x: number, groundY: number, s: number): void {
    const type = FOE_TYPES[foe.type];
    const scale = type.scale * s;
    const wind = foe.state === "wind" || foe.state === "tele" || foe.state === "sweepWind";
    const wobble = wind ? Math.round(Math.sin(this.clockMs / 25) * 1.4 * s) : 0;
    const stunned = foe.stun > 0;
    const baseSkin = this.options.colorblind ? CB_FOE_SKIN[foe.type] : FOE_SKIN[foe.type];
    const baseShade = this.options.colorblind ? VGA.black : FOE_SHADE[foe.type];
    const eliteTint =
      foe.elite === "volatile" ? VGA.yellow : foe.elite === "swift" ? VGA.lime : foe.elite === "armored" ? VGA.silver : null;
    this.drawFighter(g, {
      x: x + wobble,
      y: groundY,
      dir: foe.dir,
      scale,
      color: stunned ? C.reward : eliteTint ?? baseSkin,
      shade: stunned ? MIX.deepOlive : baseShade,
      walk: foe.walk,
      moving: foe.state === "charge" || (!wind && foe.state !== "stun"),
      wind,
      crown: foe.type === "boss",
      t: this.clockMs / 1000,
    });

    // Shield foes carry a plate on their front side.
    if (foe.type === "shield") {
      const plateW = Math.max(3, Math.round(6 * s));
      const plateH = Math.max(10, Math.round(30 * s));
      const plateX = Math.round(x + foe.dir * Math.round(13 * scale) - plateW / 2);
      bevelRect(g, plateX, Math.round(groundY - 42 * scale), plateW, plateH, {
        fill: VGA.blue,
        light: VGA.silver,
        dark: MIX.deepNavy,
        thickness: 1,
      });
    }

    // HP pip bar: a sunken VGA well over the head.
    const barW = Math.max(12, Math.round(26 * scale));
    const barH = Math.max(2, Math.round(4 * s));
    const barX = Math.round(x - barW / 2);
    const barY = Math.round(groundY - 78 * scale);
    pixelRect(g, barX - 1, barY - 1, barW + 2, barH + 2, VGA.black);
    this.miniBar(g, barX, barY, barW, barH, foe.hp / Math.max(1, foe.maxHp), stunned ? C.reward : baseSkin);

    // Shape badge for colourblind play, plus an elite marker.
    if (this.options.colorblind) {
      const badgeY = barY - Math.max(4, Math.round(7 * s));
      const arm = Math.max(2, Math.round(3 * s));
      if (foe.type === "slinger") {
        fillPolygon(g, [[x, badgeY - arm], [x + arm, badgeY + arm], [x - arm, badgeY + arm]], baseSkin);
      } else if (foe.type === "ninja") {
        fillPolygon(g, [[x, badgeY - arm], [x + arm, badgeY], [x, badgeY + arm], [x - arm, badgeY]], baseSkin);
      } else if (foe.type === "shield") {
        pixelRect(g, x - arm, badgeY - 1, arm * 2, Math.max(2, arm), baseSkin);
      } else if (foe.type === "brute") {
        pixelRect(g, x - arm, badgeY - arm, arm * 2, arm * 2, baseSkin);
      } else {
        pixelRect(g, x - 1, badgeY - 1, Math.max(2, arm), Math.max(2, arm), baseSkin);
      }
    }
    if (foe.elite) {
      const markY = barY - Math.max(9, Math.round(14 * s));
      const mark = Math.max(2, Math.round(3 * s));
      pixelRect(g, x - mark, markY, mark * 2, 1, VGA.yellow);
      pixelRect(g, x, markY - mark, 1, mark * 2, VGA.yellow);
    }

    // Telegraph: an exclamation mark built from two hard blocks.
    if (wind) {
      const color = foe.type === "boss" ? C.danger : C.reward;
      const ex = Math.round(x);
      const ey = Math.round(groundY - 92 * scale + Math.sin((this.clockMs / 1000) * 20) * 2 * s);
      const stem = Math.max(4, Math.round(8 * s));
      const thick = Math.max(2, Math.round(2 * s));
      pixelRect(g, ex - 1, ey, thick, stem, color);
      pixelRect(g, ex - 1, ey + stem + Math.max(1, Math.round(2 * s)), thick, thick, color);
      if (foe.type === "boss") {
        pixelRect(g, ex + Math.round(4 * s), ey, thick, stem, color);
        pixelRect(g, ex + Math.round(4 * s), ey + stem + Math.max(1, Math.round(2 * s)), thick, thick, color);
      }
      if (foe.state === "tele") {
        const ax = ex + foe.chargeDir * Math.round(26 * s);
        fillPolygon(
          g,
          [
            [ax, Math.round(groundY - 60 * s)],
            [ax + foe.chargeDir * Math.round(14 * s), Math.round(groundY - 52 * s)],
            [ax, Math.round(groundY - 44 * s)],
          ],
          color,
        );
      }
    }

    // Boss stun: stepped cross-stars orbiting the head.
    if (foe.type === "boss" && foe.state === "stun") {
      const phase = Math.floor(this.clockMs / 130) % 4;
      for (let k = 0; k < 2; k += 1) {
        const angle = (phase + k * 2) * (Math.PI / 2);
        const starX = Math.round(x + Math.cos(angle) * 13 * s);
        const starY = Math.round(groundY - 96 * scale + Math.sin(angle) * 4 * s);
        const arm = Math.max(1, Math.round(3 * s));
        pixelRect(g, starX - arm, starY, arm * 2 + 1, 1, C.reward);
        pixelRect(g, starX, starY - arm, 1, arm * 2 + 1, C.reward);
      }
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState, x: number, groundY: number, s: number): void {
    const y = this.sy(player.y);
    const now = this.clockMs;
    const skinDef = SKINS[this.session.skin] ?? SKINS[0]!;
    const skin = player.i === 0 ? skinDef.color : (PLAYER_SKIN[player.i] ?? VGA.cyan);
    const shade = player.i === 0 ? skinDef.shade : (PLAYER_SHADE[player.i] ?? MIX.deepTeal);
    if (player.down) {
      this.drawFighter(g, { x, y: groundY, dir: player.dir, scale: s, color: VGA.gray, shade: MIX.deepGray, down: true });
      this.downLabel
        ?.setVisible(true)
        .setPosition(x, Math.round(groundY - 34 * s))
        .setText(this.session.state.coop ? "DOWN - CLEAR BLOCK TO REVIVE" : "DOWN");
      return;
    }
    this.downLabel?.setVisible(false);

    const specialReady =
      player.combo >= COMBO_NEED - (this.session.state.boons.includes("fury") ? 1 : 0) || this.session.state.cheats.infSp;
    if (specialReady) {
      const pulse = Math.floor(now / 160) % 2;
      pixelEllipseOutline(
        g,
        x,
        Math.round(groundY + 6 * s),
        Math.round((18 + pulse * 3) * s),
        Math.max(2, Math.round(5 * s)),
        skin,
        Math.max(1, Math.round(2 * s)),
      );
      pixelEllipseOutline(g, x, Math.round(groundY + 6 * s), Math.round(10 * s), Math.max(1, Math.round(3 * s)), VGA.white, 1);
    }

    const blinking = player.invuln > 0 && player.hurtT <= 0 && Math.floor(now / 90) % 2 === 0;
    const buffs: number[] = [];
    if (player.shieldT > 0) buffs.push(VGA.cyan);
    if (player.speedT > 0) buffs.push(VGA.lime);
    if (player.powerT > 0) buffs.push(VGA.magenta);
    buffs.forEach((color, k) => {
      pixelRect(g, Math.round(x - 8 * s + k * 6 * s), Math.round(groundY - 84 * s), Math.max(2, Math.round(4 * s)), Math.max(2, Math.round(4 * s)), color);
    });
    if (player.guarding) {
      const gx = x + player.dir * Math.round(16 * s);
      pixelEllipseOutline(
        g,
        gx,
        Math.round(groundY - 34 * s),
        Math.max(3, Math.round(9 * s)),
        Math.max(5, Math.round(24 * s)),
        player.guardT <= PARRY_WINDOW ? VGA.white : VGA.cyan,
        Math.max(1, Math.round(2 * s)),
      );
    }
    if (player.dashT > 0) {
      for (let k = 1; k <= 3; k += 1) {
        pixelRect(
          g,
          x - player.dashDir * k * Math.max(3, Math.round(7 * s)),
          Math.round(groundY - 30 * s),
          Math.max(2, Math.round(4 * s)),
          Math.max(2, Math.round(8 * s)),
          k === 1 ? VGA.white : MIX.inkMuted,
        );
      }
    }
    this.drawFighter(g, {
      x,
      y,
      dir: player.dir,
      walk: player.walk,
      moving: player.moving,
      air: player.y < GROUND_Y - 1,
      atk: player.atk ? { id: player.atk.id, t: player.atk.t, dur: player.atk.dur } : null,
      hurt: player.hurtT > 0,
      scale: s,
      color: player.hurtT > 0 || blinking ? VGA.white : skin,
      shade,
      weapon: player.weapon ? player.weapon.key : null,
      t: now / 1000,
    });
  }

  /** Stickman built from integer pixel limbs with a beveled head. */
  private drawFighter(g: Phaser.GameObjects.Graphics, o: FighterDraw): void {
    const s = Math.max(0.1, o.scale || 1);
    const d = o.dir || 1;
    const x = Math.round(o.x);
    const y = Math.round(o.y);
    const down = !!o.down;
    const angle = down ? d * (o.downRot ?? 1.45) : 0;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rot = (px: number, py: number): [number, number] => {
      if (!angle) return [Math.round(px), Math.round(py)];
      const dx = px - x;
      const dy = py - y;
      return [Math.round(x + dx * cos - dy * sin), Math.round(y + dx * sin + dy * cos)];
    };

    const hip = y - 26 * s;
    const neck = y - 52 * s;
    const headC = y - 59 * s;
    const hr = Math.max(3, Math.round(7 * s));
    const atk = o.atk;
    const q = atk ? clamp(atk.t / atk.dur, 0, 1) : 0;
    const ext = atk ? Math.sin(q * Math.PI) : 0;
    const lean = atk ? d * 4 * s * ext : o.hurt ? -d * 5 * s : 0;
    const sx = x + lean;

    if (!down) {
      ditherEllipse(g, x, Math.round(this.sy(GROUND_Y) + 7 * s), Math.max(4, Math.round(12 * s)), Math.max(1, Math.round(3 * s)), VGA.black, {
        cellX: 2,
        cellY: 2,
      });
    }

    const color = o.color;
    const shade = o.shade ?? MIX.deepGray;
    const thick = Math.max(2, Math.round(3 * s));

    const limb = (
      from: [number, number],
      elbow: [number, number],
      hand: [number, number],
      tone: number,
      weight: number,
    ): void => {
      const a = rot(from[0], from[1]);
      const b = rot(elbow[0], elbow[1]);
      const c = rot(hand[0], hand[1]);
      pixelLine(g, a[0], a[1], b[0], b[1], VGA.black, weight + 2);
      pixelLine(g, b[0], b[1], c[0], c[1], VGA.black, weight + 2);
      pixelLine(g, a[0], a[1], b[0], b[1], tone, weight);
      pixelLine(g, b[0], b[1], c[0], c[1], tone, weight);
    };

    // Legs: back leg in shade, front leg in the team colour.
    const air = !!o.air;
    const swing = o.moving && !air ? Math.sin((o.walk || 0) * 11) * 7 * s : 0;
    const kick = !!atk && (atk.id === "kick" || atk.id === "air");
    let k1: [number, number];
    let f1: [number, number];
    let k2: [number, number];
    let f2: [number, number];
    if (kick) {
      k1 = [x + d * (6 + 10 * ext) * s, hip + 8 * s];
      f1 = [x + d * (10 + 26 * ext) * s, hip + (air ? 10 : 4) * s - 4 * ext * s];
      k2 = [x - d * 5 * s, hip + 12 * s];
      f2 = [x - d * 7 * s, air ? hip + 20 * s : y];
    } else if (air) {
      k1 = [x + d * 7 * s, hip + 9 * s];
      f1 = [x + d * 3 * s, hip + 18 * s];
      k2 = [x - d * 4 * s, hip + 10 * s];
      f2 = [x - d * 8 * s, hip + 17 * s];
    } else {
      k1 = [x - 3 * s + swing * 0.5, hip + 13 * s];
      f1 = [x - 6 * s + swing, y];
      k2 = [x + 3 * s - swing * 0.5, hip + 13 * s];
      f2 = [x + 6 * s - swing, y];
    }
    limb([x, hip], k2, f2, shade, thick);
    limb([x, hip], k1, f1, color, thick);

    // Torso runs from neck to hip under the head.
    const [nx, ny] = rot(sx, neck);
    const [px, py] = rot(x, hip);
    pixelLine(g, nx, ny, px, py, VGA.black, thick + 2);
    pixelLine(g, nx, ny, px, py, color, thick);

    // Head: layered runs make a hard top-left bevel, no outline curve.
    const [hx, hy] = rot(sx, headC);
    pixelEllipse(g, hx, hy, hr + 1, hr + 1, VGA.black);
    pixelEllipse(g, hx, hy, hr, hr, shade);
    pixelEllipse(g, hx - 1, hy - 1, hr, hr, color);
    pixelEllipse(g, hx - 2, hy - 2, Math.max(1, Math.round(hr * 0.35)), Math.max(1, Math.round(hr * 0.35)), VGA.white);

    // Arms: same poses as the legacy renderer, drawn as pixel limbs.
    const shx = sx;
    const shy = neck + 4 * s;
    const punch = !!atk && (atk.id === "jab" || atk.id === "cross");
    let e1: [number, number];
    let h1: [number, number];
    let e2: [number, number];
    let h2: [number, number];
    if (atk && atk.id === "special") {
      const spin = q * Math.PI * 4;
      h1 = [shx + Math.cos(spin) * 22 * s, shy + Math.sin(spin) * 10 * s];
      h2 = [shx - Math.cos(spin) * 22 * s, shy - Math.sin(spin) * 10 * s];
      e1 = [(shx + h1[0]) / 2, (shy + h1[1]) / 2];
      e2 = [(shx + h2[0]) / 2, (shy + h2[1]) / 2];
    } else if (punch) {
      h1 = [x + d * (8 + 22 * ext) * s, shy + 2 * s];
      e1 = [x + d * (4 + 10 * ext) * s, shy + 5 * s];
      h2 = [x - d * 7 * s, shy + 10 * s];
      e2 = [x - d * 9 * s, shy + 5 * s];
    } else if (o.wind) {
      const wob = Math.sin((o.t || 0) * 40) * 1.5 * s;
      h1 = [x + d * 7 * s + wob, neck - 13 * s];
      e1 = [x + d * 9 * s, neck - 2 * s];
      h2 = [x - d * 8 * s, shy + 9 * s];
      e2 = [x - d * 9 * s, shy + 4 * s];
    } else if (o.hurt) {
      h1 = [x - d * 12 * s, shy - 4 * s];
      e1 = [x - d * 6 * s, shy + 2 * s];
      h2 = [x - d * 4 * s, shy + 10 * s];
      e2 = [x - d * 8 * s, shy + 6 * s];
    } else {
      const armSwing = o.moving ? Math.sin((o.walk || 0) * 11 + Math.PI) * 5 * s : 0;
      h1 = [x + d * 8 * s + armSwing, shy + 11 * s];
      e1 = [x + d * 5 * s + armSwing * 0.5, shy + 6 * s];
      h2 = [x - d * 6 * s - armSwing, shy + 11 * s];
      e2 = [x - d * 4 * s - armSwing * 0.5, shy + 6 * s];
    }
    limb([shx, shy], e2, h2, shade, thick);
    limb([shx, shy], e1, h1, color, thick);

    if (o.weapon) {
      const skin = WEAPON_SKIN[o.weapon];
      const weaponLength =
        (o.weapon === "sword" || o.weapon === "sledge" ? 26 : o.weapon === "knife" ? 12 : o.weapon === "nunchaku" ? 14 : 18) * s;
      const bladeAngle = punch ? -0.15 : -0.5;
      const tipX = h1[0] + d * weaponLength * Math.cos(bladeAngle);
      const tipY = h1[1] + weaponLength * Math.sin(bladeAngle);
      const [wx, wy] = rot(h1[0], h1[1]);
      const [tx, ty] = rot(tipX, tipY);
      pixelLine(g, wx, wy, tx, ty, VGA.black, Math.max(2, Math.round(5 * s)));
      pixelLine(g, wx, wy, tx, ty, skin.shaft, Math.max(1, Math.round(3 * s)));
      pixelLine(g, wx, wy, Math.round((wx + tx) / 2), Math.round((wy + ty) / 2), skin.glint, 1);
    }

    if (o.crown) {
      const [cx, cy] = rot(sx, headC - hr - Math.max(2, Math.round(4 * s)));
      stampSprite(g, CROWN, { Y: C.reward }, cx, cy, Math.max(1, Math.round(s)));
    }
  }

  /**
   * One beveled VGA block with hard highlight/shade edges - the mini well used
   * inside HP bars.
   */
  private miniBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    fraction: number,
    color: number,
  ): void {
    const w = Math.max(2, Math.round(width));
    const hgt = Math.max(2, Math.round(height));
    pixelRect(g, x, y, w, hgt, MIX.deepGray);
    pixelRect(g, x, y, w, 1, MIX.inkMuted);
    const filled = Math.round((w - 2) * clamp(fraction, 0, 1));
    const segment = Math.max(2, Math.round(hgt));
    for (let sx = 0; sx < filled; sx += segment) {
      pixelRect(g, x + 1 + sx, y + 1, Math.min(segment - 1, filled - sx), hgt - 2, color);
    }
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;

    for (const p of this.parts) {
      if (p.kind === "corpse") continue;
      const progress = clamp(p.t / p.life, 0, 1);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (p.kind === "spark") {
        const size = progress < 0.4 ? Math.max(2, Math.round(4 * s)) : Math.max(1, Math.round(2 * s));
        const color = progress < 0.4 ? p.color : progress < 0.7 ? VGA.yellow : MIX.inkMuted;
        pixelRect(g, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, color);
        if (progress < 0.5) {
          const arm = Math.max(2, Math.round(6 * s));
          pixelLine(g, x, y, x + arm, y, color, 1);
          pixelLine(g, x, y, x - arm, y, color, 1);
          pixelLine(g, x, y, x, y + arm, color, 1);
          pixelLine(g, x, y, x, y - arm, color, 1);
        }
      } else if (p.kind === "dust") {
        ditherEllipse(
          g,
          x,
          y,
          Math.max(2, p.r * (1 + progress) * s),
          Math.max(1, p.r * 0.6 * (1 + progress) * s),
          progress < 0.5 ? VGA.silver : VGA.gray,
          { cellX: 2, cellY: 2 },
        );
      } else if (p.kind === "shard" || p.kind === "confetti") {
        const w = Math.max(2, Math.round((p.kind === "shard" ? 5 : 4) * s));
        const hh = Math.max(2, Math.round((p.kind === "shard" ? 3 : 2) * s));
        const tilt = Math.floor((p.t * 12 + p.x) % 4);
        if (tilt === 0 || tilt === 2) pixelRect(g, x, y, w, hh, p.color);
        else pixelRect(g, x, y, hh, w, p.color);
      } else if (p.kind === "ring") {
        const eased = 1 - (1 - progress) * (1 - progress);
        const radius = Math.round((10 + (p.r1 - 10) * eased) * s);
        const color = progress < 0.4 ? p.color : progress < 0.7 ? VGA.white : MIX.inkMuted;
        pixelEllipseOutline(g, x, y, radius, Math.max(2, Math.round(radius * 0.35)), color, Math.max(1, Math.round(2 * s)));
      }
    }

    // Boss bar: a chrome well with segmented red pips.
    const boss = this.session.state.foes.find((foe) => foe.type === "boss");
    if (boss) {
      const bx = this.vx(8);
      const by = this.vy(8);
      const bw = this.vx(VIEW_W - 8) - bx;
      const bh = Math.max(12, Math.round(18 * s));
      bevelRect(g, bx, by, bw, bh, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
      wellRect(g, bx + 2, by + 2, bw - 4, bh - 4, WELL, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
      const labelW = Math.max(56, Math.round(70 * s));
      const barX = bx + labelW;
      const barW = Math.max(4, bw - labelW - 6);
      const barY = by + 5;
      const barH = Math.max(2, bh - 10);
      const segW = 5;
      const segments = Math.max(1, Math.floor(barW / segW));
      const filled = Math.round(segments * clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1));
      for (let i = 0; i < segments; i += 1) {
        const color = i >= segments - 2 ? VGA.white : i < filled ? C.danger : MIX.deepMaroon;
        pixelRect(g, barX + i * segW, barY, Math.max(2, segW - 1), barH, color);
      }
      this.bossLabel?.setVisible(true).setText(BOSS_LABELS[boss.bossKind ?? "kingpin"]).setPosition(bx + 6, by + Math.floor(bh / 2));
    } else {
      this.bossLabel?.setVisible(false);
    }

    // Hurt flash: a stepped dithered frame, never a translucent wash.
    if (this.hurtFlash > 0) {
      const box = this.boardBox;
      const band = Math.max(3, Math.round(9 * s));
      const step = Math.floor(this.hurtFlash * 24) % 2 === 0;
      const base = step ? C.danger : VGA.maroon;
      ditherFill(g, box.x, box.y, box.w, band, base, VGA.black, DITHER.check50, 2);
      ditherFill(g, box.x, box.y + box.h - band, box.w, band, base, VGA.black, DITHER.check50, 2);
      ditherFill(g, box.x, box.y, band, box.h, base, VGA.black, DITHER.check50, 2);
      ditherFill(g, box.x + box.w - band, box.y, band, box.h, base, VGA.black, DITHER.check50, 2);
    }
  }

  private renderFloaters(): void {
    for (let i = 0; i < this.floaterTexts.length; i += 1) {
      const node = this.floaterTexts[i];
      if (!node) continue;
      const floater = this.floaters[i];
      if (!floater) {
        node.setAlpha(0);
        continue;
      }
      const progress = clamp(floater.t / floater.life, 0, 1);
      node
        .setText(floater.text)
        .setPosition(this.sx(floater.x), this.sy(floater.y) - Math.floor(progress * 30))
        .setColor(hex(floater.color))
        .setFontSize(floater.size)
        .setAlpha(1 - Math.floor(progress * 4) / 4);
    }
  }

  /* -------------------------------- chrome -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const box = this.windowBox;
    if (box.w <= 0) return;
    hardShadow(g, box.x + 2, box.y + 2, box.w, box.h, 3);
    bevelRect(g, box.x, box.y, box.w, box.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, box.x + 3, box.y + 3, box.w - 6, TITLE_H, TITLE);
    pixelRect(g, box.x + 3, box.y + 3 + TITLE_H - 1, box.w - 6, 1, TITLE_DEEP);
    stampSprite(g, TITLE_ICON, { A: VGA.cyan }, box.x + 12, box.y + 3 + Math.floor(TITLE_H / 2), 1);

    const board = this.boardBox;
    wellRect(g, board.x - 2, board.y - 2, board.w + 4, board.h + 4, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (const well of Object.values(this.hudWells)) {
      wellRect(g, well.x, well.y, well.w, well.h, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    const status = this.statusBox;
    wellRect(g, status.x, status.y, status.w, status.h, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** In-canvas HUD: HP segments and combo pips inside their sunken wells. */
  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const me = this.session.state.players[0];

    const hp = this.hudWells.hp;
    if (hp.w > 0) {
      const fraction = me ? clamp(me.hp / Math.max(1, me.maxHp), 0, 1) : 0;
      const barY = hp.y + HUD_H - 8;
      const barW = hp.w - 8;
      pixelRect(g, hp.x + 4, barY, barW, 5, MIX.deepGray);
      const segW = 5;
      const segments = Math.max(1, Math.floor(barW / segW));
      const filled = Math.round(segments * fraction);
      const color = fraction > 0.5 ? VGA.green : fraction > 0.25 ? C.reward : C.danger;
      for (let i = 0; i < filled; i += 1) pixelRect(g, hp.x + 4 + i * segW, barY, segW - 1, 5, color);
      pixelRect(g, hp.x + 4, barY, barW, 1, VGA.white);
    }

    const combo = this.hudWells.combo;
    if (combo.w > 0) {
      const need = COMBO_NEED - (this.session.state.boons.includes("fury") ? 1 : 0);
      const count = Math.min(need, me?.combo ?? 0);
      const pip = 7;
      const gap = 3;
      const total = need * pip + (need - 1) * gap;
      const startX = combo.x + Math.max(4, Math.floor((combo.w - total) / 2));
      const pipY = combo.y + HUD_H - 10;
      for (let i = 0; i < need; i += 1) {
        const px = startX + i * (pip + gap);
        if (i < count) {
          pixelRect(g, px, pipY, pip, pip, C.accent);
          pixelRect(g, px, pipY, pip, 1, VGA.white);
        } else {
          pixelRect(g, px, pipY, pip, pip, MIX.deepGray);
          pixelRect(g, px, pipY, pip, 1, MIX.inkMuted);
        }
      }
    }

    const wpn = this.hudWells.wpn;
    if (wpn.w > 0 && me?.weapon) {
      const max = WEAPONS[me.weapon.key].dur;
      const fraction = clamp(me.weapon.dur / Math.max(1, max), 0, 1);
      const barW = wpn.w - 8;
      const barY = wpn.y + HUD_H - 8;
      pixelRect(g, wpn.x + 4, barY, barW, 3, MIX.deepGray);
      pixelRect(g, wpn.x + 4, barY, Math.max(1, Math.round(barW * fraction)), 3, fraction > 0.4 ? VGA.silver : C.danger);
    }
  }

  /* --------------------------------- HUD ---------------------------------- */

  private updateStatus(): void {
    const S = this.session.state;
    const cleared = S.cleared.filter(Boolean).length;
    const target = this.session.level.target.ko;
    const phase = S.phase === "play" ? "FIGHT" : S.phase === "ready" ? "READY" : S.phase === "win" ? "CLEAR!" : "K.O.";
    const area = this.session.level.areas[S.areaIdx]?.name ?? this.session.level.name;
    const text = `BLOCK ${cleared}/${S.cleared.length} \u00b7 KO ${S.kos}/${target} \u00b7 ${this.session.endless ? "ENDLESS" : `L${S.levelNum}`} \u00b7 ${area.toUpperCase()} \u00b7 ${phase}`;
    const budget = Math.max(10, Math.floor((this.statusBox.w - (this.hintText?.visible ? 200 : 12)) / 7));
    this.statusText?.setText(text.length > budget ? `${text.slice(0, Math.max(1, budget - 2))}..` : text);
  }

  private updateHud(): void {
    const S = this.session.state;
    const me = S.players[0];
    const need = COMBO_NEED - (S.boons.includes("fury") ? 1 : 0);
    this.hpText?.setText(`HP ${Math.max(0, Math.ceil(me?.hp ?? 0))}/${me?.maxHp ?? 0}`);
    this.comboText?.setText(`CMB ${rankFor(me?.combo ?? 0).letter} ${Math.min(need, me?.combo ?? 0)}/${need}`);
    const scoreLine = `SCORE ${S.score}`;
    this.scoreText?.setText(
      scoreLine.length <= Math.floor((this.hudWells.score.w - 10) / 7) ? scoreLine : `SC ${Math.floor(S.score / 1000)}K`,
    );
    const weaponLabel = me?.weapon?.label.toUpperCase() ?? "";
    this.wpnText?.setText(
      me?.weapon
        ? this.hudWells.wpn.w >= 110
          ? `${weaponLabel} x${me.weapon.dur}`
          : `${weaponLabel.slice(0, 3)} ${me.weapon.dur}`
        : "WPN --",
    );
    this.levelText?.setText(`L${S.levelNum} \u00b7 ${this.session.level.name.toUpperCase()}`);
    this.updateStatus();
    this.drawHud();
  }
}
