/*
 * Phaser view for City Take Over. Rules live in `logic.ts`; this file paints
 * the contested city map through the shared pixel kit - a dithered war table,
 * cities as sunken wells with shape-coded ownership, stamped troop columns and
 * stepped combat text - and turns pointer, keyboard and pad input into game
 * actions. The shared GameShell owns the HUD chips and the help/cheats/result
 * dialogs; the solo and room flow is untouched by the visual migration.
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
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
  type PixelTextSize,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  FX_TTL,
  MAP_HEIGHT,
  MAP_WIDTH,
  MAX_STARS,
  RECRUIT_CD,
  SIDE_NAME,
  applyCheat,
  canUpgrade,
  cityAtPoint,
  cycleOwned,
  cycleTarget,
  hintMove,
  nearestTarget,
  newGame,
  pushFx,
  radiusOf,
  recruit,
  sendTroop,
  sideSummary,
  stepGame,
  upgradeCity,
  upgradeCost,
} from "./logic";
import type { GameState } from "./logic";
import { levelDataFor } from "./levels";
import type { CityOnline, OnlineCityState } from "./online";
import { bestFor, loadProgress, recordWin, resetProgress } from "./session";
import type { CampaignProgress } from "./session";

const C = cartridge("city-take-over");

/* Colour roles: the cartridge owns identity, VGA and its mixes own the chrome. */
const P = {
  field: C.field,
  fieldDeep: C.fieldDeep,
  surface: C.surface,
  surfaceDeep: C.surfaceDeep,
  ink: C.ink,
  paper: C.paper,
  accent: C.accent,
  rival: C.rival,
  danger: C.danger,
  reward: C.reward,
  prop: C.prop,
  text: C.text,
  light: VGA.white,
  dark: MIX.inkMuted,
  grid: MIX.deepGray,
  muted: MIX.inkMuted,
} as const;

/** Bottom strip kept clear for the shared touch pad. */
const PAD_RESERVE = 84;
const HIT_PAD = 18;
const LONG_PRESS_MS = 550;
const DOUBLE_TAP_MS = 340;
const FIELD_KEY = "city-take-over-field";
const DESK_KEY = "city-take-over-desk";

/* ---------------------------- stamped pixel art ---------------------------- */

/*
 * Ownership stays shape-coded: captured cities fly a pennant (side 0) or a
 * square banner (side 1), neutral cities carry a cross instead of a flag and a
 * dashed rim instead of a solid one.
 */
const FLAG_PENNANT: readonly string[] = [
  "..PPP....",
  "..PWWW...",
  "..PWWWW..",
  "..PWWW...",
  "..PPP....",
  "..P......",
  "..P......",
  "..P......",
];
const FLAG_BANNER: readonly string[] = [
  "..PPPPPP.",
  "..PWWWWP.",
  "..PWWWWP.",
  "..PWWWWP.",
  "..PPPPPP.",
  "..P......",
  "..P......",
  "..P......",
];
const CROSS_MARK: readonly string[] = [
  "XX...XX",
  "XXX.XXX",
  ".XXXXX.",
  "..XXX..",
  ".XXXXX.",
  "XXX.XXX",
  "XX...XX",
];
const CROWN_MARK: readonly string[] = [
  "Y.....Y",
  "YY...YY",
  "YYYYYYY",
  "Y.YYY.Y",
];
const STAR_ON: readonly string[] = [
  "..X..",
  ".XXX.",
  "XXXXX",
  ".XXX.",
  "..X..",
];
const STAR_OFF: readonly string[] = [
  "..X..",
  ".X.X.",
  "X...X",
  ".X.X.",
  "..X..",
];
const UNIT_COLUMN: readonly string[] = [
  "..X..",
  ".XXX.",
  "XXXXX",
  ".XXX.",
  "..X..",
];
const UNIT_BLOCK: readonly string[] = [
  "XXXXX",
  "X...X",
  "X.W.X",
  "X...X",
  "XXXXX",
];

/** Ownership colour from the cartridge: Azure accent, Ruby rival, gray neutral. */
function sideColor(owner: number): number {
  if (owner === 0) return P.accent;
  if (owner === 1) return P.rival;
  return P.prop;
}

/**
 * City Take Over - Phaser map view and input. The rules live in `logic.ts`;
 * the shared GameShell owns the HUD chips and the help/cheats/result dialogs.
 */
export class CityTakeOverScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly progress: CampaignProgress;

  private state: GameState;
  private levelIndex: number;
  private online: CityOnline | null = null;

  private selected = -1;
  private target = -1;
  private hover = -1;
  private fraction = 0.5;
  private paused = false;
  private practice = false;
  private resultShown = false;
  private helpShown = false;
  private hudClock = 0;

  private world!: Phaser.GameObjects.Container;
  private desk: Phaser.GameObjects.TileSprite | null = null;
  private background!: Phaser.GameObjects.Graphics;
  private aimGraphics!: Phaser.GameObjects.Graphics;
  private cityGraphics!: Phaser.GameObjects.Graphics;
  private troopGraphics!: Phaser.GameObjects.Graphics;
  private cityTexts: Phaser.GameObjects.Text[] = [];
  private troopTexts: Phaser.GameObjects.Text[] = [];
  private fxTexts: Phaser.GameObjects.Text[] = [];
  private hqTexts: Phaser.GameObjects.Text[] = [];
  private fractionText: Phaser.GameObjects.Text | null = null;

  private offsetX = 0;
  private offsetY = 0;
  private zoom = 1;

  private dragFrom = -1;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragging = false;
  private dragPoint: { x: number; y: number } | null = null;
  private longPress: Phaser.Time.TimerEvent | null = null;
  private lastTap = { i: -1, t: 0 };
  private padUnsubscribe: (() => void) | null = null;

  constructor(shell: GameShell) {
    super("city-take-over");
    this.shell = shell;
    this.progress = loadProgress();
    this.levelIndex = this.progress.unlocked;
    this.state = newGame(this.makeSeed(), levelDataFor(this.levelIndex));
  }

  create(): void {
    this.cameras.main.setBackgroundColor(P.fieldDeep);
    this.cityTexts = [];
    this.troopTexts = [];
    this.fxTexts = [];
    this.hqTexts = [];

    // Desk wallpaper behind the framed map: one cached dither tile, resized
    // with the viewport instead of redrawn per frame.
    this.desk = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESK_KEY, P.fieldDeep, P.field, DITHER.check50, 4),
      )
      .setOrigin(0, 0)
      .setDepth(-20);

    this.world = this.add.container(0, 0);
    const field = this.add
      .tileSprite(
        0,
        0,
        MAP_WIDTH,
        MAP_HEIGHT,
        patternTexture(this, FIELD_KEY, P.field, P.fieldDeep, DITHER.check25, 4),
      )
      .setOrigin(0, 0);
    this.world.add(field);

    this.background = this.add.graphics();
    this.aimGraphics = this.add.graphics();
    this.cityGraphics = this.add.graphics();
    this.troopGraphics = this.add.graphics();
    this.world.add([this.background, this.aimGraphics, this.cityGraphics, this.troopGraphics]);

    this.drawBackground();
    this.syncCityTextPool();
    for (let i = 0; i < 2; i += 1) this.hqTexts.push(this.makeText(12, P.text, true));
    this.fractionText = this.makeText(12, P.text, true);

    this.input.on("pointerdown", this.handlePointerDown);
    this.input.on("pointermove", this.handlePointerMove);
    this.input.on("pointerup", this.handlePointerUp);
    this.input.on("pointerupoutside", this.handlePointerUp);
    this.input.mouse?.disableContextMenu();

    this.scale.on("resize", this.handleResize);
    this.layout();

    this.padUnsubscribe = this.shell.onPad((event) => {
      if (event.pressed) this.handlePad(event.control);
    });
    this.bindKeyboard();

    this.events.once("shutdown", this.shutdown);
    this.events.once("destroy", this.shutdown);

    this.updateHud();
    if (!this.helpShown) {
      this.helpShown = true;
      const freshProfile =
        this.progress.unlocked === 1 && Object.keys(this.progress.best).length === 0;
      if (freshProfile) this.openHelp();
    }
  }

  update(_time: number, delta: number): void {
    if (!this.state) return;
    const dt = Math.min(0.05, delta / 1000);
    if (this.online) {
      // The room simulation keeps running while a local overlay is open.
      this.online.update();
    } else if (!this.isFrozen() && !this.state.over) {
      stepGame(this.state, dt, true);
      if (this.state.over) this.showResult();
    }
    this.renderFrame();
    this.hudClock += dt;
    if (this.hudClock >= 0.15) {
      this.hudClock = 0;
      this.updateHud();
    }
  }

  /* ------------------------------------------------------------------ */
  /* GameInstance API                                                    */
  /* ------------------------------------------------------------------ */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  restartLevel(): void {
    if (this.online) return;
    this.startLevel(this.levelIndex);
  }

  /** Pause menu: wipes campaign progress and starts over at level 1. */
  newGame(): void {
    if (this.online) return;
    resetProgress(this.progress);
    this.practice = false;
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.startLevel(1);
  }

  nextLevel(): void {
    if (this.online) return;
    this.startLevel(this.levelIndex + 1);
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    if (this.online) return;
    this.startLevel(index);
    this.practice = true;
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const online = this.online !== null;
    return {
      level: this.levelIndex,
      hint: online
        ? "Cheats are disabled in online rooms."
        : "Levels 1-100 campaign, 101+ endless. Jumps are practice runs.",
      disabled: online,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(this.levelIndex + 1),
      prev: () => this.loadLevel(this.levelIndex - 1),
    };
  }

  openHelp(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  openCheats(): void {
    if (this.online) {
      this.shell.hideDialog("help");
      this.shell.showCheats({
        note: "Cheats are disabled in online rooms.",
        sections: [
          cheatSection("online", "Online", [
            cheatAction("close", "Close", () => this.shell.hideDialog("cheats")),
          ]),
        ],
      });
      return;
    }
    if (this.state.over) return;
    this.shell.hideDialog("help");
    const run = (kind: string): void => {
      const cursor = this.selected >= 0 ? this.selected : this.hover;
      applyCheat(this.state, kind, cursor);
      this.updateHud();
    };
    this.shell.showCheats(() => ({
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("troops", "+100 troops (all your cities)", () => run("troops")),
          cheatAction("upgrade", "Max upgrade (all your cities)", () => run("upgrade")),
          cheatAction("weaken", "Rival garrison down to 1", () => run("weaken")),
          cheatAction("capture", "Capture city under cursor", () => run("capture")),
        ]),
        cheatSection("toggles", "Toggles", [
          cheatToggle("freeze", "Freeze bot", !this.state.aiOn, () => run("freeze")),
          cheatToggle("turbo", "Turbo growth x5", this.state.boost !== 1, () => run("turbo")),
        ]),
      ],
    }));
  }

  dispose(): void {
    this.shutdown();
  }

  /* ------------------------------------------------------------------ */
  /* Online room                                                         */
  /* ------------------------------------------------------------------ */

  get campaignLevel(): number {
    return this.levelIndex;
  }

  setOnline(online: CityOnline): void {
    this.online = online;
  }

  /** Adopts the host's authoritative snapshot (both seats render the same). */
  applyOnlineState(state: OnlineCityState): void {
    this.state = state.game;
    if (this.state.over) this.showResult();
    this.updateHud();
  }

  /** Seat this client controls: the room seat online, side 0 offline. */
  private get side(): number {
    return this.online?.seat ?? 0;
  }

  /* ------------------------------------------------------------------ */
  /* Level flow                                                          */
  /* ------------------------------------------------------------------ */

  private makeSeed(): number {
    return ((Date.now() >>> 0) ^ Math.imul(this.levelIndex, 2654435761)) >>> 0;
  }

  private startLevel(level: number): void {
    this.levelIndex = Math.max(1, Math.floor(level) || 1);
    this.state = newGame(this.makeSeed(), levelDataFor(this.levelIndex));
    this.practice = false;
    this.selected = -1;
    this.target = -1;
    this.hover = -1;
    this.resultShown = false;
    this.dragFrom = -1;
    this.dragging = false;
    this.dragPoint = null;
    this.longPress?.remove(false);
    this.longPress = null;
    this.shell.hideDialog("result");
    this.syncCityTextPool();
    this.updateHud();
  }

  private showResult(): void {
    if (this.resultShown || !this.state.over) return;
    this.resultShown = true;
    const won = this.state.winner === this.side;
    const draw = this.state.winner === -2;
    const you = sideSummary(this.state, this.side);
    const levelLabel = this.online
      ? "Online room"
      : this.state.endless
        ? `Endless ${this.state.levelNum - 100}`
        : `Level ${this.levelIndex} / 100`;

    if (won && !this.online && !this.practice) {
      recordWin(this.progress, this.levelIndex, this.state.t);
      this.updateHud();
    }
    const best = this.online ? null : bestFor(this.progress, this.levelIndex);

    const body = document.createElement("div");
    const stats = document.createElement("p");
    stats.textContent = `${you.cities}/${this.state.b.length} cities \u00b7 ${you.troops} troops \u00b7 ${Math.floor(this.state.t)}s`;
    const label = document.createElement("p");
    label.textContent = `${levelLabel} - ${this.state.levelName}${won ? " cleared!" : ""}`;
    body.append(stats, label);
    if (won && best !== null) {
      const bestLine = document.createElement("p");
      bestLine.textContent = `Best time: ${best}s`;
      body.append(bestLine);
    }

    const actions: DialogAction[] = this.online
      ? [{ label: "Close" }]
      : [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (won && !this.online) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextLevel() });
    }

    this.shell.showDialog("result", {
      title: won ? "Victory" : draw ? "Draw" : "Defeat",
      body,
      actions,
    });
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                           */
  /* ------------------------------------------------------------------ */

  /** Static map plate: silver frame, sunken edge, plotting grid and rings. */
  private drawBackground(): void {
    const g = this.background;
    g.clear();

    // Silver mat around the field (border strips only: the dithered field
    // tile underneath must stay visible inside the frame).
    const mat = 8;
    pixelRect(g, MAP_WIDTH + mat, 4 - mat, 4, MAP_HEIGHT + mat * 2, P.ink);
    pixelRect(g, -mat + 4, MAP_HEIGHT + mat, MAP_WIDTH + mat * 2, 4, P.ink);
    pixelRect(g, -mat, -mat, MAP_WIDTH + mat * 2, mat, P.surface);
    pixelRect(g, -mat, MAP_HEIGHT, MAP_WIDTH + mat * 2, mat, P.surface);
    pixelRect(g, -mat, 0, mat, MAP_HEIGHT, P.surface);
    pixelRect(g, MAP_WIDTH, 0, mat, MAP_HEIGHT, P.surface);

    // Raised outer edge and sunken inner edge, both 2px.
    bevelRect(g, -mat, -mat, MAP_WIDTH + mat * 2, MAP_HEIGHT + mat * 2, {
      light: P.light,
      dark: P.dark,
      thickness: 2,
    });
    bevelRect(g, 0, 0, MAP_WIDTH, MAP_HEIGHT, {
      raised: false,
      light: P.light,
      dark: P.dark,
      thickness: 2,
    });

    // Dotted minor grid, solid major grid.
    for (let x = 40; x < MAP_WIDTH; x += 40) {
      for (let y = 8; y < MAP_HEIGHT - 8; y += 8) pixelRect(g, x, y, 1, 4, P.grid);
    }
    for (let y = 40; y < MAP_HEIGHT; y += 40) {
      for (let x = 8; x < MAP_WIDTH - 8; x += 8) pixelRect(g, x, y, 4, 1, P.grid);
    }
    for (let x = 160; x < MAP_WIDTH; x += 160) {
      pixelLine(g, x, 8, x, MAP_HEIGHT - 8, P.fieldDeep, 1);
    }
    for (let y = 160; y < MAP_HEIGHT; y += 160) {
      pixelLine(g, 8, y, MAP_WIDTH - 8, y, P.fieldDeep, 1);
    }

    // Central plotting rings with cardinal ticks.
    const cx = MAP_WIDTH / 2;
    const cy = MAP_HEIGHT / 2;
    pixelEllipseOutline(g, cx, cy, 120, 120, P.fieldDeep, 2);
    pixelEllipseOutline(g, cx, cy, 220, 220, P.fieldDeep, 1);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      pixelLine(
        g,
        cx + Math.cos(a) * 104,
        cy + Math.sin(a) * 104,
        cx + Math.cos(a) * 112,
        cy + Math.sin(a) * 112,
        P.fieldDeep,
        2,
      );
    }

    this.drawCompass(g, 44, 44);
    this.brackets(g, 10, 10, MAP_WIDTH - 20, MAP_HEIGHT - 20, P.accent, 18);
  }

  /** Compass rose in the map corner: solid needle over a dithered star. */
  private drawCompass(g: Phaser.GameObjects.Graphics, cx: number, cy: number): void {
    const star: Array<[number, number]> = [
      [cx, cy - 20],
      [cx + 6, cy - 6],
      [cx + 20, cy],
      [cx + 6, cy + 6],
      [cx, cy + 20],
      [cx - 6, cy + 6],
      [cx - 20, cy],
      [cx - 6, cy - 6],
    ];
    fillPolygon(g, star, P.fieldDeep);
    ditherPolygon(g, star, P.surfaceDeep, { rowStep: 4, period: 6, duty: 2 });
    pixelEllipseOutline(g, cx, cy, 23, 23, P.surfaceDeep, 1);
    fillPolygon(
      g,
      [
        [cx, cy - 16],
        [cx + 4, cy - 4],
        [cx - 4, cy - 4],
      ],
      P.accent,
    );
    pixelRect(g, cx - 1, cy - 1, 2, 2, P.paper);
  }

  private brackets(
    g: Phaser.GameObjects.Graphics,
    left: number,
    top: number,
    width: number,
    height: number,
    color: number,
    size = 8,
  ): void {
    const b = Math.max(4, Math.round(size));
    const t = 2;
    pixelRect(g, left, top, b, t, color);
    pixelRect(g, left, top, t, b, color);
    pixelRect(g, left + width - b, top, b, t, color);
    pixelRect(g, left + width - t, top, t, b, color);
    pixelRect(g, left, top + height - t, b, t, color);
    pixelRect(g, left, top + height - b, t, b, color);
    pixelRect(g, left + width - b, top + height - t, b, t, color);
    pixelRect(g, left + width - t, top + height - b, t, b, color);
  }

  private makeText(size: PixelTextSize, color: number, plate = false): Phaser.GameObjects.Text {
    const style = pixelTextStyle(size, hex(color), { bold: true });
    if (plate) {
      style.backgroundColor = hex(P.fieldDeep);
      style.padding = { x: 2, y: 1 };
    }
    const text = this.add.text(0, 0, "", style).setOrigin(0.5);
    this.world.add(text);
    return text;
  }

  private syncCityTextPool(): void {
    if (!this.world) return;
    const count = this.state.b.length;
    while (this.cityTexts.length < count) this.cityTexts.push(this.makeText(14, P.text, true));
    while (this.cityTexts.length > count) this.cityTexts.pop()?.destroy();
  }

  private renderFrame(): void {
    const st = this.state;
    if (!st) return;
    this.renderAim(st);
    this.renderCities(st);
    this.renderTroops(st);
    this.renderFx(st);
  }

  private renderAim(st: GameState): void {
    const g = this.aimGraphics;
    g.clear();
    const from = this.selected >= 0 ? st.b[this.selected] : null;
    if (!from) {
      this.fractionText?.setVisible(false);
      return;
    }
    const targetCity = this.target >= 0 ? st.b[this.target] : null;
    const point = targetCity
      ? { x: targetCity.x, y: targetCity.y }
      : this.dragging
        ? this.dragPoint
        : null;
    if (!point) {
      this.fractionText?.setVisible(false);
      return;
    }

    const color = sideColor(this.side);
    this.dashedLine(g, from.x, from.y, point.x, point.y, color, 1, 7, 5);

    const length = Math.hypot(point.x - from.x, point.y - from.y) || 1;
    const ux = (point.x - from.x) / length;
    const uy = (point.y - from.y) / length;
    pixelLine(g, point.x, point.y, point.x - ux * 12 - uy * 7, point.y - uy * 12 + ux * 7, color, 1);
    pixelLine(g, point.x, point.y, point.x - ux * 12 + uy * 7, point.y - uy * 12 - ux * 7, color, 1);

    if (targetCity) {
      const r = radiusOf(targetCity.s) + 12;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        pixelLine(
          g,
          targetCity.x + dx * r,
          targetCity.y + dy * r,
          targetCity.x + dx * (r + 7),
          targetCity.y + dy * (r + 7),
          P.reward,
          2,
        );
      }
    } else {
      pixelEllipseOutline(g, point.x, point.y, 6, 6, P.text, 1);
      pixelLine(g, point.x - 9, point.y, point.x + 9, point.y, P.text, 1);
      pixelLine(g, point.x, point.y - 9, point.x, point.y + 9, P.text, 1);
    }

    const label = this.fractionText;
    if (label) {
      label
        .setVisible(true)
        .setText(`SEND ${Math.round(this.fraction * 100)}%`)
        .setPosition((from.x + point.x) / 2, (from.y + point.y) / 2 - 12);
    }
  }

  private renderCities(st: GameState): void {
    const g = this.cityGraphics;
    g.clear();
    this.drawFrontLine(g, st);

    st.b.forEach((city, i) => {
      const radius = radiusOf(city.s);
      const owner = city.owner;
      const captured = owner >= 0;
      const color = sideColor(owner);

      // Hard shadow, silver rim and a sunken dark well: a city is a district
      // well, not a floating disc.
      pixelEllipse(g, city.x + 3, city.y + 3, radius + 4, radius + 4, P.ink);
      if (captured) {
        pixelEllipseOutline(g, city.x, city.y, radius + 4, radius + 4, color, 2);
      } else {
        this.dashedRing(g, city.x, city.y, radius + 4, P.prop, 12);
      }
      pixelEllipse(g, city.x, city.y, radius + 2, radius + 2, P.surface);
      pixelEllipse(g, city.x, city.y, radius - 1, radius - 1, P.fieldDeep);
      pixelEllipseOutline(g, city.x, city.y, radius - 3, radius - 3, P.field, 1);

      if (i < 2) {
        pixelEllipseOutline(g, city.x, city.y, radius + 7, radius + 7, color, 1);
        stampSprite(g, CROWN_MARK, { Y: P.reward, D: P.prop }, city.x, city.y - radius - 30, 2);
      }

      if (captured) {
        stampSprite(
          g,
          owner === 0 ? FLAG_PENNANT : FLAG_BANNER,
          { P: color, W: P.paper },
          city.x,
          city.y - radius - 16,
          2,
        );
      } else {
        stampSprite(g, CROSS_MARK, { X: P.prop }, city.x, city.y - radius - 15, 2);
      }

      // Five upgrade pips; filled count matches the star level.
      for (let k = 0; k < MAX_STARS; k += 1) {
        const sx = city.x + (k - (MAX_STARS - 1) / 2) * 9;
        const sy = city.y + radius + 10;
        const filled = k <= city.s;
        stampSprite(
          g,
          filled ? STAR_ON : STAR_OFF,
          { X: filled ? color : P.surfaceDeep },
          sx,
          sy,
          1,
        );
      }

      // Recruit cooldown as a segmented ring of ticks.
      if (city.owner === this.side && city.rc > 0) {
        const total = 16;
        const progress = 1 - city.rc / RECRUIT_CD;
        for (let k = 0; k < total; k += 1) {
          const a = -Math.PI / 2 + (k / total) * Math.PI * 2;
          const on = (k + 1) / total <= progress + 0.001;
          pixelRect(
            g,
            city.x + Math.cos(a) * (radius + 8) - 1,
            city.y + Math.sin(a) * (radius + 8) - 1,
            2,
            2,
            on ? P.paper : P.fieldDeep,
          );
        }
      }

      // Selection: solid double ring plus corner brackets. Target: ticks.
      if (i === this.selected) {
        pixelEllipseOutline(g, city.x, city.y, radius + 11, radius + 11, P.paper, 2);
        this.brackets(
          g,
          city.x - radius - 16,
          city.y - radius - 16,
          (radius + 16) * 2,
          (radius + 16) * 2,
          P.accent,
          9,
        );
      } else if (this.selected >= 0 && i === this.target) {
        this.dashedRing(g, city.x, city.y, radius + 11, P.reward, 16);
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          pixelRect(g, city.x + dx * (radius + 14) - 2, city.y + dy * (radius + 14) - 2, 4, 4, P.reward);
        }
      }

      const text = this.cityTexts[i];
      if (text) {
        text.setPosition(city.x, city.y + 3);
        text.setText(String(Math.floor(city.u)));
      }
    });

    this.hqTexts.forEach((text, i) => {
      const city = st.b[i];
      if (!city) {
        text.setVisible(false);
        return;
      }
      const name = SIDE_NAME[i] ?? SIDE_NAME[0];
      text
        .setVisible(true)
        .setText(i === this.side ? `${name} (YOU)` : name)
        .setPosition(city.x, city.y + radiusOf(city.s) + 24);
    });
  }

  /** City-ownership strip: one segment per district, neutral in gray. */
  private drawFrontLine(g: Phaser.GameObjects.Graphics, st: GameState): void {
    const width = 220;
    const height = 10;
    const x = Math.round((MAP_WIDTH - width) / 2);
    const y = 10;
    wellRect(g, x, y, width, height, P.fieldDeep, {
      light: P.light,
      dark: P.dark,
      thickness: 1,
    });
    const inner = width - 4;
    const count = Math.max(1, st.b.length);
    const segment = inner / count;
    st.b.forEach((city, i) => {
      const color = city.owner >= 0 ? sideColor(city.owner) : P.surfaceDeep;
      pixelRect(g, x + 2 + i * segment, y + 2, Math.max(2, segment - 1), height - 4, color);
    });
    pixelRect(g, x + width / 2 - 1, y, 2, height, P.light);
  }

  private dashedRing(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    radius: number,
    color: number,
    count: number,
  ): void {
    for (let k = 0; k < count; k += 1) {
      const a = (k / count) * Math.PI * 2;
      pixelRect(g, cx + Math.cos(a) * radius - 1, cy + Math.sin(a) * radius - 1, 3, 3, color);
    }
  }

  private renderTroops(st: GameState): void {
    const g = this.troopGraphics;
    g.clear();
    let labelIndex = 0;
    for (const troop of st.troops) {
      const from = st.b[troop.from];
      const to = st.b[troop.to];
      const color = sideColor(troop.owner);
      if (from && to) {
        this.dashedLine(g, from.x, from.y, to.x, to.y, color, 1, 3, 9);
      }

      const traveled = troop.dist - troop.left;
      const dots = Math.min(16, Math.max(1, Math.round(troop.n / 2)));
      for (let k = dots - 1; k >= 0; k -= 1) {
        const back = Math.min(k * 7, traveled);
        const wobble = Math.sin(st.t * 5 + troop.id * 1.7 + k * 1.35) * 3.2;
        const dx = troop.x - troop.dx * back - troop.dy * wobble;
        const dy = troop.y - troop.dy * back + troop.dx * wobble;
        stampSprite(
          g,
          troop.owner === 0 ? UNIT_COLUMN : UNIT_BLOCK,
          { X: color, W: P.paper },
          dx,
          dy,
          k === 0 ? 2 : 1,
        );
      }

      let label = this.troopTexts[labelIndex];
      if (!label) {
        label = this.makeText(12, P.text, true);
        this.troopTexts.push(label);
      }
      label
        .setVisible(true)
        .setPosition(troop.x, troop.y - 12)
        .setText(String(troop.n))
        .setColor(hex(color));
      labelIndex += 1;
    }
    for (let i = labelIndex; i < this.troopTexts.length; i += 1) {
      this.troopTexts[i]?.setVisible(false);
    }
  }

  private renderFx(st: GameState): void {
    let index = 0;
    for (const fx of st.fx) {
      const age = st.t - fx.born;
      if (age < 0 || age >= FX_TTL) continue;
      let text = this.fxTexts[index];
      if (!text) {
        text = this.makeText(12, P.text);
        this.fxTexts.push(text);
      }
      // Stepped fade: three fixed palette bands instead of opacity.
      const base = snapToPalette(fx.c);
      const color = age < 0.4 ? base : age < 0.8 ? P.surface : age < 1.1 ? P.surfaceDeep : P.muted;
      text
        .setVisible(true)
        .setPosition(fx.x, fx.y - age * 26)
        .setText(fx.txt)
        .setColor(hex(color));
      index += 1;
    }
    for (let i = index; i < this.fxTexts.length; i += 1) this.fxTexts[i]?.setVisible(false);
  }

  private dashedLine(
    g: Phaser.GameObjects.Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    color: number,
    size: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (length < 1) return;
    const ux = (x1 - x0) / length;
    const uy = (y1 - y0) / length;
    for (let d = 0; d < length; d += dash + gap) {
      const end = Math.min(length, d + dash);
      pixelLine(g, x0 + ux * d, y0 + uy * d, x0 + ux * end, y0 + uy * end, color, size);
    }
  }

  private layout(): void {
    if (!this.world) return;
    const { width, height } = this.scale;
    this.desk?.setSize(width, height);
    const availableWidth = Math.max(120, width - 16);
    const availableHeight = Math.max(120, height - PAD_RESERVE - 16);
    this.zoom = Math.min(availableWidth / MAP_WIDTH, availableHeight / MAP_HEIGHT);
    this.offsetX = (width - MAP_WIDTH * this.zoom) / 2;
    this.offsetY = Math.max(8, (height - PAD_RESERVE - MAP_HEIGHT * this.zoom) / 2);
    this.world.setPosition(this.offsetX, this.offsetY);
    this.world.setScale(this.zoom);
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return { x: (pointer.x - this.offsetX) / this.zoom, y: (pointer.y - this.offsetY) / this.zoom };
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private isFrozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private readonly handleResize = (): void => {
    this.layout();
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.isFrozen() || this.state.over) return;
    const point = this.toWorld(pointer);
    const index = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    if (index < 0) {
      this.selected = -1;
      this.target = -1;
      this.hover = -1;
      this.lastTap = { i: -1, t: 0 };
      return;
    }
    this.hover = index;
    if (pointer.rightButtonDown()) {
      this.playerUpgrade(index);
      return;
    }
    this.dragFrom = index;
    this.dragStartX = pointer.x;
    this.dragStartY = pointer.y;
    this.dragging = false;
    this.dragPoint = point;

    const mine = this.state.b[index]?.owner === this.side;
    this.longPress?.remove(false);
    this.longPress = null;
    if (mine) {
      this.longPress = this.time.delayedCall(LONG_PRESS_MS, () => {
        this.longPress = null;
        if (this.dragFrom === index && !this.dragging) {
          this.playerUpgrade(index);
          this.dragFrom = -1;
        }
      });
    }
  };

  private readonly handlePointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (this.isFrozen()) return;
    const point = this.toWorld(pointer);
    this.hover = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    if (this.dragFrom < 0) return;
    if (
      !this.dragging &&
      Math.hypot(pointer.x - this.dragStartX, pointer.y - this.dragStartY) > 8
    ) {
      this.dragging = true;
      this.longPress?.remove(false);
      this.longPress = null;
    }
    this.dragPoint = point;
    if (this.dragging && this.state.b[this.dragFrom]?.owner === this.side) {
      this.target = this.hover >= 0 && this.hover !== this.dragFrom ? this.hover : -1;
    }
  };

  private readonly handlePointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (this.dragFrom < 0) return;
    const from = this.dragFrom;
    const wasDragging = this.dragging;
    const point = this.toWorld(pointer);
    const drop = cityAtPoint(this.state, point.x, point.y, HIT_PAD);
    this.cancelPress();
    if (this.isFrozen() || this.state.over) return;

    if (wasDragging) {
      if (this.state.b[from]?.owner === this.side && drop >= 0 && drop !== from) {
        this.submitSend(from, drop);
      } else {
        this.selected = from;
        this.target = -1;
      }
      this.lastTap = { i: -1, t: 0 };
      return;
    }

    if (drop >= 0) {
      const now = performance.now();
      const mine = this.state.b[drop]?.owner === this.side;
      const doubleTap = this.lastTap.i === drop && now - this.lastTap.t < DOUBLE_TAP_MS;
      this.lastTap = doubleTap ? { i: -1, t: 0 } : { i: drop, t: now };
      if (doubleTap && mine) {
        this.selected = drop;
        const destination = nearestTarget(this.state, drop, this.side);
        if (destination >= 0 && destination !== drop) this.submitSend(drop, destination);
        this.target = -1;
      } else {
        this.interact(drop);
      }
    }
    this.target = -1;
  };

  private cancelPress(): void {
    this.longPress?.remove(false);
    this.longPress = null;
    this.dragFrom = -1;
    this.dragging = false;
    this.dragPoint = null;
  }

  private interact(index: number): void {
    const city = this.state.b[index];
    if (!city) return;
    if (city.owner === this.side) {
      if (this.selected === index) this.submitRecruit(index);
      else {
        this.selected = index;
        this.target = -1;
      }
    } else if (this.selected >= 0) {
      this.submitSend(this.selected, index);
      this.target = -1;
    }
  }

  private submitSend(from: number, to: number): void {
    if (this.isFrozen()) return;
    if (this.online) {
      this.online.sendLocalInput({ type: "send", from, to, frac: this.fraction });
      return;
    }
    sendTroop(this.state, 0, from, to, this.fraction);
  }

  private submitRecruit(index: number): void {
    if (this.isFrozen()) return;
    if (this.online) {
      this.online.sendLocalInput({ type: "recruit", index });
      return;
    }
    recruit(this.state, 0, index);
  }

  private playerUpgrade(index: number): void {
    const city = this.state?.b[index];
    if (!city || city.owner !== this.side || this.state.over || this.isFrozen()) return;
    if (this.online) {
      // The host re-validates; never mutate the local snapshot here.
      if (canUpgrade(this.state, this.side, index)) {
        this.online.sendLocalInput({ type: "upgrade", index });
      }
      return;
    }
    const cost = upgradeCost(city.s);
    if (cost === null) {
      pushFx(this.state, city.x, city.y - radiusOf(city.s) - 8, "MAX", hex(P.danger));
      return;
    }
    if (city.u < cost + 4) {
      pushFx(
        this.state,
        city.x,
        city.y - radiusOf(city.s) - 8,
        `NEED ${Math.ceil(cost + 4 - city.u)}u`,
        hex(P.danger),
      );
      return;
    }
    upgradeCity(this.state, 0, index);
  }

  private cycleSelection(dir: number): void {
    this.selected = cycleOwned(this.state, this.side, this.selected, dir);
    this.target = -1;
  }

  private cycleTargetCity(dir: number): void {
    this.target = cycleTarget(this.state, this.selected, this.target, dir);
  }

  private useHint(): void {
    const move = hintMove(this.state, this.side);
    if (!move) return;
    this.selected = move.from;
    this.target = move.to;
  }

  private handlePad(control: string): void {
    if (this.isFrozen()) return;
    switch (control) {
      case "cycle":
        this.cycleSelection(1);
        break;
      case "left":
        this.cycleSelection(-1);
        break;
      case "right":
        this.cycleSelection(1);
        break;
      case "up":
        this.cycleTargetCity(-1);
        break;
      case "down":
        this.cycleTargetCity(1);
        break;
      case "recruit":
        if (this.selected >= 0) this.submitRecruit(this.selected);
        break;
      case "upgrade":
        if (this.selected >= 0) this.playerUpgrade(this.selected);
        break;
      case "send": {
        if (this.selected < 0) break;
        const destination =
          this.target >= 0 ? this.target : nearestTarget(this.state, this.selected, this.side);
        if (destination >= 0 && destination !== this.selected) {
          this.submitSend(this.selected, destination);
          this.target = -1;
        }
        break;
      }
      case "pct":
        this.fraction = this.fraction === 0.5 ? 1 : 0.5;
        break;
      case "hint":
        this.useHint();
        break;
      default:
        break;
    }
  }

  private bindKeyboard(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown-H", () => this.toggleHelp());
    keyboard.on("keydown-C", () => this.toggleCheats());
    keyboard.on("keydown-ENTER", () => this.handleConfirm());
    keyboard.on("keydown-SPACE", () => this.handleConfirm());
    keyboard.on("keydown-R", () => this.restartLevel());
    keyboard.on("keydown-N", () => this.restartLevel());
    keyboard.on("keydown-A", () => this.cycleSelection(-1));
    keyboard.on("keydown-LEFT", () => this.cycleSelection(-1));
    keyboard.on("keydown-D", () => this.cycleSelection(1));
    keyboard.on("keydown-RIGHT", () => this.cycleSelection(1));
    keyboard.on("keydown-W", () => this.cycleTargetCity(-1));
    keyboard.on("keydown-UP", () => this.cycleTargetCity(-1));
    keyboard.on("keydown-S", () => this.cycleTargetCity(1));
    keyboard.on("keydown-DOWN", () => this.cycleTargetCity(1));
    keyboard.on("keydown-G", () => {
      if (this.selected >= 0) this.submitRecruit(this.selected);
    });
    keyboard.on("keydown-U", () => {
      if (this.selected >= 0) this.playerUpgrade(this.selected);
    });
    keyboard.on("keydown-F", () => {
      this.fraction = this.fraction === 0.5 ? 1 : 0.5;
    });
    keyboard.on("keydown-I", () => this.useHint());
  }

  private handleConfirm(): void {
    if (this.shell.isDialogOpen()) {
      this.closeDialogs();
      return;
    }
    if (this.shell.isPaused()) {
      this.shell.setPaused(false);
      return;
    }
    if (this.state.over) {
      if (this.state.winner === 0) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.selected >= 0 && this.target >= 0 && this.target !== this.selected) {
      this.submitSend(this.selected, this.target);
      this.target = -1;
    } else {
      this.cycleSelection(1);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
    else this.openHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
    else this.openCheats();
  }

  private closeDialogs(): void {
    for (const name of ["result", "cheats", "help"]) {
      if (this.shell.isDialogOpen(name)) this.shell.hideDialog(name);
    }
  }

  /* ------------------------------------------------------------------ */
  /* HUD & dialogs                                                       */
  /* ------------------------------------------------------------------ */

  private updateHud(): void {
    const st = this.state;
    if (!st) return;
    const you = sideSummary(st, this.side);
    const rival = sideSummary(st, 1 - this.side);
    this.shell.setChip("level", this.online ? "Online" : String(this.levelIndex));
    this.shell.setChip("map", st.endless ? `Endless ${st.levelNum - 100}` : st.levelName);
    this.shell.setChip("you", `${you.cities}c \u00b7 ${you.troops}u`);
    this.shell.setChip("rival", `${rival.cities}c \u00b7 ${rival.troops}u`);
    this.shell.setChip("time", `${Math.floor(st.t)}s`);
    this.shell.setChip(
      "first",
      this.online ? (st.first === this.side ? "YOU" : "RIVAL") : st.first === 0 ? "YOU" : "BOT",
    );
    const best = this.online ? null : bestFor(this.progress, this.levelIndex);
    this.shell.setChip("best", best === null ? "\u2013" : `${best}s`);
    this.shell.setChip(
      "status",
      st.over
        ? st.winner === this.side
          ? "Victory"
          : st.winner === -2
            ? "Draw"
            : "Defeat"
        : this.online
          ? `You are ${SIDE_NAME[this.side] ?? SIDE_NAME[0]}`
          : st.t < 6
            ? st.first === 0
              ? "You move first"
              : "Bot moves first"
            : `You are ${SIDE_NAME[0]}`,
    );
  }

  private helpBody(): HTMLElement {
    const wrap = document.createElement("div");
    // Keep the dialog usable on short screens without touching shared styles.
    wrap.style.maxHeight = "55vh";
    wrap.style.overflowY = "auto";
    wrap.style.paddingRight = "4px";
    const sections: [string, string[]][] = [
      [
        "Map controls (mouse & touch)",
        [
          "Drag from your city to another city to march there; drop on your own city to reinforce.",
          "Tap your city to select it, then tap a destination to send troops.",
          "Double-tap your city to auto-send to its nearest rival / neutral city.",
          "Long-press (touch) or right-click (mouse) a city to upgrade it. Tap empty space to deselect.",
        ],
      ],
      [
        "Buttons & keys",
        [
          "Pad: Next cycles your cities, +12 recruits, Upgrade raises a star, Send marches, 50/100 toggles the send size, Hint suggests an attack.",
          "Keys: A/D or arrows select, W/S target, Enter/Space send or confirm, G recruit, U upgrade, F send size, I hint, R or N restart, H help, C cheats, P/Esc pause.",
        ],
      ],
      [
        "HUD",
        [
          "LEVEL: campaign level (Online in a room) \u00b7 MAP: level name \u00b7 YOU / RIVAL: cities and troops.",
          "TIME: match seconds \u00b7 FIRST: who moved first \u00b7 BEST: best victory time \u00b7 STATUS: turn and result.",
        ],
      ],
      [
        "Rules",
        [
          "Cities produce troops; higher stars produce faster and hold more (up to 500 at 5 stars).",
          "Upgrades cost troops; recruit adds +12 with a cooldown.",
          "Arriving troops reinforce allies or wear down garrisons; a city at 0 changes owner.",
          "Capture every city to win. 100 levels, then endless maps. Progress saves locally.",
        ],
      ],
      [
        "Modes",
        [
          "Solo: you against the bot. Room: a private 2-player duel; you command Azure or Ruby (seat).",
          "Both modes use the same map, rules and controls; the room lobby handles the invite code.",
        ],
      ],
    ];
    for (const [title, items] of sections) {
      const heading = document.createElement("h3");
      heading.textContent = title;
      const list = document.createElement("ul");
      for (const item of items) {
        const li = document.createElement("li");
        li.textContent = item;
        list.append(li);
      }
      wrap.append(heading, list);
    }
    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                             */
  /* ------------------------------------------------------------------ */

  private readonly shutdown = (): void => {
    this.padUnsubscribe?.();
    this.padUnsubscribe = null;
    this.input.keyboard?.removeAllListeners();
    this.longPress?.remove(false);
    this.longPress = null;
    this.scale.off("resize", this.handleResize);
    this.input.off("pointerdown", this.handlePointerDown);
    this.input.off("pointermove", this.handlePointerMove);
    this.input.off("pointerup", this.handlePointerUp);
    this.input.off("pointerupoutside", this.handlePointerUp);
  };
}
