/*
 * Phaser view for Truck Empire Tycoon. Rules and economy live in logic.ts and
 * campaign state in session.ts; this file draws the freight dispatch office
 * and turns pointer, keyboard and touch-pad input into session actions.
 *
 * Visuals follow the shared pixel kit: an OS 9x dispatch office on a dithered
 * maroon wall. The route map is a paper atlas in a sunken well with maroon
 * roads, stamped city agents and truck cards; the depot roster floats top
 * right as raised silver slots; the cash meter and action buttons are beveled
 * chrome. Rules, economy and HUD cadence stay in the session/logic modules.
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
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import {
  CITIES,
  ROUTES,
  clamp,
  formatMoney,
  levelLabel,
  payoutOf,
  truckPrice,
  type Route,
  type TruckAction,
  type TruckEmpireState,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TruckEmpireSession, type CheatKind, type TruckEmpireResult } from "./session";

const VIEW_W = 960;
const VIEW_H = 540;

/* Cartridge roles: maroon field, silver surface, yellow accent. */
const C = cartridge("truck-empire-tycoon");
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

/* VGA chrome for the OS 9x dispatch office. */
const INK = VGA.black;
const PAPER = VGA.white;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const MUTED = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;

/* Cached dither tiles: the office wall and the map paper are baked once. */
const TEX_WALL = "truck-empire-tycoon-wall";
const TEX_MAP = "truck-empire-tycoon-map";

/* Map board window, in world space. */
const MAP = { x: 10, y: 64, w: 940, h: 410 } as const;
const MAP_WELL = { x: MAP.x + 4, y: MAP.y + 24, w: MAP.w - 8, h: MAP.h - 28 } as const;

/* Panel depot di kanan atas: muat sampai 20 truk tanpa menutupi rute. */
const DEPOT = { x: 686, y: 104, cols: 5, dx: 50, dy: 44 };
const DEPOT_MAX_ROWS = 8;
const BUTTON_TOP = 494;
const BUTTON_HEIGHT = 38;

/* Chunky 1-bit stamps, drawn through stampSprite(). */
const ICONS = {
  truck: [
    "..#########..",
    "..#.......#..",
    ".###########.",
    ".#....#....#.",
    ".###########.",
    "..##.....##..",
    "..##.....##..",
  ],
} as const;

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

interface LaidOutButton {
  spec: ButtonSpec;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TruckEmpireSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function ellipsize(value: string, max: number): string {
  return value.length > max ? `${value.slice(0, max - 1)}\u2026` : value;
}

/** Advance width of the pixel UI font at a tested size. */
function textWidth(chars: number, size: number): number {
  return Math.ceil(chars * size * 0.6);
}

/** Legacy pointToLineDistance used by the route hit test. */
function pointToLineDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const a = px - x1;
  const b = py - y1;
  const c = x2 - x1;
  const d = y2 - y1;
  const dot = a * c + b * d;
  const lenSq = c * c + d * d;
  let param = -1;
  if (lenSq !== 0) param = dot / lenSq;
  let xx: number;
  let yy: number;
  if (param < 0) {
    xx = x1;
    yy = y1;
  } else if (param > 1) {
    xx = x2;
    yy = y2;
  } else {
    xx = x1 + param * c;
    yy = y1 + param * d;
  }
  const dx = px - xx;
  const dy = py - yy;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Grid slot of a truck inside the depot panel (legacy truckSlot). */
function truckSlot(index: number): { x: number; y: number } {
  const col = index % DEPOT.cols;
  const row = Math.floor(index / DEPOT.cols);
  return { x: DEPOT.x + col * DEPOT.dx, y: DEPOT.y + row * DEPOT.dy };
}

/** Road centre dashes: discrete runs, never a gradient. */
function dashedLine(
  g: Phaser.GameObjects.Graphics,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: number,
  size: number,
  dash = 6,
  gap = 8,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  for (let t = 0; t < len; t += dash + gap) {
    const end = Math.min(len, t + dash);
    pixelLine(g, x0 + ux * t, y0 + uy * t, x0 + ux * end, y0 + uy * end, color, size);
  }
}

/** Manifest tag position beside a route: midpoint pushed off the road. */
function routeLabelPos(route: Route): { x: number; y: number } {
  const start = CITIES[route.from];
  const end = CITIES[route.to];
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  let px = -dy / len;
  let py = dx / len;
  if (py > 0) {
    px = -px;
    py = -py;
  }
  return {
    x: Math.round((start.x + end.x) / 2 + px * 12),
    y: Math.round((start.y + end.y) / 2 + py * 12 - 8),
  };
}

export class TruckEmpireScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TruckEmpireSceneHooks;
  private readonly session: TruckEmpireSession;
  private world: Phaser.GameObjects.Container | null = null;
  private wall: Phaser.GameObjects.TileSprite | null = null;
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private ready = false;
  private renderSignature = "";
  private hudSignature = "";

  constructor(shell: GameShell, hooks: TruckEmpireSceneHooks) {
    super("truck-empire-tycoon");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TruckEmpireSession({
      onHud: () => {
        if (this.ready) this.sync();
      },
      onResult: (result) => {
        if (this.ready) this.handleResult(result);
      },
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(FIELD_DEEP);
    const wallKey = patternTexture(this, TEX_WALL, FIELD, FIELD_DEEP, DITHER.check50, 2);
    this.wall = this.add
      .tileSprite(0, 0, this.scale.width, this.scale.height, wallKey)
      .setOrigin(0, 0)
      .setDepth(-1);
    this.world = this.add.container(0, 0);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
    });
    this.ready = true;
    this.layout();
    this.sync(true);
  }

  update(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.consumePad();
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
    this.sync(true);
  }

  /** Pause menu: wipe progress and start the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.session.newGame();
    this.sync(true);
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.sync(true);
  }

  /** Loads an arbitrary level for practice; progress and best money are never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.session.start(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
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

  cheat(kind: CheatKind): void {
    this.session.cheat(kind);
    this.sync(true);
    if (this.session.over) this.shell.hideDialog("cheats");
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (keyboard) {
      keyboard.on("keydown", this.onKeyDown, this);
      keyboard.addCapture("SPACE,ENTER");
    }
    this.input.on(Phaser.Input.Events.POINTER_DOWN, this.onPointerDown, this);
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
      case "KeyB":
        this.act({ type: "buy-truck" });
        break;
      case "Space":
      case "Enter":
        if (this.session.over) this.nextLevel();
        else this.act({ type: "next-day" });
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
      case "Digit5": {
        const route = ROUTES[Number(event.code.slice(-1)) - 1];
        if (route) this.act({ type: "assign", routeId: route.id });
        break;
      }
      case "KeyR":
        this.restartLevel();
        break;
      case "KeyN":
        if (this.session.over) this.nextLevel();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  private onPointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const x = (pointer.x - this.offset.x) / this.fit;
    const y = (pointer.y - this.offset.y) / this.fit;
    if (x < 0 || y < 0 || x > VIEW_W || y > VIEW_H) return;

    for (const button of this.buttonLayout()) {
      if (x >= button.x && x <= button.x + button.w && y >= button.y && y <= button.y + button.h) {
        if (button.spec.enabled) button.spec.onClick();
        return;
      }
    }

    // Klik kotak truk idle di depot = upgrade.
    const trucks = this.session.state.trucks;
    const visibleSlots = Math.min(trucks.length, DEPOT_MAX_ROWS * DEPOT.cols);
    for (let index = 0; index < visibleSlots; index += 1) {
      const truck = trucks[index];
      if (!truck || truck.status !== "idle") continue;
      const slot = truckSlot(index);
      if (x >= slot.x && x <= slot.x + 30 && y >= slot.y && y <= slot.y + 26) {
        this.act({ type: "upgrade", truckId: truck.id });
        return;
      }
    }

    // Klik garis rute = penugasan truk idle.
    for (const route of ROUTES) {
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      if (pointToLineDistance(x, y, start.x, start.y, end.x, end.y) < 20) {
        this.act({ type: "assign", routeId: route.id });
        return;
      }
    }
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "buy_truck")) this.act({ type: "buy-truck" });
    if (this.shell.consumePress(0, "next_day")) this.act({ type: "next-day" });
  }

  private act(action: TruckAction): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.act(action);
    this.sync(true);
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
    const trucks = state.trucks
      .map((truck) => `${truck.id}:${truck.level}:${truck.status}:${truck.routeId}:${truck.progress}`)
      .join(",");
    return [
      this.session.levelIndex,
      state.money,
      state.day,
      state.message,
      this.session.over ? 1 : 0,
      trucks,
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
    const level = this.session.level;
    const signature = [
      this.session.levelIndex,
      state.money,
      state.day,
      state.trucks.length,
      this.session.bestMoney,
      this.session.over ? 1 : 0,
    ].join("|");
    if (!force && signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", levelLabel(this.session.levelIndex));
    this.shell.setChip("day", `${state.day}/${level.dayLimit}`);
    this.shell.setChip("money", formatMoney(state.money));
    this.shell.setChip("target", formatMoney(level.targetMoney));
    this.shell.setChip("fleet", String(state.trucks.length));
    this.shell.setChip("daysleft", String(Math.max(0, level.dayLimit - state.day)));
    this.shell.setChip("best", formatMoney(this.session.bestMoney));
  }

  private closeDialogs(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("help");
  }

  private handleResult(result: TruckEmpireResult): void {
    this.updateHud(true);
    const finished = this.session.state;
    this.time.delayedCall(350, () => {
      // A restart or level change replaces the state; drop the stale dialog.
      if (this.session.state !== finished) return;
      const title = result.won
        ? result.cheated
          ? "Target reached (assisted)"
          : result.endless
            ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
            : `Level ${result.level} Clear!`
        : "Target belum tercapai";
      const stats =
        `${result.levelName} - ${formatMoney(result.money)} dari target ${formatMoney(result.target)} ` +
        `(hari ${result.day}/${result.dayLimit}, armada ${result.fleet}).`;
      const note = result.cheated
        ? "Cheat dipakai: progres tidak disimpan."
        : result.won
          ? result.bestNew
            ? "Progres tersimpan - rekor uang baru!"
            : "Progres tersimpan."
          : "Ulangi level ini?";
      this.shell.showDialog("result", {
        title,
        body: `${stats}\n${note}`,
        actions:
          result.won && !result.cheated
            ? [
                { label: "Replay", onClick: () => this.restartLevel() },
                {
                  label:
                    !result.endless && result.level >= CAMPAIGN_LEVELS
                      ? "Next: endless 101+"
                      : "Next level",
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

    const frame = this.add.graphics();
    this.world.add(frame);
    this.drawMapFrame(frame);

    // Map paper: one cached dither tile stretched under the atlas.
    const mapKey = patternTexture(this, TEX_MAP, PAPER, MIX.silverLight, DITHER.check25, 2);
    this.world.add(
      this.add
        .tileSprite(MAP_WELL.x, MAP_WELL.y, MAP_WELL.w, MAP_WELL.h, mapKey)
        .setOrigin(0, 0),
    );

    const g = this.add.graphics();
    this.world.add(g);
    this.drawMapWell(g);
    this.drawRoutes(g, state);
    this.drawCities(g);
    this.drawTrucks(g, state);
    this.drawDepot(g, state);
    this.drawLedger(g, state);
    this.drawMessage(g, state);
    this.drawProgress(g, state);
    this.drawButtons(g, state);
  }

  /** The dispatch window: silver frame and navy title bar above the atlas. */
  private drawMapFrame(g: Phaser.GameObjects.Graphics): void {
    hardShadow(g, MAP.x, MAP.y, MAP.w, MAP.h, 3, INK);
    bevelRect(g, MAP.x, MAP.y, MAP.w, MAP.h, {
      fill: SURFACE,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, MAP.x + 2, MAP.y + 2, MAP.w - 4, 18, TITLE);
    pixelRect(g, MAP.x + 2, MAP.y + 20, MAP.w - 4, 1, TITLE_DEEP);
    this.label(MAP.x + 8, MAP.y + 3, "ROUTE MAP · JAWA CORRIDOR", 12, TEXT, 0, 0, true);
  }

  /** Sunken atlas well around the paper, plus the compass on its margin. */
  private drawMapWell(g: Phaser.GameObjects.Graphics): void {
    bevelRect(g, MAP_WELL.x, MAP_WELL.y, MAP_WELL.w, MAP_WELL.h, {
      raised: false,
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 2,
    });
    this.drawCompass(g);
  }

  /** Service corridor shading and the compass rose on the atlas margin. */
  private drawCompass(g: Phaser.GameObjects.Graphics): void {
    ditherPolygon(
      g,
      [
        [170, 378],
        [300, 258],
        [470, 208],
        [730, 300],
        [790, 420],
        [700, 466],
        [480, 466],
        [300, 462],
      ],
      SURFACE_DEEP,
      { rowStep: 4, period: 12, duty: 2 },
    );

    const cx = 58;
    const cy = 424;
    pixelEllipseOutline(g, cx, cy, 26, 26, TITLE_DEEP, 1);
    pixelEllipseOutline(g, cx, cy, 18, 18, RIVAL, 1);
    pixelLine(g, cx - 30, cy, cx + 30, cy, FIELD_DEEP, 1);
    pixelLine(g, cx, cy - 30, cx, cy + 30, FIELD_DEEP, 1);
    fillPolygon(
      g,
      [
        [cx, cy - 24],
        [cx + 6, cy],
        [cx, cy + 10],
        [cx - 6, cy],
      ],
      FIELD_DEEP,
    );
    fillPolygon(
      g,
      [
        [cx, cy - 24],
        [cx + 6, cy],
        [cx - 6, cy],
      ],
      ACCENT,
    );
    pixelEllipse(g, cx, cy, 3, 3, INK);
    this.label(cx, cy - 38, "N", 12, INK, 0.5, 0, true);
  }

  /** Roads and manifest tags for every route, active ones in accent yellow. */
  private drawRoutes(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const level = this.session.level;
    ROUTES.forEach((route, index) => {
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const active = state.trucks.some((truck) => truck.routeId === route.id);

      pixelLine(g, start.x, start.y, end.x, end.y, FIELD_DEEP, 8);
      pixelLine(g, start.x, start.y, end.x, end.y, active ? ACCENT : FIELD, 4);
      dashedLine(g, start.x, start.y, end.x, end.y, PAPER, 2, 5, 9);

      const payout = formatMoney(payoutOf(route, index, level));
      const tagW = textWidth(payout.length, 12) + 14;
      const pos = routeLabelPos(route);
      bevelRect(g, pos.x - tagW / 2, pos.y, tagW, 18, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      pixelRect(g, pos.x - tagW / 2 + 4, pos.y + 6, 5, 5, active ? REWARD : PROP);
      this.label(pos.x - tagW / 2 + 13, pos.y + 1, payout, 12, INK, 0, 0, true);

      if (route.requiredLevel > 1) {
        const lock = `min Lv${route.requiredLevel}`;
        const lockW = textWidth(lock.length, 12) + 14;
        wellRect(g, pos.x - lockW / 2, pos.y + 20, lockW, 16, PAPER, {
          light: CHROME_LIGHT,
          dark: SURFACE_DEEP,
          thickness: 1,
        });
        pixelRect(g, pos.x - lockW / 2 + 4, pos.y + 25, 5, 5, DANGER);
        this.label(pos.x - lockW / 2 + 13, pos.y + 21, lock, 12, FIELD_DEEP, 0, 0, true);
      }
    });
  }

  /** City agents: stamped depot plates with manifest name plates. */
  private drawCities(g: Phaser.GameObjects.Graphics): void {
    for (const city of Object.values(CITIES)) {
      pixelEllipse(g, city.x, city.y + 12, 15, 4, MIX.silverLight);
      hardShadow(g, city.x - 11, city.y - 11, 22, 22, 2, INK);
      bevelRect(g, city.x - 11, city.y - 11, 22, 22, {
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
      pixelRect(g, city.x - 7, city.y - 7, 14, 14, FIELD);
      fillPolygon(
        g,
        [
          [city.x - 6, city.y - 1],
          [city.x, city.y - 6],
          [city.x + 6, city.y - 1],
        ],
        ACCENT,
      );
      pixelRect(g, city.x - 4, city.y - 1, 8, 6, PAPER);
      pixelRect(g, city.x - 1, city.y + 1, 2, 4, FIELD_DEEP);

      const tagW = textWidth(city.name.length, 14) + 10;
      bevelRect(g, city.x + 15, city.y - 10, tagW, 18, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      this.label(city.x + 20, city.y - 9, city.name, 14, INK, 0, 0, true);
    }
  }

  /** Delivering trucks as stamped truck cards sliding along their road. */
  private drawTrucks(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    for (const truck of state.trucks) {
      if (truck.status !== "delivering" || !truck.routeId) continue;
      const routeIndex = ROUTES.findIndex((route) => route.id === truck.routeId);
      const route = ROUTES[routeIndex];
      if (!route) continue;
      const start = CITIES[route.from];
      const end = CITIES[route.to];
      const progress = Math.min(100, truck.progress) / 100;
      const x = start.x + (end.x - start.x) * progress;
      const y = start.y + (end.y - start.y) * progress;

      stampSprite(g, ICONS.truck, { "#": FIELD_DEEP }, x, y - 2, 2);
      hardShadow(g, x - 9, y + 9, 18, 14, 2, INK);
      bevelRect(g, x - 9, y + 9, 18, 14, {
        fill: PAPER,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 1,
      });
      this.label(x, y + 10, `T${truck.id}`, 12, INK, 0.5, 0, true);
    }
  }

  /** Fleet roster: raised silver window with one well per idle truck. */
  private drawDepot(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const trucks = state.trucks;
    const rows = Math.min(DEPOT_MAX_ROWS, Math.max(1, Math.ceil(trucks.length / DEPOT.cols)));
    const x = DEPOT.x - 12;
    const y = DEPOT.y - 18;
    const w = DEPOT.cols * DEPOT.dx + 16;
    const h = rows * DEPOT.dy + 10;

    hardShadow(g, x, y, w, h, 3, INK);
    bevelRect(g, x, y, w, h, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 14, TITLE);
    stampSprite(g, ICONS.truck, { "#": ACCENT }, x + 10, y + 9, 1);
    this.label(x + 20, y + 2, "DEPOT - klik truk untuk upgrade", 12, TEXT, 0, 0, true);

    const visibleSlots = Math.min(trucks.length, rows * DEPOT.cols);
    for (let index = 0; index < visibleSlots; index += 1) {
      const truck = trucks[index];
      if (!truck || truck.status !== "idle") continue;
      const slot = truckSlot(index);
      wellRect(g, slot.x, slot.y, 30, 26, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      pixelRect(g, slot.x + 1, slot.y + 1, 28, 2, SURFACE_DEEP);
      this.label(slot.x + 15, slot.y - 1, `T${truck.id}`, 12, INK, 0.5, 0, true);
      this.label(slot.x + 15, slot.y + 11, `Lv${truck.level}`, 12, FIELD_DEEP, 0.5, 0, true);
    }
    if (trucks.length > visibleSlots) {
      const more = `+${trucks.length - visibleSlots} truk lainnya`;
      const tagW = textWidth(more.length, 12) + 12;
      wellRect(g, DEPOT.x + 4, y + h + 4, tagW, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(DEPOT.x + 10, y + h + 5, more, 12, FIELD_DEEP, 0, 0, true);
    }
  }

  /** Manifest ledger: the level numbers plus the map key, in a raised panel. */
  private drawLedger(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const x = 24;
    const y = 100;
    const w = 252;
    const h = 142;
    this.panel(g, x, y, w, h, "DISPATCH LEDGER");
    const level = this.session.level;

    this.valueWell(g, x + 8, y + 26, 116, `LEVEL ${levelLabel(this.session.levelIndex)}`, INK);
    this.valueWell(g, x + 132, y + 26, 112, `DAY ${state.day}/${level.dayLimit}`, INK);
    this.valueWell(g, x + 8, y + 48, 116, `CASH ${formatMoney(state.money)}`, INK);
    this.valueWell(g, x + 132, y + 48, 112, `FLEET ${state.trucks.length}`, INK);
    this.valueWell(g, x + 8, y + 70, 116, `BEST ${formatMoney(this.session.bestMoney)}`, MUTED);
    this.valueWell(
      g,
      x + 132,
      y + 70,
      112,
      `DAYS ${Math.max(0, level.dayLimit - state.day)}`,
      INK,
    );

    const legend: ReadonlyArray<readonly [number, string, number]> = [
      [REWARD, "AKTIF", 0],
      [PROP, "KOSONG", 1],
      [DANGER, "TERKUNCI", 2],
      [ACCENT, "MIN LV", 3],
    ];
    for (const [color, text, index] of legend) {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const lx = x + 10 + col * 120;
      const ly = y + 96 + row * 18;
      pixelRect(g, lx, ly + 3, 6, 6, color);
      this.label(lx + 10, ly, text, 12, INK);
    }
  }

  /** Message strip: navy office header with the live dispatch line. */
  private drawMessage(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    pixelRect(g, 0, 0, VIEW_W, 36, TITLE);
    pixelRect(g, 0, 34, VIEW_W, 2, TITLE_DEEP);
    stampSprite(g, ICONS.truck, { "#": ACCENT }, 20, 18, 2);
    this.label(38, 10, "FREIGHT DISPATCH", 12, ACCENT, 0, 0, true);
    pixelRect(g, 158, 8, 2, 20, TITLE_DEEP);
    this.label(168, 10, ellipsize(state.message, 105), 12, TEXT);
  }

  /** Cash meter: target plate plus a segmented haul bar, in sunken wells. */
  private drawProgress(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    const level = this.session.level;
    const frac = clamp(state.money / Math.max(1, level.targetMoney), 0, 1);
    const reached = frac >= 1;

    wellRect(g, 10, 44, 236, 16, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(16, 45, `TARGET ${formatMoney(level.targetMoney)}`, 12, INK, 0, 0, true);

    wellRect(g, 252, 44, 698, 16, FIELD_DEEP, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
    const seg = 8;
    const gap = 2;
    const barW = 656;
    const count = Math.max(1, Math.floor((barW + gap) / (seg + gap)));
    const filled = Math.round(frac * count);
    for (let i = 0; i < count; i += 1) {
      pixelRect(
        g,
        254 + i * (seg + gap),
        47,
        seg,
        10,
        i < filled ? (reached ? REWARD : ACCENT) : MIX.deepGray,
      );
    }
    this.label(946, 45, `${Math.round(frac * 100)}%`, 12, TEXT, 1, 0, true);
  }

  /** Action bar: beveled chrome buttons matching the real key bindings. */
  private drawButtons(g: Phaser.GameObjects.Graphics, state: TruckEmpireState): void {
    for (const button of this.buttonLayout()) {
      const { spec, x, y, w, h } = button;
      hardShadow(g, x, y, w, h, 2, INK);
      bevelRect(g, x, y, w, h, {
        fill: spec.primary ? TITLE : CHROME,
        light: spec.primary ? ACCENT : CHROME_LIGHT,
        dark: spec.primary ? TITLE_DEEP : CHROME_DARK,
        thickness: 2,
      });
      if (!spec.enabled && !spec.primary) {
        ditherFill(g, x + 2, y + 2, w - 4, h - 4, CHROME, SURFACE_DEEP, DITHER.check25, 2);
      }

      const capW = spec.hint.length > 1 ? 22 : 16;
      const capX = x + w - capW - 8;
      wellRect(g, capX, y + 8, capW, 16, PAPER, {
        light: CHROME_LIGHT,
        dark: SURFACE_DEEP,
        thickness: 1,
      });
      this.label(capX + capW / 2, y + 10, spec.hint, 12, INK, 0.5, 0, true);

      this.label(
        x + 10,
        y + 6,
        spec.title,
        14,
        spec.primary ? TEXT : spec.enabled ? INK : MUTED,
        0,
        0,
        true,
      );
      this.label(
        x + 10,
        y + 24,
        spec.detail,
        12,
        spec.primary ? ACCENT : spec.enabled ? TITLE : MUTED,
      );
      pixelRect(
        g,
        x + w - 16,
        y + 30,
        6,
        6,
        spec.primary ? REWARD : spec.enabled ? VGA.green : SURFACE_DEEP,
      );
    }
    this.label(
      14,
      BUTTON_TOP - 16,
      `Armada ${state.trucks.length} - klik rute untuk menugaskan, klik truk depot untuk upgrade`,
      12,
      TEXT,
    );
  }

  private buttonSpecs(state: TruckEmpireState): ButtonSpec[] {
    const over = this.session.over;
    const buy = truckPrice(this.session.level);
    return [
      {
        id: "buy",
        hint: "B",
        title: "BELI TRUK",
        detail: formatMoney(buy),
        enabled: !over && state.money >= buy,
        primary: false,
        onClick: () => this.act({ type: "buy-truck" }),
      },
      {
        id: "next",
        hint: "SP",
        title: "HARI BERIKUTNYA",
        detail: over ? "Level over" : `Hari ${state.day + 1}`,
        enabled: !over,
        primary: true,
        onClick: () => this.act({ type: "next-day" }),
      },
    ];
  }

  private buttonLayout(): LaidOutButton[] {
    const specs = this.buttonSpecs(this.session.state);
    const margin = 14;
    const gap = 8;
    const width = (VIEW_W - margin * 2 - gap * (specs.length - 1)) / specs.length;
    return specs.map((spec, index) => ({
      spec,
      x: margin + index * (width + gap),
      y: BUTTON_TOP,
      w: width,
      h: BUTTON_HEIGHT,
    }));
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
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    pixelRect(g, x + 2, y + 2, w - 4, 18, TITLE);
    pixelRect(g, x + 2, y + 20, w - 4, 1, TITLE_DEEP);
    this.label(x + 8, y + 3, title, 12, TEXT, 0, 0, true);
  }

  private valueWell(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    value: string,
    color: number,
  ): void {
    wellRect(g, x, y, w, 18, PAPER, {
      light: CHROME_LIGHT,
      dark: SURFACE_DEEP,
      thickness: 1,
    });
    this.label(x + 6, y + 2, value, 12, color, 0, 0, true);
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
}
