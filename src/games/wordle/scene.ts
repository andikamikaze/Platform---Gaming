/*
 * Phaser view for Wordle: an OS 9x five-letter guess board. The 5x6 tile
 * grid sits as paper wells inside a silver OS window on the cartridge desk;
 * the on-screen keyboard is a plate of raised cards. Tile and key feedback
 * is coded by shape as well as colour: a corner tick stamp means exact,
 * a corner dot plus an underline means present elsewhere, and a corner
 * cross stamp means absent. Rules live in logic.ts/session.ts; this scene
 * only renders a state snapshot and forwards key taps.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { WORD_LENGTH, hintText, keyboardStates, revealPattern, type TileScore } from "./logic";
import type { WordleState } from "./session";

export interface WordleViewOptions {
  paused: boolean;
}

const C = cartridge("wordle");

/* OS 9x chrome over the cartridge desk: silver window, navy title, paper wells. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const CHROME_PALE = MIX.silverLight;
const TITLE = VGA.navy;
const TITLE_LIGHT = VGA.cyan;
const TITLE_INK = VGA.white;
const DANGER = VGA.maroon;

/* Feedback faces: colour always paired with the corner stamp below. */
const EXACT_FILL = VGA.green;
const EXACT_LIGHT = VGA.lime;
const EXACT_DARK = MIX.deepGreen;
const EXACT_TEXT = VGA.white;
const PRESENT_FILL = C.accent;
const PRESENT_LIGHT = VGA.white;
const PRESENT_DARK = MIX.brown;
const PRESENT_TEXT = VGA.black;
const ABSENT_FILL = C.prop;
const ABSENT_LIGHT = MIX.silverLight;
const ABSENT_DARK = MIX.deepGray;
const ABSENT_TEXT = VGA.white;

const TITLE_H = 22;

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  ["ENTER", ..."ZXCVBNM", "BACK"],
];

/** Shape stamp paired with each feedback colour, on tiles and on keys. */
export type TileStamp = "tick" | "dot" | "cross" | "none";

/** Maps a tile score to its stamp shape: exact tick, present dot, absent cross. */
export function stampForScore(score: TileScore | undefined): TileStamp {
  if (score === "ok") return "tick";
  if (score === "near") return "dot";
  if (score === "no") return "cross";
  return "none";
}

/** Legend entries in board order: score, stamp shape and short label. */
export const LEGEND: readonly { score: TileScore; stamp: TileStamp; label: string }[] = [
  { score: "ok", stamp: "tick", label: "EXACT" },
  { score: "near", stamp: "dot", label: "ELSEWHERE" },
  { score: "no", stamp: "cross", label: "ABSENT" },
];

/** On-screen label for a key id; BACK reads DEL in pixel text, never a glyph. */
export function keyLabelFor(key: string): string {
  return key === "BACK" ? "DEL" : key;
}

/** Tested pixel size for a tile letter at a given tile size. */
export function tileFontSize(size: number): PixelTextSize {
  if (size >= 52) return 32;
  if (size >= 40) return 24;
  if (size >= 28) return 16;
  return 14;
}

/** Tested pixel size for a keyboard label at a given key height. */
export function keyFontSize(key: string, height: number): PixelTextSize {
  if (key === "ENTER" || key === "BACK") return 12;
  return height >= 42 ? 16 : 14;
}

interface ScoreFace {
  fill: number;
  light: number;
  dark: number;
  text: number;
  stamp: number;
}

function scoreFace(score: TileScore): ScoreFace {
  if (score === "ok") {
    return { fill: EXACT_FILL, light: EXACT_LIGHT, dark: EXACT_DARK, text: EXACT_TEXT, stamp: EXACT_TEXT };
  }
  if (score === "near") {
    return { fill: PRESENT_FILL, light: PRESENT_LIGHT, dark: PRESENT_DARK, text: PRESENT_TEXT, stamp: PRESENT_TEXT };
  }
  return { fill: ABSENT_FILL, light: ABSENT_LIGHT, dark: ABSENT_DARK, text: ABSENT_TEXT, stamp: ABSENT_TEXT };
}

/** Corner stamp for a scored cell: tick for exact, dot for present, cross for absent. */
function drawCornerStamp(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  stamp: TileStamp,
  color: number,
): void {
  if (stamp === "none") return;
  const half = Math.max(3, Math.min(8, Math.floor(Math.min(width, height) * 0.18)));
  const cx = x + width - 4 - half;
  const cy = y + 4 + half;
  if (stamp === "tick") {
    pixelLine(g, cx - half, cy, cx - 1, cy + Math.max(2, Math.floor(half * 0.6)), color, 2);
    pixelLine(g, cx - 1, cy + Math.max(2, Math.floor(half * 0.6)), cx + half, cy - half, color, 2);
  } else if (stamp === "dot") {
    const r = Math.max(2, Math.floor(half * 0.62));
    pixelEllipse(g, cx, cy, r, r, color);
  } else {
    pixelLine(g, cx - half, cy - half, cx + half, cy + half, color, 2);
    pixelLine(g, cx - half, cy + half, cx + half, cy - half, color, 2);
  }
}

/** Underline paired with the dot stamp so present never reads as exact. */
function drawPresentUnderline(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
): void {
  const uw = Math.max(8, Math.floor(width * 0.5));
  const uh = height >= 40 ? 4 : 3;
  pixelRect(g, x + Math.floor((width - uw) / 2), y + height - 6 - uh, uw, uh, color);
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

export class WordleScene extends Phaser.Scene {
  private readonly onKey: (key: string) => void;
  private layer: Phaser.GameObjects.Container | null = null;
  private view: WordleState | null = null;
  private paused = false;

  constructor(onKey: (key: string) => void) {
    super({ key: "wordle" });
    this.onKey = onKey;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.input.mouse?.disableContextMenu();
    this.layer = this.add.container(0, 0);
    this.scale.on("resize", this.handleResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize);
    });
    this.render();
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.render();
  }

  sync(view: WordleState | null, options: WordleViewOptions): void {
    this.view = view;
    this.paused = options.paused;
    this.render();
  }

  private readonly handleResize = (): void => {
    this.render();
  };

  private render(): void {
    const layer = this.layer;
    if (!layer) return;
    layer.removeAll(true);
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;
    const view = this.view;
    if (!view) {
      this.drawLoading(layer, width, height);
      return;
    }

    /* Dithered cartridge desk behind the OS window. */
    const desktop = this.add
      .tileSprite(
        0,
        0,
        width,
        height,
        patternTexture(this, "wordle-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    layer.add(desktop);

    // The shared touch pad floats over the bottom of the stage.
    const padReserve = Math.min(108, Math.max(56, height * 0.13));
    const margin = width < 480 ? 8 : 16;
    const winW = clampInt(Math.min(width - margin * 2, 620), 240, 620);
    const availH = Math.max(260, height - padReserve - margin * 2);
    const winH = clampInt(Math.min(availH, 660), 220, 660);
    const winX = Math.floor((width - winW) / 2);
    const winY = Math.max(margin, margin + Math.floor((availH - winH) / 2));
    const innerX = winX + 10;
    const innerW = winW - 20;
    const innerY = winY + TITLE_H + 10;
    const innerH = Math.max(160, winH - TITLE_H - 18);
    const centerX = width / 2;
    const gap = innerH < 380 ? 4 : 6;

    const chromeG = this.add.graphics();
    layer.add(chromeG);
    pixelEllipseOutline(chromeG, 20, 20, 8, 8, FIELD_DEEP, 2);
    pixelEllipseOutline(chromeG, Math.max(20, width - 20), 20, 8, 8, FIELD_DEEP, 2);
    this.drawWindow(chromeG, winX, winY, winW, winH, view.levelNum);

    let y = innerY;

    /* Clue well: level and clue as a paper card at full contrast. */
    const clueText = view.clue ? `Level ${view.levelNum} - ${view.clue}` : `Level ${view.levelNum}`;
    const clueH = this.measureHeight(clueText, 14, innerW - 16) + 8;
    wellRect(chromeG, innerX, y, innerW, clueH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const clueLabel = this.label(layer, centerX, y + 4, clueText, 14, INK, true);
    clueLabel.setWordWrapWidth(innerW - 16, true).setOrigin(0.5, 0);
    y += clueH + gap;

    const info = this.infoLine(view);
    if (info) {
      const marker = info.tone === "notice" ? DANGER : TITLE;
      const textColor = info.tone === "notice" ? DANGER : INK_MUTED;
      const infoH = this.measureHeight(info.text, 12, innerW - 36) + 8;
      wellRect(chromeG, innerX, y, innerW, infoH, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const markSize = 12;
      const markX = innerX + 6;
      const markY = y + Math.max(2, Math.floor((infoH - markSize) / 2));
      pixelRect(chromeG, markX, markY, markSize, markSize, marker);
      if (info.tone === "notice") {
        const mcx = markX + 6;
        const mcy = markY + 6;
        pixelLine(chromeG, mcx - 3, mcy - 3, mcx + 3, mcy + 3, TITLE_INK, 2);
        pixelLine(chromeG, mcx + 3, mcy - 3, mcx - 3, mcy + 3, TITLE_INK, 2);
      } else {
        pixelEllipse(chromeG, markX + 6, markY + 6, 3, 3, TITLE_INK);
      }
      const infoLabel = this.label(layer, innerX + 24, y + 4, info.text, 12, textColor, false);
      infoLabel.setWordWrapWidth(innerW - 36, true).setOrigin(0, 0);
      y += infoH + gap;
    }

    /* Keyboard is anchored to the bottom of the window; the board takes the
     * space between the info well and the legend strip above the keys. */
    const keyGap = 4;
    const platePad = 6;
    const plateW = innerW;
    const keyUnit = Math.max(18, Math.floor((plateW - platePad * 2 - keyGap * 9) / 10));
    let keyHeight = clampInt(innerH * 0.15, 34, 48);
    let legendH = 20;
    const tries = Math.max(1, view.tries);
    const computeTile = (kbHeight: number, legend: number): number => {
      const keyboardHeight = kbHeight * 3 + keyGap * 2 + platePad * 2;
      const boardSpace = innerH - (y - innerY) - keyboardHeight - legend - gap * 2;
      const tileGap = 6;
      const tileByWidth = Math.floor((Math.min(innerW - 24, 330) - tileGap * (WORD_LENGTH - 1)) / WORD_LENGTH);
      const tileByHeight = Math.floor((boardSpace - 16 - tileGap * (tries - 1)) / tries);
      return Math.max(14, Math.min(tileByWidth, tileByHeight, 64));
    };
    let tile = computeTile(keyHeight, legendH);
    if (tile < 26) {
      keyHeight = 32;
      tile = computeTile(keyHeight, legendH);
    }
    if (tile < 22) {
      /* Short stage: the legend strip yields before the key height does. */
      legendH = 0;
      tile = computeTile(keyHeight, legendH);
    }
    const keyboardHeight = keyHeight * 3 + keyGap * 2 + platePad * 2;
    const keyboardTop = innerY + innerH - keyboardHeight;
    const legendTop = legendH > 0 ? keyboardTop - gap - legendH : keyboardTop;
    const tileGap = 6;
    const boardWidth = tile * WORD_LENGTH + tileGap * (WORD_LENGTH - 1);
    const boardHeight = tile * tries + tileGap * (tries - 1);
    const panelPad = 8;
    const panelW = boardWidth + panelPad * 2;
    const panelH = boardHeight + panelPad * 2;
    const boardSpaceTop = y;
    const boardSpaceH = Math.max(panelH, legendTop - gap - y);
    const panelX = Math.floor(centerX - panelW / 2);
    const panelY = boardSpaceTop + Math.max(0, Math.floor((boardSpaceH - panelH) / 2));
    const boardLeft = panelX + panelPad;
    const boardTop = panelY + panelPad;

    this.drawBoardPanel(chromeG, panelX, panelY, panelW, panelH);
    this.drawBoard(layer, chromeG, boardLeft, boardTop, tile, tileGap, view);

    if (legendH > 0) {
      this.drawLegend(layer, chromeG, centerX, legendTop, innerW);
    }
    this.drawKeyboard(layer, chromeG, innerX, keyboardTop, plateW, keyUnit, keyHeight, keyGap, view);
  }

  private drawLoading(layer: Phaser.GameObjects.Container, width: number, height: number): void {
    const desktop = this.add
      .tileSprite(
        0,
        0,
        width,
        height,
        patternTexture(this, "wordle-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    layer.add(desktop);
    const boxW = 220;
    const boxH = 56;
    const boxX = Math.floor((width - boxW) / 2);
    const boxY = Math.floor((height - boxH) / 2);
    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, boxX, boxY, boxW, boxH, 3, INK);
    bevelRect(g, boxX, boxY, boxW, boxH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.label(layer, width / 2, boxY + 18, "LOADING...", 16, INK_MUTED, true).setOrigin(0.5, 0);
  }

  private drawWindow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    levelNum: number,
  ): void {
    hardShadow(g, x, y, width, height, 3, INK);
    bevelRect(g, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const titleX = x + 3;
    const titleY = y + 3;
    const titleW = width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    /* Five-tile title icon: the game in miniature, stamped as one motif. */
    stampSprite(
      g,
      ["Y.G.Y.G.Y.G", "Y.G.Y.G.Y.G"],
      { Y: PRESENT_FILL, G: EXACT_FILL },
      titleX + 35,
      titleY + Math.floor(TITLE_H / 2),
      6,
    );
    const title = this.label(this.layer as Phaser.GameObjects.Container, titleX + 72, titleY + 5, "WORDLE.EXE", 12, TITLE_INK, true);
    title.setOrigin(0, 0);
    const meta = this.label(
      this.layer as Phaser.GameObjects.Container,
      x + width - 9,
      titleY + 5,
      `LV ${levelNum}`,
      12,
      TITLE_INK,
      true,
    );
    meta.setOrigin(1, 0);
  }

  private drawBoardPanel(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    bevelRect(g, x, y, width, height, {
      fill: FIELD_DEEP,
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 2,
    });
    ditherPolygon(
      g,
      [
        [x + 4, y + height - 4],
        [x + 32, y + height - 4],
        [x + 4, y + height - 32],
      ],
      EXACT_FILL,
      { rowStep: 4, period: 8, duty: 4 },
    );
    fillPolygon(
      g,
      [
        [x + 6, y + 6],
        [x + 18, y + 6],
        [x + 6, y + 18],
      ],
      PRESENT_FILL,
    );
    fillPolygon(
      g,
      [
        [x + width - 6, y + height - 6],
        [x + width - 18, y + height - 6],
        [x + width - 6, y + height - 18],
      ],
      PRESENT_FILL,
    );
  }

  private drawLegend(
    layer: Phaser.GameObjects.Container,
    g: Phaser.GameObjects.Graphics,
    centerX: number,
    top: number,
    innerW: number,
  ): void {
    const swatch = 16;
    const itemGap = 12;
    const innerGap = 6;
    const widths = LEGEND.map((item) => swatch + innerGap + this.measureWidth(item.label, 12));
    const total = widths.reduce((sum, w) => sum + w, 0) + itemGap * (LEGEND.length - 1);
    let x = Math.round(centerX - total / 2);
    if (x < 8) x = 8;
    if (x + total > centerX + innerW / 2) x = Math.max(8, Math.round(centerX + innerW / 2 - total));
    LEGEND.forEach((item, index) => {
      const face = scoreFace(item.score);
      bevelRect(g, x, top + 2, swatch, swatch, {
        fill: face.fill,
        light: face.light,
        dark: face.dark,
        thickness: 2,
      });
      drawCornerStamp(g, x, top + 2, swatch, swatch, item.stamp, face.stamp);
      if (item.stamp === "dot") {
        drawPresentUnderline(g, x, top + 2, swatch, swatch, face.stamp);
      }
      const label = this.label(layer, x + swatch + innerGap, top + 4, item.label, 12, INK, true);
      label.setOrigin(0, 0);
      x += (widths[index] ?? swatch) + itemGap;
    });
  }

  private infoLine(view: WordleState): { text: string; tone: "notice" | "muted" } | null {
    const parts: string[] = [];
    if (view.notice) parts.push(view.notice);
    else if (view.status === "playing" && view.rows.length >= 2) {
      parts.push(hintText(view.answer, view.rows.length));
    }
    if (view.peeked) parts.push(`Answer: ${view.answer}`);
    if (view.reveals.length > 0) parts.push(`Revealed: ${revealPattern(view.answer, view.reveals)}`);
    if (view.cheated) parts.push("Cheat active");
    if (parts.length === 0) return null;
    return { text: parts.filter(Boolean).join("  \u00b7  "), tone: view.notice ? "notice" : "muted" };
  }

  private drawBoard(
    layer: Phaser.GameObjects.Container,
    chromeG: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    tile: number,
    gap: number,
    view: WordleState,
  ): void {
    const boardWidth = tile * WORD_LENGTH + gap * (WORD_LENGTH - 1);
    for (let row = 0; row < view.tries; row += 1) {
      const scored = view.rows[row];
      const active = !scored && row === view.rows.length && view.status === "playing";
      const word = scored ? scored.word : active ? view.current : "";
      const rowY = top + row * (tile + gap);
      if (active) {
        /* Active row: a navy frame plus a caret bar in the next empty cell. */
        const bar = 4;
        pixelRect(chromeG, left - bar, rowY - bar, boardWidth + bar * 2, bar, TITLE);
        pixelRect(chromeG, left - bar, rowY + tile, boardWidth + bar * 2, bar, TITLE);
        pixelRect(chromeG, left - bar, rowY, bar, tile, TITLE);
        pixelRect(chromeG, left + boardWidth, rowY, bar, tile, TITLE);
      }
      for (let col = 0; col < WORD_LENGTH; col += 1) {
        const x = left + col * (tile + gap);
        const letter = word[col] ?? "";
        const score = scored?.score[col];
        const caret = active && !letter && col === word.length;
        this.drawTile(layer, chromeG, x, rowY, tile, letter, score, active && Boolean(letter), caret);
      }
    }
  }

  private drawTile(
    layer: Phaser.GameObjects.Container,
    chromeG: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    letter: string,
    score: TileScore | undefined,
    filledActive: boolean,
    caret: boolean,
  ): void {
    const stamp = stampForScore(score);
    let textColor = INK;
    if (score) {
      const face = scoreFace(score);
      bevelRect(chromeG, x, y, size, size, {
        fill: face.fill,
        light: face.light,
        dark: face.dark,
        thickness: 2,
      });
      textColor = face.text;
      drawCornerStamp(chromeG, x, y, size, size, stamp, face.stamp);
      if (stamp === "dot") drawPresentUnderline(chromeG, x, y, size, size, face.stamp);
    } else {
      wellRect(chromeG, x, y, size, size, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (filledActive) {
        /* Typed letter in the active row: navy bar under the letter. */
        pixelRect(chromeG, x + 6, y + size - 10, Math.max(8, size - 12), 4, TITLE);
      } else if (caret) {
        /* Next-letter caret: a short navy bar in the empty active cell. */
        const caretW = Math.max(10, Math.min(18, Math.floor(size * 0.4)));
        pixelRect(chromeG, x + Math.floor((size - caretW) / 2), y + size - 12, caretW, 4, TITLE);
      }
    }
    if (!letter) return;
    this.label(layer, x + size / 2, y + size / 2, letter, tileFontSize(size), textColor, true).setOrigin(
      0.5,
    );
  }

  private drawKeyboard(
    layer: Phaser.GameObjects.Container,
    chromeG: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    plateW: number,
    unit: number,
    height: number,
    gap: number,
    view: WordleState,
  ): void {
    const platePad = 6;
    const plateH = height * 3 + gap * 2 + platePad * 2;
    ditherFill(chromeG, left, top, plateW, plateH, CHROME_PALE, CHROME, DITHER.check25, 2);
    bevelRect(chromeG, left, top, plateW, plateH, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const states = keyboardStates(view.rows, view.answer, view.deadMarked);
    const enabled = view.status === "playing" && !this.paused;

    KEY_ROWS.forEach((keys, rowIndex) => {
      const widths = keys.map((key) => (key === "ENTER" || key === "BACK" ? unit * 1.5 : unit));
      const total = widths.reduce((sum, value) => sum + value, 0) + gap * (keys.length - 1);
      let x = left + platePad + Math.max(0, Math.floor((plateW - platePad * 2 - total) / 2));
      const y = top + platePad + rowIndex * (height + gap);
      keys.forEach((key, index) => {
        const keyWidth = widths[index] ?? unit;
        this.drawKey(layer, chromeG, x, y, keyWidth, height, key, states, enabled);
        x += keyWidth + gap;
      });
    });
  }

  private drawKey(
    layer: Phaser.GameObjects.Container,
    chromeG: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    key: string,
    states: Record<string, TileScore>,
    enabled: boolean,
  ): void {
    const letter = key.length === 1 ? key : "";
    const score = letter ? states[letter] : undefined;
    const stamp = stampForScore(score);

    let face: number;
    let light: number;
    let dark: number;
    let textColor: number;
    let stampColor: number;
    if (!enabled) {
      /* Disabled keys step down to pale silver; the stamp shape stays. */
      face = CHROME_PALE;
      light = CHROME_LIGHT;
      dark = CHROME;
      textColor = INK_MUTED;
      stampColor = INK_MUTED;
    } else if (key === "ENTER") {
      face = TITLE;
      light = TITLE_LIGHT;
      dark = INK;
      textColor = TITLE_INK;
      stampColor = TITLE_INK;
    } else if (score) {
      const scored = scoreFace(score);
      face = scored.fill;
      light = scored.light;
      dark = scored.dark;
      textColor = scored.text;
      stampColor = scored.stamp;
    } else {
      face = CHROME;
      light = CHROME_LIGHT;
      dark = CHROME_DARK;
      textColor = INK;
      stampColor = INK;
    }

    bevelRect(chromeG, x, y, width, height, { fill: face, light, dark, thickness: 2 });
    if (score) {
      drawCornerStamp(chromeG, x, y, width, height, stamp, stampColor);
      if (stamp === "dot") drawPresentUnderline(chromeG, x, y, width, height, stampColor);
    }

    this.label(layer, x + width / 2, y + height / 2, keyLabelFor(key), keyFontSize(key, height), textColor, true).setOrigin(
      0.5,
    );

    if (!enabled) return;
    const zone = this.add.zone(x, y, width, height).setOrigin(0);
    zone.setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.onKey(key));
    layer.add(zone);
  }

  private label(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    bold: boolean,
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, pixelTextStyle(size, hex(color), { bold }));
    layer.add(text);
    return text;
  }

  private measureHeight(value: string, size: PixelTextSize, wrapWidth: number): number {
    const text = this.add.text(0, 0, value, pixelTextStyle(size, hex(INK)));
    text.setWordWrapWidth(Math.max(40, wrapWidth), true);
    const h = text.height;
    text.destroy();
    return h;
  }

  private measureWidth(value: string, size: PixelTextSize): number {
    const text = this.add.text(0, 0, value, pixelTextStyle(size, hex(INK), { bold: true }));
    const w = text.width;
    text.destroy();
    return w;
  }
}
