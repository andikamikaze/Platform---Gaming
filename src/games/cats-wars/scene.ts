/*
 * Phaser view for Cats Wars. All rules, terrain, weapons and bot AI live in
 * logic.ts/session.ts; this file paints the destructible battlefield, cats,
 * projectiles and aim guide, and turns keyboard, pointer and touch-pad input
 * into session calls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  H,
  W,
  WEAPONS,
  WL,
  airSelected,
  clamp,
  previewTrajectory,
  solid,
  surfaceY,
  teamHp,
  windLabel,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CatsWarsSession, type CatsWarsResult } from "./session";

const HUD_INTERVAL_MS = 120;
const TERRAIN_TEXTURE = "cats-wars-terrain";

const COL = {
  sky: 0x0f172a,
  skyLow: 0x1e293b,
  water: 0x1d4ed8,
  waterLight: 0x60a5fa,
  rain: 0x93c5fd,
  snow: 0xe2e8f0,
  orange: 0xf97316,
  orangeDark: 0xea580c,
  teal: 0x0d9488,
  tealDark: 0x0f766e,
  ink: 0x0f172a,
  white: 0xf8fafc,
  green: 0x34d399,
  amber: 0xfbbf24,
  red: 0xf87171,
  shadow: 0x020617,
  aim: 0x818cf8,
  purple: 0xa855f7,
  brown: 0x92400e,
} as const;

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function hexToRgb(hex: string): Rgb {
  return {
    r: parseInt(hex.slice(1, 3), 16) || 0,
    g: parseInt(hex.slice(3, 5), 16) || 0,
    b: parseInt(hex.slice(5, 7), 16) || 0,
  };
}

function projectileColor(kind: string): number {
  if (kind === "fire") return COL.orange;
  if (kind === "bullet" || kind === "arrow") return COL.amber;
  if (kind === "rocket" || kind === "homing" || kind === "homing_power" || kind === "magic") return COL.orange;
  if (kind === "mine" || kind === "dynamite") return COL.red;
  if (kind === "missile" || kind === "napalm" || kind === "cattle" || kind === "donkey") return COL.red;
  if (kind === "burrito") return COL.brown;
  return COL.amber;
}

function projectileRadius(kind: string): number {
  if (kind === "fire") return 5;
  if (kind === "bullet" || kind === "arrow") return 2.5;
  if (kind === "donkey") return 12;
  if (kind === "rocket" || kind === "homing" || kind === "homing_power" || kind === "magic") return 5;
  return 6;
}

export interface CatsWarsSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CatsWarsScene extends Phaser.Scene {
  readonly session: CatsWarsSession;

  private readonly shell: GameShell;
  private readonly hooks: CatsWarsSceneHooks;

  private world: Phaser.GameObjects.Container | null = null;
  private terrainImage: Phaser.GameObjects.Image | null = null;
  private waterG: Phaser.GameObjects.Graphics | null = null;
  private weatherG: Phaser.GameObjects.Graphics | null = null;
  private catG: Phaser.GameObjects.Graphics | null = null;
  private walkerG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private projG: Phaser.GameObjects.Graphics | null = null;
  private aimG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private windText: Phaser.GameObjects.Text | null = null;

  private terrainTexture: Phaser.Textures.CanvasTexture | null = null;
  private terrainData: ImageData | null = null;
  private paintedRevision = -1;
  private paintedSeed = -1;

  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };
  private padVisible = false;
  private padFire = false;
  private heldCodes = new Set<string>();
  private pointerCharging = false;
  private clockMs = 0;
  private hudAccumulator = 0;
  private lastEventSeq = 0;
  private fx: Array<{ kind: string; x: number; y: number; radius: number; born: number }> = [];

  constructor(shell: GameShell, hooks: CatsWarsSceneHooks) {
    super("cats-wars");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CatsWarsSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.queueResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.sky);
    const world = this.add.container(0, 0);
    this.world = world;

    this.terrainTexture = this.ensureTerrainTexture();
    if (this.terrainTexture) {
      this.terrainImage = this.add.image(0, 0, TERRAIN_TEXTURE).setOrigin(0);
      world.add(this.terrainImage);
    }

    this.waterG = this.add.graphics();
    this.weatherG = this.add.graphics();
    this.catG = this.add.graphics();
    this.walkerG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.projG = this.add.graphics();
    this.aimG = this.add.graphics();
    world.add([this.waterG, this.weatherG, this.catG, this.walkerG, this.fxG, this.projG, this.aimG]);

    const textStyle = {
      fontFamily: "monospace",
      fontSize: "16px",
      fontStyle: "bold",
      color: "#f8fafc",
      stroke: "#0f172a",
      strokeThickness: 4,
    } as const;
    this.bannerText = this.add.text(W / 2, 18, "", textStyle).setOrigin(0.5, 0);
    this.windText = this.add
      .text(W - 12, 18, "", { ...textStyle, fontSize: "13px", color: "#fbbf24" })
      .setOrigin(1, 0);
    world.add([this.bannerText, this.windText]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.layout();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const frozen = this.frozen();
    if (!frozen) {
      this.session.advance(delta);
      this.syncKeys();
      this.pollPad();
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

  refreshHud(): void {
    this.updateHud();
  }

  private resetView(): void {
    this.heldCodes.clear();
    this.pointerCharging = false;
    this.padFire = false;
    this.paintedRevision = -1;
    this.paintedSeed = -1;
    this.lastEventSeq = this.session.state.eventSeq;
    this.fx = [];
    this.render();
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.metrics.originX) / this.metrics.scale,
      y: (pointer.y - this.metrics.originY) / this.metrics.scale,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const point = this.toWorld(pointer);
    if (point.y < 0 || point.y > H) return;
    const state = this.session.state;
    if (state.cheats.tp) {
      const y = solid(state.terrain, point.x, point.y) ? surfaceY(state.terrain, point.x) : point.y;
      this.session.teleportTo(point.x, y);
      return;
    }
    if (airSelected(state)) {
      this.session.setAirX(point.x);
      return;
    }
    this.pointerCharging = true;
    this.session.startCharge();
  }

  private handlePointerUp(): void {
    if (!this.pointerCharging) return;
    this.pointerCharging = false;
    if (this.frozen()) {
      this.session.cancelCharge();
      return;
    }
    this.session.releaseCharge();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const state = this.session.state;
    if (state.phase !== "aim" || airSelected(state)) return;
    const cat = state.cats[state.cur];
    if (!cat) return;
    const point = this.toWorld(pointer);
    const dx = point.x - cat.x;
    const dy = cat.y - 8 - point.y;
    const angle = clamp((Math.atan2(dy, Math.abs(dx)) * 180) / Math.PI, -60, 85);
    this.session.setAim(dx >= 0 ? 1 : -1, angle);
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
      this.nextLevel();
      return;
    }
    if (event.code === "Tab") {
      event.preventDefault();
      this.openWeapons();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      if (!event.repeat) this.session.startCharge();
      return;
    }
    if (event.code === "Enter") {
      event.preventDefault();
      if (!event.repeat) this.session.jump();
      return;
    }
    if (event.code === "KeyQ") {
      this.session.cycleWeapon(-1);
      return;
    }
    if (event.code === "KeyE") {
      this.session.cycleWeapon(1);
      return;
    }
    const digit = /^Digit(\d)$/.exec(event.code);
    if (digit) {
      const value = Number(digit[1]);
      this.session.setWeapon(value === 0 ? 9 : value - 1);
      return;
    }

    if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"].includes(event.code)) {
      event.preventDefault();
      this.heldCodes.add(event.code);
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "Space" && !this.frozen()) this.session.releaseCharge();
    this.heldCodes.delete(event.code);
  }

  private syncKeys(): void {
    const held = this.heldCodes;
    const pad = (control: string): boolean => this.shell.isControlDown(0, control);
    const axis = (...codes: string[]): number => (codes.some((code) => held.has(code)) ? 1 : 0);
    this.session.setKeys({
      l: axis("ArrowLeft", "KeyA") || pad("left") ? 1 : 0,
      r: axis("ArrowRight", "KeyD") || pad("right") ? 1 : 0,
      u: axis("ArrowUp", "KeyW") || pad("up") ? 1 : 0,
      d: axis("ArrowDown", "KeyS") || pad("down") ? 1 : 0,
    });
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "jump")) this.session.jump();
    if (this.shell.consumePress(0, "weapons")) this.openWeapons();
    const fire = this.shell.isControlDown(0, "fire");
    if (fire && !this.padFire) this.session.startCharge();
    if (!fire && this.padFire) this.session.releaseCharge();
    this.padFire = fire;
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private toggleHelp(): void {
    this.resetCharge();
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    this.resetCharge();
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private resetCharge(): void {
    this.session.cancelCharge();
    this.pointerCharging = false;
    this.padFire = false;
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "result", "levels", "weapons"]) this.shell.hideDialog(name);
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(100, height - margin * 2 - padReserve);
    const scale = Math.max(0.1, Math.min(availableW / W, availableH / H));
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: margin + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* ------------------------------ rendering ------------------------------ */

  private render(): void {
    if (!this.world) return;
    const state = this.session.state;
    if (this.paintedSeed !== state.seed || this.paintedRevision !== state.terrainRevision) {
      this.paintedSeed = state.seed;
      this.paintedRevision = state.terrainRevision;
      this.paintTerrain();
    }
    this.drawWater();
    this.drawWeather();
    this.drawCats();
    this.drawWalkers();
    this.collectEvents();
    this.drawEffects();
    this.drawProjectiles();
    this.drawAim();
    this.drawText();
  }

  private ensureTerrainTexture(): Phaser.Textures.CanvasTexture | null {
    const key = TERRAIN_TEXTURE;
    if (this.textures.exists(key)) {
      const existing = this.textures.get(key);
      if (existing instanceof Phaser.Textures.CanvasTexture) return existing;
    }
    return this.textures.createCanvas(key, W, H);
  }

  private paintTerrain(): void {
    const texture = this.terrainTexture;
    if (!texture) return;
    const ctx = texture.getContext();
    if (!this.terrainData) this.terrainData = ctx.createImageData(W, H);
    const image = this.terrainData;
    const data = image.data;
    const state = this.session.state;
    const mask = state.terrain.mask;
    const theme = state.terrain.theme;
    const top = hexToRgb(theme.top);
    const mid = hexToRgb(theme.mid);
    const deep = hexToRgb(theme.deep);

    for (let x = 0; x < W; x += 1) {
      let surface = H;
      for (let y = 0; y < H; y += 1) {
        if (mask[y * W + x] === 1) {
          surface = y;
          break;
        }
      }
      for (let y = 0; y < H; y += 1) {
        const offset = (y * W + x) * 4;
        if (mask[y * W + x] !== 1) {
          data[offset + 3] = 0;
          continue;
        }
        const depth = y - surface;
        let r: number;
        let g: number;
        let b: number;
        if (depth < 3) {
          r = Math.min(255, top.r + 20);
          g = Math.min(255, top.g + 20);
          b = Math.min(255, top.b + 20);
        } else if (depth < 15) {
          const t = depth / 15;
          r = top.r + (mid.r - top.r) * t;
          g = top.g + (mid.g - top.g) * t;
          b = top.b + (mid.b - top.b) * t;
        } else if (depth < 40) {
          const t = (depth - 15) / 25;
          r = mid.r + (deep.r - mid.r) * t;
          g = mid.g + (deep.g - mid.g) * t;
          b = mid.b + (deep.b - mid.b) * t;
        } else {
          const shadow = Math.sin(depth * 0.1) * 10;
          r = Math.max(0, deep.r - 15 + shadow);
          g = Math.max(0, deep.g - 15 + shadow);
          b = Math.max(0, deep.b - 15 + shadow);
        }
        const noise = ((x * 7 + y * 13) % 5) - 2;
        data[offset] = clamp(r + noise, 0, 255);
        data[offset + 1] = clamp(g + noise, 0, 255);
        data[offset + 2] = clamp(b + noise, 0, 255);
        data[offset + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.refresh();
  }

  private drawWater(): void {
    const g = this.waterG;
    if (!g) return;
    g.clear();
    g.fillStyle(COL.water, 0.55);
    g.fillRect(0, WL, W, H - WL);
    g.lineStyle(2, COL.waterLight, 0.5);
    for (let x = 0; x < W; x += 24) {
      const y = WL + Math.sin((x + this.clockMs * 0.06) / 40) * 2;
      g.lineBetween(x, y, x + 12, y);
    }
  }

  private drawWeather(): void {
    const g = this.weatherG;
    if (!g) return;
    g.clear();
    const weather = this.session.state.weather;
    if (weather === "rain") {
      g.lineStyle(1, COL.rain, 0.35);
      for (let i = 0; i < 40; i += 1) {
        const x = (i * 37 + this.clockMs * 0.2) % W;
        const y = (i * 53 + this.clockMs * 0.4) % WL;
        g.lineBetween(x, y, x - 3, y + 10);
      }
    } else if (weather === "snow") {
      g.fillStyle(COL.snow, 0.6);
      for (let i = 0; i < 36; i += 1) {
        const x = (i * 43 + Math.sin(this.clockMs / 900 + i) * 20 + this.clockMs * 0.02) % W;
        const y = (i * 67 + this.clockMs * 0.03) % WL;
        g.fillCircle(x, y, 2);
      }
    }
  }

  private drawCats(): void {
    const g = this.catG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    state.cats.forEach((cat, index) => {
      if (!cat.alive) return;
      const color = cat.team === 0 ? COL.orange : COL.teal;
      const shade = cat.team === 0 ? COL.orangeDark : COL.tealDark;
      g.fillStyle(COL.shadow, 0.25);
      g.fillEllipse(cat.x, cat.y, 22, 6);
      g.fillStyle(color, 1);
      g.fillEllipse(cat.x, cat.y - 9, 16, 20);
      g.fillCircle(cat.x + cat.dir * 2, cat.y - 20, 7);
      g.fillTriangle(cat.x - 1 + cat.dir * 2, cat.y - 25, cat.x - 6 + cat.dir * 2, cat.y - 33, cat.x + 2 + cat.dir * 2, cat.y - 27);
      g.fillTriangle(cat.x + 3 + cat.dir * 2, cat.y - 25, cat.x + 8 + cat.dir * 2, cat.y - 32, cat.x + 9 + cat.dir * 2, cat.y - 24);
      g.fillStyle(COL.ink, 1);
      g.fillCircle(cat.x - 2 + cat.dir * 2, cat.y - 21, 1.4);
      g.fillCircle(cat.x + 4 + cat.dir * 2, cat.y - 21, 1.4);
      g.lineStyle(3, shade, 1);
      g.beginPath();
      g.moveTo(cat.x - cat.dir * 7, cat.y - 8);
      g.lineTo(cat.x - cat.dir * 14, cat.y - 15);
      g.strokePath();
      const ratio = clamp(cat.hp / (cat.maxHp || 100), 0, 1);
      g.fillStyle(COL.ink, 0.7);
      g.fillRect(cat.x - 14, cat.y - 42, 28, 4);
      g.fillStyle(ratio > 0.5 ? COL.green : ratio > 0.25 ? COL.amber : COL.red, 1);
      g.fillRect(cat.x - 14, cat.y - 42, 28 * ratio, 4);
      if (index === state.cur && state.phase !== "over") {
        const bob = Math.sin(this.clockMs / 180) * 2;
        g.fillStyle(COL.white, 1);
        g.fillTriangle(cat.x - 5, cat.y - 52 + bob, cat.x + 5, cat.y - 52 + bob, cat.x, cat.y - 45 + bob);
      }
    });
  }

  private drawWalkers(): void {
    const g = this.walkerG;
    if (!g) return;
    g.clear();
    for (const walker of this.session.state.walkers) {
      if (walker.type === "mine_placed") {
        g.fillStyle(walker.armed ? COL.red : COL.amber, 1);
        g.fillCircle(walker.x, walker.y, 5);
        g.fillStyle(COL.ink, 1);
        g.fillCircle(walker.x, walker.y, 2);
        continue;
      }
      if (walker.type === "cow") {
        g.fillStyle(COL.brown, 1);
        g.fillEllipse(walker.x, walker.y - 4, 16, 10);
        g.fillStyle(COL.white, 1);
        g.fillCircle(walker.x + walker.dir * 6, walker.y - 8, 4);
        continue;
      }
      if (walker.type === "mole") {
        g.fillStyle(COL.brown, 1);
        g.fillCircle(walker.x, walker.y - 3, 5);
        continue;
      }
      if (walker.type === "skunk") {
        g.fillStyle(COL.ink, 1);
        g.fillEllipse(walker.x, walker.y - 4, 14, 8);
        g.fillStyle(COL.white, 1);
        g.fillRect(walker.x - 2, walker.y - 10, 4, 8);
        continue;
      }
      const color = walker.type === "granny" ? COL.purple : walker.type === "salvation" ? COL.amber : COL.white;
      g.fillStyle(color, 1);
      g.fillEllipse(walker.x, walker.y - 4, 14, 9);
      g.fillCircle(walker.x + walker.dir * 5, walker.y - 9, 4);
    }
  }

  private collectEvents(): void {
    for (const event of this.session.state.events) {
      if (event.seq <= this.lastEventSeq) continue;
      this.lastEventSeq = event.seq;
      this.fx.push({ kind: event.kind, x: event.x, y: event.y, radius: event.radius ?? 12, born: this.clockMs });
    }
    if (this.fx.length > 24) this.fx.splice(0, this.fx.length - 24);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    for (const effect of this.fx) {
      const age = (this.clockMs - effect.born) / 500;
      if (age >= 1) continue;
      const alpha = 1 - age;
      if (effect.kind === "boom") {
        g.lineStyle(3, COL.amber, alpha);
        g.strokeCircle(effect.x, effect.y, effect.radius * (0.4 + age * 1.4));
        g.fillStyle(COL.orange, alpha * 0.4);
        g.fillCircle(effect.x, effect.y, Math.max(1, effect.radius * 0.5 * alpha));
      } else if (effect.kind === "splash") {
        g.lineStyle(2, COL.waterLight, alpha);
        g.strokeCircle(effect.x, effect.y, 8 + age * 20);
      } else if (effect.kind === "hit") {
        g.fillStyle(COL.red, alpha);
        g.fillCircle(effect.x, effect.y, 4 + age * 8);
      } else if (effect.kind === "pick") {
        g.fillStyle(COL.green, alpha);
        g.fillCircle(effect.x, effect.y, 5 + age * 10);
      } else {
        g.fillStyle(COL.white, alpha);
        g.fillCircle(effect.x, effect.y, 3 + age * 6);
      }
    }
    this.fx = this.fx.filter((effect) => this.clockMs - effect.born < 500);
  }

  private drawProjectiles(): void {    const g = this.projG;
    if (!g) return;
    g.clear();
    for (const projectile of this.session.state.projs) {
      const color = projectileColor(projectile.kind);
      const radius = projectileRadius(projectile.kind);
      if (projectile.kind === "fire") {
        g.fillStyle(color, 0.5);
        g.fillCircle(projectile.x, projectile.y, radius * 1.6);
      }
      g.fillStyle(color, 1);
      g.fillCircle(projectile.x, projectile.y, radius);
      g.fillStyle(COL.white, 0.7);
      g.fillCircle(projectile.x - radius * 0.3, projectile.y - radius * 0.3, Math.max(1, radius * 0.35));
    }
  }

  private drawAim(): void {
    const g = this.aimG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    if (state.phase !== "aim") return;
    const cat = state.cats[state.cur];
    if (!cat) return;

    if (airSelected(state)) {
      g.lineStyle(1, COL.white, 0.3);
      g.lineBetween(state.airX, 0, state.airX, WL);
      g.lineStyle(2, COL.amber, 0.9);
      g.strokeCircle(state.airX, WL / 2, 12);
      g.lineBetween(state.airX - 18, WL / 2, state.airX + 18, WL / 2);
      g.lineBetween(state.airX, WL / 2 - 18, state.airX, WL / 2 + 18);
      return;
    }

    const points = previewTrajectory(state, 64);
    points.forEach((point, index) => {
      g.fillStyle(COL.aim, Math.max(0.15, 0.85 - index * 0.012));
      g.fillCircle(point.x, point.y, Math.max(1, 3 - index * 0.03));
    });

    const fraction = state.power / 100;
    g.fillStyle(COL.ink, 0.8);
    g.fillRoundedRect(cat.x - 50, cat.y - 60, 100, 10, 5);
    g.fillStyle(fraction > 0.75 ? COL.red : fraction > 0.45 ? COL.amber : COL.green, 1);
    g.fillRoundedRect(cat.x - 48, cat.y - 58, 96 * fraction, 6, 3);
  }

  private drawText(): void {
    const state = this.session.state;
    this.bannerText?.setText(state.banner).setVisible(state.bannerTime > 0);
    this.windText?.setText(`WIND ${windLabel(state.wind)}`);
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const weapon = WEAPONS[state.weapon];
    this.shell.setChip("level", session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("hp", `${teamHp(state, 0)} / ${teamHp(state, 1)}`);
    this.shell.setChip("alive", `${state.cats.filter((cat) => cat.team === 0 && cat.alive).length} / ${state.cats.filter((cat) => cat.team === 1 && cat.alive).length}`);
    this.shell.setChip("time", state.phase === "aim" ? String(Math.ceil(state.timer)) : "\u00b7");
    this.shell.setChip("wind", windLabel(state.wind));
    this.shell.setChip("weapon", weapon ? `${weapon.icon} ${weapon.name}` : "-");
    this.shell.setChip(
      "mission",
      state.mission ? `${state.mission.name} \u00b7 ${Math.max(1, state.mission.turnsLeft + 1)}` : "Endless",
    );
    this.shell.setChip("best", String(session.bestLevel));
  }

  /* ------------------------------- dialogs ------------------------------- */

  private openWeapons(): void {
    this.resetCharge();
    const state = this.session.state;
    const team = state.turnTeam;
    const grid = h("div", { class: "shell-cheats" });
    WEAPONS.forEach((weapon, index) => {
      const ammo = state.ammo[team === 0 ? 0 : 1][index] ?? 0;
      const button = h(
        "button",
        { class: "shell-button", type: "button" },
        `${weapon.icon} ${weapon.name} ${ammo < 0 ? "\u221e" : `\u00d7${ammo}`}`,
      );
      button.addEventListener("click", () => {
        this.session.setWeapon(index);
        this.shell.hideDialog("weapons");
        this.updateHud();
      });
      grid.append(button);
    });
    this.shell.showDialog("weapons", {
      title: `Weapons \u00b7 line ${WEAPONS[state.weapon]?.line ?? 1}`,
      wide: true,
      body: grid,
      actions: [{ label: "Close" }],
    });
  }

  private queueResult(result: CatsWarsResult): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.state.phase === "over") this.showResult(result);
    });
  }

  private showResult(result: CatsWarsResult): void {
    this.closeDialogs();
    const lines: string[] = [
      `${result.endless ? `Endless ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`} \u00b7 ${result.name}`,
      result.reason,
    ];
    if (result.won) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
    } else {
      lines.push(`Turns left ${result.turnsLeft}. Retry the same level.`);
    }

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.won ? "Level clear!" : "Defeat",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
