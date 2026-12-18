/*
 * Phaser view for Bubble Shooter. All rules live in logic.ts/session.ts; this
 * file draws the staggered board as chunky VGA bubbles inside a retro OS 9x
 * frame, the beveled cannon and its stepped aim line, and turns
 * pointer/keyboard/pad input into shots.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BOARD_H,
  BOARD_W,
  DANGER_ROW,
  MAX_ANGLE,
  MIN_ANGLE,
  RADIUS,
  SHOOTER_Y,
  SHOT_SPEED,
  type BubbleMark,
  type Point,
  type ShotOutcome,
  cellX,
  cellY,
  clampAngle,
  colsIn,
  rowAt,
  simulateShot,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BubbleShooterSession, type BubbleResult, levelLabel, targetText } from "./session";

const C = cartridge("bubble-shooter");

/* ------------------------------- VGA roles ------------------------------- */

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const WELL = C.fieldDeep;
const WELL_DEEP = VGA.black;
const AIM = C.accent;
const SCORE = C.reward;
const DANGER = C.danger;

/**
 * Bubble faces in logic's PALETTE order (red, blue, green, yellow, purple),
 * snapped to hard VGA steps. The shade is the flat lower crescent; the gloss
 * is a single white pixel block, never a gradient.
 */
const BUBBLE_COLORS: readonly number[] = [VGA.red, VGA.blue, VGA.green, VGA.yellow, VGA.purple];
const BUBBLE_SHADE: readonly number[] = [
  MIX.deepMaroon,
  MIX.deepNavy,
  MIX.deepGreen,
  MIX.deepOlive,
  MIX.deepPurple,
];
const WILD = -1;

/* ------------------------------- HUD strip -------------------------------- */

const HUD_BAR = { x: 4, y: 440, w: BOARD_W - 8, h: 24 } as const;
const HUD_CELL_Y = 444;
const HUD_CELL_H = 16;
const NEXT_CELL = { x: 8, w: 74 } as const;
const SCORE_CELL = { x: 86, w: 82 } as const;
const LEVEL_CELL = { x: 172, w: 66 } as const;
const TARGET_CELL = { x: 242, w: 70 } as const;
const NEXT_BUBBLE = { x: 18, y: 452 } as const;

const WHY: Record<string, string> = {
  clear: "Board cleared",
  score: "Target score reached",
  danger: "Danger line crossed",
  jammed: "Board jammed",
  moves: "Out of moves",
};

export interface BubbleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export interface CheatState {
  wild: boolean;
  freeze: boolean;
  trace: boolean;
}

/** Phaser view for Bubble Shooter; rules and campaign state live in logic/session. */
export class BubbleShooterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BubbleSceneHooks;
  private readonly session: BubbleShooterSession;

  private board!: Phaser.GameObjects.Container;
  private chromeGfx!: Phaser.GameObjects.Graphics;
  private ceilingGfx!: Phaser.GameObjects.Graphics;
  private gridGfx!: Phaser.GameObjects.Graphics;
  private dangerGfx!: Phaser.GameObjects.Graphics;
  private aimGfx!: Phaser.GameObjects.Graphics;
  private traceGfx!: Phaser.GameObjects.Graphics;
  private baseGfx!: Phaser.GameObjects.Graphics;
  private hudGfx!: Phaser.GameObjects.Graphics;
  private fxLayer!: Phaser.GameObjects.Container;
  private ghost!: Phaser.GameObjects.Graphics;
  private projectile!: Phaser.GameObjects.Graphics;
  private loadedBubble!: Phaser.GameObjects.Graphics;
  private loadedGlyph!: Phaser.GameObjects.Text;
  private nextBubble!: Phaser.GameObjects.Graphics;
  private nextLabel!: Phaser.GameObjects.Text;
  private scoreText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private targetLabel!: Phaser.GameObjects.Text;
  private messageBox!: Phaser.GameObjects.Graphics;
  private messageText!: Phaser.GameObjects.Text;

  private angle = -Math.PI / 2;
  private viewScale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private animating = false;
  private trace = false;
  private pendingResult: BubbleResult | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private messageTimer: Phaser.Time.TimerEvent | null = null;
  private holdAt = 0;

  constructor(shell: GameShell, hooks: BubbleSceneHooks) {
    super("bubble-shooter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BubbleShooterSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(VGA.teal);

    this.chromeGfx = this.add.graphics();
    const field = this.add
      .tileSprite(
        6,
        6,
        BOARD_W - 12,
        BOARD_H - 12,
        patternTexture(this, "bs-field", WELL, C.field, DITHER.check25, 2),
      )
      .setOrigin(0, 0);
    this.ceilingGfx = this.add.graphics();
    this.dangerGfx = this.add.graphics();
    this.gridGfx = this.add.graphics();
    this.traceGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.ghost = this.add.graphics();
    this.fxLayer = this.add.container(0, 0);
    this.projectile = this.add.graphics();
    this.baseGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.loadedBubble = this.add.graphics();
    this.loadedGlyph = this.add
      .text(BOARD_W / 2, SHOOTER_Y - 16, "?", pixelTextStyle(14, hex(VGA.black), { bold: true }))
      .setOrigin(0.5)
      .setVisible(false);
    this.nextBubble = this.add.graphics();
    this.nextLabel = this.add
      .text(52, 452, "NEXT", pixelTextStyle(12, hex(AIM), { bold: true }))
      .setOrigin(0.5);
    this.scoreText = this.add
      .text(127, 452, "SCORE 0", pixelTextStyle(12, hex(SCORE), { bold: true }))
      .setOrigin(0.5);
    this.levelText = this.add
      .text(205, 452, "LV 1/100", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5);
    this.targetLabel = this.add
      .text(277, 452, "CLEAR", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5);
    this.messageBox = this.add.graphics();
    this.messageText = this.add
      .text(BOARD_W / 2, 21, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5)
      .setVisible(false);

    this.board = this.add.container(0, 0, [
      this.chromeGfx,
      field,
      this.ceilingGfx,
      this.dangerGfx,
      this.gridGfx,
      this.traceGfx,
      this.aimGfx,
      this.ghost,
      this.fxLayer,
      this.projectile,
      this.baseGfx,
      this.hudGfx,
      this.loadedBubble,
      this.loadedGlyph,
      this.nextBubble,
      this.nextLabel,
      this.scoreText,
      this.levelText,
      this.targetLabel,
      this.messageBox,
      this.messageText,
    ]);

    this.layout();
    this.drawChrome();
    this.drawCeiling();
    this.drawDanger();
    this.drawBase();
    this.drawHud();
    this.renderBoard();
    this.drawShooter();
    this.updateHud();
    this.drawAim();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.resultTimer?.remove(false);
      this.messageTimer?.remove(false);
    });

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(time: number): void {
    const pressedLeft = this.shell.consumePress(0, "left");
    const pressedRight = this.shell.consumePress(0, "right");
    const pressedFire = this.shell.consumePress(0, "fire");
    const pressedHint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (pressedLeft) {
      this.stepAim(-1);
      this.holdAt = time;
    }
    if (pressedRight) {
      this.stepAim(1);
      this.holdAt = time;
    }
    const held = this.shell.isControlDown(0, "left") ? -1 : this.shell.isControlDown(0, "right") ? 1 : 0;
    if (held !== 0 && time - this.holdAt > 90) {
      this.stepAim(held);
      this.holdAt = time;
    }
    if (pressedFire) this.fire();
    if (pressedHint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      for (const control of ["left", "right", "fire", "hint"]) this.shell.consumePress(0, control);
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.drawAim();
  }

  restartLevel(): void {
    this.beginLevel(() => this.session.restart());
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.beginLevel(() => this.session.newGame());
  }

  nextLevel(): void {
    this.beginLevel(() => this.session.next());
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.beginLevel(() => this.session.cheatLoad(index));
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

  private beginLevel(load: () => void): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
    this.animating = false;
    this.projectile?.setVisible(false);
    this.tweens.killAll();
    this.fxLayer?.removeAll(true);
    load();
    this.angle = -Math.PI / 2;
    this.afterLoad();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.flashMessage("No shot available");
      return;
    }
    this.angle = hint.angle;
    this.drawAim();
    const extra = hint.floats > 0 ? ` + ${hint.floats} drop` : "";
    this.flashMessage(hint.pops > 0 ? `Hint: ${hint.pops} match${extra}` : "Hint: aim here");
    this.tweens.add({
      targets: this.ghost,
      alpha: 0.2,
      duration: 220,
      yoyo: true,
      repeat: 3,
      onComplete: () => this.ghost.setAlpha(1),
    });
  }

  cheatState(): CheatState {
    return {
      wild: this.session.state.cheats.wild,
      freeze: this.session.state.cheats.freeze,
      trace: this.trace,
    };
  }

  toggleCheat(key: keyof CheatState): void {
    if (key === "trace") this.trace = !this.trace;
    else if (key === "wild") this.session.toggleWild();
    else this.session.toggleFreeze();
    this.updateHud();
    this.renderBoard();
    this.drawAim();
  }

  cheatScore(): void {
    this.session.addScore(250);
    this.updateHud();
    this.drawShooter();
    this.flashMessage("+250 score");
  }

  cheatClearRow(): void {
    const removed = this.session.clearBottomRow();
    if (!removed) {
      this.flashMessage("No row to clear");
      return;
    }
    this.renderBoard();
    this.updateHud();
    for (const mark of removed) this.spawnPopMark(mark, 0);
    this.flashMessage("Bottom row cleared");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.animating ||
      this.session.state.phase !== "playing"
    );
  }

  private afterLoad(): void {
    this.ghost?.setAlpha(1);
    this.renderBoard();
    this.drawShooter();
    this.updateHud();
    this.drawAim();
    this.flashMessage("");
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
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
    if (code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.restartLevel();
      return;
    }
    if (code === "Enter" || code === "Space") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.isFrozen()) {
        this.fire();
        event.preventDefault();
      }
      return;
    }
    if (code === "ArrowLeft" || code === "ArrowRight") {
      if (this.isFrozen()) return;
      this.stepAim(code === "ArrowLeft" ? -1 : 1);
      event.preventDefault();
      return;
    }
    if (code === "KeyK" && !this.isFrozen()) this.hint();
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const pad = 10;
    const fit = Math.min((width - pad * 2) / BOARD_W, (height - pad * 2) / BOARD_H);
    const scale = Math.max(0.2, integerScale(fit));
    this.viewScale = scale;
    this.offsetX = Math.round((width - BOARD_W * scale) / 2);
    this.offsetY = Math.round((height - BOARD_H * scale) / 2);
    this.board.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  private toLogical(pointer: Phaser.Input.Pointer): Point {
    return {
      x: (pointer.x - this.offsetX) / this.viewScale,
      y: (pointer.y - this.offsetY) / this.viewScale,
    };
  }

  /* ---------------------------------- input ---------------------------------- */

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point = this.toLogical(pointer);
    this.updateAim(point.x, point.y);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point = this.toLogical(pointer);
    this.updateAim(point.x, point.y);
  }

  private onPointerUp(): void {
    if (this.isFrozen()) return;
    this.fire();
  }

  private updateAim(px: number, py: number): void {
    let next = Math.atan2(py - SHOOTER_Y, px - BOARD_W / 2);
    if (next > MAX_ANGLE) next = py < SHOOTER_Y ? MAX_ANGLE : MIN_ANGLE;
    this.angle = clampAngle(next);
    this.drawAim();
  }

  private stepAim(direction: number): void {
    this.angle = clampAngle(this.angle + direction * 0.035);
    this.drawAim();
  }

  private fire(): void {
    if (this.isFrozen()) return;
    const shot = this.session.shoot(this.angle);
    if (!shot) return;
    this.updateHud();
    if (shot.cell === null) {
      this.renderBoard();
      this.drawAim();
      return;
    }
    this.animateShot(shot);
  }

  /* -------------------------------- rendering -------------------------------- */

  /** Chunky VGA bubble: hard rim, flat shade crescent and a gloss pixel. */
  private drawBubble(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    value: number,
    scale = 1,
  ): void {
    const wild = value < 0;
    const base = wild ? VGA.white : (BUBBLE_COLORS[value] ?? VGA.silver);
    const shade = wild ? VGA.silver : (BUBBLE_SHADE[value] ?? MIX.inkMuted);
    const r = Math.max(3, Math.round(13 * scale));
    const cx = Math.round(x);
    const cy = Math.round(y);
    const drop = Math.max(1, Math.round(2 * scale));

    pixelEllipse(g, cx, cy, r + 1, r + 1, VGA.black);
    pixelEllipse(g, cx, cy + drop, r, r, shade);
    pixelEllipse(g, cx, cy, r, r, base);

    const glint = Math.max(1, Math.round(2 * scale));
    pixelRect(g, cx - Math.round(r * 0.45), cy - Math.round(r * 0.5), glint * 2, glint, VGA.white);
    pixelRect(g, cx - Math.round(r * 0.55), cy - Math.round(r * 0.25), glint, glint, VGA.white);
  }

  private drawChrome(): void {
    const g = this.chromeGfx;
    g.clear();
    // Raised silver frame around a sunken playfield well.
    bevelRect(g, 0, 0, BOARD_W, BOARD_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 4,
    });
    bevelRect(g, 4, 4, BOARD_W - 8, BOARD_H - 8, {
      raised: false,
      fill: WELL_DEEP,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    // Corner rivets.
    for (const [x, y] of [
      [2, 2],
      [BOARD_W - 4, 2],
      [2, BOARD_H - 4],
      [BOARD_W - 4, BOARD_H - 4],
    ] as const) {
      pixelRect(g, x, y, 2, 2, CHROME_DARK);
    }
  }

  private drawCeiling(): void {
    const g = this.ceilingGfx;
    g.clear();
    // Rail the bubble field hangs from, drawn above the field texture.
    bevelRect(g, 6, 6, BOARD_W - 12, 7, {
      fill: VGA.gray,
      light: CHROME_LIGHT,
      dark: MIX.deepGray,
      thickness: 2,
    });
    pixelRect(g, 6, 13, BOARD_W - 12, 2, VGA.black);
    for (let x = 14; x < BOARD_W - 12; x += 16) pixelRect(g, x, 8, 6, 2, MIX.inkMuted);
  }

  private drawDanger(): void {
    const g = this.dangerGfx;
    g.clear();
    const y = Math.round(cellY(DANGER_ROW) + RADIUS + 3);
    for (let x = 10; x < BOARD_W - 10; x += 12) pixelRect(g, x, y, 6, 2, DANGER);
    pixelRect(g, 10, y + 2, BOARD_W - 20, 1, MIX.deepMaroon);
  }

  private drawBase(): void {
    const g = this.baseGfx;
    g.clear();
    const cx = BOARD_W / 2;
    const cy = SHOOTER_Y - 16;
    // Muzzle collar behind the loaded bubble.
    pixelEllipse(g, cx + 2, cy + 3, 21, 16, VGA.black);
    pixelEllipse(g, cx, cy + 1, 21, 16, CHROME_DARK);
    pixelEllipse(g, cx, cy, 20, 15, CHROME);
    pixelEllipse(g, cx, cy, 16, 11, MIX.silverLight);
    pixelEllipse(g, cx, cy, 13, 8, WELL_DEEP);
    // Pedestal that seats the cannon on the HUD panel.
    bevelRect(g, cx - 16, 434, 32, 6, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private drawHud(): void {
    const g = this.hudGfx;
    g.clear();
    bevelRect(g, HUD_BAR.x, HUD_BAR.y, HUD_BAR.w, HUD_BAR.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (const cell of [NEXT_CELL, SCORE_CELL, LEVEL_CELL, TARGET_CELL]) {
      wellRect(g, cell.x, HUD_CELL_Y, cell.w, HUD_CELL_H, WELL_DEEP, {
        light: CHROME,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }
  }

  private renderBoard(): void {
    const g = this.gridGfx;
    g.clear();
    const rows = this.session.state.rows;
    for (let r = 0; r < rows.length; r += 1) {
      const row = rows[r];
      if (!row) continue;
      for (let c = 0; c < colsIn(row); c += 1) {
        const value = row.cells[c];
        if (value === null || value === undefined) continue;
        this.drawBubble(g, cellX(row, c), cellY(r), value);
      }
    }
  }

  private drawShooter(): void {
    const state = this.session.state;
    const wild = state.cheats.wild;
    this.loadedBubble.clear();
    this.drawBubble(this.loadedBubble, 0, 0, wild ? WILD : state.loaded);
    this.loadedBubble.setPosition(BOARD_W / 2, SHOOTER_Y - 16);
    this.loadedGlyph.setVisible(wild);
    this.nextBubble.clear();
    this.drawBubble(this.nextBubble, 0, 0, state.next, 0.5);
    this.nextBubble.setPosition(NEXT_BUBBLE.x, NEXT_BUBBLE.y);
  }

  private drawAim(): void {
    const aim = this.aimGfx;
    const trace = this.traceGfx;
    aim.clear();
    trace.clear();
    this.ghost.clear().setVisible(false);
    if (this.isFrozen()) return;

    const shooterX = BOARD_W / 2;
    const shooterY = SHOOTER_Y - 16;
    const sim = simulateShot(this.session.state.rows, this.angle);
    const dx = Math.cos(this.angle);
    const dy = Math.sin(this.angle);
    const nx = -dy;
    const ny = dx;

    const quad = (from: number, to: number, half: number, color: number): void => {
      fillPolygon(
        aim,
        [
          [shooterX + dx * from + nx * half, shooterY + dy * from + ny * half],
          [shooterX + dx * to + nx * half, shooterY + dy * to + ny * half],
          [shooterX + dx * to - nx * half, shooterY + dy * to - ny * half],
          [shooterX + dx * from - nx * half, shooterY + dy * from - ny * half],
        ],
        color,
      );
    };
    // Stepped barrel: hard shadow, chrome body, lit top edge.
    quad(6, 36, 9, VGA.black);
    quad(7, 35, 7, CHROME_DARK);
    quad(8, 34, 5, CHROME);
    quad(10, 32, 3, MIX.silverLight);
    pixelLine(
      aim,
      shooterX + nx * 9,
      shooterY + ny * 9,
      shooterX + nx * 9 + dx * 26,
      shooterY + ny * 9 + dy * 26,
      VGA.black,
      1,
    );

    if (this.trace) {
      for (let i = 0; i < sim.path.length; i += 3) {
        const point = sim.path[i];
        if (!point) continue;
        pixelRect(trace, Math.round(point.x), Math.round(point.y), 2, 2, i % 6 === 0 ? AIM : VGA.white);
      }
    } else {
      let step = 0;
      for (let d = 40; d < 118; d += 10 + step, step = Math.min(6, step + 1)) {
        const x = Math.round(shooterX + dx * d);
        const y = Math.round(shooterY + dy * d);
        pixelRect(aim, x - 1, y - 1, 3, 3, step % 2 === 0 ? AIM : VGA.white);
      }
    }

    if (sim.cell) {
      const row = rowAt(this.session.state.rows, sim.cell[0]);
      pixelEllipseOutline(this.ghost, 0, 0, 14, 14, VGA.black, 3);
      pixelEllipseOutline(this.ghost, 0, 0, 12, 12, VGA.white, 1);
      pixelEllipseOutline(this.ghost, 0, 0, 6, 6, AIM, 1);
      this.ghost.setPosition(cellX(row, sim.cell[1]), cellY(sim.cell[0])).setVisible(true);
    }
  }

  private animateShot(shot: ShotOutcome): void {
    this.animating = true;
    this.drawAim();

    const path: Point[] =
      shot.path.length >= 2
        ? shot.path
        : [
            { x: BOARD_W / 2, y: SHOOTER_Y - 16 },
            { x: BOARD_W / 2, y: SHOOTER_Y - 16 },
          ];
    const cumulative: number[] = [0];
    for (let i = 1; i < path.length; i += 1) {
      const previous = path[i - 1];
      const current = path[i];
      if (!previous || !current) continue;
      cumulative.push(
        (cumulative[i - 1] ?? 0) + Math.hypot(current.x - previous.x, current.y - previous.y),
      );
    }
    const total = cumulative[cumulative.length - 1] || 1;
    const duration = Math.max(160, (total / (SHOT_SPEED * 1.3)) * 1000);

    const first = path[0];
    this.projectile.clear();
    this.drawBubble(this.projectile, 0, 0, shot.color);
    this.projectile
      .setPosition(first?.x ?? BOARD_W / 2, first?.y ?? SHOOTER_Y - 16)
      .setVisible(true)
      .setAlpha(1);

    const tracker = { k: 0 };
    this.tweens.add({
      targets: tracker,
      k: 1,
      duration,
      ease: "Linear",
      onUpdate: () => {
        const distance = tracker.k * total;
        let segment = 1;
        while (segment < cumulative.length - 1 && (cumulative[segment] ?? 0) < distance) segment += 1;
        const start = cumulative[segment - 1] ?? 0;
        const end = cumulative[segment] ?? start + 1;
        const fraction = (distance - start) / Math.max(1, end - start);
        const from = path[segment - 1];
        const to = path[segment];
        if (!from || !to) return;
        this.projectile.setPosition(
          from.x + (to.x - from.x) * fraction,
          from.y + (to.y - from.y) * fraction,
        );
      },
      onComplete: () => {
        this.projectile.setVisible(false);
        this.spawnShotFx(shot);
        this.renderBoard();
        this.drawShooter();
        this.animating = false;
        this.drawAim();
        if (this.pendingResult) this.scheduleResult();
      },
    });
  }

  private spawnShotFx(shot: ShotOutcome): void {
    const shift = shot.rowAdded ? 1 : 0;
    for (const mark of shot.pops) this.spawnPopMark(mark, shift);
    for (const mark of shot.floats) this.spawnPopMark(mark, shift);
  }

  private spawnPopMark(mark: BubbleMark, shift: number): void {
    const [r, c, color] = mark;
    const row = rowAt(this.session.state.rows, r + shift);
    const bubble = this.add.graphics();
    this.drawBubble(bubble, 0, 0, color);
    bubble.setPosition(cellX(row, c), cellY(r + shift));
    this.fxLayer.add(bubble);
    this.tweens.add({
      targets: bubble,
      scale: 1.6,
      alpha: 0,
      duration: 340,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => bubble.destroy(),
    });
  }

  private flashMessage(message: string): void {
    this.messageTimer?.remove(false);
    this.messageTimer = null;
    this.messageText.setText(message);
    const box = this.messageBox;
    box.clear();
    if (!message) {
      this.messageText.setVisible(false);
      return;
    }
    const width = Math.max(120, Math.min(BOARD_W - 24, message.length * 7 + 24));
    const height = 22;
    const x = Math.round((BOARD_W - width) / 2);
    const y = 10;
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(box, x + 3, y + 3, width - 6, height - 6, VGA.navy, {
      light: CHROME,
      dark: CHROME_DARK,
      thickness: 1,
    });
    this.messageText.setPosition(BOARD_W / 2, y + height / 2).setVisible(true);
    this.messageTimer = this.time.delayedCall(1800, () => {
      this.messageTimer = null;
      this.messageText.setVisible(false);
      box.clear();
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", String(session.bestScore));
    const rowInfo = state.cheats.freeze
      ? "Ceiling frozen"
      : `Row in ${Math.max(0, state.newRowEvery - state.sinceRow)}`;
    const moves = state.moveLimit !== null ? `Moves ${Math.max(0, state.moveLimit - state.movesUsed)}` : "";
    this.shell.setChip("left", moves ? `${moves} · ${rowInfo}` : rowInfo);
    this.shell.setChip("target", targetText(state));

    this.scoreText.setText(`SCORE ${state.score}`);
    this.levelText.setText(`LV ${levelLabel(session.levelIndex)}`);
    this.targetLabel.setText(state.target.type === "score" ? `TGT ${state.target.value}` : "CLEAR");
    this.drawShooter();
  }

  /* --------------------------------- results --------------------------------- */

  private handleResult(result: BubbleResult): void {
    this.pendingResult = result;
    this.updateHud();
    if (!this.animating) this.scheduleResult();
  }

  private scheduleResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      this.showResult();
    });
  }

  private showResult(): void {
    const result = this.pendingResult;
    if (!result) return;
    if (this.shell.isDialogOpen()) {
      this.resultTimer = this.time.delayedCall(300, () => {
        this.resultTimer = null;
        this.showResult();
      });
      return;
    }
    this.pendingResult = null;

    const last = result.level === CAMPAIGN_LEVELS;
    const title = result.won
      ? last
        ? "Campaign complete!"
        : result.level > CAMPAIGN_LEVELS
          ? "Endless level cleared"
          : "Level cleared"
      : "Game over";
    const why = WHY[result.reason] ?? "";
    const note = result.cheated
      ? " Cheat run - progress was not saved."
      : result.best
        ? " New best!"
        : "";
    const body = `Score ${result.score}${why ? ` · ${why}` : ""} · Lv ${result.level}. Best ${this.session.bestScore}.${note}`;

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: last ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body, actions });
  }
}
