/*
 * Phaser view for block-shift. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x puzzle window - a silver frame on a dithered teal
 * desktop, a sunken tray with grid seams, beveled VGA slabs and HUD wells -
 * and turns pointer, keyboard and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  type BlockShiftMode,
  type PieceDef,
  CAMPAIGN_LEVEL_COUNT,
  COLS,
  MODES,
  ROWS,
} from "./logic";
import { BlockShiftSession, type BlockShiftResult, formatTime } from "./session";
import { blockShiftCampaign } from "./levels";

const C = cartridge("block-shift");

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
  tray: MIX.deepNavy,
  socket: VGA.black,
  socketLip: VGA.navy,
  seam: VGA.black,
  reward: C.reward,
  rewardDeep: MIX.deepOlive,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  hint: VGA.yellow,
  bad: VGA.maroon,
  badLight: VGA.red,
} as const;

const DESKTOP_KEY = "block-shift-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["MOVES", "PAR", "TIME"] as const;

/** Stamped title-bar icon: three offset slabs. */
const TITLE_ICON: readonly string[] = [
  ".####...",
  ".####...",
  "........",
  "...####.",
  "...####.",
  "........",
  ".####...",
  ".####...",
];

/** Stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface SlabShade {
  fill: number;
  light: number;
  dark: number;
  ink: number;
}

/* Per-piece VGA shades: the target stays in reward yellow, obstacles cycle
 * through the cyan/purple family and squares through green. */
const TARGET_SHADES: readonly [SlabShade, ...SlabShade[]] = [
  { fill: VGA.yellow, light: VGA.white, dark: MIX.deepOlive, ink: MIX.deepOlive },
  { fill: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive, ink: VGA.black },
];

const OBSTACLE_SHADES: readonly [SlabShade, ...SlabShade[]] = [
  { fill: VGA.blue, light: VGA.cyan, dark: MIX.deepNavy, ink: VGA.navy },
  { fill: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple, ink: MIX.deepPurple },
  { fill: VGA.cyan, light: VGA.white, dark: VGA.navy, ink: VGA.navy },
];

const SQUARE_SHADES: readonly [SlabShade, ...SlabShade[]] = [
  { fill: VGA.green, light: VGA.lime, dark: MIX.deepGreen, ink: MIX.deepGreen },
  { fill: VGA.lime, light: VGA.white, dark: VGA.green, ink: VGA.green },
];

interface BoardMetrics {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  innerX: number;
  innerW: number;
  wells: WellBox[];
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  gridX: number;
  gridY: number;
  cell: number;
  statusY: number;
  statusH: number;
}

function defaultMetrics(): BoardMetrics {
  return {
    winX: 0,
    winY: 0,
    winW: 400,
    winH: 600,
    titleX: 0,
    titleY: 0,
    titleW: 400,
    innerX: 0,
    innerW: 400,
    wells: [],
    boardX: 0,
    boardY: 0,
    boardW: 300,
    boardH: 380,
    gridX: 0,
    gridY: 0,
    cell: 60,
    statusY: 0,
    statusH: 22,
  };
}

interface DragState {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  cell: number;
  axis: "x" | "y" | null;
  offset: number;
  ranges: { up: number; down: number; left: number; right: number };
  container: Phaser.GameObjects.Container;
  baseX: number;
  baseY: number;
  moved: boolean;
}

export interface BlockShiftSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for block-shift. */
export class BlockShiftScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlockShiftSceneHooks;
  private readonly session: BlockShiftSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private boardGfx: Phaser.GameObjects.Graphics | null = null;
  private goalGfx: Phaser.GameObjects.Graphics | null = null;
  private ghostGfx: Phaser.GameObjects.Graphics | null = null;
  private exitGfx: Phaser.GameObjects.Graphics | null = null;
  private piecesLayer: Phaser.GameObjects.Container | null = null;
  private markersLayer: Phaser.GameObjects.Container | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private readonly pieceNodes = new Map<string, Phaser.GameObjects.Container>();
  private readonly slideTweens = new Map<string, Phaser.Tweens.Tween>();
  private metrics: BoardMetrics = defaultMetrics();
  private drag: DragState | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private statusMessage = "";
  private statusTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BlockShiftSceneHooks) {
    super("block-shift");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlockShiftSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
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
    this.boardGfx = this.add.graphics().setDepth(1);
    this.goalGfx = this.add.graphics().setDepth(2);
    this.ghostGfx = this.add.graphics().setDepth(3);
    this.exitGfx = this.add.graphics().setDepth(4);
    this.piecesLayer = this.add.container(0, 0).setDepth(5);
    this.markersLayer = this.add.container(0, 0).setDepth(6);

    this.titleText = this.add
      .text(0, 0, "BLOCK SHIFT.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(7);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(7);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(7);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0)
          .setDepth(7)
          .setVisible(false),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0)
          .setDepth(7)
          .setVisible(false),
      );
    }

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.hintTween = null;
      this.stopSlideTweens();
      this.statusTimer?.remove(false);
      this.statusTimer = null;
      this.input.keyboard?.removeAllListeners();
      this.input.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.padMove(direction);
    }
    if (this.shell.consumePress(0, "select")) this.cycleSelection();
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "undo")) this.undo();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.setPaused(false);
    this.cancelDrag();
    this.clearStatus();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.clearStatus();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.setPaused(false);
    this.cancelDrag();
    this.clearStatus();
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (target < 1) return;
    if (!this.session.goTo(target)) {
      this.toast("Clear the campaign to unlock endless levels.");
      return;
    }
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.clearStatus();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelDrag();
    this.clearStatus();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVEL_COUNT} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  jumpToMode(mode: BlockShiftMode): void {
    const entry = blockShiftCampaign.levels.find((level) => level.data.mode === mode);
    if (!entry) return;
    if (!this.session.canNavigate(entry.index)) {
      this.toast(`Clear level ${entry.index - 1} to unlock ${MODES[mode].label}.`);
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
    this.session.cheatJump(entry.index);
    this.clearStatus();
    this.renderAll();
    this.updateHud();
  }

  cycleSelection(): void {
    if (this.isFrozen()) return;
    this.session.cycleSelection();
    this.renderAll();
  }

  undo(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) {
      this.toast("Nothing to undo.");
      return;
    }
    this.renderAll();
    this.updateHud();
  }

  get hintOn(): boolean {
    return this.session.hintOn;
  }

  get ghostOn(): boolean {
    return this.session.ghostOn;
  }

  toggleHint(): void {
    const on = this.session.toggleHint();
    this.renderAll();
    this.toast(on ? "Hint path shown." : "Hint path hidden.");
  }

  toggleGhost(): void {
    const on = this.session.toggleGhost();
    this.renderAll();
    this.toast(on ? "Target outline shown." : "Target outline hidden.");
  }

  autoStep(): void {
    if (this.isFrozen()) return;
    if (!this.session.autoStep()) {
      this.toast("No hint move available.");
      return;
    }
    this.renderAll();
    this.updateHud();
  }

  addLimit(): void {
    this.session.addLimit(20);
    this.toast("Move limit +20.");
    this.updateHud();
  }

  solveNow(): void {
    if (this.isFrozen()) return;
    this.session.solveNow();
    this.renderAll();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", (event: KeyboardEvent) => this.handleKey(event));
    this.input.on("pointermove", (pointer: Phaser.Input.Pointer) => this.pointerMove(pointer));
    this.input.on("pointerup", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
    this.input.on("pointerupoutside", (pointer: Phaser.Input.Pointer) => this.pointerUp(pointer));
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.shell.isDialogOpen()) return;
    // While paused only restart makes sense; the shell overlay owns the rest.
    if (this.shell.isPaused() && event.code !== "KeyR") return;
    let handled = true;
    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.moveSelected(-1, 0);
        break;
      case "ArrowDown":
      case "KeyS":
        this.moveSelected(1, 0);
        break;
      case "ArrowLeft":
      case "KeyA":
        this.moveSelected(0, -1);
        break;
      case "ArrowRight":
      case "KeyD":
        this.moveSelected(0, 1);
        break;
      case "Tab":
        this.cycleSelection();
        break;
      case "KeyZ":
        this.undo();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyH":
        this.hooks.onHelp();
        break;
      case "KeyC":
        this.hooks.onCheats();
        break;
      case "BracketLeft":
        this.goLevel(-1);
        break;
      case "BracketRight":
        this.goLevel(1);
        break;
      default:
        handled = false;
    }
    if (handled) event.preventDefault();
  }

  private padMove(direction: "up" | "down" | "left" | "right"): void {
    const delta: Record<typeof direction, readonly [number, number]> = {
      up: [-1, 0],
      down: [1, 0],
      left: [0, -1],
      right: [0, 1],
    };
    const [dr, dc] = delta[direction];
    this.moveSelected(dr, dc);
  }

  private moveSelected(dr: number, dc: number): void {
    if (this.isFrozen()) return;
    const steps = this.session.moveSelected(dr, dc);
    if (steps > 0) {
      this.renderAll();
      this.updateHud();
    }
  }

  private pointerDown(id: string, pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.session.select(id);
    const container = this.pieceNodes.get(id);
    if (!container) return;
    const pending = this.slideTweens.get(id);
    if (pending) {
      pending.stop();
      this.slideTweens.delete(id);
      const at = this.session.board[id];
      if (at) {
        container.setPosition(
          this.metrics.gridX + at.c * this.metrics.cell,
          this.metrics.gridY + at.r * this.metrics.cell,
        );
      }
    }
    const ranges = { up: 0, down: 0, left: 0, right: 0 };
    const at = this.session.board[id];
    if (at) {
      for (const anchor of this.session.anchorTargets()) {
        if (anchor.dr === -1) ranges.up = Math.max(ranges.up, at.r - anchor.r);
        if (anchor.dr === 1) ranges.down = Math.max(ranges.down, anchor.r - at.r);
        if (anchor.dc === -1) ranges.left = Math.max(ranges.left, at.c - anchor.c);
        if (anchor.dc === 1) ranges.right = Math.max(ranges.right, anchor.c - at.c);
      }
    }
    this.drag = {
      id,
      pointerId: pointer.id,
      startX: pointer.x,
      startY: pointer.y,
      cell: this.metrics.cell,
      axis: null,
      offset: 0,
      ranges,
      container,
      baseX: container.x,
      baseY: container.y,
      moved: false,
    };
    this.renderMarkers();
  }

  private pointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const dx = pointer.x - drag.startX;
    const dy = pointer.y - drag.startY;
    if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
    if (!drag.moved) return;
    drag.axis = Math.abs(dx) >= Math.abs(dy) ? "x" : "y";
    drag.offset =
      drag.axis === "x"
        ? Phaser.Math.Clamp(dx, -drag.ranges.left * drag.cell, drag.ranges.right * drag.cell)
        : Phaser.Math.Clamp(dy, -drag.ranges.up * drag.cell, drag.ranges.down * drag.cell);
    drag.container.setPosition(
      drag.baseX + (drag.axis === "x" ? drag.offset : 0),
      drag.baseY + (drag.axis === "y" ? drag.offset : 0),
    );
    drag.container.setDepth(30);
  }

  private pointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    this.drag = null;
    const axis = drag.axis;
    const steps = Math.round(drag.offset / drag.cell);
    if (!drag.moved || axis === null || steps === 0) {
      this.renderAll();
      return;
    }
    const dr = axis === "y" ? Math.sign(steps) : 0;
    const dc = axis === "x" ? Math.sign(steps) : 0;
    this.session.applySteps(drag.id, dr, dc, Math.abs(steps));
    this.renderAll();
    this.updateHud();
  }

  private cancelDrag(): void {
    if (!this.drag) return;
    this.drag.container.setDepth(3);
    this.drag = null;
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.drag = null;

    const margin = Math.max(6, Math.min(14, Math.round(Math.min(width, height) * 0.02)));
    const availW = Math.max(160, width - margin * 2);
    const availH = Math.max(160, height - margin * 2);
    const compact = availH < 430;
    const pad = compact ? 6 : 8;
    const hudH = compact ? 32 : 40;
    const statusH = compact ? 18 : 22;
    const gap = compact ? 6 : 8;

    const winW = Math.min(availW, 420);
    const innerW = winW - pad * 2;
    const reserved = TITLE_H + 16 + hudH + gap * 2 + statusH;
    const boardAvailH = Math.max(60, availH - reserved);
    const cell = Math.max(
      10,
      Math.floor(Math.min((innerW - 12) / COLS, boardAvailH / ROWS, 84)),
    );
    const boardW = cell * COLS + 12;
    const boardH = cell * ROWS + 12;
    const winH = Math.min(availH, TITLE_H + 16 + hudH + gap * 2 + boardH + statusH);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + Math.max(0, (availH - winH) / 2));

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + pad;
    const hudY = titleY + TITLE_H + 8;
    const statusY = winY + winH - 4 - statusH;
    const boardX = winX + Math.round((winW - boardW) / 2);
    const boardY = hudY + hudH + gap;

    const wellGap = 6;
    const wellCount = innerW >= 300 ? 3 : 2;
    const wellW = Math.floor((innerW - wellGap * (wellCount - 1)) / wellCount);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    this.metrics = {
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      innerX,
      innerW,
      wells,
      boardX,
      boardY,
      boardW,
      boardH,
      gridX: boardX + 6,
      gridY: boardY + 6,
      cell,
      statusY,
      statusH,
    };

    this.titleText?.setPosition(titleX + 24, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 4 : 3));
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 15 : 12));
    });

    this.drawChrome();
    this.drawBoard();
    this.drawExit();
    this.renderAll();
  }

  private drawChrome(): void {
    const g = this.chromeGfx;
    if (!g) return;
    const m = this.metrics;
    g.clear();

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

    // Navy title bar with a stamped slab icon and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, m.titleX + 10, m.titleY + Math.floor(TITLE_H / 2), 2);

    // HUD wells: moves, par and time.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Status line under the tray.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawBoard(): void {
    const g = this.boardGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;

    // Sunken tray: silver lip, dark well interior.
    wellRect(g, m.boardX, m.boardY, m.boardW, m.boardH, COL.tray, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Empty cells are dark sockets with a navy lower lip.
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        bevelRect(g, m.gridX + col * m.cell, m.gridY + row * m.cell, m.cell, m.cell, {
          raised: false,
          fill: COL.socket,
          light: COL.socketLip,
          dark: COL.socket,
          thickness: 1,
        });
      }
    }

    // Grid seams: a dark groove with a navy lip on every cell boundary.
    for (let col = 1; col < COLS; col += 1) {
      const x = m.gridX + col * m.cell;
      pixelRect(g, x - 1, m.gridY, 1, ROWS * m.cell, COL.seam);
      pixelRect(g, x, m.gridY, 1, ROWS * m.cell, COL.socketLip);
    }
    for (let row = 1; row < ROWS; row += 1) {
      const y = m.gridY + row * m.cell;
      pixelRect(g, m.gridX, y - 1, COLS * m.cell, 1, COL.seam);
      pixelRect(g, m.gridX, y, COLS * m.cell, 1, COL.socketLip);
    }
  }

  private drawExit(): void {
    const g = this.exitGfx;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    // Exit chute in the bottom-middle: a framed mouth with two up chevrons.
    const doorW = m.cell * 2;
    const doorX = m.gridX + m.cell;
    const doorY = m.gridY + ROWS * m.cell - 2;
    const doorH = 8;
    pixelRect(g, doorX, doorY, doorW, doorH, COL.titleDeep);
    pixelRect(g, doorX, doorY, doorW, 1, COL.rewardDeep);
    pixelRect(g, doorX, doorY + doorH - 1, doorW, 1, COL.rewardDeep);
    pixelRect(g, doorX, doorY, 1, doorH, COL.rewardDeep);
    pixelRect(g, doorX + doorW - 1, doorY, 1, doorH, COL.rewardDeep);
    for (const cx of [doorX + Math.floor(doorW / 3), doorX + Math.floor((doorW * 2) / 3)]) {
      fillPolygon(
        g,
        [
          [cx - 4, doorY + 7],
          [cx + 4, doorY + 7],
          [cx, doorY + 3],
        ],
        COL.reward,
      );
      pixelRect(g, cx - 1, doorY + 5, 2, 2, COL.rewardDeep);
    }
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.drawGoal();
    this.drawGhost();
    this.renderPieces();
    this.renderMarkers();
    this.refreshStatus();
  }

  private goalRects(): WellBox[] {
    const { gridX, gridY, cell } = this.metrics;
    if (this.session.mode === "pro") {
      return [
        { x: gridX + cell, y: gridY + 3 * cell, w: 2 * cell, h: cell },
        { x: gridX + cell, y: gridY + 4 * cell, w: 2 * cell, h: cell },
      ];
    }
    return [{ x: gridX + cell, y: gridY + 3 * cell, w: 2 * cell, h: 2 * cell }];
  }

  private drawGoal(): void {
    const g = this.goalGfx;
    if (!g) return;
    const { cell } = this.metrics;
    const won = this.session.winner === 1;
    const color = won ? COL.ok : COL.reward;
    g.clear();
    for (const rect of this.goalRects()) {
      ditherFill(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, COL.socket, color, DITHER.check25, 2);
      this.dashedRect(
        g,
        rect.x + 1,
        rect.y + 1,
        rect.w - 2,
        rect.h - 2,
        color,
        Math.max(4, Math.floor(cell * 0.14)),
        Math.max(3, Math.floor(cell * 0.1)),
      );
    }
  }

  private drawGhost(): void {
    const g = this.ghostGfx;
    if (!g) return;
    g.clear();
    if (!this.session.ghostOn) return;
    const { cell } = this.metrics;
    const dash = Math.max(3, Math.floor(cell * 0.1));
    const gap = Math.max(2, Math.floor(cell * 0.07));
    for (const rect of this.goalRects()) {
      this.dashedRect(g, rect.x + 2, rect.y + 2, rect.w - 4, rect.h - 4, COL.hint, dash, gap);
    }
  }

  private renderPieces(): void {
    const previous = new Map<string, { x: number; y: number }>();
    for (const [id, node] of this.pieceNodes) previous.set(id, { x: node.x, y: node.y });
    this.stopSlideTweens();
    this.piecesLayer?.removeAll(true);
    this.pieceNodes.clear();
    if (!this.piecesLayer) return;

    for (const piece of this.session.pieces) {
      const at = this.session.board[piece.id];
      if (!at) continue;
      const x = this.metrics.gridX + at.c * this.metrics.cell;
      const y = this.metrics.gridY + at.r * this.metrics.cell;
      const container = this.add.container(x, y);
      this.drawPiece(container, piece, this.metrics.cell);
      const hit = this.add
        .rectangle(
          (piece.w * this.metrics.cell) / 2,
          (piece.h * this.metrics.cell) / 2,
          piece.w * this.metrics.cell,
          piece.h * this.metrics.cell,
          0xffffff,
          0.001,
        )
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.pointerDown(piece.id, pointer));
      container.add(hit);
      this.piecesLayer.add(container);
      this.pieceNodes.set(piece.id, container);

      // One-cell slides settle with a short stepped tween; bigger jumps snap.
      const from = previous.get(piece.id);
      if (
        from &&
        (from.x !== x || from.y !== y) &&
        Math.abs(from.x - x) + Math.abs(from.y - y) <= this.metrics.cell + 1
      ) {
        container.setPosition(from.x, from.y);
        const tween = this.tweens.add({
          targets: container,
          x,
          y,
          duration: 90,
          ease: steppedEase,
          onComplete: () => this.slideTweens.delete(piece.id),
        });
        this.slideTweens.set(piece.id, tween);
      }
    }
  }

  private stopSlideTweens(): void {
    for (const tween of this.slideTweens.values()) tween.stop();
    this.slideTweens.clear();
  }

  private shadeFor(piece: PieceDef): SlabShade {
    const ordinal = Number.parseInt(piece.id.replace(/^\D+/, ""), 10);
    const index = Number.isFinite(ordinal) ? ordinal : 0;
    if (piece.kind === "R" || piece.kind === "O") {
      return TARGET_SHADES[index % TARGET_SHADES.length] ?? TARGET_SHADES[0];
    }
    if (piece.kind === "S") {
      return SQUARE_SHADES[index % SQUARE_SHADES.length] ?? SQUARE_SHADES[0];
    }
    return OBSTACLE_SHADES[index % OBSTACLE_SHADES.length] ?? OBSTACLE_SHADES[0];
  }

  private drawPiece(container: Phaser.GameObjects.Container, piece: PieceDef, cell: number): void {
    const g = this.add.graphics();
    const inset = Math.max(2, Math.min(4, Math.floor(cell * 0.06)));
    const w = piece.w * cell - inset * 2;
    const h = piece.h * cell - inset * 2;
    if (w <= 4 || h <= 4) {
      container.add(g);
      return;
    }
    const shade = this.shadeFor(piece);
    const t = Math.max(1, Math.min(3, Math.floor(Math.min(w, h) / 10)));

    // Contact shadow: one dark step under the slab, no blur.
    pixelRect(g, inset + 1, inset + 2, w, h, COL.socket);
    bevelRect(g, inset, inset, w, h, {
      fill: shade.fill,
      light: shade.light,
      dark: shade.dark,
      thickness: t,
    });

    // Inner keyline keeps the face reading as a chunky VGA tile.
    if (w > t * 4 && h > t * 4) {
      pixelRect(g, inset + t, inset + t, w - t * 2, 1, shade.light);
      pixelRect(g, inset + t, inset + h - t - 1, w - t * 2, 1, shade.dark);
    }

    // Corner nicks: one dark pixel step cut out of each corner.
    const nick = Math.max(1, t);
    for (const [nx, ny] of [
      [inset, inset],
      [inset + w - nick, inset],
      [inset, inset + h - nick],
      [inset + w - nick, inset + h - nick],
    ] as const) {
      pixelRect(g, nx, ny, nick, nick, COL.socket);
    }

    this.drawPieceMark(g, piece, shade, inset, w, h);
    if (this.session.selected === piece.id) {
      this.drawBrackets(g, inset - 1, inset - 1, w + 2, h + 2, VGA.white);
    }
    container.add(g);
  }

  private drawPieceMark(
    g: Phaser.GameObjects.Graphics,
    piece: PieceDef,
    shade: SlabShade,
    inset: number,
    w: number,
    h: number,
  ): void {
    const cx = inset + Math.floor(w / 2);
    const cy = inset + Math.floor(h / 2);
    if (piece.shape === "tri") {
      const half = Math.max(3, Math.floor(Math.min(w, h) * 0.22));
      fillPolygon(
        g,
        [
          [cx - half, cy + half],
          [cx + half, cy + half],
          [cx, cy - half],
        ],
        shade.ink,
      );
      pixelRect(g, cx - 1, cy - half + 2, 2, 2, shade.light);
      return;
    }
    if (piece.shape === "dot") {
      const size = Math.max(4, Math.floor(Math.min(w, h) * 0.44));
      ditherFill(g, cx - Math.floor(size / 2), cy - Math.floor(size / 2), size, size, shade.fill, shade.ink, DITHER.check50, 2);
      return;
    }
    if (piece.shape === "vbar") {
      const grooveW = Math.max(2, Math.floor(w * 0.3));
      const span = h - 12;
      if (span > 2) {
        pixelRect(g, cx - Math.floor(grooveW / 2), inset + 6, grooveW, span, shade.ink);
        pixelRect(g, cx - Math.floor(grooveW / 2), inset + 6, 1, span, shade.light);
      }
      return;
    }
    const grooveH = Math.max(2, Math.floor(h * 0.3));
    const span = w - 12;
    if (span > 2) {
      pixelRect(g, inset + 6, cy - Math.floor(grooveH / 2), span, grooveH, shade.ink);
      pixelRect(g, inset + 6, cy - Math.floor(grooveH / 2), span, 1, shade.light);
    }
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness = 2,
  ): void {
    const len = Math.max(4, Math.min(10, Math.floor(Math.min(w, h) * 0.28)));
    const t = Math.max(1, Math.min(thickness, Math.floor(Math.min(w, h) / 2)));
    if (t < 1) return;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + w - len, y, len, t, color);
    pixelRect(g, x + w - t, y, t, len, color);
    pixelRect(g, x, y + h - t, len, t, color);
    pixelRect(g, x, y + h - len, t, len, color);
    pixelRect(g, x + w - len, y + h - t, len, t, color);
    pixelRect(g, x + w - t, y + h - len, t, len, color);
  }

  private renderMarkers(): void {
    this.markersLayer?.removeAll(true);
    if (!this.markersLayer) return;
    const piece = this.session.byId[this.session.selected];
    if (!piece) return;
    const { gridX, gridY, cell } = this.metrics;
    const markerGfx = this.add.graphics();
    this.markersLayer.add(markerGfx);

    for (const anchor of this.session.over ? [] : this.session.anchorTargets()) {
      const x = gridX + anchor.c * cell + 4;
      const y = gridY + anchor.r * cell + 4;
      const w = piece.w * cell - 8;
      const h = piece.h * cell - 8;
      ditherFill(markerGfx, x, y, w, h, COL.socket, COL.ok, DITHER.check25, 2);
      this.drawBrackets(markerGfx, x, y, w, h, COL.ok, 1);

      const marker = this.add
        .rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      marker.on("pointerdown", () => {
        if (this.isFrozen()) return;
        this.session.gotoAnchor(anchor.r, anchor.c);
        this.renderAll();
        this.updateHud();
      });
      this.markersLayer.add(marker);
    }

    if (this.session.hintOn) {
      const hint = this.session.hintMove();
      const at = hint ? this.session.board[hint.id] : undefined;
      const hintPiece = hint ? this.session.byId[hint.id] : undefined;
      if (hint && at && hintPiece) {
        const x = gridX + (at.c + hint.dc) * cell + 5;
        const y = gridY + (at.r + hint.dr) * cell + 5;
        const w = hintPiece.w * cell - 10;
        const h = hintPiece.h * cell - 10;
        ditherFill(markerGfx, x, y, w, h, COL.socket, COL.hint, DITHER.check50, 2);
        this.drawBrackets(markerGfx, x, y, w, h, COL.hint, 2);

        const marker = this.add
          .rectangle(x + w / 2, y + h / 2, w, h, 0xffffff, 0.001)
          .setInteractive({ useHandCursor: true });
        marker.on("pointerdown", () => {
          if (this.isFrozen()) return;
          this.session.selected = hint.id;
          this.session.applySteps(hint.id, hint.dr, hint.dc, 1);
          this.renderAll();
          this.updateHud();
        });
        this.markersLayer.add(marker);

        const node = this.pieceNodes.get(hint.id);
        if (node) {
          this.hintTween = this.tweens.add({
            targets: node,
            alpha: 0.55,
            duration: 320,
            ease: steppedEase,
            yoyo: true,
            repeat: -1,
          });
        }
      }
    }
  }

  private dashedRect(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    dash: number,
    gap: number,
  ): void {
    const segment = dash + gap;
    for (let offset = 0; offset < w; offset += segment) {
      const length = Math.min(dash, w - offset);
      pixelLine(graphics, x + offset, y, x + offset + length - 1, y, color, 2);
      pixelLine(graphics, x + offset, y + h - 2, x + offset + length - 1, y + h - 2, color, 2);
    }
    for (let offset = 0; offset < h; offset += segment) {
      const length = Math.min(dash, h - offset);
      pixelLine(graphics, x, y + offset, x, y + offset + length - 1, color, 2);
      pixelLine(graphics, x + w - 2, y + offset, x + w - 2, y + offset + length - 1, color, 2);
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level =
      session.levelIndex > CAMPAIGN_LEVEL_COUNT
        ? `E${session.levelIndex - CAMPAIGN_LEVEL_COUNT}`
        : `${session.levelIndex}/${CAMPAIGN_LEVEL_COUNT}`;
    this.shell.setChip("level", level);
    this.shell.setChip("mode", MODES[session.mode].label);
    this.shell.setChip("moves", `${session.moves}/${session.limit}`);
    this.shell.setChip("par", session.par === null ? "\u2014" : String(session.par));
    this.shell.setChip("best", session.best > 0 ? String(session.best) : "\u2014");
    this.shell.setChip("time", formatTime(session.timeSec));

    this.hudValues[0]
      ?.setText(`${session.moves}/${session.limit}`)
      .setColor(hex(session.moves >= session.limit ? COL.bad : COL.ink));
    this.hudValues[1]?.setText(session.par === null ? "\u2014" : String(session.par));
    this.hudValues[2]?.setText(formatTime(session.timeSec));
    this.titleMeta?.setText(`LV ${level}`);
  }

  private defaultStatus(): string {
    if (this.shell.isPaused()) return "PAUSED - P TO RESUME";
    if (this.shell.isDialogOpen()) return "DIALOG OPEN";
    if (this.session.winner === 1) return "PUZZLE SOLVED - WELL DONE";
    if (this.session.winner === 0) return "OUT OF MOVES - Z UNDO / R RETRY";
    return this.session.mode === "pro"
      ? "FILL THE EXIT WITH BOTH BARS"
      : "BRING THE TARGET TO THE EXIT";
  }

  private refreshStatus(): void {
    const message = this.statusMessage || this.defaultStatus();
    this.statusText?.setText(message);
    this.statusText?.setColor(hex(this.statusMessage ? COL.ink : COL.muted));
  }

  private toast(message: string): void {
    this.statusMessage = message;
    this.statusTimer?.remove(false);
    this.statusTimer = this.time.delayedCall(1800, () => {
      this.statusTimer = null;
      this.statusMessage = "";
      this.refreshStatus();
    });
    this.refreshStatus();
  }

  private clearStatus(): void {
    this.statusTimer?.remove(false);
    this.statusTimer = null;
    this.statusMessage = "";
    this.refreshStatus();
  }

  private handleResult(result: BlockShiftResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(380, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const campaignCleared = result.won && level === CAMPAIGN_LEVEL_COUNT;
      const title = result.cheated
        ? "Solved with cheat"
        : result.won
          ? campaignCleared
            ? "Campaign complete!"
            : "Level complete"
          : "Out of moves";
      const lines: string[] = [
        `${MODES[this.session.mode].label} - Level ${level} - ${result.moves}/${result.limit} moves`,
        `PAR ${result.par ?? "\u2014"} - Time ${formatTime(result.timeSec)} - Best ${this.session.best || "\u2014"}`,
      ];
      if (result.cheated) lines.push("Cheat run: progress and best score were not saved.");
      else if (result.best) lines.push("New best move count!");
      if (campaignCleared) lines.push("Level 101+ endless mode is unlocked.");
      this.shell.showDialog("result", {
        title,
        body: h(
          "div",
          {},
          ...lines.map((line) => h("p", { text: line })),
        ),
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: campaignCleared ? "Start endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
