/*
 * Phaser view for block-puzzle. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x puzzle window - a silver frame on a dithered teal
 * desktop, a sunken screen board, a tray of piece mini-windows and HUD wells -
 * and turns pointer/keyboard/pad input into session actions.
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
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BOARD_SIZE,
  type Cell,
  type PieceColor,
  canPlace,
  cellsFor,
  pieceById,
  pieceSize,
} from "./logic";
import { BlockPuzzleSession, formatTime, type WinResult } from "./session";

const C = cartridge("block-puzzle");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  well: VGA.black,
  wellDither: C.fieldDeep,
  grid: MIX.deepGray,
  gridMajor: MIX.inkMuted,
  socket: MIX.night,
  select: VGA.yellow,
  hint: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.red,
  badLight: VGA.magenta,
  badDeep: VGA.maroon,
  tooltip: 0xffffe1,
} as const;

const HUD_LABELS = ["LEVEL", "SCORE", "LEFT", "TIME"] as const;
const TITLE_H = 22;
const TRAY_TITLE_H = 20;
const DESKTOP_KEY = "block-puzzle-desktop";

/** Per-piece VGA slab skin: face, bevel light and bevel shade. */
interface SlabSkin {
  base: number;
  light: number;
  dark: number;
}

const SLAB: Record<PieceColor, SlabSkin> = {
  green: { base: VGA.green, light: VGA.lime, dark: MIX.deepGreen },
  red: { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  blue: { base: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  yellow: { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
};

/** Color-blind marks: dot, diamond, ring and square, one per piece colour. */
const MARK: Record<PieceColor, readonly string[]> = {
  green: [".......", "...X...", "..XXX..", ".XXXXX.", "..XXX..", "...X...", "......."],
  red: ["...X...", "..XXX..", ".XXXXX.", "XXXXXXX", ".XXXXX.", "..XXX..", "...X..."],
  blue: ["..XXX..", ".X...X.", "X.....X", "X.....X", "X.....X", ".X...X.", "..XXX.."],
  yellow: [".......", ".XXXXX.", ".XXXXX.", ".XXXXX.", ".XXXXX.", ".XXXXX.", "......."],
};

/** Two-by-two block stamp for the title bar. */
const TITLE_ICON: readonly string[] = [
  "XXX.XXX",
  "XXX.XXX",
  "XXX.XXX",
  ".......",
  "XXX.XXX",
  "XXX.XXX",
  "XXX.XXX",
];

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
  hudH: number;
  wells: WellBox[];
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
    hudH: 36,
    wells: [],
  };
}

interface PieceVisualOptions {
  locked?: boolean;
  selected?: boolean;
  patterns?: boolean;
  onCell?: (dr: number, dc: number, pointer: Phaser.Input.Pointer) => void;
}

interface PendingDrag {
  id: string;
  from: "tray" | "board";
  offsetR: number;
  offsetC: number;
  startX: number;
  startY: number;
  pointerId: number;
}

interface ActiveDrag extends PendingDrag {
  rot: number;
  flip: number;
  cells: Cell[];
  float: Phaser.GameObjects.Container;
  targetRow: number;
  targetCol: number;
  valid: boolean;
}

interface TraySlot {
  x: number;
  y: number;
  cell: number;
  size: number;
}

export interface BlockPuzzleSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for block-puzzle. */
export class BlockPuzzleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockPuzzleSceneHooks;
  private readonly session: BlockPuzzleSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardPanel: Phaser.GameObjects.Graphics | null = null;
  private trayPanel: Phaser.GameObjects.Graphics | null = null;
  private hintGraphics: Phaser.GameObjects.Graphics | null = null;
  private ghostGraphics: Phaser.GameObjects.Graphics | null = null;
  private readonly cellRects: Phaser.GameObjects.Rectangle[] = [];
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private floatLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private trayTitle: Phaser.GameObjects.Text | null = null;
  private trayCountText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private metrics: Metrics = defaultMetrics();
  private winBottom = 0;
  private boardLeft = 0;
  private boardTop = 0;
  private boardCell = 40;
  private trayLeft = 0;
  private trayTop = 0;
  private trayWidth = 0;
  private trayHeight = 0;
  private wide = false;

  private selectedId: string | null = null;
  private pending: PendingDrag | null = null;
  private drag: ActiveDrag | null = null;
  private lastTap: { id: string; at: number } | null = null;
  private colorBlind = false;

  constructor(shell: GameShell, hooks: BlockPuzzleSceneHooks) {
    super("block-puzzle");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockPuzzleSession({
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
      .setDepth(-1);

    this.chromeGfx = this.add.graphics().setDepth(0);
    this.boardPanel = this.add.graphics().setDepth(0);
    this.trayPanel = this.add.graphics().setDepth(0);

    for (let index = 0; index < BOARD_SIZE * BOARD_SIZE; index += 1) {
      const rect = this.add.rectangle(0, 0, 10, 10, COL.socket).setDepth(1);
      this.cellRects.push(rect);
    }

    this.hintGraphics = this.add.graphics().setDepth(2);
    this.piecesLayer = this.add.container(0, 0).setDepth(3);
    this.ghostGraphics = this.add.graphics().setDepth(4);
    this.trayLayer = this.add.container(0, 0).setDepth(5);
    this.floatLayer = this.add.container(0, 0).setDepth(10);

    this.titleText = this.add
      .text(0, 0, "BLOCK PUZZLE.EXE", pixelTextStyle(12, hex(COL.chromeLight), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.chromeLight)))
      .setOrigin(1, 0.5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })).setOrigin(0, 0),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(16, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0),
      );
    }

    this.trayTitle = this.add
      .text(0, 0, "PIECES", pixelTextStyle(12, hex(COL.chromeLight), { bold: true }))
      .setDepth(6);
    this.trayCountText = this.add
      .text(0, 0, "0 left", pixelTextStyle(12, hex(COL.chromeLight), { bold: true }))
      .setOrigin(1, 0)
      .setDepth(6);

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(COL.ink), { bold: true }),
        backgroundColor: hex(COL.tooltip),
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    if (this.shell.consumePress(0, "undo")) this.undo();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected();
    if (this.shell.consumePress(0, "flip")) this.flipSelected();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelDrag();
    this.selectedId = null;
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.renderAll();
    this.updateHud();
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

  goHome(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.selectedId = null;
    this.session.load(1);
    this.renderAll();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  rotateSelected(): void {
    const id = this.selectedId;
    if (!id || this.isFrozen()) return;
    if (!this.session.rotatePiece(id)) this.toast("Cannot rotate here");
    this.renderAll();
    this.updateHud();
  }

  flipSelected(): void {
    const id = this.selectedId;
    if (!id || this.isFrozen()) return;
    if (!this.session.flipPiece(id)) this.toast("Cannot flip here");
    this.renderAll();
    this.updateHud();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) return;
    this.selectedId = null;
    this.renderAll();
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen()) return;
    if (!this.session.hint(this.selectedId)) return;
    this.renderAll();
    this.updateHud();
  }

  revealCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.revealCheat(this.selectedId)) return;
    this.renderAll();
    this.updateHud();
  }

  solveCheat(): void {
    if (this.isFrozen()) return;
    this.session.solveCheat();
    this.renderAll();
    this.updateHud();
  }

  toggleColorBlind(): void {
    this.colorBlind = !this.colorBlind;
    this.renderAll();
    this.toast(this.colorBlind ? "Color-blind patterns on" : "Color-blind patterns off");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-R", () => this.rotateSelected());
    keyboard?.on("keydown-F", () => this.flipSelected());
    keyboard?.on("keydown-U", () => this.undo());
    keyboard?.on("keydown-Z", (event: KeyboardEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      this.undo();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
    this.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = Math.max(6, Math.min(12, Math.round(Math.min(width, height) * 0.02)));
    const winX = margin;
    const winY = margin;
    const winW = Math.max(240, width - margin * 2);
    const winH = Math.max(200, height - margin * 2);
    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);
    this.winBottom = winY + winH;

    const wide = width >= 620 && width > height * 1.02;
    this.wide = wide;

    const gap = Math.max(4, Math.min(8, Math.round(innerH * 0.015)));
    const hudH = innerH >= 320 ? 36 : 30;
    const hudGap = 6;
    const wellW = Math.max(24, Math.floor((innerW - hudGap * 3) / 4));
    const wells: WellBox[] = [];
    for (let index = 0; index < 4; index += 1) {
      wells.push({ x: innerX + index * (wellW + hudGap), y: innerY, w: wellW, h: hudH });
    }

    const contentY = innerY + hudH + gap;
    const contentH = Math.max(80, innerY + innerH - contentY);

    let trayWidth: number;
    let trayHeight: number;
    let trayLeft: number;
    let trayTop: number;
    let boardAreaW: number;
    let boardAreaH: number;
    if (wide) {
      trayWidth = Math.max(170, Math.min(280, Math.round(innerW * 0.3)));
      trayHeight = contentH;
      trayLeft = innerX + innerW - trayWidth;
      trayTop = contentY;
      boardAreaW = innerW - trayWidth - gap;
      boardAreaH = contentH;
    } else {
      trayWidth = innerW;
      trayHeight = Math.max(110, Math.min(230, Math.round(contentH * 0.32)));
      trayLeft = innerX;
      trayTop = contentY + contentH - trayHeight;
      boardAreaW = innerW;
      boardAreaH = contentH - trayHeight - gap;
    }

    const boardCell = Math.max(
      15,
      Math.floor(Math.min(boardAreaW - 16, boardAreaH - 16, 620) / BOARD_SIZE),
    );
    const boardSize = boardCell * BOARD_SIZE;
    this.boardCell = boardCell;
    this.boardLeft = Math.round(innerX + (boardAreaW - boardSize) / 2);
    this.boardTop = Math.round(contentY + (boardAreaH - boardSize) / 2);
    this.trayLeft = trayLeft;
    this.trayTop = trayTop;
    this.trayWidth = trayWidth;
    this.trayHeight = trayHeight;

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
      hudH,
      wells,
    };

    for (let index = 0; index < this.cellRects.length; index += 1) {
      const rect = this.cellRects[index];
      if (!rect) continue;
      const row = Math.floor(index / BOARD_SIZE);
      const col = index % BOARD_SIZE;
      rect.setPosition(
        this.boardLeft + (col + 0.5) * boardCell,
        this.boardTop + (row + 0.5) * boardCell,
      );
      rect.setSize(Math.max(4, boardCell - 3), Math.max(4, boardCell - 3));
    }

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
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
      text.setFontSize(hudH >= 34 ? 16 : 14);
      text.setPosition(well.x + 6, well.y + (hudH >= 34 ? 18 : 15));
    });

    this.trayTitle?.setPosition(trayLeft + 8, trayTop + 4);
    this.trayCountText?.setPosition(trayLeft + trayWidth - 8, trayTop + 4);

    this.drawChrome();
    this.drawBoard();
    this.drawTrayPanel();
    this.positionToast();
    this.renderAll();
  }

  /* --------------------------------- chrome ---------------------------------- */

  private drawChrome(): void {
    const g = this.chromeGfx;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });

    // Navy title bar with a stamped block mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.chromeDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.chromeLight);
    stampSprite(
      g,
      TITLE_ICON,
      { X: COL.chromeLight },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Sunken HUD wells: level, score, pieces left and time.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
    }
  }

  private drawBoard(): void {
    const g = this.boardPanel;
    if (!g) return;
    g.clear();
    const cell = this.boardCell;
    const size = cell * BOARD_SIZE;
    const x = this.boardLeft;
    const y = this.boardTop;

    // Raised silver bezel around a sunken screen well.
    bevelRect(g, x - 6, y - 6, size + 12, size + 12, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    wellRect(g, x - 2, y - 2, size + 4, size + 4, COL.well, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    ditherFill(g, x, y, size, size, COL.well, COL.wellDither, DITHER.check25, 4);

    // Cell seams, heavier every four cells.
    for (let index = 1; index < BOARD_SIZE; index += 1) {
      const major = index % 4 === 0;
      pixelRect(g, x + index * cell, y, 1, size, major ? COL.gridMajor : COL.grid);
      pixelRect(g, x, y + index * cell, size, 1, major ? COL.gridMajor : COL.grid);
    }
  }

  private drawTrayPanel(): void {
    const g = this.trayPanel;
    if (!g) return;
    g.clear();
    const x = this.trayLeft;
    const y = this.trayTop;
    const w = this.trayWidth;
    const h = this.trayHeight;

    bevelRect(g, x, y, w, h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    // Navy heading strip over a light dither body.
    pixelRect(g, x + 2, y + 2, w - 4, TRAY_TITLE_H, COL.title);
    pixelRect(g, x + 2, y + 2 + TRAY_TITLE_H, w - 4, 1, COL.titleDeep);
    pixelRect(g, x + 2, y + 3 + TRAY_TITLE_H, w - 4, 1, COL.chromeDark);
    ditherFill(
      g,
      x + 2,
      y + 4 + TRAY_TITLE_H,
      w - 4,
      Math.max(0, h - 6 - TRAY_TITLE_H),
      COL.chrome,
      MIX.silverLight,
      DITHER.check25,
      4,
    );
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.renderPieces();
    this.renderTray();
    this.drawHints();
  }

  private renderPieces(): void {
    this.piecesLayer?.removeAll(true);
    if (!this.piecesLayer) return;
    for (const [id, placed] of Object.entries(this.session.state.placed)) {
      const container = this.add.container(
        this.boardLeft + placed.x * this.boardCell,
        this.boardTop + placed.y * this.boardCell,
      );
      this.buildPiece(container, id, placed.rot, placed.flip, this.boardCell, 0, 0, {
        locked: placed.locked,
        selected: this.selectedId === id,
        patterns: this.colorBlind,
        onCell: placed.locked
          ? undefined
          : (dr, dc, pointer) => this.pointerDown(id, "board", dr, dc, pointer),
      });
      this.piecesLayer.add(container);
    }
  }

  private renderTray(): void {
    this.trayLayer?.removeAll(true);
    if (!this.trayLayer) return;
    const ids = Object.keys(this.session.state.tray);
    this.trayCountText?.setText(`${ids.length} left`);
    const slots = this.traySlots(ids.length);
    ids.forEach((id, index) => {
      const tray = this.session.state.tray[id];
      const slot = slots[index];
      if (!tray || !slot || !this.trayLayer) return;
      const selected = this.selectedId === id;

      // Each tray piece sits in its own raised mini-window with a paper well.
      const win = this.add.graphics();
      bevelRect(win, slot.x, slot.y, slot.size, slot.size, {
        raised: !selected,
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      wellRect(
        win,
        slot.x + 3,
        slot.y + 3,
        slot.size - 6,
        slot.size - 6,
        selected ? COL.tooltip : COL.paper,
        { light: COL.chromeLight, dark: COL.chromeDark, thickness: 1 },
      );
      if (selected) {
        pixelRect(win, slot.x + 3, slot.y + 3, slot.size - 6, 2, COL.select);
        pixelRect(win, slot.x + 3, slot.y + slot.size - 5, slot.size - 6, 2, COL.select);
        pixelRect(win, slot.x + 3, slot.y + 3, 2, slot.size - 6, COL.select);
        pixelRect(win, slot.x + slot.size - 5, slot.y + 3, 2, slot.size - 6, COL.select);
      }
      this.trayLayer.add(win);

      const container = this.add.container(slot.x, slot.y);
      const { rows, cols } = pieceSize(cellsFor(id, tray.rot, tray.flip));
      const originX = (slot.size - cols * slot.cell) / 2;
      const originY = (slot.size - rows * slot.cell) / 2;
      this.buildPiece(container, id, tray.rot, tray.flip, slot.cell, originX, originY, {
        selected,
        patterns: this.colorBlind,
        onCell: (dr, dc, pointer) => this.pointerDown(id, "tray", dr, dc, pointer),
      });
      this.trayLayer.add(container);
    });
  }

  private traySlots(count: number): TraySlot[] {
    const pad = 8;
    const header = 28;
    const availableW = Math.max(40, this.trayWidth - pad * 2);
    const availableH = Math.max(40, this.trayHeight - header - pad * 2);
    let cell = this.wide ? 22 : 18;
    let size = cell * 4 + 4;
    let cols = Math.max(1, Math.floor(availableW / size));
    let rows = Math.ceil(Math.max(1, count) / cols);
    while (cell > 7 && rows * size > availableH) {
      cell -= 1;
      size = cell * 4 + 4;
      cols = Math.max(1, Math.floor(availableW / size));
      rows = Math.ceil(Math.max(1, count) / cols);
    }
    const totalW = Math.min(cols, Math.max(1, count)) * size;
    const totalH = rows * size;
    const startX = this.trayLeft + pad + (availableW - totalW) / 2;
    const startY = this.trayTop + header + pad + Math.max(0, (availableH - totalH) / 2);
    const slots: TraySlot[] = [];
    for (let index = 0; index < count; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      slots.push({ x: startX + col * size, y: startY + row * size, cell, size });
    }
    return slots;
  }

  private buildPiece(
    container: Phaser.GameObjects.Container,
    id: string,
    rot: number,
    flip: number,
    cell: number,
    originX: number,
    originY: number,
    options: PieceVisualOptions,
  ): void {
    const piece = pieceById(id);
    const cells = cellsFor(id, rot, flip);
    const skin = SLAB[piece.color];
    const size = Math.max(3, Math.floor(cell - 2));
    const thickness = size >= 18 ? 2 : 1;
    const g = this.add.graphics();
    container.add(g);

    for (const [dr, dc] of cells) {
      const cx = Math.round(originX + dc * cell + cell / 2);
      const cy = Math.round(originY + dr * cell + cell / 2);
      const x = cx - Math.floor(size / 2);
      const y = cy - Math.floor(size / 2);

      // Beveled VGA slab with a light lip and a shaded underside.
      bevelRect(g, x, y, size, size, {
        fill: skin.base,
        light: skin.light,
        dark: skin.dark,
        thickness,
      });

      if (options.locked) {
        // Pre-placed pieces read as riveted, hatched plates.
        ditherFill(g, x + 1, y + 1, size - 2, size - 2, skin.base, skin.dark, DITHER.check50, 2);
        bevelRect(g, x, y, size, size, {
          raised: false,
          light: skin.dark,
          dark: skin.light,
          thickness: Math.min(2, thickness),
        });
        if (size >= 12) {
          pixelRect(g, x + 2, y + 2, 2, 2, VGA.white);
          pixelRect(g, x + size - 4, y + 2, 2, 2, VGA.white);
          pixelRect(g, x + 2, y + size - 4, 2, 2, VGA.white);
          pixelRect(g, x + size - 4, y + size - 4, 2, 2, VGA.white);
        }
      } else if (options.selected) {
        this.drawSelection(g, x, y, size);
      }

      if (options.patterns) {
        const mark = MARK[piece.color];
        const markScale = Math.max(1, Math.min(2, Math.floor(size / 14)));
        stampSprite(g, mark, { X: VGA.black }, cx + markScale, cy + markScale, markScale);
        stampSprite(g, mark, { X: VGA.white }, cx, cy, markScale);
      }

      // Invisible hit area, kept at the original cell coordinates.
      const rect = this.add.rectangle(cx, cy, size, size, skin.base, 0.001);
      if (options.onCell) {
        const onCell = options.onCell;
        rect
          .setInteractive({ useHandCursor: true })
          .on("pointerdown", (pointer: Phaser.Input.Pointer) => {
            onCell(dr, dc, pointer);
          });
      }
      container.add(rect);
    }
  }

  private drawSelection(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
    const color = COL.select;
    pixelRect(g, x, y, size, 2, color);
    pixelRect(g, x, y + size - 2, size, 2, color);
    pixelRect(g, x, y, 2, size, color);
    pixelRect(g, x + size - 2, y, 2, size, color);
    pixelRect(g, x - 2, y - 2, 4, 2, color);
    pixelRect(g, x - 2, y - 2, 2, 4, color);
    pixelRect(g, x + size - 2, y + size, 4, 2, color);
    pixelRect(g, x + size, y + size - 2, 2, 4, color);
  }

  private drawHints(): void {
    const g = this.hintGraphics;
    if (!g) return;
    g.clear();
    const cell = this.boardCell;
    for (const [row, col] of this.session.hintCells) {
      if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) continue;
      const x = this.boardLeft + col * cell;
      const y = this.boardTop + row * cell;
      ditherFill(g, x + 2, y + 2, cell - 4, cell - 4, COL.hint, VGA.olive, DITHER.check50, 2);
      bevelRect(g, x + 1, y + 1, cell - 2, cell - 2, {
        raised: true,
        light: VGA.white,
        dark: MIX.deepOlive,
        thickness: 2,
      });
    }
  }

  /* ---------------------------------- input ---------------------------------- */

  private pointerDown(
    id: string,
    from: "tray" | "board",
    dr: number,
    dc: number,
    pointer: Phaser.Input.Pointer,
  ): void {
    if (this.isFrozen()) return;
    this.pending = {
      id,
      from,
      offsetR: dr,
      offsetC: dc,
      startX: pointer.x,
      startY: pointer.y,
      pointerId: pointer.id,
    };
  }

  private pointerMove(pointer: Phaser.Input.Pointer): void {
    const pending = this.pending;
    if (!pending || pointer.id !== pending.pointerId) return;
    if (!this.drag) {
      const dx = pointer.x - pending.startX;
      const dy = pointer.y - pending.startY;
      if (dx * dx + dy * dy < 36) return;
      this.startDrag();
    }
    if (this.drag) this.updateDrag(pointer);
  }

  private startDrag(): void {
    const pending = this.pending;
    if (!pending) return;
    const source =
      pending.from === "board" ? this.session.state.placed[pending.id] : this.session.state.tray[pending.id];
    if (!source) {
      this.pending = null;
      return;
    }
    const rot = source.rot;
    const flip = source.flip;
    if (pending.from === "board" && !this.session.pickUp(pending.id)) {
      this.pending = null;
      return;
    }
    const float = this.add.container(0, 0);
    this.buildPiece(float, pending.id, rot, flip, this.boardCell, 0, 0, { patterns: this.colorBlind });
    float.setAlpha(0.88);
    this.floatLayer?.add(float);
    this.drag = {
      ...pending,
      rot,
      flip,
      cells: cellsFor(pending.id, rot, flip),
      float,
      targetRow: -1,
      targetCol: -1,
      valid: false,
    };
    this.renderAll();
  }

  private updateDrag(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag) return;
    const cell = this.boardCell;
    drag.float.setPosition(
      pointer.x - (drag.offsetC + 0.5) * cell,
      pointer.y - (drag.offsetR + 0.5) * cell,
    );
    const col = Math.floor((pointer.x - this.boardLeft) / cell) - drag.offsetC;
    const row = Math.floor((pointer.y - this.boardTop) / cell) - drag.offsetR;
    drag.targetRow = row;
    drag.targetCol = col;
    drag.valid = canPlace(this.session.state.board, drag.cells, row, col);
    this.drawGhost(drag);
  }

  private drawGhost(drag: ActiveDrag): void {
    const g = this.ghostGraphics;
    if (!g) return;
    g.clear();
    const cell = this.boardCell;
    const base = drag.valid ? COL.ok : COL.bad;
    const light = drag.valid ? COL.okLight : COL.badLight;
    const deep = drag.valid ? COL.okDeep : COL.badDeep;
    for (const [dr, dc] of drag.cells) {
      const row = drag.targetRow + dr;
      const col = drag.targetCol + dc;
      if (row < 0 || col < 0 || row >= BOARD_SIZE || col >= BOARD_SIZE) continue;
      const x = this.boardLeft + col * cell;
      const y = this.boardTop + row * cell;
      ditherFill(g, x + 2, y + 2, cell - 4, cell - 4, base, light, DITHER.check25, 2);
      bevelRect(g, x + 1, y + 1, cell - 2, cell - 2, {
        raised: true,
        light,
        dark: deep,
        thickness: 2,
      });
    }
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const pending = this.pending;
    if (!pending || pointer.id !== pending.pointerId) return;
    const drag = this.drag;
    this.pending = null;
    this.drag = null;
    if (drag) {
      drag.float.destroy();
      this.ghostGraphics?.clear();
      if (drag.valid) {
        if (this.session.place(drag.id, drag.rot, drag.flip, drag.targetRow, drag.targetCol)) {
          this.selectedId = drag.id;
        }
      }
      this.renderAll();
      this.updateHud();
      return;
    }
    this.handleTap(pending.id);
  }

  private handleTap(id: string): void {
    const now = this.time.now;
    if (this.lastTap && this.lastTap.id === id && now - this.lastTap.at < 320) {
      this.lastTap = null;
      this.selectedId = id;
      this.flipSelected();
      return;
    }
    this.lastTap = { id, at: now };
    this.selectedId = this.selectedId === id ? null : id;
    this.renderAll();
  }

  private cancelDrag(): void {
    this.drag?.float.destroy();
    this.drag = null;
    this.pending = null;
    this.ghostGraphics?.clear();
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("tier", session.level.tier);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("hints", String(session.remainingHints));
    this.shell.setChip("left", String(session.trayCount));

    this.hudValues[0]?.setText(String(session.levelIndex));
    this.hudValues[1]?.setText(String(session.score));
    this.hudValues[2]?.setText(String(session.trayCount));
    this.hudValues[3]?.setText(formatTime(session.timeSec));
    this.titleMeta?.setText(`LV ${session.levelIndex}`);
  }

  private toast(message: string): void {
    if (!this.toastText) return;
    this.toastTimer?.remove(false);
    if (!message) {
      this.toastText.setVisible(false);
      this.toastTimer = null;
      return;
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    const y = this.wide ? this.winBottom - 16 : this.trayTop - 12;
    this.toastText?.setPosition(this.scale.width / 2, y);
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const stars = "★".repeat(result.stars) + "☆".repeat(Math.max(0, 3 - result.stars));
      const title = result.cheated ? "Solved with cheat" : result.best ? "New best!" : "Level complete";
      const note = result.cheated
        ? "Cheat run - progress was not saved."
        : level === CAMPAIGN_LEVELS
          ? "Level 100 cleared - endless mode unlocked."
          : "";
      this.shell.showDialog("result", {
        title,
        body:
          `${stars}  Level ${level} - ${result.moves} moves - ${result.hintsUsed} hints - ` +
          `${formatTime(result.timeSec)} - score ${result.score}. ${note}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: level === CAMPAIGN_LEVELS ? "Start endless" : "Next level", variant: "primary", onClick: () => this.nextLevel() },
          { label: "Level 1", onClick: () => this.goHome() },
        ],
      });
    });
  }
}
