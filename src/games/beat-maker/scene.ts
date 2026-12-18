/*
 * Phaser view for Beat Maker: a silver OS 9x sequencer window on a dithered
 * teal desktop. The 8x16 step grid is a sunken well of beveled pads, the
 * transport is a row of chunky keys and the tempo sits in a VT323 well. Rules,
 * scoring and levels live in logic.ts/levels.ts/session.ts; this file draws the
 * board and wires pointer, keyboard and touch-pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  hardShadow,
  hex,
  patternTexture,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import {
  MAX_CHAIN,
  ROWS,
  STEPS,
  type BeatCell,
  cellKey,
  cellSet,
  clamp,
  stepMs,
} from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { BeatMakerSession, type CheckOutcome } from "./session";

const C = cartridge("beat-maker");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  well: VGA.black,
  wellDeep: MIX.night,
  grid: MIX.deepGray,
  gridMajor: MIX.inkMuted,
  playhead: VGA.yellow,
  accent: C.accent,
  reward: C.reward,
  danger: C.danger,
  ok: VGA.green,
} as const;

const ACCENT = C.accent;
const WARN = VGA.yellow;
const DANGER = VGA.red;

const DESKTOP_KEY = "beat-maker-desktop";
const TITLE_H = 22;
const TOOL_H = 36;
const STATUS_H = 20;
const HEADER_H = 16;
const BEAT_H = 12;
const KEY_GAP = 4;

type KeyId = "play" | "check" | "hint" | "tempoDown" | "tempoUp";

const KEY_ORDER: readonly KeyId[] = ["play", "check", "hint"];

const KEY_LABELS: Record<KeyId, string> = {
  play: "PLAY",
  check: "CHECK",
  hint: "HINT",
  tempoDown: "-",
  tempoUp: "+",
};

interface PadSkin {
  base: number;
  light: number;
  dark: number;
}

/** VGA drum-lane colours: one family per instrument row, darkest last. */
const TRACK_SKINS: readonly PadSkin[] = [
  { base: VGA.red, light: VGA.yellow, dark: VGA.maroon },
  { base: VGA.yellow, light: VGA.white, dark: VGA.olive },
  { base: MIX.brown, light: VGA.yellow, dark: MIX.deepMaroon },
  { base: VGA.lime, light: VGA.white, dark: VGA.green },
  { base: VGA.cyan, light: VGA.white, dark: VGA.teal },
  { base: VGA.blue, light: VGA.cyan, dark: VGA.navy },
  { base: VGA.magenta, light: VGA.white, dark: VGA.purple },
  { base: VGA.purple, light: VGA.magenta, dark: MIX.deepPurple },
];

const FALLBACK_SKIN: PadSkin = { base: VGA.gray, light: VGA.silver, dark: MIX.inkMuted };
const WRONG_SKIN: PadSkin = { base: COL.danger, light: VGA.yellow, dark: VGA.maroon };

/** Gutter labels; the full names live in logic.ts TRACKS. */
const TRACK_SHORT = ["KICK", "SNARE", "CLAP", "HAT", "O.HAT", "TOM", "RIM", "BELL"] as const;

/** 10x10 title icon: a tiny step grid on a navy tile. */
const TITLE_ICON = [
  "WWWWWWWWWW",
  "WNNNNNNNNW",
  "WNYNYNYNNW",
  "WNNNNNNNNW",
  "WNYNCYNYNW",
  "WNNNNNNNNW",
  "WNYNYNYNNW",
  "WNNNNNNNNW",
  "WNNNNNNNNW",
  "WWWWWWWWWW",
] as const;

export interface BeatMakerSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Routes pad, tempo and playback input to the room while the jam is online. */
export interface BeatMakerOnlineControls {
  toggle(r: number, s: number): void;
  nudgeBpm(delta: number): void;
  setPlaying(playing: boolean): void;
}

interface CellNode {
  /** Invisible interactive rectangle; the pads themselves are drawn in `faces`. */
  hit: Phaser.GameObjects.Rectangle;
  r: number;
  s: number;
}

interface KeyNode {
  id: KeyId;
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  pressed: boolean;
}

interface BoardMetrics {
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
  toolY: number;
  bpmX: number;
  bpmY: number;
  bpmW: number;
  bpmH: number;
  tempoVisible: boolean;
  keysX: number;
  keyY: number;
  keyW: number;
  keyH: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  padX: number;
  padY: number;
  cellW: number;
  cellH: number;
  padW: number;
  padH: number;
  labelW: number;
  headerH: number;
  beatH: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  toastY: number;
}

function defaultMetrics(): BoardMetrics {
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
    toolY: 0,
    bpmX: 0,
    bpmY: 0,
    bpmW: 76,
    bpmH: 32,
    tempoVisible: false,
    keysX: 0,
    keyY: 0,
    keyW: 64,
    keyH: 28,
    gridX: 0,
    gridY: 0,
    gridW: 800,
    gridH: 400,
    padX: 0,
    padY: 0,
    cellW: 40,
    cellH: 48,
    padW: 34,
    padH: 42,
    labelW: 88,
    headerH: HEADER_H,
    beatH: BEAT_H,
    statusX: 0,
    statusY: 0,
    statusW: 800,
    statusH: STATUS_H,
    toastY: 0,
  };
}

/**
 * Phaser view for beat-maker: the 8x16 drum grid, the looping playhead and the
 * input wiring. Rules, scoring and levels live in logic.ts/levels.ts/session.ts.
 */
export class BeatMakerScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: BeatMakerSceneCallbacks;
  private readonly session: BeatMakerSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private faces: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private bpmLabel: Phaser.GameObjects.Text | null = null;
  private bpmValue: Phaser.GameObjects.Text | null = null;
  private statusText: Phaser.GameObjects.Text | null = null;
  private readonly stepLabels: Phaser.GameObjects.Text[] = [];
  private readonly rowLabels: Phaser.GameObjects.Text[] = [];
  private readonly keys: KeyNode[] = [];
  private readonly cellNodes: CellNode[] = [];
  private metrics: BoardMetrics = defaultMetrics();

  private cursor: BeatCell = { r: 0, s: 0 };
  private showCursor = false;
  private hoverCell: BeatCell | null = null;
  private flashCell: BeatCell | null = null;
  private flashScale = 1;
  private flashTween: Phaser.Tweens.Tween | null = null;
  private hintPad: BeatCell | null = null;
  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private playing = false;
  private playStep = -1;
  private playAccum = 0;
  private slowPreview = false;
  private onlineControls: BeatMakerOnlineControls | null = null;
  private resultTimer: Phaser.Time.TimerEvent | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;

  constructor(shell: GameShell, callbacks: BeatMakerSceneCallbacks = {}) {
    super("beat-maker");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new BeatMakerSession({
      onHud: () => this.updateHud(),
      onResult: (outcome) => this.handleResult(outcome),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.chrome = this.add.graphics().setDepth(0);
    this.faces = this.add.graphics().setDepth(2);
    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.updateHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
      this.hintTimer?.remove(false);
      this.hintTimer = null;
      this.resultTimer?.remove(false);
      this.resultTimer = null;
      this.flashTween?.stop();
      this.flashTween = null;
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    this.advancePlayback(delta);
  }

  setPaused(paused: boolean): void {
    this.stopPlayback();
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.restart();
    this.afterLevelChange();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cancelResult();
    this.stopPlayback();
    this.session.newGame();
    this.afterLevelChange();
  }

  /** Always replays the current level, even after a clear. */
  replayLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.startLevel(this.session.levelIndex);
    this.afterLevelChange();
  }

  nextLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.nextLevel();
    this.afterLevelChange();
  }

  prevLevel(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.prevLevel();
    this.afterLevelChange();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.cheatLoad(Math.max(1, Math.floor(index)));
    this.afterLevelChange();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    const session = this.session;
    if (this.onlineControls) {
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

  toggleMode(): void {
    if (this.onlineControls) return;
    this.shell.hideDialog("result");
    this.cancelResult();
    this.stopPlayback();
    this.session.setMode(!this.session.campaignMode);
    this.afterLevelChange();
  }

  hint(): void {
    if (this.isFrozen()) return;
    if (!this.session.campaignMode) {
      this.showMessage("No target in free play", WARN);
      return;
    }
    const cell = this.session.hint();
    if (!cell) {
      this.showMessage("Pattern complete", ACCENT);
      return;
    }
    this.hintPad = cell;
    this.refreshCells();
    this.hintTimer?.remove(false);
    this.hintTimer = this.time.delayedCall(2200, () => {
      this.hintTimer = null;
      this.hintPad = null;
      this.refreshCells();
    });
  }

  cheatFillNext(): void {
    if (this.onlineControls) return;
    const cell = this.session.fillNext();
    if (cell) this.flash(cell.r, cell.s);
    this.refreshCells();
    this.updateHud();
  }

  cheatFillAll(): void {
    if (this.onlineControls) return;
    this.session.fillAll();
    this.refreshCells();
    this.updateHud();
  }

  cheatTempo(delta: number): void {
    if (this.onlineControls) {
      this.onlineControls.nudgeBpm(delta);
      return;
    }
    this.session.setBpm(delta);
    this.updateHud();
  }

  cheatToggleSlow(): boolean {
    this.slowPreview = !this.slowPreview;
    return this.slowPreview;
  }

  isSlow(): boolean {
    return this.slowPreview;
  }

  /** The campaign session shared with the online controller. */
  get beatSession(): BeatMakerSession {
    return this.session;
  }

  setOnlineControls(controls: BeatMakerOnlineControls | null): void {
    this.onlineControls = controls;
  }

  /** Redraws grid, HUD and playhead after an online snapshot arrives. */
  refreshOnline(): void {
    this.refreshCells();
    this.updateHud();
    this.updatePlayhead();
  }

  /** Applies the shared playing flag without sending another action. */
  setOnlinePlaying(playing: boolean): void {
    if (playing) this.startPlayback();
    else this.stopPlayback();
  }

  private afterLevelChange(): void {
    this.hintPad = null;
    this.playStep = -1;
    this.updateHud();
    this.refreshCells();
    this.updatePlayhead();
  }

  private isFrozen(): boolean {
    return this.shell.isDialogOpen() || this.shell.isPaused();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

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
    if (event.code === "KeyR") {
      event.preventDefault();
      if (this.shell.isDialogOpen("help")) {
        this.shell.hideDialog("help");
        return;
      }
      if (this.shell.isDialogOpen("cheats")) {
        this.shell.hideDialog("cheats");
        return;
      }
      this.restartLevel();
      return;
    }
    if (event.code === "KeyL") {
      event.preventDefault();
      this.togglePlayback();
      return;
    }
    if (event.code === "KeyN") {
      event.preventDefault();
      this.nextLevel();
      return;
    }
    if (event.code === "KeyB") {
      event.preventDefault();
      this.prevLevel();
      return;
    }
    if (event.code === "KeyF") {
      event.preventDefault();
      this.toggleMode();
      return;
    }
    if (event.code === "KeyK") {
      event.preventDefault();
      this.hint();
      return;
    }
    if (this.isFrozen()) return;

    const moves: Record<string, readonly [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const move = moves[event.code];
    if (move) {
      this.moveCursor(move[0], move[1]);
      event.preventDefault();
      return;
    }
    if (event.key >= "1" && event.key <= "8") {
      this.cursor = { r: Number(event.key) - 1, s: this.cursor.s };
      this.showCursor = true;
      this.refreshCells();
      event.preventDefault();
      return;
    }
    if (event.code === "Minus") {
      this.cheatTempo(-10);
      event.preventDefault();
      return;
    }
    if (event.code === "Equal") {
      this.cheatTempo(10);
      event.preventDefault();
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.tagName === "BUTTON") return;
      this.tapCell(this.cursor.r, this.cursor.s);
      event.preventDefault();
    }
  }

  private toggleHelp(): void {
    this.stopPlayback();
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    this.stopPlayback();
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }

  private pollPad(): void {
    const pressed = {
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      tap: this.shell.consumePress(0, "tap"),
      play: this.shell.consumePress(0, "play"),
      check: this.shell.consumePress(0, "check"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (this.isFrozen()) return;
    if (pressed.up) this.moveCursor(-1, 0);
    if (pressed.down) this.moveCursor(1, 0);
    if (pressed.left) this.moveCursor(0, -1);
    if (pressed.right) this.moveCursor(0, 1);
    if (pressed.tap) this.tapCell(this.cursor.r, this.cursor.s);
    if (pressed.play) this.togglePlayback();
    if (pressed.check) this.checkCampaign();
    if (pressed.hint) this.hint();
  }

  private moveCursor(dr: number, ds: number): void {
    this.showCursor = true;
    this.cursor = {
      r: clamp(this.cursor.r + dr, 0, ROWS - 1),
      s: clamp(this.cursor.s + ds, 0, STEPS - 1),
    };
    this.refreshCells();
  }

  private tapCell(r: number, s: number): void {
    if (this.isFrozen()) return;
    this.showCursor = true;
    this.cursor = { r, s };
    if (this.hintPad?.r === r && this.hintPad.s === s) this.hintPad = null;
    if (this.onlineControls) {
      this.onlineControls.toggle(r, s);
      this.refreshCells();
      return;
    }
    const on = this.session.toggle(r, s);
    this.refreshCells();
    this.updateHud();
    if (on) this.flash(r, s);
  }

  private checkCampaign(): void {
    if (this.onlineControls) return;
    if (!this.session.campaignMode) {
      this.showMessage("Free play has no target", WARN);
      return;
    }
    this.session.check();
  }

  private togglePlayback(): void {
    if (this.onlineControls) {
      this.onlineControls.setPlaying(!this.playing);
      return;
    }
    if (this.playing) this.stopPlayback();
    else this.startPlayback();
  }

  private startPlayback(): void {
    if (this.playing || this.isFrozen()) return;
    this.playing = true;
    this.playStep = 0;
    this.playAccum = 0;
    this.stepForward();
  }

  private stopPlayback(): void {
    if (!this.playing && this.playStep < 0) return;
    this.playing = false;
    this.playStep = -1;
    this.playAccum = 0;
    this.updatePlayhead();
  }

  private advancePlayback(delta: number): void {
    if (!this.playing) return;
    const bpm = this.slowPreview ? this.session.bpm / 2 : this.session.bpm;
    const interval = stepMs(bpm);
    this.playAccum += delta;
    let guard = 0;
    while (this.playAccum >= interval && guard < 8) {
      this.playAccum -= interval;
      this.stepForward();
      guard += 1;
    }
  }

  private stepForward(): void {
    const step = this.playStep;
    for (const cell of this.session.seq) {
      if (cell.s === step) this.flash(cell.r, step);
    }
    this.playStep = (step + 1) % STEPS;
    this.updatePlayhead();
  }

  private updatePlayhead(): void {
    this.stepLabels.forEach((label, s) => {
      const on = this.playing && s === this.playStep;
      label.setColor(on ? hex(COL.playhead) : s % 4 === 0 ? hex(VGA.white) : hex(COL.muted));
    });
    this.refreshCells();
  }

  private flash(r: number, s: number): void {
    this.flashTween?.stop();
    this.flashCell = { r, s };
    this.flashScale = 1.3;
    // The legacy timing window doubles as the visual hit length.
    const duration = clamp(this.session.level.windowMs * 0.5, 40, 100);
    this.flashTween = this.tweens.add({
      targets: this,
      flashScale: 1,
      duration,
      ease: (t: number) => Math.floor(t * 3) / 3,
      onUpdate: () => this.refreshCells(),
      onComplete: () => {
        this.flashCell = null;
        this.flashScale = 1;
        this.refreshCells();
      },
    });
  }

  private showMessage(text: string, color: number): void {
    this.messageText?.destroy();
    const tone = color === DANGER ? VGA.maroon : color === WARN ? VGA.olive : COL.title;
    const label = this.add
      .text(this.metrics.gridX + this.metrics.gridW / 2, this.metrics.toastY, text, {
        ...pixelTextStyle(12, hex(VGA.white), { bold: true }),
        backgroundColor: hex(tone),
        padding: { left: 10, right: 10, top: 5, bottom: 5 },
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.messageText = label;
    this.tweens.add({
      targets: label,
      y: label.y - 16,
      alpha: 0,
      duration: 1200,
      ease: (t: number) => Math.floor(t * 5) / 5,
      onComplete: () => {
        label.destroy();
        if (this.messageText === label) this.messageText = null;
      },
    });
  }

  private cancelResult(): void {
    this.resultTimer?.remove(false);
    this.resultTimer = null;
  }

  private handleResult(outcome: CheckOutcome): void {
    this.updateHud();
    if (!outcome.passed) {
      this.showMessage(`${outcome.score}% - need ${outcome.target}%`, DANGER);
      return;
    }
    this.stopPlayback();
    this.cancelResult();
    this.resultTimer = this.time.delayedCall(350, () => {
      this.resultTimer = null;
      const actions: DialogAction[] = [{ label: "Replay", onClick: () => this.replayLevel() }];
      actions.push({
        label: outcome.level >= CAMPAIGN_LEVELS ? "Level 101+" : "Next level",
        variant: "primary",
        onClick: () => this.nextLevel(),
      });
      const suffix = outcome.newBest ? " New best!" : "";
      const more = outcome.campaignComplete ? " Campaign complete - endless levels are open." : "";
      this.shell.showDialog("result", {
        title: `Level ${outcome.level} Clear`,
        body: `Score ${outcome.score}% (target ${outcome.target}%).${suffix}${more}`,
        actions,
      });
    });
  }

  /* ------------------------------- the board ------------------------------- */

  private buildBoard(): void {
    this.titleText = this.add
      .text(0, 0, "BEAT.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5)
      .setDepth(3);

    for (let s = 0; s < STEPS; s += 1) {
      const label = this.add
        .text(0, 0, String(s + 1), pixelTextStyle(12, hex(COL.muted), { bold: s % 4 === 0 }))
        .setOrigin(0.5)
        .setDepth(3);
      this.stepLabels.push(label);
    }

    for (let r = 0; r < ROWS; r += 1) {
      const label = this.add
        .text(0, 0, TRACK_SHORT[r] ?? `T${r + 1}`, pixelTextStyle(12, hex(VGA.silver), { bold: true }))
        .setOrigin(0, 0.5)
        .setDepth(3);
      this.rowLabels.push(label);
    }

    this.bpmLabel = this.add
      .text(0, 0, "BPM", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(3);
    this.bpmValue = this.add
      .text(0, 0, String(this.session.bpm), pixelTextStyle(24, hex(COL.ink), { family: "display" }))
      .setOrigin(1, 0.5)
      .setDepth(3);
    this.statusText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0.5)
      .setDepth(3);

    for (const id of ["play", "check", "hint", "tempoDown", "tempoUp"] as const) {
      const label = this.add
        .text(0, 0, KEY_LABELS[id], pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5)
        .setDepth(4);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressKey(id));
      hit.on("pointerup", () => this.releaseKey(id));
      hit.on("pointerout", () => this.releaseKey(id));
      this.keys.push({ id, hit, label, pressed: false });
    }

    for (let r = 0; r < ROWS; r += 1) {
      for (let s = 0; s < STEPS; s += 1) {
        const hit = this.add
          .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
          .setDepth(5)
          .setInteractive({ useHandCursor: true });
        hit.on("pointerdown", () => this.tapCell(r, s));
        hit.on("pointerover", () => {
          this.hoverCell = { r, s };
          this.refreshCells();
        });
        hit.on("pointerout", () => {
          if (this.hoverCell?.r === r && this.hoverCell.s === s) {
            this.hoverCell = null;
            this.refreshCells();
          }
        });
        this.cellNodes.push({ hit, r, s });
      }
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    const padBand = padVisible ? Math.min(150, Math.max(84, Math.round(height * 0.18))) : 8;

    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const availH = Math.max(200, height - padBand - margin * 2);
    const winW = Math.max(240, Math.min(width - margin * 2, 760));

    // The grid is width-driven; the window height then follows its content.
    const innerW = winW - 20;
    const labelW = clamp(Math.round(innerW * 0.14), 54, 88);
    const padAreaW = Math.max(64, innerW - 4 - labelW);
    const cellW = Math.max(6, Math.floor(padAreaW / STEPS));
    const naturalCellH = clamp(Math.round(cellW * 1.2), 8, 48);
    const naturalGridH = 4 + HEADER_H + ROWS * naturalCellH + BEAT_H;
    const naturalInnerH = TOOL_H + 8 + naturalGridH + 8 + STATUS_H;
    const winH = Math.min(availH, naturalInnerH + TITLE_H + 24);

    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerH = winH - (TITLE_H + 24);

    const statusH = STATUS_H;
    const statusX = innerX;
    const statusW = innerW;
    const statusY = innerY + innerH - statusH;

    const toolY = innerY;
    const bpmW = 76;
    const bpmH = 32;
    const bpmX = innerX;
    const bpmY = toolY + Math.floor((TOOL_H - bpmH) / 2);
    const tempoVisible = innerW >= 300;
    const tempoW = tempoVisible ? 40 : 0;
    const keysX = bpmX + bpmW + 6 + tempoW;
    const keyW = Math.max(24, Math.floor((innerX + innerW - keysX - KEY_GAP * 2) / 3));
    const keyH = 28;
    const keyY = toolY + Math.floor((TOOL_H - keyH) / 2);

    const gridX = innerX;
    const gridY = toolY + TOOL_H + 8;
    const gridW = innerW;
    const gridH = Math.max(40, statusY - 8 - gridY);

    const gridBandH = Math.max(40, innerH - TOOL_H - 8 - 8 - STATUS_H);
    const cellH = clamp(
      Math.floor((gridBandH - 4 - HEADER_H - BEAT_H) / ROWS),
      6,
      naturalCellH,
    );
    const padX = gridX + 2 + labelW;
    const padY = gridY + 2 + HEADER_H;
    const gap = clamp(Math.round(Math.min(cellW, cellH) * 0.16), 2, 6);
    const padW = Math.max(6, cellW - gap);
    const padH = Math.max(6, cellH - gap);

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
      toolY,
      bpmX,
      bpmY,
      bpmW,
      bpmH,
      tempoVisible,
      keysX,
      keyY,
      keyW,
      keyH,
      gridX,
      gridY,
      gridW,
      gridH,
      padX,
      padY,
      cellW,
      cellH,
      padW,
      padH,
      labelW,
      headerH: HEADER_H,
      beatH: BEAT_H,
      statusX,
      statusY,
      statusW,
      statusH,
      toastY: gridY + HEADER_H + 10,
    };

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.bpmLabel?.setPosition(bpmX + 5, bpmY + Math.floor(bpmH / 2));
    this.bpmValue?.setPosition(bpmX + bpmW - 5, bpmY + Math.floor(bpmH / 2));
    this.statusText?.setPosition(statusX + 6, statusY + Math.floor(statusH / 2));

    this.stepLabels.forEach((label, s) => {
      label.setPosition(padX + s * cellW + Math.floor(cellW / 2), gridY + 2 + Math.floor(HEADER_H / 2));
      label.setVisible(cellW >= 12 || s % 4 === 0);
    });
    this.rowLabels.forEach((label, r) => {
      label.setPosition(gridX + 16, padY + r * cellH + Math.floor(cellH / 2));
      label.setVisible(cellH >= 10);
    });

    for (const key of this.keys) {
      if (key.id === "tempoDown" || key.id === "tempoUp") {
        const x = bpmX + bpmW + 4 + (key.id === "tempoUp" ? 20 : 0);
        key.hit.setPosition(x + 9, bpmY + Math.floor(bpmH / 2)).setSize(18, bpmH - 2);
        this.syncHitArea(key.hit, 18, bpmH - 2);
        key.label.setVisible(tempoVisible);
      } else {
        const index = KEY_ORDER.indexOf(key.id);
        const x = keysX + index * (keyW + KEY_GAP);
        key.hit.setPosition(x + Math.floor(keyW / 2), keyY + Math.floor(keyH / 2)).setSize(keyW, keyH);
        this.syncHitArea(key.hit, keyW, keyH);
        key.label.setVisible(true);
      }
    }

    for (const node of this.cellNodes) {
      const cx = padX + node.s * cellW + Math.floor(cellW / 2);
      const cy = padY + node.r * cellH + Math.floor(cellH / 2);
      node.hit.setPosition(cx, cy);
      // The whole cell is tappable, so dense grids keep no dead zones.
      node.hit.setSize(cellW, cellH);
      this.syncHitArea(node.hit, cellW, cellH);
    }

    this.drawChrome();
    this.refreshCells();
    this.statusText?.setText(this.statusLine());
  }

  /** Shape.setSize does not resize the interactive hit area, so sync it. */
  private syncHitArea(object: Phaser.GameObjects.Rectangle, width: number, height: number): void {
    const input = object.input;
    if (input?.hitArea instanceof Phaser.Geom.Rectangle) input.hitArea.setSize(width, height);
  }

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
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

    // Navy title bar with a stamped sequencer mark and a groove underneath.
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
        L: VGA.lime,
        M: VGA.magenta,
      },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Tempo readout: a sunken paper well with a VT323 number.
    wellRect(g, m.bpmX, m.bpmY, m.bpmW, m.bpmH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Step grid: one big sunken black well with header and gutter bands.
    wellRect(g, m.gridX, m.gridY, m.gridW, m.gridH, COL.well, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, m.gridX + 2, m.gridY + 2, m.gridW - 4, HEADER_H, COL.wellDeep);
    pixelRect(g, m.gridX + 2, m.gridY + 2 + HEADER_H, m.labelW, m.cellH * ROWS, COL.wellDeep);
    pixelRect(
      g,
      m.gridX + 2,
      m.gridY + 2 + HEADER_H + m.cellH * ROWS,
      m.gridW - 4,
      1,
      COL.gridMajor,
    );
    for (let s = 4; s < STEPS; s += 4) {
      pixelRect(g, m.padX + s * m.cellW, m.gridY + 2, 1, HEADER_H, COL.gridMajor);
    }
    for (let r = 0; r < ROWS; r += 1) {
      const skin = TRACK_SKINS[r] ?? FALLBACK_SKIN;
      const cy = m.padY + r * m.cellH + Math.floor(m.cellH / 2);
      const chip = Math.min(8, Math.max(4, m.cellH - 8));
      pixelRect(g, m.gridX + 4, cy - Math.floor(chip / 2), chip, chip, skin.base);
      pixelRect(g, m.gridX + 4, cy - Math.floor(chip / 2), chip, 2, skin.light);
    }

    // Status bar cell.
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
  }

  private refreshCells(): void {
    const g = this.faces;
    if (!g) return;
    g.clear();
    const m = this.metrics;
    if (m.gridW <= 0) return;

    const session = this.session;
    const active = cellSet(session.seq);
    const target = session.campaignMode ? cellSet(session.level.seq) : new Set<number>();
    const playCol = this.playing && this.playStep >= 0 ? this.playStep : -1;

    // Playhead column: a dark navy band behind the pads with a bright header tick.
    if (playCol >= 0) {
      const x = m.padX + playCol * m.cellW;
      pixelRect(g, x, m.padY, m.cellW, m.cellH * ROWS, COL.wellDeep);
      pixelRect(g, x, m.padY, 1, m.cellH * ROWS, COL.title);
      pixelRect(g, x + m.cellW - 1, m.padY, 1, m.cellH * ROWS, COL.title);
      pixelRect(g, x + 1, m.gridY + HEADER_H - 3, Math.max(1, m.cellW - 2), 3, COL.playhead);
    }

    for (const node of this.cellNodes) {
      const key = cellKey(node.r, node.s);
      const on = active.has(key);
      const isTarget = target.has(key);
      const isHint = this.hintPad !== null && this.hintPad.r === node.r && this.hintPad.s === node.s;
      const isCursor =
        this.showCursor && this.cursor.r === node.r && this.cursor.s === node.s;
      const hover =
        this.hoverCell !== null && this.hoverCell.r === node.r && this.hoverCell.s === node.s;
      const wrong = on && session.campaignMode && !isTarget;
      const skin = wrong ? WRONG_SKIN : TRACK_SKINS[node.r] ?? FALLBACK_SKIN;
      const x = m.padX + node.s * m.cellW + Math.floor((m.cellW - m.padW) / 2);
      const y = m.padY + node.r * m.cellH + Math.floor((m.cellH - m.padH) / 2);
      this.drawPad(g, node, x, y, skin, on, isTarget, isHint, isCursor, hover);
    }

    // Beat ruler: one block per step, lit under the playhead.
    const stripY = m.gridY + m.gridH - 2 - m.beatH;
    for (let s = 0; s < STEPS; s += 1) {
      const x = m.padX + s * m.cellW;
      const on = s === playCol;
      const major = s % 4 === 0;
      const w = Math.max(3, m.cellW - 4);
      pixelRect(g, x + 2, stripY + 3, w, 5, on ? COL.playhead : major ? COL.gridMajor : COL.grid);
      if (on) pixelRect(g, x + 2, stripY + 3, w, 2, VGA.white);
    }

    for (const key of this.keys) {
      if (key.id === "tempoDown" || key.id === "tempoUp") {
        if (!m.tempoVisible) continue;
        const x = m.bpmX + m.bpmW + 4 + (key.id === "tempoUp" ? 20 : 0);
        this.drawKey(g, key, x, m.bpmY + 1, 18, m.bpmH - 2);
      } else {
        const index = KEY_ORDER.indexOf(key.id);
        this.drawKey(g, key, m.keysX + index * (m.keyW + KEY_GAP), m.keyY, m.keyW, m.keyH);
      }
    }
  }

  private drawPad(
    g: Phaser.GameObjects.Graphics,
    node: CellNode,
    x: number,
    y: number,
    skin: PadSkin,
    active: boolean,
    target: boolean,
    hint: boolean,
    cursor: boolean,
    hover: boolean,
  ): void {
    const m = this.metrics;
    const flash =
      this.flashCell !== null && this.flashCell.r === node.r && this.flashCell.s === node.s;
    const grow = flash ? Math.min(3, Math.round((this.flashScale - 1) * m.padW * 0.5)) : 0;
    const px = x - grow;
    const py = y - grow;
    const pw = m.padW + grow * 2;
    const ph = m.padH + grow * 2;
    const thickness = Math.min(pw, ph) >= 18 ? 2 : 1;

    if (active) {
      bevelRect(g, px, py, pw, ph, {
        fill: skin.base,
        light: skin.light,
        dark: skin.dark,
        thickness,
      });
      pixelRect(g, px + thickness, py + thickness, pw - thickness * 2, 1, skin.light);
    } else {
      // Off pads stay lane-tinted: dark face, lane-coloured bevel.
      bevelRect(g, px, py, pw, ph, {
        fill: skin.dark,
        light: hover ? skin.light : skin.base,
        dark: VGA.black,
        thickness,
      });
    }

    if (target && !active) {
      // Hollow target marker: inset frame plus a centre pip in the lane colour.
      pixelRect(g, x + 1, y + 1, pw - 2, 1, skin.base);
      pixelRect(g, x + 1, y + ph - 2, pw - 2, 1, skin.base);
      pixelRect(g, x + 1, y + 1, 1, ph - 2, skin.base);
      pixelRect(g, x + pw - 2, y + 1, 1, ph - 2, skin.base);
      const pip = Math.max(2, Math.floor(Math.min(pw, ph) / 5));
      pixelRect(
        g,
        x + Math.floor((pw - pip) / 2),
        y + Math.floor((ph - pip) / 2),
        pip,
        pip,
        skin.base,
      );
    }

    if (cursor) this.drawBrackets(g, x - 2, y - 2, pw + 4, ph + 4, VGA.white);
    else if (hint) this.drawBrackets(g, x - 2, y - 2, pw + 4, ph + 4, COL.reward);
  }

  private drawBrackets(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ): void {
    const t = 2;
    const len = Math.max(4, Math.min(8, Math.floor(Math.min(width, height) / 4)));
    pixelRect(g, x, y, len, t, color);
    pixelRect(g, x, y, t, len, color);
    pixelRect(g, x + width - len, y, len, t, color);
    pixelRect(g, x + width - t, y, t, len, color);
    pixelRect(g, x, y + height - t, len, t, color);
    pixelRect(g, x, y + height - len, t, len, color);
    pixelRect(g, x + width - len, y + height - t, len, t, color);
    pixelRect(g, x + width - t, y + height - len, t, len, color);
  }

  private drawKey(
    g: Phaser.GameObjects.Graphics,
    key: KeyNode,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const active = key.id === "play" && this.playing;
    const fill = active ? COL.title : COL.frame;
    const light = active ? COL.accent : COL.frameLight;
    const dark = active ? COL.titleDeep : COL.frameDark;
    bevelRect(g, x, y, width, height, { fill, light, dark, raised: !key.pressed, thickness: 2 });
    if (!key.pressed) pixelRect(g, x + 2, y + 2, width - 4, 1, light);
    if (key.id === "play") key.label.setText(this.playing ? "STOP" : "PLAY");
    key.label
      .setColor(hex(active ? COL.titleInk : COL.ink))
      .setPosition(x + Math.floor(width / 2), y + Math.floor(height / 2) + (key.pressed ? 1 : 0));
  }

  /* ----------------------------- transport keys ---------------------------- */

  private pressKey(id: KeyId): void {
    const key = this.keys.find((entry) => entry.id === id);
    if (key) {
      key.pressed = true;
      this.refreshCells();
    }
    switch (id) {
      case "play":
        this.togglePlayback();
        break;
      case "check":
        this.checkCampaign();
        break;
      case "hint":
        this.hint();
        break;
      case "tempoDown":
        this.cheatTempo(-10);
        break;
      case "tempoUp":
        this.cheatTempo(10);
        break;
    }
    this.time.delayedCall(120, () => {
      if (!key) return;
      key.pressed = false;
      this.refreshCells();
    });
  }

  private releaseKey(id: KeyId): void {
    const key = this.keys.find((entry) => entry.id === id);
    if (!key || !key.pressed) return;
    key.pressed = false;
    this.refreshCells();
  }

  /* --------------------------------- HUD ----------------------------------- */

  private statusLine(): string {
    const session = this.session;
    const max = Math.max(8, Math.floor((Math.max(80, this.metrics.statusW) - 12) / 7));
    const text = session.campaignMode
      ? `LV ${session.levelIndex} \u00b7 ${session.level.name.toUpperCase()} \u00b7 TARGET ${session.level.targetScore}%`
      : session.seq.length === 0
        ? "FREE PLAY \u00b7 CLICK PADS TO BUILD A BEAT"
        : `FREE PLAY \u00b7 ${session.seq.length} HITS \u00b7 ${session.bpm} BPM`;
    return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
  }

  private updateHud(): void {
    const session = this.session;
    const campaign = session.campaignMode;
    this.shell.setChip("level", campaign ? String(session.levelIndex) : "FREE");
    this.shell.setChip("target", campaign ? `${session.level.targetScore}%` : "-");
    this.shell.setChip("score", campaign ? `${session.score}%` : `${session.seq.length} hits`);
    this.shell.setChip("best", campaign ? `${session.best}%` : "-");
    this.shell.setChip("hits", `${session.seq.length}/${campaign ? session.targetSize : MAX_CHAIN}`);
    this.shell.setChip("tempo", String(session.bpm));
    this.titleMeta?.setText(campaign ? `LV ${session.levelIndex}` : "FREE");
    this.bpmValue?.setText(String(session.bpm));
    this.statusText
      ?.setText(this.statusLine())
      .setColor(hex(session.cleared ? COL.ok : COL.muted));
  }
}
