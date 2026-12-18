/*
 * Phaser view for Monopoly. Rules, board generation, AI and the state machine
 * live in logic.ts; campaign progress lives in session.ts/levels.ts. This file
 * draws the 40-tile city board, tokens, dice and centre panel, and turns
 * pointer, keyboard and touch-pad input into actions.
 *
 * Visuals follow the retro OS 9x pixel kit: a teal dithered desktop, a silver
 * board window over a sunken well, beveled deed cards with VGA group bars and
 * stamped icons, chunky beveled tokens, pixel dice and sunken HUD wells. All
 * rules, economy and AI stay in the session/logic modules.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOARD_TILES,
  CHANCE,
  CHEST,
  DENOMS,
  DIFFS,
  FREE_PARKING_TILE,
  GO_TO_JAIL_TILE,
  GROUPS,
  JAIL_TILE,
  MAX_PLAYER_SEATS,
  canBuild,
  canSellHouse,
  canSellProp,
  netWorth,
  rentOf,
  type MonopolyAction,
  type MonopolyState,
  type Tile,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { MonopolySession, type MonopolyResult } from "./session";

const BOARD_PX = 760;
const CORNER_PX = 110;
const EDGE_PX = 60;
/** Silver frame drawn around the playfield, in board space. */
const FRAME_PX = 10;

/* Monopoly has no cartridge entry yet, so this is the neutral fallback set. */
const C = cartridge("monopoly");
const ACCENT = C.accent;
const REWARD = C.reward;

const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;

/* VGA reading of the eight property groups, in board order. */
const GROUP_COLORS: readonly number[] = [
  MIX.brown,
  VGA.cyan,
  VGA.magenta,
  VGA.yellow,
  VGA.red,
  VGA.olive,
  VGA.green,
  VGA.blue,
];

/* VGA reading of the four seat colours (indigo, pink, amber, emerald). */
const SEAT_VGA: readonly number[] = [VGA.blue, VGA.magenta, VGA.yellow, VGA.green];
const SEAT_DARK: readonly number[] = [MIX.deepNavy, MIX.deepPurple, MIX.deepOlive, MIX.deepGreen];

/* Chunky 1-bit deed and corner icons, stamped through stampSprite(). */
const ICONS = {
  track: [
    "#########",
    "#.......#",
    "#########",
    "..#...#..",
    "..#...#..",
    "#########",
    "#.......#",
    "#########",
  ],
  drop: [
    "...#...",
    "..###..",
    "..###..",
    ".#####.",
    ".#####.",
    "#######",
    "#######",
    ".#####.",
    "..###..",
  ],
  bolt: [
    "...###",
    "..###.",
    ".###..",
    "####..",
    "..###.",
    "..###.",
    ".###..",
    "###...",
    "##....",
  ],
  chest: [
    "#########",
    "#.......#",
    "#.#####.#",
    "#.#...#.#",
    "#.#.#.#.#",
    "#.#####.#",
    "#.......#",
    "#########",
  ],
  query: [
    "..####..",
    ".##..##.",
    ".....##.",
    "....##..",
    "...##...",
    "...##...",
    "........",
    "...##...",
  ],
  cash: [
    "...##...",
    "..####..",
    ".#.#..#.",
    ".#.#....",
    "..###...",
    "...#.#..",
    ".#.#..#.",
    "..####..",
    "...##...",
  ],
  bars: [
    "##########",
    "#.##.##.##",
    "#.##.##.##",
    "##########",
    "#.##.##.##",
    "#.##.##.##",
    "##########",
    "#.##.##.##",
    "#.##.##.##",
    "##########",
  ],
  arrow: [
    "........#",
    ".......##",
    "......###",
    "#########",
    "#########",
    "......###",
    ".......##",
    "........#",
  ],
  car: [
    "...#####...",
    "..#######..",
    ".#########.",
    "##.##.##.##",
    "###########",
    ".#.......#.",
  ],
} as const;

const TOKEN_OFFSETS: readonly (readonly [number, number])[] = [
  [-14, -14],
  [14, -14],
  [-14, 14],
  [14, 14],
];

const PIPS: Record<number, ReadonlyArray<readonly [number, number]>> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

interface TileRect {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 bottom, 1 left, 2 top, 3 right. */
  s: number;
  corner: boolean;
}

function geo(i: number): TileRect {
  if (i === 0) return { x: 650, y: 650, w: CORNER_PX, h: CORNER_PX, s: 0, corner: true };
  if (i === 10) return { x: 0, y: 650, w: CORNER_PX, h: CORNER_PX, s: 1, corner: true };
  if (i === 20) return { x: 0, y: 0, w: CORNER_PX, h: CORNER_PX, s: 2, corner: true };
  if (i === 30) return { x: 650, y: 0, w: CORNER_PX, h: CORNER_PX, s: 3, corner: true };
  if (i < 10) return { x: 650 - i * EDGE_PX, y: 650, w: EDGE_PX, h: CORNER_PX, s: 0, corner: false };
  if (i < 20) return { x: 0, y: 650 - (i - 10) * EDGE_PX, w: CORNER_PX, h: EDGE_PX, s: 1, corner: false };
  if (i < 30) return { x: CORNER_PX + (i - 21) * EDGE_PX, y: 0, w: EDGE_PX, h: CORNER_PX, s: 2, corner: false };
  return { x: 650, y: CORNER_PX + (i - 31) * EDGE_PX, w: CORNER_PX, h: EDGE_PX, s: 3, corner: false };
}

/** Text area of an edge tile, excluding the group bar, owner strip and bevel. */
function contentRect(r: TileRect): { x: number; y: number; w: number; h: number } {
  if (r.s === 0) return { x: r.x + 1, y: r.y + 17, w: r.w - 2, h: r.h - 22 };
  if (r.s === 2) return { x: r.x + 1, y: r.y + 6, w: r.w - 2, h: r.h - 23 };
  if (r.s === 1) return { x: r.x + 4, y: r.y + 1, w: r.w - 14, h: r.h - 2 };
  return { x: r.x + 11, y: r.y + 1, w: r.w - 16, h: r.h - 2 };
}

function money(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export interface MonopolySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class MonopolyScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MonopolySceneHooks;
  readonly session: MonopolySession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private boardRoot: Phaser.GameObjects.Container | null = null;
  private tileGfx: Phaser.GameObjects.Graphics | null = null;
  private decorGfx: Phaser.GameObjects.Graphics | null = null;
  private hudGfx: Phaser.GameObjects.Graphics | null = null;
  private diceGfx: Phaser.GameObjects.Graphics | null = null;
  private potText: Phaser.GameObjects.Text | null = null;
  private sumText: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private cityText: Phaser.GameObjects.Text | null = null;
  private cardText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private readonly seatTexts: Phaser.GameObjects.Text[] = [];
  private readonly tokens: Phaser.GameObjects.Container[] = [];

  private autoTimer: Phaser.Time.TimerEvent | null = null;
  private hopTimers: Array<Phaser.Time.TimerEvent | null> = Array.from(
    { length: MAX_PLAYER_SEATS },
    () => null,
  );
  private diceTimer: Phaser.Time.TimerEvent | null = null;
  private toastTween: Phaser.Tweens.Tween | null = null;
  private readonly shownPos = Array.from({ length: MAX_PLAYER_SEATS }, () => 0);
  private readonly warpSeen = Array.from({ length: MAX_PLAYER_SEATS }, () => 0);
  private lastState: MonopolyState | null = null;
  private lastRollId = 0;
  private lastFx = 0;
  private lastToast = 0;
  private spinning = false;
  private boardKey = "";
  private selected: number | null = null;
  private browseLevel = 1;

  constructor(shell: GameShell, hooks: MonopolySceneHooks) {
    super("monopoly");
    this.shell = shell;
    this.hooks = hooks;
    // The session constructor emits no HUD/result events (scene not assigned yet).
    this.session = new MonopolySession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP);
    const desktopKey = patternTexture(this, "monopoly-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2);
    this.desktop = this.add.tileSprite(0, 0, this.scale.width, this.scale.height, desktopKey).setOrigin(0, 0).setDepth(-1);
    this.boardRoot = this.add.container(0, 0);
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.shutdown());
    this.layout();
    this.resetTransient();
    this.syncAll();
  }

  update(): void {
    this.pollPad();
    this.tickAuto();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.cancelAuto();
      this.cancelAnimations();
      this.drainPad();
      this.scene.pause();
    } else {
      this.scene.resume();
      this.tickAuto();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelAuto();
    this.cancelAnimations();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelAuto();
    this.cancelAnimations();
    this.session.next();
    this.resetView();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelAuto();
    this.cancelAnimations();
    this.session.newGame();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelAuto();
    this.cancelAnimations();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  applyCheat(op: string, a?: number, b?: number): void {
    this.act({ type: "cheat", op, a, b });
  }

  get freeBuilding(): boolean {
    return this.session.state.cheat.free;
  }

  get rigLabel(): string {
    const rig = this.session.state.cheat.rig;
    return rig ? `${rig[0]} + ${rig[1]}` : "random";
  }

  showHint(): void {
    if (this.shell.isPaused()) return;
    this.shell.showDialog("hint", {
      title: "Hint",
      body: h("p", { text: this.session.hint() }),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openPortfolio(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("portfolio");
    const s = this.session.state;
    const seat = this.session.humanSeat;
    const mine = s.tiles
      .map((t, i) => ({ t, i }))
      .filter(({ t }) => t.owner === seat)
      .sort((a, b) => (a.t.g ?? 9) - (b.t.g ?? 9) || (a.t.price ?? 0) - (b.t.price ?? 0));
    const body = h("div", {});
    body.append(
      h("p", {
        text: `Cash ${money(this.session.humanPlayer?.cash ?? 0)} · Net worth ${money(netWorth(s, seat))} · ${mine.length} deed(s)`,
      }),
    );
    if (mine.length === 0) body.append(h("p", { text: "No properties yet \u2014 land on a street and buy it." }));
    for (const { t, i } of mine) {
      const label = `${t.name ?? "Deed"}${t.level > 0 ? ` · lv ${t.level}` : ""} · rent ${money(rentOf(s, i))}`;
      body.append(
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            style: "display:block;width:100%;margin:6px 0;text-align:left",
            onclick: () => {
              this.shell.hideDialog("portfolio");
              this.openDeed(i);
            },
          },
          label,
        ),
      );
    }
    this.shell.showDialog("portfolio", { title: "Portfolio", body });
  }

  openLevels(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("levels");
    this.browseLevel = Math.max(1, Math.min(this.session.unlocked, this.browseLevel || this.session.levelIndex));
    const level = levelConfig(this.browseLevel);
    const endless = this.browseLevel > CAMPAIGN_LEVELS;
    const body = h(
      "div",
      {},
      h("p", {}, h("b", { text: `Level ${this.browseLevel}${endless ? " (endless)" : ` / ${CAMPAIGN_LEVELS}`}` }), ` · ${level.name}`),
      h("p", { text: `${DIFFS[level.difficulty].label} · ${level.note}` }),
      h("p", { text: `Objective: ${level.objective.text}` }),
      h("p", {
        text: `Turn limit ${level.turnLimit} · You start with ${money(level.startCash)} · AI ${money(level.aiCash)} · Pot ${money(level.potStart)}`,
      }),
      h("p", { text: `Unlocked: ${Math.min(this.session.unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}${this.session.unlocked > CAMPAIGN_LEVELS ? ` +${this.session.unlocked - CAMPAIGN_LEVELS}` : ""}` }),
    );
    this.shell.showDialog("levels", {
      title: "Campaign",
      body,
      actions: [
        {
          label: "Prev",
          close: false,
          onClick: () => {
            this.browseLevel = Math.max(1, this.browseLevel - 1);
            this.openLevels();
          },
        },
        {
          label: "Next",
          close: false,
          onClick: () => {
            this.browseLevel = Math.min(this.session.unlocked, this.browseLevel + 1);
            this.openLevels();
          },
        },
        {
          label: "Start level",
          variant: "primary",
          onClick: () => {
            this.startLevel(this.browseLevel);
          },
        },
        {
          label: "Reset progress",
          onClick: () => {
            this.session.resetProgress();
            this.browseLevel = 1;
            this.resetView();
          },
        },
      ],
    });
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private shutdown(): void {
    this.scale.off("resize", this.layout, this);
    this.cancelAuto();
    this.cancelAnimations();
    this.input.keyboard?.removeAllListeners();
  }

  private resetView(): void {
    this.cancelAnimations();
    this.lastState = null;
    this.selected = null;
    this.browseLevel = this.session.levelIndex;
    this.syncAll();
  }

  private startLevel(index: number): void {
    this.closeDialogs();
    this.session.selectLevel(index);
    this.resetView();
  }

  private closeDialogs(): void {
    for (const name of ["result", "deed", "portfolio", "levels", "hint"]) this.shell.hideDialog(name);
  }

  private cancelAuto(): void {
    this.autoTimer?.remove(false);
    this.autoTimer = null;
  }

  private cancelAnimations(): void {
    for (let i = 0; i < this.hopTimers.length; i += 1) {
      this.hopTimers[i]?.remove(false);
      this.hopTimers[i] = null;
    }
    this.diceTimer?.remove(false);
    this.diceTimer = null;
    this.spinning = false;
    this.toastTween?.remove();
    this.toastTween = null;
    this.tweens.killAll();
  }

  private drainPad(): void {
    for (const control of ["roll", "buy", "pass", "hint", "deed", "levels"]) {
      this.shell.consumePress(0, control);
    }
  }

  private tickAuto(): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (frozen) {
      this.cancelAuto();
      return;
    }
    if (this.autoTimer) return;
    if (!this.session.needsAuto) return;
    this.autoTimer = this.time.delayedCall(Math.max(60, this.session.wait), () => {
      this.autoTimer = null;
      this.session.runAuto();
      this.syncAll();
    });
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown-SPACE", (event: KeyboardEvent) => {
        event.preventDefault();
        if (this.inputBlocked()) return;
        if (this.session.state.phase === "card") this.act({ type: "cardOk" });
        else this.act({ type: "roll" });
      });
      keyboard.on("keydown-ENTER", (event: KeyboardEvent) => {
        event.preventDefault();
        if (this.inputBlocked()) return;
        if (this.session.state.phase === "card") this.act({ type: "cardOk" });
      });
      keyboard.on("keydown-B", () => {
        if (!this.inputBlocked()) this.act({ type: "buy" });
      });
      keyboard.on("keydown-N", () => {
        if (!this.inputBlocked()) this.act({ type: "pass" });
      });
      keyboard.on("keydown-J", () => {
        if (!this.inputBlocked()) this.act({ type: "jailPay" });
      });
      keyboard.on("keydown-K", () => {
        if (!this.inputBlocked()) this.act({ type: "cardOk" });
      });
      keyboard.on("keydown-M", () => {
        if (!this.inputBlocked()) this.openPortfolio();
      });
      keyboard.on("keydown-L", () => {
        if (!this.inputBlocked()) this.openLevels();
      });
      keyboard.on("keydown-I", () => {
        if (!this.inputBlocked()) this.showHint();
      });
      keyboard.on("keydown-R", () => {
        if (!this.shell.isPaused() && !this.shell.isDialogOpen()) this.restartLevel();
      });
      keyboard.on("keydown-H", () => this.toggleHelp());
      keyboard.on("keydown-C", () => this.toggleCheats());
    }
  }

  private inputBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private toggleHelp(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private pollPad(): void {
    const pressed: Record<string, boolean> = {};
    for (const control of ["roll", "buy", "pass", "hint", "deed", "levels"]) {
      pressed[control] = this.shell.consumePress(0, control);
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pressed.roll) {
      if (this.session.state.phase === "card") this.act({ type: "cardOk" });
      else this.act({ type: "roll" });
    }
    if (pressed.buy) this.act({ type: "buy" });
    if (pressed.pass) this.act({ type: "pass" });
    if (pressed.hint) this.showHint();
    if (pressed.deed) this.openPortfolio();
    if (pressed.levels) this.openLevels();
  }

  private act(action: MonopolyAction): void {
    if (this.shell.isPaused()) return;
    if (!this.session.dispatchHuman(action)) return;
    this.syncAll();
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    if (!this.boardRoot) return;
    const { width, height } = this.scale;
    this.desktop?.setSize(width, height);
    const reserve = Math.min(110, Math.max(64, height * 0.16));
    const outer = Math.max(220, Math.min(width - 12, height - reserve - 12));
    const scale = outer / (BOARD_PX + FRAME_PX * 2);
    const left = Math.max(4, (width - outer) / 2) + FRAME_PX * scale;
    const top = Math.max(4, (height - reserve - outer) / 2) + FRAME_PX * scale;
    this.boardRoot.setPosition(left, top).setScale(scale);
  }

  /* ---------------------------------- board --------------------------------- */

  private mkText(
    x: number,
    y: number,
    text: string,
    size: PixelTextSize,
    color: string,
    originX = 0.5,
    originY = 0.5,
    wrap = 0,
    family: "ui" | "display" = "ui",
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, text, {
        ...pixelTextStyle(size, color, { family, bold }),
        align: "center",
        ...(wrap > 0 ? { wordWrap: { width: wrap } } : {}),
      })
      .setOrigin(originX, originY);
    this.boardRoot?.add(node);
    return node;
  }

  private buildBoard(): void {
    const root = this.boardRoot;
    if (!root) return;
    root.removeAll(true);
    this.tokens.length = 0;
    this.seatTexts.length = 0;
    this.tileGfx = this.add.graphics();
    root.add(this.tileGfx);
    this.drawTiles();

    this.decorGfx = this.add.graphics();
    root.add(this.decorGfx);

    for (let i = 0; i < BOARD_TILES; i += 1) {
      const zone = this.add
        .rectangle(geo(i).x + geo(i).w / 2, geo(i).y + geo(i).h / 2, geo(i).w - 2, geo(i).h - 2, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.onTileClick(i));
      root.add(zone);
    }

    this.drawCenter();
    for (let seat = 0; seat < this.session.state.players.length; seat += 1) {
      this.tokens.push(this.makeToken(seat));
    }
  }

  private drawTiles(): void {
    const g = this.tileGfx;
    if (!g) return;
    g.clear();
    this.drawBoardFrame(g);
    const s = this.session.state;
    for (let i = 0; i < BOARD_TILES; i += 1) {
      const r = geo(i);
      const tile = s.tiles[i];
      bevelRect(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, {
        fill: r.corner ? CHROME : PAPER,
        light: CHROME_LIGHT,
        dark: r.corner ? CHROME_DARK : VGA.gray,
        thickness: 2,
      });
      if (!tile) continue;
      if (tile.t === "prop" && tile.g !== undefined) {
        this.drawGroupBar(g, r, GROUP_COLORS[tile.g] ?? VGA.gray);
      }
      if (r.corner) this.drawCorner(g, i, r);
      else this.drawEdgeTile(g, r, tile);
    }
  }

  /** Silver board window with a hard shadow around a black sunken well. */
  private drawBoardFrame(g: Phaser.GameObjects.Graphics): void {
    const span = BOARD_PX + FRAME_PX * 2;
    hardShadow(g, -FRAME_PX, -FRAME_PX, span, span, 3);
    bevelRect(g, -FRAME_PX, -FRAME_PX, span, span, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    bevelRect(g, -FRAME_PX + 3, -FRAME_PX + 3, span - 6, span - 6, {
      raised: false,
      fill: INK,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /** Group colour strip on the inner edge of a property card. */
  private drawGroupBar(g: Phaser.GameObjects.Graphics, r: TileRect, color: number): void {
    const style = { fill: color, light: CHROME_LIGHT, dark: INK, thickness: 1 };
    if (r.s === 0) bevelRect(g, r.x + 2, r.y + 2, r.w - 4, 14, style);
    else if (r.s === 2) bevelRect(g, r.x + 2, r.y + r.h - 16, r.w - 4, 14, style);
    else if (r.s === 1) bevelRect(g, r.x + r.w - 10, r.y + 2, 8, r.h - 4, style);
    else bevelRect(g, r.x + 2, r.y + 2, 8, r.h - 4, style);
  }

  private drawEdgeTile(g: Phaser.GameObjects.Graphics, r: TileRect, tile: Tile): void {
    const area = contentRect(r);
    const cx = area.x + area.w / 2;

    if (tile.t === "prop") {
      this.mkText(cx, area.y + 1, tile.name ?? "", 12, hex(INK), 0.5, 0, area.w);
      this.mkText(cx, area.y + area.h - 1, money(tile.price ?? 0), 12, hex(MUTED), 0.5, 1);
      return;
    }

    const icon = this.tileIcon(tile);
    const iconY = area.y + Math.round(area.h * 0.28);
    if (icon) stampSprite(g, icon.rows, icon.palette, cx, iconY, 2);
    this.mkText(cx, iconY + 14, icon?.label ?? (tile.name ?? ""), 12, hex(INK), 0.5, 0, area.w);
    const bottom =
      tile.t === "tax"
        ? `pay ${money(tile.amt ?? 0)}`
        : tile.t === "rail" || tile.t === "util"
          ? money(tile.price ?? 0)
          : "";
    if (bottom) this.mkText(cx, area.y + area.h - 1, bottom, 12, hex(MUTED), 0.5, 1);
  }

  private tileIcon(
    tile: Tile,
  ): { rows: readonly string[]; palette: Record<string, number>; label: string } | null {
    if (tile.t === "rail") return { rows: ICONS.track, palette: { "#": VGA.navy }, label: tile.name ?? "RAIL" };
    if (tile.t === "util") {
      return /Water/.test(tile.name ?? "")
        ? { rows: ICONS.drop, palette: { "#": VGA.blue }, label: "WATER" }
        : { rows: ICONS.bolt, palette: { "#": VGA.olive }, label: "POWER" };
    }
    if (tile.t === "chance") return { rows: ICONS.query, palette: { "#": VGA.olive }, label: "CHANCE" };
    if (tile.t === "chest") return { rows: ICONS.chest, palette: { "#": VGA.green }, label: "CHEST" };
    if (tile.t === "tax") return { rows: ICONS.cash, palette: { "#": VGA.maroon }, label: tile.name ?? "TAX" };
    return null;
  }

  private drawCorner(g: Phaser.GameObjects.Graphics, i: number, r: TileRect): void {
    const headerH = 18;
    pixelRect(g, r.x + 3, r.y + 3, r.w - 6, headerH, TITLE);
    pixelRect(g, r.x + 3, r.y + 3 + headerH, r.w - 6, 1, TITLE_DEEP);
    const cx = r.x + r.w / 2;
    const header =
      i === 0
        ? "GO"
        : i === JAIL_TILE
          ? "JAIL"
          : i === FREE_PARKING_TILE
            ? "FREE PARKING"
            : i === GO_TO_JAIL_TILE
              ? "GO TO JAIL"
              : "";
    this.mkText(cx, r.y + 3 + headerH / 2, header, 12, hex(VGA.white), 0.5, 0.5, 0, "ui", true);

    const bodyY = r.y + 3 + headerH + 4;
    if (i === 0) {
      stampSprite(g, ICONS.arrow, { "#": VGA.green }, cx, bodyY + 20, 2);
      this.mkText(cx, bodyY + 44, "collect $200", 12, hex(INK));
      this.mkText(cx, bodyY + 62, "on passing", 12, hex(MUTED));
    } else if (i === JAIL_TILE) {
      stampSprite(g, ICONS.bars, { "#": VGA.maroon }, cx, bodyY + 20, 2);
      this.mkText(cx, bodyY + 44, "just visiting", 12, hex(INK));
      this.mkText(cx, bodyY + 62, "or pay $50", 12, hex(MUTED));
    } else if (i === FREE_PARKING_TILE) {
      stampSprite(g, ICONS.car, { "#": VGA.navy }, cx, bodyY + 20, 2);
      this.mkText(cx, bodyY + 44, "wins the pot", 12, hex(INK));
      this.mkText(cx, bodyY + 62, "land here", 12, hex(MUTED));
    } else {
      stampSprite(g, ICONS.bars, { "#": VGA.maroon }, cx, bodyY + 20, 2);
      this.mkText(cx, bodyY + 44, "no GO salary", 12, hex(INK));
      this.mkText(cx, bodyY + 62, "straight in", 12, hex(MUTED));
    }
  }

  private drawCenter(): void {
    // Silver window around a sunken well.
    const frame = this.add.graphics();
    this.boardRoot?.add(frame);
    hardShadow(frame, 116, 116, 528, 528, 3);
    bevelRect(frame, 116, 116, 528, 528, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(frame, 120, 120, 520, 520, {
      raised: false,
      fill: INK,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Dithered wallpaper field, tiled from the same pattern as the desktop.
    const fieldKey = patternTexture(this, "monopoly-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2);
    this.boardRoot?.add(this.add.tileSprite(122, 122, 516, 516, fieldKey).setOrigin(0, 0));

    const g = this.add.graphics();
    this.boardRoot?.add(g);

    // Navy title bar with the wordmark.
    pixelRect(g, 122, 122, 516, 52, TITLE);
    pixelRect(g, 122, 172, 516, 2, TITLE_DEEP);

    // Money and status wells: pot, seat ledger, roll readout, turn, message.
    wellRect(g, 140, 186, 480, 26, PAPER);
    for (let k = 0; k < MAX_PLAYER_SEATS; k += 1) {
      if (!this.session.state.players[k]) continue;
      wellRect(g, 140 + (k % 2) * 244, 220 + Math.floor(k / 2) * 30, 236, 26, PAPER);
    }
    wellRect(g, 140, 352, 480, 20, PAPER);
    wellRect(g, 140, 378, 480, 30, PAPER);
    wellRect(g, 140, 434, 480, 108, PAPER);
    wellRect(g, 140, 576, 480, 28, CHROME, { light: CHROME_LIGHT, dark: CHROME_DARK });

    this.mkText(380, 138, "MONOPOLY", 32, hex(VGA.white), 0.5, 0.5, 0, "display");
    this.mkText(380, 162, "RANDOM CITY EDITION", 12, hex(MIX.silverLight));
    this.mkText(380, 590, "TAP A TILE FOR ITS DEED \u00b7 TAP HERE FOR STANDINGS", 12, hex(MUTED));
    this.potText = this.mkText(380, 199, "", 14, hex(VGA.maroon), 0.5, 0.5, 0, "ui", true);

    this.hudGfx = this.add.graphics();
    this.boardRoot?.add(this.hudGfx);
    for (let k = 0; k < MAX_PLAYER_SEATS; k += 1) {
      const x = 140 + (k % 2) * 244;
      const y = 220 + Math.floor(k / 2) * 30;
      this.seatTexts.push(this.mkText(x + 20, y + 13, "", 12, hex(INK), 0, 0.5));
    }

    const zone = this.add.rectangle(380, 380, 520, 520, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.onCenterClick());
    this.boardRoot?.add(zone);

    this.sumText = this.mkText(380, 362, "", 12, hex(INK));
    this.turnText = this.mkText(380, 393, "", 14, hex(INK), 0.5, 0.5, 0, "ui", true);
    this.cityText = this.mkText(380, 420, "", 12, hex(MIX.silverLight));

    this.diceGfx = this.add.graphics();
    this.boardRoot?.add(this.diceGfx);

    this.cardText = this.mkText(380, 442, "", 12, hex(MUTED), 0.5, 0, 464);
    this.toastText = this.add
      .text(380, 560, "", {
        ...pixelTextStyle(12, hex(INK), { bold: true }),
        backgroundColor: hex(VGA.yellow),
        padding: { left: 10, right: 10, top: 4, bottom: 4 },
        align: "center",
      })
      .setOrigin(0.5)
      .setAlpha(0);
    this.boardRoot?.add(this.toastText);
  }

  private makeToken(seat: number): Phaser.GameObjects.Container {
    const color = SEAT_VGA[seat] ?? VGA.blue;
    const dark = SEAT_DARK[seat] ?? MIX.deepNavy;
    const g = this.add.graphics();

    // Chunky beveled pawn: hard ground shadow, stepped base, glossed body, head.
    pixelEllipse(g, 1, 9, 9, 3, INK);
    pixelEllipse(g, 0, 7, 8, 3, dark);
    pixelEllipse(g, 0, 6, 7, 2, color);
    fillPolygon(
      g,
      [
        [-6, 7],
        [6, 7],
        [4, -4],
        [-4, -4],
      ],
      color,
    );
    pixelRect(g, -6, 6, 13, 2, dark);
    pixelRect(g, -4, -3, 2, 9, CHROME_LIGHT);
    pixelEllipse(g, 0, -8, 5, 5, dark);
    pixelEllipse(g, 0, -9, 4, 4, color);
    pixelRect(g, -2, -12, 2, 2, CHROME_LIGHT);

    const token = this.add.container(0, 0, [g]).setDepth(20);
    this.boardRoot?.add(token);
    return token;
  }

  /* ------------------------------- rendering -------------------------------- */

  private syncAll(): void {
    // Any state change invalidates the queued auto step; update() reschedules.
    this.cancelAuto();
    const s = this.session.state;
    if (this.lastState !== s) {
      this.lastState = s;
      this.resetTransient();
    }
    const key = `${s.seed}:${s.difficulty}:${s.names.join(",")}`;
    if (this.boardKey !== key) {
      this.boardKey = key;
      this.buildBoard();
    }
    this.redrawDecor();
    this.syncTokens();
    this.syncDice();
    this.syncCenter();
    this.syncToastAndFx();
    this.updateHud();
  }

  private resetTransient(): void {
    const s = this.session.state;
    for (let seat = 0; seat < MAX_PLAYER_SEATS; seat += 1) {
      const p = s.players[seat];
      this.shownPos[seat] = p?.pos ?? 0;
      this.warpSeen[seat] = p?.warp ?? 0;
    }
    this.lastRollId = s.rollId;
    this.lastFx = Math.max(0, ...s.fxq.map((f) => f.id));
    this.lastToast = s.toast?.id ?? 0;
  }

  private onTileClick(i: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.selected = i;
    this.redrawDecor();
    this.openDeed(i);
  }

  private onCenterClick(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const s = this.session.state;
    const seat = this.session.humanSeat;
    if (s.phase === "card" && s.turn === seat) {
      this.act({ type: "cardOk" });
      return;
    }
    if (s.phase === "buy" && s.turn === seat && s.pending !== null) {
      this.openDeed(s.pending);
      return;
    }
    if (s.phase === "roll" && s.turn === seat && (s.players[seat]?.jail ?? 0) > 0) {
      this.act({ type: "jailPay" });
      return;
    }
    this.openStandings();
  }

  private redrawDecor(): void {
    const g = this.decorGfx;
    if (!g) return;
    g.clear();
    const s = this.session.state;
    s.tiles.forEach((t, i) => {
      const r = geo(i);
      if (t.owner !== null && (t.t === "prop" || t.t === "rail" || t.t === "util")) {
        const color = SEAT_VGA[t.owner] ?? VGA.blue;
        if (r.s === 0) {
          pixelRect(g, r.x + 1, r.y + r.h - 5, r.w - 2, 4, color);
          pixelRect(g, r.x + 1, r.y + r.h - 5, r.w - 2, 1, CHROME_LIGHT);
        } else if (r.s === 2) {
          pixelRect(g, r.x + 1, r.y + 1, r.w - 2, 4, color);
          pixelRect(g, r.x + 1, r.y + 4, r.w - 2, 1, CHROME_LIGHT);
        } else if (r.s === 1) {
          pixelRect(g, r.x + 1, r.y + 1, 4, r.h - 2, color);
          pixelRect(g, r.x + 1, r.y + 1, 1, r.h - 2, CHROME_LIGHT);
        } else {
          pixelRect(g, r.x + r.w - 5, r.y + 1, 4, r.h - 2, color);
          pixelRect(g, r.x + r.w - 5, r.y + 1, 1, r.h - 2, CHROME_LIGHT);
        }
      }
      if (t.t === "prop" && t.level > 0) {
        const hotel = t.level === 5;
        const count = hotel ? 1 : t.level;
        const size = hotel ? 7 : 5;
        for (let k = 0; k < count; k += 1) {
          const ratio = (k + 0.5) / count;
          let x: number;
          let y: number;
          if (r.s === 0) {
            x = r.x + ratio * r.w;
            y = r.y + 9;
          } else if (r.s === 2) {
            x = r.x + ratio * r.w;
            y = r.y + r.h - 9;
          } else if (r.s === 1) {
            x = r.x + r.w - 6;
            y = r.y + ratio * r.h;
          } else {
            x = r.x + 6;
            y = r.y + ratio * r.h;
          }
          const bx = Math.round(x - size / 2);
          const by = Math.round(y - size / 2);
          pixelRect(g, bx + 1, by + 1, size, size, INK);
          pixelRect(g, bx, by, size, size, hotel ? VGA.red : VGA.green);
          pixelRect(g, bx, by, size, 1, CHROME_LIGHT);
        }
      }
    });
    if (this.selected !== null) this.outlineTile(g, geo(this.selected));
  }

  /** Double selection frame: black OS outline with a cyan inner marquee. */
  private outlineTile(g: Phaser.GameObjects.Graphics, r: TileRect): void {
    const o = 1;
    pixelRect(g, r.x + o, r.y + o, r.w - 2 * o, 2, INK);
    pixelRect(g, r.x + o, r.y + r.h - o - 2, r.w - 2 * o, 2, INK);
    pixelRect(g, r.x + o, r.y + o, 2, r.h - 2 * o, INK);
    pixelRect(g, r.x + r.w - o - 2, r.y + o, 2, r.h - 2 * o, INK);
    const i = o + 2;
    pixelRect(g, r.x + i, r.y + i, r.w - 2 * i, 2, ACCENT);
    pixelRect(g, r.x + i, r.y + r.h - i - 2, r.w - 2 * i, 2, ACCENT);
    pixelRect(g, r.x + i, r.y + i, 2, r.h - 2 * i, ACCENT);
    pixelRect(g, r.x + r.w - i - 2, r.y + i, 2, r.h - 2 * i, ACCENT);
  }

  private placeToken(seat: number): void {
    const token = this.tokens[seat];
    const p = this.session.state.players[seat];
    if (!token || !p) return;
    const r = geo(p.pos);
    const off = TOKEN_OFFSETS[seat] ?? [0, 0];
    token.setPosition(r.x + r.w / 2 + off[0], r.y + r.h / 2 + off[1]);
  }

  private syncTokens(): void {
    const s = this.session.state;
    for (let seat = 0; seat < s.players.length; seat += 1) {
      const token = this.tokens[seat];
      const p = s.players[seat];
      if (!token) continue;
      if (!p || p.bankrupt) {
        token.setVisible(false);
        continue;
      }
      token.setVisible(true);
      if (p.warp !== this.warpSeen[seat]) {
        this.warpSeen[seat] = p.warp;
        this.shownPos[seat] = p.pos;
        this.placeToken(seat);
        continue;
      }
      if (this.shownPos[seat] === p.pos) {
        this.placeToken(seat);
        continue;
      }
      this.startHop(seat);
    }
  }

  private startHop(seat: number): void {
    if (this.hopTimers[seat]) return;
    const step = (): void => {
      this.hopTimers[seat] = null;
      const p = this.session.state.players[seat];
      if (!p) return;
      if (p.warp !== this.warpSeen[seat]) {
        this.warpSeen[seat] = p.warp;
        this.shownPos[seat] = p.pos;
        this.placeToken(seat);
        return;
      }
      if (this.shownPos[seat] === p.pos) return;
      this.shownPos[seat] = ((this.shownPos[seat] ?? 0) + 1) % BOARD_TILES;
      this.placeToken(seat);
      if (this.shownPos[seat] !== p.pos) {
        this.hopTimers[seat] = this.time.delayedCall(p.hopMs || 160, step);
      }
    };
    step();
  }

  private syncDice(): void {
    const s = this.session.state;
    if (s.rollId !== this.lastRollId) {
      this.lastRollId = s.rollId;
      this.spinDice();
      return;
    }
    if (!this.spinning) this.paintDice(s.dice[0], s.dice[1]);
  }

  private spinDice(): void {
    this.diceTimer?.remove(false);
    this.spinning = true;
    let ticks = 0;
    const tick = (): void => {
      ticks += 1;
      this.paintDice(Phaser.Math.Between(1, 6), Phaser.Math.Between(1, 6));
      if (ticks < 8) {
        this.diceTimer = this.time.delayedCall(70, tick);
      } else {
        this.diceTimer = null;
        this.spinning = false;
        const s = this.session.state;
        this.paintDice(s.dice[0], s.dice[1]);
      }
    };
    tick();
  }

  private paintDice(a: number, b: number): void {
    const g = this.diceGfx;
    if (!g) return;
    g.clear();
    const s = this.session.state;
    const armed =
      !this.shell.isPaused() &&
      s.turn === this.session.humanSeat &&
      (s.phase === "roll" || s.phase === "buy" || s.phase === "card");
    this.drawDie(g, 330, 320, a, armed);
    this.drawDie(g, 430, 320, b, armed);
  }

  /** Raised silver die with a sunken paper face and chunky pit pips. */
  private drawDie(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    value: number,
    armed = false,
  ): void {
    const size = 52;
    const x = cx - size / 2;
    const y = cy - size / 2;
    hardShadow(g, x, y, size, size, 2);
    bevelRect(g, x, y, size, size, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    wellRect(g, x + 4, y + 4, size - 8, size - 8, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME,
      thickness: 1,
    });
    for (const [px, py] of PIPS[value] ?? PIPS[1] ?? []) {
      const pipX = Math.round(cx + px * 13);
      const pipY = Math.round(cy + py * 13);
      wellRect(g, pipX - 4, pipY - 4, 8, 8, INK, {
        light: CHROME,
        dark: MIX.deepGray,
        thickness: 1,
      });
    }
    if (armed) {
      const t = 2;
      const o = 1;
      pixelRect(g, x + o, y + o, size - o * 2, t, REWARD);
      pixelRect(g, x + o, y + size - o - t, size - o * 2, t, REWARD);
      pixelRect(g, x + o, y + o, t, size - o * 2, REWARD);
      pixelRect(g, x + size - o - t, y + o, t, size - o * 2, REWARD);
    }
  }

  private syncCenter(): void {
    const s = this.session.state;
    this.potText?.setText(s.pot > 0 ? `FREE PARKING POT  ${money(s.pot)}` : "FREE PARKING POT  EMPTY");
    this.turnText?.setText(
      s.phase === "over"
        ? s.winner !== null
          ? `${s.names[s.winner] ?? "Player"} wins`
          : "Game over"
        : `${s.names[s.turn] ?? "Player"} to play`,
    );
    this.sumText?.setText(
      s.rollId > 0 ? `last roll ${s.dice[0]} + ${s.dice[1]} = ${s.dice[0] + s.dice[1]}` : `Objective: ${s.objective.text}`,
    );
    this.cityText?.setText(
      `Lv ${s.levelNum} \u00b7 ${s.levelName} \u00b7 ${DIFFS[s.difficulty].label.toLowerCase()}${s.cheat.free ? " \u00b7 free-build" : ""}`,
    );
    let text = "";
    let color = hex(MUTED);
    if (s.phase === "card" && s.card) {
      const def = (s.card.deck === "C" ? CHANCE : CHEST)[s.card.i];
      text = `${s.card.deck === "C" ? "CHANCE" : "COMMUNITY CHEST"}: ${def?.txt ?? ""}`;
      color = s.card.deck === "C" ? hex(VGA.olive) : hex(VGA.navy);
    } else if (s.phase === "buy" && s.pending !== null) {
      const t = s.tiles[s.pending];
      text = `Buy ${t?.name ?? "this deed"} for ${money(t?.price ?? 0)}? Tap the tile or use Buy / Pass.`;
      color = hex(INK);
    } else if (s.phase === "over") {
      text = `${s.winner !== null ? `${s.names[s.winner] ?? "Player"} wins` : "Game over"} \u2014 ${s.reason}`;
      color = s.campaignResult === "win" ? hex(VGA.green) : hex(VGA.maroon);
    } else if (s.turn === this.session.humanSeat && s.phase === "roll" && (s.players[this.session.humanSeat]?.jail ?? 0) > 0) {
      const p = s.players[this.session.humanSeat];
      text = `In Jail (${p?.jail ?? 0} tries) \u2014 roll doubles, or tap here to pay $50 / use a card.`;
      color = hex(VGA.maroon);
    } else {
      text = s.log[0]?.t ?? "";
      color = hex(MUTED);
    }
    this.cardText?.setText(text).setColor(color);
    this.syncSeats();
  }

  /** Seat ledger: colour chip, cash and state flags in sunken cells. */
  private syncSeats(): void {
    const s = this.session.state;
    const g = this.hudGfx;
    g?.clear();
    this.seatTexts.forEach((text, k) => {
      const p = s.players[k];
      if (!p) {
        text.setText("");
        return;
      }
      const x = 140 + (k % 2) * 244;
      const y = 220 + Math.floor(k / 2) * 30;
      const color = SEAT_VGA[k] ?? VGA.blue;
      const dark = SEAT_DARK[k] ?? MIX.deepNavy;
      if (g) {
        pixelRect(g, x + 6, y + 8, 12, 10, dark);
        pixelRect(g, x + 6, y + 8, 12, 2, CHROME_LIGHT);
        pixelRect(g, x + 6, y + 8, 2, 10, CHROME_LIGHT);
        pixelRect(g, x + 7, y + 10, 10, 6, color);
        if (s.turn === k && s.phase !== "over") {
          const t = 2;
          pixelRect(g, x + 2, y + 2, 232, t, REWARD);
          pixelRect(g, x + 2, y + 22, 232, t, REWARD);
          pixelRect(g, x + 2, y + 2, t, 22, REWARD);
          pixelRect(g, x + 232, y + 2, t, 22, REWARD);
        }
      }
      const flags = p.bankrupt ? " OUT" : p.jail > 0 ? " JAIL" : "";
      const name = (s.names[k] ?? `P${k + 1}`).slice(0, 10);
      text.setText(`${name}  ${money(p.cash)}${flags}`);
      text.setColor(hex(p.bankrupt ? MUTED : INK));
    });
  }

  private syncToastAndFx(): void {
    const s = this.session.state;
    if (s.toast && s.toast.id > this.lastToast) {
      this.lastToast = s.toast.id;
      if (this.toastText) {
        this.toastTween?.remove();
        this.toastText.setText(s.toast.text).setAlpha(1);
        this.toastTween = this.tweens.add({
          targets: this.toastText,
          alpha: 0,
          delay: 1500,
          duration: 500,
          ease: (t: number) => Math.floor(t * 4) / 4,
        });
      }
    }
    for (const effect of s.fxq) {
      if (effect.id <= this.lastFx) continue;
      this.lastFx = effect.id;
      const p = s.players[effect.seat];
      if (!p || !this.boardRoot) continue;
      const r = geo(p.pos);
      const label = this.add
        .text(
          r.x + r.w / 2,
          r.y + r.h / 2,
          `${effect.delta >= 0 ? "+" : "-"}${money(Math.abs(effect.delta))}`,
          pixelTextStyle(14, hex(effect.delta >= 0 ? VGA.green : VGA.maroon), { bold: true }),
        )
        .setOrigin(0.5);
      this.boardRoot.add(label);
      this.tweens.add({
        targets: label,
        y: label.y - 42,
        alpha: 0,
        duration: 1000,
        ease: (t: number) => Math.floor(t * 4) / 4,
        onComplete: () => label.destroy(),
      });
    }
  }

  private updateHud(): void {
    const s = this.session.state;
    this.shell.setChip("level", this.session.onlineMode ? "Online" : this.session.levelLabel);
    this.shell.setChip("cash", money(this.session.humanPlayer?.cash ?? 0));
    this.shell.setChip("pot", money(s.pot));
    this.shell.setChip("turn", s.phase === "over" ? "Over" : (s.names[s.turn] ?? "\u2014"));
    this.shell.setChip("dice", s.rollId > 0 ? `${s.dice[0]}+${s.dice[1]}=${s.dice[0] + s.dice[1]}` : "\u2014");
    this.shell.setChip("city", this.session.cityLabel);
    this.shell.setChip("objective", this.session.onlineMode ? "Win the match" : this.session.objectiveLabel);
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : this.session.bestLabel,
    );
    this.shell.setActiveSeat(this.session.humanSeat as 0 | 1 | 2 | 3);
  }

  /* --------------------------------- dialogs -------------------------------- */

  private openDeed(i: number): void {
    if (this.shell.isPaused()) return;
    const s = this.session.state;
    const seat = this.session.humanSeat;
    const t = s.tiles[i];
    if (!t) return;
    this.shell.hideDialog("deed");
    const rows: Array<[string, string]> = [];
    const actions: DialogAction[] = [];
    const owner = t.owner === null ? "unowned" : (s.names[t.owner] ?? "Player");
    if (t.t === "prop") {
      const group = t.g !== undefined ? GROUPS[t.g] : undefined;
      rows.push(["Colour set", `${group?.n ?? "?"}${t.owner !== null && t.g !== undefined ? "" : ""}`]);
      rows.push(["Price", money(t.price ?? 0)]);
      const rt = t.rt ?? [];
      rows.push(["Rent", money(rt[0] ?? 0)]);
      rows.push(["Rent \u00b7 full set", money(rt[1] ?? 0)]);
      for (let k = 2; k <= 6; k += 1) rows.push([k === 6 ? "With hotel" : `With ${k - 1} house${k - 1 === 1 ? "" : "s"}`, money(rt[k] ?? 0)]);
      rows.push(["House / hotel", money(t.hc ?? 0)]);
      if (t.owner !== null) rows.push(["Rent right now", money(rentOf(s, i))]);
    } else if (t.t === "rail") {
      rows.push(["Railroad", money(t.price ?? 0)]);
      rows.push(["1 railroad", "$25"]);
      rows.push(["2 railroads", "$50"]);
      rows.push(["3 railroads", "$100"]);
      rows.push(["4 railroads", "$200"]);
      if (t.owner !== null) rows.push(["Rent right now", money(rentOf(s, i))]);
    } else if (t.t === "util") {
      rows.push(["Utility", money(t.price ?? 0)]);
      rows.push(["Own 1", "4 \u00d7 dice"]);
      rows.push(["Own both", "10 \u00d7 dice"]);
      if (t.owner !== null) rows.push(["Rent right now", money(rentOf(s, i))]);
    } else {
      rows.push([
        "Tile",
        { go: "Collect $200 when passing", jail: "Just visiting unless sent here", park: "Scoop the tax pot", gotojail: "Straight to Jail, no GO salary", chance: "Draw a Chance card", chest: "Draw a Community Chest card", tax: "Pay into the Free Parking pot" }[t.t] ?? "",
      ]);
    }
    if (s.phase === "buy" && s.pending === i && s.turn === seat) {
      if (this.session.canBuy) {
        actions.push({
          label: `Buy for ${money(t.price ?? 0)}`,
          variant: "primary",
          onClick: () => {
            this.act({ type: "buy" });
            this.openDeed(i);
          },
        });
      }
      actions.push({
        label: "Pass",
        onClick: () => {
          this.act({ type: "pass" });
        },
      });
    }
    if (t.owner === seat) {
      if (canBuild(s, seat, i)) {
        actions.push({
          label: `Build ${t.level === 4 ? "hotel" : "house"} (${this.freeBuilding ? "FREE" : money(t.hc ?? 0)})`,
          onClick: () => {
            this.act({ type: "build", i });
            this.openDeed(i);
          },
        });
      }
      if (canSellHouse(s, seat, i)) {
        actions.push({
          label: `Sell building (+${money((t.hc ?? 0) / 2)})`,
          onClick: () => {
            this.act({ type: "sell", i });
            this.openDeed(i);
          },
        });
      }
      if (canSellProp(s, seat, i)) {
        actions.push({
          label: `Sell deed (+${money(Math.floor((t.price ?? 0) / 2))})`,
          onClick: () => {
            this.act({ type: "sellProp", i });
            this.openDeed(i);
          },
        });
      }
    }
    const swatch =
      t.t === "prop" && t.g !== undefined
        ? h("span", {
            style: `display:inline-block;width:12px;height:12px;margin-right:6px;vertical-align:-1px;background:${hex(GROUP_COLORS[t.g] ?? VGA.gray)};border:1px solid #000`,
          })
        : null;
    const body = h(
      "div",
      {},
      h("p", {}, swatch, `Owner: ${owner}${t.level > 0 ? ` \u00b7 ${t.level === 5 ? "hotel" : `${t.level} house(s)`}` : ""}`),
      ...rows.map(([k, v]) => h("p", {}, h("b", { text: `${k}: ` }), v)),
    );
    this.shell.showDialog("deed", { title: `${t.name ?? "Tile"} (#${i})`, body, actions });
  }

  private openStandings(): void {
    if (this.shell.isPaused()) return;
    this.shell.hideDialog("standings");
    const s = this.session.state;
    const body = h("div", {});
    for (let seat = 0; seat < s.players.length; seat += 1) {
      const p = s.players[seat];
      if (!p) continue;
      const deeds = s.tiles.filter((t) => t.owner === seat).length;
      const tags = [
        p.bankrupt ? "OUT" : "",
        p.jail > 0 ? `JAIL ${p.jail}` : "",
        p.free > 0 ? `KEY x${p.free}` : "",
        seat === s.turn && s.phase !== "over" ? "TURN" : "",
      ]
        .filter(Boolean)
        .join(" \u00b7 ");
      body.append(
        h("p", {}, h("b", { text: `${s.names[seat] ?? "Player"}${seat === this.session.humanSeat ? " (you)" : ""}` }), ` \u2014 ${money(p.cash)} cash \u00b7 ${deeds} deeds \u00b7 net ${money(netWorth(s, seat))}${tags ? ` \u00b7 ${tags}` : ""}`),
      );
    }
    const counts = DENOMS.map((value, k) => `${money(value)} \u00d7 ${this.session.walletCounts()[k] ?? 0}`);
    body.append(h("p", { text: `Wallet: ${counts.join(" \u00b7 ")}` }));
    if (s.log.length > 0) {
      body.append(h("p", { text: "Recent events" }));
      for (const entry of s.log.slice(0, 10)) body.append(h("p", { text: `\u2022 ${entry.t}` }));
    }
    this.shell.showDialog("standings", { title: "Standings", wide: true, body });
  }

  private handleResult(result: MonopolyResult): void {
    if (this.session.onlineMode) {
      this.shell.showDialog("result", {
        title: result.won ? "You win!" : "You lose",
        body: `Room ${this.session.online?.code ?? ""}. ${result.reason} Net worth ${money(result.netWorth)}.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    const actions: DialogAction[] = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    actions.push({ label: "Levels", onClick: () => this.openLevels() });
    const lines = [
      `Level ${result.level}${result.endless ? " (endless)" : `/${CAMPAIGN_LEVELS}`} \u2014 ${result.name}.`,
      result.reason,
      `Net worth ${money(result.netWorth)} \u00b7 ${result.properties} deeds \u00b7 ${result.houses} houses \u00b7 ${result.hotels} hotels.`,
    ];
    if (result.best) lines.push("New best net worth for this level!");
    if (result.cheated) lines.push("Assisted run \u2014 best score is not saved.");
    if (result.campaignComplete) lines.push("Campaign complete \u2014 endless cities unlocked.");
    this.shell.showDialog("result", {
      title: result.won ? "Level complete!" : "Game over",
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }
}
