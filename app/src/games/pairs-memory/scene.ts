import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { SHAPES, shapeAt } from "./logic";
import { PairsMemorySession, formatTime, type LoseResult, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1020;
const CARD_BACK = tokenColor("color-primary", "dark") ?? 0x4f46e5;
const CARD_BACK_EDGE = tokenColor("color-purple", "dark") ?? 0x312e81;
const CARD_FRONT = tokenColor("color-surface", "dark") ?? 0x0f1a33;
const CARD_MATCHED = tokenColor("color-success", "dark") ?? 0x34d399;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const HINT = tokenColor("color-warning", "dark") ?? 0xfbbf24;
const SHAPE_TEXTURE_PREFIX = "pairs-shape-";

export interface PairsMemorySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CardNode {
  index: number;
  container: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Graphics;
  front: Phaser.GameObjects.Graphics;
  shape: Phaser.GameObjects.Image;
  hit: Phaser.GameObjects.Rectangle;
}

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  card: number;
}

const MISS_DELAY = 750;
const HINT_DURATION = 1200;

function svgDataUrl(body: string): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="192" height="192">${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Phaser view for pairs-memory; all rules live in logic.ts/session.ts. */
export class PairsMemoryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: PairsMemorySceneCallbacks;
  private readonly session: PairsMemorySession;
  private cards: CardNode[] = [];
  private board: BoardMetrics = { left: 0, top: 0, cell: 0, card: 0 };
  private cursor = 0;
  private cursorRect: Phaser.GameObjects.Rectangle | null = null;
  private preview: number[] = [];
  private hintRemaining = 0;
  private missRemaining = 0;
  private peek = false;
  private freezeClock = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: PairsMemorySceneCallbacks = {}) {
    super("pairs-memory");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new PairsMemorySession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.ensureShapeTextures();
    this.cursorRect = this.add.rectangle(0, 0, 10, 10).setStrokeStyle(3, HINT).setFillStyle();
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.textures.off(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    const frozen = this.isFrozen();
    this.session.pause(frozen);
    if (!frozen) {
      this.session.tick();
      this.advanceMiss(delta);
      this.advanceHint(delta);
    }
    this.pollPad();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.restart();
    this.buildBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.next();
    this.buildBoard();
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  togglePeek(): void {
    this.peek = !this.peek;
    this.syncAll();
  }

  isPeek(): boolean {
    return this.peek;
  }

  toggleFreeze(): void {
    this.freezeClock = !this.freezeClock;
  }

  isClockFrozen(): boolean {
    return this.freezeClock;
  }

  addTimeCheat(): void {
    this.session.addTime(30);
  }

  resetMovesCheat(): void {
    this.session.resetMoves();
    this.updateHud();
  }

  matchPairCheat(): void {
    if (this.missRemaining > 0) return;
    if (!this.session.matchPairCheat()) return;
    this.syncAll();
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen() || this.missRemaining > 0 || this.session.over) return;
    const pair = this.session.hintPair();
    if (!pair) return;
    this.preview = [...pair];
    this.hintRemaining = HINT_DURATION;
    for (const index of pair) this.drawCard(this.cardAt(index));
  }

  private isFrozen(): boolean {
    return this.freezeClock || this.shell.isDialogOpen() || this.shell.isPaused();
  }

  private ensureShapeTextures(): void {
    for (const shape of SHAPES) {
      const key = SHAPE_TEXTURE_PREFIX + shape.id;
      if (!this.textures.exists(key)) this.textures.addBase64(key, svgDataUrl(shape.body));
    }
    this.textures.on(Phaser.Textures.Events.ADD, this.handleTextureAdded, this);
  }

  private handleTextureAdded(key: string): void {
    if (!key.startsWith(SHAPE_TEXTURE_PREFIX)) return;
    for (const node of this.cards) {
      const shape = shapeAt(this.session.deck[node.index] ?? 0);
      const texture = SHAPE_TEXTURE_PREFIX + shape.id;
      if (this.textures.exists(texture)) node.shape.setTexture(texture);
    }
  }

  private buildBoard(): void {
    for (const node of this.cards) node.container.destroy();
    this.cards = [];
    this.preview = [];
    this.hintRemaining = 0;
    this.missRemaining = 0;

    for (let index = 0; index < this.session.deck.length; index += 1) {
      const back = this.add.graphics();
      const front = this.add.graphics();
      const shape = this.add.image(0, 0, "__WHITE").setVisible(false);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.flip(index));
      const container = this.add.container(0, 0, [back, front, shape, hit]);
      this.cards.push({ index, container, back, front, shape, hit });
    }

    this.cursor = 0;
    this.layout();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const cols = this.session.cols;
    const rows = this.session.rows;
    const margin = 24;
    const availableWidth = Math.max(60, width - margin * 2);
    const availableHeight = Math.max(60, height - margin * 2);
    const cell = Math.min(availableWidth / cols, availableHeight / rows, 140);
    const boardWidth = cell * cols;
    const boardHeight = cell * rows;
    this.board = {
      left: width / 2 - boardWidth / 2,
      top: height / 2 - boardHeight / 2,
      cell,
      card: Math.max(12, cell - Math.min(10, cell * 0.12)),
    };

    for (const node of this.cards) {
      const col = node.index % cols;
      const row = Math.floor(node.index / cols);
      node.container.setPosition(
        this.board.left + (col + 0.5) * cell,
        this.board.top + (row + 0.5) * cell,
      );
      node.hit.setScale(this.board.card / 10);
      this.drawCard(node);
    }
    if (this.cursorRect) this.children.bringToTop(this.cursorRect);
    this.drawCursor();
  }

  private drawCard(node: CardNode | null | undefined): void {
    if (!node) return;
    const size = this.board.card;
    const radius = Math.min(14, size * 0.16);
    const faceUp = this.isFaceUp(node.index);
    const matched = this.session.matched.includes(node.index);

    node.back.clear().setVisible(!faceUp);
    node.front.clear().setVisible(faceUp);
    node.shape.setVisible(faceUp);

    if (!faceUp) {
      node.back.fillStyle(CARD_BACK, 1);
      node.back.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
      node.back.lineStyle(Math.max(1, size * 0.02), CARD_BACK_EDGE, 1);
      node.back.strokeRoundedRect(-size / 2, -size / 2, size, size, radius);

      const inner = size * 0.17;
      node.back.lineStyle(Math.max(2, size * 0.035), 0xc7d2fe, 1);
      node.back.strokeCircle(0, 0, inner);
      for (let ray = 0; ray < 8; ray += 1) {
        const angle = (ray / 8) * Math.PI * 2;
        const from = inner + size * 0.05;
        const to = inner + size * 0.11;
        node.back.lineBetween(
          Math.cos(angle) * from,
          Math.sin(angle) * from,
          Math.cos(angle) * to,
          Math.sin(angle) * to,
        );
      }
      return;
    }

    node.front.fillStyle(matched ? 0x0f2a1e : CARD_FRONT, 1);
    node.front.fillRoundedRect(-size / 2, -size / 2, size, size, radius);
    node.front.lineStyle(Math.max(2, size * 0.025), matched ? CARD_MATCHED : BORDER, 1);
    node.front.strokeRoundedRect(-size / 2, -size / 2, size, size, radius);

    const shape = shapeAt(this.session.deck[node.index] ?? 0);
    const key = SHAPE_TEXTURE_PREFIX + shape.id;
    if (this.textures.exists(key)) node.shape.setTexture(key);
    node.shape.setDisplaySize(size * 0.62, size * 0.62);
  }

  private isFaceUp(index: number): boolean {
    return (
      this.peek ||
      this.preview.includes(index) ||
      this.session.open.includes(index) ||
      this.session.matched.includes(index)
    );
  }

  private drawCursor(): void {
    const rect = this.cursorRect;
    if (!rect || this.cards.length === 0) return;
    const cols = this.session.cols;
    const col = this.cursor % cols;
    const row = Math.floor(this.cursor / cols);
    rect.setPosition(
      this.board.left + (col + 0.5) * this.board.cell,
      this.board.top + (row + 0.5) * this.board.cell,
    );
    rect.setSize(this.board.card + 8, this.board.card + 8);
  }

  private syncAll(): void {
    for (const node of this.cards) this.drawCard(node);
    this.drawCursor();
  }

  private cardAt(index: number): CardNode | null {
    return this.cards[index] ?? null;
  }

  private flip(index: number): void {
    if (this.isFrozen() || this.missRemaining > 0) return;
    const event = this.session.flip(index);
    this.cursor = index;

    if (event === "already" || event === "locked") {
      const node = this.cardAt(index);
      if (node) {
        this.tweens.add({
          targets: node.container,
          x: node.container.x - 6,
          duration: 50,
          yoyo: true,
          repeat: 2,
        });
      }
      this.drawCursor();
      return;
    }

    this.drawCard(this.cardAt(index));
    this.drawCursor();

    if (event === "miss") {
      this.missRemaining = MISS_DELAY;
      this.drawCard(this.cardAt(this.session.open[0] ?? index));
      this.drawCard(this.cardAt(this.session.open[1] ?? index));
    } else if (event === "match" || event === "win") {
      for (const matchedIndex of this.session.matched) this.drawCard(this.cardAt(matchedIndex));
      const node = this.cardAt(index);
      if (node) {
        this.tweens.add({
          targets: node.container,
          scaleX: 1.08,
          scaleY: 1.08,
          duration: 120,
          yoyo: true,
        });
      }
    }
  }

  private advanceMiss(delta: number): void {
    if (this.missRemaining <= 0) return;
    this.missRemaining -= delta;
    if (this.missRemaining > 0) return;
    this.missRemaining = 0;
    const missed = [...this.session.open];
    this.session.resolveMiss();
    for (const index of missed) this.drawCard(this.cardAt(index));
    this.updateHud();
  }

  private advanceHint(delta: number): void {
    if (this.hintRemaining <= 0) return;
    this.hintRemaining -= delta;
    if (this.hintRemaining > 0) return;
    this.hintRemaining = 0;
    const previous = this.preview;
    this.preview = [];
    for (const index of previous) this.drawCard(this.cardAt(index));
  }

  private moveCursor(dx: number, dy: number): void {
    const cols = this.session.cols;
    const rows = this.session.rows;
    const col = Phaser.Math.Clamp((this.cursor % cols) + dx, 0, cols - 1);
    const row = Phaser.Math.Clamp(Math.floor(this.cursor / cols) + dy, 0, rows - 1);
    this.cursor = row * cols + col;
    this.drawCursor();
  }

  private pollPad(): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      flip: this.shell.consumePress(0, "flip"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.flip) this.flip(this.cursor);
    if (pressed.hint) this.hint();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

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
    if (event.code === "Enter") {
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        event.preventDefault();
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        event.preventDefault();
        return;
      }
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        this.flip(this.cursor);
        event.preventDefault();
      }
      return;
    }
    if (this.isFrozen()) return;

    if (/^[0-9]$/.test(event.key)) {
      const digit = Number(event.key);
      const index = digit === 0 ? 9 : digit - 1;
      if (index < this.cards.length) this.flip(index);
      event.preventDefault();
      return;
    }

    if (event.code === "ArrowLeft") {
      this.moveCursor(-1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(0, -1);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(0, 1);
      event.preventDefault();
    } else if (event.code === "Space") {
      this.flip(this.cursor);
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

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelIndex > 100 ? `E${session.levelIndex}` : String(session.levelIndex));
    this.shell.setChip("pairs", `${session.pairsMatched}/${session.pairsTotal}`);
    this.shell.setChip("moves", `${session.moves}/${session.moveLimit}`);
    this.shell.setChip("time", `${session.timeLeft}s`);
    const best = session.best;
    this.shell.setChip("best", best ? `${best.moves}mv ${formatTime(best.timeSec)}` : "—");
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const title = result.level >= CAMPAIGN_LEVELS ? "Level cleared!" : "Level complete!";
      const unlocked = result.level === CAMPAIGN_LEVELS ? " Endless levels unlocked from 101." : "";
      const best = result.best ? " New best!" : "";
      const cheat = result.cheated ? " Cheat used: progress was not saved." : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)}.` +
          `${best}${cheat}${unlocked}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    this.syncAll();
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      this.shell.showDialog("result", {
        title: "Level failed",
        body: `${result.reason} Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)}.`,
        actions: [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
