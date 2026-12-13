/*
 * Phaser view for Tank Battle. All rules, combat and bot AI live in
 * logic.ts/session.ts; this file draws the arena, tanks and effects, and turns
 * keyboard, pointer and touch-pad input into reducer actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BRICK1,
  BRICK2,
  CELL,
  COLS,
  DIRV,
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

const COL = {
  bg: 0x0b1226,
  grid: 0xffffff,
  border: 0x334155,
  brick: 0xb45309,
  brickDamaged: 0x7c2d12,
  steel: 0x475569,
  steelEdge: 0x94a3b8,
  water: 0x14304d,
  waterWave: 0x60a5fa,
  p1: 0x4f46e5,
  p1Accent: 0xa5b4fc,
  p2: 0xdc2626,
  p2Accent: 0xfca5a5,
  shadow: 0x0b1020,
  aim: 0xfbbf24,
  danger: 0xf87171,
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
    this.cameras.main.setBackgroundColor(COL.bg);
    this.terrainG = this.add.graphics();
    this.reachG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.aimG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = { fontFamily: "system-ui, sans-serif", color: "#cbd5e1" } as const;
    this.logText = this.add.text(0, 0, "", { ...textStyle, fontSize: "12px" }).setOrigin(0, 0).setAlpha(0.75);
    this.hintText = this.add.text(0, 0, "", { ...textStyle, fontSize: "11px" }).setOrigin(0, 1).setAlpha(0.9);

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
    const size = CELL * s;
    const state = this.session.state;

    g.fillStyle(COL.bg, 1);
    g.fillRect(this.originX, this.originY, COLS * CELL * s, ROWS * CELL * s);

    g.lineStyle(1, COL.grid, 0.05);
    for (let c = 1; c < COLS; c += 1) {
      g.lineBetween(this.px(c), this.originY, this.px(c), this.py(ROWS));
    }
    for (let r = 1; r < ROWS; r += 1) {
      g.lineBetween(this.originX, this.py(r), this.px(COLS), this.py(r));
    }

    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const value = state.cells[idx(c, r)] ?? EMPTY;
        if (value === EMPTY) continue;
        const x = this.px(c);
        const y = this.py(r);
        const inset = 3 * s;
        if (value === BRICK2 || value === BRICK1) {
          g.fillStyle(value === BRICK2 ? COL.brick : COL.brickDamaged, 1);
          g.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
          g.lineStyle(Math.max(1, 2 * s), 0x000000, 0.28);
          g.lineBetween(x + inset, y + size * 0.5, x + size - inset, y + size * 0.5);
          g.lineBetween(x + inset, y + size * 0.72, x + size - inset, y + size * 0.72);
          if (value === BRICK1) {
            g.lineStyle(Math.max(1, 2 * s), 0x000000, 0.45);
            g.lineBetween(x + size * 0.3, y + inset, x + size * 0.48, y + size * 0.4);
            g.lineBetween(x + size * 0.48, y + size * 0.4, x + size * 0.36, y + size * 0.75);
          }
        } else if (value === STEEL) {
          g.fillStyle(COL.steel, 1);
          g.fillRect(x + inset, y + inset, size - inset * 2, size - inset * 2);
          g.lineStyle(Math.max(1, 1.5 * s), COL.steelEdge, 0.55);
          g.strokeRect(x + inset * 2, y + inset * 2, size - inset * 4, size - inset * 4);
        } else if (value === WATER) {
          g.fillStyle(COL.water, 1);
          g.fillRect(x + inset * 0.5, y + inset * 0.5, size - inset, size - inset);
          g.lineStyle(Math.max(1, 2 * s), COL.waterWave, 0.35);
          g.lineBetween(x + size * 0.15, y + size * 0.36, x + size * 0.85, y + size * 0.36);
          g.lineBetween(x + size * 0.15, y + size * 0.66, x + size * 0.85, y + size * 0.66);
        }
      }
    }

    g.lineStyle(Math.max(1, 2 * s), COL.border, 0.9);
    g.strokeRect(this.originX, this.originY, COLS * CELL * s, ROWS * CELL * s);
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
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const d = dist[idx(c, r)] ?? -1;
        if (d < 1 || d > limit) continue;
        g.fillStyle(COL.grid, 0.14);
        g.fillCircle(this.px(c + 0.5), this.py(r + 0.5), Math.max(1.5, 2.5 * s));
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

  private drawTank(g: Phaser.GameObjects.Graphics, tank: Tank, index: number, active: boolean): void {
    const s = this.boardScale;
    const size = CELL * s;
    const cx = this.px(tank.c + 0.5);
    const cy = this.py(tank.r + 0.5);
    const body = index === 0 ? COL.p1 : COL.p2;
    const accent = index === 0 ? COL.p1Accent : COL.p2Accent;
    const delta = DIRV[tank.dir] ?? DIRV[0]!;

    g.fillStyle(COL.shadow, 0.45);
    g.fillRect(cx - size * 0.4, cy - size * 0.4, size * 0.8, size * 0.8);

    if (active) {
      const pulse = 0.5 + 0.5 * Math.sin(this.clockMs * 0.008);
      g.lineStyle(Math.max(1, 2 * s), accent, 0.45 + 0.45 * pulse);
      g.strokeRect(cx - size * 0.46, cy - size * 0.46, size * 0.92, size * 0.92);
    }

    g.fillStyle(body, 1);
    g.fillRect(cx - size * 0.3, cy - size * 0.3, size * 0.6, size * 0.6);
    g.lineStyle(Math.max(1, 1.5 * s), COL.shadow, 0.9);
    g.strokeRect(cx - size * 0.3, cy - size * 0.3, size * 0.6, size * 0.6);

    g.lineStyle(Math.max(2, 5 * s), accent, 1);
    g.lineBetween(cx, cy, cx + delta[0] * size * 0.44, cy + delta[1] * size * 0.44);
    g.fillStyle(accent, 1);
    g.fillCircle(cx, cy, Math.max(2, size * 0.16));

    for (let k = 0; k < MAX_HP; k += 1) {
      g.fillStyle(k < tank.hp ? accent : COL.grid, k < tank.hp ? 1 : 0.16);
      g.fillRect(cx - size * 0.32 + k * size * 0.17, cy - size * 0.5, size * 0.13, Math.max(2, size * 0.07));
    }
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
    const x1 = this.px(me.c + 0.5);
    const y1 = this.py(me.r + 0.5);
    const x2 = this.px(shot.impact[0] + 0.5);
    const y2 = this.py(shot.impact[1] + 0.5);
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 0) {
      const step = Math.max(6, 10 * s);
      g.lineStyle(Math.max(1, 2 * s), COL.aim, 0.65);
      for (let t = 0; t < length; t += step) {
        const t2 = Math.min(length, t + step * 0.6);
        g.lineBetween(
          x1 + ((x2 - x1) * t) / length,
          y1 + ((y2 - y1) * t) / length,
          x1 + ((x2 - x1) * t2) / length,
          y1 + ((y2 - y1) * t2) / length,
        );
      }
    }
    const marker = Math.max(1, 2.5 * s);
    if (shot.hit === "tank") {
      g.lineStyle(marker, COL.danger, 1);
      g.strokeCircle(x2, y2, 16 * s);
    } else if (shot.hit === "brick" || shot.hit === "steel") {
      g.lineStyle(marker, shot.hit === "brick" ? 0xf59e0b : COL.steelEdge, 1);
      g.strokeRect(x2 - 14 * s, y2 - 14 * s, 28 * s, 28 * s);
    } else {
      g.fillStyle(COL.grid, 0.2);
      g.fillCircle(x2, y2, Math.max(2, 3.5 * s));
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
    const alpha = Math.max(0, Math.min(1, fx.life / fx.max));
    const s = this.boardScale;
    const { shot } = fx;
    const x1 = this.sx(shot.x1);
    const y1 = this.sy(shot.y1);
    const x2 = this.sx(shot.x2);
    const y2 = this.sy(shot.y2);

    g.lineStyle(Math.max(1, 4 * s), shot.from === 0 ? COL.p1Accent : COL.p2Accent, alpha);
    g.lineBetween(x1, y1, x2, y2);

    const boomColor =
      shot.hit === "tank"
        ? COL.danger
        : shot.hit === "brick"
          ? 0xf59e0b
          : shot.hit === "steel"
            ? COL.steelEdge
            : 0x64748b;
    const boom = (shot.kill ? 22 : 13) * s * (0.25 + (1 - alpha) * 1.1);
    g.fillStyle(boomColor, alpha * 0.8);
    g.fillCircle(x2, y2, Math.max(2, boom));
  }

  private drawTexts(): void {
    const state = this.session.state;
    const hint = this.hintText;
    if (hint) {
      if (this.session.hintOn) {
        hint
          .setVisible(true)
          .setText(this.session.hintText())
          .setPosition(10, Math.min(this.scale.height - 12, this.py(ROWS) + 16));
      } else {
        hint.setVisible(false);
      }
    }
    const log = this.logText;
    if (log) {
      const line = state.log[state.log.length - 1] ?? "";
      log.setVisible(Boolean(line)).setText(line).setPosition(10, 8);
    }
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
