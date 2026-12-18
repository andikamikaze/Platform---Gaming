/*
 * Phaser view for Public Empire Tycoon. Rules live in logic.ts and campaign
 * state in session.ts; this file draws the city-services board, the ledger
 * panels and the action buttons, and turns pointer, keyboard and pad input into
 * actions. HUD, pause and dialogs come from the shared GameShell.
 *
 * Visuals follow the shared pixel kit: a city hall office on a dithered teal
 * desktop. The transit map is a paper plan with service counters and stamped
 * buses, the ledger panels are raised silver with numbers in sunken wells, the
 * satisfaction panel carries the public-trust meter, and the permit docket
 * tracks the level. Colours are VGA/MIX steps from the cartridge; no alpha,
 * no gradients, no rounded chrome.
 */
import Phaser from "phaser";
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
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  dispatchCostOf,
  formatMoney,
  formatTime,
  routeDemand,
  upgradeCostOf,
  type SimBus,
  type SimState,
  type SimStop,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { PublicEmpireSession, type CheatKind, type PublicEmpireResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: navy field, white surface, yellow accent. */
const C = cartridge("public-empire-tycoon");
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

/* OS 9x chrome for the city hall office. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const DESK = VGA.teal;
const DESK_DEEP = MIX.deepTeal;

/* Cached dither tiles: the desktop and the paper map are baked once. */
const TEX_DESK = "public-empire-desk";
const TEX_PAPER = "public-empire-paper";

/* Office geometry, in world space. */
const LEDGER = { x: 8, y: 8, w: 306, h: 96 } as const;
const SATISFACTION = { x: 322, y: 8, w: 226, h: 96 } as const;
const DOCKET = { x: 556, y: 8, w: 396, h: 96 } as const;
const MAP_WIN = { x: 8, y: 108, w: 944, h: 344 } as const;
const MAP_VIEW = { x: 14, y: 126, w: 932, h: 320 } as const;
const BUTTON_TOP = 466;
const BUTTON_HEIGHT = 58;
const BUTTON_MARGIN = 12;
const BUTTON_GAP = 8;
const BUTTON_COUNT = 4;

const ROUTE_ACTIONS = [
  { control: "route1", routeId: 1, title: "RED ROUTE" },
  { control: "route2", routeId: 2, title: "BLUE ROUTE" },
  { control: "route3", routeId: 3, title: "GREEN ROUTE" },
] as const;

/* City blocks drawn on the plan; the park replaces one of them. */
const PARK = { x: 40, y: 312, w: 130, h: 56 } as const;
const MAP_BLOCKS: ReadonlyArray<readonly [number, number, number, number]> = [
  [40, 204, 168, 44],
  [232, 204, 120, 44],
  [576, 204, 140, 44],
  [760, 204, 120, 44],
  [40, 256, 120, 44],
  [704, 256, 116, 44],
  [200, 312, 150, 56],
  [520, 312, 150, 56],
  [700, 312, 110, 56],
  [840, 312, 80, 56],
];

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  /* City hall: dome, pediment and a colonnade. */
  hall: [
    "........#........",
    ".......###.......",
    "......#####......",
    ".....#######.....",
    "....#########....",
    "...###########...",
    "..#############..",
    "..#.#.#.#.#.#.#..",
    "..#.#.#.#.#.#.#..",
    "..#.#.#.#.#.#.#..",
    "..#############..",
    "..#############..",
  ],
  /* Municipal seal: a four-point star inside a ring. */
  seal: [
    "....#....",
    "...###...",
    "#########",
    ".#######.",
    "..#####..",
    ".#######.",
    "#########",
    "...###...",
    "....#....",
  ],
  /* Upgrade: an up arrow. */
  up: [
    "...#...",
    "..###..",
    ".#####.",
    "#######",
    "...#...",
    "...#...",
    "...#...",
  ],
} as const;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TextPair {
  title: Phaser.GameObjects.Text;
  detail: Phaser.GameObjects.Text;
}

export interface PublicEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function clip(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/* Route identity on the map and on the buttons stays one colour family. */
function routeColor(routeId: number): number {
  if (routeId === 1) return VGA.red;
  if (routeId === 2) return VGA.blue;
  return VGA.green;
}

function buttonRect(index: number): Rect {
  const w = (VIEW_W - BUTTON_MARGIN * 2 - BUTTON_GAP * (BUTTON_COUNT - 1)) / BUTTON_COUNT;
  return { x: BUTTON_MARGIN + index * (w + BUTTON_GAP), y: BUTTON_TOP, w, h: BUTTON_HEIGHT };
}

export class PublicEmpireTycoonScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PublicEmpireSceneHooks;
  private readonly session: PublicEmpireSession;

  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private mapG: Phaser.GameObjects.Graphics | null = null;
  private uiG: Phaser.GameObjects.Graphics | null = null;

  private readonly stopCounts = new Map<number, Phaser.GameObjects.Text>();
  private readonly busLabels: Phaser.GameObjects.Text[] = [];
  private readonly buttonTexts: TextPair[] = [];

  private eyebrowText: Phaser.GameObjects.Text | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private moneyText: Phaser.GameObjects.Text | null = null;
  private timeText: Phaser.GameObjects.Text | null = null;
  private targetText: Phaser.GameObjects.Text | null = null;
  private reputationText: Phaser.GameObjects.Text | null = null;
  private bestText: Phaser.GameObjects.Text | null = null;
  private fleetText: Phaser.GameObjects.Text | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private statusTimer: Phaser.Time.TimerEvent | null = null;

  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";

  constructor(shell: GameShell, hooks: PublicEmpireSceneHooks) {
    super("public-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PublicEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESK_DEEP);
    const deskKey = patternTexture(this, TEX_DESK, DESK, DESK_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, deskKey)
      .setOrigin(0, 0)
      .setDepth(-1);

    this.world = this.add.container(0, 0);

    /* Chrome first, then the paper plan over the map well, then the plan ink. */
    const uiG = this.add.graphics();
    this.uiG = uiG;
    this.world.add(uiG);

    const paperKey = patternTexture(this, TEX_PAPER, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
    this.world.add(
      this.add.tileSprite(MAP_VIEW.x, MAP_VIEW.y, MAP_VIEW.w, MAP_VIEW.h, paperKey).setOrigin(0, 0),
    );

    const mapG = this.add.graphics();
    this.mapG = mapG;
    this.world.add(mapG);

    this.createStopTexts();
    this.createHeaderTexts();
    this.createButtonTexts();
    this.createButtonZones();
    this.bindKeyboard();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.statusTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.layout();
    this.sync(true);
  }

  update(_time: number, delta: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.tick(delta);
    this.consumePad();
    this.sync();
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.restart();
    this.sync(true);
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.next();
    this.sync(true);
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.newGame();
    this.sync(true);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.sync(true);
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

  openCheatDialog(): void {
    this.shell.showCheats(() => ({
      note: "Cheats mark this level: campaign progress and best money are not saved.",
      sections: [
        cheatSection("progress", "Progress", [
          cheatAction("money", "+$500", () => this.runCheat("money")),
          cheatAction("time", "+30 seconds", () => this.runCheat("time")),
          cheatAction("win", "Instant win", () => this.runCheat("win"), { variant: "primary" }),
        ]),
      ],
    }));
  }

  /* --------------------------------- input ---------------------------------- */

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", (event: KeyboardEvent) => this.onKeyDown(event));
    keyboard.addCapture("ONE,TWO,THREE,U,R");
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.code === "KeyH") {
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (!this.shell.isDialogOpen()) this.hooks.onHelp();
      return;
    }
    if (event.code === "KeyC") {
      if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      else if (!this.shell.isDialogOpen()) this.hooks.onCheats();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    switch (event.code) {
      case "Digit1":
        this.actDispatch(1);
        break;
      case "Digit2":
        this.actDispatch(2);
        break;
      case "Digit3":
        this.actDispatch(3);
        break;
      case "KeyU":
        this.actUpgrade();
        break;
      case "KeyR":
        this.restartLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private consumePad(): void {
    for (const action of ROUTE_ACTIONS) {
      if (this.shell.consumePress(0, action.control)) this.actDispatch(action.routeId);
    }
    if (this.shell.consumePress(0, "upgrade")) this.actUpgrade();
  }

  private actDispatch(routeId: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const state = this.session.state;
    const ok = this.session.dispatch(routeId);
    if (!ok) {
      this.toast(
        state.money < dispatchCostOf(state)
          ? "Not enough money to send a bus."
          : "A bus is already waiting at this route's first stop.",
      );
    }
    this.sync(true);
  }

  private actUpgrade(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen() || this.session.over) return;
    const ok = this.session.upgrade();
    if (!ok) this.toast("Not enough money to upgrade stops.");
    this.sync(true);
  }

  private runCheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private layout(): void {
    if (!this.world) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setScale(this.fit).setPosition(this.offset.x, this.offset.y);
  }

  private stateSignature(): string {
    const state = this.session.state;
    const stops = state.stops.map((stop) => `${stop.passengers}:${stop.capacity}`).join(",");
    return [
      this.session.levelIndex,
      state.time,
      Math.floor(state.money),
      Math.round(state.reputation * 10),
      state.buses.length,
      state.upgrades,
      stops,
      this.session.over ? 1 : 0,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderMap();
    this.renderPanels();
    this.syncTexts();
  }

  private updateHud(force = false): void {
    const session = this.session;
    const state = session.state;
    const signature = [
      session.levelIndex,
      Math.floor(state.money),
      Math.ceil(session.timeLeftSec),
      Math.round(state.reputation),
      state.buses.length,
      session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      session.levelIndex > CAMPAIGN_LEVELS ? `${session.levelIndex}+` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(session.level.targetMoney));
    this.shell.setChip("time", formatTime(session.timeLeftSec));
    this.shell.setChip("reputation", `${clamp(Math.round(state.reputation), 0, 100)}%`);
    this.shell.setChip("buses", `${state.buses.length} Bus`);
    const best = session.best;
    this.shell.setChip("best", best === null ? "—" : formatMoney(best));
  }

  private handleResult(result: PublicEmpireResult): void {
    this.sync(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const reason = won
        ? `Target ${formatMoney(result.target)} reached with ${formatMoney(result.money)}.`
        : result.reason === "reputation"
          ? "City reputation ran out: stops overflowed with passengers."
          : "Time ran out before the money target was reached.";
      const stats =
        `Money ${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `time left ${formatTime(result.timeLeft)} · ${result.buses} buses · reputation ${result.reputation}%.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best money!"
            : "Progress saved."
          : "Retry the level to try again.";
      const actions: DialogAction[] = [];
      if (won && !result.cheated) {
        actions.push({
          label: result.endless ? "Next endless" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        });
      }
      actions.push({
        label: won ? "Replay" : "Retry",
        variant: won ? undefined : "primary",
        onClick: () => this.restartLevel(),
      });
      this.shell.showDialog("result", {
        title: won ? (result.cheated ? "Target reached (assisted)" : "Level complete!") : "Level failed",
        body: `${reason}\n${stats}\n${note}`,
        actions,
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderMap(): void {
    const g = this.mapG;
    if (!g) return;
    g.clear();
    const state = this.session.state;

    this.drawBlocks(g);
    this.drawStreets(g, state);
    this.drawRoutes(g, state);
    for (const stop of state.stops) this.drawStop(g, stop);
    for (const bus of state.buses) this.drawBus(g, bus);
    this.drawCompass(g);
  }

  private drawBlocks(g: Phaser.GameObjects.Graphics): void {
    MAP_BLOCKS.forEach(([x, y, w, h], index) => {
      pixelRect(g, x, y, w, h, MIX.silverLight);
      if (index % 3 === 0) ditherFill(g, x, y, w, h, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
      bevelRect(g, x, y, w, h, { light: PAPER, dark: PROP, thickness: 1 });
    });

    ditherFill(g, PARK.x, PARK.y, PARK.w, PARK.h, RIVAL, MIX.deepGreen, DITHER.check50, 4);
    bevelRect(g, PARK.x, PARK.y, PARK.w, PARK.h, { light: PAPER, dark: PROP, thickness: 1 });
    pixelRect(g, PARK.x + 6, PARK.y + 30, PARK.w - 12, 6, PAPER);
    const trees: ReadonlyArray<readonly [number, number]> = [
      [PARK.x + 22, PARK.y + 18],
      [PARK.x + 46, PARK.y + 14],
      [PARK.x + 98, PARK.y + 16],
      [PARK.x + 112, PARK.y + 40],
    ];
    for (const [x, y] of trees) {
      pixelEllipse(g, x, y + 2, 8, 5, MIX.deepGreen);
      pixelEllipse(g, x, y, 6, 4, VGA.green);
      pixelRect(g, x - 1, y + 4, 2, 4, MIX.brown);
    }
  }

  private drawStreets(g: Phaser.GameObjects.Graphics, state: SimState): void {
    for (const route of state.routes) {
      const points = this.routePoints(route);
      for (let index = 0; index < points.length; index += 1) {
        const from = points[index];
        const to = points[(index + 1) % points.length];
        if (!from || !to) continue;
        pixelLine(g, from.x, from.y, to.x, to.y, VGA.gray, 8);
        pixelLine(g, from.x, from.y, to.x, to.y, PAPER, 6);
      }
    }
  }

  private drawRoutes(g: Phaser.GameObjects.Graphics, state: SimState): void {
    for (const route of state.routes) {
      const color = routeColor(route.id);
      const points = this.routePoints(route);
      for (let index = 0; index < points.length; index += 1) {
        const from = points[index];
        const to = points[(index + 1) % points.length];
        if (!from || !to) continue;
        this.dashedLine(g, from.x, from.y, to.x, to.y, 10, 8, color);
      }
    }
  }

  private routePoints(route: { stopIds: readonly number[] }): SimStop[] {
    const stops = this.session.state.stops;
    return route.stopIds
      .map((id) => stops.find((stop) => stop.id === id))
      .filter((stop): stop is SimStop => Boolean(stop));
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    dash: number,
    gap: number,
    color: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    if (length <= 0) return;
    const ux = dx / length;
    const uy = dy / length;
    for (let distance = 0; distance < length; distance += dash + gap) {
      const end = Math.min(length, distance + dash);
      pixelLine(g, ax + ux * distance, ay + uy * distance, ax + ux * end, ay + uy * end, color, 2);
    }
  }

  /** One stop: a service counter with its queue and an overflow ring. */
  private drawStop(g: Phaser.GameObjects.Graphics, stop: SimStop): void {
    const x = Math.round(stop.x);
    const y = Math.round(stop.y);
    const w = 44;
    const h = 28;
    const left = x - w / 2;
    const top = y - h / 2;
    const pressure = stop.passengers / Math.max(1, stop.capacity);
    const overflowing = pressure >= 0.85;

    hardShadow(g, left, top, w, h, 2, INK);
    bevelRect(g, left, top, w, h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, left + 2, top + 2, w - 4, 5, TITLE);
    const pediment: ReadonlyArray<readonly [number, number]> = [
      [left + 8, top + 2],
      [x, top - 5],
      [left + w - 8, top + 2],
    ];
    fillPolygon(g, pediment, TITLE);
    pixelRect(g, x - 13, y - 4, 26, 8, ACCENT);
    pixelRect(g, x - 13, y - 4, 26, 2, PAPER);
    pixelRect(g, x - 4, y + 8, 8, 6, FIELD);
    pixelRect(g, left + 4, y + 5, 3, 8, PROP);
    pixelRect(g, left + w - 7, y + 5, 3, 8, PROP);

    if (overflowing) pixelEllipseOutline(g, x, y, 30, 22, DANGER, 2);

    const queue = Math.min(stop.passengers, 6);
    for (let index = 0; index < queue; index += 1) {
      pixelRect(g, x - queue * 3 + index * 6, y - 22, 3, 3, ACCENT);
    }
  }

  /** One bus: a route-coloured coach with a destination sign for its load. */
  private drawBus(g: Phaser.GameObjects.Graphics, bus: SimBus): void {
    const position = this.busPosition(bus);
    if (!position) return;
    const route = this.session.state.routes.find((item) => item.id === bus.routeId);
    const color = route ? routeColor(route.id) : PROP;
    const x = Math.round(position.x);
    const y = Math.round(position.y);

    hardShadow(g, x - 17, y - 10, 34, 20, 1, INK);
    bevelRect(g, x - 17, y - 10, 34, 20, {
      fill: color,
      light: CHROME_LIGHT,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, x - 15, y - 6, 5, 6, PAPER);
    pixelRect(g, x - 15, y + 2, 5, 4, TITLE_DEEP);
    wellRect(g, x - 9, y - 7, 18, 14, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    pixelRect(g, x - 11, y + 10, 5, 3, INK);
    pixelRect(g, x + 6, y + 10, 5, 3, INK);
  }

  private drawCompass(g: Phaser.GameObjects.Graphics): void {
    const cx = 906;
    const cy = 150;
    pixelEllipseOutline(g, cx, cy, 13, 13, VGA.gray, 1);
    const needle: ReadonlyArray<readonly [number, number]> = [
      [cx, cy - 9],
      [cx - 4, cy + 2],
      [cx + 4, cy + 2],
    ];
    fillPolygon(g, needle, TITLE);
    pixelRect(g, cx - 1, cy + 2, 2, 7, PROP);
  }

  private busPosition(bus: SimBus): { x: number; y: number } | null {
    const state = this.session.state;
    const route = state.routes.find((item) => item.id === bus.routeId);
    if (!route) return null;
    const currentId = route.stopIds[bus.currentStopIndex];
    const nextId = route.stopIds[(bus.currentStopIndex + 1) % route.stopIds.length];
    const current = state.stops.find((stop) => stop.id === currentId);
    const next = state.stops.find((stop) => stop.id === nextId);
    if (!current || !next) return null;
    if (bus.state !== "moving") return { x: current.x, y: current.y };
    const t = bus.progress / 100;
    return { x: current.x + (next.x - current.x) * t, y: current.y + (next.y - current.y) * t };
  }

  private renderPanels(): void {
    const g = this.uiG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const level = this.session.level;

    /* Header windows. */
    this.panelFrame(g, LEDGER.x, LEDGER.y, LEDGER.w, LEDGER.h);
    this.panelFrame(g, SATISFACTION.x, SATISFACTION.y, SATISFACTION.w, SATISFACTION.h);
    this.panelFrame(g, DOCKET.x, DOCKET.y, DOCKET.w, DOCKET.h);

    /* Tax ledger wells. */
    const rows = [20, 42, 62, 82];
    rows.forEach((rowY, index) => {
      wellRect(g, LEDGER.x + 72, LEDGER.y + rowY, LEDGER.w - 80, index === 0 ? 20 : 18, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
    });

    /* Public satisfaction: rating well and trust meter. */
    wellRect(g, SATISFACTION.x + 72, SATISFACTION.y + 24, SATISFACTION.w - 80, 20, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    wellRect(g, SATISFACTION.x + 72, SATISFACTION.y + 48, SATISFACTION.w - 80, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const repPct = clamp(state.reputation / 100, 0, 1);
    this.segmentedBar(
      g,
      SATISFACTION.x + 76,
      SATISFACTION.y + 51,
      SATISFACTION.w - 88,
      8,
      repPct,
      repPct > 0.6 ? REWARD : repPct > 0.3 ? VGA.yellow : DANGER,
    );
    stampSprite(g, ICONS.seal, { "#": ACCENT }, SATISFACTION.x + SATISFACTION.w - 14, SATISFACTION.y + 76, 1);

    /* Permit docket: money progress. */
    wellRect(g, DOCKET.x + 72, DOCKET.y + 76, DOCKET.w - 88, 14, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const moneyPct = clamp(state.money / Math.max(1, level.targetMoney), 0, 1);
    this.segmentedBar(
      g,
      DOCKET.x + 76,
      DOCKET.y + 79,
      DOCKET.w - 96,
      8,
      moneyPct,
      moneyPct >= 1 ? REWARD : ACCENT,
    );
    stampSprite(g, ICONS.seal, { "#": ACCENT }, DOCKET.x + DOCKET.w - 14, DOCKET.y + 12, 1);

    /* Transit map window and paper well. */
    this.mapWindow(g);

    /* Action bar. */
    for (let index = 0; index < BUTTON_COUNT; index += 1) this.drawButton(g, index);
  }

  /** Raised silver window with a navy title bar and a sunken content well. */
  private panelFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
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
  }

  private mapWindow(g: Phaser.GameObjects.Graphics): void {
    hardShadow(g, MAP_WIN.x, MAP_WIN.y, MAP_WIN.w, MAP_WIN.h, 3, INK);
    bevelRect(g, MAP_WIN.x, MAP_WIN.y, MAP_WIN.w, MAP_WIN.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, MAP_WIN.x + 2, MAP_WIN.y + 2, MAP_WIN.w - 4, 14, TITLE);
    pixelRect(g, MAP_WIN.x + 2, MAP_WIN.y + 16, MAP_WIN.w - 4, 1, TITLE_DEEP);
    bevelRect(g, MAP_VIEW.x - 2, MAP_VIEW.y - 2, MAP_VIEW.w + 4, MAP_VIEW.h + 4, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
  }

  private drawButton(g: Phaser.GameObjects.Graphics, index: number): void {
    const rect = buttonRect(index);
    const enabled = this.buttonEnabled(index);
    const primary = index === 3;

    hardShadow(g, rect.x, rect.y, rect.w, rect.h, 2, INK);
    bevelRect(g, rect.x, rect.y, rect.w, rect.h, {
      fill: primary ? TITLE : SURFACE,
      light: primary ? ACCENT : CHROME_LIGHT,
      dark: primary ? TITLE_DEEP : CHROME_DARK,
      thickness: 2,
    });
    if (!enabled) {
      ditherFill(
        g,
        rect.x + 2,
        rect.y + 2,
        rect.w - 4,
        rect.h - 4,
        primary ? TITLE : SURFACE,
        primary ? TITLE_DEEP : SURFACE_DEEP,
        DITHER.check25,
        2,
      );
    }

    wellRect(g, rect.x + 8, rect.y + 10, 12, 38, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    if (index < 3) {
      const action = ROUTE_ACTIONS[index];
      if (action) pixelRect(g, rect.x + 10, rect.y + 12, 8, 34, routeColor(action.routeId));
    } else {
      stampSprite(g, ICONS.up, { "#": enabled ? ACCENT : MUTED }, rect.x + 14, rect.y + 29, 2);
    }

    wellRect(g, rect.x + rect.w - 28, rect.y + 8, 20, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });

    /* A small state lamp: ready, waiting on money, or closed. */
    pixelRect(
      g,
      rect.x + rect.w - 12,
      rect.y + rect.h - 14,
      6,
      6,
      enabled ? (primary ? REWARD : VGA.green) : this.session.over ? DANGER : SURFACE_DEEP,
    );
  }

  private buttonEnabled(index: number): boolean {
    if (this.session.over || this.session.paused) return false;
    const state = this.session.state;
    if (index === 3) return state.money >= upgradeCostOf(state);
    const action = ROUTE_ACTIONS[index];
    if (!action) return false;
    const busy = state.buses.some(
      (bus) => bus.routeId === action.routeId && bus.currentStopIndex === 0 && bus.state === "waiting",
    );
    return state.money >= dispatchCostOf(state) && !busy;
  }

  /** Blocky meter: discrete segments on a 2px grid, never a smooth gradient. */
  private segmentedBar(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    const seg = 6;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : PROP);
    }
  }

  private syncTexts(): void {
    const state = this.session.state;
    const level = this.session.level;
    const endless = this.session.endless;

    this.setText(
      this.eyebrowText,
      endless ? `LEVEL ${this.session.levelIndex} · ENDLESS` : `LEVEL ${this.session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.setText(this.titleText, level.name);
    this.setText(this.noteText, clip(level.note ?? "", 52));
    this.setText(this.moneyText, formatMoney(state.money));
    this.setText(this.timeText, formatTime(this.session.timeLeftSec));
    this.setText(this.targetText, formatMoney(level.targetMoney));
    const best = this.session.best;
    this.setText(this.bestText, best === null ? "—" : formatMoney(best));
    this.setText(this.reputationText, `${clamp(Math.round(state.reputation), 0, 100)}%`);
    this.setText(this.fleetText, `FLEET ${state.buses.length} · UPGRADES ${state.upgrades}`);
    const moneyPct = clamp(state.money / Math.max(1, level.targetMoney), 0, 1);
    this.setText(this.progressText, `WIN ${Math.round(moneyPct * 100)}%`);

    for (const stop of state.stops) {
      const count = this.stopCounts.get(stop.id);
      if (!count) continue;
      this.setText(count, `${stop.passengers}/${stop.capacity}`);
      count.setColor(stop.passengers / Math.max(1, stop.capacity) >= 0.85 ? hex(DANGER) : hex(MUTED));
    }

    ROUTE_ACTIONS.forEach((action, index) => {
      const pair = this.buttonTexts[index];
      if (!pair) return;
      const cost = dispatchCostOf(state);
      this.setText(pair.title, action.title);
      this.setText(pair.detail, `${formatMoney(cost)} · ${routeDemand(state, action.routeId)} waiting`);
      const enabled = this.buttonEnabled(index);
      pair.title.setColor(hex(enabled ? INK : MUTED));
      pair.detail.setColor(hex(enabled ? TITLE : MUTED));
    });
    const upgradePair = this.buttonTexts[3];
    if (upgradePair) {
      this.setText(upgradePair.title, "UPGRADE STOPS");
      this.setText(upgradePair.detail, `${formatMoney(upgradeCostOf(state))} · capacity +15`);
      const enabled = this.buttonEnabled(3);
      upgradePair.title.setColor(hex(enabled ? TEXT : MUTED));
      upgradePair.detail.setColor(hex(enabled ? ACCENT : MUTED));
    }

    this.syncBusLabels();
  }

  private syncBusLabels(): void {
    const buses = this.session.state.buses;
    buses.forEach((bus, index) => {
      let label = this.busLabels[index];
      if (!label) {
        label = this.add
          .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
          .setOrigin(0.5, 0.5);
        this.world?.add(label);
        this.busLabels[index] = label;
      }
      const position = this.busPosition(bus);
      if (!position) {
        label.setVisible(false);
        return;
      }
      this.setText(label, String(bus.passengers));
      label.setPosition(Math.round(position.x), Math.round(position.y)).setVisible(true);
    });
    for (let index = buses.length; index < this.busLabels.length; index += 1) {
      this.busLabels[index]?.setVisible(false);
    }
  }

  private setText(node: Phaser.GameObjects.Text | null, value: string): void {
    if (node && node.text !== value) node.setText(value);
  }

  /* ------------------------------ text creation ----------------------------- */

  private text(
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

  private createStopTexts(): void {
    for (const stop of this.session.state.stops) {
      this.text(stop.x, stop.y + 18, stop.name, 12, INK, 0.5, 0, true);
      this.stopCounts.set(stop.id, this.text(stop.x, stop.y + 32, "0/0", 12, MUTED, 0.5, 0));
    }
  }

  private createHeaderTexts(): void {
    /* Window titles. */
    this.text(LEDGER.x + 8, LEDGER.y + 3, "CITY HALL LEDGER", 12, TEXT, 0, 0, true);
    this.text(SATISFACTION.x + 8, SATISFACTION.y + 3, "PUBLIC SATISFACTION", 12, TEXT, 0, 0, true);
    this.text(DOCKET.x + 8, DOCKET.y + 3, "PERMIT DOCKET", 12, TEXT, 0, 0, true);
    this.text(MAP_WIN.x + 8, MAP_WIN.y + 2, "CITY SERVICES · TRANSIT MAP", 12, TEXT, 0, 0, true);
    this.statusText = this.text(
      MAP_WIN.x + MAP_WIN.w - 8,
      MAP_WIN.y + 2,
      "",
      12,
      ACCENT,
      1,
      0,
      true,
    ).setVisible(false);

    /* Ledger rows. */
    const ledgerLabels = ["CASH", "TARGET", "TIME", "BEST"];
    const ledgerRows = [20, 42, 62, 82];
    ledgerLabels.forEach((label, index) => {
      const rowY = LEDGER.y + (ledgerRows[index] ?? 20);
      this.text(LEDGER.x + 8, rowY + 4, label, 12, MUTED);
    });
    this.moneyText = this.text(LEDGER.x + LEDGER.w - 14, LEDGER.y + 22, "", 16, REWARD, 1, 0, true);
    this.targetText = this.text(LEDGER.x + LEDGER.w - 14, LEDGER.y + 44, "", 14, TITLE, 1, 0, true);
    this.timeText = this.text(LEDGER.x + LEDGER.w - 14, LEDGER.y + 64, "", 14, INK, 1, 0, true);
    this.bestText = this.text(LEDGER.x + LEDGER.w - 14, LEDGER.y + 84, "", 14, MUTED, 1, 0, true);

    /* Satisfaction panel. */
    this.text(SATISFACTION.x + 8, SATISFACTION.y + 27, "RATING", 12, MUTED);
    this.reputationText = this.text(
      SATISFACTION.x + SATISFACTION.w - 13,
      SATISFACTION.y + 27,
      "",
      14,
      TITLE,
      1,
      0,
      true,
    );
    this.text(SATISFACTION.x + 8, SATISFACTION.y + 50, "TRUST", 12, MUTED);
    this.fleetText = this.text(SATISFACTION.x + 8, SATISFACTION.y + 70, "", 12, INK, 0, 0, true);

    /* Docket panel. */
    this.eyebrowText = this.text(DOCKET.x + 8, DOCKET.y + 24, "", 12, MUTED);
    this.titleText = this.text(DOCKET.x + 8, DOCKET.y + 38, "", 16, INK, 0, 0, true);
    this.noteText = this.text(DOCKET.x + 8, DOCKET.y + 58, "", 12, MUTED);
    this.progressText = this.text(DOCKET.x + 8, DOCKET.y + 79, "", 12, INK, 0, 0, true);
  }

  private createButtonTexts(): void {
    for (let index = 0; index < BUTTON_COUNT; index += 1) {
      const rect = buttonRect(index);
      const title = this.text(rect.x + 30, rect.y + 8, "", 12, INK, 0, 0, true);
      const detail = this.text(rect.x + 30, rect.y + 27, "", 12, TITLE);
      this.buttonTexts.push({ title, detail });
      const hint = index === 3 ? "U" : String(index + 1);
      this.text(rect.x + rect.w - 18, rect.y + 11, hint, 12, INK, 0.5, 0, true);
    }
  }

  private createButtonZones(): void {
    for (let index = 0; index < BUTTON_COUNT; index += 1) {
      const rect = buttonRect(index);
      const zone = this.add
        .zone(rect.x + rect.w / 2, rect.y + rect.h / 2, rect.w, rect.h)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", () => this.pressButton(index));
      this.world?.add(zone);
    }
  }

  private pressButton(index: number): void {
    if (index === 3) {
      this.actUpgrade();
      return;
    }
    const action = ROUTE_ACTIONS[index];
    if (action) this.actDispatch(action.routeId);
  }

  private toast(message: string): void {
    this.statusTimer?.remove(false);
    this.statusTimer = null;
    if (!this.statusText) return;
    this.statusText.setText(message).setVisible(true);
    this.statusTimer = this.time.delayedCall(2200, () => {
      this.statusTimer = null;
      this.statusText?.setVisible(false);
    });
  }
}
