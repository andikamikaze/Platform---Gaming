/*
 * Phaser view for Chomp. Rules, AI and campaign state live in logic.ts and
 * session.ts; this file draws the chocolate tray and turns pointer, keyboard
 * and touch-pad input into bites.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * window with a navy title bar, a beveled chocolate slab in a sunken well and
 * a pixel skull stamped on the poison square. All game rules stay in the
 * session; this file only reads them.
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
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { type ChompMove, biteSize, isLegalMove } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { ChompSession, levelLabel, type ChompResult } from "./session";

/* Chomp has no cartridge entry yet, so the neutral fallback set is used. */
const C = cartridge("chomp");

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = C.field;
const TITLE_INK = VGA.white;

/* Chocolate: warm brown face, lighter moulded lip, near-black groove. */
const CHOCO = MIX.brown;
const CHOCO_LIGHT = MIX.brownLight;
const CHOCO_DARK = MIX.deepMaroon;

/* Poison square: a toxic green tile under a bone skull. */
const POISON = VGA.green;
const POISON_LIGHT = VGA.lime;
const POISON_DARK = MIX.deepGreen;
const BONE = VGA.white;
const BONE_SHADE = VGA.silver;

const PREVIEW_TINT = C.paper;
const WARN = C.danger;
const HINT_TICK = C.accent;
const CURSOR_TICK = VGA.yellow;

const AI_DELAY_MS = 520;
const HINT_MS = 2800;

const TITLE_H = 20;
const STATUS_H = 26;
const FRAME_PAD = 8;
const FRAME_GAP = 6;

/* 11x10 skull: X is bone, s the jaw shade, dots stay transparent. */
const SKULL_MAP = [
  "...#####...",
  "..#######..",
  ".#########.",
  "###########",
  "##..###..##",
  "##..###..##",
  ".####.####.",
  ".#########.",
  "..#######..",
  "..#.#.#.#..",
] as const;
const SKULL_PALETTE: Record<string, number> = { X: BONE, s: BONE_SHADE };

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  gap: number;
  gridW: number;
  gridH: number;
  slabPad: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  titleY: number;
  statusX: number;
  statusY: number;
  statusCell: number;
  statusRightX: number;
  statusRightW: number;
}

export interface ChompSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class ChompScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: ChompSceneHooks;
  readonly session: ChompSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private trayGraphics: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private overlayLayer: Phaser.GameObjects.Container | null = null;
  private crumbLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleLevelText: Phaser.GameObjects.Text | null = null;
  private chipTurnText: Phaser.GameObjects.Text | null = null;
  private chipScoreText: Phaser.GameObjects.Text | null = null;
  private metrics: BoardMetrics = {
    left: 0,
    top: 0,
    cell: 40,
    gap: 4,
    gridW: 0,
    gridH: 0,
    slabPad: 6,
    frameX: 0,
    frameY: 0,
    frameW: 0,
    frameH: 0,
    titleY: 0,
    statusX: 0,
    statusY: 0,
    statusCell: 0,
    statusRightX: 0,
    statusRightW: 0,
  };

  private preview: ChompMove | null = null;
  private cursor: ChompMove = { r: 0, c: 1 };
  private cursorVisible = false;
  private hintMove: ChompMove | null = null;
  private status: string | null = null;
  private onlineVersion = -1;

  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: ChompResult | null = null;

  constructor(shell: GameShell, hooks: ChompSceneHooks) {
    super("chomp");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ChompSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);

    const desktopKey = patternTexture(
      this,
      "chomp-desktop",
      DESKTOP,
      DESKTOP_DEEP,
      DITHER.check50,
      2,
    );
    this.desktop = this.add.tileSprite(0, 0, 2, 2, desktopKey).setOrigin(0, 0).setDepth(-1);
    this.trayGraphics = this.add.graphics().setDepth(0);
    this.boardLayer = this.add.container(0, 0).setDepth(1);
    this.overlayLayer = this.add.container(0, 0).setDepth(2);
    this.crumbLayer = this.add.container(0, 0).setDepth(3);
    this.buildTexts();

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.cancelTimers();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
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
    this.afterMove();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.cancelAi();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
    this.layout();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetView();
    this.layout();
  }

  nextLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
    this.layout();
  }

  prevLevel(): void {
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
    this.layout();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.onlineMode) return;
    this.cancelTimers();
    this.shell.hideDialog("result");
    this.session.load(index);
    this.session.assisted = true;
    this.resetView();
    this.layout();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const online = session.onlineMode;
    return {
      level: session.levelIndex,
      hint: online
        ? "Cheats are disabled in online rooms."
        : `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice rounds.`,
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  get modeLabel(): string {
    return this.session.mode === "soloBot" ? "Vs Bot" : "2 Players";
  }

  get difficultyLabel(): string {
    return this.session.difficulty === "hard" ? "Hard" : "Easy";
  }

  toggleMode(): void {
    this.session.toggleMode();
    this.resetView();
    this.updateHud();
  }

  toggleDifficulty(): void {
    this.session.toggleDifficulty();
    this.updateHud();
  }

  hintCheat(): void {
    if (!this.canAct()) return;
    const move = this.session.hint();
    if (!move) {
      this.setStatus("No moves left. The poison is unavoidable.");
      return;
    }
    this.hintMove = move;
    this.preview = move;
    this.cursor = move;
    this.cursorVisible = true;
    this.setStatus(`Hint: bite row ${move.r + 1}, column ${move.c + 1}.`);
    this.drawOverlays();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      this.hintMove = null;
      this.drawOverlays();
    });
  }

  undoCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.undo()) {
      this.setStatus("No move to undo.");
      return;
    }
    this.preview = null;
    this.hintMove = null;
    this.cursorVisible = false;
    this.status = null;
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
  }

  autoCheat(): void {
    if (!this.canAct()) return;
    const oldWidths = [...this.session.widths];
    if (!this.session.autoMove()) return;
    const move = this.session.lastMove;
    if (move) this.spawnCrumbs(oldWidths, move.r, move.c);
    this.afterMove();
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private canAct(): boolean {
    if (this.isFrozen() || this.session.over) return false;
    if (this.session.onlineMode) return this.session.turnIsHuman;
    return this.session.mode === "versusLocal" || this.session.turn === 0;
  }

  private resetView(): void {
    this.preview = null;
    this.hintMove = null;
    this.cursor = { r: 0, c: 1 };
    this.cursorVisible = false;
    this.status = null;
  }

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private cancelAi(): void {
    this.aiTimer?.remove(false);
    this.aiTimer = null;
  }

  private cancelTimers(): void {
    this.cancelAi();
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  /* --------------------------------- input ---------------------------------- */

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (pointer.button !== 0) return;
    if (!this.canAct()) return;
    const cell = this.cellFromPointer(pointer.x, pointer.y);
    if (!cell) return;
    this.cursor = cell;
    this.cursorVisible = true;
    this.activateCell(cell.r, cell.c);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    if (!this.canAct()) return;
    const cell = this.cellFromPointer(pointer.x, pointer.y);
    if (!cell) return;
    if (this.preview && this.preview.r === cell.r && this.preview.c === cell.c) return;
    this.preview = cell;
    this.cursor = cell;
    const count = biteSize(this.session.widths, cell.r, cell.c);
    const poison = cell.r === 0 && cell.c === 0 ? " This is the poison square." : "";
    this.setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}.${poison}`);
    this.drawOverlays();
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
      this.hintCheat();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }

    if (!this.canAct()) return;
    if (event.code === "ArrowUp") {
      event.preventDefault();
      this.moveCursor(1, 0);
      return;
    }
    if (event.code === "ArrowDown") {
      event.preventDefault();
      this.moveCursor(-1, 0);
      return;
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveCursor(0, -1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveCursor(0, 1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.activateCell(this.cursor.r, this.cursor.c);
    }
  }

  private pollPad(): void {
    const up = this.shell.consumePress(0, "up");
    const down = this.shell.consumePress(0, "down");
    const left = this.shell.consumePress(0, "left");
    const right = this.shell.consumePress(0, "right");
    const bite = this.shell.consumePress(0, "bite");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (up) this.moveCursor(1, 0);
    if (down) this.moveCursor(-1, 0);
    if (left) this.moveCursor(0, -1);
    if (right) this.moveCursor(0, 1);
    if (bite && this.canAct()) this.activateCell(this.cursor.r, this.cursor.c);
    if (hint) this.hintCheat();
  }

  private moveCursor(dr: number, dc: number): void {
    const rows = this.session.rows;
    this.cursorVisible = true;
    this.preview = null;

    let r = this.cursor.r;
    if (dr !== 0) {
      r = Phaser.Math.Clamp(r + dr, 0, rows - 1);
      let guard = 0;
      while ((this.session.widths[r] ?? 0) === 0 && guard < rows) {
        const next = Phaser.Math.Clamp(r + dr, 0, rows - 1);
        if (next === r) break;
        r = next;
        guard += 1;
      }
      if ((this.session.widths[r] ?? 0) === 0) r = this.cursor.r;
    }
    const maxC = Math.max(0, (this.session.widths[r] ?? 1) - 1);
    const c = dr === 0 ? Phaser.Math.Clamp(this.cursor.c + dc, 0, maxC) : Math.min(this.cursor.c, maxC);
    this.cursor = { r, c };
    this.setStatus(`Row ${r + 1}, column ${c + 1}. Press Bite to preview.`);
    this.drawOverlays();
  }

  private activateCell(r: number, c: number): void {
    if (!this.canAct() || !isLegalMove(this.session.widths, r, c)) return;
    if (this.preview && this.preview.r === r && this.preview.c === c) {
      this.tryBite(r, c);
      return;
    }
    this.preview = { r, c };
    this.cursor = { r, c };
    this.cursorVisible = true;
    const count = biteSize(this.session.widths, r, c);
    const poison = r === 0 && c === 0 ? " This is the poison square." : "";
    this.setStatus(`Preview: bite ${count} square${count === 1 ? "" : "s"}.${poison} Tap again to confirm.`);
    this.drawOverlays();
  }

  private tryBite(r: number, c: number): void {
    if (!this.canAct() || !isLegalMove(this.session.widths, r, c)) return;
    const oldWidths = [...this.session.widths];
    if (!this.session.humanBite(r, c)) return;
    this.spawnCrumbs(oldWidths, r, c);
    this.afterMove();
  }

  private afterMove(): void {
    this.preview = null;
    this.hintMove = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.status = null;
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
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
      const oldWidths = [...this.session.widths];
      if (!this.session.aiMove()) return;
      const move = this.session.lastMove;
      if (move) this.spawnCrumbs(oldWidths, move.r, move.c);
      this.afterMove();
    });
  }

  /* --------------------------------- board ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const rows = this.session.rows;
    const cols = this.session.cols;
    const margin = 12;
    const gap = Math.max(2, Math.min(4, Math.round(Math.min(width, height) / 220)));
    const slabPad = gap + 2;

    const availW = width - margin * 2 - (FRAME_PAD + slabPad) * 2 - gap * (cols - 1);
    const availH =
      height -
      margin * 2 -
      FRAME_PAD * 2 -
      TITLE_H -
      STATUS_H -
      FRAME_GAP * 2 -
      slabPad * 2 -
      gap * (rows - 1);
    const rawCell = Math.min(availW / cols, availH / rows, 72);
    const cell = Math.max(16, Math.floor(rawCell));

    const gridW = cell * cols + gap * (cols - 1);
    const gridH = cell * rows + gap * (rows - 1);
    const innerW = gridW + slabPad * 2;
    const frameW = innerW + FRAME_PAD * 2;
    const frameH =
      FRAME_PAD * 2 + TITLE_H + FRAME_GAP + gridH + slabPad * 2 + FRAME_GAP + STATUS_H;
    const frameX = Math.floor((width - frameW) / 2);
    const frameY = Math.max(4, Math.floor((height - frameH) / 2));
    const left = frameX + FRAME_PAD + slabPad;
    const top = frameY + FRAME_PAD + TITLE_H + FRAME_GAP + slabPad;
    const statusX = left - slabPad;
    const statusCell = Math.floor((innerW - FRAME_GAP) / 2);
    const statusRightX = statusX + statusCell + FRAME_GAP;
    const statusRightW = innerW - statusCell - FRAME_GAP;

    this.metrics = {
      left,
      top,
      cell,
      gap,
      gridW,
      gridH,
      slabPad,
      frameX,
      frameY,
      frameW,
      frameH,
      titleY: frameY + FRAME_PAD,
      statusX,
      statusY: top + gridH + slabPad + FRAME_GAP,
      statusCell,
      statusRightX,
      statusRightW,
    };

    this.desktop?.setSize(width, height);
    this.drawChrome();
    this.placeTexts();
    this.renderBoard();
    this.drawOverlays();
    this.updateHud();
  }

  private cellOrigin(r: number, c: number): { x: number; y: number } {
    const { left, top, cell, gap } = this.metrics;
    return {
      x: left + c * (cell + gap),
      y: top + (this.session.rows - 1 - r) * (cell + gap),
    };
  }

  private cellFromPointer(x: number, y: number): ChompMove | null {
    const { left, top, cell, gap } = this.metrics;
    const col = Math.floor((x - left) / (cell + gap));
    const visualRow = Math.floor((y - top) / (cell + gap));
    if (col < 0 || col >= this.session.cols) return null;
    if (visualRow < 0 || visualRow >= this.session.rows) return null;
    const r = this.session.rows - 1 - visualRow;
    if (col >= (this.session.widths[r] ?? 0)) return null;
    return { r, c: col };
  }

  private renderBoard(): void {
    const layer = this.boardLayer;
    if (!layer) return;
    layer.removeAll(true);

    // Eaten squares are sunken wells in the slab.
    const wells = this.add.graphics();
    for (let r = 0; r < this.session.rows; r += 1) {
      for (let c = 0; c < this.session.cols; c += 1) {
        if (c < (this.session.widths[r] ?? 0)) continue;
        const { x, y } = this.cellOrigin(r, c);
        this.drawWell(wells, x, y, this.metrics.cell, r, c);
      }
    }
    layer.add(wells);

    // Remaining segments are raised chocolate tiles.
    for (let r = 0; r < this.session.rows; r += 1) {
      for (let c = 0; c < (this.session.widths[r] ?? 0); c += 1) {
        const { x, y } = this.cellOrigin(r, c);
        const poison = r === 0 && c === 0;
        const graphics = this.add.graphics();
        this.drawChocolate(graphics, this.metrics.cell, poison);
        graphics.setPosition(x, y);
        layer.add(graphics);
      }
    }
  }

  private drawChocolate(graphics: Phaser.GameObjects.Graphics, cell: number, poison: boolean): void {
    const face = poison ? POISON : CHOCO;
    const light = poison ? POISON_LIGHT : CHOCO_LIGHT;
    const dark = poison ? POISON_DARK : CHOCO_DARK;

    bevelRect(graphics, 0, 0, cell, cell, { fill: face, light, dark, thickness: 2 });

    // Moulded groove plus a gloss chip: a chocolate square, not a flat slab.
    const inset = 4;
    const span = cell - inset * 2;
    if (span > 6) {
      pixelRect(graphics, inset, inset, span, 1, dark);
      pixelRect(graphics, inset, inset, 1, span, dark);
      pixelRect(graphics, inset + 2, inset + 2, 2, 2, light);
    }
    if (poison) this.drawSkull(graphics, cell);
  }

  private drawSkull(graphics: Phaser.GameObjects.Graphics, cell: number): void {
    const width = SKULL_MAP[0]?.length ?? 11;
    const scale = Math.max(1, Math.floor((cell * 0.72) / width));
    const cx = Math.floor(cell / 2);
    const cy = Math.floor(cell / 2);
    stampSprite(graphics, SKULL_MAP, { X: POISON_DARK }, cx + 1, cy + 2, scale);
    stampSprite(graphics, SKULL_MAP, SKULL_PALETTE, cx, cy, scale);
  }

  private drawWell(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    r: number,
    c: number,
  ): void {
    wellRect(graphics, x, y, cell, cell, CHOCO_DARK, {
      light: CHOCO,
      dark: VGA.black,
      thickness: 2,
    });
    if (cell <= 10) return;
    ditherFill(graphics, x + 2, y + 2, cell - 4, cell - 4, CHOCO_DARK, VGA.black, DITHER.check25, 2);
    if ((r + c) % 3 === 0) {
      pixelRect(graphics, x + cell - 6, y + cell - 6, 3, 2, CHOCO);
    }
  }

  private drawOverlays(): void {
    const layer = this.overlayLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.metrics;

    if (this.preview) {
      const { r: pr, c: pc } = this.preview;
      for (let r = pr; r < this.session.rows; r += 1) {
        for (let c = pc; c < (this.session.widths[r] ?? 0); c += 1) {
          const { x, y } = this.cellOrigin(r, c);
          const poison = r === 0 && c === 0;
          const graphics = this.add.graphics();
          if (poison) {
            this.cellBorder(graphics, x, y, cell, WARN, 2, 1);
            this.cornerTicks(graphics, x, y, cell, WARN, 2, 2);
          } else {
            ditherFill(graphics, x + 2, y + 2, cell - 4, cell - 4, CHOCO, PREVIEW_TINT, DITHER.check25, 2);
            this.cellBorder(graphics, x, y, cell, PREVIEW_TINT, 2, 1);
          }
          layer.add(graphics);
        }
      }
    }

    if (this.hintMove) {
      const { r, c } = this.hintMove;
      if (c < (this.session.widths[r] ?? 0)) {
        const { x, y } = this.cellOrigin(r, c);
        const graphics = this.add.graphics();
        this.cornerTicks(graphics, x, y, cell, HINT_TICK, 3, 2);
        this.cellBorder(graphics, x, y, cell, HINT_TICK, 1, 3);
        layer.add(graphics);
      }
    }

    if (this.cursorVisible) {
      const { r, c } = this.cursor;
      if (c < (this.session.widths[r] ?? 0)) {
        const { x, y } = this.cellOrigin(r, c);
        const graphics = this.add.graphics();
        this.cornerTicks(graphics, x, y, cell, CURSOR_TICK, 3, 2);
        layer.add(graphics);
      }
    }
  }

  private cellBorder(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    color: number,
    thickness = 2,
    inset = 0,
  ): void {
    const px = x + inset;
    const py = y + inset;
    const span = cell - inset * 2;
    const t = Math.min(thickness, span);
    if (span <= 0 || t <= 0) return;
    pixelRect(graphics, px, py, span, t, color);
    pixelRect(graphics, px, py + span - t, span, t, color);
    pixelRect(graphics, px, py, t, span, color);
    pixelRect(graphics, px + span - t, py, t, span, color);
  }

  private cornerTicks(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    color: number,
    thickness = 2,
    inset = 2,
  ): void {
    const t = Math.max(1, Math.min(thickness, 4));
    const len = Math.max(4, Math.floor(cell * 0.24));
    const i = Math.max(0, Math.min(inset, Math.floor(cell / 4)));
    for (const [cx, cy, dx, dy] of [
      [x + i, y + i, 1, 1],
      [x + cell - i - t, y + i, -1, 1],
      [x + i, y + cell - i - t, 1, -1],
      [x + cell - i - t, y + cell - i - t, -1, -1],
    ] as const) {
      pixelRect(graphics, dx > 0 ? cx : cx - len + t, cy, len, t, color);
      pixelRect(graphics, cx, dy > 0 ? cy : cy - len + t, t, len, color);
    }
  }

  private spawnCrumbs(oldWidths: readonly number[], r: number, c: number): void {
    const layer = this.crumbLayer;
    if (!layer) return;
    const { cell } = this.metrics;
    const size = Math.max(3, Math.floor(cell / 4));
    for (let row = r; row < oldWidths.length; row += 1) {
      for (let col = c; col < (oldWidths[row] ?? 0); col += 1) {
        const { x, y } = this.cellOrigin(row, col);
        const poison = row === 0 && col === 0;
        const graphics = this.add.graphics();
        const face = poison ? POISON_LIGHT : CHOCO_LIGHT;
        const shade = poison ? POISON_DARK : CHOCO_DARK;
        pixelRect(graphics, -size, -size, size, size, face);
        pixelRect(graphics, -size, 0, size, Math.max(1, Math.floor(size / 2)), shade);
        pixelRect(graphics, 0, -size, Math.max(1, Math.floor(size / 2)), size, shade);
        graphics.setPosition(x + Math.floor(cell / 2), y + Math.floor(cell / 2));
        layer.add(graphics);
        this.tweens.add({
          targets: graphics,
          alpha: 0,
          scaleX: 0.4,
          scaleY: 0.4,
          y: Math.floor(y + cell * 1.1),
          duration: 260,
          delay: (row + col) * 8,
          ease: (t: number) => Math.floor(t * 3) / 3,
          onComplete: () => graphics.destroy(),
        });
      }
    }
  }

  /* --------------------------------- chrome --------------------------------- */

  private buildTexts(): void {
    this.titleText = this.add
      .text(0, 0, "CHOMP", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.titleLevelText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(4);
    this.chipTurnText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(4);
    this.chipScoreText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(1, 0.5)
      .setDepth(4);
  }

  private drawChrome(): void {
    const g = this.trayGraphics;
    if (!g) return;
    g.clear();
    const m = this.metrics;

    hardShadow(g, m.frameX, m.frameY, m.frameW, m.frameH, 3);
    bevelRect(g, m.frameX, m.frameY, m.frameW, m.frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Navy title strip with a stamped chocolate-bar icon.
    pixelRect(g, m.frameX + 2, m.titleY, m.frameW - 4, TITLE_H, TITLE);
    pixelRect(g, m.frameX + 2, m.titleY + TITLE_H - 1, m.frameW - 4, 1, VGA.black);
    const iconX = m.frameX + 9;
    const iconY = m.titleY + Math.floor((TITLE_H - 8) / 2);
    pixelRect(g, iconX, iconY, 8, 8, CHOCO);
    pixelRect(g, iconX, iconY, 8, 1, CHOCO_LIGHT);
    pixelRect(g, iconX, iconY, 1, 8, CHOCO_LIGHT);
    pixelRect(g, iconX, iconY + 3, 8, 1, VGA.black);
    pixelRect(g, iconX + 3, iconY, 1, 8, VGA.black);

    // Sunken well around the slab.
    wellRect(g, m.left - m.slabPad - 2, m.top - m.slabPad - 2, m.gridW + m.slabPad * 2 + 4, m.gridH + m.slabPad * 2 + 4, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Beveled chocolate slab under the segment grid.
    bevelRect(g, m.left - m.slabPad, m.top - m.slabPad, m.gridW + m.slabPad * 2, m.gridH + m.slabPad * 2, {
      fill: CHOCO_DARK,
      light: CHOCO_LIGHT,
      dark: VGA.black,
      thickness: Math.max(2, Math.min(4, m.slabPad)),
    });

    // Two sunken HUD cells: turn on the left, score on the right.
    wellRect(g, m.statusX, m.statusY, m.statusCell, STATUS_H, CHROME, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, m.statusRightX, m.statusY, m.statusRightW, STATUS_H, CHROME, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private placeTexts(): void {
    const m = this.metrics;
    const titleMid = m.titleY + Math.floor(TITLE_H / 2);
    const statusMid = m.statusY + Math.floor(STATUS_H / 2);
    this.titleText?.setPosition(m.frameX + 24, titleMid).setVisible(m.frameW >= 220);
    this.titleLevelText?.setPosition(m.frameX + m.frameW - 10, titleMid);
    this.chipTurnText?.setPosition(m.statusX + 8, statusMid).setVisible(m.statusCell >= 80);
    this.chipScoreText
      ?.setPosition(m.statusRightX + m.statusRightW - 8, statusMid)
      .setVisible(m.statusRightW >= 80);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private derivedStatus(): string {
    const session = this.session;
    if (session.onlineMode) {
      if (session.over) {
        return session.winner === null ? "Game over" : `${session.playerLabel(session.winner)} wins`;
      }
      return session.turnIsHuman ? "Your turn" : `${session.playerLabel(session.turn)} thinking\u2026`;
    }
    if (session.over) {
      return session.winner === null ? "Game over" : `${session.playerLabel(session.winner)} wins`;
    }
    if (session.mode === "soloBot" && session.turn === 1) return "Bot thinking\u2026";
    return `${session.playerLabel(session.turn)} to move`;
  }

  private setStatus(text: string | null): void {
    this.status = text;
    this.shell.setChip("status", text ?? this.derivedStatus());
  }

  private updateHud(): void {
    const session = this.session;
    const online = session.onlineMode;
    this.shell.setChip("turn", session.over ? "OVER" : session.playerLabel(session.turn));
    this.shell.setChip("status", this.status ?? this.derivedStatus());
    this.shell.setChip("level", online ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip(
      "score",
      online
        ? `${session.online?.state.scores[session.onlineSeat] ?? 0}W`
        : `${session.score.wins}W \u00b7 ${session.score.losses}L`,
    );
    this.shell.setChip("best", online ? `Room ${session.online?.code ?? ""}` : session.bestLabel);
    this.shell.setChip(
      "mode",
      online ? "Online" : session.mode === "soloBot" ? `Vs Bot \u00b7 ${session.difficulty}` : "2 Players",
    );
    this.shell.setActiveSeat((online ? session.onlineSeat : session.mode === "versusLocal" ? session.turn : 0) as 0 | 1 | 2 | 3);

    const turn = session.over
      ? "OVER"
      : online
        ? session.turnIsHuman
          ? "YOU"
          : "THEM"
        : session.playerLabel(session.turn).toUpperCase();
    this.titleLevelText?.setText(online ? "ONLINE" : levelLabel(session.levelIndex));
    this.chipTurnText?.setText(`TURN ${turn}`);
    this.chipScoreText?.setText(
      online ? `ROOM ${session.online?.code ?? ""}` : `${session.score.wins}W \u00b7 ${session.score.losses}L`,
    );
  }

  /* --------------------------------- dialogs -------------------------------- */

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

  private handleRoundEnd(result: ChompResult): void {
    this.pendingResult = result;
    this.updateHud();
    this.scheduleResult();
  }

  private scheduleResult(): void {
    if (this.resultTimer || !this.pendingResult) return;
    this.resultTimer = this.time.delayedCall(650, () => {
      this.resultTimer = null;
      const result = this.pendingResult;
      if (!result) return;
      this.pendingResult = null;
      this.showResult(result);
    });
  }

  private showResult(result: ChompResult): void {
    if (this.session.onlineMode) {
      const title = result.humanWon ? "You win!" : "You lose";
      this.shell.showDialog("result", {
        title,
        body: `Room ${this.session.online?.code ?? ""}. ${result.turns} bites.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const title =
      result.mode === "versusLocal"
        ? `${result.winner === 0 ? "P1" : "P2"} wins!`
        : result.humanWon
          ? "You win!"
          : "Bot wins";
    const parts = [
      `Level ${result.level} \u00b7 ${result.name}.`,
      `${result.turns} bite${result.turns === 1 ? "" : "s"}.`,
    ];
    if (result.assisted) parts.push("Assisted round - the campaign did not advance.");
    else if (result.humanWon) parts.push("Campaign advanced.");
    else parts.push("Try this level again.");
    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.humanWon) {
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
