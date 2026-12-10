/*
 * Phaser view for Truck Simulator. All rules, physics and scoring live in
 * logic.ts/session.ts; this file draws the depot arena, traffic, cargo,
 * destination and truck, and turns keyboard and touch-pad input into driving.
 * HUD, pause and dialogs come from the shared GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { tokenColor } from "../../assets/tokens";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { ARENA_H, ARENA_W, type TrafficRect, type TruckInput, type TruckPose } from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { TruckSession, type TruckResult, formatTime } from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;

const ARENA_BG = 0x334155;
const ARENA_LINE = 0x475569;
const TRAFFIC_BODY = 0x7c2d12;
const TRAFFIC_INNER = 0x9a3412;
const TRAFFIC_EDGE = 0xea580c;
const TRAFFIC_DASH = 0xfdba74;
const DROP_FILL = 0x22c55e;
const DROP_EDGE = 0x22c55e;
const CARGO_FILL = 0xd97706;
const CARGO_EDGE = 0xf59e0b;
const TRUCK_BODY = 0x3b82f6;
const TRUCK_CAB = 0x1d4ed8;
const TRUCK_DARK = 0x0f172a;
const TRUCK_LIGHT = 0xfef08a;
const INK = "#ffffff";

const HUD_INTERVAL_MS = 100;

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

/** Phaser view for truck-simulator; all rules live in logic.ts/session.ts. */
export class TruckSimulatorScene extends Phaser.Scene {
  readonly session: TruckSession;

  private readonly shell: GameShell;
  private world: Phaser.GameObjects.Container | null = null;
  private arenaG: Phaser.GameObjects.Graphics | null = null;
  private truckG: Phaser.GameObjects.Graphics | null = null;
  private destinationLabel: Phaser.GameObjects.Text | null = null;
  private cargoLabel: Phaser.GameObjects.Text | null = null;

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private readonly keys = new Set<string>();
  private padVisible = false;
  private hudAccumulator = 0;

  constructor(shell: GameShell) {
    super("truck-simulator");
    this.shell = shell;
    this.session = new TruckSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.arenaG = this.add.graphics();
    this.truckG = this.add.graphics();
    this.destinationLabel = this.add
      .text(0, 0, "TUJUAN", { fontFamily: "monospace", fontSize: "16px", fontStyle: "bold", color: INK })
      .setOrigin(0.5);
    this.cargoLabel = this.add
      .text(0, 0, "KARGO", { fontFamily: "monospace", fontSize: "14px", fontStyle: "bold", color: INK })
      .setOrigin(0.5);
    this.world.add([this.arenaG, this.destinationLabel, this.cargoLabel, this.truckG]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showIntro();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
      this.shell.hideDialog("intro");
      this.shell.hideDialog("result");
      this.shell.hideDialog("help");
    });
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) this.session.advance(dt, this.inputState());
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* -------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    this.keys.clear();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen("result")) return;
    this.shell.showDialog("help", {
      title: "How to play - Truck Simulator",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    this.keys.add(event.code);
    if (event.code.startsWith("Arrow")) event.preventDefault();
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "Space":
      case "Enter":
        event.preventDefault();
        this.actPrimary();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private inputState(): TruckInput {
    return {
      up: this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up"),
      down: this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down"),
      left: this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left"),
      right: this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right"),
    };
  }

  private actPrimary(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help")) return;
    if (this.shell.isDialogOpen("intro")) {
      this.shell.hideDialog("intro");
      this.session.start();
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (this.session.phase === "won") this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.session.phase === "intro") this.session.start();
    else if (this.session.phase === "won") this.nextLevel();
    else if (this.session.phase === "lost") this.restartLevel();
  }

  private closeDialogs(): void {
    this.shell.hideDialog("intro");
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
  }

  /* ---------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 10;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const scale = Math.max(0.15, Math.min(3, Math.min(availableW / ARENA_W, availableH / ARENA_H)));
    this.metrics = {
      originX: (width - ARENA_W * scale) / 2,
      originY: margin + Math.max(0, (availableH - ARENA_H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY);
    this.world?.setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(): void {
    this.drawArena();
    this.drawTruck();
    this.syncLabels();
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
      g.lineBetween(x1 + ux * travelled, y1 + uy * travelled, x1 + ux * end, y1 + uy * end);
      travelled = end + gap;
    }
  }

  private drawArena(): void {
    const g = this.arenaG;
    if (!g) return;
    const state = this.session.state;
    g.clear();

    g.fillStyle(ARENA_BG, 1);
    g.fillRect(0, 0, ARENA_W, ARENA_H);
    g.lineStyle(3, ARENA_LINE, 1);
    this.dashed(g, 0, ARENA_H / 2, ARENA_W, ARENA_H / 2, 30, 20);
    this.dashed(g, ARENA_W / 2, 0, ARENA_W / 2, ARENA_H, 30, 20);

    for (const r of this.session.level.traffic) this.drawTraffic(g, r);

    /* Destination: translucent green disc with a solid rim. */
    g.fillStyle(DROP_FILL, 0.2);
    g.fillCircle(state.destination.x, state.destination.y, 50);
    g.lineStyle(3, DROP_EDGE, 1);
    g.strokeCircle(state.destination.x, state.destination.y, 50);

    /* Cargo crate, hidden once it is on the truck. */
    if (!state.cargo.collected) {
      g.fillStyle(CARGO_FILL, 1);
      g.fillRect(state.cargo.x - 20, state.cargo.y - 20, 40, 40);
      g.lineStyle(3, CARGO_EDGE, 1);
      g.strokeRect(state.cargo.x - 20, state.cargo.y - 20, 40, 40);
    }
  }

  private drawTraffic(g: Phaser.GameObjects.Graphics, r: TrafficRect): void {
    g.fillStyle(TRAFFIC_BODY, 1);
    g.fillRect(r.x, r.y, r.w, r.h);
    g.fillStyle(TRAFFIC_INNER, 1);
    g.fillRect(r.x + 3, r.y + 3, Math.max(0, r.w - 6), Math.max(0, r.h - 6));
    g.lineStyle(2, TRAFFIC_EDGE, 1);
    g.strokeRect(r.x + 1, r.y + 1, Math.max(0, r.w - 2), Math.max(0, r.h - 2));
    g.fillStyle(TRAFFIC_DASH, 1);
    if (r.w > r.h) {
      for (let x = r.x + 10; x < r.x + r.w - 6; x += 22) g.fillRect(x, r.y + r.h / 2 - 2, 10, 4);
    } else {
      for (let y = r.y + 10; y < r.y + r.h - 6; y += 22) g.fillRect(r.x + r.w / 2 - 2, y, 4, 10);
    }
  }

  private localCorners(
    pose: TruckPose,
    lx: number,
    ly: number,
    w: number,
    h: number,
  ): Array<[number, number]> {
    const cos = Math.cos(pose.angle);
    const sin = Math.sin(pose.angle);
    const corner = (x: number, y: number): [number, number] => [
      pose.x + x * cos - y * sin,
      pose.y + x * sin + y * cos,
    ];
    return [corner(lx, ly), corner(lx + w, ly), corner(lx + w, ly + h), corner(lx, ly + h)];
  }

  private fillPolygon(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
  ): void {
    const first = points[0];
    if (!first) return;
    g.fillStyle(color, 1);
    g.beginPath();
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) g.lineTo(point[0], point[1]);
    }
    g.closePath();
    g.fillPath();
  }

  private strokePolygon(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
    width: number,
  ): void {
    const first = points[0];
    if (!first) return;
    g.lineStyle(width, color, 1);
    g.beginPath();
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) g.lineTo(point[0], point[1]);
    }
    g.closePath();
    g.strokePath();
  }

  private drawTruck(): void {
    const g = this.truckG;
    if (!g) return;
    g.clear();
    const state = this.session.state;
    const pose = state.truck;
    const rect = (lx: number, ly: number, w: number, hh: number, color: number): void =>
      this.fillPolygon(g, this.localCorners(pose, lx, ly, w, hh), color);

    rect(-30, -16, 60, 32, TRUCK_BODY);
    rect(10, -16, 22, 32, TRUCK_CAB);
    rect(-25, -19, 16, 6, TRUCK_DARK);
    rect(-25, 13, 16, 6, TRUCK_DARK);
    rect(15, -19, 16, 6, TRUCK_DARK);
    rect(15, 13, 16, 6, TRUCK_DARK);
    rect(30, -12, 4, 6, TRUCK_LIGHT);
    rect(30, 6, 4, 6, TRUCK_LIGHT);

    if (state.cargo.collected) {
      const corners = this.localCorners(pose, -20, -10, 20, 20);
      this.fillPolygon(g, corners, CARGO_FILL);
      this.strokePolygon(g, corners, CARGO_EDGE, 2);
    }
  }

  private syncLabels(): void {
    const state = this.session.state;
    this.destinationLabel?.setPosition(state.destination.x, state.destination.y);
    this.cargoLabel?.setPosition(state.cargo.x, state.cargo.y).setVisible(!state.cargo.collected);
  }

  /* -------------------------------- dialogs ---------------------------------- */

  private showIntro(): void {
    const session = this.session;
    const level = session.level;
    const body = h(
      "div",
      {},
      h(
        "p",
        {},
        h("b", { text: `${session.endless ? `Endless ${session.levelIndex}` : `Level ${session.levelIndex}/${CAMPAIGN_LEVELS}`} - ${level.name}` }),
      ),
      h(
        "p",
        {},
        "Deliver ",
        h("b", { text: String(level.target.deliveries) }),
        " cargo to the green destination before the timer runs out.",
      ),
      h("p", {}, "Time limit: ", h("b", { text: `${level.timeLimitSec} seconds` })),
      level.note ? h("p", { text: level.note }) : null,
    );
    this.shell.showDialog("intro", {
      title: "Truck Simulator",
      body,
      actions: [
        {
          label: "Start level",
          variant: "primary",
          onClick: () => {
            session.start();
            this.updateHud();
          },
        },
        { label: "How to play", close: false, onClick: () => this.toggleHelp() },
      ],
    });
  }

  private showResult(result: TruckResult): void {
    this.updateHud();
    const title = result.won ? "Level complete!" : "Time up";
    const reason = result.won
      ? "All cargo was delivered."
      : "Not all cargo was delivered before the timer ran out.";
    const note = result.won
      ? result.campaignComplete
        ? "Level 100 cleared! Endless 101+ unlocked."
        : `Level ${result.level + 1} unlocked.`
      : "Try a cleaner route.";

    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Start endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartLevel() });
    }

    this.shell.showDialog("result", {
      title,
      body: h(
        "div",
        {},
        h("p", { text: `${result.name}: ${reason}` }),
        h("p", { text: `Cargo ${result.delivered}/${result.target} - Score ${result.score} - Best ${result.bestScore}` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Goal", [
        "Drive the truck to the cargo crate (amber box) to pick it up, then bring it to the green destination circle.",
        "Deliver every cargo on the level before the time limit runs out. The campaign has 100 handcrafted levels; 101+ is the endless generator.",
      ]),
      section("Controls", [
        "W / Up accelerates, S / Down brakes and reverses, A / D or Left / Right steers.",
        "The truck has inertia: start turning early and release the throttle before the destination.",
        "Space / Enter starts a level, H opens help, P pauses and R restarts. The touch pad mirrors the same controls.",
      ]),
      section("Traffic & time", [
        "Static trailers and containers block the road: find a gap and do not ram them.",
        "Collisions kill your speed. Every level has a time limit; unfinished cargo at zero means failure.",
      ]),
    );
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(session.state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("cargo", `${session.state.delivered}/${session.target}`);
    this.shell.setChip("time", formatTime(session.state.timeLeftSec));
  }
}
