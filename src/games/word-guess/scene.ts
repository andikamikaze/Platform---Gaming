/*
 * Phaser view for Word Guess: an OS 9x letter-guessing desk. The gallows are
 * drawn with pixel lines inside a paper well, word slots are separate wells,
 * misses are stamped pips, and the letter keys are raised cards whose hit and
 * miss states carry tick and cross stamps. All rules live in logic.ts and
 * session.ts; this scene only renders a state snapshot and forwards taps.
 */
import Phaser from "phaser";
import {
  DISPLAY_FONT,
  DITHER,
  MIX,
  UI_FONT,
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
import { HINT_AT, LIVES } from "./logic";
import type { WordGuessState } from "./session";

export interface WordGuessViewOptions {
  paused: boolean;
}

const C = cartridge("word-guess");

/* OS 9x chrome over the cartridge desk: maroon field, silver window, paper wells. */
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const PAPER = C.paper;
const INK = C.ink;
const INK_MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const SILVER_LIGHT = MIX.silverLight;
const TITLE = VGA.navy;
const TITLE_INK = VGA.white;
const ACCENT = C.accent;
const WOOD = C.prop;
const DANGER_FILL = C.danger;
const DANGER = VGA.maroon;
const SUCCESS = VGA.green;
const SUCCESS_DEEP = MIX.deepGreen;
const NOTICE = MIX.brown;

const TITLE_H = 22;
const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

/** Chunky cross stamp drawn by stampSprite; "#" is filled per stamp colour. */
const CROSS_ROWS: readonly string[] = [
  "#.....#",
  ".#...#.",
  "..#.#..",
  "...#...",
  "..#.#..",
  ".#...#.",
  "#.....#",
];

/** Chunky tick stamp drawn by stampSprite; "#" is filled per stamp colour. */
const CHECK_ROWS: readonly string[] = [
  "......##",
  ".....##.",
  "....##..",
  "...##...",
  "#.##....",
  ".##.....",
];

/* Gallows strokes in the legacy order: head first, then body, arms, legs. */
const BODY_STROKES: ReadonlyArray<readonly [number, number, number, number, number]> = [
  [2, 152, 80, 152, 140],
  [3, 152, 96, 122, 122],
  [4, 152, 96, 182, 122],
  [5, 152, 140, 128, 186],
  [6, 152, 140, 176, 186],
];

type FeedbackTone = "info" | "good" | "bad" | "warn";

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface KeyNode {
  container: Phaser.GameObjects.Container;
  g: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  zone: Phaser.GameObjects.Zone;
  letter: string;
  width: number;
  height: number;
}

interface MessageInfo {
  text: string;
  tone: FeedbackTone;
  color: number;
}

function clampInt(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/** Even pixel-grid thickness between 2 and max, scaled like the legacy lines. */
function gridThickness(scale: number, base: number, max: number): number {
  return clampInt(Math.round((base * scale) / 2) * 2, 2, max);
}

export class WordGuessScene extends Phaser.Scene {
  private readonly onLetter: (letter: string) => void;
  private view: WordGuessState | null = null;
  private paused = false;
  private ready = false;
  private hoveredKey: string | null = null;
  private layoutKey = "";

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private figureG: Phaser.GameObjects.Graphics | null = null;
  private slotsG: Phaser.GameObjects.Graphics | null = null;
  private meterG: Phaser.GameObjects.Graphics | null = null;
  private feedbackG: Phaser.GameObjects.Graphics | null = null;

  private windowTitleText: Phaser.GameObjects.Text | null = null;
  private windowMetaText: Phaser.GameObjects.Text | null = null;
  private categoryText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private missesLabel: Phaser.GameObjects.Text | null = null;
  private missedText: Phaser.GameObjects.Text | null = null;
  private readonly slotTexts: Phaser.GameObjects.Text[] = [];
  private readonly keyNodes: KeyNode[] = [];

  private winRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private gallowsRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private missesRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private hintRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private messageRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private keyboardRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private readonly slotRects: Rect[] = [];

  constructor(onLetter: (letter: string) => void) {
    super({ key: "word-guess" });
    this.onLetter = onLetter;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "word-guess-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chromeG = this.add.graphics();
    this.figureG = this.add.graphics();
    this.slotsG = this.add.graphics();
    this.meterG = this.add.graphics();
    this.feedbackG = this.add.graphics();

    this.windowTitleText = this.makeText("WORD-GUESS.EXE", 12, TITLE_INK, { bold: true });
    this.windowMetaText = this.makeText("", 12, TITLE_INK, { bold: true, originX: 1 });
    this.categoryText = this.makeText("", 14, INK, { bold: true });
    this.hintText = this.makeText("", 12, INK_MUTED);
    this.messageText = this.makeText("", 14, INK_MUTED);
    this.missesLabel = this.makeText("", 12, INK_MUTED, { bold: true });
    this.missedText = this.makeText("", 12, INK);

    this.buildSlotTexts(4);
    this.buildKeyboard();

    this.scale.on("resize", this.handleResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize);
    });

    this.ready = true;
    if (this.view) {
      const length = [...this.view.word.word].length;
      if (length !== this.slotTexts.length) this.buildSlotTexts(length);
    }
    this.layout();
  }

  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.render();
  }

  sync(view: WordGuessState | null, options: WordGuessViewOptions): void {
    this.view = view;
    this.paused = options.paused;
    if (!this.ready) return;
    if (view) {
      const length = [...view.word.word].length;
      if (length !== this.slotTexts.length) this.buildSlotTexts(length);
    }
    const key = `${this.scale.width}x${this.scale.height}:${this.slotTexts.length}`;
    if (key !== this.layoutKey) this.layout();
    else this.render();
  }

  private readonly handleResize = (): void => {
    this.layout();
  };

  /* ------------------------------ construction ------------------------------ */

  private makeText(
    content: string,
    size: PixelTextSize,
    color: number,
    options: { bold?: boolean; family?: "ui" | "display"; originX?: number; originY?: number } = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(
      0,
      0,
      content,
      pixelTextStyle(size, hex(color), { bold: options.bold, family: options.family }),
    );
    text.setOrigin(options.originX ?? 0, options.originY ?? 0);
    return text;
  }

  private buildSlotTexts(count: number): void {
    for (const text of this.slotTexts) text.destroy();
    this.slotTexts.length = 0;
    this.slotRects.length = 0;
    for (let index = 0; index < count; index += 1) {
      this.slotTexts.push(
        this.makeText("", 24, INK, { bold: true, family: "display", originX: 0.5, originY: 0.5 }),
      );
      this.slotRects.push({ x: 0, y: 0, width: 0, height: 0 });
    }
  }

  private buildKeyboard(): void {
    for (const letter of LETTERS) {
      const g = this.add.graphics();
      const label = this.makeText(letter, 14, INK, { bold: true, originX: 0.5, originY: 0.5 });
      const zone = this.add.zone(0, 0, 10, 10).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pressKey(letter));
      zone.on("pointerover", () => this.hoverKey(letter, true));
      zone.on("pointerout", () => this.hoverKey(letter, false));
      const container = this.add.container(0, 0, [g, label, zone]);
      this.keyNodes.push({ container, g, label, zone, letter, width: 10, height: 10 });
    }
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0 || !this.chromeG) return;
    this.layoutKey = `${width}x${height}:${this.slotTexts.length}`;
    this.desktop?.setSize(width, height);

    const wide = width >= 760;
    const margin = wide ? 16 : 12;
    const padReserve = wide ? 104 : 92;
    const outerH = Math.max(240, height - margin * 2 - padReserve);
    const winW = Math.min(Math.max(240, width - margin * 2), 880);
    const winH = Math.min(outerH, 640);
    const winX = Math.floor((width - winW) / 2);
    const winY = margin + Math.floor((outerH - winH) / 2);
    this.winRect = { x: winX, y: winY, width: winW, height: winH };

    const innerX = winX + 9;
    const innerY = winY + TITLE_H + 9;
    const innerW = Math.max(120, winW - 18);
    const innerH = Math.max(120, winH - TITLE_H - 18);
    const innerBottom = innerY + innerH;
    const gap = wide ? 12 : 8;

    const slotCount = Math.max(1, this.slotTexts.length);
    const slotGap = 4;
    const keyGap = 4;
    const messageH = innerH < 380 ? 36 : 44;

    if (wide) {
      const leftW = clampInt(Math.floor(innerW * 0.34), 240, 320);
      const rightW = innerW - leftW - gap;
      const rightX = innerX + leftW + gap;

      const slotW = clampInt(Math.floor((rightW - 16 - (slotCount - 1) * slotGap) / slotCount), 28, 52);
      const slotH = clampInt(Math.round(slotW * 1.25), 40, 64);
      const slotsH = slotH + 16;

      const desiredKeyH = innerH >= 560 ? 52 : innerH >= 460 ? 48 : 44;
      const keyBudget = innerH - slotsH - messageH - 64 - gap * 3 - 16;
      const keyH = clampInt(Math.floor((keyBudget - keyGap * 3) / 4), 30, desiredKeyH);
      const plateH = keyH * 4 + keyGap * 3 + 16;

      const hintH = clampInt(Math.floor(innerH * 0.2), 88, 124);
      this.gallowsRect = { x: innerX, y: innerY, width: leftW, height: innerH - hintH - gap };
      this.hintRect = { x: innerX, y: innerY + this.gallowsRect.height + gap, width: leftW, height: hintH };

      this.messageRect = { x: rightX, y: innerY + slotsH + gap, width: rightW, height: messageH };
      const missesY = this.messageRect.y + messageH + gap;
      const keyboardY = innerBottom - plateH;
      this.missesRect = { x: rightX, y: missesY, width: rightW, height: Math.max(48, keyboardY - gap - missesY) };
      this.keyboardRect = { x: rightX, y: keyboardY, width: rightW, height: plateH };

      this.layoutSlots(rightX, innerY, rightW, slotW, slotH, slotsH);
      this.layoutKeyboard(rightX + 8, keyboardY + 8, rightW - 16, keyH, keyGap);
    } else {
      const slotW = clampInt(Math.floor((innerW - 16 - (slotCount - 1) * slotGap) / slotCount), 28, 52);
      const slotH = clampInt(Math.round(slotW * 1.25), 40, 56);
      const slotsH = slotH + 16;

      const desiredKeyH = innerH >= 560 ? 48 : innerH >= 460 ? (innerW < 400 ? 44 : 48) : 40;
      const keyBudget = innerH - slotsH - messageH - 72 - gap * 3 - 16;
      const keyH = clampInt(Math.floor((keyBudget - keyGap * 3) / 4), 28, desiredKeyH);
      const plateH = keyH * 4 + keyGap * 3 + 16;

      this.messageRect = { x: innerX, y: innerY + slotsH + gap, width: innerW, height: messageH };
      const midTop = this.messageRect.y + messageH + gap;
      const keyboardY = innerBottom - plateH;
      const midH = Math.max(72, keyboardY - gap - midTop);

      const figureW = Math.floor(innerW * 0.42);
      const sideX = innerX + figureW + gap;
      const sideW = innerW - figureW - gap;
      const missesH = midH >= 132 ? 64 : Math.max(36, Math.floor(midH * 0.4));
      this.gallowsRect = { x: innerX, y: midTop, width: figureW, height: midH };
      this.missesRect = { x: sideX, y: midTop, width: sideW, height: missesH };
      this.hintRect = { x: sideX, y: midTop + missesH + gap, width: sideW, height: Math.max(36, midH - missesH - gap) };
      this.keyboardRect = { x: innerX, y: keyboardY, width: innerW, height: plateH };

      this.layoutSlots(innerX, innerY, innerW, slotW, slotH, slotsH);
      this.layoutKeyboard(innerX + 8, keyboardY + 8, innerW - 16, keyH, keyGap);
    }

    this.windowTitleText?.setPosition(winX + 25, winY + 6);
    this.windowMetaText?.setPosition(winX + winW - 9, winY + 6);

    this.categoryText?.setPosition(this.hintRect.x + 8, this.hintRect.y + 8);
    this.categoryText?.setWordWrapWidth(Math.max(60, this.hintRect.width - 16));
    this.messageText?.setPosition(this.messageRect.x + 32, this.messageRect.y + 6);
    this.messageText?.setWordWrapWidth(Math.max(60, this.messageRect.width - 40));
    this.missesLabel?.setPosition(this.missesRect.x + 8, this.missesRect.y + 6);
    this.missedText?.setPosition(this.missesRect.x + 8, this.missesRect.y + 52 + this.missesBlockOffset());
    this.missedText?.setWordWrapWidth(Math.max(60, this.missesRect.width - 16));

    this.drawChrome();
    this.render();
  }

  private layoutSlots(areaX: number, areaY: number, areaW: number, slotW: number, slotH: number, slotsH: number): void {
    const slotGap = 4;
    const count = this.slotRects.length;
    const totalW = count * slotW + (count - 1) * slotGap;
    let x = areaX + Math.floor((areaW - totalW) / 2);
    const y = areaY + Math.floor((slotsH - slotH) / 2);
    const fontSize: PixelTextSize = slotH >= 56 ? 32 : slotH >= 44 ? 24 : 16;
    this.slotRects.forEach((rect, index) => {
      rect.x = x;
      rect.y = y;
      rect.width = slotW;
      rect.height = slotH;
      const text = this.slotTexts[index];
      text?.setPosition(x + Math.floor(slotW / 2), y + Math.floor(slotH / 2));
      text?.setFontSize(fontSize);
      text?.setFontFamily(slotH >= 44 ? DISPLAY_FONT : UI_FONT);
      text?.setFontStyle(slotH >= 44 ? "normal" : "bold");
      x += slotW + slotGap;
    });
  }

  private layoutKeyboard(leftX: number, topY: number, availW: number, keyH: number, keyGap: number): void {
    const columns = 7;
    const keyW = Math.max(24, Math.floor((availW - (columns - 1) * keyGap) / columns));
    const fontSize: PixelTextSize = keyH >= 44 ? 16 : keyH >= 36 ? 14 : 12;
    this.keyNodes.forEach((node, position) => {
      const row = Math.floor(position / columns);
      const rowsInRow = Math.min(columns, LETTERS.length - row * columns);
      const rowTotal = rowsInRow * keyW + (rowsInRow - 1) * keyGap;
      const rowLeft = leftX + Math.floor((availW - rowTotal) / 2);
      const column = position % columns;
      const x = rowLeft + column * (keyW + keyGap);
      const y = topY + row * (keyH + keyGap);
      node.width = keyW;
      node.height = keyH;
      node.container.setPosition(x + Math.floor(keyW / 2), y + Math.floor(keyH / 2));
      node.zone.setSize(keyW, keyH);
      const input = node.zone.input;
      if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(keyW, keyH);
      node.label.setFontSize(fontSize);
      this.paintKey(node);
    });
  }

  /* --------------------------------- drawing -------------------------------- */

  private drawChrome(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const win = this.winRect;
    if (win.width <= 8 || win.height <= 8) return;

    hardShadow(g, win.x, win.y, win.width, win.height, 3, INK);
    bevelRect(g, win.x, win.y, win.width, win.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.width - 6;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, TITLE);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 2, INK);
    /* Mini gallows glyph stamped into the title bar. */
    const iconX = titleX + 5;
    const iconY = titleY + 4;
    pixelLine(g, iconX, iconY + 13, iconX, iconY, TITLE_INK, 2);
    pixelLine(g, iconX, iconY, iconX + 11, iconY, TITLE_INK, 2);
    pixelLine(g, iconX + 11, iconY, iconX + 11, iconY + 4, TITLE_INK, 2);

    const gallows = this.gallowsRect;
    if (gallows.width > 16 && gallows.height > 16) {
      wellRect(g, gallows.x, gallows.y, gallows.width, gallows.height, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      fillPolygon(
        g,
        [
          [gallows.x + 4, gallows.y + 4],
          [gallows.x + 20, gallows.y + 4],
          [gallows.x + 4, gallows.y + 20],
        ],
        ACCENT,
      );
      ditherPolygon(
        g,
        [
          [gallows.x + gallows.width - 4, gallows.y + gallows.height - 4],
          [gallows.x + gallows.width - 36, gallows.y + gallows.height - 4],
          [gallows.x + gallows.width - 4, gallows.y + gallows.height - 36],
        ],
        FIELD_DEEP,
        { rowStep: 4, period: 8, duty: 4 },
      );
    }

    for (const rect of [this.missesRect, this.messageRect, this.hintRect]) {
      if (rect.width > 16 && rect.height > 16) {
        wellRect(g, rect.x, rect.y, rect.width, rect.height, PAPER, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
      }
    }
    if (this.hintRect.width > 16 && this.hintRect.height > 16) {
      pixelRect(g, this.hintRect.x + 4, this.hintRect.y + this.hintRect.height - 6, this.hintRect.width - 8, 2, ACCENT);
    }

    const kb = this.keyboardRect;
    if (kb.width > 16 && kb.height > 16) {
      ditherFill(g, kb.x, kb.y, kb.width, kb.height, SILVER_LIGHT, CHROME, DITHER.check25, 2);
      bevelRect(g, kb.x, kb.y, kb.width, kb.height, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }
  }

  private render(): void {
    const view = this.view;

    this.windowMetaText?.setText(view ? `LV ${view.levelNum}` : "LV -");
    this.renderHint(view);
    this.renderMessage(view);
    this.renderMisses(view);
    this.paintFigure(view ? view.wrongs.length : 0);
    this.paintSlots(view);
    for (const node of this.keyNodes) this.paintKey(node);
  }

  private renderHint(view: WordGuessState | null): void {
    const category = this.categoryText;
    const hint = this.hintText;
    if (!category || !hint) return;
    if (!view) {
      category.setText("");
      hint.setText("");
      return;
    }
    const name = view.word.category.charAt(0).toUpperCase() + view.word.category.slice(1);
    category.setText(`Category: ${name} - ${[...view.word.word].length} letters`);
    const unlocked = view.wrongs.length >= HINT_AT || view.between !== null;
    hint.setText(
      unlocked
        ? `Hint: ${view.word.hint}`
        : `Hint unlocks after ${Math.max(0, HINT_AT - view.wrongs.length)} more miss(es).`,
    );
    hint.setColor(hex(unlocked ? NOTICE : INK_MUTED));
    hint.setWordWrapWidth(Math.max(60, this.hintRect.width - 16));
    hint.setPosition(this.hintRect.x + 8, this.hintRect.y + 8 + category.height + 6);
  }

  private messageFor(view: WordGuessState | null): MessageInfo {
    if (!view) return { text: "Loading...", tone: "info", color: INK_MUTED };
    if (view.notice) return { text: view.notice, tone: "warn", color: NOTICE };
    if (view.last) {
      const { letter, hit, count, cheat } = view.last;
      if (hit) {
        const hits = count ?? 0;
        return {
          text: `Good guess: ${letter} - ${hits} letter${hits === 1 ? "" : "s"}${cheat ? " (cheat)" : ""}`,
          tone: "good",
          color: SUCCESS,
        };
      }
      return { text: `No ${letter} in this word`, tone: "bad", color: DANGER };
    }
    if (view.phase === "playing") return { text: "Pick a letter.", tone: "info", color: INK_MUTED };
    if (view.between) {
      return view.between.type === "solved"
        ? {
            text: `Solved ${view.between.word}${view.between.bonus ? ` (+${view.between.bonus} bonus)` : ""} - level cleared!`,
            tone: "good",
            color: SUCCESS,
          }
        : { text: `Out of misses - the word was ${view.between.word}. Retry this level.`, tone: "bad", color: DANGER };
    }
    return { text: "", tone: "info", color: INK_MUTED };
  }

  private renderMessage(view: WordGuessState | null): void {
    const info = this.messageFor(view);
    this.messageText?.setText(info.text);
    this.messageText?.setColor(hex(info.color));
    this.paintFeedback(info.tone);
  }

  private renderMisses(view: WordGuessState | null): void {
    const wrongs = view ? view.wrongs : [];
    const attempts = view ? view.word.attempts : LIVES;
    this.missesLabel?.setText(`MISSED ${wrongs.length}/${attempts}`);
    const tall = this.missesRect.height >= 56;
    this.missedText?.setVisible(tall);
    this.missedText?.setText(wrongs.length > 0 ? wrongs.join(" ") : "none");
    this.paintMeter(wrongs.length, attempts);
  }

  /** Centres the pip row and missed-letters line inside a tall misses well. */
  private missesBlockOffset(): number {
    if (this.missesRect.height < 56) return 0;
    return clampInt(Math.floor((this.missesRect.height - 66) / 2), 0, 90);
  }

  /** Stamped pips: a filled pip with a cross per miss, an empty well otherwise. */
  private paintMeter(misses: number, attempts: number): void {
    const g = this.meterG;
    if (!g) return;
    g.clear();
    const rect = this.missesRect;
    if (rect.width <= 16 || rect.height <= 16) return;
    const tall = rect.height >= 56;
    const pip = tall ? 20 : 16;
    const pipY = tall ? rect.y + 26 + this.missesBlockOffset() : rect.y + 20;
    const pipX = rect.x + 8;
    const total = Math.max(1, attempts);
    for (let index = 0; index < total; index += 1) {
      const x = pipX + index * (pip + 4);
      if (index < misses) {
        pixelRect(g, x, pipY, pip, pip, DANGER_FILL);
        stampSprite(g, CROSS_ROWS, { "#": VGA.white }, x + Math.floor(pip / 2), pipY + Math.floor(pip / 2), 2);
      } else {
        wellRect(g, x, pipY, pip, pip, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
      }
    }
  }

  private paintFeedback(tone: FeedbackTone): void {
    const g = this.feedbackG;
    if (!g) return;
    g.clear();
    const rect = this.messageRect;
    if (rect.width <= 16 || rect.height <= 16) return;
    const size = 18;
    const x = rect.x + 6;
    const y = rect.y + Math.floor((rect.height - size) / 2);
    const cx = x + Math.floor(size / 2);
    const cy = rect.y + Math.floor(rect.height / 2);
    const face = tone === "good" ? SUCCESS : tone === "bad" ? DANGER_FILL : tone === "warn" ? VGA.olive : TITLE;
    pixelRect(g, x, y, size, size, face);
    if (tone === "good") {
      stampSprite(g, CHECK_ROWS, { "#": VGA.white }, cx, cy, 2);
    } else if (tone === "bad") {
      stampSprite(g, CROSS_ROWS, { "#": VGA.white }, cx, cy, 2);
    } else {
      pixelRect(g, cx - 1, cy - 2, 2, 7, VGA.white);
      pixelRect(g, cx - 1, cy - 6, 2, 2, VGA.white);
    }
  }

  private paintSlots(view: WordGuessState | null): void {
    const g = this.slotsG;
    if (!g) return;
    g.clear();
    const letters = view ? [...view.word.word] : [];
    const reveal = view !== null && view.between !== null;
    this.slotRects.forEach((rect, index) => {
      if (rect.width <= 4 || rect.height <= 4) return;
      const ch = letters[index] ?? "";
      const known = view ? view.guessed.includes(ch) : false;
      const shown = known || reveal;
      if (known) {
        bevelRect(g, rect.x, rect.y, rect.width, rect.height, {
          fill: ACCENT,
          light: CHROME_LIGHT,
          dark: SUCCESS_DEEP,
          thickness: 2,
        });
      } else {
        wellRect(g, rect.x, rect.y, rect.width, rect.height, PAPER, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
        if (reveal && ch) {
          pixelRect(g, rect.x, rect.y, rect.width, 2, DANGER);
          pixelRect(g, rect.x, rect.y + rect.height - 2, rect.width, 2, DANGER);
          pixelRect(g, rect.x, rect.y, 2, rect.height, DANGER);
          pixelRect(g, rect.x + rect.width - 2, rect.y, 2, rect.height, DANGER);
        }
      }
      const stampX = rect.x + rect.width - 8;
      const stampY = rect.y + rect.height - 8;
      if (known) {
        stampSprite(g, CHECK_ROWS, { "#": SUCCESS }, stampX, stampY, 1);
      } else if (reveal && ch) {
        stampSprite(g, CROSS_ROWS, { "#": DANGER }, stampX, stampY, 1);
      }
      const text = this.slotTexts[index];
      text?.setText(shown ? ch : "");
      text?.setColor(hex(known ? INK : reveal && ch ? DANGER : INK_MUTED));
    });
  }

  /**
   * Gallows and figure on the legacy 220x250 stage. The frame is always drawn;
   * the head appears on the first miss, then body, arms and legs in order.
   */
  private paintFigure(misses: number): void {
    const g = this.figureG;
    if (!g) return;
    g.clear();
    const rect = this.gallowsRect;
    const availW = rect.width - 20;
    const availH = rect.height - 20;
    if (availW <= 20 || availH <= 20) return;
    const scale = Math.min(availW / 220, availH / 250);
    if (scale <= 0) return;
    const offsetX = rect.x + 10 + (availW - 220 * scale) / 2;
    const offsetY = rect.y + 10 + (availH - 250 * scale) / 2;
    const px = (value: number): number => offsetX + value * scale;
    const py = (value: number): number => offsetY + value * scale;
    const frameT = gridThickness(scale, 6, 6);
    const bodyT = gridThickness(scale, 4, 4);

    pixelLine(g, px(20), py(238), px(130), py(238), WOOD, frameT);
    pixelLine(g, px(50), py(238), px(50), py(18), WOOD, frameT);
    pixelLine(g, px(50), py(18), px(152), py(18), WOOD, frameT);
    pixelLine(g, px(50), py(62), px(92), py(18), WOOD, frameT);
    pixelLine(g, px(152), py(18), px(152), py(44), WOOD, frameT);

    if (misses >= 1) {
      const cx = px(152);
      const cy = py(62);
      const r = Math.max(6, Math.round(18 * scale));
      pixelEllipse(g, cx, cy, r, r, PAPER);
      pixelEllipseOutline(g, cx, cy, r, r, DANGER, clampInt(Math.round(4 * scale), 2, 4));
    }
    for (const [needed, x1, y1, x2, y2] of BODY_STROKES) {
      if (misses < needed) continue;
      pixelLine(g, px(x1), py(y1), px(x2), py(y2), DANGER, bodyT);
    }
  }

  /* ---------------------------------- keys ---------------------------------- */

  private paintKey(node: KeyNode): void {
    const g = node.g;
    const w = node.width;
    const h = node.height;
    if (w <= 4 || h <= 4) return;
    const view = this.view;
    const hit = view ? view.guessed.includes(node.letter) : false;
    const miss = view ? view.wrongs.includes(node.letter) : false;
    const playing = view?.phase === "playing" && !this.paused;
    const enabled = Boolean(playing && !hit && !miss);
    const hovered = enabled && this.hoveredKey === node.letter;

    let face: number = CHROME;
    let light: number = CHROME_LIGHT;
    let dark: number = CHROME_DARK;
    let labelColor: number = INK;
    if (hit) {
      face = TITLE;
      light = VGA.blue;
      dark = INK;
      labelColor = TITLE_INK;
    } else if (miss) {
      face = SILVER_LIGHT;
      light = CHROME_LIGHT;
      dark = VGA.gray;
      labelColor = INK_MUTED;
    } else if (!playing) {
      face = SILVER_LIGHT;
      light = CHROME_LIGHT;
      dark = VGA.silver;
      labelColor = INK_MUTED;
    } else if (hovered) {
      face = VGA.white;
      dark = INK;
    }

    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    g.clear();
    bevelRect(g, x, y, w, h, { fill: face, light, dark, thickness: 2 });
    if (hovered) {
      pixelRect(g, x + 4, y + h - 6, w - 8, 2, ACCENT);
    }
    /* Corner stamps carry the state without relying on colour alone. */
    const markX = x + w - 10;
    const markY = y + h - 9;
    if (hit) {
      pixelLine(g, markX - 4, markY, markX - 1, markY + 3, ACCENT, 2);
      pixelLine(g, markX - 1, markY + 3, markX + 4, markY - 4, ACCENT, 2);
    } else if (miss) {
      pixelLine(g, markX - 4, markY - 4, markX + 4, markY + 4, DANGER, 2);
      pixelLine(g, markX + 4, markY - 4, markX - 4, markY + 4, DANGER, 2);
    }
    node.label.setColor(hex(labelColor));
    const input = node.zone.input;
    if (input) input.enabled = enabled;
  }

  private pressKey(letter: string): void {
    const view = this.view;
    if (!view || this.paused || view.phase !== "playing") return;
    if (view.guessed.includes(letter) || view.wrongs.includes(letter)) return;
    this.onLetter(letter);
  }

  private hoverKey(letter: string, over: boolean): void {
    const next = over ? letter : this.hoveredKey === letter ? null : this.hoveredKey;
    if (next === this.hoveredKey) return;
    this.hoveredKey = next;
    const node = this.keyNodes.find((entry) => entry.letter === letter);
    if (node) this.paintKey(node);
  }
}
