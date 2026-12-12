/*
 * Phaser view for Tennis. Rules, physics and match state live in
 * logic.ts/session.ts; this file draws the court, players, ball and effects,
 * and turns keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  C,
  SWEET,
  SWING_T,
  TOSS_T,
  clamp,
  inServiceBox,
  landPos,
  serveTarget,
  surfaceById,
  type Ball,
  type Seat,
  type ShotMod,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  TennisSession,
  type CheatKey,
  type Intent,
  type MatchState,
  type TennisMatchResult,
} from "./session";

const COURT_BG = 0x0f1216;
const COURT_PAPER = 0xeef2f6;
const LINE_COL = 0xf8fafc;
const ME_COL = 0x2563eb;
const ME_DARK = 0x1e40af;
const OP_COL = 0xdc2626;
const OP_DARK = 0x991b1b;

type Direction = "up" | "down" | "left" | "right";

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Ring {
  x: number;
  y: number;
  t: number;
}

interface Spark {
  x: number;
  y: number;
  t: number;
}

interface Trail {
  x: number;
  y: number;
  z: number;
}

interface PointerTrack {
  down: boolean;
  charging: boolean;
  x: number;
  y: number;
}

interface BannerState {
  text: string;
  col: string;
  start: number;
  dur: number;
}

export interface TennisSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class TennisScene extends Phaser.Scene {
  readonly session: TennisSession;

  private readonly shell: GameShell;
  private readonly hooks: TennisSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private netG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private powerG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private powerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false, left: false, right: false };
  private readonly pointer: PointerTrack = { down: false, charging: false, x: 300, y: 600 };
  private spaceHeld = false;
  private padSwingHeld = false;
  private padVisible = false;
  private hudAcc = 0;
  private clockMs = 0;

  private trail: Trail[] = [];
  private rings: Ring[] = [];
  private sparks: Spark[] = [];
  private netT = 0;
  private squash = 0;
  private msgId = 0;
  private toastId = 0;
  private fxId = 0;
  private banner: BannerState = { text: "", col: "#ffffff", start: -10000, dur: 1150 };
  private toast: BannerState = { text: "", col: "#0f172a", start: -10000, dur: 2600 };
  private staticKey = "";

  constructor(shell: GameShell, hooks: TennisSceneHooks) {
    super("tennis");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TennisSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COURT_BG);
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.netG = this.add.graphics();
    this.dynG = this.add.graphics();
    this.powerG = this.add.graphics();
    this.world.add([this.courtG, this.netG, this.dynG, this.powerG]);

    this.bannerText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "16px",
        fontStyle: "bold",
        color: "#ffffff",
        backgroundColor: "rgba(15,23,42,0.92)",
        padding: { x: 12, y: 8 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#0f172a",
        backgroundColor: "rgba(255,255,255,0.94)",
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.powerText = this.add
      .text(0, 0, "0%", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#e2e8f0",
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: "#e2e8f0",
        backgroundColor: "rgba(2,6,23,0.72)",
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.world.add([this.bannerText, this.toastText, this.powerText, this.hintText]);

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
    if (!frozen) {
      const online = this.session.online;
      if (online) {
        const intent = this.intent();
        online.sendLocalInput(intent.dx, intent.dy, this.aimPreview());
        online.update();
      } else {
        this.session.advance(dt, this.intent());
      }
    }
    this.watch();
    this.decay(dt);
    this.render();
    this.hudAcc += delta;
    if (this.hudAcc >= 100) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    if (this.session.onlineMode) return;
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

  cheatGame(): void {
    this.session.cheatGame();
    this.updateHud();
  }

  cheatSet(): void {
    this.session.cheatSet();
    this.updateHud();
  }

  reroll(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.reroll();
    this.resetView();
  }

  private resetView(): void {
    const st = this.session.state;
    this.msgId = st.msg?.id ?? 0;
    this.toastId = st.toast?.id ?? 0;
    this.fxId = st.fx?.id ?? 0;
    this.trail = [];
    this.rings = [];
    this.sparks = [];
    this.netT = 0;
    this.squash = 0;
    this.banner = { text: "", col: "#ffffff", start: -10000, dur: 1150 };
    this.toast = { text: "", col: "#0f172a", start: -10000, dur: 2600 };
    this.pointer.down = false;
    this.pointer.charging = false;
    this.spaceHeld = false;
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

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > C.W || y < 0 || y > C.H) return;
    this.pointer.down = true;
    this.pointer.x = x;
    this.pointer.y = y;
    const st = this.session.state;
    if (st.phase === "serve" && st.server === this.session.onlineSeat) {
      this.pointer.charging = true;
      this.pressAction(null);
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointer.down) return;
    this.pointer.x = this.localX(pointer);
    this.pointer.y = this.localY(pointer);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (!this.pointer.down) return;
    this.pointer.x = this.localX(pointer);
    this.pointer.y = this.localY(pointer);
    if (this.pointer.charging) {
      this.pointer.charging = false;
      this.releaseAction(this.pointerAim());
    } else {
      this.pressAction(this.currentMod());
    }
    this.pointer.down = false;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    const directions: Record<string, Direction> = {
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
        event.preventDefault();
        if (!this.spaceHeld) {
          this.spaceHeld = true;
          this.pressAction(this.currentMod());
        }
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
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
    const directions: Record<string, Direction> = {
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
    if (event.code === "Space") {
      this.spaceHeld = false;
      this.releaseAction(this.keyAim());
    }
  }

  private pollPad(): void {
    const held = this.shell.isControlDown(0, "swing");
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (held && !this.padSwingHeld) this.pressAction(this.currentMod());
      if (!held && this.padSwingHeld) this.releaseAction(this.keyAim());
      if (this.shell.consumePress(0, "hint")) this.session.hint();
    }
    this.padSwingHeld = held;
  }

  private held(direction: Direction): boolean {
    return this.keys[direction] || this.shell.isControlDown(0, direction);
  }

  private intent(): Intent {
    let dx = (this.held("right") ? 1 : 0) - (this.held("left") ? 1 : 0);
    let dy = (this.held("down") ? 1 : 0) - (this.held("up") ? 1 : 0);
    const pl = this.session.state.players[this.session.onlineSeat];
    if (this.pointer.down && !this.pointer.charging && dx === 0 && dy === 0) {
      const px = this.pointer.x - pl.x;
      const py = this.pointer.y - pl.y;
      const d = Math.hypot(px, py);
      if (d > 8) {
        dx = px / d;
        dy = py / d;
      }
    }
    return { dx, dy };
  }

  private currentMod(): ShotMod {
    if (this.held("up")) return "lob";
    if (this.held("down")) return "drop";
    return null;
  }

  private keyAim(): number {
    return (this.held("right") ? 0.7 : 0) + (this.held("left") ? -0.7 : 0);
  }

  private pointerAim(): number {
    const pl = this.session.state.players[this.session.onlineSeat];
    return clamp((this.pointer.x - pl.x) / 120, -1, 1);
  }

  private pressAction(mod: ShotMod): void {
    const online = this.session.online;
    if (online) {
      online.pressAction(mod, this.aimPreview());
      return;
    }
    this.session.pressAction(mod);
  }

  private releaseAction(aim: number): void {
    const online = this.session.online;
    if (online) {
      online.releaseAction(aim);
      return;
    }
    this.session.releaseAction(aim);
  }

  private aimPreview(): number {
    return this.pointer.charging ? this.pointerAim() : this.keyAim();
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
    const scale = clamp(Math.min(availableW / C.W, availableH / C.H), 0.15, 2.4);
    this.metrics = {
      originX: (width - C.W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - C.H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    const st = this.session.state;
    this.drawCourt(st);
    this.drawNet();
    this.drawDyn(st);
    this.drawPower(st);
    this.drawBanner();
    this.drawHint(st);
    if (st.phase === "rally" && st.ball) {
      this.trail.push({ x: st.ball.x, y: st.ball.y, z: st.ball.z });
      if (this.trail.length > 10) this.trail.shift();
    } else if (this.trail.length) {
      this.trail.shift();
    }
  }

  private drawCourt(st: MatchState): void {
    const g = this.courtG;
    if (!g) return;
    const surf = surfaceById(st.level.surf);
    const key = surf.id;
    if (key === this.staticKey) return;
    this.staticKey = key;
    g.clear();
    g.fillStyle(COURT_PAPER, 1);
    g.fillRect(0, 0, C.W, C.H);
    g.fillStyle(surf.apron, 1);
    g.fillRoundedRect(20, 14, 560, 772, 18);
    g.fillStyle(surf.court, 1);
    g.fillRect(C.x0, C.y0, C.x1 - C.x0, C.y1 - C.y0);
    g.lineStyle(2.5, LINE_COL, 1);
    g.strokeRect(C.x0, C.y0, C.x1 - C.x0, C.y1 - C.y0);
    g.beginPath();
    g.moveTo(C.x0, C.srvY0);
    g.lineTo(C.x1, C.srvY0);
    g.moveTo(C.x0, C.srvY1);
    g.lineTo(C.x1, C.srvY1);
    g.moveTo(C.cx, C.srvY0);
    g.lineTo(C.cx, C.srvY1);
    g.moveTo(C.cx, C.y0 + 6);
    g.lineTo(C.cx, C.y0 + 20);
    g.moveTo(C.cx, C.y1 - 20);
    g.lineTo(C.cx, C.y1 - 6);
    g.strokePath();
  }

  private drawNet(): void {
    const g = this.netG;
    if (!g) return;
    g.clear();
    const wob = Math.sin(this.clockMs * 0.06) * this.netT * 10;
    g.fillStyle(LINE_COL, 1);
    g.fillRoundedRect(40 + wob, C.netY - 6, 520, 12, 3);
    g.lineStyle(1, 0x475569, 1);
    for (let x = 40; x < 560; x += 7) {
      g.lineBetween(x + wob, C.netY, Math.min(x + 3, 560) + wob, C.netY);
    }
    g.fillStyle(0x94a3b8, 1);
    g.fillCircle(40 + wob, C.netY, 5);
    g.fillCircle(560 + wob, C.netY, 5);
  }

  private drawDyn(st: MatchState): void {
    const g = this.dynG;
    if (!g) return;
    g.clear();

    const ball = st.ball;
    if (st.phase === "rally" && ball && st.lastHitter === 1) {
      const lp = landPos(ball);
      g.fillStyle(0xffffff, 0.14);
      g.fillRoundedRect(lp.x - 34, lp.y - 26, 68, 52, 10);
      if (this.session.hintOn) {
        const inside = lp.y > C.y0 && lp.y < C.y1 && lp.x > C.x0 && lp.x < C.x1;
        g.lineStyle(2, inside ? 0x16a34a : 0xdc2626, 0.8);
        g.strokeCircle(lp.x, lp.y, 16);
      }
    }

    const localSeat = this.session.onlineSeat;
    if ((st.phase === "serve" || st.phase === "toss") && st.server === localSeat) {
      const plan = st.plan;
      const p = st.phase === "toss" && plan ? plan.p : this.session.onlineMode ? 0.65 : this.session.charge;
      const aim = st.phase === "toss" && plan ? plan.aim : this.aimPreview();
      const receiver: Seat = localSeat === 0 ? 1 : 0;
      const target = serveTarget(localSeat, p, aim, st.boxLeft);
      const ok = inServiceBox(target.x, target.y, receiver, st.boxLeft) && p <= 0.925;
      const col = ok ? 0x16a34a : 0xdc2626;
      this.dashedCircle(g, target.x, target.y, 13, col);
      g.fillStyle(col, 0.85);
      g.fillCircle(target.x, target.y, 3);
    }

    const trailColor = this.trailColor(st);
    for (let index = 0; index < this.trail.length; index += 1) {
      const tr = this.trail[index];
      if (!tr) continue;
      const alpha = ((index + 1) / this.trail.length) * 0.28;
      g.fillStyle(trailColor, alpha);
      g.fillCircle(tr.x, tr.y - tr.z * 0.55, 5);
    }

    for (const ring of this.rings) {
      const pr = 1 - ring.t / 0.4;
      g.lineStyle(2, 0xffffff, 0.5 * (1 - pr));
      g.strokeCircle(ring.x, ring.y, 6 + pr * 22);
    }

    if (st.phase === "toss") {
      const pl = st.players[st.server];
      const pr = 1 - st.tossT / TOSS_T;
      const z = 30 * pr;
      g.fillStyle(0x000000, 0.2);
      g.fillEllipse(pl.x, pl.y, 12, 7);
      g.fillStyle(0xfde047, 1);
      g.lineStyle(2, 0xca8a04, 1);
      g.fillCircle(pl.x, pl.y - z * 0.55, 6);
      g.strokeCircle(pl.x, pl.y - z * 0.55, 6);
    }

    if (ball) {
      g.fillStyle(0x000000, 0.22);
      g.fillEllipse(ball.x, ball.y, 14 + ball.z * 0.06, 8);
      const by = ball.y - ball.z * 0.55;
      const radius = 7 + ball.z * 0.02;
      if (this.squash > 0) {
        g.fillStyle(0xfde047, 1);
        g.lineStyle(2, 0xca8a04, 1);
        g.fillEllipse(ball.x, by, 18, 11);
        g.strokeEllipse(ball.x, by, 18, 11);
      } else {
        g.fillStyle(0xfde047, 1);
        g.lineStyle(2, 0xca8a04, 1);
        g.fillCircle(ball.x, by, radius);
        g.strokeCircle(ball.x, by, radius);
      }
    }

    for (const spark of this.sparks) {
      const pr = 1 - spark.t / 0.3;
      g.lineStyle(3, 0xfb923c, 0.6 * (1 - pr));
      g.strokeCircle(spark.x, spark.y, 8 + pr * 26);
    }

    this.drawPlayer(g, st, 0, ball);
    this.drawPlayer(g, st, 1, ball);
  }

  private drawPlayer(
    g: Phaser.GameObjects.Graphics,
    st: MatchState,
    side: 0 | 1,
    ball: Ball | null,
  ): void {
    const pl = st.players[side];
    const mine = side === this.session.onlineSeat;
    const body = mine ? ME_COL : OP_COL;
    const dark = mine ? ME_DARK : OP_DARK;
    const px = pl.x + pl.input.x * 2;
    const py = pl.y + pl.input.y * 2;
    const base = ball ? Math.atan2(ball.y - pl.y, ball.x - pl.x) : side === 0 ? -Math.PI / 2 : Math.PI / 2;
    let ang = base;
    let a0 = base;
    let arcAlpha = 0;
    if (pl.swingT > 0) {
      const pr = 1 - pl.swingT / SWING_T;
      const ease = 1 - Math.pow(1 - pr, 3);
      a0 = base + pl.swingDir * -1.4;
      ang = base + pl.swingDir * (-1.4 + 2.6 * ease);
      arcAlpha = 0.35 * (1 - pr);
    }
    if (st.phase === "toss" && st.server === side) {
      ang = (side === 0 ? -Math.PI / 2 : Math.PI / 2) - 0.9 * (1 - st.tossT / TOSS_T);
    }
    if (arcAlpha > 0) {
      g.lineStyle(3, dark, arcAlpha);
      g.beginPath();
      g.arc(px, py, 27, a0, ang, pl.swingDir < 0);
      g.strokePath();
    }
    if (mine) {
      g.lineStyle(1.5, body, 0.35);
      g.strokeCircle(px, py, 17);
    }
    g.fillStyle(body, 1);
    g.fillCircle(px, py, 13);
    g.lineStyle(2.5, dark, 1);
    g.strokeCircle(px, py, 13);
    const rx = Math.cos(ang);
    const ry = Math.sin(ang);
    g.lineStyle(4, dark, 1);
    g.lineBetween(px + rx * 10, py + ry * 10, px + rx * 26, py + ry * 26);
    g.lineStyle(2.5, dark, 1);
    g.strokeEllipse(px + rx * 31, py + ry * 31, 12, 9);
  }

  private trailColor(st: MatchState): number {
    switch (st.ballKind) {
      case "smash":
        return 0xfb923c;
      case "lob":
        return 0x7dd3fc;
      case "drop":
        return 0xa7f3d0;
      default:
        return 0xfde047;
    }
  }

  private drawPower(st: MatchState): void {
    const g = this.powerG;
    if (!g) return;
    g.clear();
    const show = (st.phase === "serve" || st.phase === "toss") && st.server === this.session.onlineSeat;
    this.powerText?.setVisible(show);
    if (!show) return;
    const plan = st.plan;
    const p = st.phase === "toss" && plan ? plan.p : this.session.onlineMode ? 0.65 : this.session.charge;
    const x = 60;
    const y = 762;
    const w = 480;
    const h = 10;
    g.fillStyle(0xe2e8f0, 1);
    g.fillRoundedRect(x, y, w, h, 5);
    g.fillStyle(0xbbf7d0, 1);
    g.fillRoundedRect(x + w * SWEET[0], y, w * (SWEET[1] - SWEET[0]), h, 5);
    g.fillStyle(0xfecaca, 1);
    g.fillRoundedRect(x + w * SWEET[1], y, w * (1 - SWEET[1]), h, 5);
    g.fillStyle(0x0f172a, 1);
    g.fillRect(x + w * p - 1.5, y - 3, 3, 16);
    this.powerText?.setText(`${Math.round(p * 100)}%`).setPosition(300, y - 12);
  }

  private drawBanner(): void {
    const node = this.bannerText;
    if (node) {
      const t = (this.clockMs - this.banner.start) / this.banner.dur;
      if (t >= 0 && t < 1) {
        const alpha = t < 0.15 ? t / 0.15 : t > 0.8 ? (1 - t) / 0.2 : 1;
        node
          .setVisible(true)
          .setText(this.banner.text)
          .setColor(this.banner.col)
          .setPosition(300, 290 - t * 40)
          .setAlpha(Math.max(0, Math.min(1, alpha)));
      } else {
        node.setVisible(false);
      }
    }
    const toast = this.toastText;
    if (toast) {
      const t = (this.clockMs - this.toast.start) / this.toast.dur;
      if (t >= 0 && t < 1) {
        const alpha = t < 0.12 ? t / 0.12 : t > 0.82 ? (1 - t) / 0.18 : 1;
        toast
          .setVisible(true)
          .setText(this.toast.text)
          .setColor(this.toast.col)
          .setPosition(300, 66)
          .setAlpha(Math.max(0, Math.min(1, alpha)));
      } else {
        toast.setVisible(false);
      }
    }
  }

  private drawHint(st: MatchState): void {
    const node = this.hintText;
    if (!node) return;
    if (!this.session.hintOn) {
      node.setVisible(false);
      return;
    }
    let text = "";
    if (st.phase === "serve") {
      text = st.server === 0 ? "Hint: hold to charge, release in the green zone" : "Hint: watch the serve";
    } else if (st.ball && st.phase === "rally") {
      if (st.lastHitter === 1) {
        const z = st.ball.z;
        const shot = z >= 44 ? "SMASH" : z < 10 ? "LOB" : "DRIVE";
        text = `Hint: move to the marker - ${shot}`;
      } else {
        text = "Hint: recover to the middle";
      }
    } else if (st.phase !== "over") {
      text = "Hint: recover to the middle";
    }
    if (!text) {
      node.setVisible(false);
      return;
    }
    node.setVisible(true).setText(text).setPosition(300, 736);
  }

  private dashedCircle(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    col: number,
  ): void {
    g.lineStyle(2.5, col, 0.85);
    const segments = 12;
    for (let i = 0; i < segments; i += 2) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      g.beginPath();
      g.arc(cx, cy, radius, a0, a1);
      g.strokePath();
    }
  }

  /* ------------------------------ effects -------------------------------- */

  private watch(): void {
    const st = this.session.state;
    if (st.fx && st.fx.id !== this.fxId) {
      this.fxId = st.fx.id;
      if (st.fx.kind === "bounce") {
        this.rings.push({ x: st.fx.x, y: st.fx.y, t: 0.4 });
        this.squash = 0.12;
      } else if (st.fx.kind === "net") {
        this.netT = 0.4;
      } else {
        this.sparks.push({ x: st.fx.x, y: st.fx.y, t: 0.3 });
      }
    }
    if (st.msg && st.msg.id !== this.msgId) {
      this.msgId = st.msg.id;
      this.banner = {
        text: this.bannerTextFor(st.msg.code, st.msg.side),
        col: this.toneFor(st.msg.code, st.msg.side),
        start: this.clockMs,
        dur: 1150,
      };
    }
    if (st.toast && st.toast.id !== this.toastId) {
      this.toastId = st.toast.id;
      this.toast = {
        text: this.toastTextFor(st.toast.code),
        col: "#0f172a",
        start: this.clockMs,
        dur: 2600,
      };
    }
  }

  private decay(dt: number): void {
    this.netT = Math.max(0, this.netT - dt);
    this.squash = Math.max(0, this.squash - dt);
    for (const ring of this.rings) ring.t -= dt;
    this.rings = this.rings.filter((ring) => ring.t > 0);
    for (const spark of this.sparks) spark.t -= dt;
    this.sparks = this.sparks.filter((spark) => spark.t > 0);
  }

  private sideName(side: number): string {
    if (side === this.session.onlineSeat) return "You";
    if (side === 0 || side === 1) return this.session.onlineMode ? "Rival" : "CPU";
    return "";
  }

  private bannerTextFor(code: string, side: number): string {
    switch (code) {
      case "out":
        return "Out!";
      case "net":
        return "Net!";
      case "own":
        return "Into your own court";
      case "fault":
        return "Fault";
      case "doublefault":
        return "Double fault";
      case "ace":
        return side === 0 ? "Ace!" : "Ace for CPU";
      case "winner":
        return side === 0 ? "Winner!" : "Winner for CPU";
      case "game":
        return `Game - ${this.sideName(side)}`;
      case "set":
        return `${this.sideName(side)} wins the set`;
      case "smash":
        return "Smash!";
      case "lob":
        return "Lob";
      case "drop":
        return "Drop shot";
      case "let":
        return "Let - replay point";
      case "cheat":
        return "Cheat point";
      default:
        return "";
    }
  }

  private toneFor(code: string, side: number): string {
    if (code === "smash" || code === "lob" || code === "drop" || code === "fault" || code === "let") {
      return "#ffffff";
    }
    const loserCodes: Record<string, boolean> = { out: true, net: true, own: true, doublefault: true };
    const beneficiary = loserCodes[code] ? 1 - side : side;
    return beneficiary === 0 ? "#4ade80" : "#f87171";
  }

  private toastTextFor(code: string): string {
    const st = this.session.state;
    switch (code) {
      case "toss":
        return `Coin toss: ${this.sideName(st.server)} serves first`;
      case "level":
        return `Level ${this.session.levelIndex} - ${this.session.level.name} (${surfaceById(this.session.level.surf).label}, ${this.session.level.style})`;
      case "reroll":
        return "New opponent generated (endless)";
      case "retry":
        return "Preset level replayed (handcrafted)";
      case "rematch":
        return "Rematch - serve redrawn";
      default:
        return "";
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const st = session.state;
    const labels = session.scoreLabels;
    this.shell.setChip(
      "level",
      session.onlineMode ? "ONLINE" : session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${labels[0]} \u00b7 ${labels[1]}`);
    this.shell.setChip("games", session.gamesLabel);
    this.shell.setChip("state", session.stateLabel || "\u2013");
    this.shell.setChip("serve", st.phase === "over" ? "\u2013" : session.serverName);
    this.shell.setChip("best", session.onlineMode ? "\u2013" : String(session.bestLevel));
    this.shell.setChip("status", session.phaseText);
  }

  private showResult(result: TennisMatchResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      `Final games ${result.games[0]}-${result.games[1]} \u00b7 Aces ${result.aces[0]} \u00b7 Longest rally ${result.bestRally}`,
    ];
    if (result.won) {
      lines.push(result.best ? "New best level reached!" : `Level cleared \u2014 next: ${result.level + 1}.`);
    } else {
      lines.push("Try this level again.");
    }
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", {
      title: result.won ? "You win the set!" : "CPU wins the set",
      body: lines.join(" "),
      actions,
    });
  }
}
