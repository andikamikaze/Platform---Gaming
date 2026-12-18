/*
 * Phaser view for Odd One Out. Rules, levels and progress live in
 * logic.ts/levels.ts/session.ts; this file draws the OS 9x puzzle window -
 * ivory shape cards on a teal desktop, a segmented timer well and a status
 * bar - and turns pointer, keyboard and touch-pad input into picks.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { colsFor, promptFor, type OddItem } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { OddOneOutSession } from "./session";

const C = cartridge("odd-one-out");

/* OS 9x chrome: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  hint: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  okDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: VGA.red,
  badDeep: MIX.deepMaroon,
  silverLight: MIX.silverLight,
} as const;

const TITLE_H = 22;
const HINT_MS = 1500;
const DESKTOP_KEY = "odd-one-out-desktop";
const TIMER_SEGMENT = 7;
const TIMER_GAP = 3;

/** 12x10 title mark: a 2x2 grid of tiles with one odd cyan tile. */
const TITLE_ICON = [
  "WWWWWWWWWWWW",
  "WNNNNNNNNNNW",
  "WNWWNNWWNNNW",
  "WNWWNNWWNNNW",
  "WNNNNNNNNNNW",
  "WNWWNNWWNNNW",
  "WNWWNNWWCCNW",
  "WNNNNNNNNNNW",
  "WNNNNNNNNNNW",
  "WWWWWWWWWWWW",
] as const;

/** 5x8 question mark stamped into the prompt well. */
const QUESTION = [
  ".###.",
  "#...#",
  "....#",
  "...#.",
  "..#..",
  "..#..",
  ".....",
  "..#..",
] as const;

/** Blends two VGA colours and snaps the result back onto the palette. */
function mixToward(from: number, to: number, amount: number): number {
  const fr = (from >> 16) & 0xff;
  const fg = (from >> 8) & 0xff;
  const fb = from & 0xff;
  const tr = (to >> 16) & 0xff;
  const tg = (to >> 8) & 0xff;
  const tb = to & 0xff;
  const r = Math.round(fr + (tr - fr) * amount);
  const g = Math.round(fg + (tg - fg) * amount);
  const b = Math.round(fb + (tb - fb) * amount);
  return snapToPalette((r << 16) | (g << 8) | b);
}

export interface OddOneOutSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CellNode {
  index: number;
  container: Phaser.GameObjects.Container;
  card: Phaser.GameObjects.Graphics;
  art: Phaser.GameObjects.Graphics;
  num: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
  size: number;
}

interface BoardMetrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  promptX: number;
  promptY: number;
  promptW: number;
  promptH: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  scoreX: number;
  bestX: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
}

/** Phaser view for odd-one-out; rules and progress live in logic.ts/session.ts. */
export class OddOneOutScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: OddOneOutSceneCallbacks;
  private readonly session: OddOneOutSession;

  private cells: CellNode[] = [];
  private cursor = 0;
  private xray = false;
  private hintIndex = -1;
  private hintUntil = 0;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private timerG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private scoreLabel: Phaser.GameObjects.Text | null = null;
  private scoreValue: Phaser.GameObjects.Text | null = null;
  private bestLabel: Phaser.GameObjects.Text | null = null;
  private bestValue: Phaser.GameObjects.Text | null = null;

  private metrics: BoardMetrics | null = null;
  private timerX = 0;
  private timerY = 0;
  private timerWidth = 200;
  private timerHeight = 12;
  private lastHudLabel = "";

  constructor(shell: GameShell, callbacks: OddOneOutSceneCallbacks = {}) {
    super("odd-one-out");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new OddOneOutSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.timerG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "ODD ONE OUT", pixelTextStyle(16, hex(COL.titleInk), { family: "display" }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);
    this.promptText = this.add
      .text(0, 0, "", { ...pixelTextStyle(14, hex(COL.ink), { bold: true }), align: "center" })
      .setOrigin(0.5, 0.5);
    this.timerText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.messageText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, hex(COL.muted), { bold: true }), lineSpacing: -2 })
      .setOrigin(0, 0.5);
    this.scoreLabel = this.add
      .text(0, 0, "SCORE", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0.5);
    this.scoreValue = this.add
      .text(0, 0, "00", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0.5);
    this.bestLabel = this.add
      .text(0, 0, "BEST", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0.5);
    this.bestValue = this.add
      .text(0, 0, "00", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(1, 0.5);

    this.scale.on("resize", this.layout, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.rebuild();
  }

  update(time: number): void {
    const blocked = this.shell.isDialogOpen();
    this.session.pause(blocked);

    if (this.hintIndex >= 0 && time > this.hintUntil) {
      this.hintIndex = -1;
      this.paintCells();
    }

    if (!blocked) {
      // Closing the retry dialog without choosing "Retry" restarts the level.
      if (this.session.phase === "reveal" && this.session.reveal?.dialogShown) {
        this.retryLevel();
        return;
      }
      const event = this.session.tick();
      if (event === "advance") {
        const cleared = this.session.levelIndex - 1;
        this.rebuild();
        if (cleared === CAMPAIGN_LEVELS) this.showCampaignDialog();
      } else if (event === "result") {
        this.showMissDialog();
      } else if (event === "timeout") {
        this.say("Time is up!", COL.bad);
        this.paintCells();
      }
    }

    this.syncTimer();
    this.syncHudTime();
    this.pollPad();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["left", "right", "up", "down", "pick", "hint"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.xray = false;
    this.session.newGame();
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

  /* -------------------------------- cheats ------------------------------- */

  isXray(): boolean {
    return this.xray;
  }

  toggleXray(): void {
    this.xray = !this.xray;
    if (this.xray) this.session.markAssisted();
    this.paintCells();
  }

  isFrozen(): boolean {
    return this.session.frozen;
  }

  freezeCheat(): void {
    this.session.freezeCheat();
    this.syncTimer();
  }

  addTimeCheat(): void {
    this.session.addTimeCheat();
    this.syncTimer();
  }

  autoAnswer(): void {
    if (!this.canPlay()) return;
    this.session.autoCheat();
    this.paintCells();
    this.syncTimer();
    this.updateHud();
    this.say("Auto-answered - assisted.", COL.hint);
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintIndex = this.session.level.oddIndex;
    this.hintUntil = this.time.now + HINT_MS;
    this.say("Hint: the glowing card is odd.", COL.hint);
    this.paintCells();
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    for (const node of this.cells) {
      this.tweens.killTweensOf(node.art);
      node.container.destroy();
    }
    this.cells = [];
    this.cursor = 0;
    this.hintIndex = -1;
    this.hintUntil = 0;

    const level = this.session.level;
    level.items.forEach((_, index) => {
      const card = this.add.graphics();
      const art = this.add.graphics();
      const num = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
        .setOrigin(0, 0);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.choose(index));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.paintCells();
      });
      const container = this.add.container(0, 0, [card, art, num, hit]);
      this.cells.push({ index, container, card, art, num, hit, size: 0 });
    });

    this.promptText?.setText(promptFor(level.attr));
    this.say("Find the odd one!");
    this.layout();
    this.updateHud();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;

    // The shared touch pad floats over the bottom of the stage.
    const padBand = Math.min(200, Math.max(130, height * 0.32));
    const contentBottom = height - padBand;
    const margin = 8;
    const winW = Math.max(220, Math.min(width - margin * 2, 720));
    const availH = Math.max(200, contentBottom - margin * 2);
    const winH = Math.max(200, Math.min(availH, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + Math.max(0, (availH - winH) / 2));

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 8;
    const innerY = titleY + TITLE_H + 8;
    const innerW = winW - 16;
    const innerBottom = winY + winH - 8;

    const statusH = 30;
    const statusY = innerBottom - statusH;
    const timerH = 12;
    const timerY = statusY - 8 - timerH;

    this.promptText?.setWordWrapWidth(Math.max(120, innerW - 44));
    const promptH = Phaser.Math.Clamp(Math.ceil((this.promptText?.height ?? 16) + 12), 28, 44);
    const promptY = innerY;
    const gridTop = promptY + promptH + 8;
    const gridBottom = timerY - 8;

    const count = this.session.level.items.length;
    const cols = colsFor(count);
    const rows = Math.ceil(count / cols);
    const availableWidth = Math.max(120, innerW);
    const availableHeight = Math.max(60, gridBottom - gridTop);
    const gap = Math.round(Phaser.Math.Clamp(Math.min(availableWidth, availableHeight) * 0.03, 6, 14));
    const cell = Math.max(
      44,
      Math.floor(
        Math.min(
          (availableWidth - gap * (cols - 1)) / cols,
          (availableHeight - gap * (rows - 1)) / rows,
          160,
        ),
      ),
    );
    const boardWidth = cols * cell + gap * (cols - 1);
    const boardHeight = rows * cell + gap * (rows - 1);
    const boardLeft = Math.round(winX + (winW - boardWidth) / 2);
    const boardTop = Math.round(gridTop + Math.max(0, (availableHeight - boardHeight) / 2));

    for (const node of this.cells) {
      const col = node.index % cols;
      const row = Math.floor(node.index / cols);
      node.size = cell;
      node.container.setPosition(
        Math.round(boardLeft + col * cell + cell / 2),
        Math.round(boardTop + row * cell + cell / 2),
      );
      // Scale the 10x10 hit rectangle so Phaser's input area follows the cell.
      node.hit.setScale(cell / 10);
      this.paintCell(node);
    }

    const statW = Math.min(84, Math.max(64, Math.floor(innerW * 0.22)));
    const bestX = innerX + innerW - statW;
    const scoreX = bestX - 4 - statW;
    const messageX = innerX + 7;
    const messageW = Math.max(60, scoreX - innerX - 14);

    this.timerX = innerX;
    this.timerY = timerY;
    this.timerWidth = Math.max(80, innerW - 68);
    this.timerHeight = timerH;

    this.titleText?.setPosition(titleX + 22, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.promptText?.setPosition(
      innerX + 20 + Math.floor((innerW - 20) / 2),
      promptY + Math.floor(promptH / 2),
    );
    this.timerText?.setPosition(innerX + this.timerWidth + 8, timerY + Math.floor(timerH / 2));
    this.messageText
      ?.setPosition(messageX, statusY + Math.floor(statusH / 2))
      .setWordWrapWidth(messageW);
    this.scoreLabel?.setPosition(scoreX + 5, statusY + Math.floor(statusH / 2));
    this.scoreValue?.setPosition(scoreX + statW - 5, statusY + Math.floor(statusH / 2));
    this.bestLabel?.setPosition(bestX + 5, statusY + Math.floor(statusH / 2));
    this.bestValue?.setPosition(bestX + statW - 5, statusY + Math.floor(statusH / 2));

    this.metrics = {
      width,
      height,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      promptX: innerX,
      promptY,
      promptW: innerW,
      promptH,
      statusX: innerX,
      statusY,
      statusW: innerW,
      statusH,
      scoreX,
      bestX,
      boardX: boardLeft,
      boardY: boardTop,
      boardW: boardWidth,
      boardH: boardHeight,
    };

    this.paintChrome();
    this.syncTimer();
  }

  private paintChrome(): void {
    const g = this.chrome;
    const m = this.metrics;
    if (!g || !m) return;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    // Navy title bar with the stamped mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      { W: VGA.white, N: COL.title, C: COL.accent },
      m.titleX + 10,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Prompt well with a stamped question mark.
    wellRect(g, m.promptX, m.promptY, m.promptW, m.promptH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    stampSprite(
      g,
      QUESTION,
      { "#": COL.title },
      m.promptX + 14,
      m.promptY + Math.floor(m.promptH / 2),
      1,
    );

    // Sunken playfield tray under the shape cards.
    wellRect(g, m.boardX - 6, m.boardY - 6, m.boardW + 12, m.boardH + 12, COL.silverLight, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Status bar: message cell plus score/best wells, separated by grooves.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, m.scoreX - 3, m.statusY + 3, 2, m.statusH - 6, COL.frameDark);
    pixelRect(g, m.scoreX - 2, m.statusY + 3, 1, m.statusH - 6, COL.frameLight);
    pixelRect(g, m.bestX - 3, m.statusY + 3, 2, m.statusH - 6, COL.frameDark);
    pixelRect(g, m.bestX - 2, m.statusY + 3, 1, m.statusH - 6, COL.frameLight);
  }

  private paintCells(): void {
    for (const node of this.cells) this.paintCell(node);
  }

  private paintCell(node: CellNode): void {
    const item = this.session.level.items[node.index];
    if (!item) return;
    const size = Math.round(node.size);
    if (size <= 0) return;
    const half = Math.floor(size / 2);

    const reveal = this.session.phase === "reveal" ? this.session.reveal : null;
    const isOdd = node.index === this.session.level.oddIndex;
    const hinting = this.hintIndex === node.index && this.time.now <= this.hintUntil;
    const marked = !reveal && (hinting || (this.xray && isOdd));
    const cursor = !reveal && this.cursor === node.index;

    let face: number = COL.paper;
    let light: number = VGA.white;
    let dark: number = MIX.inkMuted;
    let raised = true;
    let artTone: number | undefined;
    let mark: "check" | "cross" | null = null;
    let dim = false;

    if (reveal) {
      if (node.index === reveal.oddIndex) {
        face = COL.ok;
        light = COL.okLight;
        dark = COL.okDeep;
        artTone = VGA.white;
        mark = "check";
      } else if (!reveal.correct && node.index === reveal.picked) {
        face = COL.bad;
        light = COL.badLight;
        dark = COL.badDeep;
        artTone = VGA.white;
        mark = "cross";
      } else {
        face = COL.silverLight;
        raised = false;
        artTone = VGA.gray;
        dim = true;
      }
    }

    const g = node.card;
    g.clear();
    pixelRect(g, -half, -half, size, size, face);
    bevelRect(g, -half, -half, size, size, {
      light,
      dark,
      raised,
      thickness: 2,
    });
    if (!reveal && !dim) {
      // Paper-card hairline inside the raised bevel.
      pixelRect(g, -half + 3, -half + 3, size - 6, 1, COL.silverLight);
      pixelRect(g, -half + 3, -half + 3, 1, size - 6, COL.silverLight);
    }

    // Hotkey badge: a tiny navy key in the corner.
    pixelRect(g, -half + 3, -half + 3, 16, 15, COL.title);
    pixelRect(g, -half + 3, -half + 16, 16, 2, COL.titleDeep);

    if (marked) this.drawMarquee(g, -half, -half, size, size, COL.hint);
    if (cursor) this.drawBrackets(g, -half, -half, size, size, COL.title);
    if (mark) this.drawMark(g, -half, -half, size, mark);

    node.num
      .setText(String(node.index + 1))
      .setColor(hex(VGA.white))
      .setPosition(-half + 6, -half + 1);

    node.art.clear();
    node.art.setPosition(0, 0);
    this.drawShape(node.art, item, 0, 0, size * 0.62, artTone);
  }

  /** Dashed 2px marquee used by hints and X-ray. */
  private drawMarquee(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    const dash = 5;
    const inset = 4;
    const x0 = x + inset;
    const y0 = y + inset;
    const x1 = x + w - inset - t;
    const y1 = y + h - inset - t;
    for (let dx = x0; dx <= x1; dx += dash * 2) {
      const len = Math.min(dash, x1 - dx + t);
      pixelRect(g, dx, y0, len, t, color);
      pixelRect(g, dx, y1, len, t, color);
    }
    for (let dy = y0; dy <= y1; dy += dash * 2) {
      const len = Math.min(dash, y1 - dy + t);
      pixelRect(g, x0, dy, t, len, color);
      pixelRect(g, x1, dy, t, len, color);
    }
  }

  /** Corner brackets around the selected card. */
  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(6, Math.min(12, Math.floor(Math.min(w, h) * 0.26)));
    const x0 = x + 1;
    const y0 = y + 1;
    const x1 = x + w - 1;
    const y1 = y + h - 1;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  /** Small stamped check or cross badge on a revealed card. */
  private drawMark(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    mark: "check" | "cross",
  ): void {
    const badge = 12;
    const bx = x + size - badge - 5;
    const by = y + 5;
    pixelRect(g, bx, by, badge, badge, VGA.white);
    pixelRect(g, bx, by + badge - 1, badge, 1, COL.frameDark);
    pixelRect(g, bx + badge - 1, by, 1, badge, COL.frameDark);
    if (mark === "check") {
      pixelLine(g, bx + 2, by + 6, bx + 5, by + 9, COL.ok, 2);
      pixelLine(g, bx + 5, by + 9, bx + 10, by + 3, COL.ok, 2);
    } else {
      pixelLine(g, bx + 3, by + 3, bx + 9, by + 9, COL.bad, 2);
      pixelLine(g, bx + 9, by + 3, bx + 3, by + 9, COL.bad, 2);
    }
  }

  /* --------------------------------- shapes -------------------------------- */

  /**
   * Draws one puzzle picture from chunky pixel primitives. `span` is the
   * picture's on-screen size before the item's size attribute; the item's
   * mirror and tilt are applied around the centre of the cell.
   */
  private drawShape(
    g: Phaser.GameObjects.Graphics,
    item: OddItem,
    cx: number,
    cy: number,
    span: number,
    tone?: number,
  ): void {
    const scale = Math.max(0.04, (span * item.size) / 100);
    const rad = Phaser.Math.DegToRad(item.rot);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const main = tone ?? snapToPalette(item.color);
    const light = mixToward(main, VGA.white, 0.5);
    const dark = mixToward(main, VGA.black, 0.42);
    const ink = VGA.black;
    const paper = VGA.white;
    const ow = Math.max(1, Math.min(3, Math.round(scale * 4)));

    const at = (x: number, y: number): [number, number] => {
      let dx = x - 50;
      const dy = y - 50;
      if (item.flip) dx = -dx;
      return [
        Math.round(cx + (dx * cos - dy * sin) * scale),
        Math.round(cy + (dx * sin + dy * cos) * scale),
      ];
    };

    const ellipsePoints = (x: number, y: number, rx: number, ry: number): Array<[number, number]> => {
      const points: Array<[number, number]> = [];
      const steps = 24;
      for (let i = 0; i < steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        points.push(at(x + Math.cos(angle) * rx, y + Math.sin(angle) * ry));
      }
      return points;
    };

    const disc = (x: number, y: number, rx: number, ry: number, color: number, outlined = true): void => {
      const [px, py] = at(x, y);
      const sx = Math.max(1, Math.round(rx * scale));
      const sy = Math.max(1, Math.round(ry * scale));
      if (item.rot === 0) {
        if (outlined) pixelEllipseOutline(g, px, py, sx + ow, sy + ow, ink, ow + 1);
        pixelEllipse(g, px, py, sx, sy, color);
        return;
      }
      const points = ellipsePoints(x, y, rx, ry);
      if (outlined) {
        for (let i = 0; i < points.length; i += 1) {
          const a = points[i] ?? [px, py];
          const b = points[(i + 1) % points.length] ?? [px, py];
          pixelLine(g, a[0], a[1], b[0], b[1], ink, ow + 1);
        }
      }
      fillPolygon(g, points, color);
    };

    const poly = (
      points: ReadonlyArray<readonly [number, number]>,
      color: number,
      outlined = true,
    ): void => {
      const mapped = points.map(([x, y]) => at(x, y));
      fillPolygon(g, mapped, color);
      if (!outlined) return;
      for (let i = 0; i < mapped.length; i += 1) {
        const a = mapped[i] ?? [0, 0];
        const b = mapped[(i + 1) % mapped.length] ?? [0, 0];
        pixelLine(g, a[0], a[1], b[0], b[1], ink, ow);
      }
    };

    const stroke = (
      points: ReadonlyArray<readonly [number, number]>,
      color: number,
      width = 4,
      outlined = false,
    ): void => {
      const mapped = points.map(([x, y]) => at(x, y));
      const lw = Math.max(1, Math.round(width * scale));
      if (outlined) {
        for (let i = 0; i + 1 < mapped.length; i += 1) {
          const a = mapped[i] ?? [0, 0];
          const b = mapped[i + 1] ?? [0, 0];
          pixelLine(g, a[0], a[1], b[0], b[1], ink, lw + 2);
        }
      }
      for (let i = 0; i + 1 < mapped.length; i += 1) {
        const a = mapped[i] ?? [0, 0];
        const b = mapped[i + 1] ?? [0, 0];
        pixelLine(g, a[0], a[1], b[0], b[1], color, lw);
      }
    };

    switch (item.shape) {
      case "fish": {
        poly(
          [
            [34, 40],
            [8, 28],
            [16, 50],
            [8, 72],
            [34, 60],
          ],
          main,
        );
        disc(56, 50, 26, 18, main);
        disc(59, 56, 15, 6, light, false);
        poly(
          [
            [46, 40],
            [38, 26],
            [58, 34],
          ],
          main,
        );
        if (!item.detail) {
          disc(70, 44, 4, 4, paper);
          disc(71, 44, 1.5, 1.5, ink, false);
        }
        break;
      }
      case "flower": {
        stroke(
          [
            [50, 44],
            [47, 62],
            [53, 78],
            [50, 92],
          ],
          main,
          5,
          true,
        );
        if (!item.detail) {
          poly(
            [
              [50, 78],
              [64, 66],
              [80, 72],
              [66, 86],
            ],
            light,
          );
          stroke(
            [
              [54, 80],
              [76, 74],
            ],
            dark,
            3,
          );
        }
        const petals: ReadonlyArray<readonly [number, number]> = [
          [50, 20],
          [63, 29],
          [58, 45],
          [42, 45],
          [37, 29],
        ];
        for (const [px, py] of petals) disc(px, py, 10, 10, main, false);
        disc(50, 33, 7, 7, light, false);
        break;
      }
      case "bug": {
        stroke(
          [
            [43, 18],
            [36, 8],
            [30, 10],
          ],
          main,
          4,
          true,
        );
        stroke(
          [
            [57, 18],
            [64, 8],
            [70, 10],
          ],
          main,
          4,
          true,
        );
        disc(50, 26, 10, 10, main);
        disc(50, 58, 22, 26, main);
        stroke(
          [
            [50, 34],
            [50, 84],
          ],
          dark,
          3,
        );
        disc(41, 50, 4.5, 4.5, light, false);
        disc(44, 68, 3.5, 3.5, light, false);
        if (!item.detail) {
          disc(60, 60, 5.5, 5.5, light, false);
          disc(58, 43, 3.5, 3.5, light, false);
        }
        for (const ly of [46, 60, 72]) {
          stroke(
            [
              [28, ly],
              [16, ly - 4],
            ],
            main,
            3,
          );
          stroke(
            [
              [72, ly],
              [84, ly - 4],
            ],
            main,
            3,
          );
        }
        break;
      }
      case "star": {
        const points: Array<[number, number]> = [];
        for (let i = 0; i < 10; i += 1) {
          const radius = i % 2 === 0 ? 30 : 13;
          const angle = Phaser.Math.DegToRad(-90 + 16 + i * 36);
          points.push([50 + Math.cos(angle) * radius, 50 + Math.sin(angle) * radius]);
        }
        poly(points, main);
        disc(50, 50, 7, 7, light, false);
        if (!item.detail) {
          stroke(
            [
              [84, 24],
              [92, 16],
            ],
            light,
            4,
          );
          stroke(
            [
              [76, 10],
              [82, 4],
            ],
            light,
            3,
          );
        }
        break;
      }
      case "rocket": {
        poly(
          [
            [50, 6],
            [61, 28],
            [63, 56],
            [57, 74],
            [43, 74],
            [37, 56],
            [39, 28],
          ],
          main,
        );
        poly(
          [
            [39, 54],
            [22, 74],
            [39, 68],
          ],
          main,
        );
        poly(
          [
            [61, 54],
            [78, 74],
            [61, 68],
          ],
          main,
        );
        poly(
          [
            [44, 74],
            [38, 92],
            [48, 80],
          ],
          light,
          false,
        );
        poly(
          [
            [56, 74],
            [60, 86],
            [52, 79],
          ],
          dark,
          false,
        );
        poly(
          [
            [44, 26],
            [44, 62],
            [47, 62],
            [47, 26],
          ],
          light,
          false,
        );
        if (!item.detail) {
          disc(50, 40, 7, 7, paper);
          disc(50, 40, 3, 3, dark, false);
        }
        break;
      }
    }
  }

  /* --------------------------------- timer --------------------------------- */

  private syncTimer(): void {
    const reveal = this.session.phase === "reveal" ? this.session.reveal : null;
    const fraction = reveal ? reveal.fraction : this.session.timeFraction;
    const low = !this.session.frozen && !reveal && this.session.remainingMs <= 5000;
    const color = this.session.frozen
      ? COL.muted
      : reveal
        ? reveal.correct
          ? COL.ok
          : COL.bad
        : low
          ? COL.hint
          : COL.title;

    this.drawTimer(fraction, color);
    this.timerText?.setText(
      this.session.frozen
        ? "FZ"
        : reveal
          ? reveal.correct
            ? "OK"
            : "X"
          : `${this.session.timeLeftSec}s`,
    );
  }

  private drawTimer(fraction: number, color: number): void {
    const g = this.timerG;
    if (!g) return;
    const x = this.timerX;
    const y = this.timerY;
    const w = this.timerWidth;
    const h = this.timerHeight;
    if (w <= 0 || h <= 0) return;

    g.clear();
    wellRect(g, x, y, w, h, COL.paper, { light: VGA.white, dark: MIX.inkMuted, thickness: 1 });
    const inner = w - 4;
    const filled = Math.max(0, Math.min(inner, Math.round(inner * fraction)));
    for (let offset = 0; offset < filled; offset += TIMER_SEGMENT + TIMER_GAP) {
      const seg = Math.min(TIMER_SEGMENT, filled - offset);
      if (seg <= 0) break;
      pixelRect(g, x + 2 + offset, y + 2, seg, h - 4, color);
      if (h >= 6) pixelRect(g, x + 2 + offset, y + 2, seg, 1, mixToward(color, VGA.white, 0.5));
    }
  }

  private syncHudTime(): void {
    const label = this.session.frozen ? "FZ" : `${this.session.timeLeftSec}s`;
    if (label === this.lastHudLabel) return;
    this.lastHudLabel = label;
    this.shell.setChip("time", label);
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.bestLevel));
    const time = session.frozen ? "FZ" : `${session.timeLeftSec}s`;
    this.lastHudLabel = time;
    this.shell.setChip("time", time);

    this.titleMeta?.setText(`LV ${levelLabel(session.levelIndex)}`);
    this.scoreValue?.setText(String(session.score).padStart(2, "0"));
    this.bestValue?.setText(String(session.bestLevel).padStart(2, "0"));
  }

  private say(text: string, tone: number = COL.muted): void {
    this.messageText?.setText(text).setColor(hex(tone));
  }

  private showMissDialog(): void {
    const reveal = this.session.reveal;
    const answer = (reveal?.oddIndex ?? 0) + 1;
    const assisted = this.session.cheated || this.xray ? " Assisted round." : "";
    this.shell.showDialog("result", {
      title: reveal && reveal.picked < 0 ? "Time's up" : "Not that one",
      body: `The odd picture was number ${answer}. Try level ${this.session.levelIndex} again.${assisted}`,
      actions: [{ label: "Retry level", variant: "primary", onClick: () => this.retryLevel() }],
    });
  }

  private showCampaignDialog(): void {
    this.shell.showDialog("result", {
      title: "Campaign complete!",
      body: "All 100 handcrafted levels cleared. Endless generated rounds continue from level 101.",
      actions: [
        { label: "Keep playing", variant: "primary" },
        {
          label: "Replay level 100",
          onClick: () => {
            this.session.start(CAMPAIGN_LEVELS);
            this.rebuild();
          },
        },
      ],
    });
  }

  private retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.retry();
    this.rebuild();
  }

  /* -------------------------------- input -------------------------------- */

  private canPlay(): boolean {
    return this.session.phase === "playing" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private choose(index: number): void {
    if (!this.canPlay()) return;
    const result = this.session.pick(index);
    if (result === "ignored") return;
    this.cursor = index;
    this.paintCells();
    this.syncTimer();
    this.updateHud();
    if (result === "correct") {
      this.say(
        this.session.levelIndex === CAMPAIGN_LEVELS ? "Level 100 cleared!" : "Yes! Great spot.",
        COL.ok,
      );
      this.popCell(index, "ok");
    } else {
      this.say("Not that one.", COL.bad);
      this.popCell(index, "bad");
    }
  }

  /** Stepped pop (right) or shake (wrong): discrete frames, no easing curve. */
  private popCell(index: number, tone: "ok" | "bad"): void {
    const node = this.cells[index];
    if (!node) return;
    const art = node.art;
    if (tone === "ok") {
      art.setScale(1.25);
      this.tweens.add({
        targets: art,
        scaleX: 1,
        scaleY: 1,
        duration: 220,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    } else {
      art.setX(5);
      this.tweens.add({
        targets: art,
        x: 0,
        duration: 180,
        ease: (t: number) => Math.floor(t * 4) / 4,
      });
    }
  }

  private moveCursor(dir: "left" | "right" | "up" | "down"): void {
    const count = this.session.level.items.length;
    const cols = colsFor(count);
    let next = this.cursor;
    if (dir === "left") next = next % cols === 0 ? next + (cols - 1) : next - 1;
    else if (dir === "right") next = next % cols === cols - 1 ? next - (cols - 1) : next + 1;
    else if (dir === "up") next = (next - cols + count) % count;
    else next = (next + cols) % count;
    this.cursor = Math.max(0, Math.min(count - 1, next));
    this.paintCells();
  }

  private pollPad(): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      pick: this.shell.consumePress(0, "pick"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.canPlay()) return;
    if (pressed.left) this.moveCursor("left");
    if (pressed.right) this.moveCursor("right");
    if (pressed.up) this.moveCursor("up");
    if (pressed.down) this.moveCursor("down");
    if (pressed.pick) this.choose(this.cursor);
    if (pressed.hint) this.hint();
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
    if (this.shell.isDialogOpen()) return;

    if (event.code === "Enter" || event.code === "Space") {
      if (this.canPlay()) {
        event.preventDefault();
        this.choose(this.cursor);
      }
      return;
    }
    if (!this.canPlay()) return;

    if (/^[1-6]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      if (index < this.cells.length) this.choose(index);
      event.preventDefault();
      return;
    }

    const dirs: Record<string, "left" | "right" | "up" | "down"> = {
      ArrowLeft: "left",
      a: "left",
      ArrowRight: "right",
      d: "right",
      ArrowUp: "up",
      w: "up",
      ArrowDown: "down",
      s: "down",
    };
    const dir = dirs[event.code] ?? dirs[event.key.toLowerCase()];
    if (dir) {
      this.moveCursor(dir);
      event.preventDefault();
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }
}
