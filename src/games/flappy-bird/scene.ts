/*
 * Phaser view for Flappy Bird: a portrait arcade screen inside the OS 9x
 * desktop. Rules live in logic.ts/session.ts; this file draws the framed
 * playfield, the dithered sky, pipes, the original bird and every state
 * overlay, and turns keyboard, pointer and touch-pad input into flaps.
 */
import Phaser from "phaser";
import { icon } from "../../app/components/icon";
import { h } from "../../app/dom";
import { prefersReducedMotion, settingsStore } from "../../core/stores/settings";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  ditherEllipse,
  hardShadow,
  hex,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { GameMenuData } from "../../engine/types";
import { drawBird } from "./art";
import {
  SKY_H,
  WORLD_H,
  WORLD_W,
  clamp,
  effectiveGap,
  medalFor,
  nextMedal,
  pipeRects,
  type Medal,
  type PipePair,
  type Rect,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { FlappyBirdSession, type FlapResult } from "./session";
import { createSfx, type FlapSfx } from "./sfx";

const FRAME = 6;
const HUD_INTERVAL_MS = 120;
const C = cartridge("flappy-bird");

const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  ink: VGA.black,
  paper: VGA.white,
  title: VGA.navy,
  titleInk: VGA.white,
  pipe: VGA.green,
  pipeLight: VGA.lime,
  pipeDark: MIX.deepGreen,
  ground: MIX.brown,
  groundDark: MIX.deepMaroon,
  dirtLight: MIX.brownLight,
  grass: VGA.green,
  grassLight: VGA.lime,
  reward: C.reward,
  danger: C.danger,
} as const;

interface Mood {
  top: number;
  mid: number;
  low: number;
  sun: number;
  cloud: number;
  cloudShade: number;
  skyline: number;
  window: number;
}

/* Four flat sky moods, cycled every ten campaign levels and by medal band. */
const MOODS: readonly Mood[] = [
  { top: VGA.cyan, mid: VGA.teal, low: MIX.deepTeal, sun: VGA.yellow, cloud: VGA.white, cloudShade: VGA.silver, skyline: VGA.navy, window: VGA.yellow },
  { top: VGA.cyan, mid: VGA.teal, low: VGA.navy, sun: VGA.yellow, cloud: VGA.white, cloudShade: VGA.silver, skyline: MIX.deepNavy, window: VGA.yellow },
  { top: VGA.navy, mid: VGA.maroon, low: MIX.brown, sun: VGA.yellow, cloud: VGA.silver, cloudShade: VGA.gray, skyline: MIX.deepMaroon, window: VGA.yellow },
  { top: MIX.night, mid: VGA.navy, low: MIX.deepNavy, sun: VGA.silver, cloud: VGA.gray, cloudShade: MIX.inkMuted, skyline: MIX.deepNavy, window: VGA.cyan },
];

const CLOUD_ROWS = [
  "....WWWW........",
  "..WWWWWWWW......",
  ".WWWWWWWWWWW....",
  "WWWWWWWWWWWWWW..",
  "WWWWWWWWWWWWWWW.",
  ".SSSSSSSSSSSSS..",
  "..SSSSSSSSSS....",
] as const;

const CLOUD_PALETTE: Record<string, number> = { W: VGA.white, S: VGA.silver };

/* Width / height pairs, tiled across the horizon. */
const SKYLINE: readonly (readonly [number, number])[] = [
  [18, 34],
  [10, 52],
  [24, 26],
  [14, 44],
  [20, 60],
  [12, 38],
  [26, 48],
  [16, 30],
];

interface Projection {
  s: number;
  ox: number;
  oy: number;
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
}

interface Feather {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: number;
}

function medalLabel(medal: Medal | null): string {
  return medal === "gold" ? "Gold" : medal === "silver" ? "Silver" : medal === "bronze" ? "Bronze" : "None";
}

function medalColor(medal: Medal | null): string {
  return medal === "gold" ? "#606000" : medal === "silver" ? "#404040" : medal === "bronze" ? "#804000" : "#404040";
}

export class FlappyBirdScene extends Phaser.Scene {
  readonly session: FlappyBirdSession;

  private readonly shell: GameShell;
  private readonly openMenu?: () => void;
  private readonly sfx: FlapSfx;

  private bgG: Phaser.GameObjects.Graphics | null = null;
  private worldG: Phaser.GameObjects.Graphics | null = null;
  private fxG: Phaser.GameObjects.Graphics | null = null;
  private frameG: Phaser.GameObjects.Graphics | null = null;
  private scoreText: Phaser.GameObjects.Text | null = null;
  private plateTitle: Phaser.GameObjects.Text | null = null;
  private promptText: Phaser.GameObjects.Text | null = null;

  private projection: Projection = { s: 1, ox: 0, oy: 0, frameX: 0, frameY: 0, frameW: 0, frameH: 0 };
  private padVisible = false;
  private reduceMotion = false;
  private clockMs = 0;
  private hudAccumulator = 0;
  private flashT = 0;
  private scorePopT = 0;
  private lastPassed = 0;
  private lastPhase = "";
  private feathers: Feather[] = [];
  private unsubscribeSettings: (() => void) | null = null;

  constructor(shell: GameShell, openMenu?: () => void) {
    super("flappy-bird");
    this.shell = shell;
    this.openMenu = openMenu;
    this.session = new FlappyBirdSession({
      onHud: () => this.updateHud(),
      onResult: (result) => this.showResult(result),
    });
    this.sfx = createSfx(() => !this.session.muted && settingsStore.getState().sound);
  }

  /* -------------------------------- lifecycle ------------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(hex(VGA.teal));
    this.bgG = this.add.graphics();
    this.worldG = this.add.graphics();
    this.fxG = this.add.graphics();
    this.frameG = this.add.graphics();

    this.scoreText = this.add
      .text(0, 0, "0", pixelTextStyle(32, hex(VGA.white), { family: "display" }))
      .setOrigin(0.5);
    this.plateTitle = this.add
      .text(0, 0, "FLAP.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0.5);
    this.promptText = this.add
      .text(0, 0, "SPACE / TAP", pixelTextStyle(12, hex(VGA.cyan), { bold: true }))
      .setOrigin(0.5);

    this.padVisible =
      typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
    this.shell.setPadsVisible(this.padVisible);
    this.reduceMotion = prefersReducedMotion();
    this.unsubscribeSettings = settingsStore.subscribe(() => {
      this.reduceMotion = prefersReducedMotion();
    });

    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.off("pointerdown", this.handlePointerDown, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.unsubscribeSettings?.();
      this.unsubscribeSettings = null;
    });
  }

  update(_time: number, delta: number): void {
    this.clockMs += delta;
    const dt = Math.min(0.1, delta / 1000);
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    if (!frozen) {
      if (this.shell.consumePress(0, "flap")) this.doFlap();
      this.session.advance(dt);
      this.syncEvents();
    }
    this.stepEffects(dt);
    this.render();
    this.hudAccumulator += delta;
    if (this.hudAccumulator >= HUD_INTERVAL_MS) {
      this.hudAccumulator = 0;
      this.updateHud();
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /* --------------------------------- input ---------------------------------- */

  private bindInput(): void {
    this.input.on("pointerdown", this.handlePointerDown, this);
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
  }

  private readonly handlePointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch && pointer.button !== 0) return;
    this.doFlap();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.repeat) return;
    switch (event.code) {
      case "Space":
      case "ArrowUp":
      case "KeyW":
      case "Enter":
        event.preventDefault();
        this.doFlap();
        break;
      case "KeyH":
        event.preventDefault();
        this.toggleHelp();
        break;
      case "KeyC":
        event.preventDefault();
        if (!this.shell.isDialogOpen("help")) this.toggleCheats();
        break;
      case "KeyR":
        event.preventDefault();
        if (!this.shell.isDialogOpen()) this.restartLevel();
        break;
      case "KeyM":
        event.preventDefault();
        this.toggleMute();
        break;
      default:
        break;
    }
  };

  private doFlap(): void {
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const st = this.session.state;
    if (st.phase === "over" || st.phase === "clear") return;
    this.sfx.unlock();
    if (this.session.flap()) {
      this.sfx.flap();
      this.spawnFeathers(3);
      this.updateHud();
    }
  }

  /* ------------------------------- public API ------------------------------- */

  menuData(): GameMenuData {
    return {
      eyebrow: "Arcade",
      title: "Flappy Bird",
      tagline: "One button, endless pipes. Keep the bird in the gap and chase your best.",
      badges: ["Solo"],
      stats: [
        { label: "LEVEL", value: String(this.session.unlocked) },
        { label: "BEST", value: String(this.session.bestScore) },
      ],
      actions: [
        {
          id: "campaign",
          label: `Campaign - Level ${this.session.unlocked}`,
          hint: "100 level handcrafted + endless 101+",
          primary: true,
          onSelect: () => this.startMode("campaign"),
        },
        {
          id: "endless",
          label: "Endless Run",
          hint: `Best ${this.session.bestScore} · medals at 10 / 25 / 50`,
          onSelect: () => this.startMode("endless"),
        },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.toggleHelp() },
        {
          id: "sound",
          label: `Sound: ${this.session.muted ? "Off" : "On"}`,
          keepOpen: true,
          start: false,
          onSelect: () => this.toggleMute(),
        },
        {
          id: "practice",
          label: this.session.mode === "campaign" ? "Practice level" : "Cheats",
          hint: this.session.mode === "campaign" ? "Jump to any level (no saves)" : "Local modifiers for this run",
          keepOpen: true,
          start: false,
          onSelect: () => this.toggleCheats(),
        },
      ],
      note: `Progress tersimpan otomatis · level ${this.session.unlocked} terbuka.`,
    };
  }

  restartLevel(): void {
    for (const name of ["result", "cheats", "help"]) this.shell.hideDialog(name);
    this.session.restart();
    this.resetView();
    this.updateHud();
  }

  newGame(): void {
    for (const name of ["result", "cheats", "help"]) this.shell.hideDialog(name);
    this.session.newGame();
    this.resetView();
    this.updateHud();
  }

  loadLevel(index: number): void {
    for (const name of ["result", "cheats", "help"]) this.shell.hideDialog(name);
    if (!this.session.cheatGoTo(index)) return;
    this.resetView();
    this.updateHud();
  }

  cheatLevels(): CheatLevelNav {
    const level = this.session.levelIndex;
    if (this.session.mode !== "campaign") {
      return {
        level,
        disabled: true,
        hint: "Endless Run has no level picker.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} handcrafted, 101+ generated. Jumps are practice runs.`,
      select: (next) => this.loadLevel(next),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  /* -------------------------------- dialogs --------------------------------- */

  toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play - Flappy Bird",
      wide: true,
      body: this.helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.shell.showCheats(() => {
      const st = this.session.state;
      return {
        note: `Local only. A cheated run is never saved to Best.${
          st.cheated ? " Cheats are active in this run." : ""
        }`,
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("god", "Invincible bird", st.cheats.god, () => this.session.toggleCheat("god")),
            cheatToggle("slow", "Slow scroll (55%)", st.cheats.slow, () => this.session.toggleCheat("slow")),
            cheatToggle("wide", "Wide gaps (+40 px)", st.cheats.wide, () => this.session.toggleCheat("wide")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("skip", "Skip this level", () => {
              this.shell.hideDialog("cheats");
              this.session.cheatSkip();
            }),
          ]),
        ],
      };
    });
  }

  toggleMute(): void {
    const muted = this.session.toggleMuted();
    this.shell.announce(muted ? "Sound off" : "Sound on");
    this.updateHud();
  }

  private helpBody(): HTMLElement {
    const section = (title: string, items: string[]): HTMLElement =>
      h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));
    return h(
      "div",
      {},
      section("Goal", [
        "Tap to flap. Keep the bird inside the gap between each pipe pair.",
        "Every pipe passed scores one point. Touching a pipe, the ground or the ceiling ends the run.",
      ]),
      section("Controls", [
        "Desktop: Space / ArrowUp / W / click to flap. P or Esc pause, R restart, H help, C cheats, M mute.",
        "Mobile: tap anywhere on the field or the FLAP button.",
      ]),
      section("Modes", [
        "Campaign: 100 handcrafted levels, then generated endless levels from 101.",
        "Endless Run: one life, rising speed and shrinking gaps; medals at 10, 25 and 50 pipes.",
      ]),
      section("Medals", ["Bronze 10+ · Silver 25+ · Gold 50+ (Endless Run)."]),
    );
  }

  private showResult(result: FlapResult): void {
    this.updateHud();
    const details = this.resultDetails(result);
    const actions: DialogAction[] = [];

    if (result.kind === "clear") {
      actions.push({ label: "Replay", onClick: () => this.restartLevel() });
      actions.push({
        label: result.campaignComplete ? "Continue 101+" : "Next level",
        variant: "primary",
        onClick: () => {
          this.session.next();
          this.resetView();
          this.updateHud();
        },
      });
    } else {
      actions.push({ label: "Retry", variant: "primary", onClick: () => this.restartLevel() });
    }
    if (this.openMenu) {
      actions.push({ label: "Menu", onClick: () => this.openMenu?.() });
    }

    const title =
      result.kind === "clear"
        ? result.campaignComplete
          ? "Campaign complete!"
          : `Level ${result.level} clear`
        : result.endless
          ? result.newBest
            ? "New best!"
            : "Game over"
          : "Game over";

    const lines: string[] = [];
    if (result.kind === "clear") {
      lines.push(
        result.campaignComplete
          ? "All 100 handcrafted levels cleared. Level 101+ continues with generated stages; Endless Run is in the menu."
          : "Next level unlocked.",
      );
    } else if (result.endless) {
      const next = nextMedal(result.score);
      lines.push(
        next
          ? `${next.at - result.score} more pipe(s) for the ${medalLabel(next.medal)} medal.`
          : "Gold medal earned. Keep going for a higher score.",
      );
    } else {
      lines.push(`You passed ${result.score} of ${this.session.target} pipes.`);
    }
    if (result.cheated) lines.push("Cheats were on: this run was not saved to Best.");

    this.shell.showDialog("result", {
      title,
      wide: true,
      details,
      body: h("div", {}, ...lines.map((line) => h("p", { text: line }))),
      actions,
      outcome: result.kind === "clear" ? "win" : "lose",
    });
  }

  private resultDetails(result: FlapResult): HTMLElement {
    const score = h(
      "div",
      { class: "result-summary-score" },
      h("span", { text: result.endless ? "SCORE" : "PIPES" }),
      h("strong", { text: String(result.score) }),
      result.newBest ? h("i", { text: "NEW BEST" }) : null,
    );
    const stats = h(
      "dl",
      { class: "result-stats" },
      h("dt", { text: "BEST" }),
      h("dd", { text: String(result.best) }),
      ...(result.endless
        ? [
            h("dt", { text: "MEDAL" }),
            h(
              "dd",
              {},
              h("span", { style: `color:${medalColor(result.medal)}` }, icon("medal")),
              ` ${medalLabel(result.medal)}`,
            ),
          ]
        : []),
      h("dt", { text: "LEVEL" }),
      h("dd", { text: result.endless ? "Endless" : `${result.level}/${CAMPAIGN_LEVELS}` }),
    );
    return h("div", { class: "result-summary" }, score, stats);
  }

  /* --------------------------------- layout --------------------------------- */

  private layout(): void {
    const { width, height } = this.scale;
    const margin = 8;
    const padReserve = this.padVisible ? Math.min(120, height * 0.2) : 0;
    const availW = Math.max(80, width - margin * 2);
    const availH = Math.max(120, height - margin * 2 - padReserve);
    const s = clamp(
      Math.min(availW / (WORLD_W + FRAME * 2), availH / (WORLD_H + FRAME * 2)),
      0.35,
      4,
    );
    const frameW = Math.round(WORLD_W * s) + FRAME * 2;
    const frameH = Math.round(WORLD_H * s) + FRAME * 2;
    const frameX = Math.round((width - frameW) / 2);
    const frameY = Math.round((height - padReserve - frameH) / 2);
    this.projection = {
      s,
      ox: frameX + FRAME,
      oy: frameY + FRAME,
      frameX,
      frameY,
      frameW,
      frameH,
    };

    const scoreSize = s < 0.7 ? 16 : s < 1 ? 24 : s < 1.6 ? 32 : 40;
    this.scoreText?.setFontSize(scoreSize).setPosition(this.px(WORLD_W / 2), this.py(24));
    this.plateTitle?.setPosition(this.px(WORLD_W / 2), this.py(338));
    this.promptText?.setPosition(this.px(WORLD_W / 2), this.py(372));
  }

  private px(x: number): number {
    return this.projection.ox + Math.round(x * this.projection.s);
  }

  private py(y: number): number {
    return this.projection.oy + Math.round(y * this.projection.s);
  }

  private pw(w: number): number {
    return Math.max(1, Math.round(w * this.projection.s));
  }

  private ph(value: number): number {
    return Math.max(1, Math.round(value * this.projection.s));
  }

  /* -------------------------------- rendering ------------------------------- */

  private render(): void {
    this.drawBackground();
    this.drawWorld();
    this.drawFx();
    this.drawTexts();
    // The chrome ring paints last so any prop that runs past the playfield
    // edge is hidden by the frame instead of leaking onto the desktop.
    this.paintFrame();
  }

  private moodIndex(): number {
    const st = this.session.state;
    if (this.session.mode === "endless") {
      if (st.passed >= 50) return 3;
      if (st.passed >= 25) return 2;
      if (st.passed >= 10) return 1;
      return 0;
    }
    return Math.floor((this.session.levelIndex - 1) / 10) % MOODS.length;
  }

  private drawBackground(): void {
    const g = this.bgG;
    if (!g) return;
    g.clear();
    this.paintSky(g);
    this.paintGround(g);
    // Painted after the playfield so props that run past its edge are covered
    // by the desktop instead of leaking outside the frame.
    this.paintDesktop(g);
  }

  private paintDesktop(g: Phaser.GameObjects.Graphics): void {
    const p = this.projection;
    const { width, height } = this.scale;
    pixelRect(g, 0, 0, width, p.frameY, COL.desktop);
    pixelRect(g, 0, p.frameY + p.frameH, width, height - (p.frameY + p.frameH), COL.desktop);
    pixelRect(g, 0, p.frameY, p.frameX, p.frameH, COL.desktop);
    pixelRect(g, p.frameX + p.frameW, p.frameY, width - (p.frameX + p.frameW), p.frameH, COL.desktop);
    ditherFill(g, 0, 0, width, 10, COL.desktop, COL.desktopDeep, DITHER.check50, 2);
    ditherFill(g, 0, height - 10, width, 10, COL.desktop, COL.desktopDeep, DITHER.check50, 2);
  }

  private paintFrame(): void {
    const g = this.frameG;
    if (!g) return;
    g.clear();
    const p = this.projection;
    const t = FRAME;

    // Hard shadow as two outer strips only: a full offset rect would show
    // through the playfield, because the bezel is a ring.
    pixelRect(g, p.frameX + p.frameW, p.frameY + 3, 3, p.frameH, COL.ink);
    pixelRect(g, p.frameX + 3, p.frameY + p.frameH, p.frameW, 3, COL.ink);

    // The bezel is a ring, not a filled panel: the playfield underneath stays
    // visible. Only the four frame strips are silver.
    pixelRect(g, p.frameX, p.frameY, p.frameW, t, COL.chrome);
    pixelRect(g, p.frameX, p.frameY + p.frameH - t, p.frameW, t, COL.chrome);
    pixelRect(g, p.frameX, p.frameY, t, p.frameH, COL.chrome);
    pixelRect(g, p.frameX + p.frameW - t, p.frameY, t, p.frameH, COL.chrome);

    // Raised bevel on the outer edge, sunken well against the playfield.
    pixelRect(g, p.frameX, p.frameY, p.frameW, 2, COL.chromeLight);
    pixelRect(g, p.frameX, p.frameY, 2, p.frameH, COL.chromeLight);
    pixelRect(g, p.frameX, p.frameY + p.frameH - 2, p.frameW, 2, COL.chromeDark);
    pixelRect(g, p.frameX + p.frameW - 2, p.frameY, 2, p.frameH, COL.chromeDark);

    bevelRect(g, p.ox - 2, p.oy - 2, this.pw(WORLD_W) + 4, this.ph(WORLD_H) + 4, {
      raised: false,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
  }

  private paintSky(g: Phaser.GameObjects.Graphics): void {
    const mood = MOODS[this.moodIndex()] ?? MOODS[0]!;
    const x = this.px(0);
    const y = this.py(0);
    const w = this.pw(WORLD_W);
    const groundTop = this.py(SKY_H);
    const skyH = Math.max(2, groundTop - y);
    const topH = Math.round(skyH * 0.46);
    const midH = Math.round(skyH * 0.32);

    pixelRect(g, x, y, w, topH, mood.top);
    pixelRect(g, x, y + topH, w, midH, mood.mid);
    pixelRect(g, x, y + topH + midH, w, skyH - topH - midH, mood.low);
    ditherFill(g, x, y + topH - 3, w, 6, mood.top, mood.mid, DITHER.check50, 2);
    ditherFill(g, x, y + topH + midH - 3, w, 6, mood.mid, mood.low, DITHER.check50, 2);

    this.paintSun(g, mood);
    this.paintClouds(g, mood);
    this.paintSkyline(g, mood, groundTop);
  }

  private paintSun(g: Phaser.GameObjects.Graphics, mood: Mood): void {
    const cx = this.px(WORLD_W * 0.76);
    const cy = this.py(SKY_H * 0.16);
    const r = Math.max(8, Math.round(18 * this.projection.s));
    ditherEllipse(g, cx, cy, r + 8, r + 8, mood.sun, { cellX: 4, cellY: 2 });
    pixelEllipse(g, cx, cy, r, r, mood.sun);
    if (mood === MOODS[3]) {
      pixelEllipse(g, cx - 4, cy - 3, 3, 3, MIX.inkMuted);
      pixelEllipse(g, cx + 5, cy + 4, 2, 2, MIX.inkMuted);
    }
  }

  private paintClouds(g: Phaser.GameObjects.Graphics, mood: Mood): void {
    const palette: Record<string, number> = { ...CLOUD_PALETTE, W: mood.cloud, S: mood.cloudShade };
    const scale = Math.max(1, Math.round(this.projection.s * 2));
    const scroll = this.session.state.scroll;
    const layers = [
      { factor: 0.2, y: SKY_H * 0.22, tile: 190 },
      { factor: 0.38, y: SKY_H * 0.36, tile: 230 },
    ];
    for (const layer of layers) {
      const off = (scroll * layer.factor) % layer.tile;
      for (let i = -1; i <= 3; i += 1) {
        const cx = i * layer.tile + 60 - off;
        if (cx < -40 || cx > WORLD_W + 40) continue;
        stampSprite(g, CLOUD_ROWS, palette, this.px(cx), this.py(layer.y), scale);
      }
    }
  }

  private paintSkyline(g: Phaser.GameObjects.Graphics, mood: Mood, groundTop: number): void {
    const tile = SKYLINE.reduce((sum, [w]) => sum + w, 0);
    const off = (this.session.state.scroll * 0.45) % tile;
    for (let rep = -1; rep <= Math.ceil(WORLD_W / tile) + 1; rep += 1) {
      let cursor = rep * tile - off;
      for (const [bw, bh] of SKYLINE) {
        const x = cursor;
        cursor += bw;
        if (x + bw < 0 || x > WORLD_W) continue;
        const top = groundTop - this.ph(bh);
        pixelRect(g, this.px(x), top, this.pw(bw), this.ph(bh), mood.skyline);
        const cols = Math.max(1, Math.floor(bw / 7));
        const rows = Math.max(1, Math.floor(bh / 9));
        for (let c = 0; c < cols; c += 1) {
          for (let r = 0; r < rows; r += 1) {
            if ((c + r) % 4 !== 0) continue;
            pixelRect(
              g,
              this.px(x + 3 + c * 7),
              top + 4 + this.ph(r * 9),
              Math.max(1, this.pw(2)),
              Math.max(1, this.ph(2)),
              mood.window,
            );
          }
        }
      }
    }
  }

  private paintGround(g: Phaser.GameObjects.Graphics): void {
    const x = this.px(0);
    const top = this.py(SKY_H);
    const bottom = this.py(WORLD_H);
    const w = this.pw(WORLD_W);
    const h = Math.max(2, bottom - top);
    pixelRect(g, x, top, w, h, COL.ground);

    const grassH = Math.max(2, this.ph(8));
    pixelRect(g, x, top, w, grassH, COL.grass);
    pixelRect(g, x, top, w, Math.max(1, this.ph(2)), COL.grassLight);
    ditherFill(g, x, top + Math.max(1, this.ph(4)), w, Math.max(1, this.ph(4)), COL.grass, COL.pipeDark, DITHER.check50, 2);
    pixelRect(g, x, top + grassH, w, 1, COL.ink);

    const cell = Math.max(3, Math.round(8 * this.projection.s));
    const off = Math.floor((this.session.state.scroll * this.projection.s) / cell) % 3;
    const dirtTop = top + grassH + 1;
    const rows = Math.ceil((bottom - dirtTop) / cell);
    const cols = Math.ceil(w / cell) + 1;
    // Sparse diagonal speckle instead of a full checkerboard: dirt, not a waffle.
    for (let row = 0; row < rows; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        if ((col + row * 2 + off) % 3 !== 0) continue;
        pixelRect(g, x + col * cell, dirtTop + row * cell, cell, cell, COL.groundDark);
      }
    }
    pixelRect(g, x, dirtTop, w, 1, COL.dirtLight);

    const tuft = 26;
    const toff = this.session.state.scroll % tuft;
    for (let gx = -tuft; gx < WORLD_W + tuft; gx += tuft) {
      const sx = gx - toff;
      pixelRect(g, this.px(sx), top - this.ph(3), Math.max(1, this.ph(2)), this.ph(3), COL.grassLight);
      pixelRect(g, this.px(sx + 3), top - this.ph(2), Math.max(1, this.ph(2)), this.ph(2), COL.grass);
    }
  }

  private drawWorld(): void {
    const g = this.worldG;
    if (!g) return;
    g.clear();
    for (const pipe of this.session.state.pipes) this.drawPipe(g, pipe);
    this.drawBirdEntity(g);
    this.drawFeathers(g);
  }

  private drawPipe(g: Phaser.GameObjects.Graphics, pipe: PipePair): void {
    const gap = effectiveGap(pipe, this.session.state.cheats);
    const rects = pipeRects(pipe, gap);
    this.drawPipeSection(g, rects.top, rects.topCap);
    this.drawPipeSection(g, rects.bottom, rects.bottomCap);
  }

  /** Clips a logical rect to the playfield so nothing paints onto the frame. */
  private clipRect(rect: Rect): Rect | null {
    const x = Math.max(0, rect.x);
    const y = Math.max(0, rect.y);
    const right = Math.min(WORLD_W, rect.x + rect.w);
    const bottom = Math.min(WORLD_H, rect.y + rect.h);
    if (right <= x || bottom <= y) return null;
    return { x, y, w: right - x, h: bottom - y };
  }

  private drawPipeSection(g: Phaser.GameObjects.Graphics, shaft: Rect, cap: Rect): void {
    const clippedShaft = this.clipRect(shaft);
    if (clippedShaft) {
      const sx = this.px(clippedShaft.x);
      const sy = this.py(clippedShaft.y);
      const sw = this.pw(clippedShaft.w);
      const sh = this.ph(clippedShaft.h);
      if (sh > 0) {
        pixelRect(g, sx, sy, sw, sh, COL.pipe);
        pixelRect(g, sx, sy, Math.max(1, this.pw(4)), sh, COL.pipeLight);
        pixelRect(g, sx + sw - Math.max(1, this.pw(6)), sy, Math.max(1, this.pw(6)), sh, COL.pipeDark);
        pixelRect(g, sx, sy, 1, sh, COL.ink);
        pixelRect(g, sx + sw - 1, sy, 1, sh, COL.ink);
      }
    }

    const clippedCap = this.clipRect(cap);
    if (!clippedCap) return;
    const cx = this.px(clippedCap.x);
    const cy = this.py(clippedCap.y);
    const cw = this.pw(clippedCap.w);
    const ch = this.ph(clippedCap.h);
    pixelRect(g, cx - 1, cy - 1, cw + 2, ch + 2, COL.ink);
    bevelRect(g, cx, cy, cw, ch, {
      fill: COL.pipe,
      light: COL.pipeLight,
      dark: COL.pipeDark,
      thickness: 2,
    });
    const rivet = Math.max(1, Math.round(2 * this.projection.s));
    pixelRect(g, cx + 3, cy + Math.floor(ch / 2) - 1, rivet, rivet, COL.chromeLight);
    pixelRect(g, cx + cw - 3 - rivet, cy + Math.floor(ch / 2) - 1, rivet, rivet, COL.chrome);
  }

  private drawBirdEntity(g: Phaser.GameObjects.Graphics): void {
    const st = this.session.state;
    const scale = Math.max(1, Math.round(this.projection.s * 1.8));
    const tilt = st.bird.tilt === "up" ? -1 : st.bird.tilt === "dive" ? 1 : 0;
    drawBird(g, this.px(108), this.py(st.bird.y), scale, st.bird.wing, tilt, st.phase === "over");
  }

  private drawFeathers(g: Phaser.GameObjects.Graphics): void {
    const size = Math.max(1, Math.round(2 * this.projection.s));
    for (const feather of this.feathers) {
      pixelRect(g, this.px(feather.x), this.py(feather.y), size, size, feather.color);
    }
  }

  private drawFx(): void {
    const g = this.fxG;
    if (!g) return;
    g.clear();
    const st = this.session.state;

    wellRect(
      g,
      this.px(WORLD_W / 2 - 40),
      this.py(10),
      this.pw(80),
      this.ph(28),
      MIX.deepNavy,
      { light: COL.chromeLight, dark: COL.chromeDark, thickness: 1 },
    );

    if (st.phase === "ready") {
      const x = this.px(60);
      const y = this.py(330);
      const w = this.pw(240);
      const hgt = this.ph(64);
      hardShadow(g, x, y, w, hgt, 2);
      bevelRect(g, x, y, w, hgt, {
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, w - 4, this.ph(14), COL.title);
      wellRect(g, x + 4, y + this.ph(18), w - 8, hgt - this.ph(22), MIX.deepNavy, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 1,
      });
    }

    if (this.flashT > 0) {
      ditherFill(
        g,
        this.px(0),
        this.py(0),
        this.pw(WORLD_W),
        this.ph(SKY_H),
        VGA.white,
        VGA.cyan,
        DITHER.check50,
        2,
      );
    }
  }

  private drawTexts(): void {
    const st = this.session.state;
    this.scoreText
      ?.setText(String(st.passed))
      .setPosition(this.px(WORLD_W / 2), this.py(24) + (this.scorePopT > 0 ? -2 : 0))
      .setAlpha(st.phase === "ready" ? 0.65 : 1);

    const ready = st.phase === "ready";
    this.plateTitle?.setVisible(ready);
    this.promptText?.setVisible(ready);
    if (ready) {
      const blink = this.reduceMotion || Math.floor(this.clockMs / 530) % 2 === 0;
      this.promptText?.setAlpha(blink ? 1 : 0.35);
    }
  }

  /* -------------------------------- effects --------------------------------- */

  private syncEvents(): void {
    const st = this.session.state;
    if (st.passed > this.lastPassed) {
      this.lastPassed = st.passed;
      this.sfx.score();
      this.scorePopT = 0.14;
    }
    if (st.phase !== this.lastPhase) {
      if (st.phase === "over") {
        this.sfx.hit();
        this.flashT = 0.12;
        this.spawnFeathers(8);
      } else if (st.phase === "clear") {
        this.sfx.medal();
        this.flashT = 0.07;
      }
      this.lastPhase = st.phase;
    }
  }

  private spawnFeathers(count: number): void {
    const st = this.session.state;
    for (let index = 0; index < count; index += 1) {
      this.feathers.push({
        x: 108 - 6 + index,
        y: st.bird.y + (index - count / 2) * 2,
        vx: -26 - index * 6,
        vy: -50 + index * 12,
        life: 0.42,
        color: index % 2 === 0 ? VGA.yellow : VGA.white,
      });
    }
    if (this.feathers.length > 60) this.feathers.splice(0, this.feathers.length - 60);
  }

  private stepEffects(dt: number): void {
    for (let index = this.feathers.length - 1; index >= 0; index -= 1) {
      const feather = this.feathers[index];
      if (!feather) continue;
      feather.life -= dt;
      feather.x += feather.vx * dt;
      feather.y += feather.vy * dt;
      feather.vy += 240 * dt;
      if (feather.life <= 0) this.feathers.splice(index, 1);
    }
    this.flashT = Math.max(0, this.flashT - dt);
    this.scorePopT = Math.max(0, this.scorePopT - dt);
  }

  private resetView(): void {
    this.feathers = [];
    this.flashT = 0;
    this.scorePopT = 0;
    this.lastPassed = 0;
    this.lastPhase = "";
  }

  private startMode(mode: "campaign" | "endless"): void {
    for (const name of ["result", "cheats", "help"]) this.shell.hideDialog(name);
    this.session.start(mode, mode === "campaign" ? this.session.unlocked : 101);
    this.resetView();
    this.updateHud();
  }

  /* ---------------------------------- HUD ----------------------------------- */

  private statusText(): string {
    const st = this.session.state;
    if (this.shell.isPaused()) return "Paused";
    if (st.phase === "ready") return "Ready";
    if (st.phase === "clear") return "Level clear";
    if (st.phase === "over") return "Game over";
    return "Flying";
  }

  private updateHud(): void {
    const st = this.session.state;
    const endless = this.session.mode === "endless";
    this.shell.setChip("level", endless ? "ENDLESS" : String(this.session.levelIndex));
    this.shell.setChip("score", String(st.passed));
    this.shell.setChip("best", String(this.session.bestScore));
    this.shell.setChipVisible("medal", endless);
    this.shell.setChip("medal", endless ? medalLabel(medalFor(st.passed)) : "-");
    this.shell.setChip("status", this.statusText());
  }
}
