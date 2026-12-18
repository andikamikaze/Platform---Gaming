/*
 * Phaser view for Marble Blast. All rules live in logic.ts/session.ts; this
 * file draws the retro OS 9x chrome, the spiral track, the beveled marble
 * chain, the pixel cannon and its stepped aim guide, and turns pointer,
 * keyboard and touch-pad input into aims and shots.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BOARD_H,
  BOARD_W,
  CENTER_X,
  CENTER_Y,
  MARBLE_RADIUS,
  MARBLE_SPACING,
  WILD,
  posAt,
  predictHit,
  type CheatKey,
  type FxEvent,
  type MarbleCheats,
  type MarbleModel,
  type PredictedHit,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MarbleBlastSession, type MarbleResult } from "./session";

const C = cartridge("marble-blast");

/* ------------------------------- VGA roles ------------------------------- */

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = MIX.night;
const WELL_DEEP = VGA.black;
const TRACK = MIX.deepNavy;
const TRACK_EDGE = VGA.navy;
const TRACK_TICK = MIX.inkMuted;
const DANGER = C.danger;
const AIM = C.accent;
const SCORE = C.reward;

/* ------------------------------ board chrome ----------------------------- */

const FRAME = 2;
const TITLE_H = 16;
const WELL_X = FRAME;
const WELL_Y = FRAME + TITLE_H + 2;
const WELL_W = BOARD_W - FRAME * 2;
const WELL_H = BOARD_H - WELL_Y - FRAME;

interface PlateBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PLATE_W = 104;
const PLATE_H = 38;
const PLATE_GAP = 12;

const SCORE_PLATE: PlateBox = { x: PLATE_GAP, y: WELL_Y + 8, w: PLATE_W, h: PLATE_H };
const NEXT_PLATE: PlateBox = {
  x: BOARD_W - PLATE_GAP - PLATE_W,
  y: WELL_Y + 8,
  w: PLATE_W,
  h: PLATE_H,
};
const LEVEL_PLATE: PlateBox = {
  x: PLATE_GAP,
  y: BOARD_H - PLATE_GAP - PLATE_H,
  w: PLATE_W,
  h: PLATE_H,
};
const SHOTS_PLATE: PlateBox = {
  x: BOARD_W - PLATE_GAP - PLATE_W,
  y: BOARD_H - PLATE_GAP - PLATE_H,
  w: PLATE_W,
  h: PLATE_H,
};

const TITLE_ICON = ["X.X", "XWX", "X.X"] as const;

/* -------------------------------- marbles -------------------------------- */

/** Beveled VGA orb: base face plus a light glint and a dark rim. */
interface MarbleSkin {
  base: number;
  light: number;
  dark: number;
}

const MARBLE_SKINS: readonly MarbleSkin[] = [
  { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
  { base: VGA.lime, light: VGA.white, dark: VGA.green },
  { base: VGA.cyan, light: VGA.white, dark: VGA.teal },
  { base: VGA.magenta, light: VGA.white, dark: VGA.purple },
];
const FALLBACK_SKIN: MarbleSkin = { base: VGA.silver, light: VGA.white, dark: MIX.inkMuted };

function skinFor(color: number): MarbleSkin {
  const count = MARBLE_SKINS.length;
  const index = ((color % count) + count) % count;
  return MARBLE_SKINS[index] ?? FALLBACK_SKIN;
}

/* -------------------------------- effects -------------------------------- */

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: number;
  size: number;
}

const PAD_CONTROLS = ["left", "right", "fire", "swap", "hint"] as const;
const HUD_INTERVAL_MS = 200;
const AIM_SPEED = 2.4;
const RESULT_DELAY_MS = 350;

export interface MarbleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MarbleBlastScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MarbleSceneHooks;
  private readonly session: MarbleBlastSession;

  private board!: Phaser.GameObjects.Container;
  private chromeGfx!: Phaser.GameObjects.Graphics;
  private trackGfx!: Phaser.GameObjects.Graphics;
  private chainGfx!: Phaser.GameObjects.Graphics;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private drainGfx!: Phaser.GameObjects.Graphics;
  private shotGfx!: Phaser.GameObjects.Graphics;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private hudGfx!: Phaser.GameObjects.Graphics;
  private toastBox!: Phaser.GameObjects.Graphics;
  private toast!: Phaser.GameObjects.Text;
  private scoreValue!: Phaser.GameObjects.Text;
  private levelValue!: Phaser.GameObjects.Text;
  private shotsValue!: Phaser.GameObjects.Text;

  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private padVisible = false;

  private aim = -Math.PI / 2;
  private keyLeft = false;
  private keyRight = false;
  private pointerDown = false;

  private hudAccumulator = 0;
  private clockMs = 0;
  private lastModel: MarbleModel | null = null;
  private lastFxId = 0;
  private lastNoticeId = 0;
  private particles: Spark[] = [];
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: MarbleResult | null = null;

  constructor(shell: GameShell, hooks: MarbleSceneHooks) {
    super("marble-blast");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MarbleBlastSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.teal);
    this.board = this.add.container(0, 0);
    this.chromeGfx = this.add.graphics();
    this.trackGfx = this.add.graphics();
    this.chainGfx = this.add.graphics();
    this.fxGfx = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.drainGfx = this.add.graphics();
    this.shotGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.toastBox = this.add.graphics();

    const title = this.add
      .text(18, FRAME + TITLE_H / 2, "MARBLE BLAST", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    const badge = this.add
      .text(BOARD_W - 10, FRAME + TITLE_H / 2, "ARCADE", pixelTextStyle(12, hex(AIM), { bold: true }))
      .setOrigin(1, 0.5);

    const label = (plate: PlateBox, text: string): Phaser.GameObjects.Text =>
      this.add.text(plate.x + 4, plate.y + 1, text, pixelTextStyle(12, hex(CHROME_DARK), { bold: true }));

    const scoreLabel = label(SCORE_PLATE, "SCORE");
    const nextLabel = label(NEXT_PLATE, "NEXT");
    const levelLabel = label(LEVEL_PLATE, "LEVEL");
    const shotsLabel = label(SHOTS_PLATE, "SHOTS");

    const valueStyle = (color: number): Phaser.Types.GameObjects.Text.TextStyle =>
      pixelTextStyle(16, hex(color), { family: "display" });
    this.scoreValue = this.add.text(
      SCORE_PLATE.x + 6,
      SCORE_PLATE.y + 17,
      "0",
      valueStyle(SCORE),
    );
    this.levelValue = this.add.text(
      LEVEL_PLATE.x + 6,
      LEVEL_PLATE.y + 17,
      "1/100",
      valueStyle(VGA.white),
    );
    this.shotsValue = this.add.text(
      SHOTS_PLATE.x + 6,
      SHOTS_PLATE.y + 17,
      "0/0",
      valueStyle(VGA.white),
    );

    this.toast = this.add
      .text(BOARD_W / 2, 56, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    this.board.add([
      this.chromeGfx,
      this.trackGfx,
      this.chainGfx,
      this.fxGfx,
      this.fxLayer,
      this.drainGfx,
      this.shotGfx,
      this.aimGfx,
      this.hudGfx,
      title,
      badge,
      scoreLabel,
      nextLabel,
      levelLabel,
      shotsLabel,
      this.scoreValue,
      this.levelValue,
      this.shotsValue,
      this.toastBox,
      this.toast,
    ]);

    this.drawChrome();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawTrack();
    this.lastModel = this.session.model;
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
      this.toastTween?.remove();
      this.resultTimer?.remove(false);
      this.particles = [];
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.clockMs += delta;
    if (this.frozen()) {
      this.clearPadPresses();
      this.keyLeft = false;
      this.keyRight = false;
    } else {
      const left = this.keyLeft || this.shell.isControlDown(0, "left");
      const right = this.keyRight || this.shell.isControlDown(0, "right");
      if (left !== right) this.aim += (left ? -1 : 1) * AIM_SPEED * dt;
      this.pollPad();
      this.session.tick(dt);
    }
    this.syncModelEvents();
    this.stepParticles(dt);
    this.renderChain();
    this.renderShot();
    this.renderAim();
    this.renderDrain();
    this.renderParticles();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearPadPresses();
      this.keyLeft = false;
      this.keyRight = false;
      this.pointerDown = false;
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.renderAim();
  }

  restartLevel(): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.next();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.newGame();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.setPaused(false);
    this.closeDialogs();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.pointerDown = false;
    this.aim = -Math.PI / 2;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  cheatState(): MarbleCheats {
    return this.session.model.cheats;
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  cheat(key: "blast" | "pushback" | "skip"): void {
    this.session.cheat(key);
    this.updateHud();
  }

  hint(): void {
    if (this.frozen()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.showToast("No shot available");
      return;
    }
    this.aim = hint.angle;
    this.showToast(hint.pops > 0 ? `Hint: ${hint.pops} match` : "Hint: aim here");
    this.renderAim();
    this.renderShot();
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private clearPadPresses(): void {
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
  }

  private bindInput(): void {
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.max(
      0.1,
      Math.min((width - margin * 2) / BOARD_W, (usableHeight - margin * 2) / BOARD_H),
    );
    this.viewScale = scale;
    this.offsetX = Math.round((width - BOARD_W * scale) / 2);
    this.offsetY = Math.round((usableHeight - BOARD_H * scale) / 2);
    this.board?.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  private toBoard(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.offsetX) / this.viewScale,
      y: (pointer.y - this.offsetY) / this.viewScale,
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.rightButtonDown()) {
      this.swap();
      return;
    }
    this.pointerDown = true;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    this.pointerDown = false;
    if (this.frozen()) return;
    const point = this.toBoard(pointer);
    this.aim = Math.atan2(point.y - CENTER_Y, point.x - CENTER_X);
    this.fire();
  }

  private onBlur = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
    this.pointerDown = false;
  };

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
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
      if (!this.shell.isDialogOpen("help")) this.toggleCheats();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (this.frozen()) return;
    if (code === "ArrowLeft" || code === "KeyA") {
      event.preventDefault();
      this.keyLeft = true;
    } else if (code === "ArrowRight" || code === "KeyD") {
      event.preventDefault();
      this.keyRight = true;
    } else if (code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.fire();
    } else if (code === "KeyS") {
      event.preventDefault();
      if (!event.repeat) this.swap();
    } else if (code === "KeyK") {
      event.preventDefault();
      if (!event.repeat) this.hint();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keyLeft = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keyRight = false;
  }

  private pollPad(): void {
    for (const control of ["fire", "swap", "hint"] as const) {
      if (!this.shell.consumePress(0, control)) continue;
      if (control === "fire") this.fire();
      else if (control === "swap") this.swap();
      else this.hint();
    }
  }

  private fire(): void {
    if (this.frozen()) return;
    if (this.session.fire(this.aim)) this.updateHud();
  }

  private swap(): void {
    if (this.frozen()) return;
    if (this.session.swap()) this.updateHud();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- rendering ------------------------------- */

  private syncModelEvents(): void {
    const model = this.session.model;
    if (model !== this.lastModel) {
      this.lastModel = model;
      this.lastFxId = 0;
      this.lastNoticeId = 0;
      this.fxLayer.removeAll(true);
      this.particles = [];
      this.fxGfx.clear();
      this.drawTrack();
    }
    for (const event of model.fx) {
      if (event.id > this.lastFxId) {
        this.lastFxId = event.id;
        this.spawnFx(event);
      }
    }
    if (model.notice && model.notice.id > this.lastNoticeId) {
      this.lastNoticeId = model.notice.id;
      this.showToast(model.notice.text);
    }
  }

  /* -------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chromeGfx;
    g.clear();

    bevelRect(g, 0, 0, BOARD_W, BOARD_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    pixelRect(g, FRAME, FRAME, BOARD_W - FRAME * 2, TITLE_H, TITLE);
    pixelRect(g, FRAME, FRAME + TITLE_H - 1, BOARD_W - FRAME * 2, 1, TITLE_DEEP);
    stampSprite(g, TITLE_ICON, { X: AIM, W: VGA.white }, 10, FRAME + TITLE_H / 2, 2);

    bevelRect(g, WELL_X, WELL_Y, WELL_W, WELL_H, {
      fill: WELL,
      raised: false,
      light: CHROME,
      dark: CHROME_DARK,
      thickness: 2,
    });
    ditherFill(g, WELL_X + 2, WELL_Y + 2, WELL_W - 4, 4, WELL, MIX.deepGray, DITHER.check50, 2);
    ditherFill(g, WELL_X + 2, WELL_Y + WELL_H - 6, WELL_W - 4, 4, WELL, MIX.deepGray, DITHER.check50, 2);
    for (let x = 24; x < BOARD_W; x += 24) {
      for (let y = WELL_Y + 10; y < WELL_Y + WELL_H - 6; y += 24) {
        pixelRect(g, x, y, 1, 1, MIX.deepGray);
      }
    }

    for (const plate of [SCORE_PLATE, NEXT_PLATE, LEVEL_PLATE, SHOTS_PLATE]) {
      bevelRect(g, plate.x, plate.y, plate.w, plate.h, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(g, plate.x + 4, plate.y + 16, plate.w - 8, plate.h - 20, WELL_DEEP, {
        light: CHROME,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
  }

  /* --------------------------------- track ---------------------------------- */

  private drawTrack(): void {
    const g = this.trackGfx;
    g.clear();
    const path = this.session.model.path;
    const half = Math.floor(MARBLE_SPACING / 2);

    // Overlapping square stamps keep the spiral edge on the pixel grid.
    for (let d = 0; d <= path.total; d += 3) {
      const p = posAt(path, d);
      pixelRect(
        g,
        Math.round(p.x) - half - 2,
        Math.round(p.y) - half - 2,
        MARBLE_SPACING + 4,
        MARBLE_SPACING + 4,
        TRACK_EDGE,
      );
    }
    for (let d = 0; d <= path.total; d += 3) {
      const p = posAt(path, d);
      pixelRect(g, Math.round(p.x) - half, Math.round(p.y) - half, MARBLE_SPACING, MARBLE_SPACING, TRACK);
    }
    for (let d = 6; d < path.total; d += 14) {
      const p = posAt(path, d);
      pixelRect(g, Math.round(p.x), Math.round(p.y), 2, 2, TRACK_TICK);
    }

    this.drawStartGate(g, path);
    this.drawHole(g, path);
  }

  private drawStartGate(g: Phaser.GameObjects.Graphics, path: MarbleModel["path"]): void {
    const p = posAt(path, 2);
    const q = posAt(path, 14);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const px = -ty;
    const py = tx;
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    pixelRect(g, x - 12, y - 12, 24, 24, VGA.black);
    bevelRect(g, x - 10, y - 10, 20, 20, {
      fill: TITLE,
      raised: false,
      light: VGA.gray,
      dark: VGA.black,
      thickness: 2,
    });
    for (let i = 0; i < 3; i += 1) {
      const cx = x + tx * (i * 4);
      const cy = y + ty * (i * 4);
      pixelRect(g, Math.round(cx + px * (4 - i)), Math.round(cy + py * (4 - i)), 2, 2, AIM);
      pixelRect(g, Math.round(cx - px * (4 - i)), Math.round(cy - py * (4 - i)), 2, 2, AIM);
    }
  }

  private drawHole(g: Phaser.GameObjects.Graphics, path: MarbleModel["path"]): void {
    const hole = posAt(path, path.total);
    const x = Math.round(hole.x);
    const y = Math.round(hole.y);
    pixelEllipse(g, x, y, 19, 19, VGA.black);
    pixelEllipseOutline(g, x, y, 19, 19, TRACK_EDGE, 2);
    pixelEllipse(g, x, y, 12, 12, MIX.deepGray);
    pixelEllipse(g, x, y, 7, 7, VGA.black);
    pixelEllipseOutline(g, x, y, 7, 7, TRACK_EDGE, 1);
  }

  /* -------------------------------- marbles --------------------------------- */

  private drawMarble(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
    radius: number,
    spin: number,
  ): void {
    const r = Math.max(3, Math.round(radius));
    const cx = Math.round(x);
    const cy = Math.round(y);

    if (color === WILD) {
      pixelEllipse(g, cx, cy, r, r, VGA.black);
      pixelEllipse(g, cx - 1, cy - 1, r - 1, r - 1, VGA.white);
      for (let i = 0; i < 3; i += 1) {
        const angle = spin + (i * Math.PI * 2) / 3;
        const dot = Math.max(2, Math.round(r * 0.3));
        pixelEllipse(
          g,
          cx + Math.cos(angle) * r * 0.45,
          cy + Math.sin(angle) * r * 0.45,
          dot,
          dot,
          skinFor(i).base,
        );
      }
      return;
    }

    const skin = skinFor(color);
    pixelEllipse(g, cx, cy, r, r, skin.dark);
    pixelEllipse(g, cx - 1, cy - 1, r - 1, r - 1, skin.base);
    const glint = Math.max(2, Math.round(r * 0.3));
    const gx = Math.round(cx + Math.cos(spin - Math.PI * 0.75) * r * 0.42);
    const gy = Math.round(cy + Math.sin(spin - Math.PI * 0.75) * r * 0.42);
    pixelRect(g, gx - Math.floor(glint / 2), gy - Math.floor(glint / 2), glint, glint, skin.light);
  }

  private renderChain(): void {
    const g = this.chainGfx;
    g.clear();
    const model = this.session.model;
    for (const ball of model.balls) {
      const p = posAt(model.path, ball.d);
      this.drawMarble(g, p.x, p.y, ball.c, MARBLE_RADIUS, ball.spin);
    }
  }

  /* --------------------------------- cannon --------------------------------- */

  private renderShot(): void {
    const g = this.shotGfx;
    g.clear();
    const model = this.session.model;
    const dx = Math.cos(this.aim);
    const dy = Math.sin(this.aim);

    if (model.proj) {
      this.drawMarble(g, model.proj.x, model.proj.y, model.proj.c, MARBLE_RADIUS, model.proj.spin);
    }

    const px = -dy;
    const py = dx;
    const quad = (from: number, to: number, half: number, color: number): void => {
      fillPolygon(
        g,
        [
          [CENTER_X + dx * from + px * half, CENTER_Y + dy * from + py * half],
          [CENTER_X + dx * to + px * half, CENTER_Y + dy * to + py * half],
          [CENTER_X + dx * to - px * half, CENTER_Y + dy * to - py * half],
          [CENTER_X + dx * from - px * half, CENTER_Y + dy * from - py * half],
        ],
        color,
      );
    };

    // Hard turret shadow, then the stepped barrel and its muzzle cap.
    pixelEllipse(g, CENTER_X + 2, CENTER_Y + 2, 17, 17, VGA.black);
    quad(8, 36, 8, VGA.black);
    quad(9, 35, 7, MIX.inkMuted);
    quad(10, 34, 5, VGA.gray);
    quad(12, 32, 3, MIX.silverLight);
    quad(30, 34, 7, CHROME);
    quad(32, 36, 5, MIX.inkMuted);
    quad(34, 36, 3, VGA.black);

    pixelEllipse(g, CENTER_X, CENTER_Y, 16, 16, MIX.inkMuted);
    pixelEllipse(g, CENTER_X - 1, CENTER_Y - 1, 15, 15, CHROME);
    pixelEllipse(g, CENTER_X, CENTER_Y, 12, 12, WELL);
    pixelEllipseOutline(g, CENTER_X, CENTER_Y, 12, 12, TITLE, 1);

    this.drawMarble(
      g,
      CENTER_X,
      CENTER_Y,
      model.cheats.wild ? WILD : model.shots.cur,
      9.5,
      0,
    );

    // Rear chamber: the queued marble sits in a dark socket behind the turret.
    const rx = Math.round(CENTER_X - dx * 24);
    const ry = Math.round(CENTER_Y - dy * 24);
    pixelEllipse(g, rx, ry, 9, 9, VGA.black);
    pixelEllipseOutline(g, rx, ry, 9, 9, MIX.inkMuted, 1);
    this.drawMarble(g, rx, ry, model.cheats.wild ? WILD : model.shots.next, 6.5, 0);
  }

  /* ---------------------------------- aim ----------------------------------- */

  private renderAim(): void {
    const g = this.aimGfx;
    g.clear();
    if (this.frozen()) return;
    const model = this.session.model;
    const dx = Math.cos(this.aim);
    const dy = Math.sin(this.aim);
    let end = 108;
    let target: PredictedHit | null = null;
    if (model.cheats.assist) {
      target = predictHit(model, this.aim);
      end = target ? Math.min(340, Math.hypot(target.x - CENTER_X, target.y - CENTER_Y)) : 300;
    }

    const active = model.phase === "aim";
    let step = 0;
    for (let d = 36; d < end; d += 10 + step, step = Math.min(6, step + 1)) {
      const x = Math.round(CENTER_X + dx * d);
      const y = Math.round(CENTER_Y + dy * d);
      const size = active ? 3 : 2;
      pixelRect(g, x - 1, y - 1, size, size, step % 2 === 0 ? AIM : VGA.white);
    }

    if (!target) return;
    const rx = MARBLE_RADIUS + 5;
    pixelEllipseOutline(g, target.x, target.y, rx, rx, AIM, 2);
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const tx = Math.round(target.x + sx * rx);
      const ty = Math.round(target.y + sy * rx);
      pixelRect(g, sx < 0 ? tx : tx - 6, sy > 0 ? ty - 1 : ty, 7, 2, AIM);
      pixelRect(g, sx > 0 ? tx - 1 : tx, sy < 0 ? ty : ty - 6, 2, 7, AIM);
    }
  }

  /* --------------------------------- drain ---------------------------------- */

  private renderDrain(): void {
    const g = this.drainGfx;
    g.clear();
    const model = this.session.model;
    const hole = posAt(model.path, model.path.total);
    const front = model.balls[0];
    const danger = Boolean(front && model.holeD - front.d < 150);
    if (!danger) return;
    const x = Math.round(hole.x);
    const y = Math.round(hole.y);
    const pulse = Math.floor(this.clockMs / 250) % 2 === 0;
    pixelEllipseOutline(g, x, y, 21, 21, DANGER, 2);
    if (pulse) pixelEllipseOutline(g, x, y, 24, 24, VGA.maroon, 2);
  }

  /* --------------------------------- effects -------------------------------- */

  private spawnFx(event: FxEvent): void {
    const base = event.c === WILD ? VGA.white : skinFor(event.c).base;
    const count = event.big ? 10 : 7;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + event.id;
      const speed = event.big ? 78 : 56;
      this.particles.push({
        x: event.x,
        y: event.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        t: 0,
        life: 0.45 + (i % 3) * 0.06,
        color: i % 3 === 0 ? VGA.white : base,
        size: event.big ? 4 : 3,
      });
    }
    if (this.particles.length > 160) this.particles.splice(0, this.particles.length - 160);
    if (event.score > 0) {
      const text = this.add
        .text(event.x, event.y - 16, `+${event.score}`, pixelTextStyle(14, hex(SCORE), { bold: true }))
        .setOrigin(0.5);
      this.fxLayer.add(text);
      this.tweens.add({
        targets: text,
        y: event.y - 34,
        alpha: 0,
        duration: 650,
        ease: (t: number) => Math.floor(t * 4) / 4,
        onComplete: () => text.destroy(),
      });
    }
  }

  private stepParticles(dt: number): void {
    const drag = Math.max(0, 1 - 6 * dt);
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const spark = this.particles[i];
      if (!spark) continue;
      spark.t += dt;
      if (spark.t >= spark.life) {
        this.particles.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= drag;
      spark.vy *= drag;
    }
  }

  private renderParticles(): void {
    const g = this.fxGfx;
    g.clear();
    for (const spark of this.particles) {
      const fade = 1 - spark.t / spark.life;
      const size = Math.max(1, Math.round(spark.size * (0.4 + fade * 0.6)));
      pixelRect(g, Math.round(spark.x), Math.round(spark.y), size, size, spark.color);
    }
  }

  /* ---------------------------------- toast --------------------------------- */

  private showToast(text: string): void {
    if (!text) return;
    const width = Math.max(120, Math.min(BOARD_W - 40, text.length * 7 + 24));
    const height = 22;
    const x = Math.round(BOARD_W / 2 - width / 2);
    const y = 50;
    this.toastBox.clear();
    hardShadow(this.toastBox, x, y, width, height, 2);
    bevelRect(this.toastBox, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(this.toastBox, x + 3, y + 3, width - 6, height - 6, TITLE, {
      light: CHROME,
      dark: CHROME_DARK,
      thickness: 1,
    });
    this.toast.setText(text).setPosition(BOARD_W / 2, y + height / 2).setAlpha(1);
    this.toastTween?.remove();
    this.toastTween = this.tweens.add({
      targets: this.toast,
      alpha: 0,
      delay: 1200,
      duration: 400,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => this.toastBox.clear(),
    });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const model = this.session.model;
    this.shell.setChip(
      "level",
      model.level <= CAMPAIGN_LEVELS ? `${model.level}/${CAMPAIGN_LEVELS}` : `E${model.level - CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(model.score));
    this.shell.setChip("best", String(this.session.displayBest));
    this.shell.setChip("left", String(model.balls.length + model.queue.length));
    this.shell.setChip("status", this.statusText());

    this.scoreValue.setText(String(model.score));
    this.levelValue.setText(
      model.level <= CAMPAIGN_LEVELS ? `${model.level}/${CAMPAIGN_LEVELS}` : `E${model.level - CAMPAIGN_LEVELS}`,
    );
    this.shotsValue.setText(`${model.shotsFired}/${model.par}`);
    this.renderNext();
  }

  private renderNext(): void {
    const g = this.hudGfx;
    g.clear();
    const model = this.session.model;
    this.drawMarble(
      g,
      NEXT_PLATE.x + PLATE_W / 2,
      NEXT_PLATE.y + 25,
      model.cheats.wild ? WILD : model.shots.next,
      6,
      0,
    );
  }

  private statusText(): string {
    const model = this.session.model;
    if (model.phase === "end") return model.result?.kind === "drain" ? "Drain reached" : "Chain cleared";
    if (model.phase === "clear") {
      return `Next: ${model.level + 1 <= CAMPAIGN_LEVELS ? `Level ${model.level + 1}` : `Endless ${model.level + 1}`}`;
    }
    if (model.phase === "aim") return `Aim \u00b7 par ${model.par}`;
    return "Firing\u2026";
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: MarbleResult): void {
    this.pendingResult = result;
    if (this.resultTimer) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      const pending = this.pendingResult;
      this.pendingResult = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: MarbleResult): void {
    if (this.shell.isDialogOpen()) {
      this.pendingResult = result;
      this.resultTimer?.remove(false);
      this.resultTimer = this.time.delayedCall(300, () => {
        this.resultTimer = null;
        const pending = this.pendingResult;
        this.pendingResult = null;
        if (pending) this.showResult(pending);
      });
      return;
    }
    const note = result.cheated
      ? "Cheat run - the score was not saved."
      : result.best
        ? "New best score!"
        : `Best ${this.session.bestScore}.`;
    const actions: DialogAction[] = [
      { label: "Play again", variant: "primary", onClick: () => this.restartLevel() },
    ];
    this.shell.showDialog("result", {
      title: "Drain reached",
      body: `The chain reached the drain on Level ${result.level}. Score ${result.score}. ${note}`,
      actions,
    });
  }
}
