/*
 * Phaser view for Mini Soccer. All rules, physics and bot AI live in
 * logic.ts/session.ts; this file draws the pitch, players, ball and effects,
 * and turns keyboard, pointer and touch-pad input into a HumanInput.
 */
import Phaser from "phaser";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BALL_R,
  BOT,
  CX,
  CY,
  H,
  LEFT,
  PLAYER_R,
  RIGHT,
  TOP,
  W,
  clamp,
  type HumanInput,
  type MatchState,
  type PlayerState,
  type SoccerEvent,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MiniSoccerSession, type SoccerMatchResult } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  bg: 0x0b1220,
  pitch: 0xfbfdfc,
  pitchA: 0xe9f6ec,
  pitchB: 0xf1faf3,
  line: 0x94a8b8,
  net: 0xffffff,
  netLine: 0xdbe4ea,
  obs: 0xdbe4ea,
  obsLine: 0xb9c6cf,
  post: 0x0f172a,
  blue: 0x2563eb,
  red: 0xef4444,
  white: 0xffffff,
  ink: 0x0f172a,
  green: 0x16a34a,
  amber: 0xf59e0b,
} as const;

interface Projection {
  scale: number;
  ox: number;
  oy: number;
}

interface Effect {
  kind: "ring" | "spark";
  x: number;
  y: number;
  start: number;
  dur: number;
  col: number;
}

export interface MiniSoccerSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ink(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

export class MiniSoccerScene extends Phaser.Scene {
  readonly session: MiniSoccerSession;

  private readonly shell: GameShell;
  private readonly hooks: MiniSoccerSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private pitchG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private flashText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private numberTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { scale: 1, ox: 0, oy: 0 };
  private readonly keys = new Set<string>();
  private pointer = { x: CX, y: CY, t: -1e9 };
  private mouseLeft = false;
  private pending = { slide: false, pass: false, switch: false };
  private prevShoot = false;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private pitchKey = "";
  private effects: Effect[] = [];

  constructor(shell: GameShell, hooks: MiniSoccerSceneHooks) {
    super("mini-soccer");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniSoccerSession({ onMatchEnd: (result) => this.showResult(result) });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bg);
    this.world = this.add.container(0, 0);
    this.pitchG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.world.add([this.pitchG, this.entityG, this.fxG]);

    this.flashText = this.add
      .text(CX, 116, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "30px",
        fontStyle: "bold",
        color: "#0f172a",
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.hintText = this.add
      .text(12, H - 10, "", {
        fontFamily: "system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: "#0f172a",
        backgroundColor: "rgba(255,255,255,0.72)",
        padding: { x: 6, y: 3 },
      })
      .setOrigin(0, 1)
      .setVisible(false);
    this.world.add([this.flashText, this.hintText]);

    for (let i = 0; i < 14; i += 1) {
      const text = this.add
        .text(0, 0, "", {
          fontFamily: "system-ui, sans-serif",
          fontSize: "9px",
          fontStyle: "bold",
          color: "#ffffff",
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.numberTexts.push(text);
      this.world.add(text);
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
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const input = this.buildInput();
      if (this.session.online) {
        this.session.online.sendLocalInput(input);
        this.session.online.update();
      } else {
        this.session.advance(dt, input);
      }
      for (const event of this.session.takeEvents()) this.handleEvent(event);
    }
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

  goLevel(delta: number): void {
    if (this.session.online) return;
    const target = this.session.mode === "match" ? this.session.levelIndex : this.session.levelIndex + delta;
    if (target < 1) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  cheatEnabled(key: Parameters<MiniSoccerSession["cheatEnabled"]>[0]): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: Parameters<MiniSoccerSession["toggleCheat"]>[0]): boolean {
    return this.session.toggleCheat(key);
  }

  resetCheats(): void {
    this.session.resetCheats();
  }

  cheatGoal(): void {
    this.session.cheatGoal();
    this.updateHud();
  }

  cheatClear(): void {
    this.session.cheatClear();
    this.updateHud();
  }

  startFriendly(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.startFriendly();
    this.resetView();
  }

  resumeCampaign(): void {
    if (this.session.online) return;
    this.closeDialogs();
    this.session.resumeCampaign();
    this.resetView();
  }

  private resetView(): void {
    this.pitchKey = "";
    this.effects = [];
    this.prevShoot = false;
    this.pending = { slide: false, pass: false, switch: false };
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
      this.pending.slide = true;
      return;
    }
    this.mouseLeft = true;
    this.trackPointer(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    this.trackPointer(pointer);
  }

  private handlePointerUp(): void {
    this.mouseLeft = false;
  }

  private trackPointer(pointer: Phaser.Input.Pointer): void {
    const { scale, ox, oy } = this.projection;
    if (scale <= 0) return;
    this.pointer.x = clamp((pointer.x - ox) / scale, 0, W);
    this.pointer.y = clamp((pointer.y - oy) / scale, 0, H);
    this.pointer.t = this.clockMs;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const movement = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"];
    if (movement.includes(event.code)) {
      event.preventDefault();
      this.keys.add(event.code);
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      if (this.shell.isDialogOpen()) return;
      if (this.terminalPhase()) {
        this.advanceAfterResult();
        return;
      }
      this.keys.add(event.code);
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "ShiftLeft":
      case "ShiftRight":
        event.preventDefault();
        this.pending.slide = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.pending.pass = true;
        break;
      case "KeyQ":
        event.preventDefault();
        this.pending.switch = true;
        break;
      case "Enter":
        if (this.terminalPhase() && !this.shell.isDialogOpen()) {
          event.preventDefault();
          this.advanceAfterResult();
        }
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
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private buildInput(): HumanInput {
    const held = (code: string): boolean => this.keys.has(code);
    const left = held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left");
    const right = held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right");
    const up = held("KeyW") || held("ArrowUp") || this.shell.isControlDown(0, "up");
    const down = held("KeyS") || held("ArrowDown") || this.shell.isControlDown(0, "down");
    const shootHeld = held("Space") || this.mouseLeft || this.shell.isControlDown(0, "shoot");
    const rel = this.prevShoot && !shootHeld;
    this.prevShoot = shootHeld;
    const input: HumanInput = {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
      ao: this.clockMs - this.pointer.t < 1500,
      ax: this.pointer.x,
      ay: this.pointer.y,
      held: shootHeld,
      rel,
      sl: this.pending.slide,
      pa: this.pending.pass,
      sw: this.pending.switch,
    };
    this.pending = { slide: false, pass: false, switch: false };
    return input;
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "switch")) this.pending.switch = true;
    if (this.shell.consumePress(0, "pass")) this.pending.pass = true;
    if (this.shell.consumePress(0, "slide")) this.pending.slide = true;
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private terminalPhase(): boolean {
    const phase = this.session.state.phase;
    return phase === "clear" || phase === "fail" || phase === "end";
  }

  private advanceAfterResult(): void {
    const phase = this.session.state.phase;
    if (phase === "clear") {
      this.nextLevel();
    } else if (phase === "fail") {
      this.restartLevel();
    } else if (phase === "end") {
      this.startFriendly();
    }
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
    const padReserve = this.padVisible ? Math.min(160, height * 0.26) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.projection = {
      scale,
      ox: (width - W * scale) / 2,
      oy: margin + Math.max(0, (availableH - H * scale) / 2),
    };
    this.world?.setPosition(this.projection.ox, this.projection.oy);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    this.drawPitch();
    this.drawEntities(this.session.state);
    this.drawEffects();
    this.drawTexts(this.session.state);
  }

  private drawPitch(): void {
    const g = this.pitchG;
    if (!g) return;
    const state = this.session.state;
    const key = `${this.session.levelIndex}|${state.type}|${state.mouthHalf}`;
    if (key === this.pitchKey) return;
    this.pitchKey = key;
    g.clear();
    const mouthHalf = state.mouthHalf;
    const y0 = CY - mouthHalf;
    const y1 = CY + mouthHalf;

    g.fillStyle(COL.pitch, 1);
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 8; i += 1) {
      g.fillStyle(i % 2 ? COL.pitchA : COL.pitchB, 1);
      g.fillRect(LEFT + i * 100, TOP, 100, BOT - TOP);
    }
    g.lineStyle(2, COL.line, 1);
    g.strokeRect(LEFT, TOP, RIGHT - LEFT, BOT - TOP);
    g.lineBetween(CX, TOP, CX, BOT);
    g.strokeCircle(CX, CY, 52);
    g.fillStyle(COL.line, 1);
    g.fillCircle(CX, CY, 3);
    g.strokeRect(LEFT, CY - mouthHalf - 40, 64, mouthHalf * 2 + 80);
    g.strokeRect(RIGHT - 64, CY - mouthHalf - 40, 64, mouthHalf * 2 + 80);

    for (const side of [0, 1] as const) {
      const nx = side === 0 ? LEFT - 24 : RIGHT;
      const px = side === 0 ? LEFT : RIGHT;
      g.fillStyle(COL.net, 1);
      g.fillRect(nx, y0, 24, mouthHalf * 2);
      g.lineStyle(1.5, COL.line, 1);
      g.strokeRect(nx, y0, 24, mouthHalf * 2);
      g.lineStyle(1, COL.netLine, 1);
      for (let i = 1; i < 4; i += 1) g.lineBetween(nx + i * 6, y0, nx + i * 6, y1);
      for (let i = 1; i < 6; i += 1) {
        const y = y0 + i * ((mouthHalf * 2) / 6);
        g.lineBetween(nx, y, nx + 24, y);
      }
      g.fillStyle(COL.post, 1);
      g.fillCircle(px, y0, 3.4);
      g.fillCircle(px, y1, 3.4);
    }

    for (const ob of state.level?.obstacles ?? []) {
      g.fillStyle(COL.obs, 1);
      g.fillRoundedRect(ob.x, ob.y, ob.w, ob.h, 7);
      g.lineStyle(1.5, COL.obsLine, 1);
      g.strokeRoundedRect(ob.x, ob.y, ob.w, ob.h, 7);
      g.lineBetween(ob.x + 8, ob.y + ob.h - 8, ob.x + ob.w - 8, ob.y + 8);
    }
  }

  private drawEntities(state: MatchState): void {
    const g = this.entityG;
    if (!g) return;
    g.clear();

    // shadows first
    g.fillStyle(COL.post, 0.1);
    for (const p of state.players) g.fillEllipse(p.x, p.y + PLAYER_R, PLAYER_R * 1.9, PLAYER_R * 0.62);
    g.fillStyle(COL.post, 0.14);
    g.fillEllipse(state.ball.x, state.ball.y + 9, BALL_R * 1.7, BALL_R * 0.7);

    for (const p of state.players) this.drawPlayer(g, p);

    this.drawBall(g, state);

    // charge meter above the controlled player
    const me = state.players[state.ctrl];
    if (me && me.charge > 0.02) {
      const w = 32;
      g.fillStyle(COL.ink, 0.28);
      g.fillRoundedRect(me.x - w / 2, me.y - PLAYER_R - 14, w, 5, 2.5);
      g.fillStyle(me.charge > 0.85 ? COL.amber : COL.green, 1);
      g.fillRoundedRect(me.x - w / 2, me.y - PLAYER_R - 14, w * me.charge, 5, 2.5);
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, p: PlayerState): void {
    const col = p.team === 0 ? COL.blue : COL.red;
    const alpha = p.stun > 0 ? 0.55 : 1;
    if (p.slide > 0) {
      g.fillStyle(col, alpha);
      g.fillEllipse(p.x, p.y, PLAYER_R * 2 * 1.22, PLAYER_R * 2 * 0.82);
      g.lineStyle(2, COL.pitch, alpha);
      g.strokeEllipse(p.x, p.y, PLAYER_R * 2 * 1.22, PLAYER_R * 2 * 0.82);
    } else {
      g.fillStyle(col, alpha);
      g.fillCircle(p.x, p.y, PLAYER_R);
      g.lineStyle(2, COL.pitch, alpha);
      g.strokeCircle(p.x, p.y, PLAYER_R);
    }
    g.lineStyle(3, COL.pitch, alpha);
    g.lineBetween(
      p.x + p.fx * PLAYER_R * 0.6,
      p.y + p.fy * PLAYER_R * 0.6,
      p.x + p.fx * (PLAYER_R + 8),
      p.y + p.fy * (PLAYER_R + 8),
    );
  }

  private drawBall(g: Phaser.GameObjects.Graphics, state: MatchState): void {
    const b = state.ball;
    g.fillStyle(COL.white, 1);
    g.fillCircle(b.x, b.y, BALL_R);
    g.lineStyle(1.5, COL.post, 1);
    g.strokeCircle(b.x, b.y, BALL_R);
    const angle = ((b.x + b.y) * 3 * Math.PI) / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const tri = [
      { x: 0, y: -3.4 },
      { x: 3.2, y: 2.4 },
      { x: -3.2, y: 2.4 },
    ].map((v) => ({
      x: b.x + v.x * cos - v.y * sin,
      y: b.y + v.x * sin + v.y * cos,
    }));
    const first = tri[0];
    if (!first) return;
    g.fillStyle(COL.post, 1);
    g.beginPath();
    g.moveTo(first.x, first.y);
    for (let i = 1; i < tri.length; i += 1) {
      const point = tri[i];
      if (point) g.lineTo(point.x, point.y);
    }
    g.closePath();
    g.fillPath();
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    this.effects = this.effects.filter((effect) => this.clockMs - effect.start < effect.dur);
    g.clear();
    for (const effect of this.effects) {
      const t = (this.clockMs - effect.start) / effect.dur;
      if (effect.kind === "ring") {
        g.lineStyle(2.5, effect.col, 1 - t);
        g.strokeCircle(effect.x, effect.y, 6 + t * 34);
      } else {
        g.lineStyle(2, effect.col, 1 - t);
        for (let ray = 0; ray < 8; ray += 1) {
          const a = (ray / 8) * Math.PI * 2;
          g.lineBetween(
            effect.x + Math.cos(a) * (10 + t * 16),
            effect.y + Math.sin(a) * (10 + t * 16),
            effect.x + Math.cos(a) * (18 + t * 26),
            effect.y + Math.sin(a) * (18 + t * 26),
          );
        }
      }
    }
  }

  private drawTexts(state: MatchState): void {
    // flash message
    if (this.flashText) {
      const msg = state.msg;
      if (msg) {
        this.flashText
          .setText(msg.text)
          .setColor(msg.tone === "blue" ? ink(COL.blue) : msg.tone === "red" ? ink(COL.red) : ink(COL.ink))
          .setAlpha(clamp(msg.t / 0.25, 0, 1));
      } else {
        this.flashText.setAlpha(0);
      }
    }
    // jersey numbers
    for (let i = 0; i < this.numberTexts.length; i += 1) {
      const node = this.numberTexts[i];
      if (!node) continue;
      const p = state.players[i];
      if (!p) {
        node.setVisible(false);
        continue;
      }
      node
        .setVisible(true)
        .setText(String(p.num))
        .setPosition(p.x, p.y)
        .setAlpha(p.stun > 0 ? 0.6 : 1);
    }
    // controlled-player ring
    const me = state.players[state.ctrl];
    const g = this.entityG;
    if (me && g) {
      const col = me.team === 0 ? COL.blue : COL.red;
      g.lineStyle(1.8, col, 0.9);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        g.beginPath();
        g.arc(me.x, me.y, PLAYER_R + 6, a, a + Math.PI / 6, false, 0.02);
        g.strokePath();
      }
    }
    // hint line
    if (this.hintText) {
      const text = this.session.hintOn ? this.hintLine(state) : "";
      this.hintText.setVisible(Boolean(text)).setText(text);
    }
  }

  private hintLine(state: MatchState): string {
    if (state.phase === "clear") return "Hint: tekan Spasi untuk level berikutnya";
    if (state.phase === "fail") return "Hint: tekan Spasi untuk mengulang level";
    if (state.phase === "end") return "Hint: tekan Spasi untuk main lagi";
    if (state.phase === "goal") return "Hint: gol! Kick off berikutnya untuk tim yang kebobolan";
    if (state.phase === "kickoff" || state.phase === "toss") return "Hint: bersiap \u00b7 arahkan ke gawang kanan";
    const owner = state.owner >= 0 ? state.players[state.owner] : undefined;
    if (owner && owner.team === 0) return "Hint: tahan tembak untuk tenaga, lepas untuk menendang \u00b7 E oper";
    return "Hint: dekatkan pemain ke bola untuk menggiring \u00b7 Q ganti pemain \u00b7 Shift slide";
  }

  private handleEvent(event: SoccerEvent): void {
    const x = event.x ?? CX;
    const y = event.y ?? CY;
    switch (event.type) {
      case "kick":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 260, col: COL.green });
        break;
      case "pass":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 240, col: COL.white });
        break;
      case "slide":
        this.effects.push({ kind: "ring", x, y, start: this.clockMs, dur: 300, col: COL.amber });
        break;
      case "tackle":
        this.effects.push({ kind: "spark", x, y, start: this.clockMs, dur: 300, col: COL.amber });
        break;
      case "goal":
        this.effects.push({
          kind: "ring",
          x,
          y,
          start: this.clockMs,
          dur: 700,
          col: event.team === 0 ? COL.blue : COL.red,
        });
        this.cameras.main.shake(180, 0.006);
        break;
      default:
        break;
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    this.shell.setChip(
      "level",
      session.onlineMode
        ? "ONLINE"
        : session.mode === "match"
          ? "FRIENDLY"
          : session.endless
            ? `E${session.levelIndex}`
            : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", `${state.score[0]} : ${state.score[1]}`);
    this.shell.setChip("target", state.level ? `${state.score[0]}/${state.level.target}` : "\u2013");
    this.shell.setChip("timer", String(Math.max(0, Math.ceil(state.t))));
    this.shell.setChip("best", String(session.bestLevel));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const state = this.session.state;
    switch (state.phase) {
      case "toss":
        return "Undian";
      case "kickoff":
        return "Kick off";
      case "play":
        return this.session.hintOn ? "Main \u00b7 hint" : "Main";
      case "goal":
        return "Gol!";
      case "clear":
        return "Level selesai";
      case "fail":
        return "Waktu habis";
      case "end":
        return "Selesai";
      default:
        return "Siap";
    }
  }

  private showResult(result: SoccerMatchResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    let title = "";
    const lines: string[] = [];
    if (result.phase === "clear") {
      title = `Level ${result.level} selesai!`;
      lines.push(`Target ${result.target} gol tercapai (${result.score[0]} : ${result.score[1]}).`);
      if (result.campaignComplete) lines.push("Campaign 100 selesai! Mode endless 101+ terbuka.");
      else lines.push(`Level berikutnya: ${result.level + 1}.`);
      if (result.best) lines.push("Rekor level terbaik diperbarui!");
      actions.push({ label: "Level berikutnya", variant: "primary", onClick: () => this.nextLevel() });
      actions.push({ label: "Ulangi", onClick: () => this.restartLevel() });
    } else if (result.phase === "fail") {
      title = "Waktu habis";
      lines.push(`Baru ${result.score[0]} dari ${result.target} gol. Coba lagi!`);
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
      actions.push({ label: "Friendly match", onClick: () => this.startFriendly() });
    } else {
      const draw = result.score[0] === result.score[1];
      title = draw ? "Seri" : result.won ? "Kamu menang!" : "Kamu kalah";
      lines.push(`Skor akhir ${result.score[0]} : ${result.score[1]} vs bot.`);
      actions.push({ label: "Main lagi", variant: "primary", onClick: () => this.startFriendly() });
      actions.push({ label: "Kembali ke campaign", onClick: () => this.resumeCampaign() });
    }
    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions,
    });
  }
}
