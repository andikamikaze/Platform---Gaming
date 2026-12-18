/*
 * Phaser view for Farming. All rules live in logic.ts/session.ts; this file
 * draws the farm as a drafting table - a dithered field, sunken plot wells,
 * stamped crops, a raised tool bar at the edge - and turns pointer, keyboard
 * and touch-pad input into tool actions.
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
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  CROPS,
  SIM_MS,
  TOOL_IDS,
  USE_REACH,
  WORLD_H,
  WORLD_W,
  clamp,
  cropStage,
  frontTile,
  inBounds,
  mulberry32,
  type CropId,
  type FarmPlot,
  type MoveInput,
  type ToolId,
} from "./logic";
import { FarmSession, type FarmResultInfo } from "./session";

const TILE = 36;
const C = cartridge("farming");

/*
 * OS 9x chrome. Text always sits on paper wells; status colour is carried by
 * filled marks, never by tinted text.
 */
const PAPER = VGA.white;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;

/* Farm palette: VGA meadow, pond, path and soil steps. */
const GRASS_DEEP = MIX.deepGreen;
const WATER = VGA.blue;
const WATER_LIGHT = VGA.cyan;
const WATER_DEEP = MIX.deepTeal;
const DIRT = MIX.brownLight;
const DIRT_DOT = MIX.brown;
const FLOWER = VGA.white;
const FLOWER_CENTER = VGA.yellow;
const SOIL_DRY = MIX.brown;
const SOIL_WET = MIX.deepMaroon;

/* Seasons are four discrete palette steps of the same field, never alpha. */
const FIELD_STEPS: ReadonlyArray<readonly [number, number]> = [
  [C.field, C.fieldDeep],
  [C.field, VGA.olive],
  [VGA.olive, C.surfaceDeep],
  [C.surfaceDeep, C.fieldDeep],
];

const TOOL_COLORS: Record<ToolId, number> = {
  hoe: MIX.brownLight,
  seed: VGA.green,
  can: VGA.cyan,
  hand: VGA.yellow,
};

const TOOL_NAMES: Record<ToolId, string> = {
  hoe: "Hoe",
  seed: "Seed",
  can: "Water",
  hand: "Harvest",
};

/* Fixed UI metrics on the 2px grid. */
const MARGIN = 10;
const TOOL_KEY = 24;
const TOOL_GAP = 4;
const TOOL_PAD = 4;
const TOOLBAR_W = TOOL_IDS.length * TOOL_KEY + (TOOL_IDS.length - 1) * TOOL_GAP + TOOL_PAD * 2;
const TOOLBAR_H = TOOL_KEY + TOOL_PAD * 2;
const SEASON_SEGMENTS = 8;
const SEASON_SEG_W = 5;
const SEASON_SEG_H = 6;
const SEASON_W = SEASON_SEGMENTS * (SEASON_SEG_W + 1) - 1;

/* Stamped pixel art: character grids with a palette per prop. */
const TREE_ART = [
  "....GGGG....",
  "...GGGGGG...",
  "..GGgGGGGg..",
  ".GGgGGGGgGG.",
  ".GGGGgGGGGG.",
  "GGgGGGGGgGGG",
  "GGGGGgGGGGGG",
  ".GGgGGGGGgG.",
  "..GGGGgGGG..",
  "...GGGGGG...",
  "....BBBB....",
  "....BBBB....",
  "....BBBB....",
  ".....BB.....",
] as const;
const TREE_PALETTE = { G: VGA.green, g: MIX.deepGreen, B: MIX.brown };

const ROCK_ART = ["..SSSS..", ".SssSSS.", "SSssSSSS", "SsSSSSsS", ".ssssss."] as const;
const ROCK_PALETTE = { S: VGA.silver, s: VGA.gray };

const BIN_ART = [
  "BBBBBBBBBB",
  "BLLLLLLLLB",
  "BLBBBBBBLB",
  "BLBYYYYBLB",
  "BLBYBBYBLB",
  "BLBYYYYBLB",
  "BLBBBBBBLB",
  "BLLLLLLLLB",
  "BBBBBBBBBB",
] as const;
const BIN_PALETTE = { B: MIX.brown, L: MIX.brownLight, Y: VGA.yellow };

const PLAYER_ART = [
  "...HH...",
  "..HHHH..",
  "..FFFF..",
  ".FFFFFF.",
  ".FDFFDF.",
  ".FFFFFF.",
  "..SSSS..",
  ".SSSSSS.",
  ".SSSSSS.",
  "..S..S..",
  "..K..K..",
] as const;
const PLAYER_PALETTE = { H: VGA.yellow, F: MIX.brownLight, D: VGA.black, S: VGA.blue, K: MIX.deepNavy };

const SEED_ART = ["w.w", ".w."] as const;
const SPROUT_ART = ["..l..", "l.l.l", ".lll.", "..s..", "..s.."] as const;
const LEAF_ART = [".l...l.", "lll.lll", ".lllll.", "..lll..", "...s...", "...s..."] as const;
const WITHERED_ART = ["..x..", "x.x.x", ".x.x.", "..x..", "..x.."] as const;
const CARROT_ART = ["..l.l..", ".lllll.", "..ccc..", "..ccc..", "...c...", "...c..."] as const;
const TOMATO_ART = ["..ggg..", ".g.rrr.", ".rrrrr.", ".rrrrr.", "..rrr..", "...g..."] as const;
const PUMPKIN_ART = ["...g...", ".ppppp.", "ppppppp", "ppppppp", "ppppppp", ".ppppp."] as const;

export interface FarmSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  r: number;
}

function hash2(x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663)) >>> 0;
}

function fieldPair(stage: number): readonly [number, number] {
  return FIELD_STEPS[clamp(stage, 0, FIELD_STEPS.length - 1)] ?? [C.field, C.fieldDeep];
}

function cropPalette(crop: CropId): Record<string, number> {
  const tint = snapToPalette(CROPS[crop].color);
  return { l: VGA.lime, s: MIX.deepGreen, g: MIX.deepGreen, x: VGA.gray, c: tint, r: tint, p: tint };
}

/** Phaser view for Farming; rules and campaign state live elsewhere. */
export class FarmScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FarmSceneHooks;
  private readonly session: FarmSession;

  private field: Phaser.GameObjects.TileSprite | null = null;
  private baseGfx!: Phaser.GameObjects.Graphics;
  private propGfx!: Phaser.GameObjects.Graphics;
  private dynGfx!: Phaser.GameObjects.Graphics;
  private uiGfx!: Phaser.GameObjects.Graphics;
  private playerLabel!: Phaser.GameObjects.Text;
  private caption!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;

  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};

  private acc = 0;
  private particles: Particle[] = [];
  private hover: [number, number] | null = null;
  private disp = { x: 0, y: 0, init: false };
  private camInit = false;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private toastTone: number = INK_MUTED;
  private hudSignature = "";
  private hintSignature = "";
  private uiSignature = "";
  private seasonStageValue = -1;
  private visualRng = mulberry32(0x5eed);

  constructor(shell: GameShell, hooks: FarmSceneHooks) {
    super("farming");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FarmSession({
      onHud: () => this.updateHud(),
      onResult: (info) => this.handleResult(info),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.deepTeal);
    this.field = this.add
      .tileSprite(
        0,
        0,
        WORLD_W * TILE,
        WORLD_H * TILE,
        patternTexture(this, this.fieldKey(0), ...fieldPair(0), DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.baseGfx = this.add.graphics().setDepth(0);
    this.propGfx = this.add.graphics().setDepth(1);
    this.dynGfx = this.add.graphics().setDepth(2);
    this.uiGfx = this.add.graphics().setScrollFactor(0).setDepth(49);
    this.playerLabel = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        backgroundColor: hex(PAPER),
        padding: { left: 2, right: 2, top: 1, bottom: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(3);
    this.caption = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setScrollFactor(0)
      .setDepth(50);
    this.hintText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setScrollFactor(0)
      .setDepth(50)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(51)
      .setVisible(false);

    const keyboard = this.input.keyboard;
    this.cursors = keyboard?.createCursorKeys() ?? null;
    this.keys = (keyboard?.addKeys("W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>) ?? {};

    this.bindInput();
    this.rebuildLevel();
    this.layoutUi();
    this.scale.on("resize", this.layoutUi, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const dt = Math.min(100, delta);
    this.acc += dt;
    while (this.acc >= SIM_MS) {
      this.session.tick(SIM_MS, this.moveInput());
      this.acc -= SIM_MS;
    }
    for (const message of this.session.drainMessages()) {
      this.toast(message.text, 1900, message.color);
    }
    this.updateDisp(dt);
    this.updateParticles(dt);
    this.redrawDynamic();
    this.syncCamera(dt);
    this.updateHud();
    this.updateHint();
    this.syncSeason();
    this.drawUi();
    this.consumePad();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildLevel();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    if (this.session.state.result?.win) this.session.next();
    else this.session.restart();
    this.rebuildLevel();
  }

  changeLevel(direction: number): void {
    this.shell.hideDialog("result");
    if (direction < 0) this.session.prev();
    else this.session.next();
    this.rebuildLevel();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuildLevel();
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

  runCheat(id: Parameters<FarmSession["applyCheat"]>[0]): void {
    this.session.applyCheat(id);
    this.updateHud();
  }

  cheatFlags(): { water: boolean; speed: boolean; freeze: boolean } {
    return { ...this.session.state.cheats };
  }

  showHint(): void {
    const hint = this.session.hint();
    this.toast(hint || "Nothing in reach - walk closer to a plot, the pond or the bin.");
  }

  openHelp(): void {
    this.hooks.onHelp();
  }

  openCheats(): void {
    this.hooks.onCheats();
  }

  private onShutdown(): void {
    this.scale.off("resize", this.layoutUi, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("gameout", this.onPointerLeave, this);
    this.input.keyboard?.removeAllListeners();
    this.toastTimer?.remove();
    this.toastTimer = null;
  }

  private rebuildLevel(): void {
    this.acc = 0;
    this.particles = [];
    this.hover = null;
    this.hudSignature = "";
    this.hintSignature = "";
    this.uiSignature = "";
    this.camInit = false;
    this.seasonStageValue = -1;
    const player = this.session.state.player;
    this.disp = { x: player.x, y: player.y, init: true };
    this.playerLabel.setText(player.name);
    this.baseGfx.clear();
    this.propGfx.clear();
    this.dynGfx.clear();
    this.drawBase();
    this.drawProps();
    this.updateCaption();
    this.updateHud();
    this.updateHint();
    this.syncSeason();
    this.redrawDynamic();
    this.syncCamera(0, true);
    this.toast(this.session.level.note || this.session.level.name, 2600);
  }

  private updateCaption(): void {
    const level = this.session.level;
    this.caption.setText(`${this.session.levelLabel} · ${level.name}`);
  }

  private layoutUi(): void {
    const width = this.scale.width;
    this.caption.setWordWrapWidth(Math.max(120, width - MARGIN * 2 - SEASON_W - 14), true);
    this.hintText.setWordWrapWidth(Math.max(120, width - MARGIN * 2 - TOOLBAR_W - 10), true);
    this.toastText.setWordWrapWidth(Math.max(120, width - MARGIN * 2 - 24), true);
    this.uiSignature = "";
    this.drawUi(true);
  }

  /* -------------------------------- drawing -------------------------------- */

  private fieldKey(stage: number): string {
    return `farming-field-${stage}`;
  }

  private seasonStage(): number {
    const state = this.session.state;
    const ratio = state.seasonMs > 0 ? clamp(state.remain / state.seasonMs, 0, 1) : 0;
    if (ratio > 0.75) return 0;
    if (ratio > 0.5) return 1;
    if (ratio > 0.25) return 2;
    return 3;
  }

  /** Swaps the cached field texture when the season crosses a palette step. */
  private syncSeason(): void {
    const stage = this.seasonStage();
    if (stage === this.seasonStageValue) return;
    this.seasonStageValue = stage;
    const [base, alt] = fieldPair(stage);
    this.field?.setTexture(patternTexture(this, this.fieldKey(stage), base, alt, DITHER.check50, 2));
    this.drawUi(true);
  }

  private drawBase(): void {
    const g = this.baseGfx;
    const tiles = this.session.state.tiles;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let x = 0; x < WORLD_W; x += 1) {
        const px = x * TILE;
        const py = y * TILE;
        const h = hash2(x, y);
        const tile = tiles[y * WORLD_W + x] ?? "G";
        if (tile === "F") {
          const fx = px + 6 + (h % 3) * 7;
          const fy = py + 8 + ((h >>> 3) % 3) * 7;
          pixelRect(g, fx + 2, fy - 2, 2, 8, GRASS_DEEP);
          pixelRect(g, fx, fy, 6, 2, FLOWER);
          pixelRect(g, fx + 2, fy - 2, 2, 6, FLOWER);
          pixelRect(g, fx + 2, fy, 2, 2, FLOWER_CENTER);
          pixelRect(g, fx + 13, fy + 9, 4, 2, FLOWER);
          pixelRect(g, fx + 14, fy + 8, 2, 4, FLOWER);
        } else if (tile === "D") {
          pixelRect(g, px, py, TILE, TILE, DIRT);
          for (let dot = 0; dot < 3; dot += 1) {
            const dx = px + 4 + ((h >>> (dot * 3)) % 26);
            const dy = py + 5 + ((h >>> (dot * 4 + 2)) % 24);
            pixelRect(g, dx, dy, 2, 2, DIRT_DOT);
          }
        } else if (tile === "W") {
          pixelRect(g, px, py, TILE, TILE, WATER);
          ditherFill(g, px, py + 10, TILE, 4, WATER, WATER_LIGHT, DITHER.check25, 2);
          pixelLine(g, px + 6, py + 22, px + 16, py + 22, WATER_LIGHT, 1);
          pixelLine(g, px + 20, py + 27, px + 30, py + 27, WATER_LIGHT, 1);
          if (!this.isWater(x, y - 1)) pixelRect(g, px, py, TILE, 2, WATER_DEEP);
          if (!this.isWater(x, y + 1)) pixelRect(g, px, py + TILE - 2, TILE, 2, WATER_DEEP);
          if (!this.isWater(x - 1, y)) pixelRect(g, px, py, 2, TILE, WATER_DEEP);
          if (!this.isWater(x + 1, y)) pixelRect(g, px + TILE - 2, py, 2, TILE, WATER_DEEP);
        } else if (tile === "G" && h % 7 === 0) {
          const tx = px + 8 + (h % 16);
          const ty = py + 8 + ((h >>> 5) % 16);
          pixelRect(g, tx, ty, 2, 5, GRASS_DEEP);
          pixelRect(g, tx - 3, ty + 2, 2, 3, GRASS_DEEP);
          pixelRect(g, tx + 3, ty + 1, 2, 4, GRASS_DEEP);
        }
      }
    }
  }

  private isWater(x: number, y: number): boolean {
    if (!inBounds(x, y)) return false;
    return (this.session.state.tiles[y * WORLD_W + x] ?? "G") === "W";
  }

  private drawProps(): void {
    const g = this.propGfx;
    const state = this.session.state;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let x = 0; x < WORLD_W; x += 1) {
        const tile = state.tiles[y * WORLD_W + x] ?? "G";
        const px = x * TILE;
        const py = y * TILE;
        if (tile === "T") this.drawTree(g, px, py);
        else if (tile === "R") this.drawRock(g, px, py);
        else if (tile === "B") this.drawBin(g, px, py);
        else if (tile === "H" && x === state.house[0] && y === state.house[1]) this.drawHouse(g, px, py);
      }
    }
  }

  private drawTree(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    pixelEllipse(g, px + TILE / 2, py + TILE - 8, 12, 4, GRASS_DEEP);
    stampSprite(g, TREE_ART, TREE_PALETTE, px + TILE / 2, py + TILE / 2 + 2, 2);
  }

  private drawRock(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    pixelEllipse(g, px + TILE / 2, py + TILE - 10, 11, 4, GRASS_DEEP);
    stampSprite(g, ROCK_ART, ROCK_PALETTE, px + TILE / 2, py + TILE / 2 + 2, 3);
  }

  private drawBin(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    pixelEllipse(g, px + TILE / 2, py + TILE - 8, 13, 4, GRASS_DEEP);
    stampSprite(g, BIN_ART, BIN_PALETTE, px + TILE / 2, py + TILE / 2, 3);
  }

  private drawHouse(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const w = TILE * 2;
    const h = TILE * 2;
    const wallTop = py + Math.round(h * 0.44);
    pixelEllipse(g, px + w / 2, py + h - 5, Math.round(w * 0.42), 6, GRASS_DEEP);
    bevelRect(g, px + 6, wallTop, w - 12, h - Math.round(h * 0.44) - 4, {
      fill: MIX.brownLight,
      light: CHROME_LIGHT,
      dark: MIX.brown,
      thickness: 2,
    });
    fillPolygon(
      g,
      [
        [px + 2, wallTop + 2],
        [px + w - 2, wallTop + 2],
        [px + w / 2, py + 2],
      ] as const,
      MIX.deepMaroon,
    );
    fillPolygon(
      g,
      [
        [px + 6, wallTop],
        [px + w - 6, wallTop],
        [px + w / 2, py + 9],
      ] as const,
      VGA.maroon,
    );
    pixelLine(g, px + w / 2, py + 9, px + 7, wallTop - 1, VGA.red, 2);
    pixelRect(g, px + 4, wallTop, w - 8, 2, CHROME_LIGHT);
    wellRect(g, px + w / 2 - 8, py + h - 24, 16, 20, MIX.brown, {
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 1,
    });
    pixelRect(g, px + w / 2 + 3, py + h - 13, 2, 2, VGA.yellow);
    wellRect(g, px + 12, wallTop + 8, 12, 10, VGA.cyan, { light: CHROME_LIGHT, dark: INK, thickness: 1 });
    wellRect(g, px + w - 24, wallTop + 8, 12, 10, VGA.cyan, {
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 1,
    });
  }

  private redrawDynamic(): void {
    const g = this.dynGfx;
    g.clear();
    const state = this.session.state;
    const cam = this.cameras.main;
    const x0 = Math.max(0, Math.floor(cam.scrollX / TILE) - 1);
    const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.scrollX + cam.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.scrollY / TILE) - 1);
    const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.scrollY + cam.height) / TILE) + 1);

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if ((state.tiles[y * WORLD_W + x] ?? "G") !== "S") continue;
        const plot = state.plots[y * WORLD_W + x];
        const wet = Boolean(plot && plot.water > 0 && plot.st !== "withered");
        const px = x * TILE;
        const py = y * TILE;
        wellRect(g, px + 2, py + 2, TILE - 4, TILE - 4, wet ? SOIL_WET : SOIL_DRY, {
          light: MIX.brownLight,
          dark: INK,
          thickness: 2,
        });
        pixelLine(g, px + 6, py + Math.round(TILE * 0.4), px + TILE - 6, py + Math.round(TILE * 0.4), INK, 1);
        pixelLine(g, px + 6, py + Math.round(TILE * 0.65), px + TILE - 6, py + Math.round(TILE * 0.65), INK, 1);
        if (plot) this.drawCrop(g, plot, px, py);
      }
    }

    const target = this.hover ?? frontTile(state);
    const player = state.player;
    const near =
      Math.hypot(player.x - (target[0] + 0.5), player.y - (target[1] + 0.5)) <= USE_REACH;
    if (state.phase === "play" && near) {
      this.cornerBrackets(g, target[0] * TILE + 1, target[1] * TILE + 1, TILE - 2, TILE - 2, PAPER);
    }

    this.drawPlayer(g);
    for (const particle of this.particles) {
      const ratio = clamp(particle.life / particle.max, 0, 1);
      const size = ratio > 0.66 ? 6 : ratio > 0.33 ? 4 : 2;
      const color = ratio > 0.33 ? particle.color : CHROME_LIGHT;
      pixelRect(g, Math.round(particle.x * TILE - size / 2), Math.round(particle.y * TILE - size / 2), size, size, color);
    }

    this.playerLabel.setPosition(Math.round(this.disp.x * TILE), Math.round(this.disp.y * TILE) - 20);
  }

  private drawCrop(g: Phaser.GameObjects.Graphics, plot: FarmPlot, px: number, py: number): void {
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const stage = cropStage(plot);
    const crop = CROPS[plot.crop];
    const palette = cropPalette(plot.crop);

    if (stage === -1) {
      stampSprite(g, WITHERED_ART, { x: VGA.gray }, cx, cy, 2);
    } else if (stage === 0) {
      stampSprite(g, SEED_ART, { w: MIX.silverLight }, cx, cy + 2, 2);
    } else if (stage === 1) {
      stampSprite(g, SPROUT_ART, palette, cx, cy + 1, 2);
    } else if (stage === 2) {
      stampSprite(g, LEAF_ART, palette, cx, cy, 2);
    } else {
      const art = plot.crop === "carrot" ? CARROT_ART : plot.crop === "tomato" ? TOMATO_ART : PUMPKIN_ART;
      stampSprite(g, art, palette, cx, cy + 1, 3);
      this.cornerBrackets(g, px + 3, py + 3, TILE - 6, TILE - 6, VGA.yellow);
    }

    if (stage >= 0 && stage < 3) {
      const growthPct = clamp(plot.growth / crop.growMs, 0, 1);
      const waterPct = clamp(plot.water / crop.waterMs, 0, 1);
      const barW = TILE - 10;
      pixelRect(g, px + 5, py + 3, barW, 3, INK);
      pixelRect(g, px + 5, py + 3, Math.round(barW * growthPct), 3, VGA.lime);
      pixelRect(g, px + 5, py + TILE - 6, barW, 3, INK);
      pixelRect(g, px + 5, py + TILE - 6, Math.round(barW * waterPct), 3, plot.water > 0 ? WATER_LIGHT : VGA.red);
      if (plot.water <= 0) this.cornerBrackets(g, px + 2, py + 2, TILE - 4, TILE - 4, VGA.red);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics): void {
    const player = this.session.state.player;
    const px = Math.round(this.disp.x * TILE);
    const py = Math.round(this.disp.y * TILE);
    pixelEllipse(g, px, py + 10, 10, 4, GRASS_DEEP);
    stampSprite(g, PLAYER_ART, PLAYER_PALETTE, px, py, 2);
    const hx = px + player.dir[0] * 11;
    const hy = py - 2 + player.dir[1] * 9;
    pixelRect(g, hx - 1, hy - 1, 4, 4, TOOL_COLORS[this.session.tool]);
    pixelRect(g, hx, hy, 2, 2, PAPER);
  }

  /** Two-pixel corner ticks: readable focus without a rounded ring. */
  private cornerBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    const len = 6;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + w - len, y, len, t, color);
    pixelRect(g, x + w - t, y, t, len, color);
    pixelRect(g, x, y + h - t, len, t, color);
    pixelRect(g, x, y + h - len, t, len, color);
    pixelRect(g, x + w - len, y + h - t, len, t, color);
    pixelRect(g, x + w - t, y + h - len, t, len, color);
  }

  /* -------------------------------- fixed UI -------------------------------- */

  private drawUi(force = false): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const state = this.session.state;
    const ratio = state.seasonMs > 0 ? clamp(state.remain / state.seasonMs, 0, 1) : 0;
    const filled = Math.ceil(ratio * SEASON_SEGMENTS);
    const signature = [
      this.caption.text,
      this.hintText.text,
      this.toastText.text,
      this.session.tool,
      this.seasonStageValue,
      filled,
      width,
      height,
    ].join("|");
    if (!force && signature === this.uiSignature) return;
    this.uiSignature = signature;

    const g = this.uiGfx;
    g.clear();
    const bottom = height - MARGIN;

    // Caption well with the segmented season meter.
    const capX = MARGIN;
    const capY = MARGIN;
    const capW = Math.min(width - MARGIN * 2, Math.round(this.caption.width) + 12 + SEASON_W + 8);
    const capH = Math.round(this.caption.height) + 8;
    wellRect(g, capX, capY, capW, capH, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    this.caption.setPosition(capX + 6, capY + 4);
    const stripX = capX + capW - SEASON_W - 6;
    const stripY = capY + Math.floor((capH - SEASON_SEG_H) / 2);
    for (let index = 0; index < SEASON_SEGMENTS; index += 1) {
      const x = stripX + index * (SEASON_SEG_W + 1);
      pixelRect(g, x, stripY, SEASON_SEG_W, SEASON_SEG_H, INK);
      const tone =
        index < filled ? (ratio > 0.6 ? VGA.lime : ratio > 0.3 ? VGA.yellow : VGA.red) : MIX.silverLight;
      pixelRect(g, x + 1, stripY + 1, SEASON_SEG_W - 2, SEASON_SEG_H - 2, tone);
    }

    // Toast: raised paper box with a hard shadow and a status square.
    const toastY = capY + capH + 6;
    if (this.toastText.text) {
      const toastW = Math.round(this.toastText.width) + 16;
      const toastH = Math.round(this.toastText.height) + 8;
      const toastX = Math.round(width / 2 - toastW / 2);
      hardShadow(g, toastX, toastY, toastW, toastH, 2, INK);
      bevelRect(g, toastX, toastY, toastW, toastH, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, toastX + 4, toastY + 4, 4, toastH - 8, this.toastTone);
      this.toastText.setPosition(Math.round(width / 2), toastY + 4);
    }

    // Hint well, bottom-left.
    const hintH = Math.round(this.hintText.height) + 8;
    const hintY = bottom - hintH;
    if (this.hintText.text) {
      const hintW = Math.min(width - MARGIN * 2 - TOOLBAR_W - 10, Math.round(this.hintText.width) + 12);
      wellRect(g, MARGIN, hintY, hintW, hintH, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      this.hintText.setPosition(MARGIN + 6, hintY + 4);
    }

    // Raised tool bar at the edge: active key is a sunken well with an accent rule.
    const barX = width - MARGIN - TOOLBAR_W;
    const barY = bottom - TOOLBAR_H;
    hardShadow(g, barX, barY, TOOLBAR_W, TOOLBAR_H, 2, INK);
    bevelRect(g, barX, barY, TOOLBAR_W, TOOLBAR_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    TOOL_IDS.forEach((tool, index) => {
      const x = barX + TOOL_PAD + index * (TOOL_KEY + TOOL_GAP);
      const y = barY + TOOL_PAD;
      const active = tool === this.session.tool;
      if (active) {
        wellRect(g, x, y, TOOL_KEY, TOOL_KEY, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
      } else {
        bevelRect(g, x, y, TOOL_KEY, TOOL_KEY, {
          fill: CHROME,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
      }
      this.drawToolGlyph(g, tool, x, y, TOOL_COLORS[tool]);
      if (active) pixelRect(g, x + 4, y + TOOL_KEY - 4, TOOL_KEY - 8, 2, C.accent);
    });
  }

  private drawToolGlyph(
    g: Phaser.GameObjects.Graphics,
    tool: ToolId,
    x: number,
    y: number,
    color: number,
  ): void {
    const cx = x + Math.floor(TOOL_KEY / 2);
    const cy = y + Math.floor(TOOL_KEY / 2);
    if (tool === "hoe") {
      pixelLine(g, cx - 5, cy + 6, cx + 4, cy - 5, color, 2);
      pixelRect(g, cx + 2, cy - 8, 6, 4, VGA.silver);
      pixelRect(g, cx + 6, cy - 6, 4, 2, VGA.gray);
    } else if (tool === "seed") {
      pixelEllipse(g, cx, cy - 3, 3, 2, VGA.lime);
      pixelRect(g, cx - 2, cy - 2, 4, 6, color);
      pixelRect(g, cx - 5, cy + 4, 2, 2, MIX.brown);
      pixelRect(g, cx + 4, cy + 5, 2, 2, MIX.brown);
    } else if (tool === "can") {
      pixelRect(g, cx - 6, cy - 1, 10, 7, color);
      pixelRect(g, cx - 7, cy - 3, 4, 3, VGA.silver);
      pixelLine(g, cx + 4, cy - 3, cx + 8, cy - 7, color, 2);
      pixelRect(g, cx - 4, cy + 6, 6, 2, MIX.deepTeal);
    } else {
      pixelRect(g, cx - 5, cy - 1, 10, 7, color);
      pixelRect(g, cx - 5, cy - 6, 2, 6, color);
      pixelRect(g, cx - 2, cy - 7, 2, 7, color);
      pixelRect(g, cx + 1, cy - 7, 2, 7, color);
      pixelRect(g, cx + 4, cy - 6, 2, 6, color);
      pixelRect(g, cx - 5, cy + 5, 10, 2, MIX.brown);
    }
  }

  /* -------------------------------- effects -------------------------------- */

  private spawnPuff(x: number, y: number, color: number): void {
    for (let i = 0; i < 6; i += 1) {
      const angle = this.visualRng() * Math.PI * 2;
      const speed = 0.6 + this.visualRng() * 1.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        life: 450,
        max: 450,
        color,
        r: 0.05 + this.visualRng() * 0.05,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      if (!particle) continue;
      particle.life -= dt;
      particle.x += (particle.vx * dt) / 1000;
      particle.y += (particle.vy * dt) / 1000;
      if (particle.life <= 0) this.particles.splice(i, 1);
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x * TILE, y * TILE, text, {
        ...pixelTextStyle(12, hex(snapToPalette(color)), { bold: true }),
        backgroundColor: hex(PAPER),
        padding: { left: 2, right: 2, top: 1, bottom: 1 },
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.tweens.add({
      targets: label,
      y: label.y - 26,
      duration: 900,
      ease: "Linear",
      onComplete: () => label.destroy(),
    });
  }

  private toast(text: string, ms = 1900, color = hex(INK)): void {
    this.toastTimer?.remove();
    this.toastTimer = null;
    this.toastTone = snapToPalette(color);
    this.toastText.setText(text).setVisible(true);
    this.drawUi(true);
    this.toastTimer = this.time.delayedCall(ms, () => {
      this.toastTimer = null;
      this.toastText.setText("").setVisible(false);
      this.drawUi(true);
    });
  }

  private updateDisp(dt: number): void {
    const target = this.session.state.player;
    const disp = this.disp;
    if (!disp.init) {
      disp.x = target.x;
      disp.y = target.y;
      disp.init = true;
      return;
    }
    const distance = Math.hypot(target.x - disp.x, target.y - disp.y);
    if (distance > 3) {
      disp.x = target.x;
      disp.y = target.y;
      return;
    }
    const k = 1 - Math.exp((-18 * dt) / 1000);
    disp.x += (target.x - disp.x) * k;
    disp.y += (target.y - disp.y) * k;
  }

  /* -------------------------------- camera -------------------------------- */

  private syncCamera(dtMs: number, snap = false): void {
    const viewW = this.scale.width;
    const viewH = this.scale.height;
    const worldW = WORLD_W * TILE;
    const worldH = WORLD_H * TILE;
    const px = this.disp.x * TILE;
    const py = this.disp.y * TILE;
    const targetX = worldW <= viewW ? (worldW - viewW) / 2 : clamp(px - viewW / 2, 0, worldW - viewW);
    const targetY = worldH <= viewH ? (worldH - viewH) / 2 : clamp(py - viewH / 2, 0, worldH - viewH);
    const cam = this.cameras.main;
    if (snap || !this.camInit) {
      cam.scrollX = targetX;
      cam.scrollY = targetY;
      this.camInit = true;
      return;
    }
    const k = 1 - Math.exp((-10 * dtMs) / 1000);
    cam.scrollX += (targetX - cam.scrollX) * k;
    cam.scrollY += (targetY - cam.scrollY) * k;
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("gameout", this.onPointerLeave, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("TAB,SPACE,UP,DOWN,LEFT,RIGHT");
  }

  private guardInput(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.state.result !== null;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.guardInput()) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(world.x / TILE);
    const ty = Math.floor(world.y / TILE);
    if (!inBounds(tx, ty)) return;
    this.useAt(tx, ty);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(world.x / TILE);
    const ty = Math.floor(world.y / TILE);
    this.hover = inBounds(tx, ty) ? [tx, ty] : null;
  }

  private onPointerLeave(): void {
    this.hover = null;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "Enter" || event.code === "KeyN" || event.code === "Space") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "Space":
      case "KeyE":
        this.frontUse();
        break;
      case "Tab":
      case "KeyQ":
        this.session.cycleSeed();
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4": {
        const tool = TOOL_IDS[Number(event.code.slice(-1)) - 1];
        if (tool) this.session.setTool(tool);
        break;
      }
      case "KeyH":
        this.openHelp();
        break;
      case "KeyC":
        this.openCheats();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private moveInput(): MoveInput {
    let x = 0;
    let y = 0;
    if (this.cursors) {
      if (this.cursors.left.isDown) x -= 1;
      if (this.cursors.right.isDown) x += 1;
      if (this.cursors.up.isDown) y -= 1;
      if (this.cursors.down.isDown) y += 1;
    }
    if (this.keys.A?.isDown) x -= 1;
    if (this.keys.D?.isDown) x += 1;
    if (this.keys.W?.isDown) y -= 1;
    if (this.keys.S?.isDown) y += 1;
    if (this.shell.isControlDown(0, "left")) x -= 1;
    if (this.shell.isControlDown(0, "right")) x += 1;
    if (this.shell.isControlDown(0, "up")) y -= 1;
    if (this.shell.isControlDown(0, "down")) y += 1;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "use")) this.frontUse();
    if (this.shell.consumePress(0, "tool")) this.session.nextTool();
    if (this.shell.consumePress(0, "seed")) this.session.cycleSeed();
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  private useAt(tx: number, ty: number): void {
    const result = this.session.useAt(tx, ty);
    if (!result.ok) {
      if (result.msg) this.toast(result.msg);
      return;
    }
    if (result.msg) this.toast(result.msg);
    this.spawnPuff(tx + 0.5, ty + 0.5, TOOL_COLORS[this.session.tool]);
    if (result.fx === "harvest") this.floatText(tx + 0.5, ty + 0.2, "+1", hex(VGA.green));
    if (result.sold) {
      const state = this.session.state;
      this.floatText(state.bin[0] + 0.5, state.bin[1] + 0.2, `+${result.sold}`, hex(MIX.brown));
    }
    this.updateHud();
  }

  private frontUse(): void {
    if (this.guardInput()) return;
    const [tx, ty] = frontTile(this.session.state);
    this.useAt(tx, ty);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const inv = state.player.inv;
    const values: Record<string, string> = {
      level: this.session.endless
        ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}`
        : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
      coins: String(state.player.money),
      time: String(Math.max(0, Math.ceil(state.remain / 1000))),
      water: state.cheats.water ? "\u221e" : `${state.player.can}/${state.canMax}`,
      tool: `${TOOL_NAMES[this.session.tool]} \u00b7 ${CROPS[this.session.seed].name}`,
      target: String(state.target),
      bag: `${inv.carrot}/${inv.tomato}/${inv.pumpkin}`,
      best: this.session.best === null ? "\u2013" : `${this.session.best}s`,
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  private updateHint(): void {
    const text = this.session.hint();
    if (text === this.hintSignature) return;
    this.hintSignature = text;
    this.hintText.setText(text).setVisible(Boolean(text));
  }

  /* -------------------------------- result -------------------------------- */

  private handleResult(info: FarmResultInfo): void {
    this.updateHud();
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      if (this.session.state !== finished) return;
      this.shell.hideDialog("cheats");
      this.shell.hideDialog("help");
      const title = info.won
        ? info.cheated
          ? "Level complete (assisted)"
          : "Level complete!"
        : "Season over";
      const body = info.won
        ? `Reached ${info.target} coins in ${info.elapsedSec}s.` +
          (info.best !== null ? ` Best ${info.best}s.` : "") +
          (info.newBest ? " New best!" : "") +
          (info.cheated ? " Assisted run - best time not recorded." : "") +
          (info.endless ? "" : "")
        : `You collected ${info.money} of ${info.target} coins. Try another strategy.`;
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (info.won && !info.cheated) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else if (!info.won) {
        actions[0] = { label: "Retry", variant: "primary", onClick: () => this.restartLevel() };
      }
      this.shell.showDialog("result", { title, body, actions });
    });
  }
}
