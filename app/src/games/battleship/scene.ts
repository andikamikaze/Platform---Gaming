/*
 * Phaser view for Battleship. Rules, AI and campaign state live in
 * logic.ts / session.ts; this scene draws the two fleets, the shop and the
 * setup bar, and turns pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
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

const UI_FONT = "'Inter', 'Segoe UI', system-ui, sans-serif";
const PAD_RESERVE = 96;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;
const SURFACE_MUTED = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const TEXT_MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";

const WATER = 0x0a0f1c;
const WATER_LINE = 0x1c2740;
const HULL = 0x2c4a7c;
const HULL_DECK = 0x3a5c96;
const HULL_EDGE = 0x8fb0ff;
const SUNK_HULL = 0x471c24;
const SUNK_DECK = 0x571f29;

const SHOP: readonly { id: Buyable; label: string }[] = [
  { id: "mine", label: "Mine" },
  { id: "radar", label: "Radar" },
  { id: "strike", label: "Airstrike" },
  { id: "torpedo", label: "Torpedo" },
  { id: "aircraft", label: "Aircraft" },
  { id: "submarine", label: "Sub" },
  { id: "nuclear", label: "Nuclear" },
  { id: "emp", label: "EMP" },
  { id: "repair", label: "Repair" },
];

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
    this.root = this.add.container(0, 0);
    this.toastText = this.add
      .text(0, 0, "", {
        fontFamily: UI_FONT,
        fontSize: "11px",
        color: "#ffffff",
        backgroundColor: "#0f172a",
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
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
  }

  private handleResize(): void {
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
    const compact = height < 520;
    const headerH = compact ? 0 : 14;
    const pipsH = compact ? 0 : 16;
    const setupH = this.session.state.phase === "setup" ? (compact ? 48 : 58) : 0;
    const shopH = compact ? 48 : 56;
    const top = margin + setupH + (setupH ? 4 : 0);
    const bottom = shopH + PAD_RESERVE + margin;
    const stacked = width < 620;

    let cell: number;
    if (stacked) {
      const available = height - top - bottom - 2 * (headerH + pipsH) - 8;
      cell = Math.floor(Math.min((width - margin * 2 - 8) / 10, available / 20));
    } else {
      const available = height - top - bottom - headerH - pipsH;
      cell = Math.floor(Math.min((width - margin * 2 - 24) / 20, available / 10));
    }
    cell = Math.max(10, Math.min(34, Number.isFinite(cell) ? cell : 10));
    const size = cell * 10;
    const totalWidth = stacked ? size : size * 2 + 16;
    const left = Math.round((width - totalWidth) / 2);
    const you: BoardRect = { x: left, y: top + headerH, size };
    const foe: BoardRect = stacked
      ? { x: left, y: you.y + size + pipsH + 8 + headerH, size }
      : { x: left + size + 16, y: you.y, size };
    const shop: Rect = {
      x: margin,
      y: height - PAD_RESERVE - shopH - 2,
      w: width - margin * 2,
      h: shopH,
    };
    const setup: Rect | null = setupH
      ? { x: margin, y: margin, w: width - margin * 2, h: setupH }
      : null;
    return { cell, compact, stacked, you, foe, setup, shop };
  }

  /* --------------------------------- bars ----------------------------------- */

  private drawSetupBar(rect: Rect): void {
    const session = this.session;
    const state = session.state;
    const gap = 5;
    const rowH = (rect.h - gap) / 2;
    const colW = (rect.w - gap * 4) / 5;
    const player = state.players[session.setupSide];

    player.ships.forEach((ship, index) => {
      const placed = ship.cells !== null;
      this.button(`${ship.name} ${ship.len}`, rect.x + index * (colW + gap), rect.y, colW, rowH, {
        enabled: !placed,
        active: index === this.selectedShip && !placed,
        size: 9,
        onClick: () => {
          this.selectedShip = index;
          this.rebuild();
        },
      });
    });

    const row2 = rect.y + rowH + gap;
    const actions: readonly { label: string; enabled: boolean; active?: boolean; primary?: boolean; onClick: () => void }[] = [
      { label: `Rotate ${this.orient}`, enabled: true, onClick: () => this.rotate() },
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
      this.button(action.label, rect.x + index * (colW + gap), row2, colW, rowH, {
        enabled: action.enabled,
        active: action.active,
        primary: action.primary,
        size: 9,
        onClick: action.onClick,
      });
    });
  }

  private drawShopBar(rect: Rect): void {
    if (this.session.state.phase === "over") return;
    const gap = 4;
    const rowH = (rect.h - gap) / 2;
    SHOP.forEach((entry, index) => {
      const row = Math.floor(index / 5);
      const col = index % 5;
      const count = row === 0 ? 5 : SHOP.length - 5;
      const width = (rect.w - gap * (count - 1)) / count;
      const x = rect.x + col * (width + gap);
      const y = rect.y + row * (rowH + gap);
      this.button(`${entry.label} $${COSTS[entry.id]}`, x, y, width, rowH, {
        enabled: this.canBuy(entry.id),
        active: this.aim === entry.id,
        danger: entry.id === "nuclear",
        size: 9,
        onClick: () => this.buy(entry.id),
      });
    });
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
      size?: number;
      onClick: () => void;
    },
  ): void {
    const enabled = options.enabled ?? true;
    const graphics = this.add.graphics();
    const fill = options.active || options.primary ? ACCENT : SURFACE_MUTED;
    graphics.fillStyle(fill, enabled ? 0.95 : 0.35);
    graphics.fillRoundedRect(x, y, w, h, 6);
    graphics.lineStyle(
      1,
      options.active ? WARNING : options.primary ? ACCENT : options.danger ? DANGER : EDGE,
      enabled ? 1 : 0.35,
    );
    graphics.strokeRoundedRect(x, y, w, h, 6);
    const text = this.add
      .text(x + w / 2, y + h / 2, label, {
        fontFamily: UI_FONT,
        fontSize: `${options.size ?? 10}px`,
        color: options.active || options.primary ? "#ffffff" : enabled ? TEXT : TEXT_MUTED,
        fontStyle: "600",
      })
      .setOrigin(0.5);
    text.setAlpha(enabled ? 1 : 0.6);
    const zone = this.add
      .zone(x + w / 2, y + h / 2, w, h)
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: enabled });
    zone.on("pointerdown", () => {
      if (enabled) options.onClick();
    });
    this.root?.add([graphics, text, zone]);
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

    if (geometry && !geometry.compact) {
      const label =
        kind === "you"
          ? `${viewerPlayer.name} fleet`
          : session.mode === "ai"
            ? "Enemy waters"
            : `${otherPlayer.name} waters`;
      this.text(rect.x, rect.y - 12, label.toUpperCase(), 9, TEXT_MUTED);
    }

    const grid = this.add.graphics();
    grid.fillStyle(WATER, 1);
    grid.fillRoundedRect(rect.x, rect.y, rect.size, rect.size, 8);
    grid.lineStyle(1, WATER_LINE, 1);
    for (let line = 1; line < 10; line += 1) {
      grid.lineBetween(rect.x + line * cell, rect.y + 1, rect.x + line * cell, rect.y + rect.size - 1);
      grid.lineBetween(rect.x + 1, rect.y + line * cell, rect.x + rect.size - 1, rect.y + line * cell);
    }
    grid.lineStyle(1.4, EDGE, 0.9);
    grid.strokeRoundedRect(rect.x, rect.y, rect.size, rect.size, 8);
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
      else this.paintFlame(marks, rect, r, c);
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

  private paintShip(
    graphics: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    ship: Ship,
    style: "own" | "sunk" | "ghost",
  ): void {
    const cell = rect.size / 10;
    const cells = ship.cells ?? [];
    if (cells.length === 0) return;
    const bounds = box(cells);
    const inset = Math.max(1.5, cell * 0.08);
    const x = rect.x + bounds.c0 * cell + inset;
    const y = rect.y + bounds.r0 * cell + inset;
    const w = (bounds.c1 - bounds.c0 + 1) * cell - inset * 2;
    const h = (bounds.r1 - bounds.r0 + 1) * cell - inset * 2;
    const radius = Math.min(7, cell * 0.3);
    const sunk = style === "sunk";
    const ghost = style === "ghost";

    graphics.fillStyle(sunk ? SUNK_HULL : HULL, ghost ? 0.22 : 1);
    graphics.fillRoundedRect(x, y, w, h, radius);
    graphics.lineStyle(1.4, sunk ? DANGER : HULL_EDGE, ghost ? 0.45 : 1);
    graphics.strokeRoundedRect(x, y, w, h, radius);

    graphics.fillStyle(sunk ? SUNK_DECK : HULL_DECK, ghost ? 0.3 : 1);
    if (ship.horiz) {
      graphics.fillRoundedRect(x + 5, y + h / 2 - 1.5, Math.max(4, w - 10), 3, 1.5);
    } else {
      graphics.fillRoundedRect(x + w / 2 - 1.5, y + 5, 3, Math.max(4, h - 10), 1.5);
    }
  }

  private paintMiss(graphics: Phaser.GameObjects.Graphics, rect: BoardRect, r: number, c: number): void {
    const cell = rect.size / 10;
    graphics.lineStyle(1.5, 0x94a3b8, 0.8);
    graphics.strokeCircle(rect.x + c * cell + cell / 2, rect.y + r * cell + cell / 2, Math.max(1.8, cell * 0.12));
  }

  private paintFlame(graphics: Phaser.GameObjects.Graphics, rect: BoardRect, r: number, c: number): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + cell / 2;
    const cy = rect.y + r * cell + cell / 2;
    graphics.fillStyle(0xfb923c, 0.95);
    graphics.fillCircle(cx, cy + cell * 0.06, Math.max(2.5, cell * 0.22));
    graphics.fillStyle(0xfde047, 1);
    graphics.fillCircle(cx, cy - cell * 0.04, Math.max(1.2, cell * 0.1));
  }

  private paintMine(graphics: Phaser.GameObjects.Graphics, rect: BoardRect, r: number, c: number): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + cell / 2;
    const cy = rect.y + r * cell + cell / 2;
    const radius = Math.max(2, cell * 0.16);
    graphics.lineStyle(1.2, WARNING, 0.9);
    for (let i = 0; i < 8; i += 1) {
      const angle = (i * Math.PI) / 4;
      graphics.lineBetween(
        cx + Math.cos(angle) * radius * 1.6,
        cy + Math.sin(angle) * radius * 1.6,
        cx + Math.cos(angle) * radius * 2.4,
        cy + Math.sin(angle) * radius * 2.4,
      );
    }
    graphics.fillStyle(0x1f2937, 1);
    graphics.fillCircle(cx, cy, radius);
    graphics.lineStyle(1.2, WARNING, 1);
    graphics.strokeCircle(cx, cy, radius);
  }

  private paintScan(
    graphics: Phaser.GameObjects.Graphics,
    rect: BoardRect,
    r: number,
    c: number,
    value: number,
  ): void {
    const cell = rect.size / 10;
    const cx = rect.x + c * cell + cell / 2;
    const cy = rect.y + r * cell + cell / 2;
    const radius = Math.max(2, cell * 0.2);
    if (value === 1) {
      graphics.lineStyle(1.4, WARNING, 0.9);
      graphics.beginPath();
      graphics.moveTo(cx, cy - radius);
      graphics.lineTo(cx + radius, cy);
      graphics.lineTo(cx, cy + radius);
      graphics.lineTo(cx - radius, cy);
      graphics.closePath();
      graphics.strokePath();
    } else if (value === 2) {
      graphics.lineStyle(1.4, DANGER, 0.9);
      graphics.lineBetween(cx - radius, cy - radius, cx + radius, cy + radius);
      graphics.lineBetween(cx - radius, cy + radius, cx + radius, cy - radius);
    } else {
      graphics.fillStyle(0x475569, 0.9);
      graphics.fillCircle(cx, cy, Math.max(1, cell * 0.06));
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
      for (const [r, c] of this.hint.cells) {
        graphics.lineStyle(2, WARNING, 1);
        graphics.strokeRoundedRect(rect.x + c * cell + 2, rect.y + r * cell + 2, cell - 4, cell - 4, 4);
      }
    }

    if (point) {
      if (state.phase === "setup" && kind === "you") {
        const player = state.players[session.setupSide];
        const ship = player.ships[this.selectedShip];
        if (ship && !ship.cells) {
          const horiz = this.orient === "H";
          const valid = canPlace(fleetGrid(player), point.r, point.c, ship.len, horiz);
          for (const [r, c] of cellsOf(point.r, point.c, ship.len, horiz) ?? []) {
            graphics.fillStyle(valid ? SUCCESS : DANGER, 0.22);
            graphics.fillRoundedRect(rect.x + c * cell + 2, rect.y + r * cell + 2, cell - 4, cell - 4, 4);
            graphics.lineStyle(1.2, valid ? SUCCESS : DANGER, 1);
            graphics.strokeRoundedRect(rect.x + c * cell + 2, rect.y + r * cell + 2, cell - 4, cell - 4, 4);
          }
        }
      } else if (this.aim === "mine" && kind === "you") {
        const ok = mineAllowed(state, session.viewer, point.r, point.c);
        graphics.lineStyle(1.6, ok ? SUCCESS : DANGER, 1);
        graphics.strokeRoundedRect(rect.x + point.c * cell + 2, rect.y + point.r * cell + 2, cell - 4, cell - 4, 4);
      } else if (this.aim && this.aim !== "mine" && kind === "foe") {
        for (const [r, c] of this.aimCells(this.aim, point.r, point.c)) {
          graphics.fillStyle(this.aim === "nuclear" ? DANGER : WARNING, 0.18);
          graphics.fillRoundedRect(rect.x + c * cell + 2, rect.y + r * cell + 2, cell - 4, cell - 4, 4);
          graphics.lineStyle(1.2, this.aim === "nuclear" ? DANGER : WARNING, 1);
          graphics.strokeRoundedRect(rect.x + c * cell + 2, rect.y + r * cell + 2, cell - 4, cell - 4, 4);
        }
      }
    }

    if (this.cursorOn && this.activeBoard() === kind) {
      const { r, c } = this.cursor;
      const x = rect.x + c * cell;
      const y = rect.y + r * cell;
      const tick = Math.max(3, cell * 0.28);
      graphics.lineStyle(1.8, WARNING, 1);
      for (const [dx, dy, sx, sy] of [
        [0, 0, 1, 1],
        [1, 0, -1, 1],
        [0, 1, 1, -1],
        [1, 1, -1, -1],
      ] as const) {
        const px = x + dx * cell;
        const py = y + dy * cell;
        graphics.lineBetween(px, py, px + sx * tick, py);
        graphics.lineBetween(px, py, px, py + sy * tick);
      }
    }

    this.root?.add(graphics);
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
    const y = rect.y + rect.size + 5;
    const graphics = this.add.graphics();
    let x = rect.x;
    let count = 0;
    for (const ship of player.ships) {
      for (let pip = 0; pip < ship.len; pip += 1) {
        const filled = revealHits ? pip < ship.hits : ship.sunk;
        graphics.fillStyle(ship.sunk ? DANGER : filled ? WARNING : 0x26324a, 1);
        graphics.fillRoundedRect(x, y, 6, 6, 2);
        x += 8;
        count += 1;
      }
      x += 4;
    }
    if (count === 0) return;
    this.root?.add(graphics);
  }

  /* --------------------------------- helpers -------------------------------- */

  private text(x: number, y: number, value: string, size: number, color: string): void {
    const node = this.add
      .text(x, y, value, { fontFamily: UI_FONT, fontSize: `${size}px`, color, fontStyle: "700" })
      .setOrigin(0, 0);
    this.root?.add(node);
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
    this.toastText?.setPosition(this.scale.width / 2, 78);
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
