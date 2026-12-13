/*
 * Phaser view for Count Master. The legacy SVG track is rebuilt with
 * Graphics: math gates, spinning traps, enemy squads, the boss and the crowd.
 * All rules live in logic.ts/session.ts; this file only renders, reads
 * keyboard/pointer/touch-pad input and hosts the result dialog.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COUNTDOWN,
  CROWD_Y,
  type BossType,
  type CheatId,
  OFFS,
  type RunEvent,
  TRACK_W,
  UNIT_SLOTS,
  VIEW_H,
  type WeaponType,
  bestWeapon,
  clamp,
  entityY,
  isGoodOp,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CountMasterSession, type CountMasterResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x18181b;

const TRACK_BG = 0x232328;
const TRACK_WALL = 0x18181b;
const GRID = 0x3f3f46;
const YOU = 0xa21caf;
const GOOD = 0x047857;
const BAD = 0xb91c1c;
const ENEMY = 0xe11d48;
const BOSS = 0x27272a;
const HAMMER = 0xd97706;
const GOLD = 0xffd700;
const WHITE = 0xffffff;

const MAX_GATES = 12;
const MAX_ENEMIES = 4;
const MAX_FX_TEXTS = 12;

const TEXT_WHITE = "#f4f4f5";
const TEXT_GOLD = "#ffd700";
const TEXT_GOOD = "#34d399";
const TEXT_BAD = "#f87171";
const TEXT_YOU = "#e879f9";

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface GateLabels {
  left: Phaser.GameObjects.Text;
  right: Phaser.GameObjects.Text;
  weapon: Phaser.GameObjects.Text;
}

interface EnemyLabels {
  count: Phaser.GameObjects.Text;
  icon: Phaser.GameObjects.Text;
}

interface SpringUnit {
  ox: number;
  oy: number;
  vx: number;
  vy: number;
}

type ParticleKind = "circle" | "spark" | "star" | "blood";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: number;
  gravity: number;
  kind: ParticleKind;
}

interface FloatFx {
  text: Phaser.GameObjects.Text;
  life: number;
}

interface AttackFx {
  t: number;
  x: number;
  y: number;
  weapon: WeaponType | null;
}

export interface CountMasterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CountMasterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CountMasterSceneHooks;
  private readonly session: CountMasterSession;

  private world: Phaser.GameObjects.Container | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };

  private gateLabels: GateLabels[] = [];
  private enemyLabels: EnemyLabels[] = [];
  private bossCount: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private bossTypeText: Phaser.GameObjects.Text | null = null;
  private crowdCount: Phaser.GameObjects.Text | null = null;
  private finishText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private fxTexts: FloatFx[] = [];

  private springs: SpringUnit[] = [];
  private particles: Particle[] = [];
  private attacks: AttackFx[] = [];
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hudT = 0;

  private keyLeft = false;
  private keyRight = false;
  private dragging = false;

  constructor(shell: GameShell, hooks: CountMasterSceneHooks) {
    super("count-master");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CountMasterSession({
      onHud: () => this.updateHud(),
      onEvents: (events) => this.handleEvents(events),
      onResult: (result) => this.handleResult(result),
    });
    this.resetVisuals();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticG = this.add.graphics();
    this.dynG = this.add.graphics();
    this.world = this.add.container(0, 0, [this.staticG, this.dynG]);
    this.createTexts();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.clearKeys);
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) {
      const left = this.keyLeft || this.shell.isControlDown(0, "left");
      const right = this.keyRight || this.shell.isControlDown(0, "right");
      this.session.steer((right ? 1 : 0) - (left ? 1 : 0));
      this.session.tick(dt);
      this.updateSprings(dt);
      this.updateParticles(dt);
      this.updateFx(dt);
    }
    this.draw();
    this.hudT += dt;
    if (this.hudT >= 0.1) {
      this.hudT = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetVisuals();
    this.updateHud();
  }

  retryLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.retry();
    this.resetVisuals();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetVisuals();
    this.updateHud();
  }

  newRun(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.newRun();
    this.resetVisuals();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.resetVisuals();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  applyCheat(id: CheatId): boolean {
    const ok = this.session.applyCheat(id);
    this.updateHud();
    return ok;
  }

  cheatOn(id: "inv" | "slow"): boolean {
    return this.session.cheatEnabled(id);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    window.addEventListener("blur", this.clearKeys);
  }

  private readonly clearKeys = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (event.code === "KeyH") {
      if (event.repeat) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (event.repeat || this.shell.isDialogOpen("help")) return;
      event.preventDefault();
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else this.hooks.onCheats();
      return;
    }
    if (event.code === "Enter" && this.shell.isDialogOpen("result")) {
      if (!event.repeat) {
        event.preventDefault();
        this.confirmResult();
      }
      return;
    }
    if (this.shell.isDialogOpen()) return;

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.keyLeft = true;
        break;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.keyRight = true;
        break;
      case "KeyR":
        if (!event.repeat) {
          event.preventDefault();
          this.restartLevel();
        }
        break;
      case "ArrowUp":
      case "ArrowDown":
      case "Space":
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keyLeft = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keyRight = false;
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.dragging = true;
    this.aimAt(pointer);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.aimAt(pointer);
  }

  private readonly handlePointerUp = (): void => {
    if (!this.dragging) return;
    this.dragging = false;
    this.session.aim(null);
  };

  private aimAt(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.session.aim(clamp(point.x, 26, TRACK_W - 26));
  }

  private pointerToWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const { originX, originY, scale } = this.metrics;
    const x = (pointer.x - originX) / scale;
    const y = (pointer.y - originY) / scale;
    if (x < 0 || x > TRACK_W || y < 0 || y > VIEW_H) return null;
    return { x, y };
  }

  private confirmResult(): void {
    const result = this.session.result;
    if (!result || !this.shell.isDialogOpen("result")) return;
    if (result.won && !result.cheated) this.nextLevel();
    else this.retryLevel();
  }

  /* --------------------------------- layout ---------------------------------- */

  private readonly layout = (): void => {
    const { width, height } = this.scale;
    const margin = 10;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2);
    const scale = clamp(Math.min(availableW / TRACK_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - TRACK_W * scale) / 2,
      originY: (height - VIEW_H * scale) / 2,
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
    this.drawStatic();
    this.draw();
  };

  /* -------------------------------- rendering -------------------------------- */

  private createTexts(): void {
    this.gateLabels = [];
    for (let index = 0; index < MAX_GATES; index += 1) {
      this.gateLabels.push({
        left: this.makeText(22, TEXT_WHITE),
        right: this.makeText(22, TEXT_WHITE),
        weapon: this.makeText(10, TEXT_GOLD),
      });
    }

    this.enemyLabels = [];
    for (let index = 0; index < MAX_ENEMIES; index += 1) {
      this.enemyLabels.push({
        count: this.makeText(13, TEXT_WHITE),
        icon: this.makeText(13, TEXT_WHITE),
      });
    }

    this.bossCount = this.makeText(16, TEXT_WHITE);
    this.bossLabel = this.makeText(11, TEXT_GOLD);
    this.bossTypeText = this.makeText(9, TEXT_WHITE);
    this.crowdCount = this.makeText(13, TEXT_WHITE);
    this.finishText = this.makeText(13, TEXT_GOLD);
    this.finishText.setText("FINISH");
    this.countText = this.makeText(64, TEXT_YOU);

    this.fxTexts = [];
    for (let index = 0; index < MAX_FX_TEXTS; index += 1) {
      const text = this.makeText(13, TEXT_WHITE);
      text.setVisible(false);
      this.fxTexts.push({ text, life: 0 });
    }
  }

  private makeText(fontSize: number, color: string): Phaser.GameObjects.Text {
    const text = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: `${fontSize}px`,
        fontStyle: "bold",
        color,
      })
      .setOrigin(0.5);
    this.world?.add(text);
    return text;
  }

  private drawStatic(): void {
    const graphics = this.staticG;
    if (!graphics) return;
    graphics.clear();

    graphics.fillStyle(TRACK_BG, 1);
    graphics.fillRoundedRect(-4, -4, TRACK_W + 8, VIEW_H + 8, 14);
    graphics.lineStyle(1, GRID, 0.9);
    graphics.strokeRoundedRect(-4, -4, TRACK_W + 8, VIEW_H + 8, 14);

    graphics.fillStyle(TRACK_WALL, 0.5);
    graphics.fillTriangle(0, 0, 15, 30, 15, VIEW_H - 30);
    graphics.fillTriangle(0, 0, 15, VIEW_H - 30, 0, VIEW_H);
    graphics.fillTriangle(TRACK_W, 0, TRACK_W - 15, 30, TRACK_W - 15, VIEW_H - 30);
    graphics.fillTriangle(TRACK_W, 0, TRACK_W - 15, VIEW_H - 30, TRACK_W, VIEW_H);

    graphics.lineStyle(1, GRID, 0.25);
    for (let y = 40; y < VIEW_H; y += 60) {
      graphics.lineBetween(16, y, TRACK_W - 16, y);
    }
  }

  private draw(): void {
    const graphics = this.dynG;
    if (!graphics) return;
    const run = this.session.run;
    const runner = run.runner;
    const course = run.course;
    graphics.clear();

    for (let dd = 250; dd < course.len; dd += 250) {
      const y = entityY(dd, runner.dist);
      if (y < -20 || y > VIEW_H + 20) continue;
      graphics.lineStyle(1, 0x4a6274, 0.45);
      graphics.lineBetween(20, y, TRACK_W - 20, y);
    }

    const finishY = entityY(course.len, runner.dist);
    if (finishY > -20 && finishY < VIEW_H + 20) {
      for (let bx = 2, k = 0; bx < TRACK_W - 2; bx += 12, k += 1) {
        graphics.fillStyle(k % 2 ? WHITE : 0x000000, 0.9);
        graphics.fillRect(bx, finishY - 5, 12, 10);
      }
      this.finishText?.setVisible(true).setPosition(TRACK_W / 2, finishY - 15);
    } else {
      this.finishText?.setVisible(false);
    }

    this.drawHeader(graphics);
    this.drawGates(graphics);
    this.drawObstacles(graphics);
    this.drawEnemies(graphics);
    this.drawBoss(graphics);
    this.drawCrowd(graphics);
    this.drawAttacks(graphics);
    this.drawParticles(graphics);
    this.drawCountdown();
  }

  private drawCountdown(): void {
    const run = this.session.run;
    const show =
      !this.shell.isPaused() &&
      !this.shell.isDialogOpen() &&
      (run.phase === "count" || (run.phase === "running" && run.t < COUNTDOWN + 0.6));
    this.countText?.setVisible(show);
    if (!show || !this.countText) return;
    this.countText.setText(
      run.phase === "count" ? String(Math.max(1, Math.ceil(COUNTDOWN - run.t))) : "GO!",
    );
    this.countText.setPosition(TRACK_W / 2, 300);
  }

  private drawHeader(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const progress = clamp(run.runner.dist / run.course.len, 0, 1);
    graphics.fillStyle(0x1a252f, 0.9);
    graphics.fillRoundedRect(1, 1, TRACK_W - 2, 36, 18);
    graphics.fillStyle(YOU, 1);
    graphics.fillCircle(22, 19, 10);
    graphics.fillStyle(0x0d1117, 0.8);
    graphics.fillRoundedRect(96, 14, TRACK_W - 180, 10, 5);
    graphics.fillStyle(GOOD, 1);
    graphics.fillRoundedRect(96, 14, Math.max(0, (TRACK_W - 180) * progress), 10, 5);
  }

  private depth(y: number): number {
    return clamp((y + 140) / (CROWD_Y + 140), 0.42, 1.12);
  }

  private drawGates(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const cx = TRACK_W / 2;

    run.course.gates.forEach((gate, index) => {
      const labels = this.gateLabels[index];
      if (!labels) return;
      const y = entityY(gate.d, runner.dist);
      if (y < -80 || y > VIEW_H + 40) {
        labels.left.setVisible(false);
        labels.right.setVisible(false);
        labels.weapon.setVisible(false);
        return;
      }
      const done = index < runner.gateIdx;
      const alpha = done ? 0.25 : 1;
      const sc = this.depth(y);
      const sx = (x: number): number => cx + (x - cx) * sc;
      const gateH = 70 * sc;

      graphics.fillStyle(isGoodOp(gate.left) ? GOOD : BAD, alpha);
      graphics.fillRoundedRect(sx(6), y - gateH / 2, (cx - 12) * sc, gateH, Math.max(1, 8 * sc));
      graphics.fillStyle(isGoodOp(gate.right) ? GOOD : BAD, alpha);
      graphics.fillRoundedRect(sx(cx + 6), y - gateH / 2, (cx - 12) * sc, gateH, Math.max(1, 8 * sc));
      graphics.fillStyle(0x2c3e50, alpha);
      graphics.fillRect(sx(cx - 3), y - 38 * sc, Math.max(1, 6 * sc), 76 * sc);

      labels.left
        .setVisible(true)
        .setPosition(sx(cx / 2), y + 8 * sc)
        .setScale(sc)
        .setText(gate.left)
        .setAlpha(alpha);
      labels.right
        .setVisible(true)
        .setPosition(sx(cx * 1.5), y + 8 * sc)
        .setScale(sc)
        .setText(gate.right)
        .setAlpha(alpha);
      if (gate.weapon && !done) {
        labels.weapon
          .setVisible(true)
          .setPosition(isGoodOp(gate.left) ? sx(cx / 2) : sx(cx * 1.5), y - 20 * sc)
          .setScale(sc)
          .setText(gate.weapon.toUpperCase())
          .setAlpha(alpha);
      } else {
        labels.weapon.setVisible(false);
      }
    });

    for (let index = run.course.gates.length; index < this.gateLabels.length; index += 1) {
      const labels = this.gateLabels[index];
      labels?.left.setVisible(false);
      labels?.right.setVisible(false);
      labels?.weapon.setVisible(false);
    }
  }

  private drawObstacles(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    for (const obstacle of run.course.obstacles) {
      const y = entityY(obstacle.d, runner.dist);
      if (y < -50 || y > VIEW_H + 50) continue;
      const sc = this.depth(y);
      const angle = (((run.t * (obstacle.type === "spinner" ? 360 : 200)) % 360) * Math.PI) / 180;

      graphics.fillStyle(0x34495e, 1);
      graphics.fillRoundedRect(obstacle.x - 5 * sc, y - 35 * sc, Math.max(1, 10 * sc), 70 * sc, Math.max(1, 4 * sc));

      if (obstacle.type === "spinner") {
        for (let blade = 0; blade < 4; blade += 1) {
          const a = angle + (blade * Math.PI) / 2;
          const tipX = obstacle.x + Math.cos(a) * 38 * sc;
          const tipY = y + Math.sin(a) * 38 * sc;
          const px = Math.cos(a + Math.PI / 2) * 8 * sc;
          const py = Math.sin(a + Math.PI / 2) * 8 * sc;
          graphics.fillStyle(HAMMER, 1);
          graphics.fillTriangle(obstacle.x, y, tipX + px, tipY + py, tipX - px, tipY - py);
        }
      } else {
        const dx = Math.cos(angle) * 45 * sc;
        const dy = Math.sin(angle) * 45 * sc;
        graphics.lineStyle(Math.max(1, 12 * sc), 0x5d6d7e, 1);
        graphics.lineBetween(obstacle.x - dx, y - dy, obstacle.x + dx, y + dy);
        graphics.fillStyle(HAMMER, 1);
        graphics.fillCircle(obstacle.x + dx, y + dy, Math.max(2, 12 * sc));
        graphics.fillCircle(obstacle.x - dx, y - dy, Math.max(2, 12 * sc));
      }

      graphics.fillStyle(0x2c3e50, 1);
      graphics.fillCircle(obstacle.x, y, Math.max(2, 8 * sc));
      graphics.lineStyle(Math.max(1, 3 * sc), HAMMER, 1);
      graphics.strokeCircle(obstacle.x, y, Math.max(2, 8 * sc));
    }
  }

  private drawEnemies(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const cx = TRACK_W / 2;

    run.course.enemies.forEach((enemy, index) => {
      const labels = this.enemyLabels[index];
      if (!labels) return;
      const y = entityY(enemy.d, runner.dist);
      if (index < runner.enemyIdx || y < -100 || y > VIEW_H + 60) {
        labels.count.setVisible(false);
        labels.icon.setVisible(false);
        return;
      }
      const sc = this.depth(y);
      const show = Math.min(enemy.n, 20);
      graphics.fillStyle(ENEMY, 1);
      for (let k = 0; k < show; k += 1) {
        const row = Math.floor(k / 5);
        const col = k % 5;
        const ex = cx + ((col - 2) * 15 + (row % 2 ? 5 : -3)) * sc;
        const ey = y + (10 + row * 13) * sc;
        graphics.fillCircle(ex, ey, Math.max(1, 7 * 0.85 * sc));
      }
      graphics.fillStyle(ENEMY, 1);
      graphics.fillRoundedRect(cx - 22 * sc, y - 22 * sc, 44 * sc, 22 * sc, 11 * sc);
      labels.count.setVisible(true).setPosition(cx, y - 10 * sc).setScale(sc).setText(String(enemy.n));
      labels.icon
        .setVisible(true)
        .setPosition(cx + 30 * sc, y - 10 * sc)
        .setScale(sc)
        .setText(enemy.type === "armored" ? "\u{1f6e1}" : enemy.type === "ranged" ? "\u{1f3f9}" : "\u2694");
    });

    for (let index = run.course.enemies.length; index < this.enemyLabels.length; index += 1) {
      const labels = this.enemyLabels[index];
      labels?.count.setVisible(false);
      labels?.icon.setVisible(false);
    }
  }

  private drawBoss(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;
    const hide = (): void => {
      this.bossCount?.setVisible(false);
      this.bossLabel?.setVisible(false);
      this.bossTypeText?.setVisible(false);
    };
    if (!runner.alive || runner.finished) {
      hide();
      return;
    }
    const y = entityY(run.course.len, runner.dist);
    if (y <= -100 || y >= VIEW_H + 100) {
      hide();
      return;
    }
    const sc = this.depth(y);
    const cx = TRACK_W / 2;
    const bossSize = (30 + Math.sin(run.t * 2) * 3) * sc;
    const color = this.bossColor(run.course.bossType);

    graphics.fillStyle(color, 0.15 + Math.sin(run.t * 3) * 0.05);
    graphics.fillCircle(cx, y, bossSize + 15 * sc);
    graphics.fillStyle(BOSS, 1);
    graphics.fillCircle(cx, y, bossSize);
    graphics.fillStyle(GOLD, 1);
    graphics.fillTriangle(cx - 10 * sc, y - bossSize, cx - 6 * sc, y - bossSize - 10 * sc, cx - 2 * sc, y - bossSize);
    graphics.fillTriangle(cx - 2 * sc, y - bossSize, cx, y - bossSize - 12 * sc, cx + 2 * sc, y - bossSize);
    graphics.fillTriangle(cx + 2 * sc, y - bossSize, cx + 6 * sc, y - bossSize - 10 * sc, cx + 10 * sc, y - bossSize);

    graphics.fillStyle(0x000000, 0.7);
    graphics.fillRoundedRect(cx - 25 * sc, y - 12 * sc, 50 * sc, 24 * sc, 12 * sc);
    this.bossCount?.setVisible(true).setPosition(cx, y).setScale(sc).setText(String(run.course.boss));
    this.bossLabel?.setVisible(true).setPosition(cx, y - bossSize - 15 * sc).setScale(sc).setText("BOSS");
    this.bossTypeText
      ?.setVisible(true)
      .setPosition(cx, y - bossSize - 5 * sc)
      .setScale(sc)
      .setText(run.course.bossType.toUpperCase());
  }

  private bossColor(type: BossType): number {
    if (type === "fire") return 0xe74c3c;
    if (type === "ice") return 0x3498db;
    return 0x8e44ad;
  }

  private drawCrowd(graphics: Phaser.GameObjects.Graphics): void {
    const run = this.session.run;
    const runner = run.runner;

    if (!runner.alive) {
      this.crowdCount?.setVisible(false);
      graphics.lineStyle(4, BAD, 0.9);
      graphics.lineBetween(runner.x - 14, CROWD_Y - 14, runner.x + 14, CROWD_Y + 14);
      graphics.lineBetween(runner.x + 14, CROWD_Y - 14, runner.x - 14, CROWD_Y + 14);
      return;
    }

    let hitShake = 0;
    const hitAge = run.t - runner.hitT;
    if (hitAge >= 0 && hitAge < 0.35) hitShake = Math.sin(hitAge * 50) * 6 * (1 - hitAge / 0.35);

    let lungeX = 0;
    let attackOffset = 0;
    if (runner.attackAnim && run.t - runner.attackT < 0.5) {
      const age = run.t - runner.attackT;
      const dir = TRACK_W / 2 - runner.x >= 0 ? 1 : -1;
      lungeX = dir * Math.sin(clamp(age / 0.34, 0, 1) * Math.PI) * 17;
      attackOffset = Math.sin(age * Math.PI * 2.5) * 5;
    }

    const show = Math.max(1, Math.min(runner.n, UNIT_SLOTS));
    const weapon = bestWeapon(runner);
    for (let k = 0; k < show; k += 1) {
      const offset = OFFS[k];
      const unit = this.springs[k];
      if (!offset || !unit) continue;
      const ux = runner.x + offset[0] + unit.ox + hitShake + lungeX;
      const uy = CROWD_Y + offset[1] + unit.oy + attackOffset;
      graphics.fillStyle(YOU, 1);
      graphics.fillCircle(ux, uy, 7);
      graphics.fillStyle(WHITE, 0.35);
      graphics.fillCircle(ux - 2, uy - 2, 2.2);
      if (weapon && (k < 6 || k % 3 === 0)) {
        this.drawWeapon(graphics, ux, uy, weapon, clamp(unit.vx * 0.022, -20, 20));
      }
    }

    graphics.fillStyle(YOU, 1);
    graphics.fillRoundedRect(runner.x - 24, CROWD_Y - 40, 48, 22, 11);
    this.crowdCount?.setVisible(true).setPosition(runner.x, CROWD_Y - 29).setText(String(runner.n));
  }

  private drawWeapon(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    weapon: WeaponType,
    tilt: number,
  ): void {
    const rad = (tilt * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const point = (dx: number, dy: number): [number, number] => [
      x + dx * cos - dy * sin,
      y + dx * sin + dy * cos,
    ];

    if (weapon === "sword") {
      const [x1, y1] = point(5, -6);
      const [x2, y2] = point(11, -12);
      graphics.lineStyle(2.4, 0x95a5a6, 1);
      graphics.lineBetween(x1, y1, x2, y2);
    } else if (weapon === "spear") {
      const [x1, y1] = point(4, 5);
      const [x2, y2] = point(4, -12);
      graphics.lineStyle(1.8, 0x8b4513, 1);
      graphics.lineBetween(x1, y1, x2, y2);
      graphics.fillStyle(0x95a5a6, 1);
      graphics.fillCircle(x2, y2, 2);
    } else if (weapon === "bow") {
      const [x1, y1] = point(6, -7);
      const [x2, y2] = point(2, 0);
      const [x3, y3] = point(6, 7);
      graphics.lineStyle(1.6, 0x8b4513, 1);
      graphics.lineBetween(x1, y1, x2, y2);
      graphics.lineBetween(x2, y2, x3, y3);
    } else {
      const [x1, y1] = point(4, 5);
      const [x2, y2] = point(4, -10);
      graphics.lineStyle(1.8, 0x8b4513, 1);
      graphics.lineBetween(x1, y1, x2, y2);
      graphics.fillStyle(0x9b59b6, 1);
      graphics.fillCircle(x2, y2 - 2, 3);
    }
  }

  private drawAttacks(graphics: Phaser.GameObjects.Graphics): void {
    const t = this.session.run.t;
    for (let index = this.attacks.length - 1; index >= 0; index -= 1) {
      const attack = this.attacks[index];
      if (!attack) continue;
      const age = t - attack.t;
      if (age > 0.6) {
        this.attacks.splice(index, 1);
        continue;
      }
      const alpha = 1 - age / 0.6;
      if (attack.weapon === "sword") {
        const len = 30 + age * 60;
        graphics.lineStyle(Math.max(1, 4 - age * 3), WHITE, alpha);
        graphics.lineBetween(attack.x - len / 2, attack.y, attack.x + len / 2, attack.y - len / 2);
      } else if (attack.weapon === "spear") {
        graphics.lineStyle(Math.max(1, 3 - age * 2), 0x95a5a6, alpha);
        graphics.lineBetween(attack.x, attack.y - 40, attack.x, attack.y + 20);
        graphics.fillStyle(0x95a5a6, alpha);
        graphics.fillCircle(attack.x, attack.y - 40, Math.max(1, 5 - age * 3));
      } else if (attack.weapon === "bow") {
        const dir = attack.x < TRACK_W / 2 ? 1 : -1;
        const arrowX = attack.x + dir * age * 130;
        graphics.lineStyle(2, 0x8b4513, alpha);
        graphics.lineBetween(arrowX - dir * 15, attack.y, arrowX, attack.y);
        graphics.fillStyle(0x95a5a6, alpha);
        graphics.fillTriangle(
          arrowX + dir * 8,
          attack.y,
          arrowX - dir * 3,
          attack.y - 3,
          arrowX - dir * 3,
          attack.y + 3,
        );
      } else if (attack.weapon === "magic") {
        graphics.lineStyle(Math.max(1, 3 - age * 2), 0x9b59b6, alpha);
        graphics.strokeCircle(attack.x, attack.y, 10 + age * 40);
      } else {
        graphics.fillStyle(YOU, alpha * 0.7);
        graphics.fillCircle(attack.x, attack.y, 5 + age * 15);
      }
    }
  }

  private drawParticles(graphics: Phaser.GameObjects.Graphics): void {
    for (const particle of this.particles) {
      const alpha = clamp(particle.life / particle.maxLife, 0, 1);
      if (particle.kind === "spark") {
        graphics.lineStyle(Math.max(1, particle.size * 0.6), particle.color, alpha);
        graphics.lineBetween(
          particle.x - particle.vx * 0.02,
          particle.y - particle.vy * 0.02,
          particle.x,
          particle.y,
        );
      } else {
        graphics.fillStyle(particle.color, alpha);
        graphics.fillCircle(particle.x, particle.y, particle.size * (0.5 + alpha * 0.5));
      }
    }
  }

  /* -------------------------------- effects ---------------------------------- */

  private handleEvents(events: readonly RunEvent[]): void {
    const runner = this.session.run.runner;
    for (const event of events) {
      if (event.type === "gate") {
        if (event.good) {
          this.impulse(0, 0, 95);
          this.burst(event.x, CROWD_Y - 20, GOLD, 10, "star");
          this.spawnFx(`${event.op} \u2192 ${event.n}`, event.x, CROWD_Y - 55, TEXT_GOOD);
        } else {
          this.impulse(event.x < TRACK_W / 2 ? -1 : 1, 110, 70);
          this.burst(event.x, CROWD_Y - 20, BAD, 8, "spark");
          this.burst(event.x, CROWD_Y, GOLD, 8, "spark");
          this.spawnFx(`${event.op} \u2192 ${event.n}`, event.x, CROWD_Y - 55, TEXT_BAD);
        }
      } else if (event.type === "weapon") {
        this.spawnFx(`+${event.gained} ${event.weapon}!`, event.x, CROWD_Y - 70, TEXT_GOLD);
        this.burst(event.x, CROWD_Y - 40, GOLD, 8, "star");
      } else if (event.type === "obstacle") {
        this.impulse(event.x < runner.x ? -1 : 1, 240, 150);
        this.burst(event.x, CROWD_Y, HAMMER, 16, "spark");
        this.burst(runner.x, CROWD_Y - 20, BAD, 8, "blood");
        this.spawnFx(`-${event.lost}`, runner.x, CROWD_Y - 55, TEXT_BAD);
      } else if (event.type === "enemy") {
        this.attacks.push({
          t: this.session.run.t,
          x: event.x,
          y: event.y,
          weapon: event.weapon,
        });
        this.burst(TRACK_W / 2, event.y, GOLD, 12, "spark");
        if (event.won) {
          this.spawnFx(
            `Won! -${event.enemyN}${event.bonus ? ` (+${event.bonus})` : ""}`,
            event.x,
            CROWD_Y - 55,
            TEXT_GOOD,
          );
          this.burst(TRACK_W / 2, CROWD_Y, BAD, 12, "blood");
          this.impulse(Math.sign(event.x - TRACK_W / 2) * 0.6, 85, 50);
        } else {
          this.spawnFx("Overrun!", event.x, CROWD_Y - 55, TEXT_BAD);
          this.burst(event.x, CROWD_Y, BAD, 18, "blood");
          this.impulse(Math.sign(event.x - TRACK_W / 2), 260, 170);
        }
      } else if (event.type === "combo") {
        this.spawnFx(`${event.combo}x COMBO!`, runner.x, CROWD_Y - 70, TEXT_GOLD);
        this.burst(runner.x, CROWD_Y - 40, GOLD, 10, "star");
      } else if (event.type === "victory") {
        this.burst(TRACK_W / 2, CROWD_Y - 60, GOLD, 30, "star");
        this.burst(TRACK_W / 2, CROWD_Y, GOLD, 20, "star");
      } else if (event.type === "death") {
        this.burst(runner.x, CROWD_Y, BAD, 20, "blood");
      } else if (event.type === "cheat") {
        this.spawnFx(event.label, runner.x, CROWD_Y - 70, TEXT_GOLD);
      }
    }
  }

  private impulse(dirX: number, power: number, lift = 0): void {
    this.springs.forEach((unit, index) => {
      const falloff = 1 - Math.abs(index - 17) / 40;
      const jitter = (((index * 2654435761) >>> 0) % 1000) / 1000;
      unit.vx += dirX * power * (0.7 + jitter * 0.6) * falloff + (jitter - 0.5) * power * 0.35;
      unit.vy -= (lift + jitter * power * 0.45) * falloff;
    });
  }

  private updateSprings(dt: number): void {
    for (const unit of this.springs) {
      unit.vx += (-unit.ox * 72 - unit.vx * 9) * dt;
      unit.vy += (-unit.oy * 72 - unit.vy * 9) * dt;
      unit.ox += unit.vx * dt;
      unit.oy += unit.vy * dt;
    }
  }

  private burst(x: number, y: number, color: number, count: number, kind: ParticleKind = "circle"): void {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 120;
      const life = 0.5 + Math.random() * 0.6;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (kind === "star" ? 40 : 0),
        life,
        maxLife: life,
        size: 1.5 + Math.random() * 3,
        color,
        gravity: kind === "blood" ? 350 : 200,
        kind,
      });
    }
    if (this.particles.length > 220) this.particles.splice(0, this.particles.length - 220);
  }

  private updateParticles(dt: number): void {
    for (let index = this.particles.length - 1; index >= 0; index -= 1) {
      const particle = this.particles[index];
      if (!particle) continue;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vy += particle.gravity * dt;
      particle.vx *= 0.98;
      particle.vy *= 0.98;
      particle.life -= dt;
      if (particle.life <= 0) this.particles.splice(index, 1);
    }
  }

  private spawnFx(label: string, x: number, y: number, color: string): void {
    const slot = this.fxTexts.find((entry) => entry.life <= 0);
    if (!slot) return;
    slot.life = 1;
    slot.text.setText(label).setColor(color).setPosition(x, y).setAlpha(1).setVisible(true);
  }

  private updateFx(dt: number): void {
    for (const entry of this.fxTexts) {
      if (entry.life <= 0) continue;
      entry.life -= dt;
      entry.text.y -= 20 * dt;
      entry.text.setAlpha(clamp(entry.life, 0, 1));
      if (entry.life <= 0) entry.text.setVisible(false);
    }
  }

  private resetVisuals(): void {
    this.springs = Array.from({ length: UNIT_SLOTS }, () => ({ ox: 0, oy: 0, vx: 0, vy: 0 }));
    this.particles = [];
    this.attacks = [];
    for (const entry of this.fxTexts) {
      entry.life = 0;
      entry.text.setVisible(false);
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private statusText(): string {
    const run = this.session.run;
    if (this.shell.isPaused()) return "Paused";
    if (this.shell.isDialogOpen()) return "Menu";
    if (run.phase === "count") return "Starting";
    if (run.phase === "running") return run.t > run.mods.time ? "Time!" : "Racing";
    return run.winner ? "You won!" : "You lost";
  }

  private updateHud(): void {
    const run = this.session.run;
    const runner = run.runner;
    this.shell.setChip("level", run.level > CAMPAIGN_LEVELS ? `${run.level} \u221e` : String(run.level));
    this.shell.setChip("crowd", String(runner.n));
    this.shell.setChip("best", this.session.bestScore > 0 ? String(this.session.bestScore) : "\u2013");
    this.shell.setChip("dist", `${Math.floor(Math.min(runner.dist, run.course.len))}/${run.course.len}`);
    this.shell.setChip("target", String(run.course.boss + 1));
    this.shell.setChip("boss", String(run.course.boss));
    this.shell.setChip("weapon", bestWeapon(runner) ?? "\u2013");
    this.shell.setChip("status", this.statusText());
  }

  /* --------------------------------- dialogs --------------------------------- */

  private handleResult(result: CountMasterResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const lines: string[] = [];
      if (result.won) {
        lines.push(
          `Level ${result.level} cleared with ${result.crowd} runners (target ${result.target}).`,
        );
        lines.push(
          result.level >= CAMPAIGN_LEVELS
            ? "Endless generator unlocked."
            : `Next: level ${result.level + 1}.`,
        );
      } else {
        lines.push(
          `Boss ${result.boss} survived: you needed ${result.target} runners and had ${result.crowd}.`,
        );
        if (result.reason) lines.push(result.reason + ".");
      }
      if (result.cheated) lines.push("Assisted run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete!");

      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({ label: "Replay", onClick: () => this.retryLevel() });
        if (!result.cheated) {
          actions.push({
            label: result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          });
        }
      } else {
        actions.push({ label: "New run", onClick: () => this.newRun() });
        actions.push({ label: "Race again", variant: "primary", onClick: () => this.retryLevel() });
      }

      this.shell.showDialog("result", {
        title: result.won ? "Victory!" : "Defeat",
        body: lines.join(" "),
        actions,
      });
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }
}
