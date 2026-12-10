/*
 * Phaser view for Lost Island. Rules and campaign state live in
 * logic.ts/session.ts; this file draws the island, survivors, loot and
 * markers, and turns keyboard, pointer and touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  IH,
  IW,
  LABEL,
  MAX_HP,
  RECIPES,
  RES,
  T,
  TOOLS,
  TS,
  VIEW_H,
  VIEW_W,
  type Point,
  type ResourceName,
  type ToolName,
  canCraft,
  findPath,
  inB,
  k,
  tileAt,
} from "./logic";
import { LostIslandSession, formatClock, type LostIslandResult } from "./session";

const SEA_BG = 0x081826;
const HINT = 0xfde047;
const WHITE = 0xffffff;
const SEAT = [0x38bdf8, 0xfbbf24] as const;
const INK = "#e2e8f0";
const MUTED = "#94a3b8";

const TILE: Record<number, number> = {
  [T.WATER]: 0x123a52,
  [T.BEACH]: 0xe8d9b0,
  [T.GRASS]: 0x9cc98a,
  [T.FOREST]: 0x6f9e5c,
  [T.ROCK]: 0x8a919c,
  [T.RIVER]: 0x4f8fb3,
  [T.SWAMP]: 0x8c8a55,
  [T.PASS]: 0xc99b76,
  [T.HELI]: 0xd7dee8,
  [T.BRIDGE]: 0xb98d55,
  [T.OPEN]: 0xa8b59a,
  [T.GATE]: 0x9b85c0,
  [T.CLIMB]: 0x7f9db5,
  [T.SCREE]: 0x9aa39a,
  [T.CRATE]: 0xb09a76,
  [T.VINE]: 0x7fa86a,
};

const TREE_LEAF = 0x4c7a3f;
const TREE_TRUNK = 0x7a5b3a;
const VINE_INK = 0x527a3e;
const SCREE_A = 0xb9c0b5;
const SCREE_B = 0xd0d6cc;
const SWAMP_INK = 0x6f6d3a;
const ROCK_FILL = 0xb9c0c9;
const ROCK_EDGE = 0x7d8792;
const RIVER_INK = 0x9fc9e0;
const WATER_INK = 0x2f6684;
const PASS_INK = 0x8f5f3e;
const GATE_INK = 0x6d5592;
const CLIMB_INK = 0x54748e;
const HELI_INK = 0x64748b;
const BRIDGE_INK = 0x8a6230;
const OPEN_INK = 0x6d7a63;
const CRATE_INK = 0x7c6444;
const LOOT_DOT = 0x64748b;
const HULL = 0xd9c8a8;
const HULL_EDGE = 0xa08b66;
const CAVE_FILL = 0x94a3b8;
const CAVE_HOLE = 0x334155;

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface LostSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for lost-island; rules and campaign state live in logic/session. */
export class LostIslandScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LostSceneHooks;
  private readonly session: LostIslandSession;

  private world: Phaser.GameObjects.Container | null = null;
  private tileLayer: Phaser.GameObjects.Graphics | null = null;
  private actorLayer: Phaser.GameObjects.Container | null = null;
  private ringLayer: Phaser.GameObjects.Graphics | null = null;
  private hintRing: Phaser.GameObjects.Arc | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly playerNodes: Phaser.GameObjects.Container[] = [];

  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };
  private boardKey = "";
  private padVisible = false;
  private walkTarget: Point | null = null;
  private walkAcc = 0;
  private walkStuck = 0;
  private lastWalkFrom = "";
  private hintPulse = 0;
  private toastTween: Phaser.Tweens.Tween | null = null;

  constructor(shell: GameShell, hooks: LostSceneHooks) {
    super("lost-island");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LostIslandSession({
      onHud: () => this.updateHud(),
      onToast: (message) => this.toast(message),
      onEnd: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SEA_BG);
    this.world = this.add.container(0, 0);
    this.tileLayer = this.add.graphics();
    this.actorLayer = this.add.container(0, 0);
    this.ringLayer = this.add.graphics();
    this.world.add([this.tileLayer, this.actorLayer, this.ringLayer]);

    this.hintRing = this.add
      .circle(0, 0, 15, HINT, 0)
      .setStrokeStyle(3, HINT)
      .setVisible(false);
    this.world.add(this.hintRing);

    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: "monospace",
        fontSize: "13px",
        fontStyle: "bold",
        color: INK,
        backgroundColor: "rgba(2,6,23,0.85)",
        padding: { x: 8, y: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setAlpha(0);

    this.buildActors();
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.keyboard?.removeAllListeners();
    });

    this.updateHud();
    this.drawBoard();
    this.announceLevel();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    if (!this.isBlocked()) {
      this.pollPad();
      this.stepWalk(dt);
      this.session.tick(dt);
    }
    this.syncActors();
    this.syncHint(dt);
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
    this.announceLevel();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
    this.announceLevel();
  }

  goLevel(delta: number): void {
    if (!this.session.canNavigate(this.session.levelIndex + delta)) return;
    this.closeDialogs();
    this.session.goTo(this.session.levelIndex + delta);
    this.resetView();
    this.announceLevel();
  }

  private closeDialogs(): void {
    for (const name of ["result", "help", "cheats", "craft", "bag"]) this.shell.hideDialog(name);
  }

  hint(): void {
    if (this.isBlocked()) return;
    const text = this.session.hint();
    if (text) this.toast(text);
  }

  get cheatState(): Readonly<Record<string, boolean>> {
    return this.session.cheatState;
  }

  toggleCheat(key: "god" | "time" | "botfreeze"): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  applyCheatAction(action: "rich" | "tools" | "heal" | "teleport" | "win" | "newmap"): void {
    this.session.applyCheatAction(action);
    this.drawBoard();
    this.updateHud();
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    const moves: ReadonlyArray<readonly [string, number, number]> = [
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
    keyboard?.on("keydown-SPACE", () => this.doSearch());
    keyboard?.on("keydown-ENTER", () => this.doSearch());
    keyboard?.on("keydown-E", () => this.endTurn());
    keyboard?.on("keydown-Q", () => this.useHerb());
    keyboard?.on("keydown-K", () => this.openCraft());
    keyboard?.on("keydown-B", () => this.openBag());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen()) this.restartLevel();
    });
    keyboard?.on("keydown-BRACKETLEFT", () => this.goLevel(-1));
    keyboard?.on("keydown-BRACKETRIGHT", () => this.goLevel(1));
    keyboard?.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });

    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.mouse?.disableContextMenu();
  }

  private pollPad(): void {
    const directions: ReadonlyArray<readonly [string, number, number]> = [
      ["up", 0, -1],
      ["down", 0, 1],
      ["left", -1, 0],
      ["right", 1, 0],
    ];
    for (const [control, dx, dy] of directions) {
      if (this.shell.consumePress(0, control)) this.tryMove(dx, dy);
    }
    if (this.shell.consumePress(0, "search")) this.doSearch();
    if (this.shell.consumePress(0, "end")) this.endTurn();
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "craft")) this.openCraft();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.isBlocked()) return;
    if (pointer.rightButtonDown()) {
      this.doSearch();
      return;
    }
    const cell = this.cellFrom(pointer.x, pointer.y);
    if (!cell) return;
    const state = this.session.state;
    if (state.phase !== "playing") return;
    if (state.turn !== 0) {
      this.toast("Not your turn");
      return;
    }
    const player = this.session.player;
    if (cell.x === player.x && cell.y === player.y) {
      this.doSearch();
      return;
    }
    if (Math.abs(cell.x - player.x) + Math.abs(cell.y - player.y) === 1) {
      this.walkTarget = null;
      if (this.session.move(cell.x - player.x, cell.y - player.y)) this.afterPlayerAction();
      return;
    }
    this.walkTarget = cell;
    this.walkAcc = 0;
    this.walkStuck = 0;
    this.lastWalkFrom = "";
  }

  private tryMove(dx: number, dy: number): void {
    if (this.isBlocked()) return;
    if (this.session.state.turn !== 0) {
      this.toast("Not your turn");
      return;
    }
    this.walkTarget = null;
    if (this.session.move(dx, dy)) this.afterPlayerAction();
  }

  private doSearch(): void {
    if (this.isBlocked()) return;
    if (this.session.state.turn !== 0) {
      this.toast("Not your turn");
      return;
    }
    this.walkTarget = null;
    if (this.session.search()) this.afterPlayerAction();
  }

  private endTurn(): void {
    if (this.isBlocked()) return;
    if (this.session.state.turn !== 0) {
      this.toast("Not your turn");
      return;
    }
    this.walkTarget = null;
    if (this.session.endTurn()) this.afterPlayerAction();
  }

  private useHerb(): void {
    if (this.isBlocked()) return;
    if (this.session.useHerb()) this.afterPlayerAction();
  }

  private afterPlayerAction(): void {
    this.drawBoard();
    this.updateHud();
  }

  private isBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* ------------------------------ auto-walk -------------------------------- */

  private stepWalk(dt: number): void {
    if (!this.walkTarget) return;
    if (this.session.state.turn !== 0 || this.session.state.phase !== "playing") {
      this.walkTarget = null;
      return;
    }
    this.walkAcc += dt;
    if (this.walkAcc < 0.2) return;
    this.walkAcc = 0;
    const player = this.session.player;
    const target = this.walkTarget;
    if (player.x === target.x && player.y === target.y) {
      this.walkTarget = null;
      return;
    }
    if (player.ap <= 0) {
      this.walkTarget = null;
      return;
    }
    const path = findPath(
      this.session.state.map.grid,
      player.x,
      player.y,
      target.x,
      target.y,
      player.tools,
      true,
    );
    const first = path?.[0];
    if (!first) {
      this.toast("No clear path.");
      this.walkTarget = null;
      return;
    }
    const from = k(player.x, player.y);
    if (from === this.lastWalkFrom) {
      this.walkStuck += 1;
      if (this.walkStuck >= 2) {
        this.walkTarget = null;
        this.toast("Path blocked.");
        return;
      }
    } else {
      this.walkStuck = 0;
      this.lastWalkFrom = from;
    }
    if (this.session.move(first.x - player.x, first.y - player.y)) this.afterPlayerAction();
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(130, height * 0.22) : 0;
    const availableW = Math.max(160, width - margin * 2);
    const availableH = Math.max(140, height - margin * 2 - padReserve);
    const scale = Math.max(0.12, Math.min(availableW / VIEW_W, availableH / VIEW_H, 3.2));
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setScale(scale).setPosition(this.metrics.originX, this.metrics.originY);
    this.positionToast();
  }

  private positionToast(): void {
    if (!this.toastText) return;
    this.toastText.setPosition(
      this.metrics.originX + (VIEW_W * this.metrics.scale) / 2,
      Math.max(12, this.metrics.originY - 2),
    );
  }

  private cellFrom(px: number, py: number): Point | null {
    const x = Math.floor((px - this.metrics.originX) / this.metrics.scale / TS);
    const y = Math.floor((py - this.metrics.originY) / this.metrics.scale / TS);
    if (!inB(x, y)) return null;
    return { x, y };
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawBoard(): void {
    const state = this.session.state;
    const map = state.map;
    const signature = `${this.session.levelIndex}:${map.grid.map((row) => row.join(",")).join("|")}:${Object.keys(map.loot).join("|")}`;
    if (signature === this.boardKey) return;
    this.boardKey = signature;
    const g = this.tileLayer;
    if (!g) return;
    g.clear();

    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        const tile = tileAt(map.grid, x, y);
        const px = x * TS;
        const py = y * TS;
        g.fillStyle(TILE[tile] ?? TILE[T.GRASS]!, 1);
        g.fillRect(px + 1, py + 1, TS - 2, TS - 2);
        this.drawGlyph(g, tile, px, py, x, y);
        if (map.loot[k(x, y)]) {
          g.fillStyle(LOOT_DOT, 1);
          g.fillCircle(px + TS - 7, py + TS - 7, 2.4);
        }
      }
    }

    this.drawWreck(g, map.wreck);
    this.drawCave(g, map.cave);
  }

  private drawGlyph(
    g: Phaser.GameObjects.Graphics,
    tile: number,
    px: number,
    py: number,
    x: number,
    y: number,
  ): void {
    const cx = px + TS / 2;
    const cy = py + TS / 2;
    switch (tile) {
      case T.FOREST:
        g.fillStyle(TREE_TRUNK, 1);
        g.fillRect(cx - 1.5, cy + 2, 3, 6);
        g.fillStyle(TREE_LEAF, 1);
        g.fillCircle(cx, cy - 3, 6.5);
        break;
      case T.VINE:
        g.lineStyle(2, VINE_INK, 1);
        g.beginPath();
        g.moveTo(cx - 6, cy + 7);
        g.lineTo(cx - 4, cy + 1);
        g.lineTo(cx + 2, cy - 2);
        g.lineTo(cx + 5, cy - 8);
        g.strokePath();
        break;
      case T.SCREE:
        g.fillStyle(SCREE_A, 1);
        g.fillCircle(cx - 5, cy + 3, 2.4);
        g.fillCircle(cx + 4, cy + 5, 1.8);
        g.fillStyle(SCREE_B, 1);
        g.fillCircle(cx + 1, cy - 4, 2);
        break;
      case T.SWAMP:
        g.lineStyle(1.8, SWAMP_INK, 1);
        g.beginPath();
        g.moveTo(cx - 8, cy - 2);
        g.lineTo(cx - 4, cy - 4);
        g.lineTo(cx, cy - 2);
        g.lineTo(cx + 4, cy - 4);
        g.lineTo(cx + 8, cy - 2);
        g.strokePath();
        g.beginPath();
        g.moveTo(cx - 8, cy + 4);
        g.lineTo(cx - 4, cy + 2);
        g.lineTo(cx, cy + 4);
        g.lineTo(cx + 4, cy + 2);
        g.lineTo(cx + 8, cy + 4);
        g.strokePath();
        break;
      case T.ROCK:
        g.fillStyle(ROCK_FILL, 1);
        g.lineStyle(1.2, ROCK_EDGE, 1);
        g.beginPath();
        g.moveTo(cx - 9, cy + 8);
        g.lineTo(cx - 4, cy - 2);
        g.lineTo(cx, cy + 3);
        g.lineTo(cx + 4, cy - 6);
        g.lineTo(cx + 9, cy + 8);
        g.closePath();
        g.fillPath();
        g.strokePath();
        break;
      case T.RIVER:
        g.lineStyle(1.8, RIVER_INK, 1);
        g.beginPath();
        g.moveTo(cx - 9, cy);
        g.lineTo(cx - 4.5, cy - 3);
        g.lineTo(cx, cy);
        g.lineTo(cx + 4.5, cy - 3);
        g.lineTo(cx + 9, cy);
        g.strokePath();
        break;
      case T.WATER:
        if ((x + y) % 3 === 0) {
          g.lineStyle(1.5, WATER_INK, 1);
          g.beginPath();
          g.moveTo(cx - 8, cy);
          g.lineTo(cx - 4, cy - 3);
          g.lineTo(cx, cy);
          g.lineTo(cx + 4, cy - 3);
          g.lineTo(cx + 8, cy);
          g.strokePath();
        }
        break;
      case T.PASS:
        g.lineStyle(2.2, PASS_INK, 1);
        g.beginPath();
        g.moveTo(cx - 7, cy + 8);
        g.lineTo(cx - 1, cy);
        g.lineTo(cx - 5, cy - 4);
        g.lineTo(cx + 2, cy - 13);
        g.strokePath();
        break;
      case T.GATE:
        g.lineStyle(2.2, GATE_INK, 1);
        g.beginPath();
        g.moveTo(cx - 7, cy + 8);
        g.lineTo(cx - 7, cy - 1);
        g.lineTo(cx - 3, cy - 6);
        g.lineTo(cx + 3, cy - 6);
        g.lineTo(cx + 7, cy - 1);
        g.lineTo(cx + 7, cy + 8);
        g.strokePath();
        break;
      case T.CLIMB:
        g.lineStyle(2, CLIMB_INK, 1);
        g.lineBetween(cx - 5, cy - 8, cx - 5, cy + 8);
        g.lineBetween(cx + 5, cy - 8, cx + 5, cy + 8);
        g.lineBetween(cx - 5, cy - 3, cx + 5, cy - 3);
        g.lineBetween(cx - 5, cy + 3, cx + 5, cy + 3);
        break;
      case T.HELI:
        g.lineStyle(1.6, HELI_INK, 1);
        g.strokeCircle(cx, cy, 11);
        g.lineBetween(cx - 4, cy - 4, cx - 4, cy + 4);
        g.lineBetween(cx + 4, cy - 4, cx + 4, cy + 4);
        g.lineBetween(cx - 4, cy, cx + 4, cy);
        break;
      case T.BRIDGE:
        g.fillStyle(BRIDGE_INK, 1);
        for (let i = 0; i < 3; i += 1) g.fillRect(px + 6, py + 8 + i * 8, TS - 12, 4.5);
        break;
      case T.OPEN:
        g.lineStyle(2.4, OPEN_INK, 1);
        for (let seg = 0; seg < 4; seg += 1) {
          const sx = cx - 8 + seg * 4.5;
          g.lineBetween(sx, cy, sx + 3, cy);
        }
        break;
      case T.CRATE:
        g.lineStyle(1.8, CRATE_INK, 1);
        g.strokeRect(cx - 6.5, cy - 6.5, 13, 13);
        g.lineBetween(cx - 6.5, cy, cx + 6.5, cy);
        g.lineBetween(cx, cy - 6.5, cx, cy + 6.5);
        break;
      default:
        break;
    }
  }

  private drawWreck(g: Phaser.GameObjects.Graphics, wreck: Point): void {
    const px = wreck.x * TS;
    const py = wreck.y * TS;
    g.fillStyle(HULL, 1);
    g.lineStyle(1.4, HULL_EDGE, 1);
    g.beginPath();
    g.moveTo(px + 6, py + 22);
    g.lineTo(px + 32, py + 22);
    g.lineTo(px + 27, py + 30);
    g.lineTo(px + 11, py + 30);
    g.closePath();
    g.fillPath();
    g.strokePath();
    g.lineBetween(px + 19, py + 22, px + 19, py + 11);
    g.lineBetween(px + 19, py + 11, px + 27, py + 22);
  }

  private drawCave(g: Phaser.GameObjects.Graphics, cave: Point): void {
    const px = cave.x * TS;
    const py = cave.y * TS;
    g.fillStyle(CAVE_FILL, 0.9);
    g.fillCircle(px + TS / 2, py + 27, 10);
    g.fillStyle(CAVE_HOLE, 1);
    g.fillCircle(px + TS / 2, py + 29, 5.5);
  }

  private buildActors(): void {
    const layer = this.actorLayer;
    if (!layer) return;
    this.playerNodes.length = 0;
    for (let seat = 0; seat < 2; seat += 1) {
      const color = SEAT[seat] ?? SEAT[0];
      const body = this.add.circle(0, 0, 9, color).setStrokeStyle(2.5, WHITE);
      const label = this.add
        .text(0, -17, seat === 0 ? "YOU" : "BOT", {
          fontFamily: "monospace",
          fontSize: "9px",
          fontStyle: "bold",
          color: seat === 0 ? INK : MUTED,
        })
        .setOrigin(0.5);
      const node = this.add.container(0, 0, [body, label]);
      layer.add(node);
      this.playerNodes.push(node);
    }
  }

  private syncActors(): void {
    const state = this.session.state;
    const same =
      state.players[0].x === state.players[1].x && state.players[0].y === state.players[1].y;
    state.players.forEach((player, seat) => {
      const node = this.playerNodes[seat];
      if (!node) return;
      const offset = same ? (seat ? 6 : -6) : 0;
      node.setPosition(player.x * TS + TS / 2 + offset, player.y * TS + TS / 2);
      node.setAlpha(player.alive ? 1 : 0.3);
    });

    const ring = this.ringLayer;
    if (!ring) return;
    ring.clear();
    if (state.phase === "playing") {
      const active = state.players[state.turn];
      if (active) {
        ring.lineStyle(2, SEAT[state.turn] ?? WHITE, 0.45);
        ring.strokeCircle(active.x * TS + TS / 2, active.y * TS + TS / 2, 13);
      }
    }
  }

  private syncHint(dt: number): void {
    const ring = this.hintRing;
    if (!ring) return;
    const target = this.session.hintTarget;
    if (this.session.hintTime > 0 && target) {
      ring.setVisible(true);
      ring.setPosition(target.x * TS + TS / 2, target.y * TS + TS / 2);
      this.hintPulse += dt;
      ring.setAlpha(0.45 + 0.45 * Math.sin(this.hintPulse * 7));
    } else {
      ring.setVisible(false);
    }
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTween?.stop();
    text.setText(message).setAlpha(1).setVisible(true);
    this.toastTween = this.tweens.add({
      targets: text,
      alpha: 0,
      delay: 1600,
      duration: 500,
      onComplete: () => text.setVisible(false),
    });
  }

  private announceLevel(): void {
    const state = this.session.state;
    const who = state.turn === 0 ? "You move first" : "Bot moves first";
    this.toast(`Level ${this.session.levelIndex}: ${state.levelName} - ${who}`);
  }

  /* --------------------------------- dialogs -------------------------------- */

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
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

  private openCraft(): void {
    if (this.isBlocked()) return;
    this.renderCraft();
  }

  private renderCraft(): void {
    const player = this.session.player;
    const myTurn = this.session.state.turn === 0 && this.session.state.phase === "playing";
    const rows = (Object.keys(RECIPES) as ToolName[])
      .filter((item) => item !== "key")
      .map((item) => {
        const recipe = RECIPES[item];
        const costs = (Object.keys(recipe) as ResourceName[])
          .map((res) => `${LABEL[res]} ${player.inv[res]}/${recipe[res] ?? 0}`)
          .join(" \u00b7 ");
        const ok = myTurn && canCraft(player, item);
        return h(
          "div",
          { class: "li-craft-row" },
          h("span", { text: `${LABEL[item]} - ${costs}` }),
          h(
            "button",
            {
              class: "shell-button",
              type: "button",
              disabled: !ok,
              onclick: () => {
                this.session.craft(item);
                this.afterPlayerAction();
                this.renderCraft();
              },
            },
            "Craft",
          ),
        );
      });
    this.shell.showDialog("craft", {
      title: "Craft",
      wide: true,
      body: h("div", {}, ...rows),
    });
  }

  private openBag(): void {
    if (this.isBlocked()) return;
    this.renderBag();
  }

  private renderBag(): void {
    const player = this.session.player;
    const myTurn = this.session.state.turn === 0 && this.session.state.phase === "playing";
    const row = (name: ResourceName | ToolName, count: number): HTMLElement =>
      h(
        "div",
        { class: "li-craft-row" },
        h("span", { text: `${LABEL[name]} x${count}` }),
        name === "herb"
          ? h(
              "button",
              {
                class: "shell-button",
                type: "button",
                disabled: !(myTurn && count > 0 && player.hp < MAX_HP),
                onclick: () => {
                  this.session.useHerb();
                  this.afterPlayerAction();
                  this.renderBag();
                },
              },
              "Use",
            )
          : null,
      );
    this.shell.showDialog("bag", {
      title: "Backpack",
      wide: true,
      body: h(
        "div",
        {},
        ...RES.map((res) => row(res, player.inv[res])),
        ...TOOLS.map((tool) => row(tool, player.tools[tool])),
      ),
    });
  }

  private handleResult(result: LostIslandResult): void {
    this.updateHud();
    const title = result.draw
      ? "Draw"
      : result.won
        ? "You escaped!"
        : this.session.player.alive
          ? "Bot wins"
          : "Out of HP";
    const lines: string[] = [
      `Level ${result.level} \u00b7 ${result.name}`,
      result.reason,
      `Time ${formatClock(result.timeUsed)} of ${formatClock(result.timeLimit)}.`,
    ];
    if (result.best) lines.push("New best time!");
    else if (result.bestTime !== null) lines.push(`Best ${formatClock(result.bestTime)}.`);
    if (result.cheated) lines.push("Assisted run - the campaign does not advance.");
    if (result.won && !result.cheated) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else lines.push(`Level ${result.level} cleared.`);
    }

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next level" : result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({
        label: "Try again",
        variant: "primary",
        onClick: () => this.restartLevel(),
      });
    }
    this.shell.showDialog("result", { title, body: lines.join(" "), actions });
  }

  private resetView(): void {
    this.walkTarget = null;
    this.walkAcc = 0;
    this.walkStuck = 0;
    this.lastWalkFrom = "";
    this.boardKey = "";
    this.drawBoard();
    this.updateHud();
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const player = session.player;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("status", session.statusText());
    this.shell.setChip("time", formatClock(state.timeLeft));
    this.shell.setChip("turn", String(state.turnCount));
    this.shell.setChip(
      "hp",
      "\u2665".repeat(Math.max(0, player.hp)) + "\u2661".repeat(Math.max(0, MAX_HP - player.hp)),
    );
    this.shell.setChip("ap", String(state.phase === "playing" && state.turn === 0 ? player.ap : 0));
    const rival = this.session.rival;
    this.shell.setChip("rival", `BOT ${"\u2665".repeat(Math.max(0, rival.hp))}`);
    const best = session.bestForLevel;
    this.shell.setChip("best", best === null ? "\u2013" : formatClock(best));
  }
}
