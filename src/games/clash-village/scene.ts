/*
 * Phaser view for Clash Village. Rules live in logic.ts and campaign state in
 * session.ts; this file draws the village as a planning table - a dithered
 * green desktop, a raised silver console, sunken plot grids, stamped buildings
 * and a resource panel - and turns pointer, keyboard and touch-pad input into
 * session actions.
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
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARCH,
  CATS,
  DISTRICTS,
  GRID,
  KINDS,
  LVLNAME,
  METRICS,
  TROOPS,
  clamp,
  collides,
  getDef,
  upCost,
  type Battle,
  type BuildingCat,
  type BuildingDef,
  type TroopKind,
  type VillageMode,
} from "./logic";
import { ClashVillageSession, type BattleResult } from "./session";

const C = cartridge("clash-village");

/*
 * OS 9x chrome: silver machine, white paper, hard bevels. Text always sits on
 * paper or silver; status colour is carried by filled marks, never by tint.
 */
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;

/* Planning table: the cartridge owns the field, soil and accent. */
const DESKTOP = C.field;
const DESKTOP_DEEP = C.fieldDeep;
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SOIL = C.surface;
const SOIL_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const OK = VGA.lime;
const NO = VGA.red;

/* Board squares: green plots while planning, turned earth in battle. */
const PLOT_A = FIELD;
const PLOT_B = FIELD_DEEP;
const BATTLE_A = SOIL_DEEP;
const BATTLE_B = MIX.deepMaroon;
const RING = C.accent;

/* Building families keep one colour and one stamped shape each. */
const CAT_FILL: Record<BuildingCat, number> = {
  def: VGA.red,
  res: VGA.yellow,
  army: VGA.blue,
  trap: VGA.magenta,
  wall: VGA.silver,
  spec: VGA.cyan,
};
const CAT_SHADE: Record<BuildingCat, number> = {
  def: VGA.maroon,
  res: VGA.olive,
  army: VGA.navy,
  trap: VGA.purple,
  wall: VGA.gray,
  spec: VGA.teal,
};

/* Heat overlay steps, low to high: discrete palette steps, never blended. */
const HEAT_GROUND = [MIX.deepMaroon, VGA.maroon, VGA.red, VGA.yellow] as const;
const HEAT_AIR = [MIX.deepNavy, VGA.navy, VGA.blue, VGA.cyan] as const;

const METRIC_COLOR: Record<string, number> = {
  ground: VGA.red,
  air: VGA.cyan,
  blind: VGA.magenta,
  paths: VGA.yellow,
  resource: VGA.lime,
};

const PAD_CONTROLS = ["up", "down", "left", "right", "ok", "cancel", "heat", "range", "hint"] as const;

/* --------------------------- stamped pixel art --------------------------- */

const HALL_ART = [
  ".X....X.",
  "XwX..XwX",
  "XwXXXXwX",
  "XwXaaXwX",
  "XwXXXXwX",
  "XwXaaXwX",
  "XwXXXXwX",
  "XoXXXXoX",
  "XoXooXoX",
  ".o.oo.o.",
] as const;

const TURRET_ART = [
  "...XX...",
  "..XXXX..",
  ".XXooXX.",
  "XXoXXoXX",
  "XXoXXoXX",
  ".XXooXX.",
  "..XXXX..",
  "..X..X..",
  "..oooo..",
] as const;

const MINE_ART = [
  "...X....",
  "..XoX...",
  "...X....",
  "..XXX...",
  ".XXXXX..",
  "XXoXoXX.",
  "XXoXoXX.",
  ".oooooo.",
] as const;

const TENT_ART = [
  "....X....",
  "...XXX...",
  "..XXwXX..",
  ".XXwwwXX.",
  "XXXwwwXXX",
  "XXoXXXoXX",
  "XXoXXXoXX",
  ".ooooooo.",
] as const;

const BOMB_ART = [
  "......a..",
  ".....a...",
  "...XXX...",
  "..XXXXX..",
  ".XXXXXXX.",
  ".XXwXXXX.",
  ".XXXXXXX.",
  "..XXXXX..",
  "...ooo...",
] as const;

const WALL_ART = ["XXXX", "XooX", "XXXX", "XooX"] as const;

const STAMP_ART: Record<BuildingCat, readonly string[]> = {
  spec: HALL_ART,
  def: TURRET_ART,
  res: MINE_ART,
  army: TENT_ART,
  trap: BOMB_ART,
  wall: WALL_ART,
};

const stampPalette = (cat: BuildingCat): Record<string, number> => ({
  X: CAT_FILL[cat],
  o: CAT_SHADE[cat],
  w: CHROME_LIGHT,
  a: ACCENT,
});

const BARB_ART = [".Y.Y.", "YYYYY", ".YYY.", "YYYYY", ".Y.Y."] as const;
const ARCH_ART = ["..L..", ".LLL.", "..L..", ".LLL.", "..L.."] as const;
const GIANT_ART = ["..BBB..", ".BBBBB.", "BB.B.BB", "BBBBBBB", ".BBBBB.", ".B...B.", ".B...B."] as const;
const HERO_ART = ["...y...", "..CyC..", "CCCCCCC", ".CCCCC.", "..CCC..", "..CCC..", "..C.C.."] as const;

const TROOP_ART: Record<TroopKind, readonly string[]> = {
  barb: BARB_ART,
  arch: ARCH_ART,
  giant: GIANT_ART,
  hero: HERO_ART,
};

const TROOP_PALETTE: Record<TroopKind, Record<string, number>> = {
  barb: { Y: VGA.yellow },
  arch: { L: VGA.lime },
  giant: { B: VGA.blue },
  hero: { C: VGA.cyan, y: ACCENT },
};

const artWidth = (art: readonly string[]): number => Math.max(0, ...art.map((row) => row.length));

/* ------------------------------- interfaces ------------------------------ */

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  boardW: number;
  boardH: number;
  panel: { left: number; top: number; width: number; height: number };
  compact: boolean;
}

interface PanelButton {
  label: string;
  onClick: () => void;
  active?: boolean;
  enabled?: boolean;
}

interface PanelCtx {
  g: Phaser.GameObjects.Graphics;
  line: (text: string, size?: PixelTextSize, color?: number) => void;
  row: (buttons: PanelButton[], height?: number, gap?: number) => void;
  act: (fn: () => void) => () => void;
  baseFont: PixelTextSize;
  left: number;
  width: number;
  bottom: number;
}

export interface ClashSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onGbis: () => void;
}

const modeLabel = (mode: VillageMode): string =>
  mode === "hv" ? "Home Village" : mode === "bb" ? "Builder Base" : "Clan Capital";

const modeShort = (mode: VillageMode): string => (mode === "hv" ? "HV" : mode === "bb" ? "BB" : "CC");

const districtName = (id: string): string =>
  DISTRICTS.find((d) => d.id === id)?.name ?? (id === "barbarian" ? "Barbarian Camp" : id);

const shortName = (def: BuildingDef): string =>
  def.name
    .split(/[\s']+/)
    .map((word) => word[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

const truncate = (text: string, maxChars: number): string =>
  text.length > maxChars ? `${text.slice(0, Math.max(1, maxChars - 1))}…` : text;

export class ClashVillageScene extends Phaser.Scene {
  readonly session: ClashVillageSession;

  private readonly shell: GameShell;
  private readonly hooks: ClashSceneHooks;

  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private gridG: Phaser.GameObjects.Graphics | null = null;
  private heatG: Phaser.GameObjects.Graphics | null = null;
  private rangeG: Phaser.GameObjects.Graphics | null = null;
  private buildG: Phaser.GameObjects.Graphics | null = null;
  private battleG: Phaser.GameObjects.Graphics | null = null;
  private markG: Phaser.GameObjects.Graphics | null = null;
  private toastG: Phaser.GameObjects.Graphics | null = null;
  private labelLayer: Phaser.GameObjects.Container | null = null;
  private panelLayer: Phaser.GameObjects.Container | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;

  private metricsCache: BoardMetrics | null = null;
  private boardBounds: { left: number; top: number; cell: number; w: number; h: number } | null = null;
  private gridSignature = "";
  private marksSignature = "";
  private panelSignature = "";
  private panelY = 0;

  private cursor = { x: 0, y: 0 };
  private selectedId: string | null = null;
  private buildDef: BuildingDef | null = null;
  private moveFrom: string | null = null;
  private selTroop: TroopKind = "barb";
  private panelTab: "build" | "army" | "gbis" = "build";
  private shopCat: BuildingCat = "def";
  private padsVisible = false;
  private heatView = 0;
  private showRanges = false;
  private hintCell: { x: number; y: number } | null = null;
  private toastMessage = "";
  private toastUntil = 0;
  private hudAccumulator = 0;
  private clock = 0;

  constructor(shell: GameShell, hooks: ClashSceneHooks) {
    super("clash-village");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new ClashVillageSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
      onNote: (message) => this.toast(message),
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
        patternTexture(this, "clash-village-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-10);

    this.gridG = this.add.graphics();
    this.heatG = this.add.graphics();
    this.rangeG = this.add.graphics();
    this.buildG = this.add.graphics();
    this.labelLayer = this.add.container(0, 0);
    this.battleG = this.add.graphics();
    this.markG = this.add.graphics();
    this.panelLayer = this.add.container(0, 0);
    this.toastG = this.add.graphics();
    this.toastText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0, 1);

    this.padsVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padsVisible);

    this.bindInput();
    this.scale.on("resize", this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.teardown());
    this.renderAll();
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.clock += delta;
    const dt = Math.min(0.05, delta / 1000);
    if (!this.keysBlocked()) this.session.tick(dt);
    this.pollPad();
    this.drawBattle();
    this.drawMarks();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= 150) {
      this.hudAccumulator = 0;
      this.updateHud();
      this.renderPanelIfChanged();
    }
    if (this.toastMessage && this.clock > this.toastUntil) {
      this.toastMessage = "";
      this.drawToast();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.resetSelection();
    this.session.restart();
    this.afterAction();
  }

  /** Pause menu: wipes campaign progress and starts over at mission 1. */
  newGame(): void {
    this.closeDialogs();
    this.resetSelection();
    this.session.newGame();
    this.afterAction();
  }

  hint(): void {
    if (this.keysBlocked()) return;
    const hint = this.session.hint();
    this.hintCell = hint.cell ?? null;
    this.toast(hint.text);
    this.marksSignature = "";
    this.drawMarks();
  }

  /** Re-render after an external dialog changed session state. */
  refresh(): void {
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.renderAll();
    this.updateHud();
  }

  closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("gbis");
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.on("keydown", this.onKey, this);
  }

  private teardown(): void {
    this.scale.off("resize", this.onResize, this);
    this.input.off("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.off("keydown", this.onKey, this);
  }

  private readonly onResize = (): void => {
    this.wallpaper?.setSize(this.scale.width, this.scale.height);
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.metricsCache = null;
    this.renderAll();
  };

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.keysBlocked() || !this.boardBounds) return;
    const { left, top, cell, w: W, h: H } = this.boardBounds;
    const x = Math.floor((pointer.worldX - left) / cell);
    const y = Math.floor((pointer.worldY - top) / cell);
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    this.cursor = { x, y };
    this.activate();
  }

  private onKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (this.keysBlocked()) return;
    const phase = this.session.state.phase;
    const move: Record<string, readonly [number, number]> = {
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      KeyW: [0, -1],
      KeyS: [0, 1],
      KeyD: [1, 0],
    };
    const delta = move[event.code];
    if (delta && !(event.code === "KeyD" && phase === "attack")) {
      event.preventDefault();
      this.moveCursor(delta[0], delta[1]);
      return;
    }
    switch (event.code) {
      case "Enter":
      case "Space":
        event.preventDefault();
        this.activate();
        break;
      case "KeyA":
        event.preventDefault();
        this.session.primary();
        this.afterAction();
        break;
      case "KeyX":
        if (phase === "attack" || phase === "defense") {
          event.preventDefault();
          this.session.primary();
          this.afterAction();
        }
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4": {
        if (phase !== "attack") break;
        event.preventDefault();
        const kinds: TroopKind[] = ["barb", "arch", "giant", "hero"];
        this.selTroop = kinds[Number(event.code.slice(-1)) - 1] ?? "barb";
        this.renderPanelIfChanged(true);
        break;
      }
      case "KeyB":
        event.preventDefault();
        this.hooks.onGbis();
        break;
      case "KeyG":
        event.preventDefault();
        this.toggleHeat();
        break;
      case "KeyT":
        event.preventDefault();
        this.toggleRanges();
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyZ":
        if (event.ctrlKey) {
          event.preventDefault();
          this.session.undo();
          this.afterAction();
        }
        break;
      case "KeyY":
        if (event.ctrlKey) {
          event.preventDefault();
          this.session.redo();
          this.afterAction();
        }
        break;
      case "KeyF":
        if (phase === "attack") {
          event.preventDefault();
          this.session.rage();
        }
        break;
      case "KeyD":
        if (phase === "attack") {
          event.preventDefault();
          this.session.deployAllTroops();
        }
        break;
      default:
        break;
    }
  }

  private pollPad(): void {
    const pressed = PAD_CONTROLS.filter((control) => this.shell.consumePress(0, control));
    if (!pressed.length || this.keysBlocked()) return;
    for (const control of pressed) {
      if (control === "up") this.moveCursor(0, -1);
      else if (control === "down") this.moveCursor(0, 1);
      else if (control === "left") this.moveCursor(-1, 0);
      else if (control === "right") this.moveCursor(1, 0);
      else if (control === "ok") this.activate();
      else if (control === "cancel") this.resetSelection();
      else if (control === "heat") this.toggleHeat();
      else if (control === "range") this.toggleRanges();
      else if (control === "hint") this.hint();
    }
  }

  private moveCursor(dx: number, dy: number): void {
    const { w: W, h: H } = GRID[this.session.state.mode];
    this.cursor = {
      x: clamp(this.cursor.x + dx, 0, W - 1),
      y: clamp(this.cursor.y + dy, 0, H - 1),
    };
    this.drawMarks();
  }

  private activate(): void {
    if (this.keysBlocked()) return;
    const phase = this.session.state.phase;
    const { x, y } = this.cursor;
    if (phase === "build") {
      if (this.buildDef) {
        const result = this.session.placeBuilding(this.buildDef.id, x, y);
        this.toast(result.msg);
        if (result.ok) this.buildDef = null;
      } else if (this.moveFrom) {
        const result = this.session.moveBuilding(this.moveFrom, x, y);
        this.toast(result.msg);
        if (result.ok) this.moveFrom = null;
      } else {
        this.selectAt(x, y);
      }
      this.afterAction();
      return;
    }
    if (phase === "attack") {
      const ok = this.session.deployTroop(this.selTroop, x, y);
      if (!ok) this.toast("Deploy on the empty outer ring with troops left.");
      return;
    }
    if (phase === "defense" || phase === "final" || phase === "gameover") {
      this.session.primary();
      this.afterAction();
    }
  }

  private selectAt(x: number, y: number): void {
    const building = this.session.layout.buildings.find(
      (b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h,
    );
    this.selectedId = building ? building.id : null;
    this.toast(building ? `Selected ${building.def} Lv ${building.lvl}` : "");
  }

  private resetSelection(): void {
    this.selectedId = null;
    this.buildDef = null;
    this.moveFrom = null;
    this.hintCell = null;
    this.marksSignature = "";
    this.panelSignature = "";
    this.drawMarks();
    this.renderPanelIfChanged(true);
  }

  private toggleHeat(): void {
    this.heatView = (this.heatView + 1) % 3;
    this.toast(this.heatView === 0 ? "Heatmap off" : this.heatView === 1 ? "Heatmap ground" : "Heatmap air");
    this.drawHeat();
    this.renderPanelIfChanged(true);
  }

  private toggleRanges(): void {
    this.showRanges = !this.showRanges;
    this.drawRanges();
    this.renderPanelIfChanged(true);
  }

  private togglePad(): void {
    this.padsVisible = !this.padsVisible;
    this.shell.setPadsVisible(this.padsVisible);
    this.renderPanelIfChanged(true);
  }

  private toast(message: string): void {
    if (!message) {
      this.toastMessage = "";
      this.toastUntil = 0;
      this.drawToast();
      return;
    }
    this.toastMessage = message;
    this.toastUntil = this.clock + 2600;
    this.drawToast();
  }

  private afterAction(): void {
    this.gridSignature = "";
    this.marksSignature = "";
    this.panelSignature = "";
    this.renderAll();
    this.updateHud();
  }

  /* ------------------------------- dialogs -------------------------------- */

  private showResult(result: BattleResult): void {
    const state = this.session.state;
    let title = "Result";
    let body = "";
    if (result.kind === "attack") {
      title = result.cleared ? "Raid cleared!" : "Raid result";
      body =
        `${result.pct}% destroyed - ${result.stars} star(s). ` +
        `Loot +${result.loot.gold} gold / +${result.loot.elixir} elixir. ` +
        (result.cleared
          ? `Mission ${result.missionId} (${result.missionName}) complete.`
          : `Target: ${result.objective?.starsMin ?? 1} star & ${result.objective?.pctMin ?? 0}%.`);
    } else {
      title = result.survived ? "Base defended" : "Base destroyed";
      body =
        `Enemy destruction ${result.pct}% - ${result.stars} star(s). ` +
        (result.survived
          ? `Bonus +${result.bonus ?? 0} gold / +${result.bonus ?? 0} elixir.`
          : `Your hall fell in round ${state.round}.`);
    }
    const finalLabel =
      state.phase === "gameover"
        ? "Restart campaign"
        : state.lastResult?.kind === "attack" && state.lastResult.cleared
          ? this.session.endless
            ? "Next endless mission"
            : "Next mission"
          : "Next round";
    const actions: DialogAction[] = [
      {
        label: finalLabel,
        variant: "primary",
        onClick: () => {
          this.session.primary();
          this.afterAction();
        },
      },
    ];
    this.shell.showDialog("result", { title, body, actions });
  }

  /* ------------------------------- rendering ------------------------------ */

  private renderAll(): void {
    this.metricsCache = this.computeMetrics();
    const metrics = this.metricsCache;
    this.boardBounds = {
      left: metrics.left,
      top: metrics.top,
      cell: metrics.cell,
      w: GRID[this.session.state.mode].w,
      h: GRID[this.session.state.mode].h,
    };
    this.drawGrid();
    this.drawHeat();
    this.drawRanges();
    this.drawBuildings();
    this.drawBattle();
    this.drawMarks();
    this.drawToast();
    this.renderPanelIfChanged(true);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = 6;
    const { w: GW, h: GH } = GRID[this.session.state.mode];
    const wide = width >= 760 && width / Math.max(1, height) >= 1.05;
    if (wide) {
      const panelWidth = clamp(width * 0.3, 260, 360);
      const availW = width - panelWidth - margin * 3;
      const availH = height - margin * 2;
      const cell = clamp(Math.min(availW / GW, availH / GH), 5, 26);
      const boardW = cell * GW;
      const boardH = cell * GH;
      return {
        left: margin + (availW - boardW) / 2,
        top: margin + (availH - boardH) / 2,
        cell,
        boardW,
        boardH,
        panel: { left: width - panelWidth - margin, top: margin, width: panelWidth, height: height - margin * 2 },
        compact: false,
      };
    }
    const availH = height * 0.55;
    const cell = clamp(Math.min((width - margin * 2) / GW, availH / GH), 4, 24);
    const boardW = cell * GW;
    const boardH = cell * GH;
    return {
      left: (width - boardW) / 2,
      top: margin,
      cell,
      boardW,
      boardH,
      panel: {
        left: margin,
        top: margin + boardH + 6,
        width: width - margin * 2,
        height: Math.max(80, height - (margin + boardH + 6) - margin),
      },
      compact: true,
    };
  }

  private drawGrid(): void {
    const g = this.gridG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const state = this.session.state;
    const inBattle = !!state.battle;
    const signature = [state.mode, metrics.cell, metrics.left, metrics.top, state.phase, inBattle ? 1 : 0].join("|");
    if (signature === this.gridSignature) return;
    this.gridSignature = signature;
    g.clear();

    const { left, top, cell, boardW, boardH } = metrics;

    // Raised drafting frame around a sunken map well.
    hardShadow(g, left - 5, top - 5, boardW + 10, boardH + 10, 2, INK);
    bevelRect(g, left - 5, top - 5, boardW + 10, boardH + 10, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, left - 1, top - 1, boardW + 2, boardH + 2, inBattle ? BATTLE_B : PLOT_B, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    const { w: W, h: H } = GRID[state.mode];
    const myRaid = !!state.battle && !state.battle.auto && !state.battle.done;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        const checker = (x + y) % 2 === 0;
        pixelRect(g, px, py, cell, cell, inBattle ? (checker ? BATTLE_A : BATTLE_B) : checker ? PLOT_A : PLOT_B);
        if (cell >= 8) {
          // Embossed plot: dark on top/left, soil light on bottom/right.
          pixelRect(g, px, py, cell, 1, inBattle ? MIX.deepMaroon : FIELD_DEEP);
          pixelRect(g, px, py, 1, cell, inBattle ? MIX.deepMaroon : FIELD_DEEP);
          pixelRect(g, px, py + cell - 1, cell, 1, SOIL);
          pixelRect(g, px + cell - 1, py, 1, cell, SOIL);
        }
      }
    }
    if (state.mode === "bb") {
      const riverX = left + 24 * cell;
      ditherFill(g, riverX - 5, top, 4, boardH, VGA.blue, VGA.cyan, DITHER.check50, 2);
      pixelRect(g, riverX - 1, top, 3, boardH, VGA.blue);
      ditherFill(g, riverX + 2, top, 4, boardH, VGA.blue, VGA.cyan, DITHER.check50, 2);
    }
    if (myRaid) {
      this.dashedFrame(g, left + 1, top + 1, boardW - 2, boardH - 2, RING, 2, 6, 6);
      this.cornerTicks(g, left - 3, top - 3, boardW + 6, boardH + 6, ACCENT, 8, 2);
    }
  }

  private drawHeat(): void {
    const g = this.heatG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    if (!this.heatView) return;
    const analysis = this.session.analysis();
    const field = this.heatView === 1 ? analysis.ground : analysis.air;
    const max = Math.max(0.001, analysis.maxRef || 1);
    const steps = this.heatView === 1 ? HEAT_GROUND : HEAT_AIR;
    const { w: W, h: H } = GRID[this.session.state.mode];
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const value = field[y * W + x] ?? 0;
        if (value <= 0) continue;
        const t = clamp(value / max, 0, 1);
        const index = Math.min(steps.length - 1, Math.floor(t * steps.length));
        const step = steps[index] ?? steps[0];
        pixelRect(g, metrics.left + x * metrics.cell, metrics.top + y * metrics.cell, metrics.cell, metrics.cell, step);
      }
    }
  }

  private drawRanges(): void {
    const g = this.rangeG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    if (!this.showRanges) return;
    const mode = this.session.state.mode;
    for (const building of this.session.layout.buildings) {
      const def = getDef(mode, building.def);
      if (!def?.range) continue;
      const cx = metrics.left + (building.x + building.w / 2) * metrics.cell;
      const cy = metrics.top + (building.y + building.h / 2) * metrics.cell;
      const color = def.hits === "A" ? VGA.cyan : def.hits === "g" ? VGA.red : VGA.magenta;
      const radius = Math.round(def.range * metrics.cell);
      pixelEllipseOutline(g, cx, cy, radius, radius, color, metrics.cell >= 10 ? 2 : 1);
    }
  }

  private drawBuildings(): void {
    const g = this.buildG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    g.clear();
    this.labelLayer?.removeAll(true);
    if (this.session.state.battle) return;
    const mode = this.session.state.mode;
    for (const building of this.session.layout.buildings) {
      const def = getDef(mode, building.def);
      if (!def) continue;
      const px = metrics.left + building.x * metrics.cell;
      const py = metrics.top + building.y * metrics.cell;
      const w = building.w * metrics.cell;
      const h = building.h * metrics.cell;
      if (w < 2 || h < 2) continue;

      // Stamped building block: raised bevel, family fill, art on top.
      bevelRect(g, px + 1, py + 1, w - 2, h - 2, {
        fill: CAT_FILL[def.cat],
        light: CHROME_LIGHT,
        dark: CAT_SHADE[def.cat],
        thickness: Math.min(2, Math.max(1, Math.floor(metrics.cell / 6))),
      });
      const art = STAMP_ART[def.cat];
      const scale = Math.max(1, Math.min(4, Math.floor((Math.min(w, h) - 2) / Math.max(1, artWidth(art)))));
      stampSprite(g, art, stampPalette(def.cat), px + w / 2, py + h / 2, scale);

      // Level pips along the bottom edge.
      const level = building.lvl || 1;
      if (level > 1) {
        const pips = Math.min(6, level);
        for (let pip = 0; pip < pips; pip += 1) {
          pixelRect(g, px + 3 + pip * 3, py + h - 4, 2, 2, ACCENT);
        }
      }

      // Short name only when the plot is big enough for 12px type.
      if (Math.min(w, h) >= 36) {
        const text = shortName(def);
        const shadow = this.add
          .text(px + w / 2 + 1, py + h / 2 + 1, text, pixelTextStyle(12, hex(INK), { bold: true }))
          .setOrigin(0.5);
        const front = this.add
          .text(px + w / 2, py + h / 2, text, pixelTextStyle(12, hex(PAPER), { bold: true }))
          .setOrigin(0.5);
        this.labelLayer?.add(shadow);
        this.labelLayer?.add(front);
      }
    }
  }

  private drawMarks(): void {
    const g = this.markG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const state = this.session.state;
    const signature = [
      this.cursor.x,
      this.cursor.y,
      this.selectedId ?? "",
      this.buildDef?.id ?? "",
      this.moveFrom ?? "",
      this.hintCell ? `${this.hintCell.x},${this.hintCell.y}` : "",
      state.phase,
      metrics.cell,
    ].join("|");
    if (signature === this.marksSignature) return;
    this.marksSignature = signature;
    g.clear();
    const { cell } = metrics;
    const cursorX = metrics.left + this.cursor.x * cell;
    const cursorY = metrics.top + this.cursor.y * cell;

    this.frame(g, cursorX + 1, cursorY + 1, cell - 2, cell - 2, RING, 2);
    this.cornerTicks(g, cursorX, cursorY, cell, cell, RING, Math.max(3, Math.round(cell * 0.22)), 2);

    if (state.phase !== "build") {
      if (this.hintCell) this.targetMark(g, metrics, this.hintCell, ACCENT);
      return;
    }
    const selected = this.selectedId
      ? this.session.layout.buildings.find((b) => b.id === this.selectedId)
      : undefined;
    if (selected) {
      const sx = metrics.left + selected.x * cell;
      const sy = metrics.top + selected.y * cell;
      this.frame(g, sx - 1, sy - 1, selected.w * cell + 2, selected.h * cell + 2, ACCENT, 2);
      pixelEllipseOutline(
        g,
        sx + (selected.w * cell) / 2,
        sy + (selected.h * cell) / 2,
        Math.round((selected.w * cell) / 2) + 4,
        Math.round((selected.h * cell) / 2) + 4,
        ACCENT,
        1,
      );
    }
    if (this.buildDef) {
      const ok = this.session.canPlace(this.buildDef, this.cursor.x, this.cursor.y).ok;
      const w = this.buildDef.w * cell;
      const h = this.buildDef.h * cell;
      ditherFill(g, cursorX, cursorY, w, h, ok ? MIX.deepGreen : MIX.deepMaroon, ok ? OK : NO, DITHER.check50, 2);
      this.frame(g, cursorX, cursorY, w, h, ok ? OK : NO, 2);
      if (w >= 20 && h >= 20) this.verdictMark(g, cursorX + w - 10, cursorY + 10, ok);
    }
    if (this.moveFrom) {
      const building = this.session.layout.buildings.find((b) => b.id === this.moveFrom);
      if (building) {
        const others = this.session.layout.buildings.filter((b) => b.id !== this.moveFrom);
        const { w: W, h: H } = GRID[state.mode];
        const ok = !collides(others, this.cursor.x, this.cursor.y, building.w, building.h, W, H, null, state.mode);
        const w = building.w * cell;
        const h = building.h * cell;
        ditherPolygon(
          g,
          [
            [cursorX, cursorY],
            [cursorX + w, cursorY],
            [cursorX + w, cursorY + h],
            [cursorX, cursorY + h],
          ] as const,
          ok ? ACCENT : NO,
          { rowStep: 4, period: 6, duty: 3 },
        );
        this.frame(g, cursorX, cursorY, w, h, ok ? ACCENT : NO, 2);
        if (w >= 20 && h >= 20) this.verdictMark(g, cursorX + w - 10, cursorY + 10, ok);
      }
    }
    if (this.hintCell) this.targetMark(g, metrics, this.hintCell, ACCENT);
  }

  private drawBattle(): void {
    const g = this.battleG;
    const metrics = this.metricsCache;
    if (!g || !metrics) return;
    const battle = this.session.state.battle;
    g.clear();
    if (battle) this.drawBattleEntities(g, battle, metrics);
  }

  private drawBattleEntities(g: Phaser.GameObjects.Graphics, battle: Battle, metrics: BoardMetrics): void {
    const { cell } = metrics;
    for (const building of battle.buildings) {
      const px = metrics.left + building.x * cell;
      const py = metrics.top + building.y * cell;
      const w = building.w * cell;
      const h = building.h * cell;
      if (w < 2 || h < 2) continue;
      if (building.dead) {
        ditherFill(g, px + 1, py + 1, w - 2, h - 2, MIX.deepGray, VGA.gray, DITHER.check25, 2);
        this.frame(g, px, py, w, h, INK, 1);
        continue;
      }
      pixelRect(g, px + 1, py + 1, w - 2, h - 2, CAT_FILL[building.cat]);
      this.frame(g, px, py, w, h, INK, 1);
      pixelRect(g, px + 1, py + 1, w - 2, 2, CHROME_LIGHT);
      const barH = Math.max(2, Math.round(cell * 0.16));
      wellRect(g, px + 2, py + 2, w - 4, barH + 2, MIX.deepGray, { thickness: 1 });
      const ratio = clamp(building.hp / Math.max(1, building.maxHp), 0, 1);
      pixelRect(g, px + 3, py + 3, Math.round((w - 6) * ratio), barH, ratio > 0.4 ? OK : NO);
      if (building.l > 1) {
        for (let pip = 0; pip < Math.min(4, building.l); pip += 1) {
          pixelRect(g, px + 3 + pip * 3, py + h - 4, 2, 2, ACCENT);
        }
      }
      if (w >= 14 && h >= 14 && ratio < 0.35) {
        const tx = px + w - 6;
        const ty = py + 2;
        fillPolygon(g, [[tx, ty], [tx + 6, ty + 10], [tx - 6, ty + 10]] as const, VGA.yellow);
        pixelRect(g, tx - 1, ty + 3, 2, 4, VGA.red);
        pixelRect(g, tx - 1, ty + 8, 2, 2, VGA.red);
      }
    }
    for (const troop of battle.troops) {
      const px = metrics.left + troop.x * cell;
      const py = metrics.top + troop.y * cell;
      const art = TROOP_ART[troop.k];
      const scale = Math.max(1, Math.min(3, Math.round(cell / 9)));
      pixelEllipse(g, px, py + Math.round(cell * 0.3), Math.round(cell * 0.26), Math.max(1, Math.round(cell * 0.09)), MIX.deepGray);
      stampSprite(g, art, TROOP_PALETTE[troop.k], px, py, scale);
      const ratio = clamp(troop.hp / Math.max(1, troop.maxHp), 0, 1);
      const barW = Math.max(6, Math.round(cell * 0.9));
      const barY = py - Math.round(cell * 0.45) - 4;
      pixelRect(g, px - barW / 2, barY, barW, 3, INK);
      pixelRect(g, px - barW / 2 + 1, barY + 1, Math.round((barW - 2) * ratio), 1, ratio > 0.4 ? OK : NO);
    }
    for (const fx of battle.fx) {
      const age = battle.clock - fx.born;
      if (age < 0 || age > fx.ttl) continue;
      const ratio = clamp(1 - age / fx.ttl, 0, 1);
      const x = fx.x !== undefined ? metrics.left + fx.x * cell : 0;
      const y = fx.y !== undefined ? metrics.top + fx.y * cell : 0;
      if (fx.type === "shot") {
        const x0 = metrics.left + (fx.x0 ?? 0) * cell;
        const y0 = metrics.top + (fx.y0 ?? 0) * cell;
        const x1 = metrics.left + (fx.x1 ?? 0) * cell;
        const y1 = metrics.top + (fx.y1 ?? 0) * cell;
        const color = fx.kind === "arrow" ? VGA.white : fx.kind === "ball" ? VGA.yellow : VGA.magenta;
        const head = 0.55 + ratio * 0.45;
        pixelLine(g, x0, y0, x0 + (x1 - x0) * head, y0 + (y1 - y0) * head, color, 2);
      } else if (fx.type === "boom") {
        const radius = Math.max(3, ((fx.r ?? 8) * cell) / 10);
        const step = ratio > 0.66 ? VGA.white : ratio > 0.33 ? VGA.yellow : VGA.red;
        const r = Math.max(2, Math.round(radius * ratio));
        pixelEllipse(g, x, y, r, r, step);
        pixelEllipseOutline(g, x, y, r + 2, r + 2, step, 1);
      } else if (fx.type === "splash") {
        const r = Math.max(4, Math.round(cell * 0.6));
        pixelEllipseOutline(g, x, y, r, r, VGA.red, 1);
        pixelEllipseOutline(g, x, y, Math.max(2, r - 3), Math.max(2, r - 3), VGA.yellow, 1);
      } else if (fx.type === "dep") {
        pixelEllipseOutline(g, x, y, Math.max(4, Math.round(cell * 0.7)), Math.max(4, Math.round(cell * 0.7)), RING, 2);
        pixelRect(g, x - 2, y - 2, 4, 4, PAPER);
      } else if (fx.type === "ring") {
        const r = Math.max(2, Math.round((fx.r ?? 0) * cell));
        pixelEllipseOutline(g, x, y, r, r, CHROME, 1);
      } else if (fx.type === "rage") {
        const r = Math.max(4, Math.round(3.5 * cell));
        pixelEllipseOutline(g, x, y, r, r, VGA.magenta, 2);
        pixelEllipseOutline(g, x, y, Math.max(2, r - 4), Math.max(2, r - 4), VGA.yellow, 1);
      } else if (fx.type === "slash") {
        const angle = ((fx.ang ?? 0) * Math.PI) / 180;
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        const nx = -dy;
        const ny = dx;
        pixelLine(g, x + nx * 6 - dx * 8, y + ny * 6 - dy * 8, x + nx * 6 + dx * 8, y + ny * 6 + dy * 8, VGA.white, 2);
        pixelLine(g, x - nx * 6 - dx * 8, y - ny * 6 - dy * 8, x - nx * 6 + dx * 8, y - ny * 6 + dy * 8, VGA.yellow, 1);
      }
    }
  }

  private drawToast(): void {
    const g = this.toastG;
    const metrics = this.metricsCache;
    if (!g || !this.toastText || !metrics) return;
    g.clear();
    const text = truncate(this.toastMessage, Math.max(8, Math.floor((metrics.boardW - 24) / 7.2)));
    this.toastText.setText(text);
    this.toastText.setVisible(!!text);
    if (!text) return;
    const boxW = Math.round(text.length * 7.2) + 16;
    const boxH = 20;
    const boxX = Math.round(metrics.left + metrics.boardW / 2 - boxW / 2);
    const boxY = metrics.top + metrics.boardH - boxH - 4;
    hardShadow(g, boxX, boxY, boxW, boxH, 2, INK);
    bevelRect(g, boxX, boxY, boxW, boxH, { fill: PAPER, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });
    pixelRect(g, boxX + 4, boxY + 4, 4, boxH - 8, ACCENT);
    this.toastText.setPosition(boxX + 12, boxY + boxH - 5);
  }

  /* -------------------------------- panel --------------------------------- */

  private renderPanelIfChanged(force = false): void {
    const state = this.session.state;
    const battle = state.battle;
    const signature = [
      state.phase,
      state.mode,
      state.levels[state.mode],
      state.district,
      Math.floor(state.gold),
      Math.floor(state.elixir),
      this.session.armyTotal,
      this.session.armyCap,
      this.selectedId ?? "",
      this.buildDef?.id ?? "",
      this.moveFrom ?? "",
      this.panelTab,
      this.shopCat,
      this.heatView,
      this.showRanges ? 1 : 0,
      this.padsVisible ? 1 : 0,
      this.selTroop,
      this.session.gbis.profile,
      this.session.analysis().rating,
      state.mission,
      state.round,
      battle ? `${battle.pct}|${battle.stars}|${Math.ceil(battle.time)}|${battle.done ? 1 : 0}` : "",
      state.lastResult ? `${state.lastResult.kind}|${state.lastResult.pct}` : "",
    ].join("~");
    if (!force && signature === this.panelSignature) return;
    this.panelSignature = signature;
    this.renderPanel();
  }

  private renderPanel(): void {
    const metrics = this.metricsCache;
    const layer = this.panelLayer;
    if (!metrics || !layer) return;
    layer.removeAll(true);
    const p = metrics.panel;
    if (p.width < 40 || p.height < 40) return;
    const g = this.add.graphics();
    layer.add(g);

    // Raised console with a hard shadow; content sits inside a padded well.
    hardShadow(g, p.left, p.top, p.width, p.height, 2, INK);
    bevelRect(g, p.left, p.top, p.width, p.height, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    const pad = metrics.compact ? 6 : 8;
    const left = p.left + pad;
    const width = p.width - pad * 2;
    const bottom = p.top + p.height - pad;
    const compact = metrics.compact;
    const baseFont: PixelTextSize = 12;
    this.panelY = p.top + pad;

    const line = (text: string, size: PixelTextSize = baseFont, color: number = INK): void => {
      if (this.panelY >= bottom) return;
      const maxChars = Math.max(8, Math.floor(width / (size * 0.62)));
      this.panelLabel(left, this.panelY, truncate(text, maxChars), size, color);
      this.panelY += size + 3;
    };

    const row = (buttons: PanelButton[], height = compact ? 18 : 20, gap = 3): void => {
      if (this.panelY >= bottom) return;
      const bw = (width - gap * (buttons.length - 1)) / buttons.length;
      buttons.forEach((spec, index) => {
        this.drawPanelButton(g, left + index * (bw + gap), this.panelY, bw, height, spec);
      });
      this.panelY += height + 3;
    };

    const act = (fn: () => void): (() => void) => () => {
      fn();
      this.afterAction();
    };

    const state = this.session.state;
    if (state.phase === "build") {
      const mission = this.session.mission;
      this.drawPanelTitle(
        g,
        left,
        width,
        `Mission ${state.mission}${this.session.endless ? "+" : ""} - ${mission.name}`,
        compact,
      );
      if (!compact) {
        line(
          `Target ${mission.objective.starsMin} star & ${mission.objective.pctMin}% - ${modeLabel(mission.mode)} ${LVLNAME[mission.mode]} ${mission.hall}`,
          baseFont,
          MUTED,
        );
      }
      // On short screens the shell HUD chips already carry gold/elixir/army.
      if (!compact || p.height >= 240) {
        this.resourceWells(g, left, this.panelY, width, 28);
        this.panelY += 28 + 4;
      }
      row([
        { label: modeLabel(state.mode), onClick: act(() => this.session.cycleMode()) },
        { label: `${LVLNAME[state.mode]} ${this.session.level}`, onClick: act(() => this.session.cycleLevel(1)) },
      ]);
      if (state.mode === "cc") {
        row([
          {
            label: districtName(this.session.district),
            onClick: act(() => {
              const index = DISTRICTS.findIndex((d) => d.id === this.session.district);
              const next = DISTRICTS[(index + 1) % DISTRICTS.length];
              if (next) this.session.setDistrict(next.id);
            }),
          },
        ]);
      }
      row([
        { label: "Attack (A)", onClick: act(() => this.session.startAttack()), active: true },
        { label: "Defend", onClick: act(() => this.session.startDefense()) },
      ]);
      row([
        { label: this.heatView ? `Heat ${this.heatView}` : "Heat", onClick: () => this.toggleHeat(), active: this.heatView > 0 },
        { label: "Range", onClick: () => this.toggleRanges(), active: this.showRanges },
        { label: "GBIS", onClick: () => this.hooks.onGbis() },
        { label: "Pad", onClick: () => this.togglePad(), active: this.padsVisible },
      ]);
      row(
        [
          { label: "Build", onClick: () => { this.panelTab = "build"; this.renderPanelIfChanged(true); }, active: this.panelTab === "build" },
          { label: "Army", onClick: () => { this.panelTab = "army"; this.renderPanelIfChanged(true); }, active: this.panelTab === "army" },
          { label: "GBIS", onClick: () => { this.panelTab = "gbis"; this.renderPanelIfChanged(true); }, active: this.panelTab === "gbis" },
        ],
        compact ? 16 : 18,
      );
      const ctx: PanelCtx = { g, line, row, act, baseFont, left, width, bottom };
      if (this.panelTab === "build") this.renderBuildTab(ctx);
      else if (this.panelTab === "army") this.renderArmyTab(ctx);
      else this.renderGbisTab(ctx);
      row([
        { label: "Undo", onClick: act(() => this.session.undo()) },
        { label: "Redo", onClick: act(() => this.session.redo()) },
        { label: "Hint", onClick: () => this.hint() },
      ]);
      return;
    }

    const battle = state.battle;
    if (battle && (state.phase === "attack" || state.phase === "defense")) {
      const raid = state.phase === "attack";
      this.drawPanelTitle(g, left, width, `${raid ? "Raid" : "Defense"} - ${battle.pct}% - ${battle.stars} star(s)`, compact);
      line(`Time ${Math.max(0, Math.ceil(battle.time))}s - troops ${battle.troops.length} - ${modeLabel(state.mode)}`, baseFont, MUTED);
      if (raid) {
        row(
          [
            { label: `Barb ${battle.army.barb}`, onClick: () => { this.selTroop = "barb"; this.renderPanelIfChanged(true); }, active: this.selTroop === "barb" },
            { label: `Arch ${battle.army.arch}`, onClick: () => { this.selTroop = "arch"; this.renderPanelIfChanged(true); }, active: this.selTroop === "arch" },
            { label: `Giant ${battle.army.giant}`, onClick: () => { this.selTroop = "giant"; this.renderPanelIfChanged(true); }, active: this.selTroop === "giant" },
            { label: `Hero ${battle.army.hero}`, onClick: () => { this.selTroop = "hero"; this.renderPanelIfChanged(true); }, active: this.selTroop === "hero" },
          ],
          compact ? 16 : 18,
        );
        row([
          { label: "Deploy all (D)", onClick: () => { this.session.deployAllTroops(); this.drawBattle(); } },
          { label: "Rage (F)", onClick: () => { this.session.rage(); this.drawBattle(); }, enabled: !battle.rageUsed },
          { label: "End (X)", onClick: act(() => this.session.endAttack()), active: true },
        ]);
      } else {
        row([{ label: "Skip defense (X)", onClick: act(() => this.session.skipDefense()), active: true }]);
      }
      const analysis = this.session.analysis();
      line(`GBIS ${analysis.rating} (${analysis.grade[0]}) - confidence ${this.session.confidence()}% ${this.session.confidenceStatus()}`, baseFont, MUTED);
      line("Tap the outer ring to deploy. Arrows move, Enter deploys.", baseFont, MUTED);
      return;
    }

    const result = state.lastResult;
    this.drawPanelTitle(g, left, width, state.phase === "gameover" ? "Game over" : "Round report", compact);
    if (result?.kind === "attack") {
      line(`${result.pct}% destroyed - ${result.stars} star(s) - +${result.loot.gold}g/+${result.loot.elixir}e`, baseFont, MUTED);
    } else if (result?.kind === "defense") {
      line(`${result.survived ? "Survived" : "Fallen"} - enemy ${result.pct}% ${result.stars} star(s)`, baseFont, MUTED);
    }
    if (state.phase === "gameover") line("Hall destroyed. Restart the campaign.", baseFont, NO);
    row([
      {
        label: state.phase === "gameover" ? "Restart" : "Next round",
        onClick: act(() => this.session.primary()),
        active: true,
      },
    ]);
  }

  private drawPanelTitle(
    g: Phaser.GameObjects.Graphics,
    x: number,
    width: number,
    text: string,
    compact: boolean,
  ): void {
    const stripH = compact ? 18 : 22;
    const size: PixelTextSize = compact ? 12 : 14;
    const y = this.panelY;
    pixelRect(g, x, y, width, stripH, TITLE);
    const markY = y + Math.round((stripH - 10) / 2);
    pixelRect(g, x + 3, markY, 10, 10, ACCENT);
    pixelRect(g, x + 6, markY + 3, 4, 4, TITLE);
    const maxChars = Math.max(6, Math.floor((width - 24) / (size * 0.62)));
    this.panelLabel(x + 18, y + stripH / 2, truncate(text, maxChars), size, PAPER, 0, 0.5);
    this.panelY = y + stripH + 4;
  }

  private resourceWells(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const state = this.session.state;
    const specs: Array<{ label: string; value: string; color: number }> = [
      { label: "GOLD", value: String(Math.floor(state.gold)), color: VGA.yellow },
      { label: "ELIXIR", value: String(Math.floor(state.elixir)), color: VGA.magenta },
      { label: "ARMY", value: `${this.session.armyTotal}/${this.session.armyCap}`, color: VGA.cyan },
    ];
    const gap = 3;
    const bw = Math.floor((width - gap * (specs.length - 1)) / specs.length);
    specs.forEach((spec, index) => {
      const bx = x + index * (bw + gap);
      bevelRect(g, bx, y, bw, height, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 1 });
      pixelRect(g, bx + 4, y + 4, 6, 6, spec.color);
      this.panelLabel(bx + 13, y + 2, spec.label, 12, INK);
      this.panelLabel(bx + 4, y + 15, spec.value, 12, INK);
    });
  }

  private renderBuildTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    const mode = this.session.state.mode;
    const catalog = this.session.catalog();
    const cats = (["def", "res", "army", "trap", "spec"] as BuildingCat[]).filter(
      (cat) => (catalog[cat]?.length ?? 0) > 0,
    );
    if (!cats.includes(this.shopCat)) this.shopCat = cats[0] ?? "def";
    row(
      cats.map((cat) => ({
        label: CATS[cat].label.slice(0, 4),
        onClick: () => {
          this.shopCat = cat;
          this.renderPanelIfChanged(true);
        },
        active: this.shopCat === cat,
      })),
      15,
      2,
    );
    const defs = catalog[this.shopCat] ?? [];
    const metrics = this.metricsCache;
    if (!metrics) return;
    const pad = metrics.compact ? 6 : 8;
    const width = metrics.panel.width - pad * 2;
    const columns = 3;
    const gap = 3;
    const bw = (width - gap * (columns - 1)) / columns;
    const bh = metrics.compact ? 14 : 18;
    const startY = this.panelY;
    defs.forEach((def, index) => {
      const col = index % columns;
      const rowIndex = Math.floor(index / columns);
      const x = metrics.panel.left + pad + col * (bw + gap);
      const by = startY + rowIndex * (bh + gap);
      if (by + bh > metrics.panel.top + metrics.panel.height - pad) return;
      const count = this.session.countFor(def.id);
      const max = this.session.maxFor(def);
      const label = `${def.name.length > 10 ? `${def.name.slice(0, 9)}.` : def.name} ${count}/${max}`;
      const active = this.buildDef?.id === def.id;
      this.drawPanelButton(ctx.g, x, by, bw, bh, {
        label,
        active,
        onClick: () => {
          this.buildDef = this.buildDef?.id === def.id ? null : def;
          this.moveFrom = null;
          this.selectedId = null;
          this.marksSignature = "";
          this.drawMarks();
          this.renderPanelIfChanged(true);
        },
      });
    });
    this.panelY = startY + Math.ceil(defs.length / columns) * (bh + gap) + 2;

    const selected = this.selectedId
      ? this.session.layout.buildings.find((b) => b.id === this.selectedId)
      : undefined;
    const def = selected ? getDef(mode, selected.def) : null;
    if (selected && def) {
      line(`Selected ${def.name} Lv ${selected.lvl} (${def.w}x${def.h})`, baseFont);
      const cost = upCost(def, selected.lvl);
      row([
        { label: `Up ${cost.gold}g/${cost.elixir}e`, onClick: act(() => this.session.upgradeBuilding(selected.id)) },
        {
          label: "Move",
          onClick: () => {
            this.moveFrom = selected.id;
            this.buildDef = null;
            this.marksSignature = "";
            this.drawMarks();
            this.renderPanelIfChanged(true);
          },
        },
        { label: "Del", onClick: act(() => this.session.deleteBuilding(selected.id)) },
      ]);
    } else {
      line("Tap a building on the board to inspect it.", baseFont, MUTED);
    }
  }

  private renderArmyTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    line(`Army ${this.session.armyTotal}/${this.session.armyCap} - elixir ${Math.floor(this.session.state.elixir)}`, baseFont);
    for (const kind of KINDS) {
      row([
        {
          label: `${TROOPS[kind].label} ${this.session.state.army[kind]} (+${TROOPS[kind].cost} elixir)`,
          onClick: act(() => this.session.trainTroop(kind)),
        },
      ]);
    }
    line("The Hero joins every attack automatically.", baseFont, MUTED);
    line("Barracks and Army Camps raise the army cap.", baseFont, MUTED);
    line("Hero rage: press F in battle (once per raid).", baseFont, MUTED);
  }

  private renderGbisTab(ctx: PanelCtx): void {
    const { line, row, act, baseFont } = ctx;
    const analysis = this.session.analysis();
    line(`GBIS rating ${analysis.rating} (${analysis.grade[0]}) - ${this.session.gbis.profile}`, baseFont);
    for (const metric of METRICS) {
      if (this.panelY + 12 > ctx.bottom) break;
      const value = analysis.scores[metric.k];
      this.panelMeter(ctx.g, ctx.left, this.panelY, ctx.width, metric.label, value, METRIC_COLOR[metric.k] ?? VGA.cyan);
      this.panelY += 14;
    }
    line(`Confidence ${this.session.confidence()}% - ${this.session.confidenceStatus()} - ${this.session.battlesForCurrent().length} battles`, baseFont, MUTED);
    row([
      {
        label: "Generate",
        onClick: () => {
          const seed = `cv-${this.session.currentKey}`;
          const arch = ARCH[this.session.state.round % ARCH.length]?.id ?? "ring";
          this.session.generateForCurrent(arch, seed);
          this.toast(`Generated ${arch} layout - apply it from the GBIS dialog.`);
        },
      },
      {
        label: "Optimize",
        onClick: act(() => {
          const result = this.session.optimize("overall", 120);
          this.toast(`Optimized ${result.startScore} -> ${result.rating}`);
        }),
      },
    ]);
    row([
      { label: "Save template", onClick: () => { this.session.saveTemplate(); this.toast("Template saved"); } },
      { label: "Load template", onClick: act(() => { if (!this.session.loadTemplate()) this.toast("No template"); }) },
      {
        label: this.session.gbis.profile === "war" ? "War" : "Farm",
        onClick: act(() => this.session.setProfile(this.session.gbis.profile === "war" ? "farm" : "war")),
      },
    ]);
    line("GBIS dialog (B): analysis, generator, optimizer, templates, battle log.", baseFont, MUTED);
  }

  private panelMeter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    labelText: string,
    value: number,
    color: number,
  ): void {
    const shown = truncate(labelText, 11);
    pixelRect(g, x, y + 3, 6, 6, color);
    this.panelLabel(x + 10, y, shown, 12, INK);
    const trackX = x + 86;
    const trackW = Math.max(20, width - 86 - 26);
    wellRect(g, trackX, y + 1, trackW, 10, MIX.deepGray, { thickness: 1 });
    const filled = Math.round((trackW - 4) * clamp(value / 100, 0, 1));
    for (let sx = 0; sx < filled; sx += 5) {
      pixelRect(g, trackX + 2 + sx, y + 3, Math.min(3, filled - sx), 6, color);
    }
    this.panelLabel(x + width, y, String(value), 12, INK, 1, 0);
  }

  private drawPanelButton(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    spec: PanelButton,
  ): void {
    const enabled = spec.enabled !== false;
    if (spec.active) {
      wellRect(g, x, y, width, height, TITLE, { thickness: 2 });
      pixelRect(g, x + 3, y + height - 3, width - 6, 2, ACCENT);
    } else if (enabled) {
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
    const color = spec.active ? PAPER : enabled ? INK : MUTED;
    const maxChars = Math.max(3, Math.floor((width - 2) / 7.2));
    this.panelLabel(x + width / 2, y + height / 2, truncate(spec.label, maxChars), 12, color, 0.5, 0.5);
    if (enabled) {
      const zone = this.add.zone(x + width / 2, y + height / 2, width, height).setInteractive({ useHandCursor: true });
      zone.on("pointerdown", spec.onClick);
      this.panelLayer?.add(zone);
    }
  }

  private panelLabel(
    x: number,
    y: number,
    text: string,
    size: PixelTextSize,
    color: number,
    originX = 0,
    originY = 0,
  ): Phaser.GameObjects.Text {
    const node = this.add
      .text(x, y, text, pixelTextStyle(size, hex(color), { bold: true }))
      .setOrigin(originX, originY);
    this.panelLayer?.add(node);
    return node;
  }

  /* -------------------------------- helpers -------------------------------- */

  private frame(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    thickness = 1,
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
    dash = 6,
    gap = 6,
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

  private cornerTicks(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
    len = 4,
    thickness = 2,
  ): void {
    pixelRect(g, x, y, len, thickness, color);
    pixelRect(g, x, y, thickness, len, color);
    pixelRect(g, x + width - len, y, len, thickness, color);
    pixelRect(g, x + width - thickness, y, thickness, len, color);
    pixelRect(g, x, y + height - thickness, len, thickness, color);
    pixelRect(g, x, y + height - len, thickness, len, color);
    pixelRect(g, x + width - len, y + height - thickness, len, thickness, color);
    pixelRect(g, x + width - thickness, y + height - len, thickness, len, color);
  }

  private targetMark(
    g: Phaser.GameObjects.Graphics,
    metrics: BoardMetrics,
    cellXY: { x: number; y: number },
    color: number,
  ): void {
    const cx = metrics.left + (cellXY.x + 0.5) * metrics.cell;
    const cy = metrics.top + (cellXY.y + 0.5) * metrics.cell;
    const radius = Math.max(3, Math.round(metrics.cell * 0.6));
    pixelEllipseOutline(g, cx, cy, radius, radius, color, 2);
    pixelLine(g, cx - radius - 2, cy, cx + radius + 2, cy, color, 1);
    pixelLine(g, cx, cy - radius - 2, cx, cy + radius + 2, color, 1);
  }

  private verdictMark(g: Phaser.GameObjects.Graphics, x: number, y: number, ok: boolean): void {
    wellRect(g, x - 9, y - 9, 18, 18, PAPER, { thickness: 1 });
    const color = ok ? VGA.green : VGA.red;
    if (ok) {
      pixelLine(g, x - 4, y, x - 1, y + 3, color, 2);
      pixelLine(g, x - 1, y + 3, x + 4, y - 3, color, 2);
    } else {
      pixelLine(g, x - 3, y - 3, x + 3, y + 3, color, 2);
      pixelLine(g, x + 3, y - 3, x - 3, y + 3, color, 2);
    }
  }

  /* --------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const analysis = session.analysis();
    const battle = state.battle;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("mode", modeShort(state.mode));
    this.shell.setChip("gold", String(Math.floor(state.gold)));
    this.shell.setChip("elixir", String(Math.floor(state.elixir)));
    this.shell.setChip("army", `${session.armyTotal}/${session.armyCap}`);
    this.shell.setChip("round", String(state.round));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("gbis", `${analysis.rating} ${analysis.grade[0]}`);
    this.shell.setChip(
      "battle",
      battle ? `${battle.pct}% ${battle.stars}* ${Math.max(0, Math.ceil(battle.time))}s` : "-",
    );
  }
}
