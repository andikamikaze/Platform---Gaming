import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { type Direction } from "./logic";
import { SlidingPuzzleSession, formatTime, type WinResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const BOARD = tokenColor("color-surface", "dark") ?? 0x171b23;
const TILE = tokenColor("color-border", "dark") ?? 0x2b3340;
const TILE_CORRECT = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const TILE_HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark");

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

interface TileNode {
  container: Phaser.GameObjects.Container;
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
}

/** Phaser view for sliding-puzzle; all rules live in logic.ts/session.ts. */
export class SlidingPuzzleScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly session: SlidingPuzzleSession;
  private boardBg: Phaser.GameObjects.Rectangle | null = null;
  private tilesLayer: Phaser.GameObjects.Container | null = null;
  private readonly tileNodes = new Map<number, TileNode>();
  private boardOrigin: BoardOrigin = { left: 0, top: 0, cell: 64 };
  private hintTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell) {
    super("sliding-puzzle");
    this.shell = shell;
    this.session = new SlidingPuzzleSession({
      onWin: (result) => this.handleWin(result),
      onHud: () => this.updateHud(),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.boardBg = this.add.rectangle(0, 0, 10, 10, BOARD).setStrokeStyle(1, BORDER);
    this.tilesLayer = this.add.container(0, 0);
    this.buildTiles();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
    });
  }

  update(): void {
    this.session.tick();
    for (const direction of ["up", "down", "left", "right"] as const) {
      if (this.shell.consumePress(0, direction)) this.tryDirection(direction);
    }
  }

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", () => this.tryDirection("up"));
    keyboard?.on("keydown-DOWN", () => this.tryDirection("down"));
    keyboard?.on("keydown-LEFT", () => this.tryDirection("left"));
    keyboard?.on("keydown-RIGHT", () => this.tryDirection("right"));
    keyboard?.on("keydown-R", () => this.restartLevel());
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
  }

  private tryDirection(direction: Direction): void {
    const value = this.session.moveDirection(direction);
    if (value === null) return;
    this.animateTile(value);
    this.updateTileColors();
    this.updateHud();
  }

  private tryMoveValue(value: number): void {
    const index = this.session.tiles.indexOf(value);
    if (index < 0 || !this.session.move(index)) return;
    this.animateTile(value);
    this.updateTileColors();
    this.updateHud();
  }

  private buildTiles(): void {
    this.tilesLayer?.removeAll(true);
    this.tileNodes.clear();
    const size = this.session.size;

    for (let value = 1; value < size * size; value += 1) {
      const rect = this.add.rectangle(0, 0, 10, 10, TILE).setStrokeStyle(1, BORDER);
      const label = this.add
        .text(0, 0, String(value), {
          fontFamily: "monospace",
          fontSize: "16px",
          fontStyle: "bold",
          color: TEXT,
        })
        .setOrigin(0.5);
      const container = this.add.container(0, 0, [rect, label]);
      rect.setInteractive({ useHandCursor: true }).on("pointerdown", () => this.tryMoveValue(value));
      this.tilesLayer?.add(container);
      this.tileNodes.set(value, { container, rect, label });
    }
  }

  private layout(): void {
    const { width, height } = this.scale;
    const boardSize = Math.max(120, Math.min(width - 24, height - 24, 640));
    const cell = boardSize / this.session.size;
    this.boardOrigin = {
      left: width / 2 - boardSize / 2,
      top: height / 2 - boardSize / 2,
      cell,
    };
    this.boardBg?.setPosition(width / 2, height / 2).setSize(boardSize, boardSize);

    for (const [value, node] of this.tileNodes) {
      const center = this.cellCenter(this.session.tiles.indexOf(value));
      node.container.setPosition(center.x, center.y);
      node.rect.setSize(cell - 6, cell - 6);
      node.label.setFontSize(Math.max(11, Math.floor(cell * 0.38)));
    }
    this.updateTileColors();
  }

  private cellCenter(index: number): { x: number; y: number } {
    const { left, top, cell } = this.boardOrigin;
    const size = this.session.size;
    return {
      x: left + ((index % size) + 0.5) * cell,
      y: top + (Math.floor(index / size) + 0.5) * cell,
    };
  }

  private animateTile(value: number): void {
    const node = this.tileNodes.get(value);
    if (!node) return;
    const center = this.cellCenter(this.session.tiles.indexOf(value));
    this.tweens.add({
      targets: node.container,
      x: center.x,
      y: center.y,
      duration: 120,
      ease: "Power2",
    });
  }

  private refreshPositions(): void {
    for (const [value, node] of this.tileNodes) {
      const center = this.cellCenter(this.session.tiles.indexOf(value));
      node.container.setPosition(center.x, center.y);
    }
  }

  private updateTileColors(): void {
    for (const [value, node] of this.tileNodes) {
      const index = this.session.tiles.indexOf(value);
      node.rect.setFillStyle(index === value - 1 ? TILE_CORRECT : TILE);
    }
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", String(session.levelIndex));
    this.shell.setChip("moves", String(session.moves));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("score", String(session.score));
    const best = session.best;
    this.shell.setChip("best", best ? `${best.moves} mv` : "—");
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    this.time.delayedCall(400, () => {
      const title = result.cheated
        ? "Solved with cheat"
        : result.level >= CAMPAIGN_LEVELS
          ? "Campaign complete!"
          : "Level complete";
      const suffix = result.cheated ? " Progress was not saved." : result.best ? " New best!" : "";
      this.shell.showDialog("result", {
        title,
        body:
          `Level ${result.level} · ${result.moves} moves · ${formatTime(result.timeSec)} · ` +
          `score ${result.score}.${suffix}`,
        actions: [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ],
      });
    });
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.rebuild();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  solveCheat(): void {
    this.session.solveCheat();
    this.refreshPositions();
    this.updateTileColors();
    this.updateHud();
  }

  shuffleCheat(): void {
    this.session.shuffleCheat();
    this.rebuild();
  }

  resetTimeCheat(): void {
    this.session.resetTime();
    this.updateHud();
  }

  hint(): void {
    const value = this.session.hint();
    if (value === null) return;
    const node = this.tileNodes.get(value);
    if (!node) return;
    this.hintTween?.stop();
    node.rect.setFillStyle(TILE_HINT);
    this.hintTween = this.tweens.add({
      targets: node.rect,
      alpha: 0.35,
      duration: 160,
      yoyo: true,
      repeat: 3,
      onComplete: () => {
        node.rect.setAlpha(1);
        this.updateTileColors();
      },
    });
  }

  private rebuild(): void {
    this.buildTiles();
    this.layout();
    this.updateHud();
  }
}
