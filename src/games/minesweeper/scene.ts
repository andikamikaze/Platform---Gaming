/*
 * Phaser view for minesweeper. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x window - a dithered teal desktop, silver chrome,
 * raised silver key cells, sunken white wells and stamped pixel flags - and
 * turns pointer, keyboard and touch-pad input into session actions.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { type Cell, neighborCount } from "./logic";
import { MinesweeperSession, formatTime, type LoseResult, type WinResult } from "./session";

const C = cartridge("minesweeper");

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
  key: VGA.silver,
  keyLight: VGA.white,
  keyDark: MIX.inkMuted,
  open: VGA.white,
  dead: VGA.red,
  deadDeep: MIX.deepMaroon,
  hint: C.reward,
  bad: C.danger,
  good: VGA.green,
  cursor: VGA.yellow,
  silverLight: MIX.silverLight,
} as const;

/** Classic VGA minesweeper number colours: 1 blue, 2 green, 3 red ... 8 gray. */
const NUM_COLORS = [
  VGA.black,
  VGA.blue,
  VGA.green,
  VGA.red,
  VGA.navy,
  VGA.maroon,
  VGA.teal,
  VGA.black,
  VGA.gray,
] as const;

/** Stamped flag: red pennant on a black pole with a base. */
const FLAG = {
  rows: [
    "K........",
    "KRRR.....",
    "KRRRRR...",
    "KRRRRRRr.",
    "KRRRRR...",
    "KRRR.....",
    "K........",
    "KKK......",
  ],
  palette: { K: VGA.black, R: VGA.red, r: MIX.deepMaroon } as Record<string, number>,
};
const FLAG_WRONG = { K: MIX.inkMuted, R: VGA.gray, r: VGA.gray } as Record<string, number>;

/** Title-bar mark: a mine in white on navy. */
const TITLE_ICON = {
  rows: [
    "....W....",
    ".W..W..W.",
    "..W.W.W..",
    "...WWW...",
    ".WWWWWWW.",
    "WWWWWWWWW",
    ".WWWWWWW.",
    "...WWW...",
    "..W.W.W..",
    ".W..W..W.",
    "....W....",
  ],
  palette: { W: VGA.white } as Record<string, number>,
};

const MINE_RAYS: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [0, 1],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
];

const DESKTOP_KEY = "minesweeper-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["MINES", "TIME", "BEST"] as const;

interface CellNode {
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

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

function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

export interface MinesweeperSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for minesweeper. */
export class MinesweeperScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MinesweeperSceneHooks;
  readonly session: MinesweeperSession;
  private readonly cellNodes: CellNode[] = [];
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private boardG: Phaser.GameObjects.Graphics | null = null;
  private cursorG: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private popTween: Phaser.Tweens.Tween | null = null;

  private metrics: Metrics = defaultMetrics();
  private board: BoardOrigin = { left: 0, top: 0, cell: 32 };
  private cursor: Cell = { x: 0, y: 0 };
  private showCursor = false;
  private hintCell: Cell | null = null;
  private popCell: Cell | null = null;
  private popScale = 1;

  constructor(shell: GameShell, hooks: MinesweeperSceneHooks) {
    super("minesweeper");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MinesweeperSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.buildStage();
    this.buildCells();
    this.bindInput();
    this.layout();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.popTween?.stop();
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.tick();

    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      open: this.shell.consumePress(0, "open"),
      flag: this.shell.consumePress(0, "flag"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.guard()) return;
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.open) this.activateCursor();
    if (pressed.flag) {
      this.session.toggleFlagMode();
      this.updateHud();
    }
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  get xrayOn(): boolean {
    return this.session.cheatXray;
  }

  get freezeOn(): boolean {
    return this.session.cheatFreeze;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.previous();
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

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.rebuild();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: "Levels 1-100 campaign, 101+ endless. Jumps are practice runs.",
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hint(): void {
    if (!this.guard()) return;
    const cell = this.session.hint();
    if (!cell) {
      this.toast("No hidden cell left");
      return;
    }
    this.hintCell = cell;
    this.cursor = { ...cell };
    this.showCursor = true;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintTimer = null;
      this.hintCell = null;
      this.syncCells();
    });
    this.syncCells();
  }

  toggleXray(): void {
    this.session.toggleXray();
    this.syncCells();
    this.updateHud();
  }

  toggleFreeze(): void {
    const frozen = this.session.toggleFreeze();
    this.toast(frozen ? "Timer frozen" : "Timer running");
    this.updateHud();
  }

  flagAll(): void {
    if (!this.session.flagAll()) return;
    this.syncCells();
    this.updateHud();
  }

  revealAll(): void {
    const outcome = this.session.revealAll(this.cursor);
    if (outcome === "ignored") return;
    this.syncCells();
    this.updateHud();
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
    this.input.mouse?.disableContextMenu();
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown-UP", () => this.moveCursor(0, -1));
      keyboard.on("keydown-DOWN", () => this.moveCursor(0, 1));
      keyboard.on("keydown-LEFT", () => this.moveCursor(-1, 0));
      keyboard.on("keydown-RIGHT", () => this.moveCursor(1, 0));
      keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
        if (this.isUiTarget(event)) return;
        event.preventDefault();
        this.activateCursor();
      });
      keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
        if (this.isUiTarget(event)) return;
        this.activateCursor();
      });
      keyboard.on("keydown-F", () => this.flagCursor());
      keyboard.on("keydown-I", () => this.hint());
      keyboard.on("keydown-R", () => {
        if (!this.shell.isPaused() && (!this.shell.isDialogOpen() || this.shell.isDialogOpen("result"))) {
          this.restartLevel();
        }
      });
      keyboard.on("keydown-N", () => {
        if (this.guard()) this.nextLevel();
      });
      keyboard.on("keydown-B", () => {
        if (this.guard()) this.prevLevel();
      });
      keyboard.on("keydown-H", () => this.toggleHelp());
      keyboard.on("keydown-C", () => this.toggleCheats());
      keyboard.addCapture("UP,DOWN,LEFT,RIGHT");
    }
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

  /* --------------------------------- stage ---------------------------------- */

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
    this.chrome = this.add.graphics().setDepth(0);
    this.boardG = this.add.graphics().setDepth(1);
    this.cursorG = this.add.graphics().setDepth(2);
    this.toastBox = this.add.graphics().setDepth(8);

    this.titleText = this.add
      .text(0, 0, "MINES.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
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
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5)
      .setDepth(9)
      .setVisible(false);
  }

  private buildCells(): void {
    for (const node of this.cellNodes) {
      node.label.destroy();
      node.hit.destroy();
    }
    this.cellNodes.length = 0;

    const { cols, rows } = this.session.level;
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const label = this.add
          .text(0, 0, "", pixelTextStyle(16, hex(VGA.black), { bold: true }))
          .setOrigin(0.5)
          .setDepth(3)
          .setVisible(false);
        const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true }).setDepth(4);
        hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
          if (!this.guard()) return;
          if (pointer.rightButtonDown()) this.flagAt(x, y);
          else this.tapAt(x, y);
        });
        this.cellNodes.push({ label, hit });
      }
    }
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
    // The shared touch pad sits below the stage on coarse pointers.
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 720));
    const winH = Math.min(availH, 660);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 8;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 300;
    const hudH = compact ? 34 : 44;
    const statusH = compact ? 18 : 22;
    const gap = compact ? 6 : 8;
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const trayX = innerX;
    const trayY = hudY + hudH + gap;
    const trayW = innerW;
    const trayH = Math.max(60, statusY - gap - trayY);

    const wellGap = 6;
    const wellCount = innerW >= 380 ? 3 : 2;
    const wellW = Math.max(24, Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount));
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const { cols, rows } = this.session.level;
    const boardPad = compact ? 6 : 10;
    const cell = Math.max(
      8,
      Math.floor(Math.min((trayW - boardPad * 2) / cols, (trayH - boardPad * 2) / rows, 56)),
    );
    const boardW = cell * cols;
    const boardH = cell * rows;
    this.board = {
      left: trayX + Math.floor((trayW - boardW) / 2),
      top: trayY + Math.floor((trayH - boardH) / 2),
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
      trayX,
      trayY,
      trayW,
      trayH,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 22, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text.setVisible(well.w >= 52).setPosition(well.x + 6, well.y + (hudH >= 40 ? 5 : 3));
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) {
        text.setVisible(false);
        return;
      }
      text
        .setVisible(true)
        .setFontSize(hudH >= 40 ? 24 : 16)
        .setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 13));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const node = this.cellNodes[y * cols + x];
        if (!node) continue;
        const cx = this.board.left + x * cell + Math.floor(cell / 2);
        const cy = this.board.top + y * cell + Math.floor(cell / 2);
        node.hit.setPosition(cx, cy).setSize(cell, cell);
        const hitArea = node.hit.input?.hitArea;
        if (hitArea instanceof Phaser.Geom.Rectangle) {
          hitArea.width = cell;
          hitArea.height = cell;
        }
      }
    }

    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x, 0, cols - 1),
      y: Phaser.Math.Clamp(this.cursor.y, 0, rows - 1),
    };
    this.drawChrome();
    this.positionToast();
    this.syncCells();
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

    // Navy title bar with a stamped mine and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON.rows,
      TITLE_ICON.palette,
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: mines, time and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // The board tray is a sunken silver mat with a light dither weave.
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

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private numberSize(): 12 | 14 | 16 | 24 {
    const cell = this.board.cell;
    if (cell >= 44) return 24;
    if (cell >= 26) return 16;
    if (cell >= 18) return 14;
    return 12;
  }

  private syncCells(): void {
    const g = this.boardG;
    if (!g) return;
    g.clear();

    const state = this.session.state;
    const { cols, rows } = this.session.level;
    const over = this.session.over;
    const xray = this.session.cheatXray;
    const cell = this.board.cell;
    const thickness = cell >= 20 ? 2 : 1;
    const hint = this.hintCell;

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const node = this.cellNodes[y * cols + x];
        if (!node) continue;
        const x0 = this.board.left + x * cell;
        const y0 = this.board.top + y * cell;
        const cx = x0 + Math.floor(cell / 2);
        const cy = y0 + Math.floor(cell / 2);
        const revealed = Boolean(state.revealed[y]?.[x]);
        const flagged = Boolean(state.flags[y]?.[x]);
        const mine = Boolean(state.mines[y]?.[x]);
        const dead = revealed && x === this.session.deadX && y === this.session.deadY;

        node.label.setVisible(false);

        if (revealed) {
          if (dead) {
            // The clicked mine: a red well with a dithered bloom and a black burst.
            wellRect(g, x0, y0, cell, cell, COL.dead, {
              light: VGA.white,
              dark: COL.deadDeep,
              thickness: 1,
            });
            ditherFill(g, x0 + 1, y0 + 1, cell - 2, cell - 2, COL.dead, COL.deadDeep, DITHER.check50, 2);
            this.drawMine(g, cx, cy, cell, VGA.black);
          } else {
            wellRect(g, x0, y0, cell, cell, COL.open, {
              light: VGA.white,
              dark: COL.frameDark,
              thickness: 1,
            });
            if (mine) {
              this.drawMine(g, cx, cy, cell, VGA.black);
            } else {
              const count = neighborCount(state.mines, x, y);
              if (count > 0) {
                node.label
                  .setVisible(true)
                  .setText(String(count))
                  .setColor(hex(NUM_COLORS[count] ?? VGA.black))
                  .setFontSize(this.numberSize())
                  .setPosition(cx, cy);
              }
            }
          }
        } else {
          // Covered cells are raised silver keys.
          bevelRect(g, x0, y0, cell, cell, {
            fill: COL.key,
            light: COL.keyLight,
            dark: COL.keyDark,
            thickness,
          });
          const pop = this.popCell && this.popCell.x === x && this.popCell.y === y ? this.popScale : 1;
          if (flagged) {
            this.drawFlag(g, cx, cy, cell, over && !mine, pop);
          } else if (mine && over) {
            this.drawMine(g, cx, cy, cell, VGA.black);
          } else if (mine && xray) {
            ditherFill(
              g,
              x0 + thickness,
              y0 + thickness,
              cell - thickness * 2,
              cell - thickness * 2,
              COL.key,
              COL.bad,
              DITHER.check25,
              2,
            );
            this.drawMine(g, cx, cy, cell, COL.deadDeep);
          }
        }

        if (hint && hint.x === x && hint.y === y) {
          this.drawBracketFrame(g, x0, y0, cell, COL.hint, Math.max(2, Math.floor(cell * 0.12)));
        }
      }
    }

    this.drawCursor();
  }

  private drawFlag(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cell: number,
    wrong: boolean,
    pop = 1,
  ): void {
    const scale = Math.max(1, Math.min(3, Math.floor((cell / 12) * pop)));
    stampSprite(g, FLAG.rows, wrong ? FLAG_WRONG : FLAG.palette, cx, cy, scale);
    if (!wrong) return;
    const arm = Math.max(3, Math.round(4 * scale));
    pixelLine(g, cx - arm, cy - arm, cx + arm, cy + arm, VGA.red, 2);
    pixelLine(g, cx + arm, cy - arm, cx - arm, cy + arm, VGA.red, 2);
  }

  private drawMine(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cell: number,
    color: number,
  ): void {
    const radius = Math.max(2, Math.round(cell * 0.15));
    const spike = Math.max(radius + 2, Math.round(cell * 0.3));
    const thickness = Math.max(1, Math.round(cell * 0.055));
    for (const [dx, dy] of MINE_RAYS) {
      pixelLine(g, cx, cy, cx + dx * spike, cy + dy * spike, color, thickness);
    }
    pixelEllipse(g, cx, cy, radius, radius, color);
    const glint = Math.max(1, thickness - 1);
    pixelRect(g, cx - radius + 1, cy - radius + 1, glint, glint, VGA.white);
  }

  /** Corner brackets used by the cursor and the hint marker. */
  private drawBracketFrame(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    cell: number,
    color: number,
    inset = 1,
  ): void {
    const x = x0 + inset;
    const y = y0 + inset;
    const size = Math.max(6, cell - inset * 2);
    const t = 2;
    const len = Math.max(4, Math.min(12, Math.floor(size * 0.28)));
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + size - len, y, len, t, color);
    pixelRect(g, x + size - t, y, t, len, color);
    pixelRect(g, x, y + size - t, len, t, color);
    pixelRect(g, x, y + size - len, t, len, color);
    pixelRect(g, x + size - len, y + size - t, len, t, color);
    pixelRect(g, x + size - t, y + size - len, t, len, color);
  }

  private drawCursor(): void {
    const g = this.cursorG;
    if (!g) return;
    g.clear();
    if (!this.showCursor || this.session.over) return;
    const { cols, rows } = this.session.level;
    if (this.cursor.x < 0 || this.cursor.y < 0 || this.cursor.x >= cols || this.cursor.y >= rows) return;
    const { left, top, cell } = this.board;
    this.drawBracketFrame(
      g,
      left + this.cursor.x * cell,
      top + this.cursor.y * cell,
      cell,
      this.session.flagMode ? VGA.red : COL.cursor,
    );
  }

  /* ---------------------------------- input ---------------------------------- */

  private moveCursor(dx: number, dy: number): void {
    if (!this.guard()) return;
    const { cols, rows } = this.session.level;
    this.cursor = {
      x: Phaser.Math.Clamp(this.cursor.x + dx, 0, cols - 1),
      y: Phaser.Math.Clamp(this.cursor.y + dy, 0, rows - 1),
    };
    this.showCursor = true;
    this.drawCursor();
  }

  private activateCursor(): void {
    if (!this.guard()) return;
    this.showCursor = true;
    this.tapAt(this.cursor.x, this.cursor.y);
  }

  private flagCursor(): void {
    if (!this.guard()) return;
    this.flagAt(this.cursor.x, this.cursor.y);
  }

  private tapAt(x: number, y: number): void {
    if (!this.guard()) return;
    this.cursor = { x, y };
    this.clearHint();
    if (this.session.flagMode) {
      this.flagAt(x, y);
      return;
    }
    this.session.reveal(x, y);
    this.syncCells();
    this.updateHud();
  }

  private flagAt(x: number, y: number): void {
    if (!this.guard()) return;
    this.cursor = { x, y };
    this.clearHint();
    const toggled = this.session.toggleFlag(x, y);
    this.syncCells();
    this.updateHud();
    if (toggled && this.session.state.flags[y]?.[x]) this.popFlag(x, y);
  }

  /** Stepped flag pop: one discrete hop, no easing curve. */
  private popFlag(x: number, y: number): void {
    this.popTween?.stop();
    this.popCell = { x, y };
    this.popScale = 1.5;
    this.popTween = this.tweens.add({
      targets: this,
      popScale: 1,
      duration: 150,
      ease: steppedEase,
      onUpdate: () => this.syncCells(),
      onComplete: () => {
        this.popCell = null;
        this.popScale = 1;
        this.popTween = null;
        this.syncCells();
      },
    });
  }

  private clearHint(): void {
    if (!this.hintCell) return;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.hintCell = null;
  }

  /* --------------------------------- effects --------------------------------- */

  private toast(message: string): void {
    if (!message || !this.toastText || !this.toastBox) return;
    this.toastTimer?.remove(false);
    this.toastMessage = message;
    this.drawToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastMessage = "";
      this.toastText?.setVisible(false);
      this.toastBox?.clear();
    });
  }

  /** Raised silver box with a hard shadow, redrawn at the current layout. */
  private drawToast(): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box || !this.toastMessage) return;
    const width = Math.max(140, this.toastMessage.length * 8 + 28);
    const height = 26;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.max(6, (this.metrics.statusY || this.scale.height) - height - 10);
    box.clear();
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    text
      .setText(this.toastMessage)
      .setPosition(Math.round(this.scale.width / 2), y + Math.floor(height / 2))
      .setVisible(true);
  }

  private positionToast(): void {
    if (this.toastMessage) this.drawToast();
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private phaseLabel(): string {
    const session = this.session;
    if (session.phase === "won") return "WON";
    if (session.phase === "lost") return "LOST";
    if (session.phase === "ready") return "READY";
    return session.flagMode ? "FLAG ON" : "PLAYING";
  }

  private statusLine(): string {
    const session = this.session;
    if (session.phase === "won") return "ALL MINES FOUND - BOARD CLEARED";
    if (session.phase === "lost") return "BOOM - MINE HIT. PRESS R TO RETRY";
    if (session.flagMode) return "FLAG MODE - TAP A CELL TO PLANT A FLAG";
    if (session.phase === "ready") return "READY - TAP A CELL TO START";
    return "SWEEPING - RIGHT CLICK OR F FLAGS A CELL";
  }

  private setStatus(text: string): void {
    const session = this.session;
    const color =
      session.phase === "won" ? COL.good : session.phase === "lost" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > 100 ? `${session.levelIndex}/\u221e` : `${session.levelIndex}/100`);
    this.shell.setChip("board", `${session.level.cols}x${session.level.rows}`);
    this.shell.setChip("mines", String(session.minesLeft));
    this.shell.setChip("cleared", String(session.cleared));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.best === null ? "\u2014" : formatTime(session.best));
    this.shell.setChip("status", this.phaseLabel());

    const values = [
      String(session.minesLeft).padStart(3, "0"),
      formatTime(session.timeSec),
      session.best === null ? "--:--" : formatTime(session.best),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.wellValues[1]?.setColor(hex(session.cheatFreeze ? VGA.maroon : COL.ink));
    this.titleMeta?.setText(
      this.metrics.winW >= 360
        ? `LV ${session.levelIndex} \u00b7 ${session.level.cols}x${session.level.rows}`
        : `LV ${session.levelIndex}`,
    );
    this.setStatus(this.statusLine());
    this.drawCursor();
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(450, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const title = result.campaignComplete ? "Campaign complete!" : "Level clear!";
      const suffix = result.cheated ? " Cheat run: no best time saved." : result.best ? " New best time!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} (${this.session.level.name}, ${this.session.level.cols}x${this.session.level.rows}, ` +
          `${this.session.level.mines} mines) cleared in ${formatTime(result.timeSec)}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.campaignComplete ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.time.delayedCall(550, () => {
      if (this.session.phase !== "lost" || this.session.levelIndex !== result.level) return;
      this.shell.showDialog("result", {
        title: "Boom",
        body:
          `You hit a mine on level ${result.level} (${this.session.level.name}) after ${formatTime(result.timeSec)}. ` +
          "Every mine is now shown; wrong flags are crossed out in red.",
        actions: [
          { label: "Previous level", onClick: () => this.prevLevel() },
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
        ],
      });
    });
  }

  private rebuild(): void {
    this.clearHint();
    this.popTween?.stop();
    this.popTween = null;
    this.popCell = null;
    this.popScale = 1;
    this.cursor = { x: Math.floor(this.session.level.cols / 2), y: Math.floor(this.session.level.rows / 2) };
    this.showCursor = false;
    this.buildCells();
    this.layout();
    this.updateHud();
  }
}
