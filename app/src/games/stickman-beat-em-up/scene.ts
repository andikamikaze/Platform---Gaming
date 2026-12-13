/*
 * Phaser view for Stickman Beat 'Em Up. All rules, combat, waves and the
 * campaign live in logic.ts/levels.ts/session.ts; this file ports the legacy
 * canvas renderer (city skyline, stickmen, gates, crates, apples, rocks,
 * particles, boss bar) to Phaser graphics and turns keyboard, pointer and
 * touch-pad input into one InputState.
 */
import Phaser from "phaser";
import { h } from "../../app/dom";
import { createAudioContext } from "../../core/audio/unlock";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COMBO_NEED,
  FOE_TYPES,
  GROUND_Y,
  P_COLORS,
  VIEW_H,
  VIEW_W,
  WEAPONS,
  clamp,
  type CheatAction,
  type CheatKey,
  type FoeKind,
  type FoeState,
  type InputState,
  type PlayerState,
  type SimEvent,
  type WeaponKey,
} from "./logic";
import { CAMPAIGN_LEVELS, levelName } from "./levels";
import { BeatEmUpSession, type BeatEmUpResult } from "./session";

const HUD_INTERVAL_MS = 120;
const MAX_PARTS = 260;

/* Palette ported from the legacy stylesheet/canvas. */
const SKY_TOP = 0x0a0f24;
const SKY_BOTTOM = 0x15223f;
const GROUND_FILL = 0x141f3a;
const GROUND_LINE = 0x2e4370;
const GROUND_TILE = 0x1d2c50;
const FAR_BUILDING = 0x0d1730;
const MID_BUILDING = 0x121e3c;
const LAMP_POLE = 0x22335c;
const LAMP_LIGHT = 0xfbbf24;
const GATE_COL = 0xfb7185;
const GATE_OPEN = 0x34d399;
const CRATE_DARK = 0x3b2a18;
const CRATE_EDGE = 0x8a5a2b;
const APPLE_RED = 0xef4444;
const APPLE_LEAF = 0x22c55e;
const ROCK_FILL = 0xa8a29e;

type PartKind = "spark" | "dust" | "shard" | "ring" | "corpse" | "confetti";

interface Part {
  kind: PartKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: string;
  r: number;
  r1: number;
  rot: number;
  vr: number;
  ft: FoeKind;
  dir: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  t: number;
  life: number;
}

interface FighterDraw {
  x: number;
  y: number;
  dir: number;
  scale: number;
  color: string;
  atk?: { id: string; t: number; dur: number } | null;
  wind?: boolean;
  hurt?: boolean;
  down?: boolean;
  downRot?: number;
  alpha?: number;
  moving?: boolean;
  walk?: number;
  air?: boolean;
  weapon?: WeaponKey | null;
  crown?: boolean;
  t?: number;
}

export interface BeatEmUpSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
  onLevels: () => void;
}

function hexColor(css: string): number {
  return Number.parseInt(css.replace("#", ""), 16) || 0xffffff;
}

function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function part(partial: Partial<Part> & { kind: PartKind }): Part {
  const base: Part = {
    kind: partial.kind,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    t: 0,
    life: 0.4,
    color: "#e2e8f0",
    r: 0,
    r1: 0,
    rot: 0,
    vr: 0,
    ft: "punk",
    dir: 1,
  };
  return Object.assign(base, partial);
}

/* ------------------------------ tiny synth ------------------------------- */

type SfxKind =
  | "hit"
  | "ko"
  | "hurt"
  | "down"
  | "jump"
  | "pickup"
  | "apple"
  | "break"
  | "special"
  | "ready"
  | "gate"
  | "charge"
  | "throw"
  | "start"
  | "win"
  | "lose";

/** WebAudio port of the legacy `tone`/`sfx` pair; silent when audio is blocked. */
class Synth {
  enabled = true;
  private ctx: AudioContext | null = null;

  private tone(f0: number, f1: number, dur: number, type: OscillatorType, vol: number, when = 0): void {
    if (!this.enabled) return;
    try {
      this.ctx ??= createAudioContext();
      const ctx = this.ctx;
      if (!ctx) return;
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      const t0 = ctx.currentTime + when;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, t0);
      if (f1) osc.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      /* audio blocked: stay silent */
    }
  }

  sfx(kind: SfxKind): void {
    if (kind === "hit") this.tone(200, 90, 0.07, "square", 0.06);
    else if (kind === "ko") this.tone(300, 60, 0.18, "sawtooth", 0.07);
    else if (kind === "hurt") this.tone(140, 60, 0.2, "sawtooth", 0.08);
    else if (kind === "down") this.tone(220, 40, 0.5, "sawtooth", 0.09);
    else if (kind === "jump") this.tone(240, 420, 0.12, "triangle", 0.05);
    else if (kind === "pickup") {
      this.tone(520, 760, 0.1, "triangle", 0.06);
      this.tone(760, 1040, 0.1, "triangle", 0.05, 0.08);
    } else if (kind === "apple") this.tone(620, 880, 0.12, "triangle", 0.06);
    else if (kind === "break") this.tone(180, 70, 0.15, "square", 0.06);
    else if (kind === "special") {
      this.tone(160, 640, 0.25, "sawtooth", 0.08);
      this.tone(80, 40, 0.3, "square", 0.07);
    } else if (kind === "ready") this.tone(660, 990, 0.14, "triangle", 0.06);
    else if (kind === "gate") {
      this.tone(440, 660, 0.12, "triangle", 0.06);
      this.tone(660, 880, 0.14, "triangle", 0.06, 0.1);
    } else if (kind === "charge") this.tone(90, 180, 0.3, "sawtooth", 0.07);
    else if (kind === "throw") this.tone(360, 200, 0.08, "triangle", 0.04);
    else if (kind === "start") {
      this.tone(330, 495, 0.12, "triangle", 0.06);
      this.tone(495, 660, 0.14, "triangle", 0.06, 0.1);
    } else if (kind === "win") {
      [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.18, "triangle", 0.07, i * 0.12));
    } else if (kind === "lose") {
      [330, 262, 196, 131].forEach((f, i) => this.tone(f, f * 0.9, 0.22, "sawtooth", 0.06, i * 0.15));
    }
  }

  close(): void {
    if (!this.ctx) return;
    void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }
}

/* --------------------------------- scene --------------------------------- */

/** Stickman Beat 'Em Up Phaser scene; state lives in BeatEmUpSession. */
export class StickmanBeatEmUpScene extends Phaser.Scene {
  readonly session: BeatEmUpSession;

  private readonly shell: GameShell;
  private readonly hooks: BeatEmUpSceneHooks;
  private readonly synth = new Synth();

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private bannerSub: Phaser.GameObjects.Text | null = null;
  private bossLabel: Phaser.GameObjects.Text | null = null;
  private downLabel: Phaser.GameObjects.Text | null = null;
  private readonly floaterTexts: Phaser.GameObjects.Text[] = [];

  private projection = { s: 1, ox: 0, oy: 0 };
  private camX = 0;
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;
  private hurtFlash = 0;
  private hitStop = 0;
  private clockMs = 0;
  private hudAcc = 0;
  private padVisible = false;
  private muted = false;

  private parts: Part[] = [];
  private floaters: Floater[] = [];
  private gateAnim = new Map<number, number>();
  private banner = { title: "", sub: "", until: 0 };

  private readonly keys = new Set<string>();
  private attackHeld = false;
  private specialPulse = false;
  private pending = { jump: false, special: false };

  constructor(shell: GameShell, hooks: BeatEmUpSceneHooks) {
    super("stickman-beat-em-up");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new BeatEmUpSession({
      onHud: () => this.updateHud(),
      onEnd: (result) => this.showResult(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(SKY_TOP);
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();

    const style = { fontFamily: "system-ui, sans-serif", fontStyle: "bold", color: "#e2e8f0" } as const;
    this.bannerText = this.add.text(0, 0, "", { ...style, fontSize: "26px" }).setOrigin(0.5, 0.5).setAlpha(0);
    this.bannerSub = this.add
      .text(0, 0, "", { ...style, fontSize: "11px", color: "#9aa4b5" })
      .setOrigin(0.5, 0.5)
      .setAlpha(0);
    this.bossLabel = this.add
      .text(0, 0, "K I N G P I N", { ...style, fontSize: "10px", color: "#fda4af" })
      .setOrigin(0.5, 0.5)
      .setVisible(false);
    this.downLabel = this.add
      .text(0, 0, "DOWN", { ...style, fontSize: "9px", color: "#94a3b8" })
      .setOrigin(0.5, 1)
      .setVisible(false);
    for (let i = 0; i < 16; i += 1) {
      this.floaterTexts.push(this.add.text(0, 0, "", { ...style, fontSize: "12px" }).setOrigin(0.5, 1).setAlpha(0));
    }

    this.padVisible = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
    this.resetView();
    this.bindInput();
    this.updateHud();
    this.openReadyDialog();

    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.off("pointerup", this.handlePointerUp, this);
      this.input.off("pointerupoutside", this.handlePointerUp, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
      this.synth.close();
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    if (this.session.phase === "ready" && !this.shell.isPaused() && !this.shell.isDialogOpen()) {
      this.openReadyDialog();
    }
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      const effective = this.hitStop > 0 ? 0 : dt;
      this.hitStop = Math.max(0, this.hitStop - dt);
      this.session.advance(effective, this.playerInput());
      this.handleEvents(this.session.takeEvents());
    } else {
      this.session.takeEvents();
      this.pending.jump = false;
      this.pending.special = false;
      this.specialPulse = false;
      for (const control of ["left", "right", "up", "down", "jump", "attack", "special"]) {
        this.shell.consumePress(0, control);
      }
    }
    this.updateCamera(dt);
    this.stepEffects(dt);
    this.render();
    this.updateBanner();
    this.hudAcc += delta;
    if (this.hudAcc >= HUD_INTERVAL_MS) {
      this.hudAcc = 0;
      this.updateHud();
    }
  }

  /* ------------------------------ public API ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.keys.clear();
      this.attackHeld = false;
      this.specialPulse = false;
    }
  }

  restartLevel(): void {
    this.closeDialogs();
    this.session.restart();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  nextLevel(): void {
    this.closeDialogs();
    this.session.next();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  previousLevel(): void {
    this.closeDialogs();
    this.session.previous();
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  loadLevel(index: number): void {
    this.closeDialogs();
    if (this.session.goTo(index)) {
      this.resetView();
      this.handleEvents(this.session.takeEvents());
    }
  }

  /** Restarts the stage from scratch while keeping the active cheat toggles. */
  reseedStage(): void {
    this.session.restartStage(true);
    this.resetView();
    this.handleEvents(this.session.takeEvents());
  }

  toggleCheat(key: CheatKey): void {
    this.session.toggleCheat(key);
    this.updateHud();
  }

  cheatAction(action: CheatAction): void {
    this.session.cheatAction(action);
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  private resetView(): void {
    this.parts = [];
    this.floaters = [];
    this.gateAnim.clear();
    this.shake = 0;
    this.hurtFlash = 0;
    this.banner = { title: "", sub: "", until: 0 };
    this.camX = this.cameraTarget();
  }

  private cameraTarget(): number {
    const S = this.session.state;
    const alive = S.players.filter((p) => !p.down);
    const focus = alive.length ? alive.reduce((sum, p) => sum + p.x, 0) / alive.length : (S.players[0]?.x ?? 0);
    const lead = alive[0]?.dir ?? 1;
    return clamp(focus - VIEW_W * 0.45 + lead * 40, 0, Math.max(0, S.world - VIEW_W));
  }

  /* -------------------------------- input -------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.on("pointerup", this.handlePointerUp, this);
    this.input.on("pointerupoutside", this.handlePointerUp, this);
    this.input.mouse?.disableContextMenu();
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
    window.addEventListener("blur", this.handleBlur);
  }

  private readonly handleBlur = (): void => {
    this.keys.clear();
    this.attackHeld = false;
    this.specialPulse = false;
  };

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (this.session.phase !== "play") return;
    if (pointer.rightButtonDown()) this.specialPulse = true;
    else this.attackHeld = true;
  };

  private readonly handlePointerUp = (): void => {
    this.attackHeld = false;
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    this.keys.add(event.code);
    if (event.repeat) return;
    switch (event.code) {
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        return;
      case "KeyC":
        event.preventDefault();
        this.toggleCheats();
        return;
      case "KeyM":
        this.muted = !this.muted;
        this.synth.enabled = !this.muted;
        return;
      case "KeyB":
        event.preventDefault();
        this.togglePad();
        return;
      case "KeyR":
        if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
          event.preventDefault();
          this.restartLevel();
        }
        return;
      case "Enter": {
        if (this.shell.isDialogOpen("ready")) {
          event.preventDefault();
          this.startRun();
        } else if (this.shell.isDialogOpen("result")) {
          event.preventDefault();
          if (this.session.phase === "win") this.nextLevel();
          else this.restartLevel();
        }
        return;
      }
      case "KeyW":
      case "ArrowUp":
      case "Space":
        event.preventDefault();
        this.pending.jump = true;
        return;
      case "KeyK":
      case "KeyX":
        event.preventDefault();
        this.pending.special = true;
        return;
      default:
        return;
    }
  };

  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };

  private playerInput(): InputState {
    const held = (code: string): boolean => this.keys.has(code);
    const padJump = this.shell.consumePress(0, "jump");
    const padUp = this.shell.consumePress(0, "up");
    const padSpecial = this.shell.consumePress(0, "special");
    const jump = this.pending.jump || padJump || padUp;
    const special = this.pending.special || this.specialPulse || padSpecial;
    this.pending.jump = false;
    this.pending.special = false;
    this.specialPulse = false;
    return {
      l: held("KeyA") || held("ArrowLeft") || this.shell.isControlDown(0, "left"),
      r: held("KeyD") || held("ArrowRight") || this.shell.isControlDown(0, "right"),
      j: jump,
      a: held("KeyJ") || held("KeyZ") || this.attackHeld || this.shell.isControlDown(0, "attack"),
      s: special,
    };
  }

  private togglePad(): void {
    this.padVisible = !this.padVisible;
    this.shell.setPadsVisible(this.padVisible);
    this.layout();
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

  private closeDialogs(): void {
    for (const name of ["ready", "help", "cheats", "levels", "result"]) this.shell.hideDialog(name);
  }

  /* -------------------------------- dialogs ------------------------------- */

  private openReadyDialog(): void {
    if (this.shell.isDialogOpen("ready")) return;
    const session = this.session;
    const S = session.state;
    const level = session.level;
    const first =
      S.firstStrike === "players"
        ? "Coin toss: you strike first (+25% damage for 3s)."
        : "Coin toss: the gang ambushes you - defend!";
    const rules = [
      "Move & jump to the gate. Knock out every foe in the block to open it.",
      "Hold ATTACK to auto-chain a 3-hit combo. Attack in the air = flying kick.",
      `Land ${COMBO_NEED} hits to charge the SPECIAL - a spin blast that hits both sides.`,
      'Watch the "!" - attacks are telegraphed. Jump or step away, then punish.',
    ];
    this.shell.showDialog("ready", {
      title: `LEVEL ${session.levelIndex} \u00b7 ${level.name.toUpperCase()}`,
      wide: true,
      body: h(
        "div",
        {},
        h("p", {
          class: "shell-cheat-note",
          text: `${level.areas.length} blocks \u00b7 par ${S.par}s \u00b7 KO target ${level.target.ko}. ${first}`,
        }),
        h("ul", {}, rules.map((line) => h("li", { text: line }))),
        h("p", {
          class: "shell-cheat-note",
          text: `Best score ${session.bestScore} \u00b7 clears ${session.clears}. Cheats disable best-score saving.`,
        }),
      ),
      actions: [
        {
          label: session.endless ? "Start endless" : "START",
          variant: "primary",
          onClick: () => this.startRun(),
        },
      ],
    });
  }

  private startRun(): void {
    this.shell.hideDialog("ready");
    this.synth.sfx("start");
    this.session.start();
    this.handleEvents(this.session.takeEvents());
    this.updateHud();
  }

  private showResult(result: BeatEmUpResult): void {
    this.updateHud();
    const actions: DialogAction[] = [];
    if (result.won) {
      actions.push({
        label: result.level >= CAMPAIGN_LEVELS ? "Enter endless" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    actions.push({ label: "Choose level", onClick: () => this.hooks.onLevels() });

    const lines: string[] = [];
    if (result.won) {
      lines.push(
        `Level ${result.level} \u00b7 ${result.name} cleared in ${result.timeSec.toFixed(1)}s (par ${result.par}s) \u00b7 KO ${result.kos}.`,
      );
      if (result.parHit) lines.push("TARGET BEATEN! You cleared under par.");
      lines.push(
        result.level === CAMPAIGN_LEVELS
          ? "Endless 101+ unlocked."
          : result.endless
            ? "Endless continues."
            : `Next: LEVEL ${result.level + 1} \u00b7 ${levelName(result.level + 1)}.`,
      );
    } else {
      lines.push(`The gang dropped you in block ${this.session.state.areaIdx + 1} of level ${result.level}.`);
      lines.push("Apples and specials help a lot.");
    }
    if (result.cheated) lines.push("Cheats used - best score not saved.");
    else if (result.newBest) lines.push(`New best score: ${result.bestScore}!`);

    const stats = h(
      "div",
      { class: "shell-stats" },
      h("div", { class: "shell-stat" }, h("b", { text: "Score" }), h("span", { text: String(result.score) })),
      h("div", { class: "shell-stat" }, h("b", { text: "Best" }), h("span", { text: String(result.bestScore) })),
      h("div", { class: "shell-stat" }, h("b", { text: "KO" }), h("span", { text: String(result.kos) })),
    );

    this.shell.showDialog("result", {
      title: result.won ? (result.endless ? "Endless clear" : "Kingpin dethroned") : "Knocked out",
      wide: true,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line })), stats),
      actions,
    });
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = Math.max(1, this.scale.width);
    const height = Math.max(1, this.scale.height);
    const margin = 6;
    const padReserve = this.padVisible ? Math.min(170, height * 0.3) : 0;
    const availW = Math.max(120, width - margin * 2);
    const availH = Math.max(140, height - margin * 2 - padReserve);
    const s = clamp(Math.min(availW / VIEW_W, availH / VIEW_H), 0.1, 3);
    this.projection = { s, ox: (width - VIEW_W * s) / 2, oy: margin + (availH - VIEW_H * s) / 2 };
    this.camX = clamp(this.camX, 0, Math.max(0, this.session.state.world - VIEW_W));
  }

  /** Stage pixel for a world x (camera applied). */
  private sx(x: number): number {
    return this.projection.ox + (x - this.camX) * this.projection.s + this.shakeX;
  }

  /** Stage pixel for a world y. */
  private sy(y: number): number {
    return this.projection.oy + y * this.projection.s + this.shakeY;
  }

  /** Stage pixel for a fixed view-space x (background layers). */
  private vx(x: number): number {
    return this.projection.ox + x * this.projection.s;
  }

  /** Stage pixel for a fixed view-space y. */
  private vy(y: number): number {
    return this.projection.oy + y * this.projection.s;
  }

  /* -------------------------------- camera -------------------------------- */

  private updateCamera(dt: number): void {
    const target = this.cameraTarget();
    if (Math.abs(target - this.camX) > 900) this.camX = target;
    else this.camX += (target - this.camX) * (1 - Math.exp(-dt * 6));
    this.shake *= Math.exp(-dt * 7);
    if (this.shake < 0.05) this.shake = 0;
    this.shakeX = Math.sin(this.clockMs * 0.12) * this.shake;
    this.shakeY = Math.cos(this.clockMs * 0.15) * this.shake * 0.6;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
  }

  /* -------------------------------- events -------------------------------- */

  private handleEvents(events: readonly SimEvent[]): void {
    for (const event of events) this.handleEvent(event);
  }

  private handleEvent(event: SimEvent): void {
    if (event.type === "hit") {
      this.sparks(event.x ?? 0, event.y ?? 0, event.kill ? "#fde047" : "#fca5a5", event.kill ? 10 : 6);
      this.addTxt(event.x ?? 0, (event.y ?? 0) - 14, String(event.dmg ?? 0), event.boss ? "#fbbf24" : "#e2e8f0", 12);
      this.shake = Math.min(10, this.shake + (event.kill ? 4 : 1.6));
      if (event.kill) this.hitStop = Math.max(this.hitStop, 0.05);
      this.synth.sfx(event.kill ? "ko" : "hit");
    } else if (event.type === "ko") {
      this.parts.push(part({ kind: "corpse", x: event.x ?? 0, y: GROUND_Y, ft: event.ft ?? "punk", dir: hash01(event.x ?? 0) < 0.5 ? -1 : 1, life: 0.9 }));
      this.addTxt(event.x ?? 0, GROUND_Y - 84, `+${event.score ?? 0}`, "#fbbf24", 12);
    } else if (event.type === "special") {
      this.ring(event.x ?? 0, event.y ?? 0, "#22d3ee", 95);
      this.sparks(event.x ?? 0, event.y ?? 0, "#22d3ee", 14);
      this.shake = Math.min(12, this.shake + 7);
      this.hitStop = Math.max(this.hitStop, 0.07);
      this.synth.sfx("special");
    } else if (event.type === "hurt") {
      this.hurtFlash = 0.22;
      this.shake = Math.min(10, this.shake + 3.5);
      this.addTxt(event.x ?? 0, GROUND_Y - 90, `-${event.dmg ?? 0}`, "#fb7185", 13);
      this.synth.sfx("hurt");
    } else if (event.type === "down") {
      this.addTxt(event.x ?? 0, GROUND_Y - 96, "DOWN!", "#fb7185", 15);
      this.synth.sfx("down");
    } else if (event.type === "revive") {
      this.addTxt(event.x ?? 0, GROUND_Y - 96, "REVIVED", "#34d399", 13);
      this.synth.sfx("pickup");
    } else if (event.type === "crate") {
      this.shards(event.x ?? 0, GROUND_Y - 16, "#b9854f");
      this.addTxt(event.x ?? 0, GROUND_Y - 58, (WEAPONS[event.w ?? "bat"].label).toUpperCase(), "#22d3ee", 12);
      this.synth.sfx("pickup");
    } else if (event.type === "apple") {
      this.sparks(event.x ?? 0, GROUND_Y - 30, "#4ade80", 6);
      this.addTxt(event.x ?? 0, GROUND_Y - 58, "+30", "#4ade80", 12);
      this.synth.sfx("apple");
    } else if (event.type === "break") {
      this.shards(event.x ?? 0, GROUND_Y - 46, "#94a3b8");
      this.addTxt(event.x ?? 0, GROUND_Y - 70, "BROKE", "#94a3b8", 11);
      this.synth.sfx("break");
    } else if (event.type === "gate") {
      this.gateAnim.set(event.idx ?? 0, 0);
      this.showBanner("BLOCK CLEAR", "GO - the gate is open");
      this.synth.sfx("gate");
    } else if (event.type === "area") {
      this.showBanner(`BLOCK ${(event.idx ?? 0) + 1}`, String(event.name ?? "").toUpperCase());
    } else if (event.type === "ready") {
      this.addTxt(event.x ?? 0, GROUND_Y - 100, "SPECIAL READY", "#22d3ee", 13);
      this.synth.sfx("ready");
    } else if (event.type === "jump") {
      this.dust(event.x ?? 0, GROUND_Y);
      this.synth.sfx("jump");
    } else if (event.type === "land") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "charge") {
      this.shake = Math.min(10, this.shake + 3);
      this.synth.sfx("charge");
    } else if (event.type === "bossStun") {
      this.addTxt(event.x ?? 0, GROUND_Y - 110, "PUNISH!", "#fbbf24", 14);
    } else if (event.type === "sweep") {
      this.ring(event.x ?? 0, event.y ?? 0, "#f43f5e", 100);
      this.shake = Math.min(10, this.shake + 4);
    } else if (event.type === "throw") {
      this.synth.sfx("throw");
    } else if (event.type === "rockland") {
      this.dust(event.x ?? 0, GROUND_Y);
    } else if (event.type === "first") {
      const players = event.who === "players";
      this.showBanner(players ? "YOU STRIKE FIRST" : "GANG AMBUSH!", players ? "+25% damage for 3 seconds" : "They move first - defend!");
    } else if (event.type === "win") {
      this.confetti();
      this.synth.sfx("win");
    } else if (event.type === "lose") {
      this.synth.sfx("lose");
    }
  }

  /* ------------------------------- effects -------------------------------- */

  private sparks(x: number, y: number, color: string, n: number): void {
    for (let i = 0; i < n; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 120 + Math.random() * 220;
      this.parts.push(
        part({ kind: "spark", x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.3, color }),
      );
    }
  }

  private dust(x: number, y: number): void {
    for (let i = 0; i < 4; i += 1) {
      this.parts.push(
        part({
          kind: "dust",
          x: x + (Math.random() * 16 - 8),
          y: y - 2,
          vx: Math.random() * 60 - 30,
          vy: -20 - Math.random() * 40,
          r: 3 + Math.random() * 3,
          life: 0.4,
          color: "#94a3b8",
        }),
      );
    }
  }

  private shards(x: number, y: number, color: string): void {
    for (let i = 0; i < 8; i += 1) {
      this.parts.push(
        part({
          kind: "shard",
          x,
          y,
          vx: Math.random() * 240 - 120,
          vy: -80 - Math.random() * 160,
          rot: Math.random() * 7,
          vr: Math.random() * 12 - 6,
          life: 0.6,
          color,
        }),
      );
    }
  }

  private ring(x: number, y: number, color: string, r1: number): void {
    this.parts.push(part({ kind: "ring", x, y, r1, life: 0.35, color }));
  }

  private confetti(): void {
    const colors = ["#22d3ee", "#a3e635", "#fbbf24", "#fb7185", "#a78bfa"];
    for (let i = 0; i < 50; i += 1) {
      this.parts.push(
        part({
          kind: "confetti",
          x: this.camX + Math.random() * VIEW_W,
          y: -10 - Math.random() * 60,
          vx: Math.random() * 80 - 40,
          vy: 60 + Math.random() * 120,
          rot: Math.random() * 7,
          vr: Math.random() * 8 - 4,
          life: 2.2,
          color: colors[i % colors.length] ?? "#22d3ee",
        }),
      );
    }
  }

  private addTxt(x: number, y: number, text: string, color: string, size: number): void {
    this.floaters.push({ x, y, text, color, size, t: 0, life: 0.8 });
  }

  private stepEffects(dt: number): void {
    for (const p of this.parts) {
      p.t += dt;
      if (p.kind === "spark") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.9;
        p.vy *= 0.9;
      } else if (p.kind === "dust") {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      } else if (p.kind === "shard" || p.kind === "confetti") {
        p.vy += (p.kind === "shard" ? 700 : 260) * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vr * dt;
      }
    }
    this.parts = this.parts.filter((p) => p.t < p.life);
    if (this.parts.length > MAX_PARTS) this.parts.splice(0, this.parts.length - MAX_PARTS);
    for (const f of this.floaters) {
      f.t += dt;
      f.y -= 30 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.t < f.life);
    for (const [key, value] of this.gateAnim) this.gateAnim.set(key, value + dt);
  }

  private showBanner(title: string, sub: string): void {
    this.banner = { title, sub, until: this.clockMs + 2000 };
    this.bannerText?.setText(title).setAlpha(1);
    this.bannerSub?.setText(sub).setAlpha(1);
  }

  private updateBanner(): void {
    const remaining = this.banner.until - this.clockMs;
    const alpha = remaining <= 0 ? 0 : remaining < 400 ? remaining / 400 : 1;
    this.bannerText?.setAlpha(alpha).setPosition(this.vx(VIEW_W / 2), this.vy(VIEW_H * 0.13));
    this.bannerSub?.setAlpha(alpha * 0.9).setPosition(this.vx(VIEW_W / 2), this.vy(VIEW_H * 0.13) + 24);
  }

  /* ------------------------------- rendering ------------------------------ */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawEffects();
    this.renderFloaters();
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    const s = this.projection.s;
    const width = this.scale.width;
    const height = this.scale.height;
    g.clear();
    g.fillGradientStyle(SKY_TOP, SKY_TOP, SKY_BOTTOM, SKY_BOTTOM, 1);
    g.fillRect(0, 0, width, height);

    // Stars with a slow parallax and twinkle.
    const now = this.clockMs / 1000;
    for (let i = 0; i < 64; i += 1) {
      const sx = (((hash01(i) * 2400 - this.camX * 0.05) % VIEW_W) + VIEW_W) % VIEW_W;
      g.fillStyle(0xcbd5e1, 0.2 + 0.4 * Math.abs(Math.sin(now * 1.3 + i)));
      g.fillRect(this.vx(sx), this.vy(hash01(i + 77) * 170), 1.6 * s, 1.6 * s);
    }

    // Crescent moon.
    const moonX = this.vx(VIEW_W - 150 - this.camX * 0.02);
    const moonY = this.vy(72);
    g.fillStyle(0xe2e8f0, 1);
    g.fillCircle(moonX, moonY, 20 * s);
    g.fillStyle(SKY_TOP, 1);
    g.fillCircle(moonX - 8 * s, moonY - 6 * s, 17 * s);

    this.bgLayer(0.22, 150, FAR_BUILDING, 90, 120, false);
    this.bgLayer(0.55, 190, MID_BUILDING, 120, 150, true);

    // Street lamps.
    const groundY = this.sy(GROUND_Y);
    for (let k = Math.floor(this.camX / 320); k <= Math.ceil((this.camX + VIEW_W) / 320); k += 1) {
      const lx = this.vx(k * 320 + 160 - this.camX);
      g.lineStyle(3 * s, LAMP_POLE, 1);
      g.lineBetween(lx, groundY, lx, groundY - 118 * s);
      g.lineBetween(lx, groundY - 118 * s, lx + 14 * s, groundY - 118 * s);
      g.fillStyle(LAMP_LIGHT, 1);
      g.fillCircle(lx + 16 * s, groundY - 116 * s, 3.4 * s);
      g.fillStyle(LAMP_LIGHT, 0.08);
      g.fillCircle(lx + 16 * s, groundY - 4 * s, 80 * s);
    }

    // Ground slab.
    g.fillStyle(GROUND_FILL, 1);
    g.fillRect(-14, groundY, width + 28, height - groundY + 14);
    g.lineStyle(2 * s, GROUND_LINE, 1);
    g.lineBetween(-14, groundY, width + 14, groundY);
    g.fillStyle(GROUND_TILE, 1);
    for (let k = Math.floor(this.camX / 90); k <= Math.ceil((this.camX + VIEW_W) / 90); k += 1) {
      g.fillRect(this.vx(k * 90 - this.camX), groundY + 26 * s, 34 * s, 3 * s);
    }
  }

  private bgLayer(
    parallax: number,
    step: number,
    color: number,
    hMin: number,
    hVar: number,
    windows: boolean,
  ): void {
    const g = this.bgG;
    if (!g) return;
    const s = this.projection.s;
    const off = this.camX * parallax;
    const k0 = Math.floor(off / step) - 1;
    const k1 = Math.ceil((off + VIEW_W) / step) + 1;
    const groundY = this.sy(GROUND_Y);
    for (let k = k0; k <= k1; k += 1) {
      const bx = k * step - off;
      const bh = hMin + hash01(k * 3.7) * hVar;
      const screenX = this.vx(bx);
      const screenW = (step - 26) * s;
      g.fillStyle(color, 1);
      g.fillRect(screenX, groundY - bh * s, screenW, bh * s);
      if (!windows) continue;
      for (let wy = 0; wy < 4; wy += 1) {
        for (let wx = 0; wx < 3; wx += 1) {
          const lit = hash01(k * 13.1 + wy * 3 + wx);
          if (lit < 0.45) continue;
          const wyY = groundY - bh * s + (16 + wy * 30) * s;
          if (wyY + 14 * s > groundY - 6 * s) continue;
          g.fillStyle(lit > 0.8 ? 0xfbbf24 : 0x2e426e, lit > 0.8 ? 0.28 : 0.55);
          g.fillRect(screenX + (16 + wx * 34) * s, wyY, 12 * s, 14 * s);
        }
      }
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    const S = this.session.state;
    const L = this.session.level;
    const s = this.projection.s;

    // Gates between blocks.
    for (let i = 0; i < L.areas.length - 1; i += 1) {
      const area = L.areas[i];
      if (!area) continue;
      const gx = this.sx(area.x1 - 56);
      if (gx < -90 || gx > this.scale.width + 90) continue;
      const open = !!S.cleared[i];
      const animValue = this.gateAnim.get(i);
      const anim = animValue !== undefined ? clamp(animValue / 0.6, 0, 1) : open ? 1 : 0;
      const color = open ? GATE_OPEN : GATE_COL;
      const groundY = this.sy(GROUND_Y);
      g.fillStyle(0x1b2a4d, 1);
      g.lineStyle(2 * s, color, 1);
      g.fillRect(gx, groundY - 88 * s, 8 * s, 88 * s);
      g.strokeRect(gx, groundY - 88 * s, 8 * s, 88 * s);
      g.fillRect(gx + 46 * s, groundY - 88 * s, 8 * s, 88 * s);
      g.strokeRect(gx + 46 * s, groundY - 88 * s, 8 * s, 88 * s);
      for (let bar = 0; bar < 3; bar += 1) {
        const alpha = open ? 1 - anim : 0.55 + 0.35 * Math.sin(this.clockMs / 250 + bar);
        if (alpha <= 0.01) continue;
        g.fillStyle(color, alpha);
        g.fillRect(gx + 8 * s, groundY - (70 - bar * 24) * s, 38 * s, 4 * s);
      }
      if (open && i === S.areaIdx) {
        const px = gx + 66 * s + Math.sin(this.clockMs / 200) * 4 * s;
        g.fillStyle(GATE_OPEN, 0.5 + 0.5 * Math.abs(Math.sin(this.clockMs / 200)));
        for (let c = 0; c < 2; c += 1) {
          g.fillTriangle(px + c * 14 * s, groundY - 54 * s, px + (c * 14 + 10) * s, groundY - 46 * s, px + c * 14 * s, groundY - 38 * s);
        }
      }
    }

    // Crates.
    for (const crate of S.crates) {
      if (crate.taken) continue;
      const x = this.sx(crate.x);
      if (x < -40 || x > this.scale.width + 40) continue;
      const groundY = this.sy(GROUND_Y);
      g.fillStyle(CRATE_DARK, 1);
      g.lineStyle(2 * s, CRATE_EDGE, 1);
      g.fillRect(x - 15 * s, groundY - 25 * s, 30 * s, 25 * s);
      g.strokeRect(x - 15 * s, groundY - 25 * s, 30 * s, 25 * s);
      g.lineBetween(x - 15 * s, groundY - 25 * s, x + 15 * s, groundY);
      // Weapon icon: bat/pipe are wooden, knife/sword steel.
      const steel = crate.w === "sword" || crate.w === "knife";
      const iconLength = crate.w === "sword" ? 11 : crate.w === "knife" ? 6 : 9;
      g.lineStyle((crate.w === "pipe" ? 4 : 3) * s, steel ? 0xdbe4f0 : 0xd9b38c, 1);
      g.lineBetween(x - iconLength * s, groundY - 12 * s, x + iconLength * s, groundY - 23 * s);
    }

    // Apples.
    for (const apple of S.apples) {
      if (apple.taken) continue;
      const x = this.sx(apple.x);
      if (x < -30 || x > this.scale.width + 30) continue;
      const groundY = this.sy(GROUND_Y);
      const bob = Math.sin(S.t * 3 + apple.x * 0.05) * 2.5 * s;
      g.fillStyle(APPLE_RED, 1);
      g.lineStyle(1.5 * s, 0xfca5a5, 1);
      g.fillCircle(x, groundY - 13 * s + bob, 6.5 * s);
      g.strokeCircle(x, groundY - 13 * s + bob, 6.5 * s);
      g.lineStyle(2.5 * s, APPLE_LEAF, 1);
      g.lineBetween(x, groundY - 19 * s + bob, x + 3 * s, groundY - 24 * s + bob);
    }

    // Corpses.
    for (const p of this.parts) {
      if (p.kind !== "corpse") continue;
      const progress = p.t / p.life;
      const type = FOE_TYPES[p.ft];
      this.drawFighter(g, {
        x: this.sx(p.x),
        y: this.sy(GROUND_Y),
        dir: p.dir,
        scale: type.scale * s,
        color: type.color,
        down: true,
        downRot: Math.min(1, progress * 3) * 1.45,
        alpha: Math.max(0, 1 - progress),
        crown: p.ft === "boss",
      });
    }

    // Foes.
    for (const foe of S.foes) {
      const x = this.sx(foe.x);
      if (x < -80 || x > this.scale.width + 80) continue;
      this.drawFoe(g, foe, x);
    }

    // Players.
    for (const player of S.players) {
      const x = this.sx(player.x);
      if (x < -80 || x > this.scale.width + 80) continue;
      this.drawPlayer(g, player, x);
    }

    // Thrown rocks.
    for (const rock of S.rocks) {
      const x = this.sx(rock.x);
      if (x < -30 || x > this.scale.width + 30) continue;
      const y = this.sy(rock.y);
      g.lineStyle(2 * s, ROCK_FILL, 0.3);
      g.lineBetween(x - rock.vx * 0.03 * s, y - rock.vy * 0.03 * s, x, y);
      g.fillStyle(ROCK_FILL, 1);
      g.lineStyle(1.5 * s, 0x78716c, 1);
      g.fillCircle(x, y, 5 * s);
      g.strokeCircle(x, y, 5 * s);
    }
  }

  private drawFoe(g: Phaser.GameObjects.Graphics, foe: FoeState, x: number): void {
    const s = this.projection.s;
    const type = FOE_TYPES[foe.type];
    const groundY = this.sy(GROUND_Y);
    const wind = foe.state === "wind" || foe.state === "tele" || foe.state === "sweepWind";
    this.drawFighter(g, {
      x: x + (wind ? Math.sin(this.clockMs / 25) * 1.4 * s : 0),
      y: groundY,
      dir: foe.dir,
      scale: type.scale * s,
      color: foe.stun > 0 ? "#fbbf24" : type.color,
      walk: foe.walk,
      moving: foe.state === "charge" || (!wind && foe.state !== "stun"),
      wind,
      crown: foe.type === "boss",
      t: this.clockMs / 1000,
    });

    // HP bar.
    const barW = 26 * type.scale * s;
    const barY = groundY - 78 * type.scale * s;
    g.fillStyle(0x334155, 1);
    g.fillRect(x - barW / 2, barY, barW, 3 * s);
    g.fillStyle(hexColor(type.color), 1);
    g.fillRect(x - barW / 2, barY, barW * clamp(foe.hp / foe.maxHp, 0, 1), 3 * s);

    // Telegraph.
    if (wind) {
      const color = foe.type === "boss" ? 0xf43f5e : 0xfbbf24;
      const ey = groundY - 92 * type.scale * s + Math.sin((this.clockMs / 1000) * 20) * 2 * s;
      g.lineStyle(3 * s, color, 1);
      g.lineBetween(x, ey, x, ey + 10 * s);
      g.fillStyle(color, 1);
      g.fillCircle(x, ey + 15 * s, 2 * s);
      if (foe.type === "boss") {
        g.lineBetween(x + 8 * s, ey, x + 8 * s, ey + 10 * s);
        g.fillCircle(x + 8 * s, ey + 15 * s, 2 * s);
      }
      if (foe.state === "tele") {
        g.fillTriangle(x + foe.chargeDir * 26 * s, groundY - 60 * s, x + foe.chargeDir * 40 * s, groundY - 52 * s, x + foe.chargeDir * 26 * s, groundY - 44 * s);
      }
    }

    // Boss stun stars.
    if (foe.type === "boss" && foe.state === "stun") {
      g.fillStyle(0xfbbf24, 1);
      for (let k = 0; k < 2; k += 1) {
        const angle = (this.clockMs / 1000) * 6 + k * Math.PI;
        g.fillCircle(x + Math.cos(angle) * 13 * s, groundY - 96 * type.scale * s + Math.sin(angle) * 4 * s, 2.4 * s);
      }
    }
  }

  private drawPlayer(g: Phaser.GameObjects.Graphics, player: PlayerState, x: number): void {
    const s = this.projection.s;
    const groundY = this.sy(GROUND_Y);
    const y = this.sy(player.y);
    const now = this.clockMs / 1000;
    if (player.down) {
      this.drawFighter(g, {
        x,
        y: groundY,
        dir: player.dir,
        scale: s,
        color: "#64748b",
        down: true,
        alpha: 0.85,
      });
      this.downLabel
        ?.setVisible(true)
        .setPosition(x, groundY - 34 * s)
        .setText(this.session.state.coop ? "DOWN - clear block to revive" : "DOWN");
      return;
    }
    this.downLabel?.setVisible(false);

    const specialReady = player.combo >= COMBO_NEED || this.session.state.cheats.infSp;
    if (specialReady) {
      g.lineStyle(2 * s, hexColor(P_COLORS[player.i] ?? "#22d3ee"), 0.45 + 0.25 * Math.sin(now * 6));
      g.strokeEllipse(x, groundY + 6 * s, (32 + 4 * Math.sin(now * 6)) * s, 10 * s);
    }
    const blink = player.invuln > 0 && player.hurtT <= 0 ? 0.55 + 0.35 * Math.sin(now * 30) : 1;
    this.drawFighter(g, {
      x,
      y,
      dir: player.dir,
      walk: player.walk,
      moving: player.moving,
      air: player.y < GROUND_Y - 1,
      atk: player.atk ? { id: player.atk.id, t: player.atk.t, dur: player.atk.dur } : null,
      hurt: player.hurtT > 0,
      scale: s,
      color: player.hurtT > 0 ? "#f8fafc" : (P_COLORS[player.i] ?? "#22d3ee"),
      weapon: player.weapon ? player.weapon.key : null,
      alpha: blink,
      t: now,
    });
  }

  /** Direct port of the legacy canvas `drawFighter`. */
  private drawFighter(g: Phaser.GameObjects.Graphics, o: FighterDraw): void {
    const s = o.scale || 1;
    const d = o.dir || 1;
    const x = o.x;
    const y = o.y;
    const hip = y - 26 * s;
    const neck = y - 52 * s;
    const headC = y - 59 * s;
    const hr = 7 * s;
    const atk = o.atk;
    const q = atk ? clamp(atk.t / atk.dur, 0, 1) : 0;
    const ext = atk ? Math.sin(q * Math.PI) : 0;
    const lean = atk ? d * 4 * s * ext : o.hurt ? -d * 5 * s : 0;
    const sx = x + lean;

    const alpha = o.alpha ?? 1;
    g.save();
    if (o.down) {
      g.translateCanvas(x, y);
      g.rotateCanvas(d * (o.downRot ?? 1.45));
      g.translateCanvas(-x, -y);
    } else {
      g.fillStyle(0x000000, 0.35 * alpha);
      g.fillEllipse(x, this.sy(GROUND_Y) + 7 * s, 24 * s, 7 * s);
    }
    const color = hexColor(o.color);
    g.lineStyle(3 * s, color, alpha);
    g.strokeCircle(sx, headC, hr);
    g.lineBetween(sx, neck, x, hip);

    const air = !!o.air;
    const swing = o.moving && !air ? Math.sin((o.walk || 0) * 11) * 7 * s : 0;
    const kick = !!atk && (atk.id === "kick" || atk.id === "air");
    let k1: [number, number];
    let f1: [number, number];
    let k2: [number, number];
    let f2: [number, number];
    if (kick) {
      k1 = [x + d * (6 + 10 * ext) * s, hip + 8 * s];
      f1 = [x + d * (10 + 26 * ext) * s, hip + (air ? 10 : 4) * s - 4 * ext * s];
      k2 = [x - d * 5 * s, hip + 12 * s];
      f2 = [x - d * 7 * s, air ? hip + 20 * s : y];
    } else if (air) {
      k1 = [x + d * 7 * s, hip + 9 * s];
      f1 = [x + d * 3 * s, hip + 18 * s];
      k2 = [x - d * 4 * s, hip + 10 * s];
      f2 = [x - d * 8 * s, hip + 17 * s];
    } else {
      k1 = [x - 3 * s + swing * 0.5, hip + 13 * s];
      f1 = [x - 6 * s + swing, y];
      k2 = [x + 3 * s - swing * 0.5, hip + 13 * s];
      f2 = [x + 6 * s - swing, y];
    }
    this.limb(g, x, hip, k1, f1);
    this.limb(g, x, hip, k2, f2);

    const shx = sx;
    const shy = neck + 4 * s;
    const punch = !!atk && (atk.id === "jab" || atk.id === "cross");
    let e1: [number, number];
    let h1: [number, number];
    let e2: [number, number];
    let h2: [number, number];
    if (atk && atk.id === "special") {
      const angle = q * Math.PI * 4;
      h1 = [shx + Math.cos(angle) * 22 * s, shy + Math.sin(angle) * 10 * s];
      h2 = [shx - Math.cos(angle) * 22 * s, shy - Math.sin(angle) * 10 * s];
      e1 = [(shx + h1[0]) / 2, (shy + h1[1]) / 2];
      e2 = [(shx + h2[0]) / 2, (shy + h2[1]) / 2];
    } else if (punch) {
      h1 = [x + d * (8 + 22 * ext) * s, shy + 2 * s];
      e1 = [x + d * (4 + 10 * ext) * s, shy + 5 * s];
      h2 = [x - d * 7 * s, shy + 10 * s];
      e2 = [x - d * 9 * s, shy + 5 * s];
    } else if (o.wind) {
      const wob = Math.sin((o.t || 0) * 40) * 1.5 * s;
      h1 = [x + d * 7 * s + wob, neck - 13 * s];
      e1 = [x + d * 9 * s, neck - 2 * s];
      h2 = [x - d * 8 * s, shy + 9 * s];
      e2 = [x - d * 9 * s, shy + 4 * s];
    } else if (o.hurt) {
      h1 = [x - d * 12 * s, shy - 4 * s];
      e1 = [x - d * 6 * s, shy + 2 * s];
      h2 = [x - d * 4 * s, shy + 10 * s];
      e2 = [x - d * 8 * s, shy + 6 * s];
    } else {
      const armSwing = o.moving ? Math.sin((o.walk || 0) * 11 + Math.PI) * 5 * s : 0;
      h1 = [x + d * 8 * s + armSwing, shy + 11 * s];
      e1 = [x + d * 5 * s + armSwing * 0.5, shy + 6 * s];
      h2 = [x - d * 6 * s - armSwing, shy + 11 * s];
      e2 = [x - d * 4 * s - armSwing * 0.5, shy + 6 * s];
    }
    this.limb(g, shx, shy, e1, h1);
    this.limb(g, shx, shy, e2, h2);

    if (o.weapon) {
      const weaponLength = o.weapon === "sword" ? 26 : o.weapon === "knife" ? 12 : 18;
      g.lineStyle(4 * s, o.weapon === "sword" || o.weapon === "knife" ? 0xdbe4f0 : 0xb9854f, alpha);
      const angle = punch ? -0.15 : -0.5;
      g.lineBetween(h1[0], h1[1], h1[0] + d * weaponLength * Math.cos(angle) * s, h1[1] + weaponLength * Math.sin(angle) * s);
    }

    if (o.crown) {
      g.fillStyle(0xfde047, alpha);
      g.beginPath();
      g.moveTo(sx - 8 * s, headC - hr - 1);
      g.lineTo(sx - 6 * s, headC - hr - 8 * s);
      g.lineTo(sx - 2 * s, headC - hr - 3 * s);
      g.lineTo(sx, headC - hr - 9 * s);
      g.lineTo(sx + 2 * s, headC - hr - 3 * s);
      g.lineTo(sx + 6 * s, headC - hr - 8 * s);
      g.lineTo(sx + 8 * s, headC - hr - 1);
      g.closePath();
      g.fillPath();
    }
    g.restore();
  }

  private limb(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    elbow: [number, number],
    hand: [number, number],
  ): void {
    g.lineBetween(x, y, elbow[0], elbow[1]);
    g.lineBetween(elbow[0], elbow[1], hand[0], hand[1]);
  }

  private drawEffects(): void {
    const g = this.fxG;
    if (!g) return;
    const s = this.projection.s;
    g.clear();

    for (const p of this.parts) {
      if (p.kind === "corpse") continue;
      const progress = clamp(p.t / p.life, 0, 1);
      const alpha = Math.max(0, 1 - progress);
      const x = this.sx(p.x);
      const y = this.sy(p.y);
      if (p.kind === "spark") {
        const norm = Math.hypot(p.vx, p.vy) || 1;
        g.lineStyle(2 * s, hexColor(p.color), alpha);
        g.lineBetween(x, y, x + (p.vx / norm) * 7 * s, y + (p.vy / norm) * 7 * s);
      } else if (p.kind === "dust") {
        g.fillStyle(0x94a3b8, 0.3 * alpha);
        g.fillCircle(x, y, p.r * (1 + progress) * s);
      } else if (p.kind === "shard" || p.kind === "confetti") {
        g.save();
        g.fillStyle(hexColor(p.color), alpha);
        g.translateCanvas(x, y);
        g.rotateCanvas(p.rot);
        g.fillRect(-3 * s, -2 * s, 6 * s, 4 * s);
        g.restore();
      } else if (p.kind === "ring") {
        const eased = 1 - (1 - progress) * (1 - progress);
        g.lineStyle(3 * s, hexColor(p.color), 1 - progress);
        g.strokeCircle(x, y, (10 + (p.r1 - 10) * eased) * s);
      }
    }

    // Boss bar.
    const boss = this.session.state.foes.find((foe) => foe.type === "boss");
    if (boss) {
      const barW = 320 * s;
      const bx = this.vx((VIEW_W - 320) / 2);
      const by = this.vy(22);
      g.fillStyle(0x3f1d2b, 1);
      g.fillRect(bx, by, barW, 7 * s);
      g.fillStyle(0xf43f5e, 1);
      g.fillRect(bx, by, barW * clamp(boss.hp / boss.maxHp, 0, 1), 7 * s);
      g.lineStyle(1 * s, 0x6b2440, 1);
      g.strokeRect(bx, by, barW, 7 * s);
      this.bossLabel?.setVisible(true).setPosition(this.vx(VIEW_W / 2), this.vy(14));
    } else {
      this.bossLabel?.setVisible(false);
    }

    // Hurt flash.
    if (this.hurtFlash > 0) {
      g.fillStyle(0xf43f5e, this.hurtFlash * 0.9);
      g.fillRect(-14, -14, this.scale.width + 28, this.scale.height + 28);
    }
  }

  private renderFloaters(): void {
    for (let i = 0; i < this.floaterTexts.length; i += 1) {
      const node = this.floaterTexts[i];
      if (!node) continue;
      const floater = this.floaters[i];
      if (!floater) {
        node.setAlpha(0);
        continue;
      }
      const progress = clamp(floater.t / floater.life, 0, 1);
      node
        .setText(floater.text)
        .setPosition(this.sx(floater.x), this.sy(floater.y) - progress * 30)
        .setColor(floater.color)
        .setFontSize(floater.size)
        .setAlpha(1 - progress);
    }
  }

  /* --------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const S = this.session.state;
    const me = S.players[0];
    const cleared = S.cleared.filter(Boolean).length;
    this.shell.setChip("level", `L${S.levelNum} \u00b7 ${S.areaIdx + 1}/${S.cleared.length}`);
    this.shell.setChip("score", String(S.score));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChip("hp", `${Math.max(0, Math.ceil(me?.hp ?? 0))}/${me?.maxHp ?? 0}`);
    const combo = Math.min(COMBO_NEED, me?.combo ?? 0);
    this.shell.setChip("combo", `${"\u25cf".repeat(combo)}${"\u25cb".repeat(COMBO_NEED - combo)}`);
    this.shell.setChip("weapon", me?.weapon ? `${me.weapon.label} x${me.weapon.dur}` : "\u2014");
    this.shell.setChip("block", `${cleared}/${S.cleared.length}`);
    this.shell.setChip("ko", `${S.kos}/${this.session.level.target.ko}`);
    const phase = S.phase === "play" ? "FIGHT" : S.phase === "ready" ? "READY" : S.phase === "win" ? "CLEAR!" : "K.O.";
    this.shell.setChip("status", `${this.session.endless ? "ENDLESS" : "VS BOTS"} \u00b7 ${phase}`);
  }
}
