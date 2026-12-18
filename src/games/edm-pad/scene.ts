/*
 * Phaser view for edm-pad. Rules and state live in logic.ts/session.ts; this
 * file draws the OS 9x drum machine - a silver application window on a
 * dithered teal desktop, beveled VGA pad keys, sunken control wells and VT323
 * readouts - while pointer, keyboard and touch-pad wiring stays intact.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { BASE_STEP_MS, PAD_KEYS, PAD_LABELS, PADS, STEPS, type EdmEvent } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import {
  EdmPadSession,
  type BattleResult,
  type CheatKey,
  type EchoResult,
  type EdmMode,
  type SavedLoop,
} from "./session";

const C = cartridge("edm-pad");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  key: MIX.silverLight,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: VGA.black,
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  bad: VGA.maroon,
  badLight: VGA.red,
  gray: VGA.gray,
} as const;

/*
 * Eight VGA-coded pad faces. The game kit has eight pads (PADS in logic.ts),
 * so the grid is 4x2; each face keeps a matching highlight and shade so the
 * bevel stays readable on bright colours.
 */
const PAD_COLORS: readonly number[] = [
  VGA.red,
  VGA.yellow,
  VGA.cyan,
  VGA.lime,
  VGA.blue,
  VGA.magenta,
  VGA.white,
  VGA.teal,
];

const PAD_SHADES: ReadonlyArray<{ light: number; dark: number }> = [
  { light: VGA.silver, dark: VGA.maroon },
  { light: VGA.white, dark: VGA.olive },
  { light: VGA.white, dark: VGA.blue },
  { light: VGA.white, dark: VGA.green },
  { light: VGA.cyan, dark: VGA.navy },
  { light: VGA.white, dark: VGA.purple },
  { light: VGA.white, dark: VGA.gray },
  { light: VGA.cyan, dark: MIX.deepTeal },
];

function padColor(pad: number): number {
  return PAD_COLORS[pad] ?? VGA.white;
}

function padShade(pad: number): { light: number; dark: number } {
  return PAD_SHADES[pad] ?? { light: VGA.white, dark: MIX.inkMuted };
}

/** Black ink on bright keys, white ink on dark ones. */
function inkOn(color: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  return 0.299 * r + 0.587 * g + 0.114 * b > 140 ? VGA.black : VGA.white;
}

/** 10x10 title icon: a 4x2 pad bank on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWW",
  "WNNNNNNNNW",
  "WNYCNMKLNW",
  "WNYCNMKLNW",
  "WNNNNNNNNW",
  "WNYCNMKLNW",
  "WNYCNMKLNW",
  "WNNNNNNNNW",
  "WNNNNNNNNW",
  "WWWWWWWWWW",
] as const;

const HINT_MS = 2400;
const PAD_LIT_MS = 140;
const TITLE_H = 22;
const VIZ_BARS = 32;
const GAP = 8;

const SHORT_LABELS: Record<string, string> = {
  play: "PLAY",
  stop: "STOP",
  restart: "RST",
  rec: "REC",
  clear: "CLR",
  save: "SAV",
};

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PadNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
  color: number;
  pad: number;
  width: number;
  height: number;
}

interface TransportButton {
  id: string;
  text: Phaser.GameObjects.Text;
}

interface Metrics {
  width: number;
  height: number;
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  innerX: number;
  innerY: number;
  innerW: number;
  innerH: number;
  headerH: number;
  compact: boolean;
  bpm: Rect;
  bank: Rect;
  level: Rect;
  modeWell: Rect;
  modeSlots: Rect[];
  viz: Rect;
  steps: Rect;
  transportWell: Rect | null;
  transportSlots: Rect[];
  transportShort: boolean;
  status: Rect;
}

function emptyRect(): Rect {
  return { x: 0, y: 0, w: 0, h: 0 };
}

function defaultMetrics(): Metrics {
  return {
    width: 800,
    height: 600,
    winX: 0,
    winY: 0,
    winW: 800,
    winH: 600,
    titleX: 0,
    titleY: 0,
    titleW: 800,
    innerX: 0,
    innerY: 0,
    innerW: 800,
    innerH: 600,
    headerH: 44,
    compact: false,
    bpm: emptyRect(),
    bank: emptyRect(),
    level: emptyRect(),
    modeWell: emptyRect(),
    modeSlots: [],
    viz: emptyRect(),
    steps: emptyRect(),
    transportWell: null,
    transportSlots: [],
    transportShort: false,
    status: emptyRect(),
  };
}

export interface EdmPadSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
  onLoops?: () => void;
  onResult?: (result: BattleResult) => void;
}

/** Phaser view for edm-pad; rules and state live in logic.ts/session.ts. */
export class EdmPadScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: EdmPadSceneCallbacks;
  private readonly session: EdmPadSession;
  private readonly padNodes: PadNode[] = [];
  private readonly stepBars: Phaser.GameObjects.Rectangle[] = [];
  private readonly vizBars: Phaser.GameObjects.Rectangle[] = [];
  private readonly modeTexts = new Map<EdmMode, Phaser.GameObjects.Text>();
  private readonly transportButtons: TransportButton[] = [];

  private desk: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private controlsG: Phaser.GameObjects.Graphics | null = null;
  private vizOverlay: Phaser.GameObjects.Graphics | null = null;
  private playhead: Phaser.GameObjects.Rectangle | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private bpmLabel: Phaser.GameObjects.Text | null = null;
  private bpmValue: Phaser.GameObjects.Text | null = null;
  private bankLabel: Phaser.GameObjects.Text | null = null;
  private bankValue: Phaser.GameObjects.Text | null = null;
  private levelCaption: Phaser.GameObjects.Text | null = null;
  private levelValue: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;

  private metrics: Metrics = defaultMetrics();
  private paused = false;
  private stepCursor = -1;
  private hintEvents: EdmEvent[] = [];
  private hintUntil = 0;

  constructor(shell: GameShell, callbacks: EdmPadSceneCallbacks = {}) {
    super("edm-pad");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new EdmPadSession({
      onHud: () => this.updateHud(),
      onEcho: (result) => this.showEcho(result),
      onBattleResult: (result) => this.callbacks.onResult?.(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desk = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, "edm-pad-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();
    this.buildPads();
    this.buildSteps();
    this.buildViz();
    this.vizOverlay = this.add.graphics();
    this.controlsG = this.add.graphics();
    this.buildControls();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;

    const tick = this.session.advance(delta);
    if (tick) {
      this.stepCursor = tick.step;
      for (const pad of tick.flashes) this.flashPad(pad);
      this.paintSteps();
    }
    if (this.hintEvents.length > 0 && this.time.now > this.hintUntil) {
      this.hintEvents = [];
      this.paintSteps();
    }
  }

  /* ------------------------------ lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  restart(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.stepCursor = -1;
    this.hintEvents = [];
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.stepCursor = -1;
    this.hintEvents = [];
    this.layout();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.session.online) return;
    this.shell.hideDialog("result");
    if (this.session.mode !== "battle") this.setMode("battle");
    this.session.cheatGoTo(index);
    this.stepCursor = -1;
    this.hintEvents = [];
    this.updateHud();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (session.online) {
      return {
        level: session.levelIndex,
        disabled: true,
        hint: "Cheats are disabled in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    return {
      level: session.levelIndex,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (level) => this.loadLevel(level),
      next: () => this.loadLevel(session.levelIndex + 1),
      prev: () => this.loadLevel(session.levelIndex - 1),
    };
  }

  setMode(mode: EdmMode): void {
    this.session.setMode(mode);
    // The transport well only exists in loop mode, so reflow the window.
    this.layout();
    this.updateHud();
  }

  cheatEnabled(key: CheatKey): boolean {
    return this.session.cheatEnabled(key);
  }

  toggleCheat(key: CheatKey): boolean {
    const on = this.session.toggleCheat(key);
    this.updateHud();
    return on;
  }

  hint(): void {
    this.hintEvents = this.session.hintSteps();
    this.hintUntil = this.time.now + HINT_MS;
    for (const event of this.hintEvents) this.flashPad(event.pad);
    this.paintSteps();
  }

  /** Session shared with the online controller when the game runs in a room. */
  get padSession(): EdmPadSession {
    return this.session;
  }

  savedLoops(): SavedLoop[] {
    return this.session.savedLoops.map((loop) => ({ ...loop, hits: loop.hits.map((hit) => ({ ...hit })) }));
  }

  playSavedLoop(id: number): boolean {
    const playing = this.session.playSavedLoop(id);
    this.updateHud();
    return playing;
  }

  deleteSavedLoop(id: number): void {
    this.session.deleteSavedLoop(id);
    this.updateHud();
  }

  /* -------------------------------- input --------------------------------- */

  private isFrozen(): boolean {
    return this.paused || this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (this.shell.isDialogOpen()) {
      if (event.code === "KeyH" || event.code === "KeyC") {
        this.shell.hideDialog("help");
        this.shell.hideDialog("cheats");
        this.shell.hideDialog("result");
        event.preventDefault();
      }
      return;
    }

    if (event.code === "KeyH") {
      event.preventDefault();
      this.callbacks.onHelp?.();
      return;
    }
    if (event.code === "KeyC") {
      event.preventDefault();
      this.callbacks.onCheats?.();
      return;
    }
    if (event.code === "KeyM") {
      event.preventDefault();
      this.cycleMode();
      return;
    }
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restart();
      return;
    }
    if (event.code === "KeyS") {
      event.preventDefault();
      if (this.session.mode === "loop") {
        this.session.stopLoop();
        this.updateHud();
      }
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.callbacks.onLoops?.();
      return;
    }
    if (event.code === "Space") {
      event.preventDefault();
      this.togglePlay();
      return;
    }
    if (event.key >= "1" && event.key <= "8") {
      event.preventDefault();
      this.pressPad(Number(event.key) - 1);
    }
  }

  private pollPad(): void {
    const hint = this.shell.consumePress(0, "hint");
    const mode = this.shell.consumePress(0, "mode");
    const play = this.shell.consumePress(0, "play");
    const rec = this.shell.consumePress(0, "rec");
    const loops = this.shell.consumePress(0, "loops");
    if (this.isFrozen()) return;
    if (hint) this.hint();
    if (mode) this.cycleMode();
    if (play) this.togglePlay();
    if (rec) {
      this.session.toggleLoopRecord();
      this.updateHud();
    }
    if (loops) this.callbacks.onLoops?.();
  }

  private pressPad(pad: number): void {
    if (this.isFrozen()) return;
    this.flashPad(pad);
    this.session.hit(pad);
    this.paintSteps();
    this.updateHud();
  }

  private cycleMode(): void {
    const order: EdmMode[] = ["free", "loop", "battle"];
    const index = order.indexOf(this.session.mode);
    this.setMode(order[(index + 1) % order.length] ?? "battle");
  }

  private togglePlay(): void {
    if (this.session.mode === "loop") {
      this.session.toggleLoopPlay();
      this.updateHud();
      return;
    }
    if (this.session.mode === "battle" && this.session.isOver) this.restart();
  }

  /* -------------------------------- building ------------------------------- */

  private buildPads(): void {
    for (let index = 0; index < PADS; index += 1) {
      const color = padColor(index);
      const bg = this.add.graphics();
      const label = this.add
        .text(0, 0, PAD_LABELS[index] ?? "", pixelTextStyle(14, hex(inkOn(color)), { bold: true }))
        .setOrigin(0.5);
      const key = this.add
        .text(0, 0, PAD_KEYS[index] ?? "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 100, 100, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressPad(index));
      const container = this.add.container(0, 0, [bg, label, key, hit]);
      this.padNodes.push({ container, bg, label, key, hit, color, pad: index, width: 10, height: 10 });
    }
  }

  private buildSteps(): void {
    for (let index = 0; index < STEPS; index += 1) {
      const bar = this.add
        .rectangle(0, 0, 10, 10, MIX.deepGray)
        .setStrokeStyle(1, MIX.inkMuted, 1);
      this.stepBars.push(bar);
    }
    this.playhead = this.add.rectangle(0, 0, 4, 4, VGA.white).setOrigin(0.5, 0).setVisible(false);
  }

  private buildViz(): void {
    for (let index = 0; index < VIZ_BARS; index += 1) {
      const bar = this.add.rectangle(0, 0, 4, 2, COL.accent).setOrigin(0.5, 1);
      bar.setScale(1, 0.08);
      this.vizBars.push(bar);
    }
  }

  private buildControls(): void {
    this.titleText = this.add
      .text(0, 0, "EDM PAD.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);

    this.bpmLabel = this.add
      .text(0, 0, "BPM", pixelTextStyle(12, hex(VGA.silver), { bold: true }))
      .setOrigin(0, 0.5);
    this.bpmValue = this.add
      .text(0, 0, "100", pixelTextStyle(24, hex(VGA.lime), { family: "display" }))
      .setOrigin(1, 0.5);
    this.bankLabel = this.add
      .text(0, 0, "BANK", pixelTextStyle(12, hex(VGA.silver), { bold: true }))
      .setOrigin(0, 0.5);
    this.bankValue = this.add
      .text(0, 0, "A", pixelTextStyle(24, hex(VGA.cyan), { family: "display" }))
      .setOrigin(1, 0.5);
    this.levelCaption = this.add
      .text(0, 0, "LEVEL", pixelTextStyle(12, hex(VGA.silver), { bold: true }))
      .setOrigin(0, 0.5);
    this.levelValue = this.add
      .text(0, 0, "1/100", pixelTextStyle(24, hex(VGA.white), { family: "display" }))
      .setOrigin(1, 0.5);

    const modes: Array<[EdmMode, string]> = [
      ["free", "FREE"],
      ["loop", "LOOP"],
      ["battle", "BATTLE"],
    ];
    for (const [mode, label] of modes) {
      const text = this.add
        .text(0, 0, label, pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setPadding(6, 3, 6, 3)
        .setInteractive({ useHandCursor: true });
      text.on("pointerdown", () => this.setMode(mode));
      this.modeTexts.set(mode, text);
    }

    const transport: Array<[string, string, () => void]> = [
      ["play", "PLAY", () => this.session.toggleLoopPlay()],
      ["stop", "STOP", () => this.session.stopLoop()],
      ["restart", "RESTART", () => this.session.restartLoop()],
      ["rec", "REC ON", () => this.session.toggleLoopRecord()],
      ["clear", "CLEAR", () => this.session.clearLoop()],
      ["save", "SAVE", () => this.session.saveLoop()],
    ];
    for (const [id, label, action] of transport) {
      const text = this.add
        .text(0, 0, label, pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setPadding(4, 2, 4, 2)
        .setInteractive({ useHandCursor: true });
      text.on("pointerdown", () => {
        action();
        this.updateHud();
      });
      this.transportButtons.push({ id, text });
    }

    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
  }

  /* -------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.max(220, Math.min(height - margin * 2, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round((height - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = winY + winH - 10 - innerY;
    const compact = innerW < 400;
    const headerH = Math.max(38, Math.min(48, Math.round(innerH * 0.1)));

    /* Readout row: BPM, bank and level wells. */
    const readGap = 6;
    const bpmW = Math.round(innerW * 0.28);
    const bankW = Math.round(innerW * 0.2);
    const levelW = innerW - bpmW - bankW - readGap * 2;
    const bpm: Rect = { x: innerX, y: innerY, w: bpmW, h: headerH };
    const bank: Rect = { x: bpm.x + bpmW + readGap, y: innerY, w: bankW, h: headerH };
    const level: Rect = { x: bank.x + bankW + readGap, y: innerY, w: levelW, h: headerH };

    /* Mode well, then the LCD wells. */
    const modeH = 28;
    const modeWell: Rect = { x: innerX, y: innerY + headerH + GAP, w: innerW, h: modeH };

    const loop = this.session.mode === "loop";
    const transportRows = innerW >= 520 ? 1 : 2;
    const transportH = 8 + transportRows * 22 + (transportRows - 1) * 4;

    let vizH = Math.max(24, Math.min(52, Math.round(innerH * 0.09)));
    let stepsH = Math.max(24, Math.min(44, Math.round(innerH * 0.08)));
    const statusH = 22;
    const fixed = headerH + modeH + statusH + GAP * 5 + (loop ? transportH + GAP : 0);
    const spare = innerH - fixed;
    if (spare - vizH - stepsH < 72) {
      let deficit = 72 - (spare - vizH - stepsH);
      const cutViz = Math.min(deficit, Math.max(0, vizH - 18));
      vizH -= cutViz;
      deficit -= cutViz;
      stepsH -= Math.min(deficit, Math.max(0, stepsH - 18));
    }

    const viz: Rect = { x: innerX, y: modeWell.y + modeH + GAP, w: innerW, h: vizH };
    const steps: Rect = { x: innerX, y: viz.y + vizH + GAP, w: innerW, h: stepsH };
    const transportWell: Rect | null = loop
      ? { x: innerX, y: steps.y + stepsH + GAP, w: innerW, h: transportH }
      : null;
    const status: Rect = { x: innerX, y: innerY + innerH - statusH, w: innerW, h: statusH };

    const padTop = (transportWell ? transportWell.y + transportWell.h : steps.y + stepsH) + GAP;
    const padArea: Rect = {
      x: innerX,
      y: padTop,
      w: innerW,
      h: Math.max(40, status.y - GAP - padTop),
    };

    /* Button slots inside their sunken wells. */
    const modePad = 4;
    const modeGap = 4;
    const modeW = Math.floor((modeWell.w - modePad * 2 - modeGap * 2) / 3);
    const modeSlots: Rect[] = [0, 1, 2].map((index) => ({
      x: modeWell.x + modePad + index * (modeW + modeGap),
      y: modeWell.y + modePad,
      w: modeW,
      h: modeWell.h - modePad * 2,
    }));

    const transportSlots: Rect[] = [];
    let transportShort = false;
    if (transportWell) {
      const cols = transportRows === 1 ? 6 : 3;
      const tPad = 4;
      const tGap = 4;
      const tW = Math.floor((transportWell.w - tPad * 2 - tGap * (cols - 1)) / cols);
      transportShort = tW < 58;
      for (let index = 0; index < 6; index += 1) {
        const row = Math.floor(index / cols);
        const col = index % cols;
        transportSlots.push({
          x: transportWell.x + tPad + col * (tW + tGap),
          y: transportWell.y + tPad + row * (22 + 4),
          w: tW,
          h: 22,
        });
      }
    }

    this.metrics = {
      width,
      height,
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      innerX,
      innerY,
      innerW,
      innerH,
      headerH,
      compact,
      bpm,
      bank,
      level,
      modeWell,
      modeSlots,
      viz,
      steps,
      transportWell,
      transportSlots,
      transportShort,
      status,
    };

    this.drawChrome();
    this.drawVizOverlay();

    /* Pads: 4 columns x 2 rows in the leftover space. */
    const padGap = Math.max(6, Math.min(12, Math.round(innerW * 0.015)));
    const padW = Math.max(28, Math.floor((padArea.w - padGap * 3) / 4));
    const rawPadH = Math.floor((padArea.h - padGap) / 2);
    const padH = Math.max(30, Math.min(rawPadH, 170, Math.max(48, padW)));
    const gridW = padW * 4 + padGap * 3;
    const gridH = padH * 2 + padGap;
    const gridLeft = Math.round(padArea.x + (padArea.w - gridW) / 2);
    const gridTop = Math.round(padArea.y + Math.max(0, (padArea.h - gridH) / 2));

    this.padNodes.forEach((node, index) => {
      const row = Math.floor(index / 4);
      const col = index % 4;
      node.container.setPosition(
        Math.round(gridLeft + col * (padW + padGap) + padW / 2),
        Math.round(gridTop + row * (padH + padGap) + padH / 2),
      );
      node.width = padW;
      node.height = padH;
      node.hit.setScale(padW / 100, padH / 100);
      const labelSize = padH >= 150 ? 24 : padH >= 96 ? 16 : padH >= 60 ? 14 : 12;
      node.label.setFontSize(labelSize).setPosition(0, 0);
      node.key.setPosition(Math.round(padW / 2 - 13), Math.round(-padH / 2 + 13));
      this.drawPad(node, false);
    });

    /* Step strip: 16 cells in four beat groups, with a playhead thumb. */
    const stepY = steps.y + 5;
    const stepCellH = Math.max(8, steps.h - 15);
    const stepGap = 2;
    const beatGap = 6;
    const stepInner = 5;
    const totalStepGaps = stepGap * (STEPS - 4) + beatGap * 3;
    const stepW = Math.max(4, Math.floor((steps.w - stepInner * 2 - totalStepGaps) / STEPS));
    let stepX = steps.x + Math.round((steps.w - (stepW * STEPS + totalStepGaps)) / 2);
    this.stepBars.forEach((bar, index) => {
      bar.setPosition(stepX + Math.floor(stepW / 2), stepY + Math.floor(stepCellH / 2));
      bar.setSize(stepW, stepCellH);
      stepX += stepW + (index % 4 === 3 ? beatGap : stepGap);
    });

    /* Spectrum well: LED columns standing on the well floor. */
    const vizInner = 6;
    const vizGap = Math.max(1, Math.min(3, Math.floor(viz.w / (VIZ_BARS * 8))));
    const vizBarW = Math.max(3, Math.floor((viz.w - vizInner * 2 - vizGap * (VIZ_BARS - 1)) / VIZ_BARS));
    const vizTotal = VIZ_BARS * vizBarW + (VIZ_BARS - 1) * vizGap;
    const vizStart = viz.x + Math.round((viz.w - vizTotal) / 2);
    const vizBottom = viz.y + viz.h - 5;
    this.vizBars.forEach((bar, index) => {
      bar.setPosition(vizStart + index * (vizBarW + vizGap) + Math.floor(vizBarW / 2), vizBottom);
      bar.setSize(vizBarW, Math.max(4, viz.h - 9));
    });

    /* Text placement. */
    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    const readoutSize = compact ? 24 : 32;
    const readoutMid = (well: Rect): number => well.y + Math.floor(well.h / 2);
    this.bpmLabel?.setPosition(bpm.x + 6, readoutMid(bpm));
    this.bpmValue?.setFontSize(readoutSize).setPosition(bpm.x + bpm.w - 8, readoutMid(bpm));
    this.bankLabel?.setPosition(bank.x + 6, readoutMid(bank));
    this.bankValue?.setFontSize(readoutSize).setPosition(bank.x + bank.w - 8, readoutMid(bank));
    this.levelCaption?.setPosition(level.x + 6, readoutMid(level));
    this.levelValue
      ?.setFontSize(readoutSize)
      .setPosition(level.x + level.w - 8, readoutMid(level));

    const modes: EdmMode[] = ["free", "loop", "battle"];
    modes.forEach((mode, index) => {
      const slot = modeSlots[index];
      if (!slot) return;
      this.modeTexts
        .get(mode)
        ?.setPosition(Math.round(slot.x + slot.w / 2), Math.round(slot.y + slot.h / 2));
    });

    this.transportButtons.forEach((button, index) => {
      const slot = transportSlots[index];
      if (!slot) return;
      button.text.setPosition(Math.round(slot.x + slot.w / 2), Math.round(slot.y + slot.h / 2));
    });

    this.statusText?.setPosition(status.x + 6, status.y + Math.floor(status.h / 2));

    this.refreshControls();
    this.paintSteps();
    this.refreshStatus();
  }

  /* -------------------------------- drawing -------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desk?.setPosition(0, 0).setSize(m.width, m.height);

    /* Silver application window with a hard shadow and a navy title bar. */
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      TITLE_ICON,
      {
        W: VGA.white,
        N: COL.title,
        Y: VGA.yellow,
        C: VGA.cyan,
        M: VGA.magenta,
        L: VGA.lime,
      },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    /* LCD wells, control wells and the status cell. */
    for (const well of [m.bpm, m.bank, m.level, m.viz, m.steps]) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.well, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }
    wellRect(g, m.modeWell.x, m.modeWell.y, m.modeWell.w, m.modeWell.h, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (m.transportWell) {
      wellRect(g, m.transportWell.x, m.transportWell.y, m.transportWell.w, m.transportWell.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }
    wellRect(g, m.status.x, m.status.y, m.status.w, m.status.h, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    /* Baseline under the spectrum bars. */
    pixelRect(g, m.viz.x + 4, m.viz.y + m.viz.h - 5, m.viz.w - 8, 1, MIX.inkMuted);
  }

  private drawVizOverlay(): void {
    const g = this.vizOverlay;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    for (let y = m.viz.y + m.viz.h - 5; y > m.viz.y + 4; y -= 4) {
      pixelRect(g, m.viz.x + 4, y, m.viz.w - 8, 1, MIX.deepGray);
    }
  }

  private drawButtons(): void {
    const g = this.controlsG;
    if (!g) return;
    const m = this.metrics;
    g.clear();

    const modes: EdmMode[] = ["free", "loop", "battle"];
    modes.forEach((mode, index) => {
      const slot = m.modeSlots[index];
      if (!slot) return;
      const active = this.session.mode === mode;
      bevelRect(
        g,
        slot.x,
        slot.y,
        slot.w,
        slot.h,
        active
          ? { fill: COL.title, light: COL.titleDeep, dark: COL.frameLight, raised: false, thickness: 2 }
          : { fill: COL.frame, light: COL.frameLight, dark: COL.frameDark, thickness: 2 },
      );
    });

    if (this.session.mode !== "loop") return;
    this.transportButtons.forEach((button, index) => {
      const slot = m.transportSlots[index];
      if (!slot) return;
      const pressed =
        (button.id === "play" && this.session.loopPlaying) ||
        (button.id === "rec" && this.session.loopRecording);
      bevelRect(
        g,
        slot.x,
        slot.y,
        slot.w,
        slot.h,
        pressed
          ? { fill: COL.title, light: COL.titleDeep, dark: COL.frameLight, raised: false, thickness: 2 }
          : { fill: COL.key, light: COL.frameLight, dark: COL.frameDark, thickness: 2 },
      );
    });
  }

  private drawPad(node: PadNode, lit: boolean): void {
    const w = Math.max(8, Math.round(node.width));
    const h = Math.max(8, Math.round(node.height));
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const shade = padShade(node.pad);
    const g = node.bg;
    g.clear();

    if (lit) {
      /* Pressed: inset bevel plus a dithered face, no blur. */
      bevelRect(g, x, y, w, h, {
        fill: node.color,
        light: VGA.white,
        dark: MIX.deepGray,
        raised: false,
        thickness: 2,
      });
      ditherFill(g, x + 2, y + 2, w - 4, h - 4, node.color, shade.dark, DITHER.check25, 2);
    } else {
      bevelRect(g, x, y, w, h, {
        fill: node.color,
        light: shade.light,
        dark: MIX.inkMuted,
        thickness: 2,
      });
      pixelRect(g, x + 2, y + 2, w - 4, 2, shade.light);
      pixelRect(g, x + 2, y + 2, 2, h - 4, shade.light);
      pixelRect(g, x + 2, y + h - 4, w - 4, 2, shade.dark);
      pixelRect(g, x + w - 4, y + 2, 2, h - 4, shade.dark);
    }

    /* Keycap badge, top-right. */
    const badge = 14;
    const bx = w / 2 - 20;
    const by = -h / 2 + 6;
    if (lit) {
      wellRect(g, bx, by, badge, badge, COL.title, {
        light: VGA.white,
        dark: COL.titleDeep,
        thickness: 1,
      });
      node.key.setColor(hex(VGA.white));
    } else {
      wellRect(g, bx, by, badge, badge, VGA.white, { thickness: 1 });
      node.key.setColor(hex(COL.ink));
    }

    node.label.setColor(hex(inkOn(node.color)));
  }

  /* ---------------------------------- state --------------------------------- */

  /** Bank A/B/C mirrors the three performance modes; the LCD shows it. */
  private bankLetter(): string {
    if (this.session.mode === "free") return "A";
    if (this.session.mode === "loop") return "B";
    return "C";
  }

  /** Effective tempo: the loop clock is fixed, battle honours the slow cheat. */
  private bpmDisplay(): number {
    const stepMs = this.session.mode === "loop" ? BASE_STEP_MS : this.session.stepMs;
    return Math.round(60000 / stepMs / 4);
  }

  private fitStatus(text: string): string {
    const max = Math.max(8, Math.floor((this.metrics.status.w - 12) / 7));
    return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
  }

  private refreshStatus(): void {
    const session = this.session;
    let text = "";
    let color: number = COL.muted;
    if (session.mode === "free") {
      text = "Tap pads to jam - M switches mode";
      color = COL.ink;
    } else if (session.mode === "loop") {
      text = `Loop - ${session.loopPlaying ? "playing" : "paused"} - ${session.loopHits.length} hits - rec ${session.loopRecording ? "on" : "off"}`;
      color = COL.ink;
    } else {
      switch (session.phase) {
        case "preview":
          text = `Listen - level ${session.levelIndex} - ${this.bpmDisplay()} BPM`;
          color = COL.ink;
          break;
        case "input":
          text = `Echo it back - ${session.hits.length}/${session.targetScore} hits`;
          color = COL.ink;
          break;
        case "end": {
          const echo = session.lastEcho;
          if (echo) {
            text = echo.ok
              ? `Clean echo! +${Math.max(1, echo.matched)}`
              : `Missed ${echo.matched}/${echo.total} - ${echo.lives} lives left`;
            color = echo.ok ? COL.ok : COL.bad;
          }
          break;
        }
        case "over":
          text = "Game over - tap BATTLE or press Space to retry";
          color = COL.bad;
          break;
      }
    }
    this.statusText?.setText(this.fitStatus(text)).setColor(hex(color));
  }

  private refreshControls(): void {
    const session = this.session;
    for (const [mode, text] of this.modeTexts) {
      text.setColor(hex(session.mode === mode ? VGA.white : COL.ink));
    }

    const short = this.metrics.transportShort;
    for (const button of this.transportButtons) {
      button.text.setVisible(session.mode === "loop");
      let label = short ? (SHORT_LABELS[button.id] ?? button.id.toUpperCase()) : button.id.toUpperCase();
      if (button.id === "play") label = session.loopPlaying ? "PAUSE" : "PLAY";
      if (button.id === "rec") {
        label = session.loopRecording ? (short ? "REC" : "REC ON") : short ? "OFF" : "REC OFF";
      }
      button.text.setText(label);
      const pressed =
        (button.id === "play" && session.loopPlaying) ||
        (button.id === "rec" && session.loopRecording);
      const disabled = button.id === "save" && session.loopHits.length === 0;
      button.text.setColor(hex(pressed ? VGA.white : disabled ? COL.gray : COL.ink));
    }
    this.drawButtons();
  }

  private paintSteps(): void {
    const session = this.session;
    const marks: EdmEvent[] =
      session.mode === "loop" ? session.loopHits : session.phase === "input" ? session.hits : [];
    const hints: EdmEvent[] = this.hintEvents.length > 0 ? this.hintEvents : session.revealedEvents();

    this.stepBars.forEach((bar, index) => {
      const mark = marks.find((entry) => entry.step === index);
      const hinted = hints.some((entry) => entry.step === index);
      const current = index === this.stepCursor;
      const beat = index % 4 === 0;
      if (mark) {
        bar.setFillStyle(padColor(mark.pad), 1);
        bar.setStrokeStyle(1, VGA.white, 1);
      } else if (hinted) {
        bar.setFillStyle(COL.reward, 1);
        bar.setStrokeStyle(1, VGA.olive, 1);
      } else {
        bar.setFillStyle(beat ? MIX.inkMuted : MIX.deepGray, 1);
        bar.setStrokeStyle(1, beat ? VGA.gray : MIX.inkMuted, 1);
      }
      if (current) bar.setStrokeStyle(2, VGA.white, 1);
    });

    const cursor = this.stepBars[this.stepCursor];
    this.playhead
      ?.setPosition(cursor?.x ?? 0, this.metrics.steps.y + this.metrics.steps.h - 5)
      .setVisible(Boolean(cursor));
  }

  private flashPad(pad: number): void {
    const node = this.padNodes[pad];
    if (!node) return;
    this.drawPad(node, true);
    this.bumpViz(node.color, 0.8 + Math.random() * 0.4);
    this.time.delayedCall(PAD_LIT_MS, () => this.drawPad(node, false));
  }

  private bumpViz(color: number, intensity: number): void {
    const center = (this.vizBars.length - 1) / 2;
    this.vizBars.forEach((bar, index) => {
      const distance = Math.abs(center - index);
      const ceiling = Math.max(0.12, 1 - distance / (this.vizBars.length * 0.6)) * intensity;
      this.tweens.killTweensOf(bar);
      bar.setFillStyle(color, 1);
      bar.setScale(1, Math.max(0.08, Math.random() * ceiling));
      this.tweens.add({
        targets: bar,
        scaleY: 0.08,
        duration: 120 + distance * 18,
        ease: steppedEase,
      });
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", session.scoreLabel);
    this.shell.setChip("lives", session.livesLabel);
    this.shell.setChip("target", session.targetLabel);
    this.shell.setChip("best", session.bestLabel);

    this.bpmValue?.setText(String(this.bpmDisplay()));
    this.bankValue?.setText(this.bankLetter());
    this.levelValue?.setText(session.levelLabel);
    this.titleMeta?.setText(
      this.metrics.compact ? session.levelLabel : `${session.modeLabel.toUpperCase()} ${session.levelLabel}`,
    );

    this.refreshStatus();
    this.refreshControls();
    this.paintSteps();
  }

  private showEcho(result: EchoResult): void {
    this.refreshStatus();
    if (result.ok) this.bumpViz(COL.okLight, 1.2);
    else this.bumpViz(COL.badLight, 1.2);
  }
}

/** Discrete tween steps: the OS 9x motion language, no easing curves. */
function steppedEase(t: number): number {
  return Math.floor(t * 6) / 6;
}
