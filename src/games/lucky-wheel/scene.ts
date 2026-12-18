/*
 * Phaser view for Lucky Wheel. Wheel rules, campaign and progress live in
 * logic.ts/levels.ts/session.ts; this file draws the wheel and side panel in
 * the shared pixel kit and turns pointer, keyboard and touch-pad input into
 * spins.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherEllipse,
  ditherPolygon,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import {
  COLLECT_KEYS,
  SEGMENT_DEGREES,
  SEGMENTS,
  SPIN_MS,
  targetShort,
  targetText,
  type CheatKey,
  type CheatOutcome,
  type WheelIcon,
} from "./logic";
import { CAMPAIGN_LEVELS, targetTypeLabel } from "./levels";
import { LuckyWheelSession, type LuckyWheelLevelResult } from "./session";

const C = cartridge("lucky-wheel");

/* Playfield, wheel and chrome, all in discrete VGA steps. */
const BACKGROUND = C.fieldDeep;
const BACKDROP = C.field;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const PAPER = VGA.white;
const INK = VGA.black;
const GOLD = C.reward;
const ACCENT = C.accent;
const SUCCESS = VGA.green;
const WEDGE_A = VGA.maroon;
const WEDGE_B = VGA.navy;
const WEDGE_JACKPOT = VGA.olive;

const TEXT = {
  white: hex(VGA.white),
  muted: hex(MIX.inkMuted),
  navy: hex(VGA.navy),
  maroon: hex(VGA.maroon),
  green: hex(SUCCESS),
  gold: hex(GOLD),
} as const;

/* 7-wide character-grid icons, stamped instead of typed so they stay chunky. */
const ICON_ART: Readonly<Record<WheelIcon, readonly string[]>> = {
  star: ["...o...", "..ooo..", "ooooooo", ".ooooo.", "..ooo..", ".oo.oo.", ".o...o."],
  candy: ["o.....o", "oo...oo", ".ooooo.", "oo...oo", "o.....o"],
  gem: [".ooooo.", "ooooooo", ".ooooo.", "..ooo..", "...o..."],
  ticket: ["ooooooo", "o.o.o.o", "ooooooo", "o.o.o.o", "ooooooo"],
  coin: [".ooooo.", "oo...oo", "o..o..o", "o.ooo.o", "o..o..o", "oo...oo", ".ooooo."],
  jackpot: ["o..o..o", "oo.o.oo", "ooooooo", ".ooooo."],
  mystery: [".ooooo.", "oo...oo", "....oo.", "...oo..", "...oo..", ".......", "...oo.."],
};

/** Two-letter captions for wheels too small to fit the full segment name. */
const COMPACT_LABELS: Readonly<Record<WheelIcon, string>> = {
  star: "ST",
  candy: "CD",
  gem: "GM",
  ticket: "TK",
  coin: "CO",
  jackpot: "JP",
  mystery: "MY",
};

const RESULT_DELAY = 420;

export interface LuckyWheelSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

interface Metrics {
  width: number;
  height: number;
  wide: boolean;
  radius: number;
  wheelX: number;
  wheelY: number;
  panelX: number;
  panelY: number;
  panelW: number;
  panelH: number;
  unit: number;
}

interface WedgeLabel {
  holder: Phaser.GameObjects.Container;
  short: Phaser.GameObjects.Text;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PanelSlots {
  coin: Box;
  goal: Box;
  banner: Box;
  spin: Box;
  prizes: Box[];
}

/** A point on a circle, snapped to the pixel grid. */
function pointAt(degrees: number, radius: number): readonly [number, number] {
  const radians = (degrees * Math.PI) / 180;
  return [Math.round(Math.cos(radians) * radius), Math.round(Math.sin(radians) * radius)];
}

/** Centre plus arc points: the scanline fill turns this into a stepped wedge. */
function wedgePoints(start: number, end: number, radius: number): Array<readonly [number, number]> {
  const points: Array<readonly [number, number]> = [[0, 0]];
  for (let angle = start; angle < end; angle += 5) points.push(pointAt(angle, radius));
  points.push(pointAt(end, radius));
  return points;
}

/** Ring sector for the dithered rim shading. */
function annulusPoints(
  start: number,
  end: number,
  inner: number,
  outer: number,
): Array<readonly [number, number]> {
  const points: Array<readonly [number, number]> = [];
  for (let angle = start; angle < end; angle += 5) points.push(pointAt(angle, outer));
  points.push(pointAt(end, outer));
  for (let angle = end; angle > start; angle -= 5) points.push(pointAt(angle, inner));
  points.push(pointAt(start, inner));
  return points;
}

export class LuckyWheelScene extends Phaser.Scene {
  readonly session: LuckyWheelSession;

  private readonly shell: GameShell;
  private readonly hooks: LuckyWheelSceneHooks;
  private readonly padsVisible: boolean;

  private ready = false;
  private spinning = false;
  private metrics: Metrics | null = null;
  private ultra = false;

  private wall: Phaser.GameObjects.TileSprite | null = null;

  private wheel: Phaser.GameObjects.Container | null = null;
  private wheelGraphics: Phaser.GameObjects.Graphics | null = null;
  private wheelHit: Phaser.GameObjects.Arc | null = null;
  private wedgeLabels: WedgeLabel[] = [];
  private pointer: Phaser.GameObjects.Graphics | null = null;

  private hub: Phaser.GameObjects.Container | null = null;
  private hubCircle: Phaser.GameObjects.Arc | null = null;
  private hubGraphics: Phaser.GameObjects.Graphics | null = null;
  private hubLabel: Phaser.GameObjects.Text | null = null;
  private hubCost: Phaser.GameObjects.Text | null = null;
  private hubRadius = 0;
  private hubEnabled = true;

  private panelG: Phaser.GameObjects.Graphics | null = null;
  private panelBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private slots: PanelSlots | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private levelText: Phaser.GameObjects.Text | null = null;
  private nameText: Phaser.GameObjects.Text | null = null;
  private coinsText: Phaser.GameObjects.Text | null = null;
  private statsText: Phaser.GameObjects.Text | null = null;
  private goalText: Phaser.GameObjects.Text | null = null;
  private bannerText: Phaser.GameObjects.Text | null = null;
  private hintText: Phaser.GameObjects.Text | null = null;
  private spinText: Phaser.GameObjects.Text | null = null;
  private spinHit: Phaser.GameObjects.Rectangle | null = null;
  private hintMessage = "";

  private spinTween: Phaser.Tweens.Tween | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, hooks: LuckyWheelSceneHooks) {
    super("lucky-wheel");
    this.shell = shell;
    this.hooks = hooks;
    this.padsVisible = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.session = new LuckyWheelSession({
      onHud: () => this.updateHud(),
      onLevelEnd: (result) => this.handleLevelEnd(result),
    });
  }

  /* -------------------------------- lifecycle ----------------------------- */

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.wall = this.add
      .tileSprite(
        0,
        0,
        Math.round(this.scale.width),
        Math.round(this.scale.height),
        patternTexture(this, "lucky-wheel-wall", BACKGROUND, BACKDROP, DITHER.check25, 4),
      )
      .setOrigin(0);
    this.drawWheelBase();
    this.createHub();
    this.createPanel();
    this.bindInput();
    this.shell.setPadsVisible(this.padsVisible);
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.spinTween?.stop();
      this.spinTween = null;
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.ready = true;
    this.layout();
    this.session.begin();
  }

  update(): void {
    if (!this.ready) return;
    if (this.shell.isPaused() || this.shell.isDialogOpen()) {
      for (const control of ["spin", "hint", "prev", "next"]) this.shell.consumePress(0, control);
      return;
    }
    if (this.shell.consumePress(0, "spin")) this.trySpin();
    if (this.shell.consumePress(0, "hint")) this.showHint();
    if (this.shell.consumePress(0, "prev")) this.prevLevel();
    if (this.shell.consumePress(0, "next")) this.nextLevel();
  }

  /* ------------------------------- public API ----------------------------- */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["spin", "hint", "prev", "next"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.restart();
    this.resetView();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelSpin();
    this.session.newGame();
    this.resetView();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.next();
    this.resetView();
  }

  prevLevel(): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.prev();
    this.resetView();
  }

  startAt(index: number): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.startAt(index);
    this.resetView();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.cancelSpin();
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.resetView();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    return {
      level: session.levelIndex,
      hint: "Jumps are practice runs: no progress or bests are saved.",
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  /** Used by the cheats dialog in index.ts. */
  applyCheat(key: CheatKey): CheatOutcome {
    if (this.shell.isDialogOpen("result")) return "blocked";
    const outcome = this.session.cheat(key);
    this.render();
    return outcome;
  }

  showHint(): void {
    if (!this.ready) return;
    this.hintMessage = this.session.hint();
    this.hintText?.setText(this.hintMessage).setAlpha(1);
    this.bannerText?.setAlpha(0);
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(3200, () => {
      this.hintTimer = null;
      this.hintMessage = "";
      this.hintText?.setText("").setAlpha(0);
      this.bannerText?.setAlpha(1);
    });
  }

  /* --------------------------------- input -------------------------------- */

  private bindInput(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on("keydown", this.handleKey, this);
    keyboard.addCapture("SPACE,ENTER");
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.repeat) return;
    const code = event.code;
    const key = event.key.toLowerCase();

    if (code === "KeyH" || key === "h") {
      event.preventDefault();
      this.toggleHelp();
      return;
    }
    if (code === "KeyC" || key === "c") {
      event.preventDefault();
      this.toggleCheats();
      return;
    }
    if ((code === "KeyP" || key === "p") && this.shell.isDialogOpen()) {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) this.shell.hideDialog("help");
      else if (this.shell.isDialogOpen("cheats")) this.shell.hideDialog("cheats");
      return;
    }
    if (code === "KeyR" || key === "r") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (code === "KeyN" || key === "n") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (code === "KeyB" || key === "b") {
      event.preventDefault();
      this.prevLevel();
      return;
    }
    if (code === "KeyK" || key === "k") {
      event.preventDefault();
      this.showHint();
      return;
    }
    if (this.shell.isPaused() || this.shell.isDialogOpen()) return;
    if (code === "Space" || code === "Enter") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.trySpin();
    }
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

  /* -------------------------------- game flow ------------------------------ */

  private trySpin(): void {
    if (!this.ready || this.spinning || this.shell.isPaused() || this.shell.isDialogOpen()) return;
    const start = this.session.startSpin();
    if (!start) return;
    this.spinning = true;
    this.render();
    this.updateHud();
    this.animateWheel(start.rotation);
  }

  private animateWheel(targetDegrees: number): void {
    if (!this.wheel) {
      this.spinning = false;
      return;
    }
    this.spinTween?.stop();
    this.spinTween = this.tweens.add({
      targets: this.wheel,
      rotation: Phaser.Math.DegToRad(targetDegrees),
      duration: SPIN_MS,
      ease: "Cubic.easeOut",
      onComplete: () => {
        this.spinTween = null;
        this.finishSpin();
      },
    });
  }

  private finishSpin(): void {
    if (!this.ready) return;
    if (this.shell.isPaused()) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(180, () => this.finishSpin());
      return;
    }
    this.spinning = false;
    this.session.resolveSpin();
    this.render();
  }

  private cancelSpin(): void {
    this.spinTween?.stop();
    this.spinTween = null;
    this.spinning = false;
  }

  private resetView(): void {
    this.wheel?.setRotation(0);
    this.hintMessage = "";
    this.hintText?.setText("").setAlpha(0);
    this.hintTimer?.remove(false);
    this.hintTimer = null;
    this.render();
  }

  private handleLevelEnd(result: LuckyWheelLevelResult): void {
    this.updateHud();
    this.time.delayedCall(RESULT_DELAY, () => this.showResult(result));
  }

  private showResult(result: LuckyWheelLevelResult): void {
    if (!this.ready) return;
    if (this.shell.isDialogOpen()) {
      this.time.delayedCall(220, () => this.showResult(result));
      return;
    }
    const title = result.cleared
      ? result.endless
        ? `Endless ${result.level - CAMPAIGN_LEVELS} Clear!`
        : result.level >= CAMPAIGN_LEVELS
          ? "Campaign Complete!"
          : `Level ${result.level} Clear!`
      : `Level ${result.level} Failed`;
    const parts = [
      result.target,
      `balance ${result.coins}`,
      `${result.spinsUsed} spins used`,
      `best balance ${result.bestCoins} \u00b7 best level ${result.bestLevel}`,
    ];
    const actions: DialogAction[] = result.cleared
      ? [
          { label: "Replay", onClick: () => this.restartLevel() },
          { label: "Next level", variant: "primary", onClick: () => this.nextLevel() },
        ]
      : [
          { label: "Retry level", variant: "primary", onClick: () => this.restartLevel() },
          { label: "Level 1", onClick: () => this.startAt(1) },
        ];
    this.shell.showDialog("result", { title, body: parts.join(" \u00b7 "), actions });
  }

  /* -------------------------------- rendering ------------------------------ */

  private drawWheelBase(): void {
    this.wheel = this.add.container(0, 0);
    this.wheelGraphics = this.add.graphics();
    this.wheel.add(this.wheelGraphics);
    this.wedgeLabels = SEGMENTS.map((segment, index) => {
      const short = this.add.text(0, 0, segment.short, pixelTextStyle(12, TEXT.white, { bold: true }));
      short.setOrigin(0.5);
      const holder = this.add.container(0, 0, [short]);
      holder.setRotation(Phaser.Math.DegToRad(index * SEGMENT_DEGREES));
      this.wheel?.add(holder);
      return { holder, short };
    });
    // Invisible disc so the whole wheel is a spin target, as the help says.
    this.wheelHit = this.add.circle(0, 0, 10, INK, 0).setInteractive({ useHandCursor: true });
    this.wheelHit.on("pointerdown", () => this.trySpin());
    this.pointer = this.add.graphics();
  }

  private createHub(): void {
    this.hubGraphics = this.add.graphics();
    // Invisible smooth arc kept as the hit target; the visible hub is pixels.
    this.hubCircle = this.add.circle(0, 0, 10, INK, 0).setInteractive({ useHandCursor: true });
    this.hubCircle.on("pointerdown", () => this.trySpin());
    this.hubLabel = this.add
      .text(0, 0, "SPIN", pixelTextStyle(16, TEXT.white, { bold: true }))
      .setOrigin(0.5);
    this.hubCost = this.add
      .text(0, 0, "-10", pixelTextStyle(12, TEXT.gold, { bold: true }))
      .setOrigin(0.5);
    this.hub = this.add.container(0, 0, [this.hubGraphics, this.hubCircle, this.hubLabel, this.hubCost]);
  }

  private hubRadiusFor(radius: number, unit: number): number {
    return Math.round(Math.max(30, Math.min(radius * 0.34, 50 * unit)));
  }

  private layoutHub(radius: number, unit: number): void {
    const metrics = this.metrics;
    if (!metrics || !this.hub || !this.hubCircle || !this.hubLabel || !this.hubCost) return;
    const hubRadius = this.hubRadiusFor(radius, unit);
    this.hubRadius = hubRadius;
    this.hub.setPosition(metrics.wheelX, metrics.wheelY);
    this.hubCircle.setRadius(hubRadius);
    // Arc.setRadius does not resize an existing hit area, so sync it by hand.
    const hitArea = this.hubCircle.input?.hitArea as { radius?: number } | undefined;
    if (hitArea && typeof hitArea.radius === "number") hitArea.radius = hubRadius;
    this.hubLabel.setFontSize(hubRadius >= 44 ? 24 : 16).setPosition(0, -Math.round(hubRadius * 0.2));
    this.hubCost.setFontSize(12).setPosition(0, Math.round(hubRadius * 0.3));
    this.drawHub();
  }

  private drawHub(): void {
    const g = this.hubGraphics;
    if (!g) return;
    g.clear();
    const r = Math.max(8, Math.round(this.hubRadius));
    const enabled = this.hubEnabled;

    pixelEllipse(g, 2, 3, r + 2, r + 2, MIX.night);
    pixelEllipse(g, 0, 0, r + 2, r + 2, INK);
    pixelEllipse(g, 0, 0, r, r, CHROME_DARK);
    pixelEllipse(g, -1, -1, r - 2, r - 2, CHROME_LIGHT);
    pixelEllipse(g, 0, 0, r - 3, r - 3, CHROME);
    pixelEllipseOutline(g, 0, 0, r - 3, r - 3, CHROME_DARK, 1);
    pixelEllipse(g, 0, 0, r - 6, r - 6, enabled ? VGA.navy : MIX.inkMuted);
    pixelEllipseOutline(g, 0, 0, r - 6, r - 6, INK, 1);
    ditherEllipse(
      g,
      -Math.round(r * 0.2),
      -Math.round(r * 0.28),
      Math.round(r * 0.5),
      Math.round(r * 0.28),
      enabled ? VGA.blue : MIX.inkMuted,
      { cellX: 4, cellY: 2 },
    );

    this.hubLabel?.setColor(enabled ? TEXT.white : TEXT.muted);
    this.hubCost?.setColor(enabled ? TEXT.gold : TEXT.muted);
  }

  private createPanel(): void {
    this.panelG = this.add.graphics();
    this.titleText = this.add.text(0, 0, "LUCKY WHEEL", pixelTextStyle(12, TEXT.white, { bold: true }));
    this.levelText = this.add.text(0, 0, "", pixelTextStyle(12, TEXT.navy));
    this.nameText = this.add.text(0, 0, "", pixelTextStyle(16, TEXT.navy, { bold: true }));
    this.coinsText = this.add
      .text(0, 0, "0", pixelTextStyle(32, TEXT.navy, { family: "display" }))
      .setOrigin(0, 0.5);
    this.statsText = this.add.text(0, 0, "", pixelTextStyle(12, TEXT.muted));
    this.goalText = this.add.text(0, 0, "", pixelTextStyle(12, TEXT.navy));
    this.bannerText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, TEXT.muted), align: "center" })
      .setOrigin(0.5);
    this.hintText = this.add
      .text(0, 0, "", { ...pixelTextStyle(12, TEXT.maroon), align: "center" })
      .setOrigin(0.5)
      .setAlpha(0);
    this.spinText = this.add
      .text(0, 0, "SPIN", pixelTextStyle(14, TEXT.white, { bold: true }))
      .setOrigin(0.5);
    this.spinHit = this.add.rectangle(0, 0, 10, 10, INK, 0).setInteractive({ useHandCursor: true });
    this.spinHit.on("pointerdown", () => this.trySpin());
  }

  private layout(): void {
    if (!this.ready) return;
    const width = Math.round(this.scale.width);
    const height = Math.round(this.scale.height);
    this.wall?.setSize(width, height);
    const padBand = this.padsVisible ? Math.min(150, Math.max(84, height * 0.17)) : 8;
    const usable = Math.max(220, height - padBand);
    const margin = Math.max(10, Math.min(22, width * 0.025));
    const wide = width >= 720;
    const unit = Math.max(0.7, Math.min(1.2, Math.min(width / 760, height / 620)));

    let radius: number;
    let wheelX: number;
    let wheelY: number;
    let panelX: number;
    let panelY: number;
    let panelW: number;
    let panelH: number;

    if (wide) {
      const wheelSize = Math.min(usable - margin * 2, width * 0.54, 560);
      radius = Math.max(70, Math.round(wheelSize / 2 - 10));
      wheelX = margin + wheelSize / 2;
      wheelY = usable / 2;
      panelX = margin + wheelSize + margin;
      panelW = width - panelX - margin;
      // A compact OS window centred beside the wheel, not a full-height slab.
      panelH = Math.min(usable - margin * 2, 320);
      panelY = Math.round((usable - panelH) / 2);
    } else {
      const wheelSize = Math.min(width - margin * 2, usable * 0.46, 420);
      radius = Math.max(60, Math.round(wheelSize / 2 - 6));
      wheelX = width / 2;
      wheelY = margin + wheelSize / 2;
      panelX = margin;
      panelY = margin + wheelSize + 8;
      panelW = width - margin * 2;
      panelH = usable - panelY - 4;
    }
    this.metrics = {
      width,
      height,
      wide,
      radius,
      wheelX: Math.round(wheelX),
      wheelY: Math.round(wheelY),
      panelX: Math.round(panelX),
      panelY: Math.round(panelY),
      panelW: Math.round(panelW),
      panelH: Math.round(panelH),
      unit,
    };

    this.drawWheel(radius);
    this.layoutHub(radius, unit);
    this.layoutPointer(radius);
    this.layoutPanel();
    this.render();
  }

  private drawWheel(radius: number): void {
    const graphics = this.wheelGraphics;
    if (!graphics) return;
    graphics.clear();

    const r = Math.max(24, Math.round(radius));
    const hubRadius = this.hubRadiusFor(r, this.metrics?.unit ?? 1);

    // Hard offset disc instead of a blurred shadow.
    pixelEllipse(graphics, 5, 6, r + 4, r + 4, MIX.night);

    for (let index = 0; index < SEGMENTS.length; index += 1) {
      const segment = SEGMENTS[index];
      if (!segment) continue;
      const middle = index * SEGMENT_DEGREES - 90;
      const start = middle - SEGMENT_DEGREES / 2;
      const end = middle + SEGMENT_DEGREES / 2;
      const fill = segment.icon === "jackpot" ? WEDGE_JACKPOT : index % 2 === 0 ? WEDGE_A : WEDGE_B;
      fillPolygon(graphics, wedgePoints(start, end, r), fill);
    }

    // Shade the outer rim with a sparse dither ring, never a gradient.
    for (let index = 0; index < SEGMENTS.length; index += 1) {
      const middle = index * SEGMENT_DEGREES - 90;
      const start = middle - SEGMENT_DEGREES / 2;
      const end = middle + SEGMENT_DEGREES / 2;
      ditherPolygon(
        graphics,
        annulusPoints(start, end, Math.round(r * 0.87), Math.round(r * 0.97)),
        MIX.night,
        { rowStep: 4, period: 8, duty: 2 },
      );
    }

    for (let index = 0; index < SEGMENTS.length; index += 1) {
      const angle = index * SEGMENT_DEGREES - 90 - SEGMENT_DEGREES / 2;
      const [ex, ey] = pointAt(angle, r);
      pixelLine(graphics, 0, 0, ex, ey, INK, 2);
    }

    for (let index = 0; index < SEGMENTS.length; index += 1) {
      const segment = SEGMENTS[index];
      if (!segment) continue;
      const middle = index * SEGMENT_DEGREES - 90;
      const [ix, iy] = pointAt(middle, Math.round(r * 0.72));
      const color = segment.icon === "jackpot" ? VGA.white : segment.icon === "mystery" ? ACCENT : GOLD;
      stampSprite(graphics, ICON_ART[segment.icon], { o: color }, ix, iy, Math.max(1, Math.round(r / 80)));
    }

    // Recessed hub frame under the interactive hub.
    pixelEllipse(graphics, 0, 0, hubRadius + 9, hubRadius + 9, MIX.deepNavy);
    pixelEllipseOutline(graphics, 0, 0, hubRadius + 9, hubRadius + 9, CHROME_DARK, 2);

    pixelEllipseOutline(graphics, 0, 0, r + 1, r + 1, CHROME_DARK, 3);
    pixelEllipseOutline(graphics, 0, 0, r + 4, r + 4, CHROME, 2);
    for (let bulb = 0; bulb < 16; bulb += 1) {
      const [bx, by] = pointAt(bulb * 22.5, r + 4);
      pixelRect(graphics, bx - 1, by - 1, 3, 3, bulb % 2 === 0 ? GOLD : CHROME_LIGHT);
    }

    const metrics = this.metrics;
    this.wheel?.setPosition(metrics?.wheelX ?? 0, metrics?.wheelY ?? 0);
    this.wheelHit?.setPosition(metrics?.wheelX ?? 0, metrics?.wheelY ?? 0).setRadius(r);
    const wheelHitArea = this.wheelHit?.input?.hitArea as { radius?: number } | undefined;
    if (wheelHitArea && typeof wheelHitArea.radius === "number") wheelHitArea.radius = r;
    this.wedgeLabels.forEach((label, index) => {
      const segment = SEGMENTS[index];
      label.holder.setRotation(Phaser.Math.DegToRad(index * SEGMENT_DEGREES));
      const caption = !segment
        ? ""
        : r >= 130 || segment.short.length <= 2
          ? segment.short
          : COMPACT_LABELS[segment.icon];
      label.short.setText(caption).setPosition(0, -Math.round(r * 0.48));
    });
  }

  private layoutPointer(radius: number): void {
    const metrics = this.metrics;
    const pointer = this.pointer;
    if (!metrics || !pointer) return;
    const halfW = Math.max(10, Math.round(radius * 0.055));
    const height = halfW * 2;
    const top = Math.max(2, Math.round(metrics.wheelY - radius - height + 4));
    const cx = metrics.wheelX;
    pointer.clear();
    const points: Array<readonly [number, number]> = [
      [cx - halfW, top],
      [cx + halfW, top],
      [cx + halfW - 4, top + 8],
      [cx + 3, top + height - 6],
      [cx, top + height],
      [cx - 3, top + height - 6],
      [cx - halfW + 4, top + 8],
    ];
    fillPolygon(pointer, points, GOLD);
    pixelLine(pointer, cx - halfW, top, cx, top + height, INK, 2);
    pixelLine(pointer, cx + halfW, top, cx, top + height, INK, 2);
    pixelLine(pointer, cx - halfW, top, cx + halfW, top, INK, 2);
    pixelRect(pointer, cx - halfW + 3, top + 3, Math.max(2, halfW - 6), 2, CHROME_LIGHT);
  }

  private layoutPanel(): void {
    const metrics = this.metrics;
    if (!metrics) return;
    const x = metrics.panelX;
    const y = metrics.panelY;
    const w = metrics.panelW;
    const h = metrics.panelH;
    if (w <= 0 || h <= 0) return;
    this.panelBox = { x, y, w, h };

    const pad = 8;
    const innerX = x + pad;
    const innerW = Math.max(40, w - pad * 2);
    const tight = h < 270;
    this.ultra = h < 210;

    this.titleText?.setPosition(x + 8, y + 7);
    let cursor = y + (this.ultra ? 24 : 28);
    const levelY = cursor;
    cursor += 14 + 3;
    const nameY = cursor;
    cursor += (this.ultra ? 14 : 16) + 4;
    const coinH = this.ultra ? 22 : tight ? 26 : 30;
    const coinY = cursor;
    cursor += coinH + 4;
    const statsY = cursor;
    if (!this.ultra) cursor += 12 + 4;
    const goalY = cursor;
    cursor += 16 + 4;
    const spinH = this.ultra ? 22 : tight ? 26 : 30;
    const spinY = cursor;
    cursor += spinH + 6;

    const bannerH = this.ultra ? 26 : 30;
    const bannerY = y + h - pad - bannerH;
    const prizeY = cursor;
    const cell = Math.max(
      14,
      Math.min(38, Math.floor((innerW - 5 * 4) / 6), bannerY - prizeY - 4),
    );

    const rowW = cell * 6 + 5 * 4;
    const startX = innerX + Math.max(0, Math.floor((innerW - rowW) / 2));
    const prizes: Box[] = [];
    for (let index = 0; index < COLLECT_KEYS.length; index += 1) {
      prizes.push({ x: startX + index * (cell + 4), y: prizeY, w: cell, h: cell });
    }

    this.slots = {
      coin: { x: innerX, y: coinY, w: innerW, h: coinH },
      goal: { x: innerX, y: goalY, w: innerW, h: 16 },
      banner: { x: innerX, y: bannerY, w: innerW, h: bannerH },
      spin: { x: innerX, y: spinY, w: innerW, h: spinH },
      prizes,
    };

    this.levelText?.setPosition(innerX, levelY);
    this.nameText?.setPosition(innerX, nameY).setFontSize(this.ultra ? 14 : 16);
    this.coinsText?.setPosition(innerX + 22, coinY + Math.floor(coinH / 2)).setFontSize(coinH >= 28 ? 32 : 24);
    this.statsText?.setPosition(innerX, statsY);
    this.goalText?.setPosition(innerX + 4, goalY + 2).setWordWrapWidth(innerW - 8);
    const bannerCx = innerX + Math.floor(innerW / 2);
    const bannerCy = bannerY + Math.floor(bannerH / 2);
    this.bannerText?.setPosition(bannerCx, bannerCy).setWordWrapWidth(innerW - 10);
    this.hintText?.setPosition(bannerCx, bannerCy).setWordWrapWidth(innerW - 10);
    this.spinText?.setPosition(bannerCx, spinY + Math.floor(spinH / 2));
    this.spinHit?.setPosition(bannerCx, spinY + Math.floor(spinH / 2)).setSize(innerW, Math.max(44, spinH));
    const hitArea = this.spinHit?.input?.hitArea as
      | { setSize?: (width: number, height: number) => void }
      | undefined;
    hitArea?.setSize?.(innerW, Math.max(44, spinH));
  }

  private drawPanel(): void {
    const g = this.panelG;
    const slots = this.slots;
    if (!g || !slots) return;
    const { x, y, w, h } = this.panelBox;
    if (w <= 0 || h <= 0) return;
    g.clear();

    hardShadow(g, x, y, w, h, 3);
    bevelRect(g, x, y, w, h, { fill: CHROME, light: CHROME_LIGHT, dark: CHROME_DARK, thickness: 2 });

    // Navy title strip with a stamped star.
    pixelRect(g, x + 4, y + 4, w - 8, 18, VGA.navy);
    pixelRect(g, x + 4, y + 22, w - 8, 1, MIX.deepNavy);
    pixelRect(g, x + 4, y + 23, w - 8, 1, CHROME_LIGHT);
    stampSprite(g, ICON_ART.star, { o: GOLD }, x + w - 16, y + 13, 1);

    // Balance readout in a sunken white well.
    wellRect(g, slots.coin.x, slots.coin.y, slots.coin.w, slots.coin.h, PAPER, {
      thickness: 2,
      light: PAPER,
      dark: CHROME_DARK,
    });
    stampSprite(
      g,
      ICON_ART.coin,
      { o: GOLD },
      slots.coin.x + 12,
      slots.coin.y + Math.floor(slots.coin.h / 2),
      2,
    );

    wellRect(g, slots.goal.x, slots.goal.y, slots.goal.w, slots.goal.h, PAPER, {
      thickness: 1,
      light: PAPER,
      dark: CHROME_DARK,
    });

    // Spin button: raised navy primary, pressed grey when it cannot act.
    const spin = slots.spin;
    const enabled = this.session.canSpin && !this.spinning;
    if (enabled) {
      bevelRect(g, spin.x, spin.y, spin.w, spin.h, {
        fill: VGA.navy,
        light: VGA.blue,
        dark: MIX.deepNavy,
        thickness: 2,
      });
      pixelRect(g, spin.x + 3, spin.y + 3, spin.w - 6, 1, VGA.blue);
    } else {
      bevelRect(g, spin.x, spin.y, spin.w, spin.h, {
        raised: false,
        fill: CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Prize collection wells.
    const collected = this.session.player.collected;
    slots.prizes.forEach((box, index) => {
      const key = COLLECT_KEYS[index];
      if (!key) return;
      const got = collected.includes(key);
      wellRect(g, box.x, box.y, box.w, box.h, got ? VGA.navy : PAPER, {
        thickness: 2,
        light: got ? VGA.blue : PAPER,
        dark: got ? INK : CHROME_DARK,
      });
      stampSprite(
        g,
        ICON_ART[key],
        { o: got ? VGA.white : MIX.inkMuted },
        box.x + Math.floor(box.w / 2),
        box.y + Math.floor(box.h / 2),
        box.w >= 22 ? 2 : 1,
      );
    });

    wellRect(g, slots.banner.x, slots.banner.y, slots.banner.w, slots.banner.h, PAPER, {
      thickness: 2,
      light: PAPER,
      dark: CHROME_DARK,
    });
  }

  private render(): void {
    if (!this.ready) return;
    const session = this.session;
    const player = session.player;
    const level = session.level;

    this.drawPanel();

    this.levelText?.setText(
      this.ultra
        ? `LV ${session.levelChip} \u00b7 Spins ${player.spins} \u00b7 -${level.spinCost}`
        : `LV ${session.levelChip} \u00b7 ${targetTypeLabel(level)}`,
    );
    this.nameText?.setText(level.name);
    this.coinsText?.setText(String(player.coins));
    const forced = player.forced === null ? "" : ` \u00b7 Next ${SEGMENTS[player.forced]?.short ?? "?"}`;
    this.statsText?.setText(this.ultra ? "" : `Spins ${player.spins} \u00b7 Cost -${level.spinCost}${forced}`);
    this.goalText?.setText(`Goal: ${targetText(level.target)}`);

    let banner: string;
    let bannerColor: string = TEXT.muted;
    if (session.phase === "spinning") {
      banner = "Spinning\u2026";
    } else if (session.phase === "over") {
      banner = session.reason;
      bannerColor = session.won ? TEXT.green : TEXT.maroon;
    } else if (session.last) {
      const last = session.last;
      const sign = last.pay > 0 ? `+${last.pay}` : last.pay < 0 ? `\u2212${-last.pay}` : "\u00b10";
      banner = `${last.label} ${sign}${last.isNew ? " \u00b7 NEW prize!" : ""}`;
      bannerColor = last.pay > 0 ? TEXT.green : last.pay < 0 ? TEXT.maroon : TEXT.muted;
    } else {
      banner = `Each spin costs ${level.spinCost} coins.`;
    }
    this.bannerText?.setText(banner).setColor(bannerColor);
    this.bannerText?.setAlpha(this.hintMessage ? 0 : 1);
    this.hintText?.setAlpha(this.hintMessage ? 1 : 0);

    const enabled = session.canSpin;
    this.hubEnabled = enabled;
    this.drawHub();
    this.hubLabel?.setAlpha(enabled ? 1 : 0.55);
    this.hubCost?.setText(`-${level.spinCost}`).setAlpha(enabled ? 1 : 0.55);
    if (this.hubCircle?.input) this.hubCircle.input.enabled = enabled;
    if (this.spinHit?.input) this.spinHit.input.enabled = enabled;

    this.spinText?.setText(this.spinning ? "SPINNING" : `SPIN  -${level.spinCost}`);
    this.spinText?.setColor(enabled ? TEXT.white : TEXT.muted);
  }

  private updateHud(): void {
    if (!this.ready) return;
    const session = this.session;
    this.shell.setChip("level", session.levelChip);
    this.shell.setChip("coins", String(session.player.coins));
    this.shell.setChip("spins", String(session.player.spins));
    this.shell.setChip("prizes", `${session.player.collected.length}/6`);
    this.shell.setChip("target", targetShort(session.level.target));
    this.shell.setChip("best", session.bestCoins > 0 ? String(session.bestCoins) : "\u2014");
  }
}
