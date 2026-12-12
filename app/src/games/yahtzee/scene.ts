/*
 * Phaser view for Yahtzee. Rules, scoring and the bot live in logic.ts;
 * campaign progress in session.ts. This file draws the dice table and the
 * scorecard, and turns pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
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
import { YahtzeeSession, type YahtzeeLevelResult } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const PANEL_SOFT = tokenColor("color-surface-soft", "dark") ?? 0x1d2330;
const EDGE = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const ACCENT_HEX = tokenValue("color-primary", "dark") || "#7aa7ff";
const SUCCESS_HEX = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_HEX = tokenValue("color-warning", "dark") || "#f0b357";

const DIE_FACE = 0xf8fafc;
const DIE_EDGE = 0xcbd5e1;
const DIE_PIP = 0x0f172a;
const DIE_HELD = 0xdbeafe;

const RESULT_DELAY = 420;
const PAD_RESERVE = 58;
const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

/* pip layout on a normalised die face (legacy PIP) */
const PIPS: Readonly<Record<number, readonly (readonly [number, number])[]>> = {
  0: [],
  1: [[0.5, 0.5]],
  2: [
    [0.3, 0.3],
    [0.7, 0.7],
  ],
  3: [
    [0.3, 0.3],
    [0.5, 0.5],
    [0.7, 0.7],
  ],
  4: [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.3, 0.7],
    [0.7, 0.7],
  ],
  5: [
    [0.3, 0.3],
    [0.7, 0.3],
    [0.5, 0.5],
    [0.3, 0.7],
    [0.7, 0.7],
  ],
  6: [
    [0.3, 0.25],
    [0.7, 0.25],
    [0.3, 0.5],
    [0.7, 0.5],
    [0.3, 0.75],
    [0.7, 0.75],
  ],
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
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
      const diceSize = Math.max(32, Math.min(64 * unit, (leftW - diceGap * 4) / 5));
      const turnY = margin;
      const diceY = turnY + Math.round(20 * unit) + diceSize / 2;
      const msgY = diceY + diceSize / 2 + Math.round(14 * unit);
      const cardX = margin * 2 + leftW;
      const cardY = margin;
      const cardW = width - cardX - margin;
      const cardH = height - margin * 2 - PAD_RESERVE;
      const rowH = Math.max(11, Math.min(22 * unit, (cardH - Math.round(20 * unit)) / 17));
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

    const diceSize = Math.max(30, Math.min(56 * unit, (width - margin * 2 - diceGap * 4) / 5));
    const turnY = margin;
    const diceY = turnY + Math.round(16 * unit) + diceSize / 2;
    const msgY = diceY + diceSize / 2 + Math.round(8 * unit);
    const cardX = margin;
    const cardY = msgY + Math.round(38 * unit);
    const cardW = width - margin * 2;
    const cardH = height - cardY - PAD_RESERVE - margin;
    const rowH = Math.max(10, Math.min(20 * unit, (cardH - Math.round(16 * unit)) / 17));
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

  private text(
    layer: Phaser.GameObjects.Container,
    x: number,
    y: number,
    value: string,
    size: number,
    color: string,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const text = this.add
      .text(x, y, value, {
        fontFamily: FONT,
        fontSize: `${Math.max(7, Math.round(size))}px`,
        color,
      })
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
    const turnText = !state
      ? ""
      : !playing
        ? "Match over"
        : joker
          ? "Joker rule active \u2014 matching upper box first, else any open lower box"
          : myTurn
            ? "Your turn \u2014 roll, hold, then pick a box"
            : `${this.session.onlineMode ? this.session.online?.names[state.turn] ?? "Rival" : state.level.bot.name} is playing\u2026`;
    const turn = this.text(
      layer,
      m.turnX,
      m.turnY,
      turnText,
      Math.min(11.5 * m.unit, 13),
      joker ? WARNING_HEX : myTurn ? ACCENT_HEX : MUTED,
      m.turnOrigin,
      0,
    );
    turn.setWordWrapWidth(m.turnW, true);

    const message = this.hint?.message ?? state?.msg ?? "";
    const msg = this.text(
      layer,
      m.msgX,
      m.msgY,
      message,
      Math.min(11 * m.unit, 12.5),
      this.hint ? WARNING_HEX : TEXT,
      0,
      0,
    );
    msg.setWordWrapWidth(m.msgW, true);
  }

  /* -------------------------------- dice ---------------------------------- */

  private diceVisibleFace(state: YahtzeeState | null, index: number): number {
    if (this.flickTimer) return this.rollingFaces[index] ?? 0;
    return state?.dice[index] ?? 0;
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
    const radius = Math.max(5, size * 0.18);
    const pipRadius = Math.max(1.6, size * 0.075);

    for (let index = 0; index < 5; index += 1) {
      const face = this.diceVisibleFace(state, index);
      const x = m.diceStartX + index * (size + m.diceGap) + half;
      const y = m.diceY;
      const held = Boolean(state?.held[index] && (state?.rolls ?? 0) >= 1);
      const hinted = Boolean(this.hint?.keep[index]) && !held;

      const graphics = this.add.graphics();
      layer.add(graphics);
      graphics.fillStyle(0x000000, 0.22);
      graphics.fillRoundedRect(x - half + 2, y - half + 3, size, size, radius);
      if (face === 0) {
        graphics.lineStyle(2, EDGE, 0.65);
        graphics.strokeRoundedRect(x - half, y - half, size, size, radius);
      } else {
        graphics.fillStyle(held ? DIE_HELD : DIE_FACE, 1);
        graphics.fillRoundedRect(x - half, y - half, size, size, radius);
        const edge = held ? ACCENT : hinted ? WARNING : DIE_EDGE;
        graphics.lineStyle(held || hinted ? 3 : 2, edge, 1);
        graphics.strokeRoundedRect(x - half, y - half, size, size, radius);
        graphics.fillStyle(held ? ACCENT : hinted ? 0x92400e : DIE_PIP, 1);
        for (const [px, py] of PIPS[face] ?? []) {
          graphics.fillCircle(x - half + px * size, y - half + py * size, pipRadius);
        }
      }

      if (canHold) {
        const zone = this.add.zone(x, y, size, size).setOrigin(0.5).setInteractive({ useHandCursor: true });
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
    const headerH = Math.max(13, Math.round(m.rowH * 1.05));
    const tableH = headerH + rows.length * m.rowH;
    const x = m.cardX;
    const y = m.cardY;
    const width = m.cardW;

    const frame = this.add.graphics();
    layer.add(frame);
    frame.fillStyle(PANEL, 0.96);
    frame.fillRoundedRect(x, y, width, tableH, 10);
    frame.lineStyle(1, EDGE, 1);
    frame.strokeRoundedRect(x, y, width, tableH, 10);

    const seatW = Math.max(28, Math.min(52 * m.unit, width * 0.17));
    const catX = x + 8;
    const youCenter = x + width - seatW * 2 + seatW / 2 - 4;
    const botCenter = x + width - seatW / 2 - 4;
    const fontSize = Math.max(7, Math.min(11.5, m.rowH * 0.6));
    const subFont = Math.max(6.5, fontSize - 0.5);

    this.text(layer, catX, y + headerH / 2, "CATEGORY", fontSize * 0.82, MUTED, 0, 0.5);
    const seat = this.session.onlineSeat;
    const rival = seat === 0 ? 1 : 0;
    this.text(layer, youCenter, y + headerH / 2, "YOU", fontSize * 0.82, MUTED, 0.5, 0.5);
    this.text(
      layer,
      botCenter,
      y + headerH / 2,
      state
        ? this.session.onlineMode
          ? (this.session.online?.names[rival] ?? "P2").toUpperCase()
          : state.level.bot.name.toUpperCase()
        : "BOT",
      fontSize * 0.82,
      MUTED,
      0.5,
      0.5,
    );
    const headerLine = this.add.graphics();
    layer.add(headerLine);
    headerLine.lineStyle(1, EDGE, 0.9);
    headerLine.lineBetween(x + 6, y + headerH, x + width - 6, y + headerH);

    const legal =
      state && state.status === "playing" && state.turn === seat && state.rolls >= 1
        ? this.session.legal()
        : [];

    rows.forEach((row, index) => {
      const rowY = y + headerH + index * m.rowH;
      const centerY = rowY + m.rowH / 2;
      const isSub = row.kind === "sub";
      if (row.active) {
        const highlight = this.add.graphics();
        layer.add(highlight);
        highlight.fillStyle(ACCENT, 0.1);
        highlight.fillRect(x + 1, rowY, width - 2, m.rowH);
      }
      if (isSub) {
        const strip = this.add.graphics();
        layer.add(strip);
        strip.fillStyle(PANEL_SOFT, row.label === "Total" ? 0.9 : 0.55);
        strip.fillRect(x + 1, rowY, width - 2, m.rowH);
      }

      this.text(layer, catX, centerY, row.label, isSub ? subFont : fontSize, isSub ? MUTED : TEXT, 0, 0.5);
      const youColor =
        row.youState === "free" ? SUCCESS_HEX : row.youState === "blocked" ? MUTED : row.youState === "taken" ? TEXT : MUTED;
      this.text(layer, youCenter, centerY, row.you, isSub ? subFont : fontSize, youColor, 0.5, 0.5);
      this.text(layer, botCenter, centerY, row.bot, isSub ? subFont : fontSize, row.botState === "taken" ? TEXT : MUTED, 0.5, 0.5);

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
          cursor.lineStyle(1.5, ACCENT, 1);
          cursor.strokeRoundedRect(youCenter - seatW / 2 + 1, rowY + 1, seatW - 2, m.rowH - 2, 3);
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
      this.renderDice(this.session.state, this.metrics());
    });
  }

  private stopRollAnim(): void {
    this.flickTimer?.remove(false);
    this.stopTimer?.remove(false);
    this.flickTimer = null;
    this.stopTimer = null;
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
