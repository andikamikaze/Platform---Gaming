/*
 * Phaser view for arrow-maze. All rules live in logic.ts/session.ts; this file
 * draws the OS 9x maze table - a silver window on a dithered teal desktop, a
 * sunken paper well, beveled key-cap arrows in VGA inks, a yellow active path,
 * checkered exit lanes and sunken HUD wells - and turns pointer/keyboard/pad
 * input into session actions.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  DIR_VECTORS,
  type BoardArrow,
  type Direction,
  type FireOutcome,
  type Point,
  dirOfVector,
  isRemovable,
  railCumulative,
  railSlice,
} from "./logic";
import { ArrowMazeSession, formatTime, type LoseResult, type WinResult } from "./session";

const C = cartridge("arrow-maze");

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
  wall: MIX.inkMuted,
  wallLight: VGA.gray,
  wallDark: VGA.black,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
  accent: C.accent,
  reward: C.reward,
  danger: C.danger,
  ok: VGA.green,
  bad: VGA.maroon,
  cursor: VGA.yellow,
} as const;

/** Legacy neon arrow inks mapped onto the VGA set so arrows stay in palette. */
const ARROW_INK = [VGA.magenta, VGA.cyan, VGA.lime, VGA.yellow, VGA.purple] as const;

const DESKTOP_KEY = "arrow-maze-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["TIME", "LIVES", "ARROWS", "SCORE"] as const;

/** Chunky right-arrow title mark, stamped into the navy title bar. */
const TITLE_ICON = {
  rows: [
    "...WW.....",
    "...WWW....",
    "...WWWW...",
    "...WWWWW..",
    "WWWWWWWWW.",
    "WWWWWWWWW.",
    "...WWWWW..",
    "...WWWW...",
    "...WWW....",
    "...WW.....",
  ],
  palette: { W: VGA.white } as Record<string, number>,
};

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface StageMetrics {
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

function defaultStage(): StageMetrics {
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

interface Flyer {
  graphics: Phaser.GameObjects.Graphics;
  rail: Point[];
  cumulative: number[];
  total: number;
  bodyLength: number;
  dir: Direction;
  palette: number;
  progress: number;
  duration: number;
  elapsed: number;
}

export interface ArrowMazeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Four stepped frames; no easing curves anywhere in the scene. */
function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

/** Phaser view for arrow-maze. */
export class ArrowMazeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ArrowMazeSceneHooks;
  private readonly session: ArrowMazeSession;
  private readonly arrowNodes = new Map<number, Phaser.GameObjects.Graphics>();
  private readonly flyers: Flyer[] = [];
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private cursorGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardZone: Phaser.GameObjects.Zone | null = null;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private stage: StageMetrics = defaultStage();
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 32 };
  private cursor = { x: 0, y: 0 };
  private hotId = 0;
  private hintId: number | null = null;
  private padVisible = false;

  constructor(shell: GameShell, hooks: ArrowMazeSceneHooks) {
    super("arrow-maze");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ArrowMazeSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
    });
  }

  get cheats(): ArrowMazeSession["cheats"] {
    return this.session.cheats;
  }

  get hintsLeft(): number {
    return this.session.hints;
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
      .setOrigin(0, 0)
      .setDepth(-1);
    this.boardPanel = this.add.graphics().setDepth(0);
    this.cursorGraphics = this.add.graphics().setDepth(8);
    this.buildText();

    this.boardZone = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(10);
    this.boardZone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerFire(pointer));
    this.boardZone.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerHover(pointer));

    this.cursor = {
      x: Math.floor(this.session.board.w / 2),
      y: Math.floor(this.session.board.h / 2),
    };
    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      for (const flyer of this.flyers) flyer.graphics.destroy();
      this.flyers.length = 0;
    });
    this.updateHud();
    this.setStatus("PULL EVERY ARROW OUT");
  }

  update(_time: number, delta: number): void {
    this.session.tick(delta);
    this.updateFlyers(delta);

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      fire: this.shell.consumePress(0, "fire"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.guard()) return;
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.fire) this.fireCursor();
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  restartCampaign(): void {
    this.shell.hideDialog("result");
    this.session.restartCampaign();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.rebuild();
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

  toggleFreeze(): void {
    this.session.cheat("freeze");
    this.setStatus(this.session.cheats.freeze ? "TIMER FROZEN" : "TIMER RUNNING");
  }

  toggleReveal(): void {
    this.session.cheat("reveal");
    this.redrawArrows();
    this.setStatus(this.session.cheats.reveal ? "EXIT LANES SHOWN" : "EXIT LANES HIDDEN");
  }

  toggleSafe(): void {
    this.session.cheat("safe");
    this.setStatus(this.session.cheats.safe ? "SAFE MODE ON - NO LIFE LOST" : "SAFE MODE OFF");
  }

  addTime(): void {
    this.session.cheat("time");
    this.setStatus("+30 SECONDS");
  }

  fireBest(): void {
    const outcome = this.session.fireBest();
    if (outcome.kind === "removed") {
      this.redrawArrows();
      this.spawnFlyer(outcome);
    }
  }

  skipBoard(): void {
    this.session.cheat("skip");
    this.redrawArrows();
    this.setStatus("BOARD SKIPPED", "good");
  }

  hint(): void {
    if (!this.guard()) return;
    const result = this.session.hint();
    if (!result) {
      this.setStatus("NO HINT AVAILABLE", "bad");
      return;
    }
    this.hintId = result.id;
    this.pulseCell(result.cell, COL.cursor);
    this.redrawArrows();
    this.setStatus("HINT: THIS ARROW CAN LEAVE");
    this.time.delayedCall(1900, () => {
      if (this.hintId !== result.id) return;
      this.hintId = null;
      this.redrawArrows();
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private guard(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-UP", () => this.moveCursor(0, -1));
    keyboard.on("keydown-DOWN", () => this.moveCursor(0, 1));
    keyboard.on("keydown-LEFT", () => this.moveCursor(-1, 0));
    keyboard.on("keydown-RIGHT", () => this.moveCursor(1, 0));
    keyboard.on("keydown-W", () => this.moveCursor(0, -1));
    keyboard.on("keydown-S", () => this.moveCursor(0, 1));
    keyboard.on("keydown-A", () => this.moveCursor(-1, 0));
    keyboard.on("keydown-D", () => this.moveCursor(1, 0));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.fireCursor();
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.fireCursor();
    });
    keyboard.on("keydown-I", () => this.hint());
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-R", () => {
      if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
        this.restartLevel();
      }
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE,ENTER");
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
    if (this.shell.isDialogOpen() || this.session.over) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- layout ---------------------------------- */

  private buildText(): void {
    this.titleText = this.add
      .text(0, 0, "ARROW.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })).setOrigin(0, 0),
      );
      this.wellValues.push(
        this.add.text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" })).setOrigin(0, 0),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
  }

  private layout(): void {
    const { width, height } = this.scale;
    const board = this.session.board;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = this.padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(260, Math.min(width - margin * 2, 760));
    const winH = Math.max(240, Math.min(availH, 680));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 320;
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
    const wellW = Math.floor((innerW - wellGap * (WELL_LABELS.length - 1)) / WELL_LABELS.length);
    const wells: WellBox[] = [];
    for (let index = 0; index < WELL_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const cell = Math.max(12, Math.floor(Math.min((trayW - 16) / board.w, (trayH - 16) / board.h, 80)));
    const boardWidth = cell * board.w;
    const boardHeight = cell * board.h;
    this.metrics = {
      left: trayX + Math.floor((trayW - boardWidth) / 2),
      top: trayY + Math.floor((trayH - boardHeight) / 2),
      cell,
    };

    this.stage = {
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
      if (!well) return;
      text.setPosition(well.x + 6, well.y + 4);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setFontSize(compact ? 16 : 24);
      text.setPosition(well.x + 6, well.y + (compact ? 15 : 17));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.boardZone?.setPosition(this.metrics.left + Math.round(boardWidth / 2), this.metrics.top + Math.round(boardHeight / 2));
    this.boardZone?.setSize(boardWidth, boardHeight);
    const hitArea = this.boardZone?.input?.hitArea;
    if (hitArea instanceof Phaser.Geom.Rectangle) {
      hitArea.width = boardWidth;
      hitArea.height = boardHeight;
    }

    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x, 0, board.w - 1),
      y: Phaser.Math.Clamp(this.cursor.y, 0, board.h - 1),
    };
    this.drawChrome();
    this.redrawArrows();
    this.drawCursor();
  }

  private rebuild(): void {
    this.hintId = null;
    this.hotId = 0;
    this.cursor = {
      x: Math.floor(this.session.board.w / 2),
      y: Math.floor(this.session.board.h / 2),
    };
    this.layout();
    this.updateHud();
    this.setStatus("PULL EVERY ARROW OUT");
  }

  /* -------------------------------- rendering -------------------------------- */

  private drawChrome(): void {
    const g = this.boardPanel;
    if (!g) return;
    const m = this.stage;
    const b = this.metrics;
    const board = this.session.board;
    const boardWidth = b.cell * board.w;
    const boardHeight = b.cell * board.h;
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

    // Navy title bar with a stamped arrow mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON.rows, TITLE_ICON.palette, m.titleX + 9, m.titleY + Math.floor(TITLE_H / 2), 1);

    // HUD wells: time, lives, arrows left and score.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // The maze table is a raised dark block wall around the paper well.
    hardShadow(g, m.trayX, m.trayY, m.trayW, m.trayH, 2);
    bevelRect(g, m.trayX, m.trayY, m.trayW, m.trayH, {
      fill: COL.wall,
      light: COL.wallLight,
      dark: COL.wallDark,
      thickness: 2,
    });
    ditherFill(g, m.trayX + 2, m.trayY + 2, m.trayW - 4, m.trayH - 4, COL.wall, MIX.deepGray, DITHER.check25, 2);

    // Corner wall blocks, so the tray reads as stacked masonry.
    const block = 8;
    for (const [bx, by] of [
      [m.trayX + 2, m.trayY + 2],
      [m.trayX + m.trayW - block - 2, m.trayY + 2],
      [m.trayX + 2, m.trayY + m.trayH - block - 2],
      [m.trayX + m.trayW - block - 2, m.trayY + m.trayH - block - 2],
    ] as const) {
      bevelRect(g, bx, by, block, block, {
        fill: COL.wall,
        light: COL.wallLight,
        dark: COL.wallDark,
        thickness: 1,
      });
    }

    // Sunken paper well with graph-paper seams and centre dots.
    wellRect(g, b.left, b.top, boardWidth, boardHeight, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    for (let col = 1; col < board.w; col += 1) {
      pixelRect(g, b.left + col * b.cell, b.top + 2, 1, boardHeight - 4, COL.silverLight);
    }
    for (let row = 1; row < board.h; row += 1) {
      pixelRect(g, b.left + 2, b.top + row * b.cell, boardWidth - 4, 1, COL.silverLight);
    }
    for (let index = 0; index < board.grid.length; index += 1) {
      const box = this.cellBox(index);
      pixelRect(g, box.x + Math.floor(box.w / 2), box.y + Math.floor(box.h / 2), 1, 1, COL.gray);
    }

    // Status line under the maze table.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private redrawArrows(): void {
    for (const node of this.arrowNodes.values()) node.destroy();
    this.arrowNodes.clear();
    for (const arrow of this.session.board.arrows.values()) {
      const graphics = this.add.graphics().setDepth(5);
      this.drawArrow(graphics, arrow);
      this.arrowNodes.set(arrow.id, graphics);
    }
  }

  private drawArrow(graphics: Phaser.GameObjects.Graphics, arrow: BoardArrow): void {
    const cell = this.metrics.cell;
    const hot = this.hotId === arrow.id;
    const hinted = this.hintId === arrow.id;
    const active = hot || hinted;
    const ink = ARROW_INK[arrow.palette % ARROW_INK.length] ?? VGA.cyan;
    const pathInk = active ? COL.cursor : ink;
    const cap = Math.max(10, Math.round(cell - 4));
    const thick = Math.max(2, Math.round(cell * 0.2));

    if ((this.session.cheats.reveal || hinted) && isRemovable(this.session.board, arrow.id)) {
      this.drawExitLane(graphics, arrow);
    }

    for (const index of arrow.cells) {
      const box = this.cellBox(index);
      const x = box.x + Math.floor((box.w - cap) / 2);
      const y = box.y + Math.floor((box.h - cap) / 2);
      bevelRect(graphics, x, y, cap, cap, {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      bevelRect(graphics, x + 2, y + 2, cap - 4, cap - 4, {
        raised: false,
        fill: COL.ink,
        light: MIX.inkMuted,
        dark: VGA.black,
        thickness: 1,
      });
      if (active) this.outlineRect(graphics, x - 1, y - 1, cap + 2, cap + 2, COL.cursor);
    }

    const points = arrow.cells.map((index) => this.cellCenter(index));
    this.chunkyPath(graphics, points, pathInk, thick);
    const head = points[points.length - 1];
    if (head) this.drawHead(graphics, head, arrow.dir, cell, pathInk);
  }

  private drawExitLane(graphics: Phaser.GameObjects.Graphics, arrow: BoardArrow): void {
    const board = this.session.board;
    const [dx, dy] = DIR_VECTORS[arrow.dir] ?? [0, -1];
    const head = arrow.cells[arrow.cells.length - 1];
    if (head === undefined) return;
    let x = head % board.w;
    let y = Math.floor(head / board.w);
    for (;;) {
      x += dx;
      y += dy;
      if (x < 0 || x >= board.w || y < 0 || y >= board.h) break;
      const box = this.cellBox(y * board.w + x);
      wellRect(graphics, box.x + 2, box.y + 2, box.w - 4, box.h - 4, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      ditherFill(graphics, box.x + 3, box.y + 3, box.w - 6, box.h - 6, COL.paper, COL.ok, DITHER.check25, 2);
    }
  }

  private chunkyPath(
    graphics: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    color: number,
    thickness: number,
  ): void {
    if (points.length === 0) return;
    const t = Math.max(2, Math.round(thickness));
    const half = Math.floor(t / 2);
    for (let index = 1; index < points.length; index += 1) {
      const from = points[index - 1];
      const to = points[index];
      if (!from || !to) continue;
      this.chunkySegment(graphics, from, to, t, color);
    }
    for (const point of points) {
      pixelRect(graphics, Math.round(point.x) - half, Math.round(point.y) - half, t, t, color);
    }
  }

  private chunkySegment(
    graphics: Phaser.GameObjects.Graphics,
    from: Point,
    to: Point,
    thickness: number,
    color: number,
  ): void {
    const t = Math.max(2, Math.round(thickness));
    const half = Math.floor(t / 2);
    const ax = Math.round(from.x);
    const ay = Math.round(from.y);
    const bx = Math.round(to.x);
    const by = Math.round(to.y);
    if (ay === by) {
      pixelRect(graphics, Math.min(ax, bx) - half, ay - half, Math.abs(bx - ax) + t, t, color);
    } else if (ax === bx) {
      pixelRect(graphics, ax - half, Math.min(ay, by) - half, t, Math.abs(by - ay) + t, color);
    } else {
      pixelLine(graphics, ax, ay, bx, by, color, t);
    }
  }

  private drawHead(
    graphics: Phaser.GameObjects.Graphics,
    tip: Point,
    dir: Direction,
    cell: number,
    color: number,
  ): void {
    const [dx, dy] = DIR_VECTORS[dir] ?? [0, -1];
    const size = Math.max(3, Math.round(cell * 0.3));
    const x = Math.round(tip.x);
    const y = Math.round(tip.y);
    const nose = { x: x + dx * size, y: y + dy * size };
    const base = { x: x - dx * Math.floor(size * 0.4), y: y - dy * Math.floor(size * 0.4) };
    const px = -dy;
    const py = dx;
    fillPolygon(
      graphics,
      [
        [nose.x, nose.y],
        [base.x + px * size, base.y + py * size],
        [base.x - px * size, base.y - py * size],
      ],
      color,
    );
  }

  private outlineRect(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    t = 1,
  ): void {
    pixelRect(graphics, x, y, w, t, color);
    pixelRect(graphics, x, y + h - t, w, t, color);
    pixelRect(graphics, x, y, t, h, color);
    pixelRect(graphics, x + w - t, y, t, h, color);
  }

  private drawCursor(): void {
    const graphics = this.cursorGraphics;
    if (!graphics) return;
    graphics.clear();
    const index = this.cursor.y * this.session.board.w + this.cursor.x;
    const box = this.cellBox(index);
    const t = 2;
    const len = Math.max(4, Math.min(10, Math.floor(this.metrics.cell * 0.28)));
    const x0 = box.x + 1;
    const y0 = box.y + 1;
    const x1 = box.x + box.w - 1;
    const y1 = box.y + box.h - 1;
    for (const [bx, by, bw, bh] of [
      [x0, y0, len, t],
      [x0, y0, t, len],
      [x1 - len, y0, len, t],
      [x1 - t, y0, t, len],
      [x0, y1 - t, len, t],
      [x0, y1 - len, t, len],
      [x1 - len, y1 - t, len, t],
      [x1 - t, y1 - len, t, len],
    ] as const) {
      pixelRect(graphics, bx, by, bw, bh, COL.cursor);
    }
  }

  private cellBox(index: number): { x: number; y: number; w: number; h: number } {
    const { left, top, cell } = this.metrics;
    const w = this.session.board.w;
    return {
      x: left + (index % w) * cell,
      y: top + Math.floor(index / w) * cell,
      w: cell,
      h: cell,
    };
  }

  private cellCenter(index: number): Point {
    const box = this.cellBox(index);
    return { x: box.x + Math.floor(box.w / 2), y: box.y + Math.floor(box.h / 2) };
  }

  /* ---------------------------------- input ---------------------------------- */

  private cellAt(x: number, y: number): number | null {
    const { left, top, cell } = this.metrics;
    const board = this.session.board;
    if (x < left || y < top) return null;
    const col = Math.floor((x - left) / cell);
    const row = Math.floor((y - top) / cell);
    if (col < 0 || col >= board.w || row < 0 || row >= board.h) return null;
    return row * board.w + col;
  }

  private pointerFire(pointer: Phaser.Input.Pointer): void {
    if (!this.guard()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell !== null) this.fireAt(cell);
  }

  private pointerHover(pointer: Phaser.Input.Pointer): void {
    if (!this.guard()) return;
    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell === null) return;
    const x = cell % this.session.board.w;
    const y = Math.floor(cell / this.session.board.w);
    if (x === this.cursor.x && y === this.cursor.y) return;
    this.cursor = { x, y };
    this.drawCursor();
    this.syncHot();
  }

  private moveCursor(dx: number, dy: number): void {
    if (!this.guard()) return;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, this.session.board.w - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, this.session.board.h - 1),
    };
    this.drawCursor();
    this.syncHot();
  }

  private syncHot(): void {
    const id = this.session.board.grid[this.cursor.y * this.session.board.w + this.cursor.x] ?? 0;
    if (id === this.hotId) return;
    this.hotId = id;
    this.redrawArrows();
  }

  private fireCursor(): void {
    if (!this.guard()) return;
    this.fireAt(this.cursor.y * this.session.board.w + this.cursor.x);
  }

  private fireAt(cell: number): void {
    if (!this.guard()) return;
    this.cursor = { x: cell % this.session.board.w, y: Math.floor(cell / this.session.board.w) };
    this.drawCursor();
    const outcome = this.session.fire(cell);
    if (outcome.kind === "removed") {
      this.redrawArrows();
      this.spawnFlyer(outcome);
      this.syncHot();
      this.setStatus("ARROW PULLED - KEEP GOING", "good");
    } else if (outcome.kind === "blocked") {
      this.bumpArrow(outcome.id);
      this.flashCell(cell, COL.danger);
      this.setStatus(this.session.cheats.safe ? "SAFE MODE - NO LIFE LOST" : "BLOCKED - LANE NOT CLEAR", "bad");
    }
  }

  /* --------------------------------- effects --------------------------------- */

  private bumpArrow(id: number): void {
    const graphics = this.arrowNodes.get(id);
    const arrow = this.session.board.arrows.get(id);
    if (!graphics || !arrow) return;
    const [dx, dy] = DIR_VECTORS[arrow.dir] ?? [0, 0];
    this.tweens.add({
      targets: graphics,
      x: dx * 4,
      y: dy * 4,
      duration: 45,
      yoyo: true,
      repeat: 2,
      ease: steppedEase,
      onComplete: () => graphics.setPosition(0, 0),
    });
  }

  private flashCell(cell: number, color: number): void {
    const graphics = this.add.graphics().setDepth(30);
    this.drawCellBrackets(graphics, cell, color);
    this.tweens.add({
      targets: graphics,
      alpha: 0,
      duration: 480,
      ease: steppedEase,
      onComplete: () => graphics.destroy(),
    });
  }

  private pulseCell(cell: number, color: number): void {
    const graphics = this.add.graphics().setDepth(30);
    this.drawCellBrackets(graphics, cell, color);
    graphics.setAlpha(0.2);
    this.tweens.add({
      targets: graphics,
      alpha: 1,
      duration: 180,
      yoyo: true,
      repeat: 4,
      ease: steppedEase,
      onComplete: () => graphics.destroy(),
    });
  }

  private drawCellBrackets(graphics: Phaser.GameObjects.Graphics, cell: number, color: number): void {
    const box = this.cellBox(cell);
    const t = 2;
    const len = Math.max(4, Math.min(12, Math.floor(box.w * 0.32)));
    const x0 = box.x + 1;
    const y0 = box.y + 1;
    const x1 = box.x + box.w - 1;
    const y1 = box.y + box.h - 1;
    pixelRect(graphics, x0, y0, len, t, color);
    pixelRect(graphics, x0, y0, t, len, color);
    pixelRect(graphics, x1 - len, y0, len, t, color);
    pixelRect(graphics, x1 - t, y0, t, len, color);
    pixelRect(graphics, x0, y1 - t, len, t, color);
    pixelRect(graphics, x0, y1 - len, t, len, color);
    pixelRect(graphics, x1 - len, y1 - t, len, t, color);
    pixelRect(graphics, x1 - t, y1 - len, t, len, color);
  }

  private spawnFlyer(outcome: Extract<FireOutcome, { kind: "removed" }>): void {
    const points = outcome.cells.map((cell) => this.cellCenter(cell));
    const head = points[points.length - 1];
    if (!head) return;
    const board = this.session.board;
    const headCell = outcome.cells[outcome.cells.length - 1] ?? 0;
    const hx = headCell % board.w;
    const hy = Math.floor(headCell / board.w);
    const [dx, dy] = DIR_VECTORS[outcome.dir] ?? [0, -1];
    const steps = dx === 1 ? board.w - 1 - hx : dx === -1 ? hx : dy === 1 ? board.h - 1 - hy : hy;
    const rail = [...points];
    for (let step = 1; step <= steps + 2; step += 1) {
      rail.push({ x: head.x + dx * step * this.metrics.cell, y: head.y + dy * step * this.metrics.cell });
    }
    const cumulative = railCumulative(rail);
    const total = cumulative[cumulative.length - 1] ?? 0;
    const graphics = this.add.graphics().setDepth(20);
    this.flyers.push({
      graphics,
      rail,
      cumulative,
      total,
      bodyLength: Math.max(0, (outcome.cells.length - 1) * this.metrics.cell),
      dir: outcome.dir,
      palette: outcome.palette,
      progress: 0,
      duration: Math.min(950, 420 + outcome.cells.length * 55),
      elapsed: 0,
    });
  }

  private updateFlyers(delta: number): void {
    for (let index = this.flyers.length - 1; index >= 0; index -= 1) {
      const flyer = this.flyers[index];
      if (!flyer) continue;
      flyer.elapsed += delta;
      flyer.progress = Math.min(1, flyer.elapsed / flyer.duration);
      this.drawFlyer(flyer);
      if (flyer.progress >= 1) {
        flyer.graphics.destroy();
        this.flyers.splice(index, 1);
      }
    }
  }

  private drawFlyer(flyer: Flyer): void {
    const graphics = flyer.graphics;
    graphics.clear();
    const distance = flyer.total * flyer.progress * flyer.progress;
    const visible = railSlice(
      flyer.rail,
      flyer.cumulative,
      distance,
      Math.min(distance + flyer.bodyLength, flyer.total),
    );
    const tip = visible[visible.length - 1];
    if (!tip) return;
    const ink = ARROW_INK[flyer.palette % ARROW_INK.length] ?? VGA.cyan;
    const thick = Math.max(2, Math.round(this.metrics.cell * 0.2));
    let dir = flyer.dir;
    if (visible.length >= 2) {
      const previous = visible[visible.length - 2];
      if (previous) dir = dirOfVector(previous, tip);
    }
    this.chunkyPath(graphics, visible, ink, thick);
    this.drawHead(graphics, tip, dir, this.metrics.cell, ink);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private setStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? COL.ok : kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    const level =
      session.levelIndex > CAMPAIGN_LEVELS ? `Endless ${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    this.shell.setChip("level", level);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("time", formatTime(session.timeLeft));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("arrows", String(session.remaining));
    this.shell.setChip("cheat", cheatLabel(session));

    const values = [
      formatTime(session.timeLeft),
      String(session.lives),
      String(session.remaining),
      String(session.score),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.wellValues[0]?.setColor(hex(session.timeLeft <= 10 ? VGA.red : COL.ink));
    this.wellValues[1]?.setColor(hex(session.lives <= 1 ? VGA.maroon : COL.ink));
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.board.w}x${session.board.h}`);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.setStatus(result.skipped ? "BOARD SKIPPED" : "BOARD CLEAR!", "good");
    this.time.delayedCall(380, () => {
      if (this.session.phase !== "clear" || this.session.levelIndex !== result.level) return;
      const title = result.skipped
        ? "Board skipped"
        : result.campaignComplete
          ? "Campaign complete!"
          : "Board cleared";
      const body = result.skipped
        ? `Skipped level ${result.level}. Progress was not unlocked.`
        : `Level ${result.level} cleared · score ${result.score} · ${result.lives} ${
            result.lives === 1 ? "life" : "lives"
          } left.`;
      this.shell.showDialog("result", {
        title,
        body,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next board",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.setStatus(result.reason === "time" ? "TIME UP" : "OUT OF LIVES", "bad");
    this.time.delayedCall(480, () => {
      if (this.session.phase !== "over" || this.session.levelIndex !== result.level) return;
      const reason = result.reason === "time" ? "The clock ran out" : "Out of lives";
      this.shell.showDialog("result", {
        title: result.reason === "time" ? "Time up" : "Game over",
        body: `${reason} on level ${result.level} · score ${result.score} · best ${this.session.best}.`,
        actions: [
          { label: "Restart campaign", onClick: () => this.restartCampaign() },
          { label: "Retry board", variant: "primary", onClick: () => this.restartLevel() },
        ],
      });
    });
  }
}

function cheatLabel(session: ArrowMazeSession): string {
  const active = [
    session.cheats.freeze ? "FREEZE" : "",
    session.cheats.reveal ? "REVEAL" : "",
    session.cheats.safe ? "SAFE" : "",
  ].filter(Boolean);
  return active.length > 0 ? active.join("+") : "OFF";
}
