/*
 * Phaser view for virtual-piano. Rules and campaign state live in
 * logic.ts/session.ts; this file draws the OS 9x piano window - a silver frame
 * on a dithered teal desktop, beveled ivory and black keys, a black note lane,
 * chunky octave buttons and a VT323 active-note well - and wires pointer,
 * keyboard and touch-pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipseOutline,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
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

const C = cartridge("virtual-piano");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const DESKTOP = VGA.teal;
const DESKTOP_DEEP = MIX.deepTeal;
const CHROME = VGA.silver;
const CHROME_LIGHT = VGA.white;
const CHROME_DARK = MIX.inkMuted;
const TITLE = VGA.navy;
const TITLE_DEEP = MIX.deepNavy;
const PAPER = VGA.white;
const INK = VGA.black;
const MUTED = MIX.inkMuted;
const ACCENT = C.accent;
const HINT = C.reward;

/* Keyboard faces: ivory slabs, black blocks, sunken pressed states. */
const IVORY = MIX.silverLight;
const IVORY_LIGHT = VGA.white;
const IVORY_DARK = VGA.gray;
const BLACK_FACE = VGA.black;
const BLACK_LIGHT = VGA.gray;
const PRESS_FACE = VGA.navy;
const PRESS_LIGHT = ACCENT;
const PRESS_DARK = VGA.black;
const WRONG_FACE = VGA.red;
const WRONG_DARK = VGA.maroon;

const TITLE_H = 22;
const FRAME = 4;

/** Small stamped music note for the title bar. */
const TITLE_ICON = [
  "....XX....",
  "....XX....",
  "....XX....",
  "....XX....",
  "...XXX....",
  ".XXXX..XX.",
  "XXXXX.XXXX",
  "XXXX..XXXX",
  ".XX....XX.",
] as const;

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

interface PianoLayout {
  winX: number;
  winY: number;
  winW: number;
  winH: number;
  titleX: number;
  titleY: number;
  titleW: number;
  headerX: number;
  headerY: number;
  headerW: number;
  headerH: number;
  laneX: number;
  laneY: number;
  laneW: number;
  laneH: number;
  keyX: number;
  keyY: number;
  keyW: number;
  keyH: number;
  footerY: number;
  footerH: number;
  statusX: number;
  statusY: number;
  statusW: number;
  statusH: number;
  noteWellX: number;
  noteWellY: number;
  noteWellW: number;
  noteWellH: number;
  octX: number;
  octY: number;
  octW: number;
  octH: number;
}

function defaultLayout(): PianoLayout {
  return {
    winX: 0,
    winY: 0,
    winW: 640,
    winH: 480,
    titleX: 0,
    titleY: 0,
    titleW: 640,
    headerX: 0,
    headerY: 0,
    headerW: 640,
    headerH: 18,
    laneX: 0,
    laneY: 0,
    laneW: 640,
    laneH: 200,
    keyX: 0,
    keyY: 200,
    keyW: 640,
    keyH: 120,
    footerY: 0,
    footerH: 30,
    statusX: 0,
    statusY: 0,
    statusW: 640,
    statusH: 18,
    noteWellX: 0,
    noteWellY: 0,
    noteWellW: 100,
    noteWellH: 22,
    octX: 0,
    octY: 0,
    octW: 44,
    octH: 22,
  };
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

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private keysG: Phaser.GameObjects.Graphics | null = null;
  private lane: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMode: Phaser.GameObjects.Text | null = null;
  private headline: Phaser.GameObjects.Text | null = null;
  private subline: Phaser.GameObjects.Text | null = null;
  private noteText: Phaser.GameObjects.Text | null = null;
  private octDownText: Phaser.GameObjects.Text | null = null;
  private octUpText: Phaser.GameObjects.Text | null = null;
  private octDownHit: Phaser.GameObjects.Rectangle | null = null;
  private octUpHit: Phaser.GameObjects.Rectangle | null = null;
  private metrics: PianoLayout = defaultLayout();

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
  private hintTone = HINT;
  private pulseMidi = -1;
  private octaveFlash = 0;
  private wrongKey = -1;
  private keyboardTop = 0;
  private keyboardHeight = 120;
  private laneTop = 0;
  private lastNote = "\u2013";
  private headlineRaw = "";
  private statusRaw = "";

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
    this.cameras.main.setBackgroundColor(DESKTOP);
    this.input.addPointer(3);
    this.challengeKeys.clear();
    for (const [letter, midi] of challengeKeyMap()) this.challengeKeys.set(letter, midi);

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "virtual-piano-desktop", DESKTOP, DESKTOP_DEEP, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-2);
    this.chrome = this.add.graphics().setDepth(0);
    this.lane = this.add.graphics().setDepth(1);
    this.keysG = this.add.graphics().setDepth(2);

    this.buildKeys();

    this.titleText = this.add
      .text(0, 0, "VIRTUAL PIANO", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5)
      .setDepth(5);
    this.titleMode = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MIX.silverLight)))
      .setOrigin(1, 0.5)
      .setDepth(5);
    this.headline = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(TITLE), { bold: true }))
      .setOrigin(0, 0)
      .setDepth(5);
    this.subline = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(MUTED)))
      .setOrigin(0, 0)
      .setDepth(5);
    this.noteText = this.add
      .text(0, 0, this.lastNote, pixelTextStyle(24, hex(TITLE), { family: "display" }))
      .setOrigin(0.5)
      .setDepth(5);
    this.octDownText = this.add
      .text(0, 0, "OCT-", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(5);
    this.octUpText = this.add
      .text(0, 0, "OCT+", pixelTextStyle(12, hex(INK), { bold: true }))
      .setOrigin(0.5)
      .setDepth(5);
    this.octDownHit = this.makeOctaveHit(-1);
    this.octUpHit = this.makeOctaveHit(1);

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

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.session.newGame();
    this.setMode("challenge");
  }

  /** Loads an arbitrary challenge level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    if (this.mode !== "challenge") this.setMode("challenge");
    this.session.cheatStart(Math.max(1, Math.floor(index)));
    this.updateChallengeHint();
    this.updateHud();
    this.setStatus(this.challengeIntro());
    this.drawLane();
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
    this.updateOctaveControls();
    this.updateHud();
    this.drawLane();
  }

  /* -------------------------------- board --------------------------------- */

  private buildKeys(): void {
    for (let midi = LOW; midi <= HIGH; midi += 1) {
      const black = isBlackMidi(midi);
      // Invisible hit strip: the key faces are drawn in the pixel graphics layer.
      const rect = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setOrigin(0.5, 0)
        .setInteractive({ useHandCursor: true });
      rect.on("pointerdown", (pointer: Phaser.Input.Pointer) => this.onPointerDown(pointer, midi));
      rect.on("pointerup", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));
      rect.on("pointerout", (pointer: Phaser.Input.Pointer) => this.onPointerUp(pointer));

      const label = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(black ? MIX.silverLight : INK), { bold: true }))
        .setOrigin(0.5, 1);

      const node: KeyNode = { midi, black, rect, label, x: 0, width: 0, height: 0 };
      this.keys.push(node);
      this.keyNodes.set(midi, node);
    }
  }

  private makeOctaveHit(delta: number): Phaser.GameObjects.Rectangle {
    const rect = this.add
      .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true })
      .setDepth(6);
    rect.on("pointerdown", () => this.pressOctave(delta));
    return rect;
  }

  private pressOctave(delta: number): void {
    this.octaveFlash = delta;
    this.drawChrome();
    this.time.delayedCall(140, () => {
      if (this.octaveFlash !== delta) return;
      this.octaveFlash = 0;
      this.drawChrome();
    });
    this.shiftOctave(delta);
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    /* The shell's touch pad is an overlay at the bottom of the stage: keep the
       keyboard above it so the pad buttons never cover playable keys. */
    const padReserve = clamp(height * 0.12, 76, 110);
    const availableHeight = Math.max(160, height - padReserve);
    const margin = 6;
    const winX = margin;
    const winY = margin;
    const winW = Math.max(200, width - margin * 2);
    const winH = Math.max(140, availableHeight - margin * 2);

    const titleX = winX + FRAME;
    const titleY = winY + FRAME;
    const titleW = winW - FRAME * 2;
    const innerX = titleX;
    const innerW = titleW;

    const headerH = 18;
    const footerH = 32;
    const statusH = 18;

    const headerY = titleY + TITLE_H + 4;
    const statusY = winY + winH - FRAME - statusH;
    const footerY = statusY - 4 - footerH;
    const bodyTop = headerY + headerH + 4;
    const bodyBottom = footerY - 4;
    const bodyH = Math.max(60, bodyBottom - bodyTop);

    let keyWell = clamp(Math.round(bodyH * 0.46), 76, 224);
    keyWell = Math.min(keyWell, Math.max(40, bodyH - 40));
    const laneH = Math.max(16, bodyH - keyWell - 4);
    const laneY = bodyTop;
    const keyY = laneY + laneH + 4;
    const keyWellH = Math.max(24, bodyH - laneH - 4);

    this.keyboardTop = keyY + 2;
    this.keyboardHeight = Math.max(24, keyWellH - 4);
    this.laneTop = laneY + 6;

    const noteWellW = Math.min(120, Math.max(76, Math.round(innerW * 0.24)));
    const noteWellH = 24;
    const octW = Math.min(52, Math.max(38, Math.round(innerW * 0.09)));
    const octH = 22;
    const noteWellX = innerX + innerW - noteWellW;

    this.metrics = {
      winX,
      winY,
      winW,
      winH,
      titleX,
      titleY,
      titleW,
      headerX: innerX,
      headerY,
      headerW: innerW,
      headerH,
      laneX: innerX,
      laneY,
      laneW: innerW,
      laneH,
      keyX: innerX,
      keyY,
      keyW: innerW,
      keyH: keyWellH,
      footerY,
      footerH,
      statusX: innerX,
      statusY,
      statusW: innerW,
      statusH,
      noteWellX,
      noteWellY: footerY + Math.floor((footerH - noteWellH) / 2),
      noteWellW,
      noteWellH,
      octX: innerX,
      octY: footerY + Math.floor((footerH - octH) / 2),
      octW,
      octH,
    };

    const m = this.metrics;
    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMode?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));
    this.headline?.setPosition(innerX + 6, headerY + 3);
    this.subline?.setPosition(innerX + 6, statusY + 3);
    this.noteText?.setPosition(
      m.noteWellX + Math.floor(m.noteWellW / 2),
      m.noteWellY + Math.floor(m.noteWellH / 2),
    );
    this.octDownText?.setPosition(m.octX + Math.floor(m.octW / 2), m.octY + Math.floor(m.octH / 2));
    this.octUpText?.setPosition(
      m.octX + m.octW + 4 + Math.floor(m.octW / 2),
      m.octY + Math.floor(m.octH / 2),
    );
    this.octDownHit?.setPosition(m.octX + m.octW / 2, m.octY + m.octH / 2).setDisplaySize(m.octW, m.octH + 8);
    this.octUpHit
      ?.setPosition(m.octX + m.octW + 4 + m.octW / 2, m.octY + m.octH / 2)
      .setDisplaySize(m.octW, m.octH + 8);

    const whites = this.keys.filter((node) => !node.black).length || 1;
    const whiteWidth = innerW / whites;
    let whiteIndex = 0;

    for (const node of this.keys) {
      if (!node.black) {
        node.x = innerX + whiteIndex * whiteWidth + whiteWidth / 2;
        node.width = Math.max(8, whiteWidth - 2);
        node.height = this.keyboardHeight;
        node.rect.setPosition(node.x, this.keyboardTop).setDisplaySize(node.width, node.height);
        node.label.setPosition(Math.round(node.x), this.keyboardTop + node.height - 5);
        whiteIndex += 1;
      } else {
        const w = Math.max(5, whiteWidth * 0.62);
        node.x = innerX + whiteIndex * whiteWidth + (BOFF[pc(node.midi)] ?? 0) * whiteWidth;
        node.width = w;
        node.height = this.keyboardHeight * 0.62;
        node.rect.setPosition(node.x, this.keyboardTop).setDisplaySize(w, node.height);
        node.label.setPosition(Math.round(node.x), this.keyboardTop + node.height - 4);
      }
      node.rect.setDepth(node.black ? 3 : 1);
      node.label.setDepth(node.black ? 4 : 2);
    }

    this.drawChrome();
    this.drawKeys();
    this.syncHeader();
    this.drawLane();
  }

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(this.scale.width, this.scale.height);

    // Silver application window: hard shadow, raised frame, inner highlight.
    hardShadow(g, m.winX, m.winY, m.winW, m.winH, 3);
    bevelRect(g, m.winX, m.winY, m.winW, m.winH, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    bevelRect(g, m.winX + 2, m.winY + 2, m.winW - 4, m.winH - 4, {
      fill: CHROME,
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });

    // Navy title bar with a stamped note and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, TITLE);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, TITLE_DEEP);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, CHROME_DARK);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, CHROME_LIGHT);
    stampSprite(
      g,
      TITLE_ICON,
      { X: VGA.yellow },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Headline strip groove.
    pixelRect(g, m.headerX, m.headerY + m.headerH - 2, m.headerW, 1, CHROME_DARK);
    pixelRect(g, m.headerX, m.headerY + m.headerH - 1, m.headerW, 1, CHROME_LIGHT);

    // Note lane: black sunken well with a sparse guide grid and a hit line.
    wellRect(g, m.laneX, m.laneY, m.laneW, m.laneH, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    for (let y = m.laneY + 24; y < m.laneY + m.laneH - 2; y += 24) {
      pixelRect(g, m.laneX + 2, y, m.laneW - 4, 1, MIX.deepGray);
    }
    pixelRect(g, m.laneX + 2, m.laneY + m.laneH - 3, m.laneW - 4, 1, ACCENT);

    // Keyboard well behind the keys.
    wellRect(g, m.keyX, m.keyY, m.keyW, m.keyH, VGA.black, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });

    // Chunky octave buttons.
    for (let index = 0; index < 2; index += 1) {
      const delta = index === 0 ? -1 : 1;
      const pressed = this.octaveFlash === delta;
      bevelRect(g, m.octX + index * (m.octW + 4), m.octY, m.octW, m.octH, {
        raised: !pressed,
        fill: pressed ? MIX.silverLight : CHROME,
        light: CHROME_LIGHT,
        dark: CHROME_DARK,
        thickness: 2,
      });
    }

    // Active-note well and status well.
    wellRect(g, m.noteWellX, m.noteWellY, m.noteWellW, m.noteWellH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 2,
    });
    wellRect(g, m.statusX, m.statusY, m.statusW, m.statusH, PAPER, {
      light: CHROME_LIGHT,
      dark: CHROME_DARK,
      thickness: 1,
    });
  }

  private drawKeys(): void {
    const g = this.keysG;
    if (!g) return;
    g.clear();
    for (const node of this.keys) if (!node.black) this.drawKeyFace(g, node);
    for (const node of this.keys) if (node.black) this.drawKeyFace(g, node);
  }

  private drawKeyFace(g: Phaser.GameObjects.Graphics, node: KeyNode): void {
    const x = Math.round(node.x - node.width / 2);
    const y = Math.round(this.keyboardTop);
    const w = Math.max(2, Math.round(node.width));
    const h = Math.max(4, Math.round(node.height));
    const active = this.downKeys.has(node.midi) || this.songLit.has(node.midi);
    const wrong = this.wrongKey === node.midi;
    const hint = this.hintKey === node.midi;
    const pulse = this.pulseMidi === node.midi;

    if (!node.black) {
      if (active || wrong) {
        bevelRect(g, x, y, w, h, {
          raised: false,
          fill: wrong ? WRONG_FACE : PRESS_FACE,
          light: wrong ? VGA.white : PRESS_LIGHT,
          dark: wrong ? WRONG_DARK : PRESS_DARK,
          thickness: 2,
        });
        if (h > 12) pixelRect(g, x + 2, y + 2, w - 4, 2, wrong ? VGA.white : PRESS_LIGHT);
      } else {
        bevelRect(g, x, y, w, h, {
          raised: true,
          fill: IVORY,
          light: IVORY_LIGHT,
          dark: IVORY_DARK,
          thickness: 2,
        });
        if (h > 10) pixelRect(g, x + 2, y + h - 5, w - 4, 1, IVORY_DARK);
      }
    } else if (active || wrong) {
      bevelRect(g, x, y, w, h, {
        raised: false,
        fill: wrong ? WRONG_DARK : PRESS_FACE,
        light: wrong ? WRONG_FACE : PRESS_LIGHT,
        dark: PRESS_DARK,
        thickness: 1,
      });
    } else {
      bevelRect(g, x, y, w, h, {
        raised: true,
        fill: BLACK_FACE,
        light: BLACK_LIGHT,
        dark: VGA.black,
        thickness: 1,
      });
    }

    if (hint) this.keyOutline(g, x, y, w, h, this.hintTone, node.black ? 1 : 2);
    if (pulse) this.keyOutline(g, x + 2, y + 2, w - 4, h - 4, CHROME_LIGHT, 1);
  }

  private keyOutline(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    w: number,
    h: number,
    color: number,
    thickness = 2,
  ): void {
    const t = Math.max(1, Math.round(thickness));
    if (w < t * 3 || h < t * 3) return;
    pixelRect(g, x, y, w, t, color);
    pixelRect(g, x, y + h - t, w, t, color);
    pixelRect(g, x, y, t, h, color);
    pixelRect(g, x + w - t, y, t, h, color);
  }

  private paintKey(midi: number): void {
    const node = this.keyNodes.get(midi);
    if (!node) return;
    this.drawKeys();
    this.colorLabel(node);
  }

  private paintAllKeys(): void {
    this.drawKeys();
    for (const node of this.keys) this.colorLabel(node);
  }

  private colorLabel(node: KeyNode): void {
    const active = this.downKeys.has(node.midi) || this.songLit.has(node.midi);
    const wrong = this.wrongKey === node.midi;
    const color = node.black
      ? active || wrong
        ? ACCENT
        : MIX.silverLight
      : active || wrong
        ? VGA.white
        : INK;
    node.label.setColor(hex(color));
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
      let text =
        style === "keys"
          ? (LABEL[node.midi] ?? "")
          : node.black
            ? (PITCH_NAMES[pc(node.midi)] ?? "")
            : nameOf(node.midi);
      // Black keys are narrow: keep the glyph, drop the letter when it would spill.
      if (node.black && node.width < 16 && text.length > 1) text = "\u266f";
      node.label.setText(text).setVisible(text.length > 0 && node.width >= 9);
      this.colorLabel(node);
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

  private updateOctaveControls(): void {
    const locked = this.mode === "challenge";
    const color = hex(locked ? VGA.gray : INK);
    this.octDownText?.setColor(color);
    this.octUpText?.setColor(color);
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

  /** Blinks a key outline a few times without touching the fill colour. */
  private pulseKey(midi: number): void {
    if (midi < 0 || !this.keyNodes.has(midi)) return;
    this.pulseMidi = midi;
    this.drawKeys();
    this.time.delayedCall(420, () => {
      if (this.pulseMidi !== midi) return;
      this.pulseMidi = -1;
      this.drawKeys();
    });
  }

  /** Keeps the hint outline breathing without touching the fill colour. */
  private pulseHint(time: number): void {
    if (this.mode !== "challenge" || this.hintKey < 0) return;
    const tone = Math.sin(time / 180) > 0 ? HINT : VGA.white;
    if (tone === this.hintTone) return;
    this.hintTone = tone;
    this.drawKeys();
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
      const width = Math.max(4, Math.round(node.width * (node.black ? 0.86 : 0.7)));
      const x = Math.round(node.x - width / 2);
      const y = Math.round(top);
      const h = Math.max(3, Math.round(height));
      const color = snapToPalette(hslToColor(hueOf(event.n), 95, 64));
      const cap = Math.min(8, h);

      if (event.hit) {
        // Already played: a hollow, dimmed outline.
        pixelRect(graphics, x, y, 1, h, color);
        pixelRect(graphics, x + width - 1, y, 1, h, color);
        pixelRect(graphics, x, y, width, 1, color);
        ditherFill(graphics, x + 1, y + 1, width - 2, cap, VGA.black, color, DITHER.check25, 2);
        continue;
      }

      if (event.mel) {
        pixelRect(graphics, x - 1, y - 1, width + 2, h + 2, VGA.black);
        pixelRect(graphics, x, y, width, h, color);
        pixelRect(graphics, x, y, width, 2, VGA.white);
        pixelRect(graphics, x, y, 1, h, VGA.white);
        pixelRect(graphics, x + width - 1, y, 1, h, MIX.deepGray);
        pixelRect(graphics, x, y + h - 1, width, 1, MIX.deepGray);
        ditherFill(graphics, x, y + h - cap, width, cap, color, VGA.black, DITHER.check25, 2);
      } else {
        // Backing note: hollow frame with a dithered head.
        pixelRect(graphics, x, y, width, 1, color);
        pixelRect(graphics, x, y, 1, h, color);
        pixelRect(graphics, x + width - 1, y, 1, h, color);
        ditherFill(graphics, x + 1, y + 1, width - 2, cap, VGA.black, color, DITHER.check50, 2);
      }
    }
  }

  private drawChallengeStrip(graphics: Phaser.GameObjects.Graphics): void {
    const notes = this.session.level.notes;
    if (notes.length === 0) return;
    const m = this.metrics;
    const usable = Math.max(40, m.laneW - 20);
    const step = clamp(Math.round(usable / 9), 18, 46);
    const maxVisible = Math.max(3, Math.floor(usable / step));
    const from = Math.max(0, this.session.progress - Math.floor(maxVisible / 2));
    const to = Math.min(notes.length, from + maxVisible);
    const center = m.laneX + Math.floor(m.laneW / 2);
    const y = Math.round((this.laneTop + this.keyboardTop) / 2);
    const size = Math.max(10, Math.min(20, step - 8));

    // Track groove.
    pixelRect(graphics, m.laneX + 6, y - 1, m.laneW - 12, 2, MIX.deepGray);

    for (let index = from; index < to; index += 1) {
      const note = notes[index];
      if (!note) continue;
      const midi = noteToMidi(note);
      if (midi === null) continue;
      const x = Math.round(center + (index - this.session.progress) * step - size / 2);
      const tileY = y - Math.floor(size / 2);
      const active = index === this.session.progress && !this.session.over;
      const done = index < this.session.progress;
      const color = snapToPalette(hslToColor(hueOf(midi), 90, done ? 40 : active ? 66 : 54));

      if (done) {
        bevelRect(graphics, x, tileY, size, size, {
          raised: false,
          fill: MIX.deepGray,
          light: MIX.inkMuted,
          dark: VGA.black,
          thickness: 1,
        });
        ditherFill(graphics, x + 1, tileY + 1, size - 2, size - 2, MIX.deepGray, color, DITHER.check50, 2);
      } else if (active) {
        bevelRect(graphics, x - 2, tileY - 2, size + 4, size + 4, {
          fill: VGA.black,
          light: HINT,
          dark: HINT,
          thickness: 1,
        });
        bevelRect(graphics, x, tileY, size, size, {
          raised: true,
          fill: color,
          light: VGA.white,
          dark: TITLE_DEEP,
          thickness: 1,
        });
      } else {
        bevelRect(graphics, x, tileY, size, size, {
          raised: true,
          fill: color,
          light: VGA.white,
          dark: MIX.deepGray,
          thickness: 1,
        });
        ditherFill(graphics, x + 2, tileY + 2, size - 4, size - 4, color, VGA.black, DITHER.check25, 2);
      }
    }

    // Chunky pointer above the active tile.
    const cx = center;
    const tipY = y - Math.floor(size / 2) - (this.session.over ? 4 : 8);
    fillPolygon(
      graphics,
      [
        [cx - 4, tipY - 6],
        [cx + 4, tipY - 6],
        [cx, tipY],
      ],
      HINT,
    );
  }

  private drawTrails(graphics: Phaser.GameObjects.Graphics): void {
    for (const trail of this.trails) {
      const node = this.keyNodes.get(trail.midi);
      if (!node) continue;
      const width = Math.max(3, Math.round(node.width * 0.62));
      const x = Math.round(node.x - width / 2);
      const y = Math.round(trail.top);
      const height = Math.max(0, Math.round(trail.bottom - trail.top));
      if (height < 2) continue;
      const color = snapToPalette(hslToColor(hueOf(trail.midi), 95, 66));

      ditherFill(graphics, x - 2, y, 2, height, VGA.black, color, DITHER.check25, 2);
      pixelRect(graphics, x, y, width, height, color);
      pixelRect(graphics, x, y, 1, height, VGA.white);
      pixelRect(graphics, x + width - 1, y, 1, height, MIX.deepGray);
      if (!trail.live) {
        const tail = Math.min(8, height);
        ditherFill(graphics, x, y + height - tail, width, tail, color, VGA.black, DITHER.check50, 2);
      }
    }
  }

  private drawBursts(graphics: Phaser.GameObjects.Graphics): void {
    for (const burst of this.bursts) {
      const node = this.keyNodes.get(burst.midi);
      if (!node) continue;
      const progress = burst.life / burst.max;
      const radius = 6 + Math.round(26 * progress);
      const color = snapToPalette(hslToColor(hueOf(burst.midi), 100, 78));
      const cx = Math.round(node.x);
      const cy = Math.round(this.keyboardTop);
      pixelEllipseOutline(graphics, cx, cy, radius, Math.max(2, Math.round(radius * 0.38)), color, 2);
      if (radius > 8) {
        pixelEllipseOutline(
          graphics,
          cx,
          cy,
          radius - 5,
          Math.max(1, Math.round((radius - 5) * 0.38)),
          MIX.deepNavy,
          1,
        );
      }
    }
  }

  /* --------------------------------- HUD ---------------------------------- */

  private paintHeadline(): void {
    if (this.mode === "challenge") {
      this.headlineRaw = `Challenge \u00b7 Level ${this.session.levelIndex} \u00b7 ${this.session.level.name}`;
    } else if (this.mode === "free") {
      this.headlineRaw = "Free play";
    } else {
      this.headlineRaw = `${MODE_LABELS[this.mode]} \u00b7 ${this.currentSong().title}`;
    }
    this.syncHeader();
  }

  private setStatus(text: string): void {
    this.statusRaw = text;
    this.paintHeadline();
    this.syncHeader();
  }

  private syncHeader(): void {
    const m = this.metrics;
    this.titleMode?.setText(MODE_LABELS[this.mode].toUpperCase());
    this.headline?.setText(clipLine(this.headlineRaw, Math.max(8, m.headerW - 12)));
    this.subline?.setText(clipLine(this.statusRaw, Math.max(8, m.statusW - 12)));
  }

  private updateHud(): void {
    this.noteText?.setText(this.lastNote);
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

/** Trims a line to the pixel width of a 12px Departure Mono cell. */
function clipLine(text: string, width: number): string {
  const max = Math.max(4, Math.floor(width / 7));
  return text.length > max ? `${text.slice(0, Math.max(1, max - 2))}..` : text;
}

function displayNote(note: string | null): string {
  if (!note) return "\u2013";
  return note.replace("#", "\u266f");
}
