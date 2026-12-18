/*
 * Phaser view for Cats Wars. All rules, terrain, weapons and bot AI live in
 * logic.ts/session.ts; this file paints the destructible battlefield, cats,
 * projectiles and aim guide in the retro OS 9x pixel style, and turns
 * keyboard, pointer and touch-pad input into session calls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { icon } from "../../app/components/icon";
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
  H,
  TEAMS,
  W,
  WEAPONS,
  WL,
  airSelected,
  clamp,
  mulberry32,
  previewTrajectory,
  solid,
  surfaceY,
  teamHp,
  type TerrainTheme,
  windLabel,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CatsWarsSession, type CatsWarsResult } from "./session";

const HUD_INTERVAL_MS = 120;
const TERRAIN_TEXTURE = "cats-wars-terrain";

/* Cartridge colours give the battlefield its family, VGA roles do the rest. */
const C = cartridge("cats-wars");

const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;

const SKY_TOP = MIX.night;
const SKY_MID = VGA.navy;
const SKY_LOW = MIX.deepPurple;

const WATER = C.field;
const WATER_DEEP = C.fieldDeep;
const WATER_LIGHT = C.accent;
const WATER_MID = VGA.teal;
const AIM = C.accent;

/** Two VGA team skins: warm brown/yellow vs teal/cyan. */
interface TeamSkin {
  base: number;
  light: number;
  dark: number;
}

const TEAM_SKINS: readonly TeamSkin[] = [
  { base: MIX.brown, light: VGA.yellow, dark: MIX.deepMaroon },
  { base: VGA.teal, light: VGA.cyan, dark: MIX.deepTeal },
];

const CAT_PALETTES: ReadonlyArray<Record<string, number>> = TEAM_SKINS.map((skin) => ({
  o: VGA.black,
  b: skin.base,
  l: skin.light,
  d: skin.dark,
  w: VGA.white,
  e: VGA.black,
}));

/** Chunky cat unit, 12x13 art pixels stamped at 2x. */
const CAT_ROWS = [
  ".oo......oo.",
  "obbo....obbo",
  "obbbbbbbbbbo",
  "obllllllllbo",
  "obeebbbbeebo",
  "obbbbbbbbbbo",
  ".obwwwwwwbo.",
  ".obwwwwwwbo.",
  "..obbbbbbo..",
  "..obbbbbbo..",
  "..obbbbbbo..",
  "..odbbbbdo..",
  "..oooooooo..",
] as const;

/** Four-legged walker body (head is stamped separately in the facing direction). */
const BEAST_ROWS = [
  ".oooooooo...",
  "obbbbbbbbo..",
  "obbbbbbbbbo.",
  "obbbbbbbbbo.",
  ".obbbbbbo...",
  "..ob..ob....",
] as const;

/** Biped walker: hat/hair, face, light collar, body, legs. */
const PERSON_ROWS = [
  "..HHHH..",
  ".HHHHHH.",
  ".HFFFFH.",
  ".HFFFFH.",
  "..FFFF..",
  ".oLLLLo.",
  "oBBBBBBo",
  "oBBBBBBo",
  "oBBBBBBo",
  ".oBBBBo.",
  "..o..o..",
] as const;

/** Supply crate glyphs: health cross, ammo round, weapon star. */
const CRATE_ICONS: Record<string, readonly string[]> = {
  h: ["..X..", ".XXX.", "XXXXX", ".XXX.", "..X.."],
  a: ["..X..", "..X..", ".XXX.", ".XXX.", ".XXX."],
  w: ["X...X", ".X.X.", "..X..", ".X.X.", "X...X"],
};

/** 4x4 ordered dither thresholds, used to quantize terrain depth. */
const BAYER4: readonly (readonly number[])[] = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(value: string): Rgb {
  return {
    r: parseInt(value.slice(1, 3), 16) || 0,
    g: parseInt(value.slice(3, 5), 16) || 0,
    b: parseInt(value.slice(5, 7), 16) || 0,
  };
}

function rgbOf(color: number): Rgb {
  return { r: (color >> 16) & 0xff, g: (color >> 8) & 0xff, b: color & 0xff };
}

function lighten(value: string, amount: number): string {
  const { r, g, b } = hexToRgb(value);
  const lift = (channel: number): string =>
    Math.round(channel + (255 - channel) * amount)
      .toString(16)
      .padStart(2, "0");
  return `#${lift(r)}${lift(g)}${lift(b)}`;
}

function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

/** Palette-snapped terrain ramps with guaranteed distinct steps. */
function terrainTones(theme: TerrainTheme): { rim: Rgb; top: Rgb; mid: Rgb; deep: Rgb } {
  const top = snapToPalette(theme.top);
  let mid = snapToPalette(theme.mid);
  if (mid === top) mid = top === MIX.deepOlive ? VGA.olive : MIX.deepOlive;
  let deep = snapToPalette(theme.deep);
  if (deep === mid || deep === top) deep = mid === MIX.deepGray ? VGA.black : MIX.deepGray;
  let rim = snapToPalette(lighten(theme.top, 0.45));
  if (rim === top) rim = MIX.silverLight;
  return { rim: rgbOf(rim), top: rgbOf(top), mid: rgbOf(mid), deep: rgbOf(deep) };
}

function projectileColor(kind: string): number {
  if (kind === "fire") return VGA.yellow;
  if (kind === "bullet" || kind === "arrow") return VGA.yellow;
  if (kind === "rocket" || kind === "homing" || kind === "homing_power" || kind === "magic") return VGA.silver;
  if (kind === "mine" || kind === "dynamite") return VGA.red;
  if (kind === "missile" || kind === "napalm" || kind === "cattle" || kind === "donkey") return VGA.red;
  if (kind === "burrito") return MIX.brown;
  return VGA.silver;
}

function projectileRadius(kind: string): number {
  if (kind === "fire") return 5;
  if (kind === "bullet" || kind === "arrow") return 2.5;
  if (kind === "donkey") return 12;
  if (kind === "rocket" || kind === "homing" || kind === "homing_power" || kind === "magic") return 5;
  return 6;
}

export interface CatsWarsSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CatsWarsScene extends Phaser.Scene {
  readonly session: CatsWarsSession;

  private readonly shell: GameShell;
  private readonly hooks: CatsWarsSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private terrainImage: Phaser.GameObjects.Image | null = null;
  private waterG: Phaser.GameObjects.Graphics | null = null;
  private weatherG: Phaser.GameObjects.Graphics | null = null;
  private crateG: Phaser.GameObjects.Graphics | null = null;
  private catG: Phaser.GameObjects.Graphics | null = null;
  private walkerG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private projG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private plateG: Phaser.GameObjects.Graphics | null = null;
  private frameG: Phaser.GameObjects.Graphics | null = null;
  private weaponsButton: HTMLElement | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private windText: Phaser.GameObjects.Text | null = null;

  private terrainTexture: Phaser.Textures.CanvasTexture | null = null;
  private terrainData: ImageData | null = null;
  private paintedRevision = -1;
  private paintedSeed = -1;

  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };
  private padVisible = false;
  private padFire = false;
  private heldCodes = new Set<string>();
  private pointerCharging = false;
  private clockMs = 0;
  private hudAccumulator = 0;
  private lastEventSeq = 0;
  private bannerShown = false;
  private fx: Array<{ kind: string; x: number; y: number; radius: number; born: number }> = [];

  constructor(shell: GameShell, hooks: CatsWarsSceneHooks) {
    super("cats-wars");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatsWarsSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.queueResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    // Screen-space OS frame stays crisp by drawing in screen space. It is
    // created before the world so its filled bevel plate stays *behind* the
    // battlefield instead of covering it.
    this.frameG = this.add.graphics();

    const world = this.add.container(0, 0);
    this.world = world;

    this.skyG = this.add.graphics();
    this.drawSky();
    world.add(this.skyG);

    this.terrainTexture = this.ensureTerrainTexture();
    if (this.terrainTexture) {
      this.terrainImage = this.add.image(0, 0, TERRAIN_TEXTURE).setOrigin(0);
      world.add(this.terrainImage);
    }

    this.waterG = this.add.graphics();
    this.weatherG = this.add.graphics();
    this.crateG = this.add.graphics();
    this.catG = this.add.graphics();
    this.walkerG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.projG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.plateG = this.add.graphics();
    world.add([
      this.waterG,
      this.weatherG,
      this.crateG,
      this.catG,
      this.walkerG,
      this.fxG,
      this.projG,
      this.aimG,
      this.plateG,
    ]);

    this.bannerText = this.add
      .text(W / 2, 12, "", pixelTextStyle(24, hex(VGA.white), { family: "display", bold: true }))
      .setOrigin(0.5, 0);
    this.windText = this.add
      .text(W - 20, 16, "", pixelTextStyle(12, hex(VGA.yellow), { bold: true }))
      .setOrigin(1, 0);
    world.add([this.bannerText, this.windText]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.layout();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    // In-game arsenal button, overlaid on the battlefield (same dialog as Tab).
    this.weaponsButton = h(
      "button",
      {
        class: "shell-button stage-weapons",
        type: "button",
        title: "Senjata (Tab)",
        "aria-label": "Senjata",
        onclick: () => this.openWeapons(),
      },
      h("span", { class: "stage-weapons-icon" }, icon("backpack")),
      h("span", { text: "Senjata" }),
    );
    this.shell.viewport.append(this.weaponsButton);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.weaponsButton?.remove();
      this.weaponsButton = null;
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const frozen = this.frozen();
    if (!frozen) {
      this.session.advance(delta);
      this.syncKeys();
      this.pollPad();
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
    if (paused) {
      this.updateHud();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.updateHud();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (!this.session.cheatGoTo(index)) return;
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  refreshHud(): void {
    this.updateHud();
  }

  private resetView(): void {
    this.heldCodes.clear();
    this.pointerCharging = false;
    this.padFire = false;
    this.paintedRevision = -1;
    this.paintedSeed = -1;
    this.lastEventSeq = this.session.state.eventSeq;
    this.fx = [];
    this.render();
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.originX) / this.metrics.scale,
      y: (pointer.y - this.metrics.originY) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    const state = this.session.state;
    if (state.cheats.tp) {
      const y = solid(state.terrain, point.x, point.y) ? surfaceY(state.terrain, point.x) : point.y;
      this.session.teleportTo(point.x, y);
      return;
    }
    if (airSelected(state)) {
      this.session.setAirX(point.x);
      return;
    }
    this.pointerCharging = true;
    this.session.startCharge();
  }

  private handlePointerUp(): void {
    if (!this.pointerCharging) return;
    this.pointerCharging = false;
    if (this.frozen()) {
      this.session.cancelCharge();
      return;
    }
    this.session.releaseCharge();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const state = this.session.state;
    if (state.phase !== "aim" || airSelected(state)) return;
    const cat = state.cats[state.cur];
    if (!cat) return;
    const point = this.toWorld(pointer);
    const dx = point.x - cat.x;
    const dy = cat.y - 8 - point.y;
    const angle = clamp((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI, -60, 85);
    this.session.setAim(dx >= 0 ? 1 : -1, angle);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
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
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (this.frozen()) return;

    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "Enter" && this.session.over) {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (event.code === "Tab") {
      event.preventDefault();
      this.openWeapons();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.session.startCharge();
      return;
    }
    if (event.code === "Enter") {
      event.preventDefault();
      if (!event.repeat) this.session.jump();
      return;
    }
    if (event.code === "KeyQ") {
      this.session.cycleWeapon(-1);
      return;
    }
    if (event.code === "KeyE") {
      this.session.cycleWeapon(1);
      return;
    }
    const digit = /^Digit(\d)$/.exec(event.code);
    if (digit) {
      const value = Number(digit[1]);
      this.session.setWeapon(value === 0 ? 9 : value - 1);
      return;
    }

    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"].includes(event.code)) {
      event.preventDefault();
      this.heldCodes.add(event.code);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space" && !this.frozen()) this.session.releaseCharge();
    this.heldCodes.delete(event.code);
  }

  private syncKeys(): void {
    const held = this.heldCodes;
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);
    const axis = (...codes: string[]): number => (codes.some((code) => held.has(code)) ? 1 : 0);
    this.session.setKeys({
      l: axis("ArrowLeft", "KeyA") || pad("left") ? 1 : 0,
      r: axis("ArrowRight", "KeyD") || pad("right") ? 1 : 0,
      u: axis("ArrowUp", "KeyW") || pad("up") ? 1 : 0,
      d: axis("ArrowDown", "KeyS") || pad("down") ? 1 : 0,
    });
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "jump")) this.session.jump();
    if (this.shell.consumePress(0, "weapons")) this.openWeapons();
    const fire = this.shell.isControlDown(0, "fire");
    if (fire && !this.padFire) this.session.startCharge();
    if (!fire && this.padFire) this.session.releaseCharge();
    this.padFire = fire;
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private toggleHelp(): void {
    this.resetCharge();
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    this.resetCharge();
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private resetCharge(): void {
    this.session.cancelCharge();
    this.pointerCharging = false;
    this.padFire = false;
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "result", "levels", "weapons"]) this.shell.hideDialog(name);
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(100, height - margin * 2 - padReserve);
    const scale = Math.max(0.1, Math.min(availableW / W, availableH / H));
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: margin + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.drawFrame();
  }

  /** OS window frame around the battlefield, drawn in screen space. */
  private drawFrame(): void {
    const g = this.frameG;
    if (!g) return;
    g.clear();
    const x = Math.round(this.metrics.originX);
    const y = Math.round(this.metrics.originY);
    const w = Math.round(W * this.metrics.scale);
    const h = Math.round(H * this.metrics.scale);

    // Dithered desktop halo: the teal wallpaper peeking around the window.
    ditherFill(g, x - 12, y - 12, w + 24, 8, DESK, DESK_DEEP, DITHER.check50, 4);
    ditherFill(g, x - 12, y + h + 4, w + 24, 8, DESK, DESK_DEEP, DITHER.check50, 4);
    ditherFill(g, x - 12, y - 4, 8, h + 8, DESK, DESK_DEEP, DITHER.check50, 4);
    ditherFill(g, x + w + 4, y - 4, 8, h + 8, DESK, DESK_DEEP, DITHER.check50, 4);

    hardShadow(g, x - 3, y - 3, w + 6, h + 6, 3);
    bevelRect(g, x - 3, y - 3, w + 6, h + 6, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    if (!this.world) return;
    const state = this.session.state;
    if (this.paintedSeed !== state.seed || this.paintedRevision !== state.terrainRevision) {
      this.paintedSeed = state.seed;
      this.paintedRevision = state.terrainRevision;
      this.paintTerrain();
    }
    this.drawWater();
    this.drawWeather();
    this.drawCrates();
    this.drawCats();
    this.drawWalkers();
    this.collectEvents();
    this.drawEffects();
    this.drawProjectiles();
    this.drawAim();
    this.drawText();
    this.drawPlate();
  }

  /** Static VGA sky: flat bands with dithered seams, a moon and stamped stars. */
  private drawSky(): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    const horizon = WL;
    pixelRect(g, 0, 0, W, horizon, SKY_TOP);

    const midStart = Math.round(horizon * 0.34);
    pixelRect(g, 0, midStart, W, horizon - midStart, SKY_MID);
    ditherFill(g, 0, midStart - 6, W, 6, SKY_TOP, SKY_MID, DITHER.check50, 4);

    const glow = Math.round(horizon * 0.3);
    pixelRect(g, 0, horizon - glow, W, glow, SKY_LOW);
    ditherFill(g, 0, horizon - glow - 6, W, 6, SKY_MID, SKY_LOW, DITHER.check50, 4);

    // Thin cloud bands, two dither rows each.
    for (let band = 0; band < 3; band += 1) {
      const y = midStart + 20 + band * 26;
      if (y + 10 > horizon - glow - 10) break;
      ditherFill(g, 0, y, W, 4, SKY_MID, SKY_TOP, DITHER.check25, 4);
      ditherFill(g, 0, y + 8, W, 4, SKY_MID, SKY_TOP, DITHER.check25, 4);
    }

    // Moon: a crescent made of two pixel ellipses.
    pixelEllipse(g, 764, 92, 18, 18, MIX.silverLight);
    pixelEllipse(g, 774, 84, 16, 16, SKY_TOP);
    pixelRect(g, 752, 96, 3, 3, VGA.silver);
    pixelRect(g, 757, 86, 2, 2, VGA.silver);

    // Stars, static and seeded so every run is identical.
    const random = mulberry32(0xca75);
    for (let i = 0; i < 48; i += 1) {
      const x = Math.floor(random() * W);
      const y = Math.floor(random() * (horizon - glow - 24));
      const size = random() < 0.2 ? 2 : 1;
      pixelRect(g, x, y, size, size, random() < 0.3 ? VGA.silver : VGA.white);
    }
  }

  private ensureTerrainTexture(): Phaser.Textures.CanvasTexture | null {
    const key = TERRAIN_TEXTURE;
    if (this.textures.exists(key)) {
      const existing = this.textures.get(key);
      if (existing instanceof Phaser.Textures.CanvasTexture) return existing;
    }
    return this.textures.createCanvas(key, W, H);
  }

  /**
   * Terrain painted into the canvas texture as VGA depth bands: bright rim,
   * theme top, dithered top/mid seam, mid, dithered mid/deep seam, deep.
   */
  private paintTerrain(): void {
    const texture = this.terrainTexture;
    if (!texture) return;
    const ctx = texture.getContext();
    if (!this.terrainData) this.terrainData = ctx.createImageData(W, H);
    const image = this.terrainData;
    const data = image.data;
    const state = this.session.state;
    const mask = state.terrain.mask;
    const tones = terrainTones(state.terrain.theme);

    for (let x = 0; x < W; x += 1) {
      let surface = H;
      for (let y = 0; y < H; y += 1) {
        if (mask[y * W + x] === 1) {
          surface = y;
          break;
        }
      }
      for (let y = 0; y < H; y += 1) {
        const offset = (y * W + x) * 4;
        if (mask[y * W + x] !== 1) {
          data[offset + 3] = 0;
          continue;
        }
        const depth = y - surface;
        const threshold = ((BAYER4[y & 3]?.[x & 3] ?? 0) + 0.5) / 16;
        let color: Rgb;
        if (depth < 2) color = tones.rim;
        else if (depth < 10) color = tones.top;
        else if (depth < 16) color = (depth - 10) / 6 > threshold ? tones.mid : tones.top;
        else if (depth < 34) color = tones.mid;
        else if (depth < 42) color = (depth - 34) / 8 > threshold ? tones.deep : tones.mid;
        else color = tones.deep;

        // Deterministic speckles keep the deep mass from reading flat.
        const speckle = (x * 31 + y * 17) % 53;
        if (speckle === 0 && depth > 18) color = tones.rim;
        else if (speckle === 7 && depth > 26) color = tones.mid;

        data[offset] = color.r;
        data[offset + 1] = color.g;
        data[offset + 2] = color.b;
        data[offset + 3] = 255;
      }
      // Bottom edge reads as a hard floor line.
      const bottom = (H - 1) * W + x;
      if (mask[bottom] === 1) {
        const offset = bottom * 4;
        data[offset] = 0;
        data[offset + 1] = 0;
        data[offset + 2] = 0;
        data[offset + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  /** Water as dithered VGA bands with stepped wave crests. */
  private drawWater(): void {
    const g = this.waterG;
    if (!g) return;
    g.clear();
    const top = WL;
    pixelRect(g, 0, top, W, H - top, WATER);
    pixelRect(g, 0, top + 16, W, H - top - 16, WATER_DEEP);
    ditherFill(g, 0, top + 10, W, 6, WATER, WATER_DEEP, DITHER.check50, 4);
    ditherFill(g, 0, top, W, 4, WATER, WATER_MID, DITHER.check25, 4);
    pixelRect(g, 0, top, W, 1, INK);
    pixelRect(g, 0, top + 1, W, 1, WATER_MID);

    const phase = Math.floor(this.clockMs / 110) % 32;
    for (let x = -32; x < W; x += 32) {
      const xx = x + phase;
      pixelRect(g, xx, top + 4, 8, 1, WATER_LIGHT);
      pixelRect(g, xx + 12, top + 4, 4, 1, WATER_MID);
      pixelRect(g, xx + 8, top + 10, 10, 1, WATER_MID);
      pixelRect(g, xx + 24, top + 10, 5, 1, WATER_LIGHT);
      pixelRect(g, xx + 4, top + 22, 6, 1, WATER_MID);
      pixelRect(g, xx + 18, top + 22, 3, 1, VGA.navy);
    }
  }

  /** Weather in stamped pixels, never translucent streaks. */
  private drawWeather(): void {
    const g = this.weatherG;
    if (!g) return;
    g.clear();
    const weather = this.session.state.weather;
    if (weather === "rain") {
      const step = Math.floor(this.clockMs / 90);
      for (let i = 0; i < 44; i += 1) {
        const x = wrap(i * 37 + step * 2, W);
        const y = wrap(i * 53 + step * 4, WL);
        pixelLine(g, x, y, x - 3, y + 8, i % 3 === 0 ? VGA.silver : MIX.inkMuted, 1);
      }
    } else if (weather === "snow") {
      const step = Math.floor(this.clockMs / 120);
      for (let i = 0; i < 38; i += 1) {
        const x = wrap(i * 43 + Math.floor(Math.sin(step / 8 + i) * 16) + step * 2, W);
        const y = wrap(i * 67 + step * 2, WL);
        pixelRect(g, x, y, i % 4 === 0 ? 3 : 2, 2, i % 3 === 0 ? VGA.white : MIX.silverLight);
      }
    }
  }

  /** Supply crates as beveled OS-floppy boxes with stamped glyphs. */
  private drawCrates(): void {
    const g = this.crateG;
    if (!g) return;
    g.clear();
    for (const crate of this.session.state.crates) {
      const x = Math.round(crate.x);
      const y = Math.round(crate.y);
      if (crate.vy > 0.4) {
        for (let i = 1; i <= 3; i += 1) {
          pixelRect(g, x - 4 - (i % 2) * 2, y + 8 + i * 3, 2, 2, MIX.inkMuted);
        }
      }
      hardShadow(g, x - 8, y - 8, 16, 16, 2);
      bevelRect(g, x - 8, y - 8, 16, 16, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const inner = crate.kind === "h" ? VGA.green : crate.kind === "a" ? MIX.deepOlive : VGA.navy;
      pixelRect(g, x - 6, y - 6, 12, 12, inner);
      stampSprite(g, CRATE_ICONS[crate.kind] ?? CRATE_ICONS.h!, { X: VGA.white }, x, y, 2);
    }
  }

  /** Cats as 2x stamped sprites with team skins, bevel light and sunken HP wells. */
  private drawCats(): void {
    const g = this.catG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    state.cats.forEach((cat, index) => {
      if (!cat.alive) return;
      const skin = TEAM_SKINS[cat.team] ?? TEAM_SKINS[0]!;
      const palette = CAT_PALETTES[cat.team] ?? CAT_PALETTES[0]!;
      const x = Math.round(cat.x);
      const y = Math.round(cat.y);

      // Contact shadow, then a tail on the side opposite the facing.
      pixelEllipse(g, x, y + 1, 10, 2, MIX.deepGray);
      const back = -cat.dir;
      pixelRect(g, x + back * 13, y - 6, 2, 6, skin.dark);
      pixelRect(g, x + back * 15, y - 11, 2, 6, skin.base);

      stampSprite(g, CAT_ROWS, palette, x, y - 13, 2);

      // Pupils look toward the aim; whiskers poke past the muzzle.
      pixelRect(g, x - 7 + cat.dir * 2, y - 17, 1, 1, VGA.white);
      pixelRect(g, x + 5 + cat.dir * 2, y - 17, 1, 1, VGA.white);
      pixelRect(g, x - 18, y - 14, 5, 1, MIX.silverLight);
      pixelRect(g, x + 13, y - 14, 5, 1, MIX.silverLight);

      // Status marks, stepped and colour-coded.
      const blink = Math.floor(this.clockMs / 160) % 2 === 0;
      if (cat.status.frozen > 0) {
        pixelRect(g, x - 20, y - 28, 7, 2, VGA.cyan);
        pixelRect(g, x - 18, y - 30, 2, 7, VGA.cyan);
      }
      if (cat.status.burning > 0 && blink) {
        pixelRect(g, x + 7, y - 28, 2, 5, VGA.red);
        pixelRect(g, x + 9, y - 31, 2, 4, VGA.yellow);
      }
      if (cat.status.poisoned > 0) {
        pixelRect(g, x + 9, y - 24, 3, 3, VGA.green);
        pixelRect(g, x + 7, y - 21, 2, 2, VGA.lime);
      }

      // HP: sunken black well with a segmented meter.
      const ratio = clamp(cat.hp / (cat.maxHp || 100), 0, 1);
      const bx = x - 14;
      const by = y - 38;
      wellRect(g, bx, by, 28, 6, INK, { light: MIX.silverLight, dark: CHROME_DARK, thickness: 1 });
      const meter = ratio > 0.5 ? VGA.lime : ratio > 0.25 ? VGA.yellow : VGA.red;
      const filled = Math.round(ratio * 8);
      for (let segment = 0; segment < filled; segment += 1) {
        pixelRect(g, bx + 2 + segment * 3, by + 2, 2, 2, meter);
      }

      // Marker over the cat whose turn it is, bobbing on a stepped sine.
      if (index === state.cur && state.phase !== "over") {
        const bob = Math.floor((Math.sin(this.clockMs / 220) + 1) * 1.5) * 2;
        const ay = by - 10 - bob;
        fillPolygon(g, [[x - 6, ay], [x + 6, ay], [x, ay + 6]], INK);
        fillPolygon(g, [[x - 4, ay + 1], [x + 4, ay + 1], [x, ay + 5]], VGA.white);
      }
    });
  }

  /** Mines, animals and civilians as stamped sprites with per-type palettes. */
  private drawWalkers(): void {
    const g = this.walkerG;
    if (!g) return;
    g.clear();
    const blink = Math.floor(this.clockMs / 180) % 2 === 0;
    for (const walker of this.session.state.walkers) {
      const x = Math.round(walker.x);
      const y = Math.round(walker.y);
      if (walker.type === "mine_placed") {
        pixelEllipse(g, x, y, 6, 4, INK);
        pixelEllipse(g, x, y - 1, 4, 3, walker.armed ? VGA.red : MIX.inkMuted);
        pixelRect(g, x - 7, y - 1, 2, 2, MIX.inkMuted);
        pixelRect(g, x + 6, y - 1, 2, 2, MIX.inkMuted);
        pixelRect(g, x - 1, y - 6, 2, 2, blink ? VGA.yellow : VGA.maroon);
        continue;
      }
      if (walker.type === "mole") {
        pixelEllipse(g, x, y, 8, 3, MIX.deepOlive);
        pixelEllipse(g, x, y - 3, 4, 4, MIX.brownLight);
        pixelRect(g, x - 2, y - 4, 2, 2, VGA.maroon);
        pixelRect(g, x + 1, y - 4, 2, 2, VGA.maroon);
        continue;
      }

      let rows: readonly string[] = BEAST_ROWS;
      let palette: Record<string, number>;
      if (walker.type === "cow") {
        palette = { o: INK, b: VGA.white, l: MIX.silverLight, d: MIX.inkMuted, h: MIX.brown };
      } else if (walker.type === "skunk") {
        palette = { o: INK, b: VGA.black, l: MIX.deepGray, d: INK, h: VGA.white };
        pixelRect(g, x - 1, y - 16, 2, 10, VGA.white);
      } else if (walker.type === "sheep" || walker.type === "super_sheep") {
        palette = { o: INK, b: VGA.white, l: MIX.silverLight, d: MIX.inkMuted, h: VGA.black };
        if (walker.type === "super_sheep") pixelRect(g, x - 4, y - 14, 8, 2, VGA.red);
      } else if (walker.type === "granny") {
        rows = PERSON_ROWS;
        palette = { o: INK, B: VGA.purple, L: VGA.magenta, H: VGA.white, F: MIX.brownLight };
      } else if (walker.type === "salvation") {
        rows = PERSON_ROWS;
        palette = { o: INK, B: VGA.olive, L: VGA.yellow, H: VGA.white, F: MIX.brownLight };
      } else {
        palette = { o: INK, b: VGA.silver, l: VGA.white, d: MIX.inkMuted, h: MIX.inkMuted };
      }

      const person = rows === PERSON_ROWS;
      stampSprite(g, rows, palette, x, y - (person ? 11 : 6), 2);
      if (!person) {
        const head = palette.h ?? VGA.white;
        const hx = x + walker.dir * 10;
        pixelRect(g, hx - 2, y - 12, 5, 5, head);
        pixelRect(g, hx - 2 + (walker.dir > 0 ? 3 : 0), y - 10, 2, 2, INK);
      }
    }
  }

  private collectEvents(): void {
    for (const event of this.session.state.events) {
      if (event.seq <= this.lastEventSeq) continue;
      this.lastEventSeq = event.seq;
      this.fx.push({ kind: event.kind, x: event.x, y: event.y, radius: event.radius ?? 12, born: this.clockMs });
    }
    if (this.fx.length > 24) this.fx.splice(0, this.fx.length - 24);
  }

  /** Explosions and hits as stepped pixel bursts that swap palette per step. */
  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const effect of this.fx) {
      const age = (this.clockMs - effect.born) / 500;
      if (age >= 1) continue;
      const step = Math.min(3, Math.floor(age * 4));
      const x = Math.round(effect.x);
      const y = Math.round(effect.y);
      const radius = Math.max(2, Math.round((effect.radius * (0.5 + step * 0.5)) / 2) * 2);

      if (effect.kind === "boom") {
        const ring = step === 0 ? VGA.white : step === 1 ? VGA.yellow : step === 2 ? MIX.brown : VGA.maroon;
        pixelEllipseOutline(g, x, y, radius, Math.max(1, radius - 2), ring, 2);
        if (step <= 1) {
          ditherEllipse(g, x, y, Math.max(1, radius - 3), Math.max(1, radius - 4), VGA.yellow, {
            cellX: 2,
            cellY: 2,
          });
        }
        if (step === 0) pixelRect(g, x - 2, y - 2, 4, 4, VGA.white);
      } else if (effect.kind === "splash") {
        const color = step < 2 ? VGA.cyan : MIX.deepTeal;
        pixelRect(g, x - radius, y, radius * 2, 1, color);
        pixelRect(g, x - radius + 3, y - 2, 6, 1, color);
        pixelRect(g, x + radius - 6, y - 3, 4, 1, color);
      } else if (effect.kind === "hit") {
        const color = step < 2 ? VGA.red : VGA.maroon;
        pixelRect(g, x - 1 - step, y, 2 + step * 2, 2, color);
        pixelRect(g, x, y - 1 - step, 2, 2 + step * 2, color);
      } else if (effect.kind === "pick") {
        const color = step < 2 ? VGA.lime : VGA.green;
        pixelRect(g, x - 1, y - 1 - step * 2, 2, 2, color);
        pixelRect(g, x - 1 - step * 2, y - 1, 2, 2, color);
        pixelRect(g, x + step * 2, y - 1, 2, 2, color);
      } else if (effect.kind === "melee") {
        const color = step < 2 ? VGA.white : VGA.silver;
        pixelRect(g, x - 4 - step * 2, y - 1, 3, 2, color);
        pixelRect(g, x + 2 + step * 2, y - 1, 3, 2, color);
      } else if (effect.kind === "jump") {
        pixelRect(g, x - 3, y - step, 2, 2, MIX.inkMuted);
        pixelRect(g, x + 2, y - step, 2, 2, MIX.silverLight);
      } else {
        pixelRect(g, x - 1, y - 1, 2, 2, step < 2 ? VGA.yellow : MIX.brown);
        if (step === 0) pixelRect(g, x - 3, y, 6, 1, VGA.white);
      }
    }
    this.fx = this.fx.filter((effect) => this.clockMs - effect.born < 500);
  }

  /** Projectiles as chunky pixel clusters with a stepped tail and fuse spark. */
  private drawProjectiles(): void {
    const g = this.projG;
    if (!g) return;
    g.clear();
    for (const projectile of this.session.state.projs) {
      const x = Math.round(projectile.x);
      const y = Math.round(projectile.y);
      const color = projectileColor(projectile.kind);
      const r = Math.max(1, Math.round(projectileRadius(projectile.kind) / 2));

      if (projectile.kind === "fire") {
        ditherEllipse(g, x, y, r + 3, r + 2, VGA.maroon, { cellX: 2, cellY: 2 });
        pixelEllipse(g, x, y, r, r, color);
        pixelRect(g, x - 1, y - 1, 2, 2, VGA.white);
        continue;
      }

      const tx = projectile.vx === 0 ? 0 : projectile.vx > 0 ? -1 : 1;
      const ty = projectile.vy === 0 ? 0 : projectile.vy > 0 ? -1 : 1;
      pixelRect(g, x + tx * (r + 2), y + ty * (r + 2), 2, 2, MIX.deepOlive);
      pixelRect(g, x + tx * (r + 4), y + ty * (r + 4), 1, 1, MIX.inkMuted);
      pixelEllipse(g, x, y, r, r, color);
      pixelRect(g, x - 1, y - 1, 2, 1, VGA.white);
      pixelRect(g, x, y + 1, 2, 1, MIX.deepMaroon);
      if ((projectile.kind === "mine" || projectile.kind === "dynamite") && Math.floor(this.clockMs / 180) % 2 === 0) {
        pixelRect(g, x - 1, y - r - 3, 2, 2, VGA.yellow);
      }
    }
  }

  /** Aim guide: stepped dots, an air crosshair and a beveled power well. */
  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (state.phase !== "aim") return;
    const cat = state.cats[state.cur];
    if (!cat) return;

    if (airSelected(state)) {
      const x = Math.round(state.airX);
      for (let y = 0; y < WL; y += 10) pixelRect(g, x, y, 1, 5, MIX.inkMuted);
      const cy = Math.round(WL / 2);
      pixelRect(g, x - 13, cy, 9, 1, VGA.yellow);
      pixelRect(g, x + 5, cy, 9, 1, VGA.yellow);
      pixelRect(g, x, cy - 13, 1, 9, VGA.yellow);
      pixelRect(g, x, cy + 5, 1, 9, VGA.yellow);
      if (Math.floor(this.clockMs / 200) % 2 === 0) pixelRect(g, x - 2, cy - 2, 4, 4, VGA.white);
      else pixelRect(g, x - 1, cy - 1, 2, 2, VGA.yellow);
      return;
    }

    const points = previewTrajectory(state, 64);
    points.forEach((point, index) => {
      if (index % 3 !== 0) return;
      const color = index < 18 ? AIM : index < 36 ? VGA.silver : MIX.inkMuted;
      pixelRect(g, Math.round(point.x), Math.round(point.y), 2, 2, color);
    });

    // Power meter, clamped away from the top HUD plates.
    const fraction = state.power / 100;
    const meterW = 96;
    const meterH = 12;
    const mx = Math.round(cat.x - meterW / 2);
    const my = Math.max(48, Math.round(cat.y - 72));
    hardShadow(g, mx, my, meterW, meterH, 2);
    bevelRect(g, mx, my, meterW, meterH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, mx + 4, my + 4, meterW - 8, meterH - 8, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const segments = 11;
    for (let i = 0; i < segments; i += 1) {
      if ((i + 0.5) / segments > fraction) continue;
      const color = fraction > 0.75 ? VGA.red : fraction > 0.45 ? VGA.yellow : VGA.lime;
      pixelRect(g, mx + 5 + i * 8, my + 5, 6, 2, color);
    }
  }

  private drawText(): void {
    const state = this.session.state;
    const banner = this.bannerText;
    if (banner) {
      this.bannerShown = state.bannerTime > 0 && state.banner.length > 0;
      banner.setText(this.bannerShown ? state.banner : "").setVisible(this.bannerShown);
    }
    this.windText?.setText(`WIND ${windLabel(state.wind)}`);
  }

  /** Top HUD plates: team swatch, wind well and the banner title plate. */
  private drawPlate(): void {
    const g = this.plateG;
    if (!g) return;
    g.clear();
    const state = this.session.state;

    bevelRect(g, 12, 12, 24, 24, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, 15, 15, 18, 18, INK, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
    const skin = TEAM_SKINS[state.turnTeam] ?? TEAM_SKINS[0]!;
    pixelRect(g, 19, 19, 10, 10, skin.base);
    pixelRect(g, 19, 19, 10, 2, skin.light);
    pixelRect(g, 19, 27, 10, 2, skin.dark);

    const windW = 112;
    const windX = W - 12 - windW;
    bevelRect(g, windX, 12, windW, 22, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, windX + 3, 15, windW - 6, 16, INK, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });

    if (!this.bannerShown) return;
    const textW = this.bannerText && Number.isFinite(this.bannerText.width) ? Math.ceil(this.bannerText.width) : 320;
    const width = Math.min(W - 220, Math.max(140, textW + 24));
    const x = Math.round(W / 2 - width / 2);
    hardShadow(g, x, 8, width, 34, 2);
    bevelRect(g, x, 8, width, 34, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 3, 11, width - 6, 28, VGA.navy);
    pixelRect(g, x + 3, 11, width - 6, 1, MIX.deepNavy);
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const weapon = WEAPONS[state.weapon];
    this.shell.setChip("level", session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("hp", `${teamHp(state, 0)} / ${teamHp(state, 1)}`);
    this.shell.setChip("alive", `${state.cats.filter((cat) => cat.team === 0 && cat.alive).length} / ${state.cats.filter((cat) => cat.team === 1 && cat.alive).length}`);
    this.shell.setChip("time", state.phase === "aim" ? String(Math.ceil(state.timer)) : "\u00b7");
    this.shell.setChip("wind", windLabel(state.wind));
    this.shell.setChip("weapon", weapon ? `${weapon.icon} ${weapon.name}` : "-");
    this.shell.setChip(
      "mission",
      state.mission ? `${state.mission.name} \u00b7 ${Math.max(1, state.mission.turnsLeft + 1)}` : "Endless",
    );
    this.shell.setChip("best", String(session.bestLevel));
  }

  /* ------------------------------- dialogs ------------------------------- */

  /** Opens the arsenal dialog: Tab key, pad button and the in-game button. */
  openWeapons(): void {
    if (this.frozen()) return;
    this.resetCharge();
    const state = this.session.state;
    const team = state.turnTeam;
    const grid = h("div", { class: "shell-cheats" });
    WEAPONS.forEach((weapon, index) => {
      const ammo = state.ammo[team === 0 ? 0 : 1][index] ?? 0;
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${weapon.icon} ${weapon.name} ${ammo < 0 ? "\u221e" : `\u00d7${ammo}`}`,
      );
      button.addEventListener("click", () => {
        this.session.setWeapon(index);
        this.shell.hideDialog("weapons");
        this.updateHud();
      });
      grid.append(button);
    });
    this.shell.showDialog("weapons", {
      title: `Weapons \u00b7 ${TEAMS[team]?.name ?? "Team"} \u00b7 ${WEAPONS.length} weapons \u00b7 line ${WEAPONS[state.weapon]?.line ?? 1}/12`,
      wide: true,
      body: grid,
      actions: [{ label: "Close" }],
    });
  }

  private queueResult(result: CatsWarsResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.state.phase === "over") this.showResult(result);
    });
  }

  private showResult(result: CatsWarsResult): void {
    this.closeDialogs();
    const lines: string[] = [
      `${result.endless ? `Endless ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.reason,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
    } else {
      lines.push(`Turns left ${result.turnsLeft}. Retry the same level.`);
    }

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.won ? "Level clear!" : "Defeat",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
