/*
 * Phaser view for Cat Crash. Rules, physics, scoring and campaign state live in
 * logic.ts/session.ts; this file draws the side-scrolling arena and turns
 * pointer, keyboard and touch-pad input into slingshot shots.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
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
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

const SKY = 0xf8fafc;
const SUN = 0xfde68a;
const CLOUD_FILL = 0xffffff;
const CLOUD_LINE = 0xeef2f7;
const FAR_HILL = 0xf1f5f9;
const NEAR_HILL = 0xe9edf2;
const GROUND_FILL = 0xeceae7;
const GROUND_LINE = 0xd6d3d1;
const SLING = 0x78716c;
const BAND = 0xef4444;
const AIM_DOT = 0xa8a29e;
const SELECT = 0x4f46e5;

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

function hexColor(color: string): number {
  return parseInt(color.slice(1), 16);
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

  private camX = 0;
  private camTarget = 0;
  private lastPhase = "aim";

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
    this.cameras.main.setBackgroundColor(SKY);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.uiG = this.add.graphics();

    this.levelText = this.add
      .text(0, 0, "", { fontFamily: MONO, fontSize: "11px", color: "#475569", fontStyle: "bold" })
      .setOrigin(1, 1);
    this.statText = this.add
      .text(0, 0, "", { fontFamily: MONO, fontSize: "11px", color: "#475569", fontStyle: "bold" })
      .setOrigin(0, 1);
    this.ammoTexts = CAT_KEYS.map(() =>
      this.add
        .text(0, 0, "", { fontFamily: MONO, fontSize: "11px", color: "#1f2937", fontStyle: "bold" })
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
    this.session.goTo(index);
    this.updateHud();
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

    const uiBottom = usableHeight - 8;
    this.levelText?.setPosition(width - 10, uiBottom);
    this.statText?.setPosition(10, uiBottom);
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
    const width = this.scale.width;
    const height = this.scale.height;
    const s = this.viewScale;
    g.clear();
    g.fillStyle(SKY, 1);
    g.fillRect(0, 0, width, height);

    g.save();
    g.translateCanvas(this.offsetX - this.camX * 0.25 * s, this.offsetY);
    g.scaleCanvas(s, s);
    g.fillStyle(SUN, 1);
    g.fillCircle(820, 86, 30);
    g.fillStyle(CLOUD_FILL, 1);
    g.lineStyle(2, CLOUD_LINE, 1);
    for (const [cx, cy, w] of [
      [240, 120, 90],
      [620, 90, 120],
      [1120, 130, 100],
      [1520, 95, 130],
    ] as const) {
      g.fillEllipse(cx, cy, w * 2, 36);
      g.strokeEllipse(cx, cy, w * 2, 36);
    }
    this.fillHill(
      g,
      FAR_HILL,
      { x: 0, y: GROUND },
      [
        [{ x: 300, y: 300 }, { x: 620, y: GROUND }],
        [{ x: 940, y: 640 }, { x: 1300, y: GROUND }],
        [{ x: 1660, y: 300 }, { x: 1760, y: GROUND }],
      ],
    );
    g.restore();

    g.save();
    g.translateCanvas(this.offsetX - this.camX * 0.55 * s, this.offsetY);
    g.scaleCanvas(s, s);
    this.fillHill(
      g,
      NEAR_HILL,
      { x: 0, y: GROUND },
      [
        [{ x: 420, y: 350 }, { x: 860, y: GROUND }],
        [{ x: 1300, y: 590 }, { x: 1760, y: GROUND }],
      ],
    );
    g.restore();

    const groundY = this.offsetY + GROUND * s;
    g.fillStyle(GROUND_FILL, 1);
    g.fillRect(0, groundY, width, Math.max(0, height - groundY));
    g.lineStyle(2, GROUND_LINE, 1);
    g.lineBetween(0, groundY, width, groundY);
  }

  private fillHill(
    g: Phaser.GameObjects.Graphics,
    color: number,
    start: { x: number; y: number },
    segments: ReadonlyArray<readonly [{ x: number; y: number }, { x: number; y: number }]>,
  ): void {
    const points: Phaser.Math.Vector2[] = [new Phaser.Math.Vector2(start.x, start.y)];
    let from = start;
    for (const [control, to] of segments) {
      for (let step = 1; step <= 16; step += 1) {
        const t = step / 16;
        const inv = 1 - t;
        points.push(
          new Phaser.Math.Vector2(
            inv * inv * from.x + 2 * inv * t * control.x + t * t * to.x,
            inv * inv * from.y + 2 * inv * t * control.y + t * t * to.y,
          ),
        );
      }
      from = to;
    }
    points.push(new Phaser.Math.Vector2(from.x, GROUND + 40));
    points.push(new Phaser.Math.Vector2(start.x, GROUND + 40));
    g.fillStyle(color, 1);
    g.fillPoints(points, true);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const s = this.viewScale;
    g.save();
    g.translateCanvas(this.offsetX - this.camX * s, this.offsetY);
    g.scaleCanvas(s, s);

    g.lineStyle(7, SLING, 1);
    g.beginPath();
    g.moveTo(ANCHOR.x, GROUND);
    g.lineTo(ANCHOR.x, ANCHOR.y + 12);
    g.moveTo(ANCHOR.x - 12, ANCHOR.y);
    g.lineTo(ANCHOR.x, ANCHOR.y + 12);
    g.lineTo(ANCHOR.x + 12, ANCHOR.y);
    g.strokePath();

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
      this.drawCat(g, pull.x, pull.y, 0, this.session.selected);
    }

    if (cat && cat.y < 6 && this.session.phase === "flight") {
      const x = clamp(cat.x, this.camX + 16, this.camX + VIEW_W - 16);
      g.fillStyle(SLING, 1);
      g.fillTriangle(x, 8, x - 7, 20, x + 7, 20);
    }
    g.restore();
  }

  private drawBlock(g: Phaser.GameObjects.Graphics, block: BlockState): void {
    const spec = MATS[block.mat];
    const fill = hexColor(spec.fill);
    const line = hexColor(spec.line);
    g.fillStyle(fill, block.mat === "glass" ? 0.8 : 1);
    g.fillRect(block.x, block.y, block.w, block.h);
    g.lineStyle(1.6, line, 1);
    g.strokeRect(block.x, block.y, block.w, block.h);
    if (block.hp < block.max) {
      g.lineStyle(1.2, line, 0.7);
      g.lineBetween(block.x + 3, block.y + block.h - 3, block.x + block.w - 3, block.y + 3);
    }
  }

  private drawDog(g: Phaser.GameObjects.Graphics, dog: DogState): void {
    const spec = DOG_KINDS[dog.kind];
    const fill = hexColor(spec.fill);
    const line = hexColor(spec.line);
    g.save();
    g.translateCanvas(dog.x, dog.y);
    g.lineStyle(3, line, 1);
    g.beginPath();
    g.moveTo(-dog.r * 0.7, -dog.r * 0.55);
    g.lineTo(-dog.r * 0.95, -dog.r * 0.9);
    g.moveTo(dog.r * 0.7, -dog.r * 0.55);
    g.lineTo(dog.r * 0.95, -dog.r * 0.9);
    g.strokePath();
    g.fillStyle(fill, 1);
    g.fillCircle(0, 0, dog.r);
    g.lineStyle(2, line, 1);
    g.strokeCircle(0, 0, dog.r);
    if (spec.gold) {
      g.fillStyle(0xf59e0b, 1);
      g.fillTriangle(-8, -dog.r - 1, -5, -dog.r - 7, 0, -dog.r - 3);
      g.fillTriangle(0, -dog.r - 3, 5, -dog.r - 7, 8, -dog.r - 1);
    }
    g.fillStyle(0x292524, 1);
    g.fillCircle(-dog.r * 0.32, -2, 1.8);
    g.fillCircle(dog.r * 0.32, -2, 1.8);
    g.fillStyle(line, 1);
    g.fillEllipse(0, dog.r * 0.35, 9, 6.4);
    if (dog.hp < dog.max) {
      g.fillStyle(0xe7e5e4, 1);
      g.fillRect(-dog.r, -dog.r - 8, dog.r * 2, 3);
      g.fillStyle(0xef4444, 1);
      g.fillRect(-dog.r, -dog.r - 8, dog.r * 2 * Math.max(0, dog.hp / dog.max), 3);
    }
    g.restore();
  }

  private drawCat(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    angleDeg: number,
    type: CatType,
  ): void {
    const spec = CATS[type];
    const r = spec.r;
    const fill = hexColor(spec.fill);
    const line = hexColor(spec.line);
    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas((angleDeg * Math.PI) / 180);
    g.lineStyle(3, line, 1);
    g.beginPath();
    g.moveTo(-r * 0.7, 2);
    g.lineTo(-r * 0.7 - 8, 11);
    g.strokePath();
    g.fillStyle(fill, 1);
    g.fillCircle(0, 0, r);
    g.lineStyle(2, line, 1);
    g.strokeCircle(0, 0, r);
    g.fillTriangle(-r * 0.7, -r * 0.4, -r * 0.7 - 2, -r * 0.4 - 7, -r * 0.7 + 6, -r * 0.4 - 3);
    g.fillTriangle(r * 0.7, -r * 0.4, r * 0.7 + 2, -r * 0.4 - 7, r * 0.7 - 6, -r * 0.4 - 3);
    g.fillStyle(0x0b1020, 1);
    g.fillCircle(-4, -1, 1.8);
    g.fillCircle(4, -1, 1.8);
    g.restore();
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    if (this.session.phase !== "aim") return;
    const s = this.viewScale;
    const pull = pullPosition(this.session.aim);
    g.save();
    g.translateCanvas(this.offsetX - this.camX * s, this.offsetY);
    g.scaleCanvas(s, s);
    g.lineStyle(3, BAND, 1);
    g.beginPath();
    g.moveTo(ANCHOR.x - 12, ANCHOR.y);
    g.lineTo(pull.x, pull.y);
    g.lineTo(ANCHOR.x + 12, ANCHOR.y);
    g.strokePath();
    const points = trajectoryPoints(this.session.aim, {
      power: this.session.cheats.power,
      longArc: this.session.cheats.arc,
    });
    points.forEach((point, index) => {
      g.fillStyle(AIM_DOT, 0.65);
      g.fillCircle(point.x, point.y, Math.max(1.4, 3 - index * 0.06));
    });
    g.restore();
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.viewScale;
    g.save();
    g.translateCanvas(this.offsetX - this.camX * s, this.offsetY);
    g.scaleCanvas(s, s);
    for (const fx of this.fx) {
      const alpha = Math.max(0, Math.min(1, fx.life / fx.max));
      if (fx.kind === "debris") {
        g.fillStyle(fx.color, 0.85 * alpha);
        for (const piece of fx.pieces) {
          g.fillRect(fx.x + piece.dx, fx.y + piece.dy, piece.size, piece.size);
        }
      } else if (fx.kind === "ring") {
        g.lineStyle(5, fx.color, alpha);
        g.strokeCircle(fx.x, fx.y, 46 * (1.2 - alpha * 0.5));
      } else {
        g.lineStyle(4, fx.color, alpha);
        g.lineBetween(
          fx.x,
          fx.y,
          fx.x - Math.cos(fx.angle) * 42,
          fx.y + Math.sin(fx.angle) * 42,
        );
      }
    }
    g.restore();
  }

  private drawUi(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();
    CAT_KEYS.forEach((type, index) => {
      const rect = this.ammoRects[index];
      if (!rect) return;
      const selected = this.session.selected === type;
      const count = this.session.ammo[type];
      const disabled =
        this.session.phase !== "aim" || (count <= 0 && !this.session.cheats.ammo);
      g.fillStyle(0xffffff, 0.94);
      g.fillRoundedRect(rect.x, rect.y, rect.w, rect.h, 9);
      g.lineStyle(selected ? 2 : 1, selected ? SELECT : 0x94a3b8, selected ? 1 : 0.5);
      g.strokeRoundedRect(rect.x, rect.y, rect.w, rect.h, 9);
      const spec = CATS[type];
      g.fillStyle(hexColor(spec.fill), disabled ? 0.4 : 1);
      g.fillCircle(rect.x + 14, rect.y + rect.h / 2, 6);
      g.lineStyle(1.4, hexColor(spec.line), disabled ? 0.4 : 1);
      g.strokeCircle(rect.x + 14, rect.y + rect.h / 2, 6);
    });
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
      color: hexColor(MATS[block.mat].fill),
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
      color: hexColor(DOG_KINDS[dog.kind].fill),
      angle: 0,
      pieces,
    });
    this.popText(dog.x, dog.y - dog.r, `+${DOG_KINDS[dog.kind].score}`);
  }

  private spawnRing(x: number, y: number): void {
    this.fx.push({ kind: "ring", x, y, life: 0.5, max: 0.5, color: 0xf59e0b, angle: 0, pieces: [] });
  }

  private spawnStreak(x: number, y: number, angle: number): void {
    this.fx.push({
      kind: "streak",
      x,
      y,
      life: 0.45,
      max: 0.45,
      color: 0x94a3b8,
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
      x: this.offsetX + (x - this.camX) * this.viewScale,
      y: this.offsetY + y * this.viewScale,
    };
    const label = this.add
      .text(screen.x, screen.y, text, {
        fontFamily: MONO,
        fontSize: "13px",
        color: "#b45309",
        fontStyle: "bold",
        stroke: "#ffffff",
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: label,
      y: screen.y - 28,
      alpha: 0,
      duration: 850,
      ease: "Cubic.easeOut",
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
      `${session.ammo.tabby}·${session.ammo.zip}·${session.ammo.chunk}·${session.ammo.boom}`,
    );
    this.shell.setChip("status", this.statusText());
    this.levelText?.setText(
      `L${session.levelIndex}${session.endless ? "+" : `/${CAMPAIGN_LEVELS}`} · ${session.level.name}`,
    );
    this.statText?.setText(
      `${Math.round(session.aim.angle)}° · ${Math.round(session.aim.power * 100)}% · ${session.selected}`,
    );
    CAT_KEYS.forEach((type, index) => {
      const text = this.ammoTexts[index];
      if (!text) return;
      const count = session.ammo[type];
      const disabled = session.phase !== "aim" || (count <= 0 && !session.cheats.ammo);
      text.setText(session.cheats.ammo ? "∞" : String(count));
      text.setColor(disabled ? "#94a3b8" : "#1f2937");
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
      `Level ${result.level}${result.endless ? " (Endless)" : `/${CAMPAIGN_LEVELS}`} · ${result.name}`,
      `Score ${result.score} · Best ${result.best}${result.newBest ? " (new best!)" : ""}`,
    ];
    if (result.cleared) {
      lines.push("Clear bonus +1000, plus +250 per spare cat.");
      if (result.campaignComplete) lines.push("Endless 101+ unlocked.");
      else if (result.endless) lines.push("The yard keeps going…");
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
