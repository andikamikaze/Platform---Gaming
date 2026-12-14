/*
 * Phaser view for Airplane Combat. Rules and the simulation live in
 * logic.ts/session.ts; this file draws the sky, terrain, foes, player craft,
 * projectiles and effects in the retro OS 9x pixel style, and turns keyboard,
 * pointer and touch-pad input into one seat input. All HUD/overlay chrome
 * comes from the shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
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
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatMenuOptions } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  AIRCRAFT,
  CAMPAIGN_TOTAL,
  CHEAT_ACTIONS,
  CHEAT_TOGGLES,
  CRAFTS,
  ENEMY,
  type FoeState,
  GROUND,
  type InputState,
  type PlayerState,
  SPECIAL_LABEL,
  clamp,
  enemyOf,
  foeCenterY,
  themeOf,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel, missionName } from "./levels";
import { AirplaneCombatSession, type AirplaneResult, clampCampaignLevel } from "./session";

const HUD_INTERVAL_MS = 120;

const C = cartridge("airplane-combat");

/* OS 9x chrome: teal desktop, silver window, navy title bar, black wells. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const PAPER = VGA.white;
const INK = VGA.black;

/* Window metrics in screen pixels. */
const FRAME = 4;
const TITLE_H = 18;
const HUD_H = 30;
const STATUS_H = 18;
const GAP = 4;
const MARGIN = 8;

const HUD_LABELS = ["HULL", "ALT", "SCORE", "ORD", "COMBO"] as const;

/* Enemy intel text, ported from the legacy overlay (FOE_LABEL / FOE_ROLE). */
const FOE_LABEL: Record<string, string> = {
  dart: "Dart",
  wing: "Heli",
  gunship: "Gunship",
  drone: "Drone",
  seeker: "Seeker",
  orbiter: "Orbiter",
  lancer: "Lancer",
  miner: "Miner",
  ace: "Ace",
  flak: "Flak",
  tank: "Howitzer",
  sam: "SAM",
  warship: "Warship",
  cram: "C-RAM",
  mortar: "Mortar",
  tesla: "Tesla",
  core: "Core",
  dread: "Dreadnought",
};

const FOE_ROLE: Record<string, string> = {
  dart: "Fast strafing runs",
  wing: "Escort helicopter · tail chase",
  gunship: "Armored, 3-round burst",
  drone: "Guided rammer · divertible by flares",
  seeker: "Fast straight rammer",
  orbiter: "Circles · radial bullet rings",
  lancer: "Telegraphed charge laser",
  miner: "Lays floating proximity mines",
  ace: "Air boss · 4 phases incl. spiral & dash",
  flak: "Long-range flak bursts",
  tank: "Self-propelled · 3-round burst",
  sam: "Homing missiles",
  warship: "Naval gun · 3-round salvo",
  cram: "Intercepts missiles & rockets",
  mortar: "Arcing airburst shrapnel",
  tesla: "Charged area pulse",
  core: "Bunker · launches darts",
  dread: "Ground boss · 4 phases",
};

/* Pickups use semantic palette roles instead of arbitrary brand colours. */
const PICKUP_COLOR: Record<string, number> = {
  hp: VGA.lime,
  ammo: VGA.cyan,
  pow: VGA.red,
  shield: VGA.blue,
  gem: VGA.yellow,
};

const PICKUP_GLYPH: Record<string, readonly string[]> = {
  hp: [".X.", "XXX", ".X."],
  ammo: [".X.", "X.X", "XXX", "X.X", "X.X"],
  pow: ["XX.", "X.X", "XX.", "X..", "X.."],
  shield: [".XX", "X..", ".X.", "..X", "XX."],
  gem: ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."],
};

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Snap a data colour (CSS string or number) onto the VGA/MIX palette. */
function pal(value: string | number | undefined, fallback: number = VGA.white): number {
  return value === undefined ? fallback : snapToPalette(value);
}

/** Palette colour as a CSS string for Phaser text. */
function css(value: string | number | undefined, fallback: number = VGA.white): string {
  return hex(pal(value, fallback));
}

/* Darker palette neighbour for sprite undersides and bevels. */
const SHADE: Record<number, number> = {
  [VGA.black]: MIX.deepGray,
  [VGA.navy]: MIX.deepNavy,
  [VGA.teal]: MIX.deepTeal,
  [VGA.silver]: VGA.gray,
  [VGA.gray]: MIX.inkMuted,
  [VGA.white]: VGA.silver,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.red]: VGA.maroon,
  [VGA.olive]: MIX.deepOlive,
  [VGA.yellow]: VGA.olive,
  [VGA.green]: MIX.deepGreen,
  [VGA.lime]: VGA.green,
  [VGA.purple]: MIX.deepPurple,
  [VGA.magenta]: VGA.purple,
  [VGA.blue]: VGA.navy,
  [VGA.cyan]: VGA.teal,
};

function shade(color: number): number {
  return SHADE[color] ?? MIX.inkMuted;
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

/** Clamp arbitrary sizes onto the tested pixel-font steps. */
function stepSize(value: number): PixelTextSize {
  const steps: readonly PixelTextSize[] = [12, 14, 16, 24, 32];
  let best: PixelTextSize = 12;
  for (const step of steps) {
    if (step <= value) best = step;
  }
  return best;
}

function mirrorRows(rows: readonly string[]): string[] {
  return rows.map((row) => row.split("").reverse().join(""));
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

function phaseLabel(phase: string): string {
  switch (phase) {
    case "select":
      return "HANGAR";
    case "takeoff":
      return "TAKEOFF";
    case "play":
      return "IN FLIGHT";
    case "clear":
      return "MISSION CLEAR";
    case "over":
      return "GAME OVER";
    default:
      return phase.toUpperCase();
  }
}

/* ------------------------------- pixel art ------------------------------- */

/* Character grids: B body, D shade, C canopy. Short rows are padded. */
const JET_ROWS = [
  "...............",
  "......BWWB.....",
  "....BBBBBBBB...",
  "BBBBBBBBBBBBCCB",
  "....DDDDDDDD...",
  "......DDDD.....",
  "...............",
] as const;

const ENEMY_JET_ROWS = mirrorRows(JET_ROWS);

const HEAVY_ROWS = [
  "...................",
  ".....BWWWWWWB......",
  "...BBBBBBBBBBBB....",
  ".BBBBBBBBBBBBBBBB..",
  "BBBBBBBBBBBBBBBBCCB",
  ".BBBBBBBBBBBBBBBB..",
  "...DDDDDDDDDDDD....",
  ".....DDDDDDDD......",
  "...................",
] as const;

const HELI_ROWS = [
  "...............",
  ".....BWWWB.....",
  "...BBBBBBBBB...",
  ".BBBBBBBBBBBCB.",
  "...BBBBBBBBB...",
  ".....DDDDD.....",
  "...............",
] as const;

const DRONE_ROWS = ["...B...", "..BBB..", "BBBBBBB", "..BBB..", "...B..."] as const;

const ACE_ROWS = [
  ".......................",
  "......BBBBBBBBB........",
  "....BBBBBBBBBBBBB......",
  "..BBBBBBBBBBBBBBBBB....",
  "BBBBBBBBBBBBBBBBBBCCBB.",
  "BBBBBBBBBBBBBBBBBBBBBBB",
  "..BBBBBBBBBBBBBBBBB....",
  "....BBBBBBBBBBBBB......",
  "......DDDDDDDDD........",
  ".......................",
] as const;

/** 8x5 plane mark for the window title bar. */
const PLANE_ICON = ["..X.....", ".XXX....", "XXXXXX..", ".XXX....", "..X....."] as const;

/** Phaser view for airplane-combat; all rules live in logic.ts/session.ts. */
export class AirplaneCombatScene extends Phaser.Scene {
  readonly session: AirplaneCombatSession;

  private readonly shell: GameShell;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private missionText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossText: Phaser.GameObjects.Text | null = null;
  private fxTexts: Phaser.GameObjects.Text[] = [];
  private hudLabels: Phaser.GameObjects.Text[] = [];
  private hudValues: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private windowBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private arenaBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudCells: Box[] = [];
  private statusChars = 24;
  private hull = 0;
  private hullMax = 1;

  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private readonly keys = new Set<string>();
  private aim = { active: false, x: 0, y: 0 };
  private pointerFire = false;
  private specialQueued = false;
  private flareQueued = false;

  constructor(shell: GameShell) {
    super("airplane-combat");
    this.shell = shell;
    this.session = new AirplaneCombatSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "airplane-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.chromeG = this.add.graphics().setDepth(0);
    this.hudG = this.add.graphics().setDepth(1);
    this.bgG = this.add.graphics().setDepth(2);
    this.worldG = this.add.graphics().setDepth(3);

    this.titleText = this.add
      .text(0, 0, "AIRPLANE COMBAT", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.missionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(4);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.bannerText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }),
        backgroundColor: hex(TITLE),
        padding: { left: 14, right: 14, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setDepth(6)
      .setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(VGA.yellow), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { left: 8, right: 8, top: 1, bottom: 1 },
      })
      .setOrigin(0.5)
      .setDepth(6)
      .setAlpha(0);
    this.bossText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5)
      .setDepth(6)
      .setAlpha(0);
    this.fxTexts = Array.from({ length: 14 }, () =>
      this.add
        .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5)
        .setDepth(5)
        .setVisible(false),
    );

    this.hudLabels = HUD_LABELS.map((label) =>
      this.add
        .text(0, 0, label, pixelTextStyle(12, hex(MIX.silverLight), { bold: true }))
        .setDepth(4),
    );
    this.hudValues = HUD_LABELS.map(() =>
      this.add
        .text(0, 0, "", pixelTextStyle(14, hex(VGA.yellow), { bold: true }))
        .setOrigin(1, 0)
        .setDepth(4),
    );

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showHangar();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen && this.session.state.phase !== "select") {
      this.session.advance(delta / 1000, this.buildInput());
    } else {
      this.specialQueued = false;
      this.flareQueued = false;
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
    this.session.pause(paused);
    this.keys.clear();
    this.pointerFire = false;
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.updateHud();
  }

  openHangar(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.session.toHangar();
    this.updateHud();
    this.showHangar();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Airplane Combat",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.showCheatsDialog();
  }

  /* -------------------------------- hangar -------------------------------- */

  private showHangar(): void {
    const session = this.session;
    const selected = session.player?.veh ?? "fighter";
    const cards = CRAFTS.map((key) => {
      const a = AIRCRAFT[key];
      const on = key === selected;
      return h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "aria-pressed": on ? "true" : "false",
          onclick: () => {
            session.selectCraft(key);
            this.updateHud();
            this.showHangar();
          },
        },
        h("strong", { text: a.label }),
        h("span", { text: ` · ${SPECIAL_LABEL[a.special]} x${a.ammo}` }),
        h("span", { text: ` · SPD ${a.spd} · ARM ${a.armor} · PWR ${a.gun}` }),
        h("span", { text: ` · BOMB x${a.bombs} · FLR 3` }),
        h("span", { text: on ? " · SELECTED" : "" }),
      );
    });

    this.shell.showDialog("hangar", {
      title: `Hangar - ${missionName(session.levelIndex)}`,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: `Mission ${session.levelIndex} of ${CAMPAIGN_LEVELS}+ · Unlocked ${session.unlocked} · Best ${session.best} · Clears ${session.clears}`,
        }),
        h("p", { text: "Pick an aircraft, inspect the enemy fleet or launch the mission." }),
        h("div", { class: "shell-cheats" }, ...cards),
      ),
      actions: [
        { label: "Enemy fleet", onClick: () => this.showEnemyFleet() },
        { label: "Launch", variant: "primary", onClick: () => this.launch() },
      ],
    });
  }

  private launch(): void {
    this.shell.hideDialog("hangar");
    this.session.launch();
    this.updateHud();
  }

  private showEnemyFleet(): void {
    const rows = Object.entries(ENEMY).map(([kind, d]) => {
      const tags = [
        d.boss ? "BOSS" : "",
        d.ram ? "RAM" : "",
        kind === "core" ? "SPAWNER" : "",
        kind === "sam" ? "HOMING" : "",
        kind === "orbiter" ? "RADIAL" : "",
        kind === "lancer" ? "LASER" : "",
        kind === "miner" ? "MINES" : "",
        kind === "tesla" ? "PULSE" : "",
        kind === "mortar" ? "AIRBURST" : "",
        kind === "gunship" && d.air ? "BURST" : "",
      ].filter(Boolean);
      return h(
        "p",
        {},
        h("strong", { text: `${FOE_LABEL[kind] ?? kind} · ${d.air ? "AIR" : "GROUND"}` }),
        h("span", { text: ` · HP ${d.hp} · DMG ${d.dmg} · PTS ${d.score}` }),
        h("span", { text: ` · ${FOE_ROLE[kind] ?? ""}` }),
        tags.length ? h("span", { text: ` [${tags.join(" ")}]` }) : null,
      );
    });
    this.shell.showDialog("enemy", {
      title: "Enemy fleet",
      wide: true,
      body: h("div", {}, ...rows),
      actions: [{ label: "Back to hangar", variant: "primary", onClick: () => this.showHangar() }],
    });
  }

  /* -------------------------------- cheats -------------------------------- */

  private showCheatsDialog(): void {
    this.shell.showCheats(() => this.cheatMenuOptions());
  }

  private cheatMenuOptions(): CheatMenuOptions {
    const s = this.session.state;
    return {
      note: "Local only. The legacy game keeps progress with cheats on; use them freely.",
      sections: [
        {
          id: "toggles",
          label: "Toggles",
          controls: CHEAT_TOGGLES.map((cheat) => ({
            kind: "toggle" as const,
            id: cheat.key,
            label: cheat.label,
            value: s.cheats[cheat.key],
            onChange: (value: boolean) => {
              if (this.session.state.cheats[cheat.key] !== value) this.session.toggleCheat(cheat.key);
            },
          })),
        },
        {
          id: "actions",
          label: "Actions",
          controls: CHEAT_ACTIONS.map((cheat) => ({
            kind: "action" as const,
            id: cheat.key,
            label: cheat.label,
            onSelect: () => {
              this.session.cheatAction(cheat.key);
              const phase = this.session.state.phase;
              if (phase !== "takeoff" && phase !== "play") this.shell.hideDialog("cheats");
            },
          })),
        },
        {
          id: "mission",
          label: "Mission",
          controls: [
            {
              kind: "action" as const,
              id: "prev-mission",
              label: "Previous mission",
              onSelect: () => this.loadLevel(this.session.levelIndex - 1),
            },
            {
              kind: "action" as const,
              id: "next-mission",
              label: "Next mission",
              onSelect: () => this.loadLevel(this.session.levelIndex + 1),
            },
            {
              kind: "action" as const,
              id: "pick-mission",
              label: "Pick mission...",
              onSelect: () => this.showLevelsDialog(),
            },
          ],
        },
      ],
    };
  }

  private showLevelsDialog(): void {
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Mission number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Mission list",
      body: h(
        "div",
        {},
        h("p", {
          text: `${CAMPAIGN_LEVELS} handcrafted missions, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Best score: ${this.session.best}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(clampCampaignLevel(Number(input.value))) }, "Load mission"),
        ),
      ),
    });
  }

  /* --------------------------------- help --------------------------------- */

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Desktop", [
        "W A S D / arrows - fly. Space - fire (hold).",
        "X / K / Shift - special weapon. B - drop bombs (unlimited, hold). V - flares.",
        "Mouse - aim · click - fire · right-click - special.",
        "P pause · H help · C cheats · R restart.",
      ]),
      section("Mobile", [
        "On-screen D-pad to fly, FIRE, ORD, BOMB and FLR buttons.",
        "Drag on the canvas to aim (touch fires from the FIRE pad).",
      ]),
      section("Rules", [
        "Campaign: 100 handcrafted missions, then an endless generator from level 101+.",
        "Clear a mission by destroying every aircraft and ground target in its wave.",
        "Difficulty rises with scroll speed, spawn density, enemy HP and enemy damage.",
        "Pickups: HULL repair, AMMO refill, GEM score, POW gun upgrade (single to double to triple), SHIELD barrier.",
        "Flares (V) bend SAMs and rammer drones away from you; 3 charges, slow regen.",
        "Boss every 5th mission (Ace, 4 phases); every 10th a ground Dreadnought. Mission 100 has both.",
        "New threats: Orbiter radial rings, Lancer charge-laser, Miner floating mines, Mortar airburst, Tesla area pulse.",
        "Progress unlocks the next mission; Retry resumes from your highest unlocked mission.",
        "Combos, remaining hull and boss kills grant bonus points.",
      ]),
    );
  }

  /* -------------------------------- result -------------------------------- */

  private showResult(result: AirplaneResult): void {
    this.updateHud();
    const next = result.level + 1;
    if (result.kind === "clear") {
      const actions: DialogAction[] = [
        { label: "Replay", onClick: () => this.restartLevel() },
        { label: "Next mission", variant: "primary", onClick: () => this.nextLevel() },
        { label: "Hangar", onClick: () => this.openHangar() },
      ];
      this.shell.showDialog("result", {
        title: result.campaignComplete ? "Campaign complete!" : "Mission clear",
        body: h(
          "div",
          {},
          h("p", { text: `${result.name} · ${result.endless ? `Endless ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}` }),
          h("p", { text: `Bonus +${result.bonus} · Score ${result.score} · Best ${result.best} · Kills ${result.kills}` }),
          h("p", { text: result.campaignComplete ? "The endless campaign is next." : this.nextMissionText(next) }),
        ),
        actions,
      });
      return;
    }
    this.shell.showDialog("result", {
      title: "Game over",
      body: h(
        "div",
        {},
        h("p", { text: `${result.name} · ${result.endless ? `Endless ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}` }),
        h("p", { text: `Score ${result.score} · Best ${result.best} · Kills ${result.kills}` }),
        h("p", { text: `Retry resumes mission ${result.level}.` }),
      ),
      actions: [
        { label: "Retry", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Hangar", onClick: () => this.openHangar() },
      ],
    });
  }

  private nextMissionText(level: number): string {
    const n = Math.max(1, level | 0);
    if (n <= CAMPAIGN_TOTAL) return `Next: Mission ${n} · ${missionName(n)}`;
    return `Next: Endless ${n}`;
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.mouse?.disableContextMenu();
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    const pos = this.toLogical(pointer.x, pointer.y);
    this.aim.active = true;
    this.aim.x = pos.x;
    this.aim.y = pointer.wasTouch ? clamp(pos.y - 34, 0, ARENA_H) : pos.y;
    if (pointer.wasTouch) return;
    if (pointer.rightButtonDown()) this.specialQueued = true;
    else this.pointerFire = true;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const pos = this.toLogical(pointer.x, pointer.y);
    if (pointer.wasTouch) {
      if (!pointer.isDown) return;
      this.aim.active = true;
      this.aim.x = pos.x;
      this.aim.y = clamp(pos.y - 34, 0, ARENA_H);
      return;
    }
    this.aim.active = true;
    this.aim.x = pos.x;
    this.aim.y = pos.y;
  }

  private onPointerUp(): void {
    this.pointerFire = false;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyX":
      case "KeyK":
      case "ShiftLeft":
        this.specialQueued = true;
        event.preventDefault();
        break;
      case "KeyV":
        this.flareQueued = true;
        event.preventDefault();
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
      case "KeyA":
      case "KeyD":
      case "KeyW":
      case "KeyS":
      case "ArrowLeft":
      case "ArrowRight":
      case "ArrowUp":
      case "ArrowDown":
        this.aim.active = false;
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "special")) this.specialQueued = true;
    if (this.shell.consumePress(0, "flare")) this.flareQueued = true;
  }

  private buildInput(): InputState {
    const left = this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    const kx = (right ? 1 : 0) - (left ? 1 : 0);
    const ky = (down ? 1 : 0) - (up ? 1 : 0);
    const special = this.specialQueued;
    const flare = this.flareQueued;
    this.specialQueued = false;
    this.flareQueued = false;
    return {
      kx,
      ky,
      fire: this.keys.has("Space") || this.pointerFire || this.shell.isControlDown(0, "fire"),
      special,
      bomb: this.keys.has("KeyB") || this.shell.isControlDown(0, "bomb"),
      flare,
      aim: kx === 0 && ky === 0 && this.aim.active ? { x: this.aim.x, y: this.aim.y } : null,
    };
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;

    const overhead = 3 + TITLE_H + GAP + HUD_H + GAP + GAP + STATUS_H + 3;
    const availableW = Math.max(120, width - MARGIN * 2 - FRAME * 2);
    const availableH = Math.max(120, height - MARGIN * 2 - padReserve - overhead);
    const s = clamp(integerScale(Math.min(availableW / ARENA_W, availableH / ARENA_H)), 0.1, 4);

    const arenaW = Math.max(1, Math.round(ARENA_W * s));
    const arenaH = Math.max(1, Math.round(ARENA_H * s));
    const winW = arenaW + FRAME * 2;
    const winH = overhead + arenaH;
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(MARGIN + Math.max(0, (height - MARGIN * 2 - padReserve - winH) / 2));

    this.windowBox = { x: winX, y: winY, w: winW, h: winH };
    this.hudBox = { x: winX + FRAME, y: winY + 3 + TITLE_H + GAP, w: winW - FRAME * 2, h: HUD_H };
    this.arenaBox = {
      x: winX + FRAME,
      y: this.hudBox.y + HUD_H + GAP,
      w: arenaW,
      h: arenaH,
    };
    this.statusBox = {
      x: winX + FRAME,
      y: this.arenaBox.y + arenaH + GAP,
      w: winW - FRAME * 2,
      h: STATUS_H,
    };
    this.projection = { s, ox: this.arenaBox.x, oy: this.arenaBox.y };
    this.statusChars = Math.max(8, Math.floor((this.statusBox.w - 8) / 7.5));

    const gap = 2;
    const weights = [0.34, 0.16, 0.26, 0.12, 0.12];
    const usable = this.hudBox.w - gap * (weights.length - 1);
    let cursor = this.hudBox.x;
    this.hudCells = weights.map((weight, index) => {
      const remaining = this.hudBox.x + this.hudBox.w - cursor;
      const w = index === weights.length - 1 ? Math.max(20, remaining) : Math.max(24, Math.round(usable * weight));
      const cell = { x: cursor, y: this.hudBox.y, w, h: HUD_H };
      cursor += w + gap;
      return cell;
    });

    this.desk?.setPosition(0, 0).setSize(width, height);
    this.titleText?.setVisible(winW >= 190).setPosition(winX + 22, winY + 3 + Math.round(TITLE_H / 2));
    this.missionText?.setPosition(winX + winW - 9, winY + 3 + Math.round(TITLE_H / 2));
    this.statusText?.setPosition(this.statusBox.x + 5, this.statusBox.y + Math.round(STATUS_H / 2));

    this.placeHudText();
    this.drawChrome();
    this.drawHud();
  }

  private placeHudText(): void {
    for (let i = 0; i < this.hudCells.length; i += 1) {
      const cell = this.hudCells[i];
      if (!cell) continue;
      const label = this.hudLabels[i];
      const value = this.hudValues[i];
      const wide = cell.w >= 44;
      label?.setVisible(wide);
      value?.setFontSize(cell.w >= 90 ? 16 : 14);
      if (i === 0) {
        /* Hull well: meter on top, label + value on one row underneath. */
        label?.setPosition(cell.x + 4, cell.y + HUD_H - 16);
        value?.setPosition(cell.x + cell.w - 4, cell.y + HUD_H - 17);
      } else {
        label?.setPosition(cell.x + 4, cell.y + 2);
        value?.setPosition(cell.x + cell.w - 4, cell.y + 14);
      }
    }
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  private toLogical(x: number, y: number): { x: number; y: number } {
    const { s, ox, oy } = this.projection;
    return { x: clamp((x - ox) / s, 0, ARENA_W), y: clamp((y - oy) / s, 0, ARENA_H) };
  }

  /** Liang-Barsky clip so long telegraph beams stay inside the arena well. */
  private clipLine(x0: number, y0: number, x1: number, y1: number): [number, number, number, number] {
    const box = this.arenaBox;
    const minX = box.x;
    const maxX = box.x + box.w;
    const minY = box.y;
    const maxY = box.y + box.h;
    const dx = x1 - x0;
    const dy = y1 - y0;
    let t0 = 0;
    let t1 = 1;
    const edge = (p: number, q: number): boolean => {
      if (p === 0) return q >= 0;
      const t = q / p;
      if (p < 0) {
        if (t > t1) return false;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return false;
        if (t < t1) t1 = t;
      }
      return true;
    };
    if (!edge(-dx, x0 - minX) || !edge(dx, maxX - x0) || !edge(-dy, y0 - minY) || !edge(dy, maxY - y0)) {
      return [Math.round(clamp(x0, minX, maxX)), Math.round(clamp(y0, minY, maxY)), Math.round(clamp(x0, minX, maxX)), Math.round(clamp(y0, minY, maxY))];
    }
    return [
      Math.round(x0 + t0 * dx),
      Math.round(y0 + t0 * dy),
      Math.round(x0 + t1 * dx),
      Math.round(y0 + t1 * dy),
    ];
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    const state = this.session.state;
    this.drawBackground(state.phase, state.theme, state.scroll, state.t, state.bolt);
    this.drawWorld();
    this.drawTexts();
  }

  private drawBackground(phase: string, themeIndex: number, scroll: number, time: number, bolt: number): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const left = Math.round(this.px(0));
    const top = Math.round(this.py(0));
    const right = Math.round(this.px(ARENA_W));
    const bottom = Math.round(this.py(ARENA_H));
    const groundY = Math.round(this.py(GROUND));
    const width = Math.max(1, right - left);
    const th = themeOf(themeIndex);

    const skyTopRaw = pal(th.top, VGA.cyan);
    const skyBottom = pal(th.bot, VGA.silver);
    const skyTop = skyTopRaw === skyBottom ? shade(skyBottom) : skyTopRaw;
    const sunCol = pal(th.sun, VGA.yellow);
    const cloudRaw = pal(th.cloud, VGA.white);
    const cloudCol = cloudRaw === skyTop || cloudRaw === skyBottom ? shade(cloudRaw) : cloudRaw;
    const farCol = pal(th.far, VGA.gray);
    const capRaw = pal(th.farCap, VGA.white);
    const capCol = capRaw === skyBottom || capRaw === skyTop ? VGA.gray : capRaw;
    const nearCol = pal(th.near, MIX.inkMuted);
    const edgeCol = pal(th.edge, VGA.lime);
    const accentCol = pal(th.accent, C.accent);
    const groundCol = th.night ? MIX.deepGreen : VGA.green;
    const groundShade = th.night ? VGA.black : MIX.deepGreen;

    /* Sky: flat VGA bands joined by dithered seams, never a gradient. */
    const skyH = Math.max(2, groundY - top);
    pixelRect(g, left, top, width, skyH, skyBottom);
    const band = Math.max(1, Math.min(skyH - 2, Math.max(16, Math.round(skyH * 0.54))));
    pixelRect(g, left, top, width, band, skyTop);
    ditherFill(g, left, top + band, width, Math.max(4, Math.round(6 * s)), skyTop, skyBottom, DITHER.check50, 4);
    ditherFill(
      g,
      left,
      top + band + Math.round(skyH * 0.22),
      width,
      Math.max(2, Math.round(3 * s)),
      skyBottom,
      skyTop,
      DITHER.check25,
      4,
    );
    /* Darkened haze seam near the horizon so the sky keeps a sense of depth. */
    ditherFill(
      g,
      left,
      top + Math.round(skyH * 0.74),
      width,
      Math.max(2, Math.round(4 * s)),
      skyBottom,
      shade(skyBottom),
      DITHER.check25,
      4,
    );

    /* Stars: 1-2px squares that twinkle by colour step, not opacity. */
    if (th.star > 0) {
      for (let i = 0; i < 70; i += 1) {
        if (hash(i * 11.3) > th.star) continue;
        const sx = Math.round(this.px(hash(i * 3.7) * ARENA_W));
        const sy = Math.round(this.py(hash(i * 9.1) * (GROUND - 140)));
        const twinkle = Math.sin(time * 2 + i) > 0;
        const size = s >= 1.5 ? 2 : 1;
        pixelRect(g, sx, sy, size, size, twinkle ? VGA.white : VGA.gray);
      }
    }

    /* Sun / moon: solid disc, stepped ring, chunky dither halo. */
    const sunX = Math.round(this.px(ARENA_W - 140));
    const sunY = Math.round(this.py(th.sunY));
    const sunR = Math.max(6, Math.round((th.night ? 16 : 22) * s));
    const ditherCell = Math.max(4, Math.round(2 * s));
    ditherEllipse(g, sunX, sunY, sunR * 2, sunR * 2, sunCol, { cellX: ditherCell, cellY: ditherCell });
    pixelEllipseOutline(g, sunX, sunY, sunR + Math.round(6 * s), sunR + Math.round(6 * s), sunCol, Math.max(1, Math.round(2 * s)));
    pixelEllipse(g, sunX, sunY, sunR, sunR, sunCol);
    if (th.night) {
      pixelEllipse(
        g,
        sunX + Math.round(sunR * 0.55),
        sunY - Math.round(sunR * 0.2),
        Math.round(sunR * 0.8),
        Math.round(sunR * 0.8),
        skyTop,
      );
    }

    /* Three parallax cloud layers as dithered puffs. */
    for (let layer = 0; layer < 3; layer += 1) {
      const parallax = 0.1 + layer * 0.12;
      const step = 260 - layer * 40;
      const baseY = 70 + layer * 60;
      const offset = scroll * parallax;
      const start = Math.floor(offset / step) - 1;
      const end = Math.floor(offset / step) + Math.ceil(ARENA_W / step) + 2;
      for (let i = start; i < end; i += 1) {
        const cx = i * step - offset + hash(i * 7.3 + layer) * 80;
        const cy = baseY + hash(i * 3.1 + layer) * 40;
        const radius = 18 + hash(i * 5.9 + layer) * 16;
        const x = Math.round(this.px(cx));
        const y = Math.round(this.py(cy));
        const rx = Math.max(6, Math.round(radius * s));
        const ry = Math.max(3, Math.round(radius * s * 0.5));
        ditherEllipse(g, x, y, rx, ry, cloudCol, {
          cellX: Math.max(4, Math.round(2 * s)),
          cellY: Math.max(2, Math.round(s)),
        });
        pixelEllipse(g, x, y, Math.round(rx * 0.55), Math.round(ry * 0.5), cloudCol);
      }
    }

    /* Far mountains with snow caps, then soft near hills. */
    const mountainOffset = scroll * 0.18;
    const mountainStep = 150;
    const mountainStart = Math.floor(mountainOffset / mountainStep) - 1;
    const mountainEnd = Math.floor(mountainOffset / mountainStep) + Math.ceil(ARENA_W / mountainStep) + 2;
    for (let i = mountainStart; i < mountainEnd; i += 1) {
      const mx = i * mountainStep - mountainOffset;
      const mh = 70 + hash(i * 1.7) * 90;
      const mw = mountainStep * 0.9;
      const peakX = Math.round(this.px(mx + mw / 2));
      const peakY = Math.round(this.py(GROUND - mh));
      fillPolygon(
        g,
        [
          [Math.round(this.px(mx)), groundY],
          [peakX, peakY],
          [Math.round(this.px(mx + mw)), groundY],
        ],
        farCol,
      );
      if (mh > 110) {
        fillPolygon(
          g,
          [
            [Math.round(this.px(mx + mw / 2 - 12)), Math.round(this.py(GROUND - mh + 22))],
            [peakX, peakY],
            [Math.round(this.px(mx + mw / 2 + 12)), Math.round(this.py(GROUND - mh + 22))],
          ],
          capCol,
        );
      }
    }

    const hillOffset = scroll * 0.42;
    const hillStep = 90;
    const hillStart = Math.floor(hillOffset / hillStep) - 1;
    const hillEnd = Math.floor(hillOffset / hillStep) + Math.ceil(ARENA_W / hillStep) + 2;
    for (let i = hillStart; i < hillEnd; i += 1) {
      const nx = i * hillStep - hillOffset;
      const nh = 24 + hash(i * 3.1) * 46;
      const nw = hillStep * 0.8;
      pixelEllipse(
        g,
        Math.round(this.px(nx + nw / 2)),
        groundY,
        Math.max(4, Math.round((nw * s) / 2)),
        Math.max(3, Math.round(nh * s)),
        nearCol,
      );
    }

    /* Ground slab with a lit edge and a dithered soil band. */
    pixelRect(g, left, groundY, width, Math.max(1, bottom - groundY), groundCol);
    pixelRect(g, left, groundY, width, Math.max(2, Math.round(2 * s)), edgeCol);
    ditherFill(
      g,
      left,
      groundY + Math.max(3, Math.round(4 * s)),
      width,
      Math.max(2, Math.min(12, bottom - groundY - 6)),
      groundCol,
      groundShade,
      DITHER.check25,
      4,
    );

    /* Runway, hangar and tower while in the hangar / takeoff phases. */
    if (phase === "select" || phase === "takeoff") {
      const runwayH = Math.max(6, Math.round(30 * s));
      pixelRect(g, left, groundY, width, runwayH, th.night ? MIX.inkMuted : VGA.silver);
      pixelRect(g, left, groundY, width, Math.max(1, Math.round(s)), edgeCol);
      for (let i = 0; i < 22; i += 1) {
        const rx = (((i * 70 - scroll) % 1540) + 1540) % 1540 - 200;
        pixelRect(
          g,
          Math.round(this.px(rx)),
          groundY + Math.round(runwayH / 2),
          Math.max(4, Math.round(34 * s)),
          Math.max(1, Math.round(2 * s)),
          th.night ? VGA.cyan : VGA.white,
        );
      }
      const bx = Math.round(this.px(70 - scroll));
      const hangarH = Math.max(8, Math.round(44 * s));
      bevelRect(g, bx, groundY - hangarH, Math.max(16, Math.round(190 * s)), hangarH, {
        fill: farCol,
        light: capCol,
        dark: shade(farCol),
        thickness: 1,
      });
      for (let i = 0; i < 7; i += 1) {
        pixelRect(
          g,
          bx + Math.round((12 + i * 25) * s),
          groundY - Math.round(32 * s),
          Math.max(2, Math.round(14 * s)),
          Math.max(2, Math.round(12 * s)),
          nearCol,
        );
      }
      const tx = Math.round(this.px(320 - scroll));
      pixelRect(g, tx, groundY - Math.round(92 * s), Math.max(4, Math.round(24 * s)), Math.max(4, Math.round(92 * s)), farCol);
      bevelRect(
        g,
        tx - Math.round(9 * s),
        groundY - Math.round(112 * s),
        Math.max(8, Math.round(42 * s)),
        Math.max(6, Math.round(22 * s)),
        { fill: farCol, light: capCol, dark: shade(farCol), thickness: 1 },
      );
      pixelLine(
        g,
        tx + Math.round(12 * s),
        groundY - Math.round(112 * s),
        tx + Math.round(12 * s),
        groundY - Math.round(128 * s),
        accentCol,
        Math.max(1, Math.round(s)),
      );
    }

    /* Rain as short slanted ticks; lightning as a stepped bolt. */
    if (th.rain) {
      for (let i = 0; i < 60; i += 1) {
        const rx = (((i * 37 + Math.floor(time * 300)) % ARENA_W) + ARENA_W) % ARENA_W;
        const ry = (((i * 53 + Math.floor(time * 600)) % ARENA_H) + ARENA_H) % ARENA_H;
        pixelLine(
          g,
          Math.round(this.px(rx)),
          Math.round(this.py(ry)),
          Math.round(this.px(Math.max(0, rx - 6))),
          Math.round(this.py(Math.min(ARENA_H - 1, ry + 14))),
          VGA.silver,
          1,
        );
      }
      if (bolt > 0) {
        let bx = hash(Math.floor(time)) * ARENA_W;
        let by = 0;
        let lastX = bx;
        let lastY = by;
        while (by < GROUND - 60) {
          by += 40;
          bx += hash(Math.floor(time) * 10 + by) * 60 - 30;
          pixelLine(
            g,
            Math.round(this.px(lastX)),
            Math.round(this.py(lastY)),
            Math.round(this.px(bx)),
            Math.round(this.py(by)),
            VGA.white,
            2,
          );
          lastX = bx;
          lastY = by;
        }
      }
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const s = this.projection.s;

    /* ground foes behind everything on the ground line */
    for (const foe of state.foes) if (!enemyOf(foe.kind).air) this.drawFoe(g, foe, s);

    /* mines */
    for (const mine of state.mines) {
      const x = Math.round(this.px(mine.x));
      const y = Math.round(this.py(mine.y));
      const r = Math.max(3, Math.round(8 * s));
      pixelEllipse(g, x, y, r, r, MIX.deepOlive);
      pixelEllipseOutline(g, x, y, r, r, VGA.olive, Math.max(1, Math.round(1.5 * s)));
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.047 + mine.t;
        pixelLine(
          g,
          x + Math.round(Math.cos(a) * r),
          y + Math.round(Math.sin(a) * r),
          x + Math.round(Math.cos(a) * r * 1.5),
          y + Math.round(Math.sin(a) * r * 1.5),
          VGA.olive,
          1,
        );
      }
      pixelRect(g, x - 1, y - 1, 3, 3, Math.sin(mine.t * 8) > 0 ? VGA.yellow : VGA.red);
    }

    /* pickups */
    for (const pickup of state.pickups) {
      const x = Math.round(this.px(pickup.x));
      const y = Math.round(this.py(pickup.y));
      const col = PICKUP_COLOR[pickup.kind] ?? VGA.yellow;
      const size = Math.max(12, Math.round(16 * s));
      const blink = Math.sin(pickup.t * 6) > 0;
      if (blink) pixelEllipseOutline(g, x, y, Math.round(size / 2) + 2, Math.round(size / 2) + 2, VGA.white, 1);
      hardShadow(g, x - Math.round(size / 2), y - Math.round(size / 2), size, size, 2);
      bevelRect(g, x - Math.round(size / 2), y - Math.round(size / 2), size, size, {
        fill: col,
        light: VGA.white,
        dark: shade(col),
        thickness: 2,
      });
      const glyph = PICKUP_GLYPH[pickup.kind];
      if (glyph) {
        stampSprite(g, glyph, { X: VGA.white }, x, y, Math.max(1, Math.floor(size / 8)));
      }
    }

    /* air foes */
    for (const foe of state.foes) if (enemyOf(foe.kind).air) this.drawFoe(g, foe, s);

    /* support drones */
    for (const drone of state.drones) {
      const x = Math.round(this.px(drone.x));
      const y = Math.round(this.py(drone.y));
      fillPolygon(
        g,
        [
          [x + Math.round(9 * s), y],
          [x - Math.round(6 * s), y - Math.round(5 * s)],
          [x - Math.round(6 * s), y + Math.round(5 * s)],
        ],
        VGA.purple,
      );
      pixelEllipseOutline(g, x, y, Math.max(4, Math.round(9 * s)), Math.max(4, Math.round(9 * s)), VGA.magenta, 1);
    }

    /* players */
    for (const player of state.players) {
      if (!player.alive) continue;
      this.drawPlayer(g, player);
    }

    /* player shots */
    for (const shot of state.shots) {
      const x = Math.round(this.px(shot.x));
      const y = Math.round(this.py(shot.y));
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      const nx = shot.vx / speed;
      const ny = shot.vy / speed;
      const len = Math.max(4, Math.round(8 * Math.max(0.75, s)));
      const size = Math.max(1, Math.round((shot.crit ? 3 : 2) * Math.max(0.75, s)));
      pixelLine(g, x - Math.round(nx * len), y - Math.round(ny * len), x, y, shot.crit ? VGA.magenta : VGA.yellow, size);
      pixelRect(g, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, VGA.white);
    }

    /* enemy shots */
    for (const shot of state.eshots) {
      const x = Math.round(this.px(shot.x));
      const y = Math.round(this.py(shot.y));
      const speed = Math.hypot(shot.vx, shot.vy) || 1;
      const nx = shot.vx / speed;
      const ny = shot.vy / speed;
      if (shot.kind === "sam") {
        const size = Math.max(2, Math.round(3 * Math.max(0.75, s)));
        const len = Math.max(6, Math.round(14 * Math.max(0.75, s)));
        pixelLine(g, x - Math.round(nx * len), y - Math.round(ny * len), x, y, VGA.cyan, size);
        pixelRect(g, x - 1, y - 1, 3, 3, VGA.white);
      } else if (shot.kind === "orb" || shot.kind === "shrap") {
        const r = Math.max(2, Math.round(3.4 * Math.max(0.75, s)));
        pixelEllipse(g, x, y, r, r, shot.kind === "orb" ? VGA.cyan : VGA.yellow);
        pixelEllipseOutline(g, x, y, r + 1, r + 1, VGA.white, 1);
      } else {
        const col = shot.kind === "shell" || shot.kind === "mortar" ? VGA.maroon : shot.kind === "flak" ? VGA.olive : VGA.red;
        const size = Math.max(2, Math.round((shot.kind === "bullet" ? 3 : 4) * Math.max(0.75, s)));
        pixelRect(g, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, col);
        pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
      }
    }

    /* specials */
    for (const sp of state.specials) {
      if (sp.delay > 0) continue;
      const x = Math.round(this.px(sp.x));
      const y = Math.round(this.py(sp.y));
      if (sp.kind === "bomb") {
        const r = Math.max(3, Math.round(4.5 * Math.max(0.75, s)));
        pixelEllipse(g, x, y, r, r + 2, MIX.inkMuted);
        pixelRect(g, x - r - 1, y - 2, 2, 5, VGA.gray);
        pixelRect(g, x + r, y - 2, 2, 5, VGA.gray);
        pixelRect(g, x - 1, y - r - 4, 2, 4, VGA.yellow);
        pixelRect(g, x - 1, y - r - 5, 2, 1, VGA.red);
      } else {
        const speed = Math.hypot(sp.vx, sp.vy) || 1;
        const nx = sp.vx / speed;
        const ny = sp.vy / speed;
        const len = Math.max(5, Math.round((sp.heavy ? 16 : 10) * Math.max(0.75, s)));
        const size = Math.max(1, Math.round((sp.heavy ? 5 : sp.small ? 2 : 3.6) * Math.max(0.75, s)));
        pixelLine(
          g,
          x - Math.round(nx * len),
          y - Math.round(ny * len),
          x,
          y,
          sp.kind === "rocket" ? VGA.red : sp.heavy ? VGA.yellow : VGA.magenta,
          size,
        );
        pixelRect(g, x - 1, y - 1, 3, 3, VGA.white);
      }
    }

    /* beams */
    for (const beam of state.beams) {
      if (beam.t <= beam.charge) continue;
      const [x0, y0, x1, y1] = this.clipLine(
        this.px(beam.x),
        this.py(beam.y),
        this.px(beam.x + Math.cos(beam.ang) * beam.len),
        this.py(beam.y + Math.sin(beam.ang) * beam.len),
      );
      pixelLine(g, x0, y0, x1, y1, VGA.maroon, Math.max(2, Math.round(10 * s)));
      pixelLine(g, x0, y0, x1, y1, VGA.magenta, Math.max(2, Math.round(5 * s)));
      pixelLine(g, x0, y0, x1, y1, VGA.white, Math.max(1, Math.round(2 * s)));
    }

    /* flares as chunky pixel crosses */
    for (const flare of state.flares) {
      const x = Math.round(this.px(flare.x));
      const y = Math.round(this.py(flare.y));
      const r = Math.max(1, Math.round((2 + (Math.sin(flare.t * 30) > 0 ? 1 : 0)) * Math.max(0.75, s)));
      pixelRect(g, x - r, y - 1, r * 2, 2, VGA.yellow);
      pixelRect(g, x - 1, y - r, 2, r * 2, VGA.yellow);
      pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
    }

    /* particles: stepped fades, dither for smoke */
    for (const part of state.parts) {
      const k = clamp(part.t / part.life, 0, 1);
      const step = Math.min(3, Math.floor(k * 4));
      const alpha = [1, 0.75, 0.5, 0.25][step] ?? 0.25;
      const col = pal(part.c, VGA.silver);
      const x = Math.round(this.px(part.x));
      const y = Math.round(this.py(part.y));
      const size = Math.max(1, Math.round(part.r * (part.k === "smoke" ? 0.6 + k * 1.9 : 1 - k * 0.5) * Math.max(0.6, s)));
      if (part.k === "smoke") {
        ditherEllipse(g, x, y, Math.max(2, size), Math.max(1, Math.floor(size / 2)), step < 2 ? col : shade(col), {
          cellX: 4,
          cellY: 2,
        });
      } else {
        g.fillStyle(col, alpha);
        if (part.k === "debris") {
          g.fillRect(x - Math.floor(size / 2), y - Math.floor(size / 2), size, size);
        } else {
          g.fillRect(x - Math.floor(size / 2), y - Math.floor(size / 2), size, Math.max(1, size));
        }
      }
    }

    /* fx shapes: stepped pixel bursts */
    for (const fx of state.fx) {
      if (fx.kind === "text" || fx.kind === "dmg" || fx.kind === "combo") continue;
      const k = clamp(fx.t / fx.life, 0, 1);
      const step = Math.floor(k * 4) / 4;
      const x = Math.round(this.px(fx.x));
      const y = Math.round(this.py(fx.y));
      const col = pal(fx.c, VGA.yellow);
      const rad = Math.max(2, Math.round(fx.r0 * Math.max(0.6, s)));
      switch (fx.kind) {
        case "muzzle": {
          const size = Math.max(1, Math.round(rad * (0.5 + step)));
          pixelEllipse(g, x, y, size, Math.max(1, Math.floor(size / 2)), col);
          break;
        }
        case "flash": {
          const size = Math.max(2, Math.round(rad * (0.4 + step * 1.4)));
          pixelEllipseOutline(g, x, y, size, size, col, Math.max(1, Math.round(2 * s)));
          pixelEllipse(g, x, y, Math.max(1, Math.floor(size / 2)), Math.max(1, Math.floor(size / 2)), VGA.white);
          break;
        }
        case "fire": {
          const size = Math.max(2, Math.round(rad * (0.5 + step)));
          pixelEllipse(g, x, y, size, Math.max(1, Math.round(size * 0.7)), VGA.red);
          pixelEllipse(g, x, y, Math.max(1, Math.round(size * 0.7)), Math.max(1, Math.round(size * 0.45)), VGA.yellow);
          pixelEllipse(g, x, y, Math.max(1, Math.round(size * 0.4)), Math.max(1, Math.round(size * 0.3)), VGA.white);
          break;
        }
        case "pulse": {
          const size = Math.max(2, Math.round(rad * step));
          pixelEllipseOutline(g, x, y, size, size, col, 1);
          for (let i = 0; i < 6; i += 1) {
            const a = i * 1.047 + k * 4;
            pixelLine(
              g,
              x + Math.round(Math.cos(a) * size * 0.6),
              y + Math.round(Math.sin(a) * size * 0.6),
              x + Math.round(Math.cos(a + 0.3) * size),
              y + Math.round(Math.sin(a + 0.3) * size),
              VGA.yellow,
              1,
            );
          }
          break;
        }
        case "nuke": {
          const size = Math.max(3, Math.round(rad * (0.45 + step * 1.6)));
          const cy = y - Math.round(size * 0.35);
          pixelEllipse(g, x, cy, size, size, VGA.red);
          pixelEllipse(g, x, cy, Math.max(1, Math.round(size * 0.68)), Math.max(1, Math.round(size * 0.68)), VGA.yellow);
          pixelEllipse(g, x, cy, Math.max(1, Math.round(size * 0.36)), Math.max(1, Math.round(size * 0.36)), VGA.white);
          const columnX = x - Math.max(1, Math.round(size * 0.14));
          const columnY = cy + Math.round(size * 0.3);
          const columnH = Math.max(2, Math.min(Math.round(step * 70 * s), this.arenaBox.y + this.arenaBox.h - columnY));
          ditherFill(g, columnX, columnY, Math.max(2, Math.round(size * 0.28)), columnH, VGA.gray, MIX.inkMuted, DITHER.check50, 2);
          break;
        }
        default: {
          const size = Math.max(2, Math.round(rad * (0.5 + step * 1.6)));
          pixelEllipseOutline(g, x, y, size, size, col, Math.max(1, Math.round(2 * s)));
          break;
        }
      }
    }

    /* boss bar as a mini OS panel with a segmented sunken track */
    const boss = state.foes.find((foe) => enemyOf(foe.kind).boss);
    if (boss && this.bossText) {
      const bw = Math.max(60, Math.min(this.arenaBox.w - 32, Math.round(320 * s)));
      const bx = this.arenaBox.x + Math.round((this.arenaBox.w - bw) / 2);
      const by = this.arenaBox.y + Math.max(26, Math.round(34 * s));
      hardShadow(g, bx - 4, by - 4, bw + 8, 24, 2);
      bevelRect(g, bx - 4, by - 4, bw + 8, 24, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(g, bx, by, bw, 12, VGA.black, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
      const fraction = clamp(boss.hp / Math.max(1, boss.maxHp), 0, 1);
      const segments = Math.max(1, Math.floor((bw - 4) / 6));
      const filled = Math.round(segments * fraction);
      for (let i = 0; i < filled; i += 1) {
        pixelRect(g, bx + 2 + i * 6, by + 2, 4, 8, i < segments * 0.25 ? VGA.yellow : VGA.red);
      }
      this.bossText
        .setText(`${(FOE_LABEL[boss.kind] ?? boss.kind).toUpperCase()}  ·  PHASE ${boss.ph + 1}`)
        .setPosition(bx + Math.round(bw / 2), by + 30)
        .setFontSize(12)
        .setAlpha(1);
    } else {
      this.bossText?.setAlpha(0);
    }

    /* low HP warning: a blinking hard frame instead of a blurry vignette */
    const me = state.players[0];
    if (me && me.alive && me.hp / me.maxHp < 0.3) {
      const pulse = Math.floor(state.t * 4) % 2 === 0;
      const col = pulse ? VGA.red : VGA.maroon;
      const t = Math.max(1, Math.round(2 * s));
      const a = this.arenaBox;
      pixelRect(g, a.x, a.y, a.w, t, col);
      pixelRect(g, a.x, a.y + a.h - t, a.w, t, col);
      pixelRect(g, a.x, a.y, t, a.h, col);
      pixelRect(g, a.x + a.w - t, a.y, t, a.h, col);
      const arm = Math.max(4, Math.round(14 * s));
      const corner = Math.max(2, Math.round(4 * s));
      pixelRect(g, a.x, a.y, arm, corner, VGA.white);
      pixelRect(g, a.x, a.y, corner, arm, VGA.white);
      pixelRect(g, a.x + a.w - arm, a.y, arm, corner, VGA.white);
      pixelRect(g, a.x + a.w - corner, a.y, corner, arm, VGA.white);
    }

    /* hit flash, stepped */
    if (state.flash > 0) {
      const alpha = Math.min(0.85, Math.floor(clamp(state.flash, 0, 0.85) * 4) / 4);
      g.fillStyle(VGA.white, alpha);
      g.fillRect(this.arenaBox.x, this.arenaBox.y, this.arenaBox.w, this.arenaBox.h);
    }

    /* screen shake */
    if (state.shake > 0.2) {
      this.cameras.main.setScroll(Math.sin(this.clockMs * 0.07) * state.shake * 0.4, Math.cos(this.clockMs * 0.09) * state.shake * 0.4);
    } else {
      this.cameras.main.setScroll(0, 0);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState): void {
    const s = this.projection.s;
    const x = Math.round(this.px(player.x));
    const y = Math.round(this.py(player.y));
    const tilt = Math.round(Math.sin(player.tilt) * 3 * Math.max(0.6, s));
    const flash = player.flash > 0;
    const cloak = player.cloak > 0;
    const body = flash ? VGA.white : cloak ? MIX.inkMuted : C.accent;
    const rows =
      player.veh === "heli"
        ? HELI_ROWS
        : player.veh === "bomber" || player.veh === "gunship" || player.veh === "striker"
          ? HEAVY_ROWS
          : JET_ROWS;
    const scale = Math.max(1, Math.round(Math.max(0.75, s) * 2));
    const width = Math.max(...rows.map((row) => row.length));

    if (player.veh === "heli") {
      pixelLine(
        g,
        x - Math.round(10 * Math.max(0.75, s)),
        y - Math.round(8 * Math.max(0.75, s)) + tilt,
        x + Math.round(10 * Math.max(0.75, s)),
        y - Math.round(8 * Math.max(0.75, s)) + tilt,
        VGA.silver,
        Math.max(1, Math.round(s)),
      );
    }

    stampSprite(g, rows, { B: body, D: shade(body), C: VGA.white, W: VGA.yellow }, x, y + tilt, scale);

    /* stepped exhaust flame */
    const half = Math.round((width * scale) / 2);
    const puff = Math.floor(this.clockMs / 70) % 2 === 0;
    const flameLen = Math.max(2, Math.round((puff ? 6 : 4) * Math.max(0.75, s)));
    pixelRect(g, x - half - flameLen, y + tilt - Math.max(1, Math.round(scale / 2)), flameLen, Math.max(2, scale), VGA.yellow);
    pixelRect(g, x - half - Math.max(1, Math.round(flameLen / 2)), y + tilt - 1, Math.max(1, Math.round(flameLen / 2)), 2, VGA.white);

    if (player.shield > 0) {
      const radius = Math.max(8, Math.round(14 * s));
      pixelEllipseOutline(g, x, y, radius, radius, VGA.cyan, 1);
      const tick = Math.floor(player.spin * 4) % 6;
      for (let i = 0; i < 6; i += 1) {
        const a = i * 1.047 + player.spin;
        pixelRect(
          g,
          x + Math.round(Math.cos(a) * radius) - 1,
          y + Math.round(Math.sin(a) * radius) - 1,
          2,
          2,
          i === tick ? VGA.white : VGA.cyan,
        );
      }
    }
    if (cloak) {
      const radius = Math.max(8, Math.round(16 * s));
      for (let i = 0; i < 12; i += 1) {
        if (i % 2 !== 0) continue;
        const a = (i / 12) * Math.PI * 2 + player.spin;
        pixelRect(g, x + Math.round(Math.cos(a) * radius), y + Math.round(Math.sin(a) * radius), 2, 2, VGA.magenta);
      }
    }
  }

  private drawFoe(g: Phaser.GameObjects.Graphics, foe: FoeState, s: number): void {
    const d = enemyOf(foe.kind);
    const base = foe.hit > 0 ? VGA.white : pal(d.col, C.rival);
    const dark = shade(base);
    const x = Math.round(this.px(foe.x));
    const y = Math.round(this.py(foeCenterY(foe)));
    const scaleFactor = foe.kind === "ace" ? 1.5 : foe.kind === "dread" ? 1.4 : 1;
    const r = Math.max(4, Math.round(d.r * s * scaleFactor));
    const scaleFor = (spriteWidth: number): number => Math.max(1, Math.round((r * 2.2) / Math.max(1, spriteWidth)));

    if (d.air) {
      const guided = foe.kind === "drone" || foe.kind === "seeker";
      if (foe.kind === "orbiter") {
        pixelEllipse(g, x, y, r, Math.max(2, Math.round(r * 0.4)), base);
        pixelEllipseOutline(g, x, y, r + 2, Math.max(3, Math.round(r * 0.45)), VGA.cyan, 1);
        pixelRect(g, x - 1, y - 1, 3, 3, VGA.white);
      } else if (foe.kind === "wing") {
        pixelLine(g, x - r, y - r - 2, x + r, y - r - 2, VGA.silver, 1);
        stampSprite(g, HELI_ROWS, { B: base, D: dark, C: VGA.white }, x, y, scaleFor(15));
      } else if (guided) {
        stampSprite(g, DRONE_ROWS, { B: base }, x, y, scaleFor(7));
        pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
      } else if (foe.kind === "ace") {
        stampSprite(g, mirrorRows(ACE_ROWS), { B: base, D: dark, C: VGA.yellow }, x, y, scaleFor(23));
        pixelRect(g, x - Math.round(r * 0.4), y - Math.round(r * 0.4), Math.max(2, Math.round(r * 0.3)), Math.max(2, Math.round(r * 0.3)), VGA.yellow);
      } else if (foe.kind === "lancer") {
        pixelLine(g, x - r - Math.round(10 * s), y, x - r, y, base, Math.max(2, Math.round(3 * s)));
        stampSprite(g, ENEMY_JET_ROWS, { B: base, D: dark, C: VGA.white }, x, y, scaleFor(15));
      } else if (foe.kind === "gunship") {
        stampSprite(g, mirrorRows(HEAVY_ROWS), { B: base, D: dark, C: VGA.white }, x, y, scaleFor(19));
      } else {
        stampSprite(g, ENEMY_JET_ROWS, { B: base, D: dark, C: VGA.white }, x, y, scaleFor(15));
      }
      if (foe.kind === "orbiter") {
        /* spinning ring ticks */
        for (let i = 0; i < 4; i += 1) {
          const a = foe.t * 2 + i * 1.57;
          pixelRect(g, x + Math.round(Math.cos(a) * (r + 3)), y + Math.round(Math.sin(a) * 3), 2, 2, VGA.cyan);
        }
      }
      if (foe.kind === "lancer" && foe.charge > 0) {
        const ang = foe.lockAng ?? 0;
        const [lx0, ly0, lx1, ly1] = this.clipLine(x, y, x + Math.cos(ang) * 900 * s, y + Math.sin(ang) * 900 * s);
        pixelLine(g, lx0, ly0, lx1, ly1, VGA.magenta, 1);
      }
    } else {
      const baseY = Math.round(this.py(GROUND));
      const w = Math.max(6, r);
      bevelRect(g, x - w, baseY - Math.round(w * 0.55), w * 2, Math.round(w * 0.55), {
        fill: base,
        light: VGA.white,
        dark,
        thickness: 1,
      });
      pixelRect(g, x - Math.round(w * 0.3), baseY - Math.round(w * 1.15), Math.max(2, Math.round(w * 0.6)), Math.round(w * 0.6), base);
      pixelRect(g, x + Math.round(w * 0.1), baseY - Math.round(w * 1.05), Math.round(w * 0.9), Math.max(1, Math.round(w * 0.16)), dark);
      if (foe.kind === "warship") {
        bevelRect(g, x - Math.round(w * 1.7), baseY - Math.round(w * 0.6), Math.round(w * 3.4), Math.round(w * 0.6), {
          fill: base,
          light: VGA.white,
          dark,
          thickness: 1,
        });
      }
      if (foe.kind === "core" || foe.kind === "dread") {
        const hh = Math.round(w * 1.6);
        bevelRect(g, x - w, baseY - hh, w * 2, hh, { fill: base, light: VGA.white, dark, thickness: 2 });
        const on = Math.floor(foe.t * 4) % 2 === 0;
        pixelRect(g, x - 2, baseY - hh + 4, 5, 5, on ? VGA.red : MIX.deepMaroon);
        fillPolygon(
          g,
          [
            [x - w, baseY - hh],
            [x, baseY - hh - Math.round(w * 0.7)],
            [x + w, baseY - hh],
          ],
          dark,
        );
      }
      if (foe.kind === "tesla") {
        for (let i = 0; i < 3; i += 1) {
          pixelEllipseOutline(
            g,
            x,
            baseY - Math.round(w * (1.4 + i * 0.25)),
            Math.max(2, Math.round(w * (0.8 - i * 0.16))),
            Math.max(1, Math.round(w * 0.25)),
            VGA.purple,
            1,
          );
        }
        pixelRect(g, x - 2, baseY - Math.round(w * 2) - 3, 4, 4, Math.sin(foe.t * 8) > 0 ? VGA.yellow : VGA.purple);
      }
      if (foe.kind === "mortar" || foe.kind === "tank" || foe.kind === "cram") {
        pixelRect(g, x - 1, baseY - Math.round(w * 1.9), Math.max(2, Math.round(w * 0.25)), Math.round(w * 0.8), dark);
      }
      if (foe.kind === "sam") {
        pixelRect(g, x - Math.round(w * 0.2), baseY - Math.round(w * 1.6), 4, 4, VGA.red);
      }
      if (foe.kind === "tesla" && foe.charge > 0) {
        const k = 1 - foe.charge / 0.9;
        pixelEllipseOutline(
          g,
          x,
          baseY - Math.round(24 * s),
          Math.max(4, Math.round(150 * k * s)),
          Math.max(4, Math.round(150 * k * s)),
          VGA.purple,
          1,
        );
      }
    }

    if (!d.boss && foe.hp < foe.maxHp) {
      const barW = Math.max(12, Math.round(r * 2));
      const barY = d.air ? y - Math.round(r * 0.9) - 8 : Math.round(this.py(GROUND)) - Math.round(r * 1.9) - 8;
      pixelRect(g, x - Math.round(barW / 2) - 1, barY - 1, barW + 2, 5, VGA.black);
      pixelRect(g, x - Math.round(barW / 2), barY, Math.round(barW * clamp(foe.hp / Math.max(1, foe.maxHp), 0, 1)), 3, base);
    }
  }

  private drawTexts(): void {
    const state = this.session.state;
    const s = this.projection.s;
    const centerX = this.arenaBox.x + Math.round(this.arenaBox.w / 2);

    /* banner as an OS label plate */
    const bannerState = state.banner;
    if (bannerState && this.bannerText && this.bannerSub) {
      const k = clamp(bannerState.t / bannerState.life, 0, 1);
      const fade = k < 0.15 ? k / 0.15 : k > 0.8 ? (1 - k) / 0.2 : 1;
      const alpha = Math.floor(clamp(fade, 0, 1) * 4) / 4;
      const color = css(bannerState.col, VGA.yellow);
      this.bannerText
        .setText(bannerState.txt)
        .setColor(color)
        .setFontSize(stepSize(30 * s))
        .setPosition(centerX, Math.round(this.py(ARENA_H / 2 - 8)))
        .setAlpha(alpha);
      this.bannerSub
        .setText(bannerState.sub)
        .setColor(color)
        .setFontSize(stepSize(12 * s))
        .setPosition(centerX, Math.round(this.py(ARENA_H / 2 + 18)))
        .setAlpha(alpha);
    } else {
      this.bannerText?.setAlpha(0);
      this.bannerSub?.setAlpha(0);
    }

    /* floating combat text, stepped fade */
    let index = 0;
    for (const fx of state.fx) {
      if (fx.kind !== "text" && fx.kind !== "dmg" && fx.kind !== "combo") continue;
      const node = this.fxTexts[index];
      if (!node) break;
      const k = clamp(fx.t / fx.life, 0, 1);
      const alpha = Math.max(0.25, Math.floor(clamp(1 - k, 0, 1) * 4) / 4);
      node
        .setText(fx.txt)
        .setVisible(true)
        .setAlpha(alpha)
        .setColor(css(fx.c, VGA.white))
        .setFontSize(fx.kind === "combo" ? 14 : 12)
        .setPosition(Math.round(this.px(fx.x)), Math.round(this.py(fx.y - 18 * k)));
      index += 1;
    }
    for (; index < this.fxTexts.length; index += 1) this.fxTexts[index]?.setVisible(false);
  }

  /* -------------------------------- chrome -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const win = this.windowBox;
    if (win.w <= 0) return;

    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, win.x + 3, win.y + 3, win.w - 6, TITLE_H, TITLE);
    pixelRect(g, win.x + 3, win.y + 3 + TITLE_H - 1, win.w - 6, 1, TITLE_DEEP);
    stampSprite(g, PLANE_ICON, { X: VGA.yellow }, win.x + 12, win.y + 3 + Math.round(TITLE_H / 2), 1);

    const arena = this.arenaBox;
    bevelRect(g, arena.x - 2, arena.y - 2, arena.w + 4, arena.h + 4, {
      raised: false,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const status = this.statusBox;
    bevelRect(g, status.x, status.y, status.w, status.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    wellRect(g, status.x + 2, status.y + 2, status.w - 4, status.h - 4, PAPER, { thickness: 1 });
  }

  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    for (const cell of this.hudCells) {
      wellRect(g, cell.x, cell.y, cell.w, cell.h, VGA.black, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }

    const hullCell = this.hudCells[0];
    if (hullCell) {
      const trackX = hullCell.x + 4;
      const trackY = hullCell.y + 4;
      const trackW = Math.max(4, hullCell.w - 8);
      pixelRect(g, trackX, trackY, trackW, 6, MIX.deepGray);
      const segments = Math.max(1, Math.floor(trackW / 5));
      const fraction = clamp(this.hull / this.hullMax, 0, 1);
      const filled = Math.min(segments, Math.round(segments * fraction));
      const color = fraction <= 0.3 ? VGA.red : fraction <= 0.6 ? VGA.yellow : VGA.lime;
      for (let i = 0; i < filled; i += 1) pixelRect(g, trackX + i * 5, trackY, 4, 6, color);
    }
  }

  private setHudValue(index: number, value: string): void {
    const node = this.hudValues[index];
    if (node) node.setText(value);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const me = state.players[0];
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("hp", me ? (me.alive ? String(Math.round(me.hp)) : "DOWN") : "-");
    this.shell.setChip("best", String(this.session.best));
    this.shell.setChip("left", String(state.left));
    this.shell.setChip("ammo", state.cheats.ammo ? "INF" : String(me?.ammo ?? 0));
    this.shell.setChip("combo", `x${state.combo}`);

    this.hull = me ? Math.max(0, Math.round(me.hp)) : 0;
    this.hullMax = me ? Math.max(1, Math.round(me.maxHp)) : 1;
    const altitude = me ? Math.max(0, Math.round((GROUND - me.y) * 2)) : 0;
    this.setHudValue(0, me && me.alive ? String(this.hull) : "DOWN");
    this.setHudValue(1, String(altitude));
    this.setHudValue(2, String(state.score));
    this.setHudValue(3, state.cheats.ammo ? "INF" : String(me?.ammo ?? 0));
    this.setHudValue(4, `x${state.combo}`);

    this.missionText?.setText(`M-${String(this.session.levelIndex).padStart(2, "0")}`);
    this.statusText?.setText(truncate(`${themeOf(state.theme).name} · ${phaseLabel(state.phase)}`, this.statusChars));
    this.drawHud();
  }
}
