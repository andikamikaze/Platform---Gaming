/*
 * Phaser view for Connect Four. Rules, AI and campaign state live in
 * logic.ts/session.ts; this file draws the board and turns pointer, keyboard
 * and touch-pad input into drops.
 *
 * Visuals follow the OS 9x pixel design system: a raised silver frame around a
 * sunken blue board well, stamped elliptical slots and discs, a stepped aim
 * arrow and two HUD wells. The kit lives in src/engine/pixel.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { COLS, type CellRef, type Player, ROWS, cellAt, lowRow } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ConnectFourSession, levelLabel, type RoundResult } from "./session";

const C = cartridge("connect-four");

/* Desktop and board. The cartridge fallback is the navy board family. */
const BACKGROUND = C.fieldDeep;
const DESK = C.fieldDeep;
const DESK_DEEP = VGA.black;
const FRAME = VGA.silver;
const FRAME_LIGHT = VGA.white;
const FRAME_DARK = MIX.inkMuted;
const BOARD = C.field;
const BOARD_DEEP = C.fieldDeep;

/* Slots: a dark socket with a lit bottom lip. */
const SLOT = VGA.black;
const SLOT_DEEP = MIX.night;
const SLOT_RIM = VGA.blue;

/* Discs: classic Connect Four red and yellow, stamped with a bevel. */
const RED = VGA.red;
const RED_RIM = VGA.maroon;
const YELLOW = VGA.yellow;
const YELLOW_RIM = VGA.olive;

const AI_DELAY_MS = 650;
const HINT_MS = 2600;
const FRAME_PAD = 8;
const BAR_H = 30;
/** Room above the board for the HUD wells and the aim arrow. */
const RESERVE_TOP = 64;

export interface ConnectFourSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

export class ConnectFourScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ConnectFourSceneHooks;
  readonly session: ConnectFourSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private face: Phaser.GameObjects.TileSprite | null = null;
  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private slotGraphics: Phaser.GameObjects.Graphics | null = null;
  private barGraphics: Phaser.GameObjects.Graphics | null = null;
  private hoverGraphics: Phaser.GameObjects.Graphics | null = null;
  private discsLayer: Phaser.GameObjects.Container | null = null;
  private marksLayer: Phaser.GameObjects.Container | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private readonly hitZones: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = { left: 0, top: 0, cell: 64 };

  private hoverColumn: number | null = null;
  private cursorColumn = 3;
  private cursorVisible = false;
  private onlineVersion = -1;
  private oneShotHint: number | null = null;
  private busy = false;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: RoundResult | null = null;

  constructor(shell: GameShell, hooks: ConnectFourSceneHooks) {
    super("connect-four");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ConnectFourSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        1,
        1,
        patternTexture(this, "connect-four-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);
    this.boardGraphics = this.add.graphics().setDepth(0);
    this.face = this.add
      .tileSprite(
        0,
        0,
        1,
        1,
        patternTexture(this, "connect-four-face", BOARD, BOARD_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(1);
    this.slotGraphics = this.add.graphics().setDepth(2);
    this.hoverGraphics = this.add.graphics().setDepth(3);
    this.discsLayer = this.add.container(0, 0).setDepth(4);
    this.marksLayer = this.add.container(0, 0).setDepth(5);
    this.barGraphics = this.add.graphics().setDepth(6);
    this.turnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setDepth(7);
    this.scoreText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setDepth(7);
    this.createHitZones();
    this.layout();
    this.rebuild(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(): void {
    this.pollPad();
    this.updateAi();
    this.syncOnline();
  }

  private syncOnline(): void {
    const version = this.session.online?.version ?? -1;
    if (version === this.onlineVersion) return;
    this.onlineVersion = version;
    this.rebuild(true);
    this.updateHud();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild(true);
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuild(true);
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild(true);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.cheatJump(index);
    this.rebuild(true);
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  undoCheat(): void {
    if (!this.session.undo()) return;
    this.cancelAi();
    this.cancelResult();
    this.pendingResult = null;
    this.oneShotHint = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.rebuild(true);
    this.updateHud();
  }

  get weakEnabled(): boolean {
    return this.session.cheats.weak;
  }

  get threatsEnabled(): boolean {
    return this.session.cheats.threats;
  }

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get skipArmed(): boolean {
    return this.session.skipAi;
  }

  get aiStrength(): "Easy" | "Hard" {
    return this.session.difficulty === "hard" ? "Hard" : "Easy";
  }

  toggleWeakCheat(): void {
    this.session.toggleWeak();
    this.updateHud();
  }

  toggleThreatsCheat(): void {
    this.session.toggleThreats();
    this.redrawMarks();
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.redrawMarks();
  }

  toggleSkipCheat(): void {
    this.session.toggleSkip();
    this.updateHud();
  }

  toggleDifficultyCheat(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canPlay(): boolean {
    return !this.isFrozen() && !this.session.over && this.session.turnIsHuman;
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
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen() || this.session.over || !this.session.turnIsHuman) return;
    if (target instanceof HTMLElement && target.closest("button")) return;
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveCursor(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space" || event.code === "ArrowDown") {
      if (this.cursorVisible) {
        event.preventDefault();
        this.tryDrop(this.cursorColumn);
      }
      return;
    }
    const digit = Number(event.key);
    if (Number.isInteger(digit) && digit >= 1 && digit <= COLS) {
      event.preventDefault();
      this.cursorColumn = digit - 1;
      this.cursorVisible = true;
      this.tryDrop(this.cursorColumn);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const drop = this.shell.consumePress(0, "drop");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.moveCursor(-1);
    if (right) this.moveCursor(1);
    if (drop && this.cursorVisible) this.tryDrop(this.cursorColumn);
    if (hint) this.showHint();
  }

  private moveCursor(delta: number): void {
    this.cursorVisible = true;
    this.cursorColumn = Phaser.Math.Clamp(this.cursorColumn + delta, 0, COLS - 1);
    this.redrawHover();
  }

  /* --------------------------------- board ---------------------------------- */

  private createHitZones(): void {
    for (let col = 0; col < COLS; col += 1) {
      const zone = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.tryDrop(col));
      zone.on("pointerover", () => {
        this.hoverColumn = col;
        this.redrawHover();
      });
      zone.on("pointerout", () => {
        if (this.hoverColumn === col) this.hoverColumn = null;
        this.redrawHover();
      });
      this.hitZones.push(zone);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 18;
    const cell = Math.max(
      24,
      Math.floor(
        Math.min(
          (width - margin * 2) / COLS,
          (height - margin * 2 - RESERVE_TOP) / ROWS,
          92,
        ),
      ),
    );
    const boardWidth = cell * COLS;
    const boardHeight = cell * ROWS;
    const left = Math.floor((width - boardWidth) / 2);
    const top = Math.floor(Math.max(RESERVE_TOP, (height - boardHeight) / 2 + RESERVE_TOP / 2));
    this.metrics = { left, top, cell };

    this.desk?.setSize(width, height);
    this.face?.setPosition(left, top).setSize(boardWidth, boardHeight);
    this.drawBoard();
    this.drawBar();
    this.hitZones.forEach((zone, col) => {
      zone.setPosition(Math.round(left + (col + 0.5) * cell), top + boardHeight / 2);
      zone.setSize(cell, boardHeight);
    });
    this.rebuild(true);
  }

  private get discRadius(): number {
    return Math.max(4, Math.round(this.metrics.cell * 0.34));
  }

  private get slotRadius(): number {
    return Math.max(6, Math.round(this.metrics.cell * 0.4));
  }

  private cellCenter(row: number, col: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    return {
      x: Math.round(left + (col + 0.5) * cell),
      y: Math.round(top + (row + 0.5) * cell),
    };
  }

  private drawBoard(): void {
    const g = this.boardGraphics;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    const width = cell * COLS;
    const height = cell * ROWS;
    g.clear();

    // Hard offset shadow, then the raised silver frame.
    hardShadow(g, left - FRAME_PAD, top - FRAME_PAD, width + FRAME_PAD * 2, height + FRAME_PAD * 2, 3);
    bevelRect(g, left - FRAME_PAD, top - FRAME_PAD, width + FRAME_PAD * 2, height + FRAME_PAD * 2, {
      fill: FRAME,
      light: FRAME_LIGHT,
      dark: FRAME_DARK,
      thickness: 2,
    });

    // Sunken well around the blue face; the face itself is a dithered tile.
    bevelRect(g, left - 4, top - 4, width + 8, height + 8, {
      raised: false,
      fill: BOARD_DEEP,
      light: FRAME_LIGHT,
      dark: FRAME_DARK,
      thickness: 2,
    });
    pixelRect(g, left, top, width, height, BOARD_DEEP);

    // Sunken circular sockets: lit bottom lip, dark ring, deep interior.
    const s = this.slotGraphics;
    if (!s) return;
    s.clear();
    const slot = this.slotRadius;
    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const center = this.cellCenter(row, col);
        pixelEllipse(s, center.x, center.y, slot, slot, SLOT_RIM);
        pixelEllipse(s, center.x, center.y - 1, slot, slot, SLOT);
        pixelEllipse(s, center.x, center.y - 1, slot - 2, slot - 2, SLOT_DEEP);
      }
    }
  }

  /* ------------------------------- rendering -------------------------------- */

  private rebuild(instant: boolean): void {
    this.rebuildDiscs(instant);
    this.redrawMarks();
    this.redrawHover();
  }

  private rebuildDiscs(instant: boolean): void {
    const layer = this.discsLayer;
    if (!layer) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);
    this.busy = false;

    const last = this.session.lastMove;
    const winners = new Set(
      (this.session.winCells ?? []).map(([r, c]: CellRef) => `${r},${c}`),
    );
    const finished = this.session.over;

    for (let row = 0; row < ROWS; row += 1) {
      for (let col = 0; col < COLS; col += 1) {
        const player = cellAt(this.session.grid, row, col);
        if (!player) continue;
        const center = this.cellCenter(row, col);
        const isLast = Boolean(last && last.row === row && last.col === col);
        const animate = !instant && isLast;
        const dim = finished && Boolean(this.session.winCells) && !winners.has(`${row},${col}`);
        const disc = this.makeDisc(
          center.x,
          animate ? this.metrics.top - this.metrics.cell : center.y,
          player,
          dim,
        );
        if (animate) {
          this.busy = true;
          this.tweens.add({
            targets: disc,
            y: center.y,
            duration: 260,
            ease: (t: number) => Phaser.Math.Easing.Stepped(t, 6),
            onComplete: () => {
              this.busy = false;
            },
          });
        }
      }
    }
  }

  private makeDisc(
    x: number,
    y: number,
    player: Player,
    dim: boolean,
  ): Phaser.GameObjects.Container {
    const radius = this.discRadius;
    const graphics = this.add.graphics();
    const red = player === 1;
    const body = dim ? (red ? VGA.maroon : VGA.olive) : red ? RED : YELLOW;
    const rim = dim ? (red ? MIX.deepMaroon : MIX.deepOlive) : red ? RED_RIM : YELLOW_RIM;

    // Stamped disc: hard seat shadow, dark rim, face nudged up-left so the
    // bevel reads light on the top-left and dark on the bottom-right.
    pixelEllipse(graphics, 1, 2, radius, radius, VGA.black);
    pixelEllipse(graphics, 0, 0, radius, radius, rim);
    pixelEllipse(graphics, -1, -1, radius - 1, radius - 1, body);
    if (!dim) {
      ditherEllipse(
        graphics,
        -Math.round(radius * 0.3),
        -Math.round(radius * 0.35),
        Math.max(2, Math.round(radius * 0.5)),
        Math.max(2, Math.round(radius * 0.35)),
        VGA.white,
        { cellX: 2, cellY: 2 },
      );
      pixelRect(
        graphics,
        -Math.round(radius * 0.6),
        -Math.round(radius * 0.7),
        2,
        2,
        VGA.white,
      );
    }
    const container = this.add.container(x, y, [graphics]);
    this.discsLayer?.add(container);
    return container;
  }

  private redrawMarks(): void {
    const layer = this.marksLayer;
    if (!layer) return;
    layer.removeAll(true);

    const win = this.session.winCells;
    if (win && win.length > 0) {
      const g = this.add.graphics();
      for (let index = 0; index + 1 < win.length; index += 1) {
        const from = win[index];
        const to = win[index + 1];
        if (!from || !to) continue;
        const a = this.cellCenter(from[0], from[1]);
        const b = this.cellCenter(to[0], to[1]);
        this.dashedLine(g, a.x, a.y, b.x, b.y, VGA.white);
      }
      const ring = Math.round(this.discRadius) + 3;
      for (const [row, col] of win) {
        const center = this.cellCenter(row, col);
        pixelEllipseOutline(g, center.x, center.y, ring, ring, VGA.white, 2);
      }
      layer.add(g);
    }

    if (!this.session.over && this.session.cheats.threats) {
      const threats = this.session.threats();
      if (threats) {
        const g = this.add.graphics();
        const labels = new Map<number, string[]>();
        for (const seat of [2, 1] as const) {
          const color = seat === 2 ? VGA.yellow : VGA.lime;
          threats[seat].forEach((plies, col) => {
            const row = lowRow(this.session.grid, col);
            if (row < 0) return;
            const center = this.cellCenter(row, col);
            const radius =
              seat === 2
                ? Math.round(this.discRadius)
                : Math.max(4, Math.round(this.discRadius * 0.76));
            this.dottedEllipse(g, center.x, center.y, radius, radius, color, 14, 2);
            labels.set(col, [...(labels.get(col) ?? []), String(plies)]);
          });
        }
        layer.add(g);
        labels.forEach((plies, col) => {
          const row = lowRow(this.session.grid, col);
          if (row < 0) return;
          const center = this.cellCenter(row, col);
          const text = this.add
            .text(center.x, center.y, plies.join("/"), pixelTextStyle(12, hex(VGA.white), { bold: true }))
            .setOrigin(0.5);
          text.setStroke(hex(VGA.black), 3);
          layer.add(text);
        });
      }
    }

    const hint = this.currentHint();
    if (hint !== null) {
      const { left, top, cell } = this.metrics;
      const x = left + (hint + 0.5) * cell;
      const row = lowRow(this.session.grid, hint);
      if (row >= 0) {
        const center = this.cellCenter(row, hint);
        const g = this.add.graphics();
        this.drawAimArrow(g, x, top - 24, VGA.yellow);
        pixelEllipseOutline(
          g,
          center.x,
          center.y,
          Math.round(this.discRadius) + 3,
          Math.round(this.discRadius) + 3,
          VGA.yellow,
          2,
        );
        layer.add(g);
        const label = this.add
          .text(x, top + 4, "BEST", {
            ...pixelTextStyle(12, hex(VGA.black), { bold: true }),
            backgroundColor: hex(VGA.yellow),
            padding: { left: 4, right: 4, top: 2, bottom: 2 },
          })
          .setOrigin(0.5, 0);
        layer.add(label);
      }
    }
  }

  private currentHint(): number | null {
    if (this.session.over) return null;
    if (this.oneShotHint !== null) return this.oneShotHint;
    if (this.session.cheats.hint && this.session.turnIsHuman) return this.session.hintColumn();
    return null;
  }

  private redrawHover(): void {
    const g = this.hoverGraphics;
    if (!g) return;
    g.clear();
    const col = this.hoverColumn ?? (this.cursorVisible ? this.cursorColumn : null);
    if (col === null) return;
    const { left, top, cell } = this.metrics;
    const x = left + col * cell;
    const height = cell * ROWS;
    const player = this.session.myColor;
    const color = player === 1 ? RED : YELLOW;
    const row = lowRow(this.session.grid, col);
    const canDrop = !this.session.over && this.session.turnIsHuman && row >= 0;
    const tint = canDrop ? color : VGA.gray;

    // Sunken column selector: dark top/left, tinted bottom/right.
    pixelRect(g, x + 2, top + 2, 2, height - 4, VGA.black);
    pixelRect(g, x + 2, top + 2, cell - 4, 2, VGA.black);
    pixelRect(g, x + cell - 4, top + 2, 2, height - 4, tint);
    pixelRect(g, x + 2, top + height - 4, cell - 4, 2, tint);

    this.drawAimArrow(g, x + cell / 2, top - 24, tint);

    if (!canDrop) return;
    const center = this.cellCenter(row, col);
    ditherEllipse(
      g,
      center.x,
      center.y,
      Math.round(this.discRadius),
      Math.round(this.discRadius),
      color,
      { cellX: 2, cellY: 2 },
    );
    pixelEllipseOutline(
      g,
      center.x,
      center.y,
      Math.round(this.discRadius),
      Math.round(this.discRadius),
      color,
      2,
    );
  }

  /** Stepped, stamped down-arrow used by both the aim and hint markers. */
  private drawAimArrow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    color: number,
  ): void {
    const shape: ReadonlyArray<readonly [number, number]> = [
      [-2, 0],
      [2, 0],
      [2, 4],
      [5, 4],
      [5, 6],
      [8, 6],
      [8, 8],
      [0, 12],
      [-8, 8],
      [-8, 6],
      [-5, 6],
      [-5, 4],
      [-2, 4],
    ];
    const cx = Math.round(x);
    const cy = Math.round(y);
    fillPolygon(
      g,
      shape.map(([px, py]) => [cx + px + 2, cy + py + 2] as const),
      VGA.black,
    );
    fillPolygon(
      g,
      shape.map(([px, py]) => [cx + px, cy + py] as const),
      color,
    );
  }

  /** Dashes a straight line in whole-pixel runs. */
  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const length = Math.hypot(dx, dy);
    if (length < 1) return;
    const run = 6;
    for (let d = 0; d < length; d += run * 2) {
      const t0 = d / length;
      const t1 = Math.min(1, (d + run) / length);
      pixelLine(g, x0 + dx * t0, y0 + dy * t0, x0 + dx * t1, y0 + dy * t1, color, 2);
    }
  }

  /** Dotted ellipse ring: a square dot at even steps around the perimeter. */
  private dottedEllipse(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    color: number,
    dots = 14,
    size = 2,
  ): void {
    const count = Math.max(6, Math.round(dots));
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      pixelRect(
        g,
        Math.round(cx + Math.cos(angle) * rx),
        Math.round(cy + Math.sin(angle) * ry),
        size,
        size,
        color,
      );
    }
  }

  /* --------------------------------- actions -------------------------------- */

  private tryDrop(col: number): void {
    if (!this.canPlay()) return;
    this.cursorColumn = col;
    this.cursorVisible = true;
    if (this.session.humanDrop(col)) this.afterMove();
  }

  private afterMove(): void {
    this.oneShotHint = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.rebuild(false);
    this.updateHud();
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const col = this.session.hintColumn();
    if (col === null) return;
    this.oneShotHint = col;
    this.redrawMarks();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.redrawMarks();
    });
  }

  private updateAi(): void {
    if (this.aiTimer) {
      if (this.isFrozen() || !this.session.needsAi()) this.cancelAi();
      return;
    }
    if (this.isFrozen() || !this.session.needsAi()) return;
    this.aiTimer = this.time.delayedCall(AI_DELAY_MS, () => {
      this.aiTimer = null;
      if (this.isFrozen() || !this.session.needsAi()) return;
      if (this.session.aiDrop()) this.afterMove();
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const online = session.onlineMode;
    this.shell.setChip("turn", session.over ? "OVER" : session.turn === 1 ? "RED" : "YELLOW");
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("you", online ? `You: ${session.myColor === 1 ? "Red" : "Yellow"}` : "You: Red");
    this.shell.setChip("level", online ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      online
        ? `${session.online?.state.scores[session.onlineSeat] ?? 0}W`
        : `${session.score.wins}W \u00b7 ${session.score.losses}L \u00b7 ${session.score.draws}D`,
    );
    this.shell.setChip(
      "best",
      online ? `Room ${session.online?.code ?? ""}` : session.bestStreak > 0 ? `${session.bestStreak}W` : "\u2014",
    );
    this.shell.setChip("mode", online ? "Online" : `AI ${this.aiStrength}`);
    this.shell.setActiveSeat(session.onlineSeat as 0 | 1 | 2 | 3);
    this.updateBar();
  }

  private statusText(): string {
    const session = this.session;
    if (session.onlineMode) {
      if (session.over) {
        if (session.winner === 0) return "Draw";
        return session.winner === session.myColor ? "You win" : "You lose";
      }
      return session.turnIsHuman ? "Your turn" : `P${session.turn} thinking`;
    }
    if (session.over) {
      if (session.winner === 0) return "Draw";
      return session.winner === 1 ? "You win" : "AI wins";
    }
    if (session.turn === 1) {
      return session.level.objective.type === "win_in"
        ? `Win in ${session.level.objective.moves}`
        : "Your turn";
    }
    return "AI thinking";
  }

  /** Two sunken HUD wells above the board: whose turn, and the score. */
  private drawBar(): void {
    const g = this.barGraphics;
    if (!g) return;
    const { left, top, cell } = this.metrics;
    const width = cell * COLS;
    const barW = width + FRAME_PAD * 2;
    const barX = left - FRAME_PAD;
    const barY = top - 62;

    g.clear();
    hardShadow(g, barX, barY, barW, BAR_H, 2);
    bevelRect(g, barX, barY, barW, BAR_H, {
      fill: FRAME,
      light: FRAME_LIGHT,
      dark: FRAME_DARK,
      thickness: 2,
    });

    const innerY = barY + 5;
    const innerH = BAR_H - 10;
    const gap = 6;
    const cellW = Math.floor((barW - 10 - gap) / 2);
    const turnX = barX + 5;
    const scoreX = turnX + cellW + gap;
    wellRect(g, turnX, innerY, cellW, innerH, VGA.white, { thickness: 1 });
    wellRect(g, scoreX, innerY, cellW, innerH, VGA.white, { thickness: 1 });

    const player = this.session.over ? this.session.winner : this.session.turn;
    const swatchX = turnX + 10;
    const swatchY = innerY + Math.floor(innerH / 2);
    pixelEllipse(g, swatchX, swatchY, 5, 5, discColor(player));
    pixelEllipseOutline(g, swatchX, swatchY, 5, 5, VGA.black, 1);

    this.turnText?.setPosition(turnX + 20, innerY + 4);
    this.scoreText?.setPosition(scoreX + 6, innerY + 4);
  }

  private updateBar(): void {
    this.turnText?.setText(this.turnLabel());
    this.scoreText?.setText(this.scoreLabel());
    this.drawBar();
  }

  private get compactBar(): boolean {
    return this.metrics.cell < 40;
  }

  private turnLabel(): string {
    const s = this.session;
    if (s.over) {
      if (s.winner === 0) return "DRAW";
      const win = s.winner === 1 ? "RED" : "YELLOW";
      return this.compactBar ? `${win[0]} WIN` : `${win} WINS`;
    }
    if (this.compactBar) return s.turnIsHuman ? "YOU" : "AI";
    const color = s.turn === 1 ? "RED" : "YELLOW";
    if (s.onlineMode) return `${color} ${s.turnIsHuman ? "YOUR TURN" : "WAIT"}`;
    return `${color} ${s.turnIsHuman ? "YOUR TURN" : "AI"}`;
  }

  private scoreLabel(): string {
    const s = this.session;
    if (s.onlineMode) return `SCORE ${s.online?.state.scores[s.onlineSeat] ?? 0}W`;
    const { wins, losses, draws } = s.score;
    return this.compactBar ? `${wins}-${losses}-${draws}` : `SCORE ${wins}W ${losses}L ${draws}D`;
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.pendingResult = result;
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(750, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: RoundResult): void {
    if (this.session.onlineMode) {
      const title = result.draw ? "Draw" : result.won ? "You win!" : "You lose";
      const actions: DialogAction[] = [
        { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
        { label: "Close" },
      ];
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${title === "Draw" ? "Papan penuh." : title === "You win!" ? "Kamu menyambung empat lebih dulu." : "Lawan menyambung empat lebih dulu."}`,
        actions,
      });
      return;
    }
    const title = result.draw ? "Draw" : result.won ? "You win!" : "AI wins";
    const parts = [`Level ${result.level} \u00b7 ${result.name}. ${this.session.objectiveText}.`];
    parts.push(`Session ${result.score.wins}-${result.score.losses}-${result.score.draws}.`);
    if (result.won) {
      parts.push(
        result.campaignComplete
          ? "Campaign complete - endless levels unlocked."
          : `Level ${result.level + 1} unlocked.`,
      );
    } else {
      parts.push("Try this level again.");
    }
    if (result.assisted) parts.push("Cheat used - best streak not saved.");
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}

/** Disc colour for a seat; 0 (draw) falls back to neutral gray. */
function discColor(player: Player | 0): number {
  if (player === 1) return RED;
  if (player === 2) return YELLOW;
  return VGA.gray;
}
