/*
 * Phaser view for Shape Sorter. Rules and the match live in logic.ts/session.ts;
 * this file draws the OS 9x sorting desk - a dithered teal desktop, a silver
 * window with a navy title bar, a paper playfield, an ivory item tile, beveled
 * sorting wells, segmented score wells and pixel hearts - and turns pointer,
 * keyboard and touch-pad input into bin picks.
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
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  HEARTS,
  MAX_HEARTS,
  SHAPES,
  TARGET,
  type ShapeKind,
  type ShapeSorterPuzzle,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  ShapeSorterSession,
  type AnswerOutcome,
  type CheatKey,
  type MatchResult,
} from "./session";

const C = cartridge("shape-sorter");

/* OS 9x chrome: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  rival: C.rival,
  hint: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: VGA.red,
  badDeep: MIX.deepMaroon,
  silverLight: MIX.silverLight,
  shadow: VGA.black,
} as const;

const TITLE_H = 22;
const STATUS_H = 20;
const DESKTOP_KEY = "shape-sorter-desktop";

/** 12x11 title icon: a yellow block and a cyan disc on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWWWW",
  "WNNNNNNNNNNW",
  "WNNYYYYNNNNW",
  "WNNYYYYNNNNW",
  "WNNYYYYNNNNW",
  "WNNYYYYNNNNW",
  "WNNNNNNCCNNW",
  "WNNNNNCCCCNW",
  "WNNNNNNCCNNW",
  "WNNNNNNNNNNW",
  "WWWWWWWWWWWW",
] as const;

/** 7x6 pixel heart for the lives cells. */
const HEART = [
  ".XX.XX.",
  "XXXXXXX",
  "XXXXXXX",
  ".XXXXX.",
  "..XXX..",
  "...X...",
] as const;

type BinMode = "neutral" | "locked" | "good" | "bad";
type ToastKind = "info" | "good" | "bad";

function asShape(value: string | number): ShapeKind {
  return SHAPES.find((shape) => shape === value) ?? "circle";
}

/**
 * VGA steps for the six lesson colors. Nearest-palette snapping would fold
 * orange into red, so the color bins use an explicit, distinct mapping.
 */
const COLOR_STEPS: Record<string, number> = {
  "#ef4444": VGA.red,
  "#f97316": MIX.brown,
  "#eab308": VGA.yellow,
  "#22c55e": VGA.lime,
  "#3b82f6": VGA.blue,
  "#8b5cf6": VGA.magenta,
};

function colorStep(value: string | number): number {
  if (typeof value === "string") {
    const mapped = COLOR_STEPS[value.toLowerCase()];
    if (mapped !== undefined) return mapped;
  }
  return snapToPalette(value);
}

function heartsLabel(hearts: number): string {
  const filled = Math.max(0, Math.min(MAX_HEARTS, Math.floor(hearts)));
  const total = Math.max(HEARTS, filled);
  return "\u2665".repeat(filled) + "\u2661".repeat(Math.max(0, total - filled));
}

interface BoardMetrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  contentX: number;
  contentY: number;
  contentW: number;
  contentH: number;
  promptY: number;
  hintY: number;
  itemX: number;
  itemY: number;
  itemW: number;
  itemH: number;
  gap: number;
  binW: number;
  binH: number;
  binLeft: number;
  binTop: number;
  toastY: number;
}

interface BinNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  shape: Phaser.GameObjects.Graphics;
  value: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

interface Pending {
  delay: number;
  action: () => void;
}

export interface ShapeSorterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for shape-sorter; all rules live in logic.ts/session.ts. */
export class ShapeSorterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ShapeSorterSceneHooks;
  private readonly session: ShapeSorterSession;
  private readonly binNodes: BinNode[] = [];

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private statusG: Phaser.GameObjects.Graphics | null = null;
  private itemLayer: Phaser.GameObjects.Container | null = null;
  private toastG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private youLabel: Phaser.GameObjects.Text | null = null;
  private rivalLabel: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private toastActive = false;
  private toastKind: ToastKind = "info";

  private metrics: BoardMetrics = {
    width: 0,
    height: 0,
    winX: 0,
    winY: 0,
    winW: 0,
    winH: 0,
    titleX: 0,
    titleY: 0,
    titleW: 0,
    statusX: 0,
    statusY: 0,
    statusW: 0,
    statusH: 0,
    contentX: 0,
    contentY: 0,
    contentW: 0,
    contentH: 0,
    promptY: 0,
    hintY: 0,
    itemX: 0,
    itemY: 0,
    itemW: 0,
    itemH: 0,
    gap: 0,
    binW: 0,
    binH: 0,
    binLeft: 0,
    binTop: 0,
    toastY: 0,
  };

  private pending: Pending | null = null;
  private busy = false;

  constructor(shell: GameShell, hooks: ShapeSorterSceneHooks) {
    super("shape-sorter");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ShapeSorterSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.statusG = this.add.graphics();
    this.itemLayer = this.add.container(0, 0);

    this.promptText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(COL.title), { bold: true }))
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(COL.muted)), align: "center" })
      .setOrigin(0.5);
    this.titleText = this.add
      .text(0, 0, "SHAPE SORTER.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.levelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    this.buildBins();

    this.toastG = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);
    this.youLabel = this.add
      .text(0, 0, "YOU", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.rivalLabel = this.add
      .text(0, 0, "RIVAL", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);

    this.layout();
    this.bindInput();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.pending = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.drive();
    if (!this.pending || this.isFrozen()) return;
    this.pending.delay -= delta;
    if (this.pending.delay > 0) return;
    const action = this.pending.action;
    this.pending = null;
    action();
  }

  /* ------------------------------- lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (let index = 0; index < 4; index += 1) this.shell.consumePress(0, `bin${index + 1}`);
    this.scene.resume();
  }

  restartMatch(): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restartMatch();
    this.refresh();
  }

  nextLevel(): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.refresh();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelPending();
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.refresh();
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

  /* --------------------------------- cheats -------------------------------- */

  isCheatOn(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.refresh();
  }

  clearCheats(): void {
    this.session.clearCheats();
    this.refresh();
  }

  addHeartCheat(): void {
    this.session.addHeart();
    this.refresh();
  }

  skipCheat(): void {
    this.cancelPending();
    this.busy = false;
    this.session.skipPuzzle();
    this.refresh();
  }

  /* ------------------------------ turn driver ------------------------------ */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private drive(): void {
    if (this.pending || this.busy || this.isFrozen() || this.session.over) return;
    if (this.session.isBotTurn()) {
      this.schedule(900 + Math.random() * 900, () => this.answerBot());
      return;
    }
    if (this.session.cheats.auto) {
      this.schedule(620, () => {
        if (this.session.cheats.auto) this.tryPick(this.session.level.answer);
      });
    }
  }

  private schedule(delay: number, action: () => void): void {
    this.pending = { delay, action };
  }

  private cancelPending(): void {
    this.pending = null;
  }

  private tryPick(bin: number): void {
    if (this.busy || this.isFrozen() || this.session.over) return;
    if (!this.session.isHumanTurn()) {
      this.showToast("Wait for your turn");
      return;
    }
    this.answerHuman(bin);
  }

  private answerHuman(bin: number): void {
    if (this.busy || !this.session.isHumanTurn()) return;
    const before = this.session.level;
    const outcome = this.session.answer(bin);
    if (!outcome) return;
    this.present(before, outcome);
  }

  private answerBot(): void {
    if (this.busy || this.isFrozen() || !this.session.isBotTurn()) return;
    const before = this.session.level;
    const outcome = this.session.botAnswer();
    if (!outcome) return;
    this.present(before, outcome);
  }

  private present(before: ShapeSorterPuzzle, outcome: AnswerOutcome): void {
    this.busy = true;
    this.pending = null;
    const pick = outcome.pick;

    this.drawBinBackground(this.binNodes[pick.bin], pick.ok ? "good" : "bad");
    const node = this.binNodes[pick.bin];
    if (node) {
      this.tweens.add({
        targets: node.container,
        scaleX: 1.05,
        scaleY: 1.05,
        duration: 110,
        yoyo: true,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    }
    if (pick.ok) this.animateGhost(before);
    this.showToast(
      pick.ok
        ? `+1 ${pick.seat === 0 ? "YOU" : "RIVAL"}`
        : pick.shielded
          ? "Shield saved a heart!"
          : "Miss! -1 heart",
      pick.ok ? "good" : "bad",
    );
    this.updateHud();

    this.schedule(700, () => {
      this.busy = false;
      if (outcome.matchResult) {
        this.showMatchResult(outcome.matchResult);
        return;
      }
      this.refresh();
    });
  }

  private showMatchResult(result: MatchResult): void {
    this.shell.showDialog("result", {
      title: result.winner === 0 ? "You win!" : "Rival wins",
      body: this.resultBody(result),
      actions: [
        { label: "Rematch", onClick: () => this.restartMatch() },
        { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private resultBody(result: MatchResult): string {
    const loser = result.winner === 0 ? 1 : 0;
    const reason =
      result.reason === "hearts"
        ? `${loser === 0 ? "You" : "Rival"} ran out of hearts.`
        : `${result.winner === 0 ? "You" : "Rival"} reached ${TARGET} points first.`;
    const accuracy = (tries: number, hits: number): string =>
      tries > 0 ? `${Math.round((hits / tries) * 100)}%` : "-";
    const assisted = result.cheated ? " Assisted match: the win streak was not counted." : "";
    return (
      `${reason} Final ${result.scores[0]}-${result.scores[1]} \u00b7 ` +
      `You ${accuracy(result.tries[0], result.hits[0])} accuracy \u00b7 ` +
      `Rival ${accuracy(result.tries[1], result.hits[1])}. Best streak ${result.best}.${assisted}`
    );
  }

  /* -------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(4, Math.min(8, Math.round(width * 0.008)));

    const winW = Math.round(Math.min(width - margin * 2, 980));
    const winH = Math.round(Math.min(height - margin * 2, 760));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round((height - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;

    const statusX = winX + 8;
    const statusY = titleY + TITLE_H + 5;
    const statusW = winW - 16;
    const statusH = STATUS_H;

    const contentX = winX + 8;
    const contentY = statusY + statusH + 6;
    const contentW = winW - 16;
    const contentH = winY + winH - 8 - contentY;

    const promptY = contentY + 14;
    const hintY = promptY + 18;

    const gap = Math.max(6, Math.min(12, Math.round(width * 0.012)));
    const binW = Math.round(Math.min(150, Math.max(56, (contentW - 16 - gap * 3) / 4)));
    const binH = Math.round(Math.max(58, Math.min(binW * 1.02, contentH * 0.38)));
    const totalW = binW * 4 + gap * 3;
    const binLeft = Math.round(width / 2 - totalW / 2);
    const binTop = Math.round(contentY + contentH - 6 - binH);

    const itemTop = hintY + 12;
    const itemBottom = binTop - 10;
    const itemH = Math.round(Math.max(44, Math.min(140, itemBottom - itemTop)));
    const itemW = Math.round(Math.min(contentW - 28, 440));
    const itemX = Math.round(width / 2);
    const itemY = Math.round(itemTop + (itemBottom - itemTop) / 2);

    this.metrics = {
      width,
      height,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      statusX,
      statusY,
      statusW,
      statusH,
      contentX,
      contentY,
      contentW,
      contentH,
      promptY,
      hintY,
      itemX,
      itemY,
      itemW,
      itemH,
      gap,
      binW,
      binH,
      binLeft,
      binTop,
      toastY: binTop - 16,
    };

    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.levelText?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.promptText?.setPosition(Math.round(width / 2), Math.round(promptY));
    this.hintText
      ?.setPosition(Math.round(width / 2), Math.round(hintY))
      .setWordWrapWidth(Math.max(180, contentW - 24));

    const wellW = this.statusWellWidth();
    this.youLabel?.setPosition(statusX + 8, statusY + Math.floor(statusH / 2));
    this.rivalLabel?.setPosition(statusX + wellW + 6 + 8, statusY + Math.floor(statusH / 2));

    for (let index = 0; index < this.binNodes.length; index += 1) {
      const node = this.binNodes[index];
      if (!node) continue;
      node.container.setPosition(
        Math.round(binLeft + index * (binW + gap) + binW / 2),
        Math.round(binTop + binH / 2),
      );
      node.hit.setScale(binW / 10, binH / 10);
    }

    this.drawChrome();
    this.drawStatus();
    this.renderTexts();
    this.renderBins();
    this.renderItem();
    if (this.toastActive) this.renderToast();
  }

  private refresh(): void {
    this.renderTexts();
    this.renderBins();
    this.renderItem();
    this.updateHud();
  }

  private statusWellWidth(): number {
    return Math.max(0, Math.floor((this.metrics.statusW - 6) / 2));
  }

  /* ------------------------------- window chrome ---------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    // Silver application window with a hard drop shadow and a double bevel.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3, COL.shadow);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with a stamped icon and a two-pixel groove below.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: VGA.white, N: COL.title, Y: COL.hint, C: COL.accent },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Two sunken status cells for the score wells.
    const wellW = this.statusWellWidth();
    wellRect(g, m.statusX, m.statusY, wellW, m.statusH, COL.paper, {
      light: COL.frame,
      dark: COL.frameDark,
      thickness: 2,
    });
    wellRect(g, m.statusX + wellW + 6, m.statusY, wellW, m.statusH, COL.paper, {
      light: COL.frame,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Paper playfield.
    wellRect(g, m.contentX, m.contentY, m.contentW, m.contentH, COL.paper, {
      light: COL.frame,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawStatus(): void {
    const g = this.statusG;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    if (m.statusW <= 0) return;

    const wellW = this.statusWellWidth();
    const match = this.session.match;
    const target = Math.max(1, this.session.target);

    for (let seat = 0; seat < 2; seat += 1) {
      const x = m.statusX + seat * (wellW + 6);
      const y = m.statusY;

      if (!this.session.over && match.turn === seat) {
        pixelRect(g, x + 2, y + 3, 3, m.statusH - 6, VGA.yellow);
      }

      const hearts = Math.max(0, Math.min(MAX_HEARTS, Math.floor(match.hearts[seat] ?? 0)));
      const slots = Math.max(HEARTS, hearts);
      const heartsW = slots * 9;
      const labelW = 40;
      const blockGap = 2;
      const blockH = 8;
      const avail = wellW - labelW - heartsW - 12;
      const blockW = Math.max(3, Math.min(8, Math.floor((avail - (target - 1) * blockGap) / target)));
      const by = y + Math.floor((m.statusH - blockH) / 2);
      const score = match.scores[seat] ?? 0;
      const done = score >= target;
      const filled = done ? COL.ok : seat === 0 ? VGA.navy : COL.rival;
      const shine = done ? COL.okLight : seat === 0 ? VGA.cyan : VGA.yellow;

      for (let index = 0; index < target; index += 1) {
        const bx = x + labelW + index * (blockW + blockGap);
        if (index < score) {
          pixelRect(g, bx, by, blockW, blockH, filled);
          pixelRect(g, bx, by, blockW, 1, shine);
        } else {
          pixelRect(g, bx, by, blockW, blockH, COL.silverLight);
          pixelRect(g, bx, by, blockW, 1, VGA.white);
        }
      }

      let hx = x + wellW - 8 - (slots - 1) * 9;
      for (let index = 0; index < slots; index += 1) {
        stampSprite(g, HEART, { X: index < hearts ? VGA.red : VGA.gray }, hx, y + Math.floor(m.statusH / 2), 1);
        hx += 9;
      }
    }
  }

  /* ---------------------------------- bins ---------------------------------- */

  private buildBins(): void {
    for (let index = 0; index < 4; index += 1) {
      const bg = this.add.graphics();
      const shape = this.add.graphics();
      const value = this.add
        .text(0, 0, "", pixelTextStyle(24, hex(COL.title), { family: "display" }))
        .setOrigin(0.5);
      const label = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0.5);
      const key = this.add
        .text(0, 0, String(index + 1), pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.tryPick(index));
      const container = this.add.container(0, 0, [bg, shape, value, label, key, hit]);
      this.binNodes.push({ container, bg, shape, value, label, key, hit });
    }
  }

  private renderBins(): void {
    const puzzle = this.session.level;
    const locked = !this.session.isHumanTurn() || this.busy;
    const { binW, binH } = this.metrics;
    const contentY = -Math.round(binH * 0.12);

    for (let index = 0; index < this.binNodes.length; index += 1) {
      const node = this.binNodes[index];
      const bin = puzzle.bins[index];
      if (!node || !bin) continue;

      this.drawBinBackground(node, locked ? "locked" : "neutral");
      if (this.session.cheats.reveal && index === puzzle.answer) {
        const halfW = Math.floor(binW / 2);
        const halfH = Math.floor(binH / 2);
        this.drawBrackets(node.bg, -halfW + 2, -halfH + 2, binW - 4, binH - 4, COL.hint);
      }

      node.shape.clear();
      node.shape.setPosition(0, 0);
      node.value.setText("");
      node.label.setText("");
      node.label.setColor(hex(locked ? COL.frameDark : COL.muted));
      node.value.setColor(hex(locked ? COL.frameDark : COL.title));
      node.key.setColor(hex(locked ? COL.frameDark : COL.muted));

      const radius = Math.max(9, Math.min(22, Math.round(Math.min(binW * 0.18, binH * 0.2))));

      if (bin.type === "shape") {
        this.drawShapeOutline(node.shape, asShape(bin.value), locked ? COL.frameDark : COL.title, radius, 3);
        node.shape.setPosition(0, contentY);
        node.label.setText(bin.label);
      } else if (bin.type === "color") {
        this.drawColorChip(node.shape, colorStep(String(bin.value)), radius);
        node.shape.setPosition(0, contentY);
        node.label.setText(bin.label);
      } else if (bin.type === "word") {
        node.shape.setPosition(0, 0);
        node.value
          .setText(bin.label)
          .setPosition(0, contentY)
          .setFontSize(this.binWordSize(bin.label));
      } else {
        const count = Math.max(0, Math.min(4, Number(bin.value) || 0));
        for (let dot = 0; dot < count; dot += 1) {
          pixelEllipse(
            node.shape,
            Math.round((dot - (count - 1) / 2) * 10),
            contentY - Math.round(binH * 0.14),
            3,
            3,
            locked ? COL.frameDark : COL.muted,
          );
        }
        node.value
          .setText(bin.label)
          .setPosition(0, contentY + 8)
          .setFontSize(binW >= 90 ? 32 : 24);
        node.label.setText(bin.sub ?? "");
      }

      node.label.setPosition(0, Math.round(binH * 0.34)).setFontSize(12);
      node.key
        .setPosition(-Math.floor(binW / 2) + 15, -Math.floor(binH / 2) + 15)
        .setFontSize(12);
    }
  }

  private binWordSize(label: string): PixelTextSize {
    if (label.length <= 4) return 16;
    if (label.length <= 6) return 14;
    return 12;
  }

  private drawBinBackground(node: BinNode | undefined, mode: BinMode): void {
    if (!node) return;
    const { binW, binH } = this.metrics;
    const halfW = Math.floor(binW / 2);
    const halfH = Math.floor(binH / 2);

    const bg = node.bg;
    bg.clear();
    bevelRect(bg, -halfW, -halfH, binW, binH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const wx = -halfW + 4;
    const wy = -halfH + 4;
    const ww = binW - 8;
    const wh = binH - 8;
    wellRect(bg, wx, wy, ww, wh, COL.paper, {
      light: COL.frame,
      dark: COL.frameDark,
      thickness: 2,
    });

    if (mode === "locked") {
      ditherFill(bg, wx + 2, wy + 2, ww - 4, wh - 4, COL.paper, COL.silverLight, DITHER.check25, 2);
    } else if (mode === "good" || mode === "bad") {
      const tone = mode === "good" ? COL.ok : COL.bad;
      ditherFill(bg, wx + 2, wy + 2, ww - 4, wh - 4, COL.paper, tone, DITHER.check25, 2);
      bevelRect(bg, wx, wy, ww, wh, {
        raised: false,
        light: mode === "good" ? COL.okLight : COL.badLight,
        dark: mode === "good" ? COL.okDeep : COL.badDeep,
        thickness: 2,
      });
    }

    // Key cap in the top-left corner.
    const cap = 16;
    const kx = -halfW + 7;
    const ky = -halfH + 7;
    bevelRect(bg, kx, ky, cap, cap, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Check or cross in the top-right corner after an answer.
    if (mode === "good" || mode === "bad") {
      const mx = halfW - 18;
      const my = -halfH + 9;
      if (mode === "good") {
        pixelLine(bg, mx, my + 4, mx + 3, my + 7, VGA.white, 2);
        pixelLine(bg, mx + 3, my + 7, mx + 8, my + 1, VGA.white, 2);
      } else {
        pixelLine(bg, mx, my, mx + 7, my + 7, VGA.white, 2);
        pixelLine(bg, mx + 7, my, mx, my + 7, VGA.white, 2);
      }
    }
  }

  /* ---------------------------------- item ---------------------------------- */

  private renderItem(): void {
    this.itemLayer?.removeAll(true);
    const puzzle = this.session.level;
    const { itemX, itemY, itemW, itemH } = this.metrics;
    const halfW = Math.floor(itemW / 2);
    const halfH = Math.floor(itemH / 2);

    // Ivory item tile: raised bevel over a hard shadow, with corner studs.
    const frame = this.add.graphics();
    frame.setPosition(itemX, itemY);
    hardShadow(frame, -halfW, -halfH, itemW, itemH, 3, COL.shadow);
    bevelRect(frame, -halfW, -halfH, itemW, itemH, {
      fill: COL.paper,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(frame, -halfW + 6, -halfH + 6, 4, 4, COL.title);
    pixelRect(frame, halfW - 10, -halfH + 6, 4, 4, COL.title);
    pixelRect(frame, -halfW + 6, halfH - 10, 4, 4, COL.title);
    pixelRect(frame, halfW - 10, halfH - 10, 4, 4, COL.title);
    this.itemLayer?.add(frame);

    if (puzzle.kind === "pattern" && puzzle.item.seq) {
      this.renderPattern(puzzle.item.seq, itemX, itemY, itemW, itemH);
      return;
    }
    if (puzzle.kind === "odd" && puzzle.item.cells) {
      this.renderOdd(
        puzzle.item.cells,
        colorStep(puzzle.item.color ?? "#808080"),
        itemX,
        itemY,
        itemW,
        itemH,
      );
      return;
    }
    if (puzzle.kind === "count" && puzzle.item.n !== undefined) {
      const count = Math.max(1, puzzle.item.n);
      const radius = Math.max(
        8,
        Math.min(26, Math.floor(Math.min(itemH * 0.3, (itemW - 64) / count / 2))),
      );
      const spacing = Math.min(radius * 2.4, (itemW - 56) / count);
      for (let index = 0; index < count; index += 1) {
        this.addShape(
          puzzle.item.shape ?? "circle",
          colorStep(puzzle.item.color ?? "#808080"),
          radius,
          Math.round(itemX + (index - (count - 1) / 2) * spacing),
          itemY,
        );
      }
      return;
    }

    const radius = Math.max(12, Math.min(48, Math.floor(Math.min(itemH * 0.34, itemW * 0.18))));
    this.addShape(
      puzzle.item.shape ?? "circle",
      colorStep(puzzle.item.color ?? "#808080"),
      radius,
      itemX,
      itemY,
    );
  }

  private renderPattern(
    seq: readonly ShapeKind[],
    x: number,
    y: number,
    itemW: number,
    itemH: number,
  ): void {
    const gap = 8;
    const box = Math.round(Math.max(20, Math.min(56, (itemW - 32 - gap * 5) / 6, itemH - 24)));
    const total = box * 6 + gap * 5;
    const start = Math.round(x - total / 2 + box / 2);

    for (let index = 0; index < 6; index += 1) {
      const cx = start + index * (box + gap);
      const cell = this.add.graphics();
      cell.setPosition(cx, y);
      this.itemLayer?.add(cell);
      if (index < 5) {
        bevelRect(cell, -Math.floor(box / 2), -Math.floor(box / 2), box, box, {
          fill: COL.paper,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        this.addShape(seq[index] ?? "circle", COL.title, Math.round(box * 0.28), cx, y);
      } else {
        wellRect(cell, -Math.floor(box / 2), -Math.floor(box / 2), box, box, COL.paper, {
          light: COL.frame,
          dark: COL.frameDark,
          thickness: 2,
        });
        const mark = this.add
          .text(0, 0, "?", pixelTextStyle(24, hex(COL.title), { family: "display" }))
          .setOrigin(0.5);
        mark.setPosition(cx, y);
        this.itemLayer?.add(mark);
      }
    }
  }

  private renderOdd(
    cells: readonly ShapeKind[],
    color: number,
    x: number,
    y: number,
    itemW: number,
    itemH: number,
  ): void {
    const gap = 10;
    const box = Math.round(Math.max(24, Math.min(64, (itemW - 32 - gap * 3) / 4, itemH - 24)));
    const total = box * 4 + gap * 3;
    const start = Math.round(x - total / 2 + box / 2);

    for (let index = 0; index < 4; index += 1) {
      const cx = start + index * (box + gap);
      const cell = this.add.graphics();
      cell.setPosition(cx, y);
      bevelRect(cell, -Math.floor(box / 2), -Math.floor(box / 2), box, box, {
        fill: COL.paper,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      this.itemLayer?.add(cell);
      this.addShape(cells[index] ?? "circle", color, Math.round(box * 0.3), cx, y);
    }
  }

  private addShape(shape: ShapeKind, color: number, radius: number, x: number, y: number): void {
    const graphics = this.add.graphics();
    graphics.setPosition(x, y);
    this.fillShapeAt(graphics, shape, COL.silverLight, radius, 3, 3);
    this.fillShapeAt(graphics, shape, color, radius, 0, 0);
    this.drawShapeOutline(graphics, shape, COL.ink, radius, 1);
    this.itemLayer?.add(graphics);
  }

  private animateGhost(before: ShapeSorterPuzzle): void {
    const { itemX, itemY, binW } = this.metrics;
    const ghost = this.add.container(itemX, itemY);
    const graphics = this.add.graphics();
    const radius = Math.max(12, Math.min(28, Math.round(binW * 0.18)));
    const color = colorStep(before.ghost.color);
    this.fillShapeAt(graphics, before.ghost.shape, COL.silverLight, radius, 3, 3);
    this.fillShapeAt(graphics, before.ghost.shape, color, radius, 0, 0);
    this.drawShapeOutline(graphics, before.ghost.shape, COL.ink, radius, 1);
    ghost.add(graphics);

    const target = this.binNodes[before.answer]?.container;
    this.tweens.add({
      targets: ghost,
      x: target?.x ?? itemX,
      y: target?.y ?? itemY,
      scaleX: 0.4,
      scaleY: 0.4,
      duration: 420,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => ghost.destroy(),
    });
  }

  /* ------------------------------ pixel shapes ------------------------------ */

  private fillShapeAt(
    g: Phaser.GameObjects.Graphics,
    shape: ShapeKind,
    color: number,
    radius: number,
    ox: number,
    oy: number,
  ): void {
    const r = Math.max(3, Math.round(radius));
    if (shape === "circle") {
      pixelEllipse(g, ox, oy, r, r, color);
      return;
    }
    if (shape === "square") {
      pixelRect(g, ox - r, oy - r, r * 2, r * 2, color);
      return;
    }
    if (shape === "triangle") {
      fillPolygon(
        g,
        [
          [ox, oy - r],
          [ox + r, oy + Math.round(r * 0.82)],
          [ox - r, oy + Math.round(r * 0.82)],
        ],
        color,
      );
      return;
    }
    fillPolygon(g, this.starPoints(ox, oy, r, Math.round(r * 0.5)), color);
  }

  private drawShapeOutline(
    g: Phaser.GameObjects.Graphics,
    shape: ShapeKind,
    color: number,
    radius: number,
    thickness: number,
  ): void {
    const r = Math.max(4, Math.round(radius));
    const t = Math.max(1, Math.round(thickness));
    if (shape === "circle") {
      pixelEllipseOutline(g, 0, 0, r, r, color, t);
      return;
    }
    if (shape === "square") {
      this.strokeBox(g, -r, -r, r * 2, color, t);
      return;
    }
    if (shape === "triangle") {
      this.strokePoints(
        g,
        [
          [0, -r],
          [r, Math.round(r * 0.82)],
          [-r, Math.round(r * 0.82)],
        ],
        color,
        t,
      );
      return;
    }
    this.strokePoints(g, this.starPoints(0, 0, r, Math.round(r * 0.5)), color, t);
  }

  private strokeBox(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
    thickness: number,
  ): void {
    pixelRect(g, x, y, size, thickness, color);
    pixelRect(g, x, y + size - thickness, size, thickness, color);
    pixelRect(g, x, y, thickness, size, color);
    pixelRect(g, x + size - thickness, y, thickness, size, color);
  }

  private strokePoints(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
    size: number,
  ): void {
    for (let index = 0; index < points.length; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % points.length];
      if (!from || !to) continue;
      pixelLine(g, from[0], from[1], to[0], to[1], color, size);
    }
  }

  private starPoints(
    cx: number,
    cy: number,
    outer: number,
    inner: number,
  ): Array<[number, number]> {
    const points: Array<[number, number]> = [];
    for (let index = 0; index < 10; index += 1) {
      const radius = index % 2 === 0 ? outer : inner;
      const angle = -Math.PI / 2 + (index * Math.PI) / 5;
      points.push([
        Math.round(cx + Math.cos(angle) * radius),
        Math.round(cy + Math.sin(angle) * radius),
      ]);
    }
    return points;
  }

  private drawColorChip(g: Phaser.GameObjects.Graphics, color: number, radius: number): void {
    const r = Math.max(6, Math.round(radius));
    const size = r * 2;
    pixelRect(g, -r, -r, size, size, color);
    pixelRect(g, -r, -r, size, 2, VGA.white);
    pixelRect(g, -r, -r, 2, size, VGA.white);
    pixelRect(g, -r, -r + size - 2, size, 2, MIX.inkMuted);
    pixelRect(g, -r + size - 2, -r, 2, size, MIX.inkMuted);
    this.strokeBox(g, -r, -r, size, VGA.black, 1);
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(8, Math.floor(Math.min(width, height) * 0.3)));
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + width - len, y, len, t, color);
    pixelRect(g, x + width - t, y, t, len, color);
    pixelRect(g, x, y + height - t, len, t, color);
    pixelRect(g, x, y + height - len, t, len, color);
    pixelRect(g, x + width - len, y + height - t, len, t, color);
    pixelRect(g, x + width - t, y + height - len, t, len, color);
  }

  /* ---------------------------------- toast --------------------------------- */

  private showToast(message: string, kind: ToastKind = "info"): void {
    if (!this.toastText) return;
    this.toastKind = kind;
    this.toastActive = true;
    this.toastText.setText(message).setAlpha(1);
    this.renderToast();
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1500, () => {
      this.toastTimer = null;
      this.toastActive = false;
      this.toastText?.setAlpha(0);
      this.toastG?.clear();
    });
  }

  private renderToast(): void {
    const g = this.toastG;
    const text = this.toastText;
    if (!g || !text) return;
    g.clear();
    const m = this.metrics;
    const w = Math.ceil(text.width) + 34;
    const h = 24;
    const x = Math.round(m.width / 2 - w / 2);
    const y = Math.round(m.toastY - h / 2);

    hardShadow(g, x, y, w, h, 2, COL.shadow);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const tone = this.toastKind === "good" ? COL.ok : this.toastKind === "bad" ? COL.bad : COL.title;
    pixelRect(g, x + 6, y + 8, 8, 8, tone);
    if (this.toastKind === "good") {
      pixelLine(g, x + 7, y + 12, x + 9, y + 14, VGA.white, 2);
      pixelLine(g, x + 9, y + 14, x + 13, y + 9, VGA.white, 2);
    } else if (this.toastKind === "bad") {
      pixelLine(g, x + 7, y + 9, x + 12, y + 14, VGA.white, 2);
      pixelLine(g, x + 12, y + 9, x + 7, y + 14, VGA.white, 2);
    } else {
      pixelRect(g, x + 9, y + 9, 2, 4, VGA.white);
      pixelRect(g, x + 9, y + 14, 2, 2, VGA.white);
    }

    text.setPosition(Math.round(m.width / 2) + 4, m.toastY);
  }

  private renderTexts(): void {
    const puzzle = this.session.level;
    this.promptText?.setText(puzzle.prompt);
    const reveal = this.session.cheats.reveal
      ? ` \u00b7 Answer: ${puzzle.bins[puzzle.answer]?.label ?? "?"}`
      : "";
    this.hintText?.setText(puzzle.hint + reveal);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const match = session.match;
    this.shell.setChip(
      "level",
      session.levelIndex <= CAMPAIGN_LEVELS ? `${session.levelIndex}/${CAMPAIGN_LEVELS}` : `${session.levelIndex}+`,
    );
    this.shell.setChip("score", `${match.scores[0]}/${session.target}`);
    this.shell.setChip("rival", `${match.scores[1]}/${session.target} ${heartsLabel(match.hearts[1])}`);
    this.shell.setChip("hearts", heartsLabel(match.hearts[0]));
    this.shell.setChip("turn", session.over ? "DONE" : match.turn === 0 ? "YOU" : "RIVAL");
    this.shell.setChip("kind", session.level.label);
    this.shell.setChip("best", String(session.best));

    this.levelText?.setText(
      session.levelIndex <= CAMPAIGN_LEVELS
        ? `LV ${session.levelIndex}/${CAMPAIGN_LEVELS}`
        : `LV ${session.levelIndex}+`,
    );
    this.drawStatus();
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    const key = event.key;
    if (key === "h" || key === "H" || key === "?") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartMatch();
      return;
    }
    if (key === "Enter") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (this.session.over && !this.shell.isDialogOpen("result")) this.restartMatch();
      return;
    }

    const bin = ["1", "2", "3", "4"].indexOf(key);
    if (bin >= 0) {
      event.preventDefault();
      this.tryPick(bin);
    }
  }

  private pollPad(): void {
    for (let index = 0; index < 4; index += 1) {
      if (this.shell.consumePress(0, `bin${index + 1}`)) this.tryPick(index);
    }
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
}
