/*
 * Phaser view for Road Crossing. Rules, the row generator and the race state
 * live in logic.ts/session.ts; this file draws the scrolling road, traffic,
 * logs, trains, runners and effects, and turns keyboard, pointer and touch-pad
 * input into session actions.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAMPAIGN_LEVELS,
  CELL,
  COLS,
  H,
  VIS,
  W,
  clamp,
  colOf,
  itemX,
  lerp,
  trainState,
} from "./logic";
import {
  type CheatAction,
  type CheatKey,
  type RoadCrossingResult,
  RoadCrossingSession,
} from "./session";

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;

const BACKGROUND = 0x0d1322;
const GRASS_A = 0x96d15c;
const GRASS_B = 0x9fd964;
const GRASS_DOT = 0x8bc355;
const ROAD = 0x565d6d;
const ROAD_DASH = 0xe2e8f0;
const WATER = 0x4fb3e8;
const WATER_WAVE = 0xbfe6f7;
const RAIL = 0x808693;
const SLEEPER = 0x6a707c;
const RAIL_LINE = 0xd7dbe2;
const ICE = 0xd6f0fa;
const ICE_SHINE = 0xffffff;
const LOG = 0xa9744f;
const LOG_LINE = 0x8a5a3b;
const LOG_END = 0xc08a5e;
const PAD = 0x58c26a;
const PAD_INNER = 0x6fd683;
const TRAIN = 0xe25555;
const TRAIN_WINDOW = 0xffe3e3;
const TRAIN_LIGHT = 0xfde047;
const WARN = 0xef4444;
const TREE_LEAF = 0x2f7a3d;
const TREE_TRUNK = 0x8a5a3b;
const ROCK = 0xaab4bd;
const ROCK_LIGHT = 0xc3ccd4;
const HINT = 0xfacc15;
const INK = "#e5e7eb";

const CAR_COLORS = [0xef6461, 0xf4a259, 0x5aa9e6, 0x9b5de5, 0x43aa8b] as const;
const SLOT_NAMES = ["Chick", "Duck"] as const;

const PAD_MAP: ReadonlyArray<readonly [string, number, number]> = [
  ["up", 1, 0],
  ["down", -1, 0],
  ["left", 0, -1],
  ["right", 0, 1],
];

interface WorldMetrics {
  originX: number;
  originY: number;
  scale: number;
}

interface Display {
  x: number;
  row: number;
  lift: number;
}

interface HopAnim {
  x0: number;
  r0: number;
  x1: number;
  r1: number;
  t0: number;
  dur: number;
  arc: boolean;
}

export interface RoadCrossingSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

function rowY(i: number, camY: number): number {
  return (VIS - 1 - (i - camY)) * CELL;
}

export class RoadCrossingScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: RoadCrossingSceneHooks;
  private readonly session: RoadCrossingSession;

  private world: Phaser.GameObjects.Container | null = null;
  private rowsG: Phaser.GameObjects.Graphics | null = null;
  private hintG: Phaser.GameObjects.Graphics | null = null;
  private itemsG: Phaser.GameObjects.Graphics | null = null;
  private playersG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private dangerG: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private toastText: Phaser.GameObjects.Text | null = null;
  private tags: Array<Phaser.GameObjects.Text | null> = [null, null];

  private metrics: WorldMetrics = { originX: 0, originY: 0, scale: 1 };
  private padVisible = false;
  private hudAccumulator = 0;
  private toastUntil = 0;

  private readonly disp: [Display, Display] = [
    { x: 0, row: 0, lift: 0 },
    { x: 0, row: 0, lift: 0 },
  ];
  private readonly hopAnims: [HopAnim | null, HopAnim | null] = [null, null];
  private readonly padNext: Record<string, number> = { up: 0, down: 0, left: 0, right: 0 };

  private swipe: { x: number; y: number } | null = null;

  private lastResult: RoadCrossingResult | null = null;
  private resultPending: RoadCrossingResult | null = null;
  private resultScheduled = false;
  private resultTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: RoadCrossingSceneHooks) {
    super("road-crossing");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new RoadCrossingSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.world = this.add.container(0, 0);
    this.rowsG = this.add.graphics();
    this.hintG = this.add.graphics();
    this.itemsG = this.add.graphics();
    this.playersG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.dangerG = this.add.graphics();
    this.world.add([this.rowsG, this.hintG, this.itemsG, this.playersG, this.fxG, this.dangerG]);

    this.countText = this.add
      .text(W / 2, H * 0.42, "", {
        fontFamily: "ui-monospace, monospace",
        fontStyle: "bold",
        fontSize: "76px",
        color: "#f5f7fa",
        stroke: "#0b0d10",
        strokeThickness: 7,
      })
      .setOrigin(0.5);
    this.toastText = this.add
      .text(W / 2, 52, "", {
        fontFamily: "ui-monospace, monospace",
        fontStyle: "bold",
        fontSize: "12px",
        color: INK,
        backgroundColor: "#0b1020cc",
        padding: { x: 10, y: 5 },
      })
      .setOrigin(0.5, 0)
      .setVisible(false);
    this.world.add([this.countText, this.toastText]);

    for (const index of [0, 1]) {
      const tag = this.add
        .text(0, 0, "", {
          fontFamily: "ui-monospace, monospace",
          fontStyle: "bold",
          fontSize: "9px",
          color: "#0f172a",
          stroke: "#ffffff",
          strokeThickness: 3,
        })
        .setOrigin(0.5, 1);
      this.tags[index === 1 ? 1 : 0] = tag;
      this.world.add(tag);
    }

    const player = this.session.player;
    const rival = this.session.rival;
    this.disp[0] = { x: player.x, row: player.row, lift: 0 };
    this.disp[1] = { x: rival.x, row: rival.row, lift: 0 };

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    this.showIntro();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.cancelResult();
    });
  }

  update(time: number, delta: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      this.pollPad();
      this.session.advance(Math.min(100, delta));
    }
    this.consumeMessages(time);
    this.render(time);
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
    this.shell.setPaused(false);
    this.session.restart();
    this.lastResult = null;
    this.session.begin();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.lastResult = null;
    this.session.begin();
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
    this.showIntro();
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

  /* ---------------------------------- dialogs -------------------------------- */

  private showIntro(): void {
    const session = this.session;
    const level = session.level;
    const lines: HTMLElement[] = [
      h("p", { text: `${session.levelLabel()} · ${level.name}` }),
      h("p", {
        text: `You run as the ${SLOT_NAMES[session.run.slotOf(0)] ?? "Chick"} · P${session.run.pnumOf(0)}. Reach row ${level.target} before the bot - the camera never stops.`,
      }),
      h("p", {
        text:
          level.checkpoints.length > 0
            ? `Checkpoints at rows ${level.checkpoints.join(", ")} refill one life.`
            : "No checkpoints on this trek.",
      }),
    ];
    if (level.note) lines.push(h("p", { text: level.note }));

    const actions: DialogAction[] = [
      {
        label: "Start level",
        variant: "primary",
        onClick: () => {
          this.session.begin();
          this.updateHud();
        },
      },
    ];
    if (session.canNavigate(session.levelIndex - 1)) {
      actions.push({ label: "Previous level", onClick: () => this.goLevel(-1) });
    }
    actions.push({ label: "How to play", close: false, onClick: () => this.hooks.onHelp() });

    this.shell.showDialog("intro", {
      title: "Road Crossing",
      body: h("div", {}, ...lines),
      actions,
    });
  }

  private closeDialogs(): void {
    for (const name of ["intro", "help", "cheats", "result"]) this.shell.hideDialog(name);
  }

  /* ---------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.swipe = null;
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
    if (event.code === "Enter" || event.code === "Space") {
      event.preventDefault();
      this.actStart();
      return;
    }
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    const moves: Record<string, readonly [number, number]> = {
      ArrowUp: [1, 0],
      ArrowDown: [-1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
      KeyW: [1, 0],
      KeyS: [-1, 0],
      KeyA: [0, -1],
      KeyD: [0, 1],
    };
    const move = moves[event.code];
    if (!move) return;
    if (event.code.startsWith("Arrow")) event.preventDefault();
    this.hop(move[0], move[1]);
  }

  private actStart(): void {
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      if (this.shell.isDialogOpen("intro")) {
        this.shell.hideDialog("intro");
        this.session.begin();
        this.updateHud();
        return;
      }
      if (!this.shell.isDialogOpen("result")) return;
      this.shell.hideDialog("result");
      if (this.lastResult?.cleared) this.nextLevel();
      else this.restartLevel();
      return;
    }
    if (this.session.run.phase === "intro") {
      this.session.begin();
      this.updateHud();
      return;
    }
    if (this.session.run.phase === "finished") {
      if (this.lastResult?.cleared) this.nextLevel();
      else this.restartLevel();
    }
  }

  private hop(dr: number, dc: number): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    this.session.hop(dr, dc);
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.run.phase !== "running") return;
    this.swipe = { x: pointer.x, y: pointer.y };
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    const start = this.swipe;
    this.swipe = null;
    if (!start) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.run.phase !== "running") return;
    const dx = pointer.x - start.x;
    const dy = pointer.y - start.y;
    if (Math.abs(dx) >= 24 || Math.abs(dy) >= 24) {
      if (Math.abs(dx) > Math.abs(dy)) this.hop(0, dx > 0 ? 1 : -1);
      else this.hop(dy < 0 ? 1 : -1, 0);
      return;
    }
    // Tap a tile: hop one step toward it.
    const { originX, originY, scale } = this.metrics;
    const bx = (pointer.x - originX) / scale;
    const by = (pointer.y - originY) / scale;
    if (bx < 0 || bx > W || by < 0 || by > H) return;
    const me = this.session.player;
    const targetCol = clamp(Math.floor(bx / CELL), 0, COLS - 1);
    const targetRow = Math.round(this.session.run.camY + VIS - 1 - by / CELL);
    const dRow = targetRow - me.row;
    const dCol = targetCol - colOf(me);
    if (dRow === 0 && dCol === 0) this.hop(1, 0);
    else if (Math.abs(dRow) >= Math.abs(dCol)) this.hop(Math.sign(dRow), 0);
    else this.hop(0, Math.sign(dCol));
  }

  private pollPad(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const [dir] of PAD_MAP) this.shell.consumePress(0, dir);
      this.shell.consumePress(0, "hint");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.hint();
    const now = this.time.now;
    for (const [dir, dr, dc] of PAD_MAP) {
      if (this.shell.consumePress(0, dir)) {
        this.hop(dr, dc);
        this.padNext[dir] = now + 280;
      } else if (this.shell.isControlDown(0, dir)) {
        if (now >= (this.padNext[dir] ?? 0)) {
          this.hop(dr, dc);
          this.padNext[dir] = now + 170;
        }
      } else {
        this.padNext[dir] = 0;
      }
    }
  }

  /* --------------------------------- layout ---------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const marginX = 12;
    const topReserve = 10;
    const padReserve = this.padVisible ? Math.min(150, height * 0.24) : 0;
    const availableW = Math.max(160, width - marginX * 2);
    const availableH = Math.max(200, height - topReserve - padReserve);
    const scale = clamp(Math.min(availableW / W, availableH / H), 0.15, 2.4);
    this.metrics = {
      originX: (width - W * scale) / 2,
      originY: topReserve + Math.max(0, (availableH - H * scale) / 2),
      scale,
    };
    this.world?.setPosition(this.metrics.originX, this.metrics.originY).setScale(scale);
  }

  /* -------------------------------- rendering -------------------------------- */

  private render(time: number): void {
    const run = this.session.run;
    const camY = run.camY;
    const gt = run.gt;
    this.drawRows(camY);
    this.drawHint(camY);
    this.drawItems(camY, gt);
    this.drawPlayers(camY, gt, time);
    this.drawDanger(camY);

    const count = this.countText;
    if (count) {
      if (run.phase === "countdown") {
        count
          .setText(String(Math.max(1, Math.ceil((run.cdEnd - gt) / 1000))))
          .setVisible(true)
          .setAlpha(1)
          .setColor("#f5f7fa");
      } else if (run.phase === "running" && gt < run.cdEnd + 700) {
        count
          .setText("GO!")
          .setVisible(true)
          .setAlpha(clamp(1 - (gt - run.cdEnd) / 700, 0, 1))
          .setColor("#4ade80");
      } else {
        count.setVisible(false);
      }
    }
  }

  private drawRows(camY: number): void {
    const g = this.rowsG;
    if (!g) return;
    g.clear();
    const i0 = Math.floor(camY) - 1;
    const i1 = i0 + VIS + 2;
    for (let i = i0; i <= i1; i += 1) {
      const index = Math.max(0, i);
      const spec = this.session.run.rowAt(index);
      const y = rowY(i, camY);
      if (y > H || y + CELL < 0) continue;
      if (spec.type === "grass") {
        g.fillStyle(i % 2 ? GRASS_A : GRASS_B, 1);
        g.fillRect(0, y, W, CELL + 0.5);
        g.fillStyle(GRASS_DOT, 1);
        g.fillCircle(((i * 97) % 360) + 14, y + 12, 4);
        g.fillCircle(((i * 61 + 180) % 350) + 20, y + 30, 3);
        for (const c of spec.cols ?? []) {
          const cx = c * CELL + 20;
          if ((i + c) % 3 === 0) {
            g.fillStyle(ROCK, 1);
            g.fillRoundedRect(cx - 11, y + 13, 22, 17, 7);
            g.fillStyle(ROCK_LIGHT, 1);
            g.fillRoundedRect(cx - 6, y + 16, 8, 4, 2);
          } else {
            g.fillStyle(TREE_TRUNK, 1);
            g.fillRect(cx - 3, y + 26, 6, 9);
            g.fillStyle(TREE_LEAF, 1);
            g.fillTriangle(cx - 14, y + 28, cx + 14, y + 28, cx, y + 4);
          }
        }
        if (index === this.session.level.target) {
          for (let c = 0; c < COLS; c += 1) {
            g.fillStyle(0x0f172a, 1);
            g.fillRect(c * CELL, y + 8, CELL / 2, 12);
            g.fillStyle(0xffffff, 1);
            g.fillRect(c * CELL + CELL / 2, y + 8, CELL / 2, 12);
            g.fillStyle(0xffffff, 1);
            g.fillRect(c * CELL, y + 20, CELL / 2, 12);
            g.fillStyle(0x0f172a, 1);
            g.fillRect(c * CELL + CELL / 2, y + 20, CELL / 2, 12);
          }
        }
      } else if (spec.type === "road") {
        g.fillStyle(ROAD, 1);
        g.fillRect(0, y, W, CELL + 0.5);
        g.fillStyle(ROAD_DASH, 0.35);
        for (let x = 0; x < W; x += 30) g.fillRect(x, y + 19, 16, 3);
      } else if (spec.type === "river") {
        g.fillStyle(WATER, 1);
        g.fillRect(0, y, W, CELL + 0.5);
        g.lineStyle(2.5, WATER_WAVE, 0.55);
        for (let k = 0; k < 7; k += 1) {
          const wx = ((i * 61 + k * 53) % 340) + 10;
          const wy = y + (k % 2 ? 28 : 12);
          g.lineBetween(wx, wy, wx + 14, wy);
        }
      } else if (spec.type === "rail") {
        g.fillStyle(RAIL, 1);
        g.fillRect(0, y, W, CELL + 0.5);
        g.fillStyle(SLEEPER, 1);
        for (let x = 4; x < W; x += 26) g.fillRect(x, y + 8, 10, 24);
        g.lineStyle(3, RAIL_LINE, 1);
        g.lineBetween(0, y + 13, W, y + 13);
        g.lineBetween(0, y + 27, W, y + 27);
      } else {
        g.fillStyle(ICE, 1);
        g.fillRect(0, y, W, CELL + 0.5);
        g.lineStyle(2.5, ICE_SHINE, 0.6);
        const sx = ((i * 37) % 300) + 20;
        g.lineBetween(sx, y + 30, sx + 22, y + 10);
        g.lineBetween(sx + 70, y + 32, sx + 88, y + 16);
        g.fillStyle(0xbfe4f2, 1);
        g.fillRect(0, y + CELL - 2, W, 2);
      }
    }
  }

  private drawHint(camY: number): void {
    const g = this.hintG;
    if (!g) return;
    g.clear();
    if (!this.session.hintOn) return;
    const rows = this.session.run.hintRows(Math.max(0, Math.floor(camY)), VIS + 2);
    for (const entry of rows) {
      const y = rowY(entry.row, camY);
      if (y < -CELL || y > H) continue;
      g.fillStyle(HINT, 0.12);
      g.fillRect(entry.col * CELL + 4, y + 4, CELL - 8, CELL - 8);
      g.lineStyle(1.5, HINT, 0.6);
      g.strokeRect(entry.col * CELL + 4, y + 4, CELL - 8, CELL - 8);
    }
  }

  private drawItems(camY: number, gt: number): void {
    const g = this.itemsG;
    if (!g) return;
    g.clear();
    const i0 = Math.floor(camY) - 1;
    const i1 = i0 + VIS + 2;
    for (let i = i0; i <= i1; i += 1) {
      const index = Math.max(0, i);
      const spec = this.session.run.rowAt(index);
      const y = rowY(i, camY);
      if (y > H + CELL || y + CELL < -CELL) continue;
      if (spec.type === "road") {
        for (let k = 0; k < spec.n; k += 1) {
          const x = itemX(spec, gt, k);
          if (x > W + 40 || x + spec.len < -40) continue;
          const color = CAR_COLORS[(index + k * 2) % CAR_COLORS.length] ?? CAR_COLORS[0];
          if (spec.sub === "truck") {
            const cabX = spec.dir === 1 ? x + spec.len - 24 : x;
            const trailerX = spec.dir === 1 ? x : x + 24;
            g.fillStyle(0xcbd5e1, 1);
            g.fillRoundedRect(trailerX, y + 7, spec.len - 26, 25, 4);
            g.fillStyle(color, 1);
            g.fillRoundedRect(cabX, y + 9, 24, 23, 5);
            g.fillStyle(0x1f2430, 0.55);
            g.fillRoundedRect(cabX + (spec.dir === 1 ? 12 : 4), y + 12, 8, 8, 2);
            g.fillStyle(0x1f2430, 1);
            g.fillRect(x + 8, y + 30, 9, 4);
            g.fillRect(x + spec.len - 17, y + 30, 9, 4);
          } else {
            g.fillStyle(color, 1);
            g.fillRoundedRect(x, y + 8, spec.len, 24, 7);
            g.fillStyle(0x1f2430, 0.55);
            g.fillRoundedRect(x + 7, y + 12, 12, 9, 2);
            g.fillRoundedRect(x + spec.len - 19, y + 12, 12, 9, 2);
            g.fillStyle(0x1f2430, 1);
            g.fillRect(x + 6, y + 29, 9, 4);
            g.fillRect(x + spec.len - 15, y + 29, 9, 4);
          }
        }
      } else if (spec.type === "river") {
        for (const c of spec.pads ?? []) {
          g.fillStyle(PAD, 1);
          g.fillCircle(c * CELL + 20, y + 20, 15);
          g.fillStyle(PAD_INNER, 1);
          g.fillCircle(c * CELL + 20, y + 20, 9);
        }
        for (let k = 0; k < spec.n; k += 1) {
          const x = itemX(spec, gt, k);
          if (x > W + 40 || x + spec.len < -40) continue;
          g.fillStyle(LOG, 1);
          g.fillRoundedRect(x, y + 6, spec.len, 28, 13);
          g.lineStyle(3, LOG_LINE, 1);
          g.lineBetween(x + 12, y + 20, x + spec.len - 12, y + 20);
          g.fillStyle(LOG_END, 1);
          g.fillEllipse(x + 5, y + 20, 8, 22);
          g.fillEllipse(x + spec.len - 5, y + 20, 8, 22);
        }
      } else if (spec.type === "rail") {
        const train = trainState(spec, gt);
        if (train.warn && train.x === null) {
          const on = Math.floor(gt / 180) % 2 === 0;
          if (on) {
            g.fillStyle(WARN, 1);
            g.fillCircle(20, y + 7, 6);
            g.fillCircle(W - 20, y + 7, 6);
          }
        }
        if (train.x !== null) {
          g.fillStyle(TRAIN, 1);
          g.fillRoundedRect(train.x, y + 5, spec.len, 30, 6);
          g.fillStyle(TRAIN_WINDOW, 1);
          for (let w = 14; w < spec.len - 22; w += 28) g.fillRect(train.x + w, y + 11, 16, 10);
          g.fillStyle(TRAIN_LIGHT, 1);
          g.fillRect(spec.dir === 1 ? train.x + spec.len - 10 : train.x + 2, y + 13, 8, 9);
        }
      }
    }
  }

  private drawPlayers(camY: number, gt: number, now: number): void {
    const g = this.playersG;
    if (!g) return;
    g.clear();
    for (let a = 0; a < 2; a += 1) {
      const seat = a === 1 ? 1 : 0;
      const p = this.session.run.playerAt(a);
      this.syncAnim(a, now);
      const d = this.disp[seat];
      const tag = this.tags[seat];
      if (!p.alive) {
        tag?.setVisible(false);
        continue;
      }
      const y = rowY(d.row, camY) - d.lift;
      const blink = gt < p.invulnUntil ? (Math.floor(gt / 120) % 2 ? 0.3 : 1) : 1;
      this.drawBird(g, d.x, y, this.session.run.slotOf(a), blink);
      if (tag) {
        const waiting = this.session.run.phase === "running" && gt < p.releaseAt;
        tag
          .setText(a === 0 ? "YOU" : waiting ? "WAIT" : "BOT")
          .setPosition(d.x, y - 4)
          .setVisible(true)
          .setAlpha(blink);
      }
    }

    const fx = this.fxG;
    if (fx) {
      fx.clear();
      for (let a = 0; a < 2; a += 1) {
        const p = this.session.run.playerAt(a);
        if (!p.fx || gt >= p.fx.until) continue;
        const k = (p.fx.until - gt) / 550;
        const color = p.fx.kind === "splash" ? 0x38bdf8 : p.fx.kind === "zap" ? 0xef4444 : p.fx.kind === "cam" ? 0x64748b : 0xf97316;
        fx.lineStyle(4, color, k * 0.8);
        fx.strokeCircle(p.fx.x, rowY(p.fx.row, camY) + 20, 16 + (1 - k) * 26);
      }
    }
  }

  private drawBird(g: Phaser.GameObjects.Graphics, x: number, y: number, slot: number, alpha: number): void {
    g.save();
    g.translateCanvas(x, y);
    g.fillStyle(0x000000, 0.19 * alpha);
    g.fillEllipse(0, 29, 24, 8);
    const body = slot === 0 ? 0xfffdf7 : 0x8ec9ff;
    const wing = slot === 0 ? 0xf3ead8 : 0x6db2f2;
    const beak = slot === 0 ? 0xf59e0b : 0xfbbf24;
    g.fillStyle(body, alpha);
    g.fillRoundedRect(-11, 6, 22, 20, 6);
    g.fillStyle(wing, alpha);
    g.fillRoundedRect(-9, 12, 8, 9, 3);
    if (slot === 0) {
      g.fillStyle(0xef4444, alpha);
      g.fillRoundedRect(-4, 1, 4, 6, 1.5);
      g.fillRoundedRect(1, 2, 4, 5, 1.5);
    } else {
      g.fillStyle(0x5aa7e8, alpha);
      g.fillRoundedRect(-2, 1, 5, 5, 2);
    }
    g.fillStyle(beak, alpha);
    g.fillTriangle(11, 12, 18, 14, 11, 17);
    g.fillStyle(0x1f2937, alpha);
    g.fillCircle(5, 11, 1.8);
    g.fillStyle(beak, alpha);
    g.fillRoundedRect(-7, 26, 5, 4, 1.5);
    g.fillRoundedRect(2, 26, 5, 4, 1.5);
    g.restore();
  }

  private drawDanger(camY: number): void {
    const g = this.dangerG;
    if (!g) return;
    g.clear();
    const me = this.session.player;
    if (!me.alive || this.session.run.phase !== "running") return;
    const lead = me.row - camY;
    if (lead >= 2) return;
    const strength = ((2 - lead) / 2) * 0.5;
    for (let band = 0; band < 3; band += 1) {
      g.fillStyle(0xef4444, (strength * (band + 1)) / 3);
      g.fillRect(0, H - 20 * (band + 1), W, 20);
    }
  }

  private syncAnim(index: number, now: number): void {
    const seat = index === 1 ? 1 : 0;
    const p = this.session.run.playerAt(index);
    const d = this.disp[seat];
    const anim = this.hopAnims[seat];
    if (anim) {
      const t = clamp((now - anim.t0) / anim.dur, 0, 1);
      if (t >= 1) {
        this.hopAnims[seat] = null;
        this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
      } else {
        const e = 1 - (1 - t) * (1 - t);
        this.disp[seat] = {
          x: lerp(anim.x0, anim.x1, e),
          row: lerp(anim.r0, anim.r1, e),
          lift: anim.arc ? Math.sin(Math.PI * t) * 5 : 0,
        };
      }
      return;
    }
    if (Math.abs(p.x - d.x) > 0.5 || Math.abs(p.row - d.row) > 0.01) {
      if (Math.abs(p.row - d.row) > 2 || Math.abs(p.x - d.x) > W) {
        this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
      } else {
        this.hopAnims[seat] = {
          x0: d.x,
          r0: d.row,
          x1: p.x,
          r1: p.row,
          t0: now,
          dur: 90,
          arc: Math.abs(p.row - d.row) > 0.1,
        };
      }
      return;
    }
    this.disp[seat] = { x: p.x, row: p.row, lift: 0 };
  }

  private consumeMessages(now: number): void {
    for (const message of this.session.run.drainMessages()) {
      this.toastText?.setText(message).setVisible(true);
      this.toastUntil = now + 1900;
    }
    if (this.toastText && now >= this.toastUntil) this.toastText.setVisible(false);
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("status", session.statusText(this.shell.isPaused()));
    this.shell.setChip("time", session.timeText());
    this.shell.setChip("target", String(session.level.target));
    this.shell.setChip("score", String(session.player.maxRow));
    this.shell.setChip("lives", String(session.player.lives));
    this.shell.setChip("rival", String(session.rival.maxRow));
    this.shell.setChip("best", session.bestLabel());
    this.shell.setChip("first", session.run.nameOf(session.run.firstMover));
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: RoadCrossingResult): void {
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

  private showResult(result: RoadCrossingResult): void {
    const title = result.won
      ? result.cleared
        ? "Level clear!"
        : "You win!"
      : result.winner === null
        ? "Draw"
        : "Bot wins";
    const lines: string[] = [
      `${result.endless ? `Endless ${result.level}` : `Level ${result.level}/${CAMPAIGN_LEVELS}`} · ${result.reason}`,
      `You ${result.maxRow}/${result.target} rows · bot ${result.rivalRow}/${result.target} · ${result.lives} lives left · ${Math.floor(result.timeMs / 1000)}s`,
    ];
    if (result.cheated) lines.push("Cheat run: best row and campaign progress were not saved.");
    else if (result.cleared) lines.push("New best row saved.");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartLevel() }];
    if (result.cleared) {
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
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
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
