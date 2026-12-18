/*
 * Phaser view for Yahtzee. Rules, scoring and the bot live in logic.ts;
 * campaign progress in session.ts. This file draws the dice table and the
 * scorecard in the shared pixel kit (OS 9x chrome, dithered surfaces, VT323
 * numbers), and turns pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CATS,
  MAX_ROLLS,
  ROUNDS,
  UPPER_BONUS_TARGET,
  grand,
  jokerActive,
  scoreFor,
  upperBonus,
  upperSum,
  type CategoryId,
  type YahtzeeHint,
  type YahtzeeState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { YahtzeeSession, type YahtzeeLevelResult } from "./session";

const C = cartridge("yahtzee");

/* Table chrome. Yahtzee has no cartridge entry yet, so the neutral navy
 * family carries the table and every accent stays inside the VGA set. */
const DESK = C.fieldDeep;
const DESK_DEEP = MIX.night;
const TRAY = C.field;
const TRAY_DEEP = C.fieldDeep;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const NAVY = VGA.navy;
const GOLD = VGA.yellow;
const HOLD_COLOR = VGA.yellow;
const HINT_COLOR = VGA.green;

const TEXT = {
  white: hex(VGA.white),
  black: hex(VGA.black),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  green: hex(VGA.green),
  gold: hex(VGA.yellow),
  silver: hex(MIX.silverLight),
} as const;

const HOLD_LIFT = 3;
const RESULT_DELAY = 420;
const PAD_RESERVE = 58;

/* 7x7 pip grids, stamped at an integer scale so every pip stays square. */
const DIE_FACES: Readonly<Record<number, readonly string[]>> = {
  1: [".......", ".......", ".......", "...o...", ".......", ".......", "......."],
  2: [".......", ".o.....", ".......", ".......", ".......", ".....o.", "......."],
  3: [".......", ".o.....", ".......", "...o...", ".......", ".....o.", "......."],
  4: [".......", ".o...o.", ".......", ".......", ".......", ".o...o.", "......."],
  5: [".......", ".o...o.", ".......", "...o...", ".......", ".o...o.", "......."],
  6: [".......", ".o...o.", ".......", ".o...o.", ".......", ".o...o.", "......."],
};

interface Metrics {
  width: number;
  height: number;
  unit: number;
  margin: number;
  wide: boolean;
  turnX: number;
  turnY: number;
  turnOrigin: number;
  turnW: number;
  diceStartX: number;
  diceY: number;
  diceSize: number;
  diceGap: number;
  msgX: number;
  msgY: number;
  msgW: number;
  cardX: number;
  cardY: number;
  cardW: number;
  cardH: number;
  rowH: number;
}

type CellState = "taken" | "free" | "blocked" | "empty";

interface CardRow {
  kind: "cat" | "sub";
  cat?: CategoryId;
  label: string;
  you: string;
  bot: string;
  youState: CellState;
  botState: CellState;
  active?: boolean;
}

interface TextOptions {
  family?: "ui" | "display";
  bold?: boolean;
}

/** Clamp arbitrary layout sizes onto the tested pixel-font steps. */
function snapTextSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  return 32;
}

/** Trim a line to the room it has; the ellipsis keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

export interface YahtzeeSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export interface CheatView {
  loaded: number;
  infinite: boolean;
  dumb: boolean;
  used: boolean;
  dice: number[];
  canEdit: boolean;
}

export class YahtzeeScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: YahtzeeSceneHooks;
  readonly session: YahtzeeSession;

  private wall: Phaser.GameObjects.TileSprite | null = null;
  private cardLayer: Phaser.GameObjects.Container | null = null;
  private infoLayer: Phaser.GameObjects.Container | null = null;
  private diceLayer: Phaser.GameObjects.Container | null = null;

  private ready = false;
  private hint: YahtzeeHint | null = null;
  private cursor = 0;
  private kbMode = false;

  private animId = 0;
  private rollingFaces: number[] = [0, 0, 0, 0, 0];
  private flickTimer: Phaser.Time.TimerEvent | null = null;
  private stopTimer: Phaser.Time.TimerEvent | null = null;
  private diceSettle = 0;
  private settleTween: Phaser.Tweens.Tween | null = null;

  private readonly timers = new Set<Phaser.Time.TimerEvent>();
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private pendingResult: YahtzeeLevelResult | null = null;

  constructor(shell: GameShell, hooks: YahtzeeSceneHooks) {
    super("yahtzee");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new YahtzeeSession(
      {
        onHud: () => this.refresh(),
        onLevelEnd: (result) => this.handleLevelEnd(result),
        isFrozen: () => this.isFrozen(),
      },
      { later: (ms, fn) => this.later(ms, fn) },
    );
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "yahtzee-desk", DESK_DEEP, DESK, DITHER.check25, 2),
      )
      .setOrigin(0)
      .setDepth(0);
    this.cardLayer = this.add.container(0, 0).setDepth(1);
    this.infoLayer = this.add.container(0, 0).setDepth(2);
    this.diceLayer = this.add.container(0, 0).setDepth(3);

    this.bindInput();
    this.scale.on("resize", this.refresh, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.refresh, this);
      this.cancelResult();
      this.stopRollAnim();
      for (const timer of this.timers) timer.remove(false);
      this.timers.clear();
      this.session.dispose();
      this.input.keyboard?.removeAllListeners();
      this.wall = null;
    });

    this.ready = true;
    this.session.begin();
    this.updateHud();
  }

  update(): void {
    const roll = this.shell.consumePress(0, "roll");
    const bank = this.shell.consumePress(0, "bank");
    const hint = this.shell.consumePress(0, "hint");
    const hold = this.shell.consumePress(0, "hold");
    const clear = this.shell.consumePress(0, "clear");
    if (this.isFrozen()) return;
    if (roll) this.doRoll();
    if (bank) this.act(() => this.session.scoreBest());
    if (hint) this.showHint();
    if (hold) this.act(() => this.session.holdAll(true));
    if (clear) this.act(() => this.session.holdAll(false));
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  previousLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.previous();
    this.resetView();
  }

  /** Browse unlocked levels from the cheats dialog (keeps the dialog open). */
  jumpLevel(delta: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.startAt(this.session.levelIndex + delta);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelResult();
    this.shell.hideDialog("result");
    this.session.startAt(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /** Cheat bridge for the shell cheats dialog (works while the dialog is open). */
  cheat(kind: "loaded" | "infinite" | "dumb" | "off", value = 0): void {
    this.clearHint();
    this.session.setCheat(kind, value);
  }

  editDie(index: number, delta: number): void {
    this.clearHint();
    this.session.editDie(index, delta);
  }

  instantYahtzee(): void {
    this.clearHint();
    this.session.instantYahtzee();
  }

  cheatView(): CheatView {
    const state = this.session.state;
    return {
      ...this.session.cheats,
      dice: state ? [...state.dice] : [0, 0, 0, 0, 0],
      canEdit: Boolean(
        state && state.status === "playing" && state.turn === this.session.onlineSeat,
      ),
    };
  }

  showHint(): void {
    if (this.isFrozen()) return;
    const hint = this.session.hint();
    if (!hint) return;
    this.hint = hint;
    this.render();
  }

  /* -------------------------------- helpers ------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private act(fn: () => void): void {
    if (this.isFrozen()) return;
    this.clearHint();
    fn();
  }

  private doRoll(): void {
    this.act(() => this.session.roll());
  }

  private later(ms: number, fn: () => void): { cancel(): void } {
    const clock = this.time as Phaser.Time.Clock | undefined;
    if (!clock) return { cancel: () => {} };
    const timer = clock.delayedCall(ms, () => {
      this.timers.delete(timer);
      fn();
    });
    this.timers.add(timer);
    return {
      cancel: () => {
        this.timers.delete(timer);
        timer.remove(false);
      },
    };
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  private clearHint(): void {
    this.hint = null;
  }

  private resetView(): void {
    this.clearHint();
    this.stopRollAnim();
    this.animId = 0;
    this.cursor = 0;
    this.kbMode = false;
    this.render();
    this.updateHud();
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.pendingResult = null;
  }

  private refresh(): void {
    if (!this.ready) return;
    this.wall?.setSize(this.scale.width, this.scale.height);
    this.render();
    this.updateHud();
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "KeyH") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyN") {
      if (this.session.state?.result?.cleared) this.nextLevel();
      return;
    }

    if (this.isFrozen()) return;
    if (event.repeat && event.code !== "ArrowUp" && event.code !== "ArrowDown") return;
    const state = this.session.state;
    if (!state || state.status !== "playing") return;

    if (event.code === "Space") {
      event.preventDefault();
      this.doRoll();
      return;
    }
    const digit = /^Digit([1-5])$/.exec(event.code);
    if (digit) {
      const index = Number(digit[1]) - 1;
      this.act(() => this.session.toggleHold(index));
      return;
    }
    if (event.code === "KeyB") {
      this.act(() => this.session.scoreBest());
      return;
    }
    if (event.code === "ArrowDown" || event.code === "ArrowUp") {
      const legal = this.session.legal();
      if (legal.length === 0) return;
      event.preventDefault();
      this.kbMode = true;
      this.cursor = (this.cursor + (event.code === "ArrowDown" ? 1 : -1) + legal.length) % legal.length;
      this.render();
      return;
    }
    if (event.code === "Enter" && this.kbMode) {
      const legal = this.session.legal();
      const cat = legal[Math.min(this.cursor, legal.length - 1)];
      if (cat) {
        event.preventDefault();
        this.act(() => this.session.score(cat));
      }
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

  /* -------------------------------- layout -------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const unit = Math.max(0.78, Math.min(1.15, Math.min(width / 760, height / 620)));
    const margin = Math.round(10 * unit);
    const wide = width >= 760 && width >= height * 1.05;
    const diceGap = Math.round((wide ? 8 : 7) * unit);

    if (wide) {
      const leftW = Math.max(240, Math.min(width * 0.42, width - 300));
      const diceSize = Math.max(32, Math.min(64 * unit, (leftW - diceGap * 4 - 24) / 5));
      const turnY = margin;
      const diceY = turnY + Math.round(30 * unit) + diceSize / 2;
      const msgY = diceY + diceSize / 2 + Math.round(14 * unit);
      const cardX = margin * 2 + leftW;
      const cardY = margin;
      const cardW = width - cardX - margin;
      const cardH = height - margin * 2 - PAD_RESERVE;
      const rowH = Math.max(11, Math.min(26, (cardH - 4) / 18));
      return {
        width,
        height,
        unit,
        margin,
        wide,
        turnX: margin,
        turnY,
        turnOrigin: 0,
        turnW: leftW,
        diceStartX: margin + (leftW - (diceSize * 5 + diceGap * 4)) / 2,
        diceY,
        diceSize,
        diceGap,
        msgX: margin,
        msgY,
        msgW: leftW,
        cardX,
        cardY,
        cardW,
        cardH,
        rowH,
      };
    }

    const diceSize = Math.max(30, Math.min(56 * unit, (width - margin * 2 - diceGap * 4 - 24) / 5));
    const turnY = margin;
    const diceY = turnY + Math.round(34 * unit) + diceSize / 2;
    const msgY = diceY + diceSize / 2 + Math.round(8 * unit);
    const cardX = margin;
    const cardY = msgY + Math.round(38 * unit);
    const cardW = width - margin * 2;
    const cardH = height - cardY - PAD_RESERVE - margin;
    const rowH = Math.max(10, Math.min(26, (cardH - 4) / 18));
    return {
      width,
      height,
      unit,
      margin,
      wide,
      turnX: width / 2,
      turnY,
      turnOrigin: 0.5,
      turnW: width - margin * 2,
      diceStartX: (width - (diceSize * 5 + diceGap * 4)) / 2,
      diceY,
      diceSize,
      diceGap,
      msgX: margin,
      msgY,
      msgW: width - margin * 2,
      cardX,
      cardY,
      cardW,
      cardH,
      rowH,
    };
  }

  /* -------------------------------- render -------------------------------- */

  private render(): void {
    if (!this.ready) {
      this.updateHud();
      return;
    }
    for (const layer of [this.cardLayer, this.infoLayer, this.diceLayer]) layer?.removeAll(true);
    const state = this.session.state;
    const metrics = this.metrics();
    this.maybeAnimate(state);
    this.renderInfo(state, metrics);
    this.renderDice(state, metrics);
    this.renderCard(state, metrics);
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
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const text = this.add
      .text(Math.round(x), Math.round(y), value, pixelTextStyle(snapTextSize(size), color, options))
      .setOrigin(originX, originY);
    layer.add(text);
    return text;
  }

  /* -------------------------------- info ---------------------------------- */

  private renderInfo(state: YahtzeeState | null, m: Metrics): void {
    const layer = this.infoLayer;
    if (!layer) return;

    const playing = state?.status === "playing";
    const myTurn = Boolean(playing && state?.turn === this.session.onlineSeat);
    const joker = Boolean(state && playing && jokerActive(state.scores[state.turn], state.dice));

    /* Title strip: turn lamp, turn line and the roll meter. */
    const stripX = Math.round(m.turnX - m.turnW * m.turnOrigin);
    const stripY = Math.round(m.turnY);
    const stripW = Math.round(m.turnW);
    const stripH = 16;
    const chrome = this.add.graphics();
    layer.add(chrome);
    bevelRect(chrome, stripX, stripY, stripW, stripH, {
      fill: NAVY,
      light: VGA.blue,
      dark: MIX.deepNavy,
      thickness: 2,
    });
    const lamp = !state ? VGA.gray : !playing ? VGA.red : joker ? GOLD : myTurn ? VGA.lime : VGA.silver;
    pixelRect(chrome, stripX + 6, stripY + 5, 6, 6, lamp);

    const rivalName = state
      ? this.session.onlineMode
        ? this.session.online?.names[1 - this.session.onlineSeat] ?? "Rival"
        : state.level.bot.name
      : "Bot";
    const turnText = !state
      ? "YAHTZEE"
      : !playing
        ? "MATCH OVER"
        : joker
          ? "JOKER RULE ACTIVE"
          : myTurn
            ? state.rolls < 1
              ? "YOUR TURN - ROLL THE DICE"
              : "YOUR TURN - HOLD OR SCORE"
            : `${rivalName.toUpperCase()} IS PLAYING...`;
    const rollMeterW = state ? MAX_ROLLS * 9 + 2 : 0;
    const maxChars = Math.max(6, Math.floor((stripW - 20 - rollMeterW) / 7));
    this.text(
      layer,
      stripX + 16,
      stripY + stripH / 2,
      fitText(turnText, maxChars),
      12,
      joker ? TEXT.gold : TEXT.white,
      0,
      0.5,
    );
    if (state) {
      const rollsLeft = Math.max(0, MAX_ROLLS - state.rolls);
      for (let index = 0; index < MAX_ROLLS; index += 1) {
        pixelRect(
          chrome,
          stripX + stripW - 10 - index * 9,
          stripY + 5,
          6,
          6,
          index < rollsLeft ? GOLD : MIX.deepNavy,
        );
      }
    }

    /* Message well: engine text, hint, or the last score announcement. */
    const message = this.hint?.message ?? state?.msg ?? "";
    const wellX = Math.round(m.msgX);
    const wellY = Math.round(m.msgY);
    const wellW = Math.round(m.msgW);
    const room = m.wide ? 44 : Math.round(m.cardY - m.msgY - 6);
    const wellH = Math.max(20, Math.min(44, room));
    const well = this.add.graphics();
    layer.add(well);
    wellRect(well, wellX, wellY, wellW, wellH, PAPER, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });
    if (this.hint) pixelRect(well, wellX + 3, wellY + 3, 4, wellH - 6, HINT_COLOR);
    const chars = Math.max(8, Math.floor((wellW - (this.hint ? 18 : 12)) / 7));
    const lines = Math.max(1, Math.floor((wellH - 4) / 15));
    this.text(
      layer,
      wellX + (this.hint ? 12 : 6),
      wellY + 3,
      fitText(message, chars * lines),
      12,
      this.hint ? TEXT.green : TEXT.black,
    );

    this.renderLedger(state, m, wellY + wellH + 10);

    if (m.wide) {
      this.text(
        layer,
        Math.round(m.margin),
        Math.round(m.height - PAD_RESERVE - 14),
        "SPACE ROLL  \u00b7  1-5 HOLD  \u00b7  B BANK  \u00b7  I HINT",
        12,
        TEXT.silver,
      );
    }
  }

  /** Wide layouts have room for a bonus ledger under the dice table. */
  private renderLedger(state: YahtzeeState | null, m: Metrics, top: number): void {
    if (!m.wide) return;
    const layer = this.infoLayer;
    if (!layer) return;
    const x = Math.round(m.margin);
    const y = Math.round(top);
    const width = Math.round(m.turnW);
    const height = 52;
    if (y + height > m.height - PAD_RESERVE - 24) return;

    const upper = state ? upperSum(state.scores[this.session.onlineSeat]) : 0;
    const bonus = upperBonus(upper);
    const g = this.add.graphics();
    layer.add(g);
    bevelRect(g, x, y, width, height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, 14, NAVY);
    this.text(layer, x + 6, y + 9, "BONUS LEDGER", 12, TEXT.white, 0, 0.5);

    const wellY = y + 20;
    wellRect(g, x + 4, wellY, width - 8, 16, PAPER, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });
    this.text(layer, x + 8, wellY + 8, `UPPER ${upper}/${UPPER_BONUS_TARGET}`, 12, TEXT.black, 0, 0.5);
    this.text(
      layer,
      x + width - 8,
      wellY + 8,
      bonus > 0 ? "+35 BANKED" : "+35 AT 63",
      12,
      bonus > 0 ? TEXT.green : TEXT.muted,
      1,
      0.5,
    );

    const barY = wellY + 20;
    wellRect(g, x + 4, barY, width - 8, 10, MIX.silverLight, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });
    const segments = 10;
    const segW = Math.floor((width - 12) / segments);
    const filled = Math.min(segments, Math.floor((upper / UPPER_BONUS_TARGET) * segments));
    for (let index = 0; index < segments; index += 1) {
      pixelRect(
        g,
        x + 6 + index * segW,
        barY + 2,
        Math.max(2, segW - 2),
        6,
        index < filled ? (bonus > 0 ? VGA.green : NAVY) : MIX.silverLight,
      );
    }
  }

  /* -------------------------------- dice ---------------------------------- */

  private diceVisibleFace(state: YahtzeeState | null, index: number): number {
    if (this.flickTimer) return this.rollingFaces[index] ?? 0;
    return state?.dice[index] ?? 0;
  }

  /** One chunky beveled die with stamped pips, a hold bracket or a hint frame. */
  private die(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    size: number,
    face: number,
    options: { held?: boolean; hinted?: boolean } = {},
  ): void {
    const s = Math.max(12, Math.round(size));
    const held = Boolean(options.held);
    const left = Math.round(cx - s / 2);
    const top = Math.round(cy - s / 2) - (held ? HOLD_LIFT : 0);

    hardShadow(g, left, top, s, s, held ? 3 : 2, INK);

    if (face < 1 || face > 6) {
      wellRect(g, left, top, s, s, TRAY_DEEP, { thickness: 2, light: VGA.gray, dark: INK });
      pixelRect(g, left + Math.round(s / 2) - 3, top + Math.round(s / 2) - 1, 6, 2, VGA.gray);
      return;
    }

    bevelRect(g, left, top, s, s, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, left + 2, top + 2, s - 4, s - 4, PAPER);
    pixelRect(g, left + 2, top + s - 4, s - 5, 2, MIX.silverLight);
    pixelRect(g, left + s - 4, top + 2, 2, s - 5, MIX.silverLight);

    const rows = DIE_FACES[face] ?? [];
    const scale = Math.max(1, Math.floor((s - 4) / 8));
    stampSprite(g, rows, { o: INK }, left + s / 2, top + s / 2, scale);

    if (options.hinted) {
      const ix = left + 2;
      const iy = top + 2;
      const iw = s - 4;
      const ih = s - 4;
      pixelRect(g, ix, iy, iw, 1, HINT_COLOR);
      pixelRect(g, ix, iy + ih - 1, iw, 1, HINT_COLOR);
      pixelRect(g, ix, iy, 1, ih, HINT_COLOR);
      pixelRect(g, ix + iw - 1, iy, 1, ih, HINT_COLOR);
    }

    if (held) {
      const out = 3;
      const len = Math.max(6, Math.round(s * 0.3));
      const t = 2;
      const bx = left - out;
      const by = top - out;
      const span = s + out * 2;
      pixelRect(g, bx, by, len, t, HOLD_COLOR);
      pixelRect(g, bx, by, t, len, HOLD_COLOR);
      pixelRect(g, bx + span - len, by, len, t, HOLD_COLOR);
      pixelRect(g, bx + span - t, by, t, len, HOLD_COLOR);
      pixelRect(g, bx, by + span - t, len, t, HOLD_COLOR);
      pixelRect(g, bx, by + span - len, t, len, HOLD_COLOR);
      pixelRect(g, bx + span - len, by + span - t, len, t, HOLD_COLOR);
      pixelRect(g, bx + span - t, by + span - len, t, len, HOLD_COLOR);
    }
  }

  private renderDice(state: YahtzeeState | null, m: Metrics): void {
    const layer = this.diceLayer;
    if (!layer) return;
    layer.removeAll(true);
    const playing = state?.status === "playing";
    const canHold = Boolean(
      playing && state?.turn === this.session.onlineSeat && (state?.rolls ?? 0) >= 1,
    );
    const size = m.diceSize;
    const half = size / 2;
    const settle = Math.round(this.diceSettle);

    /* Silver tray with a sunken, dithered navy well. */
    const padX = 10;
    const trayX = Math.round(m.diceStartX - padX);
    const trayY = Math.round(m.diceY - half - 8);
    const trayW = Math.round(size * 5 + m.diceGap * 4 + padX * 2);
    const trayH = Math.round(size + 12);
    const frame = this.add.graphics();
    layer.add(frame);
    hardShadow(frame, trayX, trayY, trayW, trayH, 2, INK);
    bevelRect(frame, trayX, trayY, trayW, trayH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(frame, trayX + 3, trayY + 3, trayW - 6, trayH - 6, {
      raised: false,
      fill: TRAY_DEEP,
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    ditherFill(frame, trayX + 6, trayY + 6, trayW - 12, trayH - 12, TRAY_DEEP, TRAY, DITHER.check25, 4);

    for (let index = 0; index < 5; index += 1) {
      const face = this.diceVisibleFace(state, index);
      const x = m.diceStartX + index * (size + m.diceGap) + half;
      const y = m.diceY - settle;
      const held = Boolean(state?.held[index] && (state?.rolls ?? 0) >= 1);
      const hinted = Boolean(this.hint?.keep[index]) && !held;

      const graphics = this.add.graphics();
      layer.add(graphics);
      this.die(graphics, x, y, size, face, { held, hinted });

      if (canHold) {
        const zone = this.add.zone(x, m.diceY, size, size).setOrigin(0.5).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.act(() => this.session.toggleHold(index)));
        layer.add(zone);
      }
    }
  }

  /* -------------------------------- card ---------------------------------- */

  private buildRows(state: YahtzeeState | null): CardRow[] {
    const rows: CardRow[] = [];
    const playing = state?.status === "playing";
    const seat = this.session.onlineSeat;
    const rival = seat === 0 ? 1 : 0;
    const myTurn = Boolean(playing && state?.turn === seat);
    const legal = state && myTurn && state.rolls >= 1 ? this.session.legal() : [];

    for (const category of CATS) {
      const youScore = state?.scores[seat][category.id];
      const botScore = state?.scores[rival][category.id];
      let you = "";
      let youState: CellState = "empty";
      if (youScore !== undefined) {
        you = String(youScore);
        youState = "taken";
      } else if (state && myTurn && state.rolls >= 1) {
        if (legal.includes(category.id)) {
          you = String(scoreFor(category.id, state.dice, state.scores[seat]));
          youState = "free";
        } else {
          you = "\u00b7";
          youState = "blocked";
        }
      }
      rows.push({
        kind: "cat",
        cat: category.id,
        label: category.label,
        you,
        bot: botScore !== undefined ? String(botScore) : "",
        youState,
        botState: botScore !== undefined ? "taken" : "empty",
        active: state?.lastScore?.cat === category.id,
      });
    }

    const upper0 = state ? upperSum(state.scores[seat]) : 0;
    const upper1 = state ? upperSum(state.scores[rival]) : 0;
    rows.push({
      kind: "sub",
      label: `Upper /${UPPER_BONUS_TARGET}`,
      you: String(upper0),
      bot: String(upper1),
      youState: "taken",
      botState: "taken",
    });
    rows.push({
      kind: "sub",
      label: "Upper bonus",
      you: upperBonus(upper0) > 0 ? "+35" : "\u2013",
      bot: upperBonus(upper1) > 0 ? "+35" : "\u2013",
      youState: "taken",
      botState: "taken",
    });
    rows.push({
      kind: "sub",
      label: "Yahtzee bonus \u00d7100",
      you: state ? String(state.bonuses[seat]) : "0",
      bot: state ? String(state.bonuses[rival]) : "0",
      youState: "taken",
      botState: "taken",
    });
    rows.push({
      kind: "sub",
      label: "Total",
      you: state ? String(grand(state.scores[seat], state.bonuses[seat])) : "0",
      bot: state ? String(grand(state.scores[rival], state.bonuses[rival])) : "0",
      youState: "taken",
      botState: "taken",
    });
    return rows;
  }

  private renderCard(state: YahtzeeState | null, m: Metrics): void {
    const layer = this.cardLayer;
    if (!layer) return;
    const rows = this.buildRows(state);
    const headerH = Math.max(16, Math.round(m.rowH));
    const tableH = headerH + rows.length * m.rowH + 2;
    const x = Math.round(m.cardX);
    const y = Math.round(m.cardY);
    const width = Math.round(m.cardW);

    /* Window frame with a navy title strip. */
    const g = this.add.graphics();
    layer.add(g);
    hardShadow(g, x, y, width, tableH, 2);
    bevelRect(g, x, y, width, tableH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, width - 4, headerH - 2, NAVY);
    pixelRect(g, x + 2, y + headerH, width - 4, 2, MIX.deepNavy);

    const seatW = Math.max(28, Math.min(52 * m.unit, width * 0.17));
    const catX = x + 8;
    const youCenter = x + width - seatW * 2 + seatW / 2 - 4;
    const botCenter = x + width - seatW / 2 - 4;
    const seat = this.session.onlineSeat;
    const rival = seat === 0 ? 1 : 0;
    const botName = state
      ? this.session.onlineMode
        ? this.session.online?.names[rival] ?? "P2"
        : state.level.bot.name
      : "BOT";

    this.text(layer, catX, y + headerH / 2, "SCORECARD", 12, TEXT.white, 0, 0.5, { bold: true });
    this.text(layer, youCenter, y + headerH / 2, "YOU", 12, TEXT.silver, 0.5, 0.5);
    this.text(
      layer,
      botCenter,
      y + headerH / 2,
      fitText(botName.toUpperCase(), Math.max(3, Math.floor((seatW + 12) / 7))),
      12,
      TEXT.silver,
      0.5,
      0.5,
    );

    const legal =
      state && state.status === "playing" && state.turn === seat && state.rolls >= 1
        ? this.session.legal()
        : [];
    const valueSize: PixelTextSize = m.rowH >= 24 ? 24 : m.rowH >= 13 ? 16 : 12;

    rows.forEach((row, index) => {
      const rowY = y + headerH + index * m.rowH;
      const rowH = m.rowH;
      const centerY = rowY + rowH / 2;
      const isSub = row.kind === "sub";
      const isTotal = row.label === "Total";

      wellRect(
        g,
        x + 4,
        rowY + 1,
        width - 8,
        rowH - 2,
        isTotal ? NAVY : isSub ? MIX.silverLight : PAPER,
        {
          thickness: 1,
          light: isTotal ? VGA.blue : PAPER,
          dark: isTotal ? MIX.deepNavy : CHROME_DARK,
        },
      );
      if (row.active && !isSub) pixelRect(g, x + 4, rowY + 1, 3, Math.round(rowH) - 2, GOLD);

      const labelColor = isTotal
        ? TEXT.white
        : isSub
          ? TEXT.muted
          : row.youState === "free"
            ? TEXT.navy
            : row.youState === "blocked"
              ? TEXT.muted
              : TEXT.black;
      const labelMax = Math.max(4, Math.floor((youCenter - seatW / 2 - catX - 6) / 7));
      this.text(layer, catX, centerY, fitText(row.label, labelMax), 12, labelColor, 0, 0.5, {
        bold: !isSub && row.youState === "free",
      });

      const cellH = Math.max(10, Math.round(rowH) - 4);
      const cellY = Math.round(centerY - cellH / 2);
      const cellW = Math.max(10, Math.round(seatW) - 2);
      const youX = Math.round(youCenter - cellW / 2);
      const botX = Math.round(botCenter - cellW / 2);

      if (!isTotal) {
        if (row.youState === "free") {
          bevelRect(g, youX, cellY, cellW, cellH, {
            fill: NAVY,
            light: VGA.blue,
            dark: MIX.deepNavy,
            thickness: 2,
          });
        } else {
          wellRect(g, youX, cellY, cellW, cellH, row.youState === "blocked" ? MIX.silverLight : PAPER, {
            thickness: 1,
            light: PAPER,
            dark: CHROME_DARK,
          });
        }
        wellRect(g, botX, cellY, cellW, cellH, PAPER, {
          thickness: 1,
          light: PAPER,
          dark: CHROME_DARK,
        });
      }

      const youColor = isTotal
        ? TEXT.white
        : row.youState === "free"
          ? TEXT.white
          : row.youState === "blocked"
            ? TEXT.muted
            : TEXT.black;
      this.text(layer, youCenter, centerY, row.you, valueSize, youColor, 0.5, 0.5, { family: "display" });
      this.text(
        layer,
        botCenter,
        centerY,
        row.bot,
        valueSize,
        isTotal ? TEXT.white : row.botState === "taken" ? TEXT.black : TEXT.muted,
        0.5,
        0.5,
        { family: "display" },
      );

      if (row.youState === "free" && row.cat) {
        const cat = row.cat;
        const zone = this.add
          .zone(youCenter - seatW / 2, rowY, seatW, m.rowH)
          .setOrigin(0)
          .setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.act(() => this.session.score(cat)));
        layer.add(zone);
        if (this.kbMode && legal[Math.min(this.cursor, legal.length - 1)] === cat) {
          const cursor = this.add.graphics();
          layer.add(cursor);
          const cx = youX - 1;
          const cy = rowY + 1;
          const cw = cellW + 2;
          const ch = Math.round(rowH) - 2;
          pixelRect(cursor, cx, cy, cw, 2, GOLD);
          pixelRect(cursor, cx, cy + ch - 2, cw, 2, GOLD);
          pixelRect(cursor, cx, cy, 2, ch, GOLD);
          pixelRect(cursor, cx + cw - 2, cy, 2, ch, GOLD);
        }
      }
    });
  }

  /* ------------------------------- animation ------------------------------ */

  private maybeAnimate(state: YahtzeeState | null): void {
    const roll = state?.lastRoll;
    if (!roll) {
      if (this.flickTimer) this.stopRollAnim();
      this.animId = 0;
      return;
    }
    if (roll.id === this.animId) return;
    this.animId = roll.id;
    this.stopRollAnim();
    const idx = roll.idx.filter((index) => index >= 0 && index < 5);
    if (idx.length === 0 || this.isFrozen()) return;
    this.rollingFaces = state?.dice.slice(0, 5) ?? [0, 0, 0, 0, 0];
    let tick = 0;
    this.flickTimer = this.time.addEvent({
      delay: 90,
      loop: true,
      callback: () => {
        tick += 1;
        for (const index of idx) this.rollingFaces[index] = ((roll.id * 7 + tick * 13 + index * 5) % 6) + 1;
        this.renderDice(this.session.state, this.metrics());
      },
    });
    this.stopTimer = this.time.delayedCall(520, () => {
      this.stopRollAnim();
      this.settleDice();
      this.renderDice(this.session.state, this.metrics());
    });
  }

  /** Stepped drop of the dice after the roll flicker. */
  private settleDice(): void {
    this.settleTween?.stop();
    this.diceSettle = 5;
    this.settleTween = this.tweens.add({
      targets: this,
      diceSettle: 0,
      duration: 200,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.renderDice(this.session.state, this.metrics()),
      onComplete: () => {
        this.settleTween = null;
        this.diceSettle = 0;
        this.renderDice(this.session.state, this.metrics());
      },
    });
  }

  private stopRollAnim(): void {
    this.flickTimer?.remove(false);
    this.stopTimer?.remove(false);
    this.flickTimer = null;
    this.stopTimer = null;
    this.settleTween?.stop();
    this.settleTween = null;
    this.diceSettle = 0;
  }

  /* ---------------------------------- HUD --------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const rounds = state?.level.rounds ?? ROUNDS;
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("round", `${Math.min(state?.round ?? 1, rounds)}/${rounds}`);
    this.shell.setChip("target", String(state?.level.target ?? 0));
    this.shell.setChip("you", String(state ? grand(state.scores[0], state.bonuses[0]) : 0));
    this.shell.setChip("bot", String(state ? grand(state.scores[1], state.bonuses[1]) : 0));
    this.shell.setChip(
      "rolls",
      state && this.session.cheats.infinite && state.turn === 0 ? "\u221e" : String(state ? Math.max(0, MAX_ROLLS - state.rolls) : MAX_ROLLS),
    );
    const best = this.session.bestForLevel;
    this.shell.setChip("best", best > 0 ? String(best) : "\u2014");
  }

  /* --------------------------------- result -------------------------------- */

  private handleLevelEnd(result: YahtzeeLevelResult): void {
    this.cancelResult();
    this.pendingResult = result;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY, () => {
      this.resultTimer = null;
      const pending = this.pendingResult;
      this.pendingResult = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: YahtzeeLevelResult): void {
    const botName = this.session.state?.level.bot.name ?? "Bot";
    const title = result.cleared
      ? result.newBest
        ? `Level ${result.levelId} cleared \u2014 new best!`
        : `Level ${result.levelId} cleared!`
      : `Level ${result.levelId} failed`;
    const parts = [
      `You ${result.a} \u2014 ${botName} ${result.b} (target ${result.target}).`,
      result.cleared ? `Best for this level: ${result.best}.` : "Try this level again.",
    ];
    if (result.cheated) parts.push("Cheats were used \u2014 progress and best score were not recorded.");
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [{ label: "Retry level", variant: "primary", onClick: () => this.restartLevel() }];
    this.shell.showDialog("result", { title, body: parts.join(" "), actions });
  }
}
