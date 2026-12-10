/*
 * Phaser quest board for One Page Quest. Rules and run state live in
 * logic.ts and session.ts; this file draws the board (enemy card, dice,
 * score preview, potions, merchant and end screens) and turns keyboard,
 * pointer and touch-pad input into session actions.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  ACT_RULE,
  CAMPAIGN_LEVELS,
  CHESTS,
  COMBOS,
  EQUIPMENT,
  EVENT_DEFS,
  HEROES,
  POTIONS,
  type CheatKey,
  type RunState,
  type ShopTab,
  activeLevel,
  canBuyCombo,
  canBuyEquipment,
  canBuyFace,
  canBuyPotion,
  comboCost,
  compute,
  faceCost,
  previewCost,
} from "./logic";
import { QuestSession, type RunSummary } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x120f1d;

/* Quest-board palette: dark slate with parchment-gold highlights. */
const PANEL = 0x1e1a2e;
const PANEL_STRONG = 0x272138;
const PANEL_SOFT = 0x171326;
const LINE = 0x3b3352;
const INK = "#f4efe6";
const MUTED = "#a89fba";
const GOLD = 0xfbbf24;
const GOLD_TEXT = "#fbbf24";
const AMBER = 0xf59e0b;
const RED_DARK = 0x7f1d1d;
const DIE_FACE = 0xf8fafc;
const DIE_CHOSEN = 0xfde68a;
const PIP = 0x1e1a2e;
const FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

/* Pip positions on a 3x3 grid for each face. */
const PIPS: Record<number, readonly number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

const TABS: ReadonlyArray<readonly [ShopTab, string]> = [
  ["scribe", "Scribe"],
  ["apothecary", "Apothecary"],
  ["trader", "Trader"],
];

interface Metrics {
  width: number;
  height: number;
  margin: number;
  contentW: number;
  availH: number;
  compact: boolean;
  s: number;
}

interface ShopItem {
  key: string;
  title: string;
  detail: string;
  cost: number;
  disabled: boolean;
  owned?: boolean;
  buy: () => void;
}

export interface OnePageQuestSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Phaser view for one-page-quest; rules and campaign state live in logic/session. */
export class OnePageQuestScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: OnePageQuestSceneHooks;
  private readonly session: QuestSession;

  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private padVisible = false;
  private hintMessage = "";
  private hintTimer = 0;
  private shopPage = 0;
  private shopTabKey = "";
  private shopLevel = -1;
  private lastSummary: RunSummary | null = null;

  constructor(shell: GameShell, hooks: OnePageQuestSceneHooks) {
    super("one-page-quest");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new QuestSession({
      onHud: () => this.updateHud(),
      onRunEnd: (summary) => this.handleRunEnd(summary),
    });
  }

  /* ------------------------------- lifecycle ------------------------------ */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.bindInput();
    this.scale.on("resize", this.render, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.render, this);
      this.input.keyboard?.removeAllListeners();
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.off("pointerup", this.onPointerUp, this);
    });
    this.input.mouse?.disableContextMenu();
    this.render();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.hintTimer > 0) {
      this.hintTimer = Math.max(0, this.hintTimer - delta / 1000);
      if (this.hintTimer === 0 && this.hintMessage) {
        this.hintMessage = "";
        this.render();
      }
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartRun(): void {
    this.closeDialogs();
    this.hintMessage = "";
    this.session.restartRun();
    this.shopPage = 0;
    this.render();
  }

  hint(): void {
    if (this.isFrozen()) return;
    const result = this.session.hint();
    this.hintMessage = result.message;
    this.hintTimer = 4;
    this.render();
  }

  applyCheat(key: CheatKey): void {
    this.session.cheat(key);
    this.render();
  }

  /* ---------------------------------- input ------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    keyboard?.on("keydown-SPACE", () => this.guard(() => this.session.roll()));
    keyboard?.on("keydown-ENTER", () => this.guard(() => this.confirm()));
    keyboard?.on("keydown-H", () => this.toggleDialog("help", () => this.hooks.onHelp()));
    keyboard?.on("keydown-C", () => this.toggleDialog("cheats", () => this.hooks.onCheats()));
    keyboard?.on("keydown-I", () => this.hint());
    keyboard?.on("keydown-R", () => {
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.restartRun();
    });
    keyboard?.on("keydown-B", () => this.togglePad());
    for (let index = 0; index < 5; index += 1) {
      keyboard?.on(`keydown-${index + 1}`, () => this.guard(() => this.toggleDie(index)));
    }
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.on("pointerup", this.onPointerUp, this);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    // Only start a swipe on empty board space, so tapping a die or button
    // never doubles as a roll gesture.
    if (this.input.hitTestPointer(pointer).length > 0) {
      this.pointerStart = null;
      return;
    }
    this.pointerStart = { x: pointer.x, y: pointer.y, id: pointer.id };
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.pointerStart;
    this.pointerStart = null;
    if (!start || start.id !== pointer.id || this.isFrozen()) return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
    if (this.session.run?.phase === "shop") return;
    if (dx > 0) this.guard(() => this.session.roll());
    else if (dx < 0) this.guard(() => this.session.toggleHold(this.heldTarget()));
    else if (dy < 0) this.guard(() => this.hint());
  }

  private heldTarget(): number {
    const state = this.session.run;
    if (!state) return 0;
    const held = state.held.indexOf(true);
    if (held >= 0) return held;
    const unchosen = [0, 1, 2, 3, 4].find((index) => !state.chosen.includes(index));
    return unchosen ?? 0;
  }

  private pointerStart: { x: number; y: number; id: number } | null = null;

  private pollPad(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.consumePress(0, "roll")) this.guard(() => this.session.roll());
    if (this.shell.consumePress(0, "attack")) this.guard(() => this.confirm());
    if (this.shell.consumePress(0, "hint")) this.hint();
    const dirs: Array<[string, number]> = [
      ["left", -1],
      ["right", 1],
    ];
    for (const [control, delta] of dirs) {
      if (!this.shell.consumePress(0, control)) continue;
      const index = this.heldTarget() + delta;
      if (index >= 0 && index < 5) this.guard(() => this.session.toggleHold(index));
    }
  }

  private confirm(): void {
    const state = this.session.run;
    if (!state) return;
    if (state.phase === "fight") {
      if (state.result && !state.result.win) this.session.retry();
      else this.session.attack();
      this.render();
    } else if (state.phase === "shop") {
      this.session.nextFight();
      this.render();
    } else {
      this.restartRun();
    }
  }

  private toggleDie(index: number): void {
    this.session.toggleDie(index);
    this.render();
  }

  private guard(action: () => void): void {
    if (this.isFrozen()) return;
    action();
    this.render();
  }

  private toggleDialog(name: string, open: () => void): void {
    if (this.shell.isDialogOpen(name)) {
      this.shell.hideDialog(name);
      return;
    }
    if (this.shell.isDialogOpen()) return;
    open();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.render();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* -------------------------------- rendering ------------------------------ */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = width < 720;
    const margin = compact ? 8 : 16;
    const padReserve = this.padVisible ? Math.min(120, height * 0.18) : 0;
    const availH = Math.max(320, height - padReserve);
    const s = Math.max(
      0.8,
      Math.min(1.3, Math.min(width / (compact ? 420 : 940), availH / (compact ? 620 : 600))),
    );
    return { width, height, margin, contentW: width - margin * 2, availH, compact, s };
  }

  private fs(size: number): number {
    return Math.max(10, Math.round(size * this.metrics().s));
  }

  private text(
    x: number,
    y: number,
    value: string,
    style: Phaser.Types.GameObjects.Text.TextStyle = {},
  ): Phaser.GameObjects.Text {
    const object = this.add.text(x, y, value, {
      fontFamily: FONT,
      fontSize: `${this.fs(12)}px`,
      color: INK,
      ...style,
    });
    this.objects.push(object);
    return object;
  }

  private panel(x: number, y: number, width: number, height: number, fill = PANEL): Phaser.GameObjects.Rectangle {
    const rect = this.add.rectangle(x, y, width, height, fill).setOrigin(0, 0).setStrokeStyle(1, LINE);
    this.objects.push(rect);
    return rect;
  }

  private button(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    options: { variant?: "primary" | "plain" | "ghost" | "danger"; disabled?: boolean; small?: boolean } = {},
  ): void {
    const { variant = "plain", disabled = false, small = false } = options;
    const fill =
      variant === "primary" ? GOLD : variant === "danger" ? RED_DARK : variant === "ghost" ? PANEL_SOFT : PANEL_STRONG;
    const stroke = variant === "primary" ? GOLD : LINE;
    const rect = this.add
      .rectangle(x, y, width, height, fill, disabled ? 0.45 : 1)
      .setOrigin(0, 0)
      .setStrokeStyle(1, stroke);
    const caption = this.add
      .text(x + width / 2, y + height / 2, label, {
        fontFamily: FONT,
        fontSize: `${this.fs(small ? 10 : 12)}px`,
        fontStyle: "bold",
        color: variant === "primary" ? "#241500" : INK,
        align: "center",
      })
      .setOrigin(0.5);
    if (!disabled) {
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerup", () => onClick());
      rect.on("pointerover", () => rect.setFillStyle(variant === "primary" ? 0xfcd34d : PANEL));
      rect.on("pointerout", () => rect.setFillStyle(fill));
    }
    this.objects.push(rect, caption);
  }

  private die(
    x: number,
    y: number,
    size: number,
    value: number,
    options: { chosen?: boolean; held?: boolean; interactive?: boolean; index?: number } = {},
  ): void {
    const { chosen = false, held = false, interactive = false, index = 0 } = options;
    const fill = chosen ? DIE_CHOSEN : DIE_FACE;
    const stroke = chosen ? GOLD : held ? AMBER : LINE;
    const rect = this.add
      .rectangle(x, y, size, size, fill)
      .setOrigin(0, 0)
      .setStrokeStyle(chosen ? 3 : 2, stroke);
    const cell = size / 3;
    for (let slot = 0; slot < 9; slot += 1) {
      if (!PIPS[value]?.includes(slot)) continue;
      const pip = this.add.circle(
        x + cell * ((slot % 3) + 0.5),
        y + cell * (Math.floor(slot / 3) + 0.5),
        Math.max(2, size * 0.07),
        PIP,
      );
      this.objects.push(pip);
    }
    if (held) {
      const tag = this.add
        .text(x + size - this.fs(3), y + this.fs(2), "H", {
          fontFamily: FONT,
          fontSize: `${this.fs(9)}px`,
          fontStyle: "bold",
          color: "#b45309",
        })
        .setOrigin(1, 0);
      this.objects.push(tag);
    }
    if (interactive) {
      const press = { at: 0, hold: false };
      rect.setInteractive({ useHandCursor: true });
      rect.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
        press.at = this.time.now;
        press.hold = pointer.rightButtonDown() || (pointer.event instanceof MouseEvent && pointer.event.shiftKey);
      });
      rect.on("pointerup", () => {
        const long = this.time.now - press.at > 380;
        if (press.hold || long) this.session.toggleHold(index);
        else this.session.toggleDie(index);
        this.render();
      });
    }
    this.objects.push(rect);
  }

  private clearBoard(): void {
    for (const object of this.objects) object.destroy();
    this.objects.length = 0;
  }

  private render(): void {
    this.clearBoard();
    const state = this.session.run;
    if (!state) this.renderSetup();
    else if (state.phase === "fight") this.renderFight(state);
    else if (state.phase === "shop") this.renderShop(state);
    else this.renderEnd(state);
    this.updateHud();
  }

  private updateHud(): void {
    const state = this.session.run;
    const level = this.session.level;
    this.shell.setChip("level", state ? (state.levelNum > CAMPAIGN_LEVELS ? `${state.levelNum} endless` : `${state.levelNum}/${CAMPAIGN_LEVELS}`) : "\u2014");
    this.shell.setChip("act", level ? String(level.act) : "\u2014");
    this.shell.setChip("hero", state ? HEROES.find((hero) => hero.id === state.heroId)?.name ?? "\u2014" : "\u2014");
    this.shell.setChip("gold", String(state?.gold ?? 0));
    this.shell.setChip("rolls", state && state.phase === "fight" ? String(state.rollsLeft) : "\u2014");
    this.shell.setChip("score", String(state?.lastScore ?? 0));
    this.shell.setChip("best", String(this.session.best));
  }

  /* ---------------------------------- setup -------------------------------- */

  private renderSetup(): void {
    const m = this.metrics();
    let y = m.margin + this.fs(4);
    this.text(m.margin, y, "ONE PAGE QUEST", {
      fontSize: `${this.fs(m.compact ? 24 : 30)}px`,
      fontStyle: "bold",
      color: GOLD_TEXT,
    });
    y += this.fs(m.compact ? 30 : 38);
    this.text(m.margin, y, "Roll 5 dice, build a combo, multiply STR \u00d7 ACC and beat the enemy threshold. Shop between fights, clear 100 levels, then go endless.", {
      fontSize: `${this.fs(11)}px`,
      color: MUTED,
      wordWrap: { width: m.contentW },
    });
    y += this.fs(m.compact ? 50 : 40);
    this.text(m.margin, y, "CHOOSE YOUR HERO", {
      fontSize: `${this.fs(12)}px`,
      fontStyle: "bold",
      color: INK,
    });
    y += this.fs(22);

    const gap = this.fs(8);
    const columns = m.compact ? 1 : 2;
    const cardW = (m.contentW - gap * (columns - 1)) / columns;
    const rows = Math.ceil(HEROES.length / columns);
    const footer = this.fs(30);
    const cardH = Math.max(this.fs(64), Math.min(this.fs(96), (m.availH - y - gap * (rows - 1) - footer) / rows));

    HEROES.forEach((hero, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = m.margin + col * (cardW + gap);
      const cardY = y + row * (cardH + gap);
      this.panel(x, cardY, cardW, cardH, PANEL);
      this.text(x + this.fs(10), cardY + this.fs(8), hero.name, {
        fontSize: `${this.fs(13)}px`,
        fontStyle: "bold",
        color: GOLD_TEXT,
      });
      this.text(x + this.fs(10), cardY + this.fs(26), hero.desc, {
        fontSize: `${this.fs(10)}px`,
        color: MUTED,
        wordWrap: { width: cardW - this.fs(20) },
      });
      this.button(x + cardW - this.fs(84), cardY + cardH - this.fs(34), this.fs(74), this.fs(26), "Start", () => {
        this.session.start(hero.id);
        this.render();
      }, { variant: "primary", small: true });
    });

    const footerY = y + rows * (cardH + gap) + this.fs(6);
    this.text(m.margin, Math.min(footerY, m.availH - this.fs(20)), `Best score ${this.session.best}`, {
      fontSize: `${this.fs(10)}px`,
      color: MUTED,
    });
  }

  /* ---------------------------------- fight -------------------------------- */

  private renderFight(state: RunState): void {
    const m = this.metrics();
    const level = this.session.level;
    if (!level) return;
    const enemy = activeLevel(level);
    let y = m.margin;

    /* Enemy card. */
    const enemyH = m.compact ? this.fs(92) : this.fs(80);
    this.panel(m.margin, y, m.contentW, enemyH, PANEL_STRONG);
    this.text(m.margin + this.fs(10), y + this.fs(8), `${enemy.boss ? "BOSS" : "MINION"} \u00b7 LEVEL ${enemy.levelNum}${enemy.endless ? "+" : ""}`, {
      fontSize: `${this.fs(9)}px`,
      fontStyle: "bold",
      color: enemy.boss ? "#fca5a5" : GOLD_TEXT,
    });
    this.text(m.margin + this.fs(10), y + this.fs(22), enemy.name, {
      fontSize: `${this.fs(m.compact ? 16 : 18)}px`,
      fontStyle: "bold",
      color: INK,
    });
    this.text(m.margin + this.fs(10), y + this.fs(44), `${enemy.note}${enemy.event !== "none" ? ` \u00b7 ${EVENT_DEFS[enemy.event].name}` : ""}`, {
      fontSize: `${this.fs(9)}px`,
      color: MUTED,
      wordWrap: { width: m.contentW - this.fs(150) },
    });
    this.text(m.margin + m.contentW - this.fs(10), y + this.fs(12), "THRESHOLD", {
      fontSize: `${this.fs(8)}px`,
      color: MUTED,
    }).setOrigin(1, 0);
    this.text(m.margin + m.contentW - this.fs(10), y + this.fs(24), String(enemy.threshold), {
      fontSize: `${this.fs(m.compact ? 22 : 26)}px`,
      fontStyle: "bold",
      color: GOLD_TEXT,
    }).setOrigin(1, 0);
    y += enemyH + this.fs(5);

    /* Act rule strip. */
    const rule = ACT_RULE[enemy.act];
    const payAvailable = enemy.act === 3 && state.equipDisabled;
    const ruleH = m.compact ? this.fs(38) : this.fs(26);
    this.panel(m.margin, y, m.contentW, ruleH, 0x2a1f16);
    this.text(m.margin + this.fs(8), y + this.fs(4), `ACT ${enemy.act}: ${rule}`, {
      fontSize: `${this.fs(9)}px`,
      color: "#fcd34d",
      wordWrap: { width: m.contentW - (payAvailable ? this.fs(100) : this.fs(16)) },
    });
    if (payAvailable) {
      this.button(m.margin + m.contentW - this.fs(90), y + (ruleH - this.fs(20)) / 2, this.fs(82), this.fs(20), "Pay 40 gold", () => {
        this.session.payEquipment();
        this.render();
      }, { small: true });
    }
    y += ruleH + this.fs(6);

    /* Dice + score preview. */
    const diceW = m.compact ? m.contentW : m.contentW * 0.56;
    const scoreW = m.compact ? m.contentW : m.contentW - diceW - this.fs(6);
    const scoreX = m.compact ? m.margin : m.margin + diceW + this.fs(6);
    const dieGap = this.fs(6);
    const dieSize = Math.min(this.fs(58), (diceW - dieGap * 4) / 5);
    this.text(m.margin, y, "DICE \u2014 tap to pick, hold to reroll", {
      fontSize: `${this.fs(9)}px`,
      fontStyle: "bold",
      color: MUTED,
    });
    y += this.fs(14);
    state.dice.forEach((die, index) => {
      this.die(m.margin + index * (dieSize + dieGap), y, dieSize, die.v, {
        chosen: state.chosen.includes(index),
        held: state.held[index] ?? false,
        interactive: true,
        index,
      });
    });

    const breakdown = compute(state, state.chosen);
    const comboName = breakdown.combo >= 0 ? COMBOS[breakdown.combo]?.name ?? "\u2014" : "\u2014";
    const scoreH = this.fs(m.compact ? 64 : 70);
    const scoreY = m.compact ? y + dieSize + this.fs(10) : y;
    this.panel(scoreX, scoreY, scoreW, scoreH, PANEL);
    this.text(scoreX + this.fs(8), scoreY + this.fs(6), "COMBO", {
      fontSize: `${this.fs(8)}px`,
      color: MUTED,
    });
    this.text(scoreX + this.fs(8), scoreY + this.fs(16), comboName, {
      fontSize: `${this.fs(12)}px`,
      fontStyle: "bold",
      color: GOLD_TEXT,
    });
    this.text(scoreX + this.fs(8), scoreY + this.fs(34), `${breakdown.str} \u00d7 ${breakdown.acc} = ${breakdown.score}`, {
      fontSize: `${this.fs(m.compact ? 14 : 16)}px`,
      fontStyle: "bold",
      color: INK,
    });
    this.text(scoreX + this.fs(8), scoreY + this.fs(52), `+${breakdown.gold} gold from faces`, {
      fontSize: `${this.fs(8)}px`,
      color: MUTED,
    });
    y = scoreY + scoreH + this.fs(8);

    /* Potions. */
    const potionIds = Object.keys(state.potions).filter((id) => (state.potions[id] ?? 0) > 0);
    this.text(m.margin, y, "POTIONS", {
      fontSize: `${this.fs(9)}px`,
      fontStyle: "bold",
      color: MUTED,
    });
    y += this.fs(12);
    if (potionIds.length === 0) {
      this.text(m.margin, y, "No potions yet \u2014 buy them at the Apothecary.", {
        fontSize: `${this.fs(9)}px`,
        color: MUTED,
      });
      y += this.fs(18);
    } else {
      let px = m.margin;
      for (const id of potionIds) {
        const potion = POTIONS.find((entry) => entry.id === id);
        const label = `${potion?.name ?? id} \u00d7${state.potions[id] ?? 0}`;
        const width = Math.min(m.contentW / 2 - this.fs(4), this.fs(11) * label.length + this.fs(16));
        this.button(px, y, width, this.fs(22), label, () => {
          this.session.usePotion(id);
          this.render();
        }, { small: true });
        px += width + this.fs(6);
      }
      y += this.fs(28);
    }

    /* Actions. */
    const actionH = this.fs(34);
    const gap = this.fs(6);
    const quarter = (m.contentW - gap * 3) / 4;
    this.button(m.margin, y, quarter, actionH, `Roll (${state.rollsLeft})`, () => {
      this.session.roll();
      this.render();
    }, { variant: "plain", disabled: state.rollsLeft <= 0 });
    this.button(m.margin + quarter + gap, y, quarter, actionH, "Attack", () => {
      this.session.attack();
      this.render();
    }, { variant: "primary" });
    this.button(m.margin + (quarter + gap) * 2, y, quarter, actionH, "Hint", () => this.hint(), {
      variant: "ghost",
    });
    this.button(m.margin + (quarter + gap) * 3, y, quarter, actionH, "Hold", () => {
      this.session.toggleHold(this.heldTarget());
      this.render();
    }, { variant: "ghost" });
    y += actionH + this.fs(6);

    /* Hint banner. */
    if (this.hintMessage) {
      this.panel(m.margin, y, m.contentW, this.fs(20), 0x1d2a3a);
      this.text(m.margin + this.fs(8), y + this.fs(4), this.hintMessage, {
        fontSize: `${this.fs(9)}px`,
        color: "#93c5fd",
        wordWrap: { width: m.contentW - this.fs(16) },
      });
      y += this.fs(26);
    }

    /* Defeat result (wins jump straight to the merchant). */
    if (state.result && !state.result.win) {
      const resultH = this.fs(62);
      this.panel(m.margin, y, m.contentW, resultH, 0x2a161a);
      this.text(m.margin + this.fs(10), y + this.fs(8), `DEFEAT \u2014 ${state.result.score} \u2264 ${state.result.threshold}`, {
        fontSize: `${this.fs(12)}px`,
        fontStyle: "bold",
        color: "#fca5a5",
      });
      this.text(m.margin + this.fs(10), y + this.fs(26), `+${state.result.gold} consolation gold. Try another combo or hold better dice.`, {
        fontSize: `${this.fs(9)}px`,
        color: MUTED,
        wordWrap: { width: m.contentW - this.fs(120) },
      });
      this.button(m.margin + m.contentW - this.fs(84), y + this.fs(18), this.fs(74), this.fs(26), "Retry", () => {
        this.session.retry();
        this.render();
      }, { variant: "primary", small: true });
      y += resultH + this.fs(6);
    }

    /* Chests owned. */
    if (state.chests.length > 0) {
      const names = state.chests
        .map((id) => CHESTS.find((chest) => chest.id === id)?.name ?? id)
        .join(", ");
      this.text(m.margin, y, `Chests: ${names}`, {
        fontSize: `${this.fs(9)}px`,
        color: MUTED,
        wordWrap: { width: m.contentW },
      });
      y += this.fs(14);
    }

    /* Log fills the remaining space. */
    const logH = Math.max(this.fs(30), m.availH - y - m.margin);
    this.panel(m.margin, y, m.contentW, logH, PANEL_SOFT);
    const lines = state.log.slice(0, Math.max(1, Math.floor((logH - this.fs(8)) / this.fs(13))));
    lines.forEach((line, index) => {
      this.text(m.margin + this.fs(8), y + this.fs(5) + index * this.fs(13), line, {
        fontSize: `${this.fs(9)}px`,
        color: index === 0 ? INK : MUTED,
      });
    });
  }

  /* ---------------------------------- shop --------------------------------- */

  private renderShop(state: RunState): void {
    const m = this.metrics();
    if (this.shopLevel !== state.levelNum || this.shopTabKey !== state.shopTab) {
      this.shopLevel = state.levelNum;
      this.shopTabKey = state.shopTab;
      this.shopPage = 0;
    }
    let y = m.margin;

    this.text(m.margin, y, "MERCHANT", {
      fontSize: `${this.fs(m.compact ? 18 : 22)}px`,
      fontStyle: "bold",
      color: GOLD_TEXT,
    });
    this.text(m.margin + m.contentW, y + this.fs(4), `${state.gold} gold \u00b7 level ${state.levelNum}`, {
      fontSize: `${this.fs(10)}px`,
      color: MUTED,
    }).setOrigin(1, 0);
    y += this.fs(m.compact ? 26 : 30);

    /* Shopping dice. */
    this.text(m.margin, y, "SHOPPING DICE \u2014 spend them by buying", {
      fontSize: `${this.fs(9)}px`,
      fontStyle: "bold",
      color: MUTED,
    });
    y += this.fs(12);
    const dieGap = this.fs(6);
    const dieSize = Math.min(this.fs(38), (m.contentW - dieGap * 4) / 5);
    state.shopDice.forEach((value, index) => {
      const assigned = Boolean(state.shopAssign[index]);
      this.die(m.margin + index * (dieSize + dieGap), y, dieSize, value, {
        chosen: assigned,
        interactive: false,
      });
    });
    y += dieSize + this.fs(8);

    /* Tabs. */
    const tabGap = this.fs(5);
    const tabW = (m.contentW - tabGap * 2) / 3;
    TABS.forEach(([tab, label], index) => {
      this.button(
        m.margin + index * (tabW + tabGap),
        y,
        tabW,
        this.fs(26),
        label,
        () => {
          this.session.setShopTab(tab);
          this.render();
        },
        { variant: state.shopTab === tab ? "primary" : "ghost", small: true },
      );
    });
    y += this.fs(32);

    /* Latest feedback: hint first, then the newest log line. */
    const status = this.hintMessage || state.log[0] || "";
    if (status) {
      const statusChars = Math.max(20, Math.floor(m.contentW / (this.fs(10) * 0.56)));
      this.text(m.margin, y, status.length > statusChars ? `${status.slice(0, statusChars - 1)}\u2026` : status, {
        fontSize: `${this.fs(10)}px`,
        color: this.hintMessage ? "#93c5fd" : MUTED,
      });
    }
    y += this.fs(16);

    /* Item grid. */
    const items = this.shopItems(state);
    const columns = m.compact ? 1 : 2;
    const pageSize = columns * (m.compact ? 4 : 3);
    const pages = Math.max(1, Math.ceil(items.length / pageSize));
    if (this.shopPage >= pages) this.shopPage = pages - 1;
    const pageItems = items.slice(this.shopPage * pageSize, this.shopPage * pageSize + pageSize);
    const gap = this.fs(6);
    const cardW = (m.contentW - gap * (columns - 1)) / columns;
    const rows = Math.ceil(pageSize / columns);
    const footerH = this.fs(34);
    const cardH = Math.max(this.fs(46), Math.min(this.fs(88), (m.availH - y - footerH - gap * (rows - 1) - m.margin) / rows));

    pageItems.forEach((item, position) => {
      const col = position % columns;
      const row = Math.floor(position / columns);
      const x = m.margin + col * (cardW + gap);
      const cardY = y + row * (cardH + gap);
      this.panel(x, cardY, cardW, cardH, item.owned ? 0x1c2a24 : PANEL);
      this.text(x + this.fs(8), cardY + this.fs(5), item.title, {
        fontSize: `${this.fs(11)}px`,
        fontStyle: "bold",
        color: item.owned ? "#86efac" : INK,
        wordWrap: { width: cardW - this.fs(16) },
      });
      const detailChars = Math.max(18, Math.floor((cardW - this.fs(16)) / (this.fs(9) * 0.56)));
      const detail = item.detail.length > detailChars * 2 ? `${item.detail.slice(0, detailChars * 2 - 1)}\u2026` : item.detail;
      this.text(x + this.fs(8), cardY + this.fs(20), detail, {
        fontSize: `${this.fs(9)}px`,
        color: MUTED,
        wordWrap: { width: cardW - this.fs(16) },
      });
      this.button(
        x + cardW - this.fs(78),
        cardY + cardH - this.fs(26),
        this.fs(70),
        this.fs(20),
        item.owned ? "Owned" : `${item.cost} gold`,
        () => {
          if (item.disabled) return;
          item.buy();
          this.render();
        },
        { variant: item.disabled ? "ghost" : "primary", disabled: item.disabled, small: true },
      );
    });

    /* Footer: paging + next fight. */
    const footerY = Math.min(y + rows * (cardH + gap) + this.fs(4), m.availH - footerH);
    if (pages > 1) {
      const navW = this.fs(30);
      this.button(m.margin, footerY, navW, this.fs(26), "\u2190", () => {
        this.shopPage = Math.max(0, this.shopPage - 1);
        this.render();
      }, { small: true, disabled: this.shopPage === 0 });
      this.text(m.margin + navW + this.fs(6), footerY + this.fs(7), `${this.shopPage + 1}/${pages}`, {
        fontSize: `${this.fs(10)}px`,
        color: MUTED,
      });
      this.button(m.margin + navW + this.fs(42), footerY, navW, this.fs(26), "\u2192", () => {
        this.shopPage = Math.min(pages - 1, this.shopPage + 1);
        this.render();
      }, { small: true, disabled: this.shopPage >= pages - 1 });
    }
    this.button(m.margin + m.contentW - this.fs(140), footerY, this.fs(140), this.fs(28), "Next fight \u2192", () => {
      this.session.nextFight();
      this.render();
    }, { variant: "primary" });
  }

  private shopItems(state: RunState): ShopItem[] {
    const items: ShopItem[] = [];
    if (state.shopTab === "scribe") {
      for (let value = 1; value <= 6; value += 1) {
        const face = state.faces[value];
        if (!face) continue;
        items.push({
          key: `face${value}`,
          title: `Face ${value}`,
          detail: `${face.str} STR \u00b7 ${face.acc} ACC \u00b7 ${face.gold} gold. Needs a die showing ${value}.`,
          cost: previewCost(state, faceCost(value)),
          disabled: !canBuyFace(state, value),
          buy: () => this.session.buyFace(value),
        });
      }
    } else if (state.shopTab === "apothecary") {
      COMBOS.forEach((combo, index) => {
        const bonus = state.combos[index] ?? { str: 0, acc: 0, gold: 0 };
        items.push({
          key: `combo${index}`,
          title: combo.name,
          detail: `${combo.need} \u00b7 ${bonus.str} STR \u00b7 ${bonus.acc} ACC \u00b7 ${bonus.gold} gold.`,
          cost: previewCost(state, comboCost(index)),
          disabled: !canBuyCombo(state, index),
          buy: () => this.session.buyCombo(index),
        });
      });
      for (const potion of POTIONS) {
        items.push({
          key: `potion:${potion.id}`,
          title: potion.name,
          detail: potion.text,
          cost: previewCost(state, potion.cost),
          disabled: !canBuyPotion(state, potion.id),
          buy: () => this.session.buyPotion(potion.id),
        });
      }
    } else {
      for (const item of EQUIPMENT) {
        const owned = state.equipment.includes(item.id);
        items.push({
          key: `equip:${item.id}`,
          title: item.name,
          detail: item.text,
          cost: previewCost(state, item.cost),
          owned,
          disabled: owned || !canBuyEquipment(state, item.id),
          buy: () => this.session.buyEquipment(item.id),
        });
      }
    }
    return items;
  }

  /* ----------------------------------- end --------------------------------- */

  private renderEnd(state: RunState): void {
    const m = this.metrics();
    let y = m.margin + this.fs(6);
    const campaignDone = state.cleared >= CAMPAIGN_LEVELS;
    this.text(m.margin, y, state.won ? "QUEST COMPLETE" : "RUN OVER", {
      fontSize: `${this.fs(m.compact ? 22 : 28)}px`,
      fontStyle: "bold",
      color: state.won ? "#86efac" : "#fca5a5",
    });
    y += this.fs(m.compact ? 32 : 40);
    this.text(m.margin, y, state.won ? (campaignDone ? "All 100 handcrafted levels cleared. Endless 101+ is open." : "The adventure continues.") : "A boss ended this run. Try another hero or build.", {
      fontSize: `${this.fs(11)}px`,
      color: MUTED,
      wordWrap: { width: m.contentW },
    });
    y += this.fs(m.compact ? 40 : 34);

    const stats = [
      `Levels cleared: ${state.cleared}`,
      `Gold: ${state.gold}`,
      `Best score: ${this.session.best}`,
      `Last score: ${state.lastScore}`,
    ];
    stats.forEach((line) => {
      this.text(m.margin, y, line, { fontSize: `${this.fs(11)}px`, color: INK });
      y += this.fs(17);
    });
    y += this.fs(8);

    if (state.won) {
      this.button(m.margin, y, this.fs(160), this.fs(32), "Continue to 101+", () => {
        this.session.continueEndless();
        this.render();
      }, { variant: "primary" });
      y += this.fs(40);
    }
    this.button(m.margin, y, this.fs(160), this.fs(32), "New quest", () => this.restartRun(), {
      variant: state.won ? "plain" : "primary",
    });
    y += this.fs(44);

    const logH = Math.max(this.fs(40), m.availH - y - m.margin);
    this.panel(m.margin, y, m.contentW, logH, PANEL_SOFT);
    const lines = state.log.slice(0, Math.max(1, Math.floor((logH - this.fs(8)) / this.fs(13))));
    lines.forEach((line, index) => {
      this.text(m.margin + this.fs(8), y + this.fs(5) + index * this.fs(13), line, {
        fontSize: `${this.fs(9)}px`,
        color: index === 0 ? INK : MUTED,
      });
    });
  }

  private handleRunEnd(summary: RunSummary): void {
    this.lastSummary = summary;
    this.render();
    const lines = [
      `${summary.endless ? `Endless ${this.session.run?.levelNum ?? "101+"}` : `Level ${this.session.run?.levelNum ?? 1}`} \u00b7 ${summary.cleared} cleared \u00b7 ${summary.gold} gold \u00b7 best ${summary.best}.`,
    ];
    if (summary.campaignComplete) lines.push("All 100 campaign levels were cleared.");
    if (summary.score > 0) lines.push(`Last fight score: ${summary.score}.`);
    this.shell.showDialog("result", {
      title: summary.won ? "Quest complete!" : "Run over",
      body: lines.join(" "),
      actions: [
        ...(summary.won
          ? [
              {
                label: "Continue to 101+",
                variant: "primary" as const,
                onClick: () => {
                  this.session.continueEndless();
                  this.render();
                },
              },
            ]
          : []),
        {
          label: "New quest",
          onClick: () => {
            this.restartRun();
          },
        },
      ],
    });
  }

  /* --------------------------------- result -------------------------------- */

  get summary(): RunSummary | null {
    return this.lastSummary;
  }
}
