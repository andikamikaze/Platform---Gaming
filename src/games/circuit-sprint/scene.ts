/*
 * Phaser view for Circuit Sprint. Track geometry, physics and race state
 * live in logic.ts/session.ts; this file draws the 880x520 circuit, the
 * karts and overlays, and turns keyboard, pointer and touch-pad input into
 * driving controls.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  GATE_R,
  HALF,
  KART_COLORS,
  PLAYER_TOP,
  VIEW_H,
  VIEW_W,
  clamp,
  formatSeconds,
  pointAt,
  safeSpeed,
  wrapAngle,
  type CheatKey,
  type Controls,
  type Kart,
  type Track,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { CircuitSprintSession, type CircuitResult } from "./session";

const BACKGROUND = 0x0f1218;
const BOARD_BG = 0x101418;
const TRACK_EDGE = 0xc9d1d9;
const TRACK_FILL = 0x262c35;
const CENTER_LINE = 0xffffff;
const PIT_FILL = 0x2b3440;
const PIT_EDGE = 0xe2e8f0;
const PIT_MARK = 0xf0b357;
const ARROW = 0x7aa7ff;
const HINT = 0xfacc15;

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;
const KART_FILLS = KART_COLORS.map((color) => Number.parseInt(color.slice(1), 16));

export interface CircuitSprintSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface PointerState {
  down: boolean;
  right: boolean;
  x: number;
  y: number;
}

interface TouchState {
  id: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  second: boolean;
}

export class CircuitSprintScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: CircuitSprintSceneHooks;
  private readonly session: CircuitSprintSession;

  private world: Phaser.GameObjects.Container | null = null;
  private staticLayer: Phaser.GameObjects.Container | null = null;
  private dynamicLayer: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private youLabel: Phaser.GameObjects.Text | null = null;
  private hintLabel: Phaser.GameObjects.Text | null = null;

  private trackKey = "";
  private scaleFactor = 1;
  private offsetX = 0;
  private offsetY = 0;
  private padVisible = false;

  private readonly keys = new Set<string>();
  private mouse: PointerState = { down: false, right: false, x: 0, y: 0 };
  private touch: TouchState | null = null;
  private hudAccumulator = 0;
  private resultPending: CircuitResult | null = null;
  private resultScheduled = false;

  constructor(shell: GameShell, hooks: CircuitSprintSceneHooks) {
    super("circuit-sprint");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new CircuitSprintSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.staticLayer = this.add.container(0, 0);
    this.dynamicLayer = this.add.graphics();
    this.countText = this.add
      .text(VIEW_W / 2, VIEW_H / 2, "", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "92px",
        color: "#f5f7fa",
        stroke: "#0b0d10",
        strokeThickness: 8,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.youLabel = this.add
      .text(0, 0, "YOU", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "11px",
        color: "#0b0d10",
        backgroundColor: "#7aa7ff",
        padding: { x: 5, y: 2 },
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintLabel = this.add
      .text(12, VIEW_H - 20, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "11px",
        color: "#facc15",
      })
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.world = this.add.container(0, 0, [
      this.staticLayer,
      this.dynamicLayer,
      this.countText,
      this.youLabel,
      this.hintLabel,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointermove", this.handlePointerMove, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) {
      this.session.setControls(this.readControls());
      this.session.advance(Math.min(100, delta));
    }
    this.drawStatic();
    this.drawDynamic(time);
    this.drawCountdown();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.clearInput();
      this.scene.pause();
    } else {
      this.scene.resume();
    }
  }

  restartRace(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.restart();
    this.updateHud();
  }

  nextLevel(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.newGame();
    this.updateHud();
  }

  stepLevel(delta: number): void {
    if (this.frozen()) return;
    if (this.session.goTo(this.session.levelIndex + delta)) this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress and bests are never saved. */
  loadLevel(index: number): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.start(Math.max(1, Math.floor(index)));
    this.session.cheated = true;
    this.updateHud();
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

  openLevels(): void {
    const session = this.session;
    const level = session.level;
    const best = session.bestForLevel();
    const body = h(
      "div",
      {},
      h("p", { text: `Level ${session.levelIndex} · ${level.track.name}` }),
      h("p", { text: `${level.laps} laps · ${level.weather} · ${level.obstacle}` }),
      h("p", {
        text: `Target: finish P${level.targetPos} or better in ${level.targetTime.toFixed(1)}s.`,
      }),
      h("p", { text: best === null ? "Best: –" : `Best: ${formatSeconds(best)}` }),
      h("p", { text: `Highest unlocked level: ${session.unlocked}` }),
    );
    const actions: DialogAction[] = [
      {
        label: "◀ Previous",
        close: false,
        onClick: () => {
          this.session.goTo(this.session.levelIndex - 1);
          this.updateHud();
          this.openLevels();
        },
      },
      {
        label: "Next ▶",
        close: false,
        onClick: () => {
          this.session.goTo(this.session.levelIndex + 1);
          this.updateHud();
          this.openLevels();
        },
      },
      { label: "Start race", variant: "primary", onClick: () => this.restartRace() },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions });
  }

  toggleHint(): boolean {
    const on = this.session.toggleHint();
    this.updateHud();
    return on;
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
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

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointermove", this.handlePointerMove, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.addPointer(1);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.mouse.down = false;
    this.mouse.right = false;
    this.touch = null;
  };

  private clearInput(): void {
    this.keys.clear();
    this.mouse.down = false;
    this.mouse.right = false;
    this.touch = null;
  }

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(180, height * 0.3) : 0;
    const usableHeight = Math.max(120, height - padReserve);
    const scale = clamp(
      Math.min((width - margin * 2) / VIEW_W, (usableHeight - margin * 2) / VIEW_H),
      0.1,
      2.2,
    );
    this.scaleFactor = scale;
    this.offsetX = (width - VIEW_W * scale) / 2;
    this.offsetY = (usableHeight - VIEW_H * scale) / 2;
    this.world?.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  /* --------------------------------- input ---------------------------------- */

  private handleKeyDown(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    const driving = new Set([
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      "KeyW",
      "KeyA",
      "KeyS",
      "KeyD",
      "Space",
    ]);
    if (driving.has(event.code)) {
      if (this.frozen()) return;
      this.keys.add(event.code);
      if (event.code.startsWith("Arrow") || event.code === "Space") event.preventDefault();
      return;
    }

    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        break;
      case "KeyI":
        if (this.frozen()) return;
        event.preventDefault();
        this.toggleHint();
        break;
      case "KeyL":
        if (this.frozen()) return;
        event.preventDefault();
        this.openLevels();
        break;
      case "KeyR":
        event.preventDefault();
        this.restartRace();
        break;
      case "BracketLeft":
        event.preventDefault();
        this.stepLevel(-1);
        break;
      case "BracketRight":
        event.preventDefault();
        this.stepLevel(1);
        break;
      default:
        break;
    }
  }

  private handleKeyUp(event: KeyboardEvent): void {
    this.keys.delete(event.code);
  }

  private toWorld(pointer: Phaser.Input.Pointer): { x: number; y: number } {
    return {
      x: (pointer.x - this.offsetX) / this.scaleFactor,
      y: (pointer.y - this.offsetY) / this.scaleFactor,
    };
  }

  private handlePointerDown(pointer: Phaser.Input.Pointer): void {
    if (this.frozen()) return;
    const point = this.toWorld(pointer);
    if (pointer.wasTouch) {
      if (!this.touch) {
        this.touch = { id: pointer.id, ox: point.x, oy: point.y, x: point.x, y: point.y, second: false };
      } else {
        this.touch.second = true;
      }
    } else {
      if (pointer.rightButtonDown()) this.mouse.right = true;
      else this.mouse.down = true;
      this.mouse.x = point.x;
      this.mouse.y = point.y;
    }
  }

  private handlePointerMove(pointer: Phaser.Input.Pointer): void {
    const point = this.toWorld(pointer);
    if (pointer.wasTouch) {
      if (this.touch && pointer.id === this.touch.id) {
        this.touch.x = point.x;
        this.touch.y = point.y;
      }
    } else {
      this.mouse.x = point.x;
      this.mouse.y = point.y;
    }
  }

  private handlePointerUp(pointer: Phaser.Input.Pointer): void {
    if (pointer.wasTouch) {
      if (this.touch && pointer.id === this.touch.id) this.touch = null;
      else if (this.touch) this.touch.second = false;
    } else {
      this.mouse.down = false;
      this.mouse.right = false;
    }
  }

  private pollPad(): void {
    if (this.frozen()) {
      this.shell.consumePress(0, "hint");
      this.shell.consumePress(0, "levels");
      return;
    }
    if (this.shell.consumePress(0, "hint")) this.toggleHint();
    if (this.shell.consumePress(0, "levels")) this.openLevels();
  }

  private readControls(): Controls {
    const left =
      this.keys.has("ArrowLeft") || this.keys.has("KeyA") || this.shell.isControlDown(0, "left");
    const right =
      this.keys.has("ArrowRight") || this.keys.has("KeyD") || this.shell.isControlDown(0, "right");
    let steer = (right ? 1 : 0) - (left ? 1 : 0);

    const kart = this.session.playerKart;
    if (steer === 0 && this.mouse.down && kart) {
      const dx = this.mouse.x - kart.x;
      const dy = this.mouse.y - kart.y;
      if (dx * dx + dy * dy > 676) {
        const delta = wrapAngle(Math.atan2(dy, dx) - kart.h);
        steer = Math.abs(delta) < 0.05 ? 0 : clamp(delta * 3, -1, 1);
      }
    } else if (steer === 0 && this.touch) {
      steer = clamp((this.touch.x - this.touch.ox) / 70, -1, 1);
    }

    const touchBrake = Boolean(
      this.touch && (this.touch.second || this.touch.y - this.touch.oy > 55),
    );
    const up =
      this.keys.has("ArrowUp") ||
      this.keys.has("KeyW") ||
      this.shell.isControlDown(0, "up") ||
      this.mouse.down ||
      Boolean(this.touch && !touchBrake);
    const down =
      this.keys.has("ArrowDown") ||
      this.keys.has("KeyS") ||
      this.keys.has("Space") ||
      this.shell.isControlDown(0, "down") ||
      this.mouse.right ||
      touchBrake;
    return { up, down, steer };
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawStatic(force = false): void {
    const layer = this.staticLayer;
    if (!layer) return;
    const track = this.session.track;
    const key = `${track.id}|${track.m}`;
    if (!force && key === this.trackKey) return;
    this.trackKey = key;
    layer.removeAll(true);

    const graphics = this.add.graphics();
    layer.add(graphics);
    graphics.fillStyle(BOARD_BG, 1);
    graphics.fillRect(0, 0, VIEW_W, VIEW_H);

    const tracePath = (): void => {
      const first = track.pts[0];
      if (!first) return;
      graphics.beginPath();
      graphics.moveTo(first.x, first.y);
      for (let i = 1; i < track.m; i += 1) {
        const point = track.pts[i];
        if (point) graphics.lineTo(point.x, point.y);
      }
      graphics.closePath();
    };

    graphics.lineStyle(HALF * 2 + 6, TRACK_EDGE, 1);
    tracePath();
    graphics.strokePath();
    graphics.lineStyle(HALF * 2, TRACK_FILL, 1);
    tracePath();
    graphics.strokePath();

    // Curbs only on sharp corners, alternating red/white every other sample.
    for (let i = 0; i < track.m; i += 2) {
      if ((track.curv[i] ?? 0) < 0.0075) continue;
      const point = track.pts[i];
      const tangent = track.tan[i];
      if (!point || !tangent) continue;
      const nx = -tangent.y;
      const ny = tangent.x;
      const segment = track.seg[i] ?? 0;
      graphics.lineStyle(6, (i >> 1) % 2 ? 0xdc2626 : 0xe8ecf2, 1);
      for (const side of [-1, 1]) {
        const ox = point.x + nx * side * (HALF + 2);
        const oy = point.y + ny * side * (HALF + 2);
        graphics.lineBetween(
          ox - tangent.x * segment,
          oy - tangent.y * segment,
          ox + tangent.x * segment,
          oy + tangent.y * segment,
        );
      }
    }

    // Dashed centre line.
    graphics.lineStyle(2, CENTER_LINE, 0.16);
    for (let s = 0; s < track.L; s += 38) {
      const a = pointAt(track, s);
      const b = pointAt(track, Math.min(s + 16, track.L));
      graphics.lineBetween(a.x, a.y, b.x, b.y);
    }

    this.drawPitLane(graphics, track);
    this.drawArrows(graphics, track);
    this.drawStartLine(graphics, track);
  }

  private drawPitLane(graphics: Phaser.GameObjects.Graphics, track: Track): void {
    const inner: { x: number; y: number }[] = [];
    const outer: { x: number; y: number }[] = [];
    const offsetIn = HALF + 5;
    const offsetOut = offsetIn + 18;
    for (let s = -200; s <= 80; s += 4) {
      const point = pointAt(track, s);
      inner.push({ x: point.x + point.nx * offsetIn, y: point.y + point.ny * offsetIn });
      outer.push({ x: point.x + point.nx * offsetOut, y: point.y + point.ny * offsetOut });
    }
    const first = inner[0];
    if (!first) return;
    graphics.fillStyle(PIT_FILL, 1);
    graphics.beginPath();
    graphics.moveTo(first.x, first.y);
    for (const point of inner) graphics.lineTo(point.x, point.y);
    for (let i = outer.length - 1; i >= 0; i -= 1) {
      const point = outer[i];
      if (point) graphics.lineTo(point.x, point.y);
    }
    graphics.closePath();
    graphics.fillPath();

    graphics.lineStyle(2, PIT_EDGE, 1);
    graphics.beginPath();
    inner.forEach((point, index) => (index ? graphics.lineTo(point.x, point.y) : graphics.moveTo(point.x, point.y)));
    graphics.strokePath();

    graphics.lineStyle(2, PIT_MARK, 1);
    for (let s = -200; s < 80; s += 18) {
      const a = pointAt(track, s);
      const b = pointAt(track, Math.min(s + 10, 80));
      graphics.lineBetween(
        a.x + a.nx * offsetOut,
        a.y + a.ny * offsetOut,
        b.x + b.nx * offsetOut,
        b.y + b.ny * offsetOut,
      );
    }

    graphics.lineStyle(1.5, 0x94a3b8, 1);
    for (let s = -176; s < 68; s += 24) {
      const point = pointAt(track, s);
      graphics.lineBetween(
        point.x + point.nx * offsetIn,
        point.y + point.ny * offsetIn,
        point.x + point.nx * offsetOut,
        point.y + point.ny * offsetOut,
      );
    }

    for (const [s, label] of [
      [-165, "PIT IN"],
      [45, "PIT OUT"],
    ] as const) {
      const point = pointAt(track, s);
      let angle = Math.atan2(point.ty, point.tx);
      if (angle > Math.PI / 2 || angle < -Math.PI / 2) angle += Math.PI;
      const text = this.add
        .text(
          point.x + point.nx * (offsetIn + 9),
          point.y + point.ny * (offsetIn + 9),
          label,
          {
            fontFamily: "system-ui, sans-serif",
            fontStyle: "bold",
            fontSize: "9px",
            color: "#f0b357",
          },
        )
        .setOrigin(0.5)
        .setRotation(angle);
      this.staticLayer?.add(text);
    }
  }

  private drawArrows(graphics: Phaser.GameObjects.Graphics, track: Track): void {
    graphics.fillStyle(ARROW, 0.55);
    for (let s = track.L / 20; s < track.L; s += track.L / 10) {
      const point = pointAt(track, s);
      graphics.save();
      graphics.translateCanvas(point.x, point.y);
      graphics.rotateCanvas(Math.atan2(point.ty, point.tx));
      graphics.beginPath();
      graphics.moveTo(11, 0);
      graphics.lineTo(-5, -6.5);
      graphics.lineTo(-1.5, 0);
      graphics.lineTo(-5, 6.5);
      graphics.closePath();
      graphics.fillPath();
      graphics.restore();
    }
  }

  private drawStartLine(graphics: Phaser.GameObjects.Graphics, track: Track): void {
    const point = pointAt(track, 0);
    graphics.save();
    graphics.translateCanvas(point.x, point.y);
    graphics.rotateCanvas(Math.atan2(point.ty, point.tx));
    for (let col = 0; col < 2; col += 1) {
      for (let row = 0; row < 8; row += 1) {
        graphics.fillStyle((col + row) % 2 ? 0x12161d : 0xeef2f7, 1);
        graphics.fillRect(-10 + col * 10, -HALF + row * 10, 10, 10);
      }
    }
    graphics.restore();
  }

  private drawDynamic(time: number): void {
    const graphics = this.dynamicLayer;
    if (!graphics) return;
    graphics.clear();

    if (this.session.hintOn && this.session.phase !== "over") this.drawHint(graphics);
    else this.hintLabel?.setVisible(false);

    const pulse = 0.9 + 0.1 * Math.sin(time / 260);
    this.session.karts.forEach((kart, index) => {
      const mine = index === 0;
      if (mine) {
        graphics.fillStyle(0x7aa7ff, 0.2);
        graphics.fillCircle(kart.x, kart.y, 25 * pulse);
        graphics.lineStyle(2.5, 0xe8f1ff, 1);
        graphics.strokeCircle(kart.x, kart.y, 22 * pulse);
      }
      this.drawKart(graphics, kart, KART_FILLS[index] ?? 0x94a3b8, mine);
    });

    const player = this.session.playerKart;
    if (player && this.youLabel) {
      this.youLabel
        .setVisible(true)
        .setPosition(clamp(player.x, 24, VIEW_W - 24), clamp(player.y - 30, 20, VIEW_H - 8));
    }
  }

  private drawKart(graphics: Phaser.GameObjects.Graphics, kart: Kart, fill: number, mine: boolean): void {
    graphics.save();
    graphics.translateCanvas(kart.x, kart.y);
    graphics.rotateCanvas(kart.h);
    graphics.fillStyle(0x000000, 0.28);
    graphics.fillEllipse(1, 3, 30, 16);
    graphics.fillStyle(0x0d1117, 1);
    for (const [wx, wy] of [
      [-11, -9],
      [-11, 6],
      [6, -9],
      [6, 6],
    ] as const) {
      graphics.fillRect(wx, wy, 6, 3);
    }
    graphics.fillStyle(fill, 1);
    graphics.fillRoundedRect(-13, -7, 26, 14, 5);
    graphics.lineStyle(mine ? 2 : 1.5, mine ? 0xe8f1ff : 0x0b0d10, 1);
    graphics.strokeRoundedRect(-13, -7, 26, 14, 5);
    graphics.fillStyle(0xffffff, 0.28);
    graphics.fillRoundedRect(8, -5, 5, 10, 2);
    graphics.fillStyle(0x0b0d10, 0.6);
    graphics.fillRoundedRect(-5, -4, 9, 8, 3);
    graphics.restore();
  }

  private drawHint(graphics: Phaser.GameObjects.Graphics): void {
    const kart = this.session.playerKart;
    if (!kart) return;
    const gate = this.session.track.gates[kart.gate] ?? this.session.track.gates[0];
    if (!gate) return;
    this.dashedLine(graphics, kart.x, kart.y, gate.x, gate.y, 8, 8, HINT, 1.5);
    graphics.lineStyle(1.5, HINT, 0.7);
    graphics.strokeCircle(gate.x, gate.y, GATE_R);
    graphics.fillStyle(HINT, 0.85);
    graphics.fillCircle(gate.x, gate.y, 4);

    const safe = safeSpeed(this.session.track, kart, PLAYER_TOP);
    if (this.hintLabel) {
      this.hintLabel
        .setVisible(true)
        .setText(`HINT · SAFE ${Math.round(safe)} · NEXT GATE ${kart.gate + 1}/10`);
    }
  }

  private dashedLine(
    graphics: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    dash: number,
    gap: number,
    color: number,
    width: number,
  ): void {
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length <= 0) return;
    const ux = (x2 - x1) / length;
    const uy = (y2 - y1) / length;
    graphics.lineStyle(width, color, 1);
    for (let travelled = 0; travelled < length; travelled += dash + gap) {
      const end = Math.min(length, travelled + dash);
      graphics.lineBetween(
        x1 + ux * travelled,
        y1 + uy * travelled,
        x1 + ux * end,
        y1 + uy * end,
      );
    }
  }

  private drawCountdown(): void {
    const text = this.countText;
    if (!text) return;
    const session = this.session;
    let value: string | null = null;
    let alpha = 1;
    if (session.phase === "count") {
      value = String(clamp(Math.ceil(session.countMs / 1000), 1, 3));
    } else if (session.phase === "race" && session.raceMs < 600) {
      value = "GO";
      alpha = 1 - session.raceMs / 600;
    }
    if (!value) {
      text.setVisible(false);
      return;
    }
    text
      .setVisible(true)
      .setText(value)
      .setAlpha(alpha)
      .setColor(value === "GO" ? "#4ade80" : "#f5f7fa");
  }

  /* ----------------------------------- HUD ----------------------------------- */

  private updateHud(): void {
    const session = this.session;
    const kart = session.playerKart;
    const laps = session.level.laps;
    this.shell.setChip("lap", `${clamp((kart?.lap ?? 0) + 1, 1, laps)}/${laps}`);
    this.shell.setChip("pos", `${session.position}/3`);
    this.shell.setChip("spd", String(Math.round(kart?.sp ?? 0)));
    this.shell.setChip("time", (session.raceMs / 1000).toFixed(1));
    this.shell.setChip(
      "level",
      session.endless ? `E${session.levelIndex - CAMPAIGN_LEVELS}` : `${session.levelIndex}/${CAMPAIGN_LEVELS}`,
    );
    this.shell.setChip("track", session.level.track.name);
    this.shell.setChip("target", `P${session.level.targetPos} · ${session.level.targetTime.toFixed(1)}s`);
    this.shell.setChip("status", this.statusText());
    const best = session.bestForLevel();
    this.shell.setChip("best", best === null ? "–" : formatSeconds(best).toUpperCase());
  }

  private statusText(): string {
    const session = this.session;
    if (session.phase === "over") return "Finished";
    if (session.phase === "count") return "Set…";
    if (this.shell.isPaused()) return "Paused";
    return session.hintOn ? "Racing · Hint" : "Racing";
  }

  /* --------------------------------- results -------------------------------- */

  private kartName(index: number): string {
    return index === 0 ? "You" : `Bot ${index}`;
  }

  private handleResult(result: CircuitResult): void {
    this.updateHud();
    this.resultPending = result;
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.time.delayedCall(RESULT_DELAY_MS, () => {
      this.resultScheduled = false;
      const pending = this.resultPending;
      this.resultPending = null;
      if (pending) this.showResult(pending);
    });
  }

  private showResult(result: CircuitResult): void {
    const title = result.cleared ? "Level Clear!" : "Try Again";
    const lines: string[] = [];
    if (result.finished) {
      lines.push(
        `Finished P${result.position} in ${formatSeconds((result.timeMs ?? 0) / 1000)} · target P${result.targetPos} in ${result.targetTime.toFixed(1)}s.`,
      );
    } else {
      const winner = result.order[0];
      const name = winner ? this.kartName(winner.kart) : "A rival";
      lines.push(`${name} crossed the line first - you finished P${result.position}.`);
    }
    if (result.best) lines.push("New best time!");
    else if (result.cheated) lines.push("Cheat run: best time and progress were not saved.");
    if (result.campaignComplete) lines.push("Campaign complete - endless levels 101+ are unlocked.");

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartRace() }];
    if (result.cleared) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Endless 101" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartRace() });
    }
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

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
    this.resultPending = null;
    this.resultScheduled = false;
  }

  private closeDialogs(): void {
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.shell.hideDialog("levels");
    this.shell.hideDialog("result");
  }
}
