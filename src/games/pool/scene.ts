/*
 * Phaser view for Pool. Rules, physics and campaign state live in
 * logic.ts/session.ts; this file draws the table and turns pointer, keyboard
 * and touch-pad input into shots.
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
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameMenuData } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BALL_COLORS,
  BR,
  FOUL_MAX,
  H,
  POCKETS,
  PR,
  W,
  WALL,
  clamp,
  findBestShot,
  groupLabel,
  groupOfSeat,
  inGroup,
  isStripe,
  raycast,
  type Ball,
  type Vec,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import type { PoolOnline } from "./online";
import { PoolSession, type PoolMode, type PoolRoundResult } from "./session";

const C = cartridge("pool");
const BACKGROUND = MIX.night;

/* Billiard room: wooden rail, green felt, black pockets, all VGA steps. */
const RAIL = MIX.brown;
const RAIL_LIGHT = MIX.brownLight;
const RAIL_DARK = MIX.deepMaroon;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const POCKET = VGA.black;
const POCKET_LIP = MIX.deepMaroon;
const AIM = VGA.white;
const POWER = C.reward;
const CHALK = C.accent;
const CUE_SHAFT = MIX.brownLight;
const CUE_WRAP = MIX.deepMaroon;
const CUE_BUTT = MIX.brown;

const HUD_INTERVAL_MS = 150;
const RESULT_DELAY_MS = 700;

/** Vertical power gauge on the left rail, in board units. */
const GAUGE = { x: 5, y: 48, w: 10, h: H - 96 } as const;
const HUD_HEIGHT = 26;
const HUD_GAP = 6;
const HUD_LABELS = ["TURN", "SHOTS", "FOULS"] as const;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  maroon: hex(VGA.maroon),
} as const;

/* Curated VGA tones per ball: nearest-colour snapping alone turns 2 teal and 6 gray. */
const BALL_TONES: Readonly<Record<number, number>> = {
  1: VGA.yellow,
  2: VGA.blue,
  3: VGA.red,
  4: VGA.purple,
  5: MIX.brownLight,
  6: VGA.lime,
  7: MIX.brown,
  9: VGA.yellow,
  10: VGA.blue,
  11: VGA.red,
  12: VGA.purple,
  13: MIX.brownLight,
  14: VGA.lime,
  15: MIX.brown,
};

/* 3x5 bitmap digits: ball numbers stay chunky instead of sub-12px text. */
const DIGIT_ROWS: Readonly<Record<string, readonly string[]>> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "010", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
};

type HeldKey = "rotL" | "rotR" | "powU" | "powD" | "fine";

export interface PoolSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onMenu: () => void;
}

interface AimState {
  angle: number;
  power: number;
  visible: boolean;
  init: boolean;
}

export class PoolScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PoolSceneHooks;
  readonly session: PoolSession;
  online: PoolOnline | null = null;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private backdropGfx: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private tableGfx: Phaser.GameObjects.Graphics | null = null;
  private ballGfx: Phaser.GameObjects.Graphics | null = null;
  private aimGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private boardScale = 1;
  private boardX = 0;
  private boardY = 0;

  private aim: AimState = { angle: 0, power: 0.5, visible: false, init: false };
  private held: Record<HeldKey, boolean> = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
  private dragging = false;
  private dragMoved = false;
  private dragType = "mouse";
  private downPoint: Vec | null = null;
  private padVisible = false;
  private padRepeat = new Map<string, number>();
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hudAccumulator = 0;
  private resultPending: PoolRoundResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: PoolSceneHooks) {
    super("pool");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PoolSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.handleEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "pool-wall", BACKGROUND, MIX.deepTeal, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
    this.backdropGfx = this.add.graphics().setDepth(1);
    this.boardLayer = this.add.container(0, 0).setDepth(2);
    this.tableGfx = this.add.graphics();
    this.ballGfx = this.add.graphics();
    this.aimGfx = this.add.graphics();
    this.boardLayer.add([this.tableGfx, this.ballGfx, this.aimGfx]);

    this.hudGfx = this.add.graphics().setDepth(3);
    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, TEXT.muted, { bold: true }))
          .setOrigin(0, 0.5)
          .setDepth(4),
      );
      this.hudValues.push(
        this.add.text(0, 0, "-", pixelTextStyle(14, TEXT.black, { bold: true })).setOrigin(1, 0.5).setDepth(4),
      );
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawTable();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      window.removeEventListener("blur", this.onBlur);
    });
  }

  update(_time: number, delta: number): void {
    if (this.shell.isMainMenuOpen()) return;
    const dt = Math.min(0.05, delta / 1000);
    this.pollPad(delta);
    if (!this.frozen()) {
      if (this.online) this.online.update();
      else this.session.advance(dt);
      this.applyHeldAim(dt);
    }
    this.renderBalls();
    this.renderAim();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
    this.scheduleAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setOnline(online: PoolOnline): void {
    this.online = online;
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.aiTimer?.remove(false);
      this.aiTimer = null;
      this.scene.pause();
    } else {
      this.scene.resume();
      this.scheduleAi();
    }
  }

  restartLevel(): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.session.restart();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Pause menu: wipes progress and starts a brand-new run at level 1. */
  newGame(): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearAiTimer();
    this.session.newGame();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  nextLevel(): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.session.next();
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.online) return;
    this.shell.hideDialog("result");
    this.clearAiTimer();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.online) {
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

  /** Cheat: snap the aim to the best available pot. */
  autoAim(): boolean {
    const shot = this.session.hint();
    if (!shot) return false;
    this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
    return true;
  }

  get cheats(): PoolSession["cheats"] {
    return this.session.cheats;
  }

  toggleCheat(key: "guide" | "slow" | "noFoul"): boolean {
    return this.session.toggleCheat(key);
  }

  cheatPot(): void {
    if (this.session.cheatPot()) this.updateHud();
  }

  cheatWin(): void {
    if (this.session.cheatWin()) this.updateHud();
  }

  resetFouls(): void {
    this.session.resetFouls();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen() ||
      this.shell.isRoomLobbyOpen()
    );
  }

  private canAim(): boolean {
    if (this.frozen()) return false;
    if (this.online) {
      const state = this.online.state;
      return state.phase === "aim" && state.turn === this.online.seat;
    }
    return this.session.canAim;
  }

  private balls(): Ball[] {
    return this.online ? this.online.state.balls : this.session.currentBalls;
  }

  private clearAiTimer(): void {
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
  }

  private scheduleAi(): void {
    const active = this.session.needsAi && !this.frozen();
    if (active) {
      if (!this.aiTimer) {
        this.aiTimer = this.time.delayedCall(900, () => {
          this.aiTimer = null;
          if (!this.session.needsAi || this.frozen()) {
            this.scheduleAi();
            return;
          }
          if (this.session.botShoot()) this.updateHud();
        });
      }
      return;
    }
    this.clearAiTimer();
  }

  private resetAim(): void {
    this.aim = { angle: 0, power: 0.5, visible: false, init: false };
    this.held = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
    this.dragging = false;
    this.dragMoved = false;
    this.downPoint = null;
  }

  private begin(mode: PoolMode, level: number): void {
    this.clearAiTimer();
    this.session.start(mode, level);
    this.resetAim();
    this.updateHud();
    this.scheduleAi();
  }

  menuData(): GameMenuData {
    const unlocked = this.session.levelIndex;
    const actions: GameMenuData["actions"] = [];
    if (unlocked > 1) {
      actions.push({
        id: "continue",
        label: `Continue L${unlocked}`,
        primary: true,
        onSelect: () => this.begin("solo", unlocked),
      });
      actions.push({ id: "solo-1", label: "Solo from L1", onSelect: () => this.begin("solo", 1) });
    } else {
      actions.push({
        id: "solo",
        label: "Play solo",
        primary: true,
        onSelect: () => this.begin("solo", 1),
      });
    }
    actions.push({ id: "bot", label: "Vs bot", onSelect: () => this.begin("bot", unlocked) });
    actions.push({ id: "help", label: "How to play", keepOpen: true, onSelect: () => this.hooks.onHelp() });

    return {
      eyebrow: "Casual",
      title: "Pool - mini 8-ball",
      tagline:
        "100-level campaign plus endless from 101. Pot every ball in your group, then the 8-ball before the shot limit runs out.",
      badges: ["Solo", "Vs Bot", "Room"],
      stats: [
        { label: "LEVEL", value: String(unlocked) },
        { label: "BEST", value: String(this.session.bestLevel ?? 0) },
      ],
      actions,
      note: "Solo: stripes jadi penghalang. Foul karena scratch atau memotong stripe.",
    };
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const hudReserve = HUD_HEIGHT + HUD_GAP + 3;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const usableHeight = Math.max(120, height - hudReserve - padReserve);
    const scale = Math.min((width - margin * 2) / W, (usableHeight - margin * 2) / H);
    this.boardScale = Math.max(0.1, scale);
    this.boardX = Math.round((width - W * this.boardScale) / 2);
    this.boardY = Math.round(hudReserve + (usableHeight - H * this.boardScale) / 2);
    this.boardLayer?.setPosition(this.boardX, this.boardY).setScale(this.boardScale);
    this.wall?.setSize(width, height);
    this.drawBackdrop();
    this.drawHud(width);
  }

  private toBoard(pointer: Phaser.Input.Pointer): Vec {
    return {
      x: (pointer.x - this.boardX) / this.boardScale,
      y: (pointer.y - this.boardY) / this.boardScale,
    };
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawBackdrop(): void {
    const g = this.backdropGfx;
    if (!g) return;
    g.clear();
    hardShadow(
      g,
      this.boardX,
      this.boardY,
      Math.round(W * this.boardScale),
      Math.round(H * this.boardScale),
      4,
      VGA.black,
    );
  }

  /** Screen-space scoreboard: a silver OS plaque with sunken wells. */
  private drawHud(width: number): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const plateW = Math.max(200, Math.min(width - 12, 520));
    const plateX = Math.round((width - plateW) / 2);
    const plateY = 3;
    hardShadow(g, plateX, plateY, plateW, HUD_HEIGHT, 2, VGA.black);
    bevelRect(g, plateX, plateY, plateW, HUD_HEIGHT, {
      fill: VGA.silver,
      light: VGA.white,
      dark: MIX.inkMuted,
      thickness: 2,
    });

    const gap = 4;
    const innerX = plateX + 6;
    const innerW = plateW - 12;
    const wellY = plateY + 4;
    const wellH = HUD_HEIGHT - 8;
    const shares = [0.3, 0.4, 0.3] as const;
    const free = innerW - gap * (shares.length - 1);
    let x = innerX;
    shares.forEach((share, index) => {
      const wellW = Math.floor(free * share);
      wellRect(g, x, wellY, wellW, wellH, VGA.white, {
        thickness: 1,
        light: VGA.white,
        dark: MIX.inkMuted,
      });
      const midY = Math.round(wellY + wellH / 2);
      this.hudLabels[index]?.setPosition(x + 4, midY);
      this.hudValues[index]?.setPosition(x + wellW - 4, midY);
      x += wellW + gap;
    });
  }

  private drawTable(): void {
    const g = this.tableGfx;
    if (!g) return;
    g.clear();

    // Wooden rail around the whole table.
    bevelRect(g, 0, 0, W, H, { fill: RAIL, light: RAIL_LIGHT, dark: RAIL_DARK, thickness: 6 });
    for (let x = 34; x < W - 34; x += 18) {
      const row = 4 + (Math.floor(x / 18) % 3);
      pixelRect(g, x, row, 10, 1, RAIL_DARK);
      pixelRect(g, x + 5, H - row - 1, 10, 1, RAIL_DARK);
    }
    for (let y = 34; y < H - 34; y += 18) {
      const col = 4 + (Math.floor(y / 18) % 3);
      pixelRect(g, W - col - 1, y, 1, 10, RAIL_DARK);
    }

    // Sunken groove that seats the felt.
    bevelRect(g, WALL - 8, WALL - 8, W - (WALL - 8) * 2, H - (WALL - 8) * 2, {
      raised: false,
      fill: RAIL_DARK,
      light: RAIL_LIGHT,
      dark: VGA.black,
      thickness: 2,
    });
    // Cushion ring: the padded lip the balls bounce off.
    bevelRect(g, WALL - 4, WALL - 4, W - (WALL - 4) * 2, H - (WALL - 4) * 2, {
      fill: FELT_DEEP,
      light: FELT,
      dark: VGA.black,
      thickness: 4,
    });
    // Felt: a dithered green well.
    ditherFill(g, WALL, WALL, W - WALL * 2, H - WALL * 2, FELT, FELT_DEEP, DITHER.check25, 4);
    bevelRect(g, WALL, WALL, W - WALL * 2, H - WALL * 2, {
      raised: false,
      light: FELT,
      dark: VGA.black,
      thickness: 1,
    });

    // Head string and spotted markers.
    const stringX = WALL + 60;
    for (let y = WALL + 12; y < H - WALL - 12; y += 9) pixelRect(g, stringX, y, 1, 4, FELT_DEEP);
    pixelEllipse(g, stringX, Math.round(H / 2), 2, 2, VGA.white);
    pixelEllipse(g, Math.round(W - WALL - 60), Math.round(H / 2), 2, 2, VGA.white);

    // Rail sights.
    for (const x of [Math.round(W * 0.25), Math.round(W * 0.75)]) {
      this.diamond(g, x, 5);
      this.diamond(g, x, H - 7);
    }
    for (const y of [Math.round(H * 0.25), Math.round(H * 0.75)]) {
      this.diamond(g, W - 7, y);
    }

    // Left rail holds the power gauge instead of sights.
    this.drawGaugeWell(g);

    // Pockets last so their lips sit over rail and felt.
    for (const pocket of POCKETS) this.drawPocket(g, pocket.x, pocket.y);
  }

  private diamond(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x - 1, y + 1, 3, 1, RAIL_DARK);
    pixelRect(g, x, y + 2, 1, 1, RAIL_DARK);
    pixelRect(g, x - 1, y, 3, 1, VGA.white);
    pixelRect(g, x, y - 1, 1, 3, VGA.white);
  }

  private drawGaugeWell(g: Phaser.GameObjects.Graphics): void {
    wellRect(g, GAUGE.x, GAUGE.y, GAUGE.w, GAUGE.h, MIX.night, {
      thickness: 1,
      light: RAIL_LIGHT,
      dark: VGA.black,
    });
    for (let y = GAUGE.y + 8; y < GAUGE.y + GAUGE.h - 6; y += 12) {
      pixelRect(g, GAUGE.x + 2, y, GAUGE.w - 4, 1, MIX.deepGray);
    }
  }

  private drawPocket(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const x = Math.round(cx);
    const y = Math.round(cy);
    // Wooden lip, then the sunken mouth: shadow top-left, glint bottom-right.
    pixelEllipse(g, x, y, PR + 2, PR + 2, RAIL_DARK);
    pixelEllipse(g, x, y, PR, PR, POCKET_LIP);
    this.arc(g, x, y, PR, PR, Math.PI * 0.85, Math.PI * 1.6, VGA.black);
    this.arc(g, x, y, PR, PR, Math.PI * 0.02, Math.PI * 0.55, RAIL_LIGHT);
    // The hole itself.
    pixelEllipse(g, x, y, PR - 3, PR - 3, POCKET);
    pixelEllipseOutline(g, x, y, PR - 3, PR - 3, MIX.deepGray, 1);
    this.arc(g, x, y, PR - 5, PR - 5, Math.PI * 0.9, Math.PI * 1.5, MIX.deepGray);
  }

  private renderBalls(): void {
    const g = this.ballGfx;
    if (!g) return;
    g.clear();
    for (const ball of this.balls()) this.drawBall(g, ball);
  }

  private drawBall(g: Phaser.GameObjects.Graphics, ball: Ball): void {
    const x = Math.round(ball.x);
    const y = Math.round(ball.y);
    const r = 8;
    const cue = ball.n === 0;
    const stripe = !cue && isStripe(ball.n);
    const base =
      cue || ball.n === 8
        ? VGA.white
        : (BALL_TONES[ball.n] ?? snapToPalette(BALL_COLORS[ball.n] ?? "#ffffff"));
    const body = ball.n === 8 ? VGA.black : cue ? VGA.white : base;
    const darkRim = cue ? MIX.inkMuted : ball.n === 8 ? MIX.inkMuted : VGA.black;

    // Hard contact shadow, then the ball body.
    pixelEllipse(g, x + 2, y + 2, r - 1, r - 2, VGA.black);
    if (stripe) {
      pixelEllipse(g, x, y, r, r, VGA.white);
      for (let dy = -3; dy <= 3; dy += 1) {
        const span = Math.floor(r * Math.sqrt(Math.max(0, 1 - (dy * dy) / (r * r))));
        pixelRect(g, x - span, y + dy, span * 2 + 1, 1, body);
      }
    } else {
      pixelEllipse(g, x, y, r, r, body);
    }

    // Round bevel: shade lower-right, gloss upper-left, one-pixel outline.
    this.arc(g, x, y, r - 1, r - 1, Math.PI * 0.1, Math.PI * 0.55, darkRim);
    this.arc(g, x, y, r - 2, r - 2, Math.PI * 1.1, Math.PI * 1.55, VGA.white);
    pixelEllipseOutline(g, x, y, r, r, MIX.deepGray, 1);
    pixelRect(g, x - 4, y - 5, 2, 1, VGA.white);
    pixelRect(g, x - 5, y - 4, 1, 1, VGA.white);

    if (cue) {
      pixelRect(g, x - 1, y - 1, 2, 2, VGA.red);
      return;
    }

    // Number pip: a white disc with bitmap digits.
    const pip = ball.n >= 10 ? 5 : 4;
    pixelEllipse(g, x, y, pip, pip, VGA.white);
    pixelEllipseOutline(g, x, y, pip, pip, MIX.inkMuted, 1);
    this.stampNumber(g, ball.n, x, y);
  }

  private stampNumber(g: Phaser.GameObjects.Graphics, n: number, cx: number, cy: number): void {
    const text = String(n);
    const step = 4;
    const start = cx - ((text.length - 1) * step) / 2;
    for (let index = 0; index < text.length; index += 1) {
      const rows = DIGIT_ROWS[text[index] ?? ""];
      if (rows) stampSprite(g, rows, { "1": VGA.black }, start + index * step, cy, 1);
    }
  }

  private renderAim(): void {
    const g = this.aimGfx;
    if (!g) return;
    g.clear();
    if (!this.aim.visible || !this.canAim()) return;
    const cue = this.balls().find((ball) => ball.n === 0);
    if (!cue) return;
    const dx = Math.cos(this.aim.angle);
    const dy = Math.sin(this.aim.angle);
    this.drawCue(g, cue, dx, dy);

    const sx = cue.x + dx * (BR + 2);
    const sy = cue.y + dy * (BR + 2);
    if (!this.online && this.session.cheats.guide) {
      const cast = raycast(cue, { x: dx, y: dy }, this.balls());
      this.dotLine(g, sx, sy, cast.x, cast.y, AIM);
      pixelEllipseOutline(g, Math.round(cast.x), Math.round(cast.y), Math.round(BR), Math.round(BR), AIM, 1);
      if (cast.ball) {
        let ux = cast.ball.x - cast.x;
        let uy = cast.ball.y - cast.y;
        const length = Math.hypot(ux, uy) || 1;
        ux /= length;
        uy /= length;
        this.dotLine(g, cast.ball.x, cast.ball.y, cast.ball.x + ux * 36, cast.ball.y + uy * 36, POWER);
      }
    } else {
      const length = 40 + this.aim.power * 120;
      this.dotLine(g, sx, sy, cue.x + dx * length, cue.y + dy * length, AIM);
      pixelEllipse(g, Math.round(cue.x + dx * length), Math.round(cue.y + dy * length), 2, 2, AIM);
    }

    this.drawPowerGauge(g);
  }

  /** Stepped pixel dots instead of an antialiased dashed line. */
  private dotLine(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    for (let t = 4; t < length; t += 8) {
      const size = Math.floor(t / 8) % 2 === 0 ? 2 : 1;
      pixelRect(g, Math.round(x1 + ux * t), Math.round(y1 + uy * t), size, size, color);
    }
  }

  private drawCue(
    g: Phaser.GameObjects.Graphics,
    cue: Ball,
    dx: number,
    dy: number,
  ): void {
    const pull = 6 + this.aim.power * 14;
    const bx = cue.x - dx * (BR + pull);
    const by = cue.y - dy * (BR + pull);
    const length = 96;
    const shaft = length - 26;
    pixelLine(g, bx, by, bx - dx * shaft, by - dy * shaft, CUE_SHAFT, 2);
    pixelLine(
      g,
      bx - dx * shaft,
      by - dy * shaft,
      bx - dx * (shaft + 12),
      by - dy * (shaft + 12),
      CUE_WRAP,
      2,
    );
    pixelLine(
      g,
      bx - dx * (shaft + 12),
      by - dy * (shaft + 12),
      bx - dx * length,
      by - dy * length,
      CUE_BUTT,
      3,
    );
    pixelLine(g, bx, by, bx + dx * 4, by + dy * 4, CHALK, 2);
  }

  private drawPowerGauge(g: Phaser.GameObjects.Graphics): void {
    const innerX = GAUGE.x + 3;
    const innerY = GAUGE.y + 3;
    const innerW = GAUGE.w - 6;
    const innerH = GAUGE.h - 6;
    const lit = Math.round(innerH * clamp(this.aim.power, 0, 1));
    for (let i = 0; i < lit; i += 4) {
      const height = Math.min(3, lit - i);
      const fraction = (i + height / 2) / innerH;
      const color = fraction > 0.8 ? VGA.red : fraction > 0.55 ? VGA.yellow : VGA.lime;
      pixelRect(g, innerX, innerY + innerH - i - height, innerW, height, color);
    }
    pixelRect(g, GAUGE.x - 1, innerY + innerH - lit, GAUGE.w + 2, 1, VGA.white);
  }

  /** Chunky ellipse arc made of single pixels; angles in radians, 0 = right. */
  private arc(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    from: number,
    to: number,
    color: number,
  ): void {
    const px = Math.round(cx);
    const py = Math.round(cy);
    const a = Math.max(1, Math.round(rx));
    const b = Math.max(1, Math.round(ry));
    const steps = Math.max(6, Math.ceil(Math.abs(to - from) * Math.max(a, b)));
    g.fillStyle(color, 1);
    for (let i = 0; i <= steps; i += 1) {
      const angle = from + ((to - from) * i) / steps;
      g.fillRect(px + Math.round(Math.cos(angle) * a), py + Math.round(Math.sin(angle) * b), 1, 1);
    }
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
    window.addEventListener("blur", this.onBlur);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (point.x < 0 || point.y < 0 || point.x > W || point.y > H) return;
    this.dragging = true;
    this.dragMoved = false;
    this.dragType = pointer.wasTouch ? "touch" : "mouse";
    this.downPoint = point;
    this.aimFromPoint(point, true);
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.canAim()) return;
    const point = this.toBoard(pointer);
    if (this.dragging) {
      if (this.downPoint && Math.hypot(point.x - this.downPoint.x, point.y - this.downPoint.y) > 6) {
        this.dragMoved = true;
      }
      this.aimFromPoint(point, true);
    } else if (!pointer.wasTouch) {
      this.aimFromPoint(point, false);
    }
  }

  private onPointerUp(): void {
    if (!this.dragging) return;
    this.dragging = false;
    if (this.canAim() && (this.dragType === "mouse" || this.dragMoved)) this.fire();
  }

  private aimFromPoint(point: Vec, withPower: boolean): void {
    const cue = this.balls().find((ball) => ball.n === 0);
    if (!cue) return;
    const dx = point.x - cue.x;
    const dy = point.y - cue.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 2) return;
    this.aim.angle = Math.atan2(dy, dx);
    this.aim.init = true;
    if (withPower) this.aim.power = clamp((distance - 10) / 170, 0.05, 1);
    this.aim.visible = true;
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const code = event.code;
    if (code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.frozen()) return;
    if (code === "KeyI") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "ShiftLeft" || code === "ShiftRight") {
      this.held.fine = true;
      return;
    }
    if (!this.session.canAim) return;
    const map: Record<string, HeldKey | undefined> = {
      ArrowLeft: "rotL",
      KeyA: "rotL",
      ArrowRight: "rotR",
      KeyD: "rotR",
      ArrowUp: "powU",
      KeyW: "powU",
      ArrowDown: "powD",
      KeyS: "powD",
    };
    const key = map[code];
    if (key) {
      event.preventDefault();
      this.held[key] = true;
      this.ensureAim();
      this.aim.visible = true;
      return;
    }
    if (code === "Space" || code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.fire();
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (event.code === "ShiftLeft" || event.code === "ShiftRight") this.held.fine = false;
    const map: Record<string, HeldKey | undefined> = {
      ArrowLeft: "rotL",
      KeyA: "rotL",
      ArrowRight: "rotR",
      KeyD: "rotR",
      ArrowUp: "powU",
      KeyW: "powU",
      ArrowDown: "powD",
      KeyS: "powD",
    };
    const key = map[event.code];
    if (key) this.held[key] = false;
  }

  private readonly onBlur = (): void => {
    this.held = { rotL: false, rotR: false, powU: false, powD: false, fine: false };
  };

  private applyHeldAim(dt: number): void {
    if (!this.canAim()) return;
    let rotate = 0;
    let power = 0;
    if (this.held.rotL) rotate -= 1;
    if (this.held.rotR) rotate += 1;
    if (this.held.powU) power += 1;
    if (this.held.powD) power -= 1;
    if (!rotate && !power) return;
    this.ensureAim();
    this.aim.angle += rotate * (this.held.fine ? 0.4 : 1.7) * dt;
    this.aim.power = clamp(this.aim.power + power * 0.85 * dt, 0.05, 1);
    this.aim.visible = true;
  }

  private pollPad(delta: number): void {
    if (this.frozen()) {
      this.padRepeat.clear();
      return;
    }
    const repeatable = new Set(["left", "right", "up", "down"]);
    for (const control of ["left", "right", "up", "down", "hint", "shoot"]) {
      const pressed = this.shell.consumePress(0, control);
      const down = this.shell.isControlDown(0, control);
      if (pressed) {
        this.actPad(control);
        if (repeatable.has(control)) this.padRepeat.set(control, 260);
      } else if (down && repeatable.has(control)) {
        const remaining = (this.padRepeat.get(control) ?? 0) - delta;
        if (remaining <= 0) {
          this.actPad(control);
          this.padRepeat.set(control, 90);
        } else {
          this.padRepeat.set(control, remaining);
        }
      } else if (!down) {
        this.padRepeat.delete(control);
      }
    }
  }

  private actPad(control: string): void {
    switch (control) {
      case "left":
        this.rotateAim(-0.06);
        break;
      case "right":
        this.rotateAim(0.06);
        break;
      case "up":
        this.adjustPower(0.05);
        break;
      case "down":
        this.adjustPower(-0.05);
        break;
      case "hint":
        this.useHint();
        break;
      case "shoot":
        this.fire();
        break;
      default:
        break;
    }
  }

  private ensureAim(): void {
    if (this.aim.init) return;
    const balls = this.balls();
    const cue = balls.find((ball) => ball.n === 0);
    if (!cue) return;
    let targets = balls.filter((ball) => inGroup(ball.n, groupOfSeat(this.online?.seat ?? 0)));
    if (!targets.length) targets = balls.filter((ball) => ball.n === 8);
    if (!targets.length) {
      this.aim.init = true;
      return;
    }
    let target = targets[0];
    let nearest = Infinity;
    for (const ball of targets) {
      const distance = (ball.x - cue.x) ** 2 + (ball.y - cue.y) ** 2;
      if (distance < nearest) {
        nearest = distance;
        target = ball;
      }
    }
    if (!target) return;
    this.aim.angle = Math.atan2(target.y - cue.y, target.x - cue.x);
    this.aim.init = true;
  }

  private rotateAim(delta: number): void {
    this.ensureAim();
    this.aim.angle += delta;
    this.aim.visible = true;
  }

  private adjustPower(delta: number): void {
    this.ensureAim();
    this.aim.power = clamp(this.aim.power + delta, 0.05, 1);
    this.aim.visible = true;
  }

  private fire(): void {
    if (!this.canAim()) return;
    this.ensureAim();
    this.aim.visible = false;
    if (this.online) {
      this.online.sendLocalInput({ angle: this.aim.angle, power: this.aim.power });
      this.updateHud();
      return;
    }
    if (this.session.shoot(Math.cos(this.aim.angle), Math.sin(this.aim.angle), this.aim.power, 0)) {
      this.updateHud();
    }
  }

  private useHint(): void {
    if (!this.canAim()) return;
    if (this.online) {
      const shot = findBestShot(this.balls(), groupOfSeat(this.online.seat));
      if (shot) this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
      return;
    }
    const shot = this.session.hint();
    if (shot) {
      this.aim = { angle: shot.angle, power: shot.power, visible: true, init: true };
      this.updateHud();
    }
  }

  /* --------------------------------- panels --------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen() && !this.shell.isDialogOpen("start")) return;
    this.session.markHelpSeen();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help") || this.shell.isDialogOpen("start")) return;
    this.hooks.onCheats();
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private setHud(index: number, value: string, color: number = VGA.black): void {
    const node = this.hudValues[index];
    if (!node) return;
    node.setText(value);
    node.setColor(hex(color));
  }

  private updateHud(): void {
    if (this.online) {
      this.updateOnlineHud();
      return;
    }
    const state = this.session.state;
    this.shell.setChip("level", this.session.endless ? `${state.level}+` : `${state.level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("group", groupLabel(groupOfSeat(0)));
    const balls = this.session.currentBalls;
    this.shell.setChip("left", String(balls.filter((ball) => inGroup(ball.n, groupOfSeat(0))).length));
    this.shell.setChip("fouls", `${state.fouls[0]}/${state.foulLimit || FOUL_MAX}`);
    this.shell.setChip("shots", `${state.shots[0]}/${state.shotLimit || "\u221e"}`);
    this.shell.setChip("best", this.session.bestLevel > 0 ? `Lv ${this.session.bestLevel}` : "0");
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("note", shorten(state.msg, 44));

    const you = state.mode === "solo" || state.turn === 0;
    const turn = state.winner !== null ? "END" : state.phase === "shooting" ? "..." : you ? "YOU" : "BOT";
    this.setHud(0, turn, you ? VGA.navy : VGA.maroon);
    this.setHud(1, `${state.shots[0]}/${state.shotLimit || "\u221e"}`);
    this.setHud(2, `${state.fouls[0]}/${state.foulLimit || FOUL_MAX}`);
  }

  private updateOnlineHud(): void {
    const online = this.online;
    if (!online) return;
    const state = online.state;
    const seat = online.seat;
    this.shell.setChip("level", "Online");
    this.shell.setChip("group", groupLabel(state.groups[seat]));
    this.shell.setChip("left", String(state.remaining[seat]));
    this.shell.setChip("fouls", `${state.fouls[seat]}/${FOUL_MAX}`);
    this.shell.setChip("shots", "\u2013");
    this.shell.setChip("best", "\u2013");
    this.shell.setChip("status", this.onlineStatusText());
    const note = state.reason || (state.turn === seat ? "Your turn" : "Opponent's turn");
    this.shell.setChip("note", shorten(note, 44));

    this.setHud(0, state.over ? "END" : state.turn === seat ? "YOU" : "OPP", state.turn === seat ? VGA.navy : VGA.maroon);
    this.setHud(1, "\u2013");
    this.setHud(2, `${state.fouls[seat]}/${FOUL_MAX}`);
  }

  private onlineStatusText(): string {
    const online = this.online;
    if (!online) return "";
    const state = online.state;
    if (state.over) return state.winner === online.seat ? "You win!" : "You lose";
    if (state.phase === "shooting") return "Balls moving";
    return state.turn === online.seat ? "Your turn" : "Opponent";
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.winner !== null) return "Finished";
    if (state.phase === "shooting") return "Balls moving";
    if (state.mode === "bot" && state.turn === 1) return "Bot thinking";
    return "Your turn";
  }

  /* --------------------------------- result --------------------------------- */

  private handleEnd(result: PoolRoundResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: PoolRoundResult): void {
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Level failed";
    const parts = [`Level ${result.level} - ${result.name}.`];
    if (result.won) {
      parts.push(
        `Cleared with ${result.shots} shot${result.shots === 1 ? "" : "s"} and ${result.fouls} foul${result.fouls === 1 ? "" : "s"}.`,
      );
    } else if (result.reason) {
      parts.push(result.reason);
    }
    if (result.best) parts.push("New best level!");
    else if (result.assisted) parts.push("Hint or cheat used - best level not saved.");
    if (result.campaignComplete) parts.push("Endless levels are unlocked.");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    actions.push({
      label: result.won ? "Replay" : "Try again",
      variant: result.won ? undefined : "primary",
      onClick: () => this.restartLevel(),
    });
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

function shorten(value: string, max: number): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}\u2026`;
}
