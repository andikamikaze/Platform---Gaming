/*
 * Phaser view for Sword Master. Rules and run state live in logic.ts and
 * session.ts; this file draws the map, combat table and node screens and turns
 * pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  CARDS,
  EVENTS,
  POTIONS,
  RELICS,
  aliveEnemies,
  cardText,
  computeAttack,
  costOf,
  previewInst,
  type CardInstance,
  type Combatant,
  type EnemyState,
  type RunState,
  type SwordHint,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";
import {
  SwordSession,
  type CheatAction,
  type CheatToggle,
  type SwordResult,
} from "./session";

const W = 960;
const H = 640;

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PANEL = tokenColor("color-surface", "dark") ?? 0x171b23;
const PANEL_ALT = tokenColor("color-surface-muted", "dark") ?? 0x222833;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark") || "#e8ecf3";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";
const PRIMARY = tokenColor("color-primary", "dark") ?? 0x7aa7ff;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const WARNING = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xff6b6b;
const MUTED_COLOR = tokenColor("color-text-muted", "dark") ?? 0x9aa4b5;
const INK_COLOR = tokenColor("color-bg", "dark") ?? 0x0f1218;
const PRIMARY_TEXT = tokenValue("color-primary", "dark") || "#7aa7ff";
const SUCCESS_TEXT = tokenValue("color-success", "dark") || "#3ecf8e";
const WARNING_TEXT = tokenValue("color-warning", "dark") || "#f0b357";
const DANGER_TEXT = tokenValue("color-danger", "dark") || "#ff6b6b";
const INK = "#0f1218";
const CARD_INK = "#c9d2e0";
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
const MONO = "Consolas, ui-monospace, SFMono-Regular, monospace";

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

interface TextOptions {
  bold?: boolean;
  wrap?: number;
  align?: "left" | "center" | "right";
  ox?: number;
  oy?: number;
  mono?: boolean;
}

interface ButtonOptions {
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  focused?: boolean;
  size?: number;
}

interface CardOptions {
  playable?: boolean;
  focused?: boolean;
  hinted?: boolean;
  onClick?: () => void;
  footer?: string;
}

export interface SwordMasterSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const POTION_GLYPH: Record<string, string> = {
  heal: "+",
  block: "\u25a3",
  strength: "\u2191",
  fire: "\u2739",
  swift: "\u21bb",
};

export class SwordMasterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SwordMasterSceneHooks;
  private readonly session: SwordSession;

  private world: Phaser.GameObjects.Container | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };

  private focus = 0;
  private screenKey = "";
  private hint: SwordHint | null = null;
  private padVisible = false;
  private removeDialogOpen = false;

  constructor(shell: GameShell, hooks: SwordMasterSceneHooks) {
    super("sword-master");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SwordSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.world.add(this.boardLayer);

    this.padVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.removeAllListeners();
    });

    this.layout();
    this.updateHud();
    this.render();
  }

  update(): void {
    this.pollPad();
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
  }

  cheatOn(key: CheatToggle): boolean {
    return this.session.cheatOn(key);
  }

  toggleCheat(key: CheatToggle): boolean {
    const on = this.session.toggleCheat(key);
    this.render();
    return on;
  }

  applyCheatAction(action: CheatAction): void {
    this.session.applyCheatAction(action);
    this.render();
  }

  showHint(): void {
    if (this.isFrozen()) return;
    this.hint = this.session.hint();
    this.render();
  }

  openLevels(): void {
    this.shell.showDialog("levels", { title: "Levels", wide: true, body: this.buildLevelSelect() });
  }

  /* -------------------------------- lifecycle ------------------------------ */

  private resetView(): void {
    this.screenKey = "";
    this.focus = 0;
    this.hint = null;
    this.render();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private closeDialogs(): void {
    for (const name of ["help", "cheats", "levels", "result", "remove", "smith"]) {
      this.shell.hideDialog(name);
    }
    this.removeDialogOpen = false;
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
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

  /* ---------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.input.mouse?.disableContextMenu();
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
    if (event.code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen()) this.restartLevel();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      if (!this.isFrozen()) this.openLevels();
      return;
    }
    if (this.isFrozen()) return;

    const run = this.session.run;
    if (!run) {
      if (event.code === "ArrowLeft" || event.code === "ArrowRight") this.moveFocus(event.code === "ArrowLeft" ? -1 : 1);
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.confirm();
      }
      return;
    }

    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.moveFocus(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.moveFocus(1);
      return;
    }
    if (run.screen === "combat" && run.combat) {
      if (event.code === "ArrowUp" || event.code === "ArrowDown") {
        event.preventDefault();
        const alive = aliveEnemies(run.combat).length;
        if (alive > 0) {
          run.combat.target =
            (run.combat.target + (event.code === "ArrowDown" ? 1 : alive - 1)) % alive;
          this.render();
        }
        return;
      }
      if (event.code === "KeyE" || event.code === "Enter") {
        event.preventDefault();
        this.act(() => this.session.endTurn());
        return;
      }
      if (event.code === "KeyZ") return this.drinkPotion(0);
      if (event.code === "KeyX") return this.drinkPotion(1);
      if (event.code === "KeyV") return this.drinkPotion(2);
      const digit = /^Digit([1-9])$/.exec(event.code);
      if (digit) {
        const index = Number(digit[1]) - 1;
        const uid = run.combat.hand[index];
        if (uid !== undefined) this.act(() => this.session.playCard(uid));
        return;
      }
      if (event.code === "Space") {
        event.preventDefault();
        this.confirm();
        return;
      }
    } else {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.confirm();
        return;
      }
      if (run.screen === "reward") {
        const digit = /^Digit([1-3])$/.exec(event.code);
        if (digit) this.act(() => this.session.chooseReward(Number(digit[1]) - 1));
      }
      if (run.screen === "rest") {
        if (event.code === "Digit1") this.act(() => this.session.restHeal());
        if (event.code === "Digit2") this.openSmith();
      }
      if (run.screen === "event" && run.event) {
        const digit = /^Digit([1-9])$/.exec(event.code);
        if (digit) this.act(() => this.session.eventChoice(Number(digit[1]) - 1));
      }
    }
  }

  private pollPad(): void {
    if (this.isFrozen()) return;
    const seat = this.shell.getActiveSeat();
    if (this.shell.consumePress(seat, "left") || this.shell.consumePress(seat, "up")) this.moveFocus(-1);
    if (this.shell.consumePress(seat, "right") || this.shell.consumePress(seat, "down")) this.moveFocus(1);
    if (this.shell.consumePress(seat, "play")) this.confirm();
    if (this.shell.consumePress(seat, "end")) this.act(() => this.session.endTurn());
    if (this.shell.consumePress(seat, "hint")) this.showHint();
    if (this.shell.consumePress(seat, "potion")) this.drinkPotion(this.firstPotion());
    if (this.shell.consumePress(seat, "levels")) this.openLevels();
  }

  private firstPotion(): number {
    const potions = this.session.run?.potions ?? [];
    const index = potions.findIndex((id) => Boolean(id));
    return index >= 0 ? index : 0;
  }

  private drinkPotion(slot: number): void {
    const run = this.session.run;
    if (!run?.combat || !run.potions[slot]) return;
    this.act(() => this.session.usePotion(slot));
  }

  private moveFocus(delta: number): void {
    const count = this.focusCount();
    if (count <= 0) return;
    this.focus = (this.focus + delta + count) % count;
    this.render();
  }

  private focusCount(): number {
    const run = this.session.run;
    if (!run) return this.session.unlocked > 1 ? 2 : 1;
    switch (run.screen) {
      case "map":
        return 1;
      case "combat":
        return run.combat?.hand.length ?? 0;
      case "reward":
        return run.reward ? 4 : 1;
      case "shop":
        return 8;
      case "rest":
        return 2;
      case "event":
        return run.event?.done ? 1 : (EVENTS[run.event?.idx ?? 0]?.choices.length ?? 1);
      default:
        return 1;
    }
  }

  private confirm(): void {
    const run = this.session.run;
    if (!run) {
      if (this.focus === 1 && this.session.unlocked > 1) this.act(() => this.session.continueRun());
      else this.act(() => this.session.start(this.session.asc, 1));
      return;
    }
    switch (run.screen) {
      case "map":
        this.act(() => this.session.enterLevel());
        break;
      case "combat": {
        const uid = run.combat?.hand[this.focus];
        if (uid !== undefined) this.act(() => this.session.playCard(uid));
        break;
      }
      case "reward":
        this.act(() => this.session.chooseReward(this.focus >= 3 ? -1 : this.focus));
        break;
      case "shop":
        this.confirmShop(this.focus);
        break;
      case "rest":
        if (this.focus === 1) this.openSmith();
        else this.act(() => this.session.restHeal());
        break;
      case "event":
        if (run.event?.done) this.act(() => this.session.leaveEvent());
        else this.act(() => this.session.eventChoice(this.focus));
        break;
      case "over":
        this.act(() => this.session.continueRun());
        break;
      case "win":
        this.act(() => this.session.continueEndless());
        break;
      default:
        break;
    }
  }

  private confirmShop(index: number): void {
    if (index <= 2) this.act(() => this.session.buy("card", index));
    else if (index === 3) this.act(() => this.session.buy("relic", 0));
    else if (index === 4 || index === 5) this.act(() => this.session.buy("pot", index - 4));
    else if (index === 6) this.act(() => this.session.buy("remove", 0));
    else this.act(() => this.session.leaveShop());
  }

  private act(action: () => void): void {
    action();
    this.hint = null;
    this.render();
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const scale = Math.max(0.1, Math.min(width / W, height / H));
    this.metrics = {
      scale,
      originX: (width - W * scale) / 2,
      originY: (height - H * scale) / 2,
    };
    this.world?.setScale(scale);
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.render();
  }

  /* -------------------------------- rendering ------------------------------ */

  private render(): void {
    const layer = this.boardLayer;
    if (!layer) return;
    const run = this.session.run;
    const key = !run ? "start" : run.removeMode ? "remove" : `${run.screen}:${run.level}`;
    if (key !== this.screenKey) {
      this.screenKey = key;
      this.focus = 0;
    }
    this.focus = Math.max(0, Math.min(this.focus, Math.max(0, this.focusCount() - 1)));
    layer.removeAll(true);

    this.rect(0, 0, W, H, BACKGROUND, undefined, 0);
    if (!run) {
      this.renderStart();
    } else if (run.removeMode) {
      this.renderRemoveBackdrop(run);
    } else {
      switch (run.screen) {
        case "map":
          this.renderMap(run);
          break;
        case "combat":
          this.renderCombat(run);
          break;
        case "reward":
          this.renderReward(run);
          break;
        case "shop":
          this.renderShop(run);
          break;
        case "rest":
          this.renderRest(run);
          break;
        case "event":
          this.renderEvent(run);
          break;
        case "over":
          this.renderEnd(run, false);
          break;
        case "win":
          this.renderEnd(run, true);
          break;
        default:
          this.renderStart();
          break;
      }
    }
    this.syncRemoveDialog();
    if (this.hint && (!run || run.screen !== "combat")) this.drawHintPill();
  }

  private drawHintPill(): void {
    if (!this.hint) return;
    this.rect(16, 12, 310, 30, PANEL_ALT, WARNING, 8);
    this.text(28, 27, this.hint.text, 10, WARNING_TEXT, {
      bold: true,
      oy: 0.5,
      wrap: 288,
    });
  }

  /* --------------------------------- start --------------------------------- */

  private renderStart(): void {
    this.text(W / 2, 84, "SWORD MASTER", 46, TEXT, { bold: true, align: "center", ox: 0.5 });
    this.text(W / 2, 140, "A minimalist deckbuilding roguelike", 16, MUTED, {
      align: "center",
      ox: 0.5,
    });
    const best = this.session.bestLevel;
    const bestText = best
      ? `Best: Level ${best}${best > CAMPAIGN_LEVELS ? " (Endless)" : ""}`
      : "No record yet";
    this.text(W / 2, 176, `${bestText} \u00b7 Unlocked ${this.session.unlocked}/${CAMPAIGN_LEVELS}`, 13, MUTED, {
      align: "center",
      ox: 0.5,
    });

    this.text(W / 2 - 90, 238, "Ascension", 13, MUTED, { bold: true, align: "right", ox: 1, oy: 0.5 });
    for (let asc = 0; asc <= 5; asc += 1) {
      const x = W / 2 - 64 + asc * 46;
      this.button(x, 222, 40, 32, String(asc), () => {
        this.session.setAsc(asc);
        this.render();
      }, {
        variant: asc === this.session.asc ? "primary" : "ghost",
        focused: asc === this.session.asc,
        size: 13,
      });
    }
    this.text(W / 2, 272, "Ascension raises enemy HP and damage; 5 also cuts your max HP.", 11, MUTED, {
      align: "center",
      ox: 0.5,
    });

    this.button(W / 2 - 150, 320, 300, 54, "New run (L1)", () => {
      this.act(() => this.session.start(this.session.asc, 1));
    }, { variant: "primary", focused: this.focus === 0, size: 17 });

    if (this.session.unlocked > 1) {
      this.button(W / 2 - 150, 390, 300, 46, `Continue L${this.session.unlocked}`, () => {
        this.act(() => this.session.continueRun());
      }, { focused: this.focus === 1, size: 15 });
    }

    this.text(
      W / 2,
      492,
      "Climb 100 handcrafted levels, then endless 101+. Fight, shop, rest and take events.",
      12,
      MUTED,
      { align: "center", ox: 0.5, wrap: 700 },
    );
    this.text(
      W / 2,
      552,
      "Enter start \u00b7 H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 I hint \u00b7 L levels",
      11,
      MUTED,
      { align: "center", ox: 0.5, mono: true },
    );
  }

  /* ---------------------------------- map ---------------------------------- */

  private renderMap(run: RunState): void {
    const def = levelConfig(run.level);
    const type = def.type.charAt(0).toUpperCase() + def.type.slice(1);
    this.text(W / 2, 34, `LEVEL ${run.level}${run.level > CAMPAIGN_LEVELS ? " \u00b7 ENDLESS" : ` / ${CAMPAIGN_LEVELS}`}`, 22, TEXT, {
      bold: true,
      align: "center",
      ox: 0.5,
    });
    this.text(W / 2, 66, `Act ${def.act} \u00b7 ${type}`, 13, MUTED, { align: "center", ox: 0.5 });

    const start = Math.max(1, run.level - 2);
    const count = 9;
    const rowH = 50;
    const top = 104;
    const centerX = W / 2 - 60;
    const icons: Record<string, string> = { fight: "\u2694", elite: "\u2605", rest: "\u2302", shop: "$", event: "?", boss: "\u2620" };
    for (let i = 0; i < count; i += 1) {
      const level = start + i;
      const data = levelConfig(level);
      const y = top + i * rowH;
      const done = level < run.level;
      const open = level === run.level;
      if (i < count - 1) {
        const edge = this.add.graphics();
        edge.lineStyle(2, open ? PRIMARY : BORDER, open ? 1 : 0.6);
        edge.lineBetween(centerX, y + 17, centerX, y + rowH - 17);
        this.boardLayer?.add(edge);
      }
      const disc = this.add.graphics();
      disc.fillStyle(open ? PANEL_ALT : done ? PANEL : BACKGROUND, 1);
      disc.fillCircle(centerX, y, 17);
      disc.lineStyle(open ? 3 : 2, open ? PRIMARY : done ? MUTED_COLOR : BORDER, 1);
      disc.strokeCircle(centerX, y, 17);
      this.boardLayer?.add(disc);
      this.text(centerX, y + 1, icons[data.type] ?? "\u2694", 16, open ? TEXT : done ? MUTED : MUTED, {
        align: "center",
        ox: 0.5,
        oy: 0.5,
      });
      this.text(centerX + 30, y - 10, `L${level}`, 13, open ? TEXT : MUTED, { bold: open });
      const label = data.type.charAt(0).toUpperCase() + data.type.slice(1);
      this.text(centerX + 30, y + 4, `${label}${level > CAMPAIGN_LEVELS ? " \u00b7 Endless" : ""}`, 10, MUTED);
      if (open) {
        this.zone(centerX - 22, y - 22, 320, 44, () => this.act(() => this.session.enterLevel()));
      }
    }

    this.button(W / 2 - 140, 570, 280, 44, `Enter Level ${run.level}`, () => {
      this.act(() => this.session.enterLevel());
    }, { variant: "primary", focused: true, size: 15 });
    this.text(W / 2, 626, `Cleared: ${Math.max(0, run.level - 1)} \u00b7 Unlocked: ${this.session.unlocked} \u00b7 Best: ${this.session.bestLabel}`, 11, MUTED, {
      align: "center",
      ox: 0.5,
    });
  }

  /* -------------------------------- combat --------------------------------- */

  private renderCombat(run: RunState): void {
    const combat = run.combat;
    if (!combat) return;

    const alive = aliveEnemies(combat);
    const target = alive[Math.min(combat.target, Math.max(0, alive.length - 1))];
    const count = Math.max(1, combat.enemies.length);
    const gap = 12;
    const enemyW = Math.min(230, (W - 60 - gap * (count - 1)) / count);
    const enemyH = 132;
    const totalW = count * enemyW + (count - 1) * gap;
    const startX = (W - totalW) / 2;
    combat.enemies.forEach((enemy, index) => {
      const x = startX + index * (enemyW + gap);
      const highlighted = (enemy === target && enemy.hp > 0) || this.hint?.enemyIndex === index;
      this.enemyView(enemy, x, 14, enemyW, enemyH, highlighted, combat.p, () => {
        const aliveIndex = alive.indexOf(enemy);
        if (aliveIndex >= 0) {
          combat.target = aliveIndex;
          this.render();
        }
      });
    });

    this.rect(24, 158, W - 48, 78, PANEL, BORDER, 12);
    this.text(40, 168, "YOU", 13, TEXT, { bold: true });
    this.hpBar(88, 172, 240, 10, combat.p.hp, combat.p.maxHp, DANGER);
    this.text(336, 168, `${Math.max(0, combat.p.hp)}/${combat.p.maxHp}`, 12, TEXT, { bold: true, mono: true });
    this.text(40, 190, this.statLine(combat.p) || "No status", 10, MUTED);
    this.text(40, 208, `ENERGY`, 10, MUTED, { bold: true });
    this.text(96, 200, `${combat.energy}/${combat.maxEnergy}`, 20, PRIMARY_TEXT, { bold: true, mono: true });
    this.text(196, 208, `Turn ${combat.turn}`, 10, MUTED);

    run.potions.forEach((id, slot) => {
      const x = 280 + slot * 48;
      const y = 198;
      const disc = this.add.graphics();
      disc.fillStyle(id ? PANEL_ALT : PANEL, 1);
      disc.fillCircle(x, y, 17);
      disc.lineStyle(1.5, id ? SUCCESS : BORDER, 1);
      disc.strokeCircle(x, y, 17);
      this.boardLayer?.add(disc);
      this.text(x, y + 1, id ? POTION_GLYPH[id] ?? "\u25cf" : "\u25cb", 15, id ? SUCCESS_TEXT : MUTED, {
        bold: true,
        align: "center",
        ox: 0.5,
        oy: 0.5,
      });
      this.text(x, y + 24, ["Z", "X", "V"][slot] ?? "", 8, MUTED, { align: "center", ox: 0.5 });
      if (id) this.zone(x - 19, y - 19, 38, 38, () => this.drinkPotion(slot));
    });

    const hand = combat.hand;
    const perRow = 7;
    const rows = Math.max(1, Math.ceil(hand.length / perRow));
    const cardH = rows > 1 ? 122 : 158;
    const cardGap = 8;
    const cardW = Math.min(132, (W - 48 - cardGap * (perRow - 1)) / perRow);
    const handTop = 248;
    hand.forEach((uid, index) => {
      const inst = combat.byId[uid];
      if (!inst) return;
      const row = Math.floor(index / perRow);
      const column = index % perRow;
      const inRow = Math.min(perRow, hand.length - row * perRow);
      const rowW = inRow * cardW + (inRow - 1) * cardGap;
      const x = (W - rowW) / 2 + column * (cardW + cardGap);
      const y = handTop + row * (cardH + 8);
      const cost = CARDS[inst.id].cost === -1 ? combat.energy : costOf(inst);
      const playable = combat.phase === "player" && (CARDS[inst.id].cost === -1 ? combat.energy > 0 : cost <= combat.energy);
      this.cardView(inst, x, y, cardW, cardH, {
        playable,
        focused: index === this.focus,
        hinted: this.hint?.cardUid === uid,
        onClick: () => this.act(() => this.session.playCard(uid)),
      });
    });
    if (hand.length === 0) {
      this.text(W / 2, handTop + 40, "No cards in hand.", 13, MUTED, { align: "center", ox: 0.5 });
    }

    this.text(32, 570, `Draw ${combat.draw.length}`, 11, MUTED, { mono: true });
    this.text(120, 570, `Discard ${combat.discard.length}`, 11, MUTED, { mono: true });
    this.text(228, 570, `Exhaust ${combat.exhaust.length}`, 11, MUTED, { mono: true });
    this.button(W - 200, 558, 168, 42, "End turn (E)", () => {
      this.act(() => this.session.endTurn());
    }, { variant: "primary", focused: this.focus >= hand.length, size: 14 });

    const log = this.hint?.text || combat.log || "Play cards, then end the turn.";
    this.text(W / 2, 612, log, 11, this.hint ? WARNING_TEXT : MUTED, {
      align: "center",
      ox: 0.5,
      wrap: 880,
    });
  }

  private enemyView(enemy: EnemyState, x: number, y: number, w: number, h: number, targeted: boolean, player: Combatant, onClick: () => void): void {
    const dead = enemy.hp <= 0;
    this.rect(x, y, w, h, dead ? BACKGROUND : PANEL, targeted ? DANGER : BORDER, 12, dead ? 0.5 : 1);
    this.text(x + 10, y + 8, enemy.name, 13, dead ? MUTED : TEXT, { bold: true, wrap: w - 20 });
    this.text(x + 10, y + 26, dead ? "\u2014" : this.intentText(enemy, player), 12, dead ? MUTED : DANGER_TEXT, {
      bold: true,
      mono: true,
    });
    this.hpBar(x + 10, y + 48, w - 20, 8, enemy.hp, enemy.maxHp, DANGER);
    this.text(x + 10, y + 60, `${Math.max(0, enemy.hp)}/${enemy.maxHp}`, 10, MUTED, { mono: true });
    const stats = this.statLine(enemy);
    this.text(x + 10, y + 80, stats || "No status", 9, MUTED, { wrap: w - 20 });
    if (!dead) this.zone(x, y, w, h, onClick);
  }

  private intentText(enemy: EnemyState, player: Combatant): string {
    const move = enemy.intent;
    if (move[0] === "atk") {
      const value = computeAttack(enemy.dmg * move[1], enemy.weak > 0, player.vuln > 0) + enemy.str;
      return `ATK ${value}${move[1] > 1 ? ` \u00d7${move[1]}` : ""}`;
    }
    if (move[0] === "block") return `BLK ${move[1]}`;
    return "BUFF";
  }

  private statLine(unit: Combatant): string {
    const parts: string[] = [];
    if (unit.block) parts.push(`BLK ${unit.block}`);
    if (unit.str) parts.push(`STR ${unit.str}`);
    if (unit.vuln) parts.push(`VULN ${unit.vuln}`);
    if (unit.weak) parts.push(`WEAK ${unit.weak}`);
    if (unit.poison) parts.push(`PSN ${unit.poison}`);
    if (unit.metal) parts.push(`METAL ${unit.metal}`);
    if (unit.demon) parts.push(`DEMON ${unit.demon}`);
    return parts.join(" \u00b7 ");
  }

  /* -------------------------------- reward --------------------------------- */

  private renderReward(run: RunState): void {
    const reward = run.reward;
    if (!reward) return;
    const title = reward.kind === "boss" ? "Boss slain" : reward.kind === "elite" ? "Elite slain" : "Victory";
    this.text(W / 2, 40, title, 28, TEXT, { bold: true, align: "center", ox: 0.5 });
    const relic = reward.relic ? ` \u00b7 relic: ${RELICS[reward.relic].name}` : "";
    this.text(W / 2, 80, `+${reward.gold} gold${relic}`, 14, SUCCESS_TEXT, { align: "center", ox: 0.5 });
    this.text(W / 2, 110, "Add a card (or skip)", 12, MUTED, { align: "center", ox: 0.5 });

    const gap = 24;
    const cardW = 200;
    const cardH = 260;
    const total = reward.cards.length * cardW + (reward.cards.length - 1) * gap;
    const startX = (W - total) / 2;
    reward.cards.forEach((id, index) => {
      this.cardView(previewInst(id), startX + index * (cardW + gap), 146, cardW, cardH, {
        playable: !reward.picked,
        focused: this.focus === index,
        onClick: () => this.act(() => this.session.chooseReward(index)),
      });
    });
    this.button(W / 2 - 90, 444, 180, 42, "Skip card", () => {
      this.act(() => this.session.chooseReward(-1));
    }, { focused: this.focus === 3, size: 14 });

    this.text(W / 2, 530, `Level ${reward.level}${reward.level > CAMPAIGN_LEVELS ? " (Endless)" : ""} cleared.`, 12, MUTED, {
      align: "center",
      ox: 0.5,
    });
  }

  /* --------------------------------- shop ---------------------------------- */

  private renderShop(run: RunState): void {
    const shop = run.shop;
    if (!shop) return;
    this.text(W / 2, 30, "Shop", 26, TEXT, { bold: true, align: "center", ox: 0.5 });
    this.text(W / 2, 62, `Gold: ${this.session.cheatOn("gold") ? "\u221e" : run.gold}`, 14, WARNING_TEXT, {
      align: "center",
      ox: 0.5,
    });

    const gap = 20;
    const cardW = 190;
    const cardH = 220;
    const total = shop.cards.length * cardW + (shop.cards.length - 1) * gap;
    const startX = (W - total) / 2;
    shop.cards.forEach((item, index) => {
      const affordable = this.session.cheatOn("gold") || run.gold >= item.price;
      const inst = previewInst(item.id);
      this.cardView(inst, startX + index * (cardW + gap), 92, cardW, cardH, {
        playable: !item.sold && affordable,
        focused: this.focus === index,
        footer: item.sold ? "SOLD" : `${item.price}g`,
        onClick: () => this.act(() => this.session.buy("card", index)),
      });
    });

    const rowY = 342;
    const relic = shop.relic;
    this.button(60, rowY, 300, 40, relic ? `${RELICS[relic.id].name} \u2014 ${relic.sold ? "SOLD" : `${relic.price}g`}` : "No relic", () => {
      this.act(() => this.session.buy("relic", 0));
    }, {
      variant: "ghost",
      disabled: !relic || Boolean(relic.sold) || (!this.session.cheatOn("gold") && run.gold < (relic?.price ?? 0)),
      focused: this.focus === 3,
      size: 12,
    });

    shop.pots.forEach((item, index) => {
      this.button(380 + index * 220, rowY, 210, 40, `${POTIONS[item.id].name} \u2014 ${item.sold ? "SOLD" : `${item.price}g`}`, () => {
        this.act(() => this.session.buy("pot", index));
      }, {
        disabled: Boolean(item.sold) || (!this.session.cheatOn("gold") && run.gold < item.price),
        focused: this.focus === 4 + index,
        size: 12,
      });
    });

    this.button(60, 400, 250, 40, `Remove a card \u2014 ${shop.removed ? "SOLD" : `${shop.removePrice}g`}`, () => {
      this.act(() => this.session.buy("remove", 0));
    }, {
      disabled: shop.removed || (!this.session.cheatOn("gold") && run.gold < shop.removePrice),
      focused: this.focus === 6,
      size: 12,
    });

    this.button(W / 2 - 90, 480, 180, 44, "Leave", () => {
      this.act(() => this.session.leaveShop());
    }, { variant: "primary", focused: this.focus === 7, size: 15 });

    this.text(W / 2, 552, "Buy cards, relics and potions \u2014 or pay to remove a card.", 12, MUTED, {
      align: "center",
      ox: 0.5,
    });
  }

  /* --------------------------------- rest ---------------------------------- */

  private renderRest(run: RunState): void {
    const rest = run.rest;
    const basePct = rest?.healPct ?? 0.3;
    const pct = Math.round((run.asc >= 3 ? Math.min(basePct, 0.25) : basePct) * 100);
    this.text(W / 2, 70, "Rest Site", 30, TEXT, { bold: true, align: "center", ox: 0.5 });
    this.text(W / 2, 116, `HP ${Math.max(0, run.hp)}/${run.maxHp}`, 14, MUTED, { align: "center", ox: 0.5 });
    this.button(W / 2 - 220, 240, 200, 96, `Rest\n(heal ${pct}%)`, () => {
      this.act(() => this.session.restHeal());
    }, { variant: "primary", focused: this.focus === 0, size: 16 });
    this.button(W / 2 + 20, 240, 200, 96, "Smith\n(upgrade a card)", () => {
      this.openSmith();
    }, { focused: this.focus === 1, size: 16 });
    this.text(W / 2, 400, "Rest heals; Smith upgrades one card in your deck.", 12, MUTED, {
      align: "center",
      ox: 0.5,
    });
  }

  private openSmith(): void {
    const run = this.session.run;
    if (!run) return;
    const upgradeable = run.deck.filter((card) => !card.up);
    const body = h(
      "div",
      { class: "shell-cheats" },
      ...(upgradeable.length
        ? upgradeable.map((card) =>
            h(
              "button",
              {
                class: "shell-button",
                type: "button",
                onclick: () => {
                  this.shell.hideDialog("smith");
                  this.act(() => this.session.smith(card.uid));
                },
              },
              `${CARDS[card.id].name} \u2192 ${CARDS[card.id].name}+`,
            ),
          )
        : [h("p", { text: "Every card is already upgraded." })]),
    );
    this.shell.showDialog("smith", {
      title: "Smith",
      body,
      actions: [{ label: "Back" }],
    });
  }

  /* --------------------------------- event --------------------------------- */

  private renderEvent(run: RunState): void {
    const event = run.event;
    if (!event) return;
    const data = EVENTS[event.idx];
    this.text(W / 2, 90, data?.title ?? "Event", 30, TEXT, { bold: true, align: "center", ox: 0.5 });
    if (event.done) {
      this.text(W / 2, 200, event.msg, 15, SUCCESS_TEXT, { align: "center", ox: 0.5, wrap: 640 });
      this.button(W / 2 - 90, 300, 180, 44, "Continue", () => {
        this.act(() => this.session.leaveEvent());
      }, { variant: "primary", focused: true, size: 15 });
      return;
    }
    const choices = data?.choices ?? [];
    choices.forEach((choice, index) => {
      this.button(W / 2 - 220, 190 + index * 62, 440, 48, choice.label, () => {
        this.act(() => this.session.eventChoice(index));
      }, { focused: this.focus === index, size: 14 });
    });
  }

  /* --------------------------------- remove -------------------------------- */

  private renderRemoveBackdrop(run: RunState): void {
    this.text(W / 2, 60, "Remove a card", 28, TEXT, { bold: true, align: "center", ox: 0.5 });
    this.text(W / 2, 100, "Choose a card to remove from your deck.", 13, MUTED, {
      align: "center",
      ox: 0.5,
    });
    this.text(W / 2, 160, `Deck: ${run.deck.length} cards`, 14, MUTED, { align: "center", ox: 0.5 });
  }

  private syncRemoveDialog(): void {
    const removing = Boolean(this.session.run?.removeMode);
    if (!removing) {
      if (this.removeDialogOpen) {
        this.removeDialogOpen = false;
        this.shell.hideDialog("remove");
      }
      return;
    }
    // Also reopens when the player dismissed the dialog with its Close button:
    // card removal is a mode, and Cancel is the explicit way out of it.
    if (!this.removeDialogOpen || !this.shell.isDialogOpen("remove")) {
      this.removeDialogOpen = true;
      this.openRemoveDialog();
    }
  }

  private openRemoveDialog(): void {
    const run = this.session.run;
    if (!run) return;
    const body = h(
      "div",
      { class: "shell-cheats" },
      ...run.deck.map((card) =>
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.removeDialogOpen = false;
              this.shell.hideDialog("remove");
              this.act(() => this.session.removeCard(card.uid));
            },
          },
          `${CARDS[card.id].name}${card.up ? "+" : ""} \u2014 ${cardText(card)}`,
        ),
      ),
    );
    this.shell.showDialog("remove", {
      title: "Remove a card",
      wide: true,
      body,
      actions: [
        {
          label: "Cancel",
          onClick: () => {
            this.removeDialogOpen = false;
            this.act(() => this.session.cancelRemove());
          },
        },
      ],
    });
  }

  /* ---------------------------------- end ---------------------------------- */

  private renderEnd(run: RunState, won: boolean): void {
    this.text(W / 2, 120, won ? "VICTORY!" : "DEFEATED", 44, won ? SUCCESS_TEXT : DANGER_TEXT, {
      bold: true,
      align: "center",
      ox: 0.5,
    });
    this.text(
      W / 2,
      190,
      won
        ? `Campaign complete \u2014 level ${CAMPAIGN_LEVELS} cleared.`
        : `Fell at level ${run.level} (Act ${run.act}).`,
      16,
      MUTED,
      { align: "center", ox: 0.5 },
    );
    this.text(W / 2, 224, `Best level: ${this.session.bestLabel}`, 14, MUTED, {
      align: "center",
      ox: 0.5,
    });
    this.button(W / 2 - 150, 300, 300, 46, won ? "Continue into endless" : `Continue L${this.session.unlocked}`, () => {
      this.act(() => (won ? this.session.continueEndless() : this.session.continueRun()));
    }, { variant: "primary", focused: true, size: 15 });
    this.text(W / 2, 400, "The result dialog also offers Levels and a fresh run.", 12, MUTED, {
      align: "center",
      ox: 0.5,
    });
  }

  /* -------------------------------- results -------------------------------- */

  private handleResult(result: SwordResult): void {
    this.render();
    if (result.kind === "lost") {
      const body =
        `Fell at level ${result.level}${result.endless ? " (Endless)" : ""} \u00b7 best level ${result.bestLevel}.` +
        (result.cheated ? " Cheats were used, so this loss did not advance progress." : "");
      this.shell.showDialog("result", {
        title: "Defeated",
        body,
        actions: [
          { label: "Levels", onClick: () => this.openLevels() },
          { label: "New run (L1)", onClick: () => this.act(() => this.session.start(this.session.asc, 1)) },
          {
            label: `Continue L${this.session.unlocked}`,
            variant: "primary",
            onClick: () => this.act(() => this.session.continueRun()),
          },
        ],
      });
      return;
    }
    this.shell.showDialog("result", {
      title: "Campaign complete",
      body: `All ${CAMPAIGN_LEVELS} handcrafted levels cleared! Endless mode 101+ is now open. Best level ${result.bestLevel}.`,
      actions: [
        { label: "Levels", onClick: () => this.openLevels() },
        {
          label: "Continue endless",
          variant: "primary",
          onClick: () => this.act(() => this.session.continueEndless()),
        },
      ],
    });
  }

  /* ------------------------------ level select ----------------------------- */

  private buildLevelSelect(): HTMLElement {
    const wrap = h("div", {});
    const unlocked = this.session.unlocked;
    const current = this.session.run?.level ?? 0;
    const summary = h(
      "p",
      {},
      `Unlocked ${Math.min(unlocked, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}` +
        (unlocked > CAMPAIGN_LEVELS ? ` \u00b7 Endless ${CAMPAIGN_LEVELS + 1}+ open` : "") +
        ` \u00b7 Best ${this.session.bestLabel}`,
    );
    summary.style.cssText = "margin:0 0 10px;font-size:12px;opacity:.8";
    wrap.append(summary);

    const grid = h("div", {});
    grid.style.cssText =
      "display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px;max-height:48vh;overflow:auto;padding:2px";
    for (let index = 1; index <= Math.min(unlocked, CAMPAIGN_LEVELS); index += 1) {
      const def = levelConfig(index);
      const button = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          title: `Level ${index}: ${def.type}`,
          onclick: () => {
            this.shell.hideDialog("levels");
            this.act(() => this.session.goTo(index));
          },
        },
        h("b", { text: String(index) }),
        h("small", { text: index === current ? "current" : def.type }),
      );
      button.style.cssText =
        "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;" +
        "min-height:48px;padding:6px 4px;font-size:11px;line-height:1.1;";
      grid.append(button);
    }
    wrap.append(grid);
    if (unlocked > CAMPAIGN_LEVELS) {
      const endless = h(
        "button",
        {
          class: "shell-button",
          type: "button",
          onclick: () => {
            this.shell.hideDialog("levels");
            this.act(() => this.session.goTo(Math.max(CAMPAIGN_LEVELS + 1, current)));
          },
        },
        `Endless ${Math.max(CAMPAIGN_LEVELS + 1, current)} (generator)`,
      );
      endless.style.cssText = "margin-top:10px;width:100%";
      wrap.append(endless);
    }
    return wrap;
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const run = this.session.run;
    this.shell.setChip("level", this.session.levelChip);
    this.shell.setChip("act", run ? `Act ${run.act}` : "\u2014");
    this.shell.setChip("hp", run ? `${Math.max(0, run.hp)}/${run.maxHp}` : "\u2014");
    this.shell.setChip("gold", run ? (this.session.cheatOn("gold") ? "\u221e" : String(run.gold)) : "\u2014");
    this.shell.setChip("deck", run ? String(run.deck.length) : "\u2014");
    this.shell.setChip("relics", run && run.relics.length ? run.relics.map((id) => RELICS[id].name).join(" \u00b7 ") : "\u2014");
    this.shell.setChip("status", this.session.statusText());
    this.shell.setChip("best", this.session.bestLabel);
  }

  /* -------------------------------- drawing -------------------------------- */

  private rect(x: number, y: number, w: number, h: number, fill: number, stroke?: number, radius = 10, alpha = 1): void {
    const g = this.add.graphics();
    g.fillStyle(fill, alpha);
    if (radius > 0) g.fillRoundedRect(x, y, w, h, radius);
    else g.fillRect(x, y, w, h);
    if (stroke !== undefined) {
      g.lineStyle(1.5, stroke, 1);
      if (radius > 0) g.strokeRoundedRect(x, y, w, h, radius);
      else g.strokeRect(x, y, w, h);
    }
    this.boardLayer?.add(g);
  }

  private text(x: number, y: number, value: string, size = 14, color = TEXT, opts: TextOptions = {}): Phaser.GameObjects.Text {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: opts.mono ? MONO : FONT,
      fontSize: `${size}px`,
      fontStyle: opts.bold ? "bold" : "normal",
      color,
      align: opts.align ?? "left",
    };
    if (opts.wrap) style.wordWrap = { width: opts.wrap };
    const node = this.add.text(x, y, value, style);
    node.setOrigin(opts.ox ?? 0, opts.oy ?? 0);
    this.boardLayer?.add(node);
    return node;
  }

  private button(x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: ButtonOptions = {}): void {
    const disabled = opts.disabled ?? false;
    const variant = opts.variant ?? "ghost";
    const fill = disabled ? PANEL : variant === "primary" ? PRIMARY : variant === "danger" ? DANGER : PANEL_ALT;
    const color = disabled ? MUTED : variant === "primary" ? INK : TEXT;
    this.rect(x, y, w, h, fill, opts.focused ? WARNING : BORDER, 10, disabled ? 0.65 : 1);
    this.text(x + w / 2, y + h / 2, label, opts.size ?? 14, color, {
      bold: true,
      align: "center",
      ox: 0.5,
      oy: 0.5,
    });
    if (!disabled) this.zone(x, y, w, h, onClick);
  }

  private zone(x: number, y: number, w: number, h: number, onClick: () => void): void {
    const z = this.add.zone(x, y, w, h).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    z.on("pointerdown", onClick);
    this.boardLayer?.add(z);
  }

  private hpBar(x: number, y: number, w: number, h: number, value: number, max: number, color: number): void {
    this.rect(x, y, w, h, BORDER, undefined, h / 2);
    const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
    if (pct > 0) this.rect(x, y, w * pct, h, color, undefined, h / 2);
  }

  private cardView(inst: CardInstance, x: number, y: number, w: number, h: number, opts: CardOptions = {}): void {
    const def = CARDS[inst.id];
    const accent = def.type === "attack" ? DANGER : def.type === "skill" ? PRIMARY : WARNING;
    const playable = opts.playable ?? true;
    const edge = opts.focused ? WARNING : opts.hinted ? SUCCESS : playable ? BORDER : BORDER;
    this.rect(x + 2, y + 3, w, h, 0x000000, undefined, 10, 0.35);
    this.rect(x, y, w, h, PANEL, edge, 10, playable ? 1 : 0.55);
    this.rect(x, y, w, 4, accent, undefined, 2, playable ? 1 : 0.5);

    const cost = CARDS[inst.id].cost === -1 ? "X" : String(costOf(inst));
    const disc = this.add.graphics();
    disc.fillStyle(INK_COLOR, 1);
    disc.fillCircle(x + 15, y + 17, 11);
    disc.lineStyle(1.5, accent, 1);
    disc.strokeCircle(x + 15, y + 17, 11);
    this.boardLayer?.add(disc);
    this.text(x + 15, y + 17, cost, 11, TEXT, { bold: true, align: "center", ox: 0.5, oy: 0.5, mono: true });

    this.text(x + 30, y + 8, `${def.name}${inst.up ? "+" : ""}`, 12, playable ? TEXT : MUTED, {
      bold: true,
      wrap: w - 36,
    });
    this.text(x + 8, y + 35, def.type.toUpperCase(), 8, MUTED, { bold: true });
    this.text(x + 8, y + 48, cardText(inst), 9, playable ? CARD_INK : MUTED, {
      wrap: w - 14,
    });
    if (opts.footer) {
      this.text(x + w / 2, y + h - 12, opts.footer, 12, WARNING_TEXT, {
        bold: true,
        align: "center",
        ox: 0.5,
        oy: 0.5,
      });
    }
    if (opts.onClick && playable) this.zone(x, y, w, h, opts.onClick);
  }
}
