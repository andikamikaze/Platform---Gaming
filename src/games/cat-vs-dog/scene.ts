/*
 * Phaser view for Cat vs Dog. All rules, physics and bot planning live in
 * logic.ts/session.ts; this file draws the side-view arena inside a retro
 * OS 9x window - a warm cat half, a cool dog half, chunky sprites, stepped
 * effects and sunken HUD wells - and turns keyboard, pointer and touch-pad
 * input into session calls.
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
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BALL_R,
  BODY_Y,
  CAM_MAX,
  CHAR_OF,
  CHAR_X,
  DT,
  GROUND,
  H,
  HP_MAX,
  VIEW_W,
  WORLD_W,
  type Character,
  type DuelEvent,
  type Side,
  clamp,
  dirOf,
  originOf,
  stepProjectile,
  targetShort,
  terminalAt,
  throwVel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { CatVsDogSession, MAX_LEVEL, type DuelResult } from "./session";

const HUD_INTERVAL_MS = 120;
const PAD_REPEAT_MS = 160;

const C = cartridge("cat-vs-dog");

/* OS 9x chrome: teal desktop, silver application window, navy title bars. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const INK = VGA.black;

/* Arena: cartridge field split into a warm cat half and a cool dog half. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const CAT_TINT = MIX.deepMaroon;
const DOG_TINT = MIX.deepTeal;
const CAT = C.reward;
const CAT_LIGHT = VGA.white;
const CAT_DARK = VGA.olive;
const CAT_OUTLINE = MIX.deepMaroon;
const DOG = VGA.silver;
const DOG_LIGHT = VGA.white;
const DOG_DARK = VGA.gray;
const DOG_OUTLINE = MIX.inkMuted;
const BALL = VGA.white;
const BALL_DARK = MIX.inkMuted;

/* Window furniture sizes. */
const FRAME = 6;
const TITLE_H = 18;
const HUD_H = 26;
const STATUS_H = 18;
const GAP = 4;

/* Arbitrary data colours snapped onto the VGA set. */
const HP_STEPS = [
  snapToPalette("#e5484d"),
  snapToPalette("#ffd166"),
  snapToPalette("#46a758"),
] as const;
const POWER_STEPS = [
  snapToPalette("#46a758"),
  snapToPalette("#ffd166"),
  snapToPalette("#e5484d"),
] as const;
const EVENT_COLOR: Record<DuelEvent["type"], number> = {
  hit: snapToPalette("#ff6b6b"),
  heal: snapToPalette("#69db7c"),
  charge: snapToPalette("#ffd43b"),
  wall: snapToPalette("#adb5bd"),
  ground: snapToPalette("#868e96"),
  out: snapToPalette("#868e96"),
};

/* Cat: yellow fur, white bevel highlight, olive shade. 14x12. */
const CAT_ART = [
  "..OO......OO..",
  ".OAAO....OAAO.",
  ".OAAO....OAAO.",
  ".OAAO....OAAO.",
  ".OALAAAAAALAO.",
  ".OAAAAAAAAAAO.",
  ".OAKAAAAAAKAO.",
  ".OAAAAKKAAAAO.",
  ".OADAAAAAADAO.",
  "..OAAAAAAAAO..",
  "..OADO..ODAO..",
  "..OOO....OOO..",
] as const;

/* Dog: silver coat, white bevel highlight, gray shade. 14x11. */
const DOG_ART = [
  "....OOOOOO....",
  "..OOAAAAAAOO..",
  "OOOAAAAAAAAOOO",
  ".OAAAAAAAAAAO.",
  ".OAKAAAAAAKAO.",
  ".OALAAAAAALAO.",
  "..OAAAKKAAAO..",
  "..OAAKKKKAO...",
  "...OAAAAAAO...",
  "...OAAAAAAO...",
  "..OOO..OOO....",
] as const;

/** Turn marker: chunky down arrow. */
const MARKER_ART = ["XXXXXXX", ".XXXXX.", "..XXX..", "...X..."] as const;

/** Power-bar bolt. */
const BOLT_ART = ["..XX.", ".XX..", "XXXX.", "..XX.", ".XX.."] as const;

/** Paw mark for the cat wells. */
const PAW_ART = [".X...X..", ".X...X..", "XXX.XXX.", "XXXXXXX.", ".XXXXX..", "..XXX..."] as const;

/** Bone mark for the dog wells. */
const BONE_ART = ["XX....XX", "XXXXXXXX", "XXXXXXXX", "XX....XX"] as const;

/** 9x9 sun, stamped at 3x. */
const SUN_ART = [
  "...XXX...",
  "X..XXX..X",
  "..XXXXX..",
  ".XXXXXXX.",
  "XXXXXXXXX",
  ".XXXXXXX.",
  "..XXXXX..",
  "X..XXX..X",
  "...XXX...",
] as const;

/** 9x9 moon; the crescent bite is dithered in field colour after stamping. */
const MOON_ART = [
  "..XXXXX..",
  ".XXXXXXX.",
  "XXXXXXXXX",
  "XXXXXXXXX",
  "XXXXXXXXX",
  "XXXXXXXXX",
  "XXXXXXXXX",
  ".XXXXXXX.",
  "..XXXXX..",
] as const;

const CAT_PALETTE: Record<string, number> = {
  O: CAT_OUTLINE,
  A: CAT,
  L: CAT_LIGHT,
  D: CAT_DARK,
  K: INK,
};
const DOG_PALETTE: Record<string, number> = {
  O: DOG_OUTLINE,
  A: DOG,
  L: DOG_LIGHT,
  D: DOG_DARK,
  K: INK,
};

function rampColor(steps: readonly number[], fraction: number, fallback: number): number {
  const index = fraction < 0.34 ? 0 : fraction < 0.67 ? 1 : 2;
  return steps[index] ?? fallback;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CatVsDogSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export function windLabel(wind: number): string {
  if (!wind) return "0";
  return `${wind > 0 ? "\u2192" : "\u2190"} ${Math.abs(wind).toFixed(1)}`;
}

export class CatVsDogScene extends Phaser.Scene {
  readonly session: CatVsDogSession;

  private readonly shell: GameShell;
  private readonly hooks: CatVsDogSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private maskG: Phaser.GameObjects.Graphics | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private wallG: Phaser.GameObjects.Graphics | null = null;
  private charG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private projG: Phaser.GameObjects.Graphics | null = null;
  private powerG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private chargeTexts: Record<Side, Phaser.GameObjects.Text> | null = null;

  private hudTitle: Phaser.GameObjects.Text | null = null;
  private hudLevel: Phaser.GameObjects.Text | null = null;
  private hudCatLabel: Phaser.GameObjects.Text | null = null;
  private hudCatValue: Phaser.GameObjects.Text | null = null;
  private hudDogLabel: Phaser.GameObjects.Text | null = null;
  private hudDogValue: Phaser.GameObjects.Text | null = null;
  private hudWindLabel: Phaser.GameObjects.Text | null = null;
  private hudWindValue: Phaser.GameObjects.Text | null = null;
  private hudStatus: Phaser.GameObjects.Text | null = null;

  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };
  private winBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private arenaBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private catWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private dogWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private windWell: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusMaxChars = 24;

  private cam = CAM_MAX / 2;
  private padVisible = false;
  private dragging: number | null = null;
  private clockMs = 0;
  private hudAccumulator = 0;
  private lastPadMs = -Infinity;
  private lastEventId = 0;

  constructor(shell: GameShell, hooks: CatVsDogSceneHooks) {
    super("cat-vs-dog");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatVsDogSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.queueResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    this.chromeG = this.add.graphics();

    const world = this.add.container(0, 0);
    this.world = world;
    const sky = this.add.graphics();
    const wall = this.add.graphics();
    const chars = this.add.graphics();
    const aim = this.add.graphics();
    const proj = this.add.graphics();
    const power = this.add.graphics();
    this.skyG = sky;
    this.wallG = wall;
    this.charG = chars;
    this.aimG = aim;
    this.projG = proj;
    this.powerG = power;

    const chargeStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...pixelTextStyle(16, hex(VGA.white), { family: "display", bold: true }),
      shadow: { offsetX: 2, offsetY: 2, color: "#000000", blur: 0, fill: true },
    };
    const chargeL = this.add.text(0, 0, "x2", chargeStyle).setOrigin(0.5).setVisible(false);
    const chargeR = this.add.text(0, 0, "x2", chargeStyle).setOrigin(0.5).setVisible(false);
    this.chargeTexts = { L: chargeL, R: chargeR };

    world.add([sky, wall, chars, aim, proj, power, chargeL, chargeR]);

    this.hudG = this.add.graphics();
    this.hudTitle = this.makeText(12, VGA.white, { bold: true }).setText("CAT VS DOG").setOrigin(0, 0.5);
    this.hudLevel = this.makeText(12, CAT, { bold: true }).setOrigin(1, 0.5);
    this.hudCatLabel = this.makeText(12, CAT, { bold: true }).setText("CAT");
    this.hudCatValue = this.makeText(12, VGA.white, { bold: true }).setOrigin(1, 0);
    this.hudDogLabel = this.makeText(12, DOG, { bold: true }).setText("DOG");
    this.hudDogValue = this.makeText(12, VGA.white, { bold: true }).setOrigin(1, 0);
    this.hudWindLabel = this.makeText(12, C.accent, { bold: true }).setText("WIND");
    this.hudWindValue = this.makeText(12, VGA.white, { bold: true }).setOrigin(1, 0);
    this.hudStatus = this.makeText(12, MIX.silverLight);

    this.maskG = this.make.graphics({}, false);
    world.setMask(this.maskG.createGeometryMask());

    this.drawArenaBackground();
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.lastEventId = this.session.state.lastEvent?.id ?? 0;
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.syncPickDialog();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.maskG?.destroy();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const frozen = this.frozen();
    if (!frozen) this.session.advance(delta);
    this.pollPad();
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
      this.syncPickDialog();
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
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  autoAim(): void {
    this.session.autoAim();
    this.updateHud();
  }

  private resetView(): void {
    this.cam = CAM_MAX / 2;
    this.dragging = null;
    this.lastEventId = this.session.state.lastEvent?.id ?? 0;
    this.render();
    this.updateHud();
    this.syncPickDialog();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.originX) / this.metrics.scale + this.cam,
      y: (pointer.y - this.metrics.originY) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || !this.session.canAim) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    this.session.aimAt(point.x, point.y);
    if (pointer.wasTouch) {
      this.dragging = pointer.id;
    } else {
      this.session.tapAction();
      this.updateHud();
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || !this.session.canAim) return;
    if (pointer.wasTouch && this.dragging !== pointer.id) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    this.session.aimAt(point.x, point.y);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.dragging !== pointer.id) return;
    this.dragging = null;
    if (this.frozen() || !this.session.canAim) return;
    const point = this.toWorld(pointer);
    this.session.aimAt(point.x, point.y);
    this.session.tapAction();
    this.updateHud();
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
      if (this.session.campaignResult === "clear") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (!this.session.canAim) return;
    const step = event.shiftKey ? 5 : 1;
    if (event.code === "ArrowLeft" || event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.session.nudgeAngle(-step);
      return;
    }
    if (event.code === "ArrowRight" || event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.session.nudgeAngle(step);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.session.tapAction();
      this.updateHud();
      return;
    }
    if (event.code === "KeyA") {
      event.preventDefault();
      this.session.useAbility();
      this.updateHud();
    }
  }

  private pollPad(): void {
    const throwNow = this.shell.consumePress(0, "throw");
    const ability = this.shell.consumePress(0, "ability");
    const auto = this.shell.consumePress(0, "auto");
    if (auto) this.autoAim();
    if (ability) {
      this.session.useAbility();
      this.updateHud();
    }
    if (throwNow) {
      this.session.tapAction();
      this.updateHud();
    }
    for (const [control, delta] of [
      ["up", 1],
      ["down", -1],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) continue;
      if (this.clockMs - this.lastPadMs >= PAD_REPEAT_MS) {
        this.lastPadMs = this.clockMs;
        this.session.nudgeAngle(delta);
      }
      break;
    }
    for (const [control, delta] of [
      ["right", 2],
      ["left", -2],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) continue;
      if (this.clockMs - this.lastPadMs >= PAD_REPEAT_MS) {
        this.lastPadMs = this.clockMs;
        this.session.nudgePower(delta);
      }
      break;
    }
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

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("pick");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const overhead = 3 + TITLE_H + GAP + HUD_H + GAP + GAP + STATUS_H + 3;

    const availableW = Math.max(120, width - margin * 2 - FRAME * 2);
    const availableH = Math.max(100, height - margin * 2 - padReserve - overhead);
    const scale = Math.max(0.1, Math.min(availableW / VIEW_W, availableH / H));
    const winW = Math.round(VIEW_W * scale) + FRAME * 2;
    const winH = Math.round(H * scale) + overhead;
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(
      margin + Math.max(0, (height - margin * 2 - padReserve - winH) / 2),
    );

    this.winBox = { x: winX, y: winY, w: winW, h: winH };
    const hudX = winX + FRAME;
    const hudY = winY + 3 + TITLE_H + GAP;
    const hudW = winW - FRAME * 2;
    this.arenaBox = {
      x: hudX,
      y: hudY + HUD_H + GAP,
      w: winW - FRAME * 2,
      h: Math.round(H * scale),
    };
    this.statusBox = {
      x: hudX,
      y: this.arenaBox.y + this.arenaBox.h + GAP,
      w: hudW,
      h: STATUS_H,
    };
    this.metrics = {
      originX: this.arenaBox.x,
      originY: this.arenaBox.y,
      scale,
    };

    const wellGap = 4;
    const innerW = hudW - wellGap * 2;
    const catW = Math.floor(innerW * 0.36);
    const dogW = Math.floor(innerW * 0.36);
    const windW = innerW - catW - dogW;
    this.catWell = { x: hudX, y: hudY, w: catW, h: HUD_H };
    this.dogWell = { x: hudX + catW + wellGap, y: hudY, w: dogW, h: HUD_H };
    this.windWell = { x: this.dogWell.x + dogW + wellGap, y: hudY, w: windW, h: HUD_H };

    this.statusMaxChars = Math.max(8, Math.floor((this.statusBox.w - 8) / 7.2));

    this.drawChrome();
    this.drawMask();
    this.placeHudText();
    this.render();
    this.updateHud();
  }

  private drawMask(): void {
    const mask = this.maskG;
    if (!mask) return;
    const arena = this.arenaBox;
    mask.clear();
    mask.fillStyle(0xffffff, 1);
    mask.fillRect(arena.x, arena.y, arena.w, arena.h);
  }

  /* ------------------------------- chrome -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    const { width, height } = this.scale;
    g.clear();

    ditherFill(g, 0, 0, width, height, DESK, DESK_DEEP, DITHER.check50, 8);

    const win = this.winBox;
    if (win.w <= 0) return;
    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleY = win.y + 3;
    pixelRect(g, win.x + 3, titleY, win.w - 6, TITLE_H, TITLE);
    pixelRect(g, win.x + 3, titleY + TITLE_H - 1, win.w - 6, 1, TITLE_DEEP);
    stampSprite(g, PAW_ART, { X: CAT }, win.x + 12, titleY + Math.floor(TITLE_H / 2), 1);

    for (const well of [this.catWell, this.dogWell, this.windWell]) {
      if (well.w <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
    if (this.catWell.w > 0) {
      stampSprite(g, PAW_ART, { X: CAT }, this.catWell.x + 8, this.catWell.y + 9, 1);
    }
    if (this.dogWell.w > 0) {
      stampSprite(g, BONE_ART, { X: DOG }, this.dogWell.x + 8, this.dogWell.y + 9, 1);
    }

    const arena = this.arenaBox;
    if (arena.w > 0) {
      bevelRect(g, arena.x - 2, arena.y - 2, arena.w + 4, arena.h + 4, {
        raised: false,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    const status = this.statusBox;
    if (status.w > 0) {
      wellRect(g, status.x, status.y, status.w, status.h, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private placeHudText(): void {
    const win = this.winBox;
    this.hudTitle?.setPosition(win.x + 20, win.y + 3 + Math.floor(TITLE_H / 2));
    this.hudLevel?.setPosition(win.x + win.w - 8, win.y + 3 + Math.floor(TITLE_H / 2));

    const cat = this.catWell;
    const dog = this.dogWell;
    const wind = this.windWell;
    this.hudCatLabel?.setVisible(cat.w >= 92).setPosition(cat.x + 16, cat.y + 3);
    this.hudCatValue?.setPosition(cat.x + cat.w - 4, cat.y + 3);
    this.hudDogLabel?.setVisible(dog.w >= 92).setPosition(dog.x + 16, dog.y + 3);
    this.hudDogValue?.setPosition(dog.x + dog.w - 4, dog.y + 3);
    this.hudWindLabel?.setVisible(wind.w >= 64).setPosition(wind.x + 4, wind.y + 3);
    this.hudWindValue?.setPosition(wind.x + wind.w - 4, wind.y + 3);
    this.hudStatus?.setPosition(this.statusBox.x + 4, this.statusBox.y + 3);
  }

  private makeText(
    size: PixelTextSize,
    color: number,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    return this.add.text(0, 0, "", pixelTextStyle(size, hex(color), options));
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    if (!this.world) return;
    this.drawWall();
    this.drawCharacters();
    this.drawAim();
    this.drawPower();
    this.drawProjectile();
    this.captureEvent();

    const flight = this.session.flight;
    const target = flight ? clamp(flight.x - VIEW_W / 2, 0, CAM_MAX) : CAM_MAX / 2;
    this.cam += (target - this.cam) * 0.08;
    this.world.setPosition(
      Math.round(this.metrics.originX - this.cam * this.metrics.scale),
      Math.round(this.metrics.originY),
    );
    this.world.setScale(this.metrics.scale);
  }

  private drawArenaBackground(): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    const half = Math.round(WORLD_W / 2);

    ditherFill(g, 0, 0, half, H, FIELD, CAT_TINT, DITHER.check25, 6);
    ditherFill(g, half, 0, WORLD_W - half, H, FIELD, DOG_TINT, DITHER.check25, 6);
    ditherFill(g, 0, GROUND - 96, WORLD_W, 96, FIELD, FIELD_DEEP, DITHER.check50, 6);

    for (let i = 0; i < 26; i += 1) {
      const x = (i * 173 + 41) % WORLD_W;
      const y = (i * 67 + 23) % (GROUND - 140);
      const size = i % 3 === 0 ? 3 : 2;
      pixelRect(g, x, y, size, size, i % 4 === 0 ? VGA.white : MIX.silverLight);
    }

    stampSprite(g, SUN_ART, { X: CAT }, 300, 68, 3);
    pixelRect(g, 288, 56, 4, 4, VGA.white);
    stampSprite(g, MOON_ART, { X: MIX.silverLight }, WORLD_W - 300, 64, 3);
    ditherEllipse(g, WORLD_W - 291, 59, 12, 12, FIELD, { cellX: 4, cellY: 4 });

    ditherEllipse(g, 420, 96, 44, 10, MIX.silverLight, { cellX: 8, cellY: 4 });
    ditherEllipse(g, 462, 88, 26, 7, MIX.silverLight, { cellX: 8, cellY: 4 });
    ditherEllipse(g, 760, 60, 40, 9, MIX.silverLight, { cellX: 8, cellY: 4 });

    for (let y = 6; y < GROUND; y += 12) {
      pixelRect(g, half - 1, y, 2, 6, MIX.inkMuted);
      pixelRect(g, half - 1, y + 6, 2, 6, MIX.deepGray);
    }

    this.drawGround(g);
  }

  private drawGround(g: Phaser.GameObjects.Graphics): void {
    const floorH = H - GROUND;
    pixelRect(g, 0, GROUND, WORLD_W, 3, VGA.silver);
    pixelRect(g, 0, GROUND + 3, WORLD_W, 7, C.surface);
    ditherFill(g, 0, GROUND + 10, WORLD_W, floorH - 14, C.surface, C.surfaceDeep, DITHER.check50, 4);
    pixelRect(g, 0, H - 4, WORLD_W, 4, MIX.deepGray);
    for (let x = 0; x < WORLD_W; x += 32) {
      pixelRect(g, x, GROUND + 12, 2, floorH - 18, C.surfaceDeep);
    }
    pixelRect(g, WORLD_W / 2 - 12, GROUND + 14, 24, 2, MIX.inkMuted);
  }

  private drawWall(): void {
    const g = this.wallG;
    if (!g) return;
    g.clear();
    const wall = this.session.wall;
    if (wall.h <= 0) return;
    const left = Math.round(wall.x - wall.w / 2);
    const top = Math.round(GROUND - wall.h);
    const w = Math.round(wall.w);
    const hgt = Math.round(wall.h);

    hardShadow(g, left + 3, top + 3, w, hgt, 3, MIX.deepGray);
    bevelRect(g, left, top, w, hgt, {
      fill: VGA.gray,
      light: VGA.silver,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    if (w > 6 && hgt > 6) {
      ditherFill(g, left + 2, top + 2, w - 4, hgt - 4, VGA.gray, MIX.inkMuted, DITHER.check25, 4);
    }
    for (let y = top + 10; y < top + hgt - 4; y += 12) {
      pixelRect(g, left + 2, y, w - 4, 1, MIX.inkMuted);
    }

    bevelRect(g, left - 4, top - 8, w + 8, 10, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });
    for (let x = left - 2; x < left + w + 2; x += 8) {
      pixelRect(g, x, top - 4, 4, 3, VGA.yellow);
    }
  }

  private drawCharacters(): void {
    const g = this.charG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    for (const side of ["L", "R"] as const) {
      const x = CHAR_X[side];
      const y = BODY_Y + 4;
      ditherEllipse(g, x, GROUND - 4, 24, 6, MIX.deepGray, { cellX: 4, cellY: 2 });
      if (CHAR_OF[side] === "cat") this.drawCat(g, x, y);
      else this.drawDog(g, x, y);
      if (state.phase === "aim" && state.turn === side) {
        const bob = Math.floor(this.clockMs / 260) % 2;
        stampSprite(
          g,
          MARKER_ART,
          { X: CHAR_OF[side] === "cat" ? CAT : DOG },
          x,
          BODY_Y - 30 - bob * 2,
          2,
        );
      }
      const chargeText = this.chargeTexts?.[side];
      chargeText?.setVisible(state.charged[side]).setPosition(x, BODY_Y - 48);
    }
  }

  private drawCat(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x - 22, y + 6, 9, 3, CAT_DARK);
    pixelRect(g, x - 23, y - 2, 3, 9, CAT);
    pixelRect(g, x - 20, y - 6, 7, 3, CAT);
    pixelRect(g, x - 20, y - 6, 7, 1, CAT_LIGHT);
    stampSprite(g, CAT_ART, CAT_PALETTE, x, y, 2);
    pixelRect(g, x - 18, y + 5, 6, 1, CAT_LIGHT);
    pixelRect(g, x - 18, y + 8, 6, 1, CAT_LIGHT);
  }

  private drawDog(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x + 13, y + 6, 9, 3, DOG_DARK);
    pixelRect(g, x + 20, y - 3, 3, 10, DOG);
    pixelRect(g, x + 16, y - 7, 7, 3, DOG);
    pixelRect(g, x + 16, y - 7, 7, 1, DOG_LIGHT);
    stampSprite(g, DOG_ART, DOG_PALETTE, x, y, 2);
    pixelRect(g, x - 2, y + 10, 4, 4, VGA.red);
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    const side = this.session.playerSide;
    if (!side || !this.session.canAim) return;
    const origin = originOf(side);
    const velocity = throwVel(this.session.aim.angle, this.session.aim.power, dirOf(side));
    let p = { x: origin.x, y: origin.y, vx: velocity.vx, vy: velocity.vy };
    const wind = this.session.state.wind;
    const tint = side === "L" ? CAT : DOG;

    if (this.session.cheats.fullAim) {
      for (let i = 0; i < 1500; i += 1) {
        p = stepProjectile(p, DT, wind);
        if (i % 8 === 0) {
          const lit = (i / 8) % 2 === 0;
          pixelRect(g, Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3, lit ? tint : VGA.white);
        }
        if (terminalAt(p, i * DT, side, this.session.wall)) break;
      }
    } else {
      for (let i = 0; i < 16; i += 1) {
        p = stepProjectile(p, 0.055, wind);
        const size = i < 5 ? 3 : i < 10 ? 2 : 1;
        pixelRect(
          g,
          Math.round(p.x - size / 2),
          Math.round(p.y - size / 2),
          size,
          size,
          i % 3 === 0 ? VGA.white : tint,
        );
      }
    }
    pixelRect(g, origin.x - 2, origin.y - 2, 4, 4, VGA.white);
  }

  private drawPower(): void {
    const g = this.powerG;
    if (!g) return;
    g.clear();
    const side = this.session.playerSide;
    if (!side || !this.session.canAim || this.shell.isDialogOpen()) return;
    const x = CHAR_X[side];
    const y = BODY_Y - 116;
    const fraction = clamp((this.session.aim.power - 20) / 80, 0, 1);

    stampSprite(g, BOLT_ART, { X: C.reward }, x - 54, y, 2);
    wellRect(g, x - 47, y - 9, 94, 18, VGA.black, {
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 1,
    });
    pixelRect(g, x - 45, y - 5, 88, 10, MIX.deepGray);
    const segments = 22;
    const filled = Math.max(1, Math.round(fraction * segments));
    for (let i = 0; i < segments; i += 1) {
      const sx = x - 45 + i * 4;
      if (i >= filled) {
        pixelRect(g, sx, y - 5, 3, 10, MIX.deepGray);
      } else {
        const color = rampColor(POWER_STEPS, i / segments, VGA.yellow);
        pixelRect(g, sx, y - 5, 3, 10, color);
        pixelRect(g, sx, y - 5, 3, 2, i === filled - 1 ? VGA.white : MIX.silverLight);
      }
    }
    if (this.session.powerHold) {
      const markerX = x - 45 + Math.round(88 * fraction);
      pixelRect(g, markerX - 1, y - 11, 3, 22, VGA.white);
      pixelRect(g, markerX, y - 11, 1, 22, INK);
    }
  }

  private drawProjectile(): void {
    const g = this.projG;
    if (!g) return;
    g.clear();
    const flight = this.session.flight;
    if (!flight) return;
    const speed = Math.hypot(flight.vx, flight.vy) || 1;
    const dx = flight.vx / speed;
    const dy = flight.vy / speed;
    for (let i = 1; i <= 3; i += 1) {
      const tx = Math.round(flight.x - dx * i * 7);
      const ty = Math.round(flight.y - dy * i * 7);
      const size = 4 - i;
      pixelRect(
        g,
        tx - Math.floor(size / 2),
        ty - Math.floor(size / 2),
        size,
        size,
        i === 1 ? MIX.silverLight : MIX.inkMuted,
      );
    }
    const bx = Math.round(flight.x);
    const by = Math.round(flight.y);
    pixelEllipseOutline(g, bx, by, BALL_R - 1, BALL_R - 1, BALL_DARK, 2);
    pixelEllipse(g, bx, by, BALL_R - 2, BALL_R - 2, BALL);
    pixelRect(g, bx - 2, by - 2, 2, 2, VGA.white);
    pixelRect(g, bx + 1, by + 1, 2, 2, VGA.silver);
  }

  private captureEvent(): void {
    const event = this.session.state.lastEvent;
    if (!event || event.id === this.lastEventId) return;
    this.lastEventId = event.id;
    this.spawnPopup(event);
  }

  private spawnPopup(event: DuelEvent): void {
    const world = this.world;
    if (!world) return;
    let x = WORLD_W / 2;
    let y = GROUND;
    let text = "";
    if (event.type === "hit" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = event.dmg && event.dmg > 0 ? `-${event.dmg}` : "0";
    } else if (event.type === "heal" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = `+${event.amount ?? 0}`;
    } else if (event.type === "charge" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = "x2";
    } else if (event.type === "wall") {
      x = this.session.wall.x;
      y = GROUND - this.session.wall.h - 14;
      text = "block";
    } else {
      x = event.x ?? WORLD_W / 2;
      y = event.y ?? GROUND;
      text = event.type === "ground" ? "miss" : "out";
    }
    const label = this.add
      .text(x, y, text, {
        ...pixelTextStyle(16, hex(EVENT_COLOR[event.type]), { bold: true }),
        shadow: { offsetX: 2, offsetY: 2, color: "#000000", blur: 0, fill: true },
      })
      .setOrigin(0.5);
    world.add(label);
    this.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      duration: 950,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => label.destroy(),
    });
  }

  /* --------------------------------- HUD --------------------------------- */

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.state.phase === "pick") return "Pick a fighter";
    if (session.state.phase === "fly") return "Ball flying...";
    if (session.state.phase === "over") {
      if (session.campaignResult === "clear") return "Level clear";
      if (session.playerSide && session.state.winner === session.playerSide) return "Target missed";
      return "Defeat";
    }
    if (session.myTurn) {
      const base = session.angleLocked ? "Locked \u2014 throw!" : "Your turn";
      return session.level.target.kind === "turns"
        ? `${base} ${session.playerThrows}/${session.level.target.turns}`
        : base;
    }
    return "Bot aiming...";
  }

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const me = session.playerSide;
    const foe = session.botSide;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("mission", targetShort(session.level.target));
    this.shell.setChip("hp", `${me ? state.hp[me] : HP_MAX} / ${foe ? state.hp[foe] : HP_MAX}`);
    this.shell.setChip("wind", windLabel(state.wind));
    this.shell.setChip("angle", `${session.aim.angle}\u00b0${session.angleLocked ? " \u2713" : ""}`);
    this.shell.setChip("power", String(session.aim.power));
    this.shell.setChip(
      "best",
      session.bestLevel > CAMPAIGN_LEVELS ? "101+" : `Lv ${Math.max(1, session.bestLevel)}`,
    );
    this.shell.setChip("status", this.statusText());

    this.hudLevel?.setText(`LV ${session.levelIndex}`);
    this.hudCatValue?.setText(`${state.hp.L}/${state.maxHp.L}`);
    this.hudDogValue?.setText(`${state.hp.R}/${state.maxHp.R}`);
    this.hudWindValue?.setText(windLabel(state.wind));
    this.hudCatValue?.setColor(state.turn === "L" ? hex(VGA.white) : hex(MIX.inkMuted));
    this.hudDogValue?.setColor(state.turn === "R" ? hex(VGA.white) : hex(MIX.inkMuted));
    this.hudStatus?.setText(truncate(this.statusText(), this.statusMaxChars));
    this.drawHudBars();
  }

  private drawHudBars(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    this.drawHpMeter(g, this.catWell, state.hp.L, state.maxHp.L);
    this.drawHpMeter(g, this.dogWell, state.hp.R, state.maxHp.R);
    this.drawWindMeter(g, this.windWell, state.wind);
  }

  private drawHpMeter(
    g: Phaser.GameObjects.Graphics,
    box: Box,
    hp: number,
    maxHp: number,
  ): void {
    const x = box.x + 4;
    const y = box.y + 16;
    const w = box.w - 8;
    const hgt = 6;
    if (w <= 4) return;
    pixelRect(g, x, y, w, hgt, MIX.deepGray);
    const segments = Math.max(1, Math.floor(w / 4));
    const fraction = maxHp > 0 ? clamp(hp / maxHp, 0, 1) : 0;
    const filled = Math.round(fraction * segments);
    const color = rampColor(HP_STEPS, fraction, VGA.green);
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, x + i * 4, y, 3, hgt, color);
      pixelRect(g, x + i * 4, y, 3, 1, MIX.silverLight);
    }
  }

  private drawWindMeter(g: Phaser.GameObjects.Graphics, box: Box, wind: number): void {
    const x = box.x + 4;
    const y = box.y + 16;
    const w = box.w - 8;
    const hgt = 6;
    if (w <= 8) return;
    pixelRect(g, x, y, w, hgt, MIX.deepGray);
    const mid = x + Math.floor(w / 2);
    pixelRect(g, mid - 1, y - 2, 2, hgt + 4, VGA.white);
    const steps = Math.round(Math.abs(clamp(wind, -10, 10)));
    const color = wind >= 0 ? VGA.cyan : VGA.magenta;
    const room = Math.floor(Math.min(mid - x, x + w - mid - 2) / 4);
    for (let i = 0; i < Math.min(steps, room); i += 1) {
      const sx = wind >= 0 ? mid + 2 + i * 4 : mid - 3 - i * 4;
      pixelRect(g, sx, y, 3, hgt, color);
    }
  }

  /* ------------------------------- dialogs ------------------------------- */

  private syncPickDialog(): void {
    if (this.session.state.phase !== "pick") {
      if (this.shell.isDialogOpen("pick")) this.shell.hideDialog("pick");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    const pick = (char: Character): void => {
      this.shell.hideDialog("pick");
      this.session.pick(char);
      this.updateHud();
    };
    this.shell.showDialog("pick", {
      title: `Choose your fighter \u2014 ${levelLabel(this.session.levelIndex)}`,
      body: h(
        "div",
        {},
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => pick("cat") }, "Cat"),
          h("button", { class: "shell-button", type: "button", onclick: () => pick("dog") }, "Dog"),
        ),
        h("p", {
          class: "shell-cheat-note",
          text: "Cat \u2014 Nine Lives heals 22 HP. Dog \u2014 Power Bark doubles the next hit.",
        }),
      ),
      actions: [
        { label: "Cat", variant: "primary", onClick: () => pick("cat") },
        { label: "Dog", onClick: () => pick("dog") },
      ],
    });
  }

  private queueResult(result: DuelResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.state.phase === "over") this.showResult(result);
    });
  }

  private showResult(result: DuelResult): void {
    const lines: string[] = [
      `${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Target: ${result.target} \u2014 ${result.cleared ? "cleared" : result.reason}`,
      `HP left ${result.hpLeft} \u00b7 ${result.throws} throws`,
    ];
    if (result.cleared) {
      if (result.practice) lines.push("Practice run - progress and stats were not saved.");
      else if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
    } else {
      lines.push("Retry the same level.");
    }

    const actions: DialogAction[] = [];
    if (result.cleared) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.cleared ? "Level clear!" : result.won ? "Target missed" : "Defeat",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
