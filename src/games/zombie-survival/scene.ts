/*
 * Phaser view for Zombie Survival. Rules and the simulation live in logic.ts
 * and the campaign state in session.ts; this file draws the arena in the
 * shared pixel kit (VGA palette, beveled tiles, stepped sprites), and turns
 * keyboard, pointer and touch-pad input into seat inputs.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { icon } from "../../app/components/icon";
import type { GameMenuData } from "../../engine/types";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherPolygon,
  fillPolygon,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  FLOOR_DITHER,
  SURVIVOR_PALETTES,
  SURVIVOR_ROWS,
  ZOMBIE_PALETTES,
  ZOMBIE_ROWS,
  cellNoise,
  drawWall,
  ditherOverlay,
  flipRows,
  hitPalette,
  stampIcon,
  stampRows,
  type SurvivorPalette,
} from "./art";
import {
  ABILITIES,
  CELL,
  COLS,
  H,
  PADS,
  RARITY,
  ROWS,
  SKILL_BY_ID,
  W,
  WEAPONS,
  clamp,
  type AbilityDef,
  type AbilityId,
  type CheatAction,
  type CheatFlags,
  type CheatKey,
  type InputState,
  type PlayerState,
  type SkillId,
  type ZombieState,
  tryDash,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { buildZombieGuide } from "./guide";
import type { ZombieOnlineInput } from "./online";
import { ZombieSession, type ZombieResult } from "./session";

const HUD_INTERVAL_MS = 120;
const ABILITY_KEYS = ["Q", "E", "F"] as const;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

/** A fading floor stain left where a zombie fell. */
interface Decal {
  x: number;
  y: number;
  r: number;
  born: number;
  color: number;
}

/** A short-lived stepped particle puff. */
interface Burst {
  x: number;
  y: number;
  born: number;
  kind: "spark" | "dust";
  color: number;
}

export interface ZombieSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

const C = cartridge("zombie-survival");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  outer: MIX.night,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  field: MIX.deepGray,
  fieldDeep: MIX.deepGreen,
  grid: MIX.deepOlive,
  gridStud: VGA.olive,
  obstacle: C.surface,
  obstacleLight: VGA.olive,
  obstacleDark: MIX.deepGray,
  ink: VGA.black,
  white: VGA.white,
  danger: VGA.red,
  dangerDeep: MIX.deepMaroon,
  boss: VGA.purple,
  bossLight: VGA.magenta,
  gold: VGA.yellow,
  green: VGA.green,
  lime: VGA.lime,
  cyan: VGA.cyan,
  blue: VGA.blue,
  blueDeep: MIX.deepNavy,
  brown: MIX.brown,
  brownLight: MIX.brownLight,
  gray: VGA.gray,
  silver: VGA.silver,
  silverLight: MIX.silverLight,
  olive: VGA.olive,
  magenta: VGA.magenta,
  yellow: VGA.yellow,
  blood: MIX.deepMaroon,
  bloodLight: VGA.maroon,
  pad: VGA.yellow,
  padDark: VGA.black,
} as const;

/** Every palette entry a snapped colour may land on. */
const PALETTE: readonly number[] = [...Object.values(VGA), ...Object.values(MIX)];

/** Nearest VGA/MIX colour, so every drawn pixel stays on the shared palette. */
function snap(css: string): number {
  const value = Number.parseInt(css.replace("#", ""), 16);
  if (!Number.isFinite(value)) return VGA.white;
  const r = (value >> 16) & 0xff;
  const green = (value >> 8) & 0xff;
  const b = value & 0xff;
  let best: number = VGA.white;
  let bestD = Number.POSITIVE_INFINITY;
  for (const candidate of PALETTE) {
    const dr = ((candidate >> 16) & 0xff) - r;
    const dg = ((candidate >> 8) & 0xff) - green;
    const db = (candidate & 0xff) - b;
    const d = dr * dr + dg * dg + db * db;
    if (d < bestD) {
      bestD = d;
      best = candidate;
    }
  }
  return best;
}

const WCOLOR: Record<string, number> = {
  bat: VGA.yellow,
  katana: VGA.silver,
  hammer: VGA.gray,
  spear: MIX.brown,
  pistol: VGA.cyan,
  shotgun: VGA.magenta,
  smg: VGA.lime,
  rifle: VGA.purple,
};

export class ZombieSurvivalScene extends Phaser.Scene {
  readonly session: ZombieSession;

  private readonly shell: GameShell;
  private readonly hooks: ZombieSceneHooks;

  private fieldTile: Phaser.GameObjects.TileSprite | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private frameG: Phaser.GameObjects.Graphics | null = null;
  private decalG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private lowHpText: Phaser.GameObjects.Text | null = null;
  private readonly popTexts = new Map<number, Phaser.GameObjects.Text>();

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private fieldBase = { x: 0, y: 0 };
  private bgKey = "";
  private reduceMotion = false;
  private readonly decals: Decal[] = [];
  private readonly bursts: Burst[] = [];
  private readonly seenZombies = new Map<number, { x: number; y: number; type: string }>();
  private readonly seenShots = new Set<number>();
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private started = false;
  private ready = false;

  private readonly keys = new Set<string>();
  private pointerAim: { x: number; y: number } | null = null;
  private pointerAttack = false;

  private draftSig = "";
  private draftTimerEl: HTMLElement | null = null;
  private draftTimerSegments: HTMLElement[] = [];
  private draftTimerLast = -1;
  private abilityBar: HTMLElement | null = null;
  private readonly abilityButtons = new Map<AbilityId, HTMLButtonElement>();
  private abilitySig = "";
  private toast = "";
  private toastT = 0;
  private lastCleared = 0;
  private lastWave = 0;
  private lastLevel = 0;
  private dashQueued = false;
  private castQueued: number | null = null;
  private onlineResultShown = false;

  constructor(shell: GameShell, hooks: ZombieSceneHooks) {
    super("zombie-survival");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ZombieSession({
      // Never emit HUD updates from the session constructor: `ready` is false
      // until create() has run and the scene is fully wired.
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(ART.outer);
    this.input.mouse?.disableContextMenu();
    const canvas = this.game.canvas;
    canvas.setAttribute("role", "img");
    canvas.setAttribute(
      "aria-label",
      "Zombie Survival arena. Move with WASD or arrow keys, attack with Space or click, dash with Shift. Touch pads appear on touch screens.",
    );
    this.reduceMotion =
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.frameG = this.add.graphics();
    this.fieldTile = this.add
      .tileSprite(0, 0, 1, 1, patternTexture(this, "zs-field-v2", ART.field, ART.fieldDeep, FLOOR_DITHER, 2))
      .setOrigin(0, 0);
    this.bgG = this.add.graphics();
    this.decalG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.navy), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.black)))
      .setOrigin(0.5)
      .setAlpha(0);
    this.bossLabel = this.add
      .text(0, 0, "THE ABOMINATION", pixelTextStyle(12, hex(VGA.magenta), { family: "display" }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.lime)))
      .setOrigin(0, 1)
      .setShadow(1, 1, "#000000", 0, true, true)
      .setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(VGA.yellow)))
      .setOrigin(0, 1)
      .setShadow(1, 1, "#000000", 0, true, true)
      .setAlpha(0);
    this.lowHpText = this.add
      .text(0, 0, "LOW HP", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0)
      .setAlpha(0);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.abilityBar = h("div", {
      class: "ability-bar",
      role: "group",
      "aria-label": "Abilities",
      hidden: true,
    });
    this.shell.setToolbarExtra(this.abilityBar);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.lastLevel = this.session.levelIndex;
    this.ready = true;
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.shell.setToolbarExtra(null);
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.keyboard?.off("blur", this.handleBlur, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const run = this.session.state;
    const draft = run.phase === "draft";
    const frozen = this.shell.isPaused() || (this.shell.isDialogOpen() && !draft);
    const online = this.session.online;
    if (online) {
      if (this.started && !frozen) {
        online.sendLocalInput(this.buildOnlineInput());
        online.update();
      }
      if (this.session.state.phase === "over" && !this.onlineResultShown) {
        this.onlineResultShown = true;
        this.showOnlineResult();
      }
    } else if (this.started && !frozen) {
      this.session.advance(dt, this.buildInput());
    }
    if (this.session.state.phase === "draft") this.syncDraftDialog();
    else if (this.shell.isDialogOpen("draft")) {
      this.shell.hideDialog("draft");
      this.draftSig = "";
      this.draftTimerEl = null;
      this.draftTimerSegments = [];
      this.draftTimerLast = -1;
    }
    this.noticeTransitions();
    if (this.toastT > 0) this.toastT = Math.max(0, this.toastT - dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.pointerAttack = false;
      this.castQueued = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
    this.updateHud();
  }

  restartLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.restart();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("draft");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.draftSig = "";
    this.session.newGame();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("start");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.next();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    if (this.session.online) return;
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    if (!this.session.cheatJump(Math.max(1, Math.floor(index)))) return;
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.session.online) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /** Host pressed Start in the room lobby. */
  startRoom(): void {
    this.shell.hideDialog("start");
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  /** Bestiary plus the full upgrade list; informational only. */
  guide(): void {
    this.shell.showDialog("guide", {
      title: "GUIDE",
      wide: true,
      body: buildZombieGuide(),
    });
  }

  get cheats(): CheatFlags {
    return this.session.state.cheats;
  }

  toggleCheat(key: CheatKey): void {
    if (this.session.online) return;
    this.session.setCheat(key);
    this.updateHud();
  }

  runCheatAction(action: CheatAction): void {
    if (this.session.online) return;
    this.session.runCheat(action);
    this.updateHud();
  }

  /* -------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.keyboard?.on("blur", this.handleBlur, this);
    this.input.keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isMainMenuOpen()) return;
    if (!this.started && !this.session.online) {
      this.startRun(this.session.levelIndex);
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerAim = this.toArena(pointer.x, pointer.y);
    if (pointer.rightButtonDown()) this.dash();
    else this.pointerAttack = true;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.pointerAim = this.toArena(pointer.x, pointer.y);
  }

  private handlePointerUp(): void {
    this.pointerAttack = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (this.shell.isMainMenuOpen()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
        event.preventDefault();
        if (!this.started && !this.session.online) this.startRun(this.session.levelIndex);
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this.dash();
        break;
      case "KeyQ":
        this.castQueued = 0;
        break;
      case "KeyE":
        this.castQueued = 1;
        break;
      case "KeyF":
        this.castQueued = 2;
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3": {
        const run = this.session.state;
        if (run.phase === "draft" && run.draft) {
          const id = run.draft.options[Number(event.code.slice(5)) - 1];
          if (id) this.pickSkill(id);
        }
        break;
      }
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handleBlur(): void {
    this.keys.clear();
    this.pointerAttack = false;
  }

  private pollPad(): void {
    if (this.shell.isMainMenuOpen()) return;
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "dash")) this.dash();
    if (!this.started && !this.session.online && this.shell.isControlDown(0, "hit")) {
      this.startRun(this.session.levelIndex);
    }
  }

  private buildInput(): InputState {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    const me = this.localPlayer();
    let aim: number | null = null;
    let aimMode: InputState["aimMode"] = "auto";
    if (this.pointerAim && me) {
      aim = Math.atan2(this.pointerAim.y - me.y, this.pointerAim.x - me.x);
      aimMode = "mouse";
    }
    const cast = this.castQueued;
    this.castQueued = null;
    return {
      mx: (right ? 1 : 0) - (left ? 1 : 0),
      my: (down ? 1 : 0) - (up ? 1 : 0),
      aim,
      atk: this.keys.has("Space") || this.pointerAttack || this.shell.isControlDown(0, "hit"),
      aimMode,
      cast,
    };
  }

  /** Scene input to the online wire format; a queued dash fires once. */
  private buildOnlineInput(): ZombieOnlineInput {
    const input = this.buildInput();
    const dash = this.dashQueued;
    this.dashQueued = false;
    return {
      type: "move",
      mx: input.mx,
      my: input.my,
      aim: input.aim,
      atk: input.atk,
      aimMode: input.aimMode,
      dash,
      cast: input.cast,
    };
  }

  private dash(): void {
    const me = this.localPlayer();
    if (me?.alive) this.spawnBurst(me.x, me.y, "dust", ART.frameDark);
    if (this.session.online) {
      this.dashQueued = true;
      return;
    }
    const run = this.session.state;
    const player = run.players[0];
    if (player) tryDash(run, player);
  }

  /** Adds one capped particle puff; drawing is derived from the clock. */
  private spawnBurst(x: number, y: number, kind: "spark" | "dust", color: number): void {
    this.bursts.push({ x, y, born: this.clockMs, kind, color });
    if (this.bursts.length > 60) this.bursts.shift();
  }

  private toArena(px: number, py: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((px - ox) / s, 0, W), y: clamp((py - oy) / s, 0, H) };
  }

  /* -------------------------------- dialogs ------------------------------- */

  menuData(): GameMenuData {
    const campaignLevel = Math.min(this.session.unlocked, CAMPAIGN_LEVELS);
    return {
      eyebrow: "Action",
      title: "Zombie Survival",
      tagline:
        "Roguelite arena: dodge telegraphed attacks, draft endless skill combos, grab weapon drops and survive the campaign or the endless tiers.",
      badges: ["Solo", "Co-op Room"],
      stats: [
        { label: "BEST SCORE", value: String(this.session.bestScore) },
        { label: "BEST LEVEL", value: String(Math.min(this.session.bestLevel, CAMPAIGN_LEVELS)) },
      ],
      progress: { label: "Campaign", value: campaignLevel, max: CAMPAIGN_LEVELS },
      actions: [
        {
          id: "continue",
          label: "Start / Continue",
          hint: `Level ${campaignLevel}`,
          primary: true,
          onSelect: () => this.startRun(campaignLevel),
        },
        {
          id: "endless",
          label: "Endless Mode",
          hint: "Roguelike, no level cap",
          onSelect: () => this.startEndless(),
        },
        { id: "level-1", label: "Level 1", onSelect: () => this.startRun(1) },
        {
          id: "guide",
          label: "Guide",
          hint: "Enemies, skills, powerups",
          keepOpen: true,
          onSelect: () => this.guide(),
        },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.hooks.onHelp() },
      ],
      note: "Progress saves automatically in this browser.",
    };
  }

  /** Endless is the same run loop pointed at the deterministic 101+ tiers. */
  private startEndless(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.startEndless();
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  private startRun(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.session.start(index);
    this.started = true;
    this.resetView();
    this.updateHud();
  }

  private syncDraftDialog(): void {
    const run = this.session.state;
    const draft = run.draft;
    if (!draft) return;
    const sig = `${draft.options.join(",")}|${JSON.stringify(draft.picks)}|${run.wave}|${run.levelNum}|${draft.nextAction.type}`;
    if (sig !== this.draftSig || !this.shell.isDialogOpen("draft")) {
      this.draftSig = sig;
      const me = this.localPlayer();
      const timer = h("p", { class: "draft-timer-label", text: "" });
      this.draftTimerEl = timer;
      this.draftTimerLast = -1;
      const segments = h("div", { class: "draft-timer", "aria-hidden": "true" });
      this.draftTimerSegments = Array.from({ length: 25 }, () => {
        const segment = h("i", { class: "draft-timer-seg", "data-on": "true" });
        segments.append(segment);
        return segment;
      });

      const cards = draft.options.map((id, position) => {
        const skill = SKILL_BY_ID[id];
        const level = me?.skills[id] ?? 0;
        const tone = RARITY[skill.rarity];
        const tag = h("span", { class: "draft-card-tag", text: tone.label });
        tag.style.background = tone.bg;
        tag.style.color = tone.fg;
        if (tone.pips > 0) {
          tag.append(
            h(
              "span",
              { class: "draft-card-pips", "aria-hidden": "true" },
              ...Array.from({ length: tone.pips }, () => h("i", {})),
            ),
          );
        }
        const button = h(
          "button",
          { class: "draft-card", type: "button", "data-rarity": skill.rarity },
          h("span", { class: "draft-card-key", text: String(position + 1) }),
          h("span", { class: "draft-card-icon" }, icon(skill.icon)),
          h("span", { class: "draft-card-name", text: skill.name }),
          tag,
          h("span", {
            class: "draft-card-level",
            text: level > 0 ? `Lv ${level} to ${level + 1}` : "New",
          }),
          h("span", { class: "draft-card-desc", text: skill.desc }),
        );
        button.addEventListener("click", () => this.pickSkill(id));
        return button;
      });

      this.shell.showDialog("draft", {
        title: "LEVEL UP",
        wide: true,
        body: h(
          "div",
          { class: "draft-window" },
          h("p", {
            class: "draft-kicker",
            text: `LEVEL ${this.session.levelIndex} - WAVE CLEARED`,
          }),
          h("p", {
            class: "draft-sub",
            text: "Pick one upgrade. Most stack; legendary cards are unique.",
          }),
          h("div", { class: "draft-cards" }, ...cards),
          segments,
          timer,
        ),
      });
      cards[0]?.focus();
    }
    if (this.draftTimerEl) {
      const remaining = Math.max(0, Math.ceil(draft.timer));
      if (remaining === this.draftTimerLast) return;
      this.draftTimerLast = remaining;
      const next =
        draft.nextAction.type === "nextLevel"
          ? `Next: level ${draft.nextAction.levelNum}`
          : `Next: wave ${run.waveIndex + 2}/${run.levelDef.waves.length}`;
      this.draftTimerSegments.forEach((segment, index) => {
        segment.dataset.on = index < remaining ? "true" : "false";
      });
      const bar = this.draftTimerSegments[0]?.parentElement;
      if (bar) bar.dataset.low = remaining <= 8 ? "true" : "false";
      this.draftTimerEl.textContent = `${next} - auto-pick in ${remaining}s (keys 1-3)`;
    }
  }

  private pickSkill(id: SkillId): void {
    if (this.session.online) {
      this.session.online.sendLocalInput({ type: "draft", skill: id });
      this.shell.hideDialog("draft");
      this.draftSig = "";
      this.draftTimerEl = null;
      this.draftTimerSegments = [];
      this.draftTimerLast = -1;
      return;
    }
    this.session.pickDraft(id);
    this.shell.hideDialog("draft");
    this.draftSig = "";
    this.draftTimerEl = null;
    this.draftTimerSegments = [];
    this.updateHud();
  }

  private showResult(result: ZombieResult): void {
    this.started = false;
    this.updateHud();
    const notes = [
      result.name,
      result.newBest ? "New best score!" : "",
      result.cheated ? "Cheats were used - best score was not saved." : "",
      result.endless
        ? "Endless run: campaign progress is unchanged."
        : `Unlocked level ${Math.min(this.session.unlocked, CAMPAIGN_LEVELS)}.`,
    ].filter(Boolean);
    this.shell.showDialog("result", {
      title: "The horde got you",
      wide: true,
      details: this.resultDetails(result),
      body: h("div", {}, ...notes.map((line) => h("p", { text: line }))),
      actions: [
        { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
        {
          label: "Start menu",
          onClick: () => {
            this.shell.hideDialog("result");
            this.hooks.onMenu();
          },
        },
      ],
    });
  }

  /** Big score plus a compact stat table; every value comes from the result. */
  private resultDetails(result: ZombieResult): HTMLElement {
    const level = result.endless
      ? `Endless ${result.level - CAMPAIGN_LEVELS}`
      : `${result.level}/${CAMPAIGN_LEVELS}`;
    const rows: Array<[string, string]> = [
      ["LEVEL", level],
      ["BEST", String(result.best)],
      ["KILLS", String(result.kills)],
      ["SKILLS", String(result.skills)],
    ];
    return h(
      "div",
      { class: "result-summary" },
      h(
        "div",
        { class: "result-summary-score" },
        h("span", { text: "SCORE" }),
        h("strong", { text: String(result.score) }),
        result.newBest ? h("i", { text: "NEW BEST" }) : null,
      ),
      h(
        "dl",
        { class: "result-stats" },
        ...rows.flatMap(([label, value]) => [
          h("dt", { text: label }),
          h("dd", { text: value }),
        ]),
      ),
    );
  }

  private showOnlineResult(): void {
    const run = this.session.state;
    const over = run.over;
    this.started = false;
    this.shell.showDialog("result", {
      title: over?.win ? "Arena cleared" : "The horde got you",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Level ${run.levelNum} - score ${over?.score ?? run.score} - kills ${over?.kills ?? run.kills}.`,
        }),
        h("p", { text: "The room run has ended. Leave the room to start another one." }),
      ),
      actions: [{ label: "Close", onClick: () => this.shell.hideDialog("result") }],
    });
    this.updateHud();
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    // Pads sit in flow below the board in portrait, so only landscape (where
    // they overlay the stage) needs to reserve vertical space.
    const padReserve =
      this.padVisible && height < width ? Math.min(170, height * 0.26) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / W, availableH / H), 0.1, 4);
    this.projection = {
      s,
      ox: Math.round(width / 2 - (W * s) / 2),
      oy: Math.round(margin + (availableH - H * s) / 2),
    };
    this.fieldBase = { x: Math.round(this.px(0)), y: Math.round(this.py(0)) };
    this.fieldTile
      ?.setPosition(this.fieldBase.x, this.fieldBase.y)
      .setSize(Math.max(1, Math.round(W * s)), Math.max(1, Math.round(H * s)));
    this.bgKey = "";
    this.drawFrame();
  }

  /** Silver bezel around the sunken playfield. Static until the next resize. */
  private drawFrame(): void {
    const g = this.frameG;
    if (!g) return;
    g.clear();
    const { width, height } = this.scale;
    const ax = Math.round(this.px(0));
    const ay = Math.round(this.py(0));
    const aw = Math.max(1, Math.round(W * this.projection.s));
    const ah = Math.max(1, Math.round(H * this.projection.s));

    pixelRect(g, 0, 0, Math.round(width), Math.round(height), ART.outer);

    // Hard offset shadow first, then the raised chrome covers all but 3px.
    pixelRect(g, ax - 3, ay - 3, aw + 12, ah + 12, VGA.black);
    bevelRect(g, ax - 6, ay - 6, aw + 12, ah + 12, {
      fill: ART.frame,
      raised: true,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 3,
    });
    bevelRect(g, ax - 2, ay - 2, aw + 4, ah + 4, {
      raised: false,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });

    // Corner screws: one light pixel top-left, one dark pixel bottom-right.
    for (const [sx, sy] of [
      [ax - 4, ay - 4],
      [ax + aw + 1, ay - 4],
      [ax - 4, ay + ah + 1],
      [ax + aw + 1, ay + ah + 1],
    ] as const) {
      pixelRect(g, sx, sy, 3, 3, ART.frameDark);
      pixelRect(g, sx, sy, 2, 2, ART.silverLight);
      pixelRect(g, sx + 2, sy + 2, 1, 1, VGA.black);
    }
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.applyShake();
    this.drawBackground();
    this.drawDecals();
    this.drawWorld();
    this.drawFx();
    this.drawTexts();
  }

  /** Stepped screen shake shared by every world layer, never by text. */
  private applyShake(): void {
    const run = this.session.state;
    let ox = 0;
    let oy = 0;
    if (!this.reduceMotion && run.shake > 0) {
      const amount = Math.min(3, Math.max(1, Math.round(run.shake * 14)));
      const step = Math.floor(this.clockMs / 44);
      const table = [
        [1, 0],
        [-1, 1],
        [0, -1],
        [1, 1],
        [-1, 0],
        [0, 1],
      ] as const;
      const pick = table[step % table.length] ?? [0, 0];
      ox = pick[0] * amount;
      oy = pick[1] * amount;
    }
    if (this.fieldTile) this.fieldTile.setPosition(this.fieldBase.x + ox, this.fieldBase.y + oy);
    this.bgG?.setPosition(ox, oy);
    this.entityG?.setPosition(ox, oy);
    this.fxG?.setPosition(ox, oy);
  }

  /** Stable fingerprint of everything the static arena layer depends on. */
  private backgroundKey(): string {
    const run = this.session.state;
    let hash = 0;
    for (const index of run.blocked) hash = (Math.imul(hash, 31) + index) | 0;
    return `${this.scale.width}x${this.scale.height}:${this.projection.s}:${this.projection.ox}:${this.projection.oy}:${run.blocked.length}:${hash}`;
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const key = this.backgroundKey();
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();
    const s = this.projection.s;
    const ax = Math.round(this.px(0));
    const ay = Math.round(this.py(0));
    const aw = Math.max(1, Math.round(W * s));
    const ah = Math.max(1, Math.round(H * s));

    // Major ticks every four cells: spatial reading without graph paper.
    for (let r = 4; r < ROWS; r += 4) {
      for (let c = 4; c < COLS; c += 4) {
        const x = Math.round(this.px(c * CELL));
        const y = Math.round(this.py(r * CELL));
        pixelRect(g, x - 2, y, 5, 1, ART.grid);
        pixelRect(g, x, y - 2, 1, 5, ART.grid);
      }
    }

    // Faded containment ring at the centre, dotted so it reads as a marking.
    const cx = Math.round(this.px(W / 2));
    const cy = Math.round(this.py(H / 2));
    const radius = Math.max(12, Math.round(72 * s));
    for (let angle = 0; angle < 360; angle += 10) {
      const rad = (angle * Math.PI) / 180;
      pixelRect(
        g,
        Math.round(cx + Math.cos(rad) * radius),
        Math.round(cy + Math.sin(rad) * radius),
        2,
        2,
        ART.grid,
      );
    }
    for (const [dx, dy] of [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ] as const) {
      pixelRect(g, cx + dx * radius - 1, cy + dy * radius - 1, 3, 3, ART.grid);
    }

    // Corner brackets inside the well.
    const bracket = Math.max(8, Math.round(18 * s));
    const corner = (x: number, y: number, sx: 1 | -1, sy: 1 | -1): void => {
      pixelRect(g, sx > 0 ? x : x - bracket, y, bracket, 2, ART.grid);
      pixelRect(g, x, sy > 0 ? y : y - bracket, 2, bracket, ART.grid);
    };
    corner(ax + 6, ay + 6, 1, 1);
    corner(ax + aw - 6, ay + 6, -1, 1);
    corner(ax + 6, ay + ah - 6, 1, -1);
    corner(ax + aw - 6, ay + ah - 6, -1, -1);

    // Sparse grime and moss keep the floor from reading as a flat void.
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const index = r * COLS + c;
        const roll = cellNoise(index, 3);
        if (roll > 0.09) continue;
        const gx = Math.round(this.px(c * CELL + 8 + cellNoise(index, 4) * 24));
        const gy = Math.round(this.py(r * CELL + 8 + cellNoise(index, 5) * 24));
        pixelRect(g, gx, gy, 4, 1, MIX.deepGray);
        if (roll < 0.04) pixelRect(g, gx + 1, gy + 1, 1, 2, VGA.green);
      }
    }

    // Stepped edge shading: two dither densities, never a gradient.
    const band = Math.max(3, Math.round(10 * s));
    const edge = Math.max(2, Math.round(4 * s));
    ditherOverlay(g, ax, ay, aw, band, VGA.black, DITHER.check25, 2);
    ditherOverlay(g, ax, ay + ah - band, aw, band, VGA.black, DITHER.check25, 2);
    ditherOverlay(g, ax, ay, band, ah, VGA.black, DITHER.check25, 2);
    ditherOverlay(g, ax + aw - band, ay, band, ah, VGA.black, DITHER.check25, 2);
    ditherOverlay(g, ax, ay, aw, edge, VGA.black, DITHER.check50, 2);
    ditherOverlay(g, ax, ay + ah - edge, aw, edge, VGA.black, DITHER.check50, 2);
    ditherOverlay(g, ax, ay, edge, ah, VGA.black, DITHER.check50, 2);
    ditherOverlay(g, ax + aw - edge, ay, edge, ah, VGA.black, DITHER.check50, 2);

    // Corner pads mark where the horde enters the containment zone.
    for (const [pc, pr] of PADS) {
      this.drawPad(
        g,
        Math.round(this.px(pc * CELL + CELL / 2)),
        Math.round(this.py(pr * CELL + CELL / 2)),
        s,
      );
    }

    // Blocked cells as raised props with a hard shadow and material variants.
    for (const index of this.session.state.blocked) {
      const c = index % COLS;
      const r = (index / COLS) | 0;
      drawWall(
        g,
        Math.round(this.px(c * CELL + 5)),
        Math.round(this.py(r * CELL + 5)),
        Math.max(2, Math.round((CELL - 10) * s)),
        index,
      );
    }
  }

  /** Quiet entry pad: dark well, olive frame, one inward arrow. */
  private drawPad(g: Phaser.GameObjects.Graphics, cx: number, cy: number, s: number): void {
    const size = Math.max(10, Math.round(CELL * s * 0.5));
    const half = Math.floor(size / 2);
    pixelRect(g, cx - half, cy - half, size, size, ART.ink);
    pixelRect(g, cx - half, cy - half, size, 1, ART.grid);
    pixelRect(g, cx - half, cy + half - 1, size, 1, ART.grid);
    pixelRect(g, cx - half, cy - half, 1, size, ART.grid);
    pixelRect(g, cx + half - 1, cy - half, 1, size, ART.grid);

    const dirX = Math.sign(W / 2 - cx) || 1;
    const dirY = Math.sign(H / 2 - cy) || 1;
    const len = Math.max(3, Math.round(7 * s));
    pixelLine(
      g,
      cx - dirX * len,
      cy - dirY * len,
      cx + dirX * len,
      cy + dirY * len,
      ART.pad,
      1,
    );
    pixelRect(g, cx + dirX * len - 1, cy + dirY * len - 1, 3, 3, ART.pad);
  }

  private drawWorld(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const run = this.session.state;
    const s = this.projection.s;
    const blink = Math.floor(this.clockMs * 0.012) % 2 === 0;

    this.trackDeaths();
    this.drawTelegraphs(g, s);

    /* items */
    for (const item of run.items) {
      if (item.t > 19 && Math.sin(item.t * 12) <= 0) continue;
      const x = Math.round(this.px(item.x));
      const y = Math.round(this.py(item.y + Math.sin(item.t * 3) * 2.5));
      pixelEllipse(
        g,
        x,
        Math.round(this.py(item.y) + Math.max(1, Math.round(9 * s))),
        Math.max(2, Math.round(8 * s)),
        Math.max(1, Math.round(2.5 * s)),
        ART.ink,
      );
      this.drawItem(g, item.type, item.wkey, x, y, s);
    }

    /* zombies */
    for (const zombie of run.zombies) {
      if (zombie.dead) continue;
      this.drawZombie(g, zombie, s);
    }

    /* orbiting blades */
    for (const player of run.players) {
      if (!player.alive || player.stats.orbits <= 0) continue;
      const n = player.stats.orbits;
      for (let i = 0; i < n; i += 1) {
        const a = run.time * 3.2 + (i * Math.PI * 2) / n;
        const bx = Math.round(this.px(player.x + Math.cos(a) * 34));
        const by = Math.round(this.py(player.y + Math.sin(a) * 34));
        const rr = Math.max(2, Math.round(7 * s));
        for (let dy = -rr; dy <= rr; dy += 2) {
          const span = Math.max(0, Math.round((1 - Math.abs(dy) / rr) * 2));
          pixelRect(g, bx - span, by + dy, span * 2 + 1, 2, dy < 0 ? ART.white : ART.silver);
        }
      }
    }

    /* summons orbit their owner */
    for (const player of run.players) {
      for (const summon of player.summons) {
        const spec = (ABILITIES[summon.ability] as AbilityDef).summon;
        if (!spec) continue;
        if (summon.t < 2 && Math.floor(this.clockMs / 180) % 2 === 0) continue;
        const sx = Math.round(this.px(summon.x));
        const sy = Math.round(this.py(summon.y));
        pixelEllipse(g, sx, sy + 4, 5, 2, ART.ink);
        stampIcon(g, spec.icon, sx, sy, 1, snap(spec.color));
        pixelRect(
          g,
          sx - 4,
          sy - 10,
          Math.max(1, Math.round(8 * clamp(summon.t / spec.life, 0, 1))),
          1,
          ART.lime,
        );
      }
    }

    /* player */
    for (const player of run.players) this.drawPlayer(g, player, s, blink);

    /* shots */
    const liveShots = new Set<number>();
    for (const shot of run.shots) {
      liveShots.add(shot.id);
      if (!this.seenShots.has(shot.id)) {
        this.seenShots.add(shot.id);
        this.spawnBurst(shot.x, shot.y, "spark", snap(shot.c));
      }
      const d = Math.hypot(shot.vx, shot.vy) || 1;
      const x1 = Math.round(this.px(shot.x - (shot.vx / d) * 6));
      const y1 = Math.round(this.py(shot.y - (shot.vy / d) * 6));
      const x2 = Math.round(this.px(shot.x + (shot.vx / d) * 6));
      const y2 = Math.round(this.py(shot.y + (shot.vy / d) * 6));
      pixelLine(g, x1, y1, x2, y2, snap(shot.c), Math.max(1, Math.round((shot.pierce > 0 ? 3 : 2.5) * s)));
      pixelRect(g, x2 - 1, y2 - 1, 3, 3, ART.white);
    }
    for (const id of this.seenShots) if (!liveShots.has(id)) this.seenShots.delete(id);

    /* aim reticle */
    const me = this.localPlayer();
    if (this.pointerAim && me?.alive && run.phase === "fight") {
      const rx = Math.round(this.px(this.pointerAim.x));
      const ry = Math.round(this.py(this.pointerAim.y));
      const rr = Math.max(4, Math.round(7 * s));
      pixelEllipseOutline(g, rx, ry, rr, rr, ART.yellow, 1);
      pixelRect(g, rx - rr - 3, ry, 3, 1, ART.yellow);
      pixelRect(g, rx + rr + 1, ry, 3, 1, ART.yellow);
      pixelRect(g, rx, ry - rr - 3, 1, 3, ART.yellow);
      pixelRect(g, rx, ry + rr + 1, 1, 3, ART.yellow);
      pixelRect(g, rx - 1, ry - 1, 3, 3, ART.white);
    }

    /* boss bar */
    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss) {
      const barW = Math.max(24, Math.round(Math.min(W * 0.7, 340) * s));
      const barH = Math.max(4, Math.round(7 * s));
      const barX = Math.round(this.px(W / 2) - barW / 2);
      const barY = Math.round(this.py(22));
      wellRect(g, barX - 3, barY - 3, barW + 6, barH + 6, ART.ink, {
        thickness: 2,
        light: ART.frameLight,
        dark: ART.frameDark,
      });
      pixelRect(g, barX, barY, barW, barH, ART.dangerDeep);
      const filled = Math.round(barW * clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1));
      pixelRect(g, barX, barY, filled, barH, ART.bossLight);
      pixelRect(g, barX, barY, filled, 2, ART.white);
      for (let notch = 8; notch < barW; notch += 8) {
        pixelRect(g, barX + notch, barY, 1, barH, ART.dangerDeep);
      }
    }
  }

  private drawItem(
    g: Phaser.GameObjects.Graphics,
    type: string,
    wkey: keyof typeof WEAPONS | null,
    x: number,
    y: number,
    s: number,
  ): void {
    const size = Math.max(10, Math.round(16 * s));
    const half = Math.floor(size / 2);
    const glint = Math.floor(this.clockMs / 260) % 2 === 0;
    const iconScale = Math.max(1, Math.round(s));

    // Hard shadow then a raised silver frame around a black well.
    pixelRect(g, x - half + 2, y - half + 2, size, size, ART.ink);
    bevelRect(g, x - half, y - half, size, size, {
      fill: ART.ink,
      light: ART.silver,
      dark: ART.frameDark,
      thickness: 1,
      raised: true,
    });

    if (type === "weapon") {
      const color = WCOLOR[wkey ?? "bat"] ?? ART.gold;
      const reach = Math.max(3, Math.round(size * 0.32));
      pixelLine(g, x - reach, y + reach, x + reach, y - reach, color, Math.max(1, Math.round(2 * s)));
      pixelRect(g, x - reach, y + reach, 2, 2, ART.white);
    } else if (type === "medkit") {
      stampIcon(g, "heart", x, y, iconScale, VGA.red);
    } else if (type === "ammo") {
      stampIcon(g, "package", x, y, iconScale, ART.gold);
    } else if (type === "gem") {
      stampIcon(g, "diamond", x, y, iconScale, ART.cyan);
    } else if (type === "nuke") {
      stampIcon(g, "spark", x, y, iconScale, ART.magenta);
    } else if (type === "shield") {
      stampIcon(g, "shield", x, y, iconScale, ART.cyan);
    } else if (type === "coffee") {
      stampIcon(g, "lightning", x, y, iconScale, ART.yellow);
    }

    if (glint) pixelRect(g, x - half + 1, y - half + 1, 2, 2, ART.white);
  }

  /** Floor arcs, stomp rings and charge lanes, drawn under every entity. */
  private drawTelegraphs(g: Phaser.GameObjects.Graphics, s: number): void {
    const pulse = Math.floor(this.clockMs / 120) % 2 === 0;
    for (const zombie of this.session.state.zombies) {
      if (zombie.dead) continue;
      const x = Math.round(this.px(zombie.x));
      const y = Math.round(this.py(zombie.y));

      if (zombie.st === "windup") {
        const reach = Math.max(8, Math.round((zombie.type === "boss" ? 70 : 36) * s));
        const half = zombie.type === "boss" ? 1 : 0.68;
        const points: Array<[number, number]> = [[x, y]];
        for (let i = 0; i <= 8; i += 1) {
          const a = zombie.dir - half + (2 * half * i) / 8;
          points.push([x + Math.cos(a) * reach, y + Math.sin(a) * reach]);
        }
        fillPolygon(g, points, ART.dangerDeep);
        ditherPolygon(g, points, ART.danger, { rowStep: 4, period: 6, duty: 2 });
        for (let i = 0; i <= 8; i += 1) {
          const a = zombie.dir - half + (2 * half * i) / 8;
          pixelRect(
            g,
            Math.round(x + Math.cos(a) * reach),
            Math.round(y + Math.sin(a) * reach),
            1,
            1,
            pulse ? ART.danger : ART.white,
          );
        }
      }

      if (zombie.type !== "boss") continue;

      if (zombie.st === "stompTele") {
        const ringR = Math.max(3, Math.round(95 * clamp(zombie.t / 0.8, 0, 1) * s));
        ditherEllipse(g, x, y, ringR, ringR, ART.dangerDeep, { cellX: 4, cellY: 4 });
        pixelEllipseOutline(g, x, y, ringR, ringR, ART.danger, Math.max(1, Math.round(2 * s)));
        pixelEllipseOutline(g, x, y, Math.max(2, ringR - 6), Math.max(2, ringR - 6), ART.white, 1);
      }

      if (zombie.st === "chargeTele" || zombie.st === "charge") {
        const ex = Math.round(x + Math.cos(zombie.dir) * 240 * s);
        const ey = Math.round(y + Math.sin(zombie.dir) * 240 * s);
        pixelLine(g, x, y, ex, ey, ART.dangerDeep, Math.max(2, Math.round(8 * s)));
        pixelLine(g, x, y, ex, ey, ART.danger, Math.max(1, Math.round(2 * s)));
        const sideX = -Math.sin(zombie.dir);
        const sideY = Math.cos(zombie.dir);
        for (let d = 24; d < 240 * s; d += 28) {
          const cx = x + Math.cos(zombie.dir) * d;
          const cy = y + Math.sin(zombie.dir) * d;
          const span = Math.max(2, Math.round(7 * s));
          const tip = Math.max(2, Math.round(5 * s));
          pixelLine(
            g,
            Math.round(cx - sideX * span),
            Math.round(cy - sideY * span),
            Math.round(cx + Math.cos(zombie.dir) * tip),
            Math.round(cy + Math.sin(zombie.dir) * tip),
            ART.danger,
            1,
          );
        }
      }
    }
  }

  private drawZombie(g: Phaser.GameObjects.Graphics, zombie: ZombieState, s: number): void {
    const x = Math.round(this.px(zombie.x));
    const y = Math.round(this.py(zombie.y));
    const k = zombie.st === "rise" ? clamp(zombie.t / 0.5, 0, 1) : 1;
    if (k <= 0.34) return;
    const scale = this.artScale(s);
    const frame = this.reduceMotion ? 0 : Math.floor(this.clockMs / 130) % 2;
    const source = ZOMBIE_ROWS[zombie.type] ?? ZOMBIE_ROWS.walker;
    const rows = Math.cos(zombie.dir) < -0.15 ? flipRows(source) : source;
    const shown = k < 1 ? rows.slice(Math.floor(rows.length * (1 - k))) : rows;
    const fullH = rows.length * scale;
    const shownH = shown.length * scale;
    const cy = y - 2 * scale + frame + (fullH - shownH) / 2;
    const palette = { ...ZOMBIE_PALETTES[zombie.type] };
    if (zombie.elite) palette.e = ART.gold;

    // Ground shadow stays on the floor while the body bobs.
    pixelEllipse(
      g,
      x,
      Math.round(y + zombie.r * 0.8 * s),
      Math.max(2, Math.round(zombie.r * 0.9 * s)),
      Math.max(1, Math.round(zombie.r * 0.3 * s)),
      ART.ink,
    );

    if (zombie.type === "boss") {
      const horn = Math.max(1, Math.round(scale / 2));
      pixelRect(g, x - 7 * scale, y - 10 * scale, 2 * horn + 1, 5 * horn, ART.magenta);
      pixelRect(g, x + 5 * scale, y - 10 * scale, 2 * horn + 1, 5 * horn, ART.magenta);
      pixelRect(g, x - 7 * scale, y - 10 * scale, 1, 1, ART.white);
      pixelRect(g, x + 5 * scale, y - 10 * scale, 1, 1, ART.white);
    }

    stampRows(g, shown, zombie.hitT > 0 ? hitPalette(palette) : palette, x, cy, scale);

    if (zombie.hitT > 0) {
      const reach = Math.max(5, Math.round(11 * s));
      pixelRect(g, x - reach, y - 2, 4, 2, ART.yellow);
      pixelRect(g, x + reach - 4, y - 2, 4, 2, ART.yellow);
      pixelRect(g, x - 1, y - reach, 2, 4, ART.white);
      pixelRect(g, x - 1, y + reach - 4, 2, 4, ART.white);
    }

    /* attack acting: claws raised in wind-up, slashes on the strike frame */
    if (zombie.st === "windup") {
      const arm = Math.max(3, Math.round(6 * s));
      pixelLine(g, x - Math.round(4 * scale), cy - Math.round(2 * scale), x - Math.round(4 * scale) - arm, cy - Math.round(2 * scale) - arm, ART.danger, 2);
      pixelLine(g, x + Math.round(4 * scale), cy - Math.round(2 * scale), x + Math.round(4 * scale) + arm, cy - Math.round(2 * scale) - arm, ART.danger, 2);
      pixelRect(g, x - Math.round(4 * scale) - arm, cy - Math.round(2 * scale) - arm, 2, 2, ART.white);
      pixelRect(g, x + Math.round(4 * scale) + arm, cy - Math.round(2 * scale) - arm, 2, 2, ART.white);
    } else if (zombie.st === "strike") {
      const p = clamp(zombie.t / 0.14, 0, 1);
      const len = Math.round((12 + p * 24) * s);
      for (let i = -1; i <= 1; i += 1) {
        const angle = zombie.dir + i * 0.24;
        pixelLine(
          g,
          Math.round(x + Math.cos(angle) * 4 * s),
          Math.round(y + Math.sin(angle) * 6 * s),
          Math.round(x + Math.cos(angle) * len),
          Math.round(y + Math.sin(angle) * len),
          i === 0 ? ART.white : ART.danger,
          Math.max(1, Math.round(2 * s)),
        );
      }
    }

    const top = Math.round(cy - shownH / 2);
    if (zombie.hp < zombie.maxHp) {
      const barW = Math.max(6, Math.round(22 * s));
      const barY = top - 6;
      pixelRect(g, x - Math.round(barW / 2) - 1, barY - 1, barW + 2, 5, ART.ink);
      pixelRect(g, x - Math.round(barW / 2), barY, barW, 3, ART.dangerDeep);
      pixelRect(
        g,
        x - Math.round(barW / 2),
        barY,
        Math.round(barW * clamp(zombie.hp / Math.max(1, zombie.maxHp), 0, 1)),
        3,
        ART.danger,
      );
    }

    const tele = zombie.st === "windup" || zombie.st === "stompTele" || zombie.st === "chargeTele";
    if (tele) {
      pixelRect(g, x - 1, top - 12, 3, 7, ART.danger);
      pixelRect(g, x - 1, top - 3, 3, 3, ART.danger);
    }

    if (zombie.burnT > 0) pixelRect(g, x - Math.round(10 * s), top - 4, 3, 3, ART.yellow);
    if (zombie.slowT > 0) pixelRect(g, x + Math.round(7 * s), top - 4, 3, 3, ART.cyan);
    if (zombie.poisonT > 0) pixelRect(g, x + Math.round(3 * s), top - 4, 3, 3, VGA.green);
  }

  /** Integer art scale for character bitmaps: always 2 to 4, never fractional. */
  private artScale(s: number): number {
    return Math.max(2, Math.min(4, Math.round(s * 2)));
  }

  /** Turns dead zombies into fading floor stains and spark puffs. */
  private trackDeaths(): void {
    const alive = new Set<number>();
    for (const zombie of this.session.state.zombies) {
      if (!zombie.dead) alive.add(zombie.id);
    }
    for (const [id, last] of this.seenZombies) {
      if (alive.has(id)) continue;
      this.seenZombies.delete(id);
      const boss = last.type === "boss";
      this.decals.push({
        x: last.x,
        y: last.y,
        r: boss ? 16 : 5,
        born: this.clockMs,
        color: boss ? ART.magenta : ART.blood,
      });
      if (this.decals.length > 24) this.decals.shift();
      this.spawnBurst(last.x, last.y, boss ? "spark" : "dust", boss ? ART.magenta : ART.lime);
    }
    for (const zombie of this.session.state.zombies) {
      if (!zombie.dead) this.seenZombies.set(zombie.id, { x: zombie.x, y: zombie.y, type: zombie.type });
    }
  }

  /** Blood and scorch marks under the entities; capped and stepped, no blur. */
  private drawDecals(): void {
    const g = this.decalG;
    if (!g) return;
    g.clear();
    const ttl = 9000;
    for (let i = this.decals.length - 1; i >= 0; i -= 1) {
      const decal = this.decals[i];
      if (!decal) continue;
      const age = this.clockMs - decal.born;
      if (age > ttl) {
        this.decals.splice(i, 1);
        continue;
      }
      const fade = age > ttl - 1500 ? Math.max(0.4, (ttl - age) / 1500) : 1;
      const r = Math.max(2, Math.round(decal.r * this.projection.s * fade));
      pixelEllipse(g, Math.round(this.px(decal.x)), Math.round(this.py(decal.y)), r, Math.max(1, r - 2), decal.color);
      pixelRect(g, Math.round(this.px(decal.x)) - r, Math.round(this.py(decal.y)), 2, 1, ART.bloodLight);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState, s: number, blink: boolean): void {
    const x = Math.round(this.px(player.x));
    const y = Math.round(this.py(player.y));
    const scale = this.artScale(s);
    const alive = player.alive;
    const blinkNow = player.inv > 0 && blink;
    const cloaked = player.cloakT > 0;
    const base = SURVIVOR_PALETTES[player.color] ?? SURVIVOR_PALETTES[0]!;
    const palette = !alive
      ? { ...base, b: ART.gray, e: ART.frameDark, h: ART.frameDark, s: ART.frameDark }
      : cloaked
        ? { ...base, o: ART.grid, b: ART.frameDark, e: ART.grid, h: ART.frameDark, s: ART.frameDark, f: ART.frameDark }
        : base;
    const frame = this.reduceMotion ? 0 : Math.floor(this.clockMs / 150) % 2;

    // Ground shadow.
    pixelEllipse(
      g,
      x,
      Math.round(y + 11 * s),
      Math.max(3, Math.round(10 * s)),
      Math.max(1, Math.round(3 * s)),
      ART.ink,
    );

    /* shield */
    if (player.shield > 0) {
      pixelEllipseOutline(g, x, y, Math.max(6, Math.round(15 * s)), Math.max(6, Math.round(15 * s)), ART.cyan, 2);
    }

    /* dash afterimages: two stepped ghosts behind the facing direction */
    if (alive && player.dashT > 0 && !this.reduceMotion) {
      const ghost: SurvivorPalette = {
        o: ART.frameDark,
        h: ART.frameDark,
        s: ART.frameDark,
        k: ART.frameDark,
        b: ART.blueDeep,
        e: ART.frameDark,
        f: ART.frameDark,
      };
      for (let i = 1; i <= 2; i += 1) {
        stampRows(
          g,
          SURVIVOR_ROWS,
          i === 1 ? ghost : { ...ghost, b: ART.frameDark },
          x - Math.round(Math.cos(player.face) * i * 6),
          y - 2 * scale + frame + i,
          scale,
        );
      }
    }

    /* weapon: animated swing for melee, muzzle kick for guns */
    const weapon = WEAPONS[player.weapon];
    const weaponColor = WCOLOR[player.weapon] ?? ART.gold;
    const swinging = player.swingT > 0;
    const swingDuration = weapon.kind === "melee" ? 0.16 : 0.1;
    const progress = swinging ? clamp(1 - player.swingT / swingDuration, 0, 1) : 0;
    const eased = 1 - (1 - progress) * (1 - progress);
    const half = ((weapon.half + player.stats.arcAdd) * Math.PI) / 180;
    const reach = Math.max(
      2,
      Math.round((weapon.kind === "melee" ? weapon.range + player.stats.rangeAdd : 30) * s),
    );
    if (alive && !cloaked) {
      if (weapon.kind === "melee" && swinging) {
        // Five stepped afterimages trace the arc; the tip leads in white.
        for (let i = 4; i >= 0; i -= 1) {
          const t = Math.max(0, eased - i * 0.08);
          const angle = player.face - half + half * 2 * t;
          const radius = Math.max(3, reach - i * 3);
          pixelRect(
            g,
            Math.round(x + Math.cos(angle) * radius),
            Math.round(y + Math.sin(angle) * radius),
            i === 0 ? 4 : 3,
            i === 0 ? 4 : 3,
            i === 0 ? ART.white : i < 3 ? ART.yellow : ART.olive,
          );
        }
      }
      const angle = weapon.kind === "melee" && swinging ? player.face - half + half * 2 * eased : player.face;
      const hx = Math.round(x + Math.cos(angle) * reach);
      const hy = Math.round(y + Math.sin(angle) * reach);
      pixelLine(
        g,
        Math.round(x + Math.cos(angle) * 4),
        Math.round(y + Math.sin(angle) * 4),
        hx,
        hy,
        weaponColor,
        Math.max(1, Math.round(2 * s)),
      );
      pixelRect(g, hx - 1, hy - 1, 3, 3, ART.silverLight);

      if (weapon.kind !== "melee" && swinging) {
        const fx = Math.round(x + Math.cos(player.face) * (reach + 4));
        const fy = Math.round(y + Math.sin(player.face) * (reach + 4));
        pixelRect(g, fx - 2, fy - 1, 5, 3, ART.yellow);
        pixelRect(g, fx - 1, fy - 2, 3, 5, ART.yellow);
        pixelRect(g, fx - 1, fy - 1, 3, 3, progress < 0.3 ? ART.white : ART.silverLight);

        // Ejected casing: one pixel arcing out and down over the recoil.
        const side = player.face + Math.PI / 2;
        pixelRect(
          g,
          Math.round(x + Math.cos(side) * (5 + progress * 4) - Math.cos(player.face) * 2),
          Math.round(y + Math.sin(side) * (5 + progress * 4) - progress * 6),
          1,
          2,
          ART.gold,
        );
      }
    }

    /* body: a 1-2px recoil kick on ranged shots */
    const recoil = swinging && weapon.kind !== "melee" ? Math.round(2 * (1 - progress)) : 0;
    const bodyX = x - Math.round(Math.cos(player.face) * recoil);
    const bodyY = y - Math.round(Math.sin(player.face) * recoil);
    if (!blinkNow) {
      stampRows(g, SURVIVOR_ROWS, palette, bodyX, bodyY - 2 * scale + frame, scale);
    } else if (alive) {
      pixelEllipseOutline(g, x, y, Math.max(6, Math.round(12 * s)), Math.max(6, Math.round(12 * s)), ART.white, 1);
    }
    if (cloaked) {
      for (let angle = 0; angle < 360; angle += 30) {
        const rad = (angle * Math.PI) / 180;
        pixelRect(g, Math.round(x + Math.cos(rad) * 12), Math.round(y + Math.sin(rad) * 12), 1, 1, ART.grid);
      }
    }

    /* combo and rage meters: tiny pixel ticks above the survivor */
    if (player.stats.comboDmg > 0 && player.combo > 0) {
      const ticks = Math.min(10, player.combo);
      for (let i = 0; i < ticks; i += 1) {
        pixelRect(g, x - ticks * 2 + i * 4, y - 12 * scale, 2, 2, i < 5 ? ART.yellow : ART.white);
      }
    }
    if (player.stats.bloodlust > 0 && player.rage > 0) {
      for (let i = 0; i < Math.min(5, player.rage); i += 1) {
        pixelRect(g, x - 8 * scale + i * 4, y - 9 * scale - (i % 2), 2, 3, i % 2 === 0 ? ART.danger : ART.gold);
      }
    }
    if (player.stats.soulGain > 0 && player.soul > 0) {
      for (let i = 0; i < Math.min(10, player.soul); i += 1) {
        pixelRect(g, x - 10 + i * 2, y - 15 * scale, 1, 3, ART.cyan);
      }
    }
    if (player.stats.companion > 0) {
      const angle = this.clockMs / 620;
      const sx = Math.round(x + Math.cos(angle) * 18);
      const sy = Math.round(y - 12 + Math.sin(angle) * 6);
      pixelEllipse(g, sx, sy, 3, 3, ART.silverLight);
      pixelRect(g, sx - 1, sy - 1, 2, 2, ART.white);
    }

    /* down marker */
    if (!alive) {
      pixelLine(g, x - 5, y - 6, x - 2, y - 3, ART.ink, 1);
      pixelLine(g, x - 2, y - 6, x - 5, y - 3, ART.ink, 1);
      pixelLine(g, x + 2, y - 6, x + 5, y - 3, ART.ink, 1);
      pixelLine(g, x + 5, y - 6, x + 2, y - 3, ART.ink, 1);
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    for (const ring of this.session.state.rings) {
      const k = clamp(ring.t / ring.dur, 0, 1);
      const radius = Math.max(2, Math.round((ring.r0 + (ring.r1 - ring.r0) * k) * s));
      const thickness = Math.max(1, Math.round(ring.w * (1 - k) + 1));
      pixelEllipseOutline(g, Math.round(this.px(ring.x)), Math.round(this.py(ring.y)), radius, radius, snap(ring.c), thickness);
    }

    /* stepped spark and dust puffs, capped and time-derived */
    const sparks = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, -1],
    ] as const;
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const burst = this.bursts[i];
      if (!burst) continue;
      const age = (this.clockMs - burst.born) / 1000;
      if (age > 0.36) {
        this.bursts.splice(i, 1);
        continue;
      }
      const step = Math.floor(age / 0.09);
      const spread = Math.max(2, Math.round((step + 1) * 3 * s));
      const x = Math.round(this.px(burst.x));
      const y = Math.round(this.py(burst.y));
      const count = Math.min(sparks.length, 2 + step * 2);
      for (let k = 0; k < count; k += 1) {
        const off = sparks[k];
        if (!off) continue;
        pixelRect(
          g,
          x + off[0] * spread,
          y + off[1] * Math.round(spread * 0.7),
          2,
          2,
          burst.kind === "spark" ? (k % 2 === 0 ? ART.white : burst.color) : ART.frameDark,
        );
      }
    }

    /* low HP: a 1px danger frame plus a text label, never colour alone */
    const me = this.localPlayer();
    const low = Boolean(me?.alive) && (me?.hp ?? 1) <= (me?.maxHp ?? 1) * 0.3;
    const pulse = this.reduceMotion || Math.floor(this.clockMs / 260) % 2 === 0;
    if (low && pulse) {
      const ax = Math.round(this.px(0));
      const ay = Math.round(this.py(0));
      const aw = Math.max(1, Math.round(W * s));
      const ah = Math.max(1, Math.round(H * s));
      pixelRect(g, ax + 2, ay + 2, aw - 4, 1, ART.danger);
      pixelRect(g, ax + 2, ay + ah - 3, aw - 4, 1, ART.danger);
      pixelRect(g, ax + 2, ay + 2, 1, ah - 4, ART.danger);
      pixelRect(g, ax + aw - 3, ay + 2, 1, ah - 4, ART.danger);
    }
    if (this.lowHpText) {
      if (low) {
        const bx = Math.round(this.px(8));
        const by = Math.round(this.py(8));
        pixelRect(g, bx - 2, by - 2, 48, 16, ART.danger);
        this.lowHpText.setAlpha(pulse ? 1 : 0.45).setPosition(bx, by);
      } else {
        this.lowHpText.setAlpha(0);
      }
    }

    /* banner plate: silver window behind the wave text */
    const run = this.session.state;
    if (run.banner) {
      const bw = Math.min(Math.round(W * 0.62 * s), 360);
      const bh = Math.max(34, Math.round(46 * s));
      const bx = Math.round(this.px(W / 2) - bw / 2);
      const by = Math.round(this.py(H * 0.4) - bh / 2);
      pixelRect(g, bx + 3, by + 3, bw, bh, ART.ink);
      bevelRect(g, bx, by, bw, bh, {
        fill: ART.silver,
        light: ART.silverLight,
        dark: ART.frameDark,
        thickness: 2,
        raised: true,
      });
      pixelRect(g, bx + 2, by + 2, bw - 4, 1, ART.white);
    }
  }

  private drawTexts(): void {
    const run = this.session.state;
    const banner = this.bannerText;
    const sub = this.bannerSub;
    const bossLabel = this.bossLabel;
    const hint = this.hintText;
    const toast = this.toastText;
    if (!banner || !sub || !bossLabel || !hint || !toast) return;

    if (run.banner) {
      const k = clamp(run.banner.t / 0.4, 0, 1);
      banner.setText(run.banner.txt).setAlpha(k > 0 ? 1 : 0);
      sub.setText(run.banner.sub).setAlpha(k > 0 ? 1 : 0);
    } else {
      banner.setAlpha(0);
      sub.setAlpha(0);
    }
    banner.setPosition(Math.round(this.px(W / 2)), Math.round(this.py(H * 0.4)) - 6);
    sub.setPosition(Math.round(this.px(W / 2)), Math.round(this.py(H * 0.4)) + 16);

    const boss = run.bossId !== null ? run.zombies.find((z) => z.id === run.bossId) : null;
    if (boss && !run.banner) {
      bossLabel.setAlpha(1).setPosition(Math.round(this.px(W / 2)), Math.round(this.py(2)));
    } else {
      bossLabel.setAlpha(0);
    }

    const hintLine = this.session.hintOn ? this.session.hint : "";
    hint
      .setText(hintLine)
      .setAlpha(hintLine ? 1 : 0)
      .setPosition(Math.round(this.px(8)), Math.round(this.py(H - 8)));

    toast
      .setText(this.toastT > 0 ? this.toast : "")
      .setAlpha(this.toastT > 0 ? 1 : 0)
      .setPosition(Math.round(this.px(8)), Math.round(this.py(H - 24)));

    /* floating combat text */
    const seen = new Set<number>();
    for (const entry of run.pops) {
      seen.add(entry.id);
      let node = this.popTexts.get(entry.id);
      if (!node) {
        node = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true })).setOrigin(0.5);
        this.popTexts.set(entry.id, node);
      }
      const k = entry.t / 0.6;
      node
        .setText(entry.txt)
        .setColor(hex(snap(entry.c)))
        .setPosition(Math.round(this.px(entry.x)), Math.round(this.py(entry.y - 24 * k)))
        .setAlpha(1 - k);
    }
    for (const [id, node] of this.popTexts) {
      if (!seen.has(id)) {
        node.destroy();
        this.popTexts.delete(id);
      }
    }
  }

  /* -------------------------------- helpers -------------------------------- */

  /** Seat this client controls: the room seat online, seat 0 offline. */
  private localSeat(): number {
    const seat = this.session.online?.seat ?? 0;
    return seat >= 0 && seat < this.session.state.players.length ? seat : 0;
  }

  private localPlayer(): PlayerState | null {
    return this.session.state.players[this.localSeat()] ?? null;
  }

  private resetView(): void {
    this.keys.clear();
    this.pointerAttack = false;
    this.pointerAim = null;
    this.dashQueued = false;
    this.onlineResultShown = false;
    for (const node of this.popTexts.values()) node.destroy();
    this.popTexts.clear();
    this.decals.length = 0;
    this.bursts.length = 0;
    this.seenZombies.clear();
    this.seenShots.clear();
    this.lastCleared = 0;
    this.lastWave = 0;
    this.lastLevel = this.session.levelIndex;
    this.toast = "";
    this.toastT = 0;
  }

  private noticeTransitions(): void {
    const run = this.session.state;
    if (run.clearedLevel !== null && run.clearedLevel !== this.lastCleared) {
      this.lastCleared = run.clearedLevel;
      this.showToast(
        run.clearedLevel >= CAMPAIGN_LEVELS
          ? run.clearedLevel === CAMPAIGN_LEVELS
            ? "Level 100 cleared! Endless mode unlocked (101+)."
            : `Endless level ${run.clearedLevel} cleared!`
          : `Level ${run.clearedLevel} cleared!`,
      );
    }
    if (run.wave !== this.lastWave && run.wave > 1) {
      this.lastWave = run.wave;
      this.showToast(`Wave ${run.wave}/${run.levelDef.waves.length}`);
    } else if (run.wave > this.lastWave) {
      this.lastWave = run.wave;
    }
    if (this.session.levelIndex !== this.lastLevel) {
      this.lastLevel = this.session.levelIndex;
      this.lastCleared = 0;
      this.lastWave = 0;
      this.seenZombies.clear();
      this.showToast(`Level ${this.session.levelIndex}: ${run.levelDef.name}`);
    }
  }

  private showToast(message: string): void {
    this.toast = message;
    this.toastT = 2.6;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const run = this.session.state;
    const me = this.localPlayer();
    const level = this.session.levelIndex;
    this.shell.setChip("level", this.session.endless ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("wave", `${Math.min(run.wave, run.levelDef.waves.length)}/${run.levelDef.waves.length}`);
    this.shell.setChip(
      "hp",
      me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-",
      me && me.maxHp > 0 ? me.hp / me.maxHp : 0,
    );
    this.shell.setChip("score", String(run.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("kills", `${run.levelKills}/${run.levelDef.target.kills}`);
    this.shell.setChip("status", this.statusText());
    const anyCheat = Object.values(run.cheats).some(Boolean) || run.cheated;
    this.shell.setChip("cheat", anyCheat ? "on" : "off");
    this.shell.setChipVisible("cheat", anyCheat);
    this.syncAbilityBar();
  }

  /** Reconciles the toolbar ability slots with the drafted abilities. */
  private syncAbilityBar(): void {
    const bar = this.abilityBar;
    if (!bar) return;
    const me = this.localPlayer();
    const abilities = me?.abilities ?? [];
    const sig = abilities.join(",");
    if (sig !== this.abilitySig) {
      this.abilitySig = sig;
      this.abilityButtons.clear();
      bar.replaceChildren();
      abilities.forEach((id, slot) => {
        const def = ABILITIES[id];
        const cooldown = h("span", { class: "ability-key-cd", text: "" });
        const button = h(
          "button",
          { class: "ability-key", type: "button", "data-ability": id },
          h("span", { class: "ability-key-icon" }, icon(def.icon)),
          h(
            "span",
            { class: "ability-key-line" },
            h("b", { text: ABILITY_KEYS[slot] ?? "?" }),
            cooldown,
          ),
        );
        button.addEventListener("click", () => {
          this.castQueued = slot;
        });
        this.abilityButtons.set(id, button);
        bar.append(button);
      });
    }
    for (const [id, button] of this.abilityButtons) {
      const remaining = me?.abilityCd[id] ?? 0;
      const ready = remaining <= 0;
      button.disabled = !ready;
      button.dataset.ready = String(ready);
      const cooldown = button.querySelector(".ability-key-cd");
      if (cooldown) cooldown.textContent = ready ? "" : String(Math.ceil(remaining));
      const key = ABILITY_KEYS[me?.abilities.indexOf(id) ?? -1] ?? "?";
      button.setAttribute(
        "aria-label",
        `${ABILITIES[id].name}, key ${key}, ${ready ? "ready" : `${Math.ceil(remaining)} seconds`}`,
      );
    }
    bar.hidden = abilities.length === 0;
  }

  private statusText(): string {
    const run = this.session.state;
    if (run.phase === "over") return "Game over";
    if (!this.started) return "Ready";
    if (run.phase === "draft") return "Draft";
    if (this.shell.isPaused()) return "Paused";
    if (run.bossId !== null) return "Boss fight";
    return "Fighting";
  }
}
