/*
 * Phaser view for pipe-connect. Rules, the shared turn budget and campaign
 * progress live in logic.ts/session.ts/levels.ts; this file draws the OS 9x
 * puzzle window - a dithered teal desktop, a silver frame with a navy title
 * bar, HUD wells, a sunken board well with beveled pipe sockets and chunky
 * metal pipe segments carrying a bright water channel - and wires pointer,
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { DIRECTIONS, MOVE_LIMIT, SIZE, cellAt, deltaFor, flowCells } from "./logic";
import { type PipeCheatKind, PipeConnectSession, type WinResult } from "./session";

const C = cartridge("pipe-connect");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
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
  well: MIX.deepNavy,
  wellDeep: VGA.black,
  socket: MIX.deepGray,
  socketLight: VGA.gray,
  metal: VGA.gray,
  metalLight: VGA.silver,
  metalDark: MIX.inkMuted,
  slot: MIX.deepGray,
  water: C.accent,
  waterLight: VGA.white,
  waterBody: VGA.blue,
  waterDark: MIX.deepNavy,
  start: VGA.cyan,
  startDeep: VGA.navy,
  finish: VGA.lime,
  finishDeep: VGA.green,
  waste: VGA.olive,
  wasteDeep: MIX.deepOlive,
  hazard: MIX.deepMaroon,
  bad: C.danger,
  cursor: VGA.yellow,
  hint: VGA.yellow,
} as const;

const DESKTOP_KEY = "pipe-connect-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["TURNS", "MOVES", "FLOW", "BEST"] as const;

/** Small pipe coupling stamped into the title bar. */
const TITLE_ICON: readonly string[] = [".###.", "##o##", "#o.o#", "##o##", ".###."];

/** Three-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
  size: number;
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
  gridX: number;
  gridY: number;
  gridSize: number;
  cell: number;
  statusY: number;
  statusH: number;
}

function defaultMetrics(): BoardMetrics {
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
    gridSize: SIZE * 32,
    cell: 32,
    statusY: 0,
    statusH: 22,
  };
}

interface CellNode {
  container: Phaser.GameObjects.Container;
  tile: Phaser.GameObjects.Graphics;
  pipe: Phaser.GameObjects.Graphics;
  marker: Phaser.GameObjects.Graphics;
  hint: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Zone;
}

export interface PipeConnectSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for pipe-connect; all rules live in logic.ts/session.ts. */
export class PipeConnectScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PipeConnectSceneHooks;
  private readonly session: PipeConnectSession;
  private readonly cellNodes: CellNode[] = [];

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private cursorGfx: Phaser.GameObjects.Graphics | null = null;
  private toastGfx: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private startLabel: Phaser.GameObjects.Text | null = null;
  private finishLabel: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private metrics: BoardMetrics = defaultMetrics();
  private board: BoardOrigin = { left: 0, top: 0, cell: 64, size: SIZE * 64 };
  private selected = { r: 0, c: 0 };
  private hintOn = false;
  private resultShown = false;

  constructor(shell: GameShell, hooks: PipeConnectSceneHooks) {
    super("pipe-connect");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PipeConnectSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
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

    this.chromeGfx = this.add.graphics().setDepth(0);
    this.boardGfx = this.add.graphics().setDepth(1);
    this.hudGfx = this.add.graphics().setDepth(2);

    this.buildCells();

    this.cursorGfx = this.add.graphics().setDepth(4);
    this.toastGfx = this.add.graphics().setDepth(50);

    this.titleText = this.add
      .text(0, 0, "PIPE CONNECT.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk))).setOrigin(1, 0.5);
    this.startLabel = this.add
      .text(0, 0, "START", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setDepth(5);
    this.finishLabel = this.add
      .text(0, 0, "FINISH", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setDepth(5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })).setOrigin(0, 0),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(60)
      .setVisible(false);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.tweens.killAll();
      this.input.keyboard?.removeAllListeners();
    });

    this.session.begin();
    this.updateHud();
    this.maybeScheduleBot();
  }

  update(): void {
    const presses: Array<[string, number, number]> = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, rowDelta, colDelta] of presses) {
      if (this.shell.consumePress(0, control)) this.moveSelection(rowDelta, colDelta);
    }
    if (this.shell.consumePress(0, "rotate")) this.rotateSelected(false);
    if (this.shell.consumePress(0, "rotate-ccw")) this.rotateSelected(true);
  }

  /* ------------------------------ public API --------------------------------- */

  get hintActive(): boolean {
    return this.hintOn;
  }

  get botFrozen(): boolean {
    return this.session.botFrozen;
  }

  get unlimitedMoves(): boolean {
    return this.session.unlimited;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    this.redrawBoard();
    this.updateHud();
    return this.hintOn;
  }

  runCheat(kind: PipeCheatKind): string {
    const message = this.session.cheat(kind);
    this.redrawBoard();
    this.updateHud();
    if (this.session.phase === "lost") this.showLost();
    this.maybeScheduleBot();
    this.toast(message);
    return message;
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.restart();
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.newGame();
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.next();
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.stopBot();
    this.resultShown = false;
    this.hintOn = false;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.selected = { r: this.session.level.src[0], c: this.session.level.src[1] };
    this.session.begin();
    this.resetPipes();
    this.redrawBoard();
    this.updateHud();
    this.maybeScheduleBot();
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
    if (paused) {
      this.stopBot();
      this.scene.pause();
      return;
    }
    this.scene.resume();
    this.maybeScheduleBot();
  }

  /* ------------------------------ rendering ---------------------------------- */

  private buildCells(): void {
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const tile = this.add.graphics();
        const pipe = this.add.graphics();
        const marker = this.add.graphics();
        const hint = this.add.graphics();
        const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
        hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handlePointer(row, col, pointer));
        hit.on("pointerover", () => this.handleHover(row, col));
        const container = this.add.container(0, 0, [tile, pipe, marker, hint, hit]);
        this.cellNodes.push({ container, tile, pipe, marker, hint, hit });
      }
    }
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
    const windowAvailH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 720));
    const winH = Math.min(windowAvailH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (windowAvailH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(100, winY + winH - 10 - innerY);

    const compact = innerH < 320;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const boardX = innerX;
    const boardY = hudY + hudH + gap;
    const boardW = innerW;
    const boardH = Math.max(60, statusY - gap - boardY);

    const wellGap = innerW >= 420 ? 6 : 4;
    const wellW = Math.floor((innerW - wellGap * (HUD_LABELS.length - 1)) / HUD_LABELS.length);
    const wells: WellBox[] = [];
    for (let index = 0; index < HUD_LABELS.length; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    // Room around the board well for the port sleeves and their 12px labels.
    const minSide = Math.min(boardW, boardH);
    const padOuter = Math.max(56, Math.min(64, Math.round(minSide * 0.12)));
    const cell = Math.max(20, Math.floor((minSide - padOuter * 2) / SIZE / 2) * 2);
    const gridSize = cell * SIZE;
    const gridX = boardX + Math.round((boardW - gridSize) / 2);
    const gridY = boardY + Math.round((boardH - gridSize) / 2);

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
      statusY,
      statusH,
    };
    this.board = { left: gridX, top: gridY, cell, size: gridSize };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      if (well) text.setPosition(well.x + 6, well.y + 5);
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 14));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const node = this.cellNodes[row * SIZE + col];
        if (!node) continue;
        node.container.setPosition(
          gridX + (col + 0.5) * cell,
          gridY + (row + 0.5) * cell,
        );
        node.hit.setSize(cell, cell);
      }
    }

    this.drawChrome();
    this.redrawBoard();
    this.updateHud();
  }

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

    // Navy title bar with a stamped coupling and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { "#": COL.titleInk, o: COL.start },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      2,
    );

    // HUD wells: turns, moves, flow and best.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private updateHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const turnsWell = m.wells[0];
    if (!turnsWell || turnsWell.w < 88) return;

    // Five-segment move budget pip strip on the TURNS well's label row.
    const segments = 5;
    const size = 3;
    const gap = 2;
    const total = segments * size + (segments - 1) * gap;
    const x0 = turnsWell.x + turnsWell.w - 6 - total;
    const y0 = turnsWell.y + 6;
    const ratio = this.session.unlimited
      ? 1
      : Math.max(0, Math.min(1, this.session.turns / MOVE_LIMIT));
    const lit = this.session.unlimited ? segments : Math.ceil(ratio * segments);
    const color = this.session.unlimited ? COL.water : ratio <= 0.2 ? COL.bad : COL.title;

    for (let index = 0; index < segments; index += 1) {
      const x = x0 + index * (size + gap);
      pixelRect(g, x, y0, size, size, index < lit ? color : COL.paperShade);
    }
  }

  private redrawBoard(): void {
    const level = this.session.level;
    const wet = flowCells(level);
    for (let row = 0; row < SIZE; row += 1) {
      for (let col = 0; col < SIZE; col += 1) {
        const node = this.cellNodes[row * SIZE + col];
        if (!node) continue;
        this.drawCell(node, row, col, wet.has(row * SIZE + col));
      }
    }
    this.drawFrame(wet.has(level.dst[0] * SIZE + level.dst[1]));
    this.drawCursor();
  }

  private drawCell(node: CellNode, row: number, col: number, wet: boolean): void {
    const level = this.session.level;
    const s = this.board.cell;
    const half = Math.round(s / 2);
    const raw = cellAt(level.grid, row, col);
    const thick = Math.max(1, Math.round(s * 0.035));

    node.tile.clear();
    node.pipe.clear();
    node.marker.clear();
    node.hint.clear();

    // Socket plate: sunken metal square with a dark seam gutter around it.
    bevelRect(node.tile, -half + 1, -half + 1, s - 2, s - 2, {
      raised: false,
      fill: COL.socket,
      light: COL.socketLight,
      dark: COL.wellDeep,
      thickness: thick,
    });
    pixelRect(
      node.tile,
      -half + 1 + thick,
      -half + 1 + thick,
      s - 2 - thick * 2,
      s - 2 - thick * 2,
      COL.well,
    );

    if (raw < 0) {
      this.drawWaste(node.tile, s);
      return;
    }

    const mask = raw & 15;
    if (mask === 0) {
      pixelRect(node.tile, -1, -1, 2, 2, COL.wellDeep);
      return;
    }

    const aw = Math.max(6, Math.round((s * 0.34) / 2) * 2);
    const cw = Math.max(2, Math.round((aw * 0.42) / 2) * 2);

    for (const [bit] of DIRECTIONS) {
      if ((mask & bit) === 0) continue;
      const [rowDelta, colDelta] = deltaFor(bit);
      const w = colDelta !== 0 ? half : aw;
      const h = rowDelta !== 0 ? half : aw;
      const x = colDelta > 0 ? 0 : colDelta < 0 ? -half : -Math.round(aw / 2);
      const y = rowDelta > 0 ? 0 : rowDelta < 0 ? -half : -Math.round(aw / 2);

      // Chunky metal sleeve: raised bevel, blue when the water is inside.
      bevelRect(node.pipe, x, y, w, h, {
        raised: true,
        fill: wet ? COL.waterBody : COL.metal,
        light: wet ? COL.water : COL.metalLight,
        dark: wet ? COL.waterDark : COL.metalDark,
        thickness: thick,
      });

      // Bright channel down the middle of the arm.
      const chX = colDelta !== 0 ? x : -Math.round(cw / 2);
      const chY = rowDelta !== 0 ? y : -Math.round(cw / 2);
      const chW = colDelta !== 0 ? w : cw;
      const chH = rowDelta !== 0 ? h : cw;
      if (wet) {
        ditherFill(node.pipe, chX, chY, chW, chH, COL.water, COL.waterLight, DITHER.check25, 2);
      } else {
        pixelRect(node.pipe, chX, chY, chW, chH, COL.slot);
      }
    }

    // Coupling hub over the arm joints.
    const hub = Math.max(6, Math.round((aw * 1.15) / 2) * 2);
    bevelRect(node.pipe, -Math.round(hub / 2), -Math.round(hub / 2), hub, hub, {
      raised: true,
      fill: wet ? COL.waterBody : COL.metal,
      light: wet ? COL.water : COL.metalLight,
      dark: wet ? COL.waterDark : COL.metalDark,
      thickness: thick,
    });
    const core = Math.max(2, cw);
    if (wet) {
      ditherFill(
        node.pipe,
        -Math.round(core / 2),
        -Math.round(core / 2),
        core,
        core,
        COL.water,
        COL.waterLight,
        DITHER.check25,
        1,
      );
    } else {
      pixelRect(node.pipe, -Math.round(core / 2), -Math.round(core / 2), core, core, COL.slot);
    }

    const isSrc = row === level.src[0] && col === level.src[1];
    const isDst = row === level.dst[0] && col === level.dst[1];
    if (isSrc) this.drawStartMarker(node.marker, s);
    else if (isDst) this.drawFinishMarker(node.marker, s, wet);

    if (this.hintOn && !isSrc && !isDst) {
      const target = cellAt(level.sol, row, col);
      if (target > 0 && mask !== target) {
        for (const [bit] of DIRECTIONS) {
          if ((target & bit) === 0) continue;
          this.drawDashedArm(node.hint, bit, half, Math.max(2, Math.round(s * 0.05)));
        }
      }
    }
  }

  private drawWaste(g: Phaser.GameObjects.Graphics, s: number): void {
    const size = Math.max(10, Math.round((s * 0.62) / 2) * 2);
    const thick = Math.max(1, Math.round(s * 0.035));
    const x = -Math.round(size / 2);

    bevelRect(g, x, x, size, size, {
      raised: true,
      fill: COL.waste,
      light: VGA.yellow,
      dark: COL.wasteDeep,
      thickness: thick,
    });
    ditherFill(g, x + thick, x + thick, size - thick * 2, size - thick * 2, COL.waste, COL.wasteDeep, DITHER.check50, 2);

    const inset = Math.max(2, Math.round(size * 0.22));
    const stroke = Math.max(2, Math.round(s * 0.05));
    pixelLine(g, x + inset, x + inset, x + size - inset - 1, x + size - inset - 1, COL.hazard, stroke);
    pixelLine(g, x + size - inset - 1, x + inset, x + inset, x + size - inset - 1, COL.hazard, stroke);
  }

  private drawStartMarker(g: Phaser.GameObjects.Graphics, s: number): void {
    const size = Math.max(10, Math.round((s * 0.46) / 2) * 2);
    const thick = Math.max(1, Math.round(s * 0.035));
    const half = Math.round(size / 2);

    bevelRect(g, -half, -half, size, size, {
      raised: false,
      fill: COL.startDeep,
      light: COL.start,
      dark: COL.titleDeep,
      thickness: thick,
    });
    const knob = Math.max(3, Math.round(size * 0.34));
    // Valve spokes first, then the hub cap on top.
    const spoke = Math.max(1, Math.round(size * 0.08));
    pixelRect(g, -half + thick, -Math.round(spoke / 2), size - thick * 2, spoke, COL.start);
    pixelRect(g, -Math.round(spoke / 2), -half + thick, spoke, size - thick * 2, COL.start);
    pixelRect(g, -Math.round(knob / 2), -Math.round(knob / 2), knob, knob, COL.start);
    pixelRect(g, -Math.round(knob / 2), -Math.round(knob / 2), 1, 1, COL.waterLight);
  }

  private drawFinishMarker(g: Phaser.GameObjects.Graphics, s: number, wet: boolean): void {
    const size = Math.max(10, Math.round((s * 0.46) / 2) * 2);
    const thick = Math.max(1, Math.round(s * 0.035));
    const half = Math.round(size / 2);
    const edge = wet ? COL.finish : COL.metal;

    bevelRect(g, -half, -half, size, size, {
      raised: false,
      fill: COL.wellDeep,
      light: edge,
      dark: COL.frameDark,
      thickness: thick,
    });
    if (wet) {
      ditherFill(
        g,
        -half + thick,
        -half + thick,
        size - thick * 2,
        size - thick * 2,
        COL.finishDeep,
        COL.finish,
        DITHER.check50,
        2,
      );
    } else {
      pixelRect(g, -half + thick, -half + thick, size - thick * 2, size - thick * 2, COL.socket);
    }
    const core = Math.max(2, Math.round(size * 0.16));
    pixelRect(g, -core, -core, core * 2, core * 2, wet ? COL.waterLight : COL.metalLight);
  }

  private drawDashedArm(
    g: Phaser.GameObjects.Graphics,
    bit: number,
    length: number,
    width: number,
  ): void {
    const [rowDelta, colDelta] = deltaFor(bit);
    const step = Math.max(6, width * 3);
    const dash = Math.max(3, width * 2);
    for (let start = Math.round(length * 0.25); start < length - 2; start += step) {
      const end = Math.min(length - 1, start + dash);
      if (colDelta !== 0) {
        pixelRect(g, colDelta > 0 ? start : -end, -Math.round(width / 2), end - start, width, COL.hint);
      } else {
        pixelRect(g, -Math.round(width / 2), rowDelta > 0 ? start : -end, width, end - start, COL.hint);
      }
    }
  }

  private drawFrame(dstWet: boolean): void {
    const g = this.boardGfx;
    if (!g) return;
    const m = this.metrics;
    const level = this.session.level;

    g.clear();

    // Silver machine panel with a light dither weave.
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

    // Sunken board well: the pipe bay.
    wellRect(g, m.gridX - 6, m.gridY - 6, m.gridSize + 12, m.gridSize + 12, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    this.drawConnector(g, level.srcSide, level.src[0], level.src[1], COL.start, COL.start);
    this.drawConnector(
      g,
      level.dstSide,
      level.dst[0],
      level.dst[1],
      dstWet ? COL.finishDeep : COL.metalDark,
      dstWet ? COL.finish : COL.muted,
    );

    // Port labels need a readable cell size; the coloured flanges carry the
    // meaning on very small stages.
    const showLabels = this.board.cell >= 28;
    this.startLabel?.setVisible(showLabels);
    this.finishLabel?.setVisible(showLabels);
    if (showLabels) {
      this.placeLabel(this.startLabel, level.srcSide, level.src[0], level.src[1]);
      this.placeLabel(this.finishLabel, level.dstSide, level.dst[0], level.dst[1]);
    }
  }

  private connectorAnchor(
    side: string,
    row: number,
    col: number,
  ): { x: number; y: number; outerX: number; outerY: number } {
    const { left, top, cell, size } = this.board;
    const x = left + (col + 0.5) * cell;
    const y = top + (row + 0.5) * cell;
    const reach = Math.max(14, Math.round(cell * 0.34));
    if (side === "L") return { x, y, outerX: left - reach, outerY: y };
    if (side === "R") return { x, y, outerX: left + size + reach, outerY: y };
    if (side === "T") return { x, y, outerX: x, outerY: top - reach };
    return { x, y, outerX: x, outerY: top + size + reach };
  }

  private drawConnector(
    g: Phaser.GameObjects.Graphics,
    side: string,
    row: number,
    col: number,
    color: number,
    core: number,
  ): void {
    const { x, y, outerX, outerY } = this.connectorAnchor(side, row, col);
    const { left, top, size, cell } = this.board;
    const edgeX = side === "L" ? left : side === "R" ? left + size : x;
    const edgeY = side === "T" ? top : side === "B" ? top + size : y;
    const horizontal = side === "L" || side === "R";
    const sleeve = Math.max(6, Math.round(cell * 0.16));

    const run = (thickness: number, tone: number): void => {
      const off = Math.floor(thickness / 2);
      const sx = horizontal ? edgeX : edgeX - off;
      const sy = horizontal ? edgeY - off : edgeY;
      const ex = horizontal ? outerX : outerX - off;
      const ey = horizontal ? outerY - off : outerY;
      pixelLine(g, sx, sy, ex, ey, tone, thickness);
    };
    run(sleeve, COL.metalDark);
    run(Math.max(2, sleeve - 2), COL.metal);
    run(Math.max(2, sleeve - 6), color);

    // Port well at the end of the sleeve.
    const flange = Math.max(10, sleeve + 6);
    const fx = outerX - Math.round(flange / 2);
    const fy = outerY - Math.round(flange / 2);
    wellRect(g, fx, fy, flange, flange, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const coreSize = Math.max(2, Math.round(flange * 0.3));
    pixelRect(
      g,
      outerX - Math.round(coreSize / 2),
      outerY - Math.round(coreSize / 2),
      coreSize,
      coreSize,
      core,
    );
  }

  private placeLabel(label: Phaser.GameObjects.Text | null, side: string, row: number, col: number): void {
    if (!label) return;
    const { outerX, outerY } = this.connectorAnchor(side, row, col);
    if (side === "B") label.setOrigin(0.5, 0).setPosition(outerX, outerY + 6);
    else label.setOrigin(0.5, 1).setPosition(outerX, outerY - 6);
  }

  private drawCursor(): void {
    const g = this.cursorGfx;
    if (!g) return;
    const { left, top, cell } = this.board;
    const x = left + this.selected.c * cell;
    const y = top + this.selected.r * cell;
    const t = 2;
    const len = Math.max(4, Math.round(cell * 0.28));
    g.clear();
    const corners: ReadonlyArray<readonly [number, number, number, number]> = [
      [x, y, len, t],
      [x, y, t, len],
      [x + cell - len, y, len, t],
      [x + cell - t, y, t, len],
      [x, y + cell - t, len, t],
      [x, y + cell - len, t, len],
      [x + cell - len, y + cell - t, len, t],
      [x + cell - t, y + cell - len, t, len],
    ];
    for (const [bx, by, bw, bh] of corners) pixelRect(g, bx, by, bw, bh, COL.cursor);
  }

  /* ------------------------------ interaction -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-UP", () => this.moveSelection(-1, 0));
    keyboard.on("keydown-W", () => this.moveSelection(-1, 0));
    keyboard.on("keydown-DOWN", () => this.moveSelection(1, 0));
    keyboard.on("keydown-S", () => this.moveSelection(1, 0));
    keyboard.on("keydown-LEFT", () => this.moveSelection(0, -1));
    keyboard.on("keydown-A", () => this.moveSelection(0, -1));
    keyboard.on("keydown-RIGHT", () => this.moveSelection(0, 1));
    keyboard.on("keydown-D", () => this.moveSelection(0, 1));
    keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      event.preventDefault();
      this.rotateSelected(false);
    });
    keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
      if (this.isUiTarget(event)) return;
      this.rotateSelected(false);
    });
    keyboard.on("keydown-E", () => this.rotateSelected(false));
    keyboard.on("keydown-Q", () => this.rotateSelected(true));
    keyboard.on("keydown-V", () => {
      const on = this.toggleHint();
      this.toast(on ? "Solution hint on" : "Solution hint off");
    });
    keyboard.on("keydown-R", () => {
      if (this.guardInput()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,SPACE");
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True when the key event belongs to a focused shell control, not the game. */
  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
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

  private handlePointer(row: number, col: number, pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput()) return;
    this.selected = { r: row, c: col };
    this.drawCursor();
    this.rotateCell(row, col, pointer.rightButtonDown());
  }

  private handleHover(row: number, col: number): void {
    if (!this.guardInput()) return;
    if (this.selected.r === row && this.selected.c === col) return;
    this.selected = { r: row, c: col };
    this.drawCursor();
  }

  private moveSelection(rowDelta: number, colDelta: number): void {
    if (!this.guardInput()) return;
    this.selected = {
      r: Math.max(0, Math.min(SIZE - 1, this.selected.r + rowDelta)),
      c: Math.max(0, Math.min(SIZE - 1, this.selected.c + colDelta)),
    };
    this.drawCursor();
  }

  private rotateSelected(ccw: boolean): void {
    if (!this.guardInput()) return;
    this.rotateCell(this.selected.r, this.selected.c, ccw);
  }

  private rotateCell(row: number, col: number, ccw: boolean): void {
    const result = this.session.rotate(row, col, { ccw, actor: this.session.youSeat });
    if (result === "locked") this.toast("START and FINISH are locked");
    else if (result === "waste") this.toast("Waste blocks cannot rotate");
    else if (result === "empty") this.toast("Empty cell");
    else if (result === "not-turn") this.toast(this.session.isBotTurn ? "The bot is thinking..." : "Not your turn");
    else if (result === "not-playing") this.toast("The round is over - restart to play again");
    if (result !== "ok") return;

    this.animateCell(row, col, ccw);
    this.redrawBoard();
    this.updateHud();
    if (this.session.phase === "lost") this.showLost();
    this.maybeScheduleBot();
  }

  private animateCell(row: number, col: number, ccw: boolean): void {
    const node = this.cellNodes[row * SIZE + col];
    if (!node) return;
    this.tweens.killTweensOf(node.pipe);
    node.pipe.setAngle(ccw ? 90 : -90);
    this.tweens.add({ targets: node.pipe, angle: 0, duration: 180, ease: steppedEase });
  }

  private resetPipes(): void {
    for (const node of this.cellNodes) {
      this.tweens.killTweensOf(node.pipe);
      node.pipe.setAngle(0);
    }
  }

  /* ------------------------------ bot / results ------------------------------- */

  private maybeScheduleBot(): void {
    this.stopBot();
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (!this.session.isBotTurn) return;
    this.botTimer = this.time.delayedCall(900, () => {
      this.botTimer = null;
      if (!this.session.isBotTurn || this.shell.isPaused()) return;
      if (this.session.botFrozen) {
        this.session.skipBot();
        this.toast("Bot skipped (frozen) - your turn");
        this.redrawBoard();
        this.updateHud();
        return;
      }
      const move = this.session.botMove();
      if (move) this.animateCell(move.r, move.c, false);
      this.redrawBoard();
      this.updateHud();
      if (this.session.phase === "lost") this.showLost();
    });
  }

  private stopBot(): void {
    this.botTimer?.remove(false);
    this.botTimer = null;
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex} endless` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("status", session.cheated || this.hintOn ? `${session.statusText} \u00b7 CHEAT` : session.statusText);
    this.shell.setChip("turns", session.unlimited ? "\u221e" : String(session.turns));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("flow", String(flowCells(session.level).size));
    this.shell.setChip("best", session.best === null ? "\u2014" : `${session.best} mv`);

    const low = !session.unlimited && session.turns <= 10;
    this.hudValues[0]
      ?.setText(session.unlimited ? "\u221e" : String(session.turns))
      .setColor(hex(low ? COL.bad : COL.ink));
    this.hudValues[1]?.setText(String(session.moves));
    this.hudValues[2]?.setText(String(flowCells(session.level).size));
    this.hudValues[3]?.setText(session.best === null ? "\u2014" : String(session.best));

    const shortTitle = this.metrics.titleW < 420;
    this.titleMeta?.setText(
      `${shortTitle ? `LV ${session.levelIndex}` : `LV ${session.levelIndex}/${CAMPAIGN_LEVELS}`} \u00b7 ${SIZE}\u00d7${SIZE}`,
    );

    this.updateHudContent();
    this.refreshStatus();
  }

  private refreshStatus(): void {
    this.statusText?.setText(this.defaultStatus());
  }

  private defaultStatus(): string {
    if (this.shell.isPaused()) return "PAUSED - P TO RESUME";
    if (this.shell.isDialogOpen()) return "DIALOG OPEN";
    if (this.session.phase === "won") {
      return this.session.winner === this.session.youSeat ? "CONNECTED - YOU WIN" : "BOT CONNECTED FIRST";
    }
    if (this.session.phase === "lost") return "OUT OF MOVES - R TO REPLAY";
    if (this.hintOn) return "HINT ON - DASHED ARMS SHOW THE ROUTE";
    if (this.session.isBotTurn) return "BOT TURN - THINKING...";
    return "YOUR TURN - CLICK A PIPE TO ROTATE";
  }

  private handleWin(result: WinResult): void {
    this.resultShown = true;
    this.stopBot();
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      const youWon = result.winner === this.session.youSeat;
      const title = youWon
        ? result.cheated
          ? "Connected (cheat)"
          : result.best
            ? "New best!"
            : "Pipe connected!"
        : "Bot connected first";
      const body = youWon
        ? `Level ${result.level} cleared in ${result.moves} moves` +
          (result.cheated ? " with cheats - no best saved." : result.best ? " - a new best!" : ".")
        : "The bot completed the flow first. Replay the level and try again.";
      const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
        { label: "Replay", onClick: () => this.restartLevel() },
      ];
      if (youWon) actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      this.shell.showDialog("result", { title, body, actions });
    });
  }

  private showLost(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    this.stopBot();
    this.time.delayedCall(320, () => {
      if (this.session.phase !== "lost") return;
      this.shell.showDialog("result", {
        title: "Out of moves",
        body: "The shared move budget ran out before the water reached FINISH. Replay the level and trace the blue flow from START.",
        actions: [{ label: "Replay", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    const text = this.toastText;
    const box = this.toastGfx;
    if (!text || !box) return;

    text.setText(message);
    const w = Math.round(text.width) + 16;
    const h = 24;
    const x = Math.round((this.scale.width - w) / 2);
    const y = this.scale.height - h - 12;

    box.clear();
    hardShadow(box, x, y, w, h, 2);
    bevelRect(box, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    text.setPosition(x + 8, y + h / 2).setVisible(true);

    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
      box.clear();
    });
  }
}
