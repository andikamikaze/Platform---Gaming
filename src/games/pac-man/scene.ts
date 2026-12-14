/*
 * Phaser view for Pac Man. Rules, ghost AI and campaign state live in
 * logic.ts and session.ts; this file draws the maze and actors inside a
 * retro OS 9x window and turns keyboard, pointer and touch-pad input into
 * session actions.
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
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { COLS, DIRS, GHOST_DEFS, ROWS, ROTATION, type Dir, floatPos } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { type CheatKey, PacSession, type PacGhost, type PacResult } from "./session";

const C = cartridge("pac-man");

/* Desktop teal, silver application chrome, black wells: the OS 9x frame. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;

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

/** Pac-Man wedge icon for the title bar, 8x8, mouth right. */
const PAC_ICON = [
  "..YYYY..",
  ".YYYYYY.",
  "YYYYYY..",
  "YYYYY...",
  "YYYYY...",
  "YYYYYY..",
  ".YYYYYY.",
  "..YYYY..",
] as const;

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

const FRAME = 6;
const TITLE_H = 18;
const HUD_H = 28;
const STATUS_H = 18;
const GAP = 6;
const CHROME_TOP = 3 + TITLE_H + 4;
const OVERHEAD = CHROME_TOP + HUD_H + GAP * 2 + STATUS_H + 4;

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

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;
  private dotG: Phaser.GameObjects.Graphics | null = null;
  private actorG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private readyText: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private dotsLabel: Phaser.GameObjects.Text | null = null;
  private dotsValue: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics = { left: 0, top: 0, cell: 24 };
  private windowBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private hudWells: HudWells = {
    score: { x: 0, y: 0, w: 0, h: 0 },
    dots: { x: 0, y: 0, w: 0, h: 0 },
    lives: { x: 0, y: 0, w: 0, h: 0 },
    fruit: { x: 0, y: 0, w: 0, h: 0 },
  };
  private statusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private statusMaxChars = 24;

  private padVisible = false;
  private lastLevelKey = "";
  private lastDotsKey = "";
  private lastStatus = "";
  private toasting = false;
  private chompPhase = 0;
  private dragging = false;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;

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
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "pac-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.staticG = this.add.graphics().setDepth(0);
    this.hudG = this.add.graphics().setDepth(1);
    this.dotG = this.add.graphics().setDepth(2);
    this.actorG = this.add.graphics().setDepth(3);
    this.hintG = this.add.graphics().setDepth(4);

    this.titleText = this
      .makeText(12, VGA.white, { bold: true })
      .setText("PAC-MAN")
      .setOrigin(0, 0.5);
    this.levelText = this
      .makeText(12, VGA.yellow, { bold: true })
      .setOrigin(1, 0.5);
    this.readyText = this
      .makeText(24, VGA.yellow, { family: "display", bold: true })
      .setText("READY!")
      .setOrigin(0.5)
      .setDepth(6);
    this.scoreLabel = this.makeText(12, VGA.gray, { bold: true }).setText("SCORE");
    this.scoreValue = this.makeText(14, VGA.yellow, { bold: true }).setText("0");
    this.dotsLabel = this.makeText(12, VGA.gray, { bold: true }).setText("DOTS");
    this.dotsValue = this.makeText(14, VGA.yellow, { bold: true }).setText("0");
    this.statusText = this.makeText(12, MIX.silverLight).setOrigin(0, 0.5);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      this.readyText?.setVisible(false);
      return;
    }
    this.pollPad();
    this.session.update(delta / 1000);
    this.chompPhase += delta * 0.013;
    this.sync();
    this.updateStatus();
    this.readyText?.setVisible(this.session.phase === "ready");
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
    graphics.setAlpha(1);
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
    const margin = 8;

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);
    // Only landscape overlays the pad on the canvas; portrait keeps a footer.
    const padReserve =
      this.padVisible && height < width ? Math.min(90, Math.round(height * 0.18)) : 0;

    const availableW = Math.max(100, width - margin * 2 - FRAME * 2);
    const availableH = Math.max(90, height - margin * 2 - padReserve - OVERHEAD);
    const cell = Math.max(
      5,
      Math.min(44, Math.floor(Math.min(availableW / COLS, availableH / ROWS))),
    );

    const boardW = cell * COLS;
    const boardH = cell * ROWS;
    const winW = boardW + FRAME * 2;
    const winH = OVERHEAD + boardH;
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(
      margin + Math.max(0, (height - margin * 2 - padReserve - winH) / 2),
    );

    this.windowBox = { x: winX, y: winY, w: winW, h: winH };
    this.metrics = {
      left: winX + FRAME,
      top: winY + CHROME_TOP + HUD_H + GAP,
      cell,
    };

    const hudX = winX + FRAME;
    const hudY = winY + CHROME_TOP;
    const hudW = winW - FRAME * 2;
    const gap = 2;
    const scoreW = Math.round(hudW * 0.4);
    const dotsW = Math.round(hudW * 0.18);
    const livesW = Math.round(hudW * 0.22);
    const fruitW = hudW - scoreW - dotsW - livesW - gap * 3;
    this.hudWells = {
      score: { x: hudX, y: hudY, w: scoreW, h: HUD_H },
      dots: { x: hudX + scoreW + gap, y: hudY, w: dotsW, h: HUD_H },
      lives: { x: hudX + scoreW + dotsW + gap * 2, y: hudY, w: livesW, h: HUD_H },
      fruit: { x: hudX + scoreW + dotsW + livesW + gap * 3, y: hudY, w: fruitW, h: HUD_H },
    };
    this.statusBox = {
      x: hudX,
      y: this.metrics.top + boardH + GAP,
      w: hudW,
      h: STATUS_H,
    };
    this.statusMaxChars = Math.max(8, Math.floor((this.statusBox.w - 10) / 7.5));

    this.desk?.setPosition(0, 0).setSize(width, height);

    this.titleText?.setPosition(winX + 21, winY + 3 + TITLE_H / 2);
    this.levelText
      ?.setVisible(winW >= 210)
      .setPosition(winX + winW - 9, winY + 3 + TITLE_H / 2);

    this.placeHudText();
    this.readyText
      ?.setStyle(
        pixelTextStyle(cell >= 20 ? 24 : cell >= 12 ? 16 : 12, hex(VGA.yellow), {
          family: "display",
          bold: true,
        }),
      )
      .setPosition(
        this.metrics.left + Math.round(boardW / 2),
        this.metrics.top + Math.round(boardH * 0.66),
      );
    this.statusText?.setPosition(this.statusBox.x + 5, this.statusBox.y + STATUS_H / 2);

    this.hintG?.clear();
    this.hintG?.setAlpha(1);
    this.sync(true);
    this.drawHud();
  }

  private placeHudText(): void {
    const wells = this.hudWells;
    const score = wells.score;
    const dots = wells.dots;

    const scoreWide = score.w >= 54;
    this.scoreLabel?.setVisible(scoreWide).setPosition(score.x + 4, score.y + 2);
    this.scoreValue?.setPosition(score.x + 4, score.y + (scoreWide ? 13 : 7));

    const dotsWide = dots.w >= 38;
    this.dotsLabel?.setVisible(dotsWide).setPosition(dots.x + 4, dots.y + 2);
    this.dotsValue?.setPosition(dots.x + 4, dots.y + (dotsWide ? 13 : 7));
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
    const win = this.windowBox;
    if (win.w <= 0) return;
    const boardW = COLS * this.metrics.cell;
    const boardH = ROWS * this.metrics.cell;

    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    pixelRect(g, win.x + 3, win.y + 3, win.w - 6, TITLE_H, TITLE);
    pixelRect(g, win.x + 3, win.y + 3 + TITLE_H - 1, win.w - 6, 1, TITLE_DEEP);
    stampSprite(g, PAC_ICON, { Y: VGA.yellow }, win.x + 12, win.y + 3 + TITLE_H / 2, 1);

    wellRect(
      g,
      this.metrics.left - 2,
      this.metrics.top - 2,
      boardW + 4,
      boardH + 4,
      WELL,
      { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 },
    );
    this.drawMaze(g);

    const status = this.statusBox;
    wellRect(g, status.x, status.y, status.w, status.h, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private drawMaze(g: Phaser.GameObjects.Graphics): void {
    const { left, top, cell } = this.metrics;
    const tiles = this.session.tiles;
    const t = cell >= 10 ? 2 : 1;

    for (let y = 0; y < ROWS; y += 1) {
      let x = 0;
      while (x < COLS) {
        if (tiles[y]?.[x] !== "#") {
          x += 1;
          continue;
        }
        let x2 = x;
        while (x2 + 1 < COLS && tiles[y]?.[x2 + 1] === "#") x2 += 1;
        const rx = left + x * cell + 1;
        const ry = top + y * cell + 1;
        const rw = (x2 - x + 1) * cell - 2;
        const rh = cell - 2;

        pixelRect(g, rx, ry, rw, rh, WALL);
        if (cell >= 14) {
          ditherFill(g, rx + t, ry + t, rw - t * 2, rh - t * 2, WALL, WALL_DARK, DITHER.check25, 2);
        }
        pixelRect(g, rx, ry, rw, t, WALL_LIGHT);
        pixelRect(g, rx, ry, t, rh, WALL_LIGHT);
        pixelRect(g, rx, ry + rh - t, rw, t, WALL_DARK);
        pixelRect(g, rx + rw - t, ry, t, rh, WALL_DARK);
        x = x2 + 1;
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

    for (const well of [wells.score, wells.dots, wells.lives, wells.fruit]) {
      if (well.w <= 0) continue;
      wellRect(g, well.x, well.y, well.w, well.h, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    const lives = wells.lives;
    const count = Math.min(6, Math.max(0, this.session.pac.lives));
    const radius = Math.max(3, Math.min(5, Math.floor((lives.h - 10) / 2)));
    const step = radius * 2 + 3;
    for (let i = 0; i < count; i += 1) {
      const cx = lives.x + 5 + radius + i * step;
      if (cx + radius > lives.x + lives.w - 3) break;
      this.drawPac(g, cx, lives.y + Math.floor(lives.h / 2) + 1, radius, 0.55, 0);
    }

    const fruit = wells.fruit;
    if (fruit.w >= 14) {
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
    const size = cell >= 8 ? 2 : 1;
    for (let y = 0; y < ROWS; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        if (this.session.tiles[y]?.[x] !== ".") continue;
        const cx = Math.round(left + (x + 0.5) * cell) - Math.floor(size / 2);
        const cy = Math.round(top + (y + 0.5) * cell) - Math.floor(size / 2);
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
      if (ghost.state === "house" && ghost.exitT > 0) {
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
        rotation += progress * 540;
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
    const pulse = Math.sin(now / 180) > 0 ? Math.max(1, Math.round(cell * 0.08)) : 0;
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

    if (!eyesOnly) {
      const skin = GHOST_SKINS[ghost.i % GHOST_SKINS.length] ?? {
        base: VGA.red,
        shade: VGA.maroon,
      };
      const body = fright ? (flashing ? FRIGHT_FLASH : FRIGHT) : skin.base;
      const shade = fright ? MIX.deepNavy : skin.shade;
      const bodyW = r * 2;
      const bodyH = Math.round(r * 1.35);

      pixelEllipse(g, cx, domeY, r, r, body);
      pixelRect(g, cx - r, domeY, bodyW, bodyH, body);

      const gap = Math.max(1, Math.round(r * 0.25));
      const footW = Math.max(2, Math.floor((bodyW - gap * 2) / 3));
      const footH = Math.max(2, Math.round(r * 0.45));
      const footY = domeY + bodyH;
      for (let i = 0; i < 3; i += 1) {
        pixelRect(g, cx - r + i * (footW + gap), footY, footW, footH, body);
      }
      const shadeW = Math.max(1, Math.round(r * 0.2));
      pixelRect(g, cx + r - shadeW, domeY, shadeW, bodyH, shade);
    }

    const eyeW = Math.max(2, Math.round(r * (eyesOnly ? 0.6 : 0.5)));
    const eyeH = Math.max(2, Math.round(r * (eyesOnly ? 0.65 : 0.55)));
    const ex = Math.max(2, Math.round(r * 0.45));
    const eyeCenterY = domeY - Math.round(r * 0.1);

    if (fright) {
      const ink = flashing ? FRIGHT : EYE_WHITE;
      for (const side of [-1, 1] as const) {
        pixelRect(g, cx + side * ex - 1, eyeCenterY - 1, 2, 2, ink);
      }
      const zigW = Math.max(2, Math.round(r * 0.45));
      const zigY = cy + Math.round(r * 0.15);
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
    const pupil = Math.max(1, Math.round(eyeW * 0.5));
    const ox = Math.round(delta[0] * eyeW * 0.25);
    const oy = Math.round(delta[1] * eyeH * 0.25);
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
    if (this.toasting) return;
    const text = this.statusText;
    if (!text) return;
    const base = `${this.statusLabel()} \u00b7 ${this.session.level.name}`;
    const shown = truncate(base, this.statusMaxChars);
    if (shown === this.lastStatus) return;
    this.lastStatus = shown;
    text.setText(shown).setColor(hex(MIX.silverLight)).setAlpha(1);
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

    this.levelText?.setText(`LV ${session.levelIndex}`);
    this.scoreValue?.setText(this.fitValue(String(session.pac.score), this.hudWells.score.w));
    this.dotsValue?.setText(this.fitValue(String(session.dotsLeft), this.hudWells.dots.w));
    this.drawHud();
    this.updateStatus();
  }

  private fitValue(value: string, width: number): string {
    const budget = Math.max(1, Math.floor((width - 8) / 7));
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
    const text = this.statusText;
    if (!text) return;
    this.toasting = true;
    this.lastStatus = "";
    text
      .setText(truncate(message, this.statusMaxChars))
      .setColor(hex(VGA.yellow))
      .setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0.15,
      delay: 1400,
      duration: 400,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => {
        this.toasting = false;
        text.setAlpha(1);
        this.updateStatus();
      },
    });
  }
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}
