/*
 * Phaser view for Monopoly. Rules, board generation, AI and the state machine
 * live in logic.ts; campaign progress lives in session.ts/levels.ts. This file
 * draws the 40-tile city board, tokens, dice and centre panel, and turns
 * pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
  SEAT_COLORS,
  canBuild,
  canSellHouse,
  canSellProp,
  netWorth,
  rentOf,
  type MonopolyAction,
  type MonopolyState,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import { MonopolySession, type MonopolyResult } from "./session";

const BOARD_PX = 760;
const CORNER_PX = 110;
const EDGE_PX = 60;

const COLOR = {
  bg: "#0b1120",
  panel: "#0d1322",
  tile: "#111827",
  corner: "#141d33",
  line: "#232c40",
  ink: "#dbe1ea",
  muted: "#8b93a7",
  faint: "#5b6478",
  accent: "#818cf8",
  good: "#34d399",
  bad: "#fca5a5",
  amber: "#fbbf24",
  blue: "#60a5fa",
  pot: "#fcd34d",
} as const;

const SEAT_HEX = SEAT_COLORS.map((value) => Number.parseInt(value.slice(1), 16));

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

function hexNumber(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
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

  private boardRoot: Phaser.GameObjects.Container | null = null;
  private tileGfx: Phaser.GameObjects.Graphics | null = null;
  private decorGfx: Phaser.GameObjects.Graphics | null = null;
  private diceGfx: Phaser.GameObjects.Graphics | null = null;
  private potText: Phaser.GameObjects.Text | null = null;
  private sumText: Phaser.GameObjects.Text | null = null;
  private turnText: Phaser.GameObjects.Text | null = null;
  private cityText: Phaser.GameObjects.Text | null = null;
  private cardText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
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
    this.cameras.main.setBackgroundColor(COLOR.bg);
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
    const reserve = Math.min(110, Math.max(64, height * 0.16));
    const size = Math.max(220, Math.min(width - 12, height - reserve - 12));
    const scale = size / BOARD_PX;
    this.boardRoot.setPosition((width - size) / 2, Math.max(4, (height - reserve - size) / 2)).setScale(scale);
  }

  /* ---------------------------------- board --------------------------------- */

  private mkText(
    x: number,
    y: number,
    text: string,
    size: number,
    color: string,
    originX = 0.5,
    originY = 0.5,
    wrap = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, text, {
        fontFamily: "ui-monospace, monospace",
        fontSize: `${size}px`,
        color,
        align: "center",
        ...(wrap > 0 ? { wordWrap: { width: wrap, useAdvancedWrap: true } } : {}),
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
    const s = this.session.state;
    for (let i = 0; i < BOARD_TILES; i += 1) {
      const r = geo(i);
      const tile = s.tiles[i];
      g.fillStyle(r.corner ? hexNumber(COLOR.corner) : hexNumber(COLOR.tile), 1);
      g.fillRoundedRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 4);
      g.lineStyle(1.2, hexNumber(COLOR.line), 1);
      g.strokeRoundedRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, 4);
      if (!tile) continue;
      const cx = r.x + r.w / 2;
      const cy = r.y + r.h / 2;
      const centerX = r.corner ? cx : r.s === 1 ? r.x + 47 : r.s === 3 ? r.x + 63 : cx;
      if (tile.t === "prop" && tile.g !== undefined) {
        const color = hexNumber(GROUPS[tile.g]?.c ?? "#a1887f");
        g.fillStyle(color, 0.9);
        if (r.s === 0) g.fillRect(r.x + 1, r.y + 1, r.w - 2, 14);
        else if (r.s === 2) g.fillRect(r.x + 1, r.y + r.h - 15, r.w - 2, 14);
        else if (r.s === 1) g.fillRect(r.x + r.w - 15, r.y + 1, 14, r.h - 2);
        else g.fillRect(r.x + 1, r.y + 1, 14, r.h - 2);
      }
      if (r.corner) {
        this.drawCorner(i, cx, cy);
        continue;
      }
      const vertical = r.s === 0 || r.s === 2;
      const words = (tile.name ?? "").split(" ");
      if (tile.t === "prop") {
        const nameSize = vertical ? 9 : 9.5;
        if (vertical && words.length > 1) {
          this.mkText(centerX, r.s === 0 ? r.y + 54 : r.y + 40, words[0] ?? "", nameSize, COLOR.ink);
          this.mkText(centerX, r.s === 0 ? r.y + 66 : r.y + 52, words.slice(1).join(" "), nameSize, COLOR.ink);
        } else {
          this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 60 : r.y + 46) : cy - 5, tile.name ?? "", nameSize, COLOR.ink);
        }
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 94 : r.y + 78) : cy + 12, money(tile.price ?? 0), 8, COLOR.muted);
      } else if (tile.t === "rail" || tile.t === "util") {
        const icon = tile.t === "rail" ? "\u2261" : /Water/.test(tile.name ?? "") ? "\u2248" : "\u26a1";
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 40 : r.y + 28) : cy - 18, icon, 17, tile.t === "rail" ? "#9fb4d9" : "#fde047");
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 64 : r.y + 50) : cy + 2, tile.name ?? "", 8, COLOR.ink);
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 82 : r.y + 64) : cy + 16, money(tile.price ?? 0), 8, COLOR.muted);
      } else if (tile.t === "chance") {
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 36 : r.y + 24) : cy - 16, "?", 24, COLOR.amber);
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 66 : r.y + 48) : cy + 6, "CHANCE", 8, COLOR.muted);
      } else if (tile.t === "chest") {
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 38 : r.y + 26) : cy - 16, "\u25a3", 20, COLOR.blue);
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 66 : r.y + 48) : cy + 6, "CHEST", 8, COLOR.muted);
      } else if (tile.t === "tax") {
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 36 : r.y + 24) : cy - 16, "$", 18, COLOR.bad);
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 60 : r.y + 44) : cy + 2, tile.name ?? "", 8, COLOR.ink);
        this.mkText(centerX, vertical ? (r.s === 0 ? r.y + 80 : r.y + 60) : cy + 16, `pay ${money(tile.amt ?? 0)}`, 8, COLOR.muted);
      }
    }
  }

  private drawCorner(i: number, cx: number, cy: number): void {
    if (i === 0) {
      this.mkText(cx, cy - 6, "GO", 26, COLOR.good);
      this.mkText(cx, cy + 16, "collect $200", 8, COLOR.muted);
    } else if (i === JAIL_TILE) {
      this.mkText(cx, cy - 16, "JAIL", 15, COLOR.bad);
      this.mkText(cx, cy + 2, "just visiting", 8, COLOR.muted);
      this.mkText(cx, cy + 22, "roll doubles / $50", 7.5, COLOR.faint);
    } else if (i === FREE_PARKING_TILE) {
      this.mkText(cx, cy - 16, "FREE", 14, "#93c5fd");
      this.mkText(cx, cy + 1, "PARKING", 14, "#93c5fd");
      this.mkText(cx, cy + 20, "wins the pot", 8, COLOR.muted);
    } else if (i === GO_TO_JAIL_TILE) {
      this.mkText(cx, cy - 14, "GO TO", 11, COLOR.bad);
      this.mkText(cx, cy + 5, "JAIL", 17, COLOR.bad);
      this.mkText(cx, cy + 26, "no GO salary", 7.5, COLOR.faint);
    }
  }

  private drawCenter(): void {
    const g = this.add.graphics();
    this.boardRoot?.add(g);
    g.fillStyle(hexNumber(COLOR.panel), 1);
    g.fillRoundedRect(116, 116, 528, 528, 18);
    g.lineStyle(1.2, hexNumber(COLOR.line), 1);
    g.strokeRoundedRect(116, 116, 528, 528, 18);

    this.mkText(380, 206, "MONOPOLY", 32, "#ffffff");
    this.mkText(380, 230, "RANDOM CITY EDITION", 10, COLOR.muted);
    this.potText = this.mkText(380, 268, "", 15, COLOR.pot);

    const zone = this.add.rectangle(380, 380, 520, 520, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => this.onCenterClick());
    this.boardRoot?.add(zone);

    this.diceGfx = this.add.graphics();
    this.boardRoot?.add(this.diceGfx);
    this.sumText = this.mkText(380, 416, "", 12, COLOR.muted);
    this.turnText = this.mkText(380, 452, "", 16, "#c3cde2");
    this.cityText = this.mkText(380, 478, "", 10, COLOR.faint);
    this.cardText = this.mkText(380, 570, "", 12, "#c3cde2", 0.5, 0.5, 470);
    this.toastText = this.mkText(380, 640, "", 11, COLOR.amber);
    this.toastText.setAlpha(0);
  }

  private makeToken(seat: number): Phaser.GameObjects.Container {
    const color = SEAT_HEX[seat] ?? 0x818cf8;
    const circle = this.add.circle(0, 0, 10, color).setStrokeStyle(2.5, 0x0b0f17);
    const name = this.session.state.names[seat] ?? "?";
    const label = this.add
      .text(0, 0.5, name.trim().charAt(0).toUpperCase() || "?", {
        fontFamily: "ui-monospace, monospace",
        fontSize: "10px",
        fontStyle: "bold",
        color: "#101828",
      })
      .setOrigin(0.5);
    const token = this.add.container(0, 0, [circle, label]).setDepth(20);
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
        g.fillStyle(SEAT_HEX[t.owner] ?? 0x818cf8, 1);
        if (r.s === 0) g.fillRoundedRect(r.x + 2, r.y + r.h - 5, r.w - 4, 3, 1.5);
        else if (r.s === 2) g.fillRoundedRect(r.x + 2, r.y + 2, r.w - 4, 3, 1.5);
        else if (r.s === 1) g.fillRoundedRect(r.x + 2, r.y + 2, 3, r.h - 4, 1.5);
        else g.fillRoundedRect(r.x + r.w - 5, r.y + 2, 3, r.h - 4, 1.5);
      }
      if (t.t === "prop" && t.level > 0) {
        const hotel = t.level === 5;
        const count = hotel ? 1 : t.level;
        for (let k = 0; k < count; k += 1) {
          const ratio = (k + 0.5) / count;
          let x: number;
          let y: number;
          if (r.s === 0) {
            x = r.x + ratio * r.w;
            y = r.y + 8;
          } else if (r.s === 2) {
            x = r.x + ratio * r.w;
            y = r.y + r.h - 8;
          } else if (r.s === 1) {
            x = r.x + r.w - 8;
            y = r.y + ratio * r.h;
          } else {
            x = r.x + 8;
            y = r.y + ratio * r.h;
          }
          g.fillStyle(hotel ? 0xf87171 : 0x4ade80, 1);
          g.fillRect(x - (hotel ? 4 : 2.5), y - (hotel ? 3.5 : 2.5), hotel ? 8 : 5, hotel ? 7 : 5);
        }
      }
    });
    if (this.selected !== null) {
      const r = geo(this.selected);
      g.lineStyle(2.5, hexNumber(COLOR.accent), 1);
      g.strokeRoundedRect(r.x + 2, r.y + 2, r.w - 4, r.h - 4, 5);
    }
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
    this.drawDie(g, 330, 352, a);
    this.drawDie(g, 430, 352, b);
  }

  private drawDie(g: Phaser.GameObjects.Graphics, cx: number, cy: number, value: number): void {
    g.fillStyle(0xf1f5f9, 1);
    g.fillRoundedRect(cx - 28, cy - 28, 56, 56, 10);
    g.lineStyle(2, 0x64748b, 1);
    g.strokeRoundedRect(cx - 28, cy - 28, 56, 56, 10);
    for (const [px, py] of PIPS[value] ?? PIPS[1] ?? []) {
      g.fillStyle(0x1e293b, 1);
      g.fillCircle(cx + px * 11.5, cy + py * 11.5, 5.4);
    }
  }

  private syncCenter(): void {
    const s = this.session.state;
    this.potText?.setText(s.pot > 0 ? `FREE PARKING POT ${money(s.pot)}` : "FREE PARKING POT EMPTY");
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
    let color = "#c3cde2";
    if (s.phase === "card" && s.card) {
      const def = (s.card.deck === "C" ? CHANCE : CHEST)[s.card.i];
      text = `${s.card.deck === "C" ? "CHANCE" : "COMMUNITY CHEST"}: ${def?.txt ?? ""}`;
      color = s.card.deck === "C" ? COLOR.amber : COLOR.blue;
    } else if (s.phase === "buy" && s.pending !== null) {
      const t = s.tiles[s.pending];
      text = `Buy ${t?.name ?? "this deed"} for ${money(t?.price ?? 0)}? Tap the tile or use Buy / Pass.`;
    } else if (s.phase === "over") {
      text = `${s.winner !== null ? `${s.names[s.winner] ?? "Player"} wins` : "Game over"} \u2014 ${s.reason}`;
      color = s.campaignResult === "win" ? COLOR.good : COLOR.bad;
    } else if (s.turn === this.session.humanSeat && s.phase === "roll" && (s.players[this.session.humanSeat]?.jail ?? 0) > 0) {
      const p = s.players[this.session.humanSeat];
      text = `In Jail (${p?.jail ?? 0} tries) \u2014 roll doubles, or tap here to pay $50 / use a card.`;
      color = COLOR.amber;
    } else {
      text = s.log[0]?.t ?? "";
      color = COLOR.muted;
    }
    this.cardText?.setText(text).setColor(color);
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
        .text(r.x + r.w / 2, r.y + r.h / 2, `${effect.delta >= 0 ? "+" : "-"}${money(Math.abs(effect.delta))}`, {
          fontFamily: "ui-monospace, monospace",
          fontSize: "14px",
          fontStyle: "bold",
          color: effect.delta >= 0 ? COLOR.good : COLOR.bad,
        })
        .setOrigin(0.5);
      this.boardRoot.add(label);
      this.tweens.add({
        targets: label,
        y: label.y - 42,
        alpha: 0,
        duration: 1000,
        ease: "Cubic.easeOut",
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
    const body = h(
      "div",
      {},
      h("p", { text: `Owner: ${owner}${t.level > 0 ? ` \u00b7 ${t.level === 5 ? "hotel" : `${t.level} house(s)`}` : ""}` }),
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
