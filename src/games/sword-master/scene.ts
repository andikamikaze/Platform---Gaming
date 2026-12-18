/*
 * Phaser view for Sword Master. Rules and run state live in logic.ts and
 * session.ts; this file draws the campaign map, the arena, the card table and
 * the node screens in the project's retro OS 9x pixel style, and turns
 * pointer, keyboard and touch-pad input into actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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
  integerScale,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CARDS,
  EVENTS,
  POTIONS,
  RELICS,
  MAX_LEVEL,
  aliveEnemies,
  cardText,
  computeAttack,
  costOf,
  previewInst,
  type CardInstance,
  type CombatState,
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

const C = cartridge("sword-master");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  sky: C.fieldDeep,
  skyHigh: C.field,
  ground: MIX.brown,
  groundDeep: MIX.deepOlive,
  groundLight: VGA.olive,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  dangerDeep: MIX.deepMaroon,
  reward: C.reward,
  rewardDeep: MIX.deepOlive,
  ok: VGA.green,
  okLight: VGA.lime,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  prop: C.prop,
  gray: VGA.gray,
  purple: VGA.purple,
  deepPurple: MIX.deepPurple,
  night: MIX.night,
} as const;

const TOOLTIP = 0xffffe1;

/* ------------------------------- pixel art -------------------------------- */

const ICON_SWORD = [
  ".....1.....",
  ".....1.....",
  "....121....",
  "....121....",
  "....121....",
  "....121....",
  "....121....",
  "..1111111..",
  ".....3.....",
  ".....3.....",
  "....333....",
] as const;

const ICON_SHIELD = [
  "..1111111..",
  "..1222221..",
  "..1222221..",
  "..1221121..",
  "..1221121..",
  "..1222221..",
  "...12221...",
  "...12221...",
  "....121....",
  "....111....",
] as const;

const ICON_FLAME = [
  ".....1.....",
  "....11.....",
  "....121....",
  "...1221....",
  "...1221....",
  "..122221...",
  "..122221...",
  ".12222221..",
  ".12222221..",
  "..122221...",
  "...11111...",
] as const;

const ICON_COIN = [
  "...11111...",
  "..1222221..",
  ".122111221.",
  ".121111121.",
  ".121111121.",
  ".122111221.",
  "..1222221..",
  "...11111...",
] as const;

const ICON_SKULL = [
  "..1111111..",
  ".111111111.",
  "11111111111",
  "11111111111",
  "11221111221",
  "11221111221",
  "11111111111",
  ".111121111.",
  "..1111111..",
  "...1.1.1...",
] as const;

const ICON_HOME = [
  ".....1.....",
  "....111....",
  "...11111...",
  "..1111111..",
  ".111111111.",
  "11111111111",
  "...11111...",
  "...11111...",
  "...11.11...",
] as const;

const ICON_STAR = [
  ".....1.....",
  ".....1.....",
  "....111....",
  "11111111111",
  ".111111111.",
  "..1111111..",
  "...11111...",
  "..1111111..",
  "..111.111..",
  ".11.....11.",
] as const;

const ICON_QUESTION = [
  "..1111111..",
  ".111111111.",
  ".111...111.",
  ".......111.",
  "......111..",
  ".....111...",
  ".....111...",
  "...........",
  ".....111...",
] as const;

const ICON_BULB = [
  "....111....",
  "..1111111..",
  ".111111111.",
  ".111111111.",
  ".111111111.",
  "..1111111..",
  "....111....",
  "....111....",
  "...11111...",
] as const;

const ICON_CAMP = [
  ".....1.....",
  "....121....",
  "....121....",
  "...1221....",
  "...12221...",
  "..1222221..",
  "..1222221..",
  "...12221...",
  ".1...1...1.",
  "111.111.111",
] as const;

const ICON_ANVIL = [
  "....111....",
  "...11111...",
  "..1111111..",
  ".111111111.",
  "11111111111",
  "...11111...",
  "...11111...",
  "..1111111..",
] as const;

const POTION_HEAL = [
  "...11...",
  "...11...",
  "...11...",
  "11111111",
  "11111111",
  "...11...",
  "...11...",
] as const;

const POTION_BLOCK = [
  ".111111.",
  ".122221.",
  ".122221.",
  ".122221.",
  "..12221.",
  "..12221.",
  "...121..",
  "....1...",
] as const;

const POTION_STRENGTH = [
  "...11...",
  "..1111..",
  ".111111.",
  "11111111",
  "..1111..",
  "..1111..",
  "..1111..",
] as const;

const POTION_FIRE = [
  "....1...",
  "...11...",
  "...121..",
  "..1221..",
  "..1221..",
  ".122221.",
  ".122221.",
  "..11111.",
] as const;

const POTION_SWIFT = [
  "....111.",
  "...111..",
  "..111...",
  ".111111.",
  "...111..",
  "..111...",
  ".111....",
  "111.....",
] as const;

const POTION_ART: Record<string, readonly string[]> = {
  heal: POTION_HEAL,
  block: POTION_BLOCK,
  strength: POTION_STRENGTH,
  fire: POTION_FIRE,
  swift: POTION_SWIFT,
};

const POTION_TINT: Record<string, number> = {
  heal: COL.danger,
  block: COL.accent,
  strength: COL.reward,
  fire: COL.danger,
  swift: COL.okLight,
};

const NODE_ICONS: Record<string, readonly string[]> = {
  fight: ICON_SWORD,
  elite: ICON_STAR,
  rest: ICON_HOME,
  shop: ICON_COIN,
  event: ICON_QUESTION,
  boss: ICON_SKULL,
};

const WEAPONS = ["sword", "flame", "shield"] as const;
type Weapon = (typeof WEAPONS)[number];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value));

interface Metrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextOptions {
  bold?: boolean;
  wrap?: number;
  align?: "left" | "center" | "right";
  ox?: number;
  oy?: number;
  display?: boolean;
  maxLines?: number;
}

interface ButtonOptions {
  variant?: "primary" | "ghost" | "danger";
  disabled?: boolean;
  focused?: boolean;
  size?: PixelTextSize;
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

export class SwordMasterScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SwordMasterSceneHooks;
  private readonly session: SwordSession;

  private world: Phaser.GameObjects.Container | null = null;
  private boardLayer: Phaser.GameObjects.Container | null = null;
  private fxLayer: Phaser.GameObjects.Container | null = null;
  private metrics: Metrics = { originX: 0, originY: 0, scale: 1 };

  private focus = 0;
  private screenKey = "";
  private hint: SwordHint | null = null;
  private padVisible = false;
  private removeDialogOpen = false;

  private enemyRects: Rect[] = [];
  private lastCombat: CombatState | null = null;
  private lastPlayerHp = -1;
  private lastEnemyHp: number[] = [];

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
    this.cameras.main.setBackgroundColor(COL.night);
    this.world = this.add.container(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.fxLayer = this.add.container(0, 0);
    this.world.add(this.boardLayer);
    this.world.add(this.fxLayer);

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

  /** Pause menu: wipes progress and starts a new run at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    const level = session.run?.level ?? 1;
    return {
      level,
      max: MAX_LEVEL,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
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
    this.enemyRects = [];
    this.lastCombat = null;
    this.lastPlayerHp = -1;
    this.lastEnemyHp = [];
    this.clearFx();
    this.render();
  }

  private clearFx(): void {
    this.tweens.killAll();
    this.fxLayer?.removeAll(true);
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
        if (uid !== undefined) this.playCard(uid);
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

  private playCard(uid: number): void {
    const inst = this.session.run?.combat?.byId[uid];
    if (inst && CARDS[inst.id].type === "attack") this.spawnSlash();
    this.act(() => this.session.playCard(uid));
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
        if (uid !== undefined) this.playCard(uid);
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
    const scale = Math.max(0.1, integerScale(Math.min(width / W, height / H)));
    this.metrics = {
      scale,
      originX: Math.round((width - W * scale) / 2),
      originY: Math.round((height - H * scale) / 2),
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
      this.clearFx();
      this.lastCombat = null;
      this.lastPlayerHp = -1;
      this.lastEnemyHp = [];
    }
    this.focus = Math.max(0, Math.min(this.focus, Math.max(0, this.focusCount() - 1)));
    layer.removeAll(true);
    this.enemyRects = [];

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
    const g = this.layerGraphics();
    hardShadow(g, 16, 10, 340, 58, 2, VGA.black);
    bevelRect(g, 16, 10, 340, 58, {
      fill: TOOLTIP,
      light: VGA.white,
      dark: COL.frameDark,
      thickness: 2,
    });
    stampSprite(g, ICON_BULB, { "1": COL.warn }, 32, 33, 1);
    this.text(44, 18, this.hint.text, 12, hex(COL.ink), { wrap: 300, maxLines: 3 });
  }

  /* --------------------------------- chrome -------------------------------- */

  private drawDesktop(): void {
    const key = patternTexture(this, "sword-master-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 4);
    const desktop = this.add.tileSprite(0, 0, W, H, key).setOrigin(0, 0);
    this.boardLayer?.add(desktop);
  }

  /** Silver application window with a navy title bar; returns the content rect. */
  private window(x: number, y: number, w: number, h: number, title: string, meta?: string): Rect {
    const g = this.layerGraphics();
    hardShadow(g, x, y, w, h, 3, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, x + 2, y + 2, w - 4, h - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const tx = x + 4;
    const ty = y + 4;
    const tw = w - 8;
    pixelRect(g, tx, ty, tw, 22, COL.title);
    pixelRect(g, tx, ty + 21, tw, 1, COL.titleDeep);
    pixelRect(g, tx, ty + 22, tw, 1, COL.frameDark);
    pixelRect(g, tx, ty + 23, tw, 1, COL.frameLight);
    stampSprite(g, ICON_SWORD, { "1": COL.titleInk, "2": COL.titleInk, "3": COL.titleInk }, tx + 8, ty + 11, 1);
    this.text(tx + 20, ty + 11, title, 12, hex(COL.titleInk), { bold: true, oy: 0.5 });
    if (meta) this.text(tx + tw - 6, ty + 11, meta, 12, hex(COL.frameLight), { align: "right", ox: 1, oy: 0.5 });
    wellRect(g, x + 6, y + 30, w - 12, h - 36, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    return { x: x + 12, y: y + 36, w: w - 24, h: h - 48 };
  }

  private statWell(x: number, y: number, w: number, h: number, label: string, value: string): void {
    const g = this.layerGraphics();
    wellRect(g, x, y, w, h, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    this.text(x + 8, y + Math.floor(h / 2), label, 12, hex(COL.muted), { bold: true, oy: 0.5 });
    this.text(x + w - 8, y + Math.floor(h / 2), value, 12, hex(COL.ink), { bold: true, align: "right", ox: 1, oy: 0.5 });
  }

  private focusCorners(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(9, Math.floor(Math.min(w, h) * 0.22)));
    const x0 = x + 2;
    const y0 = y + 2;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x0 + w - 4 - len, y0, len, t, color);
    pixelRect(g, x0 + w - 4 - t, y0, t, len, color);
    pixelRect(g, x0, y0 + h - 4 - t, len, t, color);
    pixelRect(g, x0, y0 + h - 4 - len, t, len, color);
    pixelRect(g, x0 + w - 4 - len, y0 + h - 4 - t, len, t, color);
    pixelRect(g, x0 + w - 4 - t, y0 + h - 4 - len, t, len, color);
  }

  /* --------------------------------- start --------------------------------- */

  private renderStart(): void {
    this.drawDesktop();
    this.window(140, 40, 680, 560, "SWORD MASTER.EXE", "RPG");

    this.text(W / 2, 88, "SWORD MASTER", 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    this.text(W / 2, 126, "A minimalist deckbuilding roguelike", 14, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });

    const best = this.session.bestLevel;
    const bestText = best
      ? `Level ${best}${best > CAMPAIGN_LEVELS ? " (Endless)" : ""}`
      : "No record";
    this.statWell(280, 158, 190, 30, "BEST", bestText);
    this.statWell(490, 158, 190, 30, "UNLOCKED", `${this.session.unlocked}/${CAMPAIGN_LEVELS}`);

    this.text(390, 237, "Ascension", 12, hex(COL.ink), { bold: true, align: "right", ox: 1, oy: 0.5 });
    for (let asc = 0; asc <= 5; asc += 1) {
      const x = 416 + asc * 46;
      this.button(x, 221, 40, 32, String(asc), () => {
        this.session.setAsc(asc);
        this.render();
      }, {
        variant: asc === this.session.asc ? "primary" : "ghost",
        focused: asc === this.session.asc,
        size: 12,
      });
    }
    this.text(W / 2, 270, "Ascension raises enemy HP and damage; 5 also cuts your max HP.", 12, hex(COL.muted), {
      align: "center",
      ox: 0.5,
      wrap: 560,
    });

    this.button(W / 2 - 150, 308, 300, 52, "New run (L1)", () => {
      this.act(() => this.session.start(this.session.asc, 1));
    }, { variant: "primary", focused: this.focus === 0, size: 16 });

    if (this.session.unlocked > 1) {
      this.button(W / 2 - 150, 374, 300, 44, `Continue L${this.session.unlocked}`, () => {
        this.act(() => this.session.continueRun());
      }, { focused: this.focus === 1, size: 14 });
    }

    this.text(
      W / 2,
      470,
      "Climb 100 handcrafted levels, then endless 101+. Fight, shop, rest and take events.",
      12,
      hex(COL.muted),
      { align: "center", ox: 0.5, wrap: 560 },
    );
    this.text(
      W / 2,
      540,
      "Enter start \u00b7 H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 I hint \u00b7 L levels",
      12,
      hex(COL.muted),
      { align: "center", ox: 0.5 },
    );
  }

  /* ---------------------------------- map ---------------------------------- */

  private renderMap(run: RunState): void {
    const def = levelConfig(run.level);
    const type = def.type.charAt(0).toUpperCase() + def.type.slice(1);
    this.drawDesktop();
    this.window(176, 20, 608, 600, "SWORD MASTER.EXE", `ACT ${def.act}`);

    this.text(W / 2, 58, `LEVEL ${run.level}`, 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    this.text(
      W / 2,
      98,
      `Act ${def.act} \u00b7 ${type}${run.level > CAMPAIGN_LEVELS ? " \u00b7 Endless" : ` \u00b7 ${Math.min(run.level, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS}`}`,
      14,
      hex(COL.muted),
      { align: "center", ox: 0.5 },
    );

    const start = Math.max(1, run.level - 2);
    const count = 9;
    const rowH = 42;
    const top = 136;
    const centerX = 420;
    const icons: Record<string, readonly string[]> = NODE_ICONS;

    // Road: sunken strip with a dashed centre line.
    const g = this.layerGraphics();
    wellRect(g, centerX - 14, top - 24, 28, (count - 1) * rowH + 48, COL.paperShade, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    ditherFill(g, centerX - 12, top - 22, 24, (count - 1) * rowH + 44, COL.paperShade, COL.paper, DITHER.check25, 4);
    for (let y = top - 16; y < top + (count - 1) * rowH + 16; y += 10) {
      pixelLine(g, centerX, y, centerX, Math.min(y + 5, top + (count - 1) * rowH + 16), COL.frameDark, 2);
    }

    for (let i = 0; i < count; i += 1) {
      const level = start + i;
      const data = levelConfig(level);
      const y = top + i * rowH;
      const done = level < run.level;
      const open = level === run.level;
      if (i < count - 1) {
        const edge = this.layerGraphics();
        pixelRect(edge, centerX - 2, y + 16, 2, rowH - 32, COL.frameDark);
        pixelRect(edge, centerX, y + 16, 2, rowH - 32, COL.frameLight);
      }
      const node = this.layerGraphics();
      if (open) {
        bevelRect(node, centerX - 17, y - 17, 34, 34, {
          fill: COL.frame,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        wellRect(node, centerX - 13, y - 13, 26, 26, COL.title, {
          light: COL.titleDeep,
          dark: VGA.blue,
          thickness: 1,
        });
      } else if (done) {
        bevelRect(node, centerX - 16, y - 16, 32, 32, {
          fill: COL.frame,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        ditherFill(node, centerX - 14, y - 14, 28, 28, COL.frame, COL.gray, DITHER.check25, 2);
      } else {
        wellRect(node, centerX - 16, y - 16, 32, 32, COL.paperShade, {
          light: COL.frameDark,
          dark: COL.frameLight,
          thickness: 2,
        });
      }
      const iconColor = open ? COL.titleInk : done ? COL.muted : COL.gray;
      stampSprite(node, icons[data.type] ?? ICON_SWORD, { "1": iconColor, "2": iconColor, "3": iconColor }, centerX, y, 2);
      if (done) {
        pixelLine(node, centerX + 4, y + 4, centerX + 9, y + 9, COL.ok, 2);
        pixelLine(node, centerX + 9, y + 9, centerX + 16, y - 4, COL.ok, 2);
      }
      if (open) {
        fillPolygon(node, [[centerX - 26, y - 5], [centerX - 26, y + 5], [centerX - 19, y]], COL.reward);
        this.focusCorners(node, centerX - 21, y - 21, 42, 42, COL.reward);
      }
      this.text(centerX + 32, y - 12, `L${level}`, 14, hex(open ? COL.ink : done ? COL.muted : COL.muted), {
        bold: open,
      });
      const label = data.type.charAt(0).toUpperCase() + data.type.slice(1);
      this.text(centerX + 32, y + 2, `${label}${level > CAMPAIGN_LEVELS ? " \u00b7 Endless" : ""}`, 12, hex(open ? COL.title : COL.muted), {
        maxLines: 1,
        wrap: 320,
      });
      if (open) {
        this.zone(centerX - 22, y - 22, 320, 44, () => this.act(() => this.session.enterLevel()));
      }
    }

    this.button(W / 2 - 140, 512, 280, 40, `Enter Level ${run.level}`, () => {
      this.act(() => this.session.enterLevel());
    }, { variant: "primary", focused: true, size: 16 });
    this.text(
      W / 2,
      572,
      `Cleared: ${Math.max(0, run.level - 1)} \u00b7 Unlocked: ${this.session.unlocked} \u00b7 Best: ${this.session.bestLabel}`,
      12,
      hex(COL.muted),
      { align: "center", ox: 0.5 },
    );
  }

  /* -------------------------------- combat --------------------------------- */

  private renderCombat(run: RunState): void {
    const combat = run.combat;
    if (!combat) return;

    this.drawArenaBackdrop();

    const alive = aliveEnemies(combat);
    const target = alive[Math.min(combat.target, Math.max(0, alive.length - 1))];
    const count = Math.max(1, combat.enemies.length);
    const gap = 12;
    const enemyW = Math.round(Math.min(230, (W - 60 - gap * (count - 1)) / count));
    const enemyH = 132;
    const totalW = count * enemyW + (count - 1) * gap;
    const startX = Math.round((W - totalW) / 2);
    combat.enemies.forEach((enemy, index) => {
      const x = Math.round(startX + index * (enemyW + gap));
      const highlighted = (enemy === target && enemy.hp > 0) || this.hint?.enemyIndex === index;
      this.enemyView(enemy, x, 14, enemyW, enemyH, highlighted, combat.p, () => {
        const aliveIndex = alive.indexOf(enemy);
        if (aliveIndex >= 0) {
          combat.target = aliveIndex;
          this.render();
        }
      });
      this.enemyRects.push({ x, y: 14, w: enemyW, h: enemyH });
    });

    this.playerHud(combat);

    const hand = combat.hand;
    const perRow = 7;
    const rows = Math.max(1, Math.ceil(hand.length / perRow));
    const cardH = rows > 1 ? 122 : 158;
    const cardGap = 8;
    const cardW = Math.round(Math.min(132, (W - 48 - cardGap * (perRow - 1)) / perRow));
    const handTop = 248;
    hand.forEach((uid, index) => {
      const inst = combat.byId[uid];
      if (!inst) return;
      const row = Math.floor(index / perRow);
      const column = index % perRow;
      const inRow = Math.min(perRow, hand.length - row * perRow);
      const rowW = inRow * cardW + (inRow - 1) * cardGap;
      const x = Math.round((W - rowW) / 2 + column * (cardW + cardGap));
      const y = handTop + row * (cardH + 8);
      const cost = CARDS[inst.id].cost === -1 ? combat.energy : costOf(inst);
      const playable = combat.phase === "player" && (CARDS[inst.id].cost === -1 ? combat.energy > 0 : cost <= combat.energy);
      this.cardView(inst, x, y, cardW, cardH, {
        playable,
        focused: index === this.focus,
        hinted: this.hint?.cardUid === uid,
        onClick: () => this.playCard(uid),
      });
    });
    if (hand.length === 0) {
      const g = this.layerGraphics();
      wellRect(g, W / 2 - 200, 268, 400, 76, COL.paper, {
        light: COL.frameDark,
        dark: COL.frameLight,
        thickness: 2,
      });
      this.text(W / 2, 284, "NO CARDS IN HAND", 16, hex(COL.ink), { bold: true, align: "center", ox: 0.5 });
      this.text(W / 2, 310, "End the turn to draw again.", 12, hex(COL.muted), { align: "center", ox: 0.5 });
    } else if (rows === 1) {
      this.cardDetail(combat.hand[this.focus], combat);
    }

    this.text(32, 570, `DRAW ${combat.draw.length}`, 12, hex(COL.muted));
    this.text(140, 570, `DISCARD ${combat.discard.length}`, 12, hex(COL.muted));
    this.text(272, 570, `EXHAUST ${combat.exhaust.length}`, 12, hex(COL.muted));
    this.button(W - 200, 558, 168, 42, "End turn (E)", () => {
      this.act(() => this.session.endTurn());
    }, { variant: "primary", focused: this.focus >= hand.length, size: 14 });

    const log = this.hint?.text || combat.log || "Play cards, then end the turn.";
    const lg = this.layerGraphics();
    wellRect(lg, 24, 602, W - 48, 26, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    this.text(W / 2, 615, log, 12, hex(this.hint ? COL.warn : COL.muted), {
      align: "center",
      ox: 0.5,
      oy: 0.5,
      wrap: 880,
      maxLines: 1,
    });

    this.trackCombatDamage(combat);
  }

  private drawArenaBackdrop(): void {
    const g = this.layerGraphics();
    pixelRect(g, 0, 0, W, H, COL.night);
    pixelRect(g, 0, 0, W, 96, COL.sky);
    ditherFill(g, 0, 76, W, 20, COL.sky, COL.skyHigh, DITHER.check50, 4);
    this.drawArena(g, 0, 96, W, 144, 26);

    // Stone pillars frame the arena behind the combatants.
    for (const px of [10, W - 42]) {
      bevelRect(g, px, 44, 32, 96, {
        fill: COL.ground,
        light: COL.groundLight,
        dark: VGA.black,
        thickness: 2,
      });
      pixelRect(g, px - 4, 38, 40, 8, COL.groundDeep);
      pixelRect(g, px - 4, 132, 40, 8, COL.groundDeep);
      ditherFill(g, px + 2, 50, 28, 84, COL.ground, COL.groundDeep, DITHER.check25, 4);
    }
  }

  /** Sky over dithered VGA ground bands, clipped by the caller's rect. */
  private drawArena(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    horizon: number,
  ): void {
    if (w <= 0 || h <= 0) return;
    const skyH = Math.max(2, Math.min(h - 2, horizon));
    pixelRect(g, x, y, w, skyH, COL.sky);
    ditherFill(g, x, y, w, Math.min(8, skyH), COL.sky, COL.skyHigh, DITHER.check25, 2);

    const gy = y + skyH;
    const gh = h - skyH;
    const band = Math.max(2, Math.round(gh / 3));
    pixelRect(g, x, gy, w, gh, COL.groundDeep);
    ditherFill(g, x, gy, w, band, COL.ground, COL.groundLight, DITHER.check50, 2);
    ditherFill(g, x, gy + band, w, band, COL.ground, COL.groundDeep, DITHER.check25, 2);
    pixelRect(g, x, gy + band * 2, w, Math.max(1, gh - band * 2), COL.groundDeep);
    pixelRect(g, x, gy - 1, w, 2, VGA.black);
    for (let i = 0; i < Math.floor(w / 40); i += 1) {
      const px = x + 5 + ((i * 37) % Math.max(1, w - 10));
      const py = gy + 4 + ((i * 13) % Math.max(1, gh - 8));
      pixelRect(g, px, py, 2, 2, COL.groundLight);
    }
  }

  private enemyView(
    enemy: EnemyState,
    x: number,
    y: number,
    w: number,
    h: number,
    targeted: boolean,
    player: Combatant,
    onClick: () => void,
  ): void {
    const dead = enemy.hp <= 0;
    const g = this.layerGraphics();
    hardShadow(g, x + 2, y + 3, w, h, 2, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 3, y + 3, w - 6, 20, dead ? COL.gray : COL.title);
    pixelRect(g, x + 3, y + 22, w - 6, 1, COL.titleDeep);
    this.text(x + 7, y + 7, enemy.name, 12, hex(dead ? MIX.deepGray : COL.titleInk), {
      bold: true,
      wrap: w - 14,
      maxLines: 1,
    });
    if (targeted && !dead) this.focusCorners(g, x, y, w, h, COL.reward);

    const sx = x + 4;
    const sy = y + 26;
    const sw = w - 8;
    const sh = 58;
    wellRect(g, sx, sy, sw, sh, COL.sky, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    this.drawArena(g, sx + 2, sy + 2, sw - 4, sh - 4, 34);

    const hash = hashName(enemy.name);
    const body = fighterColor(hash);
    if (dead) {
      ditherFill(g, sx + 2, sy + 2, sw - 4, sh - 4, COL.sky, COL.gray, DITHER.check50, 2);
      stampSprite(g, ICON_SKULL, { "1": COL.paper, "2": VGA.black }, sx + sw - 34, sy + 26, 2);
      this.text(sx + 8, sy + sh - 18, "DOWN", 12, hex(COL.paper), { bold: true });
    } else {
      this.drawFighter(g, sx + sw - 34, sy + sh - 16, 2, {
        body,
        head: VGA.silver,
        weapon: WEAPONS[hash % WEAPONS.length] ?? "sword",
      });
      const intent = this.intentText(enemy, player);
      const kind = enemy.intent[0];
      const tint = kind === "atk" ? COL.danger : kind === "block" ? COL.accent : COL.reward;
      wellRect(g, sx + 6, sy + 6, 96, 22, COL.paper, {
        light: COL.frameDark,
        dark: COL.frameLight,
        thickness: 1,
      });
      stampSprite(
        g,
        kind === "atk" ? ICON_SWORD : kind === "block" ? ICON_SHIELD : ICON_FLAME,
        kind === "atk"
          ? { "1": COL.danger, "2": COL.danger, "3": COL.danger }
          : kind === "block"
            ? { "1": COL.title, "2": tint }
            : { "1": tint, "2": tint },
        sx + 16,
        sy + 17,
        1,
      );
      this.text(sx + 26, sy + 17, intent, 14, hex(tint), { bold: true, oy: 0.5 });
    }

    const hpW = Math.max(40, w - 84);
    this.meter(x + 6, y + 90, hpW, 10, enemy.hp, enemy.maxHp, hpColor(enemy.hp, enemy.maxHp));
    this.text(x + w - 8, y + 86, `${Math.max(0, enemy.hp)}/${enemy.maxHp}`, 12, hex(dead ? COL.muted : COL.ink), {
      bold: true,
      align: "right",
      ox: 1,
    });
    this.text(x + 6, y + 102, dead ? "Defeated" : this.statLine(enemy) || "No status", 12, hex(COL.muted), {
      wrap: w - 12,
      maxLines: 2,
    });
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

  private playerHud(combat: CombatState): void {
    const g = this.layerGraphics();
    bevelRect(g, 24, 158, W - 48, 78, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    wellRect(g, 32, 164, 60, 66, COL.sky, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    this.drawArena(g, 34, 166, 56, 62, 28);
    this.drawFighter(g, 60, 204, 2, { body: COL.accent, head: VGA.silver, weapon: "sword", hero: true });

    this.text(98, 164, "YOU", 14, hex(COL.ink), { bold: true });
    this.text(98, 186, "HP", 12, hex(COL.muted), { bold: true });
    this.meter(122, 186, 240, 12, combat.p.hp, combat.p.maxHp, hpColor(combat.p.hp, combat.p.maxHp));
    this.text(370, 183, `${Math.max(0, combat.p.hp)}/${combat.p.maxHp}`, 14, hex(COL.ink), { bold: true });

    this.text(98, 204, "EN", 12, hex(COL.muted), { bold: true });
    this.energyPips(122, 202, combat.energy, combat.maxEnergy);
    this.text(122 + combat.maxEnergy * 16 + 14, 204, `${combat.energy}/${combat.maxEnergy}`, 12, hex(COL.title), { bold: true });

    for (let slot = 0; slot < 3; slot += 1) {
      const id = this.session.run?.potions[slot] ?? null;
      const x = 520 + slot * 48;
      const y = 198;
      if (id) {
        bevelRect(g, x - 17, y - 17, 34, 34, {
          fill: COL.frame,
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 2,
        });
        stampSprite(g, POTION_ART[id] ?? POTION_HEAL, { "1": POTION_TINT[id] ?? COL.accent }, x, y, 2);
        this.zone(x - 22, y - 22, 44, 44, () => this.drinkPotion(slot));
      } else {
        wellRect(g, x - 17, y - 17, 34, 34, COL.paperShade, {
          light: COL.frameDark,
          dark: COL.frameLight,
          thickness: 2,
        });
        pixelRect(g, x - 6, y - 1, 12, 2, COL.gray);
      }
      this.text(x, y + 22, ["Z", "X", "V"][slot] ?? "", 12, hex(COL.muted), { align: "center", ox: 0.5 });
    }

    this.text(650, 164, `TURN ${combat.turn}`, 14, hex(COL.ink), { bold: true });
    this.text(650, 186, this.statLine(combat.p) || "No status", 12, hex(COL.muted), {
      wrap: 270,
      maxLines: 2,
    });
  }

  private cardDetail(uid: number | undefined, combat: CombatState): void {
    if (uid === undefined) return;
    const inst = combat.byId[uid];
    if (!inst) return;
    const def = CARDS[inst.id];
    const accent = def.type === "attack" ? COL.danger : def.type === "skill" ? COL.accent : COL.reward;
    const g = this.layerGraphics();
    wellRect(g, 48, 414, W - 96, 128, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    pixelRect(g, 50, 416, 4, 124, accent);
    wellRect(g, 62, 424, 56, 56, COL.paperShade, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    ditherFill(g, 64, 426, 52, 52, COL.paper, accent, DITHER.check25, 2);
    this.cardArt(g, def.type, 90, 452, 4);

    this.text(128, 422, `${def.name}${inst.up ? "+" : ""}`, 24, hex(COL.ink), { display: true });
    this.text(
      128,
      456,
      `${def.type.toUpperCase()} \u00b7 ${def.rarity.toUpperCase()} \u00b7 COST ${def.cost === -1 ? "X" : costOf(inst)}`,
      12,
      hex(COL.muted),
      { bold: true },
    );
    this.text(128, 478, cardText(inst), 14, hex(COL.ink), { wrap: 760, maxLines: 3 });
    if (inst.up) this.text(W - 60, 424, "UPGRADED", 12, hex(COL.ok), { bold: true, align: "right", ox: 1 });
  }

  /* -------------------------------- reward --------------------------------- */

  private renderReward(run: RunState): void {
    const reward = run.reward;
    if (!reward) return;
    const title = reward.kind === "boss" ? "Boss slain" : reward.kind === "elite" ? "Elite slain" : "Victory";
    this.drawDesktop();
    this.window(80, 24, 800, 592, "REWARD.EXE", "SPOILS");

    this.text(W / 2, 60, title.toUpperCase(), 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    const g = this.layerGraphics();
    wellRect(g, W / 2 - 130, 100, 260, 26, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    stampSprite(g, ICON_COIN, { "1": MIX.brown, "2": COL.reward }, W / 2 - 38, 113, 1);
    this.text(W / 2 - 27, 113, `+${reward.gold} GOLD`, 14, hex(COL.ok), { bold: true, oy: 0.5 });
    const relic = reward.relic ? `Relic found: ${RELICS[reward.relic].name}` : "Choose one card to add to your deck.";
    this.text(W / 2, 132, relic, 12, hex(COL.title), { align: "center", ox: 0.5 });

    if (reward.cards.length === 0) {
      this.text(W / 2, 220, "No cards were offered.", 14, hex(COL.muted), { align: "center", ox: 0.5 });
    }
    const gap = 24;
    const cardW = 200;
    const cardH = 260;
    const total = reward.cards.length * cardW + (reward.cards.length - 1) * gap;
    const startX = Math.round((W - total) / 2);
    reward.cards.forEach((id, index) => {
      this.cardView(previewInst(id), startX + index * (cardW + gap), 152, cardW, cardH, {
        playable: !reward.picked,
        focused: this.focus === index,
        onClick: () => this.act(() => this.session.chooseReward(index)),
      });
    });
    this.button(W / 2 - 90, 430, 180, 42, "Skip card", () => {
      this.act(() => this.session.chooseReward(-1));
    }, { focused: this.focus === 3, size: 14 });

    this.text(
      W / 2,
      500,
      `Level ${reward.level}${reward.level > CAMPAIGN_LEVELS ? " (Endless)" : ""} cleared.`,
      12,
      hex(COL.muted),
      { align: "center", ox: 0.5 },
    );
  }

  /* --------------------------------- shop ---------------------------------- */

  private renderShop(run: RunState): void {
    const shop = run.shop;
    if (!shop) return;
    this.drawDesktop();
    this.window(80, 16, 800, 608, "SWORD MASTER.EXE", "SHOP");

    this.text(W / 2, 54, "SUPPLY DEPOT", 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    const g = this.layerGraphics();
    wellRect(g, W / 2 - 90, 92, 180, 26, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    stampSprite(g, ICON_COIN, { "1": MIX.brown, "2": COL.reward }, W / 2 - 38, 105, 1);
    this.text(W / 2 - 27, 105, `GOLD ${this.session.cheatOn("gold") ? "\u221e" : run.gold}`, 14, hex(COL.ink), {
      bold: true,
      oy: 0.5,
    });

    const gap = 20;
    const cardW = 190;
    const cardH = 220;
    const total = shop.cards.length * cardW + (shop.cards.length - 1) * gap;
    const startX = Math.round((W - total) / 2);
    shop.cards.forEach((item, index) => {
      const affordable = this.session.cheatOn("gold") || run.gold >= item.price;
      const inst = previewInst(item.id);
      this.cardView(inst, startX + index * (cardW + gap), 128, cardW, cardH, {
        playable: !item.sold && affordable,
        focused: this.focus === index,
        footer: item.sold ? "SOLD" : `${item.price}g`,
        onClick: () => this.act(() => this.session.buy("card", index)),
      });
    });

    const rowY = 362;
    const relic = shop.relic;
    this.button(96, rowY, 280, 40, relic ? `${RELICS[relic.id].name} \u2014 ${relic.sold ? "SOLD" : `${relic.price}g`}` : "No relic", () => {
      this.act(() => this.session.buy("relic", 0));
    }, {
      variant: "ghost",
      disabled: !relic || Boolean(relic.sold) || (!this.session.cheatOn("gold") && run.gold < (relic?.price ?? 0)),
      focused: this.focus === 3,
      size: 12,
    });

    shop.pots.forEach((item, index) => {
      this.button(388 + index * 198, rowY, 190, 40, `${POTIONS[item.id].name} \u2014 ${item.sold ? "SOLD" : `${item.price}g`}`, () => {
        this.act(() => this.session.buy("pot", index));
      }, {
        disabled: Boolean(item.sold) || (!this.session.cheatOn("gold") && run.gold < item.price),
        focused: this.focus === 4 + index,
        size: 12,
      });
    });

    this.button(96, 412, 280, 40, `Remove a card \u2014 ${shop.removed ? "SOLD" : `${shop.removePrice}g`}`, () => {
      this.act(() => this.session.buy("remove", 0));
    }, {
      disabled: shop.removed || (!this.session.cheatOn("gold") && run.gold < shop.removePrice),
      focused: this.focus === 6,
      size: 12,
    });

    this.button(W / 2 - 90, 480, 180, 44, "Leave", () => {
      this.act(() => this.session.leaveShop());
    }, { variant: "primary", focused: this.focus === 7, size: 16 });

    this.text(W / 2, 550, "Buy cards, relics and potions \u2014 or pay to remove a card.", 12, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });
  }

  /* --------------------------------- rest ---------------------------------- */

  private renderRest(run: RunState): void {
    const rest = run.rest;
    const basePct = rest?.healPct ?? 0.3;
    const pct = Math.round((run.asc >= 3 ? Math.min(basePct, 0.25) : basePct) * 100);
    this.drawDesktop();
    this.window(180, 80, 600, 480, "CAMP.EXE", "REST SITE");

    this.text(W / 2, 116, "REST SITE", 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    const g = this.layerGraphics();
    wellRect(g, W / 2 - 120, 158, 240, 28, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    this.text(W / 2, 172, `HP ${Math.max(0, run.hp)}/${run.maxHp}`, 14, hex(COL.ink), {
      bold: true,
      align: "center",
      ox: 0.5,
      oy: 0.5,
    });

    this.bigChoice(W / 2 - 220, 240, 200, 96, "REST", `HEAL ${pct}%`, ICON_CAMP, this.focus === 0, () => {
      this.act(() => this.session.restHeal());
    }, "primary");
    this.bigChoice(W / 2 + 20, 240, 200, 96, "SMITH", "UPGRADE A CARD", ICON_ANVIL, this.focus === 1, () => {
      this.openSmith();
    }, "ghost");

    this.text(W / 2, 400, "Rest heals; Smith upgrades one card in your deck.", 12, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });
  }

  private bigChoice(
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
    sub: string,
    icon: readonly string[],
    focused: boolean,
    onClick: () => void,
    variant: "primary" | "ghost",
  ): void {
    const primary = variant === "primary";
    const g = this.layerGraphics();
    hardShadow(g, x + 2, y + 3, w, h, 2, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: primary ? COL.title : COL.frame,
      light: primary ? VGA.blue : COL.frameLight,
      dark: primary ? COL.titleDeep : COL.frameDark,
      thickness: 2,
    });
    stampSprite(
      g,
      icon,
      primary ? { "1": COL.titleInk, "2": COL.reward } : { "1": COL.title, "2": COL.danger },
      x + Math.floor(w / 2),
      y + 28,
      2,
    );
    this.text(x + w / 2, y + 58, title, 16, hex(primary ? COL.titleInk : COL.ink), { bold: true, align: "center", ox: 0.5 });
    this.text(
      x + w / 2,
      y + 78,
      sub,
      12,
      hex(primary ? COL.frameLight : COL.muted),
      { bold: true, align: "center", ox: 0.5 },
    );
    if (focused) this.focusCorners(g, x, y, w, h, COL.reward);
    this.zone(x, y, w, h, onClick);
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
    this.drawDesktop();
    this.window(140, 60, 680, 520, "EVENT.EXE", "ENCOUNTER");

    this.text(W / 2, 96, (data?.title ?? "Event").toUpperCase(), 32, hex(COL.ink), {
      display: true,
      align: "center",
      ox: 0.5,
    });
    this.text(W / 2, 136, "AN ENCOUNTER ON THE ROAD", 12, hex(COL.muted), { align: "center", ox: 0.5 });

    if (event.done) {
      const g = this.layerGraphics();
      wellRect(g, 200, 180, 560, 90, COL.paper, {
        light: COL.frameDark,
        dark: COL.frameLight,
        thickness: 2,
      });
      this.text(W / 2, 225, event.msg, 14, hex(COL.ok), { align: "center", ox: 0.5, oy: 0.5, wrap: 530, maxLines: 3 });
      this.button(W / 2 - 90, 300, 180, 44, "Continue", () => {
        this.act(() => this.session.leaveEvent());
      }, { variant: "primary", focused: true, size: 16 });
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

  private renderRemoveBackdrop(_run: RunState): void {
    this.drawDesktop();
    this.window(200, 60, 560, 520, "DECK.EXE", "REMOVE");

    this.text(W / 2, 96, "REMOVE A CARD", 32, hex(COL.ink), { display: true, align: "center", ox: 0.5 });
    this.text(W / 2, 140, "Choose a card to remove from your deck.", 14, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });
    const run = this.session.run;
    const g = this.layerGraphics();
    wellRect(g, W / 2 - 120, 180, 240, 28, COL.paper, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 2,
    });
    this.text(W / 2, 194, `DECK: ${run?.deck.length ?? 0} CARDS`, 14, hex(COL.ink), {
      bold: true,
      align: "center",
      ox: 0.5,
      oy: 0.5,
    });
    this.text(W / 2, 236, "The card list opens in the dialog above.", 12, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });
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
    this.drawDesktop();
    this.window(180, 100, 600, 440, "SWORD MASTER.EXE", won ? "VICTORY" : "DEFEAT");

    this.text(W / 2, 136, won ? "VICTORY!" : "DEFEATED", 32, hex(won ? COL.ok : COL.danger), {
      display: true,
      align: "center",
      ox: 0.5,
    });
    this.text(
      W / 2,
      190,
      won
        ? `Campaign complete \u2014 level ${CAMPAIGN_LEVELS} cleared.`
        : `Fell at level ${run.level} (Act ${run.act}).`,
      14,
      hex(COL.muted),
      { align: "center", ox: 0.5, wrap: 520 },
    );
    this.text(W / 2, 222, `Best level: ${this.session.bestLabel}`, 12, hex(COL.muted), {
      align: "center",
      ox: 0.5,
    });
    this.button(W / 2 - 150, 300, 300, 46, won ? "Continue into endless" : `Continue L${this.session.unlocked}`, () => {
      this.act(() => (won ? this.session.continueEndless() : this.session.continueRun()));
    }, { variant: "primary", focused: true, size: 16 });
    this.text(W / 2, 400, "The result dialog also offers Levels and a fresh run.", 12, hex(COL.muted), {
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

  private layerGraphics(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.boardLayer?.add(g);
    return g;
  }

  private text(x: number, y: number, value: string, size: PixelTextSize = 14, color = hex(COL.ink), opts: TextOptions = {}): Phaser.GameObjects.Text {
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      ...pixelTextStyle(size, color, { family: opts.display ? "display" : "ui", bold: opts.bold }),
      align: opts.align ?? "left",
    };
    if (opts.wrap) style.wordWrap = { width: Math.round(opts.wrap) };
    if (opts.maxLines) style.maxLines = opts.maxLines;
    const node = this.add.text(Math.round(x), Math.round(y), value, style);
    node.setOrigin(opts.ox ?? 0, opts.oy ?? 0);
    this.boardLayer?.add(node);
    return node;
  }

  private button(x: number, y: number, w: number, h: number, label: string, onClick: () => void, opts: ButtonOptions = {}): void {
    const disabled = opts.disabled ?? false;
    const variant = opts.variant ?? "ghost";
    const focused = opts.focused ?? false;
    const g = this.layerGraphics();
    const fill = disabled ? COL.frame : variant === "primary" ? COL.title : variant === "danger" ? VGA.maroon : COL.frame;
    const light = variant === "primary" ? VGA.blue : variant === "danger" ? VGA.red : COL.frameLight;
    const dark = variant === "primary" ? COL.titleDeep : variant === "danger" ? COL.dangerDeep : COL.frameDark;
    bevelRect(g, x, y, w, h, { fill, light, dark, thickness: 2 });
    if (disabled) {
      ditherFill(g, x + 2, y + 2, w - 4, h - 4, fill, COL.gray, DITHER.check50, 2);
    }
    if (focused) this.focusCorners(g, x, y, w, h, COL.reward);
    const color = disabled ? COL.gray : variant === "ghost" ? COL.ink : COL.titleInk;
    this.text(x + w / 2, y + h / 2, label, opts.size ?? 14, hex(color), {
      bold: true,
      align: "center",
      ox: 0.5,
      oy: 0.5,
    });
    // Touch targets stay 44px tall even when the visual button is shorter.
    if (!disabled) {
      const hitH = Math.max(h, 44);
      this.zone(x, y - Math.floor((hitH - h) / 2), w, hitH, onClick);
    }
  }

  private zone(x: number, y: number, w: number, h: number, onClick: () => void): void {
    const z = this.add.zone(Math.round(x), Math.round(y), Math.round(w), Math.round(h)).setOrigin(0, 0).setInteractive({ useHandCursor: true });
    z.on("pointerdown", onClick);
    this.boardLayer?.add(z);
  }

  /** Segmented meter in a sunken track. */
  private meter(x: number, y: number, w: number, h: number, value: number, max: number, color: number): void {
    if (w <= 4 || h <= 2) return;
    const g = this.layerGraphics();
    wellRect(g, x, y, w, h, COL.paperShade, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    const ix = x + 2;
    const iy = y + 2;
    const iw = w - 4;
    const ih = h - 4;
    pixelRect(g, ix, iy, iw, ih, MIX.deepGray);
    const count = Math.max(2, Math.floor(iw / 4));
    const segW = Math.max(1, Math.floor((iw - (count - 1)) / count));
    const filled = Math.round(count * clamp01(max > 0 ? value / max : 0));
    for (let index = 0; index < count; index += 1) {
      const sx = ix + index * (segW + 1);
      if (sx + segW > ix + iw) break;
      pixelRect(g, sx, iy, segW, ih, index < filled ? color : MIX.deepGray);
      if (index < filled) pixelRect(g, sx, iy, segW, 1, COL.frameLight);
    }
  }

  private energyPips(x: number, y: number, value: number, max: number): void {
    const g = this.layerGraphics();
    const w = Math.max(1, max) * 16 + 8;
    wellRect(g, x, y, w, 18, COL.paperShade, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    for (let index = 0; index < max; index += 1) {
      const px = x + 4 + index * 16;
      if (index < value) {
        pixelRect(g, px, y + 4, 12, 10, COL.accent);
        pixelRect(g, px, y + 4, 12, 1, COL.frameLight);
      } else {
        pixelRect(g, px, y + 4, 12, 10, MIX.deepGray);
      }
    }
  }

  private cardArt(g: Phaser.GameObjects.Graphics, type: "attack" | "skill" | "power", cx: number, cy: number, scale: number): void {
    if (type === "attack") {
      stampSprite(g, ICON_SWORD, { "1": VGA.silver, "2": VGA.white, "3": MIX.brown }, cx, cy, scale);
    } else if (type === "skill") {
      stampSprite(g, ICON_SHIELD, { "1": VGA.black, "2": COL.accent }, cx, cy, scale);
    } else {
      stampSprite(g, ICON_FLAME, { "1": COL.danger, "2": COL.reward }, cx, cy, scale);
    }
  }

  private cardView(inst: CardInstance, x: number, y: number, w: number, h: number, opts: CardOptions = {}): void {
    const def = CARDS[inst.id];
    const accent = def.type === "attack" ? COL.danger : def.type === "skill" ? COL.accent : COL.reward;
    const playable = opts.playable ?? true;
    const focused = opts.focused ?? false;
    const hinted = opts.hinted ?? false;
    const g = this.layerGraphics();
    hardShadow(g, x + 2, y + 3, w, h, 2, VGA.black);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x + 3, y + 3, w - 6, 20, COL.title);
    pixelRect(g, x + 3, y + 22, w - 6, 1, COL.titleDeep);

    bevelRect(g, x + 6, y + 5, 16, 16, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const cost = CARDS[inst.id].cost === -1 ? "X" : String(costOf(inst));
    this.text(x + 14, y + 13, cost, 12, hex(COL.ink), { bold: true, align: "center", ox: 0.5, oy: 0.5 });
    this.text(x + 27, y + 6, `${def.name}${inst.up ? "+" : ""}`, 12, hex(COL.titleInk), {
      bold: true,
      wrap: w - 34,
      maxLines: 1,
    });

    const artH = h >= 240 ? 72 : h >= 200 ? 56 : h >= 140 ? 26 : 16;
    const artX = x + 5;
    const artY = y + 27;
    const artW = w - 10;
    wellRect(g, artX, artY, artW, artH, COL.paperShade, {
      light: COL.frameDark,
      dark: COL.frameLight,
      thickness: 1,
    });
    ditherFill(g, artX + 2, artY + 2, artW - 4, artH - 4, COL.paper, accent, DITHER.check25, 2);
    this.cardArt(g, def.type, x + Math.floor(w / 2), artY + Math.floor(artH / 2), artH >= 40 ? 4 : artH >= 20 ? 2 : 1);

    this.text(x + 6, artY + artH + 4, def.type.toUpperCase(), 12, hex(accent), { bold: true });
    const rarity = def.rarity === "rare" ? 3 : def.rarity === "uncommon" ? 2 : 1;
    for (let index = 0; index < rarity; index += 1) {
      pixelRect(g, x + w - 9 - index * 6, artY + artH + 7, 4, 4, accent);
    }

    const textY = artY + artH + 22;
    const bottom = opts.footer ? y + h - 32 : y + h - 8;
    const maxLines = Math.max(1, Math.floor((bottom - textY) / 15));
    this.text(x + 6, textY, cardText(inst), 12, hex(playable ? COL.ink : COL.muted), {
      wrap: w - 14,
      maxLines,
    });

    if (!playable) {
      ditherFill(g, artX + 2, artY + 2, artW - 4, artH - 4, COL.paperShade, COL.gray, DITHER.check50, 2);
    }
    if (opts.footer) {
      wellRect(g, x + 6, y + h - 26, w - 12, 20, COL.paper, {
        light: COL.frameDark,
        dark: COL.frameLight,
        thickness: 1,
      });
      this.text(x + w / 2, y + h - 16, opts.footer, 14, hex(COL.warn), {
        bold: true,
        align: "center",
        ox: 0.5,
        oy: 0.5,
      });
    }
    if (hinted) {
      const hg = this.layerGraphics();
      pixelRect(hg, x, y, w, 2, COL.accent);
      pixelRect(hg, x, y + h - 2, w, 2, COL.accent);
      pixelRect(hg, x, y, 2, h, COL.accent);
      pixelRect(hg, x + w - 2, y, 2, h, COL.accent);
    }
    if (focused) this.focusCorners(g, x, y, w, h, COL.reward);
    if (opts.onClick && playable) this.zone(x, y, w, h, opts.onClick);
  }

  private drawFighter(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    s: number,
    opts: { body: number; head: number; weapon?: Weapon; hero?: boolean },
  ): void {
    const x = Math.round(cx);
    const y = Math.round(cy);
    const t = Math.max(1, Math.floor(s / 2));
    pixelRect(g, x - 4 * s, y + 2 * s, 3 * s, 4 * s, COL.titleDeep);
    pixelRect(g, x + 1 * s, y + 2 * s, 3 * s, 4 * s, COL.titleDeep);
    bevelRect(g, x - 4 * s, y - 5 * s, 8 * s, 8 * s, {
      fill: opts.body,
      light: COL.frameLight,
      dark: VGA.black,
      thickness: t,
    });
    pixelRect(g, x - 4 * s, y + 1 * s, 8 * s, s, COL.titleDeep);
    bevelRect(g, x - 5 * s, y - 13 * s, 10 * s, 8 * s, {
      fill: opts.head,
      light: VGA.white,
      dark: VGA.black,
      thickness: t,
    });
    pixelRect(g, x - 3 * s, y - 10 * s, 2 * s, s, VGA.black);
    pixelRect(g, x + 1 * s, y - 10 * s, 2 * s, s, VGA.black);
    if (opts.hero) pixelRect(g, x - s, y - 14 * s, 2 * s, 2 * s, COL.reward);
    pixelRect(g, x + 5 * s, y - 6 * s, 2 * s, 5 * s, opts.body);

    const weapon = opts.weapon ?? "sword";
    if (weapon === "sword") {
      stampSprite(g, ICON_SWORD, { "1": VGA.silver, "2": VGA.white, "3": MIX.brown }, x + 10 * s, y - 6 * s, s);
    } else if (weapon === "flame") {
      stampSprite(g, ICON_FLAME, { "1": COL.danger, "2": COL.reward }, x + 10 * s, y - 6 * s, s);
    } else {
      stampSprite(g, ICON_SHIELD, { "1": VGA.black, "2": COL.accent }, x + 9 * s, y - 2 * s, s);
    }
  }

  /* ------------------------------ combat fx -------------------------------- */

  private spawnSlash(): void {
    const combat = this.session.run?.combat;
    if (!combat) return;
    const alive = aliveEnemies(combat);
    const target = alive[Math.min(combat.target, Math.max(0, alive.length - 1))];
    const index = target ? combat.enemies.indexOf(target) : -1;
    const rect = this.enemyRects[index >= 0 ? index : 0];
    if (!rect) return;
    const g = this.add.graphics();
    const marks = 12;
    for (let i = 0; i < marks; i += 1) {
      const t = i / (marks - 1);
      const angle = -Math.PI * 0.62 + t * Math.PI * 1.24;
      const radius = 24 + (i % 4) * 7;
      const px = Math.round(Math.cos(angle) * radius);
      const py = Math.round(Math.sin(angle) * radius);
      const size = i % 3 === 0 ? 4 : 2;
      pixelRect(g, px - Math.floor(size / 2), py - Math.floor(size / 2), size, size, i % 2 === 0 ? COL.reward : COL.frameLight);
    }
    g.setPosition(Math.round(rect.x + rect.w / 2), Math.round(rect.y + 52));
    this.fxLayer?.add(g);
    this.tweens.add({
      targets: g,
      alpha: 0,
      scale: 1.3,
      duration: 260,
      ease: steppedEase,
      onComplete: () => g.destroy(),
    });
  }

  private trackCombatDamage(combat: CombatState): void {
    if (this.lastCombat !== combat || this.lastEnemyHp.length !== combat.enemies.length) {
      this.lastCombat = combat;
      this.lastPlayerHp = combat.p.hp;
      this.lastEnemyHp = combat.enemies.map((enemy) => enemy.hp);
      return;
    }
    if (combat.p.hp !== this.lastPlayerHp) {
      const delta = combat.p.hp - this.lastPlayerHp;
      this.popNumber(242, 168, delta, delta < 0 ? COL.danger : COL.okLight);
      this.lastPlayerHp = combat.p.hp;
    }
    combat.enemies.forEach((enemy, index) => {
      const prev = this.lastEnemyHp[index] ?? enemy.hp;
      if (enemy.hp === prev) return;
      const rect = this.enemyRects[index];
      const delta = enemy.hp - prev;
      if (rect) this.popNumber(rect.x + Math.round(rect.w / 2), rect.y + 40, delta, delta < 0 ? COL.reward : COL.okLight);
      this.lastEnemyHp[index] = enemy.hp;
    });
  }

  private popNumber(x: number, y: number, delta: number, color: number): void {
    if (delta === 0) return;
    const label = `${delta > 0 ? "+" : ""}${delta}`;
    const node = this.add
      .text(Math.round(x), Math.round(y), label, {
        ...pixelTextStyle(16, hex(color), { family: "display", bold: true }),
        stroke: hex(VGA.black),
        strokeThickness: 3,
      })
      .setOrigin(0.5);
    this.fxLayer?.add(node);
    this.tweens.add({
      targets: node,
      y: node.y - 26,
      alpha: 0,
      duration: 620,
      ease: steppedEase,
      onComplete: () => node.destroy(),
    });
  }
}

/* ------------------------------ data helpers ------------------------------ */

function hashName(name: string): number {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) {
    hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  }
  return hash;
}

const SAFE_FIGHTERS: readonly number[] = [
  VGA.red,
  VGA.cyan,
  VGA.magenta,
  VGA.yellow,
  VGA.purple,
  VGA.lime,
  VGA.maroon,
  VGA.green,
  VGA.blue,
  VGA.olive,
];

const LOW_CONTRAST = new Set<number>([
  VGA.white,
  VGA.silver,
  VGA.black,
  MIX.silverLight,
  MIX.night,
  MIX.deepGray,
  MIX.inkMuted,
]);

/** Arbitrary enemy names become a stable palette colour. */
function fighterColor(hash: number): number {
  const raw = (((hash & 0xff) << 16) | (((hash >> 8) & 0xff) << 8) | ((hash >> 16) & 0xff)) >>> 0;
  const snapped = snapToPalette(raw);
  if (!LOW_CONTRAST.has(snapped) && SAFE_FIGHTERS.includes(snapped)) return snapped;
  return SAFE_FIGHTERS[hash % SAFE_FIGHTERS.length] ?? VGA.magenta;
}

function hpColor(hp: number, max: number): number {
  const pct = max > 0 ? hp / max : 0;
  if (pct <= 0.3) return COL.danger;
  if (pct <= 0.6) return COL.reward;
  return COL.okLight;
}
