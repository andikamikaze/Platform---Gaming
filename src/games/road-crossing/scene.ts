/*
 * Phaser view for Road Crossing. Rules, the row generator and the race state
 * live in logic.ts/session.ts; this file draws the scrolling road, traffic,
 * logs, trains, runners and effects inside a retro OS 9x window, and turns
 * keyboard, pointer and touch-pad input into session actions.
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
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  CAMPAIGN_LEVELS,
  CELL,
  COLS,
  H,
  VIS,
  W,
  clamp,
  colOf,
  itemX,
  lerp,
  trainState,
  type GrassRow,
  type RailRow,
  type RoadRow,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  type RoadCrossingResult,
  RoadCrossingSession,
} from "./session";

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;

const C = cartridge("road-crossing");

/* OS 9x desktop, silver application chrome and navy title wells. */
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WELL = VGA.black;

/* World palette: green banks, asphalt, river, rail bed and ice. */
const GRASS = VGA.green;
const GRASS_DEEP = MIX.deepGreen;
const GRASS_TUFT = VGA.lime;
const GOAL_LIGHT = VGA.white;
const GOAL_DARK = VGA.black;

const ROAD = MIX.inkMuted;
const ROAD_DEEP = MIX.deepGray;
const ROAD_LINE = VGA.silver;
const ROAD_EDGE = VGA.gray;

const WATER = VGA.navy;
const WATER_DEEP = MIX.deepNavy;
const WATER_WAVE = VGA.blue;
const WATER_FOAM = VGA.cyan;

const RAIL_BED = MIX.inkMuted;
const RAIL_GRAVEL = MIX.deepGray;
const SLEEPER = MIX.brown;
const RAIL_LINE = VGA.silver;

const ICE = MIX.silverLight;
const ICE_TINT = VGA.cyan;
const ICE_SHINE = VGA.white;

const LOG = MIX.brown;
const LOG_LIGHT = MIX.brownLight;
const LOG_DARK = MIX.deepMaroon;

const PAD = VGA.green;
const PAD_LIGHT = VGA.lime;
const PAD_DARK = MIX.deepGreen;

const TRAIN = VGA.red;
const TRAIN_DARK = VGA.maroon;
const TRAIN_WINDOW = VGA.white;
const TRAIN_LIGHT = VGA.yellow;

const WARN = VGA.red;
const HINT = C.reward;

interface CarSkin {
  base: number;
  light: number;
  dark: number;
}

/* Traffic never borrows the runner hues: lime and yellow belong to the frogs. */
const CAR_SKINS = [
  { base: VGA.red, light: VGA.white, dark: VGA.maroon },
  { base: VGA.magenta, light: VGA.white, dark: VGA.purple },
  { base: VGA.cyan, light: VGA.white, dark: VGA.teal },
  { base: VGA.blue, light: VGA.cyan, dark: MIX.deepNavy },
] as const satisfies readonly CarSkin[];

interface FrogSkin {
  body: number;
  shade: number;
  eye: number;
}

const FROG_SKINS = [
  { body: VGA.lime, shade: VGA.green, eye: VGA.white },
  { body: C.rival, shade: VGA.purple, eye: VGA.white },
] as const satisfies readonly FrogSkin[];

/** Chunky 14x11 frog: eye whites, dark pupils and a wide squat body. */
const FROG = [
  "..EE......EE..",
  ".EEEE....EEEE.",
  ".EWEE....EEWE.",
  "..GGGGGGGGGG..",
  ".GGGGGGGGGGGG.",
  "GGGGGGGGGGGGGG",
  "GG.GGGGGGGG.GG",
  "GG..GGGGGG..GG",
  "G...GGGGGG...G",
  "...GG.GG.GG...",
  "..GG..GG..GG..",
] as const;

/** 12x12 stamped tree: beveled canopy over a short trunk. */
const TREE = [
  "....LLLL....",
  "..LLLLLLLL..",
  ".LLHLLLLLLL.",
  "LLLLLLLLLLLL",
  "LLHLLLLLLHLL",
  "LLLLLLLLLLLL",
  ".LLLLLLLLLL.",
  "..LLLLLLLL..",
  "...LLLLLL...",
  "....TTTT....",
  "....TTTT....",
  "...TTTTTT...",
] as const;

/* The board is the screen; the shell around it owns the window chrome. */
const FRAME = 2;
const STATUS_H = 16;
const GAP = 4;
const PANEL_W = 208;
const PANEL_W_MAX = 320;
const PANEL_GAP = 10;
const PANEL_TITLE_H = 16;
const PANEL_ROW_H = 19;

const PAD_MAP: ReadonlyArray<readonly [string, number, number]> = [
  ["up", 1, 0],
  ["down", -1, 0],
  ["left", 0, -1],
  ["right", 0, 1],
];

interface ConsoleMetrics {
  originX: number;
  originY: number;
  scale: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  panelL: Box | null;
  panelR: Box | null;
  status: Box;
  track: Box | null;
}

interface PanelEntry {
  panel: "trek" | "race";
  key: string;
  node: Phaser.GameObjects.Text;
  col: "label" | "value" | "full";
  row: number;
  indent: number;
  section: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Display {
  x: number;
  row: number;
  lift: number;
}

interface HopAnim {
  x0: number;
  r0: number;
  x1: number;
  r1: number;
  t0: number;
  dur: number;
  arc: boolean;
}

export interface RoadCrossingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function rowY(i: number, camY: number, extra = 0): number {
  return (VIS - 1 + extra - (i - camY)) * CELL;
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

const SLOT_NAMES = ["Chick", "Duck"] as const;

export class RoadCrossingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RoadCrossingSceneHooks;
  private readonly session: RoadCrossingSession;

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private chromeG: Phaser.GameObjects.Graphics | null = null;
  private world: Phaser.GameObjects.Container | null = null;
  private rowsG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private itemsG: Phaser.GameObjects.Graphics | null = null;
  private playersG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private dangerG: Phaser.GameObjects.Graphics | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private tags: Array<Phaser.GameObjects.Text | null> = [null, null];
  private raceYou: Phaser.GameObjects.Text | null = null;
  private raceBot: Phaser.GameObjects.Text | null = null;
  private readonly panelEntries: PanelEntry[] = [];
  private readonly panelNodes = new Map<string, Phaser.GameObjects.Text>();

  private metrics: ConsoleMetrics = {
    originX: 0,
    originY: 0,
    scale: 1,
    boardX: 0,
    boardY: 0,
    boardW: 0,
    boardH: 0,
    panelL: null,
    panelR: null,
    status: { x: 0, y: 0, w: 0, h: 0 },
    track: null,
  };
  private statusMaxChars = 20;
  private message = "";
  private messageUntil = 0;
  private lastStatus = "";
  private reducedMotion = false;
  private padVisible = false;
  private hudAccumulator = 0;
  private lastCount = 0;
  /** Extra rows drawn above the logical view so the board fills tall screens. */
  private extraRows = 0;

  private readonly disp: [Display, Display] = [
    { x: 0, row: 0, lift: 0 },
    { x: 0, row: 0, lift: 0 },
  ];
  private readonly hopAnims: [HopAnim | null, HopAnim | null] = [null, null];
  private readonly padNext: Record<string, number> = { up: 0, down: 0, left: 0, right: 0 };

  private swipe: { x: number; y: number } | null = null;

  private lastResult: RoadCrossingResult | null = null;
  private resultPending: RoadCrossingResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: RoadCrossingSceneHooks) {
    super("road-crossing");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RoadCrossingSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "road-crossing-desk", DESK, DESK_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chromeG = this.add.graphics().setDepth(0);
    this.world = this.add.container(0, 0).setDepth(2);
    this.rowsG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.itemsG = this.add.graphics();
    this.playersG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.dangerG = this.add.graphics();
    this.world.add([this.rowsG, this.hintG, this.itemsG, this.playersG, this.fxG, this.dangerG]);

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(32, hex(VGA.yellow), { family: "display", bold: true }),
        backgroundColor: hex(TITLE),
        padding: { left: 8, right: 8, top: 2, bottom: 2 },
      })
      .setOrigin(0.5)
      .setDepth(3);

    this.buildPanels();

    for (const index of [0, 1]) {
      const tag = this.add
        .text(0, 0, "", {
          ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
          backgroundColor: hex(TITLE),
          padding: { x: 3, y: 1 },
        })
        .setOrigin(0.5, 1);
      this.tags[index] = tag;
      this.world.add(tag);
    }

    this.reducedMotion =
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches;

    const player = this.session.player;
    const rival = this.session.rival;
    this.disp[0] = { x: player.x, row: player.row, lift: 0 };
    this.disp[1] = { x: rival.x, row: rival.row, lift: 0 };

    this.padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showIntro();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.cancelResult();
    });
  }

  /* --------------------------------- panels ---------------------------------- */

  /**
   * Side panels are the game's cockpit: trek context on the left, the live
   * race on the right. They are drawn at 1:1 next to the board, never scaled
   * with it, so their text stays crisp at every board scale.
   */
  private buildPanels(): void {
    const title = pixelTextStyle(12, hex(VGA.white), { bold: true });
    const label = pixelTextStyle(12, hex(MIX.inkMuted), { bold: true });
    const value = pixelTextStyle(12, hex(VGA.black), { bold: true });
    const caption = pixelTextStyle(12, hex(TITLE), { bold: true });
    const legend = pixelTextStyle(12, hex(VGA.black));

    this.panelText("trek", "", -1, "full", "TREK", title);
    this.panelText("race", "", -1, "full", "RACE", title);

    const row = (
      panel: "trek" | "race",
      key: string,
      index: number,
      labelText: string,
      valueText: string,
      section = 0,
    ): void => {
      this.panelText(panel, "", index, "label", labelText, label, 0, section);
      this.panelText(panel, key, index, "value", valueText, value, 0, section);
    };

    row("trek", "level", 0, "LEVEL", this.session.chipLabel());
    row("trek", "trek", 1, "TREK", this.session.level.name);
    row("trek", "target", 2, "TARGET", String(this.session.level.target));
    row("trek", "checkpoint", 3, "CHECKPOINT", "–");
    row("trek", "lives", 4, "LIVES", String(this.session.player.lives));
    row("trek", "best", 5, "BEST", this.session.bestLabel());

    this.panelText("trek", "", 0, "full", "KEYS", caption, 0, 1);
    row("trek", "", 1, "MOVE", "WASD / ARW", 1);
    row("trek", "", 2, "HINT", "I", 1);
    row("trek", "", 3, "RESTART", "R", 1);
    row("trek", "", 4, "PAUSE", "P", 1);

    this.panelText("trek", "", 0, "full", "LEGEND", caption, 0, 2);
    const legendItems = ["SAFE", "ROAD", "WATER", "RAIL", "ICE", "GOAL"];
    legendItems.forEach((text, index) => {
      this.panelText("trek", "", index + 1, "full", text, legend, 14, 2);
    });

    row("race", "first", 0, "FIRST", "–");
    row("race", "time", 1, "TIME", "0:00");
    row("race", "lead", 2, "LEAD", "+0");

    this.raceYou = this.add
      .text(0, 0, "YOU", {
        ...pixelTextStyle(12, hex(VGA.black), { bold: true }),
        backgroundColor: hex(VGA.lime),
        padding: { x: 2, y: 1 },
      })
      .setDepth(3);
    this.raceBot = this.add
      .text(0, 0, "BOT", {
        ...pixelTextStyle(12, hex(VGA.black), { bold: true }),
        backgroundColor: hex(VGA.yellow),
        padding: { x: 2, y: 1 },
      })
      .setDepth(3);
  }

  private panelText(
    panel: "trek" | "race",
    key: string,
    row: number,
    col: PanelEntry["col"],
    content: string,
    style: Phaser.Types.GameObjects.Text.TextStyle,
    indent = 0,
    section = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add.text(0, 0, content, style).setDepth(3);
    this.panelEntries.push({ panel, key, node, col, row, indent, section });
    if (key) this.panelNodes.set(`${panel}:${key}`, node);
    return node;
  }

  private panelValue(panel: "trek" | "race", key: string, text: string, max = 24): void {
    this.panelNodes.get(`${panel}:${key}`)?.setText(truncate(text, max));
  }

  update(time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.pollPad();
      this.session.advance(Math.min(100, delta));
    }
    this.consumeMessages(time);
    this.render(time);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.lastResult = null;
    this.session.begin();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.lastResult = null;
    this.session.begin();
    this.updateHud();
  }

  goLevel(delta: number): void {
    if (!this.session.canNavigate(this.session.levelIndex + delta)) return;
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.goTo(this.session.levelIndex + delta);
    this.lastResult = null;
    this.updateHud();
    this.showIntro();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.cheatGoTo(index);
    this.lastResult = null;
    this.updateHud();
    this.showIntro();
  }

  /** Pause menu: wipe progress and start the campaign over. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.lastResult = null;
    this.session.begin();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const on = this.session.toggleHint();
    this.showToast(on ? "Hint path on" : "Hint path off");
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatAction(action: CheatAction): void {
    this.session.cheatAction(action);
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    this.shell.hideDialog("help");
    this.hooks.onCheats();
  }

  /* ---------------------------------- dialogs -------------------------------- */

  private showIntro(): void {
    const session = this.session;
    const level = session.level;
    const lines: HTMLElement[] = [
      h("p", { text: `${session.levelLabel()} \u00b7 ${level.name}` }),
      h("p", {
        text: `You run as the ${SLOT_NAMES[session.run.slotOf(0)] ?? "Chick"} \u00b7 P${session.run.pnumOf(0)}. Reach row ${level.target} before the bot - the camera never stops.`,
      }),
      h("p", {
        text:
          level.checkpoints.length > 0
            ? `Checkpoints at rows ${level.checkpoints.join(", ")} refill one life.`
            : "No checkpoints on this trek.",
      }),
      h("p", { text: `Hop with WASD / arrows, swipe the board, or tap a tile. Best row so far: ${session.bestRow}.` }),
    ];
    if (level.note) lines.push(h("p", { text: level.note }));

    const actions: DialogAction[] = [
      {
        label: "Start level",
        variant: "primary",
        onClick: () => {
          this.session.begin();
          this.updateHud();
        },
      },
    ];
    if (session.canNavigate(session.levelIndex - 1)) {
      actions.push({ label: "Previous level", onClick: () => this.goLevel(-1) });
    }
    actions.push({ label: "How to play", close: false, onClick: () => this.hooks.onHelp() });

    this.shell.showDialog("intro", {
      title: "Road Crossing",
      body: h("div", {}, ...lines),
      actions,
    });
  }

  private closeDialogs(): void {
    for (const name of ["intro", "help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.swipe = null;
  };

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }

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
    // P / Escape are owned by the shared shell (pause overlay).
    if (event.code === "KeyP" || event.code === "Escape") return;
    if (event.code === "KeyR") {
      event.preventDefault();
      if (!this.shell.isDialogOpen()) this.restartLevel();
      return;
    }
    if (event.code === "KeyI") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (event.code === "BracketLeft") {
      event.preventDefault();
      this.goLevel(-1);
      return;
    }
    if (event.code === "BracketRight") {
      event.preventDefault();
      this.goLevel(1);
      return;
    }
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.actStart();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    const moves: Record<string, readonly [number, number]> = {
      ArrowUp: [1, 0],
      ArrowDown: [-1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      KeyW: [1, 0],
      KeyS: [-1, 0],
      KeyA: [0, -1],
      KeyD: [0, 1],
    };
    const move = moves[event.code];
    if (!move) return;
    if (event.code.startsWith("Arrow")) event.preventDefault();
    this.hop(move[0], move[1]);
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (this.shell.isDialogOpen("intro")) {
        this.shell.hideDialog("intro");
        this.session.begin();
        this.updateHud();
        return;
      }
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
      if (this.lastResult?.cleared) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.session.run.phase === "intro") {
      this.session.begin();
      this.updateHud();
      return;
    }
    if (this.session.run.phase === "finished") {
      if (this.lastResult?.cleared) this.nextLevel();
      else this.restartLevel();
    }
  }

  private hop(dr: number, dc: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hop(dr, dc);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.run.phase !== "running") return;
    this.swipe = { x: pointer.x, y: pointer.y };
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.swipe;
    this.swipe = null;
    if (!start) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.run.phase !== "running") return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.abs(dx) >= 24 || Math.abs(dy) >= 24) {
      if (Math.abs(dx) > Math.abs(dy)) this.hop(0, dx > 0 ? 1 : -1);
      else this.hop(dy < 0 ? 1 : -1, 0);
      return;
    }
    // Tap a tile: hop one step toward it.
    const { originX, originY, scale } = this.metrics;
    const bx = (pointer.x - originX) / scale;
    const by = (pointer.y - originY) / scale;
    const renderH = H + this.extraRows * CELL;
    if (bx < 0 || bx > W || by < 0 || by > renderH) return;
    const me = this.session.player;
    const targetCol = clamp(Math.floor(bx / CELL), 0, COLS - 1);
    const targetRow = Math.round(
      this.session.run.camY + VIS - 1 + this.extraRows - by / CELL,
    );
    const dRow = targetRow - me.row;
    const dCol = targetCol - colOf(me);
    if (dRow === 0 && dCol === 0) this.hop(1, 0);
    else if (Math.abs(dRow) >= Math.abs(dCol)) this.hop(Math.sign(dRow), 0);
    else this.hop(0, Math.sign(dCol));
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const [dir] of PAD_MAP) this.shell.consumePress(0, dir);
      this.shell.consumePress(0, "hint");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    const now = this.time.now;
    for (const [dir, dr, dc] of PAD_MAP) {
      if (this.shell.consumePress(0, dir)) {
        this.hop(dr, dc);
        this.padNext[dir] = now + 280;
      } else if (this.shell.isControlDown(0, dir)) {
        if (now >= (this.padNext[dir] ?? 0)) {
          this.hop(dr, dc);
          this.padNext[dir] = now + 170;
        }
      } else {
        this.padNext[dir] = 0;
      }
    }
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = width < 640 || height < 480 ? 4 : 8;
    const padReserve =
      this.padVisible && height < width ? Math.min(90, Math.round(height * 0.18)) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve - STATUS_H - GAP);

    // Whole-pixel scaling: 1x, 2x, ... Above 1x a fraction would stretch some
    // source pixels and skip others. Below 1x (narrow phones) the board must
    // fit the width, so the fraction is unavoidable there.
    const scale = clamp(
      integerScale(Math.min((availableW - FRAME * 2) / W, availableH / H)),
      0.15,
      2.4,
    );

    // Fill the leftover height with real rows above the logical view instead
    // of stretching pixels. The 14-row play window stays at the bottom, where
    // the rules expect it; the extra rows are the road ahead.
    this.extraRows = clamp(Math.floor((availableH / scale - H) / CELL), 0, 8);
    const renderH = H + this.extraRows * CELL;
    const boardW = Math.round(W * scale);
    const boardH = Math.round(renderH * scale);
    const boardBoxW = boardW + FRAME * 2;
    const boardBoxH = boardH + FRAME * 2;
    const withPanels = availableW - boardBoxW - PANEL_GAP * 2 >= PANEL_W * 2;
    const panelW = withPanels
      ? clamp(
          Math.floor((availableW - boardBoxW - PANEL_GAP * 2) / 2),
          PANEL_W,
          PANEL_W_MAX,
        )
      : PANEL_W;
    const consoleW = boardBoxW + (withPanels ? (panelW + PANEL_GAP) * 2 : 0);
    const totalH = boardBoxH + GAP + STATUS_H;
    const x0 = Math.round((width - consoleW) / 2);
    const y0 = Math.round(
      margin + Math.max(0, (height - margin * 2 - padReserve - totalH) / 2),
    );
    const boardX = x0 + (withPanels ? panelW + PANEL_GAP : 0);

    this.metrics = {
      originX: boardX + FRAME,
      originY: y0 + FRAME,
      scale,
      boardX,
      boardY: y0,
      boardW,
      boardH,
      panelL: withPanels ? { x: x0, y: y0, w: panelW, h: totalH } : null,
      panelR: withPanels
        ? { x: x0 + consoleW - panelW, y: y0, w: panelW, h: totalH }
        : null,
      status: { x: boardX, y: y0 + boardBoxH + GAP, w: boardBoxW, h: STATUS_H },
      track: null,
    };

    const m = this.metrics;
    if (m.panelR) {
      const top = m.panelR.y + PANEL_TITLE_H + 6 + 3 * PANEL_ROW_H + 6;
      m.track = {
        x: m.panelR.x + 8,
        y: top,
        w: m.panelR.w - 16,
        h: m.panelR.y + m.panelR.h - 8 - top,
      };
    }

    this.statusMaxChars = Math.max(8, Math.floor((m.status.w - 10) / 7.5));
    this.desk?.setPosition(0, 0).setSize(width, height);
    this.world?.setPosition(m.originX, m.originY).setScale(scale);
    this.statusText?.setPosition(m.status.x + 5, m.status.y + STATUS_H / 2);
    this.countText?.setPosition(m.originX + boardW / 2, m.originY + boardH * 0.42);

    this.placePanelText();
    this.placeRaceMarkers();
    this.drawStatic();
    this.updateStatusLine();
  }

  private placePanelText(): void {
    const m = this.metrics;
    for (const entry of this.panelEntries) {
      const box = entry.panel === "trek" ? m.panelL : m.panelR;
      if (!box) {
        entry.node.setVisible(false);
        continue;
      }
      entry.node.setVisible(true);
      if (entry.row < 0) {
        entry.node.setPosition(box.x + 4, box.y + 2);
        continue;
      }
      const x =
        entry.col === "value" ? box.x + box.w - 8 : box.x + 8 + entry.indent;
      const base =
        entry.section > 0
          ? this.trekSectionTop(box, entry.section)
          : box.y + PANEL_TITLE_H + 6;
      entry.node.setPosition(x, base + entry.row * PANEL_ROW_H);
      if (entry.col === "value") entry.node.setOrigin(1, 0);
    }
  }

  /** Spreads the trek sections down the full-height panel instead of stacking them at the top. */
  private trekSectionTop(box: Box, section: number): number {
    const innerTop = box.y + PANEL_TITLE_H + 6;
    const innerH = Math.max(0, box.h - PANEL_TITLE_H - 14);
    const offsets = [0, 0.45, 0.8];
    return innerTop + Math.round(innerH * (offsets[section] ?? 0));
  }

  private placeRaceMarkers(): void {
    const track = this.metrics.track;
    const you = this.raceYou;
    const bot = this.raceBot;
    if (!track || !you || !bot) {
      you?.setVisible(false);
      bot?.setVisible(false);
      return;
    }
    const target = Math.max(1, this.session.level.target);
    const ratio = (row: number): number => clamp(row / target, 0, 1);
    const yFor = (row: number): number =>
      Math.round(track.y + track.h - 14 - ratio(row) * (track.h - 20));
    you.setVisible(true).setPosition(track.x + 2, yFor(this.session.player.maxRow));
    bot
      .setVisible(true)
      .setOrigin(1, 0)
      .setPosition(track.x + track.w - 2, yFor(this.session.rival.maxRow));
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(time: number): void {
    const run = this.session.run;
    const camY = run.camY;
    const gt = run.gt;
    this.drawRows(camY);
    this.drawHint(camY);
    this.drawItems(camY, gt);
    this.drawPlayers(camY, gt, time);
    this.drawDanger(camY);

    const count = this.countText;
    if (!count) return;
    if (run.phase === "countdown") {
      const value = Math.max(1, Math.ceil((run.cdEnd - gt) / 1000));
      count.setText(String(value)).setVisible(true).setAlpha(1).setColor(hex(VGA.yellow));
      if (value !== this.lastCount) {
        this.lastCount = value;
        count.setScale(this.reducedMotion ? 1 : 1.4);
        if (!this.reducedMotion) {
          this.tweens.add({
            targets: count,
            scale: 1,
            duration: 180,
            ease: (t: number) => Math.floor(t * 3) / 3,
          });
        }
      }
    } else if (run.phase === "running" && gt < run.cdEnd + 700) {
      this.lastCount = 0;
      count
        .setText("GO!")
        .setVisible(true)
        .setAlpha(clamp(1 - (gt - run.cdEnd) / 700, 0, 1))
        .setColor(hex(VGA.lime));
    } else {
      this.lastCount = 0;
      count.setVisible(false);
    }
  }

  private drawRows(camY: number): void {
    const g = this.rowsG;
    if (!g) return;
    g.clear();
    const renderH = H + this.extraRows * CELL;
    const i0 = Math.floor(camY) - 1;
    const i1 = i0 + VIS + this.extraRows + 2;
    for (let i = i0; i <= i1; i += 1) {
      const index = Math.max(0, i);
      const spec = this.session.run.rowAt(index);
      const y = Math.round(rowY(i, camY, this.extraRows));
      if (y > renderH || y + CELL < 0) continue;
      if (spec.type === "grass") this.drawGrass(g, i, y, spec, index);
      else if (spec.type === "road") this.drawRoad(g, y, spec);
      else if (spec.type === "river") this.drawRiver(g, i, y);
      else if (spec.type === "rail") this.drawRail(g, y);
      else this.drawIce(g, i, y);
    }
  }

  private drawGrass(
    g: Phaser.GameObjects.Graphics,
    i: number,
    y: number,
    spec: GrassRow,
    index: number,
  ): void {
    ditherFill(g, 0, y, W, CELL, GRASS_DEEP, GRASS, DITHER.check25, 4);
    pixelRect(g, 0, y, W, 1, GRASS);
    for (let k = 0; k < 7; k += 1) {
      const tx = ((i * 71 + k * 59) % (W - 14)) + 6;
      const ty = y + 6 + ((k * 13 + i * 7) % 28);
      pixelRect(g, tx, ty, 2, 3, GRASS_TUFT);
      pixelRect(g, tx + 3, ty + 2, 2, 2, GRASS_TUFT);
    }
    for (const c of spec.cols ?? []) {
      const cx = c * CELL + 20;
      if ((i + c) % 3 === 0) {
        pixelEllipse(g, cx, y + 25, 11, 7, VGA.gray);
        pixelEllipse(g, cx - 2, y + 22, 6, 3, MIX.silverLight);
        pixelRect(g, cx - 10, y + 31, 20, 2, MIX.deepGray);
      } else {
        stampSprite(
          g,
          TREE,
          { L: VGA.green, H: VGA.lime, T: MIX.brown },
          cx,
          y + 18,
          2,
        );
      }
    }
    if (index === this.session.level.target) {
      for (let c = 0; c < COLS; c += 1) {
        for (let r = 0; r < 2; r += 1) {
          const lit = (c + r) % 2 === 0;
          pixelRect(g, c * CELL, y + 8 + r * 12, CELL, 12, lit ? GOAL_LIGHT : GOAL_DARK);
        }
      }
      pixelRect(g, 0, y + 32, W, 3, TRAIN_LIGHT);
    }
  }

  private drawRoad(g: Phaser.GameObjects.Graphics, y: number, spec: RoadRow): void {
    ditherFill(g, 0, y, W, CELL, ROAD, ROAD_DEEP, DITHER.check25, 4);
    pixelRect(g, 0, y, W, 2, ROAD_EDGE);
    const start = spec.dir === 1 ? 4 : 20;
    for (let x = start; x < W; x += 36) pixelRect(g, x, y + 19, 18, 3, ROAD_LINE);
  }

  private drawRiver(g: Phaser.GameObjects.Graphics, i: number, y: number): void {
    ditherFill(g, 0, y, W, CELL, WATER, WATER_DEEP, DITHER.check25, 4);
    for (let k = 0; k < 8; k += 1) {
      const wx = ((i * 53 + k * 47) % (W - 12)) + 2;
      const wy = y + 5 + (k % 3) * 12;
      pixelLine(g, wx, wy, wx + 8, wy, WATER_WAVE, 2);
      if (k % 2 === 0) pixelLine(g, wx + 10, wy, wx + 15, wy, WATER_FOAM, 2);
    }
  }

  private drawRail(g: Phaser.GameObjects.Graphics, y: number): void {
    ditherFill(g, 0, y, W, CELL, RAIL_BED, RAIL_GRAVEL, DITHER.check25, 4);
    for (let x = 2; x < W; x += 26) pixelRect(g, x, y + 8, 10, 24, SLEEPER);
    pixelRect(g, 0, y + 12, W, 3, RAIL_LINE);
    pixelRect(g, 0, y + 26, W, 3, RAIL_LINE);
    pixelRect(g, 0, y + 15, W, 1, MIX.deepGray);
    pixelRect(g, 0, y + 29, W, 1, MIX.deepGray);
  }

  private drawIce(g: Phaser.GameObjects.Graphics, i: number, y: number): void {
    ditherFill(g, 0, y, W, CELL, ICE, ICE_TINT, DITHER.check25, 4);
    for (let k = 0; k < 4; k += 1) {
      const sx = ((i * 37 + k * 83) % (W - 34)) + 8;
      pixelLine(g, sx, y + 30, sx + 22, y + 10, ICE_SHINE, 2);
    }
    pixelRect(g, 0, y + CELL - 2, W, 2, ICE_TINT);
  }

  private drawHint(camY: number): void {
    const g = this.hintG;
    if (!g) return;
    g.clear();
    if (!this.session.hintOn) return;
    const rows = this.session.run.hintRows(
      Math.max(0, Math.floor(camY)),
      VIS + this.extraRows + 2,
    );
    const renderH = H + this.extraRows * CELL;
    for (const entry of rows) {
      const y = Math.round(rowY(entry.row, camY, this.extraRows));
      if (y < -CELL || y > renderH) continue;
      const x = entry.col * CELL + 4;
      const top = y + 4;
      const size = CELL - 8;
      const arm = 8;
      pixelRect(g, x, top, arm, 2, HINT);
      pixelRect(g, x, top, 2, arm, HINT);
      pixelRect(g, x + size - arm, top, arm, 2, HINT);
      pixelRect(g, x + size - 2, top, 2, arm, HINT);
      pixelRect(g, x, top + size - 2, arm, 2, HINT);
      pixelRect(g, x, top + size - arm, 2, arm, HINT);
      pixelRect(g, x + size - arm, top + size - 2, arm, 2, HINT);
      pixelRect(g, x + size - 2, top + size - arm, 2, arm, HINT);
      pixelRect(g, x + Math.floor(size / 2) - 1, top + Math.floor(size / 2) - 1, 2, 2, HINT);
    }
  }

  private drawItems(camY: number, gt: number): void {
    const g = this.itemsG;
    if (!g) return;
    g.clear();
    const i0 = Math.floor(camY) - 1;
    const i1 = i0 + VIS + this.extraRows + 2;
    const renderH = H + this.extraRows * CELL;
    for (let i = i0; i <= i1; i += 1) {
      const index = Math.max(0, i);
      const spec = this.session.run.rowAt(index);
      const y = Math.round(rowY(i, camY, this.extraRows));
      if (y > renderH + CELL || y + CELL < -CELL) continue;
      if (spec.type === "road") {
        for (let k = 0; k < spec.n; k += 1) {
          const x = itemX(spec, gt, k);
          if (x > W + 40 || x + spec.len < -40) continue;
          const skin = CAR_SKINS[(index + k * 2) % CAR_SKINS.length] ?? CAR_SKINS[0];
          if (spec.sub === "truck") this.drawTruck(g, x, y, spec.len, skin, spec.dir);
          else this.drawCar(g, x, y, spec.len, skin, spec.dir);
        }
      } else if (spec.type === "river") {
        for (const c of spec.pads ?? []) this.drawPad(g, c * CELL + 20, y + 20);
        for (let k = 0; k < spec.n; k += 1) {
          const x = itemX(spec, gt, k);
          if (x > W + 40 || x + spec.len < -40) continue;
          this.drawLog(g, x, y, spec.len);
        }
      } else if (spec.type === "rail") {
        this.drawTrain(g, spec, y, gt);
      }
    }
  }

  /** Boxy sedan: 2px bevel, dark windscreens and four wheels. */
  private drawCar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    len: number,
    skin: CarSkin,
    dir: number,
  ): void {
    const px = Math.round(x);
    const top = y + 9;
    const bodyH = 24;
    pixelRect(g, px + 2, top + bodyH, Math.max(4, len - 4), 3, MIX.deepGray);
    bevelRect(g, px, top, len, bodyH, {
      fill: skin.base,
      light: skin.light,
      dark: skin.dark,
      thickness: 2,
    });
    const winW = Math.max(8, Math.round(len * 0.24));
    pixelRect(g, px + 7, top + 4, winW, 8, MIX.deepNavy);
    pixelRect(g, px + len - 7 - winW, top + 4, winW, 8, MIX.deepNavy);
    pixelRect(g, px + 8, top + 5, Math.max(2, winW - 4), 2, VGA.cyan);
    pixelRect(g, px + 6, top + bodyH - 2, 9, 5, VGA.black);
    pixelRect(g, px + len - 15, top + bodyH - 2, 9, 5, VGA.black);
    pixelRect(g, dir === 1 ? px + len - 4 : px + 1, top + 5, 3, 4, TRAIN_LIGHT);
    pixelRect(g, px + 3, top + bodyH - 5, len - 6, 2, skin.dark);
  }

  /** Cab plus ribbed silver trailer; the cab leads in the travel direction. */
  private drawTruck(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    len: number,
    skin: CarSkin,
    dir: number,
  ): void {
    const px = Math.round(x);
    const top = y + 8;
    const bodyH = 26;
    const cabW = 24;
    const cabX = dir === 1 ? px + len - cabW : px;
    const trailerX = dir === 1 ? px : px + cabW;
    const trailerW = len - cabW;
    pixelRect(g, px + 2, top + bodyH, Math.max(4, len - 4), 3, MIX.deepGray);
    bevelRect(g, trailerX, top + 2, trailerW, bodyH - 4, {
      fill: VGA.silver,
      light: VGA.white,
      dark: VGA.gray,
      thickness: 2,
    });
    for (let ry = top + 7; ry < top + bodyH - 4; ry += 6) {
      pixelRect(g, trailerX + 3, ry, trailerW - 6, 2, VGA.gray);
    }
    bevelRect(g, cabX, top, cabW, bodyH, {
      fill: skin.base,
      light: skin.light,
      dark: skin.dark,
      thickness: 2,
    });
    const windX = dir === 1 ? cabX + cabW - 10 : cabX + 4;
    pixelRect(g, windX, top + 4, 6, 8, MIX.deepNavy);
    pixelRect(g, windX + 1, top + 5, 4, 2, VGA.cyan);
    for (const wx of [px + 6, px + len - 16]) {
      pixelRect(g, wx, top + bodyH - 2, 10, 5, VGA.black);
    }
    pixelRect(g, dir === 1 ? cabX + cabW - 3 : cabX, top + 6, 3, 4, TRAIN_LIGHT);
  }

  private drawPad(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    pixelEllipse(g, cx, cy + 1, 16, 13, PAD_DARK);
    pixelEllipse(g, cx, cy, 14, 11, PAD);
    pixelEllipse(g, cx - 2, cy - 2, 8, 5, PAD_LIGHT);
    fillPolygon(
      g,
      [
        [cx, cy],
        [cx + 16, cy - 5],
        [cx + 16, cy + 5],
      ],
      WATER,
    );
    pixelRect(g, cx + 2, cy - 1, 4, 2, WATER_DEEP);
  }

  private drawLog(g: Phaser.GameObjects.Graphics, x: number, y: number, len: number): void {
    const px = Math.round(x);
    const top = y + 8;
    const bodyH = 24;
    bevelRect(g, px, top, len, bodyH, {
      fill: LOG,
      light: LOG_LIGHT,
      dark: LOG_DARK,
      thickness: 2,
    });
    pixelEllipse(g, px + 2, top + bodyH / 2, 4, 10, LOG_LIGHT);
    pixelEllipse(g, px + len - 2, top + bodyH / 2, 4, 10, LOG_LIGHT);
    pixelEllipse(g, px + 2, top + bodyH / 2, 2, 6, LOG_DARK);
    pixelEllipse(g, px + len - 2, top + bodyH / 2, 2, 6, LOG_DARK);
    pixelLine(g, px + 6, top + 6, px + len - 6, top + 6, LOG_DARK, 1);
    pixelLine(g, px + 6, top + bodyH - 6, px + len - 6, top + bodyH - 6, LOG_DARK, 1);
  }

  private drawTrain(
    g: Phaser.GameObjects.Graphics,
    spec: RailRow,
    y: number,
    gt: number,
  ): void {
    const train = trainState(spec, gt);
    if (train.warn && train.x === null) {
      const on = Math.floor(gt / 180) % 2 === 0;
      if (on) {
        for (const wx of [10, W - 18]) {
          bevelRect(g, wx, y + 4, 8, 8, {
            fill: WARN,
            light: VGA.white,
            dark: VGA.maroon,
            thickness: 1,
          });
        }
      }
      return;
    }
    if (train.x === null) return;
    const tx = Math.round(train.x);
    bevelRect(g, tx, y + 5, spec.len, 30, {
      fill: TRAIN,
      light: VGA.yellow,
      dark: TRAIN_DARK,
      thickness: 2,
    });
    pixelRect(g, tx + 4, y + 9, spec.len - 8, 3, TRAIN_DARK);
    for (let w = 14; w < spec.len - 22; w += 28) {
      pixelRect(g, tx + w, y + 12, 16, 10, TRAIN_WINDOW);
      pixelRect(g, tx + w, y + 12, 16, 2, VGA.cyan);
    }
    pixelRect(g, tx + 4, y + 27, spec.len - 8, 3, TRAIN_DARK);
    pixelRect(g, spec.dir === 1 ? tx + spec.len - 10 : tx + 2, y + 13, 8, 9, TRAIN_LIGHT);
  }

  private drawPlayers(camY: number, gt: number, now: number): void {
    const g = this.playersG;
    if (!g) return;
    g.clear();
    for (let a = 0; a < 2; a += 1) {
      const seat = a === 1 ? 1 : 0;
      const p = this.session.run.playerAt(a);
      this.syncAnim(a, now);
      const d = this.disp[seat];
      const tag = this.tags[seat];
      if (!p.alive) {
        tag?.setVisible(false);
        continue;
      }
      const y = rowY(d.row, camY, this.extraRows) - d.lift;
      const blink =
        !this.reducedMotion && gt < p.invulnUntil && Math.floor(gt / 200) % 2 === 0;
      this.drawFrog(g, d.x, y, this.session.run.slotOf(a), blink);
      if (tag) {
        const waiting = this.session.run.phase === "running" && gt < p.releaseAt;
        tag
          .setText(a === 0 ? "YOU" : waiting ? "WAIT" : "BOT")
          .setPosition(Math.round(d.x), Math.round(y - 4))
          .setVisible(true)
          .setAlpha(blink ? 0.4 : 1);
      }
    }

    const fx = this.fxG;
    if (!fx) return;
    fx.clear();
    for (let a = 0; a < 2; a += 1) {
      const p = this.session.run.playerAt(a);
      if (!p.fx || gt >= p.fx.until) continue;
      const k = (p.fx.until - gt) / 550;
      const color =
        p.fx.kind === "splash"
          ? WATER_FOAM
          : p.fx.kind === "zap"
            ? VGA.red
            : p.fx.kind === "cam"
              ? VGA.gray
              : VGA.yellow;
      const rx = Math.round(16 + (1 - k) * 26);
      pixelEllipseOutline(
        fx,
        Math.round(p.fx.x),
        Math.round(rowY(p.fx.row, camY, this.extraRows) + 20),
        rx,
        Math.round(rx * 0.7),
        color,
        2,
      );
    }
  }

  private drawFrog(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    slot: number,
    dim: boolean,
  ): void {
    const skin = FROG_SKINS[slot] ?? FROG_SKINS[0];
    const outline = { G: VGA.black, E: VGA.black, W: VGA.black };
    stampSprite(g, FROG, outline, x - 2, y + 20, 2);
    stampSprite(g, FROG, outline, x + 2, y + 20, 2);
    stampSprite(g, FROG, outline, x, y + 18, 2);
    stampSprite(g, FROG, outline, x, y + 22, 2);
    stampSprite(
      g,
      FROG,
      dim
        ? { G: skin.shade, E: skin.shade, W: skin.shade }
        : { G: skin.body, E: skin.eye, W: VGA.black },
      x,
      y + 20,
      2,
    );
  }

  private drawDanger(camY: number): void {
    const g = this.dangerG;
    if (!g) return;
    g.clear();
    const me = this.session.player;
    if (!me.alive || this.session.run.phase !== "running") return;
    const lead = me.row - camY;
    if (lead >= 2) return;
    const strength = clamp((2 - lead) / 2, 0, 1);
    const on = this.reducedMotion || Math.floor(this.time.now / 250) % 2 === 0;
    const color = on ? VGA.red : VGA.maroon;
    const bands = 1 + Math.floor(strength * 2);
    const renderH = H + this.extraRows * CELL;
    for (let band = 0; band < bands; band += 1) {
      const top = renderH - 18 * (band + 1);
      const step = band === 0 ? 8 : band === 1 ? 6 : 4;
      for (let yy = top; yy < top + 18; yy += step) {
        pixelRect(g, 0, yy, W, 2, color);
      }
    }
    pixelRect(g, 0, renderH - 4, W, 4, color);
    pixelRect(g, 0, renderH - 24, 4, 20, color);
    pixelRect(g, W - 4, renderH - 24, 4, 20, color);
  }

  private syncAnim(index: number, now: number): void {
    const seat = index === 1 ? 1 : 0;
    const p = this.session.run.playerAt(index);
    const d = this.disp[seat];
    const anim = this.hopAnims[seat];
    if (anim) {
      const t = clamp((now - anim.t0) / anim.dur, 0, 1);
      if (t >= 1) {
        this.hopAnims[seat] = null;
        this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
      } else {
        const e = 1 - (1 - t) * (1 - t);
        this.disp[seat] = {
          x: lerp(anim.x0, anim.x1, e),
          row: lerp(anim.r0, anim.r1, e),
          lift: anim.arc ? Math.round((Math.sin(Math.PI * t) * 6) / 2) * 2 : 0,
        };
      }
      return;
    }
    if (Math.abs(p.x - d.x) > 0.5 || Math.abs(p.row - d.row) > 0.01) {
      if (Math.abs(p.row - d.row) > 2 || Math.abs(p.x - d.x) > W) {
        this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
      } else {
        this.hopAnims[seat] = {
          x0: d.x,
          r0: d.row,
          x1: p.x,
          r1: p.row,
          t0: now,
          dur: 90,
          arc: Math.abs(p.row - d.row) > 0.1,
        };
      }
      return;
    }
    this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
  }

  private consumeMessages(now: number): void {
    for (const message of this.session.run.drainMessages()) this.showToast(message, now);
    if (this.message && now >= this.messageUntil) {
      this.message = "";
      this.updateStatusLine();
    }
  }

  private showToast(message: string, now = this.time.now): void {
    this.message = message;
    this.messageUntil = now + 1900;
    this.updateStatusLine();
  }

  /* --------------------------------- window ---------------------------------- */

  private drawStatic(): void {
    const g = this.chromeG;
    if (!g) return;
    g.clear();
    const m = this.metrics;

    if (m.panelL) this.drawPanel(g, m.panelL);
    if (m.panelR) this.drawPanel(g, m.panelR);
    if (m.panelL) this.drawTrekDetails(g, m.panelL);

    wellRect(g, m.boardX, m.boardY, m.boardW + FRAME * 2, m.boardH + FRAME * 2, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: FRAME,
    });

    if (m.status.w > 0) {
      wellRect(g, m.status.x, m.status.y, m.status.w, m.status.h, WELL, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
    }

    this.drawTrack(g);
  }

  private drawPanel(g: Phaser.GameObjects.Graphics, box: Box): void {
    hardShadow(g, box.x, box.y, box.w, box.h, 2);
    bevelRect(g, box.x, box.y, box.w, box.h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, box.x + 3, box.y + 3, box.w - 6, PANEL_TITLE_H, TITLE);
    pixelRect(g, box.x + 3, box.y + 3 + PANEL_TITLE_H - 1, box.w - 6, 1, TITLE_DEEP);
  }

  /** Divider grooves and the six hazard swatches under the legend labels. */
  private drawTrekDetails(g: Phaser.GameObjects.Graphics, box: Box): void {
    for (const section of [1, 2]) {
      const y = this.trekSectionTop(box, section) - 5;
      pixelRect(g, box.x + 8, y, box.w - 16, 1, VGA.gray);
      pixelRect(g, box.x + 8, y + 1, box.w - 16, 1, VGA.white);
    }
    const swatches = [GRASS, ROAD, WATER, TRAIN, ICE, -1];
    swatches.forEach((color, index) => {
      const y = this.trekSectionTop(box, 2) + (index + 1) * PANEL_ROW_H + 4;
      pixelRect(g, box.x + 8, y, 8, 8, VGA.black);
      if (color < 0) {
        pixelRect(g, box.x + 9, y + 1, 3, 3, VGA.white);
        pixelRect(g, box.x + 12, y + 1, 3, 3, VGA.black);
        pixelRect(g, box.x + 9, y + 4, 3, 3, VGA.black);
        pixelRect(g, box.x + 12, y + 4, 3, 3, VGA.white);
      } else {
        pixelRect(g, box.x + 9, y + 1, 6, 6, color);
      }
    });
  }

  private drawTrack(g: Phaser.GameObjects.Graphics): void {
    const t = this.metrics.track;
    if (!t || t.w <= 4 || t.h <= 8) return;
    wellRect(g, t.x, t.y, t.w, t.h, WELL, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (let cx = 0; cx + 8 <= t.w - 4; cx += 8) {
      pixelRect(g, t.x + 2 + cx, t.y + 2, 4, 4, VGA.white);
      pixelRect(g, t.x + 6 + cx, t.y + 6, 4, 4, VGA.white);
      pixelRect(g, t.x + 2 + cx, t.y + 6, 4, 4, VGA.black);
      pixelRect(g, t.x + 6 + cx, t.y + 2, 4, 4, VGA.black);
    }
    for (let q = 1; q < 4; q += 1) {
      const y = t.y + Math.round(((t.h - 8) * q) / 4) + 4;
      pixelRect(g, t.x + 4, y, t.w - 8, 1, MIX.inkMuted);
    }
    const mid = t.x + Math.floor(t.w / 2);
    for (let y = t.y + 16; y < t.y + t.h - 6; y += 6) {
      pixelRect(g, mid, y, 1, 3, MIX.deepGray);
    }
    pixelRect(g, t.x + 4, t.y + t.h - 6, t.w - 8, 2, VGA.gray);
  }

  private updateStatusLine(): void {
    const message = this.message && this.time.now < this.messageUntil ? this.message : "";
    const text = message || this.session.statusText(this.shell.isPaused());
    const signature = `${message ? "m" : "s"}:${text}`;
    if (signature === this.lastStatus) return;
    this.lastStatus = signature;
    this.statusText
      ?.setText(truncate(text, this.statusMaxChars))
      .setColor(hex(message ? VGA.yellow : MIX.silverLight));
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.chipLabel());
    this.shell.setChip("status", session.statusText(this.shell.isPaused()));
    this.shell.setChip("time", session.timeText());
    this.shell.setChip("target", String(session.level.target));
    this.shell.setChip("score", String(session.player.maxRow));
    this.shell.setChip("lives", String(session.player.lives));
    this.shell.setChip("rival", String(session.rival.maxRow));
    this.shell.setChip("best", session.bestLabel());
    this.shell.setChip("first", session.run.nameOf(session.run.firstMover));

    this.panelValue("trek", "level", session.chipLabel(), 8);
    this.panelValue("trek", "trek", session.level.name, 24);
    this.panelValue("trek", "target", String(session.level.target), 4);
    this.panelValue(
      "trek",
      "checkpoint",
      session.level.checkpoints.length > 0 ? session.level.checkpoints.join("\u00b7") : "NONE",
      12,
    );
    this.panelValue("trek", "lives", String(session.player.lives), 3);
    this.panelValue("trek", "best", session.bestLabel(), 6);
    this.panelValue("race", "first", session.run.nameOf(session.run.firstMover).toUpperCase(), 5);
    this.panelValue("race", "time", session.timeText(), 5);
    const lead = session.player.maxRow - session.rival.maxRow;
    this.panelValue("race", "lead", lead > 0 ? `+${lead}` : String(lead), 4);

    this.placeRaceMarkers();
    this.updateStatusLine();
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: RoadCrossingResult): void {
    this.lastResult = result;
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.resultTimer = this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultTimer = null;
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: RoadCrossingResult): void {
    const title = result.won
      ? result.cleared
        ? "Level clear!"
        : "You win!"
      : result.winner === null
        ? "Draw"
        : "Bot wins";
    const lines: string[] = [
      `${result.endless ? `Endless ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`} \u00b7 ${result.reason}`,
      `You ${result.maxRow}/${result.target} rows \u00b7 bot ${result.rivalRow}/${result.target} \u00b7 ${result.lives} lives left \u00b7 ${Math.floor(result.timeMs / 1000)}s`,
    ];
    if (result.cheated) lines.push("Cheat run: best row and campaign progress were not saved.");
    else if (result.cleared) lines.push("New best row saved.");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
    this.resultScheduled = false;
    this.resultPending = null;
  }
}
