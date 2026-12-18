/*
 * Phaser view for Railway Empire Tycoon: a rail dispatch office. All rules and
 * economy live in logic.ts/session.ts; this file draws the 12x12 network map,
 * the station wells and the cursor, and turns pointer, keyboard and touch-pad
 * input into builds. HUD, pause and dialogs come from the shared GameShell.
 *
 * Visuals follow the shared pixel kit: a dithered teal desktop, silver ledger
 * panels with figures in sunken wells, rail lines as pixel runs, stations as
 * stamped wells, segmented freight/cash meters and a beveled build bar. Colours
 * are VGA/MIX steps from the railway cartridge; no alpha, gradients or rounded
 * chrome.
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
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BLOCKED,
  CITY,
  EMPTY,
  GRID_SIZE,
  TRACK,
  TRACK_COST,
  adjacentToNetwork,
  buildCheck,
  buildReasonText,
  connectedCityMask,
  formatMoney,
  levelLabel,
  type GridPoint,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { RailwaySession, type RailwayResult } from "./session";

const VIEW_MAX = 780;
const HEADER_H = 94;
const LEDGER_H = 40;
const ACTION_H = 44;
const GAP = 8;
const PAD_CONTROLS = ["up", "down", "left", "right", "build"] as const;

/* Cartridge roles: brown field, olive surface, yellow accent. */
const C = cartridge("railway-empire-tycoon");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* OS 9x chrome. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;

/* Cached dither tiles: the desktop and the network map are baked once. */
const TEX_DESK = "railway-empire-tycoon-desk";
const TEX_MAP = "railway-empire-tycoon-map";

/* Station roof tints; the stamped number is the real identifier. */
const CITY_TINTS: readonly number[] = [RIVAL, ACCENT, REWARD, VGA.magenta, VGA.red, VGA.purple];

/* Rail neighbours, same order as the legacy board scan. */
const RAIL_DIRS: ReadonlyArray<readonly [number, number]> = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  loco: [
    ".......#........",
    ".......#........",
    "....#######.....",
    "...#########....",
    "..###########...",
    ".#############..",
    "###############.",
    "#o##o###o##o####",
    "################",
  ],
  wagon: [
    "..##########..",
    ".############.",
    "##############",
    "##############",
    "#o##o####o##o#",
    "##############",
  ],
} as const;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface BoardMetrics {
  left: number;
  top: number;
  size: number;
  cell: number;
}

interface OfficeLayout {
  margin: number;
  header: Box;
  board: BoardMetrics;
  ledger: Box;
  action: Box;
}

export interface RailwaySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/** Phaser view for railway-empire-tycoon; all rules live in logic.ts/session.ts. */
export class RailwayEmpireTycoonScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RailwaySceneHooks;
  private readonly session: RailwaySession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private layer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  private boxes: OfficeLayout | null = null;
  private cursor: GridPoint = [5, 5];
  private padVisible = false;
  private ready = false;

  constructor(shell: GameShell, hooks: RailwaySceneHooks) {
    super("railway-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RailwaySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    const deskKey = patternTexture(this, TEX_DESK, DESK, DESK_DEEP, DITHER.check50, 2);
    this.desk = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, deskKey)
      .setOrigin(0, 0)
      .setDepth(-2);
    this.layer = this.add.container(0, 0);

    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(PAPER), { bold: true }),
        backgroundColor: hex(TITLE),
        padding: { left: 8, right: 8, top: 4, bottom: 4 },
      })
      .setOrigin(0.5, 1)
      .setDepth(30)
      .setVisible(false);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointer, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.toastTimer?.remove(false);
    });

    this.ready = true;
    this.rebuild();
  }

  update(): void {
    if (!this.canInteract()) {
      for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "up")) this.moveCursor(0, -1);
    if (this.shell.consumePress(0, "down")) this.moveCursor(0, 1);
    if (this.shell.consumePress(0, "left")) this.moveCursor(-1, 0);
    if (this.shell.consumePress(0, "right")) this.moveCursor(1, 0);
    if (this.shell.consumePress(0, "build")) this.tryBuild(this.cursor[0], this.cursor[1]);
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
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

  /** Pause menu: wipe progress and start the campaign over. */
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
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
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

  cheatMoney(): void {
    this.session.cheatMoney();
    this.render();
    this.updateHud();
  }

  cheatWin(): void {
    this.session.cheatWin();
    this.render();
    this.updateHud();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointer, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private canInteract(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private handlePointer(pointer: Phaser.Input.Pointer): void {
    if (!this.canInteract()) return;
    const board = this.boxes?.board;
    if (!board || board.cell <= 0) return;
    const c = Math.floor((pointer.x - board.left) / board.cell);
    const r = Math.floor((pointer.y - board.top) / board.cell);
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return;
    this.cursor = [r, c];
    this.tryBuild(r, c);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(0, -1);
        break;
      case "ArrowDown":
      case "KeyS":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(0, 1);
        break;
      case "ArrowLeft":
      case "KeyA":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(-1, 0);
        break;
      case "ArrowRight":
      case "KeyD":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.moveCursor(1, 0);
        break;
      case "Enter":
      case "NumpadEnter":
      case "Space":
        if (!this.canInteract()) break;
        event.preventDefault();
        this.tryBuild(this.cursor[0], this.cursor[1]);
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.hooks.onCheats();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private moveCursor(dr: number, dc: number): void {
    const [r, c] = this.cursor;
    this.cursor = [
      Math.max(0, Math.min(GRID_SIZE - 1, r + dr)),
      Math.max(0, Math.min(GRID_SIZE - 1, c + dc)),
    ];
    this.render();
  }

  private tryBuild(r: number, c: number): void {
    const reason = buildCheck(this.session.board, r, c);
    if (reason !== "ok") {
      this.toast(buildReasonText(reason));
      this.render();
      return;
    }
    const outcome = this.session.build(r, c);
    if (outcome === "invalid") {
      this.toast("Tidak bisa membangun di sana.");
      this.render();
      return;
    }
    this.render();
    this.updateHud();
    if (outcome === "built") this.toast("Rel dibangun.");
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    this.desk?.setSize(width, height);
    const margin = width < 480 ? 8 : 12;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;

    const header: Box = { x: margin, y: GAP, w: Math.max(160, width - margin * 2), h: HEADER_H };
    const boardTop = header.y + header.h + GAP;
    const bottomReserve = LEDGER_H + 6 + ACTION_H + GAP + padReserve;
    const availableW = Math.max(120, width - margin * 2 - 12);
    const availableH = Math.max(80, height - boardTop - bottomReserve);
    const size = Math.max(80, Math.min(availableW, availableH, VIEW_MAX));
    const cell = size / GRID_SIZE;
    const left = (width - size) / 2;
    const top = boardTop + Math.max(0, (availableH - size) / 2);
    const board: BoardMetrics = { left, top, size, cell };

    const ledgerY = top + size + GAP;
    const ledger: Box = { x: margin, y: ledgerY, w: width - margin * 2, h: LEDGER_H };
    const action: Box = { x: margin, y: ledgerY + LEDGER_H + 6, w: width - margin * 2, h: ACTION_H };

    this.boxes = { margin, header, board, ledger, action };
    this.toastText?.setPosition(width / 2, top + size - 6);
    this.render();
  }

  private rebuild(): void {
    this.cursor = [Math.floor(GRID_SIZE / 2), Math.floor(GRID_SIZE / 2)];
    this.layout();
    this.updateHud();
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const layer = this.layer;
    const boxes = this.boxes;
    if (!layer || !boxes) return;
    layer.removeAll(true);

    /* Frame first, then the cached map texture, then the grid and rails. */
    const frame = this.add.graphics();
    layer.add(frame);
    this.drawBoardFrame(frame, boxes);

    const mapKey = patternTexture(this, TEX_MAP, FIELD, FIELD_DEEP, DITHER.check25, 4);
    layer.add(
      this.add
        .tileSprite(boxes.board.left, boxes.board.top, boxes.board.size, boxes.board.size, mapKey)
        .setOrigin(0, 0),
    );

    const g = this.add.graphics();
    layer.add(g);
    this.drawHeader(g, boxes);
    this.drawBoard(g, boxes);
    this.drawCities(g, boxes);
    this.drawCursor(g, boxes);
    this.drawLedger(g, boxes);
    this.drawActionBar(g, boxes);
  }

  /* --------------------------------- header ---------------------------------- */

  private drawHeader(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { header } = boxes;
    const session = this.session;

    hardShadow(g, header.x, header.y, header.w, header.h, 3, INK);
    bevelRect(g, header.x, header.y, header.w, header.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Navy title bar with the dispatch name, level and a stamped locomotive. */
    const titleY = header.y + 2;
    pixelRect(g, header.x + 2, titleY, header.w - 4, 18, TITLE);
    pixelRect(g, header.x + 2, titleY + 18, header.w - 4, 1, TITLE_DEEP);
    this.label(header.x + 8, titleY + 3, "RAIL DISPATCH OFFICE", 12, TEXT, 0, 0, true);
    this.label(header.x + header.w - 28, titleY + 3, levelLabel(session.levelIndex), 12, ACCENT, 1, 0, true);
    stampSprite(g, ICONS.loco, { "#": ACCENT, o: INK }, header.x + header.w - 12, titleY + 9, 1);

    /* Scenario slip: station name in a paper well, signal lamp on the right. */
    const wellY = titleY + 24;
    wellRect(g, header.x + 8, wellY, header.w - 16, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const chars = Math.max(6, Math.floor((header.w - 84) / 7));
    this.label(header.x + 13, wellY + 3, ellipsize(session.level.name, chars), 12, INK, 0, 0, true);
    const lampX = header.x + header.w - 20;
    const lampY = wellY + 9;
    const allConnected = session.connected === session.totalCities;
    pixelEllipse(g, lampX, lampY, 4, 4, allConnected ? REWARD : DANGER);
    pixelEllipseOutline(g, lampX, lampY, 6, 6, INK, 1);

    /* Segmented cash and freight meters. */
    const meterX = header.x + 8;
    const meterW = header.w - 16;
    const meterY = wellY + 24;
    const cashPct = clamp(session.board.budget / Math.max(1, session.level.startCapital), 0, 1);
    const freightPct = session.totalCities > 0 ? session.connected / session.totalCities : 0;
    this.meter(
      g,
      meterX,
      meterY,
      meterW,
      "KAS",
      formatMoney(session.board.budget),
      cashPct,
      session.board.budget >= session.level.targetMoney ? REWARD : DANGER,
    );
    this.meter(
      g,
      meterX,
      meterY + 20,
      meterW,
      "KOTA",
      `${session.connected}/${session.totalCities}`,
      freightPct,
      allConnected ? REWARD : ACCENT,
    );
  }

  private meter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    label: string,
    value: string,
    pct: number,
    color: number,
  ): void {
    this.label(x, y, label, 12, MUTED);
    const valueW = Math.max(56, value.length * 7 + 8);
    const trackX = x + 40;
    const trackW = Math.max(24, w - 40 - valueW);
    wellRect(g, trackX, y + 2, trackW, 10, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, trackX + 3, y + 4, trackW - 6, 6, pct, color);
    this.label(x + w, y, value, 12, INK, 1, 0, true);
  }

  /** Blocky meter: discrete segments, never a smooth gradient. */
  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    const seg = 6;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : MUTED);
    }
  }

  /* ---------------------------------- board ---------------------------------- */

  /** Raised silver window with a sunken well behind the map texture. */
  private drawBoardFrame(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { left, top, size } = boxes.board;
    hardShadow(g, left - 4, top - 4, size + 8, size + 8, 4, INK);
    bevelRect(g, left - 6, top - 6, size + 12, size + 12, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, left - 3, top - 3, size + 6, size + 6, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
  }

  private drawBoard(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { left, top, size, cell } = boxes.board;
    const grid = this.session.board.grid;

    for (let r = 0; r < GRID_SIZE; r += 1) {
      for (let c = 0; c < GRID_SIZE; c += 1) {
        const x = left + c * cell;
        const y = top + r * cell;
        const value = grid[r]?.[c] ?? EMPTY;
        if (value === BLOCKED) {
          this.drawWaterCell(g, x, y, cell);
        } else if (value === TRACK) {
          this.drawRailCell(g, r, c, x, y, cell);
        } else if (value === EMPTY && adjacentToNetwork(grid, r, c)) {
          this.drawPlotTicks(g, x, y, cell);
        }
      }
    }

    /* Ledger grid over the map: 1px rules, heavier every fourth line. */
    for (let i = 0; i <= GRID_SIZE; i += 1) {
      const major = i % 4 === 0;
      const thickness = major ? 2 : 1;
      const color = major ? MIX.inkMuted : SURFACE_DEEP;
      pixelRect(g, Math.round(left + i * cell) - (major ? 1 : 0), top, thickness, size, color);
      pixelRect(g, left, Math.round(top + i * cell) - (major ? 1 : 0), size, thickness, color);
    }
  }

  private drawWaterCell(g: Phaser.GameObjects.Graphics, x: number, y: number, cell: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const w = Math.round(cell);
    pixelRect(g, px + 1, py + 1, w - 2, w - 2, VGA.navy);
    pixelRect(g, px + 1, py + 1, w - 2, 2, VGA.blue);
    for (let i = 0; i < 2; i += 1) {
      const wy = Math.round(py + w * (0.38 + i * 0.26));
      pixelLine(g, px + w * 0.18, wy, px + w * 0.46, wy, RIVAL, 1);
      pixelLine(g, px + w * 0.56, wy, px + w * 0.84, wy, RIVAL, 1);
    }
    pixelRect(g, px + 1, py + w - 3, w - 2, 2, MIX.deepNavy);
  }

  private drawRailCell(
    g: Phaser.GameObjects.Graphics,
    r: number,
    c: number,
    x: number,
    y: number,
    cell: number,
  ): void {
    const grid = this.session.board.grid;
    const cx = Math.round(x + cell / 2);
    const cy = Math.round(y + cell / 2);
    const half = Math.floor(cell / 2);
    const gauge = Math.max(2, Math.round(cell * 0.12));
    const rail = Math.max(2, Math.round(cell * 0.07));
    const tie = Math.max(4, Math.round(cell * 0.3));

    pixelRect(g, Math.round(x) + 1, Math.round(y) + 1, Math.round(cell) - 2, Math.round(cell) - 2, FIELD_DEEP);

    const links: Array<readonly [number, number]> = [];
    for (const [dr, dc] of RAIL_DIRS) {
      const value = grid[r + dr]?.[c + dc] ?? EMPTY;
      if (value === TRACK || value === CITY) links.push([dr, dc]);
    }

    /* Sleepers first, so every rail run stays on top of the ties. */
    for (const [dr, dc] of links) {
      const steps = Math.max(2, Math.floor(cell / 11));
      for (let i = 1; i <= steps; i += 1) {
        const t = i / (steps + 1);
        const px = Math.round(cx + dc * t * half);
        const py = Math.round(cy + dr * t * half);
        if (dc !== 0) pixelRect(g, px - 1, py - Math.floor(tie / 2), 2, tie, MIX.brownLight);
        else pixelRect(g, px - Math.floor(tie / 2), py - 1, tie, 2, MIX.brownLight);
      }
    }

    for (const [dr, dc] of links) {
      const ex = cx + dc * half;
      const ey = cy + dr * half;
      if (dc !== 0) {
        pixelLine(g, cx, cy - gauge, ex, ey - gauge, PROP, rail);
        pixelLine(g, cx, cy + gauge, ex, ey + gauge, PROP, rail);
      } else {
        pixelLine(g, cx - gauge, cy, ex - gauge, ey, PROP, rail);
        pixelLine(g, cx + gauge, cy, ex + gauge, ey, PROP, rail);
      }
    }

    if (links.length === 0) pixelRect(g, cx - half + 2, cy - 1, cell - 4, 2, PROP);
    pixelRect(g, cx - 3, cy - 3, 6, 6, PROP);
    pixelRect(g, cx - 1, cy - 1, 2, 2, CHROME_LIGHT);
  }

  /** Empty cell next to the network: corner ticks, never a filled overlay. */
  private drawPlotTicks(g: Phaser.GameObjects.Graphics, x: number, y: number, cell: number): void {
    const px = Math.round(x);
    const py = Math.round(y);
    const s = Math.round(cell);
    const q = Math.max(4, Math.round(cell * 0.22));
    const o = 3;
    const color = VGA.green;
    pixelRect(g, px + o, py + o, q, 2, color);
    pixelRect(g, px + o, py + o, 2, q, color);
    pixelRect(g, px + s - o - q, py + o, q, 2, color);
    pixelRect(g, px + s - o - 2, py + o, 2, q, color);
    pixelRect(g, px + o, py + s - o - 2, q, 2, color);
    pixelRect(g, px + o, py + s - o - q, 2, q, color);
    pixelRect(g, px + s - o - q, py + s - o - 2, q, 2, color);
    pixelRect(g, px + s - o - 2, py + s - o - q, 2, q, color);
  }

  /* --------------------------------- stations -------------------------------- */

  private drawCities(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { left, top, cell } = boxes.board;
    const cities = this.session.level.cities;
    const mask = connectedCityMask(this.session.board.grid, cities);
    cities.forEach(([r, c], index) => {
      const box = Math.max(10, Math.round(cell * 0.8));
      const bx = Math.round(left + c * cell + (cell - box) / 2);
      const by = Math.round(top + r * cell + (cell - box) / 2);
      const connected = mask[index] === true;
      const tint = CITY_TINTS[index % CITY_TINTS.length] ?? DANGER;
      const roof = Math.max(3, Math.round(box * 0.2));

      hardShadow(g, bx, by, box, box, 2, INK);
      bevelRect(g, bx, by, box, box, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (!connected) {
        ditherFill(g, bx + 2, by + 2, box - 4, box - 4, PAPER, MIX.silverLight, DITHER.check50, 2);
      }
      pixelRect(g, bx + 2, by + 2, box - 4, roof, tint);
      pixelRect(g, bx + 2, by + 2 + roof, box - 4, 1, INK);
      pixelRect(g, bx + 3, by + box - 5, box - 6, 2, connected ? REWARD : MUTED);
      if (box >= 18) {
        this.label(
          bx + box / 2,
          by + roof + (box - roof - 3) / 2 + 1,
          String(index + 1),
          12,
          INK,
          0.5,
          0.5,
          true,
        );
      }
    });
  }

  /* --------------------------------- cursor ---------------------------------- */

  private drawCursor(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { left, top, cell } = boxes.board;
    const [cr, cc] = this.cursor;
    const reason = buildCheck(this.session.board, cr, cc);
    const tint = reason === "ok" ? REWARD : reason === "over" ? PROP : DANGER;
    const x = Math.round(left + cc * cell);
    const y = Math.round(top + cr * cell);
    const s = Math.round(cell);

    const ring = (inset: number, thickness: number, color: number): void => {
      pixelRect(g, x + inset, y + inset, s - inset * 2, thickness, color);
      pixelRect(g, x + inset, y + s - inset - thickness, s - inset * 2, thickness, color);
      pixelRect(g, x + inset, y + inset, thickness, s - inset * 2, color);
      pixelRect(g, x + s - inset - thickness, y + inset, thickness, s - inset * 2, color);
    };
    ring(0, 2, INK);
    ring(2, 2, tint);
  }

  /* --------------------------------- ledger ---------------------------------- */

  private drawLedger(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { ledger } = boxes;
    const session = this.session;
    const pct = session.totalCities > 0 ? session.connected / session.totalCities : 0;

    hardShadow(g, ledger.x, ledger.y, ledger.w, ledger.h, 3, INK);
    bevelRect(g, ledger.x, ledger.y, ledger.w, ledger.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.label(
      ledger.x + 8,
      ledger.y + 4,
      `KOTA ${session.connected}/${session.totalCities} · REL ${session.board.tracks}/${session.parTracks}`,
      12,
      INK,
      0,
      0,
      true,
    );
    this.label(
      ledger.x + ledger.w - 8,
      ledger.y + 4,
      `SISA ${formatMoney(session.remaining)}`,
      12,
      INK,
      1,
      0,
      true,
    );
    wellRect(g, ledger.x + 8, ledger.y + 22, ledger.w - 16, 10, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, ledger.x + 11, ledger.y + 24, ledger.w - 22, 6, pct, REWARD);
  }

  /* -------------------------------- action bar ------------------------------- */

  private drawActionBar(g: Phaser.GameObjects.Graphics, boxes: OfficeLayout): void {
    const { action } = boxes;
    const enabled = this.canInteract();

    hardShadow(g, action.x, action.y, action.w, action.h, 2, INK);
    bevelRect(g, action.x, action.y, action.w, action.h, {
      fill: enabled ? TITLE : SURFACE,
      light: enabled ? ACCENT : CHROME_LIGHT,
      dark: enabled ? TITLE_DEEP : CHROME_DARK,
      thickness: 2,
    });
    if (!enabled) {
      ditherFill(g, action.x + 2, action.y + 2, action.w - 4, action.h - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
    }

    stampSprite(g, ICONS.wagon, { "#": enabled ? ACCENT : MUTED, o: INK }, action.x + 18, action.y + action.h / 2, 1);
    this.label(action.x + 34, action.y + 6, "BANGUN REL", 14, enabled ? TEXT : MUTED, 0, 0, true);
    this.label(
      action.x + 34,
      action.y + 24,
      `${formatMoney(TRACK_COST)} · klik sel atau Enter`,
      12,
      enabled ? ACCENT : MUTED,
      0,
      0,
      true,
    );

    wellRect(g, action.x + action.w - 50, action.y + 13, 42, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(action.x + action.w - 29, action.y + 16, "ENTER", 12, INK, 0.5, 0, true);

    const zone = this.add
      .zone(action.x + action.w / 2, action.y + action.h / 2, action.w, action.h)
      .setInteractive({ useHandCursor: enabled });
    if (enabled) zone.on("pointerdown", () => this.tryBuild(this.cursor[0], this.cursor[1]));
    this.layer?.add(zone);
  }

  /* --------------------------------- helpers --------------------------------- */

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, pixelTextStyle(size, hex(color), { bold }))
      .setOrigin(originX, originY);
    this.layer?.add(node);
    return node;
  }

  private toast(message: string): void {
    if (!message || !this.toastText) return;
    this.toastText.setText(message).setVisible(true);
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(1400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip("level", level <= CAMPAIGN_LEVELS ? `${level}/${CAMPAIGN_LEVELS}` : `${level}+`);
    this.shell.setChip("scenario", session.level.name);
    this.shell.setChip("budget", formatMoney(session.board.budget));
    this.shell.setChip("target", formatMoney(session.level.targetMoney));
    this.shell.setChip("cities", `${session.connected}/${session.totalCities}`);
    this.shell.setChip("tracks", String(session.board.tracks));
    this.shell.setChip("remaining", formatMoney(session.remaining));
    this.shell.setChip("best", `Lv ${session.unlocked}`);
  }

  /* --------------------------------- results --------------------------------- */

  private showResult(result: RailwayResult): void {
    this.updateHud();
    this.render();

    const tag = result.endless ? `Endless ${result.level - CAMPAIGN_LEVELS}` : `Level ${result.level}`;
    const title = result.won
      ? `${tag} selesai!`
      : result.reason === "budget"
        ? "Anggaran habis"
        : result.reason === "target-budget"
          ? "Target tidak mungkin tercapai"
          : "Target belum tercapai";

    const reasonLine =
      result.reason === "cheat"
        ? "Level diselesaikan dengan cheat."
        : result.won
          ? "Semua kota terhubung."
          : result.reason === "budget"
            ? "Anggaran habis sebelum semua kota terhubung."
            : result.reason === "target-budget"
              ? "Sisa anggaran sudah di bawah target level."
              : "Kota terhubung tetapi sisa anggaran belum mencapai target.";

    const note = result.cheated
      ? "Cheat dipakai: progres tidak disimpan."
      : result.won
        ? result.campaignComplete
          ? "Level 100 selesai! Endless 101+ terbuka."
          : result.endless
            ? "Endless selesai. Progres tersimpan."
            : "Progres tersimpan: level berikutnya terbuka."
        : "Ulangi level ini untuk membuka level berikutnya.";

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.endless
          ? "Endless berikutnya"
          : result.level >= CAMPAIGN_LEVELS
            ? "Mulai Endless 101"
            : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else if (!result.won) {
      actions.push({ label: "Coba lagi", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        h("p", { text: reasonLine }),
        h("p", {
          text:
            `${result.levelName} \u00b7 sisa ${formatMoney(result.budget)} ` +
            `(target ${formatMoney(result.targetMoney)}) dalam ${result.tracks} rel.`,
        }),
        h("p", { text: `Par rel optimal: ${result.parTracks}.` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }
}
