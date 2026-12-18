/*
 * Phaser view for block-color. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x puzzle window - a silver frame on a dithered teal
 * desktop, a sunken 9x9 board with cell sockets, beveled VGA block slabs,
 * swatch-button tray pieces and HUD wells - and turns pointer, keyboard and
 * touch-pad input into session actions.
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
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { GRID, SHAPE_BY_ID, fitsAt, rotationCount, shapeSize } from "./logic";
import {
  ColorBlockSession,
  goalText,
  levelLabel,
  type PlaceOutcome,
  type WinResult,
} from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("block-color");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;
const SOCKET = MIX.deepGray;
const SOCKET_LIGHT = MIX.inkMuted;
const CURSOR = C.reward;
const HINT = C.accent;
const OK = VGA.lime;
const BAD = VGA.red;

const DESKTOP_KEY = "block-color-desktop";
const HUD_LABELS = ["SCORE", "MOVES", "LINES", "BEST"] as const;
/** Title-bar emblem: a 4x4 checker of block colours. */
const TITLE_ICON: readonly string[] = ["#o#o", "o#o#", "#o#o", "o#o#"];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

interface Point {
  x: number;
  y: number;
}

interface Rect extends Point {
  w: number;
  h: number;
}

interface TraySlot extends Point {
  size: number;
}

/** A block face: base VGA colour plus its light and shade bevel steps. */
interface Skin {
  base: number;
  light: number;
  dark: number;
}

interface ChromeMetrics {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleH: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  hudY: number;
  hudH: number;
  wells: Rect[];
  statusY: number;
  statusH: number;
}

function defaultChrome(): ChromeMetrics {
  return {
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleH: 20,
    innerX: 8,
    innerY: 30,
    innerW: 784,
    innerH: 550,
    hudY: 30,
    hudH: 34,
    wells: [],
    statusY: 580,
    statusH: 18,
  };
}

/* VGA-consistent light/shade pairs for every base colour. */
const SKIN_STEPS: Record<number, { light: number; dark: number }> = {
  [VGA.black]: { light: MIX.inkMuted, dark: VGA.black },
  [VGA.navy]: { light: VGA.blue, dark: MIX.deepNavy },
  [VGA.teal]: { light: VGA.cyan, dark: MIX.deepTeal },
  [VGA.silver]: { light: VGA.white, dark: VGA.gray },
  [VGA.gray]: { light: VGA.silver, dark: MIX.inkMuted },
  [VGA.white]: { light: VGA.white, dark: VGA.silver },
  [VGA.maroon]: { light: VGA.red, dark: MIX.deepMaroon },
  [VGA.red]: { light: VGA.yellow, dark: VGA.maroon },
  [VGA.olive]: { light: VGA.yellow, dark: MIX.deepOlive },
  [VGA.yellow]: { light: VGA.white, dark: VGA.olive },
  [VGA.green]: { light: VGA.lime, dark: MIX.deepGreen },
  [VGA.lime]: { light: VGA.white, dark: VGA.green },
  [VGA.purple]: { light: VGA.magenta, dark: MIX.deepPurple },
  [VGA.magenta]: { light: VGA.white, dark: VGA.purple },
  [VGA.blue]: { light: VGA.cyan, dark: VGA.navy },
  [VGA.cyan]: { light: VGA.white, dark: VGA.teal },
};

function mixToward(color: number, target: number, amount: number): number {
  const channel = (shift: number): number => {
    const from = (color >> shift) & 0xff;
    const to = (target >> shift) & 0xff;
    return Math.round(from + (to - from) * amount) & 0xff;
  };
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

const skinCache = new Map<string, Skin>();

/** Snaps a data colour to the VGA palette and picks its bevel pair. */
function skinFor(color: string | number): Skin {
  const key = String(color);
  const cached = skinCache.get(key);
  if (cached) return cached;
  const base = typeof color === "number" ? color : snapToPalette(color);
  const step = SKIN_STEPS[base];
  const skin: Skin = step
    ? { base, light: step.light, dark: step.dark }
    : {
        base,
        light: snapToPalette(mixToward(base, VGA.white, 0.6)),
        dark: snapToPalette(mixToward(base, VGA.black, 0.6)),
      };
  skinCache.set(key, skin);
  return skin;
}

/* A tray piece that cannot be placed anywhere reads as a grey stamp. */
const DEAD_SKIN: Skin = { base: VGA.gray, light: VGA.silver, dark: MIX.inkMuted };

function inside(rect: Rect, point: Point): boolean {
  return (
    point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.w && point.y <= rect.y + rect.h
  );
}

export interface ColorBlockSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for block-color. */
export class ColorBlockScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ColorBlockSceneHooks;
  private readonly session: ColorBlockSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private gridGraphics: Phaser.GameObjects.Graphics | null = null;
  private blockGraphics: Phaser.GameObjects.Graphics | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private trayGraphics: Phaser.GameObjects.Graphics | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private toastMessage = "";
  private toastY = 0;

  private chrome: ChromeMetrics = defaultChrome();
  private boardLeft = 0;
  private boardTop = 0;
  private boardCell = 40;
  private trayLeft = 0;
  private trayTop = 0;
  private trayWidth = 0;
  private trayHeight = 0;
  private wide = false;
  private traySlots: TraySlot[] = [];
  private rotateRect: Rect = { x: 0, y: 0, w: 0, h: 0 };

  private cursor: Point = { x: 4, y: 4 };
  private selected = -1;

  constructor(shell: GameShell, hooks: ColorBlockSceneHooks) {
    super("block-color");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ColorBlockSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.gridGraphics = this.add.graphics().setDepth(0);
    this.blockGraphics = this.add.graphics().setDepth(1);
    this.overlayGraphics = this.add.graphics().setDepth(2);
    this.trayGraphics = this.add.graphics().setDepth(3);
    this.trayLayer = this.add.container(0, 0).setDepth(4);
    this.fxLayer = this.add.container(0, 0).setDepth(10);

    this.titleText = this.add
      .text(0, 0, "BLOCK COLOR.EXE", pixelTextStyle(12, hex(C.text), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(C.text)))
      .setOrigin(1, 0.5);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MUTED), { bold: true }))
      .setOrigin(0, 0.5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(MUTED), { bold: true }))
          .setOrigin(0, 0),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "0", pixelTextStyle(24, hex(INK), { family: "display" }))
          .setOrigin(0, 0),
      );
    }

    this.toastBox = this.add.graphics().setDepth(29);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(30)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });

    // Never update the HUD from the session constructor; the scene owns the
    // shell only after construction, so the first update happens here.
    this.updateHud();
  }

  update(): void {
    const dpad: Array<[string, number, number]> = [
      ["up", 0, -1],
      ["down", 0, 1],
      ["left", -1, 0],
      ["right", 1, 0],
    ];
    for (const [control, dx, dy] of dpad) {
      if (this.shell.consumePress(0, control)) this.moveCursor(dx, dy);
    }
    if (this.shell.consumePress(0, "place")) this.padPlace();
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected(1);
    if (this.shell.consumePress(0, "piece")) this.cycleSelection();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.selected = -1;
    this.cursor = { x: 4, y: 4 };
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

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  rotateSelected(dir: 1 | -1): void {
    if (this.isFrozen() || this.selected < 0) return;
    if (!this.session.rotate(this.selected, dir)) {
      this.toast("This piece has no other rotation");
      return;
    }
    this.renderAll();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const move = this.session.hintMove();
    if (!move) return;
    this.selected = move.slot;
    this.cursor = { x: move.x, y: move.y };
    this.toast("Hint: piece and spot highlighted");
    this.renderAll();
  }

  get easyPieces(): boolean {
    return this.session.easy;
  }

  cheatWipe(): void {
    if (this.isFrozen()) return;
    const outcome = this.session.cheat("wipe");
    this.renderAll();
    this.updateHud();
    if (outcome) this.playFx(outcome);
  }

  cheatScore(): void {
    if (this.isFrozen()) return;
    this.session.cheat("score");
    this.renderAll();
    this.updateHud();
  }

  cheatReroll(): void {
    if (this.isFrozen()) return;
    this.selected = -1;
    this.session.cheat("reroll");
    this.renderAll();
    this.updateHud();
  }

  cheatEasy(): void {
    if (this.isFrozen()) return;
    this.session.cheat("easy");
    this.toast(this.session.easy ? "Easy pieces on" : "Easy pieces off");
    this.renderAll();
    this.updateHud();
  }

  cheatBest(): void {
    if (this.isFrozen()) return;
    const outcome = this.session.cheat("best");
    this.selected = -1;
    this.renderAll();
    this.updateHud();
    if (outcome) this.playFx(outcome);
    else this.toast("No move available");
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.phase !== "playing";
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(pointer));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.handlePointerMove(pointer));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.repeat) {
      const repeatable = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyW", "KeyA", "KeyS", "KeyD"];
      if (!repeatable.includes(event.code)) return;
    }
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        event.preventDefault();
        this.moveCursor(-1, 0);
        return;
      case "ArrowRight":
      case "KeyD":
        event.preventDefault();
        this.moveCursor(1, 0);
        return;
      case "ArrowUp":
      case "KeyW":
        event.preventDefault();
        this.moveCursor(0, -1);
        return;
      case "ArrowDown":
      case "KeyS":
        event.preventDefault();
        this.moveCursor(0, 1);
        return;
      case "Digit1":
      case "Digit2":
      case "Digit3":
        event.preventDefault();
        this.selectSlot(Number(event.code.slice(-1)) - 1);
        return;
      case "Enter":
      case "Space":
        event.preventDefault();
        this.padPlace();
        return;
      case "KeyX":
        event.preventDefault();
        this.rotateSelected(1);
        return;
      case "KeyZ":
        event.preventDefault();
        this.rotateSelected(-1);
        return;
      case "KeyI":
        event.preventDefault();
        this.hint();
        return;
      case "KeyR":
        event.preventDefault();
        if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
        this.restartLevel();
        return;
      case "KeyN":
        event.preventDefault();
        if (this.session.phase === "won") this.nextLevel();
        return;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      default:
        return;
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    this.desktop?.setPosition(0, 0).setSize(width, height);

    const margin = Math.max(4, Math.min(10, Math.round(Math.min(width, height) * 0.02)));
    const wide = width >= 620 && width > height * 1.02;
    this.wide = wide;

    const winX = margin;
    const winY = margin;
    const winW = Math.max(40, width - margin * 2);
    const winH = Math.max(40, height - margin * 2);
    const titleH = winH >= 180 ? 20 : 0;
    const statusH = winH >= 240 ? 18 : 0;
    const hudH = winH >= 200 ? (winH >= 380 ? 44 : 28) : 0;
    const gap = winW >= 320 ? 6 : 4;
    const frame = 4;

    const innerX = winX + frame;
    const innerY = winY + titleH + (titleH > 0 ? gap : frame);
    const innerW = Math.max(20, winW - frame * 2);
    const innerH = Math.max(
      40,
      winH - (innerY - winY) - frame - (statusH > 0 ? statusH + gap : 0),
    );
    const statusY = winY + winH - frame - statusH;

    const hudY = innerY;
    const contentY = innerY + (hudH > 0 ? hudH + gap : 0);
    const contentH = Math.max(48, innerH - (hudH > 0 ? hudH + gap : 0) - 4);

    const wells: Rect[] = [];
    if (hudH > 0) {
      const wellCount = innerW >= 440 ? 4 : 3;
      const wellGap = 4;
      const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
      for (let index = 0; index < wellCount; index += 1) {
        wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
      }
    }

    if (wide) {
      const trayW = Math.max(132, Math.min(232, Math.round(innerW * 0.27)));
      const boardAreaW = Math.max(80, innerW - trayW - gap);
      const boardAreaH = contentH;
      const size = Math.min(boardAreaW - 12, boardAreaH - 12, 620);
      this.boardCell = Math.max(8, Math.floor(Math.max(72, size) / GRID));
      const gridSize = this.boardCell * GRID;
      this.boardLeft = Math.round(innerX + (boardAreaW - gridSize) / 2);
      this.boardTop = Math.round(contentY + (boardAreaH - gridSize) / 2);
      this.trayLeft = innerX + innerW - trayW;
      this.trayTop = contentY;
      this.trayWidth = trayW;
      this.trayHeight = contentH;
    } else {
      const trayH = Math.max(76, Math.min(144, Math.round(contentH * 0.24)));
      const boardAreaH = Math.max(60, contentH - trayH - gap);
      const size = Math.min(innerW - 12, boardAreaH - 12, 560);
      this.boardCell = Math.max(8, Math.floor(Math.max(72, size) / GRID));
      const gridSize = this.boardCell * GRID;
      this.boardLeft = Math.round(innerX + (innerW - gridSize) / 2);
      this.boardTop = Math.round(contentY + (boardAreaH - gridSize) / 2);
      this.trayLeft = innerX;
      this.trayTop = contentY + boardAreaH + gap;
      this.trayWidth = innerW;
      this.trayHeight = Math.max(56, contentH - boardAreaH - gap);
    }

    this.chrome = {
      winX,
      winY,
      winW,
      winH,
      titleH,
      innerX,
      innerY,
      innerW,
      innerH,
      hudY,
      hudH,
      wells,
      statusY,
      statusH,
    };

    this.titleText
      ?.setVisible(titleH > 0)
      .setPosition(winX + 20, winY + 4 + Math.floor(titleH / 2));
    this.titleMeta
      ?.setVisible(titleH > 0 && winW >= 260)
      .setPosition(winX + winW - 12, winY + 4 + Math.floor(titleH / 2));
    this.statusText
      ?.setVisible(statusH > 0)
      .setPosition(innerX + 6, statusY + Math.floor(statusH / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well) && hudH >= 40);
      if (well) text.setPosition(well.x + 5, well.y + 5);
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 5, well.y + (hudH >= 40 ? 17 : 6));
    });

    this.layoutTray();
    this.drawChrome();
    this.renderAll();
    this.positionToast();
  }

  private layoutTray(): void {
    const gap = 8;
    const buttonSize = 44;
    this.traySlots = [];

    if (this.wide) {
      const caption = 18;
      const avail = this.trayHeight - caption - 12 - buttonSize - gap * 2;
      const size = Math.max(36, Math.min(84, Math.floor((avail - gap * 2) / 3)));
      const total = size * 3 + gap * 2 + gap + buttonSize;
      const startY = this.trayTop + caption + Math.max(0, Math.floor((this.trayHeight - caption - total) / 2));
      for (let index = 0; index < 3; index += 1) {
        this.traySlots.push({
          x: this.trayLeft + Math.floor((this.trayWidth - size) / 2),
          y: startY + index * (size + gap),
          size,
        });
      }
      const last = this.traySlots[2];
      this.rotateRect = {
        x: this.trayLeft + Math.floor((this.trayWidth - buttonSize) / 2),
        y: (last ? last.y + last.size : startY) + gap,
        w: buttonSize,
        h: buttonSize,
      };
      return;
    }

    const size = Math.max(36, Math.min(72, Math.floor((this.trayWidth - buttonSize - gap * 4) / 3)));
    const total = size * 3 + gap * 2 + gap + buttonSize;
    const startX = this.trayLeft + Math.floor((this.trayWidth - total) / 2);
    const rowY = this.trayTop + Math.floor((this.trayHeight - size) / 2);
    for (let index = 0; index < 3; index += 1) {
      this.traySlots.push({ x: startX + index * (size + gap), y: rowY, size });
    }
    this.rotateRect = {
      x: startX + size * 3 + gap * 3,
      y: rowY + Math.floor((size - buttonSize) / 2),
      w: buttonSize,
      h: buttonSize,
    };
  }

  /* ------------------------------- chrome ----------------------------------- */

  private drawChrome(): void {
    const g = this.gridGraphics;
    if (!g) return;
    const m = this.chrome;
    g.clear();

    // Silver application window with a hard offset shadow.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with a stamped block emblem and a groove underneath.
    if (m.titleH > 0) {
      pixelRect(g, m.winX + 4, m.winY + 4, m.winW - 8, m.titleH, TITLE);
      pixelRect(g, m.winX + 4, m.winY + 3 + m.titleH, m.winW - 8, 1, TITLE_DEEP);
      pixelRect(g, m.winX + 4, m.winY + 4 + m.titleH, m.winW - 8, 1, CHROME_DARK);
      pixelRect(g, m.winX + 4, m.winY + 5 + m.titleH, m.winW - 8, 1, CHROME_LIGHT);
      stampSprite(
        g,
        TITLE_ICON,
        { "#": VGA.yellow, o: VGA.cyan },
        m.winX + 11,
        m.winY + 4 + Math.floor(m.titleH / 2),
        2,
      );
    }

    // HUD wells: score, moves, lines (and best when there is room).
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Board: raised silver frame around a sunken black well.
    const grid = this.boardCell * GRID;
    bevelRect(g, this.boardLeft - 6, this.boardTop - 6, grid + 12, grid + 12, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, this.boardLeft - 2, this.boardTop - 2, grid + 4, grid + 4, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Cell sockets press into the well.
    const t = this.boardCell >= 18 ? 2 : 1;
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        bevelRect(
          g,
          this.boardLeft + x * this.boardCell + 1,
          this.boardTop + y * this.boardCell + 1,
          this.boardCell - 2,
          this.boardCell - 2,
          { raised: false, fill: SOCKET, light: SOCKET_LIGHT, dark: WELL, thickness: t },
        );
      }
    }

    // 3x3 major seams: a dark groove with a light lip.
    for (let index = 3; index < GRID; index += 3) {
      const sx = this.boardLeft + index * this.boardCell;
      pixelRect(g, sx - 1, this.boardTop, 2, grid, VGA.black);
      pixelRect(g, sx + 1, this.boardTop, 1, grid, SOCKET_LIGHT);
      const sy = this.boardTop + index * this.boardCell;
      pixelRect(g, this.boardLeft, sy - 1, grid, 2, VGA.black);
      pixelRect(g, this.boardLeft, sy + 1, grid, 1, SOCKET_LIGHT);
    }

    // Tray panel: raised silver plate with a light dither weave.
    bevelRect(g, this.trayLeft - 4, this.trayTop - 4, this.trayWidth + 8, this.trayHeight + 8, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    ditherFill(
      g,
      this.trayLeft - 2,
      this.trayTop - 2,
      this.trayWidth + 4,
      this.trayHeight + 4,
      CHROME,
      MIX.silverLight,
      DITHER.check25,
      6,
    );

    // Status line under the board.
    if (m.statusH > 0) {
      wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.renderBoard();
    this.renderTray();
    this.renderOverlay();
  }

  private drawSlab(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: string,
    dead = false,
  ): void {
    const skin = dead ? DEAD_SKIN : skinFor(color);
    const s = Math.max(2, Math.round(size));
    const px = Math.round(x);
    const py = Math.round(y);
    g.fillStyle(skin.base, 1);
    g.fillRect(px, py, s, s);
    const t = s >= 18 ? 2 : 1;
    g.fillStyle(skin.light, 1);
    g.fillRect(px, py, s, t);
    g.fillRect(px, py, t, s);
    g.fillStyle(skin.dark, 1);
    g.fillRect(px, py + s - t, s, t);
    g.fillRect(px + s - t, py, t, s);
    if (s >= 12) {
      g.fillStyle(skin.light, 1);
      g.fillRect(px + t, py + t, 1, 1);
    }
  }

  private drawBracket(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    t = 2,
  ): void {
    const len = Math.max(4, Math.min(9, Math.floor(Math.min(w, h) / 3)));
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + w - len, y, len, t, color);
    pixelRect(g, x + w - t, y, t, len, color);
    pixelRect(g, x, y + h - t, len, t, color);
    pixelRect(g, x, y + h - len, t, len, color);
    pixelRect(g, x + w - len, y + h - t, len, t, color);
    pixelRect(g, x + w - t, y + h - len, t, len, color);
  }

  private renderBoard(): void {
    const g = this.blockGraphics;
    if (!g) return;
    g.clear();
    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const color = this.session.board[y * GRID + x];
        if (!color) continue;
        this.drawSlab(
          g,
          this.boardLeft + x * this.boardCell + 1,
          this.boardTop + y * this.boardCell + 1,
          this.boardCell - 2,
          color,
        );
      }
    }
  }

  private renderTray(): void {
    this.trayLayer?.removeAll(true);
    const g = this.trayGraphics;
    const layer = this.trayLayer;
    if (!g || !layer) return;
    g.clear();

    if (this.wide) {
      const caption = this.add
        .text(this.trayLeft + 2, this.trayTop + 2, "PIECES", pixelTextStyle(12, hex(MUTED), { bold: true }))
        .setDepth(5);
      layer.add(caption);
    }

    this.session.tray.forEach((id, slot) => {
      const geometry = this.traySlots[slot];
      if (!geometry) return;
      const shape = id ? SHAPE_BY_ID[id] : undefined;
      const selected = this.selected === slot;
      const dead = Boolean(id) && !this.session.fitsAnywhereRotated(slot);

      // Raised swatch button; the selected one presses in.
      bevelRect(g, geometry.x, geometry.y, geometry.size, geometry.size, {
        raised: !selected,
        fill: selected ? MIX.silverLight : CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      wellRect(g, geometry.x + 4, geometry.y + 4, geometry.size - 8, geometry.size - 8, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });

      // Slot key tag in the corner.
      pixelRect(g, geometry.x + 3, geometry.y + 3, 14, 14, TITLE);
      const key = this.add
        .text(geometry.x + 10, geometry.y + 10, String(slot + 1), pixelTextStyle(12, hex(PAPER), { bold: true }))
        .setOrigin(0.5)
        .setDepth(5);
      layer.add(key);

      if (!shape) {
        pixelRect(
          g,
          geometry.x + Math.floor(geometry.size / 2) - 5,
          geometry.y + Math.floor(geometry.size / 2) - 1,
          10,
          2,
          MUTED,
        );
        return;
      }

      // Cell count reads like a palette key.
      const count = this.add
        .text(
          geometry.x + geometry.size - 3,
          geometry.y + 3,
          String(shape.cells.length),
          pixelTextStyle(12, hex(MUTED), { bold: true }),
        )
        .setOrigin(1, 0)
        .setDepth(5);
      layer.add(count);

      const { cols, rows } = shapeSize(shape.cells);
      const cell = Math.max(3, Math.min(14, Math.floor((geometry.size - 24) / Math.max(cols, rows, 1))));
      const originX = geometry.x + Math.round((geometry.size - cols * cell) / 2);
      const originY = geometry.y + Math.round((geometry.size - rows * cell) / 2) - (selected ? 2 : 0);
      for (const [cx, cy] of shape.cells) {
        this.drawSlab(g, originX + cx * cell + 1, originY + cy * cell + 1, cell - 1, shape.color, dead);
      }

      if (dead) {
        pixelRect(g, geometry.x + geometry.size - 12, geometry.y + geometry.size - 12, 8, 2, VGA.maroon);
        pixelRect(g, geometry.x + geometry.size - 9, geometry.y + geometry.size - 15, 2, 8, VGA.maroon);
      }

      if (selected) {
        this.drawBracket(g, geometry.x + 1, geometry.y - 1, geometry.size - 2, geometry.size - 2, CURSOR);
      } else if (this.session.hint?.slot === slot) {
        this.drawBracket(g, geometry.x + 1, geometry.y + 1, geometry.size - 2, geometry.size - 2, HINT);
      }
    });

    // Turn button: raised when the selected piece has another rotation.
    const selectedId = this.selected >= 0 ? this.session.tray[this.selected] : null;
    const canRotate = selectedId ? rotationCount(selectedId) > 1 : false;
    const button = this.rotateRect;
    bevelRect(g, button.x, button.y, button.w, button.h, {
      raised: canRotate,
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const turn = this.add
      .text(
        button.x + button.w / 2,
        button.y + button.h / 2,
        "TURN",
        pixelTextStyle(12, hex(canRotate ? INK : MUTED), { bold: true }),
      )
      .setOrigin(0.5)
      .setDepth(5);
    layer.add(turn);
  }

  private renderOverlay(): void {
    const g = this.overlayGraphics;
    if (!g) return;
    g.clear();
    if (this.isFrozen()) return;

    const cell = this.boardCell;

    // Ghost of the selected piece at the cursor: dithered, never translucent.
    const selectedId = this.selected >= 0 ? this.session.tray[this.selected] : null;
    const selectedShape = selectedId ? SHAPE_BY_ID[selectedId] : undefined;
    if (selectedShape) {
      const fits = fitsAt(this.session.board, selectedShape.cells, this.cursor.x, this.cursor.y);
      const skin = skinFor(selectedShape.color);
      for (const [cx, cy] of selectedShape.cells) {
        const x = this.cursor.x + cx;
        const y = this.cursor.y + cy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        const px = this.boardLeft + x * cell + 2;
        const py = this.boardTop + y * cell + 2;
        ditherFill(
          g,
          px,
          py,
          cell - 4,
          cell - 4,
          SOCKET,
          fits ? skin.base : BAD,
          DITHER.check50,
          2,
        );
        bevelRect(g, px, py, cell - 4, cell - 4, {
          raised: true,
          light: fits ? OK : BAD,
          dark: fits ? skin.dark : MIX.deepMaroon,
          thickness: 1,
        });
      }
    }

    // Hint: cyan corner ticks on the suggested cells.
    const hint = this.session.hint;
    const hintShape = hint ? SHAPE_BY_ID[hint.shapeId] : undefined;
    if (hint && hintShape) {
      for (const [cx, cy] of hintShape.cells) {
        const x = hint.x + cx;
        const y = hint.y + cy;
        if (x < 0 || y < 0 || x >= GRID || y >= GRID) continue;
        this.drawBracket(
          g,
          this.boardLeft + x * cell + 2,
          this.boardTop + y * cell + 2,
          cell - 4,
          cell - 4,
          HINT,
        );
      }
    }

    // Cursor: yellow corner bracket on the active cell.
    this.drawBracket(
      g,
      this.boardLeft + this.cursor.x * cell + 1,
      this.boardTop + this.cursor.y * cell + 1,
      cell - 2,
      cell - 2,
      CURSOR,
    );
  }

  /* ---------------------------------- input ---------------------------------- */

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const point: Point = { x: pointer.x, y: pointer.y };

    if (inside(this.rotateRect, point)) {
      this.rotateSelected(1);
      return;
    }
    for (let slot = 0; slot < this.traySlots.length; slot += 1) {
      const geometry = this.traySlots[slot];
      if (!geometry) continue;
      if (inside({ x: geometry.x, y: geometry.y, w: geometry.size, h: geometry.size }, point)) {
        this.selectSlot(slot);
        return;
      }
    }
    const cell = this.cellAt(point);
    if (!cell) return;
    this.cursor = cell;
    if (this.selected >= 0) this.tryPlace();
    else this.renderOverlay();
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    const cell = this.cellAt({ x: pointer.x, y: pointer.y });
    if (!cell) return;
    if (cell.x === this.cursor.x && cell.y === this.cursor.y) return;
    this.cursor = cell;
    this.renderOverlay();
  }

  private cellAt(point: Point): Point | null {
    const x = Math.floor((point.x - this.boardLeft) / this.boardCell);
    const y = Math.floor((point.y - this.boardTop) / this.boardCell);
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return null;
    return { x, y };
  }

  private selectSlot(slot: number): void {
    const id = this.session.tray[slot];
    if (!id) return;
    if (!this.session.fitsAnywhereRotated(slot)) {
      this.toast("This piece does not fit - clear space first");
      return;
    }
    this.selected = this.selected === slot ? -1 : slot;
    this.renderTray();
    this.renderOverlay();
  }

  private cycleSelection(): void {
    for (let step = 1; step <= 3; step += 1) {
      const slot = (this.selected + step + 3) % 3;
      if (this.session.tray[slot]) {
        this.selected = slot;
        this.renderTray();
        this.renderOverlay();
        return;
      }
    }
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.isFrozen()) return;
    this.cursor = {
      x: Math.max(0, Math.min(GRID - 1, this.cursor.x + dx)),
      y: Math.max(0, Math.min(GRID - 1, this.cursor.y + dy)),
    };
    this.renderOverlay();
  }

  private padPlace(): void {
    if (this.isFrozen()) return;
    if (this.selected < 0) {
      this.cycleSelection();
      if (this.selected < 0) return;
      this.renderOverlay();
      return;
    }
    this.tryPlace();
  }

  private tryPlace(): void {
    if (this.isFrozen() || this.selected < 0) return;
    const outcome = this.session.place(this.selected, this.cursor.x, this.cursor.y);
    if (!outcome) {
      this.toast("Does not fit here");
      return;
    }
    this.selected = -1;
    this.renderAll();
    this.updateHud();
    this.playFx(outcome);
  }

  private playFx(outcome: PlaceOutcome): void {
    if (!this.fxLayer) return;
    const size = Math.max(4, this.boardCell - 4);
    for (const cell of outcome.placed) {
      const rect = this.add
        .rectangle(
          this.boardLeft + (cell.x + 0.5) * this.boardCell,
          this.boardTop + (cell.y + 0.5) * this.boardCell,
          size,
          size,
          skinFor(cell.color).light,
          1,
        )
        .setDepth(10);
      this.fxLayer.add(rect);
      this.tweens.add({
        targets: rect,
        alpha: 0,
        scale: 0.5,
        duration: 220,
        ease: steppedEase,
        onComplete: () => rect.destroy(),
      });
    }
    // Cleared lines blink in stepped white, then vanish.
    for (const cell of outcome.cleared) {
      const rect = this.add
        .rectangle(
          this.boardLeft + (cell.x + 0.5) * this.boardCell,
          this.boardTop + (cell.y + 0.5) * this.boardCell,
          size,
          size,
          VGA.white,
          1,
        )
        .setDepth(11);
      this.fxLayer.add(rect);
      const flash = { step: 0 };
      this.tweens.add({
        targets: flash,
        step: 4,
        duration: 420,
        ease: steppedEase,
        onUpdate: () => rect.setVisible(flash.step % 2 === 0),
        onComplete: () => rect.destroy(),
      });
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("lines", String(session.lines));
    this.shell.setChip("goal", goalText(session.level));
    this.shell.setChip("pieces", String(session.trayCount));
    this.shell.setChip("moves", String(session.moves));

    this.hudValues[0]?.setText(String(session.score));
    this.hudValues[1]?.setText(String(session.moves));
    this.hudValues[2]?.setText(String(session.lines));
    this.hudValues[3]?.setText(String(session.bestScore));
    this.titleMeta?.setText(`LV ${levelLabel(session.levelIndex)}`);
    this.statusText?.setText(`GOAL ${goalText(session.level)}`);
  }

  /* --------------------------------- toast ----------------------------------- */

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastMessage = message;
    if (!message) {
      this.hideToast();
      return;
    }
    this.toastText?.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(1800, () => {
      this.toastTimer = null;
      this.hideToast();
    });
  }

  private hideToast(): void {
    this.toastMessage = "";
    this.toastText?.setVisible(false);
    this.toastBox?.clear();
  }

  private positionToast(): void {
    const text = this.toastText;
    if (!text) return;
    text.setPosition(Math.round(this.scale.width / 2), this.toastY + 11);
    if (!this.toastMessage) return;

    const box = this.toastBox;
    if (!box) return;
    const width = Math.min(this.scale.width - 16, Math.max(96, this.toastMessage.length * 7 + 24));
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = this.toastY;
    box.clear();
    hardShadow(box, x, y, width, 22, 2);
    bevelRect(box, x, y, width, 22, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(360, () => {
      if (this.session.phase === "playing" || this.session.levelIndex !== level) return;
      const title = result.won ? (result.best ? "New best!" : "Level complete!") : "Level failed";
      const goal = goalText(this.session.level);
      const body =
        `Score ${result.score} \u00b7 ${result.lines} lines \u00b7 ${result.moves} moves` +
        (result.hintsUsed > 0 ? ` \u00b7 ${result.hintsUsed} hints` : "") +
        (result.cheated ? " \u00b7 cheats used" : "") +
        `. Goal: ${goal}.` +
        (result.won && level === CAMPAIGN_LEVELS ? " Campaign complete - endless continues at 101." : "");
      this.shell.showDialog("result", {
        title,
        body,
        outcome: result.won ? "win" : "lose",
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
