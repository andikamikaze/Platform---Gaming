/*
 * Phaser view for Sling Puck. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the pixel table and turns pointer,
 * keyboard and touch-pad input into shots.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  ARENA_TOP,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GRAB_RADIUS,
  SPEED_CAP,
  WALL_BOTTOM,
  WALL_MID,
  WALL_TOP,
  clamp,
  formatTime,
  launch,
  sideOf,
  type Bumper,
  type Puck,
  type Vec,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { LOCAL_SIDE, SlingPuckSession, type RoundResult } from "./session";

const C = cartridge("sling-puck");
const BACKGROUND = C.fieldDeep;
const BACKDROP = MIX.night;

const ICE = VGA.white;
const ICE_SHADE = MIX.silverLight;
const ICE_LINE = VGA.gray;
const ICE_DEEP = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const RAIL = C.surface;
const PLAYER = C.accent;
const RIVAL = C.rival;
const PLAYER_DEEP = VGA.navy;
const RIVAL_DEEP = MIX.deepMaroon;
const LOCKED = VGA.gray;
const LOCKED_DEEP = MIX.inkMuted;
const GOAL = C.reward;

/* 8x8 puck glyph stamped into the score wells. */
const SCORE_ICON = [
  "..oooo..",
  ".owwwwo.",
  "owwbbwwo",
  "owbbbbwo",
  "owbbbbwo",
  "owwbbwwo",
  ".owwwwo.",
  "..oooo..",
];
const ICON_PLAYER = { o: VGA.navy, w: VGA.white, b: PLAYER };
const ICON_RIVAL = { o: MIX.deepMaroon, w: VGA.white, b: RIVAL };

const HUD_INTERVAL_MS = 200;
const RESULT_DELAY_MS = 650;

export interface SlingPuckSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface DragState {
  index: number;
  originX: number;
  originY: number;
}

interface AimState {
  index: number;
  angle: number;
  power: number;
}

export class SlingPuckScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SlingPuckSceneHooks;
  private readonly session: SlingPuckSession;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private staticLayer: Phaser.GameObjects.Container | null = null;
  private puckGraphics: Phaser.GameObjects.Graphics | null = null;
  private aimGraphics: Phaser.GameObjects.Graphics | null = null;

  private boardScale = 1;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  private drag: DragState | null = null;
  private aim: AimState | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private hudAccumulator = 0;
  private lastStaticKey = "";
  private resultPending: RoundResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: SlingPuckSceneHooks) {
    super("sling-puck");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SlingPuckSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "sling-puck-desk", C.fieldDeep, BACKDROP, DITHER.check50, 4),
      )
      .setOrigin(0)
      .setDepth(-1);
    this.boardLayer = this.add.container(0, 0);
    this.staticLayer = this.add.container(0, 0);
    this.puckGraphics = this.add.graphics();
    this.aimGraphics = this.add.graphics();
    this.boardLayer.add([this.staticLayer, this.puckGraphics, this.aimGraphics]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("wheel", this.handleWheel, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) {
      this.session.advance(dt, this.drag !== null);
    }
    this.drawStatic();
    this.redrawPucks();
    this.redrawAim();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.cancelDrag();
      this.aim = null;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelDrag();
    this.aim = null;
    this.resultPending = null;
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelDrag();
    this.aim = null;
    this.resultPending = null;
    this.session.next();
    this.updateHud();
  }

  newLevel(): void {
    this.closeDialogs();
    this.cancelDrag();
    this.aim = null;
    this.resultPending = null;
    this.session.newLevel();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.cancelDrag();
    this.aim = null;
    this.resultPending = null;
    this.session.newGame();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelDrag();
    this.aim = null;
    this.resultPending = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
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

  cheatSling(): void {
    if (this.session.cheatSling()) this.updateHud();
  }

  cheatClear(): void {
    if (this.session.cheatClear()) this.updateHud();
  }

  get slowEnabled(): boolean {
    return this.session.cheats.slow;
  }

  get freezeEnabled(): boolean {
    return this.session.cheats.freeze;
  }

  get perfectAimEnabled(): boolean {
    return this.session.cheats.aim;
  }

  toggleSlow(): void {
    this.session.toggleSlow();
    this.updateHud();
  }

  toggleFreeze(): void {
    this.session.toggleFreeze();
    this.updateHud();
  }

  togglePerfectAim(): void {
    this.session.toggleAim();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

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
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.backdrop?.setSize(width, height);
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min(
      (width - margin * 2) / BOARD_WIDTH,
      (usableHeight - margin * 2) / BOARD_HEIGHT,
    );
    this.boardScale = Math.max(0.1, scale);
    this.boardOffsetX = (width - BOARD_WIDTH * this.boardScale) / 2;
    this.boardOffsetY = (usableHeight - BOARD_HEIGHT * this.boardScale) / 2;
    this.boardLayer?.setPosition(this.boardOffsetX, this.boardOffsetY).setScale(this.boardScale);
  }

  private toBoard(pointer: Phaser.Input.Pointer): Vec {
    return {
      x: (pointer.x - this.boardOffsetX) / this.boardScale,
      y: (pointer.y - this.boardOffsetY) / this.boardScale,
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    if (pointer.rightButtonDown()) {
      this.cancelDrag();
      return;
    }
    const point = this.toBoard(pointer);
    let best = -1;
    let bestDistance = GRAB_RADIUS;
    for (const index of this.session.grabbable(LOCAL_SIDE)) {
      const puck = this.session.pucks[index];
      if (!puck) continue;
      const distance = Math.hypot(puck.x - point.x, puck.y - point.y);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    }
    if (best < 0) return;
    const puck = this.session.pucks[best];
    if (!puck) return;
    this.drag = { index: best, originX: puck.x, originY: puck.y };
    puck.vx = 0;
    puck.vy = 0;
    this.aim = null;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.drag) return;
    const puck = this.session.pucks[this.drag.index];
    if (!puck) return;
    const point = this.toBoard(pointer);
    puck.x = clamp(point.x, ARENA_LEFT + puck.r, ARENA_RIGHT - puck.r);
    puck.y = clamp(point.y, WALL_BOTTOM + puck.r, ARENA_BOTTOM - puck.r);
    for (const bumper of this.session.bumpers) {
      const dx = puck.x - bumper.x;
      const dy = puck.y - bumper.y;
      const distance = Math.hypot(dx, dy);
      const min = puck.r + bumper.r;
      if (distance < min && distance > 0) {
        puck.x = bumper.x + (dx / distance) * min;
        puck.y = bumper.y + (dy / distance) * min;
      }
    }
    puck.x = clamp(puck.x, ARENA_LEFT + puck.r, ARENA_RIGHT - puck.r);
    puck.y = clamp(puck.y, WALL_BOTTOM + puck.r, ARENA_BOTTOM - puck.r);
  }

  private handlePointerUp(): void {
    if (!this.drag) return;
    const { index, originX, originY } = this.drag;
    this.drag = null;
    const puck = this.session.pucks[index];
    if (!puck) return;
    const dx = puck.x - originX;
    const dy = puck.y - originY;
    if (Math.hypot(dx, dy) < 14) {
      this.aim = { index, angle: this.session.angleToGap(index), power: 0.65 };
      return;
    }
    const velocity = launch(dx, dy);
    if (this.session.cheats.aim) {
      const speed = Math.hypot(velocity.vx, velocity.vy);
      const angle = this.session.angleToGap(index);
      velocity.vx = Math.cos(angle) * speed;
      velocity.vy = Math.sin(angle) * speed;
    }
    if (this.session.sling(index, velocity.vx, velocity.vy)) this.updateHud();
  }

  private handleWheel(
    _pointer: Phaser.Input.Pointer,
    _over: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
    _deltaZ: number,
  ): void {
    if (!this.aim || this.frozen()) return;
    this.adjustPower(deltaY < 0 ? 1 : -1);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      target.closest("input, textarea, select, [contenteditable]")
    ) {
      return;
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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyL") {
      if (this.frozen()) return;
      event.preventDefault();
      this.newLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }

    if (this.frozen() || this.session.phase !== "playing") return;
    if (event.code === "KeyQ") {
      event.preventDefault();
      this.cyclePuck(-1);
      return;
    }
    if (event.code === "KeyE") {
      event.preventDefault();
      this.cyclePuck(1);
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      this.rotateAim(-1);
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      this.rotateAim(1);
      return;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.adjustPower(1);
      return;
    }
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.adjustPower(-1);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.fire();
    }
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down", "prev", "next"]);
    for (const control of ["left", "right", "up", "down", "prev", "next", "fire", "hint"]) {
      const pressed = this.shell.consumePress(0, control);
      const down = this.shell.isControlDown(0, control);
      if (pressed) {
        this.actPad(control);
        if (repeatable.has(control)) this.padRepeat.set(control, 280);
      } else if (down && repeatable.has(control)) {
        const remaining = (this.padRepeat.get(control) ?? 0) - delta;
        if (remaining <= 0) {
          this.actPad(control);
          this.padRepeat.set(control, 90);
        } else {
          this.padRepeat.set(control, remaining);
        }
      } else if (!down) {
        this.padRepeat.delete(control);
      }
    }
  }

  private actPad(control: string): void {
    switch (control) {
      case "left":
        this.rotateAim(-1);
        break;
      case "right":
        this.rotateAim(1);
        break;
      case "up":
        this.adjustPower(1);
        break;
      case "down":
        this.adjustPower(-1);
        break;
      case "prev":
        this.cyclePuck(-1);
        break;
      case "next":
        this.cyclePuck(1);
        break;
      case "fire":
        this.fire();
        break;
      case "hint":
        this.useHint();
        break;
      default:
        break;
    }
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* ------------------------------ aim helpers ------------------------------- */

  private ensureAim(): boolean {
    if (this.aim && this.session.grabbable(LOCAL_SIDE).includes(this.aim.index)) return true;
    const list = this.session.grabbable(LOCAL_SIDE);
    const index = list[0];
    if (index === undefined) {
      this.aim = null;
      return false;
    }
    this.aim = { index, angle: this.session.angleToGap(index), power: 0.65 };
    return true;
  }

  private rotateAim(direction: number): void {
    if (!this.ensureAim() || !this.aim) return;
    this.aim.angle += direction * 0.06;
  }

  private adjustPower(direction: number): void {
    if (!this.ensureAim() || !this.aim) return;
    this.aim.power = clamp(this.aim.power + direction * 0.05, 0.15, 1);
  }

  private cyclePuck(direction: number): void {
    const list = this.session.grabbable(LOCAL_SIDE);
    if (list.length === 0) {
      this.aim = null;
      return;
    }
    let position = this.aim ? list.indexOf(this.aim.index) : -1;
    position = position < 0 ? (direction > 0 ? -1 : 0) : position;
    position = (position + direction + list.length) % list.length;
    const index = list[position];
    if (index === undefined) return;
    this.aim = {
      index,
      angle: this.session.angleToGap(index),
      power: this.aim?.power ?? 0.65,
    };
  }

  private fire(): void {
    if (this.frozen() || !this.ensureAim() || !this.aim) return;
    const index = this.aim.index;
    if (this.session.cheats.aim) this.aim.angle = this.session.angleToGap(index);
    const speed = SPEED_CAP * this.aim.power;
    if (
      this.session.sling(
        index,
        Math.cos(this.aim.angle) * speed,
        Math.sin(this.aim.angle) * speed,
      )
    ) {
      this.aim = null;
      this.updateHud();
    }
  }

  private useHint(): void {
    if (this.frozen() || this.session.phase !== "playing") return;
    const hint = this.session.hint();
    if (!hint) return;
    this.aim = { index: hint.index, angle: hint.angle, power: this.aim?.power ?? 0.65 };
  }

  private cancelDrag(): void {
    if (!this.drag) return;
    const puck = this.session.pucks[this.drag.index];
    if (puck) {
      puck.x = this.drag.originX;
      puck.y = this.drag.originY;
    }
    this.drag = null;
  }

  /* --------------------------------- panels --------------------------------- */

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
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawStatic(force = false): void {
    const layer = this.staticLayer;
    if (!layer) return;
    const counts = this.session.counts;
    const key = `${this.session.levelIndex}|${this.session.gap.join(",")}|${this.session.bumpers
      .map((bumper) => `${bumper.x},${bumper.y},${bumper.r}`)
      .join(";")}|${counts[0]},${counts[1]}`;
    if (!force && key === this.lastStaticKey) return;
    this.lastStaticKey = key;
    layer.removeAll(true);

    const frame = this.add.graphics();
    this.drawTable(frame);
    layer.add(frame);

    // Recessed ice: a dithered surface instead of a flat white fill.
    const ice = this.add
      .tileSprite(
        ARENA_LEFT,
        ARENA_TOP,
        ARENA_RIGHT - ARENA_LEFT,
        ARENA_BOTTOM - ARENA_TOP,
        patternTexture(this, "sling-puck-ice", ICE, ICE_SHADE, DITHER.check25, 4),
      )
      .setOrigin(0);
    layer.add(ice);

    const detail = this.add.graphics();
    this.drawMarkings(detail);
    this.drawWall(detail);
    for (const bumper of this.session.bumpers) this.drawBumper(detail, bumper);
    layer.add(detail);

    this.addScoreWell(layer, 200 - 41, 20, 82, false, counts[1]);
    this.addScoreWell(layer, 200 - 45, ARENA_BOTTOM - 28, 90, true, counts[0]);
  }

  private drawTable(g: Phaser.GameObjects.Graphics): void {
    hardShadow(g, 3, 3, 394, 554, 3, VGA.black);
    bevelRect(g, 3, 3, 394, 554, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    bevelRect(g, 7, 7, 386, 546, {
      fill: RAIL,
      light: CHROME_LIGHT,
      dark: VGA.black,
      thickness: 2,
    });
    bevelRect(g, 10, 10, 380, 540, {
      raised: false,
      fill: MIX.deepGray,
      light: CHROME_LIGHT,
      dark: VGA.black,
      thickness: 2,
    });
    for (const [x, y] of [
      [6, 6],
      [390, 6],
      [6, 550],
      [390, 550],
    ] as const) {
      pixelRect(g, x, y, 5, 5, CHROME_DARK);
      pixelRect(g, x + 1, y + 1, 3, 3, CHROME_LIGHT);
    }
  }

  private drawMarkings(g: Phaser.GameObjects.Graphics): void {
    const cx = BOARD_WIDTH / 2;

    // Corner brackets, like painted rink corners.
    for (const [x, y, dx, dy] of [
      [ARENA_LEFT + 6, ARENA_TOP + 6, 1, 1],
      [ARENA_RIGHT - 6, ARENA_TOP + 6, -1, 1],
      [ARENA_LEFT + 6, ARENA_BOTTOM - 6, 1, -1],
      [ARENA_RIGHT - 6, ARENA_BOTTOM - 6, -1, -1],
    ] as const) {
      pixelRect(g, dx > 0 ? x : x - 10, dy > 0 ? y : y - 1, 10, 2, ICE_SHADE);
      pixelRect(g, dx > 0 ? x : x - 1, dy > 0 ? y : y - 10, 2, 10, ICE_SHADE);
    }

    // Centre circle and the dashed centre line either side of the wall.
    pixelEllipseOutline(g, cx, WALL_MID, 64, 40, ICE_LINE, 2);
    this.dashedRow(g, WALL_TOP - 8, ICE_LINE, 6, 6);
    this.dashedRow(g, WALL_BOTTOM + 6, ICE_LINE, 6, 6);

    for (const y of [150, 410] as const) {
      pixelEllipseOutline(g, cx, y, 10, 10, ICE_LINE, 2);
      pixelRect(g, cx - 1, y - 1, 3, 3, ICE_LINE);
    }

    this.dashedRow(g, 78, ICE_SHADE, 4, 10);
    this.dashedRow(g, 482, ICE_SHADE, 4, 10);
  }

  private dashedRow(
    g: Phaser.GameObjects.Graphics,
    y: number,
    color: number,
    dash: number,
    gap: number,
  ): void {
    const x0 = ARENA_LEFT + 10;
    const x1 = ARENA_RIGHT - 10;
    for (let x = x0; x < x1; x += dash + gap) {
      pixelRect(g, x, y, Math.min(dash, x1 - x), 2, color);
    }
  }

  private drawWall(g: Phaser.GameObjects.Graphics): void {
    const [gapLeft, gapRight] = this.session.gap;
    const wallH = WALL_BOTTOM - WALL_TOP;

    const segment = (x: number, width: number): void => {
      if (width < 2) return;
      bevelRect(g, x, WALL_TOP, width, wallH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, x + 2, WALL_MID - 1, Math.max(0, width - 4), 2, VGA.gray);
      for (let bolt = x + 8; bolt < x + width - 6; bolt += 24) {
        pixelRect(g, bolt, WALL_TOP + 3, 2, 2, CHROME_DARK);
        pixelRect(g, bolt, WALL_BOTTOM - 5, 2, 2, CHROME_DARK);
      }
    };
    segment(ARENA_LEFT, gapLeft - ARENA_LEFT);
    segment(gapRight, ARENA_RIGHT - gapRight);

    // Goal mouth: a recessed slot with a net hatch and brass posts.
    wellRect(g, gapLeft, WALL_TOP - 2, gapRight - gapLeft, wallH + 4, VGA.black);
    for (let net = gapLeft + 4; net < gapRight - 2; net += 6) {
      pixelRect(g, net, WALL_TOP + 2, 1, wallH - 4, MIX.deepGray);
    }
    for (const post of [gapLeft - 4, gapRight] as const) {
      bevelRect(g, post, WALL_TOP - 1, 4, wallH + 2, {
        fill: GOAL,
        light: VGA.white,
        dark: MIX.deepOlive,
        thickness: 1,
      });
    }
  }

  private drawBumper(g: Phaser.GameObjects.Graphics, bumper: Bumper): void {
    const x = Math.round(bumper.x);
    const y = Math.round(bumper.y);
    const r = Math.max(5, Math.round(bumper.r));
    pixelEllipse(g, x + 1, y + 2, r, r, ICE_SHADE);
    pixelEllipse(g, x, y, r, r, VGA.gray);
    pixelEllipseOutline(g, x, y, r, r, MIX.deepGray, 2);
    pixelEllipse(g, x - 1, y - 1, Math.max(1, r - 3), Math.max(1, r - 3), CHROME);
    pixelEllipse(g, x - 2, y - 2, Math.max(1, r - 5), Math.max(1, r - 5), CHROME_LIGHT);
    const hub = Math.max(1, Math.min(3, r - 4));
    pixelEllipse(g, x, y, hub, hub, ICE_DEEP);
  }

  private addScoreWell(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    mine: boolean,
    count: number,
  ): void {
    const g = this.add.graphics();
    wellRect(g, x, y, width, 22, ICE);
    pixelRect(g, x + 3, y + 4, 3, 14, mine ? PLAYER : RIVAL);
    pixelRect(g, x + 3, y + 4, 3, 2, CHROME_LIGHT);
    stampSprite(g, SCORE_ICON, mine ? ICON_PLAYER : ICON_RIVAL, x + 19, y + 11, 1);
    layer.add(g);
    layer.add(
      this.add
        .text(
          x + 30,
          y + 11,
          `${mine ? "YOU" : "AI"} ${count}`,
          pixelTextStyle(12, hex(INK), { bold: true }),
        )
        .setOrigin(0, 0.5),
    );
  }

  private redrawPucks(): void {
    const g = this.puckGraphics;
    if (!g) return;
    g.clear();
    const selected = this.drag?.index ?? this.aim?.index ?? -1;
    this.session.pucks.forEach((puck, index) => {
      const locked =
        this.session.phase === "playing" && this.session.elapsed < this.session.lock[sideOf(puck.y)];
      if (index === selected) this.dashedRing(g, puck.x, puck.y, Math.round(puck.r) + 7, VGA.yellow, 2);
      this.drawPuck(g, puck, locked, index === selected);
    });
  }

  private drawPuck(
    g: Phaser.GameObjects.Graphics,
    puck: Puck,
    locked: boolean,
    selected: boolean,
  ): void {
    const r = Math.max(4, Math.round(puck.r));
    const x = Math.round(puck.x);
    const y = Math.round(puck.y);
    const mine = puck.owner === LOCAL_SIDE;
    const body = locked ? LOCKED : mine ? PLAYER : RIVAL;
    const deep = locked ? LOCKED_DEEP : mine ? PLAYER_DEEP : RIVAL_DEEP;
    const sheen = locked ? MIX.silverLight : VGA.white;

    // Hard contact shadow on the ice, then a struck-disc bevel.
    pixelEllipse(g, x + 1, y + 2, r, r, ICE_SHADE);
    pixelEllipse(g, x, y, r, r, deep);
    pixelEllipse(g, x, y, r - 1, r - 1, body);
    pixelEllipse(g, x - 2, y - 2, r - 3, r - 3, sheen);
    pixelEllipse(g, x, y, r - 4, r - 4, body);
    pixelEllipse(g, x, y, 4, 4, deep);
    pixelEllipse(g, x - 1, y - 1, 2, 2, sheen);
    if (locked) ditherEllipse(g, x, y, r - 1, r - 1, LOCKED_DEEP, { cellX: 2, cellY: 2 });
    if (selected) {
      pixelRect(g, x - 1, y - r - 4, 3, 3, VGA.yellow);
      pixelRect(g, x - 1, y + r + 2, 3, 3, VGA.yellow);
      pixelRect(g, x - r - 4, y - 1, 3, 3, VGA.yellow);
      pixelRect(g, x + r + 2, y - 1, 3, 3, VGA.yellow);
    }
  }

  private redrawAim(): void {
    const g = this.aimGraphics;
    if (!g) return;
    g.clear();
    if (this.session.phase !== "playing") return;

    if (this.drag) {
      const puck = this.session.pucks[this.drag.index];
      if (!puck) return;
      const dx = puck.x - this.drag.originX;
      const dy = puck.y - this.drag.originY;
      if (Math.hypot(dx, dy) < 8) return;
      const velocity = launch(dx, dy);
      const speed = Math.hypot(velocity.vx, velocity.vy) || 1;
      let ux = velocity.vx / speed;
      let uy = velocity.vy / speed;
      if (this.session.cheats.aim) {
        const angle = this.session.angleToGap(this.drag.index);
        ux = Math.cos(angle);
        uy = Math.sin(angle);
      }
      this.dashedLine(g, this.drag.originX, this.drag.originY, puck.x, puck.y, VGA.gray, 2, 5, 6);
      this.drawArrow(g, puck.x, puck.y, ux, uy, 40 + (speed / SPEED_CAP) * 110, speedColor(speed));
      return;
    }

    if (this.aim) {
      const puck = this.session.pucks[this.aim.index];
      if (!puck) return;
      if (this.session.cheats.aim) this.aim.angle = this.session.angleToGap(this.aim.index);
      const speed = SPEED_CAP * this.aim.power;
      this.drawArrow(
        g,
        puck.x,
        puck.y,
        Math.cos(this.aim.angle),
        Math.sin(this.aim.angle),
        40 + this.aim.power * 110,
        speedColor(speed),
      );
      if (this.session.cheats.aim) {
        this.dashedLine(
          g,
          puck.x,
          puck.y,
          (this.session.gap[0] + this.session.gap[1]) / 2,
          WALL_MID,
          PLAYER_DEEP,
          2,
          3,
          5,
        );
      }
    }
  }

  private drawArrow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    ux: number,
    uy: number,
    length: number,
    color: number,
  ): void {
    const ex = x + ux * length;
    const ey = y + uy * length;
    this.dashedLine(g, x, y, ex, ey, color, 4, 10, 7);
    const tipX = Math.round(ex + ux * 8);
    const tipY = Math.round(ey + uy * 8);
    const backX = Math.round(ex - ux * 2);
    const backY = Math.round(ey - uy * 2);
    const sideX = Math.round(-uy * 7);
    const sideY = Math.round(ux * 7);
    fillPolygon(
      g,
      [
        [tipX, tipY],
        [backX + sideX, backY + sideY],
        [backX - sideX, backY - sideY],
      ],
      color,
    );
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
    width: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      pixelLine(
        g,
        x1 + ux * travelled,
        y1 + uy * travelled,
        x1 + ux * end,
        y1 + uy * end,
        color,
        width,
      );
      travelled = end + gap;
    }
  }

  private dashedRing(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
    size: number,
  ): void {
    const steps = Math.max(24, Math.round(radius * 5));
    for (let step = 0; step < steps; step += 1) {
      if (Math.floor(step / 3) % 2 === 1) continue;
      const angle = (step / steps) * Math.PI * 2;
      pixelRect(
        g,
        Math.round(cx + Math.cos(angle) * radius - size / 2),
        Math.round(cy + Math.sin(angle) * radius - size / 2),
        size,
        size,
        color,
      );
    }
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const counts = session.counts;
    this.shell.setChip("you", String(counts[0]));
    this.shell.setChip("foe", String(counts[1]));
    this.shell.setChip(
      "level",
      session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("shots", String(session.shots[LOCAL_SIDE]));
    this.shell.setChip("time", formatTime(session.elapsed));
    this.shell.setChip("best", session.bestTime === null ? "\u2013" : formatTime(session.bestTime));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (session.phase === "over") {
      return session.winner === LOCAL_SIDE ? "You win!" : "AI wins";
    }
    if (session.elapsed < session.lock[LOCAL_SIDE]) {
      return `AI goes first \u00b7 ${Math.ceil(session.lock[LOCAL_SIDE] - session.elapsed)}s`;
    }
    if (this.aim) return `Aim ${Math.round(this.aim.power * 100)}%`;
    if (this.drag) return "Pull back, release to sling";
    return `Sling your pucks \u00b7 ${session.level.name}`;
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: RoundResult): void {
    const title = result.won ? "You win!" : "AI wins";
    const parts = [`Level ${result.level} \u00b7 ${result.name}.`];
    if (result.won) {
      parts.push(
        `Cleared in ${formatTime(result.time)} with ${result.shots} shot${result.shots === 1 ? "" : "s"}.`,
      );
    } else {
      parts.push(`The AI emptied its side first (${formatTime(result.time)}).`);
    }
    if (result.best) parts.push("New best time!");
    else if (result.assisted) parts.push("Cheat or hint used - best time not saved.");
    if (result.campaignComplete) parts.push("Campaign complete - endless levels unlocked.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

function speedColor(speed: number): number {
  if (speed > 570) return VGA.red;
  if (speed > 340) return VGA.olive;
  return VGA.green;
}
