/*
 * Phaser view for Guess Who. Rules, campaign levels and progress live in
 * logic.ts / levels.ts / session.ts; this scene draws the board and turns
 * pointer, keyboard and touch-pad input into session actions.
 *
 * Visuals follow the retro OS 9x system: a teal desktop dither behind a silver
 * application window, a navy title bar, paper wells for clues and answers, the
 * four suspects as a wall of mini windows with chunky pixel portraits, and a
 * sunken status strip. Bevel direction carries depth; no gradients.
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
  pixelEllipseOutline,
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { LIVES, MAX_CLUES, type RoundState, revealedClues } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { GuessWhoSession, type LoseResult, type WinResult } from "./session";

const C = cartridge("guess-who");

/* OS 9x chrome plus the cartridge accents for case-file highlights. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  muted: MIX.inkMuted,
  title: C.field,
  titleDeep: C.fieldDeep,
  accent: C.accent,
  highlight: C.reward,
  good: VGA.green,
  goodLight: VGA.lime,
  goodDeep: MIX.deepGreen,
  bad: VGA.maroon,
  badLight: VGA.red,
  badDeep: MIX.deepMaroon,
  silverLight: MIX.silverLight,
} as const;

/** Room kept at the bottom of the canvas for the shell's touch pad. */
const PAD_RESERVE = 62;
/** Legacy lock after a guess before the board reacts. */
const RESULT_DELAY = 900;
const OPTION_COUNT = 4;
const TITLE_H = 22;

/** 8x8 magnifier for the window title bar. */
const MAGNIFIER = [
  "..WWWW..",
  ".W....W.",
  "W......W",
  "W......W",
  "W......W",
  ".W....W.",
  "..WWWW..",
  "......WW",
] as const;

/** 7x6 heart for the lives cells. */
const HEART = [".AA.AA.", "AAAAAAA", "AAAAAAA", ".AAAAA.", "..AAA..", "...A..."] as const;

/** 8x6 check stamp for the solved suspect. */
const CHECK = ["......AA", ".....AA.", "....AA..", "AA.AA...", ".AAA....", "..A....."] as const;

/*
 * Suspect portraits are 16-wide character grids stamped at an integer scale.
 * The ears change with the name hash so the wall reads as different animals.
 */
const FACE_EARS: ReadonlyArray<readonly string[]> = [
  ["..AA........AA..", ".AAAA......AAAA.", ".AAAA......AAAA.", ".AAAAAAAAAAAAAA."],
  ["...AA......AA...", "..AAAA....AAAA..", "..AAAA....AAAA..", ".AAAAAAAAAAAAAA."],
  ["..AA........AA..", "..AA........AA..", ".AAAA......AAAA.", ".AAAAAAAAAAAAAA."],
] as const;

const FACE_BODY = [
  "AAAAAAAAAAAAAAAA",
  "AAAAAAAAAAAAAAAA",
  "AAAEWAAAAAAEWAAA",
  "AAAEEAAAAAAEEAAA",
  "AAAAAAAAAAAAAAAA",
  "AAAAAAMMMMMMAAAA",
  "AAAAAMMNNMMAAAAA",
  "AAAAAMMMMMMAAAAA",
  ".AAAAAAAAAAAAAA.",
  "..AAAAAAAAAAAA..",
  "....AAAAAAAA....",
] as const;

const FURS: readonly number[] = [
  MIX.brown,
  MIX.brownLight,
  VGA.olive,
  VGA.silver,
  VGA.yellow,
  VGA.cyan,
  VGA.lime,
  VGA.magenta,
] as const;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface ClueNode {
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  badge: Phaser.GameObjects.Text;
  text: Phaser.GameObjects.Text;
}

interface OptionNode {
  index: number;
  root: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  keyLabel: Phaser.GameObjects.Text;
  hit: Phaser.GameObjects.Zone;
}

export interface GuessWhoSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Small stable hash so a suspect keeps the same face and fur colour. */
function nameSeed(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

export class GuessWhoScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: GuessWhoSceneCallbacks;
  private readonly session: GuessWhoSession;

  private boardLayer: Phaser.GameObjects.Container | null = null;
  private backdrop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private hudG: Phaser.GameObjects.Graphics | null = null;

  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private mysteryTitle: Phaser.GameObjects.Text | null = null;
  private mysteryBody: Phaser.GameObjects.Text | null = null;
  private stripClue: Phaser.GameObjects.Text | null = null;
  private stripStatus: Phaser.GameObjects.Text | null = null;
  private feedback: Phaser.GameObjects.Text | null = null;

  private readonly clueNodes: ClueNode[] = [];
  private readonly optionNodes: OptionNode[] = [];
  private readonly eliminated = new Set<number>();

  private windowBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private titleBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private mysteryBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private stripBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private stripLivesBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private stripClueBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private stripStatusBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private feedbackBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private clueBox: Box = { x: 0, y: 0, w: 0, h: 0 };

  private optionWidth = 10;
  private optionHeight = 10;
  private cols = 2;
  private cursor = 0;
  private cluePulse = 0;
  private settleTimer: Phaser.Time.TimerEvent | null = null;

  constructor(shell: GameShell, callbacks: GuessWhoSceneCallbacks = {}) {
    super("guess-who");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new GuessWhoSession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.after(RESULT_DELAY, () => this.showWinDialog(result)),
      onLose: (result) => this.after(RESULT_DELAY, () => this.showLoseDialog(result)),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();
    this.backdrop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "guess-who-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.boardLayer = this.add.container(0, 0);
    this.buildBoard();
    this.layout();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.settleTimer?.remove(false);
      this.settleTimer = null;
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
    this.updateHud();
  }

  update(): void {
    // Always drain the pad so presses made while frozen do not fire later.
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      more: this.shell.consumePress(0, "more"),
      guess: this.shell.consumePress(0, "guess"),
    };
    if (this.isFrozen()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.more) this.revealClue();
    if (pressed.guess) this.pick(this.cursor);
  }

  /* ------------------------------- lifecycle ------------------------------ */

  setPaused(paused: boolean): void {
    if (paused) {
      this.scene.pause();
      return;
    }
    for (const control of ["left", "right", "up", "down", "more", "guess"]) {
      this.shell.consumePress(0, control);
    }
    this.scene.resume();
  }

  restartLevel(): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.cursor = 0;
    this.eliminated.clear();
    this.cluePulse = 0;
    this.session.restart();
    this.refresh();
    this.updateHud();
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.cursor = 0;
    this.eliminated.clear();
    this.cluePulse = 0;
    this.session.newGame();
    this.refresh();
    this.updateHud();
  }

  nextLevel(): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.cursor = 0;
    this.eliminated.clear();
    this.cluePulse = 0;
    this.session.next();
    this.refresh();
    this.updateHud();
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.cancelTimer();
    this.shell.hideDialog("result");
    this.cursor = 0;
    this.eliminated.clear();
    this.cluePulse = 0;
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.refresh();
    this.updateHud();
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

  /* --------------------------------- cheats -------------------------------- */

  revealAllClues(): void {
    this.session.revealAllCluesCheat();
    this.refresh();
    this.updateHud();
  }

  markAnswer(): void {
    this.session.markAnswerCheat();
    this.refresh();
  }

  solveLevel(): void {
    if (this.session.round.phase !== "playing") return;
    this.session.solveCheat();
    this.refresh();
    this.updateHud();
  }

  restoreLife(): void {
    this.session.restoreLifeCheat();
    this.refresh();
    this.updateHud();
  }

  /* --------------------------------- board --------------------------------- */

  private buildBoard(): void {
    const layer = this.boardLayer;
    if (!layer) return;

    this.chrome = this.add.graphics();
    this.hudG = this.add.graphics();
    layer.add([this.chrome, this.hudG]);

    this.titleText = this.add
      .text(0, 0, "GUESS-WHO.EXE", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
      .setOrigin(1, 0.5);
    this.mysteryTitle = this.add
      .text(0, 0, "WHO IS IT?", pixelTextStyle(14, hex(COL.title), { bold: true }))
      .setOrigin(0, 0);
    this.mysteryBody = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted)))
      .setOrigin(0, 0);
    this.stripClue = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0, 0.5);
    this.stripStatus = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.title), { bold: true }))
      .setOrigin(0.5, 0.5);
    this.feedback = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
      .setOrigin(0, 0.5);
    layer.add([
      this.titleText,
      this.titleMeta,
      this.mysteryTitle,
      this.mysteryBody,
      this.stripClue,
      this.stripStatus,
      this.feedback,
    ]);

    for (let index = 0; index < MAX_CLUES; index += 1) {
      const bg = this.add.graphics();
      const badge = this.add
        .text(0, 0, String(index + 1), pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5);
      const text = this.add.text(0, 0, "", pixelTextStyle(12, hex(COL.ink))).setOrigin(0, 0.5);
      const root = this.add.container(0, 0, [bg, badge, text]);
      layer.add(root);
      this.clueNodes.push({ root, bg, badge, text });
    }

    for (let index = 0; index < OPTION_COUNT; index += 1) {
      const bg = this.add.graphics();
      const label = this.add
        .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
        .setOrigin(0.5);
      const keyLabel = this.add
        .text(0, 0, String(index + 1), pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(1, 0.5);
      const hit = this.add.zone(0, 0, 10, 10).setOrigin(0.5).setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pick(index));
      const root = this.add.container(0, 0, [bg, label, keyLabel, hit]);
      layer.add(root);
      this.optionNodes.push({ index, root, bg, label, keyLabel, hit });
    }
  }

  private layout(): void {
    if (!this.boardLayer) return;
    const width = this.scale.width;
    const height = this.scale.height;
    this.backdrop?.setPosition(0, 0).setSize(width, height);

    const margin = Math.max(8, Math.min(16, Math.round(Math.min(width, height) * 0.02)));
    const contentBottom = height - margin - PAD_RESERVE;

    const winX = margin;
    const winY = margin;
    const winW = width - margin * 2;
    const winH = Math.max(200, contentBottom - winY);
    const innerX = winX + 9;
    const innerY = winY + 33;
    const innerW = winW - 18;
    const innerH = Math.max(120, winH - 42);

    this.windowBox = { x: winX, y: winY, w: winW, h: winH };
    this.titleBox = { x: winX + 3, y: winY + 3, w: winW - 6, h: TITLE_H };

    const gap = innerH >= 300 ? 6 : 4;
    const stripH = innerH >= 360 ? 22 : 0;
    const feedbackH = 20;
    const stripY = innerY + innerH - stripH;
    const feedbackY = stripY - (stripH > 0 ? gap : 0) - feedbackH;

    this.stripBox = { x: innerX, y: stripY, w: innerW, h: stripH };
    this.feedbackBox = { x: innerX, y: feedbackY, w: innerW, h: feedbackH };

    let y = innerY;
    const mysteryH = innerH >= 330 ? Math.max(44, Math.min(58, Math.round(innerH * 0.1))) : 0;
    this.mysteryBox = { x: innerX, y, w: innerW, h: mysteryH };
    if (mysteryH > 0) y += mysteryH + gap;

    const optionsBottom = feedbackY - gap;
    const cols = width >= 640 || (height < 480 && width >= 320) ? 4 : width < 340 ? 1 : 2;
    const rows = Math.ceil(OPTION_COUNT / cols);
    const optionGap = 6;
    const lower = Math.max(60, optionsBottom - y);
    const maxOptionH = rows === 1 ? 112 : 84;
    const minOptionH = rows === 1 ? 52 : 44;
    const clueTarget = Math.min(108, Math.max(66, Math.round(lower * 0.42)));
    let optionH = Math.floor((lower - clueTarget - gap - optionGap * (rows - 1)) / rows);
    optionH = clamp(optionH, minOptionH, maxOptionH);
    if (optionH * rows + optionGap * (rows - 1) > lower - gap) {
      optionH = Math.max(36, Math.floor((lower - gap - optionGap * (rows - 1)) / rows));
    }

    const optionsH = optionH * rows + optionGap * (rows - 1);
    const optionsTop = optionsBottom - optionsH;
    this.cols = cols;
    this.optionWidth = Math.floor((innerW - optionGap * (cols - 1)) / cols);
    this.optionHeight = optionH;
    this.clueBox = { x: innerX, y, w: innerW, h: Math.max(0, optionsTop - gap - y) };

    for (const node of this.optionNodes) {
      const col = node.index % cols;
      const row = Math.floor(node.index / cols);
      node.root.setPosition(
        innerX + col * (this.optionWidth + optionGap) + Math.floor(this.optionWidth / 2),
        optionsTop + row * (optionH + optionGap) + Math.floor(optionH / 2),
      );
      node.hit.setSize(this.optionWidth, optionH);
      node.label.setPosition(0, Math.floor(optionH / 2) - 9);
      const barH = optionH >= 76 ? 16 : 12;
      node.keyLabel
        .setPosition(Math.floor(this.optionWidth / 2) - 8, -Math.floor(optionH / 2) + 4 + Math.floor(barH / 2))
        .setVisible(barH >= 16);
    }

    /* Title bar text. */
    this.titleText?.setPosition(this.titleBox.x + 20, this.titleBox.y + Math.floor(TITLE_H / 2));
    this.titleMeta
      ?.setPosition(this.titleBox.x + this.titleBox.w - 8, this.titleBox.y + Math.floor(TITLE_H / 2))
      .setVisible(this.titleBox.w >= 230);

    /* Evidence well. */
    const mystery = this.mysteryBox;
    this.mysteryTitle
      ?.setPosition(mystery.x + mystery.h + 8, mystery.y + 5)
      .setVisible(mystery.h > 0);
    this.mysteryBody
      ?.setPosition(mystery.x + mystery.h + 8, mystery.y + 25)
      .setWordWrapWidth(Math.max(40, mystery.w - mystery.h - 18))
      .setVisible(mystery.h > 0);

    /* Status strip cells. */
    if (stripH > 0) {
      const cellGap = 2;
      const cellW = Math.floor((innerW - cellGap * 2) / 3);
      this.stripLivesBox = { x: innerX, y: stripY, w: cellW, h: stripH };
      this.stripClueBox = { x: innerX + cellW + cellGap, y: stripY, w: cellW, h: stripH };
      this.stripStatusBox = { x: innerX + (cellW + cellGap) * 2, y: stripY, w: cellW, h: stripH };
      this.stripClue
        ?.setPosition(this.stripClueBox.x + 6, stripY + Math.floor(stripH / 2))
        .setVisible(true);
      this.stripStatus
        ?.setPosition(this.stripStatusBox.x + Math.floor(cellW / 2), stripY + Math.floor(stripH / 2))
        .setVisible(true);
    } else {
      this.stripLivesBox = { x: 0, y: 0, w: 0, h: 0 };
      this.stripClueBox = { x: 0, y: 0, w: 0, h: 0 };
      this.stripStatusBox = { x: 0, y: 0, w: 0, h: 0 };
      this.stripClue?.setVisible(false);
      this.stripStatus?.setVisible(false);
    }

    this.feedback?.setPosition(this.feedbackBox.x + 18, this.feedbackBox.y + Math.floor(feedbackH / 2));

    this.drawChrome();
    this.refresh();
  }

  /* -------------------------------- chrome -------------------------------- */

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    g.clear();
    const win = this.windowBox;
    if (win.w <= 0 || win.h <= 0) return;

    hardShadow(g, win.x + 3, win.y + 3, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    bevelRect(g, win.x + 2, win.y + 2, win.w - 4, win.h - 4, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 1,
    });

    const title = this.titleBox;
    pixelRect(g, title.x, title.y, title.w, title.h, COL.title);
    pixelRect(g, title.x, title.y + title.h, title.w, 1, COL.ink);
    pixelRect(g, title.x, title.y + title.h - 2, title.w, 1, COL.titleDeep);
    stampSprite(g, MAGNIFIER, { W: VGA.white }, title.x + 11, title.y + Math.floor(title.h / 2), 1);

    /* Evidence well: paper panel with a chunky magnifier. */
    const mystery = this.mysteryBox;
    if (mystery.h > 0) {
      wellRect(g, mystery.x, mystery.y, mystery.w, mystery.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      const cx = mystery.x + Math.floor(mystery.h / 2);
      const cy = mystery.y + Math.floor(mystery.h / 2);
      const radius = Math.max(6, Math.min(11, Math.floor(mystery.h / 2) - 8));
      pixelEllipseOutline(g, cx, cy, radius, radius, COL.title, 2);
      pixelLine(g, cx + radius - 1, cy + radius - 1, cx + radius + 5, cy + radius + 5, COL.title, 3);
      pixelRect(g, cx - 4, cy - 4, 3, 2, COL.accent);
    }

    /* Status strip: three sunken cells on the silver body. */
    if (this.stripBox.h > 0) {
      for (const cell of [this.stripLivesBox, this.stripClueBox, this.stripStatusBox]) {
        wellRect(g, cell.x, cell.y, cell.w, cell.h, COL.paper, {
          light: COL.chromeLight,
          dark: COL.chromeDark,
          thickness: 1,
        });
      }
    }

    /* Feedback well. */
    const feedback = this.feedbackBox;
    wellRect(g, feedback.x, feedback.y, feedback.w, feedback.h, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
  }

  /* -------------------------------- refresh -------------------------------- */

  private refresh(): void {
    const round = this.session.round;
    this.drawClues(round);
    this.drawOptions(round);
    this.drawHudBits(round);
    this.updateTexts(round);
  }

  private updateTexts(round: RoundState): void {
    this.titleMeta?.setText(round.levelNumber > CAMPAIGN_LEVELS ? "ENDLESS" : `CASE ${round.levelNumber}`);

    this.mysteryBody
      ?.setText(`${round.clueCount}/${MAX_CLUES} clues on file.`)
      .setColor(hex(COL.muted));

    const tone = round.feedbackTone === "good" ? COL.good : round.feedbackTone === "bad" ? COL.bad : COL.muted;
    this.feedback?.setText(round.feedback || "Read the clue, then pick the animal.").setColor(hex(tone));

    this.stripClue?.setText(`CLUE ${round.clueCount}/${MAX_CLUES}`);
    this.stripStatus
      ?.setText(this.statusLabel(round))
      .setColor(hex(round.phase === "won" ? COL.good : round.phase === "lost" ? COL.bad : COL.title));
  }

  private statusLabel(round: RoundState): string {
    if (round.phase === "won") return "CLEAR";
    if (round.phase === "lost") return "OVER";
    if (round.locked) return "CHECK";
    return "PLAY";
  }

  private drawClues(round: RoundState): void {
    const visible = revealedClues(round);
    const gap = 4;
    const wrap = Math.max(60, this.clueBox.w - 38);

    for (const [index, node] of this.clueNodes.entries()) {
      const text = visible[index];
      node.root.setVisible(text !== undefined && this.clueBox.h > 0);
      if (text === undefined) continue;
      node.text.setText(text).setFontSize(12).setWordWrapWidth(wrap);
    }

    const measure = (): number[] =>
      this.clueNodes
        .slice(0, visible.length)
        .map((node) => Math.max(20, Math.ceil(node.text.height) + 12));

    let heights = measure();
    let total = heights.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, visible.length - 1);
    const available = this.clueBox.h;
    if (total > available && visible.length > 0) {
      const row = Math.max(16, Math.floor((available - gap * (visible.length - 1)) / visible.length));
      heights = heights.map(() => row);
      total = heights.reduce((sum, value) => sum + value, 0) + gap * Math.max(0, visible.length - 1);
    }

    let y = this.clueBox.y + Math.max(0, Math.floor((available - total) / 2));
    for (const [index, node] of this.clueNodes.entries()) {
      const rowH = heights[index];
      if (rowH === undefined) continue;
      node.root.setPosition(this.clueBox.x, y);
      const g = node.bg;
      g.clear();
      wellRect(g, 0, 0, this.clueBox.w, rowH, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });

      const badgeSize = Math.max(12, Math.min(18, rowH - 6));
      const badgeX = 4;
      const badgeY = Math.floor((rowH - badgeSize) / 2);
      const newest = index === visible.length - 1;
      pixelRect(g, badgeX, badgeY, badgeSize, badgeSize, newest && this.cluePulse > 0 ? COL.highlight : COL.title);
      if (newest && this.cluePulse > 0) {
        pixelRect(g, badgeX - 2, badgeY - 2, badgeSize + 4, 1, COL.highlight);
        pixelRect(g, badgeX - 2, badgeY + badgeSize + 1, badgeSize + 4, 1, COL.highlight);
      }
      node.badge
        .setPosition(badgeX + Math.floor(badgeSize / 2), badgeY + Math.floor(badgeSize / 2))
        .setColor(hex(newest && this.cluePulse > 0 ? COL.ink : VGA.white));
      node.text.setPosition(30, Math.floor(rowH / 2));
      y += rowH + gap;
    }
  }

  private drawOptions(round: RoundState): void {
    for (const node of this.optionNodes) {
      const w = this.optionWidth;
      const h = this.optionHeight;
      const left = -Math.floor(w / 2);
      const top = -Math.floor(h / 2);
      const name = round.options[node.index] ?? "";
      const correct = name.length > 0 && name === round.answer;
      const picked = round.pickedIndex === node.index;
      const marked = round.markedIndex === node.index;
      const eliminated = this.eliminated.has(node.index) && !correct;
      const good = correct && (picked || marked || round.phase !== "playing");
      const disabled = round.phase !== "playing" || round.locked;
      const focus = this.cursor === node.index && round.phase === "playing" && !round.locked;

      const g = node.bg;
      g.clear();
      bevelRect(g, left, top, w, h, {
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });

      const barH = h >= 76 ? 16 : 12;
      const barX = left + 4;
      const barY = top + 4;
      const barW = w - 8;
      const barColor = good ? COL.good : eliminated ? COL.bad : COL.title;
      pixelRect(g, barX, barY, barW, barH, barColor);
      pixelRect(g, barX + 3, barY + Math.max(2, Math.floor((barH - 6) / 2)), 6, 6, VGA.white);
      pixelRect(
        g,
        barX + 4,
        barY + Math.max(2, Math.floor((barH - 6) / 2)) + 2,
        1,
        1,
        barColor,
      );
      pixelRect(
        g,
        barX + 6,
        barY + Math.max(2, Math.floor((barH - 6) / 2)) + 2,
        1,
        1,
        barColor,
      );

      const nameH = 14;
      const wellX = left + 4;
      const wellY = barY + barH + 3;
      const wellW = w - 8;
      const wellH = Math.max(10, h - (barH + 3 + 4 + nameH + 3));
      wellRect(g, wellX, wellY, wellW, wellH, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });

      const cx = left + Math.floor(w / 2);
      const cy = wellY + Math.floor(wellH / 2);
      const faceSize = Math.max(16, Math.min(wellW - 8, wellH - 6));
      const seed = nameSeed(name) + node.index;
      this.drawFace(g, cx, cy, faceSize, seed, eliminated ? VGA.gray : (FURS[seed % FURS.length] ?? MIX.brown));

      if (eliminated) {
        ditherFill(
          g,
          wellX + 2,
          wellY + 2,
          wellW - 4,
          wellH - 4,
          COL.paper,
          COL.silverLight,
          DITHER.check50,
          2,
        );
        pixelLine(g, wellX + 5, wellY + 5, wellX + wellW - 5, wellY + wellH - 5, VGA.red, 3);
        pixelLine(g, wellX + wellW - 5, wellY + 5, wellX + 5, wellY + wellH - 5, VGA.red, 3);
      }
      if (good) {
        pixelRect(g, wellX + 1, wellY + 1, wellW - 2, 2, COL.good);
        pixelRect(g, wellX + 1, wellY + wellH - 3, wellW - 2, 2, COL.good);
        pixelRect(g, wellX + 1, wellY + 1, 2, wellH - 2, COL.good);
        pixelRect(g, wellX + wellW - 3, wellY + 1, 2, wellH - 2, COL.good);
        stampSprite(g, CHECK, { A: COL.good }, wellX + wellW - 8, wellY + 9, 1);
      } else if (marked) {
        this.marquee(g, wellX, wellY, wellW, wellH, COL.good);
      }

      if (focus) this.marquee(g, left, top, w, h, COL.highlight);

      node.label
        .setText(name)
        .setFontSize(12)
        .setColor(
          hex(good ? COL.good : eliminated ? COL.muted : disabled ? COL.muted : COL.ink),
        );
      node.keyLabel.setColor(hex(eliminated ? COL.silverLight : VGA.white));
    }
  }

  private drawHudBits(round: RoundState): void {
    const g = this.hudG;
    if (!g) return;
    g.clear();

    if (this.stripBox.h > 0) {
      const box = this.stripLivesBox;
      const slots = Math.max(LIVES, round.lives);
      const spacing = 9;
      const startX = box.x + 6;
      const cy = box.y + Math.floor(box.h / 2);
      for (let index = 0; index < slots; index += 1) {
        stampSprite(
          g,
          HEART,
          { A: index < round.lives ? VGA.red : MIX.inkMuted },
          startX + index * spacing + 3,
          cy,
          1,
        );
      }
    }

    const tone =
      round.feedbackTone === "good"
        ? COL.good
        : round.feedbackTone === "bad"
          ? COL.bad
          : COL.title;
    pixelRect(
      g,
      this.feedbackBox.x + 5,
      this.feedbackBox.y + Math.floor(this.feedbackBox.h / 2) - 4,
      8,
      8,
      tone,
    );
  }

  /* -------------------------------- drawing -------------------------------- */

  private drawFace(
    g: Phaser.GameObjects.Graphics,
    cx: number,
    cy: number,
    size: number,
    seed: number,
    fur: number,
  ): void {
    const ears = FACE_EARS[seed % FACE_EARS.length] ?? FACE_EARS[0];
    if (!ears) return;
    const rows = [...ears, ...FACE_BODY];
    const scale = Math.max(1, Math.floor(size / 16));
    stampSprite(
      g,
      rows,
      { A: fur, E: VGA.black, W: VGA.white, M: VGA.white, N: VGA.black },
      cx,
      cy,
      scale,
    );
  }

  /** Dashed 2px selection frame, the classic marching-ants marquee. */
  private marquee(
    g: Phaser.GameObjects.Graphics,
    x: number,
    y: number,
    width: number,
    height: number,
    color: number,
  ): void {
    const thickness = 2;
    const dash = 3;
    const step = 6;
    for (let offset = 0; offset < width; offset += step) {
      const run = Math.min(dash, width - offset);
      pixelRect(g, x + offset, y, run, thickness, color);
      pixelRect(g, x + offset, y + height - thickness, run, thickness, color);
    }
    for (let offset = 0; offset < height; offset += step) {
      const run = Math.min(dash, height - offset);
      pixelRect(g, x, y + offset, thickness, run, color);
      pixelRect(g, x + width - thickness, y + offset, thickness, run, color);
    }
  }

  /* --------------------------------- input --------------------------------- */

  private pick(index: number): void {
    if (this.isFrozen()) return;
    this.cursor = index;
    const outcome = this.session.guess(index);
    if (outcome.kind === "wrong" || outcome.kind === "lost") this.eliminated.add(index);
    this.refresh();
    this.updateHud();
    if (outcome.kind === "wrong") {
      this.after(RESULT_DELAY, () => {
        this.session.unlock();
        this.refresh();
        this.updateHud();
      });
    }
  }

  private revealClue(): void {
    if (this.isFrozen()) return;
    if (!this.session.revealClue()) return;
    this.cluePulse = 1;
    this.tweens.add({
      targets: this,
      cluePulse: 0,
      duration: 240,
      ease: (t: number) => Math.floor(t * 4) / 4,
      onUpdate: () => this.refresh(),
    });
    this.refresh();
    this.updateHud();
  }

  private moveCursor(dx: number, dy: number): void {
    if (this.isFrozen()) return;
    const col = clamp((this.cursor % this.cols) + dx, 0, this.cols - 1);
    const row = clamp(Math.floor(this.cursor / this.cols) + dy, 0, Math.ceil(OPTION_COUNT / this.cols) - 1);
    this.cursor = Math.min(OPTION_COUNT - 1, row * this.cols + col);
    this.refresh();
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
      this.restartLevel();
      return;
    }
    if (event.code === "KeyM" || event.key === "?") {
      event.preventDefault();
      this.revealClue();
      return;
    }
    if (this.isFrozen()) return;

    if (/^[1-4]$/.test(event.key)) {
      event.preventDefault();
      this.pick(Number(event.key) - 1);
      return;
    }
    if (event.code === "ArrowLeft") {
      this.moveCursor(-1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowRight") {
      this.moveCursor(1, 0);
      event.preventDefault();
    } else if (event.code === "ArrowUp") {
      this.moveCursor(0, -1);
      event.preventDefault();
    } else if (event.code === "ArrowDown") {
      this.moveCursor(0, 1);
      event.preventDefault();
    } else if (event.code === "Space" || event.code === "Enter") {
      event.preventDefault();
      this.pick(this.cursor);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen()) return;
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.callbacks.onCheats?.();
  }

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  /* --------------------------------- timing -------------------------------- */

  private after(ms: number, action: () => void): void {
    this.settleTimer?.remove(false);
    this.settleTimer = this.time.delayedCall(ms, () => {
      this.settleTimer = null;
      action();
    });
  }

  private cancelTimer(): void {
    this.settleTimer?.remove(false);
    this.settleTimer = null;
  }

  /* -------------------------------- results -------------------------------- */

  private showWinDialog(result: WinResult): void {
    this.refresh();
    this.updateHud();
    const endless = result.level > CAMPAIGN_LEVELS;
    const title = endless
      ? `Endless ${result.level} solved!`
      : result.level === CAMPAIGN_LEVELS
        ? "Level 100 clear!"
        : `Level ${result.level} clear!`;
    const body = endless
      ? `You solved ${result.answer}. Endless level ${result.level} cleared. Keep going!`
      : result.level === CAMPAIGN_LEVELS
        ? `It was a ${result.answer}. You cleared all 100 handcrafted levels. Level 101+ is endless mode - new cases keep coming!`
        : `It was a ${result.answer}! Ready for level ${result.nextLevel}?`;
    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        {
          label: result.level >= CAMPAIGN_LEVELS ? "Next endless level" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
        { label: "Replay", onClick: () => this.restartLevel() },
      ],
    });
  }

  private showLoseDialog(result: LoseResult): void {
    this.refresh();
    this.updateHud();
    const label = result.level > CAMPAIGN_LEVELS ? `Endless ${result.level}` : `${result.level}/${CAMPAIGN_LEVELS}`;
    this.shell.showDialog("result", {
      title: "Out of lives",
      body: `The animal was a ${result.answer}. Level ${label} not cleared - try again, detective.`,
      actions: [{ label: "Try again", variant: "primary", onClick: () => this.restartLevel() }],
    });
  }

  /* ---------------------------------- HUD ---------------------------------- */

  private updateHud(): void {
    const round = this.session.round;
    const level = this.session.levelIndex;
    this.shell.setChip("level", level > CAMPAIGN_LEVELS ? `E${level}` : `${level}/${CAMPAIGN_LEVELS}`);
    this.shell.setChip("lives", String(round.lives));
    this.shell.setChip("clue", `${round.clueCount}/${MAX_CLUES}`);
    this.shell.setChip(
      "status",
      this.shell.isPaused()
        ? "Paused"
        : round.phase === "won"
          ? "Clear"
          : round.phase === "lost"
            ? "Over"
            : round.locked
              ? "Check"
              : "Playing",
    );
    this.shell.setChip("best", this.session.bestLabel);
  }
}
