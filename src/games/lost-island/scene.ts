/*
 * Phaser view for Lost Island. Rules and campaign state live in
 * logic.ts/session.ts; this file draws the island, survivors, loot and
 * markers with the shared pixel kit, and turns keyboard, pointer and
 * touch-pad input into actions.
 */
import Phaser from "phaser";
import { icon } from "../../app/components/icon";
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  DIR4,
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

/** Stage gutter around the monitor, in screen pixels. */
const SCREEN_MARGIN = 8;
/** Monitor casing around the playfield, in screen pixels. */
const BEZEL_X = 6;
const BEZEL_TOP = 6;
/** Thicker chin under the screen: room for the power LED. */
const BEZEL_BOTTOM = 14;

/**
 * Deterministic 0..1 noise for tile variation. Same cell always paints the
 * same way, so redraws during play never shimmer.
 */
function hash(x: number, y: number, salt = 0): number {
  let h =
    Math.imul(x + 0x9e37, 374761393) ^
    Math.imul(y + 0x85eb, 668265263) ^
    Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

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

/**
 * Board zoom for the stage. The island keeps its aspect and fills the space;
 * above 1x fractional scales are allowed because a whole-step floor leaves the
 * board half the size it could be on a wide screen.
 */
export function fitBoardScale(width: number, height: number, padReserve = 0): number {
  const availableW = Math.max(160, width - SCREEN_MARGIN * 2 - BEZEL_X * 2);
  const availableH = Math.max(
    140,
    height - SCREEN_MARGIN * 2 - BEZEL_TOP - BEZEL_BOTTOM - padReserve,
  );
  const fit = Math.min(availableW / VIEW_W, availableH / VIEW_H);
  return Math.max(0.12, Math.min(fit, 3.2));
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
  private backdrop: Phaser.GameObjects.Graphics | null = null;
  private frameLayer: Phaser.GameObjects.Graphics | null = null;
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
  private actionBar: HTMLElement | null = null;
  private statusBar: HTMLElement | null = null;
  private statusLabel: HTMLElement | null = null;
  private ribbonDot: HTMLElement | null = null;
  private readonly statusCells = new Map<string, HTMLElement>();
  private readonly actionButtons: { search?: HTMLButtonElement; end?: HTMLButtonElement } = {};
  /** Seat whose turn the monitor LED is showing; -1 when no turn is live. */
  private ledTurn = -1;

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
    this.backdrop = this.add.graphics();
    this.world = this.add.container(0, 0);
    this.tileLayer = this.add.graphics();
    this.hintRing = this.add.graphics();
    this.drawHintRing(this.hintRing);
    this.hintRing.setVisible(false);
    this.actorLayer = this.add.container(0, 0);
    this.ringLayer = this.add.graphics();
    this.world.add([this.tileLayer, this.hintRing, this.actorLayer, this.ringLayer]);
    this.frameLayer = this.add.graphics();

    // Status toast: raised silver box with a hard shadow, drawn in screen space.
    this.toastBox = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(WHITE), { bold: true }))
      .setOrigin(0.5);
    this.toastLayer = this.add.container(0, 0, [this.toastBox, this.toastText]).setAlpha(0);

    this.buildActors();
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    // The level chrome owns the stats; the shell chip drawer stays opt-in.
    this.shell.setHudOpen(false);
    this.buildActionBar();
    this.buildStatusBar();

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.keyboard?.removeAllListeners();
      this.actionBar?.remove();
      this.actionBar = null;
      this.statusBar?.remove();
      this.statusBar = null;
      this.statusLabel = null;
      this.ribbonDot = null;
      this.statusCells.clear();
      this.actionButtons.search = undefined;
      this.actionButtons.end = undefined;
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
    this.syncLed();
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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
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

  /** Loads an arbitrary level for practice; the campaign never advances. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
    this.announceLevel();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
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
    if (action === "newmap") {
      // A new island invalidates the walk target, hint and cached board.
      this.resetView();
      this.toast("New island generated");
      return;
    }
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

  /* ------------------------------ action bar ------------------------------- */

  /**
   * Level ribbon above the board. One raised primary action carries the
   * hierarchy; the rest are flat text items, so the strip reads as an OS menu
   * bar instead of a row of identical boxes. Touch layouts keep the pad.
   */
  private buildActionBar(): void {
    if (this.padVisible) return;
    const dot = h("span", { class: "lost-turn-dot", "aria-hidden": "true" });
    this.ribbonDot = dot;
    const status = h("span", { class: "lost-turn-text" });
    status.setAttribute("aria-live", "polite");
    this.statusLabel = status;

    const flat = (label: string, iconName: string, onClick: () => void): HTMLButtonElement =>
      h(
        "button",
        { class: "lost-flat", type: "button", onclick: onClick },
        icon(iconName),
        h("span", { text: label }),
      );

    this.actionButtons.search = h(
      "button",
      { class: "shell-button primary", type: "button", onclick: () => this.doSearch() },
      icon("search"),
      h("span", { text: "Search" }),
    );
    this.actionButtons.search.style.cssText =
      "display:inline-flex;align-items:center;gap:4px;white-space:nowrap;";
    this.actionButtons.end = flat("End turn", "skipForward", () => this.endTurn());

    const bar = h(
      "div",
      { class: "lost-ribbon", role: "toolbar", "aria-label": "Game actions" },
      h("span", { class: "lost-turn" }, dot, status),
      h("span", { class: "lost-ribbon-spacer" }),
      this.actionButtons.search,
      this.actionButtons.end,
      flat("Hint", "lightbulb", () => this.hint()),
      flat("Craft", "wrench", () => this.openCraft()),
      flat("Bag", "backpack", () => this.openBag()),
    );
    this.actionBar = bar;
    this.shell.stage.insertBefore(bar, this.shell.viewport);
  }

  /**
   * OS status bar under the board: one sunken strip of divided readouts
   * replaces the eight boxed chips, and the level name anchors the right end.
   */
  private buildStatusBar(): void {
    if (this.padVisible) return;
    const cell = (key: string, label: string, wide = false): HTMLElement => {
      const value = h("b", { class: "lost-status-value", text: "\u2013" });
      this.statusCells.set(key, value);
      const node = h(
        "span",
        { class: `lost-status-cell${wide ? " is-wide" : ""}` },
        label ? h("span", { class: "lost-status-label", text: label }) : null,
        value,
      );
      return node;
    };
    const name = h("span", { class: "lost-status-name" });
    this.statusCells.set("name", name);
    const bar = h(
      "footer",
      { class: "lost-status", "aria-label": "Level status" },
      cell("level", "LV"),
      cell("time", "TIME"),
      cell("turn", "TURN"),
      cell("hp", "HP"),
      cell("ap", "AP"),
      cell("bot", "BOT"),
      cell("best", "BEST"),
      h("span", { class: "lost-status-cell is-wide" }, name),
    );
    this.statusBar = bar;
    this.shell.stage.append(bar);
  }

  private updateActionBar(): void {
    const state = this.session.state;
    if (this.statusLabel) this.statusLabel.textContent = this.session.statusText();
    if (this.ribbonDot) this.ribbonDot.dataset.turn = state.turn === 0 ? "you" : "bot";
    const myTurn = state.phase === "playing" && state.turn === 0;
    const search = this.actionButtons.search;
    if (search) {
      search.disabled = !myTurn;
      search.style.opacity = myTurn ? "1" : "0.55";
      search.style.cursor = myTurn ? "pointer" : "not-allowed";
    }
    if (this.actionButtons.end) this.actionButtons.end.disabled = !myTurn;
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
    const padReserve = this.padVisible ? Math.min(130, height * 0.22) : 0;
    const scale = fitBoardScale(width, height, padReserve);
    const boardW = VIEW_W * scale;
    const boardH = VIEW_H * scale;
    const screenW = boardW + BEZEL_X * 2;
    const screenH = boardH + BEZEL_TOP + BEZEL_BOTTOM;
    const left = Math.round((width - screenW) / 2);
    const top = Math.round((height - padReserve - screenH) / 2);
    this.metrics = {
      originX: left + BEZEL_X,
      originY: top + BEZEL_TOP,
      scale,
    };
    this.world?.setScale(scale).setPosition(this.metrics.originX, this.metrics.originY);
    this.drawBackdrop(width, height);
    this.drawFrame(this.metrics.originX, this.metrics.originY, boardW, boardH);
    this.positionToast();
  }

  /** Desktop wallpaper behind the screen: deep teal with a coarse dither. */
  private drawBackdrop(width: number, height: number): void {
    const g = this.backdrop;
    if (!g) return;
    g.clear();
    ditherFill(g, 0, 0, width, height, MIX.deepTeal, VGA.black, DITHER.check25, 4);
  }

  /** Monitor casing around the playfield, drawn in screen space so it stays crisp. */
  private drawFrame(x: number, y: number, width: number, height: number): void {
    const g = this.frameLayer;
    if (!g) return;
    g.clear();
    const left = Math.round(x - BEZEL_X);
    const top = Math.round(y - BEZEL_TOP);
    const right = Math.round(x + width + BEZEL_X);
    const bottom = Math.round(y + height + BEZEL_BOTTOM);
    const w = right - left;
    const h = bottom - top;

    // Shadow stays outside the casing so it never covers the playfield.
    pixelRect(g, right, top + 4, 4, h - 4, BLACK);
    pixelRect(g, left + 4, bottom, w - 4, 4, BLACK);

    // Casing bands: wider sides and a chin under the screen.
    pixelRect(g, left, top, w, BEZEL_TOP, VGA.silver);
    pixelRect(g, left, bottom - BEZEL_BOTTOM, w, BEZEL_BOTTOM, VGA.silver);
    pixelRect(g, left, top + BEZEL_TOP, BEZEL_X, height, VGA.silver);
    pixelRect(g, right - BEZEL_X, top + BEZEL_TOP, BEZEL_X, height, VGA.silver);

    // Raised edge: light top/left, dark bottom/right.
    pixelRect(g, left, top, w, 1, WHITE);
    pixelRect(g, left, top, 1, h, WHITE);
    pixelRect(g, left, bottom - 1, w, 1, MIX.inkMuted);
    pixelRect(g, right - 1, top, 1, h, MIX.inkMuted);

    // Black screen mat between the silver casing and the playfield.
    const mat = 2;
    const mx = x - mat;
    const my = y - mat;
    const mw = width + mat * 2;
    const mh = height + mat * 2;
    pixelRect(g, mx, my, mw, mat, BLACK);
    pixelRect(g, mx, my + mh - mat, mw, mat, BLACK);
    pixelRect(g, mx, my, mat, mh, BLACK);
    pixelRect(g, mx + mw - mat, my, mat, mh, BLACK);

    // Casing hardware: corner screws and a power LED showing the live turn.
    this.drawScrew(g, left + 3, top + 3);
    this.drawScrew(g, right - 7, top + 3);
    this.drawScrew(g, left + 3, bottom - BEZEL_BOTTOM + 5);
    const ledX = right - 12;
    const ledY = bottom - BEZEL_BOTTOM + 5;
    pixelRect(g, ledX, ledY, 6, 4, BLACK);
    pixelRect(
      g,
      ledX + 1,
      ledY + 1,
      4,
      2,
      this.ledTurn === 0 ? VGA.yellow : this.ledTurn === 1 ? VGA.red : MIX.inkMuted,
    );
  }

  private drawScrew(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x, y, 4, 4, MIX.inkMuted);
    pixelRect(g, x, y, 3, 3, VGA.gray);
    pixelRect(g, x + 1, y + 1, 1, 1, VGA.silver);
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

    // Sea first: a chunky dithered surface with sparse waves.
    ditherFill(g, 0, 0, VIEW_W, VIEW_H, SEA, SEA_DEEP, DITHER.check50, 4);
    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        if (tileAt(map.grid, x, y) === T.WATER) this.drawWater(g, x, y);
      }
    }

    // Ground fills, then blends, so borders can cross tile edges.
    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        const tile = tileAt(map.grid, x, y);
        if (tile !== T.WATER) this.fillGround(g, tile, x, y);
      }
    }

    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        const tile = tileAt(map.grid, x, y);
        if (tile === T.WATER) continue;
        for (let dir = 0; dir < 4; dir += 1) {
          const nx = x + (dir === 0 ? 1 : dir === 1 ? -1 : 0);
          const ny = y + (dir === 2 ? 1 : dir === 3 ? -1 : 0);
          const open = inB(nx, ny);
          const other = open ? tileAt(map.grid, nx, ny) : T.WATER;
          if (other === tile) continue;
          if (other === T.WATER) this.drawCoast(g, x, y, dir, open);
          else this.drawBlend(g, tile, other, x, y, dir);
        }
      }
    }

    // Detail and props: palms are collected and stamped after the ground so
    // neighbouring canopies overlap into a jungle instead of a grid.
    const palms: Array<[number, number, number, boolean]> = [];
    for (let y = 0; y < IH; y += 1) {
      for (let x = 0; x < IW; x += 1) {
        const tile = tileAt(map.grid, x, y);
        if (tile === T.WATER) continue;
        this.drawDetail(g, tile, x, y);
        if (tile === T.FOREST) {
          const crowded = this.forestNeighbours(map.grid, x, y) > 0;
          const tall = crowded && hash(x, y, 7) > 0.55;
          palms.push([
            x * TS + TS / 2 + Math.round((hash(x, y, 8) - 0.5) * 8),
            y * TS + TS / 2 + 1 + Math.round((hash(x, y, 9) - 0.5) * 4),
            tall ? 3 : 2,
            hash(x, y, 10) > 0.5,
          ]);
        } else {
          this.drawGlyph(g, tile, x * TS, y * TS);
        }
      }
    }
    for (const [wx, wy, scale, flip] of palms) {
      const rows = flip ? PALM_ROWS.map((row) => row.split("").reverse().join("")) : PALM_ROWS;
      stampSprite(
        g,
        rows,
        { L: VGA.green, l: VGA.lime, T: MIX.brown, t: MIX.brownLight },
        wx,
        wy,
        scale,
      );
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

  private fillGround(g: Phaser.GameObjects.Graphics, tile: number, x: number, y: number): void {
    const px = x * TS;
    const py = y * TS;
    const base = TILE_BASE[tile] ?? TILE_BASE[T.GRASS]!;
    pixelRect(g, px, py, TS, TS, base.base);
    // A hashed patch of the darker step breaks the flat fill; no tile border.
    ditherFill(
      g,
      px + Math.floor(hash(x, y, 1) * 14),
      py + Math.floor(hash(x, y, 2) * 14),
      10 + Math.floor(hash(x, y, 3) * 8),
      10,
      base.base,
      base.edge,
      DITHER.check25,
      2,
    );
  }

  private drawWater(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const grid = this.session.state.map.grid;
    const px = x * TS;
    const py = y * TS;
    const level = this.session.levelIndex;
    let open = true;
    for (let dy = -1; dy <= 1 && open; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        if (!inB(x + dx, y + dy) || tileAt(grid, x + dx, y + dy) !== T.WATER) {
          open = false;
          break;
        }
      }
    }

    // Decorative islets live in open water, far from anything walkable.
    const roll = hash(x, y, 40 + level * 3);
    if (open && roll > 0.94) {
      this.drawIslet(g, x, y);
      return;
    }

    const r = hash(x, y, 4 + level);
    if (r < 0.08) {
      pixelRect(g, px + 20, py + 18, 3, 1, VGA.cyan);
      pixelRect(g, px + 24, py + 20, 3, 1, VGA.cyan);
    } else if (r > 0.45) {
      const wx = px + 5 + Math.floor(hash(x, y, 5 + level) * 12);
      const wy = py + 8 + Math.floor(hash(x, y, 6 + level) * 22);
      pixelRect(g, wx, wy, 8 + Math.floor(r * 8), 2, VGA.cyan);
      pixelRect(g, wx + 3, wy + 2, 4, 1, SEA_DEEP);
    }

    // Bays (water hugging two or more land sides) get calmer double ripples.
    const shore = DIR4.filter(([dx, dy]) => tileAt(grid, x + dx, y + dy) !== T.WATER).length;
    if (shore >= 2) {
      pixelRect(g, px + 10, py + 12, 8, 1, VGA.cyan);
      pixelRect(g, px + 20, py + 14, 6, 1, VGA.cyan);
      pixelRect(g, px + 14, py + 26, 10, 1, SEA_DEEP);
    }

    if (open && roll < 0.06) {
      pixelRect(g, px + 16, py + 20, 2, 1, VGA.magenta);
      pixelRect(g, px + 14, py + 22, 6, 1, VGA.magenta);
      pixelRect(g, px + 15, py + 24, 4, 1, MIX.deepMaroon);
    }
  }

  /** Tiny offshore islet: sand disc, foam, and one prop. */
  private drawIslet(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const cx = x * TS + TS / 2;
    const cy = y * TS + TS / 2;
    pixelEllipse(g, cx, cy + 5, 13, 4, SEA_DEEP);
    pixelEllipse(g, cx, cy + 3, 12, 5, SAND_DEEP);
    pixelEllipse(g, cx, cy + 2, 10, 4, SAND);
    if (hash(x, y, 41) > 0.5) {
      stampSprite(
        g,
        PALM_ROWS,
        { L: VGA.green, l: VGA.lime, T: MIX.brown, t: MIX.brownLight },
        cx,
        cy - 4,
        1,
      );
    } else {
      pixelEllipse(g, cx, cy - 1, 4, 3, VGA.gray);
      pixelRect(g, cx - 2, cy - 2, 2, 1, VGA.silver);
    }
    pixelRect(g, cx - 13, cy + 2, 2, 1, WHITE);
    pixelRect(g, cx + 12, cy + 5, 2, 1, WHITE);
    pixelRect(g, cx - 6, cy + 7, 3, 1, WHITE);
  }

  /** Dithered band along one shared edge; kills the hard tile border. */
  private drawBlend(
    g: Phaser.GameObjects.Graphics,
    tile: number,
    other: number,
    x: number,
    y: number,
    dir: number,
  ): void {
    const base = TILE_BASE[tile] ?? TILE_BASE[T.GRASS]!;
    const accent = TILE_BASE[other] ?? TILE_BASE[T.GRASS]!;
    const depth = 4 + Math.round(hash(x, y, dir + 11) * 4);
    const [ex, ey, ew, eh] = this.edgeRect(x * TS, y * TS, dir, depth);
    ditherFill(g, ex, ey, ew, eh, base.base, accent.base, DITHER.check50, 2);
    const [ix, iy, iw, ih] = this.edgeRect(x * TS, y * TS, dir, 2);
    ditherFill(g, ix, iy, iw, ih, base.base, accent.edge, DITHER.check25, 1);
  }

  /** Sand shallows, foam dashes and a water shadow where land meets sea. */
  private drawCoast(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    dir: number,
    open: boolean,
  ): void {
    const px = x * TS;
    const py = y * TS;
    const tile = tileAt(this.session.state.map.grid, x, y);
    const base = TILE_BASE[tile] ?? TILE_BASE[T.GRASS]!;
    const [bx, by, bw, bh] = this.edgeRect(px, py, dir, 7);
    ditherFill(g, bx, by, bw, bh, base.base, SAND, DITHER.check50, 2);
    const [sx, sy, sw, sh] = this.edgeRect(px, py, dir, 3);
    ditherFill(g, sx, sy, sw, sh, SAND, SAND_DEEP, DITHER.check50, 1);

    for (let i = 3; i < TS - 3; i += 6) {
      if (hash(x * 31 + i, y, dir + 21) < 0.35) continue;
      if (dir === 0) pixelRect(g, px + TS - 2, py + i, 2, 3, WHITE);
      else if (dir === 1) pixelRect(g, px, py + i, 2, 3, WHITE);
      else if (dir === 2) pixelRect(g, px + i, py + TS - 2, 3, 2, WHITE);
      else pixelRect(g, px + i, py, 3, 2, WHITE);
    }

    if (!open) return;
    const ox = dir === 0 ? px + TS : dir === 1 ? px - 2 : px;
    const oy = dir === 2 ? py + TS : dir === 3 ? py - 2 : py;
    ditherFill(g, ox, oy, dir < 2 ? 2 : TS, dir < 2 ? TS : 2, SEA_DEEP, SEA, DITHER.check50, 2);
  }

  private edgeRect(
    px: number,
    py: number,
    dir: number,
    depth: number,
  ): [number, number, number, number] {
    switch (dir) {
      case 0:
        return [px + TS - depth, py, depth, TS];
      case 1:
        return [px, py, depth, TS];
      case 2:
        return [px, py + TS - depth, TS, depth];
      default:
        return [px, py, TS, depth];
    }
  }

  private forestNeighbours(grid: readonly (readonly number[])[], x: number, y: number): number {
    let count = 0;
    if (tileAt(grid, x + 1, y) === T.FOREST) count += 1;
    if (tileAt(grid, x - 1, y) === T.FOREST) count += 1;
    if (tileAt(grid, x, y + 1) === T.FOREST) count += 1;
    if (tileAt(grid, x, y - 1) === T.FOREST) count += 1;
    return count;
  }

  private drawDetail(g: Phaser.GameObjects.Graphics, tile: number, x: number, y: number): void {
    const px = x * TS;
    const py = y * TS;
    const r = (salt: number): number => hash(x, y, salt);
    const at = (saltX: number, saltY: number, margin = 5): [number, number] => [
      px + margin + Math.floor(r(saltX) * (TS - margin * 2)),
      py + margin + Math.floor(r(saltY) * (TS - margin * 2)),
    ];
    switch (tile) {
      case T.BEACH: {
        const [bx, by] = at(12, 13);
        if (r(14) > 0.55) pixelRect(g, bx, by, 2, 2, WHITE);
        if (r(15) > 0.72) pixelRect(g, bx + 3, by, 2, 1, VGA.yellow);
        if (r(16) > 0.6) pixelRect(g, bx - 2, by + 3, 4, 1, SAND_DEEP);
        break;
      }
      case T.GRASS: {
        const [gx, gy] = at(17, 18);
        pixelRect(g, gx, gy, 2, 3, VGA.lime);
        pixelRect(g, gx + 2, gy + 1, 2, 2, MIX.deepGreen);
        if (r(19) > 0.72) pixelRect(g, gx + 6, gy - 2, 2, 2, r(20) > 0.5 ? VGA.yellow : WHITE);
        break;
      }
      case T.FOREST: {
        const [fx, fy] = at(21, 22);
        pixelRect(g, fx, fy, 2, 2, MIX.deepGreen);
        pixelRect(g, fx + 4, fy + 2, 2, 3, VGA.green);
        break;
      }
      case T.SWAMP: {
        const [sx, sy] = at(23, 24);
        pixelEllipse(g, sx, sy, 3, 2, MIX.deepOlive);
        pixelRect(g, sx + 5, sy - 1, 2, 2, VGA.olive);
        break;
      }
      case T.ROCK: {
        const [rx, ry] = at(25, 26);
        pixelRect(g, rx, ry, 4, 1, MIX.inkMuted);
        pixelRect(g, rx + 2, ry + 2, 3, 1, MIX.inkMuted);
        break;
      }
      case T.RIVER: {
        const [wx, wy] = at(27, 28);
        pixelRect(g, wx, wy, 6, 2, VGA.cyan);
        break;
      }
      default:
        break;
    }
  }

  private drawGlyph(g: Phaser.GameObjects.Graphics, tile: number, px: number, py: number): void {
    const cx = px + TS / 2;
    const cy = py + TS / 2;
    switch (tile) {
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
        // Round landing pad, not another boxed well.
        pixelEllipse(g, cx, cy + 1, 17, 16, VGA.gray);
        pixelEllipse(g, cx, cy, 15, 14, MIX.inkMuted);
        pixelEllipseOutline(g, cx, cy, 13, 12, VGA.yellow, 2);
        pixelRect(g, cx - 5, cy - 8, 3, 16, BLACK);
        pixelRect(g, cx + 2, cy - 8, 3, 16, BLACK);
        pixelRect(g, cx - 2, cy - 2, 4, 3, BLACK);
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

  /** Monitor LED mirrors whose turn it is; redraw the casing only on a flip. */
  private syncLed(): void {
    const state = this.session.state;
    const led = state.phase === "playing" ? state.turn : -1;
    if (led === this.ledTurn) return;
    this.ledTurn = led;
    this.drawFrame(
      this.metrics.originX,
      this.metrics.originY,
      VIEW_W * this.metrics.scale,
      VIEW_H * this.metrics.scale,
    );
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
    // Flat navy status strip: the same information without another silver box.
    pixelRect(box, left, -13, width, height, VGA.navy);
    pixelRect(box, left, -13, width, 1, MIX.deepNavy);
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
    const rival = session.rival;
    const level = session.endless
      ? `E${session.levelIndex}`
      : `${session.levelIndex}/${CAMPAIGN_LEVELS}`;
    const hp =
      "\u2665".repeat(Math.max(0, player.hp)) + "\u2661".repeat(Math.max(0, MAX_HP - player.hp));
    const ap = String(state.phase === "playing" && state.turn === 0 ? player.ap : 0);
    const best = session.bestForLevel;
    const bestText = best === null ? "\u2013" : formatClock(best);
    const time = formatClock(state.timeLeft);

    this.shell.setChip("level", level);
    this.shell.setChip("status", session.statusText());
    this.shell.setChip("time", time);
    this.shell.setChip("turn", String(state.turnCount));
    this.shell.setChip("hp", hp);
    this.shell.setChip("ap", ap);
    this.shell.setChip("rival", `BOT ${"\u2665".repeat(Math.max(0, rival.hp))}`);
    this.shell.setChip("best", bestText);

    this.setStatusCell("level", level);
    this.setStatusCell("time", time);
    this.setStatusCell("turn", String(state.turnCount));
    this.setStatusCell("hp", hp);
    this.setStatusCell("ap", ap);
    this.setStatusCell("bot", "\u2665".repeat(Math.max(0, rival.hp)));
    this.setStatusCell("best", bestText);
    this.setStatusCell("name", state.levelName.toUpperCase());

    this.updateActionBar();
  }

  private setStatusCell(key: string, value: string): void {
    const node = this.statusCells.get(key);
    if (node) node.textContent = value;
  }
}
