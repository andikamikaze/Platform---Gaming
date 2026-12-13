/*
 * Phaser view for Arena Battle. All rules, physics and bot AI live in
 * logic.ts/session.ts; this file draws the arena, fighters, ball and effects,
 * and turns keyboard, pointer and touch-pad input into seat commands.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BR,
  FH,
  K,
  PR,
  type ArenaEvent,
  type Command,
  type PlayerState,
  type Vec,
  clamp,
  fighterAt,
  teamAt,
  timerText,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { fromCommand } from "./online";
import { ArenaSession, type ArenaMatchResult } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  bgTop: 0x070b18,
  bgBottom: 0x04060d,
  white: 0xffffff,
  ink: 0xe2e8f0,
  muted: 0x94a3b8,
  ball: 0xffc857,
  ballLight: 0xfff7e0,
  ballDark: 0xb45309,
  barrierSide: 0x16213b,
  barrierTop: 0x334155,
  barrierTop2: 0x1e293b,
  green: 0x34d399,
  amber: 0xfbbf24,
  danger: 0xf87171,
  shadow: 0x000000,
} as const;

type BannerVariant = "normal" | "count" | "small";

interface Projection {
  s: number;
  cx: number;
  cy: number;
}

interface InputState {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  life: number;
  max: number;
  col: number;
  size: number;
  rect: boolean;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  col: number;
  arc?: number;
  ang?: number;
}

interface Beam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  col: number;
  life: number;
  max: number;
}

interface FloatText {
  x: number;
  y: number;
  txt: string;
  col: number;
  size: number;
  life: number;
  max: number;
}

interface BannerState {
  text: string;
  col: number;
  until: number;
  variant: BannerVariant;
}

export interface ArenaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function hexColor(value: string): number {
  const clean = value.replace("#", "");
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

function pointInPoly(x: number, y: number, poly: readonly Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i];
    const b = poly[j];
    if (!a || !b) continue;
    const intersect = a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Phaser 4's Graphics point helpers want real Vector2 instances. */
function v2(points: ReadonlyArray<{ x: number; y: number }>): Phaser.Math.Vector2[] {
  return points.map((p) => new Phaser.Math.Vector2(p.x, p.y));
}

export class ArenaBattleScene extends Phaser.Scene {
  readonly session: ArenaSession;

  private readonly shell: GameShell;
  private readonly hooks: ArenaSceneHooks;

  private floorG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private labelTexts: Phaser.GameObjects.Text[] = [];
  private floatTexts: Phaser.GameObjects.Text[] = [];
  private floatPool: FloatText[] = [];

  private projection: Projection = { s: 1, cx: 0, cy: 0 };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private floorKey = "";

  private readonly keys = new Set<string>();
  private mouse = { x: null as number | null, y: null as number | null, left: false };
  private pending = { skill: false, dash: false, grab: false };

  private parts: Particle[] = [];
  private rings: Ring[] = [];
  private beams: Beam[] = [];
  private cracks: Vec[] = [];
  private shakeUntil = 0;
  private banner: BannerState | null = null;
  private toast: { text: string; until: number } | null = null;

  constructor(shell: GameShell, hooks: ArenaSceneHooks) {
    super("arena-battle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ArenaSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bgTop);
    this.floorG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const textStyle = {
      fontFamily: "system-ui, sans-serif",
      fontStyle: "bold",
      color: "#e2e8f0",
    } as const;
    this.bannerText = this.add.text(0, 0, "", { ...textStyle, fontSize: "44px" }).setOrigin(0.5, 0.5).setAlpha(0);
    this.toastText = this.add
      .text(0, 0, "", { ...textStyle, fontSize: "12px", backgroundColor: "rgba(15,23,42,0.9)", padding: { x: 12, y: 5 } })
      .setOrigin(0.5, 1)
      .setAlpha(0);
    this.hintText = this.add.text(0, 0, "", { ...textStyle, fontSize: "10px", color: "#94a3b8" }).setAlpha(0.9);
    for (let i = 0; i < 4; i += 1) {
      this.labelTexts.push(
        this.add.text(0, 0, "", { ...textStyle, fontSize: "10px" }).setOrigin(0.5, 1),
      );
    }
    for (let i = 0; i < 10; i += 1) {
      this.floatTexts.push(
        this.add.text(0, 0, "", { ...textStyle, fontSize: "14px" }).setOrigin(0.5, 1).setAlpha(0),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    window.addEventListener("blur", this.handleBlur);
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("blur", this.handleBlur);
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
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.session.online) {
        this.session.online.sendLocalInput(fromCommand(this.buildCommand()));
        this.session.online.update();
      } else {
        this.session.advance(dt, this.buildCommands());
      }
    }
    for (const event of this.session.takeEvents()) this.handleEvent(event, dt);
    this.stepEffects(dt);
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
    if (this.session.online) return;
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cycleFighter(direction = 1): void {
    if (this.session.online) return;
    this.session.cycleFighter(direction);
    this.resetView();
    this.showToast(`${fighterAt(this.session.fighter).name} \u00b7 P1`, 1.4);
  }

  private resetView(): void {
    this.parts = [];
    this.rings = [];
    this.beams = [];
    this.cracks = [];
    this.banner = null;
    this.toast = null;
    this.floatPool = [];
    this.floorKey = "";
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) {
      this.pending.skill = true;
      return;
    }
    this.mouse.left = true;
    this.mouse.x = pointer.x;
    this.mouse.y = pointer.y;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.mouse.x = pointer.x;
    this.mouse.y = pointer.y;
  }

  private handlePointerUp(): void {
    this.mouse.left = false;
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.mouse.left = false;
  };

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
    this.keys.add(code);
    if (event.repeat) return;
    switch (code) {
      case "Space":
        event.preventDefault();
        this.pending.dash = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.pending.grab = true;
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyF":
        event.preventDefault();
        this.cycleFighter(event.shiftKey ? -1 : 1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private inputState(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    return {
      up: held("KeyW") || this.shell.isControlDown(0, "up"),
      down: held("KeyS") || this.shell.isControlDown(0, "down"),
      left: held("KeyA") || this.shell.isControlDown(0, "left"),
      right: held("KeyD") || this.shell.isControlDown(0, "right"),
    };
  }

  private pollPad(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    const hint = this.shell.consumePress(0, "hint");
    const fighter = this.shell.consumePress(0, "fighter");
    if (frozen) return;
    if (hint) this.hint();
    if (fighter) this.cycleFighter(1);
  }

  private screenToWorld(px: number, py: number): Vec {
    const { s, cx, cy } = this.projection;
    return { x: (px - cx) / s, y: (py - cy) / (s * K) };
  }

  private localSeat(): number {
    return this.session.online?.seat ?? 0;
  }

  private buildCommand(): Command {
    const input = this.inputState();
    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    let aimX: number | null = null;
    let aimY: number | null = null;
    if (this.mouse.x !== null && this.mouse.y !== null) {
      const world = this.screenToWorld(this.mouse.x, this.mouse.y);
      aimX = world.x;
      aimY = world.y;
    } else if (mx || my) {
      const player = this.session.state.players[this.localSeat()];
      if (player) {
        aimX = player.x + mx * 140;
        aimY = player.y + my * 140;
      }
    }
    const cmd: Command = {
      mx,
      my,
      ax: aimX,
      ay: aimY,
      atk: this.mouse.left || this.shell.isControlDown(0, "attack"),
      skl: this.pending.skill || this.shell.consumePress(0, "skill"),
      dash: this.pending.dash || this.shell.consumePress(0, "dash"),
      grab: this.pending.grab || this.shell.consumePress(0, "grab"),
    };
    this.pending.skill = false;
    this.pending.dash = false;
    this.pending.grab = false;
    return cmd;
  }

  private buildCommands(): Array<Command | null> {
    return [this.buildCommand(), null, null, null];
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- panels -------------------------------- */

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

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availableW / 1480, availableH / 660), 0.1, 2.5);
    this.projection = { s, cx: width / 2, cy: margin + availableH / 2 + 10 };
    this.floorKey = "";
  }

  private px(x: number): number {
    return this.projection.cx + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.cy + y * this.projection.s * K;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawFloor();
    this.drawEntities();
    this.drawFx();
    this.drawTexts();
  }

  private drawFloor(): void {
    const g = this.floorG;
    if (!g) return;
    const layout = this.session.state.arena;
    const key = `${layout.index}|${layout.patternIndex}|${layout.seed}|${this.projection.s.toFixed(4)}|${this.scale.width}x${this.scale.height}`;
    if (key === this.floorKey) return;
    this.floorKey = key;
    g.clear();

    const { width, height } = this.scale;
    g.fillGradientStyle(COL.bgTop, COL.bgTop, COL.bgBottom, COL.bgBottom, 1);
    g.fillRect(0, 0, width, height);

    const s = this.projection.s;
    const poly = layout.poly;
    const points = poly.map((v) => new Phaser.Math.Vector2(this.px(v.x), this.py(v.y)));

    // crowd dots outside the arena
    const rng = mulberrySeeded(1337);
    const dotColors = [0x334155, 0x475569, 0x7c3aed, 0x0891b2, 0xbe123c, 0xa16207];
    for (let i = 0; i < 260; i += 1) {
      const x = (rng() * 2 - 1) * (layout.A + 130);
      const y = (rng() * 2 - 1) * (layout.B + 120);
      if (pointInPoly(x, y, poly)) continue;
      const col = dotColors[(rng() * dotColors.length) | 0] ?? 0x334155;
      g.fillStyle(col, 0.25 + rng() * 0.5);
      g.fillCircle(this.px(x), this.py(y) - 6 * s, (1.4 + rng() * 1.8) * s);
    }

    // arena floor
    const def = layout.def;
    g.fillStyle(hexColor(def.floor[1]), 1);
    g.fillPoints(points, true);

    // grid clipped by sampling inside the polygon
    const gridColor = hexColor(def.edge);
    for (let x = -layout.A; x <= layout.A; x += 80) {
      let inside = pointInPoly(x, -layout.B, poly);
      for (let y = -layout.B + 8; y <= layout.B; y += 8) {
        const now = pointInPoly(x, y, poly);
        if (inside && now) {
          g.lineStyle(1, gridColor, 0.09);
          g.lineBetween(this.px(x), this.py(y - 8), this.px(x), this.py(y));
        }
        inside = now;
      }
    }
    for (let y = -layout.B; y <= layout.B; y += 80) {
      let inside = pointInPoly(-layout.A, y, poly);
      for (let x = -layout.A + 8; x <= layout.A; x += 8) {
        const now = pointInPoly(x, y, poly);
        if (inside && now) {
          g.lineStyle(1, gridColor, 0.09);
          g.lineBetween(this.px(x - 8), this.py(y), this.px(x), this.py(y));
        }
        inside = now;
      }
    }

    // centre line and circle
    g.lineStyle(2, 0x94a3b8, 0.18);
    for (let y = -layout.B; y < layout.B; y += 18) {
      g.lineBetween(this.px(0), this.py(y), this.px(0), this.py(Math.min(layout.B, y + 10)));
    }
    g.lineStyle(3 * s, 0x29d8e5, 0.4);
    g.strokeEllipse(this.px(0), this.py(0), 240 * s, 240 * s * K);
    g.lineStyle(2 * s, 0x29d8e5, 0.25);
    g.strokeEllipse(this.px(0), this.py(0), 92 * s, 92 * s * K);
    g.fillStyle(0x29d8e5, 0.5);
    g.fillEllipse(this.px(0), this.py(0), 10 * s, 10 * s * K);

    // goal mouths, nets, posts, anti-camp zones
    for (const side of [-1, 1] as const) {
      const team = teamAt(side === -1 ? 0 : 1);
      const col = hexColor(team.col);
      const x0 = side * layout.A;
      const x1 = side * (layout.A + layout.GD);
      g.fillStyle(col, 0.1);
      g.fillPoints(
        v2([
          { x: this.px(x0), y: this.py(-layout.GH) },
          { x: this.px(x1), y: this.py(-layout.GH) },
          { x: this.px(x1), y: this.py(layout.GH) },
          { x: this.px(x0), y: this.py(layout.GH) },
        ]),
        true,
      );
      g.lineStyle(1, col, 0.35);
      for (let i = 1; i < 5; i += 1) {
        const yy = -layout.GH + (i * layout.GH * 2) / 5;
        g.lineBetween(this.px(x0), this.py(yy), this.px(x1), this.py(yy));
      }
      for (let i = 1; i < 4; i += 1) {
        const xx = x0 + ((x1 - x0) * i) / 4;
        g.lineBetween(this.px(xx), this.py(-layout.GH), this.px(xx), this.py(layout.GH));
      }
      // anti-camp zone
      g.fillStyle(col, 0.05);
      const zx = side === -1 ? -layout.A : layout.A - 150;
      g.fillRect(this.px(zx), this.py(-layout.GH - 40), 150 * s, (layout.GH * 2 + 80) * s * K);

      // 3D goal posts
      const ph = 46 * s;
      const pw = 5 * s;
      for (const yy of [-layout.GH, layout.GH]) {
        const gx = this.px(x0);
        const gy = this.py(yy);
        g.fillStyle(col, 0.22);
        g.fillEllipse(gx, gy, 22 * s, 10 * s);
        g.fillStyle(col, 0.55);
        g.fillPoints(
          v2([
            { x: gx - pw, y: gy },
            { x: gx, y: gy - 2 * s },
            { x: gx, y: gy - 2 * s - ph },
            { x: gx - pw, y: gy - ph },
          ]),
          true,
        );
        g.fillStyle(col, 1);
        g.fillRect(gx - pw * 0.3, gy - ph - 2 * s, pw * 1.3, ph);
        g.fillStyle(COL.white, 0.7);
        g.fillRect(gx - pw * 0.3, gy - ph - 2 * s, pw * 0.4, ph);
      }
      g.lineStyle(3.5 * s, col, 1);
      g.lineBetween(
        this.px(x0),
        this.py(-layout.GH) - ph - 2 * s,
        this.px(x0),
        this.py(layout.GH) - ph - 2 * s,
      );
    }

    // walls (extruded), drawn far-to-near
    const wallH = 30 * s;
    const walls = layout.edges
      .filter((edge) => !edge.goal)
      .map((edge) => ({ edge, y: (edge.a.y + edge.b.y) / 2 }))
      .sort((a, b) => a.y - b.y);
    const edgeCol = hexColor(def.edge);
    for (const { edge } of walls) {
      const ax = this.px(edge.a.x);
      const ay = this.py(edge.a.y);
      const bx = this.px(edge.b.x);
      const by = this.py(edge.b.y);
      const shade = clamp(0.5 + 0.4 * -edge.ny, 0.25, 0.9);
      g.fillStyle(edgeCol, 0.14 + shade * 0.18);
      g.fillPoints(
        v2([
          { x: ax, y: ay },
          { x: bx, y: by },
          { x: bx, y: by - wallH },
          { x: ax, y: ay - wallH },
        ]),
        true,
      );
      g.lineStyle(2 * s, edgeCol, 0.65);
      g.lineBetween(ax, ay - wallH, bx, by - wallH);
    }
  }

  private drawEntities(): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();
    const st = this.session.state;
    const t = this.clockMs;

    for (const bar of st.barriers) {
      if (bar.hp > 0) {
        g.fillStyle(COL.shadow, 0.3);
        g.fillEllipse(this.px(bar.x), this.py(bar.y), bar.w * 1.1 * this.projection.s, bar.h * 2.2 * this.projection.s * K);
      }
    }

    interface Item {
      y: number;
      draw: () => void;
    }
    const items: Item[] = [];
    for (const bar of st.barriers) {
      if (bar.hp > 0) items.push({ y: bar.y, draw: () => this.drawBarrier(g, bar) });
    }
    for (const p of st.players) items.push({ y: p.y, draw: () => this.drawPlayer(g, p, t) });
    items.push({ y: st.ball.y + 2, draw: () => this.drawBall(g, st.ball, t) });
    items.sort((a, b) => a.y - b.y);
    for (const item of items) item.draw();

    // goal mouth pulse
    for (const side of [-1, 1] as const) {
      const team = teamAt(side === -1 ? 0 : 1);
      const pulse = 0.12 + 0.08 * Math.sin(t * 0.004 + side);
      g.fillStyle(hexColor(team.col), pulse);
      g.fillRect(
        this.px(side * st.arena.A) - 3 * this.projection.s,
        this.py(-st.arena.GH),
        6 * this.projection.s,
        st.arena.GH * 2 * this.projection.s * K,
      );
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, p: PlayerState, tNow: number): void {
    const s = this.projection.s;
    const team = teamAt(p.team);
    const teamCol = hexColor(team.col);
    const fighter = fighterAt(p.f);
    if (p.koT > 0) {
      const sp = this.session.state.arena.spawns[p.slot] ?? { x: 0, y: 0 };
      const frac = 1 - p.koT / 5;
      g.lineStyle(3 * s, teamCol, 0.35);
      g.strokeEllipse(this.px(sp.x), this.py(sp.y), 52 * s, 52 * s * K);
      g.lineStyle(3 * s, teamCol, 1);
      g.beginPath();
      g.arc(this.px(sp.x), this.py(sp.y), 26 * s, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2, false, 0.02);
      g.strokePath();
      return;
    }

    // team marker under the fighter
    const mr = 32 * s;
    const mx = this.px(p.x);
    const my = this.py(p.y);
    g.fillStyle(teamCol, 0.16);
    g.lineStyle(2 * s, teamCol, 0.9);
    g.beginPath();
    if (team.shape === "tri") {
      g.moveTo(mx, my - mr * K);
      g.lineTo(mx + mr * 0.9, my + mr * K * 0.7);
      g.lineTo(mx - mr * 0.9, my + mr * K * 0.7);
    } else {
      g.moveTo(mx, my - mr * K);
      g.lineTo(mx + mr, my);
      g.lineTo(mx, my + mr * K);
      g.lineTo(mx - mr, my);
    }
    g.closePath();
    g.fillPath();
    g.strokePath();

    // shadow
    g.fillStyle(COL.shadow, 0.4);
    g.fillEllipse(this.px(p.x), this.py(p.y), PR * 1.9 * s, PR * 0.95 * s);

    const bx = this.px(p.x);
    const by = this.py(p.y) - 20 * s;
    const r = PR * s;
    const topY = by - FH * s;
    // dash / rush afterimage
    if (p.dashT > 0 || p.rushT > 0) {
      g.fillStyle(hexColor(fighter.col), 0.25);
      g.fillCircle(bx - p.vx * 0.03 * s, topY - p.vy * 0.03 * s * K, r);
    }
    const alpha = p.invulnT > 0 ? 0.55 + 0.3 * Math.sin(tNow * 0.02) : 1;
    // extruded body
    const steps = 6;
    const sideH = FH * s;
    g.fillStyle(hexColor(fighter.col2), alpha);
    for (let i = 1; i <= steps; i += 1) {
      this.fighterBodyPath(g, p.f, bx, by - (sideH * i) / steps, r);
      g.fillPath();
    }
    // top surface
    this.fighterBodyPath(g, p.f, bx, topY, r);
    g.fillStyle(hexColor(fighter.col), alpha);
    g.fillPath();
    g.lineStyle(2.6 * s, teamCol, alpha);
    this.fighterBodyPath(g, p.f, bx, topY, r);
    g.strokePath();
    this.drawFace(g, p.f, bx, topY, r * 0.8, alpha);

    // aim wedge
    const dx = Math.cos(p.aim);
    const dy = Math.sin(p.aim) * K;
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl;
    const uy = dy / dl;
    g.fillStyle(COL.white, 0.9);
    g.fillPoints(
      v2([
        { x: bx + ux * (r + 9 * s), y: topY + uy * (r + 9 * s) },
        { x: bx + ux * r * 0.8 - uy * 5 * s, y: topY + uy * r * 0.8 + ux * 5 * s },
        { x: bx + ux * r * 0.8 + uy * 5 * s, y: topY + uy * r * 0.8 - ux * 5 * s },
      ]),
      true,
    );

    if (p.flashT > 0) {
      g.fillStyle(COL.white, (p.flashT / 0.12) * 0.8);
      g.fillCircle(bx, topY, r + 2);
    }
    if (p.stunT > 0) {
      g.fillStyle(0xfde047, 1);
      for (let i = 0; i < 3; i += 1) {
        const a = tNow * 0.008 + i * 2.1;
        g.fillCircle(bx + Math.cos(a) * r * 0.9, topY - r - 6 * s + Math.sin(a) * 3 * s, 2.4 * s);
      }
    }

    // small HP bar above the head
    const w = 36 * s;
    const hpFrac = clamp(p.hp / Math.max(1, p.maxHp), 0, 1);
    g.fillStyle(COL.shadow, 0.55);
    g.fillRect(bx - w / 2, topY - r - 12 * s, w, 4 * s);
    g.fillStyle(hpFrac > 0.35 ? teamCol : COL.danger, 1);
    g.fillRect(bx - w / 2, topY - r - 12 * s, w * hpFrac, 4 * s);

    // label
    const label = this.labelTexts[p.slot];
    if (label) {
      label
        .setVisible(true)
        .setText(p.bot ? "BOT" : `P${p.slot + 1}`)
        .setColor(team.col)
        .setFontSize(10 * s)
        .setPosition(bx, topY - r - 14 * s);
    }

    // anti-camp warning ring
    if (p.campT > 1.2) {
      g.lineStyle(2.5 * s, COL.danger, 0.4 + 0.4 * Math.sin(tNow * 0.02));
      g.strokeEllipse(this.px(p.x), this.py(p.y), 80 * s, 80 * s * K);
    }
  }

  private fighterBodyPath(g: Phaser.GameObjects.Graphics, f: number, x: number, y: number, r: number): void {
    g.beginPath();
    if (f === 0) {
      g.moveTo(x, y - r * 1.16);
      this.quad(g, x, y - r * 1.16, x + r * 1.12, y - r * 0.24, x + r * 0.86, y + r * 0.72);
      this.quad(g, x + r * 0.86, y + r * 0.72, x, y + r * 1.12, x - r * 0.86, y + r * 0.72);
      this.quad(g, x - r * 0.86, y + r * 0.72, x - r * 1.12, y - r * 0.24, x, y - r * 1.16);
    } else if (f === 1) {
      for (let i = 0; i < 6; i += 1) {
        const a = -Math.PI / 2 + (i * Math.PI) / 3;
        const vx = x + Math.cos(a) * r;
        const vy = y + Math.sin(a) * r;
        if (i) g.lineTo(vx, vy);
        else g.moveTo(vx, vy);
      }
    } else if (f === 2) {
      for (let i = 0; i < 8; i += 1) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        const vx = x + Math.cos(a) * r * 1.04;
        const vy = y + Math.sin(a) * r * 1.04;
        if (i) g.lineTo(vx, vy);
        else g.moveTo(vx, vy);
      }
    } else {
      g.moveTo(x - r * 0.6, y - r * 0.74);
      g.lineTo(x - r * 1.02, y - r * 1.32);
      g.lineTo(x - r * 0.5, y - r * 0.96);
      this.quad(g, x - r * 0.5, y - r * 0.96, x, y - r * 1.18, x + r * 0.5, y - r * 0.96);
      g.lineTo(x + r * 1.02, y - r * 1.32);
      g.lineTo(x + r * 0.6, y - r * 0.74);
      this.quad(g, x + r * 0.6, y - r * 0.74, x + r * 1.14, y + r * 0.22, x + r * 0.72, y + r * 0.82);
      this.quad(g, x + r * 0.72, y + r * 0.82, x, y + r * 1.16, x - r * 0.72, y + r * 0.82);
      this.quad(g, x - r * 0.72, y + r * 0.82, x - r * 1.14, y + r * 0.22, x - r * 0.6, y - r * 0.74);
    }
    g.closePath();
  }

  private quad(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    steps = 7,
  ): void {
    for (let i = 1; i <= steps; i += 1) {
      const t = i / steps;
      const mt = 1 - t;
      g.lineTo(mt * mt * x0 + 2 * mt * t * cx + t * t * x1, mt * mt * y0 + 2 * mt * t * cy + t * t * y1);
    }
  }

  private drawFace(
    g: Phaser.GameObjects.Graphics,
    f: number,
    x: number,
    y: number,
    r: number,
    alpha: number,
  ): void {
    if (f === 0) {
      g.fillStyle(0x312e81, alpha);
      g.beginPath();
      g.moveTo(x, y - r * 1.05);
      this.quad(g, x, y - r * 1.05, x + r * 1.1, y - r * 0.2, x + r * 0.7, y + r * 0.6);
      g.lineTo(x - r * 0.7, y + r * 0.6);
      this.quad(g, x - r * 0.7, y + r * 0.6, x - r * 1.1, y - r * 0.2, x, y - r * 1.05);
      g.fillPath();
      g.fillStyle(0xc4b5fd, alpha);
      g.fillCircle(x - r * 0.26, y, r * 0.12);
      g.fillCircle(x + r * 0.26, y, r * 0.12);
    } else if (f === 1) {
      g.fillStyle(0x7c2d12, alpha);
      g.fillCircle(x, y, r * 0.82);
      g.fillStyle(0xfde047, alpha);
      g.fillEllipse(x - r * 0.3, y - r * 0.12, r * 0.44, r * 0.28);
      g.fillEllipse(x + r * 0.3, y - r * 0.12, r * 0.44, r * 0.28);
      g.lineStyle(r * 0.1, 0xfde047, alpha);
      g.lineBetween(x - r * 0.3, y + r * 0.34, x + r * 0.3, y + r * 0.34);
    } else if (f === 2) {
      g.fillStyle(0x0c4a6e, alpha);
      g.fillRect(x - r * 0.72, y - r * 0.34, r * 1.44, r * 0.5);
      g.fillStyle(0x7dd3fc, alpha);
      g.fillRect(x - r * 0.56, y - r * 0.2, r * 1.12, r * 0.22);
      g.fillStyle(0x38bdf8, alpha);
      g.fillRect(x - r * 0.2, y + r * 0.3, r * 0.4, r * 0.14);
    } else {
      g.fillStyle(0xf8fafc, alpha);
      for (let i = 0; i < 8; i += 1) {
        const a = (i / 8) * Math.PI * 2;
        g.fillCircle(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72, r * 0.3);
      }
      g.fillStyle(0x94a3b8, alpha);
      g.fillPoints(
        v2([
          { x: x - r * 0.55, y: y - r * 0.62 },
          { x: x - r * 0.85, y: y - r * 1.1 },
          { x: x - r * 0.25, y: y - r * 0.8 },
        ]),
        true,
      );
      g.fillPoints(
        v2([
          { x: x + r * 0.55, y: y - r * 0.62 },
          { x: x + r * 0.85, y: y - r * 1.1 },
          { x: x + r * 0.25, y: y - r * 0.8 },
        ]),
        true,
      );
      g.fillStyle(0x0f172a, alpha);
      g.fillCircle(x - r * 0.26, y - r * 0.05, r * 0.11);
      g.fillCircle(x + r * 0.26, y - r * 0.05, r * 0.11);
      g.fillStyle(0xe2e8f0, alpha);
      g.fillEllipse(x, y + r * 0.34, r * 0.6, r * 0.36);
    }
  }

  private drawBarrier(g: Phaser.GameObjects.Graphics, bar: BarrierLike): void {
    const s = this.projection.s;
    const co = Math.cos(bar.ang);
    const si = Math.sin(bar.ang);
    const corners = [
      [-bar.w / 2, -bar.h / 2],
      [bar.w / 2, -bar.h / 2],
      [bar.w / 2, bar.h / 2],
      [-bar.w / 2, bar.h / 2],
    ].map(([lx, ly]) => ({
      x: bar.x + (lx ?? 0) * co - (ly ?? 0) * si,
      y: bar.y + (lx ?? 0) * si + (ly ?? 0) * co,
    }));
    const hpFrac = bar.hp / Math.max(1, bar.max);
    const bhh = bar.hh * s;
    const edge = hpFrac > 0.6 ? COL.green : hpFrac > 0.3 ? COL.amber : COL.danger;
    for (let i = 0; i < 4; i += 1) {
      const a = corners[i];
      const b = corners[(i + 1) % 4];
      if (!a || !b) continue;
      if ((a.y + b.y) / 2 < bar.y - 2) continue;
      g.fillStyle(COL.barrierSide, 1);
      g.fillPoints(
        v2([
          { x: this.px(a.x), y: this.py(a.y) },
          { x: this.px(b.x), y: this.py(b.y) },
          { x: this.px(b.x), y: this.py(b.y) - bhh },
          { x: this.px(a.x), y: this.py(a.y) - bhh },
        ]),
        true,
      );
      g.lineStyle(1, 0x38bdf8, 0.2);
      g.strokePoints(
        v2([
          { x: this.px(a.x), y: this.py(a.y) },
          { x: this.px(b.x), y: this.py(b.y) },
          { x: this.px(b.x), y: this.py(b.y) - bhh },
          { x: this.px(a.x), y: this.py(a.y) - bhh },
        ]),
        true,
      );
    }
    const top = corners.map((v) => new Phaser.Math.Vector2(this.px(v.x), this.py(v.y) - bhh));
    g.fillStyle(COL.barrierTop, 1);
    g.fillPoints(top, true);
    const topCenter = { x: this.px(bar.x), y: this.py(bar.y) - bhh };
    g.fillStyle(COL.barrierTop2, 0.9);
    g.fillPoints(
      v2(
        top.map((v) => ({
          x: topCenter.x + (v.x - topCenter.x) * 0.68,
          y: topCenter.y + (v.y - topCenter.y) * 0.68,
        })),
      ),
      true,
    );
    g.lineStyle(2 * s, edge, 1);
    g.strokePoints(top, true);
    g.lineStyle(3 * s, edge, 0.7);
    g.lineBetween(
      this.px(bar.x - co * bar.w * 0.36),
      this.py(bar.y - si * bar.w * 0.36) - bhh,
      this.px(bar.x + co * bar.w * 0.36),
      this.py(bar.y + si * bar.w * 0.36) - bhh,
    );
    if (hpFrac < 0.55) {
      g.lineStyle(1.6 * s, 0x020610, 0.8);
      g.beginPath();
      g.moveTo(this.px(bar.x - co * 20 + si * 8), this.py(bar.y - si * 20 - co * 8) - bhh);
      g.lineTo(this.px(bar.x + si * 4), this.py(bar.y - co * 4) - bhh);
      g.lineTo(this.px(bar.x + co * 24 - si * 6), this.py(bar.y + si * 24 + co * 6) - bhh);
      g.strokePath();
    }
  }

  private drawBall(g: Phaser.GameObjects.Graphics, b: BallLike, _t: number): void {
    const s = this.projection.s;
    if (b.trail.length > 1) {
      for (let i = 0; i < b.trail.length; i += 1) {
        const t = b.trail[i];
        if (!t) continue;
        const a = ((i + 1) / b.trail.length) * 0.25;
        g.fillStyle(COL.ball, a);
        g.fillCircle(this.px(t.x), this.py(t.y) - 10 * s, BR * s * (0.4 + (0.6 * (i + 1)) / b.trail.length));
      }
    }
    g.fillStyle(COL.shadow, 0.4);
    g.fillEllipse(this.px(b.x), this.py(b.y), BR * 1.8 * s, BR * 0.9 * s);
    const bx = this.px(b.x);
    const by = this.py(b.y) - 10 * s;
    const r = BR * s;
    g.fillStyle(COL.ball, 1);
    g.fillCircle(bx, by, r);
    g.fillStyle(COL.ballLight, 0.9);
    g.fillCircle(bx - r * 0.3, by - r * 0.35, r * 0.45);
    g.fillStyle(COL.ballDark, 0.65);
    g.fillCircle(bx + r * 0.25, by + r * 0.3, r * 0.5);
    g.lineStyle(1.2 * s, COL.white, 0.5);
    g.beginPath();
    g.arc(bx, by, r * 0.55, -0.6, 1.4, false, 0.02);
    g.strokePath();
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const s = this.projection.s;
    const st = this.session.state;

    // decals: cracks
    for (const crack of this.cracks) this.drawCrack(g, crack.x, crack.y);

    // projectiles
    for (const pr of st.proj) {
      const bx = this.px(pr.x);
      const by = this.py(pr.y) - 18 * s;
      g.lineStyle(pr.r * s * 0.9, hexColor(pr.col), 0.5);
      g.lineBetween(bx - pr.vx * 0.02 * s, by - pr.vy * 0.02 * s * K, bx, by);
      g.fillStyle(COL.white, 1);
      g.fillCircle(bx, by, pr.r * s * 0.6);
      g.fillStyle(hexColor(pr.col), 0.6);
      g.fillCircle(bx, by, pr.r * s);
    }

    // beams
    for (const beam of this.beams) {
      const a = beam.life / beam.max;
      const x1 = this.px(beam.x1);
      const y1 = this.py(beam.y1) - 20 * s;
      const x2 = this.px(beam.x2);
      const y2 = this.py(beam.y2) - 20 * s;
      g.lineStyle(22 * s * a, beam.col, a * 0.35);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(6 * s * a, beam.col, a);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(2 * s * a, COL.white, a);
      g.lineBetween(x1, y1, x2, y2);
    }

    // rings
    for (const ring of this.rings) {
      const t = 1 - ring.life / ring.max;
      const r = ring.r0 + (ring.r1 - ring.r0) * t;
      g.lineStyle(3 * s, ring.col, (1 - t) * 0.8);
      g.strokeEllipse(this.px(ring.x), this.py(ring.y), r * 2 * s, r * 2 * s * K);
    }

    // particles
    for (const p of this.parts) {
      const a = clamp(p.life / p.max, 0, 1);
      const x = this.px(p.x);
      const y = this.py(p.y) - p.z * s;
      if (p.rect) {
        g.fillStyle(p.col, a);
        g.fillRect(x - (p.size * s) / 2, y - (p.size * s) / 2, p.size * s, p.size * s * 0.7);
      } else {
        g.fillStyle(p.col, a);
        g.fillCircle(x, y, p.size * s * a);
      }
    }
  }

  private drawCrack(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const s = this.projection.s;
    const rng = mulberrySeeded((x * 13 + y * 7) | 0);
    g.lineStyle(2.2 * s, 0x020610, 0.75);
    for (let i = 0; i < 7; i += 1) {
      const a = rng() * Math.PI * 2;
      let cx0 = x;
      let cy0 = y;
      g.beginPath();
      g.moveTo(this.px(cx0), this.py(cy0));
      const segs = 3 + ((rng() * 3) | 0);
      for (let seg = 0; seg < segs; seg += 1) {
        cx0 += Math.cos(a + (rng() * 2 - 1) * 0.5) * (14 + rng() * 20);
        cy0 += Math.sin(a + (rng() * 2 - 1) * 0.5) * (14 + rng() * 20);
        g.lineTo(this.px(cx0), this.py(cy0));
      }
      g.strokePath();
    }
    g.lineStyle(4 * s, 0x7dd3fc, 0.12);
    g.strokeEllipse(this.px(x), this.py(y), 80 * s, 80 * s * K);
  }

  private drawTexts(): void {
    const s = this.projection.s;
    const { width } = this.scale;
    // banner
    if (this.banner && this.clockMs < this.banner.until) {
      const node = this.bannerText;
      if (node) {
        const remaining = this.banner.until - this.clockMs;
        const alpha = clamp(remaining / 220, 0, 1);
        const variant = this.banner.variant;
        node
          .setVisible(true)
          .setText(this.banner.text)
          .setColor(`#${this.banner.col.toString(16).padStart(6, "0")}`)
          .setFontSize((variant === "count" ? 88 : variant === "small" ? 24 : 44) * s)
          .setPosition(width / 2, this.scale.height * 0.24)
          .setAlpha(alpha);
      }
    } else if (this.bannerText) {
      this.bannerText.setVisible(false);
    }
    // toast
    if (this.toast && this.clockMs < this.toast.until) {
      const node = this.toastText;
      if (node) {
        const alpha = clamp((this.toast.until - this.clockMs) / 200, 0, 1);
        node
          .setVisible(true)
          .setText(this.toast.text)
          .setFontSize(12 * Math.max(0.8, s))
          .setPosition(width / 2, this.scale.height - 12)
          .setAlpha(alpha);
      }
    } else if (this.toastText) {
      this.toastText.setVisible(false);
    }
    // hint
    const hint = this.hintText;
    if (hint) {
      const text = this.session.hintOn ? this.hintLine() : "";
      hint
        .setVisible(Boolean(text))
        .setText(text)
        .setFontSize(10 * Math.max(0.85, Math.min(1.4, s)))
        .setPosition(10, this.scale.height - 10)
        .setOrigin(0, 1);
    }
    // floating combat text
    for (let i = 0; i < this.floatTexts.length; i += 1) {
      const node = this.floatTexts[i];
      const entry = this.floatPool[i];
      if (!node) continue;
      if (!entry) {
        node.setAlpha(0);
        continue;
      }
      const a = clamp(entry.life / entry.max, 0, 1);
      node
        .setVisible(true)
        .setText(entry.txt)
        .setColor(`#${entry.col.toString(16).padStart(6, "0")}`)
        .setFontSize(entry.size * Math.max(0.8, s))
        .setPosition(this.px(entry.x), this.py(entry.y) - (1 - a) * 40 * s - 30 * s)
        .setAlpha(a);
    }
    // hide labels of KO players (drawPlayer shows respawn ring only)
    for (const p of this.session.state.players) {
      if (p.koT > 0) this.labelTexts[p.slot]?.setVisible(false);
    }
  }

  private hintLine(): string {
    const st = this.session.state;
    const me = st.players[this.localSeat()];
    if (!me) return "";
    if (st.phase === "countdown") return "Hint: bersiap \u00b7 WASD gerak \u00b7 klik serang \u00b7 Spasi dash";
    if (st.phase === "goal") return "Hint: gol! Barrier pulih di ronde baru";
    if (st.phase === "roundend" || st.phase === "matchend") return "Hint: ronde selesai";
    if (st.ball.carrier === me.slot) return "Hint: bawa bola ke gawang lawan (kanan) \u00b7 E oper \u00b7 klik tembak";
    if (st.ball.carrier >= 0) return "Hint: rebut bola dari pembawa \u00b7 klik untuk menyerang";
    if (me.hp / Math.max(1, me.maxHp) < 0.3) return "Hint: HP rendah \u00b7 hindari lawan, ambil posisi";
    if (st.sd) return "Hint: sudden death \u00b7 gol pertama menang";
    const lowBarrier = st.barriers.find((b) => b.hp > 0 && b.hp < b.max * 0.4);
    if (lowBarrier) return "Hint: barrier lawan lemah \u00b7 hancurkan untuk jalur";
    return "Hint: pukul bola ke gawang lawan \u00b7 E ambil/oper \u00b7 Spasi dash";
  }

  /* -------------------------------- effects -------------------------------- */

  private handleEvent(event: ArenaEvent, _dt: number): void {
    switch (event.type) {
      case "count":
        this.showBanner(String(event.n ?? ""), COL.amber, 850, "count");
        break;
      case "go":
        this.showBanner("GO!", COL.green, 700, "count");
        break;
      case "muzzle":
        this.addParts(
          (event.x ?? 0) + Math.cos(event.ang ?? 0) * 28,
          (event.y ?? 0) + Math.sin(event.ang ?? 0) * 28,
          3,
          hexColor(event.col ?? "#ffffff"),
          150,
          0.22,
          26,
        );
        break;
      case "spark":
        this.addParts(event.x ?? 0, event.y ?? 0, 5, hexColor(event.col ?? "#ffffff"), 220, 0.3, 22);
        break;
      case "hit":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          event.big ? 14 : 8,
          hexColor(event.col ?? "#ffffff"),
          event.big ? 380 : 260,
          0.4,
          30,
        );
        if (event.big) {
          this.addText(event.x ?? 0, event.y ?? 0, `-${event.dmg ?? 0}`, COL.white, 14);
          this.shake(4, 0.15);
        }
        break;
      case "swing":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: (event.range ?? 70) * 0.55,
          r1: (event.range ?? 70) + 14,
          life: 0.16,
          max: 0.16,
          col: hexColor(event.col ?? "#ffffff"),
        });
        break;
      case "ballhit":
        this.addParts(event.x ?? 0, event.y ?? 0, 6, COL.ball, 300, 0.3, 16);
        break;
      case "shootball":
        this.addParts(event.x ?? 0, event.y ?? 0, 10, COL.ball, 420, 0.35, 16);
        this.shake(3, 0.12);
        break;
      case "bounce":
        this.addParts(event.x ?? 0, event.y ?? 0, 3, 0x7dd3fc, 160, 0.25, 12);
        break;
      case "grab":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 10,
          r1: 44,
          life: 0.25,
          max: 0.25,
          col: COL.ball,
        });
        break;
      case "dash":
        this.addParts(event.x ?? 0, event.y ?? 0, 7, hexColor(event.col ?? "#ffffff"), 180, 0.3, 14);
        break;
      case "beam":
        this.beams.push({
          x1: event.x1 ?? 0,
          y1: event.y1 ?? 0,
          x2: event.x2 ?? 0,
          y2: event.y2 ?? 0,
          col: hexColor(event.col ?? "#ffffff"),
          life: 0.22,
          max: 0.22,
        });
        this.shake(5, 0.2);
        break;
      case "slam":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 20,
          r1: event.r ?? 180,
          life: 0.35,
          max: 0.35,
          col: hexColor(event.col ?? "#ffffff"),
        });
        this.addParts(event.x ?? 0, event.y ?? 0, 18, hexColor(event.col ?? "#ffffff"), 420, 0.5, 26);
        this.cracks.push({ x: event.x ?? 0, y: event.y ?? 0 });
        this.shake(9, 0.3);
        break;
      case "rush":
        this.addParts(event.x ?? 0, event.y ?? 0, 8, hexColor(event.col ?? "#ffffff"), 200, 0.35, 18);
        break;
      case "crack":
        this.cracks.push({ x: event.x ?? 0, y: event.y ?? 0 });
        break;
      case "break":
        this.addParts(event.x ?? 0, event.y ?? 0, 16, 0x94a3b8, 340, 0.6, 40, 500);
        this.shake(4, 0.18);
        break;
      case "ko":
        this.addParts(
          event.x ?? 0,
          event.y ?? 0,
          22,
          hexColor(teamAt(event.team ?? 0).col),
          420,
          0.7,
          36,
          300,
        );
        this.addText(event.x ?? 0, event.y ?? 0, "KO!", hexColor(teamAt(event.team ?? 0).col), 22);
        this.shake(6, 0.25);
        break;
      case "respawn":
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 8,
          r1: 60,
          life: 0.4,
          max: 0.4,
          col: hexColor(teamAt(event.team ?? 0).col),
        });
        break;
      case "goal": {
        const col = hexColor(teamAt(event.team ?? 0).col);
        const x = (event.x ?? 0) * 0.92;
        this.addParts(x, 0, 70, col, 620, 1.1, 90, 420);
        this.addParts(x, 0, 30, COL.ball, 520, 1, 80, 420);
        this.addParts(x, 0, 24, COL.white, 460, 0.9, 70, 420);
        this.showBanner(event.own ? "OWN GOAL!" : "GOAL!", col, 2100, "normal");
        this.shake(16, 0.5);
        break;
      }
      case "roundwin": {
        const team = teamAt(event.team ?? 0);
        this.showBanner(`${team.name} MENANG RONDE ${event.round ?? 1}`, hexColor(team.col), 1700, "normal");
        break;
      }
      case "matchwin": {
        const team = teamAt(event.team ?? 0);
        this.showBanner(`${team.name} MENANG!`, hexColor(team.col), 2300, "normal");
        this.shake(10, 0.5);
        break;
      }
      case "sudden":
        this.showBanner("SUDDEN DEATH", COL.danger, 2000, "normal");
        this.shake(6, 0.3);
        break;
      case "sdboost":
        this.showBanner("BOLA DIPERCEPAT!", COL.ball, 1600, "small");
        break;
      case "campwarn":
        this.showToast(`P${(event.slot ?? 0) + 1}: jangan diam di gawang sendiri! (anti-camp)`, 1600);
        break;
      case "camp":
        this.addText(event.x ?? 0, event.y ?? 0, "ANTI-CAMP!", COL.danger, 15);
        this.rings.push({
          x: event.x ?? 0,
          y: event.y ?? 0,
          r0: 10,
          r1: 70,
          life: 0.3,
          max: 0.3,
          col: COL.danger,
        });
        break;
      case "ballreset":
        this.rings.push({ x: 0, y: 0, r0: 10, r1: 90, life: 0.4, max: 0.4, col: COL.ball });
        this.showToast("Bola macet \u2014 direset ke tengah", 1600);
        break;
      case "reset":
        this.cracks = [];
        break;
      default:
        break;
    }
  }

  private showBanner(text: string, col: number, dur: number, variant: BannerVariant): void {
    this.banner = { text, col, until: this.clockMs + dur, variant };
  }

  private showToast(text: string, dur: number): void {
    this.toast = { text, until: this.clockMs + dur };
  }

  private addParts(
    x: number,
    y: number,
    n: number,
    col: number,
    spd = 260,
    life = 0.5,
    z = 20,
    grav = 0,
  ): void {
    for (let i = 0; i < n; i += 1) {
      const a = this.session.state.random() * Math.PI * 2;
      const v = (0.3 + this.session.state.random() * 0.7) * spd;
      const max = life;
      this.parts.push({
        x,
        y,
        z: 4 + this.session.state.random() * (z - 4),
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        vz: 30 + this.session.state.random() * 130,
        g: grav,
        life: (0.6 + this.session.state.random() * 0.4) * max,
        max,
        col,
        size: 2 + this.session.state.random() * 2.5,
        rect: grav > 0,
      });
    }
    if (this.parts.length > 260) this.parts.splice(0, this.parts.length - 260);
  }

  private addText(x: number, y: number, txt: string, col: number, size = 15): void {
    this.floatPool.push({ x, y, txt, col, size, life: 0.9, max: 0.9 });
    if (this.floatPool.length > this.floatTexts.length) this.floatPool.shift();
  }

  private shake(_mag: number, dur: number): void {
    this.shakeUntil = Math.max(this.shakeUntil, this.clockMs + dur * 1000);
    this.cameras.main.shake(dur * 1000, 0.004);
  }

  private stepEffects(dt: number): void {
    for (let i = this.parts.length - 1; i >= 0; i -= 1) {
      const p = this.parts[i];
      if (!p) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.parts.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= (p.g || 600) * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.4;
        p.vx *= 0.7;
        p.vy *= 0.7;
      }
    }
    for (let i = this.beams.length - 1; i >= 0; i -= 1) {
      const beam = this.beams[i];
      if (!beam) continue;
      beam.life -= dt;
      if (beam.life <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i -= 1) {
      const ring = this.rings[i];
      if (!ring) continue;
      ring.life -= dt;
      if (ring.life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.floatPool.length - 1; i >= 0; i -= 1) {
      const entry = this.floatPool[i];
      if (!entry) continue;
      entry.life -= dt;
      if (entry.life <= 0) this.floatPool.splice(i, 1);
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const st = session.state;
    this.shell.setChip("level", session.onlineMode ? "ONLINE" : session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("score", `${st.score[0]} : ${st.score[1]}`);
    this.shell.setChip("timer", timerText(st));
    this.shell.setChip("round", `R${st.round} \u00b7 ${st.wins[0]}-${st.wins[1]}`);
    this.shell.setChip("best", String(session.bestStreak));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const st = this.session.state;
    switch (st.phase) {
      case "countdown":
        return "Kickoff";
      case "play":
        return st.sd ? "Sudden death" : st.ball.carrier === this.localSeat() ? "Carry" : "Play";
      case "goal":
        return "Goal!";
      case "roundend":
        return "Round over";
      case "matchend":
        return "Match over";
      case "done":
        return "Finished";
      default:
        return "Play";
    }
  }

  private showResult(result: ArenaMatchResult): void {
    this.updateHud();
    const st = this.session.state;
    const rows = [0, 2, 1, 3]
      .map((slot) => {
        const p = st.players[slot];
        if (!p) return null;
        const team = teamAt(p.team);
        const who = p.bot ? "BOT" : `P${slot + 1}`;
        return h(
          "tr",
          {},
          h("td", { style: `color:${team.col}`, text: `${team.shape === "tri" ? "\u25b2" : "\u25c6"} ${who}` }),
          h("td", { text: fighterAt(p.f).name }),
          h("td", { text: String(p.stats.g) }),
          h("td", { text: String(p.stats.k) }),
          h("td", { text: String(Math.round(p.stats.d)) }),
          h("td", { text: String(p.stats.a) }),
        );
      })
      .filter((row): row is HTMLTableRowElement => row !== null);

    const table = h(
      "table",
      { class: "shell-stats" },
      h(
        "thead",
        {},
        h(
          "tr",
          {},
          ...["Player", "Fighter", "G", "KO", "Dmg", "Ast"].map((title) => h("th", { text: title })),
        ),
      ),
      h("tbody", {}, ...rows),
    );

    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Ronde ${result.wins[0]} : ${result.wins[1]} (${result.round} ronde dimainkan)`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign selesai! Mode endless 101+ terbuka.");
      else lines.push(`Level selesai \u2014 lanjut ke level ${result.level + 1}.`);
      if (result.best) lines.push("Rekor menang beruntun baru!");
    } else {
      lines.push("Coba lagi untuk membuka level berikutnya.");
    }

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Mulai endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Kamu menang!" : "Kamu kalah",
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
        table,
      ),
      actions,
      wide: true,
    });
  }
}

/* ----------------------------- small helpers ----------------------------- */

interface BarrierLike {
  x: number;
  y: number;
  ang: number;
  w: number;
  h: number;
  hh: number;
  max: number;
  hp: number;
}

interface BallLike {
  x: number;
  y: number;
  trail: Vec[];
}

function mulberrySeeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
