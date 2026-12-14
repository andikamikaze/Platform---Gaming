/*
 * Phaser view for Tank Battle. All rules, combat and bot AI live in
 * logic.ts/session.ts; this file draws the arena, tanks and effects, and turns
 * keyboard, pointer and touch-pad input into reducer actions.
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
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BRICK1,
  BRICK2,
  CELL,
  COLS,
  EMPTY,
  MAX_HP,
  ROWS,
  STEEL,
  type Shot,
  type Tank,
  WATER,
  autoPath,
  inGrid,
  idx,
  raycast,
  tankReach,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TankSession, type TankResult } from "./session";

const HUD_INTERVAL_MS = 120;
const PAD_REPEAT_MS = 170;

const C = cartridge("tank-battle");

/** Arena prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  field: C.fieldDeep,
  grid: C.field,
  brick: MIX.brown,
  brickLight: MIX.brownLight,
  brickDark: VGA.maroon,
  steel: VGA.gray,
  steelLight: VGA.silver,
  water: VGA.blue,
  waterDeep: MIX.deepNavy,
  waterWave: VGA.cyan,
  p1: C.accent,
  p1Accent: VGA.cyan,
  p1Tread: MIX.deepNavy,
  p2: C.rival,
  p2Accent: VGA.yellow,
  p2Tread: MIX.deepMaroon,
  ink: VGA.black,
  aim: VGA.yellow,
  marker: VGA.white,
  danger: VGA.red,
  shadow: MIX.night,
} as const;

export interface TankSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class TankBattleScene extends Phaser.Scene {
  readonly session: TankSession;

  private readonly shell: GameShell;
  private readonly hooks: TankSceneHooks;

  private terrainG: Phaser.GameObjects.Graphics | null = null;
  private reachG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private logText: Phaser.GameObjects.Text | null = null;
  private apText: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private hpText: Phaser.GameObjects.Text | null = null;

  private boardScale = 1;
  private originX = 0;
  private originY = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private previewDir: number | null = null;
  private lastTurnKey = "";
  private lastMoveMs = -Infinity;
  private lastRotateMs = -Infinity;
  private lastPadMoveMs = -Infinity;
  private botDelay = 0;

  private lastShotSeq = 0;
  private shotFx: { shot: Shot; life: number; max: number } | null = null;

  constructor(shell: GameShell, hooks: TankSceneHooks) {
    super("tank-battle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TankSession(
      { onHud: () => this.updateHud(), onEnd: (result) => this.showResult(result) },
      {},
    );
  }

  create(): void {
    this.cameras.main.setBackgroundColor(MIX.night);
    this.terrainG = this.add.graphics();
    this.reachG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.fxG = this.add.graphics();

    // Hard 1px text shadow: the pixel-font stand-in for a drop shadow, no blur.
    const shadow = { offsetX: 1, offsetY: 1, color: hex(ART.ink), blur: 0, stroke: true };
    this.logText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(ART.frameLight)), shadow })
      .setOrigin(0, 0);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(ART.aim)), shadow })
      .setOrigin(0, 1);
    this.apText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(16, hex(ART.aim), { family: "display", bold: true }),
        shadow,
      })
      .setOrigin(1, 0);
    this.turnText = this.add
      .text(0, 0, "", { ...pixelTextStyle(16, hex(ART.frameLight), { family: "display" }), shadow })
      .setOrigin(0, 1);
    this.hpText = this.add
      .text(0, 0, "", { ...pixelTextStyle(16, hex(ART.p1Accent), { family: "display" }), shadow })
      .setOrigin(1, 1);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.lastShotSeq = this.session.state.lastShot?.seq ?? 0;
    this.updateHud();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const step = Math.min(100, delta);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    const turnKey = `${this.session.state.turnCount}:${this.session.state.turn}`;
    if (turnKey !== this.lastTurnKey) {
      this.lastTurnKey = turnKey;
      this.previewDir = null;
    }
    this.pollPad();
    this.updateBot(step, frozen);
    if (this.shotFx) {
      this.shotFx.life -= step;
      if (this.shotFx.life <= 0) this.shotFx = null;
    }
    this.captureShot();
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
      this.botDelay = 0;
      this.scene.resume();
      this.updateHud();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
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
    this.session.goTo(index);
    this.resetView();
  }

  hint(): void {
    this.session.toggleHint();
    this.updateHud();
  }

  private resetView(): void {
    this.previewDir = null;
    this.shotFx = null;
    this.lastShotSeq = this.session.state.lastShot?.seq ?? 0;
    this.botDelay = 0;
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private myTurn(): boolean {
    return (
      this.session.state.phase === "playing" &&
      this.session.state.turn === 0 &&
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen()
    );
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.myTurn()) return;
    const me = this.session.state.tanks[0];
    if (!me) return;
    const board = this.screenToBoard(pointer.x, pointer.y);
    const dx = board.x - (me.c + 0.5) * CELL;
    const dy = board.y - (me.r + 0.5) * CELL;
    if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
    this.previewDir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.myTurn()) return;
    const board = this.screenToBoard(pointer.x, pointer.y);
    if (pointer.rightButtonDown()) {
      const c = Math.floor(board.x / CELL);
      const r = Math.floor(board.y / CELL);
      if (!inGrid(c, r)) return;
      const path = autoPath(this.session.state, 0, c, r);
      const limit = this.session.cheats.ap ? 8 : this.session.state.ap;
      if (path && path.length > 0 && path.length <= limit) this.session.move(path);
      return;
    }
    this.firePreview();
  }

  private firePreview(): void {
    const me = this.session.state.tanks[0];
    if (me) this.session.fire(this.previewDir ?? me.dir);
  }

  private handleKeyDown(event: KeyboardEvent): void {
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
      this.toggleCheats();
      return;
    }
    if (code === "KeyI") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    const move: Record<string, number> = {
      ArrowUp: 0,
      KeyW: 0,
      ArrowRight: 1,
      KeyD: 1,
      ArrowDown: 2,
      KeyS: 2,
      ArrowLeft: 3,
      KeyA: 3,
    };
    const moveDir = move[code];
    if (moveDir !== undefined) {
      event.preventDefault();
      if (!this.myTurn()) return;
      if (event.repeat && this.clockMs - this.lastMoveMs < 140) return;
      this.lastMoveMs = this.clockMs;
      this.session.move([moveDir]);
      return;
    }
    if (code === "KeyQ" || code === "KeyE") {
      event.preventDefault();
      if (!this.myTurn()) return;
      if (event.repeat && this.clockMs - this.lastRotateMs < 140) return;
      this.lastRotateMs = this.clockMs;
      this.session.aimRelative(code === "KeyQ" ? -1 : 1);
      return;
    }
    if (code === "Space" || code === "KeyF") {
      event.preventDefault();
      if (!event.repeat) this.firePreview();
      return;
    }
    if (code === "Enter") {
      event.preventDefault();
      if (!event.repeat) this.session.endTurn();
    }
  }

  private pollPad(): void {
    const fire = this.shell.consumePress(0, "fire");
    const end = this.shell.consumePress(0, "end");
    const ccw = this.shell.consumePress(0, "ccw");
    const cw = this.shell.consumePress(0, "cw");
    const hint = this.shell.consumePress(0, "hint");
    if (hint) {
      this.hint();
      return;
    }
    if (!this.myTurn()) return;
    if (fire) this.firePreview();
    if (end) this.session.endTurn();
    if (ccw) this.session.aimRelative(-1);
    if (cw) this.session.aimRelative(1);

    let held = false;
    for (const [control, dir] of [
      ["up", 0],
      ["right", 1],
      ["down", 2],
      ["left", 3],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) continue;
      held = true;
      if (this.clockMs - this.lastPadMoveMs >= PAD_REPEAT_MS) {
        this.lastPadMoveMs = this.clockMs;
        this.session.move([dir]);
      }
      break;
    }
    if (!held) this.lastPadMoveMs = -Infinity;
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
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(200, height * 0.32) : 0;
    const availableW = Math.max(80, width - margin * 2);
    const availableH = Math.max(80, height - margin * 2 - padReserve);
    const size = COLS * CELL;
    const heightUnits = ROWS * CELL;
    this.boardScale = Math.max(0.05, Math.min(availableW / size, availableH / heightUnits));
    this.originX = (width - size * this.boardScale) / 2;
    this.originY = margin + (availableH - heightUnits * this.boardScale) / 2;
  }

  private px(col: number): number {
    return this.originX + col * CELL * this.boardScale;
  }

  private py(row: number): number {
    return this.originY + row * CELL * this.boardScale;
  }

  private sx(x: number): number {
    return this.originX + x * this.boardScale;
  }

  private sy(y: number): number {
    return this.originY + y * this.boardScale;
  }

  private screenToBoard(x: number, y: number): { x: number; y: number } {
    return { x: (x - this.originX) / this.boardScale, y: (y - this.originY) / this.boardScale };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawTerrain();
    this.drawReach();
    this.drawTanks();
    this.drawAim();
    this.drawFx();
    this.drawTexts();
  }

  private drawTerrain(): void {
    const g = this.terrainG;
    if (!g) return;
    g.clear();
    const s = this.boardScale;
    const state = this.session.state;
    const x0 = Math.round(this.originX);
    const y0 = Math.round(this.originY);
    const w = Math.round(COLS * CELL * s);
    const h = Math.round(ROWS * CELL * s);

    // Raised silver frame around a sunken arena well.
    bevelRect(g, x0 - 8, y0 - 8, w + 16, h + 16, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(g, x0 - 4, y0 - 4, w + 8, h + 8, {
      raised: false,
      fill: ART.ink,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });

    // Navy floor with a 2px grid, no gradients.
    pixelRect(g, x0, y0, w, h, ART.field);
    for (let c = 1; c < COLS; c += 1) {
      pixelRect(g, Math.round(this.px(c)), y0, 2, h, ART.grid);
    }
    for (let r = 1; r < ROWS; r += 1) {
      pixelRect(g, x0, Math.round(this.py(r)), w, 2, ART.grid);
    }

    const size = Math.round(CELL * s);
    const inset = Math.max(1, Math.round(3 * s));
    const inner = Math.max(2, size - inset * 2);
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const value = state.cells[idx(c, r)] ?? EMPTY;
        if (value === EMPTY) continue;
        const x = Math.round(this.px(c));
        const y = Math.round(this.py(r));
        if (value === BRICK2 || value === BRICK1) {
          const damaged = value === BRICK1;
          pixelRect(g, x + inset, y + inset, inner, inner, damaged ? ART.brickDark : ART.brick);
          pixelRect(g, x + inset, y + inset, inner, 2, damaged ? ART.brick : ART.brickLight);
          pixelRect(g, x + inset, y + inset, 2, inner, damaged ? ART.brick : ART.brickLight);
          // Brick courses and mortar.
          pixelRect(g, x + inset, y + inset + Math.round(inner / 2), inner, 2, ART.ink);
          pixelRect(g, x + inset + Math.round(inner / 3), y + inset, 2, Math.round(inner / 2), ART.ink);
          pixelRect(
            g,
            x + inset + Math.round((inner * 2) / 3),
            y + inset + Math.round(inner / 2),
            2,
            Math.round(inner / 2),
            ART.ink,
          );
          if (damaged) {
            pixelRect(g, x + inset + Math.round(inner / 2), y + inset + 2, 2, Math.round(inner / 3), ART.ink);
            pixelRect(g, x + inset + 4, y + inset + Math.round(inner / 2), Math.round(inner / 3), 2, ART.ink);
          }
        } else if (value === STEEL) {
          bevelRect(g, x + inset, y + inset, inner, inner, {
            fill: ART.steel,
            light: ART.steelLight,
            dark: ART.ink,
            thickness: Math.max(2, Math.round(2 * s)),
          });
          const rivet = Math.max(2, Math.round(2 * s));
          pixelRect(g, x + inset + 2, y + inset + 2, rivet, rivet, ART.steelLight);
          pixelRect(
            g,
            x + inset + inner - rivet - 2,
            y + inset + inner - rivet - 2,
            rivet,
            rivet,
            ART.ink,
          );
        } else if (value === WATER) {
          ditherFill(
            g,
            x + inset,
            y + inset,
            inner,
            inner,
            ART.water,
            ART.waterDeep,
            DITHER.check50,
            Math.max(2, Math.round(4 * s)),
          );
          const wave = Math.max(2, Math.round(2 * s));
          pixelRect(g, x + inset + wave, y + inset + Math.round(inner * 0.3), Math.round(inner * 0.4), wave, ART.waterWave);
          pixelRect(
            g,
            x + inset + Math.round(inner * 0.45),
            y + inset + Math.round(inner * 0.65),
            Math.round(inner * 0.4),
            wave,
            ART.waterWave,
          );
        }
      }
    }
  }

  private drawReach(): void {
    const g = this.reachG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (state.phase !== "playing" || state.turn !== 0) return;
    const limit = this.session.cheats.ap ? 6 : state.ap;
    if (limit < 1) return;
    const dist = tankReach(state, 0);
    const s = this.boardScale;
    const half = Math.max(2, Math.round(CELL * s * 0.12));
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const d = dist[idx(c, r)] ?? -1;
        if (d < 1 || d > limit) continue;
        const cx = Math.round(this.px(c + 0.5));
        const cy = Math.round(this.py(r + 0.5));
        ditherFill(g, cx - half, cy - half, half * 2, half * 2, ART.field, VGA.cyan, DITHER.check25, 2);
      }
    }
  }

  private drawTanks(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    state.tanks.forEach((tank, i) => {
      if (tank.alive) this.drawTank(g, tank, i, state.phase === "playing" && state.turn === i);
    });
  }

  /** One tank from integer runs: treads, hull, turret and barrel. */
  private drawTank(g: Phaser.GameObjects.Graphics, tank: Tank, index: number, active: boolean): void {
    const s = this.boardScale;
    const size = Math.round(CELL * s);
    const cx = Math.round(this.px(tank.c + 0.5));
    const cy = Math.round(this.py(tank.r + 0.5));
    // One art pixel, so every tank block stays the same square.
    const u = Math.max(1, Math.round(size / 12));
    const body = index === 0 ? ART.p1 : ART.p2;
    const accent = index === 0 ? ART.p1Accent : ART.p2Accent;
    const tread = index === 0 ? ART.p1Tread : ART.p2Tread;
    const dir = tank.dir;

    const rect = (lx: number, ly: number, lw: number, lh: number, color: number): void =>
      this.tankRect(g, cx, cy, dir, lx * u, ly * u, lw * u, lh * u, color);

    // Hard offset ground shadow.
    pixelRect(g, cx - 4 * u + u, cy - 4 * u + u, 8 * u, 8 * u, ART.shadow);

    if (active) {
      this.drawBrackets(g, cx, cy, Math.min(6 * u, Math.round(size / 2) - 1), ART.aim);
    }

    // Treads on both flanks, with light notches.
    rect(-5, -4, 2, 8, ART.ink);
    rect(-5, -3, 2, 6, tread);
    rect(3, -4, 2, 8, ART.ink);
    rect(3, -3, 2, 6, tread);
    for (let k = -3; k < 3; k += 2) {
      rect(-5, k, 2, 1, accent);
      rect(3, k, 2, 1, accent);
    }

    // Hull with a lit leading edge and a dark tail.
    rect(-3, -4, 6, 8, ART.ink);
    rect(-3, -3, 6, 6, body);
    rect(-3, -3, 6, 1, MIX.deepGray);
    rect(-3, 2, 6, 1, accent);

    // Turret and barrel.
    rect(-2, -2, 4, 4, ART.ink);
    rect(-1, -1, 2, 2, accent);
    rect(0, 0, 1, 1, VGA.white);
    rect(-1, 2, 2, 4, accent);
    rect(-1, 5, 2, 1, ART.ink);

    // Hull pips above the tank.
    const pip = Math.max(2, u);
    const gap = Math.max(1, Math.round(u / 2));
    const total = MAX_HP * pip + (MAX_HP - 1) * gap;
    const px0 = cx - Math.round(total / 2);
    const py0 = cy - Math.round(size / 2) + 1;
    for (let k = 0; k < MAX_HP; k += 1) {
      pixelRect(
        g,
        px0 + k * (pip + gap),
        py0,
        pip,
        Math.max(2, Math.round(u * 0.6)),
        k < tank.hp ? accent : MIX.deepGray,
      );
    }
  }

  /**
   * Places a facing-local rect (x right, y forward) on the board so the tank
   * stays axis-aligned in all four directions.
   */
  private tankRect(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    dir: number,
    lx: number,
    ly: number,
    lw: number,
    lh: number,
    color: number,
  ): void {
    switch (dir) {
      case 1: // right
        pixelRect(g, cx + ly, cy + lx, lh, lw, color);
        break;
      case 2: // down
        pixelRect(g, cx - lx - lw, cy + ly, lw, lh, color);
        break;
      case 3: // left
        pixelRect(g, cx - ly - lh, cy - lx - lw, lh, lw, color);
        break;
      default: // up
        pixelRect(g, cx + lx, cy - ly - lh, lw, lh, color);
        break;
    }
  }

  /** Four L-shaped corner brackets around a point. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    half: number,
    color: number,
  ): void {
    const arm = Math.max(3, Math.round(half / 2));
    const b = Math.max(2, Math.round(half / 5));
    pixelRect(g, cx - half, cy - half, arm, b, color);
    pixelRect(g, cx - half, cy - half, b, arm, color);
    pixelRect(g, cx + half - arm, cy - half, arm, b, color);
    pixelRect(g, cx + half - b, cy - half, b, arm, color);
    pixelRect(g, cx - half, cy + half - b, arm, b, color);
    pixelRect(g, cx - half, cy + half - arm, b, arm, color);
    pixelRect(g, cx + half - arm, cy + half - b, arm, b, color);
    pixelRect(g, cx + half - b, cy + half - arm, b, arm, color);
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    if (!this.myTurn()) return;
    const state = this.session.state;
    const me = state.tanks[0];
    if (!me) return;
    const dir = this.previewDir ?? me.dir;
    const shot = raycast(state.cells, state.tanks, me.c, me.r, dir);
    const s = this.boardScale;
    const x1 = Math.round(this.px(me.c + 0.5));
    const y1 = Math.round(this.py(me.r + 0.5));
    const x2 = Math.round(this.px(shot.impact[0] + 0.5));
    const y2 = Math.round(this.py(shot.impact[1] + 0.5));
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 0) {
      // Dotted sight line made of 2px squares.
      const step = Math.max(6, Math.round(10 * s));
      for (let t = 0; t < length; t += step * 2) {
        const ax = Math.round(x1 + ((x2 - x1) * t) / length);
        const ay = Math.round(y1 + ((y2 - y1) * t) / length);
        pixelRect(g, ax - 1, ay - 1, 2, 2, ART.aim);
      }
    }
    if (shot.hit === "tank") {
      this.drawBrackets(g, x2, y2, Math.max(8, Math.round(12 * s)), ART.danger);
    } else if (shot.hit === "brick" || shot.hit === "steel") {
      const color = shot.hit === "brick" ? ART.aim : ART.steelLight;
      const half = Math.max(8, Math.round(12 * s));
      pixelRect(g, x2 - half, y2 - half, half * 2, 2, color);
      pixelRect(g, x2 - half, y2 + half - 2, half * 2, 2, color);
      pixelRect(g, x2 - half, y2 - half, 2, half * 2, color);
      pixelRect(g, x2 + half - 2, y2 - half, 2, half * 2, color);
    } else {
      pixelRect(g, x2 - 2, y2 - 2, 4, 4, ART.marker);
    }
  }

  private captureShot(): void {
    const shot = this.session.state.lastShot;
    if (!shot || shot.seq === this.lastShotSeq) return;
    this.lastShotSeq = shot.seq;
    this.shotFx = { shot, life: 650, max: 650 };
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const fx = this.shotFx;
    if (!fx) return;
    const life = Math.max(0, Math.min(1, fx.life / fx.max));
    const s = this.boardScale;
    const { shot } = fx;
    const x1 = Math.round(this.sx(shot.x1));
    const y1 = Math.round(this.sy(shot.y1));
    const x2 = Math.round(this.sx(shot.x2));
    const y2 = Math.round(this.sy(shot.y2));
    const dx = x2 - x1;
    const dy = y2 - y1;
    const length = Math.hypot(dx, dy);

    // Tracer: dashed squares that step through the palette as they fade.
    const tracer = life > 0.6 ? VGA.white : life > 0.3 ? VGA.yellow : VGA.red;
    const step = Math.max(4, Math.round(6 * s));
    if (length > 0) {
      for (let t = 0; t < length; t += step) {
        if (Math.floor(t / step) % 2 === 1) continue;
        const ax = Math.round(x1 + (dx * t) / length);
        const ay = Math.round(y1 + (dy * t) / length);
        pixelRect(g, ax - 1, ay - 1, 2, 2, tracer);
      }
    }

    // Explosion: a stepped cross that grows as it cools, never a blur.
    const stage = life > 0.6 ? 0 : life > 0.3 ? 1 : 2;
    const r = Math.max(3, Math.round((5 + (1 - life) * 9) * Math.max(0.6, s)));
    const boom =
      shot.hit === "tank"
        ? ([VGA.white, VGA.yellow, VGA.red][stage] ?? VGA.red)
        : shot.hit === "brick"
          ? ([VGA.white, VGA.yellow, VGA.maroon][stage] ?? VGA.maroon)
          : shot.hit === "steel"
            ? ([VGA.white, VGA.silver, VGA.gray][stage] ?? VGA.gray)
            : ([VGA.white, VGA.silver, MIX.inkMuted][stage] ?? MIX.inkMuted);
    pixelRect(g, x2 - r, y2 - 2, r * 2, 4, boom);
    pixelRect(g, x2 - 2, y2 - r, 4, r * 2, boom);
    pixelRect(g, x2 - 3, y2 - 3, 6, 6, VGA.white);
    if (stage === 0) {
      const spark = Math.max(2, Math.round(3 * s));
      pixelRect(g, x2 - r - spark, y2 - 1, spark, 2, boom);
      pixelRect(g, x2 + r, y2 - 1, spark, 2, boom);
      pixelRect(g, x2 - 1, y2 - r - spark, 2, spark, boom);
      pixelRect(g, x2 - 1, y2 + r, 2, spark, boom);
    }
  }

  private drawTexts(): void {
    const state = this.session.state;
    const x = Math.round(this.originX);
    const y = Math.round(this.originY);
    const w = Math.round(COLS * CELL * this.boardScale);
    const h = Math.round(ROWS * CELL * this.boardScale);
    const hint = this.hintText;
    if (hint) {
      if (this.session.hintOn) {
        hint
          .setVisible(true)
          .setText(this.session.hintText())
          .setPosition(x + 4, Math.min(this.scale.height - 4, y + h + 14));
      } else {
        hint.setVisible(false);
      }
    }
    const log = this.logText;
    if (log) {
      const line = state.log[state.log.length - 1] ?? "";
      log.setVisible(Boolean(line)).setText(line).setPosition(x + 6, y + 5);
    }
    const me = state.tanks[0];
    const foe = state.tanks[1];
    this.apText
      ?.setText(`AP ${state.turn === 0 && state.phase === "playing" ? state.ap : 0}`)
      .setPosition(x + w - 6, y + 4);
    this.turnText?.setText(`TURN ${state.turnCount}`).setPosition(x + 6, y + h - 4);
    this.hpText?.setText(`HP ${me?.hp ?? 0}/${foe?.hp ?? 0}`).setPosition(x + w - 6, y + h - 4);
  }

  /* --------------------------------- timing -------------------------------- */

  private updateBot(delta: number, frozen: boolean): void {
    const state = this.session.state;
    if (frozen || state.phase !== "playing" || state.turn !== 1) {
      this.botDelay = 0;
      return;
    }
    if (this.botDelay <= 0) this.botDelay = 620 + this.session.random() * 520;
    this.botDelay -= delta;
    if (this.botDelay > 0) return;
    this.botDelay = 620 + this.session.random() * 520;
    this.session.botAct(this.session.cheats.freeze);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private statusText(): string {
    const state = this.session.state;
    if (this.shell.isPaused()) return "Paused";
    if (state.phase === "over") {
      if (state.winner === null) return "Stalemate";
      return state.winner === 0 ? "Victory" : "Defeat";
    }
    if (state.turn === 0) return `Your turn ${state.ap} AP`;
    return "Bot thinking";
  }

  private updateHud(): void {
    const state = this.session.state;
    const me = state.tanks[0];
    const foe = state.tanks[1];
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("hp", `${me?.hp ?? 0} / ${foe?.hp ?? 0}`);
    this.shell.setChip("theme", state.theme);
    this.shell.setChip("ap", String(state.turn === 0 && state.phase === "playing" ? state.ap : 0));
    this.shell.setChip("turn", String(state.turnCount));
    this.shell.setChip("score", String(this.session.playerScore));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("status", this.statusText());
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: TankResult): void {
    this.updateHud();
    const title = result.draw ? "Stalemate" : result.won ? "Victory" : "Defeat";
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Turns: ${result.turns} \u00b7 Score: ${result.score} \u00b7 Best: ${result.best}`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless mode 101+ unlocked.");
      else lines.push(`Level cleared \u2014 next up: level ${result.level + 1}.`);
      if (result.newBest) lines.push("New best score!");
    } else if (result.draw) {
      lines.push("Neither tank could finish the job. Try again.");
    } else {
      lines.push("Your tank was destroyed. Retry the level.");
    }

    const actions: DialogAction[] = [{ label: "Retry level", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless
          ? "Next endless"
          : result.level >= CAMPAIGN_LEVELS
            ? "Start endless"
            : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
