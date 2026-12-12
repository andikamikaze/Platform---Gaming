/*
 * Phaser view for Clash Smash. All rules and the arena simulation live in
 * logic.ts/session.ts; this file draws the arena, obstacles, enemies, hero,
 * aim guide and effects, and turns pointer, keyboard and touch-pad input into
 * slingshot dashes.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { H, TAU, W, type ObstacleState, type RunState, clamp, lerp } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { ClashSmashOnline } from "./online";
import { type ClashResult, ClashSession, hintLine } from "./session";

const HUD_INTERVAL_MS = 120;

const COL = {
  bg: 0x1a3a1a,
  floorTop: 0x2f6b2f,
  floorBottom: 0x245424,
  grid: 0xd9f99d,
  border: 0xffffff,
  gateClosed: 0x6b7280,
  gateClosedEdge: 0x9ca3af,
  gateClosedInner: 0x374151,
  gateOpen: 0xfbbf24,
  gateOpenEdge: 0xfde68a,
  gateOpenInner: 0x78350f,
  bush: 0x22c55e,
  bushLight: 0x86efac,
  bushEdge: 0x14532d,
  wall: 0x4b5563,
  wallEdge: 0x9ca3af,
  block: 0xb45309,
  blockEdge: 0xfcd34d,
  blockShade: 0x000000,
  white: 0xffffff,
  black: 0x000000,
  hero: 0x3b82f6,
  heroDash: 0x60a5fa,
  heroEdge: 0xdbeafe,
  heroFace: 0xeff6ff,
  trail: 0x93c5fd,
  aim: 0xfb923c,
  hp: 0x22c55e,
  bossHp: 0xef4444,
  web: 0xffffff,
  shadow: 0x000000,
} as const;

export interface ClashSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Projection {
  s: number;
  cx: number;
  cy: number;
}

interface AimState {
  startX: number;
  startY: number;
  curX: number;
  curY: number;
}

const FLOATER_POOL = 28;

function hexColor(css: string): number {
  const clean = css.replace("#", "");
  const parsed = Number.parseInt(clean, 16);
  return Number.isFinite(parsed) ? parsed : 0xffffff;
}

export class ClashSmashScene extends Phaser.Scene {
  readonly session: ClashSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashSceneHooks;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private entityG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private gateText: Phaser.GameObjects.Text | null = null;
  private bossText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private readonly floaterTexts: Phaser.GameObjects.Text[] = [];

  private projection: Projection = { s: 1, cx: 0, cy: 0 };
  private online: ClashSmashOnline | null = null;
  private aim: AimState | null = null;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private banner: { text: string; until: number } | null = null;
  private lastWave = 0;
  private lastGateOpen = false;
  private lastPhase: RunState["phase"] = "play";

  constructor(shell: GameShell, hooks: ClashSceneHooks) {
    super("clash-smash");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashSession({
      onEnd: (result) => this.showResult(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.bg);
    this.bgG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    const style = { fontFamily: "system-ui, sans-serif", fontStyle: "bold", color: "#e7ecf3" } as const;
    this.gateText = this.add.text(0, 0, "", { ...style, fontSize: "12px" }).setOrigin(0.5, 0.5);
    this.bossText = this.add.text(0, 0, "", { ...style, fontSize: "11px", color: "#fecaca" }).setOrigin(0.5, 1).setVisible(false);
    this.hintText = this.add.text(8, 0, "", { ...style, fontSize: "11px", color: "#d9f99d" }).setOrigin(0, 1);
    this.bannerText = this.add.text(0, 0, "", { ...style, fontSize: "18px" }).setOrigin(0.5, 0.5).setAlpha(0);
    for (let i = 0; i < FLOATER_POOL; i += 1) {
      this.floaterTexts.push(this.add.text(0, 0, "", { ...style, fontSize: "14px" }).setOrigin(0.5, 1).setAlpha(0));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.updateHud();
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1800);
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.online) this.online.update(this.clockMs);
      else this.session.advance(dt);
    }
    this.syncBanner();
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

  /** Room mode: the online controller owns the clock and the authoritative run. */
  setOnline(online: ClashSmashOnline | null): void {
    this.online = online;
  }

  restartLevel(): void {
    this.closeDialogs();
    this.aim = null;
    if (this.online) {
      this.online.requestRestart();
      return;
    }
    this.session.restart();
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600);
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.aim = null;
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600);
  }

  hint(): void {
    if (this.shell.isPaused()) return;
    this.session.toggleHint();
    this.updateHud();
  }

  /** Cheat: jump to the next stage without a result screen (legacy behaviour). */
  skipStage(): void {
    if (this.online) return;
    this.closeDialogs();
    this.session.cheatSkip();
    this.aim = null;
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1400);
  }

  togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private teardown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.off("pointerdown", this.handlePointerDown, this);
    this.input.off("pointermove", this.handlePointerMove, this);
    this.input.off("pointerup", this.handlePointerUp, this);
    this.input.off("pointerupoutside", this.handlePointerUp, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    window.removeEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.aim = null;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const run = this.session.run;
    if (run.phase !== "play") return;
    const hero = run.hero;
    if (hero.dashing || hero.dashCd > 0) return;
    const point = this.screenToWorld(pointer.x, pointer.y);
    this.aim = { startX: point.x, startY: point.y, curX: point.x, curY: point.y };
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (!this.aim) return;
    const point = this.screenToWorld(pointer.x, pointer.y);
    this.aim.curX = point.x;
    this.aim.curY = point.y;
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    const aim = this.aim;
    if (!aim) return;
    const point = this.screenToWorld(pointer.x, pointer.y);
    aim.curX = point.x;
    aim.curY = point.y;
    this.aim = null;
    const dx = aim.startX - aim.curX;
    const dy = aim.startY - aim.curY;
    const dist = Math.hypot(dx, dy);
    if (dist > 12) {
      const power = clamp(dist / 180, 0, 1);
      if (this.online) this.online.sendDash(dx, dy, power);
      else this.session.beginDash(dx, dy, power);
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat) return;
    switch (event.code) {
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
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  };

  private pollPad(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (this.shell.consumePress(0, "hint") && !frozen) this.hint();
    if (this.shell.consumePress(0, "restart") && !frozen) this.restartLevel();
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
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const s = Math.max(0.05, Math.min(width / W, height / H));
    this.projection = { s, cx: width / 2, cy: height / 2 };
  }

  private px(x: number): number {
    return this.projection.cx + (x - W / 2) * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.cy + (y - H / 2) * this.projection.s;
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const p = this.projection;
    return { x: W / 2 + (sx - p.cx) / p.s, y: H / 2 + (sy - p.cy) / p.s };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    const run = this.session.run;
    this.drawArena();
    this.drawGate(run);
    this.drawObstacles(run);
    this.drawEnemies(run);
    this.drawHero(run);
    this.drawAim(run);
    this.drawParticles(run);
    this.drawTexts(run);
  }

  private drawArena(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    const x0 = this.px(0);
    const y0 = this.py(0);
    const x1 = this.px(W);
    const y1 = this.py(H);

    g.fillGradientStyle(COL.floorTop, COL.floorTop, COL.floorBottom, COL.floorBottom, 1);
    g.fillRect(x0, y0, x1 - x0, y1 - y0);

    g.lineStyle(1, COL.grid, 0.08);
    for (let y = 80; y < H; y += 80) g.lineBetween(this.px(40), this.py(y), this.px(W - 40), this.py(y));
    for (let x = 80; x < W; x += 80) g.lineBetween(this.px(x), this.py(80), this.px(x), this.py(H - 40));

    g.lineStyle(3, COL.border, 0.18);
    g.strokeRect(this.px(20), this.py(20), (W - 40) * p.s, (H - 40) * p.s);
  }

  private drawGate(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const open = run.gateOpen;
    const gate = run.gate;
    const x = this.px(gate.x);
    const y = this.py(gate.y);
    const w = gate.w * this.projection.s;
    const hh = gate.h * this.projection.s;

    g.fillStyle(open ? COL.gateOpen : COL.gateClosed, 1);
    g.fillRoundedRect(x - w / 2, y - hh / 2, w, hh, 8 * this.projection.s);
    g.lineStyle(2, open ? COL.gateOpenEdge : COL.gateClosedEdge, 1);
    g.strokeRoundedRect(x - w / 2, y - hh / 2, w, hh, 8 * this.projection.s);
    g.fillStyle(open ? COL.gateOpenInner : COL.gateClosedInner, 1);
    g.fillRect(x - w / 2 + 6, y - hh / 2 + 8, w - 12, hh - 6);

    this.gateText
      ?.setText(open ? "GATE OPEN" : "GATE")
      .setColor(open ? "#fde68a" : "#d1d5db")
      .setFontSize(clamp(12 * this.projection.s + 4, 9, 16))
      .setPosition(x, y + 2);
  }

  private drawObstacles(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const p = this.projection;
    for (const obstacle of run.obstacles) {
      if (obstacle.dead) continue;
      if (obstacle.type === "bush") {
        const x = this.px(obstacle.x);
        const y = this.py(obstacle.y);
        const r = obstacle.r * p.s;
        g.fillStyle(COL.bush, 0.95);
        g.fillCircle(x, y, r);
        g.fillStyle(COL.bushLight, 0.35);
        g.fillCircle(x - r * 0.25, y - r * 0.25, r * 0.45);
        g.lineStyle(2, COL.bushEdge, 0.45);
        g.strokeCircle(x, y, r);
      } else if (obstacle.type === "wall") {
        this.drawRectObstacle(g, obstacle, COL.wall, COL.wallEdge, false);
      } else {
        this.drawRectObstacle(g, obstacle, COL.block, COL.blockEdge, true);
      }
    }
  }

  private drawRectObstacle(
    g: Phaser.GameObjects.Graphics,
    obstacle: ObstacleState,
    fill: number,
    edge: number,
    destructible: boolean,
  ): void {
    const p = this.projection;
    const x = this.px(obstacle.x);
    const y = this.py(obstacle.y);
    const w = obstacle.w * p.s;
    const hh = obstacle.h * p.s;
    g.fillStyle(fill, 1);
    g.fillRect(x - w / 2, y - hh / 2, w, hh);
    g.lineStyle(2, edge, 1);
    g.strokeRect(x - w / 2, y - hh / 2, w, hh);
    if (destructible) {
      g.fillStyle(COL.blockShade, 0.15);
      g.fillRect(x - w / 2 + 4, y - hh / 2 + 4, w - 8, hh - 8);
      const pip = Math.max(2, Math.min(w, hh) * 0.12);
      for (let i = 0; i < obstacle.hp; i += 1) {
        g.fillStyle(COL.white, 0.9);
        g.fillRect(x - (obstacle.hp * (pip + 3)) / 2 + i * (pip + 3), y - pip / 2, pip, pip);
      }
    } else {
      g.lineStyle(1, COL.white, 0.12);
      for (let lineX = -w / 2 + 12; lineX < w / 2; lineX += 24) {
        g.lineBetween(x + lineX, y - hh / 2, x + lineX, y + hh / 2);
      }
    }
  }

  private drawEnemies(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const p = this.projection;
    let bossLabel = false;
    for (const enemy of run.enemies) {
      if (enemy.dead) continue;
      const x = this.px(enemy.x);
      const y = this.py(enemy.y);
      const r = enemy.r * p.s;

      g.fillStyle(COL.shadow, 0.2);
      g.fillEllipse(x, y + r * 0.8, r * 1.8, r * 0.9);

      if (enemy.type === "bee") {
        g.fillStyle(0xfacc15, 1);
        g.fillCircle(x, y, r);
        g.lineStyle(Math.max(1.5, 3 * p.s), 0x1f2937, 1);
        for (let i = -1; i <= 1; i += 1) {
          g.lineBetween(x - r + 4 * p.s, y + i * r * 0.32, x + r - 4 * p.s, y + i * r * 0.32);
        }
        g.fillStyle(COL.white, 0.7);
        g.fillEllipse(x - r * 0.35, y - r * 0.55, r * 0.65, r * 0.4);
        g.fillEllipse(x + r * 0.35, y - r * 0.55, r * 0.65, r * 0.4);
      } else if (enemy.type === "minion") {
        g.fillStyle(0x8b5cf6, 1);
        g.fillCircle(x, y, r);
        g.fillStyle(0xc4b5fd, 1);
        g.fillCircle(x, y - r * 0.16, r * 0.55);
        g.fillStyle(0x1f2937, 1);
        g.fillCircle(x - r * 0.28, y - r * 0.16, r * 0.16);
        g.fillCircle(x + r * 0.28, y - r * 0.16, r * 0.16);
        g.lineStyle(Math.max(1.5, 2.5 * p.s), 0x4c1d95, 1);
        g.beginPath();
        g.arc(x, y + r * 0.2, r * 0.3, 0, Math.PI);
        g.strokePath();
      } else {
        g.fillStyle(0x7f1d1d, 1);
        g.fillCircle(x, y, r);
        g.fillStyle(0x991b1b, 1);
        g.fillCircle(x, y + r * 0.1, r * 0.72);
        g.lineStyle(Math.max(2, 4 * p.s), 0xfca5a5, 1);
        for (let i = 0; i < 8; i += 1) {
          const angle = (i / 8) * TAU;
          g.lineBetween(
            x + Math.cos(angle) * r * 0.7,
            y + Math.sin(angle) * r * 0.7,
            x + Math.cos(angle) * (r + 14 * p.s),
            y + Math.sin(angle) * (r + 14 * p.s),
          );
        }
        g.fillStyle(0xfee2e2, 1);
        g.fillCircle(x - r * 0.27, y - r * 0.2, r * 0.14);
        g.fillCircle(x + r * 0.27, y - r * 0.2, r * 0.14);
        g.fillStyle(0x111827, 1);
        g.fillCircle(x - r * 0.27, y - r * 0.2, r * 0.06);
        g.fillCircle(x + r * 0.27, y - r * 0.2, r * 0.06);
        if (!bossLabel) {
          bossLabel = true;
          this.bossText
            ?.setVisible(true)
            .setText(`BOSS ${Math.ceil(Math.max(0, enemy.hp))}`)
            .setFontSize(clamp(11 * p.s + 4, 8, 14))
            .setPosition(x, y - r - 14 * p.s);
        }
      }

      // HP bar.
      const bw = enemy.r * 2.2 * p.s;
      const bh = Math.max(3, 7 * p.s);
      const by = y - r - 12 * p.s;
      g.fillStyle(COL.black, 0.45);
      g.fillRect(x - bw / 2, by, bw, bh);
      g.fillStyle(enemy.type === "boss" ? COL.bossHp : COL.hp, 1);
      g.fillRect(x - bw / 2, by, bw * clamp(enemy.hp / enemy.maxHp, 0, 1), bh);
      g.lineStyle(1, COL.white, 0.35);
      g.strokeRect(x - bw / 2, by, bw, bh);
    }
    if (!bossLabel) this.bossText?.setVisible(false);
  }

  private drawHero(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const p = this.projection;
    const hero = run.hero;

    for (const point of hero.trail) {
      g.fillStyle(COL.trail, clamp(point.life / 0.18, 0, 1) * 0.35);
      g.fillCircle(this.px(point.x), this.py(point.y), hero.r * 0.9 * p.s);
    }

    const x = this.px(hero.x);
    const y = this.py(hero.y);
    const r = hero.r * p.s;

    g.lineStyle(2, COL.white, 0.7);
    g.strokeCircle(x, y, r + 8 * p.s);
    if (hero.iframe > 0) {
      g.fillStyle(COL.trail, 0.18);
      g.fillCircle(x, y, r + 12 * p.s);
    }

    g.fillStyle(hero.dashing ? COL.heroDash : COL.hero, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(Math.max(2, 3 * p.s), COL.heroEdge, 1);
    g.strokeCircle(x, y, r);

    const faceX = x + Math.cos(hero.face) * r * 0.62;
    const faceY = y + Math.sin(hero.face) * r * 0.62;
    const perpX = -Math.sin(hero.face);
    const perpY = Math.cos(hero.face);
    g.fillStyle(COL.heroFace, 1);
    g.fillTriangle(
      x + Math.cos(hero.face) * (r - 2),
      y + Math.sin(hero.face) * (r - 2),
      faceX - perpX * r * 0.3,
      faceY - perpY * r * 0.3,
      faceX + perpX * r * 0.3,
      faceY + perpY * r * 0.3,
    );

    // HP mini bar.
    const bw = 56 * p.s;
    const by = y - r - 22 * p.s;
    g.fillStyle(COL.black, 0.45);
    g.fillRect(x - bw / 2, by, bw, Math.max(3, 6 * p.s));
    g.fillStyle(COL.hp, 1);
    g.fillRect(x - bw / 2, by, bw * clamp(hero.hp / hero.maxHp, 0, 1), Math.max(3, 6 * p.s));
  }

  private drawAim(run: RunState): void {
    const g = this.entityG;
    const aim = this.aim;
    if (!g || !aim || run.phase !== "play") return;
    const hero = run.hero;
    if (hero.dashing || hero.dashCd > 0) return;
    const dx = aim.startX - aim.curX;
    const dy = aim.startY - aim.curY;
    const dist = Math.hypot(dx, dy);
    if (dist < 8) return;
    const power = clamp(dist / 180, 0, 1);
    const len = lerp(60, 220, power);
    const nx = dx / dist;
    const ny = dy / dist;
    const hx = this.px(hero.x);
    const hy = this.py(hero.y);
    const tx = hx + nx * len * this.projection.s;
    const ty = hy + ny * len * this.projection.s;

    g.lineStyle(Math.max(3, 6 * this.projection.s), COL.aim, 0.95);
    g.lineBetween(hx, hy, tx, ty);

    const angle = Math.atan2(ny, nx);
    const head = 18 * this.projection.s;
    g.fillStyle(COL.aim, 0.95);
    g.fillTriangle(
      tx,
      ty,
      tx - Math.cos(angle - 0.45) * head,
      ty - Math.sin(angle - 0.45) * head,
      tx - Math.cos(angle + 0.45) * head,
      ty - Math.sin(angle + 0.45) * head,
    );

    g.lineStyle(2, COL.white, 0.35);
    g.strokeCircle(hx, hy, (34 + power * 20) * this.projection.s);
  }

  private drawParticles(run: RunState): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    for (const particle of run.particles) {
      const x = this.px(particle.x);
      const y = this.py(particle.y);
      if (particle.type === "web") {
        const alpha = clamp(particle.life / particle.max, 0, 1) * 0.35;
        g.fillStyle(COL.web, alpha);
        g.fillCircle(x, y, (particle.r ?? 0) * p.s);
        g.lineStyle(2, COL.web, alpha + 0.15);
        g.strokeCircle(x, y, (particle.r ?? 0) * p.s);
        continue;
      }
      const alpha = clamp(particle.life / (particle.max || 0.7), 0, 1);
      g.fillStyle(hexColor(particle.color), alpha);
      g.fillCircle(x, y, Math.max(1, (particle.r ?? 3) * p.s));
    }
  }

  private drawTexts(run: RunState): void {
    let slot = 0;
    for (const floater of run.floaters) {
      const node = this.floaterTexts[slot];
      if (!node) break;
      slot += 1;
      node
        .setText(floater.text)
        .setColor(floater.color)
        .setAlpha(clamp(floater.life / 0.9, 0, 1))
        .setFontSize(clamp(14 * this.projection.s + 5, 9, 20))
        .setPosition(this.px(floater.x), this.py(floater.y));
    }
    for (let i = slot; i < this.floaterTexts.length; i += 1) this.floaterTexts[i]?.setAlpha(0);

    if (this.hintText) {
      if (this.session.hintOn) {
        this.hintText.setText(hintLine(run)).setVisible(true).setPosition(8, this.scale.height - 8);
      } else {
        this.hintText.setVisible(false);
      }
    }

    if (this.banner && this.clockMs < this.banner.until && this.bannerText) {
      const left = this.banner.until - this.clockMs;
      this.bannerText
        .setText(this.banner.text)
        .setAlpha(clamp(left / 250, 0, 1))
        .setFontSize(clamp(18 * this.projection.s + 4, 11, 24))
        .setPosition(this.scale.width / 2, this.py(180));
    } else {
      this.bannerText?.setAlpha(0);
    }
  }

  private showBanner(text: string, durationMs: number): void {
    this.banner = { text, until: this.clockMs + durationMs };
  }

  private syncBanner(): void {
    const run = this.session.run;
    if (run.waveIndex !== this.lastWave) {
      this.lastWave = run.waveIndex;
      this.showBanner(`Wave ${run.waveIndex + 1}/${run.level.waves.length}`, 1200);
    }
    if (run.gateOpen && !this.lastGateOpen) this.showBanner("Gate open! Reach the exit.", 1600);
    this.lastGateOpen = run.gateOpen;
    if (run.phase !== this.lastPhase) {
      this.lastPhase = run.phase;
      if (run.phase === "win") this.showBanner("Stage clear!", 1400);
      if (run.phase === "lose") this.showBanner("Defeated", 1400);
    }
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const run = this.session.run;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(run.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("hp", `${Math.max(0, Math.round((run.hero.hp / run.hero.maxHp) * 100))}%`);
    this.shell.setChip("combo", run.combo > 1 ? `x${run.combo.toFixed(1)}` : "\u2014");
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const run = this.session.run;
    if (run.phase === "win") return "Victory";
    if (run.phase === "lose") return "Defeated";
    if (run.gateOpen) return "Gate open";
    if (run.hero.inBush) return "Hidden";
    if (run.enemies.some((enemy) => !enemy.dead && enemy.type === "boss")) return "Boss fight";
    if (run.waveIndex > 0) return `Wave ${run.waveIndex + 1}/${run.level.waves.length}`;
    return "Fight";
  }

  private showResult(result: ClashResult): void {
    this.updateHud();
    const lines: string[] = [
      `Level ${result.level}${result.endless ? "" : `/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.won
        ? `Stage clear in ${result.time.toFixed(1)}s (target ${result.timeTarget}s) \u00b7 HP ${Math.round(result.hpRatio * 100)}%.`
        : "Your hero fell. Try another route, use bushes for cover, or clear enemies for a combo.",
      `Stars ${result.stars}/3 \u00b7 Score ${result.score} \u00b7 Coins ${result.coins}`,
    ];
    if (result.cheated) lines.push("Cheats used: stars, coins and best score were not saved.");
    else if (result.bestScore) lines.push("New best score!");
    if (result.campaignComplete) lines.push("Campaign complete! Endless mode 101+ unlocked.");

    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next stage",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Stage Clear" : "Defeated",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
