/*
 * Phaser view for Pong. All rules and match state live in logic.ts/session.ts;
 * this file draws the court, paddles, ball and pickups inside a retro OS
 * window, and turns keyboard, pointer and touch-pad input into session input.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ABILITIES,
  H,
  PADX,
  PW,
  R,
  W,
  clamp,
  fxLabel,
  paddleHeight,
  piOfSide,
  predictTrajectory,
  type AbilityType,
  type Ball,
  type PongState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { type CheatKey, PongSession, type PongResult } from "./session";

const C = cartridge("pong");

/* -------------------------------- VGA roles -------------------------------- */

const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const NET = VGA.gray;
const NET_LIGHT = MIX.silverLight;

const PLAYER = C.accent;
const RIVAL = C.rival;
const BALL = C.text;
const REWARD = C.reward;

/* ----------------------------- virtual canvas ----------------------------- */

/** The physics court is W x H, placed inside a taller OS window. */
const COURT_X = 6;
const COURT_Y = 70;
const VW = 652;
const VH = COURT_Y + H + 34;
const STATUS_Y = VH - 28;
const STRIP_Y = 22;
const WELL_W = 72;
const WELL_H = 38;
const SCORE_Y = STRIP_Y + 4;
const LEFT_WELL_X = 166;
const RIGHT_WELL_X = VW - LEFT_WELL_X - WELL_W;
const CENTER_X = VW / 2;
const STATUS_CHARS = 86;
const HUD_INTERVAL_MS = 100;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface PongSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** 8x8 window icon: two paddles and a ball, stamped in the title bar. */
const WINDOW_ICON = [
  "X....Y..",
  "X....Y..",
  ".....Y..",
  "..W.....",
  "..W.....",
  ".....Y..",
  "X....Y..",
  "X....Y..",
] as const;

/** Compact 7x7 pickup glyphs; the tile itself carries the ability colour. */
const PICKUP_GLYPHS: Record<AbilityType, readonly string[]> = {
  grow: ["...X...", "..XXX..", ".XXXXX.", "...X...", "...X...", "...X...", "...X..."],
  fast: ["....XX.", "...XX..", "..XX...", ".XXXXX.", "...XX..", "..XX...", ".XX...."],
  slow: ["X..X..X", ".X.X.X.", "..XXX..", "XXXXXXX", "..XXX..", ".X.X.X.", "X..X..X"],
  ball: ["..XXX..", ".XXXXX.", "XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", "..XXX.."],
  shield: ["XXXXXXX", "XXXXXXX", "XXXXXXX", ".XXXXX.", ".XXXXX.", "..XXX..", "...X..."],
};

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

export class PongScene extends Phaser.Scene {
  readonly session: PongSession;

  private readonly shell: GameShell;
  private readonly hooks: PongSceneHooks;

  private deskG: Phaser.GameObjects.Graphics | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private courtG: Phaser.GameObjects.Graphics | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private bigL: Phaser.GameObjects.Text | null = null;
  private bigR: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleHint: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private youText: Phaser.GameObjects.Text | null = null;
  private foeText: Phaser.GameObjects.Text | null = null;
  private serveText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { up: false, down: false };
  private pointerY: number | null = null;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private lastStaticKey = "";
  private toastTween: Phaser.Tweens.Tween | null = null;
  private trail: Array<{ x: number; y: number }> = [];
  private lastBall: { x: number; y: number } | null = null;

  constructor(shell: GameShell, hooks: PongSceneHooks) {
    super("pong");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PongSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.deskG = this.add.graphics();
    this.world = this.add.container(0, 0);
    this.courtG = this.add.graphics();
    this.bigL = this.scoreText();
    this.bigR = this.scoreText();
    this.staticG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.toastBox = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "PONG.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleHint = this.add
      .text(0, 0, "W/S OR ARROWS \u00b7 B: PAD", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(1, 0.5);
    this.targetText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5);
    this.youText = this.add
      .text(0, 0, "YOU", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(1, 0.5);
    this.foeText = this.add
      .text(0, 0, "AI", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.serveText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(14, hex(VGA.white), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { x: 8, y: 3 },
      })
      .setOrigin(0.5);
    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0.5);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    this.world.add([
      this.courtG,
      this.bigL,
      this.bigR,
      this.staticG,
      this.hintG,
      this.dynamicG,
      this.toastBox,
      this.titleText,
      this.titleHint,
      this.targetText,
      this.youText,
      this.foeText,
      this.serveText,
      this.captionText,
      this.toastText,
    ]);

    this.padVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.toastTween?.stop();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad();

    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.session.online) {
        this.session.online.sendLocalInput(this.readInput());
        this.session.online.update();
      } else {
        this.session.advance(dt, this.readInput());
      }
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.session.onlineMode) {
      return {
        level: this.session.levelIndex,
        disabled: true,
        hint: "Levels are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const on = this.session.toggleHint();
    this.showToast(on ? "Hint on" : "Hint off");
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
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
    this.lastStaticKey = "";
    this.pointerY = null;
    this.trail = [];
    this.lastBall = null;
    this.render(true);
    this.updateHud();
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale - COURT_Y;
  }

  private pointerIsMouse(pointer: Phaser.Input.Pointer): boolean {
    return (
      ((pointer as unknown as { pointerType?: string }).pointerType ?? "mouse") === "mouse"
    );
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) return;
    const y = this.localY(pointer);
    if (y < 0 || y > H) return;
    this.pointerY = clamp(y, 0, H);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.pointerIsMouse(pointer) && !pointer.isDown) return;
    const y = this.localY(pointer);
    if (y < 0 || y > H) return;
    this.pointerY = clamp(y, 0, H);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }

    if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.keys.up = true;
      this.pointerY = null;
      return;
    }
    if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.keys.down = true;
      this.pointerY = null;
      return;
    }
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
      case "BracketLeft":
        event.preventDefault();
        this.previousLevel();
        break;
      case "BracketRight":
        event.preventDefault();
        this.nextLevel();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.over) this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowUp" || event.code === "KeyW") this.keys.up = false;
    else if (event.code === "ArrowDown" || event.code === "KeyS") this.keys.down = false;
  }

  private readInput(): { dir: number; y: number | null } {
    const up = this.keys.up || this.shell.isControlDown(0, "up");
    const down = this.keys.down || this.shell.isControlDown(0, "down");
    const dir = (down ? 1 : 0) - (up ? 1 : 0);
    return { dir, y: dir !== 0 ? null : this.pointerY };
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "hint")) this.hint();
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
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* -------------------------------- layout ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(140, height * 0.22) : 0;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(120, height - margin * 2 - padReserve);
    const scale = clamp(Math.min(availableW / VW, availableH / VH), 0.15, 2.4);
    this.metrics = {
      originX: Math.round((width - VW * scale) / 2),
      originY: Math.round(margin + Math.max(0, (availableH - VH * scale) / 2)),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);

    const desk = this.deskG;
    if (desk) {
      desk.clear();
      ditherFill(desk, 0, 0, width, height, DESK, DESK_DEEP, DITHER.check50, 4);
    }

    const scoreMid = SCORE_Y + WELL_H / 2;
    this.titleText?.setPosition(22, 13);
    this.titleHint?.setPosition(VW - 10, 13);
    this.youText?.setPosition(LEFT_WELL_X - 6, scoreMid);
    this.foeText?.setPosition(RIGHT_WELL_X + WELL_W + 6, scoreMid);
    this.targetText?.setPosition(CENTER_X, scoreMid);
    this.bigL?.setPosition(LEFT_WELL_X + WELL_W / 2, scoreMid);
    this.bigR?.setPosition(RIGHT_WELL_X + WELL_W / 2, scoreMid);
    this.serveText?.setPosition(COURT_X + W / 2, COURT_Y + H / 2 + 52);
    this.captionText?.setPosition(COURT_X + W / 2, STATUS_Y + 11);
    this.toastText?.setPosition(COURT_X + W / 2, COURT_Y + 11);

    this.render(true);
  }

  /* ------------------------------ rendering ------------------------------ */

  private scoreText(): Phaser.GameObjects.Text {
    return this.add
      .text(0, 0, "0", pixelTextStyle(32, hex(TITLE), { family: "display" }))
      .setOrigin(0.5);
  }

  private render(force = false): void {
    if (!this.world) return;
    const state = this.session.state;
    const staticKey = `${this.session.levelIndex}|${JSON.stringify(state.level.obstacles)}`;
    if (force || staticKey !== this.lastStaticKey) {
      this.lastStaticKey = staticKey;
      this.drawStatic();
    }
    this.drawDynamic(state);
    this.drawHint(state);

    this.bigL?.setText(String(state.score[0]));
    this.bigR?.setText(String(state.score[1]));
    this.targetText?.setText(`FIRST TO ${this.session.target}`);
    this.captionText?.setText(
      truncate(
        `${levelLabel(this.session.levelIndex)} \u00b7 ${this.session.level.name} \u00b7 first to ${this.session.target}`,
        STATUS_CHARS,
      ),
    );

    if (state.phase === "serve") {
      this.serveText
        ?.setVisible(true)
        .setText(
          `${state.server === 0 ? "You" : "AI"} serve in ${Math.max(0.1, state.serveT).toFixed(1)}s`,
        );
    } else if (state.phase === "over") {
      this.serveText
        ?.setVisible(true)
        .setText(state.winner === 0 ? "You win!" : "AI wins");
    } else {
      this.serveText?.setVisible(false);
    }
  }

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();

    const chrome = this.courtG;
    if (chrome) {
      chrome.clear();

      /* Silver application window with a navy title bar. */
      bevelRect(chrome, 0, 0, VW, VH, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(chrome, 4, 4, VW - 8, 18, TITLE);
      pixelRect(chrome, 4, 21, VW - 8, 1, TITLE_DEEP);
      stampSprite(chrome, WINDOW_ICON, { X: VGA.white, Y: VGA.silver, W: VGA.yellow }, 12, 13, 1);

      /* Sunken score wells in the toolbar strip. */
      wellRect(chrome, LEFT_WELL_X, SCORE_Y, WELL_W, WELL_H, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(chrome, RIGHT_WELL_X, SCORE_Y, WELL_W, WELL_H, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });

      /* Black court as a deep sunken well. */
      wellRect(chrome, COURT_X - 2, COURT_Y - 2, W + 4, H + 4, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });

      /* Dashed center net with a light leading edge. */
      const netX = COURT_X + W / 2 - 2;
      for (let y = COURT_Y + 12; y < COURT_Y + H - 12; y += 28) {
        pixelRect(chrome, netX, y, 4, 12, NET);
        pixelRect(chrome, netX, y, 2, 12, NET_LIGHT);
      }

      /* Stepped corner brackets inside the court. */
      const bracket = MIX.deepGray;
      const inset = 10;
      const arm = 14;
      for (const [cx, cy, sx, sy] of [
        [COURT_X + inset, COURT_Y + inset, 1, 1],
        [COURT_X + W - inset, COURT_Y + inset, -1, 1],
        [COURT_X + inset, COURT_Y + H - inset, 1, -1],
        [COURT_X + W - inset, COURT_Y + H - inset, -1, -1],
      ] as const) {
        pixelRect(chrome, sx > 0 ? cx : cx - arm, sy > 0 ? cy : cy - 2, arm, 2, bracket);
        pixelRect(chrome, sx > 0 ? cx : cx - 2, sy > 0 ? cy : cy - arm, 2, arm, bracket);
      }

      /* Status bar well at the bottom of the window. */
      wellRect(chrome, COURT_X, STATUS_Y, W, 20, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }

    /* Obstacles: raised VGA blocks with a dithered skirt. */
    for (const o of this.session.state.level.obstacles) {
      const x = COURT_X + Math.round(o.x);
      const y = COURT_Y + Math.round(o.y);
      const w = Math.round(o.w);
      const hgt = Math.round(o.h);
      if (w <= 0 || hgt <= 0) continue;
      bevelRect(g, x, y, w, hgt, {
        fill: VGA.navy,
        light: VGA.blue,
        dark: VGA.black,
        thickness: 2,
      });
      if (w > 8 && hgt > 8) {
        ditherFill(g, x + 2, y + hgt - 6, w - 4, 4, VGA.navy, MIX.deepNavy, DITHER.check50, 2);
      }
    }
  }

  /** Keeps a short trail of past ball positions, clearing it on teleports. */
  private pushTrail(ball: Ball): void {
    const last = this.lastBall;
    if (!last || Math.hypot(ball.x - last.x, ball.y - last.y) > 30) {
      this.trail = [];
    } else if (Math.hypot(ball.x - last.x, ball.y - last.y) >= 3) {
      this.trail.push({ x: last.x, y: last.y });
      if (this.trail.length > 7) this.trail.shift();
    }
    this.lastBall = { x: ball.x, y: ball.y };
  }

  private drawDynamic(state: PongState): void {
    const g = this.dynamicG;
    if (!g) return;
    g.clear();
    const cheats = this.session.cheats;
    const ox = COURT_X;
    const oy = COURT_Y;

    /* Goal shields: dithered curtain along the defended edge. */
    for (const side of ["left", "right"] as const) {
      const pi = piOfSide(state, side);
      const shield = state.fx[pi].shield;
      if (shield <= 0) continue;
      const color = pi === 0 ? PLAYER : RIVAL;
      const strength = Math.min(1, shield / 3);
      const x = ox + (side === "left" ? 4 : W - 8);
      for (let y = oy + 16; y < oy + H - 16; y += 8) {
        pixelRect(g, x, y, 4, 4, color);
        if (strength > 0.4) {
          pixelRect(g, x + (side === "left" ? 4 : -2), y + 4, 2, 2, color);
        }
      }
    }

    /* Paddles: chunky beveled blocks with a dithered grip. */
    for (const pi of [0, 1] as const) {
      const side = state.sides[pi];
      const height = Math.round(paddleHeight(state, pi, cheats));
      const x = ox + (side === "left" ? PADX : W - PADX - PW);
      const y = oy + Math.round(state.pads[side] - height / 2);
      const base = pi === 0 ? PLAYER : RIVAL;
      const dark = pi === 0 ? VGA.teal : VGA.purple;
      bevelRect(g, x, y, PW, height, {
        fill: base,
        light: VGA.white,
        dark,
        thickness: 2,
      });
      if (height > 18) {
        ditherFill(g, x + 3, y + 4, PW - 6, height - 8, base, dark, DITHER.check25, 2);
      }
    }

    /* Ball: square pixel with a stepped trail behind it. */
    this.pushTrail(state.ball);
    for (let index = 0; index < this.trail.length; index += 1) {
      const pos = this.trail[index];
      if (!pos) continue;
      const k = (index + 1) / this.trail.length;
      const size = Math.max(2, Math.round(2 + k * 6));
      const color = k > 0.66 ? VGA.silver : k > 0.33 ? VGA.gray : MIX.inkMuted;
      pixelRect(
        g,
        ox + Math.round(pos.x) - Math.floor(size / 2),
        oy + Math.round(pos.y) - Math.floor(size / 2),
        size,
        size,
        color,
      );
    }

    const blink =
      state.phase === "serve"
        ? 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(this.clockMs / 140))
        : 1;
    const size = Math.max(6, Math.round(R * 2) - 2);
    const half = Math.floor(size / 2);
    const bx = ox + Math.round(state.ball.x);
    const by = oy + Math.round(state.ball.y);
    g.fillStyle(VGA.gray, blink);
    g.fillRect(bx - half - 1, by - half - 1, size + 2, size + 2);
    g.fillStyle(BALL, blink);
    g.fillRect(bx - half, by - half, size, size);
    g.fillStyle(VGA.silver, blink);
    g.fillRect(bx - half, by + half - 2, size, 2);
    g.fillRect(bx + half - 2, by - half, 2, size);

    /* Pickups: beveled icon tiles; they blink out just before expiring. */
    const blinkTile = Math.floor(this.clockMs / 120) % 2 === 0;
    for (const pickup of state.pickups) {
      if (pickup.t < 2 && !blinkTile) continue;
      const color = snapToPalette(ABILITIES[pickup.type].color);
      const px = ox + Math.round(pickup.x);
      const py = oy + Math.round(pickup.y);
      bevelRect(g, px - 12, py - 12, 24, 24, {
        fill: VGA.black,
        light: color,
        dark: MIX.deepGray,
        thickness: 2,
      });
      ditherFill(g, px - 8, py - 8, 16, 16, VGA.black, color, DITHER.check25, 2);
      stampSprite(g, PICKUP_GLYPHS[pickup.type], { X: VGA.white }, px, py, 2);
    }
  }

  private drawHint(state: PongState): void {
    const g = this.hintG;
    if (!g) return;
    g.clear();
    if (!this.session.hintOn) return;
    if (state.phase === "play") {
      const points = predictTrajectory(state, this.session.cheats, 1.5);
      for (let index = 0; index < points.length; index += 1) {
        const point = points[index];
        if (!point) continue;
        const size = index % 3 === 0 ? 3 : 2;
        pixelRect(
          g,
          COURT_X + Math.round(point.x),
          COURT_Y + Math.round(point.y),
          size,
          size,
          REWARD,
        );
      }
    } else if (state.phase === "serve") {
      const length = 150;
      for (const angle of [-0.22, 0, 0.22]) {
        pixelLine(
          g,
          COURT_X + W / 2,
          COURT_Y + H / 2,
          COURT_X + W / 2 + Math.cos(angle) * length * state.serveDir,
          COURT_Y + H / 2 + Math.sin(angle) * length,
          REWARD,
          1,
        );
      }
    }
  }

  private showToast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const label = truncate(message, 60);
    const width = Math.max(120, label.length * 7 + 24);
    const height = 24;
    const x = Math.round(COURT_X + W / 2 - width / 2);
    const y = COURT_Y + 10;
    box.clear();
    hardShadow(box, x, y, width, height, 2, VGA.black);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    text
      .setText(label)
      .setPosition(COURT_X + W / 2, y + height / 2)
      .setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1400,
      duration: 360,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => box.clear(),
    });
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(session.scoreMe));
    this.shell.setChip("foe", String(session.scoreOpp));
    this.shell.setChip(
      "serve",
      session.over ? "\u2013" : session.state.server === 0 ? "YOU" : "AI",
    );
    this.shell.setChip("fx", fxLabel(session.state.fx[0]) || "\u2013");
    this.shell.setChip("best", session.best > CAMPAIGN_LEVELS ? "101+" : String(session.best));
    this.shell.setChip("status", this.statusText());
  }

  private statusText(): string {
    const session = this.session;
    if (session.over) return session.state.winner === 0 ? "You win" : "AI wins";
    if (session.state.phase === "serve") return "Serve";
    return session.hintOn ? "Hint on" : "Playing";
  }

  private showResult(result: PongResult): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.updateHud();

    const lines: string[] = [
      `${levelLabel(result.level)} \u00b7 ${result.name}`,
      `Final ${result.score[0]} \u2013 ${result.score[1]} \u00b7 first to ${result.target}`,
    ];
    if (result.won) {
      if (result.cheated) lines.push("Cheats used \u2014 level not counted.");
      else if (result.campaignComplete && !result.endless)
        lines.push("Campaign complete! Endless levels 101+ are next.");
      else if (result.endless) lines.push("Endless level cleared.");
      else lines.push(`Level ${result.level + 1} unlocked.`);
      if (result.best) lines.push("New best level!");
    } else {
      lines.push("Retry the same level.");
    }

    const actions: DialogAction[] = [];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title: result.won ? "You win!" : "AI wins",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
