/*
 * Phaser view for Lost Island. Rules and campaign state live in
 * logic.ts/session.ts; this file draws the island, survivors, loot and
 * markers with the shared pixel kit, and turns keyboard, pointer and
 * touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  integerScale,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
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

const C = cartridge("lost-island");

/* Island art on the VGA set; the cartridge carries the game's identity. */
const SEA = C.field;
const SEA_DEEP = C.fieldDeep;
const SAND = snapToPalette("#c8a878");
const SAND_DEEP = MIX.brown;
const HINT = snapToPalette(0xfde047);
const WHITE = VGA.white;
const BLACK = VGA.black;
/** Survivor colours: the player takes the cartridge accent, the rival its red. */
const SEAT = [C.accent, C.rival] as const;

interface TileBase {
  base: number;
  edge: number;
}

const TILE_BASE: Record<number, TileBase> = {
  [T.BEACH]: { base: SAND, edge: SAND_DEEP },
  [T.GRASS]: { base: VGA.green, edge: MIX.deepGreen },
  [T.FOREST]: { base: MIX.deepGreen, edge: BLACK },
  [T.ROCK]: { base: VGA.gray, edge: MIX.inkMuted },
  [T.RIVER]: { base: MIX.deepNavy, edge: BLACK },
  [T.SWAMP]: { base: VGA.olive, edge: MIX.deepOlive },
  [T.PASS]: { base: MIX.brown, edge: BLACK },
  [T.HELI]: { base: VGA.silver, edge: MIX.inkMuted },
  [T.BRIDGE]: { base: MIX.brown, edge: BLACK },
  [T.OPEN]: { base: VGA.green, edge: MIX.deepGreen },
  [T.GATE]: { base: VGA.purple, edge: MIX.deepPurple },
  [T.CLIMB]: { base: VGA.gray, edge: MIX.inkMuted },
  [T.SCREE]: { base: VGA.gray, edge: MIX.inkMuted },
  [T.CRATE]: { base: MIX.brown, edge: BLACK },
  [T.VINE]: { base: VGA.green, edge: MIX.deepGreen },
};

const RES_COLOR: Record<ResourceName, number> = {
  wood: MIX.brown,
  vine: VGA.green,
  stone: VGA.gray,
  cloth: VGA.silver,
  herb: VGA.lime,
};

const TOOL_COLOR: Record<ToolName, number> = {
  bridge: MIX.brown,
  rope: VGA.green,
  ladder: VGA.gray,
  key: VGA.yellow,
  flare: VGA.magenta,
};

/* ------------------------------ sprite bitmaps ----------------------------- */

const PALM_ROWS = [
  ".....LL.......",
  "....LLLL......",
  "..LL.LL.LL....",
  ".LLLLLLLLLL...",
  "..LLlLLlLL....",
  "....LLLL......",
  ".....TT.......",
  ".....TT.......",
  ".....tT.......",
  "....TT........",
  "....tT........",
  "...TT.........",
] as const;

const WRECK_ROWS = [
  "........M.........",
  "........M.........",
  "...SS...M.........",
  "..SSSS..M...SS....",
  ".SSSSSS.M..SSSS...",
  "SSSSSSSSM.SSSSSS..",
  ".ssssss.M..ssss...",
  "........M.........",
  "..HHHHHHHHHHHHHH..",
  ".HHHHHHHHHHHHHHHH.",
  "..hhhhhhhhhhhhhh..",
  "...hhhhhhhhhhhh...",
] as const;

const CAVE_ROWS = [
  "......GGG.....",
  "....GGGGGGG...",
  "...GGGGGGGGG..",
  "..GGgGGGGgGG..",
  ".GGGGKKKKGGGG.",
  "GGGGKKKKKKGGGG",
  "GGgKKKKKKKKgGG",
  ".GGKKKKKKKKGG.",
  "..GKKKKKKKGG..",
  "...GGKKKGGG...",
] as const;

const SURVIVOR_ROWS = [
  "...HHHH...",
  "..HHHHHH..",
  "..HFFFFH..",
  "..FEFEFF..",
  "..FFFFFF..",
  "...FFFF...",
  "..BBBBBB..",
  ".BBBBBBBB.",
  ".BB.BB.BB.",
  "...BBBB...",
  "...B..B...",
  "..SS..SS..",
] as const;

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
  private hintRing: Phaser.GameObjects.Graphics | null = null;
  private toastLayer: Phaser.GameObjects.Container | null = null;
  private toastBox: Phaser.GameObjects.Graphics | null = null;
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
    this.cameras.main.setBackgroundColor(MIX.deepTeal);
    this.world = this.add.container(0, 0);
    this.tileLayer = this.add.graphics();
    this.hintRing = this.add.graphics();
    this.drawHintRing(this.hintRing);
    this.hintRing.setVisible(false);
    this.actorLayer = this.add.container(0, 0);
    this.ringLayer = this.add.graphics();
    this.world.add([this.tileLayer, this.hintRing, this.actorLayer, this.ringLayer]);

    // Status toast: raised silver box with a hard shadow, drawn in screen space.
    this.toastBox = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.black), { bold: true }))
      .setOrigin(0.5);
    this.toastLayer = this.add.container(0, 0, [this.toastBox, this.toastText]).setAlpha(0);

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
    // Whole-pixel art scales in whole steps above 1x; below 1x a fraction is
    // unavoidable on small screens.
    const fit = Math.min(availableW / VIEW_W, availableH / VIEW_H);
    const scale = Math.max(0.12, Math.min(integerScale(fit) || fit, 3.2));
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setScale(scale).setPosition(this.metrics.originX, this.metrics.originY);
    this.positionToast();
  }

  private positionToast(): void {
    if (!this.toastLayer) return;
    this.toastLayer.setPosition(
      Math.round(this.metrics.originX + (VIEW_W * this.metrics.scale) / 2),
      Math.max(15, Math.round(this.metrics.originY - 15)),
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

    // Teal sea with a chunky dithered surface under the island.
    ditherFill(g, 0, 0, VIEW_W, VIEW_H, SEA, SEA_DEEP, DITHER.check50, 4);

    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        this.drawTile(g, tileAt(map.grid, x, y), x, y);
      }
    }

    this.drawWreck(g, map.wreck);
    this.drawCave(g, map.cave);

    // Loot markers last: the wreck and cave props sit on lootable tiles.
    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        if (map.loot[k(x, y)]) this.drawLoot(g, x, y);
      }
    }

    // Raised silver frame hugging the playfield edge, OS-window style.
    bevelRect(g, 0, 0, VIEW_W, VIEW_H, {
      light: WHITE,
      dark: MIX.inkMuted,
      thickness: 2,
    });
  }

  private drawTile(g: Phaser.GameObjects.Graphics, tile: number, x: number, y: number): void {
    const px = x * TS;
    const py = y * TS;
    if (tile === T.WATER) {
      if ((x * 5 + y * 3) % 7 === 0) {
        pixelRect(g, px + 6, py + 14, 10, 2, VGA.cyan);
        pixelRect(g, px + 18, py + 14, 4, 2, VGA.cyan);
        pixelRect(g, px + 22, py + 26, 8, 2, SEA_DEEP);
      }
      return;
    }
    const base = TILE_BASE[tile] ?? TILE_BASE[T.GRASS]!;
    pixelRect(g, px, py, TS, TS, base.base);
    pixelRect(g, px + TS - 1, py, 1, TS, base.edge);
    pixelRect(g, px, py + TS - 1, TS, 1, base.edge);
    this.drawGlyph(g, tile, px, py);
  }

  private drawGlyph(g: Phaser.GameObjects.Graphics, tile: number, px: number, py: number): void {
    const cx = px + TS / 2;
    const cy = py + TS / 2;
    switch (tile) {
      case T.BEACH:
        pixelRect(g, px + 8, py + 12, 2, 2, VGA.yellow);
        pixelRect(g, px + 26, py + 8, 2, 2, WHITE);
        pixelRect(g, px + 20, py + 27, 2, 2, SAND_DEEP);
        pixelRect(g, px + 12, py + 30, 4, 1, SAND_DEEP);
        break;
      case T.GRASS:
        pixelRect(g, px + 8, py + 14, 2, 3, VGA.lime);
        pixelRect(g, px + 11, py + 16, 2, 2, VGA.lime);
        pixelRect(g, px + 25, py + 26, 2, 3, MIX.deepGreen);
        pixelRect(g, px + 18, py + 8, 2, 2, VGA.lime);
        break;
      case T.FOREST:
        stampSprite(
          g,
          PALM_ROWS,
          { L: VGA.green, l: VGA.lime, T: MIX.brown, t: MIX.brownLight },
          cx,
          cy + 1,
          2,
        );
        break;
      case T.VINE:
        pixelLine(g, px + 12, py + 34, px + 12, py + 8, VGA.green, 2);
        pixelRect(g, px + 14, py + 10, 6, 2, VGA.lime);
        pixelRect(g, px + 8, py + 18, 6, 2, VGA.lime);
        pixelRect(g, px + 14, py + 26, 8, 2, MIX.deepGreen);
        break;
      case T.SCREE:
        pixelEllipse(g, px + 12, py + 24, 6, 4, VGA.silver);
        pixelEllipse(g, px + 26, py + 27, 5, 3, MIX.inkMuted);
        pixelEllipse(g, px + 21, py + 13, 4, 2, WHITE);
        break;
      case T.SWAMP:
        pixelEllipse(g, cx, cy + 4, 11, 4, MIX.deepOlive);
        pixelRect(g, px + 8, py + 16, 8, 2, MIX.brown);
        pixelRect(g, px + 22, py + 16, 6, 2, MIX.brown);
        pixelRect(g, px + 14, py + 26, 10, 2, MIX.deepOlive);
        break;
      case T.ROCK:
        pixelEllipse(g, cx, cy + 4, 12, 8, MIX.inkMuted);
        pixelEllipse(g, cx, cy + 2, 10, 6, VGA.gray);
        pixelRect(g, px + 12, py + 12, 5, 2, VGA.silver);
        pixelRect(g, px + 22, py + 16, 3, 2, VGA.silver);
        break;
      case T.RIVER:
        pixelRect(g, px + 6, py + 12, 12, 2, VGA.cyan);
        pixelRect(g, px + 20, py + 12, 6, 2, VGA.cyan);
        pixelRect(g, px + 10, py + 24, 14, 2, VGA.blue);
        break;
      case T.PASS:
        pixelEllipse(g, px + 8, py + 20, 7, 12, MIX.brownLight);
        pixelEllipse(g, px + 30, py + 20, 7, 12, MIX.brownLight);
        pixelRect(g, px + 16, py + 26, 6, 2, MIX.brown);
        pixelRect(g, px + 18, py + 30, 6, 2, MIX.brown);
        break;
      case T.GATE:
        pixelRect(g, px + 8, py + 10, 4, 22, VGA.gray);
        pixelRect(g, px + 26, py + 10, 4, 22, VGA.gray);
        pixelRect(g, px + 8, py + 10, 22, 4, VGA.gray);
        pixelRect(g, px + 12, py + 14, 14, 18, MIX.deepPurple);
        pixelRect(g, px + 16, py + 20, 6, 10, BLACK);
        pixelRect(g, px + 10, py + 12, 2, 2, VGA.silver);
        pixelRect(g, px + 26, py + 12, 2, 2, VGA.silver);
        break;
      case T.CLIMB:
        pixelRect(g, px + 12, py + 6, 3, 26, MIX.inkMuted);
        pixelRect(g, px + 23, py + 6, 3, 26, MIX.inkMuted);
        for (let i = 0; i < 4; i += 1) pixelRect(g, px + 12, py + 9 + i * 7, 14, 2, VGA.silver);
        break;
      case T.HELI:
        wellRect(g, px + 5, py + 5, TS - 10, TS - 10, VGA.gray, {
          light: WHITE,
          dark: MIX.inkMuted,
        });
        pixelEllipseOutline(g, cx, cy, 11, 11, VGA.yellow, 2);
        pixelRect(g, px + 14, py + 14, 2, 10, BLACK);
        pixelRect(g, px + 22, py + 14, 2, 10, BLACK);
        pixelRect(g, px + 16, py + 18, 6, 2, BLACK);
        break;
      case T.BRIDGE:
        for (let i = 0; i < 3; i += 1) {
          pixelRect(g, px + 4, py + 8 + i * 8, TS - 8, 5, MIX.brownLight);
          pixelRect(g, px + 4, py + 12 + i * 8, TS - 8, 1, MIX.brown);
        }
        pixelRect(g, px + 4, py + 6, 2, 26, BLACK);
        pixelRect(g, px + TS - 6, py + 6, 2, 26, BLACK);
        break;
      case T.OPEN:
        pixelRect(g, px + 4, py + 10, 4, 22, VGA.gray);
        pixelRect(g, px + TS - 8, py + 10, 4, 22, VGA.gray);
        pixelRect(g, px + 8, py + 26, TS - 16, 4, MIX.brownLight);
        pixelRect(g, px + 8, py + 14, TS - 16, 2, MIX.brown);
        break;
      case T.CRATE:
        pixelRect(g, px + 8, py + 8, 22, 22, MIX.brownLight);
        pixelRect(g, px + 18, py + 8, 2, 22, MIX.brown);
        pixelRect(g, px + 8, py + 18, 22, 2, MIX.brown);
        pixelRect(g, px + 8, py + 28, 22, 2, BLACK);
        pixelRect(g, px + 28, py + 8, 2, 22, BLACK);
        break;
      default:
        break;
    }
  }

  private drawLoot(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const px = x * TS + TS - 11;
    const py = y * TS + TS - 11;
    pixelRect(g, px, py, 8, 8, BLACK);
    pixelRect(g, px + 1, py + 1, 6, 6, C.reward);
    pixelRect(g, px + 2, py + 2, 4, 4, VGA.lime);
    pixelRect(g, px + 3, py + 3, 2, 2, WHITE);
  }

  private drawWreck(g: Phaser.GameObjects.Graphics, wreck: Point): void {
    stampSprite(
      g,
      WRECK_ROWS,
      { M: MIX.brown, S: VGA.silver, s: VGA.gray, H: MIX.brownLight, h: MIX.brown },
      wreck.x * TS + TS / 2,
      wreck.y * TS + TS / 2,
      2,
    );
  }

  private drawCave(g: Phaser.GameObjects.Graphics, cave: Point): void {
    stampSprite(
      g,
      CAVE_ROWS,
      { G: VGA.gray, g: MIX.inkMuted, K: BLACK },
      cave.x * TS + TS / 2,
      cave.y * TS + TS / 2,
      2,
    );
  }

  private drawHintRing(g: Phaser.GameObjects.Graphics): void {
    pixelEllipseOutline(g, 0, 0, 15, 13, HINT, 2);
    pixelRect(g, -2, -16, 4, 2, HINT);
    pixelRect(g, -2, 14, 4, 2, HINT);
    pixelRect(g, -17, -2, 2, 4, HINT);
    pixelRect(g, 15, -2, 2, 4, HINT);
  }

  private buildActors(): void {
    const layer = this.actorLayer;
    if (!layer) return;
    this.playerNodes.length = 0;
    for (let seat = 0; seat < 2; seat += 1) {
      const color = SEAT[seat] ?? SEAT[0];
      const body = this.add.graphics();
      stampSprite(
        body,
        SURVIVOR_ROWS,
        { H: MIX.brown, F: MIX.brownLight, E: BLACK, B: color, S: BLACK },
        0,
        -1,
        2,
      );
      pixelEllipse(body, 0, 12, 8, 2, BLACK);
      const label = this.add
        .text(0, -20, seat === 0 ? "YOU" : "BOT", pixelTextStyle(12, hex(color), { bold: true }))
        .setOrigin(0.5)
        .setShadow(1, 1, "#000000", 0, true, true);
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
      node.setAlpha(player.alive ? 1 : 0.35);
    });

    const ring = this.ringLayer;
    if (!ring) return;
    ring.clear();
    if (state.phase === "playing") {
      const active = state.players[state.turn];
      if (active) {
        pixelEllipseOutline(
          ring,
          active.x * TS + TS / 2,
          active.y * TS + TS / 2,
          15,
          13,
          SEAT[state.turn] ?? WHITE,
          2,
        );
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
      // Stepped pulse: five discrete alpha levels, no smooth curve.
      const step = Math.floor((1 + Math.sin(this.hintPulse * 7)) * 2) / 4;
      ring.setAlpha(0.35 + step * 0.65);
    } else {
      ring.setVisible(false);
    }
  }

  private toast(message: string): void {
    const text = this.toastText;
    const box = this.toastBox;
    const layer = this.toastLayer;
    if (!text || !box || !layer) return;
    this.toastTween?.stop();
    text.setText(message);
    const width = Math.max(180, Math.ceil(text.width) + 24);
    const height = 26;
    const left = -Math.floor(width / 2);
    box.clear();
    hardShadow(box, left, -13, width, height, 2);
    bevelRect(box, left, -13, width, height, {
      fill: VGA.silver,
      light: WHITE,
      dark: MIX.inkMuted,
    });
    layer.setAlpha(1).setVisible(true);
    this.toastTween = this.tweens.add({
      targets: layer,
      alpha: 0,
      delay: 1700,
      duration: 320,
      ease: (t: number) => Phaser.Math.Easing.Stepped(t, 4),
      onComplete: () => layer.setVisible(false),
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

  private openBag(): void {
    if (this.isBlocked()) return;
    this.renderBag();
  }

  /** Navy status strip used at the top of the game panels. */
  private panelStatus(text: string): HTMLElement {
    const strip = h("div", { text });
    strip.style.cssText =
      "padding:3px 6px;background:#000080;color:#fff;font-size:12px;font-weight:700;" +
      "letter-spacing:.04em;text-transform:uppercase;";
    return strip;
  }

  private swatch(color: number): HTMLElement {
    const node = h("span", {});
    node.style.cssText =
      `width:12px;height:12px;flex:0 0 auto;border:1px solid #000000;background:${hex(color)};`;
    return node;
  }

  private panelNote(text: string, tone: "muted" | "info" = "muted"): HTMLElement {
    const node = h("p", { text });
    node.style.cssText =
      "margin:0;padding:4px 6px;font-size:12px;" +
      (tone === "info"
        ? "background:#dfdfdf;color:#000000;border:2px solid #808080;"
        : "background:#dfdfdf;color:#404040;border:2px solid #808080;");
    return node;
  }

  private renderCraft(): void {
    const player = this.session.player;
    const myTurn = this.session.state.turn === 0 && this.session.state.phase === "playing";
    const items = (Object.keys(RECIPES) as ToolName[]).filter((item) => item !== "key");

    const status = this.panelStatus(
      `${myTurn ? "Your turn" : "Rival turn"} \u00b7 ${player.ap} AP \u00b7 ${formatClock(this.session.state.timeLeft)} left`,
    );

    const rows = items.map((item) => {
      const recipe = RECIPES[item];
      const costs = (Object.keys(recipe) as ResourceName[]).map((res) => {
        const have = player.inv[res];
        const need = recipe[res] ?? 0;
        const enough = have >= need;
        const chip = h("span", { text: `${LABEL[res]} ${have}/${need}` });
        chip.style.cssText =
          "padding:1px 4px;border:1px solid " +
          (enough ? "#006400" : "#c00000") +
          ";background:#ffffff;font-size:12px;font-weight:700;color:" +
          (enough ? "#006400" : "#c00000") +
          ";";
        return chip;
      });

      const ok = myTurn && canCraft(player, item);
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: !ok,
          title: !myTurn
            ? "Wait for your turn"
            : ok
              ? `Craft ${LABEL[item]}`
              : "Not enough materials",
          onclick: () => {
            this.session.craft(item);
            this.afterPlayerAction();
            this.renderCraft();
          },
        },
        "Craft",
      );
      button.style.marginLeft = "auto";

      const name = h("span", { text: LABEL[item] });
      name.style.cssText = "min-width:92px;font-weight:700;font-size:12px;color:#000000;";
      const cost = h("span", {}, ...costs);
      cost.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;flex:1 1 auto;";
      const owned = h("span", { text: player.tools[item] > 0 ? `\u00d7${player.tools[item]}` : "" });
      owned.style.cssText = "min-width:24px;text-align:right;font-size:12px;color:#404040;";

      const row = h("div", {}, this.swatch(TOOL_COLOR[item]), name, cost, owned, button);
      row.style.cssText =
        "display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 2px;" +
        "border-bottom:2px solid #dfdfdf;";
      return row;
    });

    const anyCraftable = items.some((item) => canCraft(player, item));
    const footer = this.panelNote(
      !myTurn
        ? "Crafting opens on your turn."
        : anyCraftable
          ? "Craft a kit, then walk into the river or barrier to use it."
          : "Gather more materials - search tiles with the gem marker.",
    );

    const body = h("div", {}, status, ...rows, footer);
    body.style.cssText = "display:grid;gap:0;";
    this.shell.showDialog("craft", { title: "Craft", wide: true, body });
  }

  private renderBag(): void {
    const player = this.session.player;
    const myTurn = this.session.state.turn === 0 && this.session.state.phase === "playing";
    const status = this.panelStatus(
      `${myTurn ? "Your turn" : "Rival turn"} \u00b7 HP ${player.hp}/${MAX_HP} \u00b7 ${formatClock(this.session.state.timeLeft)} left`,
    );

    const herbButton = (count: number): HTMLButtonElement => {
      const ok = myTurn && count > 0 && player.hp < MAX_HP;
      return h(
        "button",
        {
          class: "shell-button",
          type: "button",
          disabled: !ok,
          title: !myTurn
            ? "Wait for your turn"
            : count <= 0
              ? "No herbs"
              : player.hp >= MAX_HP
                ? "Health is full"
                : "Use a herb (+1 HP)",
          onclick: () => {
            this.session.useHerb();
            this.afterPlayerAction();
            this.renderBag();
          },
        },
        "Use",
      );
    };

    const row = (
      label: string,
      count: number,
      color: number,
      action: HTMLElement | null = null,
    ): HTMLElement => {
      const empty = count === 0;
      const name = h("span", { text: label });
      name.style.cssText =
        `flex:1 1 auto;font-size:12px;font-weight:700;color:${empty ? "#808080" : "#000000"};`;
      const amount = h("b", { text: `\u00d7${count}` });
      amount.style.cssText =
        `min-width:28px;text-align:right;font-size:12px;color:${empty ? "#808080" : "#000000"};`;
      const node = h("div", {}, this.swatch(color), name, amount, action);
      node.style.cssText =
        "display:flex;align-items:center;gap:6px;padding:3px 2px;" +
        "border-bottom:2px solid #dfdfdf;min-height:28px;";
      return node;
    };

    const resources = RES.map((res) =>
      row(LABEL[res], player.inv[res], RES_COLOR[res], res === "herb" ? herbButton(player.inv.herb) : null),
    );
    const tools = TOOLS.map((tool) => row(LABEL[tool], player.tools[tool], TOOL_COLOR[tool]));

    const section = (title: string, rows: HTMLElement[], empty: string | null): HTMLElement => {
      const head = h("h3", { text: title });
      head.style.cssText =
        "margin:0;padding:2px 0;border-bottom:2px solid #808080;font-size:12px;" +
        "letter-spacing:.08em;text-transform:uppercase;color:#000080;";
      const wrap = h("section", {}, head, ...rows, empty ? this.panelNote(empty) : null);
      wrap.style.cssText = "display:grid;gap:2px;";
      return wrap;
    };

    const noResources = RES.every((res) => player.inv[res] === 0);
    const noTools = TOOLS.every((tool) => player.tools[tool] === 0);
    const body = h(
      "div",
      {},
      status,
      section(
        "Resources",
        resources,
        noResources ? "Nothing gathered yet - search tiles with the gem marker." : null,
      ),
      section("Tools", tools, noTools ? "No tools yet - craft kits from the Craft panel (K)." : null),
    );
    body.style.cssText = "display:grid;gap:10px;";
    this.shell.showDialog("bag", { title: "Backpack", wide: true, body });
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
    this.shell.showDialog("result", {
      title,
      body: lines.join("\n"),
      outcome: result.draw ? "draw" : result.won ? "win" : "lose",
      actions,
    });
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
