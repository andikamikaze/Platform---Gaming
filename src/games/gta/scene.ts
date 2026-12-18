import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import {
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  type PixelTextSize,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CAMH,
  CAMW,
  CHEAT_ACTIONS,
  CHEAT_TOGGLES,
  DISTRICTS,
  POI_DEFS,
  SHOPS,
  T,
  WEAPONS,
  WH,
  WW,
  clamp,
  decodeMapVisual,
  districtOf,
  lightPhase,
  pickZoom,
  sidePoint,
  solid,
  stepPoint,
  wantedFromHeat,
} from "./logic";
import type {
  City,
  CityBuilding,
  GtaEvent,
  InputState,
  MissionDef,
  Npc,
  SfxName,
  ShopId,
  Vehicle,
} from "./logic";
import {
  CIV_VARIANTS,
  PED_WALK_FRAMES,
  PLAYER_GHOST_PALETTE,
  bakeGtaTextures,
  carTextureKey,
  dir8FromVector,
  dirFromAngle,
  lightTextureKey,
  pedGrids,
  pedTextureKey,
  projectBuilding,
  propTextureKey,
  stampDither,
  treeTextureKey,
} from "./sprites";
import type { BuildingProjection, Dir4, Dir8 } from "./sprites";
import { MiniGtaSession } from "./session";
import { MAP_VISUAL } from "./map-visual";

const C = cartridge("gta");

/** Scene-local colours; the cartridge covers the game's identity. */
const ART = {
  road: VGA.gray,
  roadEdge: MIX.inkMuted,
  lane: MIX.silverLight,
  sidewalk: VGA.silver,
  curb: MIX.inkMuted,
  curbLight: MIX.silverLight,
  crosswalk: MIX.silverLight,
  panel: VGA.silver,
  panelLight: VGA.white,
  panelDark: MIX.inkMuted,
  ink: VGA.black,
  text: VGA.white,
  job: C.reward,
  side: VGA.lime,
  player: C.accent,
} as const;

/**
 * Painter's-algorithm layers. Buildings and actors do not use these bands:
 * they sort against each other by their world y (see `projectBuilding`).
 */
const DEPTH = {
  ground: -1000,
  road: -900,
  walk: -800,
  groundFx: -100,
  districtLabel: 1800,
  airFx: 5000,
  markerLabel: 6000,
  ghost: 7000,
} as const;

/** Colours for the baked ground raster (see `bakeGroundTexture`). */
const CITY_TEXTURE = "gta:city";

/** Building fills keep each district readable while staying on the VGA set. */
const BUILDING_PALETTES: readonly (readonly number[])[] = [
  [MIX.brown, MIX.deepOlive, VGA.olive],
  [VGA.navy, MIX.deepNavy, VGA.teal],
  [MIX.deepMaroon, MIX.brown, MIX.deepGreen],
];

/** Discrete lighten/darken step; never a gradient. */
function shade(color: number, step: number): number {
  const r = Math.max(0, Math.min(255, ((color >> 16) & 0xff) + step));
  const g = Math.max(0, Math.min(255, ((color >> 8) & 0xff) + step));
  const b = Math.max(0, Math.min(255, (color & 0xff) + step));
  return (r << 16) | (g << 8) | b;
}

const STAR_ROWS = ["..X..", ".XXX.", "XXXXX", ".XXX.", ".X.X."] as const;

/** Painted "P" at parking-lot entrances. */
const PARKING_SIGN = ["XXXX", "X..X", "XXXX", "X...", "X...", "X...", "X..."] as const;

/** In-canvas HUD glyphs (GTA-style stat strip). */
const SHIELD_ROWS = [
  ".XXXXX.",
  "XXXXXXX",
  "XXXXXXX",
  "XXXXXXX",
  ".XXXXX.",
  "..XXX..",
  "...X...",
] as const;

const HEART_ROWS = [
  ".XX.XX.",
  "XXXXXXX",
  "XXXXXXX",
  "XXXXXXX",
  ".XXXXX.",
  "..XXX..",
  "...X...",
] as const;

const GUN_ROWS: Record<string, readonly string[]> = {
  fist: ["..XXX...", ".XXXXX..", "XXXXXXX.", "XXXXXXX.", ".XXXXX..", "..XXX..."],
  pistol: ["...XXXXX..", "..XXXXXXX.", "...XXXX...", "..XX......", ".XX.......", "XX........"],
  shotgun: ["..XXXXXXXXXXX", ".XXXXXXXXXXXX", "XXXX.........", ".XX..........", "..X.........."],
  smg: [
    "...XXXXXX..",
    "..XXXXXXXX.",
    "...XXXXXXXX",
    "....XX.XX..",
    "...XXX..X..",
    "..XX.......",
  ],
};

interface VehicleView {
  body: Phaser.GameObjects.Image;
  detail: Phaser.GameObjects.Image;
  dir: Dir4 | null;
}

interface NpcView {
  img: Phaser.GameObjects.Image;
  dir: Dir8;
  frame: number;
  lx: number;
  ly: number;
  /** Shirt variant, fixed when the NPC appears so the colour never changes. */
  variant: number;
}

interface SoundSpec {
  f: number;
  d: number;
  type: OscillatorType;
  v: number;
  slide?: number;
}

const SOUNDS: Record<SfxName, SoundSpec> = {
  shot: { f: 190, d: 0.07, type: "square", v: 0.045, slide: -120 },
  shotgun: { f: 90, d: 0.14, type: "sawtooth", v: 0.07, slide: -50 },
  hit: { f: 140, d: 0.05, type: "triangle", v: 0.06, slide: -60 },
  boom: { f: 60, d: 0.45, type: "sawtooth", v: 0.11, slide: -40 },
  cash: { f: 880, d: 0.07, type: "sine", v: 0.06 },
  job: { f: 520, d: 0.09, type: "sine", v: 0.07 },
  siren: { f: 720, d: 0.3, type: "square", v: 0.04, slide: -320 },
  door: { f: 300, d: 0.06, type: "sine", v: 0.05, slide: 90 },
};

/**
 * GTA - Phaser city view and input. The rules live in `logic.ts`; the
 * shared GameShell owns the HUD chips and the help/cheats/shop/result dialogs.
 */
export class MiniGtaScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: MiniGtaSession;

  private groundFx!: Phaser.GameObjects.Graphics;
  private airFx!: Phaser.GameObjects.Graphics;
  private playerGhost!: Phaser.GameObjects.Graphics;
  private minimapBase!: Phaser.GameObjects.Graphics;
  private minimapDyn!: Phaser.GameObjects.Graphics;
  private toastBox!: Phaser.GameObjects.Graphics;
  private toastText!: Phaser.GameObjects.Text;
  private markerLabel!: Phaser.GameObjects.Text;
  private playerView!: Phaser.GameObjects.Image;

  private hudIcons!: Phaser.GameObjects.Graphics;
  private hudClockText!: Phaser.GameObjects.Text;
  private hudMoneyText!: Phaser.GameObjects.Text;
  private hudArmorText!: Phaser.GameObjects.Text;
  private hudHpText!: Phaser.GameObjects.Text;
  private hudWeaponText!: Phaser.GameObjects.Text;
  private objectiveText!: Phaser.GameObjects.Text;
  private objectiveBox!: Phaser.GameObjects.Graphics;
  private hudRight = 0;
  private hudFont = 16;
  private hudIconScale = 2;
  private hudRows = { clock: 8, stars: 32, money: 44, hp: 64, armor: 82, weapon: 100 };
  private markerArrow!: Phaser.GameObjects.Graphics;
  private skidGfx!: Phaser.GameObjects.Graphics;
  private readonly skids: Array<{ x: number; y: number }> = [];
  private lastSkid = { x: -999, y: -999 };
  /** Static world objects toggled by distance from the player. */
  private readonly cullables: Array<{
    obj: Phaser.GameObjects.Image | Phaser.GameObjects.Graphics;
    x: number;
    y: number;
    /** Half-extent of the object, so big chunks stay visible when near. */
    radius?: number;
  }> = [];
  private cullClock = 0;
  private readonly streetChunks = new Map<string, Phaser.GameObjects.Graphics>();

  private worldObjects: Phaser.GameObjects.GameObject[] = [];
  private cityObjects: Phaser.GameObjects.GameObject[] = [];
  private uiObjects: Phaser.GameObjects.GameObject[] = [];
  private buildingBounds: Array<{
    x: number;
    y: number;
    w: number;
    h: number;
    depth: number;
    view: Phaser.GameObjects.Image;
  }> = [];
  private dimmedBuildings = new Set<Phaser.GameObjects.Image>();
  private cityGeneration = 0;
  private readonly buildingTextureKeys: string[] = [];
  private lightViews: Array<{ node: number; img: Phaser.GameObjects.Image; phase: "ns" | "ew" }> = [];
  private minimapMap: Phaser.GameObjects.Image | null = null;
  private zoomChoice: number | null = null;
  private readonly vehicleViews = new Map<Vehicle, VehicleView>();
  private readonly npcViews = new Map<Npc, NpcView>();
  private lastCity: City | null = null;
  private lastPlayer = { x: 0, y: 0 };
  private reducedMotion = false;

  private readonly held = new Set<string>();
  private padUnsubscribe: (() => void) | null = null;
  private paused = false;
  private active = true;
  private hudClock = 0;
  private toastUntil = 0;
  private audio: AudioContext | null = null;
  private muted = false;
  private minimapRect = { x: 12, y: 12, w: 200, h: 140 };
  private uiCamera: Phaser.Cameras.Scene2D.Camera | null = null;

  constructor(shell: GameShell) {
    super("gta");
    this.shell = shell;
    this.session = new MiniGtaSession();
  }

  private get state(): MiniGtaSession["state"] {
    return this.session.state;
  }

  create(): void {
    this.active = true;
    this.buildingBounds = [];
    this.worldObjects = [];
    this.cityObjects = [];
    this.uiObjects = [];
    this.lightViews = [];
    this.minimapMap = null;
    this.vehicleViews.clear();
    this.npcViews.clear();
    this.lastCity = null;
    this.cameras.main.setBackgroundColor(MIX.night);
    this.cameras.main.setBounds(0, 0, WW, WH);
    this.reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

    bakeGtaTextures(this);

    this.groundFx = this.trackWorld(this.add.graphics().setDepth(DEPTH.groundFx));
    this.airFx = this.trackWorld(this.add.graphics().setDepth(DEPTH.airFx));
    this.playerGhost = this.trackWorld(this.add.graphics().setDepth(DEPTH.ghost));
    this.skidGfx = this.trackWorld(this.add.graphics().setDepth(DEPTH.road + 1));
    this.playerView = this.trackWorld(
      this.add.image(0, 0, pedTextureKey("player", 0, "s", 0)).setOrigin(0.5, 1),
    );
    this.markerLabel = this.trackWorld(
      this.add
        .text(0, 0, "", pixelTextStyle(12, hex(ART.job), { bold: true }))
        .setOrigin(0.5)
        .setDepth(DEPTH.markerLabel)
        .setShadow(1, 1, "#000000", 0, true, true),
    );

    this.rebuildWorld();

    this.minimapMap = this.trackUi(
      this.add.image(0, 0, CITY_TEXTURE).setOrigin(0, 0).setScrollFactor(0).setDepth(52),
    );
    this.minimapBase = this.trackUi(this.add.graphics().setDepth(51).setScrollFactor(0));
    this.minimapDyn = this.trackUi(this.add.graphics().setDepth(53).setScrollFactor(0));
    this.toastBox = this.trackUi(this.add.graphics().setDepth(59).setScrollFactor(0));
    this.toastText = this.trackUi(
      this.add
        .text(0, 0, "", pixelTextStyle(14, hex(VGA.black), { bold: true }))
        .setOrigin(0.5)
        .setDepth(60)
        .setScrollFactor(0)
        .setVisible(false),
    );

    const hudText = (color: number): Phaser.GameObjects.Text =>
      this.trackUi(
        this.add
          .text(0, 0, "", pixelTextStyle(16, hex(color), { bold: true }))
          .setOrigin(1, 0)
          .setScrollFactor(0)
          .setDepth(70)
          .setShadow(1, 1, "#000000", 0, true, true),
      );
    this.hudIcons = this.trackUi(this.add.graphics().setScrollFactor(0).setDepth(71));
    this.markerArrow = this.trackUi(this.add.graphics().setScrollFactor(0).setDepth(72));
    this.objectiveBox = this.trackUi(this.add.graphics().setScrollFactor(0).setDepth(69));
    this.objectiveText = this.trackUi(
      this.add
        .text(0, 0, "", pixelTextStyle(16, hex(VGA.white), { bold: true }))
        .setOrigin(0.5, 0)
        .setScrollFactor(0)
        .setDepth(70)
        .setShadow(1, 1, "#000000", 0, true, true),
    );
    this.hudClockText = hudText(VGA.yellow);
    this.hudMoneyText = hudText(VGA.lime);
    this.hudArmorText = hudText(VGA.white);
    this.hudHpText = hudText(VGA.white);
    this.hudWeaponText = hudText(VGA.silver);

    this.handleResize();
    this.mountUiCamera();

    this.input.keyboard?.on("keydown", this.handleKeyDown);
    this.input.keyboard?.on("keyup", this.handleKeyUp);
    this.scale.on("resize", this.handleResize);

    this.padUnsubscribe = this.shell.onPad((event) => {
      if (!event.pressed || event.seat !== 0 || this.isFrozen()) return;
      switch (event.control) {
        case "use":
          this.handleUse();
          break;
        case "swap":
          this.session.swapWeapon();
          this.updateHud();
          break;
        case "med":
          this.session.useMedkit();
          this.updateHud();
          break;
        case "hint":
          this.showHint();
          break;
        default:
          break;
      }
    });

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.updateHud();
    if (!this.session.helpSeen) {
      this.session.markHelpSeen();
      this.openHelp();
    }
  }

  update(_time: number, delta: number): void {
    if (!this.active) return;
    if (this.state.city !== this.lastCity) this.rebuildWorld();
    const dt = Math.min(0.05, delta / 1000);
    if (this.isFrozen()) {
      this.handleEvents(this.session.drainEvents());
    } else {
      this.handleEvents(this.session.advance(dt, this.readInput()));
    }
    this.renderFrame();
    this.updateCulling(dt);
    this.hudClock += dt;
    if (this.hudClock >= 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
    this.tickToast(dt);
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.held.clear();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("brief");
    this.shell.hideDialog("shop");
    this.held.clear();
    this.session.restart();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("brief");
    this.shell.hideDialog("shop");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.held.clear();
    this.session.newGame();
    this.updateHud();
  }

  /** Loads any job for practice; progress and best times are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("brief");
    this.shell.hideDialog("shop");
    this.held.clear();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "100 campaign jobs, then endless 101+. Jumps are practice runs.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - GTA",
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: "Sandbox toggles. Best times are still recorded per level.",
      sections: [
        cheatSection("toggles", "Toggles", [
          ...CHEAT_TOGGLES.map(([key, label]) =>
            cheatToggle(key, label, this.state.cheats[key], () => {
              this.session.toggleCheat(key);
            }),
          ),
          cheatToggle("sound", "Sound", !this.muted, (value) => {
            this.muted = !value;
          }),
        ]),
        cheatSection("actions", "Actions", [
          ...CHEAT_ACTIONS.map(([key, label]) =>
            cheatAction(key, label, () => {
              this.session.runCheatAction(key);
              this.updateHud();
            }),
          ),
          cheatAction("save", "Quick save", () => {
            this.showToast(this.session.save() ? "Progress saved." : "Save failed.");
          }),
          cheatAction("load", "Quick load", () => {
            const ok = this.session.load();
            this.showToast(ok ? "Progress loaded." : "No save yet.");
            this.updateHud();
          }),
          cheatAction("hint", "Hint", () => this.showHint()),
        ]),
      ],
    }));
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private isFrozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen() || this.state.down;
  }

  private readInput(): InputState {
    const held = this.held;
    const isDown = (code: string): boolean => held.has(code);
    return {
      up: isDown("KeyW") || isDown("ArrowUp") || this.shell.isControlDown(0, "up"),
      down: isDown("KeyS") || isDown("ArrowDown") || this.shell.isControlDown(0, "down"),
      left: isDown("KeyA") || isDown("ArrowLeft") || this.shell.isControlDown(0, "left"),
      right: isDown("KeyD") || isDown("ArrowRight") || this.shell.isControlDown(0, "right"),
      fire: isDown("Space") || this.shell.isControlDown(0, "fire"),
    };
  }

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.active) return;
    this.held.add(event.code);
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) {
      event.preventDefault();
    }
    if (event.repeat) return;

    if (event.code === "KeyH") {
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      this.toggleCheats();
      return;
    }
    if (this.isFrozen()) return;

    switch (event.code) {
      case "KeyE":
        this.handleUse();
        break;
      case "KeyQ":
        this.session.swapWeapon();
        this.updateHud();
        break;
      case "KeyM":
        this.session.useMedkit();
        this.updateHud();
        break;
      case "KeyI":
        this.showHint();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.held.delete(event.code);
  };

  private handleUse(): void {
    const shop = this.session.doUse();
    if (shop) this.openShop(shop);
    this.updateHud();
  }

  private showHint(): void {
    this.showToast(this.session.hint());
    this.updateHud();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else this.openCheats();
  }

  /* ------------------------------------------------------------------ */
  /* Events & dialogs                                                    */
  /* ------------------------------------------------------------------ */

  private handleEvents(events: GtaEvent[]): void {
    const campaignComplete = events.some((event) => event.type === "campaign-complete");
    for (const event of events) {
      switch (event.type) {
        case "sfx":
          this.playSound(event.name);
          break;
        case "toast":
          this.showToast(event.text);
          break;
        case "at-bar":
          this.openBrief();
          break;
        case "mission-complete":
          this.openMissionComplete(event, campaignComplete);
          break;
        case "mission-failed":
          this.openMissionFailed(event.reason);
          break;
        case "dead":
          this.openDead();
          break;
        case "busted":
          this.showToast(`Busted! Fine $${event.fine}.`);
          break;
        case "campaign-complete":
          break;
        default:
          break;
      }
    }
  }

  private openBrief(): void {
    const mission: MissionDef = this.session.offerMission();
    const level = this.session.levelIndex;
    const body = h(
      "div",
      {},
      h("p", { text: mission.brief }),
      h("p", {
        text:
          `Reward $${mission.reward}` +
          (mission.time ? ` \u00b7 Time limit ${mission.time}s` : "") +
          (mission.failBust ? " \u00b7 Getting busted fails this job." : ""),
      }),
    );
    this.shell.showDialog("brief", {
      title: `Level ${level}: ${mission.name}`,
      body,
      actions: [
        {
          label: "Accept job",
          variant: "primary",
          onClick: () => this.session.acceptMission(mission),
        },
        {
          label: "Later",
          onClick: () => this.session.declineMission(),
        },
      ],
    });
  }

  private openShop(shop: ShopId): void {
    const def = SHOPS[shop];
    const list = h("div", { class: "shell-cheats" });
    for (const item of def.items) {
      const owned = (item.id === "shotgun" || item.id === "smg") && this.state.weapons.includes(item.id);
      const disabled = owned || this.state.money < item.price;
      const button = h(
        "button",
        { class: "shell-button", type: "button", disabled },
        h("span", { text: item.label + (owned ? " (owned)" : "") }),
        h("span", { text: `$${item.price}` }),
      );
      button.addEventListener("click", () => {
        const result = this.session.buy(shop, item.id);
        this.showToast(result.message);
        this.updateHud();
        this.openShop(shop);
      });
      list.append(button);
    }
    list.append(
      h(
        "button",
        { class: "shell-button", type: "button", onclick: () => this.shell.hideDialog("shop") },
        "Leave shop",
      ),
    );
    this.shell.showDialog("shop", {
      title: def.title,
      body: h(
        "div",
        {},
        h("p", { text: `Cash $${Math.floor(this.state.money)}` }),
        list,
      ),
    });
  }

  private clearDialogsBeforeResult(): void {
    for (const name of ["cheats", "help", "brief", "shop"]) this.shell.hideDialog(name);
  }

  private openMissionComplete(
    event: Extract<GtaEvent, { type: "mission-complete" }>,
    campaignComplete: boolean,
  ): void {
    this.clearDialogsBeforeResult();
    const best = this.session.bestSeconds;
    this.shell.showDialog("result", {
      title: campaignComplete ? "Campaign complete" : "Job complete",
      body: h(
        "div",
        {},
        h("p", { text: `Level ${event.level} cleared: ${event.name}.` }),
        h("p", {
          text:
            `Reward $${event.reward} \u00b7 Time ${event.seconds}s` +
            (best !== null ? ` \u00b7 Best ${best}s` : ""),
        }),
        h("p", {
          text: campaignComplete
            ? `All 100 levels are done and endless jobs 101+ are unlocked. Cash $${Math.floor(this.state.money)}, kills ${this.state.kills}, total earned $${Math.floor(this.state.earned)}. The city keeps going.`
            : `Meet Vinnie at the bar for level ${event.level + 1}.`,
        }),
      ),
      actions: [{ label: "Continue", variant: "primary" }],
    });
  }

  private openMissionFailed(reason: string): void {
    this.clearDialogsBeforeResult();
    this.shell.showDialog("result", {
      title: "Mission failed",
      body: h("p", { text: `${reason} Meet Vinnie at the bar to try again.` }),
      actions: [
        { label: "Retry job", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Keep going" },
      ],
    });
  }

  private openDead(): void {
    this.clearDialogsBeforeResult();
    this.shell.showDialog("result", {
      title: "Wasted",
      body: h("p", {
        text: "You bled out on the asphalt. Respawn keeps your progress for a 10% cut of the cash.",
      }),
      actions: [
        {
          label: "Respawn",
          variant: "primary",
          onClick: () => {
            this.session.respawn();
            this.updateHud();
          },
        },
        { label: "Restart level", onClick: () => this.restartLevel() },
      ],
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h(
        "div",
        {},
        h("h3", { text: title }),
        h("ul", {}, items.map((item) => h("li", { text: item }))),
      );
    return h(
      "div",
      {},
      section("Controls", [
        "WASD / arrows move or drive \u00b7 Space attacks or fires (on foot).",
        "E enters or exits cars and uses shop doors \u00b7 Q swaps weapon \u00b7 M uses a medkit.",
      ]),
      section("The city", [
        "Yellow marker: Vinnie's next campaign job. Green markers: side work - street race, taxi, delivery.",
        "100 campaign levels, then endless generated jobs from 101+. Progress unlocks the next level.",
        "Colored doors: weapon, vehicle and general shops. Cash pickups are green.",
        "Break away from the cops to cool your stars. Getting busted on a marked job fails it.",
      ]),
      section("Touch pad", [
        "D-pad moves \u00b7 FIRE attacks \u00b7 USE, SWAP, MED and HINT match the keyboard actions.",
      ]),
      section("Shortcuts", ["H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 I hint."]),
    );
  }

  /* ------------------------------------------------------------------ */
  /* HUD & toast                                                        */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const snapshot = this.session.hud();
    this.shell.setChip("level", snapshot.level);
    this.shell.setChip("cash", snapshot.cash);
    this.shell.setChip("hp", snapshot.hp);
    this.shell.setChip("armor", snapshot.armor);
    this.shell.setChip("med", snapshot.med);
    this.shell.setChip("wanted", snapshot.wanted);
    this.shell.setChip("weapon", snapshot.weapon);
    this.shell.setChip("time", snapshot.time);
    this.shell.setChip("best", snapshot.best);
    this.updateCanvasHud();
  }

  /** GTA-style stat strip drawn inside the play area. */
  private updateCanvasHud(): void {
    if (!this.hudIcons) return;
    const st = this.state;
    const snapshot = this.session.hud();
    const weapon = WEAPONS[st.cur] ?? WEAPONS[0];
    const wanted = wantedFromHeat(st.heat);

    const minutes = Math.floor(6 * 60 + st.time) % 1440;
    const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
    const mm = String(minutes % 60).padStart(2, "0");
    this.hudClockText.setText(`${hh}:${mm}`);
    this.hudMoneyText.setText(snapshot.cash);
    this.hudArmorText.setText(snapshot.armor.padStart(3, "0"));
    this.hudHpText.setText(snapshot.hp.padStart(3, "0"));
    this.hudWeaponText.setText(snapshot.weapon);

    const g = this.hudIcons;
    g.clear();
    const scale = this.hudIconScale;
    const rows = this.hudRows;
    const iconX = (text: Phaser.GameObjects.Text): number => Math.round(text.x - text.width - 6 * scale);
    const iconY = (row: number): number => row + Math.round(this.hudFont * 0.55);
    stampSprite(g, HEART_ROWS, { X: VGA.red }, iconX(this.hudHpText), iconY(rows.hp), scale);
    stampSprite(g, SHIELD_ROWS, { X: VGA.cyan }, iconX(this.hudArmorText), iconY(rows.armor), scale);
    const gun = GUN_ROWS[weapon?.id ?? "fist"] ?? GUN_ROWS["fist"] ?? [];
    stampSprite(g, gun, { X: VGA.silver }, iconX(this.hudWeaponText) - 4 * scale, iconY(rows.weapon), scale);
    const pitch = 6 * scale;
    const starX = this.hudRight - 2.5 * scale - 4 * pitch;
    const flash = wanted > 0 && Math.floor(st.time * 3) % 2 === 0;
    for (let i = 0; i < 5; i += 1) {
      const on = i < wanted;
      stampSprite(
        g,
        STAR_ROWS,
        { X: on ? (flash ? VGA.white : VGA.yellow) : MIX.inkMuted },
        starX + i * pitch,
        rows.stars,
        scale,
      );
    }

    // Objective sits at the top centre of the play area, not in the HUD panel.
    this.objectiveText.setFontSize(this.hudFont).setText(snapshot.objective);
    const box = this.objectiveBox;
    const boxW = Math.round(this.objectiveText.width) + 16;
    const boxH = this.hudFont + 8;
    box.clear();
    bevelRect(box, Math.round(this.scale.width / 2 - boxW / 2), 4, boxW, boxH, {
      fill: MIX.deepNavy,
      light: VGA.silver,
      dark: MIX.inkMuted,
      thickness: 1,
    });
  }

  private showToast(text: string): void {
    if (!this.toastText) return;
    this.toastText.setText(text).setAlpha(1).setVisible(true);
    this.positionToast();
    this.toastUntil = this.time.now + 2300;
  }

  private tickToast(dt: number): void {
    if (!this.toastText || !this.toastText.visible) return;
    if (this.time.now < this.toastUntil) return;
    const alpha = this.toastText.alpha - dt * 2;
    if (alpha <= 0) {
      this.toastText.setVisible(false).setAlpha(0);
      this.toastBox.clear();
    } else {
      this.toastText.setAlpha(alpha);
    }
  }

  private positionToast(): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const width = Math.max(150, Math.round(text.width) + 24);
    const height = 24;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.round(this.scale.height - 132);
    text.setPosition(Math.round(this.scale.width / 2), y + height / 2);
    box.clear();
    if (!text.visible) return;
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: ART.panel,
      light: ART.panelLight,
      dark: ART.panelDark,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Audio                                                               */
  /* ------------------------------------------------------------------ */

  private playSound(name: SfxName): void {
    if (this.muted) return;
    const spec = SOUNDS[name];
    try {
      this.audio ??= createAudioContext();
      if (!this.audio) return;
      if (this.audio.state === "suspended") void this.audio.resume();
      const now = this.audio.currentTime;
      const osc = this.audio.createOscillator();
      const gain = this.audio.createGain();
      osc.type = spec.type;
      osc.frequency.value = spec.f;
      if (spec.slide) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, spec.f + spec.slide), now + spec.d);
      }
      gain.gain.value = spec.v;
      gain.gain.exponentialRampToValueAtTime(0.001, now + spec.d);
      osc.connect(gain);
      gain.connect(this.audio.destination);
      osc.start(now);
      osc.stop(now + spec.d);
    } catch {
      /* audio unavailable */
    }
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  private addLabel(
    x: number,
    y: number,
    text: string,
    color = hex(VGA.white),
    size: PixelTextSize = 12,
    depth = DEPTH.districtLabel,
    originY = 1,
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(x, y, text, pixelTextStyle(size, color, { bold: true }))
      .setOrigin(0.5, originY)
      .setDepth(depth)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.trackWorld(label, true);
    return label;
  }

  /* ------------------------------------------------------------------ */
  /* World                                                               */
  /* ------------------------------------------------------------------ */

  private rebuildWorld(): void {
    const city = this.state.city;
    const stale = new Set(this.cityObjects);
    for (const obj of this.cityObjects) obj.destroy();
    this.cityObjects = [];
    this.worldObjects = this.worldObjects.filter((obj) => !stale.has(obj));
    this.cityGeneration += 1;
    for (const key of this.buildingTextureKeys) {
      if (this.textures.exists(key)) this.textures.remove(key);
    }
    this.buildingTextureKeys.length = 0;
    this.buildingBounds = [];
    this.dimmedBuildings.clear();
    this.cullables.length = 0;
    this.streetChunks.clear();
    this.skids.length = 0;
    this.skidGfx?.clear();
    this.lastSkid = { x: -999, y: -999 };
    this.lastCity = city;

    this.buildGround(city);
    this.buildBuildings(city);
  }

  private buildGround(city: City): void {
    this.bakeGroundTexture();
    this.trackWorld(
      this.add
        .image(0, 0, CITY_TEXTURE)
        .setOrigin(0, 0)
        .setScale(WW / MAP_VISUAL.width)
        .setDepth(DEPTH.ground),
      true,
    );
    this.paintStreetDetail(city);
    this.spawnTrees(city);
    this.spawnLights(city);

    const bands: Array<[number, number]> = [
      [0, WH * 0.31],
      [WH * 0.31, WH * 0.6],
      [WH * 0.6, WH],
    ];
    bands.forEach(([y0], index) => {
      const style = DISTRICTS[index];
      if (!style) return;
      this.addLabel(56, y0 + 26, style.name.toUpperCase(), hex(VGA.silver), 12, DEPTH.districtLabel);
    });
  }

  /** Bakes the converted reference map into one crisp pixel texture. */
  private bakeGroundTexture(): void {
    if (this.textures.exists(CITY_TEXTURE)) return;
    const { indices, width, height } = decodeMapVisual();
    const colors = MAP_VISUAL.palette.map((hexColor) => Number.parseInt(hexColor.slice(1), 16));
    const texture = this.textures.createCanvas(CITY_TEXTURE, width, height);
    if (!texture) return;
    const ctx = texture.context;
    const image = ctx.createImageData(width, height);
    const bytes = image.data;
    for (let i = 0; i < indices.length; i += 1) {
      const color = colors[indices[i] ?? 0] ?? 0;
      const o = i * 4;
      bytes[o] = (color >> 16) & 0xff;
      bytes[o + 1] = (color >> 8) & 0xff;
      bytes[o + 2] = color & 0xff;
      bytes[o + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  /**
   * Street markings, split into chunks so distance culling can hide them.
   * Each chunk is a Graphics object centred on its own world area.
   */
  private streetChunk(x: number, y: number): Phaser.GameObjects.Graphics {
    const size = 4800;
    const key = `${Math.floor(x / size)}:${Math.floor(y / size)}`;
    let chunk = this.streetChunks.get(key);
    if (!chunk) {
      chunk = this.trackWorld(this.add.graphics().setDepth(DEPTH.road), true);
      this.streetChunks.set(key, chunk);
      this.cullables.push({
        obj: chunk,
        x: (Math.floor(x / size) + 0.5) * size,
        y: (Math.floor(y / size) + 0.5) * size,
        radius: size * 0.71,
      });
    }
    return chunk;
  }

  private paintStreetDetail(city: City): void {
    // Each chunk gets its own marking budget: chunks are distance-culled, so
    // the map can be densely marked while only visible chunks are rendered.
    const marks = new Map<Phaser.GameObjects.Graphics, number>();
    const canMark = (g: Phaser.GameObjects.Graphics, cost: number): boolean => {
      const used = marks.get(g) ?? 0;
      if (used + cost > 1200) return false;
      marks.set(g, used + cost);
      return true;
    };
    // Lane dashes along each street, kept clear of junctions.
    for (const road of city.roads) {
      const a = city.nodes[road.a];
      const b = city.nodes[road.b];
      if (!a || !b) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 100) continue;
      const nx = (b.x - a.x) / len;
      const ny = (b.y - a.y) / len;
      for (let d = 40; d < len - 40; d += 40) {
        const x = a.x + nx * d;
        const y = a.y + ny * d;
        if (solid(city, x, y)) continue;
        const chunk = this.streetChunk(x, y);
        if (!canMark(chunk, 1)) continue;
        pixelLine(chunk, x - nx * 5, y - ny * 5, x + nx * 5, y + ny * 5, ART.lane, 2);
      }
    }

    // Lane arrows on the right-hand lane of each street.
    for (const road of city.roads) {
      const a = city.nodes[road.a];
      const b = city.nodes[road.b];
      if (!a || !b) continue;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 200) continue;
      const nx = (b.x - a.x) / len;
      const ny = (b.y - a.y) / len;
      const sx = -ny;
      const sy = nx;
      for (let d = 80; d < len - 80; d += 160) {
        for (const travel of [1, -1]) {
          const x = a.x + nx * d + sx * road.width * 0.22 * travel;
          const y = a.y + ny * d + sy * road.width * 0.22 * travel;
          if (solid(city, x, y)) continue;
          const chunk = this.streetChunk(x, y);
          if (!canMark(chunk, 3)) continue;
          const fx = nx * travel;
          const fy = ny * travel;
          pixelLine(chunk, x - fx * 6, y - fy * 6, x + fx * 8, y + fy * 8, MIX.silverLight, 2);
          pixelLine(chunk, x + fx * 8, y + fy * 8, x + fx * 2 + sx * 4, y + fy * 2 + sy * 4, MIX.silverLight, 2);
          pixelLine(chunk, x + fx * 8, y + fy * 8, x + fx * 2 - sx * 4, y + fy * 2 - sy * 4, MIX.silverLight, 2);
        }
      }
    }

    // Zebra bars at junctions, bounded by the per-chunk budget.
    for (let node = 0; node < city.nodes.length; node += 1) {
      const n = city.nodes[node];
      const incident = city.nodeRoads[node] ?? [];
      if (!n || incident.length < 4 || solid(city, n.x, n.y)) continue;
      const chunk = this.streetChunk(n.x, n.y);
      for (const roadIndex of incident) {
        const road = city.roads[roadIndex];
        if (!road) continue;
        const otherIndex = road.a === node ? road.b : road.a;
        const o = city.nodes[otherIndex];
        if (!o) continue;
        const ang = Math.atan2(o.y - n.y, o.x - n.x);
        const nx = Math.cos(ang);
        const ny = Math.sin(ang);
        const sx = -ny;
        const sy = nx;
        const offset = road.width / 2 + 8;
        const half = road.width / 2 - 6;
        if (!canMark(chunk, 3)) continue;
        for (let k = 0; k < 3; k += 1) {
          const cx = n.x + nx * (offset + k * 7);
          const cy = n.y + ny * (offset + k * 7);
          pixelLine(chunk, cx - sx * half, cy - sy * half, cx + sx * half, cy + sy * half, MIX.silverLight, 3);
        }
      }
    }

    // Painted stalls and a P sign in surfaced parking lots.
    for (const lot of city.lots) {
      const chunk = this.streetChunk(lot.x + lot.w / 2, lot.y + lot.h / 2);
      chunk.fillStyle(MIX.silverLight, 1);
      for (let x = lot.x + 18; x < lot.x + lot.w - 10; x += 26) {
        for (let y = lot.y + 14; y < lot.y + lot.h - 10; y += 54) {
          chunk.fillRect(Math.round(x), Math.round(y), 1, 18);
        }
      }
      stampSprite(chunk, PARKING_SIGN, { X: VGA.white }, lot.x + 18, lot.y + 28, 2);
    }

    // Bridges: steel railings and expansion joints over the water.
    for (const bridge of city.bridges) {
      const len = Math.hypot(bridge.x2 - bridge.x1, bridge.y2 - bridge.y1);
      if (len < 10) continue;
      const chunk = this.streetChunk((bridge.x1 + bridge.x2) / 2, (bridge.y1 + bridge.y2) / 2);
      const nx = (bridge.x2 - bridge.x1) / len;
      const ny = (bridge.y2 - bridge.y1) / len;
      const sx = -ny;
      const sy = nx;
      const half = bridge.width / 2 - 1;
      for (const side of [-1, 1]) {
        const ox = sx * half * side;
        const oy = sy * half * side;
        pixelLine(chunk, bridge.x1 + ox, bridge.y1 + oy, bridge.x2 + ox, bridge.y2 + oy, MIX.deepGray, 2);
      }
      for (let d = 26; d < len; d += 36) {
        const x = bridge.x1 + nx * d;
        const y = bridge.y1 + ny * d;
        pixelLine(chunk, x - sx * (half - 1), y - sy * (half - 1), x + sx * (half - 1), y + sy * (half - 1), MIX.inkMuted, 1);
      }
    }
  }

  private spawnTrees(city: City): void {
    for (const tree of city.trees) {
      const img = this.trackWorld(
        this.add
          .image(tree.x, tree.y, treeTextureKey(tree.variant))
          .setOrigin(0.5, 1)
          .setDepth(tree.y),
        true,
      );
      this.cullables.push({ obj: img, x: tree.x, y: tree.y });
    }
    for (const prop of city.props) {
      const img = this.trackWorld(
        this.add
          .image(prop.x, prop.y, propTextureKey(prop.kind))
          .setOrigin(0.5, 1)
          .setDepth(prop.y),
        true,
      );
      this.cullables.push({ obj: img, x: prop.x, y: prop.y });
    }
  }

  private spawnLights(city: City): void {
    this.lightViews = [];
    for (const node of city.lights) {
      const n = city.nodes[node];
      if (!n) continue;
      const phase = lightPhase(node, 0);
      const img = this.trackWorld(
        this.add
          .image(n.x + 12, n.y + 14, lightTextureKey(phase))
          .setOrigin(0.5, 1)
          .setDepth(n.y + 14),
        true,
      );
      this.lightViews.push({ node, img, phase });
      this.cullables.push({ obj: img, x: n.x, y: n.y });
    }
  }

  private syncLights(): void {
    for (const view of this.lightViews) {
      const phase = lightPhase(view.node, this.state.time);
      if (phase === view.phase) continue;
      view.phase = phase;
      view.img.setTexture(lightTextureKey(phase));
    }
  }

  private buildBuildings(city: City): void {
    city.buildings.forEach((b, index) => {
      const projection = projectBuilding(b);
      const x0 = projection.roof.x;
      const y0 = projection.roof.y;
      const key = `gta:building:${this.cityGeneration}:${index}`;
      // Bake each block into one texture: a quad batches, a Graphics does not.
      const g = this.make.graphics();
      g.translateCanvas(-x0, -y0);
      this.paintBuilding(g, b, projection);
      g.generateTexture(key, b.w, projection.height + b.h);
      g.destroy();
      this.buildingTextureKeys.push(key);

      const img = this.trackWorld(
        this.add.image(x0, y0, key).setOrigin(0, 0).setDepth(projection.depth),
        true,
      );
      this.cullables.push({ obj: img, x: b.x + b.w / 2, y: b.y + b.h / 2 });
      this.buildingBounds.push({
        x: projection.roof.x,
        y: projection.roof.y,
        w: projection.roof.w,
        h: projection.roof.h + projection.facade.h,
        depth: projection.depth,
        view: img,
      });
      if (b.label) this.addBuildingLabel(b, projection);
    });
  }

  private paintBuilding(
    g: Phaser.GameObjects.Graphics,
    b: CityBuilding,
    projection: BuildingProjection,
  ): void {
    const district = districtOf(b.y);
    const palette = BUILDING_PALETTES[district] ?? BUILDING_PALETTES[0] ?? [VGA.gray];
    const hash = Math.abs(Math.floor(b.x / T) * 7 + Math.floor(b.y / T) * 13);
    const fill = b.poi ? snapToPalette(b.c) : (palette[hash % palette.length] ?? VGA.gray);
    const { roof, facade } = projection;

    // Facade wall.
    g.fillStyle(fill, 1);
    g.fillRect(facade.x, facade.y, facade.w, facade.h);
    g.fillStyle(shade(fill, -28), 1);
    for (let x = facade.x + 14; x < facade.x + facade.w - 10; x += 26) {
      g.fillRect(x, facade.y + 2, 2, facade.h - 4);
    }
    g.fillStyle(shade(fill, -48), 1);
    g.fillRect(facade.x, facade.y + facade.h - 3, facade.w, 3);

    // Facade windows, styled per district and leaving room for shopfronts.
    const reserve = b.poi ? 17 : 12;
    const windowW = district === 1 ? 8 : 6;
    const pitch = windowW + 6;
    for (let wy = facade.y + 4; wy <= facade.y + facade.h - reserve; wy += 10) {
      for (let wx = facade.x + 6; wx <= facade.x + facade.w - windowW - 2; wx += pitch) {
        const lit = ((wx * 13 + wy * 7) & 15) === 0;
        g.fillStyle(MIX.deepNavy, 1);
        g.fillRect(wx, wy, windowW, 6);
        g.fillStyle(lit ? VGA.yellow : MIX.deepGray, 1);
        g.fillRect(wx + 1, wy + 1, windowW - 2, 4);
        if (!lit) {
          g.fillStyle(VGA.navy, 1);
          g.fillRect(wx + 1, wy + 1, 2, 2);
        }
        if (district === 2 && wy > facade.y + 6) {
          g.fillStyle(shade(fill, 40), 1);
          g.fillRect(wx - 1, wy + 6, windowW + 2, 1);
        }
      }
    }

    // Street-level door and stoop for ordinary buildings.
    if (!b.poi && facade.h >= 10) {
      const doorX = facade.x + 6 + (hash % Math.max(1, Math.round(facade.w - 18)));
      g.fillStyle(MIX.deepGray, 1);
      g.fillRect(doorX, facade.y + facade.h - 10, 8, 10);
      g.fillStyle(VGA.black, 1);
      g.fillRect(doorX, facade.y + facade.h - 10, 8, 1);
      g.fillRect(doorX, facade.y + facade.h - 10, 1, 10);
      g.fillRect(doorX + 7, facade.y + facade.h - 10, 1, 10);
      g.fillStyle(VGA.yellow, 1);
      g.fillRect(doorX + 5, facade.y + facade.h - 6, 1, 1);
      g.fillStyle(shade(fill, 48), 1);
      g.fillRect(doorX - 1, facade.y + facade.h - 1, 10, 1);
    }

    // Roof plane with parapet and rooftop clutter.
    this.paintRoof(g, roof, fill, hash);

    // Ground contact line.
    g.fillStyle(VGA.black, 1);
    g.fillRect(facade.x, facade.y + facade.h - 1, facade.w, 1);

    // Street-level shop awnings on ordinary buildings, deterministic.
    if (!b.poi && facade.w >= 60 && hash % 3 === 0) {
      const awningColors = [VGA.red, VGA.teal, VGA.olive, VGA.magenta];
      const count = 1 + (hash % 3);
      for (let i = 0; i < count; i += 1) {
        const ax = b.x + 8 + ((hash + i * 37) % Math.max(1, Math.round(b.w - 26)));
        g.fillStyle(awningColors[(hash + i) % awningColors.length] ?? VGA.red, 1);
        g.fillRect(ax, facade.y + facade.h - 9, 14, 4);
        g.fillStyle(VGA.black, 1);
        g.fillRect(ax, facade.y + facade.h - 5, 14, 1);
      }
    }

    if (b.poi) this.paintShopFront(g, b, facade);
  }

  /** Roof surface with parapet, gravel scanlines and deterministic clutter. */
  private paintRoof(
    g: Phaser.GameObjects.Graphics,
    roof: { x: number; y: number; w: number; h: number },
    fill: number,
    hash: number,
  ): void {
    const roofFill = hash % 4 === 0 ? MIX.inkMuted : shade(fill, 24);
    const innerX = roof.x + 3;
    const innerY = roof.y + 3;
    const innerW = roof.w - 6;
    const innerH = roof.h - 6;

    g.fillStyle(roofFill, 1);
    g.fillRect(roof.x, roof.y, roof.w, roof.h);
    g.fillStyle(shade(roofFill, 14), 1);
    g.fillRect(innerX, innerY, innerW, innerH);

    // Gravel texture: one scanline every 8px, never a gradient.
    g.fillStyle(shade(roofFill, -14), 1);
    for (let y = innerY + 4; y < innerY + innerH; y += 8) g.fillRect(innerX, y, innerW, 1);

    // Parapet: light north/west, dark south/east.
    g.fillStyle(shade(fill, 56), 1);
    g.fillRect(roof.x, roof.y, roof.w, 2);
    g.fillRect(roof.x, roof.y, 2, roof.h);
    g.fillStyle(shade(fill, -40), 1);
    g.fillRect(roof.x, roof.y + roof.h - 2, roof.w, 2);
    g.fillRect(roof.x + roof.w - 2, roof.y, 2, roof.h);

    if (innerW < 24 || innerH < 24) return;

    // Clutter on a deterministic slot grid, sparse and bounded.
    let placed = 0;
    for (let y = innerY + 12; y < innerY + innerH - 10 && placed < 6; y += 26) {
      for (let x = innerX + 12; x < innerX + innerW - 12 && placed < 6; x += 30) {
        const seed = Math.abs((x * 31 + y * 17 + hash * 7) | 0) % 100;
        if (seed < 52) continue;
        placed += 1;
        switch (seed % 6) {
          case 0: {
            g.fillStyle(VGA.black, 1);
            g.fillRect(x, y, 13, 10);
            g.fillStyle(MIX.inkMuted, 1);
            g.fillRect(x + 1, y + 1, 11, 8);
            g.fillStyle(VGA.silver, 1);
            g.fillRect(x + 2, y + 2, 9, 5);
            g.fillStyle(MIX.deepGray, 1);
            g.fillRect(x + 3, y + 7, 7, 1);
            break;
          }
          case 1: {
            g.fillStyle(MIX.deepGray, 1);
            g.fillRect(x, y, 5, 5);
            g.fillStyle(VGA.silver, 1);
            g.fillRect(x + 1, y + 1, 3, 3);
            g.fillStyle(VGA.black, 1);
            g.fillRect(x + 2, y + 2, 1, 1);
            break;
          }
          case 2: {
            g.fillStyle(MIX.deepGray, 1);
            g.fillRect(x, y, 12, 7);
            g.fillStyle(MIX.deepNavy, 1);
            g.fillRect(x + 1, y + 1, 10, 5);
            g.fillStyle(VGA.cyan, 1);
            g.fillRect(x + 2, y + 2, 3, 1);
            g.fillRect(x + 3, y + 3, 3, 1);
            break;
          }
          case 3: {
            g.fillStyle(shade(fill, 48), 1);
            g.fillRect(x, y, 16, 12);
            g.fillStyle(shade(fill, 12), 1);
            g.fillRect(x + 2, y + 3, 12, 9);
            g.fillStyle(VGA.black, 1);
            g.fillRect(x + 6, y + 8, 4, 4);
            g.fillStyle(shade(fill, 64), 1);
            g.fillRect(x, y, 16, 1);
            break;
          }
          case 4: {
            g.fillStyle(MIX.brown, 1);
            g.fillRect(x + 2, y + 6, 2, 6);
            g.fillRect(x + 9, y + 6, 2, 6);
            g.fillStyle(MIX.brownLight, 1);
            g.fillRect(x, y, 13, 7);
            g.fillStyle(MIX.brown, 1);
            g.fillRect(x, y + 6, 13, 1);
            g.fillStyle(MIX.deepOlive, 1);
            g.fillRect(x + 1, y + 1, 11, 1);
            break;
          }
          default: {
            g.fillStyle(VGA.gray, 1);
            g.fillRect(x + 3, y - 8, 1, 12);
            g.fillStyle(VGA.red, 1);
            g.fillRect(x + 3, y - 9, 1, 2);
            break;
          }
        }
      }
    }

    // Setback penthouse on big roofs, drawn last so it stays clean.
    if (roof.w > 110 && roof.h > 90 && hash % 2 === 0) {
      const px = innerX + Math.round(innerW * 0.55);
      const py = innerY + Math.round(innerH * 0.2);
      const pw = Math.min(34, innerX + innerW - px - 4);
      const ph = Math.min(24, innerY + innerH - py - 4);
      if (pw > 16 && ph > 12) {
        g.fillStyle(shade(fill, 48), 1);
        g.fillRect(px, py, pw, ph);
        g.fillStyle(shade(fill, 16), 1);
        g.fillRect(px + 2, py + 4, pw - 4, ph - 6);
        g.fillStyle(VGA.black, 1);
        g.fillRect(px + Math.round(pw / 2) - 2, py + ph - 5, 4, 5);
        g.fillStyle(shade(fill, 64), 1);
        g.fillRect(px, py, pw, 1);
        g.fillRect(px, py, 1, ph);
      }
    }
  }

  private paintShopFront(
    g: Phaser.GameObjects.Graphics,
    b: CityBuilding,
    facade: { x: number; y: number; w: number; h: number },
  ): void {
    const poi = b.poi ? this.state.city.pois[b.poi] : null;
    const cx = poi?.dx ?? b.x + b.w / 2;
    const baseY = facade.y + facade.h;
    const awningW = Math.min(36, b.w - 12);
    const ax = Math.round(cx - awningW / 2);
    const ay = baseY - 16;

    for (let i = 0; i < awningW; i += 4) {
      g.fillStyle(Math.floor(i / 4) % 2 === 0 ? snapToPalette(b.c) : VGA.white, 1);
      g.fillRect(ax + i, ay, 4, 5);
    }
    g.fillStyle(VGA.black, 1);
    g.fillRect(ax, ay + 5, awningW, 1);

    g.fillStyle(MIX.deepGray, 1);
    g.fillRect(Math.round(cx) - 6, baseY - 10, 12, 10);
    g.fillStyle(VGA.black, 1);
    g.fillRect(Math.round(cx) - 6, baseY - 10, 12, 1);
    g.fillRect(Math.round(cx) - 6, baseY - 10, 1, 10);
    g.fillRect(Math.round(cx) + 5, baseY - 10, 1, 10);
    g.fillStyle(VGA.yellow, 1);
    g.fillRect(Math.round(cx) + 2, baseY - 6, 2, 2);
  }

  private addBuildingLabel(b: CityBuilding, projection: BuildingProjection): void {
    if (!b.label) return;
    const bandW = Math.min(b.w - 8, 104);
    const bandX = Math.round(b.x + b.w / 2 - bandW / 2);
    const bandY = projection.roof.y + projection.roof.h - 18;
    this.trackWorld(
      this.add
        .text(b.x + b.w / 2, bandY + 1, b.label, pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5, 0)
        .setDepth(projection.depth + 1)
        .setShadow(1, 1, "#000000", 0, true, true),
      true,
    );

    const band = this.trackWorld(this.add.graphics().setDepth(projection.depth + 1), true);
    band.fillStyle(MIX.deepNavy, 1);
    band.fillRect(bandX, bandY, bandW, 14);
    band.fillStyle(VGA.silver, 1);
    band.fillRect(bandX, bandY, bandW, 1);
    band.fillRect(bandX, bandY, 1, 14);
    band.fillStyle(MIX.inkMuted, 1);
    band.fillRect(bandX, bandY + 13, bandW, 1);
    band.fillRect(bandX + bandW - 1, bandY, 1, 14);
  }

  private renderFrame(): void {
    this.syncFx();
    this.syncVehicles();
    this.syncNpcs();
    this.syncPlayer();
    this.syncLights();
    this.syncSkids();
    this.renderMarkers();
    this.drawMinimapDynamic();
    this.followCamera();
  }

  /**
   * Distance culling for static world objects. Phaser does not cull game
   * objects itself, so anything beyond the camera's reach is toggled off.
   */
  private updateCulling(dt: number): void {
    this.cullClock += dt;
    if (this.cullClock < 0.15) return;
    this.cullClock = 0;
    const cam = this.cameras.main;
    // Half the viewport diagonal (in world px) plus margin for tall buildings.
    const radius = (0.5 * Math.hypot(cam.width, cam.height)) / cam.zoom + 700;
    const px = this.state.px;
    const py = this.state.py;
    for (const entry of this.cullables) {
      const dx = entry.x - px;
      const dy = entry.y - py;
      const reach = radius + (entry.radius ?? 0);
      entry.obj.visible = dx * dx + dy * dy <= reach * reach;
    }
  }

  /** Leaves tyre marks while the player drifts, brakes hard or corners fast. */
  private syncSkids(): void {
    const car = this.state.car;
    if (!car) return;
    const drifting = this.held.has("Space") || Math.abs(car.spd) > 190;
    if (!drifting) return;
    if (Math.hypot(car.x - this.lastSkid.x, car.y - this.lastSkid.y) < 6) return;
    this.lastSkid = { x: car.x, y: car.y };
    const sideX = -Math.sin(car.ang) * 9;
    const sideY = Math.cos(car.ang) * 9;
    const backX = Math.cos(car.ang) * 13;
    const backY = Math.sin(car.ang) * 13;
    this.skids.push({ x: car.x - backX + sideX, y: car.y - backY + sideY });
    this.skids.push({ x: car.x - backX - sideX, y: car.y - backY - sideY });
    while (this.skids.length > 260) this.skids.shift();

    const g = this.skidGfx;
    g.clear();
    g.fillStyle(MIX.deepGray, 1);
    for (const mark of this.skids) g.fillRect(Math.round(mark.x), Math.round(mark.y), 3, 3);
  }

  private syncFx(): void {
    const st = this.state;
    const air = this.airFx;
    const ground = this.groundFx;
    air.clear();
    ground.clear();
    this.markerLabel.setVisible(false);

    for (const p of st.pickups) {
      if (!p.on) continue;
      const bob = Math.round(Math.sin(st.time * 4 + p.x) * 1);
      pixelEllipse(ground, p.x, p.y + bob + 4, 8, 3, VGA.black);
      pixelEllipse(ground, p.x, p.y + bob, 7, 7, VGA.green);
      pixelEllipseOutline(ground, p.x, p.y + bob, 7, 7, MIX.deepGreen, 2);
      pixelRect(ground, p.x - 1, p.y + bob - 3, 2, 7, VGA.lime);
      pixelRect(ground, p.x - 3, p.y + bob - 1, 6, 2, VGA.lime);
    }

    for (const b of st.bullets) {
      pixelRect(air, b.x - 1, b.y - 1, 3, 3, b.who === "p" ? VGA.yellow : VGA.magenta);
    }

    for (const f of st.fxs) {
      const progress = f.t / f.dur;
      const radius = Math.max(2, Math.round(f.r * (0.3 + 0.7 * progress)));
      pixelEllipseOutline(air, f.x, f.y, radius, radius, snapToPalette(f.c), 2);
    }

    if (!st.car) {
      const aimY = st.py + 4;
      pixelEllipseOutline(ground, st.px, aimY, 10, 5, ART.player, 1);
      pixelLine(ground, st.px, aimY, st.px + st.dirX * 16, aimY + st.dirY * 16, ART.player, 2);
      const tipX = Math.round(st.px + st.dirX * 18);
      const tipY = Math.round(aimY + st.dirY * 18);
      pixelRect(ground, tipX - 1, tipY - 1, 3, 3, ART.player);
    }
  }

  private syncVehicles(): void {
    const seen = new Set<Vehicle>();
    for (const v of this.state.vehs) {
      if (v.dead) continue;
      seen.add(v);
      let view = this.vehicleViews.get(v);
      if (!view) {
        view = {
          body: this.trackWorld(
            this.add
              .image(0, 0, carTextureKey(v.spec.id, "e", "body"))
              .setOrigin(0.5, 1)
              .setTint(snapToPalette(v.spec.col)),
          ),
          detail: this.trackWorld(
            this.add.image(0, 0, carTextureKey(v.spec.id, "e", "detail")).setOrigin(0.5, 1),
          ),
          dir: null,
        };
        this.vehicleViews.set(v, view);
      }
      const dir = dirFromAngle(v.ang);
      if (view.dir !== dir) {
        view.dir = dir;
        view.body.setTexture(carTextureKey(v.spec.id, dir, "body"));
        view.detail.setTexture(carTextureKey(v.spec.id, dir, "detail"));
      }
      const feetY = v.y + v.spec.h / 2;
      view.body.setPosition(Math.round(v.x), Math.round(feetY)).setDepth(feetY);
      view.detail.setPosition(Math.round(v.x), Math.round(feetY)).setDepth(feetY + 0.001);

      if (v.hp < v.spec.hp) {
        const barY = Math.round(feetY - 34);
        pixelRect(this.airFx, v.x - 14, barY, 28, 4, VGA.black);
        pixelRect(this.airFx, v.x - 13, barY + 1, 26, 2, MIX.deepGray);
        pixelRect(this.airFx, v.x - 13, barY + 1, Math.max(0, Math.round((26 * v.hp) / v.spec.hp)), 2, VGA.red);
      }
    }
    for (const [v, view] of this.vehicleViews) {
      if (seen.has(v)) continue;
      this.dropWorld(view.body, view.detail);
      view.body.destroy();
      view.detail.destroy();
      this.vehicleViews.delete(v);
    }
  }

  private syncNpcs(): void {
    const st = this.state;
    const seen = new Set<Npc>();
    for (const n of st.npcs) {
      if (n.dead) continue;
      seen.add(n);
      let view = this.npcViews.get(n);
      if (!view) {
        view = {
          img: this.trackWorld(this.add.image(0, 0, pedTextureKey("civ", 0, "s", 0)).setOrigin(0.5, 1)),
          dir: "s",
          frame: -1,
          lx: n.x,
          ly: n.y,
          variant: n.kind === "civ" ? Math.abs(Math.round(n.x * 0.13 + n.y * 0.29)) % CIV_VARIANTS : 0,
        };
        this.npcViews.set(n, view);
      }
      const dx = n.x - view.lx;
      const dy = n.y - view.ly;
      const moving = Math.abs(dx) + Math.abs(dy) > 0.4;
      if (moving) view.dir = dir8FromVector(dx, dy);
      view.lx = n.x;
      view.ly = n.y;

      const variant = view.variant;
      const frame =
        moving && !this.reducedMotion
          ? (PED_WALK_FRAMES[Math.floor(st.time * 7) % PED_WALK_FRAMES.length] ?? 0)
          : 0;
      const key = pedTextureKey(n.kind, variant, view.dir, frame);
      if (view.frame !== frame || view.img.texture.key !== key) {
        view.frame = frame;
        view.img.setTexture(key);
      }
      const feetY = n.y + 4;
      view.img.setPosition(Math.round(n.x), Math.round(feetY)).setDepth(feetY);
    }
    for (const [n, view] of this.npcViews) {
      if (seen.has(n)) continue;
      this.dropWorld(view.img);
      view.img.destroy();
      this.npcViews.delete(n);
    }
  }

  private syncPlayer(): void {
    const st = this.state;
    const moved =
      Math.abs(st.px - this.lastPlayer.x) + Math.abs(st.py - this.lastPlayer.y) > 0.4;
    this.lastPlayer = { x: st.px, y: st.py };
    if (st.car) {
      this.playerView.setVisible(false);
      this.playerGhost.clear();
      for (const view of this.dimmedBuildings) view.setAlpha(1);
      this.dimmedBuildings.clear();
      return;
    }
    const dir = dir8FromVector(st.dirX, st.dirY);
    const frame =
      moved && !this.reducedMotion
        ? (PED_WALK_FRAMES[Math.floor(st.time * 9) % PED_WALK_FRAMES.length] ?? 0)
        : 0;
    const feetY = st.py + 4;
    this.playerView
      .setVisible(true)
      .setTexture(pedTextureKey("player", 0, dir, frame))
      .setPosition(Math.round(st.px), Math.round(feetY))
      .setDepth(feetY);
    this.syncPlayerGhost(dir, frame, feetY);
  }

  /** Checker silhouette above the roof whenever a building hides the player. */
  private syncPlayerGhost(dir: Dir8, frame: number, feetY: number): void {
    const g = this.playerGhost;
    g.clear();
    const st = this.state;
    const top = feetY - 19;
    const left = st.px - 6;
    const right = st.px + 6;
    const overlapping = new Set<Phaser.GameObjects.Image>();
    let maxDepth = -Infinity;
    for (const b of this.buildingBounds) {
      if (b.depth <= feetY) continue;
      if (right < b.x || left > b.x + b.w) continue;
      if (feetY < b.y || top > b.y + b.h) continue;
      overlapping.add(b.view);
      if (b.depth > maxDepth) maxDepth = b.depth;
    }
    for (const view of this.dimmedBuildings) {
      if (!overlapping.has(view)) view.setAlpha(1);
    }
    for (const view of overlapping) view.setAlpha(0.45);
    this.dimmedBuildings = overlapping;
    if (maxDepth === -Infinity) return;
    g.setDepth(maxDepth + 0.5);
    stampDither(g, pedGrids(dir, frame), PLAYER_GHOST_PALETTE, st.px, feetY);
  }

  private markerPoint(): { x: number; y: number } | null {
    const st = this.state;
    if (st.mission) {
      const step = st.mission.d.steps[st.mission.si];
      if (!step) return null;
      const point = stepPoint(st, step);
      if (point) return point;
      if (step.k === "kill") {
        const ware = st.city.pois["ware"];
        return ware ? { x: ware.dx, y: ware.dy } : null;
      }
      return null;
    }
    if (st.side) {
      const point = sidePoint(st);
      return point ? { x: point.x, y: point.y } : null;
    }
    const bar = st.city.pois["bar"];
    return bar ? { x: bar.dx, y: bar.dy } : null;
  }

  private renderMarkers(): void {
    const g = this.groundFx;
    const st = this.state;
    const point = this.markerPoint();
    if (!point) {
      this.markerArrow.clear();
      return;
    }
    const color = st.mission ? ART.job : st.side ? ART.side : ART.job;
    this.drawMarkerArrow(point, color);
    // Stepped pulse: four discrete sizes, no smooth sine easing.
    const step = this.reducedMotion ? 0 : Math.floor((st.time * 5) / Math.PI) % 4;
    const pulse = 4 + step;
    pixelEllipseOutline(g, point.x, point.y, 17, 17, color, 3);
    pixelEllipse(g, point.x, point.y, pulse, pulse, color);
    if (st.time < st.hintUntil) {
      const radius = 26 + (this.reducedMotion ? 0 : step * 2);
      pixelEllipseOutline(g, point.x, point.y, radius, radius, color, 1);
    }
    const label = st.mission
      ? (st.mission.d.steps[st.mission.si]?.t ?? "JOB")
      : st.side
        ? (sidePoint(st)?.label ?? "SIDE")
        : "JOB";
    this.markerLabel
      .setVisible(true)
      .setPosition(Math.round(point.x), Math.round(point.y) - 26)
      .setColor(hex(color))
      .setText(label.length > 40 ? `${label.slice(0, 38)}\u2026` : label);
  }

  /** Edge arrow pointing at the objective when it leaves the screen. */
  private drawMarkerArrow(point: { x: number; y: number }, color: number): void {
    const g = this.markerArrow;
    g.clear();
    const cam = this.cameras.main;
    const zoom = cam.zoom;
    const sx = (point.x - cam.scrollX - cam.width / 2) * zoom + cam.width / 2;
    const sy = (point.y - cam.scrollY - cam.height / 2) * zoom + cam.height / 2;
    const margin = 64;
    const width = this.scale.width;
    const height = this.scale.height;
    if (sx >= margin && sx <= width - margin && sy >= margin && sy <= height - margin) return;

    const cx = width / 2;
    const cy = height / 2;
    const dx = sx - cx;
    const dy = sy - cy;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const halfW = width / 2 - margin;
    const halfH = height / 2 - margin;
    const t = Math.min(halfW / Math.max(1e-6, Math.abs(nx)), halfH / Math.max(1e-6, Math.abs(ny)));
    const ex = cx + nx * t;
    const ey = cy + ny * t;
    const px = -ny;
    const py = nx;
    fillPolygon(
      g,
      [
        [ex + nx * 10, ey + ny * 10],
        [ex - nx * 6 + px * 7, ey - ny * 6 + py * 7],
        [ex - nx * 6 - px * 7, ey - ny * 6 - py * 7],
      ],
      color,
    );
    g.fillStyle(VGA.black, 1);
    g.fillRect(Math.round(ex - nx * 9) - 1, Math.round(ey - ny * 9) - 1, 3, 3);
  }

  /** Minimap chrome; the city itself is the ground texture. */
  private drawMinimapBase(): void {
    const g = this.minimapBase;
    if (!g) return;
    const { x, y, w, h } = this.minimapRect;
    g.clear();

    hardShadow(g, x - 4, y - 4, w + 8, h + 8, 2);
    bevelRect(g, x - 4, y - 4, w + 8, h + 8, {
      light: ART.panelLight,
      dark: ART.panelDark,
      thickness: 2,
    });
  }

  /** Moving blips, wanted stars and the sunken rim, redrawn every frame. */
  private drawMinimapDynamic(): void {
    const g = this.minimapDyn;
    if (!g) return;
    const { x, y, w, h } = this.minimapRect;
    const scale = w / WW;
    const st = this.state;
    g.clear();

    for (const key of Object.keys(POI_DEFS)) {
      const poi = st.city.pois[key];
      if (!poi) continue;
      g.fillStyle(snapToPalette(poi.c), 1);
      g.fillRect(x + Math.round(poi.cx * scale) - 2, y + Math.round(poi.cy * scale) - 2, 5, 5);
    }

    for (const n of st.npcs) {
      if (n.kind !== "cop") continue;
      g.fillStyle(VGA.red, 1);
      g.fillRect(x + Math.round(n.x * scale) - 1, y + Math.round(n.y * scale) - 1, 2, 2);
    }

    const marker = this.markerPoint();
    if (marker) {
      g.fillStyle(ART.job, 1);
      g.fillRect(x + Math.round(marker.x * scale) - 2, y + Math.round(marker.y * scale) - 2, 5, 5);
    }

    const blink = Math.floor(st.time * 6) % 2 === 0;
    g.fillStyle(blink ? VGA.white : ART.player, 1);
    g.fillRect(x + Math.round(st.px * scale) - 2, y + Math.round(st.py * scale) - 2, 4, 4);

    const wanted = wantedFromHeat(st.heat);
    g.fillStyle(VGA.black, 1);
    g.fillRect(x + w - 64, y + h - 16, 62, 14);
    for (let index = 0; index < 5; index += 1) {
      stampSprite(
        g,
        STAR_ROWS,
        { X: index < wanted ? VGA.yellow : MIX.deepGray },
        x + w - 57 + index * 12,
        y + h - 8,
        2,
      );
    }

    bevelRect(g, x, y, w, h, {
      raised: false,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
  }

  private followCamera(): void {
    const cam = this.cameras.main;
    const st = this.state;
    const zoom = cam.zoom;
    // The camera zooms around its origin (centre), so the scroll that keeps an
    // object centred is `position - half the viewport`, independent of zoom.
    const halfW = cam.width / 2;
    const halfH = cam.height / 2;
    const maxX = Math.max(0, WW - cam.width / zoom);
    const maxY = Math.max(0, WH - cam.height / zoom);
    // Lead the view in the driving direction, scaled by speed so the camera
    // never snaps sideways when entering a car or reversing.
    const speed = st.car ? Math.min(1, Math.abs(st.car.spd) / 120) : 0;
    const lead = 46 * speed;
    const focusX = st.px + (st.car ? Math.cos(st.car.ang) * lead : 0);
    const focusY = st.py + (st.car ? Math.sin(st.car.ang) * lead : 0);
    const tx = clamp(focusX - halfW, 0, maxX);
    const ty = clamp(focusY - halfH, 0, maxY);
    // Ease without per-frame rounding: rounding stalls the camera one pixel
    // short and jitters the view left and right.
    const ease = (value: number, target: number): number => {
      const next = value + (target - value) * 0.2;
      return Math.abs(target - next) < 0.5 ? target : next;
    };
    cam.scrollX = ease(cam.scrollX, tx);
    cam.scrollY = ease(cam.scrollY, ty);
  }

  /* ------------------------------------------------------------------ */
  /* Layout & cleanup                                                    */
  /* ------------------------------------------------------------------ */

  private readonly handleResize = (): void => {
    const cam = this.cameras.main;
    const raw = Math.min(this.scale.width / CAMW, this.scale.height / CAMH);
    // Hysteresis: a one-pixel layout change must never flip the zoom.
    this.zoomChoice = pickZoom(raw, this.zoomChoice);
    cam.setZoom(this.zoomChoice);
    this.uiCamera?.setSize(this.scale.width, this.scale.height);
    const w = Math.min(210, Math.max(120, this.scale.width * 0.28));
    this.minimapRect = { x: 12, y: 12, w, h: w * (WH / WW) };
    this.minimapMap?.setPosition(this.minimapRect.x, this.minimapRect.y);
    this.minimapMap?.setDisplaySize(this.minimapRect.w, this.minimapRect.h);
    this.drawMinimapBase();
    this.hudRight = this.scale.width - 12;
    const big = this.scale.width >= 900;
    this.hudFont = big ? 24 : 16;
    this.hudIconScale = big ? 3 : 2;
    this.hudRows = big
      ? { clock: 8, stars: 46, money: 66, hp: 98, armor: 126, weapon: 154 }
      : { clock: 8, stars: 32, money: 44, hp: 64, armor: 82, weapon: 100 };
    this.hudClockText?.setFontSize(this.hudFont).setPosition(this.hudRight, this.hudRows.clock);
    this.hudMoneyText?.setFontSize(this.hudFont).setPosition(this.hudRight, this.hudRows.money);
    this.hudHpText?.setFontSize(this.hudFont).setPosition(this.hudRight, this.hudRows.hp);
    this.hudArmorText?.setFontSize(this.hudFont).setPosition(this.hudRight, this.hudRows.armor);
    this.hudWeaponText?.setFontSize(this.hudFont).setPosition(this.hudRight, this.hudRows.weapon);
    this.objectiveText?.setFontSize(this.hudFont).setPosition(this.scale.width / 2, 6);
    this.positionToast();
  };

  /**
   * The world camera zooms, and Phaser applies that zoom to scrollFactor(0)
   * objects too. The minimap and toast therefore render through a second,
   * unzoomed camera while the world objects ignore it.
   */
  private trackWorld<T extends Phaser.GameObjects.GameObject>(obj: T, city = false): T {
    this.worldObjects.push(obj);
    if (city) this.cityObjects.push(obj);
    this.uiCamera?.ignore(obj);
    return obj;
  }

  private trackUi<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    this.uiObjects.push(obj);
    this.cameras.main.ignore(obj);
    return obj;
  }

  /** Forgets display objects that were destroyed (avoid retaining stale refs). */
  private dropWorld(...objects: Phaser.GameObjects.GameObject[]): void {
    const gone = new Set(objects);
    this.worldObjects = this.worldObjects.filter((obj) => !gone.has(obj));
  }

  private mountUiCamera(): void {
    this.uiCamera = this.cameras.add(0, 0, this.scale.width, this.scale.height);
    this.uiCamera.setScroll(0, 0);
    this.cameras.main.ignore(this.uiObjects);
    this.uiCamera.ignore(this.worldObjects);
  }

  private readonly shutdown = (): void => {
    if (!this.active) return;
    this.active = false;
    this.held.clear();
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input?.keyboard?.removeAllListeners();
    this.scale?.off("resize", this.handleResize);
    this.vehicleViews.clear();
    this.npcViews.clear();
    this.worldObjects = [];
    this.cityObjects = [];
    this.uiObjects = [];
    this.lightViews = [];
    this.minimapMap = null;
    this.buildingBounds = [];
    this.dimmedBuildings.clear();
    this.lastCity = null;
    void this.audio?.close();
    this.audio = null;
  };
}
