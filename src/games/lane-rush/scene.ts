/*
 * Phaser view for Lane Rush. Rules, traffic and race state live in
 * logic.ts/session.ts; this file draws the scrolling road, traffic, player
 * cars and per-track HUD with the shared pixel kit, and turns keyboard,
 * pointer and touch-pad input into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import {
  MIX,
  VGA,
  cartridge,
  ditherEllipse,
  fillPolygon,
  hex,
  pixelEllipse,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BASE_CY,
  BOARD_H,
  LANES,
  LANE_W,
  PX_PER_M,
  RIDES,
  ROAD_X,
  TRACK_W,
  TRAFFIC,
  type Car,
  type LaneRushLevel,
  type Racer,
  clamp,
  formatTenths,
  laneX,
  rideById,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  type CheatAction,
  type CheatKey,
  type LaneRushResult,
  LaneRushSession,
} from "./session";

const C = cartridge("lane-rush");

/* ------------------------------- VGA roles ------------------------------- */

/** Road surface and the deep step used for shadows. */
const ROAD = C.surface;
const ROAD_DEEP = C.surfaceDeep;
const EDGE = VGA.silver;
const DASH = VGA.gray;
const POST = VGA.gray;
const POST_TOP = C.accent;
const GLASS = VGA.navy;
const HEADLIGHT = VGA.yellow;
const TAILLIGHT = C.danger;
const HINT = C.accent;
const PANEL = VGA.black;
const HP_BG = MIX.deepGray;
const HP_GOOD = C.reward;
const HP_MID = VGA.yellow;
const HP_LOW = C.danger;
const MUTED = hex(VGA.gray);
const INK = hex(C.text);

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;

/** Whole-board polygon for the alpha tints (weather, hit flash, hint). */
const BOARD_POLY: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [TRACK_W, 0],
  [TRACK_W, BOARD_H],
  [0, BOARD_H],
];

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface TrackView {
  container: Phaser.GameObjects.Container;
  road: Phaser.GameObjects.Graphics;
  hint: Phaser.GameObjects.Graphics;
  cars: Phaser.GameObjects.Graphics;
  player: Phaser.GameObjects.Graphics;
  fx: Phaser.GameObjects.Graphics;
  ui: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  ride: Phaser.GameObjects.Text;
  dist: Phaser.GameObjects.Text;
  spd: Phaser.GameObjects.Text;
}

export interface LaneRushSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/* -------------------------------- sprites -------------------------------- */

/** Darker VGA partner for a body colour, used as the roof shade. */
const SHADES: Readonly<Record<number, number>> = {
  [VGA.red]: VGA.maroon,
  [VGA.maroon]: MIX.deepMaroon,
  [VGA.green]: MIX.deepGreen,
  [VGA.lime]: VGA.green,
  [VGA.purple]: MIX.deepPurple,
  [VGA.magenta]: VGA.purple,
  [VGA.yellow]: VGA.olive,
  [VGA.olive]: MIX.deepOlive,
  [VGA.cyan]: VGA.teal,
  [VGA.teal]: MIX.deepTeal,
  [VGA.blue]: VGA.navy,
  [VGA.navy]: MIX.deepNavy,
  [VGA.gray]: MIX.inkMuted,
  [VGA.silver]: VGA.gray,
  [VGA.white]: VGA.silver,
  [MIX.brown]: MIX.deepOlive,
  [MIX.brownLight]: MIX.brown,
  [MIX.silverLight]: VGA.silver,
  [MIX.inkMuted]: MIX.deepGray,
  [MIX.deepGray]: VGA.black,
  [MIX.night]: VGA.black,
};

function shadeOf(color: number): number {
  return SHADES[color] ?? MIX.inkMuted;
}

/**
 * Top-down vehicle sprite, nine columns wide: bumper, lights, cabin glass and
 * wheels. Cargo rows stretch the body for trucks and buses; a 5x stamp keeps
 * a car about one lane wide.
 */
function rigRows(cargo: readonly string[] = []): readonly string[] {
  return [
    "...KKK...",
    "..KHwHK..",
    ".KKwwwKK.",
    "KKwwwwwKK",
    "KKwwwwwKK",
    ".KwwwwwK.",
    ".KGGGGGK.",
    ".KBBBBBK.",
    ".KBBBBBK.",
    ".KGGGGGK.",
    ...cargo,
    ".KGGGGGK.",
    "KKwwwwwKK",
    "KKwwwwwKK",
    ".KRwRwRK.",
    "..KKKKK..",
  ];
}

const CAR_ROWS = rigRows();
const TRUCK_ROWS = rigRows(Array.from({ length: 6 }, () => ".KBBBBBK."));
const BUS_ROWS = rigRows(
  Array.from({ length: 10 }, (_, i) => (i % 3 === 2 ? ".KBBBBBK." : ".KGGGGGK.")),
);
const SPRITE_SCALE = 5;

function trafficRows(id: string): readonly string[] {
  if (id === "truck") return TRUCK_ROWS;
  if (id === "bus") return BUS_ROWS;
  return CAR_ROWS;
}

function carPalette(color: number): Record<string, number> {
  return {
    K: VGA.black,
    w: color,
    B: shadeOf(color),
    G: GLASS,
    H: HEADLIGHT,
    R: TAILLIGHT,
  };
}

export class LaneRushScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: LaneRushSceneHooks;
  private readonly session: LaneRushSession;

  private world: Phaser.GameObjects.Container | null = null;
  private tracks: TrackView[] = [];
  private countText: Phaser.GameObjects.Text | null = null;
  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private boardWidth = TRACK_W;
  private padVisible = false;

  private readonly keys = new Set<string>();
  private readonly padRepeat: Record<"left" | "right", number> = { left: 0, right: 0 };
  private hudAccumulator = 0;

  private lastResult: LaneRushResult | null = null;
  private resultPending: LaneRushResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: LaneRushSceneHooks) {
    super("lane-rush");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new LaneRushSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(C.field);
    this.world = this.add.container(0, 0);
    this.tracks = [this.createTrackView(), this.createTrackView()];
    this.countText = this.add
      .text(0, 0, "", {
        ...pixelTextStyle(40, hex(VGA.white), { family: "display", bold: true }),
        stroke: hex(VGA.black),
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.world.add(this.countText);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.cancelResult();
    });
  }

  update(time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.pollPad();
      this.session.setThrottle(this.readThrottle());
      this.session.advance(Math.min(100, delta));
    }
    this.render(time);
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.lastResult = null;
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.lastResult = null;
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.lastResult = null;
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
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.lastResult = null;
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress, best times or unlocks are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.toggleHint();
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
    this.shell.hideDialog("garage");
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

  openGarage(): void {
    this.shell.hideDialog("result");
    const session = this.session;
    const level = session.level;
    const best = session.bestForLevel();
    const body = h("div", {});

    body.append(h("p", { text: `${session.levelLabel()} · ${level.name}` }));
    body.append(
      h("p", {
        text: `${level.dist}m · target ${level.targetTime.toFixed(1)}s · ${
          level.twoWay ? "2-way traffic" : "one-way traffic"
        } · ${level.weather} · ${level.obstacle}`,
      }),
    );
    body.append(h("p", { text: best === null ? "Best: –" : `Best: ${formatTenths(best)}s` }));
    if (session.bestOverall !== null) {
      body.append(h("p", { text: `Best overall (solo): ${formatTenths(session.bestOverall)}s` }));
    }

    const nav = h("div", { class: "shell-garage-row" });
    const prev = h("button", { class: "shell-button", type: "button" }, "◀ Prev level");
    prev.disabled = !session.canNavigate(session.levelIndex - 1);
    prev.addEventListener("click", () => {
      if (session.selectLevel(session.levelIndex - 1)) this.openGarage();
    });
    const next = h("button", { class: "shell-button", type: "button" }, "Next level ▶");
    next.disabled = !session.canNavigate(session.levelIndex + 1);
    next.addEventListener("click", () => {
      if (session.selectLevel(session.levelIndex + 1)) this.openGarage();
    });
    nav.append(prev, next);
    body.append(nav);

    body.append(h("h3", { text: "Mode" }));
    const modes = h("div", { class: "shell-garage-row" });
    for (const [label, duel] of [
      ["Solo", false],
      ["vs Bot", true],
    ] as const) {
      const button = h(
        "button",
        { class: `shell-button${session.duel === duel ? " primary" : ""}`, type: "button" },
        label,
      );
      button.addEventListener("click", () => {
        session.setDuel(duel);
        this.openGarage();
      });
      modes.append(button);
    }
    body.append(modes);

    body.append(h("h3", { text: "Vehicle" }));
    const rides = h("div", { class: "shell-garage-rides" });
    for (const ride of RIDES) {
      const button = h(
        "button",
        {
          class: `shell-button${session.vehicle === ride.id ? " primary" : ""}`,
          type: "button",
        },
        `${ride.name} · HP ${ride.hp} · top ${Math.round(ride.top * 100)}% · handling ${ride.handle}ms`,
      );
      button.addEventListener("click", () => {
        session.setVehicle(ride.id);
        this.openGarage();
      });
      rides.append(button);
    }
    body.append(rides);

    this.shell.showDialog("garage", {
      title: "Garage",
      wide: true,
      body,
      actions: [{ label: "Start race", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("garage");
    this.shell.hideDialog("result");
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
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
    if (event.code === "KeyL") {
      event.preventDefault();
      this.openGarage();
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
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.actStart();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    const driving = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "KeyW", "KeyA", "KeyS", "KeyD"];
    if (!driving.includes(event.code)) return;
    if (event.code.startsWith("Arrow")) event.preventDefault();
    this.keys.add(event.code);
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.session.steer(-1);
    else if (event.code === "ArrowRight" || event.code === "KeyD") this.session.steer(1);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private readThrottle(): number {
    const up =
      this.keys.has("KeyW") || this.keys.has("ArrowUp") || this.shell.isControlDown(0, "up");
    const down =
      this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.shell.isControlDown(0, "down");
    if (up === down) return 0;
    return up ? 1 : -1;
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const control of ["hint", "garage"]) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    if (this.shell.consumePress(0, "garage")) this.openGarage();

    const now = this.time.now;
    for (const dir of ["left", "right"] as const) {
      if (this.shell.isControlDown(0, dir)) {
        if (now >= this.padRepeat[dir]) {
          this.padRepeat[dir] = now + 240;
          this.session.steer(dir === "left" ? -1 : 1);
        }
      } else {
        this.padRepeat[dir] = 0;
      }
    }
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
      if (this.lastResult?.won) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.session.run.phase !== "done") return;
    if (this.lastResult?.won) this.nextLevel();
    else this.restartLevel();
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const { originX, originY, scale } = this.metrics;
    const x = (pointer.x - originX) / scale;
    const y = (pointer.y - originY) / scale;
    const trackCount = this.session.duel ? 2 : 1;
    if (x < 0 || x > trackCount * TRACK_W || y < 0 || y > BOARD_H) return;
    const track = Math.floor(x / TRACK_W);
    if (this.session.duel && track !== (this.session.run.sides[0] ?? 0)) return;
    const localX = x - track * TRACK_W;
    const lane = clamp(Math.floor((localX - ROAD_X) / LANE_W), 0, LANES - 1);
    this.session.run.setLane(0, lane);
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const boardWidth = this.session.duel ? TRACK_W * 2 : TRACK_W;
    this.boardWidth = boardWidth;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(150, height * 0.24) : 0;
    const availableW = Math.max(160, width - marginX * 2);
    const availableH = Math.max(200, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / boardWidth, availableH / BOARD_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - boardWidth * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - BOARD_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY).setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private createTrackView(): TrackView {
    const container = this.add.container(0, 0);
    const road = this.add.graphics();
    const hint = this.add.graphics();
    const cars = this.add.graphics();
    const player = this.add.graphics();
    const fx = this.add.graphics();
    const ui = this.add.graphics();
    const name = this.add.text(12, 8, "", { ...pixelTextStyle(12, INK, { bold: true }) });
    const ride = this.add.text(12, 26, "", pixelTextStyle(12, MUTED));
    const dist = this.add
      .text(TRACK_W - 12, 8, "", { ...pixelTextStyle(14, INK, { bold: true }) })
      .setOrigin(1, 0);
    const spd = this.add.text(TRACK_W - 12, 26, "", pixelTextStyle(12, MUTED)).setOrigin(1, 0);
    container.add([road, hint, cars, player, fx, ui, name, ride, dist, spd]);
    this.world?.add(container);
    return { container, road, hint, cars, player, fx, ui, name, ride, dist, spd };
  }

  private render(time: number): void {
    const session = this.session;
    const run = session.run;
    const duel = session.duel;
    const desiredWidth = duel ? TRACK_W * 2 : TRACK_W;
    if (desiredWidth !== this.boardWidth) this.layout();

    for (let index = 0; index < this.tracks.length; index += 1) {
      const view = this.tracks[index];
      if (!view) continue;
      const racer = run.racers[index];
      view.container.setVisible(racer !== undefined);
      if (!racer) continue;
      const fx = run.fx[index] ?? { shake: 0, flash: 0 };
      const shakeX = fx.shake > 0 ? Math.sin(time * 0.13) * fx.shake : 0;
      const shakeY = fx.shake > 0 ? Math.cos(time * 0.17) * fx.shake : 0;
      view.container.setPosition((run.sides[index] ?? 0) * TRACK_W + shakeX, shakeY);
      this.drawRoad(view, racer, session.level);
      this.drawCars(view, racer);
      this.drawPlayer(view, racer, index === 0, time);
      this.drawHint(view, racer, index === 0 && session.hintOn);
      this.drawTrackUi(view, racer, index);
      view.fx.clear();
      if (fx.flash > 0) {
        fillPolygon(view.fx, BOARD_POLY, VGA.red, fx.flash * 0.28);
      }
    }

    const count = this.countText;
    if (count) {
      count.setPosition(this.boardWidth / 2, BOARD_H * 0.42);
      if (run.phase === "countdown") {
        count
          .setText(String(Math.max(1, Math.ceil(run.cd))))
          .setVisible(true)
          .setAlpha(1)
          .setColor(hex(VGA.white));
      } else if (run.phase === "race" && run.goT > 0) {
        count
          .setText("GO!")
          .setVisible(true)
          .setAlpha(Math.min(1, run.goT / 0.4))
          .setColor(hex(VGA.lime));
      } else {
        count.setVisible(false);
      }
    }
  }

  private drawRoad(view: TrackView, racer: Racer, level: LaneRushLevel): void {
    const g = view.road;
    g.clear();
    pixelRect(g, 0, 0, TRACK_W, BOARD_H, C.field);
    pixelRect(g, ROAD_X, 0, 360, BOARD_H, ROAD);
    pixelRect(g, ROAD_X + 4, 0, 3, BOARD_H, EDGE);
    pixelRect(g, ROAD_X + 353, 0, 3, BOARD_H, EDGE);
    if (level.twoWay) {
      pixelRect(g, 236, 0, 3, BOARD_H, VGA.olive);
      pixelRect(g, 242, 0, 3, BOARD_H, VGA.olive);
    }

    const scroll = racer.d * PX_PER_M;
    const dashOffset = ((scroll % 80) + 80) % 80;
    for (const x of level.twoWay ? [150, 330] : [150, 240, 330]) {
      for (let y = -80 + dashOffset; y < BOARD_H; y += 80) pixelRect(g, x - 2, y, 4, 34, DASH);
    }

    const postOffset = ((scroll % 160) + 160) % 160;
    for (let y = -160 + postOffset; y < BOARD_H; y += 160) {
      for (const x of [30, 444]) {
        pixelRect(g, x, y, 6, 16, POST);
        pixelRect(g, x, y, 6, 5, POST_TOP);
      }
    }

    const finishY = BASE_CY - (level.dist - racer.d) * PX_PER_M;
    if (finishY > -30 && finishY < BOARD_H + 30) {
      for (let row = 0; row < 2; row += 1) {
        for (let column = 0; column < 18; column += 1) {
          pixelRect(
            g,
            ROAD_X + column * 20,
            finishY + row * 10 - 10,
            20,
            10,
            (column + row) % 2 ? VGA.black : VGA.white,
          );
        }
      }
    }

    // Weather tint (visual only; the legacy rules never change physics).
    if (level.weather === "fog") {
      fillPolygon(g, BOARD_POLY, VGA.silver, 0.09);
    } else if (level.weather === "night") {
      fillPolygon(g, BOARD_POLY, MIX.deepNavy, 0.22);
    } else if (level.weather === "rain") {
      const rainOffset = ((scroll * 2) % 46 + 46) % 46;
      for (let y = -46 + rainOffset; y < BOARD_H; y += 46) {
        for (let x = 70 + ((y * 7) % 40); x < 420; x += 84) {
          fillPolygon(
            g,
            [
              [x, y],
              [x + 1, y],
              [x - 5, y + 14],
              [x - 6, y + 14],
            ],
            MIX.silverLight,
            0.16,
          );
        }
      }
    }
  }

  private drawCars(view: TrackView, racer: Racer): void {
    const g = view.cars;
    g.clear();
    for (const car of racer.cars) {
      const cy = BASE_CY - (car.d - racer.d) * PX_PER_M;
      if (cy < -160 || cy > BOARD_H + 160) continue;
      const cx = laneX(car.lane) + car.hx;
      let rotation = car.dir < 0 ? Math.PI : 0;
      let alpha = 1;
      if (car.hit) {
        rotation += Phaser.Math.DegToRad(clamp(car.hit.vr * car.hit.t * 0.4, -200, 200));
        alpha = Math.max(0, 1 - Math.max(0, car.hit.t - 0.5) / 0.6);
      }
      this.drawTraffic(g, car, cx, cy, rotation, alpha);
    }
  }

  private drawTraffic(
    g: Phaser.GameObjects.Graphics,
    car: Car,
    x: number,
    y: number,
    rotation: number,
    alpha: number,
  ): void {
    if (alpha <= 0.2) return;
    const type = TRAFFIC[car.t] ?? TRAFFIC[0];
    const color = snapToPalette(car.col);
    const body = alpha < 0.6 ? shadeOf(color) : color;
    pixelEllipse(
      g,
      Math.round(x) + 1,
      Math.round(y) + 4,
      (type.w + 6) / 2,
      type.h * 0.45,
      ROAD_DEEP,
    );
    g.save();
    g.translateCanvas(Math.round(x), Math.round(y));
    g.rotateCanvas(rotation);
    stampSprite(g, trafficRows(type.id), carPalette(body), 0, 0, SPRITE_SCALE);

    if (type.id === "taxi") {
      pixelRect(g, -7, -4, 14, 9, VGA.black);
      pixelRect(g, -5, -2, 10, 5, VGA.yellow);
    }
    if (type.id === "police") {
      pixelRect(g, -10, -type.h / 2 + 24, 20, 7, VGA.black);
      pixelRect(g, -8, -type.h / 2 + 25, 7, 4, TAILLIGHT);
      pixelRect(g, 1, -type.h / 2 + 25, 7, 4, VGA.blue);
    }
    g.restore();
  }

  private drawPlayer(view: TrackView, racer: Racer, mine: boolean, time: number): void {
    const g = view.player;
    g.clear();
    const ride = rideById(racer.vehicle);
    const color = snapToPalette(ride.col);
    let alpha = 1;
    if (racer.wreck) alpha = 0.92;
    else if (racer.inv > 0) alpha = Math.floor(time / 90) % 2 ? 0.45 : 0.9;
    const body = alpha < 0.7 ? shadeOf(color) : color;
    const w = ride.w;
    const hgt = ride.h;

    g.save();
    g.translateCanvas(Math.round(racer.x), Math.round(racer.py));
    g.rotateCanvas(Phaser.Math.DegToRad(racer.ang));
    if (mine) {
      ditherEllipse(g, 0, 4, (w + 20) / 2, (hgt + 16) / 2, MIX.deepNavy);
    }
    pixelRect(g, -w / 2 - 3, hgt / 2 - 10, w + 6, 6, VGA.black);
    stampSprite(g, CAR_ROWS, carPalette(body), 0, 0, SPRITE_SCALE);
    if (mine) {
      const stripe = Math.max(8, hgt - 12);
      pixelRect(g, -7, -stripe / 2, 5, stripe, VGA.white);
      pixelRect(g, 2, -stripe / 2, 5, stripe, VGA.white);
    }
    if (racer.wreck) {
      const radius = Math.max(w, hgt) * 0.45;
      ditherEllipse(g, 0, 0, radius, radius, VGA.red, { cellX: 4, cellY: 4 });
    }
    g.restore();
  }

  private drawHint(view: TrackView, racer: Racer, enabled: boolean): void {
    const g = view.hint;
    g.clear();
    if (!enabled) return;
    const rows = this.session.hintRows();
    let previous: { x: number; y: number } | null = null;
    for (const row of rows) {
      const y = BASE_CY - (row.d - racer.d) * PX_PER_M;
      if (y < -40 || y > BOARD_H + 40) continue;
      const x = laneX(row.lane);
      const left = x - LANE_W / 2 + 8;
      const top = y - 22;
      const width = LANE_W - 16;
      const height = 44;
      fillPolygon(
        g,
        [
          [left, top],
          [left + width, top],
          [left + width, top + height],
          [left, top + height],
        ],
        HINT,
        0.12,
      );
      pixelRect(g, left, top, width, 2, HINT);
      pixelRect(g, left, top + height - 2, width, 2, HINT);
      pixelRect(g, left, top, 2, height, HINT);
      pixelRect(g, left + width - 2, top, 2, height, HINT);
      if (previous) pixelLine(g, previous.x, previous.y, x, y, VGA.olive, 2);
      previous = { x, y };
    }
  }

  private drawTrackUi(view: TrackView, racer: Racer, index: number): void {
    const g = view.ui;
    g.clear();
    pixelRect(g, 0, 0, TRACK_W, 46, PANEL);
    pixelRect(g, 0, 44, TRACK_W, 2, MIX.inkMuted);
    wellRect(g, 170, 14, 120, 8, HP_BG, {
      light: VGA.black,
      dark: VGA.gray,
      thickness: 1,
    });
    const fraction = clamp(racer.hp / Math.max(1, racer.maxHp), 0, 1);
    if (fraction > 0) {
      pixelRect(
        g,
        171,
        15,
        Math.max(1, 118 * fraction),
        6,
        fraction > 0.5 ? HP_GOOD : fraction > 0.25 ? HP_MID : HP_LOW,
      );
    }

    const ride = rideById(racer.vehicle);
    view.name.setText(`${index === 0 ? "▸ " : ""}${index === 0 ? "YOU" : "BOT"}`);
    view.ride.setText(ride.name);
    view.dist.setText(`${Math.floor(Math.min(this.session.level.dist, racer.d))} m`);
    view.spd.setText(`${Math.round(racer.v * 3.6)} km/h`);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const player = session.player;
    this.shell.setChip("level", session.hudLevelText());
    this.shell.setChip("status", session.statusText(this.shell.isPaused()));
    this.shell.setChip("time", session.timeText());
    this.shell.setChip("target", formatTenths(session.level.targetTime));
    const best = session.bestForLevel();
    this.shell.setChip("best", best === null ? "–" : formatTenths(best));
    this.shell.setChip(
      "mode",
      `${session.duel ? "vs Bot" : "Solo"}${session.level.twoWay ? " · 2-way" : ""} · ${session.level.weather}`,
    );
    this.shell.setChip("dist", `${Math.floor(Math.min(session.level.dist, player.d))}m`);
    this.shell.setChip(
      "hp",
      `${Math.round((player.hp / Math.max(1, player.maxHp)) * 100)}%`,
    );
    this.shell.setChip("first", session.duel ? (session.run.first === 0 ? "YOU" : "BOT") : "–");
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: LaneRushResult): void {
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

  private showResult(result: LaneRushResult): void {
    const title = result.duel
      ? result.winner === -1
        ? "Draw!"
        : result.won
          ? "You win!"
          : "Bot wins"
      : result.won
        ? "Level Clear!"
        : "Wrecked!";
    const lines: string[] = [
      `${result.duel ? `Level ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`} · ${Math.floor(
        Math.min(result.dist, result.progress * result.dist),
      )}/${result.dist} m · ${formatTenths(result.timeMs / 1000)}s · target ${formatTenths(result.targetTime)}s`,
      `HP ${Math.round((result.hp / Math.max(1, result.maxHp)) * 100)}%${
        result.duel ? ` · bot ${Math.round(result.rivalProgress * 100)}%` : ""
      }`,
    ];
    if (result.cheated) lines.push("Cheat run: best time and campaign progress were not saved.");
    else if (result.best) lines.push("New best time for this level!");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Garage", onClick: () => this.openGarage() });

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        ...lines.map((line) => h("p", { text: line })),
      ),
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
