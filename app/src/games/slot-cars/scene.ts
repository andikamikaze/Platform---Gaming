/*
 * Phaser view for Slot Cars. Track geometry, car physics and race state live
 * in logic.ts/session.ts; this file draws the 880x520 slot track, the cars,
 * flames and overlays, and turns keyboard, pointer and touch-pad input into
 * throttle.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  CAR_COLORS,
  VIEW_H,
  VIEW_W,
  brakeDistance,
  clamp,
  nextCurve,
  pointAt,
  type BuiltTrack,
  type Car,
  type TrackSpan,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  SlotCarsSession,
  formatMs,
  type CheatKey,
  type SlotCarsResult,
  type SoundCue,
} from "./session";

const BACKGROUND = 0x0d1117;
const ROAD_OUTER = 0x1f2630;
const ROAD_MID = 0x2b3440;
const ROAD_INNER = 0x151b23;
const LANE_LINE = 0x94a3b8;
const HINT = 0xfacc15;
const PLAYER_RING = 0xfbbf24;

const HUD_INTERVAL_MS = 120;
const RESULT_DELAY_MS = 650;

export interface SlotCarsSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

/** HSL (h in degrees) to a Phaser color, matching the legacy safeColor(). */
function safeColor(safe: number): number {
  const t = clamp((safe - 80) / 120, 0, 1);
  const h = t * 130;
  const s = 0.72;
  const l = 0.52;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else [r, g, b] = [0, c, x];
  return Phaser.Display.Color.GetColor(
    Math.round((r + m) * 255),
    Math.round((g + m) * 255),
    Math.round((b + m) * 255),
  );
}

function colorOf(index: number): number {
  const hex = CAR_COLORS[index % CAR_COLORS.length] ?? "#94a3b8";
  return Number.parseInt(hex.slice(1), 16);
}

export class SlotCarsScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: SlotCarsSceneHooks;
  private readonly session: SlotCarsSession;

  private world: Phaser.GameObjects.Container | null = null;
  private staticLayer: Phaser.GameObjects.Container | null = null;
  private dynamicLayer: Phaser.GameObjects.Graphics | null = null;
  private countText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private crashText: Phaser.GameObjects.Text | null = null;

  private trackKey = "";
  private offsetX = 0;
  private offsetY = 0;
  private padVisible = false;
  private flashCrash = 0;
  private lastPlayerCrashMs = 0;
  private lastFlame = false;
  private lastFlameBeep = 0;

  private readonly keys = new Set<string>();
  private pointerGas = false;
  private hudAccumulator = 0;
  private resultPending: SlotCarsResult | null = null;
  private resultScheduled = false;

  private audioCtx: AudioContext | null = null;

  constructor(shell: GameShell, hooks: SlotCarsSceneHooks) {
    super("slot-cars");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new SlotCarsSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.handleResult(result),
      onSound: (cue) => this.playCue(cue),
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
        fontSize: "96px",
        color: "#f8fafc",
        stroke: "#0b0d10",
        strokeThickness: 9,
      })
      .setOrigin(0.5)
      .setVisible(false);
    this.hintText = this.add
      .text(12, VIEW_H - 18, "", {
        fontFamily: "monospace",
        fontStyle: "bold",
        fontSize: "11px",
        color: "#facc15",
      })
      .setOrigin(0, 0.5)
      .setVisible(false);
    this.crashText = this.add
      .text(0, 0, "DESLOT", {
        fontFamily: "system-ui, sans-serif",
        fontStyle: "bold",
        fontSize: "10px",
        color: "#fca5a5",
      })
      .setOrigin(0.5)
      .setVisible(false);

    this.world = this.add.container(0, 0, [
      this.staticLayer,
      this.dynamicLayer,
      this.countText,
      this.hintText,
      this.crashText,
    ]);

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);

    this.layout();
    this.drawStatic(true);
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();
    if (this.session.phase === "setup") this.openLevels();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(time: number, delta: number): void {
    this.pollPad();
    if (!this.frozen()) {
      this.session.setGas(this.gasHeld());
      this.session.advance(Math.min(100, delta));
    }
    this.flashCrash = Math.max(0, this.flashCrash - delta / 500);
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
    this.session.setPaused(paused);
    if (paused) {
      this.keys.clear();
      this.pointerGas = false;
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

  nextRace(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.next();
    this.updateHud();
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

  openLevels(): void {
    const session = this.session;
    const level = session.level;
    const best = session.bestForLevel();
    const curves = level.track.segments.filter((segment) => segment.type === "curve").length;
    const body = h(
      "div",
      {},
      h("p", { text: `Level ${level.id}${level.endless ? " · Endless" : ` / ${CAMPAIGN_LEVELS}`} · ${level.name}` }),
      h("p", {
        text: `${curves} curves · ${level.laps} laps · bots ${Math.round(level.bots.skill * 100)}% · deslot ${Math.round(level.bots.deslotRate * 100)}%`,
      }),
      h("p", {
        text: `Target: finish P${level.target.position} or better in ${level.target.timeSec.toFixed(1)}s.`,
      }),
      h("p", { text: best === null ? "Best: –" : `Best: ${best.toFixed(1)}s` }),
      h("p", { text: `Highest unlocked level: ${session.unlocked}` }),
    );

    const refresh = (): void => {
      this.shell.hideDialog("levels");
      this.openLevels();
    };
    const actions: DialogAction[] = [
      {
        label: "◀ Previous",
        close: false,
        onClick: () => {
          session.goTo(session.levelIndex - 1);
          this.updateHud();
          refresh();
        },
      },
      {
        label: "Next ▶",
        close: false,
        onClick: () => {
          session.goTo(session.levelIndex + 1);
          this.updateHud();
          refresh();
        },
      },
      {
        label: `Sound: ${session.soundOn ? "on" : "off"}`,
        close: false,
        onClick: () => {
          session.toggleSound();
          refresh();
        },
      },
      { label: "Start race", variant: "primary", onClick: () => this.startRace() },
    ];
    this.shell.showDialog("levels", { title: "Levels", body, actions });
  }

  /* ------------------------------- lifecycle -------------------------------- */

  private frozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private gasHeld(): boolean {
    return this.keys.has("gas") || this.pointerGas || this.shell.isControlDown(0, "gas");
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.pointerGas = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
      if (this.frozen()) return;
      this.keys.add("gas");
      event.preventDefault();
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
      case "Enter":
        event.preventDefault();
        this.primaryAction();
        break;
      default:
        break;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    if (event.code === "Space" || event.code === "ArrowUp" || event.code === "KeyW") {
      this.keys.delete("gas");
    }
  };

  private handlePointerDown(): void {
    if (this.frozen()) return;
    this.pointerGas = true;
  }

  private handlePointerUp(): void {
    this.pointerGas = false;
  }

  private primaryAction(): void {
    if (this.shell.isDialogOpen()) return;
    if (this.session.phase === "setup") this.startRace();
    else if (this.session.phase === "over") this.nextRace();
  }

  private startRace(): void {
    this.closeDialogs();
    this.cancelResult();
    this.shell.setPaused(false);
    this.session.startRace();
    this.updateHud();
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

  /* -------------------------------- layout ---------------------------------- */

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
    this.offsetX = (width - VIEW_W * scale) / 2;
    this.offsetY = (usableHeight - VIEW_H * scale) / 2;
    this.world?.setPosition(this.offsetX, this.offsetY).setScale(scale);
  }

  /* -------------------------------- rendering ------------------------------- */

  private drawStatic(force = false): void {
    const layer = this.staticLayer;
    if (!layer) return;
    const track = this.session.track;
    const key = `${this.session.level.id}|${track.m}`;
    if (!force && key === this.trackKey) return;
    this.trackKey = key;
    layer.removeAll(true);

    const graphics = this.add.graphics();
    layer.add(graphics);
    graphics.fillStyle(BACKGROUND, 1);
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

    graphics.lineStyle(78, ROAD_OUTER, 1);
    tracePath();
    graphics.strokePath();
    graphics.lineStyle(68, ROAD_MID, 1);
    tracePath();
    graphics.strokePath();
    graphics.lineStyle(60, ROAD_INNER, 1);
    tracePath();
    graphics.strokePath();

    // Lane dividers.
    graphics.lineStyle(1.5, LANE_LINE, 0.2);
    for (const offset of [-13, 0, 13]) {
      for (let i = 0; i < track.m; i += 1) {
        const p = track.pts[i];
        const q = track.pts[(i + 1) % track.m];
        if (!p || !q) continue;
        const dx = q.x - p.x;
        const dy = q.y - p.y;
        const d = Math.hypot(dx, dy) || 1;
        graphics.lineBetween(
          p.x - (dy / d) * offset,
          p.y + (dx / d) * offset,
          q.x - (dy / d) * offset,
          q.y + (dx / d) * offset,
        );
      }
    }

    // Curve segments colored by safe speed.
    for (const span of track.spans) {
      if (span.type !== "curve") continue;
      graphics.lineStyle(58, safeColor(span.safeSpeed), 0.5);
      this.traceSpan(graphics, track, span.startS, span.endS);
    }

    // Dashed center line.
    graphics.lineStyle(2, 0xffffff, 0.16);
    for (let s = 0; s < track.L; s += 38) {
      const a = pointAt(track, s);
      const b = pointAt(track, Math.min(s + 16, track.L));
      graphics.lineBetween(a.x, a.y, b.x, b.y);
    }

    // Start / finish checker.
    const start = pointAt(track, 0);
    graphics.save();
    graphics.translateCanvas(start.x, start.y);
    graphics.rotateCanvas(Math.atan2(start.ty, start.tx));
    for (let col = 0; col < 2; col += 1) {
      for (let row = 0; row < 8; row += 1) {
        graphics.fillStyle((col + row) % 2 ? 0x11151b : 0xe8eef6, 1);
        graphics.fillRect(-8 + col * 8, -32 + row * 8, 8, 8);
      }
    }
    graphics.restore();
  }

  private traceSpan(
    graphics: Phaser.GameObjects.Graphics,
    track: BuiltTrack,
    from: number,
    to: number,
  ): void {
    const steps = Math.max(2, Math.ceil((to - from) / 8));
    graphics.beginPath();
    for (let i = 0; i <= steps; i += 1) {
      const q = pointAt(track, from + ((to - from) * i) / steps);
      if (i === 0) graphics.moveTo(q.x, q.y);
      else graphics.lineTo(q.x, q.y);
    }
    graphics.strokePath();
  }

  private drawDynamic(now: number): void {
    const graphics = this.dynamicLayer;
    if (!graphics) return;
    graphics.clear();

    const session = this.session;
    const track = session.track;
    const player = session.player;

    if (player && session.phase === "race") {
      const curve = nextCurve(track, player.s);
      if (curve && curve.dist < 320) {
        graphics.lineStyle(8, 0xffffff, 0.35);
        this.traceSpan(graphics, track, curve.startS, curve.endS);
      }
      if (session.hintOn && curve) {
        const brakeAt = curve.startS - brakeDistance(player.speed, curve.safeSpeed) - 20;
        const mark = pointAt(track, brakeAt);
        graphics.lineStyle(3, HINT, 0.9);
        graphics.lineBetween(
          mark.x + mark.nx * -34,
          mark.y + mark.ny * -34,
          mark.x + mark.nx * 34,
          mark.y + mark.ny * 34,
        );
        this.hintText
          ?.setVisible(true)
          .setText(`HINT · SAFE ${Math.round(curve.safeSpeed)} · ${Math.round(curve.dist)}px`);
      } else {
        this.hintText?.setVisible(false);
      }
    } else {
      this.hintText?.setVisible(false);
    }

    for (let i = session.cars.length - 1; i >= 0; i -= 1) {
      if (i === 0) continue;
      const car = session.cars[i];
      if (car) this.drawCar(graphics, car, now);
    }
    if (player) {
      const flame = this.flameState();
      if (flame) this.drawFlames(graphics, player, flame.excess, now);
      this.drawCar(graphics, player, now);
      this.trackFlameAudio(flame, now);
      this.trackCrash(player);
    }
    this.crashText?.setVisible(Boolean(player && player.crashMs > 0));
    if (player && player.crashMs > 0) {
      const p = pointAt(track, player.s);
      this.crashText?.setPosition(p.x + p.nx * player.lane, p.y + p.ny * player.lane - 16);
    }

    if (this.flashCrash > 0) {
      graphics.fillStyle(0xef4444, this.flashCrash * 0.22);
      graphics.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  private drawCar(graphics: Phaser.GameObjects.Graphics, car: Car, now: number): void {
    const p = pointAt(this.session.track, car.s);
    const x = p.x + p.nx * car.lane;
    const y = p.y + p.ny * car.lane;
    const angle = Math.atan2(p.ty, p.tx);
    const crashing = car.crashMs > 0;
    graphics.save();
    graphics.translateCanvas(x, y);
    graphics.rotateCanvas(angle + (crashing ? Math.sin(now / 90) * 0.35 : 0));
    graphics.fillStyle(0x000000, 0.35);
    graphics.fillRoundedRect(-12, -6, 25, 13, 5);
    graphics.fillStyle(colorOf(car.i), crashing ? 0.55 : 1);
    graphics.fillRoundedRect(-12, -6, 24, 12, 5);
    graphics.lineStyle(car.isPlayer ? 2.2 : 1.2, car.isPlayer ? 0xfff7ed : 0x080c12, car.isPlayer ? 1 : 0.8);
    graphics.strokeRoundedRect(-12, -6, 24, 12, 5);
    graphics.fillStyle(0x080c12, 0.78);
    graphics.fillRoundedRect(-3, -3, 7, 6, 2);
    graphics.restore();
    if (car.isPlayer) {
      graphics.lineStyle(2, PLAYER_RING, 0.8);
      graphics.strokeCircle(x, y, 15);
    }
  }

  private flameState(): { excess: number; curve: TrackSpan & { dist: number } } | null {
    const car = this.session.cars[0];
    if (!car || this.session.phase !== "race" || car.crashMs > 0) return null;
    const curve = nextCurve(this.session.track, car.s);
    if (!curve) return null;
    const warn = brakeDistance(car.speed, curve.safeSpeed) + 80;
    if (curve.dist > warn || car.speed <= curve.safeSpeed + 1) return null;
    return {
      excess: clamp((car.speed - curve.safeSpeed) / Math.max(40, curve.safeSpeed), 0, 1.6),
      curve,
    };
  }

  private drawFlames(
    graphics: Phaser.GameObjects.Graphics,
    car: Car,
    excess: number,
    now: number,
  ): void {
    const p = pointAt(this.session.track, car.s);
    const x = p.x + p.nx * car.lane;
    const y = p.y + p.ny * car.lane;
    graphics.save();
    graphics.translateCanvas(x, y);
    graphics.rotateCanvas(Math.atan2(p.ty, p.tx));
    const base = 9 + excess * 15;
    for (let i = 0; i < 3; i += 1) {
      const flick = 0.7 + 0.3 * Math.sin(now / 55 + i * 2.1);
      const len = base * flick * (1 - i * 0.18);
      graphics.beginPath();
      graphics.moveTo(-12, -4 + i * 4);
      graphics.lineTo(-12 - len, -1.5 + i * 3);
      graphics.lineTo(-12, 1 + i * 3);
      graphics.closePath();
      graphics.fillStyle(i === 0 ? 0xfbbf24 : i === 1 ? 0xfb923c : 0xef4444, 0.9 - i * 0.18);
      graphics.fillPath();
    }
    graphics.restore();
  }

  private trackFlameAudio(
    flame: { excess: number } | null,
    now: number,
  ): void {
    if (flame && !this.lastFlame) this.beep(640, 0.06, "sawtooth", 0.03);
    if (flame && now - this.lastFlameBeep > 380) {
      this.lastFlameBeep = now;
      this.beep(600 + flame.excess * 220, 0.05, "sawtooth", 0.025);
    }
    this.lastFlame = Boolean(flame);
  }

  private trackCrash(player: Car): void {
    if (player.crashMs > this.lastPlayerCrashMs) this.flashCrash = 1;
    this.lastPlayerCrashMs = player.crashMs;
  }

  private drawCountdown(): void {
    const text = this.countText;
    if (!text) return;
    let value: string | null = null;
    let alpha = 1;
    if (this.session.phase === "count") {
      value = String(clamp(Math.ceil(this.session.countMs / 1000), 1, 3));
    } else if (this.session.phase === "race" && this.session.raceMs < 500) {
      value = "GO";
      alpha = 1 - this.session.raceMs / 500;
    }
    if (!value) {
      text.setVisible(false);
      return;
    }
    text
      .setVisible(true)
      .setText(value)
      .setAlpha(alpha)
      .setColor(value === "GO" ? "#4ade80" : "#f8fafc");
  }

  /* ----------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("level", session.levelText());
    this.shell.setChip("lap", session.lapText());
    this.shell.setChip("pos", `${session.position()}/${Math.max(1, session.cars.length)}`);
    this.shell.setChip("time", (session.raceMs / 1000).toFixed(1));
    this.shell.setChip("spd", String(Math.round(session.player?.speed ?? 0)));
    this.shell.setChip("curve", session.curveText());
    this.shell.setChip("target", session.targetText());
    this.shell.setChip("status", session.statusText());
    const best = session.bestForLevel();
    this.shell.setChip("best", best === null ? "–" : `${best.toFixed(1)}s`);
  }

  /* --------------------------------- results -------------------------------- */

  private handleResult(result: SlotCarsResult): void {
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

  private showResult(result: SlotCarsResult): void {
    const title = result.cleared ? "Level Clear!" : "Try Again";
    const lines: string[] = [];
    if (result.finished) {
      lines.push(
        `Finished P${result.position} in ${formatMs(result.timeMs)} · target P${result.targetPosition} in ${result.targetTime.toFixed(1)}s.`,
      );
    } else {
      lines.push(`Time is up - you finished P${result.position}.`);
    }
    lines.push(`${result.deslots} deslot${result.deslots === 1 ? "" : "s"}.`);
    if (result.bestLapMs !== null) lines.push(`Best lap ${formatMs(result.bestLapMs)}.`);
    if (result.best) lines.push("New best time!");
    else if (result.cheated) lines.push("Cheat run: best time and progress were not saved.");
    if (result.cleared && result.level === CAMPAIGN_LEVELS) {
      lines.push("Campaign complete - endless levels 101+ are unlocked.");
    }

    const rows = result.order.map((carIndex, position) => {
      const car = this.session.cars.find((entry) => entry.i === carIndex);
      const time = car?.fin ? formatMs(car.finMs) : "—";
      return h("p", { text: `P${position + 1} · ${this.session.carName(carIndex)} · ${time}` });
    });

    const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.restartRace() }];
    if (result.cleared) {
      actions.push({ label: "Next level", variant: "primary", onClick: () => this.nextRace() });
    } else {
      actions.push({ label: "Try again", variant: "primary", onClick: () => this.restartRace() });
    }
    actions.push({ label: "Levels", onClick: () => this.openLevels() });

    this.shell.showDialog("result", {
      title,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), ...rows),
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

  /* ---------------------------------- audio --------------------------------- */

  private beep(freq: number, duration = 0.08, type: OscillatorType = "square", gain = 0.035): void {
    if (!this.session.soundOn) return;
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.audioCtx = this.audioCtx ?? new Ctor();
      if (this.audioCtx.state === "suspended") void this.audioCtx.resume();
      const oscillator = this.audioCtx.createOscillator();
      const volume = this.audioCtx.createGain();
      oscillator.type = type;
      oscillator.frequency.value = freq;
      const now = this.audioCtx.currentTime;
      volume.gain.setValueAtTime(gain, now);
      volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(volume);
      volume.connect(this.audioCtx.destination);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.02);
    } catch {
      /* audio is optional */
    }
  }

  private playCue(cue: SoundCue): void {
    switch (cue) {
      case "count":
        this.beep(440, 0.07, "square", 0.03);
        break;
      case "green":
        this.beep(880, 0.16, "square", 0.04);
        break;
      case "crash":
        this.beep(110, 0.28, "sawtooth", 0.05);
        break;
      case "lap":
        this.beep(560, 0.08, "square", 0.03);
        break;
      case "clear":
        this.beep(990, 0.22, "triangle", 0.05);
        break;
      case "fail":
        this.beep(220, 0.22, "triangle", 0.05);
        break;
    }
  }
}
