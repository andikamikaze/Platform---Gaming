/*
 * Phaser view for Badminton. All rules and match state live in
 * logic.ts/session.ts; this file draws the court, players, shuttle and
 * effects, and turns keyboard, pointer and touch-pad input into session
 * input.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CX0,
  CX1,
  CY0,
  CY1,
  H,
  NET_Y,
  SHOTS,
  SSL,
  SX0,
  SX1,
  W,
  clamp,
  predictLanding,
  type Seat,
  type ShotType,
  type Shuttle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BadmintonSession,
  type BadmintonMatchResult,
  type CheatKey,
  type InputState,
  type MatchState,
} from "./session";

const COURT_BG = 0x0f1216;
const COURT_FLOOR = 0x12303b;
const COURT_LINE = 0xdbe4ea;
const NET_LINE = 0xe8edf2;
const NET_DASH = 0x94a3b8;
const ME_COL = 0x60a5fa;
const OP_COL = 0xfb7185;
const OUT_COL = 0x9aa4af;
const HUD_INTERVAL_MS = 100;

type EffectKind = "ring" | "spark" | "label" | "text";

interface Effect {
  kind: EffectKind;
  start: number;
  dur: number;
  col: number;
  x?: number;
  y?: number;
  text?: string;
  size?: number;
}

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface LandingCache {
  shuttle: Shuttle | null;
  x: number;
  y: number;
  landing: { x: number; y: number; in: boolean } | null;
}

interface PointerTrack {
  id: number;
  sx: number;
  sy: number;
  px: number;
  py: number;
  t: number;
  moved: number;
  mouse: boolean;
  smash: boolean;
}

export interface BadmintonSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ink(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export class BadmintonScene extends Phaser.Scene {
  readonly session: BadmintonSession;

  private readonly shell: GameShell;
  private readonly hooks: BadmintonSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private landingG: Phaser.GameObjects.Graphics | null = null;
  private playerG: Phaser.GameObjects.Graphics | null = null;
  private shuttleG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private effectTexts: Phaser.GameObjects.Text[] = [];
  private hintText: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false, left: false, right: false };
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;

  private lastSwingSeq: number[] = [0, 0];
  private swingAnim: Array<{ type: ShotType; start: number } | null> = [null, null];
  private lastRally = -1;
  private lastEventSeq = 0;
  private trail: Array<{ x: number; y: number; col: number }> = [];
  private effects: Effect[] = [];
  private shakeUntil = 0;
  private netWobbleAt = -1000;
  private landingCache: LandingCache = { shuttle: null, x: 0, y: 0, landing: null };
  private pointerTrack: PointerTrack | null = null;

  constructor(shell: GameShell, hooks: BadmintonSceneHooks) {
    super("badminton");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BadmintonSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COURT_BG);
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.landingG = this.add.graphics();
    this.playerG = this.add.graphics();
    this.shuttleG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.world.add([this.courtG, this.landingG, this.playerG, this.shuttleG, this.fxG]);

    this.hintText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#e2e8f0",
        backgroundColor: "rgba(2,6,23,0.72)",
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 1);
    this.world.add(this.hintText);

    for (let index = 0; index < 8; index += 1) {
      const text = this.add
        .text(0, 0, "", {
          fontFamily: "system-ui, sans-serif",
          fontSize: "12px",
          fontStyle: "bold",
          color: "#e8edf2",
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.world.add(text);
      this.effectTexts.push(text);
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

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
    const dt = Math.min(0.1, delta / 1000);
    this.clockMs += delta;
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.inputState());
    this.watch();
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
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hint();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatPoint(): void {
    this.session.cheatPoint();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.updateHud();
  }

  private resetView(): void {
    this.lastSwingSeq = [this.session.state.players[0].sw, this.session.state.players[1].sw];
    this.lastEventSeq = this.session.state.ev.seq;
    this.lastRally = -1;
    this.swingAnim = [null, null];
    this.trail = [];
    this.effects = [];
    this.landingCache = { shuttle: null, x: 0, y: 0, landing: null };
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

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private pointerType(pointer: Phaser.Input.Pointer): string {
    return (pointer as unknown as { pointerType?: string }).pointerType ?? "mouse";
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > W || y < 0 || y > H) return;
    const mouse = this.pointerType(pointer) === "mouse";
    const smash = pointer.rightButtonDown();
    const target = this.session.meTarget;
    this.pointerTrack = {
      id: pointer.id,
      sx: x,
      sy: y,
      px: target.x,
      py: target.y,
      t: this.clockMs,
      moved: 0,
      mouse,
      smash,
    };
    if (mouse && !smash) this.session.moveTo(x, y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    const track = this.pointerTrack;
    if (this.pointerType(pointer) === "mouse" && (!track || track.id === pointer.id)) {
      this.session.moveTo(x, y);
    }
    if (track && track.id === pointer.id) {
      const dx = x - track.sx;
      const dy = y - track.sy;
      track.moved = Math.max(track.moved, Math.hypot(dx, dy));
      if (!track.mouse) this.session.moveTo(track.px + dx * 1.35, track.py + dy * 1.35);
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const track = this.pointerTrack;
    if (!track || track.id !== pointer.id) return;
    this.pointerTrack = null;
    if (track.smash) {
      this.actSwing("smash");
      return;
    }
    if (this.clockMs - track.t < 230 && track.moved < 12) this.actSwing("auto");
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const directions: Record<string, keyof typeof this.keys> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) {
      event.preventDefault();
      this.keys[direction] = true;
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
      case "KeyJ":
        event.preventDefault();
        this.actSwing("auto");
        break;
      case "KeyQ":
        event.preventDefault();
        this.actSwing("clear");
        break;
      case "KeyE":
        event.preventDefault();
        this.actSwing("drop");
        break;
      case "KeyX":
        event.preventDefault();
        this.actSwing("smash");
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
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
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
    const directions: Record<string, keyof typeof this.keys> = {
      ArrowLeft: "left",
      KeyA: "left",
      ArrowRight: "right",
      KeyD: "right",
      ArrowUp: "up",
      KeyW: "up",
      ArrowDown: "down",
      KeyS: "down",
    };
    const direction = directions[event.code];
    if (direction) this.keys[direction] = false;
  }

  private inputState(): InputState {
    return {
      up: this.keys.up || this.shell.isControlDown(0, "up"),
      down: this.keys.down || this.shell.isControlDown(0, "down"),
      left: this.keys.left || this.shell.isControlDown(0, "left"),
      right: this.keys.right || this.shell.isControlDown(0, "right"),
    };
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hit")) this.actSwing("auto");
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private actSwing(shot: "auto" | "clear" | "drop" | "smash"): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.swing(shot);
    this.updateHud();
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

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(140, height * 0.22) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const state = this.session.state;
    if (this.world) {
      const remaining = this.shakeUntil - this.clockMs;
      if (remaining > 0) {
        const amount = 3 * (remaining / 150);
        this.world.setPosition(
          this.metrics.originX + Math.sin(this.clockMs / 18) * amount,
          this.metrics.originY + Math.cos(this.clockMs / 14) * amount,
        );
      } else {
        this.world.setPosition(this.metrics.originX, this.metrics.originY);
      }
    }
    this.drawCourt();
    this.drawLanding(state);
    this.drawPlayers(state);
    this.drawShuttle(state);
    this.drawEffects();
    this.drawHint(state);
  }

  private tx(x: number): number {
    return this.session.flip ? W - x : x;
  }

  private ty(y: number): number {
    return this.session.flip ? H - y : y;
  }

  private ta(angle: number): number {
    return this.session.flip ? angle + Math.PI : angle;
  }

  private drawCourt(): void {
    const g = this.courtG;
    if (!g) return;
    g.clear();
    g.fillStyle(COURT_BG, 1);
    g.fillRect(0, 0, W, H);
    g.fillStyle(COURT_FLOOR, 1);
    g.fillRect(CX0 - 14, CY0 - 14, CX1 - CX0 + 28, CY1 - CY0 + 28);

    g.lineStyle(2, COURT_LINE, 0.75);
    g.strokeRect(CX0, CY0, CX1 - CX0, CY1 - CY0);
    g.beginPath();
    g.moveTo(SX0, CY0);
    g.lineTo(SX0, CY1);
    g.moveTo(SX1, CY0);
    g.lineTo(SX1, CY1);
    g.moveTo(CX0, NET_Y - SSL);
    g.lineTo(CX1, NET_Y - SSL);
    g.moveTo(CX0, NET_Y + SSL);
    g.lineTo(CX1, NET_Y + SSL);
    g.moveTo(CX0, CY0 + 38);
    g.lineTo(CX1, CY0 + 38);
    g.moveTo(CX0, CY1 - 38);
    g.lineTo(CX1, CY1 - 38);
    g.moveTo(240, CY0);
    g.lineTo(240, NET_Y - SSL);
    g.moveTo(240, NET_Y + SSL);
    g.lineTo(240, CY1);
    g.strokePath();

    const age = this.clockMs - this.netWobbleAt;
    const wobble = age < 350 ? Math.sin(age / 28) * 5 * (1 - age / 350) : 0;
    g.lineStyle(5, NET_LINE, 1);
    g.beginPath();
    g.moveTo(CX0 - 10, NET_Y);
    g.lineTo(240, NET_Y + wobble);
    g.lineTo(CX1 + 10, NET_Y);
    g.strokePath();
    g.lineStyle(1, NET_DASH, 1);
    for (let x = CX0 - 10; x < CX1 + 10; x += 7) {
      g.lineBetween(x, NET_Y + 5, Math.min(x + 3, CX1 + 10), NET_Y + 5);
    }
    g.fillStyle(NET_DASH, 1);
    g.fillCircle(CX0 - 10, NET_Y, 4);
    g.fillCircle(CX1 + 10, NET_Y, 4);
  }

  private drawPlayers(state: MatchState): void {
    const g = this.playerG;
    if (!g) return;
    g.clear();
    for (const index of [1, 0] as const) {
      this.drawPlayer(g, state, index);
    }
  }

  private drawPlayer(
    g: Phaser.GameObjects.Graphics,
    state: MatchState,
    index: Seat,
  ): void {
    const player = state.players[index];
    const isMe = index === 0;
    const col = isMe ? ME_COL : OP_COL;
    const x = this.tx(player.x);
    const y = this.ty(player.y);
    const side = state.sides[index];
    const facing = this.ta(side === "B" ? -Math.PI / 2 : Math.PI / 2);

    if (state.phase === "serve" && state.server === index) {
      const pulse = 1 + Math.sin(this.clockMs / 220) * 0.12;
      g.lineStyle(2, col, 0.5);
      g.strokeCircle(x, y, 22 * pulse);
    }

    const bob = player.moving ? Math.sin(this.clockMs / 85) * 1.3 : 0;
    let angle = facing + 0.55;
    let trailArc: { from: number; to: number; col: number; alpha: number } | null = null;
    const anim = this.swingAnim[index];
    if (anim) {
      const profile = SHOTS[anim.type] ?? SHOTS.clear;
      const t = (this.clockMs - anim.start) / profile.dur;
      if (t < 1.35) {
        const eased = 1 - Math.pow(1 - Math.min(1, t), 3);
        angle = facing + profile.a0 + (profile.a1 - profile.a0) * eased;
        if (t < 1) {
          trailArc = { from: facing + profile.a0, to: angle, col: profile.col, alpha: 1 - t };
        }
      } else {
        this.swingAnim[index] = null;
      }
    }
    if (trailArc) {
      g.lineStyle(3, trailArc.col, trailArc.alpha * 0.55);
      g.beginPath();
      g.arc(
        x,
        y + bob,
        25,
        Math.min(trailArc.from, trailArc.to),
        Math.max(trailArc.from, trailArc.to),
      );
      g.strokePath();
    }

    g.lineStyle(3.5, col, 1);
    g.lineBetween(
      x + Math.cos(angle) * 10,
      y + bob + Math.sin(angle) * 10,
      x + Math.cos(angle) * 24,
      y + bob + Math.sin(angle) * 24,
    );
    g.lineStyle(2, 0xe8edf2, 1);
    g.strokeEllipse(
      x + Math.cos(angle) * 29,
      y + bob + Math.sin(angle) * 29,
      11,
      15,
    );
    g.fillStyle(col, 1);
    g.fillCircle(x, y + bob, 13);
    g.fillStyle(0x0f1216, 0.25);
    g.fillCircle(x, y + bob, 13);
    g.fillStyle(col, 1);
    g.fillCircle(x, y + bob, 10);
    g.fillStyle(0xe8edf2, 1);
    g.fillCircle(
      x + Math.cos(facing) * 3,
      y + bob + Math.sin(facing) * 3 - 2,
      4.5,
    );
  }

  private drawShuttle(state: MatchState): void {
    const g = this.shuttleG;
    if (!g) return;
    g.clear();
    const shuttle = state.shuttle;
    let x = 0;
    let y = 0;
    let z = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;
    if (shuttle && shuttle.live) {
      ({ x, y, z, vx, vy, vz } = shuttle);
    } else if (state.phase === "serve") {
      const player = state.players[state.server];
      const dir = state.sides[state.server] === "B" ? -1 : 1;
      x = player.x;
      y = player.y + dir * 20;
      z = 40;
      vx = 0;
      vy = dir * 10;
      vz = 0;
    } else {
      return;
    }

    const flip = this.session.flip;
    const gx = this.tx(x);
    const gy = this.ty(y);
    const heightFade = clamp(1 - z / 520, 0.25, 1);
    g.fillStyle(0x000000, 0.3 * heightFade);
    g.fillEllipse(gx, gy, 7 * heightFade + 2, 3.5 * heightFade + 1);

    const sx = gx;
    const sy = gy - z * 0.5;
    const svx = flip ? -vx : vx;
    const svy = (flip ? -vy : vy) - vz * 0.5;
    const angle = Math.atan2(svy, svx);
    const scale = 1 + z / 420;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const point = (px: number, py: number): { x: number; y: number } => ({
      x: sx + (px * cos - py * sin) * scale,
      y: sy + (px * sin + py * cos) * scale,
    });

    if (shuttle && shuttle.live) {
      const col = SHOTS[state.players[shuttle.last].swType]?.col ?? 0xe8edf2;
      this.trail.push({ x: sx, y: sy, col });
      if (this.trail.length > 14) this.trail.shift();
      for (let index = 1; index < this.trail.length; index += 1) {
        const current = this.trail[index];
        const previous = this.trail[index - 1];
        if (!current || !previous) continue;
        g.lineStyle(2, current.col, (index / this.trail.length) * 0.35);
        g.lineBetween(previous.x, previous.y, current.x, current.y);
      }
    }

    g.fillStyle(0xf8fafc, 1);
    g.lineStyle(1, 0x0f1216, 1);
    const cork = point(2, 0);
    const featherA = point(-9, -6);
    const featherB = point(-6, 0);
    const featherC = point(-9, 6);
    g.beginPath();
    g.moveTo(cork.x, cork.y);
    g.lineTo(featherA.x, featherA.y);
    g.lineTo(featherB.x, featherB.y);
    g.lineTo(featherC.x, featherC.y);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.lineStyle(1.4, 0xfbbf24, 1);
    const tipA = point(-13, -8);
    const tipB = point(-13, 0);
    const tipC = point(-13, 8);
    g.lineBetween(featherA.x, featherA.y, tipA.x, tipA.y);
    g.lineBetween(featherB.x, featherB.y, tipB.x, tipB.y);
    g.lineBetween(featherC.x, featherC.y, tipC.x, tipC.y);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(point(3.5, 0).x, point(3.5, 0).y, 3.4 * scale);
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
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
      g.lineBetween(
        x1 + ux * travelled,
        y1 + uy * travelled,
        x1 + ux * end,
        y1 + uy * end,
      );
      travelled = end + gap;
    }
  }

  private drawLanding(state: MatchState): void {
    const g = this.landingG;
    if (!g) return;
    g.clear();
    const shuttle = state.shuttle;
    if (!shuttle || !shuttle.live) {
      this.landingCache = { shuttle: null, x: 0, y: 0, landing: null };
      return;
    }
    const cache = this.landingCache;
    let landing =
      cache.shuttle === shuttle && Math.abs(cache.x - shuttle.x) < 2 && Math.abs(cache.y - shuttle.y) < 2
        ? cache.landing
        : undefined;
    if (landing === undefined) {
      const topIndex: Seat = state.sides[0] === "T" ? 0 : 1;
      landing = predictLanding(shuttle, topIndex, this.session.gravity, this.session.drag);
      this.landingCache = { shuttle, x: shuttle.x, y: shuttle.y, landing };
    }
    if (!landing) return;
    const x = this.tx(landing.x);
    const y = this.ty(landing.y);
    const col = landing.in ? 0x7dd3fc : 0xf87171;
    g.lineStyle(1.5, col, 0.22);
    this.dashed(g, this.tx(shuttle.x), this.ty(shuttle.y) - shuttle.z * 0.5, x, y, 4, 6);
    const pulse = 1 + Math.sin(this.clockMs / 180) * 0.12;
    g.lineStyle(2, col, 0.85);
    g.strokeCircle(x, y, 15 * pulse);
    g.lineStyle(2, col, 0.5);
    g.lineBetween(x - 7, y, x + 7, y);
    g.lineBetween(x, y - 7, x, y + 7);
    g.fillStyle(col, 0.2);
    g.fillCircle(x, y, 9);
  }

  private drawEffects(): void {
    this.effects = this.effects.filter((effect) => this.clockMs - effect.start < effect.dur);
    const g = this.fxG;
    if (g) g.clear();
    const texts: Effect[] = [];
    for (const effect of this.effects) {
      const t = (this.clockMs - effect.start) / effect.dur;
      if (effect.kind === "ring" && g) {
        g.lineStyle(2.5, effect.col, 1 - t);
        g.strokeCircle(this.tx(effect.x ?? 0), this.ty(effect.y ?? 0), 6 + t * 30);
      } else if (effect.kind === "spark" && g) {
        g.lineStyle(2, effect.col, 1 - t);
        const x = this.tx(effect.x ?? 0);
        const y = this.ty(effect.y ?? 0);
        for (let ray = 0; ray < 8; ray += 1) {
          const angle = (ray / 8) * Math.PI * 2;
          g.lineBetween(
            x + Math.cos(angle) * (14 + t * 16),
            y + Math.sin(angle) * (14 + t * 16),
            x + Math.cos(angle) * (22 + t * 26),
            y + Math.sin(angle) * (22 + t * 26),
          );
        }
      } else if (effect.kind === "label" || effect.kind === "text") {
        texts.push(effect);
      }
    }
    for (let index = 0; index < this.effectTexts.length; index += 1) {
      const node = this.effectTexts[index];
      if (!node) continue;
      const effect = texts[index];
      if (!effect) {
        node.setVisible(false);
        continue;
      }
      const t = (this.clockMs - effect.start) / effect.dur;
      const alpha =
        effect.kind === "text"
          ? t < 0.15
            ? t / 0.15
            : 1 - Math.max(0, (t - 0.6) / 0.4)
          : 1 - t;
      const x = effect.kind === "text" ? W / 2 : this.tx(effect.x ?? 0);
      const y =
        effect.kind === "text" ? H * 0.42 : this.ty(effect.y ?? 0) - 14 - t * 10;
      node
        .setVisible(true)
        .setText(effect.text ?? "")
        .setColor(ink(effect.col))
        .setFontSize(effect.size ?? 12)
        .setPosition(x, y)
        .setAlpha(Math.max(0, Math.min(1, alpha)));
    }
  }

  private drawHint(state: MatchState): void {
    const node = this.hintText;
    if (!node) return;
    if (!this.session.hintOn) {
      node.setVisible(false);
      return;
    }
    let text = "";
    if (state.phase === "serve") {
      text = state.server === 0 ? "Hint: serve - hold a direction to aim" : "Hint: watch the serve";
    } else if (state.shuttle && state.shuttle.live) {
      const shot = this.session.suggestedShot;
      const landing = this.landingCache.landing;
      text = `Hint: ${shot.toUpperCase()}${
        landing ? (landing.in ? " - ring is in court" : " - ring is OUT") : ""
      }`;
    } else if (state.phase !== "over") {
      text = "Hint: recover to the centre";
    }
    if (!text) {
      node.setVisible(false);
      return;
    }
    const player = state.players[0];
    node
      .setVisible(true)
      .setText(text)
      .setPosition(this.tx(player.x), Math.min(H - 12, this.ty(player.y) + 44));
  }

  private watch(): void {
    const state = this.session.state;
    for (const index of [0, 1] as const) {
      const player = state.players[index];
      if (player.sw !== this.lastSwingSeq[index]) {
        this.lastSwingSeq[index] = player.sw;
        this.swingAnim[index] = { type: player.swType, start: this.clockMs };
        if (player.swType === "smash") {
          this.effects.push({
            kind: "spark",
            x: player.x,
            y: player.y,
            start: this.clockMs,
            dur: 260,
            col: SHOTS.smash.col,
          });
          this.shakeUntil = this.clockMs + 150;
        }
      }
    }
    if (state.rally !== this.lastRally) {
      this.lastRally = state.rally;
      this.trail = [];
    }
    if (state.ev.seq !== this.lastEventSeq) {
      this.lastEventSeq = state.ev.seq;
      const ev = state.ev;
      if (ev.kind === "toss") {
        this.effects.push({
          kind: "text",
          start: this.clockMs,
          dur: 1300,
          size: 24,
          text: ev.server === 0 ? "Your serve" : "Bot serves",
          col: ev.server === 0 ? ME_COL : OP_COL,
        });
      } else if (ev.kind === "point") {
        const col = ev.winner === 0 ? ME_COL : OP_COL;
        if (ev.cause === "net") this.netWobbleAt = this.clockMs;
        if (ev.x !== undefined && ev.y !== undefined) {
          this.effects.push({
            kind: "ring",
            x: ev.x,
            y: ev.y,
            start: this.clockMs,
            dur: 600,
            col: ev.in ? col : OUT_COL,
          });
          if (!ev.in) {
            this.effects.push({
              kind: "label",
              x: ev.x,
              y: ev.y,
              start: this.clockMs,
              dur: 800,
              text: "OUT",
              col: OUT_COL,
            });
          }
        }
        this.effects.push({
          kind: "text",
          start: this.clockMs,
          dur: 1100,
          size: 30,
          text: ev.winner === 0 ? "You +1" : "Bot +1",
          col,
        });
      }
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${session.scoreMe} : ${session.scoreOpp}`);
    this.shell.setChip(
      "server",
      session.state.phase === "over" ? "\u2013" : session.state.server === 0 ? "YOU" : "BOT",
    );
    this.shell.setChip("mp", session.matchPoint ? "MATCH" : "\u2013");
    this.shell.setChip("shot", session.shotSel.toUpperCase());
    this.shell.setChip("best", String(session.bestLevel));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    const state = session.state;
    if (state.phase === "over") return state.winner === 0 ? "You win" : "Bot wins";
    if (state.phase === "rally") return session.hintOn ? "Rally \u00b7 hint" : "Rally";
    if (state.phase === "point") return "Point";
    return state.server === 0 ? "Your serve" : "Bot serves";
  }

  private showResult(result: BadmintonMatchResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Final score ${result.score[0]} : ${result.score[1]} (to ${result.target}, win by ${result.winBy})`,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else lines.push(`Level cleared \u2014 next: ${result.level + 1}.`);
      if (result.best) lines.push("New best level reached!");
    } else {
      lines.push("Try this level again.");
    }
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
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
      title: result.won ? "You win!" : "Bot wins",
      body: lines.join(" "),
      actions,
    });
  }
}
