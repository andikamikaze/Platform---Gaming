/*
 * Phaser view for Clash Smash. All rules and the arena simulation live in
 * logic.ts/session.ts; this file draws the arena, obstacles, enemies, hero,
 * aim guide and effects in the shared pixel-art style, and turns pointer,
 * keyboard and touch-pad input into slingshot dashes.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { H, TAU, W, type ObstacleState, type RunState, clamp, lerp } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { ClashSmashOnline } from "./online";
import { type ClashResult, ClashSession, hintLine } from "./session";

const HUD_INTERVAL_MS = 120;
const C = cartridge("clash-smash");

/** Scene-local prop colours; the cartridge covers the game's identity. */
const ART = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  meadow: C.field,
  meadowDeep: C.fieldDeep,
  grass: VGA.olive,
  gateClosed: VGA.gray,
  gateClosedLight: VGA.silver,
  gateClosedDark: MIX.deepGray,
  gateOpen: C.accent,
  gateOpenLight: VGA.white,
  gateOpenDark: VGA.olive,
  gateSlotClosed: MIX.deepGray,
  gateSlotOpen: MIX.deepOlive,
  bush: VGA.green,
  bushLight: VGA.lime,
  bushDark: MIX.deepGreen,
  wall: MIX.deepGreen,
  wallLight: VGA.green,
  wallDark: VGA.black,
  block: MIX.brown,
  blockLight: VGA.olive,
  blockDark: MIX.deepMaroon,
  blockPip: VGA.yellow,
  heroLight: VGA.white,
  trailFar: MIX.deepTeal,
  trailMid: VGA.teal,
  trailNear: VGA.cyan,
  aim: VGA.yellow,
  hp: C.reward,
  web: VGA.silver,
} as const;

/** Two-frame bee bitmap: wings up, then wings out. */
const BEE_WINGS_UP = [
  "....WW...WW....",
  "...WWWW.WWWW...",
  "....WW...WW....",
  "......YYY......",
  ".....YYYYY.....",
  "....YYYYYYY....",
  "...YYKKKKKYY...",
  "....YYYYYYY....",
  ".....YKYKY.....",
  "......YYY......",
  ".......K.......",
] as const;

const BEE_WINGS_DOWN = [
  "...............",
  "..WWW.....WWW..",
  ".WWWW.....WWWW.",
  "......YYY......",
  ".....YYYYY.....",
  "....YYYYYYY....",
  "...YYKKKKKYY...",
  "....YYYYYYY....",
  ".....YKYKY.....",
  "......YYY......",
  ".......K.......",
] as const;

const BEE_PALETTE: Record<string, number> = { Y: C.accent, K: VGA.black, W: VGA.white };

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
  private fieldG: Phaser.GameObjects.Graphics | null = null;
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
    this.cameras.main.setBackgroundColor(VGA.black);
    this.bgG = this.add.graphics();
    this.fieldG = this.add.graphics();
    this.entityG = this.add.graphics();
    this.fxG = this.add.graphics();

    this.gateText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5, 0.5);
    this.bossText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.magenta), { bold: true }))
      .setOrigin(0.5, 1)
      .setVisible(false);
    this.hintText = this.add
      .text(8, 0, "", pixelTextStyle(12, hex(VGA.lime)))
      .setOrigin(0, 1);
    this.bannerText = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    for (let i = 0; i < FLOATER_POOL; i += 1) {
      this.floaterTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
          .setOrigin(0.5, 1)
          .setAlpha(0),
      );
    }

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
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

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    if (this.online) return;
    this.closeDialogs();
    if (!this.session.cheatGoTo(index)) return;
    this.aim = null;
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.showBanner(`Level ${this.session.levelIndex}: ${this.session.level.name}`, 1600);
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = this.online !== null;
    return {
      level: session.levelIndex,
      hint: online
        ? "Cheats are disabled in online rooms."
        : `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.online) return;
    this.closeDialogs();
    this.aim = null;
    this.session.newGame();
    this.lastWave = this.session.run.waveIndex;
    this.lastGateOpen = this.session.run.gateOpen;
    this.lastPhase = this.session.run.phase;
    this.showBanner(`Level 1: ${this.session.level.name}`, 1800);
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
    this.input.on("pointercancel", this.handlePointerCancel, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private teardown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.off("pointerdown", this.handlePointerDown, this);
    this.input.off("pointermove", this.handlePointerMove, this);
    this.input.off("pointerup", this.handlePointerUp, this);
    this.input.off("pointerupoutside", this.handlePointerUp, this);
    this.input.off("pointercancel", this.handlePointerCancel, this);
    this.input.keyboard?.off("keydown", this.handleKeyDown, this);
    window.removeEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.aim = null;
  };

  private readonly handlePointerCancel = (): void => {
    // Touch gestures can be cancelled by the browser; never keep a stale aim.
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
      case "Space":
        event.preventDefault();
        if (!this.online && !this.shell.isPaused() && !this.shell.isDialogOpen()) {
          this.session.shockwave();
        }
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
    if (this.shell.consumePress(0, "ability") && !frozen && !this.online) this.session.shockwave();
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
    this.drawField();
  }

  private px(x: number): number {
    return Math.round(this.projection.cx + (x - W / 2) * this.projection.s);
  }

  private py(y: number): number {
    return Math.round(this.projection.cy + (y - H / 2) * this.projection.s);
  }

  private screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const p = this.projection;
    return { x: W / 2 + (sx - p.cx) / p.s, y: H / 2 + (sy - p.cy) / p.s };
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    const run = this.session.run;
    this.drawArena();
    this.entityG?.clear();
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
    const x0 = this.px(0);
    const y0 = this.py(0);
    const w = Math.round(W * this.projection.s);
    const hh = Math.round(H * this.projection.s);

    g.fillStyle(VGA.black, 1);
    g.fillRect(0, 0, this.scale.width, this.scale.height);

    // Raised silver frame around a sunken playfield well.
    bevelRect(g, x0 - 8, y0 - 8, w + 16, hh + 16, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 4,
    });
    bevelRect(g, x0, y0, w, hh, {
      raised: false,
      fill: VGA.black,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
  }

  /** Dithered meadow: cached per layout, it only changes when the arena does. */
  private drawField(): void {
    const g = this.fieldG;
    if (!g) return;
    g.clear();
    const x = this.px(0) + 2;
    const y = this.py(0) + 2;
    const w = Math.round(W * this.projection.s) - 4;
    const hh = Math.round(H * this.projection.s) - 4;
    if (w <= 0 || hh <= 0) return;

    // Stepped shading: sparse dither up top, a denser band toward the bottom.
    const split = y + Math.round(hh * 0.72);
    ditherFill(g, x, y, w, split - y, ART.meadow, ART.meadowDeep, DITHER.check25, 4);
    ditherFill(g, x, split, w, y + hh - split, ART.meadow, ART.meadowDeep, DITHER.check50, 4);

    // Grid marks from the old arena, now grass tufts on the 80px lattice.
    for (let gy = 80; gy < H; gy += 80) {
      for (let gx = 80; gx < W; gx += 80) {
        const tx = this.px(gx);
        const ty = this.py(gy);
        pixelRect(g, tx - 1, ty, 3, 2, ART.grass);
        pixelRect(g, tx, ty - 2, 2, 5, ART.grass);
      }
    }
  }

  private drawGate(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    if (!run.level.gate) {
      this.gateText?.setVisible(false);
      return;
    }

    const open = run.gateOpen;
    const gate = run.gate;
    const s = this.projection.s;
    const cx = this.px(gate.x);
    const bottom = this.py(gate.y + gate.h / 2);
    const dw = Math.max(26, Math.round(60 * s));
    const dh = Math.max(30, Math.round(78 * s));
    const dx = cx - Math.floor(dw / 2);
    const dy = bottom - dh;

    // Door frame with a hard offset shadow.
    hardShadow(g, dx - 4, dy - 4, dw + 8, dh + 8, 2);
    bevelRect(g, dx - 4, dy - 4, dw + 8, dh + 8, {
      fill: ART.frame,
      light: ART.frameLight,
      dark: ART.frameDark,
      thickness: 2,
    });
    bevelRect(g, dx, dy, dw, dh, {
      raised: false,
      fill: open ? ART.gateSlotOpen : ART.gateSlotClosed,
      light: open ? ART.gateOpenLight : ART.gateClosedLight,
      dark: open ? ART.gateOpenDark : ART.gateClosedDark,
      thickness: 2,
    });

    const innerX = dx + 4;
    const innerY = dy + 4;
    const innerW = dw - 8;
    const innerH = dh - 8;

    if (open) {
      // Bright opening with an up chevron: this is the exit now.
      pixelRect(g, innerX, innerY, innerW, innerH, ART.gateOpen);
      const ax = cx;
      const ay = innerY + Math.floor(innerH / 2) + 2;
      const size = Math.max(4, Math.round(innerW * 0.22));
      pixelLine(g, ax - size, ay, ax, ay - size, VGA.white, 2);
      pixelLine(g, ax, ay - size, ax + size, ay, VGA.white, 2);
      pixelRect(g, ax - 1, ay - 1, 3, Math.max(3, size), VGA.white);
    } else {
      // Closed door leaf: planks, handle and a padlock.
      pixelRect(g, innerX, innerY, innerW, innerH, ART.gateClosedDark);
      for (let by = innerY + 2; by < innerY + innerH - 2; by += 6) {
        pixelRect(g, innerX + 2, by, innerW - 4, 2, ART.gateClosed);
      }
      pixelRect(g, innerX + innerW - 6, innerY + Math.floor(innerH / 2), 3, 3, VGA.yellow);
      this.drawPadlock(g, cx, innerY + Math.floor(innerH / 2), Math.max(1, Math.round(s * 1.6)));
    }

    // Status light on the frame: red locked, green open.
    pixelRect(g, cx - 3, dy - 7, 6, 4, open ? VGA.lime : VGA.red);
    pixelRect(g, cx - 2, dy - 6, 4, 2, open ? VGA.white : VGA.silver);

    // Caption plate under the door.
    const labelY = dy + dh + 3;
    pixelRect(g, cx - 27, labelY, 54, 14, VGA.black);
    this.gateText
      ?.setText(open ? "OPEN" : "LOCKED")
      .setColor(open ? hex(VGA.lime) : hex(VGA.white))
      .setPosition(cx, labelY + 7)
      .setVisible(true);
  }

  /** 10x12 pixel padlock; `cell` keeps it on the integer grid. */
  private drawPadlock(g: Phaser.GameObjects.Graphics, cx: number, cy: number, cell: number): void {
    const x = cx - 5 * cell;
    const y = cy - 4 * cell;
    // Shackle.
    pixelRect(g, x + 2 * cell, y, 6 * cell, cell, VGA.black);
    pixelRect(g, x + 2 * cell, y + cell, cell, 3 * cell, VGA.black);
    pixelRect(g, x + 7 * cell, y + cell, cell, 3 * cell, VGA.black);
    // Body.
    pixelRect(g, x, y + 4 * cell, 10 * cell, 7 * cell, VGA.yellow);
    pixelRect(g, x, y + 4 * cell, 10 * cell, cell, VGA.white);
    pixelRect(g, x, y + 10 * cell, 10 * cell, cell, ART.gateClosedDark);
    // Keyhole.
    pixelRect(g, x + 4 * cell, y + 6 * cell, 2 * cell, 3 * cell, VGA.black);
  }

  private drawObstacles(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const p = this.projection;
    for (const obstacle of run.obstacles) {
      if (obstacle.dead) continue;
      const x = this.px(obstacle.x);
      const y = this.py(obstacle.y);
      if (obstacle.type === "bush") {
        this.drawBush(g, x, y, Math.max(2, Math.round(obstacle.r * p.s)));
      } else if (obstacle.type === "wall") {
        this.drawWall(g, x, y, Math.max(2, Math.round(obstacle.w * p.s)), Math.max(2, Math.round(obstacle.h * p.s)));
      } else if (obstacle.type === "bumper") {
        this.drawBumper(g, x, y, Math.max(4, Math.round(obstacle.w * p.s)), Math.max(4, Math.round(obstacle.h * p.s)));
      } else {
        this.drawBlock(g, x, y, Math.max(2, Math.round(obstacle.w * p.s)), Math.max(2, Math.round(obstacle.h * p.s)), obstacle);
      }
    }
  }

  private drawBumper(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, hh: number): void {
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(hh / 2);
    hardShadow(g, left, top, w, hh, 2);
    bevelRect(g, left, top, w, hh, {
      fill: VGA.cyan,
      light: VGA.white,
      dark: VGA.navy,
      thickness: 2,
    });
    pixelRect(g, left + 3, top + 3, Math.max(1, w - 6), Math.max(1, hh - 6), VGA.navy);
    for (let i = 0; i + 1 < Math.floor(w / 8); i += 1) {
      pixelLine(g, left + 6 + i * 8, top + hh - 6, left + 10 + i * 8, top + 5, VGA.cyan, 2);
    }
  }

  private drawBush(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
    const ry = Math.max(2, Math.round(r * 0.8));
    pixelEllipse(g, x, y + 2, r, ry, ART.bushDark);
    pixelEllipse(g, x, y, Math.max(1, r - 2), Math.max(1, ry - 2), ART.bush);
    pixelEllipse(g, x - 2, y - 2, Math.max(1, Math.round(r * 0.5)), Math.max(1, Math.round(ry * 0.5)), ART.bushLight);
    pixelEllipseOutline(g, x, y, r, ry, VGA.black, 1);
  }

  private drawWall(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, hh: number): void {
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(hh / 2);
    bevelRect(g, left, top, w, hh, {
      fill: ART.wall,
      light: ART.wallLight,
      dark: ART.wallDark,
      thickness: 2,
    });
    for (let ty = top + 4; ty < top + hh - 3; ty += 8) {
      const offset = Math.floor((ty - top) / 8) % 2 === 0 ? 4 : 8;
      for (let tx = left + offset; tx < left + w - 3; tx += 8) {
        pixelRect(g, tx, ty, 3, 2, ART.wallDark);
      }
    }
  }

  private drawBlock(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    hh: number,
    obstacle: ObstacleState,
  ): void {
    const left = x - Math.floor(w / 2);
    const top = y - Math.floor(hh / 2);
    bevelRect(g, left, top, w, hh, {
      fill: ART.block,
      light: ART.blockLight,
      dark: ART.blockDark,
      thickness: 2,
    });
    pixelLine(g, left + 3, top + 3, left + w - 4, top + hh - 4, ART.blockDark, 2);
    pixelLine(g, left + w - 4, top + 3, left + 3, top + hh - 4, ART.blockDark, 2);
    const pip = 4;
    const hp = Math.max(0, Math.round(obstacle.hp));
    for (let i = 0; i < hp; i += 1) {
      pixelRect(g, Math.round(x - (hp * (pip + 2)) / 2 + i * (pip + 2)), top - 7, pip, pip, ART.blockPip);
    }
  }

  private drawEnemies(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const p = this.projection;
    let bossLabel = false;
    const wings = Math.floor(this.clockMs / 140) % 2 === 0 ? BEE_WINGS_UP : BEE_WINGS_DOWN;
    for (const enemy of run.enemies) {
      if (enemy.dead) continue;
      const x = this.px(enemy.x);
      const y = this.py(enemy.y);
      const r = Math.max(2, Math.round(enemy.r * p.s));

      // Flat pixel shadow under the sprite.
      pixelEllipse(g, x, y + r, Math.max(2, Math.round(r * 0.8)), Math.max(1, Math.round(r * 0.3)), MIX.deepGreen);

      if (enemy.type === "bee") {
        this.stamp(g, wings, BEE_PALETTE, x, y, Math.max(1, Math.round(r / 6)));
      } else if (enemy.type === "minion") {
        pixelEllipse(g, x, y, r, r, C.danger);
        pixelEllipse(g, x, y - Math.round(r * 0.18), Math.max(1, Math.round(r * 0.68)), Math.max(1, Math.round(r * 0.56)), MIX.deepPurple);
        const eye = Math.max(2, Math.round(r * 0.26));
        const eyeX = Math.max(1, Math.round(r * 0.45));
        pixelRect(g, x - eyeX - Math.floor(eye / 2), y - eye, eye, eye, VGA.white);
        pixelRect(g, x + eyeX - Math.floor(eye / 2), y - eye, eye, eye, VGA.white);
        pixelRect(g, x - eyeX, y - eye + 1, Math.max(1, eye - 2), Math.max(1, eye - 2), VGA.black);
        pixelRect(g, x + eyeX, y - eye + 1, Math.max(1, eye - 2), Math.max(1, eye - 2), VGA.black);
        pixelLine(g, x - 3, y + Math.round(r * 0.4), x + 3, y + Math.round(r * 0.4), VGA.black, 2);
      } else if (enemy.type === "dummy") {
        // Straw training dummy with a bullseye.
        pixelRect(g, x - 2, y - r, 4, r * 2, MIX.brown);
        pixelEllipse(g, x, y - Math.round(r * 0.3), r, Math.max(2, Math.round(r * 0.75)), VGA.olive);
        pixelEllipse(
          g,
          x,
          y - Math.round(r * 0.3),
          Math.max(1, Math.round(r * 0.6)),
          Math.max(1, Math.round(r * 0.45)),
          MIX.brownLight,
        );
        pixelRect(
          g,
          x - Math.round(r * 0.7),
          y - Math.round(r * 0.6),
          Math.max(2, Math.round(r * 1.4)),
          3,
          MIX.brown,
        );
        pixelRect(g, x - 3, y - Math.round(r * 0.5), 6, 6, VGA.red);
        pixelRect(g, x - 1, y - Math.round(r * 0.5) + 2, 2, 2, VGA.white);
      } else if (enemy.type === "tank") {
        // Armoured beetle: split shell, spots and a horn.
        pixelEllipse(g, x, y, r, Math.max(2, Math.round(r * 0.85)), MIX.brown);
        pixelEllipse(
          g,
          x,
          y - Math.round(r * 0.12),
          Math.max(1, Math.round(r * 0.7)),
          Math.max(1, Math.round(r * 0.55)),
          MIX.deepOlive,
        );
        pixelLine(g, x, y - r, x, y + r, VGA.black, 2);
        for (let i = -1; i <= 1; i += 1) {
          pixelRect(g, x + i * Math.max(2, Math.round(r * 0.45)) - 1, y - 2, 2, 2, VGA.black);
        }
        pixelLine(g, x, y - r, x - 4, y - r - 6, VGA.black, 2);
        pixelLine(g, x, y - r, x + 4, y - r - 6, VGA.black, 2);
      } else if (enemy.type === "spawner") {
        // Egg-laden queen with a crown.
        pixelEllipse(g, x, y, r, Math.max(2, Math.round(r * 0.9)), VGA.purple);
        pixelEllipse(
          g,
          x,
          y - Math.round(r * 0.1),
          Math.max(1, Math.round(r * 0.6)),
          Math.max(1, Math.round(r * 0.5)),
          MIX.deepPurple,
        );
        for (let i = 0; i < 3; i += 1) {
          pixelRect(g, x - 5 + i * 4, y + Math.round(r * 0.45), 3, 3, VGA.white);
        }
        pixelRect(g, x - 6, y - r - 5, 12, 3, VGA.yellow);
        for (const cx of [-6, -1, 4]) pixelRect(g, x + cx, y - r - 8, 2, 3, VGA.yellow);
      } else if (enemy.type === "skill") {
        // Wasp: striped body, wings and a stinger.
        pixelEllipse(g, x, y, r, Math.max(2, Math.round(r * 0.7)), VGA.red);
        for (let i = -1; i <= 1; i += 1) {
          pixelRect(
            g,
            x + i * Math.max(2, Math.round(r * 0.5)),
            y - Math.round(r * 0.6),
            3,
            Math.max(2, Math.round(r * 1.2)),
            VGA.black,
          );
        }
        pixelEllipse(
          g,
          x - Math.round(r * 0.4),
          y - Math.round(r * 0.8),
          Math.max(1, Math.round(r * 0.5)),
          Math.max(1, Math.round(r * 0.3)),
          MIX.silverLight,
        );
        pixelEllipse(
          g,
          x + Math.round(r * 0.4),
          y - Math.round(r * 0.8),
          Math.max(1, Math.round(r * 0.5)),
          Math.max(1, Math.round(r * 0.3)),
          MIX.silverLight,
        );
        pixelLine(g, x, y + Math.round(r * 0.6), x, y + r + 5, VGA.black, 2);
      } else {
        // Spider boss: legs first so the body sits on top.
        for (let i = 0; i < 4; i += 1) {
          const legY = y - Math.round(r * 0.4) + i * Math.round(r * 0.3);
          const reach = r + 8 + i * 3;
          pixelLine(g, x - Math.round(r * 0.3), y, x - reach, legY - 6, VGA.maroon, 2);
          pixelLine(g, x + Math.round(r * 0.3), y, x + reach, legY - 6, VGA.maroon, 2);
        }
        pixelEllipse(g, x, y, r, Math.max(2, Math.round(r * 0.85)), VGA.maroon);
        pixelEllipse(g, x, y - Math.round(r * 0.1), Math.max(1, Math.round(r * 0.7)), Math.max(1, Math.round(r * 0.6)), MIX.deepMaroon);
        const eye = Math.max(2, Math.round(r * 0.16));
        pixelRect(g, x - Math.round(r * 0.27), y - Math.round(r * 0.2), eye, eye, VGA.red);
        pixelRect(g, x + Math.round(r * 0.27) - eye, y - Math.round(r * 0.2), eye, eye, VGA.red);
        pixelLine(g, x - 4, y + Math.round(r * 0.5), x - 4, y + Math.round(r * 0.5) + 5, VGA.white, 2);
        pixelLine(g, x + 4, y + Math.round(r * 0.5), x + 4, y + Math.round(r * 0.5) + 5, VGA.white, 2);
        if (!bossLabel) {
          bossLabel = true;
          this.bossText
            ?.setVisible(true)
            .setText(`BOSS ${Math.ceil(Math.max(0, enemy.hp))}`)
            .setPosition(x, y - r - 10);
        }
      }

      // Segmented HP bar in a sunken track.
      const bw = Math.max(8, Math.round(enemy.r * 2.2 * p.s));
      const bh = 5;
      const bx = x - Math.floor(bw / 2);
      const by = y - r - 8;
      bevelRect(g, bx, by, bw, bh, {
        raised: false,
        fill: VGA.black,
        light: VGA.silver,
        dark: VGA.black,
        thickness: 1,
      });
      const ratio = clamp(enemy.hp / enemy.maxHp, 0, 1);
      const fillW = Math.max(0, Math.round((bw - 2) * ratio));
      if (fillW > 0) {
        pixelRect(g, bx + 1, by + 1, fillW, bh - 2, enemy.type === "boss" ? VGA.magenta : ART.hp);
      }
    }
    if (!bossLabel) this.bossText?.setVisible(false);
  }

  private drawHero(run: RunState): void {
    const g = this.entityG;
    if (!g) return;
    const hero = run.hero;
    const x = this.px(hero.x);
    const y = this.py(hero.y);
    const r = Math.max(3, Math.round(hero.r * this.projection.s));

    // Dash trail: stepped squares, no alpha.
    for (const point of hero.trail) {
      const k = clamp(point.life / 0.18, 0, 1);
      const step = k > 0.66 ? 2 : k > 0.33 ? 1 : 0;
      const size = [2, 3, 4][step] ?? 2;
      const color = [ART.trailFar, ART.trailMid, ART.trailNear][step] ?? ART.trailFar;
      pixelRect(g, this.px(point.x) - Math.floor(size / 2), this.py(point.y) - Math.floor(size / 2), size, size, color);
    }

    // Floor ring keeps the hero anchored on the meadow.
    pixelEllipseOutline(g, x, y, r + 3, Math.max(1, Math.round((r + 3) * 0.5)), MIX.deepTeal, 1);

    const blinkOff = hero.iframe > 0 && Math.floor(this.clockMs / 110) % 2 === 0;
    if (!blinkOff) {
      if (hero.dashing) pixelEllipseOutline(g, x, y, r + 6, r + 6, VGA.yellow, 2);

      const cos = Math.cos(hero.face);
      const sin = Math.sin(hero.face);
      const perpX = -sin;
      const perpY = cos;

      // Wings flash open during a dash.
      if (hero.dashing) {
        const wing = Math.max(2, Math.round(r * 0.55));
        pixelEllipse(g, x + perpX * r, y + perpY * r, wing, Math.max(2, Math.round(wing * 0.6)), MIX.silverLight);
        pixelEllipse(g, x - perpX * r, y - perpY * r, wing, Math.max(2, Math.round(wing * 0.6)), MIX.silverLight);
      }

      // Legs first: the shell covers their roots, leaving the tips out.
      for (const along of [-0.45, 0, 0.45]) {
        for (const sign of [1, -1]) {
          const lx = x + cos * along * r;
          const ly = y + sin * along * r;
          pixelLine(
            g,
            Math.round(lx),
            Math.round(ly),
            Math.round(lx + perpX * sign * r * 0.5),
            Math.round(ly + perpY * sign * r * 0.5),
            VGA.black,
            1,
          );
        }
      }

      // Ladybug elytra: red dome, black rim and centre split.
      pixelEllipse(g, x, y, r, r, VGA.red);
      pixelEllipse(g, x - 1, y - 1, Math.max(1, r - 3), Math.max(1, r - 3), VGA.maroon);
      pixelEllipseOutline(g, x, y, r, r, VGA.black, 2);
      pixelLine(
        g,
        x + Math.round(cos * (r - 2)),
        y + Math.round(sin * (r - 2)),
        x - Math.round(cos * (r - 2)),
        y - Math.round(sin * (r - 2)),
        VGA.black,
        2,
      );

      // Mirrored spots.
      const spot = Math.max(1, Math.round(r * 0.2));
      for (const [along, side] of [[0.3, 0.5], [-0.2, 0.55], [-0.55, 0.3]] as const) {
        for (const sign of [1, -1]) {
          const sx = Math.round(x + cos * along * r + perpX * side * r * sign);
          const sy = Math.round(y + sin * along * r + perpY * side * r * sign);
          pixelEllipse(g, sx, sy, spot, spot, VGA.black);
        }
      }

      // Head and antennae lead the facing direction.
      const headR = Math.max(2, Math.round(r * 0.32));
      const hx = x + Math.round(cos * (r - 1));
      const hy = y + Math.round(sin * (r - 1));
      pixelEllipse(g, hx, hy, headR, headR, VGA.black);
      const tipX = x + Math.round(cos * (r + 4));
      const tipY = y + Math.round(sin * (r + 4));
      pixelLine(g, hx, hy, tipX + Math.round(perpX * 3), tipY + Math.round(perpY * 3), VGA.black, 1);
      pixelLine(g, hx, hy, tipX - Math.round(perpX * 3), tipY - Math.round(perpY * 3), VGA.black, 1);
    }

    // HP mini bar.
    const bw = Math.max(20, Math.round(56 * this.projection.s));
    const bh = 6;
    const bx = x - Math.floor(bw / 2);
    const by = y - r - 14;
    bevelRect(g, bx, by, bw, bh, {
      raised: false,
      fill: VGA.black,
      light: VGA.silver,
      dark: VGA.black,
      thickness: 1,
    });
    const ratio = clamp(hero.hp / hero.maxHp, 0, 1);
    const fillW = Math.max(0, Math.round((bw - 2) * ratio));
    if (fillW > 0) {
      const color = ratio > 0.5 ? ART.hp : ratio > 0.25 ? VGA.yellow : VGA.red;
      pixelRect(g, bx + 1, by + 1, fillW, bh - 2, color);
    }
    if (ratio <= 0.25) pixelRect(g, bx + 1, by + 1, 2, bh - 2, VGA.red);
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
    const len = Math.round(lerp(60, 220, power) * this.projection.s);
    const nx = dx / dist;
    const ny = dy / dist;
    const hx = this.px(hero.x);
    const hy = this.py(hero.y);

    // Dotted power line.
    for (let step = 10; step < len; step += 8) {
      const sx = Math.round(hx + nx * step);
      const sy = Math.round(hy + ny * step);
      const ex = Math.round(hx + nx * Math.min(step + 4, len));
      const ey = Math.round(hy + ny * Math.min(step + 4, len));
      pixelLine(g, sx, sy, ex, ey, ART.aim, 2);
    }

    // Chevron head.
    const tx = Math.round(hx + nx * len);
    const ty = Math.round(hy + ny * len);
    const back = 10;
    const perpX = -ny;
    const perpY = nx;
    pixelLine(
      g,
      tx - Math.round(nx * back) + Math.round(perpX * 6),
      ty - Math.round(ny * back) + Math.round(perpY * 6),
      tx,
      ty,
      ART.aim,
      2,
    );
    pixelLine(
      g,
      tx - Math.round(nx * back) - Math.round(perpX * 6),
      ty - Math.round(ny * back) - Math.round(perpY * 6),
      tx,
      ty,
      ART.aim,
      2,
    );

    // Charge ring: four stepped radii.
    const step = Math.floor(power * 4);
    const ring = Math.max(10, Math.round((34 + step * 6) * this.projection.s));
    pixelEllipseOutline(g, hx, hy, ring, ring, ART.aim, 2);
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
        const r = Math.max(4, Math.round((particle.r ?? 0) * p.s));
        pixelEllipseOutline(g, x, y, r, Math.max(2, Math.round(r * 0.7)), ART.web, 1);
        pixelEllipseOutline(g, x, y, Math.max(2, Math.round(r * 0.6)), Math.max(1, Math.round(r * 0.42)), VGA.gray, 1);
        for (let i = 0; i < 4; i += 1) {
          const angle = (i / 4) * TAU;
          pixelLine(
            g,
            x,
            y,
            x + Math.round(Math.cos(angle) * r),
            y + Math.round(Math.sin(angle) * r * 0.7),
            VGA.gray,
            1,
          );
        }
        continue;
      }
      if (particle.type === "shock") {
        const k = clamp(particle.life / (particle.max || 0.35), 0, 1);
        const r = Math.max(6, Math.round((particle.r ?? 0) * (1 - k) * p.s));
        pixelEllipseOutline(g, x, y, r, Math.max(3, Math.round(r * 0.72)), ART.heroLight, 2);
        continue;
      }
      const k = clamp(particle.life / (particle.max || 0.7), 0, 1);
      const size = k > 0.66 ? 3 : k > 0.33 ? 2 : 1;
      pixelRect(g, x - Math.floor(size / 2), y - Math.floor(size / 2), size, size, hexColor(particle.color));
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
        .setAlpha(floater.life > 0.22 ? 1 : 0)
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
        .setAlpha(left > 200 ? 1 : 0)
        .setPosition(Math.round(this.scale.width / 2), this.py(180));
    } else {
      this.bannerText?.setAlpha(0);
    }
  }

  /* ------------------------------ pixel helpers ----------------------------- */

  /** Stamps a character-grid bitmap at an integer scale, centred on (cx, cy). */
  private stamp(
    g: Phaser.GameObjects.Graphics,
    rows: readonly string[],
    palette: Record<string, number>,
    cx: number,
    cy: number,
    scale: number,
  ): void {
    const width = Math.max(0, ...rows.map((row) => row.length));
    const height = rows.length;
    const ox = Math.round(cx - (width * scale) / 2);
    const oy = Math.round(cy - (height * scale) / 2);
    const s = Math.max(1, Math.round(scale));
    for (let ry = 0; ry < height; ry += 1) {
      const row = rows[ry] ?? "";
      for (let rx = 0; rx < row.length; rx += 1) {
        const color = palette[row[rx] ?? ""];
        if (color === undefined) continue;
        g.fillStyle(color, 1);
        g.fillRect(ox + rx * s, oy + ry * s, s, s);
      }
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
    this.shell.setChip(
      "shock",
      this.online ? "\u2014" : run.hero.shockCd > 0 ? `${Math.ceil(run.hero.shockCd)}s` : "Ready",
    );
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
      actions.push({ label: "Go Home", variant: "primary", onClick: () => this.shell.exit() });
    }

    this.shell.showDialog("result", {
      title: result.won ? "Stage Clear" : "Defeated",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
