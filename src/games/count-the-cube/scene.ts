/*
 * Phaser view for Count the Cube. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x counting desk - a dithered teal desktop, a sunken graph
 * floor with chunky isometric cube blocks, a paper answer well, a beveled
 * keypad and the wireframe verification view - and turns pointer/keyboard/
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
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./logic";
import { CountCubeSession } from "./session";

const C = cartridge("count-the-cube");

/* OS 9x chrome: teal dithered desktop, silver controls, paper wells. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_LIGHT = VGA.blue;
const TITLE_DEEP = MIX.deepNavy;

/* Cube blocks: light top face, mid left face, dark right face. */
const CUBE_TOP = C.accent;
const CUBE_TOP_LIGHT = VGA.white;
const CUBE_LEFT = VGA.blue;
const CUBE_RIGHT = VGA.navy;
const CUBE_SHADE = MIX.deepNavy;

/* Sunken graph floor. */
const FLOOR = PAPER;
const GRID = MIX.silverLight;
const GRID_EDGE = VGA.gray;

/* Status tones for the feedback strip. */
const OK = VGA.green;
const OK_LIGHT = VGA.lime;
const BAD = VGA.maroon;
const BAD_LIGHT = VGA.red;
const WARN = VGA.olive;

const DESKTOP_KEY = "count-the-cube-desktop";
const FLOOR_KEY = "count-the-cube-floor";

/* Legacy isometric unit sizes (design space). */
const HW = 22;
const Q = 11;
const SH = 24;

const HINT_MS = 2600;

/** 7x6 isometric cube stamped beside the answer digits. */
const CUBE_MARK = [
  "..TTT..",
  ".TTTTT.",
  "TTTTTTT",
  ".LLLRR.",
  ".LLLRR.",
  "..LRR..",
] as const;

export interface CountCubeSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface BoardRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface BoardMetrics {
  board: BoardRect;
  answerY: number;
  feedbackY: number;
  keypadTop: number;
  keyWidth: number;
  keyHeight: number;
  keyGap: number;
}

type Point = readonly [number, number];

type FaceKind = "top" | "left" | "right";

type MarkKind = "info" | "check" | "cross" | "bang";

interface FaceShape {
  kind: FaceKind;
  points: Point[];
  /** false draws an outline only (wireframe view). */
  filled: boolean;
}

interface StackBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

interface StackView {
  faces: FaceShape[];
  grid: Point[][];
  labels: Array<{ x: number; y: number; value: number }>;
  bounds: StackBounds;
}

interface Feedback {
  text: string;
  tone: number;
  ink: number;
  mark: MarkKind;
}

function emptyBounds(): StackBounds {
  return {
    minX: Number.POSITIVE_INFINITY,
    minY: Number.POSITIVE_INFINITY,
    maxX: Number.NEGATIVE_INFINITY,
    maxY: Number.NEGATIVE_INFINITY,
  };
}

function notePoints(bounds: StackBounds, points: readonly Point[]): void {
  for (const [x, y] of points) {
    bounds.minX = Math.min(bounds.minX, x);
    bounds.minY = Math.min(bounds.minY, y);
    bounds.maxX = Math.max(bounds.maxX, x);
    bounds.maxY = Math.max(bounds.maxY, y);
  }
}

/** Back-to-front painting order: smaller x + y is further away. */
function sortedCells(n: number): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let x = 0; x < n; x += 1) for (let y = 0; y < n; y += 1) cells.push([x, y]);
  cells.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));
  return cells;
}

/** The three visible faces of one cube (legacy faces()). */
function facesAt(bx: number, tcy: number): { top: Point[]; left: Point[]; right: Point[] } {
  return {
    top: [
      [bx, tcy - Q],
      [bx + HW, tcy],
      [bx, tcy + Q],
      [bx - HW, tcy],
    ],
    left: [
      [bx - HW, tcy],
      [bx, tcy + Q],
      [bx, tcy + Q + SH],
      [bx - HW, tcy + SH],
    ],
    right: [
      [bx, tcy + Q],
      [bx + HW, tcy],
      [bx + HW, tcy + SH],
      [bx, tcy + Q + SH],
    ],
  };
}

/** Isometric faces (back to front) plus the base grid and column labels. */
function buildStackView(heights: readonly number[], n: number, wireframe: boolean): StackView {
  const bounds = emptyBounds();
  const faces: FaceShape[] = [];
  const grid: Point[][] = [];
  const labels: Array<{ x: number; y: number; value: number }> = [];

  for (let x = 0; x < n; x += 1) {
    for (let y = 0; y < n; y += 1) {
      const bx = x * HW - y * HW;
      const by = x * Q + y * Q;
      const cell: Point[] = [
        [bx, by - Q],
        [bx + HW, by],
        [bx, by + Q],
        [bx - HW, by],
      ];
      grid.push(cell);
      notePoints(bounds, cell);
    }
  }

  for (const [x, y] of sortedCells(n)) {
    const height = heights[x * n + y] ?? 0;
    const bx = x * HW - y * HW;
    const by = x * Q + y * Q;
    for (let level = 0; level < height; level += 1) {
      const shape = facesAt(bx, by - (level + 1) * SH);
      notePoints(bounds, shape.top);
      notePoints(bounds, shape.left);
      notePoints(bounds, shape.right);
      // Top first so the side faces' bevel highlights stay on top of it.
      if (wireframe) {
        faces.push({ kind: "top", points: shape.top, filled: true });
        faces.push({ kind: "left", points: shape.left, filled: false });
        faces.push({ kind: "right", points: shape.right, filled: false });
      } else {
        faces.push({ kind: "top", points: shape.top, filled: true });
        faces.push({ kind: "left", points: shape.left, filled: true });
        faces.push({ kind: "right", points: shape.right, filled: true });
      }
    }
    if (wireframe && height > 0) {
      const labelY = by - height * SH - Q - 5;
      bounds.minX = Math.min(bounds.minX, bx - 10);
      bounds.maxX = Math.max(bounds.maxX, bx + 10);
      bounds.minY = Math.min(bounds.minY, labelY - 10);
      bounds.maxY = Math.max(bounds.maxY, labelY + 4);
      labels.push({ x: bx, y: labelY, value: height });
    }
  }

  return { faces, grid, labels, bounds };
}

/** Phaser view for Count the Cube; rules and run state live elsewhere. */
export class CountCubeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: CountCubeSceneCallbacks;
  private readonly session: CountCubeSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private layer: Phaser.GameObjects.Container | null = null;
  private boardRect: BoardRect = { x: 0, y: 0, width: 0, height: 0 };
  private answerText = "";
  private hintUntil = 0;

  private dragX: number | null = null;
  private dragAccumulator = 0;
  private wheelAt = 0;

  constructor(shell: GameShell, callbacks: CountCubeSceneCallbacks = {}) {
    super("count-the-cube");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new CountCubeSession({ onHud: () => this.updateHud() });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.layer = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.render();
  }

  update(): void {
    const pressed = {
      rotate: this.shell.consumePress(0, "rotate"),
      check: this.shell.consumePress(0, "check"),
      hint: this.shell.consumePress(0, "hint"),
      next: this.shell.consumePress(0, "next"),
    };

    if (this.hintUntil > 0 && this.time.now >= this.hintUntil) {
      this.hintUntil = 0;
      this.render();
    }
    if (this.isFrozen()) return;

    if (pressed.rotate) this.rotate(1);
    else if (pressed.hint) this.showHint();
    else if (pressed.check) this.check();
    else if (pressed.next) this.advance();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    this.consumePadPresses();
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.answerText = "";
    this.hintUntil = 0;
    this.render();
  }

  /** Pause menu: wipes progress and starts a fresh run at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.answerText = "";
    this.hintUntil = 0;
    this.render();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.cheatJump(index);
    this.answerText = "";
    this.hintUntil = 0;
    this.render();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  get revealOn(): boolean {
    return this.session.reveal;
  }

  get xrayOn(): boolean {
    return this.session.xray;
  }

  toggleRevealCheat(): void {
    this.session.toggleReveal();
    this.render();
  }

  toggleXrayCheat(): void {
    this.session.toggleXray();
    this.render();
  }

  autofillAnswer(): void {
    if (this.session.phase !== "play") return;
    this.answerText = String(this.session.autofill());
    this.render();
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canPlay(): boolean {
    return this.session.phase === "play" && !this.isFrozen();
  }

  private consumePadPresses(): void {
    for (const control of ["rotate", "check", "hint", "next"]) {
      this.shell.consumePress(0, control);
    }
  }

  private readonly handleResize = (): void => {
    this.render();
  };

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const layer = this.layer;
    if (!layer) return;
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);
    layer.removeAll(true);
    const metrics = this.measure();
    this.boardRect = metrics.board;
    this.drawBoard(layer, metrics);
    this.drawAnswer(layer, metrics);
    this.drawFeedback(layer, metrics);
    if (this.session.phase === "play") this.drawKeypad(layer, metrics);
    else this.drawAdvanceButton(layer, metrics);
    this.updateHud();
  }

  private measure(): BoardMetrics {
    const { width, height } = this.scale;
    const margin = 12;
    /* The shared touch pad floats over the bottom of the stage. */
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(220, height - padBand - margin);
    const contentWidth = Math.max(220, Math.min(width - margin * 2, 820));
    const compact = usable < 440;

    const keyGap = 5;
    const keyHeight = Math.max(26, Math.min(compact ? 34 : 42, contentWidth * 0.075));
    const keyWidth = (contentWidth - keyGap * 5) / 6;
    const keypadHeight = keyHeight * 2 + keyGap;
    const keypadTop = usable - keypadHeight;
    const feedbackY = keypadTop - (compact ? 12 : 16);
    const answerHeight = compact ? 30 : 38;
    const answerY = feedbackY - 14 - answerHeight / 2;
    const boardTop = 4;
    const boardBottom = answerY - answerHeight / 2 - 8;

    return {
      board: {
        x: width / 2 - contentWidth / 2,
        y: boardTop,
        width: contentWidth,
        height: Math.max(90, boardBottom - boardTop),
      },
      answerY,
      feedbackY,
      keypadTop,
      keyWidth,
      keyHeight,
      keyGap,
    };
  }

  private drawBoard(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const wireframe =
      this.session.phase === "verify" || (this.session.xray && this.session.phase === "play");
    const view = buildStackView(this.session.columnHeights, this.session.n, wireframe);
    const bounds = view.bounds;
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanY = Math.max(1, bounds.maxY - bounds.minY);
    const padding = 12;
    const scale = Math.max(
      0.05,
      Math.min(
        (metrics.board.width - padding * 2) / spanX,
        (metrics.board.height - padding * 2) / spanY,
      ),
    );
    const originX = metrics.board.x + metrics.board.width / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const originY = metrics.board.y + metrics.board.height / 2 - ((bounds.minY + bounds.maxY) / 2) * scale;
    const project = (point: readonly [number, number]): [number, number] => [
      Math.round(originX + point[0] * scale),
      Math.round(originY + point[1] * scale),
    ];

    const board = {
      x: Math.round(metrics.board.x),
      y: Math.round(metrics.board.y),
      width: Math.round(metrics.board.width),
      height: Math.round(metrics.board.height),
    };

    // Silver frame around a sunken well; the well itself stays empty so the
    // dithered graph paper shows through.
    const frame = this.add.graphics();
    layer.add(frame);
    hardShadow(frame, board.x, board.y, board.width, board.height, 2);
    bevelRect(frame, board.x, board.y, board.width, board.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(frame, board.x + 3, board.y + 3, board.width - 6, board.height - 6, {
      raised: false,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Dithered graph paper inside the well, under the grid and the cubes.
    const floorX = board.x + 5;
    const floorY = board.y + 5;
    const floorWidth = board.width - 10;
    const floorHeight = board.height - 10;
    if (floorWidth > 0 && floorHeight > 0) {
      const floor = this.add
        .tileSprite(
          floorX,
          floorY,
          floorWidth,
          floorHeight,
          patternTexture(this, FLOOR_KEY, FLOOR, MIX.silverLight, DITHER.check25, 4),
        )
        .setOrigin(0, 0);
      layer.add(floor);
    }

    const g = this.add.graphics();
    layer.add(g);

    // Graph floor: one seam per cell edge, darker around the outside.
    for (const cell of view.grid) {
      const points = cell.map(project);
      for (let index = 0; index < points.length; index += 1) {
        const from = points[index];
        const to = points[(index + 1) % points.length];
        if (!from || !to) continue;
        pixelLine(g, from[0], from[1], to[0], to[1], GRID, 1);
      }
    }
    const n = this.session.n;
    const corners: Array<Point | undefined> = [
      view.grid[0]?.[0],
      view.grid[(n - 1) * n]?.[1],
      view.grid[n * n - 1]?.[2],
      view.grid[n - 1]?.[3],
    ];
    for (let index = 0; index < corners.length; index += 1) {
      const from = corners[index];
      const to = corners[(index + 1) % corners.length];
      if (!from || !to) continue;
      const a = project(from);
      const b = project(to);
      pixelLine(g, a[0], a[1], b[0], b[1], GRID_EDGE, 1);
    }

    // Cube blocks (or the wireframe skeleton).
    for (const face of view.faces) {
      const points = face.points.map(project);
      if (!wireframe) {
        this.paintCubeFace(g, face.kind, points, scale);
        continue;
      }
      if (face.filled) {
        ditherPolygon(g, points, CUBE_TOP, {
          rowStep: Math.max(3, Math.round(4 * scale)),
          period: 8,
          duty: 3,
        });
        continue;
      }
      this.outline(g, points, face.kind === "left" ? CUBE_LEFT : CUBE_RIGHT, 1);
    }

    // Column totals float above each stack in the verification view.
    for (const column of view.labels) {
      const x = Math.round(originX + column.x * scale);
      const y = Math.round(originY + column.y * scale);
      const text = String(column.value);
      const width = 10 + text.length * 8;
      wellRect(g, x - Math.floor(width / 2), y - 8, width, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      const label = this.add
        .text(x, y, text, pixelTextStyle(12, hex(TITLE), { bold: true }))
        .setOrigin(0.5);
      layer.add(label);
    }

    // Cheat readout: the running total in a paper chip.
    if (this.session.reveal && this.session.phase === "play") {
      const width = 92;
      const height = 18;
      const x = board.x + board.width - 10 - width;
      const y = board.y + 10;
      wellRect(g, x, y, width, height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const label = this.add
        .text(
          x + Math.floor(width / 2),
          y + Math.floor(height / 2),
          `TOTAL ${this.session.answer}`,
          pixelTextStyle(12, hex(TITLE), { bold: true }),
        )
        .setOrigin(0.5);
      layer.add(label);
    }

    // Rotation affordance for the drag/wheel gesture.
    if (this.session.phase === "play" && board.width >= 360) {
      const hint = this.add
        .text(
          board.x + 10,
          board.y + board.height - 10,
          "DRAG / SCROLL TO ROTATE",
          pixelTextStyle(12, hex(INK_MUTED)),
        )
        .setOrigin(0, 1);
      layer.add(hint);
    }
  }

  /** Chunky beveled block face: solid fill plus stepped edge highlights. */
  private paintCubeFace(
    g: Phaser.GameObjects.Graphics,
    kind: FaceKind,
    points: Point[],
    scale: number,
  ): void {
    const fill = kind === "top" ? CUBE_TOP : kind === "left" ? CUBE_LEFT : CUBE_RIGHT;
    const bevel = Math.max(1, Math.round(scale));
    fillPolygon(g, points, fill);

    if (kind === "top") {
      this.edge(g, points, 3, 0, CUBE_TOP_LIGHT, bevel);
      this.edge(g, points, 0, 1, CUBE_TOP_LIGHT, bevel);
      this.edge(g, points, 2, 3, CUBE_LEFT, bevel);
      this.edge(g, points, 1, 2, CUBE_RIGHT, bevel);
      return;
    }
    if (kind === "left") {
      this.edge(g, points, 0, 1, CUBE_TOP, bevel);
      this.edge(g, points, 3, 2, CUBE_SHADE, bevel);
      return;
    }
    this.edge(g, points, 0, 1, CUBE_LEFT, bevel);
    this.edge(g, points, 3, 2, VGA.black, bevel);
  }

  private outline(
    g: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    color: number,
    size: number,
  ): void {
    for (let index = 0; index < points.length; index += 1) {
      const from = points[index];
      const to = points[(index + 1) % points.length];
      if (!from || !to) continue;
      pixelLine(g, from[0], from[1], to[0], to[1], color, size);
    }
  }

  private edge(
    g: Phaser.GameObjects.Graphics,
    points: readonly Point[],
    from: number,
    to: number,
    color: number,
    size: number,
  ): void {
    const a = points[from];
    const b = points[to];
    if (!a || !b) return;
    pixelLine(g, a[0], a[1], b[0], b[1], color, size);
  }

  private answerBox(metrics: BoardMetrics): BoardRect {
    const boxWidth = Math.min(150, metrics.keyWidth * 3);
    const boxHeight = Math.min(42, Math.max(30, metrics.keyHeight * 0.95));
    return {
      x: Math.round(this.scale.width / 2 - boxWidth / 2),
      y: Math.round(metrics.answerY - boxHeight / 2),
      width: Math.round(boxWidth),
      height: Math.round(boxHeight),
    };
  }

  private drawAnswer(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const box = this.answerBox(metrics);
    const phase = this.session.phase;
    const playing = phase === "play";
    const correct = this.session.last?.correct === true;
    const edge = playing ? TITLE : correct ? OK : BAD;
    const value = playing ? this.answerText || "0" : String(this.session.last?.value ?? 0);

    const g = this.add.graphics();
    layer.add(g);

    // Paper well; the top-left bevel carries the result tone.
    wellRect(g, box.x, box.y, box.width, box.height, PAPER, {
      light: CHROME_LIGHT,
      dark: playing ? CHROME_DARK : edge,
      thickness: 2,
    });
    if (!playing) {
      ditherFill(
        g,
        box.x + 2,
        box.y + 2,
        box.width - 4,
        box.height - 4,
        PAPER,
        correct ? OK_LIGHT : BAD_LIGHT,
        DITHER.check25,
        4,
      );
    }

    const markScale = box.height >= 34 ? 2 : 1;
    stampSprite(
      g,
      CUBE_MARK,
      { T: CUBE_TOP, L: CUBE_LEFT, R: CUBE_RIGHT },
      box.x + 12,
      box.y + Math.floor(box.height / 2),
      markScale,
    );

    const size: PixelTextSize = box.height >= 34 ? 32 : 24;
    const color = playing ? (this.answerText ? INK : INK_MUTED) : correct ? OK : BAD;
    const text = this.add
      .text(
        box.x + Math.floor(box.width / 2) + 7,
        box.y + Math.floor(box.height / 2),
        value,
        pixelTextStyle(size, hex(color), { family: "display" }),
      )
      .setOrigin(0.5);
    layer.add(text);
  }

  private drawFeedback(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const height = 18;
    const top = Math.round(metrics.feedbackY - height / 2);
    const x = Math.round(metrics.board.x);
    const width = Math.round(metrics.board.width);

    const g = this.add.graphics();
    layer.add(g);
    wellRect(g, x, top, width, height, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    const feedback = this.feedback();
    const cy = top + Math.floor(height / 2);
    pixelRect(g, x + 6, cy - 5, 10, 10, feedback.tone);
    this.drawMark(g, x + 11, cy, feedback.mark);

    const label = this.add
      .text(x + 22, cy, feedback.text, pixelTextStyle(12, hex(feedback.ink), { bold: true }))
      .setOrigin(0, 0.5);
    label.setWordWrapWidth(Math.max(60, width - 28));
    layer.add(label);
  }

  private feedback(): Feedback {
    const session = this.session;
    if (session.phase === "verify" || session.phase === "over") {
      const last = session.last;
      if (!last) return { text: "", tone: TITLE, ink: INK_MUTED, mark: "info" };
      if (last.correct) {
        return { text: `Correct - ${last.value} cubes.`, tone: OK, ink: OK, mark: "check" };
      }
      return {
        text: `Off by ${Math.abs(last.value - session.answer)}. The stack has ${session.answer}.`,
        tone: BAD,
        ink: BAD,
        mark: "cross",
      };
    }
    if (this.hintUntil > 0) {
      return { text: session.level.hint, tone: WARN, ink: WARN, mark: "bang" };
    }
    return { text: session.level.hint, tone: TITLE, ink: INK_MUTED, mark: "info" };
  }

  /** Tiny 5x5 status glyphs inside the feedback square. */
  private drawMark(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    mark: MarkKind,
  ): void {
    const x = cx - 2;
    const y = cy - 2;
    if (mark === "check") {
      pixelLine(g, x, y + 2, x + 2, y + 4, VGA.white, 2);
      pixelLine(g, x + 2, y + 4, x + 5, y, VGA.white, 2);
      return;
    }
    if (mark === "cross") {
      pixelLine(g, x, y, x + 4, y + 4, VGA.white, 2);
      pixelLine(g, x + 4, y, x, y + 4, VGA.white, 2);
      return;
    }
    if (mark === "bang") {
      pixelRect(g, x + 2, y, 2, 3, VGA.white);
      pixelRect(g, x + 2, y + 4, 2, 1, VGA.white);
      return;
    }
    pixelRect(g, x + 2, y, 2, 1, VGA.white);
    pixelRect(g, x + 2, y + 2, 2, 3, VGA.white);
  }

  private drawKeypad(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];
    const enabled = this.canPlay();
    const totalWidth = metrics.keyWidth * 6 + metrics.keyGap * 5;
    const startX = this.scale.width / 2 - totalWidth / 2;

    // Raised silver tray behind the keys.
    const tray = this.add.graphics();
    layer.add(tray);
    bevelRect(
      tray,
      Math.round(metrics.board.x),
      Math.round(metrics.keypadTop - 4),
      Math.round(metrics.board.width),
      Math.round(metrics.keyHeight * 2 + metrics.keyGap + 8),
      { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 },
    );

    keys.forEach((key, index) => {
      const row = Math.floor(index / 6);
      const column = index % 6;
      const x = Math.round(startX + column * (metrics.keyWidth + metrics.keyGap));
      const y = Math.round(metrics.keypadTop + row * (metrics.keyHeight + metrics.keyGap));
      this.drawKey(
        layer,
        x,
        y,
        Math.round(metrics.keyWidth),
        Math.round(metrics.keyHeight),
        key,
        enabled,
      );
    });
  }

  private drawKey(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    key: string,
    enabled: boolean,
  ): void {
    const primary = key === "OK";
    const clear = key === "C";
    const g = this.add.graphics();
    layer.add(g);

    if (primary) {
      bevelRect(g, x, y, width, height, {
        fill: enabled ? TITLE : MIX.silverLight,
        light: enabled ? TITLE_LIGHT : CHROME_LIGHT,
        dark: enabled ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
    } else {
      bevelRect(g, x, y, width, height, {
        fill: enabled ? CHROME : MIX.silverLight,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    const size: PixelTextSize = height >= 34 ? 16 : 14;
    const color = !enabled ? INK_MUTED : primary ? VGA.white : clear ? BAD : INK;
    const text = this.add
      .text(
        x + Math.floor(width / 2),
        y + Math.floor(height / 2),
        key,
        pixelTextStyle(size, hex(color), { bold: true }),
      )
      .setOrigin(0.5);
    layer.add(text);

    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0);
    zone.setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.pressKey(key));
    layer.add(zone);
  }

  private drawAdvanceButton(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const label =
      this.session.phase === "over"
        ? "Play again"
        : this.session.lives <= 0
          ? "See results"
          : "Next level";
    const width = Math.round(Math.min(metrics.board.width, 320));
    const height = Math.max(30, Math.round(metrics.keyHeight * 1.3));
    const x = Math.round(this.scale.width / 2 - width / 2);
    const y = Math.round(
      metrics.keypadTop + (metrics.keyHeight * 2 + metrics.keyGap - height) / 2,
    );

    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, x, y, width, height, 2);
    bevelRect(g, x, y, width, height, {
      fill: TITLE,
      light: TITLE_LIGHT,
      dark: TITLE_DEEP,
      thickness: 2,
    });

    const text = this.add
      .text(
        x + Math.floor(width / 2),
        y + Math.floor(height / 2),
        label,
        pixelTextStyle(14, hex(VGA.white), { bold: true }),
      )
      .setOrigin(0.5);
    layer.add(text);

    const zone = this.add.zone(x, y, width, height).setOrigin(0);
    zone.setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.advance());
    layer.add(zone);
  }

  private updateHud(): void {
    const session = this.session;
    const level = session.levelIndex;
    this.shell.setChip(
      "level",
      level > CAMPAIGN_LEVELS ? `Endless ${level}` : `${level}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("best", `L${session.bestLevel} · ${session.bestScore}`);
  }

  /* -------------------------------- gameplay --------------------------------- */

  private rotate(direction: number): void {
    if (this.session.phase === "over" || this.isFrozen()) return;
    this.session.rotate(direction);
    this.render();
  }

  private pressKey(key: string): void {
    if (!this.canPlay()) return;
    if (key >= "0" && key <= "9") {
      if (this.answerText.length < 3) this.answerText += key;
    } else if (key === "C") {
      this.answerText = "";
    } else if (key === "OK") {
      this.check();
      return;
    }
    this.render();
  }

  private check(): void {
    if (!this.canPlay() || this.answerText === "") return;
    const value = Number.parseInt(this.answerText, 10);
    if (!Number.isFinite(value)) return;
    this.session.submit(value);
    this.render();
  }

  private advance(): void {
    if (this.session.phase === "verify") {
      const outcome = this.session.next();
      this.answerText = "";
      if (outcome === "over") {
        this.render();
        this.showResult();
        return;
      }
      if (outcome === "next") this.render();
      return;
    }
    if (this.session.phase === "over") this.restartLevel();
  }

  private showHint(): void {
    if (!this.canPlay()) return;
    this.hintUntil = this.time.now + HINT_MS;
    this.render();
  }

  private showResult(): void {
    const result = this.session.result();
    this.shell.showDialog("result", {
      title: "Game over",
      body: `Out of lives at level ${result.level}. Score ${result.score} · best level ${result.bestLevel} · best score ${result.bestScore}.`,
      actions: [{ label: "Play again", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  /* --------------------------------- input ----------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("wheel", this.onWheel, this);
  }

  private isInsideBoard(pointer: Phaser.Input.Pointer): boolean {
    const rect = this.boardRect;
    return (
      pointer.x >= rect.x &&
      pointer.x <= rect.x + rect.width &&
      pointer.y >= rect.y &&
      pointer.y <= rect.y + rect.height
    );
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (!this.isInsideBoard(pointer) || this.isFrozen()) return;
    this.dragX = pointer.x;
    this.dragAccumulator = 0;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (this.dragX === null) return;
    this.dragAccumulator += pointer.x - this.dragX;
    this.dragX = pointer.x;
    while (this.dragAccumulator >= 60) {
      this.dragAccumulator -= 60;
      this.rotate(1);
    }
    while (this.dragAccumulator <= -60) {
      this.dragAccumulator += 60;
      this.rotate(-1);
    }
  }

  private onPointerUp(): void {
    this.dragX = null;
    this.dragAccumulator = 0;
  }

  private onWheel(
    pointer: Phaser.Input.Pointer,
    _objects: Phaser.GameObjects.GameObject[],
    _deltaX: number,
    deltaY: number,
  ): void {
    if (!this.isInsideBoard(pointer) || this.isFrozen()) return;
    const now = this.time.now;
    if (now - this.wheelAt < 150) return;
    this.wheelAt = now;
    this.rotate(deltaY > 0 ? 1 : -1);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
    }
    if (this.isFrozen()) return;

    if (event.key >= "0" && event.key <= "9") {
      this.pressKey(event.key);
      event.preventDefault();
      return;
    }
    if (event.code === "Backspace") {
      event.preventDefault();
      if (this.canPlay()) {
        this.answerText = this.answerText.slice(0, -1);
        this.render();
      }
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyE") {
      event.preventDefault();
      this.rotate(1);
      return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyQ") {
      event.preventDefault();
      this.rotate(-1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      if (this.session.phase === "verify" || this.session.phase === "over") this.advance();
      else this.check();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.shell.hideDialog("help");
    this.callbacks.onCheats?.();
  }
}
