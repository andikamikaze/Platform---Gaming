/*
 * Phaser view for Military Empire: the war-room board, the building
 * compounds, the tax order and the intelligence panel. Rules live in
 * logic.ts, campaign state in session.ts.
 *
 * Visuals follow the shared pixel kit: an OS 9x war room on a dithered teal
 * desktop. Panels are raised silver windows with navy title strips, values sit
 * in sunken white wells, the campaign board is a sunken olive map with stamped
 * building insignia, and the command bar carries the supply wells and key caps.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherPolygon,
  fillPolygon,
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
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  BUILDING_KEYS,
  BUILDING_LABELS,
  buildCost,
  clamp,
  formatMoney,
  formatTime,
  hqMultiplier,
  production,
  rivalReachSecond,
  taxAmount,
  type BuildingKey,
} from "./logic";
import { MilitarySession, type CheatId, type MilitaryResult } from "./session";

/* Fixed war-room canvas: the whole board scales to fit the shell stage. */
const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: olive field, silver surface, yellow accent. */
const C = cartridge("military-empire-tycoon");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* VGA chrome for the OS 9x war room. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WALL = VGA.teal;
const WALL_DEEP = MIX.deepTeal;
const GOLD = VGA.yellow;
const ARMY = VGA.green;
const ARMY_DEEP = MIX.deepGreen;

/* Cached dither tiles: wallpaper and map field are baked once per texture. */
const TEX_WALL = "military-empire-tycoon-wall";
const TEX_MAP = "military-empire-tycoon-map";

/* War-room geometry, in design space. */
const MAP_PANEL = { x: 8, y: 8, w: 632, h: 430 } as const;
const INTEL_PANEL = { x: 648, y: 8, w: 304, h: 430 } as const;
const COMMAND_BAR = { x: 8, y: 446, w: 944, h: 86 } as const;
const MAP_WELL = { x: 16, y: 36, w: 616, h: 346 } as const;
const TAX_RECT: Rect = { left: 16, top: 386, width: 616, height: 44 };
const HQ_CARD: Rect = { left: 24, top: 44, width: 600, height: 110 };
const OUTPOSTS: ReadonlyArray<readonly [BuildingKey, Rect]> = [
  ["mine", { left: 24, top: 162, width: 296, height: 100 }],
  ["refinery", { left: 328, top: 162, width: 296, height: 100 }],
  ["barracks", { left: 24, top: 270, width: 296, height: 100 }],
  ["trainingCamp", { left: 328, top: 270, width: 296, height: 100 }],
];

/* Chunky 1-bit insignia, stamped through stampSprite(). */
const SPRITES: Record<BuildingKey, readonly string[]> = {
  hq: [
    ".....#.....",
    "....###....",
    "....###....",
    "###########",
    ".#########.",
    "..#######..",
    "..#######..",
    ".###...###.",
    "##.......##",
  ],
  mine: [
    "..########..",
    ".##......##.",
    "##........##",
    ".....##.....",
    "....##......",
    "...##.......",
    "..##........",
    ".##.........",
    "##..........",
  ],
  refinery: [
    ".....##.....",
    "....####....",
    "....####....",
    "...##..##...",
    "...##..##...",
    "..##....##..",
    "..##....##..",
    ".##......##.",
    "##........##",
    "############",
  ],
  barracks: [
    ".....##.....",
    "....####....",
    "...######...",
    "..########..",
    ".##########.",
    "############",
    "##........##",
    "##........##",
  ],
  trainingCamp: [
    "...#####...",
    "..#.....#..",
    ".#.......#.",
    "#..#####..#",
    "#..#...#..#",
    "#..#.#.#..#",
    "#..#...#..#",
    "#..#####..#",
    ".#.......#.",
    "..#.....#..",
    "...#####...",
  ],
};

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

type FocusItem = BuildingKey | "tax";
const FOCUS_ITEMS: readonly FocusItem[] = [...BUILDING_KEYS, "tax"];
const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "tax"] as const;

export interface MilitarySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function wrapText(value: string, max: number): string[] {
  const words = value.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (candidate.length > max && line) {
      lines.push(line);
      line = word;
    } else {
      line = candidate;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** Phaser view for military-empire-tycoon; all rules live in logic.ts/session.ts. */
export class MilitaryEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: MilitarySceneHooks;
  private readonly session: MilitarySession;
  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private focusIndex = 0;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: MilitarySceneHooks) {
    super("military-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MilitarySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, WALL, WALL_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0);
    this.world = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isDialogOpen() && !this.shell.isPaused()) this.session.tick(delta);
    const pressed = new Set<string>();
    for (const control of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) pressed.add(control);
    }
    if (pressed.size === 0 || this.keysBlocked()) return;
    if (pressed.has("left") || pressed.has("up")) this.moveFocus(-1);
    if (pressed.has("right") || pressed.has("down")) this.moveFocus(1);
    if (pressed.has("ok")) this.activateFocus();
    if (pressed.has("tax")) this.collectTax();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.next();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.newGame();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.hideAllDialogs();
    this.toastMessage = "";
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  cheat(id: CheatId): void {
    this.session.cheat(id);
    this.updateHud();
  }

  /* ---------------------------------- input --------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => {
        const kind = BUILDING_KEYS[index];
        if (kind) this.tryBuild(kind);
      });
    });
    keyboard.on("keydown-T", () => this.collectTax());
    keyboard.on("keydown-UP", () => this.moveFocus(-1));
    keyboard.on("keydown-DOWN", () => this.moveFocus(1));
    keyboard.on("keydown-LEFT", () => this.moveFocus(-1));
    keyboard.on("keydown-RIGHT", () => this.moveFocus(1));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.activateFocus();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private moveFocus(direction: number): void {
    if (this.keysBlocked()) return;
    const count = FOCUS_ITEMS.length;
    this.focusIndex = (this.focusIndex + direction + count) % count;
    this.renderAll();
  }

  private activateFocus(): void {
    if (this.keysBlocked()) return;
    const item = FOCUS_ITEMS[this.focusIndex];
    if (!item) return;
    if (item === "tax") this.collectTax();
    else this.tryBuild(item);
  }

  private tryBuild(kind: BuildingKey): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    const cost = buildCost(kind, state.def);
    if (
      state.resources.money < cost.money ||
      state.resources.steel < cost.steel ||
      state.resources.fuel < cost.fuel
    ) {
      const extras = `${cost.steel ? `, ${cost.steel} steel` : ""}${cost.fuel ? `, ${cost.fuel} fuel` : ""}`;
      this.toast(`Need ${formatMoney(cost.money)}${extras}.`);
      return;
    }
    if (!this.session.build(kind)) return;
    if (!this.session.state.over) this.toast(`${BUILDING_LABELS[kind]} upgraded.`);
  }

  private collectTax(): void {
    if (this.keysBlocked()) return;
    const amount = taxAmount(this.session.state.buildings, this.session.level);
    if (!this.session.collectTax()) return;
    if (!this.session.state.over) this.toast(`Tax collected: +${formatMoney(amount)}.`);
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastMessage = "";
      this.renderAll();
    });
    this.renderAll();
  }

  /* ---------------------------------- result -------------------------------- */

  private showResult(result: MilitaryResult): void {
    const title = result.won ? "Target reached!" : "Level failed";
    const why =
      result.reason === "rival"
        ? "The rival reached the target first."
        : result.reason === "time"
          ? "Time ran out before the target."
          : result.reason === "cheat"
            ? "Won with a cheat."
            : `You reached ${formatMoney(result.money)}.`;
    const suffix = result.cheated ? " Cheats were used; progress was not saved." : result.best ? " New best!" : "";
    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Retry", onClick: () => this.restartLevel() },
    ];
    if (result.won) {
      actions.push({
        label: result.endless ? "Next endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      body:
        `${why}${suffix}\n` +
        `Money ${formatMoney(result.money)} / ${formatMoney(result.target)} · time left ${formatTime(result.timeLeft)} · ` +
        `rival ${formatMoney(result.rivalMoney)} · score ${result.score}.`,
      actions,
    });
  }

  private hideAllDialogs(): void {
    for (const name of ["result", "help", "cheats"]) this.shell.hideDialog(name);
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("money", formatMoney(state.resources.money));
    this.shell.setChip("target", formatMoney(state.def.targetMoney));
    this.shell.setChip("time", formatTime(state.timeLeft));
    this.shell.setChip("rival", formatMoney(state.rivalMoney));
    this.shell.setChip("steel", String(Math.floor(state.resources.steel)));
    this.shell.setChip("fuel", String(Math.floor(state.resources.fuel)));
    this.shell.setChip("manpower", String(Math.floor(state.resources.manpower)));
    this.shell.setChip("score", String(state.score));
    this.renderAll();
  }

  /* -------------------------------- rendering ------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
    this.renderAll();
  }

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);

    // Chrome first, then the cached map dither, then the board drawn over it.
    const chrome = this.add.graphics();
    this.world.add(chrome);
    this.drawShelves(chrome);

    const mapKey = patternTexture(this, TEX_MAP, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.world.add(
      this.add.tileSprite(MAP_WELL.x, MAP_WELL.y, MAP_WELL.w, MAP_WELL.h, mapKey).setOrigin(0, 0),
    );

    const g = this.add.graphics();
    this.world.add(g);
    this.drawMapBoard(g);
    this.drawIntel(g);
    this.drawCommandBar(g);
    this.drawToast();
  }

  /** Raised silver windows with navy title strips. */
  private shelf(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    title: string,
  ): void {
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(g, x + 2, y + 20, w - 4, 1, TITLE_DEEP);
    this.label(x + 8, y + 3, title, 12, TEXT, 0, 0, true);
  }

  private drawShelves(g: Phaser.GameObjects.Graphics): void {
    this.shelf(g, MAP_PANEL.x, MAP_PANEL.y, MAP_PANEL.w, MAP_PANEL.h, "WAR ROOM · FORWARD BASE");
    this.label(
      MAP_PANEL.x + MAP_PANEL.w - 8,
      MAP_PANEL.y + 3,
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""}`,
      12,
      ACCENT,
      1,
      0,
      true,
    );
    this.shelf(g, INTEL_PANEL.x, INTEL_PANEL.y, INTEL_PANEL.w, INTEL_PANEL.h, "INTELLIGENCE");
    hardShadow(g, COMMAND_BAR.x, COMMAND_BAR.y, COMMAND_BAR.w, COMMAND_BAR.h, 3, INK);
    bevelRect(g, COMMAND_BAR.x, COMMAND_BAR.y, COMMAND_BAR.w, COMMAND_BAR.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  /* ---------------------------------- board --------------------------------- */

  private drawMapBoard(g: Phaser.GameObjects.Graphics): void {
    bevelRect(g, MAP_WELL.x, MAP_WELL.y, MAP_WELL.w, MAP_WELL.h, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
    this.drawBuildingCard(g, HQ_CARD, "hq");
    for (const [kind, rect] of OUTPOSTS) this.drawBuildingCard(g, rect, kind);
    this.drawTaxOrder(g);
  }

  private drawBuildingCard(
    g: Phaser.GameObjects.Graphics,
    rect: Rect,
    kind: BuildingKey,
  ): void {
    const state = this.session.state;
    const cost = buildCost(kind, state.def);
    const affordable =
      state.resources.money >= cost.money &&
      state.resources.steel >= cost.steel &&
      state.resources.fuel >= cost.fuel;
    const focused = FOCUS_ITEMS[this.focusIndex] === kind;
    const level = state.buildings[kind];
    const big = rect.height >= 104;

    hardShadow(g, rect.left, rect.top, rect.width, rect.height, 2, INK);
    bevelRect(g, rect.left, rect.top, rect.width, rect.height, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    if (state.over) {
      ditherFill(
        g,
        rect.left + 2,
        rect.top + 2,
        rect.width - 4,
        rect.height - 4,
        SURFACE,
        SURFACE_DEEP,
        DITHER.check25,
        2,
      );
    }
    if (focused) this.frame(g, rect.left + 3, rect.top + 3, rect.width - 6, rect.height - 6, ACCENT, 2);

    const pad = big ? 10 : 8;
    const stampSize = big ? 44 : 32;
    const stampX = rect.left + pad;
    const stampY = rect.top + pad;
    wellRect(g, stampX, stampY, stampSize, stampSize, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    stampSprite(g, SPRITES[kind], { "#": TITLE }, stampX + stampSize / 2, stampY + stampSize / 2, 2);

    const textX = stampX + stampSize + 8;
    this.label(textX, rect.top + pad, BUILDING_LABELS[kind].toUpperCase(), big ? 16 : 14, INK, 0, 0, true);

    const tag = `LV ${level}`;
    const tagW = Math.max(44, tag.length * 7 + 12);
    wellRect(g, rect.left + rect.width - pad - tagW, rect.top + pad, tagW, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(
      rect.left + rect.width - pad - tagW / 2,
      rect.top + pad + 3,
      tag,
      12,
      INK,
      0.5,
      0,
      true,
    );

    this.label(textX, rect.top + pad + 20, this.effectLabel(kind), 12, MUTED);
    if (kind === "hq") {
      const prod = production(state.buildings, state.def);
      this.label(textX, rect.top + pad + 36, `PASSIVE +${formatMoney(prod.money)}/s`, 12, MUTED);
    }

    const costH = 18;
    const costY = rect.top + rect.height - pad - costH;
    wellRect(g, rect.left + pad, costY, rect.width - pad * 2, costH, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    pixelRect(g, rect.left + pad + 4, costY + 6, 6, 6, affordable ? REWARD : DANGER);
    const extras = `${cost.steel ? ` · ${cost.steel} STEEL` : ""}${cost.fuel ? ` · ${cost.fuel} FUEL` : ""}`;
    this.label(
      rect.left + pad + 14,
      costY + 3,
      `${formatMoney(cost.money)}${extras}`,
      12,
      affordable ? ARMY_DEEP : DANGER,
      0,
      0,
      true,
    );

    const zone = this.add
      .zone(rect.left, rect.top, rect.width, rect.height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", () => {
      this.focusIndex = Math.max(0, FOCUS_ITEMS.indexOf(kind));
      this.tryBuild(kind);
    });
    this.world?.add(zone);
  }

  private drawTaxOrder(g: Phaser.GameObjects.Graphics): void {
    const rect = TAX_RECT;
    const state = this.session.state;
    const enabled = !state.over;
    const focused = FOCUS_ITEMS[this.focusIndex] === "tax";
    const cy = rect.top + rect.height / 2;

    hardShadow(g, rect.left, rect.top, rect.width, rect.height, 2, INK);
    bevelRect(g, rect.left, rect.top, rect.width, rect.height, {
      fill: enabled ? TITLE : SURFACE,
      light: enabled ? ACCENT : CHROME_LIGHT,
      dark: enabled ? TITLE_DEEP : CHROME_DARK,
      thickness: 2,
    });
    if (!enabled) {
      ditherFill(
        g,
        rect.left + 2,
        rect.top + 2,
        rect.width - 4,
        rect.height - 4,
        SURFACE,
        SURFACE_DEEP,
        DITHER.check25,
        2,
      );
    }
    if (focused) this.frame(g, rect.left + 3, rect.top + 3, rect.width - 6, rect.height - 6, ACCENT, 2);

    pixelEllipse(g, rect.left + 22, cy, 7, 7, GOLD);
    pixelEllipse(g, rect.left + 22, cy, 4, 4, enabled ? ACCENT : PROP);
    pixelRect(g, rect.left + 21, cy - 3, 2, 6, TITLE_DEEP);

    const amount = taxAmount(state.buildings, state.def);
    this.label(
      rect.left + 40,
      rect.top + 12,
      `COLLECT TAX  +${formatMoney(amount)}`,
      14,
      enabled ? GOLD : MUTED,
      0,
      0,
      true,
    );

    wellRect(g, rect.left + rect.width - 30, rect.top + 9, 22, 22, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(rect.left + rect.width - 19, rect.top + 13, "T", 14, INK, 0.5, 0, true);

    if (enabled) {
      const zone = this.add
        .zone(rect.left, rect.top, rect.width, rect.height)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.collectTax());
      this.world?.add(zone);
    }
  }

  /* -------------------------------- intel panel ------------------------------ */

  private drawIntel(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const def = state.def;
    const x = INTEL_PANEL.x + 8;
    const w = INTEL_PANEL.w - 16;
    let y = INTEL_PANEL.y + 28;

    this.label(x, y, `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""}`, 14, INK, 0, 0, true);
    y += 18;
    this.label(x, y, ellipsize(def.name, 38), 12, INK, 0, 0, true);
    y += 18;

    this.statWell(g, x, y, w, "BUDGET", formatMoney(state.resources.money), INK);
    y += 26;
    this.statWell(g, x, y, w, "TARGET", formatMoney(def.targetMoney), INK);
    y += 26;
    this.statWell(g, x, y, w, "CLOCK", formatTime(state.timeLeft), state.timeLeft <= 10 ? DANGER : INK);
    y += 26;
    this.statWell(g, x, y, w, "RIVAL", formatMoney(state.rivalMoney), DANGER);
    y += 30;

    const target = Math.max(1, def.targetMoney);
    this.meter(g, x, y, w, "READINESS", Math.min(1, state.resources.money / target), ARMY);
    y += 24;
    this.meter(g, x, y, w, "RIVAL", Math.min(1, state.rivalMoney / target), RIVAL);
    y += 24;
    const totalTime = Math.max(1, def.timeLimitSec + state.bonusTime);
    this.meter(g, x, y, w, "MORALE", Math.max(0, state.timeLeft / totalTime), VGA.olive);
    y += 28;

    const best = this.session.best;
    this.label(x, y, `SCORE ${state.score} · BEST ${best ? formatMoney(best.money) : "—"}`, 12, MUTED, 0, 0, true);
    y += 20;
    const rivalIn = Math.max(0, rivalReachSecond(def) - state.elapsed);
    this.label(x, y, `RIVAL ETA ${formatTime(rivalIn)}`, 12, MUTED, 0, 0, true);
    y += 20;

    const miniTop = INTEL_PANEL.y + INTEL_PANEL.h - 72;
    const lines = wrapText(def.note, 40);
    const maxLines = Math.max(1, Math.floor((miniTop - 6 - y) / 15));
    lines.slice(0, maxLines).forEach((line, index) => {
      const last = index === maxLines - 1 && lines.length > maxLines;
      this.label(x, y + index * 15, last ? `${line.slice(0, 39)}…` : line, 12, MUTED);
    });

    this.drawSectorMap(g, x, miniTop, w);
  }

  private statWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    name: string,
    value: string,
    color: number,
  ): void {
    wellRect(g, x, y, w, 22, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    this.label(x + 6, y + 5, name, 12, MUTED, 0, 0, true);
    this.label(x + w - 6, y + 4, value, 14, color, 1, 0, true);
  }

  private meter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    name: string,
    pct: number,
    color: number,
  ): void {
    this.label(x, y, name, 12, INK, 0, 0, true);
    this.label(x + w, y, `${Math.round(clamp(pct, 0, 1) * 100)}%`, 12, MUTED, 1, 0, true);
    this.segmentedBar(g, x, y + 14, w, 6, pct, color);
  }

  /** Blocky meter: discrete segments in a sunken track, never a gradient. */
  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    wellRect(g, x, y, w, h + 4, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    const seg = 6;
    const gap = 2;
    const inner = w - 6;
    const count = Math.max(1, Math.floor((inner + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + 3 + i * (seg + gap), y + 2, seg, h, i < filled ? color : MIX.silverLight);
    }
  }

  /** Decorative sector map: terrain dither, a lake, roads, capital ring and marks. */
  private drawSectorMap(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number): void {
    const h = 64;
    wellRect(g, x, y, w, h, FIELD, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    ditherPolygon(
      g,
      [
        [x + 6, y + h - 8],
        [x + 60, y + 10],
        [x + 140, y + 34],
        [x + 210, y + 8],
        [x + w - 8, y + 30],
        [x + w - 8, y + h - 8],
      ],
      FIELD_DEEP,
      { rowStep: 4, period: 8, duty: 3 },
    );
    fillPolygon(
      g,
      [
        [x + 176, y + 18],
        [x + 214, y + 14],
        [x + 234, y + 26],
        [x + 204, y + 32],
        [x + 180, y + 28],
      ],
      TITLE,
    );
    pixelLine(g, x + 14, y + h - 16, x + 120, y + 32, ACCENT, 1);
    pixelLine(g, x + 120, y + 32, x + w - 16, y + 40, ACCENT, 1);
    pixelEllipseOutline(g, x + 120, y + 32, 10, 10, ACCENT, 1);
    stampSprite(g, SPRITES.hq, { "#": GOLD }, x + 120, y + 32, 1);
    pixelEllipse(g, x + 54, y + 20, 3, 3, RIVAL);
    pixelRect(g, x + w - 34, y + 18, 4, 4, RIVAL);
    pixelRect(g, x + 30, y + h - 20, 4, 4, REWARD);
    for (let tx = x + 8; tx < x + w - 8; tx += 16) {
      pixelLine(g, tx, y + 3, tx + 4, y + 3, SURFACE_DEEP, 1);
    }
    for (let ty = y + 8; ty < y + h - 8; ty += 16) {
      pixelLine(g, x + 3, ty, x + 3, ty + 4, SURFACE_DEEP, 1);
    }
  }

  /* -------------------------------- command bar ------------------------------ */

  private drawCommandBar(g: Phaser.GameObjects.Graphics): void {
    const bar = COMMAND_BAR;
    const state = this.session.state;
    pixelRect(g, bar.x + 4, bar.y + 4, 104, 16, TITLE);
    this.label(bar.x + 10, bar.y + 5, "SUPPLY DEPOT", 12, TEXT, 0, 0, true);
    pixelRect(g, bar.x + 116, bar.y + 11, bar.w - 124, 1, SURFACE_DEEP);
    pixelRect(g, bar.x + 116, bar.y + 12, bar.w - 124, 1, CHROME_LIGHT);

    const prod = production(state.buildings, state.def);
    const wells: ReadonlyArray<readonly [string, string, number]> = [
      ["STEEL", String(Math.floor(state.resources.steel)), PROP],
      ["FUEL", String(Math.floor(state.resources.fuel)), DANGER],
      ["TROOPS", String(Math.floor(state.resources.manpower)), ARMY],
      ["OUTPUT", `+${formatMoney(prod.money)}/s`, GOLD],
    ];
    wells.forEach(([name, value, color], index) => {
      const wx = bar.x + 12 + index * 152;
      const wy = bar.y + 40;
      wellRect(g, wx, wy, 144, 28, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
      pixelRect(g, wx + 5, wy + 10, 6, 6, color);
      this.label(wx + 15, wy + 8, name, 12, MUTED, 0, 0, true);
      this.label(wx + 139, wy + 8, value, 14, INK, 1, 0, true);
    });

    this.legend(g, bar.x + 624, bar.y + 34, [
      ["1-5", "BUILD"],
      ["T", "TAX"],
      ["R", "RESTART"],
    ]);
    this.legend(g, bar.x + 624, bar.y + 54, [
      ["H", "HELP"],
      ["C", "CHEATS"],
      ["ENT", "ACTIVATE"],
      ["←→", "FOCUS"],
    ]);
  }

  private keyCap(g: Phaser.GameObjects.Graphics, x: number, y: number, cap: string): number {
    const w = Math.max(16, cap.length * 7 + 8);
    wellRect(g, x, y, w, 16, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    this.label(x + w / 2, y + 2, cap, 12, INK, 0.5, 0, true);
    return x + w;
  }

  private legend(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    entries: ReadonlyArray<readonly [string, string]>,
  ): void {
    let cx = x;
    for (const [cap, text] of entries) {
      cx = this.keyCap(g, cx, y, cap) + 4;
      this.label(cx, y + 2, text, 12, MUTED, 0, 0, true);
      cx += text.length * 7 + 10;
    }
  }

  /* ---------------------------------- toast --------------------------------- */

  private drawToast(): void {
    if (!this.toastMessage) return;
    const width = Math.min(VIEW_W - 48, 480);
    const height = 26;
    const left = (VIEW_W - width) / 2;
    const top = VIEW_H - height - 14;
    const g = this.add.graphics();
    this.world?.add(g);
    hardShadow(g, left, top, width, height, 2, INK);
    bevelRect(g, left, top, width, height, {
      fill: TITLE,
      light: ACCENT,
      dark: TITLE_DEEP,
      thickness: 2,
    });
    this.label(left + width / 2, top + 7, this.toastMessage, 12, TEXT, 0.5, 0, true);
  }

  /* --------------------------------- helpers -------------------------------- */

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness: number,
  ): void {
    pixelRect(g, x, y, w, thickness, color);
    pixelRect(g, x, y + h - thickness, w, thickness, color);
    pixelRect(g, x, y, thickness, h, color);
    pixelRect(g, x + w - thickness, y, thickness, h, color);
  }

  private effectLabel(kind: BuildingKey): string {
    const state = this.session.state;
    const prod = production(state.buildings, state.def);
    if (kind === "hq") return `x${hqMultiplier(state.buildings).toFixed(2)} all output`;
    if (kind === "mine") return `+${prod.steel.toFixed(1)} steel/s`;
    if (kind === "refinery") return `+${prod.fuel.toFixed(1)} fuel/s`;
    if (kind === "barracks") return `+${prod.manpower.toFixed(1)} troops/s`;
    return `+${(20 * hqMultiplier(state.buildings) * state.def.modifiers.incomeMul).toFixed(1)} $/s`;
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
    this.world?.add(node);
    return node;
  }
}
