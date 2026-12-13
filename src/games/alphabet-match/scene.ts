/*
 * Phaser view for Alphabet Match. All rules live in logic.ts/session.ts; this
 * file draws the two-column letter/picture board and turns pointer, keyboard
 * and touch-pad input into picks.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { PICTURE_ART, PICTURE_VIEWBOX } from "./art";
import { CAMPAIGN_LEVELS, type Letter, labelForWord, letterForWord, wordFor } from "./logic";
import { AlphabetMatchSession, type PickOutcome } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const TILE_FILL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_ACCENT = tokenValue("color-primary", "dark") || "#7aa7ff";
const TEXT_SUCCESS = tokenValue("color-success", "dark") || "#3ecf8e";
const TEXT_WARNING = tokenValue("color-warning", "dark") || "#f0b357";

const TEXTURE_PREFIX = "alphabet-match-picture-";
const HINT_MS = 1800;
const PULSE_MS = 500;
const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "hint"] as const;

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

interface BoardMetrics {
  left: number;
  top: number;
  columnWidth: number;
  columnGap: number;
  rowGap: number;
  tileHeight: number;
  statusY: number;
}

interface Cursor {
  col: 0 | 1;
  row: number;
}

function svgDataUrl(body: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${PICTURE_VIEWBOX}" width="192" height="192" ` +
    `fill="none" stroke="${TEXT_INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">` +
    `${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Phaser view for Alphabet Match; rules and campaign state live elsewhere. */
export class AlphabetMatchScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: AlphabetMatchSceneCallbacks;
  private readonly session: AlphabetMatchSession;

  private readonly tileNodes: TileNode[] = [];
  private statusText: Phaser.GameObjects.Text | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.ensurePictureTextures();

    this.statusText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "13px", fontStyle: "bold", color: TEXT_MUTED })
      .setOrigin(0, 0);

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
    const margin = Math.max(8, Math.min(16, width * 0.02));
    // The shared touch pad overlays the bottom of the stage.
    const padBand = Math.min(150, Math.max(92, height * 0.18));
    const usable = Math.max(180, height - padBand - margin);
    const contentWidth = Math.max(200, Math.min(width - margin * 2, 860));
    const statusY = 4;
    const statusH = usable < 380 ? 18 : 22;
    const rowGap = rows > 8 ? 4 : 6;
    const available = Math.max(60, usable - statusH - 6);
    const tileHeight = Math.max(14, Math.min(62, (available - rowGap * Math.max(0, rows - 1)) / Math.max(1, rows)));
    const boardHeight = rows * tileHeight + rowGap * Math.max(0, rows - 1);
    const top = statusH + 6 + Math.max(0, (available - boardHeight) / 2);
    const columnGap = Math.max(6, Math.min(14, contentWidth * 0.02));
    const columnWidth = (contentWidth - columnGap) / 2;

    return {
      left: width / 2 - contentWidth / 2,
      top,
      columnWidth,
      columnGap,
      rowGap,
      tileHeight,
      statusY,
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

    this.statusText?.setPosition(metrics.left, metrics.statusY);
    this.statusText?.setFontSize(rows > 8 ? 11 : 13);

    const leftX = metrics.left + metrics.columnWidth / 2;
    const rightX = metrics.left + metrics.columnWidth + metrics.columnGap + metrics.columnWidth / 2;

    this.session.letters.forEach((letter, row) => {
      const y = metrics.top + row * (metrics.tileHeight + metrics.rowGap) + metrics.tileHeight / 2;
      this.tileNodes.push(
        this.createLetterTile(row, letter, leftX, y, metrics.columnWidth, metrics.tileHeight),
      );
    });

    this.session.order.forEach((word, row) => {
      const y = metrics.top + row * (metrics.tileHeight + metrics.rowGap) + metrics.tileHeight / 2;
      const node = this.createPictureTile(row, word, rightX, y, metrics.columnWidth, metrics.tileHeight);
      if (node) this.tileNodes.push(node);
    });

    this.syncTiles();
    this.updateStatus();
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
    const bg = this.add.graphics();
    const title = this.add
      .text(0, 0, letter, { fontFamily: UI_FONT, fontStyle: "bold", color: TEXT_INK })
      .setOrigin(0, 0.5);
    const sub = this.add.text(0, 0, "", { fontFamily: UI_FONT, color: TEXT_MUTED }).setOrigin(0, 0.5);
    const hit = this.add
      .rectangle(0, 0, width, height, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", () => {
      if (this.isFrozen()) return;
      this.focusTile(0, index);
      this.handleOutcome(this.session.pickLetter(letter));
    });
    hit.on("pointerover", () => this.focusTile(0, index));
    container.add([bg, title, sub, hit]);

    const node: TileNode = {
      kind: "letter",
      index,
      letter,
      word: wordFor(letter),
      container,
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
    const bg = this.add.graphics();
    const key = TEXTURE_PREFIX + word;
    const hasTexture = this.textures.exists(key);
    const icon = this.add.image(0, 0, hasTexture ? key : "__WHITE").setVisible(hasTexture);
    const title = this.add
      .text(0, 0, labelForWord(word), { fontFamily: UI_FONT, color: TEXT_MUTED })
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
    container.add([bg, icon, title, hit]);

    const node: TileNode = {
      kind: "picture",
      index,
      letter,
      word,
      container,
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
    const pad = Math.max(6, Math.min(12, height * 0.24));

    if (node.kind === "letter") {
      const big = Math.max(11, Math.min(26, Math.floor(height * 0.52)));
      const small = Math.max(8, Math.min(12, Math.floor(height * 0.26)));
      node.title.setFontSize(big).setPosition(-width / 2 + pad, 0);
      node.sub?.setFontSize(small).setPosition(-width / 2 + pad + node.title.width + pad * 0.5, 0);
    } else if (node.icon) {
      const iconSize = Math.max(12, Math.min(34, height * 0.62));
      node.icon.setDisplaySize(iconSize, iconSize).setPosition(-width / 2 + pad + iconSize / 2, 0);
      const nameSize = Math.max(7, Math.min(13, Math.floor(height * 0.28)));
      node.title.setFontSize(nameSize).setPosition(-width / 2 + pad + iconSize + pad * 0.7, 0);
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
    const { width, height } = node;
    const radius = Math.min(12, height * 0.28);
    const matched = this.session.isMatched(node.word);
    const selected = node.kind === "letter" && node.letter === this.session.selected;
    const error = this.pulse?.kind === "miss" && this.pulse.word === node.word;
    const hint =
      this.hintPair !== null &&
      (this.hintPair.letter === node.letter || this.hintPair.word === node.word);
    const cursor = this.cursor.col === (node.kind === "letter" ? 0 : 1) && this.cursor.row === node.index;

    let stroke = EDGE;
    let strokeWidth = 1.5;
    let tint: number | null = null;
    let tintAlpha = 0;

    if (matched) {
      stroke = SUCCESS;
      strokeWidth = 2;
      tint = SUCCESS;
      tintAlpha = 0.14;
    }
    if (cursor) {
      stroke = ACCENT;
      strokeWidth = Math.max(strokeWidth, 2);
    }
    if (hint) {
      stroke = WARNING;
      strokeWidth = 3;
    }
    if (selected) {
      stroke = ACCENT;
      strokeWidth = 3;
      tint = ACCENT;
      tintAlpha = 0.22;
    }
    if (error) {
      stroke = DANGER;
      strokeWidth = 3;
      tint = DANGER;
      tintAlpha = 0.22;
    }

    node.bg.clear();
    node.bg.fillStyle(TILE_FILL, 1);
    node.bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    if (tint !== null && tintAlpha > 0) {
      node.bg.fillStyle(tint, tintAlpha);
      node.bg.fillRoundedRect(-width / 2, -height / 2, width, height, radius);
    }
    node.bg.lineStyle(strokeWidth, stroke, 1);
    node.bg.strokeRoundedRect(-width / 2, -height / 2, width, height, radius);

    if (cursor && !selected) {
      node.bg.lineStyle(1.5, ACCENT, 0.9);
      node.bg.strokeRoundedRect(
        -width / 2 + 3,
        -height / 2 + 3,
        width - 6,
        height - 6,
        Math.max(3, radius - 3),
      );
    }
    node.container.setAlpha(matched ? 0.62 : 1);
  }

  private syncTileContent(node: TileNode): void {
    const matched = this.session.isMatched(node.word);
    if (node.kind === "letter") {
      node.title.setColor(matched ? TEXT_SUCCESS : TEXT_INK);
      const sub = node.sub;
      if (!sub) return;
      sub.setText(matched ? labelForWord(node.word) : "");
      const pad = Math.max(6, Math.min(12, node.height * 0.24));
      const available = node.width - pad * 2 - node.title.width - pad;
      sub.setVisible(matched && node.height >= 30 && sub.width <= available);
      return;
    }

    node.title.setColor(matched ? TEXT_SUCCESS : this.session.reveal ? TEXT_ACCENT : TEXT_MUTED);
    node.icon?.setAlpha(matched ? 0.5 : 1);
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
    const label =
      override ?? (selected ? `Find the picture for \u201C${selected}\u201D` : "Pick a letter");
    const color = override ? TEXT_WARNING : selected ? TEXT_ACCENT : TEXT_MUTED;
    this.statusText.setText(label).setColor(color);
  }

  private updateHud(): void {
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("score", String(this.session.score));
    this.shell.setChip("misses", String(this.session.misses));
    this.shell.setChip("best", String(this.session.bestScore));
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
        this.tweens.add({
          targets: node.container,
          scaleX: 1.06,
          scaleY: 1.06,
          duration: 130,
          yoyo: true,
        });
      } else {
        this.tweens.add({
          targets: node.container,
          x: node.baseX - 5,
          duration: 45,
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
      const iconSize = Math.max(12, Math.min(34, node.height * 0.62));
      node.icon.setTexture(key).setDisplaySize(iconSize, iconSize).setVisible(true);
    }
  }
}
