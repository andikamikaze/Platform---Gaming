/*
 * Phaser view for Battle Royale. All rules, bots, zone, loot and match
 * flow live in logic.ts/session.ts; this file paints the city map, entities,
 * effects and HUD in the retro OS 9x pixel style, and turns keyboard, pointer
 * and touch-pad input into player actions.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BARRIERS,
  BUSHES,
  CARS,
  EMOTES,
  FOUNTAIN,
  HEROES,
  POIS,
  PR,
  RECTS,
  TAU,
  TREES,
  WEAPONS,
  WEAPON_TIER_COLORS,
  WORLD,
  type HeroId,
  type FxEvent,
  type LootType,
  type MatchState,
  type Player,
  clamp,
  dist,
  fmtTime,
  lerp,
  mulberry32,
} from "./logic";
import { CAMPAIGN_TOTAL, levelLabel } from "./levels";
import { type MbrResult, MiniBattleRoyaleSession, heroStats } from "./session";

const MAP_KEY = "battle-royale-map";
const FLOAT_POOL = 24;

const C = cartridge("battle-royale");

/* Cartridge colours plus the OS 9x chrome the arena frame is built from. */
const COL = {
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  paper: VGA.white,
  ink: VGA.black,
  field: C.field,
  fieldDeep: C.fieldDeep,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  zone: VGA.red,
  zoneMid: VGA.maroon,
  zoneDeep: MIX.deepMaroon,
} as const;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  c: number;
  r: number;
}

interface FloatText {
  x: number;
  y: number;
  t: number;
  life: number;
  c: string;
  text: string;
}

export interface MbrSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* ------------------------------- pixel art ------------------------------- */

/** Halves a palette colour and snaps it back to the VGA set for shading. */
function shade(color: number, factor = 0.5): number {
  const r = Math.floor(((color >> 16) & 0xff) * factor);
  const g = Math.floor(((color >> 8) & 0xff) * factor);
  const b = Math.floor((color & 0xff) * factor);
  return snapToPalette((r << 16) | (g << 8) | b);
}

/** 9x12 chunky fighter: H body, h shade, W highlight, K outline. */
const FIGHTER: readonly string[] = [
  "..KKKKK..",
  ".KHHHHHK.",
  ".KHHHHHK.",
  ".KHHWHHK.",
  ".KHHHHHK.",
  "..KHHHK..",
  ".KHHHHHK.",
  "KHHHHHHHK",
  "KHHhHhHHK",
  "..KHHHK..",
  "..KHKHK..",
  "..K...K..",
];

function facingRows(dir: number): readonly string[] {
  if (Math.cos(dir) >= 0) return FIGHTER;
  return FIGHTER.map((row) => [...row].reverse().join(""));
}

function fighterSkin(p: Player): { base: number; dark: number } {
  const base = p.id === 0 ? COL.accent : snapToPalette(HEROES[p.hero].color);
  return { base, dark: shade(base, 0.5) };
}

type SimpleLoot = Exclude<LootType, "crate" | "wpn">;

const LOOT_ICONS: Record<SimpleLoot, readonly string[]> = {
  coin: ["..MM..", ".MWWM.", "MWWWWM", "MWWWWM", ".MWWM.", "..MM.."],
  hp: ["..MM..", "..MM..", ".MWMM.", "MMWWMM", "MWWWWM", ".MMMM."],
  en: ["...MM.", "..MM..", ".MMMM.", "...MM.", "..MM..", ".MM..."],
  key: ["..MM..", ".M..M.", ".M..M.", "..MM..", "..MM..", "..MM.."],
  orb: ["..MM..", ".MWWM.", "MWWWWM", "MWWWWM", ".MWWM.", "..MM.."],
};

const LOOT_SKINS: Record<SimpleLoot, { main: number; light: number }> = {
  coin: { main: VGA.yellow, light: VGA.white },
  hp: { main: VGA.red, light: VGA.white },
  en: { main: VGA.cyan, light: VGA.white },
  key: { main: VGA.yellow, light: VGA.silver },
  orb: { main: VGA.magenta, light: VGA.white },
};

const GUN_ICON: readonly string[] = ["......", "GGGGG.", "GWWGG.", "GGGGG.", "..G...", "..G..."];

/* ------------------------------- world map ------------------------------- */

/* Ported from the legacy paintMap(): the 5-POI neon city, redrawn in VGA. */
function paintMap(g: Phaser.GameObjects.Graphics): void {
  // Ground: navy field in flat bands with dithered seams, never a gradient.
  pixelRect(g, 0, 0, WORLD, WORLD, COL.field);
  const bandH = 300;
  for (let i = 0; i < 4; i += 1) {
    const y = i * bandH;
    const h = Math.min(bandH, WORLD - y);
    pixelRect(g, 0, y, WORLD, h, i % 2 === 0 ? COL.field : COL.fieldDeep);
    ditherFill(g, 0, y, WORLD, 16, COL.field, COL.fieldDeep, DITHER.check50, 8);
    ditherFill(g, 0, y + h - 16, WORLD, 16, COL.fieldDeep, COL.field, DITHER.check50, 8);
  }

  // Street grid: the 90px cross between the city blocks.
  const street = MIX.inkMuted;
  for (const [x, y, w, h] of [
    [270, 0, 90, WORLD],
    [840, 0, 90, WORLD],
    [0, 270, WORLD, 90],
    [0, 840, WORLD, 90],
  ] as const) {
    pixelRect(g, x, y, w, h, street);
    ditherFill(g, x, y, w, h, street, MIX.deepGray, DITHER.check25, 8);
    if (w < h) {
      pixelRect(g, x, y, 2, h, VGA.gray);
      pixelRect(g, x + w - 2, y, 2, h, MIX.deepGray);
    } else {
      pixelRect(g, x, y, w, 2, VGA.gray);
      pixelRect(g, x, y + h - 2, w, 2, MIX.deepGray);
    }
  }
  for (let y = 4; y < WORLD; y += 36) {
    pixelRect(g, 313, y, 4, 18, VGA.silver);
    pixelRect(g, 883, y, 4, 18, VGA.silver);
  }
  for (let x = 4; x < WORLD; x += 36) {
    pixelRect(g, x, 313, 18, 4, VGA.silver);
    pixelRect(g, x, 883, 18, 4, VGA.silver);
  }

  // Parking lot with painted stalls.
  pixelRect(g, 945, 60, 240, 220, MIX.deepGray);
  ditherFill(g, 945, 60, 240, 220, MIX.deepGray, MIX.inkMuted, DITHER.check25, 8);
  bevelRect(g, 945, 60, 240, 220, {
    raised: false,
    light: VGA.silver,
    dark: MIX.inkMuted,
    thickness: 2,
  });
  for (let i = 0; i < 4; i += 1) {
    const sx = 952 + i * 62;
    for (const sy of [82, 182]) {
      pixelRect(g, sx, sy, 50, 2, VGA.silver);
      pixelRect(g, sx, sy, 2, 76, VGA.silver);
      pixelRect(g, sx + 48, sy, 2, 76, VGA.silver);
      pixelRect(g, sx, sy + 74, 50, 2, VGA.silver);
    }
  }

  // Garden.
  pixelRect(g, 40, 940, 240, 240, VGA.green);
  ditherFill(g, 40, 940, 240, 240, VGA.green, MIX.deepGreen, DITHER.check50, 8);
  bevelRect(g, 40, 940, 240, 240, {
    raised: true,
    light: VGA.lime,
    dark: MIX.deepGreen,
    thickness: 3,
  });
  const rnd = mulberry32(1234);
  for (let i = 0; i < 40; i += 1) {
    const fx = 50 + Math.floor(rnd() * 220);
    const fy = 950 + Math.floor(rnd() * 220);
    pixelRect(g, fx, fy, 3, 3, i % 3 === 0 ? VGA.yellow : i % 3 === 1 ? VGA.magenta : VGA.white);
  }

  // Central plaza with a paving grid.
  pixelRect(g, 380, 380, 440, 440, MIX.inkMuted);
  ditherFill(g, 380, 380, 440, 440, MIX.inkMuted, MIX.deepGray, DITHER.check25, 8);
  for (let i = 1; i < 8; i += 1) {
    pixelRect(g, 380 + i * 55, 380, 2, 440, MIX.deepGray);
    pixelRect(g, 380, 380 + i * 55, 440, 2, MIX.deepGray);
  }
  bevelRect(g, 380, 380, 440, 440, {
    raised: false,
    light: VGA.silver,
    dark: MIX.deepGray,
    thickness: 2,
  });

  // Rooftop district.
  pixelRect(g, 946, 946, 228, 228, MIX.deepPurple);
  ditherFill(g, 946, 946, 228, 228, MIX.deepPurple, MIX.night, DITHER.check25, 8);
  bevelRect(g, 946, 946, 228, 228, {
    raised: true,
    light: VGA.magenta,
    dark: MIX.deepPurple,
    thickness: 3,
  });

  // POI buildings: beveled blocks with lit windows and neon rims.
  for (const b of RECTS) {
    const fill = snapToPalette(b.c);
    hardShadow(g, b.x, b.y, b.w, b.h, 3, VGA.black);
    bevelRect(g, b.x, b.y, b.w, b.h, {
      fill,
      light: VGA.white,
      dark: shade(fill, 0.35),
      thickness: 2,
    });
    pixelRect(g, b.x + 4, b.y + 4, b.w - 8, 2, shade(fill, 0.55));
    for (let wy = b.y + 12; wy < b.y + b.h - 14; wy += 16) {
      for (let wx = b.x + 8; wx < b.x + b.w - 12; wx += 14) {
        const lit = ((wx * 7 + wy * 13) & 31) < 12;
        pixelRect(g, wx, wy, 6, 4, lit ? VGA.yellow : MIX.deepGray);
        if (lit) pixelRect(g, wx, wy, 6, 1, VGA.white);
      }
    }
    pixelRect(g, b.x + Math.floor(b.w / 2) - 6, b.y + b.h - 12, 12, 12, MIX.deepGray);
    pixelRect(g, b.x + Math.floor(b.w / 2) - 6, b.y + b.h - 12, 12, 2, VGA.silver);
    if (b.neon) {
      bevelRect(g, b.x - 2, b.y - 2, b.w + 4, b.h + 4, {
        light: VGA.cyan,
        dark: VGA.teal,
        thickness: 2,
      });
    }
  }

  // Parked cars.
  for (const b of CARS) {
    const fill = snapToPalette(b.c);
    hardShadow(g, b.x, b.y, b.w, b.h, 2, VGA.black);
    bevelRect(g, b.x, b.y, b.w, b.h, {
      fill,
      light: VGA.white,
      dark: shade(fill, 0.4),
      thickness: 2,
    });
    if (b.w > b.h) {
      pixelRect(g, b.x + Math.round(b.w * 0.55), b.y + 4, Math.round(b.w * 0.22), b.h - 8, MIX.night);
    } else {
      pixelRect(g, b.x + 4, b.y + Math.round(b.h * 0.55), b.w - 8, Math.round(b.h * 0.22), MIX.night);
    }
  }

  // Road barriers with hazard stripes.
  for (const b of BARRIERS) {
    bevelRect(g, b.x, b.y, b.w, b.h, {
      fill: VGA.olive,
      light: VGA.yellow,
      dark: MIX.deepOlive,
      thickness: 1,
    });
    if (b.w > b.h) {
      for (let i = 4; i < b.w - 4; i += 16) {
        pixelRect(g, b.x + i, b.y + 1, Math.min(8, b.w - 4 - i), b.h - 2, VGA.black);
      }
    } else {
      for (let i = 4; i < b.h - 4; i += 16) {
        pixelRect(g, b.x + 1, b.y + i, b.w - 2, Math.min(8, b.h - 4 - i), VGA.black);
      }
    }
  }

  // Fountain: stepped discs with a dithered water ring.
  pixelEllipse(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r, FOUNTAIN.r, VGA.navy);
  pixelEllipseOutline(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r, FOUNTAIN.r, VGA.silver, 3);
  pixelEllipse(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r - 10, FOUNTAIN.r - 10, VGA.blue);
  ditherEllipse(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r - 16, FOUNTAIN.r - 16, VGA.cyan, {
    cellX: 4,
    cellY: 2,
  });
  pixelEllipseOutline(g, FOUNTAIN.x, FOUNTAIN.y, FOUNTAIN.r - 10, FOUNTAIN.r - 10, VGA.cyan, 2);
  pixelEllipse(g, FOUNTAIN.x, FOUNTAIN.y, 8, 8, VGA.white);

  // Bushes.
  for (const b of BUSHES) {
    const ry = Math.round(b.r * 0.8);
    pixelEllipse(g, b.x, b.y, b.r, ry, VGA.green);
    ditherEllipse(g, b.x, b.y, b.r, ry, VGA.lime, { cellX: 4, cellY: 2 });
    pixelEllipseOutline(g, b.x, b.y, b.r, ry, MIX.deepGreen, 2);
  }

  // Trees: shadow, trunk, beveled canopy.
  for (const t of TREES) {
    const rr = t.r + 10;
    pixelEllipse(g, t.x + 5, t.y + 6, rr, 9, VGA.black);
    pixelRect(g, t.x - 4, t.y, 8, 16, MIX.brown);
    pixelEllipse(g, t.x, t.y, rr, rr - 4, VGA.green);
    pixelEllipseOutline(g, t.x, t.y, rr, rr - 4, MIX.deepGreen, 2);
    pixelEllipse(g, t.x - 5, t.y - 6, 12, 10, VGA.lime);
    ditherEllipse(g, t.x + 6, t.y + 4, 12, 10, MIX.deepGreen, { cellX: 4, cellY: 2 });
    pixelEllipse(g, t.x, t.y, 5, 5, MIX.brown);
  }

  // World frame and corner rivets.
  bevelRect(g, 0, 0, WORLD, WORLD, {
    raised: true,
    light: VGA.silver,
    dark: MIX.inkMuted,
    thickness: 6,
  });
  for (const [x, y] of [
    [10, 10],
    [WORLD - 10, 10],
    [10, WORLD - 10],
    [WORLD - 10, WORLD - 10],
  ] as const) {
    pixelRect(g, x - 3, y - 3, 6, 6, VGA.cyan);
  }
}

/* -------------------------------- scene ---------------------------------- */

export class MiniBattleRoyaleScene extends Phaser.Scene {
  readonly session: MiniBattleRoyaleSession;

  private readonly shell: GameShell;
  private readonly hooks: MbrSceneHooks;

  private miniImage: Phaser.GameObjects.Image | null = null;
  private miniG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private lootG: Phaser.GameObjects.Graphics | null = null;
  private zoneG: Phaser.GameObjects.Graphics | null = null;
  private effectG: Phaser.GameObjects.Graphics | null = null;
  private playerG: Phaser.GameObjects.Graphics | null = null;
  private bulletG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private readonly poiTexts: Phaser.GameObjects.Text[] = [];
  private readonly nameTexts: Phaser.GameObjects.Text[] = [];
  private readonly floatTexts: Phaser.GameObjects.Text[] = [];
  private readonly bannerTexts: Phaser.GameObjects.Text[] = [];
  private readonly feedTexts: Phaser.GameObjects.Text[] = [];
  private countText: Phaser.GameObjects.Text | null = null;
  private zoneHint: Phaser.GameObjects.Text | null = null;
  private hudAlive: Phaser.GameObjects.Text | null = null;
  private hudHp: Phaser.GameObjects.Text | null = null;
  private hudZone: Phaser.GameObjects.Text | null = null;

  private readonly keys = new Set<string>();
  private pointerFire = false;
  private pointerAim: number | null = null;

  private camX = 600;
  private camY = 600;
  private spectateTarget = -1;
  private hudClock = 0;
  private fxRnd: () => number = mulberry32(1234);
  private readonly particles: Particle[] = [];
  private readonly floats: FloatText[] = [];

  constructor(shell: GameShell, hooks: MbrSceneHooks) {
    super("battle-royale");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniBattleRoyaleSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.black);
    this.cameras.main.setBounds(0, 0, WORLD, WORLD);
    this.ensureMapTexture();
    this.add.image(0, 0, MAP_KEY).setOrigin(0).setDepth(0);

    for (const poi of POIS) {
      this.poiTexts.push(
        this.add
          .text(poi.x, poi.y, poi.name, {
            ...pixelTextStyle(16, hex(VGA.white), { bold: true }),
            backgroundColor: hex(MIX.deepNavy),
            padding: { x: 6, y: 2 },
          })
          .setOrigin(0.5)
          .setDepth(1),
      );
    }

    this.effectG = this.add.graphics().setDepth(3);
    this.lootG = this.add.graphics().setDepth(4);
    this.playerG = this.add.graphics().setDepth(5);
    for (let i = 0; i < 12; i += 1) {
      this.nameTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight), { bold: true }))
          .setOrigin(0.5, 1)
          .setDepth(6),
      );
    }
    this.bulletG = this.add.graphics().setDepth(7);
    this.fxG = this.add.graphics().setDepth(8);
    this.zoneG = this.add.graphics().setDepth(2);
    this.zoneHint = this.add
      .text(0, 0, "KE ZONA!", {
        ...pixelTextStyle(12, hex(VGA.yellow), { bold: true }),
        backgroundColor: hex(MIX.deepMaroon),
        padding: { x: 4, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
    for (let i = 0; i < 3; i += 1) {
      this.bannerTexts.push(
        this.add
          .text(0, 0, "", {
            ...pixelTextStyle(12, hex(MIX.silverLight), { bold: true }),
            backgroundColor: hex(COL.title),
            padding: { x: 8, y: 3 },
          })
          .setOrigin(0.5)
          .setDepth(10)
          .setVisible(false),
      );
    }
    for (let i = 0; i < 4; i += 1) {
      this.feedTexts.push(
        this.add
          .text(0, 0, "", {
            ...pixelTextStyle(12, hex(MIX.silverLight)),
            backgroundColor: hex(MIX.night),
            padding: { x: 4, y: 2 },
          })
          .setOrigin(1, 0)
          .setDepth(11),
      );
    }
    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.white), { family: "display", bold: true }),
        backgroundColor: hex(COL.title),
        padding: { x: 12, y: 2 },
      })
      .setOrigin(0.5)
      .setDepth(12);
    for (let i = 0; i < FLOAT_POOL; i += 1) {
      this.floatTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
          .setOrigin(0.5, 1)
          .setDepth(13)
          .setAlpha(0),
      );
    }

    this.miniImage = this.add.image(0, 0, MAP_KEY).setOrigin(0).setDepth(19).setAlpha(0.85);
    this.miniG = this.add.graphics().setDepth(20);
    this.hudG = this.add.graphics().setDepth(21);
    this.hudAlive = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(22);
    this.hudHp = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.cyan), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(22);
    this.hudZone = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.red), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(22);

    this.layout();
    this.bindInput();
    this.resetView();
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    this.session.update(dt, this.readInput());
    this.consumeEvents();
    this.updateCamera(dt);
    this.render(dt);
    this.hudClock += dt;
    if (this.hudClock > 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ---------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("info");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress and rewards are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_TOTAL} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheat(kind: "hp" | "coins" | "exp" | "crate"): void {
    this.session.applyCheat(kind);
  }

  selectHero(id: HeroId): boolean {
    const ok = this.session.setHero(id);
    if (ok) this.resetView();
    return ok;
  }

  cycleHero(): HeroId {
    const hero = this.session.cycleHero();
    this.resetView();
    return hero;
  }

  unlockHero(id: HeroId, pay: "coins" | "frags"): boolean {
    const ok = this.session.unlockHero(id, pay);
    if (ok) this.session.setHero(id);
    return ok;
  }

  surrender(): void {
    this.session.surrender();
  }

  openInfo(): void {
    const S = this.session.match;
    const me = S?.players[0];
    const stats = heroStats(S);
    const level = this.session.level;
    const zoneRows: HTMLElement[] = [];
    const schedule: readonly (readonly [string, string, string])[] = [
      ["1", "0:00-1:00", "100%"],
      ["2", "1:00-2:00", "70%"],
      ["3", "2:00-3:00", "45%"],
      ["4", "3:00-4:00", "25%"],
      ["5", "4:00-5:00", "10%"],
    ];
    for (const [phase, window, size] of schedule) {
      zoneRows.push(h("div", {}, h("b", { text: `Fase ${phase}` }), ` ${window} · ukuran ${size}`));
    }
    const actions: DialogAction[] = [];
    if (me?.alive && !S?.over) actions.push({ label: "Surrender", onClick: () => this.surrender() });
    actions.push({ label: "Close", variant: "primary" });

    this.shell.showDialog("info", {
      title: "Match info",
      wide: true,
      body: h(
        "div",
        {},
        h("h3", { text: "🎯 Misi Campaign" }),
        h("p", {
          text:
            `${levelLabel(this.session.levelIndex)} · ${level.name} — peringkat ≤ #${level.place}, ` +
            `eliminasi ≥ ${level.kills}, bertahan ≥ ${fmtTime(level.survive)}.`,
        }),
        h("h3", { text: "📋 Jadwal Zona" }),
        ...zoneRows,
        stats
          ? h(
              "div",
              {},
              h("h3", { text: "🦸 Statistik Kamu" }),
              h("p", {
                text:
                  `${stats.hero} (${stats.role}) · LV.${stats.level} · HP ${stats.hp} · EXP ${stats.exp}`,
              }),
              h("p", {
                text:
                  `Senjata: ${stats.weapon} · bonus damage +${stats.damageBonus}% · ` +
                  `CDR ${stats.cooldownReduction}% · potion ${stats.potions}`,
              }),
            )
          : null,
        h("h3", { text: "🕹️ Kontrol" }),
        h("p", {
          text:
            "WASD/panah gerak · Spasi serang (auto-aim) · J/K skill · L ultimate · Shift dodge · " +
            "1/2 potion · E emote · I info · P jeda · R ulangi · H bantuan · C cheat.",
        }),
      ),
      actions,
    });
  }

  /* -------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.shell.setPadsVisible(
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches,
    );
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.shell.isDialogOpen()) {
      if ((code === "Enter" || code === "KeyR") && this.session.phase === "over") {
        const result = this.session.lastResult;
        if (result) {
          event.preventDefault();
          if (code === "Enter" && result.unlockedNext) this.nextLevel();
          else this.restartLevel();
        }
      }
      return;
    }
    switch (code) {
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        return;
      case "KeyI":
        this.openInfo();
        return;
      case "KeyE":
        this.session.emote();
        return;
      case "KeyJ":
        this.session.action("s1");
        return;
      case "KeyK":
        this.session.action("s2");
        return;
      case "KeyL":
        this.session.action("ult");
        return;
      case "ShiftLeft":
      case "ShiftRight":
        this.session.action("dodge");
        return;
      case "Digit1":
        this.session.action("ph");
        return;
      case "Digit2":
        this.session.action("pe");
        return;
      default:
        break;
    }
    this.keys.add(code);
    if (code === "Space" || code.startsWith("Arrow")) event.preventDefault();
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerFire = true;
    this.updatePointerAim(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.pointerFire) this.updatePointerAim(pointer);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!pointer) return;
    this.pointerFire = false;
    this.pointerAim = null;
  }

  private updatePointerAim(pointer: Phaser.Input.Pointer): void {
    const me = this.session.match?.players[0];
    if (!me) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    this.pointerAim = Math.atan2(world.y - me.y, world.x - me.x);
  }

  private pollPad(): void {
    const actions: readonly (readonly [string, "s1" | "s2" | "ult" | "dodge" | "ph" | "pe"])[] = [
      ["s1", "s1"], ["s2", "s2"], ["ult", "ult"], ["dodge", "dodge"], ["hp", "ph"], ["en", "pe"],
    ];
    for (const [control, kind] of actions) {
      if (this.shell.consumePress(0, control)) this.session.action(kind);
    }
    if (this.shell.consumePress(0, "info")) this.openInfo();
  }

  private readInput(): { moveX: number; moveY: number; fire: boolean; aim: number | null } {
    let x = 0;
    let y = 0;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft") || this.shell.isControlDown(0, "left")) x -= 1;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight") || this.shell.isControlDown(0, "right")) x += 1;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up")) y -= 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down")) y += 1;
    const m = Math.hypot(x, y);
    if (m > 1) {
      x /= m;
      y /= m;
    }
    const fire = this.keys.has("Space") || this.shell.isControlDown(0, "attack") || this.pointerFire;
    return { moveX: x, moveY: y, fire, aim: this.pointerFire ? this.pointerAim : null };
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  /* -------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const zoom = clamp(height / 520, 0.55, 2.4);
    this.cameras.main.setZoom(zoom);
    const ui = 1 / zoom;
    for (const text of this.poiTexts) text.setScale(ui);
    for (const text of this.nameTexts) text.setScale(ui);
    for (const text of this.bannerTexts) text.setScale(ui);
    for (const text of this.feedTexts) text.setScale(ui);
    for (const text of this.floatTexts) text.setScale(ui);
    this.zoneHint?.setScale(ui);
    this.countText?.setScale(ui);
    this.hudAlive?.setScale(ui);
    this.hudHp?.setScale(ui);
    this.hudZone?.setScale(ui);
    this.cameras.main.setSize(width, height);
  }

  private ensureMapTexture(): void {
    if (this.textures.exists(MAP_KEY)) return;
    const graphics = this.make.graphics(undefined, false);
    paintMap(graphics);
    graphics.generateTexture(MAP_KEY, WORLD, WORLD);
    graphics.destroy();
  }

  private resetView(): void {
    this.floats.length = 0;
    this.particles.length = 0;
    this.spectateTarget = -1;
    this.pointerFire = false;
    this.pointerAim = null;
    const me = this.session.match?.players[0];
    if (me) {
      this.camX = me.x;
      this.camY = me.y;
    }
    for (const text of this.floatTexts) text.setAlpha(0);
    for (const text of this.bannerTexts) text.setVisible(false);
    this.hudClock = 1;
    this.updateHud();
  }

  /* -------------------------------- camera --------------------------------- */

  private cameraTarget(S: MatchState): Player | null {
    const me = S.players[0] ?? null;
    if (me && me.alive) return me;
    const current = S.players[this.spectateTarget];
    if (current && current.alive) return current;
    const next = S.players.find((p) => p.alive) ?? me;
    this.spectateTarget = next?.id ?? -1;
    return next;
  }

  private updateCamera(dt: number): void {
    const S = this.session.match;
    if (!S) return;
    const target = this.cameraTarget(S);
    if (!target) return;
    const k = Math.min(1, 8 * dt);
    this.camX = lerp(this.camX, target.x, k);
    this.camY = lerp(this.camY, target.y, k);
    this.cameras.main.centerOn(this.camX, this.camY);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(dt: number): void {
    const S = this.session.match;
    if (!S) return;
    this.renderLoot(S);
    this.renderPlayers(S);
    this.renderBullets(S);
    this.renderEffects(S);
    this.renderZone(S);
    this.renderBanners(S);
    this.renderFeed(S);
    this.renderCountdown(S);
    this.renderParticles(dt);
    this.renderFloats(dt);
    this.renderMini(S);
    this.renderHud(S);
  }

  private renderLoot(S: MatchState): void {
    const g = this.lootG;
    if (!g) return;
    g.clear();
    for (const item of S.loot) {
      const bob = Math.round(Math.sin(S.t * 3 + item.bob) * 2);
      const x = Math.round(item.x);
      const y = Math.round(item.y + bob);
      if (item.type === "crate") {
        hardShadow(g, x - 11, y - 9, 22, 18, 2, VGA.black);
        bevelRect(g, x - 11, y - 11, 22, 20, {
          fill: MIX.brown,
          light: MIX.brownLight,
          dark: MIX.deepMaroon,
          thickness: 2,
        });
        pixelLine(g, x - 8, y - 8, x + 8, y + 7, MIX.deepMaroon, 1);
        pixelLine(g, x + 8, y - 8, x - 8, y + 7, MIX.deepMaroon, 1);
        pixelRect(g, x - 2, y - 2, 5, 5, VGA.yellow);
        pixelRect(g, x - 1, y + 1, 3, 2, VGA.black);
        continue;
      }
      pixelRect(g, x - 2, y + 12, 5, 2, VGA.black);
      if (item.type === "wpn") {
        const tier = item.wpn ? WEAPONS[item.wpn].tier : 0;
        const color = snapToPalette(WEAPON_TIER_COLORS[tier] ?? "#94a3b8");
        stampSprite(g, GUN_ICON, { G: color, W: VGA.white }, x, y, 2);
        continue;
      }
      const icon = LOOT_ICONS[item.type];
      const skin = LOOT_SKINS[item.type];
      stampSprite(g, icon, { M: skin.main, W: skin.light }, x, y, 2);
    }
  }

  private renderPlayers(S: MatchState): void {
    const g = this.playerG;
    if (!g) return;
    g.clear();
    let lead = -1;
    let leadScore = -1;
    for (const p of S.players) {
      if (!p.alive) continue;
      const score = p.kills * 100 + p.dmg;
      if (score > leadScore) {
        leadScore = score;
        lead = p.id;
      }
    }
    for (let i = 0; i < S.players.length; i += 1) {
      const p = S.players[i];
      const nameText = this.nameTexts[i];
      if (!p) continue;
      if (!p.alive) {
        nameText?.setVisible(false);
        continue;
      }
      const hero = HEROES[p.hero];
      const skin = fighterSkin(p);
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      const dim = p.stealth && p.id !== 0;

      // Ground shadow and team ring.
      pixelEllipse(g, px, py + 12, 12, 5, VGA.black);
      if (p.id === 0) pixelEllipseOutline(g, px, py + 12, 13, 6, VGA.cyan, 2);

      if (p.spawnT > 0) {
        pixelEllipseOutline(g, px, py, PR + 8, PR + 8, VGA.cyan, 2);
        ditherEllipse(g, px, py, PR + 6, PR + 6, VGA.cyan, { cellX: 4, cellY: 2 });
      }
      if (p.ultT > 0) {
        pixelEllipseOutline(g, px, py, PR + 5, PR + 5, snapToPalette(hero.color), 2);
      }

      // Shield arc as stepped pixels.
      if (p.sh > 0) {
        const frac = Math.min(1, p.sh / p.mhp);
        const steps = Math.max(4, Math.round(24 * frac));
        for (let s = 0; s < steps; s += 1) {
          const a = -Math.PI / 2 + (TAU * frac * s) / steps;
          pixelRect(
            g,
            Math.round(px + Math.cos(a) * (PR + 3)) - 1,
            Math.round(py + Math.sin(a) * (PR + 3)) - 1,
            3,
            3,
            VGA.blue,
          );
        }
      }

      // Chunky fighter sprite with a bevel highlight.
      const palette = dim
        ? { H: MIX.inkMuted, h: MIX.deepGray, W: MIX.silverLight, K: VGA.black }
        : { H: skin.base, h: skin.dark, W: VGA.white, K: VGA.black };
      stampSprite(g, facingRows(p.dir), palette, px, py - 4, 2);

      // Weapon nub along the facing direction.
      const mx = px + Math.round(Math.cos(p.dir) * (PR + 6));
      const my = py - 4 + Math.round(Math.sin(p.dir) * (PR + 6));
      if (WEAPONS[p.wpn].kind === "gun") {
        pixelLine(
          g,
          px + Math.round(Math.cos(p.dir) * 6),
          py - 4 + Math.round(Math.sin(p.dir) * 6),
          mx,
          my,
          VGA.silver,
          3,
        );
        pixelRect(g, mx - 1, my - 1, 3, 3, VGA.yellow);
      } else {
        pixelLine(g, px, py - 4, mx, my, VGA.silver, 2);
        pixelLine(
          g,
          px,
          py - 4,
          px + Math.round(Math.cos(p.dir - 0.5) * (PR + 2)),
          py - 4 + Math.round(Math.sin(p.dir - 0.5) * (PR + 2)),
          VGA.white,
          1,
        );
      }

      // HP bar as a sunken well with segmented fill.
      const barW = 46;
      const bx = px - Math.round(barW / 2);
      const by = py - PR - 16;
      bevelRect(g, bx - 2, by - 2, barW + 4, 9, {
        fill: VGA.black,
        raised: false,
        light: VGA.silver,
        dark: MIX.deepGray,
        thickness: 1,
      });
      const frac = clamp(p.hp / p.mhp, 0, 1);
      const fillColor = lead === p.id ? VGA.yellow : p.id === 0 ? VGA.cyan : VGA.red;
      const segments = Math.floor(barW / 4);
      const filled = Math.round(segments * frac);
      for (let s = 0; s < filled; s += 1) {
        pixelRect(g, bx + s * 4, by, 3, 5, fillColor);
      }
      if (p.sh > 0) {
        const shSeg = Math.round(segments * Math.min(1, p.sh / p.mhp));
        for (let s = 0; s < shSeg; s += 1) pixelRect(g, bx + s * 4, by, 3, 2, VGA.blue);
      }

      const label = p.emote >= 0 && p.emoteT > 0 ? `${p.name} ${EMOTES[p.emote] ?? ""}` : p.name;
      nameText
        ?.setVisible(true)
        .setPosition(px, by - 6)
        .setText(label)
        .setColor(p.id === 0 ? hex(VGA.cyan) : hex(MIX.silverLight))
        .setAlpha(dim ? 0.5 : 1);
    }
  }

  private renderBullets(S: MatchState): void {
    const g = this.bulletG;
    if (!g) return;
    g.clear();
    for (const b of S.bullets) {
      const x1 = Math.round(b.x);
      const y1 = Math.round(b.y);
      const x0 = Math.round(b.x - Math.cos(b.a) * 10);
      const y0 = Math.round(b.y - Math.sin(b.a) * 10);
      const mine = b.own === 0;
      pixelLine(g, x0, y0, x1, y1, mine ? VGA.navy : VGA.maroon, 3);
      pixelLine(g, Math.round((x0 + x1) / 2), Math.round((y0 + y1) / 2), x1, y1, mine ? VGA.cyan : VGA.red, 2);
      pixelRect(g, x1 - 1, y1 - 1, 2, 2, VGA.white);
    }
  }

  private renderEffects(S: MatchState): void {
    const g = this.effectG;
    if (!g) return;
    g.clear();
    for (const e of S.effects) {
      if (e.type === "slow") {
        ditherEllipse(g, e.x, e.y, e.r, e.r, VGA.cyan, { cellX: 8, cellY: 4 });
        pixelEllipseOutline(g, e.x, e.y, e.r, e.r, VGA.cyan, 2);
        pixelEllipseOutline(g, e.x, e.y, Math.round(e.r * 0.6), Math.round(e.r * 0.6), VGA.teal, 2);
      } else if (e.type === "smoke") {
        ditherEllipse(g, e.x, e.y, e.r, e.r, VGA.gray, { cellX: 8, cellY: 4 });
        ditherEllipse(g, e.x - 8, e.y + 6, e.r * 0.7, e.r * 0.7, MIX.silverLight, {
          cellX: 8,
          cellY: 4,
        });
        pixelEllipseOutline(g, e.x, e.y, e.r, e.r, MIX.inkMuted, 2);
      } else {
        ditherEllipse(g, e.x, e.y, e.r, e.r, VGA.purple, { cellX: 8, cellY: 4 });
        pixelEllipseOutline(g, e.x, e.y, e.r, e.r, VGA.magenta, 2);
        pixelEllipseOutline(g, e.x, e.y, Math.round(e.r * 0.5), Math.round(e.r * 0.5), VGA.white, 2);
      }
    }
  }

  private renderZone(S: MatchState): void {
    const g = this.zoneG;
    if (!g) return;
    g.clear();
    const z = S.zone;
    const me = S.players[0];
    const view = this.cameras.main.worldView;
    const vx = Math.round(view.x);
    const vy = Math.round(view.y);
    const vw = Math.round(view.width);
    const vh = Math.round(view.height);
    const cx = Math.round(z.cx);
    const cy = Math.round(z.cy);
    const r = Math.max(1, Math.round(z.r));

    // Outside-zone danger: 50% scanline dither in two VGA reds.
    const rowStep = 4;
    let row = 0;
    for (let y = vy; y < vy + vh; y += rowStep, row += 1) {
      if (row % 2 === 0) continue;
      const dy = y + rowStep / 2 - cy;
      g.fillStyle(Math.floor(row / 2) % 2 === 0 ? COL.zoneDeep : COL.zoneMid, 1);
      if (Math.abs(dy) < r) {
        const span = Math.floor(Math.sqrt(r * r - dy * dy));
        const left = cx - span;
        const right = cx + span;
        if (left > vx) g.fillRect(vx, y, Math.min(vw, left - vx), rowStep);
        if (right < vx + vw) g.fillRect(Math.max(vx, right), y, Math.min(vw, vx + vw - right), rowStep);
      } else {
        g.fillRect(vx, y, vw, rowStep);
      }
    }

    // Stepped zone ring with an animated dash band and tick marks.
    pixelEllipseOutline(g, cx, cy, r, r, COL.zone, 2);
    for (let i = 0; i < 48; i += 2) {
      const a0 = (i / 48) * TAU + S.t * 0.4;
      const a1 = a0 + (TAU / 48) * 0.6;
      for (let k = 0; k < 3; k += 1) {
        const a = a0 + ((a1 - a0) * k) / 3;
        pixelRect(
          g,
          Math.round(cx + Math.cos(a) * (r + 6)) - 1,
          Math.round(cy + Math.sin(a) * (r + 6)) - 1,
          3,
          3,
          VGA.yellow,
        );
      }
    }
    for (let i = 0; i < 36; i += 1) {
      const a = (i / 36) * TAU;
      pixelRect(
        g,
        Math.round(cx + Math.cos(a) * (r - 8)),
        Math.round(cy + Math.sin(a) * (r - 8)),
        2,
        2,
        VGA.white,
      );
    }
    if (z.next) {
      const nx = Math.round(z.next.cx);
      const ny = Math.round(z.next.cy);
      const nr = Math.max(1, Math.round(z.next.r));
      for (let i = 0; i < 24; i += 2) {
        const a0 = (i / 24) * TAU;
        const a1 = a0 + (TAU / 24) * 0.5;
        for (let k = 0; k < 2; k += 1) {
          const a = a0 + (a1 - a0) * k;
          pixelRect(g, Math.round(nx + Math.cos(a) * nr), Math.round(ny + Math.sin(a) * nr), 2, 2, VGA.white);
        }
      }
    }

    // Arrow back toward safety when caught outside.
    if (me && me.alive && dist(me.x, me.y, z.cx, z.cy) > z.r) {
      const a = Math.atan2(z.cy - me.y, z.cx - me.x);
      const ax = Math.round(me.x + Math.cos(a) * 60);
      const ay = Math.round(me.y + Math.sin(a) * 60);
      const points: ReadonlyArray<readonly [number, number]> = [
        [ax + Math.cos(a) * 14, ay + Math.sin(a) * 14],
        [ax + Math.cos(a + 2.3) * 10, ay + Math.sin(a + 2.3) * 10],
        [ax + Math.cos(a - 2.3) * 10, ay + Math.sin(a - 2.3) * 10],
      ];
      fillPolygon(g, points, VGA.yellow);
      pixelRect(g, ax - 1, ay - 1, 3, 3, VGA.black);
      this.zoneHint?.setVisible(true).setPosition(ax, ay - 22);
    } else {
      this.zoneHint?.setVisible(false);
    }
  }

  private renderMini(S: MatchState): void {
    const image = this.miniImage;
    const g = this.miniG;
    const cam = this.cameras.main;
    if (!image || !g) return;
    const zoom = cam.zoom;
    const topLeft = cam.getWorldPoint(14, 14);
    const x = Math.round(topLeft.x);
    const y = Math.round(topLeft.y);
    const size = Math.round(108 / zoom);
    const scale = size / WORLD;
    const border = Math.max(1, Math.round(2 / zoom));
    image.setPosition(x, y).setDisplaySize(size, size);
    g.clear();
    bevelRect(g, x - border, y - border, size + border * 2, size + border * 2, {
      raised: false,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: border,
    });

    const z = S.zone;
    for (let i = 0; i < 16; i += 2) {
      const a0 = (i / 16) * TAU;
      const a1 = a0 + (TAU / 16) * 0.6;
      for (let k = 0; k < 2; k += 1) {
        const a = a0 + (a1 - a0) * k;
        pixelRect(
          g,
          Math.round(x + (z.cx + Math.cos(a) * z.r) * scale),
          Math.round(y + (z.cy + Math.sin(a) * z.r) * scale),
          2,
          2,
          VGA.red,
        );
      }
    }
    if (z.next) {
      for (let i = 0; i < 12; i += 2) {
        const a = (i / 12) * TAU;
        pixelRect(
          g,
          Math.round(x + (z.next.cx + Math.cos(a) * z.next.r) * scale),
          Math.round(y + (z.next.cy + Math.sin(a) * z.next.r) * scale),
          1,
          1,
          VGA.white,
        );
      }
    }
    for (const p of S.players) {
      if (!p.alive) continue;
      pixelRect(
        g,
        Math.round(x + p.x * scale) - 1,
        Math.round(y + p.y * scale) - 1,
        3,
        3,
        p.id === 0 ? VGA.cyan : VGA.red,
      );
    }
    pixelRect(g, Math.round(x + z.cx * scale) - 1, Math.round(y + z.cy * scale) - 1, 2, 2, VGA.yellow);
    for (const item of S.loot) {
      if (item.type !== "crate") continue;
      pixelRect(g, Math.round(x + item.x * scale) - 1, Math.round(y + item.y * scale) - 1, 3, 3, VGA.yellow);
    }

    // Viewport rect, clamped to the mini map well.
    const view = cam.worldView;
    const vx = clamp(Math.round(x + view.x * scale), x, x + size - 2);
    const vy = clamp(Math.round(y + view.y * scale), y, y + size - 2);
    const vw = Math.max(2, Math.min(x + size - vx, Math.round(view.width * scale)));
    const vh = Math.max(2, Math.min(y + size - vy, Math.round(view.height * scale)));
    pixelRect(g, vx, vy, vw, 1, VGA.white);
    pixelRect(g, vx, vy + vh - 1, vw, 1, VGA.white);
    pixelRect(g, vx, vy, 1, vh, VGA.white);
    pixelRect(g, vx + vw - 1, vy, 1, vh, VGA.white);
  }

  /* Alive/HP/zone readouts in sunken wells under the minimap. */
  private renderHud(S: MatchState): void {
    const g = this.hudG;
    const cam = this.cameras.main;
    if (!g) return;
    g.clear();
    const u = 1 / cam.zoom;
    const topLeft = cam.getWorldPoint(14, 14);
    const x = Math.round(topLeft.x);
    const y = Math.round(topLeft.y);
    const w = Math.round(108 * u);
    const t = Math.max(1, Math.round(2 * u));
    const gap = Math.round(4 * u);
    const aliveH = Math.round(18 * u);
    const hpH = Math.round(28 * u);
    const zoneH = Math.round(18 * u);
    const aliveY = y + w + Math.round(8 * u);
    const hpY = aliveY + aliveH + gap;
    const zoneY = hpY + hpH + gap;
    const me = S.players[0];

    wellRect(g, x, aliveY, w, aliveH, VGA.black, { light: COL.chromeLight, dark: COL.chromeDark, thickness: t });
    wellRect(g, x, hpY, w, hpH, VGA.black, { light: COL.chromeLight, dark: COL.chromeDark, thickness: t });
    wellRect(g, x, zoneY, w, zoneH, VGA.black, { light: COL.chromeLight, dark: COL.chromeDark, thickness: t });

    // Segmented HP track with a shield overlay.
    const barX = x + Math.round(5 * u);
    const barY = hpY + Math.round(16 * u);
    const barW = w - Math.round(10 * u);
    const cell = Math.max(2, Math.round(4 * u));
    const step = cell + Math.max(1, Math.round(u));
    const segments = Math.max(4, Math.floor(barW / step));
    const frac = me ? clamp(me.hp / me.mhp, 0, 1) : 0;
    const filled = Math.round(segments * frac);
    const barH = Math.max(2, Math.round(6 * u));
    for (let i = 0; i < segments; i += 1) {
      const color =
        i < filled ? (frac > 0.5 ? VGA.green : frac > 0.25 ? VGA.yellow : VGA.red) : MIX.deepGray;
      pixelRect(g, barX + i * step, barY, cell, barH, color);
    }
    if (me && me.sh > 0) {
      const shSeg = Math.round(segments * clamp(me.sh / me.mhp, 0, 1));
      for (let i = 0; i < shSeg; i += 1) {
        pixelRect(g, barX + i * step, barY + barH - Math.max(1, Math.round(2 * u)), cell, Math.max(1, Math.round(2 * u)), VGA.cyan);
      }
    }

    // Raised chrome frame around the viewport.
    const view = cam.worldView;
    bevelRect(g, Math.round(view.x), Math.round(view.y), Math.round(view.width), Math.round(view.height), {
      raised: true,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: Math.max(2, Math.round(4 * u)),
    });

    this.hudAlive?.setPosition(x + Math.round(5 * u), aliveY + Math.round(aliveH / 2)).setText(`ALIVE ${S.alive}`);
    this.hudHp
      ?.setPosition(x + Math.round(5 * u), hpY + Math.round(3 * u))
      .setText(`HP ${Math.max(0, Math.ceil(me?.hp ?? 0))}/${me?.mhp ?? 0}`);
    this.hudZone
      ?.setPosition(x + Math.round(5 * u), zoneY + Math.round(zoneH / 2))
      .setText(`Z${S.zone.phase} ${fmtTime(S.t)}`);
  }

  private renderBanners(S: MatchState): void {
    const cam = this.cameras.main;
    const anchor = cam.getWorldPoint(this.scale.width / 2, 76);
    const list = S.banners.slice(-3);
    const lineH = Math.round(22 / cam.zoom);
    for (let i = 0; i < this.bannerTexts.length; i += 1) {
      const text = this.bannerTexts[i];
      if (!text) continue;
      const banner = list[i];
      if (!banner) {
        text.setVisible(false);
        continue;
      }
      text
        .setVisible(true)
        .setText(banner.txt)
        .setColor(
          hex(banner.cls === "gold" ? VGA.yellow : banner.cls === "red" ? VGA.red : MIX.silverLight),
        )
        .setAlpha(Math.min(1, banner.t))
        .setPosition(Math.round(anchor.x), Math.round(anchor.y) + i * lineH);
    }
  }

  private renderCountdown(S: MatchState): void {
    const text = this.countText;
    if (!text) return;
    const cam = this.cameras.main;
    const center = cam.getWorldPoint(this.scale.width / 2, this.scale.height / 2);
    const label = S.cd > 0 ? String(Math.ceil(S.cd)) : !S.over && S.t < 0.8 ? "GO!" : "";
    text
      .setVisible(label.length > 0)
      .setText(label)
      .setColor(label === "GO!" ? hex(VGA.yellow) : hex(VGA.white))
      .setPosition(Math.round(center.x), Math.round(center.y));
  }

  private renderFeed(S: MatchState): void {
    const cam = this.cameras.main;
    const anchor = cam.getWorldPoint(this.scale.width - 12, 12);
    const entries = S.feed.slice(-4);
    const lineH = Math.round(16 / cam.zoom);
    for (let i = 0; i < this.feedTexts.length; i += 1) {
      const text = this.feedTexts[i];
      if (!text) continue;
      const entry = entries[i];
      if (!entry) {
        text.setVisible(false);
        continue;
      }
      text
        .setVisible(true)
        .setPosition(Math.round(anchor.x), Math.round(anchor.y) + i * lineH)
        .setText(`${entry.a} > ${entry.b}`);
    }
  }

  private renderParticles(dt: number): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const p = this.particles[i];
      if (!p) continue;
      p.t -= dt;
      if (p.t <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      g.fillStyle(p.c, clamp(p.t / p.life, 0, 1));
      const size = Math.max(2, Math.round(p.r * 2));
      g.fillRect(Math.round(p.x - size / 2), Math.round(p.y - size / 2), size, size);
    }
  }

  private renderFloats(dt: number): void {
    for (let i = this.floats.length - 1; i >= 0; i -= 1) {
      const f = this.floats[i];
      if (!f) continue;
      f.t -= dt;
      if (f.t <= 0) {
        this.floats.splice(i, 1);
        continue;
      }
    }
    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const text = this.floatTexts[i];
      const f = this.floats[i];
      if (!text) continue;
      if (!f) {
        text.setAlpha(0);
        continue;
      }
      const a = clamp(f.t / f.life, 0, 1);
      text
        .setAlpha(a)
        .setPosition(Math.round(f.x), Math.round(f.y - (f.life - f.t) * 45))
        .setText(f.text)
        .setColor(f.c);
    }
  }

  /* --------------------------------- events -------------------------------- */

  private consumeEvents(): void {
    for (const event of this.session.takeEvents()) this.handleEvent(event);
  }

  private handleEvent(event: FxEvent): void {
    if (event.k === "hit") {
      if (!event.dot) {
        this.spawnFloater(
          event.x,
          event.y - 26,
          `-${Math.round(event.d)}${event.crit ? "!" : ""}`,
          hex(event.victim === 0 ? VGA.red : event.crit ? VGA.yellow : VGA.white),
        );
        this.puff(event.x, event.y, event.victim === 0 ? VGA.red : VGA.maroon, 3, 70, 2);
        if (event.victim === 0) this.cameras.main.shake(120, 0.006);
      }
    } else if (event.k === "block") {
      this.spawnFloater(event.x, event.y - 24, event.text, hex(VGA.cyan));
    } else if (event.k === "die") {
      this.puff(event.x, event.y, VGA.red, 14, 160, 4);
      this.puff(event.x, event.y, VGA.yellow, 8, 120, 3);
    } else if (event.k === "lvl") {
      this.spawnFloater(event.x, event.y - 30, `LEVEL ${event.level}!`, hex(VGA.magenta));
      this.puff(event.x, event.y, VGA.magenta, 10, 120, 3);
    } else if (event.k === "pick") {
      this.puff(event.x, event.y, VGA.cyan, 4, 70, 2);
    } else if (event.k === "crate") {
      this.puff(event.x, event.y, VGA.yellow, 12, 140, 3);
    } else if (event.k === "pot") {
      this.spawnFloater(
        event.x,
        event.y - 26,
        event.kind === "ph" ? "+HP…" : "CD -50%",
        hex(event.kind === "ph" ? VGA.green : VGA.cyan),
      );
    } else if (event.k === "skill") {
      this.puff(event.x, event.y, VGA.cyan, 6, 110, 3);
    } else if (event.k === "ult") {
      this.puff(event.x, event.y, VGA.yellow, 12, 150, 4);
    } else if (event.k === "shot") {
      this.puff(event.x, event.y, VGA.yellow, 1, 40, 2);
    } else if (event.k === "slash") {
      for (let i = 0; i <= 6; i += 1) {
        const a = event.a - event.arc / 2 + (event.arc * i) / 6;
        this.particles.push({
          x: event.x + Math.cos(a) * event.r * 0.8,
          y: event.y + Math.sin(a) * event.r * 0.8,
          vx: Math.cos(a) * 40,
          vy: Math.sin(a) * 40,
          t: 0.2,
          life: 0.2,
          c: VGA.yellow,
          r: 2,
        });
      }
    } else if (event.k === "note") {
      this.spawnFloater(event.x, event.y - 26, event.text, hex(VGA.yellow));
    }
  }

  private puff(x: number, y: number, c: number, n: number, spd: number, r: number): void {
    for (let i = 0; i < n; i += 1) {
      const a = this.fxRnd() * TAU;
      const s = (0.3 + this.fxRnd() * 0.7) * spd;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        t: 0.35 + this.fxRnd() * 0.3,
        life: 0.65,
        c,
        r,
      });
    }
    if (this.particles.length > 200) this.particles.splice(0, this.particles.length - 200);
  }

  private spawnFloater(x: number, y: number, text: string, color: string): void {
    this.floats.push({ x, y, t: 0.95, life: 0.95, c: color, text });
    if (this.floats.length > FLOAT_POOL) this.floats.shift();
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const S = this.session.match;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("best", String(this.session.best));
    if (!S) return;
    const me = S.players[0];
    this.shell.setChip("kills", String(me?.kills ?? 0));
    this.shell.setChip("alive", String(S.alive));
    const z = S.zone;
    this.shell.setChip("zone", `${fmtTime(S.t)} · Z${z.phase}${z.warn ? ` ⚠${z.warn}s` : ""}`);
    if (!me) return;
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me.hp))}/${me.mhp}`);
    this.shell.setChip("coins", String(me.coins));
    const hero = HEROES[me.hero];
    const ult = me.ultT > 0 ? `${Math.ceil(me.ultT)}s` : me.ult >= 100 ? "READY" : `${Math.floor(me.ult)}%`;
    const cd = (value: number): string => (value > 0 ? String(Math.ceil(value)) : "✓");
    this.shell.setChip(
      "skills",
      `${hero.s1.ico}${cd(me.cd.s1)} ${hero.s2.ico}${cd(me.cd.s2)} ⚡${ult}`,
    );
  }

  private showResult(result: MbrResult): void {
    const actions: DialogAction[] = [];
    if (result.unlockedNext) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: result.pass ? "Replay" : "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    const title = result.won ? "🏆 Victory!" : `Rank #${result.place}`;
    const lines: HTMLElement[] = [
      h("p", {
        text:
          `${result.name} · ${result.kills} elim · ${result.damage} damage · ` +
          `bertahan ${fmtTime(result.survive)} · skor ${result.score}`,
      }),
      h("p", { text: `🪙 +${result.coins} koin · ✨ +${result.xp} XP` }),
    ];
    if (result.cheated) {
      lines.push(h("p", { text: "Cheat run: progress, rewards and best score were not saved." }));
    } else if (result.best) {
      lines.push(h("p", { text: "New best score!" }));
    }
    if (result.campaignComplete) {
      lines.push(h("p", { text: "Campaign complete! Endless levels 101+ are next." }));
    }
    const checkRows = result.checks.map((check) =>
      h("div", {}, h("b", { text: `${check.ok ? "✅" : "❌"} ${check.label}` }), ` ${check.value} / target ${check.target}`),
    );
    lines.push(h("div", {}, ...checkRows));

    this.shell.showDialog("result", {
      title,
      wide: true,
      body: h("div", {}, ...lines),
      actions,
    });
  }
}
