/*
 * Phaser view for Tic Tac Toe. Rules, AI and campaign state live in
 * logic.ts/levels.ts/session.ts; this file draws the 3x3 board as a retro OS
 * window (silver chrome, sunken paper well, VGA glyphs) and turns pointer,
 * keyboard and touch-pad input into moves.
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
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { Player } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TicTacToeSession, levelLabel, markLabel, type RoundResult } from "./session";

const C = cartridge("tic-tac-toe");

/* OS 9x chrome: teal desktop, silver window, navy title bar, white paper. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const GRID = VGA.gray;
const GRID_LIGHT = MIX.silverLight;
const INK = VGA.black;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_ICON = VGA.white;
const X_COLOR = VGA.blue;
const X_SHADE = VGA.navy;
const O_COLOR = VGA.red;
const O_SHADE = VGA.maroon;
const MUTED_MARK = VGA.silver;
const MUTED_SHADE = MIX.silverLight;
const GHOST_MARK = VGA.gray;
const GHOST_SHADE = MIX.silverLight;
const HOVER_TINT = C.accent;
const HINT_TINT = VGA.yellow;
const WIN_TINT = VGA.yellow;
const CURSOR = VGA.navy;

const AI_DELAY_MS = 480;
const RESULT_DELAY_MS = 650;
const HINT_MS = 2600;
const BOARD_CELLS = 9;

const TITLE_H = 18;
const WELLS_H = 38;

const DEPTH = { desk: 0, board: 1, tint: 2, marks: 3, overlay: 4, hud: 5, text: 6, input: 10 } as const;

export interface TicTacToeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  chromeX: number;
  chromeY: number;
  chromeW: number;
  chromeH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  titleH: number;
  wellsX: number;
  wellsY: number;
  wellsW: number;
  wellW: [number, number, number];
}

interface MarkColors {
  main: number;
  shade: number;
}

const EMPTY_METRICS: BoardMetrics = {
  left: 0,
  top: 0,
  cell: 0,
  chromeX: 0,
  chromeY: 0,
  chromeW: 0,
  chromeH: 0,
  titleX: 0,
  titleY: 0,
  titleW: 0,
  titleH: TITLE_H,
  wellsX: 0,
  wellsY: 0,
  wellsW: 0,
  wellW: [0, 0, 0],
};

/** Paint step for the stepped tween/ease: chunky frames, no smooth easing. */
function stepped(t: number, frames: number): number {
  return Math.floor(t * frames) / frames;
}

export class TicTacToeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TicTacToeSceneHooks;
  readonly session: TicTacToeSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardGraphics: Phaser.GameObjects.Graphics | null = null;
  private tintGraphics: Phaser.GameObjects.Graphics | null = null;
  private marksLayer: Phaser.GameObjects.Container | null = null;
  private overlayGraphics: Phaser.GameObjects.Graphics | null = null;
  private turnGlyph: Phaser.GameObjects.Graphics | null = null;
  private readonly hitZones: Phaser.GameObjects.Rectangle[] = [];
  private metrics: BoardMetrics = EMPTY_METRICS;

  private titleText: Phaser.GameObjects.Text | null = null;
  private metaText: Phaser.GameObjects.Text | null = null;
  private turnLabel: Phaser.GameObjects.Text | null = null;
  private turnValue: Phaser.GameObjects.Text | null = null;
  private youLabel: Phaser.GameObjects.Text | null = null;
  private youValue: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;

  private hover = -1;
  private cursor = 4;
  private cursorVisible = false;
  private oneShotHint: number | null = null;
  private busy = false;
  private winT = 1;
  private winTween: Phaser.Tweens.Tween | null = null;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: RoundResult | null = null;

  constructor(shell: GameShell, hooks: TicTacToeSceneHooks) {
    super("tic-tac-toe");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TicTacToeSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    const { width, height } = this.scale;
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        width,
        height,
        patternTexture(this, "ttt-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(DEPTH.desk);
    this.boardGraphics = this.add.graphics().setDepth(DEPTH.board);
    this.tintGraphics = this.add.graphics().setDepth(DEPTH.tint);
    this.marksLayer = this.add.container(0, 0).setDepth(DEPTH.marks);
    this.overlayGraphics = this.add.graphics().setDepth(DEPTH.overlay);
    this.turnGlyph = this.add.graphics().setDepth(DEPTH.hud);
    this.createTexts();
    this.createHitZones();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.aiTimer?.remove(false);
      this.resultTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.updateHud();
  }

  update(): void {
    this.pollPad();
    this.updateAi();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild(true);
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild(true);
    this.updateHud();
  }

  newPuzzle(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.newPuzzle(101 + Math.floor(Math.random() * 300));
    this.rebuild(true);
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.rebuild(true);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.session.start(Math.max(1, Math.floor(index)), true);
    this.rebuild(true);
    this.updateHud();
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

  get hintEnabled(): boolean {
    return this.session.cheats.hint;
  }

  get skipArmed(): boolean {
    return this.session.skipAi;
  }

  get aiStrength(): "Easy" | "Perfect" {
    return this.session.difficulty === "easy" ? "Easy" : "Perfect";
  }

  toggleHintCheat(): void {
    this.session.toggleHint();
    this.redrawOverlay();
  }

  toggleSkipCheat(): void {
    this.session.toggleSkip();
    this.updateHud();
  }

  toggleDifficultyCheat(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  playBestCheat(): void {
    if (this.session.playBestCheat()) this.afterMove();
  }

  undoCheat(): void {
    if (!this.session.undo()) return;
    this.cancelTimers();
    this.pendingResult = null;
    this.busy = false;
    this.shell.hideDialog("result");
    this.rebuild(true);
    this.updateHud();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.busy;
  }

  private canPlay(cell: number): boolean {
    return (
      !this.isFrozen() &&
      !this.session.over &&
      this.session.turn === this.session.humanMark &&
      !this.session.board[cell]
    );
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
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
    if (event.code === "KeyN") {
      event.preventDefault();
      this.newPuzzle();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (this.isFrozen() || this.session.over || this.session.turn !== this.session.humanMark) return;
    if (target instanceof HTMLElement && target.closest("button")) return;

    if (/^[1-9]$/.test(event.key)) {
      event.preventDefault();
      this.cursor = Number(event.key) - 1;
      this.cursorVisible = true;
      this.tryPlace(this.cursor);
      return;
    }
    if (
      event.code === "ArrowLeft" ||
      event.code === "ArrowRight" ||
      event.code === "ArrowUp" ||
      event.code === "ArrowDown"
    ) {
      event.preventDefault();
      this.cursorVisible = true;
      this.moveCursor(event.code);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      if (this.cursorVisible) {
        event.preventDefault();
        this.tryPlace(this.cursor);
      }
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
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const place = this.shell.consumePress(0, "place");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (left) this.moveCursor("ArrowLeft");
    if (right) this.moveCursor("ArrowRight");
    if (up) this.moveCursor("ArrowUp");
    if (down) this.moveCursor("ArrowDown");
    if (place) this.tryPlace(this.cursor);
    if (hint) this.showHint();
  }

  private moveCursor(code: string): void {
    const row = Math.floor(this.cursor / 3);
    const col = this.cursor % 3;
    if (code === "ArrowLeft") this.cursor = row * 3 + ((col + 2) % 3);
    else if (code === "ArrowRight") this.cursor = row * 3 + ((col + 1) % 3);
    else if (code === "ArrowUp") this.cursor = ((row + 2) % 3) * 3 + col;
    else this.cursor = ((row + 1) % 3) * 3 + col;
    this.cursorVisible = true;
    this.redrawOverlay();
  }

  /* --------------------------------- board ---------------------------------- */

  private createHitZones(): void {
    for (let index = 0; index < BOARD_CELLS; index += 1) {
      const zone = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setDepth(DEPTH.input)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => {
        this.hover = -1;
        this.cursorVisible = false;
        this.tryPlace(index);
      });
      zone.on("pointerover", () => {
        this.hover = index;
        this.cursorVisible = false;
        this.redrawOverlay();
      });
      zone.on("pointerout", () => {
        if (this.hover === index) this.hover = -1;
        this.redrawOverlay();
      });
      this.hitZones.push(zone);
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    // Chrome around the board: 24px horizontally, 88px vertically.
    const maxCellW = Math.floor((width - margin * 2 - 24) / 3);
    const maxCellH = Math.floor((height - margin * 2 - 88) / 3);
    const cell = Math.max(32, Math.min(maxCellW, maxCellH, 132));
    const board = cell * 3;
    const chromeW = board + 24;
    const chromeH = board + 88;
    const chromeX = Math.floor((width - chromeW) / 2);
    const chromeY = Math.floor((height - chromeH) / 2);
    const wellsX = chromeX + 6;
    const wellsY = chromeY + 46 + board;
    const wellsW = chromeW - 12;
    const usable = wellsW - 8;
    const wellTurn = Math.floor(usable * 0.44);
    const wellYou = Math.floor(usable * 0.2);
    const wellScore = usable - wellTurn - wellYou;

    this.metrics = {
      left: chromeX + 12,
      top: chromeY + 34,
      cell,
      chromeX,
      chromeY,
      chromeW,
      chromeH,
      titleX: chromeX + 4,
      titleY: chromeY + 4,
      titleW: chromeW - 8,
      titleH: TITLE_H,
      wellsX,
      wellsY,
      wellsW,
      wellW: [wellTurn, wellYou, wellScore],
    };

    this.desktop?.setSize(width, height);
    this.drawBoard();
    this.positionTexts();
    this.hitZones.forEach((zone, index) => {
      const center = this.cellCenter(index);
      zone.setPosition(center.x, center.y);
      zone.setSize(cell, cell);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = zone.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
        input.hitArea.setSize(cell, cell);
      }
    });
    this.rebuild(true);
    this.updateHud();
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.metrics;
    const half = Math.floor(cell / 2);
    return {
      x: left + (index % 3) * cell + half,
      y: top + Math.floor(index / 3) * cell + half,
    };
  }

  private drawBoard(): void {
    const g = this.boardGraphics;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (m.cell <= 0) return;
    const board = m.cell * 3;

    hardShadow(g, m.chromeX, m.chromeY, m.chromeW, m.chromeH, 3);
    bevelRect(g, m.chromeX, m.chromeY, m.chromeW, m.chromeH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Title bar with a stamped 3x3 board icon.
    pixelRect(g, m.titleX, m.titleY, m.titleW, m.titleH, TITLE);
    this.drawTitleIcon(g, m.titleX + 7, m.titleY + 4);
    pixelRect(g, m.titleX, m.titleY + m.titleH - 1, m.titleW, 1, INK);

    // Sunken paper well that holds the grid.
    wellRect(g, m.left - 6, m.top - 6, board + 12, board + 12, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // 2px bevel grid: dark groove with a light step on the lower/right side.
    for (let line = 1; line < 3; line += 1) {
      const gx = m.left + line * m.cell;
      pixelRect(g, gx - 1, m.top, 2, board, GRID);
      pixelRect(g, gx + 1, m.top, 1, board, GRID_LIGHT);
      const gy = m.top + line * m.cell;
      pixelRect(g, m.left, gy - 1, board, 2, GRID);
      pixelRect(g, m.left, gy + 1, board, 1, GRID_LIGHT);
    }

    // Status wells: turn / you / score.
    const offsets = this.wellOffsets();
    for (let i = 0; i < 3; i += 1) {
      wellRect(g, m.wellsX + (offsets[i] ?? 0), m.wellsY, m.wellW[i] ?? 0, WELLS_H, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private drawTitleIcon(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const size = 10;
    const step = 3;
    pixelRect(g, x, y, size, size, TITLE_ICON);
    for (let i = 1; i < 3; i += 1) {
      pixelRect(g, x + i * step, y, 1, size, TITLE);
      pixelRect(g, x, y + i * step, size, 1, TITLE);
    }
  }

  private wellOffsets(): [number, number, number] {
    const [turn, you] = this.metrics.wellW;
    return [0, turn + 4, turn + you + 8];
  }

  private positionTexts(): void {
    const m = this.metrics;
    this.titleText?.setPosition(m.titleX + 21, m.titleY + 3);
    this.metaText?.setPosition(m.titleX + m.titleW - 6, m.titleY + 3);
    const labels = [this.turnLabel, this.youLabel, this.scoreLabel];
    const values = [this.turnValue, this.youValue, this.scoreValue];
    const offsets = this.wellOffsets();
    for (let i = 0; i < 3; i += 1) {
      const x = m.wellsX + (offsets[i] ?? 0);
      labels[i]?.setPosition(x + 5, m.wellsY + 4);
      values[i]?.setPosition(x + 5, m.wellsY + 18);
    }
  }

  /* ------------------------------- rendering -------------------------------- */

  private rebuild(instant: boolean): void {
    if (instant) {
      this.winTween?.stop();
      this.winTween = null;
      this.winT = 1;
    }
    this.rebuildMarks(instant);
    this.redrawOverlay();
  }

  private rebuildMarks(instant: boolean): void {
    const layer = this.marksLayer;
    if (!layer) return;
    for (const child of layer.getAll()) this.tweens.killTweensOf(child);
    layer.removeAll(true);
    this.busy = false;

    const winLine = this.session.winLine;
    for (let index = 0; index < BOARD_CELLS; index += 1) {
      const mark = this.session.board[index];
      if (!mark) continue;
      const dimmed = this.session.over && winLine !== null && !winLine.includes(index);
      const container = this.makeMark(index, mark, dimmed);
      if (!instant && index === this.session.last) {
        container.setScale(0.4);
        this.busy = true;
        this.tweens.add({
          targets: container,
          scaleX: 1,
          scaleY: 1,
          duration: 180,
          ease: (t: number) => stepped(t, 4),
          onComplete: () => {
            this.busy = false;
          },
        });
      }
    }
  }

  private makeMark(index: number, mark: Player, dimmed: boolean): Phaser.GameObjects.Container {
    const center = this.cellCenter(index);
    const graphics = this.add.graphics();
    this.drawMark(
      graphics,
      0,
      0,
      mark,
      this.metrics.cell,
      dimmed ? { main: MUTED_MARK, shade: MUTED_SHADE } : undefined,
    );
    const container = this.add.container(center.x, center.y, [graphics]);
    this.marksLayer?.add(container);
    return container;
  }

  /** Chunky VGA glyph: X as pixel-line runs, O as a stepped ellipse outline. */
  private drawMark(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    mark: Player,
    size: number,
    colors?: MarkColors,
  ): void {
    const arm = Math.max(4, Math.round(size * 0.27));
    const thick = Math.max(2, Math.round(size * 0.105));
    const main = colors?.main ?? (mark === 1 ? X_COLOR : O_COLOR);
    const shade = colors?.shade ?? (mark === 1 ? X_SHADE : O_SHADE);

    if (mark === 1) {
      const o = Math.floor(thick / 2);
      pixelLine(g, cx - arm - o + 2, cy - arm - o + 2, cx + arm - o + 2, cy + arm - o + 2, shade, thick);
      pixelLine(g, cx + arm - o + 2, cy - arm - o + 2, cx - arm - o + 2, cy + arm - o + 2, shade, thick);
      pixelLine(g, cx - arm - o, cy - arm - o, cx + arm - o, cy + arm - o, main, thick);
      pixelLine(g, cx + arm - o, cy - arm - o, cx - arm - o, cy + arm - o, main, thick);
    } else {
      const ring = Math.min(thick, Math.max(2, Math.round(arm / 2)));
      pixelEllipseOutline(g, cx + 2, cy + 2, arm, arm, shade, ring);
      pixelEllipseOutline(g, cx, cy, arm, arm, main, ring);
    }
  }

  private redrawOverlay(): void {
    const g = this.overlayGraphics;
    if (!g) return;
    g.clear();
    const tint = this.tintGraphics;
    tint?.clear();
    const m = this.metrics;
    if (m.cell <= 0) return;

    // Corner tick on the last placed cell.
    if (this.session.last >= 0 && !this.session.over) {
      const x = m.left + (this.session.last % 3) * m.cell;
      const y = m.top + Math.floor(this.session.last / 3) * m.cell;
      pixelRect(g, x + 3, y + 3, 7, 2, HOVER_TINT);
      pixelRect(g, x + 3, y + 3, 2, 7, HOVER_TINT);
    }

    // Winning line: dithered tint on the cells plus a stepped stroke.
    const winLine = this.session.winLine;
    if (this.session.over && winLine && this.session.winner !== 0) {
      for (const index of winLine) {
        const x = m.left + (index % 3) * m.cell;
        const y = m.top + Math.floor(index / 3) * m.cell;
        if (tint) {
          ditherFill(tint, x + 8, y + 8, m.cell - 16, m.cell - 16, PAPER, WIN_TINT, DITHER.check25, 4);
        }
      }
      const start = this.cellCenter(winLine[0]);
      const end = this.cellCenter(winLine[2]);
      const t = Math.max(0, Math.min(1, this.winT));
      const ex = Math.round(start.x + (end.x - start.x) * t);
      const ey = Math.round(start.y + (end.y - start.y) * t);
      const thick = Math.max(4, Math.round(m.cell * 0.08));
      const step = Math.max(5, Math.round(m.cell * 0.09));
      const won = this.session.winner === 1;
      this.steppedLine(g, start.x + 2, start.y + 2, ex + 2, ey + 2, won ? X_SHADE : O_SHADE, step, thick);
      this.steppedLine(g, start.x, start.y, ex, ey, won ? X_COLOR : O_COLOR, step, thick);
    }

    // Hover / keyboard preview: dithered cell plus a ghost glyph.
    const preview = this.hover >= 0 ? this.hover : this.cursorVisible ? this.cursor : -1;
    if (preview >= 0 && this.canPlay(preview)) {
      const x = m.left + (preview % 3) * m.cell;
      const y = m.top + Math.floor(preview / 3) * m.cell;
      ditherFill(g, x + 4, y + 4, m.cell - 8, m.cell - 8, PAPER, HOVER_TINT, DITHER.check25, 4);
      const center = this.cellCenter(preview);
      this.drawMark(g, center.x, center.y, this.session.humanMark, m.cell, {
        main: GHOST_MARK,
        shade: GHOST_SHADE,
      });
    }

    // Hint cell: yellow dither with corner brackets.
    const hint = this.currentHint();
    if (hint !== null) {
      const x = m.left + (hint % 3) * m.cell;
      const y = m.top + Math.floor(hint / 3) * m.cell;
      ditherFill(g, x + 6, y + 6, m.cell - 12, m.cell - 12, PAPER, HINT_TINT, DITHER.check25, 4);
      this.drawHintFrame(g, x + 3, y + 3, m.cell - 6, m.cell - 6, MIX.deepOlive);
    }

    // Keyboard cursor.
    if (this.cursorVisible && !this.session.over) {
      const x = m.left + (this.cursor % 3) * m.cell;
      const y = m.top + Math.floor(this.cursor / 3) * m.cell;
      this.dashedPixelRect(g, x + 2, y + 2, m.cell - 4, m.cell - 4, CURSOR);
    }
  }

  private steppedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    step: number,
    thickness: number,
  ): void {
    const dx = x1 - x0;
    const dy = y1 - y0;
    g.fillStyle(color, 1);
    if (Math.abs(dx) >= Math.abs(dy)) {
      if (dx === 0) return;
      const span = Math.abs(dx);
      const dir = dx > 0 ? 1 : -1;
      for (let offset = 0; offset < span; offset += step) {
        const run = Math.min(step, span - offset);
        const x = x0 + offset * dir;
        const y = Math.round(y0 + (dy * offset) / span);
        g.fillRect(Math.min(x, x + run * dir), y, run, thickness);
      }
    } else {
      const span = Math.abs(dy);
      const dir = dy > 0 ? 1 : -1;
      for (let offset = 0; offset < span; offset += step) {
        const run = Math.min(step, span - offset);
        const y = y0 + offset * dir;
        const x = Math.round(x0 + (dx * offset) / span);
        g.fillRect(x, Math.min(y, y + run * dir), thickness, run);
      }
    }
  }

  private dashedPixelRect(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    dash = 6,
    gap = 4,
    thickness = 2,
  ): void {
    g.fillStyle(color, 1);
    for (let offset = 0; offset < width; offset += dash + gap) {
      const run = Math.min(dash, width - offset);
      g.fillRect(x + offset, y, run, thickness);
      g.fillRect(x + offset, y + height - thickness, run, thickness);
    }
    for (let offset = 0; offset < height; offset += dash + gap) {
      const run = Math.min(dash, height - offset);
      g.fillRect(x, y + offset, thickness, run);
      g.fillRect(x + width - thickness, y + offset, thickness, run);
    }
  }

  private drawHintFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ): void {
    const len = Math.max(6, Math.floor(Math.min(width, height) * 0.28));
    const t = 3;
    g.fillStyle(color, 1);
    for (const [cx, cy, sx, sy] of [
      [x, y, 1, 1],
      [x + width, y, -1, 1],
      [x, y + height, 1, -1],
      [x + width, y + height, -1, -1],
    ] as const) {
      g.fillRect(sx > 0 ? cx : cx - len, sy > 0 ? cy : cy - t, len, t);
      g.fillRect(sx > 0 ? cx : cx - t, sy > 0 ? cy : cy - len, t, len);
    }
  }

  private currentHint(): number | null {
    if (this.session.over) return null;
    if (this.oneShotHint !== null) return this.oneShotHint;
    if (this.session.cheats.hint && this.session.turn === this.session.humanMark) {
      return this.session.hintCell();
    }
    return null;
  }

  /* --------------------------------- actions -------------------------------- */

  private tryPlace(cell: number): void {
    if (!this.canPlay(cell)) return;
    if (this.session.place(cell, this.session.humanMark)) this.afterMove();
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
    const cell = this.session.hintCell();
    if (cell === null) return;
    this.oneShotHint = cell;
    this.redrawOverlay();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.oneShotHint = null;
      this.redrawOverlay();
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
      if (this.session.aiMove()) this.afterMove();
    });
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.oneShotHint = null;
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private createTexts(): void {
    const label = (text: string): Phaser.GameObjects.Text =>
      this.add
        .text(0, 0, text, pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
        .setDepth(DEPTH.text);
    const value = (): Phaser.GameObjects.Text =>
      this.add.text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true })).setDepth(DEPTH.text);

    this.titleText = this.add
      .text(0, 0, "TIC TAC TOE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setDepth(DEPTH.text);
    this.metaText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white)))
      .setOrigin(1, 0)
      .setDepth(DEPTH.text);
    this.turnLabel = label("TURN");
    this.turnValue = value();
    this.youLabel = label("YOU");
    this.youValue = value();
    this.scoreLabel = label("SCORE");
    this.scoreValue = value();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("turn", session.over ? "OVER" : markLabel(session.turn));
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("you", `You: ${markLabel(session.humanMark)}`);
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      `${session.score.wins}W \u00b7 ${session.score.losses}L \u00b7 ${session.score.draws}D`,
    );
    this.shell.setChip("streak", String(session.streakCount));
    this.shell.setChip("best", session.bestStreak > 0 ? `${session.bestStreak}W` : "\u2014");
    this.syncWells();
  }

  private statusText(): string {
    const session = this.session;
    if (session.over) {
      if (session.winner === 0) return "Draw";
      return session.winner === session.humanMark ? "You win" : "Bot wins";
    }
    return session.turn === session.humanMark ? "Your turn" : "Bot thinking";
  }

  /** Keeps the in-canvas status wells in step with the session. */
  private syncWells(): void {
    const m = this.metrics;
    if (m.cell <= 0) return;
    const s = this.session;
    const turnW = m.wellW[0];
    const tiny = turnW < 70;
    const short = turnW < 118;

    const status = s.over
      ? s.winner === 0
        ? "DRAW"
        : s.winner === s.humanMark
          ? "WIN"
          : "LOSS"
      : s.turn === s.humanMark
        ? short
          ? "YOU"
          : "YOUR TURN"
        : "BOT";

    this.turnLabel?.setVisible(!tiny);
    this.youLabel?.setVisible(!tiny);
    this.scoreLabel?.setVisible(!tiny);

    const valueY = m.wellsY + (tiny ? 12 : 18);
    this.turnValue
      ?.setPosition(m.wellsX + 5, valueY)
      .setText(tiny ? markLabel(s.turn) : status);
    this.youValue
      ?.setPosition(m.wellsX + m.wellW[0] + 9, valueY)
      .setText(markLabel(s.humanMark));
    this.scoreValue
      ?.setPosition(m.wellsX + m.wellW[0] + m.wellW[1] + 13, valueY)
      .setText(
        m.wellW[2] < 92
          ? `${s.score.wins}-${s.score.losses}-${s.score.draws}`
          : `${s.score.wins}W ${s.score.losses}L ${s.score.draws}D`,
      );

    this.metaText?.setText(`LV ${levelLabel(s.levelIndex)} \u00b7 S${s.streakCount}`);
    this.metaText?.setVisible(m.chromeW >= 260);
    this.drawTurnGlyph(tiny);
  }

  private drawTurnGlyph(hidden: boolean): void {
    const g = this.turnGlyph;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (hidden || m.cell <= 0) return;
    const mark = this.session.over && this.session.winner !== 0 ? this.session.winner : this.session.turn;
    this.drawMark(g, m.wellsX + m.wellW[0] - 12, m.wellsY + 26, mark, 14);
  }

  private handleRoundEnd(result: RoundResult): void {
    this.updateHud();
    this.pendingResult = result;
    this.scheduleResult();
    if (this.session.winLine) {
      this.winTween?.stop();
      this.winT = 0;
      this.winTween = this.tweens.add({
        targets: this,
        winT: 1,
        duration: 320,
        ease: (t: number) => stepped(t, 5),
        onUpdate: () => this.redrawOverlay(),
        onComplete: () => {
          this.winTween = null;
          this.winT = 1;
          this.redrawOverlay();
        },
      });
    }
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: RoundResult): void {
    const title = result.draw ? "Draw" : result.won ? "You win!" : "Bot wins";
    const parts: string[] = [];
    parts.push(
      result.practice
        ? `Practice puzzle ${result.level}.`
        : `Level ${result.level} \u00b7 ${result.name}.`,
    );
    parts.push(`Session ${result.score.wins}-${result.score.losses}-${result.score.draws}.`);
    if (result.won) {
      if (result.practice) parts.push("Practice puzzle solved.");
      else if (result.campaignComplete) parts.push("Campaign complete - endless levels unlocked.");
      else parts.push(`Level ${result.level + 1} unlocked.`);
    } else if (result.draw) {
      parts.push("Perfect defence holds a draw. Try again.");
    } else {
      parts.push("Try this level again.");
    }
    if (result.assisted) parts.push("Cheat-assisted - best streak not saved.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.practice
          ? "New puzzle"
          : result.level >= CAMPAIGN_LEVELS
            ? "Next endless"
            : "Next level",
        variant: "primary",
        onClick: () => {
          if (result.practice) this.newPuzzle();
          else this.nextLevel();
        },
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
