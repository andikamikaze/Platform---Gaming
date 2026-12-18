/*
 * Phaser view for Prison Empire. Rules live in logic.ts and the campaign state
 * in session.ts; this file draws the cell block, the warden's ledger, the daily
 * report and the action bar, and turns pointer, keyboard and touch-pad input
 * into session actions.
 *
 * Visuals follow the shared pixel kit: a warden's office on a dithered teal
 * desktop. Ledger panels are raised silver with counters in sunken wells, the
 * cell block is a floor plan where every occupied slot is a stamped barred
 * window and every guard a stamped cap, and the action bar is a row of
 * beveled buttons. Colours are VGA/MIX steps from the cartridge; no alpha,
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
  hardShadow,
  hex,
  integerScale,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GRID_COLS,
  GRID_ROWS,
  MAX_CELLS,
  MAX_PREDEFINED,
  clamp,
  levelCosts,
  type PrisonAction,
  type PrisonState,
} from "./logic";
import { PrisonSession, type PrisonLevelResult } from "./session";

/* Fixed world space: the office is authored once and fitted to the stage. */
const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: muted field office, silver surface, yellow accent. */
const C = cartridge("prison-empire-tycoon");
const FIELD = C.field;
const FIELD_DEEP = C.fieldDeep;
const SURFACE = C.surface;
const SURFACE_DEEP = C.surfaceDeep;
const ACCENT = C.accent;
const DANGER = C.danger;
const REWARD = C.reward;
const PROP = C.prop;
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

/* Cached dither tiles: the desktop and the cell-block floor are baked once. */
const TEX_DESK = "prison-empire-desk";
const TEX_FLOOR = "prison-empire-floor";

/* Cell block geometry: 12 x 6 cells of 50px inside the plan panel. */
const CELL = 50;
const BOARD = { x: 22, y: 38, w: GRID_COLS * CELL, h: GRID_ROWS * CELL } as const;
const PANEL_BLOCK = { x: 8, y: 8, w: 628, h: 348 } as const;
const PANEL_LEDGER = { x: 644, y: 8, w: 308, h: 170 } as const;
const PANEL_ROSTER = { x: 644, y: 186, w: 308, h: 170 } as const;
const PANEL_REPORT = { x: 8, y: 364, w: 944, h: 96 } as const;
const BUTTON_ROW = { x: 8, y: 468, w: 944, h: 56 } as const;

type PadControl = PrisonAction | "next-day";

const PAD_CONTROLS: readonly PadControl[] = ["build-cell", "hire-guard", "upgrade-food", "next-day"];

const CONTROL_SHORT: Record<PadControl, string> = {
  "build-cell": "Sel",
  "hire-guard": "Penjaga",
  "upgrade-food": "Makanan",
  "next-day": "Hari +",
};

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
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
  /* Guard cap: crown, wide brim, badge body. */
  guard: [
    "...#...",
    "..###..",
    ".#####.",
    "#######",
    "..###..",
    "..###..",
    "..#.#..",
  ],
} as const;

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export interface PrisonSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class PrisonEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: PrisonSceneHooks;
  private readonly session: PrisonSession;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private root: Phaser.GameObjects.Container | null = null;
  private ready = false;

  constructor(shell: GameShell, hooks: PrisonSceneHooks) {
    super("prison-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new PrisonSession({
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
      this.input.keyboard?.removeAllListeners();
    });
    this.ready = true;
    this.onResize();
    this.updateHud();
  }

  update(): void {
    for (const control of PAD_CONTROLS) {
      if (!this.shell.consumePress(0, control)) continue;
      this.runControl(control);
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

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.renderAll();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.renderAll();
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: `Levels 1-${MAX_PREDEFINED} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  cheat(id: Parameters<PrisonSession["cheat"]>[0]): void {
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
    keyboard.on("keydown-ONE", () => this.runControl("build-cell"));
    keyboard.on("keydown-TWO", () => this.runControl("hire-guard"));
    keyboard.on("keydown-THREE", () => this.runControl("upgrade-food"));
    keyboard.on("keydown-FOUR", () => this.runControl("next-day"));
    keyboard.on("keydown-ENTER", (event?: KeyboardEvent) => {
      event?.preventDefault();
      if (this.keysBlocked()) return;
      if (this.session.state.result) this.primaryAction();
      else this.runControl("next-day");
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
    keyboard.addCapture("ONE,TWO,THREE,FOUR,ENTER");
  }

  private keysBlocked(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.shell.isPassDeviceOpen();
  }

  private primaryAction(): void {
    if (this.keysBlocked()) return;
    const state = this.session.state;
    if (state.result) {
      if (state.result.win && !state.cheated) this.nextLevel();
      else this.restartLevel();
    }
  }

  private runControl(control: PadControl): void {
    if (this.keysBlocked()) return;
    if (this.session.state.result) return;
    if (control === "next-day") this.session.nextDay();
    else this.session.act(control);
    this.renderAll();
  }

  private onResize(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    this.wall?.setSize(width, height);
    const fit = integerScale(Math.min(width / VIEW_W, height / VIEW_H));
    this.root?.setScale(fit).setPosition((width - VIEW_W * fit) / 2, (height - VIEW_H * fit) / 2);
    this.renderAll();
  }

  /* --------------------------------- result --------------------------------- */

  private showResult(result: PrisonLevelResult): void {
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
    const title = result.won
      ? result.reason === "cheat"
        ? "Level selesai (cheat)"
        : result.endless
          ? `Endless ${result.level} selesai`
          : `Level ${result.level} selesai`
      : "Hari habis";

    const summary = result.won
      ? result.reason === "cheat"
        ? "Target tercapai lewat cheat."
        : `Target $${result.target} tercapai dengan $${result.money}.`
      : `Target $${result.target} belum tercapai. Uang akhir $${result.money}.`;
    const detail =
      `${result.levelName} · hari ${result.daysPlayed}/${result.dayLimit} · sel ${result.cells} · penjaga ${result.guards}` +
      (result.cheated ? " · cheat dipakai" : result.best ? " · rekor baru!" : "");

    const actions: DialogAction[] = [{ label: "Ulangi", onClick: () => this.restartLevel() }];
    if (result.won && !result.cheated) {
      actions.push({
        label: result.level >= MAX_PREDEFINED ? "Mulai endless 101" : "Level berikutnya",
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

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    this.shell.setChip("level", `${this.session.levelIndex}${this.session.endless ? "+" : `/${MAX_PREDEFINED}`}`);
    this.shell.setChip("day", `${Math.min(state.day, state.dayLimit)}/${state.dayLimit}`);
    this.shell.setChip("target", `$${state.targetMoney}`);
    this.shell.setChip("best", `$${this.session.best}`);
    this.shell.setChip("money", `$${state.money}`);
    this.shell.setChip("cells", String(state.cells));
    this.shell.setChip("guards", String(state.guards));
    this.shell.setChip("security", `${state.security}%`);
    this.shell.setChip("happiness", `${state.happiness}%`);
    this.shell.setChip(
      "ai",
      `S${Math.round(state.ai.skill * 100)} A${Math.round(state.ai.aggression * 100)}`,
    );
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.root) return;
    this.root.removeAll(true);
    this.drawControls();
    this.drawBlock();
    this.drawLedger();
    this.drawRoster();
    this.drawReport();
  }

  /** Raised silver window with a navy title bar, like the OS chrome. */
  private panel(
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

  /* ------------------------------- cell block -------------------------------- */

  private drawBlock(): void {
    const state = this.session.state;

    const g = this.add.graphics();
    this.root?.add(g);
    this.panel(g, PANEL_BLOCK.x, PANEL_BLOCK.y, PANEL_BLOCK.w, PANEL_BLOCK.h, "BLOK SEL · PETA PENJARA");

    bevelRect(g, BOARD.x - 2, BOARD.y - 2, BOARD.w + 4, BOARD.h + 4, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });

    /* Cached floor tile sits between the sunken frame and the grid overlay. */
    const floorKey = patternTexture(this, TEX_FLOOR, FIELD, FIELD_DEEP, DITHER.check25, 4);
    this.root?.add(this.add.tileSprite(BOARD.x, BOARD.y, BOARD.w, BOARD.h, floorKey).setOrigin(0, 0));

    const fg = this.add.graphics();
    this.root?.add(fg);

    for (let col = 1; col < GRID_COLS; col += 1) {
      pixelLine(fg, BOARD.x + col * CELL, BOARD.y, BOARD.x + col * CELL, BOARD.y + BOARD.h, PROP, 1);
    }
    for (let row = 1; row < GRID_ROWS; row += 1) {
      pixelLine(fg, BOARD.x, BOARD.y + row * CELL, BOARD.x + BOARD.w, BOARD.y + row * CELL, PROP, 1);
    }

    const guardCount = Math.min(state.guards, MAX_CELLS);
    for (let row = 0; row < GRID_ROWS; row += 1) {
      for (let col = 0; col < GRID_COLS; col += 1) {
        const index = row * GRID_COLS + col;
        const x = BOARD.x + col * CELL;
        const y = BOARD.y + row * CELL;
        if (index < state.cells) this.drawCell(fg, x, y);
        else pixelRect(fg, x + CELL / 2 - 2, y + CELL / 2 - 2, 4, 4, PROP);
        if (index < guardCount) {
          stampSprite(fg, ICONS.guard, { "#": ACCENT }, x + CELL - 12, y + CELL - 12, 2);
        }
      }
    }

    const footer = `LEVEL ${this.session.levelIndex} · ${state.name}`;
    this.label(BOARD.x, BOARD.y + BOARD.h + 6, ellipsize(footer, 64), 12, INK, 0, 0, true);
  }

  /** One occupied slot: a paper window pane behind stamped bars and a sill. */
  private drawCell(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    pixelRect(g, x + 7, y + 7, CELL - 14, CELL - 22, PAPER);
    stampSprite(g, ICONS.window, { "#": INK }, x + CELL / 2, y + 20, 3);
    pixelRect(g, x + 7, y + CELL - 15, CELL - 14, 3, ACCENT);
  }

  /* --------------------------------- ledger ---------------------------------- */

  private drawLedger(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const { x, y, w } = PANEL_LEDGER;
    this.panel(g, x, y, w, PANEL_LEDGER.h, "BUKU HARIAN");

    const rows: ReadonlyArray<readonly [string, string]> = [
      ["HARI", `${Math.min(state.day, state.dayLimit)}/${state.dayLimit}`],
      ["UANG", `$${state.money}`],
      ["TARGET", `$${state.targetMoney}`],
      ["REKOR", `$${this.session.best}`],
    ];
    rows.forEach(([name, value], index) => {
      const rowY = y + 28 + index * 28;
      this.label(x + 8, rowY + 4, name, 12, MUTED);
      wellRect(g, x + 96, rowY, w - 104, 20, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + w - 12, rowY + 4, value, 14, INK, 1, 0, true);
    });

    const pct = clamp(state.money / Math.max(1, state.targetMoney), 0, 1);
    this.label(x + 8, y + 146, "PROGRES", 12, MUTED);
    wellRect(g, x + 96, y + 142, w - 104, 16, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 100, y + 146, w - 112, 8, pct, pct >= 1 ? REWARD : ACCENT);
  }

  /* --------------------------------- roster ---------------------------------- */

  private drawRoster(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const { x, y, w, h } = PANEL_ROSTER;
    this.panel(g, x, y, w, h, "REGISTRI & KEAMANAN");

    this.meterRow(g, x, y + 28, "SEL", `${state.cells}/${MAX_CELLS}`, state.cells / MAX_CELLS, ACCENT);
    const required = Math.max(1, Math.ceil(state.cells / 3));
    this.meterRow(g, x, y + 54, "PENJAGA", String(state.guards), state.guards / required, REWARD);
    this.meterRow(g, x, y + 80, "KEPUASAN", `${state.happiness}%`, state.happiness / 100, REWARD);
    this.meterRow(
      g,
      x,
      y + 106,
      "KEAMANAN",
      `${state.security}%`,
      state.security / 100,
      state.security < 35 ? DANGER : ACCENT,
    );

    this.label(x + 8, y + 136, "AI INSPEKTUR", 12, MUTED);
    wellRect(g, x + 96, y + 132, w - 104, 20, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(
      x + w - 12,
      y + 136,
      `S${Math.round(state.ai.skill * 100)} A${Math.round(state.ai.aggression * 100)}`,
      12,
      INK,
      1,
      0,
      true,
    );
  }

  /** Label, sunken well with a segmented meter, and the readable value. */
  private meterRow(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    name: string,
    value: string,
    ratio: number,
    color: number,
  ): void {
    this.label(x + 8, y + 4, name, 12, MUTED);
    wellRect(g, x + 96, y, 204, 20, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 100, y + 6, 108, 8, ratio, color);
    this.label(x + 294, y + 4, value, 12, PAPER, 1, 0, true);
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
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : MUTED);
    }
  }

  /* --------------------------------- report ---------------------------------- */

  private drawReport(): void {
    const state = this.session.state;
    const g = this.add.graphics();
    this.root?.add(g);
    const { x, y, w, h } = PANEL_REPORT;
    this.panel(g, x, y, w, h, "LAPORAN HARIAN");
    this.label(
      x + w - 8,
      y + 3,
      `HARI ${Math.min(state.day, state.dayLimit)}/${state.dayLimit}`,
      12,
      TEXT,
      1,
      0,
      true,
    );

    this.label(x + 8, y + 26, ellipsize(state.message, 118), 12, INK);

    const pct = clamp(state.money / Math.max(1, state.targetMoney), 0, 1);
    this.label(x + 8, y + 46, `UANG $${state.money} / TARGET $${state.targetMoney}`, 12, INK);
    wellRect(g, x + 250, y + 46, w - 258, 12, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 254, y + 49, w - 266, 6, pct, pct >= 1 ? REWARD : ACCENT);

    this.label(x + 8, y + 66, `KEPUASAN ${state.happiness}%`, 12, INK);
    wellRect(g, x + 120, y + 68, 320, 10, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(g, x + 124, y + 70, 312, 6, state.happiness / 100, REWARD);

    this.label(x + 480, y + 66, `KEAMANAN ${state.security}%`, 12, INK);
    wellRect(g, x + 600, y + 68, 336, 10, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.segmentedBar(
      g,
      x + 604,
      y + 70,
      328,
      6,
      state.security / 100,
      state.security < 35 ? DANGER : ACCENT,
    );
  }

  /* --------------------------------- actions --------------------------------- */

  private drawControls(): void {
    const state = this.session.state;
    const costs = levelCosts(state);
    const g = this.add.graphics();
    this.root?.add(g);
    const gap = 8;
    const width = (BUTTON_ROW.w - gap * (PAD_CONTROLS.length - 1)) / PAD_CONTROLS.length;

    PAD_CONTROLS.forEach((control, index) => {
      const x = BUTTON_ROW.x + index * (width + gap);
      const y = BUTTON_ROW.y;
      const height = BUTTON_ROW.h;
      const enabled = this.controlEnabled(control, state, costs);
      const primary = control === "next-day";

      hardShadow(g, x, y, width, height, 2, INK);
      bevelRect(g, x, y, width, height, {
        fill: primary ? TITLE : SURFACE,
        light: primary ? ACCENT : CHROME_LIGHT,
        dark: primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!enabled) {
        ditherFill(
          g,
          x + 2,
          y + 2,
          width - 4,
          height - 4,
          primary ? TITLE : SURFACE,
          primary ? TITLE_DEEP : SURFACE_DEEP,
          DITHER.check25,
          2,
        );
      }

      const titleColor = primary ? TEXT : enabled ? INK : MUTED;
      const detailColor = primary ? ACCENT : enabled ? TITLE : MUTED;
      const detail =
        control === "build-cell"
          ? `$${costs.cell}`
          : control === "hire-guard"
            ? `$${costs.guard}`
            : control === "upgrade-food"
              ? `$${costs.food}`
              : "Proses hari";
      this.label(x + 10, y + 9, CONTROL_SHORT[control], 14, titleColor, 0, 0, true);
      this.label(x + 10, y + 32, detail, 12, detailColor, 0, 0, true);

      wellRect(g, x + width - 30, y + 8, 20, 18, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + width - 20, y + 11, String(index + 1), 12, INK, 0.5, 0, true);

      if (enabled) {
        const zone = this.add.zone(x, y, width, height).setOrigin(0).setInteractive({ useHandCursor: true });
        zone.on("pointerdown", () => this.runControl(control));
        this.root?.add(zone);
      }
    });
  }

  private controlEnabled(
    control: PadControl,
    state: PrisonState,
    costs: ReturnType<typeof levelCosts>,
  ): boolean {
    if (state.result) return false;
    if (control === "build-cell") return state.cells < MAX_CELLS && state.money >= costs.cell;
    if (control === "hire-guard") return state.money >= costs.guard;
    if (control === "upgrade-food") return state.money >= costs.food;
    return true;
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
