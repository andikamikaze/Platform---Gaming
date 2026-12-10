import Phaser from "phaser";
import { h } from "../../app/dom";
import type { GameShell } from "../../shell/GameShell";
import {
  CAR_COLORS,
  CAR_LEN,
  CAR_W,
  MAX_PREDEFINED,
  THEMES,
  VIEW_H,
  VIEW_W,
  demandStars,
  lanesFor,
  longestQueue,
  mulberry32,
  type Car,
  type LaneKey,
  type TrafficMap,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { TrafficSession, type TrafficResult } from "./session";

const BACKGROUND = 0x0b1120;

const SIGNAL_RED = 0xef4444;
const SIGNAL_AMBER = 0xf59e0b;
const SIGNAL_GREEN = 0x22c55e;
const SELECT = 0xf59e0b;

interface CarNode {
  container: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Graphics;
  runner: boolean;
}

export interface TrafficSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function hex(color: string): number {
  const value = Number.parseInt(color.replace("#", ""), 16);
  return Number.isFinite(value) ? value : 0x94a3b8;
}

/** Phaser view for traffic-control; rules and simulation live in logic.ts. */
export class TrafficScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: TrafficSceneHooks;
  private readonly session: TrafficSession;

  private world!: Phaser.GameObjects.Container;
  private staticGfx!: Phaser.GameObjects.Graphics;
  private dynamicGfx!: Phaser.GameObjects.Graphics;
  private carLayer!: Phaser.GameObjects.Container;
  private fxGfx!: Phaser.GameObjects.Graphics;
  private caption!: Phaser.GameObjects.Text;

  private readonly carNodes = new Map<number, CarNode>();
  private builtKey = "";
  private fit = 1;
  private offset = { x: 0, y: 0 };
  private hudSignature = "";

  private toastText: Phaser.GameObjects.Text | null = null;
  private toastTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: TrafficSceneHooks) {
    super("traffic-control");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new TrafficSession({
      onResult: (result) => this.handleResult(result),
      onHud: () => this.refreshHud(),
    });
  }

  get map(): TrafficMap {
    return this.session.map;
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.staticGfx = this.add.graphics();
    this.dynamicGfx = this.add.graphics();
    this.carLayer = this.add.container(0, 0);
    this.fxGfx = this.add.graphics();
    this.world.add([this.staticGfx, this.dynamicGfx, this.carLayer, this.fxGfx]);

    this.caption = this.add
      .text(12, 8, "", {
        fontFamily: "monospace",
        fontSize: "12px",
        color: "#e2e8f0",
        backgroundColor: "#0f172acc",
        padding: { left: 6, right: 6, top: 3, bottom: 3 },
      })
      .setDepth(10);

    this.syncMap(true);
    this.bindInput();
    this.refreshHud();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.onPointerDown, this);
      this.input.keyboard?.removeAllListeners();
      this.toastTimer?.remove(false);
      this.toastTimer = null;
      this.carNodes.clear();
    });
    if (this.session.state.phase === "intro") this.openIntro();
  }

  update(_time: number, delta: number): void {
    if (!this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.session.tick(delta);
      this.consumePad();
    }
    this.syncMap(false);
    this.syncCars();
    this.drawDynamic();
    this.refreshHud();
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* ------------------------------ lifecycle ------------------------------ */

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.restart();
    this.syncMap(true);
    this.refreshHud();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.next();
    this.syncMap(true);
    this.refreshHud();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.prev();
    this.syncMap(true);
    this.refreshHud();
  }

  goToLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("intro");
    this.session.goTo(index);
    this.syncMap(true);
    this.refreshHud();
    if (this.session.state.phase === "intro") this.openIntro();
  }

  /* ------------------------------- geometry ------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    this.fit = Math.min(width / VIEW_W, height / VIEW_H);
    this.offset = { x: (width - VIEW_W * this.fit) / 2, y: (height - VIEW_H * this.fit) / 2 };
    this.world.setPosition(this.offset.x, this.offset.y).setScale(this.fit);
    this.positionToast();
  }

  private syncMap(force: boolean): void {
    const map = this.map;
    const key = [map.seed, map.theme, map.roadW, map.pad, map.cx, map.cy, map.level].join("|");
    if (!force && key === this.builtKey) return;
    this.builtKey = key;
    for (const node of this.carNodes.values()) node.container.destroy();
    this.carNodes.clear();
    this.drawStatic();
    this.layout();
    this.caption.setText(
      `${this.session.levelLabel} \u00b7 ${map.name} \u00b7 ${(THEMES[map.theme] ?? THEMES[0])?.name ?? "Paper"} \u00b7 ${map.event.replace(/-/g, " ")}`,
    );
  }

  /* -------------------------------- scenery -------------------------------- */

  private drawStatic(): void {
    const g = this.staticGfx;
    const map = this.map;
    const theme = THEMES[map.theme] ?? THEMES[0];
    if (!theme) return;
    g.clear();
    g.fillStyle(hex(theme.ground), 1);
    g.fillRect(0, 0, VIEW_W, VIEW_H);

    const edge = map.roadW / 2;
    const rx0 = map.cx - edge;
    const rx1 = map.cx + edge;
    const ry0 = map.cy - edge;
    const ry1 = map.cy + edge;
    const rng = mulberry32((map.seed ^ 0x51ab3c) >>> 0);

    const blocks = [
      { x: 8, y: 8, w: rx0 - 18, h: ry0 - 18 },
      { x: rx1 + 10, y: 8, w: VIEW_W - rx1 - 18, h: ry0 - 18 },
      { x: 8, y: ry1 + 10, w: rx0 - 18, h: VIEW_H - ry1 - 18 },
      { x: rx1 + 10, y: ry1 + 10, w: VIEW_W - rx1 - 18, h: VIEW_H - ry1 - 18 },
    ];
    for (const block of blocks) {
      if (block.w <= 0 || block.h <= 0) continue;
      g.fillStyle(hex(theme.block), 1);
      g.fillRoundedRect(block.x, block.y, block.w, block.h, 16);
      const buildings = 2 + Math.floor(rng() * 3);
      for (let i = 0; i < buildings; i += 1) {
        const bw = 34 + rng() * 46;
        const bh = 26 + rng() * 40;
        const bx = block.x + 18 + rng() * Math.max(1, block.w - bw - 36);
        const by = block.y + 18 + rng() * Math.max(1, block.h - bh - 36);
        g.fillStyle(hex(theme.build), 1);
        g.fillRoundedRect(bx, by, bw, bh, 4);
      }
      const trees = 1 + Math.floor(rng() * 2);
      for (let i = 0; i < trees; i += 1) {
        const tx = block.x + 24 + rng() * Math.max(1, block.w - 48);
        const ty = block.y + 24 + rng() * Math.max(1, block.h - 48);
        g.fillStyle(hex(theme.tree), 1);
        g.fillCircle(tx, ty, 6 + rng() * 5);
      }
    }

    g.fillStyle(hex(theme.road), 1);
    g.fillRect(rx0, 0, map.roadW, VIEW_H);
    g.fillRect(0, ry0, VIEW_W, map.roadW);

    const lanes = lanesFor(map);
    const dash = (x1: number, y1: number, x2: number, y2: number): void => {
      const length = Math.hypot(x2 - x1, y2 - y1);
      if (length <= 0) return;
      const ux = (x2 - x1) / length;
      const uy = (y2 - y1) / length;
      g.lineStyle(2, hex(theme.line), 0.5);
      for (let d = 0; d < length; d += 26) {
        const end = Math.min(length, d + 14);
        g.lineBetween(x1 + ux * d, y1 + uy * d, x1 + ux * end, y1 + uy * end);
      }
    };
    dash(map.cx, 0, map.cx, lanes.sb.stop - 10);
    dash(map.cx, lanes.nb.stop + 10, map.cx, VIEW_H);
    dash(0, map.cy, lanes.eb.stop - 10, map.cy);
    dash(lanes.wb.stop + 10, map.cy, VIEW_W, map.cy);

    g.fillStyle(hex(theme.line), 0.3);
    g.fillCircle(map.cx, map.cy, 3);
  }

  /* ------------------------------ dynamic layer ------------------------------ */

  private drawDynamic(): void {
    const g = this.dynamicGfx;
    const fx = this.fxGfx;
    g.clear();
    fx.clear();
    const state = this.session.state;
    const map = this.map;
    const theme = THEMES[map.theme] ?? THEMES[0];
    if (!theme) return;
    const lanes = lanesFor(map);
    const edge = map.roadW / 2;
    const rx0 = map.cx - edge;
    const rx1 = map.cx + edge;
    const ry0 = map.cy - edge;
    const ry1 = map.cy + edge;
    const quarter = map.roadW / 4;

    const nsGreen = state.green === "ns";
    const yellow = state.yellow > 0;
    const fillFor = (axis: "v" | "h"): number =>
      (axis === "v") === nsGreen ? (yellow ? SIGNAL_AMBER : SIGNAL_GREEN) : SIGNAL_RED;

    const bars: Array<[number, number, number, number, "v" | "h"]> = [
      [rx0 + 3, lanes.sb.stop, quarter - 6, 4, "v"],
      [map.cx + 3, lanes.nb.stop - 4, quarter - 6, 4, "v"],
      [lanes.wb.stop, ry0 + 3, 4, quarter - 6, "h"],
      [lanes.eb.stop - 4, map.cy + 3, 4, quarter - 6, "h"],
    ];
    for (const [x, y, w, hh, axis] of bars) {
      g.fillStyle(fillFor(axis), 0.9);
      g.fillRect(x, y, w, hh);
    }
    const heads: Array<[number, number, "v" | "h"]> = [
      [rx0 - 16, ry0 - 16, "v"],
      [rx1 + 16, ry1 + 16, "v"],
      [rx1 + 16, ry0 - 16, "h"],
      [rx0 - 16, ry1 + 16, "h"],
    ];
    for (const [x, y, axis] of heads) {
      g.fillStyle(fillFor(axis), 1);
      g.fillCircle(x, y, 9);
      g.lineStyle(2.5, 0xffffff, 1);
      g.strokeCircle(x, y, 9);
    }

    if (state.gridlock && state.jamLane) {
      let rect: { x: number; y: number; w: number; h: number };
      if (state.jamLane === "sb") rect = { x: map.cx - edge, y: 0, w: edge, h: lanes.sb.stop };
      else if (state.jamLane === "nb") rect = { x: map.cx, y: lanes.nb.stop, w: edge, h: VIEW_H - lanes.nb.stop };
      else if (state.jamLane === "wb") rect = { x: lanes.wb.stop, y: map.cy - edge, w: VIEW_W - lanes.wb.stop, h: edge };
      else rect = { x: 0, y: map.cy, w: lanes.eb.stop, h: edge };
      g.fillStyle(0xdc2626, 0.12);
      g.fillRect(rect.x, rect.y, rect.w, rect.h);
    }

    if (state.crash && state.crashPos) {
      const { x, y } = state.crashPos;
      fx.lineStyle(3, 0xdc2626, 1);
      fx.strokeCircle(x, y, 17);
      fx.lineBetween(x - 8, y - 8, x + 8, y + 8);
      fx.lineBetween(x + 8, y - 8, x - 8, y + 8);
    }
  }

  /* --------------------------------- cars ---------------------------------- */

  private createCarNode(car: Car): CarNode {
    const body = this.add.graphics();
    this.drawCar(body, car.lane);
    const glow = this.add.graphics();
    this.drawGlow(glow, car.lane);
    glow.setVisible(false);
    const container = this.add.container(0, 0, [body, glow]);
    this.carLayer.add(container);
    return { container, glow, runner: false };
  }

  private drawCar(g: Phaser.GameObjects.Graphics, key: LaneKey): void {
    const lane = lanesFor(this.map)[key];
    g.fillStyle(hex(CAR_COLORS[key]), 1);
    if (lane.axis === "v") {
      const y = lane.dir === 1 ? -CAR_LEN : 0;
      g.fillRoundedRect(-CAR_W / 2, y, CAR_W, CAR_LEN, 5);
      g.fillStyle(0x0f172a, 0.35);
      g.fillRoundedRect(-(CAR_W - 6) / 2, lane.dir === 1 ? -13 : 7, CAR_W - 6, 6, 2);
    } else {
      const x = lane.dir === 1 ? -CAR_LEN : 0;
      g.fillRoundedRect(x, -CAR_W / 2, CAR_LEN, CAR_W, 5);
      g.fillStyle(0x0f172a, 0.35);
      g.fillRoundedRect(lane.dir === 1 ? -13 : 7, -(CAR_W - 6) / 2, 6, CAR_W - 6, 2);
    }
  }

  private drawGlow(g: Phaser.GameObjects.Graphics, key: LaneKey): void {
    const lane = lanesFor(this.map)[key];
    g.lineStyle(2.5, SELECT, 1);
    if (lane.axis === "v") {
      const y = lane.dir === 1 ? -CAR_LEN : 0;
      g.strokeRoundedRect(-CAR_W / 2 - 1.5, y - 1.5, CAR_W + 3, CAR_LEN + 3, 6);
    } else {
      const x = lane.dir === 1 ? -CAR_LEN : 0;
      g.strokeRoundedRect(x - 1.5, -CAR_W / 2 - 1.5, CAR_LEN + 3, CAR_W + 3, 6);
    }
  }

  private syncCars(): void {
    const state = this.session.state;
    const lanes = lanesFor(this.map);
    const seen = new Set<number>();
    for (const car of state.cars) {
      seen.add(car.id);
      let node = this.carNodes.get(car.id);
      if (!node) {
        node = this.createCarNode(car);
        this.carNodes.set(car.id, node);
      }
      const lane = lanes[car.lane];
      node.container.setPosition(
        lane.axis === "v" ? lane.pos : car.p,
        lane.axis === "v" ? car.p : lane.pos,
      );
      if (node.runner !== car.runner) {
        node.runner = car.runner;
        node.glow.setVisible(car.runner);
      }
    }
    for (const [id, node] of [...this.carNodes.entries()]) {
      if (!seen.has(id)) {
        node.container.destroy();
        this.carNodes.delete(id);
      }
    }
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.onPointerDown, this);
    this.input.keyboard?.on("keydown", this.onKeyDown, this);
    this.input.keyboard?.addCapture("SPACE");
  }

  private isUiTarget(event: KeyboardEvent): boolean {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return false;
    if (target.closest("input, textarea, select, [contenteditable]")) return true;
    return target.tagName === "BUTTON" && (event.key === "Enter" || event.key === " ");
  }

  private onPointerDown(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.trySwitchOrPhase();
  }

  private onKeyDown(event: KeyboardEvent): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen("help") && event.code === "KeyH") {
      this.shell.hideDialog("help");
      event.preventDefault();
      return;
    }
    if (this.shell.isDialogOpen("cheats") && event.code === "KeyC") {
      this.shell.hideDialog("cheats");
      event.preventDefault();
      return;
    }
    if (this.isUiTarget(event)) return;
    if (this.shell.isDialogOpen("intro")) {
      if (event.code === "Space" || event.code === "Enter") {
        this.shell.hideDialog("intro");
        this.session.startGame();
        this.refreshHud();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen("result")) {
      if (event.code === "Space" || event.code === "Enter") {
        this.restartLevel();
        event.preventDefault();
      } else if (event.code === "KeyN") {
        this.nextLevel();
        event.preventDefault();
      }
      return;
    }
    if (this.shell.isDialogOpen()) return;
    switch (event.code) {
      case "Space":
        event.preventDefault();
        this.trySwitchOrPhase();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartLevel();
        break;
      case "KeyH":
        event.preventDefault();
        this.hooks.onHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.hooks.onCheats();
        break;
      case "KeyI":
        event.preventDefault();
        this.showHint();
        break;
      default:
        break;
    }
  }

  private trySwitchOrPhase(): void {
    const phase = this.session.state.phase;
    if (phase === "intro") {
      this.openIntro();
    } else if (phase === "over") {
      this.restartLevel();
    } else if (phase === "running") {
      this.session.trySwitch();
      this.refreshHud();
    }
  }

  private consumePad(): void {
    if (this.shell.consumePress(0, "switch")) {
      this.trySwitchOrPhase();
    }
    if (this.shell.consumePress(0, "hint")) {
      this.showHint();
    }
  }

  /* ------------------------------- actions ------------------------------- */

  toggleCheat(key: "ghost" | "noJam" | "freeze" | "slow" | "auto"): boolean {
    const on = this.session.toggleCheat(key);
    this.refreshHud();
    return on;
  }

  cheatEnabled(key: "ghost" | "noJam" | "freeze" | "slow" | "auto"): boolean {
    return this.session.cheatEnabled(key);
  }

  cheatAction(action: "pass5" | "clear" | "skip"): void {
    this.session.cheatAction(action);
    this.refreshHud();
  }

  showHint(): void {
    const hint = this.session.hint();
    this.toast(hint.text);
    if (hint.switchNow) this.cameras.main.flash(120, 245, 158, 11, false);
  }

  /* -------------------------------- dialogs -------------------------------- */

  private openIntro(): void {
    if (this.shell.isDialogOpen("intro") || this.session.state.phase !== "intro") return;
    const map = this.map;
    const theme = THEMES[map.theme] ?? THEMES[0];
    const duel = this.session.mode === "duel";
    this.shell.showDialog("intro", {
      title: "Traffic Control",
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          text: "Green serves one axis. Switch with the big button, Space, or a tap on the junction. A fast car near the line runs the yellow - switch only when the crossing is clear, and never let a road fill up.",
        }),
        h("p", {
          text: `${this.session.levelLabel} \u00b7 ${map.name} \u00b7 ${theme?.name ?? "Paper"} \u00b7 ${map.event.replace(/-/g, " ")} \u00b7 Target ${map.target} cars \u00b7 Jam at ${map.gridlock} \u00b7 Demand ${demandStars(map)}`,
        }),
        h("p", {
          text: duel
            ? "Vs Bot: control alternates every 12 s. Cars that exit on your shift score for you; a crash or jam on your shift loses the duel."
            : "Solo: you have the wheel. Green starts N-S.",
        }),
      ),
      actions: [
        {
          label: "Start game",
          variant: "primary",
          onClick: () => {
            this.session.startGame();
            this.refreshHud();
          },
        },
        {
          label: duel ? "Switch to Solo" : "Play vs Bot",
          close: false,
          onClick: () => {
            this.shell.hideDialog("intro");
            this.session.setMode(duel ? "solo" : "duel");
            this.refreshHud();
            this.openIntro();
          },
        },
        {
          label: "How to play",
          close: false,
          onClick: () => this.hooks.onHelp(),
        },
      ],
    });
  }

  private handleResult(result: TrafficResult): void {
    this.shell.hideDialog("intro");
    const state = this.session.state;
    const scores = `You ${state.scores[0]} - ${state.scores[1]} Bot`;
    const title = result.won
      ? result.duel
        ? result.winner === -1
          ? "Dead heat!"
          : result.winner === 0
            ? "You win the duel!"
            : "Bot wins the duel"
        : "Traffic flowing!"
      : result.kind === "crash"
        ? result.duel
          ? `${this.session.seatName(result.fault)} caused a crash`
          : "Crash!"
        : result.duel
          ? `${this.session.seatName(result.fault)} let it jam`
          : "Gridlock!";

    let body: string;
    if (result.won) {
      body = result.duel
        ? `Target reached. Every car that exited on a shift scored for its controller. ${scores}.`
        : `You guided ${result.target} cars through ${this.map.name} without a scratch.`;
      if (result.level === CAMPAIGN_LEVELS) body += " Campaign complete - endless 101+ unlocked!";
    } else if (result.kind === "crash") {
      body = "Two cars met inside the junction - a fast car ran the yellow. Wait for the crossing to clear before you switch.";
    } else {
      const lane = state.jamLane ?? "sb";
      body = `The ${lane === "sb" ? "north" : lane === "nb" ? "south" : lane === "wb" ? "east" : "west"} approach filled up (${this.map.gridlock} cars). Give the busy road green more often.`;
    }
    if (result.duel && !result.won && result.winner !== null) body += " The other seat wins the duel.";
    if (result.cheated) body += " Cheats were on - best score not saved.";

    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        ...(result.won && !result.duel
          ? [
              {
                label: result.level >= MAX_PREDEFINED ? "Start Endless (101+)" : "Next level",
                variant: "primary" as const,
                onClick: () => this.nextLevel(),
              },
            ]
          : []),
        {
          label: result.won ? "Replay" : "Retry",
          variant: result.won && result.duel ? ("primary" as const) : result.won ? undefined : ("primary" as const),
          onClick: () => this.restartLevel(),
        },
      ],
    });
  }

  /* --------------------------------- HUD ---------------------------------- */

  private statusText(): string {
    const state = this.session.state;
    if (this.shell.isPaused()) return "Paused";
    if (state.phase === "intro") return "Ready";
    if (state.phase === "over") {
      const over = state.over;
      if (!over) return "Game over";
      if (over.kind === "win") {
        if (state.mode === "solo") return "You win!";
        return over.winner === -1 ? "Draw" : over.winner === 0 ? "You win!" : "Bot wins";
      }
      return over.kind === "crash" ? "Crash!" : "Gridlock!";
    }
    if (state.mode === "solo") return "Your turn";
    return state.controller === 0 ? "Your turn" : "Bot driving";
  }

  private refreshHud(): void {
    const state = this.session.state;
    const map = this.map;
    const lanes = lanesFor(map);
    const queue = longestQueue(state, lanes);
    const turn =
      state.mode === "solo"
        ? this.session.cheated
          ? "Assisted"
          : "Solo"
        : `${this.session.seatName(state.controller)} \u00b7 ${Math.ceil(state.shiftLeft / 1000)}s`;
    const signature = [
      this.session.levelIndex,
      state.phase,
      state.green,
      state.yellow > 0 ? 1 : 0,
      state.passed,
      map.target,
      queue,
      map.gridlock,
      this.session.best,
      turn,
      this.session.cheated ? 1 : 0,
    ].join("|");
    if (signature === this.hudSignature) return;
    this.hudSignature = signature;
    this.shell.setChip("level", this.session.endless ? `E${this.session.levelIndex - MAX_PREDEFINED}` : `${this.session.levelIndex}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("status", this.statusText());
    this.shell.setChip("passed", `${state.passed}/${map.target}`);
    this.shell.setChip("queue", `${queue}/${this.session.queueLimit}${queue >= map.gridlock - 2 ? " !" : ""}`);
    this.shell.setChip("green", `${state.green === "ns" ? "N\u2013S" : "E\u2013W"}${state.yellow > 0 ? " \u00b7 yellow" : ""}`);
    this.shell.setChip("best", String(this.session.best));
    this.shell.setChip("turn", turn);
  }

  /* -------------------------------- toasts -------------------------------- */

  private toast(message: string): void {
    this.toastTimer?.remove(false);
    this.toastTimer = null;
    if (!this.toastText) {
      this.toastText = this.add
        .text(0, 0, "", {
          fontFamily: "monospace",
          fontSize: "13px",
          color: "#0f172a",
          backgroundColor: "#fef3c7",
          padding: { left: 12, right: 12, top: 6, bottom: 6 },
        })
        .setOrigin(0.5)
        .setDepth(20);
    }
    this.toastText.setText(message).setVisible(true).setAlpha(1);
    this.positionToast();
    this.toastTimer = this.time.delayedCall(2600, () => {
      this.toastTimer = null;
      this.toastText?.setVisible(false);
    });
  }

  private positionToast(): void {
    this.toastText?.setPosition(this.scale.width / 2, this.scale.height - 20);
  }
}
