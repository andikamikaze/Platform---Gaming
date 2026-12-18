/*
 * Phaser view for Pusher Square. All rules live in logic.ts/session.ts;
 * this file draws the Sokoban warehouse as a retro OS 9x window - a dithered
 * teal desktop, silver chrome, sunken checker floor wells, raised stone walls,
 * wooden crates, dithered goal rings and a chunky pixel pusher - and turns
 * pointer, keyboard and pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  DIRECTIONS,
  DIRECTION_ORDER,
  countBlocksOnTargets,
  type Direction,
  type SokobanPush,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { PusherSession, levelLabel, starsText, type WinResult } from "./session";

const C = cartridge("pusher-square");

/* OS 9x chrome plus the warehouse props, all from the VGA palette family. */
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
  floorLight: MIX.silverLight,
  floorDark: VGA.silver,
  floorSeam: VGA.gray,
  floorEdge: VGA.white,
  wall: VGA.gray,
  wallLight: MIX.silverLight,
  wallDark: MIX.inkMuted,
  crate: MIX.brown,
  crateLight: MIX.brownLight,
  crateDark: MIX.deepMaroon,
  crateOn: VGA.green,
  crateOnLight: VGA.lime,
  crateOnDark: MIX.deepGreen,
  target: C.reward,
  targetDeep: VGA.olive,
  pusher: VGA.blue,
  pusherLight: C.accent,
  hintFrom: VGA.yellow,
  hintTo: VGA.lime,
} as const;

const DESKTOP_KEY = "pusher-square-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["MOVES", "PUSHES", "BOXES", "PAR"] as const;

/** 8x8 title-bar mark: a stamped wooden crate. */
const TITLE_ICON = [
  "WWWWWWWW",
  "WBBBBBBW",
  "WBBBBBBW",
  "WLLLLLLW",
  "WBBBBBBW",
  "WBBBBBBW",
  "WLLLLLLW",
  "WWWWWWWW",
] as const;

/** 10x12 chunky pusher: hard hat, face, overalls and boots. */
const PUSHER_SPRITE = [
  "..HHHHHH..",
  ".HHHHHHHH.",
  ".HSSSSSSH.",
  ".SESSSSES.",
  ".SSSSSSSS.",
  "..SSSSSS..",
  ".BBBBBBBB.",
  "BBBBCCBBBB",
  "BBBBCCBBBB",
  ".BBBBBBBB.",
  "..BB..BB..",
  ".BBB..BBB.",
] as const;

const PUSHER_PALETTE: Record<string, number> = {
  H: VGA.yellow,
  S: MIX.brownLight,
  E: VGA.black,
  B: COL.pusher,
  C: COL.pusherLight,
};

interface BoardOrigin {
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
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  statusX: number;
  statusY: number;
  statusW: number;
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
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: 20,
  };
}

/** Four discrete frames; no easing curves anywhere in the scene. */
function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

export interface PusherSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for Pusher Square; rules and campaign state live in logic/session. */
export class PusherScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PusherSceneHooks;
  private readonly session: PusherSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeLayer: Phaser.GameObjects.Graphics | null = null;
  private staticLayer: Phaser.GameObjects.Graphics | null = null;
  private pieceLayer: Phaser.GameObjects.Graphics | null = null;
  private hintLayer: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;

  private hintTween: Phaser.Tweens.Tween | null = null;
  private popTween: Phaser.Tweens.Tween | null = null;
  private statusTimer: Phaser.Time.TimerEvent | null = null;
  private hint: SokobanPush | null = null;
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private origin: BoardOrigin = { left: 0, top: 0, cell: 48 };
  private metrics: Metrics = defaultMetrics();

  /* View-only bookkeeping: pushes for the HUD well and the crate pop. */
  private pushes = 0;
  private pushLog: boolean[] = [];
  private popKey: string | null = null;
  private popScale = 1;
  private statusOverride = false;

  constructor(shell: GameShell, hooks: PusherSceneHooks) {
    super("pusher-square");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PusherSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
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
      .setDepth(-2);
    this.chromeLayer = this.add.graphics().setDepth(-1);
    this.staticLayer = this.add.graphics().setDepth(0);
    this.pieceLayer = this.add.graphics().setDepth(1);
    this.hintLayer = this.add.graphics().setDepth(2);

    this.titleText = this.add
      .text(0, 0, "PUSHER.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(5),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(5),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.popTween?.stop();
      this.statusTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    for (const direction of DIRECTION_ORDER) {
      if (this.shell.consumePress(0, direction)) this.tryMove(direction);
    }
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  loadLevel(index: number, practice = false): void {
    if (practice) this.session.cheatLoad(index);
    else this.session.load(index);
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level, true),
      next: () => this.loadLevel(session.levelIndex + 1, true),
      prev: () => this.loadLevel(session.levelIndex - 1, true),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  undo(): void {
    if (this.isFrozen()) return;
    this.clearHint();
    if (!this.session.undo()) return;
    if (this.pushLog.pop()) this.pushes = Math.max(0, this.pushes - 1);
    this.popTween?.stop();
    this.popKey = null;
    this.popScale = 1;
    this.drawPieces();
    this.updateHud();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const push = this.session.hint();
    if (!push) return;
    this.hint = push;
    this.drawHint();
    this.animateHint();
    this.showStatus("HINT: FOLLOW THE MARKED CELLS");
  }

  unlockCheat(): void {
    this.session.unlockAll();
    this.updateHud();
    this.openLevels();
  }

  skipCheat(): void {
    this.shell.hideDialog("result");
    this.session.skip();
    this.rebuild();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.drawPieces();
    this.updateHud();
  }

  openLevels(): void {
    this.shell.showDialog("levels", {
      title: "Levels",
      wide: true,
      body: this.buildLevelSelect(),
    });
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.won;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.tryMove("up"));
    keyboard?.on("keydown-DOWN", () => this.tryMove("down"));
    keyboard?.on("keydown-LEFT", () => this.tryMove("left"));
    keyboard?.on("keydown-RIGHT", () => this.tryMove("right"));
    keyboard?.on("keydown-W", () => this.tryMove("up"));
    keyboard?.on("keydown-S", () => this.tryMove("down"));
    keyboard?.on("keydown-A", () => this.tryMove("left"));
    keyboard?.on("keydown-D", () => this.tryMove("right"));
    keyboard?.on("keydown-Z", () => this.undo());
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-I", () => this.showHint());
    keyboard?.on("keydown-L", () => this.openLevels());
    keyboard?.on("keydown-N", () => {
      if (this.session.won) this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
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

  /* ---------------------------------- input ---------------------------------- */

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id || this.isFrozen()) return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (Math.abs(dx) > Math.abs(dy)) this.tryMove(dx > 0 ? "right" : "left");
    else this.tryMove(dy > 0 ? "down" : "up");
  }

  private onPointerCancel(): void {
    this.pointerStart = null;
  }

  private tryMove(direction: Direction): void {
    if (this.isFrozen()) return;
    this.clearHint();
    const before = this.session.state;
    const delta = DIRECTIONS[direction];
    const front = before.grid[before.pusher.r + delta.dr]?.[before.pusher.c + delta.dc];
    const willPush = Boolean(front?.block);
    if (!this.session.move(direction)) return;
    this.pushLog.push(willPush);
    if (willPush) {
      this.pushes += 1;
      const { r, c } = this.session.state.pusher;
      this.popKey = `${r + delta.dr},${c + delta.dc}`;
      this.animatePop();
    }
    this.drawPieces();
    this.updateHud();
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.max(200, Math.min(height - margin * 2, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round((height - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 320;
    const hudH = compact ? 36 : 44;
    const statusH = 20;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));

    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const boardY = hudY + hudH + gap;
    const boardBand = Math.max(60, statusY - gap - boardY);

    const wellGap = 6;
    const wellCount = innerW >= 250 ? 4 : 2;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const pad = 6;
    const { rows, cols } = this.session.state;
    const cell = Math.max(
      8,
      Math.min(
        64,
        Math.floor(Math.min((innerW - pad * 2) / cols, (boardBand - pad * 2) / rows)),
      ),
    );
    const boardW = Math.min(innerW, cols * cell + pad * 2);
    const boardH = Math.min(boardBand, rows * cell + pad * 2);
    const boardX = innerX + Math.round((innerW - boardW) / 2);
    const boardY2 = boardY + Math.round((boardBand - boardH) / 2);

    this.origin = {
      left: boardX + Math.round((boardW - cols * cell) / 2),
      top: boardY2 + Math.round((boardH - rows * cell) / 2),
      cell,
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
      boardX,
      boardY: boardY2,
      boardW,
      boardH,
      statusX: innerX,
      statusY,
      statusW: innerW,
      statusH,
    };

    this.titleText?.setPosition(titleX + 20, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 3);
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 16 : 14));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.drawChrome();
    this.drawStatic();
    this.drawPieces();
    this.drawHint();
  }

  private cellRect(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return { x: left + c * cell, y: top + r * cell };
  }

  /* -------------------------------- rendering -------------------------------- */

  private rebuild(): void {
    this.clearHint();
    this.popTween?.stop();
    this.popKey = null;
    this.popScale = 1;
    this.pushes = 0;
    this.pushLog = [];
    this.statusTimer?.remove(false);
    this.statusTimer = null;
    this.statusOverride = false;
    this.layout();
    this.updateHud();
  }

  private drawChrome(): void {
    const g = this.chromeLayer;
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

    // Navy title bar with a stamped crate mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: COL.titleInk, B: COL.crate, L: COL.crateLight },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: moves, pushes, boxes on goal and par.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Board tray: a sunken silver well with a light dither weave.
    wellRect(g, m.boardX, m.boardY, m.boardW, m.boardH, COL.floorLight, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.boardX + 2,
      m.boardY + 2,
      m.boardW - 4,
      m.boardH - 4,
      COL.floorLight,
      COL.frame,
      DITHER.check25,
      4,
    );

    // Status line under the board.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawStatic(): void {
    const g = this.staticLayer;
    if (!g) return;
    const { rows, cols, grid } = this.session.state;
    const { cell } = this.origin;
    g.clear();

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const data = grid[r]?.[c];
        if (!data) continue;
        const { x, y } = this.cellRect(r, c);
        if (data.wall) {
          this.drawWall(g, x, y, cell);
          continue;
        }
        this.drawFloor(g, x, y, cell, (r + c) % 2 === 0);
        if (data.target) this.drawTarget(g, x, y, cell);
      }
    }
  }

  /** Walkable ground: a sunken checker well, one tile at a time. */
  private drawFloor(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    alt: boolean,
  ): void {
    const base = alt ? COL.floorLight : COL.floorDark;
    const t = cell >= 28 ? 2 : 1;
    pixelRect(g, x, y, cell, cell, base);
    if (alt) {
      ditherFill(g, x + t, y + t, cell - t * 2, cell - t * 2, base, COL.floorDark, DITHER.check25, 4);
    }
    pixelRect(g, x, y, cell, t, COL.floorSeam);
    pixelRect(g, x, y, t, cell, COL.floorSeam);
    pixelRect(g, x, y + cell - t, cell, t, COL.floorEdge);
    pixelRect(g, x + cell - t, y, t, cell, COL.floorEdge);
  }

  /** Solid stone: raised bevel, light on top/left, with a chipped dither face. */
  private drawWall(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
  ): void {
    const t = cell >= 28 ? 2 : 1;
    bevelRect(g, x, y, cell, cell, {
      fill: COL.wall,
      light: COL.wallLight,
      dark: COL.wallDark,
      thickness: t,
    });
    if (cell >= 20) {
      ditherFill(
        g,
        x + t + 1,
        y + t + 1,
        cell - t * 2 - 2,
        cell - t * 2 - 2,
        COL.wall,
        COL.wallDark,
        DITHER.check25,
        4,
      );
    }
  }

  /** Goal pad: a dithered ring, brightest on the rim. */
  private drawTarget(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
  ): void {
    const cx = x + Math.floor(cell / 2);
    const cy = y + Math.floor(cell / 2);
    const rx = Math.max(3, Math.floor(cell * 0.3));
    const ry = Math.max(3, Math.floor(cell * 0.26));
    ditherEllipse(g, cx, cy, Math.max(2, rx - 1), Math.max(2, ry - 1), COL.target, {
      cellX: 2,
      cellY: 2,
    });
    pixelEllipseOutline(g, cx, cy, rx, ry, COL.target, Math.min(3, Math.max(1, Math.floor(cell / 16))));
    pixelEllipseOutline(g, cx, cy, Math.max(2, rx - 3), Math.max(2, ry - 3), COL.targetDeep, 1);
  }

  private drawPieces(): void {
    const g = this.pieceLayer;
    if (!g) return;
    const { rows, cols, grid } = this.session.state;
    const { cell } = this.origin;
    g.clear();

    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const data = grid[r]?.[c];
        if (!data?.block) continue;
        const { x, y } = this.cellRect(r, c);
        const pop = this.popKey === `${r},${c}` ? this.popScale : 1;
        this.drawCrate(g, x, y, cell, Boolean(data.target), pop);
      }
    }

    this.drawPusher(g);
  }

  /** Wooden shipping crate: beveled box, plank seams, nail heads. */
  private drawCrate(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    onTarget: boolean,
    pop: number,
  ): void {
    const pad = Math.max(2, Math.floor(cell * 0.12));
    const box = Math.max(6, Math.round((cell - pad * 2) * pop));
    const ox = x + Math.floor((cell - box) / 2);
    const oy = y + Math.floor((cell - box) / 2);
    const fill = onTarget ? COL.crateOn : COL.crate;
    const light = onTarget ? COL.crateOnLight : COL.crateLight;
    const dark = onTarget ? COL.crateOnDark : COL.crateDark;

    bevelRect(g, ox, oy, box, box, {
      fill,
      light,
      dark,
      thickness: box >= 14 ? 2 : 1,
    });

    if (box >= 12) {
      const seam = Math.max(2, Math.floor(box / 3));
      pixelRect(g, ox + 2, oy + seam, box - 4, 1, dark);
      pixelRect(g, ox + 2, oy + seam * 2, box - 4, 1, dark);
    }
    if (box >= 20) {
      const stud = Math.max(1, Math.floor(box / 12));
      const far = box - 3 - stud;
      for (const [sx, sy] of [
        [3, 3],
        [far, 3],
        [3, far],
        [far, far],
      ] as const) {
        pixelRect(g, ox + sx, oy + sy, stud, stud, dark);
      }
    }
    if (onTarget) {
      const cx = ox + Math.floor(box / 2);
      const cy = oy + Math.floor(box / 2);
      pixelRect(g, cx - 1, cy - 1, 2, 2, COL.target);
    }
  }

  private drawPusher(g: Phaser.GameObjects.Graphics): void {
    const { r, c } = this.session.state.pusher;
    const { x, y } = this.cellRect(r, c);
    const cell = this.origin.cell;
    const cx = x + Math.floor(cell / 2);
    const cy = y + Math.floor(cell / 2);

    pixelEllipse(
      g,
      cx,
      y + cell - Math.max(2, Math.floor(cell * 0.14)),
      Math.max(2, Math.floor(cell * 0.26)),
      Math.max(1, Math.floor(cell * 0.07)),
      MIX.deepGray,
    );
    const scale = Math.max(1, Math.floor((cell * 0.8) / PUSHER_SPRITE.length));
    stampSprite(g, PUSHER_SPRITE, PUSHER_PALETTE, cx, cy - Math.floor(cell * 0.02), scale);
  }

  private drawHint(): void {
    const g = this.hintLayer;
    if (!g) return;
    g.clear();
    if (!this.hint) return;
    const cols = this.session.state.cols;
    const cell = this.origin.cell;
    const draw = (index: number, color: number): void => {
      const r = Math.floor(index / cols);
      const c = index % cols;
      const { x, y } = this.cellRect(r, c);
      this.drawBracket(g, x, y, cell, color);
      this.sparseDither(g, x, y, cell, color);
    };
    draw(this.hint.from, COL.hintFrom);
    draw(this.hint.to, COL.hintTo);
  }

  private drawBracket(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.floor(cell * 0.28));
    const x0 = x + 2;
    const y0 = y + 2;
    const x1 = x + cell - 2;
    const y1 = y + cell - 2;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  /** Sparse dither dots inside a hint cell; no base fill, so the floor shows. */
  private sparseDither(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    color: number,
  ): void {
    const step = Math.max(4, Math.floor(cell / 5));
    for (let yy = y + 5; yy < y + cell - 4; yy += step * 2) {
      for (let xx = x + 5; xx < x + cell - 4; xx += step * 2) {
        pixelRect(g, xx, yy, 1, 1, color);
      }
    }
  }

  private animateHint(): void {
    const layer = this.hintLayer;
    if (!layer) return;
    this.hintTween?.stop();
    layer.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: layer,
      alpha: 0.45,
      duration: 240,
      yoyo: true,
      repeat: 3,
      ease: steppedEase,
      onComplete: () => layer.setAlpha(1),
    });
  }

  private animatePop(): void {
    this.popTween?.stop();
    this.popScale = 1.3;
    this.popTween = this.tweens.add({
      targets: this,
      popScale: 1,
      duration: 160,
      ease: steppedEase,
      onUpdate: () => this.drawPieces(),
      onComplete: () => {
        this.popKey = null;
        this.popScale = 1;
        this.drawPieces();
      },
    });
  }

  private clearHint(): void {
    if (!this.hint) return;
    this.hint = null;
    this.hintTween?.stop();
    this.hintLayer?.setAlpha(1);
    this.hintLayer?.clear();
  }

  /* ------------------------------ level select ------------------------------- */

  private buildLevelSelect(): HTMLElement {
    const wrap = h("div", {});
    const unlocked = this.session.unlocked;
    const summary = h(
      "p",
      {},
      `${this.session.completedCount()}/${CAMPAIGN_LEVELS} completed · Unlocked ${Math.min(unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}` +
        (unlocked > CAMPAIGN_LEVELS ? ` · Endless ${CAMPAIGN_LEVELS + 1}+` : ""),
    );
    summary.style.cssText = `margin:0 0 10px;font-size:12px;color:${hex(COL.muted)}`;
    wrap.append(summary);

    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(auto-fill,minmax(72px,1fr));gap:6px;max-height:48vh;overflow:auto;padding:2px";

    for (let index = 1; index <= CAMPAIGN_LEVELS; index += 1) {
      const locked = index > unlocked;
      const stars = this.session.starsFor(index);
      const best = this.session.bestMovesFor(index);
      const current = index === this.session.levelIndex;
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: locked,
          title: levelConfig(index).name,
          onclick: () => {
            this.shell.hideDialog("levels");
            this.loadLevel(index);
          },
        },
        h("b", { text: String(index) }),
        h("span", { text: starsText(stars) }),
        h("small", {
          text: locked
            ? "Locked"
            : current
              ? "Current"
              : best === null
                ? `Par ${levelConfig(index).par}`
                : `Best ${best}`,
        }),
      );
      button.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;" +
        "min-height:60px;padding:6px 4px;font-size:12px;line-height:1.15;" +
        (current ? `border-color:${hex(COL.title)};` : "");
      const starSpan = button.querySelector("span");
      if (starSpan instanceof HTMLElement) {
        starSpan.style.color = stars > 0 ? hex(VGA.white) : hex(MIX.inkMuted);
        starSpan.style.background = stars > 0 ? hex(VGA.olive) : "transparent";
        starSpan.style.padding = stars > 0 ? "0 4px" : "0";
      }
      grid.append(button);
    }
    wrap.append(grid);

    if (unlocked > CAMPAIGN_LEVELS) {
      const endlessIndex = Math.max(CAMPAIGN_LEVELS + 1, this.session.levelIndex);
      const endless = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("levels");
            this.loadLevel(endlessIndex);
          },
        },
        `Endless ${endlessIndex} (generator)`,
      );
      endless.style.cssText = "margin-top:10px;width:100%;min-height:44px";
      wrap.append(endless);
    }

    return wrap;
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("moves", String(this.session.moves));
    const best = this.session.best;
    this.shell.setChip("best", best ? String(best.moves) : "—");
    this.shell.setChip("par", String(this.session.level.par));
    this.shell.setChip("stars", starsText(best?.stars ?? 0));

    const onTarget = countBlocksOnTargets(this.session.state);
    const values = [
      String(this.session.moves),
      String(this.pushes),
      `${onTarget}/${this.session.state.targets}`,
      String(this.session.level.par),
    ];
    this.hudValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.titleMeta?.setText(`LV ${this.session.levelIndex}`);
    if (!this.statusOverride) {
      this.showStatus(this.defaultStatus(), this.session.won ? "good" : "info");
    }
  }

  private defaultStatus(): string {
    if (this.session.won) return `LEVEL COMPLETE · ${this.session.moves} MOVES`;
    return `LEVEL ${this.session.levelIndex} · ${this.session.level.name.toUpperCase()} · PAR ${this.session.level.par}`;
  }

  private showStatus(text: string, kind: "info" | "good" | "bad" = "info"): void {
    const color = kind === "good" ? VGA.green : kind === "bad" ? VGA.maroon : COL.muted;
    const max = Math.max(8, Math.floor((this.metrics.statusW - 16) / 7));
    const shown = text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
    this.statusText?.setText(shown).setColor(hex(color));
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(400, () => {
      if (!this.session.won || this.session.levelIndex !== level) return;
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const campaignNote =
        level === CAMPAIGN_LEVELS ? " Campaign cleared - endless levels unlocked!" : "";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} · ${result.moves} moves · par ${result.par} · ${starsText(result.stars)}.` +
          `${campaignNote}${cheatNote}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
          { label: "Levels", onClick: () => this.openLevels() },
        ],
      });
    });
  }

  private toast(message: string): void {
    if (!message) return;
    this.statusOverride = true;
    this.showStatus(message.toUpperCase(), "bad");
    this.statusTimer?.remove(false);
    this.statusTimer = this.time.delayedCall(2200, () => {
      this.statusTimer = null;
      this.statusOverride = false;
      this.showStatus(this.defaultStatus(), this.session.won ? "good" : "info");
    });
  }
}
