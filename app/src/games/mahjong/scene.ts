/*
 * Phaser view for Mahjong Solitaire. Rules, dealing and campaign state live
 * in logic.ts/session.ts; this file draws the stacked tile board and turns
 * pointer, keyboard and pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  allPairs,
  freeIndexes,
  type MahjongPosition,
  type MahjongTile,
  symbolKind,
  symbolNumber,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MahjongSession, formatTime, levelLabel, type PickOutcome, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;

const TILE_W = 46;
const TILE_H = 56;
const HALF_W = 23;
const HALF_H = 28;
const LAYER_X = 5;
const LAYER_Y = 6;

const FACE = 0xf8fafc;
const FACE_SHADOW = 0x0b1220;
const FACE_EDGE = 0xcbd5e1;
const SELECT_EDGE = 0x0f172a;
const REVEAL_EDGE = 0xa5b4fc;
const HINT_EDGE = 0x059669;
const CURSOR_EDGE = 0x64748b;
const DOT_COLOR = 0x4f46e5;
const BAMBOO_COLOR = 0x059669;
const DOT_TEXT = "#4f46e5";
const BAMBOO_TEXT = "#059669";

type Pip = readonly [number, number];

const DOT_PIPS: Readonly<Record<number, readonly Pip[]>> = {
  1: [[23, 28]],
  2: [[23, 15], [23, 41]],
  3: [[13, 15], [23, 28], [33, 41]],
  4: [[13, 15], [33, 15], [13, 41], [33, 41]],
  5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
  6: [[13, 15], [33, 15], [13, 28], [33, 28], [13, 41], [33, 41]],
  7: [[13, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [33, 41]],
  8: [[13, 11], [33, 11], [13, 22], [33, 22], [13, 34], [33, 34], [13, 45], [33, 45]],
  9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
};

const BAMBOO_PIPS: Readonly<Record<number, readonly Pip[]>> = {
  1: [[23, 28]],
  2: [[23, 15], [23, 41]],
  3: [[23, 15], [13, 41], [33, 41]],
  4: [[13, 15], [33, 15], [13, 41], [33, 41]],
  5: [[13, 15], [33, 15], [23, 28], [13, 41], [33, 41]],
  6: [[13, 15], [23, 15], [33, 15], [13, 41], [23, 41], [33, 41]],
  7: [[23, 12], [13, 28], [23, 28], [33, 28], [13, 44], [23, 44], [33, 44]],
  8: [[13, 11], [33, 11], [13, 23], [33, 23], [13, 35], [33, 35], [13, 47], [33, 47]],
  9: [[13, 15], [23, 15], [33, 15], [13, 28], [23, 28], [33, 28], [13, 41], [23, 41], [33, 41]],
};

interface TileFlags {
  free: boolean;
  selected: boolean;
  hint: boolean;
  reveal: boolean;
  cursor: boolean;
}

interface TileNode {
  root: Phaser.GameObjects.Container;
  fx: Phaser.GameObjects.Container;
  graphics: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
}

interface BoardTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface MahjongSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MahjongScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MahjongSceneHooks;
  private readonly session: MahjongSession;

  private boardBg: Phaser.GameObjects.Graphics | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private readonly tileNodes = new Map<string, TileNode>();
  private transform: BoardTransform = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    minX: 0,
    minY: 0,
    maxX: TILE_W,
    maxY: TILE_H,
  };

  private cursorId: string | null = null;
  private hintIds: string[] = [];
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: MahjongSceneHooks) {
    super("mahjong");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MahjongSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.graphics().setDepth(0);
    this.boardLayer = this.add.container(0, 0).setDepth(1);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.rebuildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.updateHud();
  }

  update(): void {
    this.session.pause(this.shell.isPaused() || this.shell.isDialogOpen());
    this.session.tick();

    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.moveCursor(direction);
    }
    if (this.shell.consumePress(0, "act")) this.pickCursor();
    if (this.shell.consumePress(0, "hint")) this.hintCheat();
    if (this.shell.consumePress(0, "shuffle")) this.shuffleCheat();
  }

  /* ------------------------------ public actions ----------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuildBoard();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuildBoard();
    this.updateHud();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const ids = this.session.hint();
    if (!ids || ids.length === 0) return;
    this.showHint(ids);
  }

  shuffleCheat(): void {
    if (this.isFrozen()) return;
    if (!this.session.shuffle()) return;
    this.rebuildBoard();
  }

  toggleInfiniteCheat(): boolean {
    const on = this.session.toggleInfinite();
    this.updateHud();
    return on;
  }

  toggleRevealCheat(): boolean {
    const on = this.session.toggleReveal();
    this.refreshStates();
    return on;
  }

  sweepCheat(): void {
    if (this.isFrozen()) return;
    if (this.session.sweep()) this.rebuildBoard();
  }

  get infiniteEnabled(): boolean {
    return this.session.cheats.infinite;
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  /* -------------------------------- lifecycle -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.moveCursor("up"));
    keyboard?.on("keydown-DOWN", () => this.moveCursor("down"));
    keyboard?.on("keydown-LEFT", () => this.moveCursor("left"));
    keyboard?.on("keydown-RIGHT", () => this.moveCursor("right"));
    keyboard?.on("keydown-ENTER", () => this.pickCursor());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.pickCursor();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.hintCheat());
    keyboard?.on("keydown-S", () => this.shuffleCheat());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  /* --------------------------------- board ---------------------------------- */

  private baseTopLeft(position: MahjongPosition): { x: number; y: number } {
    return {
      x: position.col * HALF_W - position.layer * LAYER_X,
      y: position.row * HALF_H - position.layer * LAYER_Y,
    };
  }

  private computeTransform(): void {
    const { width, height } = this.scale;
    const positions = [...this.session.level.layout, ...this.session.tiles];
    let minX = Number.POSITIVE_INFINITY;
    let minY = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    let maxY = Number.NEGATIVE_INFINITY;
    for (const position of positions) {
      const topLeft = this.baseTopLeft(position);
      minX = Math.min(minX, topLeft.x);
      minY = Math.min(minY, topLeft.y);
      maxX = Math.max(maxX, topLeft.x + TILE_W);
      maxY = Math.max(maxY, topLeft.y + TILE_H);
    }
    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      minX = 0;
      minY = 0;
      maxX = TILE_W;
      maxY = TILE_H;
    }
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    const margin = 20;
    const scale = Math.max(
      0.25,
      Math.min((width - margin * 2) / spanX, (height - margin * 2) / spanY, 2.4),
    );
    this.transform = {
      scale,
      offsetX: (width - spanX * scale) / 2 - minX * scale,
      offsetY: (height - spanY * scale) / 2 - minY * scale,
      minX,
      minY,
      maxX,
      maxY,
    };
  }

  private drawBoardBackground(): void {
    const graphics = this.boardBg;
    if (!graphics) return;
    const { scale, offsetX, offsetY, minX, minY, maxX, maxY } = this.transform;
    const left = minX * scale + offsetX - 12;
    const top = minY * scale + offsetY - 12;
    const width = (maxX - minX) * scale + 24;
    const height = (maxY - minY) * scale + 24;
    graphics.clear();
    graphics.fillStyle(PANEL, 0.72);
    graphics.fillRoundedRect(left, top, width, height, 14);
    graphics.lineStyle(1, EDGE, 0.9);
    graphics.strokeRoundedRect(left, top, width, height, 14);
  }

  private layout(): void {
    this.computeTransform();
    this.drawBoardBackground();
    const { scale, offsetX, offsetY } = this.transform;
    for (const [id, node] of this.tileNodes) {
      const tile = this.session.tiles.find((entry) => entry.id === id);
      if (!tile) continue;
      const topLeft = this.baseTopLeft(tile);
      node.root.setPosition(topLeft.x * scale + offsetX, topLeft.y * scale + offsetY);
      node.root.setScale(scale);
    }
    this.positionToast();
  }

  private rebuildBoard(): void {
    this.clearHint();
    for (const node of this.tileNodes.values()) node.root.destroy(true);
    this.tileNodes.clear();
    this.computeTransform();
    this.drawBoardBackground();

    const ordered = [...this.session.tiles].sort(
      (a, b) => a.layer - b.layer || a.row - b.row || a.col - b.col,
    );
    for (const tile of ordered) this.createTile(tile);
    this.refreshStates();
    this.positionToast();
  }

  private createTile(tile: MahjongTile): void {
    const graphics = this.add.graphics();
    const label = this.add
      .text(4, 5, "", { fontFamily: "monospace", fontSize: "8px", fontStyle: "bold", color: DOT_TEXT })
      .setOrigin(0, 0);
    const fx = this.add.container(0, 0, [graphics, label]);
    const root = this.add.container(0, 0, [fx]);

    const { scale, offsetX, offsetY } = this.transform;
    const topLeft = this.baseTopLeft(tile);
    root.setPosition(topLeft.x * scale + offsetX, topLeft.y * scale + offsetY);
    root.setScale(scale);

    graphics.setInteractive(
      new Phaser.Geom.Rectangle(0, 0, TILE_W, TILE_H),
      Phaser.Geom.Rectangle.Contains,
    );
    graphics.on("pointerdown", () => this.onTileTap(tile.id));

    this.boardLayer?.add(root);
    this.tileNodes.set(tile.id, { root, fx, graphics, label });
  }

  private drawTile(graphics: Phaser.GameObjects.Graphics, tile: MahjongTile, flags: TileFlags): void {
    graphics.clear();
    graphics.fillStyle(FACE_SHADOW, 0.85);
    graphics.fillRoundedRect(3, 4, TILE_W, TILE_H, 6);
    graphics.fillStyle(FACE, 1);
    graphics.fillRoundedRect(0, 0, TILE_W, TILE_H, 6);

    const edge = flags.hint
      ? HINT_EDGE
      : flags.selected
        ? SELECT_EDGE
        : flags.reveal
          ? REVEAL_EDGE
          : flags.cursor
            ? CURSOR_EDGE
            : FACE_EDGE;
    graphics.lineStyle(flags.selected || flags.hint ? 2.4 : 1.4, edge, 1);
    graphics.strokeRoundedRect(0, 0, TILE_W, TILE_H, 6);
    if (flags.cursor && !flags.selected) {
      graphics.lineStyle(1.2, CURSOR_EDGE, 0.9);
      graphics.strokeRoundedRect(3.5, 3.5, TILE_W - 7, TILE_H - 7, 4);
    }

    const number = symbolNumber(tile.sym);
    const dot = symbolKind(tile.sym) === "dot";
    const color = dot ? DOT_COLOR : BAMBOO_COLOR;
    graphics.fillStyle(color, 1);
    if (dot) {
      const radius = number === 1 ? 8 : number >= 8 ? 3.6 : 4.2;
      for (const [x, y] of DOT_PIPS[number] ?? []) graphics.fillCircle(x, y, radius);
    } else {
      const height = number === 1 ? 20 : number <= 4 ? 13 : number === 6 ? 13 : number >= 8 ? 9 : number === 5 ? 12 : 10;
      const width = number === 1 ? 6 : 5;
      for (const [x, y] of BAMBOO_PIPS[number] ?? []) {
        graphics.fillRoundedRect(x - width / 2, y - height / 2, width, height, 2);
      }
    }
  }

  private refreshStates(): void {
    const free = new Set(freeIndexes(this.session.tiles));
    if (this.cursorId === null || !this.session.tiles.some((tile, index) => tile.id === this.cursorId && free.has(index))) {
      const first = [...free][0];
      this.cursorId = first === undefined ? null : (this.session.tiles[first]?.id ?? null);
    }

    const reveal = new Set<number>();
    if (this.session.cheats.reveal) {
      for (const [a, b] of allPairs(this.session.tiles)) {
        reveal.add(a);
        reveal.add(b);
      }
    }
    const selectedIndex =
      this.session.selectedId === null
        ? -1
        : this.session.tiles.findIndex((tile) => tile.id === this.session.selectedId);

    this.session.tiles.forEach((tile, index) => {
      const node = this.tileNodes.get(tile.id);
      if (!node) return;
      const isFree = free.has(index);
      const flags: TileFlags = {
        free: isFree,
        selected: index === selectedIndex,
        hint: this.hintIds.includes(tile.id),
        reveal: reveal.has(index) && index !== selectedIndex,
        cursor: this.cursorId === tile.id && isFree && index !== selectedIndex,
      };
      this.drawTile(node.graphics, tile, flags);
      node.label.setText(String(symbolNumber(tile.sym)));
      node.label.setColor(symbolKind(tile.sym) === "dot" ? DOT_TEXT : BAMBOO_TEXT);
      node.fx.setY(flags.selected ? -3 : 0);
      node.root.setAlpha(isFree ? 1 : 0.42);
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private onTileTap(id: string): void {
    if (this.isFrozen()) return;
    this.cursorId = id;
    const before = new Map(this.session.tiles.map((tile) => [tile.id, tile] as const));
    const outcome = this.session.pick(id);
    this.applyOutcome(outcome, before);
  }

  private applyOutcome(outcome: PickOutcome, before: ReadonlyMap<string, MahjongTile>): void {
    switch (outcome.type) {
      case "match": {
        for (const id of outcome.ids) {
          const tile = before.get(id);
          if (tile) this.spawnGhost(tile);
        }
        this.rebuildBoard();
        if (outcome.repacked) this.toast("Remaining tiles were repacked.");
        else if (outcome.rescued) this.toast("No pairs left - the board was reshuffled.");
        break;
      }
      case "miss":
        this.shakeIds(outcome.ids);
        this.refreshStates();
        break;
      case "blocked":
        this.shakeIds([outcome.id]);
        break;
      case "select":
      case "deselect":
        this.refreshStates();
        break;
      default:
        break;
    }
  }

  private spawnGhost(tile: MahjongTile): void {
    const node = this.tileNodes.get(tile.id);
    if (!node) return;
    const graphics = this.add.graphics();
    this.drawTile(graphics, tile, {
      free: true,
      selected: false,
      hint: false,
      reveal: false,
      cursor: false,
    });
    const fx = this.add.container(0, 0, [graphics]);
    const root = this.add.container(node.root.x, node.root.y, [fx]);
    root.setScale(node.root.scaleX);
    this.boardLayer?.add(root);
    this.tweens.add({
      targets: fx,
      alpha: 0,
      y: -8,
      duration: 300,
      ease: "Power2",
      onComplete: () => root.destroy(true),
    });
  }

  private shakeIds(ids: readonly string[]): void {
    for (const id of ids) {
      const node = this.tileNodes.get(id);
      if (!node) continue;
      this.tweens.killTweensOf(node.fx);
      node.fx.setX(0);
      this.tweens.add({
        targets: node.fx,
        x: -3,
        duration: 60,
        yoyo: true,
        repeat: 3,
        onComplete: () => node.fx.setX(0),
      });
    }
  }

  private moveCursor(direction: "up" | "down" | "left" | "right"): void {
    if (this.isFrozen() || this.session.tiles.length === 0) return;
    const free = freeIndexes(this.session.tiles);
    if (free.length === 0) return;

    const cursorIndex = this.session.tiles.findIndex((tile) => tile.id === this.cursorId);
    const first = free[0];
    if (cursorIndex < 0 || !free.includes(cursorIndex)) {
      this.cursorId = first === undefined ? null : (this.session.tiles[first]?.id ?? null);
      this.refreshStates();
      return;
    }

    const center = (tile: MahjongTile): { x: number; y: number } => {
      const topLeft = this.baseTopLeft(tile);
      return { x: topLeft.x + TILE_W / 2, y: topLeft.y + TILE_H / 2 };
    };
    const current = this.session.tiles[cursorIndex];
    if (!current) return;
    const origin = center(current);

    let best = -1;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const index of free) {
      if (index === cursorIndex) continue;
      const tile = this.session.tiles[index];
      if (!tile) continue;
      const point = center(tile);
      const dx = point.x - origin.x;
      const dy = point.y - origin.y;
      let along: number;
      let perpendicular: number;
      if (direction === "left") {
        along = -dx;
        perpendicular = Math.abs(dy);
      } else if (direction === "right") {
        along = dx;
        perpendicular = Math.abs(dy);
      } else if (direction === "up") {
        along = -dy;
        perpendicular = Math.abs(dx);
      } else {
        along = dy;
        perpendicular = Math.abs(dx);
      }
      if (along <= 4) continue;
      const score = along + 2 * perpendicular;
      if (score < bestScore) {
        bestScore = score;
        best = index;
      }
    }
    if (best >= 0) {
      this.cursorId = this.session.tiles[best]?.id ?? this.cursorId;
      this.refreshStates();
    }
  }

  private pickCursor(): void {
    if (this.isFrozen() || this.cursorId === null) return;
    this.onTileTap(this.cursorId);
  }

  /* --------------------------------- effects --------------------------------- */

  private showHint(ids: string[]): void {
    this.clearHint();
    this.hintIds = ids;
    this.refreshStates();
    for (const id of ids) {
      const node = this.tileNodes.get(id);
      if (!node) continue;
      this.hintTweens.push(
        this.tweens.add({
          targets: node.fx,
          alpha: 0.45,
          duration: 220,
          yoyo: true,
          repeat: 3,
          onComplete: () => node.fx.setAlpha(1),
        }),
      );
    }
    this.hintTimer = this.time.delayedCall(2100, () => {
      this.clearHint();
      this.refreshStates();
    });
  }

  private clearHint(): void {
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    for (const tween of this.hintTweens) tween.stop();
    this.hintTweens = [];
    for (const node of this.tileNodes.values()) node.fx.setAlpha(1);
    this.hintIds = [];
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text || !message) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 18);
  }

  /* ---------------------------------- HUD ------------------------------------ */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("tiles", String(session.tiles.length));
    this.shell.setChip("pairs", String(session.pairs));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("hints", session.cheats.infinite ? "\u221e" : String(session.hintsLeft));
    this.shell.setChip("shuffles", session.cheats.infinite ? "\u221e" : String(session.shufflesLeft));
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const level = result.level;
    this.time.delayedCall(420, () => {
      if (!this.session.over || this.session.levelIndex !== level) return;
      const title = result.won
        ? result.cheated
          ? "Board cleared with cheats"
          : result.best
            ? "New best!"
            : "Board cleared!"
        : "No moves left";
      const cheatNote = result.cheated ? " Cheat run - progress was not saved." : "";
      const campaignNote =
        result.won && level === CAMPAIGN_LEVELS ? " Campaign complete - endless levels unlocked!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${level} \u00b7 ${result.name} \u00b7 score ${result.score} \u00b7 best ${this.session.best} \u00b7 ` +
          `${result.moves} moves \u00b7 ${formatTime(result.timeSec)}.${cheatNote}${campaignNote}`,
        actions: result.won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
            ]
          : [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }
}
