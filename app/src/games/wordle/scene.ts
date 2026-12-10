/*
 * Phaser view for Wordle: the 5-letter board, the coloured keyboard and the
 * clue/hint lines. Rules live in logic.ts/session.ts; this scene only renders
 * a state snapshot and forwards key taps.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import { WORD_LENGTH, hintText, keyboardStates, revealPattern, type TileScore } from "./logic";
import type { WordleState } from "./session";

export interface WordleViewOptions {
  paused: boolean;
}

const FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

/** Numeric colours for Graphics fills (the app renders the dark palette). */
const PALETTE = {
  background: tokenColor("color-bg", "dark") ?? 0x0f1218,
  surface: tokenColor("color-surface", "dark") ?? 0x171b23,
  edge: tokenColor("color-border", "dark") ?? 0x2b3340,
  accent: tokenColor("color-primary", "dark") ?? 0x7aa7ff,
  success: tokenColor("color-success", "dark") ?? 0x3ecf8e,
  warning: tokenColor("color-warning", "dark") ?? 0xf0b357,
} as const;

/** CSS colour strings for Text objects. */
const TEXT = {
  ink: tokenValue("color-text", "dark") || "#e8ecf3",
  muted: tokenValue("color-text-muted", "dark") || "#9aa4b5",
  warning: tokenValue("color-warning", "dark") || "#f0b357",
  onFill: tokenValue("color-on-primary", "dark") || "#0f1218",
} as const;

const KEY_ROWS: readonly (readonly string[])[] = [
  [..."QWERTYUIOP"],
  [..."ASDFGHJKL"],
  ["ENTER", ..."ZXCVBNM", "BACK"],
];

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
    this.cameras.main.setBackgroundColor(PALETTE.background);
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
      this.label(layer, width / 2, height / 2, "Loading...", 16, TEXT.muted, "center").setOrigin(0.5);
      return;
    }

    // The shared touch pad floats over the bottom of the stage.
    const padReserve = Math.min(108, Math.max(56, height * 0.13));
    const usable = Math.max(240, height - padReserve);
    const contentWidth = Math.max(240, Math.min(width - 24, 560));
    const centerX = width / 2;

    let y = Math.max(6, height * 0.01);
    const header = this.label(
      layer,
      centerX,
      y,
      view.clue ? `Level ${view.levelNum} - ${view.clue}` : `Level ${view.levelNum}`,
      13,
      TEXT.ink,
      "center",
    );
    header.setWordWrapWidth(contentWidth, true).setOrigin(0.5, 0);
    y += header.height + 4;

    const info = this.infoLine(view);
    if (info) {
      const infoLabel = this.label(layer, centerX, y, info.text, 12, info.color, "center");
      infoLabel.setWordWrapWidth(contentWidth, true).setOrigin(0.5, 0);
      y += infoLabel.height + 4;
    }
    y += 4;

    // Keyboard is anchored to the bottom; the board takes the space between.
    const keyGap = Math.max(4, Math.min(7, contentWidth * 0.012));
    const keyUnit = (contentWidth - keyGap * 9) / 10;
    const keyHeight = Phaser.Math.Clamp(keyUnit * 0.82, 24, 44);
    const keyboardHeight = keyHeight * 3 + keyGap * 2;
    const keyboardTop = usable - keyboardHeight - 4;

    const tries = Math.max(1, view.tries);
    const boardSpace = Math.max(60, keyboardTop - 8 - y);
    const tileGap = Math.max(4, Math.min(8, contentWidth * 0.015));
    const tileByWidth = (Math.min(contentWidth, 330) - tileGap * (WORD_LENGTH - 1)) / WORD_LENGTH;
    const tileByHeight = (boardSpace - tileGap * (tries - 1)) / tries;
    const tile = Math.max(14, Math.min(tileByWidth, tileByHeight, 64));
    const boardWidth = tile * WORD_LENGTH + tileGap * (WORD_LENGTH - 1);
    const boardHeight = tile * tries + tileGap * (tries - 1);
    const boardTop = y + Math.max(0, (boardSpace - boardHeight) / 2);

    this.drawBoard(layer, centerX - boardWidth / 2, boardTop, tile, tileGap, view);
    this.drawKeyboard(layer, centerX, keyboardTop, keyUnit, keyHeight, keyGap, view);
  }

  private infoLine(view: WordleState): { text: string; color: string } | null {
    const parts: string[] = [];
    if (view.notice) parts.push(view.notice);
    else if (view.status === "playing" && view.rows.length >= 2) {
      parts.push(hintText(view.answer, view.rows.length));
    }
    if (view.peeked) parts.push(`Answer: ${view.answer}`);
    if (view.reveals.length > 0) parts.push(`Revealed: ${revealPattern(view.answer, view.reveals)}`);
    if (view.cheated) parts.push("Cheat active");
    if (parts.length === 0) return null;
    return { text: parts.filter(Boolean).join("  ·  "), color: view.notice ? TEXT.warning : TEXT.muted };
  }

  private drawBoard(
    layer: Phaser.GameObjects.Container,
    left: number,
    top: number,
    tile: number,
    gap: number,
    view: WordleState,
  ): void {
    for (let row = 0; row < view.tries; row += 1) {
      const scored = view.rows[row];
      const active = !scored && row === view.rows.length && view.status === "playing";
      const word = scored ? scored.word : active ? view.current : "";
      for (let col = 0; col < WORD_LENGTH; col += 1) {
        const x = left + col * (tile + gap);
        const y = top + row * (tile + gap);
        const letter = word[col] ?? "";
        const score = scored?.score[col];
        this.drawTile(layer, x, y, tile, letter, score, active && Boolean(letter));
      }
    }
  }

  private drawTile(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    size: number,
    letter: string,
    score: TileScore | undefined,
    active: boolean,
  ): void {
    const radius = Math.min(8, size * 0.16);
    const fill =
      score === "ok"
        ? PALETTE.success
        : score === "near"
          ? PALETTE.warning
          : score === "no"
            ? PALETTE.edge
            : PALETTE.surface;
    const stroke = score ? fill : active ? PALETTE.accent : PALETTE.edge;
    const graphics = this.add.graphics();
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x, y, size, size, radius);
    graphics.lineStyle(2, stroke, 1);
    graphics.strokeRoundedRect(x, y, size, size, radius);
    layer.add(graphics);
    if (!letter) return;
    const color =
      score === "ok" || score === "near" ? TEXT.onFill : score === "no" ? TEXT.muted : TEXT.ink;
    const text = this.label(
      layer,
      x + size / 2,
      y + size / 2,
      letter,
      Math.max(12, Math.round(size * 0.52)),
      color,
      "center",
    ).setOrigin(0.5);
    text.setFontStyle("bold");
  }

  private drawKeyboard(
    layer: Phaser.GameObjects.Container,
    centerX: number,
    top: number,
    unit: number,
    height: number,
    gap: number,
    view: WordleState,
  ): void {
    const states = keyboardStates(view.rows, view.answer, view.deadMarked);
    const enabled = view.status === "playing" && !this.paused;

    KEY_ROWS.forEach((keys, rowIndex) => {
      const widths = keys.map((key) => (key === "ENTER" || key === "BACK" ? unit * 1.5 : unit));
      const total = widths.reduce((sum, value) => sum + value, 0) + gap * (keys.length - 1);
      let x = centerX - total / 2;
      const y = top + rowIndex * (height + gap);
      keys.forEach((key, index) => {
        const keyWidth = widths[index] ?? unit;
        this.drawKey(layer, x, y, keyWidth, height, key, states, enabled);
        x += keyWidth + gap;
      });
    });
  }

  private drawKey(
    layer: Phaser.GameObjects.Container,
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
    const radius = Math.min(8, height * 0.22);
    const fill =
      score === "ok"
        ? PALETTE.success
        : score === "near"
          ? PALETTE.warning
          : score === "no"
            ? PALETTE.edge
            : PALETTE.surface;
    const stroke = score ? fill : PALETTE.edge;

    const graphics = this.add.graphics();
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(x, y, width, height, radius);
    graphics.lineStyle(1, stroke, 1);
    graphics.strokeRoundedRect(x, y, width, height, radius);
    layer.add(graphics);

    const label = key === "BACK" ? "\u232b" : key;
    const color =
      score === "ok" || score === "near"
        ? TEXT.onFill
        : score === "no" || !enabled
          ? TEXT.muted
          : TEXT.ink;
    const text = this.label(
      layer,
      x + width / 2,
      y + height / 2,
      label,
      Math.max(9, Math.round(height * 0.34)),
      color,
      "center",
    ).setOrigin(0.5);
    text.setFontStyle("bold");

    if (!enabled) {
      graphics.setAlpha(0.7);
      text.setAlpha(0.7);
      return;
    }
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
    size: number,
    color: string,
    align: "left" | "center" | "right" = "left",
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${size}px`,
      color,
      align,
    });
    layer.add(text);
    return text;
  }
}
