/*
 * Phaser view for pairs-memory. Rules, the clock and campaign progress live in
 * logic.ts/session.ts/levels.ts; this file draws the OS 9x card table - a silver
 * window on a dithered teal desktop, a sunken tray of beveled cards, dithered
 * lattice backs, chunky pixel faces and sunken HUD wells - and wires pointer,
 * keyboard and touch-pad input into the session.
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
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { BACK_EMBLEM, FALLBACK_ICON, ICONS, TITLE_ICON, drawLattice } from "./art";
import { CAMPAIGN_LEVELS } from "./levels";
import { shapeAt } from "./logic";
import { PairsMemorySession, formatTime, type LoseResult, type WinResult } from "./session";

const C = cartridge("pairs-memory");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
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
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: C.danger,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "pairs-memory-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["MOVES", "PAIRS", "TIME", "BEST"] as const;

/** Matched faces invert to navy with a lime icon, per the design brief. */
const MATCHED_ICON: Record<string, number> = {
  M: VGA.lime,
  D: MIX.deepGreen,
  L: VGA.white,
};

export interface PairsMemorySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CardNode {
  index: number;
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  card: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Metrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  hudY: number;
  hudH: number;
  wells: WellBox[];
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  statusY: number;
  statusH: number;
}

function defaultMetrics(): Metrics {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 0,
    titleY: 0,
    titleW: 800,
    innerX: 0,
    innerY: 0,
    innerW: 800,
    innerH: 600,
    hudY: 0,
    hudH: 44,
    wells: [],
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 400,
    statusY: 0,
    statusH: 22,
  };
}

const MISS_DELAY = 750;
const HINT_DURATION = 1200;

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

/** Phaser view for pairs-memory; all rules live in logic.ts/session.ts. */
export class PairsMemoryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: PairsMemorySceneCallbacks;
  private readonly session: PairsMemorySession;
  private cards: CardNode[] = [];
  private board: BoardMetrics = { left: 0, top: 0, cell: 0, card: 0 };
  private cursor = 0;
  private cursorG: Phaser.GameObjects.Graphics | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private preview: number[] = [];
  private hintRemaining = 0;
  private missRemaining = 0;
  private peek = false;
  private freezeClock = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: PairsMemorySceneCallbacks = {}) {
    super("pairs-memory");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new PairsMemorySession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.buildStage();
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    const frozen = this.isFrozen();
    this.session.pause(frozen);
    if (!frozen) {
      this.session.tick();
      this.advanceMiss(delta);
      this.advanceHint(delta);
    }
    this.pollPad();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.buildBoard();
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.buildBoard();
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.buildBoard();
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.buildBoard();
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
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

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  togglePeek(): void {
    this.peek = !this.peek;
    this.syncAll();
    this.setStatus(this.peek ? "PEEK ON - ALL CARDS SHOWN" : "FLIP TWO CARDS TO FIND A PAIR");
  }

  isPeek(): boolean {
    return this.peek;
  }

  toggleFreeze(): void {
    this.freezeClock = !this.freezeClock;
    this.setStatus(this.freezeClock ? "CLOCK FROZEN" : "CLOCK RUNNING");
  }

  isClockFrozen(): boolean {
    return this.freezeClock;
  }

  addTimeCheat(): void {
    this.session.addTime(30);
  }

  resetMovesCheat(): void {
    this.session.resetMoves();
    this.updateHud();
  }

  matchPairCheat(): void {
    if (this.missRemaining > 0) return;
    if (!this.session.matchPairCheat()) return;
    this.syncAll();
    this.updateHud();
    this.setStatus("CHEAT: ONE PAIR MATCHED", "good");
  }

  hint(): void {
    if (this.isFrozen() || this.missRemaining > 0 || this.session.over) return;
    const pair = this.session.hintPair();
    if (!pair) return;
    this.preview = [...pair];
    this.hintRemaining = HINT_DURATION;
    for (const index of pair) this.drawCard(this.cardAt(index));
    this.setStatus("HINT: THESE TWO MATCH");
  }

  private isFrozen(): boolean {
    return this.freezeClock || this.shell.isDialogOpen() || this.shell.isPaused();
  }

  /* ------------------------------- stage ------------------------------- */

  private buildStage(): void {
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chrome = this.add.graphics();
    this.cursorG = this.add.graphics().setDepth(20);

    this.titleText = this.add
      .text(0, 0, "PAIRS.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
  }

  private buildBoard(): void {
    for (const node of this.cards) node.container.destroy();
    this.cards = [];
    this.preview = [];
    this.hintRemaining = 0;
    this.missRemaining = 0;

    for (let index = 0; index < this.session.deck.length; index += 1) {
      const face = this.add.graphics();
      const icon = this.add.graphics();
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.flip(index));
      const container = this.add.container(0, 0, [face, icon, hit]);
      this.cards.push({ index, container, face, icon, hit });
    }

    this.cursor = 0;
    this.layout();
  }

  /* ------------------------------- layout ------------------------------ */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 300;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayY = hudY + hudH + gap;
    const trayX = innerX;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    const wellGap = 6;
    const wellCount = innerW >= 380 ? 4 : 3;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const cols = this.session.cols;
    const rows = this.session.rows;
    const cell = Math.max(
      12,
      Math.floor(Math.min((trayW - 16) / cols, (trayH - 16) / rows, 140)),
    );
    const cardGap = Math.max(2, Math.min(8, Math.round(cell * 0.08)));
    const card = Math.max(8, cell - cardGap);
    const boardW = cell * cols;
    const boardH = cell * rows;
    this.board = {
      left: trayX + Math.round((trayW - boardW) / 2),
      top: trayY + Math.round((trayH - boardH) / 2),
      cell,
      card,
    };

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
      innerX,
      innerY,
      innerW,
      innerH,
      hudY,
      hudH,
      wells,
      trayX,
      trayY,
      trayW,
      trayH,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 5);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 15));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    for (const node of this.cards) {
      const col = node.index % cols;
      const row = Math.floor(node.index / cols);
      node.container.setPosition(
        this.board.left + (col + 0.5) * cell,
        this.board.top + (row + 0.5) * cell,
      );
      node.hit.setScale(this.board.card / 10);
      this.drawCard(node);
    }

    this.drawChrome();
    this.drawCursor();
  }

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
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

    // Navy title bar with a stamped card mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: COL.titleInk, N: COL.title, Y: VGA.yellow },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: moves, pairs, time and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // The card tray is a sunken silver well with a light dither weave.
    wellRect(g, m.trayX, m.trayY, m.trayW, m.trayH, COL.silverLight, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.trayX + 2,
      m.trayY + 2,
      m.trayW - 4,
      m.trayH - 4,
      COL.silverLight,
      COL.frame,
      DITHER.check25,
      4,
    );

    // Status line under the tray.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* -------------------------------- cards ------------------------------ */

  private drawCard(node: CardNode | null | undefined): void {
    if (!node) return;
    const s = Math.max(8, Math.round(this.board.card));
    const half = Math.floor(s / 2);
    const faceUp = this.isFaceUp(node.index);
    const matched = this.session.matched.includes(node.index);
    const pending = !matched && this.missRemaining > 0 && this.session.open.includes(node.index);
    const hinted = this.preview.includes(node.index);

    node.face.clear();
    node.icon.clear();

    if (!faceUp) {
      this.drawBack(node.face, s, half);
      return;
    }

    const fill = matched ? COL.title : COL.paper;
    const light = matched ? COL.okLight : COL.frameLight;
    const dark = matched ? COL.titleDeep : COL.frameDark;
    bevelRect(node.face, -half, -half, s, s, { fill, light, dark, thickness: 2 });

    const inner = s - 6;
    if (inner >= 8) {
      wellRect(
        node.face,
        -half + 3,
        -half + 3,
        inner,
        inner,
        matched ? MIX.deepNavy : COL.silverLight,
        {
          light: matched ? VGA.cyan : COL.frameLight,
          dark: matched ? COL.titleDeep : COL.frameDark,
          thickness: 1,
        },
      );
      if (!matched && inner >= 20) {
        ditherFill(
          node.face,
          -half + 5,
          -half + 5,
          inner - 4,
          inner - 4,
          COL.silverLight,
          COL.paper,
          DITHER.check25,
          4,
        );
      }
    }

    const shape = shapeAt(this.session.deck[node.index] ?? 0);
    const spec = ICONS[shape.id] ?? FALLBACK_ICON;
    const target = Math.max(8, Math.floor(s * 0.56));
    const iconScale = Math.max(1, Math.floor(target / 12));
    stampSprite(node.icon, spec.rows, matched ? MATCHED_ICON : spec.palette, 0, 0, iconScale);

    if (matched) this.drawBrackets(node.face, half, COL.okLight, 2);
    else if (pending) this.drawBrackets(node.face, half, COL.bad, 2);
    if (hinted) this.drawBrackets(node.icon, half, COL.reward, 1);
  }

  private drawBack(g: Phaser.GameObjects.Graphics, s: number, half: number): void {
    bevelRect(g, -half, -half, s, s, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (s < 18) {
      pixelRect(g, -half + 3, -half + 3, s - 6, s - 6, COL.title);
      return;
    }

    wellRect(g, -half + 3, -half + 3, s - 6, s - 6, COL.title, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const inset = 5;
    const iw = s - inset * 2;
    if (iw < 8) return;
    const x = -half + inset;
    const y = -half + inset;
    ditherFill(g, x, y, iw, iw, COL.title, MIX.deepNavy, DITHER.check50, 4);
    if (iw < 24) {
      pixelRect(g, -1, -1, 2, 2, COL.accent);
      return;
    }
    drawLattice(g, x, y, iw, VGA.blue, iw >= 80 ? 10 : 8);
    const scale = Math.max(1, Math.min(4, Math.floor(iw / 22)));
    stampSprite(g, BACK_EMBLEM.rows, BACK_EMBLEM.palette, 0, 0, scale);
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    half: number,
    color: number,
    inset = 2,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(10, Math.floor(half / 2)));
    const x0 = -half + inset;
    const y0 = -half + inset;
    const x1 = half - inset;
    const y1 = half - inset;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private isFaceUp(index: number): boolean {
    return (
      this.peek ||
      this.preview.includes(index) ||
      this.session.open.includes(index) ||
      this.session.matched.includes(index)
    );
  }

  private drawCursor(): void {
    const g = this.cursorG;
    if (!g) return;
    g.clear();
    if (this.cards.length === 0) return;
    const cols = this.session.cols;
    const col = this.cursor % cols;
    const row = Math.floor(this.cursor / cols);
    const cx = Math.round(this.board.left + (col + 0.5) * this.board.cell);
    const cy = Math.round(this.board.top + (row + 0.5) * this.board.cell);
    const half = Math.floor(this.board.card / 2) + 3;
    const len = Math.max(4, Math.min(9, Math.floor(this.board.card * 0.18)));
    const t = 2;
    const x0 = cx - half;
    const y0 = cy - half;
    const x1 = cx + half;
    const y1 = cy + half;
    pixelRect(g, x0, y0, len, t, VGA.yellow);
    pixelRect(g, x0, y0, t, len, VGA.yellow);
    pixelRect(g, x1 - len, y0, len, t, VGA.yellow);
    pixelRect(g, x1 - t, y0, t, len, VGA.yellow);
    pixelRect(g, x0, y1 - t, len, t, VGA.yellow);
    pixelRect(g, x0, y1 - len, t, len, VGA.yellow);
    pixelRect(g, x1 - len, y1 - t, len, t, VGA.yellow);
    pixelRect(g, x1 - t, y1 - len, t, len, VGA.yellow);
  }

  private syncAll(): void {
    for (const node of this.cards) this.drawCard(node);
    this.drawCursor();
  }

  private cardAt(index: number): CardNode | null {
    return this.cards[index] ?? null;
  }

  private flip(index: number): void {
    if (this.isFrozen() || this.missRemaining > 0) return;
    const event = this.session.flip(index);
    this.cursor = index;

    if (event === "already" || event === "locked") {
      const node = this.cardAt(index);
      if (node) {
        this.tweens.add({
          targets: node.container,
          x: node.container.x - 6,
          duration: 50,
          yoyo: true,
          repeat: 2,
          ease: steppedEase,
        });
      }
      this.setStatus(event === "already" ? "CARD IS ALREADY OPEN" : "WAIT FOR THE CARDS TO CLOSE");
      this.drawCursor();
      return;
    }

    this.drawCard(this.cardAt(index));
    this.drawCursor();

    if (event === "flip") {
      const node = this.cardAt(index);
      if (node) this.pulseCard(node);
      this.setStatus("ONE MORE CARD");
    } else if (event === "miss") {
      this.missRemaining = MISS_DELAY;
      this.drawCard(this.cardAt(this.session.open[0] ?? index));
      this.drawCard(this.cardAt(this.session.open[1] ?? index));
      this.setStatus("NO MATCH - CARDS CLOSE", "bad");
    } else if (event === "match" || event === "win") {
      for (const matchedIndex of this.session.matched) this.drawCard(this.cardAt(matchedIndex));
      const node = this.cardAt(index);
      if (node) {
        this.tweens.add({
          targets: node.container,
          scaleX: 1.08,
          scaleY: 1.08,
          duration: 140,
          yoyo: true,
          ease: steppedEase,
        });
      }
      this.setStatus(event === "win" ? "ALL PAIRS FOUND!" : "MATCH! PAIR FOUND", "good");
    }
  }

  /** Stepped flip pulse; no easing curve, just four discrete frames. */
  private pulseCard(node: CardNode): void {
    this.tweens.killTweensOf(node.container);
    node.container.setScale(1);
    this.tweens.add({
      targets: node.container,
      scaleX: 1.06,
      scaleY: 0.94,
      duration: 80,
      yoyo: true,
      ease: steppedEase,
      onComplete: () => node.container.setScale(1),
    });
  }

  private advanceMiss(delta: number): void {
    if (this.missRemaining <= 0) return;
    this.missRemaining -= delta;
    if (this.missRemaining > 0) return;
    this.missRemaining = 0;
    const missed = [...this.session.open];
    this.session.resolveMiss();
    for (const index of missed) this.drawCard(this.cardAt(index));
    this.updateHud();
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
  }

  private advanceHint(delta: number): void {
    if (this.hintRemaining <= 0) return;
    this.hintRemaining -= delta;
    if (this.hintRemaining > 0) return;
    this.hintRemaining = 0;
    const previous = this.preview;
    this.preview = [];
    for (const index of previous) this.drawCard(this.cardAt(index));
    this.setStatus("FLIP TWO CARDS TO FIND A PAIR");
  }

  private moveCursor(dx: number, dy: number): void {
    const cols = this.session.cols;
    const rows = this.session.rows;
    const col = Phaser.Math.Clamp((this.cursor % cols) + dx, 0, cols - 1);
    const row = Phaser.Math.Clamp(Math.floor(this.cursor / cols) + dy, 0, rows - 1);
    this.cursor = row * cols + col;
    this.drawCursor();
  }

  private pollPad(): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      flip: this.shell.consumePress(0, "flip"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.flip) this.flip(this.cursor);
    if (pressed.hint) this.hint();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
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
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "Enter") {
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
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        this.flip(this.cursor);
        event.preventDefault();
      }
      return;
    }
    if (this.isFrozen()) return;

    if (/^[0-9]$/.test(event.key)) {
      const digit = Number(event.key);
      const index = digit === 0 ? 9 : digit - 1;
      if (index < this.cards.length) this.flip(index);
      event.preventDefault();
      return;
    }

    if (event.code === "ArrowLeft") {
      this.moveCursor(-1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(0, -1);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(0, 1);
      event.preventDefault();
    } else if (event.code === "Space") {
      this.flip(this.cursor);
      event.preventDefault();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }

  /* --------------------------------- HUD ------------------------------- */

  private setStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? COL.ok : kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > 100 ? `E${session.levelIndex}` : String(session.levelIndex));
    this.shell.setChip("pairs", `${session.pairsMatched}/${session.pairsTotal}`);
    this.shell.setChip("moves", `${session.moves}/${session.moveLimit}`);
    this.shell.setChip("time", `${session.timeLeft}s`);
    const best = session.best;
    this.shell.setChip("best", best ? `${best.moves}mv ${formatTime(best.timeSec)}` : "—");

    const values = [
      `${session.moves}/${session.moveLimit}`,
      `${session.pairsMatched}/${session.pairsTotal}`,
      `${session.timeLeft}s`,
      best ? `${best.moves}mv ${formatTime(best.timeSec)}` : "—",
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.wellValues[2]?.setColor(hex(session.timeLeft <= 10 ? VGA.red : COL.ink));
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.cols}x${session.rows}`);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.setStatus("ALL PAIRS FOUND!", "good");
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const title = result.level >= CAMPAIGN_LEVELS ? "Level cleared!" : "Level complete!";
      const unlocked = result.level === CAMPAIGN_LEVELS ? " Endless levels unlocked from 101." : "";
      const best = result.best ? " New best!" : "";
      const cheat = result.cheated ? " Cheat used: progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)}.` +
          `${best}${cheat}${unlocked}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.syncAll();
    this.setStatus("ROUND OVER", "bad");
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Level failed",
        body: `${result.reason} Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)}.`,
        actions: [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
