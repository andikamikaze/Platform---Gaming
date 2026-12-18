/*
 * Phaser view for music-memory. Rules, scoring and timing live in
 * logic.ts/session.ts; this file draws the OS 9x tone-pad window - a silver
 * frame on a dithered teal desktop, four beveled VGA pads around a stamped
 * hub, a stepping lamp strip and VT323 round/score wells - and turns pointer,
 * keyboard and touch-pad input into presses.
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
  pixelLine,
  pixelRect,
  pixelTextStyle,
  stampSprite,
  wellRect,
} from "../../engine/pixel";
import type { GameShell } from "../../shell/GameShell";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { CAMPAIGN_LEVELS, PAD_NOTES } from "./logic";
import { MusicMemorySession, type CheatName, type LoseResult, type WinResult } from "./session";

const C = cartridge("music-memory");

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
  accent: C.accent,
  reward: C.reward,
  ok: VGA.green,
  okLight: VGA.lime,
  bad: VGA.maroon,
  badLight: C.danger,
  silverLight: MIX.silverLight,
  gray: VGA.gray,
} as const;

const DESKTOP_KEY = "music-memory-desktop";
const TITLE_H = 22;
const MAX_DOTS = 16;
const DOT_GAP = 2;
const DOT_BLOCK = 8;

const START_DELAY_MS = 420;
const ROUND_REPLAY_MS = 700;
const NO_FAIL_REPLAY_MS = 650;
const TAP_FLASH_MS = 160;

type PadVisual = "idle" | "lit" | "hint" | "win" | "wrong";

/** One tone pad: unlit face, bright bevel edge, deep shade and lit face. */
interface PadSkin {
  face: number;
  edge: number;
  deep: number;
  lit: number;
  spark: number;
}

const PAD_SKINS: readonly PadSkin[] = [
  { face: VGA.green, edge: VGA.lime, deep: MIX.deepGreen, lit: VGA.lime, spark: VGA.white },
  { face: VGA.maroon, edge: VGA.red, deep: MIX.deepMaroon, lit: VGA.red, spark: VGA.yellow },
  { face: VGA.olive, edge: VGA.yellow, deep: MIX.deepOlive, lit: VGA.yellow, spark: VGA.white },
  { face: VGA.navy, edge: VGA.blue, deep: MIX.deepNavy, lit: VGA.cyan, spark: VGA.white },
];

const DEFAULT_SKIN: PadSkin = {
  face: VGA.green,
  edge: VGA.lime,
  deep: MIX.deepGreen,
  lit: VGA.lime,
  spark: VGA.white,
};

/** 10x9 beamed note used on the title bar and the centre hub. */
const NOTE_ICON = [
  "...WWWWWWW",
  "...W.....W",
  "...W.....W",
  "...W.....W",
  "...W.....W",
  ".WWW...WWW",
  "WWWW..WWWW",
  "WWWW..WWWW",
  ".WW....WW.",
] as const;

interface PadNode {
  index: number;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  glow: Phaser.GameObjects.Graphics;
  hit: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  note: Phaser.GameObjects.Text;
  size: number;
}

interface Playback {
  notes: number[];
  elapsed: number;
  flash: number;
  gap: number;
}

interface PendingAction {
  remaining: number;
  run: () => void;
}

interface WellBox {
  x: number;
  y: number;
  w: number;
  h: number;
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
  headlineY: number;
  headlineH: number;
  statusY: number;
  statusH: number;
  boardLeft: number;
  boardTop: number;
  board: number;
  pad: number;
  hub: number;
  hubX: number;
  hubY: number;
  lampsY: number;
  lampsH: number;
  lampX: number;
  lampY: number;
  wellsY: number;
  wellsH: number;
  wells: WellBox[];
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
    headlineY: 0,
    headlineH: 24,
    statusY: 0,
    statusH: 22,
    boardLeft: 0,
    boardTop: 0,
    board: 400,
    pad: 160,
    hub: 58,
    hubX: 400,
    hubY: 300,
    lampsY: 0,
    lampsH: 22,
    lampX: 400,
    lampY: 1,
    wellsY: 0,
    wellsH: 44,
    wells: [],
  };
}

/** Rounds to the nearest even integer so pad centres stay on whole pixels. */
function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

/** Floors to an even integer; used where overshooting would overflow a fixed box. */
function evenFloor(value: number): number {
  return Math.max(2, Math.floor(value / 2) * 2);
}

const WELL_LABELS = ["ROUND", "SCORE", "BEST"] as const;

export interface MusicMemorySceneCallbacks {
  onHelp?: () => void;
  onCheats?: () => void;
}

/** Phaser view for music-memory; all rules live in logic.ts/session.ts. */
export class MusicMemoryScene extends Phaser.Scene {
  private readonly shell: GameShell;
  private readonly callbacks: MusicMemorySceneCallbacks;
  private readonly session: MusicMemorySession;
  private readonly pads: PadNode[] = [];
  private readonly wellLabels: Phaser.GameObjects.Text[] = [];
  private readonly wellValues: Phaser.GameObjects.Text[] = [];
  private desktop: Phaser.GameObjects.TileSprite | null = null;
  private chrome: Phaser.GameObjects.Graphics | null = null;
  private hubG: Phaser.GameObjects.Graphics | null = null;
  private lampsG: Phaser.GameObjects.Graphics | null = null;
  private titleText: Phaser.GameObjects.Text | null = null;
  private titleMeta: Phaser.GameObjects.Text | null = null;
  private headline: Phaser.GameObjects.Text | null = null;
  private subline: Phaser.GameObjects.Text | null = null;
  private metrics: Metrics = defaultMetrics();
  private playback: Playback | null = null;
  private pending: PendingAction | null = null;
  private tapFlash: { pad: number; remaining: number } | null = null;
  private litPad = -1;
  private wrongPad = -1;
  private statusText = "Get ready";

  constructor(shell: GameShell, callbacks: MusicMemorySceneCallbacks = {}) {
    super("music-memory");
    this.shell = shell;
    this.callbacks = callbacks;
    this.session = new MusicMemorySession({
      onHud: () => this.updateHud(),
      onWin: (result) => this.handleWin(result),
      onLose: (result) => this.handleLose(result),
    });
  }

  create(): void {
    this.cameras.main.setBackgroundColor(COL.desktop);
    this.buildBoard();
    this.bindInput();
    this.scale.on("resize", this.layout, this);
    this.layout();
    this.beginLevel(START_DELAY_MS);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off("resize", this.layout, this);
      this.input.keyboard?.off("keydown", this.handleKey, this);
    });
  }

  update(_time: number, delta: number): void {
    this.pollPad();
    if (this.isFrozen()) return;
    /* Pause gaps and tab switches can deliver huge deltas; keep timers sane. */
    const step = Math.min(Math.max(0, delta), 100);

    if (this.tapFlash) {
      this.tapFlash.remaining -= step;
      if (this.tapFlash.remaining <= 0) {
        this.tapFlash = null;
        this.syncPads();
      }
    }

    if (this.playback) {
      this.advancePlayback(step);
      return;
    }

    if (this.pending) {
      this.pending.remaining -= step;
      if (this.pending.remaining <= 0) {
        const run = this.pending.run;
        this.pending = null;
        run();
      }
    }
  }

  setPaused(paused: boolean): void {
    if (paused) this.scene.pause();
    else this.scene.resume();
  }

  restartLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.beginLevel(START_DELAY_MS);
  }

  /** Pause menu: wipes progress and starts the campaign over at level 1. */
  newGame(): void {
    this.shell.hideDialog("result");
    this.shell.hideDialog("help");
    this.shell.hideDialog("cheats");
    this.session.newGame();
    this.beginLevel(START_DELAY_MS);
  }

  /** Loads an arbitrary level for practice; progress is never saved. */
  loadLevel(index: number): void {
    this.shell.hideDialog("result");
    this.session.cheatJump(Math.max(1, Math.floor(index)));
    this.beginLevel(START_DELAY_MS);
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

  isCheatOn(name: CheatName): boolean {
    return this.session.cheats[name];
  }

  toggleCheat(name: CheatName): void {
    this.session.toggleCheat(name);
    this.syncPads();
    this.updateHud();
  }

  skipLevelCheat(): void {
    this.session.skipLevel();
  }

  resetProgressCheat(): void {
    this.session.resetProgress();
    this.restartLevel();
  }

  /* ------------------------------- board ------------------------------ */

  private buildBoard(): void {
    this.desktop = this.add
      .tileSprite(
        0,
        0,
        10,
        10,
        patternTexture(this, DESKTOP_KEY, COL.desktop, COL.desktopDeep, DITHER.check50, 2),
      )
      .setOrigin(0, 0);
    this.chrome = this.add.graphics();

    for (let index = 0; index < 4; index += 1) {
      const bg = this.add.graphics();
      const glow = this.add.graphics();
      const label = this.add
        .text(0, 0, String(index + 1), pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5);
      const note = this.add
        .text(0, 0, PAD_NOTES[index] ?? "", pixelTextStyle(12, hex(VGA.white), { bold: true }))
        .setOrigin(0.5);
      const hit = this.add
        .rectangle(0, 0, 10, 10, 0xffffff, 0.001)
        .setInteractive({ useHandCursor: true });
      hit.on("pointerdown", () => this.pressPad(index));
      const container = this.add.container(0, 0, [bg, glow, label, note, hit]);
      this.pads.push({ index, container, bg, glow, hit, label, note, size: 0 });
    }

    this.hubG = this.add.graphics();
    this.lampsG = this.add.graphics();

    this.titleText = this.add
      .text(0, 0, "MUSIC.EXE", pixelTextStyle(12, hex(COL.titleInk), { bold: true }))
      .setOrigin(0, 0.5);
    this.titleMeta = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.titleInk)))
      .setOrigin(1, 0.5);
    this.headline = this.add
      .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
      .setOrigin(0.5);
    this.subline = this.add
      .text(0, 0, "", pixelTextStyle(12, hex(COL.ink), { bold: true }))
      .setOrigin(0.5);

    for (let index = 0; index < WELL_LABELS.length; index += 1) {
      this.wellLabels.push(
        this.add
          .text(0, 0, WELL_LABELS[index] ?? "", pixelTextStyle(12, hex(COL.muted), { bold: true }))
          .setOrigin(0, 0),
      );
      this.wellValues.push(
        this.add
          .text(0, 0, "", pixelTextStyle(24, hex(COL.ink), { family: "display" }))
          .setOrigin(0, 0),
      );
    }
  }

  private layout(): void {
    const width = this.scale.width;
    const height = this.scale.height;
    const margin = Math.max(6, Math.min(14, Math.round(width * 0.015)));
    const centerX = Math.round(width / 2);

    const padVisible =
      typeof matchMedia === "function" &&
      (matchMedia("(pointer: coarse)").matches ||
        matchMedia("(max-width: 639px)").matches ||
        matchMedia("(max-height: 480px)").matches);
    this.shell.setPadsVisible(padVisible);
    const padBand = padVisible ? Math.min(150, Math.max(84, height * 0.18)) : 0;

    const availH = Math.max(220, Math.round(height - padBand - margin * 2));
    const winW = Math.max(240, Math.min(width - margin * 2, 760));
    const winH = Math.round(Math.min(availH, 640));
    const winX = Math.round((width - winW) / 2);
    const winY = Math.round(margin + (availH - winH) / 2);

    const titleX = winX + 4;
    const titleY = winY + 4;
    const titleW = winW - 8;
    const innerX = winX + 10;
    const innerY = titleY + TITLE_H + 10;
    const innerW = winW - 20;
    const innerH = Math.max(140, winY + winH - 10 - innerY);

    const compact = innerH < 340;
    const headlineH = compact ? 20 : 28;
    const statusH = 22;
    const lampsH = 22;
    const wellsH = 44;
    const gap = Math.max(6, Math.min(12, Math.round(innerH * 0.02)));
    const fixed = headlineH + statusH + lampsH + wellsH + gap * 4;
    const board = Math.max(
      compact ? 112 : 132,
      Math.min(innerW, innerH - fixed, 440),
    );

    const totalH = board + fixed;
    let y = innerY + Math.max(0, Math.floor((innerH - totalH) / 2));

    const headlineY = y;
    y += headlineH + gap;
    const statusY = y;
    y += statusH + gap;
    const boardTop = y;
    y += board + gap;
    const lampsY = y;
    y += lampsH + gap;
    const wellsY = y;

    const boardLeft = Math.round(centerX - board / 2);
    const bay = Math.max(80, board - 8);
    const padGap = even(Math.max(6, Math.min(12, bay * 0.02)));
    const hub = even(Math.max(32, Math.min(72, bay * 0.16)));
    const pad = evenFloor(Math.max(44, (bay - hub - padGap * 2) / 2));
    const grid = pad * 2 + hub + padGap * 2;
    const gridLeft = Math.round(centerX - grid / 2);
    const gridTop = Math.round(boardTop + (board - grid) / 2);

    const leftX = gridLeft + Math.floor(pad / 2);
    const rightX = gridLeft + pad + padGap + hub + padGap + Math.floor(pad / 2);
    const topY = gridTop + Math.floor(pad / 2);
    const bottomY = gridTop + pad + padGap + hub + padGap + Math.floor(pad / 2);

    const wellsW = Math.min(innerW, 480);
    const wellCount = wellsW >= 330 ? 3 : 2;
    const wellGap = 6;
    const wellW = Math.floor((wellsW - wellGap * (wellCount - 1)) / wellCount);
    const wellsX = Math.round(centerX - wellsW / 2);
    const wells: WellBox[] = [];
    for (let index = 0; index < wellCount; index += 1) {
      wells.push({ x: wellsX + index * (wellW + wellGap), y: wellsY, w: wellW, h: wellsH });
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
      headlineY,
      headlineH,
      statusY,
      statusH,
      boardLeft,
      boardTop,
      board,
      pad,
      hub,
      hubX: gridLeft + pad + padGap + Math.floor(hub / 2),
      hubY: gridTop + pad + padGap + Math.floor(hub / 2),
      lampsY,
      lampsH,
      lampX: centerX,
      lampY: lampsY + Math.floor((lampsH - (DOT_BLOCK + 12)) / 2),
      wellsY,
      wellsH,
      wells,
    };

    this.headline
      ?.setPosition(centerX, headlineY + Math.floor(headlineH / 2))
      .setFontSize(compact ? 16 : 24)
      .setWordWrapWidth(innerW);
    this.subline
      ?.setPosition(centerX, statusY + Math.floor(statusH / 2))
      .setWordWrapWidth(innerW - 10);
    this.titleText?.setPosition(titleX + 18, titleY + Math.floor(TITLE_H / 2));
    this.titleMeta?.setPosition(titleX + titleW - 6, titleY + Math.floor(TITLE_H / 2));

    this.wellLabels.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 5);
    });
    this.wellValues.forEach((text, index) => {
      const well = wells[index];
      text.setVisible(Boolean(well));
      if (well) text.setPosition(well.x + 6, well.y + 18);
    });

    this.pads.forEach((node) => {
      const row = Math.floor(node.index / 2);
      const col = node.index % 2;
      node.container.setPosition(col === 0 ? leftX : rightX, row === 0 ? topY : bottomY);
      node.size = pad;
      node.hit.setScale(pad / 10);
    });

    this.drawChrome();
    this.syncPads();
  }

  private drawChrome(): void {
    const g = this.chrome;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    this.desktop?.setPosition(0, 0).setSize(m.width, m.height);

    // Silver application window with a hard offset shadow.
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

    // Navy title bar with a stamped mark and a groove underneath.
    pixelRect(g, m.titleX, m.titleY, m.titleW, TITLE_H, COL.title);
    pixelRect(g, m.titleX, m.titleY + TITLE_H - 1, m.titleW, 1, COL.titleDeep);
    pixelRect(g, m.titleX, m.titleY + TITLE_H, m.titleW, 1, COL.frameDark);
    pixelRect(g, m.titleX, m.titleY + TITLE_H + 1, m.titleW, 1, COL.frameLight);
    stampSprite(
      g,
      NOTE_ICON,
      { W: VGA.yellow },
      m.titleX + 9,
      m.titleY + Math.floor(TITLE_H / 2),
      1,
    );

    // Sunken instrument bay behind the four tone pads.
    wellRect(g, m.boardLeft, m.boardTop, m.board, m.board, COL.silverLight, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });

    // Status field and the round / score wells.
    wellRect(g, m.innerX, m.statusY, m.innerW, m.statusH, COL.paper, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    for (const well of m.wells) {
      wellRect(g, well.x, well.y, well.w, well.h, COL.paper, {
        light: COL.frameLight,
        dark: COL.frameDark,
        thickness: 2,
      });
    }
  }

  private drawPad(node: PadNode, size: number, visual: PadVisual): void {
    node.size = size;
    const s = Math.max(16, Math.round(size));
    const half = Math.floor(s / 2);
    const skin = PAD_SKINS[node.index] ?? DEFAULT_SKIN;
    const lit = visual === "lit" || visual === "win";
    const wrong = visual === "wrong";
    const hint = visual === "hint";

    const bg = node.bg;
    bg.clear();
    const glow = node.glow;
    glow.clear();

    const bevel = Math.max(2, Math.min(4, Math.round(s * 0.025)));
    const face = lit ? skin.lit : skin.face;

    if (lit) {
      // Pressed: inset bevel, bright face and a spark rim along the top.
      bevelRect(bg, -half, -half, s, s, {
        fill: face,
        light: skin.deep,
        dark: skin.spark,
        raised: false,
        thickness: bevel,
      });
      pixelRect(bg, -half + bevel + 1, -half + bevel + 1, s - (bevel + 1) * 2, 2, skin.spark);
      ditherFill(
        bg,
        -half + bevel + 3,
        half - bevel - 9,
        s - (bevel + 3) * 2,
        6,
        face,
        skin.spark,
        DITHER.check25,
        2,
      );
    } else {
      bevelRect(bg, -half, -half, s, s, {
        fill: face,
        light: skin.edge,
        dark: skin.deep,
        thickness: bevel,
      });
      // Recessed face: the inverted bevel keeps the pad reading as a big key.
      bevelRect(bg, -half + bevel, -half + bevel, s - bevel * 2, s - bevel * 2, {
        fill: skin.face,
        light: skin.deep,
        dark: skin.edge,
        raised: false,
        thickness: 2,
      });
      ditherFill(
        bg,
        -half + bevel + 2,
        half - bevel - 10,
        s - (bevel + 2) * 2,
        8,
        skin.face,
        skin.deep,
        DITHER.check50,
        2,
      );
    }

    if (wrong) {
      ditherFill(
        bg,
        -half + bevel + 2,
        -half + bevel + 2,
        s - (bevel + 2) * 2,
        s - (bevel + 2) * 2,
        skin.face,
        VGA.maroon,
        DITHER.check25,
        4,
      );
    }

    // Number badge and note plate, both black sunken wells.
    const margin = s >= 72 ? 6 : 4;
    const lab = s >= 92 ? 18 : s >= 64 ? 16 : 14;
    const noteW = s >= 92 ? 34 : s >= 64 ? 28 : 22;
    const noteH = s >= 92 ? 18 : s >= 64 ? 16 : 14;
    wellRect(bg, -half + margin, -half + margin, lab, lab, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });
    wellRect(bg, half - margin - noteW, half - margin - noteH, noteW, noteH, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    node.label.setPosition(
      -half + margin + Math.floor(lab / 2),
      -half + margin + Math.floor(lab / 2),
    );
    node.note.setPosition(
      half - margin - Math.floor(noteW / 2),
      half - margin - Math.floor(noteH / 2),
    );

    if (visual === "win") this.drawBrackets(glow, s, COL.okLight);
    else if (wrong) {
      this.drawBrackets(glow, s, VGA.white);
      this.drawCross(glow, s);
    } else if (hint) this.drawBrackets(glow, s, COL.reward);
  }

  private drawBrackets(g: Phaser.GameObjects.Graphics, size: number, color: number): void {
    const half = Math.floor(size / 2);
    const t = 2;
    const len = Math.max(6, Math.min(12, Math.floor(size * 0.16)));
    const x0 = -half + 2;
    const y0 = -half + 2;
    const x1 = half - 2;
    const y1 = half - 2;
    pixelRect(g, x0, y0, len, t, color);
    pixelRect(g, x0, y0, t, len, color);
    pixelRect(g, x1 - len, y0, len, t, color);
    pixelRect(g, x1 - t, y0, t, len, color);
    pixelRect(g, x0, y1 - t, len, t, color);
    pixelRect(g, x0, y1 - len, t, len, color);
    pixelRect(g, x1 - len, y1 - t, len, t, color);
    pixelRect(g, x1 - t, y1 - len, t, len, color);
  }

  private drawCross(g: Phaser.GameObjects.Graphics, size: number): void {
    const r = Math.max(6, Math.floor(size * 0.22));
    pixelLine(g, -r, -r, r, r, VGA.white, 3);
    pixelLine(g, r, -r, -r, r, VGA.white, 3);
  }

  private drawHub(): void {
    const g = this.hubG;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    const size = m.hub;
    const half = Math.floor(size / 2);
    const x = m.hubX;
    const y = m.hubY;
    const session = this.session;

    hardShadow(g, x - half, y - half, size, size, 2);
    bevelRect(g, x - half, y - half, size, size, {
      fill: COL.frame,
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 2,
    });
    pixelRect(g, x - half + 4, y - half + 4, size - 8, size - 8, COL.title);
    wellRect(g, x - half + 6, y - half + 6, size - 12, size - 12, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const noteScale = Math.max(1, Math.min(3, Math.floor((size - 24) / 10)));
    stampSprite(g, NOTE_ICON, { W: VGA.cyan }, x, y - 4, noteScale);

    const tone =
      session.over && session.won
        ? COL.okLight
        : this.wrongPad >= 0
          ? COL.badLight
          : session.phase === "go"
            ? COL.okLight
            : this.litPad >= 0
              ? VGA.yellow
              : COL.gray;
    const lampY = y + half - 13;
    bevelRect(g, x - 5, lampY, 10, 6, {
      fill: tone,
      light: VGA.white,
      dark: MIX.deepGray,
      thickness: 1,
    });
  }

  private drawLamps(): void {
    const g = this.lampsG;
    if (!g) return;
    const m = this.metrics;
    g.clear();
    const total = Math.min(MAX_DOTS, this.session.level.sequence.length);
    if (total <= 0) return;

    const trackW = total * DOT_BLOCK + (total - 1) * DOT_GAP + 12;
    const trackH = DOT_BLOCK + 12;
    const x = Math.round(m.lampX - trackW / 2);
    const y = m.lampY;
    wellRect(g, x, y, trackW, trackH, VGA.black, {
      light: COL.frameLight,
      dark: COL.frameDark,
      thickness: 1,
    });

    const won = this.session.over && this.session.won;
    for (let index = 0; index < total; index += 1) {
      const lx = x + 6 + index * (DOT_BLOCK + DOT_GAP);
      const ly = y + 6;
      const done = won || index < this.session.round - 1;
      const current = !won && index === this.session.round - 1;
      const base = done ? COL.ok : current ? VGA.yellow : MIX.deepGray;
      const top = done ? COL.okLight : current ? VGA.white : MIX.inkMuted;
      const foot = done ? MIX.deepGreen : current ? VGA.olive : VGA.black;
      pixelRect(g, lx, ly, DOT_BLOCK, DOT_BLOCK, base);
      pixelRect(g, lx, ly, DOT_BLOCK, 2, top);
      pixelRect(g, lx, ly + DOT_BLOCK - 2, DOT_BLOCK, 2, foot);
    }
  }

  private visualFor(node: PadNode): PadVisual {
    if (this.session.over && this.session.won) return "win";
    if (this.wrongPad === node.index) return "wrong";
    if (this.litPad === node.index || this.tapFlash?.pad === node.index) return "lit";
    if (this.session.cheats.hint && this.session.expectedPad === node.index) return "hint";
    return "idle";
  }

  private syncPads(): void {
    for (const node of this.pads) this.drawPad(node, node.size, this.visualFor(node));
    this.drawHub();
    this.drawLamps();
  }

  /* -------------------------------- flow ------------------------------ */

  private beginLevel(delayMs: number): void {
    this.halt();
    this.wrongPad = -1;
    this.setStatus(`Level ${this.session.levelIndex}: ${this.session.level.name}`);
    this.updateHud();
    this.syncPads();
    this.schedule(delayMs, () => this.startWatch());
  }

  private startWatch(): void {
    if (this.session.over) return;
    const notes = this.session.beginWatch();
    this.playback = {
      notes,
      elapsed: 0,
      flash: this.session.flashDuration,
      gap: this.session.gapDuration,
    };
    this.setStatus(`Watch... ${this.session.level.name}`);
    this.updateHud();
    this.syncPads();
  }

  private startGo(): void {
    this.session.watchComplete();
    const total = this.session.level.sequence.length;
    this.setStatus(
      `Your turn - ${this.session.round}/${total} note${this.session.round > 1 ? "s" : ""}`,
    );
    this.updateHud();
    this.syncPads();
  }

  private advancePlayback(delta: number): void {
    const playback = this.playback;
    if (!playback) return;
    playback.elapsed += delta;
    const step = Math.max(1, playback.flash + playback.gap);
    const index = Math.floor(playback.elapsed / step);
    const within = playback.elapsed - index * step;
    const note = playback.notes[index];
    const lit =
      index < playback.notes.length && within < playback.flash && note !== undefined ? note : -1;
    this.setLit(lit);
    if (index >= playback.notes.length) {
      this.playback = null;
      this.setLit(-1);
      this.startGo();
    }
  }

  private setLit(pad: number): void {
    if (this.litPad === pad) return;
    this.litPad = pad;
    this.syncPads();
  }

  private schedule(ms: number, run: () => void): void {
    this.pending = { remaining: Math.max(0, ms), run };
  }

  private halt(): void {
    this.playback = null;
    this.pending = null;
    this.tapFlash = null;
    this.litPad = -1;
    this.wrongPad = -1;
  }

  private pressPad(index: number): void {
    if (this.isFrozen()) return;
    const result = this.session.press(index);
    if (result === "ignored") return;

    if (result === "progress" || result === "round-clear" || result === "no-fail") {
      this.tapFlash = { pad: index, remaining: TAP_FLASH_MS };
      this.syncPads();
    }

    if (result === "round-clear") {
      this.setStatus(`Nice! Round ${this.session.round}/${this.session.level.sequence.length}...`);
      this.schedule(ROUND_REPLAY_MS, () => this.startWatch());
    } else if (result === "no-fail") {
      this.setStatus(`No-fail - replaying round ${this.session.round}...`);
      this.schedule(NO_FAIL_REPLAY_MS, () => this.startWatch());
    }
    this.updateHud();
  }

  private handleWin(result: WinResult): void {
    this.halt();
    this.setStatus(`Level ${result.level} clear!`);
    this.updateHud();
    this.syncPads();

    const next = result.level + 1;
    const title = result.endless
      ? "Endless level clear!"
      : result.level === CAMPAIGN_LEVELS
        ? "Campaign clear!"
        : "Level clear!";
    const body = result.endless
      ? `You repeated "${result.name}". Endless level ${next} is ready.`
      : `You repeated "${result.name}". ${
          next > CAMPAIGN_LEVELS ? `Endless level ${next} is ready.` : `Unlocked level ${next}.`
        }`;

    this.shell.showDialog("result", {
      title,
      body,
      actions: [
        { label: "Retry", onClick: () => this.retryLevel() },
        {
          label: next > CAMPAIGN_LEVELS ? "Next endless level" : "Next level",
          variant: "primary",
          onClick: () => this.nextLevel(),
        },
      ],
    });
  }

  private handleLose(result: LoseResult): void {
    this.halt();
    this.wrongPad = result.badIndex;
    this.setStatus("Oops - wrong pad");
    this.updateHud();
    this.syncPads();

    this.shell.showDialog("result", {
      title: "Wrong note",
      body:
        `Note ${result.badIndex + 1} of ${result.round} broke "${result.name}". ` +
        `Score ${result.score}/${this.session.level.targetScore}. Best level ${this.session.bestLevel}. Try again!`,
      actions: [{ label: "Retry", variant: "primary", onClick: () => this.retryLevel() }],
    });
  }

  private retryLevel(): void {
    this.shell.hideDialog("result");
    this.session.restart();
    this.beginLevel(START_DELAY_MS);
  }

  private nextLevel(): void {
    this.shell.hideDialog("result");
    this.session.next();
    this.beginLevel(START_DELAY_MS);
  }

  /* ------------------------------- input ------------------------------ */

  private isFrozen(): boolean {
    return this.shell.isPaused() || this.shell.isDialogOpen();
  }

  private bindInput(): void {
    this.input.keyboard?.on("keydown", this.handleKey, this);
  }

  private handleKey(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("input, textarea, select, [contenteditable]")) {
      return;
    }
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
      if (!this.shell.isDialogOpen() && !this.shell.isPaused()) {
        event.preventDefault();
        this.restartLevel();
      }
      return;
    }
    if (event.code === "Escape" || event.code === "KeyP") return;
    if (this.isFrozen()) return;

    const digit = /^(?:Digit|Numpad)([1-4])$/.exec(event.code) ?? /^([1-4])$/.exec(event.key);
    if (digit?.[1]) {
      event.preventDefault();
      this.pressPad(Number(digit[1]) - 1);
      return;
    }
    if ((event.code === "Enter" || event.code === "Space") && this.session.over) {
      event.preventDefault();
      if (this.session.won) this.nextLevel();
      else this.retryLevel();
    }
  }

  private pollPad(): void {
    for (let index = 0; index < 4; index += 1) {
      if (this.shell.consumePress(0, `pad${index + 1}`) && !this.isFrozen()) {
        this.pressPad(index);
      }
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
    this.shell.hideDialog("help");
    this.callbacks.onCheats?.();
  }

  /* -------------------------------- HUD ------------------------------- */

  private setStatus(text: string): void {
    this.statusText = text;
    this.subline?.setText(text);
  }

  private updateHud(): void {
    const session = this.session;
    const prefix =
      session.levelIndex > CAMPAIGN_LEVELS ? "Endless" : `Level ${session.levelIndex}`;
    this.headline?.setText(`${prefix} \u00b7 ${session.level.name}`);
    this.titleMeta?.setText(`LV ${session.levelLabel}`);
    this.shell.setChip("status", this.statusText);
    this.shell.setChip("level", session.levelLabel);
    this.shell.setChip("score", `${session.score}/${session.level.targetScore}`);
    this.shell.setChip("best", String(session.bestLevel));

    const values = [
      `${session.round}/${session.level.sequence.length}`,
      `${session.score}/${session.level.targetScore}`,
      String(session.bestLevel),
    ];
    this.wellValues.forEach((text, index) => text.setText(values[index] ?? ""));
  }
}
