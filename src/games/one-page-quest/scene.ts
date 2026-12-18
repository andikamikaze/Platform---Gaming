/*
 * Phaser view for One Page Quest. Rules and run state live in logic.ts and
 * session.ts; this file draws the quest board as a retro OS window - silver
 * chrome, navy title bars, sunken wells, stamped sprites and chunky dice - and
 * turns keyboard, pointer and touch-pad input into session actions.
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  ACT_RULE,
  CAMPAIGN_LEVELS,
  CHESTS,
  COMBOS,
  EQUIPMENT,
  EVENT_DEFS,
  HEROES,
  POTIONS,
  type ActiveLevel,
  type CheatKey,
  type HeroDef,
  type HeroId,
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

const C = cartridge("one-page-quest");

/* OS 9x chrome around a dungeon-crawl RPG: teal desktop, silver window,
 * navy titles and paper wells. Cartridge accents colour heroes, foes, loot. */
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
  accent: C.accent,
  reward: C.reward,
  rival: C.rival,
  danger: C.danger,
  field: C.field,
  fieldDeep: C.fieldDeep,
  ok: VGA.green,
  okLight: VGA.lime,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  gold: VGA.yellow,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "one-page-quest-desktop";
const TITLE_H = 22;
const WINDOW_FRAME = 8;
const LINE_H = 15;
const METER_SEGMENTS = 12;

/* Hero identities: a tint per class and a little prop stamped in the corner. */
const HERO_TINT: Record<HeroId, number> = {
  adventurer: VGA.cyan,
  mercenary: VGA.yellow,
  hunter: VGA.lime,
  scholar: VGA.magenta,
};

const HERO_PROPS: Record<HeroId, readonly string[]> = {
  adventurer: ["..#..", "..#..", ".###.", "..#..", "..#.."],
  mercenary: [".###.", "#...#", "#.#.#", "#...#", ".###."],
  hunter: ["....#", "...##", "..#.#", ".#..#", "#...."],
  scholar: ["#####", "#...#", "#.#.#", "#...#", "#####"],
};

/* Stamped bitmaps. Every sprite is a character grid drawn in integer runs. */
const TITLE_ICON: readonly string[] = [
  "..####..",
  ".######.",
  "##.##.##",
  "##.##.##",
  ".######.",
  "..####..",
];

const HERO_FACE: readonly string[] = [
  "...##...",
  "..####..",
  ".######.",
  ".#e##e#.",
  ".######.",
  ".######.",
  "..#..#..",
  ".##..##.",
];

const MONSTER: readonly string[] = [
  "h........h",
  "hh......hh",
  ".h......h.",
  "..oooooo..",
  ".oooooooo.",
  ".oeeooeeo.",
  ".oooooooo.",
  "..oooooo..",
  "..o.oo.o..",
  ".oo.oo.oo.",
];

const POTION_GLYPH: readonly string[] = [
  ".###.",
  ".#.#.",
  ".###.",
  "#~~~#",
  "#~~~#",
  "#~~~#",
  ".###.",
];

const STAR_GLYPH: readonly string[] = [
  "..#..",
  ".###.",
  "#####",
  ".###.",
  "#.#.#",
];

const SHIELD_GLYPH: readonly string[] = [
  ".###.",
  "#####",
  "#####",
  ".###.",
  ".###.",
  "..#..",
];

const HOLD_MARK: readonly string[] = ["#.#", "#.#", "###", "#.#", "#.#"];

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

type GlyphKind = "potion" | "star" | "shield";

interface Metrics {
  width: number;
  height: number;
  margin: number;
  compact: boolean;
  s: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  /* Content area inside the application window. */
  x: number;
  y: number;
  w: number;
  h: number;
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

interface TextOptions {
  family?: "ui" | "display";
  bold?: boolean;
  wrap?: number;
  originX?: number;
  originY?: number;
  align?: "left" | "center" | "right";
}

export interface OnePageQuestSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** Trim a line to the room it has; the ellipsis keeps it honest. */
function fitText(value: string, maxChars: number): string {
  if (maxChars <= 3) return "";
  return value.length <= maxChars ? value : `${value.slice(0, maxChars - 3)}...`;
}

/** Phaser view for one-page-quest; rules and campaign state live in logic/session. */
export class OnePageQuestScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: OnePageQuestSceneHooks;
  private readonly session: QuestSession;

  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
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
    this.cameras.main.setBackgroundColor(COL.desktopDeep);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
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

  /** Pause menu: wipes progress and starts a fresh run at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.hintMessage = "";
    this.session.newGame();
    this.shopPage = 0;
    this.render();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.hintMessage = "";
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.shopPage = 0;
    this.render();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.run?.levelNum ?? 1;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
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

  /* -------------------------------- layout --------------------------------- */

  private metrics(): Metrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const compact = width < 720;
    const margin = compact ? 6 : 12;
    const padReserve = this.padVisible ? Math.min(120, height * 0.18) : 0;
    const availH = Math.max(280, height - padReserve);
    const s = Math.max(
      0.8,
      Math.min(1.3, Math.min(width / (compact ? 420 : 940), availH / (compact ? 620 : 600))),
    );
    const winX = margin;
    const winY = margin;
    const winW = width - margin * 2;
    const winH = Math.max(240, availH - margin * 2);
    const x = winX + WINDOW_FRAME;
    const y = winY + 4 + TITLE_H + 6;
    const w = winW - WINDOW_FRAME * 2;
    const h = winH - (y - winY) - WINDOW_FRAME;
    return { width, height, margin, compact, s, winX, winY, winW, winH, x, y, w, h };
  }

  /** Spacing follows the layout scale; text sizes never do. */
  private sp(m: Metrics, n: number): number {
    return Math.max(2, Math.round(n * m.s));
  }

  /* ---------------------------- text & graphics ---------------------------- */

  private gfx(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.objects.push(g);
    return g;
  }

  private text(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number | string,
    options: TextOptions = {},
  ): Phaser.GameObjects.Text {
    const style = pixelTextStyle(size, typeof color === "number" ? hex(color) : color, {
      family: options.family,
      bold: options.bold,
    });
    if (options.wrap) style.wordWrap = { width: Math.max(20, Math.round(options.wrap)) };
    if (options.align) style.align = options.align;
    const object = this.add.text(Math.round(x), Math.round(y), value, style);
    if (options.originX !== undefined || options.originY !== undefined) {
      object.setOrigin(options.originX ?? 0, options.originY ?? 0);
    }
    this.objects.push(object);
    return object;
  }

  /** Rough character capacity for a pixel-font size. */
  private cap(width: number, size: number): number {
    return Math.max(1, Math.floor(width / (size * 0.6)));
  }

  private lineCount(value: string, size: number, width: number): number {
    return Math.max(1, Math.ceil(value.length / this.cap(width, size)));
  }

  private clearBoard(): void {
    for (const object of this.objects) object.destroy();
    this.objects.length = 0;
  }

  /* ------------------------------- chrome ---------------------------------- */

  private drawWindow(m: Metrics): void {
    const g = this.gfx();
    const { winX, winY, winW, winH } = m;
    hardShadow(g, winX, winY, winW, winH, 3, COL.ink);
    bevelRect(g, winX, winY, winW, winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, winX + 2, winY + 2, winW - 4, winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    pixelRect(g, titleX, titleY, titleW, TITLE_H, COL.title);
    pixelRect(g, titleX, titleY + TITLE_H - 1, titleW, 1, COL.titleDeep);
    pixelRect(g, titleX, titleY + TITLE_H, titleW, 1, COL.frameDark);
    pixelRect(g, titleX, titleY + TITLE_H + 1, titleW, 1, COL.frameLight);
    stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, titleX + 8, titleY + Math.floor(TITLE_H / 2), 2);
    this.text(titleX + 20, titleY + Math.floor(TITLE_H / 2), "ONE PAGE QUEST.EXE", 12, COL.titleInk, {
      bold: true,
      originY: 0.5,
    });

    const run = this.session.run;
    const meta = run
      ? m.w > 420
        ? `LV ${run.levelNum}${run.levelNum > CAMPAIGN_LEVELS ? "+" : ""} \u00b7 ${run.gold} G \u00b7 ${run.phase.toUpperCase()}`
        : `${run.gold} G`
      : "NEW GAME";
    this.text(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2), meta, 12, COL.titleInk, {
      originX: 1,
      originY: 0.5,
    });
  }

  /** Navy mini title strip inside a panel; returns the first free row. */
  private strip(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, title: string, meta = ""): number {
    const h = 16;
    pixelRect(g, x, y, w, h, COL.title);
    pixelRect(g, x, y + h - 1, w, 1, COL.titleDeep);
    pixelRect(g, x, y + h, w, 1, COL.frameDark);
    pixelRect(g, x, y + h + 1, w, 1, COL.frameLight);
    this.text(x + 6, y + Math.floor(h / 2), title, 12, COL.titleInk, { bold: true, originY: 0.5 });
    if (meta) {
      this.text(x + w - 6, y + Math.floor(h / 2), meta, 12, COL.titleInk, { originX: 1, originY: 0.5 });
    }
    return y + h + 4;
  }

  private drawStatWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    lamp: number,
  ): void {
    wellRect(g, x, y, w, h, COL.paper, { light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
    pixelRect(g, x + 3, y + 3, 3, h - 6, lamp);
    this.text(x + 10, y + 3, label, 12, COL.muted, { bold: true });
    this.text(x + w - 6, y + h - 4, value, 24, COL.title, { family: "display", originX: 1, originY: 1 });
  }

  private meter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    filled: number,
    color: number,
  ): void {
    const width = Math.max(20, Math.round(w));
    const height = Math.max(6, Math.round(h));
    const px = Math.round(x);
    const py = Math.round(y);
    wellRect(g, px, py, width, height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    const innerX = px + 3;
    const innerW = width - 6;
    const gap = 2;
    const segW = Math.max(2, Math.floor((innerW - gap * (METER_SEGMENTS - 1)) / METER_SEGMENTS));
    const count = Math.max(0, Math.min(METER_SEGMENTS, Math.round(filled)));
    for (let index = 0; index < METER_SEGMENTS; index += 1) {
      const sx = innerX + index * (segW + gap);
      if (sx + segW > px + width - 2) break;
      pixelRect(g, sx, py + 2, segW, height - 4, index < count ? color : COL.paperShade);
    }
  }

  private stampGlyph(
    g: Phaser.GameObjects.Graphics,
    kind: GlyphKind,
    cx: number,
    cy: number,
    scale = 1,
  ): void {
    if (kind === "potion") stampSprite(g, POTION_GLYPH, { "#": VGA.magenta, "~": COL.paper }, cx, cy, scale);
    else if (kind === "shield") stampSprite(g, SHIELD_GLYPH, { "#": COL.accent }, cx, cy, scale);
    else stampSprite(g, STAR_GLYPH, { "#": COL.reward }, cx, cy, scale);
  }

  private chestBox(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
    const s = Math.max(10, Math.round(size));
    bevelRect(g, x, y, s, s, {
      fill: MIX.brown,
      light: VGA.yellow,
      dark: VGA.maroon,
      thickness: 1,
    });
    pixelRect(g, x + 2, y + Math.floor(s / 2) - 1, s - 4, 1, VGA.yellow);
    pixelRect(g, x + Math.floor(s / 2) - 1, y + Math.floor(s / 2) + 1, 2, Math.max(2, s - Math.floor(s / 2) - 3), COL.ink);
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.clearBoard();
    const m = this.metrics();
    this.desktop?.setSize(m.width, m.height);
    this.drawWindow(m);
    const state = this.session.run;
    if (!state) this.renderSetup(m);
    else if (state.phase === "fight") this.renderFight(m, state);
    else if (state.phase === "shop") this.renderShop(m, state);
    else this.renderEnd(m, state);
    this.updateHud();
  }

  private updateHud(): void {
    const state = this.session.run;
    const level = this.session.level;
    this.shell.setChip(
      "level",
      state
        ? state.levelNum > CAMPAIGN_LEVELS
          ? `${state.levelNum} endless`
          : `${state.levelNum}/${CAMPAIGN_LEVELS}`
        : "\u2014",
    );
    this.shell.setChip("act", level ? String(level.act) : "\u2014");
    this.shell.setChip("hero", state ? HEROES.find((hero) => hero.id === state.heroId)?.name ?? "\u2014" : "\u2014");
    this.shell.setChip("gold", String(state?.gold ?? 0));
    this.shell.setChip("rolls", state && state.phase === "fight" ? String(state.rollsLeft) : "\u2014");
    this.shell.setChip("score", String(state?.lastScore ?? 0));
    this.shell.setChip("best", String(this.session.best));
  }

  /* ---------------------------------- setup -------------------------------- */

  private renderSetup(m: Metrics): void {
    const g = this.gfx();
    const u = (n: number): number => this.sp(m, n);
    let y = m.y;

    const heading: PixelTextSize = m.compact ? 24 : 32;
    this.text(m.x, y, "ONE PAGE QUEST", heading, COL.ink, { family: "display" });
    y += heading + u(2);

    const subtitle =
      "Roll 5 dice, build a combo, multiply STR \u00d7 ACC and beat the enemy threshold. Shop between fights, clear 100 levels, then go endless.";
    this.text(m.x, y, subtitle, 12, COL.muted, { wrap: m.w });
    y += this.lineCount(subtitle, 12, m.w) * LINE_H + u(6);

    if (m.h > 400) {
      const bannerH = u(44);
      this.drawQuestMap(g, m.x, y, m.w, bannerH);
      y += bannerH + u(6);
    }

    this.text(m.x, y, "CHOOSE YOUR HERO", 12, COL.ink, { bold: true });
    y += u(18);

    const gap = u(6);
    const columns = m.compact ? 1 : 2;
    const cardW = Math.floor((m.w - gap * (columns - 1)) / columns);
    const rows = Math.ceil(HEROES.length / columns);
    const tight = m.h < 360;
    const footer = tight ? u(18) : u(72);
    const cardH = Math.max(
      tight ? u(40) : u(56),
      Math.min(m.compact ? u(84) : u(96), Math.floor((m.h - (y - m.y) - footer - gap * (rows - 1)) / rows)),
    );

    HEROES.forEach((hero, index) => {
      const col = index % columns;
      const row = Math.floor(index / columns);
      const x = m.x + col * (cardW + gap);
      const cardY = y + row * (cardH + gap);
      this.heroCard(g, m, x, cardY, cardW, cardH, hero);
    });

    /* Footer ledger: best score, a tip and the key map, in a paper well. */
    const footerY = y + rows * (cardH + gap) + u(4);
    const footerH = Math.min(u(64), m.y + m.h - footerY);
    if (footerH >= u(24)) {
      wellRect(g, m.x, footerY, m.w, footerH, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      this.text(m.x + u(8), footerY + u(5), `BEST SCORE ${this.session.best}`, 12, COL.ink, {
        bold: true,
      });
      if (footerH >= u(42)) {
        this.text(
          m.x + u(8),
          footerY + u(5) + LINE_H,
          "TIP: pick dice to build a combo, hold dice before rerolling, and Enter attacks.",
          12,
          COL.muted,
          { wrap: m.w - u(16) },
        );
      }
      if (footerH >= u(58)) {
        this.text(m.x + u(8), footerY + u(5) + LINE_H * 2, "SPACE ROLL \u00b7 ENTER ATTACK \u00b7 I HINT \u00b7 1-5 PICK DICE", 12, COL.muted);
      }
    }
  }

  private heroCard(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    x: number,
    y: number,
    w: number,
    h: number,
    hero: HeroDef,
  ): void {
    const u = (n: number): number => this.sp(m, n);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const emblem = Math.min(u(36), h - u(16));
    this.drawHeroEmblem(g, x + u(8), y + Math.floor((h - emblem) / 2), emblem, hero.id);

    const textX = x + u(8) + emblem + u(8);
    const buttonW = u(58);
    const buttonH = u(18);
    this.text(textX, y + u(6), hero.name, 14, COL.ink, { bold: true });
    if (h >= u(44)) {
      this.text(textX, y + u(24), hero.desc, 12, COL.muted, {
        wrap: w - (textX - x) - u(8),
      });
    }
    this.button(g, x + w - u(8) - buttonW, y + u(4), buttonW, buttonH, "START", () => {
      this.session.start(hero.id);
      this.render();
    }, { variant: "primary" });
  }

  private drawHeroEmblem(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    heroId: HeroId,
  ): void {
    const s = Math.max(16, Math.round(size));
    const tint = HERO_TINT[heroId];
    bevelRect(g, x, y, s, s, {
      fill: COL.titleDeep,
      light: VGA.blue,
      dark: COL.ink,
      thickness: 2,
    });
    const scale = Math.max(1, Math.floor((s - 6) / 8));
    stampSprite(g, HERO_FACE, { "#": tint, e: COL.ink }, x + s / 2, y + s / 2 - 1, scale);
    stampSprite(g, HERO_PROPS[heroId], { "#": COL.titleInk }, x + s - 5, y + s - 5, 1);
  }

  /** Mini quest map: three tiled rooms joined by a dotted trail in a well. */
  private drawQuestMap(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void {
    wellRect(g, x, y, w, h, COL.fieldDeep, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const ix = x + 3;
    const iy = y + 3;
    const iw = w - 6;
    const ih = h - 6;
    const cell = 8;
    for (let row = 0; row * cell < ih; row += 1) {
      for (let col = 0; col * cell < iw; col += 1) {
        const tw = Math.min(cell, iw - col * cell);
        const th = Math.min(cell, ih - row * cell);
        pixelRect(
          g,
          ix + col * cell,
          iy + row * cell,
          tw,
          th,
          (row + col) % 2 === 0 ? COL.field : COL.fieldDeep,
        );
      }
    }

    const room = Math.min(ih - 8, 28);
    const roomY = iy + Math.floor((ih - room) / 2);
    const slots = [ix + 10, Math.round(ix + iw / 2 - room / 2), ix + iw - 10 - room];
    const midY = iy + Math.floor(ih / 2);
    for (let index = 0; index < 2; index += 1) {
      const from = (slots[index] ?? 0) + room + 4;
      const to = (slots[index + 1] ?? 0) - 4;
      for (let dot = from; dot < to; dot += 8) {
        pixelRect(g, dot, midY, 4, 2, COL.frameDark);
      }
    }

    const roomFill = [COL.titleDeep, MIX.brown, MIX.deepMaroon];
    slots.forEach((rx, index) => {
      bevelRect(g, rx, roomY, room, room, {
        fill: roomFill[index] ?? COL.titleDeep,
        light: COL.frameLight,
        dark: COL.ink,
        thickness: 2,
      });
      if (index === 0) {
        stampSprite(g, HERO_FACE, { "#": COL.accent, e: COL.ink }, rx + room / 2, roomY + room / 2, 2);
      } else if (index === 1) {
        this.chestBox(g, rx + Math.floor(room / 2) - 4, roomY + Math.floor(room / 2) - 4, 9);
      } else {
        stampSprite(g, MONSTER, { o: COL.rival, e: COL.ink, h: COL.paper }, rx + room / 2, roomY + room / 2, 2);
      }
    });
  }

  /* ---------------------------------- fight -------------------------------- */

  private renderFight(m: Metrics, state: RunState): void {
    const level = this.session.level;
    if (!level) return;
    const enemy = activeLevel(level);
    const g = this.gfx();
    const tight = m.h < 420;
    let y = m.y;
    y = this.drawEnemyCard(g, m, y, enemy, tight);
    y = this.drawActStrip(g, m, y, state, enemy);
    y = this.drawDiceTray(g, m, y, state);
    y = this.drawScorePreview(g, m, y, state, enemy, tight);
    y = this.drawPotions(g, m, y, state, tight);
    y = this.drawActions(g, m, y, state);
    if (this.hintMessage) y = this.drawHintBox(g, m, y);
    if (state.result && !state.result.win) y = this.drawDefeatBox(g, m, y, state);
    if (state.chests.length > 0) y = this.drawChests(g, m, y, state);
    if (m.y + m.h - y >= this.sp(m, 30)) this.drawLog(g, m, y, state.log);
  }

  private drawEnemyCard(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    enemy: ActiveLevel,
    tight: boolean,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const h = tight ? u(58) : m.compact ? u(84) : u(72);
    bevelRect(g, m.x, y, m.w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const tx = m.x + 2;
    const ty = y + 2;
    const tw = m.w - 4;
    pixelRect(g, tx, ty, tw, 16, COL.title);
    pixelRect(g, tx, ty + 15, tw, 1, COL.titleDeep);
    pixelRect(g, tx, ty + 16, tw, 1, COL.frameDark);
    pixelRect(g, tx, ty + 17, tw, 1, COL.frameLight);
    pixelRect(g, tx + 5, ty + 5, 6, 6, enemy.boss ? COL.danger : COL.okLight);
    this.text(tx + 15, ty + 8, `${enemy.boss ? "BOSS" : "MINION"} \u00b7 LEVEL ${enemy.levelNum}${enemy.endless ? "+" : ""}`, 12, COL.titleInk, {
      bold: true,
      originY: 0.5,
    });
    if (enemy.event !== "none") {
      this.text(tx + tw - 6, ty + 8, EVENT_DEFS[enemy.event].name.toUpperCase(), 12, COL.warnLight, {
        originX: 1,
        originY: 0.5,
      });
    }

    const bodyY = y + u(24);
    const sprite = tight ? u(24) : m.compact ? u(28) : u(38);
    this.drawEnemySprite(g, m.x + u(8), bodyY, sprite, enemy.boss);
    const textX = m.x + u(8) + sprite + u(8);
    const nameCap = this.cap(m.x + m.w - textX - u(8) - (tight || m.compact ? u(82) : u(96)), 14);
    this.text(textX, bodyY - u(2), fitText(enemy.name, nameCap), 14, COL.ink, { bold: true });

    if (tight) {
      const wellW = u(70);
      const wellX = m.x + m.w - u(8) - wellW;
      wellRect(g, wellX, bodyY - u(2), wellW, 14, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      this.text(wellX + wellW / 2, bodyY + 5, fitText(`T ${enemy.threshold}`, this.cap(wellW - 4, 12)), 12, COL.title, {
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });
    } else if (m.compact) {
      const wellW = u(74);
      const wellX = m.x + m.w - u(8) - wellW;
      wellRect(g, wellX, bodyY, wellW, 16, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      this.text(wellX + wellW / 2, bodyY + 8, fitText(`T ${enemy.threshold}`, this.cap(wellW - 4, 12)), 12, COL.title, {
        bold: true,
        originX: 0.5,
        originY: 0.5,
      });
      const note = `${enemy.note}${enemy.event !== "none" ? ` \u00b7 ${EVENT_DEFS[enemy.event].name}` : ""}`;
      this.text(textX, bodyY + u(18), note, 12, COL.muted, { wrap: m.x + m.w - textX - u(8) });
    } else {
      const note = `${enemy.note}${enemy.event !== "none" ? ` \u00b7 ${EVENT_DEFS[enemy.event].name}` : ""}`;
      const wellW = u(84);
      const wellX = m.x + m.w - u(8) - wellW;
      this.text(textX, bodyY + u(18), note, 12, COL.muted, { wrap: wellX - textX - u(8) });
      wellRect(g, wellX, bodyY - u(2), wellW, u(40), COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      this.text(wellX + wellW / 2, bodyY + u(4), "THRESHOLD", 12, COL.muted, {
        originX: 0.5,
      });
      this.text(wellX + wellW / 2, bodyY + u(16), String(enemy.threshold), 24, COL.title, {
        family: "display",
        originX: 0.5,
      });
    }
    return y + h + u(4);
  }

  private drawEnemySprite(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    boss: boolean,
  ): void {
    const s = Math.max(16, Math.round(size));
    bevelRect(g, x, y, s, s, {
      fill: boss ? MIX.deepMaroon : MIX.deepPurple,
      light: boss ? VGA.red : VGA.magenta,
      dark: COL.ink,
      thickness: 2,
    });
    const scale = Math.max(1, Math.floor((s - 6) / 10));
    stampSprite(g, MONSTER, { o: boss ? COL.danger : COL.rival, e: COL.ink, h: COL.paper }, x + s / 2, y + s / 2, scale);
  }

  private drawActStrip(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
    enemy: ActiveLevel,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const rule = `ACT ${enemy.act}: ${ACT_RULE[enemy.act]}`;
    const pay = enemy.act === 3 && state.equipDisabled;
    const buttonW = u(76);
    const textW = m.w - u(20) - (pay ? buttonW + u(8) : 0);
    const h = u(8) + this.lineCount(rule, 12, textW) * 14;
    wellRect(g, m.x, y, m.w, h, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, m.x + 3, y + 3, 4, h - 6, COL.warnLight);
    this.text(m.x + u(10), y + u(4), rule, 12, COL.ink, { wrap: textW });
    if (pay) {
      this.button(g, m.x + m.w - u(8) - buttonW, y + Math.floor((h - u(18)) / 2), buttonW, u(18), "PAY 40 G", () => {
        this.session.payEquipment();
        this.render();
      });
    }
    return y + h + u(4);
  }

  private drawDiceTray(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const shown = Math.max(0, Math.min(8, state.rollsLeft));
    const pip = 5;
    const pipGap = 2;
    const meterW = Math.max(1, shown) * (pip + pipGap) - pipGap + u(8);
    const meterX = m.x + m.w - meterW;
    wellRect(g, meterX, y - 1, meterW, 13, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    for (let index = 0; index < shown; index += 1) {
      pixelRect(g, meterX + u(4) + index * (pip + pipGap), y + u(2), pip, pip, COL.reward);
    }
    const label = "DICE \u2014 TAP TO PICK \u00b7 HOLD TO KEEP";
    this.text(m.x, y, fitText(label, this.cap(m.w - meterW - u(8), 12)), 12, COL.muted, { bold: true });
    const gap = u(6);
    const size = Math.min(u(56), Math.floor((m.w - gap * 4) / 5));
    const diceY = y + u(16);
    state.dice.forEach((die, index) => {
      this.die(g, m.x + index * (size + gap), diceY, size, die.v, {
        chosen: state.chosen.includes(index),
        held: state.held[index] ?? false,
        interactive: true,
        index,
      });
    });
    return diceY + size + u(6);
  }

  private die(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    value: number,
    options: { chosen?: boolean; held?: boolean; interactive?: boolean; index?: number } = {},
  ): void {
    const { chosen = false, held = false, interactive = false, index = 0 } = options;
    const s = Math.max(20, Math.round(size));
    const left = Math.round(x);
    const top = Math.round(y) - (held ? 2 : 0);

    hardShadow(g, left, top, s, s, 2, COL.ink);
    bevelRect(g, left, top, s, s, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const fx = left + 3;
    const fy = top + 3;
    const fw = s - 6;
    const fh = s - 6;
    wellRect(g, fx, fy, fw, fh, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    if (!chosen) ditherFill(g, fx + 1, fy + 1, fw - 2, fh - 2, COL.paper, COL.paperShade, DITHER.check50, 2);

    const pip = Math.max(2, Math.round(s * 0.1));
    for (const slot of PIPS[value] ?? []) {
      const cx = fx + Math.round((fw * ((slot % 3) + 0.5)) / 3);
      const cy = fy + Math.round((fh * (Math.floor(slot / 3) + 0.5)) / 3);
      pixelRect(g, cx - Math.floor(pip / 2), cy - Math.floor(pip / 2), pip, pip, chosen ? COL.ink : COL.gray);
    }

    if (chosen) {
      pixelRect(g, fx, fy, fw, 1, COL.title);
      pixelRect(g, fx, fy + fh - 1, fw, 1, COL.title);
      pixelRect(g, fx, fy, 1, fh, COL.title);
      pixelRect(g, fx + fw - 1, fy, 1, fh, COL.title);
    }

    if (held) {
      const t = 2;
      const len = Math.max(4, Math.round(s * 0.28));
      const out = 3;
      const bx = left - out;
      const by = top - out;
      const span = s + out * 2;
      const corners: ReadonlyArray<readonly [number, number, number, number]> = [
        [bx, by, len, t],
        [bx, by, t, len],
        [bx + span - len, by, len, t],
        [bx + span - t, by, t, len],
        [bx, by + span - t, len, t],
        [bx, by + span - len, t, len],
        [bx + span - len, by + span - t, len, t],
        [bx + span - t, by + span - len, t, len],
      ];
      for (const [cx, cy, cw, ch] of corners) pixelRect(g, cx, cy, cw, ch, COL.gold);
      stampSprite(g, HOLD_MARK, { "#": COL.titleDeep }, left + s - 6, top + 6, 1);
    }

    if (!interactive) return;
    const press = { at: 0, hold: false };
    const hit = this.add
      .rectangle(left, top, s, s, COL.ink, 0)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      press.at = this.time.now;
      press.hold = pointer.rightButtonDown() || (pointer.event instanceof MouseEvent && pointer.event.shiftKey);
    });
    hit.on("pointerup", () => {
      const long = this.time.now - press.at > 380;
      if (press.hold || long) this.session.toggleHold(index);
      else this.session.toggleDie(index);
      this.render();
    });
    this.objects.push(hit);
  }

  private drawScorePreview(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
    enemy: ActiveLevel,
    tight: boolean,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const h = tight ? u(64) : u(76);
    const breakdown = compute(state, state.chosen);
    const comboName = breakdown.combo >= 0 ? COMBOS[breakdown.combo]?.name ?? "\u2014" : "NO COMBO";

    bevelRect(g, m.x, y, m.w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    this.strip(g, m.x + 2, y + 2, m.w - 4, "COMBO PREVIEW", comboName);

    this.text(m.x + u(8), y + u(22), `${breakdown.str} \u00d7 ${breakdown.acc} = ${breakdown.score}`, 24, COL.ink, {
      family: "display",
    });
    this.text(m.x + m.w - u(8), y + u(24), `THRESHOLD ${enemy.threshold}`, 12, COL.muted, {
      originX: 1,
    });
    if (!tight) {
      this.text(m.x + u(8), y + u(50), `+${breakdown.gold} GOLD FROM FACES`, 12, COL.muted);
    }

    const progress = enemy.threshold > 0 ? breakdown.score / enemy.threshold : 0;
    const color = progress > 1 ? VGA.green : progress >= 0.7 ? VGA.yellow : VGA.red;
    this.meter(
      g,
      m.x + u(8),
      y + h - u(12),
      m.w - u(16),
      8,
      Math.min(1, progress) * METER_SEGMENTS,
      color,
    );
    return y + h + u(4);
  }

  private drawPotions(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
    tight: boolean,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const ids = Object.keys(state.potions).filter((id) => (state.potions[id] ?? 0) > 0);
    if (ids.length === 0) {
      if (tight) return y;
      this.text(m.x, y, "POTIONS \u2014 none yet. The Apothecary sells them.", 12, COL.muted);
      return y + u(18);
    }

    let x = m.x;
    const h = u(20);
    for (const id of ids) {
      const potion = POTIONS.find((entry) => entry.id === id);
      const label = `${potion?.name ?? id} \u00d7${state.potions[id] ?? 0}`;
      const width = Math.min(m.w, u(30) + label.length * 7);
      if (x + width > m.x + m.w) break;
      this.button(g, x, y, width, h, fitText(label, this.cap(width - u(22), 12)), () => {
        this.session.usePotion(id);
        this.render();
      }, { glyph: "potion" });
      x += width + u(4);
    }
    return y + h + u(4);
  }

  private drawActions(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const h = u(30);
    const gap = u(4);
    const width = Math.floor((m.w - gap * 3) / 4);
    this.button(g, m.x, y, width, h, `ROLL (${state.rollsLeft})`, () => {
      this.session.roll();
      this.render();
    }, { disabled: state.rollsLeft <= 0 });
    this.button(g, m.x + width + gap, y, width, h, "ATTACK", () => {
      this.session.attack();
      this.render();
    }, { variant: "primary" });
    this.button(g, m.x + (width + gap) * 2, y, width, h, "HINT", () => this.hint(), {
      variant: "ghost",
    });
    this.button(g, m.x + (width + gap) * 3, y, width, h, "HOLD", () => {
      this.session.toggleHold(this.heldTarget());
      this.render();
    }, { variant: "ghost" });
    return y + h + u(4);
  }

  private drawHintBox(g: Phaser.GameObjects.Graphics, m: Metrics, y: number): number {
    const u = (n: number): number => this.sp(m, n);
    const h = Math.max(u(22), u(8) + this.lineCount(this.hintMessage, 12, m.w - u(34)) * 14);
    bevelRect(g, m.x, y, m.w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.x + u(4), y + u(4), 16, 16, {
      fill: COL.title,
      light: VGA.blue,
      dark: COL.titleDeep,
      thickness: 1,
    });
    this.text(m.x + u(8), y + u(6), "i", 12, COL.titleInk, { bold: true });
    this.text(m.x + u(26), y + u(4), this.hintMessage, 12, COL.ink, { wrap: m.w - u(34) });
    return y + h + u(4);
  }

  private drawDefeatBox(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    const result = state.result;
    if (!result) return y;
    const note = `+${result.gold} consolation gold. Try another combo.`;
    const noteLines = this.lineCount(note, 12, m.w - u(110));
    const h = Math.max(u(56), u(38) + noteLines * 14 + u(6));
    bevelRect(g, m.x, y, m.w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    this.strip(g, m.x + 2, y + 2, m.w - 4, "DEFEAT", `\u2264 ${result.threshold}`);
    pixelRect(g, m.x + 6, y + u(24), 6, 6, COL.danger);
    this.text(m.x + u(18), y + u(20), `${result.score} \u2264 ${result.threshold}`, 16, COL.ink, {
      bold: true,
    });
    this.text(m.x + u(18), y + u(38), note, 12, COL.muted, {
      wrap: m.w - u(110),
    });
    this.button(g, m.x + m.w - u(8) - u(76), y + u(26), u(76), u(22), "RETRY", () => {
      this.session.retry();
      this.render();
    }, { variant: "primary" });
    return y + h + u(4);
  }

  private drawChests(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    state: RunState,
  ): number {
    const u = (n: number): number => this.sp(m, n);
    this.text(m.x, y + 2, "CHESTS", 12, COL.ink, { bold: true });
    let x = m.x + u(50);
    const names: string[] = [];
    for (const id of state.chests) {
      const chest = CHESTS.find((entry) => entry.id === id);
      this.chestBox(g, x, y, u(14));
      x += u(18);
      names.push(chest?.name ?? id);
    }
    const room = m.x + m.w - x - u(4);
    if (room > 30) {
      this.text(x + u(4), y + 2, fitText(names.join(" \u00b7 "), this.cap(room, 12)), 12, COL.muted);
    }
    return y + u(18);
  }

  private drawLog(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    y: number,
    log: readonly string[],
  ): void {
    const u = (n: number): number => this.sp(m, n);
    if (y > m.y + m.h - u(30)) return;
    const h = Math.max(u(30), m.y + m.h - y);
    wellRect(g, m.x, y, m.w, h, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (log.length === 0) {
      this.text(m.x + u(6), y + u(5), "The quest log is empty \u2014 roll the dice to begin.", 12, COL.muted);
      return;
    }
    const lines = Math.max(1, Math.floor((h - u(8)) / LINE_H));
    log.slice(0, lines).forEach((line, index) => {
      this.text(m.x + u(6), y + u(5) + index * LINE_H, fitText(line, this.cap(m.w - u(12), 12)), 12, index === 0 ? COL.ink : COL.muted);
    });
  }

  /* ---------------------------------- shop --------------------------------- */

  private renderShop(m: Metrics, state: RunState): void {
    const g = this.gfx();
    const u = (n: number): number => this.sp(m, n);
    if (this.shopLevel !== state.levelNum || this.shopTabKey !== state.shopTab) {
      this.shopLevel = state.levelNum;
      this.shopTabKey = state.shopTab;
      this.shopPage = 0;
    }
    let y = m.y;

    /* Merchant window strip. */
    const headerH = u(20);
    bevelRect(g, m.x, y, m.w, headerH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    this.strip(g, m.x + 2, y + 2, m.w - 4, "MERCHANT", `${state.gold} GOLD \u00b7 LEVEL ${state.levelNum}`);
    y += headerH + u(6);

    /* Shopping dice. */
    this.text(m.x, y, "SHOPPING DICE \u2014 SPEND THEM BY BUYING", 12, COL.muted, { bold: true });
    y += u(16);
    const gap = u(6);
    const size = Math.min(u(32), Math.floor((m.w - gap * 4) / 5));
    state.shopDice.forEach((value, index) => {
      this.die(g, m.x + index * (size + gap), y, size, value, {
        chosen: Boolean(state.shopAssign[index]),
      });
    });
    y += size + u(6);

    /* Tabs. */
    const tabGap = u(4);
    const tabW = Math.floor((m.w - tabGap * 2) / 3);
    TABS.forEach(([tab, label], index) => {
      this.button(g, m.x + index * (tabW + tabGap), y, tabW, u(24), label.toUpperCase(), () => {
        this.session.setShopTab(tab);
        this.render();
      }, { variant: state.shopTab === tab ? "primary" : "plain" });
    });
    y += u(28);

    /* Latest feedback: hint first, then the newest log line. */
    const status = this.hintMessage || state.log[0] || "";
    if (status) {
      wellRect(g, m.x, y, m.w, u(18), COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      this.text(m.x + u(6), y + u(3), fitText(status, this.cap(m.w - u(12), 12)), 12, this.hintMessage ? COL.ok : COL.muted);
      y += u(22);
    }

    /* Item grid. */
    const items = this.shopItems(state);
    const columns = m.compact ? 1 : 2;
    const rowCount = m.h < 420 ? 2 : m.compact ? 4 : 3;
    const pageSize = columns * rowCount;
    const pages = Math.max(1, Math.ceil(items.length / pageSize));
    if (this.shopPage >= pages) this.shopPage = pages - 1;
    const pageItems = items.slice(this.shopPage * pageSize, this.shopPage * pageSize + pageSize);
    const cardGap = u(6);
    const cardW = Math.floor((m.w - cardGap * (columns - 1)) / columns);
    const rows = rowCount;
    const footerH = u(30);
    const cardH = Math.max(
      u(44),
      Math.min(u(88), Math.floor((m.y + m.h - y - footerH - cardGap * (rows - 1)) / rows)),
    );

    pageItems.forEach((item, position) => {
      const col = position % columns;
      const row = Math.floor(position / columns);
      const x = m.x + col * (cardW + cardGap);
      const cardY = y + row * (cardH + cardGap);
      this.shopCard(g, m, x, cardY, cardW, cardH, item);
    });

    /* Footer: paging + next fight. */
    const footerY = Math.min(y + rows * (cardH + cardGap) + u(2), m.y + m.h - footerH);
    if (pages > 1) {
      const navW = u(26);
      this.button(g, m.x, footerY, navW, u(24), "<", () => {
        this.shopPage = Math.max(0, this.shopPage - 1);
        this.render();
      }, { disabled: this.shopPage === 0 });
      this.text(m.x + navW + u(6), footerY + u(5), `${this.shopPage + 1}/${pages}`, 12, COL.muted);
      this.button(g, m.x + navW + u(38), footerY, navW, u(24), ">", () => {
        this.shopPage = Math.min(pages - 1, this.shopPage + 1);
        this.render();
      }, { disabled: this.shopPage >= pages - 1 });
    }
    const nextW = u(118);
    this.button(g, m.x + m.w - nextW, footerY, nextW, u(26), "NEXT FIGHT \u2192", () => {
      this.session.nextFight();
      this.render();
    }, { variant: "primary" });
  }

  private shopCard(
    g: Phaser.GameObjects.Graphics,
    m: Metrics,
    x: number,
    y: number,
    w: number,
    h: number,
    item: ShopItem,
  ): void {
    const u = (n: number): number => this.sp(m, n);
    bevelRect(g, x, y, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const icon = u(20);
    wellRect(g, x + u(6), y + u(6), icon, icon, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    this.shopGlyph(g, item.key, x + u(6) + Math.floor(icon / 2), y + u(6) + Math.floor(icon / 2), icon);

    const textX = x + u(6) + icon + u(6);
    const titleCap = this.cap(x + w - textX - u(6) - (item.owned ? u(12) : 0), 12);
    this.text(textX, y + u(6), fitText(item.title, titleCap), 12, COL.ink, {
      bold: true,
    });
    if (item.owned) pixelRect(g, x + w - u(12), y + u(9), 6, 6, COL.ok);
    const detailCap = this.cap(w - u(12), 12);
    const detailLines = Math.max(1, Math.floor((h - u(56)) / 14));
    this.text(x + u(6), y + u(24), fitText(item.detail, detailCap * detailLines), 12, COL.muted, {
      wrap: w - u(12),
    });

    const buttonW = u(62);
    const buttonH = u(18);
    this.button(
      g,
      x + w - u(6) - buttonW,
      y + h - u(6) - buttonH,
      buttonW,
      buttonH,
      item.owned ? "OWNED" : `${item.cost} G`,
      () => {
        if (item.disabled) return;
        item.buy();
        this.render();
      },
      { variant: item.disabled ? "ghost" : "primary", disabled: item.disabled },
    );
  }

  private shopGlyph(
    g: Phaser.GameObjects.Graphics,
    key: string,
    cx: number,
    cy: number,
    box: number,
  ): void {
    if (key.startsWith("face")) {
      const value = Number(key.slice(4)) || 1;
      const s = Math.min(box - 6, 14);
      const left = cx - Math.floor(s / 2);
      const top = cy - Math.floor(s / 2);
      bevelRect(g, left, top, s, s, {
        fill: COL.paper,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      const pip = 2;
      for (const slot of PIPS[value] ?? []) {
        pixelRect(
          g,
          left + Math.round((s * ((slot % 3) + 0.5)) / 3) - 1,
          top + Math.round((s * (Math.floor(slot / 3) + 0.5)) / 3) - 1,
          pip,
          pip,
          COL.ink,
        );
      }
      return;
    }
    if (key.startsWith("potion")) {
      this.stampGlyph(g, "potion", cx, cy, box >= 20 ? 2 : 1);
      return;
    }
    if (key.startsWith("equip")) {
      this.stampGlyph(g, "shield", cx, cy, box >= 20 ? 2 : 1);
      return;
    }
    this.stampGlyph(g, "star", cx, cy, box >= 20 ? 2 : 1);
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

  private renderEnd(m: Metrics, state: RunState): void {
    const g = this.gfx();
    const u = (n: number): number => this.sp(m, n);
    let y = m.y;
    const campaignDone = state.cleared >= CAMPAIGN_LEVELS;

    const title = state.won ? (campaignDone ? "QUEST COMPLETE" : "CHAPTER CLEARED") : "RUN OVER";
    const blurb = state.won
      ? campaignDone
        ? "All 100 handcrafted levels cleared. Endless 101+ is open."
        : "The adventure continues."
      : "A boss ended this run. Try another hero or build.";
    const blurbLines = this.lineCount(blurb, 12, m.w - u(28));
    const cellH = u(40);
    const cellGap = u(6);
    const wellTop = y + u(20) + blurbLines * LINE_H + u(8);
    const boxH = wellTop - y + cellH * 2 + cellGap + u(8);

    bevelRect(g, m.x, y, m.w, boxH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    this.strip(g, m.x + 2, y + 2, m.w - 4, title, state.won ? "VICTORY" : "DEFEAT");
    pixelRect(g, m.x + 6, y + u(24), 6, 6, state.won ? COL.okLight : COL.danger);
    this.text(m.x + u(18), y + u(20), blurb, 12, COL.muted, { wrap: m.w - u(28) });

    const cells: ReadonlyArray<readonly [string, string, number]> = [
      ["LEVELS", String(state.cleared), COL.okLight],
      ["GOLD", String(state.gold), COL.gold],
      ["BEST", String(this.session.best), COL.accent],
      ["LAST", String(state.lastScore), COL.reward],
    ];
    const cellW = Math.floor((m.w - u(16) - cellGap) / 2);
    cells.forEach(([label, value, lamp], index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      this.drawStatWell(
        g,
        m.x + u(8) + col * (cellW + cellGap),
        wellTop + row * (cellH + cellGap),
        cellW,
        cellH,
        label,
        value,
        lamp,
      );
    });

    y += boxH + u(6);
    if (state.won) {
      this.button(g, m.x, y, u(150), u(28), "CONTINUE TO 101+", () => {
        this.session.continueEndless();
        this.render();
      }, { variant: "primary" });
      y += u(34);
    }
    this.button(g, m.x, y, u(150), u(28), "NEW QUEST", () => this.restartRun(), {
      variant: state.won ? "plain" : "primary",
    });
    y += u(36);

    this.drawLog(g, m, y, state.log);
  }

  /* ------------------------------- primitives ------------------------------ */

  private button(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    onClick: () => void,
    options: {
      variant?: "plain" | "primary" | "ghost" | "danger";
      disabled?: boolean;
      glyph?: GlyphKind;
    } = {},
  ): void {
    const { variant = "plain", disabled = false } = options;
    const w = Math.round(width);
    const h = Math.round(height);
    const px = Math.round(x);
    const py = Math.round(y);
    if (w <= 0 || h <= 0) return;

    let fill: number = COL.frame;
    let light: number = COL.frameLight;
    let dark: number = COL.frameDark;
    if (variant === "primary") {
      fill = COL.title;
      light = VGA.blue;
      dark = COL.titleDeep;
    } else if (variant === "danger") {
      fill = VGA.maroon;
      light = VGA.red;
      dark = MIX.deepMaroon;
    } else if (variant === "ghost") {
      fill = COL.paperShade;
      light = COL.paper;
      dark = COL.frameDark;
    }

    if (disabled) {
      wellRect(g, px, py, w, h, COL.paperShade, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    } else {
      bevelRect(g, px, py, w, h, { fill, light, dark, thickness: 2 });
      pixelRect(g, px + 2, py + 2, w - 4, 1, variant === "primary" ? VGA.blue : COL.frameLight);
    }

    const glyphRoom = options.glyph ? 18 : 0;
    if (options.glyph) this.stampGlyph(g, options.glyph, px + 10, py + Math.floor(h / 2), 1);

    const color = disabled
      ? COL.gray
      : variant === "primary" || variant === "danger"
        ? COL.titleInk
        : COL.ink;
    const labelCap = this.cap(w - glyphRoom - 6, 12);
    this.text(
      px + glyphRoom + Math.floor((w - glyphRoom) / 2),
      py + Math.floor(h / 2),
      fitText(label, labelCap),
      12,
      color,
      { bold: true, originX: 0.5, originY: 0.5 },
    );

    if (disabled) return;
    const hit = this.add
      .rectangle(px, py, w, h, COL.ink, 0)
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true });
    hit.on("pointerup", () => onClick());
    this.objects.push(hit);
  }

  /* --------------------------------- result -------------------------------- */

  get summary(): RunSummary | null {
    return this.lastSummary;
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
}
