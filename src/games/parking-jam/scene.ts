/*
 * Phaser view for parking-jam. Rules live in logic.ts/session.ts; this file
 * draws the OS 9x lot window - a dithered teal desktop, a silver HUD full of
 * sunken wells, a sunken asphalt lot with painted bays, beveled VGA cars and a
 * checkered exit gate - and wires pointer, keyboard and touch-pad input.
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { BOARD_SIZE, EXIT_ROW, legalMoves, type Car, type SlideMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ParkingJamSession, type ParkingWinResult } from "./session";

const C = cartridge("parking-jam");

/* OS 9x chrome roles: teal desktop, silver frame, asphalt well, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  asphalt: MIX.deepGray,
  asphaltLight: MIX.inkMuted,
  bayLine: VGA.silver,
  bayLineDim: MIX.inkMuted,
  exit: C.reward,
  lane: C.accent,
  ok: VGA.green,
} as const;

const DESKTOP_KEY = "parking-jam-desktop";
const HUD_LABELS = ["MOVES", "PAR", "BEST", "LEVEL"] as const;

/** Checkered flag stamped on the gold car's roof. */
const FLAG: readonly string[] = ["XoXo", "oXoX", "XoXo"];

/** VGA paint jobs; the main car always gets the gold reward skin. */
interface CarSkin {
  base: number;
  light: number;
  dark: number;
}

const CAR_SKINS: readonly CarSkin[] = [
  { base: VGA.cyan, light: VGA.white, dark: VGA.navy },
  { base: VGA.magenta, light: VGA.white, dark: MIX.deepPurple },
  { base: VGA.lime, light: VGA.white, dark: VGA.green },
  { base: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
  { base: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  { base: VGA.gray, light: VGA.silver, dark: MIX.inkMuted },
  { base: VGA.white, light: VGA.white, dark: VGA.silver },
  { base: VGA.olive, light: VGA.yellow, dark: MIX.deepOlive },
];

const MAIN_SKIN: CarSkin = { base: VGA.yellow, light: VGA.white, dark: VGA.olive };

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 4) / 4;

export interface ParkingJamSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardGeometry {
  left: number;
  top: number;
  cell: number;
  pad: number;
  exitWidth: number;
  width: number;
  height: number;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HudBox extends WellBox {
  wells: WellBox[];
}

interface CarNode {
  container: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

interface DragState {
  id: number;
  pointerId: number;
  startX: number;
  startY: number;
  baseX: number;
  baseY: number;
  moved: boolean;
  wasSelected: boolean;
  horiz: boolean;
  min: number;
  max: number;
  cells: number;
}

/** Phaser view for parking-jam; all rules live in logic.ts/session.ts. */
export class ParkingJamScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ParkingJamSceneHooks;
  private readonly session: ParkingJamSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private hudGraphics!: Phaser.GameObjects.Graphics;
  private boardGraphics!: Phaser.GameObjects.Graphics;
  private slotsLayer!: Phaser.GameObjects.Container;
  private carsLayer!: Phaser.GameObjects.Container;
  private readonly carNodes = new Map<number, CarNode>();
  private origin: BoardGeometry = { left: 0, top: 0, cell: 50, pad: 10, exitWidth: 36, width: 354, height: 320 };
  private hudBox: HudBox = { x: 0, y: 0, w: 0, h: 0, wells: [] };
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private selected = -1;
  private hint: SlideMove | null = null;
  private drag: DragState | null = null;
  private padOn = true;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: ParkingJamSceneHooks) {
    super("parking-jam");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ParkingJamSession({
      onWin: (result) => this.handleWin(result),
      onStuck: () => this.handleStuck(),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.hudGraphics = this.add.graphics();
    this.boardGraphics = this.add.graphics();
    this.slotsLayer = this.add.container(0, 0);
    this.carsLayer = this.add.container(0, 0);
    this.toastBox = this.add.graphics().setDepth(59);
    this.buildHudText();

    this.buildCars();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.hintTween = null;
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.off("pointermove", this.onPointerMove, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointerupoutside", this.onPointerUp, this);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    const controls: Array<[string, () => void]> = [
      ["up", () => this.slideDirection(0, -1)],
      ["down", () => this.slideDirection(0, 1)],
      ["left", () => this.slideDirection(-1, 0)],
      ["right", () => this.slideDirection(1, 0)],
      ["exit", () => this.escapeAttempt()],
      ["cycle", () => this.cycleSelection(1)],
      ["undo", () => this.undoMove()],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) action();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.drag = null;
      if (!this.isRunOver()) this.syncCars();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  /* ------------------------------ cheats ------------------------------ */

  hintCheat(): void {
    if (this.session.phase !== "playing") {
      this.toast("Hint is only available while playing");
      return;
    }
    const move = this.session.hint();
    if (!move) {
      this.toast("No hint found within the search limit");
      return;
    }
    this.hint = move;
    this.selected = move.id;
    this.updateSelection();
    this.renderSlots();
    this.toast("Hint: slide to the pulsing slot");
  }

  autoCheat(): void {
    if (this.session.phase !== "playing") {
      this.toast("Auto-slide is only available while playing");
      return;
    }
    const move = this.session.autoMove();
    if (!move) {
      this.toast("No auto move found");
      return;
    }
    this.selected = -1;
    this.hint = null;
    if (!this.isRunOver()) this.syncCars(move.id);
    this.renderSlots();
    this.updateHud();
  }

  towCheat(): void {
    if (this.selected < 0) {
      this.toast("Select a blocking car first");
      return;
    }
    const car = this.session.cars.find((candidate) => candidate.id === this.selected);
    if (!car || car.main) {
      this.toast("Select a blocking car first");
      return;
    }
    if (this.session.tow(this.selected)) {
      this.selected = -1;
      this.hint = null;
      this.rebuild();
    }
  }

  escapeCheat(): void {
    if (this.session.escape()) {
      this.updateHud();
    }
  }

  undoCheat(): void {
    this.undoMove();
  }

  /* ------------------------------ lifecycle ------------------------------ */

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
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
    if (this.session.phase !== "won") return;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  /** Cheat navigation: jump one level back. */
  prevLevel(): void {
    this.shell.hideDialog("result");
    this.session.prev();
    this.rebuild();
  }

  /** Cheat navigation: jump one level forward. */
  skipLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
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
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  undoMove(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("result")) this.shell.hideDialog("result");
    if (this.shell.isDialogOpen()) return;
    if (!this.session.undo()) {
      this.toast("Nothing to undo");
      return;
    }
    this.rebuild();
  }

  /* ------------------------------ rendering ------------------------------ */

  private computeGeometry(): BoardGeometry {
    const { width, height } = this.scale;
    const margin = 12;
    const gap = 8;
    const toastBand = 32;
    const hudH = height < 420 ? 34 : 44;
    const cellsWide = BOARD_SIZE + 0.4 + 0.84; // pad on both sides + exit corridor
    const cellsHigh = BOARD_SIZE + 0.4;
    const availableH = height - margin * 2 - hudH - gap - toastBand;
    const cell = Math.max(
      20,
      Math.min(
        74,
        Math.floor(Math.min((width - margin * 2) / cellsWide, availableH / cellsHigh)),
      ),
    );
    const pad = Math.max(6, Math.round(cell * 0.2));
    const exitWidth = Math.max(18, Math.round(cell * 0.72));
    const boardWidth = pad * 2 + BOARD_SIZE * cell + exitWidth;
    const boardHeight = pad * 2 + BOARD_SIZE * cell;
    const totalH = hudH + gap + boardHeight;
    const left = Math.round(width / 2 - boardWidth / 2);
    const hudY = Math.max(margin, Math.round((height - toastBand - totalH) / 2));
    this.hudBox = { x: left, y: hudY, w: boardWidth, h: hudH, wells: [] };
    return {
      left,
      top: hudY + hudH + gap,
      cell,
      pad,
      exitWidth,
      width: boardWidth,
      height: boardHeight,
    };
  }

  private gx(x: number): number {
    return this.origin.left + this.origin.pad + x * this.origin.cell;
  }

  private gy(y: number): number {
    return this.origin.top + this.origin.pad + y * this.origin.cell;
  }

  private drawBoard(): void {
    const geo = this.origin;
    const g = this.boardGraphics;
    g.clear();

    // Silver application frame with a hard offset shadow.
    hardShadow(g, geo.left, geo.top, geo.width, geo.height, 3);
    bevelRect(g, geo.left, geo.top, geo.width, geo.height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const innerX = geo.left + 4;
    const innerY = geo.top + 4;
    const innerW = geo.width - 8;
    const innerH = geo.height - 8;

    // Sunken asphalt well with a dithered grain.
    bevelRect(g, innerX, innerY, innerW, innerH, {
      raised: false,
      fill: COL.asphalt,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    ditherFill(
      g,
      innerX + 2,
      innerY + 2,
      innerW - 4,
      innerH - 4,
      COL.asphalt,
      COL.asphaltLight,
      DITHER.check25,
      4,
    );

    // Painted bay lines: bright dividers, dim driving lanes.
    for (let index = 1; index < BOARD_SIZE; index += 1) {
      this.dashedLine(g, this.gx(index), this.gy(0), this.gx(index), this.gy(BOARD_SIZE), COL.bayLine, 6, 6);
      this.dashedLine(g, this.gx(0), this.gy(index), this.gx(BOARD_SIZE), this.gy(index), COL.bayLineDim, 6, 6);
    }

    // Exit lane centerline runs from the gold car to the gate.
    this.dashedLine(
      g,
      this.gx(0),
      this.gy(EXIT_ROW) + Math.floor(geo.cell / 2),
      this.gx(BOARD_SIZE),
      this.gy(EXIT_ROW) + Math.floor(geo.cell / 2),
      COL.lane,
      4,
      4,
    );

    this.drawGate(g);

    // Frame screws in the corners.
    for (const [sx, sy] of [
      [geo.left + 3, geo.top + 3],
      [geo.left + geo.width - 5, geo.top + 3],
      [geo.left + 3, geo.top + geo.height - 5],
      [geo.left + geo.width - 5, geo.top + geo.height - 5],
    ] as const) {
      pixelRect(g, sx, sy, 2, 2, COL.frameDark);
      pixelRect(g, sx, sy, 1, 1, COL.frameLight);
    }
  }

  /** Axis-aligned dashed run, used for bay paint and marquee slots. */
  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    dash = 6,
    gap = 6,
    size = 1,
  ): void {
    const vertical = x0 === x1;
    const length = vertical ? Math.abs(y1 - y0) : Math.abs(x1 - x0);
    const start = vertical ? Math.min(y0, y1) : Math.min(x0, x1);
    const step = Math.max(2, dash + gap);
    for (let offset = 0; offset < length; offset += step) {
      const span = Math.min(dash, length - offset);
      if (vertical) pixelRect(g, x0, start + offset, size, span, color);
      else pixelRect(g, start + offset, y0, span, size, color);
    }
  }

  private drawGate(g: Phaser.GameObjects.Graphics): void {
    const geo = this.origin;
    const x = this.gx(BOARD_SIZE) - 2;
    const y = this.gy(EXIT_ROW);
    const w = geo.exitWidth + 4;
    const h = geo.cell;

    // Checkered exit well.
    wellRect(g, x, y + 2, w, h - 4, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const cellSize = Math.max(2, Math.floor(h / 10));
    const cols = Math.max(2, Math.floor((w - 4) / cellSize));
    const rows = h >= 30 ? 2 : 1;
    for (let col = 0; col < cols; col += 1) {
      for (let row = 0; row < rows; row += 1) {
        const color = (col + row) % 2 === 0 ? COL.exit : VGA.black;
        pixelRect(g, x + 2 + col * cellSize, y + 4 + row * cellSize, cellSize, cellSize, color);
        pixelRect(g, x + 2 + col * cellSize, y + h - 4 - (row + 1) * cellSize, cellSize, cellSize, color);
      }
    }

    // Lane arrow pointing out.
    const midY = y + Math.floor(h / 2);
    const shaftStart = x + 5;
    const tipX = x + w - 6;
    pixelRect(g, shaftStart, midY - 1, Math.max(2, tipX - shaftStart - 3), 2, COL.exit);
    pixelLine(g, tipX - 4, midY - 4, tipX, midY, COL.exit, 2);
    pixelLine(g, tipX - 4, midY + 4, tipX, midY, COL.exit, 2);
  }

  private buildCars(): void {
    this.carsLayer.removeAll(true);
    this.carNodes.clear();
    for (const car of this.session.cars) {
      const body = this.add.graphics();
      const label = this.add
        .text(0, 0, car.main ? "" : String(car.id + 1), pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0, 0);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.beginDrag(car.id, pointer));
      const container = this.add.container(0, 0, [body, label, hit]);
      this.carsLayer.add(container);
      this.carNodes.set(car.id, { container, body, label, hit });
    }
  }

  private carSize(car: Car): { width: number; height: number } {
    const cell = this.origin.cell;
    return {
      width: (car.horiz ? car.len : 1) * cell - 6,
      height: (car.horiz ? 1 : car.len) * cell - 6,
    };
  }

  private centerOf(car: Pick<Car, "len" | "horiz">, x: number, y: number): { x: number; y: number } {
    const cell = this.origin.cell;
    return {
      x: Math.round(this.gx(x) + ((car.horiz ? car.len : 1) * cell) / 2),
      y: Math.round(this.gy(y) + ((car.horiz ? 1 : car.len) * cell) / 2),
    };
  }

  private drawCar(car: Car, node: CarNode): void {
    const { width, height } = this.carSize(car);
    const w = Math.max(8, Math.round(width));
    const h = Math.max(8, Math.round(height));
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const skin = car.main ? MAIN_SKIN : (CAR_SKINS[car.id % CAR_SKINS.length] ?? MAIN_SKIN);
    const selected = this.selected === car.id;
    const g = node.body;
    g.clear();

    // Hard shadow then a chunky beveled body.
    hardShadow(g, x, y, w, h, 2);
    bevelRect(g, x, y, w, h, {
      fill: skin.base,
      light: skin.light,
      dark: skin.dark,
      thickness: 2,
    });

    const along = car.horiz ? w : h;
    const across = car.horiz ? h : w;
    const put = (a0: number, a1: number, c0: number, c1: number, color: number): void => {
      const aa0 = Math.round(a0);
      const aa1 = Math.round(a1);
      const cc0 = Math.round(c0);
      const cc1 = Math.round(c1);
      const px = car.horiz ? x + aa0 : x + cc0;
      const py = car.horiz ? y + cc0 : y + aa0;
      const pw = car.horiz ? aa1 - aa0 : cc1 - cc0;
      const ph = car.horiz ? cc1 - cc0 : aa1 - aa0;
      if (pw <= 0 || ph <= 0) return;
      pixelRect(g, px, py, pw, ph, color);
    };

    // Glass cabin: windshield toward the exit, rear window behind it.
    const glass = MIX.deepNavy;
    put(along * 0.58, along * 0.76, 3, across - 3, glass);
    put(along * 0.12, along * 0.25, 3, across - 3, glass);

    // Chunky wheels poke out of the body.
    const wheelLen = Math.max(3, Math.round(along * 0.1));
    for (const start of [along * 0.18, along * 0.7]) {
      put(start, start + wheelLen, -1, 2, VGA.black);
      put(start, start + wheelLen, across - 2, across + 1, VGA.black);
    }

    // Headlights at the front corners.
    put(along - 4, along - 1, 3, Math.max(4, Math.round(across * 0.3)), VGA.white);
    put(along - 4, along - 1, Math.round(across * 0.7), across - 3, VGA.white);

    // The gold car wears a checkered flag.
    if (car.main) {
      const fx = car.horiz ? x + along * 0.33 : x + across * 0.5;
      const fy = car.horiz ? y + across * 0.5 : y + along * 0.33;
      stampSprite(g, FLAG, { X: VGA.white, o: VGA.black }, fx, fy, Math.max(1, Math.min(2, Math.floor(across / 8))));
    }

    // Selection marquee: white corner brackets around the car.
    if (selected) {
      const len = Math.max(4, Math.min(9, Math.floor(Math.min(w, h) * 0.3)));
      const corners: ReadonlyArray<readonly [number, number, number, number]> = [
        [x - 3, y - 3, len, 2],
        [x - 3, y - 3, 2, len],
        [x + w + 3 - len, y - 3, len, 2],
        [x + w + 1, y - 3, 2, len],
        [x - 3, y + h + 1, len, 2],
        [x - 3, y + h + 1 - len, 2, len],
        [x + w + 3 - len, y + h + 1, len, 2],
        [x + w + 1, y + h + 1 - len, 2, len],
      ];
      for (const [bx, by, bw, bh] of corners) pixelRect(g, bx, by, bw, bh, VGA.white);
    }

    // Number plate for keyboard pickers; hidden when the car is too small.
    const showTag = !car.main && this.origin.cell >= 40;
    node.label.setVisible(showTag);
    if (showTag) {
      pixelRect(g, x + 2, y + 2, 13, 13, MIX.deepNavy);
      node.label.setPosition(x + 4, y + 2);
    }
    node.hit.setSize(w + 4, h + 4);
  }

  private positionCar(car: Car, node: CarNode): void {
    const center = this.centerOf(car, car.x, car.y);
    node.container.setPosition(center.x, center.y);
  }

  private syncCars(animatedId: number | null = null): void {
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (!node) continue;
      const center = this.centerOf(car, car.x, car.y);
      this.tweens.killTweensOf(node.container);
      if (car.id === animatedId) {
        this.tweens.add({
          targets: node.container,
          x: center.x,
          y: center.y,
          duration: 160,
          ease: steppedEase,
        });
      } else {
        node.container.setPosition(center.x, center.y).setAlpha(1);
      }
    }
  }

  private updateSelection(): void {
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (node) this.drawCar(car, node);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    this.origin = this.computeGeometry();
    this.layoutHudWells();
    this.desktop?.setPosition(0, 0).setSize(width, height);
    this.drawHud();
    this.positionHudTexts();
    this.drawBoard();
    for (const car of this.session.cars) {
      const node = this.carNodes.get(car.id);
      if (!node) continue;
      this.drawCar(car, node);
      this.positionCar(car, node);
    }
    this.renderSlots();
    this.positionToast();
  }

  private layoutHudWells(): void {
    const box = this.hudBox;
    const gap = 4;
    const count = box.w >= 360 ? 4 : box.w >= 250 ? 3 : 2;
    const weights = count === 4 ? [2, 1, 1, 1] : count === 3 ? [2, 1, 1] : [2, 1];
    const units = weights.reduce((sum, weight) => sum + weight, 0);
    const inner = box.w - 8;
    const unitW = (inner - gap * (count - 1)) / units;
    const wells: WellBox[] = [];
    let cursor = box.x + 4;
    for (let index = 0; index < count; index += 1) {
      const w = Math.floor(unitW * (weights[index] ?? 1));
      wells.push({ x: Math.round(cursor), y: box.y + 4, w, h: box.h - 8 });
      cursor += w + gap;
    }
    box.wells = wells;
  }

  private drawHud(): void {
    const g = this.hudGraphics;
    if (!g) return;
    g.clear();
    const box = this.hudBox;
    hardShadow(g, box.x, box.y, box.w, box.h, 2);
    bevelRect(g, box.x, box.y, box.w, box.h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    for (const well of box.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
    }
  }

  private buildHudText(): void {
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
  }

  private positionHudTexts(): void {
    this.hudLabels.forEach((text, index) => {
      const well = this.hudBox.wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 4, well.y + 2);
    });
    this.hudValues.forEach((text, index) => {
      const well = this.hudBox.wells[index];
      text.setVisible(Boolean(well));
      if (!well) return;
      const compact = well.h < 34;
      text.setFontSize(compact ? 16 : 24);
      text.setPosition(well.x + 4, well.y + (compact ? 10 : 12));
    });
  }

  private renderSlots(): void {
    this.clearSlots();
    if (this.session.phase !== "playing") return;

    if (this.selected >= 0) {
      const car = this.session.cars.find((candidate) => candidate.id === this.selected);
      if (car) {
        const { width, height } = this.carSize(car);
        const markers = this.add.graphics();
        this.slotsLayer.add(markers);
        for (const move of legalMoves(this.session.cars).filter((candidate) => candidate.id === car.id)) {
          const center = this.centerOf(car, move.x, move.y);
          this.drawSlotMarker(markers, center.x, center.y, width, height);
          const hit = this.add
            .rectangle(center.x, center.y, width, height, VGA.white, 0.001)
            .setInteractive({ useHandCursor: true });
          hit.on("pointerdown", () => this.trySlide(move));
          this.slotsLayer.add(hit);
        }
      }
    }

    if (this.hint) {
      const car = this.session.cars.find((candidate) => candidate.id === this.hint?.id);
      if (car) {
        const { width, height } = this.carSize(car);
        const center = this.centerOf(car, this.hint.x, this.hint.y);
        const pulse = this.add.graphics();
        this.slotsLayer.add(pulse);
        this.drawHintMarker(pulse, center.x, center.y, width, height);
        this.hintTween = this.tweens.add({
          targets: pulse,
          alpha: 0.35,
          duration: 320,
          yoyo: true,
          repeat: -1,
          ease: steppedEase,
        });
      }
    }
  }

  /** Dashed yellow parking bay with a light dither fill. */
  private drawSlotMarker(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    width: number,
    height: number,
  ): void {
    const x = Math.round(cx - width / 2);
    const y = Math.round(cy - height / 2);
    const w = Math.round(width);
    const h = Math.round(height);
    ditherFill(g, x + 2, y + 2, w - 4, h - 4, COL.asphalt, COL.exit, DITHER.check25, 4);
    this.dashedLine(g, x, y, x + w, y, COL.exit, 4, 4);
    this.dashedLine(g, x, y + h, x + w, y + h, COL.exit, 4, 4);
    this.dashedLine(g, x, y, x, y + h, COL.exit, 4, 4);
    this.dashedLine(g, x + w, y, x + w, y + h, COL.exit, 4, 4);
  }

  /** Brighter checker marquee for the hint, tweened in stepped alpha. */
  private drawHintMarker(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    width: number,
    height: number,
  ): void {
    const x = Math.round(cx - width / 2);
    const y = Math.round(cy - height / 2);
    const w = Math.round(width);
    const h = Math.round(height);
    ditherFill(g, x + 2, y + 2, w - 4, h - 4, COL.asphalt, COL.exit, DITHER.check50, 4);
    for (const [bx, by, bw, bh] of [
      [x, y, w, 2],
      [x, y + h - 2, w, 2],
      [x, y, 2, h],
      [x + w - 2, y, 2, h],
    ] as const) {
      pixelRect(g, bx, by, bw, bh, VGA.white);
    }
  }

  private clearSlots(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.slotsLayer?.removeAll(true);
  }

  private rebuild(): void {
    this.selected = -1;
    this.hint = null;
    this.drag = null;
    this.clearSlots();
    this.buildCars();
    this.layout();
    this.updateHud();
  }

  /* ------------------------------ input ------------------------------ */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown", this.onKeyDown, this);
    keyboard?.addCapture("UP,DOWN,LEFT,RIGHT,TAB,SPACE");
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
  }

  private guardInput(): boolean {
    return !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  /** True once the current run ended in a win (kept separate to avoid narrowing). */
  private isRunOver(): boolean {
    return this.session.phase === "won";
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.shell.isPaused()) return;
    const resultOpen = this.shell.isDialogOpen("result");
    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen() && !resultOpen) return;
    if (this.isUiTarget(event)) return;

    if (resultOpen) {
      if (event.code === "KeyR") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "KeyN") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }

    const key = event.key;
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.slideDirection(-1, 0);
        break;
      case "ArrowRight":
      case "KeyD":
        this.slideDirection(1, 0);
        break;
      case "ArrowUp":
      case "KeyW":
        this.slideDirection(0, -1);
        break;
      case "ArrowDown":
      case "KeyS":
        this.slideDirection(0, 1);
        break;
      case "Tab":
        this.cycleSelection(event.shiftKey ? -1 : 1);
        break;
      case "Enter":
      case "Space":
        this.escapeAttempt();
        break;
      case "KeyG":
        this.hintCheat();
        break;
      case "KeyU":
        this.undoMove();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.phase === "won") this.nextLevel();
        break;
      case "KeyB":
        this.togglePad();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      default:
        if (/^[1-9]$/.test(key)) this.selectCar(Number(key) - 1);
        else return;
    }
    event.preventDefault();
  }

  private beginDrag(id: number, pointer: Phaser.Input.Pointer): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const car = this.session.cars.find((candidate) => candidate.id === id);
    const node = this.carNodes.get(id);
    if (!car || !node) return;

    const wasSelected = this.selected === id;
    this.selected = id;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();

    const offsets = legalMoves(this.session.cars)
      .filter((move) => move.id === id)
      .map((move) => (car.horiz ? move.x - car.x : move.y - car.y));
    this.drag = {
      id,
      pointerId: pointer.id,
      startX: pointer.x,
      startY: pointer.y,
      baseX: node.container.x,
      baseY: node.container.y,
      moved: false,
      wasSelected,
      horiz: car.horiz,
      min: Math.min(0, ...offsets),
      max: Math.max(0, ...offsets),
      cells: 0,
    };
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    const cell = this.origin.cell;
    const delta = drag.horiz ? pointer.x - drag.startX : pointer.y - drag.startY;
    if (Math.abs(delta) > 5) drag.moved = true;
    const clamped = Math.max(drag.min * cell, Math.min(drag.max * cell, delta));
    drag.cells = Math.round(clamped / cell);
    this.carNodes
      .get(drag.id)
      ?.container.setPosition(drag.baseX + (drag.horiz ? clamped : 0), drag.baseY + (drag.horiz ? 0 : clamped));
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const drag = this.drag;
    if (!drag || pointer.id !== drag.pointerId) return;
    this.drag = null;

    const car = this.session.cars.find((candidate) => candidate.id === drag.id);
    if (drag.moved && car && drag.cells !== 0) {
      const move: SlideMove = {
        id: drag.id,
        x: car.x + (drag.horiz ? drag.cells : 0),
        y: car.y + (drag.horiz ? 0 : drag.cells),
      };
      if (this.session.slide(move)) {
        this.selected = -1;
        this.hint = null;
        if (this.session.phase !== "won") this.syncCars(drag.id);
        this.renderSlots();
        this.updateHud();
        return;
      }
    }
    if (!drag.moved && drag.wasSelected) {
      this.selected = -1;
      this.renderSlots();
    }
    this.syncCars();
  }

  private trySlide(move: SlideMove): void {
    if (!this.guardInput()) return;
    this.selected = -1;
    this.hint = null;
    if (this.session.slide(move)) {
      if (this.session.phase !== "won") this.syncCars(move.id);
      this.renderSlots();
      this.updateHud();
    }
  }

  private slideDirection(dx: number, dy: number): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    if (this.selected < 0) {
      const main = this.session.cars.find((car) => car.main);
      this.selected = main?.id ?? this.session.cars[0]?.id ?? -1;
    }
    const car = this.session.cars.find((candidate) => candidate.id === this.selected);
    if (!car) return;
    if (car.horiz ? dy !== 0 : dx !== 0) {
      this.toast("Cars only slide along their own length");
      return;
    }

    let target: SlideMove | null = null;
    let targetDistance = 0;
    for (const move of legalMoves(this.session.cars)) {
      if (move.id !== car.id) continue;
      const delta = dx !== 0 ? move.x - car.x : move.y - car.y;
      if (Math.sign(delta) !== (dx !== 0 ? dx : dy)) continue;
      const distance = Math.abs(delta);
      if (distance > targetDistance) {
        target = move;
        targetDistance = distance;
      }
    }
    if (!target) {
      this.toast("Blocked");
      return;
    }
    this.trySlide(target);
  }

  private escapeAttempt(): void {
    if (!this.guardInput() || this.session.phase !== "playing") return;
    const main = this.session.cars.find((car) => car.main);
    if (!main) return;
    this.selected = main.id;
    this.updateSelection();
    if (!this.session.escapeAttempt()) {
      this.toast("The exit lane is blocked");
      this.renderSlots();
      return;
    }
    if (!this.isRunOver()) this.syncCars(main.id);
    this.renderSlots();
    this.updateHud();
  }

  private cycleSelection(direction: number): void {
    if (!this.guardInput()) return;
    const ids = this.session.cars.map((car) => car.id).sort((a, b) => a - b);
    if (ids.length === 0) return;
    const index = ids.indexOf(this.selected);
    const nextIndex = index < 0 ? (direction > 0 ? 0 : ids.length - 1) : (index + direction + ids.length) % ids.length;
    const nextId = ids[nextIndex];
    if (nextId === undefined) return;
    this.selected = nextId;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();
  }

  private selectCar(id: number): void {
    if (!this.guardInput()) return;
    if (!this.session.cars.some((car) => car.id === id)) return;
    this.selected = id;
    this.hint = null;
    this.updateSelection();
    this.renderSlots();
  }

  private togglePad(): void {
    this.padOn = !this.padOn;
    this.shell.setPadsVisible(this.padOn);
    this.toast(this.padOn ? "Touch pad shown" : "Touch pad hidden");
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

  /* ------------------------------ result / toast ------------------------------ */

  private handleWin(result: ParkingWinResult): void {
    this.updateHud();
    this.playEscape();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "won" || this.session.levelIndex !== result.level) return;
      let reason =
        result.moves <= result.par
          ? "At or under par - sharp shuffling."
          : `Par was ${result.par}. Try to shave it down.`;
      if (result.cheated) reason += " Assisted run.";
      if (result.level === CAMPAIGN_LEVELS) reason += " Campaign complete! Endless mode unlocked.";
      else if (result.endless) reason += " Endless level cleared.";

      const best = this.session.best;
      this.shell.showDialog("result", {
        title: result.cheated ? "Escaped (assisted)" : "Escaped!",
        body:
          `${this.session.levelLabel()} - Moves ${result.moves} - Par ${result.par > 0 ? result.par : "-"} - ` +
          `Best ${best ?? "-"}. ${reason}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          {
            label: result.level === CAMPAIGN_LEVELS ? "Start endless" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
        ],
      });
    });
  }

  private handleStuck(): void {
    this.updateHud();
    this.time.delayedCall(420, () => {
      if (this.session.phase !== "stuck") return;
      this.shell.showDialog("result", {
        title: "Gridlocked",
        body: "No car can slide any more. Undo a few moves or replay this level.",
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Undo", variant: "primary", onClick: () => this.undoMove() },
        ],
      });
    });
  }

  private playEscape(): void {
    const main = this.session.cars.find((car) => car.main);
    const node = main ? this.carNodes.get(main.id) : undefined;
    if (!node) return;
    this.tweens.killTweensOf(node.container);
    this.tweens.add({
      targets: node.container,
      x: node.container.x + this.origin.exitWidth + this.origin.cell * 2,
      alpha: 0,
      duration: 420,
      ease: steppedEase,
    });
  }

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setDepth(60);
    }
    this.toastMessage = message;
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.drawToastBox();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private drawToastBox(): void {
    const g = this.toastBox;
    if (!g || !this.toastText || !this.toastMessage) return;
    g.clear();
    const width = Math.max(120, this.toastMessage.length * 7 + 24);
    const height = 24;
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.round(this.scale.height - 12 - height);
    hardShadow(g, x, y, width, height, 2);
    bevelRect(g, x, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    this.toastText.setPosition(Math.round(this.scale.width / 2), y + Math.floor(height / 2));
  }

  private positionToast(): void {
    if (this.toastMessage) this.drawToastBox();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("par", session.par > 0 ? String(session.par) : "-");
    this.shell.setChip("best", session.best === null ? "-" : String(session.best));
    this.shell.setChip("cleared", `${session.cleared}/${CAMPAIGN_LEVELS}`);

    const values = [
      String(session.moves),
      session.par > 0 ? String(session.par) : "-",
      session.best === null ? "-" : String(session.best),
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    ];
    this.hudValues.forEach((text, index) => text.setText(values[index] ?? ""));
    this.hudValues[0]?.setColor(hex(session.par > 0 && session.moves <= session.par ? COL.ok : COL.ink));
  }
}
