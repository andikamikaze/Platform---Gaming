/*
 * Phaser view for Stack Tower. All rules live in logic.ts/session.ts; this
 * file draws the tower arena as a retro OS 9x window (silver frame, sunken
 * sky well, banded VGA sky, beveled slabs and HUD wells) and turns pointer,
 * keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hex,
  integerScale,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { BLOCK_H, VIEW_H, VIEW_W, VISIBLE_BLOCKS, clamp } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { type CheatKey, type StackTowerResult, StackTowerSession } from "./session";

const C = cartridge("stack-tower");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  skyNight: MIX.night,
  skyHigh: C.fieldDeep,
  skyMid: C.field,
  skyLow: MIX.deepTeal,
  ground: VGA.teal,
  groundDeep: MIX.deepTeal,
  target: VGA.yellow,
  targetDim: VGA.olive,
  guide: VGA.lime,
  cut: C.danger,
  miss: VGA.red,
  ink: VGA.black,
  paper: VGA.white,
} as const;

interface SlabSkin {
  fill: number;
  light: number;
  dark: number;
}

/** Two shades per seat so the stack keeps alternating VGA colours. */
const SLAB_SKINS: readonly (readonly [SlabSkin, SlabSkin])[] = [
  [
    { fill: VGA.cyan, light: VGA.white, dark: VGA.teal },
    { fill: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  ],
  [
    { fill: VGA.magenta, light: VGA.white, dark: VGA.purple },
    { fill: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
  ],
];
const BASE_SKIN: SlabSkin = { fill: VGA.silver, light: VGA.white, dark: VGA.gray };
const CUT_SKIN: SlabSkin = { fill: ART.cut, light: VGA.yellow, dark: MIX.deepMaroon };
const MISS_SKIN: SlabSkin = { fill: ART.miss, light: VGA.yellow, dark: MIX.deepMaroon };
const PERFECT_SKIN: SlabSkin = { fill: VGA.yellow, light: VGA.white, dark: VGA.olive };

function slabSkin(seat: number, row: number): SlabSkin {
  const pair = SLAB_SKINS[seat] ?? SLAB_SKINS[0];
  // Seats alternate every row, so pair the shade to pairs of rows: each seat's
  // own blocks then alternate between its two VGA shades.
  return pair?.[Math.floor(Math.abs(row) / 2) % 2] ?? BASE_SKIN;
}

const HUD = { x: 8, y: 8, w: VIEW_W - 16, h: 46 } as const;
const HUD_WELLS = [
  { x: 14, y: 14, w: 140, h: 34 },
  { x: 160, y: 14, w: 72, h: 34 },
  { x: 238, y: 14, w: 88, h: 34 },
] as const;

const GROUND_Y = VIEW_H - 26;
const FRAME = 4;
const SKY_BANDS: ReadonlyArray<readonly [number, number]> = [
  [0, ART.skyNight],
  [96, ART.skyHigh],
  [210, ART.skyMid],
  [330, ART.skyLow],
];

/** Stepped easing: no smooth curves anywhere in the scene. */
function stepped(t: number): number {
  return Math.floor(t * 4) / 4;
}

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface StackTowerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class StackTowerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: StackTowerSceneHooks;
  private readonly session: StackTowerSession;

  private world: Phaser.GameObjects.Container | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private towerG: Phaser.GameObjects.Graphics | null = null;
  private movingG: Phaser.GameObjects.Graphics | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private hudScore: Phaser.GameObjects.Text | null = null;
  private hudHeight: Phaser.GameObjects.Text | null = null;
  private hudTarget: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private fxKey: number | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private clockMs = 0;

  constructor(shell: GameShell, hooks: StackTowerSceneHooks) {
    super("stack-tower");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new StackTowerSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(C.fieldDeep);
    const board = this.add.graphics();
    const tower = this.add.graphics();
    const moving = this.add.graphics();
    const fx = this.add.container(0, 0);
    this.boardG = board;
    this.towerG = tower;
    this.movingG = moving;
    this.fxLayer = fx;

    const labels = ["SCORE", "HEIGHT", "TARGET"].map((label, index) => {
      const well = HUD_WELLS[index] ?? HUD_WELLS[0];
      return this.add
        .text(well.x + 4, well.y + 3, label, pixelTextStyle(12, hex(MIX.inkMuted), { bold: true }))
        .setOrigin(0, 0);
    });
    const makeValue = (index: number): Phaser.GameObjects.Text => {
      const well = HUD_WELLS[index] ?? HUD_WELLS[0];
      return this.add
        .text(well.x + well.w - 4, well.y + 16, "", pixelTextStyle(16, hex(VGA.black), { family: "display" }))
        .setOrigin(1, 0);
    };
    const hudScore = makeValue(0);
    const hudHeight = makeValue(1);
    const hudTarget = makeValue(2);
    this.hudScore = hudScore;
    this.hudHeight = hudHeight;
    this.hudTarget = hudTarget;

    const target = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.black), { bold: true }),
        backgroundColor: hex(ART.target),
        padding: { left: 4, right: 4, top: 2, bottom: 2 },
      })
      .setOrigin(1, 1);
    this.targetText = target;

    const hint = this.add
      .text(
        VIEW_W / 2,
        HUD.y + HUD.h + 10,
        "TAP OR SPACE TO DROP",
        pixelTextStyle(12, hex(VGA.silver), { bold: true }),
      )
      .setOrigin(0.5, 0)
      .setShadow(1, 1, "#000000", 0, true, true);
    this.hintText = hint;

    this.world = this.add.container(0, 0, [
      board,
      tower,
      moving,
      fx,
      ...labels,
      hudScore,
      hudHeight,
      hudTarget,
      target,
      hint,
    ]);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointer, this);
    });
    this.updateHud();
  }

  update(time = 0): void {
    this.clockMs = time;
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) this.session.botStep();
    this.pollPad();
    this.renderMoving();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; the round never saves progress. */
  loadLevel(index: number): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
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

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.renderTower();
    this.renderMoving();
    this.playFx();
    this.updateHud();
  }

  /** Touch-pad / keyboard hint: shows the perfect-drop guide for this run. */
  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "playing" || this.session.turn !== 0) return;
    this.session.toggleCheat("guide");
    this.renderMoving();
    this.updateHud();
  }

  private resetView(): void {
    this.fxKey = null;
    this.renderTower();
    this.renderMoving();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointer, this);
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    const { originX, originY, scale } = this.metrics;
    const x = pointer.x;
    const y = pointer.y;
    if (x < originX || x > originX + VIEW_W * scale || y < originY || y > originY + VIEW_H * scale) {
      return;
    }
    this.dropNow();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused() && event.code !== "KeyR") return;

    let handled = true;
    switch (event.code) {
      case "Space":
      case "Enter":
      case "ArrowDown":
        this.dropNow();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "BracketLeft":
        this.goLevel(-1);
        break;
      case "BracketRight":
        this.goLevel(1);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "drop")) this.dropNow();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private dropNow(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const outcome = this.session.playerDrop();
    if (outcome === "none") return;
    this.renderTower();
    this.renderMoving();
    this.playFx();
    this.updateHud();
    if (outcome === "miss") this.cameras.main.shake(180, 0.005);
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 14;
    const bottomReserve = 74;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - bottomReserve);
    const scale = clamp(
      integerScale(Math.min(availableW / VIEW_W, availableH / VIEW_H)),
      0.15,
      2.4,
    );
    this.metrics = {
      originX: Math.round((width - VIEW_W * scale) / 2),
      originY: Math.round(topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2)),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.drawBoard();
    this.renderTower();
    this.renderMoving();
  }

  /* ------------------------------- background -------------------------------- */

  private drawBoard(): void {
    const graphics = this.boardG;
    if (!graphics) return;
    graphics.clear();
    this.drawSky(graphics);
    this.drawGround(graphics);
    this.drawFrame(graphics);
    this.drawHudPanel(graphics);
  }

  private drawSky(graphics: Phaser.GameObjects.Graphics): void {
    for (let index = 0; index < SKY_BANDS.length; index += 1) {
      const band = SKY_BANDS[index];
      if (!band) continue;
      const next = SKY_BANDS[index + 1]?.[0] ?? GROUND_Y;
      pixelRect(graphics, 0, band[0], VIEW_W, next - band[0], band[1]);
    }
    // Dithered seams between bands instead of a gradient.
    for (let index = 1; index < SKY_BANDS.length; index += 1) {
      const band = SKY_BANDS[index];
      const prev = SKY_BANDS[index - 1];
      if (!band || !prev) continue;
      ditherFill(graphics, 0, band[0] - 3, VIEW_W, 6, prev[1], band[1], DITHER.check50, 2);
    }
    ditherFill(graphics, 0, GROUND_Y - 4, VIEW_W, 4, ART.skyLow, ART.ground, DITHER.check50, 2);

    // Sparse stamped stars in the upper bands.
    for (let index = 0; index < 30; index += 1) {
      const x = (index * 53 + 19) % VIEW_W;
      const y = 8 + ((index * 47) % 190);
      const bright = index % 5 === 0;
      pixelRect(
        graphics,
        x,
        y,
        bright ? 2 : 1,
        bright ? 2 : 1,
        bright ? VGA.white : VGA.silver,
      );
    }
  }

  private drawGround(graphics: Phaser.GameObjects.Graphics): void {
    pixelRect(graphics, 0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y, ART.ground);
    ditherFill(graphics, 0, GROUND_Y + 3, VIEW_W, 9, ART.ground, ART.groundDeep, DITHER.check50, 3);
    pixelRect(graphics, 0, GROUND_Y, VIEW_W, 2, ART.chrome);
    pixelRect(graphics, 0, GROUND_Y + 2, VIEW_W, 1, ART.groundDeep);
    for (let x = 10; x < VIEW_W - 10; x += 24) {
      pixelRect(graphics, x, GROUND_Y + 14, 10, 2, ART.groundDeep);
    }
  }

  private drawFrame(graphics: Phaser.GameObjects.Graphics): void {
    bevelRect(graphics, 0, 0, VIEW_W, VIEW_H, {
      fill: ART.chrome,
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: FRAME,
    });
    bevelRect(graphics, FRAME, FRAME, VIEW_W - FRAME * 2, VIEW_H - FRAME * 2, {
      raised: false,
      fill: VGA.black,
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: 1,
    });
  }

  private drawHudPanel(graphics: Phaser.GameObjects.Graphics): void {
    bevelRect(graphics, HUD.x, HUD.y, HUD.w, HUD.h, {
      fill: ART.chrome,
      light: ART.chromeLight,
      dark: ART.chromeDark,
      thickness: 2,
    });
    for (const well of HUD_WELLS) {
      wellRect(graphics, well.x, well.y, well.w, well.h, ART.paper, {
        light: ART.chromeLight,
        dark: ART.chromeDark,
        thickness: 1,
      });
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private scrollN(): number {
    return Math.max(0, this.session.blocks.length + 1 - VISIBLE_BLOCKS);
  }

  private blockY(index: number): number {
    return GROUND_Y - (index - this.scrollN() + 1) * BLOCK_H;
  }

  private renderTower(): void {
    const graphics = this.towerG;
    if (!graphics) return;
    graphics.clear();

    const scroll = this.scrollN();
    const goalY = GROUND_Y - (1 + this.session.level.target - scroll) * BLOCK_H;
    const showGoal = goalY > HUD.y + HUD.h + 6 && goalY < GROUND_Y;
    this.targetText?.setVisible(showGoal);
    if (showGoal) {
      this.targetText?.setPosition(VIEW_W - 10, goalY - 2);
      this.targetText?.setText(`TARGET ${this.session.level.target}`);
      for (let x = 6; x < VIEW_W - 6; x += 10) {
        pixelRect(graphics, x, goalY, Math.min(5, VIEW_W - 6 - x), 1, ART.target);
      }
      pixelRect(graphics, 4, goalY - 2, 2, 5, ART.target);
      pixelRect(graphics, VIEW_W - 6, goalY - 2, 2, 5, ART.target);
    }

    for (let index = scroll; index < this.session.blocks.length; index += 1) {
      const block = this.session.blocks[index];
      if (!block) continue;
      const y = this.blockY(index);
      const skin = block.by < 0 ? BASE_SKIN : slabSkin(block.by, index);
      this.drawSlab(graphics, block.x, y, block.w, BLOCK_H - 2, skin, block.perfect ? "perfect" : "plain");
    }
  }

  private renderMoving(): void {
    const graphics = this.movingG;
    if (!graphics) return;
    graphics.clear();
    if (this.session.phase !== "playing" || !this.session.spawn) return;
    const row = this.session.blocks.length;
    const y = this.blockY(row);
    const height = BLOCK_H - 2;
    const prev = this.session.previousBlock;

    // Landing zone: dashed footprint of the block below, plus end ticks.
    this.dashedRect(graphics, prev.x, y, prev.w, height, ART.targetDim, 4, 4);
    pixelRect(graphics, Math.round(prev.x), y - 3, 2, 3, ART.targetDim);
    pixelRect(graphics, Math.round(prev.x + prev.w) - 2, y - 3, 2, 3, ART.targetDim);

    if (this.session.cheats.guide && this.session.turn === 0) {
      const tol = this.session.level.tol;
      this.dashedRect(graphics, prev.x - tol, y, tol * 2, height, ART.guide, 3, 3);
      pixelRect(graphics, Math.round(prev.x), y + 5, 1, height - 10, ART.guide);
    }

    const skin = SLAB_SKINS[this.session.turn]?.[0] ?? BASE_SKIN;
    this.drawSlab(
      graphics,
      this.session.movingX,
      y,
      this.session.spawn.w,
      height,
      skin,
      "moving",
    );
  }

  /**
   * One beveled pixel slab: black outline, two-pixel bevel, dithered underside.
   * `perfect` studs the block; `moving` adds the blinking aim brackets.
   */
  private drawSlab(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    skin: SlabSkin,
    variant: "plain" | "perfect" | "moving" = "plain",
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.max(3, Math.round(width));
    const ph = Math.max(3, Math.round(height));

    pixelRect(graphics, px - 1, py - 1, pw + 2, ph + 2, VGA.black);
    bevelRect(graphics, px, py, pw, ph, {
      fill: skin.fill,
      light: skin.light,
      dark: skin.dark,
      thickness: 2,
    });
    if (pw > 10) {
      ditherFill(graphics, px + 3, py + ph - 6, pw - 6, 3, skin.fill, skin.dark, DITHER.check25, 2);
    }

    if (variant === "perfect") {
      pixelRect(graphics, px + 2, py + 2, pw - 4, 1, VGA.white);
      pixelRect(graphics, px + 2, py + 2, 1, ph - 4, VGA.white);
      pixelRect(graphics, px + 3, py + 3, 2, 2, VGA.yellow);
      pixelRect(graphics, px + pw - 5, py + 3, 2, 2, VGA.yellow);
    }

    if (variant === "moving") {
      const marker = Math.floor(this.clockMs / 280) % 2 === 0 ? VGA.yellow : VGA.white;
      const arm = Math.min(7, Math.max(3, Math.floor(pw / 3)));
      pixelRect(graphics, px - 2, py - 2, arm, 2, marker);
      pixelRect(graphics, px - 2, py - 2, 2, arm, marker);
      pixelRect(graphics, px + pw + 2 - arm, py - 2, arm, 2, marker);
      pixelRect(graphics, px + pw, py - 2, 2, arm, marker);
      pixelRect(graphics, px - 2, py + ph, arm, 2, marker);
      pixelRect(graphics, px - 2, py + ph + 2 - arm, 2, arm, marker);
      pixelRect(graphics, px + pw + 2 - arm, py + ph, arm, 2, marker);
      pixelRect(graphics, px + pw, py + ph + 2 - arm, 2, arm, marker);
      pixelRect(graphics, px + Math.floor(pw / 2) - 1, py - 5, 2, 3, marker);
    }
  }

  /** One-pixel dashed rectangle on integer rows and columns. */
  private dashedRect(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    dash = 4,
    gap = 4,
  ): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const pw = Math.round(width);
    const ph = Math.round(height);
    if (pw <= 0 || ph <= 0) return;
    const step = dash + gap;
    for (let offset = 0; offset < pw; offset += step) {
      const length = Math.min(dash, pw - offset);
      pixelRect(graphics, px + offset, py, length, 1, color);
      pixelRect(graphics, px + offset, py + ph - 1, length, 1, color);
    }
    for (let offset = 0; offset < ph; offset += step) {
      const length = Math.min(dash, ph - offset);
      pixelRect(graphics, px, py + offset, 1, length, color);
      pixelRect(graphics, px + pw - 1, py + offset, 1, length, color);
    }
  }

  /* ----------------------------------- FX ------------------------------------ */

  private playFx(): void {
    const event = this.session.lastEvent;
    if (!event || event.at === this.fxKey) return;
    this.fxKey = event.at;
    const y = this.blockY(event.row);

    if (event.type === "miss") {
      this.fallingBlock(event.x, y, event.w, MISS_SKIN);
      this.popText(event.x + event.w / 2, y - 4, "MISS", ART.miss);
      return;
    }

    const kept = event.kept;
    if (!kept) return;
    if (event.type === "cut") {
      if (event.x < kept.x) this.fallingBlock(event.x, y, kept.x - event.x, CUT_SKIN);
      const keptRight = kept.x + kept.w;
      if (event.x + event.w > keptRight) {
        this.fallingBlock(keptRight, y, event.x + event.w - keptRight, CUT_SKIN);
      }
      return;
    }

    const flash = this.add.graphics();
    this.drawSlab(flash, 0, 0, kept.w, BLOCK_H - 2, PERFECT_SKIN);
    flash.setPosition(Math.round(kept.x), y);
    this.fxLayer?.add(flash);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      duration: 420,
      ease: stepped,
      onComplete: () => flash.destroy(),
    });
    this.popText(kept.x + kept.w / 2, y - 4, "+50", ART.target);
  }

  private fallingBlock(x: number, y: number, width: number, skin: SlabSkin): void {
    if (width <= 0) return;
    const slab = this.add.graphics();
    this.drawSlab(slab, 0, 0, width, BLOCK_H - 2, skin);
    slab.setPosition(Math.round(x), Math.round(y));
    this.fxLayer?.add(slab);
    this.tweens.add({
      targets: slab,
      y: Math.round(y) + 48,
      alpha: 0,
      duration: 620,
      ease: stepped,
      onComplete: () => slab.destroy(),
    });
  }

  private popText(x: number, y: number, text: string, color: number): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const label = this.add
      .text(0, 0, text, pixelTextStyle(24, hex(color), { family: "display", bold: true }))
      .setOrigin(0.5)
      .setShadow(2, 2, "#000000", 0, true, true);
    label.setPosition(Math.round(x), Math.round(y));
    layer.add(label);
    this.tweens.add({
      targets: label,
      y: Math.round(y) - 20,
      alpha: 0,
      duration: 520,
      ease: stepped,
      onComplete: () => label.destroy(),
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.hudScore?.setText(String(session.scores[0]));
    this.hudHeight?.setText(String(session.drops));
    this.hudTarget?.setText(String(session.level.target));
    this.hintText?.setVisible(session.drops === 0 && session.phase === "playing");

    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("height", String(session.drops));
    this.shell.setChip("target", String(session.level.target));
    this.shell.setChip("turn", session.phase === "over" ? "OVER" : session.turn === 0 ? "YOU" : "BOT");
    this.shell.setChip("score", String(session.scores[0]));
    this.shell.setChip("bot", String(session.scores[1]));
    this.shell.setChip("perfect", String(session.perfects[0]));
    this.shell.setChip("best", String(session.bestScore));
  }

  private handleResult(result: StackTowerResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const won = result.winner === 0;
      const title =
        result.reason === "cheat" ? "Won with cheat" : won ? "You win!" : "Bot wins";
      const lines: string[] = [];
      if (result.reason === "miss") lines.push(`Tower collapsed at height ${result.drops}.`);
      else if (result.reason === "target") lines.push(`Target height ${result.target} reached!`);
      else lines.push(`Cheat win at height ${result.drops}.`);
      lines.push(
        `Level ${result.level}: you ${result.scores[0]} (${result.perfects[0]} perfect) vs bot ${result.scores[1]} (${result.perfects[1]} perfect).`,
      );
      if (result.cheated) lines.push("Cheat run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are unlocked.");

      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won && result.reason === "target") {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: won ? "Play again" : "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: h(
          "div",
          {},
          ...lines.map((line) => h("p", { text: line })),
        ),
        actions,
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
