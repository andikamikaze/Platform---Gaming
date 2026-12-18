/*
 * Phaser view for tap-match. Rules, scoring and campaign progress live in
 * logic.ts/session.ts/levels.ts; this file draws the OS 9x match table - a
 * silver window on a dithered teal desktop, a navy board well, ivory beveled
 * tiles with chunky VGA icons, navy selection brackets, stepped shard pops and
 * sunken HUD wells - and wires pointer, keyboard and touch-pad input into the
 * session.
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
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { GROUP_MIN, SIZE, type Tile } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TapMatchSession, type MatchResult } from "./session";

const C = cartridge("tap-match");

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
  board: VGA.navy,
  boardDeep: MIX.deepNavy,
  ivory: MIX.silverLight,
  reward: C.reward,
  ok: VGA.green,
} as const;

const DESKTOP_KEY = "tap-match-desktop";
const TITLE_H = 22;
const WELL_LABELS = ["SCORE", "MOVES", "TURN", "TARGET"] as const;
const HINT_MS = 2200;

interface TileSkin {
  main: number;
  light: number;
  dark: number;
}

const FALLBACK_SKIN: TileSkin = { main: VGA.gray, light: VGA.silver, dark: MIX.inkMuted };

/** Five block hues in the VGA family: red, blue, green, amber, purple. */
const TILE_SKINS: readonly TileSkin[] = [
  { main: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  { main: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  { main: VGA.green, light: VGA.lime, dark: MIX.deepGreen },
  { main: VGA.yellow, light: VGA.white, dark: VGA.olive },
  { main: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
];

/**
 * 10x10 chunky icons, one per block hue. "M" is the hue, "L" its highlight and
 * "D" the shade, so the same shape reads at every colour.
 */
const ICONS: readonly (readonly string[])[] = [
  [
    "....MM....",
    "...MLMM...",
    "..MLLLMM..",
    ".MLLLLLMM.",
    "MLLLLLLLMM",
    "MLLLLLLLMM",
    ".MLLLLLMM.",
    "..MLLLMM..",
    "...MLMM...",
    "....MM....",
  ],
  [
    "MMMMMMMMMM",
    "MLLLLLLLLM",
    "MLMMMMMMLM",
    "MLM....MLM",
    "MLM....MLM",
    "MLM....MLM",
    "MLM....MLM",
    "MLMMMMMMLM",
    "MLLLLLLLLM",
    "MMMMMMMMMM",
  ],
  [
    "....MM....",
    "....MM....",
    "...MMMM...",
    "...MLLM...",
    "..MMLLMM..",
    "..MMLLMM..",
    ".MMLLLLMM.",
    ".MMLLLLMM.",
    "MMLLLLLLMM",
    "MMMMMMMMMM",
  ],
  [
    "...MMMM...",
    "...MMMM...",
    "...MMMM...",
    "MMMMMMMMMM",
    "MLLLLLLLLM",
    "MLLLLLLLLM",
    "MMMMMMMMMM",
    "...MMMM...",
    "...MMMM...",
    "...MMMM...",
  ],
  [
    "..MMMMMM..",
    ".MMLLLLMM.",
    "MMLLLLLLMM",
    "MMLLLLLLMM",
    "MMLLLLLLMM",
    "MMLLLLLLMM",
    "MMLLLLLLMM",
    "MMLLLLLLMM",
    ".MMLLLLMM.",
    "..MMMMMM..",
  ],
];

function skinFor(k: number): TileSkin {
  return TILE_SKINS[k % TILE_SKINS.length] ?? FALLBACK_SKIN;
}

function iconFor(k: number): readonly string[] {
  return ICONS[k % ICONS.length] ?? [];
}

function iconPalette(skin: TileSkin): Record<string, number> {
  return { M: skin.main, L: skin.light, D: skin.dark };
}

/** 8x8 title-bar mark: a mini board with two lit blocks. */
const TITLE_ICON = [
  "WWWWWWWW",
  "WNNNNNNW",
  "WNYYNNNW",
  "WNYYNNNW",
  "WNNNNCCW",
  "WNNNNCCW",
  "WNNNNNNW",
  "WWWWWWWW",
] as const;
const TITLE_ICON_PALETTE = { W: VGA.white, N: VGA.navy, Y: VGA.yellow, C: VGA.cyan };

/** Four-frame stepped ease; no curves in the OS 9x motion vocabulary. */
function steppedEase(t: number): number {
  return Math.floor(t * 4) / 4;
}

export interface TapMatchSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface TileNode {
  id: number;
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  k: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface CellPoint {
  r: number;
  c: number;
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

/** Phaser view for tap-match; all rules live in logic.ts/session.ts. */
export class TapMatchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: TapMatchSceneCallbacks;
  private readonly session: TapMatchSession;
  private readonly tileNodes = new Map<number, TileNode>();
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private cover: Phaser.GameObjects.Graphics | null = null;
  private hudChrome: Phaser.GameObjects.Graphics | null = null;
  private cursorRect: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private board: BoardMetrics = { left: 0, top: 0, cell: 48 };
  private cursor: CellPoint = { r: 3, c: 3 };
  private showCursor = false;
  private hoverId: number | null = null;
  private hintNodes: TileNode[] = [];
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private statusHold: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: TapMatchSceneCallbacks = {}) {
    super("tap-match");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new TapMatchSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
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
    this.chrome = this.add.graphics().setDepth(0);
    this.boardBg = this.add.graphics().setDepth(1);
    this.cover = this.add.graphics().setDepth(3);
    this.hudChrome = this.add.graphics().setDepth(4);
    this.cursorRect = this.add.graphics().setDepth(5);

    this.titleText = this.add
      .text(0, 0, "TAP MATCH.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(8);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(8);

    for (const label of WELL_LABELS) {
      this.wellLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(8)
          .setVisible(false),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(8)
          .setVisible(false),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(8);

    this.layout();
    this.syncBoard(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.statusHold?.remove(false);
      this.statusHold = null;
    });
  }

  update(): void {
    this.pollPad();
    this.updateBot();
  }

  setPaused(paused: boolean): void {
    this.cancelBot();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetBoard();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.newGame();
    this.resetBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetBoard();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetBoard();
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

  addPointsCheat(): void {
    this.session.addPoints();
    this.refreshAfterAction();
  }

  addMovesCheat(): void {
    this.session.addMoves();
    this.refreshAfterAction();
  }

  shuffleCheat(): void {
    this.session.shuffleCheat();
    this.refreshAfterAction();
  }

  paintCheat(): void {
    this.session.paintCheat();
    this.refreshAfterAction();
  }

  skipBotCheat(): void {
    if (this.session.skipBotCheat()) this.refreshAfterAction();
  }

  winCheat(): void {
    this.session.winCheat();
    this.refreshAfterAction();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const group = this.session.hintGroup();
    if (group.length === 0) return;
    this.clearHint();
    for (const [r, c] of group) {
      const tile = this.session.board[r]?.[c];
      if (!tile) continue;
      const node = this.tileNodes.get(tile.id);
      if (!node) continue;
      node.ring.setVisible(true);
      this.hintNodes.push(node);
      this.tweens.add({
        targets: node.ring,
        alpha: 0.25,
        duration: 260,
        yoyo: true,
        repeat: 3,
        ease: steppedEase,
      });
    }
    this.flashStatus("HINT: BIGGEST GROUP", "info");
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.clearHint();
    });
  }

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused() || this.session.phase !== "playing";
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
    if (event.code === "Enter" || event.code === "Space") {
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
      if (!this.shell.isDialogOpen() && !this.shell.isPaused() && this.session.phase === "playing") {
        this.showCursor = true;
        this.tapCell(this.cursor.r, this.cursor.c);
        event.preventDefault();
      }
      return;
    }
    if (this.isFrozen()) return;

    if (event.code === "ArrowUp" || event.code === "KeyW") this.moveCursor(-1, 0);
    else if (event.code === "ArrowDown" || event.code === "KeyS") this.moveCursor(1, 0);
    else if (event.code === "ArrowLeft" || event.code === "KeyA") this.moveCursor(0, -1);
    else if (event.code === "ArrowRight" || event.code === "KeyD") this.moveCursor(0, 1);
    else if (event.code === "KeyK") this.hint();
    else return;
    event.preventDefault();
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

  private pollPad(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      tap: this.shell.consumePress(0, "tap"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.tap) {
      this.showCursor = true;
      this.tapCell(this.cursor.r, this.cursor.c);
    }
    if (pressed.hint) this.hint();
  }

  private moveCursor(dr: number, dc: number): void {
    this.showCursor = true;
    this.cursor = {
      r: Phaser.Math.Clamp(this.cursor.r + dr, 0, SIZE - 1),
      c: Phaser.Math.Clamp(this.cursor.c + dc, 0, SIZE - 1),
    };
    this.drawCursor();
  }

  private tapCell(r: number, c: number): void {
    this.cursor = { r, c };
    this.drawCursor();
    if (this.isFrozen()) return;
    if (this.session.turn !== 0) {
      this.floatText(r, c, "BOT TURN", VGA.yellow);
      return;
    }
    if (this.session.playerTap(r, c)) this.refreshAfterAction();
    else {
      this.floatText(r, c, `${GROUP_MIN}+ SAME COLOR`, VGA.white, VGA.maroon);
      this.flashStatus(`${GROUP_MIN}+ CONNECTED BLOCKS`, "bad");
    }
  }

  private tapTileId(id: number): void {
    const cell = this.cellOf(id);
    if (cell) this.tapCell(cell.r, cell.c);
  }

  private cellOf(id: number): CellPoint | null {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (this.session.board[r]?.[c]?.id === id) return { r, c };
      }
    }
    return null;
  }

  private refreshAfterAction(): void {
    this.clearHint();
    this.syncBoard();
    this.updateHud();
    const event = this.session.lastEvent;
    if (event?.t === "clear") {
      this.floatText(event.cy, event.cx, `+${event.pts}`, event.seat === 0 ? VGA.cyan : VGA.yellow);
      this.flashStatus(
        event.shuffled ? `MATCH ${event.n} \u00b7 +${event.pts} \u00b7 SHUFFLED` : `MATCH ${event.n} \u00b7 +${event.pts}`,
        "good",
      );
    } else if (event?.t === "cheat") {
      const label = event.text.replace(/^Cheat:\s*/i, "").toUpperCase();
      this.floatText(SIZE / 2 - 1, SIZE / 2, label, VGA.magenta);
      this.flashStatus(event.text.toUpperCase(), "info");
    }
  }

  private updateBot(): void {
    if (this.botTimer) {
      if (this.isFrozen() || this.session.turn !== 1) this.cancelBot();
      return;
    }
    if (this.isFrozen() || this.session.turn !== 1) return;
    const delay = 750 + ((this.session.seq * 137) % 650);
    this.botTimer = this.time.delayedCall(delay, () => {
      this.botTimer = null;
      if (this.isFrozen() || this.session.turn !== 1) return;
      if (this.session.botTap()) this.refreshAfterAction();
    });
  }

  private cancelBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private resetBoard(): void {
    this.clearHint();
    this.cancelBot();
    this.statusHold?.remove(false);
    this.statusHold = null;
    this.hoverId = null;
    for (const node of this.tileNodes.values()) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.tileNodes.clear();
    this.cursor = { r: 3, c: 3 };
    this.showCursor = false;
    this.syncBoard(true);
    this.drawCursor();
  }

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
    const wellCount = innerW >= 380 ? 4 : innerW >= 280 ? 3 : 2;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const pad = Math.max(6, Math.min(12, Math.round(Math.min(trayW, trayH) * 0.03)));
    const cell = Math.max(8, Math.floor(Math.min((trayW - pad * 2) / SIZE, (trayH - pad * 2) / SIZE)));
    const boardSize = cell * SIZE;
    this.board = {
      left: trayX + Math.round((trayW - boardSize) / 2),
      top: trayY + Math.round((trayH - boardSize) / 2),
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

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setVisible(titleW >= 260);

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

    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const tile = this.session.board[r]?.[c];
        if (!tile) continue;
        const node = this.tileNodes.get(tile.id);
        if (!node) continue;
        const center = this.cellCenter(r, c);
        node.container.setPosition(center.x, center.y);
        node.hit.setScale(cell / 10);
        this.drawFace(node);
        this.drawRing(node);
      }
    }

    this.drawChrome();
    this.drawCursor();
  }

  private cellCenter(r: number, c: number): { x: number; y: number } {
    const { left, top, cell } = this.board;
    return {
      x: Math.round(left + (c + 0.5) * cell),
      y: Math.round(top + (r + 0.5) * cell),
    };
  }

  private syncBoard(instant = false): void {
    const desired = new Map<number, { r: number; c: number; k: number }>();
    const newPerColumn = new Array<number>(SIZE).fill(0);
    for (let r = 0; r < SIZE; r += 1) {
      const row = this.session.board[r];
      if (!row) continue;
      for (let c = 0; c < SIZE; c += 1) {
        const tile = row[c];
        if (!tile) continue;
        desired.set(tile.id, { r, c, k: tile.k });
        if (!this.tileNodes.has(tile.id)) newPerColumn[c] = (newPerColumn[c] ?? 0) + 1;
      }
    }

    for (const [id, node] of [...this.tileNodes]) {
      if (desired.has(id)) continue;
      this.tileNodes.delete(id);
      if (this.hoverId === id) this.hoverId = null;
      if (instant) {
        node.container.destroy();
        continue;
      }
      this.spawnShards(node.container.x, node.container.y, node.k);
      this.tweens.add({
        targets: node.container,
        scaleX: 1.3,
        scaleY: 1.3,
        alpha: 0,
        duration: 160,
        ease: steppedEase,
        onComplete: () => node.container.destroy(),
      });
    }

    for (const [id, cell] of desired) {
      const existing = this.tileNodes.get(id);
      if (!existing) {
        // Spawn just above the well; the chrome cover hides the entry row.
        const spawnRow = Math.max(-1, cell.r - (newPerColumn[cell.c] ?? 0));
        this.createTile({ id, k: cell.k }, cell.r, cell.c, spawnRow, instant);
        continue;
      }
      if (existing.k !== cell.k) {
        existing.k = cell.k;
        this.drawFace(existing);
      }
      const target = this.cellCenter(cell.r, cell.c);
      if (instant) existing.container.setPosition(target.x, target.y);
      else
        this.tweens.add({
          targets: existing.container,
          x: target.x,
          y: target.y,
          duration: 220,
          ease: steppedEase,
        });
    }
    this.drawCursor();
  }

  private createTile(tile: Tile, r: number, c: number, spawnRow: number, instant: boolean): void {
    const face = this.add.graphics();
    const ring = this.add.graphics().setVisible(false);
    const hit = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => this.tapTileId(tile.id));
    hit.on("pointerover", () => {
      this.hoverId = tile.id;
      const hovered = this.tileNodes.get(tile.id);
      if (hovered) this.drawFace(hovered);
    });
    hit.on("pointerout", () => {
      if (this.hoverId !== tile.id) return;
      this.hoverId = null;
      const hovered = this.tileNodes.get(tile.id);
      if (hovered) this.drawFace(hovered);
    });
    const container = this.add.container(0, 0, [face, ring, hit]).setDepth(2);
    hit.setScale(this.board.cell / 10);
    const node: TileNode = { id: tile.id, container, face, ring, hit, k: tile.k };
    this.tileNodes.set(tile.id, node);

    const spawn = this.cellCenter(spawnRow, c);
    const target = this.cellCenter(r, c);
    container.setPosition(instant ? target.x : spawn.x, instant ? target.y : spawn.y);
    if (!instant) {
      this.tweens.add({
        targets: container,
        x: target.x,
        y: target.y,
        duration: 260,
        delay: 90,
        ease: steppedEase,
      });
    }
    this.drawFace(node);
    this.drawRing(node);
  }

  /** Ivory key cap with a paper face, a chunky VGA icon and a colour pip. */
  private drawFace(node: TileNode): void {
    const g = node.face;
    g.clear();
    const cell = this.board.cell;
    const s = Math.max(8, Math.round(cell * 0.86));
    const half = Math.floor(s / 2);
    const skin = skinFor(node.k);
    const drop = cell >= 32 ? 2 : 1;

    pixelRect(g, -half + drop, -half + drop, s, s, VGA.black);
    bevelRect(g, -half, -half, s, s, {
      fill: COL.ivory,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const inset = s >= 36 ? 4 : 3;
    const inner = s - inset * 2;
    if (inner >= 8) {
      bevelRect(g, -half + inset, -half + inset, inner, inner, {
        fill: COL.paper,
        light: COL.ivory,
        dark: VGA.gray,
        thickness: 1,
      });
    }

    if (inner >= 11) {
      const iconScale = Math.max(1, Math.min(3, Math.floor(inner / 11)));
      stampSprite(g, iconFor(node.k), iconPalette(skin), 0, 0, iconScale);
      if (s >= 20) pixelRect(g, half - inset - 4, half - inset - 4, 3, 3, skin.main);
    } else {
      pixelRect(g, -2, -2, 4, 4, skin.main);
    }

    if (this.hoverId === node.id) {
      const o = half - 1;
      pixelRect(g, -o, -o, s - 2, 1, COL.title);
      pixelRect(g, -o, o - 1, s - 2, 1, COL.title);
      pixelRect(g, -o, -o, 1, s - 2, COL.title);
      pixelRect(g, o - 1, -o, 1, s - 2, COL.title);
    }
  }

  /** Yellow corner brackets used by the hint, drawn around the tile edge. */
  private drawRing(node: TileNode): void {
    const g = node.ring;
    g.clear();
    const s = Math.max(10, Math.round(this.board.cell * 0.94));
    const half = Math.floor(s / 2);
    const t = 2;
    const len = Math.max(4, Math.floor(s * 0.24));
    const x0 = -half;
    const y0 = -half;
    const x1 = half - 1;
    const y1 = half - 1;
    const color = COL.reward;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len + 1, y0, len, t, color);
    pixelRect(g, x1 - t + 1, y0, t, len, color);
    pixelRect(g, x0, y1 - t + 1, len, t, color);
    pixelRect(g, x0, y1 - len + 1, t, len, color);
    pixelRect(g, x1 - len + 1, y1 - t + 1, len, t, color);
    pixelRect(g, x1 - t + 1, y1 - len + 1, t, len, color);
  }

  /** Navy selection brackets on the active cell. */
  private drawCursor(): void {
    const graphics = this.cursorRect;
    if (!graphics) return;
    graphics.clear();
    if (this.showCursor) {
      const { cell } = this.board;
      const center = this.cellCenter(this.cursor.r, this.cursor.c);
      const s = Math.max(10, Math.round(cell * 0.86));
      const half = Math.floor(s / 2) - 1;
      const t = 2;
      const len = Math.max(4, Math.min(10, Math.floor(s * 0.24)));
      const x0 = center.x - half;
      const y0 = center.y - half;
      const x1 = center.x + half;
      const y1 = center.y + half;
      pixelRect(graphics, x0, y0, len, t, COL.title);
      pixelRect(graphics, x0, y0, t, len, COL.title);
      pixelRect(graphics, x1 - len + 1, y0, len, t, COL.title);
      pixelRect(graphics, x1 - t + 1, y0, t, len, COL.title);
      pixelRect(graphics, x0, y1 - t + 1, len, t, COL.title);
      pixelRect(graphics, x0, y1 - len + 1, t, len, COL.title);
      pixelRect(graphics, x1 - len + 1, y1 - t + 1, len, t, COL.title);
      pixelRect(graphics, x1 - t + 1, y1 - len + 1, t, len, COL.title);
    }
    this.children.bringToTop(graphics);
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    for (const node of this.hintNodes) {
      this.tweens.killTweensOf(node.ring);
      node.ring.setAlpha(1).setVisible(false);
    }
    this.hintNodes = [];
  }

  /** Stepped four-way burst when a group clears. */
  private spawnShards(x: number, y: number, k: number): void {
    const g = this.add.graphics().setDepth(2);
    g.setPosition(Math.round(x), Math.round(y));
    const skin = skinFor(k);
    const unit = Math.max(2, Math.floor(this.board.cell / 12));
    const offsets: ReadonlyArray<readonly [number, number]> = [
      [0, -2],
      [2, -1],
      [-2, -1],
      [1, 1],
      [-1, 1],
      [2, 0],
      [-2, 0],
      [0, 2],
    ];
    offsets.forEach(([ox, oy], index) => {
      const color = index % 3 === 0 ? VGA.white : index % 2 === 0 ? skin.light : skin.main;
      pixelRect(g, ox * unit, oy * unit, unit * 2, unit * 2, color);
    });
    this.tweens.add({
      targets: g,
      scaleX: 2.4,
      scaleY: 2.4,
      alpha: 0,
      duration: 240,
      ease: steppedEase,
      onComplete: () => g.destroy(),
    });
  }

  private floatText(
    r: number,
    c: number,
    text: string,
    color: number,
    background: number = VGA.navy,
  ): void {
    const center = this.cellCenter(r, c);
    const label = this.add
      .text(Math.round(center.x), Math.round(center.y), text, {
        ...pixelTextStyle(14, hex(color), { bold: true }),
        backgroundColor: hex(background),
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(7);
    this.tweens.add({
      targets: label,
      y: Math.round(center.y) - 24,
      alpha: 0,
      duration: 780,
      ease: steppedEase,
      onComplete: () => label.destroy(),
    });
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `E${session.levelIndex}` : String(session.levelIndex),
    );
    this.shell.setChip("turn", session.phase === "over" ? "OVER" : session.turn === 0 ? "YOU" : "BOT");
    this.shell.setChip("score", String(session.scores[0]));
    this.shell.setChip("moves", String(session.movesLeft[0]));
    this.shell.setChip("bot", `${session.scores[1]} \u00b7 ${session.movesLeft[1]}mv`);
    this.shell.setChip("target", String(session.target));
    this.shell.setChip("best", String(session.unlockedLevel));

    const turn = session.phase === "over" ? "OVER" : session.turn === 0 ? "YOU" : "BOT";
    const values = [
      String(session.scores[0]),
      String(session.movesLeft[0]),
      turn,
      String(session.target),
    ];
    this.wellValues.forEach((text, index) => {
      text.setText(values[index] ?? "");
    });
    this.wellValues[1]?.setColor(hex(session.movesLeft[0] <= 0 ? VGA.red : COL.ink));
    this.wellValues[2]?.setColor(
      hex(session.phase === "over" ? VGA.maroon : session.turn === 0 ? COL.ok : COL.title),
    );
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 BOT ${session.scores[1]}`);
    if (!this.statusHold) this.updateStatus();
  }

  private updateStatus(): void {
    const session = this.session;
    if (session.phase === "over") {
      this.setStatusLine("ROUND OVER - REPLAY OR NEXT LEVEL", COL.muted);
      return;
    }
    if (session.turn === 1) {
      this.setStatusLine("BOT TURN - WATCH THE BOARD", COL.title);
      return;
    }
    this.setStatusLine("YOUR TURN - TAP 2+ CONNECTED BLOCKS", COL.muted);
  }

  private setStatusLine(text: string, color: number): void {
    this.statusText?.setText(text).setColor(hex(color));
  }

  /** Temporary status message; the turn line returns after 1.6s. */
  private flashStatus(text: string, kind: "info" | "good" | "bad"): void {
    const color = kind === "good" ? COL.ok : kind === "bad" ? VGA.maroon : COL.title;
    this.setStatusLine(text, color);
    this.statusHold?.remove(false);
    this.statusHold = this.time.delayedCall(1600, () => {
      this.statusHold = null;
      this.updateStatus();
    });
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

    // Navy title bar with a stamped board mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      TITLE_ICON_PALETTE,
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // HUD wells: score, moves, turn and target, painted above the falling tiles.
    const hud = this.hudChrome;
    if (hud) {
      hud.clear();
      for (const well of m.wells) {
        wellRect(hud, well.x, well.y, well.w, well.h, COL.paper, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
      }
    }

    // Silver cover over the chrome above the tray: new tiles slide in from
    // behind it instead of crossing the HUD.
    const cover = this.cover;
    if (cover) {
      cover.clear();
      const coverTop = m.titleY + TITLE_H + 2;
      const coverH = Math.max(0, m.trayY - coverTop);
      if (coverH > 0) pixelRect(cover, m.innerX, coverTop, m.innerW, coverH, COL.frame);
    }

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    this.drawBoardWell();
  }

  /** The board is a deep navy well with a dithered floor and grid seams. */
  private drawBoardWell(): void {
    const g = this.boardBg;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.board;
    const size = cell * SIZE;
    if (size <= 0) return;

    wellRect(g, left - 4, top - 4, size + 8, size + 8, COL.board, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(g, left - 2, top - 2, size + 4, size + 4, COL.board, COL.boardDeep, DITHER.check25, 4);
    if (cell >= 20) {
      for (let index = 1; index < SIZE; index += 1) {
        pixelRect(g, left + index * cell, top, 1, size, COL.boardDeep);
        pixelRect(g, left, top + index * cell, size, 1, COL.boardDeep);
      }
    }
  }

  private handleResult(result: MatchResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(420, () => {
      this.resultTimer = null;
      const title = result.winner === -1 ? "Draw" : result.winner === 0 ? "You win!" : "Bot wins";
      const parts = [
        `Level ${result.level}: ${result.scores[0]} - ${result.scores[1]} (target ${result.target}).`,
      ];
      if (result.cheated) parts.push("Cheat used: progress was not saved.");
      if (result.campaignComplete) parts.push("Campaign complete! Endless levels 101+ are open.");
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
      if (result.winner === 0) {
        actions.push({
          label: result.level >= CAMPAIGN_LEVELS ? "Level 101+" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      this.shell.showDialog("result", { title, body: parts.join(" "), actions });
    });
  }
}
