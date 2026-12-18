/*
 * Phaser view for Airport Empire. Rules live in logic.ts and campaign state
 * in session.ts; this file draws the airport board, the economy panels and the
 * touch buttons, and turns pointer, keyboard and pad input into actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x airport control office on a
 * dithered teal desktop. Ledger panels are raised silver with numbers in
 * sunken wells, the departure board is a split-flap strip, the runway/tarmac
 * map is a sunken field, and the build/collect bar is a row of beveled
 * buttons. Rules, economy and HUD cadence stay in the session/logic modules.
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
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  ECON,
  buildCost,
  collectRevenue,
  formatMoney,
  formatTime,
  shopMultiplier,
  type BuildingKind,
  type EmpireState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { AirportEmpireSession, type AirportResult, type CheatKind } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: navy field, silver surface, cyan accent. */
const C = cartridge("airport-empire");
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

/* Cached dither tiles: wallpaper, sky and grass are baked once, not per frame. */
const TEX_WALL = "airport-empire-wall";
const TEX_SKY = "airport-empire-sky";
const TEX_GRASS = "airport-empire-grass";

/* Map window geometry, in world space. */
const MAP = { x: 14, y: 152, w: 932, h: 322 } as const;
const HORIZON = 330;
const APRON_Y = 386;

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  plane: [
    ".......#........",
    ".......##.......",
    ".......##.......",
    ".############...",
    "######....######",
    ".############...",
    ".......##.......",
    ".......##.......",
    "......####......",
  ],
} as const;

const BUILD_BUTTONS: ReadonlyArray<readonly [BuildingKind, string]> = [
  ["runway", "Runway"],
  ["terminal", "Terminal"],
  ["shop", "Shop"],
  ["tower", "Tower"],
];

interface ButtonSpec {
  id: string;
  /** Keyboard hint stamped in the button's key cap. */
  hint: string;
  title: string;
  detail: string;
  enabled: boolean;
  primary: boolean;
  onClick: () => void;
}

export interface AirportEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

const clamp = (value: number, min: number, max: number): number => Math.max(min, Math.min(max, value));

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export class AirportEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: AirportEmpireSceneHooks;
  private readonly session: AirportEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";
  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: AirportEmpireSceneHooks) {
    super("airport-empire");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new AirportEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(WALL_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, WALL, WALL_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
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
    this.updateHud(true);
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

  /** Loads an arbitrary level for practice; progress and best cash are never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(Number(index) || 1)));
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
      note: "Cheats mark this level: progress and best cash are not saved.",
      sections: [
        cheatSection("time", "Time", [
          cheatToggle("freeze", "Freeze time", this.session.state.freeze, () => this.runCheat("freeze")),
          cheatAction("time", "+30 seconds", () => this.runCheat("time")),
        ]),
        cheatSection("progress", "Progress", [
          cheatAction("money", "+$500", () => this.runCheat("money")),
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
    keyboard.addCapture("ONE,TWO,THREE,FOUR,SPACE,ENTER");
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
        this.act("build_runway");
        break;
      case "Digit2":
        this.act("build_terminal");
        break;
      case "Digit3":
        this.act("build_shop");
        break;
      case "Digit4":
        this.act("build_tower");
        break;
      case "Space":
      case "Enter":
        this.act("collect_revenue");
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
    const controls: ReadonlyArray<readonly [string, string]> = [
      ["runway", "build_runway"],
      ["terminal", "build_terminal"],
      ["shop", "build_shop"],
      ["tower", "build_tower"],
      ["collect", "collect_revenue"],
    ];
    for (const [control, action] of controls) {
      if (this.shell.consumePress(0, control)) this.act(action);
    }
  }

  private act(action: string): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const ok = this.session.act({ type: action });
    if (!ok) {
      this.toast(
        action === "collect_revenue"
          ? "No passengers to cash in yet."
          : "Not enough money for that upgrade.",
      );
    }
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
    this.sync(true);
  }

  private stateSignature(): string {
    const state = this.session.state;
    return [
      this.session.levelIndex,
      state.money,
      Math.floor(state.passengers),
      state.reputation,
      state.buildings.runway,
      state.buildings.terminal,
      state.buildings.shop,
      state.buildings.tower,
      state.timeLeft,
      state.rivalMoney,
      state.activeEvent,
      state.freeze ? 1 : 0,
      state.over ? 1 : 0,
    ].join("|");
  }

  private sync(force = false): void {
    this.updateHud(force);
    const signature = this.stateSignature();
    if (!force && signature === this.renderSignature) return;
    this.renderSignature = signature;
    this.renderAll();
  }

  private updateHud(force = false): void {
    const state = this.session.state;
    const signature = [
      this.session.levelIndex,
      Math.floor(state.money),
      state.timeLeft,
      state.rivalMoney,
      state.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip(
      "level",
      this.session.endless ? `E${this.session.levelIndex - CAMPAIGN_LEVELS}` : String(this.session.levelIndex),
    );
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(state.def.targetMoney));
    this.shell.setChip("time", formatTime(state.timeLeft));
    this.shell.setChip("rival", formatMoney(state.rivalMoney));
  }

  private handleResult(result: AirportResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const won = result.won;
      const why = won
        ? `Level ${result.level} cleared with ${formatMoney(result.money)}.`
        : result.reason === "rival"
          ? "The rival airline reached the target first. Build more aggressively or collect revenue earlier."
          : result.reason === "time"
            ? "Time ran out before the target was reached."
            : "The level ended.";
      const stats =
        `Money ${formatMoney(result.money)} / target ${formatMoney(result.target)} · ` +
        `time left ${formatTime(result.timeLeft)} · rival ${formatMoney(result.rivalMoney)}.`;
      const note =
        won && !result.cheated
          ? result.bestNew
            ? "Progress saved - new best cash!"
            : "Progress saved."
          : "Retry the level to try again.";
      this.shell.showDialog("result", {
        title: won ? (result.cheated ? "Target reached (assisted)" : "Target reached!") : "Level failed",
        body: `${why}\n${stats}\n${note}`,
        actions: won
          ? [
              { label: "Replay", onClick: () => this.restartLevel() },
              {
                label: result.endless ? "Next endless" : "Next level",
                variant: "primary",
                onClick: () => this.nextLevel(),
              },
            ]
          : [{ label: "Retry", variant: "primary", onClick: () => this.restartLevel() }],
      });
    });
  }

  /* -------------------------------- rendering -------------------------------- */

  private renderAll(): void {
    if (!this.world) return;
    this.world.removeAll(true);
    const state = this.session.state;

    const skyKey = patternTexture(this, TEX_SKY, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.world.add(this.add.tileSprite(MAP.x, MAP.y, MAP.w, MAP.h, skyKey).setOrigin(0, 0));
    const grassKey = patternTexture(this, TEX_GRASS, VGA.green, MIX.deepGreen, DITHER.check50, 2);
    this.world.add(
      this.add.tileSprite(MAP.x, HORIZON, MAP.w, MAP.y + MAP.h - HORIZON, grassKey).setOrigin(0, 0),
    );

    const g = this.add.graphics();
    this.world.add(g);
    this.drawChrome(g);
    this.drawRadar(g);
    this.drawMap(g, state);
    this.drawStats(g, state);
    this.drawCampaign(g, state);
    this.drawEvent(g, state);
    this.drawWinBanner(g, state);
    this.drawButtons(g, state);
  }

  /** Silver window frames: three top panels and the sunken map view. */
  private drawChrome(g: Phaser.GameObjects.Graphics): void {
    hardShadow(g, 8, 146, 944, 334, 3, INK);
    bevelRect(g, 8, 146, 944, 334, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, MAP.x, MAP.y, MAP.w, MAP.h, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
  }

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

  private drawStats(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 8;
    const y = 8;
    const w = 306;
    const h = 130;
    this.panel(g, x, y, w, h, "AIRPORT LEDGER");
    const rows: ReadonlyArray<readonly [string, string]> = [
      ["CASH", formatMoney(state.money)],
      ["PASSENGERS", String(Math.floor(state.passengers))],
      ["REPUTATION", String(state.reputation)],
      [
        "TOWER /SEC",
        `${formatMoney(state.buildings.tower * ECON.towerIncome * state.def.modifiers.incomeMul)}/s`,
      ],
    ];
    rows.forEach(([name, value], index) => {
      const rowY = y + 30 + index * 24;
      this.label(x + 8, rowY + 4, name, 12, MUTED);
      wellRect(g, x + 104, rowY, w - 112, 20, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(x + w - 14, rowY + 4, value, 14, INK, 1, 0, true);
    });
  }

  private drawCampaign(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const def = state.def;
    const x = 556;
    const y = 8;
    const w = 396;
    const h = 130;
    this.panel(g, x, y, w, h, `FLIGHT PLAN · LEVEL ${def.id}${state.endless ? " · ENDLESS" : ""}`);
    this.label(x + 8, y + 24, ellipsize(def.name, 42), 14, INK, 0, 0, true);

    const best = this.session.best;
    this.infoWell(g, x + 8, y + 44, 182, `TARGET ${formatMoney(def.targetMoney)}`, INK);
    this.infoWell(g, x + 198, y + 44, 186, `TIME ${formatTime(state.timeLeft)}`, INK);
    this.infoWell(g, x + 8, y + 68, 182, `RIVAL ${formatMoney(state.rivalMoney)}`, VGA.maroon);
    this.infoWell(g, x + 198, y + 68, 186, `BEST ${best === null ? "-" : formatMoney(best)}`, MUTED);

    wellRect(g, x + 8, y + 90, w - 16, 32, TITLE_DEEP, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const moneyPct = clamp(state.money / def.targetMoney, 0, 1);
    const rivalPct = clamp(state.rivalMoney / def.targetMoney, 0, 1);
    this.label(x + 14, y + 93, "YOU", 12, PAPER);
    this.segmentedBar(g, x + 56, y + 96, w - 72, 8, moneyPct, REWARD);
    this.label(x + 14, y + 107, "RIVAL", 12, PAPER);
    this.segmentedBar(g, x + 56, y + 110, w - 72, 8, rivalPct, VGA.red);
  }

  private infoWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    value: string,
    color: number,
  ): void {
    wellRect(g, x, y, w, 20, PAPER, { light: CHROME_LIGHT, dark: SURFACE_DEEP, thickness: 1 });
    this.label(x + 6, y + 4, value, 14, color, 0, 0, true);
  }

  /** Blocky meter: discrete segments, never a smooth gradient. */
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
      pixelRect(g, x + i * (seg + gap), y, seg, h, i < filled ? color : MIX.inkMuted);
    }
  }

  private drawRadar(g: Phaser.GameObjects.Graphics): void {
    const x = 322;
    const y = 8;
    const w = 226;
    const h = 130;
    this.panel(g, x, y, w, h, "GROUND RADAR");
    wellRect(g, x + 8, y + 24, w - 16, h - 32, FIELD, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    const cx = x + w / 2;
    const cy = y + 24 + (h - 32) / 2;
    ditherPolygon(
      g,
      [
        [cx, cy],
        [cx + 70, cy - 28],
        [cx + 86, cy],
        [cx + 70, cy + 28],
      ],
      ACCENT,
      { rowStep: 4, period: 8, duty: 3 },
    );
    pixelEllipseOutline(g, cx, cy, 86, 46, MIX.deepTeal, 1);
    pixelEllipseOutline(g, cx, cy, 58, 31, PROP, 1);
    pixelEllipseOutline(g, cx, cy, 30, 16, ACCENT, 1);
    pixelLine(g, cx - 88, cy, cx + 88, cy, MIX.deepTeal, 1);
    pixelLine(g, cx, cy - 48, cx, cy + 48, MIX.deepTeal, 1);
    pixelRect(g, cx - 2, cy - 2, 4, 4, PAPER);
    pixelRect(g, cx + 34, cy - 18, 4, 4, REWARD);
    pixelRect(g, cx - 46, cy + 16, 4, 4, DANGER);
    stampSprite(g, ICONS.plane, { "#": ACCENT }, cx - 10, cy + 6, 1);
    this.label(cx, y + 28, "N", 12, PAPER, 0.5, 0, true);
  }

  /* ---------------------------------- map ----------------------------------- */

  private drawMap(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    pixelRect(g, MAP.x, HORIZON, MAP.w, 2, MIX.deepGreen);

    // Sky dressing: clouds and a hard-edged sun.
    pixelEllipse(g, 520, 212, 26, 8, MIX.silverLight);
    pixelEllipse(g, 544, 206, 18, 6, MIX.silverLight);
    pixelEllipse(g, 700, 246, 30, 9, MIX.silverLight);
    pixelEllipse(g, 730, 240, 20, 7, MIX.silverLight);
    pixelEllipse(g, 900, 210, 14, 14, VGA.yellow);
    pixelEllipseOutline(g, 900, 210, 16, 16, VGA.olive, 1);

    // Apron between the buildings and the grass.
    hardShadow(g, 40, APRON_Y, 880, 32, 3, INK);
    pixelRect(g, 40, APRON_Y, 880, 32, PROP);
    pixelRect(g, 40, APRON_Y, 880, 2, CHROME);
    for (let x = 52; x < 900; x += 40) pixelRect(g, x, APRON_Y + 14, 20, 2, PAPER);

    this.drawRunway(g, state);
    this.drawTerminal(g, state);
    this.drawShop(g, state);
    this.drawTower(g, state);
    this.drawWindsock(g);
    this.drawShrubs(g);
    this.drawDepartureBoard(g, state);
  }

  private drawRunway(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 64;
    const y = 336;
    const w = 300;
    const h = 50;
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: MIX.deepGray,
      light: VGA.gray,
      dark: INK,
      thickness: 2,
    });
    pixelRect(g, x + 6, y + 4, w - 12, 2, PAPER);
    pixelRect(g, x + 6, y + h - 6, w - 12, 2, PAPER);
    for (let dx = x + 16; dx < x + w - 24; dx += 34) {
      pixelRect(g, dx, y + h / 2 - 1, 18, 3, PAPER);
    }
    this.label(x + 10, y + 8, "09", 16, PAPER, 0, 0, true);
    this.label(x + w - 10, y + 8, "27", 16, PAPER, 1, 0, true);
    stampSprite(g, ICONS.plane, { "#": PAPER }, x + 160, y + 27, 2);
    this.tag(g, x, y - 24, 128, `RUNWAY  Lv.${state.buildings.runway}`);
  }

  private drawTerminal(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 404;
    const y = 282;
    const w = 200;
    const h = 104;
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 14, TITLE);
    pixelRect(g, x + 2, y + 16, w - 4, 1, TITLE_DEEP);
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 5; col += 1) {
        pixelRect(g, x + 12 + col * 38, y + 26 + row * 22, 26, 12, ACCENT);
      }
    }
    pixelRect(g, x + w / 2 - 14, y + h - 26, 28, 24, TITLE);
    pixelRect(g, x + w / 2 - 12, y + h - 24, 24, 22, FIELD);
    this.tag(g, x, y - 24, 140, `TERMINAL  Lv.${state.buildings.terminal}`);
  }

  private drawShop(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 640;
    const y = 316;
    const w = 104;
    const h = 70;
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: MIX.brown,
      light: VGA.yellow,
      dark: MIX.deepMaroon,
      thickness: 2,
    });
    for (let i = 0; i < 6; i += 1) {
      pixelRect(g, x + 4 + i * 16, y + 4, 14, 10, i % 2 === 0 ? VGA.yellow : PAPER);
    }
    pixelRect(g, x + 4, y + 14, w - 8, 2, MIX.deepMaroon);
    pixelRect(g, x + 12, y + 26, 18, 10, ACCENT);
    pixelRect(g, x + 44, y + 26, 18, 10, ACCENT);
    pixelRect(g, x + 74, y + 26, 18, 10, ACCENT);
    pixelRect(g, x + 20, y + 44, 22, 22, MIX.deepMaroon);
    pixelRect(g, x + 58, y + 44, 22, 22, MIX.deepMaroon);
    this.tag(g, x, y - 24, 104, `SHOP  Lv.${state.buildings.shop}`);
  }

  private drawTower(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 800;
    const y = 202;
    const w = 64;
    const h = 184;
    hardShadow(g, x + 22, y + 44, 20, h - 44, 3, INK);
    pixelRect(g, x + 24, y + 44, 16, h - 66, VGA.maroon);
    for (let i = 0; i < 8; i += 1) {
      pixelRect(g, x + 24, y + 48 + i * 14, 16, 7, PAPER);
    }
    pixelRect(g, x + 24, y + 44, 16, 2, CHROME_LIGHT);
    pixelRect(g, x + 24, y + 44, 2, h - 66, CHROME_LIGHT);

    fillPolygon(
      g,
      [
        [x + 2, y + 14],
        [x + 62, y + 14],
        [x + 52, y + 4],
        [x + 12, y + 4],
      ],
      SURFACE,
    );
    pixelRect(g, x + 12, y + 4, 40, 2, CHROME_LIGHT);
    bevelRect(g, x + 2, y + 14, 60, 30, {
      fill: TITLE,
      light: ACCENT,
      dark: TITLE_DEEP,
      thickness: 2,
    });
    pixelRect(g, x + 8, y + 20, 48, 12, ACCENT);
    pixelRect(g, x + 8, y + 20, 48, 2, PAPER);

    pixelLine(g, x + 32, y + 4, x + 32, y - 10, PAPER, 2);
    pixelEllipse(g, x + 32, y - 12, 3, 3, DANGER);
    pixelEllipseOutline(g, x + 32, y - 12, 5, 5, RIVAL, 1);

    bevelRect(g, x, y + h - 22, w, 22, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    this.tag(g, x - 30, y + h + 8, 140, `TOWER  Lv.${state.buildings.tower}`);
  }

  private drawWindsock(g: Phaser.GameObjects.Graphics): void {
    pixelLine(g, 612, 330, 612, 372, PAPER, 2);
    pixelRect(g, 608, 370, 10, 4, CHROME_DARK);
    fillPolygon(
      g,
      [
        [614, 332],
        [638, 328],
        [638, 340],
        [614, 338],
      ],
      VGA.yellow,
    );
    pixelRect(g, 622, 329, 4, 10, PAPER);
    pixelRect(g, 630, 328, 4, 11, PAPER);
  }

  private drawShrubs(g: Phaser.GameObjects.Graphics): void {
    const shrubs: ReadonlyArray<readonly [number, number, number, number]> = [
      [90, 452, 12, 6],
      [130, 458, 9, 5],
      [860, 450, 14, 6],
      [900, 458, 10, 5],
    ];
    for (const [x, y, rx, ry] of shrubs) {
      pixelEllipse(g, x, y, rx, ry, MIX.deepGreen);
      pixelEllipse(g, x - rx / 2, y - 2, rx / 2, ry - 1, VGA.green);
    }
  }

  private drawDepartureBoard(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const x = 24;
    const y = 166;
    const w = 282;
    const h = 124;
    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, x + 6, y + 6, w - 12, h - 12, FIELD, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + 12, y + 10, "DEPARTURES", 14, VGA.yellow, 0, 0, true);
    stampSprite(g, ICONS.plane, { "#": ACCENT }, x + w - 22, y + 17, 1);
    pixelRect(g, x + 12, y + 28, w - 24, 1, PROP);

    const b = state.buildings;
    const rows: ReadonlyArray<readonly [string, string, string]> = [
      ["RWY", `Lv.${b.runway}`, `+${ECON.paxPerRunway * b.runway}/s PAX`],
      ["TRM", `Lv.${b.terminal}`, `+${ECON.paxPerTerminal * b.terminal}/s PAX`],
      ["SHP", `Lv.${b.shop}`, `+${Math.round((shopMultiplier(b) - 1) * 100)}% CASH`],
      ["TWR", `Lv.${b.tower}`, `+${formatMoney(b.tower * ECON.towerIncome * state.def.modifiers.incomeMul)}/s`],
    ];
    rows.forEach(([code, level, value], index) => {
      const rowY = y + 32 + index * 18;
      this.label(x + 12, rowY, code, 12, ACCENT, 0, 0, true);
      this.label(x + 66, rowY, level, 12, PAPER);
      this.label(x + 122, rowY, value, 12, REWARD);
    });
    this.label(x + 12, y + h - 22, "GATE A · RWY 09", 12, MIX.silverLight);
  }

  /* ------------------------------- banners ---------------------------------- */

  private drawEvent(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    if (!state.activeEvent) return;
    const fee = state.activeEvent.startsWith("Maintenance");
    const color = fee ? VGA.maroon : state.activeEvent === "Strike" ? MIX.deepOlive : VGA.green;
    hardShadow(g, 620, 158, 312, 24, 2, INK);
    bevelRect(g, 620, 158, 312, 24, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, 624, 162, 304, 16, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(630, 164, `EVENT: ${state.activeEvent}`, 12, color, 0, 0, true);
  }

  private drawWinBanner(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    if (state.over) return;
    const revenue = collectRevenue(state.passengers, state.buildings, state.def);
    if (state.money + revenue < state.def.targetMoney) return;
    hardShadow(g, 280, 432, 400, 34, 3, INK);
    bevelRect(g, 280, 432, 400, 34, {
      fill: TITLE,
      light: ACCENT,
      dark: TITLE_DEEP,
      thickness: 2,
    });
    stampSprite(g, ICONS.plane, { "#": VGA.yellow }, 306, 449, 2);
    this.label(490, 441, "COLLECT REVENUE TO WIN!", 14, VGA.yellow, 0.5, 0, true);
  }

  /* -------------------------------- buttons --------------------------------- */

  private drawButtons(g: Phaser.GameObjects.Graphics, state: EmpireState): void {
    const specs = this.buttonSpecs(state);
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    const top = 488;
    const height = 44;

    specs.forEach((spec, index) => {
      const x = margin + index * (width + gap);
      hardShadow(g, x, top, width, height, 2, INK);
      bevelRect(g, x, top, width, height, {
        fill: spec.primary ? TITLE : SURFACE,
        light: spec.primary ? ACCENT : CHROME_LIGHT,
        dark: spec.primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!spec.enabled && !spec.primary) {
        ditherFill(g, x + 2, top + 2, width - 4, height - 4, SURFACE, SURFACE_DEEP, DITHER.check25, 2);
      }

      const titleColor = spec.primary ? TEXT : spec.enabled ? INK : MUTED;
      const detailColor = spec.primary ? VGA.yellow : spec.enabled ? TITLE : MUTED;
      this.label(x + 8, top + 6, spec.title, 12, titleColor, 0, 0, true);
      this.label(x + 8, top + 24, spec.detail, 12, detailColor, 0, 0, true);
      pixelRect(
        g,
        x + width - 12,
        top + 6,
        6,
        6,
        spec.primary ? REWARD : spec.enabled ? VGA.green : SURFACE_DEEP,
      );
      const capW = spec.hint.length > 1 ? 22 : 16;
      const capX = x + width - capW - 6;
      wellRect(g, capX, top + 24, capW, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(capX + capW / 2, top + 26, spec.hint, 12, INK, 0.5, 0);

      const zone = this.add
        .zone(x + width / 2, top + height / 2, width, height)
        .setInteractive({ useHandCursor: spec.enabled });
      if (spec.enabled) zone.on("pointerdown", spec.onClick);
      this.world?.add(zone);
    });
  }

  private buttonSpecs(state: EmpireState): ButtonSpec[] {
    const over = state.over;
    const specs: ButtonSpec[] = BUILD_BUTTONS.map(([kind, title], index) => {
      const cost = buildCost(kind, state.buildings, state.def);
      return {
        id: kind,
        hint: String(index + 1),
        title: `BUILD ${title.toUpperCase()}`,
        detail: formatMoney(cost),
        enabled: !over && state.money >= cost,
        primary: false,
        onClick: () => this.act(`build_${kind}`),
      };
    });
    const revenue = collectRevenue(state.passengers, state.buildings, state.def);
    specs.push({
      id: "collect",
      hint: "SP",
      title: "COLLECT",
      detail: `+${formatMoney(revenue)}`,
      enabled: !over && state.passengers > 0,
      primary: !over && state.money + revenue >= state.def.targetMoney,
      onClick: () => this.act("collect_revenue"),
    });
    return specs;
  }

  /* --------------------------------- helpers -------------------------------- */

  private tag(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    value: string,
  ): void {
    wellRect(g, x, y, w, 20, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + w / 2, y + 4, value, 12, INK, 0.5, 0, true);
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

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          ...pixelTextStyle(12, hex(PAPER), { bold: true }),
          backgroundColor: hex(TITLE),
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(30);
    }
    this.toastText.setText(message).setVisible(true);
    this.toastText.setPosition(this.scale.width / 2, this.scale.height - 18);
    this.toastTimer = this.time.delayedCall(2200, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }
}
