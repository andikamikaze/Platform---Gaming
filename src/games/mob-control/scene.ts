/*
 * Phaser view for Mob Control. The battlefield is rebuilt as a retro OS 9x
 * war console: a silver application window on the teal desktop, navy title
 * strips on both bases, sunken HP wells, gate signboards, chunky mob sprites
 * and dithered ground with 2px seams. All rules live in logic.ts/session.ts;
 * this file only renders, reads keyboard/pointer/touch-pad input and hosts
 * the result dialog.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  GATE_HW,
  GATE_LABEL,
  GATE_WEIGHT,
  GATE_Y,
  RAIL,
  TURRET_X,
  TURRET_Y,
  VIEW_H,
  VIEW_W,
  clamp,
  type GateState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { MobResult } from "./session";
import { MobSession } from "./session";

const C = cartridge("mob-control");

/* Desktop, window chrome and wells: the OS 9x frame. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const INK = VGA.black;
const PAPER = VGA.white;

/* Battlefield: deep navy ground, VGA-navy dither and black 2px seams. */
const FIELD = MIX.deepNavy;
const FIELD_ALT = VGA.navy;
const FIELD_DEEP = MIX.night;
const SEAM = MIX.deepGray;

/* Gate signboards: positive gates are green, drains are maroon. */
const GATE_POS = VGA.green;
const GATE_POS_LIGHT = VGA.lime;
const GATE_POS_DARK = MIX.deepGreen;
const GATE_NEG = VGA.maroon;
const GATE_NEG_LIGHT = VGA.red;
const GATE_NEG_DARK = MIX.deepMaroon;
const GOLD = C.reward;

/* Arena window + field well (world units, 400 x 560). */
const WIN_X = 3;
const WIN_Y = 3;
const WIN_W = VIEW_W - 8;
const WIN_H = VIEW_H - 10;
const TITLE_H = 17;
const FIELD_X = WIN_X + 6;
const FIELD_Y = WIN_Y + 25;
const FIELD_W = WIN_W - 12;
const FIELD_H = 502;

/* Base panels: title strip, HP well and turret mounts. */
const BASE_X = 64;
const BASE_W = 272;
const BASE_H = 38;
const BASE_TOP_Y = 30;
const BASE_BOTTOM_Y = 492;
const METER_TOP_Y = 47;
const METER_BOTTOM_Y = 503;
const METER_H = 10;

function sideColor(side: number): number {
  return side === 0 ? C.accent : C.danger;
}

function sideLight(side: number): number {
  return side === 0 ? VGA.white : VGA.magenta;
}

function sideDeep(side: number): number {
  return side === 0 ? VGA.blue : VGA.maroon;
}

/* -------------------------------- sprites -------------------------------- */

/** 7x7 mob: a round trooper with pixel eyes and a shaded chin. */
const MOB_ROWS = [
  "..AAA..",
  ".AAAAA.",
  "AAAAAAA",
  "AWWAWWA",
  "AAAAAAA",
  ".ASSSA.",
  "..SSS..",
] as const;

const PLAYER_SKIN = { A: C.accent, W: PAPER, S: VGA.blue } as const;
const ENEMY_SKIN = { A: C.danger, W: PAPER, S: VGA.maroon } as const;

/** 12x12 champion: a crowned gold brute. */
const CHAMP_ROWS = [
  "....Y.Y.....",
  "...YYYYY....",
  "..YYYYYYY...",
  ".YYYYYYYYY..",
  "YYWWYYYWWYY.",
  "YYWWYYYWWYY.",
  "YYYYYYYYYYY.",
  "YYYYYYYYYYY.",
  ".YYYYYYYYY..",
  "..YYOOOYY...",
  "..OOOOOOO...",
  "...OOOOO....",
] as const;

const CHAMP_SKIN = { Y: GOLD, W: PAPER, O: VGA.olive } as const;
const CHAMP_SHADOW = { Y: INK, W: INK, O: INK } as const;

/** 8x8 mob face for the window title bar. */
const TITLE_ICON = [
  "..AAAA..",
  ".AAAAAA.",
  "AAWAAWAA",
  "AAAAAAAA",
  "AAAAAAAA",
  "AAWWWWAA",
  ".AAAAAA.",
  "..AAAA..",
] as const;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface MobSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

export class MobControlScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MobSceneHooks;
  private readonly session: MobSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynG: Phaser.GameObjects.Graphics | null = null;
  private topLabel: Phaser.GameObjects.Text | null = null;
  private bottomLabel: Phaser.GameObjects.Text | null = null;
  private hpTopText: Phaser.GameObjects.Text | null = null;
  private hpBottomText: Phaser.GameObjects.Text | null = null;
  private gateTexts: Phaser.GameObjects.Text[] = [];
  private youLabel: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private statusLeft: Phaser.GameObjects.Text | null = null;
  private statusRight: Phaser.GameObjects.Text | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };

  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintUntil = 0;
  private hudT = 0;
  private readonly flash = { k: 0 };
  private flashTween: Phaser.Tweens.Tween | null = null;

  /* input state (desktop + mobile merged) */
  private localAim = 0;
  private keyLeft = false;
  private keyRight = false;
  private keyAimLeft = false;
  private keyAimRight = false;
  private keyFire = false;
  private pointerFire = false;

  constructor(shell: GameShell, hooks: MobSceneHooks) {
    super("mob-control");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MobSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "mob-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.staticG = this.add.graphics();
    this.dynG = this.add.graphics();

    this.topLabel = this.add
      .text(0, 0, "BOT BASE", pixelTextStyle(12, hex(PAPER), { bold: true }))
      .setOrigin(0, 0.5);
    this.bottomLabel = this.add
      .text(0, 0, "YOU BASE", pixelTextStyle(12, hex(PAPER), { bold: true }))
      .setOrigin(0, 0.5);
    this.hpTopText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(GOLD), { bold: true }))
      .setOrigin(1, 0.5);
    this.hpBottomText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(GOLD), { bold: true }))
      .setOrigin(1, 0.5);
    this.levelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(GOLD), { bold: true }))
      .setOrigin(1, 0.5);
    this.youLabel = this.add
      .text(0, 0, "YOU", pixelTextStyle(12, hex(sideColor(0)), { bold: true }))
      .setOrigin(0.5)
      .setBackgroundColor(hex(MIX.deepNavy))
      .setPadding(2, 0, 2, 0);
    this.statusLeft = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 0.5);
    this.statusRight = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(PAPER), { bold: true }))
      .setOrigin(1, 0.5);
    this.gateTexts = [];
    for (let index = 0; index < 3; index += 1) {
      this.gateTexts.push(
        this.add
          .text(0, 0, "", pixelTextStyle(14, hex(PAPER), { bold: true }))
          .setOrigin(0.5)
          .setShadow(1, 1, "#000000", 0, true, true),
      );
    }
    this.world = this.add.container(0, 0, [
      this.staticG,
      this.dynG,
      ...this.gateTexts,
      this.topLabel,
      this.bottomLabel,
      this.hpTopText,
      this.hpBottomText,
      this.levelText,
      this.youLabel,
      this.statusLeft,
      this.statusRight,
    ]);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelResult();
      this.flashTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      window.removeEventListener("pointerup", this.releasePointer);
      window.removeEventListener("blur", this.clearKeys);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    const dt = Math.min(0.05, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.setFrozen(frozen);
    if (!frozen) {
      if (this.keyAimLeft) this.localAim -= 1.5 * dt;
      if (this.keyAimRight) this.localAim += 1.5 * dt;
      this.localAim = clamp(this.localAim, -1.05, 1.05);
      this.pollPad();
      const move = clamp(
        (this.keyRight ? 1 : 0) -
          (this.keyLeft ? 1 : 0) +
          (this.shell.isControlDown(0, "right") ? 1 : 0) -
          (this.shell.isControlDown(0, "left") ? 1 : 0),
        -1,
        1,
      );
      this.session.update(dt, {
        move,
        aim: Number(this.localAim.toFixed(3)),
        firing: this.keyFire || this.pointerFire || this.shell.isControlDown(0, "fire"),
      });
    }
    this.renderDynamic();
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
    this.updateHud();
  }

  retryLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.retry();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.updateHud();
  }

  newRun(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.newRun();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.goTo(target);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.setPaused(false);
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: Parameters<MobSession["toggleCheat"]>[0]): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: Parameters<MobSession["toggleCheat"]>[0]): boolean {
    return this.session.toggleCheat(key);
  }

  applyCheatAction(action: Parameters<MobSession["applyCheatAction"]>[0]): void {
    this.session.applyCheatAction(action);
    this.updateHud();
  }

  /** Highlights the best positive gate for a few seconds. */
  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.hintUntil = this.time.now + 3000;
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    window.addEventListener("pointerup", this.releasePointer);
    window.addEventListener("blur", this.clearKeys);
  }

  private readonly releasePointer = (): void => {
    this.pointerFire = false;
  };

  private readonly clearKeys = (): void => {
    this.keyLeft = false;
    this.keyRight = false;
    this.keyAimLeft = false;
    this.keyAimRight = false;
    this.keyFire = false;
    this.pointerFire = false;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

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
      case "KeyQ":
        event.preventDefault();
        this.keyAimLeft = true;
        break;
      case "KeyE":
        event.preventDefault();
        this.keyAimRight = true;
        break;
      case "KeyX":
        if (!event.repeat) {
          event.preventDefault();
          this.deployChampion();
        }
        break;
      case "KeyG":
        if (!event.repeat) {
          event.preventDefault();
          this.hint();
        }
        break;
      case "KeyR":
        if (!event.repeat) {
          event.preventDefault();
          this.restartLevel();
        }
        break;
      case "BracketLeft":
        if (!event.repeat) this.goLevel(-1);
        break;
      case "BracketRight":
        if (!event.repeat) this.goLevel(1);
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "ready") this.session.begin();
        this.keyFire = true;
        break;
      case "Enter":
        event.preventDefault();
        if (this.session.phase === "ready") this.session.begin();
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
      case "KeyQ":
        this.keyAimLeft = false;
        break;
      case "KeyE":
        this.keyAimRight = false;
        break;
      case "Space":
        this.keyFire = false;
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (!pointer.leftButtonDown()) return;
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.aimAt(point);
    this.pointerFire = true;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const point = this.pointerToWorld(pointer);
    if (!point) return;
    this.aimAt(point);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "champ")) this.deployChampion();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private deployChampion(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.fireChampion()) {
      this.updateHud();
      this.flash.k = 1;
      this.flashTween?.stop();
      this.flashTween = this.tweens.add({
        targets: this.flash,
        k: 0,
        duration: 320,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    }
  }

  private pointerToWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } | null {
    const { originX, originY, scale } = this.metrics;
    const x = (pointer.x - originX) / scale;
    const y = (pointer.y - originY) / scale;
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return null;
    return { x, y };
  }

  private aimAt(point: { x: number; y: number }): void {
    const cannon = this.session.sim.cannons[0];
    const forward = (point.y - RAIL[0]) * -1;
    this.localAim = clamp(Math.atan2(point.x - cannon.x, forward), -1.05, 1.05);
  }

  /* --------------------------------- layout ---------------------------------- */

  private readonly layout = (): void => {
    const { width, height } = this.scale;
    const margin = 10;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: (height - VIEW_H * scale) / 2,
      scale,
    };
    this.desk?.setPosition(0, 0).setSize(width, height);
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);

    this.topLabel?.setPosition(BASE_X + 14, 40);
    this.hpTopText?.setPosition(BASE_X + BASE_W - 14, 40);
    this.bottomLabel?.setPosition(BASE_X + 14, 520);
    this.hpBottomText?.setPosition(BASE_X + BASE_W - 14, 520);
    this.levelText?.setPosition(WIN_X + WIN_W - 7, WIN_Y + 12);
    this.statusLeft?.setPosition(WIN_X + 14, WIN_Y + 540);
    this.statusRight?.setPosition(WIN_X + WIN_W - 14, WIN_Y + 540);

    this.drawStatic();
    this.renderDynamic();
  };

  /* -------------------------------- rendering -------------------------------- */

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();

    this.drawWindow(g);
    this.drawGround(g);
    this.drawRail(g, 1);
    this.drawRail(g, 0);
    this.drawBase(g, 1);
    this.drawBase(g, 0);

    this.topLabel?.setText("BOT BASE");
    this.bottomLabel?.setText("YOU BASE");
  }

  /** Silver application window: title bar, sunken field well, status well. */
  private drawWindow(g: Phaser.GameObjects.Graphics): void {
    hardShadow(g, WIN_X, WIN_Y, WIN_W, WIN_H, 3, INK);
    bevelRect(g, WIN_X, WIN_Y, WIN_W, WIN_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    pixelRect(g, WIN_X + 4, WIN_Y + 4, WIN_W - 8, TITLE_H, TITLE);
    pixelRect(g, WIN_X + 4, WIN_Y + 4 + TITLE_H - 1, WIN_W - 8, 1, TITLE_DEEP);
    stampSprite(g, TITLE_ICON, { A: C.accent, W: PAPER }, WIN_X + 13, WIN_Y + 12, 1);

    wellRect(g, WIN_X + 4, WIN_Y + 23, WIN_W - 8, FIELD_H + 3, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, WIN_X + 10, WIN_Y + 533, WIN_W - 20, 15, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** Dithered battlefield ground with a 2px groove at the gate line. */
  private drawGround(g: Phaser.GameObjects.Graphics): void {
    ditherFill(g, FIELD_X, FIELD_Y, FIELD_W, FIELD_H, FIELD, FIELD_ALT, DITHER.check25, 4);

    // The front line: dark groove over a lighter lip, hidden behind gates.
    pixelRect(g, FIELD_X, GATE_Y - 2, FIELD_W, 2, INK);
    pixelRect(g, FIELD_X, GATE_Y, FIELD_W, 2, SEAM);
    for (let x = FIELD_X + 4; x < FIELD_X + FIELD_W - 4; x += 12) {
      pixelRect(g, x, GATE_Y + 3, 4, 1, MIX.deepGray);
    }

    // Corner brackets frame the play field like a status readout.
    const b = 10;
    for (const [cx, cy, sx, sy] of [
      [FIELD_X + 3, FIELD_Y + 3, 1, 1],
      [FIELD_X + FIELD_W - 3, FIELD_Y + 3, -1, 1],
      [FIELD_X + 3, FIELD_Y + FIELD_H - 3, 1, -1],
      [FIELD_X + FIELD_W - 3, FIELD_Y + FIELD_H - 3, -1, -1],
    ] as const) {
      pixelRect(g, sx > 0 ? cx : cx - b, sy > 0 ? cy : cy - 2, b, 2, SEAM);
      pixelRect(g, sx > 0 ? cx : cx - 2, sy > 0 ? cy : cy - b, 2, b, SEAM);
    }
  }

  /** Sunken cannon rail with ruler ticks and silver end stops. */
  private drawRail(g: Phaser.GameObjects.Graphics, side: 0 | 1): void {
    const y = RAIL[side];
    pixelRect(g, 40, y - 1, 320, 2, INK);
    pixelRect(g, 40, y + 1, 320, 1, SEAM);
    for (let x = 48; x <= 344; x += 24) {
      pixelRect(g, x, y - 4, 2, 3, MIX.inkMuted);
    }
    bevelRect(g, 36, y - 4, 6, 9, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    bevelRect(g, 358, y - 4, 6, 9, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
  }

  /** Raised base panel: navy title strip, sunken HP well, turret mounts. */
  private drawBase(g: Phaser.GameObjects.Graphics, side: 0 | 1): void {
    const top = side === 1;
    const y = top ? BASE_TOP_Y : BASE_BOTTOM_Y;
    bevelRect(g, BASE_X, y, BASE_W, BASE_H, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const stripY = top ? y + 3 : y + 21;
    pixelRect(g, BASE_X + 4, stripY, BASE_W - 8, 14, TITLE);
    pixelRect(g, BASE_X + 4, stripY + 13, BASE_W - 8, 1, TITLE_DEEP);
    pixelRect(g, BASE_X + 6, stripY + 2, 3, 3, sideColor(side));
    pixelRect(g, BASE_X + 6, stripY + 7, 3, 3, sideColor(side));

    const meterY = top ? METER_TOP_Y : METER_BOTTOM_Y;
    wellRect(g, BASE_X + 4, meterY, BASE_W - 8, METER_H, INK, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    for (const tx of TURRET_X) this.drawTurret(g, side, tx);
  }

  private drawTurret(g: Phaser.GameObjects.Graphics, side: 0 | 1, x: number): void {
    const y = TURRET_Y[side];
    const inward = side === 1 ? 1 : -1;
    const barrelY = inward > 0 ? y + 2 : y - 10;
    pixelRect(g, x - 3, barrelY, 6, 8, INK);
    pixelRect(g, x - 2, barrelY + (inward > 0 ? 1 : 0), 4, 7, sideDeep(side));
    pixelRect(g, x - 1, barrelY + (inward > 0 ? 2 : 1), 2, 5, sideColor(side));
    bevelRect(g, x - 7, y - 4, 14, 8, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
  }

  private renderDynamic(): void {
    const graphics = this.dynG;
    if (!graphics) return;
    const sim = this.session.sim;
    graphics.clear();

    /* base HP meters, drawn as chunky segments inside the wells */
    for (const side of [0, 1] as const) {
      this.drawMeter(graphics, side, clamp(sim.hp[side] / sim.cfg.hp, 0, 1));
    }

    /* gates */
    sim.gates.forEach((gate, index) => this.drawGate(graphics, gate, index));
    for (let index = sim.gates.length; index < this.gateTexts.length; index += 1) {
      this.gateTexts[index]?.setVisible(false);
    }

    /* bullets */
    for (const bullet of sim.bullets) {
      const x = Math.round(bullet.x) - 1;
      const y = Math.round(bullet.y) - 1;
      const color = sideColor(bullet.owner);
      pixelRect(graphics, x, y, 2, 2, color);
      // White tip on the leading edge, following the aimed velocity.
      const tipX = x + (bullet.vx < -1 ? 0 : bullet.vx > 1 ? 1 : 0);
      const tipY = y + (bullet.vy < -1 ? 0 : bullet.vy > 1 ? 1 : 0);
      pixelRect(graphics, tipX, tipY, 1, 1, PAPER);
    }

    /* mobs and champions */
    const champPulse = Math.floor(this.time.now / 160) % 2 === 0;
    for (const unit of sim.units) {
      const x = Math.round(unit.x);
      const y = Math.round(unit.y);
      if (unit.champ) {
        if (champPulse) pixelEllipseOutline(graphics, x, y, 14, 14, GOLD, 2);
        stampSprite(graphics, CHAMP_ROWS, CHAMP_SHADOW, x + 2, y + 2, 2);
        stampSprite(graphics, CHAMP_ROWS, CHAMP_SKIN, x, y, 2);
      } else {
        stampSprite(graphics, MOB_ROWS, unit.side === 0 ? PLAYER_SKIN : ENEMY_SKIN, x, y, 2);
      }
    }

    /* cannons */
    for (const side of [0, 1] as const) this.drawCannon(graphics, side);
    const myCannon = sim.cannons[0];
    this.youLabel?.setPosition(Math.round(myCannon.x), RAIL[0] - 14);

    /* champion deploy flash: stepped ring around the player cannon */
    if (this.flash.k > 0) {
      const radius = 15 + Math.round((1 - this.flash.k) * 12);
      pixelEllipseOutline(
        graphics,
        Math.round(myCannon.x),
        RAIL[0],
        radius,
        radius,
        this.flash.k > 0.5 ? PAPER : GOLD,
        2,
      );
    }

    /* hint ring around the best positive gate */
    if (this.time.now < this.hintUntil) {
      let best = -1;
      let bestWeight = -1e9;
      sim.gates.forEach((gate, index) => {
        const weight = GATE_WEIGHT[gate.op];
        if (weight > bestWeight) {
          bestWeight = weight;
          best = index;
        }
      });
      const gate = sim.gates[best];
      if (gate && bestWeight > 0) {
        const pulse = Math.floor((0.5 + 0.5 * Math.sin(this.time.now / 120)) * 3) / 3;
        pixelEllipseOutline(
          graphics,
          Math.round(gate.x),
          GATE_Y,
          40 + Math.round(pulse * 6),
          18 + Math.round(pulse * 4),
          GOLD,
          2,
        );
      }
    }
  }

  private drawMeter(g: Phaser.GameObjects.Graphics, side: 0 | 1, ratio: number): void {
    const top = side === 1;
    const x = BASE_X + 6;
    const y = (top ? METER_TOP_Y : METER_BOTTOM_Y) + 2;
    const width = BASE_W - 12;
    const height = METER_H - 4;
    const count = 10;
    const gap = 2;
    const segW = Math.floor((width - gap * (count - 1)) / count);
    const filled = Math.round(clamp(ratio, 0, 1) * count);
    const low = ratio <= 0.25;
    const blink = Math.floor(this.time.now / 250) % 2 === 0;
    for (let index = 0; index < count; index += 1) {
      const sx = x + index * (segW + gap);
      const on = index < filled;
      let color = sideColor(side);
      if (on && low) color = blink ? VGA.red : sideLight(side);
      pixelRect(g, sx, y, segW, height, on ? color : MIX.deepGray);
      if (on) pixelRect(g, sx, y, segW, 1, sideLight(side));
    }
  }

  private drawGate(g: Phaser.GameObjects.Graphics, gate: GateState, index: number): void {
    const bad = gate.op === "sub3";
    const base = bad ? GATE_NEG : GATE_POS;
    const light = bad ? GATE_NEG_LIGHT : GATE_POS_LIGHT;
    const dark = bad ? GATE_NEG_DARK : GATE_POS_DARK;
    const x = Math.round(gate.x - GATE_HW);
    const y = GATE_Y - 11;
    const w = GATE_HW * 2;

    bevelRect(g, x, y, w, 22, { fill: base, light, dark, thickness: 2 });
    ditherFill(g, x + 2, y + 2, w - 4, 18, base, light, DITHER.check25, 2);
    if (bad) {
      // Recharging drain gate: the face dithers away instead of fading.
      const bucket = Math.ceil(clamp(gate.budget, 0, 3));
      if (bucket < 3) {
        const pattern = bucket <= 0 ? DITHER.check75 : bucket === 1 ? DITHER.check50 : DITHER.check25;
        ditherFill(g, x + 2, y + 2, w - 4, 18, base, FIELD_DEEP, pattern, 2);
      }
    }
    pixelRect(g, x + 3, y + 3, w - 6, 2, light);
    pixelRect(g, x + 3, y + 17, w - 6, 2, dark);
    pixelRect(g, x + 3, y + 3, 2, 2, PAPER);
    pixelRect(g, x + w - 5, y + 3, 2, 2, PAPER);
    pixelRect(g, x + 3, y + 17, 2, 2, dark);
    pixelRect(g, x + w - 5, y + 17, 2, 2, dark);

    const label = this.gateTexts[index];
    if (label) {
      label.setVisible(true).setPosition(Math.round(gate.x), GATE_Y).setText(GATE_LABEL[gate.op]);
      label.setColor(bad ? hex(VGA.yellow) : hex(PAPER));
    }
  }

  private drawCannon(g: Phaser.GameObjects.Graphics, side: 0 | 1): void {
    const cannon = this.session.sim.cannons[side];
    const x = Math.round(cannon.x);
    const rail = RAIL[side];
    const color = sideColor(side);
    const tipX = Math.round(cannon.x + Math.sin(cannon.aim) * 26);
    const tipY = Math.round(rail + (side === 0 ? -1 : 1) * Math.cos(cannon.aim) * 26);

    pixelLine(g, x, rail, tipX, tipY, INK, 7);
    pixelLine(g, x, rail, tipX, tipY, color, 5);
    const midX = Math.round(cannon.x + Math.sin(cannon.aim) * 15);
    const midY = Math.round(rail + (side === 0 ? -1 : 1) * Math.cos(cannon.aim) * 15);
    pixelLine(g, x, rail, midX, midY, sideLight(side), 2);

    pixelEllipse(g, x, rail, 12, 12, INK);
    pixelEllipse(g, x, rail, 10, 10, CHROME);
    pixelEllipse(g, x, rail, 8, 8, color);
    pixelEllipse(g, x - 2, rail - 2, 3, 3, PAPER);
    pixelEllipse(g, x + 2, rail + 2, 2, 2, sideDeep(side));
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private statusText(): string {
    const sim = this.session.sim;
    if (this.shell.isPaused()) return "Paused";
    if (this.shell.isDialogOpen()) return "Menu";
    if (sim.phase === "ready") return "Ready";
    if (sim.phase === "opening") {
      return `${sim.first === 0 ? "You" : "Bot"} fire first \u00b7 ${Math.ceil(sim.openT)}s`;
    }
    if (sim.phase === "battle") return sim.t > sim.mods.sudden ? "Sudden death!" : "vs Bot";
    return sim.winner === 0 ? "Victory!" : "Defeat";
  }

  private updateHud(): void {
    const sim = this.session.sim;
    const level = this.session.levelIndex;
    const endless = level > CAMPAIGN_LEVELS;
    this.shell.setChip("level", endless ? `${level} \u221e` : String(level));
    this.shell.setChip("score", String(sim.score[0]));
    this.shell.setChip("best", String(this.session.bestScore));
    let army = 0;
    for (const unit of sim.units) if (unit.side === 0) army += 1;
    this.shell.setChip("army", String(army));
    const cannon = sim.cannons[0];
    this.shell.setChip(
      "champ",
      this.session.cheats.infchamp ? "\u221e" : cannon.cd > 0 ? `${Math.ceil(cannon.cd)}s` : `\u00d7${cannon.left}`,
    );
    this.shell.setChip("side", "YOU \u00b7 BLUE");
    this.shell.setChip("status", this.statusText());

    const shown = (value: number): string => String(Math.max(0, Math.ceil(value)));
    this.hpTopText?.setText(shown(sim.hp[1]));
    this.hpBottomText?.setText(shown(sim.hp[0]));
    this.levelText?.setText(endless ? `${level} \u221e` : `L${level}`);

    const name = this.session.level.name;
    const budget = 18;
    const trimmed = name.length > budget ? `${name.slice(0, budget - 2)}..` : name;
    this.statusLeft?.setText(`${endless ? "Endless" : `Level ${level}`} \u00b7 ${trimmed}`);
    const urgent = this.shell.isPaused() || sim.phase === "opening" || sim.t > sim.mods.sudden;
    this.statusRight
      ?.setText(this.statusText().toUpperCase())
      .setColor(hex(urgent ? GOLD : MIX.silverLight));
  }

  /* --------------------------------- dialogs --------------------------------- */

  menuData(): GameMenuData {
    const level = this.session.levelIndex;
    const tag = level > CAMPAIGN_LEVELS ? `Endless ${level}` : `Level ${level} \u00b7 ${this.session.level.name}`;
    const first =
      this.session.level.first === 0 ? "You fire first." : "The bot fires first (opening head start).";
    return {
      eyebrow: "Strategy",
      title: "Mob Control",
      tagline: "Slide the cannon, aim through the gates and flatten the enemy base.",
      badges: ["Vs Bot"],
      stats: [
        { label: "LEVEL", value: tag },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        {
          id: "start",
          label: "Start battle",
          hint: first,
          primary: true,
          onSelect: () => {
            this.session.begin();
            this.updateHud();
          },
        },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.hooks.onHelp() },
      ],
      note: first,
    };
  }

  private handleResult(result: MobResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(450, () => {
      this.resultTimer = null;
      const lines: string[] = [];
      if (result.won) {
        lines.push(`Level ${result.level} cleared \u00b7 score ${result.score}.`);
        lines.push(
          result.level >= CAMPAIGN_LEVELS
            ? `Endless generator unlocked: level ${result.level + 1}+.`
            : `Next: level ${result.level + 1}.`,
        );
      } else {
        lines.push(`The bot base still had ${Math.max(0, Math.ceil(result.hp[1]))} HP.`);
        lines.push(`Retry level ${result.level}.`);
      }
      if (result.cheated) lines.push("Assisted run: best score and campaign progress were not saved.");
      else if (result.best) lines.push("New best score!");
      if (result.campaignComplete) lines.push("Campaign complete!");

      const actions: DialogAction[] = [];
      if (result.won) {
        actions.push({ label: "Replay", onClick: () => this.retryLevel() });
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "New run", onClick: () => this.newRun() });
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.retryLevel() });
      }
      this.shell.showDialog("result", {
        title: result.won ? "Base destroyed!" : "Your base fell",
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
