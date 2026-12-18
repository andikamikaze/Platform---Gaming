/*
 * Phaser view for Party Superstar. Rules, levels and the match loop live in
 * logic.ts / levels.ts / session.ts; this file draws the board, the minigames
 * and wires pointer, keyboard and touch-pad input.
 *
 * Visuals follow the retro OS 9x pixel kit: a purple dithered desk, the board
 * as a silver OS window, paper player cards and minigame panels, sunken coin
 * and star counters, stamped character / space / item icons and beveled dice
 * and buttons. Emoji data in logic.ts is never rendered as text here: every
 * character, space, item, fruit and minigame icon is a local pixel stamp,
 * and log lines are cleaned into plain words before they are drawn.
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
import {
  BOARD,
  BOARD_DESIGN,
  MEMO,
  type ItemId,
  type MiniGameDef,
  type MiniGameId,
  type MiniGameState,
  type PestaPrompt,
  type SpaceType,
  itemDef,
  miniGameDef,
  miniGameRewardHint,
  miniGameTypeLabel,
} from "./logic";
import { PestaSession, type PestaMatchResult } from "./session";
import type { PestaViewController } from "./controller";

const C = cartridge("pesta-bintang");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = C.paper;
const INK = C.ink;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const ACCENT = C.accent;
const RIVAL = C.rival;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;

const INK_TXT = hex(INK);
const MUTED_TXT = hex(MUTED);
const WHITE_TXT = hex(PAPER);
const SILVER_TXT = hex(MIX.silverLight);
const NAVY_TXT = hex(TITLE);
const GREEN_TXT = hex(VGA.green);
const MAROON_TXT = hex(DANGER);

/* Character stamp colours by seat: fox, rabbit, bear, frog. */
const CHAR_BODY: readonly number[] = [MIX.brown, VGA.teal, VGA.purple, VGA.green];
const CHAR_DARK: readonly number[] = [MIX.deepMaroon, MIX.deepTeal, MIX.deepPurple, MIX.deepGreen];

/* Board space fills by type, in VGA steps drawn from the cartridge roles. */
const SPACE_FILL_PX: Record<SpaceType, number> = {
  blue: ACCENT,
  red: RIVAL,
  event: VGA.green,
  item: FIELD,
  start: REWARD,
};

const TOKEN_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [-11, -13],
  [11, -13],
  [-11, 13],
  [11, 13],
];

const PRESS_KEYS = ["a", "l", "arrowleft", "arrowright"] as const;
const SLOT_KEY_TEXT = ["A", "L", "LEFT", "RIGHT"] as const;

interface StampSpec {
  rows: readonly string[];
  palette: Record<string, number>;
}

/* ------------------------------- local stamps ------------------------------ */
/* Every icon below replaces one emoji/glyph key from logic.ts. Unknown keys
 * fall back to the star stamp or to a plain pixel-text label. */

function charPalette(index: number): Record<string, number> {
  const i = ((index % 4) + 4) % 4;
  return { B: CHAR_BODY[i] ?? VGA.blue, W: PAPER, k: INK };
}

/** Pip (fox), Momo (rabbit), Bubu (bear), Kiki (frog), keyed by CHARACTERS order. */
const CHAR_STAMPS: readonly (readonly string[])[] = [
  [
    "BB....BB",
    "BBBBBBBB",
    "BWWBBWWB",
    "BBBBBBBB",
    "BBkBBkBB",
    "BBBBBBBB",
    "BWWkkWWB",
    ".BBBBBB.",
  ],
  [
    ".B....B.",
    ".B....B.",
    ".BW..WB.",
    ".B....B.",
    "BBBBBBBB",
    "BBkBBkBB",
    "BBBBBBBB",
    "BWWBBWWB",
  ],
  [
    ".BB..BB.",
    "BBBBBBBB",
    "BBBBBBBB",
    "BBkBBkBB",
    "BBBBBBBB",
    "BWWWWWWB",
    "BWWkkWWB",
    ".BBBBBB.",
  ],
  [
    ".BB..BB.",
    "BBkBBkBB",
    "BBBBBBBB",
    "BBBBBBBB",
    "BkkkkkkB",
    "BBBBBBBB",
    "BWWWWWWB",
    ".BBBBBB.",
  ],
];

const STAR_SPEC: StampSpec = {
  rows: [
    "....o....",
    "...o#o...",
    "...o#o...",
    "oo#####oo",
    ".o#####o.",
    "..o###o..",
    "..o#.#o..",
    ".o#...#o.",
    "o.......o",
  ],
  palette: { "#": REWARD, o: INK },
};

const COIN_SPEC: StampSpec = {
  rows: [".oooooo.", "o######o", "o#k##k#o", "o######o", "o#k##k#o", "o######o", ".oooooo."],
  palette: { "#": REWARD, o: MIX.brown, k: MIX.deepOlive },
};

const HEART_SPEC: StampSpec = {
  rows: [".##..##.", "########", "########", ".######.", "..####..", "...##..."],
  palette: { "#": RIVAL },
};

/** SPACE_ICON keys: blue +, red -, event !, item gift, start flag. */
const SPACE_STAMPS: Record<SpaceType, readonly string[]> = {
  blue: ["...##...", "...##...", "...##...", ".######.", ".######.", "...##...", "...##...", "...##..."],
  red: ["........", "........", "........", ".######.", ".######.", "........", "........", "........"],
  event: ["...##...", "...##...", "...##...", "...##...", "...##...", "........", "...##...", "........"],
  item: ["########", "#.Y##Y.#", ".######.", ".#....#.", ".#.##.#.", ".#....#.", ".######."],
  start: ["##......", "#####...", "######..", "#####...", "##......", "##......", "##......", "##......"],
};

/** ITEMS keys: double dice, magnet, swap. */
const ITEM_STAMPS: Record<ItemId, StampSpec> = {
  double: {
    rows: ["oooooooo", "oWWWWWWo", "oWkkWWWo", "oWWWWWWo", "oWWkWWWo", "oWWWWWWo", "oWkkWWWo", "oooooooo"],
    palette: { W: PAPER, o: INK, k: INK },
  },
  magnet: {
    rows: ["RR....RR", "RR....RR", "SS....SS", "RR....RR", "RR....RR", "RR....RR", ".RRRRRR.", "..RRRR.."],
    palette: { R: RIVAL, S: CHROME },
  },
  swap: {
    rows: ["...####", "......##", "########", "........", "########", "##......", ".##.....", "..###..."],
    palette: { "#": ACCENT },
  },
};

/** MEMO fruit keys, in order: apple, lemon, grapes, clover. */
const MEMO_STAMPS: readonly StampSpec[] = [
  {
    rows: ["....S...", "...SG...", "..GG....", ".BBBBBB.", "BBWBBBBB", "BBBBBBBB", ".BBBBBB."],
    palette: { B: RIVAL, G: VGA.green, S: MIX.brown, W: PAPER },
  },
  {
    rows: ["........", "..YYYY..", ".YYYYYY.", "YYYYYYYY", "YYYYYYYY", ".YYYYYY.", "..YYYY..", "........"],
    palette: { Y: REWARD },
  },
  {
    rows: ["...G....", "..GGG...", ".P.P.P.P", "PPPPPPPP", ".PPPPPP.", "..PPPP..", "...PP...", "........"],
    palette: { P: VGA.purple, G: VGA.green },
  },
  {
    rows: ["GGG..GGG", "GGGGGGGG", ".GGGGGG.", "..GGGG..", "...GG...", "...GG...", "..GG....", "........"],
    palette: { G: VGA.green },
  },
];

/** MINIGAMES icon keys, in def order. */
const MINI_STAMPS: Record<MiniGameId, StampSpec> = {
  "coin-catch": COIN_SPEC,
  "button-dash": {
    rows: ["...##...", "..####..", "...##...", "..####..", ".##.##..", "##...##.", "........"],
    palette: { "#": TITLE },
  },
  "dodge-spikes": {
    rows: ["...##...", ".#.##.#.", ".#.##...", ".#####..", "...##...", "...##...", "...##..."],
    palette: { "#": VGA.green },
  },
  "memory-match": {
    rows: [".##.##..", "#######.", "########", "########", ".######.", "..#..#.."],
    palette: { "#": VGA.magenta },
  },
  "tug-rope": {
    rows: ["..####..", ".#....#.", ".#.##.#.", ".#....#.", "..####.."],
    palette: { "#": MIX.brown },
  },
  "paint-zone": {
    rows: ["......BB", ".....BB.", "....BB..", "...BB...", "..BB....", ".BB.....", "PP......", "PP......"],
    palette: { B: MIX.brown, P: VGA.purple },
  },
  "relay-run": {
    rows: ["#.#.#.#.", "#.#.#.#.", "#.#.#.#.", "#.......", "#.......", "#.......", "#......."],
    palette: { "#": INK, ".": PAPER },
  },
  "boss-chase": {
    rows: ["#......#", "##....##", ".######.", "###oo###", "########", ".#....#.", "..####.."],
    palette: { "#": RIVAL, o: INK },
  },
  fortress: {
    rows: ["#..##..#", "#..##..#", "########", "########", "###oo###", "###oo###", "########"],
    palette: { "#": PROP, o: INK },
  },
  "bomb-pass": {
    rows: ["....Y...", "...Y....", "...##...", "..####..", ".######.", ".######.", "..####.."],
    palette: { "#": INK, Y: REWARD },
  },
};

/**
 * Strips pictograph codepoints out of log/banner/flash strings produced by
 * logic.ts and session.ts, turning the coin and star glyphs into words so the
 * pixel font never has to render a system emoji.
 */
function cleanText(raw: string): string {
  return raw
    .replace(/\u{1FA99}/gu, " coins ")
    .replace(/\u2B50/gu, " star ")
    .replace(/[\u{1F000}-\u{1FAFF}\u2190-\u21FF\u2300-\u23FF\u25C0-\u25FF\u2600-\u27BF\u2B00-\u2BFF\uFE00-\uFE0F\u200D]/gu, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s:\u00B7,;-]+/, "")
    .trim();
}

/** Snaps any legacy point size onto the tested pixel-font steps. */
function snapSize(size: number): PixelTextSize {
  if (size <= 13) return 12;
  if (size <= 15) return 14;
  if (size <= 20) return 16;
  if (size <= 28) return 24;
  if (size <= 36) return 32;
  return 40;
}

export interface PestaSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onSetup: () => void;
  onResult: (result: PestaMatchResult) => void;
}

interface BoardMetrics {
  x: number;
  y: number;
  scale: number;
}

interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ButtonMeta {
  container: Phaser.GameObjects.Container;
  graphics: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  w: number;
  h: number;
  text: string;
  variant: "primary" | "plain" | "ghost";
  enabled: boolean;
  selected: boolean;
  size: number;
  icon?: StampSpec;
  iconScale: number;
}

interface LabelOptions {
  bold?: boolean;
  family?: "ui" | "display";
  align?: string;
  wordWrap?: { width: number };
  lineSpacing?: number;
  maxLines?: number;
}

export class PestaScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PestaSceneHooks;
  private session: PestaViewController;
  private ready = false;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private ui: Phaser.GameObjects.Container | null = null;
  private readonly dyn = new Map<string, Phaser.GameObjects.GameObject>();
  private readonly dynGfx = new Map<string, Phaser.GameObjects.Graphics>();
  private readonly controls = new Map<string, Phaser.GameObjects.Container>();
  private readonly buttonMeta = new Map<string, ButtonMeta>();
  private coinBars: Array<{ x: number; w: number }> = [];
  private spikeBars: Array<{ x: number; w: number }> = [];
  private laneAreas: Array<{ cx: number; cy: number }> = [];
  private timeBarW = 0;
  private paintCellPx = 0;
  private logLines = 4;
  private memCenter = { x: 0, y: 0 };
  private viewKey = "";
  private lastRevision = -1;

  private boardMetrics: BoardMetrics = { x: 0, y: 0, scale: 1 };
  private sideArea: Area = { x: 0, y: 0, w: 0, h: 0 };

  constructor(shell: GameShell, hooks: PestaSceneHooks) {
    super("pesta-bintang");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PestaSession({
      events: { onResult: (result) => this.hooks.onResult(result) },
    });
  }

  /** Swaps the match driver before (or after) Phaser boots. */
  setController(controller: PestaViewController): void {
    const previous = this.session;
    this.session = controller;
    this.viewKey = "";
    this.lastRevision = -1;
    if (this.ready && previous !== controller) previous.stop();
    if (this.ready) {
      this.updateHud();
      this.render();
    }
  }

  get isOnline(): boolean {
    return this.session.online === true;
  }

  get roomCode(): string | null {
    return this.session.roomCode ?? null;
  }

  create(): void {
    this.ready = true;
    this.cameras.main.setBackgroundColor(FIELD_DEEP);
    const deskKey = patternTexture(this, "pesta-bintang-desktop", FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.desktop = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, deskKey)
      .setOrigin(0, 0)
      .setDepth(-10);
    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.session.begin();
    this.updateHud();
    this.render();
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (!this.isFrozen()) this.session.advance(Math.min(delta, 250));
    if (this.session.revision !== this.lastRevision) this.render();
  }

  destroySession(): void {
    this.session.stop();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  setLevel(level: number): void {
    this.shell.hideDialog("result");
    this.session.setLevel(level);
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.nextLevel();
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.isOnline || !(this.session instanceof PestaSession)) return;
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    if (this.isOnline || !(this.session instanceof PestaSession)) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.viewKey = "";
    this.updateHud();
    this.render();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.isOnline) {
      return {
        level: 1,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    const level = this.levelNum;
    return {
      level,
      hint: "Jumps are practice runs: progress, bests and unlocks are not saved.",
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  requestHint(): void {
    this.session.requestHint();
  }

  toggleHuman(seat: number): void {
    this.session.toggleHuman(seat);
    this.render();
  }

  cycleCharacter(seat: number): void {
    this.session.cycleCharacter(seat);
    this.render();
  }

  cheatCoins(): void {
    this.session.cheatCoins();
  }

  cheatStar(): void {
    this.session.cheatStar();
  }

  cheatForceMinigame(): void {
    this.session.cheatForceMinigame();
  }

  cheatSkipTurn(): void {
    this.session.cheatSkipTurn();
  }

  get levelNum(): number {
    return this.session.levelNum;
  }

  get unlocked(): number {
    return this.session.unlocked;
  }

  get humans(): readonly boolean[] {
    return this.session.humans;
  }

  get playerCount(): number {
    return this.session.state.count;
  }

  get characters(): readonly number[] {
    return this.session.state.players.map((player) => player.char);
  }

  /* --------------------------------- input --------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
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
    if (this.isFrozen()) return;
    if (event.code === "KeyI") {
      event.preventDefault();
      this.session.requestHint();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.hooks.onSetup();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (target instanceof HTMLElement && target.closest("button")) return;

    const state = this.session.state;
    if (state.prompt) {
      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1) {
        const prompt = state.prompt;
        event.preventDefault();
        if (prompt.kind === "fork") this.session.submit({ t: "fork", v: prompt.opts[digit - 1] ?? 0 });
        else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
          this.session.submit({ t: "shop", v: digit === 1 ? "buy" : "skip" });
        } else if (prompt.kind === "swap") {
          this.session.submit({ t: "itemTarget", v: digit - 1 });
        }
        return;
      }
    }
    if (state.phase === "mg" && state.mg && state.mg.phase === "play") {
      this.handleMiniGameKey(event, state.mg);
      return;
    }
    if (state.phase === "board" && state.sub === "pre" && state.current !== null) {
      const player = state.players[state.current];
      if (player?.human && !player.cpu && (event.code === "Space" || event.code === "Enter")) {
        event.preventDefault();
        this.session.submit({ t: "roll" });
      }
    }
    if (state.phase === "results") {
      if (event.code === "Space" || event.code === "Enter") {
        const passed = state.campaignResult?.passed;
        event.preventDefault();
        if (passed && this.session.online !== true) this.nextLevel();
        else this.restartLevel();
      }
    }
  }

  private handleMiniGameKey(event: KeyboardEvent, mg: MiniGameState): void {
    const def = miniGameDef(mg.id);
    if (!def) return;
    const key = event.key.toLowerCase();
    if (def.engine === "memory") {
      const slot = this.firstHumanSlot(mg);
      const value = PRESS_KEYS.indexOf(key as (typeof PRESS_KEYS)[number]);
      if (slot >= 0 && value >= 0) {
        event.preventDefault();
        this.session.sequence(mg.players[slot] ?? 0, value);
      }
      return;
    }
    if (def.engine === "lane") {
      const slot = this.firstHumanSlot(mg);
      const lane = event.code === "ArrowLeft" ? 0 : event.code === "ArrowUp" ? 1 : event.code === "ArrowRight" ? 2 : -1;
      if (slot >= 0 && lane >= 0) {
        event.preventDefault();
        this.session.lane(mg.players[slot] ?? 0, lane);
      }
      return;
    }
    if (def.engine === "bomb" && mg.solo !== null && mg.players.includes(mg.solo)) {
      const digit = Number(event.key) - 1;
      if (digit >= 0 && digit <= 2) {
        event.preventDefault();
        this.session.guess(mg.solo, mg.group[digit] ?? -1);
      }
    }
    const index = PRESS_KEYS.indexOf(key as (typeof PRESS_KEYS)[number]);
    if (index >= 0 && index < mg.players.length) {
      event.preventDefault();
      this.session.press(mg.players[index] ?? 0);
    }
  }

  private firstHumanSlot(mg: MiniGameState): number {
    return mg.players.findIndex((seat) => {
      const player = this.session.state.players[seat];
      return Boolean(player?.human && !player.cpu);
    });
  }

  private pollPad(): void {
    if (this.isFrozen()) {
      this.drainPad();
      return;
    }
    const state = this.session.state;
    const mg = state.mg;
    if (mg && mg.phase === "play") {
      const slot = this.firstHumanSlot(mg);
      const seat = slot >= 0 ? (mg.players[slot] ?? 0) : -1;
      const def = miniGameDef(mg.id);
      if (seat >= 0 && def) {
        if (this.shell.consumePress(0, "roll")) this.session.press(seat);
        if (def.engine === "lane") {
          if (this.shell.consumePress(0, "left")) this.session.lane(seat, 0);
          if (this.shell.consumePress(0, "up")) this.session.lane(seat, 1);
          if (this.shell.consumePress(0, "right")) this.session.lane(seat, 2);
        } else if (def.engine === "memory") {
          if (this.shell.consumePress(0, "left")) this.session.sequence(seat, 0);
          if (this.shell.consumePress(0, "up")) this.session.sequence(seat, 1);
          if (this.shell.consumePress(0, "right")) this.session.sequence(seat, 2);
          if (this.shell.consumePress(0, "down")) this.session.sequence(seat, 3);
        } else {
          if (this.shell.consumePress(0, "up")) this.session.press(mg.players[1] ?? seat);
          if (this.shell.consumePress(0, "left")) this.session.press(mg.players[2] ?? seat);
          if (this.shell.consumePress(0, "right")) this.session.press(mg.players[3] ?? seat);
        }
      }
      if (this.shell.consumePress(0, "hint")) this.session.requestHint();
      if (this.shell.consumePress(0, "setup")) this.hooks.onSetup();
      return;
    }
    if (this.shell.consumePress(0, "roll")) {
      if (state.phase === "board" && state.sub === "pre" && state.current !== null) {
        this.session.submit({ t: "roll" });
      } else if (state.phase === "results") {
        if (state.campaignResult?.passed && this.session.online !== true) this.nextLevel();
        else this.restartLevel();
      }
    }
    if (this.shell.consumePress(0, "hint")) this.session.requestHint();
    if (this.shell.consumePress(0, "setup")) this.hooks.onSetup();
    this.shell.consumePress(0, "left");
    this.shell.consumePress(0, "right");
    this.shell.consumePress(0, "up");
    this.shell.consumePress(0, "down");
  }

  private drainPad(): void {
    for (const control of ["roll", "hint", "setup", "left", "right", "up", "down"]) {
      this.shell.consumePress(0, control);
    }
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

  /* --------------------------------- render -------------------------------- */

  private onResize(): void {
    this.desktop?.setSize(this.scale.width, this.scale.height);
    this.viewKey = "";
    this.render();
  }

  private render(): void {
    this.lastRevision = this.session.revision;
    const key = this.viewKeyOf();
    if (key !== this.viewKey) {
      this.viewKey = key;
      this.buildView();
    } else {
      this.patchView();
    }
    this.updateHud();
  }

  private viewKeyOf(): string {
    const state = this.session.state;
    const size = `${this.scale.width}x${this.scale.height}`;
    if (state.phase === "mg" && state.mg) {
      const mg = state.mg;
      return `${size}|mg|${mg.id}|${mg.phase}|${mg.round}|${mg.stage}|${mg.sudden}|${mg.players.length}|${mg.results ? "r" : ""}`;
    }
    if (state.phase === "board") {
      const items = state.players.map((player) => player.items.length).join("");
      return `${size}|board|${state.sub}|${state.prompt?.kind ?? "-"}|${state.current}|${state.itemUsed}|${state.double}|${items}|${state.dice?.length ?? 0}`;
    }
    if (state.phase === "order") return `${size}|order|${state.orderRolls.length}`;
    if (state.phase === "bonus") return `${size}|bonus|${state.bonus.length}`;
    return `${size}|results|${state.ranking.join(",")}`;
  }

  private buildView(): void {
    this.tweens.killAll();
    this.ui?.destroy(true);
    this.dyn.clear();
    this.dynGfx.clear();
    this.controls.clear();
    this.buttonMeta.clear();
    this.coinBars = [];
    this.spikeBars = [];
    this.laneAreas = [];
    this.ui = this.add.container(0, 0);
    const state = this.session.state;
    if (state.phase === "mg") this.buildMiniGame();
    else if (state.phase === "order") this.buildOrder();
    else if (state.phase === "bonus") this.buildBonus();
    else if (state.phase === "results") this.buildResults();
    else this.buildBoard();
    this.patchView();
  }

  private patchView(): void {
    const state = this.session.state;
    if (state.phase === "mg" && state.mg) this.patchMiniGame(state.mg);
    else if (state.phase === "board") this.patchBoard();
    else if (state.phase === "order") this.patchOrder();
  }

  /* ------------------------------- HUD chips ------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const focus =
      state.current !== null ? state.players[state.current] : state.players[0];
    this.shell.setChip("round", `${state.round}/${state.turns}`);
    this.shell.setChip(
      "turn",
      state.current !== null ? `P${state.current + 1} ${state.players[state.current]?.name ?? ""}` : "\u2014",
    );
    this.shell.setChip("stars", String(focus?.stars ?? 0));
    this.shell.setChip("coins", String(focus?.coins ?? 0));
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("level", this.session.levelLabel);
    this.shell.setChip("best", this.session.bestLabel);
    this.shell.setActiveSeat((state.current ?? 0) as 0 | 1 | 2 | 3);
  }

  private statusText(): string {
    const state = this.session.state;
    if (state.phase === "order") return "Turn order";
    if (state.phase === "mg") return state.mg ? `Minigame: ${miniGameDef(state.mg.id)?.name ?? ""}` : "Minigame";
    if (state.phase === "bonus") return "Bonus stars";
    if (state.phase === "results") return state.campaignResult?.passed ? "Level cleared" : "Results";
    if (state.current === null) return "Ready";
    return `P${state.current + 1} ${state.players[state.current]?.name ?? ""}`;
  }

  /* ------------------------------ shared helpers ---------------------------- */

  private label(
    key: string | null,
    x: number,
    y: number,
    value: string,
    size = 12,
    color = INK_TXT,
    options: LabelOptions = {},
  ): Phaser.GameObjects.Text {
    const text = this.add.text(x, y, value, {
      ...pixelTextStyle(snapSize(size), color, {
        bold: options.bold ?? false,
        family: options.family ?? "ui",
      }),
      ...(options.align ? { align: options.align } : {}),
      ...(options.wordWrap ? { wordWrap: options.wordWrap } : {}),
      ...(options.lineSpacing ? { lineSpacing: options.lineSpacing } : {}),
      ...(options.maxLines ? { maxLines: options.maxLines } : {}),
    });
    this.ui?.add(text);
    if (key) this.dyn.set(key, text);
    return text;
  }

  private makeGfx(): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    this.ui?.add(g);
    return g;
  }

  private dynGraphics(key: string, x: number, y: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    g.setPosition(Math.round(x), Math.round(y));
    this.ui?.add(g);
    this.dynGfx.set(key, g);
    this.dyn.set(key, g);
    return g;
  }

  /** Silver OS window around a paper well, used by the non-board screens. */
  private drawWindow(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    hardShadow(g, x, y, w, h, 3);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    wellRect(g, x + 5, y + 5, w - 10, h - 10, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
  }

  private drawCharStamp(
    g: Phaser.GameObjects.Graphics,
    charIndex: number,
    x: number,
    y: number,
    scale = 1,
  ): void {
    const i = ((charIndex % CHAR_STAMPS.length) + CHAR_STAMPS.length) % CHAR_STAMPS.length;
    stampSprite(g, CHAR_STAMPS[i] ?? CHAR_STAMPS[0] ?? [], charPalette(i), x, y, scale);
  }

  private drawSpaceIcon(
    g: Phaser.GameObjects.Graphics,
    type: SpaceType,
    x: number,
    y: number,
    scale: number,
  ): void {
    const rows = SPACE_STAMPS[type];
    const palette: Record<string, number> =
      type === "item"
        ? { "#": PAPER, Y: REWARD }
        : { "#": type === "start" ? INK : PAPER };
    stampSprite(g, rows, palette, x, y, scale);
  }

  private drawItemStamp(
    g: Phaser.GameObjects.Graphics,
    id: ItemId,
    x: number,
    y: number,
    scale = 1,
  ): void {
    const spec = ITEM_STAMPS[id];
    stampSprite(g, spec.rows, spec.palette, x, y, scale);
  }

  private paintButton(meta: ButtonMeta): void {
    const g = meta.graphics;
    g.clear();
    const halfW = meta.w / 2;
    const halfH = meta.h / 2;
    if (meta.enabled) hardShadow(g, -halfW, -halfH, meta.w, meta.h, 2);
    const fill = !meta.enabled
      ? MIX.silverLight
      : meta.variant === "primary"
        ? TITLE
        : meta.variant === "ghost"
          ? FIELD_DEEP
          : CHROME;
    bevelRect(g, -halfW, -halfH, meta.w, meta.h, {
      fill,
      light: meta.enabled ? CHROME_LIGHT : CHROME,
      dark: meta.variant === "plain" && meta.enabled ? CHROME_DARK : INK,
      thickness: 2,
    });
    if (meta.selected && meta.enabled) {
      pixelRect(g, -halfW + 4, -halfH + 4, meta.w - 8, 2, REWARD);
      pixelRect(g, -halfW + 4, halfH - 6, meta.w - 8, 2, REWARD);
      pixelRect(g, -halfW + 4, -halfH + 4, 2, meta.h - 8, REWARD);
      pixelRect(g, halfW - 6, -halfH + 4, 2, meta.h - 8, REWARD);
    }
    if (meta.icon) {
      stampSprite(g, meta.icon.rows, meta.icon.palette, meta.text ? -meta.w / 4 : 0, 0, meta.iconScale);
    }
    meta.label.setPosition(meta.icon && meta.text ? Math.round(meta.w / 8) : 0, 0);
    meta.label.setColor(hex(!meta.enabled ? MUTED : meta.variant === "plain" ? INK : PAPER));
  }

  private button(
    key: string | null,
    x: number,
    y: number,
    w: number,
    h: number,
    text: string,
    onClick: () => void,
    options: {
      enabled?: boolean;
      variant?: "primary" | "plain" | "ghost";
      size?: number;
      icon?: StampSpec;
      iconScale?: number;
    } = {},
  ): Phaser.GameObjects.Container {
    const enabled = options.enabled ?? true;
    const variant = options.variant ?? "plain";
    const container = this.add.container(x + w / 2, y + h / 2);
    const graphics = this.add.graphics();
    const labelText = this.add
      .text(0, 0, text, pixelTextStyle(snapSize(options.size ?? 12), WHITE_TXT, { bold: true }))
      .setOrigin(0.5);
    container.add([graphics, labelText]);
    const meta: ButtonMeta = {
      container,
      graphics,
      label: labelText,
      w,
      h,
      text,
      variant,
      enabled,
      selected: false,
      size: options.size ?? 12,
      icon: options.icon,
      iconScale: options.iconScale ?? 1,
    };
    this.paintButton(meta);
    container.setSize(w, h);
    container.setInteractive(
      new Phaser.Geom.Rectangle(-w / 2, -h / 2, w, h),
      Phaser.Geom.Rectangle.Contains,
    );
    container.on("pointerdown", onClick);
    if (!enabled && container.input) container.input.enabled = false;
    this.ui?.add(container);
    if (key) {
      this.controls.set(key, container);
      this.buttonMeta.set(key, meta);
    }
    return container;
  }

  private setControlEnabled(key: string, enabled: boolean): void {
    const control = this.controls.get(key);
    if (!control) return;
    const meta = this.buttonMeta.get(key);
    if (meta) {
      meta.enabled = enabled;
      this.paintButton(meta);
    }
    if (control.input) control.input.enabled = enabled;
  }

  private setButtonSelected(key: string, selected: boolean): void {
    const meta = this.buttonMeta.get(key);
    if (!meta || meta.selected === selected) return;
    meta.selected = selected;
    this.paintButton(meta);
  }

  private dynText(key: string): Phaser.GameObjects.Text | undefined {
    const node = this.dyn.get(key);
    return node instanceof Phaser.GameObjects.Text ? node : undefined;
  }

  private dynContainer(key: string): Phaser.GameObjects.Container | undefined {
    const node = this.dyn.get(key);
    return node instanceof Phaser.GameObjects.Container ? node : undefined;
  }

  /* -------------------------------- board view ------------------------------ */

  private layoutAreas(): void {
    const { width, height } = this.scale;
    if (width >= height * 1.05) {
      const boardSize = Math.min(height - 8, width * 0.62);
      const scale = boardSize / BOARD_DESIGN.width;
      this.boardMetrics = {
        x: 4 + (boardSize - BOARD_DESIGN.width * scale) / 2,
        y: (height - BOARD_DESIGN.height * scale) / 2,
        scale,
      };
      this.sideArea = { x: boardSize + 12, y: 4, w: Math.max(120, width - boardSize - 16), h: height - 8 };
    } else {
      const boardHeight = Math.min(height * 0.5, (width - 8) * 0.65);
      const scale = Math.min((width - 8) / BOARD_DESIGN.width, boardHeight / BOARD_DESIGN.height);
      this.boardMetrics = {
        x: 4 + (width - 8 - BOARD_DESIGN.width * scale) / 2,
        y: 4 + (boardHeight - BOARD_DESIGN.height * scale) / 2,
        scale,
      };
      this.sideArea = { x: 4, y: boardHeight + 10, w: width - 8, h: Math.max(80, height - boardHeight - 14) };
    }
  }

  private bx(value: number): number {
    return this.boardMetrics.x + value * this.boardMetrics.scale;
  }

  private by(value: number): number {
    return this.boardMetrics.y + value * this.boardMetrics.scale;
  }

  private buildBoard(): void {
    this.layoutAreas();
    this.drawBoardBackdrop();
    this.drawBoardSpaces();
    this.drawBoardTokens();
    this.drawStar();
    this.drawSidePanel();
    if (this.session.state.prompt) this.drawPrompt(this.session.state.prompt);
  }

  private drawBoardBackdrop(): void {
    const scale = this.boardMetrics.scale;
    const pad = Math.max(6, Math.round(12 * scale));
    const fx = this.bx(0) - pad;
    const fy = this.by(0) - pad;
    const fw = BOARD_DESIGN.width * scale + pad * 2;
    const fh = BOARD_DESIGN.height * scale + pad * 2;
    const frame = this.makeGfx();
    hardShadow(frame, fx, fy, fw, fh, 3);
    bevelRect(frame, fx, fy, fw, fh, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    wellRect(frame, fx + 4, fy + 4, fw - 8, fh - 8, FIELD, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const fieldKey = patternTexture(this, "pesta-bintang-field", FIELD, FIELD_DEEP, DITHER.check50, 4);
    const tile = this.add
      .tileSprite(this.bx(0) + 2, this.by(0) + 2, BOARD_DESIGN.width * scale - 4, BOARD_DESIGN.height * scale - 4, fieldKey)
      .setOrigin(0, 0);
    this.ui?.add(tile);

    // Outer ring linking the 44 outer spaces.
    const ring = this.makeGfx();
    const ringSize = Math.max(2, Math.round(6 * scale));
    for (let index = 0; index < 44; index += 1) {
      const from = BOARD[index];
      const to = BOARD[(index + 1) % 44];
      if (from && to) pixelLine(ring, this.bx(from.x), this.by(from.y), this.bx(to.x), this.by(to.y), PROP, ringSize);
    }

    // Dashed shortcut polyline.
    const path = [BOARD[10], ...BOARD.slice(44), BOARD[18]]
      .filter((space): space is NonNullable<typeof space> => Boolean(space))
      .map((space) => ({ x: this.bx(space.x), y: this.by(space.y) }));
    const dashSize = Math.max(2, Math.round(3 * scale));
    const dash = Math.max(4, 8 * scale);
    const gap = Math.max(3, 7 * scale);
    for (let index = 0; index < path.length - 1; index += 1) {
      const from = path[index];
      const to = path[index + 1];
      if (!from || !to) continue;
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      if (length <= 0) continue;
      const ux = (to.x - from.x) / length;
      const uy = (to.y - from.y) / length;
      let travelled = 0;
      while (travelled < length) {
        const end = Math.min(length, travelled + dash);
        pixelLine(ring, from.x + ux * travelled, from.y + uy * travelled, from.x + ux * end, from.y + uy * end, CHROME, dashSize);
        travelled = end + gap;
      }
    }

    this.label(null, this.bx(480), this.by(292), "PARTY SUPERSTAR", 30 * scale, SILVER_TXT, {
      bold: true,
      family: "display",
    }).setOrigin(0.5);
    this.label(null, this.bx(480), this.by(326), "Star stamp = current Star spot", 13 * scale, SILVER_TXT).setOrigin(0.5);
  }

  private drawBoardSpaces(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    const g = this.makeGfx();
    const tilePx = Math.max(16, Math.round(36 * scale));
    const iconScale = tilePx >= 30 ? 2 : 1;
    BOARD.forEach((space, index) => {
      const cx = Math.round(this.bx(space.x));
      const cy = Math.round(this.by(space.y));
      const half = Math.floor(tilePx / 2);
      bevelRect(g, cx - half, cy - half, tilePx, tilePx, {
        fill: SPACE_FILL_PX[space.type],
        light: CHROME_LIGHT,
        dark: INK,
        thickness: tilePx >= 24 ? 2 : 1,
      });
      if (index === state.star) {
        pixelEllipseOutline(g, cx, cy, Math.round(tilePx * 0.72), Math.round(tilePx * 0.72), INK, 2);
      }
      this.drawSpaceIcon(g, space.type, cx, cy, iconScale);
      if (index % 10 === 0 && scale >= 0.45) {
        this.label(null, cx, cy + half + 2, String(index), 12, WHITE_TXT, { bold: true }).setOrigin(0.5, 0);
      }
    });
  }

  private drawBoardTokens(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    const tokenPx = Math.max(20, Math.round(34 * scale));
    const stampScale = tokenPx >= 30 ? 2 : 1;
    for (let index = 0; index < state.count; index += 1) {
      const player = state.players[index];
      if (!player) continue;
      const g = this.add.graphics();
      pixelEllipse(g, 0, Math.round(tokenPx / 2) - 2, Math.round(tokenPx / 2), 3, INK);
      hardShadow(g, -tokenPx / 2, -tokenPx / 2, tokenPx, tokenPx, 2);
      bevelRect(g, -tokenPx / 2, -tokenPx / 2, tokenPx, tokenPx, {
        fill: CHAR_BODY[player.char % 4] ?? ACCENT,
        light: CHROME_LIGHT,
        dark: CHAR_DARK[player.char % 4] ?? INK,
        thickness: 2,
      });
      this.drawCharStamp(g, player.char, 0, 0, stampScale);
      const container = this.add.container(0, 0, [g]);
      this.ui?.add(container);
      this.dyn.set(`token-${index}`, container);
    }
  }

  private drawStar(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    const space = BOARD[state.star];
    if (!space) return;
    const stampScale = scale >= 0.5 ? 3 : 2;
    const r = Math.round((9 * stampScale) / 2);
    const g = this.add.graphics();
    ditherPolygon(
      g,
      [
        [0, -r - 6],
        [r + 6, 0],
        [0, r + 6],
        [-r - 6, 0],
      ],
      REWARD,
    );
    fillPolygon(
      g,
      [
        [0, -r],
        [r, 0],
        [0, r],
        [-r, 0],
      ],
      PAPER,
    );
    pixelEllipseOutline(g, 0, 0, r + 2, r + 2, INK, 2);
    stampSprite(g, STAR_SPEC.rows, STAR_SPEC.palette, 0, 0, stampScale);
    const container = this.add.container(this.bx(space.x), this.by(space.y) - 24 * scale, [g]);
    this.ui?.add(container);
    this.dyn.set("star", container);
  }

  private drawSidePanel(): void {
    const state = this.session.state;
    const { x, y, w, h } = this.sideArea;
    const bannerH = 26;
    const logH = Math.max(36, Math.min(90, h * 0.18));
    const turnH = Math.max(76, Math.min(112, h * 0.24));
    const cardsH = Math.max(30, h - bannerH - turnH - logH - 12);
    const cardH = Math.max(28, Math.min(52, cardsH / Math.max(1, state.count)));

    const g = this.makeGfx();
    hardShadow(g, x - 2, y - 2, w + 4, h + 4, 2);
    bevelRect(g, x - 2, y - 2, w + 4, h + 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, h - 4, PAPER);

    const banner = this.label(
      "banner",
      x + 4,
      y,
      cleanText(state.banner ?? `${state.levelDef.name} - ${state.levelDef.note || "Good luck!"}`),
      12,
      NAVY_TXT,
      { bold: true, wordWrap: { width: w - 8 }, maxLines: 2 },
    );
    banner.setOrigin(0, 0);

    let cursor = y + bannerH;
    for (let index = 0; index < state.count; index += 1) {
      this.drawPlayerCard(g, x, cursor, w, cardH, index);
      cursor += cardH + 3;
    }

    this.drawTurnBox(g, x, cursor, w, turnH);
    cursor += turnH + 3;
    this.drawLog(g, x, cursor, w, h - (cursor - y));
  }

  private drawPlayerCard(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    index: number,
  ): void {
    const state = this.session.state;
    const player = state.players[index];
    if (!player) return;
    const active = index === state.current && state.phase === "board";
    const body = CHAR_BODY[player.char % 4] ?? ACCENT;
    const dark = CHAR_DARK[player.char % 4] ?? INK;
    bevelRect(g, x, y, w, h, {
      fill: active ? MIX.silverLight : PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x, y, 6, h, body);
    pixelRect(g, x + 6, y, 2, h, dark);
    if (active) {
      pixelRect(g, x, y, w, 2, REWARD);
      pixelRect(g, x, y + h - 2, w, 2, REWARD);
      pixelRect(g, x + w - 2, y, 2, h, REWARD);
    }
    const compact = h < 38;
    const stampScale = h >= 44 ? 2 : 1;
    const cy = y + (stampScale === 2 ? 15 : 10);
    this.drawCharStamp(g, player.char, x + (stampScale === 2 ? 17 : 13), cy, stampScale);
    const nameX = stampScale === 2 ? x + 28 : x + 20;
    this.label(null, nameX, y + (compact ? 2 : 4), player.name, 12, INK_TXT, { bold: active });
    const badge = player.cpu ? "CPU" : player.human ? (index === 0 ? "YOU" : `P${index + 1}`) : "";
    if (badge) {
      this.label(null, x + w - 8, y + 3, badge, 12, player.cpu ? MUTED_TXT : NAVY_TXT, { bold: true }).setOrigin(1, 0);
    }
    const countY = y + h - (compact ? 15 : 22);
    if (!compact) {
      wellRect(g, x + 6, countY, 60, 18, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
      wellRect(g, x + 70, countY, 60, 18, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
    }
    const stampY = countY + 9;
    stampSprite(g, COIN_SPEC.rows, COIN_SPEC.palette, x + (compact ? 12 : 16), stampY, 1);
    this.label(`coins-${index}`, x + (compact ? 20 : 25), countY + 2, String(player.coins), 12, INK_TXT, { bold: true });
    stampSprite(g, STAR_SPEC.rows, STAR_SPEC.palette, x + (compact ? 76 : 80), stampY, 1);
    this.label(`stars-${index}`, x + (compact ? 84 : 89), countY + 2, String(player.stars), 12, INK_TXT, { bold: true });
    const itemsX = x + 140;
    if (player.items.length === 0) {
      this.label(null, itemsX, countY + 2, "Empty bag", 12, MUTED_TXT);
    } else {
      const usable =
        active && state.sub === "pre" && !state.itemUsed && player.human && !player.cpu;
      player.items.forEach((item, itemIndex) => {
        const def = itemDef(item);
        if (!def) return;
        if (usable) {
          this.button(
            `item-${index}-${itemIndex}`,
            itemsX + itemIndex * 24,
            y + h - (compact ? 14 : 18),
            22,
            Math.min(18, h - 8),
            "",
            () => this.session.submit({ t: "item", v: itemIndex }),
            { enabled: true, size: 12, icon: ITEM_STAMPS[item], iconScale: 1 },
          );
        } else {
          this.drawItemStamp(g, item, itemsX + 9 + itemIndex * 18, stampY, 1);
        }
      });
    }
  }

  private drawTurnBox(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    bevelRect(g, x, y, w, h, {
      fill: PAPER,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const current = state.current !== null ? state.players[state.current] : undefined;
    if (current) this.drawCharStamp(g, current.char, x + 14, y + 12, 1);
    this.label(null, x + (current ? 22 : 8), y + 5, `Turn: ${current?.name ?? "\u2014"}`, 12, INK_TXT, { bold: true });

    const dice = state.dice ?? [];
    const dieY = y + 26;
    if (dice.length === 0) {
      bevelRect(g, x + 8, dieY, 34, 34, {
        fill: MIX.silverLight,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      this.label(null, x + 25, dieY + 17, "?", 16, MUTED_TXT, { bold: true }).setOrigin(0.5);
    } else {
      dice.forEach((value, index) => {
        bevelRect(g, x + 8 + index * 40, dieY, 34, 34, {
          fill: PAPER,
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 2,
        });
        this.label(`die-${index}`, x + 25 + index * 40, dieY + 17, String(value), 16, INK_TXT, {
          bold: true,
        }).setOrigin(0.5);
      });
    }

    const canRoll =
      current !== undefined &&
      current.human &&
      !current.cpu &&
      state.sub === "pre" &&
      !this.isFrozen();
    if (state.sub === "pre" && current) {
      if (canRoll) {
        this.button("roll", x + 96, dieY, Math.max(70, w - 104), 34, `Roll${state.double ? " x2" : ""}`, () =>
          this.session.submit({ t: "roll" }),
        { variant: "primary", enabled: true, size: 12 });
      } else {
        this.label(
          "turn-status",
          x + 96,
          dieY + 10,
          cleanText(current.cpu ? "CPU thinking..." : `Waiting for ${current.name}...`),
          12,
          MUTED_TXT,
        );
      }
    } else {
      const message =
        state.sub === "rolling"
          ? "Rolling the dice..."
          : state.sub === "moving"
            ? `Moving... ${state.stepsLeft} steps left`
            : state.sub === "shop"
              ? "Star shop..."
              : "Turn done";
      this.label("turn-status", x + 96, dieY + 10, message, 12, MUTED_TXT);
    }

    if (state.sub === "pre" && current?.human && !current.cpu) {
      this.label(null, x + 8, y + h - 16, "Space / Enter rolls - use one item first", 12, MUTED_TXT, {
        wordWrap: { width: w - 16 },
        maxLines: 1,
      });
    }
  }

  private drawLog(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
    const state = this.session.state;
    const hh = Math.max(24, h);
    wellRect(g, x, y, w, hh, MIX.silverLight, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    ditherFill(g, x + 3, y + 3, w - 6, hh - 6, PAPER, MIX.silverLight, DITHER.check25, 2);
    this.logLines = Math.max(1, Math.min(6, Math.floor((hh - 8) / 16)));
    const lines = state.log.slice(-this.logLines).map(cleanText);
    this.label("log", x + 8, y + 5, lines.join("\n"), 12, MUTED_TXT, {
      wordWrap: { width: w - 16 },
      lineSpacing: 2,
    });
  }

  private patchBoard(): void {
    const state = this.session.state;
    const scale = this.boardMetrics.scale;
    state.players.forEach((player, index) => {
      if (index >= state.count) return;
      this.dynText(`coins-${index}`)?.setText(String(player.coins));
      this.dynText(`stars-${index}`)?.setText(String(player.stars));
      const token = this.dynContainer(`token-${index}`);
      const space = BOARD[player.pos];
      const offset = TOKEN_OFFSETS[index] ?? TOKEN_OFFSETS[0];
      if (token && space && offset) {
        token.setPosition(this.bx(space.x) + offset[0] * scale, this.by(space.y) + offset[1] * scale);
        token.setDepth(index === state.current ? 4 : 2);
      }
    });
    const star = this.dynContainer("star");
    const starSpace = BOARD[state.star];
    if (star && starSpace) star.setPosition(this.bx(starSpace.x), this.by(starSpace.y) - 24 * scale);
    this.dynText("log")?.setText(state.log.slice(-this.logLines).map(cleanText).join("\n"));
    this.dynText("banner")?.setText(cleanText(state.banner ?? `${state.levelDef.name}`));
    state.dice?.forEach((value, index) => {
      this.dynText(`die-${index}`)?.setText(String(value));
    });
  }

  private drawPrompt(prompt: PestaPrompt): void {
    const state = this.session.state;
    const { width, height } = this.scale;
    const dimKey = patternTexture(this, "pesta-bintang-dim", FIELD_DEEP, VGA.black, DITHER.check50, 2);
    const dim = this.add.tileSprite(0, 0, width, height, dimKey).setOrigin(0, 0).setDepth(20);
    this.ui?.add(dim);
    const zone = this.add.zone(0, 0, width, height).setOrigin(0, 0).setInteractive();
    zone.setDepth(20);
    this.ui?.add(zone);
    const modalW = Math.min(440, width - 24);
    const modalH = prompt.kind === "swap" ? 160 : 150;
    const modalX = (width - modalW) / 2;
    const modalY = (height - modalH) / 2;
    const g = this.makeGfx();
    hardShadow(g, modalX, modalY, modalW, modalH, 3);
    bevelRect(g, modalX, modalY, modalW, modalH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 3,
    });
    wellRect(g, modalX + 5, modalY + 5, modalW - 10, modalH - 10, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    g.setDepth(21);
    const current = state.current !== null ? state.players[state.current] : undefined;
    const title =
      prompt.kind === "fork"
        ? "Fork!"
        : prompt.kind === "shop"
          ? "Star Shop"
          : prompt.kind === "shopPass"
            ? "Passing the Star!"
            : "Swap Places";
    if (prompt.kind === "shop" || prompt.kind === "shopPass") {
      stampSprite(g, STAR_SPEC.rows, STAR_SPEC.palette, modalX + 24, modalY + 24, 2);
    } else {
      stampSprite(g, ITEM_STAMPS.swap.rows, ITEM_STAMPS.swap.palette, modalX + 24, modalY + 24, 2);
    }
    const titleText = this.label(null, modalX + 40, modalY + 14, title, 16, INK_TXT, { bold: true });
    titleText.setDepth(22);

    const canAct = Boolean(current?.human && !current.cpu);
    let body = "";
    if (prompt.kind === "fork") body = "Choose your path:";
    else if (prompt.kind === "shop") body = `Buy a Star for ${state.levelDef.starPrice} coins? You have ${current?.coins ?? 0}.`;
    else if (prompt.kind === "shopPass") body = `Stop here and buy a Star (${state.levelDef.starPrice} coins)? Remaining steps are lost.`;
    else body = "Pick a player to swap positions with:";
    const bodyText = this.label(null, modalX + 14, modalY + 42, body, 12, MUTED_TXT, { wordWrap: { width: modalW - 28 } });
    bodyText.setDepth(22);

    const rowY = modalY + modalH - 44;
    if (!canAct) {
      const waiting = this.label(null, modalX + 14, rowY + 12, `Waiting for ${current?.name ?? "player"}...`, 12, MUTED_TXT);
      waiting.setDepth(22);
      return;
    }

    const addButton = (offset: number, w: number, text: string, onClick: () => void, enabled = true): void => {
      const button = this.button(null, modalX + 14 + offset, rowY, w, 32, text, onClick, {
        enabled,
        variant: "primary",
        size: 12,
      });
      button.setDepth(22);
    };

    if (prompt.kind === "fork") {
      prompt.opts.forEach((option, index) => {
        addButton(index * (modalW / prompt.opts.length), modalW / prompt.opts.length - 18, option >= 44 ? "Shortcut" : "Outer", () =>
          this.session.submit({ t: "fork", v: option }),
        );
      });
    } else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
      const afford = (current?.coins ?? 0) >= state.levelDef.starPrice;
      addButton(0, (modalW - 36) / 2, afford ? "Buy Star" : "Can't afford", () =>
        this.session.submit({ t: "shop", v: "buy" }),
      afford);
      addButton((modalW - 36) / 2 + 8, (modalW - 36) / 2, "Skip", () =>
        this.session.submit({ t: "shop", v: "skip" }),
      );
    } else {
      const others = Array.from({ length: state.count }, (_, index) => index).filter(
        (index) => index !== state.current,
      );
      others.forEach((target, index) => {
        const player = state.players[target];
        addButton(index * ((modalW - 28) / Math.max(1, others.length)), (modalW - 28) / Math.max(1, others.length) - 6, player?.name ?? "", () =>
          this.session.submit({ t: "itemTarget", v: target }),
        );
      });
    }
  }

  /* -------------------------------- order view ------------------------------ */

  private buildOrder(): void {
    const { width, height } = this.scale;
    const g = this.makeGfx();
    this.drawWindow(g, 4, 4, width - 8, height - 8);
    const state = this.session.state;
    const cx = width / 2;
    stampSprite(g, ITEM_STAMPS.double.rows, ITEM_STAMPS.double.palette, cx - 104, 44, 2);
    this.label(null, cx, 40, "Turn Order", 24, INK_TXT, { bold: true }).setOrigin(0.5);
    for (let index = 0; index < state.count; index += 1) {
      const player = state.players[index];
      const rowY = 100 + index * 38;
      this.drawCharStamp(g, player?.char ?? index, cx - 132, rowY + 8, 2);
      this.label(null, cx - 116, rowY, player?.name ?? `P${index + 1}`, 16, INK_TXT, { bold: true });
      wellRect(g, cx + 70, rowY - 2, 64, 26, PAPER, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
      this.label(`order-roll-${index}`, cx + 102, rowY + 11, "...", 16, NAVY_TXT, { bold: true }).setOrigin(0.5);
    }
    this.label("order-line", cx, 100 + state.count * 38 + 24, "Highest roll goes first. Ties reroll.", 12, MUTED_TXT).setOrigin(0.5);
  }

  private patchOrder(): void {
    const state = this.session.state;
    state.orderRolls.forEach((roll, index) => {
      this.dynText(`order-roll-${index}`)?.setText(String(roll));
    });
    if (state.order.length) {
      const names = state.order.map((seat) => state.players[seat]?.name ?? `P${seat + 1}`);
      this.dynText("order-line")?.setText(`Order: ${names.join(" > ")}`);
    }
  }

  /* ------------------------------- minigame view ---------------------------- */

  private buildMiniGame(): void {
    const state = this.session.state;
    const mg = state.mg;
    if (!mg) return;
    const def = miniGameDef(mg.id);
    if (!def) return;
    const { width, height } = this.scale;

    const header = this.makeGfx();
    hardShadow(header, 6, 4, width - 12, 46, 2);
    bevelRect(header, 6, 4, width - 12, 46, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    const iconSpec = MINI_STAMPS[def.id] ?? STAR_SPEC;
    stampSprite(header, iconSpec.rows, iconSpec.palette, 24, 27, 2);
    this.label(null, 40, 9, def.name, 16, INK_TXT, { bold: true });
    this.label(
      null,
      40,
      29,
      `${miniGameTypeLabel(def, mg)}${mg.sudden ? " - SUDDEN DEATH" : ""}`,
      12,
      MUTED_TXT,
    );
    this.label("flash", width - 14, 29, "", 12, MAROON_TXT, {
      bold: true,
      align: "right",
      wordWrap: { width: Math.min(280, width * 0.45) },
      maxLines: 2,
    }).setOrigin(1, 0);

    const barX = Math.min(width - 146, Math.max(width * 0.5, 200));
    const barW = Math.max(60, width - barX - 10);
    this.timeBarW = Math.max(10, barW - 4);
    wellRect(header, barX, 11, barW, 16, MIX.silverLight, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
    const timebar = this.dynGraphics("timebar", barX + 2, 14);
    pixelRect(timebar, 0, 0, this.timeBarW, 10, VGA.green);
    this.label("time", barX + barW + 2, 13, "", 12, INK_TXT, { bold: true }).setOrigin(1, 0);

    if (mg.phase === "intro") {
      const panel = this.makeGfx();
      this.drawWindow(panel, 8, 58, width - 16, height - 66);
      this.label("count", width / 2, height * 0.3, String(mg.count), 40, MAROON_TXT, {
        bold: true,
        family: "display",
      }).setOrigin(0.5);
      this.label(null, width / 2, height * 0.3 + 56, def.how, 14, INK_TXT, {
        wordWrap: { width: Math.min(560, width - 40) },
        align: "center",
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, height * 0.3 + 126, this.teamInfo(mg), 12, NAVY_TXT, {
        bold: true,
        align: "center",
        wordWrap: { width: Math.min(560, width - 40) },
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, height * 0.3 + 152, miniGameRewardHint(def), 12, MUTED_TXT, {
        align: "center",
        wordWrap: { width: Math.min(560, width - 40) },
      }).setOrigin(0.5, 0);
      return;
    }
    if (mg.phase === "done") {
      const panel = this.makeGfx();
      this.drawWindow(panel, 8, 58, width - 16, height - 66);
      const headline = cleanText(mg.headline).replace(/^coin (?=Coin)/, "");
      this.label("headline", width / 2, 66, headline, 16, INK_TXT, {
        bold: true,
        align: "center",
        wordWrap: { width: width - 32 },
      }).setOrigin(0.5, 0);
      const rows = mg.results ?? [];
      const placeText = ["1ST", "2ND", "3RD", "4TH"];
      rows.forEach((row, index) => {
        const player = state.players[row.p];
        const y = 106 + index * 30;
        const plaqueFill = row.place === 1 ? REWARD : row.place === 2 ? CHROME : row.place === 3 ? MIX.brown : PAPER;
        bevelRect(panel, width / 2 - 170, y - 2, 44, 22, {
          fill: plaqueFill,
          light: CHROME_LIGHT,
          dark: INK,
          thickness: 1,
        });
        this.label(null, width / 2 - 148, y + 9, placeText[row.place - 1] ?? `${row.place}`, 12, row.place === 3 ? WHITE_TXT : INK_TXT, {
          bold: true,
        }).setOrigin(0.5);
        if (player) this.drawCharStamp(panel, player.char, width / 2 - 114, y + 9, 1);
        this.label(null, width / 2 - 102, y, player?.name ?? "", 14, INK_TXT);
        this.label(
          null,
          width / 2 + 70,
          y,
          row.coins > 0 ? `+${row.coins} coins` : "0 coins",
          14,
          row.coins > 0 ? GREEN_TXT : MUTED_TXT,
          { bold: row.coins > 0 },
        );
      });
      this.label(null, width / 2, 116 + rows.length * 30, "Back to the board...", 12, MUTED_TXT).setOrigin(0.5);
      return;
    }

    const arenaTop = 58;
    const arenaHeight = Math.max(110, height * 0.4);
    const arenaPanel = this.makeGfx();
    wellRect(arenaPanel, 6, arenaTop, width - 12, arenaHeight + 2, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.drawArena(def, mg, arenaTop, arenaHeight, width);
    this.drawMiniGamePanels(def, mg, arenaTop + arenaHeight + 8, height - (arenaTop + arenaHeight) - 12);
  }

  private teamInfo(mg: MiniGameState): string {
    const state = this.session.state;
    if (mg.teams) {
      const names = (team: number[]): string =>
        team.map((seat) => state.players[seat]?.name ?? `P${seat + 1}`).join(" & ");
      return `BLUE ${names(mg.teams[0])} vs RED ${names(mg.teams[1])}`;
    }
    if (mg.solo !== null) {
      const group = mg.group.map((seat) => state.players[seat]?.name ?? `P${seat + 1}`).join(", ");
      return `Solo: ${state.players[mg.solo]?.name ?? ""} vs ${group}`;
    }
    return "";
  }

  private drawArena(
    def: MiniGameDef,
    mg: MiniGameState,
    top: number,
    height: number,
    width: number,
  ): void {
    const state = this.session.state;
    if (def.engine === "paint") {
      const cell = Math.floor(Math.min((width - 40) / 7, (height - 16) / 5));
      this.paintCellPx = Math.max(10, cell - 4);
      const gridW = cell * 7;
      const gridX = (width - gridW) / 2;
      mg.grid.forEach((value, index) => {
        const col = index % 7;
        const row = Math.floor(index / 7);
        const gfx = this.dynGraphics(
          `cell-${index}`,
          gridX + col * cell + 2,
          top + 8 + row * cell + 2,
        );
        bevelRect(gfx, 0, 0, this.paintCellPx, this.paintCellPx, {
          fill: value === 0 ? ACCENT : value === 1 ? RIVAL : CHROME,
          light: CHROME_LIGHT,
          dark: INK,
          thickness: 1,
        });
      });
      return;
    }
    if (def.engine === "lane") {
      const laneW = (width - 24) / 3;
      const g = this.makeGfx();
      [0, 1, 2].forEach((lane) => {
        const x = 8 + lane * laneW;
        wellRect(g, x, top + 6, laneW - 8, height - 12, MIX.silverLight, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
        this.label(null, x + (laneW - 8) / 2, top + 10, ["LEFT", "MIDDLE", "RIGHT"][lane] ?? "", 12, MUTED_TXT, {
          bold: true,
        }).setOrigin(0.5, 0);
        this.laneAreas[lane] = { cx: x + (laneW - 8) / 2, cy: top + height / 2 };
        this.dynGraphics(`laneocc-${lane}`, x + (laneW - 8) / 2, top + height / 2);
      });
      return;
    }
    if (def.engine === "memory") {
      this.memCenter = { x: width / 2, y: top + height * 0.32 };
      this.dynGraphics("memseq", this.memCenter.x, this.memCenter.y);
      this.label("memseq-text", width / 2, top + height * 0.62, "", 12, NAVY_TXT, {
        bold: true,
        align: "center",
      }).setOrigin(0.5);
      return;
    }
    if (def.engine === "mash" && mg.id === "tug-rope") {
      const ropeW = Math.min(560, width - 60);
      const ropeX = (width - ropeW) / 2;
      const ropeY = top + height / 2;
      const g = this.makeGfx();
      wellRect(g, ropeX, ropeY - 12, ropeW, 24, MIX.silverLight, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      pixelRect(g, ropeX + ropeW / 2 - 1, ropeY - 12, 2, 24, INK);
      const rope = this.dynGraphics("rope", ropeX + ropeW / 2, ropeY);
      const spec = MINI_STAMPS["tug-rope"];
      stampSprite(rope, spec.rows, spec.palette, 0, 0, 3);
      this.label(null, width / 2, top + 8, this.teamInfo(mg), 12, MUTED_TXT, { bold: true }).setOrigin(0.5, 0);
      return;
    }
    if (def.engine === "mash") {
      const rowH = Math.min(46, (height - 8) / Math.max(1, mg.players.length));
      const g = this.makeGfx();
      mg.players.forEach((seat, slot) => {
        const player = state.players[seat];
        const y = top + 6 + slot * rowH;
        wellRect(g, 8, y + rowH / 2 - 8, width - 16, 16, MIX.silverLight, {
          light: CHROME_LIGHT,
          dark: CHROME_DARK,
          thickness: 1,
        });
        const runner = this.dynGraphics(`run-${slot}`, 8, y + rowH / 2);
        if (player) this.drawCharStamp(runner, player.char, 0, 0, 2);
      });
      this.label("leg", width / 2, top + 6 + mg.players.length * rowH, "", 12, MUTED_TXT).setOrigin(0.5, 0);
      return;
    }
    if (def.engine === "bomb") {
      this.label(null, width / 2, top + 10, "The bomb explodes when time runs out.", 12, INK_TXT, {
        bold: true,
        align: "center",
        wordWrap: { width: width - 40 },
      }).setOrigin(0.5, 0);
      this.label(null, width / 2, top + 34, "Solo guesses once; the trio may pass any time they hold it.", 12, MUTED_TXT, {
        align: "center",
        wordWrap: { width: width - 40 },
      }).setOrigin(0.5, 0);
      this.label("bomb-holder", width / 2, top + 66, "", 14, MAROON_TXT, { bold: true, align: "center" }).setOrigin(0.5, 0);
      return;
    }
    // coin & spike visuals live inside the player panels.
  }

  private drawMiniGamePanels(
    def: MiniGameDef,
    mg: MiniGameState,
    top: number,
    available: number,
  ): void {
    const { width } = this.scale;
    const count = mg.players.length;
    const columns = width >= 860 ? count : count <= 2 ? count : 2;
    const rows = Math.ceil(count / columns);
    const gap = 6;
    const panelW = (width - 12 - gap * (columns - 1)) / columns;
    const panelH = Math.max(76, (available - gap * (rows - 1)) / rows);
    const state = this.session.state;
    const g = this.makeGfx();

    mg.players.forEach((seat, slot) => {
      const col = slot % columns;
      const row = Math.floor(slot / columns);
      const x = 6 + col * (panelW + gap);
      const y = top + row * (panelH + gap);
      const player = state.players[seat];
      bevelRect(g, x, y, panelW, panelH, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      const team = mg.teams?.findIndex((members) => members.includes(seat)) ?? -1;
      const accent =
        team === 0
          ? ACCENT
          : team === 1
            ? RIVAL
            : seat === mg.solo
              ? REWARD
              : (CHAR_BODY[(player?.char ?? 0) % 4] ?? ACCENT);
      pixelRect(g, x + 2, y + 2, panelW - 4, 4, accent);
      if (player) this.drawCharStamp(g, player.char, x + 16, y + 16, 2);
      this.label(null, x + 28, y + 8, player?.name ?? "", 12, INK_TXT, { bold: true });
      this.label(`sc-${slot}`, x + panelW - 6, y + 8, "0", 12, INK_TXT, { bold: true }).setOrigin(1, 0);
      const cpu = Boolean(player?.cpu);
      this.label(
        null,
        x + 6,
        y + panelH - 18,
        cpu ? "CPU" : `KEY ${SLOT_KEY_TEXT[slot] ?? "?"}`,
        12,
        MUTED_TXT,
      );

      const enabled = Boolean(player?.human && !player.cpu);
      const controlY = y + 26;
      if (def.engine === "coin") {
        const barX = x + 8;
        const barW = panelW - 16;
        this.coinBars[slot] = { x: barX, w: barW };
        wellRect(g, barX, controlY, barW, 16, MIX.silverLight, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
        pixelRect(g, barX + barW * 0.42, controlY + 2, barW * 0.16, 12, VGA.green);
        const marker = this.dynGraphics(`mk-${slot}`, barX, controlY);
        pixelRect(marker, 0, 0, 4, 16, REWARD);
        pixelRect(marker, 0, 0, 4, 2, INK);
        pixelRect(marker, 0, 14, 4, 2, INK);
        this.button(`press-${slot}`, x + 8, controlY + 22, panelW - 16, 26, "CATCH!", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 12 });
      } else if (def.engine === "spike") {
        wellRect(g, x + 8, controlY, panelW - 16, 14, MIX.silverLight, { light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
        this.spikeBars[slot] = { x: x + 10, w: panelW - 20 };
        const fill = this.dynGraphics(`sp-${slot}`, x + 10, controlY + 2);
        pixelRect(fill, 0, 0, this.spikeBars[slot]?.w ?? 0, 10, RIVAL);
        for (let heart = 0; heart < 3; heart += 1) {
          stampSprite(g, HEART_SPEC.rows, HEART_SPEC.palette, x + 14 + heart * 11, controlY + 22, 1);
        }
        this.label(`lv-${slot}`, x + 48, controlY + 16, "x3", 12, MAROON_TXT, { bold: true });
        this.button(`press-${slot}`, x + 8, controlY + 34, panelW - 16, 24, "JUMP!", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 12 });
      } else if (def.engine === "mash") {
        this.button(`press-${slot}`, x + 8, controlY + 6, panelW - 16, Math.min(34, panelH - 50), "MASH!", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 12 });
      } else if (def.engine === "paint") {
        this.button(`press-${slot}`, x + 8, controlY + 6, panelW - 16, Math.min(34, panelH - 50), "PAINT!", () =>
          this.session.press(seat),
        { enabled, variant: "primary", size: 12 });
      } else if (def.engine === "memory") {
        const buttonW = (panelW - 16 - 6) / 4;
        MEMO.forEach((_fruit, value) => {
          this.button(`seq-${slot}-${value}`, x + 8 + value * (buttonW + 2), controlY, buttonW, 28, "", () =>
            this.session.sequence(seat, value),
          { enabled, size: 12, icon: MEMO_STAMPS[value] ?? STAR_SPEC, iconScale: 2 });
        });
        this.label(`sq-${slot}`, x + 8, controlY + 34, "0/4", 12, MUTED_TXT);
      } else if (def.engine === "lane") {
        const buttonW = (panelW - 16 - 8) / 3;
        [0, 1, 2].forEach((lane) => {
          this.button(`lane-${slot}-${lane}`, x + 8 + lane * (buttonW + 4), controlY, buttonW, 30, ["LEFT", "MID", "RIGHT"][lane] ?? "", () =>
            this.session.lane(seat, lane),
          { enabled, size: 12 });
        });
        this.label(null, x + 8, controlY + 38, seat === mg.solo ? (mg.mode === "chase" ? "Boss" : "Attacker") : mg.mode === "chase" ? "Runner" : "Guard", 12, MUTED_TXT);
      } else if (def.engine === "bomb") {
        if (seat === mg.solo) {
          this.label(null, x + 8, controlY, "Guess the holder:", 12, MUTED_TXT);
          mg.group.forEach((target, index) => {
            const targetPlayer = state.players[target];
            const targetChar = targetPlayer?.char ?? 0;
            const spec: StampSpec = {
              rows: CHAR_STAMPS[targetChar % 4] ?? CHAR_STAMPS[0] ?? [],
              palette: charPalette(targetChar),
            };
            const guessW = (panelW - 16) / Math.max(1, mg.group.length);
            this.button(`guess-${index}`, x + 8 + index * guessW, controlY + 16, guessW - 4, 26, "", () =>
              this.session.guess(seat, target),
            { enabled, size: 12, icon: spec, iconScale: 2 });
          });
          this.label(`gtxt`, x + 8, controlY + 46, "", 12, MAROON_TXT, { bold: true });
        } else {
          const bombSpec = MINI_STAMPS["bomb-pass"];
          stampSprite(g, bombSpec.rows, bombSpec.palette, x + 16, controlY + 8, 1);
          this.label(`bomb-${slot}`, x + 26, controlY + 2, "", 12, MAROON_TXT, { bold: true });
          this.button(`press-${slot}`, x + 8, controlY + 16, panelW - 16, 28, "PASS!", () =>
            this.session.press(seat),
          { enabled, variant: "primary", size: 12 });
        }
      }
    });
  }

  private patchMiniGame(mg: MiniGameState): void {
    const def = miniGameDef(mg.id);
    if (!def) return;
    const timebar = this.dynGfx.get("timebar");
    if (timebar) {
      timebar.clear();
      const frac = Math.max(0, 1 - mg.tick / mg.dur);
      pixelRect(timebar, 0, 0, Math.round(this.timeBarW * frac), 10, VGA.green);
    }
    this.dynText("time")?.setText(`${Math.max(0, Math.ceil((mg.dur - mg.tick) / 10))}s`);
    this.dynText("flash")?.setText(cleanText(mg.flash));
    this.dynText("count")?.setText(String(mg.count));
    const memGfx = this.dynGfx.get("memseq");
    if (memGfx && def.engine === "memory") {
      memGfx.clear();
      if (mg.stage === "show") {
        mg.seq.forEach((value, index) => {
          const spec = MEMO_STAMPS[value] ?? STAR_SPEC;
          stampSprite(memGfx, spec.rows, spec.palette, -48 + index * 32, 0, 3);
        });
      }
    }
    this.dynText("memseq-text")?.setText(
      def.engine === "memory" && mg.stage !== "show" ? "Repeat the order!" : "",
    );
    const holder = mg.group[mg.holder];
    this.dynText("bomb-holder")?.setText(holder !== undefined ? `Holder: ${this.session.state.players[holder]?.name ?? ""}` : "");

    mg.players.forEach((seat, slot) => {
      this.dynText(`sc-${slot}`)?.setText(String(mg.scores[slot] ?? 0));
      if (def.engine === "coin") {
        const bar = this.coinBars[slot];
        const marker = this.dynGfx.get(`mk-${slot}`);
        if (bar && marker) marker.setX(Math.round(bar.x + (bar.w * this.markerPos(mg, slot)) / 100));
      }
      if (def.engine === "spike") {
        const fill = this.dynGfx.get(`sp-${slot}`);
        const bar = this.spikeBars[slot];
        const distance = (mg.arr[slot] ?? 0) - mg.tick;
        if (fill && bar) {
          fill.clear();
          const frac = Math.max(0, Math.min(1, 1 - distance / 48));
          pixelRect(fill, 0, 0, Math.round(bar.w * frac), 10, RIVAL);
        }
        this.dynText(`lv-${slot}`)?.setText(mg.dead[slot] ? "OUT" : `x${Math.max(0, mg.lives[slot] ?? 0)}`);
        this.setControlEnabled(`press-${slot}`, Boolean(this.isHumanSeat(seat) && !mg.dead[slot]));
      }
      if (def.engine === "mash" || def.engine === "paint" || def.engine === "coin") {
        this.setControlEnabled(`press-${slot}`, this.isHumanSeat(seat));
      }
      if (def.engine === "mash" && mg.id === "relay-run") {
        const leg = mg.tick < mg.dur / 2 ? 0 : 1;
        const team = mg.teams?.findIndex((members) => members.includes(seat)) ?? -1;
        const members = team >= 0 ? mg.teams?.[team] : undefined;
        const canPress = this.isHumanSeat(seat) && members?.indexOf(seat) === leg;
        this.setControlEnabled(`press-${slot}`, Boolean(canPress));
      }
      if (def.engine === "memory") {
        this.dynText(`sq-${slot}`)?.setText(
          `${mg.idx[slot] ?? 0}/4 OK ${mg.ok[slot] ?? 0} MISS ${mg.miss[slot] ?? 0}`,
        );
        MEMO.forEach((_, value) => {
          this.setControlEnabled(
            `seq-${slot}-${value}`,
            this.isHumanSeat(seat) && mg.stage === "input" && (mg.idx[slot] ?? 0) < 4,
          );
        });
      }
      if (def.engine === "lane") {
        [0, 1, 2].forEach((lane) => {
          this.setButtonSelected(`lane-${slot}-${lane}`, mg.lane[slot] === lane);
        });
        this.setControlEnabled(`lane-${slot}-0`, this.isHumanSeat(seat) && !mg.out[slot]);
        this.setControlEnabled(`lane-${slot}-1`, this.isHumanSeat(seat) && !mg.out[slot]);
        this.setControlEnabled(`lane-${slot}-2`, this.isHumanSeat(seat) && !mg.out[slot]);
      }
      if (def.engine === "bomb") {
        if (seat === mg.solo) {
          mg.group.forEach((_, index) => {
            this.setControlEnabled(`guess-${index}`, this.isHumanSeat(seat) && mg.guess < 0);
          });
          this.dynText("gtxt")?.setText(
            mg.guess >= 0 ? `Guess: ${this.session.state.players[mg.guess]?.name ?? ""}` : "",
          );
        } else {
          this.dynText(`bomb-${slot}`)?.setText(
            mg.group[mg.holder] === seat ? "HOLDING THE BOMB" : "",
          );
          this.setControlEnabled(`press-${slot}`, this.isHumanSeat(seat) && mg.group[mg.holder] === seat);
        }
      }
    });

    if (def.engine === "paint") {
      mg.grid.forEach((value, index) => {
        const gfx = this.dynGfx.get(`cell-${index}`);
        if (!gfx) return;
        gfx.clear();
        bevelRect(gfx, 0, 0, this.paintCellPx, this.paintCellPx, {
          fill: value === 0 ? ACCENT : value === 1 ? RIVAL : CHROME,
          light: CHROME_LIGHT,
          dark: INK,
          thickness: 1,
        });
      });
    }
    if (def.engine === "lane") {
      [0, 1, 2].forEach((lane) => {
        const gfx = this.dynGfx.get(`laneocc-${lane}`);
        if (!gfx) return;
        gfx.clear();
        const occupants = mg.players
          .map((seat, slot) => ({ seat, slot }))
          .filter((entry) => mg.lane[entry.slot] === lane);
        const totalW = occupants.length * 18 - 2;
        occupants.forEach((entry, index) => {
          const player = this.session.state.players[entry.seat];
          const cx = -totalW / 2 + 8 + index * 18;
          const charIndex = player?.char ?? 0;
          if (mg.out[entry.slot]) {
            const spec: StampSpec = {
              rows: CHAR_STAMPS[charIndex % 4] ?? CHAR_STAMPS[0] ?? [],
              palette: { B: PROP, W: PAPER, k: INK },
            };
            stampSprite(gfx, spec.rows, spec.palette, cx, 0, 2);
            pixelLine(gfx, cx - 8, -8, cx + 8, 8, DANGER, 2);
            pixelLine(gfx, cx - 8, 8, cx + 8, -8, DANGER, 2);
          } else if (player) {
            this.drawCharStamp(gfx, charIndex, cx, 0, 2);
          }
        });
      });
    }
    if (def.engine === "mash" && mg.id === "tug-rope") {
      const [a, b] = this.teamScores(mg);
      const rope = this.dynGfx.get("rope");
      if (rope) {
        const ropeW = Math.min(560, this.scale.width - 60);
        const x = (this.scale.width - ropeW) / 2;
        rope.setX(Math.round(x + ropeW * Math.max(0.04, Math.min(0.96, 0.5 + (((a ?? 0) - (b ?? 0)) / 15) * 0.46))));
      }
    }
    if (def.engine === "mash" && mg.id !== "tug-rope") {
      const trackW = Math.max(60, this.scale.width - 64);
      mg.players.forEach((_, slot) => {
        const runner = this.dynGfx.get(`run-${slot}`);
        if (runner) runner.setX(Math.round(8 + Math.min(0.94, ((mg.scores[slot] ?? 0) / 45) * 0.94) * trackW));
      });
      this.dynText("leg")?.setText(
        mg.id === "relay-run"
          ? mg.tick < mg.dur / 2
            ? "Leg 1: first runner of each team"
            : "Leg 2: second runner of each team"
          : "",
      );
    }
  }

  private isHumanSeat(seat: number): boolean {
    const player = this.session.state.players[seat];
    return Boolean(player?.human && !player.cpu);
  }

  private markerPos(mg: MiniGameState, slot: number): number {
    return (mg.tick * 3 + (mg.off[slot] ?? 0)) % 100;
  }

  private teamScores(mg: MiniGameState): number[] {
    if (!mg.teams) return [0, 0];
    return mg.teams.map((team) =>
      team.reduce((sum, seat) => sum + (mg.scores[mg.players.indexOf(seat)] ?? 0), 0),
    );
  }

  /* -------------------------------- bonus view ------------------------------ */

  private buildBonus(): void {
    const { width, height } = this.scale;
    const g = this.makeGfx();
    this.drawWindow(g, 4, 4, width - 8, height - 8);
    stampSprite(g, STAR_SPEC.rows, STAR_SPEC.palette, width / 2 - 104, 44, 2);
    this.label(null, width / 2, 40, "Bonus Stars", 24, INK_TXT, { bold: true }).setOrigin(0.5);
    const state = this.session.state;
    state.bonus.forEach((row, index) => {
      const y = 110 + index * 70;
      this.label(null, 20, y, cleanText(row.label), 14, NAVY_TXT, { bold: true });
      if (row.none) {
        this.label(`bonus-${index}`, 20, y + 22, "no winner", 12, MUTED_TXT);
      } else {
        row.winners.forEach((seat, winnerIndex) => {
          const player = state.players[seat];
          if (!player) return;
          const wy = y + 22 + winnerIndex * 18;
          this.drawCharStamp(g, player.char, 28, wy + 8, 1);
          this.label(null, 38, wy, `${player.name} +1 Star`, 12, INK_TXT);
        });
        if (row.winners.length === 0) {
          this.label(`bonus-${index}`, 20, y + 22, "no winner", 12, MUTED_TXT);
        }
      }
    });
    this.label(null, width / 2, height - 40, "Counting the final results...", 12, MUTED_TXT).setOrigin(0.5);
  }

  /* ------------------------------- results view ----------------------------- */

  private buildResults(): void {
    const state = this.session.state;
    const { width, height } = this.scale;
    const g = this.makeGfx();
    this.drawWindow(g, 4, 4, width - 8, height - 8);
    const ranking = state.ranking;
    const places = new Map<number, number>();
    let place = 1;
    ranking.forEach((seat, index) => {
      if (index > 0) {
        const previous = state.players[ranking[index - 1] ?? 0];
        const current = state.players[seat];
        if (previous && current && !(previous.stars === current.stars && previous.coins === current.coins && previous.stats.mg === current.stats.mg)) {
          place = index + 1;
        }
      }
      places.set(seat, place);
    });
    const winners = ranking.filter((seat) => places.get(seat) === 1);
    const winnerNames = winners.map((seat) => state.players[seat]?.name ?? "").join(" & ");

    this.label(null, width / 2, 14, `${winnerNames} win!${state.shared ? " (shared title)" : ""}`, 16, INK_TXT, {
      bold: true,
      align: "center",
      wordWrap: { width: width - 20 },
    }).setOrigin(0.5, 0);

    const online = this.session.online === true;
    const campaignResult = state.campaignResult;
    const passed = online ? false : Boolean(campaignResult?.passed);
    this.label(
      null,
      width / 2,
      42,
      online
        ? `${this.session.levelLabel} - ${state.levelDef.name} - MATCH OVER`
        : `${this.session.levelLabel}: ${state.levelDef.name} - ${passed ? "CLEARED" : "NOT CLEARED"}`,
      12,
      online ? NAVY_TXT : passed ? GREEN_TXT : MAROON_TXT,
      { bold: true, align: "center", wordWrap: { width: width - 20 } },
    ).setOrigin(0.5, 0);
    this.label(
      null,
      width / 2,
      62,
      online
        ? "Most Stars wins; ties break on coins, minigame wins and events."
        : cleanText(campaignResult?.reason ?? ""),
      12,
      MUTED_TXT,
      {
        align: "center",
        wordWrap: { width: width - 20 },
      },
    ).setOrigin(0.5, 0);

    const podiumTop = 92;
    const podiumHeight = Math.min(130, height * 0.24);
    const columnW = Math.min(120, (width - 20) / Math.max(1, ranking.length));
    const heights = [1, 0.72, 0.52, 0.4];
    ranking.forEach((seat, index) => {
      const player = state.players[seat];
      const placeIndex = (places.get(seat) ?? 1) - 1;
      const barHeight = podiumHeight * (heights[placeIndex] ?? 0.4);
      const x = width / 2 + (index - (ranking.length - 1) / 2) * columnW - columnW / 2;
      const cx = x + columnW / 2;
      if (player) this.drawCharStamp(g, player.char, cx, podiumTop + 9, 2);
      this.label(null, cx, podiumTop + 22, player?.name ?? "", 12, INK_TXT).setOrigin(0.5, 0);
      const barY = podiumTop + 42 + (podiumHeight - barHeight);
      bevelRect(g, x + 4, barY, columnW - 8, barHeight, {
        fill: CHAR_BODY[(player?.char ?? 0) % 4] ?? ACCENT,
        light: CHROME_LIGHT,
        dark: CHAR_DARK[(player?.char ?? 0) % 4] ?? INK,
        thickness: 2,
      });
      this.label(null, cx, barY + 6, String(places.get(seat) ?? 1), 16, WHITE_TXT, { bold: true }).setOrigin(0.5, 0);
    });

    const tableTop = podiumTop + podiumHeight + 54;
    const columns = [
      { label: "#", x: 8 },
      { label: "Player", x: 30 },
      { label: "Stars", x: 155 },
      { label: "Coins", x: 195 },
      { label: "Games", x: 245 },
      { label: "Events", x: 285 },
    ];
    columns.forEach((column) => this.label(null, column.x, tableTop, column.label, 12, MUTED_TXT, { bold: true }));
    ranking.forEach((seat, index) => {
      const player = state.players[seat];
      if (!player) return;
      const y = tableTop + 18 + index * 18;
      this.label(null, columns[0]?.x ?? 8, y, String(places.get(seat) ?? index + 1), 12, INK_TXT);
      this.label(null, columns[1]?.x ?? 30, y, `${player.name}${player.cpu ? " CPU" : ""}`, 12, INK_TXT);
      this.label(null, columns[2]?.x ?? 155, y, String(player.stars), 12, NAVY_TXT, { bold: true });
      this.label(null, columns[3]?.x ?? 195, y, String(player.coins), 12, INK_TXT);
      this.label(null, columns[4]?.x ?? 245, y, String(player.stats.mg), 12, INK_TXT);
      this.label(null, columns[5]?.x ?? 285, y, String(player.stats.events), 12, INK_TXT);
    });

    const noteY = Math.min(height - 74, tableTop + 34 + ranking.length * 18);
    this.label(
      null,
      8,
      noteY,
      online
        ? `Room ${this.session.roomCode ?? ""} - Match wins: ${cleanText(this.session.bestLabel)}`
        : `Unlocked: level ${this.session.unlocked} - Best: ${cleanText(this.session.bestLabel)} - Campaign wins: ${this.session.campaignWins}`,
      12,
      MUTED_TXT,
      {
        wordWrap: { width: width - 16 },
      },
    );

    const buttonY = height - 42;
    if (online) {
      const onlineW = Math.min(170, (width - 24) / 2);
      this.button("results-rematch", 8, buttonY, onlineW, 30, "Rematch", () => this.restartLevel(), {
        variant: "primary",
        size: 12,
      });
      this.button("results-setup", 12 + onlineW, buttonY, onlineW, 30, "Room", () => this.hooks.onSetup(), {
        size: 12,
      });
      return;
    }
    const buttonW = Math.min(140, (width - 24) / 3);
    this.button("results-next", 8, buttonY, buttonW, 30, passed ? "Next level" : "Replay", () => {
      if (passed) this.nextLevel();
      else this.restartLevel();
    }, { variant: "primary", size: 12 });
    this.button("results-replay", 12 + buttonW, buttonY, buttonW, 30, "Replay", () => this.restartLevel(), { size: 12 });
    this.button("results-setup", 16 + buttonW * 2, buttonY, buttonW, 30, "Setup", () => this.hooks.onSetup(), { size: 12 });
  }
}
