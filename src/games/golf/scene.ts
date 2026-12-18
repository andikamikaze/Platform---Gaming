/*
 * Phaser view for Golf. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the course as a VGA "course table" and
 * turns pointer, keyboard and touch-pad input into putts.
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
  ditherPolygon,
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
import { BALL_R, VIEW_H_VISIBLE, VIEW_W, VIEW_Y, clamp, type Vec } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { GolfSession, type GolfCheatKey, type GolfResult } from "./session";

const C = cartridge("golf");
const BACKGROUND = MIX.deepGreen;

/* Course-table roles: every colour is a VGA step or a cartridge role. */
const ROUGH = C.fieldDeep;
const FAIRWAY = C.field;
const FAIRWAY_SHADE = MIX.deepGreen;
const SAND = C.surface;
const SAND_DEEP = C.surfaceDeep;
const WATER = VGA.blue;
const WATER_DEEP = VGA.navy;
const WATER_WAVE = VGA.cyan;
const WALL = C.paper;
const BALL = C.paper;
const AIM = C.accent;
const METER_BG = MIX.night;
const METER_EDGE = VGA.gray;

const TEXT = {
  white: hex(VGA.white),
  silver: hex(MIX.silverLight),
  accent: hex(AIM),
} as const;

/** 12x20 pin: white pole with a red pennant, stamped beside the cup. */
const FLAG_ROWS: readonly string[] = [
  "W...........",
  "W...........",
  "WRRRRR......",
  "WRRRRRR.....",
  "WRRRRRRR....",
  "WRRRRRRRR...",
  "WRRRRRRR....",
  "WRRRRRR.....",
  "WRRRRR......",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
  "W...........",
];
const FLAG_PALETTE: Record<string, number> = { W: VGA.white, R: C.rival };

const HUD_INTERVAL_MS = 150;

export interface GolfSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class GolfMiniScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: GolfSceneHooks;
  private readonly session: GolfSession;

  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private frameGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private courseLayer: Phaser.GameObjects.Container | null = null;
  private ballGraphics: Phaser.GameObjects.Graphics | null = null;
  private aimGraphics: Phaser.GameObjects.Graphics | null = null;
  private meterGraphics: Phaser.GameObjects.Graphics | null = null;
  private meterValue: Phaser.GameObjects.Text | null = null;
  private aimLabel: Phaser.GameObjects.Text | null = null;

  private boardScale = 1;
  private boardOffsetX = 0;
  private boardOffsetY = 0;

  private padVisible = false;
  private padCharging = false;
  private padRepeat = new Map<string, number>();
  private hudAccumulator = 0;
  private lastStaticKey = "";

  constructor(shell: GameShell, hooks: GolfSceneHooks) {
    super("golf");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new GolfSession({
      onHud: () => this.updateHud(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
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
        patternTexture(this, "golf-rough", ROUGH, VGA.green, DITHER.check25, 2),
      )
      .setOrigin(0);
    this.frameGraphics = this.add.graphics();
    this.boardLayer = this.add.container(0, 0);
    this.courseLayer = this.add.container(0, 0);
    this.ballGraphics = this.add.graphics();
    this.aimGraphics = this.add.graphics();
    this.meterGraphics = this.add.graphics();
    this.meterValue = this.add
      .text(14, 338, "0", pixelTextStyle(12, TEXT.white, { bold: true }))
      .setOrigin(0.5, 0.5);
    this.aimLabel = this.add
      .text(0, 0, "", pixelTextStyle(12, TEXT.accent, { bold: true }))
      .setOrigin(0.5, 0.5);
    this.boardLayer.add([
      this.courseLayer,
      this.ballGraphics,
      this.aimGraphics,
      this.aimLabel,
      this.meterGraphics,
      this.meterValue,
    ]);

    this.drawMeterLabels();

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) this.session.advance(dt);
    this.drawStatic();
    this.redrawBall();
    this.redrawAim();
    this.redrawMeter();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.session.charging = false;
      this.session.power = 0;
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.updateHud();
  }

  /** Loads a level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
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

  get cheats(): Readonly<GolfSession["cheats"]> {
    return this.session.cheats;
  }

  toggleCheat(key: GolfCheatKey): void {
    this.session.toggleCheat(key);
  }

  cheatSkip(): void {
    this.closeDialogs();
    this.session.cheatSkip();
  }

  cheatSink(): void {
    this.session.cheatSink();
  }

  cheatReset(): void {
    this.session.cheatReset();
  }

  useHint(): void {
    if (this.frozen() || !this.session.canAim) return;
    this.session.hint();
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
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = Math.min(
      (width - margin * 2) / VIEW_W,
      (usableHeight - margin * 2) / VIEW_H_VISIBLE,
    );
    this.boardScale = Math.max(0.1, scale);
    this.boardOffsetX = (width - VIEW_W * this.boardScale) / 2;
    this.boardOffsetY = (usableHeight - VIEW_H_VISIBLE * this.boardScale) / 2;
    this.boardLayer
      ?.setPosition(this.boardOffsetX, this.boardOffsetY - VIEW_Y * this.boardScale)
      .setScale(this.boardScale);
    this.backdrop?.setSize(width, height);
    this.drawFrame();
  }

  private toBoard(pointer: Phaser.Input.Pointer): Vec {
    return {
      x: (pointer.x - this.boardOffsetX) / this.boardScale,
      y: (pointer.y - this.boardOffsetY) / this.boardScale + VIEW_Y,
    };
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || pointer.rightButtonDown()) return;
    this.aimAt(this.toBoard(pointer));
    this.session.startCharge();
    this.updateHud();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    this.aimAt(this.toBoard(pointer));
  }

  private handlePointerUp(): void {
    if (!this.session.charging) return;
    this.session.releaseCharge();
    this.updateHud();
  }

  private aimAt(point: Vec): void {
    if (!this.session.canAim) return;
    const ball = this.session.ball;
    const dx = point.x - ball.x;
    const dy = point.y - ball.y;
    if (Math.hypot(dx, dy) < 5) return;
    this.session.setAim((Math.atan2(dy, dx) * 180) / Math.PI);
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
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }

    if (this.frozen()) return;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      this.session.adjustAim(-4);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      this.session.adjustAim(4);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.session.adjustPower(0.05);
      this.updateHud();
      return;
    }
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.session.adjustPower(-0.05);
      this.updateHud();
      return;
    }
    if ((event.code === "Space" || event.code === "Enter") && !event.repeat) {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.session.startCharge();
      return;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code !== "Space" && event.code !== "Enter") return;
    if (!this.session.charging) return;
    event.preventDefault();
    this.session.releaseCharge();
    this.updateHud();
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint", "putt"]) {
      if (control === "putt") {
        const down = this.shell.isControlDown(0, "putt");
        if (down && !this.padCharging) {
          this.padCharging = true;
          this.session.startCharge();
        } else if (!down && this.padCharging) {
          this.padCharging = false;
          this.session.releaseCharge();
          this.updateHud();
        }
        continue;
      }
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
        this.session.adjustAim(-4);
        break;
      case "right":
        this.session.adjustAim(4);
        break;
      case "up":
        this.session.adjustPower(0.05);
        break;
      case "down":
        this.session.adjustPower(-0.05);
        break;
      case "hint":
        this.session.hint();
        break;
      default:
        break;
    }
    this.updateHud();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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

  private handleLevelEnd(result: GolfResult): void {
    this.updateHud();
    this.showResult(result);
  }

  private showResult(result: GolfResult): void {
    const title = result.cleared ? "Level cleared!" : "Level failed";
    const lines: string[] = [
      `Level ${result.level} "${result.name}" - ${result.strokes} stroke${result.strokes === 1 ? "" : "s"} (par ${result.par}, target ${result.target}).`,
      `Rival ${result.rivalName} target: ${result.rivalTarget}.`,
      `Wind ${result.windX},${result.windY} \u00b7 Cup R ${result.cupR} \u00b7 Friction x${result.friction}.`,
    ];
    if (result.cleared) {
      lines.push(result.beatAi ? "You beat the rival target!" : "Cleared, but the rival target was tougher.");
      if (result.best) lines.push("New best score for this hole!");
      if (result.campaignComplete) lines.push("Milestone: level 100 cleared! 101+ is endless.");
    } else {
      lines.push("Level not cleared. Retry to advance.");
    }
    if (result.assisted) lines.push("Hint used.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: this.session.endless ? "Next hole" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { class: "shell-cheat-note", text: line })),
      ),
      actions,
    });
  }

  /* -------------------------------- rendering ------------------------------- */

  /** Wooden course-table frame around the visible board; redrawn on layout only. */
  private drawFrame(): void {
    const g = this.frameGraphics;
    if (!g) return;
    g.clear();
    const x = Math.round(this.boardOffsetX);
    const y = Math.round(this.boardOffsetY);
    const w = Math.round(VIEW_W * this.boardScale);
    const h = Math.round(VIEW_H_VISIBLE * this.boardScale);
    if (w <= 0 || h <= 0) return;

    hardShadow(g, x - 6, y - 6, w + 12, h + 12, 3, VGA.black);
    bevelRect(g, x - 6, y - 6, w + 12, h + 12, {
      fill: MIX.brown,
      light: MIX.brownLight,
      dark: MIX.deepMaroon,
      thickness: 3,
    });
    bevelRect(g, x - 2, y - 2, w + 4, h + 4, {
      raised: false,
      light: MIX.brownLight,
      dark: VGA.black,
      thickness: 2,
    });
    for (const [sx, sy] of [
      [x - 4, y - 4],
      [x + w + 1, y - 4],
      [x - 4, y + h + 1],
      [x + w + 1, y + h + 1],
    ] as const) {
      pixelRect(g, sx, sy, 3, 3, MIX.brownLight);
      pixelRect(g, sx, sy, 1, 1, VGA.white);
    }
  }

  private drawStatic(force = false): void {
    const layer = this.courseLayer;
    if (!layer) return;
    const key = `${this.session.levelIndex}|${this.session.level.arena.cupR}`;
    if (!force && key === this.lastStaticKey) return;
    this.lastStaticKey = key;
    layer.removeAll(true);

    const hole = this.session.level.hole;
    const cupR = this.session.level.arena.cupR;
    const graphics = this.add.graphics();

    const poly = hole.poly.map(([x, y]) => [x, y] as [number, number]);
    fillPolygon(graphics, poly, FAIRWAY);
    ditherPolygon(graphics, poly, FAIRWAY_SHADE, { rowStep: 6, period: 12, duty: 4 });
    for (let i = 0; i < poly.length; i += 1) {
      const from = poly[i];
      const to = poly[(i + 1) % poly.length];
      if (from && to) pixelLine(graphics, from[0], from[1], to[0], to[1], ROUGH, 3);
    }

    for (const rect of hole.sand) this.drawSand(graphics, rect);
    for (const rect of hole.water) this.drawWater(graphics, rect);
    for (const wall of hole.walls) {
      pixelLine(graphics, wall[0], wall[1], wall[2], wall[3], VGA.black, 5);
      pixelLine(graphics, wall[0], wall[1], wall[2], wall[3], WALL, 3);
    }

    // Tee spot: a stamped target dot.
    pixelEllipse(graphics, hole.tee.x, hole.tee.y, 4, 4, C.paper);
    pixelEllipseOutline(graphics, hole.tee.x, hole.tee.y, 4, 4, VGA.black, 1);
    pixelEllipse(graphics, hole.tee.x, hole.tee.y, 1, 1, VGA.black);

    // Hole rim plus the stamped pin.
    pixelEllipse(graphics, hole.cup.x, hole.cup.y, cupR, cupR, VGA.black);
    pixelEllipseOutline(graphics, hole.cup.x, hole.cup.y, cupR, cupR, C.paper, 2);
    stampSprite(graphics, FLAG_ROWS, FLAG_PALETTE, hole.cup.x + 6, hole.cup.y - 9, 1);

    layer.add(graphics);

    layer.add(
      this.add
        .text(
          44,
          50,
          `L${this.session.levelIndex}: ${this.session.level.name}`,
          pixelTextStyle(12, TEXT.white),
        )
        .setOrigin(0, 0.5),
    );
    this.drawWind(layer);
  }

  /** Wind as direction arrow plus values, never colour alone. */
  private drawWind(layer: Phaser.GameObjects.Container): void {
    const { windX, windY } = this.session.level.arena;
    const magnitude = Math.hypot(windX, windY);
    const graphics = this.add.graphics();
    const cx = 430;
    const cy = 50;
    if (magnitude < 0.01) {
      pixelRect(graphics, cx - 8, cy - 1, 16, 2, WALL);
    } else {
      const ux = windX / magnitude;
      const uy = windY / magnitude;
      const length = 10 + Math.min(12, magnitude);
      const tipX = cx + ux * length;
      const tipY = cy + uy * length;
      pixelLine(graphics, cx - ux * length, cy - uy * length, tipX, tipY, WALL, 2);
      pixelLine(graphics, tipX, tipY, tipX - ux * 6 - uy * 4, tipY - uy * 6 + ux * 4, WALL, 2);
      pixelLine(graphics, tipX, tipY, tipX - ux * 6 + uy * 4, tipY - uy * 6 - ux * 4, WALL, 2);
    }
    layer.add(graphics);
    layer.add(
      this.add
        .text(516, 50, magnitude < 0.01 ? "WIND CALM" : `WIND ${windX},${windY}`, pixelTextStyle(12, TEXT.white))
        .setOrigin(1, 0.5),
    );
  }

  private drawSand(graphics: Phaser.GameObjects.Graphics, rect: readonly [number, number, number, number]): void {
    const [x, y, w, h] = rect;
    if (w <= 0 || h <= 0) return;
    ditherFill(graphics, x, y, w, h, SAND, SAND_DEEP, DITHER.check25, 2);
    pixelRect(graphics, x, y, w, 1, SAND_DEEP);
    pixelRect(graphics, x, y + h - 1, w, 1, SAND_DEEP);
    pixelRect(graphics, x, y, 1, h, SAND_DEEP);
    pixelRect(graphics, x + w - 1, y, 1, h, SAND_DEEP);
    for (let sx = x + 4; sx < x + w - 3; sx += 9) {
      for (let sy = y + 4; sy < y + h - 3; sy += 7) {
        pixelRect(graphics, sx, sy, 2, 1, SAND_DEEP);
      }
    }
  }

  private drawWater(graphics: Phaser.GameObjects.Graphics, rect: readonly [number, number, number, number]): void {
    const [x, y, w, h] = rect;
    if (w <= 0 || h <= 0) return;
    ditherFill(graphics, x, y, w, h, WATER, WATER_DEEP, DITHER.check50, 2);
    pixelRect(graphics, x, y, w, 1, WATER_WAVE);
    for (let wy = y + 5; wy < y + h - 3; wy += 8) {
      for (let wx = x + 5; wx < x + w - 5; wx += 18) {
        pixelRect(graphics, wx, wy, Math.min(8, x + w - 2 - wx), 1, WATER_WAVE);
      }
    }
  }

  private drawMeterLabels(): void {
    const layer = this.boardLayer;
    if (!layer) return;
    layer.add(this.add.text(14, 110, "PWR", pixelTextStyle(12, TEXT.silver, { bold: true })).setOrigin(0.5));
    layer.add(
      this.add
        .text(14, 364, "HOLD & RELEASE", pixelTextStyle(12, TEXT.silver))
        .setOrigin(0, 0.5),
    );
  }

  private redrawBall(): void {
    const graphics = this.ballGraphics;
    if (!graphics) return;
    graphics.clear();
    const ball = this.session.ball;
    pixelEllipse(graphics, ball.x + 2, ball.y + 2, BALL_R - 2, BALL_R - 3, VGA.black);
    pixelEllipse(graphics, ball.x, ball.y, BALL_R, BALL_R, BALL);
    pixelEllipseOutline(graphics, ball.x, ball.y, BALL_R, BALL_R, VGA.black, 1);
    pixelRect(graphics, ball.x - 3, ball.y - 4, 2, 2, VGA.silver);
  }

  private redrawAim(): void {
    const graphics = this.aimGraphics;
    const label = this.aimLabel;
    if (!graphics || !label) return;
    graphics.clear();
    if (!this.session.canAim || this.frozen()) {
      if (label.text !== "") label.setText("");
      return;
    }
    const ball = this.session.ball;
    const angle = (this.session.aimAngle * Math.PI) / 180;
    const ux = Math.cos(angle);
    const uy = Math.sin(angle);
    const length = 26 + 40 * (this.session.charging ? this.session.power : 0);
    const start = BALL_R + 4;
    const end = start + length;

    // Discrete trajectory dots: no alpha, the spacing carries the fade.
    for (let t = start; t < end; t += 7) {
      const size = Math.floor(t / 7) % 3 === 0 ? 3 : 2;
      pixelRect(graphics, ball.x + ux * t, ball.y + uy * t, size, size, AIM);
    }

    const tipX = ball.x + ux * end;
    const tipY = ball.y + uy * end;
    pixelLine(graphics, tipX, tipY, tipX - ux * 10 - uy * 6, tipY - uy * 10 + ux * 6, AIM, 2);
    pixelLine(graphics, tipX, tipY, tipX - ux * 10 + uy * 6, tipY - uy * 10 - ux * 6, AIM, 2);

    const text = `${Math.round(this.session.aimAngle)}\u00b0`;
    if (label.text !== text) label.setText(text);
    label.setPosition(
      clamp(tipX + ux * 18, 20, VIEW_W - 20),
      clamp(tipY + uy * 18, VIEW_Y + 12, VIEW_Y + VIEW_H_VISIBLE - 12),
    );
  }

  private redrawMeter(): void {
    const graphics = this.meterGraphics;
    if (!graphics) return;
    graphics.clear();
    const x = 6;
    const y = 120;
    const w = 16;
    const h = 200;
    wellRect(graphics, x, y, w, h, METER_BG, {
      thickness: 2,
      light: METER_EDGE,
      dark: VGA.black,
    });
    const innerX = x + 3;
    const innerY = y + 3;
    const innerW = w - 6;
    const innerH = h - 6;
    const segments = 24;
    const gap = 2;
    const segmentH = Math.floor((innerH - gap * (segments - 1)) / segments);
    const power = this.session.power;
    const lit = Math.round(power * segments);
    for (let i = 0; i < segments; i += 1) {
      const sy = innerY + innerH - (i + 1) * segmentH - i * gap;
      const fraction = (i + 1) / segments;
      const color =
        i >= lit
          ? MIX.deepGray
          : fraction > 0.8
            ? VGA.red
            : fraction > 0.55
              ? VGA.yellow
              : VGA.lime;
      pixelRect(graphics, innerX, sy, innerW, segmentH, color);
    }
    if (lit > 0) {
      const markerY = innerY + innerH - lit * (segmentH + gap);
      pixelRect(graphics, x - 2, markerY, w + 4, 1, VGA.white);
    }
    const value = String(Math.round(power * 100));
    if (this.meterValue && this.meterValue.text !== value) this.meterValue.setText(value);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("par", String(session.level.par));
    this.shell.setChip("target", String(session.level.targetStrokes));
    this.shell.setChip("strokes", String(session.strokes));
    this.shell.setChip("rival", `${session.level.ai.name} (${session.level.ai.target})`);
    this.shell.setChip("wind", `${session.level.arena.windX},${session.level.arena.windY}`);
    const best = session.best;
    this.shell.setChip("best", best === null ? "\u2013" : String(best));
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setChip(
      "status",
      session.message.length > 42 ? `${session.message.slice(0, 41)}\u2026` : session.message,
    );
  }
}
