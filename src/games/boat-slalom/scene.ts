/*
 * Phaser view for Boat Slalom. All rules and match state live in
 * logic.ts/session.ts; this file draws the scrolling river, gates, patrols,
 * logs, ghost and boat, and turns keyboard, pointer and touch-pad input into
 * session input.
 */
import Phaser from "phaser";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  BOAT_Y,
  BUOY_R,
  HALF_W,
  VIEW_H,
  VIEW_W,
  START_X,
  type Course,
  clamp,
  centerAt,
  formatTenths,
  patrolX,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  CHEAT_LIST,
  BoatSlalomSession,
  type CheatKey,
  type MatchResult,
  type PlayerRun,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0b1120;

const WATER = 0x0c3b52;
const LAND = 0x101b14;
const SHORE = 0x24402c;
const PANEL_EDGE = 0x1e293b;
const FLOW = 0xffffff;
const BUOY_RED = 0xef4444;
const BUOY_LIGHT = 0xfee2e2;
const BUOY_WHITE = 0xf8fafc;
const BUOY_DARK = 0x0f172a;
const PATROL_FILL = 0x1e293b;
const PATROL_EDGE = 0x0f172a;
const PATROL_FLAG = 0xef4444;
const PATROL_FLAG_EDGE = 0x7f1d1d;
const PATROL_DOT = 0xfbbf24;
const LOG_FILL = 0x92400e;
const LOG_EDGE = 0x78350f;
const LOG_LINE = 0xfcd34d;
const HULL_FILL = 0xf8fafc;
const HULL_EDGE = 0x1e293b;
const HULL_ACCENT = 0xef4444;
const HULL_BASE = 0x334155;
const GHOST_FILL = 0x7dd3fc;
const GHOST_EDGE = 0x0c4a6e;
const GHOST_ACCENT = 0xe0f2fe;
const WAKE = 0xffffff;

const GATE_INK = "#b6c8d8";
const PROMPT_INK = "#e2e8f0";
const COUNTDOWN_INK = "#f8fafc";

const HUD_INTERVAL_MS = 100;
const RESULT_DELAY_MS = 520;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

export interface BoatSlalomSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class BoatSlalomScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: BoatSlalomSceneHooks;
  private readonly session: BoatSlalomSession;

  private world: Phaser.GameObjects.Container | null = null;
  private bankG: Phaser.GameObjects.Graphics | null = null;
  private courseG: Phaser.GameObjects.Graphics | null = null;
  private wakeG: Phaser.GameObjects.Graphics | null = null;
  private boatContainer: Phaser.GameObjects.Container | null = null;
  private ghostContainer: Phaser.GameObjects.Container | null = null;
  private fxContainer: Phaser.GameObjects.Container | null = null;
  private labelContainer: Phaser.GameObjects.Container | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;
  private countdownText: Phaser.GameObjects.Text | null = null;

  private gateLabels: Phaser.GameObjects.Text[] = [];
  private fxTexts: Phaser.GameObjects.Text[] = [];
  private courseKey = "";

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = { left: false, right: false };
  private pointerDown = false;
  private pointerDir = 0;
  private padVisible = false;
  private hudAccumulator = 0;

  private resultPending: MatchResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: BoatSlalomSceneHooks) {
    super("boat-slalom");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BoatSlalomSession({
      onHud: () => this.updateHud(),
      onMatchEnd: (result) => this.handleMatchEnd(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.bankG = this.add.graphics();
    this.courseG = this.add.graphics();
    const ghost = this.add.container(0, 0).setAlpha(0.32).setVisible(false);
    this.ghostContainer = ghost;
    this.wakeG = this.add.graphics();
    const boat = this.add.container(0, 0);
    this.boatContainer = boat;
    this.fxContainer = this.add.container(0, 0);
    this.labelContainer = this.add.container(0, 0);

    this.drawHull(this.add.graphics(), boat, HULL_FILL, HULL_EDGE, HULL_ACCENT, true);
    this.drawHull(this.add.graphics(), ghost, GHOST_FILL, GHOST_EDGE, GHOST_ACCENT, false);

    this.promptText = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 130, "", {
        fontFamily: "monospace",
        fontSize: "17px",
        fontStyle: "bold",
        color: PROMPT_INK,
        align: "center",
        backgroundColor: "rgba(2,6,23,0.72)",
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setLineSpacing(6);
    this.countdownText = this.add
      .text(VIEW_W / 2, VIEW_H / 2 - 40, "", {
        fontFamily: "monospace",
        fontSize: "64px",
        fontStyle: "bold",
        color: COUNTDOWN_INK,
        stroke: "#0f172a",
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.world.add([
      this.bankG,
      this.courseG,
      this.ghostContainer,
      this.wakeG,
      this.boatContainer,
      this.fxContainer,
      this.labelContainer,
      this.promptText,
      this.countdownText,
    ]);

    for (let index = 0; index < 16; index += 1) {
      const text = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "16px",
          fontStyle: "bold",
          color: "#fbbf24",
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.fxContainer.add(text);
      this.fxTexts.push(text);
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.cancelResult();
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    this.pollPad();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.session.advance(dt, {
        left: this.keys.left || this.shell.isControlDown(0, "left"),
        right: this.keys.right || this.shell.isControlDown(0, "right"),
        pointerDir: this.pointerDown ? this.pointerDir : 0,
      });
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.restart();
    this.resetView();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.session.next();
    this.resetView();
  }

  goLevel(delta: number): void {
    const target = this.session.levelIndex + delta;
    if (!this.session.canNavigate(target)) return;
    this.closeDialogs();
    this.cancelResult();
    this.session.goTo(target);
    this.resetView();
  }

  get slowEnabled(): boolean {
    return this.session.cheats.slow;
  }

  get wideEnabled(): boolean {
    return this.session.cheats.wide;
  }

  get freeEnabled(): boolean {
    return this.session.cheats.free;
  }

  get ghostEnabled(): boolean {
    return this.session.cheats.ghost;
  }

  get autoEnabled(): boolean {
    return this.session.cheats.auto;
  }

  get turboEnabled(): boolean {
    return this.session.cheats.turbo;
  }

  get showGhostEnabled(): boolean {
    return this.session.cheats.showGhost;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheats[key];
  }

  toggleCheat(key: CheatKey): boolean {
    return this.session.toggleCheat(key);
  }

  cheatLabels(): ReadonlyArray<readonly [CheatKey, string]> {
    return CHEAT_LIST;
  }

  hint(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hint();
  }

  private resetView(): void {
    this.courseKey = "";
    this.updateHud();
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private localX(pointer: Phaser.Input.Pointer): number {
    return (pointer.x - this.metrics.originX) / this.metrics.scale;
  }

  private localY(pointer: Phaser.Input.Pointer): number {
    return (pointer.y - this.metrics.originY) / this.metrics.scale;
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (pointer.rightButtonDown()) return;
    const x = this.localX(pointer);
    const y = this.localY(pointer);
    if (x < 0 || x > VIEW_W || y < 0 || y > VIEW_H) return;
    this.pointerDown = true;
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    if (!this.pointerDown) return;
    const x = this.localX(pointer);
    this.pointerDir = x < VIEW_W / 2 ? -1 : 1;
  }

  private handlePointerUp(): void {
    this.pointerDown = false;
    this.pointerDir = 0;
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement) {
      if (target.closest("input, textarea, select, [contenteditable]")) return;
      if (target.closest("button") && (event.code === "Space" || event.code === "Enter")) return;
    }
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      this.keys.left = true;
      event.preventDefault();
      return;
    }
    if (event.code === "ArrowRight" || event.code === "KeyD") {
      this.keys.right = true;
      event.preventDefault();
      return;
    }
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "Enter":
        event.preventDefault();
        this.actStart();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.hint();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.goLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.goLevel(1);
        break;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    if (event.code === "ArrowLeft" || event.code === "KeyA") this.keys.left = false;
    if (event.code === "ArrowRight" || event.code === "KeyD") this.keys.right = false;
  }

  private pollPad(): void {
    if (this.shell.consumePress(0, "start")) this.actStart();
    if (this.shell.consumePress(0, "hint")) this.hint();
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
    }
    if (this.session.phase === "done") {
      if (this.session.matchWon) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.session.phase === "ready" && this.session.currentSeat === 0) this.session.startRun();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.hooks.onCheats();
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("result");
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(120, width - marginX * 2);
    const availableH = Math.max(160, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / VIEW_W, availableH / VIEW_H), 0.15, 2.4);
    this.metrics = {
      originX: (width - VIEW_W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - VIEW_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    const course = this.session.course;
    const run = this.session.localRun;
    const z = run ? run.z : 0;
    const x = run ? run.x : START_X;
    const t = run ? run.t : 0;
    const vx = run ? run.vx : 0;

    this.syncCourseObjects(course);
    this.drawBanks(course, z);
    this.drawCourse(course, z, t, run);
    this.drawGhost(z, run);
    this.drawWake(run, x, z);
    this.drawBoat(x, vx);
    this.drawFx(run, z);
    this.drawPrompt();
    this.drawCountdown(run);
  }

  private syncCourseObjects(course: Course): void {
    const key = `${this.session.levelIndex}:${course.seed}:${course.gates.length}`;
    if (key === this.courseKey) return;
    this.courseKey = key;
    for (const label of this.gateLabels) label.destroy();
    this.gateLabels = [];
    const last = course.gates.length - 1;
    course.gates.forEach((_gate, index) => {
      const label = this.add
        .text(0, 0, index === last ? "FINISH" : String(index + 1), {
          fontFamily: "monospace",
          fontSize: index === last ? "10px" : "13px",
          color: GATE_INK,
        })
        .setOrigin(0.5, 1);
      this.labelContainer?.add(label);
      this.gateLabels.push(label);
    });
  }

  private drawHull(
    graphics: Phaser.GameObjects.Graphics,
    container: Phaser.GameObjects.Container,
    fill: number,
    stroke: number,
    accent: number,
    full: boolean,
  ): void {
    graphics.fillStyle(fill, 1);
    graphics.lineStyle(2, stroke, 1);
    graphics.beginPath();
    graphics.moveTo(0, -26);
    graphics.lineTo(13, -4);
    graphics.lineTo(11, 17);
    graphics.lineTo(-11, 17);
    graphics.lineTo(-13, -4);
    graphics.closePath();
    graphics.fillPath();
    graphics.strokePath();
    graphics.lineStyle(3.5, accent, 1);
    graphics.lineBetween(0, -19, 0, 11);
    graphics.fillStyle(stroke, 1);
    graphics.fillEllipse(0, 7, 11, 16);
    if (full) {
      graphics.fillStyle(HULL_BASE, 1);
      graphics.fillRoundedRect(-6, 15, 12, 6, 2);
    }
    container.add(graphics);
  }

  private drawBanks(course: Course, z: number): void {
    const g = this.bankG;
    if (!g) return;
    g.clear();
    g.fillStyle(WATER, 1);
    g.fillRoundedRect(-8, -8, VIEW_W + 16, VIEW_H + 16, 14);
    g.lineStyle(1, PANEL_EDGE, 0.9);
    g.strokeRoundedRect(-8, -8, VIEW_W + 16, VIEW_H + 16, 14);

    const left: number[] = [];
    const right: number[] = [];
    for (let y = -20; y <= VIEW_H + 20; y += 16) {
      const cz = centerAt(course, z + (BOAT_Y - y));
      left.push(cz - HALF_W, y);
      right.push(cz + HALF_W, y);
    }

    g.fillStyle(LAND, 1);
    g.beginPath();
    g.moveTo(0, -20);
    for (let i = 0; i < left.length; i += 2) g.lineTo(left[i] ?? 0, left[i + 1] ?? 0);
    g.lineTo(0, VIEW_H + 20);
    g.closePath();
    g.fillPath();

    g.beginPath();
    g.moveTo(VIEW_W, -20);
    for (let i = 0; i < right.length; i += 2) g.lineTo(right[i] ?? 0, right[i + 1] ?? 0);
    g.lineTo(VIEW_W, VIEW_H + 20);
    g.closePath();
    g.fillPath();

    g.lineStyle(3, SHORE, 1);
    this.strokePolyline(g, left);
    this.strokePolyline(g, right);

    g.lineStyle(2, FLOW, 0.07);
    let prevX: number | null = null;
    let prevY = 0;
    for (let y = -20; y <= VIEW_H + 20; y += 4) {
      const cz = centerAt(course, z + (BOAT_Y - y));
      const phase = (((y + z) % 28) + 28) % 28;
      if (phase < 3 && prevX !== null) g.lineBetween(prevX, prevY, cz, y);
      prevX = cz;
      prevY = y;
    }
  }

  private strokePolyline(g: Phaser.GameObjects.Graphics, flat: number[]): void {
    if (flat.length < 4) return;
    g.beginPath();
    g.moveTo(flat[0] ?? 0, flat[1] ?? 0);
    for (let i = 2; i < flat.length; i += 2) g.lineTo(flat[i] ?? 0, flat[i + 1] ?? 0);
    g.strokePath();
  }

  private dashed(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    let travelled = 0;
    while (travelled < length) {
      const end = Math.min(length, travelled + dash);
      g.lineBetween(
        x1 + ux * travelled,
        y1 + uy * travelled,
        x1 + ux * end,
        y1 + uy * end,
      );
      travelled = end + gap;
    }
  }

  private drawCourse(course: Course, z: number, t: number, run: PlayerRun | null): void {
    const g = this.courseG;
    if (!g) return;
    g.clear();

    const extra = this.session.gateExtra;
    const next = run?.next ?? 0;
    course.gates.forEach((gate, index) => {
      const y = BOAT_Y - (gate.z - z);
      const label = this.gateLabels[index];
      const visible = y > -70 && y < VIEW_H + 50;
      if (label) {
        label.setVisible(visible);
        if (visible) label.setPosition(gate.cx, y - 32).setAlpha(run && index < next ? 0.45 : 1);
      }
      if (!visible) return;
      const judged = run ? index < next : false;
      const alpha = judged ? 0.45 : 1;
      const gap = gate.gap + extra;
      const lx = gate.cx - gap / 2;
      const rx = gate.cx + gap / 2;

      g.lineStyle(2, 0xdbeafe, (run && index === next ? 0.5 : judged ? 0.12 : 0.2) * alpha);
      this.dashed(g, lx, y, rx, y, 7, 9);

      g.fillStyle(BUOY_RED, alpha);
      g.fillCircle(lx, y, BUOY_R);
      g.lineStyle(2.5, BUOY_LIGHT, alpha);
      g.strokeCircle(lx, y, BUOY_R);
      g.fillStyle(BUOY_LIGHT, alpha);
      g.fillCircle(lx, y, 5);

      g.fillStyle(BUOY_WHITE, alpha);
      g.fillCircle(rx, y, BUOY_R);
      g.lineStyle(2.5, BUOY_DARK, alpha);
      g.strokeCircle(rx, y, BUOY_R);
      g.fillStyle(BUOY_RED, alpha);
      g.fillCircle(rx, y, 5);
    });

    for (const patrol of course.patrols) {
      const y = BOAT_Y - (patrol.z - z);
      if (y <= -40 || y >= VIEW_H + 40) continue;
      const px = patrolX(course, patrol, t);
      const sx = Math.cos(patrol.om * t + patrol.ph) >= 0 ? 1 : -1;
      const hull = [-18, 0, -10, -8, 12, -8, 18, 0, 12, 8, -10, 8];
      g.fillStyle(PATROL_FILL, 1);
      g.lineStyle(2, PATROL_EDGE, 1);
      g.beginPath();
      for (let i = 0; i < hull.length; i += 2) {
        const hx = px + (hull[i] ?? 0) * sx;
        const hy = y + (hull[i + 1] ?? 0);
        if (i === 0) g.moveTo(hx, hy);
        else g.lineTo(hx, hy);
      }
      g.closePath();
      g.fillPath();
      g.strokePath();

      g.fillStyle(PATROL_FLAG, 1);
      g.lineStyle(1, PATROL_FLAG_EDGE, 1);
      g.beginPath();
      g.moveTo(px + 2 * sx, y - 9);
      g.lineTo(px + 2 * sx, y - 17);
      g.lineTo(px + 11 * sx, y - 13.5);
      g.closePath();
      g.fillPath();
      g.strokePath();

      g.fillStyle(PATROL_DOT, 1);
      g.fillCircle(px, y, 3.2);
    }

    for (const drift of course.drifts) {
      const y = BOAT_Y - (drift.z - z);
      if (y <= -40 || y >= VIEW_H + 40) continue;
      const height = Math.max(8, drift.r * 0.55) * 2;
      g.fillStyle(LOG_FILL, 1);
      g.fillEllipse(drift.x, y, drift.r * 2, height);
      g.lineStyle(2, LOG_EDGE, 1);
      g.strokeEllipse(drift.x, y, drift.r * 2, height);
      g.lineStyle(1.5, LOG_LINE, 0.45);
      g.lineBetween(drift.x - drift.r * 0.5, y, drift.x + drift.r * 0.5, y);
    }
  }

  private drawGhost(z: number, run: PlayerRun | null): void {
    const container = this.ghostContainer;
    if (!container) return;
    const rival = this.session.results[1];
    if (!run || !rival || rival.path.length === 0 || !this.session.cheats.showGhost) {
      container.setVisible(false);
      return;
    }
    const path = rival.path;
    let index = 0;
    while (index < path.length - 1 && (path[index + 1]?.[0] ?? 0) <= run.elapsed) index += 1;
    const a = path[index];
    const b = path[Math.min(index + 1, path.length - 1)];
    if (!a || !b) {
      container.setVisible(false);
      return;
    }
    const span = Math.max(0.001, b[0] - a[0]);
    const k = clamp((run.elapsed - a[0]) / span, 0, 1);
    const ghostZ = a[1] + (b[1] - a[1]) * k;
    const ghostX = a[2] + (b[2] - a[2]) * k;
    const y = BOAT_Y - (ghostZ - z);
    if (y < -60 || y > VIEW_H + 60) {
      container.setVisible(false);
      return;
    }
    container.setVisible(true).setPosition(ghostX, y);
  }

  private drawWake(run: PlayerRun | null, x: number, z: number): void {
    const g = this.wakeG;
    if (!g) return;
    g.clear();
    if (!run || run.trail.length === 0) return;
    const points: Array<{ x: number; y: number }> = [{ x, y: BOAT_Y + 17 }];
    for (let i = run.trail.length - 1; i >= 0; i -= 1) {
      const point = run.trail[i];
      if (point) points.push({ x: point.x, y: BOAT_Y + (z - point.z) });
    }
    const first = points[0];
    if (!first) return;
    for (const [width, alpha] of [
      [11, 0.14],
      [3.5, 0.35],
    ] as const) {
      g.lineStyle(width, WAKE, alpha);
      g.beginPath();
      g.moveTo(first.x, first.y);
      for (const point of points) g.lineTo(point.x, point.y);
      g.strokePath();
    }
  }

  private drawBoat(x: number, vx: number): void {
    const boat = this.boatContainer;
    if (!boat) return;
    boat.setPosition(x, BOAT_Y);
    boat.setRotation(Phaser.Math.DegToRad(clamp(vx * 0.07, -16, 16)));
  }

  private drawFx(run: PlayerRun | null, z: number): void {
    const list = run ? run.fx : [];
    for (let index = 0; index < this.fxTexts.length; index += 1) {
      const text = this.fxTexts[index];
      if (!text) continue;
      const fx = list[index];
      if (!fx || !run) {
        text.setVisible(false);
        continue;
      }
      const age = run.t - fx.t;
      if (age > 1.2) {
        text.setVisible(false);
        continue;
      }
      text
        .setVisible(true)
        .setText(fx.label)
        .setColor(fx.color)
        .setPosition(fx.x, BOAT_Y - (fx.z - z) - 42 * age)
        .setAlpha(Math.max(0, 1 - age / 1.2));
    }
  }

  private drawPrompt(): void {
    const prompt = this.promptText;
    if (!prompt) return;
    const session = this.session;
    let title = "";
    let sub = "";
    if (session.phase === "done") {
      title = session.matchWon ? "YOU WIN" : "RIVAL WINS";
      sub = session.matchWon ? "START: next level" : "START: retry";
    } else if (session.phase === "running") {
      const run = session.localRun;
      if (run && run.pre > 0) title = "GET READY";
    } else if (session.currentSeat === 1) {
      title = "RIVAL RUN";
      sub = "Rival is racing...";
    } else {
      title = session.turn === 0 ? "YOUR RUN" : "SECOND RUN";
      sub = "START: Space / pad";
    }
    if (!title) {
      prompt.setVisible(false);
      return;
    }
    prompt.setVisible(true);
    prompt.setText(sub ? `${title}\n${sub}` : title);
    prompt.setPosition(VIEW_W / 2, VIEW_H / 2 - 130);
  }

  private drawCountdown(run: PlayerRun | null): void {
    const text = this.countdownText;
    if (!text) return;
    if (!run || run.pre <= 0) {
      text.setVisible(false);
      return;
    }
    text.setVisible(true).setText(String(Math.max(1, Math.ceil(run.pre / 0.3))));
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const run = session.localRun;
    const player = session.results[0];
    const gates = session.gateCount;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip(
      "gate",
      run ? `${Math.min(run.next, gates)}/${gates}` : player ? `${gates}/${gates}` : `0/${gates}`,
    );
    this.shell.setChip("time", formatTenths(run ? run.elapsed : player?.time ?? 0));
    this.shell.setChip("pen", String(run ? run.pens : player?.pens ?? 0));
    this.shell.setChip("target", `${formatTenths(session.level.targetTotal)}s`);
    this.shell.setChip("first", session.order[0] === 0 ? "YOU" : "RIVAL");
    this.shell.setChip("status", this.statusText());
    const best = session.bestTotalForLevel;
    this.shell.setChip("best", best === null ? "\u2013" : `${formatTenths(best)}s`);
  }

  private statusText(): string {
    const session = this.session;
    if (session.phase === "done") return session.matchWon ? "You win" : "Rival wins";
    if (session.phase === "running") return "Racing";
    if (session.currentSeat === 1) return "Rival...";
    return "Ready";
  }

  private handleMatchEnd(result: MatchResult): void {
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

  private showResult(result: MatchResult): void {
    const player = result.player;
    const rival = result.rival;
    const lines: string[] = [
      `Level ${result.level} \u00b7 ${result.name}`,
      `You ${formatTenths(player.total)}s (${formatTenths(player.time)}s + ${player.pens}s pen) vs ${this.session.level.rival.name} ${formatTenths(rival.total)}s`,
      `Clean ${player.clean} \u00b7 Buoy ${player.hits} \u00b7 Miss ${player.missed} \u00b7 Patrol ${player.patrolHits}${player.driftHits ? ` \u00b7 Drift ${player.driftHits}` : ""}`,
    ];
    if (result.target > 0) {
      lines.push(`Target ${formatTenths(result.target)}s \u2014 ${result.targetMet ? "reached" : "not reached"}`);
    }
    if (result.assisted) lines.push("Assisted run \u2014 the campaign does not advance.");
    else if (result.best) lines.push("New best total for this level!");
    if (result.won && !result.assisted) {
      if (result.campaignComplete) lines.push("Campaign complete! Endless 101+ unlocked.");
      else lines.push(`Level ${result.level} cleared \u2014 next: ${result.level + 1}.`);
    } else if (result.endless && result.won) {
      lines.push(`Endless ${result.level} cleared.`);
    }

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
    this.shell.showDialog("result", {
      title: result.won ? "You win!" : "Rival wins",
      body: lines.join(" "),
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
