/*
 * Phaser view for Blackjack. Rules, dealer AI and the table engine live in
 * logic.ts; campaign/progress in levels.ts/session.ts. This file draws the
 * felt, cards and chips in the shared pixel kit and turns pointer, keyboard
 * and touch-pad input into table actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CHIPS,
  MIN_BET,
  SUIT_CHARS,
  handValue,
  rankText,
  type BlackjackState,
  type Card,
} from "./logic";
import { BlackjackSession, type BlackjackLevelResult } from "./session";
import { CAMPAIGN_LEVELS } from "./levels";

const C = cartridge("blackjack");

/* Table room, felt, rail and chrome, all in discrete VGA steps. */
const WALL = MIX.deepTeal;
const WALL_DEEP = MIX.night;
const FELT = VGA.green;
const FELT_DEEP = MIX.deepGreen;
const RAIL = MIX.brown;
const RAIL_LIGHT = MIX.brownLight;
const RAIL_DARK = MIX.deepMaroon;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const CARD_RED = VGA.red;
const CARD_BLACK = VGA.black;
const CARD_BACK = VGA.navy;
const CARD_BACK_EDGE = VGA.blue;
const GOLD = C.reward;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  red: hex(VGA.red),
  maroon: hex(VGA.maroon),
  lime: hex(VGA.lime),
  cyan: hex(VGA.cyan),
  green: hex(VGA.green),
  deepGreen: hex(MIX.deepGreen),
  olive: hex(MIX.deepOlive),
  silver: hex(MIX.silverLight),
  gold: hex(GOLD),
} as const;

/* 7x7 suit pips, stamped instead of typed so they stay chunky at any size. */
const SUIT_PIPS: ReadonlyArray<readonly string[]> = [
  // Spade.
  ["...o...", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "...o...", "..ooo.."],
  // Heart.
  [".oo.oo.", "ooooooo", "ooooooo", ".ooooo.", "..ooo..", "...o..."],
  // Diamond.
  ["...o...", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "..ooo..", "...o..."],
  // Club.
  ["..ooo..", "..ooo..", ".ooooo.", "ooooooo", ".ooooo.", "...o...", "..ooo.."],
];

const RESULT_DELAY = 450;

/** Clamp arbitrary layout sizes onto the tested pixel-font steps. */
function snapTextSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  return 32;
}

/** Trim a line to the well it has to live in; "..." keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

/** Casino chip colours per denomination, kept inside the VGA set. */
function chipColor(value: number): number {
  if (value >= 100) return VGA.black;
  if (value >= 50) return VGA.red;
  if (value >= 25) return VGA.green;
  return VGA.blue;
}

function chipDark(value: number): number {
  if (value >= 100) return MIX.deepGray;
  if (value >= 50) return MIX.deepMaroon;
  if (value >= 25) return MIX.deepGreen;
  return VGA.navy;
}

export interface BlackjackSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  tableTop: number;
  tableBottom: number;
  dealerTop: number;
  dealerCards: number;
  middleTop: number;
  playerTop: number;
  playerCards: number;
  controlsTop: number;
}

interface ButtonOptions {
  enabled?: boolean;
  variant?: "primary" | "danger" | "accent" | "ghost";
  size?: number;
}

export class BlackjackScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BlackjackSceneHooks;
  private readonly session: BlackjackSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private tableLayer: Phaser.GameObjects.Container | null = null;
  private dealerLayer: Phaser.GameObjects.Container | null = null;
  private playerLayer: Phaser.GameObjects.Container | null = null;
  private controlsLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private ready = false;
  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BlackjackSceneHooks) {
    super("blackjack");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BlackjackSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
      },
      {
        later: (ms, fn) => this.later(ms, fn),
        clearTimers: () => this.clearTimers(),
      },
    );
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "blackjack-wall", WALL_DEEP, WALL, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
    this.tableLayer = this.add.container(0, 0).setDepth(1);
    this.dealerLayer = this.add.container(0, 0).setDepth(2);
    this.playerLayer = this.add.container(0, 0).setDepth(3);
    this.controlsLayer = this.add.container(0, 0).setDepth(4);
    this.toastText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(VGA.black),
        padding: { left: 12, right: 12, top: 6, bottom: 6 },
        align: "center",
      })
      .setOrigin(0.5)
      .setDepth(20)
      .setVisible(false);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.clearTimers();
      this.cancelResult();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.input.keyboard?.removeAllListeners();
    });

    this.ready = true;
    this.session.begin();
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.shell.consumePress(0, "deal")) this.primary();
    if (this.shell.consumePress(0, "hit")) this.hit();
    if (this.shell.consumePress(0, "stand")) this.stand();
    if (this.shell.consumePress(0, "double")) this.double();
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.restart();
    this.refresh();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.clearTimers();
    this.session.newGame();
    this.refresh();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.next();
    this.refresh();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelResult();
    this.clearTimers();
    this.session.cheatGoTo(Math.max(1, Math.floor(index)));
    this.refresh();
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

  /* ------------------------------- cheat bridge ---------------------------- */

  get xrayEnabled(): boolean {
    return this.session.cheats.xray;
  }

  get peekEnabled(): boolean {
    return this.session.cheats.peek;
  }

  get rigArmed(): boolean {
    return this.session.cheats.rig;
  }

  toggleXrayCheat(): boolean {
    const on = !this.session.cheats.xray;
    this.session.setCheat("xray", on);
    return on;
  }

  togglePeekCheat(): boolean {
    const on = !this.session.cheats.peek;
    this.session.setCheat("peek", on);
    return on;
  }

  armRigCheat(): void {
    if (this.session.state?.phase !== "bet") {
      this.toast("Rig only works while placing a bet.");
      return;
    }
    this.session.setCheat("rig", true);
    this.toast("Next deal will be a blackjack.");
  }

  addMoneyCheat(): void {
    this.session.addMoney();
  }

  /* -------------------------------- helpers ------------------------------- */

  private later(ms: number, fn: () => void): void {
    const timer = this.time.delayedCall(ms, () => {
      this.timers.delete(timer);
      if (this.isFrozen()) {
        this.later(120, fn);
        return;
      }
      fn();
    });
    this.timers.add(timer);
  }

  private clearTimers(): void {
    for (const timer of this.timers) timer.remove(false);
    this.timers.clear();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private refresh(): void {
    if (!this.ready) return;
    this.render();
    this.updateHud();
  }

  private toast(message: string): void {
    const text = this.toastText;
    if (!text) return;
    this.toastTimer?.remove(false);
    text.setText(message).setVisible(true).setAlpha(1);
    text.setPosition(Math.round(this.scale.width / 2), Math.round(this.metrics().middleTop - 70));
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      text.setVisible(false);
    });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-ONE", () => this.chip(CHIPS[0]));
    keyboard?.on("keydown-TWO", () => this.chip(CHIPS[1]));
    keyboard?.on("keydown-THREE", () => this.chip(CHIPS[2]));
    keyboard?.on("keydown-FOUR", () => this.chip(CHIPS[3]));
    keyboard?.on("keydown-X", () => this.clearBet());
    keyboard?.on("keydown-B", () => this.rebet());
    keyboard?.on("keydown-SPACE", (event: KeyboardEvent) => {
      event.preventDefault();
      this.primary();
    });
    keyboard?.on("keydown-ENTER", () => this.primary());
    keyboard?.on("keydown-S", () => this.stand());
    keyboard?.on("keydown-D", () => this.double());
    keyboard?.on("keydown-I", () => this.showHint());
    keyboard?.on("keydown-H", () => this.toggleHelp());
    keyboard?.on("keydown-C", () => this.toggleCheats());
    keyboard?.on("keydown-R", () => {
      if (!this.isFrozen()) this.restartLevel();
    });
    keyboard?.on("keydown-N", () => {
      if (this.isFrozen()) return;
      const state = this.session.state;
      if (state?.phase === "over" && state.levelCleared) this.nextLevel();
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

  /** Space/Enter: deal, hit or continue, depending on the phase. */
  private primary(): void {
    if (this.isFrozen()) return;
    const state = this.session.state;
    if (!state) return;
    if (state.phase === "bet") this.session.deal();
    else if (state.phase === "player") this.session.hit();
    else if (state.phase === "over") {
      if (state.levelCleared) this.nextLevel();
      else this.restartLevel();
    }
  }

  private chip(value: number): void {
    if (this.isFrozen()) return;
    this.session.placeChip(value);
  }

  private clearBet(): void {
    if (this.isFrozen()) return;
    this.session.clearBet();
  }

  private rebet(): void {
    if (this.isFrozen()) return;
    this.session.rebet();
  }

  private hit(): void {
    if (this.isFrozen()) return;
    this.session.hit();
  }

  private stand(): void {
    if (this.isFrozen()) return;
    this.session.stand();
  }

  private double(): void {
    if (this.isFrozen()) return;
    this.session.double();
  }

  private showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    this.toast(hint ? hint.text : "No decision to hint right now.");
  }

  /* -------------------------------- metrics ------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));
    const margin = 10;
    const controlsHeight = 128 * unit;
    const controlsTop = height - controlsHeight;
    const tableTop = margin;
    const tableBottom = controlsTop - 6;
    const dealerTop = tableTop + Math.round(18 * unit);
    const dealerCards = dealerTop + 24;
    const playerCardHeight = Math.round(54 * unit * 1.4);
    const playerTop = tableBottom - (playerCardHeight + 50);
    const playerCards = playerTop + 24;
    const dealerCardHeight = Math.round(52 * unit * 1.4);
    return {
      width,
      height,
      unit,
      margin,
      tableTop,
      tableBottom,
      dealerTop,
      dealerCards,
      middleTop: Math.round((dealerCards + dealerCardHeight + playerTop) / 2),
      playerTop,
      playerCards,
      controlsTop,
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    const state = this.session.state;
    if (!state || !this.ready) return;
    this.wall?.setSize(this.scale.width, this.scale.height);
    for (const layer of [this.tableLayer, this.dealerLayer, this.playerLayer, this.controlsLayer]) {
      layer?.removeAll(true);
    }
    const metrics = this.metrics();
    this.renderTable(state, metrics);
    this.renderDealer(state, metrics);
    this.renderPlayer(state, metrics);
    this.renderControls(state, metrics);
  }

  /** One text factory so every label snaps to the tested pixel-font steps. */
  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
    family: "ui" | "display" = "ui",
  ): Phaser.GameObjects.Text {
    const label = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(snapTextSize(size), color, { family }))
      .setOrigin(originX, originY);
    layer.add(label);
    return label;
  }

  /* --------------------------------- cards -------------------------------- */

  private card(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    card: Card | null,
    faceUp: boolean,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const w = Math.max(12, Math.round(width));
    const h = Math.max(18, Math.round(height));
    const px = Math.round(x);
    const py = Math.round(y);
    const notch = Math.max(1, Math.min(3, Math.floor(w / 10)));
    const border = Math.max(1, Math.min(3, Math.floor(w / 18)));

    // Notched-corner card silhouette instead of a rounded rect.
    const shape = (color: number, inset: number): void => {
      const left = px + inset;
      const top = py + inset;
      const sw = w - inset * 2;
      const sh = h - inset * 2;
      if (sw <= 2 || sh <= 2) return;
      const n = Math.min(notch, Math.floor(Math.min(sw, sh) / 2));
      pixelRect(g, left + n, top, sw - n * 2, n, color);
      pixelRect(g, left, top + n, sw, sh - n * 2, color);
      pixelRect(g, left + n, top + sh - n, sw - n * 2, n, color);
    };

    shape(INK, 0);

    if (!faceUp || !card) {
      shape(CARD_BACK, border);
      if (w >= 24 && h >= 30) {
        const inset = border + 3;
        const innerW = w - inset * 2;
        const innerH = h - inset * 2;
        if (innerW > 4 && innerH > 4) {
          pixelRect(g, px + inset, py + inset, innerW, 1, CARD_BACK_EDGE);
          pixelRect(g, px + inset, py + inset + innerH - 1, innerW, 1, CARD_BACK_EDGE);
          pixelRect(g, px + inset, py + inset, 1, innerH, CARD_BACK_EDGE);
          pixelRect(g, px + inset + innerW - 1, py + inset, 1, innerH, CARD_BACK_EDGE);
          for (let yy = py + inset + 3; yy < py + h - inset - 2; yy += 5) {
            const phase = Math.floor((yy - py) / 5) % 2 === 0 ? 0 : 3;
            for (let xx = px + inset + 3 + phase; xx < px + w - inset - 2; xx += 6) {
              pixelRect(g, xx, yy, 2, 2, CARD_BACK_EDGE);
            }
          }
        }
      }
      stampSprite(g, SUIT_PIPS[2] ?? [], { o: VGA.white }, px + w / 2, py + h / 2, w >= 40 ? 2 : 1);
      return;
    }

    shape(PAPER, border);

    const red = card.s === 1 || card.s === 2;
    const color = red ? CARD_RED : CARD_BLACK;
    const rankSize: PixelTextSize = w >= 48 ? 16 : 12;
    const rank = this.add
      .text(px + border + 2, py + border, rankText(card.r), pixelTextStyle(rankSize, hex(color), { bold: true }))
      .setOrigin(0, 0);
    layer.add(rank);

    if (h >= 30) {
      stampSprite(
        g,
        SUIT_PIPS[card.s] ?? [],
        { o: color },
        px + border + Math.round(rankSize / 2) + 1,
        py + border + rankSize + 10,
        w >= 48 ? 2 : 1,
      );
    }
    if (w >= 44 && h >= 52) {
      stampSprite(
        g,
        SUIT_PIPS[card.s] ?? [],
        { o: color },
        px + w / 2,
        py + h - Math.round(h * 0.22),
        Math.max(2, Math.floor(w / 18)),
      );
    }
  }

  private emptyHand(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    cardWidth: number,
    cardHeight: number,
    available: number,
  ): void {
    const gap = 6;
    const totalW = cardWidth * 2 + gap;
    const left = Math.round(x + (available - totalW) / 2);
    const g = this.add.graphics();
    layer.add(g);
    for (let index = 0; index < 2; index += 1) {
      const px = left + index * (cardWidth + gap);
      bevelRect(g, px, y, cardWidth, cardHeight, {
        raised: false,
        fill: FELT_DEEP,
        light: INK,
        dark: FELT,
        thickness: 2,
      });
      stampSprite(g, SUIT_PIPS[0] ?? [], { o: FELT }, px + cardWidth / 2, y + cardHeight / 2, 1);
    }
  }

  private hand(
    layer: Phaser.GameObjects.Container,
    cards: readonly Card[],
    x: number,
    y: number,
    available: number,
    cardWidth: number,
    cardHeight: number,
    hideIndex: number,
    revealHidden: boolean,
  ): void {
    const top = Math.round(y);
    if (cards.length === 0) {
      this.emptyHand(layer, x, top, cardWidth, cardHeight, available);
      return;
    }
    const gap = 6;
    const step =
      cards.length > 1
        ? Math.min(cardWidth + gap, Math.max(cardWidth * 0.35, (available - cardWidth) / (cards.length - 1)))
        : 0;
    const totalW = cardWidth + step * (cards.length - 1);
    const left = Math.round(x + (available - totalW) / 2);
    cards.forEach((card, index) => {
      const faceUp = index !== hideIndex || revealHidden;
      this.card(layer, left + index * step, top, cardWidth, cardHeight, card, faceUp);
    });
  }

  private totalText(cards: readonly Card[], hideSecond: boolean): string {
    if (cards.length === 0) return "-";
    if (hideSecond && cards.length > 1) {
      const first = cards[0];
      return first ? `${handValue([first]).total} + ?` : "?";
    }
    const value = handValue(cards);
    if (value.total > 21) return `BUST ${value.total}`;
    if (value.soft) return `${value.total - 10}/${value.total}`;
    return String(value.total);
  }

  private totalColor(cards: readonly Card[]): string {
    if (cards.length === 0) return TEXT.black;
    if (handValue(cards).total > 21) return TEXT.maroon;
    if (cards.length === 2 && handValue(cards).total === 21) return TEXT.navy;
    return TEXT.black;
  }

  /* --------------------------------- table -------------------------------- */

  private renderTable(state: BlackjackState, m: Metrics): void {
    const layer = this.tableLayer;
    if (!layer) return;
    const x = Math.round(m.margin);
    const y = Math.round(m.tableTop);
    const width = Math.round(m.width - m.margin * 2);
    const height = Math.round(m.tableBottom - m.tableTop);
    const u = m.unit;

    /* Rail: raised brown bevel, then a sunken groove that seats the felt. */
    const frame = this.add.graphics();
    layer.add(frame);
    const rail = Math.max(3, Math.round(4 * u));
    hardShadow(frame, x, y, width, height, 3);
    bevelRect(frame, x, y, width, height, { fill: RAIL, light: RAIL_LIGHT, dark: RAIL_DARK, thickness: rail });
    bevelRect(frame, x + rail + 2, y + rail + 2, width - (rail + 2) * 2, height - (rail + 2) * 2, {
      raised: false,
      fill: RAIL_DARK,
      light: RAIL_LIGHT,
      dark: INK,
      thickness: 2,
    });
    const feltX = x + rail + 6;
    const feltY = y + rail + 6;
    const feltW = width - (rail + 6) * 2;
    const feltH = height - (rail + 6) * 2;
    bevelRect(frame, feltX, feltY, feltW, feltH, {
      raised: false,
      fill: FELT_DEEP,
      light: INK,
      dark: RAIL_LIGHT,
      thickness: 2,
    });
    for (const [rx, ry] of [
      [x + rail - 2, y + rail - 2],
      [x + width - rail - 4, y + rail - 2],
      [x + rail - 2, y + height - rail - 4],
      [x + width - rail - 4, y + height - rail - 4],
    ] as const) {
      bevelRect(frame, rx, ry, 6, 6, { fill: RAIL_LIGHT, light: VGA.white, dark: RAIL_DARK, thickness: 1 });
    }

    /* Felt: one cached dither tile stretched across the well. */
    const felt = this.add
      .tileSprite(
        feltX + 2,
        feltY + 2,
        feltW - 4,
        feltH - 4,
        patternTexture(this, "blackjack-felt", FELT, FELT_DEEP, DITHER.check25, 2),
      )
      .setOrigin(0);
    layer.add(felt);

    const g = this.add.graphics();
    layer.add(g);
    const cx = Math.round(m.width / 2);

    /* Printed markings: title plaque, betting circle and the table arc. */
    const betY = m.middleTop + Math.round(10 * u);
    const betRx = Math.round(30 * u);
    const betRy = Math.round(14 * u);
    const arcCy = betY + Math.round(14 * u);
    const arcRx = Math.round(Math.min(feltW * 0.35, 260));
    const band = Math.max(24, m.playerTop - m.dealerCards);
    const arcRy = Math.max(10, Math.min(Math.round(16 * u), Math.round(band * 0.12)));

    let prev: readonly [number, number] | null = null;
    for (let i = 0; i <= 20; i += 1) {
      const angle = (Math.PI * i) / 20;
      const point: readonly [number, number] = [
        Math.round(cx + Math.cos(angle) * arcRx),
        Math.round(arcCy + Math.sin(angle) * arcRy),
      ];
      if (prev) pixelLine(g, prev[0], prev[1], point[0], point[1], RAIL_LIGHT, Math.max(1, Math.round(2 * u)));
      prev = point;
    }

    pixelEllipseOutline(g, cx, betY, betRx, betRy, RAIL_LIGHT, 2);
    const shownBet = state.phase === "bet" ? state.player.bet : state.player.stake;
    if (shownBet > 0) {
      this.chipPile(layer, cx, betY, Math.max(6, Math.round(8 * u)), shownBet);
    } else {
      this.text(layer, cx, betY - 7, "BET", 12, TEXT.gold, 0.5, 0);
    }

    /* Title plaque doubles as the result board once a hand settles. */
    const result = state.player.result;
    const plaqueW = Math.round(Math.min(feltW - 48, result ? 340 : 232));
    const plaqueH = 26;
    const plaqueX = Math.round(cx - plaqueW / 2);
    const plaqueY = Math.max(
      m.dealerCards + Math.round(52 * u * 1.4) + 6,
      Math.round(m.middleTop - 46 * u),
    );
    hardShadow(g, plaqueX, plaqueY, plaqueW, plaqueH, 2);
    bevelRect(g, plaqueX, plaqueY, plaqueW, plaqueH, {
      fill: VGA.navy,
      light: VGA.blue,
      dark: MIX.deepNavy,
      thickness: 2,
    });
    if (result) {
      wellRect(g, plaqueX + 4, plaqueY + 4, plaqueW - 8, plaqueH - 8, PAPER, {
        thickness: 1,
        light: PAPER,
        dark: CHROME_DARK,
      });
      const color = result.kind === "win" ? TEXT.deepGreen : result.kind === "lose" ? TEXT.maroon : TEXT.olive;
      this.text(
        layer,
        cx,
        plaqueY + 8,
        fitText(result.text, Math.floor((plaqueW - 24) / 7)),
        12,
        color,
        0.5,
        0,
      );
    } else {
      stampSprite(g, SUIT_PIPS[0] ?? [], { o: VGA.white }, plaqueX + 14, plaqueY + 13, 1);
      stampSprite(g, SUIT_PIPS[1] ?? [], { o: VGA.red }, plaqueX + plaqueW - 14, plaqueY + 13, 1);
      this.text(layer, cx, plaqueY + 1, "BLACKJACK", 24, TEXT.white, 0.5, 0, "display");
    }

    if (arcCy + arcRy + 22 < m.playerTop) {
      this.text(
        layer,
        cx,
        arcCy + arcRy + 8,
        "PAYS 3:2 \u00b7 DEALER STANDS ON ALL 17s",
        12,
        TEXT.gold,
        0.5,
        0,
      );
    }
  }

  /* --------------------------------- dealer -------------------------------- */

  private renderDealer(state: BlackjackState, m: Metrics): void {
    const layer = this.dealerLayer;
    if (!layer) return;
    const dealer = state.dealer;
    const hideHole = !dealer.revealed && !state.cheats.xray;
    const cardWidth = Math.round(52 * m.unit);
    const cardHeight = Math.round(cardWidth * 1.4);
    const cardsWidth = Math.min(Math.round(m.width - m.margin * 4), Math.round(420 * m.unit));
    const startX = Math.round((m.width - cardsWidth) / 2);

    this.handPlate(
      layer,
      Math.round(m.width / 2),
      m.dealerTop,
      "DEALER",
      this.totalText(dealer.cards, hideHole),
      this.totalColor(dealer.cards),
      state.cheats.xray && !dealer.revealed ? "XRAY" : "",
    );
    this.hand(layer, dealer.cards, startX, m.dealerCards, cardsWidth, cardWidth, cardHeight, 1, !hideHole);
  }

  /* --------------------------------- player -------------------------------- */

  private renderPlayer(state: BlackjackState, m: Metrics): void {
    const layer = this.playerLayer;
    if (!layer) return;
    const player = state.player;
    const cardWidth = Math.round(54 * m.unit);
    const cardHeight = Math.round(cardWidth * 1.4);
    const cardsWidth = Math.min(Math.round(m.width - m.margin * 4), Math.round(360 * m.unit));
    const startX = Math.round((m.width - cardsWidth) / 2);

    const tags: string[] = [];
    if (player.doubled) tags.push("2X");
    if (state.phase === "bet" && player.ready) tags.push("READY");
    if (player.out) tags.push("OUT");
    this.handPlate(
      layer,
      Math.round(m.width / 2),
      m.playerTop,
      "YOU",
      this.totalText(player.cards, false),
      this.totalColor(player.cards),
      tags.join(" "),
    );
    this.hand(layer, player.cards, startX, m.playerCards, cardsWidth, cardWidth, cardHeight, -1, true);

    /* Stats strip: bank, bet and record in sunken wells on the felt. */
    const stripX = Math.round(m.margin + 10);
    const stripW = Math.round(m.width - (m.margin + 10) * 2);
    const stripY = Math.round(m.tableBottom - 22);
    const gap = 4;
    const wellW = Math.floor((stripW - gap * 2) / 3);
    const shownBet = state.phase === "bet" ? player.bet : player.stake;
    this.statWell(layer, stripX, stripY, wellW, "BANK", `$${player.bank}`, TEXT.black);
    this.statWell(
      layer,
      stripX + wellW + gap,
      stripY,
      wellW,
      "BET",
      `$${shownBet}`,
      shownBet > 0 ? TEXT.maroon : TEXT.muted,
    );
    this.statWell(layer, stripX + (wellW + gap) * 2, stripY, wellW, "RECORD", `${player.wins}W ${player.losses}L`, TEXT.black);
  }

  /** Navy nameplate plus a white value well, centred over a hand. */
  private handPlate(
    layer: Phaser.GameObjects.Container,
    cx: number,
    y: number,
    title: string,
    value: string,
    valueColor: string,
    tag: string,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const titleText = tag ? `${title} ${tag}` : title;
    const titleW = titleText.length * 7 + 14;
    const valueW = Math.max(30, value.length * 7 + 14);
    const gap = 4;
    const totalW = titleW + gap + valueW;
    const px = Math.round(cx - totalW / 2);
    const py = Math.round(y);

    bevelRect(g, px, py, titleW, 18, { fill: VGA.navy, light: VGA.blue, dark: MIX.deepNavy, thickness: 1 });
    this.text(layer, px + titleW / 2, py + 3, titleText, 12, TEXT.white, 0.5, 0);
    wellRect(g, px + titleW + gap, py, valueW, 18, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
    this.text(layer, px + titleW + gap + valueW / 2, py + 3, value, 12, valueColor, 0.5, 0);
  }

  private statWell(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    label: string,
    value: string,
    color: string,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    wellRect(g, x, y, width, 18, PAPER, { thickness: 1, light: PAPER, dark: CHROME_DARK });
    this.text(layer, x + 4, y + 2, label, 12, TEXT.navy);
    this.text(layer, x + width - 4, y + 2, value, 12, color, 1, 0);
  }

  /* -------------------------------- controls ------------------------------- */

  private renderControls(state: BlackjackState, m: Metrics): void {
    const layer = this.controlsLayer;
    if (!layer) return;
    const unit = m.unit;
    const x = Math.round(m.margin + 6 * unit);
    const width = Math.round(m.width - x * 2);
    const y = Math.round(m.controlsTop + 4 * unit);

    const peek = state.cheats.peek ? state.shoe[state.shoe.length - 1] : undefined;
    const info =
      `SHOE ${state.shoe.length}  R ${state.roundsDealt}/${state.maxRounds}` +
      (peek ? `  NEXT ${rankText(peek.r)}${SUIT_CHARS[peek.s] ?? "?"}` : "") +
      (state.cheats.rig ? "  RIG" : "");
    this.messageWell(layer, x, y, width, state.msg || this.phaseMessage(state), info);

    if (state.phase === "bet") {
      this.renderBetControls(state, m, layer, x, y, width);
      return;
    }
    if (state.phase === "player" && state.turn === 0 && !state.player.done) {
      this.renderPlayControls(m, layer, x, y, width);
      return;
    }

    const message =
      state.phase === "dealer"
        ? "Dealer plays..."
        : state.phase === "settle"
          ? "Next hand..."
          : state.phase === "over"
            ? state.levelCleared
              ? "Level cleared - continue from the result dialog."
              : "Target missed - retry from the result dialog."
            : "Waiting...";
    this.text(layer, Math.round(m.width / 2), Math.round(y + 42 * unit), message, 12, TEXT.silver, 0.5, 0.5);
  }

  private phaseMessage(state: BlackjackState): string {
    if (state.phase === "bet") return "Place your bet.";
    if (state.phase === "player") return "Hit, stand or double.";
    if (state.phase === "dealer") return "Dealer plays...";
    if (state.phase === "settle") return "Settling the hand...";
    return "Level over.";
  }

  private messageWell(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    message: string,
    info: string,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    wellRect(g, x, y, width, 18, MIX.night, { thickness: 2, light: MIX.inkMuted, dark: INK });
    const infoW = info ? Math.min(Math.round(width * 0.55), info.length * 7 + 10) : 0;
    const msgChars = Math.max(4, Math.floor((width - infoW - 20) / 7));
    this.text(layer, x + 6, y + 2, fitText(message, msgChars), 12, TEXT.silver);
    if (info) {
      pixelRect(g, x + width - infoW - 8, y + 4, 1, 10, MIX.inkMuted);
      this.text(
        layer,
        x + width - 6,
        y + 2,
        fitText(info, Math.floor((infoW - 4) / 7)),
        12,
        TEXT.gold,
        1,
        0,
      );
    }
  }

  private renderBetControls(
    state: BlackjackState,
    m: Metrics,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
  ): void {
    const unit = m.unit;
    const player = state.player;
    if (player.out) {
      this.warningPlaque(
        layer,
        m.width / 2,
        y + 28 * unit,
        "OUT OF CHIPS",
        "Retry the level or add $500 from the cheats menu.",
      );
      return;
    }
    const radius = Math.round(17 * unit);
    const gap = Math.round(12 * unit);
    const rowWidth = CHIPS.length * radius * 2 + (CHIPS.length - 1) * gap;
    const startX = Math.round((m.width - rowWidth) / 2 + radius);
    const chipsY = Math.round(y + 20 + radius);
    CHIPS.forEach((value, index) => {
      const enabled = !player.ready && player.bet + value <= player.bank;
      this.chipButton(layer, startX + index * (radius * 2 + gap), chipsY, radius, value, enabled, () =>
        this.chip(value),
      );
    });

    const buttonY = Math.round(chipsY + radius + 10 * unit);
    const buttonHeight = Math.round(34 * unit);
    const buttonGap = Math.round(6 * unit);
    const smallWidth = Math.round((width - buttonGap * 2) * 0.28);
    const dealWidth = width - smallWidth * 2 - buttonGap * 2;
    const canRebet = !player.ready && player.lastBet > 0 && player.lastBet <= player.bank;
    this.button(layer, x, buttonY, smallWidth, buttonHeight, `Clear $${player.bet}`, () => this.clearBet(), {
      enabled: Boolean(player.bet) && !player.ready,
      size: 12,
    });
    this.button(layer, x + smallWidth + buttonGap, buttonY, smallWidth, buttonHeight, "Rebet", () => this.rebet(), {
      enabled: canRebet,
      size: 12,
    });
    this.button(
      layer,
      x + (smallWidth + buttonGap) * 2,
      buttonY,
      dealWidth,
      buttonHeight,
      player.ready ? "Dealing..." : player.bet >= MIN_BET ? `Deal $${player.bet}` : `Bet $${MIN_BET}+`,
      () => this.primary(),
      { enabled: player.bet >= MIN_BET && !player.ready, variant: "primary", size: 14 },
    );
  }

  private renderPlayControls(
    m: Metrics,
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
  ): void {
    const unit = m.unit;
    const hint = this.session.hint();
    if (hint) this.hintWell(layer, x, Math.round(y + 22), width, hint.text);
    const buttonGap = Math.round(6 * unit);
    const buttonWidth = Math.round((width - buttonGap * 3) / 4);
    const buttonY = Math.round(y + 46);
    const buttonHeight = Math.round(36 * unit);
    this.button(layer, x, buttonY, buttonWidth, buttonHeight, "Hit", () => this.hit(), {
      enabled: true,
      variant: hint?.action === "hit" ? "primary" : "ghost",
      size: 14,
    });
    this.button(layer, x + buttonWidth + buttonGap, buttonY, buttonWidth, buttonHeight, "Stand", () => this.stand(), {
      enabled: true,
      variant: hint?.action === "stand" ? "primary" : "ghost",
      size: 14,
    });
    this.button(
      layer,
      x + (buttonWidth + buttonGap) * 2,
      buttonY,
      buttonWidth,
      buttonHeight,
      "Double",
      () => this.double(),
      {
        enabled: this.session.canDouble,
        variant: hint?.action === "double" ? "accent" : "ghost",
        size: 14,
      },
    );
    this.button(layer, x + (buttonWidth + buttonGap) * 3, buttonY, buttonWidth, buttonHeight, "Hint", () => this.showHint(), {
      enabled: true,
      variant: "ghost",
      size: 14,
    });
  }

  private hintWell(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    hint: string,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    wellRect(g, x, y, width, 18, MIX.deepOlive, { thickness: 1, light: GOLD, dark: INK });
    this.text(layer, x + width / 2, y + 2, fitText(hint, Math.floor((width - 8) / 7)), 12, TEXT.gold, 0.5, 0);
  }

  private warningPlaque(
    layer: Phaser.GameObjects.Container,
    cx: number,
    y: number,
    title: string,
    body: string,
  ): void {
    const w = Math.min(Math.round(this.scale.width - 40), 300);
    const h = 48;
    const x = Math.round(cx - w / 2);
    const py = Math.round(y);
    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, x, py, w, h, 2);
    bevelRect(g, x, py, w, h, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    pixelRect(g, x + 4, py + 4, w - 8, 16, VGA.maroon);
    this.text(layer, cx, py + 6, title, 12, TEXT.white, 0.5, 0);
    this.text(layer, cx, py + 26, fitText(body, Math.floor((w - 16) / 7)), 12, TEXT.black, 0.5, 0);
  }

  /* -------------------------------- buttons ------------------------------- */

  private button(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    options: ButtonOptions = {},
  ): Phaser.GameObjects.Text {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "ghost";
    const g = this.add.graphics();
    const fill = !enabled
      ? CHROME
      : variant === "primary"
        ? VGA.navy
        : variant === "danger"
          ? VGA.maroon
          : variant === "accent"
            ? VGA.cyan
            : CHROME;
    const light = !enabled
      ? CHROME_LIGHT
      : variant === "primary"
        ? VGA.blue
        : variant === "danger"
          ? C.danger
          : variant === "accent"
            ? VGA.white
            : CHROME_LIGHT;
    const dark = !enabled
      ? VGA.gray
      : variant === "primary"
        ? MIX.deepNavy
        : variant === "danger"
          ? MIX.deepMaroon
          : variant === "accent"
            ? VGA.teal
            : CHROME_DARK;
    bevelRect(g, x, y, width, height, { fill, light, dark, thickness: 2 });
    if (enabled && variant === "ghost") {
      pixelRect(g, x + 3, y + 3, width - 6, 1, CHROME_LIGHT);
    }
    layer.add(g);

    const textColor = !enabled
      ? TEXT.muted
      : variant === "primary" || variant === "danger"
        ? TEXT.white
        : TEXT.black;
    const caption = fitText(label, Math.max(3, Math.floor((width - 8) / 7)));
    const text = this.text(
      layer,
      x + width / 2,
      y + height / 2,
      caption,
      options.size ?? 12,
      textColor,
      0.5,
      0.5,
    );
    if (!enabled) text.setAlpha(0.6);
    if (enabled) {
      const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", onClick);
      layer.add(zone);
    }
    return text;
  }

  private chipButton(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    amount: number,
    enabled: boolean,
    onClick: () => void,
  ): void {
    if (enabled) {
      this.chipSprite(layer, x, y, radius, amount, 2);
    } else {
      const g = this.add.graphics();
      layer.add(g);
      const r = Math.max(4, Math.round(radius));
      const ry = Math.max(2, Math.round(r * 0.6));
      pixelEllipse(g, x, y + 2, r, ry, MIX.deepGray);
      pixelEllipse(g, x, y, r, ry, MIX.inkMuted);
      pixelEllipseOutline(g, x, y, r, ry, CHROME_DARK, 1);
      this.text(layer, x, y - 2, String(amount), 12, TEXT.muted, 0.5, 0.5);
    }
    if (!enabled) return;
    /* Grow the drawn chip's hit target toward 44px without overlapping neighbours. */
    const span = Math.min(44, Math.round(radius * 2 + 8));
    const zone = this.add
      .zone(Math.round(x - span / 2), Math.round(y - span / 2), span, span)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    layer.add(zone);
  }

  /* --------------------------------- chips -------------------------------- */

  private chipSprite(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    amount: number,
    stack = 1,
  ): void {
    const g = this.add.graphics();
    layer.add(g);
    const r = Math.max(4, Math.round(radius));
    const ry = Math.max(2, Math.round(r * 0.6));
    const cx = Math.round(x);
    const cy = Math.round(y);
    const color = chipColor(amount);
    const dark = chipDark(amount);
    const layers = Math.max(0, Math.min(4, Math.round(stack) - 1));
    for (let index = layers; index >= 1; index -= 1) {
      pixelEllipse(g, cx, cy + index * 2, r, ry, dark);
    }
    pixelEllipse(g, cx, cy, r, ry, color);
    pixelEllipseOutline(g, cx, cy, r, ry, VGA.white, 1);
    pixelEllipseOutline(g, cx, cy, Math.max(2, r - 4), Math.max(1, ry - 2), VGA.white, 1);
    if (r >= 11) this.text(layer, cx, cy - 2, String(amount), 12, TEXT.white, 0.5, 0.5);
  }

  /** Greedy denomination split, drawn as a row of short stacks. */
  private chipPile(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    radius: number,
    amount: number,
  ): void {
    const stacks: Array<{ value: number; count: number }> = [];
    let left = Math.max(0, Math.floor(amount));
    for (const denom of [100, 50, 25, 10] as const) {
      const count = Math.floor(left / denom);
      if (count > 0) stacks.push({ value: denom, count });
      left -= count * denom;
    }
    if (stacks.length === 0) return;
    const shown = stacks.slice(0, 4);
    shown.forEach((stack, index) => {
      const cx = Math.round(x + (index - (shown.length - 1) / 2) * (radius * 1.7));
      this.chipSprite(layer, cx, y, radius, stack.value, Math.min(4, stack.count));
    });
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const player = state?.player;
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("bank", player ? `$${player.bank}` : "-");
    this.shell.setChip("bet", player ? `$${state && state.phase === "bet" ? player.bet : player.stake}` : "-");
    this.shell.setChip("target", state ? `$${state.target}` : "-");
    this.shell.setChip("round", state ? `${state.roundsDealt}/${state.maxRounds}` : "-");
    this.shell.setChip("shoe", state ? String(state.shoe.length) : "-");
    this.shell.setChip("best", this.session.bestBank > 0 ? `$${this.session.bestBank}` : "-");
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: BlackjackLevelResult): void {
    this.updateHud();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      if (!this.ready) return;
      this.showResult(result);
    });
  }

  private showResult(result: BlackjackLevelResult): void {
    const title = result.cleared
      ? result.cheated
        ? "Level cleared with cheats"
        : result.newBest
          ? "New best bank!"
          : "Level cleared!"
      : "Level failed";
    const player = this.session.state?.player;
    const parts = [
      `Level ${result.level}: bank $${result.bank} / target $${result.target}.`,
      `${result.rounds}/${result.maxRounds} rounds played.`,
    ];
    if (player) parts.push(`${player.wins}W ${player.losses}L.`);
    parts.push(`Best bank $${result.bestBank} \u00b7 best level ${result.bestLevel}.`);
    if (result.cheated) parts.push("Cheat run - best score was not saved.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          {
            label: "Level 1",
            onClick: () => {
              this.session.startAt(1);
              this.refresh();
            },
          },
        ];
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
