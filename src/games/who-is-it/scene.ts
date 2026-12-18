/*
 * Phaser view for Who Is It?. Rules, campaign cases and the clock live in
 * logic.ts / levels.ts / session.ts; this scene draws the deduction board as a
 * retro OS window - silver chrome, navy title, sunken paper wells and chunky
 * pixel suspect portraits - and turns pointer, keyboard and touch-pad input
 * into session actions.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  bitmapTexture,
  cartridge,
  ditherFill,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { faceBitmap } from "./art";
import {
  CAMPAIGN_LEVELS,
  CHARS,
  type Difficulty,
  type LogEntry,
  MAX_MISS,
  MAX_SKIP,
  QUESTIONS,
  type RoundResult,
  type Seat,
  TARGET,
  characterAt,
  questionById,
} from "./logic";
import { WhoIsItSession, type StartOptions } from "./session";

const C = cartridge("who-is-it");

/* OS 9x chrome roles: teal desktop, silver window, navy title, paper wells. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  frame: VGA.silver,
  frameLight: VGA.white,
  frameDark: MIX.inkMuted,
  paper: VGA.white,
  paperShade: MIX.silverLight,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: VGA.navy,
  titleDeep: MIX.deepNavy,
  titleInk: VGA.white,
  accent: C.accent,
  reward: C.reward,
  rival: C.rival,
  danger: C.danger,
  ok: VGA.green,
  okLight: VGA.lime,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "who-is-it-desktop";
const FACE_TEXTURE_PREFIX = "whi-face-";
const CARD_GAP = 6;
const PAD_RESERVE = 58;
const TITLE_H = 22;

/** Magnifier emblem stamped into the title bar. */
const TITLE_ICON: readonly string[] = [".###...", "#...#..", "#...#..", "#...#..", ".###...", "....##.", ".....##"];

/** Four-frame stepped ease; the design system has no smooth curves. */
const steppedEase = (t: number): number => Math.floor(t * 3) / 3;

interface CardNode {
  index: number;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  face: Phaser.GameObjects.Image;
  veil: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

interface PanelNode {
  seat: Seat;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  name: Phaser.GameObjects.Text;
  risk: Phaser.GameObjects.Text;
  width: number;
  height: number;
}

interface ButtonNode {
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
  x: number;
  y: number;
  width: number;
  height: number;
  enabled: boolean;
  primary: boolean;
  glyph: "left" | "right" | null;
  state?: boolean;
  onClick: () => void;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WhoIsItSceneHooks {
  onHelp: () => void;
  onCheats: () => void;
}

export class WhoIsItScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly hooks: WhoIsItSceneHooks;
  readonly session: WhoIsItSession;

  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chromeGfx: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;

  private setupLayer: Phaser.GameObjects.Container | null = null;
  private gameLayer: Phaser.GameObjects.Container | null = null;

  private readonly cards: CardNode[] = [];
  private readonly panels: PanelNode[] = [];
  private readonly downState = new Map<number, boolean>();
  private answerBg: Phaser.GameObjects.Graphics | null = null;
  private answerText: Phaser.GameObjects.Text | null = null;
  private answerRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private ownFace: Phaser.GameObjects.Image | null = null;
  private ownName: Phaser.GameObjects.Text | null = null;
  private secretRemaining: Phaser.GameObjects.Text | null = null;
  private questionBg: Phaser.GameObjects.Graphics | null = null;
  private questionText: Phaser.GameObjects.Text | null = null;
  private questionRect: Rect = { x: 0, y: 0, width: 0, height: 0 };
  private prevButton: ButtonNode | null = null;
  private nextButton: ButtonNode | null = null;
  private askButton: ButtonNode | null = null;
  private guessButton: ButtonNode | null = null;
  private hintButton: ButtonNode | null = null;
  private autoButton: ButtonNode | null = null;
  private historyButton: ButtonNode | null = null;

  private cardW = 10;
  private cardH = 13;
  private cursor = 0;
  private questionIndex = 0;
  private guessMode = false;
  private revealEnabled = false;
  private threeMiss = true;
  private difficulty: Difficulty = "easy";
  private hintTarget: string | null = null;
  private hintStarted = 0;
  private lastSecond = -1;
  private lastHandoffKey = "";
  private botTimer: Phaser.Time.TimerEvent | null = null;
  private onlineKey = "";

  constructor(shell: GameShell, hooks: WhoIsItSceneHooks) {
    super("who-is-it");
    this.shell = shell;
    this.hooks = hooks;
    this.session = new WhoIsItSession({
      onHud: () => this.updateHud(),
      onRoundEnd: (result) => this.handleRoundEnd(result),
      onMatchEnd: (winner, campaign) => this.handleMatchEnd(winner, campaign),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0)
      .setDepth(-1);
    this.ensureFaceTextures();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.showSetup();
  }

  update(_time: number, _delta: number): void {
    if (!this.gameLayer) return;
    this.syncOnline();
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    if (!frozen) this.session.tick();
    this.syncHandoff();
    this.scheduleBot();
    this.pollPad();
    this.advanceHintFlash();
    this.tickClockChip();
  }

  private syncOnline(): void {
    if (!this.session.onlineMode) return;
    const state = this.session.state;
    const viewer = this.session.viewer();
    const key = [
      state.phase,
      state.turn,
      state.round,
      state.log.length,
      state.scores[0],
      state.scores[1],
      state.secrets[viewer],
      state.flipped[viewer]?.filter(Boolean).length ?? 0,
    ].join("|");
    if (key === this.onlineKey) return;
    this.onlineKey = key;
    this.refresh();
  }

  /* ------------------------------- lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) {
      this.botTimer?.remove(false);
      this.botTimer = null;
      this.scene.pause();
      return;
    }
    for (const control of ["ask", "guess", "hint"]) this.shell.consumePress(0, control);
    this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.lastHandoffKey = "";
    this.botTimer?.remove(false);
    this.botTimer = null;
    if (this.session.restart()) this.refresh();
  }

  /** Pause menu: wipe progress and start a new campaign at level 1. */
  newGame(): void {
    if (this.session.onlineMode) return;
    for (const name of ["result", "guess", "history", "help", "cheats"]) this.shell.hideDialog(name);
    this.lastHandoffKey = "";
    this.guessMode = false;
    this.cursor = 0;
    this.questionIndex = 0;
    this.hintTarget = null;
    this.downState.clear();
    this.botTimer?.remove(false);
    this.botTimer = null;
    this.session.newGame();
    this.showGame();
  }

  nextLevel(): void {
    this.shell.hideDialog("result");
    this.lastHandoffKey = "";
    if (this.session.next()) this.refresh();
  }

  /** Loads an arbitrary campaign level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.startMode({ campaign: true, levelNum: Math.max(1, Math.floor(index)) });
    this.session.markPractice();
  }

  /** Level block for the shared cheat menu. */
  cheatLevels(): CheatLevelNav {
    if (this.session.onlineMode) {
      return {
        level: 1,
        disabled: true,
        hint: "Level jumps are unavailable in online rooms.",
        select: () => {},
        next: () => {},
        prev: () => {},
      };
    }
    const session = this.session;
    const level = session.state.campaign ? session.state.levelNum : session.unlockedLevel;
    return {
      level,
      hint: `Levels 1-${CAMPAIGN_LEVELS} campaign, 101+ endless. Jumps are practice runs.`,
      select: (value) => this.loadLevel(value),
      next: () => this.loadLevel(level + 1),
      prev: () => this.loadLevel(level - 1),
    };
  }

  /* --------------------------------- cheats -------------------------------- */

  get revealCheatEnabled(): boolean {
    return this.revealEnabled;
  }

  get autoFlipEnabled(): boolean {
    return this.session.state.settings.autoFlip[this.session.viewer()] ?? false;
  }

  toggleRevealCheat(): void {
    this.revealEnabled = !this.revealEnabled;
    this.refresh();
  }

  toggleAutoFlipCheat(): void {
    this.session.setAutoFlip(!this.autoFlipEnabled);
    this.refresh();
  }

  skipTurnCheat(): void {
    if (this.session.skipTurnCheat()) this.refresh();
  }

  awardScoreCheat(): void {
    if (this.session.awardScoreCheat()) this.refresh();
  }

  hintCheat(): void {
    this.hint();
  }

  /* -------------------------------- setup UI ------------------------------- */

  private showSetup(): void {
    this.gameLayer?.destroy(true);
    this.gameLayer = null;
    this.chromeGfx = null;
    this.titleText = null;
    this.titleMeta = null;
    this.cards.length = 0;
    this.panels.length = 0;
    this.downState.clear();
    this.ownFace = null;
    this.ownName = null;
    this.secretRemaining = null;
    this.answerBg = null;
    this.answerText = null;
    this.questionBg = null;
    this.questionText = null;
    this.prevButton = null;
    this.nextButton = null;
    this.askButton = null;
    this.guessButton = null;
    this.hintButton = null;
    this.autoButton = null;
    this.historyButton = null;
    this.setupLayer?.destroy(true);
    this.setupLayer = this.add.container(0, 0);
    this.buildSetup();
  }

  private padVisible(): boolean {
    return (
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches)
    );
  }

  /** Narrow screens use six columns so cards stay large enough to tap. */
  private gridCols(): number {
    return this.scale.width < 560 ? 6 : 8;
  }

  private buildSetup(): void {
    const layer = this.setupLayer;
    if (!layer) return;

    const width = this.scale.width;
    const height = this.scale.height;
    const pad = this.padVisible();
    this.shell.setPadsVisible(pad);
    const padReserve = pad ? PAD_RESERVE : 8;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const winW = Math.max(260, Math.min(width - margin * 2, 620));
    const maxWinH = Math.max(260, height - margin * 2 - padReserve);
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + Math.max(0, (height - padReserve - margin * 2 - maxWinH) / 2));
    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 14;
    const innerY = titleY + TITLE_H + 12;
    const innerW = winW - 28;
    const innerBottom = winY + maxWinH - 14;
    const innerH = innerBottom - innerY;
    const compact = innerH < 380;
    const gap = compact ? 3 : 6;
    const centerX = Math.round(width / 2);

    // Window chrome is added first so every control sits on top of it.
    const bg = this.add.graphics();
    layer.add(bg);

    const title = this.add
      .text(titleX + 18, titleY + Math.floor(TITLE_H / 2), "WHO IS IT?.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    layer.add(title);

    let y = innerY;

    const heading = this.add
      .text(centerX, y, "Who Is It?", pixelTextStyle(compact ? 24 : 32, hex(COL.ink), { family: "display" }))
      .setOrigin(0.5, 0);
    layer.add(heading);
    y += heading.height + gap;

    const subtitle = this.add
      .text(centerX, y, "Ask yes/no questions, eliminate faces, and guess the mystery character.", {
        ...pixelTextStyle(12, hex(COL.muted)),
        align: "center",
        wordWrap: { width: innerW - 8 },
      })
      .setOrigin(0.5, 0);
    layer.add(subtitle);
    y += subtitle.height + gap * 2;

    // Short screens drop the preview strip so the mode buttons stay reachable.
    if (innerH >= 320) {
      const faceScale = compact ? 2 : innerH > 520 ? 3 : 2;
      const faceSize = 16 * faceScale;
      const well = faceSize + 8;
      const faceGap = 10;
      const rowWidth = well * 3 + faceGap * 2;
      const faceG = this.add.graphics();
      layer.add(faceG);
      [4, 10, 16].forEach((id, position) => {
        const x = Math.round(centerX - rowWidth / 2 + well / 2 + position * (well + faceGap));
        wellRect(faceG, x - well / 2, y, well, well, COL.paper, {
          light: COL.frameLight,
          dark: COL.frameDark,
          thickness: 1,
        });
        const image = this.add.image(x, y + Math.floor(well / 2), this.faceKey(id)).setDisplaySize(faceSize, faceSize);
        layer.add(image);
      });
      y += well + gap * 2;
    }

    const buttonH = compact ? 36 : 46;
    y = this.setupButton(layer, innerX, y, innerW, buttonH, "Campaign", `Level ${Math.min(this.session.unlockedLevel, CAMPAIGN_LEVELS)}/${CAMPAIGN_LEVELS} \u00b7 100 cases + endless`, () => {
      this.startMode({ campaign: true });
    });
    y = this.setupButton(layer, innerX, y, innerW, buttonH, "Play vs Bot", "Solo \u00b7 easy or normal AI", () => {
      this.startMode({ vsBot: true, difficulty: this.difficulty, threeMiss: this.threeMiss });
    });
    y = this.setupButton(layer, innerX, y, innerW, buttonH, "2 Players", "Pass & play on one device", () => {
      this.startMode({ vsBot: false, difficulty: this.difficulty, threeMiss: this.threeMiss });
    });

    const optionGap = 8;
    const optionW = Math.floor((innerW - optionGap) / 2);
    const optionH = compact ? 26 : 32;
    const missBg = this.add.graphics();
    const missLabel = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true })).setOrigin(0.5);
    const drawMiss = (): void => {
      missBg.clear();
      const on = this.threeMiss;
      if (on) {
        wellRect(missBg, innerX, y, optionW, optionH, COL.paper, { light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
      } else {
        bevelRect(missBg, innerX, y, optionW, optionH, { fill: COL.frame, light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
      }
      pixelRect(missBg, innerX + 8, y + Math.floor(optionH / 2) - 3, 6, 6, on ? COL.ok : COL.gray);
      missLabel.setText(on ? "3-MISS ON" : "3-MISS OFF");
      missLabel.setPosition(innerX + Math.floor(optionW / 2) + 5, y + Math.floor(optionH / 2));
      missLabel.setColor(hex(on ? COL.title : COL.ink));
    };
    const missZone = this.add.zone(innerX + Math.floor(optionW / 2), y + Math.floor(optionH / 2), optionW, optionH).setInteractive({ useHandCursor: true });
    missZone.on("pointerdown", () => {
      this.threeMiss = !this.threeMiss;
      drawMiss();
    });
    drawMiss();

    const diffLeft = innerX + optionW + optionGap;
    const diffBg = this.add.graphics();
    const diffLabel = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true })).setOrigin(0.5);
    const drawDiff = (): void => {
      diffBg.clear();
      const normal = this.difficulty === "normal";
      if (normal) {
        wellRect(diffBg, diffLeft, y, optionW, optionH, COL.paper, { light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
      } else {
        bevelRect(diffBg, diffLeft, y, optionW, optionH, { fill: COL.frame, light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
      }
      pixelRect(diffBg, diffLeft + 8, y + Math.floor(optionH / 2) - 3, 6, 6, normal ? COL.reward : COL.gray);
      diffLabel.setText(normal ? "BOT NORMAL" : "BOT EASY");
      diffLabel.setPosition(diffLeft + Math.floor(optionW / 2) + 5, y + Math.floor(optionH / 2));
      diffLabel.setColor(hex(normal ? COL.title : COL.ink));
    };
    const diffZone = this.add.zone(diffLeft + Math.floor(optionW / 2), y + Math.floor(optionH / 2), optionW, optionH).setInteractive({ useHandCursor: true });
    diffZone.on("pointerdown", () => {
      this.difficulty = this.difficulty === "normal" ? "easy" : "normal";
      drawDiff();
    });
    drawDiff();
    layer.add([missBg, diffBg, missLabel, diffLabel, missZone, diffZone]);
    y += optionH + gap;

    const progress = Math.min(this.session.clearedLevels, CAMPAIGN_LEVELS);
    const unlocked = this.session.unlockedLevel;
    const progressLine = this.add
      .text(
        centerX,
        y,
        progress > 0
          ? `CAMPAIGN CLEARED ${progress}/${CAMPAIGN_LEVELS}` + (unlocked > CAMPAIGN_LEVELS ? " \u00b7 ENDLESS UNLOCKED" : "")
          : "PICK A MODE TO START \u00b7 PROGRESS SAVES ON THIS DEVICE",
        { ...pixelTextStyle(12, hex(COL.muted)), align: "center", wordWrap: { width: innerW - 8 } },
      )
      .setOrigin(0.5, 0);
    layer.add(progressLine);

    // Fit the window to its content and center it on the desktop: the setup is
    // a mode-select dialog, not a full playfield.
    const contentBottom = progressLine.y + progressLine.height;
    const winH = Math.max(innerY - winY + 40, Math.min(maxWinH, contentBottom - winY + 16));
    const finalTop = Math.max(margin, Math.round((height - padReserve - winH) / 2));
    layer.setPosition(0, finalTop - winY);

    // Silver application window: hard shadow, raised frame, navy title bar.
    hardShadow(bg, winX, winY, winW, winH, 3);
    bevelRect(bg, winX, winY, winW, winH, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    bevelRect(bg, winX + 2, winY + 2, winW - 4, winH - 4, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    pixelRect(bg, titleX, titleY, titleW, TITLE_H, COL.title);
    pixelRect(bg, titleX, titleY + TITLE_H - 1, titleW, 1, COL.titleDeep);
    pixelRect(bg, titleX, titleY + TITLE_H, titleW, 1, COL.frameDark);
    pixelRect(bg, titleX, titleY + TITLE_H + 1, titleW, 1, COL.frameLight);
    stampSprite(bg, TITLE_ICON, { "#": COL.titleInk }, titleX + 9, titleY + Math.floor(TITLE_H / 2), 2);
  }

  private setupButton(
    layer: Phaser.GameObjects.Container,
    left: number,
    y: number,
    width: number,
    height: number,
    title: string,
    subtitle: string,
    onClick: () => void,
  ): number {
    const bg = this.add.graphics();
    bevelRect(bg, left, y, width, height, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(bg, left + 3, y + 3, width - 6, 1, COL.frameLight);
    fillPolygon(
      bg,
      [
        [left + width - 16, y + Math.floor(height / 2) - 5],
        [left + width - 16, y + Math.floor(height / 2) + 5],
        [left + width - 9, y + Math.floor(height / 2)],
      ],
      COL.title,
    );
    const heading = this.add.text(left + 12, y + Math.round(height * 0.16), title, pixelTextStyle(14, hex(COL.ink), { bold: true }));
    const sub = this.add.text(left + 12, y + Math.round(height * 0.58), subtitle, pixelTextStyle(12, hex(COL.muted)));
    const zone = this.add.zone(left + Math.floor(width / 2), y + Math.floor(height / 2), width, height).setInteractive({ useHandCursor: true });
    zone.on("pointerdown", onClick);
    layer.add([bg, heading, sub, zone]);
    return y + height + 6;
  }

  /* -------------------------------- game UI -------------------------------- */

  private startMode(options: StartOptions): void {
    this.lastHandoffKey = "";
    this.guessMode = false;
    this.cursor = 0;
    this.questionIndex = 0;
    this.hintTarget = null;
    this.downState.clear();
    this.botTimer?.remove(false);
    this.botTimer = null;
    for (const control of ["ask", "guess", "hint"]) this.shell.consumePress(0, control);
    this.session.start(options);
    this.showGame();
  }

  private showGame(): void {
    this.setupLayer?.destroy(true);
    this.setupLayer = null;
    this.gameLayer?.destroy(true);
    this.gameLayer = this.add.container(0, 0);
    this.cards.length = 0;
    this.panels.length = 0;
    this.downState.clear();
    this.buildGame();
    this.layout();
    this.refresh();
  }

  private buildGame(): void {
    const layer = this.gameLayer;
    if (!layer) return;

    this.chromeGfx = this.add.graphics();
    layer.add(this.chromeGfx);

    this.titleText = this.add
      .text(0, 0, "WHO IS IT?.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk))).setOrigin(1, 0.5);
    layer.add([this.titleText, this.titleMeta]);

    this.answerBg = this.add.graphics();
    this.answerText = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink))).setOrigin(0, 0.5).setMaxLines(2);
    layer.add([this.answerBg, this.answerText]);

    for (const seat of [0, 1] as const) {
      const bg = this.add.graphics();
      const name = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true })).setOrigin(0, 0);
      const risk = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setOrigin(0, 1);
      const root = this.add.container(0, 0, [bg, name, risk]);
      layer.add(root);
      this.panels.push({ seat, root, bg, name, risk, width: 0, height: 0 });
    }

    this.ownFace = this.add.image(0, 0, "__WHITE");
    this.ownName = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true })).setOrigin(0, 0.5);
    this.secretRemaining = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.muted))).setOrigin(1, 0.5);
    layer.add([this.ownFace, this.ownName, this.secretRemaining]);

    for (let index = 0; index < CHARS.length; index += 1) {
      const bg = this.add.graphics();
      const face = this.add.image(0, 0, this.faceKey(index));
      const veil = this.add.graphics();
      const name = this.add
        .text(0, 0, characterAt(index).name, pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
        .setOrigin(0.5);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.onCard(index));
      const root = this.add.container(0, 0, [bg, face, veil, name, hit]);
      layer.add(root);
      this.cards.push({ index, root, bg, face, veil, name, hit });
    }

    this.questionBg = this.add.graphics();
    this.questionText = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink))).setOrigin(0, 0.5).setMaxLines(2);
    layer.add([this.questionBg, this.questionText]);

    this.prevButton = this.makeButton("", () => this.cycleQuestion(-1), false, "left");
    this.nextButton = this.makeButton("", () => this.cycleQuestion(1), false, "right");
    this.askButton = this.makeButton("Ask", () => this.askQuestion(), true);
    this.guessButton = this.makeButton("Guess", () => this.toggleGuessMode());
    this.hintButton = this.makeButton("Hint", () => this.hint());
    this.autoButton = this.makeButton("Auto", () => this.toggleAutoFlip());
    this.historyButton = this.makeButton("History", () => this.showHistory());
    for (const button of [
      this.prevButton,
      this.nextButton,
      this.askButton,
      this.guessButton,
      this.hintButton,
      this.autoButton,
      this.historyButton,
    ]) {
      layer.add(button.root);
    }
  }

  private makeButton(label: string, onClick: () => void, primary = false, glyph: "left" | "right" | null = null): ButtonNode {
    const bg = this.add.graphics();
    const text = this.add
      .text(0, 0, label, pixelTextStyle(12, hex(primary ? COL.titleInk : COL.ink), { bold: true }))
      .setOrigin(0.5);
    const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const root = this.add.container(0, 0, [bg, text, hit]);
    const node: ButtonNode = {
      root,
      bg,
      label: text,
      hit,
      x: 0,
      y: 0,
      width: 10,
      height: 10,
      enabled: true,
      primary,
      glyph,
      onClick,
    };
    hit.on("pointerdown", () => {
      if (node.enabled) node.onClick();
    });
    return node;
  }

  private placeButton(node: ButtonNode, x: number, y: number, width: number, height: number): void {
    node.x = x;
    node.y = y;
    node.width = width;
    node.height = height;
    node.root.setPosition(x, y);
    this.drawButton(node);
  }

  private drawButton(node: ButtonNode): void {
    const w = Math.max(1, Math.round(node.width));
    const h = Math.max(1, Math.round(node.height));
    const x = -Math.floor(w / 2);
    const y = -Math.floor(h / 2);
    const g = node.bg;
    g.clear();
    if (node.primary && node.enabled) {
      bevelRect(g, x, y, w, h, { fill: COL.title, light: VGA.blue, dark: COL.titleDeep, thickness: 2 });
    } else {
      bevelRect(g, x, y, w, h, { fill: COL.frame, light: COL.frameLight, dark: COL.frameDark, thickness: 2 });
    }
    if (node.glyph) {
      const color = node.enabled ? (node.primary ? COL.titleInk : COL.ink) : COL.gray;
      const cx = x + Math.floor(w / 2);
      const cy = y + Math.floor(h / 2);
      if (node.glyph === "left") {
        fillPolygon(g, [[cx + 3, cy - 5], [cx + 3, cy + 5], [cx - 3, cy]], color);
      } else {
        fillPolygon(g, [[cx - 3, cy - 5], [cx - 3, cy + 5], [cx + 3, cy]], color);
      }
    }
    node.label.setFontSize(12);
    let color: number;
    if (!node.enabled) color = COL.gray;
    else if (node.primary) color = COL.titleInk;
    else if (node.state === true) color = COL.ok;
    else if (node.state === false) color = COL.muted;
    else color = COL.ink;
    node.label.setColor(hex(color));
    if (node.enabled) node.label.setShadow(0, 0, "#000000", 0, false, false);
    else node.label.setShadow(1, 1, "#ffffff", 0, false, true);
    node.hit.setSize(w, h);
  }

  /* --------------------------------- layout -------------------------------- */

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    this.desktop?.setPosition(0, 0).setSize(width, height);
    if (this.setupLayer) {
      this.setupLayer.destroy(true);
      this.setupLayer = this.add.container(0, 0);
      this.buildSetup();
      return;
    }
    if (!this.gameLayer) return;

    const pad = this.padVisible();
    this.shell.setPadsVisible(pad);
    const padReserve = pad ? PAD_RESERVE : 8;
    const margin = Math.max(6, Math.min(12, Math.round(width * 0.015)));
    const framePad = 8;
    const winW = Math.max(240, Math.min(width - margin * 2, 900));
    const winH = Math.max(220, height - margin * 2 - padReserve);
    const winX = Math.round((width - winW) / 2);
    const winY = margin;
    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + framePad;
    const innerY = titleY + TITLE_H + framePad;
    const innerW = winW - framePad * 2;
    const innerBottom = winY + winH - framePad;
    const compact = innerBottom - innerY < 380;
    const gap = compact ? 4 : 6;
    const answerH = compact ? 22 : 30;
    const panelH = compact ? 30 : 34;
    const secretH = compact ? 26 : 30;
    const questionH = compact ? 30 : 34;
    const buttonsH = compact ? 28 : 32;
    const cols = this.gridCols();
    const rows = Math.ceil(CHARS.length / cols);

    const answerY = innerY;
    const panelY = answerY + answerH + gap;
    const ownY = panelY + panelH + gap;
    const gridTop = ownY + secretH + gap;
    const buttonsY = innerBottom - buttonsH;
    const questionY = buttonsY - gap - questionH;
    const gridBottom = Math.max(gridTop + 40, questionY - gap);

    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    const g = this.chromeGfx;
    if (g) {
      g.clear();
      hardShadow(g, winX, winY, winW, winH, 3);
      bevelRect(g, winX, winY, winW, winH, {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      bevelRect(g, winX + 2, winY + 2, winW - 4, winH - 4, {
        fill: COL.frame,
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      pixelRect(g, titleX, titleY, titleW, TITLE_H, COL.title);
      pixelRect(g, titleX, titleY + TITLE_H - 1, titleW, 1, COL.titleDeep);
      pixelRect(g, titleX, titleY + TITLE_H, titleW, 1, COL.frameDark);
      pixelRect(g, titleX, titleY + TITLE_H + 1, titleW, 1, COL.frameLight);
      stampSprite(g, TITLE_ICON, { "#": COL.titleInk }, titleX + 9, titleY + Math.floor(TITLE_H / 2), 2);
      wellRect(g, innerX, ownY, innerW, secretH, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      wellRect(g, innerX + 4, ownY + 4, secretH - 8, secretH - 8, COL.paperShade, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 1,
      });
      // Sunken playfield behind the suspect grid.
      wellRect(g, innerX, gridTop - 4, innerW, gridBottom - gridTop + 8, COL.frame, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
      ditherFill(
        g,
        innerX + 2,
        gridTop - 2,
        innerW - 4,
        gridBottom - gridTop + 4,
        COL.frame,
        COL.paperShade,
        DITHER.check25,
        4,
      );
    }

    if (this.answerBg && this.answerText) {
      this.answerRect = { x: innerX, y: answerY, width: innerW, height: answerH };
      this.answerText.setPosition(innerX + 9, answerY + Math.floor(answerH / 2));
      this.answerText.setWordWrapWidth(Math.max(60, innerW - 18));
      this.drawAnswerBar();
    }

    const panelGap = 6;
    const panelW = Math.floor((innerW - panelGap) / 2);
    for (const panel of this.panels) {
      panel.width = panelW;
      panel.height = panelH;
      panel.root.setPosition(innerX + panel.seat * (panelW + panelGap), panelY);
      panel.name.setPosition(6, 3);
      panel.risk.setPosition(6, panelH - 4);
    }

    if (this.ownFace && this.ownName && this.secretRemaining) {
      const mini = 16;
      this.ownFace
        .setPosition(innerX + 4 + Math.floor((secretH - 8) / 2), ownY + Math.floor(secretH / 2))
        .setDisplaySize(mini, mini);
      this.ownName.setPosition(innerX + secretH + 4, ownY + Math.floor(secretH / 2));
      this.secretRemaining.setPosition(innerX + innerW - 6, ownY + Math.floor(secretH / 2));
    }

    this.questionRect = { x: innerX, y: questionY, width: innerW, height: questionH };
    if (this.questionText) {
      this.questionText.setPosition(innerX + 36, questionY + Math.floor(questionH / 2));
      this.questionText.setWordWrapWidth(Math.max(80, innerW - 80));
    }
    if (this.prevButton) this.placeButton(this.prevButton, innerX + 16, questionY + Math.floor(questionH / 2), 24, questionH - 8);
    if (this.nextButton) this.placeButton(this.nextButton, innerX + innerW - 16, questionY + Math.floor(questionH / 2), 24, questionH - 8);
    this.drawQuestionBar();

    const buttonGap = 5;
    const count = 5;
    const buttonW = Math.floor((innerW - buttonGap * (count - 1)) / count);
    const buttons = [this.askButton, this.guessButton, this.hintButton, this.autoButton, this.historyButton];
    buttons.forEach((button, index) => {
      if (!button) return;
      this.placeButton(
        button,
        innerX + Math.floor(buttonW / 2) + index * (buttonW + buttonGap),
        buttonsY + Math.floor(buttonsH / 2),
        buttonW,
        buttonsH,
      );
    });

    const availableW = innerW;
    const availableH = Math.max(40, gridBottom - gridTop);
    const cellW = availableW / cols;
    const cellH = availableH / rows;
    const maxW = Math.max(18, cellW - CARD_GAP);
    const maxH = Math.max(24, cellH - CARD_GAP);
    this.cardW = Math.max(18, Math.min(maxW, maxH * 0.78));
    this.cardH = Math.min(maxH, this.cardW * (4 / 3));
    for (const card of this.cards) {
      const col = card.index % cols;
      const row = Math.floor(card.index / cols);
      card.root.setPosition(Math.round(innerX + (col + 0.5) * cellW), Math.round(gridTop + (row + 0.5) * cellH));
    }

    this.refresh();
  }

  /* --------------------------------- refresh ------------------------------- */

  private refresh(): void {
    if (!this.gameLayer) return;
    const state = this.session.state;
    const viewer = this.session.viewer();

    for (const card of this.cards) this.refreshCard(card);
    for (const panel of this.panels) this.refreshPanel(panel);

    const own = state.secrets[viewer];
    const ownCharacter = characterAt(own);
    const handoff = this.session.isHandoff();
    const narrow = this.scale.width < 360;
    if (this.ownFace) this.ownFace.setTexture(this.faceKey(own)).setVisible(!handoff);
    this.ownName?.setText(
      handoff
        ? narrow
          ? "CARD HIDDEN"
          : "MYSTERY CARD HIDDEN"
        : narrow
          ? `CARD: ${ownCharacter.name.toUpperCase()}`
          : `YOUR CARD: ${ownCharacter.name.toUpperCase()}`,
    );
    const opponent = viewer === 0 ? 1 : 0;
    const down = state.flipped[opponent]?.filter(Boolean).length ?? 0;
    const facesLeft = CHARS.length - down;
    if (this.secretRemaining) {
      if (handoff) {
        this.secretRemaining.setText(narrow ? "PASS DEVICE" : "PASS THE DEVICE").setColor(hex(COL.muted));
      } else if (this.session.onlineMode) {
        this.secretRemaining.setText(`ROOM ${this.session.online?.code ?? ""}`).setColor(hex(COL.muted));
      } else if (this.revealEnabled) {
        const secret = characterAt(state.secrets[opponent]);
        this.secretRemaining
          .setText(narrow ? secret.name.toUpperCase() : `${this.session.nameFor(opponent)}: ${secret.name} (REVEALED)`)
          .setColor(hex(COL.warn));
      } else {
        this.secretRemaining
          .setText(narrow ? `${facesLeft} LEFT` : `${this.session.nameFor(opponent)}: ${facesLeft} FACES LEFT`)
          .setColor(hex(COL.muted));
      }
    }

    this.drawAnswerBar();
    if (this.answerText) this.answerText.setText(this.answerLine()).setColor(this.answerColor());

    const question = QUESTIONS[this.questionIndex];
    if (this.questionText) {
      this.questionText.setText(question ? question.text : "");
      this.questionText.setColor(hex(this.hintTarget === question?.id ? COL.warn : COL.ink));
    }
    this.drawQuestionBar();

    if (this.askButton) {
      this.askButton.enabled = this.canAct();
      this.drawButton(this.askButton);
    }
    if (this.guessButton) {
      this.guessButton.enabled = this.canAct();
      this.guessButton.label.setText(this.guessMode ? "Cancel" : "Guess");
      this.drawButton(this.guessButton);
    }
    if (this.hintButton) {
      this.hintButton.enabled = this.canAct();
      this.drawButton(this.hintButton);
    }
    if (this.autoButton) {
      this.autoButton.state = this.autoFlipEnabled;
      this.autoButton.enabled = this.session.state.phase === "playing";
      this.drawButton(this.autoButton);
    }
    if (this.historyButton) {
      this.historyButton.enabled = this.session.state.log.length > 0;
      this.drawButton(this.historyButton);
    }
    if (this.prevButton) this.drawButton(this.prevButton);
    if (this.nextButton) this.drawButton(this.nextButton);

    this.titleMeta?.setText(this.titleMetaLabel());
    this.updateHud();
  }

  private titleMetaLabel(): string {
    const state = this.session.state;
    if (this.session.onlineMode) return "ONLINE";
    if (state.phase === "roundEnd") return "ROUND OVER";
    if (state.phase === "matchEnd") return "MATCH OVER";
    if (state.phase !== "playing") return "SELECT MODE";
    const turn = `${this.session.nameFor(state.turn)} TURN`;
    return state.campaign ? `LV ${state.levelNum} \u00b7 ${turn}` : `R${state.round} \u00b7 ${turn}`;
  }

  private refreshCard(card: CardNode): void {
    const state = this.session.state;
    const viewer = this.session.viewer();
    const down = state.flipped[viewer]?.[card.index] ?? false;
    const isCursor = this.cursor === card.index;
    const inGuess = this.guessMode && this.canAct();
    const w = Math.max(10, Math.round(this.cardW));
    const h = Math.max(12, Math.round(this.cardH));
    const halfW = Math.floor(w / 2);
    const halfH = Math.floor(h / 2);

    const g = card.bg;
    g.clear();
    hardShadow(g, -halfW + 2, -halfH + 2, w, h, 2, VGA.black);
    bevelRect(g, -halfW, -halfH, w, h, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    const pad = w >= 40 ? 4 : 3;
    const titleH = w >= 54 && h >= 48 ? 16 : 0;
    if (titleH > 0) {
      pixelRect(g, -halfW + 2, -halfH + 2, w - 4, titleH, down ? COL.gray : COL.title);
      pixelRect(g, -halfW + 2, -halfH + 2 + titleH - 1, w - 4, 1, down ? COL.frameDark : COL.titleDeep);
    }
    const wellX = -halfW + pad;
    const wellY = -halfH + pad + (titleH > 0 ? titleH + 2 : 0);
    const wellW = Math.max(4, w - pad * 2);
    const wellH = Math.max(4, h - pad * 2 - (titleH > 0 ? titleH + 2 : 0));
    wellRect(g, wellX, wellY, wellW, wellH, down ? COL.paperShade : COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: wellW >= 30 ? 2 : 1,
    });

    const faceSize = Math.max(6, Math.min(wellW - 6, wellH - 6));
    card.face.setDisplaySize(faceSize, faceSize).setPosition(0, wellY + Math.floor(wellH / 2));

    card.name
      .setVisible(titleH > 0)
      .setPosition(0, -halfH + 2 + Math.floor(titleH / 2))
      .setColor(hex(down ? COL.frameLight : COL.titleInk))
      .setAlpha(down ? 0.7 : 1);

    if (isCursor) {
      const color = inGuess ? COL.rival : COL.reward;
      const t = 2;
      const len = Math.max(4, Math.min(9, Math.floor(Math.min(w, h) * 0.22)));
      const x0 = -halfW;
      const y0 = -halfH;
      for (const [bx, by, bw, bh] of [
        [x0, y0, len, t],
        [x0, y0, t, len],
        [x0 + w - len, y0, len, t],
        [x0 + w - t, y0, t, len],
        [x0, y0 + h - t, len, t],
        [x0, y0 + h - len, t, len],
        [x0 + w - len, y0 + h - t, len, t],
        [x0 + w - t, y0 + h - len, t, len],
      ] as const) {
        pixelRect(g, bx, by, bw, bh, color);
      }
    }

    const veil = card.veil;
    veil.clear();
    const was = this.downState.get(card.index) ?? false;
    this.downState.set(card.index, down);
    if (down) {
      ditherFill(veil, wellX, wellY, wellW, wellH, COL.paper, COL.gray, DITHER.check50, 2);
      const inset = Math.max(3, Math.floor(Math.min(wellW, wellH) * 0.16));
      const x0 = wellX + inset;
      const y0 = wellY + inset;
      const x1 = wellX + wellW - inset;
      const y1 = wellY + wellH - inset;
      pixelLine(veil, x0, y0, x1, y1, COL.danger, 2);
      pixelLine(veil, x1, y0, x0, y1, COL.danger, 2);
      if (!was) {
        veil.setScale(0.6);
        this.tweens.add({
          targets: veil,
          scale: 1,
          duration: 170,
          ease: steppedEase,
          onComplete: () => veil.setScale(1),
        });
      } else {
        veil.setScale(1);
      }
    } else {
      veil.setScale(1);
    }

    card.hit.setSize(w, h);
  }

  private refreshPanel(panel: PanelNode): void {
    const state = this.session.state;
    const seat = panel.seat;
    const score = Math.min(TARGET, state.scores[seat]);
    const miss = Math.min(MAX_MISS, state.wrong[seat].length);
    const skip = Math.min(MAX_SKIP, state.skipped[seat]);
    const active = state.phase === "playing" && state.turn === seat;

    panel.name.setText(this.session.nameFor(seat)).setColor(hex(active ? COL.title : COL.ink));
    panel.risk
      .setText(`${state.settings.threeMiss ? `MISS ${miss}/${MAX_MISS}` : "MISS OFF"}  SKIP ${skip}/${MAX_SKIP}`)
      .setColor(hex(skip > 0 ? COL.warn : COL.muted));

    const g = panel.bg;
    g.clear();
    const w = Math.max(1, Math.round(panel.width));
    const h = Math.max(1, Math.round(panel.height));
    wellRect(g, 0, 0, w, h, active ? COL.paper : COL.paperShade, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (active) {
      pixelRect(g, 2, 2, w - 4, 1, COL.title);
      pixelRect(g, 2, h - 3, w - 4, 1, COL.title);
      pixelRect(g, 2, 2, 1, h - 4, COL.title);
      pixelRect(g, w - 3, 2, 1, h - 4, COL.title);
    }

    const pip = 5;
    const pgap = 2;
    const total = TARGET * pip + (TARGET - 1) * pgap;
    const x0 = w - 8 - total;
    for (let index = 0; index < TARGET; index += 1) {
      const x = x0 + index * (pip + pgap);
      if (index < score) {
        pixelRect(g, x, 8, pip, pip, COL.title);
      } else {
        pixelRect(g, x, 8, pip, 1, COL.gray);
        pixelRect(g, x, 8 + pip - 1, pip, 1, COL.gray);
        pixelRect(g, x, 8, 1, pip, COL.gray);
        pixelRect(g, x + pip - 1, 8, 1, pip, COL.gray);
      }
    }
  }

  private answerTint(): number | null {
    const state = this.session.state;
    const last = state.log[state.log.length - 1];
    if (!last) return null;
    if (last.t === "qa") return last.ans ? VGA.green : VGA.maroon;
    if (last.t === "guess") return last.ok ? VGA.green : VGA.maroon;
    return VGA.olive;
  }

  private answerColor(): string {
    const tint = this.answerTint();
    if (tint === VGA.green) return hex(VGA.green);
    if (tint === VGA.maroon) return hex(VGA.maroon);
    if (tint === VGA.olive) return hex(VGA.olive);
    return hex(COL.ink);
  }

  private drawAnswerBar(): void {
    const bg = this.answerBg;
    if (!bg) return;
    const { x, y, width, height } = this.answerRect;
    if (width <= 0) return;
    bg.clear();
    wellRect(bg, x, y, width, height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    const tint = this.answerTint();
    if (tint !== null) {
      ditherFill(bg, x + 3, y + 3, width - 6, height - 6, COL.paper, tint, DITHER.check25, 2);
      pixelRect(bg, x + 3, y + 3, 3, height - 6, tint);
    }
  }

  private drawQuestionBar(): void {
    const g = this.questionBg;
    if (!g) return;
    const { x, y, width, height } = this.questionRect;
    if (width <= 0) return;
    g.clear();
    wellRect(g, x, y, width, height, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    if (this.hintTarget) {
      ditherFill(g, x + 3, y + 3, 6, height - 6, COL.warnLight, COL.warn, DITHER.check50, 2);
    }
  }

  private answerLine(): string {
    const state = this.session.state;
    const last: LogEntry | undefined = state.log[state.log.length - 1];
    if (!last) return "Ask a question or make a guess. Tap cards to flip them down.";
    if (last.t === "qa") {
      const question = questionById(last.q);
      return `${this.session.nameFor(last.a)}: "${question?.text ?? last.q}" \u2192 ${last.ans ? "YES" : "NO"}`;
    }
    if (last.t === "guess") {
      const name = characterAt(last.card).name;
      return last.ok
        ? `${this.session.nameFor(last.a)} guessed ${name} \u2014 correct!`
        : `${this.session.nameFor(last.a)} guessed ${name} \u2014 wrong (${last.miss ?? 0}/${MAX_MISS}).`;
    }
    return `${this.session.nameFor(last.a)} ran out of time \u2014 turn skipped (${last.skip}/${MAX_SKIP}).`;
  }

  /* ---------------------------------- input -------------------------------- */

  private onCard(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    if (this.guessMode && this.canAct()) {
      this.confirmGuess(index);
      return;
    }
    this.session.flip(index);
    this.refresh();
  }

  private confirmGuess(index: number): void {
    const character = characterAt(index);
    this.shell.showDialog("guess", {
      title: `Guess ${character.name}?`,
      body: "A correct guess wins the round. A wrong guess uses your turn.",
      actions: [
        {
          label: "Guess",
          variant: "primary",
          onClick: () => {
            this.guessMode = false;
            this.session.guess(index);
            this.refresh();
          },
        },
        { label: "Cancel" },
      ],
    });
  }

  private askQuestion(): void {
    if (!this.canAct()) return;
    const question = QUESTIONS[this.questionIndex];
    if (!question) return;
    this.hintTarget = null;
    this.session.ask(question.id);
    this.refresh();
  }

  private cycleQuestion(direction: number): void {
    if (this.isFrozen()) return;
    const total = QUESTIONS.length;
    this.questionIndex = (this.questionIndex + direction + total) % total;
    this.hintTarget = null;
    this.refresh();
  }

  private toggleGuessMode(): void {
    if (!this.canAct()) return;
    this.guessMode = !this.guessMode;
    this.refresh();
  }

  private toggleAutoFlip(): void {
    if (this.session.state.phase !== "playing") return;
    this.session.setAutoFlip(!this.autoFlipEnabled);
    this.refresh();
  }

  private hint(): void {
    if (!this.canAct()) return;
    const question = this.session.hintQuestion();
    if (!question) return;
    const index = QUESTIONS.findIndex((entry) => entry.id === question.id);
    if (index >= 0) this.questionIndex = index;
    this.hintTarget = question.id;
    this.hintStarted = 0;
    this.refresh();
  }

  private advanceHintFlash(): void {
    if (!this.hintTarget) return;
    const now = this.time.now;
    if (this.hintStarted === 0) {
      this.hintStarted = now;
      return;
    }
    if (now - this.hintStarted > 1800) {
      this.hintStarted = 0;
      this.hintTarget = null;
      this.refresh();
    }
  }

  private showHistory(): void {
    if (this.shell.isDialogOpen()) return;
    const state = this.session.state;
    const lines = state.log.slice(-10).reverse();
    this.shell.showDialog("history", {
      title: "Question history",
      body: lines.length
        ? lines.map((entry) => this.describeLog(entry)).join("\n")
        : "No questions yet.",
    });
  }

  private describeLog(entry: LogEntry): string {
    const name = this.session.nameFor(entry.a);
    if (entry.t === "qa") {
      const question = questionById(entry.q);
      return `${name}: ${question?.text ?? entry.q} \u2192 ${entry.ans ? "YES" : "NO"}`;
    }
    if (entry.t === "guess") {
      return `${name}: guessed ${characterAt(entry.card).name} \u2192 ${entry.ok ? "correct" : "wrong"}`;
    }
    return `${name}: skipped turn (${entry.skip}/${MAX_SKIP})`;
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (!this.gameLayer) {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.startMode({ campaign: true });
      }
      return;
    }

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
      this.restartLevel();
      return;
    }
    if (event.code === "KeyM") {
      event.preventDefault();
      this.backToMenu();
      return;
    }

    if (this.isFrozen()) return;

    if (event.code === "KeyG") {
      event.preventDefault();
      this.toggleGuessMode();
      return;
    }
    if (event.code === "KeyA") {
      event.preventDefault();
      this.askQuestion();
      return;
    }
    if (event.code === "KeyQ") {
      event.preventDefault();
      this.cycleQuestion(-1);
      return;
    }
    if (event.code === "KeyE") {
      event.preventDefault();
      this.cycleQuestion(1);
      return;
    }
    if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      const state = this.session.state;
      if (state.phase === "playing") this.onCard(this.cursor);
      else if (state.phase === "roundEnd") this.nextLevel();
      else if (state.phase === "matchEnd") {
        this.shell.hideDialog("result");
        this.lastHandoffKey = "";
        this.session.rematch();
        this.refresh();
      }
      return;
    }

    const cols = this.gridCols();
    if (event.code === "ArrowLeft") {
      this.moveCursor(-1);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(-cols);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(cols);
      event.preventDefault();
    }
  }

  private moveCursor(delta: number): void {
    this.cursor = Math.max(0, Math.min(CHARS.length - 1, this.cursor + delta));
    this.refresh();
  }

  private pollPad(): void {
    const ask = this.shell.consumePress(0, "ask");
    const guess = this.shell.consumePress(0, "guess");
    const hint = this.shell.consumePress(0, "hint");
    if (this.isFrozen()) return;
    if (ask) this.askQuestion();
    if (guess) this.toggleGuessMode();
    if (hint) this.hint();
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onHelp();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    this.hooks.onCheats();
  }

  private backToMenu(): void {
    for (const name of ["result", "guess", "history", "help", "cheats"]) this.shell.hideDialog(name);
    this.botTimer?.remove(false);
    this.botTimer = null;
    this.session.toMenu();
    this.showSetup();
  }

  /* --------------------------------- timing -------------------------------- */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen() || this.session.isHandoff();
  }

  private canAct(): boolean {
    const state = this.session.state;
    return state.phase === "playing" && !this.isFrozen() && state.turn === this.session.viewer();
  }

  private scheduleBot(): void {
    const active = this.session.shouldBotMove() && !this.isFrozen();
    if (active) {
      if (!this.botTimer) {
        this.botTimer = this.time.delayedCall(1100 + Math.random() * 900, () => {
          this.botTimer = null;
          if (this.session.botMove()) this.refresh();
        });
      }
      return;
    }
    if (this.botTimer) {
      this.botTimer.remove(false);
      this.botTimer = null;
    }
  }

  private syncHandoff(): void {
    const state = this.session.state;
    if (!this.session.isLocal2p() || state.phase !== "playing") return;
    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;
    const key = `${state.round}|${state.turn}|${state.phase}`;
    if (key === this.lastHandoffKey) return;
    this.lastHandoffKey = key;
    this.session.setHandoff(true);
    this.refresh();
    this.shell.showPassDevice({
      nextPlayer: this.session.nameFor(state.turn),
      message: "Keep the mystery card secret! Hand the device over, then tap Ready.",
      readyLabel: "I'm ready \u25b6",
      onReady: () => {
        this.session.setHandoff(false);
        this.lastSecond = -1;
        this.refresh();
      },
      onCancel: () => {
        this.session.setHandoff(false);
        this.refresh();
      },
    });
  }

  private tickClockChip(): void {
    if (this.session.state.phase !== "playing") return;
    const second = Math.ceil(this.session.remainingMs() / 1000);
    if (second === this.lastSecond) return;
    this.lastSecond = second;
    this.shell.setChip("time", `${second}s`);
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const state = this.session.state;
    const viewer = this.session.viewer();

    let status = "Ready";
    if (this.shell.isPaused()) status = "Paused";
    else if (this.session.isHandoff()) status = "Pass the device";
    else if (state.phase === "playing") {
      if (this.session.isLocal2p()) status = `${this.session.nameFor(state.turn)}'s turn`;
      else status = state.turn === viewer ? "Your turn" : `${this.session.nameFor(state.turn)} is thinking\u2026`;
    } else if (state.phase === "roundEnd") status = "Round over";
    else if (state.phase === "matchEnd") status = "Match over";

    this.shell.setChip("status", status);
    this.shell.setChip(
      "level",
      this.session.onlineMode
        ? "Online"
        : state.campaign
          ? state.levelNum > CAMPAIGN_LEVELS
            ? `E${state.levelNum}`
            : `${state.levelNum}/${CAMPAIGN_LEVELS}`
          : state.round > 0
            ? String(state.round)
            : "\u2013",
    );
    this.shell.setChip("p1", String(Math.min(TARGET, state.scores[0])));
    this.shell.setChip("p2", String(Math.min(TARGET, state.scores[1])));
    this.shell.setChip(
      "miss",
      state.settings.threeMiss ? `${Math.min(MAX_MISS, state.wrong[viewer].length)}/${MAX_MISS}` : "off",
    );
    this.shell.setChip("skip", `${Math.min(MAX_SKIP, state.skipped[viewer])}/${MAX_SKIP}`);
    this.shell.setChip(
      "time",
      this.session.onlineMode
        ? "\u2013"
        : state.phase === "playing"
          ? `${Math.ceil(this.session.remainingMs() / 1000)}s`
          : "\u2013",
    );
    this.shell.setChip(
      "best",
      this.session.onlineMode ? `Room ${this.session.online?.code ?? ""}` : this.session.bestLabel,
    );
    this.shell.setActiveSeat(
      (this.session.onlineMode
        ? this.session.onlineSeat
        : state.phase === "playing"
          ? state.turn
          : 0) as 0 | 1,
    );
  }

  /* -------------------------------- results -------------------------------- */

  private handleRoundEnd(result: RoundResult): void {
    this.refresh();
    const state = this.session.state;
    const reveal = this.revealLine();
    if (state.campaign) {
      this.shell.showDialog("result", {
        title: `Level ${state.levelNum} failed`,
        body: `${this.reasonText(result)} ${reveal} Try this case again.`,
        actions: [
          {
            label: "Retry level",
            variant: "primary",
            onClick: () => {
              this.lastHandoffKey = "";
              this.session.next();
              this.refresh();
            },
          },
          { label: "Back to menu", onClick: () => this.backToMenu() },
        ],
      });
      return;
    }
    const local = this.session.isLocal2p();
    const title = local
      ? `${this.session.nameFor(result.winner)} wins the round!`
      : result.winner === 0
        ? "You win the round!"
        : "You lose the round!";
    this.shell.showDialog("result", {
      title,
      body: `${this.reasonText(result)} ${reveal} Score ${state.scores[0]} \u2013 ${state.scores[1]}.`,
      actions: [
        {
          label: "Next round",
          variant: "primary",
          onClick: () => {
            this.lastHandoffKey = "";
            this.session.next();
            this.refresh();
          },
        },
      ],
    });
  }

  private handleMatchEnd(winner: Seat, campaign: boolean): void {
    this.refresh();
    const state = this.session.state;
    if (campaign) {
      const endless = state.levelNum >= CAMPAIGN_LEVELS;
      const cleared = Math.min(this.session.clearedLevels, CAMPAIGN_LEVELS);
      const nextLabel = endless
        ? "Next endless case"
        : state.levelNum >= CAMPAIGN_LEVELS
          ? "Start endless"
          : "Next level";
      this.shell.showDialog("result", {
        title: endless ? `Endless ${state.levelNum} cleared!` : `Level ${state.levelNum} cleared!`,
        body:
          `${this.reasonText(state.roundResult ?? { winner, reason: "guess" })} ${this.revealLine()} ` +
          `Campaign: ${cleared}/${CAMPAIGN_LEVELS}` +
          (this.session.unlockedLevel > CAMPAIGN_LEVELS ? " \u00b7 Endless unlocked" : ""),
        actions: [
          {
            label: nextLabel,
            variant: "primary",
            onClick: () => {
              this.lastHandoffKey = "";
              this.session.rematch();
              this.refresh();
            },
          },
          { label: "Back to menu", onClick: () => this.backToMenu() },
        ],
      });
      return;
    }

    const local = this.session.isLocal2p();
    const title = local
      ? `${this.session.nameFor(winner)} wins the match!`
      : winner === 0
        ? "You win the match!"
        : "You lose the match!";
    const best = this.session.matchBest;
    this.shell.showDialog("result", {
      title,
      body:
        `${this.revealLine()} Final score ${state.scores[0]} \u2013 ${state.scores[1]}.` +
        (best !== null ? ` Best match: ${best} moves.` : ""),
      actions: [
        {
          label: "Play again",
          variant: "primary",
          onClick: () => {
            this.lastHandoffKey = "";
            this.session.rematch();
            this.refresh();
          },
        },
        { label: "Back to menu", onClick: () => this.backToMenu() },
      ],
    });
  }

  private reasonText(result: RoundResult): string {
    if (result.reason === "guess") return "Correct identification!";
    if (result.reason === "misses") return `${this.session.nameFor(result.winner === 0 ? 1 : 0)} made 3 wrong guesses.`;
    return `${this.session.nameFor(result.winner === 0 ? 1 : 0)} missed 3 turns in a row.`;
  }

  private revealLine(): string {
    const state = this.session.state;
    return (
      `Mystery cards: ${this.session.nameFor(0)} ${characterAt(state.secrets[0]).name} \u00b7 ` +
      `${this.session.nameFor(1)} ${characterAt(state.secrets[1]).name}.`
    );
  }

  /* -------------------------------- textures ------------------------------- */

  private faceKey(id: number): string {
    const key = FACE_TEXTURE_PREFIX + id;
    return this.textures.exists(key) ? key : "__WHITE";
  }

  private ensureFaceTextures(): void {
    for (const character of CHARS) {
      const key = FACE_TEXTURE_PREFIX + character.id;
      if (!this.textures.exists(key)) bitmapTexture(this, key, faceBitmap(character));
    }
  }
}
