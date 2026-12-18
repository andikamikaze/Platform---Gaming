/*
 * Phaser view for Snake. All rules live in logic.ts/session.ts; this file
 * draws the arena, food and snakes inside a retro OS 9x window, and turns
 * keyboard, pointer and touch-pad input into session actions.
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
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { DIR_VECTORS, PAD_CONTROLS, type Dir } from "./logic";
import { type CheatKey, type SnakeEnd, type SnakeResult, SnakeSession } from "./session";

const C = cartridge("snake");

/* ------------------------------- VGA roles ------------------------------- */

/** Teal desktop behind the application window, dithered at 50%. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
/** Silver application chrome. */
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
/** Black playfield well. */
const WELL = VGA.black;
const GRID = MIX.deepGray;
const GRID_MAJOR = MIX.inkMuted;
const ACCENT = C.accent;
const HINT = C.reward;
const WALL_FILL = VGA.gray;
const WALL_LIGHT = MIX.silverLight;
const WALL_DARK = MIX.inkMuted;

/* Window metrics: everything on the 2px grid. */
const FRAME = 6;
const TITLE_H = 16;
const GAP = 4;
const HUD_H = 32;
const STATUS_H = 20;
const HUD_KEYS = ["SCORE", "LENGTH", "BEST"] as const;

interface SnakePalette {
  head: number;
  body: readonly number[];
  light: number;
  dark: number;
}

/** Green player, amber rival - the colours the help text promises. */
const SNAKE_COLORS: readonly SnakePalette[] = [
  { head: VGA.lime, body: [VGA.lime, VGA.green, MIX.deepGreen, MIX.deepGreen], light: VGA.white, dark: MIX.deepGreen },
  { head: VGA.yellow, body: [VGA.yellow, VGA.olive, MIX.brown, MIX.deepOlive], light: VGA.white, dark: MIX.brown },
];

const DEAD_PALETTE: SnakePalette = {
  head: VGA.silver,
  body: [VGA.silver, VGA.gray, MIX.inkMuted, MIX.deepGray],
  light: VGA.white,
  dark: MIX.deepGray,
};

/* -------------------------------- sprites -------------------------------- */

/** Title-bar icon: a three-row snake glyph stamped at 2x. */
const SNAKE_ICON = ["XX.", "XXX", ".XX"] as const;

/** 8x8 apple: red body, maroon shade, white shine, green leaf. */
const APPLE_ROWS = [
  "...GG...",
  "..GG....",
  ".RRRRR..",
  "RRWWRRR.",
  "RRWWRRR.",
  "RRRRRRr.",
  ".RRRRr..",
  "..rrr...",
] as const;
const APPLE_PALETTE: Record<string, number> = {
  R: VGA.red,
  r: VGA.maroon,
  W: VGA.white,
  G: VGA.green,
};

/** 8x8 berry: magenta body, purple shade, white shine, green stem. */
const BERRY_ROWS = [
  "..GG....",
  "..G.....",
  ".MMMMM..",
  "MMWMMMM.",
  "MMWMMMM.",
  "MMMMMMm.",
  ".MMMMm..",
  "..mmm...",
] as const;
const BERRY_PALETTE: Record<string, number> = {
  M: VGA.magenta,
  m: VGA.purple,
  W: VGA.white,
  G: VGA.green,
};

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface SnakeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SnakeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakeSceneHooks;
  readonly session: SnakeSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private panelG: Phaser.GameObjects.Graphics | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private countG: Phaser.GameObjects.Graphics | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleSubText: Phaser.GameObjects.Text | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];

  private origin: BoardOrigin = { left: 0, top: 0, cell: 24 };
  private winX = 0;
  private winY = 0;
  private winW = 0;
  private winH = 0;
  private hudX = 0;
  private hudY = 0;
  private hudW = 0;
  private hudCellW = 0;
  private statusX = 0;
  private statusY = 0;
  private statusW = 0;
  private statusMaxChars = 24;
  private toastY = 8;

  private lastStaticKey = "";
  private lastDynamicKey = "";
  private lastCount = 0;
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private countTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: SnakeSceneHooks) {
    super("snake");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SnakeSession({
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
        patternTexture(this, "snake-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);

    this.panelG = this.add.graphics();
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.countG = this.add.graphics();
    this.toastBox = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "SNAKE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleSubText = this.add
      .text(0, 0, "SOLO", pixelTextStyle(12, hex(VGA.cyan), { bold: true }))
      .setOrigin(1, 0.5);
    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK)))
      .setOrigin(0, 0.5);
    for (const label of HUD_KEYS) {
      this.hudLabels.push(this.add.text(0, 0, label, pixelTextStyle(12, hex(MIX.inkMuted), { bold: true })));
      this.hudValues.push(this.add.text(0, 0, "", pixelTextStyle(16, hex(INK), { family: "display" })));
    }
    this.countText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5)
      .setVisible(false);
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.toastTween?.stop();
      this.countTween?.stop();
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
    });

    this.sync(true);
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pollPad();
    this.session.update(delta);
    this.sync();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  /** Main-menu shortcut: jump into the endless generator at level 101. */
  startEndless(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.startEndless();
    this.resetView();
    this.showToast("Endless mode");
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.newGame();
    this.resetView();
  }

  previousLevel(): void {
    if (this.denyOnline()) return;
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      min: 1,
      max: CAMPAIGN_LEVELS + 9999,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  toggleMode(): void {
    if (this.denyOnline()) return;
    this.shell.hideDialog("result");
    const mode = this.session.toggleMode();
    this.resetView();
    this.showToast(mode === "duel" ? "VS Bot duel" : "Solo run");
  }

  private denyOnline(): boolean {
    if (!this.session.onlineMode) return false;
    this.showToast("Not available in online rooms");
    return true;
  }

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatState[key];
  }

  toggleCheat(key: CheatKey): boolean {
    if (this.denyOnline()) return false;
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  hint(): void {
    if (this.denyOnline()) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const path = this.session.hintPath();
    if (path.length === 0) {
      this.showToast("No hint available");
      return;
    }
    const graphics = this.hintG;
    if (!graphics) return;
    graphics.clear();
    const radius = Math.max(2, Math.floor(this.origin.cell / 6));
    for (const cell of path) {
      const center = this.cellCenter(cell);
      const cx = Math.round(center.x);
      const cy = Math.round(center.y);
      fillPolygon(
        graphics,
        [
          [cx, cy - radius],
          [cx + radius, cy],
          [cx, cy + radius],
          [cx - radius, cy],
        ],
        HINT,
      );
    }
    this.hintTween?.stop();
    graphics.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: graphics,
      alpha: 0.2,
      duration: 240,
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
    this.lastStaticKey = "";
    this.lastDynamicKey = "";
    this.lastCount = 0;
    this.hintG?.clear();
    // A new level can change the arena size, so the window is re-measured.
    this.layout();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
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
        this.steer("U");
        event.preventDefault();
        break;
      case "ArrowDown":
      case "KeyS":
        this.steer("D");
        event.preventDefault();
        break;
      case "ArrowLeft":
      case "KeyA":
        this.steer("L");
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.steer("R");
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyN":
        if (this.session.over) this.nextLevel();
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
      case "KeyM":
        this.toggleMode();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Space":
        event.preventDefault();
        if (this.session.phase === "over") this.restartLevel();
        else this.shell.togglePause();
        break;
      default:
        break;
    }
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 18) {
      if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? "R" : "L");
      else this.steer(dy > 0 ? "D" : "U");
      return;
    }

    const cell = this.cellAt(pointer.x, pointer.y);
    if (cell !== null) this.steerToward(cell);
  }

  private pollPad(): void {
    for (const [control, dir] of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) this.steer(dir);
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "duel")) this.toggleMode();
  }

  private steer(dir: Dir): void {
    this.session.queueDir(this.session.localSeat, dir);
  }

  private steerToward(cell: number): void {
    const head = this.session.snakes[0][0];
    if (head === undefined) return;
    const size = this.session.arena.size;
    let dx = (cell % size) - (head % size);
    let dy = ((cell / size) | 0) - ((head / size) | 0);
    if (this.session.arena.wrap || this.session.level.mods.includes("wrap")) {
      if (dx > size / 2) dx -= size;
      else if (dx < -size / 2) dx += size;
      if (dy > size / 2) dy -= size;
      else if (dy < -size / 2) dy += size;
    }
    if (dx === 0 && dy === 0) return;
    if (Math.abs(dx) >= Math.abs(dy)) this.steer(dx > 0 ? "R" : "L");
    else this.steer(dy > 0 ? "D" : "U");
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
    // Scene tests stub Phaser without a scale manager; restart must stay safe.
    if (!this.scale) return;
    const { width, height } = this.scale;
    const size = this.session.arena.size;
    const margin = 10;
    // Title bar + board well borders + HUD row + status row inside the frame.
    const overhead = 4 + TITLE_H + GAP + 2 + 2 + GAP + HUD_H + GAP + STATUS_H + 4;

    const availableW = Math.max(60, width - margin * 2 - FRAME * 2);
    const availableH = Math.max(60, height - margin * 2 - overhead);
    const cell = Math.max(5, Math.min(44, Math.floor(Math.min(availableW / size, availableH / size))));
    const boardSize = cell * size;

    this.winW = boardSize + FRAME * 2;
    this.winH = boardSize + overhead;
    this.winX = Math.round((width - this.winW) / 2);
    this.winY = Math.round((height - this.winH) / 2);
    this.origin = {
      left: this.winX + FRAME,
      top: this.winY + 4 + TITLE_H + GAP + 2,
      cell,
    };

    this.hudX = this.winX + 4;
    this.hudY = this.origin.top + boardSize + 2 + GAP;
    this.hudW = this.winW - 8;
    this.hudCellW = Math.floor((this.hudW - GAP * (HUD_KEYS.length - 1)) / HUD_KEYS.length);
    this.statusX = this.hudX;
    this.statusY = this.hudY + HUD_H + GAP;
    this.statusW = this.hudW;
    this.statusMaxChars = Math.max(8, Math.floor((this.statusW - 8) / 7.2));

    // Transient messages float over the top of the board, like the other pilots.
    this.toastY = this.origin.top + 8;

    const titleCy = this.winY + 4 + Math.floor(TITLE_H / 2);
    this.titleText?.setPosition(this.winX + 18, titleCy);
    this.titleSubText?.setPosition(this.winX + this.winW - 8, titleCy);
    this.captionText?.setPosition(this.statusX + 4, this.statusY + Math.floor(STATUS_H / 2));
    this.countText?.setPosition(
      Math.round(this.origin.left + boardSize / 2),
      Math.round(this.origin.top + boardSize / 2),
    );
    this.toastText?.setPosition(Math.round(width / 2), this.toastY + 11);

    for (let index = 0; index < HUD_KEYS.length; index += 1) {
      const x = this.hudX + index * (this.hudCellW + GAP);
      const wide = this.hudCellW >= 52;
      const label = this.hudLabels[index];
      const value = this.hudValues[index];
      label?.setVisible(wide).setPosition(x + 4, this.hudY + 2);
      value?.setPosition(x + 4, this.hudY + (wide ? 13 : 7));
    }

    this.desk?.setPosition(0, 0).setSize(width, height);
    this.sync(true);
  }

  private cellCenter(cell: number): { x: number; y: number } {
    const { left, top, cell: size } = this.origin;
    const grid = this.session.arena.size;
    return {
      x: left + ((cell % grid) + 0.5) * size,
      y: top + (((cell / grid) | 0) + 0.5) * size,
    };
  }

  private cellAt(px: number, py: number): number | null {
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;
    const x = Math.floor((px - left) / cell);
    const y = Math.floor((py - top) / cell);
    if (x < 0 || y < 0 || x >= grid || y >= grid) return null;
    return y * grid + x;
  }

  /* -------------------------------- rendering -------------------------------- */

  private sync(force = false): void {
    const staticKey = `${this.session.levelIndex}|${this.session.mode}|${this.session.arena.seed}|${this.session.arena.size}`;
    if (force || staticKey !== this.lastStaticKey) {
      this.lastStaticKey = staticKey;
      this.drawStatic();
      this.updateCaption();
    }

    const dynamicKey =
      `${this.session.tick}|${this.session.food}|${this.session.phase}|` +
      `${this.session.snakes[0].join(".")}|${this.session.snakes[1].join(".")}|` +
      `${this.session.dirs[0]}|${this.session.dirs[1]}`;
    if (force || dynamicKey !== this.lastDynamicKey) {
      this.lastDynamicKey = dynamicKey;
      this.drawDynamic();
    }

    const counting = this.session.phase === "count";
    this.countText?.setVisible(counting);
    this.countG?.setVisible(counting);
    if (counting) {
      const count = this.session.countdown;
      this.countText?.setText(String(count));
      if (force || count !== this.lastCount) {
        this.lastCount = count;
        this.drawCountPlaque();
        this.pulseCount();
      }
    } else if (this.lastCount !== 0) {
      this.lastCount = 0;
      this.countG?.clear();
      this.countText?.setScale(1);
    }
  }

  private drawStatic(): void {
    const panel = this.panelG;
    const graphics = this.staticG;
    if (!panel || !graphics) return;
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;
    const board = grid * cell;

    panel.clear();
    hardShadow(panel, this.winX, this.winY, this.winW, this.winH, 3);
    bevelRect(panel, this.winX, this.winY, this.winW, this.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Navy title bar with a stamped snake icon. */
    const titleX = this.winX + 4;
    const titleY = this.winY + 4;
    const titleW = this.winW - 8;
    pixelRect(panel, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(panel, titleX, titleY + TITLE_H - 1, titleW, 1, TITLE_DEEP);
    stampSprite(panel, SNAKE_ICON, { X: VGA.lime }, titleX + 7, titleY + TITLE_H / 2, 2);

    /* Black playfield in a sunken well. */
    wellRect(panel, this.winX + 4, this.winY + 4 + TITLE_H + GAP, this.winW - 8, board + 4, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Sunken HUD wells for score, length and best. */
    for (let index = 0; index < HUD_KEYS.length; index += 1) {
      const x = this.hudX + index * (this.hudCellW + GAP);
      wellRect(panel, x, this.hudY, this.hudCellW, HUD_H, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }

    /* Status well carrying the level caption. */
    wellRect(panel, this.statusX, this.statusY, this.statusW, STATUS_H, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    /* Faint 1px grid, chunky walls and the wrap dashes. */
    graphics.clear();
    if (cell >= 6) {
      for (let index = 1; index < grid; index += 1) {
        graphics.fillStyle(index % 4 === 0 ? GRID_MAJOR : GRID, 1);
        graphics.fillRect(left + index * cell, top, 1, board);
        graphics.fillRect(left, top + index * cell, board, 1);
      }
    }

    for (const wall of this.session.arena.walls) {
      const x = left + (wall % grid) * cell;
      const y = top + Math.floor(wall / grid) * cell;
      const inset = cell >= 10 ? 1 : 0;
      const size = cell - inset * 2;
      if (size <= 0) continue;
      bevelRect(graphics, x + inset, y + inset, size, size, {
        fill: WALL_FILL,
        light: WALL_LIGHT,
        dark: WALL_DARK,
        thickness: cell >= 12 ? 2 : 1,
      });
      if (cell >= 14) {
        pixelRect(graphics, x + inset + 2, y + inset + Math.floor(size / 2), size - 4, 1, WALL_DARK);
      }
    }

    if (this.session.arena.wrap || this.session.level.mods.includes("wrap")) {
      const dash = Math.max(3, Math.floor(cell / 2));
      const step = dash * 2;
      for (let d = 4; d < board - 4; d += step) {
        const run = Math.min(dash, board - 4 - d);
        pixelRect(graphics, left + d, top + 1, run, 1, ACCENT);
        pixelRect(graphics, left + d, top + board - 2, run, 1, ACCENT);
        pixelRect(graphics, left + 1, top + d, 1, run, ACCENT);
        pixelRect(graphics, left + board - 2, top + d, 1, run, ACCENT);
      }
    }
  }

  private drawDynamic(): void {
    const graphics = this.dynamicG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;

    if (this.session.food >= 0) {
      const fx = left + (this.session.food % grid) * cell;
      const fy = top + Math.floor(this.session.food / grid) * cell;
      const berry = this.session.food % 2 === 1;
      const bob = Math.floor(this.session.tick / 2) % 2 === 0 ? 0 : -1;

      // Faint dither halo keeps the food readable without a glow blur.
      ditherFill(
        graphics,
        fx + 2,
        fy + 2,
        cell - 4,
        cell - 4,
        WELL,
        berry ? MIX.deepPurple : MIX.deepMaroon,
        DITHER.check25,
        2,
      );

      if (cell >= 10) {
        const scale = Math.max(1, Math.min(4, Math.floor((cell - 1) / 8)));
        stampSprite(
          graphics,
          berry ? BERRY_ROWS : APPLE_ROWS,
          berry ? BERRY_PALETTE : APPLE_PALETTE,
          fx + cell / 2,
          fy + cell / 2 + bob,
          scale,
        );
      } else {
        const size = Math.max(1, cell - 4);
        const x = fx + Math.floor((cell - size) / 2);
        const y = fy + Math.floor((cell - size) / 2);
        pixelRect(graphics, x, y, size, size, berry ? VGA.magenta : VGA.red);
      }
    }

    // Rival first, player on top (legacy render order).
    for (const seat of [1, 0] as const) {
      const snake = this.session.snakes[seat];
      if (snake.length === 0) continue;
      const dead = !this.session.alive[seat];
      const palette = dead ? DEAD_PALETTE : (SNAKE_COLORS[seat] ?? DEAD_PALETTE);
      const body = palette.body;
      const total = snake.length;
      for (let i = total - 1; i >= 0; i -= 1) {
        const index = snake[i];
        if (index === undefined) continue;
        const x = left + (index % grid) * cell;
        const y = top + Math.floor(index / grid) * cell;
        const t = total > 1 ? i / (total - 1) : 0;
        const shade =
          body.length > 0
            ? (body[Math.min(body.length - 1, Math.floor(t * body.length))] ?? palette.head)
            : palette.head;
        const head = i === 0;
        this.drawSegment(
          graphics,
          x,
          y,
          cell,
          head ? palette.head : shade,
          palette.light,
          palette.dark,
          head,
          this.session.dirs[seat],
          dead,
        );
      }
    }
  }

  /** One chunky beveled snake block; the head is full-cell with pixel eyes. */
  private drawSegment(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    cell: number,
    base: number,
    light: number,
    dark: number,
    head: boolean,
    dir: Dir,
    dead: boolean,
  ): void {
    const inset = head || cell < 10 ? 0 : 1;
    const size = cell - inset * 2;
    if (size <= 0) return;
    const px = Math.round(x) + inset;
    const py = Math.round(y) + inset;
    const bevel = Math.max(1, Math.min(3, Math.floor(size / 8)));

    graphics.fillStyle(base, 1);
    graphics.fillRect(px, py, size, size);

    graphics.fillStyle(light, 1);
    graphics.fillRect(px, py, size, bevel);
    graphics.fillRect(px, py, bevel, size);
    graphics.fillStyle(dark, 1);
    graphics.fillRect(px, py + size - bevel, size, bevel);
    graphics.fillRect(px + size - bevel, py, bevel, size);

    if (size >= 12) {
      graphics.fillStyle(light, 1);
      graphics.fillRect(px + bevel, py + bevel, bevel, bevel);
    }

    if (head) this.drawEyes(graphics, px, py, size, dir, dead);
  }

  private drawEyes(
    graphics: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    dir: Dir,
    dead: boolean,
  ): void {
    const dv = DIR_VECTORS[dir];
    const cx = x + size / 2;
    const cy = y + size / 2;
    const forward = Math.max(2, Math.round(size * 0.2));
    const side = Math.max(2, Math.round(size * 0.18));
    const ox = -dv[1] * side;
    const oy = dv[0] * side;
    const eye = Math.max(2, Math.min(3, Math.floor(size / 5)));
    const pupil = Math.max(1, eye - 1);

    for (const s of [-1, 1] as const) {
      const ex = Math.round(cx + dv[0] * forward + ox * s);
      const ey = Math.round(cy + dv[1] * forward + oy * s);
      if (!dead) {
        pixelRect(graphics, ex - Math.floor(eye / 2), ey - Math.floor(eye / 2), eye, eye, VGA.white);
      }
      pixelRect(
        graphics,
        ex - Math.floor(pupil / 2) + (dv[0] > 0 ? 1 : 0),
        ey - Math.floor(pupil / 2) + (dv[1] > 0 ? 1 : 0),
        pupil,
        pupil,
        dead ? MIX.deepGray : VGA.black,
      );
    }
  }

  private drawCountPlaque(): void {
    const graphics = this.countG;
    if (!graphics) return;
    graphics.clear();
    const { left, top, cell } = this.origin;
    const grid = this.session.arena.size;
    const board = grid * cell;
    const width = Math.min(Math.max(56, board - 16), 120);
    const height = 44;
    const x = Math.round(left + (board - width) / 2);
    const y = Math.round(top + (board - height) / 2);
    hardShadow(graphics, x, y, width, height, 2);
    bevelRect(graphics, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(graphics, x + 4, y + 4, width - 8, height - 8, TITLE);
  }

  private pulseCount(): void {
    const text = this.countText;
    if (!text) return;
    this.countTween?.stop();
    text.setScale(1.25);
    this.countTween = this.tweens.add({
      targets: text,
      scaleX: 1,
      scaleY: 1,
      duration: 160,
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
  }

  private updateCaption(): void {
    let text: string;
    if (this.session.onlineMode) {
      const color = this.session.localSeat === 0 ? "green" : "amber";
      text = `Online duel \u00b7 you are the ${color} snake`;
    } else {
      const level = this.session.level;
      const mods = level.mods.length > 0 ? ` \u00b7 ${level.mods.join(" + ")}` : "";
      // Endless levels are named after their tier, which the label already
      // shows; name the arena instead so the caption stays informative.
      const title =
        this.session.levelIndex > CAMPAIGN_LEVELS ? this.session.arena.name : level.name;
      text = `${levelLabel(this.session.levelIndex)} \u00b7 ${title}${mods}`;
    }
    const max = this.statusMaxChars;
    const shown = text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
    this.captionText?.setText(shown);
    this.titleSubText?.setText(
      this.session.onlineMode ? "ONLINE" : this.session.twoPlayers ? "VS BOT" : "SOLO",
    );
  }

  private showToast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    if (!text || !box) return;
    const width = this.scale.width;
    const maxChars = Math.max(8, Math.floor((Math.min(width - 24, 420) - 24) / 7.2));
    const shown = message.length > maxChars ? `${message.slice(0, maxChars - 2)}..` : message;
    const boxW = Math.max(88, Math.ceil(shown.length * 7.2) + 24);
    const boxH = 22;
    const x = Math.round((width - boxW) / 2);
    const y = this.toastY;
    box.clear();
    hardShadow(box, x, y, boxW, boxH, 2);
    bevelRect(box, x, y, boxW, boxH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    text.setText(shown).setPosition(Math.round(width / 2), y + boxH / 2).setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1200,
      duration: 400,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onComplete: () => box.clear(),
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const seat = session.localSeat;
    this.shell.setChip("level", session.onlineMode ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.scores[seat] ?? 0));
    this.shell.setChip("length", String(session.snakes[seat]?.length ?? 0));
    this.shell.setChip(
      "goal",
      session.onlineMode ? `${session.target} length` : `${session.level.target.food} food`,
    );
    this.shell.setChip("mode", session.onlineMode ? "Online" : session.twoPlayers ? "VS Bot" : "Solo");
    this.shell.setChip("best", String(session.bestScore));

    const budget = Math.max(3, Math.floor((this.hudCellW - 6) / 8));
    const compact = (value: number): string => {
      const text = String(value);
      if (text.length <= budget) return text;
      if (value >= 1000) return `${Math.floor(value / 1000)}K`;
      return text.slice(0, budget);
    };
    const values = [
      compact(session.scores[seat] ?? 0),
      compact(session.snakes[seat]?.length ?? 0),
      compact(session.bestScore),
    ];
    for (let index = 0; index < this.hudValues.length; index += 1) {
      this.hudValues[index]?.setText(values[index] ?? "");
    }
  }

  private handleResult(result: SnakeResult): void {
    this.sync(true);
    this.updateHud();
    const title = result.won
      ? result.end?.type === "race"
        ? "Level complete!"
        : "You win!"
      : result.winner === -1
        ? "Draw"
        : result.end?.type === "race"
          ? "Bot wins"
          : "Game over";

    const lines: string[] = [];
    const summary = this.endText(result.end);
    if (summary) lines.push(summary);
    lines.push(
      `Level ${result.level} \u00b7 score ${result.scores[0]} \u00b7 length ${result.lengths[0]}/${result.target}` +
        (result.cheated ? "" : ` \u00b7 best ${this.session.bestScore}`),
    );
    if (result.cheated) lines.push("Cheat run: best score and level unlocks were not saved.");
    else if (result.best) lines.push("New best score!");
    if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");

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

  private endText(end: SnakeEnd | null): string {
    if (!end) return "";
    if (end.type === "race") {
      return end.slot === 0
        ? `You reached the target length ${this.session.target}.`
        : "The bot reached the target length first.";
    }
    if (end.type === "full") return "The arena is completely full.";
    if (end.type === "double") return "Both snakes crashed in the same tick - the longer snake wins.";
    const who = end.slot === 0 ? "You" : "The bot";
    const what =
      end.cause === "wall"
        ? "the wall"
        : end.cause === "block"
          ? "an arena block"
          : end.cause === "tail"
            ? "your own tail"
            : "the other snake";
    return `${who} crashed into ${what}.`;
  }
}
