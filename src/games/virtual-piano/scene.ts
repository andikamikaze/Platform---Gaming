import Phaser from "phaser";
import { tokenColor, tokenValue } from "../../assets/tokens";
import type { GameShell } from "../../shell/GameShell";
import {
  BASE_MAX,
  BASE_MIN,
  BOFF,
  CODE,
  HIGH,
  LABEL,
  LOW,
  PITCH_NAMES,
  type Song,
  type SongEvent,
  challengeKeyMap,
  clamp,
  hslToColor,
  hueOf,
  isBlackMidi,
  midiToName,
  nameOf,
  noteToMidi,
  pc,
} from "./logic";
import { CAMPAIGN_LEVELS, SONGS } from "./levels";
import {
  ChallengeSession,
  type ChallengeLose,
  type ChallengeWin,
  type CheatName,
} from "./session";

const MONO_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";
const UI_FONT = '"Avenir Next", Avenir, "Segoe UI", "Helvetica Neue", Arial, sans-serif';

const BACKGROUND = tokenColor("color-bg", "dark") ?? 0x0a0a12;
const BORDER = tokenColor("color-border", "dark") ?? 0x2b3340;
const ACCENT = tokenColor("color-primary", "dark") ?? 0xb9a8ff;
const HINT = tokenColor("color-warning", "dark") ?? 0xf0b357;
const DANGER = tokenColor("color-danger", "dark") ?? 0xf87171;
const TEXT = tokenValue("color-text", "dark") || "#ecebf5";
const MUTED = tokenValue("color-text-muted", "dark") || "#9aa4b5";

const WHITE_KEY = 0xf1ece1;
const BLACK_KEY = 0x15141b;
const WHITE_DOWN = 0xc7d2fe;
const BLACK_DOWN = 0x4f46e5;

const MODES = ["challenge", "free", "listen", "learn"] as const;
type PianoMode = (typeof MODES)[number];

const MODE_LABELS: Record<PianoMode, string> = {
  challenge: "Challenge",
  free: "Free",
  listen: "Listen",
  learn: "Learn",
};

const PAD_ACTIONS = ["hint", "mode", "song", "octDown", "octUp", "sustain", "play"] as const;
type PadAction = (typeof PAD_ACTIONS)[number];

interface KeyNode {
  midi: number;
  black: boolean;
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  x: number;
  width: number;
  height: number;
}

interface SongNoteState extends SongEvent {
  on: boolean;
  off: boolean;
  hit: boolean;
}

interface Trail {
  midi: number;
  top: number;
  bottom: number;
  live: boolean;
}

interface Burst {
  midi: number;
  life: number;
  max: number;
}

const FALLBACK_SONG: Song = { title: "Free melody", by: "", bpm: 100, ev: [], len: 0 };

export interface VirtualPianoSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for virtual-piano; rules and campaign state live in logic/session. */
export class VirtualPianoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: VirtualPianoSceneCallbacks;
  private readonly session: ChallengeSession;
  private readonly keyNodes = new Map<number, KeyNode>();
  private readonly keys: KeyNode[] = [];
  private readonly held = new Map<number, Set<string>>();
  private readonly pointerKeys = new Map<number, number>();
  private readonly keyboardHeld = new Map<string, number>();
  private readonly downKeys = new Set<number>();
  private readonly songLit = new Set<number>();
  private readonly challengeKeys = new Map<string, number>();
  private readonly trails: Trail[] = [];
  private readonly bursts: Burst[] = [];

  private lane: Phaser.GameObjects.Graphics | null = null;
  private headline: Phaser.GameObjects.Text | null = null;
  private subline: Phaser.GameObjects.Text | null = null;
  private mode: PianoMode = "challenge";
  private base = 4;
  private sustain = false;
  private labelStyle: "notes" | "keys" | "off" = "notes";
  private songIndex = 0;
  private songState: SongNoteState[] = [];
  private songT = -2.4;
  private songPlaying = true;
  private learnIndex = 0;
  private waiting: SongNoteState | null = null;
  private learnHits = 0;
  private learnMisses = 0;
  private learnFirstTry = true;
  private learnDone = false;
  private hintKey = -1;
  private wrongKey = -1;
  private keyboardTop = 0;
  private laneTop = 0;
  private lastNote = "\u2013";

  constructor(shell: GameShell, callbacks: VirtualPianoSceneCallbacks = {}) {
    super("virtual-piano");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new ChallengeSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleChallengeWin(result),
      onLose: (result) => this.handleChallengeLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(BACKGROUND);
    this.input.addPointer(3);
    this.challengeKeys.clear();
    for (const [letter, midi] of challengeKeyMap()) this.challengeKeys.set(letter, midi);

    this.buildKeys();
    this.lane = this.add.graphics().setDepth(0);
    this.headline = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, color: TEXT, fontStyle: "bold" })
      .setOrigin(0.5, 0)
      .setDepth(5);
    this.subline = this.add
      .text(0, 0, "", { fontFamily: UI_FONT, color: MUTED, align: "center" })
      .setOrigin(0.5, 0)
      .setDepth(5);

    this.bindInput();
    this.layout();
    this.session.start(this.session.levelIndex);
    this.updateChallengeHint();
    this.setStatus(this.challengeIntro());
    this.applyLabels();
    this.updateHud();
    this.drawLane();

    this.scale.on("resize", this.layout, this);
    window.addEventListener("blur", this.handleBlur);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKeyDown, this);
      this.input.keyboard?.off("keyup", this.handleKeyUp, this);
      window.removeEventListener("blur", this.handleBlur);
    });
  }

  update(time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;
    const dt = Math.min(0.05, Math.max(0, delta) / 1000);
    if (this.mode === "listen" || this.mode === "learn") this.advanceSong(dt);
    this.updateTrails(dt);
    this.updateBursts(dt);
    this.drawLane();
    this.pulseHint(time);
  }

  /* ------------------------------ lifecycle ------------------------------- */

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    if (this.mode === "challenge") {
      this.session.restart();
      this.updateChallengeHint();
      this.setStatus(this.challengeIntro());
    } else {
      this.resetSong(-2.4);
      this.songPlaying = true;
      this.setStatus(this.mode === "free" ? "Free play - hit any key." : this.currentSong().title);
    }
    this.updateHud();
    this.drawLane();
  }

  cheatEnabled(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): boolean {
    const on = this.session.toggleCheat(name);
    this.applyLabels();
    this.updateHud();
    return on;
  }

  skipLevelCheat(): void {
    if (this.mode !== "challenge") {
      this.setStatus("Skip clears challenge levels; switch to Challenge first.");
      return;
    }
    this.shell.hideDialog("cheats");
    this.session.skipLevel();
    this.updateChallengeHint();
    this.updateHud();
  }

  resetProgressCheat(): void {
    this.shell.hideDialog("cheats");
    this.session.resetProgress();
    this.updateChallengeHint();
    this.updateHud();
    this.setStatus(this.challengeIntro());
  }

  cycleLabels(): void {
    this.labelStyle = this.labelStyle === "notes" ? "keys" : this.labelStyle === "keys" ? "off" : "notes";
    this.applyLabels();
  }

  hint(): void {
    if (this.mode === "challenge") {
      this.updateChallengeHint();
      this.setStatus(`Aim for ${this.session.targetNote ?? "\u2013"}`);
      this.pulseKey(this.hintKey);
    } else if (this.mode === "learn") {
      const target = this.waiting ?? this.nextLearnEvent();
      if (target) this.pulseKey(target.n);
    }
  }

  setMode(mode: PianoMode): void {
    if (!MODES.includes(mode)) return;
    this.releaseAll();
    this.songLit.clear();
    this.hintKey = -1;
    this.wrongKey = -1;
    this.mode = mode;
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");

    if (mode === "challenge") {
      this.session.start(this.session.levelIndex);
      this.songPlaying = false;
      this.updateChallengeHint();
      this.setStatus(this.challengeIntro());
    } else {
      this.resetSong(-2.4);
      this.songPlaying = true;
      this.setStatus(
        mode === "free"
          ? "Play anything - tap the keys or use Z.. / and Q.. ] on the computer keyboard."
          : `${MODE_LABELS[mode]}: ${this.currentSong().title}`,
      );
    }
    this.applyLabels();
    this.paintAllKeys();
    this.paintHeadline();
    this.updateHud();
    this.drawLane();
  }

  /* -------------------------------- board --------------------------------- */

  private buildKeys(): void {
    for (let midi = LOW; midi <= HIGH; midi += 1) {
      const black = isBlackMidi(midi);
      const rect = this.add
        .rectangle(0, 0, 10, 10, black ? BLACK_KEY : WHITE_KEY)
        .setOrigin(0.5, 0)
        .setStrokeStyle(1, BORDER, 0.8)
        .setInteractive({ useHandCursor: true });
      rect.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer, midi));
      rect.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));
      rect.on("pointerout", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

      const label = this.add
        .text(0, 0, "", {
          fontFamily: MONO_FONT,
          color: black ? "#b9b6cc" : "#5b5548",
          fontStyle: "bold",
        })
        .setOrigin(0.5, 1);

      const node: KeyNode = { midi, black, rect, label, x: 0, width: 0, height: 0 };
      this.keys.push(node);
      this.keyNodes.set(midi, node);
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    /* The shell's touch pad is an overlay at the bottom of the stage: keep the
       keyboard above it so the pad buttons never cover playable keys. */
    const padReserve = clamp(height * 0.12, 76, 110);
    const availableHeight = Math.max(160, height - padReserve);
    const keyboardHeight = clamp(availableHeight * 0.34, 96, 220);
    this.keyboardTop = availableHeight - keyboardHeight;
    this.laneTop = 64;

    const whites = this.keys.filter((node) => !node.black).length || 1;
    const whiteWidth = width / whites;
    let whiteIndex = 0;

    for (const node of this.keys) {
      if (!node.black) {
        node.x = whiteIndex * whiteWidth + whiteWidth / 2;
        node.width = Math.max(8, whiteWidth - 2);
        node.height = keyboardHeight;
        node.rect.setPosition(node.x, this.keyboardTop).setDisplaySize(node.width, keyboardHeight);
        node.label.setPosition(node.x, this.keyboardTop + keyboardHeight - 7);
        whiteIndex += 1;
      } else {
        const w = Math.max(5, whiteWidth * 0.62);
        node.x = whiteIndex * whiteWidth + (BOFF[pc(node.midi)] ?? 0) * whiteWidth;
        node.width = w;
        node.height = keyboardHeight * 0.62;
        node.rect.setPosition(node.x, this.keyboardTop).setDisplaySize(w, node.height);
        node.label.setPosition(node.x, this.keyboardTop + node.height - 5);
      }
      node.rect.setDepth(node.black ? 3 : 1);
      node.label.setDepth(node.black ? 4 : 2);
      node.label.setFontSize(clamp(Math.round(whiteWidth * 0.34), 8, 12));
    }

    this.headline
      ?.setPosition(width / 2, 10)
      .setFontSize(clamp(Math.round(width * 0.024), 13, 18))
      .setWordWrapWidth(Math.max(80, width - 24));
    this.subline
      ?.setPosition(width / 2, 36)
      .setFontSize(clamp(Math.round(width * 0.016), 10, 13))
      .setWordWrapWidth(Math.max(80, width - 24));

    this.drawLane();
  }

  private paintKey(midi: number): void {
    const node = this.keyNodes.get(midi);
    if (!node) return;
    const active = this.downKeys.has(midi) || this.songLit.has(midi);
    let fill = node.black ? BLACK_KEY : WHITE_KEY;
    if (active) fill = node.black ? BLACK_DOWN : WHITE_DOWN;
    if (this.wrongKey === midi) fill = DANGER;
    node.rect.setFillStyle(fill, 1);
    const hint = this.hintKey === midi;
    node.rect.setStrokeStyle(hint ? 2 : 1, hint ? HINT : BORDER, hint ? 1 : 0.7);
  }

  private paintAllKeys(): void {
    for (const node of this.keys) this.paintKey(node.midi);
  }

  private applyLabels(): void {
    const style =
      this.labelStyle === "off" && this.session.cheats.labels ? "notes" : this.labelStyle;
    const visible = this.session.cheats.labels || this.labelStyle !== "off";
    for (const node of this.keys) {
      if (!visible) {
        node.label.setVisible(false);
        continue;
      }
      const text =
        style === "keys"
          ? (LABEL[node.midi] ?? "")
          : node.black
            ? (PITCH_NAMES[pc(node.midi)] ?? "")
            : nameOf(node.midi);
      node.label.setText(text).setVisible(text.length > 0);
    }
  }

  /* --------------------------------- input -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKeyDown, this);
    this.input.keyboard?.on("keyup", this.handleKeyUp, this);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.repeat) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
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
    if (event.code === "KeyR") {
      event.preventDefault();
      this.restartLevel();
      return;
    }
    if (event.code === "KeyP" || event.code === "Escape") return;
    if (event.code === "KeyM") {
      event.preventDefault();
      this.cycleMode();
      return;
    }
    if (event.code === "ArrowLeft") {
      event.preventDefault();
      this.cycleSong(-1);
      return;
    }
    if (event.code === "ArrowRight") {
      event.preventDefault();
      this.cycleSong(1);
      return;
    }
    if (event.code === "ArrowUp") {
      event.preventDefault();
      this.shiftOctave(1);
      return;
    }
    if (event.code === "ArrowDown") {
      event.preventDefault();
      this.shiftOctave(-1);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.togglePlay();
      return;
    }

    if (this.isFrozen()) return;
    const midi = this.midiForKey(event);
    if (midi === null) return;
    event.preventDefault();
    this.keyboardHeld.set(event.code, midi);
    this.pressMidi(midi, `k${event.code}`);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    const midi = this.keyboardHeld.get(event.code);
    if (midi === undefined) return;
    this.keyboardHeld.delete(event.code);
    this.releaseMidi(midi, `k${event.code}`);
  }

  private midiForKey(event: KeyboardEvent): number | null {
    if (this.mode === "challenge") {
      const letter = (event.key || "").toLowerCase();
      const mapped = this.challengeKeys.get(letter);
      if (mapped !== undefined) return mapped;
      return CODE[event.code] ?? null;
    }
    const codeMidi = CODE[event.code];
    if (codeMidi === undefined) return null;
    return clamp(codeMidi + (this.base - 4) * 12, LOW, HIGH);
  }

  private onPointerDown(pointer: Phaser.Input.Pointer, midi: number): void {
    if (this.isFrozen()) return;
    this.pointerKeys.set(pointer.id, midi);
    this.pressMidi(midi, `p${pointer.id}`);
  }

  private onPointerUp(pointer: Phaser.Input.Pointer): void {
    const midi = this.pointerKeys.get(pointer.id);
    if (midi === undefined) return;
    this.pointerKeys.delete(pointer.id);
    this.releaseMidi(midi, `p${pointer.id}`);
  }

  private pressMidi(midi: number, source: string): void {
    if (midi < LOW || midi > HIGH) return;
    let sources = this.held.get(midi);
    if (!sources) {
      sources = new Set();
      this.held.set(midi, sources);
    }
    const wasDown = sources.size > 0;
    sources.add(source);
    this.downKeys.add(midi);
    this.lastNote = nameOf(midi);
    this.paintKey(midi);
    if (wasDown && source !== "song") return;

    this.spawnBurst(midi);
    if (this.mode === "challenge") this.handleChallengeNote(midiToName(midi));
    else if (this.mode === "learn") this.handleLearnNote(midi);
    else if (this.mode === "free") this.startTrail(midi);
    this.updateHud();
  }

  private releaseMidi(midi: number, source: string): void {
    const sources = this.held.get(midi);
    if (!sources) return;
    sources.delete(source);
    if (sources.size > 0) return;
    this.held.delete(midi);
    this.downKeys.delete(midi);
    this.paintKey(midi);
    if (this.mode === "free") this.endTrail(midi);
    this.updateHud();
  }

  private releaseAll(): void {
    for (const [midi, sourceSet] of [...this.held.entries()]) {
      for (const source of [...sourceSet]) this.releaseMidi(midi, source);
    }
    this.keyboardHeld.clear();
    this.pointerKeys.clear();
    this.downKeys.clear();
    this.paintAllKeys();
  }

  private readonly handleBlur = (): void => {
    this.releaseAll();
  };

  /* -------------------------------- pads ---------------------------------- */

  private pollPad(): void {
    for (const action of PAD_ACTIONS) {
      if (this.shell.consumePress(0, action)) this.handlePad(action);
    }
  }

  private handlePad(action: PadAction): void {
    switch (action) {
      case "hint":
        this.hint();
        break;
      case "mode":
        this.cycleMode();
        break;
      case "song":
        this.cycleSong(1);
        break;
      case "octDown":
        this.shiftOctave(-1);
        break;
      case "octUp":
        this.shiftOctave(1);
        break;
      case "sustain":
        this.toggleSustain();
        break;
      case "play":
        this.togglePlay();
        break;
    }
  }

  private cycleMode(): void {
    const index = MODES.indexOf(this.mode);
    const next = MODES[(index + 1) % MODES.length] ?? "challenge";
    this.setMode(next);
  }

  private shiftOctave(delta: number): void {
    if (this.mode === "challenge") {
      this.setStatus("Octave shift is locked during the challenge.");
      return;
    }
    this.base = clamp(this.base + delta, BASE_MIN, BASE_MAX);
    this.setStatus(`Computer keyboard octave: C${this.base} to B${this.base + 1}`);
  }

  private toggleSustain(): void {
    this.sustain = !this.sustain;
    this.setStatus(`Sustain ${this.sustain ? "on" : "off"}`);
  }

  private togglePlay(): void {
    if (this.mode !== "listen" && this.mode !== "learn") return;
    this.songPlaying = !this.songPlaying;
    if (!this.songPlaying) {
      this.songLit.clear();
      this.paintAllKeys();
    }
    this.setStatus(`${this.songPlaying ? "Playing" : "Paused"} - ${this.currentSong().title}`);
  }

  /* ------------------------------- challenge ------------------------------ */

  private handleChallengeNote(note: string): void {
    if (this.mode !== "challenge" || this.isFrozen()) return;
    const result = this.session.press(note);
    if (result === "ignored") return;

    if (result === "wrong" || result === "lose") {
      const midi = noteToMidi(note);
      if (midi !== null) this.flashWrong(midi);
      this.setStatus(
        `Oops, that was ${note} - aim for ${this.session.targetNote ?? "-"} ` +
          `(${this.session.mistakes}/${this.session.allowed})`,
      );
    } else if (result === "progress") {
      this.setStatus(`Nice - ${this.session.totalNotes - this.session.progress} notes to go`);
    } else if (result === "no-wrong") {
      this.setStatus(`No-wrong cheat - aim for ${this.session.targetNote ?? "-"}`);
    }
    this.updateChallengeHint();
    this.updateHud();
  }

  private updateChallengeHint(): void {
    if (this.mode !== "challenge") return;
    const target = this.session.targetNote;
    this.hintKey = target === null ? -1 : (noteToMidi(target) ?? -1);
    this.paintAllKeys();
  }

  private challengeIntro(): string {
    const level = this.session.level;
    return (
      `Level ${this.session.levelIndex}: ${level.name} - repeat ${this.session.totalNotes} notes. ` +
      `Target ${level.targetScore}%, ${this.session.allowed} misses allowed.`
    );
  }

  private handleChallengeWin(result: ChallengeWin): void {
    this.setStatus(`Level ${result.level} cleared!`);
    this.updateHud();
    this.time.delayedCall(350, () => {
      if (!this.scene.isActive()) return;
      const next = result.nextLevel;
      this.shell.showDialog("result", {
        title: result.level >= CAMPAIGN_LEVELS ? "Campaign cleared!" : "Level clear!",
        body:
          `Level ${result.level} \u00b7 ${result.mistakes} miss${result.mistakes === 1 ? "" : "es"} \u00b7 ` +
          `best ${result.bestScore}%. ` +
          (next > CAMPAIGN_LEVELS ? `Endless level ${next} is ready.` : `Next: level ${next}.`),
        actions: [
          { label: "Retry", onClick: () => this.retryLevel() },
          {
            label: next > CAMPAIGN_LEVELS ? "Next endless level" : "Next level",
            variant: "primary",
            onClick: () => this.nextLevel(),
          },
          { label: "Free play", onClick: () => this.setMode("free") },
        ],
      });
    });
  }

  private handleChallengeLose(result: ChallengeLose): void {
    this.setStatus("Challenge failed");
    this.updateHud();
    this.time.delayedCall(300, () => {
      if (!this.scene.isActive()) return;
      this.shell.showDialog("result", {
        title: "Too many wrong notes",
        body:
          `Level ${result.level} \u00b7 ${result.name}: you got ${result.progress}/${result.total} notes ` +
          `with ${result.mistakes} misses (${result.allowed} allowed). Try again!`,
        actions: [
          { label: "Retry", variant: "primary", onClick: () => this.retryLevel() },
          { label: "Free play", onClick: () => this.setMode("free") },
        ],
      });
    });
  }

  private retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.updateChallengeHint();
    this.updateHud();
    this.setStatus(this.challengeIntro());
  }

  private nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.updateChallengeHint();
    this.updateHud();
    this.setStatus(this.challengeIntro());
  }

  private flashWrong(midi: number): void {
    this.wrongKey = midi;
    this.paintKey(midi);
    this.time.delayedCall(280, () => {
      if (this.wrongKey !== midi) return;
      this.wrongKey = -1;
      this.paintKey(midi);
    });
  }

  private pulseKey(midi: number): void {
    const node = this.keyNodes.get(midi);
    if (!node || midi < 0) return;
    this.tweens.add({
      targets: node.rect,
      alpha: { from: 1, to: 0.4 },
      duration: 130,
      yoyo: true,
      repeat: 3,
      onComplete: () => node.rect.setAlpha(1),
    });
  }

  /** Keeps the hint outline breathing without touching the fill colour. */
  private pulseHint(time: number): void {
    if (this.mode !== "challenge" || this.hintKey < 0) return;
    const node = this.keyNodes.get(this.hintKey);
    if (!node) return;
    const pulse = 0.65 + 0.35 * Math.sin(time / 180);
    node.rect.setStrokeStyle(2, HINT, pulse);
  }

  /* -------------------------------- songs --------------------------------- */

  private currentSong(): Song {
    return SONGS[this.songIndex] ?? SONGS[0] ?? FALLBACK_SONG;
  }

  private cycleSong(delta: number): void {
    if (this.mode === "challenge" || this.mode === "free") {
      this.setStatus("Song select works in Listen and Learn.");
      return;
    }
    const count = Math.max(1, SONGS.length);
    this.songIndex = (this.songIndex + delta + count) % count;
    this.resetSong(-2.4);
    this.songPlaying = true;
    this.paintHeadline();
    this.setStatus(`${MODE_LABELS[this.mode]}: ${this.currentSong().title}`);
    this.updateHud();
  }

  private resetSong(pre: number): void {
    this.songLit.clear();
    const song = this.currentSong();
    const events = this.mode === "learn" ? song.ev.filter((event) => event.mel) : song.ev;
    this.songState = events.map((event) => ({ ...event, on: false, off: false, hit: false }));
    this.songT = pre;
    this.learnIndex = 0;
    this.waiting = null;
    this.learnHits = 0;
    this.learnMisses = 0;
    this.learnFirstTry = true;
    this.learnDone = false;
    this.paintAllKeys();
    this.updateHud();
  }

  private nextLearnEvent(): SongNoteState | null {
    while (this.learnIndex < this.songState.length && this.songState[this.learnIndex]?.hit) {
      this.learnIndex += 1;
    }
    return this.songState[this.learnIndex] ?? null;
  }

  private advanceSong(dt: number): void {
    if (this.learnDone || !this.songPlaying) return;
    const song = this.currentSong();
    const bps = (Math.max(30, song.bpm) / 60) * (this.session.cheats.slow ? 0.5 : 1);
    let next = this.songT + dt * bps;

    if (this.mode === "learn") {
      const target = this.nextLearnEvent();
      if (target && next >= target.t) {
        next = target.t;
        if (this.waiting !== target) {
          this.waiting = target;
          this.hintKey = target.n;
          this.paintAllKeys();
          this.updateHud();
        }
      }
    }

    this.songT = next;
    for (const event of this.songState) {
      if (!event.on && event.t <= this.songT) {
        event.on = true;
        if (this.mode === "listen") {
          this.songLit.add(event.n);
          this.paintKey(event.n);
        }
      }
      if (event.on && !event.off && this.songT >= event.t + event.d * 0.96) {
        event.off = true;
        if (this.mode === "listen") {
          this.songLit.delete(event.n);
          this.paintKey(event.n);
        }
      }
    }

    if (this.mode === "listen" && this.songT > song.len + 2) this.resetSong(-2.4);
  }

  private handleLearnNote(midi: number): void {
    if (this.mode !== "learn" || this.learnDone) return;
    const target = this.waiting ?? this.nextLearnEvent();
    if (!target) return;
    const ahead = target.t - this.songT;

    if (target.n === midi && ahead <= 0.6) {
      target.hit = true;
      if (this.learnFirstTry) this.learnHits += 1;
      this.learnFirstTry = true;
      this.waiting = null;
      this.hintKey = -1;
      this.learnIndex += 1;
      this.paintAllKeys();
      this.updateHud();
      if (!this.nextLearnEvent()) this.finishLearn();
    } else if (!this.session.cheats.noWrong) {
      this.learnFirstTry = false;
      this.learnMisses += 1;
      this.flashWrong(midi);
      this.updateHud();
    }
  }

  private finishLearn(): void {
    this.learnDone = true;
    const total = this.songState.length;
    const accuracy = total > 0 ? Math.round((this.learnHits / total) * 100) : 0;
    this.setStatus(`Learn complete - ${accuracy}% first-try accuracy.`);
    this.updateHud();
    this.time.delayedCall(500, () => {
      if (!this.scene.isActive()) return;
      this.shell.showDialog("result", {
        title: accuracy >= 70 ? "Bravissimo!" : "Keep practicing",
        body: `${this.learnHits} of ${total} notes found on the first try \u00b7 ${accuracy}% accuracy.`,
        actions: [
          { label: "Try again", onClick: () => this.restartLevel() },
          { label: "Listen", variant: "primary", onClick: () => this.setMode("listen") },
        ],
      });
    });
  }

  /* ------------------------------- drawing -------------------------------- */

  private startTrail(midi: number): void {
    this.trails.push({ midi, top: this.keyboardTop, bottom: this.keyboardTop, live: true });
  }

  private endTrail(midi: number): void {
    for (let index = this.trails.length - 1; index >= 0; index -= 1) {
      const trail = this.trails[index];
      if (trail && trail.midi === midi && trail.live) {
        trail.live = false;
        break;
      }
    }
  }

  private updateTrails(dt: number): void {
    const rise = (this.keyboardTop - this.laneTop) / 1.8;
    for (let index = this.trails.length - 1; index >= 0; index -= 1) {
      const trail = this.trails[index];
      if (!trail) continue;
      trail.top -= rise * dt;
      if (!trail.live) trail.bottom -= rise * dt * (this.sustain ? 0.35 : 1);
      if (trail.bottom < this.laneTop - 10) this.trails.splice(index, 1);
    }
  }

  private spawnBurst(midi: number): void {
    this.bursts.push({ midi, life: 0, max: 0.5 });
    if (this.bursts.length > 48) this.bursts.shift();
  }

  private updateBursts(dt: number): void {
    for (let index = this.bursts.length - 1; index >= 0; index -= 1) {
      const burst = this.bursts[index];
      if (!burst) continue;
      burst.life += dt;
      if (burst.life >= burst.max) this.bursts.splice(index, 1);
    }
  }

  private drawLane(): void {
    const graphics = this.lane;
    if (!graphics) return;
    graphics.clear();
    if (this.mode === "challenge") {
      this.drawChallengeStrip(graphics);
      return;
    }
    if (this.mode === "free") {
      this.drawTrails(graphics);
      this.drawBursts(graphics);
      return;
    }
    this.drawFallingNotes(graphics);
    this.drawBursts(graphics);
  }

  private drawFallingNotes(graphics: Phaser.GameObjects.Graphics): void {
    const span = Math.max(40, this.keyboardTop - this.laneTop);
    const pixelsPerBeat = span / 2.7;
    for (const event of this.songState) {
      const bottom = this.keyboardTop - (event.t - this.songT) * pixelsPerBeat;
      const height = Math.max(5, (event.d - 0.06) * pixelsPerBeat);
      const top = bottom - height;
      if (top > this.keyboardTop + 4) continue;
      if (bottom < this.laneTop - 4) break;
      const node = this.keyNodes.get(event.n);
      if (!node) continue;
      const width = Math.max(4, node.width * (node.black ? 0.86 : 0.7));
      const color = hslToColor(hueOf(event.n), 95, 64);
      const alpha = event.mel ? (event.hit ? 0.35 : 0.9) : 0.55;
      graphics.fillStyle(color, alpha * 0.22);
      graphics.fillRoundedRect(node.x - width / 2 - 3, top - 3, width + 6, height + 6, 8);
      graphics.fillStyle(color, alpha);
      graphics.fillRoundedRect(node.x - width / 2, top, width, height, 6);
      graphics.fillStyle(0xffffff, alpha * 0.35);
      graphics.fillRoundedRect(
        node.x - width * 0.09,
        top + 3,
        width * 0.18,
        Math.max(0, height - 6),
        Math.max(1, width * 0.09),
      );
    }
  }

  private drawChallengeStrip(graphics: Phaser.GameObjects.Graphics): void {
    const notes = this.session.level.notes;
    if (notes.length === 0) return;
    const width = this.scale.width;
    const step = clamp((width - 40) / 9, 22, 48);
    const maxVisible = Math.max(3, Math.floor((width - 40) / step));
    const from = Math.max(0, this.session.progress - Math.floor(maxVisible / 2));
    const to = Math.min(notes.length, from + maxVisible);
    const center = width / 2;
    const y = (this.laneTop + this.keyboardTop) / 2;

    for (let index = from; index < to; index += 1) {
      const note = notes[index];
      if (!note) continue;
      const midi = noteToMidi(note);
      if (midi === null) continue;
      const x = center + (index - this.session.progress) * step;
      const active = index === this.session.progress && !this.session.over;
      const done = index < this.session.progress;
      const color = hslToColor(hueOf(midi), 95, done ? 42 : active ? 70 : 55);
      graphics.fillStyle(color, done ? 0.28 : active ? 0.95 : 0.5);
      graphics.fillRoundedRect(x - step * 0.32, y - 12, step * 0.64, 24, 7);
      if (active) {
        graphics.lineStyle(2, ACCENT, 0.9);
        graphics.strokeRoundedRect(x - step * 0.32 - 2, y - 14, step * 0.64 + 4, 28, 9);
      }
    }
  }

  private drawTrails(graphics: Phaser.GameObjects.Graphics): void {
    for (const trail of this.trails) {
      const node = this.keyNodes.get(trail.midi);
      if (!node) continue;
      const width = Math.max(4, node.width * 0.7);
      const height = Math.max(0, trail.bottom - trail.top);
      if (height < 1) continue;
      const color = hslToColor(hueOf(trail.midi), 95, 66);
      graphics.fillStyle(color, 0.18);
      graphics.fillRoundedRect(node.x - width / 2 - 2, trail.top, width + 4, height, 8);
      graphics.fillStyle(color, 0.8);
      graphics.fillRoundedRect(node.x - width / 2, trail.top, width, height, 6);
    }
  }

  private drawBursts(graphics: Phaser.GameObjects.Graphics): void {
    for (const burst of this.bursts) {
      const node = this.keyNodes.get(burst.midi);
      if (!node) continue;
      const progress = burst.life / burst.max;
      const radius = 8 + 34 * progress;
      graphics.fillStyle(hslToColor(hueOf(burst.midi), 100, 80), 0.5 * (1 - progress));
      graphics.fillCircle(node.x, this.keyboardTop, radius);
    }
  }

  /* --------------------------------- HUD ---------------------------------- */

  private paintHeadline(): void {
    if (this.mode === "challenge") {
      this.headline?.setText(
        `Challenge \u00b7 Level ${this.session.levelIndex} \u00b7 ${this.session.level.name}`,
      );
    } else if (this.mode === "free") {
      this.headline?.setText("Free play");
    } else {
      this.headline?.setText(`${MODE_LABELS[this.mode]} \u00b7 ${this.currentSong().title}`);
    }
  }

  private setStatus(text: string): void {
    this.subline?.setText(text);
    this.paintHeadline();
  }

  private updateHud(): void {
    this.shell.setChip("mode", MODE_LABELS[this.mode].toUpperCase());
    if (this.mode === "challenge") {
      const session = this.session;
      this.shell.setChip("level", session.levelLabel);
      this.shell.setChip("note", displayNote(session.targetNote));
      this.shell.setChip("progress", `${session.progress}/${session.totalNotes}`);
      this.shell.setChip("miss", `${session.mistakes}/${session.allowed}`);
      this.shell.setChip("accuracy", `${session.accuracy}%`);
      this.shell.setChip("best", `${session.bestScore}%`);
      return;
    }
    if (this.mode === "listen" || this.mode === "learn") {
      const total = this.songState.length;
      const target = this.waiting ?? this.nextLearnEvent();
      this.shell.setChip("level", `${this.songIndex + 1}/${Math.max(1, SONGS.length)}`);
      this.shell.setChip("note", target ? nameOf(target.n) : "\u2013");
      this.shell.setChip(
        "progress",
        this.mode === "learn" ? `${this.learnHits}/${total}` : `${Math.max(0, Math.round(this.songT))}s`,
      );
      this.shell.setChip("miss", String(this.learnMisses));
      this.shell.setChip(
        "accuracy",
        this.mode === "learn" && total > 0 ? `${Math.round((this.learnHits / total) * 100)}%` : "\u2013",
      );
      this.shell.setChip("best", `${this.session.bestScore}%`);
      return;
    }
    this.shell.setChip("level", "FREE");
    this.shell.setChip("note", this.lastNote);
    this.shell.setChip("progress", String(this.downKeys.size));
    this.shell.setChip("miss", "\u2013");
    this.shell.setChip("accuracy", "\u2013");
    this.shell.setChip("best", `${this.session.bestScore}%`);
  }

}

function displayNote(note: string | null): string {
  if (!note) return "\u2013";
  return note.replace("#", "\u266f");
}
