/*
 * Phaser view for City Builder. Rules live in logic.ts and campaign state in
 * session.ts; this file draws the city as a planning table - a teal desktop, a
 * raised silver console, sunken plot wells, stamped buildings and a tool
 * palette - and turns pointer, keyboard and touch-pad input into session
 * actions.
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
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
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
  BUILDINGS,
  BUILDING_TYPES,
  GRID,
  ZONES,
  canPlace,
  cellAt,
  economy,
  type BuildingType,
  type Grid,
  type ZoneKey,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { MiniCitySession, type CityResult } from "./session";

const C = cartridge("city-builder");

/*
 * OS 9x chrome: silver machine, white paper, hard 2px bevels. Text always sits
 * on paper or silver; status colour is carried by filled marks, never tinted
 * text.
 */
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;

/* Planning table: teal desktop, paper plots, VGA roads and water. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const TABLE = C.fieldDeep;
const PLOT = VGA.white;
const ROAD = VGA.gray;
const ROAD_LIGHT = VGA.silver;
const WATER = VGA.blue;
const WATER_LIGHT = VGA.cyan;
const WATER_DEEP = MIX.deepNavy;
const OK_STEP = VGA.lime;
const NO_STEP = VGA.red;
const CURSOR = VGA.navy;
const HINT = VGA.yellow;

const ZONE_COLORS: Record<ZoneKey, number> = {
  R: VGA.blue,
  C: VGA.green,
  I: VGA.yellow,
  O: VGA.purple,
};

const PAD_CONTROLS = ["up", "down", "left", "right", "cycle", "ok", "del", "pass", "hint"] as const;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  size: number;
  compact: boolean;
  panelLeft: number;
  panelTop: number;
  panelWidth: number;
  panelHeight: number;
}

interface PanelButton {
  label: string;
  enabled: boolean;
  active?: boolean;
  onClick: () => void;
}

export interface CitySceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

/* ------------------------- stamped pixel buildings ------------------------- */

type Placed = Exclude<BuildingType, "road">;

const HOUSE_ART = [
  "....RRRR....",
  "..RRRRRRRR..",
  ".RRRRRRRRRR.",
  "RRRRRRRRRRRR",
  "...WWWWWW...",
  "...WWWWWW...",
  "...WYYWWW...",
  "...WYYWWW...",
  "...WWDDWW...",
  "...WWDDWW...",
] as const;
const HOUSE_PALETTE = { R: VGA.blue, W: VGA.silver, Y: VGA.yellow, D: MIX.deepNavy };

const APARTMENT_ART = [
  ".MMMMMMMM.",
  "MMMMMMMMMM",
  "MRYYMMYYMM",
  "MMMMMMMMMM",
  "MRYYMMYYMM",
  "MMMMMMMMMM",
  "MRYYMMYYMM",
  "MMMMMMMMMM",
  "MRYYMMYYMM",
  "MMMMDDMMMM",
  "MMMMDDMMMM",
  "MMMMMMMMMM",
] as const;
const APARTMENT_PALETTE = { M: VGA.maroon, R: VGA.red, Y: VGA.yellow, D: MIX.deepNavy };

const SHOP_ART = [
  ".AAAAAAAAAA.",
  "AYYYYYYYYYYA",
  ".AAAAAAAAAA.",
  ".GGGGGGGGGG.",
  ".GWWGGGGWWG.",
  ".GWWGGGGWWG.",
  ".GGGGDDGGGG.",
  ".GGGGDDGGGG.",
  ".GGGGGGGGGG.",
] as const;
const SHOP_PALETTE = { A: VGA.red, Y: VGA.yellow, G: VGA.green, W: VGA.white, D: MIX.deepGreen };

const OFFICE_ART = [
  ".PPPPPPPP.",
  "PPPPPPPPPP",
  "PPCCPPCCPP",
  "PPPPPPPPPP",
  "PPCCPPCCPP",
  "PPPPPPPPPP",
  "PPCCPPCCPP",
  "PPPPPPPPPP",
  "PPCCPPCCPP",
  "PPPPPPPPPP",
  "PPPPDDPPPP",
  "PPPPDDPPPP",
] as const;
const OFFICE_PALETTE = { P: VGA.purple, C: VGA.cyan, D: MIX.deepPurple };

const FACTORY_ART = [
  "........SS..",
  "........SS..",
  ".BB.....SS..",
  "BBBB....SS..",
  "BBBBBB..SS..",
  "BBBBBBBBBBBB",
  "GGGGGGGGGGGG",
  "GYYGGGGYYGGG",
  "GGGGGGGGGGGG",
  "GGGDDDDGGGGG",
] as const;
const FACTORY_PALETTE = { B: MIX.brown, S: VGA.silver, G: VGA.gray, Y: VGA.yellow, D: MIX.deepGray };

const PARK_ART = [
  "....GGGG....",
  "..GGGGGGGG..",
  ".GGGGGGGGGG.",
  "GGGGggGGGGGG",
  "GGGGGGGGGGGG",
  ".GGGGGGGGGG.",
  "..GGGGGGGG..",
  "....BBBB....",
  "....BBBB....",
  "..llllllll..",
] as const;
const PARK_PALETTE = { G: VGA.green, g: MIX.deepGreen, B: MIX.brown, l: VGA.lime };

const LANDMARK_ART = [
  "....YY....",
  "....YY....",
  "...YYYY...",
  "...YYYY...",
  "...YYYY...",
  "...YYYY...",
  "..YYYYYY..",
  "..YYYYYY..",
  ".YYYYYYYY.",
  ".YYYYYYYY.",
  "YYYYYYYYYY",
  "yyyyyyyyyy",
] as const;
const LANDMARK_PALETTE = { Y: VGA.yellow, y: VGA.olive };

const BUILDING_ART: Record<Placed, readonly string[]> = {
  house: HOUSE_ART,
  apartment: APARTMENT_ART,
  shop: SHOP_ART,
  office: OFFICE_ART,
  factory: FACTORY_ART,
  park: PARK_ART,
  landmark: LANDMARK_ART,
};

const BUILDING_PALETTE: Record<Placed, Record<string, number>> = {
  house: HOUSE_PALETTE,
  apartment: APARTMENT_PALETTE,
  shop: SHOP_PALETTE,
  office: OFFICE_PALETTE,
  factory: FACTORY_PALETTE,
  park: PARK_PALETTE,
  landmark: LANDMARK_PALETTE,
};

export class MiniCityBuilderScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CitySceneHooks;
  private readonly session: MiniCitySession;
  private root: Phaser.GameObjects.Container | null = null;
  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private selected: BuildingType = "house";
  private demolishMode = false;
  private cursor = { x: 4, y: 4 };
  private hintCell: { x: number; y: number } | null = null;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private padsVisible = true;
  private boardBounds: { left: number; top: number; size: number; cell: number } | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: CitySceneHooks) {
    super("city-builder");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new MiniCitySession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(DESKTOP_DEEP);
    this.input.mouse?.disableContextMenu();
    this.wallpaper = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "city-builder-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.input.on("wheel", this.onWheel);
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize, this);
      this.input.off("wheel", this.onWheel);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.renderAll();
    this.updateHud();
  }

  update(): void {
    const pressed = new Set<string>();
    for (const control of PAD_CONTROLS) {
      if (this.shell.consumePress(0, control)) pressed.add(control);
    }
    if (pressed.size === 0 || this.keysBlocked()) return;
    if (pressed.has("up")) this.moveCursor(0, -1);
    if (pressed.has("down")) this.moveCursor(0, 1);
    if (pressed.has("left")) this.moveCursor(-1, 0);
    if (pressed.has("right")) this.moveCursor(1, 0);
    if (pressed.has("cycle")) this.cycleType(1);
    if (pressed.has("ok")) this.primaryAction();
    if (pressed.has("del")) this.tryDemolish(this.cursor.x, this.cursor.y);
    if (pressed.has("pass")) this.passTurn();
    if (pressed.has("hint")) this.showHint();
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
    this.hintCell = null;
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.hintCell = null;
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.hintCell = null;
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.hintCell = null;
    this.session.practice(index);
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} scenarios, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(id: Parameters<MiniCitySession["cheat"]>[0]): void {
    this.session.cheat(id);
    this.renderAll();
  }

  showHint(): void {
    if (this.keysBlocked()) return;
    const hint = this.session.hint();
    if (!hint) {
      this.toast("No hint right now.");
      return;
    }
    this.toast(hint.text);
    this.hintCell =
      hint.action.t === "build" || hint.action.t === "demolish"
        ? { x: hint.action.x, y: hint.action.y }
        : null;
    this.renderAll();
  }

  /* --------------------------------- input ---------------------------------- */

  private readonly onWheel = (
    pointer: Phaser.Input.Pointer,
    _over: unknown,
    _dx: number,
    dy: number,
  ): void => {
    if (this.keysBlocked()) return;
    const bounds = this.boardBounds;
    if (!bounds) return;
    const inside =
      pointer.worldX >= bounds.left &&
      pointer.worldX <= bounds.left + bounds.size &&
      pointer.worldY >= bounds.top &&
      pointer.worldY <= bounds.top + bounds.size;
    if (!inside) return;
    this.cycleType(dy > 0 ? 1 : -1);
  };

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    const move = (dx: number, dy: number) => (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.moveCursor(dx, dy);
    };
    keyboard.on("keydown-UP", move(0, -1));
    keyboard.on("keydown-DOWN", move(0, 1));
    keyboard.on("keydown-LEFT", move(-1, 0));
    keyboard.on("keydown-RIGHT", move(1, 0));
    keyboard.on("keydown-W", move(0, -1));
    keyboard.on("keydown-S", move(0, 1));
    keyboard.on("keydown-A", move(-1, 0));
    keyboard.on("keydown-D", () => this.toggleDemolish());
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.primaryAction();
    });
    keyboard.on("keydown-SPACE", (event?: KeyboardEvent) => {
      event?.preventDefault();
      this.passTurn();
    });
    keyboard.on("keydown-X", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-DELETE", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-BACKSPACE", () => this.tryDemolish(this.cursor.x, this.cursor.y));
    keyboard.on("keydown-Q", () => this.cycleType(-1));
    keyboard.on("keydown-E", () => this.cycleType(1));
    keyboard.on("keydown-V", () => this.togglePad());
    keyboard.on("keydown-I", () => this.showHint());
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
    const digits = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT"] as const;
    digits.forEach((code, index) => {
      keyboard.on(`keydown-${code}`, () => this.selectBuilding(index));
    });
    keyboard.addCapture("UP,DOWN,LEFT,RIGHT,W,A,S,D,SPACE,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.keysBlocked()) return;
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, GRID - 1),
      y: clamp(this.cursor.y + dy, 0, GRID - 1),
    };
    this.renderAll();
  }

  private selectBuilding(index: number): void {
    if (this.keysBlocked()) return;
    const type = BUILDING_TYPES[index];
    if (!type) return;
    this.selected = type;
    this.demolishMode = false;
    this.toast(`${BUILDINGS[type].label} - cost ${BUILDINGS[type].cost}.`);
    this.renderAll();
  }

  private cycleType(direction: number): void {
    if (this.keysBlocked()) return;
    const index = BUILDING_TYPES.indexOf(this.selected);
    const next = (index + direction + BUILDING_TYPES.length) % BUILDING_TYPES.length;
    const type = BUILDING_TYPES[next];
    if (!type) return;
    this.selected = type;
    this.demolishMode = false;
    this.toast(`${BUILDINGS[type].label} - cost ${BUILDINGS[type].cost}.`);
    this.renderAll();
  }

  private toggleDemolish(): void {
    if (this.keysBlocked()) return;
    this.demolishMode = !this.demolishMode;
    this.toast(this.demolishMode ? "Demolish mode: tap a building (half refund)." : "Demolish mode off.");
    this.renderAll();
  }

  private togglePad(): void {
    if (this.keysBlocked()) return;
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.toast(this.padsVisible ? "Touch pad on." : "Touch pad off.");
    this.renderAll();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const match = this.session.match;
    if (match.phase === "over") {
      if (match.result?.won) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.demolishMode) this.tryDemolish(this.cursor.x, this.cursor.y);
    else this.tryBuild(this.cursor.x, this.cursor.y);
  }

  private tryBuild(x: number, y: number): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "build", building: this.selected, x, y });
    if (!result.ok) {
      this.toast(result.msg);
      return;
    }
    this.cursor = { x, y };
    this.hintCell = null;
    this.renderAll();
  }

  private tryDemolish(x: number, y: number): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "demolish", x, y });
    if (!result.ok) {
      this.toast(result.msg);
      return;
    }
    this.cursor = { x, y };
    this.hintCell = null;
    this.renderAll();
  }

  private passTurn(): void {
    if (this.keysBlocked()) return;
    const result = this.session.apply({ type: "pass" });
    if (!result.ok) this.toast(result.msg);
    else this.renderAll();
  }

  private handleBoardPointer(pointer: Phaser.Input.Pointer): void {
    if (this.keysBlocked() || !this.boardBounds) return;
    const { left, top, cell } = this.boardBounds;
    const x = Math.floor((pointer.worldX - left) / cell);
    const y = Math.floor((pointer.worldY - top) / cell);
    if (x < 0 || y < 0 || x >= GRID || y >= GRID) return;
    if (pointer.rightButtonDown() || this.demolishMode) this.tryDemolish(x, y);
    else this.tryBuild(x, y);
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
    this.wallpaper?.setSize(this.scale.width, this.scale.height);
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: CityResult): void {
    const title = result.won ? "Your city thrives!" : "City report";
    const why =
      result.reason === "target"
        ? `reached ${result.target} citizens`
        : result.reason === "bankrupt"
          ? `went bankrupt ${result.strikeLimit} time${result.strikeLimit === 1 ? "" : "s"}`
          : `finished at ${result.pop} citizens after round ${result.roundLimit}`;
    const suffix = result.cheated ? " (cheats were used)" : result.best ? " New best score!" : "";
    const body =
      `${result.won ? "You" : "Your city"} ${why}.${suffix}\n` +
      `${result.pop}/${result.target} citizens - ${result.money} cash - ${result.happy}% happy - ` +
      `${result.strikes}/${result.strikeLimit} strikes - score ${result.score}.`;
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
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const match = this.session.match;
    const e = economy(match.city);
    const net = e.income - e.upkeep;
    const roundLimit = match.level.rounds;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : ""}`);
    this.shell.setChip("money", `${Math.floor(match.city.money)}`);
    this.shell.setChip("net", `${net >= 0 ? "+" : "-"}${Math.abs(net)}`);
    this.shell.setChip("pop", `${Math.round(match.city.pop)}/${match.level.targetPop}`);
    this.shell.setChip("happy", `${Math.round(match.city.happy)}%`);
    this.shell.setChip("round", `${Math.min(match.round + 1, roundLimit)}/${roundLimit}`);
    this.shell.setChip("strikes", `${match.city.strikes}/${match.level.strikes}`);
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.boardBounds = { left: metrics.left, top: metrics.top, size: metrics.size, cell: metrics.cell };
    this.drawBoard(metrics);
    this.drawPanel(metrics);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 8;
    const wide = width >= 720 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.28, 250, 340);
      const boardMax = width - panelWidth - margin * 3;
      const cell = clamp(Math.min(boardMax / GRID, (height - margin * 2) / GRID), 12, 46);
      const size = cell * GRID;
      const left = margin;
      const top = Math.max(margin, (height - size) / 2);
      return {
        left,
        top,
        cell,
        size,
        compact: false,
        panelLeft: left + size + margin,
        panelTop: margin,
        panelWidth: width - (left + size + margin) - margin,
        panelHeight: height - margin * 2,
      };
    }
    const cell = clamp(Math.min((width - margin * 2) / GRID, (height * 0.48) / GRID), 10, 40);
    const size = cell * GRID;
    const left = (width - size) / 2;
    const top = margin;
    return {
      left,
      top,
      cell,
      size,
      compact: true,
      panelLeft: margin,
      panelTop: top + size + 8,
      panelWidth: width - margin * 2,
      panelHeight: Math.max(80, height - (top + size + 8) - margin),
    };
  }

  private drawBoard(metrics: BoardMetrics): void {
    const { left, top, cell, size } = metrics;
    const g = this.add.graphics();
    this.root?.add(g);
    const match = this.session.match;
    const city = match.city;
    const playing = match.phase === "playing";

    // Drafting table: raised silver frame around a sunken teal field.
    hardShadow(g, left - 6, top - 6, size + 12, size + 12, 2, INK);
    bevelRect(g, left - 6, top - 6, size + 12, size + 12, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, left - 2, top - 2, size + 4, size + 4, TABLE, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    // Ruler ticks along the bottom rail.
    for (let tick = 0; tick < size; tick += 12) {
      pixelRect(g, left + tick, top + size + 2, 1, 3, CHROME_DARK);
    }

    for (let y = 0; y < GRID; y += 1) {
      for (let x = 0; x < GRID; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        const kind = cellAt(city.grid, x, y);
        if (kind === "road") {
          pixelRect(g, px, py, cell, cell, ROAD);
          this.drawRoadMarks(g, city.grid, x, y, px, py, cell);
        } else if (kind === "water") {
          wellRect(g, px + 1, py + 1, cell - 2, cell - 2, WATER, {
            light: WATER_LIGHT,
            dark: WATER_DEEP,
            thickness: 1,
          });
          ditherFill(
            g,
            px + 3,
            py + Math.round(cell * 0.5),
            cell - 6,
            Math.max(2, Math.round(cell * 0.18)),
            WATER,
            WATER_LIGHT,
            DITHER.check50,
            2,
          );
          if (y === 0 || cellAt(city.grid, x, y - 1) !== "water") pixelRect(g, px, py, cell, 1, WATER_DEEP);
          if (y === GRID - 1 || cellAt(city.grid, x, y + 1) !== "water") {
            pixelRect(g, px, py + cell - 1, cell, 1, WATER_DEEP);
          }
          if (x === 0 || cellAt(city.grid, x - 1, y) !== "water") pixelRect(g, px, py, 1, cell, WATER_DEEP);
          if (x === GRID - 1 || cellAt(city.grid, x + 1, y) !== "water") {
            pixelRect(g, px + cell - 1, py, 1, cell, WATER_DEEP);
          }
        } else {
          // Every lot is a sunken paper well.
          wellRect(g, px + 1, py + 1, cell - 2, cell - 2, PLOT, {
            light: CHROME_LIGHT,
            dark: MIX.deepTeal,
            thickness: cell >= 24 ? 2 : 1,
          });
          if (playing) {
            const corner = Math.max(6, Math.round(cell * 0.34));
            const cornerPoints = [
              [px + cell - 2, py + cell - 2],
              [px + cell - 2, py + cell - 2 - corner],
              [px + cell - 2 - corner, py + cell - 2],
            ] as const;
            if (this.demolishMode && kind) {
              pixelLine(g, px + 4, py + 4, px + cell - 4, py + cell - 4, NO_STEP, 2);
              pixelLine(g, px + cell - 4, py + 4, px + 4, py + cell - 4, NO_STEP, 2);
            } else if (!kind && canPlace(city, this.selected, x, y).ok) {
              ditherPolygon(g, cornerPoints, OK_STEP, { rowStep: 2, period: 4, duty: 2 });
            }
          }
        }
        if (kind && kind !== "road" && kind !== "water") {
          this.drawBuilding(g, kind, px + cell / 2, py + cell / 2, cell);
        }
      }
    }

    // Cursor: hard navy frame with cyan corner ticks.
    const cursorX = left + this.cursor.x * cell;
    const cursorY = top + this.cursor.y * cell;
    this.frame(g, cursorX + 1, cursorY + 1, cell - 2, cell - 2, CURSOR, 2);
    const tick = Math.max(3, Math.round(cell * 0.18));
    for (const [tx, ty, dx, dy] of [
      [cursorX + 1, cursorY + 1, 1, 1],
      [cursorX + cell - 3, cursorY + 1, -1, 1],
      [cursorX + 1, cursorY + cell - 3, 1, -1],
      [cursorX + cell - 3, cursorY + cell - 3, -1, -1],
    ] as const) {
      pixelRect(g, dx > 0 ? tx : tx - tick + 2, dy > 0 ? ty : ty - tick + 2, tick, 2, C.accent);
      pixelRect(g, dx > 0 ? tx : tx - tick + 2, dy > 0 ? ty : ty - tick + 2, 2, tick, C.accent);
    }

    if (this.hintCell) {
      this.dashedFrame(
        g,
        left + this.hintCell.x * cell + 2,
        top + this.hintCell.y * cell + 2,
        cell - 4,
        cell - 4,
        HINT,
        2,
        4,
        4,
      );
    }

    const zone = this.add
      .zone(left, top, size, size)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleBoardPointer(pointer));
    this.root?.add(zone);

    const note = this.currentNote();
    if (note) {
      const maxChars = Math.max(16, Math.floor((size - 16) / 7.2));
      const shown = note.length > maxChars ? `${note.slice(0, maxChars - 1)}…` : note;
      const noteHeight = 23;
      const below = top + size + 8;
      const noteY = metrics.compact
        ? top + size - noteHeight - 4
        : below + noteHeight <= this.scale.height
          ? below
          : top + size - noteHeight - 4;
      wellRect(g, left, noteY, size, noteHeight, PAPER, {
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, left + 4, noteY + 4, 4, noteHeight - 8, C.accent);
      this.label(left + 12, noteY + 4, shown, 12, INK);
    }
  }

  private drawRoadMarks(
    g: Phaser.GameObjects.Graphics,
    grid: Grid,
    x: number,
    y: number,
    px: number,
    py: number,
    cell: number,
  ): void {
    const cx = px + cell / 2;
    const cy = py + cell / 2;
    const horizontal =
      (x > 0 && cellAt(grid, x - 1, y) === "road") || (x < GRID - 1 && cellAt(grid, x + 1, y) === "road");
    const vertical =
      (y > 0 && cellAt(grid, x, y - 1) === "road") || (y < GRID - 1 && cellAt(grid, x, y + 1) === "road");
    const mark = Math.max(1, Math.round(cell * 0.06));
    if (horizontal || !vertical) {
      pixelLine(g, px + cell * 0.2, cy, px + cell * 0.8, cy, ROAD_LIGHT, mark);
    }
    if (vertical) {
      pixelLine(g, cx, py + cell * 0.2, cx, py + cell * 0.8, ROAD_LIGHT, mark);
    }
  }

  private drawBuilding(g: Phaser.GameObjects.Graphics, type: Placed, cx: number, cy: number, cell: number): void {
    const art = BUILDING_ART[type];
    const width = Math.max(...art.map((row) => row.length));
    const scale = Math.max(1, Math.min(3, Math.floor((cell - 2) / width)));
    pixelEllipse(g, cx, cy + Math.round(cell * 0.3), Math.round(cell * 0.3), Math.max(1, Math.round(cell * 0.08)), VGA.silver);
    stampSprite(g, art, BUILDING_PALETTE[type], cx, cy, scale);
  }

  private currentNote(): string {
    if (this.toastMessage) return this.toastMessage;
    const match = this.session.match;
    if (match.phase === "over") return "";
    if (match.eventNote) {
      const note = match.eventNote;
      match.eventNote = "";
      return note;
    }
    if (match.round === 0) {
      return `Level ${this.session.levelIndex}: reach ${match.level.targetPop} citizens in ${match.level.rounds} rounds. Build beside roads and follow demand.`;
    }
    if (match.city.money < BUILDINGS.park.cost) return "Low on cash - pass to collect taxes.";
    return "Pick a plot beside a road to build.";
  }

  /* --------------------------------- panel ---------------------------------- */

  private drawPanel(metrics: BoardMetrics): void {
    const panelWidth = metrics.panelWidth;
    const panelHeight = metrics.panelHeight;
    if (panelWidth < 40 || panelHeight < 40) return;
    const match = this.session.match;
    const e = economy(match.city);
    const g = this.add.graphics();
    this.root?.add(g);

    const pad = metrics.compact ? 6 : 10;
    const innerWidth = Math.max(120, Math.min(panelWidth - pad * 2, 560));
    const innerLeft = metrics.panelLeft + Math.round((panelWidth - innerWidth) / 2);
    let y = metrics.panelTop + pad;

    // Raised console with a hard shadow.
    hardShadow(g, metrics.panelLeft, metrics.panelTop, panelWidth, panelHeight, 2, INK);
    bevelRect(g, metrics.panelLeft, metrics.panelTop, panelWidth, panelHeight, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Title strip with a tiny pixel mark.
    const stripH = metrics.compact ? 18 : 22;
    const stripSize: PixelTextSize = metrics.compact ? 12 : 14;
    pixelRect(g, innerLeft, y, innerWidth, stripH, TITLE);
    pixelRect(g, innerLeft + 3, y + Math.round((stripH - 10) / 2), 10, 10, C.accent);
    pixelRect(g, innerLeft + 6, y + Math.round((stripH - 10) / 2) + 3, 4, 4, TITLE);
    this.label(
      innerLeft + 18,
      y + Math.round((stripH - (stripSize === 14 ? 17 : 15)) / 2),
      `LEVEL ${this.session.levelIndex}${this.session.endless ? "+" : ""} · ${match.level.name}`,
      stripSize,
      PAPER,
    );
    y += stripH + 4;

    // Target / best line.
    this.label(
      innerLeft,
      y,
      `Target ${match.level.targetPop} · ${match.level.rounds} rounds · ${match.level.strikes} strikes · best ${this.session.bestScore ?? "–"}`,
      12,
      MUTED,
    );
    y += 15 + 4;

    // Demand meters.
    this.sectionHeader(g, innerLeft, y, "DEMAND", innerWidth);
    this.label(innerLeft + innerWidth, y, `JOBS ${e.demand.jobs}`, 12, MUTED, 1);
    y += 15 + 2;
    for (const zone of ZONES) {
      const value = e.demand[zone.key];
      this.meterRow(
        g,
        innerLeft,
        y,
        innerWidth,
        `${zone.key} ${zone.label}`,
        String(value),
        value / 100,
        ZONE_COLORS[zone.key],
        CHROME,
      );
      y += 16;
    }
    y += 2;

    // Approval and cash-flow meters on roomy panels.
    if (panelHeight >= 420) {
      const happyTone = e.happy >= 60 ? VGA.lime : e.happy >= 30 ? VGA.yellow : VGA.red;
      this.meterRow(g, innerLeft, y, innerWidth, "APPROVAL", `${Math.round(e.happy)}%`, e.happy / 100, happyTone, CHROME);
      y += 16;
      const net = e.income - e.upkeep;
      this.signedMeter(
        g,
        innerLeft,
        y,
        innerWidth,
        "NET",
        `${net >= 0 ? "+" : "-"}${Math.abs(net)}`,
        net,
        Math.max(20, Math.abs(net)),
        VGA.lime,
        VGA.red,
      );
      y += 16 + 2;
    }

    // Build palette.
    this.sectionHeader(g, innerLeft, y, "BUILD", innerWidth);
    y += 15 + 2;
    const gap = 4;
    const cols = innerWidth >= 372 ? 4 : 2;
    const buttonH = metrics.compact ? 22 : 26;
    const buttonW = Math.floor((innerWidth - (cols - 1) * gap) / cols);
    BUILDING_TYPES.forEach((type, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const spec = BUILDINGS[type];
      const enabled = match.phase === "playing" && (match.city.cheatFree || match.city.money >= spec.cost);
      this.drawButton(
        g,
        innerLeft + col * (buttonW + gap),
        y + row * (buttonH + gap),
        buttonW,
        buttonH,
        {
          label: `${spec.label} ${spec.cost}`,
          enabled,
          active: this.selected === type && !this.demolishMode,
          onClick: () => {
            this.selected = type;
            this.demolishMode = false;
            this.renderAll();
          },
        },
      );
    });
    y += Math.ceil(BUILDING_TYPES.length / cols) * (buttonH + gap) + 4;

    // Round controls.
    const controls: PanelButton[] = [
      { label: "Pass", enabled: match.phase === "playing", onClick: () => this.passTurn() },
      {
        label: "Demolish",
        enabled: match.phase === "playing",
        active: this.demolishMode,
        onClick: () => this.toggleDemolish(),
      },
      { label: "Hint", enabled: match.phase === "playing", onClick: () => this.showHint() },
      { label: "Pad", enabled: true, active: this.padsVisible, onClick: () => this.togglePad() },
    ];
    const controlW = Math.floor((innerWidth - gap * (controls.length - 1)) / controls.length);
    controls.forEach((button, index) => {
      this.drawButton(g, innerLeft + index * (controlW + gap), y, controlW, buttonH, button);
    });
    y += buttonH + 6;

    // Note/legend at the bottom when there is room.
    const remaining = metrics.panelTop + panelHeight - pad - y;
    if (remaining >= 16) {
      const note = this.currentNote();
      if (note) this.label(innerLeft, y, note, 12, MUTED, 0, 0, false, innerWidth);
    }
  }

  private sectionHeader(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    title: string,
    width: number,
  ): void {
    this.label(x, y, title, 12, INK);
    const lineX = x + Math.round(title.length * 7.2) + 6;
    if (lineX < x + width - 4) this.groove(g, lineX, y + 6, x + width - lineX);
  }

  private groove(g: Phaser.GameObjects.Graphics, x: number, y: number, width: number): void {
    pixelRect(g, x, y, width, 1, CHROME_DARK);
    pixelRect(g, x, y + 1, width, 1, CHROME_LIGHT);
  }

  /** Segmented meter: colour swatch, label, sunken track and value. */
  private meterRow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    labelText: string,
    valueText: string,
    ratio: number,
    color: number,
    track: number,
  ): void {
    pixelRect(g, x, y + 4, 8, 8, color);
    this.label(x + 12, y, labelText, 12, INK);
    const barX = x + 110;
    const barW = Math.max(24, width - 110 - 30);
    wellRect(g, barX, y + 2, barW, 12, track === CHROME ? MIX.deepNavy : track, { thickness: 1 });
    const filled = Math.round((barW - 4) * clamp(ratio, 0, 1));
    for (let sx = 0; sx < filled; sx += 6) {
      pixelRect(g, barX + 2 + sx, y + 4, Math.min(4, filled - sx), 8, color);
    }
    this.label(x + width, y, valueText, 12, INK, 1);
  }

  /** Signed meter for cash flow: fills out from the centre, never tinted text. */
  private signedMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    labelText: string,
    valueText: string,
    value: number,
    range: number,
    positive: number,
    negative: number,
  ): void {
    pixelRect(g, x, y + 4, 8, 8, value >= 0 ? positive : negative);
    this.label(x + 12, y, labelText, 12, INK);
    const barX = x + 110;
    const barW = Math.max(24, width - 110 - 30);
    wellRect(g, barX, y + 2, barW, 12, MIX.deepNavy, { thickness: 1 });
    const mid = barX + Math.floor(barW / 2);
    pixelRect(g, mid, y + 2, 1, 12, CHROME_LIGHT);
    const span = Math.round(((barW - 4) / 2) * Math.min(1, Math.abs(value) / Math.max(1, range)));
    const color = value >= 0 ? positive : negative;
    const start = value >= 0 ? mid + 1 : mid - span;
    for (let sx = 0; sx < span; sx += 6) {
      pixelRect(g, start + sx, y + 4, Math.min(4, span - sx), 8, color);
    }
    this.label(x + width, y, valueText, 12, INK, 1);
  }

  private drawButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    button: PanelButton,
  ): void {
    if (button.active) {
      wellRect(g, x, y, width, height, TITLE, { thickness: 2 });
      pixelRect(g, x + 4, y + height - 4, width - 8, 2, C.accent);
    } else if (button.enabled) {
      bevelRect(g, x, y, width, height, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    } else {
      wellRect(g, x, y, width, height, CHROME, { thickness: 1 });
      ditherFill(g, x + 1, y + 1, width - 2, height - 2, CHROME, VGA.gray, DITHER.check25, 2);
    }
    const color = button.active ? PAPER : button.enabled ? INK : MUTED;
    this.label(x + width / 2, y + Math.round((height - 15) / 2), button.label, 12, color, 0.5, 0, true);
    if (button.enabled) {
      const zone = this.add
        .zone(x + width / 2, y + height / 2, width, height)
        .setInteractive({ useHandCursor: true });
      zone.on("pointerdown", button.onClick);
      this.root?.add(zone);
    }
  }

  /* --------------------------------- helpers -------------------------------- */

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness = 2,
  ): void {
    pixelRect(g, x, y, width, thickness, color);
    pixelRect(g, x, y + height - thickness, width, thickness, color);
    pixelRect(g, x, y, thickness, height, color);
    pixelRect(g, x + width - thickness, y, thickness, height, color);
  }

  private dashedFrame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness = 2,
    dash = 4,
    gap = 4,
  ): void {
    for (let i = 0; i < width; i += dash + gap) {
      const len = Math.min(dash, width - i);
      pixelRect(g, x + i, y, len, thickness, color);
      pixelRect(g, x + i, y + height - thickness, len, thickness, color);
    }
    for (let i = 0; i < height; i += dash + gap) {
      const len = Math.min(dash, height - i);
      pixelRect(g, x, y + i, thickness, len, color);
      pixelRect(g, x + width - thickness, y + i, thickness, len, color);
    }
  }

  private label(
    x: number,
    y: number,
    value: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
    bold = true,
    wrap?: number,
  ): Phaser.GameObjects.Text {
    const style = pixelTextStyle(size, hex(color), { bold });
    if (wrap) style.wordWrap = { width: wrap };
    const node = this.add.text(x, y, value, style).setOrigin(originX, originY);
    this.root?.add(node);
    return node;
  }
}
