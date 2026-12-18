/*
 * Phaser view for Alphabet Match. All rules live in logic.ts/session.ts; this
 * file draws the OS 9x card table - a silver application window, a sunken felt
 * board, ivory letter/picture cards and score wells - and turns pointer,
 * keyboard and touch-pad input into picks.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PICTURE_ART, PICTURE_VIEWBOX } from "./art";
import { CAMPAIGN_LEVELS, type Letter, labelForWord, letterForWord, wordFor } from "./logic";
import { AlphabetMatchSession, type PickOutcome } from "./session";

const C = cartridge("alphabet-match");

/* OS 9x chrome: teal dithered desktop, silver window, navy title bar. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;

/* Board tray: deep teal felt so ivory cards pop and navy matches stay distinct. */
const FELT = MIX.deepTeal;
const FELT_DEEP = VGA.black;
const FELT_LIGHT = VGA.teal;

/* Card faces: dithered ivory back, navy/lime when a pair lands. */
const CARD_FACE = VGA.white;
const CARD_DITHER = MIX.silverLight;
const MATCH_FACE = VGA.navy;
const MATCH_LIGHT = VGA.blue;
const MATCH_DARK = MIX.deepNavy;
const MATCH_INK = VGA.lime;
const SELECT_INK = VGA.white;
const HINT = C.reward;
const MISS_FACE = VGA.maroon;
const MISS_LIGHT = C.danger;
const MISS_DARK = MIX.deepMaroon;
const CURSOR = VGA.navy;
const CURSOR_ON_DARK = VGA.yellow;

const TITLE_H = 22;
const TEXTURE_PREFIX = "alphabet-match-picture-";
const DESKTOP_KEY = "alphabet-match-desktop";
const CARD_KEY = "alphabet-match-card-back";
const HINT_MS = 1800;
const PULSE_MS = 500;
const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "hint"] as const;
const WELL_LABELS = ["SCORE", "MISSES", "PAIRS"] as const;

/** Chunky 5x6 "A" stamped into the title bar. */
const TITLE_MARK = [".AAA.", "A...A", "A...A", "AAAAA", "A...A", "A...A"] as const;

export interface AlphabetMatchSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface TileNode {
  kind: "letter" | "picture";
  index: number;
  letter: Letter;
  word: string;
  container: Phaser.GameObjects.Container;
  /** Dithered card back; hidden when the face is painted solid. */
  face: Phaser.GameObjects.TileSprite;
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Image | null;
  title: Phaser.GameObjects.Text;
  sub: Phaser.GameObjects.Text | null;
  hit: Phaser.GameObjects.Rectangle;
  width: number;
  height: number;
  baseX: number;
  baseY: number;
  locked: boolean;
}

interface WellNode {
  label: Phaser.GameObjects.Text;
  value: Phaser.GameObjects.Text;
}

interface BoardMetrics {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  wellsY: number;
  wellsH: number;
  left: number;
  top: number;
  columnWidth: number;
  columnGap: number;
  rowGap: number;
  tileHeight: number;
}

interface Cursor {
  col: 0 | 1;
  row: number;
}

function svgDataUrl(body: string): string {
  // Stroked white so each card can tint the icon (ink, navy or lime).
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PICTURE_VIEWBOX}" width="192" height="192" ` +
    `fill="none" stroke="${hex(VGA.white)}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">` +
    `${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Phaser view for Alphabet Match; rules and campaign state live elsewhere. */
export class AlphabetMatchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: AlphabetMatchSceneCallbacks;
  private readonly session: AlphabetMatchSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly wellNodes: WellNode[] = [];
  private readonly tileNodes: TileNode[] = [];

  private cursor: Cursor = { col: 0, row: 0 };
  private hintPair: { letter: Letter; word: string } | null = null;
  private hintToken = 0;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private pulse: { kind: "match" | "miss"; letter: Letter; word: string } | null = null;
  private pulseTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: AlphabetMatchSceneCallbacks = {}) {
    super("alphabet-match");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new AlphabetMatchSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    // Dithered ivory card back, tiled onto every unmatched tile.
    patternTexture(this, CARD_KEY, CARD_FACE, CARD_DITHER, DITHER.check25, 2);
    this.ensurePictureTextures();

    this.titleText = this.add
      .text(0, 0, "ALPHABET MATCH", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(TITLE_INK), { bold: true }))
      .setOrigin(1, 0.5);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK_MUTED), { bold: true }))
      .setOrigin(0, 0.5);

    for (const label of WELL_LABELS) {
      this.wellNodes.push({
        label: this.add.text(0, 0, label, pixelTextStyle(12, hex(INK_MUTED), { bold: true })),
        value: this.add.text(0, 0, "0", pixelTextStyle(16, hex(TITLE), { family: "display", bold: true })),
      });
    }

    this.buildBoard(true);
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.cancelHint();
      this.cancelPulse();
      this.cancelResult();
    });

    this.updateHud();
    if (this.session.consumeHelpPrompt()) this.callbacks.onHelp?.();
  }

  update(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      ok: this.shell.consumePress(0, "ok"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;

    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.ok) this.activateCursor();
    if (pressed.hint) this.hint();
  }

  /* ------------------------------ public actions ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of PAD_CONTROLS) this.shell.consumePress(0, control);
    this.scene.resume();
    this.syncTiles();
    this.updateHud();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.restart();
    this.buildBoard(true);
    this.updateHud();
  }

  startLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.start(index);
    this.buildBoard(true);
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.buildBoard(true);
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
    this.buildBoard(true);
    this.updateHud();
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

  hint(): void {
    if (this.isFrozen()) return;
    const target = this.session.hintTarget();
    if (!target) return;
    this.cancelHint();
    this.hintPair = target;
    const token = this.hintToken;
    this.syncTiles();
    this.updateStatus(`Hint: ${target.letter} \u2192 ${labelForWord(target.word)}`);
    this.hintTimer = this.time.delayedCall(HINT_MS, () => {
      this.hintTimer = null;
      if (token !== this.hintToken) return;
      this.hintPair = null;
      this.syncTiles();
      this.updateStatus();
    });
  }

  isRevealOn(): boolean {
    return this.session.reveal;
  }

  toggleReveal(): boolean {
    const on = this.session.toggleReveal();
    this.syncTiles();
    return on;
  }

  cheatPair(): void {
    this.handleOutcome(this.session.cheatPair());
  }

  cheatClear(): void {
    this.handleOutcome(this.session.cheatClear());
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private handleResize(): void {
    this.buildBoard(false);
  }

  /* -------------------------------- rendering -------------------------------- */

  private measure(rows: number): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(8, Math.min(16, Math.round(width * 0.02)));
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const availH = Math.max(220, height - padBand - margin * 2);
    const winW = Math.max(220, Math.min(width - margin * 2, 760));
    const winH = Math.min(availH, 620);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const pad = winW < 360 ? 5 : 8;
    const innerX = winX + pad;
    const innerY = winY + TITLE_H + pad;
    const innerW = winW - pad * 2;
    const innerH = winH - TITLE_H - pad * 2;

    const compact = winH < 440;
    const statusH = compact ? 16 : 18;
    const wellsH = compact ? 28 : 34;
    const gap = compact ? 4 : 6;

    const statusX = innerX;
    const statusY = innerY;
    const statusW = innerW;
    const wellsY = innerY + innerH - wellsH;
    const boardX = innerX;
    const boardY = innerY + statusH + gap;
    const boardW = innerW;
    const boardH = Math.max(48, wellsY - gap - boardY);

    const boardPad = compact ? 4 : 6;
    const boardInnerX = boardX + boardPad;
    const boardInnerY = boardY + boardPad;
    const boardInnerW = boardW - boardPad * 2;
    const boardInnerH = boardH - boardPad * 2;

    const safeRows = Math.max(1, rows);
    const rowGap = rows > 8 ? 3 : 5;
    const tileHeight = Math.max(
      12,
      Math.min(58, Math.floor((boardInnerH - rowGap * (safeRows - 1)) / safeRows)),
    );
    const contentH = safeRows * tileHeight + rowGap * (safeRows - 1);
    const top = boardInnerY + Math.max(0, Math.floor((boardInnerH - contentH) / 2));
    const columnGap = Math.max(8, Math.min(16, Math.floor(boardInnerW * 0.03)));
    const columnWidth = Math.floor((boardInnerW - columnGap) / 2);
    const left = boardInnerX + Math.floor((boardInnerW - (columnWidth * 2 + columnGap)) / 2);

    return {
      winX,
      winY,
      winW,
      winH,
      titleX: winX + 3,
      titleY: winY + 3,
      titleW: winW - 6,
      boardX,
      boardY,
      boardW,
      boardH,
      statusX,
      statusY,
      statusW,
      statusH,
      wellsY,
      wellsH,
      left,
      top,
      columnWidth,
      columnGap,
      rowGap,
      tileHeight,
    };
  }

  private buildBoard(resetCursor: boolean): void {
    this.clearTiles();
    this.cancelPulse();
    this.cancelHint();

    const rows = this.session.letters.length;
    if (resetCursor) this.cursor = { col: 0, row: 0 };
    this.cursor = { col: this.cursor.col, row: Math.max(0, Math.min(this.cursor.row, rows - 1)) };

    const metrics = this.measure(rows);
    this.drawChrome(metrics);
    this.layoutChromeTexts(metrics);

    const leftX = metrics.left + Math.floor(metrics.columnWidth / 2);
    const rightX =
      metrics.left + metrics.columnWidth + metrics.columnGap + Math.floor(metrics.columnWidth / 2);

    this.session.letters.forEach((letter, row) => {
      const y = metrics.top + row * (metrics.tileHeight + metrics.rowGap) + Math.floor(metrics.tileHeight / 2);
      this.tileNodes.push(
        this.createLetterTile(row, letter, leftX, y, metrics.columnWidth, metrics.tileHeight),
      );
    });

    this.session.order.forEach((word, row) => {
      const y = metrics.top + row * (metrics.tileHeight + metrics.rowGap) + Math.floor(metrics.tileHeight / 2);
      const node = this.createPictureTile(row, word, rightX, y, metrics.columnWidth, metrics.tileHeight);
      if (node) this.tileNodes.push(node);
    });

    this.syncTiles();
    this.updateStatus();
  }

  private drawChrome(m: BoardMetrics): void {
    const g = this.chrome;
    if (!g) return;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with the stamped mark.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, INK);
    stampSprite(g, TITLE_MARK, { A: TITLE_INK }, m.titleX + 10, m.titleY + Math.floor(TITLE_H / 2), 1);

    // Sunken felt board tray.
    bevelRect(g, m.boardX, m.boardY, m.boardW, m.boardH, {
      raised: false,
      fill: FELT,
      light: FELT_LIGHT,
      dark: FELT_DEEP,
      thickness: 2,
    });

    // Status strip and the three HUD cells.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const wellGap = 4;
    const wellW = Math.floor((m.statusW - wellGap * 2) / 3);
    for (let index = 0; index < WELL_LABELS.length; index += 1) {
      wellRect(g, m.statusX + index * (wellW + wellGap), m.wellsY, wellW, m.wellsH, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private layoutChromeTexts(m: BoardMetrics): void {
    this.titleText?.setPosition(m.titleX + 20, m.titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(m.titleX + m.titleW - 6, m.titleY + Math.floor(TITLE_H / 2));
    this.statusText?.setPosition(m.statusX + 5, m.statusY + Math.floor(m.statusH / 2));

    const wellGap = 4;
    const wellW = Math.floor((m.statusW - wellGap * 2) / 3);
    const valueSize: PixelTextSize = m.wellsH >= 32 ? 16 : 12;
    this.wellNodes.forEach((node, index) => {
      const x = m.statusX + index * (wellW + wellGap);
      node.label.setPosition(x + 5, m.wellsY + 2);
      node.value.setFontSize(valueSize).setPosition(x + 5, m.wellsY + (valueSize === 16 ? 15 : 14));
    });
  }

  private clearTiles(): void {
    for (const node of this.tileNodes) {
      this.tweens.killTweensOf(node.container);
      node.container.destroy();
    }
    this.tileNodes.length = 0;
  }

  private createLetterTile(
    index: number,
    letter: Letter,
    x: number,
    y: number,
    width: number,
    height: number,
  ): TileNode {
    const container = this.add.container(x, y);
    const face = this.add.tileSprite(0, 0, width, height, CARD_KEY).setOrigin(0.5);
    const bg = this.add.graphics();
    const title = this.add
      .text(0, 0, letter, pixelTextStyle(24, hex(INK), { family: "display", bold: true }))
      .setOrigin(0.5);
    const sub = this.add.text(0, 0, "", pixelTextStyle(12, hex(MATCH_INK))).setOrigin(0.5);
    const hit = this.add
      .rectangle(0, 0, width, height, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => {
      if (this.isFrozen()) return;
      this.focusTile(0, index);
      this.handleOutcome(this.session.pickLetter(letter));
    });
    hit.on("pointerover", () => this.focusTile(0, index));
    container.add([face, bg, title, sub, hit]);

    const node: TileNode = {
      kind: "letter",
      index,
      letter,
      word: wordFor(letter),
      container,
      face,
      bg,
      icon: null,
      title,
      sub,
      hit,
      width,
      height,
      baseX: x,
      baseY: y,
      locked: false,
    };
    this.styleTile(node);
    return node;
  }

  private createPictureTile(
    index: number,
    word: string,
    x: number,
    y: number,
    width: number,
    height: number,
  ): TileNode | null {
    const letter = letterForWord(word);
    if (!letter) return null;

    const container = this.add.container(x, y);
    const face = this.add.tileSprite(0, 0, width, height, CARD_KEY).setOrigin(0.5);
    const bg = this.add.graphics();
    const key = TEXTURE_PREFIX + word;
    const hasTexture = this.textures.exists(key);
    const icon = this.add.image(0, 0, hasTexture ? key : "__WHITE").setVisible(hasTexture);
    const title = this.add
      .text(0, 0, labelForWord(word), pixelTextStyle(12, hex(INK_MUTED)))
      .setOrigin(0, 0.5);
    const hit = this.add
      .rectangle(0, 0, width, height, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => {
      if (this.isFrozen()) return;
      this.focusTile(1, index);
      this.handleOutcome(this.session.pickPicture(word));
    });
    hit.on("pointerover", () => this.focusTile(1, index));
    container.add([face, bg, icon, title, hit]);

    const node: TileNode = {
      kind: "picture",
      index,
      letter,
      word,
      container,
      face,
      bg,
      icon,
      title,
      sub: null,
      hit,
      width,
      height,
      baseX: x,
      baseY: y,
      locked: false,
    };
    this.styleTile(node);
    return node;
  }

  private styleTile(node: TileNode): void {
    const { width, height } = node;
    const pad = Math.max(4, Math.min(10, Math.floor(height * 0.2)));

    if (node.kind === "letter") {
      const big: PixelTextSize =
        height >= 44 ? 32 : height >= 30 ? 24 : height >= 20 ? 16 : height >= 16 ? 14 : 12;
      node.title.setFontSize(big);
      node.sub?.setFontSize(12);
    } else if (node.icon) {
      const iconSize = Math.max(10, Math.min(32, Math.floor(height * 0.62)));
      const left = -Math.floor(width / 2);
      node.icon
        .setDisplaySize(iconSize, iconSize)
        .setPosition(left + pad + Math.floor(iconSize / 2), 0);
      node.title.setFontSize(12).setPosition(left + pad + iconSize + 8, 0);
    }
    node.hit.setSize(width, height);
  }

  private syncTiles(): void {
    for (const node of this.tileNodes) {
      this.drawTileBg(node);
      this.syncTileContent(node);
      this.syncTileHit(node);
    }
  }

  private drawTileBg(node: TileNode): void {
    const w = Math.round(node.width);
    const h = Math.round(node.height);
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);

    const matched = this.session.isMatched(node.word);
    const selected = node.kind === "letter" && node.letter === this.session.selected;
    const miss = this.pulse?.kind === "miss" && this.pulse.word === node.word;
    const hint =
      this.hintPair !== null &&
      (this.hintPair.letter === node.letter || this.hintPair.word === node.word);
    const cursor = this.cursor.col === (node.kind === "letter" ? 0 : 1) && this.cursor.row === node.index;
    const filled = matched || selected || miss;

    node.face.setVisible(!filled);

    const g = node.bg;
    g.clear();

    if (matched) {
      bevelRect(g, x, y, w, h, {
        fill: MATCH_FACE,
        light: MATCH_LIGHT,
        dark: MATCH_DARK,
        thickness: 2,
      });
    } else if (selected) {
      bevelRect(g, x, y, w, h, {
        fill: MATCH_FACE,
        light: MATCH_LIGHT,
        dark: MATCH_DARK,
        thickness: 2,
        raised: false,
      });
    } else if (miss) {
      bevelRect(g, x, y, w, h, {
        fill: MISS_FACE,
        light: MISS_LIGHT,
        dark: MISS_DARK,
        thickness: 2,
        raised: false,
      });
    } else {
      // Ivory dithered back shows through; only the bevel edges are painted.
      bevelRect(g, x, y, w, h, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    }

    if (hint) {
      const t = 2;
      pixelRect(g, x + 1, y + 1, w - 2, t, HINT);
      pixelRect(g, x + 1, y + h - 1 - t, w - 2, t, HINT);
      pixelRect(g, x + 1, y + 1, t, h - 2, HINT);
      pixelRect(g, x + w - 1 - t, y + 1, t, h - 2, HINT);
    }

    if (cursor) {
      const color = filled ? CURSOR_ON_DARK : CURSOR;
      const t = 2;
      const len = Math.max(5, Math.min(10, Math.floor(Math.min(w, h) * 0.2)));
      const x0 = x + 2;
      const y0 = y + 2;
      const x1 = x + w - 2;
      const y1 = y + h - 2;
      pixelRect(g, x0, y0, len, t, color);
      pixelRect(g, x0, y0, t, len, color);
      pixelRect(g, x1 - len, y0, len, t, color);
      pixelRect(g, x1 - t, y0, t, len, color);
      pixelRect(g, x0, y1 - t, len, t, color);
      pixelRect(g, x0, y1 - len, t, len, color);
      pixelRect(g, x1 - len, y1 - t, len, t, color);
      pixelRect(g, x1 - t, y1 - len, t, len, color);
    }
  }

  private syncTileContent(node: TileNode): void {
    const matched = this.session.isMatched(node.word);
    const selected = node.kind === "letter" && node.letter === this.session.selected;
    const miss = this.pulse?.kind === "miss" && this.pulse.word === node.word;
    const onDark = matched || selected || miss;

    if (node.kind === "letter") {
      node.title.setColor(hex(matched ? MATCH_INK : onDark ? SELECT_INK : INK));
      const sub = node.sub;
      if (!sub) return;
      const showSub = matched && node.height >= 34;
      sub
        .setText(showSub ? labelForWord(node.word) : "")
        .setVisible(showSub)
        .setY(8);
      node.title.setY(showSub ? -6 : 0);
      return;
    }

    const reveal = this.session.reveal;
    node.title.setColor(
      hex(matched ? MATCH_INK : miss ? SELECT_INK : reveal ? TITLE : INK_MUTED),
    );
    node.icon?.setTint(matched ? MATCH_INK : miss ? SELECT_INK : reveal ? TITLE : INK);
  }

  private syncTileHit(node: TileNode): void {
    const locked = this.session.isMatched(node.word);
    if (locked === node.locked) return;
    node.locked = locked;
    if (locked) node.hit.disableInteractive();
    else node.hit.setInteractive({ useHandCursor: true });
  }

  private updateStatus(override?: string): void {
    if (!this.statusText) return;
    const selected = this.session.selected;
    const pulse = this.pulse;
    let label: string;
    let color: number;
    if (override) {
      label = override;
      color = VGA.olive;
    } else if (pulse?.kind === "match") {
      label = `Matched! ${pulse.letter} - ${labelForWord(pulse.word)}`;
      color = VGA.green;
    } else if (pulse?.kind === "miss") {
      label = `\u201C${pulse.letter}\u201D does not match ${labelForWord(pulse.word)} - try again`;
      color = VGA.maroon;
    } else if (selected) {
      label = `Find the picture for \u201C${selected}\u201D`;
      color = TITLE;
    } else {
      label = "Pick a letter";
      color = INK_MUTED;
    }
    this.statusText.setText(label).setColor(hex(color));
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip("misses", String(this.session.misses));
    this.shell.setChip("best", String(this.session.bestScore));

    this.titleMeta?.setText(`LEVEL ${this.session.levelLabel}`);
    const values = [
      String(this.session.score),
      String(this.session.misses),
      `${this.session.matchedCount}/${this.session.totalPairs}`,
    ];
    this.wellNodes.forEach((node, index) => node.value.setText(values[index] ?? ""));
  }

  /* --------------------------------- effects --------------------------------- */

  private handleOutcome(outcome: PickOutcome): void {
    switch (outcome.kind) {
      case "ignored":
        return;
      case "selected":
      case "deselected":
        this.cancelHint();
        this.syncTiles();
        this.updateStatus();
        return;
      case "match":
        this.cancelHint();
        this.flashPulse("match", outcome.letter, outcome.word);
        this.syncTiles();
        this.updateStatus();
        this.updateHud();
        return;
      case "miss":
        this.cancelHint();
        this.flashPulse("miss", outcome.letter, outcome.word);
        this.syncTiles();
        this.updateStatus();
        this.updateHud();
        return;
      case "advanced":
        this.updateHud();
        this.buildBoard(true);
        if (outcome.cleared === CAMPAIGN_LEVELS) this.showCampaignComplete();
        return;
    }
  }

  private flashPulse(kind: "match" | "miss", letter: Letter, word: string): void {
    this.cancelPulse();
    this.pulse = { kind, letter, word };
    const targets = this.tileNodes.filter(
      (node) => node.word === word || (node.kind === "letter" && node.letter === letter),
    );
    for (const node of targets) {
      if (kind === "match") {
        // Stepped pop: three discrete frames, no easing curve.
        this.tweens.add({
          targets: node.container,
          scaleX: 1.08,
          scaleY: 1.08,
          duration: 160,
          yoyo: true,
          ease: (t: number) => Math.floor(t * 3) / 3,
        });
      } else {
        this.tweens.add({
          targets: node.container,
          x: node.baseX - 4,
          duration: 50,
          yoyo: true,
          repeat: 2,
        });
      }
    }
    this.pulseTimer = this.time.delayedCall(PULSE_MS, () => {
      this.pulseTimer = null;
      this.pulse = null;
      this.resetTransforms();
      this.syncTiles();
      this.updateStatus();
    });
  }

  private cancelPulse(): void {
    this.pulseTimer?.remove(false);
    this.pulseTimer = null;
    this.pulse = null;
    this.resetTransforms();
  }

  /** Stops tile animations and restores the laid-out transform. */
  private resetTransforms(): void {
    for (const node of this.tileNodes) {
      this.tweens.killTweensOf(node.container);
      node.container.setPosition(node.baseX, node.baseY).setScale(1).setAngle(0);
    }
  }

  private cancelHint(): void {
    this.hintToken += 1;
    this.hintPair = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  /** Milestone result dialog once level 100 is cleared and endless opens. */
  private showCampaignComplete(): void {
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Campaign complete!",
        body: "All 100 handcrafted levels cleared. Endless levels continue from 101.",
        actions: [
          { label: "Keep playing", variant: "primary" },
          { label: "Replay level 100", onClick: () => this.startLevel(CAMPAIGN_LEVELS) },
        ],
      });
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private focusTile(col: 0 | 1, row: number): void {
    if (this.isFrozen()) return;
    if (this.cursor.col === col && this.cursor.row === row) return;
    this.cursor = { col, row };
    this.syncTiles();
  }

  private moveCursor(dx: number, dy: number): void {
    const rows = this.session.letters.length;
    if (rows === 0) return;

    if (dx !== 0) {
      const col: 0 | 1 = this.cursor.col === 0 ? 1 : 0;
      let row = Math.min(this.cursor.row, rows - 1);
      for (let step = 0; step < rows; step += 1) {
        if (!this.isLocked(col, row)) break;
        row = (row + 1) % rows;
      }
      this.cursor = { col, row };
    } else if (dy !== 0) {
      let row = this.cursor.row;
      for (let step = 0; step < rows; step += 1) {
        row = (row + dy + rows) % rows;
        if (!this.isLocked(this.cursor.col, row)) break;
      }
      this.cursor = { col: this.cursor.col, row };
    }
    this.syncTiles();
  }

  private isLocked(col: 0 | 1, row: number): boolean {
    if (col === 0) {
      const letter = this.session.letters[row];
      return !letter || this.session.isMatched(wordFor(letter));
    }
    const word = this.session.order[row];
    return !word || this.session.isMatched(word);
  }

  private activateCursor(): void {
    const { col, row } = this.cursor;
    if (col === 0) {
      const letter = this.session.letters[row];
      if (letter) this.handleOutcome(this.session.pickLetter(letter));
      return;
    }
    const word = this.session.order[row];
    if (word) this.handleOutcome(this.session.pickPicture(word));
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

    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (event.code === "Enter" || event.code === "Space") {
        if (this.shell.isDialogOpen("help")) {
          this.shell.hideDialog("help");
          event.preventDefault();
        } else if (this.shell.isDialogOpen("cheats")) {
          this.shell.hideDialog("cheats");
          event.preventDefault();
        }
      }
      return;
    }

    switch (event.code) {
      case "ArrowUp":
        this.moveCursor(0, -1);
        break;
      case "ArrowDown":
        this.moveCursor(0, 1);
        break;
      case "ArrowLeft":
        this.moveCursor(-1, 0);
        break;
      case "ArrowRight":
        this.moveCursor(1, 0);
        break;
      case "Enter":
      case "Space":
        this.activateCursor();
        break;
      case "KeyI":
        this.hint();
        break;
      case "Backspace":
        if (this.session.clearSelection()) {
          this.cancelHint();
          this.syncTiles();
          this.updateStatus();
        }
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.callbacks.onCheats?.();
  }

  /* --------------------------------- textures -------------------------------- */

  private ensurePictureTextures(): void {
    for (const word of Object.keys(PICTURE_ART)) {
      const body = PICTURE_ART[word];
      if (!body) continue;
      const key = TEXTURE_PREFIX + word;
      if (!this.textures.exists(key)) this.textures.addBase64(key, svgDataUrl(body));
    }
    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(TEXTURE_PREFIX)) return;
    const word = key.slice(TEXTURE_PREFIX.length);
    for (const node of this.tileNodes) {
      if (node.kind !== "picture" || node.word !== word || !node.icon) continue;
      const iconSize = Math.max(10, Math.min(32, Math.floor(node.height * 0.62)));
      node.icon.setTexture(key).setDisplaySize(iconSize, iconSize).setVisible(true);
    }
  }
}
