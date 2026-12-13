/*
 * Phaser view for Flight Simulator. Rules and the flight model live in
 * logic.ts/session.ts; this file draws the sky, parallax hills, obstacles and
 * plane with Phaser Graphics, and turns keyboard and touch-pad input into the
 * two-axis flight input. All HUD/overlay chrome comes from the shared
 * GameShell.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  ARENA_H,
  ARENA_W,
  GROUND_Y,
  PLANE_X,
  type Obstacle,
  clampNum,
  fmtDist,
  windAt,
} from "./logic";
import { CAMPAIGN_LEVELS, levelLabel } from "./levels";
import { FlightSimulatorSession, type FlightResult } from "./session";

const HUD_INTERVAL_MS = 120;

const SKY_TOP = 0x0ea5e9;
const SKY_BOTTOM = 0xbae6fd;
const HILL = 0x7dd3fc;
const GROUND = 0x4ade80;
const GROUND_EDGE = 0x22c55e;
const PLANE_BODY = 0xe2e8f0;
const PLANE_WING = 0x94a3b8;
const PLANE_COCKPIT = 0x38bdf8;
const BIRD = 0x334155;
const CLOUD = 0xffffff;

interface Projection {
  s: number;
  ox: number;
  oy: number;
}

/** Phaser view for flight-simulator; all rules live in logic.ts/session.ts. */
export class FlightSimulatorScene extends Phaser.Scene {
  readonly session: FlightSimulatorSession;

  private readonly shell: GameShell;
  private skyG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private bannerTitle: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bannerNote: Phaser.GameObjects.Text | null = null;
  private progressText: Phaser.GameObjects.Text | null = null;
  private windText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0 };
  private bannerT = 0;
  private padVisible = false;
  private hudAccumulator = 0;
  private clockMs = 0;
  private readonly keys = new Set<string>();

  constructor(shell: GameShell) {
    super("flight-simulator");
    this.shell = shell;
    this.session = new FlightSimulatorSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(0x0b1120);
    this.skyG = this.add.graphics();
    this.worldG = this.add.graphics();

    const font = { fontFamily: "ui-monospace, monospace", fontStyle: "bold" } as const;
    this.bannerTitle = this.add.text(0, 0, "", { ...font, fontSize: "27px", color: "#ffffff" }).setOrigin(0.5).setDepth(5).setAlpha(0);
    this.bannerSub = this.add.text(0, 0, "", { ...font, fontSize: "15px", color: "#ffffff" }).setOrigin(0.5).setDepth(5).setAlpha(0);
    this.bannerNote = this.add.text(0, 0, "", { ...font, fontSize: "12px", color: "#e0f2fe" }).setOrigin(0.5).setDepth(5).setAlpha(0);
    this.progressText = this.add.text(0, 0, "", { ...font, fontSize: "11px", color: "#ffffff" }).setOrigin(0.5).setDepth(5);
    this.windText = this.add.text(0, 0, "", { ...font, fontSize: "12px", color: "#0f172a" }).setOrigin(1, 0.5).setDepth(5);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.bannerT = 1.8;
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.onKeyDown, this);
      this.input.keyboard?.off("keyup", this.onKeyUp, this);
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(delta / (1000 / 60), 3);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.bannerT > 0) this.bannerT = Math.max(0, this.bannerT - dt / 60);
      if (!this.session.state.gameOver) {
        this.session.advance(dt, { up: this.isUp(), down: this.isDown() });
      }
    }
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    this.keys.clear();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.bannerT = 1.8;
    this.updateHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.bannerT = 1.8;
    this.updateHud();
  }

  loadLevel(index: number): void {
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
    if (!this.session.load(index)) return;
    this.bannerT = 1.8;
    this.updateHud();
  }

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.showDialog("help", {
      title: "How to play - Flight Simulator",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleLevels(): void {
    if (this.shell.isDialogOpen("levels")) {
      this.shell.hideDialog("levels");
      return;
    }
    const input = h("input", {
      type: "number",
      min: 1,
      max: 9999,
      value: String(this.session.levelIndex),
      "aria-label": "Level number",
    });
    const load = (index: number): void => {
      if (!Number.isFinite(index) || index < 1) return;
      this.loadLevel(Math.floor(index));
    };
    this.shell.showDialog("levels", {
      title: "Mission list",
      body: h(
        "div",
        {},
        h("p", {
          text: `${CAMPAIGN_LEVELS} handcrafted levels, then a deterministic endless generator from 101+. Unlocked: ${this.session.unlocked}. Clears: ${this.session.clears}. Best score: ${this.session.storedBest}.`,
        }),
        h(
          "div",
          { class: "shell-cheats" },
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex - 1) }, "Previous"),
          h("button", { class: "shell-button", type: "button", onclick: () => load(this.session.levelIndex + 1) }, "Next"),
          input,
          h("button", { class: "shell-button", type: "button", onclick: () => load(Number(input.value)) }, "Load level"),
        ),
      ),
    });
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.on("keyup", this.onKeyUp, this);
  }

  private onKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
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
      case "KeyL":
        event.preventDefault();
        this.toggleLevels();
        break;
      case "Space":
        if (this.session.state.gameOver && this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.state.cleared) this.nextLevel();
          else this.restartLevel();
        }
        break;
      case "ArrowUp":
      case "ArrowDown":
        event.preventDefault();
        break;
      default:
        break;
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private isUp(): boolean {
    return this.keys.has("ArrowUp") || this.keys.has("KeyW") || this.shell.isControlDown(0, "up");
  }

  private isDown(): boolean {
    return this.keys.has("ArrowDown") || this.keys.has("KeyS") || this.shell.isControlDown(0, "down");
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(170, height * 0.28) : 0;
    const availableW = Math.max(120, width - margin * 2);
    const availableH = Math.max(160, height - margin * 2 - padReserve);
    const s = clampNum(Math.min(availableW / ARENA_W, availableH / ARENA_H), 0.1, 4);
    this.projection = {
      s,
      ox: width / 2 - (ARENA_W * s) / 2,
      oy: margin + (availableH - ARENA_H * s) / 2,
    };
  }

  private px(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  private py(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* ------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawSky();
    this.drawWorld();
    this.drawTexts();
  }

  private drawSky(): void {
    const g = this.skyG;
    if (!g) return;
    const s = this.projection.s;
    const state = this.session.state;
    g.clear();

    const { width, height } = this.scale;
    g.fillStyle(0x0b1120, 1);
    g.fillRect(0, 0, width, height);

    g.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_BOTTOM, SKY_BOTTOM, 1);
    g.fillRect(this.px(0), this.py(0), ARENA_W * s, ARENA_H * s);

    /* Parallax hills, ported from the legacy canvas path. */
    g.fillStyle(HILL, 1);
    g.beginPath();
    g.moveTo(this.px(0), this.py(ARENA_H));
    for (let i = 0; i <= ARENA_W; i += 120) {
      const offset = (state.distance * 0.2) % 120;
      g.lineTo(this.px(i + 60 - offset), this.py(400 - Math.sin((i + state.distance * 0.5) * 0.01) * 50));
      g.lineTo(this.px(i + 120 - offset), this.py(ARENA_H));
    }
    g.closePath();
    g.fillPath();

    /* Ground strip. */
    g.fillStyle(GROUND, 1);
    g.fillRect(this.px(0), this.py(GROUND_Y), ARENA_W * s, (ARENA_H - GROUND_Y) * s);
    g.fillStyle(GROUND_EDGE, 1);
    g.fillRect(this.px(0), this.py(GROUND_Y), ARENA_W * s, 10 * s);
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    const s = this.projection.s;
    const state = this.session.state;
    g.clear();

    this.drawBannerBox(g, s);
    for (const obs of state.obstacles) this.drawObstacle(g, obs, s);
    this.drawPlane(g);
    this.drawMissionBar(g, s);
  }

  private drawObstacle(g: Phaser.GameObjects.Graphics, obs: Obstacle, s: number): void {
    if (obs.type === "bird") {
      g.fillStyle(BIRD, 1);
      g.fillCircle(this.px(obs.x + obs.width / 2), this.py(obs.y + obs.height / 2), (obs.width / 2) * s);
      const wingY = Math.sin(this.clockMs * 0.01) * 5;
      g.lineStyle(Math.max(1, 3 * s), BIRD, 1);
      g.beginPath();
      g.moveTo(this.px(obs.x), this.py(obs.y + obs.height / 2));
      g.lineTo(this.px(obs.x + obs.width / 2), this.py(obs.y + 10 + wingY));
      g.lineTo(this.px(obs.x + obs.width), this.py(obs.y + obs.height / 2));
      g.strokePath();
    } else {
      g.fillStyle(CLOUD, 0.8);
      g.fillCircle(this.px(obs.x + 10), this.py(obs.y + 20), 15 * s);
      g.fillCircle(this.px(obs.x + 25), this.py(obs.y + 15), 20 * s);
      g.fillCircle(this.px(obs.x + 40), this.py(obs.y + 20), 15 * s);
    }
  }

  private drawPlane(g: Phaser.GameObjects.Graphics): void {
    const state = this.session.state;
    const rot = state.planeVelY * 0.04;

    /* Body ellipse, then wing, tail and cockpit - the legacy draw order. */
    const body: Array<[number, number]> = [];
    for (let i = 0; i < 20; i += 1) {
      const a = (i / 20) * Math.PI * 2;
      body.push(this.planePoint(Math.cos(a) * 30, Math.sin(a) * 10, rot));
    }
    this.fillPoly(g, body, PLANE_BODY);
    this.fillPoly(g, [this.planePoint(-10, 0, rot), this.planePoint(10, 0, rot), this.planePoint(0, 25, rot)], PLANE_WING);
    this.fillPoly(g, [this.planePoint(-20, 0, rot), this.planePoint(-30, 0, rot), this.planePoint(-25, -15, rot)], PLANE_WING);
    const cockpit: Array<[number, number]> = [];
    for (let i = 0; i < 14; i += 1) {
      const a = (i / 14) * Math.PI * 2;
      cockpit.push(this.planePoint(10 + Math.cos(a) * 8, -5 + Math.sin(a) * 5, rot));
    }
    this.fillPoly(g, cockpit, PLANE_COCKPIT);
  }

  private planePoint(lx: number, ly: number, rot: number): [number, number] {
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    return [
      this.px(PLANE_X + lx * cos - ly * sin),
      this.py(this.session.state.planeY + lx * sin + ly * cos),
    ];
  }

  private drawMissionBar(g: Phaser.GameObjects.Graphics, s: number): void {
    const state = this.session.state;
    const target = this.session.level.target.distance;
    if (!Number.isFinite(target)) return;
    const frac = clampNum(state.distance / Math.max(1, target), 0, 1);
    const x = this.px(250);
    const y = this.py(64);
    const w = 460 * s;
    const height = 14 * s;
    g.fillStyle(0x0f172a, 0.35);
    g.fillRect(x, y, w, height);
    g.fillStyle(0x22c55e, 1);
    g.fillRect(x + 2 * s, y + 2 * s, Math.max(0, (w - 4 * s) * frac), height - 4 * s);
  }

  private drawBannerBox(g: Phaser.GameObjects.Graphics, s: number): void {
    if (this.bannerT <= 0) return;
    const alpha = Math.min(1, this.bannerT / 0.6);
    g.fillStyle(0x0f172a, 0.55 * alpha);
    g.fillRect(this.px(ARENA_W / 2 - 280), this.py(150), 560 * s, 96 * s);
  }

  private drawTexts(): void {
    const s = this.projection.s;
    const state = this.session.state;
    const level = this.session.level;

    if (this.progressText) {
      this.progressText
        .setText(`${Math.floor(state.distance)} / ${fmtDist(level.target.distance)}`)
        .setPosition(this.px(480), this.py(71))
        .setFontSize(Math.max(8, 11 * s));
    }

    const wind = windAt(level, state.elapsed);
    if (this.windText) {
      if (Math.abs(wind) > 0.02) {
        this.windText
          .setText(`WIND ${wind > 0 ? "\u2193" : "\u2191"} ${Math.abs(wind).toFixed(2)}`)
          .setPosition(this.px(ARENA_W - 16), this.py(96))
          .setFontSize(Math.max(8, 12 * s))
          .setVisible(true);
      } else {
        this.windText.setVisible(false);
      }
    }

    const bannerAlpha = this.bannerT <= 0 ? 0 : Math.min(1, this.bannerT / 0.6);
    if (this.bannerTitle && this.bannerSub && this.bannerNote) {
      this.bannerTitle
        .setText(`LEVEL ${this.session.levelIndex}${this.session.endless ? " \u00b7 ENDLESS" : ""} \u00b7 ${level.name}`)
        .setPosition(this.px(ARENA_W / 2), this.py(188))
        .setFontSize(Math.max(10, 27 * s))
        .setAlpha(bannerAlpha);
      this.bannerSub
        .setText(`Target ${fmtDist(level.target.distance)} \u00b7 limit ${level.timeLimitSec}s`)
        .setPosition(this.px(ARENA_W / 2), this.py(214))
        .setFontSize(Math.max(8, 15 * s))
        .setAlpha(bannerAlpha);
      this.bannerNote
        .setText(level.note)
        .setPosition(this.px(ARENA_W / 2), this.py(236))
        .setFontSize(Math.max(7, 12 * s))
        .setAlpha(bannerAlpha * 0.8);
    }
  }

  /* --------------------------------- result -------------------------------- */

  private showResult(result: FlightResult): void {
    this.updateHud();
    const cleared = result.kind === "clear";
    const note = cleared
      ? result.campaignComplete
        ? "Endless 101+ unlocked!"
        : result.endless
          ? "Keep flying without limits."
          : "Continue to the next level?"
      : result.reason || "Try again";
    const actions: DialogAction[] = [{ label: "Retry", onClick: () => this.restartLevel() }];
    if (cleared) actions.push({ label: "Next Level", variant: "primary", onClick: () => this.nextLevel() });

    this.shell.showDialog("result", {
      title: cleared ? `Level ${result.level} Clear!` : "Mission failed",
      body: h(
        "div",
        {},
        h("p", {
          text: `${result.name} \u00b7 ${result.endless ? `ENDLESS ${result.level}` : `LV ${result.level}/${CAMPAIGN_LEVELS}`}`,
        }),
        h("p", {
          text: `Distance ${fmtDist(result.distance)} \u00b7 Score ${result.score} \u00b7 Time ${Math.round(result.timeSec)}s`,
        }),
        h("p", { text: `Best score ${result.bestScore} \u00b7 Unlocked Lv ${this.session.unlocked}` }),
        h("p", { text: note }),
      ),
      actions,
    });
  }

  /* ---------------------------------- help --------------------------------- */

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

    return h(
      "div",
      {},
      section("Controls", [
        "Up / Down arrows or W / S climb and dive.",
        "Avoid birds and clouds - a collision ends the mission.",
        "Space retries (or continues after a clear). R restarts. H opens this help.",
        "L opens the mission list. P pauses; Esc closes overlays.",
        "Mobile: the \u25b2 / \u25bc buttons under the arena.",
      ]),
      section("Campaign rules", [
        "The campaign has 100 handcrafted levels; 101+ is the endless generator.",
        "Reach the target distance before the time limit without hitting an obstacle.",
        "Difficulty rises through scroll speed, obstacle traffic, tighter gaps and wind.",
        "Progress saves automatically (gamespace.v2.flight-simulator). Clearing a level unlocks the next one.",
        "Clearing level 100 opens endless 101+.",
      ]),
      section("Tips", [
        "Watch obstacles from the right edge and line up with the gap early.",
        "Wind pushes the plane up or down - counter it with the opposite input.",
        "Speed rises with distance, so reactions must get faster too.",
      ]),
    );
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const state = session.state;
    const level = session.level;
    this.shell.setChip("level", levelLabel(session.levelIndex));
    this.shell.setChip("score", String(state.score));
    this.shell.setChip("best", String(session.bestScore));
    this.shell.setChip("unlocked", `Lv ${session.unlocked}`);
    this.shell.setChip("distance", fmtDist(state.distance));
    this.shell.setChip("target", fmtDist(level.target.distance));
    this.shell.setChip("time", `${Math.max(0, Math.ceil(level.timeLimitSec - state.elapsed))}s`);
  }

  /* --------------------------------- shapes -------------------------------- */

  private fillPoly(
    g: Phaser.GameObjects.Graphics,
    points: ReadonlyArray<readonly [number, number]>,
    color: number,
    alpha = 1,
  ): void {
    const first = points[0];
    if (!first) return;
    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(first[0], first[1]);
    for (let i = 1; i < points.length; i += 1) {
      const point = points[i];
      if (point) g.lineTo(point[0], point[1]);
    }
    g.closePath();
    g.fillPath();
  }
}
