/*
 * Phaser view for Lane Rush. Rules, traffic and race state live in
 * logic.ts/session.ts; this file draws the scrolling road, traffic, player
 * cars and per-track HUD, and turns keyboard, pointer and touch-pad input
 * into session input.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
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

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;

const BACKGROUND = 0x0d1322;
const ROAD = 0x1f2937;
const ROAD_EDGE = 0xcbd5e1;
const DASH = 0x94a3b8;
const POST = 0x334155;
const POST_LIGHT = 0xf59e0b;
const CENTER = 0xf59e0b;
const GLASS = 0x0b1020;
const HEADLIGHT = 0xfef3c7;
const TAILLIGHT = 0xef4444;
const HINT = 0xfacc15;
const PANEL = 0x0b0f1a;
const HP_BG = 0x1e293b;
const HP_GOOD = 0x34d399;
const HP_MID = 0xfbbf24;
const HP_LOW = 0xef4444;
const MUTED = "#94a3b8";
const INK = "#e5e7eb";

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

function hexToNumber(hex: string, fallback: number): number {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return Number.isFinite(value) ? value : fallback;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.tracks = [this.createTrackView(), this.createTrackView()];
    this.countText = this.add
      .text(0, 0, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "92px",
        color: "#f5f7fa",
        stroke: "#0b0d10",
        strokeThickness: 8,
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

  goLevel(delta: number): void {
    if (!this.session.canNavigate(this.session.levelIndex + delta)) return;
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.goTo(this.session.levelIndex + delta);
    this.lastResult = null;
    this.updateHud();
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
    const textStyle = { fontFamily: "monospace", fontSize: "11px", color: MUTED };
    const name = this.add.text(12, 8, "", {
      fontFamily: "monospace",
      fontStyle: "bold",
      fontSize: "12px",
      color: INK,
    });
    const ride = this.add.text(12, 26, "", textStyle);
    const dist = this.add
      .text(TRACK_W - 12, 8, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "13px",
        color: INK,
      })
      .setOrigin(1, 0);
    const spd = this.add.text(TRACK_W - 12, 26, "", textStyle).setOrigin(1, 0);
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
        view.fx.fillStyle(TAILLIGHT, fx.flash * 0.28);
        view.fx.fillRect(0, 0, TRACK_W, BOARD_H);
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
          .setColor("#f5f7fa");
      } else if (run.phase === "race" && run.goT > 0) {
        count
          .setText("GO!")
          .setVisible(true)
          .setAlpha(Math.min(1, run.goT / 0.4))
          .setColor("#4ade80");
      } else {
        count.setVisible(false);
      }
    }
  }

  private drawRoad(view: TrackView, racer: Racer, level: LaneRushLevel): void {
    const g = view.road;
    g.clear();
    g.fillStyle(BACKGROUND, 1);
    g.fillRect(0, 0, TRACK_W, BOARD_H);
    g.fillStyle(ROAD, 1);
    g.fillRect(ROAD_X, 0, 360, BOARD_H);
    g.fillStyle(ROAD_EDGE, 0.5);
    g.fillRect(ROAD_X + 4, 0, 3, BOARD_H);
    g.fillRect(ROAD_X + 353, 0, 3, BOARD_H);
    if (level.twoWay) {
      g.fillStyle(CENTER, 0.55);
      g.fillRect(236, 0, 3, BOARD_H);
      g.fillRect(242, 0, 3, BOARD_H);
    }

    const scroll = racer.d * PX_PER_M;
    const dashOffset = ((scroll % 80) + 80) % 80;
    g.fillStyle(DASH, 0.3);
    for (const x of level.twoWay ? [150, 330] : [150, 240, 330]) {
      for (let y = -80 + dashOffset; y < BOARD_H; y += 80) g.fillRect(x - 2, y, 4, 34);
    }

    const postOffset = ((scroll % 160) + 160) % 160;
    for (let y = -160 + postOffset; y < BOARD_H; y += 160) {
      for (const x of [30, 444]) {
        g.fillStyle(POST, 1);
        g.fillRect(x, y, 6, 16);
        g.fillStyle(POST_LIGHT, 0.8);
        g.fillRect(x, y, 6, 5);
      }
    }

    const finishY = BASE_CY - (level.dist - racer.d) * PX_PER_M;
    if (finishY > -30 && finishY < BOARD_H + 30) {
      for (let row = 0; row < 2; row += 1) {
        for (let column = 0; column < 18; column += 1) {
          g.fillStyle((column + row) % 2 ? 0x111827 : 0xe5e7eb, 1);
          g.fillRect(ROAD_X + column * 20, finishY + row * 10 - 10, 20, 10);
        }
      }
    }

    // Weather tint (visual only; the legacy rules never change physics).
    if (level.weather === "fog") {
      g.fillStyle(0xcbd5e1, 0.09);
      g.fillRect(0, 0, TRACK_W, BOARD_H);
    } else if (level.weather === "night") {
      g.fillStyle(0x020617, 0.22);
      g.fillRect(0, 0, TRACK_W, BOARD_H);
    } else if (level.weather === "rain") {
      g.lineStyle(1, 0x93c5fd, 0.16);
      const rainOffset = ((scroll * 2) % 46 + 46) % 46;
      for (let y = -46 + rainOffset; y < BOARD_H; y += 46) {
        for (let x = 70 + ((y * 7) % 40); x < 420; x += 84) g.lineBetween(x, y, x - 6, y + 14);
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
    const type = TRAFFIC[car.t] ?? TRAFFIC[0];
    const color = hexToNumber(car.col, 0x94a3b8);
    const w = type.w;
    const hgt = type.h;
    g.save();
    g.translateCanvas(x, y);
    g.rotateCanvas(rotation);
    g.fillStyle(0x000000, 0.3 * alpha);
    g.fillEllipse(1, 4, w + 6, hgt * 0.9);
    g.fillStyle(color, alpha);
    g.fillRoundedRect(-w / 2, -hgt / 2, w, hgt, 9);
    g.lineStyle(1.5, 0x0b1020, 0.7 * alpha);
    g.strokeRoundedRect(-w / 2, -hgt / 2, w, hgt, 9);

    if (type.id === "truck") {
      g.fillStyle(0xcbd5e1, alpha);
      g.fillRoundedRect(-w / 2 + 2, -hgt / 2 + 24, w - 4, hgt - 28, 6);
      g.fillStyle(GLASS, 0.6 * alpha);
      g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 8, w - 10, 10, 3);
    } else if (type.id === "bus") {
      for (let row = 0; row < 5; row += 1) {
        g.fillStyle(GLASS, 0.5 * alpha);
        g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 12 + row * 22, w - 10, 12, 3);
      }
    } else if (type.id === "pickup") {
      g.fillStyle(GLASS, 0.6 * alpha);
      g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 10, w - 10, 11, 3);
      g.fillStyle(GLASS, 0.28 * alpha);
      g.fillRoundedRect(-w / 2 + 4, -hgt / 2 + 30, w - 8, hgt - 38, 4);
    } else if (type.id === "van") {
      g.fillStyle(GLASS, 0.6 * alpha);
      g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 9, w - 10, 12, 3);
      g.fillStyle(0xffffff, 0.14 * alpha);
      g.fillRoundedRect(-w / 2 + 6, -hgt / 2 + 28, w - 12, hgt - 40, 4);
    } else {
      g.fillStyle(GLASS, 0.6 * alpha);
      g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 10, w - 10, 12, 3);
      g.fillStyle(GLASS, 0.45 * alpha);
      g.fillRoundedRect(-w / 2 + 5, hgt / 2 - 19, w - 10, 9, 3);
    }

    if (type.id === "taxi") {
      g.fillStyle(0x111827, alpha);
      g.fillRect(-7, -4, 14, 9);
      g.fillStyle(0xfde68a, alpha);
      g.fillRect(-5, -2, 10, 5);
    }
    if (type.id === "police") {
      g.fillStyle(0x111827, 0.8 * alpha);
      g.fillRect(-10, -hgt / 2 + 24, 20, 7);
      g.fillStyle(TAILLIGHT, alpha);
      g.fillRect(-8, -hgt / 2 + 25.5, 7, 4);
      g.fillStyle(0x3b82f6, alpha);
      g.fillRect(1, -hgt / 2 + 25.5, 7, 4);
    }

    g.fillStyle(HEADLIGHT, alpha);
    g.fillRect(-w / 2 + 3, -hgt / 2 + 2, 8, 4);
    g.fillRect(w / 2 - 11, -hgt / 2 + 2, 8, 4);
    g.fillStyle(TAILLIGHT, alpha);
    g.fillRect(-w / 2 + 3, hgt / 2 - 6, 8, 4);
    g.fillRect(w / 2 - 11, hgt / 2 - 6, 8, 4);
    g.restore();
  }

  private drawPlayer(
    view: TrackView,
    racer: Racer,
    mine: boolean,
    time: number,
  ): void {
    const g = view.player;
    g.clear();
    const ride = rideById(racer.vehicle);
    const color = hexToNumber(ride.col, 0x6366f1);
    let alpha = 1;
    if (racer.wreck) alpha = 0.92;
    else if (racer.inv > 0) alpha = Math.floor(time / 90) % 2 ? 0.45 : 0.9;
    const w = ride.w;
    const hgt = ride.h;

    g.save();
    g.translateCanvas(racer.x, racer.py);
    g.rotateCanvas(Phaser.Math.DegToRad(racer.ang));
    if (mine) {
      g.fillStyle(0x6366f1, 0.18);
      g.fillEllipse(0, 4, w + 20, hgt + 16);
    }
    g.fillStyle(0x111827, 0.85 * alpha);
    g.fillRoundedRect(-w / 2 - 3, hgt / 2 - 10, w + 6, 6, 3);
    g.fillStyle(color, alpha);
    g.fillRoundedRect(-w / 2, -hgt / 2, w, hgt, 9);
    g.lineStyle(mine ? 1.5 : 1, 0x0b1020, 0.8 * alpha);
    g.strokeRoundedRect(-w / 2, -hgt / 2, w, hgt, 9);
    g.fillStyle(0xffffff, 0.8 * alpha);
    g.fillRect(-7, -hgt / 2 + 6, 5, hgt - 12);
    g.fillRect(2, -hgt / 2 + 6, 5, hgt - 12);
    g.fillStyle(GLASS, 0.65 * alpha);
    g.fillRoundedRect(-w / 2 + 5, -hgt / 2 + 9, w - 10, 12, 3);
    g.fillStyle(GLASS, 0.5 * alpha);
    g.fillRoundedRect(-w / 2 + 5, hgt / 2 - 18, w - 10, 9, 3);
    g.fillStyle(HEADLIGHT, alpha);
    g.fillRect(-w / 2 + 3, -hgt / 2 + 2, 8, 4);
    g.fillRect(w / 2 - 11, -hgt / 2 + 2, 8, 4);
    g.fillStyle(TAILLIGHT, alpha);
    g.fillRect(-w / 2 + 3, hgt / 2 - 6, 8, 4);
    g.fillRect(w / 2 - 11, hgt / 2 - 6, 8, 4);
    if (racer.wreck) {
      g.fillStyle(0xef4444, 0.35);
      g.fillCircle(0, 0, Math.max(w, hgt) * 0.45);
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
      g.fillStyle(HINT, 0.12);
      g.fillRect(x - LANE_W / 2 + 8, y - 22, LANE_W - 16, 44);
      g.lineStyle(1.5, HINT, 0.65);
      g.strokeRect(x - LANE_W / 2 + 8, y - 22, LANE_W - 16, 44);
      if (previous) {
        g.lineStyle(2, HINT, 0.45);
        g.lineBetween(previous.x, previous.y, x, y);
      }
      previous = { x, y };
    }
  }

  private drawTrackUi(view: TrackView, racer: Racer, index: number): void {
    const g = view.ui;
    g.clear();
    g.fillStyle(PANEL, 0.85);
    g.fillRect(0, 0, TRACK_W, 46);
    g.fillStyle(HP_BG, 1);
    g.fillRoundedRect(170, 14, 120, 8, 4);
    const fraction = clamp(racer.hp / Math.max(1, racer.maxHp), 0, 1);
    if (fraction > 0) {
      g.fillStyle(fraction > 0.5 ? HP_GOOD : fraction > 0.25 ? HP_MID : HP_LOW, 1);
      g.fillRoundedRect(170, 14, Math.max(2, 120 * fraction), 8, 4);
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
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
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
