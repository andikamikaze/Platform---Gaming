/*
 * Phaser view for Sling Puck. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the board and turns pointer, keyboard
 * and touch-pad input into shots.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  GRAB_RADIUS,
  SPEED_CAP,
  WALL_BOTTOM,
  WALL_MID,
  clamp,
  formatTime,
  launch,
  sideOf,
  type Vec,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { LOCAL_SIDE, SlingPuckSession, type RoundResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const BOARD_OUTER = 0xeef2f7;
const BOARD_FILL = 0xffffff;
const INK = 0x0f172a;
const MUTED = 0x64748b;
const LINE = 0xe2e8f0;
const BLUE = 0x2563eb;
const BLUE_RING = 0x1e40af;
const RED = 0xef4444;
const RED_RING = 0xb91c1c;
const GREEN = 0x10b981;
const AMBER = 0xf59e0b;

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
    const key = `${this.session.levelIndex}|${this.session.gap.join(",")}|${this.session.bumpers
      .map((bumper) => `${bumper.x},${bumper.y},${bumper.r}`)
      .join(";")}`;
    if (!force && key === this.lastStaticKey) return;
    this.lastStaticKey = key;
    layer.removeAll(true);

    const graphics = this.add.graphics();
    graphics.fillStyle(BOARD_OUTER, 1);
    graphics.fillRoundedRect(4, 4, 392, 552, 20);
    graphics.lineStyle(3, INK, 1);
    graphics.strokeRoundedRect(4, 4, 392, 552, 20);
    graphics.fillStyle(BOARD_FILL, 1);
    graphics.fillRoundedRect(14, 14, 372, 532, 12);
    graphics.lineStyle(1.5, 0x94a3b8, 1);
    graphics.strokeRoundedRect(14, 14, 372, 532, 12);

    this.drawDashedLine(graphics, 30, 60, 370, 60, LINE, 2, 10, 10);
    this.drawDashedLine(graphics, 30, 500, 370, 500, LINE, 2, 10, 10);

    const [gapLeft, gapRight] = this.session.gap;
    graphics.fillStyle(INK, 1);
    graphics.fillRect(ARENA_LEFT, 274, gapLeft - ARENA_LEFT, 12);
    graphics.fillRect(gapRight, 274, ARENA_RIGHT - gapRight, 12);
    graphics.fillCircle(gapLeft, WALL_MID, 6);
    graphics.fillCircle(gapRight, WALL_MID, 6);
    graphics.fillStyle(0xffffff, 1);
    graphics.fillCircle(gapLeft, WALL_MID, 2.2);
    graphics.fillCircle(gapRight, WALL_MID, 2.2);

    for (const bumper of this.session.bumpers) {
      graphics.fillStyle(LINE, 1);
      graphics.fillCircle(bumper.x, bumper.y, bumper.r);
      graphics.lineStyle(2, MUTED, 1);
      graphics.strokeCircle(bumper.x, bumper.y, bumper.r);
    }
    layer.add(graphics);

    const style = {
      fontFamily: "monospace",
      fontSize: "10px",
      fontStyle: "bold",
      color: "#cbd5e1",
    } as const;
    layer.add(this.add.text(BOARD_WIDTH / 2, 36, "AI", style).setOrigin(0.5));
    layer.add(this.add.text(BOARD_WIDTH / 2, 534, "YOU", style).setOrigin(0.5));
  }

  private redrawPucks(): void {
    const graphics = this.puckGraphics;
    if (!graphics) return;
    graphics.clear();
    const selected = this.drag?.index ?? this.aim?.index ?? -1;
    this.session.pucks.forEach((puck, index) => {
      const mine = puck.owner === LOCAL_SIDE;
      const fill = mine ? BLUE : RED;
      const ring = mine ? BLUE_RING : RED_RING;
      const locked =
        this.session.phase === "playing" &&
        this.session.elapsed < this.session.lock[sideOf(puck.y)];
      const alpha = locked ? 0.45 : 1;
      if (index === selected) {
        this.drawDashedCircle(graphics, puck.x, puck.y, puck.r + 5, BLUE, 1.5);
      }
      graphics.fillStyle(fill, alpha);
      graphics.fillCircle(puck.x, puck.y, puck.r);
      graphics.lineStyle(2, ring, alpha);
      graphics.strokeCircle(puck.x, puck.y, puck.r);
      graphics.fillStyle(0xffffff, alpha);
      graphics.fillCircle(puck.x, puck.y, 3.2);
    });
  }

  private redrawAim(): void {
    const graphics = this.aimGraphics;
    if (!graphics) return;
    graphics.clear();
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
      this.drawDashedLine(
        graphics,
        this.drag.originX,
        this.drag.originY,
        puck.x,
        puck.y,
        0x94a3b8,
        2.5,
        5,
        6,
      );
      this.drawArrow(graphics, puck.x, puck.y, ux, uy, 40 + (speed / SPEED_CAP) * 110, speedColor(speed));
      return;
    }

    if (this.aim) {
      const puck = this.session.pucks[this.aim.index];
      if (!puck) return;
      if (this.session.cheats.aim) this.aim.angle = this.session.angleToGap(this.aim.index);
      const speed = SPEED_CAP * this.aim.power;
      this.drawArrow(
        graphics,
        puck.x,
        puck.y,
        Math.cos(this.aim.angle),
        Math.sin(this.aim.angle),
        40 + this.aim.power * 110,
        speedColor(speed),
      );
      if (this.session.cheats.aim) {
        this.drawDashedLine(
          graphics,
          puck.x,
          puck.y,
          (this.session.gap[0] + this.session.gap[1]) / 2,
          WALL_MID,
          BLUE,
          1.5,
          3,
          5,
        );
      }
    }
  }

  private drawArrow(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    ux: number,
    uy: number,
    length: number,
    color: number,
  ): void {
    const ex = x + ux * length;
    const ey = y + uy * length;
    this.drawDashedLine(graphics, x, y, ex, ey, color, 4, 10, 7);
    graphics.fillStyle(color, 1);
    graphics.fillCircle(ex, ey, 6.5);
  }

  private drawDashedLine(
    graphics: Phaser.GameObjects.Graphics,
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
    graphics.lineStyle(width, color, 1);
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      graphics.beginPath();
      graphics.moveTo(x1 + ux * travelled, y1 + uy * travelled);
      graphics.lineTo(x1 + ux * end, y1 + uy * end);
      graphics.strokePath();
      travelled = end + gap;
    }
  }

  private drawDashedCircle(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    radius: number,
    color: number,
    width: number,
  ): void {
    const segments = 24;
    graphics.lineStyle(width, color, 1);
    for (let index = 0; index < segments; index += 2) {
      const from = (index / segments) * Math.PI * 2;
      const to = ((index + 1) / segments) * Math.PI * 2;
      graphics.beginPath();
      graphics.arc(x, y, radius, from, to);
      graphics.strokePath();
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
  if (speed > 570) return RED;
  if (speed > 340) return AMBER;
  return GREEN;
}
