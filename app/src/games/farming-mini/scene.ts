/*
 * Phaser view for Farming Mini. All rules live in logic.ts/session.ts; this
 * file draws the farm, the crops and the farmer, and turns pointer, keyboard
 * and touch-pad input into tool actions.
 */
import Phaser from "phaser";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  CROPS,
  SIM_MS,
  TOOL_IDS,
  USE_REACH,
  WORLD_H,
  WORLD_W,
  clamp,
  cropStage,
  frontTile,
  inBounds,
  mulberry32,
  type FarmPlot,
  type MoveInput,
  type ToolId,
} from "./logic";
import { FarmSession, type FarmResultInfo } from "./session";

const TILE = 36;

const GRASS_A = 0xb3d49b;
const GRASS_B = 0xabd094;
const FLOWER_PINK = 0xfdf2f8;
const FLOWER_YELLOW = 0xfde68a;
const DIRT_PATH = 0xe7dcc3;
const DIRT_DOT = 0xd9cbaa;
const WATER = 0x8fd0ee;
const WATER_WAVE = 0xb8e4f7;
const SOIL_WET = 0x9a744a;
const SOIL_DRY = 0xc8a06b;
const FURROW = 0x000000;
const PLAYER_COLOR = 0x3b82f6;
const INK = "#3b4252";

const FX_COLORS: Record<ToolId, number> = {
  hoe: 0xa9825f,
  seed: 0x65a30d,
  can: 0x38bdf8,
  hand: 0xf59e0b,
};

const TOOL_NAMES: Record<ToolId, string> = {
  hoe: "Hoe",
  seed: "Seed",
  can: "Water",
  hand: "Harvest",
};

export interface FarmSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: number;
  r: number;
}

function hash2(x: number, y: number): number {
  return ((x * 73856093) ^ (y * 19349663)) >>> 0;
}

/** Phaser view for Farming Mini; rules and campaign state live elsewhere. */
export class FarmScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: FarmSceneHooks;
  private readonly session: FarmSession;

  private baseGfx!: Phaser.GameObjects.Graphics;
  private propGfx!: Phaser.GameObjects.Graphics;
  private dynGfx!: Phaser.GameObjects.Graphics;
  private playerLabel!: Phaser.GameObjects.Text;
  private caption!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private toastText!: Phaser.GameObjects.Text;

  private cursors: Phaser.Types.Input.Keyboard.CursorKeys | null = null;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};

  private acc = 0;
  private particles: Particle[] = [];
  private hover: [number, number] | null = null;
  private disp = { x: 0, y: 0, init: false };
  private camInit = false;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private hudSignature = "";
  private hintSignature = "";
  private visualRng = mulberry32(0x5eed);

  constructor(shell: GameShell, hooks: FarmSceneHooks) {
    super("farming-mini");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new FarmSession({
      onHud: () => this.updateHud(),
      onResult: (info) => this.handleResult(info),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(GRASS_A);
    this.baseGfx = this.add.graphics().setDepth(0);
    this.propGfx = this.add.graphics().setDepth(1);
    this.dynGfx = this.add.graphics().setDepth(2);
    this.playerLabel = this.add
      .text(0, 0, "", {
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: INK,
        stroke: "#ffffff",
        strokeThickness: 3,
      })
      .setOrigin(0.5, 1)
      .setDepth(3);
    const fixed = { scrollFactor: 0, depth: 50 } as const;
    this.caption = this.add
      .text(12, 10, "", {
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: INK,
        backgroundColor: "#f7f5f0dd",
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setScrollFactor(fixed.scrollFactor)
      .setDepth(fixed.depth);
    this.hintText = this.add
      .text(12, 0, "", {
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        fontSize: "11px",
        fontStyle: "bold",
        color: INK,
        backgroundColor: "#f7f5f0dd",
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setScrollFactor(fixed.scrollFactor)
      .setDepth(fixed.depth);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color: INK,
        backgroundColor: "#fffdf5f2",
        padding: { left: 10, right: 10, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(fixed.scrollFactor)
      .setDepth(fixed.depth + 1)
      .setAlpha(0);

    const keyboard = this.input.keyboard;
    this.cursors = keyboard?.createCursorKeys() ?? null;
    this.keys = (keyboard?.addKeys("W,A,S,D") as Record<string, Phaser.Input.Keyboard.Key>) ?? {};

    this.bindInput();
    this.rebuildLevel();
    this.layoutUi();
    this.scale.on("resize", this.layoutUi, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown, this);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const dt = Math.min(100, delta);
    this.acc += dt;
    while (this.acc >= SIM_MS) {
      this.session.tick(SIM_MS, this.moveInput());
      this.acc -= SIM_MS;
    }
    for (const message of this.session.drainMessages()) {
      this.toast(message.text, 1900, message.color);
    }
    this.updateDisp(dt);
    this.updateParticles(dt);
    this.redrawDynamic();
    this.syncCamera(dt);
    this.updateHud();
    this.updateHint();
    this.consumePad();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    if (this.session.state.result?.win) this.session.next();
    else this.session.restart();
    this.rebuildLevel();
  }

  changeLevel(direction: number): void {
    this.shell.hideDialog("result");
    if (direction < 0) this.session.prev();
    else this.session.next();
    this.rebuildLevel();
  }

  runCheat(id: Parameters<FarmSession["applyCheat"]>[0]): void {
    this.session.applyCheat(id);
    this.updateHud();
  }

  cheatFlags(): { water: boolean; speed: boolean; freeze: boolean } {
    return { ...this.session.state.cheats };
  }

  showHint(): void {
    const hint = this.session.hint();
    this.toast(hint || "Nothing in reach - walk closer to a plot, the pond or the bin.");
  }

  openHelp(): void {
    this.hooks.onHelp();
  }

  openCheats(): void {
    this.hooks.onCheats();
  }

  private onShutdown(): void {
    this.scale.off("resize", this.layoutUi, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.off("pointermove", this.onPointerMove, this);
    this.input.off("gameout", this.onPointerLeave, this);
    this.input.keyboard?.removeAllListeners();
    this.toastTween?.remove();
    this.toastTween = null;
  }

  private rebuildLevel(): void {
    this.acc = 0;
    this.particles = [];
    this.hover = null;
    this.hudSignature = "";
    this.hintSignature = "";
    this.camInit = false;
    const player = this.session.state.player;
    this.disp = { x: player.x, y: player.y, init: true };
    this.playerLabel.setText(player.name);
    this.baseGfx.clear();
    this.propGfx.clear();
    this.dynGfx.clear();
    this.drawBase();
    this.drawProps();
    this.updateCaption();
    this.updateHud();
    this.updateHint();
    this.redrawDynamic();
    this.syncCamera(0, true);
    this.toast(this.session.level.note || this.session.level.name, 2600);
  }

  private updateCaption(): void {
    const level = this.session.level;
    this.caption.setText(`${this.session.levelLabel} · ${level.name}`);
  }

  private layoutUi(): void {
    const { width, height } = this.scale;
    this.caption.setPosition(12, 10);
    this.hintText.setPosition(12, height - 30);
    this.toastText.setPosition(width / 2, 38);
  }

  /* -------------------------------- drawing -------------------------------- */

  private drawBase(): void {
    const g = this.baseGfx;
    const tiles = this.session.state.tiles;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let x = 0; x < WORLD_W; x += 1) {
        const px = x * TILE;
        const py = y * TILE;
        const h = hash2(x, y);
        g.fillStyle(h & 1 ? GRASS_A : GRASS_B, 1);
        g.fillRect(px, py, TILE + 1, TILE + 1);
        const tile = tiles[y * WORLD_W + x] ?? "G";
        if (tile === "F") {
          g.fillStyle(FLOWER_PINK, 1);
          g.fillCircle(px + TILE * 0.3, py + TILE * 0.35, TILE * 0.05);
          g.fillStyle(FLOWER_YELLOW, 1);
          g.fillCircle(px + TILE * 0.68, py + TILE * 0.62, TILE * 0.05);
        } else if (tile === "D") {
          g.fillStyle(DIRT_PATH, 1);
          g.fillRect(px, py, TILE + 1, TILE + 1);
          g.fillStyle(DIRT_DOT, 1);
          g.fillCircle(px + TILE * (0.25 + (h % 3) * 0.2), py + TILE * 0.5, TILE * 0.035);
        } else if (tile === "W") {
          g.fillStyle(WATER, 1);
          g.fillRect(px, py, TILE + 1, TILE + 1);
          g.lineStyle(1.6, WATER_WAVE, 1);
          g.lineBetween(px + TILE * 0.25, py + TILE * 0.35, px + TILE * 0.45, py + TILE * 0.35);
          g.lineBetween(px + TILE * 0.55, py + TILE * 0.7, px + TILE * 0.75, py + TILE * 0.7);
        }
      }
    }
  }

  private drawProps(): void {
    const g = this.propGfx;
    const state = this.session.state;
    for (let y = 0; y < WORLD_H; y += 1) {
      for (let x = 0; x < WORLD_W; x += 1) {
        const tile = state.tiles[y * WORLD_W + x] ?? "G";
        const px = x * TILE;
        const py = y * TILE;
        if (tile === "T") this.drawTree(g, px, py);
        else if (tile === "R") this.drawRock(g, px, py);
        else if (tile === "B") this.drawBin(g, px, py);
        else if (tile === "H" && x === state.house[0] && y === state.house[1]) this.drawHouse(g, px, py);
      }
    }
  }

  private drawTree(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const t = TILE;
    g.fillStyle(0x000000, 0.1);
    g.fillEllipse(px + t / 2, py + t * 0.82, t * 0.6, t * 0.2);
    g.fillStyle(0x8a6b4f, 1);
    g.fillRect(px + t * 0.44, py + t * 0.6, t * 0.12, t * 0.24);
    g.fillStyle(0x79b07f, 1);
    g.fillCircle(px + t / 2, py + t * 0.42, t * 0.38);
    g.fillStyle(0x8cc08e, 1);
    g.fillCircle(px + t * 0.42, py + t * 0.34, t * 0.2);
  }

  private drawRock(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const t = TILE;
    g.fillStyle(0x000000, 0.1);
    g.fillEllipse(px + t / 2, py + t * 0.78, t * 0.52, t * 0.18);
    g.fillStyle(0xc6cbd2, 1);
    g.fillRoundedRect(px + t * 0.2, py + t * 0.3, t * 0.6, t * 0.48, t * 0.16);
    g.fillStyle(0xb3b9c2, 1);
    g.fillRoundedRect(px + t * 0.3, py + t * 0.42, t * 0.28, t * 0.2, t * 0.08);
  }

  private drawBin(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const t = TILE;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(px + t / 2, py + t * 0.86, t * 0.68, t * 0.2);
    g.fillStyle(0xc08a52, 1);
    g.fillRoundedRect(px + t * 0.12, py + t * 0.24, t * 0.76, t * 0.6, 4);
    g.fillStyle(0xa9743f, 1);
    g.fillRoundedRect(px + t * 0.08, py + t * 0.16, t * 0.84, t * 0.2, 4);
    g.fillStyle(0x5f452c, 1);
    g.fillRoundedRect(px + t * 0.26, py + t * 0.22, t * 0.48, t * 0.07, 2);
    g.fillStyle(0xf59e0b, 1);
    g.fillCircle(px + t * 0.5, py + t * 0.58, t * 0.09);
  }

  private drawHouse(g: Phaser.GameObjects.Graphics, px: number, py: number): void {
    const w = TILE * 2;
    const h = TILE * 2;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(px + w / 2, py + h * 0.96, w * 0.84, h * 0.14);
    g.fillStyle(0xf3ead8, 1);
    g.fillRoundedRect(px + w * 0.08, py + h * 0.4, w * 0.84, h * 0.55, 5);
    g.fillStyle(0xe2795b, 1);
    g.fillRoundedRect(px + w * 0.02, py + h * 0.06, w * 0.96, h * 0.48, 8);
    g.lineStyle(2, 0xc9603f, 1);
    g.lineBetween(px + w * 0.08, py + h * 0.3, px + w * 0.92, py + h * 0.3);
    g.fillStyle(0xa9825f, 1);
    g.fillRoundedRect(px + w * 0.42, py + h * 0.62, w * 0.16, h * 0.33, 3);
    g.fillStyle(0xbfe3f2, 1);
    g.fillRoundedRect(px + w * 0.16, py + h * 0.6, w * 0.14, h * 0.14, 2);
    g.fillRoundedRect(px + w * 0.7, py + h * 0.6, w * 0.14, h * 0.14, 2);
  }

  private redrawDynamic(): void {
    const g = this.dynGfx;
    g.clear();
    const state = this.session.state;
    const cam = this.cameras.main;
    const x0 = Math.max(0, Math.floor(cam.scrollX / TILE) - 1);
    const x1 = Math.min(WORLD_W - 1, Math.ceil((cam.scrollX + cam.width) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(cam.scrollY / TILE) - 1);
    const y1 = Math.min(WORLD_H - 1, Math.ceil((cam.scrollY + cam.height) / TILE) + 1);

    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        if ((state.tiles[y * WORLD_W + x] ?? "G") !== "S") continue;
        const plot = state.plots[y * WORLD_W + x];
        const wet = Boolean(plot && plot.water > 0 && plot.st !== "withered");
        const px = x * TILE;
        const py = y * TILE;
        g.fillStyle(wet ? SOIL_WET : SOIL_DRY, 1);
        g.fillRoundedRect(px + 2, py + 2, TILE - 4, TILE - 4, 5);
        g.lineStyle(1.5, FURROW, 0.1);
        g.lineBetween(px + 6, py + TILE * 0.4, px + TILE - 6, py + TILE * 0.4);
        g.lineBetween(px + 6, py + TILE * 0.65, px + TILE - 6, py + TILE * 0.65);
        if (plot) this.drawCrop(g, plot, px, py);
      }
    }

    const target = this.hover ?? frontTile(state);
    const player = state.player;
    const near = Math.hypot(player.x - (target[0] + 0.5), player.y - (target[1] + 0.5)) <= USE_REACH;
    if (state.phase === "play" && near) {
      g.lineStyle(2, 0xffffff, 0.9);
      g.strokeRoundedRect(target[0] * TILE + 1.5, target[1] * TILE + 1.5, TILE - 3, TILE - 3, 6);
    }

    this.drawPlayer(g);
    for (const particle of this.particles) {
      const alpha = clamp(particle.life / particle.max, 0, 1);
      g.fillStyle(particle.color, alpha);
      g.fillCircle(particle.x * TILE, particle.y * TILE, Math.max(1.5, particle.r * TILE));
    }

    this.playerLabel.setPosition(this.disp.x * TILE, this.disp.y * TILE - 20);
  }

  private drawCrop(g: Phaser.GameObjects.Graphics, plot: FarmPlot, px: number, py: number): void {
    const cx = px + TILE / 2;
    const cy = py + TILE / 2;
    const stage = cropStage(plot);
    const crop = CROPS[plot.crop];
    const color = Number.parseInt(crop.color.slice(1), 16);

    if (stage === -1) {
      g.lineStyle(2, 0x8d8d86, 1);
      g.lineBetween(cx, cy + 7, cx, cy - 4);
      g.lineBetween(cx, cy + 1, cx - 5, cy - 4);
      g.lineBetween(cx, cy + 1, cx + 5, cy - 4);
    } else if (stage === 0) {
      g.fillStyle(0xe7e5e4, 1);
      g.fillCircle(cx - 3, cy + 2, 1.6);
      g.fillCircle(cx + 3, cy + 3, 1.6);
    } else if (stage === 1) {
      g.lineStyle(2, 0x22c55e, 1);
      g.lineBetween(cx, cy + 6, cx, cy - 2);
      g.fillStyle(0x4ade80, 1);
      g.fillEllipse(cx - 3.4, cy - 2, 6.4, 3.8);
      g.fillEllipse(cx + 3.4, cy - 3, 6.4, 3.8);
    } else {
      if (plot.crop === "carrot") {
        g.fillStyle(0x4ade80, 1);
        g.fillEllipse(cx - 4, cy - 4, 8, 4.8);
        g.fillEllipse(cx + 4, cy - 4, 8, 4.8);
        g.fillStyle(color, 1);
        g.fillCircle(cx, cy + 2, stage === 3 ? 5.5 : 3.2);
      } else if (plot.crop === "tomato") {
        g.fillStyle(0x3f9d55, 1);
        g.fillCircle(cx, cy, stage === 3 ? 8 : 6);
        if (stage === 3) {
          g.fillStyle(color, 1);
          g.fillCircle(cx - 3.5, cy - 1, 2.4);
          g.fillCircle(cx + 3, cy + 2.5, 2.4);
          g.fillCircle(cx + 1.5, cy - 4, 2.2);
        } else {
          g.fillStyle(0xa3c962, 1);
          g.fillCircle(cx - 2.5, cy, 1.8);
          g.fillCircle(cx + 2.5, cy - 2, 1.8);
        }
      } else if (stage === 3) {
        g.fillStyle(color, 1);
        g.fillEllipse(cx, cy + 1, 17, 13);
        g.lineStyle(1.4, 0xc2410c, 1);
        g.lineBetween(cx - 3.5, cy - 4.5, cx - 3.5, cy + 6);
        g.lineBetween(cx + 3.5, cy - 4.5, cx + 3.5, cy + 6);
        g.lineStyle(2, 0x16a34a, 1);
        g.lineBetween(cx, cy - 5.5, cx + 2, cy - 8.5);
      } else {
        g.fillStyle(0x65a30d, 1);
        g.fillCircle(cx, cy, 4.5);
        g.lineStyle(1.8, 0x16a34a, 1);
        g.lineBetween(cx - 6, cy + 5, cx + 6, cy + 5);
      }
      if (stage === 3) {
        g.lineStyle(2, 0xf59e0b, 0.55);
        g.strokeRoundedRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5, 5);
      }
    }

    if (stage >= 0 && stage < 3) {
      const growthPct = clamp(plot.growth / crop.growMs, 0, 1);
      const waterPct = clamp(plot.water / crop.waterMs, 0, 1);
      g.fillStyle(0xffffff, 0.55);
      g.fillRoundedRect(px + 5, py + 3, TILE - 10, 2.6, 1.3);
      g.fillStyle(0x22c55e, 1);
      if (growthPct > 0.02) g.fillRoundedRect(px + 5, py + 3, (TILE - 10) * growthPct, 2.6, 1.3);
      g.fillStyle(0xffffff, 0.55);
      g.fillRoundedRect(px + 5, py + TILE - 5.6, TILE - 10, 2.6, 1.3);
      g.fillStyle(plot.water <= 0 ? 0xef4444 : 0x38bdf8, 1);
      if (waterPct > 0.02) g.fillRoundedRect(px + 5, py + TILE - 5.6, (TILE - 10) * waterPct, 2.6, 1.3);
      if (plot.water <= 0) {
        g.lineStyle(2, 0xef4444, 0.6);
        g.strokeRoundedRect(px + 2, py + 2, TILE - 4, TILE - 4, 5);
      }
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics): void {
    const player = this.session.state.player;
    const px = this.disp.x * TILE;
    const py = this.disp.y * TILE;
    g.fillStyle(0x000000, 0.12);
    g.fillEllipse(px, py + 10, 16, 6.8);
    g.fillStyle(0xfbfbf7, 1);
    g.fillRoundedRect(px - 6.5, py - 4, 13, 15, 5);
    g.fillStyle(0xf2c9a0, 1);
    g.fillCircle(px, py - 8, 6);
    g.fillStyle(PLAYER_COLOR, 1);
    g.slice(px, py - 9.5, 6.2, Math.PI, 0, false);
    g.fillPath();
    g.fillEllipse(px + player.dir[0] * 4, py - 9 + player.dir[1] * 2.5, 10, 4.4);
  }

  /* -------------------------------- effects -------------------------------- */

  private spawnPuff(x: number, y: number, color: number): void {
    for (let i = 0; i < 6; i += 1) {
      const angle = this.visualRng() * Math.PI * 2;
      const speed = 0.6 + this.visualRng() * 1.2;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 0.6,
        life: 450,
        max: 450,
        color,
        r: 0.05 + this.visualRng() * 0.05,
      });
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i -= 1) {
      const particle = this.particles[i];
      if (!particle) continue;
      particle.life -= dt;
      particle.x += (particle.vx * dt) / 1000;
      particle.y += (particle.vy * dt) / 1000;
      if (particle.life <= 0) this.particles.splice(i, 1);
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    const label = this.add
      .text(x * TILE, y * TILE, text, {
        fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
        color,
        stroke: "#ffffff",
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(4);
    this.tweens.add({
      targets: label,
      y: label.y - 26,
      alpha: 0,
      duration: 900,
      ease: "Power2",
      onComplete: () => label.destroy(),
    });
  }

  private toast(text: string, ms = 1900, color = INK): void {
    this.toastTween?.remove();
    this.toastTween = null;
    this.toastText.setText(text).setColor(color).setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: this.toastText,
      alpha: 0,
      delay: ms,
      duration: 240,
    });
  }

  private updateDisp(dt: number): void {
    const target = this.session.state.player;
    const disp = this.disp;
    if (!disp.init) {
      disp.x = target.x;
      disp.y = target.y;
      disp.init = true;
      return;
    }
    const distance = Math.hypot(target.x - disp.x, target.y - disp.y);
    if (distance > 3) {
      disp.x = target.x;
      disp.y = target.y;
      return;
    }
    const k = 1 - Math.exp((-18 * dt) / 1000);
    disp.x += (target.x - disp.x) * k;
    disp.y += (target.y - disp.y) * k;
  }

  /* -------------------------------- camera -------------------------------- */

  private syncCamera(dtMs: number, snap = false): void {
    const viewW = this.scale.width;
    const viewH = this.scale.height;
    const worldW = WORLD_W * TILE;
    const worldH = WORLD_H * TILE;
    const px = this.disp.x * TILE;
    const py = this.disp.y * TILE;
    const targetX = worldW <= viewW ? (worldW - viewW) / 2 : clamp(px - viewW / 2, 0, worldW - viewW);
    const targetY = worldH <= viewH ? (worldH - viewH) / 2 : clamp(py - viewH / 2, 0, worldH - viewH);
    const cam = this.cameras.main;
    if (snap || !this.camInit) {
      cam.scrollX = targetX;
      cam.scrollY = targetY;
      this.camInit = true;
      return;
    }
    const k = 1 - Math.exp((-10 * dtMs) / 1000);
    cam.scrollX += (targetX - cam.scrollX) * k;
    cam.scrollY += (targetY - cam.scrollY) * k;
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("gameout", this.onPointerLeave, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("TAB,SPACE,UP,DOWN,LEFT,RIGHT");
  }

  private guardInput(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.state.result !== null;
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.guardInput()) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(world.x / TILE);
    const ty = Math.floor(world.y / TILE);
    if (!inBounds(tx, ty)) return;
    this.useAt(tx, ty);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    const world = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
    const tx = Math.floor(world.x / TILE);
    const ty = Math.floor(world.y / TILE);
    this.hover = inBounds(tx, ty) ? [tx, ty] : null;
  }

  private onPointerLeave(): void {
    this.hover = null;
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "Enter" || event.code === "KeyN" || event.code === "Space") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    switch (event.code) {
      case "Space":
      case "KeyE":
        this.frontUse();
        break;
      case "Tab":
      case "KeyQ":
        this.session.cycleSeed();
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4": {
        const tool = TOOL_IDS[Number(event.code.slice(-1)) - 1];
        if (tool) this.session.setTool(tool);
        break;
      }
      case "KeyH":
        this.openHelp();
        break;
      case "KeyC":
        this.openCheats();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private moveInput(): MoveInput {
    let x = 0;
    let y = 0;
    if (this.cursors) {
      if (this.cursors.left.isDown) x -= 1;
      if (this.cursors.right.isDown) x += 1;
      if (this.cursors.up.isDown) y -= 1;
      if (this.cursors.down.isDown) y += 1;
    }
    if (this.keys.A?.isDown) x -= 1;
    if (this.keys.D?.isDown) x += 1;
    if (this.keys.W?.isDown) y -= 1;
    if (this.keys.S?.isDown) y += 1;
    if (this.shell.isControlDown(0, "left")) x -= 1;
    if (this.shell.isControlDown(0, "right")) x += 1;
    if (this.shell.isControlDown(0, "up")) y -= 1;
    if (this.shell.isControlDown(0, "down")) y += 1;
    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }
    return { x, y };
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "use")) this.frontUse();
    if (this.shell.consumePress(0, "tool")) this.session.nextTool();
    if (this.shell.consumePress(0, "seed")) this.session.cycleSeed();
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  private useAt(tx: number, ty: number): void {
    const result = this.session.useAt(tx, ty);
    if (!result.ok) {
      if (result.msg) this.toast(result.msg);
      return;
    }
    if (result.msg) this.toast(result.msg);
    this.spawnPuff(tx + 0.5, ty + 0.5, FX_COLORS[this.session.tool]);
    if (result.fx === "harvest") this.floatText(tx + 0.5, ty + 0.2, "+1", "#16a34a");
    if (result.sold) {
      const state = this.session.state;
      this.floatText(state.bin[0] + 0.5, state.bin[1] + 0.2, `+${result.sold}`, "#b45309");
    }
    this.updateHud();
  }

  private frontUse(): void {
    if (this.guardInput()) return;
    const [tx, ty] = frontTile(this.session.state);
    this.useAt(tx, ty);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const inv = state.player.inv;
    const values: Record<string, string> = {
      level: this.session.endless
        ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}`
        : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
      coins: String(state.player.money),
      time: String(Math.max(0, Math.ceil(state.remain / 1000))),
      water: state.cheats.water ? "\u221e" : `${state.player.can}/${state.canMax}`,
      tool: `${TOOL_NAMES[this.session.tool]} \u00b7 ${CROPS[this.session.seed].name}`,
      target: String(state.target),
      bag: `${inv.carrot}/${inv.tomato}/${inv.pumpkin}`,
      best: this.session.best === null ? "\u2013" : `${this.session.best}s`,
    };
    const signature = Object.values(values).join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    for (const [key, value] of Object.entries(values)) this.shell.setChip(key, value);
  }

  private updateHint(): void {
    const text = this.session.hint();
    if (text === this.hintSignature) return;
    this.hintSignature = text;
    this.hintText.setText(text).setVisible(Boolean(text));
  }

  /* -------------------------------- result -------------------------------- */

  private handleResult(info: FarmResultInfo): void {
    this.updateHud();
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      if (this.session.state !== finished) return;
      this.shell.hideDialog("cheats");
      this.shell.hideDialog("help");
      const title = info.won
        ? info.cheated
          ? "Level complete (assisted)"
          : "Level complete!"
        : "Season over";
      const body = info.won
        ? `Reached ${info.target} coins in ${info.elapsedSec}s.` +
          (info.best !== null ? ` Best ${info.best}s.` : "") +
          (info.newBest ? " New best!" : "") +
          (info.cheated ? " Assisted run - best time not recorded." : "") +
          (info.endless ? "" : "")
        : `You collected ${info.money} of ${info.target} coins. Try another strategy.`;
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (info.won && !info.cheated) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else if (!info.won) {
        actions[0] = { label: "Retry", variant: "primary", onClick: () => this.restartLevel() };
      }
      this.shell.showDialog("result", { title, body, actions });
    });
  }
}
