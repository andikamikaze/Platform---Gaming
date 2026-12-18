/*
 * Phaser view for PAC-MAN. Rules, ghost AI and campaign state live in
 * logic.ts and session.ts; this file draws the arcade screen (HUD, maze,
 * actors, status line) inside the shared OS 9x game shell and turns keyboard,
 * pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor, type TokenName } from "../../assets/tokens";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hex,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { COLS, DIRS, GHOST_DEFS, ROWS, ROTATION, type Dir, floatPos } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { type CheatKey, PacSession, type PacGhost, type PacResult } from "./session";

const C = cartridge("pac-man");

/* Platform chrome follows the active theme. Arcade art keeps the VGA set. */
interface Chrome {
  window: number;
  windowLight: number;
  windowDark: number;
}

function readChrome(): Chrome {
  const theme =
    typeof document !== "undefined" && document.documentElement.dataset.theme === "dark"
      ? "dark"
      : "light";
  const read = (name: TokenName, fallback: number): number => tokenColor(name, theme) ?? fallback;
  return {
    window: read("color-window", VGA.silver),
    windowLight: read("color-bevel-light", VGA.white),
    windowDark: read("color-bevel-dark", MIX.inkMuted),
  };
}

const WELL = VGA.black;
const SCREEN = VGA.black;

/* Maze: navy blocks with a lit top-left bevel and a deep bottom-right one. */
const WALL = VGA.navy;
const WALL_LIGHT = VGA.blue;
const WALL_DARK = MIX.deepNavy;

const DOT = C.reward;
const PELLET = C.reward;
const PAC = C.reward;
const HINT = C.accent;
const HOUSE = C.rival;
const HOUSE_DEEP = MIX.deepPurple;
const DOOR = VGA.yellow;
const EYE_WHITE = VGA.white;
const EYE_PUPIL = VGA.blue;
const FRIGHT = VGA.blue;
const FRIGHT_FLASH = VGA.white;

/** Classic ghost lineup snapped onto the VGA set. */
const GHOST_SKINS: ReadonlyArray<{ base: number; shade: number }> = [
  { base: VGA.red, shade: VGA.maroon },
  { base: VGA.magenta, shade: VGA.purple },
  { base: VGA.cyan, shade: VGA.teal },
  { base: VGA.yellow, shade: VGA.olive },
];

/** Decorative cherry for the HUD fruit well. */
const CHERRY = [
  "..G..G..",
  ".GG.GG..",
  ".RR.RR..",
  "RRRRRRR.",
  "RRRRRRR.",
  ".RRRRR..",
  ".RR.RR..",
] as const;

const HUD_H = 28;
const STATUS_H = 18;
const GAP = 6;
const MARGIN = 8;
const MIN_CELL = 5;
const MAX_CELL = 52;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface HudWells {
  level: Box;
  score: Box;
  dots: Box;
  lives: Box;
  fruit: Box;
}

export interface PacManSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PacManScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PacManSceneHooks;
  private readonly session: PacSession;

  private chrome: Chrome = readChrome();
  private reduceMotion = false;

  private staticG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private statusG: Phaser.GameObjects.Graphics | null = null;
  private dotG: Phaser.GameObjects.Graphics | null = null;
  private actorG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private readyG: Phaser.GameObjects.Graphics | null = null;

  private readyText: Phaser.GameObjects.Text | null = null;
  private levelLabel: Phaser.GameObjects.Text | null = null;
  private levelValue: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private dotsLabel: Phaser.GameObjects.Text | null = null;
  private dotsValue: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private statusHint: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 24 };
  private hudWells: HudWells = {
    level: { x: 0, y: 0, w: 0, h: 0 },
    score: { x: 0, y: 0, w: 0, h: 0 },
    dots: { x: 0, y: 0, w: 0, h: 0 },
    lives: { x: 0, y: 0, w: 0, h: 0 },
    fruit: { x: 0, y: 0, w: 0, h: 0 },
  };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private readyBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusMaxWidth = 120;

  private padVisible = false;
  private lastLevelKey = "";
  private lastDotsKey = "";
  private lastStatus = "";
  private lastAnnounced = "";
  private toastT = 0;
  private chompPhase = 0;
  private dragging = false;
  private hintT = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: PacManSceneHooks) {
    super("pac-man");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PacSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.chrome = readChrome();
    this.reduceMotion =
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.cameras.main.setBackgroundColor(SCREEN);

    this.staticG = this.add.graphics().setDepth(0);
    this.hudG = this.add.graphics().setDepth(1);
    this.statusG = this.add.graphics().setDepth(1);
    this.dotG = this.add.graphics().setDepth(2);
    this.actorG = this.add.graphics().setDepth(3);
    this.hintG = this.add.graphics().setDepth(4);
    this.readyG = this.add.graphics().setDepth(5);

    this.readyText = this
      .makeText(24, VGA.yellow, { family: "display", bold: true })
      .setText("READY!")
      .setOrigin(0.5)
      .setDepth(6);
    this.levelLabel = this.makeText(12, this.chrome.window, { bold: true }).setText("LV");
    this.levelValue = this.makeText(14, VGA.white, { bold: true }).setText("1");
    this.scoreLabel = this.makeText(12, this.chrome.window, { bold: true }).setText("SCORE");
    this.scoreValue = this.makeText(14, VGA.yellow, { bold: true }).setText("0");
    this.dotsLabel = this.makeText(12, this.chrome.window, { bold: true }).setText("DOTS");
    this.dotsValue = this.makeText(14, VGA.white, { bold: true }).setText("0");
    this.statusText = this.makeText(12, this.chrome.windowLight).setOrigin(0, 0.5);
    this.statusHint = this.makeText(12, this.chrome.window).setOrigin(1, 0.5).setText("P PAUSE");

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.setReadyVisible(false);
      return;
    }
    this.tickTimers(dt);
    this.pollPad();
    this.session.update(dt);
    this.chompPhase += delta * 0.013;
    this.sync();
    this.updateStatus();
    this.setReadyVisible(this.session.phase === "ready");
  }

  private tickTimers(dt: number): void {
    if (this.toastT > 0) {
      this.toastT = Math.max(0, this.toastT - dt);
      if (this.toastT === 0) {
        this.lastStatus = "";
        this.drawStatusChrome();
        this.updateStatus();
      }
    }
    if (this.hintT > 0 && !this.hintTween) {
      this.hintT = Math.max(0, this.hintT - dt);
      if (this.hintT === 0) {
        this.hintG?.clear();
        this.hintG?.setAlpha(1);
      }
    }
  }

  private setReadyVisible(visible: boolean): void {
    this.readyText?.setVisible(visible);
    this.readyG?.setVisible(visible);
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.load(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetView();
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

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheatState;
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  disableCheats(): void {
    this.session.disableCheats();
  }

  addScore(): void {
    this.session.addScoreCheat();
  }

  addLife(): void {
    this.session.addLifeCheat();
  }

  skipLevel(): void {
    this.session.skipLevelCheat();
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const path = this.session.hintPath();
    const graphics = this.hintG;
    if (!graphics) return;
    if (path.length === 0) {
      this.showToast("No hint available");
      return;
    }
    graphics.clear();
    const { left, top, cell } = this.metrics;
    const target = Math.max(3, Math.round(cell * 0.2));
    for (let i = 0; i < path.length; i += 1) {
      const point = path[i];
      if (!point) continue;
      const cx = left + point[0] * cell + Math.floor(cell / 2);
      const cy = top + point[1] * cell + Math.floor(cell / 2);
      if (i === path.length - 1) {
        pixelRect(graphics, cx - target, cy - target, target * 2, target * 2, HINT);
        pixelRect(graphics, cx - 1, cy - 1, 2, 2, VGA.white);
      } else {
        pixelRect(graphics, cx - 1, cy - 1, 2, 2, HINT);
      }
    }
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintT = 0;
    graphics.setAlpha(1);
    if (this.reduceMotion) {
      this.hintT = 1.2;
      return;
    }
    this.hintTween = this.tweens.add({
      targets: graphics,
      alpha: 0.15,
      duration: 260,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 3) / 3,
      onComplete: () => {
        graphics.clear();
        graphics.setAlpha(1);
      },
    });
  }

  private resetView(): void {
    this.lastLevelKey = "";
    this.lastDotsKey = "";
    this.lastStatus = "";
    this.hintG?.clear();
    this.sync(true);
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      return;
    }

    switch (event.code) {
      case "ArrowUp":
      case "KeyW":
        this.session.queueDir("up");
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.session.queueDir("down");
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.session.queueDir("left");
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.session.queueDir("right");
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyI":
        this.hint();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.phase === "clear") this.nextLevel();
        else if (this.session.phase === "over") this.restartLevel();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "clear") this.nextLevel();
        else if (this.session.phase === "over") this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.dragging = true;
    this.steerTo(pointer.x, pointer.y);
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.steerTo(pointer.x, pointer.y);
  }

  private handlePointerUp(): void {
    this.dragging = false;
  }

  private steerTo(px: number, py: number): void {
    const { left, top, cell } = this.metrics;
    const targetX = (px - left) / cell - 0.5;
    const targetY = (py - top) / cell - 0.5;
    const pos = floatPos(this.session.pac);
    const dx = targetX - pos.x;
    const dy = targetY - pos.y;
    if (Math.abs(dx) < 0.25 && Math.abs(dy) < 0.25) return;
    const dir: Dir =
      Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
    this.session.queueDir(dir);
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "up")) this.session.queueDir("up");
    if (this.shell.consumePress(0, "down")) this.session.queueDir("down");
    if (this.shell.consumePress(0, "left")) this.session.queueDir("left");
    if (this.shell.consumePress(0, "right")) this.session.queueDir("right");
    if (this.shell.consumePress(0, "hint")) this.hint();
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

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    // Only landscape overlays the pad on the canvas; portrait keeps a footer.
    const padReserve =
      this.padVisible && height < width ? Math.min(90, Math.round(height * 0.18)) : 0;

    const availableW = Math.max(100, width - MARGIN * 2);
    const availableH = Math.max(
      90,
      height - MARGIN * 2 - padReserve - HUD_H - GAP * 2 - STATUS_H,
    );
    const cell = Math.max(
      MIN_CELL,
      Math.min(MAX_CELL, Math.floor(Math.min(availableW / COLS, availableH / ROWS))),
    );

    const boardW = cell * COLS;
    const boardH = cell * ROWS;
    const columnH = HUD_H + GAP + boardH + GAP + STATUS_H;
    const columnX = Math.round((width - boardW) / 2);
    const columnY = Math.round(
      MARGIN + Math.max(0, (height - MARGIN * 2 - padReserve - columnH) / 2),
    );

    this.metrics = { left: columnX, top: columnY + HUD_H + GAP, cell };

    const gap = 2;
    const usable = Math.max(0, boardW - gap * 4);
    const narrow = boardW < 300;
    const levelW = narrow ? 0 : Math.max(40, Math.min(64, Math.round(usable * 0.1)));
    const scoreW = narrow ? Math.round(usable * 0.46) : Math.round(usable * 0.32);
    const dotsW = narrow ? Math.round(usable * 0.14) : Math.round(usable * 0.12);
    const livesW = narrow ? usable - scoreW - dotsW : Math.round(usable * 0.22);
    const fruitW = narrow ? 0 : usable - levelW - scoreW - dotsW - livesW;

    const hudY = columnY;
    let cursor = columnX;
    const take = (w: number): Box => {
      const box = { x: cursor, y: hudY, w, h: HUD_H };
      cursor += w + gap;
      return box;
    };
    this.hudWells = {
      level: take(levelW),
      score: take(scoreW),
      dots: take(dotsW),
      lives: take(livesW),
      fruit: take(fruitW),
    };

    this.statusBox = {
      x: columnX,
      y: this.metrics.top + boardH + GAP,
      w: boardW,
      h: STATUS_H,
    };
    const hintW = this.statusHint?.width ?? 0;
    const showHint = boardW >= 280;
    this.statusHint?.setVisible(showHint);
    this.statusMaxWidth = Math.max(
      24,
      this.statusBox.w - 14 - (showHint ? hintW + 8 : 0),
    );

    const plateW = Math.min(boardW - 8, Math.max(96, cell * 7));
    const plateH = Math.max(30, Math.min(46, Math.round(cell * 1.2)));
    this.readyBox = {
      x: Math.round(columnX + (boardW - plateW) / 2),
      y: Math.round(this.metrics.top + boardH * 0.56 - plateH / 2),
      w: plateW,
      h: plateH,
    };

    this.placeHudText();
    this.readyText
      ?.setStyle(
        pixelTextStyle(cell >= 20 ? 24 : cell >= 12 ? 16 : 12, hex(VGA.yellow), {
          family: "display",
          bold: true,
        }),
      )
      .setPosition(
        this.readyBox.x + Math.round(this.readyBox.w / 2),
        this.readyBox.y + Math.round(this.readyBox.h / 2),
      );
    this.statusText?.setPosition(this.statusBox.x + 5, this.statusBox.y + STATUS_H / 2);
    this.statusHint?.setPosition(
      this.statusBox.x + this.statusBox.w - 5,
      this.statusBox.y + STATUS_H / 2,
    );

    this.hintG?.clear();
    this.hintG?.setAlpha(1);
    this.sync(true);
    this.drawHud();
    this.drawReadyPlate();
    this.drawStatusChrome();
    this.drawStatusText();
  }

  private placeHudText(): void {
    const place = (well: Box, label: Phaser.GameObjects.Text | null, value: Phaser.GameObjects.Text | null): void => {
      if (well.w <= 0) {
        label?.setVisible(false);
        value?.setVisible(false);
        return;
      }
      const wide = well.w >= 44;
      label?.setVisible(wide).setPosition(well.x + 4, well.y + 3);
      value?.setVisible(true).setPosition(well.x + 4, well.y + (wide ? 14 : 8));
    };
    place(this.hudWells.level, this.levelLabel, this.levelValue);
    place(this.hudWells.score, this.scoreLabel, this.scoreValue);
    place(this.hudWells.dots, this.dotsLabel, this.dotsValue);
  }

  /* -------------------------------- rendering ------------------------------ */

  private sync(force = false): void {
    const levelKey = `${this.session.levelIndex}:${this.metrics.cell}`;
    if (force || levelKey !== this.lastLevelKey) {
      this.lastLevelKey = levelKey;
      this.drawStatic();
    }
    const dotsKey = `${this.session.levelIndex}:${this.session.dotsLeft}`;
    if (force || dotsKey !== this.lastDotsKey) {
      this.lastDotsKey = dotsKey;
      this.drawDots();
    }
    this.drawActors();
  }

  private drawStatic(): void {
    const g = this.staticG;
    if (!g) return;
    g.clear();
    if (this.metrics.cell <= 0) return;
    this.drawMaze(g);
  }

  private drawReadyPlate(): void {
    const g = this.readyG;
    if (!g) return;
    g.clear();
    const box = this.readyBox;
    if (box.w <= 0 || box.h <= 0) return;
    pixelRect(g, box.x, box.y, box.w, box.h, VGA.black);
    pixelRect(g, box.x, box.y, box.w, 1, this.chrome.windowLight);
    pixelRect(g, box.x, box.y + box.h - 1, box.w, 1, this.chrome.windowDark);
    pixelRect(g, box.x, box.y, 1, box.h, this.chrome.windowLight);
    pixelRect(g, box.x + box.w - 1, box.y, 1, box.h, this.chrome.windowDark);
  }

  private drawMaze(g: Phaser.GameObjects.Graphics): void {
    const { left, top, cell } = this.metrics;
    const tiles = this.session.tiles;
    if (cell <= 0) return;
    const t = Math.max(1, Math.min(3, Math.floor(cell / 12)));
    const isWall = (x: number, y: number): boolean =>
      x >= 0 && y >= 0 && x < COLS && y < ROWS && tiles[y]?.[x] === "#";

    // Solid body first, so neighbouring wall tiles merge without a seam.
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!isWall(x, y)) continue;
        pixelRect(g, left + x * cell, top + y * cell, cell, cell, WALL);
      }
    }

    // Bevel only the edges that face a corridor, never an internal join.
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (!isWall(x, y)) continue;
        const rx = left + x * cell;
        const ry = top + y * cell;
        if (!isWall(x, y - 1)) pixelRect(g, rx, ry, cell, t, WALL_LIGHT);
        if (!isWall(x - 1, y)) pixelRect(g, rx, ry, t, cell, WALL_LIGHT);
        if (!isWall(x, y + 1)) pixelRect(g, rx, ry + cell - t, cell, t, WALL_DARK);
        if (!isWall(x + 1, y)) pixelRect(g, rx + cell - t, ry, t, cell, WALL_DARK);
      }
    }

    // Ghost house: a sunken navy pen with a magenta rim and a yellow door.
    let hx0 = COLS;
    let hy0 = ROWS;
    let hx1 = -1;
    let hy1 = -1;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (tiles[y]?.[x] !== "G") continue;
        hx0 = Math.min(hx0, x);
        hy0 = Math.min(hy0, y);
        hx1 = Math.max(hx1, x);
        hy1 = Math.max(hy1, y);
      }
    }
    if (hx1 >= hx0) {
      const x = left + hx0 * cell + 2;
      const y = top + hy0 * cell + 2;
      const w = (hx1 - hx0 + 1) * cell - 4;
      const hh = (hy1 - hy0 + 1) * cell - 4;
      pixelRect(g, x, y, w, hh, MIX.deepNavy);
      ditherFill(g, x + 2, y + 2, w - 4, hh - 4, MIX.deepNavy, HOUSE_DEEP, DITHER.check25, 2);
      bevelRect(g, x, y, w, hh, {
        raised: false,
        light: HOUSE,
        dark: HOUSE_DEEP,
        thickness: 1,
      });
    }
    const doorH = Math.max(2, Math.round(cell * 0.14));
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (tiles[y]?.[x] !== "-") continue;
        const dx = left + x * cell + 2;
        const dy = top + y * cell + Math.floor(cell / 2) - Math.floor(doorH / 2);
        pixelRect(g, dx, dy, cell - 4, doorH, DOOR);
        pixelRect(g, dx, dy, cell - 4, 1, VGA.white);
      }
    }
  }

  private drawHud(): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();
    const wells = this.hudWells;
    const chrome = this.chrome;

    for (const well of [wells.level, wells.score, wells.dots, wells.lives, wells.fruit]) {
      if (well.w < 8) continue;
      wellRect(g, well.x, well.y, well.w, well.h, WELL, {
        light: chrome.windowLight,
        dark: chrome.windowDark,
        thickness: 2,
      });
    }

    const lives = wells.lives;
    const count = Math.max(0, this.session.pac.lives);
    if (lives.w >= 12 && count > 0) {
      const available = lives.w - 10;
      let radius = Math.max(3, Math.min(5, Math.floor((lives.h - 10) / 2)));
      let step = radius * 2 + 3;
      if (count * step > available) {
        step = Math.max(5, Math.floor(available / count));
        radius = Math.max(2, Math.floor((step - 3) / 2));
      }
      for (let i = 0; i < count; i += 1) {
        const cx = lives.x + 5 + radius + i * step;
        if (cx + radius > lives.x + lives.w - 3) break;
        this.drawPac(g, cx, lives.y + Math.floor(lives.h / 2) + 1, radius, 0.55, 0);
      }
    }

    const fruit = wells.fruit;
    if (fruit.w >= 18) {
      const scale = Math.max(
        1,
        Math.min(2, Math.floor((fruit.w - 6) / 8), Math.floor((fruit.h - 8) / 7)),
      );
      stampSprite(
        g,
        CHERRY,
        { G: VGA.green, R: VGA.red },
        Math.round(fruit.x + fruit.w / 2),
        Math.round(fruit.y + fruit.h / 2),
        scale,
      );
    }
  }

  private drawDots(): void {
    const g = this.dotG;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const size = Math.max(2, Math.min(5, Math.round(cell * 0.1)));
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (this.session.tiles[y]?.[x] !== ".") continue;
        const cx = Math.round(left + (x + 0.5) * cell - size / 2);
        const cy = Math.round(top + (y + 0.5) * cell - size / 2);
        pixelRect(g, cx, cy, size, size, DOT);
      }
    }
  }

  private drawActors(): void {
    const g = this.actorG;
    if (!g) return;
    g.clear();
    const { left, top, cell } = this.metrics;
    const now = this.time.now;

    this.drawPellets(g, now);

    for (const ghost of this.session.ghosts) {
      if (!ghost.active || this.session.phase === "dead") continue;
      const pos = floatPos(ghost);
      const cx = Math.round(left + (pos.x + 0.5) * cell);
      let cy = Math.round(top + (pos.y + 0.5) * cell);
      if (ghost.state === "house" && ghost.exitT > 0 && !this.reduceMotion) {
        cy += Math.round(Math.sin((now / 1000) * 4 + ghost.i * 1.7) * cell * 0.08);
      }
      this.drawGhost(g, cx, cy, cell, ghost);
    }

    const pac = this.session.pac;
    if (pac.alive || this.session.phase === "dead") {
      const pos = floatPos(pac);
      const cx = Math.round(left + (pos.x + 0.5) * cell);
      const cy = Math.round(top + (pos.y + 0.5) * cell);
      let radius = Math.max(2, Math.min(Math.floor(cell / 2), Math.round(cell * 0.4)));
      let mouth = 0.22;
      let rotation = ROTATION[pac.dir];
      if (this.session.phase === "dead") {
        const progress = 1 - Math.max(0, this.session.deadT) / 1.35;
        radius = Math.max(0.001, radius * (1 - progress));
        if (!this.reduceMotion) rotation += progress * 540;
        mouth = 0.1 + progress * 2.9;
      } else if (this.session.phase === "playing") {
        mouth = 0.08 + 0.45 * Math.abs(Math.sin(this.chompPhase));
      }
      this.drawPac(g, cx, cy, radius, mouth, rotation);
    }
  }

  private drawPellets(g: Phaser.GameObjects.Graphics, now: number): void {
    const { left, top, cell } = this.metrics;
    const base = Math.max(4, Math.round(cell * 0.32));
    const pulse =
      !this.reduceMotion && Math.sin(now / 180) > 0 ? Math.max(1, Math.round(cell * 0.08)) : 0;
    const size = base + pulse;
    const half = Math.floor(size / 2);
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (this.session.tiles[y]?.[x] !== "o") continue;
        const cx = left + x * cell + Math.floor(cell / 2);
        const cy = top + y * cell + Math.floor(cell / 2);
        pixelRect(g, cx - half, cy - half, size, size, PELLET);
        pixelRect(g, cx - half, cy - half, size, 1, VGA.white);
        if (size >= 4) pixelRect(g, cx - 1, cy - 1, 2, 2, VGA.white);
      }
    }
  }

  private drawPac(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    mouth: number,
    rotation: number,
  ): void {
    const r = Math.max(1, Math.round(radius));
    const px = Math.round(cx);
    const py = Math.round(cy);
    pixelEllipse(g, px, py, r, r, PAC);

    const angle = (rotation * Math.PI) / 180;
    const m = Math.max(0.05, Math.min(Math.PI - 0.05, mouth));
    const steps = Math.max(3, Math.min(7, r));
    const points: Array<[number, number]> = [[px, py]];
    for (let i = 0; i <= steps; i += 1) {
      const a = angle - m + (2 * m * i) / steps;
      points.push([Math.round(px + Math.cos(a) * r), Math.round(py + Math.sin(a) * r)]);
    }
    fillPolygon(g, points, WELL);

    if (r >= 3) {
      const ex = px + Math.round(Math.cos(angle) * r * 0.15 - Math.sin(angle) * r * 0.55);
      const ey = py + Math.round(Math.sin(angle) * r * 0.15 + Math.cos(angle) * r * 0.55);
      pixelRect(g, ex, ey, r >= 5 ? 2 : 1, r >= 5 ? 2 : 1, VGA.white);
    }
  }

  private drawGhost(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    cell: number,
    ghost: PacGhost,
  ): void {
    const def = GHOST_DEFS[ghost.i];
    if (!def) return;
    const r = Math.max(2, Math.min(Math.floor(cell / 2), Math.round(cell * 0.36)));
    const eyesOnly = ghost.state === "eyes";
    const fright = ghost.fright && !eyesOnly;
    const flashing =
      fright && this.session.frightT < 2 && Math.floor(this.session.frightT * 6) % 2 === 0;
    const domeY = cy - Math.round(r * 0.35);
    const skin = GHOST_SKINS[ghost.i % GHOST_SKINS.length] ?? {
      base: VGA.red,
      shade: VGA.maroon,
    };
    const body = fright ? (flashing ? FRIGHT_FLASH : FRIGHT) : skin.base;
    const shade = fright ? MIX.deepNavy : skin.shade;

    if (!eyesOnly) {
      const bodyH = Math.round(r * 1.3);
      // 1px rim in the shade colour reads as an outline at any cell size.
      pixelEllipse(g, cx, domeY, r + 1, r + 1, shade);
      pixelRect(g, cx - r - 1, domeY, (r + 1) * 2, bodyH + 1, shade);
      pixelEllipse(g, cx, domeY, r, r, body);
      pixelRect(g, cx - r, domeY, r * 2, bodyH, body);

      const feet = r >= 4 ? 3 : 2;
      const gap = Math.max(1, Math.round(r * 0.18));
      const footW = Math.max(1, Math.floor((r * 2 - gap * (feet - 1)) / feet));
      const footH = Math.max(2, Math.round(r * 0.4));
      const phase = this.reduceMotion ? 0 : Math.floor(this.time.now / 200) % 2;
      for (let i = 0; i < feet; i += 1) {
        const h = footH + ((i + phase) % 2 === 0 ? 1 : 0);
        const fx = cx - r + i * (footW + gap);
        pixelRect(g, fx, domeY + bodyH, footW, h + 1, shade);
        pixelRect(g, fx, domeY + bodyH, footW, h, body);
      }
    }

    const eyeW = Math.max(2, Math.round(r * (eyesOnly ? 0.55 : 0.4)));
    const eyeH = Math.max(3, Math.round(r * (eyesOnly ? 0.65 : 0.5)));
    const ex = Math.max(2, Math.round(r * 0.45));
    const eyeCenterY = domeY - Math.round(r * 0.05);

    if (fright) {
      const ink = flashing ? FRIGHT : EYE_WHITE;
      const eye = Math.max(2, Math.round(r * 0.22));
      for (const side of [-1, 1] as const) {
        pixelRect(g, cx + side * ex - Math.floor(eye / 2), eyeCenterY - eye, eye, eye, ink);
      }
      const zigW = Math.max(2, Math.round(r * 0.35));
      const zigY = cy + Math.round(r * 0.2);
      const zigStart = cx - Math.round((zigW * 4) / 2);
      for (let i = 0; i < 4; i += 1) {
        pixelRect(
          g,
          zigStart + i * zigW,
          zigY + (i % 2 === 0 ? 0 : 2),
          zigW,
          2,
          ink,
        );
      }
      return;
    }

    const delta = DIRS[ghost.dir];
    const pupil = Math.max(1, Math.round(eyeW * 0.45));
    const ox = Math.round(delta[0] * eyeW * 0.3);
    const oy = Math.round(delta[1] * eyeH * 0.3);
    for (const side of [-1, 1] as const) {
      const x = cx + side * ex - Math.floor(eyeW / 2);
      const y = eyeCenterY - Math.floor(eyeH / 2);
      pixelRect(g, x, y, eyeW, eyeH, EYE_WHITE);
      pixelRect(
        g,
        x + Math.floor((eyeW - pupil) / 2) + ox,
        y + Math.floor((eyeH - pupil) / 2) + oy,
        pupil,
        pupil,
        EYE_PUPIL,
      );
    }
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private makeText(
    size: PixelTextSize,
    color: number,
    options: { family?: "ui" | "display"; bold?: boolean } = {},
  ): Phaser.GameObjects.Text {
    return this.add.text(0, 0, "", pixelTextStyle(size, hex(color), options)).setDepth(5);
  }

  private statusLabel(): string {
    switch (this.session.phase) {
      case "ready":
        return "READY";
      case "playing":
        return this.session.frightT > 0 ? "FRIGHTENED" : "CHASE";
      case "dead":
        return "OUCH!";
      case "clear":
        return "LEVEL CLEAR";
      case "over":
        return "GAME OVER";
      default:
        return "READY";
    }
  }

  private updateStatus(): void {
    const label = this.statusLabel();
    if (label !== this.lastAnnounced) {
      this.lastAnnounced = label;
      this.shell.announce(label);
    }
    if (this.toastT > 0) return;
    const text = this.statusText;
    if (!text) return;
    const base = `${label} \u00b7 ${this.session.level.name}`;
    if (base === this.lastStatus) return;
    this.lastStatus = base;
    text.setColor(hex(this.chrome.windowLight)).setAlpha(1);
    this.fitText(text, base, this.statusMaxWidth);
  }

  /** Truncates by measured width, not by character count. */
  private fitText(text: Phaser.GameObjects.Text, value: string, maxWidth: number): string {
    let shown = value;
    text.setText(shown);
    while (text.width > maxWidth && shown.length > 3) {
      shown = shown.slice(0, -1).replace(/[ .\u00b7]+$/, "");
      text.setText(`${shown}..`);
    }
    return shown;
  }

  private drawStatusChrome(): void {
    const g = this.statusG;
    if (!g) return;
    g.clear();
    const box = this.statusBox;
    if (box.w < 8) return;
    wellRect(g, box.x, box.y, box.w, box.h, WELL, {
      light: this.chrome.windowLight,
      dark: this.chrome.windowDark,
      thickness: 2,
    });
    if (this.toastT > 0) {
      pixelRect(g, box.x + 2, box.y + 2, box.w - 4, box.h - 4, VGA.yellow);
    }
  }

  private drawStatusText(): void {
    if (this.toastT > 0) return;
    const text = this.statusText;
    if (!text) return;
    this.lastStatus = `${this.statusLabel()} \u00b7 ${this.session.level.name}`;
    text.setColor(hex(this.chrome.windowLight)).setAlpha(1);
    this.fitText(text, this.lastStatus, this.statusMaxWidth);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.pac.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("dots", String(session.dotsLeft));
    this.shell.setChip("lives", String(session.pac.lives));
    this.shell.setChip("mode", "Solo");
    this.shell.setChip("status", this.statusLabel());

    this.levelValue?.setText(
      this.hudWells.level.w >= 44 ? String(session.levelIndex) : `L${session.levelIndex}`,
    );
    this.scoreValue?.setText(this.fitValue(String(session.pac.score), this.hudWells.score.w));
    this.dotsValue?.setText(this.fitValue(String(session.dotsLeft), this.hudWells.dots.w));
    this.drawHud();
    this.updateStatus();
  }

  private fitValue(value: string, width: number): string {
    const budget = Math.max(1, Math.floor((width - 8) / 8));
    if (value.length <= budget) return value;
    const thousands = Math.floor(Number(value) / 1000);
    if (thousands > 0) {
      const short = `${thousands}K`;
      if (short.length <= budget) return short;
    }
    return value.slice(0, budget);
  }

  /* --------------------------------- dialogs -------------------------------- */

  private handleResult(result: PacResult): void {
    this.sync(true);
    this.updateHud();
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear!"
      : "Game over";
    const lines = [
      `Level ${result.level} \u00b7 score ${result.score}${result.cheated ? "" : ` \u00b7 best ${result.best}`}.`,
    ];
    if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
    else if (result.newBest) lines.push("New best score!");
    if (result.won && result.campaignComplete) lines.push("Endless levels 101+ are next.");
    if (result.won && result.endless) lines.push("Endless maze cleared!");

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Replay", onClick: () => this.restartLevel() });

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private showToast(message: string): void {
    this.toastT = 1.4;
    this.lastStatus = "";
    this.drawStatusChrome();
    const text = this.statusText;
    if (!text) return;
    text.setColor(hex(VGA.black)).setAlpha(1);
    this.fitText(text, message, this.statusMaxWidth);
  }
}
