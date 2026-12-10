/*
 * Phaser view for Count the Cube. All rules live in logic.ts/session.ts; this
 * file draws the isometric cube stack, the answer entry, the numeric keypad
 * and the wireframe verification view, and turns pointer/keyboard/touch-pad
 * input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./logic";
import { CountCubeSession } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, 'Cascadia Mono', Menlo, monospace";

/* Legacy isometric unit sizes (design space). */
const HW = 22;
const Q = 11;
const SH = 24;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const CUBE_TOP = 0xe0e7ff;
const CUBE_LEFT = 0xa5b4fc;
const CUBE_RIGHT = 0x6366f1;
const CUBE_EDGE = 0x1e1b4b;
const PANEL_FILL = tokenColor("color-surface", "dark") ?? 0x0f1a33;
const PANEL_EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x4f46e5;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x34d399;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ON_ACCENT = tokenValue("color-on-primary", "dark") || "#ffffff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#34d399";
const TEXT_DANGER = tokenValue("color-danger", "dark") || "#f87171";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#fbbf24";

const HINT_MS = 2600;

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

interface FaceShape {
  points: Point[];
  /** null draws an outline only. */
  fill: number | null;
  alpha: number;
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
      if (wireframe) {
        faces.push({ points: shape.left, fill: null, alpha: 1 });
        faces.push({ points: shape.right, fill: null, alpha: 1 });
        faces.push({ points: shape.top, fill: ACCENT, alpha: 0.08 });
      } else {
        faces.push({ points: shape.left, fill: CUBE_LEFT, alpha: 1 });
        faces.push({ points: shape.right, fill: CUBE_RIGHT, alpha: 1 });
        faces.push({ points: shape.top, fill: CUBE_TOP, alpha: 1 });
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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
      originX + point[0] * scale,
      originY + point[1] * scale,
    ];

    const graphics = this.add.graphics();
    layer.add(graphics);

    if (wireframe) {
      graphics.lineStyle(Math.max(1, scale), 0xcbd5e1, 0.45);
      for (const cell of view.grid) {
        this.trace(graphics, cell.map(project));
        graphics.strokePath();
      }
    }

    for (const face of view.faces) {
      const points = face.points.map(project);
      if (face.fill !== null) {
        graphics.fillStyle(face.fill, face.alpha);
        this.trace(graphics, points);
        graphics.fillPath();
      }
      graphics.lineStyle(
        Math.max(0.6, (wireframe ? 0.9 : 0.8) * scale),
        wireframe ? 0x64748b : CUBE_EDGE,
        1,
      );
      this.trace(graphics, points);
      graphics.strokePath();
    }

    for (const column of view.labels) {
      const text = this.add
        .text(originX + column.x * scale, originY + column.y * scale, String(column.value), {
          fontFamily: MONO_FONT,
          fontSize: `${Math.max(9, Math.round(10 * scale))}px`,
          fontStyle: "bold",
          color: "#0f172a",
          stroke: "#ffffff",
          strokeThickness: Math.max(2, Math.round(3 * scale)),
        })
        .setOrigin(0.5);
      layer.add(text);
    }

    if (this.session.reveal && this.session.phase === "play") {
      const pill = this.add
        .text(metrics.board.x + metrics.board.width - 6, metrics.board.y + 6, `Total ${this.session.answer}`, {
          fontFamily: MONO_FONT,
          fontSize: "12px",
          fontStyle: "bold",
          color: TEXT,
          backgroundColor: "#4f46e5",
          padding: { x: 8, y: 4 },
        })
        .setOrigin(1, 0);
      layer.add(pill);
    }
  }

  private drawAnswer(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const { width } = this.scale;
    const phase = this.session.phase;
    const playing = phase === "play";
    const value = playing ? this.answerText || "0" : String(this.session.last?.value ?? 0);
    const color = playing
      ? TEXT
      : this.session.last?.correct
        ? TEXT_SUCCESS
        : TEXT_DANGER;
    const edge = playing ? ACCENT : this.session.last?.correct ? SUCCESS : DANGER;

    const boxWidth = Math.min(150, metrics.keyWidth * 3);
    const boxHeight = Math.min(42, Math.max(30, metrics.keyHeight * 0.95));
    const boxX = width / 2 - boxWidth / 2;
    const boxY = metrics.answerY - boxHeight / 2;

    const graphics = this.add.graphics();
    graphics.fillStyle(PANEL_FILL, 1);
    graphics.fillRoundedRect(boxX, boxY, boxWidth, boxHeight, 10);
    graphics.lineStyle(2, edge, 1);
    graphics.strokeRoundedRect(boxX, boxY, boxWidth, boxHeight, 10);
    layer.add(graphics);

    const text = this.add
      .text(width / 2, metrics.answerY, value, {
        fontFamily: MONO_FONT,
        fontSize: `${Math.round(boxHeight * 0.55)}px`,
        fontStyle: "bold",
        color,
      })
      .setOrigin(0.5);
    layer.add(text);
  }

  private drawFeedback(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const { text, color } = this.feedback();
    const label = this.add
      .text(this.scale.width / 2, metrics.feedbackY, text, {
        fontFamily: UI_FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color,
        align: "center",
      })
      .setOrigin(0.5);
    label.setWordWrapWidth(metrics.board.width);
    layer.add(label);
  }

  private feedback(): { text: string; color: string } {
    const session = this.session;
    if (session.phase === "verify" || session.phase === "over") {
      const last = session.last;
      if (!last) return { text: "", color: TEXT_MUTED };
      if (last.correct) return { text: `Correct — ${last.value} cubes.`, color: TEXT_SUCCESS };
      return {
        text: `You said ${last.value} — off by ${Math.abs(last.value - session.answer)}. Total ${session.answer}.`,
        color: TEXT_DANGER,
      };
    }
    const hint = session.level.hint;
    return { text: hint, color: this.hintUntil > 0 ? TEXT_WARNING : TEXT_MUTED };
  }

  private drawKeypad(layer: Phaser.GameObjects.Container, metrics: BoardMetrics): void {
    const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "C", "0", "OK"];
    const enabled = this.canPlay();
    const totalWidth = metrics.keyWidth * 6 + metrics.keyGap * 5;
    const startX = this.scale.width / 2 - totalWidth / 2;

    keys.forEach((key, index) => {
      const row = Math.floor(index / 6);
      const column = index % 6;
      const x = startX + column * (metrics.keyWidth + metrics.keyGap);
      const y = metrics.keypadTop + row * (metrics.keyHeight + metrics.keyGap);
      this.drawKey(layer, x, y, metrics.keyWidth, metrics.keyHeight, key, enabled);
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
    const graphics = this.add.graphics();
    graphics.fillStyle(primary ? ACCENT : PANEL_FILL, enabled ? 1 : 0.45);
    graphics.fillRoundedRect(x, y, width, height, 9);
    graphics.lineStyle(1, primary ? ACCENT : PANEL_EDGE, 1);
    graphics.strokeRoundedRect(x, y, width, height, 9);
    layer.add(graphics);

    const text = this.add
      .text(x + width / 2, y + height / 2, key, {
        fontFamily: MONO_FONT,
        fontSize: `${Math.max(11, Math.round(height * 0.4))}px`,
        fontStyle: "bold",
        color: enabled ? (primary ? TEXT_ON_ACCENT : TEXT) : TEXT_MUTED,
      })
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
    const width = Math.min(metrics.board.width, 320);
    const height = metrics.keyHeight * 1.3;
    const x = this.scale.width / 2 - width / 2;
    const y =
      metrics.keypadTop +
      (metrics.keyHeight * 2 + metrics.keyGap - height) / 2;

    const graphics = this.add.graphics();
    graphics.fillStyle(ACCENT, 1);
    graphics.fillRoundedRect(x, y, width, height, 10);
    layer.add(graphics);

    const text = this.add
      .text(x + width / 2, y + height / 2, label, {
        fontFamily: UI_FONT,
        fontSize: "14px",
        fontStyle: "bold",
        color: TEXT_ON_ACCENT,
      })
      .setOrigin(0.5);
    layer.add(text);

    const zone = this.add.zone(x, y, width, height).setOrigin(0);
    zone.setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.advance());
    layer.add(zone);
  }

  private trace(graphics: Phaser.GameObjects.Graphics, points: readonly (readonly [number, number])[]): void {
    const first = points[0];
    if (!first) return;
    graphics.beginPath();
    graphics.moveTo(first[0], first[1]);
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index];
      if (!point) continue;
      graphics.lineTo(point[0], point[1]);
    }
    graphics.closePath();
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
