/*
 * Phaser view for Courthouse Empire. Rules live in logic.ts and the campaign
 * state in session.ts; this file draws the 12x6 courthouse floor plan and the
 * docket ledger, and turns pointer, keyboard and touch-pad input into session
 * actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x courthouse office on a
 * dithered teal desktop. The floor plan is a raised silver window with a navy
 * title bar over a wooden case-file grid; each building is a stamped pixel
 * card (court columns, holding bars, office desk), and the footer is a docket
 * ledger of sunken wells with scales and gavel motifs. Rules, economy and HUD
 * cadence stay in the session/logic modules.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  BUILDING_LABELS,
  BUILDING_SHORT,
  GRID_COLS,
  GRID_ROWS,
  buildingCost,
  capacityNow,
  clamp,
  timeLimit,
  type BuildingType,
  type CheatId,
} from "./logic";
import { COURTHOUSE_LEVELS } from "./levels";
import { CourthouseSession, type CourthouseLevelResult } from "./session";

/* Cartridge roles: brown courthouse field, silver surface, yellow accent. */
const C = cartridge("courthouse-empire-tycoon");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const REWARD = C.reward;
const PROP = C.prop;
const TEXT = C.text;

/* VGA chrome for the OS 9x office. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const WALL = VGA.teal;
const WALL_DEEP = MIX.deepTeal;

/* Cached dither tiles: the wallpaper and the wooden board are baked once. */
const TEX_WALL = "courthouse-empire-tycoon-wall";
const TEX_BOARD = "courthouse-empire-tycoon-board";

/* Layout in 2px-grid steps; the pad band stays clear for the shell pad. */
const MARGIN = 10;
const FOOTER_BAND = 64;
const PAD_BAND = 72;
const TITLE_H = 22;
const FRAME = 4;

/* Building cards: court yellow, holding silver, office green. */
const BUILDING_FILL: Record<BuildingType, number> = {
  courtroom: ACCENT,
  cell: PROP,
  office: REWARD,
};
const BUILDING_SHADE: Record<BuildingType, number> = {
  courtroom: VGA.olive,
  cell: MIX.deepGray,
  office: VGA.green,
};

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  scales: [
    ".....#.....",
    ".....#.....",
    "###########",
    "..#..#..#..",
    "..#..#..#..",
    ".###.#.###.",
    ".###.#.###.",
    ".....#.....",
    "....###....",
    "..#######..",
  ],
  gavel: [
    "..#######..",
    ".#########.",
    ".#########.",
    "..#######..",
    "....##.....",
    "...##......",
    "..##.......",
    ".##........",
    "##.........",
  ],
  courtroom: [
    "#########",
    "#########",
    ".#.#.#.#.",
    ".#.#.#.#.",
    ".#.#.#.#.",
    ".#.#.#.#.",
    "#########",
    "#########",
  ],
  cell: [
    "##.##.##",
    "##.##.##",
    "........",
    "##.##.##",
    "##.##.##",
    "........",
    "##.##.##",
    "##.##.##",
  ],
  office: [
    ".........",
    "#########",
    "#.......#",
    "#.......#",
    "#########",
    "#.#...#.#",
    "#.#...#.#",
  ],
} as const;

const BUILDING_ICON: Record<BuildingType, readonly string[]> = {
  courtroom: ICONS.courtroom,
  cell: ICONS.cell,
  office: ICONS.office,
};

const PAD_CONTROLS = ["courtroom", "cell", "office", "speed"] as const;

interface BoardMetrics {
  left: number;
  top: number;
  cell: number;
  width: number;
  height: number;
}

export interface CourthouseSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class CourthouseEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CourthouseSceneHooks;
  private readonly session: CourthouseSession;
  private root: Phaser.GameObjects.Container | null = null;
  private wallpaper: Phaser.GameObjects.TileSprite | null = null;
  private boardBounds: BoardMetrics | null = null;
  private accumulator = 0;
  private toastMessage = "";
  private toastTimer: Phaser.Time.TimerEvent | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: CourthouseSceneHooks) {
    super("courthouse-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CourthouseSession({
      onHud: () => {
        if (this.ready) this.updateHud();
      },
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    this.input.mouse?.disableContextMenu();
    const wallKey = patternTexture(this, TEX_WALL, WALL, WALL_DEEP, DITHER.check50, 2);
    this.wallpaper = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.root = this.add.container(0, 0);
    this.bindKeyboard();
    this.scale.on("resize", this.onResize);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.onResize);
      this.toastTimer?.remove(false);
      this.input.keyboard?.removeAllListeners();
    });
    this.renderAll();
    this.ready = true;
    this.updateHud();
  }

  update(_time: number, delta: number): void {
    this.consumePad();
    if (this.keysBlocked()) {
      this.accumulator = 0;
      return;
    }
    if (this.session.state.phase !== "play") return;

    const interval = 1000 / Math.max(1, this.session.state.speed);
    this.accumulator += Math.min(delta, 250);
    let ticks = 0;
    while (this.accumulator >= interval && ticks < 4 && this.session.state.phase === "play") {
      this.accumulator -= interval;
      ticks += 1;
      this.session.tick();
    }
    if (ticks > 0) this.renderAll();
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.session.setPaused(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.restart();
    this.renderAll();
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.next();
    this.renderAll();
    this.updateHud();
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    this.accumulator = 0;
    this.toastMessage = "";
    this.session.cheatGoTo(index);
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${COURTHOUSE_LEVELS}, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(id: CheatId): void {
    this.session.cheat(id);
    this.renderAll();
    this.updateHud();
  }

  /* ----------------------------------- input --------------------------------- */

  private readonly onResize = (): void => {
    this.wallpaper?.setSize(this.scale.width, this.scale.height);
    this.renderAll();
  };

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-ONE", () => this.toggleBuild("courtroom"));
    keyboard.on("keydown-TWO", () => this.toggleBuild("cell"));
    keyboard.on("keydown-THREE", () => this.toggleBuild("office"));
    keyboard.on("keydown-ZERO", () => this.cancelBuild());
    keyboard.on("keydown-S", () => this.cycleSpeed());
    keyboard.on("keydown-R", () => {
      if (!this.keysBlocked()) this.restartLevel();
    });
    keyboard.on("keydown-H", () => {
      if (!this.keysBlocked()) this.hooks.onHelp();
    });
    keyboard.on("keydown-C", () => {
      if (!this.keysBlocked()) this.hooks.onCheats();
    });
  }

  private consumePad(): void {
    for (const control of PAD_CONTROLS) {
      if (!this.shell.consumePress(0, control)) continue;
      if (this.keysBlocked()) continue;
      if (control === "speed") this.cycleSpeed();
      else this.toggleBuild(control);
    }
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private toggleBuild(type: BuildingType): void {
    if (this.keysBlocked()) return;
    this.session.toggleBuildMode(type);
    this.renderAll();
  }

  private cancelBuild(): void {
    if (this.keysBlocked()) return;
    const mode = this.session.state.buildMode;
    if (mode) this.session.toggleBuildMode(mode);
    this.renderAll();
  }

  private cycleSpeed(): void {
    if (this.keysBlocked()) return;
    const speed = this.session.toggleSpeed();
    this.toast(`Kecepatan ${speed}x`);
  }

  private handleBoardPointer(pointer: Phaser.Input.Pointer): void {
    const bounds = this.boardBounds;
    if (!bounds || this.keysBlocked()) return;
    const state = this.session.state;
    if (state.phase !== "play") return;
    const x = Math.floor((pointer.worldX - bounds.left) / bounds.cell);
    const y = Math.floor((pointer.worldY - bounds.top) / bounds.cell);
    if (x < 0 || y < 0 || x >= GRID_COLS || y >= GRID_ROWS) return;
    if (!state.buildMode) {
      this.toast("Pilih bangunan dulu: Sidang, Sel, atau Kantor.");
      return;
    }
    const outcome = this.session.build(state.buildMode, x, y);
    if (!outcome.ok) this.toast(outcome.msg);
    else this.renderAll();
  }

  private toast(message: string): void {
    this.toastMessage = message;
    this.toastTimer?.remove(false);
    this.toastTimer = this.time.delayedCall(2400, () => {
      this.toastMessage = "";
      this.renderAll();
    });
    this.renderAll();
  }

  /* ---------------------------------- result ---------------------------------- */

  private showResult(result: CourthouseLevelResult): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    const title = result.won
      ? result.reason === "cheat"
        ? "Level selesai (cheat)"
        : "Level selesai!"
      : "Waktu habis";
    const summary = result.won
      ? result.reason === "cheat"
        ? "Target tercapai lewat cheat."
        : `Target $${result.target} tercapai dalam ${result.day} hari.`
      : `Kamu mengumpulkan $${result.money} dari target $${result.target}. Coba bangun kapasitas lebih awal.`;
    const detail =
      `${result.levelName} · hari ${result.day}/${result.timeLimit} · reputasi ${result.reputation}` +
      (result.cheated ? " · cheat dipakai" : result.best ? " · rekor baru!" : "");
    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.endless ? "Next endless" : "Level berikutnya",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    }
    this.shell.showDialog("result", {
      title,
      body: h("div", {}, h("p", { text: summary }), h("p", { text: detail })),
      actions,
    });
  }

  /* ------------------------------------ HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const limit = timeLimit(state);
    this.shell.setChip("level", this.session.endless ? `${this.session.levelIndex}+` : `${this.session.levelIndex}/100`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("target", `$${state.level.targetMoney}`);
    this.shell.setChip("day", `${Math.min(state.day, limit)}/${limit}`);
    this.shell.setChip("best", `Lv ${this.session.unlocked}`);
    this.shell.setChip("rep", String(state.reputation));
    this.shell.setChip("cases", String(state.casesPending));
    this.shell.setChip("cap", String(capacityNow(state)));
    this.shell.setChip("levelname", state.level.name);
  }

  /* --------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    const metrics = this.computeMetrics();
    this.boardBounds = metrics;
    this.drawBoard(metrics);
    this.drawFooter(metrics);
  }

  private computeMetrics(): BoardMetrics {
    const width = this.scale.width;
    const height = this.scale.height;
    const availableW = Math.max(60, width - MARGIN * 2);
    const availableH = Math.max(60, height - MARGIN * 2 - FOOTER_BAND - PAD_BAND);
    const cell = Math.floor(
      clamp(
        Math.min(
          (availableW - FRAME * 2) / GRID_COLS,
          (availableH - TITLE_H - FRAME * 2) / GRID_ROWS,
        ),
        8,
        96,
      ),
    );
    const boardW = cell * GRID_COLS;
    const boardH = cell * GRID_ROWS;
    const windowW = boardW + FRAME * 2;
    const windowH = boardH + TITLE_H + FRAME * 2;
    const windowX = Math.round((width - windowW) / 2);
    const windowY = Math.round(MARGIN + Math.max(0, (availableH - windowH) / 2));
    return {
      left: windowX + FRAME,
      top: windowY + TITLE_H + FRAME,
      cell,
      width: boardW,
      height: boardH,
    };
  }

  private drawBoard(metrics: BoardMetrics): void {
    const state = this.session.state;
    const { left, top, cell, width, height } = metrics;
    const frameX = left - FRAME;
    const frameY = top - TITLE_H - FRAME;
    const frameW = width + FRAME * 2;
    const frameH = height + TITLE_H + FRAME * 2;

    /* Wooden case-file field, baked once into a repeating dither tile. */
    const boardKey = patternTexture(this, TEX_BOARD, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.root?.add(this.add.tileSprite(left, top, width, height, boardKey).setOrigin(0, 0));

    const g = this.add.graphics();
    this.root?.add(g);

    /* Window chrome: raised silver frame with a navy court title bar. */
    hardShadow(g, frameX, frameY, frameW, frameH, 3, INK);
    bevelRect(g, frameX, frameY, frameW, frameH, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, frameX + 2, frameY + 2, frameW - 4, TITLE_H - 2, TITLE);
    pixelRect(g, frameX + 2, frameY + TITLE_H, frameW - 4, 2, TITLE_DEEP);
    stampSprite(g, ICONS.scales, { "#": ACCENT }, frameX + 12, frameY + 11, 1);
    this.label(frameX + 23, frameY + 4, "DISTRIK PENGADILAN", 12, TEXT, 0, 0, true);
    this.label(
      frameX + frameW - 8,
      frameY + 4,
      `LV ${this.session.levelIndex} · HARI ${Math.min(state.day, timeLimit(state))}/${timeLimit(state)}`,
      12,
      ACCENT,
      1,
      0,
      true,
    );

    /* Sunken floor plan well around the cells. */
    wellRect(g, left - 2, top - 2, width + 4, height + 4, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });

    const occupied = new Set(state.buildings.map((building) => `${building.x},${building.y}`));
    const canPlace = state.phase === "play" && state.buildMode !== null;

    for (let y = 0; y < GRID_ROWS; y += 1) {
      for (let x = 0; x < GRID_COLS; x += 1) {
        const px = left + x * cell;
        const py = top + y * cell;
        /* Each cell is a paper docket sheet on the wooden desk. */
        pixelRect(g, px + 1, py + 1, cell - 2, cell - 2, PAPER);
        if (cell >= 24) {
          pixelRect(g, px + 4, py + 4, Math.max(4, Math.floor((cell - 8) / 2)), 2, MIX.silverLight);
          pixelRect(g, px + 4, py + cell - 5, cell - 8, 1, MIX.silverLight);
        }
        if (canPlace && !occupied.has(`${x},${y}`)) this.drawPlaceable(g, px, py, cell);
      }
    }

    for (const building of state.buildings) {
      this.drawBuilding(g, building.x, building.y, building.type, metrics);
    }

    /* Active build mode: a dithered amber marquee around the whole plan. */
    if (state.buildMode) {
      const band = 4;
      const bx = left - 6;
      const by = top - 6;
      const bw = width + 12;
      const bh = height + 12;
      const pattern = { rowStep: 4, period: 8, duty: 4 };
      ditherPolygon(g, [[bx, by], [bx + bw, by], [bx + bw, by + band], [bx, by + band]], ACCENT, pattern);
      ditherPolygon(g, [[bx, by + bh - band], [bx + bw, by + bh - band], [bx + bw, by + bh], [bx, by + bh]], ACCENT, pattern);
      ditherPolygon(g, [[bx, by], [bx + band, by], [bx + band, by + bh], [bx, by + bh]], ACCENT, pattern);
      ditherPolygon(g, [[bx + bw - band, by], [bx + bw, by], [bx + bw, by + bh], [bx + bw - band, by + bh]], ACCENT, pattern);
    }

    const zone = this.add
      .zone(left, top, width, height)
      .setOrigin(0)
      .setInteractive({ useHandCursor: true });
    zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.handleBoardPointer(pointer));
    this.root?.add(zone);
  }

  /** Empty-cell affordance while a building type is selected. */
  private drawPlaceable(
    g: Phaser.GameObjects.Graphics,
    px: number,
    py: number,
    cell: number,
  ): void {
    const inset = 4;
    const len = Math.max(3, Math.min(8, Math.floor(cell / 5)));
    const x0 = px + inset;
    const y0 = py + inset;
    const x1 = px + cell - inset;
    const y1 = py + cell - inset;
    /* Olive keeps the marks legible on the paper cells; yellow is for the marquee. */
    const mark = VGA.olive;
    pixelRect(g, x0, y0, len, 2, mark);
    pixelRect(g, x0, y0, 2, len, mark);
    pixelRect(g, x1 - len, y0, len, 2, mark);
    pixelRect(g, x1 - 2, y0, 2, len, mark);
    pixelRect(g, x0, y1 - 2, len, 2, mark);
    pixelRect(g, x0, y1 - len, 2, len, mark);
    pixelRect(g, x1 - len, y1 - 2, len, 2, mark);
    pixelRect(g, x1 - 2, y1 - len, 2, len, mark);
    const cx = px + Math.floor(cell / 2);
    const cy = py + Math.floor(cell / 2);
    pixelRect(g, cx - 3, cy - 1, 6, 2, mark);
    pixelRect(g, cx - 1, cy - 3, 2, 6, mark);
  }

  private drawBuilding(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    type: BuildingType,
    metrics: BoardMetrics,
  ): void {
    const { left, top, cell } = metrics;
    const px = left + x * cell;
    const py = top + y * cell;
    if (cell < 14) {
      pixelRect(g, px + 3, py + 3, cell - 6, cell - 6, BUILDING_FILL[type]);
      return;
    }
    bevelRect(g, px + 2, py + 2, cell - 4, cell - 4, {
      fill: BUILDING_FILL[type],
      light: PAPER,
      dark: BUILDING_SHADE[type],
      thickness: 2,
    });
    const scale = cell >= 40 ? 2 : 1;
    const iconY = py + Math.floor(cell / 2) - (cell >= 46 ? 7 : 0);
    stampSprite(g, BUILDING_ICON[type], { "#": INK }, px + cell / 2, iconY, scale);
    if (cell >= 46) {
      this.label(px + cell / 2, py + cell - 17, BUILDING_SHORT[type], 12, INK, 0.5, 0, true);
    }
  }

  private drawFooter(metrics: BoardMetrics): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const width = this.scale.width;
    const x = MARGIN;
    const w = Math.max(120, width - MARGIN * 2);
    const y = metrics.top + metrics.height + FRAME + 8;
    const h = 56;

    hardShadow(g, x, y, w, h, 2, INK);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    /* Row 1: the day's docket note and the cash drawer. */
    const pad = 6;
    const cashW = clamp(Math.round(w * 0.26), 96, 170);
    const noteW = w - pad * 3 - cashW;
    wellRect(g, x + pad, y + pad, noteW, 20, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    wellRect(g, x + w - pad - cashW, y + pad, cashW, 20, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const note = this.toastMessage || state.level.note;
    this.label(x + pad + 6, y + pad + 4, this.truncate(note, noteW - 12, 12), 12, INK);
    this.label(x + w - pad - 6, y + pad + 4, `$${state.money}`, 12, INK, 1, 0, true);
    this.meter(
      g,
      x + w - pad - cashW + 4,
      y + pad + 16,
      cashW - 8,
      3,
      state.money / Math.max(1, state.level.targetMoney),
      TITLE,
    );

    /* Row 2: gavel over its sound block, the live report and reputation. */
    const rowY = y + 32;
    fillPolygon(
      g,
      [
        [x + 14, rowY + 16],
        [x + 46, rowY + 16],
        [x + 50, rowY + 20],
        [x + 10, rowY + 20],
      ],
      MIX.brown,
    );
    stampSprite(g, ICONS.gavel, { "#": CHROME_DARK }, x + 30, rowY + 7, 2);
    const repW = 72;
    wellRect(g, x + w - pad - repW, rowY, repW, 16, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + w - pad - repW / 2, rowY + 2, `REP ${state.reputation}`, 12, INK, 0.5, 0, true);
    const statusX = x + 56;
    const statusW = w - (statusX - x) - (repW + pad) - 8;
    this.label(statusX, rowY, this.truncate(this.footerText(), statusW, 12), 12, MUTED);
  }

  /** Blocky meter: discrete segments, never a smooth gradient. */
  private meter(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    pct: number,
    color: number,
  ): void {
    const seg = 4;
    const gap = 2;
    const count = Math.max(1, Math.floor((w + gap) / (seg + gap)));
    const filled = Math.round(clamp(pct, 0, 1) * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : CHROME);
    }
  }

  private footerText(): string {
    const state = this.session.state;
    const speed = `Kecepatan ${state.speed}x (S)`;
    if (state.phase === "over") return `Level selesai · ${speed}`;
    const build = state.buildMode
      ? `Bangun: ${BUILDING_LABELS[state.buildMode]} ($${buildingCost(state, state.buildMode)})`
      : "Pilih bangunan di pad atau tekan 1-3";
    const last = state.lastTick;
    const report = last
      ? `Hari ${last.day}: +${last.arrivals} kasus, ${last.processed} diproses, +$${last.income}`
      : "Klik petak kosong untuk membangun.";
    return `${build} · ${report} · ${speed}`;
  }

  private truncate(value: string, width: number, size: PixelTextSize): string {
    const maxChars = Math.max(4, Math.floor(width / (size * 0.62)));
    return value.length > maxChars ? `${value.slice(0, maxChars - 1)}…` : value;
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
