import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import { PAD_HUES, PAD_KEYS, PAD_LABELS, PADS, STEPS, type EdmEvent } from "./logic";
import {
  EdmPadSession,
  type BattleResult,
  type CheatKey,
  type EchoResult,
  type EdmMode,
  type SavedLoop,
} from "./session";

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0f1218;
const SURFACE = tokenColor("color-surface", "dark") ?? 0x171b23;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const TEXT = tokenValue("color-text", "dark");
const MUTED = tokenValue("color-text-muted", "dark");
const ACCENT = tokenColor("color-primary", "dark") ?? 0xff0055;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const SUCCESS = tokenColor("color-success", "dark") ?? 0x3ecf8e;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const SUCCESS_TEXT = tokenValue("color-success", "dark");
const DANGER_TEXT = tokenValue("color-danger", "dark");
const INK_DARK = "#0b1020";

const HINT_MS = 2400;
const PAD_LIT_MS = 140;

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

const PAD_COLORS = PAD_HUES.map((hue) => hexColor(hue));

function padColor(pad: number): number {
  return PAD_COLORS[pad] ?? 0xffffff;
}

export interface EdmPadSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
  onLoops?: () => void;
  onResult?: (result: BattleResult) => void;
}

interface PadNode {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  key: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Rectangle;
  color: number;
  width: number;
  height: number;
}

interface TransportButton {
  id: string;
  text: Phaser.GameObjects.Text;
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
  private statusText: Phaser.GameObjects.Text | null = null;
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
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.buildPads();
    this.buildSteps();
    this.buildViz();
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

  setMode(mode: EdmMode): void {
    this.session.setMode(mode);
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

  /* -------------------------------- drawing -------------------------------- */

  private buildPads(): void {
    for (let index = 0; index < PADS; index += 1) {
      const color = padColor(index);
      const bg = this.add.graphics();
      const label = this.add
        .text(0, 0, PAD_LABELS[index] ?? "", { fontFamily: "monospace", fontSize: "14px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5);
      const key = this.add
        .text(0, 0, PAD_KEYS[index] ?? "", { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: MUTED })
        .setOrigin(1, 0);
      const hit = this.add.rectangle(0, 0, 100, 100, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressPad(index));
      const container = this.add.container(0, 0, [bg, label, key, hit]);
      this.padNodes.push({ container, bg, label, key, hit, color, width: 10, height: 10 });
    }
  }

  private buildSteps(): void {
    for (let index = 0; index < STEPS; index += 1) {
      const bar = this.add.rectangle(0, 0, 10, 10, SURFACE).setStrokeStyle(1, BORDER, 0.55);
      this.stepBars.push(bar);
    }
  }

  private buildViz(): void {
    for (let index = 0; index < 32; index += 1) {
      const bar = this.add.rectangle(0, 0, 4, 2, ACCENT).setOrigin(0.5, 1);
      bar.setScale(1, 0.08);
      this.vizBars.push(bar);
    }
  }

  private buildControls(): void {
    const modes: Array<[EdmMode, string]> = [
      ["free", "FREE"],
      ["loop", "LOOP"],
      ["battle", "BATTLE"],
    ];
    for (const [mode, label] of modes) {
      const text = this.add
        .text(0, 0, label, { fontFamily: "monospace", fontSize: "12px", fontStyle: "bold", color: MUTED })
        .setOrigin(0.5)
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
        .text(0, 0, label, { fontFamily: "monospace", fontSize: "10px", fontStyle: "bold", color: TEXT })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      text.on("pointerdown", () => {
        action();
        this.updateHud();
      });
      this.transportButtons.push({ id, text });
    }

    this.statusText = this.add
      .text(0, 0, "", { fontFamily: "monospace", fontSize: "11px", fontStyle: "bold", color: MUTED })
      .setOrigin(0.5);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(10, Math.min(20, width * 0.02));
    const boardW = Math.max(220, Math.min(width - margin * 2, 760));
    const left = (width - boardW) / 2;

    const modeY = height - margin - 8;
    const transportY = modeY - 24;
    const statusY = transportY - 20;

    const vizH = Math.max(18, Math.min(40, height * 0.07));
    const vizY = margin;
    const stepsY = vizY + vizH + 12;
    const stepH = Math.max(14, Math.min(28, height * 0.045));
    const padsTop = stepsY + stepH + 14;
    const padsBottom = Math.max(padsTop + 70, statusY - 10);

    const vizCount = this.vizBars.length;
    const vizBarW = Math.max(3, Math.min(7, boardW / 110));
    const vizGap = Math.max(2, Math.min(4, boardW / 220));
    const vizTotal = vizCount * vizBarW + (vizCount - 1) * vizGap;
    const vizStart = width / 2 - vizTotal / 2 + vizBarW / 2;
    this.vizBars.forEach((bar, index) => {
      bar.setPosition(vizStart + index * (vizBarW + vizGap), vizY + vizH);
      bar.setSize(vizBarW, vizH);
    });

    const stepGap = Math.max(2, Math.min(5, boardW * 0.006));
    const stepW = (boardW - stepGap * (STEPS - 1)) / STEPS;
    this.stepBars.forEach((bar, index) => {
      bar.setPosition(left + index * (stepW + stepGap) + stepW / 2, stepsY + stepH / 2);
      bar.setSize(stepW, stepH);
    });

    const cols = 4;
    const rows = 2;
    const padGap = Math.max(6, Math.min(12, boardW * 0.015));
    const padW = (boardW - padGap * (cols - 1)) / cols;
    const available = padsBottom - padsTop;
    const padH = Math.max(38, Math.min(96, (available - padGap * (rows - 1)) / rows));
    const gridH = padH * rows + padGap;
    const gridTop = padsTop + Math.max(0, (available - gridH) / 2);

    this.padNodes.forEach((node, index) => {
      const row = Math.floor(index / cols);
      const col = index % cols;
      const cx = left + col * (padW + padGap) + padW / 2;
      const cy = gridTop + row * (padH + padGap) + padH / 2;
      node.container.setPosition(cx, cy);
      node.width = padW;
      node.height = padH;
      node.hit.setScale(padW / 100, padH / 100);
      node.label.setFontSize(Math.max(10, Math.min(16, padH * 0.24)));
      node.key.setPosition(padW / 2 - 8, -padH / 2 + 6);
      this.drawPad(node, false);
    });

    const modeSpacing = Math.min(140, boardW / 4);
    (["free", "loop", "battle"] as const).forEach((mode, index) => {
      this.modeTexts.get(mode)?.setPosition(width / 2 + (index - 1) * modeSpacing, modeY);
    });

    const transportGap = Math.min(120, boardW / 8);
    const transportStart = width / 2 - ((this.transportButtons.length - 1) * transportGap) / 2;
    this.transportButtons.forEach((button, index) => {
      button.text.setPosition(transportStart + index * transportGap, transportY);
      button.text.setVisible(this.session.mode === "loop");
    });

    this.statusText?.setPosition(width / 2, statusY).setFontSize(Math.max(9, Math.min(12, width * 0.014)));
  }

  private drawPad(node: PadNode, lit: boolean): void {
    const w = node.width;
    const h = node.height;
    const radius = Math.min(14, h * 0.24);
    const graphics = node.bg;
    graphics.clear();
    if (lit) {
      graphics.fillStyle(node.color, 1);
      graphics.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
      graphics.lineStyle(2, 0xffffff, 0.55);
      graphics.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    } else {
      graphics.fillStyle(SURFACE, 1);
      graphics.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
      graphics.lineStyle(2, node.color, 0.8);
      graphics.strokeRoundedRect(-w / 2, -h / 2, w, h, radius);
    }
    node.label.setColor(lit ? INK_DARK : TEXT);
    node.key.setColor(lit ? "#0b1020aa" : MUTED);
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
      bar.setFillStyle(color, 0.95);
      bar.setScale(1, Math.max(0.08, Math.random() * ceiling));
      this.tweens.add({
        targets: bar,
        scaleY: 0.08,
        duration: 120 + distance * 18,
        ease: "Cubic.easeOut",
      });
    });
  }

  /* --------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const session = this.session;
    this.shell.setChip("mode", session.modeLabel);
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", session.scoreLabel);
    this.shell.setChip("lives", session.livesLabel);
    this.shell.setChip("target", session.targetLabel);
    this.shell.setChip("best", session.bestLabel);
    this.refreshStatus();
    this.refreshControls();
    this.paintSteps();
  }

  private refreshStatus(): void {
    const session = this.session;
    let text = "";
    let color = MUTED;
    if (session.mode === "free") {
      text = "Tap pads to jam · M switches mode";
    } else if (session.mode === "loop") {
      text = `Loop · ${session.loopPlaying ? "playing" : "paused"} · ${session.loopHits.length} hits · rec ${session.loopRecording ? "on" : "off"}`;
    } else {
      switch (session.phase) {
        case "preview":
          text = `Listen · level ${session.levelIndex} · ${session.level.bpm} BPM`;
          color = TEXT;
          break;
        case "input":
          text = `Echo it back · ${session.hits.length}/${session.targetScore} hits`;
          color = TEXT;
          break;
        case "end": {
          const echo = session.lastEcho;
          if (echo) {
            text = echo.ok
              ? `Clean echo! +${Math.max(1, echo.matched)}`
              : `Missed ${echo.matched}/${echo.total} · ${echo.lives} lives left`;
            color = echo.ok ? SUCCESS_TEXT : DANGER_TEXT;
          }
          break;
        }
        case "over":
          text = "Game over · tap BATTLE or press Space to retry";
          color = DANGER_TEXT;
          break;
      }
    }
    this.statusText?.setText(text).setColor(color);
  }

  private refreshControls(): void {
    const session = this.session;
    for (const [mode, text] of this.modeTexts) {
      const active = session.mode === mode;
      text.setColor(active ? TEXT : MUTED);
      text.setAlpha(active ? 1 : 0.7);
    }
    for (const button of this.transportButtons) {
      button.text.setVisible(session.mode === "loop");
      if (button.id === "play") button.text.setText(session.loopPlaying ? "PAUSE" : "PLAY");
      if (button.id === "rec") button.text.setText(session.loopRecording ? "REC ON" : "REC OFF");
      if (button.id === "save") button.text.setAlpha(session.loopHits.length > 0 ? 1 : 0.4);
    }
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
      if (mark) bar.setFillStyle(padColor(mark.pad), 1);
      else if (hinted) bar.setFillStyle(HINT, 0.85);
      else bar.setFillStyle(SURFACE, 1);
      bar.setStrokeStyle(current ? 2 : 1, current ? 0xffffff : BORDER, current ? 0.95 : 0.55);
    });
  }

  private showEcho(result: EchoResult): void {
    this.refreshStatus();
    if (result.ok) this.bumpViz(SUCCESS, 1.2);
    else this.bumpViz(DANGER, 1.2);
  }
}
