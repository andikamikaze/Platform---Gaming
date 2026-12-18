/*
 * Phaser view for Cat Crash. Rules, physics, scoring and campaign state live in
 * logic.ts/session.ts; this file draws the side-scrolling arena in the shared
 * VGA pixel style and turns pointer, keyboard and touch-pad input into
 * slingshot shots.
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
  fillPolygon,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  ANCHOR,
  CAM_MAX,
  CATS,
  CAT_KEYS,
  DOG_KINDS,
  GROUND,
  MATS,
  VIEW_H,
  VIEW_W,
  type BlockState,
  type CatType,
  type DogState,
  clamp,
  pullPosition,
  rng32,
  trajectoryPoints,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CatCrashSession, type CatCrashResult } from "./session";

const HUD_INTERVAL_MS = 120;
const C = cartridge("cat-crash");

/* ------------------------------- VGA roles ------------------------------- */

const SKY_BANDS = [VGA.navy, VGA.blue, VGA.cyan] as const;
const SUN = VGA.yellow;
const CLOUD = VGA.white;
const CLOUD_SHADE = MIX.silverLight;
const FAR_HILL = VGA.green;
const FAR_HILL_DEEP = MIX.deepGreen;
const NEAR_HILL = MIX.deepGreen;
const NEAR_HILL_LIGHT = VGA.green;
const GROUND_BASE = MIX.brown;
const GROUND_LIGHT = MIX.brownLight;
const GROUND_DEEP = MIX.deepOlive;
const GRASS = VGA.green;
const GRASS_DEEP = MIX.deepGreen;
const SEAM = VGA.black;

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;

const SLING = MIX.brown;
const SLING_LIGHT = MIX.brownLight;
const SLING_DARK = MIX.deepOlive;
const BAND = C.danger;
const AIM = C.accent;
const REWARD = C.reward;
const RIVAL = C.rival;

const CLOUD_BANKS: ReadonlyArray<readonly [number, number, number]> = [
  [240, 118, 44],
  [620, 92, 58],
  [1120, 128, 46],
  [1520, 96, 62],
];

/* ------------------------------- creature art ------------------------------ */

interface CreatureSkin {
  fill: number;
  light: number;
  dark: number;
  eye: number;
  accent: number;
}

/** VGA skin per cat type; the data colours are snapped onto the palette. */
const CAT_SKINS: Record<CatType, CreatureSkin> = {
  tabby: {
    fill: snapToPalette(CATS.tabby.fill),
    light: VGA.white,
    dark: snapToPalette(CATS.tabby.line),
    eye: VGA.black,
    accent: VGA.olive,
  },
  zip: {
    fill: snapToPalette(CATS.zip.fill),
    light: VGA.gray,
    dark: snapToPalette(CATS.zip.line),
    eye: VGA.cyan,
    accent: VGA.cyan,
  },
  chunk: {
    fill: snapToPalette(CATS.chunk.fill),
    light: VGA.white,
    dark: snapToPalette(CATS.chunk.line),
    eye: VGA.black,
    accent: VGA.gray,
  },
  boom: {
    fill: snapToPalette(CATS.boom.fill),
    light: MIX.silverLight,
    dark: snapToPalette(CATS.boom.line),
    eye: VGA.black,
    accent: C.danger,
  },
};

/** VGA skin per dog kind; boss dogs keep the gold cartridge reward. */
const DOG_SKINS: Record<DogState["kind"], CreatureSkin> = {
  small: {
    fill: snapToPalette(DOG_KINDS.small.fill),
    light: VGA.white,
    dark: snapToPalette(DOG_KINDS.small.line),
    eye: VGA.black,
    accent: VGA.blue,
  },
  bulldog: {
    fill: snapToPalette(DOG_KINDS.bulldog.fill),
    light: VGA.white,
    dark: snapToPalette(DOG_KINDS.bulldog.line),
    eye: VGA.black,
    accent: RIVAL,
  },
  boss: {
    fill: snapToPalette(DOG_KINDS.boss.fill),
    light: VGA.white,
    dark: snapToPalette(DOG_KINDS.boss.line),
    eye: VGA.black,
    accent: REWARD,
  },
};

interface BlockSkin {
  base: number;
  alt: number;
  light: number;
  dark: number;
}

/** Kennel materials as chunky beveled blocks, not flat data colours. */
const BLOCK_SKINS: Record<BlockState["mat"], BlockSkin> = {
  wood: { base: MIX.brown, alt: MIX.brownLight, light: MIX.brownLight, dark: MIX.deepOlive },
  glass: { base: MIX.silverLight, alt: VGA.cyan, light: VGA.white, dark: VGA.teal },
  stone: { base: VGA.gray, alt: VGA.silver, light: VGA.silver, dark: MIX.inkMuted },
};

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

interface AmmoRect {
  type: CatType;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface DragState {
  mode: "aim" | "pan";
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  camStart: number;
}

interface TapState {
  x: number;
  y: number;
  moved: boolean;
}

interface Fx {
  kind: "debris" | "ring" | "streak";
  x: number;
  y: number;
  life: number;
  max: number;
  color: number;
  angle: number;
  pieces: Array<{ dx: number; dy: number; size: number }>;
}

export interface CatCrashSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CatCrashScene extends Phaser.Scene {
  readonly session: CatCrashSession;

  private readonly shell: GameShell;
  private readonly hooks: CatCrashSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private statText: Phaser.GameObjects.Text | null = null;
  private ammoTexts: Phaser.GameObjects.Text[] = [];

  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private uiBottom = 0;

  private camX = 0;
  private camTarget = 0;
  private lastPhase = "aim";
  private clockMs = 0;
  private bgKey = "";

  private levelLine = "";
  private statLine = "";

  private drag: DragState | null = null;
  private tap: TapState | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private hudAccumulator = 0;
  private fxSeed = 1;
  private fx: Fx[] = [];
  private ammoRects: AmmoRect[] = [];

  constructor(shell: GameShell, hooks: CatCrashSceneHooks) {
    super("cat-crash");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatCrashSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onBlockKilled: (block) => this.spawnDebris(block),
      onDogKilled: (dog) => this.spawnDogDebris(dog),
      onExplosion: (x, y) => this.spawnRing(x, y),
      onStreak: (cat) => this.spawnStreak(cat.x, cat.y, Math.atan2(cat.vy, cat.vx)),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY_BANDS[0]);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.uiG = this.add.graphics();

    this.levelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(1, 1);
    this.statText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 1);
    this.ammoTexts = CAT_KEYS.map(() =>
      this.add
        .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
        .setOrigin(0.5, 0.5),
    );

    this.padVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.updateHud();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("wheel", this.handleWheel, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) this.session.advance(dt);
    this.updateCamera(dt);
    this.updateFx(delta);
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
    this.closeDialogs();
    this.camX = 0;
    this.camTarget = 0;
    this.fx = [];
    this.session.restart();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.camX = 0;
    this.camTarget = 0;
    this.fx = [];
    this.session.newGame();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.camX = 0;
    this.camTarget = 0;
    this.fx = [];
    this.session.next();
    this.updateHud();
  }

  goToLevel(index: number): void {
    this.closeDialogs();
    this.camX = 0;
    this.camTarget = 0;
    this.fx = [];
    this.session.cheatGoTo(index);
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.goToLevel(level),
      next: () => this.goToLevel(session.levelIndex + 1),
      prev: () => this.goToLevel(session.levelIndex - 1),
    };
  }

  /* -------------------------------- input -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("wheel", this.handleWheel, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    for (const rect of this.ammoRects) {
      if (
        pointer.x >= rect.x &&
        pointer.x <= rect.x + rect.w &&
        pointer.y >= rect.y &&
        pointer.y <= rect.y + rect.h
      ) {
        this.session.selectCat(rect.type);
        return;
      }
    }
    const world = this.screenToWorld(pointer.x, pointer.y);
    if (this.session.phase === "flight" && this.session.cat) {
      this.tap = { x: world.x, y: world.y, moved: false };
    } else if (
      this.session.phase === "aim" &&
      Math.hypot(world.x - ANCHOR.x, world.y - ANCHOR.y) < 130
    ) {
      this.drag = {
        mode: "aim",
        sx: world.x,
        sy: world.y,
        cx: world.x,
        cy: world.y,
        camStart: this.camTarget,
      };
    } else {
      this.drag = {
        mode: "pan",
        sx: pointer.x,
        sy: pointer.y,
        cx: pointer.x,
        cy: pointer.y,
        camStart: this.camTarget,
      };
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const world = this.screenToWorld(pointer.x, pointer.y);
    if (this.tap && Math.hypot(world.x - this.tap.x, world.y - this.tap.y) > 8) {
      this.tap.moved = true;
    }
    const drag = this.drag;
    if (!drag) return;
    if (drag.mode === "aim") {
      drag.cx = world.x;
      drag.cy = world.y;
      const dx = world.x - drag.sx;
      const dy = world.y - drag.sy;
      const distance = Math.hypot(dx, dy);
      if (distance > 6) {
        this.session.setAim({
          angle: clamp((Math.atan2(dy, -dx) * 180) / Math.PI, 2, 88),
          power: clamp(distance / 220, 0, 1),
        });
      }
    } else {
      this.camTarget = clamp(
        drag.camStart - (pointer.x - drag.sx) / this.viewScale,
        0,
        CAM_MAX,
      );
      this.camX = this.camTarget;
    }
  }

  private handlePointerUp(): void {
    if (this.tap) {
      if (!this.tap.moved) this.useAbility();
      this.tap = null;
    }
    const drag = this.drag;
    if (
      drag &&
      drag.mode === "aim" &&
      Math.hypot(drag.cx - drag.sx, drag.cy - drag.sy) >= 14 &&
      this.session.aim.power >= 0.12
    ) {
      this.fire();
    }
    this.drag = null;
  }

  private handleWheel(
    _pointer: Phaser.Input.Pointer,
    _objects: unknown[],
    deltaX: number,
    deltaY: number,
  ): void {
    if (this.frozen()) return;
    this.camTarget = clamp(this.camTarget + (deltaY + deltaX) * 0.5, 0, CAM_MAX);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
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
    if (code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.frozen()) return;

    const session = this.session;
    if (code === "ArrowUp" || code === "KeyW") {
      event.preventDefault();
      session.adjustAim(2, 0);
    } else if (code === "ArrowDown" || code === "KeyS") {
      event.preventDefault();
      session.adjustAim(-2, 0);
    } else if (code === "ArrowRight") {
      event.preventDefault();
      session.adjustAim(0, 0.04);
    } else if (code === "ArrowLeft") {
      event.preventDefault();
      session.adjustAim(0, -0.04);
    } else if (code === "KeyA") {
      event.preventDefault();
      this.camTarget = clamp(this.camTarget - 60, 0, CAM_MAX);
    } else if (code === "KeyD") {
      event.preventDefault();
      this.camTarget = clamp(this.camTarget + 60, 0, CAM_MAX);
    } else if (code === "Home") {
      this.camTarget = 0;
    } else if (code === "Space") {
      event.preventDefault();
      if (session.phase === "flight") this.useAbility();
      else if (session.phase === "aim") this.fire();
    } else if (code === "Enter") {
      if (session.phase === "levelend") {
        event.preventDefault();
        this.nextLevel();
      } else if (session.phase === "over") {
        event.preventDefault();
        this.restartLevel();
      }
    } else {
      const digit = ["Digit1", "Digit2", "Digit3", "Digit4"].indexOf(code);
      if (digit >= 0) {
        const type = CAT_KEYS[digit];
        if (type) session.selectCat(type);
      }
    }
  }

  private pollPad(delta: number): void {
    const fire = this.shell.consumePress(0, "fire");
    const ability = this.shell.consumePress(0, "ability");
    const cat = this.shell.consumePress(0, "cat");
    const powerUp = this.shell.consumePress(0, "powU");
    const powerDown = this.shell.consumePress(0, "powD");
    const home = this.shell.consumePress(0, "home");
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    if (fire && this.session.phase === "aim") this.fire();
    if (ability) this.useAbility();
    if (cat) this.session.cycleCat();
    if (powerUp) this.session.adjustAim(0, 0.04);
    if (powerDown) this.session.adjustAim(0, -0.04);
    if (home) this.camTarget = 0;

    for (const [control, action] of [
      ["left", "panL"],
      ["right", "panR"],
      ["up", "angU"],
      ["down", "angD"],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) {
        this.padRepeat.delete(control);
        continue;
      }
      const remaining = (this.padRepeat.get(control) ?? 0) - delta;
      if (remaining <= 0) {
        this.padAction(action);
        this.padRepeat.set(control, 90);
      } else {
        this.padRepeat.set(control, remaining);
      }
    }
  }

  private padAction(action: string): void {
    if (action === "panL") this.camTarget = clamp(this.camTarget - 40, 0, CAM_MAX);
    else if (action === "panR") this.camTarget = clamp(this.camTarget + 40, 0, CAM_MAX);
    else if (action === "angU") this.session.adjustAim(2, 0);
    else if (action === "angD") this.session.adjustAim(-2, 0);
  }

  private fire(): void {
    this.session.launch();
  }

  private useAbility(): void {
    this.session.ability();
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
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const padReserve = this.padVisible ? Math.min(190, height * 0.3) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    this.viewScale = Math.max(
      0.05,
      Math.min(width / VIEW_W, usableHeight / VIEW_H),
    );
    this.offsetX = (width - VIEW_W * this.viewScale) / 2;
    this.offsetY = (usableHeight - VIEW_H * this.viewScale) / 2;

    this.uiBottom = Math.round(usableHeight - 8);
    this.levelText?.setPosition(width - 14, this.uiBottom);
    this.statText?.setPosition(14, this.uiBottom);
    this.ammoRects = CAT_KEYS.map((type, index) => ({
      type,
      x: 10 + index * 64,
      y: 6,
      w: 58,
      h: 24,
    }));
    this.ammoTexts.forEach((text, index) => {
      const rect = this.ammoRects[index];
      if (rect) text.setPosition(rect.x + 38, rect.y + rect.h / 2);
    });
    this.bgKey = "";
  }

  private screenToWorld(x: number, y: number): { x: number; y: number } {
    return {
      x: this.camX + (x - this.offsetX) / this.viewScale,
      y: (y - this.offsetY) / this.viewScale,
    };
  }

  private updateCamera(dt: number): void {
    if (this.session.phase === "aim" && this.lastPhase !== "aim") this.camTarget = 0;
    this.lastPhase = this.session.phase;
    const cat = this.session.cat;
    if (this.session.phase === "flight" && cat) {
      this.camTarget = clamp(cat.x - VIEW_W * 0.4, 0, CAM_MAX);
    }
    this.camX += (this.camTarget - this.camX) * Math.min(1, dt * 6);
    if (Math.abs(this.camX - this.camTarget) < 0.5) this.camX = this.camTarget;
  }

  /* ------------------------------- rendering ------------------------------ */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawAim();
    this.drawFx();
    this.drawUi();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const width = Math.round(this.scale.width);
    const height = Math.round(this.scale.height);
    const s = this.viewScale;
    const key = `${Math.round(this.camX)}|${width}|${height}|${Math.round(s * 100)}`;
    if (key === this.bgKey) return;
    this.bgKey = key;
    g.clear();

    const groundY = Math.round(this.offsetY) + Math.round(GROUND * s);

    /* Sky: flat VGA bands stitched with 2px dither seams. */
    const skyH = Math.max(1, groundY);
    for (let index = 0; index < SKY_BANDS.length; index += 1) {
      const top = Math.round((skyH * index) / SKY_BANDS.length);
      const bottom = Math.round((skyH * (index + 1)) / SKY_BANDS.length);
      const color = SKY_BANDS[index] ?? VGA.cyan;
      pixelRect(g, 0, top, width, bottom - top, color);
      if (index > 0) {
        const above = SKY_BANDS[index - 1] ?? VGA.blue;
        ditherFill(g, 0, top - 1, width, 2, above, color, DITHER.check50, 2);
      }
    }

    /* Far parallax layer: sun, clouds and the first hill row. */
    g.save();
    g.translateCanvas(Math.round(this.offsetX - this.camX * 0.25 * s), Math.round(this.offsetY));
    g.scaleCanvas(s, s);
    const sunX = 820;
    const sunY = 86;
    for (let ray = 0; ray < 8; ray += 1) {
      const angle = (ray * Math.PI) / 4;
      pixelRect(
        g,
        Math.round(sunX + Math.cos(angle) * 38) - 2,
        Math.round(sunY + Math.sin(angle) * 38) - 2,
        4,
        4,
        SUN,
      );
    }
    pixelEllipse(g, sunX, sunY, 30, 30, SUN);
    pixelEllipse(g, sunX, sunY, 22, 22, VGA.white);
    for (const [cx, cy, radius] of CLOUD_BANKS) {
      pixelEllipse(g, cx, cy, radius, 13, CLOUD);
      pixelEllipse(g, cx - Math.round(radius * 0.55), cy + 4, Math.round(radius * 0.6), 10, CLOUD);
      pixelEllipse(g, cx + Math.round(radius * 0.55), cy + 4, Math.round(radius * 0.65), 11, CLOUD);
      ditherFill(g, cx - radius, cy + 11, radius * 2, 2, CLOUD, CLOUD_SHADE, DITHER.check50, 2);
    }
    this.fillHill(g, FAR_HILL, FAR_HILL_DEEP, { x: 0, y: GROUND }, [
      [{ x: 300, y: 300 }, { x: 620, y: GROUND }],
      [{ x: 940, y: 640 }, { x: 1300, y: GROUND }],
      [{ x: 1660, y: 300 }, { x: 1760, y: GROUND }],
    ]);
    g.restore();

    /* Near parallax layer: the darker hill row. */
    g.save();
    g.translateCanvas(Math.round(this.offsetX - this.camX * 0.55 * s), Math.round(this.offsetY));
    g.scaleCanvas(s, s);
    this.fillHill(g, NEAR_HILL, NEAR_HILL_LIGHT, { x: 0, y: GROUND }, [
      [{ x: 420, y: 350 }, { x: 860, y: GROUND }],
      [{ x: 1300, y: 590 }, { x: 1760, y: GROUND }],
    ]);
    g.restore();

    /* Ground: grass lip, stitched seams, then dirt with pebble specks. */
    const groundH = Math.max(0, height - groundY);
    if (groundH > 0) {
      pixelRect(g, 0, groundY, width, groundH, GROUND_BASE);
      pixelRect(g, 0, groundY, width, 2, SEAM);
      pixelRect(g, 0, groundY + 2, width, 5, GRASS);
      ditherFill(g, 0, groundY + 7, width, 3, GRASS, GRASS_DEEP, DITHER.check50, 2);
      ditherFill(g, 0, groundY + 10, width, 4, GRASS_DEEP, GROUND_BASE, DITHER.check50, 2);
      ditherFill(g, 0, groundY + 14, width, 6, GROUND_BASE, GROUND_LIGHT, DITHER.check25, 4);
      const speck = rng32(0x9a11);
      for (let index = 0; index < 48; index += 1) {
        const px = Math.floor(speck() * width);
        const py = groundY + 18 + Math.floor(speck() * Math.max(1, groundH - 20));
        const size = 2 + Math.floor(speck() * 3);
        pixelRect(g, px, py, size, 2, index % 3 === 0 ? GROUND_DEEP : GROUND_LIGHT);
      }
    }
  }

  private fillHill(
    g: Phaser.GameObjects.Graphics,
    base: number,
    shade: number,
    start: { x: number; y: number },
    segments: ReadonlyArray<readonly [{ x: number; y: number }, { x: number; y: number }]>,
  ): void {
    const points: Array<[number, number]> = [[start.x, start.y]];
    let from = start;
    for (const [control, to] of segments) {
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16;
        const inv = 1 - t;
        points.push([
          Math.round(inv * inv * from.x + 2 * inv * t * control.x + t * t * to.x),
          Math.round(inv * inv * from.y + 2 * inv * t * control.y + t * t * to.y),
        ]);
      }
      from = to;
    }
    points.push([Math.round(from.x), GROUND + 40], [start.x, GROUND + 40]);
    fillPolygon(
      g,
      points.map(([x, y]) => [x, y + 6] as [number, number]),
      shade,
    );
    fillPolygon(g, points, base);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const s = this.viewScale;
    g.save();
    g.translateCanvas(Math.round(this.offsetX - this.camX * s), Math.round(this.offsetY));
    g.scaleCanvas(s, s);

    this.drawSling(g);

    for (const block of this.session.blocks) {
      if (!block.dead) this.drawBlock(g, block);
    }
    for (const dog of this.session.dogs) {
      if (!dog.dead) this.drawDog(g, dog);
    }

    const cat = this.session.cat;
    if (cat && (this.session.phase === "flight" || this.session.phase === "resolve")) {
      const heading = (Math.atan2(cat.vy, cat.vx) * 180) / Math.PI + 90;
      this.drawCat(g, cat.x, cat.y, heading, cat.type);
    } else if (this.session.phase === "aim") {
      const pull = pullPosition(this.session.aim);
      this.drawBand(g, pull.x, pull.y);
      this.drawCat(g, pull.x, pull.y, 0, this.session.selected);
    }

    if (cat && cat.y < 6 && this.session.phase === "flight") {
      const x = clamp(cat.x, this.camX + 16, this.camX + VIEW_W - 16);
      this.drawArrow(g, Math.round(x), 8);
    }
    g.restore();
  }

  private drawSling(g: Phaser.GameObjects.Graphics): void {
    const x = ANCHOR.x;
    const y = ANCHOR.y;
    const footY = GROUND;
    pixelEllipse(g, x, footY - 2, 24, 6, MIX.deepOlive);
    pixelRect(g, x - 6, y + 14, 12, footY - y - 14, SLING);
    pixelRect(g, x - 6, y + 14, 2, footY - y - 14, SLING_LIGHT);
    pixelRect(g, x + 4, y + 14, 2, footY - y - 14, SLING_DARK);
    pixelRect(g, x - 9, footY - 10, 18, 10, SLING_DARK);
    pixelLine(g, x, y + 24, x - 15, y, SLING, 4);
    pixelLine(g, x, y + 24, x + 15, y, SLING, 4);
    pixelLine(g, x - 2, y + 22, x - 16, y + 1, SLING_LIGHT, 2);
    pixelLine(g, x + 2, y + 22, x + 16, y + 1, SLING_DARK, 2);
    pixelRect(g, x - 18, y - 2, 4, 4, BAND);
    pixelRect(g, x + 14, y - 2, 4, 4, BAND);
  }

  private drawBand(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    pixelLine(g, ANCHOR.x - 15, ANCHOR.y, px, py, BAND, 2);
    pixelLine(g, ANCHOR.x + 15, ANCHOR.y, px, py, BAND, 2);
    pixelRect(g, px - 2, py - 3, 4, 6, MIX.deepMaroon);
    pixelRect(g, px - 1, py - 2, 2, 2, VGA.red);
  }

  private drawBlock(g: Phaser.GameObjects.Graphics, block: BlockState): void {
    const skin = BLOCK_SKINS[block.mat];
    const x = Math.round(block.x);
    const y = Math.round(block.y);
    const w = Math.round(block.w);
    const h = Math.round(block.h);
    if (w <= 0 || h <= 0) return;
    const t = w >= 20 && h >= 20 ? 2 : 1;

    pixelRect(g, x, y, w, h, skin.base);
    if (w > t * 2 + 2 && h > t * 2 + 2) {
      ditherFill(g, x + t, y + t, w - t * 2, h - t * 2, skin.base, skin.alt, DITHER.check25, 4);
    }

    /* Raised bevel: light top/left, shaded bottom/right. */
    pixelRect(g, x, y, w, t, skin.light);
    pixelRect(g, x, y, t, h, skin.light);
    pixelRect(g, x, y + h - t, w, t, skin.dark);
    pixelRect(g, x + w - t, y, t, h, skin.dark);

    /* 1px black seam keeps every material readable on the sky. */
    pixelRect(g, x, y, w, 1, SEAM);
    pixelRect(g, x, y, 1, h, SEAM);
    pixelRect(g, x, y + h - 1, w, 1, SEAM);
    pixelRect(g, x + w - 1, y, 1, h, SEAM);

    if (block.mat === "wood") {
      for (let grain = y + 6; grain < y + h - 3; grain += 7) {
        pixelRect(g, x + 2, grain, w - 4, 1, skin.dark);
      }
    } else if (block.mat === "glass") {
      pixelLine(g, x + 3, y + h - 4, x + Math.min(w - 3, 10), y + 3, VGA.white, 1);
    } else {
      for (let chip = 0; chip < 3; chip += 1) {
        const cx = x + 3 + ((chip * 7 + x) % Math.max(1, w - 6));
        const cy = y + 4 + ((chip * 5 + y) % Math.max(1, h - 6));
        pixelRect(g, cx, cy, 2, 2, skin.dark);
      }
    }

    if (block.hp < block.max) {
      const crack = w > 10 ? x + Math.floor(w / 2) : x + 2;
      pixelLine(g, crack, y + 2, crack - 3, y + Math.floor(h * 0.45), SEAM, 1);
      pixelLine(g, crack - 3, y + Math.floor(h * 0.45), crack + 2, y + Math.floor(h * 0.7), SEAM, 1);
      if (h > 20) {
        pixelLine(g, crack + 2, y + Math.floor(h * 0.7), crack - 2, y + h - 3, SEAM, 1);
      }
    }
    if (block.cool > 0 && Math.floor(this.clockMs / 50) % 2 === 0) {
      pixelRect(g, x, y, w, 2, VGA.white);
    }
  }

  private drawDog(g: Phaser.GameObjects.Graphics, dog: DogState): void {
    const skin = DOG_SKINS[dog.kind];
    const r = dog.r;
    const x = Math.round(dog.x);
    const y = Math.round(dog.y);
    const flash = dog.cool > 0 && Math.floor(this.clockMs / 60) % 2 === 0;
    const fill = flash ? VGA.white : skin.fill;

    g.save();
    g.translateCanvas(x, y);

    /* Floppy ears behind the head. */
    pixelEllipse(g, -r + 3, 0, 5, 7, skin.dark);
    pixelEllipse(g, r - 3, 0, 5, 7, skin.dark);
    pixelEllipse(g, -r + 3, 1, 3, 5, skin.fill);
    pixelEllipse(g, r - 3, 1, 3, 5, skin.fill);

    /* Head: dark outline, fill and a two-step bevel highlight. */
    pixelEllipse(g, 0, 0, r, r - 1, skin.dark);
    pixelEllipse(g, 0, -1, r - 2, r - 3, fill);
    pixelEllipse(g, -2, -3, Math.max(2, r - 6), Math.max(1, r - 8), skin.light);

    /* Muzzle, nose and mouth. */
    const muzzle = Math.max(3, Math.round(r * 0.55));
    pixelEllipse(g, 0, Math.round(r * 0.35), muzzle, Math.max(2, Math.round(r * 0.3)), VGA.white);
    pixelRect(g, -2, Math.round(r * 0.25), 4, 3, SEAM);
    pixelRect(g, -1, Math.round(r * 0.25) + 3, 2, 2, SEAM);

    /* Eyes with a 1px glint; bulldogs get a heavy brow. */
    const eyeX = Math.max(3, Math.round(r * 0.42));
    pixelRect(g, -eyeX - 1, -3, 2, 3, skin.eye);
    pixelRect(g, eyeX - 1, -3, 2, 3, skin.eye);
    pixelRect(g, -eyeX - 1, -3, 1, 1, VGA.white);
    pixelRect(g, eyeX - 1, -3, 1, 1, VGA.white);
    if (dog.kind === "bulldog") {
      pixelRect(g, -eyeX - 2, -5, 5, 1, skin.dark);
      pixelRect(g, eyeX - 2, -5, 5, 1, skin.dark);
    }

    /* Collar in the cartridge accent, with a small gold tag. */
    pixelRect(g, -r + 3, r - 4, r * 2 - 6, 3, skin.accent);
    pixelRect(g, -r + 3, r - 4, r * 2 - 6, 1, VGA.white);
    pixelRect(g, -1, r - 1, 3, 3, REWARD);

    /* Boss crown. */
    if (dog.kind === "boss") {
      const crownY = -r - 4;
      pixelRect(g, -8, crownY, 16, 4, REWARD);
      pixelRect(g, -8, crownY - 3, 3, 3, REWARD);
      pixelRect(g, -1, crownY - 5, 3, 5, REWARD);
      pixelRect(g, 6, crownY - 3, 3, 3, REWARD);
      pixelRect(g, -7, crownY, 14, 1, VGA.white);
    }
    g.restore();

    /* HP pips above the head. */
    if (dog.hp < dog.max || dog.kind === "boss") {
      const pipW = 4;
      const total = dog.max * (pipW + 2) - 2;
      const startX = x - Math.round(total / 2);
      const pipY = y - r - (dog.kind === "boss" ? 16 : 10);
      for (let index = 0; index < dog.max; index += 1) {
        const filled = index < dog.hp;
        pixelRect(g, startX + index * (pipW + 2), pipY, pipW, 3, filled ? REWARD : MIX.deepGray);
        if (filled) pixelRect(g, startX + index * (pipW + 2), pipY, pipW, 1, VGA.white);
      }
    }
  }

  private drawCat(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angleDeg: number,
    type: CatType,
  ): void {
    const spec = CATS[type];
    const skin = CAT_SKINS[type];
    const r = spec.r;
    const angle = Math.round(angleDeg / 15) * 15;

    g.save();
    g.translateCanvas(Math.round(x), Math.round(y));
    g.rotateCanvas((angle * Math.PI) / 180);

    /* Stepped tail behind the body. */
    pixelLine(g, -r + 1, 3, -r - 5, 1, skin.dark, 2);
    pixelLine(g, -r - 5, 1, -r - 9, -4, skin.dark, 2);
    pixelRect(g, -r - 10, -5, 2, 2, skin.fill);

    /* Stepped ears above the head. */
    for (const side of [-1, 1] as const) {
      const ex = side < 0 ? -r + 2 : r - 4;
      pixelRect(g, ex, -r, 3, 4, skin.dark);
      pixelRect(g, ex + (side < 0 ? 1 : 0), -r - 2, 2, 3, skin.dark);
      pixelRect(g, ex + 1, -r + 1, 1, 2, skin.fill);
    }

    /* Body: outline, fill and a top-left bevel highlight. */
    pixelEllipse(g, 0, 0, r, r - 1, skin.dark);
    pixelEllipse(g, 0, -1, r - 2, r - 3, skin.fill);
    pixelEllipse(g, -2, -3, Math.max(2, r - 6), Math.max(1, r - 8), skin.light);

    /* Face. */
    const eyeX = Math.max(3, Math.round(r * 0.3));
    pixelRect(g, -eyeX - 1, -2, 2, 3, skin.eye);
    pixelRect(g, eyeX - 1, -2, 2, 3, skin.eye);
    pixelRect(g, -eyeX - 1, -2, 1, 1, VGA.white);
    pixelRect(g, eyeX - 1, -2, 1, 1, VGA.white);
    pixelRect(g, -1, 2, 3, 1, skin.dark);
    const whisker = type === "boom" ? skin.dark : VGA.white;
    pixelRect(g, -r + 1, 1, 3, 1, whisker);
    pixelRect(g, r - 3, 1, 3, 1, whisker);

    /* Type marks keep the four cats readable at flight speed. */
    if (type === "tabby") {
      for (let stripe = 0; stripe < 3; stripe += 1) {
        pixelRect(g, -r + 3 + stripe * 3, -r + 5 + stripe * 2, 2, 3, skin.dark);
      }
    } else if (type === "zip") {
      pixelRect(g, -2, -r + 4, 2, 2, skin.accent);
      pixelRect(g, 0, -r + 6, 2, 2, skin.accent);
      pixelRect(g, -2, -r + 8, 2, 2, skin.accent);
    } else if (type === "chunk") {
      pixelRect(g, -r + 2, -r + 3, r * 2 - 4, 2, skin.dark);
    } else {
      pixelLine(g, 0, -r + 1, 3, -r - 4, skin.dark, 2);
      pixelRect(g, 2, -r - 7, 3, 3, REWARD);
      pixelRect(g, 4, -r - 8, 1, 1, VGA.white);
    }
    g.restore();
  }

  private drawArrow(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const rows = [9, 7, 5, 3, 1];
    rows.forEach((w, index) => {
      const px = x - Math.floor(w / 2);
      const py = y + index * 3;
      pixelRect(g, px + 1, py + 1, w, 3, SEAM);
      pixelRect(g, px, py, w, 3, REWARD);
    });
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    if (this.session.phase !== "aim") return;
    const s = this.viewScale;
    g.save();
    g.translateCanvas(Math.round(this.offsetX - this.camX * s), Math.round(this.offsetY));
    g.scaleCanvas(s, s);
    const points = trajectoryPoints(this.session.aim, {
      power: this.session.cheats.power,
      longArc: this.session.cheats.arc,
    });
    points.forEach((point, index) => {
      if (index < 2) return;
      const size = index < 8 ? 3 : 2;
      const px = Math.round(point.x - size / 2);
      const py = Math.round(point.y - size / 2);
      pixelRect(g, px - 1, py - 1, size + 2, size + 2, SEAM);
      pixelRect(g, px, py, size, size, index % 3 === 0 ? VGA.white : AIM);
    });
    g.restore();
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.viewScale;
    g.save();
    g.translateCanvas(Math.round(this.offsetX - this.camX * s), Math.round(this.offsetY));
    g.scaleCanvas(s, s);
    for (const fx of this.fx) {
      const k = Math.max(0, Math.min(1, fx.life / fx.max));
      if (fx.kind === "debris") {
        for (const piece of fx.pieces) {
          const px = Math.round(fx.x + piece.dx);
          const py = Math.round(fx.y + piece.dy);
          const size = Math.max(2, Math.round(piece.size));
          pixelRect(g, px, py, size, size, SEAM);
          pixelRect(g, px, py, size - 1, size - 1, fx.color);
          if (k > 0.5) pixelRect(g, px, py, size - 1, 1, VGA.white);
        }
      } else if (fx.kind === "ring") {
        const radius = Math.round(18 + (1 - k) * 46);
        pixelEllipseOutline(
          g,
          Math.round(fx.x),
          Math.round(fx.y),
          radius,
          Math.max(4, Math.round(radius * 0.7)),
          k > 0.45 ? VGA.yellow : VGA.white,
          2,
        );
        if (k > 0.6) {
          pixelEllipseOutline(
            g,
            Math.round(fx.x),
            Math.round(fx.y),
            radius - 8,
            Math.max(3, Math.round((radius - 8) * 0.7)),
            VGA.red,
            2,
          );
        }
      } else {
        for (let step = 0; step < 3; step += 1) {
          const distance = 14 + step * 12;
          pixelRect(
            g,
            Math.round(fx.x - Math.cos(fx.angle) * distance),
            Math.round(fx.y + Math.sin(fx.angle) * distance),
            3,
            3,
            step === 0 ? VGA.white : fx.color,
          );
        }
      }
    }
    g.restore();
  }

  private drawUi(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();

    /* Ammo belt: one beveled slot per cat type, pressed while selected. */
    CAT_KEYS.forEach((type, index) => {
      const rect = this.ammoRects[index];
      if (!rect) return;
      const selected = this.session.selected === type;
      const count = this.session.ammo[type];
      const disabled =
        this.session.phase !== "aim" || (count <= 0 && !this.session.cheats.ammo);
      bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
        fill: selected ? TITLE : CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
        raised: !selected,
      });
      const wellX = rect.x + 3;
      const wellY = rect.y + 3;
      const wellW = 20;
      const wellH = rect.h - 6;
      wellRect(
        g,
        wellX,
        wellY,
        wellW,
        wellH,
        selected ? TITLE_DEEP : disabled ? MIX.silverLight : PAPER,
        {
          light: selected ? VGA.blue : CHROME_LIGHT,
          dark: selected ? SEAM : CHROME_DARK,
          thickness: 1,
        },
      );
      this.drawCatToken(
        g,
        wellX + Math.floor(wellW / 2),
        wellY + Math.floor(wellH / 2),
        type,
        disabled,
        selected,
      );
    });

    /* Status strip: two sunken readout wells over the arena floor. */
    const screenW = Math.round(this.scale.width);
    const levelW = this.readoutWidth(this.levelLine, screenW);
    const statW = this.readoutWidth(this.statLine, screenW);
    wellRect(g, screenW - 12 - levelW, this.uiBottom - 14, levelW, 16, PAPER, { thickness: 1 });
    wellRect(g, 10, this.uiBottom - 14, statW, 16, PAPER, { thickness: 1 });
  }

  private readoutWidth(text: string, screenW: number): number {
    return Math.min(Math.round(screenW * 0.44), Math.max(48, text.length * 7 + 10));
  }

  private drawCatToken(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    type: CatType,
    muted: boolean,
    onDark: boolean,
  ): void {
    const skin = CAT_SKINS[type];
    const fill = muted ? MIX.inkMuted : skin.fill;
    const dark = muted ? MIX.deepGray : skin.dark;
    const eye = muted ? MIX.deepGray : onDark ? VGA.white : SEAM;
    pixelRect(g, cx - 6, cy - 6, 3, 4, dark);
    pixelRect(g, cx + 3, cy - 6, 3, 4, dark);
    pixelRect(g, cx - 5, cy - 5, 1, 2, fill);
    pixelRect(g, cx + 4, cy - 5, 1, 2, fill);
    pixelEllipse(g, cx, cy, 6, 5, dark);
    pixelEllipse(g, cx, cy - 1, 5, 4, fill);
    pixelRect(g, cx - 3, cy - 1, 2, 2, eye);
    pixelRect(g, cx + 2, cy - 1, 2, 2, eye);
    pixelRect(g, cx - 1, cy + 2, 2, 1, dark);
  }

  /* ---------------------------------- FX ---------------------------------- */

  private spawnDebris(block: BlockState): void {
    const random = rng32(this.fxSeed);
    this.fxSeed += 1;
    const pieces = Array.from({ length: 4 }, () => ({
      dx: random() * block.w,
      dy: random() * block.h,
      size: 4 + random() * 4,
    }));
    this.fx.push({
      kind: "debris",
      x: block.x,
      y: block.y,
      life: 0.65,
      max: 0.65,
      color: BLOCK_SKINS[block.mat].base,
      angle: 0,
      pieces,
    });
    this.popText(block.x + block.w / 2, block.y, `+${MATS[block.mat].score}`);
  }

  private spawnDogDebris(dog: DogState): void {
    const random = rng32(this.fxSeed);
    this.fxSeed += 1;
    const pieces = Array.from({ length: 4 }, () => ({
      dx: random() * dog.r * 2,
      dy: random() * dog.r * 2,
      size: 4 + random() * 4,
    }));
    this.fx.push({
      kind: "debris",
      x: dog.x - dog.r,
      y: dog.y - dog.r,
      life: 0.65,
      max: 0.65,
      color: DOG_SKINS[dog.kind].fill,
      angle: 0,
      pieces,
    });
    this.popText(dog.x, dog.y - dog.r, `+${DOG_KINDS[dog.kind].score}`);
  }

  private spawnRing(x: number, y: number): void {
    this.fx.push({ kind: "ring", x, y, life: 0.5, max: 0.5, color: REWARD, angle: 0, pieces: [] });
  }

  private spawnStreak(x: number, y: number, angle: number): void {
    this.fx.push({
      kind: "streak",
      x,
      y,
      life: 0.45,
      max: 0.45,
      color: AIM,
      angle,
      pieces: [],
    });
  }

  private updateFx(deltaMs: number): void {
    const dt = deltaMs / 1000;
    for (const fx of this.fx) fx.life -= dt;
    this.fx = this.fx.filter((fx) => fx.life > 0);
  }

  private popText(x: number, y: number, text: string): void {
    const screen = {
      x: Math.round(this.offsetX + (x - this.camX) * this.viewScale),
      y: Math.round(this.offsetY + y * this.viewScale),
    };
    const label = this.add
      .text(screen.x, screen.y, text, {
        ...pixelTextStyle(14, hex(REWARD), { bold: true }),
        stroke: hex(SEAM),
        strokeThickness: 2,
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: label,
      y: screen.y - 28,
      alpha: 0,
      duration: 700,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => label.destroy(),
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.phase === "aim") return "Your turn";
    if (session.phase === "flight") return "In flight";
    if (session.phase === "resolve") return "Resolving";
    if (session.phase === "levelend") return "Level cleared";
    return "Out of ammo";
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip(
      "ammo",
      `${session.ammo.tabby}\u00b7${session.ammo.zip}\u00b7${session.ammo.chunk}\u00b7${session.ammo.boom}`,
    );
    this.shell.setChip("status", this.statusText());

    const screenW = Math.round(this.scale.width);
    const budget = Math.max(8, Math.floor((screenW * 0.44 - 10) / 7));
    this.levelLine = truncate(
      `L${session.levelIndex}${session.endless ? "+" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${session.level.name}`,
      budget,
    );
    this.levelText?.setText(this.levelLine);
    this.statLine = truncate(
      `${Math.round(session.aim.angle)}\u00b0 \u00b7 ${Math.round(session.aim.power * 100)}% \u00b7 ${session.selected}`,
      budget,
    );
    this.statText?.setText(this.statLine);

    CAT_KEYS.forEach((type, index) => {
      const text = this.ammoTexts[index];
      if (!text) return;
      const count = session.ammo[type];
      const disabled = session.phase !== "aim" || (count <= 0 && !session.cheats.ammo);
      const selected = session.selected === type;
      text.setText(session.cheats.ammo ? "\u221e" : String(count));
      text.setColor(hex(selected ? VGA.white : disabled ? MIX.inkMuted : INK));
    });
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: CatCrashResult): void {
    this.updateHud();
    const title = result.cleared
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level cleared"
      : "Out of ammo";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? " (Endless)" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Score ${result.score} \u00b7 Best ${result.best}${result.newBest ? " (new best!)" : ""}`,
    ];
    if (result.cleared) {
      lines.push("Clear bonus +1000, plus +250 per spare cat.");
      if (result.campaignComplete) lines.push("Endless 101+ unlocked.");
      else if (result.endless) lines.push("The yard keeps going\u2026");
    } else {
      lines.push(`${result.dogsLeft} dog(s) survived.`);
    }

    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({
        label: "Try again",
        variant: "primary",
        onClick: () => this.restartLevel(),
      });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { class: "shell-cheat-note", text: line }))),
      actions,
    });
  }
}
