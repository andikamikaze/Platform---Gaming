/*
 * Phaser view for dont-blink: an OS 9x "DONT BLINK.EXE" window on the teal
 * desktop. The memorised grid is a sunken paper well of beveled tiles, the
 * phase clock is a segmented blink meter beside a staring rival face, and the
 * countdown is big VT323. All rules live in logic.ts/session.ts; this file
 * only renders the session snapshot and wires pointer, keyboard and pad input.
 */
import Phaser from "phaser";
import {
  DITHER,
  MIX,
  VGA,
  bevelRect,
  cartridge,
  fillPolygon,
  hardShadow,
  hex,
  patternTexture,
  pixelEllipse,
  pixelRect,
  pixelTextStyle,
  snapToPalette,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { ShapeId } from "./logic";
import { CAMPAIGN_LEVELS } from "./levels";
import { DontBlinkSession, type CheatName } from "./session";

const C = cartridge("dont-blink");

/* OS 9x chrome plus the staring-contest cast on top of the cartridge. */
const COL = {
  desktop: VGA.teal,
  desktopDeep: MIX.deepTeal,
  chrome: VGA.silver,
  chromeLight: VGA.white,
  chromeDark: MIX.inkMuted,
  paper: VGA.white,
  ink: VGA.black,
  inkMuted: MIX.inkMuted,
  title: VGA.navy,
  titleInk: VGA.white,
  accent: C.accent,
  accentDeep: C.field,
  reward: C.reward,
  danger: C.danger,
  success: VGA.green,
  successLight: VGA.lime,
  successDeep: MIX.deepGreen,
  warn: VGA.olive,
  warnLight: VGA.yellow,
  warnDeep: MIX.deepOlive,
  rival: C.rival,
  faceSkin: VGA.yellow,
  faceShade: VGA.olive,
  faceHair: MIX.brown,
  faceMouth: VGA.maroon,
} as const;

const HINT_MS = 1600;

/** 10x6 eye stamp for the title bar. */
const EYE_ICON = [
  "..EEEEEE..",
  ".EEEEEEEE.",
  "EEEEPPEEEE",
  "EEEEPPEEEE",
  ".EEEEEEEE.",
  "..EEEEEE..",
] as const;

type FaceMood = "stare" | "blink" | "happy" | "sad";

const FACE_PALETTE: Record<string, number> = {
  H: COL.faceHair,
  S: COL.faceSkin,
  B: COL.ink,
  W: VGA.white,
  P: VGA.black,
  M: COL.faceMouth,
  L: COL.faceShade,
};

/* 16x16 chunky faces; the rival stares, blinks with the round and reacts. */
const FACE_STARE = [
  "................",
  "....HHHHHHHH....",
  "...HHHHHHHHHH...",
  "..HHHHHHHHHHHH..",
  "..HHSSSSSSSSHH..",
  "..HSSSSSSSSSSH..",
  "..SSSSSSSSSSSS..",
  "..SBBSSSSSSBBS..",
  "..SWWSSSSSSWWS..",
  "..SWPSSSSSSPWS..",
  "..SWWSSSSSSWWS..",
  "..SSSSSSSSSSSS..",
  "..SSSSMMMMSSSS..",
  "...SSSSSSSSSS...",
  "....SSSSSSSS....",
  "................",
] as const;

const FACE_BLINK = [
  "................",
  "....HHHHHHHH....",
  "...HHHHHHHHHH...",
  "..HHHHHHHHHHHH..",
  "..HHSSSSSSSSHH..",
  "..HSSSSSSSSSSH..",
  "..SSSSSSSSSSSS..",
  "..SBBSSSSSSBBS..",
  "..SSSSSSSSSSSS..",
  "..SLLSSSSSSLLS..",
  "..SSSSSSSSSSSS..",
  "..SSSSSSSSSSSS..",
  "..SSSSMMMMSSSS..",
  "...SSSSSSSSSS...",
  "....SSSSSSSS....",
  "................",
] as const;

const FACE_HAPPY = [
  "................",
  "....HHHHHHHH....",
  "...HHHHHHHHHH...",
  "..HHHHHHHHHHHH..",
  "..HHSSSSSSSSHH..",
  "..HSSSSSSSSSSH..",
  "..SSSSSSSSSSSS..",
  "..SBBSSSSSSBBS..",
  "..SWWSSSSSSWWS..",
  "..SSSSSSSSSSSS..",
  "..SSSSSSSSSSSS..",
  "..SSSSSSSSSSSS..",
  "..SSMSSSSSSMSS..",
  "...SMMMMMMMMS...",
  "....SSSSSSSS....",
  "................",
] as const;

const FACE_SAD = [
  "................",
  "....HHHHHHHH....",
  "...HHHHHHHHHH...",
  "..HHHHHHHHHHHH..",
  "..HHSSSSSSSSHH..",
  "..HSSSSSSSSSSH..",
  "..SSSSSSSSSSSS..",
  "..SBBSSSSSSBBS..",
  "..SWWSSSSSSWWS..",
  "..SWPSSSSSSPWS..",
  "..SWWSSSSSSWWS..",
  "..SSSSSSSSSSSS..",
  "..SSSSMMMMSSSS..",
  "...SMMSSSSMMS...",
  "....SSSSSSSS....",
  "................",
] as const;

const FACE_ROWS: Record<FaceMood, readonly string[]> = {
  stare: FACE_STARE,
  blink: FACE_BLINK,
  happy: FACE_HAPPY,
  sad: FACE_SAD,
};

export interface DontBlinkSceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

interface CellNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  art: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  size: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function evenClamp(value: number, min: number, max: number): number {
  const clamped = clamp(Math.round(value), min, max);
  return clamped - (clamped % 2);
}

/** Phaser view for dont-blink; all rules live in logic.ts/session.ts. */
export class DontBlinkScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: DontBlinkSceneCallbacks;
  private readonly session: DontBlinkSession;

  private cells: CellNode[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private windowG: Phaser.GameObjects.Graphics | null = null;
  private faceG: Phaser.GameObjects.Graphics | null = null;
  private meterG: Phaser.GameObjects.Graphics | null = null;
  private flash: Phaser.GameObjects.Rectangle | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private phaseText: Phaser.GameObjects.Text | null = null;
  private faceLabel: Phaser.GameObjects.Text | null = null;
  private messageText: Phaser.GameObjects.Text | null = null;
  private timerText: Phaser.GameObjects.Text | null = null;

  private win: Box & { titleH: number } = { x: 0, y: 0, w: 0, h: 0, titleH: 20 };
  private boardBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private faceBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private timerBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private meterBox: Box = { x: 0, y: 0, w: 0, h: 0 };
  private footerTop = 0;
  private lastFace: FaceMood | "" = "";
  private lastMeterKey = "";
  private lastPhaseTone = -1;
  private lastTimerTone = -1;

  private cursor = 0;
  private kbMode = false;
  private hintUntil = 0;
  private lastRoundId = -1;
  private lastPhase = "";
  private lastHudKey = "";
  private changePainted = false;
  private resultShown = false;
  private campaignShown = false;
  private previousLevel = 0;

  constructor(shell: GameShell, callbacks: DontBlinkSceneCallbacks = {}) {
    super("dont-blink");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new DontBlinkSession();
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.input.mouse?.disableContextMenu();

    this.desktop = this.add
      .tileSprite(
        0,
        0,
        this.scale.width,
        this.scale.height,
        patternTexture(this, "dont-blink-desktop", COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);

    this.windowG = this.add.graphics();
    this.faceG = this.add.graphics();
    this.meterG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "DONT BLINK.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.phaseText = this.add
      .text(0, 0, "", pixelTextStyle(14, hex(COL.titleInk), { bold: true }))
      .setOrigin(1, 0.5);
    this.faceLabel = this.add
      .text(0, 0, "RIVAL", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0.5, 0);
    this.timerText = this.add
      .text(0, 0, "", pixelTextStyle(32, hex(COL.accentDeep), { family: "display" }))
      .setOrigin(0.5);
    this.messageText = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.inkMuted)))
      .setOrigin(0.5, 0);

    // White blink overlay above the grid (grid containers sit at depth 0).
    this.flash = this.add.rectangle(0, 0, 10, 10, VGA.white, 0).setDepth(50);

    this.input.keyboard?.on("keydown", this.handleKey, this);
    this.scale.on("resize", this.layout, this);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });

    this.syncAll(true);
  }

  update(time: number): void {
    const frozen = this.shell.isPaused() || this.shell.isDialogOpen();
    this.session.pause(frozen);
    if (!frozen) this.session.tick();

    if (this.hintUntil > 0 && time > this.hintUntil) {
      this.hintUntil = 0;
      this.messageText?.setColor(hex(COL.inkMuted));
      this.paintCell(this.cells[this.session.round.target]);
    }

    this.syncAll();
    this.pollPad();
  }

  setPaused(paused: boolean): void {
    this.session.pause(paused);
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  /** Shell restart / R: retries the level, or starts a new match after game over. */
  restart(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("campaign");
    this.resultShown = false;
    this.campaignShown = false;
    this.session.pause(false);
    if (this.session.over) this.session.playAgain();
    else this.session.restartLevel();
    this.kbMode = false;
    this.syncAll(true);
  }

  /** Pause menu: wipes progress and starts a fresh match at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("campaign");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.resultShown = false;
    this.campaignShown = false;
    this.session.pause(false);
    this.session.newGame();
    this.previousLevel = this.session.levelIndex;
    this.kbMode = false;
    this.syncAll(true);
  }

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("campaign");
    this.resultShown = false;
    this.campaignShown = false;
    this.session.pause(false);
    this.session.cheatJump(index);
    this.previousLevel = this.session.levelIndex;
    this.kbMode = false;
    this.syncAll(true);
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

  toggleCheat(name: CheatName): void {
    this.session.toggleCheat(name);
    if (name === "reveal") this.paintAll();
  }

  hint(): void {
    if (!this.canPlay()) return;
    this.hintUntil = this.time.now + HINT_MS;
    this.paintCell(this.cells[this.session.round.target]);
    this.messageText
      ?.setText("Hint: the glowing cell is the one that changed.")
      .setColor(hex(COL.warn));
  }

  /* ------------------------------ rendering ------------------------------ */

  private rebuild(): void {
    for (const node of this.cells) node.container.destroy();
    this.cells = [];
    this.cursor = 0;
    this.changePainted = false;
    this.hintUntil = 0;

    const count = this.session.round.n * this.session.round.n;
    for (let index = 0; index < count; index += 1) {
      const bg = this.add.graphics();
      const art = this.add.graphics();
      const hit = this.add
        .rectangle(0, 0, 10, 10, VGA.black, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.choose(index));
      hit.on("pointerover", () => {
        if (!this.canPlay()) return;
        this.cursor = index;
        this.kbMode = false;
        this.paintAll();
      });
      const container = this.add.container(0, 0, [bg, art, hit]);
      this.cells.push({ index, container, bg, art, hit, size: 0 });
    }
    this.layout();
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    if (width <= 0 || height <= 0) return;

    this.desktop?.setSize(width, height);

    // The shared touch pad floats over the bottom of the stage.
    const padBand = Math.min(210, Math.max(140, height * 0.3));
    const contentBottom = height - padBand;

    const winW = Math.max(240, Math.min(width - 16, 760));
    const winX = Math.round((width - winW) / 2);
    const winY = 8;
    const winH = Math.max(140, contentBottom - winY - 8);
    const titleH = 20;
    const innerY = winY + 3 + titleH + 6;
    const innerW = winW - 12;
    const innerBottom = winY + winH - 6;

    const compact = innerBottom - innerY < 320;
    const footerH = compact ? 48 : 76;
    const gridTop = innerY + 10;
    const gridBottom = innerBottom - footerH - 10;
    const availableH = Math.max(80, gridBottom - gridTop);
    const availableW = Math.max(160, innerW - 20);

    const n = this.session.round.n;
    const gap = evenClamp(Math.min(availableW, availableH) * 0.03, 4, 14);
    const rawCell = Math.min(
      (availableW - gap * (n - 1)) / n,
      (availableH - gap * (n - 1)) / n,
      150,
    );
    const cell = Math.max(18, Math.floor(rawCell / 2) * 2);
    const boardSize = n * cell + gap * (n - 1);
    const left = Math.round(width / 2 - boardSize / 2);
    const top = Math.round(gridTop + Math.max(0, (availableH - boardSize) / 2));

    this.win = { x: winX, y: winY, w: winW, h: winH, titleH };
    this.boardBox = { x: left - 8, y: top - 8, w: boardSize + 16, h: boardSize + 16 };
    this.footerTop = innerBottom - footerH;

    const faceSize = compact ? 0 : 56;
    this.faceBox = { x: left, y: this.footerTop, w: faceSize, h: faceSize > 0 ? 56 : 0 };
    const timerX = left + (faceSize > 0 ? faceSize + 6 : 0);
    const timerW = Math.max(80, boardSize - (faceSize > 0 ? faceSize + 6 : 0));
    const timerH = compact ? 28 : 56;
    this.timerBox = { x: timerX, y: this.footerTop, w: timerW, h: timerH };
    this.meterBox = compact
      ? { x: timerX + 62, y: this.footerTop + 9, w: Math.max(8, timerW - 68), h: 10 }
      : { x: timerX + 102, y: this.footerTop + 22, w: Math.max(8, timerW - 108), h: 12 };

    for (const node of this.cells) {
      const col = node.index % n;
      const row = Math.floor(node.index / n);
      node.size = cell;
      node.container.setPosition(
        left + col * (cell + gap) + cell / 2,
        top + row * (cell + gap) + cell / 2,
      );
      // Scale the 10x10 hit rectangle so Phaser's input area follows the cell.
      node.hit.setScale(cell / 10);
      this.paintCell(node);
    }

    this.flash?.setPosition(width / 2, top + boardSize / 2).setSize(boardSize + gap, boardSize + gap);

    const titleCY = winY + 3 + Math.floor(titleH / 2);
    this.titleText?.setPosition(winX + 3 + 22, titleCY);
    this.phaseText?.setPosition(winX + winW - 3 - 8, titleCY);
    this.faceLabel
      ?.setVisible(!compact)
      .setPosition(Math.round(this.faceBox.x + this.faceBox.w / 2), this.footerTop + 3);
    this.timerText?.setPosition(
      compact ? timerX + 32 : timerX + 50,
      this.footerTop + (compact ? 14 : 28),
    );
    this.messageText
      ?.setFontSize(12)
      .setPosition(Math.round(width / 2), this.footerTop + (compact ? 32 : 60))
      .setWordWrapWidth(Math.max(180, boardSize));

    this.drawChrome();
    this.lastMeterKey = "";
    this.syncTimer();
    this.syncFace(true);
  }

  private drawChrome(): void {
    const g = this.windowG;
    if (!g) return;
    g.clear();
    const win = this.win;
    if (win.w <= 0 || win.h <= 0) return;

    hardShadow(g, win.x, win.y, win.w, win.h, 3);
    bevelRect(g, win.x, win.y, win.w, win.h, {
      fill: COL.chrome,
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });

    const titleX = win.x + 3;
    const titleY = win.y + 3;
    const titleW = win.w - 6;
    pixelRect(g, titleX, titleY, titleW, win.titleH, COL.title);
    pixelRect(g, titleX, titleY + win.titleH, titleW, 1, COL.ink);
    stampSprite(
      g,
      EYE_ICON,
      { E: COL.titleInk, P: COL.ink },
      titleX + 12,
      titleY + Math.floor(win.titleH / 2),
      1,
    );

    const board = this.boardBox;
    if (board.w > 0) {
      wellRect(g, board.x, board.y, board.w, board.h, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
    }

    const face = this.faceBox;
    if (face.w > 0) {
      bevelRect(g, face.x, face.y, face.w, face.h, {
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      pixelRect(g, face.x + 3, face.y + 3, face.w - 6, 14, COL.title);
      wellRect(g, face.x + 4, face.y + 18, face.w - 8, 34, COL.paper, {
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 1,
      });
    }

    const timer = this.timerBox;
    if (timer.w > 0) {
      bevelRect(g, timer.x, timer.y, timer.w, timer.h, {
        fill: COL.chrome,
        light: COL.chromeLight,
        dark: COL.chromeDark,
        thickness: 2,
      });
      if (face.w > 0) {
        wellRect(g, timer.x + 4, timer.y + 4, 92, timer.h - 8, COL.paper, {
          light: COL.chromeLight,
          dark: COL.chromeDark,
          thickness: 2,
        });
      }
    }
  }

  private paintAll(): void {
    for (const node of this.cells) this.paintCell(node);
  }

  private paintCell(node: CellNode | undefined): void {
    if (!node) return;
    const size = Math.floor(node.size);
    if (size <= 0) return;
    const half = size / 2;

    const session = this.session;
    const round = session.round;
    const isTarget = node.index === round.target;
    const cell = session.changeVisible ? round.cells[node.index] : round.watched[node.index];
    if (!cell) return;

    const reveal = session.phase === "reveal" || session.phase === "over";
    const hinting = this.hintUntil > 0 && this.time.now <= this.hintUntil && isTarget;
    const xray = session.cheats.reveal && isTarget && session.phase === "find";
    const correct = reveal && isTarget;
    const wrong = reveal && session.picked === node.index && !session.good;
    const cursor = this.kbMode && this.canPlay() && this.cursor === node.index;

    let fill: number = COL.chrome;
    let light: number = COL.chromeLight;
    let dark: number = COL.chromeDark;
    let raised = true;
    if (correct) {
      fill = COL.successDeep;
      light = COL.successLight;
      dark = COL.ink;
    } else if (wrong) {
      fill = MIX.deepMaroon;
      light = VGA.red;
      dark = COL.ink;
    } else if (hinting || xray) {
      fill = COL.warn;
      light = COL.warnLight;
      dark = COL.warnDeep;
    } else if (cursor) {
      fill = COL.accentDeep;
      light = VGA.blue;
      dark = COL.ink;
      raised = false;
    }

    const thickness = Math.max(2, Math.round(size * 0.03));
    node.bg.clear();
    bevelRect(node.bg, -half, -half, size, size, { fill, light, dark, thickness, raised });
    if (correct || wrong || hinting || xray || cursor) {
      // Inner well line so flagged tiles read as pressed, not just recoloured.
      pixelRect(node.bg, -half + thickness + 1, -half + thickness + 1, size - (thickness + 1) * 2, 1, dark);
    }

    node.art.clear();
    drawShape(node.art, cell.shape, cell.color, size * 0.3 * (cell.big ? 1.28 : 1));
  }

  private syncAll(force = false): void {
    const session = this.session;
    if (force || session.roundId !== this.lastRoundId) {
      this.lastRoundId = session.roundId;
      this.rebuild();
    }

    if (session.changeVisible && !this.changePainted) {
      this.changePainted = true;
      this.paintCell(this.cells[session.round.target]);
    }

    if (session.phase === "blink" && this.lastPhase !== "blink") this.playFlash();
    if (session.phase === "reveal" && this.lastPhase !== "reveal") this.paintAll();
    this.lastPhase = session.phase;

    this.syncTexts();
    this.syncTimer();
    this.syncFace();
    this.syncHud();

    if (session.over) this.showResult();
    if (this.previousLevel === CAMPAIGN_LEVELS && session.levelIndex === CAMPAIGN_LEVELS + 1) {
      this.showCampaignDialog();
    }
    this.previousLevel = session.levelIndex;
  }

  private playFlash(): void {
    const flash = this.flash;
    if (!flash) return;
    this.tweens.killTweensOf(flash);
    flash.setAlpha(0);
    // Stepped fade: three hard frames, no smooth easing.
    this.tweens.add({
      targets: flash,
      alpha: 0.85,
      duration: 160,
      yoyo: true,
      ease: (t: number) => Math.floor(t * 3) / 3,
    });
  }

  private syncTexts(): void {
    const session = this.session;
    let phase = "";
    let message = "";
    switch (session.phase) {
      case "watch":
        phase = "Memorize";
        message =
          session.levelIndex > CAMPAIGN_LEVELS
            ? `Endless level ${session.levelIndex} - watch the grid`
            : `Level ${session.levelIndex} - watch the grid`;
        break;
      case "blink":
        phase = "Blink!";
        message = "One cell is changing...";
        break;
      case "find":
        phase = "Spot the change";
        message = "Tap the cell that changed";
        break;
      case "reveal":
        phase = session.good ? "Spotted!" : session.picked === -1 ? "Too slow" : "Missed";
        message = session.good
          ? "Nice - next level"
          : session.lives <= 0
            ? "Out of lives"
            : "Not that one - try again";
        break;
      case "over":
        phase = "Finished";
        message = "Out of lives";
        break;
    }
    this.phaseText?.setText(phase);
    const tone =
      session.phase === "blink"
        ? COL.warnLight
        : session.phase === "reveal"
          ? session.good
            ? COL.successLight
            : VGA.red
          : session.phase === "over"
            ? VGA.red
            : COL.titleInk;
    if (tone !== this.lastPhaseTone) {
      this.lastPhaseTone = tone;
      this.phaseText?.setColor(hex(tone));
    }
    // Keep the hint line up for its short window instead of overwriting it.
    if (this.hintUntil > 0 && this.time.now <= this.hintUntil) return;
    this.messageText?.setText(message);
  }

  private syncTimer(): void {
    const session = this.session;
    const fraction = session.phase === "over" ? 0 : session.timeFraction;
    const low = session.phase === "find" && session.remainingMs <= 5000;
    const color = session.paused
      ? COL.inkMuted
      : session.phase === "reveal"
        ? session.good
          ? COL.success
          : COL.danger
        : low
          ? VGA.maroon
          : COL.accentDeep;

    let label = "";
    if (session.phase === "watch" || session.phase === "find") label = `${session.timeLeftSec}s`;
    else if (session.phase === "reveal") label = session.good ? "OK" : "X";

    this.timerText?.setText(label);
    if (color !== this.lastTimerTone) {
      this.lastTimerTone = color;
      this.timerText?.setColor(hex(color));
    }
    this.drawMeter(fraction, color);
  }

  private drawMeter(fraction: number, color: number): void {
    const g = this.meterG;
    if (!g) return;
    const box = this.meterBox;
    if (box.w <= 8 || box.h <= 4) return;

    const segments = Math.max(6, Math.min(24, Math.floor(box.w / 10)));
    const gap = 2;
    const segW = Math.floor((box.w - 4 - gap * (segments - 1)) / segments);
    if (segW <= 0) return;
    const filled = fraction <= 0 ? 0 : Math.max(1, Math.round(fraction * segments));
    const key = `${box.x},${box.y},${box.w},${box.h},${segments},${filled},${color}`;
    if (key === this.lastMeterKey) return;
    this.lastMeterKey = key;

    g.clear();
    wellRect(g, box.x, box.y, box.w, box.h, COL.paper, {
      light: COL.chromeLight,
      dark: COL.chromeDark,
      thickness: 2,
    });
    const ix = box.x + 3;
    const iy = box.y + 3;
    const ih = box.h - 6;
    for (let index = 0; index < segments; index += 1) {
      const sx = ix + index * (segW + gap);
      if (index < filled) {
        pixelRect(g, sx, iy, segW, ih, color);
        pixelRect(g, sx, iy, segW, 1, COL.chromeLight);
      } else {
        pixelRect(g, sx, iy, segW, ih, MIX.silverLight);
        pixelRect(g, sx, iy, segW, 1, COL.chromeDark);
      }
    }
  }

  private faceMood(): FaceMood {
    const session = this.session;
    if (session.paused || session.phase === "blink") return "blink";
    if (session.phase === "reveal") return session.good ? "happy" : "sad";
    if (session.phase === "over") return "sad";
    return "stare";
  }

  private syncFace(force = false): void {
    const mood = this.faceMood();
    if (!force && mood === this.lastFace) return;
    this.lastFace = mood;
    const g = this.faceG;
    if (!g) return;
    g.clear();
    const face = this.faceBox;
    if (face.w <= 0) return;
    stampSprite(
      g,
      FACE_ROWS[mood],
      FACE_PALETTE,
      Math.round(face.x + face.w / 2),
      Math.round(face.y + 18 + 17),
      2,
    );
  }

  private syncHud(): void {
    const session = this.session;
    const time =
      session.phase === "watch" || session.phase === "find"
        ? `${session.timeLeftSec}s`
        : session.phase === "reveal"
          ? session.good
            ? "OK"
            : "X"
          : "--";
    const key = `${session.levelLabel}|${session.score}|${session.lives}|${session.bestLevel}|${time}`;
    if (key === this.lastHudKey) return;
    this.lastHudKey = key;
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", String(session.score));
    this.shell.setChip("lives", String(session.lives));
    this.shell.setChip("best", `L${session.bestLevel}`);
    this.shell.setChip("time", time);
  }

  private showResult(): void {
    if (this.resultShown) return;
    this.resultShown = true;
    const session = this.session;
    this.shell.showDialog("result", {
      title: "Game over",
      body:
        `Reached level ${session.levelIndex} - cleared ${session.score} level${session.score === 1 ? "" : "s"}. ` +
        `Best level ${session.bestLevel}, best score ${session.bestScore}.`,
      actions: [{ label: "Play again", variant: "primary", onClick: () => this.playAgain() }],
    });
  }

  private showCampaignDialog(): void {
    if (this.campaignShown) return;
    this.campaignShown = true;
    this.shell.showDialog("campaign", {
      title: "Campaign complete!",
      body: "All 100 handcrafted levels cleared. Endless generated levels continue from level 101.",
      actions: [{ label: "Keep playing", variant: "primary" }],
    });
  }

  private playAgain(): void {
    this.shell.hideDialog("result");
    this.session.pause(false);
    this.resultShown = false;
    this.campaignShown = false;
    this.session.playAgain();
    this.syncAll(true);
  }

  /* -------------------------------- input -------------------------------- */

  private canPlay(): boolean {
    return this.session.phase === "find" && !this.shell.isPaused() && !this.shell.isDialogOpen();
  }

  private choose(index: number): void {
    if (!this.canPlay()) return;
    const event = this.session.pick(index);
    if (event === "ignored") return;
    this.kbMode = false;
    this.cursor = index;
    this.paintAll();
    this.syncTexts();
    this.syncTimer();
    this.syncHud();
  }

  private moveCursor(dx: number, dy: number): void {
    if (!this.canPlay()) return;
    const n = this.session.round.n;
    const row = Math.floor(this.cursor / n);
    const col = this.cursor % n;
    this.cursor = ((row + dy + n) % n) * n + ((col + dx + n) % n);
    this.kbMode = true;
    this.paintAll();
  }

  private pollPad(): void {
    const pressed = {
      left: this.shell.consumePress(0, "left"),
      right: this.shell.consumePress(0, "right"),
      up: this.shell.consumePress(0, "up"),
      down: this.shell.consumePress(0, "down"),
      pick: this.shell.consumePress(0, "pick"),
      hint: this.shell.consumePress(0, "hint"),
    };
    if (!this.canPlay()) return;
    if (pressed.left) this.moveCursor(-1, 0);
    if (pressed.right) this.moveCursor(1, 0);
    if (pressed.up) this.moveCursor(0, -1);
    if (pressed.down) this.moveCursor(0, 1);
    if (pressed.pick) this.choose(this.cursor);
    if (pressed.hint) this.hint();
  }

  private handleKey(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) return;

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
      this.restart();
      return;
    }
    if (event.code === "KeyP" || event.code === "Escape") return; // the shell owns pause/close

    if (this.shell.isDialogOpen() || this.shell.isPaused()) return;

    const session = this.session;
    if (session.phase === "over") {
      if (event.code === "Enter" || event.code === "Space") {
        event.preventDefault();
        this.playAgain();
      }
      return;
    }
    if (session.phase !== "find") return;

    if (/^[1-9]$/.test(event.key)) {
      const index = Number(event.key) - 1;
      if (index < this.cells.length) this.choose(index);
      event.preventDefault();
      return;
    }

    const n = session.round.n;
    const row = Math.floor(this.cursor / n);
    const col = this.cursor % n;
    if (event.code === "ArrowLeft" || event.code === "KeyA") {
      event.preventDefault();
      this.moveCursor(-1, 0);
    } else if (event.code === "ArrowRight" || event.code === "KeyD") {
      event.preventDefault();
      this.moveCursor(1, 0);
    } else if (event.code === "ArrowUp" || event.code === "KeyW") {
      event.preventDefault();
      this.moveCursor(0, -1);
    } else if (event.code === "ArrowDown" || event.code === "KeyS") {
      event.preventDefault();
      this.moveCursor(0, 1);
    } else if (event.code === "Enter" || event.code === "Space") {
      if (target instanceof HTMLElement && target.closest("button")) return;
      event.preventDefault();
      this.kbMode = true;
      this.choose(row * n + col);
    }
  }

  private toggleHelp(): void {
    if (this.shell.isDialogOpen("help")) {
      this.shell.hideDialog("help");
      return;
    }
    this.shell.hideDialog("cheats");
    this.callbacks.onHelp?.();
  }

  private toggleCheats(): void {
    if (this.shell.isDialogOpen("cheats")) {
      this.shell.hideDialog("cheats");
      return;
    }
    if (this.shell.isDialogOpen("help")) return;
    this.callbacks.onCheats?.();
  }
}

/** Integer polygon points for the non-round cell shapes. */
function shapePoints(
  shape: Exclude<ShapeId, "circle" | "square">,
  radius: number,
): Array<readonly [number, number]> {
  const count = shape === "triangle" ? 3 : shape === "diamond" ? 4 : shape === "star" ? 10 : 6;
  const points: Array<readonly [number, number]> = [];
  for (let index = 0; index < count; index += 1) {
    const angle = -Math.PI / 2 + (index * Math.PI * 2) / count;
    const length = shape === "star" && index % 2 === 1 ? radius * 0.45 : radius;
    points.push([Math.round(Math.cos(angle) * length), Math.round(Math.sin(angle) * length)]);
  }
  return points;
}

/** Chunky cell shape: hard ink silhouette, flat VGA fill, one specular pixel. */
function drawShape(g: Phaser.GameObjects.Graphics, shape: ShapeId, color: string, radius: number): void {
  const fill = snapToPalette(color);
  const r = Math.max(4, Math.round(radius));

  if (shape === "circle") {
    pixelEllipse(g, 1, 1, r, r, VGA.black);
    pixelEllipse(g, 0, 0, r, r, fill);
    pixelEllipse(g, -Math.round(r / 3), -Math.round(r / 3), Math.max(1, Math.round(r / 4)), Math.max(1, Math.round(r / 4)), VGA.white);
    return;
  }

  if (shape === "square") {
    const side = r * 2;
    pixelRect(g, -r + 1, -r + 1, side, side, VGA.black);
    pixelRect(g, -r, -r, side, side, fill);
    pixelRect(g, -r + 2, -r + 2, Math.max(2, Math.floor(side / 3)), 2, VGA.white);
    return;
  }

  const points = shapePoints(shape, r);
  fillPolygon(g, points.map(([x, y]) => [x + 1, y + 1] as const), VGA.black);
  fillPolygon(g, points, fill);
}
