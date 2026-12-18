/*
 * Phaser view for Balloon Pop. All rules live in logic.ts/session.ts; this
 * file draws the 480x640 board as an OS 9x pixel window - a silver frame, a
 * banded VGA sky, chunky balloon sprites, stepped pop shards and sunken HUD
 * wells - and turns pointer/keyboard/pad input into pops.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BOARD_HEIGHT,
  BOARD_WIDTH,
  LIVES,
  SIZES,
  type Balloon,
  type BalloonColor,
  balloonPosition,
  isBalloonActive,
  laneX,
  lifeMs,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BalloonPopSession, levelLabel, type LevelResult } from "./session";

const C = cartridge("balloon-pop");

/* OS 9x chrome plus the sky cartridge: silver machine, navy title, VGA dusk. */
const COL = {
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  silverLight: MIX.silverLight,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  reward: C.reward,
  danger: C.danger,
  ok: VGA.green,
  okLight: VGA.lime,
  bad: VGA.maroon,
  badLight: VGA.red,
  skyTop: C.fieldDeep,
  skyMid: C.field,
  skyLow: MIX.deepTeal,
  horizon: VGA.teal,
} as const;

/** Balloon data colours mapped onto the VGA steps (logic.ts stays untouched). */
const BALLOON_ART: Record<BalloonColor, { fill: number; dark: number }> = {
  red: { fill: VGA.red, dark: VGA.maroon },
  blue: { fill: VGA.blue, dark: VGA.navy },
  yellow: { fill: VGA.yellow, dark: VGA.olive },
  green: { fill: VGA.lime, dark: VGA.green },
  purple: { fill: VGA.magenta, dark: VGA.purple },
};

/* Board-space layout: one silver window with a title bar, HUD, sky and keys. */
const FRAME = { x: 4, y: 4, w: 472, h: 632 } as const;
const TITLE = { x: 8, y: 8, w: 464, h: 22 } as const;
const HUD_X = 8;
const HUD_Y = 34;
const HUD_H = 24;
const HUD_GAP = 4;
const HUD_W = 464;
const HUD_CELL = Math.floor((HUD_W - HUD_GAP * 3) / 4);
const SKY = { x: 8, y: 62, w: 464, h: 542 } as const;
const SKY_INNER = { x: SKY.x + 2, y: SKY.y + 2, w: SKY.w - 4, h: SKY.h - 4 } as const;
const FOOTER_Y = 608;
const LANE_KEY_Y = 611;

const TITLE_ICON = [
  "..YY..",
  ".YHYY.",
  "YYHYYY",
  "YYYYYY",
  ".YYYY.",
  "..YY..",
  "...Y...",
  "..Y.Y..",
] as const;

const HEART_ROWS = [
  ".XX.XX.",
  "XXXXXXX",
  "XXXXXXX",
  ".XXXXX.",
  "..XXX..",
  "...X...",
] as const;

/** Static star field for the top sky band, in sky-inner coordinates. */
const STARS: ReadonlyArray<readonly [number, number, number]> = [
  [28, 24, 2],
  [72, 52, 1],
  [116, 30, 1],
  [158, 70, 2],
  [204, 40, 1],
  [248, 88, 1],
  [294, 34, 2],
  [336, 66, 1],
  [386, 28, 1],
  [424, 90, 2],
  [56, 104, 1],
  [182, 118, 1],
  [314, 120, 2],
  [442, 140, 1],
  [96, 142, 1],
];

/** Four-frame stepped easing: pixel motion never interpolates smoothly. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function hudCellX(index: number): number {
  return HUD_X + index * (HUD_CELL + HUD_GAP);
}

interface BalloonNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  ringColor: number | null;
  badge: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
  radius: number;
}

export interface BalloonPopSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Balloon Pop; rules and campaign state live in logic/session. */
export class BalloonPopScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BalloonPopSceneHooks;
  private readonly session: BalloonPopSession;
  private readonly nodes = new Map<number, BalloonNode>();

  private board: Phaser.GameObjects.Container | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private sky: Phaser.GameObjects.Graphics | null = null;
  private laneCursor: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private laneKeys: Phaser.GameObjects.Graphics | null = null;
  private balloonLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private maskShape: Phaser.GameObjects.Graphics | null = null;

  private notice: Phaser.GameObjects.Container | null = null;
  private noticeG: Phaser.GameObjects.Graphics | null = null;
  private noticeText: Phaser.GameObjects.Text | null = null;
  private noticeTween: Phaser.Tweens.Tween | null = null;
  private toastG: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  private titleMeta: Phaser.GameObjects.Text | null = null;
  private hudScore: Phaser.GameObjects.Text | null = null;
  private hudTarget: Phaser.GameObjects.Text | null = null;
  private hudTime: Phaser.GameObjects.Text | null = null;
  private laneLabels: Phaser.GameObjects.Text[] = [];

  private elapsed = 0;
  private shownSeconds = -1;
  private pendingNotice = true;
  private hintId = -1;
  private hintUntil = 0;
  private selectedLane = 0;

  constructor(shell: GameShell, hooks: BalloonPopSceneHooks) {
    super("balloon-pop");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BalloonPopSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  get auto(): boolean {
    return this.session.auto;
  }

  get reveal(): boolean {
    return this.session.reveal;
  }

  get shield(): boolean {
    return this.session.turn.shield;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.skyTop);

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    this.board = this.add.container(0, 0);
    this.chrome = this.add.graphics();
    this.sky = this.add.graphics();
    this.laneCursor = this.add.graphics();
    this.hudG = this.add.graphics();
    this.laneKeys = this.add.graphics();
    const labels = this.add.container(0, 0);
    this.balloonLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);

    const titleText = this.add
      .text(TITLE.x + 24, TITLE.y + 11, "BALLOON POP", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(TITLE.x + TITLE.w - 6, TITLE.y + 11, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(1, 0.5);

    const hudLabels = ["SCORE", "TARGET", "TIME", "LIVES"] as const;
    const hudLabelText = hudLabels.map((label, index) =>
      this.add
        .text(hudCellX(index) + 5, HUD_Y + 4, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0, 0),
    );
    this.hudScore = this.add
      .text(hudCellX(0) + HUD_CELL - 5, HUD_Y + 4, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0);
    this.hudTarget = this.add
      .text(hudCellX(1) + HUD_CELL - 19, HUD_Y + 4, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0);
    this.hudTime = this.add
      .text(hudCellX(2) + HUD_CELL - 5, HUD_Y + 4, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0);

    this.laneLabels = Array.from({ length: 7 }, (_, lane) =>
      this.add
        .text(laneX(lane), LANE_KEY_Y + 9, String(lane + 1), pixelTextStyle(14, hex(COL.ink), { bold: true }))
        .setOrigin(0.5),
    );
    labels.add(this.laneLabels);

    this.noticeG = this.add.graphics();
    this.noticeText = this.add
      .text(6, 0, "", pixelTextStyle(14, hex(VGA.white), { bold: true }))
      .setOrigin(0.5);
    this.notice = this.add
      .container(BOARD_WIDTH / 2, 78, [this.noticeG, this.noticeText])
      .setAlpha(0);

    this.toastG = this.add.graphics().setVisible(false);
    this.toastText = this.add
      .text(BOARD_WIDTH / 2 + 7, 564, "", {
        ...pixelTextStyle(14, hex(COL.ink), { bold: true }),
        align: "center",
        wordWrap: { width: 178 },
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.board.add([
      this.chrome,
      this.sky,
      this.laneCursor,
      this.hudG,
      this.laneKeys,
      labels,
      ...hudLabelText,
      this.hudScore,
      this.hudTarget,
      this.hudTime,
      titleText,
      this.titleMeta,
      this.balloonLayer,
      this.fxLayer,
      this.notice,
      this.toastG,
      this.toastText,
    ]);

    this.maskShape = this.make.graphics({}, false);
    const mask = this.maskShape.createGeometryMask();
    this.balloonLayer.setMask(mask);
    this.fxLayer.setMask(mask);

    this.drawChrome();
    this.drawSky();
    this.drawLaneCursor();
    this.drawLaneKeys();
    this.layout();
    this.updateHud();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.handleShutdown, this);

    if (!this.session.seenHelp) {
      this.session.markHelpSeen();
      this.hooks.onHelp();
    }
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;
    this.elapsed += Math.min(delta, 100);
    if (this.pendingNotice) {
      this.pendingNotice = false;
      this.showTargetNotice();
    }
    this.syncBalloons();
    this.session.tick(this.elapsed);
    this.session.autoStep(this.elapsed);
    this.updateTimer();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.restart();
    this.resetTurn();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.session.newGame();
    this.resetTurn();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.next();
    this.resetTurn();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetTurn();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const balloon = this.session.hint(this.elapsed);
    if (!balloon) {
      this.toast("No target balloon on screen");
      return;
    }
    this.hintId = balloon.id;
    this.hintUntil = this.elapsed + 2200;
    const node = this.nodes.get(balloon.id);
    if (node) {
      this.tweens.add({
        targets: node.ring,
        alpha: 0.25,
        duration: 240,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      });
    }
    this.toast("Hint highlighted");
  }

  toggleAuto(): void {
    this.session.toggleAuto();
  }

  toggleReveal(): void {
    this.session.toggleReveal();
  }

  toggleShield(): void {
    this.session.toggleShield();
  }

  cheatScore(): void {
    this.session.addScore();
  }

  cheatLife(): void {
    this.session.addLife();
  }

  cheatTime(): void {
    this.session.addTime();
    this.shownSeconds = -1;
    this.updateTimer();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.turn.status !== "playing";
  }

  private resetTurn(): void {
    this.clearBalloons();
    this.elapsed = 0;
    this.shownSeconds = -1;
    this.hintId = -1;
    this.hintUntil = 0;
    this.pendingNotice = true;
    this.noticeTween?.stop();
    this.noticeTween = null;
    this.notice?.setAlpha(0);
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleShutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.input.keyboard?.off("keydown", this.handleKey, this);
    this.cancelResult();
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    this.noticeTween?.stop();
    this.noticeTween = null;
    this.clearBalloons();
    this.maskShape?.destroy();
    this.maskShape = null;
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    if (!this.board) return;
    const { width, height } = this.scale;
    const padding = 10;
    const factor = Math.max(
      0.05,
      Math.min((width - padding * 2) / BOARD_WIDTH, (height - padding * 2) / BOARD_HEIGHT),
    );
    this.board.setScale(factor);
    this.board.setPosition((width - BOARD_WIDTH * factor) / 2, (height - BOARD_HEIGHT * factor) / 2);
    this.updateMask(factor);
  }

  /** The sky well clips rising balloons; the mask lives in screen space. */
  private updateMask(factor: number): void {
    const shape = this.maskShape;
    const board = this.board;
    if (!shape || !board) return;
    shape.clear();
    shape.fillStyle(0xffffff, 1);
    shape.fillRect(
      Math.round(board.x + SKY_INNER.x * factor),
      Math.round(board.y + SKY_INNER.y * factor),
      Math.round(SKY_INNER.w * factor),
      Math.round(SKY_INNER.h * factor),
    );
  }

  /* ------------------------------- static art -------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    g.clear();

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, FRAME.x, FRAME.y, FRAME.w, FRAME.h, 2);
    bevelRect(g, FRAME.x, FRAME.y, FRAME.w, FRAME.h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, FRAME.x + 2, FRAME.y + 2, FRAME.w - 4, FRAME.h - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped balloon mark and a two-pixel groove.
    pixelRect(g, TITLE.x, TITLE.y, TITLE.w, TITLE.h, COL.title);
    pixelRect(g, TITLE.x, TITLE.y, TITLE.w, 1, VGA.blue);
    pixelRect(g, TITLE.x, TITLE.y + TITLE.h - 1, TITLE.w, 1, COL.titleDeep);
    pixelRect(g, TITLE.x, TITLE.y + TITLE.h, TITLE.w, 1, COL.frameDark);
    pixelRect(g, TITLE.x, TITLE.y + TITLE.h + 1, TITLE.w, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { Y: COL.reward, H: VGA.white },
      TITLE.x + 16,
      TITLE.y + 11,
      1,
    );

    // Sunken playfield well: the sky bands are painted inside it.
    wellRect(g, SKY.x, SKY.y, SKY.w, SKY.h, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Groove above the lane-key strip.
    pixelRect(g, 8, FOOTER_Y - 2, 464, 1, COL.frameDark);
    pixelRect(g, 8, FOOTER_Y - 1, 464, 1, COL.frameLight);
  }

  private drawSky(): void {
    const g = this.sky;
    if (!g) return;
    g.clear();
    const { x, y, w, h } = SKY_INNER;

    // Flat VGA bands with dithered seams; never a gradient.
    pixelRect(g, x, y, w, h, COL.skyLow);
    pixelRect(g, x, y, w, 180, COL.skyTop);
    pixelRect(g, x, y + 180, w, 180, COL.skyMid);
    ditherFill(g, x, y + 174, w, 10, COL.skyTop, COL.skyMid, DITHER.check50, 2);
    ditherFill(g, x, y + 354, w, 10, COL.skyMid, COL.skyLow, DITHER.check50, 2);
    ditherFill(g, x, y + h - 6, w, 6, COL.skyLow, COL.horizon, DITHER.check25, 2);

    for (const [sx, sy, size] of STARS) {
      pixelRect(g, x + sx, y + sy, size, size, VGA.white);
      if (size > 1) {
        pixelRect(g, x + sx - 1, y + sy, 1, 1, MIX.silverLight);
        pixelRect(g, x + sx + size, y + sy, 1, 1, MIX.silverLight);
        pixelRect(g, x + sx, y + sy - 1, 1, 1, MIX.silverLight);
        pixelRect(g, x + sx, y + sy + size, 1, 1, MIX.silverLight);
      }
    }

    this.drawCloud(g, x + 88, y + 470, 1);
    this.drawCloud(g, x + 318, y + 505, 2);
  }

  private drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, scale: number): void {
    const s = scale;
    pixelRect(g, x - 18 * s, y, 36 * s, 6 * s, MIX.silverLight);
    pixelRect(g, x - 12 * s, y - 4 * s, 14 * s, 5 * s, MIX.silverLight);
    pixelRect(g, x + 2 * s, y - 3 * s, 12 * s, 4 * s, MIX.silverLight);
    pixelRect(g, x - 22 * s, y + 2 * s, 4 * s, 4 * s, MIX.silverLight);
    pixelRect(g, x - 18 * s, y + 6 * s, 36 * s, 2 * s, VGA.silver);
  }

  private drawLaneCursor(): void {
    const g = this.laneCursor;
    if (!g) return;
    g.clear();

    // Lane ticks along the bottom edge of the sky.
    for (let lane = 0; lane < 7; lane += 1) {
      pixelRect(g, laneX(lane) - 1, SKY.y + SKY.h - 8, 2, 4, COL.frameDark);
    }

    const x = laneX(this.selectedLane);
    const top = SKY_INNER.y + 8;
    const bottom = SKY_INNER.y + SKY_INNER.h - 16;

    // Dashed selection rails in the arcade marquee yellow.
    for (let y = top; y <= bottom; y += 12) {
      pixelRect(g, x - 27, y, 2, 7, VGA.yellow);
      pixelRect(g, x + 25, y, 2, 7, VGA.yellow);
    }

    // Corner brackets and a pointer down to the lane key.
    pixelRect(g, x - 29, top - 2, 12, 2, VGA.yellow);
    pixelRect(g, x - 29, top - 2, 2, 8, VGA.yellow);
    pixelRect(g, x + 17, top - 2, 12, 2, VGA.yellow);
    pixelRect(g, x + 27, top - 2, 2, 8, VGA.yellow);
    pixelRect(g, x - 29, bottom + 8, 12, 2, VGA.yellow);
    pixelRect(g, x - 29, bottom + 2, 2, 8, VGA.yellow);
    pixelRect(g, x + 17, bottom + 8, 12, 2, VGA.yellow);
    pixelRect(g, x + 27, bottom + 2, 2, 8, VGA.yellow);
    fillPolygon(
      g,
      [
        [x - 5, bottom + 9],
        [x + 5, bottom + 9],
        [x, bottom + 15],
      ],
      VGA.yellow,
    );
  }

  private drawLaneKeys(): void {
    const g = this.laneKeys;
    if (!g) return;
    g.clear();
    for (let lane = 0; lane < 7; lane += 1) {
      const selected = lane === this.selectedLane;
      bevelRect(g, laneX(lane) - 14, LANE_KEY_Y, 28, 18, {
        fill: selected ? COL.title : COL.frame,
        light: COL.frameLight,
        dark: selected ? COL.titleDeep : COL.frameDark,
        raised: !selected,
        thickness: 2,
      });
    }
    this.laneLabels.forEach((label, lane) => {
      label.setColor(hex(lane === this.selectedLane ? VGA.white : COL.ink));
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const turn = this.session.turn;

    for (let index = 0; index < 4; index += 1) {
      wellRect(g, hudCellX(index), HUD_Y, HUD_CELL, HUD_H, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Score: segmented meter toward the level target.
    this.drawMeter(
      g,
      hudCellX(0) + 5,
      HUD_Y + 19,
      HUD_CELL - 10,
      3,
      turn.targetScore > 0 ? turn.score / turn.targetScore : 0,
      COL.ok,
    );

    // Target: swatch plus a full strip in the target colour.
    const art = BALLOON_ART[turn.target];
    pixelRect(g, hudCellX(1) + HUD_CELL - 15, HUD_Y + 8, 8, 8, art.fill);
    pixelRect(g, hudCellX(1) + HUD_CELL - 15, HUD_Y + 8, 8, 1, VGA.white);
    pixelRect(g, hudCellX(1) + HUD_CELL - 15, HUD_Y + 15, 8, 1, art.dark);
    pixelRect(g, hudCellX(1) + 5, HUD_Y + 19, HUD_CELL - 10, 3, art.fill);

    // Time: the meter steps down once per second (red in the last quarter).
    const remaining = Math.max(0, turn.turnMs - this.elapsed);
    const timeRatio = turn.turnMs > 0 ? remaining / turn.turnMs : 0;
    this.drawMeter(
      g,
      hudCellX(2) + 5,
      HUD_Y + 19,
      HUD_CELL - 10,
      3,
      timeRatio,
      timeRatio <= 0.25 ? COL.badLight : COL.title,
    );

    // Lives: chunky pixel hearts plus a three-block life strip.
    for (let index = 0; index < LIVES; index += 1) {
      const filled = index < turn.lives;
      stampSprite(
        g,
        HEART_ROWS,
        { X: filled ? VGA.red : MIX.inkMuted },
        hudCellX(3) + HUD_CELL - 12 - (LIVES - 1 - index) * 16,
        HUD_Y + 11,
        2,
      );
    }
    for (let index = 0; index < LIVES; index += 1) {
      pixelRect(
        g,
        hudCellX(3) + 5 + index * 10,
        HUD_Y + 19,
        8,
        3,
        index < turn.lives ? COL.badLight : COL.silverLight,
      );
    }

    this.hudScore?.setText(`${turn.score}/${turn.targetScore}`);
    this.hudTarget?.setText(turn.target.toUpperCase());
  }

  private drawMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    ratio: number,
    color: number,
  ): void {
    pixelRect(g, x, y, width, height, COL.silverLight);
    const filled = Math.round(width * clamp(ratio, 0, 1));
    if (filled > 0) pixelRect(g, x, y, filled, height, color);
    for (let notch = x + 8; notch < x + width; notch += 8) {
      pixelRect(g, notch, y, 1, height, COL.frameDark);
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private createBalloonNode(balloon: Balloon): BalloonNode {
    const radius = SIZES[balloon.size].radius;
    const container = this.add.container(0, 0);
    const ring = this.add.graphics();
    const body = this.add.graphics();
    const badge = this.add.text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true })).setOrigin(0.5);
    const hitSize = (radius + 16) * 2;
    const hit = this.add
      .zone(0, 0, hitSize, hitSize)
      .setOrigin(0.5)
      .setInteractive(
        new Phaser.Geom.Circle(hitSize / 2, hitSize / 2, radius + 16),
        Phaser.Geom.Circle.Contains,
      );
    hit.on("pointerdown", () => this.tapBalloon(balloon.id));
    container.add([ring, body, badge, hit]);
    const node: BalloonNode = { container, body, ring, ringColor: null, badge, hit, radius };
    this.drawBalloon(node, balloon);
    this.balloonLayer?.add(container);
    return node;
  }

  private drawBalloon(node: BalloonNode, balloon: Balloon): void {
    const radius = node.radius;
    const body = node.body;
    body.clear();

    if (balloon.rocket) this.drawRocket(body);
    else this.drawClassicBalloon(body, balloon, radius);

    // Lane number on a tiny navy plate above the balloon.
    const badgeY = balloon.rocket ? -46 : -(radius + 14);
    pixelRect(body, -7, badgeY - 7, 14, 14, COL.title);
    pixelRect(body, -7, badgeY - 7, 14, 2, VGA.white);
    pixelRect(body, -7, badgeY + 5, 14, 2, COL.titleDeep);
    node.badge.setText(String(balloon.lane + 1)).setPosition(0, badgeY);

    node.ringColor = null;
    node.ring.clear();
    node.ring.setVisible(false);
  }

  private drawClassicBalloon(
    g: Phaser.GameObjects.Graphics,
    balloon: Balloon,
    radius: number,
  ): void {
    const art = BALLOON_ART[balloon.color];
    const rx = Math.max(8, Math.round(radius * 0.82));
    const ry = radius;

    // One-pixel string with a stepped kink, drawn behind the body.
    pixelLine(g, 0, ry + 4, -4, ry + 12, VGA.silver, 1);
    pixelLine(g, -4, ry + 12, 3, ry + 20, VGA.silver, 1);
    pixelLine(g, 3, ry + 20, -2, ry + 28, VGA.silver, 1);

    // Knot, offset shade, chunky body, outline and a two-step highlight.
    fillPolygon(
      g,
      [
        [-4, ry - 2],
        [4, ry - 2],
        [0, ry + 5],
      ],
      art.dark,
    );
    pixelEllipse(g, 2, 2, rx, ry, art.dark);
    pixelEllipse(g, 0, 0, rx, ry, art.fill);
    pixelEllipseOutline(g, 0, 0, rx, ry, art.dark, 2);
    pixelEllipse(
      g,
      -Math.round(rx * 0.4),
      -Math.round(ry * 0.42),
      Math.max(2, Math.round(rx * 0.22)),
      Math.max(3, Math.round(ry * 0.3)),
      VGA.white,
    );
    pixelRect(
      g,
      Math.round(rx * 0.38),
      Math.round(ry * 0.4),
      2,
      Math.max(3, Math.round(ry * 0.25)),
      MIX.silverLight,
    );
  }

  private drawRocket(g: Phaser.GameObjects.Graphics): void {
    // Exhaust, fins, hull, nose cone and porthole - all integer runs.
    fillPolygon(
      g,
      [
        [-6, 14],
        [0, 30],
        [6, 14],
      ],
      COL.reward,
    );
    fillPolygon(
      g,
      [
        [-3, 14],
        [0, 22],
        [3, 14],
      ],
      COL.danger,
    );
    ditherFill(g, -5, 16, 10, 9, COL.reward, COL.danger, DITHER.check50, 2);
    fillPolygon(
      g,
      [
        [-9, 4],
        [-17, 18],
        [-9, 16],
      ],
      COL.bad,
    );
    fillPolygon(
      g,
      [
        [9, 4],
        [17, 18],
        [9, 16],
      ],
      COL.bad,
    );
    pixelEllipse(g, 0, 0, 9, 18, VGA.silver);
    pixelEllipseOutline(g, 0, 0, 9, 18, VGA.gray, 2);
    fillPolygon(
      g,
      [
        [-9, -10],
        [0, -28],
        [9, -10],
      ],
      COL.badLight,
    );
    fillPolygon(
      g,
      [
        [-5, -10],
        [0, -22],
        [5, -10],
      ],
      COL.bad,
    );
    pixelRect(g, -7, 5, 14, 3, COL.title);
    pixelEllipse(g, 0, -5, 4, 4, COL.accent);
    pixelEllipseOutline(g, 0, -5, 4, 4, COL.title, 1);
  }

  private drawRing(node: BalloonNode, color: number): void {
    node.ring.clear();
    pixelEllipseOutline(node.ring, 0, 0, node.radius + 10, node.radius + 10, color, 2);
    node.ring.setAlpha(1);
    node.ringColor = color;
  }

  private syncBalloons(): void {
    const turn = this.session.turn;
    for (const balloon of turn.balloons) {
      const node = this.nodes.get(balloon.id);
      if (balloon.popped) {
        if (!node) continue;
        this.nodes.delete(balloon.id);
        this.playPopFx(node, balloon);
        this.tweens.killTweensOf(node.ring);
        node.container.destroy();
        continue;
      }
      if (this.elapsed > balloon.spawnAt + lifeMs(balloon.vy)) {
        if (!node) continue;
        this.nodes.delete(balloon.id);
        this.tweens.killTweensOf(node.ring);
        node.container.destroy();
        continue;
      }
      if (!isBalloonActive(balloon, this.elapsed)) continue;
      let current = node;
      if (!current) {
        current = this.createBalloonNode(balloon);
        this.nodes.set(balloon.id, current);
      }
      const position = balloonPosition(balloon, this.elapsed);
      current.container.setPosition(position.x, position.y);
      const reveal = this.session.reveal && !balloon.rocket && balloon.color === turn.target;
      const hinted = balloon.id === this.hintId && this.elapsed < this.hintUntil;
      const ringColor = hinted ? COL.accent : reveal ? COL.reward : null;
      if (ringColor === null) {
        current.ring.setVisible(false);
      } else {
        if (current.ringColor !== ringColor) this.drawRing(current, ringColor);
        current.ring.setVisible(true);
      }
    }
  }

  private clearBalloons(): void {
    for (const node of this.nodes.values()) {
      this.tweens.killTweensOf(node.ring);
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.nodes.clear();
  }

  /* ----------------------------------- FX ------------------------------------ */

  private playPopFx(node: BalloonNode, balloon: Balloon): void {
    const x = Math.round(node.container.x);
    const y = Math.round(node.container.y);
    if (balloon.result === "boom") {
      this.spawnBurst(x, y, COL.reward, 26, true);
      this.floatText(x, y - 44, "-1 LIFE", COL.badLight, 14);
      this.cameras.main.shake(320, 0.012);
      this.flashBoard();
    } else if (balloon.result === "shield") {
      this.spawnBurst(x, y, COL.accent, 20, false);
      this.floatText(x, y - 44, "SAFE", COL.accent, 14);
    } else if (balloon.result === "oops") {
      this.spawnBurst(x, y, COL.muted, 12, false);
      this.floatText(x, y - 34, "-1", COL.badLight, 24);
    } else {
      this.spawnBurst(x, y, BALLOON_ART[balloon.color].fill, node.radius, false);
      this.floatText(x, y - node.radius - 14, `+${balloon.points}`, COL.okLight, 24);
    }
  }

  private spawnBurst(x: number, y: number, color: number, radius: number, boom: boolean): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const g = this.add.graphics();
    const r = Math.max(10, Math.min(36, Math.round(radius)));
    const count = boom ? 12 : 8;

    // Stepped pixel shards: base pair at the balloon edge, tip further out.
    for (let index = 0; index < count; index += 1) {
      const angle = (Math.PI * 2 * index) / count + (boom ? 0.3 : 0.15);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const inner = Math.round(r * 0.45);
      const outer = Math.round(r + (boom ? 16 : 8));
      const half = boom ? 4 : 3;
      const baseX = Math.round(cos * inner);
      const baseY = Math.round(sin * inner);
      const tipX = Math.round(cos * outer);
      const tipY = Math.round(sin * outer);
      fillPolygon(
        g,
        [
          [baseX - sin * half, baseY + cos * half],
          [baseX + sin * half, baseY - cos * half],
          [tipX, tipY],
        ],
        index % 3 === 0 ? VGA.white : color,
      );
    }

    pixelEllipseOutline(g, 0, 0, Math.round(r * 0.7), Math.round(r * 0.7), boom ? COL.reward : VGA.white, 2);
    pixelEllipse(g, 0, 0, Math.max(3, Math.round(r * 0.3)), Math.max(3, Math.round(r * 0.3)), boom ? COL.reward : color);

    g.setPosition(x, y);
    layer.add(g);
    this.tweens.add({
      targets: g,
      scaleX: boom ? 1.8 : 1.5,
      scaleY: boom ? 1.8 : 1.5,
      alpha: 0,
      duration: 280,
      ease: steppedEase,
      onComplete: () => g.destroy(),
    });
  }

  private floatText(x: number, y: number, value: string, color: number, size: 14 | 24): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const text = this.add
      .text(
        x,
        y,
        value,
        pixelTextStyle(size, hex(color), size >= 24 ? { family: "display", bold: true } : { bold: true }),
      )
      .setOrigin(0.5);
    text.setStroke(hex(VGA.black), size >= 24 ? 3 : 2);
    layer.add(text);
    this.tweens.add({
      targets: text,
      y: y - 44,
      alpha: 0,
      duration: 650,
      ease: steppedEase,
      onComplete: () => text.destroy(),
    });
  }

  private flashBoard(): void {
    const layer = this.fxLayer;
    if (!layer) return;
    const g = this.add.graphics();
    const thickness = 6;
    pixelRect(g, SKY_INNER.x, SKY_INNER.y, SKY_INNER.w, thickness, COL.badLight);
    pixelRect(
      g,
      SKY_INNER.x,
      SKY_INNER.y + SKY_INNER.h - thickness,
      SKY_INNER.w,
      thickness,
      COL.badLight,
    );
    pixelRect(g, SKY_INNER.x, SKY_INNER.y, thickness, SKY_INNER.h, COL.badLight);
    pixelRect(
      g,
      SKY_INNER.x + SKY_INNER.w - thickness,
      SKY_INNER.y,
      thickness,
      SKY_INNER.h,
      COL.badLight,
    );
    layer.add(g);
    this.tweens.add({
      targets: g,
      alpha: 0,
      duration: 300,
      ease: steppedEase,
      onComplete: () => g.destroy(),
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    if (event.key >= "1" && event.key <= "7") {
      event.preventDefault();
      this.selectLane(Number(event.key) - 1);
      this.popLane(this.selectedLane);
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
    }
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const pop = this.shell.consumePress(0, "pop");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.selectLane(this.selectedLane - 1);
    if (right) this.selectLane(this.selectedLane + 1);
    if (pop) this.popLane(this.selectedLane);
    if (hint) this.hint();
  }

  private selectLane(lane: number): void {
    this.selectedLane = clamp(lane, 0, 6);
    this.drawLaneCursor();
    this.drawLaneKeys();
  }

  private tapBalloon(id: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.pop(id, this.elapsed);
    if (!outcome.ok) return;
    this.updateTimer();
  }

  private popLane(lane: number): void {
    if (this.isFrozen()) return;
    const outcome = this.session.popLane(lane, this.elapsed);
    if (!outcome) {
      this.toast(`Lane ${lane + 1} is empty`);
      return;
    }
    this.updateTimer();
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

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const turn = this.session.turn;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("target", turn.target.toUpperCase());
    this.shell.setChip("score", `${turn.score}/${turn.targetScore}`);
    this.shell.setChip(
      "lives",
      "\u2665".repeat(turn.lives) + "\u2661".repeat(Math.max(0, LIVES - turn.lives)),
    );
    this.shell.setChip("best", String(this.session.bestLevel));
    this.titleMeta?.setText(
      this.session.levelIndex > CAMPAIGN_LEVELS
        ? `ENDLESS ${this.session.levelIndex}`
        : `LV ${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.updateTimer();
    this.drawHud();
  }

  private updateTimer(): void {
    const remaining = Math.max(0, this.session.turn.turnMs - this.elapsed);
    const seconds = Math.ceil(remaining / 1000);
    if (seconds === this.shownSeconds) return;
    this.shownSeconds = seconds;
    this.shell.setChip("time", `${seconds}s`);
    this.hudTime?.setText(`${seconds}s`);
    this.drawHud();
  }

  private showTargetNotice(): void {
    const notice = this.notice;
    const g = this.noticeG;
    const text = this.noticeText;
    if (!notice || !g || !text) return;
    const target = this.session.turn.target;
    const art = BALLOON_ART[target];
    const width = 230;
    const height = 20;
    const left = -width / 2;
    const top = -height / 2;

    g.clear();
    hardShadow(g, left, top, width, height, 2);
    bevelRect(g, left, top, width, height, {
      fill: COL.title,
      light: VGA.blue,
      dark: COL.titleDeep,
      thickness: 2,
    });
    pixelRect(g, left + 8, top + 6, 8, 8, art.fill);
    pixelRect(g, left + 8, top + 6, 8, 1, VGA.white);

    text.setText(`Pop the ${target.toUpperCase()} balloons!`);
    notice.setAlpha(1);
    this.noticeTween?.stop();
    this.noticeTween = this.tweens.add({
      targets: notice,
      alpha: 0,
      delay: 1800,
      duration: 500,
      ease: steppedEase,
    });
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.drawToastPanel();
    this.toastTimer = this.time.delayedCall(1600, () => {
      this.toastTimer = null;
      text.setVisible(false);
      this.toastG?.setVisible(false);
    });
  }

  private drawToastPanel(): void {
    const g = this.toastG;
    if (!g) return;
    g.clear();
    const width = 224;
    const height = 24;
    const left = BOARD_WIDTH / 2 - width / 2;
    const top = 552;
    hardShadow(g, left, top, width, height, 2);
    bevelRect(g, left, top, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, left + 7, top + 8, 8, 8, COL.title);
    pixelRect(g, left + 9, top + 10, 2, 4, VGA.white);
    pixelRect(g, left + 9, top + 15, 2, 2, VGA.white);
    g.setVisible(true);
  }

  private handleResult(result: LevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      if (this.session.turn.status === "playing") return;
      const won = result.won;
      const title = won
        ? result.level >= CAMPAIGN_LEVELS
          ? "Level 100 Clear!"
          : "Level Clear!"
        : "Try Again";
      const note = result.cheated
        ? " Cheat run - progress was not saved."
        : result.campaignComplete
          ? " Campaign complete! Endless levels 101+ are open."
          : "";
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (won) {
        actions.push({
          label: `Next Level ${result.level + 1}`,
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Retry Level", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", {
        title,
        body: `${this.session.turn.reason} Best score ${this.session.bestScore}.${note}`,
        actions,
      });
    });
  }
}
