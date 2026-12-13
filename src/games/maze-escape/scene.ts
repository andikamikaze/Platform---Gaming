import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { type Direction, DIRECTION_ORDER, type Point, shortestPath } from "./logic";
import {
  type CheatKey,
  type LoseResult,
  MazeSession,
  type ToastTone,
  type WinResult,
  formatTime,
  levelLabel,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const FLOOR = tokenColor("color-surface-muted", "dark") ?? 0x1a2230;
const FLOOR_ALT = tokenColor("color-surface", "dark") ?? 0x151c27;
const WALL = tokenColor("color-border", "dark") ?? 0x2b3340;
const WALL_EDGE = tokenColor("color-bg", "dark") ?? 0x0b1120;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x38bdf8;
const GOLD = tokenColor("color-warning", "dark") ?? 0xf0b357;
const GEM = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xef4444;

const GHOST_COLORS = [0xe11d48, 0xf43f5e, 0xf97316, 0xfb7185, 0xdc2626, 0xef4444];
const TOAST_COLORS: Record<ToastTone, number> = {
  info: 0x64748b,
  danger: DANGER,
  gold: GOLD,
  gem: GEM,
  cheat: 0x818cf8,
};

interface BoardOrigin {
  left: number;
  top: number;
  cell: number;
}

export interface MazeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for maze-escape; rules and campaign state live in logic/session. */
export class MazeEscapeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MazeSceneHooks;
  private readonly session: MazeSession;

  private floorLayer: Phaser.GameObjects.Graphics | null = null;
  private wallLayer: Phaser.GameObjects.Graphics | null = null;
  private decorLayer: Phaser.GameObjects.Container | null = null;
  private ghostLayer: Phaser.GameObjects.Container | null = null;
  private fogLayer: Phaser.GameObjects.Graphics | null = null;
  private pathLayer: Phaser.GameObjects.Graphics | null = null;
  private playerLayer: Phaser.GameObjects.Container | null = null;
  private cursorLayer: Phaser.GameObjects.Graphics | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private playerNode: Phaser.GameObjects.Container | null = null;
  private readonly ghostNodes = new Map<number, Phaser.GameObjects.Container>();
  private readonly ghostCells = new Map<number, Point>();

  private origin: BoardOrigin = { left: 0, top: 0, cell: 32 };
  private readonly held: Direction[] = [];
  private readonly clearHeld = (): void => {
    this.held.length = 0;
  };
  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hintPath: Point[] = [];
  private hintUntil = 0;
  private hintTween: Phaser.Tweens.Tween | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private lastPlayerCell = "";
  private lastDecorKey = "";
  private lastFogKey = "";
  private lastPathKey = "";
  private lastSecond = -1;
  private shieldRing: Phaser.GameObjects.Arc | null = null;

  constructor(shell: GameShell, hooks: MazeSceneHooks) {
    super("maze-escape");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MazeSession({
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
      onHud: () => this.updateHud(),
      onToast: (message, tone) => this.showToast(message, tone),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.floorLayer = this.add.graphics();
    this.wallLayer = this.add.graphics();
    this.decorLayer = this.add.container(0, 0);
    this.ghostLayer = this.add.container(0, 0);
    this.fogLayer = this.add.graphics();
    this.pathLayer = this.add.graphics();
    this.playerLayer = this.add.container(0, 0);
    this.cursorLayer = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: "#ffffff",
        align: "center",
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.bindInput();
    window.addEventListener("blur", this.clearHeld);
    this.scale.on("resize", this.rebuild, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      window.removeEventListener("blur", this.clearHeld);
      this.scale.off("resize", this.rebuild, this);
      this.input.keyboard?.removeAllListeners();
    });

    this.rebuild();
  }

  update(time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;

    if (this.shell.consumePress(0, "hint")) this.hint();
    for (const direction of DIRECTION_ORDER) {
      if (this.shell.isControlDown(0, direction)) this.tryMove(direction);
    }

    for (const direction of [...this.held]) this.tryMove(direction);

    this.session.tick(delta);
    this.syncGhosts();
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(time);
    this.syncTimer();
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const keys: ReadonlyArray<readonly [string, Direction]> = [
      ["UP", "up"],
      ["DOWN", "down"],
      ["LEFT", "left"],
      ["RIGHT", "right"],
      ["W", "up"],
      ["S", "down"],
      ["A", "left"],
      ["D", "right"],
    ];
    for (const [key, direction] of keys) {
      keyboard?.on(`keydown-${key}`, () => this.pressKey(direction));
      keyboard?.on(`keyup-${key}`, () => this.releaseKey(direction));
    }
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.status === "won") this.nextLevel();
    });
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
    this.input.on("pointermove", this.onPointerMove, this);
  }

  private pressKey(direction: Direction): void {
    const index = this.held.indexOf(direction);
    if (index >= 0) this.held.splice(index, 1);
    this.held.push(direction);
    this.tryMove(direction);
  }

  private releaseKey(direction: Direction): void {
    const index = this.held.indexOf(direction);
    if (index >= 0) this.held.splice(index, 1);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isFrozen()) return;
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id || this.isFrozen()) return;

    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 24) {
      const direction: Direction =
        Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : dy > 0 ? "down" : "up";
      this.session.run(direction);
      return;
    }

    const cell = this.cellFrom(pointer.x, pointer.y);
    if (cell) this.session.walkTo(cell);
  }

  private onPointerCancel(): void {
    this.pointerStart = null;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    const graphics = this.cursorLayer;
    if (!graphics) return;
    graphics.clear();
    if (this.isFrozen()) return;
    const cell = this.cellFrom(pointer.x, pointer.y);
    if (!cell) return;
    if (this.session.maze.grid[cell.y]?.[cell.x] !== 0) return;
    if (!this.session.cheats.map && !this.session.explored[cell.y]?.[cell.x]) return;
    const { left, top, cell: size } = this.origin;
    graphics.lineStyle(2, ACCENT, 0.5);
    graphics.strokeRoundedRect(left + cell.x * size + 3, top + cell.y * size + 3, size - 6, size - 6, 6);
  }

  private tryMove(direction: Direction): void {
    if (this.isFrozen()) return;
    this.session.cancelAuto();
    if (!this.session.move(direction)) return;
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(this.now());
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  /* ------------------------------ public actions ----------------------------- */

  get cheatState(): Readonly<Record<CheatKey, boolean>> {
    return this.session.cheats;
  }

  get cheatUses(): number {
    return this.session.cheatUses;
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

  newRun(): void {
    this.shell.hideDialog("result");
    this.session.newRun();
    this.rebuild();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.clearHeld();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    if (key === "wallhack") this.wallLayer?.setAlpha(on ? 0.35 : 1);
    if (key === "map") this.syncFog(true);
    if (key === "freezeghosts") {
      for (const node of this.ghostNodes.values()) node.setAlpha(on ? 0.45 : 1);
    }
    if (key === "shield") this.shieldRing?.setVisible(on);
    if (key === "path") this.syncPath(this.now(), true);
    this.updateHud();
    return on;
  }

  disableCheats(): void {
    this.session.disableCheats();
    this.wallLayer?.setAlpha(1);
    this.shieldRing?.setVisible(false);
    for (const node of this.ghostNodes.values()) node.setAlpha(1);
    this.syncFog(true);
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  collectGemsCheat(): void {
    this.session.collectAllGems();
    this.syncEntities();
    this.updateHud();
  }

  warpCheat(): void {
    this.session.warpToExit();
    this.syncPlayer();
    this.syncEntities();
    this.syncFog();
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  hint(): void {
    if (this.isFrozen()) return;
    this.hintPath = this.session.hintPath();
    if (this.hintPath.length === 0) {
      this.showToast("No hint available", "info");
      return;
    }
    this.hintUntil = this.now() + 2600;
    this.syncPath(this.now(), true);
    const layer = this.pathLayer;
    if (!layer) return;
    this.hintTween?.stop();
    layer.setAlpha(1);
    this.hintTween = this.tweens.add({
      targets: layer,
      alpha: 0.3,
      duration: 240,
      yoyo: true,
      repeat: 4,
      onComplete: () => layer.setAlpha(1),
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

  /* -------------------------------- lifecycle -------------------------------- */

  private rebuild(): void {
    this.tweens.killAll();
    this.clearHeld();
    this.hintTween = null;
    this.toastTween = null;
    this.ghostNodes.clear();
    this.ghostCells.clear();
    this.lastPlayerCell = "";
    this.lastDecorKey = "";
    this.lastFogKey = "";
    this.lastPathKey = "";
    this.lastSecond = -1;
    this.hintPath = [];
    this.layout();
    this.buildStatic();
    this.buildDecor();
    this.lastDecorKey = this.decorKey();
    this.buildGhosts();
    this.buildPlayer();
    this.syncPlayer(true);
    this.syncFog(true);
    this.syncPath(this.now(), true);
    this.updateHud();
  }

  private layout(): void {
    const { width, height } = this.scale;
    const { cols, rows } = this.session.maze;
    const margin = 16;
    const cell = Math.max(
      10,
      Math.min((width - margin * 2) / cols, (height - margin * 2) / rows, 56),
    );
    this.origin = {
      left: Math.floor((width - cell * cols) / 2),
      top: Math.floor((height - cell * rows) / 2),
      cell,
    };
    if (this.toastText) {
      this.toastText.setPosition(width / 2, this.origin.top + rows * cell + 14);
    }
  }

  private now(): number {
    return this.time?.now ?? 0;
  }

  private centerOf(point: Point): { x: number; y: number } {
    const { left, top, cell } = this.origin;
    return { x: left + (point.x + 0.5) * cell, y: top + (point.y + 0.5) * cell };
  }

  private cellFrom(px: number, py: number): Point | null {
    const { left, top, cell } = this.origin;
    const x = Math.floor((px - left) / cell);
    const y = Math.floor((py - top) / cell);
    if (x < 0 || y < 0 || x >= this.session.maze.cols || y >= this.session.maze.rows) return null;
    return { x, y };
  }

  /* -------------------------------- rendering -------------------------------- */

  private buildStatic(): void {
    const floor = this.floorLayer;
    const wall = this.wallLayer;
    if (!floor || !wall) return;
    const { left, top, cell } = this.origin;
    const { cols, rows, grid } = this.session.maze;
    floor.clear();
    wall.clear();

    floor.fillStyle(PANEL, 1);
    floor.fillRoundedRect(left - 6, top - 6, cols * cell + 12, rows * cell + 12, 12);
    floor.lineStyle(1.5, EDGE, 0.9);
    floor.strokeRoundedRect(left - 6, top - 6, cols * cell + 12, rows * cell + 12, 12);

    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        if (grid[y]?.[x] === 1) {
          wall.fillStyle(WALL, 1);
          wall.fillRect(px, py, cell, cell);
          wall.lineStyle(1, WALL_EDGE, 0.55);
          wall.strokeRect(px + 0.5, py + 0.5, cell - 1, cell - 1);
        } else {
          floor.fillStyle((x + y) % 2 === 0 ? FLOOR : FLOOR_ALT, 1);
          floor.fillRect(px, py, cell, cell);
        }
      }
    }
    wall.setAlpha(this.session.cheats.wallhack ? 0.35 : 1);
  }

  private buildDecor(): void {
    const layer = this.decorLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.origin;
    const maze = this.session.maze;

    const door = this.centerOf(maze.exit);
    const open = this.session.keyTaken;
    const doorOuter = this.add
      .rectangle(0, 0, cell * 0.52, cell * 0.62, open ? ACCENT : 0x334155)
      .setStrokeStyle(Math.max(1.5, cell * 0.05), open ? ACCENT : EDGE);
    const doorInner = this.add.rectangle(0, cell * 0.06, cell * 0.26, cell * 0.4, open ? PANEL : 0x0f172a);
    const doorNode = this.add.container(door.x, door.y, [doorOuter, doorInner]);
    layer.add(doorNode);

    if (!this.session.keyTaken) {
      const key = this.centerOf(maze.key);
      const ring = this.add.circle(0, 0, cell * 0.13).setStrokeStyle(Math.max(1.5, cell * 0.05), GOLD);
      const bar = this.add.rectangle(cell * 0.2, 0, cell * 0.26, Math.max(2, cell * 0.05), GOLD);
      const toothA = this.add.rectangle(cell * 0.28, cell * 0.06, Math.max(2, cell * 0.04), cell * 0.12, GOLD);
      const toothB = this.add.rectangle(cell * 0.2, cell * 0.05, Math.max(2, cell * 0.04), cell * 0.1, GOLD);
      layer.add(this.add.container(key.x, key.y, [ring, bar, toothA, toothB]));
    }

    this.session.gems.forEach((gem) => {
      if (gem.taken) return;
      const center = this.centerOf(gem);
      const diamond = this.add.rectangle(0, 0, cell * 0.28, cell * 0.28, GEM).setAngle(45);
      const facet = this.add
        .rectangle(0, 0, cell * 0.13, cell * 0.13, 0xffffff, 0.35)
        .setAngle(45);
      layer.add(this.add.container(center.x, center.y, [diamond, facet]));
    });
  }

  private buildGhosts(): void {
    const layer = this.ghostLayer;
    if (!layer) return;
    layer.removeAll(true);
    this.ghostNodes.clear();
    this.ghostCells.clear();
    const { cell } = this.origin;
    this.session.ghosts.forEach((ghost, index) => {
      const node = this.createGhostNode(index, cell);
      const center = this.centerOf(ghost);
      node.setPosition(center.x, center.y);
      layer.add(node);
      this.ghostNodes.set(index, node);
      this.ghostCells.set(index, { x: ghost.x, y: ghost.y });
    });
  }

  private createGhostNode(index: number, cell: number): Phaser.GameObjects.Container {
    const color = GHOST_COLORS[index % GHOST_COLORS.length] ?? DANGER;
    const body = this.add.circle(0, cell * 0.04, cell * 0.3, color);
    const foot = this.add.rectangle(0, cell * 0.26, cell * 0.56, cell * 0.16, color);
    const eyeL = this.add.circle(-cell * 0.1, -cell * 0.02, cell * 0.075, 0xffffff);
    const eyeR = this.add.circle(cell * 0.1, -cell * 0.02, cell * 0.075, 0xffffff);
    const pupilL = this.add.circle(-cell * 0.08, cell * 0.01, cell * 0.035, 0x1c1917);
    const pupilR = this.add.circle(cell * 0.12, cell * 0.01, cell * 0.035, 0x1c1917);
    const node = this.add.container(0, 0, [body, foot, eyeL, eyeR, pupilL, pupilR]);
    if (this.session.cheats.freezeghosts) node.setAlpha(0.45);
    return node;
  }

  private buildPlayer(): void {
    const layer = this.playerLayer;
    if (!layer) return;
    layer.removeAll(true);
    const { cell } = this.origin;
    const ring = this.add.circle(0, 0, cell * 0.4).setStrokeStyle(Math.max(1.5, cell * 0.05), ACCENT);
    ring.setVisible(this.session.cheats.shield);
    this.shieldRing = ring;
    const body = this.add.circle(0, 0, cell * 0.3, ACCENT);
    const eyeL = this.add.circle(-cell * 0.1, -cell * 0.05, cell * 0.065, 0xffffff);
    const eyeR = this.add.circle(cell * 0.1, -cell * 0.05, cell * 0.065, 0xffffff);
    this.playerNode = this.add.container(0, 0, [ring, body, eyeL, eyeR]);
    layer.add(this.playerNode);
  }

  private syncPlayer(force = false): void {
    const node = this.playerNode;
    if (!node) return;
    const key = `${this.session.player.x},${this.session.player.y}`;
    if (!force && key === this.lastPlayerCell) return;
    this.lastPlayerCell = key;
    const center = this.centerOf(this.session.player);
    if (force) {
      node.setPosition(center.x, center.y);
      return;
    }
    this.tweens.add({ targets: node, x: center.x, y: center.y, duration: 90, ease: "Linear" });
  }

  private syncGhosts(): void {
    for (let index = 0; index < this.session.ghosts.length; index += 1) {
      const ghost = this.session.ghosts[index];
      const node = this.ghostNodes.get(index);
      if (!ghost || !node) continue;
      const previous = this.ghostCells.get(index);
      if (previous && previous.x === ghost.x && previous.y === ghost.y) continue;
      this.ghostCells.set(index, { x: ghost.x, y: ghost.y });
      const center = this.centerOf(ghost);
      this.tweens.add({
        targets: node,
        x: center.x,
        y: center.y,
        duration: Math.max(120, ghost.stepMs - 50),
        ease: "Linear",
      });
    }
  }

  private syncEntities(): void {
    const key = this.decorKey();
    if (key === this.lastDecorKey) return;
    this.lastDecorKey = key;
    this.buildDecor();
  }

  private decorKey(): string {
    return `${this.session.keyTaken}:${this.session.gemsTaken}`;
  }

  private syncFog(force = false): void {
    const fog = this.fogLayer;
    if (!fog) return;
    const cellKey = `${this.session.player.x},${this.session.player.y},${this.session.cheats.map}`;
    if (!force && cellKey === this.lastFogKey) return;
    this.lastFogKey = cellKey;
    this.drawFog(fog);
  }

  private drawFog(fog: Phaser.GameObjects.Graphics): void {
    const { left, top, cell } = this.origin;
    const { cols, rows } = this.session.maze;
    fog.clear();
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const opacity = this.session.fogOpacity(x, y);
        if (opacity <= 0) continue;
        fog.fillStyle(BACKGROUND, opacity);
        fog.fillRect(left + x * cell, top + y * cell, cell, cell);
      }
    }
  }

  private syncPath(time: number, force = false): void {
    const graphics = this.pathLayer;
    if (!graphics) return;
    if (time > this.hintUntil) this.hintPath = [];
    const key =
      `${this.session.player.x},${this.session.player.y},${this.session.cheats.path},` +
      `${this.hintPath.length},${this.session.keyTaken},${this.session.over}`;
    if (!force && key === this.lastPathKey) return;
    this.lastPathKey = key;

    graphics.clear();
    if (this.session.over) return;

    const draw = (path: readonly Point[], color: number, alpha: number): void => {
      if (path.length < 2) return;
      graphics.lineStyle(2, color, alpha);
      for (let index = 1; index < path.length; index += 1) {
        const from = path[index - 1];
        const to = path[index];
        if (!from || !to) continue;
        const a = this.centerOf(from);
        const b = this.centerOf(to);
        graphics.lineBetween(a.x, a.y, b.x, b.y);
      }
    };

    if (this.session.cheats.path) {
      draw(this.session.hintPath(), ACCENT, 0.55);
      if (!this.session.keyTaken) {
        draw(
          shortestPath(this.session.maze.grid, this.session.maze.key, this.session.maze.exit) ?? [],
          GOLD,
          0.5,
        );
      }
    }
    if (this.hintPath.length > 1) draw(this.hintPath, GOLD, 0.9);
  }

  private syncTimer(): void {
    const second = Math.ceil(this.session.timeLeft);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.updateHud();
  }

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("time", formatTime(session.timeSec));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("gems", `${session.gemsTaken}/${session.gemsTotal}`);
    this.shell.setChip("key", session.keyTaken ? "GOT" : "NO");
  }

  private showToast(message: string, tone: ToastTone = "info"): void {
    const text = this.toastText;
    if (!text) return;
    text.setText(message).setColor(`#${TOAST_COLORS[tone].toString(16).padStart(6, "0")}`);
    text.setAlpha(1);
    this.toastTween?.stop();
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1500,
      duration: 400,
      ease: "Power2",
    });
  }

  private handleWin(result: WinResult): void {
    this.updateHud();
    const title = result.cheated
      ? "Solved with cheat"
      : result.campaignComplete
        ? "Campaign complete!"
        : "Level complete";
    const suffix = result.cheated
      ? " Cheat run - progress was not saved."
      : result.best
        ? " New best score!"
        : "";
    const endlessNote =
      result.level >= CAMPAIGN_LEVELS ? " Endless mode continues from level 101." : "";
    this.shell.showDialog("result", {
      title,
      body:
        `Level ${result.level} · gems ${result.gems}/${result.gemsTotal} · ` +
        `clear +${result.clearBonus} · time +${result.timeBonus} · lives +${result.lifeBonus} · ` +
        `total ${result.score}.${endlessNote}${suffix}`,
      actions: [
        { label: "Replay", onClick: () => this.restartLevel() },
        { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
      ],
    });
  }

  private handleLose(result: LoseResult): void {
    this.updateHud();
    const reason = result.reason === "time" ? "The clock ran out." : "The ghosts caught you.";
    const suffix = result.cheated
      ? " Cheat run - best score was not recorded."
      : result.newBest
        ? " New best score!"
        : "";
    this.shell.showDialog("result", {
      title: "Game over",
      body: `Level ${result.level} · score ${result.score} · best ${result.best}. ${reason}${suffix}`,
      actions: [
        { label: "New run", onClick: () => this.newRun() },
        { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
      ],
    });
  }
}
