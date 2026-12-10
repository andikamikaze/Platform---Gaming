/*
 * Phaser view for Fruit Slice. All rules live in logic.ts/session.ts; this file
 * draws the 560x520 board (same coordinates as the legacy SVG), animates the
 * tossed fruit and turns pointer strokes, keyboard and pad input into slices.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  BOMB_RADIUS,
  FRUITS,
  GRAVITY,
  HALF_LIFE_SECONDS,
  JUICE_LIFE_SECONDS,
  POP_LIFE_SECONDS,
  RING_LIFE_SECONDS,
  TRAIL_MAX,
  TRAIL_SECONDS,
  clamp,
  type FruitKind,
  type SliceHit,
  type SliceItem,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FruitSliceSession, levelLabel, type CheatKey, type LevelResult } from "./session";

const FONT = "monospace";
const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1220;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const AMBER = 0xfbbf24;
const DANGER = 0xef4444;

interface FruitStyle {
  skin: number;
  flesh: number;
  leaf: number;
  stripe: number;
}

const FRUIT_STYLE: Record<FruitKind, FruitStyle> = {
  apple: { skin: 0xef4444, flesh: 0xfecaca, leaf: 0x22c55e, stripe: 0xb91c1c },
  orange: { skin: 0xf59e0b, flesh: 0xfde68a, leaf: 0x16a34a, stripe: 0xb45309 },
  melon: { skin: 0x22c55e, flesh: 0xbbf7d0, leaf: 0x15803d, stripe: 0x15803d },
};

interface ItemNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
}

interface HalfEffect {
  node: Phaser.GameObjects.Container;
  vx: number;
  vy: number;
  spin: number;
  rotation: number;
  age: number;
}

interface JuiceEffect {
  node: Phaser.GameObjects.Arc;
  vx: number;
  vy: number;
  age: number;
}

interface PopEffect {
  node: Phaser.GameObjects.Text;
  originY: number;
  age: number;
}

interface RingEffect {
  node: Phaser.GameObjects.Arc;
  age: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

export interface FruitSliceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Fruit Slice; rules and campaign state live in logic/session. */
export class FruitSliceScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FruitSliceSceneHooks;
  private readonly session: FruitSliceSession;

  private board: Phaser.GameObjects.Container | null = null;
  private itemLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private trailGfx: Phaser.GameObjects.Graphics | null = null;
  private cursorGfx: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private readonly itemNodes = new Map<number, ItemNode>();
  private halves: HalfEffect[] = [];
  private juice: JuiceEffect[] = [];
  private pops: PopEffect[] = [];
  private rings: RingEffect[] = [];
  private trail: TrailPoint[] = [];

  private swiping = false;
  private cursor = { x: BOARD_WIDTH / 2, y: BOARD_HEIGHT / 2, visible: false };
  private keys = { up: false, down: false, left: false, right: false, slice: false };
  private hintId = -1;
  private hintUntil = 0;

  constructor(shell: GameShell, hooks: FruitSliceSceneHooks) {
    super("fruit-slice");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FruitSliceSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);

    this.board = this.add.container(0, 0);
    const background = this.add.graphics();
    this.drawBackground(background);

    this.itemLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.trailGfx = this.add.graphics();
    this.cursorGfx = this.add.graphics();

    this.toastText = this.add
      .text(BOARD_WIDTH / 2, BOARD_HEIGHT - 36, "", {
        fontFamily: FONT,
        fontSize: "13px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.board.add([
      background,
      this.itemLayer,
      this.fxLayer,
      this.trailGfx,
      this.cursorGfx,
      this.toastText,
    ]);

    this.layout();
    this.updateHud();
    this.bindInput();
    this.drawCursor();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    const dt = clamp(delta / 1000, 0, 0.05);

    if (!this.isFrozen()) {
      this.updateCursor(dt);
      const events = this.session.update(dt * this.session.timeScale);
      for (const missed of events.missed) {
        this.popText(
          clamp(missed.x, 30, BOARD_WIDTH - 30),
          BOARD_HEIGHT - 26,
          this.session.cheats.lives ? "\u221e" : "-1",
          "#f87171",
          13,
        );
      }
      for (const hit of events.autoHits) this.playHitFx(hit);
    }

    this.updateEffects(dt);
    this.drawTrail(dt);
    this.syncItems();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetField();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetField();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatScore(): void {
    this.session.addScore();
  }

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  hint(): void {
    if (this.isFrozen()) return;
    const item = this.session.hint();
    if (!item) {
      this.toast("No fruit on screen");
      return;
    }
    this.hintId = item.id;
    this.hintUntil = this.session.run.elapsed + 2.2;
    this.toast("Hint: slice the ringed fruit");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.session.run.status !== "playing"
    );
  }

  private resetField(): void {
    this.clearField();
    this.hintId = -1;
    this.hintUntil = 0;
    this.cursor.visible = false;
    this.swiping = false;
    this.drawCursor();
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("pointerup", this.onPointerUp, this);
    this.input.off("pointerupoutside", this.onPointerUp, this);
    this.input.keyboard?.off("keydown", this.onKeyDown, this);
    this.input.keyboard?.off("keyup", this.onKeyUp, this);
    window.removeEventListener("blur", this.onBlur);
    this.cancelResult();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.clearField();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.board) return;
    const { width, height } = this.scale;
    const padding = 10;
    const factor = Math.max(
      0.05,
      Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
    );
    this.board.setScale(factor);
    this.board.setPosition((width - BOARD_WIDTH * factor) / 2, (height - BOARD_HEIGHT * factor) / 2);
  }

  private drawBackground(graphics: Phaser.GameObjects.Graphics): void {
    graphics.clear();
    graphics.fillGradientStyle(0x0b1220, 0x0b1220, 0x111c33, 0x111c33, 1);
    graphics.fillRect(0, 0, BOARD_WIDTH, BOARD_HEIGHT);

    graphics.lineStyle(1, 0x1e293b, 0.7);
    for (let x = 70; x < BOARD_WIDTH; x += 70) {
      graphics.lineBetween(x, 0, x, BOARD_HEIGHT);
    }
    for (let y = 65; y < BOARD_HEIGHT; y += 65) {
      graphics.lineBetween(0, y, BOARD_WIDTH, y);
    }

    graphics.fillStyle(ACCENT, 0.05);
    graphics.fillCircle(BOARD_WIDTH / 2, BOARD_HEIGHT + 40, 260);

    graphics.lineStyle(2, ACCENT, 0.25);
    graphics.lineBetween(16, BOARD_HEIGHT - 8, BOARD_WIDTH - 16, BOARD_HEIGHT - 8);
  }

  private boardPoint(x: number, y: number): { x: number; y: number } {
    if (!this.board) return { x, y };
    const scale = this.board.scaleX || 1;
    return { x: (x - this.board.x) / scale, y: (y - this.board.y) / scale };
  }

  private boardContains(x: number, y: number): boolean {
    if (!this.board) return false;
    const scale = this.board.scaleX || 1;
    return (
      x >= this.board.x &&
      x <= this.board.x + BOARD_WIDTH * scale &&
      y >= this.board.y &&
      y <= this.board.y + BOARD_HEIGHT * scale
    );
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.rightButtonDown()) return;
    if (!this.boardContains(pointer.x, pointer.y)) return;
    if (this.isFrozen()) return;
    this.cursor.visible = false;
    this.swiping = true;
    this.trail.length = 0;
    const point = this.boardPoint(pointer.x, pointer.y);
    this.pushTrail(point.x, point.y);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.swiping) return;
    if (!pointer.isDown) {
      this.swiping = false;
      return;
    }
    if (this.isFrozen()) return;
    const point = this.boardPoint(pointer.x, pointer.y);
    const last = this.trail[this.trail.length - 1];
    if (!last) {
      this.pushTrail(point.x, point.y);
      return;
    }
    this.performSlice(last.x, last.y, point.x, point.y);
    this.pushTrail(point.x, point.y);
  }

  private onPointerUp(): void {
    this.swiping = false;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyK" || event.code === "KeyI") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (this.isFrozen()) return;

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.keys.up = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        this.cursor.visible = true;
        event.preventDefault();
        break;
      case "Space":
      case "Enter":
        event.preventDefault();
        this.cursor.visible = true;
        this.keys.slice = true;
        if (!event.repeat) this.sliceAtCursor();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.keys.up = false;
        break;
      case "ArrowDown":
      case "KeyS":
        this.keys.down = false;
        break;
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "Space":
      case "Enter":
        this.keys.slice = false;
        break;
      default:
        break;
    }
  }

  private readonly onBlur = (): void => {
    this.keys = { up: false, down: false, left: false, right: false, slice: false };
    this.swiping = false;
  };

  private pollPad(): void {
    const direction = ["up", "down", "left", "right"].some((control) =>
      this.shell.consumePress(0, control),
    );
    if (direction) this.cursor.visible = true;
    const slice = this.shell.consumePress(0, "slice");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (slice) {
      this.cursor.visible = true;
      this.sliceAtCursor();
    }
    if (hint) this.hint();
  }

  private updateCursor(dt: number): void {
    if (this.cursor.visible) {
      const pad = (control: string): boolean => this.shell.isControlDown(0, control);
      let dx = (this.keys.right || pad("right") ? 1 : 0) - (this.keys.left || pad("left") ? 1 : 0);
      let dy = (this.keys.down || pad("down") ? 1 : 0) - (this.keys.up || pad("up") ? 1 : 0);
      if (dx !== 0 || dy !== 0) {
        const length = Math.hypot(dx, dy);
        dx /= length;
        dy /= length;
        const previousX = this.cursor.x;
        const previousY = this.cursor.y;
        this.cursor.x = clamp(this.cursor.x + dx * 430 * dt, 10, BOARD_WIDTH - 10);
        this.cursor.y = clamp(this.cursor.y + dy * 430 * dt, 10, BOARD_HEIGHT - 10);
        if (
          this.keys.slice &&
          (this.cursor.x !== previousX || this.cursor.y !== previousY)
        ) {
          this.performSlice(previousX, previousY, this.cursor.x, this.cursor.y);
          this.pushTrail(this.cursor.x, this.cursor.y);
        }
      }
    }
    this.drawCursor();
  }

  private sliceAtCursor(): void {
    if (this.isFrozen()) return;
    this.performSlice(this.cursor.x - 44, this.cursor.y, this.cursor.x + 44, this.cursor.y);
    this.pushTrail(this.cursor.x - 44, this.cursor.y);
    this.pushTrail(this.cursor.x + 44, this.cursor.y);
  }

  private performSlice(x1: number, y1: number, x2: number, y2: number): void {
    if (this.isFrozen()) return;
    const ax = clamp(x1, -60, BOARD_WIDTH + 60);
    const ay = clamp(y1, -60, BOARD_HEIGHT + 60);
    const bx = clamp(x2, -60, BOARD_WIDTH + 60);
    const by = clamp(y2, -60, BOARD_HEIGHT + 60);
    const hits = this.session.slice(ax, ay, bx, by);
    for (const hit of hits) this.playHitFx(hit);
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

  /* -------------------------------- rendering -------------------------------- */

  private drawCursor(): void {
    const graphics = this.cursorGfx;
    if (!graphics) return;
    graphics.clear();
    if (!this.cursor.visible) return;
    graphics.lineStyle(1.5, 0xffffff, 0.85);
    graphics.strokeCircle(this.cursor.x, this.cursor.y, 11);
    graphics.fillStyle(0xffffff, 0.9);
    graphics.fillCircle(this.cursor.x, this.cursor.y, 2);
  }

  private pushTrail(x: number, y: number): void {
    this.trail.push({ x, y, age: 0 });
    while (this.trail.length > TRAIL_MAX) this.trail.shift();
  }

  private drawTrail(dt: number): void {
    for (let index = this.trail.length - 1; index >= 0; index -= 1) {
      const point = this.trail[index];
      if (!point) continue;
      point.age += dt;
      if (point.age > TRAIL_SECONDS) this.trail.splice(index, 1);
    }
    const graphics = this.trailGfx;
    if (!graphics) return;
    graphics.clear();
    for (let index = 1; index < this.trail.length; index += 1) {
      const from = this.trail[index - 1];
      const to = this.trail[index];
      if (!from || !to) continue;
      const alpha = 0.8 * Math.max(0, 1 - to.age / TRAIL_SECONDS);
      graphics.lineStyle(3, 0xffffff, alpha);
      graphics.lineBetween(from.x, from.y, to.x, to.y);
    }
  }

  private syncItems(): void {
    const seen = new Set<number>();
    for (const item of this.session.run.items) {
      seen.add(item.id);
      let node = this.itemNodes.get(item.id);
      if (!node) {
        node = this.createItemNode(item);
        this.itemNodes.set(item.id, node);
      }
      node.container.setPosition(item.x, item.y);
      node.container.setRotation(Phaser.Math.DegToRad(item.angle));
      const hinted = item.id === this.hintId && this.session.run.elapsed < this.hintUntil;
      node.ring.setVisible(hinted);
      if (hinted) {
        node.ring.setAlpha(0.55 + 0.45 * Math.sin(this.session.run.elapsed * 9));
      }
    }
    for (const [id, node] of [...this.itemNodes]) {
      if (seen.has(id)) continue;
      node.container.destroy();
      this.itemNodes.delete(id);
    }
  }

  private createItemNode(item: SliceItem): ItemNode {
    const container = this.add.container(0, 0);
    const body = this.add.graphics();
    const ring = this.add.graphics();
    const radius = item.kind === "bomb" ? BOMB_RADIUS : FRUITS[item.kind].radius;
    ring.lineStyle(3, ACCENT, 0.95);
    ring.strokeCircle(0, 0, radius + 9);
    ring.setVisible(false);
    container.add([body, ring]);
    this.drawItemBody(body, item.kind);
    this.itemLayer?.add(container);
    return { container, body, ring };
  }

  private drawItemBody(graphics: Phaser.GameObjects.Graphics, kind: SliceItem["kind"]): void {
    if (kind === "bomb") {
      graphics.fillStyle(0x1f2937, 1);
      graphics.fillCircle(0, 0, BOMB_RADIUS);
      graphics.lineStyle(2, 0x4b5563, 1);
      graphics.strokeCircle(0, 0, BOMB_RADIUS);
      graphics.fillStyle(0x4b5563, 1);
      graphics.fillCircle(-5, -5, 4);
      graphics.lineStyle(2, 0x9ca3af, 1);
      graphics.beginPath();
      graphics.moveTo(6, -14);
      graphics.lineTo(13, -21);
      graphics.strokePath();
      graphics.fillStyle(AMBER, 1);
      graphics.fillCircle(15, -23, 4);
      return;
    }

    const info = FRUITS[kind];
    const style = FRUIT_STYLE[kind];
    graphics.fillStyle(style.skin, 1);
    graphics.fillCircle(0, 0, info.radius);
    graphics.lineStyle(1.5, 0x000000, 0.25);
    graphics.strokeCircle(0, 0, info.radius);

    if (kind === "melon") {
      graphics.lineStyle(3, style.stripe, 0.65);
      for (let stripe = -1; stripe <= 1; stripe += 1) {
        graphics.strokeEllipse(stripe * info.radius * 0.5, 0, 7, info.radius * 1.7);
      }
    } else {
      graphics.lineStyle(2, 0x7c2d12, 1);
      graphics.beginPath();
      graphics.moveTo(0, -info.radius + 2);
      graphics.lineTo(0, -info.radius - 4);
      graphics.strokePath();
    }

    graphics.fillStyle(style.leaf, 1);
    graphics.fillEllipse(info.radius * 0.3, -info.radius - 2, 11, 5);
    graphics.fillStyle(0xffffff, 0.18);
    graphics.fillEllipse(-info.radius * 0.32, -info.radius * 0.35, info.radius * 0.55, info.radius * 0.75);
  }

  /* ----------------------------------- FX ------------------------------------ */

  private playHitFx(hit: SliceHit): void {
    const item = hit.item;
    if (hit.kind === "bomb") {
      this.spawnRing(item.x, item.y, AMBER);
      for (let index = 0; index < 10; index += 1) {
        this.spawnJuice(item.x, item.y, index % 2 ? 0xf87171 : AMBER);
      }
      this.popText(
        item.x,
        item.y - 8,
        hit.shielded ? "safe" : "-1",
        hit.shielded ? "#38bdf8" : "#f87171",
        15,
      );
      this.flash();
      this.cameras.main.shake(300, 0.012);
      return;
    }

    const style = FRUIT_STYLE[hit.kind];
    const radius = FRUITS[hit.kind].radius;
    const length = Math.hypot(hit.dx, hit.dy) || 1;
    const ux = hit.dx / length;
    const uy = hit.dy / length;
    for (const side of [1, -1]) this.spawnHalf(item, style, radius, side, ux, uy);
    for (let index = 0; index < 5; index += 1) this.spawnJuice(item.x, item.y, style.flesh);
    this.popText(
      item.x,
      item.y - 8,
      `+${hit.points}${hit.combo >= 2 ? ` \u00d7${hit.combo}` : ""}`,
      "#ffffff",
      hit.combo >= 3 ? 19 : 15,
    );
  }

  private spawnHalf(
    item: SliceItem,
    style: FruitStyle,
    radius: number,
    side: number,
    ux: number,
    uy: number,
  ): void {
    const container = this.add.container(item.x + side * uy * 6, item.y - side * ux * 6);
    const graphic = this.add.graphics();
    const start = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    const end = side > 0 ? Math.PI / 2 : Math.PI * 1.5;
    graphic.fillStyle(style.skin, 1);
    graphic.beginPath();
    graphic.arc(0, 0, radius, start, end, false);
    graphic.closePath();
    graphic.fillPath();
    graphic.lineStyle(3, style.flesh, 1);
    graphic.beginPath();
    graphic.moveTo(0, -radius);
    graphic.lineTo(0, radius);
    graphic.strokePath();
    container.add(graphic);
    this.fxLayer?.add(container);
    this.halves.push({
      node: container,
      vx: item.vx * 0.5 + side * uy * 130,
      vy: item.vy * 0.35 - 60 - side * ux * 130,
      spin: side * 320,
      rotation: 0,
      age: 0,
    });
  }

  private spawnJuice(x: number, y: number, color: number): void {
    const node = this.add.circle(x, y, 3, color);
    this.fxLayer?.add(node);
    this.juice.push({
      node,
      vx: Phaser.Math.FloatBetween(-110, 110),
      vy: Phaser.Math.FloatBetween(-220, -80),
      age: 0,
    });
  }

  private spawnRing(x: number, y: number, color: number): void {
    const node = this.add.circle(x, y, 8, color, 0);
    node.setStrokeStyle(3, color, 1);
    this.fxLayer?.add(node);
    this.rings.push({ node, age: 0 });
  }

  private popText(x: number, y: number, value: string, color: string, size: number): void {
    const node = this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontStyle: "bold",
        fontSize: `${size}px`,
        color,
      })
      .setOrigin(0.5);
    node.setStroke("#0b1220", 3);
    this.fxLayer?.add(node);
    this.pops.push({ node, originY: y, age: 0 });
  }

  private flash(): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const flash = this.add.rectangle(
      BOARD_WIDTH / 2,
      BOARD_HEIGHT / 2,
      BOARD_WIDTH,
      BOARD_HEIGHT,
      DANGER,
      0.28,
    );
    layer.add(flash);
    this.tweens.add({ targets: flash, alpha: 0, duration: 260, onComplete: () => flash.destroy() });
  }

  private updateEffects(dt: number): void {
    for (let index = this.halves.length - 1; index >= 0; index -= 1) {
      const half = this.halves[index];
      if (!half) continue;
      half.age += dt;
      half.vy += GRAVITY * dt;
      half.node.x += half.vx * dt;
      half.node.y += half.vy * dt;
      half.rotation += half.spin * dt;
      if (half.age >= HALF_LIFE_SECONDS || half.node.y > BOARD_HEIGHT + 80) {
        half.node.destroy();
        this.halves.splice(index, 1);
        continue;
      }
      half.node.setRotation(Phaser.Math.DegToRad(half.rotation));
      half.node.setScale(1 - 0.25 * (half.age / HALF_LIFE_SECONDS));
      half.node.setAlpha(1 - half.age / HALF_LIFE_SECONDS);
    }

    for (let index = this.juice.length - 1; index >= 0; index -= 1) {
      const drop = this.juice[index];
      if (!drop) continue;
      drop.age += dt;
      drop.vy += GRAVITY * 0.8 * dt;
      drop.node.x += drop.vx * dt;
      drop.node.y += drop.vy * dt;
      if (drop.age >= JUICE_LIFE_SECONDS) {
        drop.node.destroy();
        this.juice.splice(index, 1);
        continue;
      }
      drop.node.setAlpha(1 - drop.age / JUICE_LIFE_SECONDS);
    }

    for (let index = this.pops.length - 1; index >= 0; index -= 1) {
      const pop = this.pops[index];
      if (!pop) continue;
      pop.age += dt;
      if (pop.age >= POP_LIFE_SECONDS) {
        pop.node.destroy();
        this.pops.splice(index, 1);
        continue;
      }
      const progress = pop.age / POP_LIFE_SECONDS;
      pop.node.setPosition(pop.node.x, pop.originY - 46 * progress);
      pop.node.setScale(1 + 0.3 * Math.max(0, 1 - pop.age / 0.12));
      pop.node.setAlpha(1 - progress);
    }

    for (let index = this.rings.length - 1; index >= 0; index -= 1) {
      const ring = this.rings[index];
      if (!ring) continue;
      ring.age += dt;
      if (ring.age >= RING_LIFE_SECONDS) {
        ring.node.destroy();
        this.rings.splice(index, 1);
        continue;
      }
      ring.node.setRadius(8 + ring.age * 480);
      ring.node.setAlpha(1 - ring.age / RING_LIFE_SECONDS);
    }
  }

  private clearField(): void {
    this.tweens.killAll();
    for (const node of this.itemNodes.values()) node.container.destroy();
    this.itemNodes.clear();
    for (const half of this.halves) half.node.destroy();
    this.halves = [];
    for (const drop of this.juice) drop.node.destroy();
    this.juice = [];
    for (const pop of this.pops) pop.node.destroy();
    this.pops = [];
    for (const ring of this.rings) ring.node.destroy();
    this.rings = [];
    this.trail = [];
    this.trailGfx?.clear();
  }

  /* ---------------------------------- toast ---------------------------------- */

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const run = this.session.run;
    this.shell.setChip(
      "level",
      this.session.levelIndex <= CAMPAIGN_LEVELS
        ? `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`
        : `${this.session.levelIndex}+`,
    );
    this.shell.setChip("score", String(run.score));
    this.shell.setChip("target", String(run.target));
    this.shell.setChip(
      "lives",
      "\u2665".repeat(Math.max(0, run.lives)) +
        "\u2661".repeat(Math.max(0, this.session.maxLives - run.lives)),
    );
    this.shell.setChip("combo", run.combo >= 2 ? `\u00d7${run.combo}` : "\u2013");
    this.shell.setChip("best", String(this.session.bestScore));
  }

  private handleResult(result: LevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.run.status === "playing") return;
      const won = result.won;
      const title = won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Level 100 Clear!"
          : "Level Clear!"
        : "Level Failed";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.campaignComplete
          ? " Campaign complete! Endless levels 101+ are open."
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won) {
        actions.push({
          label: `Next Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry Level", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: `${levelLabel(result.level)} \u00b7 ${this.session.run.reason} \u00b7 Score ${result.score}/${result.target}. Best ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}
