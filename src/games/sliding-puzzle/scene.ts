/*
 * Phaser view for sliding-puzzle. Rules and campaign state live in
 * logic.ts/session.ts; this file draws the OS 9x window - a dithered teal
 * desktop, silver chrome, beveled ivory keys, a sunken gap well and HUD wells -
 * and turns pointer, keyboard and touch-pad input into slides.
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
import { CAMPAIGN_LEVELS } from "./levels";
import { type Direction } from "./logic";
import { SlidingPuzzleSession, formatTime, type WinResult } from "./session";

const C = cartridge("sliding-puzzle");

/* OS 9x chrome: teal desktop, silver window, navy title, ivory key caps. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: VGA.white,
  ivory: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: VGA.black,
  wellGrid: MIX.deepGray,
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  hint: VGA.yellow,
  hintDeep: VGA.olive,
} as const;

const FRAME = 6;
const TITLE_H = 20;
const BOARD_PAD = 8;
const GAP = 8;
const HUD_H = 34;
const HUD_GAP = 4;
const STATUS_H = 18;
const TILE_GAP = 4;
const MARGIN = 8;

const DESKTOP_KEY = "sliding-puzzle-desktop";

/** 10x10 title icon: four ivory keys and one black gap on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWW",
  "WNNNNNNNNW",
  "WNAANNAANW",
  "WNAANNAANW",
  "WNNNNNNNNW",
  "WNAANNKKNW",
  "WNAANNKKNW",
  "WNNNNNNNNW",
  "WNNNNNNNNW",
  "WWWWWWWWWW",
] as const;

const TITLE_PALETTE: Record<string, number> = {
  W: VGA.white,
  N: COL.title,
  A: COL.ivory,
  K: VGA.black,
};

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

interface TileNode {
  value: number;
  container: Phaser.GameObjects.Container;
  face: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
}

interface Metrics {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  wellX: number;
  wellY: number;
  wellW: number;
  wellH: number;
  hudX: number;
  hudY: number;
  hudW: number;
  hudWellW: number;
  hudCols: number;
  statusX: number;
  statusY: number;
  statusW: number;
  cell: number;
}

function defaultMetrics(): Metrics {
  return {
    winX: 0,
    winY: 0,
    winW: 0,
    winH: 0,
    titleX: 0,
    titleY: 0,
    titleW: 0,
    wellX: 0,
    wellY: 0,
    wellW: 0,
    wellH: 0,
    hudX: 0,
    hudY: 0,
    hudW: 0,
    hudWellW: 0,
    hudCols: 2,
    statusX: 0,
    statusY: 0,
    statusW: 0,
    cell: 0,
  };
}

const HUD_LABELS = ["MOVES", "TIME", "SCORE"] as const;

/** Phaser view for sliding-puzzle; all rules live in logic.ts/session.ts. */
export class SlidingPuzzleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: SlidingPuzzleSession;
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private slotG: Phaser.GameObjects.Graphics | null = null;
  private tilesLayer: Phaser.GameObjects.Container | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly hudLabels: Phaser.GameObjects.Text[] = [];
  private readonly hudValues: Phaser.GameObjects.Text[] = [];
  private readonly tileNodes = new Map<number, TileNode>();
  private metrics: Metrics = defaultMetrics();
  private boardOrigin: BoardOrigin = { left: 0, top: 0, cell: 64 };
  private hintTween: Phaser.Tweens.Tween | null = null;
  private hintValue: number | null = null;

  constructor(shell: GameShell) {
    super("sliding-puzzle");
    this.shell = shell;
    this.session = new SlidingPuzzleSession({
      onWin: (result) => this.handleWin(result),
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
      .setDepth(0);
    this.chrome = this.add.graphics().setDepth(1);
    this.slotG = this.add.graphics().setDepth(2);
    this.tilesLayer = this.add.container(0, 0).setDepth(3);
    this.createTexts();
    this.buildTiles();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.hintTween?.stop();
      this.hintTween = null;
      this.input.keyboard?.removeAllListeners();
    });
  }

  update(): void {
    this.session.tick();
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.tryDirection(direction);
    }
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.tryDirection("up"));
    keyboard?.on("keydown-DOWN", () => this.tryDirection("down"));
    keyboard?.on("keydown-LEFT", () => this.tryDirection("left"));
    keyboard?.on("keydown-RIGHT", () => this.tryDirection("right"));
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
  }

  private tryDirection(direction: Direction): void {
    const value = this.session.moveDirection(direction);
    if (value === null) return;
    this.animateTile(value);
    this.updateTileColors();
    this.updateHud();
  }

  private tryMoveValue(value: number): void {
    const index = this.session.tiles.indexOf(value);
    if (index < 0 || !this.session.move(index)) return;
    this.animateTile(value);
    this.updateTileColors();
    this.updateHud();
  }

  /* ------------------------------- objects ------------------------------- */

  private createTexts(): void {
    this.titleText = this.add
      .text(0, 0, "SLIDE.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(5);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0.5)
      .setDepth(5);

    for (const text of HUD_LABELS) {
      this.hudLabels.push(
        this.add
          .text(0, 0, text, pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setDepth(5),
      );
      this.hudValues.push(
        this.add
          .text(0, 0, "0", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setDepth(5),
      );
    }
  }

  private buildTiles(): void {
    this.tilesLayer?.removeAll(true);
    this.tileNodes.clear();
    this.hintValue = null;
    const size = this.session.size;

    for (let value = 1; value < size * size; value += 1) {
      const face = this.add.graphics();
      const label = this.add
        .text(0, 0, String(value), pixelTextStyle(24, hex(COL.ink), { family: "display" }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.tryMoveValue(value));
      const container = this.add.container(0, 0, [face, label, hit]);
      this.tilesLayer?.add(container);
      this.tileNodes.set(value, { value, container, face, label, hit });
    }
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const size = this.session.size;
    const chromeH = FRAME * 2 + TITLE_H + GAP * 3 + HUD_H + STATUS_H;
    const maxBoardW = width - MARGIN * 2 - FRAME * 2 - BOARD_PAD * 2;
    const maxBoardH = height - MARGIN * 2 - chromeH - BOARD_PAD * 2;
    const boardMax = Math.max(60, Math.min(maxBoardW, maxBoardH, 560));
    const cell = Math.max(18, Math.floor(boardMax / size));
    const board = cell * size;
    const wellSize = board + BOARD_PAD * 2;
    const winW = wellSize + FRAME * 2;
    const winH = chromeH + wellSize;
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.floor((height - winH) / 2);

    const titleX = winX + FRAME;
    const titleY = winY + FRAME;
    const titleW = winW - FRAME * 2;
    const wellX = winX + FRAME;
    const wellY = titleY + TITLE_H + GAP;
    const hudY = wellY + wellSize + GAP;
    const statusY = hudY + HUD_H + GAP;
    const hudCols = wellSize >= 296 ? 3 : 2;

    this.metrics = {
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      wellX,
      wellY,
      wellW: wellSize,
      wellH: wellSize,
      hudX: wellX,
      hudY,
      hudW: wellSize,
      hudWellW: Math.floor((wellSize - (hudCols - 1) * HUD_GAP) / hudCols),
      hudCols,
      statusX: wellX,
      statusY,
      statusW: wellSize,
      cell,
    };
    this.boardOrigin = { left: wellX + BOARD_PAD, top: wellY + BOARD_PAD, cell };

    const tile = Math.max(10, cell - TILE_GAP);
    const labelSize = tile >= 56 ? 32 : tile >= 34 ? 24 : tile >= 22 ? 16 : 12;
    for (const node of this.tileNodes.values()) {
      const center = this.cellCenter(this.session.tiles.indexOf(node.value));
      node.container.setPosition(center.x, center.y);
      node.label.setFontSize(labelSize);
      node.hit.setSize(tile, tile);
      // Shape.setSize does not resize the interactive hit area, so sync it.
      const input = node.hit.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) {
        input.hitArea.setSize(tile, tile);
      }
    }

    this.positionTexts();
    this.updateTileColors();
  }

  private positionTexts(): void {
    const m = this.metrics;
    this.titleText?.setPosition(m.titleX + 18, m.titleY + Math.floor(TITLE_H / 2));
    this.titleMeta
      ?.setPosition(m.titleX + m.titleW - 5, m.titleY + Math.floor(TITLE_H / 2))
      .setVisible(m.titleW >= 170);
    this.statusText?.setPosition(m.statusX + 5, m.statusY + Math.floor(STATUS_H / 2));

    for (let index = 0; index < this.hudLabels.length; index += 1) {
      const label = this.hudLabels[index];
      const value = this.hudValues[index];
      const visible = index < m.hudCols;
      label?.setVisible(visible);
      value?.setVisible(visible);
      if (!visible) continue;
      const well = this.hudWellRect(index);
      label?.setPosition(well.x + 5, well.y + 2);
      value?.setFontSize(16).setPosition(well.x + 5, well.y + 13);
    }
  }

  private hudWellRect(index: number): { x: number; y: number; w: number; h: number } {
    const m = this.metrics;
    return {
      x: m.hudX + index * (m.hudWellW + HUD_GAP),
      y: m.hudY,
      w: m.hudWellW,
      h: HUD_H,
    };
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.boardOrigin;
    const size = this.session.size;
    return {
      x: Math.floor(left + ((index % size) + 0.5) * cell),
      y: Math.floor(top + (Math.floor(index / size) + 0.5) * cell),
    };
  }

  /* ------------------------------- drawing ------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);

    // Silver application window on the teal desktop.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });

    // Navy title bar with a stamped icon and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.chromeDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.chromeLight);
    stampSprite(g, TITLE_ICON, TITLE_PALETTE, m.titleX + 8, m.titleY + Math.floor(TITLE_H / 2), 1);

    // The board is a deep black well inside the silver chrome.
    wellRect(g, m.wellX, m.wellY, m.wellW, m.wellH, COL.well, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    if (this.session.over) {
      pixelRect(g, m.wellX + 2, m.wellY + 2, m.wellW - 4, 2, COL.okLight);
      pixelRect(g, m.wellX + 2, m.wellY + 2, 2, m.wellH - 4, COL.okLight);
      pixelRect(g, m.wellX + 2, m.wellY + m.wellH - 4, m.wellW - 4, 2, COL.ok);
      pixelRect(g, m.wellX + m.wellW - 4, m.wellY + 2, 2, m.wellH - 4, COL.ok);
    }

    // Sunken HUD wells: moves / time / score.
    for (let index = 0; index < m.hudCols; index += 1) {
      const well = this.hudWellRect(index);
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
    }

    // Status line well.
    wellRect(g, m.statusX, m.statusY, m.statusW, STATUS_H, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });
  }

  private updateTileColors(): void {
    const solved = this.session.over;
    for (const [value, node] of this.tileNodes) {
      const index = this.session.tiles.indexOf(value);
      this.drawTile(node, value, index === value - 1, solved);
    }
    this.redrawSlot();
    this.drawChrome();
  }

  private drawTile(node: TileNode, value: number, correct: boolean, solved: boolean): void {
    const { cell } = this.boardOrigin;
    if (cell <= 0) return;
    const s = Math.max(10, Math.round(cell - TILE_GAP));
    const half = Math.floor(s / 2);
    const g = node.face;
    g.clear();

    const hinted = this.hintValue === value;
    let fill: number = COL.ivory;
    let light: number = COL.chromeLight;
    let dark: number = COL.chromeDark;
    let ink: number = COL.ink;
    if (solved) {
      fill = COL.ok;
      light = COL.okLight;
      dark = COL.okDeep;
      ink = COL.titleInk;
    } else if (hinted) {
      fill = COL.hint;
      light = COL.chromeLight;
      dark = COL.hintDeep;
      ink = COL.ink;
    }

    bevelRect(g, -half, -half, s, s, { fill, light, dark, thickness: 2 });
    if (s >= 26) {
      // Inner key-cap line: light on top/left, shade on bottom/right.
      pixelRect(g, -half + 3, -half + 3, s - 6, 1, light);
      pixelRect(g, -half + 3, -half + 3, 1, s - 6, light);
      pixelRect(g, -half + 3, half - 4, s - 6, 1, dark);
      pixelRect(g, half - 4, -half + 3, 1, s - 6, dark);
    }

    if (correct && !solved && s >= 24) {
      const t = Math.max(2, Math.floor(s * 0.035));
      const cx = half - Math.max(7, Math.floor(s * 0.14));
      const cy = half - Math.max(7, Math.floor(s * 0.14));
      const arm = Math.max(3, Math.floor(s * 0.08));
      pixelLine(g, cx - arm * 2, cy - 1, cx - arm, cy + arm - 1, COL.ok, t);
      pixelLine(g, cx - arm, cy + arm - 1, cx + arm * 2, cy - arm * 2, COL.ok, t);
    }

    node.label.setColor(hex(ink));
  }

  private redrawSlot(): void {
    const g = this.slotG;
    if (!g) return;
    g.clear();
    const gap = this.session.tiles.indexOf(0);
    const { cell } = this.boardOrigin;
    if (gap < 0 || cell <= 0) return;
    const center = this.cellCenter(gap);
    const s = Math.max(10, Math.round(cell - TILE_GAP));
    const half = Math.floor(s / 2);
    const solved = this.session.over;
    wellRect(g, center.x - half, center.y - half, s, s, solved ? COL.okDeep : COL.well, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    if (s > 8) {
      ditherFill(
        g,
        center.x - half + 2,
        center.y - half + 2,
        s - 4,
        s - 4,
        solved ? COL.okDeep : COL.well,
        solved ? COL.ok : COL.wellGrid,
        DITHER.check25,
        4,
      );
    }
  }

  private animateTile(value: number): void {
    const node = this.tileNodes.get(value);
    if (!node) return;
    const center = this.cellCenter(this.session.tiles.indexOf(value));
    this.tweens.add({
      targets: node.container,
      x: center.x,
      y: center.y,
      duration: 120,
      ease: (t: number) => Math.floor(t * 4) / 4,
    });
  }

  private refreshPositions(): void {
    for (const [value, node] of this.tileNodes) {
      const center = this.cellCenter(this.session.tiles.indexOf(value));
      node.container.setPosition(center.x, center.y);
    }
  }

  /* --------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("score", String(session.score));
    const best = session.best;
    this.shell.setChip("best", best ? `${best.moves} mv` : "—");
    this.syncHudWells();
  }

  /** Keeps the in-canvas HUD wells and status line in step with the session. */
  private syncHudWells(): void {
    const m = this.metrics;
    if (m.cell <= 0) return;
    const session = this.session;
    const values = [String(session.moves), formatTime(session.timeSec), String(session.score)];
    for (let index = 0; index < this.hudValues.length; index += 1) {
      this.hudValues[index]?.setText(values[index] ?? "");
    }

    const maxChars = Math.max(8, Math.floor((m.statusW - 10) / 7));
    const full = session.over
      ? "SOLVED! PRESS N FOR THE NEXT LEVEL"
      : "ARROWS SLIDE · R RESTART · N NEXT";
    const short = session.over ? "SOLVED! · N NEXT" : "ARROWS · R · N";
    this.statusText
      ?.setText(full.length > maxChars ? short : full)
      .setColor(hex(session.over ? COL.ok : COL.muted));
    this.titleMeta?.setText(
      session.over ? `LV ${session.levelIndex} · SOLVED` : `LV ${session.levelIndex} · ${session.size}x${session.size}`,
    );
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      const title = result.cheated
        ? "Solved with cheat"
        : result.level >= CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : "Level complete";
      const suffix = result.cheated ? " Progress was not saved." : result.best ? " New best!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)} · ` +
          `score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  /* ------------------------------- actions ------------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipe progress and start over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.session.newGame();
    this.rebuild();
  }

  nextLevel(): void {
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

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  solveCheat(): void {
    this.session.solveCheat();
    this.refreshPositions();
    this.updateTileColors();
    this.updateHud();
  }

  shuffleCheat(): void {
    this.session.shuffleCheat();
    this.rebuild();
  }

  resetTimeCheat(): void {
    this.session.resetTime();
    this.updateHud();
  }

  hint(): void {
    const value = this.session.hint();
    if (value === null) return;
    const node = this.tileNodes.get(value);
    if (!node) return;
    this.hintTween?.stop();
    for (const tile of this.tileNodes.values()) tile.container.setAlpha(1);
    this.hintValue = value;
    this.updateTileColors();
    this.hintTween = this.tweens.add({
      targets: node.container,
      alpha: 0.35,
      duration: 160,
      yoyo: true,
      repeat: 3,
      ease: (t: number) => Math.floor(t * 2) / 2,
      onComplete: () => {
        this.hintTween = null;
        this.hintValue = null;
        node.container.setAlpha(1);
        this.updateTileColors();
      },
    });
  }

  private rebuild(): void {
    this.hintTween?.stop();
    this.hintTween = null;
    this.hintValue = null;
    this.buildTiles();
    this.layout();
    this.updateHud();
  }
}
