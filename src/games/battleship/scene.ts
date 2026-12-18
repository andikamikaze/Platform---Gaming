/*
 * Phaser view for Battleship. Rules, AI and campaign state live in
 * logic.ts / session.ts; this scene draws the two fleets, the shop and the
 * setup bar with the shared pixel kit, and turns pointer, keyboard and
 * touch-pad input into actions.
 *
 * Visuals follow the retro OS 9x design system: a dithered desktop, silver
 * window chrome around two sunken navy sea wells, chunky beveled hulls,
 * pixel fire and ring misses, and beveled toolbar buttons. All game rules
 * stay in the session.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import {
  type BattleEvent,
  type Buyable,
  type Cell,
  COSTS,
  type Ship,
  type Side,
  area3,
  area32,
  box,
  canPlace,
  cellKey,
  cellsOf,
  fleetGrid,
  mineAllowed,
  opponent,
  parseCellKey,
  plusCells,
  rayCells,
} from "./logic";
import { BattleshipSession, type EndResult, levelLabel } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

/* ------------------------------- palette ---------------------------------- */

const C = cartridge("battleship");

/** Theme background snapped onto the VGA grid; the desktop dithers it darker. */
const BACKGROUND = snapToPalette(tokenColor("color-bg", "dark") ?? 0x0a0a12);
const DESKTOP_SHADE = MIX.deepNavy;

const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const INK = VGA.black;

const SEA = MIX.deepNavy;
const SEA_TINT = C.field;
const SEA_GRID = VGA.navy;
const SEA_LABEL = VGA.cyan;

const ACCENT = C.accent;
const WARN = C.reward;
const BAD = C.danger;
const OK = VGA.lime;

const HULL = MIX.silverLight;
const HULL_DECK = VGA.gray;
const HULL_LIGHT = VGA.white;
const HULL_DARK = MIX.inkMuted;

const SUNK_HULL = VGA.maroon;
const SUNK_DECK = MIX.deepMaroon;
const SUNK_EDGE = VGA.red;

const GHOST_HULL = MIX.inkMuted;
const GHOST_DECK = VGA.gray;
const GHOST_EDGE = VGA.cyan;

const MISS_RING = VGA.white;

const PAD_RESERVE = 96;

/* ------------------------------- sprites ---------------------------------- */

const FLAME_ROWS = [
  "..r..",
  ".ryr.",
  ".yyy.",
  "rywyr",
  ".ywy.",
  "..r..",
] as const;
const FLAME_PALETTE = { r: VGA.red, y: VGA.yellow, w: VGA.white };

const BOOM_ROWS = [
  "...r...",
  "..ryr..",
  ".ryyyr.",
  "ryywyyr",
  ".ryyyr.",
  "..ryr..",
  "...r...",
] as const;
const BOOM_PALETTE = { r: VGA.red, y: VGA.yellow, w: VGA.white };

const SHOP: readonly { id: Buyable; label: string; short: string }[] = [
  { id: "mine", label: "Mine", short: "Mine" },
  { id: "radar", label: "Radar", short: "Radar" },
  { id: "strike", label: "Airstrike", short: "Strike" },
  { id: "torpedo", label: "Torpedo", short: "Torp" },
  { id: "aircraft", label: "Aircraft", short: "Air" },
  { id: "submarine", label: "Sub", short: "Sub" },
  { id: "nuclear", label: "Nuclear", short: "Nuke" },
  { id: "emp", label: "EMP", short: "EMP" },
  { id: "repair", label: "Repair", short: "Fix" },
];

const SHIP_SHORT: Record<string, string> = {
  Carrier: "Carr",
  Battleship: "Btl",
  Cruiser: "Cru",
  Submarine: "Sub",
  Destroyer: "Des",
};

type BoardKind = "you" | "foe";

interface BoardRect {
  x: number;
  y: number;
  size: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Geometry {
  cell: number;
  compact: boolean;
  stacked: boolean;
  /** Left gutter reserved for row-number labels. */
  gutter: number;
  you: BoardRect;
  foe: BoardRect;
  setup: Rect | null;
  shop: Rect;
}

export interface BattleshipSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BattleshipScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BattleshipSceneHooks;
  readonly session: BattleshipSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private root: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private onlineKey = "";
  private aiTimer: Phaser.Time.TimerEvent | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private geometry: Geometry | null = null;

  private aim: Buyable | null = null;
  private selectedShip = 0;
  private orient: "H" | "V" = "H";
  private cursor = { r: 4, c: 4 };
  private cursorOn = false;
  private hover: { you: Cell | null; foe: Cell | null } = { you: null, foe: null };
  private hoverDirty = false;
  private hint: { board: BoardKind; cells: Cell[] } | null = null;
  private lastHandoffKey = "";
  private lastEventId = 0;

  constructor(shell: GameShell, hooks: BattleshipSceneHooks) {
    super("battleship");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BattleshipSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.handleEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    const desktopKey = patternTexture(
      this,
      "battleship-desktop",
      BACKGROUND,
      DESKTOP_SHADE,
      DITHER.check50,
      2,
    );
    this.desktop = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, desktopKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.root = this.add.container(0, 0);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.navy),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
        wordWrap: { width: Math.max(160, this.scale.width - 60) },
      })
      .setOrigin(0.5)
      .setDepth(50)
      .setVisible(false);

    this.input.mouse?.disableContextMenu();
    this.bindInput();
    this.scale.on("resize", this.handleResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.handleResize, this);
      this.aiTimer?.remove(false);
      this.hintTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });

    this.resetUi();
    this.refresh();
  }

  update(): void {
    this.syncOnline();
    this.handlePad();
    if (this.hoverDirty) {
      this.hoverDirty = false;
      this.rebuild();
    }
    this.syncHandoff();
    this.scheduleAi();
  }

  /* ------------------------------ public controls ---------------------------- */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.resetUi();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.resetUi();
    this.refresh();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.resetUi();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.resetUi();
    this.refresh();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.onlineMode) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  addCashCheat(): void {
    this.session.addCash();
    this.refresh();
  }

  toggleRevealCheat(): boolean {
    const on = this.session.toggleReveal();
    this.rebuild();
    return on;
  }

  toggleMinesCheat(): boolean {
    const on = this.session.toggleMines();
    this.rebuild();
    return on;
  }

  toggleFreezeCheat(): boolean {
    const on = this.session.toggleFreeze();
    this.scheduleAi();
    return on;
  }

  snipeCheat(): void {
    if (this.session.snipe()) this.refresh();
  }

  stunCheat(): void {
    if (this.session.stunEnemy()) this.refresh();
  }

  winCheat(): void {
    if (this.session.sinkAll()) this.refresh();
  }

  hintCheat(): void {
    if (this.isFrozen()) return;
    const session = this.session;
    const state = session.state;
    if (state.phase === "setup") {
      const player = state.players[session.setupSide];
      const ship = player.ships.find((entry) => !entry.cells);
      const hint = session.placementHint(this.orient === "H");
      if (!ship || !hint) return;
      this.hint = { board: "you", cells: cellsOf(hint.row, hint.col, ship.len, hint.horiz) ?? [] };
    } else if (state.phase === "battle" && state.turn === session.viewer) {
      const target = session.hintTarget();
      if (!target) return;
      this.hint = { board: "foe", cells: [target] };
    } else {
      return;
    }
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2200, () => {
      this.hintTimer = null;
      this.hint = null;
      this.rebuild();
    });
    this.rebuild();
  }

  get revealEnabled(): boolean {
    return this.session.cheats.reveal;
  }

  get minesEnabled(): boolean {
    return this.session.cheats.mines;
  }

  get freezeEnabled(): boolean {
    return this.session.cheats.freeze;
  }

  /* -------------------------------- lifecycle ------------------------------- */

  private isFrozen(): boolean {
    return (
      this.shell.isPaused() ||
      this.shell.isDialogOpen() ||
      this.shell.isPassDeviceOpen() ||
      this.session.ended
    );
  }

  private resetUi(): void {
    this.aim = null;
    this.selectedShip = 0;
    this.orient = "H";
    this.cursor = { r: 4, c: 4 };
    this.cursorOn = false;
    this.hover = { you: null, foe: null };
    this.hint = null;
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.aiTimer?.remove(false);
    this.aiTimer = null;
    this.lastEventId = this.session.state.ev.id;
    this.lastHandoffKey = this.handoffKey();
    const session = this.session;
    const label = session.mode === "local" ? "Pass & play" : `Level ${session.levelIndex}`;
    this.toast(
      `${label}: ${session.level.name} - ${
        session.mode === "local" ? "2 players, hidden fleets" : session.level.objective
      }`,
    );
  }

  private syncOnline(): void {
    if (!this.session.onlineMode) return;
    const state = this.session.state;
    const player = state.players[this.session.viewer];
    const key = [
      state.phase,
      state.turn,
      state.ev.id,
      player.money,
      player.ready,
      player.ships.map((ship) => (ship.cells ? "1" : "0")).join(""),
      Object.keys(player.shots).length,
      Object.keys(player.scans).length,
      player.mines.length,
    ].join("|");
    if (key === this.onlineKey) return;
    this.onlineKey = key;
    this.refresh();
  }

  private refresh(): void {
    this.updateHud();
    this.rebuild();
    this.showEvent();
    this.syncHandoff();
    this.scheduleAi();
  }

  private rebuild(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const geometry = this.computeGeometry();
    this.geometry = geometry;
    if (geometry.setup) this.drawSetupBar(geometry.setup);
    this.drawBoard("you", geometry.you);
    this.drawBoard("foe", geometry.foe);
    this.drawPips("you", geometry.you);
    this.drawPips("foe", geometry.foe);
    this.drawShopBar(geometry.shop);
    this.positionToast();
  }

  private handleResize(): void {
    this.desktop?.setSize(this.scale.width, this.scale.height);
    this.rebuild();
    this.positionToast();
  }

  private handoffKey(): string {
    return `${this.session.mode}|${this.session.levelIndex}|${this.session.state.phase}|${this.session.viewer}|${this.session.setupSide}`;
  }

  private syncHandoff(): void {
    if (this.session.onlineMode) return;
    if (this.session.mode !== "local") return;
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen()) return;
    if (this.session.state.phase === "over") return;
    const key = this.handoffKey();
    if (key === this.lastHandoffKey) return;
    this.lastHandoffKey = key;
    const viewer = this.session.viewer;
    const player = this.session.state.players[viewer];
    const setup = this.session.state.phase === "setup";
    this.shell.showPassDevice({
      nextPlayer: `${player.name} - take the device`,
      message: setup
        ? "Deploy your fleet in secret, then tap Ready."
        : "Keep your fleet hidden. Tap Ready when it is your turn.",
      readyLabel: "I'm ready",
      onReady: () => {
        this.lastHandoffKey = this.handoffKey();
        this.refresh();
      },
    });
  }

  private scheduleAi(): void {
    const active =
      this.session.mode === "ai" &&
      this.session.state.phase === "battle" &&
      this.session.state.turn === 1 &&
      !this.session.cheats.freeze &&
      !this.isFrozen();
    if (active) {
      if (!this.aiTimer) {
        this.aiTimer = this.time.delayedCall(950, () => {
          this.aiTimer = null;
          if (this.isFrozen() || this.session.mode !== "ai") {
            this.scheduleAi();
            return;
          }
          this.session.aiMove();
          this.refresh();
        });
      }
      return;
    }
    if (this.aiTimer) {
      this.aiTimer.remove(false);
      this.aiTimer = null;
    }
  }

  /* ---------------------------------- input --------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-UP", (event: KeyboardEvent) => this.moveCursor(event, -1, 0));
    keyboard?.on("keydown-DOWN", (event: KeyboardEvent) => this.moveCursor(event, 1, 0));
    keyboard?.on("keydown-LEFT", (event: KeyboardEvent) => this.moveCursor(event, 0, -1));
    keyboard?.on("keydown-RIGHT", (event: KeyboardEvent) => this.moveCursor(event, 0, 1));
    keyboard?.on("keydown-W", (event: KeyboardEvent) => this.moveCursor(event, -1, 0));
    keyboard?.on("keydown-S", (event: KeyboardEvent) => this.moveCursor(event, 1, 0));
    keyboard?.on("keydown-A", (event: KeyboardEvent) => this.moveCursor(event, 0, -1));
    keyboard?.on("keydown-D", (event: KeyboardEvent) => this.moveCursor(event, 0, 1));
    keyboard?.on("keydown-ENTER", () => this.activateCursor());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.activateCursor();
    });
    keyboard?.on("keydown-R", (event: KeyboardEvent) => {
      if (event.shiftKey) {
        if (!this.isFrozen()) this.restartLevel();
        return;
      }
      this.rotate();
    });
    keyboard?.on("keydown-T", () => this.rotate());
    keyboard?.on("keydown-I", () => this.hintCheat());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-N", () => {
      if (this.session.ended && this.session.mode === "ai") this.nextLevel();
    });
    for (let index = 1; index <= 5; index += 1) {
      keyboard?.on(`keydown-${["ONE", "TWO", "THREE", "FOUR", "FIVE"][index - 1]}`, () =>
        this.selectShip(index - 1),
      );
    }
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

  private handlePad(): void {
    const seat = this.shell.getActiveSeat();
    const directions: readonly ["up" | "down" | "left" | "right", number, number][] = [
      ["up", -1, 0],
      ["down", 1, 0],
      ["left", 0, -1],
      ["right", 0, 1],
    ];
    for (const [control, dr, dc] of directions) {
      if (this.shell.consumePress(seat, control)) this.moveCursor(null, dr, dc);
    }
    if (this.shell.consumePress(seat, "act")) this.activateCursor();
    if (this.shell.consumePress(seat, "rotate")) this.rotate();
    if (this.shell.consumePress(seat, "hint")) this.hintCheat();
  }

  private moveCursor(event: KeyboardEvent | null, dr: number, dc: number): void {
    if (this.isFrozen()) return;
    event?.preventDefault();
    this.cursor = {
      r: Math.max(0, Math.min(9, this.cursor.r + dr)),
      c: Math.max(0, Math.min(9, this.cursor.c + dc)),
    };
    this.cursorOn = true;
    this.hover = { you: null, foe: null };
    this.rebuild();
  }

  private rotate(): void {
    if (this.isFrozen()) return;
    const state = this.session.state;
    if (state.phase === "setup" || this.aim === "torpedo") {
      this.orient = this.orient === "H" ? "V" : "H";
      this.rebuild();
    }
  }

  private selectShip(index: number): void {
    if (this.isFrozen()) return;
    const state = this.session.state;
    if (state.phase !== "setup") return;
    const player = state.players[this.session.setupSide];
    if (!player.ships[index] || player.ships[index]?.cells) return;
    this.selectedShip = index;
    this.rebuild();
  }

  private activeBoard(): BoardKind {
    if (this.aim === "mine") return "you";
    if (this.session.state.phase === "setup") return "you";
    return "foe";
  }

  private activateCursor(): void {
    if (this.isFrozen()) return;
    this.cursorOn = true;
    this.activateCell(this.activeBoard(), this.cursor.r, this.cursor.c);
  }

  private activateCell(kind: BoardKind, row: number, col: number): void {
    if (this.isFrozen()) return;
    const session = this.session;
    const state = session.state;

    if (kind === "you") {
      if (this.aim === "mine") {
        const ok = session.layMine(row, col);
        if (ok) this.aim = null;
        else this.toast("Cannot lay a mine there");
        this.refresh();
        return;
      }
      if (state.phase === "setup") {
        const ok = session.placeShip(this.selectedShip, row, col, this.orient === "H");
        if (ok) {
          const player = state.players[session.setupSide];
          const next = player.ships.findIndex((ship) => !ship.cells);
          if (next >= 0) this.selectedShip = next;
        } else {
          this.toast("Cannot place there - keep a 1-cell gap");
        }
        this.refresh();
      }
      return;
    }

    if (state.phase !== "battle" || state.turn !== session.viewer) return;
    const aim = this.aim;
    if (aim === "mine") return;
    this.aim = null;
    switch (aim) {
      case "radar":
        session.radar(row, col);
        break;
      case "strike":
        session.strike(row, col);
        break;
      case "torpedo":
        session.torpedo(row, col, this.orient === "H");
        break;
      case "aircraft":
        session.aircraft(row, col);
        break;
      case "nuclear":
        session.nuclear(row, col);
        break;
      default: {
        const player = state.players[session.viewer];
        if (player.shots[cellKey(row, col)]) {
          this.toast("Already fired there");
          this.refresh();
          return;
        }
        session.fire(row, col);
      }
    }
    this.refresh();
  }

  private buy(item: Buyable): void {
    if (this.isFrozen()) return;
    const session = this.session;
    const state = session.state;
    const player = state.players[session.viewer];
    if (player.money < COSTS[item]) {
      this.toast("Not enough credits");
      return;
    }
    if (item === "repair") {
      if (!session.repair()) this.toast("No damaged ship to repair");
      this.refresh();
      return;
    }
    if (item === "emp") {
      if (!session.emp()) this.toast("Enemy is already disabled");
      this.refresh();
      return;
    }
    if (item === "submarine") {
      if (!session.submarine()) this.toast("No intact ship cell left");
      this.refresh();
      return;
    }
    if (item === "mine") {
      this.aim = this.aim === "mine" ? null : "mine";
      this.rebuild();
      return;
    }
    if (state.phase !== "battle" || state.turn !== session.viewer) {
      this.toast("Only on your battle turn");
      return;
    }
    this.aim = this.aim === item ? null : item;
    this.rebuild();
  }

  private canBuy(item: Buyable): boolean {
    const session = this.session;
    const state = session.state;
    if (state.phase === "over") return false;
    const player = state.players[session.viewer];
    const enemy = state.players[opponent(session.viewer)];
    const myTurn = state.phase === "battle" && state.turn === session.viewer;
    switch (item) {
      case "mine":
        return (
          player.money >= COSTS.mine &&
          ((state.phase === "setup" && !player.ready) || myTurn)
        );
      case "repair":
        return (
          myTurn &&
          player.money >= COSTS.repair &&
          player.ships.some((ship) => ship.cells !== null && !ship.sunk && ship.hits > 0)
        );
      case "emp":
        return myTurn && player.money >= COSTS.emp && !enemy.stun;
      case "aircraft":
        return (
          myTurn &&
          player.money >= COSTS.aircraft &&
          enemy.ships.some(
            (ship) =>
              ship.cells !== null &&
              !ship.sunk &&
              ship.cells.some(([r, c]) => !player.shots[cellKey(r, c)]),
          )
        );
      default:
        return myTurn && player.money >= COSTS[item];
    }
  }

  /* --------------------------------- layout --------------------------------- */

  private computeGeometry(): Geometry {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const compact = height < 560;
    const gutter = compact ? 2 : 18;
    const headerH = compact ? 0 : 26;
    const pipsH = compact ? 0 : 32;
    const setupH = this.session.state.phase === "setup" ? (compact ? 48 : 58) : 0;
    const shopH = compact ? 48 : 56;
    const top = margin + setupH + (setupH ? 4 : 0);
    const bottom = shopH + PAD_RESERVE + margin;
    const stacked = width < 620;
    const gap = 12;

    let cell: number;
    if (stacked) {
      const available = height - top - bottom - 2 * (headerH + pipsH) - 8;
      cell = Math.floor(Math.min((width - margin * 2 - gutter) / 10, available / 20));
    } else {
      const available = height - top - bottom - headerH - pipsH;
      cell = Math.floor(
        Math.min((width - margin * 2 - gutter * 2 - gap) / 20, available / 10),
      );
    }
    cell = Math.max(10, Math.min(34, Number.isFinite(cell) ? cell : 10));
    const size = cell * 10;
    const totalWidth = stacked ? gutter + size : gutter + size + gap + gutter + size;
    const left = Math.round((width - totalWidth) / 2);
    const you: BoardRect = { x: left + gutter, y: top + headerH, size };
    const foe: BoardRect = stacked
      ? { x: left + gutter, y: you.y + size + pipsH + 8 + headerH, size }
      : { x: you.x + size + gap + gutter, y: you.y, size };
    const shop: Rect = {
      x: margin,
      y: height - PAD_RESERVE - shopH - 2,
      w: width - margin * 2,
      h: shopH,
    };
    const setup: Rect | null = setupH
      ? { x: margin, y: margin, w: width - margin * 2, h: setupH }
      : null;
    return { cell, compact, stacked, gutter, you, foe, setup, shop };
  }

  /* --------------------------------- bars ----------------------------------- */

  private drawSetupBar(rect: Rect): void {
    const session = this.session;
    const state = session.state;
    const gap = 4;
    const rowH = Math.floor((rect.h - gap) / 2);
    const colW = Math.floor((rect.w - gap * 4) / 5);
    const player = state.players[session.setupSide];

    player.ships.forEach((ship, index) => {
      const placed = ship.cells !== null;
      this.button(
        this.fitLabel(
          `${ship.name} ${ship.len}`,
          `${SHIP_SHORT[ship.name] ?? ship.name} ${ship.len}`,
          colW,
        ),
        rect.x + index * (colW + gap),
        rect.y,
        colW,
        rowH,
        {
          enabled: !placed,
          active: index === this.selectedShip && !placed,
          onClick: () => {
            this.selectedShip = index;
            this.rebuild();
          },
        },
      );
    });

    const row2 = rect.y + rowH + gap;
    const actions: readonly {
      label: string;
      short?: string;
      enabled: boolean;
      active?: boolean;
      primary?: boolean;
      onClick: () => void;
    }[] = [
      {
        label: `Rotate ${this.orient}`,
        short: `Rot ${this.orient}`,
        enabled: true,
        onClick: () => this.rotate(),
      },
      {
        label: "Auto",
        enabled: true,
        onClick: () => {
          this.shell.showDialog("autodeploy", {
            title: "Auto deploy?",
            body: "Your current ship placements will be replaced with a randomly generated fleet.",
            actions: [
              { label: "Cancel" },
              {
                label: "Deploy fleet",
                variant: "primary",
                onClick: () => {
                  this.session.clearDeployment();
                  this.session.autoDeploy();
                  this.selectedShip = 0;
                  this.refresh();
                },
              },
            ],
          });
        },
      },
      {
        label: "Clear",
        enabled: true,
        onClick: () => {
          this.session.clearDeployment();
          this.selectedShip = 0;
          this.refresh();
        },
      },
      {
        label: session.mode === "ai" ? "Start" : session.setupSide === 0 ? "P1 ready" : "Start",
        enabled: player.ships.every((ship) => ship.cells !== null),
        primary: true,
        onClick: () => {
          if (this.session.beginBattle()) {
            if (this.session.state.phase === "setup") {
              this.selectedShip = 0;
              this.orient = "H";
            }
            this.refresh();
          }
        },
      },
      {
        label: `2P ${session.mode === "local" ? "on" : "off"}`,
        enabled: true,
        active: session.mode === "local",
        onClick: () => {
          this.session.setMode(session.mode === "ai" ? "local" : "ai");
          this.resetUi();
          this.refresh();
        },
      },
    ];
    actions.forEach((action, index) => {
      this.button(
        this.fitLabel(action.label, action.short ?? action.label, colW),
        rect.x + index * (colW + gap),
        row2,
        colW,
        rowH,
        {
          enabled: action.enabled,
          active: action.active,
          primary: action.primary,
          onClick: action.onClick,
        },
      );
    });
  }

  private drawShopBar(rect: Rect): void {
    if (this.session.state.phase === "over") return;
    const gap = 4;
    const rowH = Math.floor((rect.h - gap) / 2);
    const perRow = 5;
    const width = Math.floor((rect.w - gap * (perRow - 1)) / perRow);
    SHOP.forEach((entry, index) => {
      const row = Math.floor(index / perRow);
      const col = index % perRow;
      const count = row === 0 ? perRow : SHOP.length - perRow;
      const offset = row === 0 ? 0 : Math.floor(((perRow - count) * (width + gap)) / 2);
      const x = rect.x + offset + col * (width + gap);
      const y = rect.y + row * (rowH + gap);
      this.button(
        this.fitLabel(
          `${entry.label} $${COSTS[entry.id]}`,
          `${entry.short} $${COSTS[entry.id]}`,
          width,
        ),
        x,
        y,
        width,
        rowH,
        {
          enabled: this.canBuy(entry.id),
          active: this.aim === entry.id,
          danger: entry.id === "nuclear",
          onClick: () => this.buy(entry.id),
        },
      );
    });
  }

  /** Rough monospace fit: full label, then short label, then a hard trim. */
  private fitLabel(full: string, short: string, width: number): string {
    const max = Math.max(3, Math.floor((width - 8) / 8));
    if (full.length <= max) return full;
    if (short.length <= max) return short;
    return `${short.slice(0, Math.max(1, max - 2))}..`;
  }

  private button(
    label: string,
    x: number,
    y: number,
    w: number,
    h: number,
    options: {
      enabled?: boolean;
      primary?: boolean;
      active?: boolean;
      danger?: boolean;
      onClick: () => void;
    },
  ): void {
    const enabled = options.enabled ?? true;
    const active = options.active ?? false;
    const primary = options.primary ?? false;
    const danger = options.danger ?? false;
    const bx = Math.round(x);
    const by = Math.round(y);
    const bw = Math.round(w);
    const bh = Math.round(h);
    if (bw < 8 || bh < 8) return;

    const g = this.add.graphics();
    const face = danger ? VGA.maroon : primary ? VGA.navy : active ? MIX.silverLight : CHROME;
    const fill = enabled ? face : CHROME;
    if (enabled && !active) hardShadow(g, bx, by, bw, bh, 2);
    bevelRect(g, bx, by, bw, bh, {
      fill,
      light: enabled ? CHROME_LIGHT : CHROME,
      dark: enabled ? CHROME_DARK : MIX.inkMuted,
      thickness: 2,
      raised: !active,
    });
    if (active) {
      pixelRect(g, bx + 2, by + 2, bw - 4, 1, VGA.yellow);
      pixelRect(g, bx + 2, by + bh - 3, bw - 4, 1, VGA.yellow);
      pixelRect(g, bx + 2, by + 2, 1, bh - 4, VGA.yellow);
      pixelRect(g, bx + bw - 3, by + 2, 1, bh - 4, VGA.yellow);
    }
    if (!enabled) {
      ditherFill(g, bx + 2, by + 2, bw - 4, bh - 4, fill, CHROME_DARK, DITHER.check25, 2);
    }
    const color = danger || primary ? VGA.white : enabled ? INK : MIX.inkMuted;
    const text = this.add
      .text(
        bx + Math.floor(bw / 2),
        by + Math.floor(bh / 2),
        label,
        pixelTextStyle(12, hex(color), { bold: true }),
      )
      .setOrigin(0.5);
    const zone = this.add
      .zone(bx + bw / 2, by + bh / 2, bw, bh)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => {
      if (enabled) options.onClick();
    });
    this.root?.add([g, text, zone]);
  }

  /* --------------------------------- boards --------------------------------- */

  private drawBoard(kind: BoardKind, rect: BoardRect): void {
    const session = this.session;
    const state = session.state;
    const viewer = session.viewer;
    const cell = rect.size / 10;
    const viewerPlayer = state.players[viewer];
    const otherPlayer = state.players[opponent(viewer)];
    const owner: Side = kind === "you" ? viewer : opponent(viewer);
    const ownerPlayer = state.players[owner];
    const shownMarks = kind === "you" ? otherPlayer.shots : viewerPlayer.shots;
    const geometry = this.geometry;
    const gutter = geometry?.gutter ?? 16;

    // Silver window frame around a sunken navy sea well.
    const frame = this.add.graphics();
    const x0 = rect.x - gutter;
    const y0 = rect.y - 4;
    const frameW = rect.size + gutter + 4;
    const frameH = rect.size + 18;
    hardShadow(frame, x0, y0, frameW, frameH, 2);
    bevelRect(frame, x0, y0, frameW, frameH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(frame, x0 + 2, y0 + 2, frameW - 4, frameH - 4, SEA, {
      light: CHROME_DARK,
      dark: CHROME_LIGHT,
    });
    this.root?.add(frame);

    const title =
      kind === "you"
        ? `${viewerPlayer.name} fleet`
        : session.mode === "ai"
          ? "Enemy waters"
          : `${otherPlayer.name} waters`;
    const enemySunk = otherPlayer.ships.filter((ship) => ship.sunk).length;
    const status = kind === "you" ? this.plaqueStatus() : `SUNK ${enemySunk}/5`;
    this.drawBoardChrome(rect, frame, title, status);

    // Dithered sea surface inside the well.
    const sea = this.add
      .tileSprite(
        rect.x,
        rect.y,
        rect.size,
        rect.size,
        patternTexture(this, "battleship-sea", SEA, SEA_TINT, DITHER.check25, 2),
      )
      .setOrigin(0, 0);
    this.root?.add(sea);

    // 1px coordinate grid.
    const grid = this.add.graphics();
    for (let line = 1; line < 10; line += 1) {
      pixelRect(grid, rect.x + line * cell, rect.y, 1, rect.size, SEA_GRID);
      pixelRect(grid, rect.x, rect.y + line * cell, rect.size, 1, SEA_GRID);
    }
    pixelRect(grid, rect.x, rect.y, rect.size, 1, SEA_GRID);
    pixelRect(grid, rect.x, rect.y + rect.size - 1, rect.size, 1, SEA_GRID);
    pixelRect(grid, rect.x, rect.y, 1, rect.size, SEA_GRID);
    pixelRect(grid, rect.x + rect.size - 1, rect.y, 1, rect.size, SEA_GRID);
    this.root?.add(grid);

    const ships = this.add.graphics();
    for (const ship of ownerPlayer.ships) {
      if (!ship.cells) continue;
      const visible = kind === "you" || ship.sunk || (session.mode === "ai" && session.cheats.reveal);
      if (!visible) continue;
      this.paintShip(ships, rect, ship, ship.sunk ? "sunk" : kind === "foe" ? "ghost" : "own");
    }
    this.root?.add(ships);

    const mines = this.add.graphics();
    if (kind === "you" || (session.mode === "ai" && session.cheats.mines)) {
      for (const [r, c] of ownerPlayer.mines) this.paintMine(mines, rect, r, c);
    }
    this.root?.add(mines);

    const marks = this.add.graphics();
    for (const [key, mark] of Object.entries(shownMarks)) {
      const [r, c] = parseCellKey(key);
      if (mark === "miss") this.paintMiss(marks, rect, r, c);
      else if (mark === "mine") this.paintMine(marks, rect, r, c);
      else this.paintFlame(marks, rect, r, c, mark === "sunk");
    }
    this.root?.add(marks);

    if (kind === "foe") {
      const scans = this.add.graphics();
      for (const [key, value] of Object.entries(viewerPlayer.scans)) {
        const [r, c] = parseCellKey(key);
        this.paintScan(scans, rect, r, c, value);
      }
      this.root?.add(scans);
    }

    this.drawGhost(kind, rect);
    this.addBoardInput(kind, rect);
  }

  /** Navy title strip, coordinate labels and fleet plaque around one board. */
  private drawBoardChrome(
    rect: BoardRect,
    frame: Phaser.GameObjects.Graphics,
    title: string,
    status: string,
  ): void {
    const geometry = this.geometry;
    if (!geometry || geometry.compact) return;
    const cell = rect.size / 10;
    const x0 = rect.x - geometry.gutter;
    const y0 = rect.y - 4;
    const width = rect.size + geometry.gutter + 4;
    const stripY = y0 - 22;

    pixelRect(frame, x0, stripY, width, 18, VGA.navy);
    pixelRect(frame, x0, stripY, width, 1, VGA.blue);
    pixelRect(frame, x0, stripY + 17, width, 1, MIX.deepNavy);

    const titleText = this.add
      .text(x0 + 6, stripY + 3, title.toUpperCase(), pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0);
    this.root?.add(titleText);
    if (width < 180) return;
    const statusText = this.add
      .text(x0 + width - 6, stripY + 3, status, pixelTextStyle(12, hex(ACCENT), { bold: true }))
      .setOrigin(1, 0);
    this.root?.add(statusText);

    if (cell < 16) return;
    for (let r = 0; r < 10; r += 1) {
      const label = this.add
        .text(
          rect.x - 4,
          Math.round(rect.y + (r + 0.5) * cell),
          String(r + 1),
          pixelTextStyle(12, hex(SEA_LABEL)),
        )
        .setOrigin(1, 0.5);
      this.root?.add(label);
    }
    const files = "ABCDEFGHIJ";
    for (let c = 0; c < 10; c += 1) {
      const label = this.add
        .text(
          Math.round(rect.x + (c + 0.5) * cell),
          rect.y + rect.size + 1,
          files[c] ?? "",
          pixelTextStyle(12, hex(SEA_LABEL)),
        )
        .setOrigin(0.5, 0);
      this.root?.add(label);
    }
  }

  /** Short turn state for the board plaque; display only. */
  private plaqueStatus(): string {
    const state = this.session.state;
    if (state.phase === "setup") return "DEPLOY";
    if (state.phase === "over") return state.winner === this.session.viewer ? "WIN" : "LOSS";
    if (this.aim) return this.aim.toUpperCase();
    return state.turn === this.session.viewer ? "FIRE" : "WAIT";
  }

  private paintShip(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    ship: Ship,
    style: "own" | "sunk" | "ghost",
  ): void {
    const cell = rect.size / 10;
    const cells = ship.cells ?? [];
    if (cells.length === 0) return;
    const bounds = box(cells);
    const inset = Math.max(1, Math.floor(cell * 0.06));
    const x = rect.x + bounds.c0 * cell + inset;
    const y = rect.y + bounds.r0 * cell + inset;
    const w = (bounds.c1 - bounds.c0 + 1) * cell - inset * 2;
    const h = (bounds.r1 - bounds.r0 + 1) * cell - inset * 2;
    if (w < 6 || h < 6) return;

    const horiz = ship.horiz;
    const sunk = style === "sunk";
    const ghost = style === "ghost";
    const edge = sunk ? SUNK_EDGE : ghost ? GHOST_EDGE : INK;
    const hull = sunk ? SUNK_HULL : ghost ? GHOST_HULL : HULL;
    const deck = sunk ? SUNK_DECK : ghost ? GHOST_DECK : HULL_DECK;
    const deckLight = sunk ? VGA.maroon : ghost ? VGA.silver : HULL_LIGHT;
    const deckDark = sunk ? INK : ghost ? MIX.inkMuted : HULL_DARK;

    const first = cells[0];
    const last = cells[cells.length - 1];
    if (!first || !last) return;
    const bowAtFar = horiz ? last[1] > first[1] : last[0] > first[0];
    const across = horiz ? h : w;
    const chamfer = Math.max(2, Math.min(5, Math.floor(across / 3)));

    const hullPoints = (grow: number): Array<[number, number]> => {
      const x0 = x - grow;
      const y0 = y - grow;
      const x1 = x + w + grow;
      const y1 = y + h + grow;
      const ch = Math.max(1, chamfer - grow);
      if (horiz) {
        return bowAtFar
          ? [
              [x0, y0],
              [x1 - ch, y0],
              [x1, y0 + ch],
              [x1, y1 - ch],
              [x1 - ch, y1],
              [x0, y1],
            ]
          : [
              [x0, y0 + ch],
              [x0 + ch, y0],
              [x1, y0],
              [x1, y1],
              [x0 + ch, y1],
              [x0, y1 - ch],
            ];
      }
      return bowAtFar
        ? [
            [x0, y0],
            [x1, y0],
            [x1, y1 - ch],
            [x1 - ch, y1],
            [x0 + ch, y1],
            [x0, y1 - ch],
          ]
        : [
            [x0, y0 + ch],
            [x0 + ch, y0],
            [x1 - ch, y0],
            [x1, y0 + ch],
            [x1, y1],
            [x0, y1],
          ];
    };

    fillPolygon(g, hullPoints(0), edge);
    fillPolygon(g, hullPoints(1), hull);

    // Segmented bevel decks; the bow segment stays a plain nose.
    const segments = cells.length;
    const deckInset = 2;
    for (let i = 0; i < segments - 1; i += 1) {
      if (horiz) {
        const sx = Math.round(x + (i * w) / segments) + deckInset;
        const ex = Math.round(((i + 1) * w) / segments) - deckInset;
        if (ex - sx >= 2) {
          bevelRect(g, sx, y + deckInset, ex - sx, h - deckInset * 2, {
            fill: deck,
            light: deckLight,
            dark: deckDark,
            thickness: 1,
          });
        }
      } else {
        const sy = Math.round(y + (i * h) / segments) + deckInset;
        const ey = Math.round(((i + 1) * h) / segments) - deckInset;
        if (ey - sy >= 2) {
          bevelRect(g, x + deckInset, sy, w - deckInset * 2, ey - sy, {
            fill: deck,
            light: deckLight,
            dark: deckDark,
            thickness: 1,
          });
        }
      }
    }

    this.paintShipDetail(g, ship, x, y, w, h, horiz, deckLight, deckDark);

    // Damage shows as hot hit specks; sunk hulls are wreckage already.
    if (!ghost && !sunk && ship.hits > 0) {
      const hit = Math.min(ship.hits, segments);
      for (let i = 0; i < hit; i += 1) {
        if (horiz) {
          const sx = Math.round(x + ((i + 0.5) * w) / segments);
          pixelRect(g, sx - 1, y + Math.floor(h / 2) - 1, 2, 2, BAD);
          pixelRect(g, sx, y + Math.floor(h / 2) - 3, 1, 2, WARN);
        } else {
          const sy = Math.round(y + ((i + 0.5) * h) / segments);
          pixelRect(g, x + Math.floor(w / 2) - 1, sy - 1, 2, 2, BAD);
          pixelRect(g, x + Math.floor(w / 2) + 1, sy, 2, 1, WARN);
        }
      }
    }
  }

  /** Type silhouette stamped on the deck: carrier runway, turrets, sub hump. */
  private paintShipDetail(
    g: Phaser.GameObjects.Graphics,
    ship: Ship,
    x: number,
    y: number,
    w: number,
    h: number,
    horiz: boolean,
    light: number,
    dark: number,
  ): void {
    if (Math.min(w, h) < 10) return;
    const cx = x + Math.floor(w / 2);
    const cy = y + Math.floor(h / 2);
    switch (ship.name) {
      case "Carrier": {
        if (horiz) {
          pixelRect(g, x + 4, cy, Math.max(4, w - 8), 1, light);
          for (let i = 0; i < 3; i += 1) {
            const px = x + 6 + Math.round((i * Math.max(1, w - 12)) / 2);
            pixelRect(g, px, cy - 2, 1, 5, dark);
          }
        } else {
          pixelRect(g, cx, y + 4, 1, Math.max(4, h - 8), light);
          for (let i = 0; i < 3; i += 1) {
            const py = y + 6 + Math.round((i * Math.max(1, h - 12)) / 2);
            pixelRect(g, cx - 2, py, 5, 1, dark);
          }
        }
        break;
      }
      case "Battleship": {
        const spots = horiz
          ? [x + Math.floor(w * 0.3), x + Math.floor(w * 0.62)]
          : [y + Math.floor(h * 0.3), y + Math.floor(h * 0.62)];
        for (const spot of spots) {
          if (horiz) {
            pixelRect(g, spot - 1, cy - 2, 3, 3, dark);
            pixelRect(g, spot + 2, cy - 1, 4, 1, light);
          } else {
            pixelRect(g, cx - 2, spot - 1, 3, 3, dark);
            pixelRect(g, cx - 1, spot + 2, 1, 4, light);
          }
        }
        break;
      }
      case "Cruiser": {
        if (horiz) {
          const turret = x + Math.floor(w * 0.32);
          pixelRect(g, turret - 1, cy - 2, 3, 3, dark);
          pixelRect(g, turret + 2, cy - 1, 3, 1, light);
          pixelRect(g, x + Math.floor(w * 0.7) - 2, cy - 3, 4, 5, light);
          pixelRect(g, x + Math.floor(w * 0.7) - 1, cy - 2, 2, 3, dark);
        } else {
          const turret = y + Math.floor(h * 0.32);
          pixelRect(g, cx - 2, turret - 1, 3, 3, dark);
          pixelRect(g, cx - 1, turret + 2, 1, 3, light);
          pixelRect(g, cx - 3, y + Math.floor(h * 0.7) - 2, 5, 4, light);
          pixelRect(g, cx - 2, y + Math.floor(h * 0.7) - 1, 3, 2, dark);
        }
        break;
      }
      case "Submarine": {
        if (horiz) {
          pixelEllipse(g, cx, cy, 4, 2, light);
          pixelEllipse(g, cx, cy, 3, 1, dark);
          pixelRect(g, cx, cy - 4, 1, 3, light);
        } else {
          pixelEllipse(g, cx, cy, 2, 4, light);
          pixelEllipse(g, cx, cy, 1, 3, dark);
          pixelRect(g, cx - 4, cy, 3, 1, light);
        }
        break;
      }
      default: {
        if (horiz) {
          pixelRect(g, cx - 2, cy - 2, 2, 3, dark);
          pixelRect(g, cx + 1, cy, 3, 1, light);
        } else {
          pixelRect(g, cx - 2, cy - 2, 3, 2, dark);
          pixelRect(g, cx, cy + 1, 1, 3, light);
        }
        break;
      }
    }
  }

  private paintMiss(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
  ): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + Math.floor(cell / 2);
    const cy = rect.y + r * cell + Math.floor(cell / 2);
    const radius = Math.max(2, Math.floor(cell * 0.16));
    pixelEllipseOutline(g, cx, cy, radius, radius, MISS_RING, 1);
    pixelRect(g, cx, cy, 1, 1, CHROME);
  }

  private paintFlame(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
    sunk: boolean,
  ): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + Math.floor(cell / 2);
    const cy = rect.y + r * cell + Math.floor(cell / 2);
    const scale = cell >= 22 ? 2 : 1;
    if (sunk) stampSprite(g, BOOM_ROWS, BOOM_PALETTE, cx, cy, scale);
    else stampSprite(g, FLAME_ROWS, FLAME_PALETTE, cx, cy, scale);
  }

  private paintMine(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
  ): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + Math.floor(cell / 2);
    const cy = rect.y + r * cell + Math.floor(cell / 2);
    const radius = Math.max(2, Math.floor(cell * 0.14));
    const spikes: readonly (readonly [number, number])[] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ];
    for (const [dx, dy] of spikes) {
      pixelLine(
        g,
        cx + dx * (radius + 1),
        cy + dy * (radius + 1),
        cx + dx * (radius + 3),
        cy + dy * (radius + 3),
        WARN,
        1,
      );
    }
    pixelEllipse(g, cx, cy, radius, radius, INK);
    pixelEllipseOutline(g, cx, cy, radius, radius, WARN, 1);
    pixelRect(g, cx, cy, 1, 1, WARN);
  }

  private paintScan(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
    value: number,
  ): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + Math.floor(cell / 2);
    const cy = rect.y + r * cell + Math.floor(cell / 2);
    const radius = Math.max(2, Math.floor(cell * 0.2));
    if (value === 1) {
      pixelLine(g, cx, cy - radius, cx + radius, cy, WARN, 1);
      pixelLine(g, cx + radius, cy, cx, cy + radius, WARN, 1);
      pixelLine(g, cx, cy + radius, cx - radius, cy, WARN, 1);
      pixelLine(g, cx - radius, cy, cx, cy - radius, WARN, 1);
    } else if (value === 2) {
      pixelLine(g, cx - radius, cy - radius, cx + radius, cy + radius, BAD, 1);
      pixelLine(g, cx - radius, cy + radius, cx + radius, cy - radius, BAD, 1);
    } else {
      pixelRect(g, cx, cy, 2, 2, MIX.inkMuted);
    }
  }

  private drawGhost(kind: BoardKind, rect: BoardRect): void {
    const graphics = this.add.graphics();
    const cell = rect.size / 10;
    const state = this.session.state;
    const session = this.session;
    const hover = this.hover[kind];
    const point = hover ? { r: hover[0], c: hover[1] } : this.cursorOn ? this.cursor : null;

    if (this.hint && this.hint.board === kind) {
      for (const [r, c] of this.hint.cells) this.frameCell(graphics, rect, r, c, WARN, null);
    }

    if (point) {
      if (state.phase === "setup" && kind === "you") {
        const player = state.players[session.setupSide];
        const ship = player.ships[this.selectedShip];
        if (ship && !ship.cells) {
          const horiz = this.orient === "H";
          const valid = canPlace(fleetGrid(player), point.r, point.c, ship.len, horiz);
          for (const [r, c] of cellsOf(point.r, point.c, ship.len, horiz) ?? []) {
            this.frameCell(graphics, rect, r, c, valid ? OK : BAD, SEA);
          }
        }
      } else if (this.aim === "mine" && kind === "you") {
        const ok = mineAllowed(state, session.viewer, point.r, point.c);
        this.frameCell(graphics, rect, point.r, point.c, ok ? OK : BAD, SEA);
      } else if (this.aim && this.aim !== "mine" && kind === "foe") {
        for (const [r, c] of this.aimCells(this.aim, point.r, point.c)) {
          this.frameCell(graphics, rect, r, c, this.aim === "nuclear" ? BAD : WARN, SEA);
        }
      }
    }

    if (this.cursorOn && this.activeBoard() === kind) {
      const { r, c } = this.cursor;
      const x = rect.x + c * cell;
      const y = rect.y + r * cell;
      const tick = Math.max(3, Math.floor(cell * 0.28));
      const t = 2;
      for (const [dx, dy, sx, sy] of [
        [0, 0, 1, 1],
        [1, 0, -1, 1],
        [0, 1, 1, -1],
        [1, 1, -1, -1],
      ] as const) {
        const px = x + dx * cell;
        const py = y + dy * cell;
        pixelRect(graphics, sx > 0 ? px : px - tick, py, tick, t, WARN);
        pixelRect(graphics, px, sy > 0 ? py : py - tick, t, tick, WARN);
      }
    }

    this.root?.add(graphics);
  }

  /** Pixel frame (and optional dithered fill) around one board cell. */
  private frameCell(
    g: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
    color: number,
    base: number | null,
    thickness = 2,
  ): void {
    const cell = rect.size / 10;
    const x = rect.x + c * cell;
    const y = rect.y + r * cell;
    if (base !== null) {
      ditherFill(g, x + 2, y + 2, cell - 4, cell - 4, base, color, DITHER.check25, 2);
    }
    const t = Math.min(thickness, cell);
    pixelRect(g, x, y, cell, t, color);
    pixelRect(g, x, y + cell - t, cell, t, color);
    pixelRect(g, x, y, t, cell, color);
    pixelRect(g, x + cell - t, y, t, cell, color);
  }

  private aimCells(aim: Buyable, r: number, c: number): Cell[] {
    switch (aim) {
      case "strike":
        return plusCells(r, c);
      case "torpedo":
        return rayCells(r, c, this.orient === "H");
      case "aircraft":
        return area32(r, c);
      case "radar":
      case "nuclear":
        return area3(r, c);
      default:
        return [[r, c]];
    }
  }

  private addBoardInput(kind: BoardKind, rect: BoardRect): void {
    const zone = this.add
      .zone(rect.x + rect.size / 2, rect.y + rect.size / 2, rect.size, rect.size)
      .setOrigin(0.5)
      .setInteractive();
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      const point = this.cellAt(pointer, rect);
      if (!point) return;
      this.cursor = { r: point[0], c: point[1] };
      this.cursorOn = true;
      if (pointer.rightButtonDown()) {
        this.onRightClick(kind);
        return;
      }
      this.activateCell(kind, point[0], point[1]);
    });
    zone.on("pointermove", (pointer: Phaser.Input.Pointer) => {
      const point = this.cellAt(pointer, rect);
      if (point) this.cursor = { r: point[0], c: point[1] };
      const current = this.hover[kind];
      if (point && current && point[0] === current[0] && point[1] === current[1]) return;
      this.hover[kind] = point;
      this.hoverDirty = true;
    });
    zone.on("pointerout", () => {
      if (!this.hover[kind]) return;
      this.hover[kind] = null;
      this.hoverDirty = true;
    });
    this.root?.add(zone);
  }

  private cellAt(pointer: Phaser.Input.Pointer, rect: BoardRect): Cell | null {
    const cell = rect.size / 10;
    const c = Math.floor((pointer.x - rect.x) / cell);
    const r = Math.floor((pointer.y - rect.y) / cell);
    if (r < 0 || r >= 10 || c < 0 || c >= 10) return null;
    return [r, c];
  }

  private onRightClick(kind: BoardKind): void {
    if (this.isFrozen()) return;
    if (this.aim) {
      this.aim = null;
      this.rebuild();
      return;
    }
    if (this.session.state.phase === "setup" && kind === "you") {
      this.orient = this.orient === "H" ? "V" : "H";
      this.rebuild();
    }
  }

  /* ---------------------------------- pips ---------------------------------- */

  private drawPips(kind: BoardKind, rect: BoardRect): void {
    if (!this.geometry || this.geometry.compact) return;
    const session = this.session;
    const viewer = session.viewer;
    const owner = kind === "you" ? viewer : opponent(viewer);
    const player = session.state.players[owner];
    const revealHits = kind === "you";
    const y = rect.y + rect.size + 24;
    const graphics = this.add.graphics();
    const segW = rect.size >= 180 ? 5 : 4;
    const segH = 6;
    const segGap = 1;
    const shipGap = 4;
    let x = rect.x;
    for (const ship of player.ships) {
      const w = ship.len * (segW + segGap) - segGap;
      if (x + w > rect.x + rect.size) break;
      wellRect(graphics, x - 1, y - 1, w + 2, segH + 2, MIX.deepNavy, {
        light: INK,
        dark: CHROME,
        thickness: 1,
      });
      for (let pip = 0; pip < ship.len; pip += 1) {
        const filled = revealHits ? pip < ship.hits : ship.sunk;
        const color = ship.sunk ? SUNK_EDGE : filled ? WARN : SEA_GRID;
        pixelRect(graphics, x + pip * (segW + segGap), y, segW, segH, color);
        if (!filled) pixelRect(graphics, x + pip * (segW + segGap), y, segW, 1, VGA.blue);
      }
      x += w + shipGap;
    }
    this.root?.add(graphics);
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const viewer = session.viewer;
    const player = state.players[viewer];
    const enemy = state.players[opponent(viewer)];
    const shots = Object.keys(player.shots).length;
    const hits = Object.values(player.shots).filter((mark) => mark !== "miss").length;

    this.shell.setChip("status", this.statusText());
    this.shell.setChip("level", session.onlineMode ? "Online" : levelLabel(session.levelIndex));
    this.shell.setChip(
      "goal",
      state.shotLimit ? `${state.shotsFiredBy[0]}/${state.shotLimit}` : "Sink 5",
    );
    this.shell.setChip("money", `$${player.money}`);
    this.shell.setChip("shots", String(shots));
    this.shell.setChip("hits", String(hits));
    this.shell.setChip(
      "sunk",
      `${
        session.onlineMode
          ? Object.values(player.shots).filter((mark) => mark === "sunk").length
          : enemy.ships.filter((ship) => ship.sunk).length
      }/5`,
    );
    this.shell.setChip(
      "best",
      session.onlineMode ? `Room ${session.online?.code ?? ""}` : String(session.bestScore),
    );
    this.shell.setActiveSeat(viewer);
  }

  private statusText(): string {
    if (this.shell.isPassDeviceOpen()) return "Pass the device";
    const session = this.session;
    const state = session.state;
    const viewer = session.viewer;
    const player = state.players[viewer];
    if (state.phase === "setup") return `${player.name}: deploy fleet`;
    if (state.phase === "over") return state.winner === viewer ? "Victory" : "Defeat";
    if (this.aim) {
      const labels: Record<Buyable, string> = {
        mine: "Place mine on your waters",
        radar: "Pick radar center (3x3)",
        strike: "Pick airstrike center (+)",
        torpedo: `Pick torpedo origin (${this.orient}) - R flips axis`,
        aircraft: "Pick aircraft bomb area (3x2)",
        submarine: "Submarine strike",
        nuclear: "Pick nuclear blast center (3x3)",
        emp: "EMP",
        repair: "Repair",
      };
      return labels[this.aim];
    }
    if (state.turn === viewer) return "Your turn - fire";
    return `${state.players[state.turn].name} is aiming...`;
  }

  /* --------------------------------- events --------------------------------- */

  private showEvent(): void {
    const event = this.session.state.ev;
    if (event.id === this.lastEventId) return;
    this.lastEventId = event.id;
    const message = this.eventText(event);
    if (message) this.toast(message);
  }

  private eventText(event: BattleEvent): string {
    const viewer = this.session.viewer;
    const mine = event.actor === viewer;
    const name = event.actor !== undefined ? this.session.state.players[event.actor].name : "";
    switch (event.type) {
      case "hit":
        return mine ? "Hit - fire again!" : `${name} hit your fleet`;
      case "miss":
        return mine ? "Miss" : `${name} missed`;
      case "mine":
        return mine ? "You triggered a mine - next turn lost" : `${name} triggered your mine!`;
      case "sunk":
        return `${mine ? "You sank the enemy" : `${name} sank your`} ${event.ship ?? "ship"}!`;
      case "strike":
        return `${mine ? "Airstrike" : `${name} airstrike`} - ${event.n ?? 0} hit${event.n === 1 ? "" : "s"}`;
      case "torpedo":
        return event.detonated
          ? mine
            ? "Torpedo hit a mine - next turn lost"
            : `${name}'s torpedo hit your mine!`
          : `${mine ? "Torpedo" : `${name} torpedo`} - ${event.n ?? 0} hit${event.n === 1 ? "" : "s"}`;
      case "aircraft":
        return `${mine ? "Aircraft raid" : `${name} aircraft raid`} - ${event.n ?? 0} hit${event.n === 1 ? "" : "s"}`;
      case "submarine":
        return mine ? "Submarine - guaranteed hit + sonar sweep" : `${name} launched a submarine strike`;
      case "nuclear":
        return `${mine ? "Nuclear blast" : `${name} nuclear blast`} - ${event.n ?? 0} ship${event.n === 1 ? "" : "s"} sunk`;
      case "emp":
        return mine ? "EMP - enemy disabled next turn" : `${name} launched an EMP`;
      case "radar":
        return mine ? "Radar sweep complete" : `${name} used radar`;
      case "repair":
        return mine ? `You repaired your ${event.ship ?? "ship"}` : `${name} repaired its ${event.ship ?? "ship"}`;
      case "mineplace":
        return mine ? "Mine deployed" : `${name} deployed a mine`;
      case "ready":
        return `${event.name ?? name} is ready`;
      case "start":
        return `${event.name ?? name} fires first`;
      case "over":
        return event.winner === viewer ? "Victory - enemy fleet destroyed" : "Defeat - your fleet was destroyed";
      case "cheat":
        return event.text ?? "";
      default:
        return "";
    }
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text || !message) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  private positionToast(): void {
    const setup = this.geometry?.setup;
    const y = setup ? Math.round(setup.y + setup.h + 20) : 30;
    this.toastText?.setPosition(Math.round(this.scale.width / 2), y);
  }

  /* --------------------------------- result --------------------------------- */

  private handleEnd(result: EndResult): void {
    const session = this.session;
    if (result.online) {
      this.shell.showDialog("result", {
        title: result.won ? "You win!" : "You lose",
        body: `Room ${session.online?.code ?? ""}. Shots ${result.shots} - hits ${result.hits} - accuracy ${result.accuracy}%.`,
        actions: [
          { label: "Rematch", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Close" },
        ],
      });
      return;
    }
    let title: string;
    if (result.local) {
      title = `${session.state.players[result.winner].name} wins!`;
    } else if (result.won) {
      title = result.best ? "Victory - new best!" : "Victory!";
    } else {
      title = "Defeat";
    }
    const limit = result.reason === "shotlimit" ? " - shot limit reached" : "";
    const cheat = result.cheated ? " Cheat run - progress not saved." : "";
    const body =
      `Level ${result.level} - ${result.levelName} - shots ${result.shots} - hits ${result.hits} - ` +
      `accuracy ${result.accuracy}%${limit}.${cheat}`;

    const actions = result.local
      ? [{ label: "Play again", variant: "primary" as const, onClick: () => this.restartLevel() }]
      : result.won
        ? [
            { label: "Replay", onClick: () => this.restartLevel() },
            { label: "Next level", variant: "primary" as const, onClick: () => this.nextLevel() },
          ]
        : [{ label: "Try again", variant: "primary" as const, onClick: () => this.restartLevel() }];

    this.shell.showDialog("result", { title, body, actions });
  }
}
