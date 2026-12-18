/*
 * Phaser view for Mafia Empire. Rules and economy live in logic.ts, campaign
 * state in session.ts; this file draws the don's office - the ledger, the
 * racket map and the action bar - and turns pointer, keyboard and touch-pad
 * input into session actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x office on a dithered teal
 * desktop. The ledger is a raised silver window with progress meters in
 * sunken wells, the racket map is a maroon board of stamped safehouses, and
 * the action bar is a row of beveled buttons. Colours are VGA/MIX steps from
 * the cartridge; no gradients, rounded chrome or transparency.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ACTION_LABELS,
  ACTION_ORDER,
  CAMPAIGN_TOTAL,
  MAX_TERRITORIES,
  TERRITORY_COLS,
  TERRITORY_SLOTS,
  aiTierName,
  bribeCost,
  canAfford,
  expandCost,
  extortIncome,
  formatMoney,
  formatTime,
  launderingCost,
  recruitCost,
  weaponCost,
  type MafiaActionType,
  type MafiaCheat,
} from "./logic";
import { MafiaSession, type MafiaResult } from "./session";

/* Cartridge roles: maroon field, silver surface, yellow accent. */
const C = cartridge("mafia-empire");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const DANGER = C.danger;
const TEXT = C.text;

/* OS 9x chrome. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const SILVER = VGA.silver;

/* Cached dither tiles: the desktop and the racket board bake once. */
const TEX_DESK = "mafia-empire-desk";
const TEX_MAP = "mafia-empire-map";

/* Tested pixel-font steps and the approximate advance of the mono face. */
const TEXT_STEPS: readonly PixelTextSize[] = [12, 14, 16, 24, 32, 40];
const CHAR_RATIO = 0.62;

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  safehouse: [
    "...###...",
    "..#####..",
    ".#######.",
    "#########",
    ".#.....#.",
    ".#.#.#.#.",
    ".#.#.#.#.",
    ".#..#..#.",
    ".#######.",
  ],
  business: [
    "..#####..",
    ".#.....#.",
    "#########",
    "#.#.#.#.#",
    "#########",
    "#.......#",
    "#.##.##.#",
    "#.##.##.#",
    "#########",
  ],
  dice: [
    "..#####..",
    ".#.....#.",
    "#.##....#",
    "#.##....#",
    "#.......#",
    "#....##.#",
    "#....##.#",
    ".#.....#.",
    "..#####..",
  ],
} as const;

const DIGITS = ["1", "2", "3", "4", "5", "6"] as const;

const PAD_ACTIONS: readonly MafiaActionType[] = ACTION_ORDER;

interface Layout {
  width: number;
  height: number;
  margin: number;
  infoHeight: number;
  mapTop: number;
  mapHeight: number;
  cardW: number;
  cardH: number;
  gap: number;
  actionTop: number;
  actionCols: number;
  actionW: number;
  actionH: number;
  actionGap: number;
}

export interface MafiaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/** Largest tested pixel-font step no bigger than `size` (12 is the floor). */
function step(size: number): PixelTextSize {
  let best: PixelTextSize = 12;
  for (const candidate of TEXT_STEPS) {
    if (candidate <= size) best = candidate;
  }
  return best;
}

function textWidth(value: string, size: number): number {
  return Math.ceil(value.length * size * CHAR_RATIO);
}

function fitText(value: string, size: number, maxPx: number): string {
  const max = Math.max(3, Math.floor(maxPx / (size * CHAR_RATIO)));
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class MafiaEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MafiaSceneHooks;
  private readonly session: MafiaSession;
  private root: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private hintText = "";
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private padVisible = false;
  private ready = false;

  constructor(shell: GameShell, hooks: MafiaSceneHooks) {
    super("mafia-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MafiaSession({
      onHud: () => {
        if (!this.ready) return;
        this.renderAll();
        this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    const deskKey = patternTexture(this, TEX_DESK, DESK, DESK_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, deskKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.root = this.add.container(0, 0);
    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.bindKeyboard();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.hintTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (this.blocked()) return;
    this.session.tick(delta / 1000);
    for (const action of PAD_ACTIONS) {
      if (this.shell.consumePress(0, action)) this.perform(action);
    }
    if (this.shell.consumePress(0, "hint")) this.showHint();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.hideDialogs();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.hideDialogs();
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.hideDialogs();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.hideDialogs();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  perform(action: MafiaActionType): void {
    if (this.blocked()) return;
    const result = this.session.perform(action);
    if (!result.ok) this.toast(result.message);
  }

  cheat(kind: MafiaCheat): void {
    this.session.cheat(kind);
    this.renderAll();
    this.updateHud();
  }

  showHint(): void {
    if (this.blocked()) return;
    this.toast(this.session.hint().text);
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const digitCodes = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX"] as const;
    digitCodes.forEach((code, index) => {
      const action = ACTION_ORDER[index];
      if (!action) return;
      keyboard.on(`keydown-${code}`, () => this.perform(action));
    });
    keyboard.on("keydown-SPACE", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.perform("extort");
    });
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-H", () => {
      if (!this.blocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.blocked()) this.hooks.onCheats();
    });
    keyboard.on("keydown-R", () => {
      if (!this.blocked()) this.restartLevel();
    });
    keyboard.on("keydown-N", () => {
      if (this.session.over) this.nextLevel();
    });
    keyboard.addCapture("SPACE,ONE,TWO,THREE,FOUR,FIVE,SIX");
  }

  private blocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private hideDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
  }

  private toast(message: string): void {
    this.hintText = message;
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2600, () => {
      this.hintText = "";
      this.renderAll();
    });
    this.renderAll();
  }

  private onResize(): void {
    this.wall?.setSize(this.scale.width, this.scale.height);
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: MafiaResult): void {
    const targetLabel = `${result.objective === "networth" ? "NW " : ""}$${formatMoney(result.target)}`;
    const title = result.won
      ? result.reason === "cheat"
        ? "Menang instan"
        : `Level ${result.level}${result.endless ? " (Endless)" : ""} Selesai`
      : result.reason === "rival"
        ? "Rival Menguasai Kota"
        : "Waktu Habis";
    const why = result.won
      ? `Target ${targetLabel} tercapai dengan $${formatMoney(result.metric)}.`
      : result.reason === "rival"
        ? `Bar rival penuh sebelum target ${targetLabel} tercapai.`
        : `Waktu habis. Target ${targetLabel} belum tercapai ($${formatMoney(result.metric)}).`;
    const suffix = result.cheated
      ? " Cheat aktif: progres tidak disimpan."
      : result.best
        ? " Rekor baru!"
        : "";
    const body =
      `${why} ${result.levelName} · ${result.objective === "networth" ? "Net worth" : "Kas"} ` +
      `$${formatMoney(result.metric)} / $${formatMoney(result.target)}.${suffix}`;

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label:
          result.level >= CAMPAIGN_TOTAL
            ? "Mulai Endless 101"
            : result.endless
              ? "Next Endless"
              : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const { level, state, levelIndex } = this.session;
    const rivalPct = Math.floor(Math.min(1, this.session.rival) * 100);
    this.shell.setChip("level", this.session.endless ? `${levelIndex}+` : `${levelIndex}/${CAMPAIGN_TOTAL}`);
    this.shell.setChip(
      "target",
      `${level.objective === "networth" ? "NW " : ""}$${formatMoney(level.targetMoney)}`,
    );
    this.shell.setChip("time", formatTime(this.session.remainingSec));
    this.shell.setChip("rival", `${aiTierName(level.ai.skill)} · ${rivalPct}%`);
    this.shell.setChip("money", `$${formatMoney(state.money)}`);
    this.shell.setChip("thugs", String(state.thugs));
    this.shell.setChip("influence", String(state.influence));
    this.shell.setChip("rank", state.rank);
    const best = this.session.bestMetric;
    this.shell.setChip("best", best === null ? "—" : `$${formatMoney(best)}`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const layout = this.computeLayout();
    this.drawInfo(layout);
    this.drawMap(layout);
    this.drawActions(layout);
  }

  private computeLayout(): Layout {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = clamp(width * 0.015, 8, 14);
    const compact = width < 640 || height < 430;
    const infoHeight = clamp(height * 0.17, 72, 92);
    const actionCols = compact ? 2 : 3;
    const actionRows = Math.ceil(ACTION_ORDER.length / actionCols);
    const actionGap = 6;
    /* 44px keeps every action button a legal touch target. */
    const actionH = clamp((height * (compact ? 0.19 : 0.15)) / actionRows, 44, 56);
    const actionsHeight = actionRows * actionH + (actionRows - 1) * actionGap;
    const padReserve = this.padVisible ? Math.min(84, height * 0.16) : 0;
    const actionTop = height - margin - actionsHeight - padReserve;
    const mapTop = margin + infoHeight + margin;
    const mapHeight = Math.max(44, actionTop - 18 - mapTop);
    const gap = 6;
    const cardW = (width - margin * 2 - gap * (TERRITORY_COLS - 1)) / TERRITORY_COLS;
    const rows = Math.ceil(TERRITORY_SLOTS / TERRITORY_COLS);
    const boardH = mapHeight - 26;
    const cardH = Math.min(cardW * 0.72, Math.max(10, (boardH - gap * (rows - 1) - 8) / rows));
    const actionW = (width - margin * 2 - actionGap * (actionCols - 1)) / actionCols;
    return {
      width,
      height,
      margin,
      infoHeight,
      mapTop,
      mapHeight,
      cardW,
      cardH,
      gap,
      actionTop,
      actionCols,
      actionW,
      actionH,
      actionGap,
    };
  }

  /* -------------------------------- the ledger ------------------------------- */

  private drawInfo(layout: Layout): void {
    const { margin, infoHeight, width } = layout;
    const x = margin;
    const y = margin;
    const w = width - margin * 2;
    const g = this.graphics();
    hardShadow(g, x, y, w, infoHeight, 2, INK);
    bevelRect(g, x, y, w, infoHeight, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(g, x + 2, y + 20, w - 4, 1, TITLE_DEEP);

    const { level } = this.session;
    const compact = infoHeight < 88;
    const timer = formatTime(this.session.remainingSec);
    const urgent = this.session.remainingSec <= 10;
    const timerW = textWidth(timer, 16) + 8;
    if (urgent) pixelRect(g, x + w - timerW - 5, y + 3, timerW, 16, DANGER);
    const title = compact
      ? `LV ${this.session.levelIndex} · ${level.name}`
      : `DON'S OFFICE · LV ${this.session.levelIndex}${this.session.endless ? "+" : ""}`;
    this.label(x + 6, y + 3, fitText(title, 12, w - timerW - 20), 12, TEXT, 0, 0, true);
    this.label(x + w - 5, y + 2, timer, 16, urgent ? TEXT : ACCENT, 1, 0, true);

    const left = x + 6;
    const right = x + w - 6;
    const metricPct = clamp(this.session.metric / Math.max(1, level.targetMoney), 0, 1);
    const rivalPct = clamp(this.session.rival, 0, 1);
    let rowY = y + 26;
    let barH = 6;
    if (!compact) {
      this.label(left, y + 24, fitText(level.name, 14, w - 12), 14, INK, 0, 0, true);
      rowY = y + 42;
      barH = 8;
    }
    this.meter(
      g,
      left,
      rowY,
      right,
      level.objective === "networth" ? "NW" : "KAS",
      `$${formatMoney(this.session.metric)} / $${formatMoney(level.targetMoney)}`,
      metricPct,
      barH,
      VGA.green,
    );
    this.meter(
      g,
      left,
      rowY + 20,
      right,
      "RIVAL",
      `${aiTierName(level.ai.skill)} · ${Math.floor(rivalPct * 100)}%`,
      rivalPct,
      barH,
      rivalPct > 0.7 ? VGA.maroon : rivalPct > 0.4 ? VGA.olive : VGA.green,
    );
  }

  /** One ledger line: caption, sunken segmented track and the figure. */
  private meter(
    g: Phaser.GameObjects.Graphics,
    left: number,
    y: number,
    right: number,
    caption: string,
    value: string,
    pct: number,
    height: number,
    color: number,
  ): void {
    const captionW = textWidth(caption, 12) + 4;
    const valueW = textWidth(value, 12) + 4;
    this.label(left, y, caption, 12, MUTED, 0, 0, true);
    this.label(right, y, value, 12, INK, 1, 0, true);
    const barX = left + captionW;
    const barW = Math.max(12, right - valueW - barX);
    const barY = y + 12;
    wellRect(g, barX - 1, barY - 1, barW + 2, height + 2, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segments(g, barX, barY, barW, height, pct, color);
  }

  /** Blocky meter: discrete segments on a 2px grid, never a smooth gradient. */
  private segments(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    const seg = h >= 8 ? 6 : 4;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : SURFACE_DEEP);
    }
  }

  /* ------------------------------ the racket map ----------------------------- */

  private drawMap(layout: Layout): void {
    const { margin, width, mapTop, mapHeight, cardW, cardH, gap } = layout;
    const x = margin;
    const y = mapTop;
    const w = width - margin * 2;
    const h = mapHeight;
    const { state } = this.session;

    const frame = this.graphics();
    hardShadow(frame, x, y, w, h, 2, INK);
    bevelRect(frame, x, y, w, h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(frame, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(frame, x + 2, y + 20, w - 4, 1, TITLE_DEEP);

    this.label(x + 6, y + 3, "WILAYAH · RACKETS", 12, TEXT, 0, 0, true);
    const ledger = `${state.rank} · ${state.territories}/${MAX_TERRITORIES} · HARI ${Math.floor(state.day)}`;
    this.label(
      x + w - 6,
      y + 3,
      fitText(ledger, 12, w - textWidth("WILAYAH · RACKETS", 12) - 26),
      12,
      TEXT,
      1,
      0,
      true,
    );

    const ix = x + 4;
    const iy = y + 22;
    const iw = w - 8;
    const ih = h - 26;
    if (iw <= 8 || ih <= 8) return;

    const mapKey = patternTexture(this, TEX_MAP, FIELD, FIELD_DEEP, DITHER.check25, 4);
    const board = this.add.tileSprite(ix, iy, iw, ih, mapKey).setOrigin(0, 0);
    this.root?.add(board);

    const g = this.graphics();
    bevelRect(g, ix, iy, iw, ih, {
      light: SURFACE_DEEP,
      dark: CHROME_LIGHT,
      thickness: 1,
      raised: false,
    });

    const cols = TERRITORY_COLS;
    const rows = Math.ceil(TERRITORY_SLOTS / cols);
    const totalW = cardW * cols + gap * (cols - 1);
    const totalH = cardH * rows + gap * (rows - 1);
    const startX = ix + (iw - totalW) / 2;
    const startY = iy + Math.max(2, (ih - totalH - 16) / 2);

    for (let index = 0; index < TERRITORY_SLOTS; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      this.drawRacket(
        g,
        startX + col * (cardW + gap),
        startY + row * (cardH + gap),
        cardW,
        cardH,
        index,
        index < state.territories,
      );
    }

    const hqY = startY + totalH + 8;
    if (hqY + 14 < iy + ih) {
      const cx = ix + iw / 2;
      pixelEllipse(g, cx - 38, hqY + 6, 6, 6, ACCENT);
      pixelEllipseOutline(g, cx - 38, hqY + 6, 6, 6, VGA.olive, 2);
      this.label(cx - 28, hqY, "MARKAS", 12, ACCENT, 0, 0, true);
    }
  }

  /** One racket slot: a stamped safehouse when owned, a dashed plot when not. */
  private drawRacket(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    index: number,
    owned: boolean,
  ): void {
    const cx = x + w / 2;
    if (owned) {
      bevelRect(g, x, y, w, h, {
        fill: FIELD,
        light: VGA.red,
        dark: FIELD_DEEP,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + h - 4, w - 4, 2, ACCENT);
      if (h >= 40 && w >= 48) {
        const icon = index % 3 === 0 ? ICONS.safehouse : index % 3 === 1 ? ICONS.business : ICONS.dice;
        stampSprite(g, icon, { "#": ACCENT }, cx, y + h * 0.42, w >= 110 ? 2 : 1);
      }
      this.label(cx, y + 3, `W${index + 1}`, 12, ACCENT, 0.5, 0, true);
      if (h >= 34) this.label(cx, y + h - 16, "AMAN", 12, TEXT, 0.5, 0, true);
    } else {
      this.dashedFrame(g, x, y, w, h, SURFACE_DEEP);
      this.label(cx, y + 3, `W${index + 1}`, 12, SILVER, 0.5, 0, true);
      if (h >= 34) this.label(cx, y + h - 16, "KOSONG", 12, SILVER, 0.5, 0, true);
    }
  }

  /** Dashed footprint for an unclaimed plot; no fill, so the board shows through. */
  private dashedFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
  ): void {
    const dash = 3;
    for (let dx = 0; dx < w; dx += dash * 2) {
      const run = Math.min(dash, w - dx);
      pixelRect(g, x + dx, y, run, 1, color);
      pixelRect(g, x + dx, y + h - 1, run, 1, color);
    }
    for (let dy = 0; dy < h; dy += dash * 2) {
      const run = Math.min(dash, h - dy);
      pixelRect(g, x, y + dy, 1, run, color);
      pixelRect(g, x + w - 1, y + dy, 1, run, color);
    }
  }

  /* ------------------------------- action bar -------------------------------- */

  private drawActions(layout: Layout): void {
    const { margin, actionTop, actionCols, actionW, actionH, actionGap, width } = layout;

    const hint = this.hintText || this.session.level.note;
    const stripW = width - margin * 2;
    const strip = this.graphics();
    wellRect(strip, margin, actionTop - 18, stripW, 16, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(margin + 5, actionTop - 16, fitText(hint, 12, stripW - 10), 12, INK);

    ACTION_ORDER.forEach((action, index) => {
      const col = index % actionCols;
      const row = Math.floor(index / actionCols);
      const x = margin + col * (actionW + actionGap);
      const y = actionTop + row * (actionH + actionGap);
      const info = this.actionInfo(action);
      const primary = action === "extort";
      const g = this.graphics();

      hardShadow(g, x, y, actionW, actionH, 2, INK);
      bevelRect(g, x, y, actionW, actionH, {
        fill: primary ? FIELD : SURFACE,
        light: primary ? VGA.red : CHROME_LIGHT,
        dark: primary ? FIELD_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!info.enabled) {
        ditherFill(g, x + 2, y + 2, actionW - 4, actionH - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
      }

      wellRect(g, x + 6, y + 6, 16, 14, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + 14, y + 7, DIGITS[index] ?? "", 12, INK, 0.5, 0, true);

      const labelSize = step(actionH >= 40 ? 14 : 12);
      const labelX = x + 28;
      const labelW = actionW - 34;
      this.label(
        labelX,
        y + 5,
        fitText(info.label, labelSize, labelW),
        labelSize,
        info.enabled ? (primary ? TEXT : INK) : MUTED,
        0,
        0,
        true,
      );
      this.label(
        labelX,
        y + 5 + labelSize + 3,
        fitText(info.detail, 12, labelW),
        12,
        info.enabled ? (primary ? ACCENT : TITLE) : MUTED,
        0,
        0,
        true,
      );

      if (info.enabled) {
        const zone = this.add.zone(x, y, actionW, actionH).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.perform(action));
        this.root?.add(zone);
      }
    });
  }

  private actionInfo(action: MafiaActionType): { label: string; detail: string; enabled: boolean } {
    const { state, level } = this.session;
    const playable = !this.session.over;
    switch (action) {
      case "extort":
        return {
          label: ACTION_LABELS.extort,
          detail: `+$${formatMoney(extortIncome(state, level))}`,
          enabled: playable,
        };
      case "recruit":
        return {
          label: ACTION_LABELS.recruit,
          detail: `-$${formatMoney(recruitCost(level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "bribe":
        return {
          label: ACTION_LABELS.bribe,
          detail: `-$${formatMoney(bribeCost(level))} · +10 pengaruh`,
          enabled: playable && canAfford(state, action, level),
        };
      case "weapons":
        return {
          label: `${ACTION_LABELS.weapons} Lv.${state.upgrades.weapons + 1}`,
          detail: `-$${formatMoney(weaponCost(state, level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "laundering":
        return {
          label: `${ACTION_LABELS.laundering} Lv.${state.upgrades.laundering + 1}`,
          detail: `-$${formatMoney(launderingCost(state, level))}`,
          enabled: playable && canAfford(state, action, level),
        };
      case "expand":
        return {
          label: ACTION_LABELS.expand,
          detail: `-$${formatMoney(expandCost(level))} · -50 pengaruh`,
          enabled: playable && canAfford(state, action, level),
        };
    }
  }

  /* --------------------------------- helpers --------------------------------- */

  private graphics(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.root?.add(g);
    return g;
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    bold = false,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, value, pixelTextStyle(size, hex(color), { bold }))
      .setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
