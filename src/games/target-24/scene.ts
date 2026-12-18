/*
 * Phaser view for Target 24: a counting desk inside an OS 9x window. Navy
 * target badge, sunken number wells on a dithered mat, raised operator
 * cards, paper strips for the expression and feedback, and a segmented
 * timer well. Rules live in logic.ts/session.ts; this file renders a
 * session snapshot and forwards pointer, keyboard and pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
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
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS, type Op, OPS, fmt } from "./logic";
import { type HintStep, type LevelResult, Target24Session } from "./session";

const C = cartridge("target-24");

/* Cartridge roles plus the shared OS 9x chrome steps. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_LIGHT = VGA.blue;
const TITLE_INK = VGA.white;
const SUCCESS = REWARD;
const SUCCESS_DEEP = MIX.deepGreen;
const DANGER_LIGHT = VGA.red;
const WARN = VGA.olive;
const MUTED = MIX.inkMuted;
const MUTED_DEEP = MIX.deepOlive;
const EMPTY_CELL = MIX.silverLight;

const MAX_TILES = 4;
const TITLE_H = 22;

/** Calculator stamp for the title bar: silver body, yellow screen, dark keys. */
const CALC_ROWS = [
  "FFFFFFFFFFF",
  "FYYYYYYYYYF",
  "FYYYYYYYYYF",
  "FFFFFFFFFFF",
  "FKFKFKFKFKF",
  "FKFKFKFKFKF",
  "FFFFFFFFFFF",
  "FKFKFKFKFKF",
  "FKFKFKFKFKF",
  "FFFFFFFFFFF",
  "FFFFFFFFFFF",
] as const;

/** Small diamond stamped on hinted tiles and operator cards. */
const DIAMOND_ROWS = ["...D...", "..DDD..", ".DDDDD.", "DDDDDDD", ".DDDDD.", "..DDD..", "...D..."] as const;

type FeedbackTone = "info" | "good" | "bad" | "warn";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  hotkey: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
  expr: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  width: number;
  height: number;
}

interface OpNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  op: Op;
  width: number;
  height: number;
}

export interface Target24SceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function shortExpr(expr: string): string {
  if (!expr) return "";
  let text = expr;
  if (text.startsWith("(") && text.endsWith(")")) text = text.slice(1, -1);
  return text.length > 18 ? `${text.slice(0, 17)}\u2026` : text;
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

/** Phaser view for Target 24; rules and campaign state live elsewhere. */
export class Target24Scene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: Target24SceneHooks;
  private readonly session: Target24Session;

  private ready = false;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private decorG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private targetLabelText: Phaser.GameObjects.Text | null = null;
  private goalNumber: Phaser.GameObjects.Text | null = null;
  private goalSub: Phaser.GameObjects.Text | null = null;
  private mergesLabelText: Phaser.GameObjects.Text | null = null;
  private mergesCountText: Phaser.GameObjects.Text | null = null;
  private exprText: Phaser.GameObjects.Text | null = null;
  private feedbackText: Phaser.GameObjects.Text | null = null;
  private timeLabelText: Phaser.GameObjects.Text | null = null;
  private secsText: Phaser.GameObjects.Text | null = null;

  private readonly tileNodes: TileNode[] = [];
  private readonly opNodes: OpNode[] = [];

  private hint: HintStep | null = null;
  private hintMessage = "";
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private feedbackTone: FeedbackTone = "info";

  private winRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private badgeRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private infoRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private matRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private exprRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private feedbackRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private timerWellRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private timerCenterY = 0;
  private pipX = 0;
  private pipY = 0;
  private tileSize = 72;
  private tileGap = 8;
  private tilesCenterY = 0;
  private opWidth = 56;
  private opHeight = 48;
  private opGap = 8;
  private opsCenterY = 0;

  constructor(shell: GameShell, hooks: Target24SceneHooks) {
    super("target-24");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new Target24Session({
      onHud: () => this.refreshHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "target-24-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);

    this.chromeG = this.add.graphics();
    this.decorG = this.add.graphics();

    this.windowTitleText = this.makeText("TARGET-24.EXE", 12, hex(TITLE_INK), { bold: true });
    this.windowMetaText = this.makeText("", 12, hex(TITLE_INK), { originX: 1 });
    this.targetLabelText = this.makeText("TARGET", 12, hex(ACCENT), { bold: true });
    this.goalNumber = this.makeText("24", 40, hex(TITLE_INK), {
      family: "display",
      bold: true,
      originX: 0.5,
      originY: 0.5,
    });
    this.goalSub = this.makeText("combine all four numbers", 12, hex(MUTED));
    this.mergesLabelText = this.makeText("MERGES LEFT", 12, hex(MUTED), { bold: true });
    this.mergesCountText = this.makeText("3", 16, hex(INK), { family: "display", bold: true });
    this.exprText = this.makeText("", 16, hex(INK), { bold: true, originX: 0.5, originY: 0.5, align: "center" });
    this.feedbackText = this.makeText("", 14, hex(MUTED), { originY: 0.5 });
    this.timeLabelText = this.makeText("TIME", 12, hex(MUTED), { bold: true, originY: 0.5 });
    this.secsText = this.makeText("", 14, hex(TITLE), { bold: true, originX: 1, originY: 0.5 });

    for (let index = 0; index < MAX_TILES; index += 1) {
      this.tileNodes.push(this.createTile(index));
    }
    for (const op of OPS) {
      this.opNodes.push(this.createOp(op));
    }

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const undo = this.shell.consumePress(0, "undo");
    const hint = this.shell.consumePress(0, "hint");
    const skip = this.shell.consumePress(0, "skip");
    const reset = this.shell.consumePress(0, "reset");
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    this.session.tick(delta);
    if (undo) this.undoPuzzle();
    if (hint) this.doHint();
    if (skip) this.skipPuzzle();
    if (reset) this.resetPuzzle();
  }

  /* ------------------------------ public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.updateHud();
      this.scene.pause();
      return;
    }
    for (const control of ["undo", "hint", "skip", "reset"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
    this.updateHud();
  }

  restartRun(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.restartRun();
    this.renderAll();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.clearHint();
    this.session.newGame();
    this.renderAll();
  }

  retryLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.retry();
    this.renderAll();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.clearHint();
    this.session.next();
    this.renderAll();
  }

  solveCheat(): void {
    this.clearHint();
    this.session.solveCheat();
    this.renderAll();
  }

  resetTimerCheat(): void {
    this.session.resetTimerCheat();
    this.renderAll();
  }

  levelUpCheat(): void {
    this.clearHint();
    this.session.levelUpCheat();
    this.renderAll();
  }

  gotoLevelCheat(level: number): void {
    this.clearHint();
    this.session.gotoLevel(level);
    this.renderAll();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.gotoLevelCheat(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  revealCheat(): void {
    const expr = this.session.reveal();
    this.session.feedback = expr ? `One solution: ${expr}` : "No solution from here - undo a merge.";
    this.session.feedbackTone = expr ? "good" : "bad";
    this.renderAll();
  }

  /* --------------------------------- build -------------------------------- */

  private makeText(
    content: string,
    size: PixelTextSize,
    color: string,
    options: {
      family?: "ui" | "display";
      bold?: boolean;
      originX?: number;
      originY?: number;
      align?: "center" | "left";
    } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(0, 0, content, {
      ...pixelTextStyle(size, color, { family: options.family, bold: options.bold }),
      ...(options.align ? { align: options.align } : {}),
    });
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private createTile(index: number): TileNode {
    const g = this.add.graphics();
    const hotkey = this.add.text(0, 0, String(index + 1), pixelTextStyle(12, hex(MUTED), { bold: true }));
    const value = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(INK), { bold: true }))
      .setOrigin(0.5);
    const expr = this.add.text(0, 0, "", pixelTextStyle(12, hex(MUTED))).setOrigin(0.5);
    const zone = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.tapTile(index));
    const container = this.add.container(0, 0, [g, hotkey, value, expr, zone]);
    return { container, g, hotkey, value, expr, zone, width: 10, height: 10 };
  }

  private createOp(op: Op): OpNode {
    const g = this.add.graphics();
    const label = this.add
      .text(0, 0, op, pixelTextStyle(24, hex(INK), { bold: true }))
      .setOrigin(0.5);
    const zone = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.tapOp(op));
    const container = this.add.container(0, 0, [g, label, zone]);
    return { container, g, label, zone, op, width: 10, height: 10 };
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = width < 480 ? 8 : 16;

    /* Keep the tap targets above the shell touch pad. */
    const padReserve = Math.min(110, Math.max(72, height * 0.18));
    const availH = Math.max(220, height - padReserve - margin * 2);
    const winW = Math.round(clamp(width - margin * 2, 240, 640) / 2) * 2;
    const winX = Math.floor((width - winW) / 2);
    const innerX = winX + 9;
    const innerW = winW - 18;
    const gap = width < 480 ? 6 : 8;

    let headerH = 56;
    let exprH = 36;
    let feedbackH = innerW < 480 ? 38 : 36;
    let timerRowH = 24;
    let tileSize = Math.floor(clamp((innerW - gap * 3) / 4, 52, 84));
    let opHeight = Math.round(clamp(tileSize * 0.62, 48, 56));
    const markerH = 8;
    const matPadTop = 6;
    const matPadBottom = 8;

    const matHeight = (): number =>
      matPadTop + markerH + tileSize + gap + markerH + opHeight + matPadBottom;
    const winHeight = (): number =>
      TITLE_H + 8 + headerH + gap + matHeight() + gap + exprH + gap + feedbackH + gap + timerRowH + 8;

    if (winHeight() > availH) {
      const excess = winHeight() - availH;
      tileSize = Math.max(52, tileSize - excess);
      opHeight = Math.round(clamp(tileSize * 0.62, 48, 56));
    }
    if (winHeight() > availH) {
      headerH = 48;
      exprH = 32;
      feedbackH = 32;
      timerRowH = 20;
      opHeight = 44;
    }
    if (winHeight() > availH) {
      tileSize = Math.max(48, tileSize - (winHeight() - availH));
      opHeight = 44;
    }

    const winH = Math.min(availH, winHeight());
    const winY = Math.max(margin, Math.floor((height - padReserve - winH) / 2));
    this.winRect = { x: winX, y: winY, width: winW, height: winH };
    this.desktop?.setSize(width, height);

    const innerY = winY + TITLE_H + 8;
    const badgeW = Math.round(clamp(innerW * 0.34, 96, 128));
    this.badgeRect = { x: innerX, y: innerY, width: badgeW, height: headerH };
    this.infoRect = { x: innerX + badgeW + gap, y: innerY, width: innerW - badgeW - gap, height: headerH };
    this.matRect = { x: innerX, y: innerY + headerH + gap, width: innerW, height: matHeight() };

    const tilesTop = this.matRect.y + matPadTop + markerH;
    this.tilesCenterY = tilesTop + Math.floor(tileSize / 2);
    const opsTop = tilesTop + tileSize + gap + markerH;
    this.opsCenterY = opsTop + Math.floor(opHeight / 2);
    this.tileSize = tileSize;
    this.tileGap = gap;
    this.opWidth = Math.round(clamp(tileSize * 0.78, 52, 64));
    this.opHeight = opHeight;
    this.opGap = gap;

    const exprY = this.matRect.y + this.matRect.height + gap;
    this.exprRect = { x: innerX, y: exprY, width: innerW, height: exprH };
    const feedbackY = exprY + exprH + gap;
    this.feedbackRect = { x: innerX, y: feedbackY, width: innerW, height: feedbackH };
    const timerRowY = feedbackY + feedbackH + gap;
    this.timerCenterY = timerRowY + Math.floor(timerRowH / 2);
    const timerX = innerX + 24 + 36 + gap;
    const timerW = Math.max(60, innerW - (timerX - innerX) - 44 - gap);
    this.timerWellRect = { x: timerX, y: timerRowY + Math.floor((timerRowH - 16) / 2), width: timerW, height: 16 };

    this.pipX = this.infoRect.x + 8 + 92;
    this.pipY = this.infoRect.y + 24;

    this.windowTitleText?.setPosition(winX + 24, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);
    this.targetLabelText?.setPosition(this.badgeRect.x + 8, this.badgeRect.y + 4);
    this.goalNumber
      ?.setPosition(this.badgeRect.x + Math.floor(badgeW / 2), this.badgeRect.y + Math.floor(headerH / 2) + 9)
      .setFontSize(headerH >= 56 ? 40 : 32);
    this.goalSub?.setPosition(this.infoRect.x + 8, this.infoRect.y + 5);
    this.mergesLabelText?.setPosition(this.infoRect.x + 8, this.infoRect.y + 26);
    this.mergesCountText?.setPosition(this.pipX + 3 * 16 + 2 * 6 + 6, this.pipY - 2);
    this.exprText
      ?.setPosition(innerX + Math.floor(innerW / 2), exprY + Math.floor(exprH / 2))
      .setWordWrapWidth(Math.max(80, innerW - 16));
    this.feedbackText
      ?.setPosition(this.feedbackRect.x + 34, feedbackY + Math.floor(feedbackH / 2))
      .setWordWrapWidth(Math.max(80, innerW - 44));
    this.timeLabelText?.setPosition(innerX + 24, this.timerCenterY);
    this.secsText?.setPosition(innerX + innerW, this.timerCenterY);

    this.drawChrome();
    this.renderTiles();
    this.renderOps();
    this.renderTexts();
    this.renderTimer();
  }

  /* -------------------------------- drawing ------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const win = this.winRect;
    hardShadow(g, win.x, win.y, win.width, win.height, 3);
    bevelRect(g, win.x, win.y, win.width, win.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    pixelRect(g, titleX, titleY, win.width - 6, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, win.width - 6, 1, INK);
    stampSprite(
      g,
      CALC_ROWS,
      { F: VGA.silver, Y: VGA.yellow, K: VGA.black },
      titleX + 11,
      titleY + Math.floor(TITLE_H / 2),
      1,
    );

    const badge = this.badgeRect;
    bevelRect(g, badge.x, badge.y, badge.width, badge.height, {
      fill: TITLE,
      light: TITLE_LIGHT,
      dark: VGA.black,
      thickness: 2,
    });
    pixelRect(g, badge.x + 4, badge.y + badge.height - 6, badge.width - 8, 2, ACCENT);

    wellRect(g, this.infoRect.x, this.infoRect.y, this.infoRect.width, this.infoRect.height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const mat = this.matRect;
    ditherFill(g, mat.x, mat.y, mat.width, mat.height, FIELD_DEEP, FIELD, DITHER.check25, 2);
    bevelRect(g, mat.x, mat.y, mat.width, mat.height, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
      raised: false,
    });

    const stripWell = (rect: Rect): void =>
      wellRect(g, rect.x, rect.y, rect.width, rect.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    stripWell(this.exprRect);
    stripWell(this.feedbackRect);
    stripWell(this.timerWellRect);
  }

  /** Pips, clock, feedback marker and timer segments; redrawn on every change. */
  private drawDynamic(): void {
    const g = this.decorG;
    if (!g) return;
    g.clear();

    const remaining = Math.max(0, this.session.tiles.length - 1);
    for (let index = 0; index < 3; index += 1) {
      const x = this.pipX + index * (16 + 6);
      const filled = index < remaining;
      pixelRect(g, x, this.pipY, 16, 16, filled ? INK : PROP);
      pixelRect(g, x + 2, this.pipY + 2, 12, 12, filled ? ACCENT : EMPTY_CELL);
      if (filled) pixelRect(g, x + 2, this.pipY + 2, 5, 2, CHROME_LIGHT);
    }

    const clockX = this.winRect.x + 9 + 9;
    const clockY = this.timerCenterY;
    pixelEllipse(g, clockX, clockY, 8, 8, PAPER);
    pixelEllipseOutline(g, clockX, clockY, 8, 8, INK, 1);
    pixelLine(g, clockX, clockY, clockX, clockY - 5, INK, 1);
    pixelLine(g, clockX, clockY, clockX + 4, clockY + 2, INK, 1);
    pixelRect(g, clockX - 1, clockY - 1, 2, 2, INK);

    /* Segmented timer: discrete cells, never a gradient wash. */
    const timer = this.timerWellRect;
    const innerX = timer.x + 3;
    const innerY = timer.y + 3;
    const innerW = timer.width - 6;
    const innerH = timer.height - 6;
    if (innerW > 8 && innerH > 2) {
      const segments = Math.max(8, Math.min(32, Math.floor(innerW / 10)));
      const cellW = Math.floor((innerW - (segments - 1) * 2) / segments);
      const ratio = this.session.timerRatio;
      const filled = ratio <= 0 ? 0 : Math.max(1, Math.round(ratio * segments));
      const color = ratio > 0.35 ? SUCCESS : ratio > 0.15 ? WARN : DANGER;
      for (let index = 0; index < segments; index += 1) {
        pixelRect(g, innerX + index * (cellW + 2), innerY, cellW, innerH, index < filled ? color : EMPTY_CELL);
      }
    }

    /* Feedback marker: a stamped shape beside the words, not colour alone. */
    const fb = this.feedbackRect;
    const boxX = fb.x + 5;
    const boxY = fb.y + Math.floor((fb.height - 20) / 2);
    const boxColor =
      this.feedbackTone === "good"
        ? SUCCESS
        : this.feedbackTone === "bad"
          ? DANGER
          : this.feedbackTone === "warn"
            ? WARN
            : TITLE;
    bevelRect(g, boxX, boxY, 20, 20, {
      fill: boxColor,
      light: this.feedbackTone === "bad" ? DANGER_LIGHT : boxColor === SUCCESS ? VGA.lime : CHROME_LIGHT,
      dark: this.feedbackTone === "good" ? SUCCESS_DEEP : VGA.black,
      thickness: 2,
    });
    const cx = boxX + 10;
    const cy = boxY + 10;
    if (this.feedbackTone === "good") {
      pixelLine(g, cx - 5, cy, cx - 1, cy + 4, TITLE_INK, 2);
      pixelLine(g, cx - 1, cy + 4, cx + 5, cy - 4, TITLE_INK, 2);
    } else if (this.feedbackTone === "bad") {
      pixelLine(g, cx - 4, cy - 4, cx + 4, cy + 4, TITLE_INK, 2);
      pixelLine(g, cx + 4, cy - 4, cx - 4, cy + 4, TITLE_INK, 2);
    } else if (this.feedbackTone === "warn") {
      fillPolygon(
        g,
        [
          [cx, cy - 6],
          [cx + 6, cy],
          [cx, cy + 6],
          [cx - 6, cy],
        ],
        TITLE_INK,
      );
    } else {
      pixelRect(g, cx - 1, cy - 6, 3, 8, TITLE_INK);
      pixelRect(g, cx - 1, cy + 4, 3, 3, TITLE_INK);
    }
  }

  private paintTile(node: TileNode, index: number): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    if (w <= 4 || h <= 4) return;
    g.clear();
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const selected = index === this.session.selectedTile;
    const hinted = this.hint !== null && (this.hint.a === index || this.hint.b === index);

    bevelRect(g, x, y, w, h, {
      fill: selected ? ACCENT : hinted ? RIVAL : PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
      raised: false,
    });

    if (selected) {
      /* Solid triangle pointer above the well plus navy corner brackets. */
      fillPolygon(
        g,
        [
          [-7, y - 1],
          [7, y - 1],
          [0, y - 8],
        ],
        TITLE,
      );
      const arm = 14;
      const bar = 4;
      pixelRect(g, x, y, arm, bar, TITLE);
      pixelRect(g, x, y, bar, arm, TITLE);
      pixelRect(g, x + w - arm, y, arm, bar, TITLE);
      pixelRect(g, x + w - bar, y, bar, arm, TITLE);
      pixelRect(g, x, y + h - arm, bar, arm, TITLE);
      pixelRect(g, x, y + h - bar, arm, bar, TITLE);
      pixelRect(g, x + w - arm, y + h - bar, arm, bar, TITLE);
      pixelRect(g, x + w - bar, y + h - arm, bar, arm, TITLE);
      pixelRect(g, x + 4, y + h - 8, w - 8, 4, TITLE);
    }

    if (hinted) {
      /* Dithered triangle pointer plus a diamond stamp at the top-right. */
      ditherPolygon(
        g,
        [
          [-7, y - 1],
          [7, y - 1],
          [0, y - 8],
        ],
        DANGER,
        { rowStep: 2, period: 6, duty: 3 },
      );
      stampSprite(g, DIAMOND_ROWS, { D: DANGER }, x + w - 16, y + 12, 1);
    }
  }

  private paintOp(node: OpNode): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    if (w <= 4 || h <= 4) return;
    g.clear();
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const selected = node.op === this.session.selectedOp;
    const hinted = this.hint?.op === node.op;

    bevelRect(g, x, y, w, h, {
      fill: selected ? TITLE : hinted ? ACCENT : CHROME,
      light: CHROME_LIGHT,
      dark: selected ? VGA.black : CHROME_DARK,
      thickness: 2,
      raised: !selected,
    });

    if (selected) {
      /* Pressed card: sunken bevel, white pointer, white corner ticks. */
      fillPolygon(
        g,
        [
          [-7, y - 1],
          [7, y - 1],
          [0, y - 8],
        ],
        TITLE_INK,
      );
      pixelRect(g, x + 4, y + 4, 8, 3, TITLE_INK);
      pixelRect(g, x + w - 12, y + 4, 8, 3, TITLE_INK);
      pixelRect(g, x + 4, y + h - 7, 8, 3, TITLE_INK);
      pixelRect(g, x + w - 12, y + h - 7, 8, 3, TITLE_INK);
    } else if (hinted) {
      ditherPolygon(
        g,
        [
          [-7, y - 1],
          [7, y - 1],
          [0, y - 8],
        ],
        DANGER,
        { rowStep: 2, period: 6, duty: 3 },
      );
      stampSprite(g, DIAMOND_ROWS, { D: DANGER }, x + w - 16, y + 12, 1);
    }
  }

  /* ------------------------------- rendering ------------------------------ */

  private renderAll(): void {
    this.renderTiles();
    this.renderOps();
    this.renderTexts();
    this.renderTimer();
    this.updateHud();
  }

  private sizeTile(node: TileNode, size: number): void {
    node.width = size;
    node.height = size;
    node.zone.setSize(size, size);
    node.hotkey.setPosition(-Math.floor(size / 2) + 6, -Math.floor(size / 2) + 3);
    node.value.setPosition(0, -Math.round(size * 0.08));
    node.expr.setPosition(0, Math.round(size * 0.3));
  }

  private renderTiles(): void {
    const tiles = this.session.tiles;
    const totalWidth = tiles.length * this.tileSize + Math.max(0, tiles.length - 1) * this.tileGap;
    const left = this.winRect.x + 9 + Math.floor((this.winRect.width - 18 - totalWidth) / 2);

    for (let index = 0; index < this.tileNodes.length; index += 1) {
      const node = this.tileNodes[index];
      const tile = tiles[index];
      if (!node) continue;
      if (!tile) {
        node.container.setVisible(false);
        if (node.zone.input) node.zone.input.enabled = false;
        continue;
      }
      node.container.setVisible(true).setPosition(left + index * (this.tileSize + this.tileGap) + Math.floor(this.tileSize / 2), this.tilesCenterY);
      if (node.zone.input) node.zone.input.enabled = true;
      this.sizeTile(node, this.tileSize);

      const formatted = fmt(tile.v);
      const valueSize: PixelTextSize =
        this.tileSize >= 80 && formatted.length <= 2 ? 32 : formatted.length >= 4 && this.tileSize < 72 ? 16 : 24;
      node.value.setFontSize(valueSize).setText(formatted);
      const expr = shortExpr(tile.expr);
      node.value.setY(expr.length > 0 ? -Math.round(this.tileSize * 0.1) : -Math.round(this.tileSize * 0.04));
      node.expr.setVisible(expr.length > 0).setFontSize(12).setText(expr);
      node.hotkey.setColor(hex(this.hint !== null && (this.hint.a === index || this.hint.b === index) ? INK : MUTED));
      this.paintTile(node, index);
    }
  }

  private renderOps(): void {
    const totalWidth = this.opNodes.length * this.opWidth + Math.max(0, this.opNodes.length - 1) * this.opGap;
    const left = this.winRect.x + 9 + Math.floor((this.winRect.width - 18 - totalWidth) / 2);

    this.opNodes.forEach((node, index) => {
      const x = left + index * (this.opWidth + this.opGap) + Math.floor(this.opWidth / 2);
      node.container.setPosition(x, this.opsCenterY);
      node.width = this.opWidth;
      node.height = this.opHeight;
      node.zone.setSize(this.opWidth, this.opHeight);
      node.label.setPosition(0, 0).setFontSize(24);
      node.label.setColor(hex(node.op === this.session.selectedOp ? TITLE_INK : INK));
      this.paintOp(node);
    });
  }

  private renderTexts(): void {
    const tiles = this.session.tiles;
    const first = tiles[0];
    const expression =
      tiles.length === 1 && first
        ? `Result: ${fmt(first.v)}`
        : `Values left: ${tiles.map((tile) => fmt(tile.v)).join("   ")}`;
    this.exprText?.setText(expression);
    this.fitText(this.exprText, [16, 14, 12], Math.max(18, this.exprRect.height - 8));

    this.windowMetaText?.setText(this.session.levelLabel);
    this.mergesCountText?.setText(String(Math.max(0, tiles.length - 1)));

    if (this.hintMessage) {
      this.feedbackTone = "warn";
      this.feedbackText?.setText(this.hintMessage).setColor(hex(MUTED_DEEP));
    } else if (this.session.feedback) {
      this.feedbackTone = this.session.feedbackTone === "good" ? "good" : this.session.feedbackTone === "bad" ? "bad" : "info";
      this.feedbackText
        ?.setText(this.session.feedback)
        .setColor(hex(this.feedbackTone === "good" ? SUCCESS : this.feedbackTone === "bad" ? DANGER : MUTED));
    } else {
      this.feedbackTone = "info";
      this.feedbackText?.setText(this.selectionInstruction()).setColor(hex(MUTED));
    }
    this.fitText(this.feedbackText, [14, 12], Math.max(18, this.feedbackRect.height - 6));
    this.drawDynamic();
  }

  private selectionInstruction(): string {
    const op = this.session.selectedOp;
    const tile = this.session.selectedTile;
    if (op !== null && tile >= 0) return `Operator ${op} picked - pick the second tile.`;
    if (op !== null) return `Operator ${op} picked - pick a tile.`;
    if (tile >= 0) return `Tile ${tile + 1} picked - pick an operator or a second tile.`;
    return "Pick a tile and an operator to merge.";
  }

  /** Steps a text down the tested pixel sizes until it fits its strip. */
  private fitText(text: Phaser.GameObjects.Text | null, sizes: readonly PixelTextSize[], maxHeight: number): void {
    if (!text) return;
    for (const size of sizes) {
      text.setFontSize(size);
      if (text.height <= maxHeight || size === sizes[sizes.length - 1]) return;
    }
  }

  private renderTimer(): void {
    this.secsText?.setText(`${this.session.timeLeftSec}s`);
    const ratio = this.session.timerRatio;
    this.secsText?.setColor(hex(ratio <= 0.15 ? DANGER : TITLE));
    this.drawDynamic();
  }

  private refreshHud(): void {
    this.updateHud();
    this.renderTimer();
  }

  private updateHud(): void {
    const paused = this.shell.isPaused();
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("solved", String(this.session.cleared));
    this.shell.setChip("time", `${this.session.timeLeftSec}s`);
    this.shell.setChip("best", String(this.session.bestCleared));
    this.shell.setChip(
      "status",
      paused && this.session.status === "playing" ? "Paused" : this.session.statusLabel,
    );
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
  }

  private canAct(): boolean {
    return this.session.status === "playing" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private tapTile(index: number): void {
    if (!this.canAct()) return;
    this.clearHint();
    this.session.tapTile(index);
    this.renderAll();
  }

  private tapOp(op: Op): void {
    if (!this.canAct()) return;
    this.clearHint();
    this.session.tapOp(op);
    this.renderAll();
  }

  private undoPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.undo()) return;
    this.clearHint();
    this.renderAll();
  }

  private resetPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.clearHint();
    this.session.reset();
    this.renderAll();
  }

  private skipPuzzle(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.clearHint();
    this.session.skip();
    this.renderAll();
  }

  doHint(): void {
    if (this.shell.isPaused()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.session.feedback = "No solution from here - undo a merge.";
      this.session.feedbackTone = "bad";
      this.clearHint();
      this.renderAll();
      return;
    }
    const a = this.session.tiles[hint.a];
    const b = this.session.tiles[hint.b];
    this.hint = hint;
    this.hintMessage = `Hint: ${a ? fmt(a.v) : "?"} ${hint.op} ${b ? fmt(b.v) : "?"}`;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(4000, () => {
      this.hintTimer = null;
      this.clearHint();
      this.renderAll();
    });
    this.renderAll();
  }

  private clearHint(): void {
    this.hint = null;
    this.hintMessage = "";
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;

    if (lower === "h" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (lower === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (lower === "r") {
      event.preventDefault();
      this.restartRun();
      return;
    }
    if (this.shell.isPaused()) return;

    if (lower === "u") {
      event.preventDefault();
      this.undoPuzzle();
      return;
    }
    if (key === "Enter" || key === " ") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      if (this.session.status === "failed") this.retryLevel();
      else if (this.session.status === "cleared") this.nextLevel();
      return;
    }
    if (key >= "1" && key <= "4") {
      event.preventDefault();
      this.tapTile(Number(key) - 1);
      return;
    }
    const op = this.opForKey(key);
    if (op) {
      event.preventDefault();
      this.tapOp(op);
    }
  }

  private opForKey(key: string): Op | null {
    if (key === "+") return "+";
    if (key === "-") return "-";
    if (key === "x" || key === "X" || key === "*") return "x";
    if (key === "/") return "/";
    return null;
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

  /* -------------------------------- results ------------------------------- */

  private handleResult(result: LevelResult): void {
    this.updateHud();
    if (result.kind === "cleared") {
      if (result.level >= CAMPAIGN_LEVELS) {
        this.time.delayedCall(450, () => this.showCampaignComplete(result.level));
      } else {
        this.scheduleAdvance(result.level);
      }
      return;
    }
    this.time.delayedCall(350, () => this.showFailure(result));
  }

  private scheduleAdvance(level: number): void {
    this.time.delayedCall(1200, () => {
      if (this.session.status !== "cleared" || this.session.levelIndex !== level) return;
      if (this.shell.isDialogOpen()) {
        this.scheduleAdvance(level);
        return;
      }
      this.session.next();
      this.renderAll();
    });
  }

  private showCampaignComplete(level: number): void {
    if (this.session.status !== "cleared" || this.session.levelIndex !== level) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(400, () => this.showCampaignComplete(level));
      return;
    }
    this.shell.showDialog("result", {
      title: "Campaign complete!",
      body: `You cleared all ${CAMPAIGN_LEVELS} handcrafted levels. Level 101+ continues as endless generated puzzles. Solved this run: ${this.session.cleared}.`,
      actions: [
        { label: "View board" },
        { label: "Start endless", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private showFailure(result: LevelResult): void {
    if (this.session.status !== "failed" || this.session.levelIndex !== result.level) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(400, () => this.showFailure(result));
      return;
    }
    this.shell.showDialog("result", {
      title: "Level failed",
      body: `${result.reason}. Level ${result.level} was not cleared. Every puzzle is solvable - undo and retry!`,
      actions: [
        { label: "View board" },
        { label: "Retry level", variant: "primary", onClick: () => this.retryLevel() },
      ],
    });
  }
}
