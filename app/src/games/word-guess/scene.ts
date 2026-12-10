/*
 * Phaser view for Word Guess: gallows figure, word slots and the on-screen
 * letter keyboard. All rules live in logic.ts/session.ts; this scene only
 * renders a state snapshot and forwards letter taps.
 */
import Phaser from "phaser";
import { HINT_AT } from "./logic";
import type { WordGuessState } from "./session";

export interface WordGuessViewOptions {
  paused: boolean;
}

const FONT = "ui-monospace, SFMono-Regular, Consolas, monospace";

/** Numeric colours for Graphics/Rectangle fills. */
const PALETTE = {
  panel: 0x0f172a,
  line: 0x334155,
  accent: 0x818cf8,
  danger: 0xf87171,
  key: 0x1e293b,
  keyHit: 0x312e81,
  keyMiss: 0x0b1120,
} as const;

/** CSS colour strings for Text objects. */
const TEXT = {
  ink: "#e2e8f0",
  muted: "#94a3b8",
  accent: "#c7d2fe",
  success: "#34d399",
  danger: "#f87171",
  amber: "#fbbf24",
} as const;

interface KeyboardMetrics {
  columns: number;
  gap: number;
  rows: number;
  keyWidth: number;
  keyHeight: number;
  height: number;
}

const LETTERS = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];

export class WordGuessScene extends Phaser.Scene {
  private readonly onLetter: (letter: string) => void;
  private layer: Phaser.GameObjects.Container | null = null;
  private view: WordGuessState | null = null;
  private paused = false;

  constructor(onLetter: (letter: string) => void) {
    super({ key: "word-guess" });
    this.onLetter = onLetter;
  }

  create(): void {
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

  sync(view: WordGuessState | null, options: WordGuessViewOptions): void {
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
      this.addLabel(layer, width / 2, height / 2, "Loading...", 16, TEXT.muted, "center").setOrigin(0.5);
      return;
    }
    if (width >= 760) this.renderWide(layer, width, height, view);
    else this.renderNarrow(layer, width, height, view);
  }

  private renderWide(layer: Phaser.GameObjects.Container, width: number, height: number, view: WordGuessState): void {
    const margin = 16;
    const padReserve = 104;
    const usableHeight = Math.max(280, height - margin * 2 - padReserve);
    const leftWidth = Math.min(320, Math.max(210, width * 0.28));
    const gap = 16;
    const rightX = margin + leftWidth + gap;
    const rightWidth = Math.max(240, width - rightX - margin);
    const top = margin;

    this.addPanel(layer, margin, top, leftWidth, usableHeight);
    this.addPanel(layer, rightX, top, rightWidth, usableHeight);

    const figureWidth = leftWidth - 28;
    const figureHeight = Math.min(usableHeight * 0.55, figureWidth * 1.15);
    this.drawFigure(layer, margin + 14, top + 14, figureWidth, figureHeight, view.wrongs.length);
    this.drawHint(layer, margin + 14, top + 14 + figureHeight + 12, figureWidth, view);

    const slotsTop = top + 26;
    const slotsHeight = this.drawSlots(layer, rightX + rightWidth / 2, slotsTop, rightWidth - 32, view);
    const messageY = slotsTop + slotsHeight + 16;
    this.drawMessage(layer, rightX + 16, messageY, rightWidth - 32, view);

    const metrics = this.keyboardMetrics(rightWidth - 28, usableHeight * 0.4);
    this.drawKeyboard(layer, rightX + 14, top + usableHeight - 14 - metrics.height, metrics, view);
  }

  private renderNarrow(layer: Phaser.GameObjects.Container, width: number, height: number, view: WordGuessState): void {
    const margin = 12;
    const padReserve = 92;
    const usableHeight = Math.max(300, height - margin * 2 - padReserve);
    const panelWidth = width - margin * 2;
    this.addPanel(layer, margin, margin, panelWidth, usableHeight);

    const innerX = margin + 12;
    const innerWidth = panelWidth - 24;

    const slotsTop = margin + 18;
    const slotsHeight = this.drawSlots(layer, margin + panelWidth / 2, slotsTop, innerWidth, view);
    const messageY = slotsTop + slotsHeight + 12;
    this.drawMessage(layer, innerX, messageY, innerWidth, view);

    const metrics = this.keyboardMetrics(innerWidth, usableHeight * 0.38);
    const keyboardTop = margin + usableHeight - 12 - metrics.height;

    const middleTop = messageY + 42;
    const middleBottom = keyboardTop - 8;
    const middleHeight = Math.max(56, middleBottom - middleTop);
    const figureWidth = Math.min(150, innerWidth * 0.42);
    this.drawFigure(layer, innerX, middleTop, figureWidth, middleHeight, view.wrongs.length);
    this.drawHint(layer, innerX + figureWidth + 10, middleTop, innerWidth - figureWidth - 10, view);

    this.drawKeyboard(layer, innerX, keyboardTop, metrics, view);
  }

  private addLabel(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    align: "left" | "center" | "right" = "left",
  ): Phaser.GameObjects.Text {
    const label = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      align,
    });
    layer.add(label);
    return label;
  }

  private addPanel(layer: Phaser.GameObjects.Container, x: number, y: number, width: number, height: number): void {
    const graphics = this.add.graphics();
    graphics.fillStyle(PALETTE.panel, 1);
    graphics.fillRoundedRect(x, y, width, height, 14);
    graphics.lineStyle(1, PALETTE.line, 1);
    graphics.strokeRoundedRect(x, y, width, height, 14);
    layer.add(graphics);
  }

  /** Draws the word slots and returns their height. */
  private drawSlots(
    layer: Phaser.GameObjects.Container,
    centerX: number,
    top: number,
    maxWidth: number,
    view: WordGuessState,
  ): number {
    const letters = [...view.word.word];
    const gap = 8;
    const slotWidth = Math.max(24, Math.min(52, (maxWidth - gap * (letters.length - 1)) / Math.max(1, letters.length)));
    const slotHeight = Math.max(38, Math.min(58, slotWidth * 1.25));
    const total = letters.length * slotWidth + (letters.length - 1) * gap;
    const reveal = view.between !== null;
    const graphics = this.add.graphics();
    layer.add(graphics);

    let x = centerX - total / 2;
    for (const ch of letters) {
      const known = view.guessed.includes(ch);
      const baseY = top + slotHeight;
      graphics.lineStyle(3, known ? PALETTE.accent : reveal ? PALETTE.danger : PALETTE.line, 1);
      graphics.beginPath();
      graphics.moveTo(x + 2, baseY);
      graphics.lineTo(x + slotWidth - 2, baseY);
      graphics.strokePath();
      if (known || reveal) {
        const label = this.addLabel(
          layer,
          x + slotWidth / 2,
          baseY - 6,
          ch,
          Math.round(slotHeight * 0.6),
          known ? TEXT.ink : TEXT.danger,
          "center",
        ).setOrigin(0.5, 1);
        label.setFontStyle("bold");
      }
      x += slotWidth + gap;
    }
    return slotHeight;
  }

  private drawHint(layer: Phaser.GameObjects.Container, x: number, y: number, width: number, view: WordGuessState): void {
    const category = view.word.category.charAt(0).toUpperCase() + view.word.category.slice(1);
    const categoryLabel = this.addLabel(
      layer,
      x,
      y,
      `Category: ${category} - ${[...view.word.word].length} letters`,
      13,
      TEXT.ink,
    );
    categoryLabel.setWordWrapWidth(width, true);

    const unlocked = view.wrongs.length >= HINT_AT || view.between !== null;
    const hintText = unlocked
      ? `Hint: ${view.word.hint}`
      : `Hint unlocks after ${Math.max(0, HINT_AT - view.wrongs.length)} more miss(es).`;
    const hintLabel = this.addLabel(layer, x, y + categoryLabel.height + 6, hintText, 12, unlocked ? TEXT.amber : TEXT.muted);
    hintLabel.setWordWrapWidth(width, true);
  }

  private drawMessage(layer: Phaser.GameObjects.Container, x: number, y: number, width: number, view: WordGuessState): void {
    let message = "";
    let color: string = TEXT.muted;
    if (view.notice) {
      message = view.notice;
      color = TEXT.amber;
    } else if (view.last) {
      const { letter, hit, count, cheat } = view.last;
      if (hit) {
        const hits = count ?? 0;
        message = `Good guess: ${letter} - ${hits} letter${hits === 1 ? "" : "s"}${cheat ? " (cheat)" : ""}`;
        color = TEXT.success;
      } else {
        message = `No ${letter} in this word`;
        color = TEXT.danger;
      }
    } else if (view.phase === "playing") {
      message = "Pick a letter.";
    } else if (view.between) {
      message =
        view.between.type === "solved"
          ? `Solved ${view.between.word}${view.between.bonus ? ` (+${view.between.bonus} bonus)` : ""} - level cleared!`
          : `Out of misses - the word was ${view.between.word}. Retry this level.`;
      color = view.between.type === "solved" ? TEXT.success : TEXT.danger;
    }
    const label = this.addLabel(layer, x, y, message, 13, color);
    label.setWordWrapWidth(width, true);
  }

  private keyboardMetrics(width: number, maxHeight: number): KeyboardMetrics {
    const columns = 7;
    const gap = 6;
    const rows = Math.ceil(LETTERS.length / columns);
    const keyWidth = Math.max(28, Math.min(52, (width - gap * (columns - 1)) / columns));
    const keyHeight = Math.max(26, Math.min(46, keyWidth * 0.9, (maxHeight - (rows - 1) * gap) / rows));
    return { columns, gap, rows, keyWidth, keyHeight, height: rows * keyHeight + (rows - 1) * gap };
  }

  private drawKeyboard(
    layer: Phaser.GameObjects.Container,
    left: number,
    top: number,
    metrics: KeyboardMetrics,
    view: WordGuessState,
  ): void {
    const { columns, gap, keyWidth, keyHeight } = metrics;
    const playing = view.phase === "playing" && !this.paused;

    LETTERS.forEach((letter, position) => {
      const row = Math.floor(position / columns);
      const column = position % columns;
      const x = left + column * (keyWidth + gap);
      const y = top + row * (keyHeight + gap);
      const hit = view.guessed.includes(letter);
      const miss = view.wrongs.includes(letter);
      const enabled = playing && !hit && !miss;

      const background = this.add
        .rectangle(x, y, keyWidth, keyHeight, hit ? PALETTE.keyHit : miss ? PALETTE.keyMiss : PALETTE.key)
        .setOrigin(0);
      background.setStrokeStyle(1, hit ? PALETTE.accent : PALETTE.line);
      if (miss) background.setAlpha(0.45);
      else if (!enabled) background.setAlpha(0.6);
      layer.add(background);

      const label = this.addLabel(
        layer,
        x + keyWidth / 2,
        y + keyHeight / 2,
        letter,
        Math.round(keyHeight * 0.42),
        hit ? TEXT.accent : miss ? TEXT.muted : TEXT.ink,
        "center",
      ).setOrigin(0.5);
      label.setFontStyle("bold");

      if (enabled) {
        background.setInteractive({ useHandCursor: true });
        background.on("pointerdown", () => this.onLetter(letter));
      }
    });
  }

  private drawFigure(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    misses: number,
  ): void {
    const scale = Math.min(width / 220, height / 250);
    if (scale <= 0) return;
    const offsetX = x + (width - 220 * scale) / 2;
    const offsetY = y + (height - 250 * scale) / 2;
    const px = (value: number): number => offsetX + value * scale;
    const py = (value: number): number => offsetY + value * scale;
    const graphics = this.add.graphics();
    layer.add(graphics);

    graphics.lineStyle(Math.max(2, 6 * scale), PALETTE.line, 1);
    graphics.beginPath();
    graphics.moveTo(px(20), py(238));
    graphics.lineTo(px(130), py(238));
    graphics.moveTo(px(50), py(238));
    graphics.lineTo(px(50), py(18));
    graphics.moveTo(px(50), py(18));
    graphics.lineTo(px(152), py(18));
    graphics.moveTo(px(50), py(62));
    graphics.lineTo(px(92), py(18));
    graphics.moveTo(px(152), py(18));
    graphics.lineTo(px(152), py(44));
    graphics.strokePath();

    graphics.lineStyle(Math.max(2, 4 * scale), PALETTE.danger, 1);
    if (misses >= 1) graphics.strokeCircle(px(152), py(62), 18 * scale);
    const strokes: ReadonlyArray<readonly [number, number, number, number, number]> = [
      [2, 152, 80, 152, 140],
      [3, 152, 96, 122, 122],
      [4, 152, 96, 182, 122],
      [5, 152, 140, 128, 186],
      [6, 152, 140, 176, 186],
    ];
    graphics.beginPath();
    for (const [needed, x1, y1, x2, y2] of strokes) {
      if (misses < needed) continue;
      graphics.moveTo(px(x1), py(y1));
      graphics.lineTo(px(x2), py(y2));
    }
    graphics.strokePath();
  }
}
