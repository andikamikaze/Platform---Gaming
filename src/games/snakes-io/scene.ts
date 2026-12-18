/*
 * Phaser view for Snakes Io. Rules, bots and campaign state live in
 * logic.ts/session.ts; this file draws the continuous arena as a retro-OS
 * arena window (bevel frame, dithered floor, chunky snake blocks) and turns
 * keyboard, pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import {
  GRID_CELL,
  GRID_N,
  HEAD_R,
  MODS,
  PLAYER_SEAT,
  SEG,
  WALL_INSET,
  WORLD_H,
  WORLD_W,
  clamp,
  segs,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  SnakesIoSession,
  type SnakesIoResult,
} from "./session";

const C = cartridge("snakes-io");

/* Night arena: the cartridge identity over the VGA set. */
const DESK = C.fieldDeep;
const DESK_ALT = VGA.black;
const FLOOR = VGA.black;
const FLOOR_ALT = MIX.deepNavy;
const SEAM = MIX.deepGray;
const SEAM_MAJOR = VGA.navy;
const WALL = MIX.inkMuted;
const WALL_LIGHT = VGA.silver;
const WALL_DARK = VGA.black;
const FENCE = VGA.maroon;
const FENCE_HOT = C.danger;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;
const PAPER = VGA.white;
const MARKER = C.reward;
const EYE = VGA.black;

/* Food orbs authored as character grids and stamped through the kit. */
const ORB_SMALL = [
  "..D..",
  ".DYD.",
  "DYWYD",
  ".DYD.",
  "..D..",
] as const;
const ORB_SMALL_PALETTE = { D: MIX.brown, Y: VGA.yellow, W: VGA.white };

const ORB_LARGE = [
  "...D...",
  "..DOD..",
  ".DOOOD.",
  "DOOWOOD",
  ".DOOOD.",
  "..DOD..",
  "...D...",
] as const;
const ORB_LARGE_PALETTE = { D: VGA.maroon, O: MIX.brown, W: VGA.yellow };

/** Discrete shade of a palette colour: snapped back onto the VGA/MIX set. */
function tone(color: number, factor: number): number {
  const r = Math.min(255, Math.round(((color >> 16) & 0xff) * factor));
  const g = Math.min(255, Math.round(((color >> 8) & 0xff) * factor));
  const b = Math.min(255, Math.round((color & 0xff) * factor));
  return snapToPalette((r << 16) | (g << 8) | b);
}

interface ArenaView {
  left: number;
  top: number;
  scale: number;
}

interface FooterMetrics {
  x: number;
  y: number;
  w: number;
  h: number;
  compact: boolean;
  pad: number;
  scoreX: number;
  scoreY: number;
  scoreW: number;
  lengthX: number;
  lengthY: number;
  lengthW: number;
  barX: number;
  barY: number;
  barW: number;
  barH: number;
  rowY: number;
  cellW: number;
}

export interface SnakesIoSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class SnakesIoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SnakesIoSceneHooks;
  private readonly session: SnakesIoSession;

  private deskTile: Phaser.GameObjects.TileSprite | null = null;
  private arenaTile: Phaser.GameObjects.TileSprite | null = null;
  private frameG: Phaser.GameObjects.Graphics | null = null;
  private staticG: Phaser.GameObjects.Graphics | null = null;
  private dynamicG: Phaser.GameObjects.Graphics | null = null;
  private footerG: Phaser.GameObjects.Graphics | null = null;
  private toastG: Phaser.GameObjects.Graphics | null = null;
  private captionText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private lengthText: Phaser.GameObjects.Text | null = null;
  private readonly leaderTexts: (Phaser.GameObjects.Text | null)[] = [null, null, null, null];

  private view: ArenaView = { left: 0, top: 0, scale: 1 };
  private footer: FooterMetrics = {
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    compact: false,
    pad: 0,
    scoreX: 0,
    scoreY: 0,
    scoreW: 0,
    lengthX: 0,
    lengthY: 0,
    lengthW: 0,
    barX: 0,
    barY: 0,
    barW: 0,
    barH: 0,
    rowY: 0,
    cellW: 0,
  };
  private captionY = 0;
  private toastY = 0;
  private staticKey = "";
  private readonly keys = { left: false, right: false, boost: false };
  private pointerBoost = false;
  private mouseOn = true;
  private aim: number | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: SnakesIoSceneHooks) {
    super("snakes-io");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SnakesIoSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onToast: (message) => this.showToast(message),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);

    this.deskTile = this.add
      .tileSprite(0, 0, 10, 10, patternTexture(this, "snakes-io-desk", DESK, DESK_ALT, DITHER.check50, 4))
      .setOrigin(0, 0);
    this.frameG = this.add.graphics();
    this.arenaTile = this.add
      .tileSprite(0, 0, 10, 10, patternTexture(this, "snakes-io-floor", FLOOR, FLOOR_ALT, DITHER.check25, 4))
      .setOrigin(0, 0);
    this.staticG = this.add.graphics();
    this.dynamicG = this.add.graphics();
    this.footerG = this.add.graphics();

    this.captionText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.silver)))
      .setOrigin(0.5, 0);
    this.scoreText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.lengthText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 0.5);
    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      this.leaderTexts[id] = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: id === PLAYER_SEAT }))
        .setOrigin(0, 0.5);
    }

    this.toastG = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setAlpha(0);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTween?.stop();
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.off("pointercancel", this.handlePointerUp, this);
    });

    this.updateHud();
    this.drawDynamic();
    this.showToast(`Turn order: ${this.session.turnOrder.join(" → ")}`);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    let steer = (this.keys.right ? 1 : 0) - (this.keys.left ? 1 : 0);
    if (this.shell.isControlDown(0, "right")) steer += 1;
    if (this.shell.isControlDown(0, "left")) steer -= 1;
    const boost = this.keys.boost || this.pointerBoost || this.shell.isControlDown(0, "boost");

    this.session.setInput(clamp(steer, -1, 1), boost, this.mouseOn ? this.aim : null);
    this.session.update(delta / 1000);
    this.drawDynamic();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex + 1)) return;
    this.shell.hideDialog("result");
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.hideDialogs();
    this.session.newGame();
    this.resetView();
  }

  previousLevel(): void {
    if (!this.session.canNavigate(this.session.levelIndex - 1)) return;
    this.shell.hideDialog("result");
    this.session.previous();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.resetView();
  }

  /** Main menu entry: survival endless from the saved tier checkpoint. */
  startEndless(): void {
    this.hideDialogs();
    this.session.startEndless();
    this.resetView();
  }

  /** Saved survival checkpoint tier, shown in the main menu. */
  get endlessTier(): number {
    return this.session.endlessTier;
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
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

  setPaused(paused: boolean): void {
    this.session.setFrozen(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatState[key];
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    this.session.cheatAction(action);
    this.resetView();
  }

  private resetView(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.aim = null;
    this.pointerBoost = false;
    this.keys.left = false;
    this.keys.right = false;
    this.keys.boost = false;
    this.staticKey = "";
    this.drawStatic(true);
    this.drawDynamic();
    this.updateHud();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.on("pointercancel", this.handlePointerUp, this);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH") this.toggleHelp();
      else if (event.code === "KeyC") this.toggleCheats();
      else if (event.code === "Enter" || event.code === "KeyR") {
        if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          const won = this.session.lastResult?.won ?? false;
          if (event.code === "Enter" && won && this.session.canNavigate(this.session.levelIndex + 1)) {
            this.nextLevel();
          } else {
            this.restartLevel();
          }
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = true;
        event.preventDefault();
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = true;
        event.preventDefault();
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
      case "ShiftLeft":
      case "ShiftRight":
      case "KeyB":
        this.keys.boost = true;
        event.preventDefault();
        break;
      case "KeyR":
        this.restartLevel();
        event.preventDefault();
        break;
      case "KeyH":
        this.toggleHelp();
        break;
      case "KeyC":
        this.toggleCheats();
        break;
      case "KeyM":
        this.mouseOn = !this.mouseOn;
        this.showToast(`Mouse steering ${this.mouseOn ? "on" : "off"}`);
        event.preventDefault();
        break;
      case "BracketLeft":
        this.previousLevel();
        break;
      case "BracketRight":
        this.nextLevel();
        break;
      case "Enter":
        if (this.session.phase === "over") {
          event.preventDefault();
          const won = this.session.lastResult?.won ?? false;
          if (won && this.session.canNavigate(this.session.levelIndex + 1)) this.nextLevel();
          else this.restartLevel();
        }
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    switch (event.code) {
      case "ArrowLeft":
      case "KeyA":
        this.keys.left = false;
        break;
      case "ArrowRight":
      case "KeyD":
        this.keys.right = false;
        break;
      case "ArrowUp":
      case "KeyW":
      case "Space":
      case "ShiftLeft":
      case "ShiftRight":
      case "KeyB":
        this.keys.boost = false;
        break;
      default:
        break;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.mouseOn || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const world = this.toWorld(pointer.x, pointer.y);
    const me = this.session.state?.snakes[PLAYER_SEAT];
    if (!world || !me || !me.alive) return;
    this.aim = Math.atan2(world.y - me.y, world.x - me.x);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.pointerBoost = true;
    this.handlePointerMove(pointer);
  }

  private handlePointerUp(): void {
    this.pointerBoost = false;
  }

  private toWorld(px: number, py: number): { x: number; y: number } | null {
    const { left, top, scale } = this.view;
    const x = (px - left) / scale;
    const y = (py - top) / scale;
    if (x < 0 || y < 0 || x > WORLD_W || y > WORLD_H) return null;
    return { x, y };
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) this.hideDialogs();
    this.hooks.onCheats();
  }

  private hideDialogs(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const compact = width < 460 || height < 440;
    const reserve = compact ? 78 : 112;
    const board = Math.max(
      120,
      Math.min(width - margin * 2 - 16, height - margin * 2 - reserve),
    );
    const left = Math.round((width - board) / 2);
    const top = Math.max(margin, Math.round((height - reserve - board) / 2) + 2);
    this.view = { left, top, scale: board / WORLD_W };

    this.deskTile?.setPosition(0, 0).setSize(width, height);
    this.arenaTile?.setPosition(left, top).setSize(Math.round(board), Math.round(board));

    const x = left - 8;
    const y = top + Math.round(board) + 12;
    const w = Math.round(board) + 16;
    const h = compact ? 40 : 64;
    const pad = 6;
    const inner = w - pad * 2;
    const scoreW = Math.round(inner * 0.52);
    const lengthW = inner - scoreW - 4;
    this.footer = {
      x,
      y,
      w,
      h,
      compact,
      pad,
      scoreX: x + pad,
      scoreY: y + pad,
      scoreW,
      lengthX: x + pad + scoreW + 4,
      lengthY: y + pad,
      lengthW,
      barX: x + pad,
      barY: y + pad + 20,
      barW: inner,
      barH: 8,
      rowY: y + pad + 32,
      cellW: Math.floor((inner - 12) / 4),
    };

    this.captionY = y + h + 6;
    this.toastY = top + 8;

    this.scoreText?.setPosition(this.footer.scoreX + 5, this.footer.scoreY + 8);
    this.lengthText?.setPosition(this.footer.lengthX + 5, this.footer.lengthY + 8);
    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      const text = this.leaderTexts[id];
      if (!text) continue;
      text.setVisible(!compact);
      if (!compact) {
        text.setPosition(
          this.footer.x + pad + id * (this.footer.cellW + 4) + 14,
          this.footer.rowY + 8,
        );
      }
    }
    this.captionText?.setPosition(Math.round(width / 2), this.captionY);
    this.toastText?.setPosition(Math.round(width / 2), this.toastY + 13);

    this.drawFrame();
    this.drawStatic(true);
    this.drawFooter();
    this.drawDynamic();
  }

  /* -------------------------------- rendering -------------------------------- */

  /** Silver OS frame around the arena; the well rim is drawn above the floor. */
  private drawFrame(): void {
    const g = this.frameG;
    if (!g) return;
    g.clear();
    const { left, top, scale } = this.view;
    const board = Math.round(WORLD_W * scale);
    const x = left - 8;
    const y = top - 8;
    const size = board + 16;
    hardShadow(g, x + 3, y + 3, size, size, 3);
    bevelRect(g, x, y, size, size, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
  }

  private drawStatic(force = false): void {
    const state = this.session.state;
    const g = this.staticG;
    if (!state || !g) return;
    const key = `${this.session.levelIndex}|${state.seed}|${state.walls.length}|${this.view.scale.toFixed(4)}`;
    if (!force && key === this.staticKey) return;
    this.staticKey = key;

    const { left, top, scale } = this.view;
    const board = Math.round(WORLD_W * scale);
    g.clear();

    /* Sunken rim: dark above/left, light below/right. */
    bevelRect(g, left, top, board, board, {
      raised: false,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* 2px seams on the 30x30 generator grid; every fifth line is major. */
    for (let i = 1; i < GRID_N; i += 1) {
      const color = i % 5 === 0 ? SEAM_MAJOR : SEAM;
      const sx = Math.round(left + i * GRID_CELL * scale);
      const sy = Math.round(top + i * GRID_CELL * scale);
      pixelRect(g, sx, top + 2, 2, board - 4, color);
      pixelRect(g, left + 2, sy, board - 4, 2, color);
    }

    /* Wall blocks: raised bevels with rivets. */
    for (const r of state.walls) {
      const wx = Math.round(left + r[0] * scale);
      const wy = Math.round(top + r[1] * scale);
      const ww = Math.max(4, Math.round(r[2] * scale));
      const wh = Math.max(4, Math.round(r[3] * scale));
      bevelRect(g, wx, wy, ww, wh, {
        fill: WALL,
        light: WALL_LIGHT,
        dark: WALL_DARK,
        thickness: 2,
      });
      for (let sy = wy + 5; sy < wy + wh - 4; sy += 8) {
        for (let sx = wx + 5; sx < wx + ww - 4; sx += 8) {
          pixelRect(g, sx, sy, 2, 2, WALL_LIGHT);
        }
      }
    }

    /* Dashed danger fence on the collision inset, hot corners. */
    const fx = Math.round(left + WALL_INSET * scale);
    const fy = Math.round(top + WALL_INSET * scale);
    const fw = Math.round((WORLD_W - WALL_INSET * 2) * scale);
    const fh = Math.round((WORLD_H - WALL_INSET * 2) * scale);
    for (let x = 0; x < fw; x += 12) {
      const run = Math.min(6, fw - x);
      pixelRect(g, fx + x, fy, run, 2, FENCE);
      pixelRect(g, fx + x, fy + fh - 2, run, 2, FENCE);
    }
    for (let y = 0; y < fh; y += 12) {
      const run = Math.min(6, fh - y);
      pixelRect(g, fx, fy + y, 2, run, FENCE);
      pixelRect(g, fx + fw - 2, fy + y, 2, run, FENCE);
    }
    for (const [cx, cy] of [
      [fx, fy],
      [fx + fw - 3, fy],
      [fx, fy + fh - 3],
      [fx + fw - 3, fy + fh - 3],
    ] as const) {
      pixelRect(g, cx, cy, 3, 3, FENCE_HOT);
    }
  }

  private drawDynamic(): void {
    const state = this.session.state;
    const g = this.dynamicG;
    if (!state || !g) return;
    const { left, top, scale } = this.view;
    g.clear();

    const foodScale = clamp(Math.round(scale * 2), 1, 3);
    for (const food of state.foods) {
      const x = Math.round(left + food.x * scale);
      const y = Math.round(top + food.y * scale);
      if (food.v === 2) stampSprite(g, ORB_LARGE, ORB_LARGE_PALETTE, x, y, foodScale);
      else stampSprite(g, ORB_SMALL, ORB_SMALL_PALETTE, x, y, foodScale);
    }

    for (const snake of state.snakes) {
      if (!snake.alive) continue;
      const color = snapToPalette(snake.color);
      const light = tone(color, 1.6);
      const dark = tone(color, 0.45);
      const waiting = snake.wait > 0;
      const bodyColor = waiting ? tone(color, 0.55) : color;
      const bodyLight = waiting ? tone(color, 0.85) : light;
      const bodyDark = waiting ? VGA.black : dark;

      const hx = Math.round(left + snake.x * scale);
      const hy = Math.round(top + snake.y * scale);

      if (snake.boost && !waiting) {
        const glow = Math.max(3, Math.round((HEAD_R + 10) * scale));
        const cell = Math.max(2, Math.round(2 * scale));
        ditherEllipse(g, hx, hy, glow, glow, tone(color, 0.6), { cellX: cell, cellY: cell });
      }

      /* Chunky body blocks, tail to head so the head stays on top. */
      const block = Math.max(3, Math.round((HEAD_R * 2 - 2) * scale));
      const stride = Math.max(1, Math.ceil(block / Math.max(0.5, SEG * scale)) - 1);
      for (let i = snake.path.length - 1; i >= 1; i -= stride) {
        const p = snake.path[i];
        if (!p) continue;
        const bx = Math.round(left + p.x * scale - block / 2);
        const by = Math.round(top + p.y * scale - block / 2);
        g.fillStyle(bodyColor, 1);
        g.fillRect(bx, by, block, block);
        g.fillStyle(bodyLight, 1);
        g.fillRect(bx, by, block, 2);
        g.fillStyle(bodyDark, 1);
        g.fillRect(bx, by + block - 2, block, 2);
      }

      /* Distinct head: full bevel, eyes and a nose block facing travel. */
      const hs = Math.max(6, Math.round((HEAD_R * 2 + 2) * scale));
      const hx0 = hx - Math.floor(hs / 2);
      const hy0 = hy - Math.floor(hs / 2);
      bevelRect(g, hx0, hy0, hs, hs, {
        fill: bodyColor,
        light: bodyLight,
        dark: bodyDark,
        thickness: 2,
      });
      const fx = Math.cos(snake.ang);
      const fy = Math.sin(snake.ang);
      const sx = -fy;
      const sy = fx;
      const eye = Math.max(2, Math.round(2 * scale + 1));
      const eyeX = hx + fx * hs * 0.22;
      const eyeY = hy + fy * hs * 0.22;
      const side = hs * 0.24;
      for (const dir of [1, -1]) {
        pixelRect(
          g,
          Math.round(eyeX + sx * side * dir - eye / 2),
          Math.round(eyeY + sy * side * dir - eye / 2),
          eye,
          eye,
          EYE,
        );
      }
      pixelRect(
        g,
        Math.round(hx + fx * (hs / 2 + 1)) - 1,
        Math.round(hy + fy * (hs / 2 + 1)) - 1,
        3,
        3,
        bodyLight,
      );

      /* Player bracket: a square reticle instead of a smooth ring. */
      if (snake.id === PLAYER_SEAT) {
        const r = Math.floor(hs / 2) + 4;
        const len = 6;
        const x0 = hx - r;
        const y0 = hy - r;
        const x1 = hx + r;
        const y1 = hy + r;
        pixelRect(g, x0, y0, len, 2, MARKER);
        pixelRect(g, x0, y0, 2, len, MARKER);
        pixelRect(g, x1 - len, y0, len, 2, MARKER);
        pixelRect(g, x1 - 2, y0, 2, len, MARKER);
        pixelRect(g, x0, y1 - 2, len, 2, MARKER);
        pixelRect(g, x0, y1 - len, 2, len, MARKER);
        pixelRect(g, x1 - len, y1 - 2, len, 2, MARKER);
        pixelRect(g, x1 - 2, y1 - len, 2, len, MARKER);
      }
    }
  }

  private drawFooter(): void {
    const g = this.footerG;
    if (!g) return;
    const f = this.footer;
    g.clear();
    if (f.w <= 0 || f.h <= 0) return;

    hardShadow(g, f.x + 2, f.y + 2, f.w, f.h, 2);
    bevelRect(g, f.x, f.y, f.w, f.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const well = (x: number, y: number, w: number, h: number, fill: number = PAPER): void => {
      wellRect(g, x, y, w, h, fill, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    };

    well(f.scoreX, f.scoreY, f.scoreW, 16);
    well(f.lengthX, f.lengthY, f.lengthW, 16);

    /* Length/target as a segmented progress track; survival shows the tier timer. */
    well(f.barX, f.barY, f.barW, f.barH);
    const segments = Math.max(1, Math.floor((f.barW - 4) / 4));
    const fraction = this.session.survival
      ? this.session.tierProgress
      : clamp(this.session.length / Math.max(1, this.session.target), 0, 1);
    const filled = Math.round(fraction * segments);
    const barColor = fraction >= 1 ? VGA.green : VGA.navy;
    for (let i = 0; i < filled; i += 1) {
      pixelRect(g, f.barX + 2 + i * 4, f.barY + 2, 3, f.barH - 4, barColor);
    }

    if (f.compact) return;

    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      const x = f.x + f.pad + id * (f.cellW + 4);
      const player = id === PLAYER_SEAT;
      well(x, f.rowY, f.cellW, 16, player ? VGA.navy : PAPER);
      const snake = this.session.state?.snakes[id];
      const color = snake ? snapToPalette(snake.color) : VGA.gray;
      pixelRect(g, x + 3, f.rowY + 4, 8, 8, player ? PAPER : INK);
      pixelRect(g, x + 4, f.rowY + 5, 6, 6, color);
    }
  }

  private showToast(message: string): void {
    const text = this.toastText;
    const box = this.toastG;
    if (!text || !box) return;
    this.toastTween?.stop();
    const width = Math.min(
      this.scale.width - 16,
      Math.max(160, message.length * 8 + 28),
    );
    const height = 26;
    const x = Math.round((this.scale.width - width) / 2);
    const y = this.toastY;
    box.clear();
    box.setAlpha(1);
    hardShadow(box, x, y, width, height, 2);
    bevelRect(box, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
    });
    text
      .setText(message)
      .setPosition(Math.round(this.scale.width / 2), y + height / 2)
      .setAlpha(1);
    this.toastTween = this.tweens.add({
      targets: [text, box],
      alpha: 0,
      delay: 1400,
      duration: 400,
      ease: (t: number) => Math.floor(t * 3) / 3,
      onComplete: () => {
        box.clear();
        box.setAlpha(1);
        text.setAlpha(0);
      },
    });
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const survival = session.survival;
    this.shell.setChip("level", survival ? `S${session.tier}` : levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("length", String(session.length));
    this.shell.setChip("target", survival ? "\u221e" : String(session.target));
    this.shell.setChip("rivals", String(session.rivalsAlive));
    this.shell.setChip("best", String(session.bestScore));

    const mod = MODS[session.level.mod];
    this.captionText?.setText(
      survival
        ? `ENDLESS · Tier ${session.tier}${mod ? ` · ${mod.label}` : ""}`
        : `${levelLabel(session.levelIndex)} · ${session.level.name}${mod ? ` · ${mod.label}` : ""}`,
    );

    const f = this.footer;
    this.scoreText?.setText(f.scoreW < 90 ? String(session.score) : `SCORE ${session.score}`);
    this.lengthText?.setText(
      survival
        ? f.lengthW < 90
          ? String(session.length)
          : `LEN ${session.length}`
        : f.lengthW < 90
          ? `${session.length}/${session.target}`
          : `LEN ${session.length}/${session.target}`,
    );

    const snakes = session.state?.snakes ?? [];
    for (let id = 0; id < this.leaderTexts.length; id += 1) {
      const text = this.leaderTexts[id];
      if (!text) continue;
      const snake = snakes[id];
      const name = (snake?.name ?? "---").toUpperCase();
      const value = snake ? segs(snake) : 0;
      const label =
        f.cellW < 72 ? String(value) : f.cellW < 96 ? `${name.slice(0, 3)} ${value}` : `${name} ${value}`;
      text.setText(label);
      text.setAlpha(snake?.alive ? 1 : 0.45);
      text.setColor(hex(id === PLAYER_SEAT ? VGA.white : INK));
    }

    this.drawFooter();
  }

  private handleResult(result: SnakesIoResult): void {
    this.updateHud();
    this.drawDynamic();
    this.resultTimer?.remove(false);
    this.resultTimer = this.time.delayedCall(300, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [];
      if (result.survival) {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      } else if (result.won && this.session.canNavigate(result.level + 1)) {
        actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
      } else {
        actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
      }
      if (!result.survival) actions.push({ label: "Replay", onClick: () => this.restartLevel() });

      const lines = [result.reason];
      if (result.survival) {
        lines.push(`Tier ${result.level} · score ${result.score} · length ${result.length}`);
      } else {
        lines.push(
          `Level ${result.level} · score ${result.score} · length ${result.length}/${result.target}`,
        );
      }
      if (result.cheated) {
        lines.push(
          result.survival
            ? "Cheat run: best score and tier checkpoint were not saved."
            : "Cheat run: best score and level unlocks were not saved.",
        );
      } else if (result.best) lines.push("New best score!");
      if (!result.survival) {
        if (result.campaignComplete) lines.push("Campaign complete! Endless levels 101+ are next.");
        else if (result.level >= CAMPAIGN_LEVELS) lines.push("Endless arena: levels continue past 100.");
      }

      this.shell.showDialog("result", {
        title: result.title,
        body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
        actions,
      });
    });
  }
}
