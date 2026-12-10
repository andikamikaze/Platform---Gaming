/*
 * Phaser view for Cat vs Dog. All rules, physics and bot planning live in
 * logic.ts/session.ts; this file draws the side-view arena, characters,
 * projectile, aim preview and power bar, and turns keyboard, pointer and
 * touch-pad input into session calls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BALL_R,
  BODY_Y,
  CAM_MAX,
  CHAR_OF,
  CHAR_X,
  DT,
  GROUND,
  H,
  HP_MAX,
  VIEW_W,
  WORLD_W,
  type Character,
  type DuelEvent,
  type Side,
  clamp,
  dirOf,
  originOf,
  stepProjectile,
  targetShort,
  terminalAt,
  throwVel,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { CatVsDogSession, type DuelResult } from "./session";

const HUD_INTERVAL_MS = 120;
const PAD_REPEAT_MS = 160;

const COL = {
  sky: 0x0b1226,
  skyLow: 0x111c33,
  sun: 0xfde68a,
  cloud: 0xe2e8f0,
  ground: 0x1e293b,
  groundLine: 0x334155,
  wall: 0x475569,
  wallEdge: 0x94a3b8,
  cat: 0xfbbf24,
  catLine: 0xd97706,
  dog: 0xcbd5e1,
  dogLine: 0x64748b,
  ink: 0x0f172a,
  aim: 0x818cf8,
  ball: 0xf8fafc,
  shadow: 0x020617,
} as const;

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface CatVsDogSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export function windLabel(wind: number): string {
  if (!wind) return "0";
  return `${wind > 0 ? "\u2192" : "\u2190"} ${Math.abs(wind).toFixed(1)}`;
}

export class CatVsDogScene extends Phaser.Scene {
  readonly session: CatVsDogSession;

  private readonly shell: GameShell;
  private readonly hooks: CatVsDogSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private wallG: Phaser.GameObjects.Graphics | null = null;
  private charG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private projG: Phaser.GameObjects.Graphics | null = null;
  private powerG: Phaser.GameObjects.Graphics | null = null;
  private chargeTexts: Record<Side, Phaser.GameObjects.Text> | null = null;

  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };
  private cam = CAM_MAX / 2;
  private padVisible = false;
  private dragging: number | null = null;
  private clockMs = 0;
  private hudAccumulator = 0;
  private lastPadMs = -Infinity;
  private lastEventId = 0;

  constructor(shell: GameShell, hooks: CatVsDogSceneHooks) {
    super("cat-vs-dog");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatVsDogSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.queueResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.sky);
    const world = this.add.container(0, 0);
    this.world = world;
    const sky = this.add.graphics();
    const wall = this.add.graphics();
    const chars = this.add.graphics();
    const aim = this.add.graphics();
    const proj = this.add.graphics();
    const power = this.add.graphics();
    this.skyG = sky;
    this.wallG = wall;
    this.charG = chars;
    this.aimG = aim;
    this.projG = proj;
    this.powerG = power;

    const popStyle = {
      fontFamily: "monospace",
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f8fafc",
      stroke: "#0f172a",
      strokeThickness: 3,
    } as const;
    const chargeL = this.add.text(0, 0, "\u00d72", popStyle).setOrigin(0.5).setVisible(false);
    const chargeR = this.add.text(0, 0, "\u00d72", popStyle).setOrigin(0.5).setVisible(false);
    this.chargeTexts = { L: chargeL, R: chargeR };

    world.add([sky, wall, chars, aim, proj, power, chargeL, chargeR]);

    this.drawSky();
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.lastEventId = this.session.state.lastEvent?.id ?? 0;
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.syncPickDialog();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const frozen = this.frozen();
    if (!frozen) this.session.advance(delta);
    this.pollPad();
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
      this.syncPickDialog();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.updateHud();
      this.scene.pause();
    } else {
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

  autoAim(): void {
    this.session.autoAim();
    this.updateHud();
  }

  private resetView(): void {
    this.cam = CAM_MAX / 2;
    this.dragging = null;
    this.lastEventId = this.session.state.lastEvent?.id ?? 0;
    this.render();
    this.updateHud();
    this.syncPickDialog();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.originX) / this.metrics.scale + this.cam,
      y: (pointer.y - this.metrics.originY) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || !this.session.canAim) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    this.session.aimAt(point.x, point.y);
    if (pointer.wasTouch) {
      this.dragging = pointer.id;
    } else {
      this.session.tapAction();
      this.updateHud();
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen() || !this.session.canAim) return;
    if (pointer.wasTouch && this.dragging !== pointer.id) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    this.session.aimAt(point.x, point.y);
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (this.dragging !== pointer.id) return;
    this.dragging = null;
    if (this.frozen() || !this.session.canAim) return;
    const point = this.toWorld(pointer);
    this.session.aimAt(point.x, point.y);
    this.session.tapAction();
    this.updateHud();
  }

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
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
    if (event.code === "KeyB") {
      event.preventDefault();
      this.togglePad();
      return;
    }
    if (this.frozen()) return;
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "Enter" && this.session.over) {
      event.preventDefault();
      if (this.session.campaignResult === "clear") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (!this.session.canAim) return;
    const step = event.shiftKey ? 5 : 1;
    if (event.code === "ArrowLeft" || event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.session.nudgeAngle(-step);
      return;
    }
    if (event.code === "ArrowRight" || event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.session.nudgeAngle(step);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.session.tapAction();
      this.updateHud();
      return;
    }
    if (event.code === "KeyA") {
      event.preventDefault();
      this.session.useAbility();
      this.updateHud();
    }
  }

  private pollPad(): void {
    const throwNow = this.shell.consumePress(0, "throw");
    const ability = this.shell.consumePress(0, "ability");
    const auto = this.shell.consumePress(0, "auto");
    if (auto) this.autoAim();
    if (ability) {
      this.session.useAbility();
      this.updateHud();
    }
    if (throwNow) {
      this.session.tapAction();
      this.updateHud();
    }
    for (const [control, delta] of [
      ["up", 1],
      ["down", -1],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) continue;
      if (this.clockMs - this.lastPadMs >= PAD_REPEAT_MS) {
        this.lastPadMs = this.clockMs;
        this.session.nudgeAngle(delta);
      }
      break;
    }
    for (const [control, delta] of [
      ["right", 2],
      ["left", -2],
    ] as const) {
      if (!this.shell.isControlDown(0, control)) continue;
      if (this.clockMs - this.lastPadMs >= PAD_REPEAT_MS) {
        this.lastPadMs = this.clockMs;
        this.session.nudgePower(delta);
      }
      break;
    }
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
    this.shell.hideDialog("pick");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(100, height - margin * 2 - padReserve);
    const scale = Math.max(0.1, Math.min(availableW / VIEW_W, availableH / H));
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.render();
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    if (!this.world) return;
    this.drawWall();
    this.drawCharacters();
    this.drawAim();
    this.drawPower();
    this.drawProjectile();
    this.captureEvent();

    const flight = this.session.flight;
    const target = flight ? clamp(flight.x - VIEW_W / 2, 0, CAM_MAX) : CAM_MAX / 2;
    this.cam += (target - this.cam) * 0.08;
    this.world.setPosition(this.metrics.originX - this.cam * this.metrics.scale, this.metrics.originY);
    this.world.setScale(this.metrics.scale);
  }

  private drawSky(): void {
    const g = this.skyG;
    if (!g) return;
    g.clear();
    g.fillStyle(COL.sky, 1);
    g.fillRect(0, 0, WORLD_W, H);
    g.fillStyle(COL.skyLow, 0.9);
    g.fillRect(0, GROUND - 150, WORLD_W, 150);

    g.fillStyle(COL.sun, 0.16);
    g.fillCircle(140, 74, 38);
    g.fillStyle(COL.sun, 0.9);
    g.fillCircle(140, 74, 22);

    g.fillStyle(COL.cloud, 0.14);
    g.fillEllipse(340, 88, 110, 24);
    g.fillEllipse(760, 60, 86, 20);
    g.fillEllipse(1020, 120, 96, 22);
    g.fillEllipse(540, 140, 64, 16);

    g.fillStyle(COL.ground, 1);
    g.fillRect(0, GROUND, WORLD_W, H - GROUND);
    g.lineStyle(2, COL.groundLine, 1);
    g.lineBetween(0, GROUND, WORLD_W, GROUND);
    g.lineStyle(1, COL.groundLine, 0.5);
    for (let x = 30; x < WORLD_W; x += 70) g.lineBetween(x, GROUND + 18, x + 26, GROUND + 18);
  }

  private drawWall(): void {
    const g = this.wallG;
    if (!g) return;
    g.clear();
    const wall = this.session.wall;
    if (wall.h <= 0) return;
    const left = wall.x - wall.w / 2;
    const top = GROUND - wall.h;
    g.fillStyle(COL.wall, 1);
    g.fillRect(left, top, wall.w, wall.h);
    g.lineStyle(1, COL.wallEdge, 0.9);
    g.strokeRect(left, top, wall.w, wall.h);
    g.lineStyle(0.75, COL.wallEdge, 0.5);
    for (const fraction of [0.26, 0.52, 0.78]) {
      const y = top + wall.h * fraction;
      g.lineBetween(left, y, left + wall.w, y);
    }
    const capW = Math.max(24, wall.w + 8);
    g.fillStyle(COL.wallEdge, 1);
    g.fillRoundedRect(wall.x - capW / 2, top - 4, capW, 6, 2);
  }

  private drawCharacters(): void {
    const g = this.charG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    for (const side of ["L", "R"] as const) {
      const x = CHAR_X[side];
      const flip = side === "R" ? -1 : 1;
      g.fillStyle(COL.shadow, 0.3);
      g.fillEllipse(x, GROUND - 2, 52, 10);
      if (CHAR_OF[side] === "cat") this.drawCat(g, x, BODY_Y, flip);
      else this.drawDog(g, x, BODY_Y, flip);
      if (state.phase === "aim" && state.turn === side) {
        g.fillStyle(COL.aim, 1);
        g.fillCircle(x, BODY_Y - 32, 3.5);
      }
      const chargeText = this.chargeTexts?.[side];
      chargeText?.setVisible(state.charged[side]).setPosition(x, BODY_Y - 48);
    }
  }

  private drawCat(g: Phaser.GameObjects.Graphics, x: number, y: number, flip: number): void {
    g.lineStyle(3, COL.catLine, 1);
    g.beginPath();
    g.arc(x - 14 * flip, y + 6, 9, -0.9, 1.4, false);
    g.strokePath();

    g.fillStyle(COL.cat, 1);
    g.fillCircle(x, y, 15);
    g.lineStyle(1.5, COL.catLine, 1);
    g.strokeCircle(x, y, 15);

    g.fillStyle(COL.cat, 1);
    g.fillTriangle(x - 12, y - 10, x - 15, y - 22, x - 4, y - 15);
    g.fillTriangle(x + 12, y - 10, x + 15, y - 22, x + 4, y - 15);

    g.fillStyle(COL.ink, 1);
    g.fillCircle(x - 5 * flip, y - 2, 2);
    g.fillCircle(x + 5 * flip, y - 2, 2);
    g.lineStyle(1.6, COL.ink, 1);
    g.beginPath();
    g.arc(x, y + 4, 4, 0.2, Math.PI - 0.2, false);
    g.strokePath();
    g.lineStyle(1, COL.catLine, 0.8);
    g.lineBetween(x + 6 * flip, y + 3, x + 14 * flip, y + 1);
  }

  private drawDog(g: Phaser.GameObjects.Graphics, x: number, y: number, flip: number): void {
    g.lineStyle(4, COL.dogLine, 1);
    g.beginPath();
    g.arc(x - 14 * flip, y + 10, 6, 0, Math.PI, false);
    g.strokePath();

    g.fillStyle(COL.dog, 1);
    g.fillCircle(x, y, 15);
    g.lineStyle(1.5, COL.dogLine, 1);
    g.strokeCircle(x, y, 15);

    g.lineStyle(4, COL.dogLine, 1);
    g.beginPath();
    g.arc(x - 9 * flip, y - 8, 7, Math.PI * 0.6, Math.PI * 1.6, false);
    g.strokePath();
    g.beginPath();
    g.arc(x + 9 * flip, y - 8, 7, Math.PI * 1.4, Math.PI * 0.4, false);
    g.strokePath();

    g.fillStyle(COL.ink, 1);
    g.fillCircle(x - 5 * flip, y - 2, 2);
    g.fillCircle(x + 5 * flip, y - 2, 2);
    g.fillEllipse(x, y + 5, 9, 6);
    g.lineStyle(2, 0xf87171, 1);
    g.lineBetween(x, y + 9, x, y + 12);
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    const side = this.session.playerSide;
    if (!side || !this.session.canAim) return;
    const origin = originOf(side);
    const velocity = throwVel(this.session.aim.angle, this.session.aim.power, dirOf(side));
    let p = { x: origin.x, y: origin.y, vx: velocity.vx, vy: velocity.vy };
    const wind = this.session.state.wind;
    if (this.session.cheats.fullAim) {
      for (let i = 0; i < 1500; i += 1) {
        p = stepProjectile(p, DT, wind);
        if (i % 8 === 0) {
          g.fillStyle(COL.aim, 0.55);
          g.fillCircle(p.x, p.y, 2.4);
        }
        if (terminalAt(p, i * DT, side, this.session.wall)) break;
      }
    } else {
      for (let i = 0; i < 16; i += 1) {
        p = stepProjectile(p, 0.055, wind);
        g.fillStyle(COL.aim, Math.max(0.1, 0.85 - i * 0.04));
        g.fillCircle(p.x, p.y, Math.max(0.5, 3 - i * 0.12));
      }
    }
  }

  private drawPower(): void {
    const g = this.powerG;
    if (!g) return;
    g.clear();
    const side = this.session.playerSide;
    if (!side || !this.session.canAim || this.shell.isDialogOpen()) return;
    const x = CHAR_X[side];
    const y = BODY_Y - 116;
    g.fillStyle(COL.ink, 0.82);
    g.fillRoundedRect(x - 47, y - 7, 94, 14, 7);
    const fraction = (this.session.aim.power - 20) / 80;
    const color = fraction < 0.45 ? 0x34d399 : fraction < 0.75 ? 0xfbbf24 : 0xf87171;
    g.fillStyle(color, 1);
    g.fillRoundedRect(x - 45, y - 5, Math.max(0, 90 * fraction), 10, 5);
    if (this.session.powerHold) {
      g.fillStyle(0xffffff, 1);
      g.fillRect(x - 45 + 90 * fraction - 1.5, y - 10, 3, 20);
    }
  }

  private drawProjectile(): void {
    const g = this.projG;
    if (!g) return;
    g.clear();
    const flight = this.session.flight;
    if (!flight) return;
    g.fillStyle(COL.ball, 1);
    g.fillCircle(flight.x, flight.y, BALL_R);
    g.lineStyle(1.5, COL.dogLine, 1);
    g.strokeCircle(flight.x, flight.y, BALL_R);
    g.lineStyle(1.2, 0x94a3b8, 1);
    g.lineBetween(flight.x - 3, flight.y + 1, flight.x + 3, flight.y + 1);
  }

  private captureEvent(): void {
    const event = this.session.state.lastEvent;
    if (!event || event.id === this.lastEventId) return;
    this.lastEventId = event.id;
    this.spawnPopup(event);
  }

  private spawnPopup(event: DuelEvent): void {
    const world = this.world;
    if (!world) return;
    let x = WORLD_W / 2;
    let y = GROUND;
    let text = "";
    if (event.type === "hit" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = event.dmg && event.dmg > 0 ? `-${event.dmg}` : "0";
    } else if (event.type === "heal" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = `+${event.amount ?? 0}`;
    } else if (event.type === "charge" && event.side) {
      x = CHAR_X[event.side];
      y = BODY_Y - 36;
      text = "\u00d72";
    } else if (event.type === "wall") {
      x = this.session.wall.x;
      y = GROUND - this.session.wall.h - 14;
      text = "block";
    } else {
      x = event.x ?? WORLD_W / 2;
      y = event.y ?? GROUND;
      text = event.type === "ground" ? "miss" : "out";
    }
    const label = this.add
      .text(x, y, text, {
        fontFamily: "monospace",
        fontSize: "16px",
        fontStyle: "bold",
        color: "#f8fafc",
        stroke: "#0f172a",
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    world.add(label);
    this.tweens.add({
      targets: label,
      y: y - 28,
      alpha: 0,
      duration: 950,
      ease: "Power2",
      onComplete: () => label.destroy(),
    });
  }

  /* --------------------------------- HUD --------------------------------- */

  private statusText(): string {
    const session = this.session;
    if (this.shell.isPaused()) return "Paused";
    if (session.state.phase === "pick") return "Pick a fighter";
    if (session.state.phase === "fly") return "Ball flying...";
    if (session.state.phase === "over") {
      if (session.campaignResult === "clear") return "Level clear";
      if (session.playerSide && session.state.winner === session.playerSide) return "Target missed";
      return "Defeat";
    }
    if (session.myTurn) {
      const base = session.angleLocked ? "Locked \u2014 throw!" : "Your turn";
      return session.level.target.kind === "turns"
        ? `${base} ${session.playerThrows}/${session.level.target.turns}`
        : base;
    }
    return "Bot aiming...";
  }

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const me = session.playerSide;
    const foe = session.botSide;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("mission", targetShort(session.level.target));
    this.shell.setChip("hp", `${me ? state.hp[me] : HP_MAX} / ${foe ? state.hp[foe] : HP_MAX}`);
    this.shell.setChip("wind", windLabel(state.wind));
    this.shell.setChip("angle", `${session.aim.angle}\u00b0${session.angleLocked ? " \u2713" : ""}`);
    this.shell.setChip("power", String(session.aim.power));
    this.shell.setChip(
      "best",
      session.bestLevel > CAMPAIGN_LEVELS ? "101+" : `Lv ${Math.max(1, session.bestLevel)}`,
    );
    this.shell.setChip("status", this.statusText());
  }

  /* ------------------------------- dialogs ------------------------------- */

  private syncPickDialog(): void {
    if (this.session.state.phase !== "pick") {
      if (this.shell.isDialogOpen("pick")) this.shell.hideDialog("pick");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    const pick = (char: Character): void => {
      this.shell.hideDialog("pick");
      this.session.pick(char);
      this.updateHud();
    };
    this.shell.showDialog("pick", {
      title: `Choose your fighter \u2014 ${levelLabel(this.session.levelIndex)}`,
      body: h(
        "div",
        { class: "shell-cheats" },
        h("button", { class: "shell-button", type: "button", onclick: () => pick("cat") }, "Cat"),
        h("button", { class: "shell-button", type: "button", onclick: () => pick("dog") }, "Dog"),
      ),
      actions: [{ label: "Cat", variant: "primary", onClick: () => pick("cat") }, { label: "Dog", onClick: () => pick("dog") }],
    });
  }

  private queueResult(result: DuelResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.state.phase === "over") this.showResult(result);
    });
  }

  private showResult(result: DuelResult): void {
    const lines: string[] = [
      `${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Target: ${result.target} \u2014 ${result.cleared ? "cleared" : result.reason}`,
      `HP left ${result.hpLeft} \u00b7 ${result.throws} throws`,
    ];
    if (result.cleared) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
    } else {
      lines.push("Retry the same level.");
    }

    const actions: DialogAction[] = [];
    if (result.cleared) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.cleared ? "Level clear!" : result.won ? "Target missed" : "Defeat",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
