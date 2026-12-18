/*
 * Phaser view for Police Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the precinct office (case board, district
 * map, cell block, roster, dispatch log, city status and action bar) and
 * turns pointer, keyboard and touch-pad input into session actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x precinct office on a dithered
 * teal desktop. Panels are raised silver with navy title bars, counters sit in
 * sunken wells, the district map and the cell block are stamped over sunken
 * fields, and the action bar is a row of beveled buttons. Colours are VGA/MIX
 * steps from the cartridge; no alpha, no gradients, no rounded chrome.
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
  integerScale,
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
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  BASE_PROCESS_INCOME,
  MAX_PREDEFINED,
  actionCost,
  netWorth,
  type ActionType,
  type PoliceResult,
} from "./logic";
import { PoliceSession } from "./session";

/* Fixed world space: the office is authored once and fitted to the stage. */
const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: navy field, white surface, cyan accent. */
const C = cartridge("police-empire-tycoon");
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

/* OS 9x chrome for the precinct office. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CAUTION = VGA.yellow;
const CAUTION_DEEP = MIX.deepOlive;

/* Cached dither tiles: desktop, cell floor and district map bake once. */
const TEX_DESK = "police-empire-desk";
const TEX_FLOOR = "police-empire-floor";
const TEX_MAP = "police-empire-map";

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/* Office layout in world space: three top panels, two middle, two bottom. */
const PANEL_CASE: Rect = { x: 8, y: 8, w: 308, h: 150 };
const PANEL_MAP: Rect = { x: 324, y: 8, w: 320, h: 150 };
const PANEL_LEDGER: Rect = { x: 652, y: 8, w: 300, h: 150 };
const PANEL_BLOCK: Rect = { x: 8, y: 166, w: 628, h: 230 };
const PANEL_ROSTER: Rect = { x: 644, y: 166, w: 308, h: 230 };
const PANEL_LOG: Rect = { x: 8, y: 404, w: 500, h: 70 };
const PANEL_STATUS: Rect = { x: 516, y: 404, w: 436, h: 70 };
const BUTTON_ROW: Rect = { x: 8, y: 482, w: 944, h: 50 };

const ACTIONS: readonly ActionType[] = ["hire", "build", "patrol", "upgrade"];
const ACTION_LABELS: Record<ActionType, string> = {
  hire: "Rekrut Petugas",
  build: "Bangun Sel",
  patrol: "Patroli",
  upgrade: "Upgrade",
};
const ACTION_SHORT: Record<ActionType, string> = {
  hire: "REKRUT",
  build: "BANGUN SEL",
  patrol: "PATROLI",
  upgrade: "UPGRADE",
};
const ACTION_KEYS: Record<ActionType, string> = { hire: "1", build: "2", patrol: "3", upgrade: "4" };
const PAD_CONTROLS: readonly ActionType[] = ["hire", "build", "patrol", "upgrade"];

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  /* Officer cap: crown, wide brim, badge. */
  cap: [
    "...#...",
    "..###..",
    ".#####.",
    "#######",
    "..###..",
    "..###..",
    "..#.#..",
  ],
  /* Barred cell window: frame, pane, four bars. */
  window: [
    "###########",
    "#.........#",
    "#.#.#.#.#.#",
    "#.#.#.#.#.#",
    "#.#.#.#.#.#",
    "#.#.#.#.#.#",
    "#.#.#.#.#.#",
    "#.........#",
    "###########",
  ],
  /* Cruiser side view: light bar, body, wheels. */
  cruiser: [
    "...r.r...",
    "..#####..",
    ".#.....#.",
    "#.......#",
    "#.......#",
    "#########",
    ".o.....o.",
  ],
  /* Precinct shield with a star. */
  shield: [
    "#########",
    "#.......#",
    "#...#...#",
    "#..###..#",
    "#.#####.#",
    "#..###..#",
    "#...#...#",
    "#.......#",
    ".#.....#.",
    "..#...#..",
    "...#.#...",
    "....#....",
  ],
  /* Detainee silhouette. */
  prisoner: [
    "..###..",
    "..###..",
    "...#...",
    ".#####.",
    "#..#..#",
    "...#...",
    "..#.#..",
    ".#...#.",
  ],
  /* Upgrade: upward chevron over a base. */
  upgrade: [
    "...#...",
    "..###..",
    ".#####.",
    "#######",
    "..###..",
    "..###..",
    "#######",
  ],
  /* Evidence pin. */
  pin: [
    ".###.",
    "#####",
    "#####",
    ".###.",
    "..#..",
  ],
} as const;

const ACTION_ICONS: Record<ActionType, keyof typeof ICONS> = {
  hire: "cap",
  build: "window",
  patrol: "cruiser",
  upgrade: "upgrade",
};

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export interface PoliceSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PoliceEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PoliceSceneHooks;
  private readonly session: PoliceSession;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private root: Phaser.GameObjects.Container | null = null;
  private tickTimer: Phaser.Time.TimerEvent | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: PoliceSceneHooks) {
    super("police-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PoliceSession({
      onHud: () => {
        if (this.ready) this.updateHud();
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
    this.bindKeyboard();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.tickTimer?.remove(false);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.startClock();
    this.onResize();
    this.updateHud();
  }

  update(): void {
    for (const action of PAD_CONTROLS) {
      if (this.shell.consumePress(0, action)) this.doAction(action);
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatStart(Math.max(1, Math.floor(index)));
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${MAX_PREDEFINED} campaign, ${MAX_PREDEFINED + 1}+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(id: Parameters<PoliceSession["cheat"]>[0]): void {
    this.session.cheat(id);
    this.renderAll();
    this.updateHud();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-ONE", () => this.doAction("hire"));
    keyboard.on("keydown-TWO", () => this.doAction("build"));
    keyboard.on("keydown-THREE", () => this.doAction("patrol"));
    keyboard.on("keydown-FOUR", () => this.doAction("upgrade"));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.primaryAction();
    });
    keyboard.addCapture("ONE,TWO,THREE,FOUR,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    if (state.phase === "over") {
      if (state.result?.win && !state.cheated) this.nextLevel();
      else this.restartLevel();
    }
  }

  private doAction(action: ActionType): void {
    if (this.keysBlocked()) return;
    if (this.session.state.phase !== "play") return;
    const ok = this.session.action(action);
    if (!ok) {
      const cost = actionCost(this.session.state, action);
      this.toast(`Butuh $${cost} untuk ${ACTION_LABELS[action]}.`);
    }
    this.renderAll();
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastMessage = "";
      this.renderAll();
    });
  }

  private onResize(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    const fit = integerScale(Math.min(width / VIEW_W, height / VIEW_H));
    this.root
      ?.setScale(fit)
      .setPosition(Math.round((width - VIEW_W * fit) / 2), Math.round((height - VIEW_H * fit) / 2));
    this.renderAll();
  }

  private startClock(): void {
    this.tickTimer?.remove(false);
    this.tickTimer = this.time.addEvent({
      delay: 1000,
      loop: true,
      callback: () => {
        if (this.keysBlocked()) return;
        this.session.tick();
        this.renderAll();
      },
    });
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: PoliceResult): void {
    const state = this.session.state;
    const cheatWin = result.reason === "cheat";
    const title = result.win
      ? cheatWin
        ? "Level selesai (cheat)"
        : "Level selesai!"
      : result.reason === "reputation"
        ? "Reputasi hancur"
        : "Waktu habis";
    const reason = result.win
      ? cheatWin
        ? "Target tercapai lewat cheat."
        : `Target $${state.def.targetMoney} tercapai dalam ${state.tick} detik.`
      : result.reason === "reputation"
        ? "Reputasi mencapai 0. Patroli lebih sering dan bangun kantor untuk menaikkan reputasi."
        : `Kamu mengumpulkan nilai $${result.value} dari target $${state.def.targetMoney}. Coba bangun kapasitas lebih awal.`;
    const body =
      `${reason}\n` +
      `${this.session.label} - ${state.levelName} - sisa ${Math.max(0, state.def.timeLimitSec - state.tick)}s - nilai $${result.value}`;

    const actions: Array<{ label: string; variant?: "primary"; onClick: () => void }> = [
      { label: "Ulangi Level", onClick: () => this.restartLevel() },
    ];
    if (result.win && !state.cheated) {
      actions.push({
        label: state.level >= MAX_PREDEFINED ? "Next endless" : "Level Berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const def = state.def;
    const days = Math.max(1, Math.ceil(def.timeLimitSec / 10));
    this.shell.setChip("level", `${state.level}${this.session.endless ? "+" : `/${MAX_PREDEFINED}`}`);
    this.shell.setChip("value", `$${netWorth(state)}`);
    this.shell.setChip("target", `$${def.targetMoney}`);
    this.shell.setChip("day", `Hari ${Math.min(state.day, days)}/${days}`);
    this.shell.setChip("best", `Lv ${this.session.unlocked}`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("officers", `${state.officers} Orang`);
    this.shell.setChip("cells", `${state.cells} Unit`);
    this.shell.setChip("prisoners", `${state.prisoners} / ${state.cells}`);
    this.shell.setChip("reputation", `${state.reputation}%`);
    this.shell.setChip("crime", `${state.crimeRate}%`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    this.drawCaseBoard();
    this.drawDistrictMap();
    this.drawLedger();
    this.drawCellBlock();
    this.drawRoster();
    this.drawLog();
    this.drawStatus();
    this.drawActions();
    this.drawToast();
  }

  /** Raised silver window with a navy title bar, like the OS chrome. */
  private panel(g: Phaser.GameObjects.Graphics, rect: Rect, title: string): void {
    hardShadow(g, rect.x, rect.y, rect.w, rect.h, 3, INK);
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, rect.x + 2, rect.y + 2, rect.w - 4, 18, TITLE);
    pixelRect(g, rect.x + 2, rect.y + 20, rect.w - 4, 1, TITLE_DEEP);
    this.label(rect.x + 8, rect.y + 3, title, 12, TEXT, 0, 0, true);
  }

  /* ------------------------------- case board -------------------------------- */

  private drawCaseBoard(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_CASE;
    const level = `${this.session.levelIndex}${this.session.endless ? "+" : `/${MAX_PREDEFINED}`}`;
    this.panel(g, rect, `PAPAN KASUS · LEVEL ${level}`);

    this.label(rect.x + 8, rect.y + 24, ellipsize(state.levelName, 30), 16, INK, 0, 0, true);

    const days = Math.max(1, Math.ceil(state.def.timeLimitSec / 10));
    const remaining = Math.max(0, state.def.timeLimitSec - state.tick);
    const best = this.session.bestTick;
    const cards: ReadonlyArray<readonly [string, string, number]> = [
      ["TARGET", `$${state.def.targetMoney}`, INK],
      ["SISA WAKTU", `${remaining}s`, remaining <= 10 ? VGA.maroon : INK],
      ["REKOR", best === null ? "-" : `${best}s`, INK],
      ["HARI", `${Math.min(state.day, days)}/${days}`, INK],
    ];
    const gap = 8;
    const cardW = (rect.w - 16 - gap) / 2;
    const cardH = 44;
    cards.forEach(([name, value, color], index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const x = rect.x + 8 + col * (cardW + gap);
      const y = rect.y + 44 + row * (cardH + gap);
      wellRect(g, x, y, cardW, cardH, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      const pinX = x + cardW / 2;
      pixelRect(g, pinX - 3, y + 3, 6, 4, RIVAL);
      pixelRect(g, pinX - 1, y + 7, 2, 2, MIX.deepMaroon);
      this.label(x + 6, y + 10, name, 12, MUTED);
      this.label(x + 6, y + 24, value, 14, color, 0, 0, true);
    });
  }

  /* ------------------------------ district map ------------------------------- */

  private drawDistrictMap(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_MAP;
    this.panel(g, rect, "PETA DISTRIK");

    const frame: Rect = { x: rect.x + 8, y: rect.y + 24, w: rect.w - 16, h: rect.h - 32 };
    bevelRect(g, frame.x, frame.y, frame.w, frame.h, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
    const mapKey = patternTexture(this, TEX_MAP, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.root?.add(
      this.add.tileSprite(frame.x + 2, frame.y + 2, frame.w - 4, frame.h - 4, mapKey).setOrigin(0, 0),
    );
    const fg = this.add.graphics();
    this.root?.add(fg);

    const inner: Rect = { x: frame.x + 2, y: frame.y + 2, w: frame.w - 4, h: frame.h - 4 };

    /* City blocks between the street grid. */
    for (let bx = inner.x + 4; bx + 28 <= inner.x + inner.w; bx += 36) {
      for (let by = inner.y + 4; by + 22 <= inner.y + inner.h; by += 30) {
        pixelRect(fg, bx, by, 28, 22, FIELD_DEEP);
      }
    }
    for (let gx = inner.x + 32; gx < inner.x + inner.w; gx += 36) {
      pixelLine(fg, gx, inner.y, gx, inner.y + inner.h, MIX.inkMuted, 1);
    }
    for (let gy = inner.y + 26; gy < inner.y + inner.h; gy += 30) {
      pixelLine(fg, inner.x, gy, inner.x + inner.w, gy, MIX.inkMuted, 1);
    }
    const avenueY = inner.y + Math.round(inner.h / 2);
    pixelLine(fg, inner.x, avenueY, inner.x + inner.w, avenueY, PROP, 2);

    /* Crime heat: stepped dither wedges, one per 20% of the crime rate. */
    const hot = Math.round(clamp(state.crimeRate / 20, 0, 5));
    const spots: ReadonlyArray<readonly [number, number]> = [
      [inner.x + 40, inner.y + 34],
      [inner.x + 148, inner.y + 66],
      [inner.x + 76, inner.y + 96],
      [inner.x + 220, inner.y + 34],
      [inner.x + 250, inner.y + 96],
    ];
    for (let index = 0; index < hot; index += 1) {
      const spot = spots[index];
      if (!spot) continue;
      ditherPolygon(
        fg,
        [
          [spot[0], spot[1]],
          [spot[0] + 26, spot[1] + 10],
          [spot[0], spot[1] + 20],
        ],
        VGA.red,
        { rowStep: 2, period: 4, duty: 2 },
      );
    }

    /* Precinct station: jurisdiction ring, shield stamp and alarm lamp. */
    const cx = inner.x + Math.round(inner.w / 2);
    const cy = inner.y + Math.round(inner.h / 2) + 2;
    pixelEllipseOutline(fg, cx, cy, 16, 16, ACCENT, 1);
    stampSprite(fg, ICONS.shield, { "#": ACCENT }, cx, cy, 2);
    pixelEllipse(fg, cx, cy - 22, 3, 3, RIVAL);
    pixelEllipseOutline(fg, cx, cy - 22, 6, 6, VGA.maroon, 1);

    /* Cruisers stamped along the streets, one per officer (max six). */
    const cruiserSpots: ReadonlyArray<readonly [number, number]> = [
      [24, 22],
      [inner.w - 24, 22],
      [24, inner.h - 18],
      [inner.w - 24, inner.h - 18],
      [Math.round(inner.w / 2) - 62, 16],
      [Math.round(inner.w / 2) + 62, inner.h - 16],
    ];
    const cruisers = Math.min(state.officers, cruiserSpots.length);
    for (let index = 0; index < cruisers; index += 1) {
      const spot = cruiserSpots[index];
      if (!spot) continue;
      stampSprite(
        fg,
        ICONS.cruiser,
        { "#": PAPER, r: RIVAL, o: INK },
        inner.x + spot[0],
        inner.y + spot[1],
        1,
      );
    }

    /* North marker and station label. */
    fillPolygon(
      fg,
      [
        [inner.x + inner.w - 18, inner.y + 12],
        [inner.x + inner.w - 12, inner.y + 2],
        [inner.x + inner.w - 6, inner.y + 12],
      ],
      PAPER,
    );
    this.label(inner.x + inner.w - 12, inner.y + 13, "N", 12, PAPER, 0.5, 0, true);
    this.label(cx, cy + 20, "MARKAS", 12, TEXT, 0.5, 0, true);
  }

  /* ---------------------------------- ledger --------------------------------- */

  private drawLedger(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_LEDGER;
    this.panel(g, rect, "BUKU KASUS");

    const days = Math.max(1, Math.ceil(state.def.timeLimitSec / 10));
    const rows: ReadonlyArray<readonly [string, string]> = [
      ["UANG", `$${state.money}`],
      ["NILAI", `$${netWorth(state)}`],
      ["TARGET", `$${state.def.targetMoney}`],
      ["HARI", `${Math.min(state.day, days)}/${days}`],
      ["PROGRES", `Lv ${this.session.unlocked}`],
    ];
    rows.forEach(([name, value], index) => {
      const rowY = rect.y + 26 + index * 24;
      this.label(rect.x + 8, rowY + 4, name, 12, MUTED);
      wellRect(g, rect.x + 80, rowY, rect.w - 88, 20, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(rect.x + rect.w - 14, rowY + 4, value, 12, INK, 1, 0, true);
    });
  }

  /* -------------------------------- cell block ------------------------------- */

  private drawCellBlock(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_BLOCK;
    this.panel(g, rect, "BLOK SEL · TAHANAN");
    this.label(rect.x + rect.w - 8, rect.y + 3, `${state.prisoners}/${state.cells}`, 12, TEXT, 1, 0, true);

    const frame: Rect = { x: rect.x + 8, y: rect.y + 24, w: rect.w - 16, h: rect.h - 32 };
    bevelRect(g, frame.x, frame.y, frame.w, frame.h, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
    const floorKey = patternTexture(this, TEX_FLOOR, FIELD, FIELD_DEEP, DITHER.check25, 4);
    this.root?.add(
      this.add
        .tileSprite(frame.x + 2, frame.y + 2, frame.w - 4, frame.h - 4, floorKey)
        .setOrigin(0, 0),
    );
    const fg = this.add.graphics();
    this.root?.add(fg);

    const area: Rect = { x: frame.x + 4, y: frame.y + 4, w: frame.w - 8, h: frame.h - 8 };
    const footerH = 22;
    const gridH = area.h - footerH;
    const cols = 12;
    const gap = 4;
    const minSize = 8;
    const maxRows = Math.max(1, Math.floor((gridH - gap) / (minSize + gap)));
    const drawCount = Math.min(state.cells, cols * maxRows);
    const rows = Math.max(1, Math.ceil(drawCount / cols));
    const size = clamp(
      Math.min((area.w - gap * (cols + 1)) / cols, (gridH - gap * (rows + 1)) / rows),
      minSize,
      44,
    );
    for (let index = 0; index < drawCount; index += 1) {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = area.x + gap + col * (size + gap);
      const y = area.y + gap + row * (size + gap);
      this.drawCell(fg, x, y, size, index < state.prisoners);
    }

    /* Daily processing strip: the day cycle drains toward the next payout. */
    const footerY = area.y + area.h - 20;
    wellRect(fg, area.x, footerY, area.w, 18, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const cycle = state.tick % 10;
    this.segmentedBar(fg, area.x + 3, footerY + 5, 100, 8, cycle / 10, ACCENT, FIELD);
    this.label(area.x + 112, footerY + 3, `PROSES BERIKUTNYA ${10 - cycle}s`, 12, TEXT);
    const process = Math.max(1, Math.floor(state.officers / 2));
    this.label(area.x + area.w - 6, footerY + 3, `${process}/HARI`, 12, TEXT, 1, 0, true);
  }

  /** One cell slot: dark floor, occupant stamped behind the bars, beveled frame. */
  private drawCell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    size: number,
    occupied: boolean,
  ): void {
    pixelRect(g, x, y, size, size, FIELD_DEEP);
    if (occupied) {
      stampSprite(g, ICONS.prisoner, { "#": VGA.yellow }, x + size / 2, y + size / 2 + 1, size >= 26 ? 2 : 1);
    }
    if (size >= 16) {
      for (let bar = 1; bar <= 3; bar += 1) {
        const barX = x + Math.round((size * bar) / 4);
        pixelLine(g, barX, y + 2, barX, y + size - 3, PROP, 1);
      }
      pixelRect(g, x + 2, y + 2, size - 4, 1, PROP);
    }
    bevelRect(g, x, y, size, size, { light: PROP, dark: INK, thickness: 1 });
  }

  /* ---------------------------------- roster --------------------------------- */

  private drawRoster(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_ROSTER;
    this.panel(g, rect, "PETUGAS & LOGISTIK");

    this.label(rect.x + 8, rect.y + 24, `PETUGAS (${state.officers})`, 12, MUTED);
    const capCols = 12;
    const capRows = 3;
    for (let index = 0; index < Math.min(state.officers, capCols * capRows); index += 1) {
      const col = index % capCols;
      const row = Math.floor(index / capCols);
      stampSprite(g, ICONS.cap, { "#": TITLE }, rect.x + 16 + col * 24, rect.y + 46 + row * 18, 2);
    }

    const process = Math.max(1, Math.floor(state.officers / 2));
    const income = Math.round(process * BASE_PROCESS_INCOME * state.def.modifiers.incomeMul);
    const occupancy = state.cells > 0 ? state.prisoners / state.cells : 0;
    const holdingY = rect.y + 104;
    this.label(rect.x + 8, holdingY + 4, "TAHANAN", 12, MUTED);
    wellRect(g, rect.x + 92, holdingY, rect.w - 100, 20, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, rect.x + 96, holdingY + 6, 128, 8, occupancy, ACCENT, FIELD);
    this.label(rect.x + rect.w - 12, holdingY + 4, `${state.prisoners}/${state.cells}`, 12, PAPER, 1, 0, true);

    const rows: ReadonlyArray<readonly [string, string]> = [
      ["PROSES", `${process}/hari`],
      ["PEMASUKAN", `+$${income}/hari`],
      ["BIAYA", `x${state.def.modifiers.costMul.toFixed(2)}`],
    ];
    rows.forEach(([name, value], index) => {
      const rowY = rect.y + 134 + index * 30;
      this.label(rect.x + 8, rowY + 4, name, 12, MUTED);
      wellRect(g, rect.x + 92, rowY, rect.w - 100, 20, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(rect.x + rect.w - 12, rowY + 4, value, 12, INK, 1, 0, true);
    });
  }

  /* ----------------------------------- log ----------------------------------- */

  private drawLog(): void {
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_LOG;
    this.panel(g, rect, "LOG DISPATCH");
    const lines = this.session.state.messages.slice(0, 3);
    lines.forEach((message, index) => {
      this.label(
        rect.x + 8,
        rect.y + 23 + index * 14,
        `> ${ellipsize(message, 62)}`,
        12,
        index === 0 ? INK : MUTED,
      );
    });
  }

  /* --------------------------------- status ---------------------------------- */

  private drawStatus(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const rect = PANEL_STATUS;
    this.panel(g, rect, "STATUS KOTA");
    const x = rect.x + 8;
    const w = rect.w - 16;
    const value = netWorth(state);
    const pct = clamp(value / Math.max(1, state.def.targetMoney), 0, 1);
    this.meterRow(g, x, rect.y + 23, w, "NILAI", pct, pct >= 1 ? REWARD : ACCENT, `$${value}/$${state.def.targetMoney}`);
    this.meterRow(
      g,
      x,
      rect.y + 39,
      w,
      "REPUTASI",
      state.reputation / 100,
      state.reputation < 25 ? DANGER : REWARD,
      `${state.reputation}%`,
    );
    this.meterRow(
      g,
      x,
      rect.y + 55,
      w,
      "KEJAHATAN",
      state.crimeRate / 100,
      state.crimeRate > 70 ? DANGER : VGA.maroon,
      `${state.crimeRate}%`,
    );
  }

  /** Label, segmented meter in a sunken well, and the readable value. */
  private meterRow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    name: string,
    ratio: number,
    color: number,
    value: string,
  ): void {
    this.label(x, y - 2, name, 12, MUTED);
    const barX = x + 74;
    const barW = w - 74 - 64;
    wellRect(g, barX, y, barW, 12, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, barX + 2, y + 2, barW - 4, 8, ratio, color);
    this.label(x + w, y - 2, value, 12, INK, 1, 0, true);
  }

  /** Blocky meter: discrete segments on a 2px grid, never a smooth gradient. */
  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    ratio: number,
    color: number,
    empty = SURFACE_DEEP,
  ): void {
    const seg = 6;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(ratio, 0, 1) * count);
    for (let index = 0; index < count; index += 1) {
      pixelRect(g, x + index * (seg + gap), y, seg, h, index < filled ? color : empty);
    }
  }

  /* --------------------------------- actions --------------------------------- */

  private drawActions(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const gap = 8;
    const width = (BUTTON_ROW.w - gap * (ACTIONS.length - 1)) / ACTIONS.length;
    ACTIONS.forEach((action, index) => {
      const x = BUTTON_ROW.x + index * (width + gap);
      const y = BUTTON_ROW.y;
      const height = BUTTON_ROW.h;
      const cost = actionCost(state, action);
      const enabled = state.phase === "play" && state.money >= cost;

      hardShadow(g, x, y, width, height, 2, INK);
      bevelRect(g, x, y, width, height, {
        fill: SURFACE,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      if (!enabled) {
        ditherFill(g, x + 2, y + 2, width - 4, height - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
      }

      stampSprite(
        g,
        ICONS[ACTION_ICONS[action]],
        { "#": enabled ? TITLE : MUTED },
        x + 20,
        y + height / 2,
        2,
      );
      this.label(x + 38, y + 7, ACTION_SHORT[action], 14, enabled ? INK : MUTED, 0, 0, true);
      this.label(x + 38, y + 26, `$${cost}`, 12, enabled ? TITLE : MUTED);
      wellRect(g, x + width - 30, y + 8, 22, 18, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + width - 19, y + 11, ACTION_KEYS[action], 12, INK, 0.5, 0, true);

      if (enabled) {
        const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.doAction(action));
        this.root?.add(zone);
      }
    });
  }

  /* ---------------------------------- toast ---------------------------------- */

  private drawToast(): void {
    if (!this.toastMessage) return;
    const g = this.add.graphics();
    this.root?.add(g);
    const width = Math.min(440, VIEW_W - 32);
    const height = 26;
    const x = (VIEW_W - width) / 2;
    const y = 362;
    hardShadow(g, x, y, width, height, 2, INK);
    bevelRect(g, x, y, width, height, {
      fill: CAUTION,
      light: PAPER,
      dark: CAUTION_DEEP,
      thickness: 2,
    });
    pixelRect(g, x + 8, y + 9, 8, 8, VGA.maroon);
    this.label(x + width / 2 + 4, y + 6, this.toastMessage, 12, INK, 0.5, 0, true);
  }

  /* --------------------------------- helpers --------------------------------- */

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
