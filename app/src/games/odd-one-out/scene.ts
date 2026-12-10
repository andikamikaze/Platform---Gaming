import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  colsFor,
  promptFor,
  shapeSvg,
  shapeTextureKey,
  type OddItem,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { OddOneOutSession } from "./session";

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;

const ACCENT_SOFT = 0x1e2a45;
const SUCCESS_SOFT = 0x123326;
const DANGER_SOFT = 0x3a1a1e;

const TEXT_INK = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const TEXT_MUTED_HEX = tokenColor("color-text-muted", "dark") ?? 0x9aa4b5;

const SHAPE_TEXTURE_PREFIX = "odd-shape-";
const HINT_MS = 1500;

export interface OddOneOutSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CellNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  shape: Phaser.GameObjects.Image;
  num: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
  size: number;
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

  private promptText: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private timerTrack: Phaser.GameObjects.Rectangle | null = null;
  private timerFill: Phaser.GameObjects.Rectangle | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;
  private timerWidth = 200;
  private timerHeight = 8;
  private lastHudLabel = "";
  private readonly textureRequests = new Set<string>();

  constructor(shell: GameShell, callbacks: OddOneOutSceneCallbacks = {}) {
    super("odd-one-out");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new OddOneOutSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.mouse?.disableContextMenu();

    this.promptText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "18px",
        color: TEXT_INK,
        fontStyle: "bold",
        align: "center",
      })
      .setOrigin(0.5, 0);

    this.timerTrack = this.add.rectangle(0, 0, 10, 8, EDGE).setOrigin(0, 0.5);
    this.timerFill = this.add.rectangle(0, 0, 10, 8, ACCENT).setOrigin(0, 0.5);
    this.timerText = this.add
      .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "12px", color: TEXT_INK, fontStyle: "bold" })
      .setOrigin(0, 0.5);

    this.messageText = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, fontSize: "12px", color: TEXT_MUTED, align: "center" })
      .setOrigin(0.5, 0.5);

    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
    this.scale.on("resize", this.layout, this);
    this.input.keyboard?.on("keydown", this.handleKey, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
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
        this.messageText?.setText("Time is up!");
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
    this.messageText?.setText("Auto-answered - assisted.");
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintIndex = this.session.level.oddIndex;
    this.hintUntil = this.time.now + HINT_MS;
    this.messageText?.setText("Hint: the glowing picture is the odd one.");
    this.paintCells();
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    for (const node of this.cells) node.container.destroy();
    this.cells = [];
    this.cursor = 0;
    this.hintIndex = -1;
    this.hintUntil = 0;

    const level = this.session.level;
    this.ensureTextures(level.items);

    level.items.forEach((_, index) => {
      const bg = this.add.graphics();
      const shape = this.add.image(0, 0, "__WHITE").setVisible(false);
      const num = this.add
        .text(0, 0, "", { fontFamily: MONO_FONT, fontSize: "11px", color: TEXT_MUTED, fontStyle: "bold" })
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
      const container = this.add.container(0, 0, [bg, shape, num, hit]);
      this.cells.push({ index, container, bg, shape, num, hit, size: 0 });
    });

    this.promptText?.setText(promptFor(level.attr));
    this.messageText?.setText("Find the odd one!");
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
    const scale = Phaser.Math.Clamp(Math.min(width / 720, height / 560), 0.62, 1.15);

    const promptSize = Math.max(13, Math.round(18 * scale));
    if (this.promptText) {
      this.promptText
        .setPosition(width / 2, 12)
        .setFontSize(promptSize)
        .setWordWrapWidth(Math.max(220, width - 32));
    }
    const promptHeight = this.promptText?.height ?? 40;

    const footer = Math.max(44, 52 * scale);
    const gridTop = 12 + promptHeight + 10;
    const gridBottom = contentBottom - footer;
    const availableHeight = Math.max(80, gridBottom - gridTop);
    const availableWidth = Math.max(160, width - 32);

    const count = this.session.level.items.length;
    const cols = colsFor(count);
    const rows = Math.ceil(count / cols);
    const gap = Phaser.Math.Clamp(Math.min(availableWidth, availableHeight) * 0.03, 6, 14);
    const cell = Math.max(
      44,
      Math.min(
        (availableWidth - gap * (cols - 1)) / cols,
        (availableHeight - gap * (rows - 1)) / rows,
        160,
      ),
    );
    const boardWidth = cols * cell + gap * (cols - 1);
    const boardHeight = rows * cell + gap * (rows - 1);
    const left = width / 2 - boardWidth / 2;
    const top = gridTop + Math.max(0, (availableHeight - boardHeight) / 2);

    for (const node of this.cells) {
      const col = node.index % cols;
      const row = Math.floor(node.index / cols);
      node.size = cell;
      node.container.setPosition(left + (col + 0.5) * cell, top + (row + 0.5) * cell);
      // Scale the 10x10 hit rectangle so Phaser's input area follows the cell.
      node.hit.setScale(cell / 10);
      this.paintCell(node);
    }

    this.timerWidth = Math.min(boardWidth, 360);
    this.timerHeight = Math.max(6, Math.round(8 * scale));
    const timerY = contentBottom - Math.max(24, footer * 0.55);
    this.timerTrack
      ?.setPosition(width / 2 - this.timerWidth / 2, timerY)
      .setSize(this.timerWidth, this.timerHeight);
    this.timerFill?.setPosition(width / 2 - this.timerWidth / 2, timerY);
    this.timerText
      ?.setPosition(width / 2 + this.timerWidth / 2 + 10, timerY)
      .setFontSize(Math.max(10, Math.round(12 * scale)));
    this.messageText
      ?.setPosition(width / 2, contentBottom - 8)
      .setFontSize(Math.max(10, Math.round(12 * scale)))
      .setWordWrapWidth(Math.max(200, width - 36));

    this.syncTimer();
  }

  private paintCells(): void {
    for (const node of this.cells) this.paintCell(node);
  }

  private paintCell(node: CellNode): void {
    const item = this.session.level.items[node.index];
    if (!item) return;
    const size = node.size;
    if (size <= 0) return;

    const radius = Math.min(20, size * 0.16);
    const reveal = this.session.phase === "reveal" ? this.session.reveal : null;
    const isOdd = node.index === this.session.level.oddIndex;
    const hinting = this.hintIndex === node.index && this.time.now <= this.hintUntil;

    let fill = SURFACE;
    let border = EDGE;
    let borderWidth = Math.max(1, size * 0.012);

    if (reveal) {
      if (node.index === reveal.oddIndex) {
        fill = SUCCESS_SOFT;
        border = SUCCESS;
        borderWidth = Math.max(2, size * 0.026);
      } else if (!reveal.correct && node.index === reveal.picked) {
        fill = DANGER_SOFT;
        border = DANGER;
        borderWidth = Math.max(2, size * 0.026);
      }
    } else if (hinting || (this.xray && isOdd)) {
      border = WARNING;
      borderWidth = Math.max(2, size * 0.024);
    } else if (this.cursor === node.index) {
      fill = ACCENT_SOFT;
      border = ACCENT;
      borderWidth = Math.max(2, size * 0.022);
    }

    node.bg.clear();
    node.bg.fillStyle(fill, 1);
    node.bg.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
    node.bg.lineStyle(borderWidth, border, 1);
    node.bg.strokeRoundedRect(-size / 2, -size / 2, size, size, radius);

    const key = shapeTextureKey(item);
    if (this.textures.exists(key)) {
      const drawSize = size * 0.68 * item.size;
      node.shape.setTexture(key).setVisible(true);
      node.shape.setDisplaySize(drawSize, drawSize);
      node.shape.setFlipX(item.flip);
      node.shape.setRotation(Phaser.Math.DegToRad(item.rot));
    } else {
      node.shape.setVisible(false);
    }

    node.num
      .setText(String(node.index + 1))
      .setFontSize(Math.max(9, Math.round(size * 0.085)))
      .setPosition(-size / 2 + size * 0.06, -size / 2 + size * 0.05);
  }

  private syncTimer(): void {
    const reveal = this.session.phase === "reveal" ? this.session.reveal : null;
    const fraction = reveal ? reveal.fraction : this.session.timeFraction;
    const low = !this.session.frozen && !reveal && this.session.remainingMs <= 5000;
    const color = this.session.frozen
      ? TEXT_MUTED_HEX
      : reveal
        ? reveal.correct
          ? SUCCESS
          : DANGER
        : low
          ? WARNING
          : ACCENT;

    this.timerFill?.setDisplaySize(Math.max(0, this.timerWidth * fraction), this.timerHeight);
    this.timerFill?.setFillStyle(color);
    this.timerText?.setText(
      this.session.frozen ? "FZ" : reveal ? (reveal.correct ? "OK" : "X") : String(this.session.timeLeftSec),
    );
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
      this.messageText?.setText(
        this.session.levelIndex === CAMPAIGN_LEVELS ? "Level 100 cleared!" : "Yes! Great spot.",
      );
    } else {
      this.messageText?.setText("Not that one.");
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

  /* ------------------------------- textures ------------------------------ */

  private ensureTextures(items: readonly OddItem[]): void {
    for (const item of items) {
      const key = shapeTextureKey(item);
      if (this.textures.exists(key) || this.textureRequests.has(key)) continue;
      this.textureRequests.add(key);
      this.textures.addBase64(key, this.svgDataUrl(item));
    }
  }

  private svgDataUrl(item: OddItem): string {
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="256" height="256">` +
      `${shapeSvg(item)}</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(SHAPE_TEXTURE_PREFIX)) return;
    this.paintCells();
  }
}
