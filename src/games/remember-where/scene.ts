/*
 * Phaser view for remember-where. Rules, the memorize clock and campaign
 * state live in logic.ts/session.ts; this file draws the OS 9x memory window -
 * a silver frame on a dithered teal desktop, sunken cell wells that flip to
 * bright VGA tiles during the show phase, beveled tray slots and HUD wells -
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
  fillPolygon,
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
import { PREDEFINED_LEVELS, type ShapeId } from "./logic";
import {
  RememberSession,
  type CheatKey,
  type GameEvent,
  type GameMode,
  type GameOverResult,
} from "./session";

const C = cartridge("remember-where");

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
  cursor: VGA.yellow,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: C.danger,
  badDeep: MIX.deepMaroon,
  reward: C.reward,
  accent: C.accent,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "remember-where-desktop";
const TITLE_H = 22;
const HUD_LABELS = ["LEVEL", "FOUND", "LIVES", "SCORE"] as const;

/** Stamped chip icon for the title bar. */
const TITLE_ICON: readonly string[] = ["#.#.#", "#####", "#.#.#", "#####", "#.#.#"];

/** Seven-wide heart used for the lives well. */
const HEART: readonly string[] = [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."];

const SHAPE_COLORS = new Map<ShapeId, number>([
  ["circle", VGA.red],
  ["square", VGA.yellow],
  ["triangle", VGA.lime],
  ["diamond", VGA.cyan],
  ["hexagon", VGA.magenta],
  ["ring", VGA.blue],
]);

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface CellNode {
  container: Phaser.GameObjects.Container;
  /** Invisible interactive rectangle; all cell visuals live in `gfx`. */
  hit: Phaser.GameObjects.Rectangle;
  gfx: Phaser.GameObjects.Graphics;
  hitArea: Phaser.Geom.Rectangle;
}

interface TrayNode {
  id: ShapeId;
  container: Phaser.GameObjects.Container;
  gfx: Phaser.GameObjects.Graphics;
  hitArea: Phaser.Geom.Rectangle;
  size: number;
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
  timerY: number;
  timerH: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  boardPad: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  statusY: number;
  statusH: number;
}

interface FlashState {
  index: number;
  kind: "hint" | "bad";
  step: number;
}

export interface RememberSceneActions {
  openHelp(): void;
  openCheats(): void;
  openMenu(): void;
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
    timerY: 0,
    timerH: 10,
    boardX: 0,
    boardY: 0,
    boardW: 800,
    boardH: 400,
    boardPad: 10,
    trayX: 0,
    trayY: 0,
    trayW: 800,
    trayH: 56,
    statusY: 0,
    statusH: 22,
  };
}

function shapeNumber(shape: ShapeId): number {
  return SHAPE_COLORS.get(shape) ?? VGA.white;
}

/** Ink that stays readable on a bright VGA tile. */
function inkFor(color: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? VGA.black : VGA.white;
}

/** Shape glyphs from the pixel kit: no smooth circles or rounded rects. */
function drawShape(
  g: Phaser.GameObjects.Graphics,
  shape: ShapeId,
  radius: number,
  color: number,
  thickness = 2,
): void {
  const r = Math.max(3, Math.round(radius));
  switch (shape) {
    case "circle":
      pixelEllipse(g, 0, 0, r, r, color);
      break;
    case "square":
      pixelRect(g, -r, -r, r * 2, r * 2, color);
      break;
    case "triangle": {
      const points: ReadonlyArray<readonly [number, number]> = [
        [0, -r],
        [r, r],
        [-r, r],
      ];
      fillPolygon(g, points, color);
      break;
    }
    case "diamond": {
      const points: ReadonlyArray<readonly [number, number]> = [
        [0, -r],
        [r, 0],
        [0, r],
        [-r, 0],
      ];
      fillPolygon(g, points, color);
      break;
    }
    case "hexagon": {
      const points: Array<readonly [number, number]> = [];
      for (let index = 0; index < 6; index += 1) {
        const angle = (Math.PI / 3) * index - Math.PI / 2;
        points.push([Math.round(Math.cos(angle) * r), Math.round(Math.sin(angle) * r)]);
      }
      fillPolygon(g, points, color);
      break;
    }
    case "ring":
      pixelEllipseOutline(g, 0, 0, r, r, color, thickness);
      break;
  }
}

/** Phaser view for remember-where; rules and campaign state live in logic/session. */
export class RememberWhereScene extends Phaser.Scene {
  readonly session: RememberSession;
  private readonly shell: GameShell;
  private readonly actions: RememberSceneActions;
  private readonly cells: CellNode[] = [];
  private readonly trayNodes = new Map<ShapeId, TrayNode>();
  private boardOrigin: BoardOrigin = { left: 0, top: 0, cell: 64 };
  private boardKey = "";
  private selected: ShapeId | null = null;
  private cursor = 0;
  private padsVisible = false;
  private ready = false;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private timerGfx: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private trayLayer: Phaser.GameObjects.Container | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private metrics: Metrics = defaultMetrics();
  private flash: FlashState | null = null;
  private boardFlash = false;
  private timerVisible = false;
  private toastTween: Phaser.Tweens.Tween | null = null;

  private readonly handleVisibility = (): void => {
    if (document.hidden) this.session.setSuspended(true);
    else this.session.setSuspended(this.shell.isPaused() || this.shell.isDialogOpen());
  };

  constructor(shell: GameShell, actions: RememberSceneActions) {
    super("remember-where");
    this.shell = shell;
    this.actions = actions;
    this.session = new RememberSession({
      onChange: () => this.handleChange(),
      onEvent: (event) => this.handleEvent(event),
      onToast: (message) => this.toast(message),
      onRoundStart: () => this.handleChange(),
      onGameOver: (result) => this.showGameOver(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);

    this.desktop = this.add
      .tileSprite(0, 0, 10, 10, patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2))
      .setOrigin(0, 0)
      .setDepth(-1);

    this.chromeGfx = this.add.graphics();
    this.boardLayer = this.add.container(0, 0);
    this.trayLayer = this.add.container(0, 0);
    this.hudGfx = this.add.graphics();
    this.timerGfx = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "REMEMBER.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    for (const label of HUD_LABELS) {
      this.hudLabels.push(
        this.add.text(0, 0, label, pixelTextStyle(12, hex(COL.muted), { bold: true })).setOrigin(0, 0),
      );
      this.hudValues.push(
        this.add.text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" })).setOrigin(0, 0),
      );
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(COL.ink), { bold: true }),
        backgroundColor: hex(0xffffe1),
        padding: { left: 10, right: 10, top: 6, bottom: 6 },
        align: "center",
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setAlpha(0);

    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.shell.setPadsVisible(this.padsVisible);
    this.ready = true;
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    document.addEventListener("visibilitychange", this.handleVisibility);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      document.removeEventListener("visibilitychange", this.handleVisibility);
      this.input.keyboard?.removeAllListeners();
    });
    this.handleChange();
  }

  update(): void {
    this.session.setSuspended(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();
    this.readPad();
    this.drawTimer();
  }

  /* ---------- public controls used by index.ts ---------- */

  startRun(mode: GameMode): void {
    this.shell.hideDialog("result");
    this.selected = null;
    this.session.startRun(mode);
  }

  restartRun(): void {
    this.shell.hideDialog("result");
    this.selected = null;
    this.session.restart();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.selected = null;
    this.session.newGame();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.selected = null;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${PREDEFINED_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    this.session.setSuspended(paused);
  }

  toggleCheat(key: CheatKey): boolean {
    const enabled = this.session.setCheat(key);
    this.render();
    return enabled;
  }

  addLife(): void {
    this.session.addLife();
  }

  solveRound(): boolean {
    return this.session.solveRound();
  }

  skipRound(): boolean {
    return this.session.skipRound();
  }

  hint(): void {
    const result = this.session.hint(this.selected ?? undefined);
    if (!result) {
      this.toast("Hints are available while placing shapes");
      return;
    }
    const grid = this.session.grid;
    const row = Math.floor(result.cell / grid) + 1;
    const col = (result.cell % grid) + 1;
    this.toast(`${result.shape} belongs at row ${row}, column ${col}`);
    this.startFlash(result.cell, "hint");
  }

  /* ---------- shell / session wiring ---------- */

  private handleChange(): void {
    if (!this.ready) return;
    const boardChanged = this.syncBoard();
    const trayChanged = this.syncTray();
    if (boardChanged || trayChanged) this.layout();
    else this.render();
    this.updateHud();
  }

  private syncBoard(): boolean {
    const round = this.session.round;
    const grid = round?.grid ?? 4;
    const key = `${round?.levelNum ?? 0}:${grid}`;
    if (key === this.boardKey) return false;
    this.boardKey = key;
    this.buildCells(grid);
    return true;
  }

  private buildCells(grid: number): void {
    for (const node of this.cells) node.container.destroy(true);
    this.cells.length = 0;
    const layer = this.boardLayer;
    if (!layer) return;
    for (let index = 0; index < grid * grid; index += 1) {
      const hitArea = new Phaser.Geom.Rectangle(0, 0, 10, 10);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);
      hit.on("pointerdown", () => this.handleCell(index));
      const gfx = this.add.graphics();
      const container = this.add.container(0, 0, [hit, gfx]);
      layer.add(container);
      this.cells.push({ container, hit, gfx, hitArea });
    }
    this.cursor = Math.floor((grid * grid) / 2);
  }

  /* Reconciles tray nodes by id: existing nodes survive selection changes and
     the pointer event that started a drag, only resolved shapes are removed. */
  private syncTray(): boolean {
    const layer = this.trayLayer;
    if (!layer) return false;
    const ids = this.session.tray;
    let changed = false;
    if (this.selected && !ids.includes(this.selected)) this.selected = null;

    for (const [id, node] of [...this.trayNodes]) {
      if (ids.includes(id)) continue;
      node.container.destroy(true);
      this.trayNodes.delete(id);
      changed = true;
    }

    for (const id of ids) {
      if (this.trayNodes.has(id)) continue;
      const gfx = this.add.graphics();
      const container = this.add.container(0, 0, [gfx]);
      const hitArea = new Phaser.Geom.Rectangle(-22, -22, 44, 44);
      container.setInteractive(hitArea, Phaser.Geom.Rectangle.Contains);
      container.on("pointerdown", () => this.selectTray(id));
      this.input.setDraggable(container);
      container.on("dragstart", () => {
        layer.bringToTop(container);
        container.setScale(1.12);
      });
      container.on("drag", (pointer: Phaser.Input.Pointer, dragX: number, dragY: number) => {
        container.setPosition(dragX, dragY);
        this.pointCursor(pointer);
      });
      container.on("dragend", (pointer: Phaser.Input.Pointer) => {
        container.setScale(1);
        this.selected = id;
        const cell = this.cellAt(pointer);
        if (cell === null) {
          this.layout();
          return;
        }
        this.cursor = cell;
        /* Deferred so Phaser finishes its drag bookkeeping before nodes change. */
        this.time.delayedCall(0, () => {
          this.tryPlace(cell);
          this.layout();
        });
      });
      layer.add(container);
      this.trayNodes.set(id, { id, container, gfx, hitArea, size: 44 });
      changed = true;
    }
    return changed;
  }

  private layout(): void {
    if (!this.ready) return;
    const width = this.scale.width;
    const height = this.scale.height;
    const grid = this.session.round?.grid ?? 4;
    const padReserve = this.padsVisible ? 118 : 12;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(220, height - padReserve - margin * 2);
    const winW = Math.max(260, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 640);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(120, winY + winH - 10 - innerY);

    const compact = innerH < 340;
    const hudH = compact ? 36 : 44;
    const statusH = compact ? 18 : 22;
    const gap = Math.max(6, Math.min(10, Math.round(innerH * 0.02)));
    const hudY = innerY;
    const statusY = innerY + innerH - statusH;
    const timerY = hudY + hudH + 4;
    const timerH = 10;
    const trayH = Math.max(48, Math.min(68, Math.round(innerH * 0.16)));
    const trayY = statusY - gap - trayH;
    const boardY = timerY + timerH + gap;
    const boardH = Math.max(80, trayY - gap - boardY);

    const wellGap = 6;
    const wellW = Math.floor((innerW - wellGap * 3) / 4);
    const wells: WellBox[] = [];
    for (let index = 0; index < 4; index += 1) {
      wells.push({ x: innerX + index * (wellW + wellGap), y: hudY, w: wellW, h: hudH });
    }

    const boardPad = Math.max(8, Math.min(14, Math.round(Math.min(innerW, boardH) * 0.03)));
    const cell = Math.max(
      16,
      Math.min(
        132,
        Math.floor(
          Math.min((innerW - boardPad * 2) / grid, (boardH - boardPad * 2) / grid),
        ),
      ),
    );
    const gridSize = cell * grid;
    const gridX = innerX + Math.round((innerW - gridSize) / 2);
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
      timerY,
      timerH,
      boardX: innerX,
      boardY,
      boardW: innerW,
      boardH,
      boardPad,
      trayX: innerX,
      trayY,
      trayW: innerW,
      trayH,
      statusY,
      statusH,
    };
    this.boardOrigin = { left: gridX, top: gridY, cell };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.hudLabels.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 4 : 3));
    });
    this.hudValues.forEach((text, index) => {
      const well = wells[index];
      if (!well) return;
      text.setFontSize(hudH >= 40 ? 24 : 16);
      text.setPosition(well.x + 6, well.y + (hudH >= 40 ? 17 : 15));
    });
    this.statusText?.setPosition(innerX + 8, statusY + Math.floor(statusH / 2));
    this.toastText?.setPosition(width / 2, statusY + Math.floor(statusH / 2));

    const hitSize = Math.max(10, cell - 4);
    this.cells.forEach((node, index) => {
      const center = this.cellCenter(index);
      node.container.setPosition(Math.round(center.x), Math.round(center.y));
      node.hitArea.setTo(0, 0, hitSize, hitSize);
      node.hit.setSize(hitSize, hitSize);
      const input = node.hit.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(hitSize, hitSize);
    });

    this.layoutTray();
    this.drawChrome();
    this.render();
    this.drawHudContent();
    this.drawTimer();
  }

  private layoutTray(): void {
    const ids = this.session.tray;
    const count = ids.length;
    if (count === 0) return;
    const m = this.metrics;
    const gap = 8;
    const slotMax = Math.max(32, Math.min(52, m.trayH - 12));
    const slot = Math.max(28, Math.min(slotMax, Math.floor((m.trayW - 16 - (count - 1) * gap) / count)));
    const total = count * slot + (count - 1) * gap;
    const startX = m.trayX + m.trayW / 2 - total / 2 + slot / 2;
    const y = m.trayY + Math.floor(m.trayH / 2);
    ids.forEach((id, position) => {
      const node = this.trayNodes.get(id);
      if (!node) return;
      node.size = slot;
      node.container.setPosition(Math.round(startX + position * (slot + gap)), y);
      const hit = Math.max(44, slot);
      node.hitArea.setTo(-hit / 2, -hit / 2, hit, hit);
      const input = node.container.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(hit, hit);
    });
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.boardOrigin;
    const grid = this.session.round?.grid ?? 4;
    return {
      x: left + ((index % grid) + 0.5) * cell,
      y: top + (Math.floor(index / grid) + 0.5) * cell,
    };
  }

  /* ---------- rendering ---------- */

  private render(): void {
    if (!this.ready) return;
    for (let index = 0; index < this.cells.length; index += 1) this.drawCell(index);
    const phase = this.session.phase;
    this.trayLayer?.setVisible(phase === "pick" || phase === "clear");
    for (const node of this.trayNodes.values()) this.drawTrayNode(node);
    this.statusText?.setText(this.hintLabel());
  }

  private drawCell(index: number): void {
    const node = this.cells[index];
    if (!node) return;
    const g = node.gfx;
    g.clear();
    const round = this.session.round;
    const phase = this.session.phase;
    const size = Math.max(10, this.boardOrigin.cell - 4);
    const half = Math.floor(size / 2);
    const x = -half;
    const y = -half;
    const target = round?.objects.find((object) => object.cell === index) ?? null;
    const placed = this.session.placed[index];
    const radius = Math.max(5, Math.floor(size * 0.26));

    // Sunken memory well: dark socket with a subtle checker weave.
    bevelRect(g, x, y, size, size, {
      raised: false,
      fill: COL.well,
      light: COL.gray,
      dark: VGA.black,
      thickness: 2,
    });
    ditherFill(g, x + 2, y + 2, size - 4, size - 4, COL.well, COL.wellDeep, DITHER.check25, 4);

    if (placed) {
      const wrong = placed.seat === 1 && this.session.mode !== "solo";
      const fill = wrong ? COL.bad : COL.ok;
      const light = wrong ? COL.badLight : COL.okLight;
      const dark = wrong ? COL.badDeep : COL.okDeep;
      bevelRect(g, x, y, size, size, { fill, light, dark, thickness: 2 });
      pixelRect(g, x + 3, y + 3, size - 6, 2, light);
      drawShape(g, placed.id, radius, VGA.white, 2);
    } else if (phase === "memorize" && target) {
      // Bright VGA tile: a palette step from the dark well, never an alpha fade.
      const color = shapeNumber(target.shape);
      bevelRect(g, x, y, size, size, { fill: color, light: VGA.white, dark: VGA.black, thickness: 2 });
      pixelRect(g, x + 3, y + 3, size - 6, 2, VGA.white);
      drawShape(g, target.shape, radius, inkFor(color), 2);
    } else if (phase === "over" && target) {
      ditherFill(g, x + 2, y + 2, size - 4, size - 4, COL.well, shapeNumber(target.shape), DITHER.check25, 4);
      drawShape(g, target.shape, radius, COL.gray, 2);
    } else if (phase === "pick" && this.session.cheats.xray && target) {
      ditherFill(
        g,
        x + 2,
        y + 2,
        size - 4,
        size - 4,
        COL.well,
        shapeNumber(target.shape),
        DITHER.check50,
        4,
      );
      drawShape(g, target.shape, radius, VGA.silver, 2);
    }

    if (phase === "pick" && index === this.cursor) {
      this.drawCorners(g, x, y, size, COL.cursor);
    }

    const flash = this.flash;
    if (flash && flash.index === index) {
      const flashColor = flash.kind === "bad" ? COL.bad : COL.reward;
      const pattern = flash.step <= 0 ? DITHER.check75 : flash.step === 1 ? DITHER.check50 : DITHER.check25;
      ditherFill(g, x + 1, y + 1, size - 2, size - 2, flashColor, VGA.white, pattern, 2);
      bevelRect(g, x, y, size, size, {
        light: VGA.white,
        dark: flash.kind === "bad" ? COL.badDeep : MIX.deepOlive,
        thickness: 2,
      });
    }
  }

  private drawTrayNode(node: TrayNode): void {
    const g = node.gfx;
    g.clear();
    const size = node.size;
    const half = Math.floor(size / 2);
    wellRect(g, -half, -half, size, size, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    drawShape(g, node.id, Math.max(5, Math.floor(size * 0.26)), shapeNumber(node.id), 2);
    if (!this.canAct()) {
      ditherFill(g, -half + 2, -half + 2, size - 4, size - 4, COL.paper, COL.gray, DITHER.check50, 2);
    } else if (this.selected === node.id) {
      this.drawCorners(g, -half, -half, size, COL.cursor);
    }
  }

  private drawCorners(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(10, Math.floor(size * 0.25)));
    const right = x + size;
    const bottom = y + size;
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, right - len, y, len, t, color);
    pixelRect(g, right - t, y, t, len, color);
    pixelRect(g, x, bottom - t, len, t, color);
    pixelRect(g, x, bottom - len, t, len, color);
    pixelRect(g, right - len, bottom - t, len, t, color);
    pixelRect(g, right - t, bottom - len, t, len, color);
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

    // Navy title bar with a stamped chip and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, m.titleX + 9, m.titleY + Math.floor(TITLE_H / 2), 2);

    // HUD wells: level, found, lives and score.
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }

    // Memorize timer track: a thin sunken well filled with stepped blocks.
    wellRect(g, m.innerX, m.timerY, m.innerW, m.timerH, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Board panel with a light dither weave; it flips green on a round clear.
    const boardFill = this.boardFlash ? COL.ok : COL.frame;
    const boardLight = this.boardFlash ? VGA.white : COL.frameLight;
    const boardDark = this.boardFlash ? COL.okDeep : COL.frameDark;
    hardShadow(g, m.boardX, m.boardY, m.boardW, m.boardH, 2);
    bevelRect(g, m.boardX, m.boardY, m.boardW, m.boardH, {
      fill: boardFill,
      light: boardLight,
      dark: boardDark,
      thickness: 2,
    });
    ditherFill(
      g,
      m.boardX + 2,
      m.boardY + 2,
      m.boardW - 4,
      m.boardH - 4,
      boardFill,
      this.boardFlash ? COL.okLight : COL.paperShade,
      DITHER.check25,
      8,
    );

    // Sunken playfield behind the memory wells.
    const grid = this.session.round?.grid ?? 4;
    const gridSize = this.boardOrigin.cell * grid;
    bevelRect(
      g,
      this.boardOrigin.left - m.boardPad,
      this.boardOrigin.top - m.boardPad,
      gridSize + m.boardPad * 2,
      gridSize + m.boardPad * 2,
      { raised: false, fill: COL.well, light: COL.frameLight, dark: VGA.black, thickness: 2 },
    );

    // Tray panel for the shapes still to place.
    bevelRect(g, m.trayX, m.trayY, m.trayW, m.trayH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(g, m.trayX + 2, m.trayY + 2, m.trayW - 4, m.trayH - 4, COL.frame, COL.paperShade, DITHER.check25, 8);

    // Status line under the board.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
  }

  private drawHudContent(): void {
    const g = this.hudGfx;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    const livesWell = m.wells[2];
    if (!livesWell) return;
    const scale = livesWell.w >= 110 && m.hudH >= 40 ? 2 : 1;
    const heartW = 7 * scale;
    const gap = 3;
    const startX = livesWell.x + 6 + heartW / 2;
    const y = livesWell.y + (m.hudH >= 40 ? 29 : 23);
    const count = Math.max(0, Math.min(5, this.session.lives));
    for (let index = 0; index < count; index += 1) {
      stampSprite(g, HEART, { "#": VGA.red }, Math.round(startX + index * (heartW + gap)), y, scale);
    }
  }

  private drawTimer(): void {
    const g = this.timerGfx;
    if (!g) return;
    const memorize = this.session.phase === "memorize";
    if (!memorize) {
      if (this.timerVisible) {
        g.clear();
        this.timerVisible = false;
      }
      return;
    }
    this.timerVisible = true;
    const m = this.metrics;
    const ratio =
      this.session.memMs > 0
        ? Math.max(0, Math.min(1, this.session.remainingMemMs() / this.session.memMs))
        : 0;
    g.clear();
    const innerW = m.innerW - 8;
    const total = Math.max(8, Math.min(32, Math.floor(innerW / 6)));
    const pitch = innerW / total;
    const filled = Math.round(ratio * total);
    const color = ratio < 0.25 ? VGA.red : ratio < 0.5 ? COL.reward : COL.accent;
    for (let index = 0; index < filled; index += 1) {
      pixelRect(g, Math.round(m.innerX + 4 + index * pitch), m.timerY + 3, Math.max(2, Math.floor(pitch) - 2), m.timerH - 6, color);
    }
  }

  private hintLabel(): string {
    switch (this.session.phase) {
      case "lobby":
        return "Choose a mode from the menu";
      case "memorize":
        return "Memorize the shapes!";
      case "clear":
        return "Round clear - next level...";
      case "over":
        return "Out of lives - R to restart";
      case "pick":
        if (this.session.mode === "bot") {
          return this.session.turn === 0 ? "Your turn - place a shape" : "Bot is thinking...";
        }
        return "Place each shape on its cell";
      default:
        return "";
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelCap);
    this.shell.setChip("status", this.statusLabel());
    this.shell.setChip("found", `${session.found}/${session.k}`);
    this.shell.setChip("lives", session.lives > 0 ? "\u2665".repeat(session.lives) : "0");
    this.shell.setChip(
      "score",
      session.mode === "solo"
        ? String(session.scores[0])
        : `You ${session.scores[0]} \u00b7 Bot ${session.scores[1]}`,
    );
    this.shell.setChip("best", String(session.best));

    this.hudValues[0]?.setText(session.levelCap);
    this.hudValues[1]?.setText(`${session.found}/${session.k}`);
    this.hudValues[2]?.setText(session.lives > 0 ? "" : "0");
    this.hudValues[3]
      ?.setText(session.mode === "solo" ? String(session.scores[0]) : `${session.scores[0]}-${session.scores[1]}`)
      .setFontSize(session.mode === "bot" ? 16 : this.metrics.hudH >= 40 ? 24 : 16);
    this.titleMeta?.setText(`LV ${session.levelIndex} \u00b7 ${session.grid}\u00d7${session.grid}`);
    this.drawHudContent();
    this.drawTimer();
  }

  private statusLabel(): string {
    switch (this.session.phase) {
      case "memorize":
        return "Memorize";
      case "pick":
        if (this.session.mode === "bot") return this.session.turn === 0 ? "Your turn" : "Bot's turn";
        return "Place shapes";
      case "clear":
        return "Round clear";
      case "over":
        return "Game over";
      default:
        return "Ready";
    }
  }

  /* ---------- events ---------- */

  private handleEvent(event: GameEvent): void {
    if (!this.ready) return;
    if (event.kind === "ok") {
      const node = this.cells[event.cell];
      if (!node) return;
      node.gfx.setScale(1);
      this.tweens.add({
        targets: node.gfx,
        scaleX: 1.12,
        scaleY: 1.12,
        duration: 160,
        ease: steppedEase,
        yoyo: true,
        onComplete: () => node.gfx.setScale(1),
      });
    } else if (event.kind === "bad") {
      const node = this.cells[event.cell];
      if (!node) return;
      const baseX = node.container.x;
      this.tweens.add({
        targets: node.container,
        x: baseX + 6,
        duration: 55,
        yoyo: true,
        repeat: 3,
        onComplete: () => node.container.setX(baseX),
      });
      this.startFlash(event.cell, "bad");
    } else {
      this.boardFlash = true;
      this.drawChrome();
      this.time.delayedCall(320, () => {
        this.boardFlash = false;
        this.drawChrome();
      });
    }
  }

  private startFlash(index: number, kind: "hint" | "bad"): void {
    const flash: FlashState = { index, kind, step: 0 };
    this.flash = flash;
    this.drawCell(index);
    this.tweens.add({
      targets: flash,
      step: 3,
      duration: kind === "bad" ? 420 : 640,
      ease: steppedEase,
      onUpdate: () => {
        if (this.flash === flash) this.drawCell(index);
      },
      onComplete: () => {
        if (this.flash !== flash) return;
        this.flash = null;
        this.drawCell(index);
      },
    });
  }

  private showGameOver(result: GameOverResult): void {
    const endless = result.level > PREDEFINED_LEVELS ? `${result.level} (endless)` : `${result.level}/${PREDEFINED_LEVELS}`;
    const lines = [`Level reached: ${endless}`, `Score: ${result.score}`, `Best score: ${this.session.best}`];
    if (this.session.mode === "bot") {
      lines.push(`You ${this.session.scores[0]} \u00b7 Bot ${this.session.scores[1]}`);
    }
    if (this.session.cheated) lines.push("Cheats used \u2014 progress not saved.");
    this.shell.showDialog("result", {
      title: "Out of lives",
      body: lines.join(" \u00b7 "),
      actions: [
        { label: "Play again", variant: "primary", onClick: () => this.startRun(this.session.mode) },
        {
          label: "Change mode",
          onClick: () => {
            this.session.resetToLobby();
            this.actions.openMenu();
          },
        },
      ],
    });
  }

  private toast(message: string): void {
    if (!this.ready) return;
    const text = this.toastText;
    if (!text) return;
    this.toastTween?.stop();
    text.setText(message).setAlpha(1);
    this.toastTween = this.tweens.add({ targets: text, alpha: 0, delay: 1500, duration: 400 });
  }

  /* ---------- input ---------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, button, [contenteditable]")) return;
    if (this.shell.isPaused()) return;
    const key = event.key;
    if (key === "h" || key === "H") {
      event.preventDefault();
      this.actions.openHelp();
      return;
    }
    if (key === "c" || key === "C") {
      event.preventDefault();
      this.actions.openCheats();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (key === "v" || key === "V") {
      event.preventDefault();
      this.togglePads();
      return;
    }
    if (key === "r" || key === "R") {
      event.preventDefault();
      this.restartRun();
      return;
    }

    if (this.session.phase === "lobby") {
      if (key === "Enter" || key === " ") {
        event.preventDefault();
        this.startRun("solo");
      }
      return;
    }
    if (this.session.phase !== "pick") return;

    const directions: Record<string, "up" | "down" | "left" | "right"> = {
      ArrowUp: "up",
      w: "up",
      W: "up",
      ArrowDown: "down",
      s: "down",
      S: "down",
      ArrowLeft: "left",
      a: "left",
      A: "left",
      ArrowRight: "right",
      d: "right",
      D: "right",
    };
    const direction = directions[key];
    if (direction) {
      event.preventDefault();
      this.moveCursor(direction);
      return;
    }
    if (key >= "1" && key <= "9") {
      event.preventDefault();
      const id = this.session.tray[Number(key) - 1];
      if (id && this.canAct()) {
        this.selected = id;
        this.render();
      }
      return;
    }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      this.tryPlace(this.cursor);
    }
  }

  private readPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "cycle")) this.cycleSelection();
    if (this.shell.consumePress(0, "drop")) this.tryPlace(this.cursor);
    if (this.shell.consumePress(0, "cancel")) {
      this.selected = null;
      this.render();
    }
  }

  private moveCursor(direction: "up" | "down" | "left" | "right"): void {
    if (this.session.phase !== "pick") return;
    const grid = this.session.grid;
    const total = grid * grid;
    const row = Math.floor(this.cursor / grid);
    const col = this.cursor % grid;
    if (direction === "up") this.cursor = Math.max(0, this.cursor - grid);
    else if (direction === "down") this.cursor = Math.min(total - 1, this.cursor + grid);
    else if (direction === "left") this.cursor = row * grid + Math.max(0, col - 1);
    else this.cursor = row * grid + Math.min(grid - 1, col + 1);
    this.render();
  }

  private cycleSelection(): void {
    const tray = this.session.tray;
    if (!this.canAct() || tray.length === 0) return;
    const index = this.selected ? tray.indexOf(this.selected) : -1;
    this.selected = tray[(index + 1) % tray.length] ?? null;
    this.render();
  }

  private selectTray(id: ShapeId): void {
    if (!this.canAct()) return;
    this.selected = this.selected === id ? null : id;
    this.render();
  }

  private handleCell(index: number): void {
    if (this.session.phase !== "pick") return;
    this.cursor = index;
    if (!this.canAct()) {
      if (!this.session.isHumanTurn()) this.toast("Not your turn");
      return;
    }
    this.tryPlace(index);
  }

  private tryPlace(cell: number): void {
    if (!this.canAct()) return;
    if (this.session.placed[cell]) {
      this.toast("That cell is already filled");
      return;
    }
    if (!this.selected) {
      this.toast("Pick a shape from the tray first");
      return;
    }
    this.session.place(this.selected, cell);
  }

  private canAct(): boolean {
    return this.session.phase === "pick" && !this.session.isSuspended && this.session.isHumanTurn();
  }

  private pointCursor(pointer: Phaser.Input.Pointer): void {
    const cell = this.cellAt(pointer);
    if (cell !== null && cell !== this.cursor) {
      this.cursor = cell;
      this.render();
    }
  }

  private cellAt(pointer: Phaser.Input.Pointer): number | null {
    const { left, top, cell } = this.boardOrigin;
    if (cell <= 0) return null;
    const grid = this.session.round?.grid ?? 4;
    const col = Math.floor((pointer.x - left) / cell);
    const row = Math.floor((pointer.y - top) / cell);
    if (col < 0 || row < 0 || col >= grid || row >= grid) return null;
    return row * grid + col;
  }

  private togglePads(): void {
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.layout();
  }
}
