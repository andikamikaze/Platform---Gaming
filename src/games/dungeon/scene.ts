/*
 * Phaser view for Dungeon. Rules and run state live in logic.ts and
 * session.ts; this file draws the crypt (fog of war, items, foes, effects)
 * and turns keyboard, pointer and touch-pad input into player actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  MIX,
  VGA,
  cartridge,
  hex,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  DIRS4,
  H,
  MAX_HP,
  TS,
  VIEW_H,
  VIEW_W,
  W,
  type FxEvent,
  type GameMessage,
  type Vec,
  plainDist,
  visibleAt,
} from "./logic";
import { ACTOR_ART, type ActorKind } from "./art";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  type CheatAction,
  type CheatToggle,
  type DungeonResult,
  DungeonSession,
} from "./session";

const C = cartridge("dungeon");
const BACKGROUND = C.fieldDeep;

/* Crypt palette on the VGA set. */
const WALL = C.surface;
const WALL_EDGE = VGA.black;
const FLOOR_A = C.surfaceDeep;
const FLOOR_B = MIX.inkMuted;
const FLOOR_EDGE = VGA.black;
const PLAYER = C.accent;
const KEY_GOLD = VGA.yellow;
const EXIT_LOCKED = VGA.silver;
const EXIT_OPEN = C.reward;
const POTION = VGA.magenta;
const TRAP = VGA.gray;
const TRAP_EDGE = MIX.inkMuted;
const COIN = VGA.yellow;
const COIN_EDGE = MIX.brown;
const COIN_INNER = VGA.white;
const HINT_KEY = VGA.yellow;
const HINT_EXIT = VGA.lime;

const HUD_INTERVAL_MS = 100;

interface BoardMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Lunge {
  dx: number;
  dy: number;
  t: number;
}

interface ActorNode {
  root: Phaser.GameObjects.Container;
  body: Phaser.GameObjects.Graphics;
  kind: ActorKind;
  display: Vec;
  lunge: Lunge | null;
  frame: number;
}

interface EnemyNode extends ActorNode {
  windup: Phaser.GameObjects.Text;
}

export interface MiniDungeonSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for dungeon; rules and campaign state live in logic/session. */
export class MiniDungeonScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MiniDungeonSceneHooks;
  private readonly session: DungeonSession;

  private world: Phaser.GameObjects.Container | null = null;
  private tileLayer: Phaser.GameObjects.Graphics | null = null;
  private itemLayer: Phaser.GameObjects.Graphics | null = null;
  private hintLayer: Phaser.GameObjects.Graphics | null = null;
  private enemyLayer: Phaser.GameObjects.Container | null = null;
  private playerLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private beatFlash: Phaser.GameObjects.Rectangle | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private readonly enemyNodes: EnemyNode[] = [];
  private playerNode: ActorNode | null = null;

  private metrics: BoardMetrics = { originX: 0, originY: 0, scale: 1 };
  private levelKey = "";
  private seen: boolean[][] = [];
  private lastFxId = 0;
  private lastMsgId = 0;
  private windupPhase = 0;
  private beatT = 0;
  private toastT = 0;
  private hudAccumulator = 0;

  private hintCells: Vec[] = [];
  private hintColor: number = HINT_KEY;
  private hintT = 0;

  private pointerStart: { x: number; y: number; id: number } | null = null;
  private hoverTile: Vec | null = null;
  private padVisible = false;
  private lastResult: DungeonResult | null = null;

  constructor(shell: GameShell, hooks: MiniDungeonSceneHooks) {
    super("dungeon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new DungeonSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    const tiles = this.add.graphics();
    const items = this.add.graphics();
    const hints = this.add.graphics();
    const enemies = this.add.container(0, 0);
    const players = this.add.container(0, 0);
    const effects = this.add.container(0, 0);
    const flash = this.add
      .rectangle(0, 0, VIEW_W, VIEW_H, 0xffffff)
      .setOrigin(0, 0)
      .setAlpha(0);
    const toast = this.add
      .text(VIEW_W / 2, VIEW_H - 18, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
        align: "center",
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.tileLayer = tiles;
    this.itemLayer = items;
    this.hintLayer = hints;
    this.enemyLayer = enemies;
    this.playerLayer = players;
    this.fxLayer = effects;
    this.beatFlash = flash;
    this.toastText = toast;

    this.world.add([tiles, items, hints, enemies, players, effects, flash, toast]);

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);

    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
      this.input.off("pointercancel", this.onPointerCancel, this);
      this.input.off("pointermove", this.onPointerMove, this);
    });
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.05, delta / 1000);
    this.windupPhase += dt;
    this.pollPad();
    this.render(dt);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.session.goTo(target);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatGoTo(index);
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheatOn(key: CheatToggle): boolean {
    return this.session.cheatOn(key);
  }

  toggleCheat(key: CheatToggle): boolean {
    const on = this.session.applyCheat(key);
    this.updateHud();
    return on;
  }

  applyCheatAction(action: CheatAction): void {
    this.session.applyCheat(action);
    this.updateHud();
  }

  hint(max = 7): void {
    if (this.isFrozen()) return;
    const cells = this.session.hint(max);
    if (cells.length === 0) {
      this.showToast("No path from here.");
      return;
    }
    this.hintCells = cells;
    this.hintColor = this.session.hasKey ? HINT_EXIT : HINT_KEY;
    this.hintT = 2.6;
  }

  openLevels(): void {
    this.shell.showDialog("levels", {
      title: "Levels",
      wide: true,
      body: this.buildLevelSelect(),
    });
  }

  /* -------------------------------- lifecycle ------------------------------ */

  private resetView(): void {
    this.levelKey = "";
    this.hintCells = [];
    this.hintT = 0;
    this.lastResult = null;
    this.updateHud();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over;
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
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
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  /* ---------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const moves: Array<[string, number, number]> = [
      ["UP", 0, -1],
      ["DOWN", 0, 1],
      ["LEFT", -1, 0],
      ["RIGHT", 1, 0],
      ["W", 0, -1],
      ["S", 0, 1],
      ["A", -1, 0],
      ["D", 1, 0],
    ];
    for (const [key, dx, dy] of moves) {
      keyboard?.on(`keydown-${key}`, () => this.tryMove(dx, dy));
    }
    keyboard?.on("keydown-SPACE", () => this.tryWait());
    keyboard?.on("keydown-PERIOD", () => this.tryWait());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-L", () => {
      if (!this.isFrozen() || this.shell.isDialogOpen("levels")) this.openLevels();
    });
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.session.over && this.lastResult?.won) this.nextLevel();
    });
    keyboard?.on("keydown-OPEN_BRACKET", () => this.goLevel(-1));
    keyboard?.on("keydown-CLOSED_BRACKET", () => this.goLevel(1));
    keyboard?.on("keydown-B", () => this.togglePad());
    keyboard?.on("keydown-ENTER", () => this.confirmDialog());

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
    this.input.on("pointerupoutside", this.onPointerUp, this);
    this.input.on("pointercancel", this.onPointerCancel, this);
    this.input.on("pointermove", this.onPointerMove, this);
    this.input.mouse?.disableContextMenu();
  }

  private confirmDialog(): void {
    for (const name of ["help", "cheats", "levels"]) {
      if (this.shell.isDialogOpen(name)) {
        this.shell.hideDialog(name);
        return;
      }
    }
    if (this.shell.isDialogOpen("result")) {
      if (this.lastResult?.won) this.nextLevel();
      else this.restartLevel();
      return;
    }
    this.tryWait();
  }

  private pollPad(): void {
    const dirs: Array<[string, number, number]> = [
      ["up", 0, -1],
      ["down", 0, 1],
      ["left", -1, 0],
      ["right", 1, 0],
    ];
    for (const [control, dx, dy] of dirs) {
      if (this.shell.consumePress(0, control)) this.tryMove(dx, dy);
    }
    if (this.shell.consumePress(0, "wait")) this.tryWait();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  private tryMove(dx: number, dy: number): void {
    if (this.isFrozen()) return;
    this.hintCells = [];
    this.hintT = 0;
    this.session.move(dx, dy);
  }

  private tryWait(): void {
    if (this.isFrozen()) return;
    this.hintCells = [];
    this.hintT = 0;
    this.session.wait();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 26) {
      if (Math.abs(dx) >= Math.abs(dy)) this.tryMove(Math.sign(dx), 0);
      else this.tryMove(0, Math.sign(dy));
      return;
    }
    const tile = this.tileFromPointer(pointer);
    if (!tile) return;
    const level = this.session.parsed;
    const player = this.session.player;
    if (!player) return;
    if (!this.floor(tile.x, tile.y)) return;
    if (tile.x === player.x && tile.y === player.y) {
      this.tryWait();
      return;
    }
    if (Math.abs(tile.x - player.x) + Math.abs(tile.y - player.y) === 1) {
      this.tryMove(tile.x - player.x, tile.y - player.y);
      return;
    }
    const dist = plainDist(level, tile.x, tile.y);
    const currentDist = dist.get(`${player.x},${player.y}`);
    if (currentDist === undefined) return;
    let best: { d: number; dx: number; dy: number } | null = null;
    for (const [ddx, ddy] of DIRS4) {
      const nx = player.x + ddx;
      const ny = player.y + ddy;
      if (!this.floor(nx, ny)) continue;
      const d = dist.get(`${nx},${ny}`);
      if (d !== undefined && d < currentDist && (!best || d < best.d)) best = { d, dx: ddx, dy: ddy };
    }
    if (best) this.tryMove(best.dx, best.dy);
  }

  private onPointerCancel(): void {
    this.pointerStart = null;
  }

  private onPointerMove(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) return;
    const tile = this.tileFromPointer(pointer);
    this.hoverTile = tile && this.seen[tile.y]?.[tile.x] ? tile : null;
  }

  private tileFromPointer(pointer: Phaser.Input.Pointer): Vec | null {
    const x = Math.floor((pointer.x - this.metrics.originX) / (this.metrics.scale * TS));
    const y = Math.floor((pointer.y - this.metrics.originY) / (this.metrics.scale * TS));
    if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return { x, y };
  }

  private floor(x: number, y: number): boolean {
    const level = this.session.parsed;
    return (level.grid[y]?.[x] ?? 0) === 1;
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    // Only landscape overlays controls on the board; portrait keeps a footer.
    const padReserve = this.padVisible && height < width ? Math.min(90, height * 0.18) : 0;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(180, height - margin * 2 - padReserve);
    const scale = Phaser.Math.Clamp(
      Math.min(availableW / VIEW_W, availableH / VIEW_H),
      0.15,
      3,
    );
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setScale(scale);
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
  }

  /* -------------------------------- rendering ------------------------------ */

  private render(dt: number): void {
    this.syncLevel();
    this.drawTiles();
    this.drawItems();
    this.drawHint(dt);
    this.syncActors(dt);
    this.syncFx();
    this.syncMessage();
    this.updateToast(dt);
    this.updateBeat(dt);
  }

  private syncLevel(): void {
    const key = `${this.session.levelIndex}:${this.session.state.gid}`;
    if (key === this.levelKey) return;
    this.levelKey = key;
    this.buildBoard();
  }

  private buildBoard(): void {
    this.seen = Array.from({ length: H }, () => Array.from({ length: W }, () => false));
    this.lastFxId = this.session.state.fxId;
    this.lastMsgId = 0;
    this.hintCells = [];
    this.hintT = 0;
    this.clearActors();
    this.createActors();
  }

  private clearActors(): void {
    for (const node of this.enemyNodes) node.root.destroy();
    this.enemyNodes.length = 0;
    this.playerNode?.root.destroy();
    this.playerNode = null;
  }

  private createActors(): void {
    const state = this.session.state;
    const player = state.players[0];
    if (player) {
      const root = this.add.container(px(player.x), px(player.y));
      const body = this.add.graphics();
      this.drawActor(body, "player", 0);
      root.add(body);
      this.playerLayer?.add(root);
      this.playerNode = {
        root,
        body,
        kind: "player",
        display: { x: px(player.x), y: px(player.y) },
        lunge: null,
        frame: 0,
      };
    }
    state.enemies.forEach((enemy) => {
      const root = this.add.container(px(enemy.x), px(enemy.y));
      const body = this.add.graphics();
      this.drawActor(body, enemy.type, 0);
      const windup = this.add
        .text(0, -TS * 0.5, "!", pixelTextStyle(16, hex(VGA.red), { bold: true }))
        .setOrigin(0.5);
      root.add([body, windup]);
      this.enemyLayer?.add(root);
      this.enemyNodes.push({
        root,
        body,
        kind: enemy.type,
        windup,
        display: { x: px(enemy.x), y: px(enemy.y) },
        lunge: null,
        frame: 0,
      });
    });
  }

  /** Stamps one actor frame: grounded shadow, then the bitmap at whole-pixel scale. */
  private drawActor(g: Phaser.GameObjects.Graphics, kind: ActorKind, frame: number): void {
    const art = ACTOR_ART[kind];
    const current = art.frames[frame % art.frames.length] ?? art.frames[0];
    g.clear();
    pixelEllipse(g, 0, art.shadow.y, art.shadow.rx, 2, VGA.black);
    if (!current) return;
    stampSprite(g, current.rows, art.palette, 0, (current.dy ?? 0) * art.scale, art.scale);
  }

  private drawTiles(): void {
    const layer = this.tileLayer;
    if (!layer) return;
    layer.clear();
    const state = this.session.state;
    const level = this.session.parsed;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const visible = visibleAt(state, x, y);
        const seenRow = this.seen[y];
        if (seenRow && visible) seenRow[x] = true;
        const seen = seenRow?.[x] ?? false;
        const alpha = !seen ? 0 : visible ? 1 : 0.34;
        if (alpha <= 0) continue;
        const wall = (level.grid[y]?.[x] ?? 0) === 0;
        const left = x * TS + 1;
        const top = y * TS + 1;
        const size = TS - 2;
        const rect = (color: number, rx: number, ry: number, rw: number, rh: number): void => {
          layer.fillStyle(color, alpha);
          layer.fillRect(rx, ry, rw, rh);
        };
        if (wall) {
          rect(WALL, left, top, size, size);
          rect(MIX.inkMuted, left, top, size, 2);
          rect(WALL_EDGE, left, top + size - 2, size, 2);
          rect(WALL_EDGE, left + size - 2, top, 2, size);
          rect(WALL_EDGE, left + Math.floor(size / 2) - 1, top + 4, 1, 6);
        } else {
          rect((x + y) % 2 === 0 ? FLOOR_B : FLOOR_A, left, top, size, size);
          rect(FLOOR_EDGE, left, top, size, 1);
          rect(FLOOR_EDGE, left, top, 1, size);
        }
      }
    }
    const hover = this.hoverTile;
    if (hover && seenAt(this.seen, hover)) {
      const hx = hover.x * TS + 1;
      const hy = hover.y * TS + 1;
      const hs = TS - 2;
      layer.fillStyle(PLAYER, 0.7);
      layer.fillRect(hx, hy, hs, 2);
      layer.fillRect(hx, hy + hs - 2, hs, 2);
      layer.fillRect(hx, hy, 2, hs);
      layer.fillRect(hx + hs - 2, hy, 2, hs);
    }
  }

  private drawItems(): void {
    const layer = this.itemLayer;
    if (!layer) return;
    layer.clear();
    const state = this.session.state;
    const exit = state.exit;

    if (visibleAt(state, exit.x, exit.y)) {
      const open = state.key.holder === 0;
      this.drawExit(layer, px(exit.x), px(exit.y), open ? EXIT_OPEN : EXIT_LOCKED, 1);
    }
    if (state.key.holder === -1 && visibleAt(state, state.key.x, state.key.y)) {
      this.drawKey(layer, px(state.key.x), px(state.key.y));
    }
    for (const potion of state.potions) {
      if (potion.taken || !visibleAt(state, potion.x, potion.y)) continue;
      this.drawPotion(layer, px(potion.x), px(potion.y));
    }
    for (const trap of state.traps) {
      const seen = this.seen[trap.y]?.[trap.x] ?? false;
      const alpha = !seen ? 0 : trap.sprung ? 0.22 : visibleAt(state, trap.x, trap.y) ? 1 : 0.34;
      if (alpha > 0) this.drawTrap(layer, px(trap.x), px(trap.y), alpha);
    }
    for (const coin of state.coins) {
      if (coin.taken || !visibleAt(state, coin.x, coin.y)) continue;
      this.drawCoin(layer, px(coin.x), px(coin.y));
    }
  }

  private drawExit(g: Phaser.GameObjects.Graphics, cx: number, cy: number, color: number, alpha: number): void {
    const points: Array<[number, number]> = [];
    for (let i = 0; i <= 12; i += 1) {
      const angle = Math.PI - (i / 12) * Math.PI;
      points.push([cx + Math.cos(angle) * 11, cy - 2 - Math.sin(angle) * 11]);
    }
    const first = points[0];
    if (first) pixelLine(g, cx - 11, cy + 13, first[0], first[1], color, 2);
    for (let i = 1; i < points.length; i += 1) {
      const a = points[i - 1];
      const b = points[i];
      if (a && b) pixelLine(g, a[0], a[1], b[0], b[1], color, 2);
    }
    pixelLine(g, cx + 11, cy - 2, cx + 11, cy + 13, color, 2);
    g.fillStyle(color, alpha);
    g.fillRect(cx + 4, cy + 2, 2, 2);
  }

  private drawKey(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    pixelEllipseOutline(g, cx - 4, cy, 4, 4, KEY_GOLD, 2);
    pixelLine(g, cx, cy, cx + 9, cy, KEY_GOLD, 2);
    pixelRect(g, cx + 6, cy, 2, 4, KEY_GOLD);
    pixelRect(g, cx + 9, cy, 2, 3, KEY_GOLD);
  }

  private drawPotion(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    pixelEllipseOutline(g, cx, cy, 8, 8, POTION, 2);
    pixelLine(g, cx - 4, cy, cx + 4, cy, POTION, 2);
    pixelLine(g, cx, cy - 4, cx, cy + 4, POTION, 2);
  }

  private drawTrap(g: Phaser.GameObjects.Graphics, cx: number, cy: number, alpha: number): void {
    for (let i = 0; i < 3; i += 1) {
      const left = cx - 10 + i * 8;
      for (let row = 0; row <= 12; row += 1) {
        const half = Math.max(0, Math.floor((12 - row) / 2));
        g.fillStyle(row > 8 ? TRAP_EDGE : TRAP, alpha);
        g.fillRect(left + 4 - half, cy + 8 - row, half * 2 + 1, 1);
      }
    }
  }

  private drawCoin(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    pixelEllipse(g, cx, cy, 5, 5, COIN);
    pixelEllipseOutline(g, cx, cy, 5, 5, COIN_EDGE, 1);
    pixelRect(g, cx - 1, cy - 1, 2, 2, COIN_INNER);
  }

  private drawHint(dt: number): void {
    const layer = this.hintLayer;
    if (!layer) return;
    if (this.hintT <= 0) {
      layer.clear();
      return;
    }
    this.hintT = Math.max(0, this.hintT - dt);
    layer.clear();
    const pulse = 0.55 + 0.45 * Math.sin(this.windupPhase * 8);
    this.hintCells.forEach((cell, index) => {
      const alpha = Math.min(1, this.hintT) * pulse * Math.max(0.2, 1 - index * 0.1);
      layer.fillStyle(this.hintColor, alpha);
      layer.fillRect(px(cell.x) - 2, px(cell.y) - 2, 4, 4);
    });
  }

  private syncActors(dt: number): void {
    const k = 1 - Math.exp(-dt * 16);
    const state = this.session.state;
    const player = state.players[0];
    const playerNode = this.playerNode;
    if (player && playerNode) {
      this.animateActor(playerNode);
      playerNode.display.x += (px(player.x) - playerNode.display.x) * k;
      playerNode.display.y += (px(player.y) - playerNode.display.y) * k;
      const offset = this.lungeOffset(playerNode, dt);
      playerNode.root.setPosition(playerNode.display.x + offset.x, playerNode.display.y + offset.y);
      playerNode.root.setAlpha(player.alive && !player.escaped ? 1 : 0);
    }
    state.enemies.forEach((enemy, index) => {
      const node = this.enemyNodes[index];
      if (!node) return;
      this.animateActor(node);
      node.display.x += (px(enemy.x) - node.display.x) * k;
      node.display.y += (px(enemy.y) - node.display.y) * k;
      const offset = this.lungeOffset(node, dt);
      const bob = enemy.type === "bat" ? Math.sin(this.windupPhase * 6 + node.display.x) * 1.2 : 0;
      node.root.setPosition(node.display.x + offset.x, node.display.y + offset.y + bob);
      const visible = enemy.hp > 0 && visibleAt(state, enemy.x, enemy.y);
      node.root.setAlpha(visible ? 1 : 0);
      node.windup.setAlpha(visible && enemy.windup ? 1 : 0);
      node.windup.setY(-TS * 0.5 + Math.sin(this.windupPhase * 8) * 1.5);
    });
  }

  /** Advances the stepped frame animation; redraws only when the frame changes. */
  private animateActor(node: ActorNode): void {
    const art = ACTOR_ART[node.kind];
    const frame = Math.floor(this.windupPhase * art.fps) % art.frames.length;
    if (frame === node.frame) return;
    node.frame = frame;
    this.drawActor(node.body, node.kind, frame);
  }

  private lungeOffset(node: ActorNode, dt: number): Vec {
    if (!node.lunge) return { x: 0, y: 0 };
    node.lunge.t += dt;
    const k = Math.sin(Math.PI * Math.min(1, node.lunge.t / 0.16));
    const offset = { x: node.lunge.dx * k * TS * 0.34, y: node.lunge.dy * k * TS * 0.34 };
    if (node.lunge.t >= 0.16) node.lunge = null;
    return offset;
  }

  private syncFx(): void {
    const state = this.session.state;
    const player = state.players[0];
    for (const event of state.fx) {
      if (event.id <= this.lastFxId) continue;
      this.lastFxId = event.id;
      if (event.k === "beat" || event.k === "shake") {
        this.handleFx(event);
        continue;
      }
      const involvesMe =
        event.src === "p0" || Boolean(player && event.x === player.x && event.y === player.y);
      if (visibleAt(state, event.x, event.y) || involvesMe) this.handleFx(event);
    }
  }

  private handleFx(event: FxEvent): void {
    switch (event.k) {
      case "txt":
        this.popText(event.x, event.y, event.txt ?? "", event.c ?? hex(VGA.white));
        break;
      case "hit":
        this.flash(event.x, event.y, 0xffffff);
        this.popText(event.x, event.y, "-1", "#f87171");
        break;
      case "heal":
        this.ring(event.x, event.y, POTION);
        break;
      case "die":
        this.burst(event.x, event.y, event.c ? Number.parseInt(event.c.slice(1), 16) : 0xffffff);
        break;
      case "atk": {
        if (event.src === "p0" && this.playerNode) {
          this.playerNode.lunge = { dx: event.dx ?? 0, dy: event.dy ?? 0, t: 0 };
        }
        this.flash(event.tx ?? event.x, event.ty ?? event.y, 0xffffff);
        break;
      }
      case "shake":
        this.cameras.main.shake(120, 0.004);
        break;
      case "beat":
        this.beatT = 0.3;
        break;
    }
  }

  private popText(tileX: number, tileY: number, message: string, color: string): void {
    if (!message) return;
    const text = this.add
      .text(px(tileX), px(tileY) - 8, message, pixelTextStyle(14, color, { bold: true }))
      .setOrigin(0.5);
    this.fxLayer?.add(text);
    this.tweens.add({
      targets: text,
      y: text.y - 30,
      alpha: 0,
      duration: 750,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 5),
      onComplete: () => text.destroy(),
    });
  }

  private flash(tileX: number, tileY: number, color: number): void {
    const gfx = this.add.graphics();
    pixelEllipse(gfx, 0, 0, Math.round(TS * 0.42), Math.round(TS * 0.42), color);
    gfx.setPosition(px(tileX), px(tileY));
    this.fxLayer?.add(gfx);
    this.tweens.add({
      targets: gfx,
      alpha: 0,
      scale: 1.25,
      duration: 220,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 3),
      onComplete: () => gfx.destroy(),
    });
  }

  private ring(tileX: number, tileY: number, color: number): void {
    const gfx = this.add.graphics();
    pixelEllipseOutline(gfx, 0, 0, Math.round(TS * 0.3), Math.round(TS * 0.3), color, 2);
    gfx.setPosition(px(tileX), px(tileY));
    this.fxLayer?.add(gfx);
    this.tweens.add({
      targets: gfx,
      scale: 1.6,
      alpha: 0,
      duration: 400,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 4),
      onComplete: () => gfx.destroy(),
    });
  }

  private burst(tileX: number, tileY: number, color: number): void {
    const cx = px(tileX);
    const cy = px(tileY);
    for (let i = 0; i < 7; i += 1) {
      const angle = (i / 7) * Math.PI * 2;
      const dot = this.add.graphics();
      pixelRect(dot, 0, 0, 3, 3, color);
      dot.setPosition(cx, cy);
      this.fxLayer?.add(dot);
      this.tweens.add({
        targets: dot,
        x: cx + Math.cos(angle) * 20,
        y: cy + Math.sin(angle) * 20,
        alpha: 0,
        duration: 500,
        ease: (t: number) => Phaser.Math.Easing.Stepped(t, 5),
        onComplete: () => dot.destroy(),
      });
    }
  }

  private syncMessage(): void {
    const message = this.session.state.msg;
    if (!message || message.id === this.lastMsgId) return;
    this.lastMsgId = message.id;
    const text = messageText(message);
    if (text) this.showToast(text);
  }

  private showToast(message: string): void {
    this.toastText?.setText(message).setAlpha(1);
    this.toastT = 2.6;
  }

  private updateToast(dt: number): void {
    if (this.toastT <= 0) return;
    this.toastT = Math.max(0, this.toastT - dt);
    this.toastText?.setAlpha(this.toastT > 0.5 ? 1 : this.toastT / 0.5);
  }

  private updateBeat(dt: number): void {
    if (this.beatT <= 0) {
      this.beatFlash?.setAlpha(0);
      return;
    }
    this.beatT = Math.max(0, this.beatT - dt);
    this.beatFlash?.setAlpha((this.beatT / 0.3) * 0.05);
  }

  /* ---------------------------------- levels ------------------------------- */

  private buildLevelSelect(): HTMLElement {
    const wrap = h("div", {});
    const unlocked = this.session.unlocked;
    const summary = h(
      "p",
      {},
      `${Math.max(0, Math.min(unlocked - 1, CAMPAIGN_LEVELS))}/${CAMPAIGN_LEVELS} cleared · ` +
        `Unlocked ${Math.min(unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}` +
        (unlocked > CAMPAIGN_LEVELS ? ` · Endless ${CAMPAIGN_LEVELS + 1}+` : "") +
        ` · Best ${this.session.best}`,
    );
    summary.style.cssText = "margin:0 0 10px;font-size:12px;opacity:.8";
    wrap.append(summary);

    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(auto-fill,minmax(58px,1fr));gap:6px;max-height:48vh;overflow:auto;padding:2px";
    for (let index = 1; index <= CAMPAIGN_LEVELS; index += 1) {
      const locked = index > unlocked;
      const current = index === this.session.levelIndex;
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: locked,
          title: `Level ${index}`,
          onclick: () => {
            this.shell.hideDialog("levels");
            if (this.session.goTo(index)) this.resetView();
          },
        },
        h("b", { text: String(index) }),
        h("small", { text: locked ? "Locked" : current ? "Current" : "Open" }),
      );
      button.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;" +
        "min-height:48px;padding:6px 4px;font-size:11px;line-height:1.1;" +
        (current ? "border-color:var(--color-primary,#38bdf8);" : "");
      grid.append(button);
    }
    wrap.append(grid);

    if (unlocked > CAMPAIGN_LEVELS) {
      const endlessIndex = Math.max(CAMPAIGN_LEVELS + 1, this.session.levelIndex);
      const endless = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("levels");
            if (this.session.goTo(endlessIndex)) this.resetView();
          },
        },
        `Endless ${endlessIndex} (generator)`,
      );
      endless.style.cssText = "margin-top:10px;width:100%";
      wrap.append(endless);
    }

    return wrap;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const hearts = "\u2665".repeat(Math.max(0, Math.min(MAX_HP, session.hp)));
    const empty = "\u2661".repeat(Math.max(0, MAX_HP - session.hp));
    this.shell.setChip("level", session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("hearts", hearts + empty);
    this.shell.setChip("key", session.hasKey ? "you" : "\u2014");
    this.shell.setChip("coins", String(session.coins));
    this.shell.setChip("round", String(session.round));
    this.shell.setChip("status", session.assisted ? `${session.statusText()} \u00b7 CHEAT` : session.statusText());
    this.shell.setChip("best", String(session.best));
    this.shell.setChip("score", String(session.scoreNow));
  }

  private handleResult(result: DungeonResult): void {
    this.lastResult = result;
    this.updateHud();
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    const title = result.won
      ? result.campaignComplete
        ? "Campaign complete!"
        : "Level clear"
      : "You fell";
    const label = result.endless ? `Endless ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`;
    const lines = [
      `${label} \u00b7 ${result.coins} coins \u00b7 ${result.kills} kills \u00b7 ${result.steps} steps \u00b7 score ${result.score} \u00b7 best ${result.best}.`,
    ];
    if (result.newBest) lines.push("New best score!");
    if (result.cheated) lines.push("Cheat run \u2014 progress was not saved.");
    if (result.won && !result.cheated && !result.campaignComplete) {
      lines.push(`Level ${result.level + 1} unlocked.`);
    }
    if (result.campaignComplete) lines.push("All 100 crypts cleared \u2014 endless floors unlocked!");
    this.shell.showDialog("result", {
      title,
      body: lines.join(" "),
      actions: result.won
        ? [
            { label: "Replay", onClick: () => this.restartLevel() },
            { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
          ]
        : [
            { label: "Levels", onClick: () => this.openLevels() },
            { label: "Try again", variant: "primary", onClick: () => this.restartLevel() },
          ],
    });
  }
}

const px = (tile: number): number => tile * TS + TS / 2;

const seenAt = (seen: boolean[][], cell: Vec): boolean => seen[cell.y]?.[cell.x] ?? false;

function messageText(message: GameMessage): string {
  switch (message.code) {
    case "key":
      return "You grabbed the gold key";
    case "fell":
      return "You fell...";
    case "escape":
      return "You escaped!";
    case "locked":
      return "The exit is locked \u2014 find the gold key";
    default:
      return message.text ?? "";
  }
}
