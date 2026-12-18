/*
 * Phaser view for sudoku. Rules, the clock and campaign progress live in
 * logic.ts/session.ts/levels.ts; this file draws the OS 9x puzzle window - a
 * silver frame on a dithered teal desktop, a sunken 9x9 grid with raised given
 * tiles, white editable wells, bitmap pencil notes and a beveled number pad -
 * and wires pointer, keyboard and touch-pad input into the session.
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
import { CELLS, candidateMask } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MAX_MISTAKES, SudokuSession, formatTime, type WinResult } from "./session";

const C = cartridge("sudoku");

/* OS 9x chrome roles plus the soft state steps from design.md (§23 appendix). */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  given: VGA.silver,
  userInk: VGA.navy,
  hintInk: VGA.green,
  select: VGA.yellow,
  noteInk: MIX.inkMuted,
  accent: C.accent,
  reward: C.reward,
  bad: VGA.maroon,
  badLight: VGA.red,
  ok: VGA.green,
  okLight: VGA.lime,
  gray: VGA.gray,
  /* Soft states are discrete palette steps, never alpha blends. */
  peerTint: 0xd8d8e8,
  sameTint: 0xc8e0e8,
  selectTint: 0xf8f0c0,
  conflictTint: 0xe8c0c0,
} as const;

const DESKTOP_KEY = "sudoku-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["MISTAKES", "TIME", "BEST"] as const;
const UTIL_KEYS = ["notes", "erase", "hint"] as const;

/** 9x9 grid emblem stamped into the title bar. */
const TITLE_ICON: readonly string[] = [
  "#########",
  "#...#...#",
  "#...#...#",
  "#########",
  "#...#...#",
  "#...#...#",
  "#########",
  "#...#...#",
  "#########",
];

/** 3x5 bitmap digits for pencil notes. */
const NOTE_GLYPHS: Record<number, readonly string[]> = {
  1: [".#.", "##.", ".#.", ".#.", "###"],
  2: ["###", "..#", "###", "#..", "###"],
  3: ["###", "..#", "###", "..#", "###"],
  4: ["#.#", "#.#", "###", "..#", "..#"],
  5: ["###", "#..", "###", "..#", "###"],
  6: ["###", "#..", "###", "#.#", "###"],
  7: ["###", "..#", "..#", "..#", "..#"],
  8: ["###", "#.#", "###", "#.#", "###"],
  9: ["###", "#.#", "###", "..#", "###"],
};

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface KeyBox {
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
  wells: KeyBox[];
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  gridX: number;
  gridY: number;
  gridSize: number;
  cell: number;
  padY: number;
  padH: number;
  padKeys: KeyBox[];
  utilY: number;
  utilH: number;
  utilKeys: KeyBox[];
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
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    gridX: 0,
    gridY: 0,
    gridSize: 360,
    cell: 40,
    padY: 0,
    padH: 46,
    padKeys: [],
    utilY: 0,
    utilH: 30,
    utilKeys: [],
    statusY: 0,
    statusH: 22,
  };
}

type StatusKind = "info" | "bad";

interface FlashState {
  index: number;
  kind: "hint" | "wrong";
  step: number;
}

export interface SudokuSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

type MoveDirection = "up" | "down" | "left" | "right";

/** Phaser view for sudoku; all rules live in logic.ts/session.ts. */
export class SudokuScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SudokuSceneHooks;
  private readonly session: SudokuSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private padGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private fxGfx: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private readonly cellValues: Phaser.GameObjects.Text[] = [];
  private readonly cellHits: Phaser.GameObjects.Rectangle[] = [];
  private readonly padHits: Phaser.GameObjects.Rectangle[] = [];
  private readonly utilHits: Phaser.GameObjects.Rectangle[] = [];
  private readonly padDigits: Phaser.GameObjects.Text[] = [];
  private readonly padCounts: Phaser.GameObjects.Text[] = [];
  private readonly utilLabels: Phaser.GameObjects.Text[] = [];

  private metrics: Metrics = defaultMetrics();
  private statusMessage = "";
  private statusKind: StatusKind = "info";
  private messageTimer: Phaser.Time.TimerEvent | null = null;
  private flashState: FlashState | null = null;
  private flashTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: SudokuSceneHooks) {
    super("sudoku");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SudokuSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();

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

    this.chromeGfx = this.add.graphics();
    this.boardGfx = this.add.graphics();
    this.padGfx = this.add.graphics();
    this.hudGfx = this.add.graphics();
    this.fxGfx = this.add.graphics().setDepth(10);

    this.titleText = this.add
      .text(0, 0, "SUDOKU.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setVisible(false),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);

    this.buildBoard();
    this.buildPad();
    this.buildUtilities();

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.flashTween?.stop();
      this.messageTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
    this.announceLevel();
  }

  update(): void {
    this.session.tick();
    if (this.shell.consumePress(0, "up")) this.moveCursor("up");
    if (this.shell.consumePress(0, "down")) this.moveCursor("down");
    if (this.shell.consumePress(0, "left")) this.moveCursor("left");
    if (this.shell.consumePress(0, "right")) this.moveCursor("right");
    if (this.shell.consumePress(0, "notes")) this.toggleNotes();
    if (this.shell.consumePress(0, "erase")) this.eraseNotes();
    if (this.shell.consumePress(0, "hint")) this.useHint();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["up", "down", "left", "right", "notes", "erase", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
    this.refreshStatus();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.render();
    this.announceLevel();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.session.newGame();
    this.render();
    this.announceLevel();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.render();
    this.announceLevel();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.render();
    this.announceLevel();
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

  /* -------------------------------- cheats ------------------------------- */

  toggleRevealCheat(): void {
    if (!this.guardInput() || this.session.over) {
      this.showMessage("Only while playing", true);
      return;
    }
    const on = this.session.toggleReveal();
    this.render();
    this.showMessage(on ? "Solution revealed - run marked assisted" : "Solution hidden");
  }

  fillSelectedCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    if (!this.session.fillSelected()) {
      this.showMessage("Select an empty cell first", true);
      return;
    }
    this.render();
  }

  fillFiveCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    const filled = this.session.fillFive();
    this.render();
    if (filled === 0) this.showMessage("The board is already full", true);
    else this.showMessage(`${filled} cells filled - run marked assisted`);
  }

  autoNotesCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.autoNotes();
    this.render();
    this.showMessage("Notes filled with every candidate");
  }

  resetMistakesCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.resetMistakes();
    this.render();
    this.showMessage("Mistakes reset - run marked assisted");
  }

  addHintsCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.addHints();
    this.render();
    this.showMessage("Hint budget topped up");
  }

  solveCheat(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.solveAll();
    this.render();
  }

  useHint(): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.hints <= 0) {
      this.showMessage("No hints left - use the cheats menu for more", true);
      return;
    }
    const index = this.session.useHint();
    if (index < 0) {
      this.showMessage("Nothing left to hint", true);
      return;
    }
    this.render();
    this.startFlash(index, "hint");
  }

  eraseNotes(): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.eraseNotes()) {
      this.render();
      return;
    }
    const selected = this.session.selected;
    if (selected >= 0 && (this.session.grid[selected] ?? 0) > 0 && !this.session.isGiven(selected)) {
      this.showMessage("Correct digits are locked", true);
    }
  }

  toggleNotes(): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.notesMode = !this.session.notesMode;
    this.render();
    this.showMessage(this.session.notesMode ? "Notes mode on" : "Notes mode off");
  }

  /* ------------------------------ construction ---------------------------- */

  private buildBoard(): void {
    for (let index = 0; index < CELLS; index += 1) {
      const value = this.add
        .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        if (pointer.rightButtonDown()) {
          this.toggleNotes();
          return;
        }
        this.selectCell(index);
      });
      this.cellValues.push(value);
      this.cellHits.push(hit);
    }
  }

  private buildPad(): void {
    for (let digit = 1; digit <= 9; digit += 1) {
      const digitText = this.add
        .text(0, 0, String(digit), pixelTextStyle(24, hex(COL.ink), { family: "display" }))
        .setOrigin(0.5);
      const countText = this.add
        .text(0, 0, "9", pixelTextStyle(12, hex(COL.muted)))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressDigit(digit));
      this.padDigits.push(digitText);
      this.padCounts.push(countText);
      this.padHits.push(hit);
    }
  }

  private buildUtilities(): void {
    for (const key of UTIL_KEYS) {
      const label = this.add
        .text(0, 0, key.toUpperCase(), pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressUtility(key));
      this.utilLabels.push(label);
      this.utilHits.push(hit);
    }
  }

  /* -------------------------------- layout -------------------------------- */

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
    const winW = Math.max(240, Math.min(width - margin * 2, 720));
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

    const compact = innerH < 360 || innerW < 420;
    const tight = innerH < 320;
    const hudH = tight ? 0 : compact ? 34 : 44;
    const statusH = tight ? 16 : compact ? 18 : 22;
    const gap = tight ? 4 : Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;

    const padH = tight ? 30 : compact ? 36 : 46;
    const utilH = tight ? 20 : compact ? 24 : 30;
    const gapSmall = tight ? 4 : 6;
    const utilY = statusY - gap - utilH;
    const padY = utilY - gapSmall - padH;
    const boardY = hudY + hudH + gap;
    const boardH = Math.max(80, padY - gapSmall - boardY);
    const boardX = innerX;
    const boardW = innerW;

    const wells: KeyBox[] = [];
    if (hudH > 0) {
      const wellGap = 6;
      const wellW = Math.floor((innerW - wellGap * (HUD_LABELS.length - 1)) / HUD_LABELS.length);
      for (let index = 0; index < HUD_LABELS.length; index += 1) {
        wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
      }
    }

    const inset = 10;
    const cell = Math.max(
      12,
      Math.min(
        Math.floor((boardW - inset * 2) / 9),
        Math.floor((boardH - inset * 2) / 9),
        52,
      ),
    );
    const gridSize = cell * 9;
    const gridX = boardX + Math.round((boardW - gridSize) / 2);
    const gridY = boardY + Math.round((boardH - gridSize) / 2);

    const padGap = 3;
    const padKeyW = Math.max(10, Math.floor((innerW - padGap * 8) / 9));
    const padRowW = padKeyW * 9 + padGap * 8;
    const padX = innerX + Math.round((innerW - padRowW) / 2);
    const padKeys: KeyBox[] = [];
    for (let index = 0; index < 9; index += 1) {
      padKeys.push({ x: padX + index * (padKeyW + padGap), y: padY, w: padKeyW, h: padH });
    }

    const utilGap = 6;
    const utilKeyW = Math.floor((innerW - utilGap * 2) / 3);
    const utilKeys: KeyBox[] = [];
    for (let index = 0; index < 3; index += 1) {
      utilKeys.push({ x: innerX + index * (utilKeyW + utilGap), y: utilY, w: utilKeyW, h: utilH });
    }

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
      boardY,
      boardW,
      boardH,
      gridX,
      gridY,
      gridSize,
      cell,
      padY,
      padH,
      padKeys,
      utilY,
      utilH,
      utilKeys,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 22, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 4);
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 16 : 14));
    });

    const valueSize = cell >= 36 ? 24 : cell >= 26 ? 16 : 12;
    this.cellHits.forEach((hit, index) => {
      const row = Math.floor(index / 9);
      const col = index % 9;
      const cx = gridX + col * cell + Math.floor(cell / 2);
      const cy = gridY + row * cell + Math.floor(cell / 2);
      hit.setPosition(cx, cy);
      hit.setSize(cell, cell);
      this.syncHitArea(hit, cell, cell);
      this.cellValues[index]?.setPosition(cx, cy).setFontSize(valueSize);
    });

    padKeys.forEach((box, index) => {
      const hit = this.padHits[index];
      if (hit) {
        hit.setPosition(box.x + Math.floor(box.w / 2), box.y + Math.floor(box.h / 2));
        hit.setSize(box.w, box.h);
        this.syncHitArea(hit, box.w, box.h);
      }
      this.padDigits[index]
        ?.setPosition(box.x + Math.floor(box.w / 2), box.y + Math.round(box.h * 0.36))
        .setFontSize(padH >= 40 ? 24 : 16);
      this.padCounts[index]?.setPosition(
        box.x + Math.floor(box.w / 2),
        box.y + Math.round(box.h * 0.8),
      );
    });

    utilKeys.forEach((box, index) => {
      const hit = this.utilHits[index];
      if (hit) {
        hit.setPosition(box.x + Math.floor(box.w / 2), box.y + Math.floor(box.h / 2));
        hit.setSize(box.w, box.h);
        this.syncHitArea(hit, box.w, box.h);
      }
      this.utilLabels[index]?.setPosition(
        box.x + Math.floor(box.w / 2),
        box.y + Math.floor(box.h / 2),
      );
    });

    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.drawChrome();
    this.render();
  }

  /** Shape.setSize does not resize the interactive hit area, so sync it. */
  private syncHitArea(hit: Phaser.GameObjects.Rectangle, width: number, height: number): void {
    const input = hit.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
  }

  /* --------------------------------- chrome -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeGfx;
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

    // Navy title bar with a stamped grid emblem and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, m.titleX + 10, m.titleY + Math.floor(TITLE_H / 2), 2);

    // HUD wells: mistakes, time and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Status line under the utility keys.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Board panel: raised silver with a light dither weave around the grid well.
    bevelRect(g, m.boardX, m.boardY, m.boardW, m.boardH, {
      fill: COL.frame,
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
      COL.frame,
      COL.paperShade,
      DITHER.check25,
      8,
    );
  }

  /* -------------------------------- rendering ------------------------------ */

  private render(): void {
    this.renderBoard();
    this.renderPad();
    this.updateHud();
  }

  private renderBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const session = this.session;
    const selected = session.selected;
    const selRow = selected >= 0 ? Math.floor(selected / 9) : -1;
    const selCol = selected >= 0 ? selected % 9 : -1;
    const selBox = selected >= 0 ? Math.floor(selRow / 3) * 3 + Math.floor(selCol / 3) : -1;
    const selValue = selected >= 0 ? (session.grid[selected] ?? 0) : 0;
    const conflicts = this.conflictSet();
    const thickness = m.cell >= 24 ? 2 : 1;

    // Sunken grid well around the whole board.
    wellRect(g, m.gridX - 2, m.gridY - 2, m.gridSize + 4, m.gridSize + 4, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    for (let index = 0; index < CELLS; index += 1) {
      const row = Math.floor(index / 9);
      const col = index % 9;
      const x = m.gridX + col * m.cell;
      const y = m.gridY + row * m.cell;
      const value = session.grid[index] ?? 0;
      const given = session.isGiven(index);
      const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      const isSelected = index === selected;
      const isPeer = !isSelected && selected >= 0 && (row === selRow || col === selCol || box === selBox);
      const isSame = !isSelected && value > 0 && value === selValue;
      const isConflict = conflicts.has(index);

      let face: number = given ? COL.given : COL.paper;
      if (isPeer) face = COL.peerTint;
      if (isSame) face = COL.sameTint;
      if (isConflict) face = COL.conflictTint;
      if (isSelected) face = COL.selectTint;

      if (given) {
        bevelRect(g, x, y, m.cell, m.cell, {
          fill: face,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness,
        });
      } else {
        wellRect(g, x, y, m.cell, m.cell, face, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness,
        });
      }
    }

    // Seams: 1px cell gutters, 2px + light lip on the 3x3 box borders.
    for (let step = 1; step < 9; step += 1) {
      const x = m.gridX + step * m.cell;
      const y = m.gridY + step * m.cell;
      if (step % 3 === 0) {
        pixelRect(g, x - 1, m.gridY, 2, m.gridSize, COL.titleDeep);
        pixelRect(g, m.gridX, y - 1, m.gridSize, 2, COL.titleDeep);
        pixelRect(g, x + 1, m.gridY, 1, m.gridSize, COL.frameLight);
        pixelRect(g, m.gridX, y + 1, m.gridSize, 1, COL.frameLight);
      } else {
        pixelRect(g, x, m.gridY, 1, m.gridSize, COL.gray);
        pixelRect(g, m.gridX, y, m.gridSize, 1, COL.gray);
      }
    }

    const valueSize = m.cell >= 36 ? 24 : m.cell >= 26 ? 16 : 12;
    for (let index = 0; index < CELLS; index += 1) {
      const row = Math.floor(index / 9);
      const col = index % 9;
      const x = m.gridX + col * m.cell;
      const y = m.gridY + row * m.cell;
      const value = session.grid[index] ?? 0;
      const given = session.isGiven(index);
      const mask = session.notes[index] ?? 0;

      if (value === 0 && !session.reveal && mask !== 0) this.drawNotes(g, x, y, mask);

      if (index === session.hintCell) this.cornerBrackets(g, x, y, m.cell, COL.ok);
      else if (index === session.lastCell) pixelRect(g, x + 3, y + m.cell - 3, m.cell - 6, 2, COL.reward);
      if (index !== selected && value > 0 && value === selValue) {
        pixelRect(g, x + 4, y + m.cell - 3, m.cell - 8, 2, COL.accent);
      }
      if (conflicts.has(index)) pixelRect(g, x + m.cell - 6, y + 3, 4, 4, COL.bad);
      if (index === selected) this.cornerBrackets(g, x, y, m.cell, COL.select);

      const text = this.cellValues[index];
      if (!text) continue;
      text.setFontSize(valueSize);
      if (value > 0) {
        const color = conflicts.has(index)
          ? COL.bad
          : given
            ? COL.ink
            : session.hinted[index]
              ? COL.hintInk
              : COL.userInk;
        text.setText(String(value)).setColor(hex(color)).setVisible(true);
      } else if (session.reveal) {
        const ghost = session.level.solution[index] ?? 0;
        text
          .setText(ghost > 0 ? String(ghost) : "")
          .setColor(hex(COL.gray))
          .setVisible(ghost > 0);
      } else {
        text.setText("").setVisible(false);
      }
    }
  }

  /** Pencil notes: 3x5 bitmap digits in the nine cell slots. */
  private drawNotes(g: Phaser.GameObjects.Graphics, px: number, py: number, mask: number): void {
    const cell = this.metrics.cell;
    if (cell < 18) return;
    const pad = Math.max(2, Math.round(cell * 0.08));
    const slot = Math.max(4, (cell - pad * 2) / 3);
    const scale = cell >= 42 ? 2 : 1;
    for (let digit = 1; digit <= 9; digit += 1) {
      if (!(mask & (1 << digit))) continue;
      const glyph = NOTE_GLYPHS[digit];
      if (!glyph) continue;
      const slotCol = (digit - 1) % 3;
      const slotRow = Math.floor((digit - 1) / 3);
      stampSprite(
        g,
        glyph,
        { "#": COL.noteInk },
        px + pad + slotCol * slot + slot / 2,
        py + pad + slotRow * slot + slot / 2,
        scale,
      );
    }
  }

  private cornerBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(10, Math.floor(size * 0.28)));
    const x1 = x + size - 1;
    const y1 = y + size - 1;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x1 - len, y, len, t, color);
    pixelRect(g, x1 - t, y, t, len, color);
    pixelRect(g, x, y1 - t, len, t, color);
    pixelRect(g, x, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  /** Cells whose digit repeats in a row, column or box. */
  private conflictSet(): Set<number> {
    const seen = new Map<number, number>();
    const bad = new Set<number>();
    const mark = (key: number, index: number): void => {
      const previous = seen.get(key);
      if (previous === undefined) {
        seen.set(key, index);
        return;
      }
      bad.add(previous);
      bad.add(index);
    };
    for (let index = 0; index < CELLS; index += 1) {
      const value = this.session.grid[index] ?? 0;
      if (value === 0) continue;
      const row = Math.floor(index / 9);
      const col = index % 9;
      const box = Math.floor(row / 3) * 3 + Math.floor(col / 3);
      mark(row * 100 + value, index);
      mark(1000 + col * 100 + value, index);
      mark(2000 + box * 100 + value, index);
    }
    return bad;
  }

  private renderPad(): void {
    const g = this.padGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const session = this.session;
    const counts = new Array<number>(10).fill(0);
    for (const value of session.grid) {
      if (value >= 0 && value <= 9) counts[value] = (counts[value] ?? 0) + 1;
    }
    const selectedEmpty = session.selected >= 0 && (session.grid[session.selected] ?? 0) === 0;
    const selectedMask = selectedEmpty ? candidateMask(session.grid, session.selected) : 0;

    for (let index = 0; index < m.padKeys.length; index += 1) {
      const box = m.padKeys[index];
      const digitText = this.padDigits[index];
      const countText = this.padCounts[index];
      if (!box || !digitText || !countText) continue;
      const digit = index + 1;
      const left = 9 - (counts[digit] ?? 0);
      const impossible = session.notesMode && selectedEmpty && !(selectedMask & (1 << digit));
      const disabled = session.over || left <= 0 || impossible;

      bevelRect(g, box.x, box.y, box.w, box.h, {
        raised: !disabled,
        fill: disabled ? COL.paperShade : COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });

      digitText
        .setText(String(digit))
        .setColor(hex(disabled ? COL.gray : session.notesMode ? COL.title : COL.ink));
      countText.setText(String(Math.max(0, left))).setColor(hex(disabled ? COL.gray : COL.muted));
    }

    for (let index = 0; index < m.utilKeys.length; index += 1) {
      const box = m.utilKeys[index];
      const key = UTIL_KEYS[index];
      if (!box || !key) continue;
      const active = key === "notes" && session.notesMode;
      bevelRect(g, box.x, box.y, box.w, box.h, {
        raised: !active,
        fill: active ? COL.title : COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    this.utilLabels[0]
      ?.setText(session.notesMode ? "NOTES ON" : "NOTES")
      .setColor(hex(session.notesMode ? COL.titleInk : COL.ink));
    this.utilLabels[1]?.setText("ERASE").setColor(hex(COL.ink));
    this.utilLabels[2]
      ?.setText(`HINT ${session.hints}`)
      .setColor(hex(session.hints > 0 ? COL.ink : COL.gray));
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `${level}+` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("mistakes", `${session.mistakes}/${MAX_MISTAKES}`);
    this.shell.setChip("hints", String(session.hints));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("best", session.bestTimeSec > 0 ? formatTime(session.bestTimeSec) : "—");
    this.shell.setChip(
      "status",
      session.over ? (session.solved ? "SOLVED" : "OVER") : session.notesMode ? "NOTES" : "PLAY",
    );

    this.titleMeta?.setText(
      this.metrics.winW < 400
        ? `LV ${level}`
        : level > CAMPAIGN_LEVELS
          ? `LV ${level} · ENDLESS`
          : `LV ${level}/${CAMPAIGN_LEVELS} · ${session.level.givens} GIVENS`,
    );

    const values = [
      `${session.mistakes}/${MAX_MISTAKES}`,
      formatTime(session.timeSec),
      session.bestTimeSec > 0 ? formatTime(session.bestTimeSec) : "—",
    ];
    this.hudValues.forEach((text, index) => {
      const value = values[index];
      if (value === undefined) return;
      text.setText(value);
      text.setColor(hex(index === 0 && session.mistakes > 0 ? COL.bad : COL.ink));
    });

    this.drawHudContent();
    this.refreshStatus();
  }

  private drawHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const well = m.wells[0];
    if (!well || well.w < 120) return;

    // Mistake sockets; used ones stamp in maroon.
    const size = m.hudH >= 40 ? 8 : 6;
    const gap = 2;
    const total = MAX_MISTAKES * size + (MAX_MISTAKES - 1) * gap;
    const x0 = well.x + well.w - 8 - total;
    const y0 = well.y + Math.round((m.hudH - size) / 2);
    for (let index = 0; index < MAX_MISTAKES; index += 1) {
      const x = x0 + index * (size + gap);
      if (index < this.session.mistakes) {
        bevelRect(g, x, y0, size, size, {
          raised: false,
          fill: COL.bad,
          light: COL.badLight,
          dark: MIX.deepMaroon,
          thickness: 1,
        });
      } else {
        wellRect(g, x, y0, size, size, COL.paper, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 1,
        });
      }
    }
  }

  /* --------------------------------- status -------------------------------- */

  private announceLevel(): void {
    const level = this.session.levelIndex;
    if (level > CAMPAIGN_LEVELS) this.showMessage(`Endless ${level} - ${this.session.level.givens} givens`);
    else this.showMessage(`Level ${level}/${CAMPAIGN_LEVELS} - ${this.session.level.givens} givens`);
  }

  private showMessage(text: string, error = false): void {
    this.messageTimer?.remove(false);
    this.messageTimer = null;
    this.statusMessage = text;
    this.statusKind = error ? "bad" : "info";
    if (text) {
      this.messageTimer = this.time.delayedCall(2800, () => {
        this.messageTimer = null;
        this.statusMessage = "";
        this.statusKind = "info";
        this.refreshStatus();
      });
    }
    this.refreshStatus();
  }

  private refreshStatus(): void {
    const text = this.statusMessage || this.defaultStatus();
    const kind: StatusKind = this.statusMessage ? this.statusKind : "info";
    const color = kind === "bad" ? COL.bad : COL.muted;
    this.statusText?.setText(text).setColor(hex(color));
  }

  private defaultStatus(): string {
    if (this.shell.isPaused()) return "PAUSED - P TO RESUME";
    if (this.shell.isDialogOpen()) return "DIALOG OPEN";
    if (this.session.over) {
      return this.session.solved ? "SOLVED - ENTER FOR NEXT LEVEL" : "OUT OF MISTAKES - R TO RETRY";
    }
    if (this.session.notesMode) return "NOTES MODE - TYPE 1-9 TO MARK CANDIDATES";
    if (this.session.selected < 0) return "CLICK A CELL, THEN TYPE 1-9";
    return "ARROWS MOVE - N NOTES - T HINT - BACKSPACE ERASES";
  }

  /* --------------------------------- effects ------------------------------- */

  private startFlash(index: number, kind: "hint" | "wrong"): void {
    this.flashTween?.stop();
    const flash: FlashState = { index, kind, step: 0 };
    this.flashState = flash;
    this.drawFlash();
    this.flashTween = this.tweens.add({
      targets: flash,
      step: 3,
      duration: kind === "hint" ? 640 : 420,
      ease: steppedEase,
      onUpdate: () => {
        if (this.flashState === flash) this.drawFlash();
      },
      onComplete: () => {
        if (this.flashState !== flash) return;
        this.flashState = null;
        this.flashTween = null;
        this.fxGfx?.clear();
        this.renderBoard();
      },
    });
  }

  /** Stepped four-frame flash: dithered coverage drops, the frame stays. */
  private drawFlash(): void {
    const g = this.fxGfx;
    if (!g) return;
    g.clear();
    const flash = this.flashState;
    if (!flash) return;
    const m = this.metrics;
    const x = m.gridX + (flash.index % 9) * m.cell;
    const y = m.gridY + Math.floor(flash.index / 9) * m.cell;
    const wrong = flash.kind === "wrong";
    const color = wrong ? COL.bad : COL.ok;
    const light = wrong ? COL.badLight : COL.okLight;
    const pattern =
      flash.step <= 0
        ? DITHER.check75
        : flash.step === 1
          ? DITHER.check50
          : flash.step === 2
            ? DITHER.check25
            : null;
    if (pattern) ditherFill(g, x + 1, y + 1, m.cell - 2, m.cell - 2, color, light, pattern, 2);
    bevelRect(g, x, y, m.cell, m.cell, {
      raised: true,
      light,
      dark: wrong ? MIX.deepMaroon : MIX.deepGreen,
      thickness: 2,
    });
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    const key = event.key;
    const lower = key.length === 1 ? key.toLowerCase() : key;
    if (target instanceof HTMLElement && target.closest("button") && (key === "Enter" || key === " ")) return;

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
    if (lower === "r" && this.guardInput()) {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (!this.guardInput()) return;

    if (lower === "n" || key === " ") {
      event.preventDefault();
      this.toggleNotes();
      return;
    }
    if (lower === "t") {
      event.preventDefault();
      this.useHint();
      return;
    }
    if (key === "Enter") {
      event.preventDefault();
      if (this.session.over) {
        if (this.session.solved) this.nextLevel();
        else this.restartLevel();
      }
      return;
    }
    if (key === "ArrowUp" || lower === "w") {
      event.preventDefault();
      this.moveCursor("up");
      return;
    }
    if (key === "ArrowDown" || lower === "s") {
      event.preventDefault();
      this.moveCursor("down");
      return;
    }
    if (key === "ArrowLeft" || lower === "a") {
      event.preventDefault();
      this.moveCursor("left");
      return;
    }
    if (key === "ArrowRight" || lower === "d") {
      event.preventDefault();
      this.moveCursor("right");
      return;
    }

    let digit = 0;
    if (key.length === 1 && key >= "1" && key <= "9") digit = Number(key);
    else if (event.code.startsWith("Digit")) digit = Number(event.code.slice(5)) || 0;
    else if (event.code.startsWith("Numpad")) digit = Number(event.code.slice(6)) || 0;
    if (digit >= 1 && digit <= 9) {
      event.preventDefault();
      if (event.shiftKey) this.toggleNote(digit);
      else this.pressDigit(digit);
      return;
    }
    if (key === "Backspace" || key === "Delete" || key === "0") {
      event.preventDefault();
      this.eraseNotes();
    }
  }

  private pressUtility(key: (typeof UTIL_KEYS)[number]): void {
    if (key === "notes") this.toggleNotes();
    else if (key === "erase") this.eraseNotes();
    else this.useHint();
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

  private selectCell(index: number): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.select(index);
    this.render();
  }

  private moveCursor(direction: MoveDirection): void {
    if (!this.guardInput() || this.session.over) return;
    this.session.moveSelection(direction);
    this.render();
  }

  private pressDigit(digit: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.selected < 0) {
      this.showMessage("Select a cell first", true);
      return;
    }
    if (this.session.notesMode) {
      this.toggleNote(digit);
      return;
    }
    const cell = this.session.selected;
    const outcome = this.session.placeDigit(digit);
    if (outcome === "wrong") {
      this.showMessage("Wrong digit - mistake counted", true);
      this.render();
      this.startFlash(cell, "wrong");
      return;
    }
    if (outcome === "locked") {
      this.showMessage("That cell is locked", true);
      return;
    }
    if (outcome === "lost") this.startFlash(cell, "wrong");
    this.render();
  }

  private toggleNote(digit: number): void {
    if (!this.guardInput() || this.session.over) return;
    if (this.session.selected < 0) {
      this.showMessage("Select a cell first", true);
      return;
    }
    if (!this.session.toggleNote(digit)) {
      this.showMessage(`${digit} is not possible here`, true);
      return;
    }
    this.render();
  }

  /* --------------------------------- result -------------------------------- */

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== result.level) return;
      const campaignDone = result.solved && result.level === CAMPAIGN_LEVELS;
      const title = result.solved
        ? campaignDone
          ? "Campaign complete!"
          : result.level > CAMPAIGN_LEVELS
            ? `Endless ${result.level} complete`
            : "Level complete"
        : "Out of mistakes";
      const parts = [`Level ${result.level}`, formatTime(result.timeSec)];
      if (result.cheated) parts.push("assisted run - no record saved");
      else if (result.best) parts.push("new best time");

      this.shell.showDialog("result", {
        title,
        body: `${parts.join(" · ")}.`,
        actions: result.solved
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: campaignDone ? "Start endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
